// Scene-owned camera states, their report-only advice and the staged measurements (skills/storyboard/references/scene-direction.js).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const direction = createRequire(import.meta.url)('../../skills/storyboard/references/scene-direction.js');
const beats = ['arrive', 'speak', 'decide', 'leave'].map(key => ({key}));
const card = (id, pictureBeat, extra = {}) => ({id, scene:1, pictureBeat, ...extra});
const cards = () => [card('s0001','arrive'), card('s0002','speak'), card('s0003','decide'), card('s0004','leave')];
const micro = {pictureBeat:'decide', technique:'camera.dolly-in', cue:'She looks up.', target:'Mina', amplitude:'micro', scale:1.06};
const full = {pictureBeat:'leave', technique:'camera.dolly-out', cue:'She turns.', target:'Mina', path:'Back along the aisle.', end:'Mina small in the doorway.'};
const scene = directionDefaults => ({no:1, pictureBeats:beats, directionDefaults});

test('a beat is a full move, a micro move, a reasoned hold, locked or unset', () => {
  const owner = scene({cameraMoves:[micro, full], cameraHolds:[{pictureBeat:'speak', reason:'Her line carries the beat.'}], cameraRest:'unset'});
  assert.deepEqual(cards().map(shot => direction.cameraState(owner, shot)), ['unset', 'hold', 'micro', 'move']);
  const rows = direction.resolve(owner, cards()).shots.map(row => row.camera);
  assert.equal(rows[0], undefined, 'an unset beat carries no camera row, so no camera sentence is written');
  assert.deepEqual({value:rows[1].value, reason:rows[1].reason}, {value:'static', reason:'Her line carries the beat.'});
  assert.equal(rows[2].route.scale, 1.06);
  assert.equal(direction.cameraSetup(cards()[2], rows[2]).scale, 1.06);
  // A scene that names none of the newer fields locks every unlisted beat with the row it always had.
  const before = scene({cameraMoves:[]});
  assert.deepEqual(direction.resolve(before, cards()).shots[0].camera, {id:'camera.static', value:'static', source:'scene', planned:true});
  assert.equal(direction.cameraState(before, cards()[0]), 'locked');
  assert.equal(direction.cameraState({no:1}, cards()[0]), undefined, 'a scene without cameraMoves does not own the camera');
  assert.equal(direction.withCameraDefaults(cards(), [owner])[0].visual?.camera, undefined);
});

test('a micro move draws no anchors and a hold names a real beat', () => {
  const owner = scene({cameraMoves:[micro]});
  assert.deepEqual(direction.cameraPlanProblems(owner, cards()), []);
  const drawn = cards();
  drawn[2].visual = {guideFrames:[{cameraAnchor:'start', triggers:['opening'], picture:'p'}, {cameraAnchor:'end', triggers:['result'], picture:'q'}]};
  assert.match(direction.cameraPlanProblems(owner, drawn).join('\n'), /scene_camera_anchors: s0003 is a micro move/);
  drawn[2].visual.guideFrames.forEach(frame => { frame.derived = true; });
  assert.deepEqual(direction.cameraPlanProblems(owner, drawn), [], 'anchors the planner derives are not drawn ones');
  assert.match(direction.cameraPlanProblems(scene({cameraMoves:[{...micro, technique:'camera.pan-left'}]}), cards()).join('\n'), /scene_camera_move: a micro move/);
  assert.match(direction.cameraPlanProblems(scene({cameraMoves:[], cameraHolds:[{pictureBeat:'nowhere', reason:'r'}]}), cards()).join('\n'), /scene_camera_beat: unknown picture beat nowhere/);
  assert.match(direction.cameraPlanProblems(scene({cameraMoves:[micro], cameraHolds:[{pictureBeat:'decide', reason:'r'}]}), cards()).join('\n'), /scene_camera_conflict/);
  // A full move keeps today's rule.
  assert.match(direction.cameraPlanProblems(scene({cameraMoves:[full]}), cards()).join('\n'), /scene_camera_anchors: s0004 needs one start/);
});

