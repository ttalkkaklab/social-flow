import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shotComposition, compositionPreview, checkShotRun, withMomentGuides} from '../dist/shot-composition.js';
import {momentImageBasis} from '../dist/shot-image-basis.js';
import {pictureBeatsSchema} from '../dist/storyboard.js';
import video from '../../skills/storyboard/references/shot-video.js';
import acting from '../../skills/_shared/scene-acting.js';

function handoff() {
  const scene = {no:1,render:{mode:'generated_video'},videoDirection:{fps:24},
    pictureBeats:['She offers a coin.', 'He takes it.'].map((opening,index) =>
      ({key:'b'+index,setupId:'counter',opening,summary:opening}))};
  const cards = scene.pictureBeats.map((beat,i) => withMomentGuides({id:'s000'+(i+1),scene:1,type:'points',
    duration:i ? 8 : 6,shot:{cameraWork:{technique:'camera.static',reason:'Hold on the counter.'}},
    boundaryBefore:{kind:i ? 'setup_cut':'scene_start',reason:'Establish the exchange.'},
    moments:[{id:'m'+i,beatKey:beat.key,visible:beat.opening,pictureNeed:'opening'}]}));
  const board = {STORY:{shotVideoVersion:2,language:'en'},STRUCTURE:{scenes:[scene]},SCENES:cards};
  const preview = () => compositionPreview(board,'hash',1);
  function combine() {
    const [first,second] = cards;
    cards.splice(0,2,withMomentGuides({...first,duration:14,moments:[...first.moments,
      {...second.moments[0],pictureNeed:'required'}]}));
    return cards[0];
  }
  return {board,scene,cards,combine,preview};
}

test('a named setup or staged match keeps a 14 s run together while real cuts survive', () => {
  const {scene,cards,preview,board} = handoff();
  const [left,right] = cards;
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  assert.equal(preview().status,'blocked');
  for (const kind of ['time_cut','editorial_cut']) {
    right.boundaryBefore.kind = kind;
    assert.equal(preview().status,'ready');
  }
  right.boundaryBefore.kind = 'duration_cut';
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  for (const [a,b] of [[6.01,7.98],[6.1,7.9]]) {
    left.duration=a;
    right.duration=b;
    assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  }
  left.duration=6;
  right.duration = 8 + 1/24;
  checkShotRun(board,1);
  right.duration = 8;
  right.boundaryBefore.kind = 'setup_cut';
  scene.pictureBeats[1].setupId = 'to-door';
  checkShotRun(board,1);
  const staged = {id:'cafe',stateId:'day',staging:{camera:[{position:[0,0,2],target:[1,1,1],lensMm:40}]}};
  left.shot.location = staged;
  right.shot.location = structuredClone(staged);
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  right.shot.location.staging.camera[0].target[0] += 1;
  checkShotRun(board,1);
  board.STORY.shotVideoVersion = 1;
  assert.equal(preview().proposalId,null);
  right.shot.location = staged;
  const snapshot = structuredClone(board);
  assert.ok(preview().findings.some(row => row.code === 'shot_merge_candidate'));
  assert.deepEqual(board,snapshot);
  board.STORY.shotVideoVersion = 3;
  assert.throws(() => checkShotRun(board,1),/shot_video_version/);
});

