import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const shotVideo = require('../../skills/storyboard/references/shot-video.js');
const { sceneUnits, partView, takeKey } = require('../../skills/storyboard/references/scene-parts.js');
const { statedCameraWork } = require('../../skills/storyboard/references/scene-direction.js');
const { shotVideoDirectionSchema, shotCameraWorkSchema } = await import('../dist/msr-opening.js');

test('quiet v2 calls retain the stored direction shape used by plan and take hashes',()=>{
  const card={id:'s0001',scene:1,duration:3,moments:[{id:'m',beatKey:'clock',visible:'The clock stops.'}]};
  const direction=shotVideo.shotCallDirection({pictureBeats:[{key:'clock'}],videoDirection:{actionPace:'authored'}},card);
  assert.equal(direction.stagedAction,false);
  assert.equal('actionPace' in direction,false);
  const views=require('../../skills/storyboard/references/shot-view.js');
  assert.deepEqual(views.framingConflicts('ecu',{crop:'Insert shot of the key.'}),[]);
});

const line = (speaker, tts) => ({id:speaker + '-line', speaker, delivery:'on_screen', tts});
function board({marked = true} = {}) {
  return {STORY:marked ? {shotVideoVersion:1} : {},
    STRUCTURE:{scenes:[{no:1, place:'Hall', out:'The king leaves.', turn:'The welcome sours.', exitTransition:{transition:'dissolve'},
      render:{mode:'generated_video'}, speakers:['king','guest'], frames:{},
      speakerReferences:[{character:'king', path:'king.png'}, {character:'guest', path:'guest.png'}, {character:'page', path:'page.png'}],
      directionDefaults:{axis:'King right, guest left.', cameraPolicy:'Open wide, then alternate singles.'},
      videoDirection:{sound:'Fountain water.', emotion:'Warm, then wary.', fps:24, openingPositions:[]}}]},
    SCENES:[
      {id:'s1', scene:1, duration:4, referenceImage:'s1.png', narration:[line('king', 'Welcome.')], visual:{character:['king'], bystanders:['guest']},
        shot:{cameraWork:{technique:'camera.static', reason:'The welcome lands on a still frame.'}, videoDesign:{before:'The king sits.', action:'The king rises.', after:'The king stands.'}}},
      {id:'s2', scene:1, duration:3, transitionCue:{cue:'On the bow.'}, narration:[line('guest', 'Thank you.')], visual:{character:['guest']}, shot:{}},
      {id:'b1', scene:1, type:'broll', shot:{}},
    ]};
}

test('a shot-video scene is one unit per shot and may carry no call field of its own', () => {
  const win = board(), [scene] = win.STRUCTURE.scenes;
  assert.deepEqual(sceneUnits(win, scene, win.SCENES.slice(0, 2)), [{key:'s1', shotIds:['s1']}, {key:'s2', shotIds:['s2']}]);
  assert.equal(takeKey(1, 's2'), '1-s2');
  assert.deepEqual(sceneUnits(board({marked:false}), scene, win.SCENES.slice(0, 2)), []);
  // Only that board's call view marks a scene as one shot's call: the flag typed into another board's file is not read.
  const typed = board({marked:false});
  typed.STRUCTURE.scenes[0].shotUnit = true;
  assert.deepEqual([partView(win, 1, 's1').STRUCTURE.scenes[0].shotUnit, partView(typed, 1).STRUCTURE.scenes[0].shotUnit], [true, undefined]);
  // Empty frames and an empty opening list are what the scene schema keeps; neither is a call field.
  assert.deepEqual(shotVideo.sceneCallFields(scene), []);
  assert.deepEqual(shotVideo.sceneCallFields({...scene, parts:[{from:'s2'}], frames:{start:'open.png'},
    videoDirection:{...scene.videoDirection, prompt:'One prompt.', h3Pacing:{seconds:9}, openingPositions:[{character:'king', position:'By the chair.'}]},
    directionDefaults:{...scene.directionDefaults, cameraMoves:[], cameraRest:'locked'}}),
  ['parts', 'frames.start', 'videoDirection.prompt', 'videoDirection.h3Pacing', 'videoDirection.openingPositions', 'directionDefaults.cameraMoves', 'directionDefaults.cameraRest']);
});

