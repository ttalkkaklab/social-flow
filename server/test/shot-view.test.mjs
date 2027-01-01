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
  // A pov names its observer; what they see may be something no id stands for. OTS needs subjectId or target.
  const seen = { subject: 'the empty platform', reason: 'r', crop: 'the whole platform', mode: 'pov', viewerId: 'mina' };
  assert.deepEqual(V.validate(seen), []);
  assert.match(V.validate({ ...seen, mode: 'ots' }).join(), /view\.subjectId or view\.target is required for ots/);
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

test('perspective axis validates cleanly, overrides front gaze for direct, and allows ots/pov with targets', () => {
  const base = { subject: 'Mina at the counter', reason: 'She notices the watch', crop: 'Chest up', mode: 'front' };
  for (const perspective of V.PERSPECTIVES) {
    assert.deepEqual(V.validate({ ...base, perspective }), [], perspective);
  }
  assert.deepEqual(V.validate({ ...base, perspective: 'voyeuristic', perspectiveDetail: 'through half-open blinds' }), []);
  assert.match(V.validate({ ...base, perspective: 'cinematic' }).join(), /unknown view perspective/);
  for (const bad of ['', '   ', 42, null]) {
    assert.match(V.validate({ ...base, perspective: 'reflection', perspectiveDetail: bad }).join(), /invalid view\.perspectiveDetail/);
  }
  assert.match(V.instructions(base), /not automatically the lens/);
  assert.doesNotMatch(V.instructions({ ...base, perspective: 'objective' }), /Perspective:/);
  const directText = V.instructions({ ...base, perspective: 'direct' });
  assert.match(directText, /frontal view of the subject looking directly into the camera lens/);
  assert.match(directText, /Perspective: direct-to-camera address\./);
  assert.match(
    V.instructions({ ...base, mode: 'three-quarter-left', perspective: 'voyeuristic', perspectiveDetail: 'through half-open blinds' }),
    /Perspective: voyeuristic view through half-open blinds\./
  );
  const target = { point: [0.3, -0.1, 0.9], span: 0.25 };
  assert.deepEqual(V.validate({ subject: 'the key on the desk', reason: 'Mina spots it', crop: 'Key and desk edge', mode: 'ots', viewerId: 'mina', subjectType: 'detail', target }), []);
  assert.deepEqual(V.validate({ subject: 'the key on the desk', reason: 'Mina spots it', crop: 'Key and desk edge', mode: 'pov', viewerId: 'mina', subjectType: 'object', target }), []);
  assert.match(V.validate({ ...base, mode: 'ots', viewerId: 'mina' }).join(), /view\.subjectId or view\.target is required for ots/);
  assert.match(V.validate({ ...base, mode: 'ots', viewerId: 'mina', subjectId: 'mina' }).join(), /observer and subject must differ/);
  // Contradictory perspective combinations and dropped perspectiveDetail are rejected.
  assert.match(V.validate({ ...base, mode: 'rear', perspective: 'direct' }).join(), /direct requires front or three-quarter/);
  assert.match(V.validate({ ...base, mode: 'profile-left', perspective: 'direct' }).join(), /direct requires front or three-quarter/);
  assert.match(V.validate({ ...base, perspectiveDetail: 'through half-open blinds' }).join(), /perspectiveDetail requires a non-objective/);
  assert.match(V.validate({ ...base, perspective: 'objective', perspectiveDetail: 'through half-open blinds' }).join(), /perspectiveDetail requires a non-objective/);
});

