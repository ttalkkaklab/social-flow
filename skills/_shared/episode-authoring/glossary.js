'use strict';

const { STYLES } = require('../../storyboard/references/production-mode.js');
const { entries, VALUES } = require('../../storyboard/references/film-techniques.js');

// Use the same film catalogue and style presets the offline review page loads.
function readGlossary() {
  return {
    styles: Object.entries(STYLES).map(([id, style]) => ({id, ...style})),
    techniques: entries.map(({glyph, ...term}) => term),
    guides: VALUES,
  };
}

module.exports = { readGlossary };
