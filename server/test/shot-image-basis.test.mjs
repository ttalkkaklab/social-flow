import test from 'node:test';
import assert from 'node:assert/strict';
import { guideImageBasis, sceneImageDirection, startImageBasis } from '../dist/shot-image-basis.js';

test('the card a writer is about to save reads the scene direction of the board card it replaces', () => {
  const card = { id: 's1', scene: 1, shot: { size: 'ms' }, visual: {} };
  const board = { FORMAT: '16x9', STRUCTURE: { scenes: [{ no: 1, directionDefaults: { axis: 'The door stays at screen left.' } }] }, SCENES: [card] };
  const saved = { ...card, referenceImage: 'images/s1.png' };
  assert.match(sceneImageDirection(board, card), /The door stays at screen left\./);
  // recordShotImage records the basis from the copy; video_plan checks it against the card in the list.
  assert.equal(startImageBasis(saved, board.FORMAT, sceneImageDirection(board, saved)), startImageBasis(card, board.FORMAT, sceneImageDirection(board, card)));
});

test('a horizontal camera change invalidates a prior opening even at the same crop and height',()=>{
  const basis=azimuth=>startImageBasis({shot:{size:'mcu',angle:'eye',coverage:{azimuth}}},'9x16','');
  assert.notEqual(basis(35),basis(145));
});

test('a changed landing target invalidates the still while the previous Flow basis stays reproducible',()=>{
  const rack={id:'camera.rack-focus',from:'palm',to:'smile'};
  const guide={cameraAnchor:'end',picture:'He waits.'};
  const card={id:'s1',shot:{techniques:[rack]},visual:{guideFrames:[guide]}};
  const basis=old=>guideImageBasis(card,guide,undefined,old);
  const legacy=basis(true),before=basis();
  rack.to='eyes';
  assert.notEqual(basis(),before);
  assert.equal(basis(true),legacy);
  card.shot.techniques=[];
  guide.imageDirection={focus:'hand'};
  const single=basis();
  card.shot.depth={mode:'moderate',focus:'fingers'};
  assert.notEqual(basis(),single);
});

test('a shot light makes its pictures stale even when it repeats the scene lighting',()=>{
  const guide={picture:'He waits.'},card=light=>({id:'s1',scene:1,shot:{size:'ms',...(light ? {light} : {})},visual:{guideFrames:[guide]}});
  const board={FORMAT:'9x16',STRUCTURE:{scenes:[{no:1,directionDefaults:{lighting:'One lamp.'}}]}};
  const start=shot=>startImageBasis(shot,board.FORMAT,sceneImageDirection(board,shot));
  assert.notEqual(start(card('One lamp.')),start(card()));
  assert.notEqual(guideImageBasis(card('Moonlight.'),guide),guideImageBasis(card('One lamp.'),guide));
});

test('adding, changing, reversing and clearing rollDeg invalidates opening and guide bases while keeping legacy unrolled hashes intact', () => {
  const guide = { cameraAnchor: 'end', picture: 'She turns.' };
  const make = rollDeg => ({
    id: 's1', scene: 1, shot: { size: 'mcu', angle: 'low' },
    visual: { camera: rollDeg === undefined ? { movement: 'static' } : { movement: 'static', rollDeg }, guideFrames: [guide] },
  });
  const unrolledStart = startImageBasis(make(undefined), '9x16', '');
  const cwStart = startImageBasis(make(15), '9x16', '');
  const ccwStart = startImageBasis(make(-15), '9x16', '');
  assert.notEqual(cwStart, unrolledStart);
  assert.notEqual(ccwStart, cwStart);
  const unrolledGuide = guideImageBasis(make(undefined), guide);
  const cwGuide = guideImageBasis(make(15), guide);
  const ccwGuide = guideImageBasis(make(-15), guide);
  assert.notEqual(cwGuide, unrolledGuide);
  assert.notEqual(ccwGuide, cwGuide);
});
