import assert from 'node:assert/strict';
import test from 'node:test';
import { h3ActionCutWarnings } from '../dist/h3-action.js';

const shots = [{id:'approach',exchange:'bell',phase:'start'},{id:'contact',exchange:'bell',phase:'change'}];
const review = (outgoing,incoming,cards=shots) => h3ActionCutWarnings(
  '[Shot 1] '+outgoing+'\n[Shot 2] '+incoming,cards,[]).map(line=>line.split(':')[0]);

test('an action cut flags a repeated event or a start already ending on contact', () => {
  assert.deepEqual(review('She presses the button.','She presses the button.'),['action_cut_replay']);
  assert.deepEqual(review('The ball hits the floor before the cut.','Open on contact.'),['action_cut_replay']);
  assert.deepEqual(review('The ball approaches the floor.','Do not replay the previous bounce. Continue into the rebound.'),[]);
  assert.deepEqual(review('She presses the button.','She presses another button.'),[]);
  assert.deepEqual(review('She presses the button.','She presses the button.',[shots[0],{...shots[1],exchange:'door'}]),[]);
  assert.deepEqual(review('The ball approaches.','The coach says “Replay the very same bounce from its beginning.”'),[]);
  assert.deepEqual(review('She presses the button.','Instant replay: repeat the same press from another angle.'),[]);
  assert.deepEqual(review('She presses the button.','\nSound: Repeat the previous bell from its beginning.'),[]);
  assert.match(h3ActionCutWarnings('She presses the button. Then cut directly. She presses the button.',shots,[])[0],/action_cut_replay: approach → contact/);
});

test('a foreground conflict belongs to one area of one shot', () => {
  assert.deepEqual(review('The foreground stays empty.','The reins appear in the foreground.'),[]);
  assert.deepEqual(review('','The reins appear in the foreground. The top of the frame stays empty.'),[]);
  assert.deepEqual(review('','Show the reins in the foreground. Keep the foreground clear of other horses.'),[]);
  assert.deepEqual(review('','Initially the foreground is empty. The reins enter the foreground.'),[]);
  for (const action of ['Nothing enters the foreground.', 'Show the rider beyond the foreground.', 'A rider is visible behind the foreground.'])
    assert.deepEqual(review('',action+' Keep the foreground empty throughout the shot.'),[]);
  assert.deepEqual(review('','Keep the foreground empty throughout the shot.\nSound: Footsteps fill the foreground.'),[]);
  assert.deepEqual(review('','Show the reins at frame bottom. Keep everything from frame bottom to frame top empty throughout the shot if the reins disappear.'),[]);
  assert.deepEqual(review('','The reins appear in the foreground. The foreground stays empty throughout.'),['action_framing_conflict']);
  assert.throws(()=>review('','Show the reins at frame bottom. Keep the bottom of the frame completely empty throughout the same shot.'),/action_framing_conflict: contact/);
  assert.throws(()=>review('','Show the reins at frame bottom, and keep the bottom of the frame empty throughout the same shot.'),/action_framing_conflict: contact/);
  assert.deepEqual(review('','True saddle POV. Keep the foreground free of other horses.'),['action_pov_anchor_unconfirmed']);
  assert.deepEqual(review('','True saddle POV. Keep the foreground free of other riders. The chestnut’s ears bob at frame bottom.'),[]);
});
