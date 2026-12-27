#!/usr/bin/env node
'use strict';

// Resolve music against rendered frame boundaries, then lay each file once across cuts.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { sceneCueLookup, selectedRecording, anchorState, spanPlays, inFront } = require('../../_shared/music-spotting.js');
const { musicEnvelopeFindings, musicEnvelopeFilter } = require('./sound-mix-contract.js');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const seconds = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && Number(value.toFixed(3)) === value;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);

function timelineFindings(music, shots) {
  if (!own(music, '$timeline')) return [];
  if (!Array.isArray(music.$timeline)) return ['MUSIC.$timeline must be an array; [] means no music'];
  const findings = [], ids = new Set();
  for (const [index, span] of music.$timeline.entries()) {
    const at = `MUSIC.$timeline[${index}]`;
    if (!record(span)) { findings.push(`${at} must be an object`); continue; }
    for (const key of Object.keys(span)) {
      if (!['id', 'cue', 'start', 'end', 'sourceStartSeconds', 'fadeInSeconds', 'fadeOutSeconds', 'gain', 'trigger', 'reason', 'coverage', 'perspective', 'audienceChange', 'section'].includes(key)) findings.push(`${at}: unknown field ${key}`);
    }
    if (typeof span.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(span.id) || ids.has(span.id)) findings.push(`${at}: unique id required`);
    ids.add(span.id);
    if (typeof span.cue !== 'string' || span.cue.startsWith('$') || !own(music, span.cue) || !record(music[span.cue])) findings.push(`${at}: unknown cue`);
    for (const edge of ['start', 'end']) {
      const anchor = span[edge];
      if (!record(anchor) || Object.keys(anchor).some(key => !['shotId', 'atSeconds'].includes(key)) ||
          typeof anchor.shotId !== 'string' || !(anchor.atSeconds === 'end' || seconds(anchor.atSeconds))) {
        findings.push(`${at}.${edge} must be { shotId, atSeconds: seconds or "end" }`);
        continue;
      }
      const matches = shots.filter(shot => shot?.id === anchor.shotId);
      if (matches.length !== 1 || ['broll', 'outro'].includes(matches[0]?.type)) findings.push(`${at}.${edge}: anchor needs one rendered card with that shotId`);
    }
    for (const field of ['sourceStartSeconds', 'fadeInSeconds', 'fadeOutSeconds']) {
      if (span[field] !== undefined && !seconds(span[field])) findings.push(`${at}.${field} must use nonnegative whole milliseconds`);
    }
    if (span.section !== undefined && (typeof span.section !== 'string' || !span.section.trim())) findings.push(`${at}.section names bars of the recording in words`);
    for (const message of musicEnvelopeFindings(span.gain)) findings.push(`${at}: ${message}`);
  }
  if (shots.some(shot => shot?.sound?.cue !== undefined || shot?.sound?.musicGain !== undefined))
    findings.push('MUSIC.$timeline cannot combine with sound.cue or sound.musicGain; use timeline spans and gain');
  return findings;
}

