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

function h3BackgroundMusic(board, scene, projectDefault = false) {
  const { h3BackgroundMusic: preference = projectDefault } = board.PRODUCTION ?? {};
  if (typeof preference !== 'boolean') throw new Error('PRODUCTION.h3BackgroundMusic must be a boolean');
  if (scene.music?.decision) return scene.music.decision === 'native';
  if (Array.isArray(board.MUSIC?.$timeline)) return preference && sceneCueLookup(board)(scene.no).length === 0;
  // A legacy bed starts at the opening and continues across cue changes.
  return preference && !board.MUSIC?.base && !board.SCENES.some(card => card.sound?.cue);
}

module.exports = { sceneCueLookup, h3BackgroundMusic };
