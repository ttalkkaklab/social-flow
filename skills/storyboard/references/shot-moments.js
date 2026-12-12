(function (root) {
'use strict';
// A beat says what the audience must see. A moment says when they see it on one camera run.
// Reuse this interpretation in authoring, the review page, and the view sent to the adapter.
const commonJS = typeof module === 'object' && module.exports;
const video = () => commonJS ? require('./shot-video.js') : root.SHOT_VIDEO;
const acting = () => commonJS ? require('../../_shared/scene-acting.js') : root.SCENE_ACTING;
const LIMIT = 14;
const cuts = ['scene_start', 'setup_cut', 'time_cut', 'editorial_cut', 'duration_cut'];
const needs = ['opening', 'required', 'optional', 'none'];
const composed = board => board?.STORY?.shotVideoVersion === 2;
const text = s => typeof s === 'string' && s.trim().length > 0;
const main = card => card && !['outro','broll'].includes(card.type);
const keys = card => Array.isArray(card?.moments) ? [...new Set(card.moments.map(m => m?.beatKey))] :
  card?.pictureBeat ? [card.pictureBeat] : [];
const beatFor = (scene, key) => scene?.pictureBeats?.find(b => b.key === key);
const frameFor = (card, moment) => (card.visual?.guideFrames ?? []).find(row =>
  moment.pictureNeed === 'opening' ? row.triggers?.includes('opening') : row.momentIds?.includes(moment.id));
const pathFor = (card, moment) => moment.pictureNeed === 'opening' ? card.referenceImage : frameFor(card,moment)?.path;
const sourceIds = card => [...new Set((Array.isArray(card.moments) ? card.moments : []).map(m => m?.sourceShotId).filter(Boolean))];
// Captions describe the review tile. Updating one does not change a drawing, direction or request.
const performanceMoments = card => card.moments?.map(({caption, ...moment}) => moment);
function entersLater(card, id) {
  const [first,...later] = card.visual?.guideFrames ?? [];
  const present = first?.visibleSubjects ?? card.visual?.locationFrame?.headed;
  return !!(card.moments && Array.isArray(present) && !present.includes(id) &&
    later.some(row => row.visibleSubjects?.includes(id)));
}
const wanted = m => ['opening','required'].includes(m.pictureNeed);

function timing(card, scene, language) {
  const fps = scene?.videoDirection?.fps ?? 24;
  const range = card.timeline;
  const timed = range ? (range.endFrame - range.startFrame) / fps : 0;
  // The same event clock as speech planning adds successive actions and overlaps withGroup.
  // Untimed solo actions remain unresolved unless an author has supplied the total run.
  const written = (card.narration || []).filter(line => line?.tts?.trim());
  // The shot plan precedes casting and dialogue entry. Count locked source lines even at that stage.
  const lines = written.length ? written : keys(card).flatMap(key => {
    const span = beatFor(scene,key)?.sourceSpeech;
    return span?.text ? [{tts:span.text}] : [];
  });
  const events = card.performance || [];
  let unresolved = events.some(e => e.kind === 'action' && e.withGroup == null && e.durationSeconds == null);
  const clock = acting();
  const known = events.filter(e => e.kind !== 'action' || e.withGroup != null || e.durationSeconds != null);
  const estimate = clock.planScenePerformance({...card, narration:written.length ? card.narration : lines,
    timelineFps:fps, performance:known}, line => {
      const speech = clock.estimateSpeech(line.tts,language);
      if (!speech && text(line.tts)) unresolved = true;
      return speech?.seconds;
    }, {minimum:true}).durationSeconds;
  const supplied = Math.max(timed,card.duration || 0);
  const minimum = Math.max(supplied,estimate ?? 0);
  // An incomplete run may already be too long. Otherwise ask for its total before planning.
  const seconds = !supplied && unresolved && minimum <= LIMIT ? null : minimum || null;
  const frames = seconds === null ? null : Math.ceil(seconds * fps - 1e-6);
  const source = !seconds ? 'unknown' : timed && seconds === timed ? 'timeline' :
    seconds === card.duration || !lines.length ? 'staging' : 'speech_estimate';
  const edit = card.edit, edited = Number.isFinite(edit?.out) ? edit.out - (edit.in ?? 0) : null;
  return {seconds, frames, fps, source, edited};
}

/** Only materialize pictures the author requested. A later camera mark can illustrate a pose too. */
function guides(card) {
  const existing = card.visual?.guideFrames ?? [];
  const needed = new Set(card.moments.filter(m => m.pictureNeed !== 'none').map(m => m.id));
  const rows = existing.filter(row => !row.momentIds || row.cameraAnchor ||
    row.triggers.includes('opening') || row.momentIds.some(id => needed.has(id))).map(row => ({...row}));
  for (const moment of card.moments ?? []) {
    if (moment.pictureNeed === 'none') continue;
    const start = moment.pictureNeed === 'opening';
    const i = rows.findIndex(row => start ? row.triggers?.includes('opening') : row.momentIds?.includes(moment.id));
    const previous = rows[i];
    const row = {...previous, id:start ? 'opening' : previous?.id ?? moment.id,
      momentIds:[moment.id], triggers:previous?.triggers ?? [start ? 'opening' : 'continuity'],
      picture:moment.visible, required:wanted(moment) || !!previous?.cameraAnchor && !!previous.required};
    if (start && card.referenceImage) row.path = card.referenceImage;
    if (i >= 0) rows[i] = row;
    else if (start) rows.unshift(row);
    else {
      const end = rows.findIndex(g => g.cameraAnchor === 'end');
      rows.splice(end < 0 ? rows.length : end, 0, row);
    }
  }
  // A new pose can be inserted between already illustrated poses. Do not relabel their files.
  const order = new Map(card.moments.map((m,i) => [m.id,i]));
  const movable = row => !row.cameraAnchor && order.has(row.momentIds?.[0]);
  const sorted = rows.filter(movable).sort((a,b) => order.get(a.momentIds[0]) - order.get(b.momentIds[0]));
  let index = 0;
  return rows.map(row => movable(row) ? sorted[index++] : row);
}

function phases(scene, card) {
  return (card.moments ?? []).flatMap(m => {
    const beat = beatFor(scene, m.beatKey);
    return beat?.action ? [{...beat.action, beat:beat.key, momentId:m.id, opening:m.visible,
      required:wanted(m), image:pathFor(card,m) ?? null}] : [];
  });
}
function sameCamera(left, right, scene) {
  const a = left?.shot?.location?.staging?.camera?.at(-1), b = right?.shot?.location?.staging?.camera?.[0];
  const aa = left?.shot?.location, bb = right?.shot?.location;
  if (aa && bb && (aa.id !== bb.id || (aa.endStateId ?? aa.stateId) !== bb.stateId)) return false;
  // Before staging there may be no coordinates. Reuse the director's named camera setup.
  if (!a || !b) {
    const setup = beatFor(scene, keys(left).at(-1))?.setupId;
    return !!setup && setup === beatFor(scene, keys(right)[0])?.setupId;
  }
  const close = (x,y) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x-y) < 1e-5;
  return ['position','target'].every(key => a[key]?.length === 3 && b[key]?.length === 3 &&
    a[key].every((x,i) => close(x,b[key][i]))) && close(a.lensMm,b.lensMm) && close(a.rollDeg ?? 0,b.rollDeg ?? 0);
}
const signature = s => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Picture labels may name a clock or quote speech. Only production cues outside
// those quotes direct the model. Keep ordinary ratios (9:16) and ordinals.
const numberWords = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen';
const ordinalWords = 'first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth';
const frameCount = '(?:' + numberWords + '|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)';
const guideTime = [
  new RegExp('\\bframes?\\s*[:#-]?\\s+' + frameCount + '\\b|\\b' + frameCount + '[ -]frames?\\s+(?:later|earlier|after|before|into)\\b','i'),
  /\b(?:t|time|timestamp|timecode)\s*(?:[=:+-]\s*|is\s+)\d+(?:\.\d+)?\b/iu,
  /\b(?:frames?|seconds?|secs?|time)\s*[:#-]?\s*\d+(?:\.\d+)?\b|\bf#\d+\b/iu,
  /(?:^|[^\p{L}\p{N}])(?:\d+(?:\.\d+)?(?:st|nd|rd|th)?[\s-]*(?:s(?:ec(?:ond)?s?)?\b|ms\b|milliseconds?\b|frames?\b|giây|초|프레임|秒)|0{1,2}:[0-5]\d(?:[.:]\d+)?\b)/iu,
  new RegExp('\\b(?:' + numberWords + '|' + ordinalWords + '|half(?: a)?|a quarter(?: of a)?)[ -](?:seconds?|milliseconds?|secs?)\\b','i'),
  new RegExp('\\b(?:at|by|from|until|on|through|after)\\s+(?:the\\s+)?(?:seconds?|frames?)\\s+(?:' + numberWords + ')\\b','i'),
  /\b(?:a second (?:later|earlier|after|before|into)|(?:for|after|within|over|by) (?:about )?a second(?! [a-z]))\b/iu,
  /(?:^|\s)(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|일|이|삼|사|오|육|칠|팔|구|십)\s*초(?:\s*(?:후|에|뒤|간|부터|동안|째|쯤|전|경)|\s*$)/u,
];
function pictureClock(words) {
  const prose = String(words ?? '').replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^’\n]*’|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu,' ');
  return guideTime.some(pattern => pattern.test(prose));
}