test('viewpointLock returns take-lock clauses for ots, pov, rear, and non-objective perspectives', () => {
  assert.equal(V.viewpointLock(null), '');
  assert.equal(V.viewpointLock(undefined), '');
  for (const mode of ['front', 'three-quarter-left', 'three-quarter-right', 'profile-left', 'profile-right']) {
    assert.equal(V.viewpointLock({ mode }), '', mode);
    assert.equal(V.viewpointLock({ mode, perspective: 'objective' }), '', mode + ' objective');
  }
  assert.equal(
    V.viewpointLock({ mode: 'ots', viewerId: 'mina' }),
    "Keep mina's soft foreground shoulder anchored at the frame edge throughout the take."
  );
  assert.equal(
    V.viewpointLock({ mode: 'pov', viewerId: 'mina' }),
    "Stay locked to mina's first-person eye line throughout the take."
  );
  assert.equal(
    V.viewpointLock({ mode: 'rear' }),
    'Keep the camera behind the subject throughout the take.'
  );
  for (const perspective of V.PERSPECTIVES.filter(p => p !== 'objective')) {
    const lock = V.viewpointLock({ mode: 'front', perspective, perspectiveDetail: 'rearview mirror' });
    assert.ok(lock.length > 0, perspective);
    assert.match(lock, /rearview mirror/);
  }
  const combined = V.viewpointLock({ mode: 'ots', viewerId: 'mina', perspective: 'voyeuristic', perspectiveDetail: 'through half-open blinds' });
  assert.match(combined, /Keep mina's soft foreground shoulder/);
  assert.match(combined, /Keep the view framed through half-open blinds throughout the take\./);
  // Moving cameras suppress conflicting mode locks while keeping persistent container perspectives.
  assert.equal(V.viewpointLock({ mode: 'rear' }, { moving: true }), '');
  assert.equal(V.viewpointLock({ mode: 'ots', viewerId: 'mina' }, { moving: true }), '');
  assert.equal(V.viewpointLock({ mode: 'front', perspective: 'direct' }, { moving: true }), '');
  assert.match(V.viewpointLock({ mode: 'rear', perspective: 'diegetic', perspectiveDetail: 'CCTV' }, { moving: true }), /diegetic screen or device view/);
});

test('visual.camera.view coexists with shot.composition and yields MCU eye-line wording when composition owns it', () => {
  const view = { subject: 'Mina', reason: 'Read her tension', crop: 'Mina chest up in the hallway', mode: 'three-quarter-left' };
  const tightComp = {
    mode: 'intentional', subject: 'c_mina', subjectKind: 'face',
    position: 'far-left', eyeHeight: 0.48, headroom: 'tight',
    lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
    reason: 'Pin her against the left edge'
  };
  const promptWithComp = P.assemble(P.frameOptions({
    shot: { size: 'mcu', angle: 'eye', composition: tightComp },
    visual: { character: ['mina'], camera: { view } }
  })).prompt;
  assert.match(promptWithComp, /Mina chest up in the hallway/);
  assert.match(promptWithComp, /at the far left edge of the frame/);
  assert.doesNotMatch(promptWithComp, /eyes near the upper third/);

  const defaultMcu = P.assemble(P.frameOptions({
    shot: { size: 'mcu', angle: 'eye' },
    visual: { character: ['mina'], camera: { view } }
  })).prompt;
  assert.match(defaultMcu, /eyes near the upper third/);
});

test('shot.composition survives alongside view on unstaged shots, omits stock upper-third on tight MCU, and yields to stagingPreview', () => {
  const view = { subject: 'Seoyeon at the rainy window', reason: 'Cornered unease', crop: 'Chest up facing left edge', mode: 'three-quarter-left', subjectId: 'seoyeon' };
  const composition = { mode: 'intentional', subject: 'seoyeon', subjectKind: 'face', position: 'left', eyeHeight: 0.2, headroom: 'tight', lookRoom: 'none', movement: 'stationary', leadRoom: 'none', reason: 'Short-sided against the left edge for unease' };
  const unstaged = P.assemble(P.frameOptions({ shot: { size: 'mcu', angle: 'eye', composition }, visual: { characters: ['seoyeon'], camera: { view } } })).prompt;
  assert.match(unstaged, /headroom tight/i);
  assert.match(unstaged, /screen-left/i);
  assert.match(unstaged, /chest up, frame bottom at mid-chest/i);
  assert.doesNotMatch(unstaged, /eyes near the upper third/i);

  const staged = P.assemble(P.frameOptions({ shot: { size: 'mcu', angle: 'eye', composition }, visual: { characters: ['seoyeon'], camera: { view }, stagingPreview: { start: { path: 'preview.png', sha256: 'abc' } } } })).prompt;
  assert.doesNotMatch(staged, /headroom tight/i);
  assert.match(staged, /eyes near the upper third/i);
});
