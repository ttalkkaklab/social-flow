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