function cardIssues(scene, card, language, first) {
  const issues = [];
  const issue = (code, detail, momentId, level = 'bad') => issues.push({code,level,where:card.id ?? 'new shot',
    what:code + ': ' + (card.id ?? 'new shot') + ' ' + detail, ...(momentId ? {momentId} : {})});
  const boundary = card.boundaryBefore;
  if (!cuts.includes(boundary?.kind) || !text(boundary?.reason) ||
      first !== undefined && first !== (boundary.kind === 'scene_start'))
    issue('shot_cut_unexplained', 'state why this camera run begins here. Keep consecutive sentences and poses in the same shot.');
  if (card.pictureBeat != null || !Array.isArray(card.moments) || !card.moments.length) {
    issue('moment_missing', 'bind the ordered beats to moments on this shot.');
    return issues;
  }
  const time = timing(card,scene,language);
  if (!time.seconds) issue('shot_time_unknown', 'stage the action or supply its lines before planning a take.',undefined,'warn');
  if (time.frames > time.fps * LIMIT || time.edited > LIMIT)
    issue('shot_over_14s', 'exceeds 14 seconds. Choose a natural cut after a complete thought or action.');
  const cameras = card.shot?.location?.staging?.camera ?? [];
  if (card.shot?.cameraWork?.technique === 'camera.static') {
    const setups = new Set(keys(card).map(key => beatFor(scene,key)?.setupId).filter(Boolean));
    const changed = cameras.some(c => ['position','target','lensMm','rollDeg'].some(k =>
      JSON.stringify(c[k] ?? 0) !== JSON.stringify(cameras[0][k] ?? 0)));
    if (setups.size > 1 || changed)
      issue('shot_path_discontinuous', 'changes the camera on a held shot. Stage a continuous route or choose a cut.');
  }
  const ids = new Set(), beats = new Set(), source = new Set(), states = new Set();
  let last = -1, previous;
  const rows = card.visual?.guideFrames ?? [];
  for (const [index, m] of card.moments.entries()) {
    const beat = beatFor(scene, m?.beatKey);
    if (!m || !text(m.id) || ids.has(m.id) || !beat || !text(m.visible) ||
        !needs.includes(m.pictureNeed) || !index && m.referenceUse === 'pose' || index && m.id === 'opening' || (index === 0) !== (m.pictureNeed === 'opening')) {
      issue('moment_invalid', 'give each moment its own ID, a known beat, a visible state and one opening at the start.',m?.id);
      continue;
    }
    if (pictureClock(m.visible) || pictureClock(m.caption))
      issue('moment_clock','describe the visible state in order and leave out picture times.',m.id);
    ids.add(m.id);
    const state = signature(m.visible);
    if (m.beatKey !== previous && beats.has(m.beatKey) || states.has(m.beatKey + ':' + state))
      issue('moment_replayed', 'repeats an earlier moment of ' + m.beatKey + '.', m.id);
    states.add(m.beatKey + ':' + state);
    if (m.sourceShotId && m.sourceMomentId) {
      const origin = m.sourceShotId + '/' + m.sourceMomentId;
      if (source.has(origin)) issue('moment_replayed','reuses ' + origin + '.',m.id);
      source.add(origin);
    }
    if (beat.action && !beats.has(m.beatKey) && !wanted(m))
      issue('moment_image_missing', 'needs a picture for the ' + beat.action.phase + ' of ' + beat.action.exchange,m.id);
    beats.add(m.beatKey);
    previous = m.beatKey;
    // Only the order of the descriptions is part of the model request. Existing Blender samples are optional.
    if (m.atFrame != null) {
      if (!Number.isSafeInteger(m.atFrame) || m.atFrame <= last || !index && m.atFrame !== 0 ||
          time.frames != null && m.atFrame >= time.frames)
        issue('moment_order', 'keep Blender samples in order within the shot or omit them.',m.id);
      else last = m.atFrame;
    }
    const row = frameFor(card,m);
    if (wanted(m) && (!row || !row.required)) issue('moment_image_missing','plan the required picture for ' + m.id,m.id);
    if (row && (m.pictureNeed === 'none' || row.cameraAnchor && m.referenceUse === 'pose'))
      issue('moment_invalid','a camera mark must describe its own composition. Check the picture assignment.',m.id);
    if (row && row.picture !== m.visible) issue('moment_image_stale','the picture still describes a different state for ' + m.id,m.id);
  }
  const guideIds = new Set(), linked = new Set(), paths = new Set();
  const pictured = card.moments.filter(m => m && m.pictureNeed !== 'none').map(m => m.id);
  let cursor = -1;
  for (const [i,row] of rows.entries()) {
    if (pictureClock(row.picture) && !row.momentIds) issue('moment_clock','remove timing from the camera picture.');
    const opening = !!row.triggers?.includes('opening');
    const file = opening ? card.referenceImage : row.path;
    if (file && paths.has(file)) issue('action_picture_duplicate','give each pictured moment a distinct source.',row.momentIds?.[0]);
    if (file) paths.add(file);
    if (opening !== (i === 0) || opening && (row.path && row.path !== card.referenceImage ||
        row.momentIds?.[0] !== card.moments[0]?.id) || !opening && row.cameraAnchor === 'start')
      issue('shot_opening_image','use referenceImage once, at the first moment.');
    if (row.id && guideIds.has(row.id)) issue('moment_invalid','duplicate picture ID ' + row.id);
    if (row.id) guideIds.add(row.id);
    if ((!row.momentIds?.length && !['via','end'].includes(row.cameraAnchor)) || row.momentIds?.length > 1)
      issue('moment_invalid','attach one moment or a camera mark to each guide.');
    for (const id of row.momentIds ?? []) {
      if (linked.has(id) || !ids.has(id)) issue('moment_invalid','check the guide for ' + id,id);
      const at = pictured.indexOf(id);
      if (at <= cursor) issue('moment_order','put the guides in the same order as the pictured moments.',id);
      cursor = at;
      linked.add(id);
    }
  }
  return issues;
}

