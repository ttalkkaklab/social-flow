import assert from 'node:assert/strict';
import {test} from 'node:test';
import { shotComposition, compositionPreview, checkShotRun, withMomentGuides, bindShotDraft, completeShotDirection, checkOrderedStates, authoredSourceSpeechSchema, sourceSpeechSchema } from '../dist/shot-composition.js';
import {momentImageBasis} from '../dist/shot-image-basis.js';
import {pictureBeatsSchema} from '../dist/storyboard.js';
import video from '../../skills/storyboard/references/shot-video.js';
import acting from '../../skills/_shared/scene-acting.js';
import {saveIntents, readyIntent} from '../dist/viewer-intent.js';

test('saving viewer intent preserves an existing opening guide ID without approving direction', () => {
  const card = {id:'s0001',scene:1,type:'points',summary:'An arrow falls.',
    shot:{feel:'Alarm',info:'The first arrow lands.',size:'ws',angle:'eye',
      cameraWork:{technique:'camera.static',reason:'Hold the shield line.'}},
    moments:[{id:'m-impact',beatKey:'impact',visible:'An arrow hits the ground.',pictureNeed:'opening'}],
    visual:{guideFrames:[{id:'impact',triggers:['opening'],momentIds:['m-impact'],
      picture:'An arrow hits the ground.',required:true}]}};
  const board = {STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1,render:{mode:'generated_video'}}]},SCENES:[card]};
  const next = structuredClone(board);
  next.SCENES[0] = withMomentGuides(next.SCENES[0]);
  assert.deepEqual(next.SCENES[0].visual.guideFrames,card.visual.guideFrames);
  assert.deepEqual(saveIntents(board,next),[]);
  assert.ok(next.SCENES[0].shot.intentKey);
  assert.equal(readyIntent(next.SCENES[0]),false);
  const premature = structuredClone(board);
  premature.SCENES[0].shot.size = 'cu';
  assert.equal(saveIntents(board,premature)[0].code,'viewer_intent_required');
});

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

test('a broken speech reference blocks the shot and leaves the other durations readable',()=>{
  const {cards,preview,board}=handoff();
  cards[0].performance=[{kind:'dialogue',group:2}];
  const report=preview();
  assert.equal(report.status,'blocked');
  assert.ok(report.findings.some(f=>f.code==='shot_performance_invalid' && f.shotId===cards[0].id));
  assert.deepEqual(report.groups.map(g=>g.seconds),[null,8]);
  assert.throws(()=>checkShotRun(board,1),/shot_performance_invalid/);
});

