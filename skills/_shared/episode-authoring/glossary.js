'use strict';

const { STYLES } = require('../../storyboard/references/production-mode.js');
const { entries, VALUES } = require('../../storyboard/references/film-techniques.js');

// Use the same film catalogue and style presets the offline review page loads.
// Passing { section: 'patterns', topic?, format?, limit? } returns bounded on-demand
// cinematography comparisons while preserving the exact legacy {} response unchanged.
function readGlossary(options) {
  if (options && options.section === 'patterns') {
    const { queryPatterns } = require('../../storyboard/references/cinematography-patterns.js');
    return queryPatterns(options);
  }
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
    composition: [
      {term:'Negative Space', ko:'여백', koUse:'인물 바깥의 빈 공간이나 어둠으로 고립·압도·시선 방향을 설계한다.', use:'Empty or dark frame area around an off-centre subject that conveys isolation, scale or visual weight.'},
      {term:'Short-Siding', ko:'리드룸 역이용', koUse:'시선이 향하는 쪽 여백을 의도적으로 지우고 인물을 가장자리로 밀어 막힘과 불안을 만든다.', use:'Placing the subject near the edge they look toward, removing look room to create pressure, unease or entrapment.'},
      {term:'Headroom', ko:'헤드룸', koUse:'머리 위와 프레임 상단 사이 여백. 줄이거나 살짝 자르면 가까이 다가선 압박감을 높인다.', use:'Space between the top of the head and the upper frame edge; tightening or cropping it intensifies intimacy or pressure.'},
      {term:'Catchlight', ko:'캐치라이트', koUse:'어두운 얼굴에서도 눈동자에 맺히는 작은 반사광. 역광 클로즈업에서 표정의 생기를 남긴다.', use:'A small light reflection in the eye that keeps a shadowed or backlit close-up readable and emotionally alive.'},
    ],
  };
}

module.exports = { readGlossary };
