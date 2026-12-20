#!/usr/bin/env node
'use strict';
/**
 * Post-assembly tempo-drop and dead-air detector.
 *
 * Inspects the assembled feature's foreground track (work/narration.wav), master mix
 * (reel.mp4), rendered timeline (work/edit-timeline.tsv) and proxy motion samples to
 * surface unintentional dead-air / low-tempo stretches that risk viewer drop-off.
 *
 * Advisory only (guided automation, 2026-10-16): records structured evidence in
 * assembled-check.json and appends warnings to build-report.txt without blocking
 * delivery or mutating scenes.js directly.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { authoredMargins } = require('../../_shared/speech-span.js');

const STEP = 0.02;           // 20 ms hop (matches speech-span.js)
const RATE = 16000;          // 16 kHz speech-band decode
const HOP_SAMPLES = Math.round(RATE * STEP); // 320 samples
const HOP_BYTES = HOP_SAMPLES * 2;           // 640 bytes (s16le mono)
const MASTER_QUIET_DB = -45;
const MASTER_QUIET_MIN = 0.4;
const LOW_MOTION_DIFF = 1.8;
const HOOK_MOTION_DIFF = 2.0;
const HOOK_END_SECONDS = 3.0;
const HOOK_MIN_OVERLAP = 0.4;
const CUT_EXCLUSION_SECONDS = 0.25;
const BOUNDARY_TOLERANCE = 0.05;
const MICRO_BLIP_SECONDS = 0.16;
const LEAD_KEEP = 0.30;      // conservative margin matching speech-span.js
const TAIL_KEEP = 0.50;
const MIN_TRIM_GAIN = 0.30;

const round2 = n => Math.round(n * 100) / 100;
const round3 = n => Math.round(n * 1000) / 1000;

/**
 * Compute percentile without spreading large arrays onto the call stack.
 */
function percentile(sorted, fraction) {
  if (!sorted.length) return -Infinity;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * fraction)));
  return sorted[idx];
}

const CHUNK_SECONDS = 600;   // 10-minute chunks (~19.2 MB PCM max) for bounded memory

/**
 * Bounded-memory PCM reader: decodes speech band (150-3800 Hz) from a media file
 * in fixed chunks and returns 20 ms RMS levels (dBFS) up to maxSeconds.
 */
function measureSpeechBandLevels(file, { maxSeconds = null } = {}) {
  const levels = [];
  let peakDb = -Infinity;
  let offset = 0;
  const limit = Number.isFinite(maxSeconds) && maxSeconds > 0 ? maxSeconds : Infinity;

  while (offset < limit) {
    const chunkLen = Number.isFinite(limit) ? Math.min(CHUNK_SECONDS, limit - offset) : CHUNK_SECONDS;
    const args = ['-v', 'error', '-nostdin'];
    if (offset > 0) args.push('-ss', String(offset));
    args.push('-t', String(chunkLen), '-i', file, '-vn', '-ac', '1', '-ar', String(RATE),
      '-af', 'highpass=f=150,lowpass=f=3800', '-f', 's16le', '-');

    const run = spawnSync('ffmpeg', args, { maxBuffer: 32 * 1024 * 1024 });
    if (run.error || run.status !== 0) {
      return offset === 0 ? null : { levels, duration: round3(levels.length * STEP), peakDb: round2(peakDb) };
    }
    const buf = run.stdout;
    if (!buf || buf.length < HOP_BYTES) break;
    const hopCount = Math.floor(buf.length / HOP_BYTES);
    for (let h = 0; h < hopCount; h++) {
      const base = h * HOP_BYTES;
      let energy = 0;
      for (let s = 0; s < HOP_SAMPLES; s++) {
        const sample = buf.readInt16LE(base + s * 2);
        energy += sample * sample;
      }
      const db = 10 * Math.log10(energy / HOP_SAMPLES + 1) - 90.3;
      levels.push(db);
      if (db > peakDb) peakDb = db;
    }
    const decodedSeconds = hopCount * STEP;
    offset += decodedSeconds;
    if (decodedSeconds < chunkLen - STEP * 2) break;
  }
  if (!levels.length) return null;
  return { levels, duration: round3(levels.length * STEP), peakDb: round2(peakDb) };
}

/**
 * Extract quiet spans [startSeconds, endSeconds] from a 20 ms dBFS series.
 * Handles constant-level audio (no false silence), sparse dialogue (<5% active),
 * and fully silent tracks without stack-overflowing on long-form inputs.
 */
