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

function h3BackgroundMusic(board, scene, projectDefault = true) {
  const { h3BackgroundMusic: preference = projectDefault } = board.PRODUCTION ?? {};
  if (typeof preference !== 'boolean') throw new Error('PRODUCTION.h3BackgroundMusic must be a boolean');
  if (scene.music?.decision) return scene.music.decision === 'native';
  if (board.STORY?.authoring === 'story-first') return false;
  if (Array.isArray(board.MUSIC?.$timeline)) return preference && sceneCueLookup(board)(scene.no).length === 0;
  // A legacy bed starts at the opening and continues across cue changes.
  return preference && !board.MUSIC?.base && !board.SCENES.some(card => card.sound?.cue);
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

module.exports = { sceneCueLookup, h3BackgroundMusic, selectedRecording };
