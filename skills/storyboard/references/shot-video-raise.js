// Raise a board planned as whole-scene calls (scene-parts.js) to a shot-video board (shot-video.js).
// Pure: returns the raised board and a report of what moved; the caller writes it once.
//
// Every value a call stated meets one of three ends. It moves to the shots it describes: the length of a
// one-shot call goes to that shot, a camera row goes to the shots of its picture beat, an opening
// picture and the opening positions go to the call's first shot, the sound of a one-shot call goes to its
// shots, and its continuity becomes the states of the shots that had none. The picture the board read
// for a generated shot, wherever it was kept, becomes that shot's start image. It stays on the scene, where
// every shot shares it. Or it refuses the raise, because no shot field can hold it. A continuity sentence
// a shot already states in other words is not carried: the report quotes it beside the shot. A length
// several shots shared is not divided among them either: each shot's call is sized from what the shot
// holds (shot-video.js callSeconds), and the report names those shots. A beat no camera row named stays
// undecided, and the board asks for its camera work.
'use strict';
const shotVideo = require('./shot-video.js');

// Keys of a call's videoDirection the raise carries. Any other key has no shot to take it and refuses the raise.
const TO_SHOTS = ['h3Pacing', 'durationSeconds', 'referenceContinuity', 'openingPositions', 'sound', 'oneTake'];
const TO_SCENE = ['stagedAction', 'emotion', 'dialogueVoice', 'fps'];
// What every shot of the scene shares, so a later part may not state it differently.
const ONE_PER_SCENE = ['dialogueVoice', 'fps'];

/** The calls a scene was planned as, in order: part A on the scene, later parts on parts[]. */
function sceneCalls(scene, cards) {
  const parts = scene.parts ?? [], starts = [0, ...parts.map(part => cards.findIndex(card => card.id === part.from))];
  const misplaced = parts.filter((part, index) => starts[index + 1] <= starts[index]).map(part => part.from);
  if (misplaced.length)
    throw new Error('shot_video_raise_unsupported: scene ' + scene.no + ' starts a part at ' + misplaced.join(', ') +
      ', which is not a later shot of the scene. Repair its parts, then raise the board.');
  return starts.map((start, index) => ({
    cards: cards.slice(start, starts[index + 1] ?? cards.length),
    direction: index ? parts[index - 1].videoDirection ?? {} : scene.videoDirection ?? {},
    frames: (index ? parts[index - 1].frames : scene.frames) ?? {},
    entry: index ? parts[index - 1].entryTransition : undefined,
    // How the board names this call's fields: the scene's own, or the part that starts at a shot.
    path: index ? 'parts[' + parts[index - 1].from + '].' : '',
  }));
}

/**
 * A call's continuity as the states of its shots: each beat's action on the shots it covers, the opening
 * on the first shot and the closing on the last. A shot no beat covers takes the bridge, the change the
 * whole call showed.
 */
function continuityStates(call) {
  const continuity = call.direction.referenceContinuity, states = call.cards.map(() => ({}));
  if (!continuity || !states.length) return states;
  let next = 0;
  for (const group of continuity.groups ?? []) for (; next < Math.min(group.throughCard, states.length); next++) states[next].action = group.action;
  for (const state of states) state.action ??= continuity.bridge;
  states[0].before = continuity.opening;
  states.at(-1).after = continuity.closing;
  return states;
}

/** Whether a shot's own opening positions place its people elsewhere than its call's do. */
const places = positions => JSON.stringify(positions.map(row => [row.character, row.position]));
const otherPlaces = (own, ofCall) => !!own && places(own) !== places(ofCall);

/** The start image a shot states itself: its referenceImage, or a picture pinned to its timeline's first frame. */
const ownStart = card => card?.referenceImage ?? card?.timeline?.images?.find(pin => pin.role === 'start' && pin.frame === card.timeline.startFrame)?.path;

