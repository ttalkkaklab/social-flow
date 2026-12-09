'use strict';

// The score for a scene can start on an earlier card and continue across the cut.
function sceneCueLookup(board) {
  const shots = Array.isArray(board?.SCENES) ? board.SCENES : [];
  const spans = Array.isArray(board?.MUSIC?.$timeline) ? board.MUSIC.$timeline : [];
  const at = id => shots.findIndex(shot => shot?.id === id);
  const ranges = spans.flatMap(span => {
    let first = at(span?.start?.shotId), last = at(span?.end?.shotId);
    if (first < 0 || last < 0) return [];
    if (span.start.atSeconds === 'end') first++;
    if (span.end.atSeconds === 0) last--;
    return [{ cue: span.cue, first, last }];
  });
  return no => {
    const cards = shots.flatMap((shot, index) => shot?.scene === no ? [index] : []);
    return [...new Set(ranges.filter(range => cards.some(index => index >= range.first && index <= range.last)).map(range => range.cue))];
  };
}

// Use the downloaded bytes that were auditioned with the picture, including on
// the library review page. Symlinks must still resolve inside this storyboard.
function selectedRecording(cue, directory) {
  const fs = require('node:fs'), path = require('node:path'), {createHash} = require('node:crypto');
  const {songId, file: relative, sha256} = cue.recording;
  if (cue.asset || typeof songId !== 'string' || !songId.trim() || typeof relative !== 'string' || path.isAbsolute(relative))
    throw new Error('Invalid selected ACE recording');
  const root = fs.realpathSync(directory), file = fs.realpathSync(path.resolve(root, relative));
  if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile() ||
      createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== sha256)
    throw new Error('Selected ACE file changed or is outside the storyboard');
  return file;
}

// A named in-world recording is added in the edit. The take supplies its physical cause and reaction.
function sceneMusicSources(board, scene) {
  if (!board?.MUSIC || !Number.isInteger(scene)) return [];
  const used = new Set(sceneCueLookup(board)(scene));
  const sources = new Set(Object.entries(board.MUSIC)
    .filter(([name, cue]) => cue?.identity?.worldSource && (used.has(name) || cue.identity.sourceScenes?.includes(scene)))
    .map(([, cue]) => cue.identity.worldSource));
  return [...sources];
}

function sourceMusicDirection(board, scene) {
  return sceneMusicSources(board, scene).map(source => `For ${source}, capture the physical handling and listener reactions. Leave its song silent for the editor.`).join(' ');
}

// What each role asks of the recording. The spot decides where it plays.
const ROLE_BRIEF = {
  underscore: () => 'Underscore: a restrained bed that stays under speech, with no lead melody in the vocal range and even dynamics that hold through a fade at either end.',
  leitmotif: cue => `Leitmotif for ${cue.identity.motifSubject}: state one short motif of three to six notes alone in the opening bars and keep its pitches, rhythm and instrument recognizable to the end.`,
  ostinato: () => 'Ostinato: one figure of one or two bars repeated from the first beat with no new melody. Add or drop layers to change the tension and end on a clean stop.',
  stinger: () => 'Stinger: isolated one-shot accents, each starting on its first sample and decaying to silence within three seconds, with two seconds of silence between them. No intro, bed or rhythm.',
};
const DIRECTION_LABELS = { mood: 'Mood', instruments: 'Instruments', tempo: 'Tempo', shape: 'Shape', dialogueSpace: 'Room for speech' };

// The ACE brief of a storyboard cue: its roles first, then the musical choices recorded with it.
function cueBrief(board, name) {
  const cue = board?.MUSIC?.[name];
  if (!cue || typeof cue !== 'object' || String(name).startsWith('$')) return null;
  const roles = (cue.identity?.roles ?? []).filter(role => ROLE_BRIEF[role]);
  const source = cue.identity?.worldSource;
  const stop = text => /[.!?]$/.test(text.trim()) ? text.trim() : text.trim() + '.';
  const prompt = [...roles.map(role => ROLE_BRIEF[role](cue)), source ? `Heard in the scene from ${source}.` : '',
    ...Object.entries(DIRECTION_LABELS).flatMap(([key, label]) => typeof cue.direction?.[key] === 'string' ? [`${label}: ${stop(cue.direction[key])}`] : []),
    roles.length && !source ? 'Instrumental, no voices.' : ''].filter(Boolean).join(' ');
  return prompt ? { roles, prompt, ...(cue.recording ? { recording: cue.recording } : {}) } : null;
}

module.exports = { sceneCueLookup, selectedRecording, sceneMusicSources, sourceMusicDirection, cueBrief };
