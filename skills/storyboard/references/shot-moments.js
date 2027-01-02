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
const faceInGuide = (row,id) => row?.visibleRegions?.some(region =>
  region.actor === id && ['face','eyes','mouth'].includes(region.part));
// A head or a framed actor can identify a participant without promising a
// visible face. Keep that distinction for rear guides and cropped openings.
const guideShowsActor = (row,id) => row?.visibleSubjects?.includes(id) || !!faceInGuide(row,id) ||
  row?.framing?.subjectId === id || !!row?.visibleRegions?.some(r => r.actor === id && r.part === 'head');
// A measured target can frame a portrait. A staged head alone does not prove
// the actor faces the lens, but a facial guide does, even after an empty opening.
function measuredPortrait(card,id) {
  const visual = card.visual, view = visual?.camera?.view;
  if (!id || view?.subjectId !== id || !view.target || ['object','space'].includes(view.subjectType)) return;
  const visibility = visual.characterInputs?.find(person => person.character === id)?.visibility;
  if (['hands_only','body_only'].includes(visibility)) return;
  if (visibility === 'face_visible' || visual.guideFrames?.some(row => faceInGuide(row,id))) return 'face';
  if (visual.locationFrame?.headed?.includes(id)) return 'head';
}
function entersLater(card, id) {
  const [first,...later] = card.visual?.guideFrames ?? [];
  const present = first?.visibleSubjects ?? card.visual?.locationFrame?.headed;
  return !!(card.moments && Array.isArray(present) && !present.includes(id) && !guideShowsActor(first,id) &&
    later.some(row => guideShowsActor(row,id)));
}
const wanted = m => ['opening','required'].includes(m.pictureNeed);

function timing(card, scene, language) {
  return timingEvidence(card, scene, language).timing;
}

// Inspect the rest of a board even when one shot has broken performance references.
// Planning and execution still use the strict timing function.
function reviewTiming(card, scene, language) {
  try { return timing(card,scene,language); }
  catch (error) {
    return {seconds:null,frames:null,fps:scene?.videoDirection?.fps ?? 24,source:'unknown',edited:null,error:error.message};
  }
}

// A conditional preview needs the known floor even when timing() cannot size a call.
function timingEvidence(card, scene, language) {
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
  const unknownAction = events.some(e => e.kind === 'action' && e.withGroup == null && e.durationSeconds == null);
  let unknownSpeech = false;
  const clock = acting();
  const known = events.filter(e => e.kind !== 'action' || e.withGroup != null || e.durationSeconds != null);
  let rehearsed = 0;
  const estimate = clock.planScenePerformance({...card, narration:written.length ? card.narration : lines,
    timelineFps:fps, performance:known}, line => {
      const speech = clock.estimateSpeech(line.tts,language);
      // The author's reading includes pauses inside the line. The performance
      // clock adds lead-in, tail-out and any concurrent action separately.
      if (text(line.tts) && Number.isFinite(line.spokenSeconds) && line.spokenSeconds > 0) {
        if (line.spokenSeconds >= (speech?.seconds ?? 0)) rehearsed++;
        return Math.max(line.spokenSeconds,speech?.seconds ?? 0);
      }
      if (!speech && text(line.tts)) unknownSpeech = true;
      return speech?.seconds;
    }, {minimum:true}).durationSeconds;
  const supplied = Math.max(timed,card.duration || 0);
  const minimum = Math.max(supplied,estimate ?? 0);
  // An incomplete run may already be too long. Otherwise ask for its total before planning.
  const seconds = !supplied && (unknownAction || unknownSpeech) && minimum <= LIMIT ? null : minimum || null;
  const frames = seconds === null ? null : Math.ceil(seconds * fps - 1e-6);
  const source = !seconds ? 'unknown' : timed && seconds === timed ? 'timeline' :
    seconds === card.duration || !lines.length ? 'staging' :
    rehearsed === lines.length ? 'spoken_seconds' : rehearsed ? 'mixed_speech' : 'speech_estimate';
  const edit = card.edit, edited = Number.isFinite(edit?.out) ? edit.out - (edit.in ?? 0) : null;
  return {timing:{seconds, frames, fps, source, edited}, minimum, unknownSpeech,
    unknownAction:unknownAction && !supplied, empty:!range && card.duration == null && !events.length && !lines.length};
}

