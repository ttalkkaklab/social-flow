'use strict';

// A storyboard scene is one place, one continuous stretch of time and one event (user directive
// 2026-12-03). One model call has its own length and voice limits, so a scene longer than one
// call is generated in parts, S#3-A and S#3-B. Parts never renumber scenes: `scene.parts` lists
// where each later part starts and that part's own direction. Part A uses the scene's own fields.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Fields that describe one model call. A later part gives its own or goes without.
const TAKE_FIELDS = ['prompt', 'promptDrafts', 'durationSeconds', 'audio', 'referenceContinuity', 'h3Pacing', 'sourceVideoPath', 'motionReferencePaths'];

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

/** Write-time problems with a scene's parts, as messages. */
function partProblems(scene, cards) {
  if (!scene?.parts?.length) return [];
  try { sceneParts(scene, cards); } catch (error) { return [error.message]; }
  const problems = [];
  if (scene.videoDirection?.oneTake) problems.push(`scene_part_one_take: scene ${scene.no} is one uninterrupted take; it has no parts`);
  for (const [i, part] of scene.parts.entries()) {
    const first = cards.find(card => card.id === part.from);
    if (first?.timeline?.transitionCue)
      problems.push(`scene_part_transition: ${part.from} needs its preceding shot for the authored transition cue; start part ${LETTERS[i + 1]} at another shot`);
    if (scene.videoDirection?.audio && (!part.videoDirection?.audio || part.videoDirection.audio.path === scene.videoDirection.audio.path))
      problems.push(`scene_part_audio: scene ${scene.no} has a scene-length track; give part ${LETTERS[i + 1]} its own edited track, and the scene part A's`);
  }
  return problems;
}

const castIds = value => [].concat(value || []).map(person => typeof person === 'string' ? person : person?.id).filter(Boolean);

/**
 * The board as one model call sees a part: the scene record carries the part's direction, opening
 * and speakers, its shots keep the scene number with timelines counted from the part's first frame,
 * and the scene's other shots carry no scene number. A scene without parts returns the board itself.
 */
function partView(board, sceneNo, letter) {
  const scene = board.STRUCTURE?.scenes?.find(row => row.no === sceneNo);
  if (!scene) return board;
  const cards = (board.SCENES ?? []).filter(card => card.scene === sceneNo);
  const parts = sceneParts(scene, cards);
  if (!parts.length) {
    if (letter) throw new Error(`scene_part_unknown: scene ${sceneNo} is generated in one call; omit part`);
    return board;
  }
  const index = parts.findIndex(part => part.letter === letter);
  if (index < 0) throw new Error(`scene_part_required: scene ${sceneNo} is generated in parts ${parts.map(part => part.letter).join(', ')}; plan each with part`);
  const { orderedSpeech } = require('./scene-direction.js');
  const { assignGroups } = require('./split-reference-scenes.js');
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

/** The part a shot belongs to, or undefined in a scene generated in one call. */
function shotPart(board, shot) {
  const scene = board.STRUCTURE?.scenes?.find(row => row.no === shot?.scene);
  if (!scene?.parts?.length) return;
  const cards = (board.SCENES ?? []).filter(card => card.scene === scene.no);
  return sceneParts(scene, cards).find(part => part.shotIds.includes(shot.id))?.letter;
}

module.exports = {LETTERS, TAKE_FIELDS, takeKey, takeLabel, sceneParts, partProblems, partView, shotPart};
