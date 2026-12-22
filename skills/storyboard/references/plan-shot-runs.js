#!/usr/bin/env node
'use strict';

/**
 * plan-shot-runs.js — planning-time dialogue timing, route-limit verification,
 * and co-staging review for both chat-only shot proposals and pre-board outlines.
 *
 * Usage (file-free chat proposal or pre-board check):
 *   node skills/storyboard/references/plan-shot-runs.js [--project <dir> | --episode <dir>] < proposal.json
 *
 * Never writes episode data or generates media.
 */

const fs = require('node:fs');
const path = require('node:path');
const acting = require('../../_shared/scene-acting.js');

const BOARD_LIMIT_SECONDS = 14;

const CONTINUOUS_TIME_RE = /^(?:continuous|immediately after(?:wards)?|same (?:moment|conversation)|바로 이어서|곧바로|직후|연속|같은 (?:순간|대화 중)|ngay (?:sau đó|lúc đó)|liên tục|continuación|en continu|続き|紧接着)$/iu;

// Concrete visual reasons a shared frame or continuous camera move cannot deliver both beats.
const VISUAL_CUT_CONSTRAINT_RE = /\b(?:hid(?:e|es|den|ing)|conceal\w*|occlud\w*|obstruct\w*|block(?:s|ed|ing)|out of (?:sight|view|frame)|off[- ]?(?:screen|axis)|cannot (?:see|read|show)|can't (?:see|read|show)|illegible|unreadable|too (?:small|far|wide|distant)|fine print|small (?:text|print|date|number|detail|lettering)|read(?:able)? (?:date|text|number|clasp|inscription|mark|screen|note)|engrav\w*|clasp|withhold\w*|without revealing|before revealing|spoil\w*|unseen by|behind (?:him|her|them|the)|back turned|opposite (?:side|angle|direction)|reverse (?:view|angle) reveals)\b|가려|가리|보이지\s*않|안\s*보이|숨기|숨겨|읽을\s*수\s*없|읽히지\s*않|글씨|글자|작아|판독|식별|각인|잠금장치|시선\s*밖|프레임\s*밖|화면\s*밖|등\s*뒤|반대편|먼저\s*노출|스포일러|몰래/iu;

const REACTION_LABEL_RE = /\b(?:startl\w*|shock\w*|react(?:s|ion|ing)?|expression|face|gasp\w*|flinch\w*|blink\w*|stare\w*|look(?:s|ing)? up|nod(?:s|ding)?)\b|놀라|당황|경악|충격|반응|표정|얼굴|움찔|시선/iu;
const BYSTANDER_LABEL_RE = /\b(?:bystanders?|onlookers?|witness(?:es)?|colleagues?|coworkers?|passers?by|background (?:people|person|staff)|neighboring desk)\b|주변|동료|옆자리|행인|목격자|구경꾼|배경\s*인물/iu;
const PROP_LABEL_RE = /\b(?:papers?|documents?|contracts?|sheets?|folders?|files?|envelopes?|notes?|letters?|cups?|trays?|phones?|bags?|pens?|keys?)\b|종이|서류|계약서|문서|봉투|메모|쪽지|컵|휴대폰|열쇠/iu;
const MICRO_TEXT_DETAIL_RE = /\b(?:printed date|effective date|expiration date|date on|fine print|small print|serial number|signature line|inscription|clasp|timestamp)\b|찍힌\s*날짜|계약\s*날짜|날짜\s*글자|작은\s*글씨|서명란|각인/iu;

const text = value => typeof value === 'string' && value.trim().length > 0;
const round3 = n => Math.round(n * 1000) / 1000;

function continuesTime(leftTime, rightTime) {
  if (!text(leftTime) || !text(rightTime)) return true;
  const a = leftTime.trim().toLowerCase(), b = rightTime.trim().toLowerCase();
  if (a === b) return true;
  return rightTime.split(/\s*[·,、/|]\s*|\s+[-–—]\s+/).some(part => CONTINUOUS_TIME_RE.test(part.replace(/[.!。]$/, '').trim()));
}

function samePlace(leftPlace, rightPlace) {
  if (!text(leftPlace) || !text(rightPlace)) return true;
  return leftPlace.trim().toLowerCase() === rightPlace.trim().toLowerCase();
}

function defaultVoiceLimit(engine, model) {
  if (engine === 'astra-genai') return 2;
  if (engine === 'seedance' || (engine === 'higgsfield' && /seedance/i.test(String(model || '')))) return 3;
  return null;
}

function readJsonIfExists(file) {
  try {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { /* Caller reports unverified route when settings cannot be read. */ }
  return null;
}

function lookupAdapterMaxSeconds(selection) {
  if (!selection?.engine) return null;
  const distDuration = path.resolve(__dirname, '../../../server/dist/video-duration.js');
  const distRouting = path.resolve(__dirname, '../../../server/dist/video-routing.js');
  try {
    const { assessVideoDuration } = require(distDuration);
    let tool = selection.tool;
    if (!tool && fs.existsSync(distRouting)) {
      const routing = require(distRouting);
      if (typeof routing.sceneVideoTiming === 'function') {
        const probe = routing.sceneVideoTiming({
          STORY: { shotVideoVersion: 2, scenePlaceVersion: 1 },
          PRODUCTION: { videoModel: selection },
          STRUCTURE: { scenes: [{ no: 1, speakers: ['a'], videoDirection: { fps: selection.fps ?? 24 } }] },
          SCENES: [{ id: 's0001', scene: 1, type: 'points', duration: 4, narration: [{ speaker: 'a', tts: 'Test.', delivery: 'on_screen' }] }],
        }, '.');
        if (probe?.[0]?.maxSeconds != null) return { maxSeconds: probe[0].maxSeconds, tool: probe[0].tool };
        if (probe?.[0]?.tool) tool = probe[0].tool;
      }
    }
    if (tool) {
      const fit = assessVideoDuration(tool, { model: selection.model, resolution: selection.resolution, fps: selection.fps ?? 24, frameRate: selection.fps ?? 24 });
      if (fit?.maxSeconds != null) return { maxSeconds: fit.maxSeconds, tool };
    }
  } catch { /* Dist bundle optional for standalone syntax checks; explicit route.maxSeconds still works. */ }
  return null;
}

function resolvePlanningRoute(input = {}) {
  const explicit = input.route && typeof input.route === 'object' ? input.route : null;
  let selection = explicit ? { ...explicit } : null;
  let source = explicit ? 'input.route' : null;

  if (!selection && text(input.episode)) {
    const epSnap = readJsonIfExists(path.resolve(input.episode, '.work/model-settings.json'));
    if (epSnap?.config?.models?.video) {
      selection = { ...epSnap.config.models.video };
      source = 'episode_snapshot';
    } else {
      const cursor = path.resolve(input.episode, '../../..');
      const proj = readJsonIfExists(path.join(cursor, '.social-flow/models.json'));
      if (proj?.models?.video) {
        selection = { ...proj.models.video };
        source = 'project_models';
      }
    }
  }
  if (!selection && text(input.project)) {
    const proj = readJsonIfExists(path.resolve(input.project, '.social-flow/models.json'));
    if (proj?.models?.video) {
      selection = { ...proj.models.video };
      source = 'project_models';
    }
  }

  let maxSeconds = Number.isFinite(selection?.maxSeconds) && selection.maxSeconds > 0 ? Number(selection.maxSeconds) : null;
  let tool = selection?.tool ?? null;
  if (maxSeconds === null && selection?.engine) {
    const lookedUp = lookupAdapterMaxSeconds(selection);
    if (lookedUp) {
      maxSeconds = lookedUp.maxSeconds;
      tool = tool ?? lookedUp.tool ?? null;
    }
  }

  const voiceLimit = Number.isInteger(selection?.voiceLimit) && selection.voiceLimit > 0
    ? selection.voiceLimit
    : defaultVoiceLimit(selection?.engine, selection?.model);
  const verified = maxSeconds !== null;
  const effectiveMaxSeconds = verified ? Math.min(BOARD_LIMIT_SECONDS, maxSeconds) : BOARD_LIMIT_SECONDS;

  return {
    status: verified ? 'verified' : 'unverified',
    source,
    engine: selection?.engine ?? null,
    model: selection?.model ?? null,
    resolution: selection?.resolution ?? null,
    tool,
    maxSeconds,
    boardLimitSeconds: BOARD_LIMIT_SECONDS,
    effectiveMaxSeconds,
    provisionalCeiling: !verified,
    voiceLimit,
  };
}

function hasVisualCutConstraint(words) {
  return text(words) && VISUAL_CUT_CONSTRAINT_RE.test(words);
}

function inferBeatRole(item) {
  if (text(item?.role)) return item.role.trim().toLowerCase();
  if (text(item?.cutRole)) return item.cutRole.trim().toLowerCase();
  if (item?.kind && ['dialogue', 'reaction', 'detail', 'insert', 'bystander', 'prop', 'action'].includes(item.kind)) {
    if (item.kind === 'action') {
      const label = [item.subject, item.text, item.summary].filter(Boolean).join(' ');
      if (BYSTANDER_LABEL_RE.test(label)) return 'bystander';
      if (PROP_LABEL_RE.test(label)) return 'prop';
      if (REACTION_LABEL_RE.test(label)) return 'reaction';
    }
    return item.kind;
  }
  const combined = [item?.subject, item?.summary, item?.text, item?.visible, item?.reason].filter(Boolean).join(' ');
  if (BYSTANDER_LABEL_RE.test(combined)) return 'bystander';
  if (MICRO_TEXT_DETAIL_RE.test(combined)) return 'detail';
  if (REACTION_LABEL_RE.test(combined) && !text(item?.speaker)) return 'reaction';
  if (PROP_LABEL_RE.test(combined) && !text(item?.speaker)) return 'prop';
  return text(item?.speaker) ? 'dialogue' : 'action';
}

function normalizeProposal(input = {}) {
  const language = input.language;
  const rawShots = Array.isArray(input.proposedShots) ? input.proposedShots : Array.isArray(input.shots) ? input.shots : null;
  let rawEvents = Array.isArray(input.events) ? input.events.slice() : null;

  // Allow callers to pass a proposed shot breakdown directly without duplicating an events array.
  if (!rawEvents && rawShots) {
    rawEvents = [];
    for (const [sIdx, shot] of rawShots.entries()) {
      const shotId = shot.id || `s${String(sIdx + 1).padStart(4, '0')}`;
      const lines = Array.isArray(shot.lines) ? shot.lines
        : Array.isArray(shot.narration) ? shot.narration.map(l => ({ ...l, text: l.text ?? l.tts }))
        : text(shot.dialogue) || text(shot.speech) ? [{ speaker: shot.speaker, text: shot.dialogue ?? shot.speech, spokenSeconds: shot.spokenSeconds }]
        : [];
      const actions = Array.isArray(shot.actions) ? shot.actions : [];
      const createdIds = [];
      for (const [lIdx, line] of lines.entries()) {
        const eid = line.id || `${shotId}-l${lIdx + 1}`;
        createdIds.push(eid);
        rawEvents.push({
          id: eid,
          place: shot.place,
          time: shot.time,
          kind: 'dialogue',
          role: 'dialogue',
          speaker: line.speaker ?? shot.speaker,
          to: line.to,
          delivery: line.delivery ?? 'on_screen',
          text: line.text ?? line.tts ?? '',
          spokenSeconds: line.spokenSeconds,
          leadInSeconds: line.leadInSeconds ?? line.acting?.leadInSeconds,
          tailOutSeconds: line.tailOutSeconds ?? line.acting?.tailOutSeconds,
        });
      }
      for (const [aIdx, act] of actions.entries()) {
        const eid = act.id || `${shotId}-a${aIdx + 1}`;
        createdIds.push(eid);
        rawEvents.push({
          id: eid,
          place: shot.place,
          time: shot.time,
          kind: act.kind ?? 'action',
          role: act.role,
          subject: act.subject,
          text: act.text ?? act.visible ?? '',
          durationSeconds: act.durationSeconds,
          concurrent: Boolean(act.concurrent ?? (lines.length > 0 && act.durationSeconds == null)),
          concurrentWith: act.concurrentWith ?? (lines.length > 0 && act.concurrent !== false && act.durationSeconds == null ? createdIds[0] : undefined),
          requiresRead: act.requiresRead,
        });
      }
      if (!createdIds.length) {
        const eid = `${shotId}-e1`;
        createdIds.push(eid);
        const role = inferBeatRole(shot);
        rawEvents.push({
          id: eid,
          place: shot.place,
          time: shot.time,
          kind: role === 'dialogue' ? 'dialogue' : 'action',
          role,
          speaker: shot.speaker,
          subject: shot.subject,
          text: shot.text ?? shot.visible ?? shot.summary ?? '',
          durationSeconds: Number.isFinite(shot.actionSeconds) ? shot.actionSeconds : undefined,
          concurrent: Boolean(shot.concurrent),
          concurrentWith: shot.concurrentWith,
          requiresRead: Boolean(shot.requiresRead ?? shot.moments?.some(m => m?.requiresRead)),
        });
      }
      shot._derivedEventIds = createdIds;
    }
  }

  const events = (rawEvents ?? []).map((ev, idx) => {
    const id = ev.id || `e${idx + 1}`;
    const role = inferBeatRole(ev);
    const isDialogue = ev.kind === 'dialogue' || ev.kind === 'narration' || (text(ev.speaker) && ev.kind !== 'action' && ev.kind !== 'reaction');
    let speechEstimate = null;
    let seconds = null;
    let timingBasis = 'unresolved';
    if (isDialogue) {
      if (text(ev.text)) {
        speechEstimate = acting.estimateSpeech(ev.text, language);
        const baseSpeech = Number.isFinite(ev.spokenSeconds) && ev.spokenSeconds > 0
          ? Math.max(ev.spokenSeconds, speechEstimate?.seconds ?? 0)
          : speechEstimate?.seconds ?? null;
        if (baseSpeech !== null) {
          seconds = round3(baseSpeech + (Number(ev.leadInSeconds) || 0) + (Number(ev.tailOutSeconds) || 0));
          timingBasis = Number.isFinite(ev.spokenSeconds) && ev.spokenSeconds > 0 ? 'spoken_seconds' : 'syllable_rate';
        }
      }
    } else if (Number.isFinite(ev.durationSeconds) && ev.durationSeconds > 0) {
      seconds = round3(Number(ev.durationSeconds));
      timingBasis = 'authored_action';
    } else if (ev.concurrent || text(ev.concurrentWith)) {
      seconds = 0;
      timingBasis = 'concurrent_overlap';
    }
    return {
      id,
      place: ev.place ?? input.place ?? null,
      time: ev.time ?? input.time ?? null,
      kind: isDialogue ? 'dialogue' : (ev.kind ?? 'action'),
      role,
      speaker: isDialogue && text(ev.speaker) ? ev.speaker.trim() : null,
      delivery: ev.delivery ?? (isDialogue ? 'on_screen' : null),
      subject: ev.subject ?? null,
      text: ev.text ?? '',
      requiresRead: Boolean(ev.requiresRead),
      keepCutReason: ev.keepCutReason ?? null,
      cutKind: ev.cutKind ?? null,
      concurrent: Boolean(ev.concurrent || text(ev.concurrentWith)),
      concurrentWith: ev.concurrentWith ?? null,
      seconds,
      timingBasis,
      calibratedLanguage: speechEstimate?.calibrated ?? null,
    };
  });

  return { events, rawShots };
}

function sumGroupTiming(events, allById) {
  const includedIds = new Set(events.map(e => e.id));
  let total = 0;
  let unresolved = false;
  const anchorSeconds = new Map();
  for (const ev of events) {
    if (!ev.concurrent) {
      if (ev.seconds === null) unresolved = true;
      else {
        total += ev.seconds;
        anchorSeconds.set(ev.id, ev.seconds);
      }
    }
  }
  for (const ev of events) {
    if (!ev.concurrent) continue;
    const dur = ev.seconds ?? 0;
    const anchorId = ev.concurrentWith && includedIds.has(ev.concurrentWith) ? ev.concurrentWith : null;
    if (anchorId && anchorSeconds.has(anchorId)) {
      const extra = Math.max(0, dur - anchorSeconds.get(anchorId));
      total += extra;
      anchorSeconds.set(anchorId, anchorSeconds.get(anchorId) + extra);
    } else if (events.some(other => !other.concurrent && other.seconds !== null)) {
      // Overlaps the active spoken/action beat in this group.
      const longest = Math.max(...events.filter(other => !other.concurrent && other.seconds !== null).map(other => other.seconds));
      if (dur > longest) total += dur - longest;
    } else if (ev.concurrentWith && allById?.has(ev.concurrentWith)) {
      // Split away from the speech/action beat it actually happens during!
      total += dur;
    } else if (dur > 0) {
      total += dur;
    }
  }
  return { seconds: unresolved && total === 0 ? null : round3(total), unresolved };
}

function voicedSpeakersOf(events) {
  return [...new Set(events
    .filter(e => e.kind === 'dialogue' && e.speaker && e.delivery !== 'voiceover')
    .map(e => e.speaker))];
}

function coStageSuggestion(role) {
  if (role === 'reaction') {
    return 'Stage the listener reaction with the speaker in a shared two-shot/OTS, or move/land tighter within the same continuous shot (`moments` + `landing`), instead of cutting away to a separate reaction card.';
  }
  if (role === 'bystander') {
    return 'Stage the bystander in depth (`bystanders` / `backgroundAction`) inside the shared room framing instead of splitting a standalone bystander shot.';
  }
  if (role === 'prop' || role === 'detail' || role === 'insert') {
    return 'Stage the prop handling in the shared frame or ordered `moments` guides first; split an insert only when small writing/detail (such as a printed date) is illegible in the shared view and document that in `keepCutReason`.';
  }
  return 'Keep consecutive dialogue turns and concurrent business on one continuous camera run within the verified route ceiling unless a cut reveals hidden evidence.';
}

function planShotRuns(input = {}) {
  const route = resolvePlanningRoute(input);
  const { events, rawShots } = normalizeProposal(input);
  const eventsById = new Map(events.map(e => [e.id, e]));
  const findings = [];
  const addFinding = (level, code, message, extra = {}) => findings.push({ level, code, message, ...extra });

  if (route.status === 'unverified') {
    addFinding('warn', 'route_limit_unverified',
      'Video route ceiling is unverified. Check project_manage status or video_catalog for the active model maxSeconds and voice capacity before locking cuts; provisional grouping uses the 14s v2 board ceiling.');
  }

  const dialogueWithoutWords = events.filter(e => e.kind === 'dialogue' && !text(e.text));
  const expectsDialogue = Boolean(input.hasDialogue) || dialogueWithoutWords.length > 0 ||
    (rawShots ?? []).some(s => /\b(?:dialogue|speaks?|says?|asks?|replies?|answers?|talks?)\b|대사|말한|묻는|답한|대화/iu.test(
      [s.summary, s.reason, s.text].filter(Boolean).join(' ')) &&
      !(s._derivedEventIds ?? s.eventIds ?? []).some(id => eventsById.get(id)?.kind === 'dialogue' && text(eventsById.get(id)?.text)));

  if (expectsDialogue && !events.some(e => e.kind === 'dialogue' && e.seconds !== null)) {
    addFinding('bad', 'dialogue_timing_missing',
      'Dialogue exchange has no timed spoken lines. Supply the exact dialogue lines so syllable-rate speech estimates pace the runs instead of guessing shot counts from total duration.');
  } else if (dialogueWithoutWords.length > 0) {
    addFinding('bad', 'dialogue_timing_missing',
      `Missing spoken words on ${dialogueWithoutWords.map(e => e.id).join(', ')}. Supply exact lines before choosing shot boundaries.`);
  }

  const unresolvedActions = events.filter(e => e.kind !== 'dialogue' && !e.concurrent && e.seconds === null && !e.requiresRead);
  if (unresolvedActions.length > 0 && (!rawShots || !rawShots.every(s => Number.isFinite(s.duration) && s.duration > 0))) {
    addFinding('warn', 'action_timing_unresolved',
      `Non-dialogue beats (${unresolvedActions.map(e => e.id).join(', ')}) have neither concurrent overlap nor durationSeconds. Mark reactions/bystanders/prop moves that happen during speech with concurrentWith, or give standalone pauses/actions an explicit durationSeconds.`);
  }

  // Detect average-derived shot guessing.
  const typedDurations = (rawShots ?? []).map(s => s.duration).filter(d => Number.isFinite(d) && d > 0);
  const uniqueTyped = new Set(typedDurations.map(d => round3(d)));
  if (Number.isFinite(input.assumedAverageSeconds) ||
      (Number.isFinite(input.totalTargetSeconds) && Number.isFinite(input.claimedShotCount) && !events.some(e => e.seconds !== null))) {
    addFinding('bad', 'average_split_guess',
      'Shot count was guessed from an assumed average clip duration. Compute shot runs from actual spoken lines, overlapping reactions, justified visual cuts and the verified route ceiling.');
  } else if (rawShots && rawShots.length >= 3 && typedDurations.length === rawShots.length && uniqueTyped.size <= 1) {
    const timedPerShot = rawShots.map(s => sumGroupTiming((s.eventIds ?? s._derivedEventIds ?? []).map(id => eventsById.get(id)).filter(Boolean), eventsById).seconds);
    const hasSpeech = events.some(e => e.kind === 'dialogue' && e.seconds !== null);
    const mismatch = hasSpeech && timedPerShot.some((sec, idx) => sec !== null && Math.abs(typedDurations[idx] - sec) > 1.2);
    if (!hasSpeech || mismatch) {
      addFinding('warn', 'average_split_guess',
        `Proposed shots (${rawShots.length}) all use a uniform ${typedDurations[0]}s duration${!hasSpeech ? ' without timed dialogue' : ' that disagrees with actual line timing'}. Derive each run from actual spoken syllables and route limits rather than dividing total runtime equally.`);
    }
  }

  // Evaluate proposed shots if supplied.
  let proposedEvaluation = null;
  if (rawShots && rawShots.length > 0) {
    const evaluatedShots = rawShots.map((shot, idx) => {
      const ids = shot.eventIds ?? shot._derivedEventIds ?? [];
      const memberEvents = ids.map(id => eventsById.get(id)).filter(Boolean);
      const timing = sumGroupTiming(memberEvents, eventsById);
      const effectiveSeconds = timing.seconds && timing.seconds > 0 ? timing.seconds
        : (Number.isFinite(shot.duration) && shot.duration > 0 ? round3(shot.duration) : null);
      const cutKind = shot.boundaryBefore?.kind ?? shot.cutKind ?? (idx === 0 ? 'scene_start' : 'editorial_cut');
      const reason = shot.boundaryBefore?.reason ?? shot.reason ?? '';
      const keepCutReason = shot.boundaryBefore?.keepCutReason ?? shot.keepCutReason ?? '';
      const roles = [...new Set(memberEvents.map(e => e.role))];
      const primaryRole = shot.cutRole ?? (roles.length === 1 ? roles[0] : roles.includes('dialogue') ? 'dialogue' : roles[0] ?? inferBeatRole(shot));
      const requiresRead = Boolean(shot.requiresRead ?? memberEvents.some(e => e.requiresRead));
      const speakers = voicedSpeakersOf(memberEvents);
      const splitFromConcurrentAnchor = memberEvents.some(e => e.concurrentWith && !ids.includes(e.concurrentWith));
      if (effectiveSeconds !== null && effectiveSeconds > route.effectiveMaxSeconds + 1e-9) {
        addFinding('bad', route.effectiveMaxSeconds < BOARD_LIMIT_SECONDS ? 'shot_over_route_limit' : 'shot_over_14s',
          `${shot.id || 'shot ' + (idx + 1)} needs ${effectiveSeconds}s, exceeding the ${route.effectiveMaxSeconds}s ceiling.`,
          { shotId: shot.id || `shot-${idx + 1}` });
      }
      return {
        id: shot.id || `s${String(idx + 1).padStart(4, '0')}`,
        eventIds: ids,
        place: shot.place ?? memberEvents[0]?.place ?? input.place ?? null,
        time: shot.time ?? memberEvents[0]?.time ?? input.time ?? null,
        primaryRole,
        speakers,
        performedSeconds: timing.seconds,
        typedDuration: Number.isFinite(shot.duration) ? shot.duration : null,
        effectiveSeconds,
        cutKind,
        reason,
        keepCutReason,
        requiresRead,
        splitFromConcurrentAnchor,
      };
    });

    const joins = [];
    let unnecessaryCuts = 0;
    for (let i = 1; i < evaluatedShots.length; i++) {
      const left = evaluatedShots[i - 1], right = evaluatedShots[i];
      const placeMatch = samePlace(left.place, right.place);
      const timeMatch = right.cutKind !== 'time_cut' && continuesTime(left.time, right.time);
      const combinedSpeakers = [...new Set([...left.speakers, ...right.speakers])];
      const voiceExceeded = route.voiceLimit !== null && combinedSpeakers.length > route.voiceLimit;
      const combinedSeconds = left.effectiveSeconds !== null && right.effectiveSeconds !== null
        ? round3(left.effectiveSeconds + (right.splitFromConcurrentAnchor ? 0 : right.effectiveSeconds))
        : null;
      const durationExceeded = combinedSeconds !== null && combinedSeconds > route.effectiveMaxSeconds + 1e-9;
      const visualConstraint = hasVisualCutConstraint(right.keepCutReason) ||
        (right.requiresRead && (hasVisualCutConstraint(right.reason) || right.primaryRole === 'detail' || right.primaryRole === 'insert'));

      let verdict = 'keep';
      let basis = 'justified';
      let suggestion = null;
      if (!placeMatch || !timeMatch) {
        basis = 'time_or_place_change';
      } else if (durationExceeded || voiceExceeded) {
        basis = voiceExceeded ? 'route_voice_limit' : 'route_duration_limit';
      } else if (visualConstraint) {
        basis = 'visual_constraint';
      } else {
        verdict = 'co_stage_candidate';
        basis = right.splitFromConcurrentAnchor ? 'concurrent_beat_split' : 'shared_staging_untested';
        suggestion = coStageSuggestion(right.primaryRole);
        unnecessaryCuts++;
        addFinding('warn', 'co_stage_candidate',
          `${left.id} → ${right.id} (${combinedSeconds != null ? combinedSeconds + 's <= ' + route.effectiveMaxSeconds + 's' : 'timing incomplete'}, role: ${right.primaryRole}): ${suggestion}`,
          { fromShotId: left.id, toShotId: right.id, role: right.primaryRole });
      }
      joins.push({ from: left.id, to: right.id, verdict, basis, combinedSeconds, maxSeconds: route.effectiveMaxSeconds, ...(suggestion ? { suggestion } : {}) });
    }

    if (unnecessaryCuts >= 2) {
      addFinding('warn', 'fragmented_exchange_review',
        `Proposal splits ${evaluatedShots.length} shots with ${unnecessaryCuts} co-stageable cuts in the same continuous space. Group speakers, concurrent reactions, props and bystanders into continuous runs up to ${route.effectiveMaxSeconds}s first, keeping only cuts with a real visual, temporal or route-capacity constraint.`);
    }
    proposedEvaluation = { shotCount: evaluatedShots.length, unnecessaryCuts, shots: evaluatedShots, joins };
  }

  // Build recommended continuous runs from actual timed events + justified cuts + route ceiling.
  const recommendedRuns = [];
  let current = null;
  const flushRun = () => {
    if (!current) return;
    const timing = sumGroupTiming(current.events, eventsById);
    recommendedRuns.push({
      runNo: recommendedRuns.length + 1,
      place: current.place,
      time: current.time,
      boundaryKind: current.boundaryKind,
      boundaryReason: current.boundaryReason,
      eventIds: current.events.map(e => e.id),
      speakers: voicedSpeakersOf(current.events),
      coStagedRoles: [...new Set(current.events.map(e => e.role))],
      estimatedSeconds: timing.seconds,
      maxSeconds: route.effectiveMaxSeconds,
      timingComplete: !timing.unresolved && current.events.some(e => e.seconds !== null),
    });
    current = null;
  };

  for (const ev of events) {
    const justifiedVisualCut = ev.cutKind === 'time_cut' || hasVisualCutConstraint(ev.keepCutReason) ||
      (ev.requiresRead && (ev.role === 'detail' || ev.role === 'insert' || MICRO_TEXT_DETAIL_RE.test(ev.text)));
    if (!current) {
      current = {
        place: ev.place,
        time: ev.time,
        boundaryKind: 'scene_start',
        boundaryReason: 'Open continuous camera run.',
        events: [ev],
        isolatedVisualCut: justifiedVisualCut && ev.cutKind !== 'time_cut',
      };
      continue;
    }

    const placeMatch = samePlace(current.place, ev.place);
    const timeMatch = ev.cutKind !== 'time_cut' && continuesTime(current.time, ev.time);
    const candidateEvents = [...current.events, ev];
    const candidateTiming = sumGroupTiming(candidateEvents, eventsById);
    const candidateSpeakers = voicedSpeakersOf(candidateEvents);
    const overDuration = candidateTiming.seconds !== null && candidateTiming.seconds > route.effectiveMaxSeconds + 1e-9;
    const overVoices = route.voiceLimit !== null && candidateSpeakers.length > route.voiceLimit;

    if (!placeMatch || !timeMatch) {
      flushRun();
      current = {
        place: ev.place,
        time: ev.time,
        boundaryKind: !timeMatch ? 'time_cut' : 'setup_cut',
        boundaryReason: !timeMatch ? 'Time jump or ellipsis.' : 'Location change.',
        events: [ev],
        isolatedVisualCut: false,
      };
    } else if (justifiedVisualCut) {
      flushRun();
      current = {
        place: ev.place,
        time: ev.time,
        boundaryKind: 'editorial_cut',
        boundaryReason: ev.keepCutReason || 'Isolate decisive detail/reveal that cannot read in the shared dialogue view.',
        events: [ev],
        isolatedVisualCut: true,
      };
    } else if (current.isolatedVisualCut && !ev.concurrent) {
      // Return from an isolated detail insert to the continuing shared scene setup.
      flushRun();
      current = {
        place: ev.place,
        time: ev.time,
        boundaryKind: 'setup_cut',
        boundaryReason: 'Return to shared dialogue framing after isolated detail/reveal.',
        events: [ev],
        isolatedVisualCut: false,
      };
    } else if (overDuration || overVoices) {
      flushRun();
      current = {
        place: ev.place,
        time: ev.time,
        boundaryKind: 'duration_cut',
        boundaryReason: overVoices
          ? `Route voice limit (${route.voiceLimit} speakers per call) reached.`
          : `Continuous run reached ${route.effectiveMaxSeconds}s route ceiling at a completed turn.`,
        events: [ev],
        isolatedVisualCut: false,
      };
    } else {
      current.events.push(ev);
    }
  }
  flushRun();

  const totalTiming = sumGroupTiming(events, eventsById);
  const status = findings.some(f => f.level === 'bad') ? 'needs_timing'
    : findings.some(f => ['co_stage_candidate', 'fragmented_exchange_review', 'average_split_guess', 'route_limit_unverified'].includes(f.code)) ? 'review_cuts'
    : 'ready';

  return {
    status,
    route,
    totalPerformedSeconds: totalTiming.seconds,
    recommendedRuns,
    ...(proposedEvaluation ? { proposedEvaluation } : {}),
    findings,
  };
}

function parseCliArgs(argv) {
  const opts = {};
  let file = '-';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--project' && argv[i + 1]) opts.project = argv[++i];
    else if (arg === '--episode' && argv[i + 1]) opts.episode = argv[++i];
    else if (arg === '--language' && argv[i + 1]) opts.language = argv[++i];
    else if (!arg.startsWith('--')) file = arg;
  }
  return { opts, file };
}

if (require.main === module) {
  try {
    const { opts, file } = parseCliArgs(process.argv.slice(2));
    const raw = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
    const payload = JSON.parse(raw);
    const result = planShotRuns({ ...payload, ...opts });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (result.status === 'needs_timing') process.exitCode = 1;
  } catch (error) {
    process.stderr.write((error && error.message ? error.message : String(error)) + '\n');
    process.exitCode = 2;
  }
}

module.exports = {
  BOARD_LIMIT_SECONDS,
  hasVisualCutConstraint,
  resolvePlanningRoute,
  planShotRuns,
};