// Report each explicit music decision and whether its external cues agree.
function spottingReport(board, directory) {
  const structure = record(board?.STRUCTURE) ? board.STRUCTURE : {};
  const sequences = (Array.isArray(structure.sequences) ? structure.sequences : []).filter(record);
  const planned = (Array.isArray(structure.scenes) ? structure.scenes : []).filter(record);
  const cuesForScene = sceneCueLookup(board);
  const scenes = [];
  const seen = new Set();
  const cards = Array.isArray(board?.SCENES) ? board.SCENES : [];
  const inferred = [...planned.map(scene => scene.no), ...cards.map(shot => shot?.scene)].filter(Number.isInteger);
  for (const sequence of [...sequences, {scenes:inferred}]) for (const no of Array.isArray(sequence.scenes) ? sequence.scenes : []) {
    if (seen.has(no)) continue;
    seen.add(no);
    const scene = planned.find(item => item.no === no) || {};
    const cues = cuesForScene(no);
    const decision = ['score', 'native', 'none'].includes(scene.music?.decision) ? scene.music.decision : 'undecided';
    const mismatch = ['none', 'native'].includes(decision) && cues.length ? `decided ${decision}, but a span plays here`
      : decision === 'score' && !cues.length ? 'decided score, but no span plays here'
      : decision === 'undecided' && board.STORY?.authoring === 'story-first' && cues.length ? 'undecided scene contains a score span' : undefined;
    scenes.push({ scene: no, sequence: sequence.id, ...(sequence.payoff === no ? { payoff: true } : {}), ...(scene.turn ? { turn: true } : {}),
      decision, ...(scene.music?.reason ? { reason: scene.music.reason } : {}), cues, ...(mismatch ? { mismatch } : {}) });
  }
  const dryPlan = !board?.MUSIC?.base && !cards.some(shot=>shot?.sound?.cue) &&
    (board?.STORY?.authoring === 'story-first' || planned.some(scene=>scene.music?.decision === 'none'));
  const scorePlan = board?.MUSIC?.$timeline === undefined && dryPlan ? {$timeline:[]} : board?.MUSIC;
  const playbackFindings = comparePlaybackScore(scorePlan, board?.SB_DOC?.playback?.scoreCues, undefined, undefined, directory);
  const {playbackEvidence, listeningEvidence} = require('./score-review.js');
  const finalCut = playbackEvidence(board, directory);
  if (finalCut.status === 'unverified') playbackFindings.push('Unverified final-cut music: ' + finalCut.reason);
  if (finalCut.status === 'mismatch') playbackFindings.push(...finalCut.findings);
  // Spans still on whole shots with a trigger: their entrance and release wait for a measured take.
  const onWholeShots = (Array.isArray(board?.MUSIC?.$timeline) ? board.MUSIC.$timeline : []).filter(span => record(span) && span.trigger && anchorState(span) === 'planned').map(span => span.id);
  return { scenes, playbackFindings, finalCut, listening:listeningEvidence(directory), planned: onWholeShots, undecided: scenes.filter(scene => scene.decision === 'undecided').map(scene => scene.scene),
    mismatch: scenes.filter(scene => scene.mismatch).map(scene => scene.scene) };
}

// A playback list describes an existing cut. An absent list has no evidence;
// an explicit empty list is evidence that the editor placed no separate score.
function comparePlaybackScore(music, actual, resolved, fps, directory) {
  if (actual === undefined || !Array.isArray(music?.$timeline)) return [];
  if (!Array.isArray(actual)) return ['Playback scoreCues must be an array'];
  const expected = new Map(music.$timeline.filter(record).map(span => [span.id, span]));
  const seen = new Set(), findings = [], checkedFiles = new Map();
  for (const item of actual) {
    if (!record(item) || !expected.has(item.id)) { findings.push('Unplanned playback score: ' + (item?.id ?? '(unnamed)')); continue; }
    if (seen.has(item.id)) findings.push('Duplicate playback score: ' + item.id);
    seen.add(item.id);
    const span = expected.get(item.id), recording = music[span.cue]?.recording;
    let wrong = item.cue !== undefined && item.cue !== span.cue;
    if (recording) {
      wrong ||= item.songId !== recording.songId;
      const digests = [item.sourceSha256,item.sha256].filter(value => value !== undefined);
      if (digests.some(value => value !== recording.sha256)) wrong = true;
      if (item.file !== undefined && directory) {
        const key = JSON.stringify([item.file,recording.sha256]);
        if (!checkedFiles.has(key)) {
          try {
            selectedRecording({recording:{...recording,file:item.file}}, directory);
            checkedFiles.set(key,true);
          } catch { checkedFiles.set(key,false); }
        }
        if (!checkedFiles.get(key)) wrong = true;
      } else if (recording.sha256 && (!digests.length || (item.file && item.file !== recording.file))) {
        findings.push('Playback recording bytes unverified: ' + item.id);
      }
    }
    if (wrong) findings.push('Wrong playback recording: ' + item.id);
    if (!recording && item.cue === undefined) findings.push('Playback cue identity unavailable: ' + item.id);
    const clock = resolved?.find(row => row.id === item.id);
    if (clock && (!(fps > 0) || item.startFrame !== Math.round(clock.startSeconds * fps) || item.endFrame !== Math.round(clock.endSeconds * fps)))
      findings.push('Wrong playback timing: ' + item.id);
    if ((item.sourceStartSeconds ?? 0) !== (span.sourceStartSeconds ?? 0)) findings.push('Wrong source excerpt: ' + item.id);
  }
  for (const id of expected.keys()) if (!seen.has(id)) findings.push('Missing playback score: ' + id);
  return findings;
}

