// Shot-video boards (STORY.shotVideoVersion 1 and 2, user directive 2026-12-11).
//
// A scene is what it is on a set: one place, one continuous stretch of time, one event. It keeps what
// its shots share (axis, geography, lighting, sound, the cast roster and the shot list) and the edit out
// of it. A shot is one uninterrupted camera run. It states its camera work, its
// opening state, action and closing state, its length, its start picture and its references, and it is
// normally planned on its own. An applied H3 camera pair shares a request and a model-paced cut.
//
// This module says what such a board is. Other modules ask it at one seam each: scene-parts.js for the
// generation units and the view one call sees, the board writers for what a scene may no longer carry,
// and the planner and image tools for the camera work every generated shot states.
(function (root) {
'use strict';
const commonJS = typeof module === 'object' && module.exports;
const { orderedSpeech, statedCameraWork } = commonJS ? require('./scene-direction.js') : root.SCENE_DIRECTION;
// The syllable-rate estimate of a line (scene-acting.js): a sibling module here, a page global in the review.
const acting = () => commonJS ? require('../../_shared/scene-acting.js') : root.SCENE_ACTING;

const VERSION = 1;
const moments = commonJS ? require('./shot-moments.js') : root.SHOT_MOMENTS;
const isShotVideo = board => [VERSION,2].includes(board?.STORY?.shotVideoVersion);
function assertVersion(board) {
  const version = board?.STORY?.shotVideoVersion;
  if (version !== undefined && !isShotVideo(board)) throw new Error('shot_video_version: unsupported shot video version ' + version);
}

// Keys of a scene's videoDirection that every shot of the scene shares. Its other keys described one
// whole-scene call.
const SCENE_SHARED_KEYS = ['stagedAction', 'sound', 'dialogueVoice', 'fps'];
// Keys of a scene's videoDirection that one model call needed. On a shot-video board the shot states each of these.
const SCENE_CALL_KEYS = ['prompt', 'durationSeconds', 'h3Pacing', 'referenceContinuity', 'keyframes', 'oneTake', 'audio', 'sourceVideoPath', 'motionReferencePaths', 'continuation', 'actionGuides', 'action', 'camera'];
// Keys a shot may state for its own call beside its card (card.videoDirection): the authored prompt, the
// sentence the call opens on and a sound of this shot alone. The board schema (msr-opening.ts
// shotVideoDirectionSchema) takes exactly these, and the call is sent no other.
const SHOT_CALL_KEYS = ['prompt', 'emotion', 'sound', 'sourceVideoPath', 'motionReferencePaths', 'continuation', 'actionGuides'];
// Camera rows a scene owned by picture beat. The scene keeps its policies in words; the shot states the camera.
const CAMERA_ROWS = ['cameraMoves', 'cameraHolds', 'cameraRest', 'camera'];
// The cut plan is the scene's. A shot call is sent that shot's own camera work.
const SCENE_ONLY_DEFAULTS = ['cameraPolicy', ...CAMERA_ROWS];
// The three states of shot.videoDesign a call is composed from: where the shot opens, what happens, where it ends.
const CALL_STATES = ['before', 'action', 'after'];

const castIds = value => [].concat(value || []).map(person => typeof person === 'string' ? person : person?.id).filter(Boolean);

/**
 * The start image of a shot that is its own call: its referenceImage. No guide frame, timed pin or stored
 * frame stands in for it, so the board's readers and the planner both ask here.
 */
const startImage = card => typeof card?.referenceImage === 'string' && card.referenceImage.trim() ? card.referenceImage : undefined;
/** Where a shot's people start, as shot_prompt records it against the shot's start image. */
const openingPositions = card => card?.timeline?.openingPositions ?? card?.visual?.video?.openingPositions;
/** A shot the video model renders. A shot with no medium chosen yet counts, as it does in the scene camera plan. */
const isGeneratedShot = (scene, card) => !['broll', 'outro'].includes(card?.type) &&
  (scene?.render?.mode ?? card?.shot?.render?.mode ?? 'generated_video') === 'generated_video';
/**
 * Whether a picture role or frame name asks for a picture a shot-video board has no owner for: a scene
 * frame, or the end image of a generated shot, whose later compositions are guide frames.
 */
const isUnownedPicture = (scene, card, name) => name === 'scene_start' || name === 'scene_end' || name === 'end' && isGeneratedShot(scene, card);

/** Scene-level fields that describe one model call, as paths. A shot-video scene carries none. */
function sceneCallFields(scene) {
  const direction = scene?.videoDirection ?? {}, defaults = scene?.directionDefaults ?? {};
  return [
    ...(scene?.parts?.length ? ['parts'] : []),
    ...['start', 'end'].filter(key => scene?.frames?.[key]).map(key => 'frames.' + key),
    ...SCENE_CALL_KEYS.filter(key => direction[key] !== undefined).map(key => 'videoDirection.' + key),
    ...(direction.openingPositions?.length ? ['videoDirection.openingPositions'] : []),
    ...CAMERA_ROWS.filter(key => defaults[key] !== undefined).map(key => 'directionDefaults.' + key),
  ];
}

/**
 * Generated shots that state no camera work yet, as shot ids. Stated means what scene-direction.js
 * statedCameraWork reads: a move names its technique, and a held frame is camera.static with its reason.
 */
function missingCameraWork(board, sceneNo) {
  if (!isShotVideo(board)) return [];
  const scenes = new Map((board.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
  return (board.SCENES ?? []).filter(card => card && (sceneNo === undefined || card.scene === sceneNo) &&
    isGeneratedShot(scenes.get(card.scene), card) && !statedCameraWork(card)).map(card => card.id);
}
/** The states a shot states in words, of its opening state, action and closing state (shot.videoDesign). */
function statedStates(card) {
  const design = card?.shot?.videoDesign ?? {}, list = card?.moments;
  const states = list?.length ? {
    // The ordered guide is the action when the director has supplied no separate summary.
    before:list[0].visible, action:design.action || 'Play the described actions in order.',
    after:design.after || (list.length > 1 ? list.at(-1).visible : undefined)
  } : design;
  return Object.fromEntries(CALL_STATES.map(state => [state, states[state]])
    .filter(([,value]) => typeof value === 'string' && value.trim()));
}
const hasAllStates = card => Object.keys(statedStates(card)).length === CALL_STATES.length;

/**
 * What a shot states before its own model call, in the order an author writes it: its camera work and
 * its opening state, action and closing state. Returns the first one missing, as a refusal. Its length
 * is not on the list: the call is sized from what the shot holds (callSeconds).
 */
function unstatedCall(card) {
  if (!statedCameraWork(card)) return 'shot_camera_required: state the camera work of ' + card.id +
    ' with shot_icons move before planning its video. A held frame is camera.static with its reason.';
  if (!hasAllStates(card)) return 'shot_action_required: write the opening state, action and closing state of ' +
    card.id + ' with shot_prompt before planning its video';
}

/** The seconds a shot's lines take to say at the board language's rate, thoughts and narration included. */
const spokenSeconds = (card, language) => orderedSpeech(card)
  .reduce((total, line) => total + (acting().estimateSpeech(line.tts, language)?.seconds ?? 0), 0);

/**
 * The seconds a shot holds: its lines set the floor, so a typed length never squeezes a line, and
 * `duration` is the author's statement of a staged action that runs longer. Zero when it has neither.
 */
const heldSeconds = (card, language, scene) => card.moments
  ? moments.timing(card,scene,language).seconds ?? 0
  : Math.max(Number.isFinite(card.duration) && card.duration > 0 ? card.duration : 0, spokenSeconds(card, language));

/**
 * The seconds a shot's own call is asked for: what the shot holds, or one second for a shot that states
 * nothing, which every model's clip grid (takeSeconds) raises to its shortest clip.
 */
const callSeconds = (card, language, scene) => heldSeconds(card, language, scene) || 1;

/**
 * The seconds a model renders for a shot of the given length. `clip` is the model's clip grid
 * (video-registry.ts clipFrames): `offset + step·k` frames and never fewer than `min`. Without a grid the
 * take has the shot's length. What a take holds beyond its shot is cut in the edit (edit.in, edit.out).
 */
function takeSeconds(shotSeconds, clip) {
  if (!clip) return shotSeconds;
  const frames = Math.ceil(shotSeconds * clip.fps - 1e-6);
  return Math.max(clip.min, clip.step * Math.ceil(Math.max(0, frames - clip.offset) / clip.step) + clip.offset) / clip.fps;
}

/**
 * The card as its own call reads it. The shot's stated action is the one statement of what happens in it, so
 * the cue sentences an earlier whole-scene call left on its action events are not read; their timing stays,
 * and so does everything a line carries.
 */
const callCard = card => !hasAllStates(card) || !card.performance?.some(event => event?.kind === 'action') ? card : {...card,
  performance:card.performance.map(event => event?.kind === 'action' ? (({videoDirection:_cue, text:_words, ...timing}) => timing)(event) : event)};

/** A scene's generation units on a shot-video board: one per shot, keyed by its shot id. */
const shotUnits = cards => cards.map(card => ({key:card.id, shotIds:[card.id]}));

/** The scene direction one shot call receives: what the scene shares, then what the shot states. */
function shotCallDirection(scene, card, language, actionPolicyVersion) {
  const design = statedStates(card), own = card.videoDirection ?? {};
  const stated = hasAllStates(card), seconds = callSeconds(card, language, scene);
  // A call's opening sentence names what this shot shows; the scene's emotional arc covers shots it does not.
  const emotion = card.visual?.camera?.view?.subject ?? design.action;
  return {
    ...Object.fromEntries(Object.entries(scene.videoDirection ?? {}).filter(([key]) => SCENE_SHARED_KEYS.includes(key))),
    ...(card.moments ? {stagedAction:moments.phases(scene,card).length > 0} : {}),
    ...(actionPolicyVersion===1 && card.moments && (scene.videoDirection?.actionPace==='authored' || scene.videoDirection?.actionKind==='stillness') &&
      moments.phases(scene,card).length ? {actionPace:'authored'} : {}),
    ...(emotion ? {emotion} : {}),
    ...(stated ? {referenceContinuity:{opening:design.before, bridge:design.action, closing:design.after,
      groups:[{throughCard:1, action:design.action}]}} : {}),
    // The call renders what the shot holds (on the model's clip grid, takeSeconds). H3 reads it as its pacing.
    durationSeconds:seconds, h3Pacing:{seconds},
    // One shot is the whole call, so where its people start is the call's opening.
    openingPositions:openingPositions(card) ?? [],
    ...Object.fromEntries(Object.entries(own).filter(([key]) => SHOT_CALL_KEYS.includes(key))),
  };
}

/**
 * The board as one model call sees one shot: the scene record keeps its place, time and shared rules and
 * carries that shot's direction, speaker and start picture; the shot keeps the scene number and the
 * scene's other shots carry none. The cut into the shot is the editor's, so its cue is not sent.
 */
function shotCallView(board, sceneNo, shotId) {
  const scene = board.STRUCTURE?.scenes?.find(row => row.no === sceneNo);
  if (!scene) return board;
  const cards = (board.SCENES ?? []).filter(card => card.scene === sceneNo);
  const index = cards.findIndex(card => card.id === shotId);
  if (index < 0) throw new Error(`scene_shot_required: scene ${sceneNo} is generated one shot at a time; plan each with part set to its shot id (${cards.map(card => card.id).join(', ')})`);
  const original = cards[index];
  const card = structuredClone(callCard(original));
  const lightingMod = commonJS ? require('./lighting-contract.js') : root.LIGHTING_CONTRACT;
  const resolvedLight = lightingMod ? lightingMod.resolveShotLighting(scene, cards, shotId) : null;
  if (resolvedLight && resolvedLight.structured && resolvedLight.source === 'carry' && resolvedLight.spec) {
    card.shot = { ...card.shot, lighting: structuredClone(resolvedLight.spec) };
  }
  delete card.transitionCue;
  if (moments.composed(board)) {
    card.moments = moments.performanceMoments(card);
    card.shot = {...card.shot, videoDesign:{...card.shot?.videoDesign, ...statedStates(card)}};
  }
  // Separate people visible in the frame from cropped principals whose portraits
  // still identify them to video models. Keep scene blocking out of a detail shot.
  const headed = Array.isArray(card.visual?.locationFrame?.headed) ? new Set(card.visual.locationFrame.headed) : undefined;
  const named = [...castIds(card.visual?.character ?? card.visual?.characters), ...castIds(card.visual?.bystanders)];
  const arrivals = new Set(headed ? named.filter(id => !headed.has(id) &&
    (moments.measuredPortrait(card,id) === 'face' ||
      moments.composed(board) && (moments.entersLater(card,id) ||
        require('./screen-layout.js').laterAppearance(card,id,true)) && !card.visual.characterInputs?.some(person =>
        person.character === id && ['hands_only','body_only'].includes(person.visibility)))) : []);
  const seenInTake = id => headed.has(id) || arrivals.has(id);
  const faceless = !!headed && !named.some(seenInTake);
  if (headed) {
    const seenSpeaking = new Set(orderedSpeech(card).filter(line => line.delivery === 'on_screen').map(line => line.speaker));
    const kept = id => seenInTake(id) || seenSpeaking.has(id);
    card.visual = {...card.visual, character:castIds(card.visual.character ?? card.visual.characters).filter(kept), bystanders:castIds(card.visual.bystanders).filter(kept)};
    delete card.visual.characters;
    // The model selects portraits for the entire take. Keep the opening cast on
    // its own guide so a later entrance still binds to the right picture.
    if (arrivals.size) {
      const first = card.visual.guideFrames?.[0];
      if (first) first.visibleSubjects ??= [...headed,...[...arrivals].filter(id => moments.guideShowsActor(first,id))];
      card.visual.locationFrame.headed = [...headed,...arrivals];
    }
  }
  const {parts:_parts, frames:_frames, ...view} = structuredClone(scene);
  const principals = castIds(cards[index].visual?.character ?? cards[index].visual?.characters);
  const hands = (card.visual?.characterInputs ?? []).filter(person => person.visibility === 'hands_only').map(person => person.character);
  const cropped = [...new Set([...(headed ? principals.filter(id => !card.visual.character.includes(id)) : []), ...hands])];
  if (cropped.length) view.croppedPrincipals = cropped;
  if (index < cards.length - 1) {
    delete view.out; delete view.turn;
    if (view.exitTransition) view.exitTransition = {transition:'cut'};
  }
  const speakers = [...new Set(orderedSpeech(card).filter(line => line.tts?.trim()).map(line => line.speaker).filter(Boolean))];
  const shown = new Set([...speakers, ...castIds(card.visual?.character ?? card.visual?.characters), ...castIds(card.visual?.bystanders)]);
  if (scene.speakers) view.speakers = speakers;
  if (scene.speakerReferences) view.speakerReferences = scene.speakerReferences.filter(ref => shown.has(ref.character) || cropped.includes(ref.character));
  // The axis and the continuity say where each person of the scene stands and what each wears. A frame that shows
  // nobody's head is sent neither: read beside a hand insert they put those people into the take.
  if (view.directionDefaults)
    view.directionDefaults = Object.fromEntries(Object.entries(view.directionDefaults)
      .filter(([key]) => !SCENE_ONLY_DEFAULTS.includes(key) && !(faceless && ['axis', 'continuity'].includes(key))));
  const start = startImage(card);
  view.frames = start ? {start} : {};
  // callCard removes the acting cues already represented in the action prose.
  // Calculate the duration on the original event list before that projection.
  view.videoDirection = shotCallDirection(scene, original, board.STORY?.language,board.STORY?.actionPolicyVersion);
  view.part = shotId;
  view.shotUnit = true;
  return {...board,
    STRUCTURE:{...board.STRUCTURE, scenes:board.STRUCTURE.scenes.map(row => row === scene ? view : row)},
    SCENES:board.SCENES.map(row => row.scene !== sceneNo ? row : row.id === shotId ? card : {...row, scene:undefined})};
}

const api = {VERSION, moments, castIds, assertVersion, SCENE_CALL_KEYS, SHOT_CALL_KEYS, CAMERA_ROWS, CALL_STATES, isShotVideo, startImage, statedStates, openingPositions, isGeneratedShot, isUnownedPicture, sceneCallFields, missingCameraWork, unstatedCall, callCard, spokenSeconds, heldSeconds, callSeconds, takeSeconds, shotUnits, shotCallDirection, shotCallView};
if (commonJS) module.exports = api;
else root.SHOT_VIDEO = api;
})(typeof window === 'object' ? window : globalThis);
