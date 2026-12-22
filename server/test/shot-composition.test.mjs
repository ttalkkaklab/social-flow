import assert from 'node:assert/strict';
import {test} from 'node:test';
import {shotComposition, compositionPreview, checkShotRun, withMomentGuides,
  bindShotDraft, completeShotDirection, guideHeading, checkOrderedStates} from '../dist/shot-composition.js';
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

test('quoted action and visible lettering stay distinct even inside nested dialogue', () => {
  const line = 'They say "go." The guest reaches for the key. The suitcase stays.';
  const action = 'The guest reaches for the key.', after = 'The suitcase stays.';
  const sign = 'The sign reads "Open".';
  const card = {id:'s0001',narration:[{tts:line}],shot:{videoDesign:{action,after}},
    moments:[{id:'m1',visible:sign},{id:'m2',visible:action}]};
  const spoken = 'Host: "' + line + '"';
  const draft = guideHeading + sign + '\n' + spoken;
  assert.throws(() => checkOrderedStates(card,draft),/moment_order/);
  const complete = completeShotDirection(card,draft);
  assert.equal(complete,draft + '\nAction: ' + action + '\nEnd on ' + after);
  checkOrderedStates(card,complete);
  assert.throws(() => checkOrderedStates(card,complete.replace('"Open"','"Closed"')),/moment_order/);
  card.shot.videoDesign = {action:sign};
  assert.equal(completeShotDirection(card,draft),draft);
  assert.equal(completeShotDirection(card,draft.replace('"Open"','"Closed"')).split('\n').at(-1),'Action: ' + sign);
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
  for (const action of ['The panel reads “Frame 36”.', 'They wait for three seconds.', 'The second image shows the door.'])
    assert.equal(shotComposition().timedPictureDirection(action),false,action);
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

test('a shared location and continuous time use one prompt across a scene boundary at exactly 14s',()=>{
  const {board,scene,cards,preview}=handoff();
  const next={...scene,no:2,place:'Shop',time:'Morning',pictureBeats:scene.pictureBeats.splice(1)};
  board.STRUCTURE.scenes.push(next);
  board.STRUCTURE.sequences=[{scenes:[1,2]}];
  cards[1].scene=2;
  cards[1].boundaryBefore.kind='scene_start';
  assert.ok(preview().findings.some(f=>f.code==='shot_continuity_review'));
  Object.assign(scene,{place:'Shop',time:'Morning'});
  assert.equal(preview().status,'blocked');
  for(const n of [1,2]) assert.throws(()=>checkShotRun(board,n),/shot_merge_candidate/);
  cards[1].boundaryBefore.keepCutReason='The counter hides the second signature.';
  checkShotRun(board,2);
  delete cards[1].boundaryBefore.keepCutReason;
  cards[1].duration+=1/24;
  checkShotRun(board,1);
  cards[1].duration=8;
  next.time='Evening';
  checkShotRun(board,1);
  next.time='Morning';
  next.place='Station';
  checkShotRun(board,2);
});

test('readable cues need a full frame on the actual timeline even when rehearsal runs longer',()=>{
  const {board,combine}=handoff();
  const shot=combine();
  shot.timeline={startFrame:0,endFrame:24};
  shot.duration=1;
  shot.performance=[{kind:'action',text:'She opens the envelope.',durationSeconds:4}];
  shot.moments[0].readWindow={start:0,end:3};
  assert.throws(()=>checkShotRun(board,1),/moment_read_duration/);
  shot.moments[0].readWindow.end=0.001;
  assert.throws(()=>checkShotRun(board,1),/moment_read_window/);
  shot.moments[0].readWindow.end=1;
  checkShotRun(board,1);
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

test('a short provider ceiling also preserves an in-scene duration cut',()=>{
  const {board,cards}=handoff();
  cards[1].duration=6;
  cards[1].boundaryBefore.kind='duration_cut';
  const timings=cards.map(s=>({sceneNo:1,shotIds:[s.id],maxSeconds:8,status:'fits'}));
  checkShotRun(board,1,undefined,timings);
  assert.equal(compositionPreview(board,'scope',1,undefined,timings).status,'ready');
  assert.throws(()=>checkShotRun(board,1,undefined,[{sceneNo:1,shotIds:['elsewhere'],maxSeconds:8}]),/shot_merge_candidate/);
});

test('the same action decision blocks preview and execution even on an alternate run',()=>{
  const {board,scene,combine,preview}=handoff();
  const card=combine();
  card.videoDirection={prompt:'The runner knocks the giant down.'};
  assert.ok(preview().findings.some(f=>f.code==='action_decision_required'));
  assert.throws(()=>checkShotRun(board,1),/action_decision_required/);
  scene.videoDirection.stagedAction=true;
  assert.throws(()=>checkShotRun(board,1),/action_exchange_required/);
  delete card.videoDirection;
  delete scene.videoDirection.stagedAction;
  const split=handoff();
  split.scene.videoDirection.stagedAction=true;
  split.scene.pictureBeats=['a','b','c'].map((k,i)=>({key:k,setupId:'road',opening:'Beat '+k,summary:'Beat '+k,action:{exchange:'clash',phase:['start','change','reaction'][i]}}));
  split.cards.splice(0,2,
    withMomentGuides({id:'s0001',scene:1,type:'points',duration:4,shot:{cameraWork:{technique:'camera.static',reason:'Hold on first exchange.'}},boundaryBefore:{kind:'scene_start',reason:'Open exchange.'},moments:[{id:'m0',beatKey:'a',visible:'Swing starts.',pictureNeed:'opening'},{id:'m1',beatKey:'b',visible:'Blades clash and rebound.',pictureNeed:'required'}]}),
    withMomentGuides({id:'s0002',scene:1,type:'points',duration:4,shot:{cameraWork:{technique:'camera.static',reason:'Hold on landing.'}},boundaryBefore:{kind:'setup_cut',reason:'Cut on rebound.'},moments:[{id:'m2',beatKey:'c',visible:'Giant drops to knees.',pictureNeed:'opening'}]}));
  assert.throws(()=>checkShotRun(split.board,1),/shot_merge_candidate/);
  split.cards[1].boundaryBefore.kind='editorial_cut';
  checkShotRun(split.board,1);
  board.STORY.actionDecisionVersion=1;
  assert.equal(preview().status,'blocked');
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

test('advisory shift and insert hints preserve warn severity without blocking ready or changing proposalId, and justified short cuts pass', () => {
  const { board, cards, scene } = handoff();
  const baseBoard = {
    ...board,
    SCENES: [
      withMomentGuides({
        ...cards[0],
        duration: 4,
        shot: {
          ...cards[0].shot,
          feel: '설렘에서 충격',
          info: '팔찌가 사라진 손목을 본다',
          size: 'mfs',
          why: 'Establish the hallway.',
          cameraWork: { technique: 'camera.static', reason: 'Hold on hallway.' },
        },
      }),
      withMomentGuides({
        ...cards[1],
        duration: 4,
        boundaryBefore: { kind: 'editorial_cut', reason: 'Cut to wrist insert showing the missing bracelet.' },
        shot: {
          ...cards[1].shot,
          feel: '충격',
          info: '팔찌가 풀린 손목',
          size: 'cu',
          cutRole: 'insert',
          why: 'Make the clasp readable.',
          cameraWork: { technique: 'camera.static', reason: 'Hold on clasp.' },
        },
        visual: { camera: { view: { mode: 'front', subject: 'Wrist and missing bracelet', crop: 'Tight CU on wrist and clasp', reason: 'Show bracelet.' } } },
      }),
    ],
  };
  const sha = 'a'.repeat(64);
  const res = compositionPreview(baseBoard, sha, scene.no);
  assert.equal(res.status, 'ready');
  assert.ok(res.proposalId);
  const shiftFinding = res.findings.find(f => f.code === 'emotion_shift_cut_review');
  const insertFinding = res.findings.find(f => f.code === 'insert_cut_review');
  assert.equal(shiftFinding?.level, 'warn');
  assert.equal(insertFinding?.level, 'warn');
  assert.ok(!res.findings.some(f => f.code === 'shot_merge_candidate'));

  // A justified setup_cut with keepCutReason for a short reaction cut also passes without shot_merge_candidate.
  baseBoard.SCENES[1].boundaryBefore = { kind: 'setup_cut', reason: 'Reaction setup.', keepCutReason: 'Holding wide hides the wrist detail.' };
  baseBoard.SCENES[1].shot.cutRole = 'reaction';
  const setupRes = compositionPreview(baseBoard, sha, scene.no);
  assert.equal(setupRes.status, 'ready');
  assert.ok(!setupRes.findings.some(f => f.code === 'shot_merge_candidate'));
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

test('rehearsal groups changing pictures under a continuous voice without rewriting timed calls', () => {
  const {board,scene,cards} = handoff();
  for (const [i,c] of cards.entries()) {
    c.duration = 8;
    c.narration = [{speaker:'host',delivery:'off_screen',tts:'News.',spokenSeconds:7}];
    c.shot.location = {id:'studio',stateId:'picture-'+i};
  }
  const runs = timings => compositionPreview(board,'hash',1,undefined,timings).findings
    .filter(f=>f.code==='shot_run_review');
  cards[0].narration[0].delivery = 'on_screen';
  assert.equal(runs().length,1);
  assert.deepEqual(cards.map(c=>c.duration),[8,8]);
  assert.equal(runs([{sceneNo:1,maxSeconds:12}]).length,0);
  const right = cards[1];
  right.narration[0].acting = {tailOutSeconds:0.04};
  assert.equal(runs().length,0);
  delete right.narration[0].acting;
  right.narration[0].speaker = 'guest';
  assert.equal(runs().length,0);
  right.narration[0].speaker = 'host';
  right.boundaryBefore.kind = 'time_cut';
  assert.equal(runs().length,0);
  right.boundaryBefore.kind = 'setup_cut';
  right.boundaryBefore.keepCutReason = 'The audience needs a separate close view.';
  assert.equal(runs().length,0);
});

test('one report keeps six pictures in order across three bounded runs', () => {
  const {scene,cards}=handoff();
  const report=Array.from({length:6},(_,i)=>({...cards[1],id:'p'+i,duration:8,
    shot:{location:{id:'studio',stateId:'picture-'+i}},
    narration:[{speaker:'host',delivery:i===0 || i===5 ? 'on_screen':'off_screen',tts:'News.',spokenSeconds:6}]}));
  const groups=()=>video.moments.sceneIssues(scene,report,'en').filter(f=>f.code==='shot_run_review').map(f=>f.ids);
  assert.deepEqual(groups(),[['p0','p1'],['p2','p3'],['p4','p5']]);
  report[1].moments=[{...report[1].moments[0],requiresRead:true}];
  assert.deepEqual(groups(),[['p2','p3'],['p4','p5']]);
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
    sourceShotIds:['s0001','s0002'],estimatedSeconds:10.87,maxSeconds:14,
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

test('an earlier presenter cutaway cannot hide a required camera join',()=>{
  const {scene,cards}=handoff();
  const report=['other','desk','desk'].map((cameraId,i)=>({...cards[1],id:'r'+i,duration:8,
    shot:{location:{id:'studio',stateId:'day',cameraId}},
    narration:[{speaker:'host',delivery:'off_screen',tts:'Report.',spokenSeconds:5}]}));
  scene.pictureBeats=[];
  const issues=video.moments.sceneIssues(scene,report,'en');
  assert.deepEqual(issues.find(f=>f.code==='shot_merge_candidate').ids,['r1','r2']);
});

test('a shared room alone does not escalate a presenter review for two distinct cameras',()=>{
  const {cards,preview}=handoff();
  for (const [i,c] of cards.entries()) {
    c.duration=5;
    c.shot.location={id:'lab',stateId:'day',cameraId:i?'macro':'wide'};
    c.narration=[{speaker:'host',delivery:'voiceover',tts:'Report.',spokenSeconds:5}];
  }
  const result=preview();
  assert.equal(result.status,'ready');
  assert.equal(result.findings.find(f=>f.code==='shot_run_review').level,'warn');
  assert.ok(!result.findings.some(f=>f.code==='shot_merge_candidate'));
});

test('fragmented micro-cuts, uniform average guesses and route-ceiling overruns surface at composition preview while preserving visual-constraint cuts', () => {
  const scene = {
    no: 1,
    place: 'Office',
    time: 'Day',
    render: { mode: 'generated_video' },
    videoDirection: { fps: 24, stagedAction: false },
    pictureBeats: ['b0', 'b1', 'b2', 'b3', 'b4'].map(key => ({ key, opening: 'Beat ' + key, summary: 'Beat ' + key })),
  };
  const makeCard = (i, extra = {}) => withMomentGuides({
    id: 's000' + (i + 1),
    scene: 1,
    place: 'Office',
    type: 'points',
    shot: {
      feel: '긴장',
      info: '계약서 확인 ' + i,
      size: 'ms',
      angle: 'eye',
      why: 'Hold desk.',
      cameraWork: { technique: 'camera.static', reason: 'Hold office desk.' },
      ...extra.shot,
    },
    boundaryBefore: {
      kind: i === 0 ? 'scene_start' : 'editorial_cut',
      reason: ['Open office', 'Show paper', 'Show startled face', 'Show bystander', 'Read printed date'][i],
      ...extra.boundaryBefore,
    },
    moments: [{ id: 'm' + i, beatKey: 'b' + i, visible: 'Action ' + i, pictureNeed: 'opening', ...extra.moment }],
    ...extra.card,
  });

  // 1. Uniform guessed durations without dialogue or timed actions emit uniform_duration_guess + fragmented_exchange_review.
  const guessedCards = Array.from({ length: 4 }, (_, i) => makeCard(i, { card: { duration: 3 } }));
  const guessedBoard = { STORY: { shotVideoVersion: 2, language: 'ko' }, STRUCTURE: { scenes: [scene] }, SCENES: guessedCards };
  const guessedPreview = compositionPreview(guessedBoard, 'a'.repeat(64), 1, undefined,
    [{ sceneNo: 1, status: 'not_verified', maxSeconds: null }]);
  assert.equal(guessedPreview.routeTiming.status, 'unverified');
  assert.ok(guessedPreview.findings.some(f => f.code === 'route_limit_unverified'));
  assert.ok(guessedPreview.findings.some(f => f.code === 'uniform_duration_guess'));
  assert.ok(guessedPreview.findings.some(f => f.code === 'fragmented_exchange_review'));

  // 2. Justified micro-legibility insert (printed date illegible in two-shot) breaks fragmentation cleanly, and shorter 8s route ceiling blocks a 10s shot.
  const spokenCards = [
    makeCard(0, { card: { narration: [{ speaker: 'a', tts: '계약서 발효 날짜 다시 확인했어요?', delivery: 'on_screen' }] } }),
    makeCard(1, {
      shot: { cutRole: 'insert', size: 'ecu', why: 'Printed date text is illegible in the two-shot.' },
      boundaryBefore: { kind: 'editorial_cut', reason: 'Isolate printed date.', keepCutReason: 'Small printed date is illegible in the wider two-shot.' },
      moment: { requiresRead: true, readWindow: { start: 0, end: 1.5 } },
      card: { duration: 2 },
    }),
    makeCard(2, {
      boundaryBefore: { kind: 'setup_cut', reason: 'Return to desk.', keepCutReason: 'Return from macro insert to show both faces obscured by the close crop.' },
      card: { duration: 10 },
    }),
  ];
  const routeBoard = { STORY: { shotVideoVersion: 2, language: 'ko' }, STRUCTURE: { scenes: [scene] }, SCENES: spokenCards };
  const routePreview = compositionPreview(routeBoard, 'b'.repeat(64), 1, undefined,
    spokenCards.map(c => ({ sceneNo: 1, shotIds: [c.id], status: 'fits', maxSeconds: 8, engine: 'veo', model: 'veo-3.1' })));
  assert.equal(routePreview.routeTiming.status, 'verified');
  assert.equal(routePreview.routeTiming.effectiveMaxSeconds, 8);
  assert.ok(!routePreview.findings.some(f => f.code === 'fragmented_exchange_review'));
  assert.equal(routePreview.status, 'blocked');
  assert.ok(routePreview.findings.some(f => f.code === 'shot_over_route_limit' && f.shotId === 's0003'));
});
