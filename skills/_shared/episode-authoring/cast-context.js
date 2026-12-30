'use strict';

// What a writer needs to keep a character sounding like themselves: the sheet's
// speech notes and what the character said in the episode before. Author-facing
// only. A reader's packet and a model prompt never receive it.
const fs = require('node:fs');
const path = require('node:path');
const {GROUPS, identityCharacter, direction} = require('../character-identity.js');
const {digest} = require('./revision.js');
const {readContract} = require('../../storyboard/references/scenario-v2.js');
const {compareScenarioSpeech, deliveryNote} = require('../../storyboard/references/scenario-speech.js');

// The fields a line of dialogue is written from.
const SPEECH_FIELDS = [['speech','register'], ['speech','examples'], ['personality','traits'], ['story','relationships']];
const LINES_PER_CHARACTER = 16;
const text = file => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };

function readCast(boardDir) {
  const source = text(path.join(boardDir, 'cast.json'));
  if (source === null) return null;
  let list = JSON.parse(source).characters;
  // An older snapshot keys its characters by id.
  if (list && typeof list === 'object' && !Array.isArray(list)) list = Object.entries(list).map(([id, value]) => ({...value, id}));
  if (!Array.isArray(list) || list.some(entry => typeof entry?.id !== 'string' || !entry.id))
    throw new Error('storyboard/cast.json needs {"characters":[{"id","source"}]}');
  return list;
}

// Compile on every read. A pending basic field still leaves the speech notes usable.
function sheet(boardDir, {id, source}) {
  try {
    const file = typeof source === 'string' && source ? path.resolve(boardDir, source) : '';
    // Only this channel's own sheet for this character, not a link or a path into another channel.
    const own = path.join(path.resolve(boardDir, '../../..'), 'assets', 'characters', id, 'identity.md');
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(id) || file !== own) throw new Error('source is not this channel\'s assets/characters/' + id + '/identity.md');
    let body = null;
    try { if (fs.lstatSync(file).isFile()) body = fs.readFileSync(file, 'utf8'); } catch { /* missing */ }
    if (body === null) throw new Error('identity.md is missing');
    const character = identityCharacter(body, {ready:false});
    const acting = (GROUPS.find(group => group[0] === 'acting')?.[3] || []).flatMap(([key, , label]) => {
      const field = character.acting?.[key];
      return field?.status === 'confirmed' ? [label + ': ' + (Array.isArray(field.value) ? field.value.join('; ') : field.value)] : [];
    }).join('\n');
    const missing = SPEECH_FIELDS.filter(([group, key]) => !['confirmed','not_applicable'].includes(character[group]?.[key]?.status))
      .map(([group, key]) => group + '.' + key);
    return {name:/^#\s+(.+?)\s*$/m.exec(body)?.[1],
      sheet:{version:character.version, dialogue:direction(character, {ready:false}).dialogue, ...(acting ? {acting} : {}), missing}};
  } catch (error) {
    return {sheet:{unreadable:String(error.message).slice(0, 300)}};
  }
}