test('every generated shot of a shot-video board states its camera work', () => {
  assert.deepEqual(shotVideo.missingCameraWork(board()), ['s2']);
  assert.deepEqual(shotVideo.missingCameraWork(board({marked:false})), []);
  const still = board();
  still.STRUCTURE.scenes[0].render = {mode:'still_camera'};
  assert.deepEqual(shotVideo.missingCameraWork(still), []);
  // The board schema and the readers hold one rule for what counts as stated: camera work the schema takes
  // reads as stated, and what it refuses (a held frame with no reason, a technique outside the catalogue) reads as none.
  const move = {technique:'camera.dolly-in', cue:'She looks up.', target:'Mina', path:'Straight in.', end:'Close on Mina.'};
  for (const cameraWork of [move, {...move, reason:'She decides.'}, {technique:'camera.static', reason:'She waits.'},
    {technique:'camera.static'}, {technique:'camera.static', reason:' '}, {technique:'camera.bogus', reason:'x'}, {reason:'No technique.'}, 'camera.static'])
    assert.equal(shotCameraWorkSchema.safeParse(cameraWork).success, !!statedCameraWork({shot:{cameraWork}}), JSON.stringify(cameraWork));
});

test('a shot states its camera work and action before its call, which is sized from what the shot holds', () => {
  const card = {id:'s1', duration:3, shot:{cameraWork:{technique:'camera.static', reason:'She listens for the knock.'}, videoDesign:{before:'She waits.', action:'She turns.', after:'She faces the door.'}}};
  assert.equal(shotVideo.unstatedCall(card), undefined);
  // A held frame with no reason, and a value that names no technique, are camera work not yet stated.
  for (const cameraWork of [undefined, {technique:'camera.static'}, {}, {reason:'A reason alone.'}, 'camera.static'])
    assert.match(shotVideo.unstatedCall({...card, shot:{...card.shot, cameraWork}}), /^shot_camera_required: /);
  // No length is asked of the author. A call is sized from what the shot holds: its lines set the floor, a stated
  // action can run longer, and a shot with neither asks for one second, which the clip grid raises to its shortest clip.
  const spoken = {...card, duration:undefined, narration:[{id:'l1', speaker:'mina', delivery:'on_screen', tts:'Not yet, wait for the second knock.'}]};
  assert.equal(shotVideo.unstatedCall(spoken), undefined);
  const said = shotVideo.heldSeconds(spoken, 'en');
  assert.ok(said > 1 && said < 6, String(said));
  assert.deepEqual([shotVideo.heldSeconds({...spoken, duration:9}, 'en'), shotVideo.heldSeconds({...spoken, duration:0.5}, 'en')], [9, said]);
  assert.deepEqual([shotVideo.heldSeconds({...card, duration:undefined}, 'en'), shotVideo.callSeconds({...card, duration:undefined}, 'en')], [0, 1]);
  for (const videoDesign of [{before:'She waits.', action:'She turns.'}, {...card.shot.videoDesign, action:5}])
    assert.match(shotVideo.unstatedCall({...card, shot:{...card.shot, videoDesign}}), /^shot_action_required: /);
  // H3's grid: 17k+5 frames at 24 fps, 124 at least. A model with no grid renders the shot's own length.
  const h3 = {min:124, max:345, step:17, offset:5, fps:24};
  assert.deepEqual([3, 5.5, 7].map(seconds => shotVideo.takeSeconds(seconds, h3) * 24), [124, 141, 175]);
  assert.equal(shotVideo.takeSeconds(3, undefined), 3);
});

test('a shot\'s own call reads its action from its states and not from an older cue on its performance', () => {
  const states = {before:'She waits.', action:'She turns to the door.', after:'She faces the door.'};
  const performance = [{kind:'action', withGroup:1, durationSeconds:1.5, videoDirection:'She pours the tea.'}, {kind:'dialogue', group:1, videoDirection:'Her jaw tightens.'}];
  const card = {id:'s1', shot:{videoDesign:states}, performance};
  // The cue sentence goes; its timing and everything a line carries stay.
  assert.deepEqual(shotVideo.callCard(card).performance, [{kind:'action', withGroup:1, durationSeconds:1.5}, performance[1]]);
  // A shot that has not stated its three states keeps what it has: its call is refused before it is composed.
  const unstated = {...card, shot:{videoDesign:{action:states.action}}};
  assert.equal(shotVideo.callCard(unstated), unstated);
});