function findQuietSpans(levels, { step = STEP, minSeconds = 0.5 } = {}) {
  const n = levels.length;
  if (!n) return [];
  const totalSeconds = round3(n * step);

  // Copy and sort for percentiles (Float64Array.sort is iterative and fast).
  const sorted = Float64Array.from(levels).sort();
  const p10 = percentile(sorted, 0.10);
  const p95 = percentile(sorted, 0.95);
  const p99 = percentile(sorted, 0.99);
  const refPeak = Math.max(p95, p99 - 3);

  if (refPeak < -50) {
    return totalSeconds >= minSeconds ? [[0, totalSeconds]] : [];
  }
  // Constant-level or heavily compressed active track: no quiet stretches.
  if (refPeak - p10 < 8 && p10 > -45) {
    return [];
  }

  // Adaptive threshold clamped to avoid clipping whispered speech (-48 dB floor)
  // or falsely flagging quiet speech under loud peaks (-28 dB ceiling).
  const threshold = Math.min(-28, Math.max(refPeak - 18, p10 + 8, -48));

  // Mark quiet frames; merge brief micro-blips (clicks/breaths < MICRO_BLIP_SECONDS).
  const quiet = new Uint8Array(n);
  for (let i = 0; i < n; i++) quiet[i] = levels[i] <= threshold ? 1 : 0;

  const maxBlip = Math.max(1, Math.floor(MICRO_BLIP_SECONDS / step));
  let i = 0;
  while (i < n) {
    if (quiet[i] === 0) {
      let j = i;
      while (j < n && quiet[j] === 0) j++;
      if (i > 0 && j < n && (j - i) <= maxBlip) {
        for (let k = i; k < j; k++) quiet[k] = 1;
      }
      i = j;
    } else {
      i++;
    }
  }

  const spans = [];
  let start = -1;
  for (let idx = 0; idx <= n; idx++) {
    const isQ = idx < n && quiet[idx] === 1;
    if (isQ && start < 0) start = idx;
    else if (!isQ && start >= 0) {
      const s = round3(start * step);
      const e = round3(idx * step);
      if (e - s >= minSeconds) spans.push([s, e]);
      start = -1;
    }
  }
  return spans;
}

/**
 * Detect quiet spans (<= MASTER_QUIET_DB) on the master mix up to featureSeconds.
 */
function detectMasterQuietSpans(master, featureSeconds) {
  const args = ['-hide_banner', '-nostdin', '-nostats'];
  if (Number.isFinite(featureSeconds) && featureSeconds > 0) args.push('-t', String(featureSeconds));
  args.push('-i', master, '-map', '0:a:0',
    '-af', `silencedetect=n=${MASTER_QUIET_DB}dB:d=${MASTER_QUIET_MIN}`, '-f', 'null', '-');
  const run = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (run.error || run.status !== 0) return null;
  const spans = [];
  let start = null;
  for (const [, event, time] of run.stderr.matchAll(/silence_(start|end):\s*(-?[\d.]+(?:e[+-]?\d+)?)/gi)) {
    const t = Number(time);
    if (!Number.isFinite(t)) continue;
    if (event.toLowerCase() === 'start') start = Math.max(0, t);
    else if (start !== null) {
      const end = Number.isFinite(featureSeconds) ? Math.min(featureSeconds, t) : t;
      if (end > start) spans.push([round3(start), round3(end)]);
      start = null;
    }
  }
  if (start !== null && Number.isFinite(featureSeconds) && featureSeconds > start) {
    spans.push([round3(start), round3(featureSeconds)]);
  }
  return spans;
}

function clipSpans(spans, maxSeconds) {
  if (!Array.isArray(spans)) return [];
  const out = [];
  for (const [s, e] of spans) {
    const cs = Math.max(0, Number(s));
    const ce = Number.isFinite(maxSeconds) ? Math.min(maxSeconds, Number(e)) : Number(e);
    if (Number.isFinite(cs) && Number.isFinite(ce) && ce > cs) out.push([round3(cs), round3(ce)]);
  }
  return out;
}

function overlapSeconds(aStart, aEnd, bStart, bEnd) {
  const s = Math.max(aStart, bStart);
  const e = Math.min(aEnd, bEnd);
  return e > s ? e - s : 0;
}

function totalOverlap(start, end, spans) {
  if (!Array.isArray(spans) || !spans.length) return 0;
  let total = 0;
  for (const [s, e] of spans) total += overlapSeconds(start, end, s, e);
  return Math.min(end - start, total);
}