// The episode before is named by the saved synopsis, else by the caller. Never inferred.
function previousEpisode(boardDir, synopsis, given) {
  let saved;
  try { saved = synopsis && require('./synopsis-plan.js').savedSynopsis(synopsis).option?.promises?.previous; } catch { /* a draft names none */ }
  const episode = typeof saved?.episode === 'string' && saved.episode ? saved.episode : given;
  if (!episode) return null;
  const report = {episode, ...(given && given !== episode ? {given} : {})};
  const here = path.dirname(boardDir), prior = path.join(path.dirname(here), episode), board = path.join(prior, 'storyboard');
  // Only a real folder beside this episode. A link, a path or this episode itself is not a previous episode.
  let sibling = false;
  try { sibling = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(episode) && fs.lstatSync(prior).isDirectory() && fs.realpathSync(prior) !== fs.realpathSync(here); } catch { /* missing */ }
  if (!sibling) return {report:{...report, unresolved:'episodes/' + episode + ' is not an episode folder beside this one'}};
  const scenario = text(path.join(board, 'scenario.md'));
  if (scenario === null) return {report:{...report, unresolved:'no scenario.md in episodes/' + episode + '/storyboard'}};
  let draft;
  try { draft = readContract(scenario); } catch (error) { return {report:{...report, unresolved:'scenario unreadable: ' + String(error.message).slice(0, 200)}}; }
  if (!Array.isArray(draft?.beats)) return {report:{...report, unresolved:'the scenario has no event list'}};
  const revision = digest([text(path.join(board, 'synopsis.md')), scenario]);
  const pinned = saved?.episode === episode && typeof saved.storyRevision === 'string' ? saved.storyRevision : undefined;
  // state compares content only. completed says whether that manuscript was recorded as a finished story.
  let completed = false;
  try { completed = JSON.parse(text(path.join(prior, '.work/production-workflow.json'))).authoring?.story === revision; } catch { /* no receipt */ }
  Object.assign(report, {source:'scenario', state:!pinned ? 'unpinned' : pinned === revision ? 'same' : 'changed', completed, ...(pinned ? {pinnedRevision:pinned} : {}), revision});
  // The published words can differ from the manuscript. Say so; the comparison stays where it is.
  const scenes = text(path.join(board, 'scenes.js'));
  if (scenes !== null) try {
    const {evaluateWindowScript} = require('../scenes-vm.js');
    const found = compareScenarioSpeech(draft.beats, evaluateWindowScript(scenes, {filename:path.join(board, 'scenes.js')}));
    if (found?.status === 'different') {
      report.boardDiffers = {};
      for (const {code} of found.findings) report.boardDiffers[code] = (report.boardDiffers[code] || 0) + 1;
    }
  } catch { /* an unreadable board says nothing about the words */ }
  return {report, board, draft};
}

// First and last line to each listener: the two ends only. `total` and the keys lead back to the manuscript.
function precedent(draft, id) {
  const spoken = (draft.beats || []).flatMap(beat => Array.isArray(beat?.events) ? beat.events : [])
    .filter(e => ['dialogue','narration'].includes(e?.kind) && e.character === id && typeof e.text === 'string' && e.text.trim());
  if (!spoken.length) return null;
  const groups = new Map();
  for (const e of spoken) {
    const inner = e.voiceoverKind === 'inner_thought';
    const to = inner || e.to === id ? 'self' : e.to || (e.kind === 'narration' ? 'audience' : 'unidentified');
    const key = to + (inner ? '|inner' : '');
    if (!groups.has(key)) groups.set(key, []);
    const note = deliveryNote(e);
    groups.get(key).push({to, ...(inner ? {inner:true} : {}), text:e.text, ...(e.delivery ? {delivery:e.delivery} : {}),
      ...(note ? {note} : {}), ...(e.key ? {key:e.key} : {})});
  }
  let kept = [...groups.values()], omitted = 0;
  const size = rows => Math.min(rows.length, 2);
  while (kept.reduce((sum, rows) => sum + size(rows), 0) > LINES_PER_CHARACTER) {
    kept.splice(kept.reduce((least, rows, i) => rows.length < kept[least].length ? i : least, 0), 1);
    omitted++;
  }
  const voice = (draft.cast || []).find(member => member?.id === id)?.voice;
  return {...(typeof voice === 'string' && voice ? {voice} : {}), total:spoken.length,
    lines:kept.flatMap(rows => rows.length > 1 ? [rows[0], rows.at(-1)] : rows), ...(omitted ? {groupsOmitted:omitted} : {})};
}

/** `boardDir` is the episode's storyboard directory. Returns only the keys it can fill. */
function castContext(boardDir, {synopsis, previous} = {}) {
  const prior = previousEpisode(boardDir, synopsis, previous);
  const result = prior ? {previous:prior.report} : {};
  let cast, borrowed = false;
  try {
    cast = readCast(boardDir);
    // No cast chosen yet, whether the file is missing or empty: offer the earlier episode's.
    if (!cast?.length && prior?.board) { cast = readCast(prior.board); borrowed = !!cast?.length; }
  } catch (error) {
    return {...result, castUnreadable:String(error.message).slice(0, 300)};
  }
  if (!cast?.length) return result;
  const base = borrowed ? prior.board : boardDir;
  return {...result, ...(borrowed ? {castFrom:'previous'} : {}), cast:cast.map(entry => {
    const {name, sheet:notes} = sheet(base, entry);
    const lines = prior?.draft && precedent(prior.draft, entry.id);
    return {id:entry.id, name:name || entry.id, ...(entry.voiceOnly === true ? {voiceOnly:true} : {}), sheet:notes, ...(lines ? {precedent:lines} : {})};
  })};
}

module.exports = {castContext};