/** Read the stored scene, before the adapter detaches the other shots. */
function sceneIssues(scene, cards, language, complete = false) {
  const found = [], seen = new Set(), sources = new Set();
  const plan = scene?.pictureBeats ?? [], order = new Map(plan.map((b,i) => [b.key,i]));
  let last = -1, previous;
  if (scene?.render?.mode && scene.render.mode !== 'generated_video') return found;
  for (const card of cards.filter(main)) {
    if (!video().isGeneratedShot(scene,card)) {
      for (const key of keys(card)) seen.add(key);
      previous = null;
      continue;
    }
    found.push(...cardIssues(scene,card,language,previous === undefined));
    const issue = (code,what,level = 'bad') => found.push({code,level,where:card.id,
      what:code + ': ' + card.id + ' ' + what});
    const cut = card.boundaryBefore?.kind;
    if (previous && (cut === 'duration_cut' || cut === 'setup_cut' && sameCamera(previous,card,scene))) {
      const left = timing(previous,scene,language), right = timing(card,scene,language);
      // Compare the unrounded durations. Only a complete request is rounded to frames.
      if (left.seconds && right.seconds && left.seconds + right.seconds <= LIMIT + 1e-9)
        issue('shot_merge_candidate','the view continues from ' + previous.id + ' within 14 seconds. Group the moments or state the actual editorial or time cut.');
    }
    for (const key of keys(card)) {
      const at = order.get(key);
      if (seen.has(key)) issue('moment_replayed','already staged ' + key + ' on another shot.');
      else if (at < last) issue('moment_order','stage ' + key + ' in story order.');
      seen.add(key);
      if (at !== undefined) last = at;
    }
    for (const id of sourceIds(card)) {
      if (sources.has(id)) issue('moment_replayed','already assigned source shot ' + id + '.');
      sources.add(id);
    }
    const end = signature(previous?.moments?.at(-1)?.visible);
    const start = signature(card.moments?.[0]?.visible);
    const action = signature(card.shot?.videoDesign?.action);
    if (previous && (action && action === signature(previous.shot?.videoDesign?.action) ||
        start && start !== end && Array.isArray(previous.moments) && previous.moments.some(m => signature(m?.visible) === start)))
      issue('moment_replayed','check for a repeated action across the cut from ' + previous.id + '.', 'warn');
    previous = card;
  }
  if (complete) for (const beat of plan) if (!seen.has(beat.key))
    found.push({level:'bad',code:'moment_missing',where:'scene ' + scene.no,
      what:'moment_missing: assign ' + beat.key + ' to a shot in scene ' + scene.no});
  return found;
}

const api = {LIMIT, cuts, needs, composed, keys, beatFor, frameFor, pathFor, sourceIds, wanted, entersLater, performanceMoments,
  timing, guides, phases, sameCamera, pictureClock, cardIssues, sceneIssues};
if (commonJS) module.exports = api;
else root.SHOT_MOMENTS = api;
})(typeof window === 'object' ? window : globalThis);