function mergeSpans(spans, gapTolerance = 0.05) {
  if (!spans.length) return [];
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const out = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1];
    if (sorted[i][0] <= prev[1] + gapTolerance) {
      prev[1] = Math.max(prev[1], sorted[i][1]);
    } else {
      out.push([sorted[i][0], sorted[i][1]]);
    }
  }
  return out;
}

/**
 * Parse timeline rows into card intervals on the feature clock.
 * Transitions add zero elapsed time in work/edit-timeline.tsv.
 */
function buildCardTimeline(rows, fps) {
  return rows.map((row, index) => {
    const card = Number(row[0]);
    const startFrame = Number(row[1]);
    const frames = Number(row[2]);
    const enter = row[3] || 'cut';
    const join = Number(row[4] || 0);
    const handle = Number(row[5] || 0);
    const sourceIn = Number(row[6] || 0);
    return {
      index,
      card,
      start: round3(startFrame / fps),
      end: round3((startFrame + frames) / fps),
      duration: round3(frames / fps),
      enter,
      join,
      handle,
      sourceIn,
    };
  });
}

/**
 * Split a quiet span at any card boundary where a broll will be spliced later,
 * so cross-boundary findings are never reported across an upcoming broll insert.
 */
function splitAtBrollBoundaries(spans, cards, brollAfter) {
  if (!brollAfter.size) return spans;
  const cuts = [];
  for (const c of cards) {
    if (brollAfter.has(c.card)) cuts.push(c.end);
  }
  if (!cuts.length) return spans;
  const out = [];
  for (const [s, e] of spans) {
    let cur = s;
    for (const cut of cuts) {
      if (cut > cur + 0.02 && cut < e - 0.02) {
        out.push([round3(cur), round3(cut)]);
        cur = cut;
      }
    }
    if (e > cur + 0.02) out.push([round3(cur), round3(e)]);
  }
  return out;
}

/**
 * Evaluate motion over [start, end], excluding samples within CUT_EXCLUSION_SECONDS
 * of any card boundary so cut-crossing frame jumps never mask static dead air.
 */
function motionInSpan(start, end, motionSamples, cards) {
  if (!Array.isArray(motionSamples) || !motionSamples.length) {
    return { samples: 0, meanDiff: null, frozenShare: null, status: 'unmeasured' };
  }
  const boundaries = [];
  for (let i = 1; i < cards.length; i++) boundaries.push(cards[i].start);

  const inWindow = [];
  for (const sample of motionSamples) {
    if (sample.time < start || sample.time > end) continue;
    let nearCut = false;
    for (const b of boundaries) {
      if (Math.abs(sample.time - b) <= CUT_EXCLUSION_SECONDS) { nearCut = true; break; }
    }
    if (!nearCut) inWindow.push(sample);
  }
  if (!inWindow.length) {
    return { samples: 0, meanDiff: null, frozenShare: null, status: 'unmeasured' };
  }
  let sum = 0;
  let frozen = 0;
  for (const s of inWindow) {
    sum += s.diff;
    if (s.diff < 1.5) frozen++;
  }
  const meanDiff = round2(sum / inWindow.length);
  const frozenShare = round2(frozen / inWindow.length);
  return { samples: inWindow.length, meanDiff, frozenShare, status: 'measured' };
}

function hasPlannedSpeech(scene) {
  if (!scene) return false;
  if (Array.isArray(scene.narration) && scene.narration.some(n => typeof n?.tts === 'string' && n.tts.trim().length > 0)) {
    return true;
  }
  if (Array.isArray(scene.performance) && scene.performance.some(e => e?.kind === 'dialogue' || e?.kind === 'narration')) {
    return true;
  }
  return false;
}