test('use the performance clock for sequential and concurrent actions, pauses and unresolved shots', () => {
  const {scene,combine,preview} = handoff();
  const card = combine();
  const time = () => shotComposition().timing(card,scene,'en');
  assert.equal(time().frames,336);
  delete card.duration;
  assert.equal(preview().status,'needs_direction');
  card.timeline = {startFrame:20,endFrame:357};
  assert.equal(time().frames,337);
  assert.equal(preview().status,'blocked');
  delete card.timeline;
  card.narration = [{speaker:'host',tts:'There you are.',acting:{leadInSeconds:0.5,tailOutSeconds:0.25}}];
  const speech = acting.estimateSpeech(card.narration[0].tts,'en').seconds;
  const action = {kind:'action',text:'She pulls the tray.'};
  card.performance = [{kind:'dialogue',group:1,character:'host'},action];
  assert.equal(time().seconds,null);
  action.durationSeconds = 13.5;
  assert.equal(time().seconds,0.75 + speech + 13.5);
  assert.equal(preview().status,'blocked');
  action.withGroup = 1;
  assert.equal(time().seconds,14);
  assert.equal(video.heldSeconds(card,'en',scene),14);
  assert.equal(preview().status,'ready');
  card.edit = {in:0,out:14.1};
  assert.equal(preview().status,'blocked');
  delete card.edit;
  card.narration.push({speaker:'guest',tts:'…',acting:{leadInSeconds:0.25,tailOutSeconds:0.5}});
  card.performance.push({kind:'dialogue',character:'guest',group:2});
  assert.equal(time().seconds,14.75);
  assert.equal(preview().status,'blocked');
  action.durationSeconds=2;
  assert.equal(time().seconds,null);
  assert.equal(preview().status,'needs_direction');
  card.duration=6;
  assert.equal(time().seconds,6);
  card.narration[0].tts='go '.repeat(65).trim();
  assert.ok(time().seconds>14);
  assert.equal(preview().status,'blocked');
  delete card.duration;
  delete action.withGroup;
  delete action.durationSeconds;
  assert.ok(time().seconds>14);
  assert.equal(preview().status,'blocked');
});

test('the preview and call preserve ordered source speech across turns and reject an embedded cut', () => {
  const {board,scene,combine,preview} = handoff();
  const card = combine();
  scene.speakers = ['host','guest','observer'];
  const words = ['Here. Keep the change.', 'Thank you.'];
  for (const [i,text] of words.entries()) {
    scene.pictureBeats[i].sourceSpeech = {source:text,text,sentenceId:'line'+i,start:0,end:text.length};
  }
  assert.ok(pictureBeatsSchema.safeParse(scene.pictureBeats).success);
  assert.ok(!pictureBeatsSchema.safeParse([...scene.pictureBeats,{...scene.pictureBeats[0],key:'replay'}]).success);
  delete card.duration;
  assert.ok(shotComposition().timing(card,scene,'en').seconds > 0);
  assert.throws(() => checkShotRun(board,1),/shot_source_speech_changed/);
  card.narration = words.map((tts,i) => ({tts,speaker:['host','guest'][i],delivery:'on_screen'}));
  checkShotRun(board,1);
  assert.deepEqual(video.shotCallView(board,1,card.id).STRUCTURE.scenes[0].speakers,['host','guest']);
  scene.pictureBeats[0].sourceSpeech.speaker='host';
  assert.ok(pictureBeatsSchema.safeParse(scene.pictureBeats).success);
  const turns=card.narration;
  card.narration=[{...turns[0],tts:words.join(' ')}];
  assert.throws(() => checkShotRun(board,1),/shot_source_speech_changed/);
  card.narration=[{...turns[0],speaker:'guest'},turns[1]];
  assert.throws(() => checkShotRun(board,1),/shot_source_speech_changed/);
  card.narration=[...['Here.','Keep the change.'].map(tts=>({...turns[0],tts,sentenceId:'line0'})),turns[1]];
  checkShotRun(board,1);
  card.narration[1].sentenceId='line1';
  assert.throws(() => checkShotRun(board,1),/shot_source_speech_changed/);
  card.narration=turns;
  card.performance = [{kind:'dialogue',character:'guest',group:2},{kind:'dialogue',character:'host',group:1}];
  assert.equal(preview().status,'blocked');
  assert.throws(() => checkShotRun(board,1),/shot_source_speech_changed/);
  card.performance.reverse();
  checkShotRun(board,1);
  for (const prose of ['She cuts the cake.','No cuts. Hold the view without cutting to a new shot.',
      'She says “Cut to the coin.”', 'Do not cut to the crowd.', 'The music fades to silence.',
      'Hold the eyeline for the next shot.', 'Never switch to camera two.', 'They say “Switch to camera B.”', 'She moves to the camera.', 'She says “Cut here.”',
      'Do not wipe to the next shot.', 'Never cut briefly away from him.', 'No cuts or cutaways.']) {
    card.shot.videoDesign = {after:prose};
    checkShotRun(board,1);
  }
  for (const after of ['Then cut directly. Show the crowd.', 'Smash cut to the door.',
      'Cut away to the guest.', 'Switch to a reverse angle.', 'New view.\n[Shot 2] The door opens.']) {
    card.shot.videoDesign = {after};
    assert.throws(() => checkShotRun(board,1),/shot_setup_change/,after);
  }
  delete card.shot.videoDesign;
  card.moments[1].visible = 'Cut to a close-up of the coin.';
  card.visual.guideFrames[1].picture = card.moments[1].visible;
  assert.ok(preview().findings.some(row => row.code === 'shot_setup_change'));
  assert.throws(() => checkShotRun(board,1),/shot_setup_change/);
});