function compileTimeline(music, shots, cueFile) {
  const findings = timelineFindings(music, shots);
  if (findings.length) throw new Error(findings.join('; '));
  const files = new Map();
  // A sung or featured cue plays in front where its span covers no spoken line. Where the same cue returns under a line it is a bed again.
  const underLines = new Set(spanPlays({ SCENES: shots, MUSIC: music }).filter(play => play.underLines.length).map(play => play.span));
  return { version: 1, shots: shots.map((shot, card) => ({ id: shot.id, card })),
    spans: music.$timeline.map(span => {
      if (!files.has(span.cue)) files.set(span.cue, cueFile(span.cue));
      const recording = music[span.cue]?.recording;
      return { ...span, file: files.get(span.cue), ...(recording ? {songId:recording.songId, sourceSha256:recording.sha256} : {}),
        ...(inFront(music[span.cue]) && !underLines.has(span.id) ? { front: true } : {}) };
    }) };
}

function renderedClock(plan, rows, fps, length, validOffset = seconds) {
  if (plan.version !== 1 || !Array.isArray(plan.spans) || !Array.isArray(plan.shots) || !Number.isFinite(fps) || fps <= 0 || !Number.isFinite(length) || length <= 0)
    throw new Error('Invalid music timeline or rendered clock');
  const byCard = new Map();
  let nextFrame = 0;
  for (const row of rows) {
    const [card, start, frames] = row.slice(0, 3).map(Number);
    if (![card, start, frames].every(Number.isInteger) || card < 0 || frames <= 0 || start !== nextFrame || byCard.has(card))
      throw new Error('Invalid or discontinuous rendered music clock');
    byCard.set(card, { start: start / fps, duration: frames / fps });
    nextFrame += frames;
  }
  if (Math.abs(nextFrame / fps - length) > 0.002) throw new Error('Music clock differs from assembled audio duration');
  function anchorTime(anchor) {
    const shot = plan.shots.find(item => item.id === anchor.shotId);
    const clock = shot && byCard.get(shot.card);
    if (!clock) throw new Error(`Music anchor ${anchor.shotId} is missing from the rendered edit`);
    const offset = anchor.atSeconds === 'end' ? clock.duration : anchor.atSeconds;
    if (!validOffset(offset) && anchor.atSeconds !== 'end') throw new Error('Invalid timeline anchor offset');
    if (offset > clock.duration + 1e-9) throw new Error(`Music anchor ${anchor.shotId} exceeds its actual rendered duration`);
    return Math.round((clock.start + offset) * 48000) / 48000;
  }
  return { byCard, anchorTime };
}

function resolveTimeline(plan, rows, fps, length) {
  const { anchorTime, byCard } = renderedClock(plan, rows, fps, length);
  return plan.spans.map(span => {
    const start = anchorTime(span.start), end = anchorTime(span.end), duration = end - start;
    if (span.auditionClock) {
      const actual = [...byCard.entries()].filter(([,c])=>c.start < end-1e-5 && c.start+c.duration > start+1e-5);
      if (actual.length !== span.auditionClock.length || actual.some(([index,c],i)=>{
        const expected = span.auditionClock[i];
        return plan.shots[index]?.id !== expected.shotId || Math.abs(c.duration-expected.durationSeconds)>0.001;
      })) throw new Error(span.id+': edit clock differs from the audition. Recheck the selected bars.');
    }
    const fadeIn = span.fadeInSeconds ?? 0, fadeOut = span.fadeOutSeconds ?? 0;
    if (duration <= 0 || fadeIn + fadeOut > duration + 1e-9) throw new Error(`Invalid span or overlapping fades: ${span.id}`);
    const errors = musicEnvelopeFindings(span.gain, duration);
    if (errors.length) throw new Error(`${span.id}: ${errors.join('; ')}`);
    return { ...span, startSeconds: start, endSeconds: end, durationSeconds: duration, fadeInSeconds: fadeIn, fadeOutSeconds: fadeOut };
  });
}

// Integrated loudness of one stretch of a file: -Infinity when nothing reaches the meter, NaN when it could not be read.
function loudness(file, start, duration) {
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(start), '-t', String(duration), '-i', file,
    '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const value = /"input_i"\s*:\s*"([^"]+)"/.exec(stderr || '')?.[1];
  return value === undefined ? NaN : value === '-inf' ? -Infinity : Number(value);
}

