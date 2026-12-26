'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {parseScenario} = require('./check-scenario.js');
const {readContract, scenarioPrerequisites} = require('./scenario-v2.js');
const {storyPerformance} = require('./story-performance.js');
const {playbackEntries} = require('./shot-direction.js');
const {performedShotAction} = require('./render-routing.js');
const {compareScenarioSpeech, speechWords, spokenForm, openDelivery} = require('./scenario-speech.js');

const words = s => speechWords(s.normalize('NFKC').toLowerCase().replace(/\p{P}+/gu,' '));

// Read the selected scenario independently of scenes.js. A fully populated shot
// list cannot supply its own missing evidence. The links describe planned delivery.
function readScenarioContinuity(directory, board) {
  const source = path.join(directory, 'scenario.md');
  const findings = [], links = [];
  const warn = (what, scenes = []) => findings.push({level:'warn', code:'scenario_continuity', where:'scenario.md', what, scenes});
  let dialogue = null, beatCoverage, delivery;
  let placements;
  const report = status => {
    const promiseCoverage = require('../../_shared/episode-authoring/story-promises.js').episodeCoverage(directory,{
      board, shots:(keys,events) => promiseShots(board,keys,events,placements),
    });
    const returns = require('../../_shared/episode-authoring/return-viewing.js').episode(directory,board);
    return {...returns,source, status, links, findings, dialogue, ...(delivery ? {delivery} : {}), ...(beatCoverage ? {beatCoverage} : {}), promiseCoverage};
  };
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
  // Counted for the director. It never changes the status.
  const notes = openDelivery(draft.beats, board);
  if (notes) delivery = {noted:notes.noted, open:notes.open.length, lines:notes.open, pairs:notes.pairs};
  if (!dialogue) {
    warn('The structured scenario has no readable event list to compare with the soundtrack.');
    return report('unreadable');
  }
  const {events, links:dependencies, issues, declared} = scenarioPrerequisites(draft.beats);
  for (const issue of issues) warn(issue);
  if (!events.size && !dependencies.length && !findings.length && !hasBindings) return unrecorded();

  placements = picturePlacements(board, events, warn);
  if (Array.isArray(draft.synopsisBeatEvents)) {
    beatCoverage = synopsisCoverage(draft.synopsisBeatEvents, events, placements, warn);
  }
  const endpoint = key => {
    const pictures = (placements.get(key) ?? []).map(({scene, pictureBeat, opening, owners, spoken}) =>
      ({scene, pictureBeat, opening, shots:owners.map(({id, performance}) => ({id, performance})),
        ...(spoken ? {speechPosition:spoken.firstPosition} : {}),
        ...(spoken?.editedSpeech.length ? {editedSpeech:spoken.editedSpeech} : {}),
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

// Advance through the actual action string and speech spans, including several turns on one shot.
function synopsisCoverage(keys, events, placements, warn) {
  const actionEnds = new Map(), adaptations = new Map();
  let previous;
  return keys.map(key => {
    const rows = placements.get(key) || [], row = rows[0], owner = row?.owners[0], event = events.get(key);
    const missing = reason => {
      warn(reason + ' (' + key + ').', row ? [row.scene] : []);
      return {key, passages:[]};
    };
    if (rows.length !== 1 || row.owners.length !== 1 || !event || owner.playback === undefined)
      return missing('Bind this turn to exactly one picture with a playable shot');
    if (previous && (previous.lastPlayback > owner.playback || previous.picture > row.picture ||
        (previous.picture === row.picture && previous.position >= row.position)))
      return missing('Place this turn after its preceding turn in both picture and playback order');
    let passage = event.text, lastPlayback = owner.playback;
    if (event.kind === 'action') {
      passage = row.evidence ?? event.text;
      if (typeof passage !== 'string' || !/[\p{L}\p{N}]/u.test(passage)) return missing('Quote the shot action');
      const start = owner.action.indexOf(passage,actionEnds.get(owner.id) ?? 0);
      if (start < 0) return missing('Quote a distinct passage of the actual shot action in performance order');
      if (row.evidence && adaptations.has(passage) && adaptations.get(passage) !== event.text)
        return missing('Give different source actions distinguishable on-screen evidence');
      if (row.evidence) adaptations.set(passage,event.text);
      actionEnds.set(owner.id,start + passage.length);
    } else {
      if (!row.spoken || (previous?.speechEnd !== undefined && row.spoken.start <= previous.speechEnd))
        return missing('Place this turn in its actual spoken words in order');
      lastPlayback = row.spoken.lastPlayback;
    }
    previous = {lastPlayback, picture:row.picture, position:row.position, speechEnd:row.spoken?.end ?? previous?.speechEnd};
    return {key, shotId:owner.id, passages:[passage], ...(event.kind === 'action' && passage !== event.text ? {sourceAction:event.text} : {})};
  });
}

function picturePlacements(board, events, warn) {
  const placements = new Map();
  const sceneByNo = new Map((board.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
  const excerpts = new Map(), tokens = [], occupied = new Set();
  const playback = playbackEntries(board.SCENES ?? []).filter(row => !row.unscheduled);
  const playbackIndex = new Map(playback.map((row, i) => [row.i, i]));
  for (const {shot, event, group, kind, character, to, delivery, quote, together, unresolvedTiming, ambiguousSpeech, unresolvedVisual, conflictingAction} of storyPerformance(board)) {
    if (!quote) continue;
    if (!excerpts.has(shot)) excerpts.set(shot, []);
    const card = board.SCENES[shot - 1], raw = card.performance?.[event - 1];
    const line = kind === 'action' ? undefined : card.narration?.[group - 1];
    const excerpt = {kind, ...(raw?.key ? {key:raw.key} : {}), ...(card.edit && kind === 'action' ? {event} : {}),
      character:line?.speaker ?? character, to, delivery, voiceoverKind:line?.voiceoverKind,
      text:quote, together, unreliable:unresolvedTiming || ambiguousSpeech || conflictingAction || unresolvedVisual,
      conflictingSpeaker:character && line?.speaker && character !== line.speaker};
    const position = excerpts.get(shot).length;
    excerpts.get(shot).push(excerpt);
    if (kind !== 'action') {
      for (const word of words(quote)) tokens.push({word, line:excerpt, key:raw?.key, card, shot, event, index:shot - 1, position, playback:playbackIndex.get(shot - 1)});
    }
  }
  const cards = new Map();
  for (const [index, shot] of (board.SCENES ?? []).entries()) {
    const beats = require('./shot-moments.js').keys(shot);
    if (!beats.length || shot.type === 'broll' || shot.type === 'outro') continue;
    if (!cards.has(shot.scene)) cards.set(shot.scene, []);
    const action = performedShotAction(shot,sceneByNo.get(shot.scene));
    for (const beat of beats) cards.get(shot.scene).push({action:action || '', beat, id:shot.id, index, playback:playbackIndex.get(index), performance:excerpts.get(index + 1) ?? []});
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
        placements.get(key).push({scene:no, pictureBeat:beat.key, opening:beat.opening, picture, position, owners, evidence:beat.scenarioEvidence?.[key], spoken:speech.get(key)});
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

// Resolve a literal citation before mapping it to the normalized speech tokens.
function spokenExcerpt(text, span, quote) {
  if (typeof quote !== 'string') return [];
  const body = text.trim().replace(/\s+/gu,' '), part = quote.trim().replace(/\s+/gu,' ');
  const parts = words(part);
  if (!parts.length) return [];
  for (let at = body.indexOf(part); at >= 0; at = body.indexOf(part,at+1)) {
    const start = words(body.slice(0,at)).length;
    if (parts.every((word,i) => word === span[start+i]?.word)) return span.slice(start,start+parts.length);
  }
  return [];
}

// A keyed line starts on its bound picture. Its uninterrupted speech can
// continue on adjacent shots of the same scene without borrowing another event.
function spokenPositions(keys, events, owner, tokens, occupied) {
  const positions = new Map();
  let next = 0;
  for (const key of keys) {
    const event = events.get(key);
    if (!event || event.kind === 'action') continue;
    const target = words(spokenForm(event));
    const candidates = [];
    // Start at the cited line. Its uninterrupted continuation may occupy
    // unkeyed groups in this shot or the next one.
    const bound = tokens.some(token => token.index === owner && token.key === key);
    for (let start = 0; target.length && start + target.length <= tokens.length; start++) {
      if (tokens[start].index !== owner || (bound && tokens[start].key !== key)) continue;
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
    const span = tokens.slice(start,end+1);
    const shotIds = [...new Set(span.map(token => token.card.id))];
    // A line addressed to the viewer cannot stand in for an unknown listener
    // inside the scene. Check the entire span, including a second shot.
    const castMatches = span.every(({line}) => {
      const recipient = line.to ?? (line.voiceoverKind === 'inner_thought' ? 'self' :
        event.kind === 'narration' ? 'audience' : undefined);
      return !line.unreliable && !line.conflictingSpeaker && (!event.to || event.to === recipient);
    });
    // The same words can occur on an earlier shot outside the cited passage.
    const shotsFor = (passage, quote = passage) => {
      // A pronunciation can change token count. Bind a complete source
      // quote to the complete spoken span, never guess a partial offset.
      const excerpt = passage===event.text ? span : spokenExcerpt(spokenForm(event),span,passage);
      const cited = quote === passage ? excerpt : spokenExcerpt(passage,excerpt,quote);
      return [...new Set(cited.map(token => token.card.id))];
    };
    // A sentence may span several shots and several delivery groups per shot.
    // Keep the original event numbers so an edit cannot drop just its negation.
    const editedSpeech = span.filter((t,i)=>t.card.edit && span[i-1]?.line!==t.line)
      .map(({shot,event})=>({shot,event}));
    positions.set(key, {start, end, castMatches, shotsFor, editedSpeech, firstPosition:tokens[start].position, lastShot:tokens[end].index,
      lastPlayback:tokens[end].playback, lastPosition:tokens[end].position, lastTogether:tokens[end].line.together, shotIds});
    next = Math.max(next, start + target.length);
    for (let i = start; i < start + target.length; i++) occupied.add(i);
  }
  return positions;
}

// The shot action can contain several passages with dialogue between them.
// Walk the same events as the blind export to compare the action and speech clocks.
function performanceEnd(owner, spoken, passage, previous, event, key) {
  const here = previous?.index === owner.index ? previous : null;
  const rows = owner.performance;
  const start = spoken?.firstPosition ?? here?.position ?? 0;
  for (let i = start; i < rows.length; i++) {
    const row = rows[i];
    if (!spoken && row.kind !== 'action') continue;
    if (row.unreliable || (here && i < here.position)) return;
    const simultaneous = here && here.event.beat === event.beat && here.event.moment === event.moment;
    if (!simultaneous && here?.together && row.together === here.together) return;
    if (spoken) return {index:spoken.lastShot,position:spoken.lastPosition,together:spoken.lastTogether,event};
    // The image instruction may be translated. synopsisCoverage already
    // checked it against the shot action. Use the original words only when
    // the performed action independently carries the exact same event key.
    const from = here?.position === i ? here.end : 0;
    const quote = row.key===key && event.text?.trim() && !row.text.includes(passage)
      ? event.text : passage;
    const offset = row.text.indexOf(quote,from);
    if (offset >= 0) return {index:owner.index,position:i,end:offset+quote.length,together:row.together,event};
  }
}

// Extra plant anchors must never expand mandatory decision-read coverage.
function promiseShots(board, keys, events, placements = picturePlacements(board,events,() => {})) {
  const coverage = synopsisCoverage(keys,events,placements,() => {});
  const unique = new Map();
  for (const shot of board.SCENES ?? []) {
    const narrative = !['cta','branding'].includes(shot.beat) && !['broll','outro','branding'].includes(shot.type);
    unique.set(shot.id,narrative && !unique.has(shot.id));
  }
  let previous;
  return new Map(coverage.map(row => {
    const pictures = placements.get(row.key) ?? [];
    const {spoken,scene} = pictures[0] ?? {};
    row.scene = scene;
    row.sequence = board.STRUCTURE?.sequences?.find(s => s.scenes?.includes(scene));
    if (spoken?.shotIds?.length) {
      row.shotIds = spoken.shotIds;
      if (row.shotIds.length > 1) row.shotsFor = spoken.shotsFor;
      if (spoken.editedSpeech.length) row.editedSpeech = spoken.editedSpeech;
    }
    if (spoken?.castMatches === false || !(row.shotIds ?? [row.shotId]).every(id => id && unique.get(id))) row.passages = [];
    if (row.passages.length) {
      const end = performanceEnd(pictures[0].owners[0],spoken,row.passages[0],previous,events.get(row.key),row.key);
      if (end) {
        previous = end;
        // A short passage can belong to a longer performed action. Keep the
        // exact occurrence found above, even if that sentence repeats later.
        const action = !spoken && pictures[0].owners[0].performance[end.position];
        if (action?.event) row.editedAction = {shot:end.index+1,event:action.event};
      }
      else row.passages = [];
    }
    if (!row.passages.length) row.expectedShots = pictures.flatMap(p => p.owners.map(o => o.id)).filter(Boolean);
    return [row.key,row];
  }));
}

module.exports = {readScenarioContinuity,promiseShots};
