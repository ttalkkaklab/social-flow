'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {parseScenario} = require('./check-scenario.js');
const {readContract, scenarioPrerequisites} = require('./scenario-v2.js');
const {storyPerformance} = require('./story-performance.js');
const {playbackEntries} = require('./shot-direction.js');
const {compareScenarioSpeech, speechWords} = require('./scenario-speech.js');

const words = s => speechWords(s.normalize('NFKC').toLowerCase().replace(/\p{P}+/gu,' '));

// Read the selected scenario independently of scenes.js. A fully populated shot
// list cannot supply its own missing evidence. The links describe planned delivery.
function readScenarioContinuity(directory, board) {
  const source = path.join(directory, 'scenario.md');
  const findings = [], links = [];
  const warn = (what, scenes = []) => findings.push({level:'warn', code:'scenario_continuity', where:'scenario.md', what, scenes});
  let dialogue = null;
  const report = status => ({source, status, links, findings, dialogue});
  const newBoard = board.STORY?.scenarioContinuityVersion === 1;
  const hasBindings = board.STRUCTURE?.scenes?.some(scene => scene.pictureBeats?.some(beat => beat.scenarioEvents?.length));
  const unrecorded = () => {
    if (newBoard || hasBindings) warn('Before planning pictures, read the scenario up to each decisive response. Record the action or words it relies on if the audience would have to guess.');
    return report('not_recorded');
  };
  let draft;
  try {
    const {meta, body} = parseScenario(fs.readFileSync(source, 'utf8'));
    if (meta.version !== 'scenario-v2' && !/^```scenario-json\b/m.test(body)) {
      if (hasBindings) warn('The pictures reference scenario events but the selected scenario has no event contract.');
      return findings.length ? report('needs_attention') : unrecorded();
    }
    draft = readContract(body);
    if (!Array.isArray(draft.beats)) throw new Error('scenario beats must be an array');
  } catch (error) {
    if (error.code === 'ENOENT' && !hasBindings) return unrecorded();
    warn('Cannot read the selected scenario: ' + error.message);
    return report('unreadable');
  }
  dialogue = compareScenarioSpeech(draft.beats, board);
  if (!dialogue) {
    warn('The structured scenario has no readable event list to compare with the soundtrack.');
    return report('unreadable');
  }
  const {events, links:dependencies, issues, declared} = scenarioPrerequisites(draft.beats);
  for (const issue of issues) warn(issue);
  if (!events.size && !dependencies.length && !findings.length && !hasBindings) return unrecorded();

  const placements = picturePlacements(board, events, warn);
  const endpoint = key => {
    const pictures = (placements.get(key) ?? []).map(({scene, pictureBeat, opening, owners, spoken}) =>
      ({scene, pictureBeat, opening, shots:owners.map(({id, performance}) => ({id, performance})),
        ...(spoken?.shotIds.length > 1 ? {spokenShotIds:spoken.shotIds} : {})}));
    const event = events.get(key);
    return {key, kind:event?.kind ?? null, character:event?.character, to:event?.to, delivery:event?.delivery, text:event?.text ?? null, pictures};
  };
  for (const dependency of dependencies) {
    const {cause, effect} = dependency;
    const evidence = endpoint(cause), response = endpoint(effect);
    const status = dependency.issue ? 'invalid_scenario' : linkStatus(evidence, response, placements, events, warn);
    links.push({evidence, response, status});
  }
  if (findings.length) return report('needs_attention');
  if (links.length) return report('linked');
  return declared ? report('none_declared') : unrecorded();
}

function picturePlacements(board, events, warn) {
  const placements = new Map();
  const sceneByNo = new Map((board.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
  const excerpts = new Map(), tokens = [], occupied = new Set();
  const playback = playbackEntries(board.SCENES ?? []).filter(row => !row.unscheduled);
  const playbackIndex = new Map(playback.map((row, i) => [row.i, i]));
  for (const {shot, event, group, kind, character, to, delivery, quote} of storyPerformance(board)) {
    if (!quote) continue;
    if (!excerpts.has(shot)) excerpts.set(shot, []);
    const card = board.SCENES[shot - 1], raw = card.performance?.[event - 1];
    const line = kind === 'action' ? undefined : card.narration?.[group - 1];
    const excerpt = {kind, character:line?.speaker ?? character, to, delivery, voiceoverKind:line?.voiceoverKind, text:quote};
    const position = excerpts.get(shot).length;
    excerpts.get(shot).push(excerpt);
    if (kind !== 'action') {
      for (const word of words(quote)) tokens.push({word, line:excerpt, key:raw?.key, card, index:shot - 1, position, playback:playbackIndex.get(shot - 1)});
    }
  }
  const cards = new Map();
  for (const [index, shot] of (board.SCENES ?? []).entries()) {
    if (!shot.pictureBeat || shot.type === 'broll' || shot.type === 'outro') continue;
    if (!cards.has(shot.scene)) cards.set(shot.scene, []);
    cards.get(shot.scene).push({beat:shot.pictureBeat, id:shot.id, index, performance:excerpts.get(index + 1) ?? []});
  }
  const sceneOrder = (board.STRUCTURE?.sequences ?? []).flatMap(sequence => sequence.scenes);
  let picture = 0;
  for (const no of sceneOrder) {
    for (const beat of sceneByNo.get(no)?.pictureBeats ?? []) {
      picture++;
      const keys = beat.scenarioEvents ?? [];
      if (!keys.length) continue;
      const owners = (cards.get(no) ?? []).filter(card => card.beat === beat.key);
      const speech = owners.length === 1 ? spokenPositions(keys, events, owners[0].index, tokens, occupied) : new Map();
      for (const [position, key] of keys.entries()) {
        if (!events.has(key)) warn('Picture ' + beat.key + ' refers to unknown scenario event ' + key, [no]);
        if (!placements.has(key)) placements.set(key, []);
        placements.get(key).push({scene:no, pictureBeat:beat.key, opening:beat.opening, picture, position, owners, spoken:speech.get(key)});
      }
    }
  }
  return placements;
}

function linkStatus(evidence, response, placements, events, warn) {
  const ends = [evidence, response];
  const scenes = [...new Set(ends.flatMap(end => end.pictures.map(p => p.scene)))];
  const missing = ends.filter(end => !end.pictures.length);
  if (missing.length) {
    warn('Place ' + missing.map(end => end.key + ' (' + end.text + ')').join(', ') + ' in the picture plan for ' + response.key + '.', scenes);
    return 'missing_picture';
  }
  const [before, after] = ends.map(end => placements.get(end.key));
  if (before.length > 1 || after.length > 1 || before[0].owners.length > 1 || after[0].owners.length > 1) {
    warn('Identify the first delivery of ' + evidence.key + ' and ' + response.key + '. At least one has several picture or shot bindings.', scenes);
    return 'ambiguous';
  }
  const [first] = before, [second] = after;
  const from = events.get(evidence.key), to = events.get(response.key);
  const simultaneous = from.beat === to.beat && from.moment === to.moment;
  const samePicture = first.picture === second.picture;
  const shotsReversed = first.owners.length && second.owners.length && first.owners[0].index > second.owners[0].index;
  if (first.picture > second.picture || (samePicture && !simultaneous && first.position > second.position) || shotsReversed) {
    warn('Deliver ' + evidence.key + ' before ' + response.key + ' in picture and shot order.', scenes);
    return 'out_of_order';
  }
  const unbound = ends.filter(end => !end.pictures[0].shots[0]?.id);
  if (unbound.length) {
    warn('Bind a shot to the planned picture for ' + unbound.map(end => end.key).join(', ') + '.', scenes);
    return 'missing_shot';
  }
  const spoken = [first.spoken, second.spoken];
  const missingLines = ends.filter((end, i) => spoken[i] === null);
  if (missingLines.length) {
    for (const end of missingLines) warn('Check the words, speaker and listener for ' + end.key + ' on ' + end.pictures[0].shots[0].id + ': ' + end.text, scenes);
    return 'check_speech';
  }
  if (!simultaneous && first.spoken && second.spoken && first.spoken.end > second.spoken.start) {
    warn('The written lines on ' + first.owners[0].id + ' deliver ' + response.key + ' before ' + evidence.key + '.', scenes);
    return 'out_of_order';
  }
  if (!simultaneous && first.spoken && first.spoken.lastShot > second.owners[0].index) {
    warn('Finish ' + evidence.key + ' before the picture for ' + response.key + '.', scenes);
    return 'out_of_order';
  }
  if (!simultaneous && !second.spoken && first.spoken?.lastShot === second.owners[0].index && !samePicture) {
    const actions = second.owners[0].performance;
    const position = actions.findIndex(action => action.kind === 'action' && action.text === to.text);
    if (position < 0 || position <= first.spoken.lastPosition) {
      warn('Show where ' + response.key + ' follows the end of ' + evidence.key + ' on ' + second.owners[0].id + '.', scenes);
      return position < 0 ? 'check_speech' : 'out_of_order';
    }
  }
  return 'linked';
}

function matchesSpeech(event, line) {
  if (event.character && event.character !== line.character || event.delivery && event.delivery !== line.delivery) return false;
  const namedListener = event.to && !['audience', 'self', 'unidentified'].includes(event.to);
  if (namedListener && (event.to !== line.to || line.delivery === 'voiceover' && event.delivery !== 'voiceover')) return false;
  if (event.to && event.to !== 'unidentified' && line.to && line.to !== 'unidentified' && event.to !== line.to) return false;
  if (line.voiceoverKind === 'inner_thought') {
    return !namedListener && (event.kind === 'narration' || event.to === 'self' && event.delivery === 'voiceover');
  }
  return event.kind === line.kind;
}

// A keyed line starts on its bound picture. Its uninterrupted speech can
// continue on adjacent shots of the same scene without borrowing another event.
function spokenPositions(keys, events, owner, tokens, occupied) {
  const positions = new Map();
  let next = 0;
  for (const key of keys) {
    const event = events.get(key);
    if (!event || event.kind === 'action') continue;
    const target = words(event.text);
    const candidates = [];
    for (let start = 0; target.length && start + target.length <= tokens.length; start++) {
      if (tokens[start].index !== owner) continue;
      if (target.every((word, i) => {
        const token = tokens[start + i];
        return !occupied.has(start + i) && token.word === word && (!token.key || token.key === key) &&
          token.card.scene === tokens[start].card.scene && token.card.type !== 'broll' &&
          (!i || token.playback <= tokens[start + i - 1].playback + 1) && matchesSpeech(event, token.line);
      }))
        candidates.push(start);
    }
    const start = candidates.find(index => index >= next) ?? candidates[0] ?? -1;
    if (start === -1) { positions.set(key, null); continue; }
    const end = start + target.length - 1;
    const shotIds = [...new Set(tokens.slice(start, end + 1).map(token => token.card.id))];
    positions.set(key, {start, end, lastShot:tokens[end].index, lastPosition:tokens[end].position, shotIds});
    next = Math.max(next, start + target.length);
    for (let i = start; i < start + target.length; i++) occupied.add(i);
  }
  return positions;
}

module.exports = {readScenarioContinuity};