test('one generated framing can name its role and viewpoint without introducing a cut', () => {
  for (const words of [
    'No captions, music or cuts.',
    'No dialogue, music, subtitles or cuts.',
    'No music, subtitles, cuts or extra dialogue.',
    'No other people, voices, music, text, cuts or camera movements.',
    'Close-up of the subject, from ground level, the lens just above the floor, insert shot.',
    'Close-up, the face and the top of the shoulders, crown lightly cropped, at eye level, reaction shot.',
    'Full shot, head to toe, both feet in frame with a small margin below, at eye level, two-shot.',
    'Full shot, head to toe, at eye level, two-shot.\nOpening attention: The bug entering. Opening crop: Full-body vertical 9:16 two-shot showing the oak floorboards.',
    'A two-shot at the table. The medium two-shot holds.',
    'Wide establishing shot, full body with room above and below, the surroundings readable, at eye level, three-shot.\nOpening crop: Wide shot of the alley.',
    'Close-up of the subject, at eye level, single subject.\nOpening attention: Mara looking across. Opening crop: Close-up of Mara raising her chin beside the table.',
    'Opening crop: Extreme close-up from low angle of Bo bowing his head without glancing at his wristwatch.',
    'Continuity change: Keep eye-level framing with full headroom, consistent with scene 4.',
    'Opening crop: Full shot from head to toe with room on both sides. Opening viewpoint: frontal view of the subject; gaze follows the action, not automatically the lens.',
  ]) {
    assert.equal(direction.cutsWithinMove(words,true),false,words);
    for (const edit of ['Cut to her partner.', 'Then a wide shot of the stage.', 'Insert shot of the key.'])
      assert.equal(direction.cutsWithinMove(words+' '+edit,true),true,edit);
  }
  for (const words of ['Close-up, then insert shot.', 'Close-up, then two-shot.', 'Close-up of her hands. Reaction shot of the audience.',
    'Full shot of the room. Then a two-shot of Mimi and Toby.', 'Full shot of the room. Then a full-body two-shot.', 'Close-up of Mimi. Two-shot of both.',
    'Mimi leaps in the next cut.',
    'Continuity change: Switch to reverse angle.',
    'Opening crop: Full shot from head to toe. Cut to a frontal view of the subject.'])
    assert.equal(direction.cutsWithinMove(words,true),true,words);
});

test('a shot light replaces the scene lighting for that shot only', () => {
  const shots = cards();
  shots[1].shot = {light:'One candle.', space:{light:'Old key.'}};
  shots[2].shot = {space:{light:'Old key.'}};
  const rows = direction.resolve(scene({lighting:'Noon sun.'}), shots).shots;
  assert.deepEqual(rows.map(row => [row.lighting.value, row.shotLight?.value]),
    [['Noon sun.', undefined], ['One candle.', undefined], ['Noon sun.', 'Old key.'], ['Noon sun.', undefined]]);
});

test('a long hold run is reported across scenes until a move or a deliberate repeated frame ends it', () => {
  const hold = reason => ({technique:'camera.static', reason}), shot = (n, scene, cameraWork) => ({id:'s' + n, scene, duration:4, shot:{cameraWork}});
  const board = SCENES => ({STORY:{shotVideoVersion:2}, STRUCTURE:{scenes:[{no:1, turn:'Trust breaks.'}, {no:2}]}, SCENES});
  const runs = cards => direction.cameraAdvice(board(cards)).filter(row => row.code === 'camera_hold_run').map(row => row.shots);
  const five = [1,2,3,4,5].map(n => shot(n, n < 4 ? 1 : 2, hold('Reason ' + n)));
  assert.deepEqual(runs(five), [['s1','s2','s3','s4','s5']]);
  assert.deepEqual(runs(five.slice(0,4)), []);
  assert.deepEqual(runs(five.slice(0,4).map(card => ({...card, duration:8}))), [['s1','s2','s3','s4']]);
  assert.deepEqual(runs(five.with(2, shot(3, 1, {technique:'camera.dolly-in', cue:'He looks up.', target:'Mina', amplitude:'micro', scale:1.06}))), []);
  assert.deepEqual(runs(five.with(2, shot(3, 1, hold('The returning composition answers the opening.')))), []);
  assert.deepEqual(runs(five.with(2, {...five[2], shot:{...five[2].shot, render:{mode:'motion_html'}}})), [], 'a graphic card is not a held camera');
});