test('pose order survives insertions, a later entrant survives the crop, and captions are review-only', () => {
  const {board,combine,preview} = handoff();
  const card = combine();
  const guides = card.visual.guideFrames;
  card.visual.character = ['host','guest','cropped'];
  card.visual.locationFrame = {headed:['host']};
  Object.assign(guides[0],{visibleSubjects:['host']});
  Object.assign(guides[1],{visibleSubjects:['host','guest'],path:'close.png'});
  card.moments.splice(1,0,{id:'pass',beatKey:'b0',pictureNeed:'required',visible:'Both hands touch the coin.',referenceUse:'pose'});
  card.visual.guideFrames = shotComposition().guides(card);
  const [first,middle,last] = card.visual.guideFrames;
  assert.deepEqual(card.visual.guideFrames.map(g=>g.momentIds[0]),['m0','pass','m1']);
  assert.equal(last.path,'close.png');
  assert.equal(preview().status,'ready');
  const beats = board.STRUCTURE.scenes[0].pictureBeats;
  beats[1].setupId='other-side';
  assert.equal(preview().status,'blocked');
  assert.throws(() => checkShotRun(board,1),/shot_path_discontinuous/);
  beats[1].setupId=beats[0].setupId;
  const before = momentImageBasis(card,'pass');
  for (const caption of ['0:01.2 handoff', '2초 후 전달', 'At two seconds she lets go.', '1.5s']) {
    card.moments[1].caption=caption;
    assert.ok(preview().findings.some(row=>row.code==='moment_clock'),caption);
  }
  for (const caption of ['At frame 5','On frame #23','Frame 25.','t=2.0s','T+4','00:00:08','3초간','Two seconds later','at second 3','2초 뒤','두 초 후','at the third second','At frame twenty-six','Ten frames later']) {
    card.moments[1].caption=caption;
    assert.ok(preview().findings.some(row=>row.code==='moment_clock'),caption);
  }
  for (const caption of ['A 9:16 view','The second visitor takes the coin.','A wall clock reads “00:15”','She says "Give me 3 seconds."']) {
    card.moments[1].caption=caption;
    assert.equal(preview().status,'ready',caption);
  }
  card.moments[1].caption = 'Both hands';
  assert.equal(momentImageBasis(card,'pass'),before);
  middle.visibleHands = [{actor:'host',side:'left'}];
  assert.notEqual(momentImageBasis(card,'pass'),before);
  delete first.visibleSubjects;
  const projected = video.shotCallView(board,1,card.id).SCENES[0];
  assert.deepEqual(projected.visual.character,['host','guest']);
  assert.deepEqual(projected.visual.locationFrame.headed,['host','guest']);
  assert.deepEqual(card.visual.locationFrame.headed,['host']);
  assert.equal(first.visibleSubjects,undefined);
  assert.ok(shotComposition().entersLater(projected,'guest'));
  card.visual.characterInputs=[{character:'guest',visibility:'hands_only'}];
  assert.deepEqual(video.shotCallView(board,1,card.id).SCENES[0].visual.locationFrame.headed,['host']);
  delete card.visual.characterInputs;
  middle.cameraAnchor = 'via';
  assert.equal(preview().status,'blocked');
  delete middle.cameraAnchor;
  card.visual.guideFrames = [first,last,middle];
  assert.throws(() => checkShotRun(board,1),/moment_order/);
  middle.momentIds = ['unknown'];
  assert.equal(preview().status,'blocked');
});