/** What a scene's calls carry that no shot can take, as the board names it. */
function unplacedInputs(scene, calls) {
  const shared = scene.videoDirection ?? {}, defaults = scene.directionDefaults ?? {};
  const beats = new Set(calls.flatMap(call => call.cards.map(card => card.pictureBeat)));
  const rows = [...defaults.cameraMoves ?? [], ...defaults.cameraHolds ?? []];
  return [
    ...calls.flatMap(({cards, direction, frames, entry, path}) => [
      // Archived prompt drafts stay on the scene; a part has no record to keep them in.
      ...Object.keys(direction).filter(key => ![...TO_SHOTS, ...TO_SCENE, ...(path ? [] : ['promptDrafts'])].includes(key)).map(key => path + 'videoDirection.' + key),
      // A length is all a shot takes from a call's pacing.
      ...Object.keys(direction.h3Pacing ?? {}).filter(key => key !== 'seconds').map(key => path + 'videoDirection.h3Pacing.' + key),
      // A pose picture for the end of a whole call has no shot field; draw it as that shot's end guide.
      ...(direction.referenceContinuity?.closingReference ? [path + 'videoDirection.referenceContinuity.closingReference'] : []),
      // One requested take cannot become several calls.
      ...(direction.oneTake && cards.length > 1 ? [path + 'videoDirection.oneTake over ' + cards.length + ' shots'] : []),
      ...(path ? ONE_PER_SCENE.filter(key => direction[key] !== undefined && direction[key] !== shared[key]).map(key => path + 'videoDirection.' + key + ' unlike the scene') : []),
      ...(frames.end ? [path + 'frames.end'] : []),
      ...(frames.start && ownStart(cards[0]) && ownStart(cards[0]) !== frames.start ? [path + 'frames.start beside another start image on ' + cards[0].id] : []),
      ...(direction.openingPositions?.length && otherPlaces(shotVideo.openingPositions(cards[0]), direction.openingPositions) ? [path + 'videoDirection.openingPositions beside other opening positions on ' + cards[0].id] : []),
      // The shots of a scene join on straight cuts; a chosen edit between two parts has no card to hold it.
      ...(entry && JSON.stringify(entry) !== '{"transition":"cut"}' ? [path + 'entryTransition'] : []),
      // A call with no shot has nowhere to put what it states about one.
      ...(cards.length ? [] : [...TO_SHOTS.filter(key => key !== 'sound' && direction[key] !== undefined && direction[key]?.length !== 0).map(key => path + 'videoDirection.' + key + ' with no shot'),
        ...(frames.start ? [path + 'frames.start with no shot'] : [])]),
      ...cards.flatMap(card => Object.keys(card.videoDirection ?? {})
        .filter(key => !shotVideo.SHOT_CALL_KEYS.includes(key)).map(key => card.id + ' videoDirection.' + key)),
      ...cards.filter(card => card.shot?.cameraWork && rows.some(row => row.pictureBeat === card.pictureBeat)).map(card => card.id + ' shot.cameraWork beside its scene camera row'),
      // A shot's own call starts at that shot's first frame: an interval, pins and cues counted from an earlier shot would be read wrong there.
      ...cards.filter(card => card.timeline && (card.timeline.startFrame !== 0 || card.timeline.transition !== 'open')).map(card => card.id + ' timeline counted from another shot\'s first frame'),
    ]),
    // One technique for every beat of the scene names no cue, target or landing for any shot.
    ...(defaults.camera !== undefined ? ['directionDefaults.camera'] : []),
    ...rows.filter(row => !beats.has(row.pictureBeat)).map(row => 'a camera row for ' + row.pictureBeat + ', a beat with no shot'),
  ];
}

/**
 * The picture the scene-contract board reads for a generated shot (structure-contract.js shotImage): its
 * referenceImage, a timed start pin, its call's opening, an opening guide frame or a stored start frame.
 * A shot-video board reads the start image alone, so the raise writes that picture there.
 */
const startImage = (board, scene, card) => shotVideo.isGeneratedShot(scene, card)
  ? require('./structure-contract.js').shotImage(board, card) : undefined;