test('a micro move is compared with what its staged camera really does', () => {
  const shape = (cameraWork, measured) => direction.cameraAdvice({STORY:{shotVideoVersion:2}, STRUCTURE:{scenes:[{no:1}]},
    SCENES:[{id:'s1', scene:1, shot:{cameraWork}, visual:{stagingPreview:{camera:measured}}}]}).filter(row => row.code === 'camera_route_shape').length;
  const push = {technique:'camera.dolly-in', cue:'She looks up.', target:'Mina', amplitude:'micro', scale:1.06};
  assert.equal(shape(push, {travelM:0.2, rotationDeg:0, sizePercent:107}), 0);
  assert.equal(shape(push, {travelM:0.3, rotationDeg:0, sizePercent:150}), 1);
  assert.equal(shape(push, {travelM:5.8, rotationDeg:0, sizePercent:106}), 1, 'a walking target can hide how far the camera went');
  const breath = {...push, technique:'camera.handheld', scale:undefined};
  assert.equal(shape(breath, {travelM:0.05, rotationDeg:1, sizePercent:100}), 0);
  assert.equal(shape(breath, {travelM:2.5, rotationDeg:1, sizePercent:100}), 1);
});

test('a dolly that turns too far reports its sideways and vertical parts apart', () => {
  const report = target => {
    const shot = {...card('s0004','leave'), shot:{location:{staging:{camera:[
      {at:0,position:[0,-2,2],target:[0,0,1],lensMm:35}, {at:1,position:[0,-4,1.5],target,lensMm:35}]}}}};
    return direction.cameraAdvice({STRUCTURE:{scenes:[scene({cameraMoves:[full]})]}, SCENES:[...cards().slice(0,3), shot]})
      .find(row => row.code === 'camera_route_shape')?.what;
  };
  assert.match(report([0,0,1.5]), /0° sideways, tilt -27° to 0°/);
  assert.match(report([4,0,1.5]), /45° sideways/);
});

