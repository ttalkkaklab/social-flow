'use strict';

const { STYLES } = require('../../storyboard/references/production-mode.js');
const { entries, VALUES } = require('../../storyboard/references/film-techniques.js');

// Use the same film catalogue and style presets the offline review page loads.
function readGlossary() {
  return {
    styles: Object.entries(STYLES).map(([id, style]) => ({id, ...style})),
    techniques: entries.map(({glyph, ...term}) => term),
    guides: VALUES,
    sound: [
      {term:'Underscore', use:'A sustained passage under dialogue or action. Choose its dramatic entrance and release.'},
      {term:'Leitmotif', use:'A returning musical idea associated with a named character, threat or event.'},
      {term:'Ostinato', use:'A repeating musical figure. Direct its development and the beat where it stops.'},
      {term:'Stinger', use:'A brief accent. Place it at the reveal or reaction in the accepted take.'},
      {term:'Diegetic', use:'A sound with a source in the story world. A specific new radio song can use ACE in post.'},
      {term:'Non-diegetic', use:'A sound outside the story world. Score uses ACE. Episode narration stays in the native video soundtrack.'},
    ],
  };
}

module.exports = { readGlossary };
