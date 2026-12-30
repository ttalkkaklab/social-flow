'use strict';

const { STYLES } = require('../../storyboard/references/production-mode.js');
const { entries, VALUES } = require('../../storyboard/references/film-techniques.js');

// Use the same film catalogue and style presets the offline review page loads.
function readGlossary() {
  return {
    styles: Object.entries(STYLES).map(([id, style]) => ({id, ...style})),
    techniques: entries.map(({glyph, ...term}) => term),
    guides: VALUES,
    story: [
      {term:'Setup', ko:'셋업', koUse:'나중에 쓰일 단서를 심는다. 지도에 두 번째 점이 나타난다. 비트 시트에서 인물과 상황을 소개하는 단계와 구분한다.', use:'Plant a clue, action or expectation at any turn. The map shows two dots. The Snyder Set-Up beat introduces the situation.'},
      {term:'Payoff', ko:'페이오프', koUse:'앞에서 생긴 궁금증에 답한다. 낯선 사람이 멈추자 두 번째 점도 멈춘다.', use:'Answer the expectation with an observable result. The second dot stops when the stranger stops.'},
      {term:'Cliffhanger', ko:'클리프행어', koUse:'연재물에서 다음 사건이 궁금한 순간에 회차를 끝낸다. 낯선 사람이 건너려는 다리에 금이 간다.', use:'A serial may cut on a new consequence after resolving the local question. The bridge cracks as the stranger tries to cross.'},
    ],
    sound: [
      {term:'Underscore', use:'A sustained passage under dialogue or action. Choose its dramatic entrance and release.'},
      {term:'Leitmotif', use:'A returning musical idea associated with a named character, threat or event.'},
      {term:'Ostinato', use:'A repeating musical figure. Direct its development and the beat where it stops.'},
      {term:'Stinger', use:'A brief accent. Place it at the reveal or reaction in the accepted take.'},
      {term:'Diegetic', use:'A sound with a source in the story world. A specific new radio song can use Lyria in post.'},
      {term:'Non-diegetic', use:'A sound outside the story world. Score uses Google Lyria. Episode narration stays in the native video soundtrack.'},
    ],
  };
}

module.exports = { readGlossary };