test('new camera angles and signed roll compose cleanly across validators, orientation math and video maintenance', async () => {
  const load = createRequire(import.meta.url);
  const assemble = load('../../skills/storyboard/references/assemble-bg-prompt.js');
  const shotView = load('../../skills/storyboard/references/shot-view.js');
  const { cameraDrift, compileVideoPrompt } = await import('../dist/video-prompt.js');
  const { inferShotFramingAndViewpoint } = await import('../dist/character-proportion.js');

  // Existing ANGLE_WORDS stay frozen for historical recovery.
  assert.equal(direction.ANGLE_WORDS.eye, 'at eye level');
  assert.equal(direction.ANGLE_WORDS.high, 'seen from above');
  assert.equal(direction.ANGLE_WORDS.overhead, 'from straight overhead');

  // Every new preset + signed roll passes continuous-shot, Seedance negative, framing and camera-drift checks.
  const newAngles = ['shoulder', 'hip', 'knee', 'bird', 'worm'];
  for (const angle of newAngles) {
    for (const rollDeg of [undefined, 15, -18]) {
      const phrase = direction.anglePhrase(angle, rollDeg);
      const line = `Medium shot, waist up, ${phrase}.`;
      assert.equal(direction.cutsWithinMove(line, true), false, line);
      assert.deepEqual(assemble.negDirectiveHits(line, 'seedance'), [], line);
      assert.equal(cameraDrift(line, 'static'), null, line);
      assert.deepEqual(shotView.framingConflicts('ms', { crop: 'waist up' }, line, false), [], line);
      for (const mode of shotView.MODES) {
        const view = { subject: 'Mina pauses', reason: 'Read posture', crop: 'waist up', mode,
          ...(mode === 'ots' || mode === 'pov' ? { viewerId: 'jun' } : {}), ...(mode === 'ots' ? { subjectId: 'mina' } : {}) };
        const combined = `${line} ${shotView.instructions(view)}`;
        assert.equal(direction.cutsWithinMove(combined, true), false, `${angle}/${mode}/${rollDeg}`);
      }
    }
  }

  // Quaternion/target orientation measurement matches CW/CCW roll sign and guards overhead singularity.
  const cw = direction.measureCameraOrientation({ position: [0, -3, 1.5], target: [0, 0, 1.5], rollDeg: 15 });
  const ccw = direction.measureCameraOrientation({ position: [0, -3, 1.5], target: [0, 0, 1.5], rollDeg: -15 });
  const top = direction.measureCameraOrientation({ position: [0, 0, 5], target: [0, 0, 0], rollDeg: 15 });
  assert.ok(Math.abs(cw.rollDeg - 15) < 0.01 && Math.abs(cw.pitchDeg) < 0.01);
  assert.ok(Math.abs(ccw.rollDeg + 15) < 0.01);
  assert.equal(top.rollDeg, undefined);
  assert.ok(top.pitchDeg < -89);

  // Per-component maintenance preserves held roll during a vertical tilt without falsely locking pitch.
  const tiltRolled = { id: 's1', shot: { size: 'mcu', angle: 'low', render: { mode: 'generated_video' } },
    visual: { camera: { movement: 'tilt up', speed: 'slow', rollDeg: 15 }, frames: { mode: 'first' } } };
  const orient = direction.resolveCameraOrientation(tiltRolled);
  assert.equal(orient.motion.pitch, 'changes');
  assert.equal(orient.motion.roll, 'held');
  const maintain = direction.orientationWords(orient, { mode: 'maintain' });
  assert.match(maintain, /horizon tilted 15 degrees clockwise, right side lower/);
  assert.doesNotMatch(maintain, /low-angle upward/);
  assert.equal(cameraDrift('The camera slowly tilts upward. ' + maintain, 'tilt up'), null);

  // I2V compileVideoPrompt emits orientation maintenance and binds angle & rollDeg independently (P1-7).
  const staticLowDutch = { id: 's2', shot: { size: 'mcu', angle: 'low', render: { mode: 'generated_video' } },
    visual: { camera: { movement: 'static', rollDeg: -12 }, frames: { mode: 'first' } } };
  const compiled = compileVideoPrompt(staticLowDutch, { action: 'Mina steps forward.', sound: 'footsteps' });
  assert.match(compiled.prompt, /Keep the low-angle upward perspective throughout the shot\./);
  assert.match(compiled.prompt, /Keep the horizon tilted 12 degrees counterclockwise, right side higher, throughout the shot\./);
  assert.equal(compiled.directionBindings.find(b => b.attribute === 'angle')?.via, 'prompt');
  assert.equal(compiled.directionBindings.find(b => b.attribute === 'rollDeg')?.via, 'prompt');
  assert.equal(compiled.directionBindings.find(b => b.attribute === 'rollDeg')?.value, -12);

  // Handheld does not guarantee roll, so rollDeg stays via:'image' while held hip height stays via:'prompt'.
  const hipHandheld = { id: 's3', shot: { size: 'ms', angle: 'hip', render: { mode: 'generated_video' } },
    visual: { camera: { movement: 'handheld', rollDeg: 12 }, frames: { mode: 'first' } } };
  const compiledHip = compileVideoPrompt(hipHandheld, { action: 'Mina walks.', sound: 'steps' });
  assert.equal(compiledHip.directionBindings.find(b => b.attribute === 'angle')?.via, 'prompt');
  assert.equal(compiledHip.directionBindings.find(b => b.attribute === 'rollDeg')?.via, 'image');

  // Eye + static + roll keeps angle via:'image' and puts rollDeg in via:'prompt'.
  const eyeRolled = { id: 's4', shot: { size: 'ms', angle: 'eye', render: { mode: 'generated_video' } },
    visual: { camera: { movement: 'static', rollDeg: 12 }, frames: { mode: 'first' } } };
  const compiledEye = compileVideoPrompt(eyeRolled, { action: 'Mina freezes.', sound: 'hum' });
  assert.equal(compiledEye.directionBindings.find(b => b.attribute === 'angle')?.via, 'image');
  assert.equal(compiledEye.directionBindings.find(b => b.attribute === 'rollDeg')?.via, 'prompt');

  // Seedance clipAssemble includes non-eye angle and signed roll without duplicating a matching angle technique.
  const clip = assemble.clipAssemble({ angle: 'worm', camera: { movement: 'static', framing: 'Mina stands over the doorway', end: 'Mina holds', rollDeg: 10 },
    motion: 'Wind lifts her coat', locks: 'Appearance stays consistent', audio: 'wind, no music', engine: 'seedance' });
  assert.match(clip.prompt, /near the floor looking steeply upward, with the horizon tilted 10 degrees clockwise, right side lower/i);
  assert.deepEqual(clip.negHits, []);
  const clipDedup = assemble.clipAssemble({ angle: 'high', techniques: [{ id: 'camera.high', reason: 'High' }],
    camera: { movement: 'static', framing: 'Room', end: 'Room', rollDeg: 10 }, motion: 'Hold', locks: 'Stays identical', audio: 'hum, no music', engine: 'seedance' });
  assert.doesNotMatch(clipDedup.prompt, /seen from above/i);
  assert.match(clipDedup.prompt, /horizon tilted 10 degrees clockwise/i);

  // P1-8: varying rollDeg across consecutive shots prevents cycle_camera_flatline, and promptBasis hashes rollDeg conditionally.
  const contract = load('../../skills/storyboard/references/structure-contract.js');
  const flatShots = [0, 20, -20].map((r, i) => ({
    id: `s000${i + 1}`, scene: i + 1, duration: 4,
    shot: { feel: `Feel ${i}`, info: `Info ${i}`, size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold' } },
    visual: { camera: r ? { rollDeg: r } : {} },
  }));
  const advice = direction.cameraAdvice({ STORY: { shotVideoVersion: 2 }, STRUCTURE: { scenes: [1, 2, 3].map(no => ({ no })) }, SCENES: flatShots });
  assert.equal(advice.some(a => a.code === 'cycle_camera_flatline'), false);
  const basis0 = contract.promptBasis({ shot: { size: 'ms', angle: 'low' }, visual: { frames: { mode: 'reference' }, camera: { movement: 'static' } } }, () => false);
  const basis15 = contract.promptBasis({ shot: { size: 'ms', angle: 'low' }, visual: { frames: { mode: 'reference' }, camera: { movement: 'static', rollDeg: 15 } } }, () => false);
  assert.equal('rollDeg' in basis0, false);
  assert.equal(basis15.rollDeg, 15);

  // Proportion viewpoint preserves horizontal profile on ordinary high/low and switches only for extreme vertical angles.
  assert.equal(inferShotFramingAndViewpoint({ shot: { size: 'ms', angle: 'high' }, visual: { camera: { view: { mode: 'profile-left' } } } }).viewpoint, 'profile_left');
  assert.equal(inferShotFramingAndViewpoint({ shot: { size: 'ms', angle: 'bird' }, visual: { camera: { view: { mode: 'profile-left' } } } }).viewpoint, 'top_down');
  assert.equal(inferShotFramingAndViewpoint({ shot: { size: 'ms', angle: 'worm' }, visual: { camera: { view: { mode: 'front' } } } }).viewpoint, 'worms_eye');
});

test('structured lighting carryToNext, view+framing coexistence, and preset defaultLighting stripping', () => {
  const req = createRequire(import.meta.url);
  const pm = req('../../skills/storyboard/references/production-mode.js');
  const assemble = req('../../skills/storyboard/references/assemble-bg-prompt.js');
  const scene = {
    no: 1,
    directionDefaults: {
      lightingSpec: {
        ambientBase: 'Cool rainy night cafe interior.',
        motivatedSources: [{ id: 'neon', kind: 'neon', positionInSet: 'street window behind booth', colorTemp: 'amber-cyan' }],
        arc: 'deepening_contrast',
      },
    },
  };
  const s1 = {
    id: 's0001',
    shot: {
      size: 'cu', angle: 'eye',
      framing: {
        balance: 'short_sided',
        subjectPlacement: { subjectId: 'seoyeon', horizontal: 'far-right' },
        leadRoom: { state: 'short-sided', frontSpacePct: 10, backSpacePct: 58 },
        headroom: 'oppressive',
      },
      lighting: {
        mode: 'angle_and_exposure', keyDirection: 'rear-right-rim', contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only', eyeLight: { mode: 'pinpoint_catchlight' },
        backgroundFalloff: 'dark_suppressed', carryToNext: true,
      },
    },
    visual: { camera: { view: { subject: 'Seoyeon holding back tears', reason: 'Read silent tension', crop: 'Face and shoulders', mode: 'three-quarter-right', subjectId: 'seoyeon' } } },
  };
  const s2 = { id: 's0002', shot: { size: 'ecu', angle: 'eye' } };
  const resolved = direction.resolve(scene, [s1, s2]);
  assert.equal(resolved.defaults.lighting.value, 'Cool rainy night cafe interior.');
  assert.equal(resolved.shots[0].lighting.source, 'shot');
  assert.match(resolved.shots[0].lighting.value, /front of the face falls into deep shadow/);
  assert.equal(resolved.shots[1].lighting.source, 'carry');
  assert.equal(resolved.shots[1].lighting.value, resolved.shots[0].lighting.value);

  // frameOptions keeps framing/composition even when visual.camera.view is present, and strips conflicting MCU upper-third wording.
  const opts = assemble.frameOptions({ ...s1, shot: { ...s1.shot, size: 'mcu' } });
  const built = assemble.assemble({ ...opts, style: { preset: 'toon-3d', lighting: 'Soft studio fill' }, scene: 'Seoyeon sits by the window.' });
  assert.match(built.prompt, /Asymmetric short-sided framing/);
  assert.match(built.prompt, /Oppressive compressed headroom/);
  assert.doesNotMatch(built.prompt, /eyes near the upper third/i);
  assert.doesNotMatch(built.prompt, /warm rim light/i);
  assert.doesNotMatch(built.prompt, /Soft studio fill/i);
  assert.match(pm.stylePrompt('claymation', { omitDefaultLighting: true }), /Stop-motion claymation/);
  assert.doesNotMatch(pm.stylePrompt('claymation', { omitDefaultLighting: true }), /warm tactile studio light/i);
});

test('cameraAdvice handles shotCallView-projected static v2 shots whose action text was stripped', () => {
  const shotVideo = createRequire(import.meta.url)('../../skills/storyboard/references/shot-video.js');
  const makeStaticShot = (id, scene, beatKey, actionText) => ({
    id, scene, duration: 11, referenceImage: `images/${id}.png`,
    moments: [{ id: `m-${beatKey}`, beatKey, visible: `${id} opens beside the counter.`, pictureNeed: 'opening', cameraSize: 'ms' }],
    narration: [],
    performance: [{ kind: 'action', key: beatKey, character: 'hero', text: actionText, videoDirection: actionText, durationSeconds: 5 }],
    shot: {
      feel: 'Quiet tension', info: 'Coins change hands', size: 'ms', angle: 'eye',
      cameraWork: { technique: 'camera.static', reason: 'Hold the exchange in one frame.' },
      videoDesign: { before: `${id} opens.`, action: actionText, after: `${id} settles.` },
    },
    visual: { character: ['hero'], camera: { angle: 'eye' } },
  });
  const board = {
    STORY: { language: 'en', shotVideoVersion: 2 },
    STRUCTURE: {
      sequences: [{ id: 'q1', scenes: [1, 2, 3] }],
      scenes: [
        { no: 1, turn: 'Payment completes', pictureBeats: [{ key: 'a1' }] },
        { no: 2, turn: 'Silence settles', pictureBeats: [{ key: 'a2' }] },
        { no: 3, turn: 'Door opens', pictureBeats: [{ key: 'a3' }] },
      ],
    },
    SCENES: [
      makeStaticShot('s0001', 1, 'a1', 'Hero lays two coins on the oak counter.'),
      makeStaticShot('s0002', 2, 'a2', 'Hero turns toward the door.'),
      makeStaticShot('s0003', 3, 'a3', 'Hero waits by the counter.'),
    ],
  };

  // Projected shotCallView removes action text via callCard; cameraAdvice must not crash on held shots.
  const projected = shotVideo.shotCallView(board, 1, 's0001');
  assert.equal(projected.SCENES[0].performance[0].text, undefined);
  assert.doesNotThrow(() => direction.cameraAdvice(projected));

  // Intact stored board still reports cross-scene camera_hold_run with planned seconds.
  const fullAdvice = direction.cameraAdvice(board);
  const holdRun = fullAdvice.find(row => row.code === 'camera_hold_run');
  assert.ok(holdRun, 'expected camera_hold_run on three consecutive 11 s static scenes');
  assert.equal(holdRun.sceneNo, 3);
  assert.match(holdRun.what, /33 planned seconds/);
});