// mix.speechLufs is the measured speech the bed sits under; mix.maximumSeparationLu is the review
// line past which a span is reported as too quiet (our practice, bgm-scoring.md §2).
// mix.frontLufs is the level of a span marked front; without it such a span plays at the bed's level.
function renderTimeline(plan, rows, fps, length, target, output, mix = {}) {
  const spans = resolveTimeline(plan, rows, fps, length);
  if (!Number.isFinite(target)) throw new Error('Invalid music loudness target');
  // Resolve every anchor before invoking FFmpeg or touching a previously rendered bed.
  const warnings = [];
  const directory = fs.mkdtempSync(path.join(path.dirname(output), '.music-timeline-'));
  const ffmpeg = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const copies = new Map();
    for (const span of spans) {
      if (span.sourceSha256 && !copies.has(span.sourceSha256)) {
        const copy = path.join(directory, 'recording-' + copies.size);
        fs.copyFileSync(span.file, copy);
        if (createHash('sha256').update(fs.readFileSync(copy)).digest('hex') !== span.sourceSha256)
          throw new Error('Selected music file changed before rendering: '+span.cue);
        copies.set(span.sourceSha256,copy);
      }
      const source = copies.get(span.sourceSha256) ?? span.file;
      if (!fs.statSync(source).isFile()) throw new Error(`Missing music cue: ${span.cue}`);
      const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', source], { encoding: 'utf8' }).trim());
      if (!Number.isFinite(total)) continue;   // an unreadable length is the bed renderer's to report
      const available = total - (span.sourceStartSeconds ?? 0);
      // A short accent can use the remaining tail when it covers the entire authored hit.
      if (available <= 0 || (span.sourceStartSeconds && available < Math.min(0.5, span.durationSeconds) - 0.001)) throw new Error(`${span.id}: sourceStartSeconds leaves ${Math.max(0, available).toFixed(2)}s of cue ${span.cue} (${total.toFixed(3)}s long) — start it earlier`);
      if (span.auditionId && available < span.durationSeconds - 0.001)
        throw new Error(span.id+': selected recording would loop after the edit');
      if (available < span.durationSeconds - 0.001)
        warnings.push(`${span.id}: cue ${span.cue} has ${available.toFixed(1)}s from its start point for a ${span.durationSeconds.toFixed(1)}s span, so it loops — prepare a longer cue or shorten the span`);
    }
    const inputs = ['-f', 'lavfi', '-t', String(length), '-i', 'anullsrc=r=48000:cl=stereo'];
    const filters = [], labels = ['[0:a]'];
    for (const [index, span] of spans.entries()) {
      const cueList = path.join(directory, `cue-${index}.tsv`), bed = path.join(directory, `cue-${index}.wav`);
      // A loud unused tail must not lower the gain of the excerpt heard in the cut.
      const source = path.join(directory, `source-${index}.wav`);
      ffmpeg(['-ss', String(span.sourceStartSeconds ?? 0), '-i', copies.get(span.sourceSha256) ?? span.file, '-t', String(span.durationSeconds), '-c:a', 'pcm_f32le', source]);
      fs.writeFileSync(cueList, `0\t${source}\n`);
      execFileSync('bash', [path.join(__dirname, 'bgm-bed.sh'), bed, String(span.durationSeconds), String(span.front && Number.isFinite(mix.frontLufs) ? mix.frontLufs : target), cueList], { stdio: ['ignore', 'pipe', 'pipe'] });
      inputs.push('-i', bed);
      const gain = span.gain ? musicEnvelopeFilter([[0, span.durationSeconds, span.gain]]) : '';
      const fades = `${span.fadeInSeconds ? `afade=t=in:st=0:d=${span.fadeInSeconds},` : ''}${span.fadeOutSeconds ? `afade=t=out:st=${span.durationSeconds - span.fadeOutSeconds}:d=${span.fadeOutSeconds},` : ''}`;
      filters.push(`[${index + 1}:a]${gain}${fades}adelay=${Math.round(span.startSeconds * 48000)}S:all=1[m${index}]`);
      labels.push(`[m${index}]`);
    }
    filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,atrim=end_sample=${Math.round(length * 48000)}[out]`);
    const temporary = path.join(directory, 'bed.wav');
    ffmpeg([...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_f32le', temporary]);
    // What each span measures before ducking. Ducking only lowers it, so a span past the line is quiet everywhere.
    const speech = Number(mix.speechLufs), limit = Number.isFinite(Number(mix.maximumSeparationLu)) ? Number(mix.maximumSeparationLu) : 20;
    for (const span of spans) {
      if (span.durationSeconds < 0.5) continue;   // shorter than the meter's 400 ms block: nothing to claim
      const measured = loudness(temporary, span.startSeconds, span.durationSeconds);
      if (Number.isNaN(measured)) continue;       // unreadable is not the same as quiet
      span.measuredLufs = measured === -Infinity ? null : measured;
      if (measured === -Infinity) { warnings.push(`${span.id}: nothing in this span reaches the loudness meter — the music is absent here`); continue; }
      if (!Number.isFinite(speech)) continue;
      span.separationLu = Number((speech - measured).toFixed(1));
      if (span.separationLu > limit)
        warnings.push(`${span.id}: cue ${span.cue} sits ${span.separationLu} LU under the speech before ducking (review line ${limit} LU) — raise its gain, shorten its fades or start it later in the cue`);
    }
    fs.renameSync(temporary, output);
    return { version: 1, fps, durationSeconds: length, spans, warnings, review: 'not_reviewed' };
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

// The renderer and final verifier read the same frame clock. Check the emitted
// decisions again at assembly so a missing, stale or substituted score cannot pass.
function checkedScore(work, board, fps) {
  const file = name => path.join(work, name);
  const read = name => fs.readFileSync(file(name));
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const marker = fs.existsSync(file('sound-plan.json')) ? JSON.parse(read('sound-plan.json')) : {};
  const planHash = marker.files?.['music-timeline.json'];
  if (!planHash && !Array.isArray(board.MUSIC?.$timeline)) return;
  const planBytes = read('music-timeline.json');
  if (hash(planBytes) !== planHash) throw new Error('Stale compiled music timeline');
  const plan = JSON.parse(planBytes), clock = read('work/edit-timeline.tsv');
  const report = JSON.parse(read('work/music-timeline-resolved.json'));
  if (Math.abs(fps - report.fps) > 0.001 || report.planSha256 !== planHash || report.renderedClockSha256 !== hash(clock) || report.bedSha256 !== hash(read('work/bed.wav')))
    throw new Error('Rendered music no longer matches the plan, frame clock or score stem');
  const byCue = new Map(plan.spans.map(row => [row.cue, row.file]));
  const canonical = compileTimeline(board.MUSIC?.$timeline ? board.MUSIC : {$timeline:[]}, board.SCENES, cue => byCue.get(cue));
  const rows = clock.toString().trim().split('\n').map(line => line.split('\t'));
  const expected = resolveTimeline(canonical, rows, report.fps, report.durationSeconds);
  if (expected.length !== report.spans.length || expected.some((span,i) =>
    Object.entries(span).some(([key,value]) => JSON.stringify(report.spans[i]?.[key]) !== JSON.stringify(value))))
    throw new Error('Rendered score spans differ from the storyboard or edited timing');
  return report;
}

// Both taps use the same shot/span intersection after hook gain and ducking.
// Native sound can contain speech, ambience and effects on one track.
function passageMix(plan, report, rows, primary, bed, cards) {
  const {byCard} = renderedClock(plan,rows,report.fps,report.durationSeconds);
  const windows = [];
  for (const span of report.spans) {
    for (const [index,clock] of byCard) {
      const start = Math.max(span.startSeconds,clock.start);
      const end = Math.min(span.endSeconds,clock.start+clock.duration);
      if (end-start < 1/48000) continue;
      const card = cards[index];
      const row = {spanId:span.id, shotId:plan.shots[index].id, start, end,
        gainTime:start-span.startSeconds, sourceTime:(span.sourceStartSeconds ?? 0)+start-span.startSeconds};
      windows.push(row);
      if (end-start < 0.4) { row.status = 'short_window'; continue; }
      const voiced = card?.narration?.some(line=>line?.tts?.trim());
      const native = card?.sound?.audioSource === 'video' || card?.visual?.video?.clip;
      const a = loudness(primary,start,end-start), b = loudness(bed,start,end-start);
      row.primaryLufs = Number.isFinite(a) ? a : null;
      row.musicLufs = Number.isFinite(b) ? b : null;
      row.status = !voiced || a === -Infinity ? 'no_confirmed_speech' :
        !Number.isFinite(a) || !Number.isFinite(b) ? 'unmeasured' : native ? 'composite_proxy' : 'narration_window';
      if (['narration_window','composite_proxy'].includes(row.status)) row.differenceLu = Number((a-b).toFixed(1));
    }
  }
  return windows;
}

module.exports = { passageMix, checkedScore, comparePlaybackScore, timelineFindings, spottingReport, compileTimeline, renderedClock, resolveTimeline, renderTimeline };
if (require.main === module) {
  try {
    if (process.argv[2] === '--passage-mix') {
      const board = require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(process.argv[3],'utf8'));
      const read = name=>fs.readFileSync(name,'utf8');
      const plan = JSON.parse(read('music-timeline.json'));
      const report = JSON.parse(read('work/music-timeline-resolved.json'));
      const rows = read('work/edit-timeline.tsv').trim().split('\n').map(line=>line.split('\t'));
      const windows = passageMix(plan,report,rows,'work/narration.wav','work/bed-ducked.wav',board.SCENES);
      fs.writeFileSync('work/music-passage-mix.json',JSON.stringify({planSha256:report.planSha256,windows},null,2)+'\n');
      console.log('Post-duck music windows: work/music-passage-mix.json (native audio is a proxy)');
      return;
    }
    if (process.argv[2] === '--audit-playback') {
      const [boardFile, clockFile, fpsArg] = process.argv.slice(3);
      const board = require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(boardFile,'utf8'));
      const playback = board.SB_DOC?.playback;
      if (!Array.isArray(playback?.scoreCues) || !Array.isArray(board.MUSIC?.$timeline))
        throw new Error('Both the authored timeline and the final-cut scoreCues are required');
      const rows = fs.readFileSync(clockFile,'utf8').trim().split('\n').map(line => line.split('\t'));
      const fps = Number(fpsArg), last = rows.at(-1), length = (Number(last[1])+Number(last[2]))/fps;
      if (playback.timeline?.fps && playback.timeline.fps !== fps) throw new Error('Playback and supplied frame clocks differ');
      const plan = compileTimeline(board.MUSIC,board.SCENES,() => undefined);
      const spans = resolveTimeline(plan,rows,fps,length);
      const findings = comparePlaybackScore(board.MUSIC,playback.scoreCues,spans,fps,path.dirname(path.resolve(boardFile)));
      const {playbackEvidence} = require('./score-review.js');
      const finalCut = playbackEvidence(board,path.dirname(path.resolve(boardFile)));
      if (finalCut.status === 'unverified') findings.push('Unverified final-cut music: ' + finalCut.reason);
      if (finalCut.status === 'mismatch') findings.push(...finalCut.findings);
      console.log(JSON.stringify({findings, finalCut, listening:'not_reviewed'}));
      process.exitCode = findings.length ? 1 : 0;
      return;
    }
    const [planFile, clockFile, fps, length, target, output, speechLufs, maximumSeparationLu, frontLufs] = process.argv.slice(2);
    const planBytes = fs.readFileSync(planFile), clockBytes = fs.readFileSync(clockFile);
    const plan = JSON.parse(planBytes.toString('utf8'));
    const rows = clockBytes.toString('utf8').trim().split('\n').filter(Boolean).map(line => line.split('\t'));
    const result = renderTimeline(plan, rows, Number(fps), Number(length), Number(target), path.resolve(output),
      { speechLufs: speechLufs === undefined ? NaN : Number(speechLufs), maximumSeparationLu: maximumSeparationLu === undefined ? undefined : Number(maximumSeparationLu),
        frontLufs: frontLufs === undefined ? NaN : Number(frontLufs) });
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    result.planSha256 = hash(planBytes);
    result.renderedClockSha256 = hash(clockBytes);
    result.bedSha256 = hash(fs.readFileSync(output));
    fs.writeFileSync(path.join(path.dirname(output), 'music-timeline-resolved.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(`Music timeline: ${result.spans.length} span(s) resolved against rendered shots; gaps add no separate music`);
    const front = result.spans.filter(span => span.front).map(span => span.id);
    if (front.length) console.log(`── music in front (${frontLufs} LUFS, over shots without lines): ${front.join(', ')}`);
    for (const warning of result.warnings) console.log(`⚠ music ${warning}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