test('a shot\'s call names the people whose heads its start image shows, and a faceless frame is sent no rule about the scene\'s people', () => {
  const states = {before:'A hand rests on the cup.', action:'The hand lifts the cup.', after:'The cup hangs over the table.'};
  const shot = (headed, lines = []) => ({id:'s1', scene:1, narration:lines, shot:{videoDesign:states},
    visual:{character:['mina'], bystanders:['jun'], ...(headed ? {locationFrame:{headed}} : {})}});
  const board = card => ({STORY:{shotVideoVersion:1}, STRUCTURE:{scenes:[{no:1, directionDefaults:{axis:'Mina left, Jun right.', continuity:'A pewter cup.'}}]}, SCENES:[card]});
  const call = card => { const view = shotVideo.shotCallView(board(card), 1, 's1'); return [view.SCENES[0].visual.character, view.SCENES[0].visual.bystanders, view.STRUCTURE.scenes[0].directionDefaults]; };
  // A cropped owner can supply identity without restoring the scene's cast blocking.
  assert.deepEqual(shotVideo.shotCallView(board(shot([])), 1, 's1').STRUCTURE.scenes[0].croppedPrincipals,['mina']);
  assert.deepEqual(call(shot([])), [[], [], {}]);
  // A speaker seen speaking stays, since the line is voiced from that person's picture.
  assert.deepEqual(call(shot([], [{id:'l1', speaker:'mina', delivery:'on_screen', tts:'Mine.'}]))[0], ['mina']);
  // A frame with one head in it names that person and keeps the axis; the one whose head it leaves out is not named.
  assert.deepEqual(call(shot(['jun', 'extra-stand-in'])), [[], ['jun'], {axis:'Mina left, Jun right.', continuity:'A pewter cup.'}]);
  // A card with no recorded staged frame keeps the people it lists.
  assert.deepEqual(call(shot()), [['mina'], ['jun'], {axis:'Mina left, Jun right.', continuity:'A pewter cup.'}]);
});

test('the board schema takes for a shot exactly the keys its call reads', () => {
  // The server names the keys itself, since it starts without the skills tree: this holds its list to SHOT_CALL_KEYS.
  assert.deepEqual(Object.keys(shotVideoDirectionSchema.shape).sort(), [...shotVideo.SHOT_CALL_KEYS].sort());
});

test('one call sees its own shot: its speaker, the people it shows, its length and no scene cut plan', () => {
  const win = board();
  // A shot states for its own call what the board schema takes for it; a call field typed onto the card by hand is not sent.
  win.SCENES[0].videoDirection = {sound:'Fountain water and one chair scrape.', h3Pacing:{seconds:1}, prompt:'The king rises to greet him.'};
  const view = partView(win, 1, 's1'), scene = view.STRUCTURE.scenes[0];
  assert.deepEqual(view.SCENES.filter(card => card.scene === 1).map(card => card.id), ['s1']);
  assert.deepEqual([scene.videoDirection.sound, scene.videoDirection.prompt], ['Fountain water and one chair scrape.', 'The king rises to greet him.']);
  assert.deepEqual(scene.speakers, ['king']);
  assert.deepEqual(scene.speakerReferences.map(ref => ref.character), ['king', 'guest']);
  assert.deepEqual(scene.frames, {start:'s1.png'});
  assert.deepEqual(scene.directionDefaults, {axis:'King right, guest left.'});
  assert.equal(scene.videoDirection.durationSeconds, 4);
  // Where the shot's people start is the call's opening once shot_prompt has recorded it; until then the call states none.
  assert.deepEqual(scene.videoDirection.openingPositions, []);
  win.SCENES[0].visual = {...win.SCENES[0].visual, video:{openingPositions:[{character:'king', images:[], position:'In the chair, right of frame.'}]}};
  assert.deepEqual(partView(win, 1, 's1').STRUCTURE.scenes[0].videoDirection.openingPositions, win.SCENES[0].visual.video.openingPositions);
  assert.deepEqual(scene.videoDirection.h3Pacing, {seconds:4});
  // The scene's arc covers shots this call does not show: the call opens on its own action.
  assert.equal(scene.videoDirection.emotion, 'The king rises.');
  assert.deepEqual(scene.videoDirection.referenceContinuity.groups, [{throughCard:1, action:'The king rises.'}]);
  // The scene's ending belongs to its last shot, and the cut into a shot is the editor's.
  assert.equal(scene.out, undefined);
  assert.deepEqual(scene.exitTransition, {transition:'cut'});
  const last = partView(win, 1, 'b1').STRUCTURE.scenes[0];
  assert.equal(last.out, 'The king leaves.');
  assert.deepEqual(last.exitTransition, {transition:'dissolve'});
  assert.equal(partView(win, 1, 's2').SCENES.find(card => card.id === 's2').transitionCue, undefined);
  assert.equal(win.SCENES[1].transitionCue.cue, 'On the bow.');
  assert.throws(() => partView(win, 1, 'B'), /scene_shot_required/);
  assert.throws(() => partView(win, 1, undefined), /scene_shot_required/);
});
