import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneImageDirection, startImageBasis } from '../dist/shot-image-basis.js';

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