function raiseScene(scene, cards, board) {
  const language = board.STORY?.language;
  const calls = sceneCalls(scene, cards);
  const unplaced = unplacedInputs(scene, calls);
  if (unplaced.length)
    throw new Error('shot_video_raise_unsupported: scene ' + scene.no + ' carries ' + unplaced.join(', ') +
      ' for a whole call. Move each to the shot it belongs to or remove it, then raise the board.');
  const defaults = scene.directionDefaults ?? {}, shared = scene.videoDirection ?? {};
  const raised = new Map(), report = {no:scene.no, shots:cards.length, calls:calls.length, moves:0, holds:0, undecided:[], unlengthed:[],
    statesPlaced:0, statesNotCarried:[], soundsNotCarried:[], unstated:[], secondsBefore:0, secondsAfter:0};
  for (const call of calls) {
    const seconds = call.direction.h3Pacing?.seconds ?? call.direction.durationSeconds;
    // The author chose this length for one shot only when the call rendered one shot.
    const ownLength = call.cards.length === 1 && Number.isFinite(seconds) ? seconds : undefined;
    // A later part's sound listed what was heard across that whole call. One shot's call takes it; several shots
    // do not each hear all of it, so the report quotes it for the author to give each shot its own.
    const partSound = call.direction.sound && call.direction.sound !== shared.sound ? call.direction.sound : undefined;
    if (partSound && call.cards.length > 1) report.soundsNotCarried.push({shots:call.cards.map(card => card.id), text:partSound});
    const states = continuityStates(call);
    report.secondsBefore += seconds ?? 0;
    call.cards.forEach((card, i) => {
      const stated = shotVideo.statedStates(card);
      const placed = Object.fromEntries(Object.entries(states[i]).filter(([state, text]) => text && !stated[state]));
      const videoDesign = {...card.shot?.videoDesign, ...placed};
      report.statesPlaced += Object.keys(placed).length;
      // The shot states this in other words, so the call's sentence is not carried. Quote it for the author to compare.
      for (const [state, text] of Object.entries(states[i])) if (text && stated[state] && stated[state] !== text) report.statesNotCarried.push({shot:card.id, state, text});
      if (Object.keys({...stated, ...placed}).length < shotVideo.CALL_STATES.length) report.unstated.push(card.id);
      const move = defaults.cameraMoves?.find(row => row.pictureBeat === card.pictureBeat);
      const hold = defaults.cameraHolds?.find(row => row.pictureBeat === card.pictureBeat);
      const {pictureBeat:_beat, ...route} = move ?? {};
      const cameraWork = card.shot?.cameraWork ?? (move ? route : hold ? {technique:'camera.static', reason:hold.reason} : undefined);
      const cardDirection = {
        ...(partSound && call.cards.length === 1 ? {sound:partSound} : {}),
        ...card.videoDirection,
      };
      // A call's opening positions are its first shot's, kept where shot_prompt records them.
      const openingPositions = !i && !shotVideo.openingPositions(card) && call.direction.openingPositions?.length ? call.direction.openingPositions : undefined;
      const duration = card.duration ?? ownLength;
      const picture = card.referenceImage ? undefined : (!i && call.frames.start) || startImage(board, scene, card);
      if (move) report.moves++; else if (hold) report.holds++; else if (!cameraWork) report.undecided.push(card.id);
      if (!Number.isFinite(duration) && Number.isFinite(seconds)) report.unlengthed.push(card.id);
      report.secondsAfter += shotVideo.heldSeconds({...card, duration}, language);
      raised.set(card.id, {...card,
        ...(Number.isFinite(duration) ? {duration} : {}),
        ...(picture ? {referenceImage:picture} : {}),
        ...(cameraWork || Object.keys(placed).length ? {shot:{...card.shot, ...(Object.keys(placed).length ? {videoDesign} : {}), ...(cameraWork ? {cameraWork} : {})}} : {}),
        ...(openingPositions ? {visual:{...card.visual, video:{...card.visual?.video, openingPositions}}} : {}),
        ...(Object.keys(cardDirection).length ? {videoDirection:cardDirection} : {})});
    });
  }
  // The scene keeps what its shots share. Its emotional arc is the arcs of its calls in order.
  const arcs = [...new Set(calls.map(call => call.direction.emotion).filter(Boolean))];
  const staged = calls.map(call => call.direction.stagedAction).filter(value => value !== undefined);
  const {parts:_parts, frames, ...kept} = scene;
  const sceneDirection = {
    ...Object.fromEntries(Object.entries(shared).filter(([key]) => !shotVideo.SCENE_CALL_KEYS.includes(key) && key !== 'openingPositions')),
    ...(staged.length ? {stagedAction:staged.includes(true)} : {}),
    ...(arcs.length ? {emotion:arcs.join(' ')} : {}),
    // The scene schema asks for the list. It is empty here: each shot states where its people start.
    openingPositions:[],
  };
  return {report, cards:raised, scene:{...kept,
    ...(frames !== undefined ? {frames:{}} : {}),
    ...(scene.directionDefaults ? {directionDefaults:Object.fromEntries(Object.entries(defaults).filter(([key]) => !shotVideo.CAMERA_ROWS.includes(key)))} : {}),
    ...(scene.videoDirection ? {videoDirection:sceneDirection} : {})}};
}

/** The board as a shot-video board, and what the raise did scene by scene. */
function raiseToShotVideo(board) {
  if (shotVideo.isShotVideo(board)) throw new Error('shot_video_version: this board already generates one shot per call');
  const cards = board.SCENES ?? [], raisedCards = new Map(), scenes = [], report = [];
  for (const scene of board.STRUCTURE?.scenes ?? []) {
    const result = raiseScene(scene, cards.filter(card => card.scene === scene.no), board);
    scenes.push(result.scene); report.push(result.report);
    for (const [id, card] of result.cards) raisedCards.set(id, card);
  }
  const {sceneCameraVersion:_scene, ...story} = board.STORY ?? {};
  return {report, board:{...board,
    STORY:{...story, shotVideoVersion:shotVideo.VERSION},
    STRUCTURE:{...board.STRUCTURE, scenes},
    SCENES:cards.map(card => raisedCards.get(card.id) ?? card)}};
}

module.exports = { raiseToShotVideo };
