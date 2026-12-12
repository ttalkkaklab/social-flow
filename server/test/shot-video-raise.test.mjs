import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { raiseToShotVideo } = require('../../skills/storyboard/references/shot-video-raise.js');

const line = tts => ({id:'l', speaker:'king', delivery:'on_screen', tts});
function sceneBoard() {
  return {STORY:{sceneCameraVersion:2, language:'en'},
    STRUCTURE:{scenes:[{no:1, place:'Hall', frames:{start:'open.png'}, parts:[{from:'s3', frames:{start:'part.png'}, videoDirection:{h3Pacing:{seconds:6}, sound:'Wind.', emotion:'Doubt.'}}],
      directionDefaults:{axis:'King right.', cameraPolicy:'Push in once.', cameraRest:'locked',
        cameraMoves:[{pictureBeat:'rise', technique:'camera.dolly-in', cue:'The king rises.', target:'the king', path:'Straight in.', end:'Chest-up on the king.'}],
        cameraHolds:[{pictureBeat:'listen', reason:'The guest waits for the answer.'}]},
      videoDirection:{emotion:'Welcome.', sound:'Fountain.', stagedAction:false, h3Pacing:{seconds:8},
        openingPositions:[{character:'king', position:'In the chair.'}], referenceContinuity:{opening:'o', bridge:'b', closing:'c', groups:[{throughCard:2, action:'a'}]}}}]},
    SCENES:[{id:'s1', scene:1, pictureBeat:'rise', narration:[line('Welcome to the hall, my friend.')], shot:{}},
      {id:'s2', scene:1, pictureBeat:'listen', shot:{videoDesign:{action:'The guest listens.'}}, visual:{frames:{mode:'first', start:'listen.png'}}},
      {id:'s3', scene:1, pictureBeat:'leave', shot:{}},
      {id:'o1', type:'outro'}]};
}

test('a raise gives each shot what its call stated and leaves an unnamed beat undecided', () => {
  const {board, report} = raiseToShotVideo(sceneBoard());
  assert.deepEqual(board.STORY, {language:'en', shotVideoVersion:1});
  const [scene] = board.STRUCTURE.scenes, [first, second, third, outro] = board.SCENES;
  assert.equal(scene.parts, undefined);
  assert.deepEqual(scene.frames, {});
  assert.deepEqual(scene.directionDefaults, {axis:'King right.', cameraPolicy:'Push in once.'});
  assert.deepEqual(scene.videoDirection, {sound:'Fountain.', stagedAction:false, emotion:'Welcome. Doubt.', openingPositions:[]});
  assert.deepEqual(first.shot.cameraWork, {technique:'camera.dolly-in', cue:'The king rises.', target:'the king', path:'Straight in.', end:'Chest-up on the king.'});
  assert.deepEqual(second.shot.cameraWork, {technique:'camera.static', reason:'The guest waits for the answer.'});
  assert.equal(third.shot.cameraWork, undefined);
  // The call's continuity becomes the states of its shots: the opening on the first, each beat's action on the
  // shots it covers, the closing on the last. A shot that stated its action keeps it.
  assert.deepEqual([first.shot.videoDesign, second.shot.videoDesign, third.shot.videoDesign],
    [{action:'a', before:'o'}, {action:'The guest listens.', after:'c'}, undefined]);
  // The call's opening picture and positions go to its first shot, the positions where shot_prompt keeps a
  // shot's own; a sound only one call had goes to its shots.
  assert.equal(first.referenceImage, 'open.png');
  assert.deepEqual([first.visual.video.openingPositions, first.videoDirection], [[{character:'king', position:'In the chair.'}], undefined]);
  assert.equal(third.referenceImage, 'part.png');
  // A picture the board read for a shot from another field becomes its start image, the one a shot-video board reads.
  assert.equal(second.referenceImage, 'listen.png');
  assert.deepEqual(third.videoDirection, {sound:'Wind.'});
  // Eight seconds that two shots shared are not divided between them: each call follows what its shot holds.
  // A call of one shot keeps its length, which the author chose for that shot.
  assert.deepEqual([first.duration, second.duration, third.duration], [undefined, undefined, 6]);
  assert.deepEqual(outro, {id:'o1', type:'outro'});
  // The second shot keeps its own action, so the report quotes the call's sentence it did not carry. The totals are
  // the calls' fourteen seconds, and after the raise the first shot's line with the third shot's six seconds.
  const [{secondsAfter, ...moved}] = report;
  assert.deepEqual(moved, {no:1, shots:3, calls:2, moves:1, holds:1, undecided:['s3'], unlengthed:['s1', 's2'], statesPlaced:3,
    statesNotCarried:[{shot:'s2', state:'action', text:'a'}], soundsNotCarried:[], unstated:['s1', 's2', 's3'], secondsBefore:14});
  // A later part of two shots: its sound listed what was heard across both, so neither shot takes it and the report quotes it.
  const shared = sceneBoard();
  shared.STRUCTURE.scenes[0].parts[0].from = 's2';
  shared.STRUCTURE.scenes[0].videoDirection.referenceContinuity.groups = [{throughCard:1, action:'a'}];
  const wide = raiseToShotVideo(shared);
  assert.deepEqual([wide.board.SCENES[1].videoDirection, wide.board.SCENES[2].videoDirection, wide.report[0].soundsNotCarried],
    [undefined, undefined, [{shots:['s2', 's3'], text:'Wind.'}]]);
  assert.ok(secondsAfter > 6 && secondsAfter < 12, String(secondsAfter));
  assert.throws(() => raiseToShotVideo(board), /shot_video_version/);
});

