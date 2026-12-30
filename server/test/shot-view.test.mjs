import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const V = require('../../skills/storyboard/references/shot-view.js');
const P = require('../../skills/storyboard/references/assemble-bg-prompt.js');

test('one explicit opening view overrides legacy source directions and yields to a moving end frame', () => {
  const view = { subject: 'Mina’s right hand', reason: 'The hand betrays her words', crop: 'Only the hand and key fill the frame', mode: 'profile-left', target: { point: [.3, -.1, .9], span: .25 } };
  const scene = { shot: { size: 'insert', angle: 'high', space: { facing: 'faces the camera' },
    techniques: [{ id: 'camera.rear' }, { id: 'framing.mcu' }] },
    visual: { camera: { view, framing: 'a frontal portrait', rear: true, movement: 'dolly out', end: 'the whole room is visible' } } };
  const start = P.assemble(P.frameOptions(scene)).prompt;
  assert.match(start, /Only the hand and key fill the frame/);
  assert.match(start, /left profile.*facing camera-left/);
  assert.doesNotMatch(start, /from behind|frontal portrait|faces the camera|chest up/);
  const end = P.assemble(P.frameOptions(scene, 'end')).prompt;
  assert.match(end, /whole room is visible/);
  assert.doesNotMatch(end, /Only the hand|left profile/);
  const clip = P.clipAssemble({ camera: scene.visual.camera, techniques: scene.shot.techniques });
  assert.match(clip.prompt, /Only the hand and key/);
  assert.doesNotMatch(clip.prompt, /frontal portrait|from behind|chest up/);
  assert.ok(!clip.missing.includes('framing'));
  for (const bad of [null, { ...view, mode: 'sideways' }, { ...view, target: { point: [0, 0], span: .2 } },
    { ...view, target: { point: [0, 0, Infinity], span: .2 } }, { ...view, target: { point: [0, 0, 0], span: 0 } },
    { ...view, mode: 'pov' }, { ...view, surprise: true }]) assert.ok(V.validate(bad).length);
  // A pov names its observer; what they see may be something no id stands for. OTS still frames a staged person.
  const seen = { subject: 'the empty platform', reason: 'r', crop: 'the whole platform', mode: 'pov', viewerId: 'mina' };
  assert.deepEqual(V.validate(seen), []);
  assert.match(V.validate({ ...seen, mode: 'ots' }).join(), /subjectId is required for ots/);
});

test('contradictory opening crop declarations fail before generation without treating incidental prose as a crop', () => {
  for (const size of ['els', 'ls', 'fs', 'mfs', 'ms', 'mcu', 'cu', 'choker', 'ecu'])
    assert.doesNotThrow(() => P.assemble({ size, scene: P.SIZE_WORDS[size] }), size);
  const view = { subject: 'Mina', reason: 'Reaction', crop: 'Full body, head to toe, both feet visible', mode: 'front' };
  assert.throws(() => P.assemble({ size: 'cu', camera: { view } }), /shot_framing_conflict/);
  assert.throws(() => P.assemble({ size: 'ms', camera: { framing: 'chest-up portrait' } }), /shot_framing_conflict/);
  assert.throws(() => P.assemble({ size: 'insert', scene: 'Wide shot of the entire room.' }), /shot_framing_conflict/);
  assert.doesNotThrow(() => P.assemble({ size: 'cu', scene: 'She examines a full-body portrait. Her feet shuffle.' }));
  assert.doesNotThrow(() => P.assemble({ size: 'cu', camera: { view: { ...view, crop: 'Face fills the frame; no full body' } } }));
  const end = P.assemble(P.frameOptions({ shot: { size: 'cu' }, visual: { camera: { view, movement: 'dolly out', end: 'Full body, head to toe' } } }, 'end'));
  assert.match(end.prompt, /Full body/);
});
