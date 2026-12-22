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

test('camera advice reports and never refuses', () => {
  const codes = board => direction.cameraAdvice(board).map(row => row.code);
  const board = (owner, shots = cards()) => ({STRUCTURE:{scenes:[owner]}, SCENES:shots});
  assert.deepEqual(codes(board(scene({cameraMoves:[]}))), ['camera_hold_unreasoned']);
  assert.deepEqual(direction.cameraAdvice(board(scene({cameraMoves:[]})))[0].shots, ['s0001','s0002','s0003','s0004']);
  // A board below version 2 refuses the fields the advice names, so the advice says how to reach them.
  const raise = story => /sceneCameraVersion 2/.test(direction.cameraAdvice({...board(scene({cameraMoves:[]})), STORY:story})[0].what);
  assert.deepEqual([raise({sceneCameraVersion:1}), raise(undefined), raise({sceneCameraVersion:2})], [true, true, false]);
  assert.deepEqual(codes(board(scene({cameraMoves:[], cameraRest:'unset'}))), ['camera_move_unset']);
  assert.deepEqual(codes(board(scene({cameraMoves:[], cameraHolds:beats.map(beat => ({pictureBeat:beat.key, reason:'Held on purpose.'}))}))), []);
  // Travel words in the policy while beats hold; a verb the listed move accounts for and a cut are left alone.
  const policy = cameraPolicy => codes(board(scene({cameraMoves:[micro], cameraHolds:['arrive','speak','leave'].map(key => ({pictureBeat:key, reason:'Held.'})), cameraPolicy})));
  assert.deepEqual(policy('The camera descends the stairs and opens wide.'), ['camera_policy_motion_words']);
  assert.deepEqual(policy('The camera pushes toward Mina once, then cut to the door.'), []);
  // A dolly that turns more than 15 degrees, and a target outside the frame at the landing.
  const turned = cards();
  turned[3].shot = {location:{staging:{camera:[{position:[0,-3,1.5], target:[0,0,1.5], lensMm:50}, {position:[2,-3,1.5], target:[0.5,0,1.5], lensMm:50}]}}};
  turned[3].visual = {stagingPreview:{contact:{samples:[{subjects:{mina:{inFrame:true}}}, {subjects:{mina:{inFrame:false}}}]}}};
  const shape = direction.cameraAdvice(board(scene({cameraMoves:[full], cameraHolds:['arrive','speak','decide'].map(key => ({pictureBeat:key, reason:'Held.'}))}), turned));
  assert.deepEqual(shape.map(row => row.code), ['camera_route_shape']);
  assert.match(shape[0].what, /turns 26\.6° on a camera\.dolly-out .*its target \(mina\) is outside the frame/);
  // The same technique closing two scenes, and a silent thought locked with no reason.
  const closing = no => ({...scene({cameraMoves:[{...full, pictureBeat:'leave'}], cameraHolds:['arrive','speak','decide'].map(key => ({pictureBeat:key, reason:'Held.'}))}), no});
  const two = {STRUCTURE:{scenes:[closing(1), closing(2)]}, SCENES:[...cards(), ...cards().map(shot => ({...shot, id:shot.id.replace('s0','s1'), scene:2}))]};
  assert.deepEqual(codes(two), ['camera_move_repeat']);
  const thought = cards();
  thought[2].narration = [{delivery:'voiceover', tts:'Why would he give it away?'}];
  thought[1].narration = [{delivery:'on_screen', tts:'Take it.'}];
  const turn = direction.cameraAdvice(board({...scene({cameraMoves:[]}), turn:'She understands the gift.'}, thought)).find(row => row.code === 'camera_turn_held');
  assert.deepEqual(turn.shots, ['s0003']);
  // Three consecutive single-shot scenes locked at eye level in fs/mfs/ms across distinct feel/info report cycle_camera_flatline; stepping closer clears it.
  const crossFlat = {
    STORY:{shotVideoVersion:2},
    STRUCTURE:{scenes:[{no:1},{no:2},{no:3}]},
    SCENES:[
      {id:'s0001',scene:1,shot:{size:'fs',angle:'eye',feel:'기대',info:'도착한다',cameraWork:{technique:'camera.static',reason:'Hold.'}}},
      {id:'s0002',scene:2,shot:{size:'mfs',angle:'eye',feel:'탐색',info:'다가간다',cameraWork:{technique:'camera.static',reason:'Hold.'}}},
      {id:'s0003',scene:3,shot:{size:'ms',angle:'eye',feel:'서운함',info:'멈춰 선다',cameraWork:{technique:'camera.static',reason:'Hold.'}}},
    ],
  };
  assert.deepEqual(codes(crossFlat), ['cycle_camera_flatline']);
  const extended = structuredClone(crossFlat);
  extended.STRUCTURE.scenes.unshift({no:4});
  extended.SCENES.unshift({id:'s0004',scene:4,shot:{...extended.SCENES[0].shot,size:'ws'}});
  assert.deepEqual(codes(extended), ['cycle_camera_flatline']);
  crossFlat.SCENES[2].shot.size = 'cu';
  assert.deepEqual(codes(crossFlat), []);
});

test('staged camera keys give the size change, travel and turn the review shows', () => {
  const keys = [{position:[0,-2.4,1.5], target:[0,0,1.5], lensMm:50}, {position:[0,-2.4/1.06,1.5], target:[0,0,1.5], lensMm:50}];
  assert.deepEqual(direction.measureCameraKeys(keys), {sizePercent:106, travelM:0.14, rotationDeg:0});
  assert.equal(direction.measureCameraKeys([{fromShot:true}]), undefined);
  const staged = card('s0003', 'decide', {shot:{location:{staging:{camera:keys}}}});
  const note = direction.cameraStateNote(scene({cameraMoves:[micro]}), staged);
  assert.deepEqual(note, {state:'micro', label:'Micro move', detail:['scale 1.06', '106% · 0.14 m · 0°'], measured:{sizePercent:106, travelM:0.14, rotationDeg:0}});
  assert.equal(direction.cameraStateNote(scene({cameraMoves:[], cameraHolds:[{pictureBeat:'speak', reason:'Her line.'}]}), cards()[1]).detail[0], 'Her line.');
  assert.equal(direction.cameraStateNote(scene({cameraMoves:[]}), cards()[0], 'ko').state, 'locked');
});

test('one generated framing can name its role and viewpoint without introducing a cut', () => {
  for (const words of [
    'No captions, music or cuts.',
    'No dialogue, music, subtitles or cuts.',
    'No music, subtitles, cuts or extra dialogue.',
    'No other people, voices, music, text, cuts or camera movements.',
    'Close-up of the subject, from ground level, the lens just above the floor, insert shot.',
    'Close-up, the face and the top of the shoulders, crown lightly cropped, at eye level, reaction shot.',
    'Opening crop: Full shot from head to toe with room on both sides. Opening viewpoint: frontal view of the subject; gaze follows the action, not automatically the lens.',
  ]) {
    assert.equal(direction.cutsWithinMove(words,true),false,words);
    for (const edit of ['Cut to her partner.', 'Then a wide shot of the stage.', 'Insert shot of the key.'])
      assert.equal(direction.cutsWithinMove(words+' '+edit,true),true,edit);
  }
  for (const words of ['Close-up, then insert shot.', 'Close-up of her hands. Reaction shot of the audience.',
    'Opening crop: Full shot from head to toe. Cut to a frontal view of the subject.'])
    assert.equal(direction.cutsWithinMove(words,true),true,words);
});
