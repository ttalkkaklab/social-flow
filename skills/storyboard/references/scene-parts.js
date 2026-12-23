(function (root) {
'use strict';
const commonJS = typeof module === 'object' && module.exports;
const { orderedSpeech } = commonJS ? require('./scene-direction.js') : root.SCENE_DIRECTION;
const { framePlan } = commonJS ? require('./render-routing.js') : root.RENDER_ROUTING;
const shotVideo = commonJS ? require('./shot-video.js') : root.SHOT_VIDEO;
const spoken = cards => [...new Set(cards.flatMap(orderedSpeech).filter(line => line.tts?.trim()).map(line => line.speaker).filter(Boolean))];

// A storyboard scene is one place, one continuous stretch of time and one event (user directive
// 2026-12-03). One model call has its own length and voice limits, so a scene longer than one
// call is generated in parts, S#3-A and S#3-B. Parts never renumber scenes: `scene.parts` lists
// where each later part starts and that part's own direction. Part A uses the scene's own fields.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Fields that describe one model call. A later part gives its own or goes without.
const TAKE_FIELDS = ['prompt', 'promptDrafts', 'durationSeconds', 'audio', 'referenceContinuity', 'h3Pacing', 'sourceVideoPath', 'motionReferencePaths', 'continuation'];

/** The key a take is stored under: "3" for a scene generated in one call, "3-B" for a part. */
const takeKey = (sceneNo, part) => part ? sceneNo + '-' + part : String(sceneNo);
const takeLabel = (sceneNo, part) => 'scene ' + takeKey(sceneNo, part);

/** The scene's parts in playback order, [{letter, shotIds}], or [] for a scene generated in one call. */
function sceneParts(scene, cards) {
  const starts = (scene?.parts ?? []).map(part => part.from);
  if (!starts.length) return [];
  const ids = cards.map(card => card.id);
  const at = starts.map(id => ids.indexOf(id));
  at.forEach((index, i) => {
    if (index < 1) throw new Error(`scene_part_boundary: part ${LETTERS[i + 1]} of scene ${scene.no} must start at one of its shots after the first, not ${starts[i]}`);
    if (i && index <= at[i - 1]) throw new Error(`scene_part_boundary: the parts of scene ${scene.no} start at later shots in playback order`);
  });
  if (at.length >= LETTERS.length) throw new Error(`scene_part_boundary: scene ${scene.no} has more parts than letters`);
  const edges = [0, ...at, ids.length];
  return edges.slice(0, -1).map((start, i) => ({letter:LETTERS[i], shotIds:ids.slice(start, edges[i + 1])}));
}

/**
 * The scene's generation units in playback order, [{key, shotIds}]: its shots on a shot-video board
 * (shot-video.js), else its parts keyed by letter. [] when one call covers the whole scene.
 */
function sceneUnits(board, scene, cards, record) {
  if (record) return require('./shot-groups.js').units(board,scene.no,record);
  shotVideo.assertVersion(board);
  return shotVideo.isShotVideo(board) ? shotVideo.shotUnits(cards)
    : sceneParts(scene, cards).map(({letter, shotIds}) => ({key:letter, shotIds}));
}

/** Write-time problems with a scene's parts, as messages. */
function partProblems(scene, cards) {
  if (!scene?.parts?.length) return [];
  try { sceneParts(scene, cards); } catch (error) { return [error.message]; }
  const problems = [];
  if (scene.videoDirection?.oneTake) problems.push(`scene_part_one_take: scene ${scene.no} is one uninterrupted take; it has no parts`);
  for (const [i, part] of scene.parts.entries()) {
    const first = cards.find(card => card.id === part.from);
    if (first?.timeline?.transitionCue || first?.transitionCue)
      problems.push(`scene_part_transition: ${part.from} needs its preceding shot for the authored transition cue; start part ${LETTERS[i + 1]} at another shot`);
    if (scene.videoDirection?.audio && (!part.videoDirection?.audio || part.videoDirection.audio.path === scene.videoDirection.audio.path))
      problems.push(`scene_part_audio: scene ${scene.no} has a scene-length track; give part ${LETTERS[i + 1]} its own edited track, and the scene part A's`);
  }
  // A part is its own generation, so an exchange's start, change and reaction stay in one part.
  const split = (commonJS ? require('./action-exchanges.js') : root.ACTION_EXCHANGES)?.partProblem(scene, cards);
  if (split) problems.push(split);
  return problems;
}

const castIds = value => [].concat(value || []).map(person => typeof person === 'string' ? person : person?.id).filter(Boolean);

function localTimeline(timeline, offset, first) {
  if (!timeline) return;
  const shift = rows => rows.map(row => ({...row, frame:row.frame - offset}));
  return {...timeline, startFrame:timeline.startFrame - offset, endFrame:timeline.endFrame - offset,
    transition:first ? 'open' : timeline.transition,
    ...(timeline.images ? {images:shift(timeline.images)} : {}),
    ...(timeline.dialogueCues ? {dialogueCues:shift(timeline.dialogueCues)} : {})};
}

function rebaseStoryboardKeyframes(visual, shotStart, offset, fps) {
  const frames = visual?.frames;
  if (!frames?.storyboardKeyframes || frames.keyframes !== undefined) return visual;
  const storyboardKeyframes = frames.storyboardKeyframes.map(pin => {
    if (pin.startFrame === undefined) return pin;
    const frame = pin.startFrame < shotStart && pin.startSeconds !== undefined
      ? shotStart + Math.round(pin.startSeconds * fps) : pin.startFrame;
    return {...pin, startFrame:frame - offset};
  });
  return {...visual, frames:{...frames, storyboardKeyframes}};
}

function splitOpening(card) {
  return card.timeline?.images?.find(pin => pin.role === 'start')?.path ?? card.referenceImage ??
    (framePlan(card).start || undefined);
}

function bindBoundaryFrame(part, card, role, pin, sceneOwnsFrames) {
  const images = card.timeline?.images ?? [];
  const sameFrame = image => image.frame === pin.frame && ['start','end','keyframe'].includes(image.role);
  const previous = sceneOwnsFrames ? part.frames?.[role] : framePlan(card)[role];
  if (previous && previous !== pin.path || images.some(image => sameFrame(image) && image.path !== pin.path))
    throw new Error('scene_image_conflict: split ' + role + ' of ' + card.id + ' has two different pictures');
  if (sceneOwnsFrames) {
    part.frames ??= {};
    part.frames[role] = pin.path;
  }
  if (card.timeline && (!sceneOwnsFrames || images.some(sameFrame))) {
    card.timeline = {...card.timeline, images:[...images.filter(image => !sameFrame(image)), {...pin, role}]};
  } else if (!sceneOwnsFrames) {
    const frames = {...card.visual?.frames, [role]:pin.path};
    frames.mode = role === 'end' || framePlan(card).end ? 'first_last' : frames.mode ?? 'first';
    card.visual = {...card.visual, frames};
  }
}

function assignGroups(scene, groups, cards, numbers) {
  const fps = scene.videoDirection?.fps ?? 24;
  const sceneOwnsFrames = scene.frames !== undefined || scene.speakers !== undefined;
  let seconds = 0;
  const byId = new Map(cards.map(card => {
    const start = card.timeline?.startFrame ?? Math.round(seconds * fps);
    seconds += card.duration ?? 0;
    return [card.id, {card, start}];
  }));
  return groups.map((group, index) => {
    const members = group.shotIds.map(id => byId.get(id).card);
    const first = members[0], offset = byId.get(first.id).start;
    if (index && (first.timeline?.transitionCue || first.transitionCue))
      throw new Error('scene_split_transition: ' + first.id + ' needs its preceding shot for the authored transition cue.');
    const nextId = groups[index + 1]?.shotIds[0], end = nextId ? byId.get(nextId).start : Infinity;
    const last = index === groups.length - 1;
    const no = numbers[index];
    const part = {...scene, no};
    if (index) part.referenceSplitFrom = scene.referenceSplitFrom ?? scene.no;
    if (!last) {
        delete part.out; delete part.turn;
        if (part.exitTransition) part.exitTransition = {transition:'cut'};
      }
    const lines = spoken(members);
    if (scene.speakers) part.speakers = [...new Set([...scene.speakers.filter(id => lines.includes(id)), ...lines])];
    if (scene.speakerReferences) part.speakerReferences = scene.speakerReferences.filter(ref => group.characters.includes(ref.character));
    const start = index === 0 ? scene.frames?.start : splitOpening(first);
    if (scene.frames !== undefined || sceneOwnsFrames && start) part.frames = {...(start ? {start} : {}), ...(last && scene.frames?.end ? {end:scene.frames.end} : {})};
    if (index) delete part.videoOpeningSha256;
    if (scene.videoDirection) {
      const dir = {...scene.videoDirection};
      // A shot's own blocking describes its opening. Positions from the original scene can only describe its first frame.
      const marks = index ? first.timeline?.openingPositions ?? first.visual?.video?.openingPositions ?? [] : dir.openingPositions;
      const staged = new Set([...group.characters, ...castIds(first.visual?.bystanders)]);
      dir.openingPositions = (marks ?? []).filter(row => staged.has(row.character));
      const interior = [];
      for (const pin of dir.keyframes ?? []) {
        if (pin.frame < offset || pin.frame >= end) continue;
        if (index && pin.frame === offset) bindBoundaryFrame(part, first, 'start', pin, sceneOwnsFrames);
        else if (!last && pin.frame === end - 1) bindBoundaryFrame(part, members.at(-1), 'end', pin, sceneOwnsFrames);
        else interior.push({...pin, frame:pin.frame - offset});
      }
      if (interior.length) dir.keyframes = interior;
      else delete dir.keyframes;
      delete dir.promptDrafts;
      part.videoDirection = dir;
    }
    for (const card of members) {
      card.scene = no;
      if (!index) continue;
      if (card.timeline) card.timeline = localTimeline(card.timeline, offset, card === first);
      const visual = rebaseStoryboardKeyframes(card.visual, byId.get(card.id).start, offset, fps);
      if (visual !== card.visual) card.visual = visual;
    }
    return part;
  });
}

/**
 * The board as one model call sees a part: the scene record carries the part's direction, opening
 * and speakers, its shots keep the scene number with timelines counted from the part's first frame,
 * and the scene's other shots carry no scene number. A scene without parts returns the board itself.
 * On a shot-video board the unit is one shot and `letter` is its shot id.
 */
function partView(board, sceneNo, letter, record) {
  if (record) return require('./shot-groups.js').view(board,sceneNo,letter,record);
  shotVideo.assertVersion(board);
  if (shotVideo.isShotVideo(board)) return shotVideo.shotCallView(board, sceneNo, letter);
  const scene = board.STRUCTURE?.scenes?.find(row => row.no === sceneNo);
  if (!scene) return board;
  // Only shotCallView marks a scene as one shot's call. A flag typed into another board's file is not read.
  if (scene.shotUnit !== undefined) {
    const {shotUnit:_typed, ...plain} = scene;
    return partView({...board, STRUCTURE:{...board.STRUCTURE, scenes:board.STRUCTURE.scenes.map(row => row === scene ? plain : row)}}, sceneNo, letter);
  }
  const cards = (board.SCENES ?? []).filter(card => card.scene === sceneNo);
  const parts = sceneParts(scene, cards);
  if (!parts.length) {
    if (letter) throw new Error(`scene_part_unknown: scene ${sceneNo} is generated in one call; omit part`);
    return board;
  }
  const index = parts.findIndex(part => part.letter === letter);
  if (index < 0) throw new Error(`scene_part_required: scene ${sceneNo} is generated in parts ${parts.map(part => part.letter).join(', ')}; plan each with part`);
  const copies = cards.map(card => structuredClone(card));
  const groups = parts.map(part => {
    const members = copies.filter(card => part.shotIds.includes(card.id));
    const speakers = members.flatMap(orderedSpeech).filter(line => line.tts?.trim()).map(line => line.speaker);
    const seen = members.flatMap(card => castIds(card.visual?.character ?? card.visual?.characters));
    return {shotIds:part.shotIds, characters:[...new Set([...speakers, ...seen].filter(Boolean))]};
  });
  const {parts:_parts, ...whole} = scene;
  const derived = assignGroups(structuredClone(whole), groups, copies, parts.map(() => sceneNo));
  const view = derived[index];
  const nextEntry = scene.parts[index]?.entryTransition;
  if (nextEntry) view.exitTransition = {...nextEntry};
  if (index) {
    const own = scene.parts[index - 1];
    const shared = view.videoDirection && Object.fromEntries(Object.entries(view.videoDirection).filter(([key]) => !TAKE_FIELDS.includes(key)));
    if (shared || own.videoDirection) view.videoDirection = {...shared, ...own.videoDirection};
    if (own.frames) view.frames = {...view.frames, ...own.frames};
    // scene-cast.js asks a later opening where each person starts, as it does after a split.
    view.referenceSplitFrom ??= sceneNo;
  }
  view.part = letter;
  const members = new Set(parts[index].shotIds);
  return {...board,
    STRUCTURE:{...board.STRUCTURE, scenes:board.STRUCTURE.scenes.map(row => row === scene ? view : row)},
    SCENES:board.SCENES.map(card => card.scene !== sceneNo ? card
      : members.has(card.id) ? copies.find(copy => copy.id === card.id) : {...card, scene:undefined})};
}

// Preserve episode shot numbers while resolving each part's own direction for readers and the review page.
function reviewParts(scene, items) {
  const cards = items.map(item => item.s);
  const board = {STRUCTURE:{scenes:[scene]}, SCENES:cards};
  return sceneParts(scene,cards).map(({letter,shotIds:ids},index) => {
    const members = new Set(ids);
    const part = {letter, ids, items:items.filter(item => members.has(item.s.id))};
    try {
      const view = partView(board, scene.no, letter);
      return {...part, scope:view.STRUCTURE.scenes[0], board:view};
    } catch (error) {
      // A draft with conflicting boundary frames still shows its own declared fields.
      const {no,place,time,music,render,directionDefaults} = scene;
      return {...part, scope:{no, place, time, music, render, directionDefaults,
        ...(index ? scene.parts[index - 1] : scene), part:letter}, issue:error.message};
    }
  });
}

/** The unit a shot belongs to: its part letter, its own id on a shot-video board, or undefined in a scene generated in one call. */
function shotPart(board, shot) {
  const scene = board.STRUCTURE?.scenes?.find(row => row.no === shot?.scene);
  if (scene && shotVideo.isShotVideo(board)) return shot.id;
  if (!scene?.parts?.length) return;
  const cards = (board.SCENES ?? []).filter(card => card.scene === scene.no);
  return sceneParts(scene, cards).find(part => part.shotIds.includes(shot.id))?.letter;
}

/** A split renumbers the scenes after it. A pin belongs to its ordered shots, so it moves to the unit that holds them now.
    A pin already saved under that unit wins. Two moved pins for one unit leave it unselected. */
function movedPins(pins, units) {
  const entries = Object.entries(pins), same = (pin, ids) => JSON.stringify(pin.shotIds) === JSON.stringify(ids);
  const out = {}, used = new Set();
  for (const {no, part, ids} of units) {
    const key = takeKey(no, part), found = entries.filter(([, pin]) => same(pin, ids));
    const current = found.find(([at]) => at === key) ?? (found.length === 1 ? found[0] : undefined);
    if (!current) continue;
    const {part:_old, ...kept} = current[1];
    out[key] = {...kept, sceneNo:no, ...(part ? {part} : {})};
    for (const [at] of found) used.add(at);
  }
  for (const [key, pin] of entries) if (!used.has(key) && !out[key]) out[key] = pin;
  return out;
}

const api = {LETTERS, TAKE_FIELDS, takeKey, movedPins, takeLabel, sceneParts, sceneUnits, partProblems, partView, reviewParts, shotPart,
  spoken, rebaseStoryboardKeyframes, splitOpening, assignGroups};
if (commonJS) module.exports = api;
else root.SCENE_PARTS = api;
})(typeof window === 'object' ? window : globalThis);