// Use the same normalized Blender samples for planning, staging and picture
// validity. The video adapter receives only the ordered descriptions.
function samplePositions(card, frames) {
  const rows = card.visual?.guideFrames ?? [];
  const nodes = card.moments.map(moment => ({moment}));
  const keys = card.shot?.location?.staging?.camera ?? [];
  const named = keys.filter(key => key.guideFrame != null);
  const marks = named.length ? named : keys.slice(1,-1);
  const last = frames == null ? null : frames - 1;
  // location-blender.py rounds up when an interior key falls between frames.
  const frameAt = at => Math.ceil(at * last - 1e-7);
  const fail = () => { throw new Error('moment_order: keep the Blender poses and camera guides in order on ' + card.id + '.'); };
  let cursor = 0, via = 0;
  for (const [i,row] of rows.entries()) {
    const id = row.momentIds?.[0], guideFrame = i + 1;
    const anchor = row.cameraAnchor;
    if (id) {
      cursor = nodes.findIndex(n => n.moment?.id === id);
      if (cursor < 0) fail();
    } else if (anchor === 'via' || anchor === 'end') {
      // An extra camera mark occupies a sample of its own.
      if (anchor === 'end') cursor = nodes.length;
      nodes.splice(cursor,0,{});
    } else continue;
    const node = nodes[cursor++];
    node.guideFrame = guideFrame;
    if (anchor === 'start') node.at = 0;
    if (anchor === 'end') node.at = 1;
    if (anchor === 'via') {
      const key = marks[via++];
      if (key && (key.guideFrame == null || key.guideFrame === guideFrame)) node.at = key.at;
    }
  }
  const result = new Map();
  let left = 0;
  for (const [i,node] of nodes.entries()) {
    const frame = node.moment?.atFrame;
    if (i === 0) node.at = 0;
    if (frame != null && last != null) {
      if (!Number.isSafeInteger(frame) || frame < 0 || frame > last ||
          node.at != null && frameAt(node.at) !== frame) fail();
      node.at ??= last ? frame / last : 0;
    }
    if (i === nodes.length - 1) node.at ??= 1;
    if (node.at == null || !i) continue;
    const start = nodes[left].at, steps = i - left;
    if (!(node.at > start && node.at <= 1) || last != null && frameAt(node.at) - frameAt(start) < steps) fail();
    for (let j=1; j<steps; j++) nodes[left+j].at = start + (node.at - start) * j / steps;
    left = i;
  }
  for (const node of nodes) if (node.guideFrame) result.set(node.guideFrame,node.at);
  return result;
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
    const row = {...previous, id:previous?.id ?? (start ? 'opening' : moment.id),
      momentIds:[moment.id], triggers:previous?.triggers ?? [start ? 'opening' : 'continuity'],
      picture:moment.visible, required:wanted(moment) || !!previous?.cameraAnchor && !!previous.required};
    if (previous && (previous.picture !== moment.visible || previous.momentIds && !previous.momentIds.includes(moment.id)))
      delete row.prompt;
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

/**
 * Resolve an explicit opt-in ordered list of production stills (`videoDirection.actionGuides`)
 * against `card.visual.guideFrames` without inventing timing or silently dropping entries.
 */
function resolveActionGuides(card, requested = card?.videoDirection?.actionGuides) {
  if (requested == null) return null;
  const where = card?.id ?? 'new shot';
  const fail = (code, detail) => { throw new Error(code + ': ' + where + ' ' + detail); };
  if (!Array.isArray(requested) || !requested.length)
    fail('action_guide_missing', 'actionGuides must list at least the opening still in order.');
  if (requested.length > 9)
    fail('shot_capacity_exceeded', 'actionGuides lists ' + requested.length + ' stills; gateway H3 accepts at most 9 pictures in total.');
  const rows = (card?.visual?.guideFrames ?? []).filter(row => !(row?.derived && row.cameraAnchor === 'end'));
  if (!Array.isArray(card?.moments) || !card.moments.length || !rows.length)
    fail('action_guide_missing', 'bind ordered moments and guideFrames before selecting actionGuides.');
  const effectivePath = (row, index) => index === 0 ? (card.referenceImage ?? row?.path) : row?.path;
  const entries = [];
  const seenIndices = new Set();
  const seenPaths = new Map();
  let lastIndex = -1;
  for (const raw of requested) {
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (!token) fail('action_guide_missing', 'each actionGuides entry must be a non-empty guide ID, moment ID or path.');
    const matches = [];
    rows.forEach((row, index) => {
      if (!row) return;
      if (row.id === token || row.momentIds?.includes(token) || (index === 0 && token === 'opening') ||
          effectivePath(row, index) === token || 'guide-' + (index + 1) === token) matches.push(index);
    });
    if (!matches.length)
      fail('action_guide_missing', 'actionGuides selects "' + token + '", which matches no guide frame on this shot.');
    if (matches.length > 1)
      fail('action_picture_duplicate', 'actionGuides selector "' + token + '" matches multiple guide frames; give each guide a distinct ID and picture.');
    const index = matches[0];
    if (seenIndices.has(index))
      fail('action_picture_duplicate', 'actionGuides selects "' + token + '" more than once.');
    if (!entries.length && index !== 0)
      fail('moment_order', 'actionGuides must start with the opening guide picture.');
    if (index <= lastIndex)
      fail('moment_order', 'actionGuides must list guide frames in performance order ("' + token + '").');
    const row = rows[index];
    if (!row.momentIds?.length && !row.cameraAnchor)
      fail('moment_invalid', 'selected guide "' + token + '" must bind to a moment or camera anchor.');
    const path = effectivePath(row, index);
    if (text(path)) {
      if (seenPaths.has(path))
        fail('action_picture_duplicate', 'actionGuides reuses "' + path + '" across "' + seenPaths.get(path) + '" and "' + token + '".');
      seenPaths.set(path, token);
    }
    seenIndices.add(index);
    lastIndex = index;
    entries.push({token, index, row, ...(text(path) ? {path} : {})});
  }
  const work = card.shot?.cameraWork;
  if (work?.technique && work.technique !== 'camera.static' && work.amplitude !== 'micro') {
    rows.forEach((row, index) => {
      if (row?.cameraAnchor && !seenIndices.has(index))
        fail('scene_camera_anchor_unbound', row.cameraAnchor + ' camera guide "' + (row.id ?? 'guide-' + (index + 1)) + '" must be included in actionGuides for this camera move.');
    });
  }
  const indices = entries.map(entry => entry.index);
  const momentIds = new Set(entries.flatMap(entry => entry.row.momentIds ?? []));
  return {indices, indexSet:seenIndices, momentIds, entries};
}

// Authoring requires local poses as well as the production pictures selected for submission.
function requiredGuideIndices(card) {
  let selected;
  if (card.videoDirection?.actionGuides) {
    try { selected = new Set(resolveActionGuides(card).entries.map(entry => entry.row)); }
    catch { /* cardIssues reports the invalid selection. Keep the default counts visible. */ }
  }
  return (card.visual?.guideFrames ?? []).flatMap((row, index) =>
    !row.triggers.includes('opening') && (row.required || row.cameraAnchor || selected?.has(row)) ? [index] : []);
}

function cameraEndpoint(card, end) {
  const location = card?.shot?.location;
  const key = location?.staging?.camera?.at(end ? -1 : 0);
  if (!key?.fromShot) return key;
  // Blender resolves a symbolic opening from the cast and the shot framing.
  // Ignore measurements left over from a different set or staging preview.
  const frame = card.visual?.locationFrame;
  if (!frame?.fingerprint || frame.fingerprint !== card.visual.stagingPreview?.fingerprint ||
      frame.set !== location.id || frame.stateId !== location.stateId ||
      frame.revision !== location.revision || frame.manifestSha256 !== location.manifestSha256) return;
  return end ? frame.endCamera ?? frame.camera?.end ?? frame.camera : frame.camera;
}
function sameCamera(left, right, scene) {
  const a = cameraEndpoint(left,true), b = cameraEndpoint(right,false);
  const aa = left?.shot?.location, bb = right?.shot?.location;
  if (aa && bb && aa.id !== bb.id) return false;
  if ((!aa || !bb) && left?.place && right?.place && left.place !== right.place) return false;
  // A pose or prop change may have a new state ID in the very same view.
  // Explicit endpoints establish camera continuity independently of those IDs.
  // Without coordinates, never infer continuity from the setup name across states.
  // Before staging there may be no coordinates. Reuse the director's named camera setup.
  if (!a || !b) {
    if (aa && bb && (aa.endStateId ?? aa.stateId) !== bb.stateId) return false;
    if (!a && !b && aa?.id && aa.id === bb?.id && aa.cameraId && bb.cameraId) return aa.cameraId === bb.cameraId;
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
function directionProse(words, script = []) {
  let body = String(words ?? '');
  // An approved line may itself quote someone. Match the full line before
  // removing any shorter quotations such as lettering in the picture.
  for (const line of [...script].filter(Boolean).sort((a,b) => b.length - a.length))
    body = body.replaceAll('"' + line + '"',' ').replaceAll('“' + line + '”',' ');
  return body.replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^’\n]*’|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu,' ');
}

function pictureClock(words) {
  const prose = directionProse(words);
  return guideTime.some(pattern => pattern.test(prose));
}

function timedPictureDirection(words) {
  if (!words) return false;
  // A line may mention a duration. A clock attached to a picture would
  // instead pin the model to a specific point in the shot.
  return directionProse(words).split(/[\n;]|[.!?](?=\s|$)/u).some(cue =>
    guideTime.some(pattern => pattern.test(cue)) &&
    /\b(?:pictures?|images?|references?|guides?|poses?|keyframes?|frames?|timecodes?|timestamps?)\b|\b(?:s\d+-guide-\d+|f#\d+)\b|(?:참조|이미지|프레임)/iu.test(cue));
}

// Keep the same viewing evidence in composition preview and the independent camera review.
function attentionIssues(scene, card, language, time = timing(card,scene,language)) {
  const issues = [];
  if (!card.moments?.length) return issues;
  const issue = (code, detail, momentId, level = 'bad') => issues.push({code,level,where:card.id ?? 'new shot',
    what:code + ': ' + (card.id ?? 'new shot') + ' ' + detail, ...(momentId ? {momentId} : {})});
  const plan = card.shot || {}, work = plan.cameraWork;
  const normalized = words => typeof words === 'string' ? words.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu,'') : '';
  const feel = normalized(plan.feel);
  if (!feel || [scene?.turn,scene?.event,card.summary,plan.info,card.visual?.camera?.view?.subject].some(line => normalized(line) === feel))
    issue('viewer_intent_review','name the expectation and the visible cue that changes it for the audience.',undefined,'warn');
  if (normalized(plan.info) && normalized(plan.info) === normalized(card.visual?.camera?.view?.subject))
    issue('viewer_evidence_review','distinguish what the viewer learns from the opening subject.',undefined,'warn');
  if (work && work.technique !== 'camera.static' && work.amplitude !== 'micro' && !work.speed)
    issue('camera_speed_review','compare the pace of the move with the action, arrival and time to read the result.',undefined,'warn');
  for (const m of card.moments) if (m?.requiresRead && !m.readWindow)
    issue('moment_read_required','give '+m.id+' the source interval the viewer needs to read this cue.',m.id);
  // A pose sample is not evidence that the audience saw it long enough.
  // These intervals live on the original shot clock, before trimming.
  const start = card.edit?.in ?? 0;
  const duration = card.timeline ? (card.timeline.endFrame-card.timeline.startFrame)/time.fps :
    card.duration ?? time.seconds;
  const end = card.edit?.out ?? duration;
  const windows = card.moments.filter(m => m?.readWindow !== undefined);
  let lastStart = -1;
  for (const m of windows) {
    const w = m.readWindow;
    if (!Number.isFinite(w?.start) || !Number.isFinite(w?.end) || w.start < 0 ||
        w.start < lastStart || w.end <= w.start) {
      issue('moment_read_window','give ' + m.id + ' a positive visible interval in viewing order, not ' + w?.start + 's to ' + w?.end + 's.',m.id);
      continue;
    }
    lastStart = w.start;
    if ((w.end-w.start)*time.fps < 1-1e-6)
      issue('moment_read_window','allow at least one complete frame for ' + m.id + ' and check readability at normal speed.',m.id);
    // How much of the interval is lost, so an edit that loses more is told from one that keeps it.
    const lost = (code, detail, seconds) => { issue(code, detail, m.id); issues.at(-1).seconds = seconds; };
    if (duration != null && w.end > duration + 1e-6)
      lost('moment_read_duration',m.id + ' needs the shot through ' + w.end + 's. Rehearse the action before shortening it.', w.end - duration);
    else if (w.start < start - 1e-6 || end != null && w.end > end + 1e-6)
      lost('moment_read_trim','keep ' + m.id + ' visible from ' + w.start + 's to ' + w.end + 's in the source.', Math.max(0, start - w.start) + Math.max(0, w.end - (end ?? w.end)));
  }
  // Two seconds per action is a review signal, never a minimum for an insert.
  if (end != null && card.moments.length > 1 && windows.length < card.moments.length &&
      end - start < 2 * card.moments.length)
    issue('moment_read_review','rehearse ' + card.moments.length + ' states in ' +
      Number((end-start).toFixed(3)) + 's. Mark the first readable clue, its change and the response with readWindow. Keep simultaneous cues together.',undefined,'warn');
  return issues;
}

// Concrete visual reasons a shared frame or continuous move cannot deliver both beats.
const VISUAL_CUT_CONSTRAINT = /\b(?:hid(?:e|es|den|ing)|conceal\w*|occlud\w*|obstruct\w*|block(?:s|ed|ing)|out of (?:sight|view|frame)|off[- ]?(?:screen|axis)|cannot (?:see|read|show|hold)|can't (?:see|read|show)|illegible|unreadable|too (?:small|far|wide|distant)|fine print|small (?:text|print|date|number|detail|lettering)|read(?:able)? (?:date|text|number|clasp|inscription|mark|screen|note)|engrav\w*|clasp|withhold\w*|without revealing|before revealing|spoil\w*|unseen by|behind (?:him|her|them|the)|back turned|opposite (?:side|angle|direction)|reverse (?:view|angle) reveals|cannot be (?:seen|read|shown)|upstag\w*|(?:face|expression|reaction|change)\b[^.;]{0,40}\b(?:smaller than|los(?:es?|ing) to)|smaller than[^.;]{0,30}\b(?:face|figure|action)|(?:is|are|as|stays?|remains?|makes?|leaves?)\b[^.;]{0,20}\b(?:small|tiny)(?: [\w-]+)? (?:face|figure)|(?<!no )(?:larger|bigger|louder|competing)\b[^.;]{0,40}\b(?:wins?|takes?|dominates?))\b|(?:얼굴|인물|사람|동작|변화)[^.]{0,12}(?:더\s*커서|밀리|밀린|밀려|묻히|묻힌|묻혀|보다\s*작)|가려|가리|보이지\s*않|안\s*보이|숨기|숨겨|읽을\s*수\s*없|읽히지\s*않|글씨|글자|작아|판독|식별|각인|잠금장치|시선\s*밖|프레임\s*밖|화면\s*밖|등\s*뒤|반대편|먼저\s*노출|스포일러|몰래/iu;
const hasVisualCutConstraint = words => text(words) && VISUAL_CUT_CONSTRAINT.test(words);

// Deletion review uses the older, broader predicate above. A join needs an
// affirmative loss. A staging instruction alone cannot establish that loss.
function joinLoss(words, subjectLoss) {
  return text(words) && words.split(/[.!?;\n]|\bbut\b/i).some(clause => {
    if (/\b(?:nothing|neither|never|no|not)\b|(?<!ca)n['’]t\b|(?:가리|가려지|묻히|밀리)지\s*않/iu.test(clause)) return false;
    // "Blocking her eyes" names a loss. Only strip generic staging terms
    // when the caller has no specific object to check.
    if (subjectLoss) return subjectLoss.test(clause);
    return hasVisualCutConstraint(clause.replace(/\b(?:blocking|behind the)\b|가리[키킨켜켰킬킵]/giu,' ')) ||
      coveredFace.test(clause) ||
      /(?:눈빛|시선|미소|표정|얼굴|변화).{0,80}(?:묻히|묻힌|묻혀|놓친|놓치)/u.test(clause);
  });
}

const requiredView = m => !!(m?.requiresRead || m?.pictureNeed === 'required' && m.readWindow);
const facialRead = /(?:눈빛|눈물|시선|미소|표정|얼굴|\b(?:face|eyes?|gaze|smile\w*|expression|flinch\w*|tears?)\b)/iu;
// The ordinary cut reason is weaker evidence than keepCutReason. Require
// the loss to affect the face itself, not a ring held below a visible face.
const hidesView = /\b(?:hid(?:e|es|den|ing)?|(?:block|conceal|obstruct)(?:s|ed|ing)?|(?:occlud|upstag)(?:e|es|ed|ing)|(?:cannot|can['’]t) (?:see|show|read))/iu;
const hiddenView = /(?:hidden|blocked|concealed|occluded|obstructed|upstaged)\b/iu;
const viewState = /(?:(?:is|are|was|were)(?: being)?|would be|(?:has|have|had|would have) been|stays?|remains?|gets?)\s+/iu;
const coveredFace = /(?:눈빛|눈물|시선|미소|표정|얼굴)(?:이|가|을|를|은|는)?\s*(?:\S+에\s*)?(?:가[려렸린릴림립]|가리(?![키킨켜켰킬킵])|묻히|묻혀|묻힌|밀리|밀린|보이지 않|안 보이)/u;
const facialLoss = new RegExp([
  hidesView.source + String.raw`\s+(?:(?:his|her|their|the|a|an|[\p{L}-]+['’]s|changing|startled|hopeful|embarrassed)\s+){0,3}` + facialRead.source,
  facialRead.source + /\s+/.source + viewState.source + hiddenView.source,
  // Allow "face blocked by his hand" while excluding "face blocked the ring".
  facialRead.source + /,?\s+/.source + hiddenView.source + /(?=\s*(?:$|,)|\s+(?:by|behind|from|in|at|when|while|as|during)\b)/.source,
  facialRead.source + /\s+/.source + '(?:' + viewState.source + ')?' +
    /(?:out of (?:view|frame|sight)|too (?:small|far|distant)|smaller than|loses? to|cannot be (?:seen|read|shown))\b/.source,
  coveredFace.source,
].join('|'),'iu');
function visualBoundary(card) {
  const role = card?.shot?.cutRole ?? card?.cutRole ?? card?.role;
  const reason = card?.boundaryBefore?.reason ?? card?.reason;
  const loss = joinLoss(card?.boundaryBefore?.keepCutReason ?? card?.keepCutReason);
  const first = card?.moments?.[0];
  const listener = (first ? requiredView(first) && facialRead.test([first.visible,first.actionCue?.response].join(' '))
    : requiredView(card) && (role === 'reaction' || facialRead.test([card.visible,card.summary,card.actionCue?.response].join(' ')))) &&
    joinLoss(reason, facialLoss);
  const isolated = (role === 'insert' || role === 'detail') &&
    (loss || requiredView(card) || !!card.moments?.some(requiredView) ||
      [reason,card.shot?.why,card.shot?.info].some(words=>joinLoss(words)));
  return {entrance:loss || listener || isolated, isolated};
}

function protectsVisualJoin(left, right) {
  return visualBoundary(left).isolated || visualBoundary(right).entrance;
}

function cardIssues(scene, card, language, first, timings) {
  const issues = [];
  const issue = (code, detail, momentId, level = 'bad') => issues.push({code,level,where:card.id ?? 'new shot',
    what:code + ': ' + (card.id ?? 'new shot') + ' ' + detail, ...(momentId ? {momentId} : {})});
  const design = card.shot?.videoDesign;
  const promptSource = card.visual?.video?.promptSource;
  if ([design?.before, design?.action, design?.after, card.timeline?.action, card.visual?.action,
      promptSource?.before, promptSource?.action, promptSource?.after].some(words => timedPictureDirection(words)))
    issue('moment_clock','describe the picture sequence without frame numbers or time offsets.');
  const boundary = card.boundaryBefore;
  if (!cuts.includes(boundary?.kind) || !text(boundary?.reason) ||
      first !== undefined && first !== (boundary.kind === 'scene_start'))
    issue('shot_cut_unexplained', 'state why this camera run begins here. Keep consecutive sentences and poses in the same shot.');
  if (card.pictureBeat != null || !Array.isArray(card.moments) || !card.moments.length) {
    issue('moment_missing', 'bind the ordered beats to moments on this shot.');
    return issues;
  }
  const time = reviewTiming(card,scene,language);
  if (time.error) {
    issue('shot_performance_invalid',time.error);
    return issues;
  }
  if (!time.seconds) issue('shot_time_unknown', 'stage the action or supply its lines before planning a take.',undefined,'warn');
  const routeLimit = timings?.length ? joinLimit([card], timings) : LIMIT;
  const long = (code, detail) => { issue(code, detail); issues.at(-1).seconds = Math.max(time.frames / time.fps || 0, time.seconds ?? 0, time.edited ?? 0); };
  if (time.frames > time.fps * LIMIT || time.edited > LIMIT)
    long('shot_over_14s', 'exceeds 14 seconds. Choose a natural cut after a complete thought or action.');
  else if (routeLimit > 0 && routeLimit < LIMIT && ((time.seconds != null && time.seconds > routeLimit + 1e-9) || (time.edited != null && time.edited > routeLimit + 1e-9)))
    long('shot_over_route_limit', 'exceeds the selected video route ceiling of ' + routeLimit + ' seconds. Split at a completed thought or action.');
  issues.push(...attentionIssues(scene,card,language,time));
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
    const cue = m.actionCue;
    if (cue && (cue.atSeconds !== undefined || cue.basisSeconds !== undefined))
      issue('action_cue_timed', 'omit per-action timestamps (atSeconds/basisSeconds); express action speed through the total shot or scene duration.',m.id);
    if (cue && !text(cue.response) && !text(cue.consequence))
      issue('action_cue_empty', 'describe a response or lasting consequence, or omit the cue.',m.id);
    if (pictureClock(m.visible) || pictureClock(m.caption) || pictureClock(cue?.response) || pictureClock(cue?.consequence))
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
  if (card.videoDirection?.actionGuides !== undefined) {
    try { resolveActionGuides(card); }
    catch (error) {
      const colon = error.message.indexOf(':');
      const code = colon > 0 ? error.message.slice(0, colon) : 'moment_invalid';
      const prefix = code + ': ' + (card.id ?? 'new shot') + ' ';
      const detail = error.message.startsWith(prefix) ? error.message.slice(prefix.length) : error.message.slice(colon + 1).trim();
      issue(code, detail);
    }
  }
  if (!issues.some(row => row.level === 'bad')) {
    try { samplePositions(card,time.frames); }
    catch (error) {
      if (!error.message.startsWith('moment_order:')) throw error;
      issue('moment_order','leave space for each Blender pose between the surrounding camera marks and poses.');
    }
  }
  return issues;
}

function supplied(card) {
  const v = card.visual || {};
  return v.reuse !== undefined || ['recording','screencast'].includes(v.source) ||
    v.picture === 'recording' || (v.source === 'stock' && text(v.clip));
}

// A route can impose a shorter ceiling. Ignore other shots in the same scene.
function joinLimit(pair,timings=[]) {
  const rows = timings.filter(t=>pair.some(s=>s.scene===t.sceneNo && (!t.shotIds?.length || t.shotIds.includes(s.id))));
  if (['engine','model','resolution','tool','fps'].some(k=>new Set(rows.map(t=>t[k]).filter(Boolean)).size>1)) return 0;
  return Math.min(LIMIT,...rows.map(t=>t.maxSeconds).filter(n=>Number.isFinite(n) && n>0));
}

// Keep this input separate from single-shot timings. Only the current
// multi-shot candidate may use a combined operation and its voice policy.
function joinAssessment(cards,timings=[],context) {
  if (cards.length<2 || new Set(cards).size!==cards.length)
    return {limit:joinLimit(cards,timings),provisional:false};
  const separate = {limit:0,provisional:false};
  if (cards.some(supplied)) return separate;
  const sameScene=cards.every(c=>c.scene===cards[0].scene);
  const exact=sameScene ? context?.resolveJoin?.(cards) : undefined;
  if (exact?.status==='incompatible') return separate;
  const bound=exact?.shotIds?.length===cards.length && cards.every((c,i)=>c.id && c.id===exact.shotIds[i]);
  const verified=bound && exact.status==='verified' && text(exact.tool) && text(exact.operation) &&
    Number.isFinite(exact.fps) && exact.fps>0 && Number.isFinite(exact.maxSeconds) && exact.maxSeconds>0;
  const matches=cards.map(c=>exact?.stale ? [] : context?.rowsFor?.(c) ??
    (context?.rows ?? timings).filter(t=>c.scene===t.sceneNo && (!t.shotIds?.length || c.id && t.shotIds.includes(c.id))));
  const rows=[...new Set(matches.flat())];
  if (['engine','model','resolution','operation','fps'].some(key=>new Set(rows.map(r=>r[key]).filter(Boolean)).size>1))
    return separate;
  const tools=new Set(rows.map(r=>r.tool).filter(Boolean));
  const changedTool=tools.size>1 || verified && tools.size && !tools.has(exact.tool);
  if (changedTool && !verified) return separate;
  const validCap=n=>Number.isFinite(n) && n>0;
  // An exact same-scene projection already includes its outgoing handle.
  // Across scenes carry the final take's handle once, never the earlier ones.
  const closingCaps=matches.at(-1).map(r=>r.joinMaxSeconds).filter(n=>Number.isFinite(n) && n>=0);
  const limit=Math.min(LIMIT,...(verified ? [exact.maxSeconds] : [...rows.map(r=>r.maxSeconds).filter(validCap),...closingCaps]));
  const lines=cards.map(c=>(c.narration ?? []).filter(l=>text(l?.tts)));
  if (!lines.some(group=>group.length)) return {limit,provisional:false};
  const usable=matches.every(list=>list.length && list.every(t=>validCap(t.maxSeconds) &&
    !['limits_unknown','not_verified','mixed_media'].includes(t.status)));
  const policies=rows.map(r=>r.joinVoice);
  const agreed=matches.every(list=>list.length) && policies.every(p=>p && p.mode===policies[0].mode && p.limit===policies[0].limit);
  const policy=bound && exact.joinVoice || (!changedTool && agreed && policies[0]);
  const known=policy && (policy.mode==='external' ? policy.limit===0 :
    ['physical','native_all'].includes(policy.mode) && Number.isInteger(policy.limit) && policy.limit>0);
  const uncertain=lines.flat().some(l=>!text(l.speaker) || !['on_screen','off_screen','voiceover'].includes(l.delivery));
  const counts=l=>text(l.speaker) && (policy?.mode!=='physical' || ['on_screen','off_screen'].includes(l.delivery));
  const speakers=lines.map(group=>new Set(group.filter(counts).map(l=>l.speaker)));
  const total=new Set(speakers.flatMap(group=>[...group])).size;
  if (known && policy.mode!=='external' && total>policy.limit) return separate;
  const pressure=!speakers.some(group=>group.size===total);
  const provisional=uncertain || !verified && (!usable || !!exact) || (!known && pressure);
  return {limit,provisional};
}

// Rehearse the performance before accepting the durations of the separate calls.
// Require consolidation for a shared camera. Different pictures with a shared
// presenter only warrant a review. Never shorten a take or change the generation clock.
function reviewCameraRuns(scene, cards, language, timings,joinContext) {
  const findings = [];
  let run = [], seconds = 0, continuous = true;
  function flush() {
    if (run.length > 1) {
      const {limit,provisional} = joinAssessment(run,timings,joinContext);
      if (provisional) joinContext?.unverified?.(run);
      const ids = run.map(s => s.id);
      const code = continuous ? 'shot_merge_candidate' : 'shot_run_review';
      const instruction = continuous
        ? 'Use one shot, one opening and ordered reference images in one prompt. If a longer hold is essential, document it in keepCutReason.'
        : 'Rehearse one continuous presentation with ordered picture guides. Check framing, holds and the final reaction.';
      const mergePlan = continuous ? {
        sourceShotIds:ids, ...(provisional && {provisional:true}), estimatedSeconds:Number(seconds.toFixed(3)), maxSeconds:limit,
        pictures:run.flatMap(s => (s.moments ?? []).filter(m => wanted(m)).map(m => ({
          shotId:s.id, momentId:m.id, beatKey:m.beatKey,
          role:s === run[0] && m.pictureNeed === 'opening' ? 'opening' : 'guide'
        })))
      } : undefined;
      findings.push({level:continuous ? 'bad' : 'warn',code,where:ids[0],ids,...(mergePlan && {mergePlan}),
        what:code + ': ' + ids.join(' → ') + ' needs about ' + Number(seconds.toFixed(3)) +
          's of performance within ' + limit + 's. ' + instruction});
    }
    run = [];
    seconds = 0;
    continuous = true;
  }
  function presenter(card) {
    const speaker = card.narration?.[0]?.speaker;
    return speaker && card.narration.every(l => l.speaker === speaker &&
      ['on_screen','off_screen','voiceover'].includes(l.delivery)) ? speaker : undefined;
  }
  const rows = cards.map(card => {
    if (!card?.id || !video().isGeneratedShot(scene,card) || supplied(card) || card.timeline ||
        card.edit?.in != null || card.edit?.out != null || card.visual?.video?.path ||
        !Array.isArray(card.moments) || !card.moments.length ||
        card.moments?.some(m => m.requiresRead || m.readWindow) ||
        card.narration?.some(l => !text(l?.tts) || l.voiceoverKind === 'inner_thought')) return;
    // Silent action has no speech clock. Preserve the staged length in full.
    const time = reviewTiming(card.narration?.length ? {...card,duration:undefined} : card,scene,language);
    if (time.seconds) return {card,seconds:time.seconds};
  });
  function compatible(left,right) {
    const boundary = right?.card.boundaryBefore;
    return left && right && ['setup_cut','duration_cut'].includes(boundary?.kind) &&
      !text(boundary.keepCutReason) && !protectsVisualJoin(left.card,right.card) && left.card.scene === right.card.scene &&
      !(left.card.sequence && right.card.sequence && left.card.sequence !== right.card.sequence) &&
      left.seconds + right.seconds <= joinAssessment([left.card,right.card],timings,joinContext).limit + 1e-9;
  }
  // Reserve same-camera joins before considering a presenter over cutaways.
  // Otherwise a preceding cutaway can swallow the first half of a required join.
  const fixed = rows.map((row,i) => compatible(rows[i-1],row) && sameCamera(rows[i-1].card,row.card,scene));
  for (const [i,row] of rows.entries()) {
    if (!row) { flush(); continue; }
    const {card} = row;
    const prev = run.at(-1);
    if (prev) {
      const voice = presenter(card);
      const shared = !fixed[i-1] && !fixed[i+1] && voice && presenter(prev) === voice &&
        [prev,card].some(s => s.narration.some(l => l.delivery !== 'on_screen'));
      if (!compatible(rows[i-1],row) || (!fixed[i] && !shared) ||
          seconds + row.seconds > joinAssessment([...run,card],timings,joinContext).limit + 1e-9) flush();
      else continuous = fixed[i];
    }
    run.push(card);
    seconds += row.seconds;
  }
  flush();
  return findings;
}

/** Read the stored scene, before the adapter detaches the other shots. */
function sceneIssues(scene, cards, language, complete = false, timings, joinContext) {
  const found = [], seen = new Set(), sources = new Set();
  const plan = scene?.pictureBeats ?? [], order = new Map(plan.map((b,i) => [b.key,i]));
  let last = -1, previous;
  if (scene?.render?.mode && scene.render.mode !== 'generated_video') return found;
  const runs = reviewCameraRuns(scene,cards,language,timings,joinContext);
  // Do not turn a presenter review into a blocking merge merely because
  // two different cameras share a room and both calls happen to be short.
  const covered = new Set(runs.flatMap(r => r.mergePlan ? r.ids : r.ids.slice(1)));
  const generatedCards = [];
  let fragRun = [], fragSeconds = 0;
  function flushFragmented() {
    if (fragRun.length >= 3) {
      const {limit:ceiling,provisional} = joinAssessment(fragRun,timings,joinContext);
      if (provisional) joinContext?.unverified?.(fragRun);
      const ids = fragRun.map(s => s.id ?? 'new shot');
      found.push({level:'warn',code:'fragmented_exchange_review',where:ids[0],ids,
        what:'fragmented_exchange_review: ' + ids.join(' → ') + ' splits one continuous place into ' +
          fragRun.length + ' short cuts (~' + Number(fragSeconds.toFixed(2)) + 's total; route ceiling ' + ceiling +
          's). Name the change each cut lets the viewer see. Join the cuts that only follow a speaker, pose or prop. Keep a cut whose change a shared view hides, makes illegible or leaves smaller than a competing face or action, and say which in boundaryBefore.keepCutReason.'});
    }
    fragRun = [];
    fragSeconds = 0;
  }
  for (const card of cards.filter(main)) {
    if (!video().isGeneratedShot(scene,card)) {
      flushFragmented();
      for (const key of keys(card)) seen.add(key);
      previous = null;
      continue;
    }
    generatedCards.push(card);
    found.push(...cardIssues(scene,card,language,previous === undefined,timings));
    const issue = (code,what,level = 'bad') => found.push({code,level,where:card.id,
      what:code + ': ' + card.id + ' ' + what});
    const cut = card.boundaryBefore?.kind;
    const from = previous?.shot?.location, to = card.shot?.location;
    const samePlace = from?.id && to?.id ? from.id === to.id &&
      (from.endStateId ?? from.stateId) === to.stateId : text(scene.place) || text(scene.locationId);
    if (!scene?.videoDirection?.stagedAction && !supplied(card)) {
      const cardTime = reviewTiming(card,scene,language).seconds;
      const prevTime = previous && !supplied(previous) ? reviewTiming(previous,scene,language).seconds : null;
      const joined = previous && samePlace && cut !== 'time_cut' && !protectsVisualJoin(previous,card) && cardTime && prevTime;
      if (joined && prevTime + cardTime <= joinAssessment([previous,card],timings,joinContext).limit + 1e-9) {
        if (fragRun.length && fragSeconds+cardTime > joinAssessment([...fragRun,card],timings,joinContext).limit+1e-9)
          flushFragmented();
        if (!fragRun.length) { fragRun.push(previous); fragSeconds = prevTime; }
        fragRun.push(card);
        fragSeconds += cardTime;
      } else {
        flushFragmented();
        if (cardTime) { fragRun = [card]; fragSeconds = cardTime; }
      }
    } else {
      flushFragmented();
    }
    if (previous && !covered.has(previous.id) && !covered.has(card.id) && !protectsVisualJoin(previous,card) && !supplied(previous) && !supplied(card) &&
        !text(card.boundaryBefore?.keepCutReason) && (cut === 'duration_cut' || cut === 'setup_cut' &&
          (sameCamera(previous,card,scene) || (samePlace && !scene?.videoDirection?.stagedAction)))) {
      const left = reviewTiming(previous,scene,language), right = reviewTiming(card,scene,language);
      // Planning either side depends on the length of this whole run. The
      // unresolved card already has its own warning from cardIssues.
      if (!!left.seconds !== !!right.seconds) {
        const known = left.seconds ? previous : card, missing = left.seconds ? card : previous;
        found.push({level:'warn',code:'shot_time_unknown',where:known.id,
          what:'shot_time_unknown: time ' + missing.id + ' before deciding whether to split it from ' + known.id + '.'});
      }
      // Compare the unrounded durations. Only a complete request is rounded to frames.
      const {limit:ceiling,provisional} = joinAssessment([previous,card],timings,joinContext);
      if (left.seconds && right.seconds && left.seconds + right.seconds <= ceiling + 1e-9) {
        if (provisional) joinContext?.unverified?.([previous,card]);
        covered.add(previous.id);
        covered.add(card.id);
        issue('shot_merge_candidate','stage the exchange from ' + previous.id + ' in one shot and one prompt within ' + ceiling + ' seconds. For a necessary cut give boundaryBefore.keepCutReason or mark the actual editorial or time cut.');
      }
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
  flushFragmented();
  if (generatedCards.length >= 3 && generatedCards.every(c => !supplied(c) && Number.isFinite(c.duration) && c.duration > 0 &&
      !(c.narration ?? []).some(l => text(l?.tts)) && !keys(c).some(k => text(beatFor(scene,k)?.sourceSpeech?.text)) &&
      !(c.performance ?? []).some(e => e?.kind === 'action' && Number.isFinite(e.durationSeconds)))) {
    const uniqueDurations = new Set(generatedCards.map(c => Number(c.duration.toFixed(3))));
    if (uniqueDurations.size === 1) {
      const firstId = generatedCards[0].id ?? 'scene ' + scene.no;
      found.push({level:'warn',code:'uniform_duration_guess',where:firstId,
        what:'uniform_duration_guess: ' + generatedCards.map(c => c.id ?? 'shot').join(', ') +
          ' assign identical ' + generatedCards[0].duration + 's typed durations without timed dialogue or action beats. Time the actual spoken lines and overlapping actions against the verified route ceiling instead of dividing total runtime by an average shot length.'});
    }
  }
  if (complete) for (const beat of plan) if (!seen.has(beat.key))
    found.push({level:'bad',code:'moment_missing',where:'scene ' + scene.no,
      what:'moment_missing: assign ' + beat.key + ' to a shot in scene ' + scene.no});
  found.push(...runs);
  return found;
}

const api = {LIMIT, cuts, needs, supplied, joinLimit, joinAssessment, composed, keys, beatFor, frameFor, pathFor, sourceIds, wanted, entersLater, guideShowsActor, measuredPortrait, performanceMoments, hasVisualCutConstraint, visualBoundary, protectsVisualJoin,
  timing, reviewTiming, timingEvidence, samplePositions, guides, phases, resolveActionGuides, requiredGuideIndices, sameCamera, directionProse, pictureClock, timedPictureDirection, attentionIssues, cardIssues, sceneIssues};
if (commonJS) module.exports = api;
else root.SHOT_MOMENTS = api;
})(typeof window === 'object' ? window : globalThis);