function isMusicMutedAt(scene, localStart, localEnd) {
  if (!scene?.sound) return false;
  if (scene.sound.drop === true) return true;
  if (Array.isArray(scene.sound.silence)) {
    for (const w of scene.sound.silence) {
      const ws = Number(w?.start ?? w?.from);
      const we = Number(w?.end ?? w?.to);
      if (Number.isFinite(ws) && Number.isFinite(we) && overlapSeconds(localStart, localEnd, ws, we) > 0.05) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Check per-cut motion-expectation windows for intentional_still or explanatory cards.
 */
function cutContext(start, end, motionCards) {
  if (!Array.isArray(motionCards) || !motionCards.length) {
    return { intentionalStill: false, explanatoryCard: false };
  }
  const duration = end - start;
  let stillOverlap = 0;
  let explanatoryOverlap = 0;
  for (const card of motionCards) {
    for (const w of (card.windows || [])) {
      const ws = w.masterStart;
      const we = w.masterStart + w.seconds;
      const ov = overlapSeconds(start, end, ws, we);
      if (ov <= 0) continue;
      if (w.kind === 'intentional_still') stillOverlap += ov;
      if (w.kind === 'explanatory') explanatoryOverlap += ov;
    }
  }
  return {
    intentionalStill: duration > 0 && stillOverlap / duration >= 0.7,
    explanatoryCard: duration > 0 && explanatoryOverlap / duration >= 0.7,
  };
}

/**
 * Check whether authored margins (speech-span.js) intentionally cover this head/tail span.
 */
function isAuthoredHold(location, localStart, localEnd, cardDuration, scene) {
  if (!scene) return false;
  const margins = authoredMargins(scene);
  if (location === 'head') {
    if (margins.lead === null) return true;
    if (margins.lead > 0 && localEnd <= margins.lead + 0.05) return true;
  }
  if (location === 'tail') {
    if (margins.tail === null) return true;
    const fromEnd = cardDuration - localStart;
    if (margins.tail > 0 && fromEnd <= margins.tail + 0.05) return true;
  }
  return false;
}

/**
 * Collect contract blockers that make blind automatic editing unsafe for a card.
 */
function editBlockers(cardRow, scene, board, { nextCardRow, pinsByShot } = {}) {
  const blockers = [];
  if (!scene) return ['missing_scene'];
  if (cardRow.index === 0) blockers.push('opening_duration_contract');
  if (scene.visual?.slide) blockers.push('slide_card');
  if (scene.visual?.reuse !== undefined) blockers.push('reused_clip');
  if (scene.visual?.video?.groupPlan !== undefined) blockers.push('group_plan_fixed_frames');
  const pin = scene.id ? pinsByShot?.get(scene.id) : null;
  if (pin?.flow) blockers.push('flow_immutable_board');
  if (pin?.pairFrames) blockers.push('paired_group_frames');
  if (pin && Array.isArray(pin.shotIds) && pin.shotIds.length > 1) blockers.push('multi_shot_take');
  if (Array.isArray(scene.sound?.effects) && scene.sound.effects.some(e => e?.audience)) {
    blockers.push('audience_effect_coupled');
  }
  if (Array.isArray(scene.moments) && scene.moments.length > 0) {
    blockers.push('authored_or_observed_read_window');
  }
  if (nextCardRow && nextCardRow.join > 0) {
    blockers.push('outgoing_handle_required');
  }
  return blockers;
}

/**
 * Build a human-readable, constraint-aware edit candidate (never mutates files).
 */
function buildSuggestion(finding, { primaryCard, primaryScene, nextCard, nextScene, board, pinsByShot }) {
  const hasTimelineMusic = Array.isArray(board?.MUSIC?.$timeline);
  const blockers = editBlockers(primaryCard, primaryScene, board, { nextCardRow: nextCard, pinsByShot });
  const isNativeAudio = primaryScene?.sound?.audioSource === 'video';
  const isShotVideoV2 = Boolean(board?.STORY?.authoring === 'story-first' || primaryScene?.shot?.render?.mode === 'generated_video');

  if (finding.location === 'head') {
    const keepMargin = Math.max(LEAD_KEEP, authoredMargins(primaryScene || {}).lead || 0);
    const trimDelta = round2(Math.max(0, finding.duration - keepMargin));
    if (isNativeAudio && trimDelta >= MIN_TRIM_GAIN) {
      const currentIn = Number(primaryScene?.edit?.in || 0);
      const suggestedIn = round2(currentIn + trimDelta);
      return {
        action: 'trim_head',
        card: primaryCard.card,
        shotId: primaryScene?.id || null,
        proposedEdit: { 'edit.in': suggestedIn },
        keepDurationUnchanged: isShotVideoV2,
        trimSeconds: trimDelta,
        confidence: blockers.length ? 'low' : 'medium',
        safeToAutoTrim: blockers.length === 0,
        blockers,
        guidance: `Raise edit.in to ~${suggestedIn}s (keeping ${keepMargin}s lead margin) via storyboard_apply dryRun first; do not overwrite authored duration on shot-video v2.`,
      };
    }
    if (!isNativeAudio && Number(primaryScene?.edit?.pre || 0) > 0.05) {
      return {
        action: 'trim_head',
        card: primaryCard.card,
        shotId: primaryScene?.id || null,
        proposedEdit: { 'edit.pre': 0 },
        trimSeconds: round2(Number(primaryScene.edit.pre)),
        confidence: blockers.length ? 'low' : 'high',
        safeToAutoTrim: blockers.length === 0,
        blockers,
        guidance: 'Reduce edit.pre toward 0 via storyboard_apply and rebuild.',
      };
    }
  }

  if (finding.location === 'tail') {
    const keepMargin = Math.max(TAIL_KEEP, authoredMargins(primaryScene || {}).tail || 0);
    const trimDelta = round2(Math.max(0, finding.duration - keepMargin));
    if (isNativeAudio && trimDelta >= MIN_TRIM_GAIN) {
      const currentIn = Number(primaryScene?.edit?.in || 0);
      const currentOut = Number.isFinite(primaryScene?.edit?.out)
        ? Number(primaryScene.edit.out)
        : round2(currentIn + primaryCard.duration);
      const suggestedOut = round2(Math.max(currentIn + 0.5, currentOut - trimDelta));
      return {
        action: 'trim_tail',
        card: primaryCard.card,
        shotId: primaryScene?.id || null,
        proposedEdit: { 'edit.out': suggestedOut },
        keepDurationUnchanged: isShotVideoV2,
        trimSeconds: round2(currentOut - suggestedOut),
        confidence: blockers.length ? 'low' : 'medium',
        safeToAutoTrim: blockers.length === 0,
        blockers,
        guidance: `Lower edit.out to ~${suggestedOut}s (keeping ${keepMargin}s tail margin${nextCard?.join ? ` plus ${nextCard.join}s outgoing handle` : ''}) via storyboard_apply dryRun first.`,
      };
    }
    if (!isNativeAudio && Number(primaryScene?.edit?.post ?? 0.12) > 0.12) {
      return {
        action: 'trim_tail',
        card: primaryCard.card,
        shotId: primaryScene?.id || null,
        proposedEdit: { 'edit.post': 0.12 },
        trimSeconds: round2(Number(primaryScene.edit.post) - 0.12),
        confidence: blockers.length ? 'low' : 'high',
        safeToAutoTrim: blockers.length === 0,
        blockers,
        guidance: 'Tighten edit.post toward 0.12s via storyboard_apply and rebuild.',
      };
    }
  }

  if (finding.location === 'boundary') {
    const nextBlockers = nextCard ? editBlockers(nextCard, nextScene, board, { pinsByShot }) : [];
    const combinedBlockers = [...new Set([...blockers, ...nextBlockers])];
    return {
      action: 'trim_boundary',
      cards: nextCard ? [primaryCard.card, nextCard.card] : [primaryCard.card],
      shotIds: [primaryScene?.id || null, nextScene?.id || null].filter(Boolean),
      confidence: combinedBlockers.length ? 'low' : 'medium',
      safeToAutoTrim: false,
      blockers: combinedBlockers,
      guidance: 'Inspect the seam clip in work/seams/ and tighten the outgoing tail (edit.out/post) and/or incoming lead-in (edit.in/pre) via storyboard_apply before rebuilding.',
    };
  }

  // Internal mid-shot dead air: do not suggest automatic J-cut or musicGain when MUSIC.$timeline is present.
  return {
    action: 'review_internal',
    card: primaryCard.card,
    shotId: primaryScene?.id || null,
    confidence: 'low',
    safeToAutoTrim: false,
    blockers,
    guidance: hasTimelineMusic
      ? 'Listen to this mid-shot stretch in playback. If unintentional, revise the take/performance or adjust the timeline music cue; do not add sound.musicGain when MUSIC.$timeline is present.'
      : 'Listen to this mid-shot stretch in playback. If unintentional, revise the take/performance or bridge with a planned audience cue or music envelope.',
  };
}

/**
 * Pure classification + suggestion engine over pre-extracted signals.
 * Easy to unit-test without FFmpeg.
 */
function evaluate({
  board = {},
  scenes = [],
  timelineRows = [],
  fps = 30,
  masterSilenceSpans = [],
  masterQuietSpans = null,
  foregroundQuietSpans = null,
  motionSamples = [],
  motionCards = [],
  fadeStart = Infinity,
  pinsByShot = null,
}) {
  if (!timelineRows.length || !Number.isFinite(fps) || fps <= 0) {
    return {
      version: 1,
      status: 'unavailable',
      note: 'missing or invalid edit timeline',
      summary: { totalFindings: 0, high: 0, medium: 0, info: 0, featureSeconds: 0 },
      findings: [],
    };
  }

  const cards = buildCardTimeline(timelineRows, fps);
  const featureSeconds = cards[cards.length - 1].end;
  const effectiveEnd = Number.isFinite(fadeStart) && fadeStart > 0 && fadeStart < featureSeconds
    ? fadeStart : featureSeconds;
  const longForm = featureSeconds > 120;
  const scale = longForm ? 1.35 : 1.0;

  const hasForeground = Array.isArray(foregroundQuietSpans);
  const hasMasterQuiet = Array.isArray(masterQuietSpans);
  if (!hasForeground && !hasMasterQuiet && !masterSilenceSpans.length) {
    return {
      version: 1,
      status: 'unavailable',
      note: 'no audio analysis signal available',
      summary: { totalFindings: 0, high: 0, medium: 0, info: 0, featureSeconds },
      findings: [],
    };
  }

  const clippedSilence = clipSpans(masterSilenceSpans, effectiveEnd);
  const clippedMasterQuiet = hasMasterQuiet ? clipSpans(masterQuietSpans, effectiveEnd) : [];
  const clippedForeground = hasForeground ? clipSpans(foregroundQuietSpans, effectiveEnd) : [];

  // Candidate spans = union of foreground quiet + master silence/quiet (minimum 0.5s).
  const rawCandidates = mergeSpans([
    ...clippedForeground,
    ...clippedMasterQuiet,
    ...clippedSilence.filter(([s, e]) => e - s >= 0.4),
  ]);

  const brollAfter = new Set(scenes.filter(s => s?.type === 'broll').map(s => s.after));
  const candidates = splitAtBrollBoundaries(rawCandidates, cards, brollAfter);

  const findings = [];
  for (const [start, end] of candidates) {
    const duration = round2(end - start);
    if (duration < 0.7) continue;

    // Identify covered cards on the feature timeline.
    const covered = cards.filter(c => overlapSeconds(start, end, c.start, c.end) > 0.02);
    if (!covered.length) continue;

    const primaryCard = covered[0];
    const lastCard = covered[covered.length - 1];
    const primaryScene = scenes[primaryCard.card];
    const nextCard = covered.length > 1 ? covered[1] : cards[primaryCard.index + 1] || null;
    const nextScene = nextCard ? scenes[nextCard.card] : null;

    let location = 'internal';
    if (covered.length > 1) {
      location = 'boundary';
    } else if (start - primaryCard.start <= BOUNDARY_TOLERANCE) {
      location = 'head';
    } else if (primaryCard.end - end <= BOUNDARY_TOLERANCE) {
      location = 'tail';
    }

    // Evidence type by overlap ratio.
    const silenceRatio = totalOverlap(start, end, clippedSilence) / duration;
    const masterQuietRatio = totalOverlap(start, end, clippedMasterQuiet) / duration;
    let evidence = 'foreground_quiet';
    if (silenceRatio >= 0.7) evidence = 'master_silence';
    else if (masterQuietRatio >= 0.7) evidence = 'master_quiet';

    const motion = motionInSpan(start, end, motionSamples, cards);
    const lowMotion = motion.status === 'measured' && motion.meanDiff < LOW_MOTION_DIFF;
    const hookLowMotion = motion.status === 'measured' && motion.meanDiff < HOOK_MOTION_DIFF;
    const hookOverlap = overlapSeconds(start, end, 0, HOOK_END_SECONDS);
    const inHook = hookOverlap >= HOOK_MIN_OVERLAP;

    const { intentionalStill, explanatoryCard } = cutContext(start, end, motionCards);
    const localStart = round3(Math.max(0, start - primaryCard.start));
    const localEnd = round3(Math.min(primaryCard.duration, end - primaryCard.start));
    const authoredHold = location !== 'boundary'
      ? isAuthoredHold(location, localStart, localEnd, primaryCard.duration, primaryScene)
      : (isAuthoredHold('tail', localStart, primaryCard.duration, primaryCard.duration, primaryScene) &&
         isAuthoredHold('head', 0, round3(end - lastCard.start), lastCard.duration, scenes[lastCard.card]));

    const speechlessCard = covered.every(c => !hasPlannedSpeech(scenes[c.card]));
    const musicMuted = covered.some(c => isMusicMutedAt(
      scenes[c.card],
      Math.max(0, start - c.start),
      Math.min(c.duration, end - c.start),
    ));

    // Explicit, non-overlapping severity precedence.
    const cardScale = scale * (explanatoryCard ? 1.5 : 1.0);
    let severity = null;
    let reason = '';

    if (intentionalStill || authoredHold) {
      if (duration >= 1.2 * scale) {
        severity = 'info';
        reason = intentionalStill ? 'intentional still covers this pause' : 'authored performance margin covers this pause';
      }
    } else if (inHook && duration >= 0.8 * scale && (evidence === 'master_silence' || hookLowMotion)) {
      severity = 'high';
      reason = 'opening hook tempo drop (quiet + low motion or master silence)';
    } else if (evidence === 'master_silence' && duration >= 1.2 * scale) {
      severity = (lowMotion || motion.status === 'unmeasured') ? 'high' : 'medium';
      reason = lowMotion ? 'master silence with low visual motion' : 'sustained master silence';
    } else if (speechlessCard) {
      // Non-spoken montage/action cards are only flagged on master_silence above.
      severity = null;
    } else if (lowMotion) {
      if (duration >= 1.6 * cardScale) {
        severity = 'high';
        reason = `${evidence.replace('_', ' ')} paired with low visual motion`;
      } else if (duration >= 1.1 * cardScale) {
        severity = 'medium';
        reason = `${evidence.replace('_', ' ')} with low visual motion`;
      }
    } else {
      if (evidence === 'master_quiet' && duration >= 2.0 * cardScale) {
        severity = 'medium';
        reason = 'sustained quiet master mix during spoken card';
      } else if (evidence === 'foreground_quiet' && !explanatoryCard && duration >= 2.8 * cardScale) {
        severity = 'medium';
        reason = 'long foreground speech gap during spoken card';
      }
    }

    if (!severity) continue;

    const entry = {
      id: findings.length + 1,
      severity,
      start: round2(start),
      end: round2(end),
      duration,
      location,
      evidence,
      inHook,
      cards: covered.map(c => c.card),
      shotIds: covered.map(c => scenes[c.card]?.id || null).filter(Boolean),
      motion,
      context: {
        speechlessCard,
        musicMuted,
        intentionalStill,
        authoredHold,
        explanatoryCard,
      },
      reason,
    };

    if (severity === 'high' || severity === 'medium') {
      entry.suggestion = buildSuggestion(entry, {
        primaryCard,
        primaryScene,
        nextCard: covered.length > 1 ? covered[1] : cards[primaryCard.index + 1] || null,
        nextScene: (covered.length > 1 ? covered[1] : cards[primaryCard.index + 1])
          ? scenes[(covered.length > 1 ? covered[1] : cards[primaryCard.index + 1]).card]
          : null,
        board,
        pinsByShot,
      });
    }

    findings.push(entry);
  }

  const high = findings.filter(f => f.severity === 'high').length;
  const medium = findings.filter(f => f.severity === 'medium').length;
  const info = findings.filter(f => f.severity === 'info').length;
  const partial = !hasForeground || !hasMasterQuiet;

  let status = 'no-findings';
  if (high > 0 || medium > 0) status = partial ? 'partial' : 'needs-review';
  else if (partial) status = 'partial';

  return {
    version: 1,
    status,
    ...(partial ? { note: !hasForeground ? 'work/narration.wav unavailable; analyzed master audio only' : 'master -45 dB pass unavailable' } : {}),
    summary: {
      totalFindings: high + medium,
      high,
      medium,
      info,
      featureSeconds: round2(featureSeconds),
      longForm,
    },
    findings,
  };
}

/**
 * End-to-end runner invoked from verify-assembled.js or CLI.
 * Never throws on missing optional narration.wav; returns structured advisory result.
 */
function analyze({
  work,
  master,
  board = {},
  scenes = [],
  timeline,
  masterSignal = null,
  motionSamples = [],
  motionCards = [],
}) {
  if (process.env.SILENT === '1') {
    return {
      version: 1,
      status: 'skipped',
      note: 'SILENT=1 explicit silent-film build',
      summary: { totalFindings: 0, high: 0, medium: 0, info: 0, featureSeconds: 0 },
      findings: [],
    };
  }
  const rows = timeline?.rows || [];
  const fps = timeline?.fps || 30;
  if (!rows.length) {
    return {
      version: 1,
      status: 'unavailable',
      note: 'empty edit timeline',
      summary: { totalFindings: 0, high: 0, medium: 0, info: 0, featureSeconds: 0 },
      findings: [],
    };
  }

  const last = rows[rows.length - 1];
  const featureSeconds = (Number(last[1]) + Number(last[2])) / fps;

  // Read optional outro fade start from build-report.txt to avoid flagging closing fade-out.
  let fadeStart = Infinity;
  const reportFile = work ? path.join(work, 'build-report.txt') : null;
  if (reportFile && fs.existsSync(reportFile)) {
    const fade = fs.readFileSync(reportFile, 'utf8').match(/outro splice: black fade ([\d.]+)s @ ([\d.]+)s/);
    if (fade) fadeStart = Number(fade[2]);
  }

  // Optional selected-take pins for safety-blocker reporting.
  let pinsByShot = null;
  try {
    const pins = require('./scene-takes.js').selectedSceneTakes(board, scenes);
    if (Array.isArray(pins) && pins.length) {
      pinsByShot = new Map();
      for (const pin of pins) {
        for (const id of (pin.shotIds || [])) pinsByShot.set(id, pin);
      }
    }
  } catch { /* advisory only */ }

  let foregroundQuietSpans = null;
  const narrationPath = work ? path.join(work, 'work', 'narration.wav') : null;
  if (narrationPath && fs.existsSync(narrationPath)) {
    try {
      const measured = measureSpeechBandLevels(narrationPath, { maxSeconds: featureSeconds });
      if (measured) foregroundQuietSpans = findQuietSpans(measured.levels, { minSeconds: 0.5 });
    } catch { /* degrade to partial */ }
  }

  let masterQuietSpans = null;
  if (master && fs.existsSync(master)) {
    try {
      masterQuietSpans = detectMasterQuietSpans(master, featureSeconds);
    } catch { /* degrade to partial */ }
  }

  return evaluate({
    board,
    scenes,
    timelineRows: rows,
    fps,
    masterSilenceSpans: masterSignal?.spans || [],
    masterQuietSpans,
    foregroundQuietSpans,
    motionSamples,
    motionCards,
    fadeStart,
    pinsByShot,
  });
}

function formatWarnings(result) {
  if (!result?.findings?.length) return [];
  return result.findings
    .filter(f => f.severity === 'high' || f.severity === 'medium')
    .map(f => {
      const shots = f.shotIds.length ? f.shotIds.join('→') : f.cards.map(c => `card ${c}`).join('→');
      const hint = f.suggestion?.guidance ? ` — ${f.suggestion.guidance}` : '';
      return `⚠ tempo (${f.severity}): ${f.start.toFixed(2)}s–${f.end.toFixed(2)}s (${f.duration.toFixed(2)}s, ${f.location}, ${shots}) ${f.reason}${hint}`;
    });
}

module.exports = {
  analyze,
  evaluate,
  findQuietSpans,
  measureSpeechBandLevels,
  detectMasterQuietSpans,
  motionInSpan,
  formatWarnings,
  MASTER_QUIET_DB,
  LOW_MOTION_DIFF,
};

if (require.main === module) {
  try {
    const work = path.resolve(process.argv[2] || '.');
    const proof = JSON.parse(fs.readFileSync(path.join(work, 'build-plan-check.json'), 'utf8'));
    const source = path.join(proof.storyboard, 'scenes.js');
    const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
    const audioSignal = require('../../_shared/audio-signal.js');
    const motion = require('./measure-motion.js');
    const win = evaluateWindowScript(fs.readFileSync(source, 'utf8'), { filename: source });
    const master = path.join(work, 'reel.mp4');
    const { execFileSync } = require('node:child_process');
    const rate = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', master], { encoding: 'utf8' }).trim();
    const [num, den] = rate.split('/').map(Number);
    const fps = num / den;
    const rows = fs.readFileSync(path.join(work, 'work/edit-timeline.tsv'), 'utf8').trim().split('\n').map(l => l.split('\t'));
    const last = rows[rows.length - 1];
    const featureSeconds = (Number(last[1]) + Number(last[2])) / fps;
    const masterSignal = audioSignal.inspect(master);
    const motionSamples = motion.samples(master, { start: 0, seconds: featureSeconds });
    const result = analyze({ work, master, board: win, scenes: win.SCENES, timeline: { rows, fps }, masterSignal, motionSamples });
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error('check-audio-pacing: ' + e.message);
    process.exitCode = 1;
  }
}
