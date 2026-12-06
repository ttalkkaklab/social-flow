'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {parseScenario} = require('./check-scenario.js');
const {readContract, scenarioPrerequisites} = require('./scenario-v2.js');
const {storyPerformance} = require('./story-performance.js');

// Read the selected scenario independently of scenes.js. A fully populated shot
// list cannot supply its own missing evidence. The links describe planned delivery.
function readScenarioContinuity(directory, board) {
  const source = path.join(directory, 'scenario.md');
  const findings = [], links = [];
  const warn = (what, scenes = []) => findings.push({level:'warn', code:'scenario_continuity', where:'scenario.md', what, scenes});
  const report = status => ({source, status, links, findings});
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
  const {events, links:dependencies, issues, declared} = scenarioPrerequisites(draft.beats);
  for (const issue of issues) warn(issue);
  if (!events.size && !dependencies.length && !findings.length && !hasBindings) return unrecorded();

  const placements = picturePlacements(board, events, warn);
  const endpoint = key => {
    const pictures = (placements.get(key) ?? []).map(({scene, pictureBeat, opening, owners}) =>
      ({scene, pictureBeat, opening, shots:owners.map(({id, performance}) => ({id, performance}))}));
    const event = events.get(key);
    return {key, kind:event?.kind ?? null, text:event?.text ?? null, pictures};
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
  const excerpts = new Map();
  for (const {shot, kind, character, quote} of storyPerformance(board)) {
    if (!quote) continue;
    if (!excerpts.has(shot)) excerpts.set(shot, []);
    excerpts.get(shot).push({kind, ...(character ? {character} : {}), text:quote});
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
      const owners = (cards.get(no) ?? []).filter(card => card.beat === beat.key);
      for (const [position, key] of (beat.scenarioEvents ?? []).entries()) {
        if (!events.has(key)) warn('Picture ' + beat.key + ' refers to unknown scenario event ' + key, [no]);
        if (!placements.has(key)) placements.set(key, []);
        placements.get(key).push({scene:no, pictureBeat:beat.key, opening:beat.opening, picture, position, owners});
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
  const spoken = ends.map(end => {
    const event = events.get(end.key);
    return event.kind === 'action' ? null : spokenPosition(end.pictures[0].shots[0].performance, event);
  });
  const missingLines = ends.filter((end, i) => spoken[i] === -1);
  if (missingLines.length) {
    for (const end of missingLines) warn('Check the spoken evidence for ' + end.key + ' on ' + end.pictures[0].shots[0].id + ': ' + end.text, scenes);
    return 'check_speech';
  }
  if (samePicture && !simultaneous && spoken.every(position => position !== null) && spoken[0] > spoken[1]) {
    warn('The written lines on ' + first.owners[0].id + ' deliver ' + response.key + ' before ' + evidence.key + '.', scenes);
    return 'out_of_order';
  }
  return 'linked';
}

function spokenPosition(performance, event) {
  const words = s => s.normalize('NFKC').toLowerCase().split(/[\p{P}\s]+/u).filter(Boolean);
  const spoken = performance.filter(e => e.kind !== 'action').flatMap(e => words(e.text).map(word => ({word, speaker:e.character})));
  const target = words(event.text);
  if (!target.length) return -1;
  return spoken.findIndex((_, start) => target.every((word, i) => {
    const token = spoken[start + i];
    return token?.word === word && (!event.character || event.character === token.speaker);
  }));
}

module.exports = {readScenarioContinuity};
