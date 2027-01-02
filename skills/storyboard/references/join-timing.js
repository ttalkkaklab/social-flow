'use strict';

const path = require('node:path');

// File-backed validators keep their historical per-shot checks. Resolve the
// episode once, on the first real join, from the installed plugin only.
function joinTiming(board, file, fail) {
  if (!file || board?.STORY?.shotVideoVersion !== 2) return;
  const directory=path.dirname(path.resolve(file));
  const episode=path.basename(directory)==='storyboard' ? path.dirname(directory) : directory;
  let context;
  function read() {
    try {
      if (context) return context;
      const next=require('../../../server/dist/timing-check.bundle.cjs').sceneTimingContext(board,episode);
      if (!Array.isArray(next?.rows) || typeof next.resolveJoin!=='function' || typeof next.rowsFor!=='function')
        throw new Error('Invalid installed timing context.');
      return context=next;
    } catch (error) {
      const message='Cannot load storyboard timing checks. '+error.message;
      if (fail) fail(message);
      throw new Error(message,{cause:error});
    }
  }
  return {
    get rows() { return read().rows; },
    rowsFor:card=>read().rowsFor(card),
    resolveJoin:cards=>read().resolveJoin(cards),
  };
}

module.exports={joinTiming};