test('a named setup or staged match keeps a 14 s run together while real cuts survive', () => {
  const {scene,cards,preview,board} = handoff();
  const [left,right] = cards;
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  assert.equal(preview().status,'blocked');
  for (const kind of ['time_cut','editorial_cut']) {
    right.boundaryBefore.kind = kind;
    assert.equal(preview().status,'ready');
  }
  delete left.duration;
  for (const kind of ['duration_cut','setup_cut']) {
    right.boundaryBefore.kind = kind;
    assert.equal(preview().status,'needs_direction');
    assert.throws(() => checkShotRun(board,1,right.id),/shot_time_unknown/);
  }
  right.boundaryBefore.kind = 'editorial_cut';
  checkShotRun(board,1,right.id);
  left.duration=6;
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
  const symbolic = {id:'cafe',stateId:'day',staging:{camera:[{at:0,fromShot:true}]}};
  left.shot.location = symbolic;
  right.shot.location = structuredClone(symbolic);
  checkShotRun(board,1);
  right.duration = 8;
  right.boundaryBefore.kind = 'setup_cut';
  assert.equal(preview().status,'blocked');
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  right.shot.location.stateId='evening';
  checkShotRun(board,1);
  right.shot.location.stateId='day';
  for (const shot of [left,right]) {
    shot.visual.stagingPreview={fingerprint:shot.id};
    shot.visual.locationFrame={set:'cafe',stateId:'day',fingerprint:shot.id,
      camera:{position:[0,0,2],target:[1,1,1],lensMm:40}};
  }
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  left.visual.locationFrame.endCamera={position:[0,2,2],target:[1,1,1],lensMm:40};
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  right.boundaryBefore.keepCutReason='Only the reverse view reveals the engraving.';
  checkShotRun(board,1);
  delete right.boundaryBefore.keepCutReason;
  left.visual.locationFrame.fingerprint='stale';
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  for (const shot of [left,right]) {
    delete shot.visual.locationFrame;
    delete shot.visual.stagingPreview;
    delete shot.shot.location;
  }
  scene.pictureBeats[1].setupId = 'to-door';
  checkShotRun(board,1);
  const staged = {id:'cafe',stateId:'day',staging:{camera:[{position:[0,0,2],target:[1,1,1],lensMm:40}]}};
  left.shot.location = staged;
  right.shot.location = structuredClone(staged);
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  right.shot.location.staging.camera[0].target[0] += 1;
  assert.throws(() => checkShotRun(board,1),/shot_merge_candidate/);
  right.boundaryBefore.keepCutReason='The counter hides the receiving hand.';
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
  card.narration[0].spokenSeconds=13.25;
  assert.equal(time().seconds,14);
  assert.equal(time().source,'spoken_seconds');
  card.narration[0].spokenSeconds=13.251;
  assert.equal(preview().status,'blocked');
  card.narration[0].spokenSeconds=0.25;
  assert.equal(time().seconds,0.75+speech);
  card.narration.push({speaker:'guest',tts:'There you are.'});
  assert.equal(time().seconds,0.75+speech+speech);
  card.narration.pop();
  delete card.narration[0].spokenSeconds;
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

test('a replacement card discards copied words and keeps a revised image draft', () => {
  const {board,combine,preview}=handoff();
  const card=combine();
  card.shot.angle='eye';
  assert.equal(preview().groups[0].angle,'eye');
  card.visual.imagePromptDrafts={start:'A coin.',shot_reference:'Old opening.'};
  card.visual.guideFrames[1].prompt='The hand closes.';
  const changed=structuredClone(card);
  for(const [i,m] of changed.moments.entries()){
    m.visible=i ? 'The hand releases a note.' : 'The note rests on a table.';
    changed.visual.guideFrames[i].picture=m.visible;
  }
  changed.visual.imagePromptDrafts.start='A note on the table.';
  bindShotDraft(board,changed,card);
  assert.equal(changed.visual.guideFrames[1].prompt,undefined);
  assert.deepEqual(changed.visual.imagePromptDrafts,{start:'A note on the table.'});
  assert.equal(card.visual.guideFrames[1].prompt,'The hand closes.');

  // An angle-only change clears unchanged opening and composition-guide prompts, keeping revised text and pose-only refs.
  const anglePrior=structuredClone(card);
  anglePrior.moments[1].referenceUse='pose';
  anglePrior.visual.guideFrames.push({id:'end-mark',cameraAnchor:'end',triggers:['camera'],picture:'Wider view.',prompt:'Old end framing.'});
  const angleChanged=structuredClone(anglePrior);
  angleChanged.shot.angle='high';
  angleChanged.visual.imagePromptDrafts.start='High-angle coin.';
  bindShotDraft(board,angleChanged,anglePrior);
  assert.deepEqual(angleChanged.visual.imagePromptDrafts,{start:'High-angle coin.'});
  assert.equal(angleChanged.visual.guideFrames[1].prompt,'The hand closes.');
  assert.equal(angleChanged.visual.guideFrames[2].prompt,undefined);
});

test('a fragmented turn preserves source spacing and punctuation at every join', () => {
  for (const [a,gap,b] of [['こんにちは。','','元気ですか？'],['看！','','是他。'],['Wait', '',', now.'],['Here.', '  ', 'Keep it.']]) {
    const {board,scene,combine,preview}=handoff();
    const card=combine();
    scene.speakers=['host'];
    const source=a+gap+b;
    const parts=[a,b];
    for(const [i,text] of parts.entries()) {
      const start=i ? a.length+gap.length : 0;
      scene.pictureBeats[i].sourceSpeech={sentenceId:'greeting',speaker:'host',text,source,start,end:start+text.length};
    }
    card.narration=parts.map(tts=>({sentenceId:'greeting',speaker:'host',delivery:'on_screen',tts}));
    assert.ok(pictureBeatsSchema.safeParse(scene.pictureBeats).success,source);
    assert.equal(preview().status,'ready',source);
    checkShotRun(board,1);
    card.narration[1].tts=b.slice(0,-1);
    assert.throws(()=>checkShotRun(board,1),/shot_source_speech_changed/);
    card.narration=[{...card.narration[0],tts:source.replace(/\s+/, '')+'!'}];
    assert.throws(()=>checkShotRun(board,1),/shot_source_speech_changed/);
  }
});

test('authored speech offsets are filled only for words that stand in one place', () => {
  const read = (source, text, at = {}) => authoredSourceSpeechSchema.safeParse({sentenceId:'go', source, text, ...at});
  const spans = [read('Well. Come here.', 'Come here.'), read('🙂 Go on.', 'Go on.')].map(result => [result.data?.start, result.data?.end]);
  assert.deepEqual(spans, [[6,16],[3,9]]);
  assert.deepEqual(read('No, no, no.', 'no', {start:8,end:10}).data?.start, 8);
  // A lone half of an emoji is not a place the words stand.
  assert.equal(read('🙂', '\ude42').success, false);
  for (const [source, text, at, places] of [['aaa', 'aa', {}, /0 to 2, 1 to 3/], ['No, no.', 'no', {start:4}, /4 to 6/], ['No, no.', 'no', {start:0,end:2}, /4 to 6/], ['No, no.', 'yes', {}, /word for word/]])
    assert.match(read(source, text, at).error.issues[0].message, places);
  // A stored span without offsets is still damaged data.
  assert.equal(sourceSpeechSchema.safeParse({sentenceId:'go', source:'Go.', text:'Go.'}).success, false);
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
  for (const prose of ['She cuts the cake.', 'He cuts a ribbon.',
      'His coat is cut by the frame.', 'She looks at the freshly cut cloth.', 'Their voices fade.',
      'The ribbon is cut. The host keeps smiling.', 'She has a cut.', 'No straight cuts.', 'The shot continues without a cut.',
      'She switches hands in the same view.', 'He changes to his right hand.', 'Track in an arc to a different low angle.',
      'She alternates hands.',
      'Alternate focus between her eyes and his hand.',
      'The camera racks focus back and forth between the faces.',
      'She alternates hands in the same wide shot.',
      'The camera pans back and forth between the two friends.',
      'In a wide shot he walks toward the lens into a tight close-up.',
      'Dolly out from a close-up to a wide shot without cuts.',
      'Do not alternate between the views.',
      'Do not alternate a close-up and a wide shot.',
      'The camera eases from a wide shot to a close-up.',
      'The host inserts a key into the lock.',
      'The frame settles as he stops and holds there until the cut, long enough to read the number.',
      'One uninterrupted 12-second live-action fantasy shot.',
      'The guest takes a second shot of espresso.', 'She pours two shots of espresso.',
      'The music crossfades between two tones.', 'No multiple shots or changes of angle.',
      'The guest holds a second camera.', 'She carries another camera in her bag.', 'A second camera rests on the counter.',
      'The camera moves back to the original angle in one continuous arc.',
      'The operator eases the camera two feet closer.', 'Do not use the other camera.',
      'Cut the cake in half.',
      'His coat is cut by the frame.',
      'The cloth is cut to size.',
      'She jumps to her feet.',
      'Switch focus from the key to the guest.',
      'His focus switches to the guest.',
      'He turns a switch on the camera.',
      'The second guest steps into view.', 'The guest cuts into the cake.', 'The host cuts away a loose thread.', 'She cuts at the hem.',
      'She says “Cut at the bell to the door.”', 'Never cut on his nod.', 'No cuts. Hold the view without cutting to a new shot.',
      'She says “Cut to the coin.”', 'Do not cut to the crowd.', 'The music fades to silence.',
      'Hoofbeats fade to the right.', 'A translucent panel fades into view.', 'The countdown fades away.',
      'Hold the eyeline for the next shot.', 'Never switch to camera two.', 'They say “Switch to camera B.”', 'She moves to the camera.', 'She says “Cut here.”',
      'Never switch directly to camera two.', 'They switch hands.', 'The score fades out and fades in.',
      'A dog jumps to the right.',
      'The giant jumps toward the gate.',
      'Jump to the beat.',
      'She smashes the clay cup.',
      'The lights dim. The song crossfades.',
      'Let the music crossfade.',
      'The music crossfades from choir to organ.',
      'The footsteps cross-fade into the wind.',
      'Crossfade the score from drums to strings.',
      'Without a dissolve or a fade.',
      'No crossfade.',
      'Match the next shot.',
      'A man hurries toward camera as it pulls back.',
      'The two dancers match each other.',
      'He tilts the sheet, then we see the print.',
      'The whiskey shot is on the bar.',
      'Use this shot as a bridge to the next scene.',
      'Wait until the next shot.',
      'She waits a few seconds, then moves.',
      'Her next day of work is written on a note.',
      'The clock reads “Two weeks later”.',
      'No time jump, no second angle.',
      'Do not splice the shots together.',
      'The camera dollies in. The wide shot tightens to a close-up.',
      'Wide shot. The camera rises to an overhead view.',
      'A wide shot shows a man walking. He approaches the camera, ending in a medium shot.',
      'A wide shot. One continuous arc around the runner. End in a close-up.',
      'Start in a medium close-up. Pull out. Final composition: tight two-shot.',
      'Begin on a medium close-up. Track back. Wide shot of the road.',
      'Do not cut. Hold the overhead view.',
      'Keep the same overhead angle. The overhead view holds.',
      'The shot ends on the key.',
      'Begin with a high angle. A continuous tilt descends into a low angle.',
      'An overhead view of a pair of shoes.',
      'A single shot of the cup, low angle.',
      'Start at eye level, medium shot, in profile.',
      'A medium shot from a high angle.',
      'A side angle in a wide shot.',
      'The traveler crosses the hall.\nMedium shot, waist up, at eye level.',
      'A shot of the host and the guest.',
      'A shot of the group followed by the sound of a bell.',
      'A shot of the guest follows him into the hall.',
      'No shot of the train followed by a shot of the driver.',
      'Avoid a shot of the host followed by a shot of the guest.',
      'Do not use a shot of the host followed by a shot of the guest.',
      'A shot of the host as the guest pours a shot of espresso.',
      'A shot of espresso followed by a shot of milk.',
      'One shot of whisky and one of espresso.',
      'A wide shot of a glass, then a shot of espresso is poured.',
      'A shot of espresso, then a shot of rum.',
      'A shot of the host followed by the guest entering the room.',
      'The camera moves from a close-up of the hand to a wide shot of the hall.',
      'One uninterrupted arc from a view of one side to a view of the other.',
      'Over the course of a single shot, pull back from a close-up to a wide shot of the street.',
      'Keep it in one shot. Do not start another shot.',
      'A tight shot of her face. Keep the same shot of her as she stands.',
      'A shot on the clock. Keep the shot on the clock.',
      'He carries a shot of espresso and a shot of rum.',
      'A continuous shot of the traveler. The camera pulls back to a wide shot of the hall.',
      'A single shot of a hand holding two shots of whisky.',
      'Do not use different angles for each speaker.',
      'The wall starts to fade.',
      'The pale wall behind him beginning to fade.',
      'The last of her shout fading across the station.',
      'The heavy running steps fade to the right.',
      'A cut-off grunt, then silence.',
      'The host makes a quick cut through a ribbon.',
      'With a clean cut across the ribbon, the tailor finishes.',
      'The shot ends on his face.',
      'The shoe insert is visible on the bench.',
      'He reads the paper insert and closes the box.',
      'The guest wipes left to right across the glass.',
      'Fade out the music.',
      'The last footsteps fade out.',
      'The title fades in.',
      'Do not fade out.',
      'Never use an insert.',
      'The host says “Fade out.”',
      'A shadow fades out. A reflection fades in.',
      'The panel fades out, then fades in.', 'The view pans to the street.',
      'We move from this angle to a reverse shot, in a single continuous arc.',
      'Do not wipe to the next shot.', 'Never cut briefly away from him.', 'No cuts or cutaways.']) {
    card.shot.videoDesign = {after:prose};
    checkShotRun(board,1);
  }
  for (const after of ['Then cut directly. Show the crowd.', 'Smash cut to the door.', 'We cut right to the guest taking the key.',
      'Insert: Extreme close-up of the key.', 'Cut on his nod to the guest.', 'Cut at the door slam to a reaction.', 'We cut after his nod.',
      'The camera cuts away to the cake.', 'The film cuts into a close-up of the guest.',
      'Switch directly to the second camera on the door.', 'The view instantly switches to the street.',
      'The camera jumps suddenly to the entrance.', 'Fade out. Fade in on another camera.',
      'Use the other camera to show the guest.', 'Resume on camera B.', 'Fade to the crowd.', 'The music stops. Fade into a close-up.', 'The panel fades away. Cut to the other door.',
      'She exits. Straight cut. Outside the guest waves.', 'A rapid edit. Now the door is closed.',
      'They leave. Switch to a high-angle shot of the street.', 'Jump to a low-angle view from the balcony.',
      'A second over-the-shoulder shot follows.', 'Switch immediately to her POV.', 'Abrupt cut. The door closes.',
      'Cut once to a close-up of the key.',
      'Cut mid-sentence to the guest.',
      'Insert a close-up of the key between the two replies.',
      'The guest takes the key. An insert shows the key turning in the lock. Resume on the friends as they leave.',
      'The friends leave. Fade out. The street fades in.',
      'The friends leave. Wipe left. Another street comes into view.',
      'A shot of the guest follows a shot of the host.',
      'A shot of the host followed by a shot of the guest.',
      'A tracking shot of the guest followed by a shot of the host.',
      'A shot of the host. A shot of the guest.',
      'A brief shot of the hero precedes a shot of the door.',
      'Use a shot of him and a shot of her.',
      'The shot of Tom is followed by one of Jan.',
      'A close-up of her hand followed by a close-up of her eyes.',
      'A shot of the train follows a close-up of the clock.',
      'A view of the car is followed by a view of the train.',
      'An angle on his face, then an angle on hers.',
      'Use one view of the house and another of the car.',
      'Use two takes and join them together.',
      'A shot from the ceiling and one from the floor.',
      'Use one shot per speaker.',
      'Use different angles for each line.',
      'Each reply gets its own shot.',
      'She lifts the cup. Close-up of her fingers on the rim.',
      'Time jump to the following morning.',
      'Aerial view of the station. Interior wide shot of the hallway.',
      'Overhead angle. Then a side angle of the guest.',
      'Match the action across a splice to the train.',
      'Time skip. The room is empty.',
      'A jump forward in time takes us to the station.',
      'The friends disappear. An hour later, a train arrives.',
      'Two days later, the room is empty.',
      'Three hours pass. Day turns to night.',
      'A week passes. The boy has grown.',
      'Years later. A different hall.',
      'Earlier that morning, she was outside.',
      'Dawn in the next scene.',
      'Scene 2: The station.',
      'The next scene opens in Peru.',
      'Action resumes in a different location.',
      'Back to the previous scene.',
      'Switch locations to a busy street.',
      'Go back in time to tomorrow.',
      'Fast-forward to the station.',
      'A flash forward. The guest is gone.',
      'Flash back to the hall.',
      'Wide shot of the room. Close-up on the key.',
      'Close-up of the key. A wide shot of both friends.',
      'Start in a close-up of Mark. Then a wide view of the hallway.',
      'First an overhead view. Next we see them from a side angle.',
      'The guest stands under a tree. Side angle. Front angle.',
      'Extreme close-up. Medium shot.',
      'Bird\'s-eye view. Worm\'s-eye view.',
      'High angle shot then low angle shot.',
      'Use wide framing for the station. Cutaway on a train.',
      'The host accepts the key. Crossfade. An exterior view shows the friends walking down the street.',
      'Smash to black.',
      'Dip through white.',
      'The picture dissolves. Another room appears.',
      'Cross-fade.',
      'A gentle crossfade brings us into a bright street.',
      'Fade.',
      'Iris out.',
      'Iris-in on the desk.',
      'Dissolve through white.',
      'The picture fades completely to black.',
      'Flash to white.',
      'Jump ahead to dawn at the house.',
      'The scene changes to a dark room.',
      'MATCH TO: a hand on the door.',
      'Abrupt transition.',
      'Use a fade-out between them.',
      'Start on her. Wipe across to him.',
      'Transition into a new setting.',
      'The scene skips forward a week.',
      'The friends leave. A wide exterior replaces the interior.',
      'A smash cut brings us outside.',
      'Switch immediately to the street.',
      'JUMP TO: the exterior.',
      'Smash-cut.',
      'Transition: daylight.',
      'Exterior shot then interior shot.',
      'INT. KITCHEN - DAY. EXT. STREET - NIGHT.',
      'Brief insert of the lock, then back to the guest.',
      'The guest leaves. Dissolve. A street at dawn.',
      'A short insert follows the reply.',
      'An insert: the lock clicks.',
      'The friends leave. FADE OUT: EXT. MAIN STREET.',
      'Then fade in on the guest.',
      'Soft wipe right to a street at dawn.',
      'Fade through black to a street.',
      'Use a brief insert between the lines.',
      'The scene fades out. The street appears.',
      'Alternate between a locked close-up of the key and a locked wide shot of the street.',
      'Alternate shots of the host and guest.',
      'The two views alternate on every line.',
      'A locked close-up of the key followed by a fixed wide shot of the hall.',
      'Go back and forth between the wide shot and the reaction shot.',
      'We see a close-up of the key, then a wide shot of the street.',
      'Juxtapose a reaction shot and a countershot.',
      'Use alternating angles on each reply.',
      'Use alternating coverage of the speakers.',
      'Toggle between the two angles.',
      'Show two shots in succession.',
      'Shot A: The guest holds the key. Shot B: The host opens the door.',
      'Use shot/reverse shot.',
      'Crossfade between the friends and a close-up of the road.',
      'We see three successive setups, each from a different side.',
      'Make a brief montage of her arrival.',
      'Dissolve between two fixed framings.',
      'Use four quick shots.',
      'Use a shot / reverse-shot sequence.',
      'Switch camera angles immediately from camera A on the key to camera B on the hallway.',
      'Show the guest from camera two, then return to the first camera.',
      'A second wide shot shows the door.',
      'From a second camera across the street, show the guest through the window.',
      'Return to camera one for the key.', 'Camera B watches the exit.', 'An alternate camera shows the street.',
      'Switch the camera now to the reverse shot.',
      'After his nod, cut for just a moment to the guest.',
      'The camera cuts in the middle of her sentence to the window.',
      'Splice in a very brief wide shot.',
      'We insert her reaction as he takes the key.',
      'Interleave a reaction shot between replies.',
      'Make a cut to the other street.',
      'The film cuts away to the outside.',
      'The camera cuts when he nods.',
      'A cut takes us to a detail of the key.', 'The cut returns on the cloth.', 'Cut — we are outside.',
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

test('a partial Blender pose stays ordered between camera marks and expires when its sample moves', () => {
  const {combine,preview} = handoff();
  const card = combine();
  card.duration = 6;
  card.moments.splice(1,0,...['She opens her hand.', 'The coin touches his fingers.'].map((visible,i) =>
    ({id:'hand'+i,beatKey:'b0',pictureNeed:'required',visible})));
  const [first,pose,next,end] = card.visual.guideFrames = shotComposition().guides(card);
  const before = momentImageBasis(card,'hand1');
  const positions = () => [...shotComposition().samplePositions(card,144).values()].map(at => Math.ceil(at*143-1e-7) || 0);
  assert.deepEqual(positions(),[0,48,96,143]);
  card.moments[1].atFrame = 120;
  assert.equal(preview().status,'ready');
  assert.deepEqual(positions(),[0,120,132,143]);
  assert.notEqual(momentImageBasis(card,'hand1'),before);
  card.moments[1].atFrame = 142;
  assert.equal(preview().status,'blocked');
  delete card.moments[1].atFrame;
  card.moments.splice(1,0,{id:'reach',beatKey:'b0',visible:'He reaches out.',pictureNeed:'none'});
  assert.deepEqual(positions(),[0,72,108,143]);
  assert.notEqual(momentImageBasis(card,'hand1'),before);
  card.shot.cameraWork = {technique:'camera.follow',cue:'He reaches out.',target:'The hand',path:'Follow the coin.',end:'He holds the coin.'};
  first.cameraAnchor = 'start';
  end.cameraAnchor = 'end';
  pose.cameraAnchor = 'via';
  card.shot.location = {staging:{camera:[{at:0},{at:0.8,guideFrame:2},{at:1}]}};
  assert.deepEqual(positions(),[0,115,129,143]);
  card.moments[3].atFrame = 80;
  assert.throws(positions,/moment_order/);
  delete card.moments[3].atFrame;
  delete pose.cameraAnchor;
  card.visual.guideFrames = [first,{cameraAnchor:'via'},pose,next,end];
  assert.deepEqual(positions(),[0,115,129,136,143]);
});

test('protect the actual reading interval, including overlaps, head and tail trims', () => {
  const {board,combine,preview}=handoff();
  const card=combine();
  card.duration=2;
  assert.ok(preview().findings.some(f=>f.code==='moment_read_review'));
  card.moments[0].readWindow={start:0.1,end:1.5};
  card.moments[1].readWindow={start:1.2,end:2.4};
  assert.throws(()=>checkShotRun(board,1),/moment_read_duration/);
  card.duration=3;
  card.edit={in:0.1,out:2.4};
  assert.equal(preview().status,'ready');
  for (const edit of [{in:0.11,out:2.4},{in:0,out:2.39}]) {
    card.edit=edit;
    assert.throws(()=>checkShotRun(board,1),/moment_read_trim/);
  }
  delete card.edit;
  card.moments[1].readWindow.start=0;
  assert.throws(()=>checkShotRun(board,1),/moment_read_window/);
});

test('preserve recorded inserts, route limits, unknown durations and longer rehearsals',()=>{
  const {board,scene,cards,preview}=handoff();
  cards[1].visual.source='recording';
  checkShotRun(board,1);
  delete cards[1].visual.source;
  cards[1].duration=6;
  cards[1].scene=2;
  cards[1].boundaryBefore.kind='scene_start';
  Object.assign(scene,{place:'Shop',time:'Morning'});
  board.STRUCTURE.scenes.push({...scene,no:2,pictureBeats:scene.pictureBeats.splice(1)});
  board.STRUCTURE.sequences=[{scenes:[1,2]}];
  const timings=[1,2].map(sceneNo=>({sceneNo,status:'fits',maxSeconds:8}));
  checkShotRun(board,1,undefined,timings);
  assert.equal(compositionPreview(board,'seed',1,undefined,timings).status,'ready');
  assert.throws(()=>checkShotRun(board,1),/shot_merge_candidate/);
  cards[1].performance=[{kind:'action',text:'He counts the coins.',durationSeconds:10}];
  checkShotRun(board,1);
  delete cards[1].performance;
  delete cards[1].duration;
  assert.ok(preview().findings.some(f=>f.code==='shot_continuity_review'));
});

test('action prose stays separate from speech, camera annotations and the compiled performance',async()=>{
  const {checkActionDraft,actionDraftIssue,orderedStates,momentSchema}=await import('../dist/shot-composition.js');
  const {scene,combine}=handoff(), shot=combine();
  const [first,last]=shot.moments;
  first.actionCue={response:'He hesitates.'};
  last.actionCue={consequence:'She lets go.'};
  assert.deepEqual(momentSchema.parse(first).actionCue,first.actionCue);
  assert.throws(()=>momentSchema.parse({...first,actionCue:{basisSeconds:14,atSeconds:0,response:'He hesitates.'}}));
  shot.shot.videoDesign={action:'The exchange is hurried.',after:last.actionCue.consequence};
  const draft='The exchange is hurried. She says "He hesitates."';
  shot.narration=[{tts:'He hesitates.'}];
  assert.doesNotThrow(()=>checkActionDraft(shot,scene,draft));
  assert.throws(()=>checkActionDraft(shot,scene,'He hesitates.'),/action_repeated/);
  assert.throws(()=>checkActionDraft(shot,scene,'The road is quiet.'),/shot_prompt_stale/);
  assert.equal(actionDraftIssue(shot,scene,'[Storyboard camera] He hesitates. [/Storyboard camera]\n'+draft),undefined);
  for (const competing of ['0–2s: Run.\n2–5s: Stop.','(0–2s) Run. (2–5s) Stop.', '0:00–0:02, Run.\n0:02–0:05, Stop.'])
    assert.match(actionDraftIssue(shot,scene,competing),/action_timeline_conflict/);
  const sequence=orderedStates(shot);
  assert.doesNotMatch(sequence,/about 10s/);
  const body=draft+'\n'+sequence;
  checkOrderedStates(shot,body);
  assert.throws(()=>checkOrderedStates(shot,body.replace(' He hesitates.','')),/moment_order/);
  assert.throws(()=>checkOrderedStates(shot,body.replace('She lets go.','')),/moment_order/);
  first.actionCue.response='He turns';
  assert.equal(actionDraftIssue(shot,scene,'He turns toward the camera.'),undefined);
});

test('the joined board words name their conflict before a draft exists',async()=>{
  const {composedWordsIssue,checkContinuousPrompt}=await import('../dist/shot-composition.js');
  const {scene,combine}=handoff(), shot=combine();
  const issue=edit=>{const card=structuredClone(shot);edit(card);return composedWordsIssue(scene,card);};
  assert.equal(issue(()=>{}),undefined);
  assert.equal(issue(c=>{c.moments[1].visible='The host turns, facing the camera, no pan, tilt, or zoom.';}),undefined);
  assert.equal(issue(c=>{c.narration=[{tts:'The camera pans left.'}];c.moments[1].visible='He says "The camera pans left."';}),undefined);
  const drift=issue(c=>{c.moments[1].visible='He nods, then the camera pans left to the door.';});
  assert.match(drift,/^scene_camera_conflict: /);
  assert.match(drift,/"camera pans left to the door"/);
  // Each direction is valid alone. Joined, they ask one held run for two setups.
  const close=c=>{c.shot.size='cu';}, wide=c=>{c.shot.videoDesign={continuity:'Keep the wide shot of the counter.'};};
  assert.equal(issue(close),undefined);
  assert.equal(issue(wide),undefined);
  assert.match(issue(c=>{close(c);wide(c);}),/^shot_setup_change: .*"Continuity change: Keep the wide shot of the counter\."/);
  assert.match(issue(c=>{c.shot.size='ws';c.timeline={framing:'Close-up of the coin.'};}),/^shot_framing_conflict: /);
  assert.throws(()=>checkContinuousPrompt('He nods. Cut to the road.',[]),/^Error: shot_setup_change: .*"Cut to the road\."/);
});

test('a mid-move crop travels in the continuous performance even without an illustrated guide', async()=>{
  const {orderedStates,momentSchema,checkContinuousPrompt} = await import('../dist/shot-composition.js');
  const shot={id:'s0001',moments:[
    {id:'a',beatKey:'begin',visible:'The runner enters.',pictureNeed:'opening'},
    momentSchema.parse({id:'b',beatKey:'skip',visible:'Both boots clear the hurdle.',pictureNeed:'none',cameraSize:'fs'}),
    {id:'c',beatKey:'end',visible:'Her expression softens.',pictureNeed:'none'}]};
  const text=orderedStates(shot);
  assert.match(text,/boots clear the hurdle.*full shot.*expression softens/);
  checkContinuousPrompt(text,[]);
  checkOrderedStates(shot,text);
  assert.throws(()=>checkOrderedStates(shot,text.replace('full shot','close-up')),/moment_order/);

  // The compiler names the same landing twice, first in words and then in the authored crop.
  shot.shot={size:'fs',landing:{subject:'Her face',crop:'cu from collarbones to forehead'}};
  shot.moments[0].cameraSize='fs';
  shot.moments[2].cameraSize='cu';
  const move=completeShotDirection(shot,'Opening crop: Full shot. The camera pushes in as she lands.\n'+orderedStates(shot));
  checkContinuousPrompt(move,[]);
  checkOrderedStates(shot,move);
  for(const edit of ['Cut to the audience.', 'Then a wide shot of the finish line.'])
    assert.throws(()=>checkContinuousPrompt(move+' '+edit,[]),/shot_setup_change/);
});

test('a new prop state and padded card lengths cannot split one fixed camera performance',()=>{
  const {scene,cards,board,preview}=handoff();
  const camera={at:0,position:[-2,-2.6,1.56],target:[-0.22,0.04,1.4],lensMm:47};
  for (const [i,c] of cards.entries()) {
    c.duration=8;
    c.edit={continuity:'Approach the cupboard and lift its door.'};
    c.shot.location={id:'kitchen',stateId:c.id+'-start',endStateId:c.id+'-end',
      cameraId:c.id,staging:{camera:[structuredClone(camera)]}};
    c.narration=[{speaker:i?'guest':'host',delivery:'on_screen',tts:'Hello.',spokenSeconds:i?5.5:5.37}];
    c.performance=[{kind:'action',text:'Reach for the door.',withGroup:1},
      {kind:'dialogue',character:c.narration[0].speaker,group:1}];
  }
  const issue=()=>preview().findings.find(f=>f.code==='shot_merge_candidate');
  assert.equal(issue().level,'bad');
  assert.deepEqual(issue().mergePlan,{
    sourceShotIds:['s0001','s0002'],provisional:true,estimatedSeconds:10.87,maxSeconds:14,
    pictures:[{shotId:'s0001',momentId:'m0',beatKey:'b0',role:'opening'},
      {shotId:'s0002',momentId:'m1',beatKey:'b1',role:'guide'}]
  });
  assert.equal(preview().proposalId,null);
  assert.throws(()=>checkShotRun(board,1),/shot_merge_candidate/);
  const location=cards[1].shot.location;
  location.staging.camera[0].lensMm=60;
  assert.equal(issue(),undefined);
  location.staging.camera[0].lensMm=47;
  location.id='hallway';
  assert.equal(issue(),undefined);
  location.id='kitchen';
  cards[1].boundaryBefore.kind='time_cut';
  assert.equal(issue(),undefined);
  cards[1].boundaryBefore.kind='setup_cut';
  cards[1].performance.unshift({kind:'action',text:'Wait at the door.',durationSeconds:4});
  assert.equal(issue(),undefined);
});

import { dialogueBoard } from './workflow-fixture.mjs';
import { sceneTimingContext } from '../dist/timing-check.js';

test('one planned insert keeps both joins, while a required listener keeps only its entrance',()=>{
  const board=dialogueBoard([['A'],['B'],['A']]), [left,mid,end]=board.SCENES;
  const scene=board.STRUCTURE.scenes[0];
  mid.boundaryBefore.kind=end.boundaryBefore.kind='setup_cut';
  mid.shot.cutRole='insert';
  mid.narration[0].delivery='off_screen';
  const first=mid.moments[0];
  first.requiresRead=true;
  first.visible='The ink on the contract date.';
  const joins=()=>shotComposition().sceneIssues(scene,board.SCENES,'en').filter(r=>
    ['shot_merge_candidate','shot_run_review','fragmented_exchange_review'].includes(r.code));
  for (const takes of [false,true]) {
    for (const card of board.SCENES) card.visual.video=takes?{path:card.id+'.mp4'}:undefined;
    assert.deepEqual(joins(),[]);
    const timing=sceneTimingContext(board,'.');
    const preview=compositionPreview(board,'a'.repeat(64),1,undefined,timing.rows,undefined,timing);
    assert.ok(!preview.findings.some(f=>f.code==='shot_merge_candidate'));
  }
  first.requiresRead=false;
  mid.boundaryBefore.reason='The printed date is too small to read beside the faces.';
  assert.deepEqual(joins(),[]);
  mid.boundaryBefore.reason='Show the date.';
  assert.ok(joins().length);
  first.requiresRead=true;
  mid.shot.cutRole='reaction';
  first.visible='Her eyes widen.';
  mid.boundaryBefore.reason='His shoulder hides her face.';
  assert.deepEqual(joins().map(f=>f.where),[end.id]);
  mid.moments.push({id:'ring',visible:'A ring on her thumb.',requiresRead:true});
  assert.deepEqual(joins().map(f=>f.where),[end.id]);
  for (const reason of ['Her smile is hidden by his shoulder.', 'His shoulder is hiding her face.',
    'His shoulder would have hidden her face.', 'A sleeve concealed her eyes.',
    'His shoulder is occluding her smile.', 'The box obstructed her face.',
    'The waving hand was upstaging her expression.', 'The sleeve is blocking her eyes.',
    'Her eyes were being blocked by his sleeve.', 'Her eyes blocked by his sleeve.',
    '앞사람 어깨가 아이의 얼굴을 가린다.', '치켜든 손이 아이의 표정을 가렸다.']) {
    mid.boundaryBefore.reason=reason;
    assert.deepEqual(joins().map(f=>f.where),[end.id],reason);
  }
  for (const reason of ['She waits behind the counter.','Keep the blocking simple.','Nothing is hidden.',
    'Her face is fully visible. The sleeve hides a ring.', 'Her face remains visible while his sleeve hides a ring.',
    'His shoulder is not hiding her face.', 'He would never have hidden her face.',
    '어깨가 얼굴을 가리지 않는다.', '얼굴은 보이고 손이 반지를 가린다.', '그녀의 얼굴을 가리킨다.',
    'His sleeve is hiding a ring below her face.', 'Her face remains visible while his sleeve is blocking a ring.',
    'His face blocked the ring.', 'His face concealed her hand.', 'His sleeve hides the ring below her face.']) {
    mid.boundaryBefore.reason=reason;
    assert.ok(joins().some(f=>f.where===mid.id),reason);
  }
  first.requiresRead=false;
  mid.boundaryBefore.reason='His shoulder hides her face.';
  assert.ok(joins().some(f=>f.where===mid.id));
  mid.shot.cutRole='cutaway';
  assert.equal(shotComposition().protectsVisualJoin(mid,end),false);
  assert.equal(shotComposition().protectsVisualJoin(left,mid),false);
});

test('the whole run must fit and an incompatible third voice cannot claim the middle shot twice',()=>{
  for (const paths of [false,true]) {
    const board=dialogueBoard([['A'],['B'],['C']],paths);
    const context=sceneTimingContext(board,'.');
    const calls=[];
    const tracked={...context,resolveJoin:cards=>{
      calls.push(cards.map(c=>c.id));
      return context.resolveJoin(cards);
    }};
    const result=compositionPreview(board,'hash',1,undefined,context.rows,undefined,tracked);
    const merges=result.findings.filter(f=>f.code==='shot_merge_candidate');
    assert.equal(merges.length,1);
    assert.equal(merges[0].level,'bad');
    assert.equal(merges[0].shotId,paths?'s0002':'s0001');
    if (!paths) assert.deepEqual(merges[0].mergePlan.sourceShotIds,['s0001','s0002']);
    assert.ok(calls.some(ids=>ids.join()===board.SCENES.map(c=>c.id).join()));
    assert.ok(!result.findings.some(f=>f.code==='fragmented_exchange_review'));
    assert.throws(()=>checkShotRun(board,1,undefined,context.rows,false,tracked),/shot_merge_candidate/);
  }
});

test('partial capacity preserves the editorial gate and the notice stays outside execution',()=>{
  const board=dialogueBoard();
  const {SCENES:cards}=board, scene=board.STRUCTURE.scenes[0];
  const rows=cards.map(c=>({sceneNo:1,shotIds:[c.id],maxSeconds:14,tool:'same'}));
  const check=()=>compositionPreview(board,'hash',1,undefined,rows);
  const merge=()=>check().findings.find(f=>f.code==='shot_merge_candidate');
  const notice=()=>check().findings.filter(f=>f.code==='cut_capacity_unverified');
  assert.equal(merge().mergePlan.provisional,true);
  assert.equal(notice().length,1);
  assert.ok(!shotComposition().sceneIssues(scene,cards,'en',false,rows).some(r=>r.code==='cut_capacity_unverified'));
  const policy={mode:'physical',limit:2};
  rows[0].joinVoice=policy;
  rows[1].joinVoice={mode:'external',limit:0};
  assert.equal(merge().level,'bad');
  assert.equal(notice().length,1);
  rows[1].joinVoice=policy;
  assert.equal(merge(),undefined);
  rows[1].shotIds=['stale'];
  assert.equal(merge().level,'bad');
  assert.equal(notice().length,1);
  rows[1].shotIds=[cards[1].id];
  rows[1].tool='other';
  rows[1].joinVoice={mode:'external',limit:0};
  assert.equal(merge(),undefined);
  const join=resolveJoin=>shotComposition().joinAssessment(cards,rows,{rows,resolveJoin});
  const exact={shotIds:cards.map(c=>c.id),tool:'combined',status:'verified',operation:'reference',fps:24,maxSeconds:10};
  assert.equal(join(()=>({...exact,joinVoice:policy})).limit,0);
  assert.equal(join(()=>({...exact,joinVoice:{...policy,limit:3}})).limit,10);
  assert.equal(join(()=>({...exact,operation:undefined})).limit,0);
  assert.equal(join(()=>({...exact,status:'unknown'})).limit,0);
  rows[1].engine='wan'; rows[0].engine='veo';
  assert.equal(join(()=>exact).limit,0);
});
