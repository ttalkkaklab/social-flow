import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const direction = require('../../skills/storyboard/references/shot-direction.js');

test('playback links keep original shot numbers when an outro precedes an interleaved b-roll', () => {
  const scenes = [{ type: 'cover', duration: 3 }, { type: 'outro' }, { type: 'points' }, { type: 'broll', after: 2 }];
  assert.deepEqual(direction.playbackEntries(scenes).map(entry => entry.i), [0, 2, 3, 1]);
  assert.deepEqual([...direction.timeline(scenes, 'en').matchAll(/href="#shot-(\d+)"/g)].map(m => +m[1]), [1, 3, 4, 2]);
  scenes.push({type:'broll', after:2}, {type:'broll', after:100});
  assert.deepEqual(direction.playbackEntries(scenes).map(e=>e.i), [0,2,3,4,5,1]);
  assert.deepEqual(direction.playbackEntries(scenes).filter(e=>e.unscheduled).map(e=>e.i), [5]);
});
test('summary is read-only, escaped, visibly labeled and links to keyboard-accessible details', () => {
  const scene = Object.freeze({ duration: 4, transition: 'cut',
    shot: Object.freeze({ cutType: 'reaction' }),
    visual: Object.freeze({ camera: Object.freeze({ movement: 'dolly in' }) }),
    edit: Object.freeze({ continuity: '<script>alert(1)</script>' }) });
  const before = JSON.stringify(scene);
  const html = direction.summary(scene, 2, {}, 'en');
  assert.match(html, /href="#direction-shot-3"/);
  assert.match(html, />Dolly</);
  assert.match(html, />Reaction</);
  assert.match(html, /Planned 4s/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.equal(JSON.stringify(scene), before);
});

test("a hold explained on the shot's own camera work counts as explained", () => {
  const unexplained = reason => direction.facts({STRUCTURE:{scenes:[{no:1}]}, SCENES:[{id:'s0001', scene:1, type:'points', duration:4, shot:{size:'fs', videoDesign:{action:'She waits.'},
    cameraWork:{technique:'camera.static', reason}}}]}).heldBeats.length;
  assert.equal(unexplained('She waits.'), 1, 'the action repeated is not a reason');
  assert.equal(unexplained('The empty doorway beside her has to stay in view.'), 0);
});