test('a raise refuses each call value no shot can take', () => {
  const refused = (change, pattern) => { const board = sceneBoard(); change(board.STRUCTURE.scenes[0], board.SCENES); assert.throws(() => raiseToShotVideo(board), pattern); };
  // On the scene's own call: a prompt, older scene words, pacing notes, one take over two shots, a pose picture for the end.
  refused(scene => { scene.videoDirection.prompt = 'One prompt for the whole scene.'; }, /shot_video_raise_unsupported: scene 1 carries videoDirection\.prompt/);
  refused(scene => { scene.videoDirection.action = 'He rises.'; scene.videoDirection.camera = 'Hold wide.'; }, /carries videoDirection\.action, videoDirection\.camera/);
  refused(scene => { scene.videoDirection.h3Pacing.brief = 'A tense welcome.'; }, /carries videoDirection\.h3Pacing\.brief/);
  refused(scene => { scene.videoDirection.oneTake = true; }, /carries videoDirection\.oneTake over 2 shots/);
  refused(scene => { scene.videoDirection.referenceContinuity.closingReference = 'pose'; }, /carries videoDirection\.referenceContinuity\.closingReference/);
  // On a later part: its ending picture, a chosen edit into it, a frame rate or voice lane of its own, archived drafts.
  refused(scene => { scene.parts[0].frames.end = 'end.png'; }, /carries parts\[s3\]\.frames\.end/);
  refused(scene => { scene.parts[0].entryTransition = {transition:'dissolve', transitionSeconds:0.5, reason:'Time passes.'}; }, /carries parts\[s3\]\.entryTransition/);
  refused(scene => { scene.parts[0].videoDirection.fps = 30; }, /carries parts\[s3\]\.videoDirection\.fps unlike the scene/);
  refused(scene => { scene.parts[0].videoDirection.dialogueVoice = 'model_generated'; }, /carries parts\[s3\]\.videoDirection\.dialogueVoice unlike the scene/);
  refused(scene => { scene.parts[0].videoDirection.promptDrafts = []; }, /carries parts\[s3\]\.videoDirection\.promptDrafts/);
  refused(scene => { scene.parts[0].from = 's9'; }, /starts a part at s9, which is not a later shot of the scene/);
  // Camera the scene owned with no shot to state it, and a call field typed onto a card.
  refused(scene => { scene.directionDefaults.camera = 'camera.handheld'; }, /carries directionDefaults\.camera/);
  refused(scene => { scene.directionDefaults.cameraHolds.push({pictureBeat:'gone', reason:'A reason.'}); }, /carries a camera row for gone, a beat with no shot/);
  refused((scene, cards) => { cards[0].videoDirection = {h3Pacing:{seconds:2}}; }, /carries s1 videoDirection\.h3Pacing/);
  refused((scene, cards) => { cards[0].shot.cameraWork = {technique:'camera.static', reason:'Typed by hand.'}; }, /carries s1 shot\.cameraWork beside its scene camera row/);
  refused((scene, cards) => { cards[0].referenceImage = 'own.png'; }, /carries frames\.start beside another start image on s1/);
  refused((scene, cards) => { cards[0].timeline = {startFrame:0, endFrame:48, transition:'open', framing:'Wide.', action:'He rises.', images:[{role:'start', frame:0, path:'pinned.png'}]}; }, /carries frames\.start beside another start image on s1/);
  refused((scene, cards) => { cards[0].visual = {video:{openingPositions:[{character:'king', position:'Standing by the door.'}]}}; }, /carries videoDirection\.openingPositions beside other opening positions on s1/);
  refused((scene, cards) => { cards[0].videoDirection = {openingPositions:[]}; }, /carries s1 videoDirection\.openingPositions/);
  refused((scene, cards) => { cards[1].timeline = {startFrame:48, endFrame:96, transition:'hard_cut', framing:'Close.', action:'He listens.'}; }, /carries s2 timeline counted from another shot's first frame/);
  refused((scene, cards) => { cards.splice(0, 3); delete scene.parts; }, /carries videoDirection\.h3Pacing with no shot, videoDirection\.referenceContinuity with no shot, videoDirection\.openingPositions with no shot, frames\.start with no shot/);

  // What it carries without a word: one take that is one shot, a plain cut into a part, a state typed as a
  // number, positions its first shot already records in the same words (the shot's record stays), and a
  // timeline counted from its own shot's first frame, with the opening picture it pins.
  const carried = sceneBoard(), [scene] = carried.STRUCTURE.scenes;
  scene.parts[0].videoDirection.oneTake = true;
  scene.parts[0].entryTransition = {transition:'cut'};
  carried.SCENES[2].shot.videoDesign = {action:7};
  const inspected = {openingPositions:[{character:'king', images:[1], position:'In the chair.'}], openingImageSha256:'a'.repeat(64)};
  carried.SCENES[0].visual = {video:inspected};
  const own = {startFrame:0, endFrame:48, transition:'open', framing:'Wide.', action:'He rises.', images:[{role:'start', frame:0, path:'open.png'}]};
  carried.SCENES[0].timeline = own;
  const raised = raiseToShotVideo(carried);
  assert.deepEqual(raised.board.SCENES[0].visual.video, inspected);
  // The kept timeline pins the picture the shot's start image now names.
  assert.deepEqual(raised.board.SCENES[0].timeline, own);
  assert.equal(raised.board.SCENES[0].referenceImage, 'open.png');
  assert.equal(raised.board.STRUCTURE.scenes[0].videoDirection.oneTake, undefined);
  assert.ok(raised.report[0].unstated.includes('s3'));
});
