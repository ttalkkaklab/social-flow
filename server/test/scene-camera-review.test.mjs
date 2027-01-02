import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { intentKey } from '../dist/viewer-intent.js';
import { compositionPreview } from '../dist/shot-composition.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compactCameraPacket, assertCameraPrompt, cameraBlockers, cameraReadinessSnapshot, cameraReviewPacket, cameraStatusSummary, evaluateSceneCameraReadiness, recordSceneCameraReview as recordReading, requireSceneCameraReviews, unplacedLettering } from '../dist/scene-camera-review.js';
import { cameraMoveWords, withSceneCamera } from '../dist/video-prompt.js';
import { attended } from './workflow-fixture.mjs';

const recordSceneCameraReview = (episode,board,sceneNo,revision,review,...rest) => recordReading(episode,board,sceneNo,revision,attended(review),...rest);

test('a ready verdict needs an actual camera decision for each shot, including later parts', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-coverage-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  const scene = {no:1,directionDefaults:{cameraPolicy:'The courier follows the cart.'},
    parts:[{from:'gate',videoDirection:{camera:'Dolly in on the raised seal.'}}]};
  const board = {STORY:{shotBoundaryVersion:1}, STRUCTURE:{scenes:[scene]}, SCENES:[
    {id:'cart',scene:1},{id:'gate',scene:1},
  ]};
  const save=()=>writeFileSync(join(episode,'storyboard/scenes.js'),'window.SCENES = '+JSON.stringify(board.SCENES)+';');
  save();
  const packet=()=>cameraReviewPacket(episode,board,1);
  const assessment=id=>({shotIds:[id],observation:'The seal faces the courier.',alternative:'Track her hand.',reason:'Let the seal remain readable.'});
  const review={reviewer:'Second director',independent:true,verdict:'ready',assessments:['cart','gate'].map(assessment)};
  const record=()=>recordSceneCameraReview(episode,board,1,packet().revision,review);
  assert.deepEqual(packet().cameraCoverage,{unresolvedShotIds:['cart'],allowsModelDiscretion:false});
  assert.throws(record,/camera_review_direction_missing.*cart/);
  review.assessments[0].modelDiscretion=true;
  assert.throws(record,/camera_review_discretion_scope/);
  delete review.assessments[0].modelDiscretion;
  scene.directionDefaults.camera='camera.static';
  save();
  assert.deepEqual(packet().cameraCoverage.unresolvedShotIds,[]);
  record();
  assert.match(cameraMoveWords(withSceneCamera(board.SCENES[0],[scene]).visual.camera),/holds a static frame/i);
  delete scene.directionDefaults.camera;
  delete board.STORY.shotBoundaryVersion;
  save();
  assert.throws(record,/camera_review_direction_missing/);
  review.assessments[0].modelDiscretion=true;
  review.assessments[0].shotIds.push('gate');
  assert.throws(record,/camera_review_discretion_scope/);
  review.assessments[0].shotIds.pop();
  record();
  assert.equal(packet().status,'ready');
  board.STORY.shotBoundaryVersion=1;
  assert.equal(packet().status,'stale');
});

test('on a shot-video board a ready verdict needs each shot\'s own camera work, whatever the scene policy says', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-shot-video-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  // No shotBoundaryVersion: a scene board of this age may leave a shot to the model. A shot-video board never does.
  const board = {STORY:{shotVideoVersion:1}, STRUCTURE:{scenes:[{no:1,directionDefaults:{cameraPolicy:'Dolly in on the raised seal.'}}]}, SCENES:[
    {id:'cart',scene:1,shot:{cameraWork:{technique:'camera.static',reason:'The cart waits at the gate.'},videoDesign:{before:'The cart stands.',action:'The camera glides forward as the courier climbs down.',after:'She stands.'}}},
    {id:'gate',scene:1,shot:{}},
  ]};
  writeFileSync(join(episode,'storyboard/scenes.js'),'window.SCENES = '+JSON.stringify(board.SCENES)+';');
  const packet=()=>cameraReviewPacket(episode,board,1);
  const review={reviewer:'Second director',independent:true,verdict:'ready',assessments:['cart','gate'].map(id=>({shotIds:[id],
    observation:'The seal faces the courier.',alternative:'Track her hand.',reason:'Let the seal remain readable.'}))};
  const record=()=>recordSceneCameraReview(episode,board,1,packet().revision,review);
  assert.deepEqual(packet().cameraCoverage.unresolvedShotIds,['gate']);
  assert.equal(packet().cameraCoverage.allowsModelDiscretion,false);
  assert.deepEqual(packet().shots.map(shot=>shot.cameraWork?.technique),['camera.static',undefined]);
  board.SCENES[1].shot.cameraWork={technique:'camera.static',reason:'The seal is read.'};
  // The held shot's own action moves the camera: its words are read against its camera work.
  assert.throws(record,/scene_camera_conflict: cart/);
  board.SCENES[0].shot.videoDesign.action='The courier climbs down.';
  record();
  delete board.SCENES[1].shot.cameraWork;
  assert.throws(record,/camera_review_direction_missing: state the camera work of gate with shot_icons move/);
  review.assessments[1].modelDiscretion=true;
  assert.throws(record,/camera_review_discretion_scope/);
});

test('each scene needs a challenge and a rechecked correction; other scenes and new prompt wording keep the receipt', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-review-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  const board = {STRUCTURE:{scenes:[{no:1,videoDirection:{}},{no:2}]}, SCENES:[
    {id:'s1',scene:1,visual:{camera:{movement:'static'}}}, {id:'s2',scene:2,visual:{camera:{movement:'static'}}},
  ]};
  const save=()=>writeFileSync(join(episode,'storyboard/scenes.js'),'window.SCENES = '+JSON.stringify(board.SCENES)+';');
  save();
  const prepare=()=>cameraReviewPacket(episode,board,1);
  const review={independent:true,reviewer:'Guest reader',verdict:'needs_changes',assessments:[{shotIds:['s1'],
    observation:'The tower already appears above the cart.',alternative:'Follow the wheel under the low arch.',
    reason:'The axle is a visible cue for the threshold.'}]};
  const initial=prepare();
  recordSceneCameraReview(episode,board,1,initial.revision,review);
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]), /needs_changes/);
  const accepted={...review,verdict:'ready'};
  assert.throws(()=>recordSceneCameraReview(episode,board,1,initial.revision,accepted), /unresolved/);
  board.SCENES[0].visual.camera.movement='truck parallel to the subject';
  save();
  assert.equal(prepare().status,'stale');
  assert.throws(()=>recordSceneCameraReview(episode,board,1,initial.revision,accepted), /stale/);
  assert.throws(()=>recordSceneCameraReview(episode,board,1,prepare().revision,accepted), /resolution_required/);
  recordSceneCameraReview(episode,board,1,prepare().revision,{...accepted,corrections:'The wheel now motivates the change of camera position.'});
  board.STRUCTURE.scenes[0].videoDirection.prompt='Track alongside the wheel.';
  board.SCENES[1].visual.camera.movement='tilt down';
  save();
  requireSceneCameraReviews(episode,board,[1]);
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1,2]), /scene 2 is missing/);
  board.SCENES[0].visual.guideFrames=[{picture:'The wheel clears the arch.'}];
  save();
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]), /stale/);
});


test('a replacement of reviewed picture content, path or removal stales the receipt while a first generated picture can fill an empty slot', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-pictures-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  const folder = join(episode,'storyboard');
  mkdirSync(folder);
  const camera = {movement:'static'};
  const card = {id:'gate',scene:1,visual:{camera,frames:{start:'opening.png'},guideFrames:[{picture:'The gate opens.',path:'opening.png'}]}};
  card.visual.references=[{id:'landing',role:'composition',use:'video',path:'opening.png'}];
  const scene = {no:1,videoDirection:{referenceContinuity:{closingReference:'landing'}}};
  const board = {SCENES:[card],STRUCTURE:{scenes:[scene]}}, prepare = () => cameraReviewPacket(episode,board,1);
  writeFileSync(join(folder,'scenes.js'),'window.SCENES=[]');
  writeFileSync(join(folder,'opening.png'),'first composition');
  const review = {reviewer:'Independent reader',independent:true,verdict:'ready',assessments:[
    {shotIds:['gate'],observation:'The arch frames the opening.',alternative:'A dolly forward crosses the arch.',
      reason:'Hold here to see the cart and gate move independently.'}]};
  recordSceneCameraReview(episode,board,1,prepare().revision,review);
  card.visual.references.push({id:'new-angle',role:'composition',use:'both',path:'opening.png'});
  assert.equal(prepare().status,'stale');
  card.visual.references.pop();
  card.visual.references[0].path='earlier-shot.png';
  assert.equal(prepare().status,'stale');
  card.visual.references[0].path='opening.png';
  scene.videoDirection.referenceContinuity.closingReference='earlier-shot';
  assert.equal(prepare().status,'stale');
  scene.videoDirection.referenceContinuity.closingReference='landing';
  card.visual.frames.end='new.png';
  assert.equal(prepare().status,'ready');
  card.visual.guideFrames[0].path='replacement.png';
  assert.equal(prepare().status,'stale');
  card.visual.guideFrames[0].path='opening.png';
  writeFileSync(join(folder,'opening.png'),'second composition');
  assert.equal(prepare().status,'stale');
  writeFileSync(join(folder,'opening.png'),'first composition');
  assert.equal(prepare().status,'ready');
  delete card.visual.frames.start;
  assert.equal(prepare().status,'stale');
});

test('binding a picture of the current planned opening keeps the receipt; a picture of another opening stales it', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-binding-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  writeFileSync(join(episode,'storyboard','scenes.js'),'window.SCENES=[]');
  const opening = 'The gate stands shut under the arch.';
  const card = {id:'gate',scene:1,pictureBeat:'shut',visual:{camera:{movement:'static'}}};
  const board = {SCENES:[card],STRUCTURE:{scenes:[{no:1,pictureBeats:[{key:'shut',summary:'문이 닫혀 있다',opening}]}]}};
  const prepare = () => cameraReviewPacket(episode,board,1);
  recordSceneCameraReview(episode,board,1,prepare().revision,{reviewer:'Independent reader',independent:true,verdict:'ready',
    assessments:[{shotIds:['gate'],observation:'The arch frames the gate.',alternative:'A push toward the gate.',reason:'Hold to show the gate.'}]});
  card.referenceImage = 'images/gate-v1.png';
  card.pictureSources = {shot_reference:{image:'images/gate-v1.png',opening}};
  assert.equal(prepare().status,'ready');
  card.pictureSources.shot_reference.opening = 'The gate stands open.';
  assert.equal(prepare().status,'stale');
});

test('the outgoing review follows the next opening and shows the separate part edit', t => {
  const episode = mkdtempSync(join(tmpdir(),'camera-join-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  const folder = join(episode,'storyboard');
  mkdirSync(folder);
  const board = {STRUCTURE:{sequences:[{scenes:[4,2]}],scenes:[
    {no:4,parts:[{from:'b',entryTransition:{transition:'push:l2r',reason:'Follow the cart.'}}],exitTransition:{transition:'dip',reason:'Night.'}},
    {no:2,exitTransition:{transition:'end'}},
  ]},SCENES:[{id:'a',scene:4},{id:'b',scene:4,summary:'The gate closes.'},
    {id:'c',scene:2,summary:'The empty gate.',referenceImage:'gate.png',visual:{bg:'gate.png',
      references:[{role:'composition',use:'both',id:'arch',path:'gate.png'}]}},{id:'d',scene:2}]};
  writeFileSync(join(folder,'gate.png'),'first picture');
  const prepare = () => cameraReviewPacket(episode,board,4);
  const packet = prepare();
  assert.equal(packet.sceneEdit.incoming.shotId,'c');
  assert.equal(packet.sceneEdit.partJoins[0].edit.transition,'push:l2r');
  board.SCENES[3].summary='Much later.';
  assert.equal(prepare().revision,packet.revision);
  board.SCENES[2].summary='The guard opens the gate.';
  assert.notEqual(prepare().directionRevision,packet.directionRevision);
  const guides = board.SCENES[2].visual.guideFrames = [
    {triggers:['reaction'],picture:'A late reaction.'},
    {triggers:['opening'],picture:'The courier at screen left.'}];
  const emptyGuide = prepare();
  guides[1].path='gate.png';
  assert.equal(prepare().directionRevision,emptyGuide.directionRevision);
  const left = prepare();
  assert.equal(left.sceneEdit.incoming.picture,guides[1].picture);
  guides[1].picture='The courier at screen right.';
  assert.notEqual(prepare().directionRevision,left.directionRevision);
  const next = board.STRUCTURE.scenes[1];
  next.pictureBeats=[{key:'courier',opening:'The courier faces left.'},{key:'later',opening:'A bolt slides.'}];
  board.SCENES[2].pictureBeat='courier';
  const bound = prepare();
  assert.equal(bound.sceneEdit.incoming.picture,next.pictureBeats[0].opening);
  next.pictureBeats[1].opening='A bolt slides back.';
  assert.equal(prepare().directionRevision,bound.directionRevision);
  next.pictureBeats[0].opening='The courier faces right.';
  assert.notEqual(prepare().directionRevision,bound.directionRevision);
  assert.equal(prepare().sceneEdit.incoming.picture,next.pictureBeats[0].opening);
  const facingRight = prepare();
  board.SCENES[2].visual.props=[{id:'lantern'}];
  assert.notEqual(prepare().directionRevision,facingRight.directionRevision);
  writeFileSync(join(folder,'gate.png'),'second picture');
  assert.notEqual(prepare().pictures['next-shot-guide-1'].sha256,left.pictures['next-shot-guide-1'].sha256);
  for (const slot of ['next-shot-reference','next-shot-start','next-shot-composition-arch'])
    assert.notEqual(prepare().pictures[slot].sha256,packet.pictures[slot].sha256);
});

test('words a shot declares as visible are lettering only inside the board sentence that quotes them', () => {
  const scene = {no:1,directionDefaults:{}};
  const forms = 'The next pane slides in and forms "레어 아이템".', pokes = 'He pokes the gold words "처음 한 번만" with a fingertip.';
  const card = {id:'s0001',narration:[{tts:'와, 처음 한 번만?'}],moments:[{id:'a',visible:pokes}],
    shot:{cameraWork:{technique:'camera.static'},videoDesign:{before:'The lamp flashes and shows "멈춤"',action:forms,after:'"닫힘" glows on the plate.'}}};
  const prompt = 'The lamp flashes and shows "멈춤". ' + forms + ' Then ' + pokes + '\nHe says "와, 처음 한 번만?"';
  const check = text => assertCameraPrompt(scene,[card],text);
  assert.deepEqual(unplacedLettering(card),{camera:[],action:['멈춤','레어 아이템','처음 한 번만']});
  assert.throws(()=>check(prompt),/scene_camera_speech.*visibleText/);
  card.shot.visibleText = ['레어 아이템'];
  assert.throws(()=>check(prompt),/scene_camera_speech/);
  card.shot.visibleText = ['레어 아이템','처음 한 번만','닫힘','멈춤'];
  check(prompt);
  for (const edited of [prompt + '\nA guard says "레어 아이템"', prompt + '\nHe reads it aloud: "처음 한 번만"',
    prompt.replace('forms','whispers'), prompt.replace(' with a fingertip',' into the phone'), prompt.replace('He says "와, 처음 한 번만?"','')]) assert.throws(()=>check(edited),/scene_camera_speech/,edited);
  card.shot.cameraWork.end = 'The pane at eye level, marked "레어 아이템".';
  assert.deepEqual(unplacedLettering(card).camera,['레어 아이템']);
});

test('scene camera prompts keep the move in its setup, separate lettering from speech and preserve ordered turns', () => {
  const scene = {no:1,directionDefaults:{cameraMoves:[{pictureBeat:'tray',technique:'camera.follow',
    cue:'Mina takes a step.',target:'Mina',path:'Past the pillar.',end:'The key in the tray.'}]}};
  const cards = [{id:'hook'},{id:'tray',pictureBeat:'tray',narration:[{tts:'Past the pillar.'}]},{id:'answer',narration:[{tts:'Here it is.'}]}];
  const prompt = '[Shot 1] The label reads "Keys".\n[Shot 2] Follow Mina to the tray. Mina says “Past the pillar.”\n[Shot 3] Ari replies 「Here it is.」';
  const check = text => assertCameraPrompt(scene,cards,text);
  check(prompt);
  check(prompt.replace('Mina says','Mina pockets the key and says'));
  check(prompt.replace('The label reads "Keys".','The panel has two lines, “Keys”, then “Here it is.”.'));
  assert.throws(()=>check(prompt.replace('The label reads "Keys".','The panel has two lines, “Keys”, “Doors”. A guest says “Wait!”')),/scene_camera_speech/);
  cards[1].visual = {guideFrames:[{cameraAnchor:'end'}]};
  assert.throws(()=>check(prompt.replace('Ari replies','Open on {tray-guide-1.image}. Ari replies')), /scene_camera_anchor_owner/);
  assert.throws(()=>check(prompt.replace('[Shot 3]', 'Mina adds "Look again."\n[Shot 3]')), /scene_camera_speech/);
  assert.throws(()=>check('Mina says "Past the pillar."\n'+prompt), /scene_camera_speech/);
  assert.throws(()=>check(prompt.replace('Follow Mina to the tray.', 'Remain fixed on Mina.')), /scene_camera_conflict/);
  assert.throws(()=>check(prompt.replace('Follow Mina to the tray.', 'Follow Mina. Cut to her hand.')), /scene_camera_conflict/);
  check(prompt.replace('Follow Mina to the tray.', 'Follow Mina. Do not cut to the tray.'));
  assert.throws(()=>check(prompt.replace('Follow Mina to the tray.', 'Follow Mina. Reverse angle on the tray.')), /scene_camera_conflict/);
  assert.throws(()=>check('The camera stays fixed throughout.\n'+prompt), /scene_camera_conflict/);
  assert.throws(()=>check(prompt+'\n[Shot 4] Cut back to the key.'), /scene_camera_scope/);
});

test('camera_move_overload and camera_landing_unpinned advise without blocking ready approval', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-cam-advice-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const board = {
    STORY: { shotVideoVersion: 2 },
    FORMAT: { aspect: '16:9' },
    STRUCTURE: { scenes: [{ no: 1, place: 'road', event: 'clash', turn: 'hit' }] },
    SCENES: [{
      id: 'clash', scene: 1, type: 'points', duration: 6,
      shot: {
        feel:'Anticipation', info:'The fighters close the distance.', depth:{mode:'deep', planes:['fighters','road']},
        size: 'fs', angle: 'low', view: 'Full shot on the road.',
        cameraWork: {
          technique: 'camera.dolly-in',
          cue: 'Push rapidly forward as the fight begins.',
          target: 'the fighters',
          path: 'Dolly inward, lunge closer, sweep forward, and drop low.',
          end: 'Tight low-angle close-up on the fighters.'
        }
      },
      visual: { guideFrames: [
        { id: 'opening', momentIds: ['m0'], triggers: ['opening'], cameraAnchor: 'start', picture: 'Open.' },
        { id: 'end', momentIds: ['m1'], triggers: ['continuity'], cameraAnchor: 'end', picture: 'Close-up.' }
      ] },
      moments: [
        { id: 'm0', visible: 'Open.', pictureNeed: 'opening' },
        { id: 'm1', visible: 'Close-up.', pictureNeed: 'required' }
      ]
    }]
  };
  for (const c of board.SCENES) c.shot.directedFor=c.shot.intentKey=intentKey(c);
  mkdirSync(join(dir, 'storyboard'), { recursive: true });
  writeFileSync(join(dir, 'storyboard', 'scenes.js'), `window.STORY=${JSON.stringify(board.STORY)};window.STRUCTURE=${JSON.stringify(board.STRUCTURE)};window.SCENES=${JSON.stringify(board.SCENES)};`);
  const packet = cameraReviewPacket(dir, board, 1);
  assert.ok(packet.advice?.some(line => line.startsWith('camera_move_overload:')));
  assert.ok(packet.advice?.some(line => line.startsWith('camera_landing_unpinned:')));
  assert.ok(!(packet.cameraCoverage.routeProblems ?? []).some(p => p.startsWith('camera_move_overload') || p.startsWith('camera_landing_unpinned')));
  const receipt = recordSceneCameraReview(dir, board, 1, packet.revision, {
    reviewer: 'tester', independent: true, verdict: 'ready',
    assessments: [{ shotIds: ['clash'], observation: 'Both fighters enter the road.', alternative: 'Hold at full length.', reason: 'The push closes the gap at impact.' }]
  });
  assert.equal(receipt.verdict, 'ready');
  const card=board.SCENES[0], prepare=()=>cameraReviewPacket(dir,board,1);
  assert.ok(packet.advice.some(line=>line.startsWith('camera_speed_review:')));
  card.shot.feel='Hit!';
  assert.notEqual(prepare().directionRevision,packet.directionRevision);
  assert.equal(prepare().status,'stale');
  assert.ok(prepare().advice.some(line=>line.startsWith('viewer_intent_review:')));
  card.shot.feel='Relief as the catcher reaches him.';
  assert.equal(prepare().shots[0].feel,card.shot.feel);
  assert.ok(!prepare().advice.some(line=>line.startsWith('viewer_intent_review:')));
  card.moments[1].requiresRead=true;
  assert.match(prepare().cameraCoverage.routeProblems.join(),/moment_read_required/);
  card.moments[1].readWindow={start:4,end:5};
  card.edit={out:4.5};
  assert.match(prepare().cameraCoverage.routeProblems.join(),/moment_read_trim/);
  card.shot.landing={subject:'The catcher',crop:'Close on both arms.'};
  card.shot.cameraWork.end='A tight shot. The catcher stays out of frame.';
  assert.match(prepare().cameraCoverage.routeProblems.join(),/shot_landing_conflict/);
  card.moments[1].visible='The guard turns and exits through the door.';
  card.shot.cameraWork.end='The guard off-screen, Mira alone.';
  assert.doesNotMatch(prepare().cameraCoverage.routeProblems.join(),/shot_landing_conflict/);
  card.shot.landing.subject='Mira, alone after the guard has gone';
  card.shot.cameraWork.end='Mira alone, the guard out of frame.';
  assert.doesNotMatch(prepare().cameraCoverage.routeProblems.join(),/shot_landing_conflict/);
  card.shot.cameraWork.end='The clerk out of frame.';
  card.shot.landing.subject="The clerk's hand";
  assert.doesNotMatch(prepare().cameraCoverage.routeProblems.join(),/shot_landing_conflict/);
  board.SCENES.push({...card,id:'other',shot:{...card.shot,feel:'Alarm as the runner slips.'}});
  assert.throws(()=>recordSceneCameraReview(dir,board,1,prepare().revision,{
    reviewer:'tester',independent:true,verdict:'ready',
    assessments:[{shotIds:['clash','other'],observation:'A person.',alternative:'Static.',reason:'They fall.'}]
  }),/camera_review_intent/);
  board.SCENES=['clash','other'].map((id,i)=>{
    const subject=i?'The clock':'The watch';
    return {id,scene:1,type:'points',duration:3,shot:{feel:'Anticipation',info:subject,size:'cu',angle:'eye',depth:{mode:'shallow',focus:subject},cameraWork:{technique:'camera.static',reason:'Read the time.'}},
      visual:{camera:{view:{subject}}},moments:[{id:'opening',visible:subject,pictureNeed:'opening'}]};
  });
  for (const c of board.SCENES) c.shot.directedFor=c.shot.intentKey=intentKey(c);
  // One shared intention passes the intent check, and each frame still answers for itself.
  assert.throws(()=>recordSceneCameraReview(dir,board,1,prepare().revision,{
    reviewer:'tester',independent:true,verdict:'ready',
    assessments:[{shotIds:['clash','other'],observation:'The hands agree.',alternative:'Follow the runner.',reason:'Both dials read noon.'}]
  }),/camera_review_attention: clash, other /);
});

test('the selected source has its own clock and a replacement invalidates its measured intervals',async t=>{
  const episode=mkdtempSync(join(tmpdir(),'sf-observed-')), directory=join(episode,'storyboard');
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(directory);
  const scene={no:1,render:{mode:'generated_video'},pictureBeats:[{key:'alarm',setupId:'desk',opening:'A timer.',summary:'A timer stops.'}]};
  const card={id:'s0001',scene:1,type:'points',duration:3.25,edit:{in:0,out:3.25},
    boundaryBefore:{kind:'scene_start',reason:'Establish the timer.'},
    shot:{cameraWork:{technique:'camera.static',reason:'The digits change in place.'}},
    moments:[{id:'first',beatKey:'alarm',visible:'A timer.',pictureNeed:'opening'},
      {id:'last',beatKey:'alarm',visible:'The timer stops.',pictureNeed:'required'}]};
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]},SCENES:[card]};
  card.visual={guideFrames:card.moments.map((m,i)=>({id:m.id,picture:m.visible,momentIds:[m.id],
    triggers:[i?'continuity':'opening'],required:true}))};
  const clip='selected.mp4',bytes=Buffer.from('take 1'),sha256=createHash('sha256').update(bytes).digest('hex');
  const {default:notes}=await import('../../skills/storyboard/references/observed-reads.js');
  mkdirSync(join(episode,'.work/scene-camera-reviews'),{recursive:true});
  writeFileSync(notes.receipt(directory,1).file,JSON.stringify({[card.id]:{
    basis:notes.basis(card),mediaSha256:sha256,windows:[{momentId:'last',start:4.125,end:4.167}]}}));
  writeFileSync(join(directory,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  writeFileSync(join(directory,clip),bytes);
  writeFileSync(join(directory,'selected-part-videos.json'),JSON.stringify({parts:{'1-s0001':{shotIds:[card.id],status:'selected',clip,sha256}}}));
  const packet=()=>cameraReviewPacket(episode,board,1);
  const preview=()=>compositionPreview(board,'a'.repeat(64),1,undefined,undefined,directory);
  assert.equal(preview().status,'blocked');
  assert.ok(preview().findings.some(f=>f.code==='observed_read_trim'));
  assert.match(packet().cameraCoverage.routeProblems.join(),/observed_read_trim/);
  writeFileSync(join(directory,'selected-part-videos.json'),JSON.stringify({parts:{'1-s0001':{
    shotIds:[card.id],status:'selected',clip,sha256,delivery:{clip:'finish.mp4',sha256:'b'.repeat(64)}}}}));
  delete card.edit.out;
  assert.match(packet().cameraCoverage.routeProblems.join(),/observed_read_trim/);
  assert.ok(preview().findings.some(f=>f.code==='observed_read_trim'));
  card.edit.out=4.167;
  card.moments[1].cameraSize='mcu';
  writeFileSync(notes.receipt(directory,1).file,JSON.stringify({[card.id]:{
    basis:notes.basis(card),mediaSha256:sha256,windows:[{momentId:'last',start:4.125,end:4.167,observedSize:'fs'}]}}));
  assert.match(packet().advice.join(),/observed_size_drift/);
  assert.ok(preview().findings.some(f=>f.code==='observed_size_drift'));
  assert.equal(preview().status,'ready');
  assert.ok(!preview().findings.some(f=>f.code==='observed_read_trim'));
  assert.doesNotMatch((packet().cameraCoverage.routeProblems??[]).join(),/observed_read_trim/);
  card.duration=6;
  card.moments[1].readWindow={start:5,end:5.5};
  assert.equal(preview().status,'ready');
  assert.doesNotMatch((packet().cameraCoverage.routeProblems??[]).join(),/moment_read_trim/);
  card.shot.depth={mode:'moderate',planes:['digits','indicator']};
  const windows=[{momentId:'last',start:4.125,end:4.167,observedFocus:[{subject:'digits',sharpness:'soft'}]}];
  writeFileSync(notes.receipt(directory,1).file,JSON.stringify({[card.id]:{
    basis:notes.basis(card,windows),mediaSha256:sha256,windows}}));
  assert.match(packet().advice.join(),/observed_focus_soft.*digits/);
  assert.match(packet().advice.join(),/observed_focus_unverified.*indicator/);
  assert.ok(preview().findings.some(f=>f.code==='observed_focus_soft'));
  board.SB_DOC={spatialContinuity:{version:1,places:{desk:{focusMarks:{[card.id]:{start:{ids:['timer'],distanceM:3}}}}}}};
  card.place='desk';
  assert.ok(preview().findings.some(f=>f.code==='observed_focus_stale'));
  assert.ok(!preview().findings.some(f=>f.code==='observed_focus_soft'));
  delete card.place;
  delete board.SB_DOC;
  for (const edit of [c=>c.shot.depth.planes.reverse(),c=>c.visual={camera:{fStop:4}},
    c=>c.shot.techniques=[{id:'camera.rack-focus',on:'ring'}],c=>c.moments[1].readWindow.start=4,
    c=>c.visual={guideFrames:[{imageDirection:{focus:'hour hand'}}]}]) {
    const changed=structuredClone(card);
    edit(changed);
    assert.equal(notes.intervals(changed,notes.receipt(directory,1).shots[card.id],sha256),undefined);
  }
  const saved=card.shot;
  const pull={id:'camera.rack-focus',from:'the watch',to:'the dial',fromId:'watch',toId:'dial'};
  card.shot={...card.shot,techniques:[pull],depth:{mode:'shallow',focus:pull.from}};
  const observe=subjects=>{
    const windows=[{momentId:'last',start:4.125,end:4.167,observedFocus:subjects.map(subject=>({subject,sharpness:'sharp'}))}];
    writeFileSync(notes.receipt(directory,1).file,JSON.stringify({[card.id]:{
      basis:notes.basis(card,windows),mediaSha256:sha256,windows}}));
    return preview().findings.filter(f=>f.code==='observed_focus_unverified').map(f=>f.message).join();
  };
  assert.equal(observe(['dial']),'');
  card.visual={guideFrames:[{cameraAnchor:'end',triggers:['result'],imageDirection:{focus:['the dial','the hand']}}]};
  assert.match(observe(['the dial']),/the hand/);
  assert.equal(observe(['the dial','the hand']),'');
  delete card.visual;
  card.shot=saved;
  card.edit.out=3.25;
  writeFileSync(join(directory,clip),'another take');
  assert.match(packet().cameraCoverage.routeProblems.join(),/moment_read_trim/);
  assert.match(packet().advice.join(),/observed_read_stale/);
  assert.doesNotMatch(packet().advice.join(),/observed_size_drift/);
  assert.ok(!preview().findings.some(f=>f.code==='observed_read_trim'));
  writeFileSync(notes.receipt(directory,1).file,'null');
  assert.match(packet().advice.join(),/observed_read_stale/);
  assert.doesNotMatch(packet().advice.join(),/observed_size_drift/);
  assert.ok(preview().findings.some(f=>f.code==='observed_read_stale'));
});

test('camera review advises when a photographic shot states viewer intent without an angle, without blocking ready', t => {
  const episode=mkdtempSync(join(tmpdir(),'sf-angle-advice-')), directory=join(episode,'storyboard');
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(directory);
  const scene={no:1,render:{mode:'generated_video'}};
  const card={id:'s0001',scene:1,type:'points',shot:{feel:'Quiet dread.',info:'The latch slips.',depth:{mode:'shallow',focus:'the latch'},cameraWork:{technique:'camera.static',reason:'Watch the latch.'}}};
  const board={STORY:{shotVideoVersion:1},STRUCTURE:{scenes:[scene]},SCENES:[card]};
  writeFileSync(join(directory,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  const first=cameraReviewPacket(episode,board,1);
  assert.match(first.advice.join('\n'),/camera_angle_unset: s0001/);
  const recorded=recordSceneCameraReview(episode,board,1,first.revision,{
    reviewer:'Second director',independent:true,verdict:'ready',
    assessments:[{shotIds:['s0001'],observation:'The latch sits at table level.',alternative:'Drop to low angle.',reason:'Keep eye level before the turn.'}],
  });
  assert.equal(recorded.verdict,'ready');
  card.shot.angle='eye';
  const withAngle=cameraReviewPacket(episode,board,1);
  assert.doesNotMatch((withAngle.advice ?? []).join('\n'),/camera_angle_unset/);
  assert.equal(withAngle.status,'stale');
});

test('camera review preserves approved baseline across multi-step flattening, catches guide/prop edits, and handles omitted render mode', t => {
  const episode=mkdtempSync(join(tmpdir(),'sf-cam-reg-')), directory=join(episode,'storyboard');
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(directory);
  // Omitted render.mode defaults to generated_video: angle/depth advice still fires.
  const s1={id:'s0001',scene:1,type:'points',shot:{feel:'설렘에서 충격',info:'팔찌가 사라진 손목을 본다',size:'mfs',angle:'eye',depth:{mode:'deep',planes:['hero','door']},
    cameraWork:{technique:'camera.static',reason:'Establish hallway.'}},visual:{guideFrames:[{triggers:['opening'],picture:'Mina stands in the hall.',framing:{size:'mfs'}}]}};
  const s2={id:'s0002',scene:1,type:'points',shot:{feel:'모찌의 서운함',info:'서운한 표정으로 고개를 떨군다',size:'mcu',angle:'high',depth:{mode:'shallow',focus:'Mochi eyes'},
    cameraWork:{technique:'camera.dolly-out',cue:'She looks down.',target:'Mochi face',path:'Pull back slowly.',end:'Mochi alone.'}},
    visual:{props:['bracelet'],guideFrames:[
      {cameraAnchor:'start',triggers:['opening'],picture:'Mochi looks down.',visibleHands:['mochi'],framing:{size:'mcu'}},
      {cameraAnchor:'end',triggers:['result'],picture:'Mochi stands alone.',framing:{size:'ms'}},
    ]}};
  const board={STORY:{shotVideoVersion:1},STRUCTURE:{scenes:[{no:1}]},SCENES:[s1,s2]};
  const save=()=>writeFileSync(join(directory,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  save();
  const initial=cameraReviewPacket(episode,board,1);
  assert.match(initial.advice.join('\n'),/emotion_shift_cut_review: s0001/);
  assert.match(initial.advice.join('\n'),/insert_cut_review: s0001/);
  assert.ok(initial.shots[1].directingHint?.size === 'mcu');
  // Unaddressed consequential conflicts on s0001 cannot be rubber-stamped to ready.
  assert.throws(() => recordSceneCameraReview(episode,board,1,initial.revision,{
    reviewer:'Second director',independent:true,verdict:'ready',
    assessments:[
      {shotIds:['s0001'],observation:'Hallway setup.',alternative:'Add bracelet insert.',reason:'Keep establish first.'},
      {shotIds:['s0002'],observation:'High MCU dolly-out emphasizes hurt.',alternative:'Eye level static.',reason:'Preserve emotional weight.'},
    ],
  }), /camera_review_conflict_unresolved: s0001/);
  s1.shot.why = 'Establish the hallway distance before isolating Mochi in the immediate follow-up cut.';
  save();
  const withWhy = cameraReviewPacket(episode,board,1);
  recordSceneCameraReview(episode,board,1,withWhy.revision,{
    reviewer:'Second director',independent:true,verdict:'ready',
    assessments:[
      {
        shotIds:['s0001'],
        observation:'Hallway setup.',
        alternative:'Add bracelet insert.',
        reason:'Keep establish first.',
        conflictResolutions:[
          {code:'shot_size_intent',justification:'s0001 holds the hallway geography briefly while s0002 immediately isolates the emotional reaction in MCU.'},
          {code:'emotion_shift_cut_review',justification:'The shock beat hands off directly to s0002 high-angle MCU dolly-out so the facial turn is not lost.'},
        ],
      },
      {shotIds:['s0002'],observation:'High MCU dolly-out emphasizes hurt.',alternative:'Eye level static.',reason:'Preserve emotional weight.'},
    ],
  });
  assert.equal(cameraReviewPacket(episode,board,1).status,'ready');

  // P1-3: Editing guide framing (without imageDirection), visibleHands, or visual.props stales the ready receipt.
  s2.visual.guideFrames[0].framing.size='ecu';
  assert.equal(cameraReviewPacket(episode,board,1).status,'stale');
  s2.visual.guideFrames[0].framing.size='mcu';
  assert.equal(cameraReviewPacket(episode,board,1).status,'ready');
  s2.visual.guideFrames[0].visibleHands=[];
  assert.equal(cameraReviewPacket(episode,board,1).status,'stale');
  s2.visual.guideFrames[0].visibleHands=['mochi'];
  s2.visual.props=['bracelet','note'];
  assert.equal(cameraReviewPacket(episode,board,1).status,'stale');
  s2.visual.props=['bracelet'];
  assert.equal(cameraReviewPacket(episode,board,1).status,'ready');

  // Multi-step flattening across intermediate needs_changes review still compares against last approved baseline!
  s2.shot.size='ms';
  save();
  const mid=cameraReviewPacket(episode,board,1);
  recordSceneCameraReview(episode,board,1,mid.revision,{
    reviewer:'Second director',independent:true,verdict:'needs_changes',
    assessments:[
      {shotIds:['s0001'],observation:'Unchanged.',alternative:'Hold.',reason:'OK.'},
      {shotIds:['s0002'],observation:'Widened to MS.',alternative:'Restore MCU.',reason:'Expression weakened.'},
    ],
  });
  s2.shot.size='mfs';
  s2.shot.angle='eye';
  s2.shot.depth=structuredClone(s1.shot.depth);
  s2.shot.cameraWork={technique:'camera.static',reason:'Match shot 1.'};
  save();
  const flattened=cameraReviewPacket(episode,board,1);
  assert.equal(flattened.status,'stale');
  assert.match(flattened.advice.join('\n'),/camera_emotion_regression: s0002.*size widened \(mcu -> mfs\).*angle flattened \(high -> eye\).*movement flattened/);
  assert.match(flattened.advice.join('\n'),/camera_setup_repeated_review: s0001 and s0002/);
  assert.ok(flattened.directionChanges?.s0002?.regressions.length >= 3);
});

test('six consecutive single-shot eye-level scenes in a cycle flag flatline and unresolved emotional/moment conflicts, and resolve via static closer reactions without motion quotas', t => {
  const episode = mkdtempSync(join(tmpdir(), 'sf-cross-scene-flatline-'));
  const directory = join(episode, 'storyboard');
  t.after(() => rmSync(episode, { recursive: true, force: true }));
  mkdirSync(directory, { recursive: true });

  const specs = [
    { no: 1, id: 's0001', size: 'mfs', feel: '기대감', info: '벤치 앞에서 기다린다', visible: 'Mochi waits in front of the park bench.' },
    { no: 2, id: 's0002', size: 'ms', feel: '조심스러운 탐색', info: '선물 상자를 꺼내 든다', visible: 'Mochi lifts a small wrapped box.' },
    { no: 3, id: 's0003', size: 'mfs', feel: '의아한 발견', info: '보가 다른 쪽을 본 채 멈춰 선다', visible: 'Bo stops several paces away facing aside.' },
    { no: 4, id: 's0004', size: 'fs', feel: '어색한 긴장', info: '두 사람 사이 거리가 좁혀지지 않는다', visible: 'Neither steps across the pavement gap.' },
    { no: 5, id: 's0005', size: 'ms', feel: '망설임과 선택', info: '상자를 등 뒤로 감춘다', visible: 'Mochi hides the box behind her back.' },
    { no: 6, id: 's0006', size: 'mfs', feel: '설렘에서 서운함과 충격', info: '미소가 굳고 눈가에 눈물이 맺힌 얼굴', visible: 'Mochi freezes as tears gather in her eyes.' },
  ];

  const board = {
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: {
      sequences: [{ id: 'seq1', scenes: specs.map(s => s.no) }],
      scenes: specs.map(s => ({
        no: s.no,
        place: 'park',
        render: { mode: 'generated_video' },
        pictureBeats: [{ key: 'b0', opening: s.visible, summary: s.info }],
      })),
    },
    SCENES: specs.map(s => ({
      id: s.id,
      scene: s.no,
      type: 'points',
      duration: 4,
      boundaryBefore: { kind: 'scene_start', reason: 'Open scene ' + s.no },
      shot: {
        feel: s.feel,
        info: s.info,
        size: s.size,
        why: 'Keep character and park bench context.',
        angle: 'eye',
        depth: { mode: 'deep', planes: ['character', 'bench'] },
        cameraWork: { technique: 'camera.static', reason: 'Hold frame on scene ' + s.no + '.' },
      },
      moments: [{ id: 'm0', beatKey: 'b0', visible: s.visible, pictureNeed: 'opening' }],
      visual: {
        guideFrames: [{ id: 'g0', triggers: ['opening'], momentIds: ['m0'], framing: { size: s.size }, picture: s.visible }],
      },
    })),
  };

  for (const card of board.SCENES) card.shot.directedFor=card.shot.intentKey=intentKey(card);

  const cycles = {
    version: 1,
    cycles: [{
      id: 'C01',
      title: 'Missed confession at the bench',
      actor: 'mochi',
      shotIds: specs.map(s => s.id),
      goal: { text: 'Give the gift.', shots: ['s0001'] },
      attempt: { text: 'Bring out the box.', shots: ['s0002'] },
      discovery: { text: 'Notice Bo looking away.', shots: ['s0003'] },
      judgment: { text: 'Sense the distance.', shots: ['s0004'] },
      choice: { text: 'Hide the box.', shots: ['s0005'] },
      consequence: { text: 'Swallow tears.', shots: ['s0006'] },
    }],
  };
  writeFileSync(join(directory, 'story-cycles.json'), JSON.stringify(cycles, null, 2));
  const save = () => writeFileSync(join(directory, 'scenes.js'), 'window.SCENES=' + JSON.stringify(board.SCENES) + ';');
  save();

  // Preview and camera review packet on Scene 6 surface cross-scene cycle flatline + size/emotion/moment conflicts.
  const preview6 = compositionPreview(board, 'a'.repeat(64), 6, undefined, undefined, directory);
  assert.ok(preview6.findings.some(f => f.code === 'cycle_camera_flatline'));
  assert.ok(preview6.findings.some(f => f.code === 'shot_size_intent'));
  assert.ok(preview6.findings.some(f => f.code === 'emotion_shift_cut_review'));
  assert.ok(preview6.findings.some(f => f.code === 'moment_coverage_conflict'));

  const packet6 = cameraReviewPacket(episode, board, 6);
  assert.equal(packet6.crossSceneContext?.previousShot?.id, 's0005');
  assert.equal(packet6.crossSceneContext?.cycles?.[0]?.cycleId, 'C01');
  const codes6 = new Set((packet6.unresolvedConflicts ?? []).map(c => c.code));
  for (const expected of ['cycle_camera_flatline', 'shot_size_intent', 'emotion_shift_cut_review', 'moment_coverage_conflict']) {
    assert.ok(codes6.has(expected), `missing ${expected} in ${[...codes6].join(', ')}`);
  }

  // Rubber-stamping ready without addressing unresolved conflicts is rejected.
  assert.throws(() => recordSceneCameraReview(episode, board, 6, packet6.revision, {
    reviewer: 'Independent reader',
    independent: true,
    verdict: 'ready',
    assessments: [{ shotIds: ['s0006'], observation: 'Wide park frame.', alternative: 'Move closer.', reason: 'Static keeps geography.' }],
  }), /camera_review_conflict_unresolved.*s0006/);

  // Superficial boilerplate conflictResolutions are rejected.
  assert.throws(() => recordSceneCameraReview(episode, board, 6, packet6.revision, {
    reviewer: 'Independent reader',
    independent: true,
    verdict: 'ready',
    assessments: [{
      shotIds: ['s0006'],
      observation: 'Wide park frame.',
      alternative: 'Move closer.',
      reason: 'Static keeps geography.',
      conflictResolutions: packet6.unresolvedConflicts.map(({code,momentId}) => ({ code, momentId, justification: 'intentional hold' })),
    }],
  }), /camera_review_conflict_superficial/);

  // Decisive requiresRead moments with moment_coverage_conflict cannot be overridden without fixing the board.
  board.SCENES[5].moments[0].requiresRead = true;
  board.SCENES[5].moments[0].readWindow = { start: 0.5, end: 3.5 };
  save();
  const packetWithReqRead = cameraReviewPacket(episode, board, 6);
  assert.throws(() => recordSceneCameraReview(episode, board, 6, packetWithReqRead.revision, {
    reviewer: 'Independent reader',
    independent: true,
    verdict: 'ready',
    assessments: [{
      shotIds: ['s0006'],
      observation: 'Wide park frame.',
      alternative: 'Move closer.',
      reason: 'Static keeps geography.',
      conflictResolutions: [...codes6].map(code => ({
        code,
        justification: `Specific trade-off explanation for ${code} keeping the empty park bench around Mochi.`,
      })),
    }],
  }), /camera_review_conflict_unresolved.*requiresRead:true/);

  // An unnamed reaction still belongs to this scene, even without an intent draft.
  const draft = structuredClone(board);
  for (const card of draft.SCENES) delete card.id;
  delete draft.SCENES[5].shot.feel;
  delete draft.SCENES[5].shot.info;
  const unnamed = cameraReviewPacket(episode, draft, 6);
  assert.equal(unnamed.crossSceneContext?.nextShot, undefined);
  assert.ok(unnamed.unresolvedConflicts?.some(c => c.shotId === 'shot-1' && c.requiresRead));
  const preview = compositionPreview(draft, 'a'.repeat(64), 6, undefined, undefined, directory);
  assert.ok(preview.directingGuides['shot-1'].findings.some(f => f.code === 'moment_coverage_conflict'));

  // Fixing discovery (s0003 -> mcu, shallow) and emotional climax (s0006 -> cu, high angle, shallow) while keeping
  // ALL SIX shots camera.static resolves every conflict without imposing any camera-motion quota.
  board.SCENES[2].shot.size = 'mcu';
  board.SCENES[2].shot.depth = { mode: 'shallow', focus: 'Mochi eyes noticing Bo' };
  board.SCENES[2].visual.guideFrames[0].framing.size = 'mcu';

  board.SCENES[5].shot.size = 'cu';
  board.SCENES[5].shot.angle = 'high';
  board.SCENES[5].shot.cutRole = 'reaction';
  board.SCENES[5].shot.depth = { mode: 'shallow', focus: 'Mochi eyes and trembling lips' };
  board.SCENES[5].visual.guideFrames[0].framing.size = 'cu';
  save();

  const fixedPacket6 = cameraReviewPacket(episode, board, 6);
  assert.equal(fixedPacket6.unresolvedConflicts, undefined);
  const receipt = recordSceneCameraReview(episode, board, 6, fixedPacket6.revision, {
    reviewer: 'Independent reader',
    independent: true,
    verdict: 'ready',
    assessments: [{
      shotIds: ['s0006'],
      observation: 'High-angle static CU with shallow focus isolates Mochi gathering tears.',
      alternative: 'Dolly-in from MS.',
      reason: 'Immediate static cut into CU lands the emotional turn cleanly without extra motion.',
    }],
  });
  assert.equal(receipt.verdict, 'ready');
});

test('a prior setup or cycle edit can invalidate and resolve the current scene review', t => {
  const episode = mkdtempSync(join(tmpdir(), 'camera-adjacency-'));
  t.after(() => rmSync(episode, {recursive:true,force:true}));
  const dir = join(episode,'storyboard');
  mkdirSync(dir);
  const card = (scene,size,feel,info) => ({scene,id:'s'+scene,type:'points',
    shot:{size,angle:'eye',feel,info,depth:{mode:'shallow',focus:'courier'},cameraWork:{technique:'camera.static',reason:'Let the actor pause.'}}});
  const board = {STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1},{no:2}]},
    SCENES:[card(1,'ws','Anticipation','The door opens'),card(2,'cu','Unease','The courier steps away')]};
  for (const c of board.SCENES) c.shot.directedFor=c.shot.intentKey=intentKey(c);
  const packet = () => cameraReviewPacket(episode,board,2);
  const save = () => writeFileSync(join(dir,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  save();
  const ready = {independent:true,reviewer:'Reader',verdict:'ready',assessments:[{shotIds:['s2'],
    observation:'The courier retreats.',alternative:'Follow the exit.',reason:'He stops at the gate.'}]};
  const first = packet();
  recordSceneCameraReview(episode,board,2,first.revision,ready);
  const cycleFile = join(dir,'story-cycles.json');
  const guards = {};
  requireSceneCameraReviews(episode,board,[2],guards);
  assert.equal(guards[cycleFile],null);
  board.SCENES[0].shot.size = 'cu';
  save();
  const repeat = packet();
  assert.equal(repeat.status,'stale');
  assert.ok(repeat.unresolvedConflicts.some(f => f.code === 'cross_scene_setup_repeat'));
  assert.throws(() => recordSceneCameraReview(episode,board,2,first.revision,ready),/camera_review_stale/);
  recordSceneCameraReview(episode,board,2,repeat.revision,{...ready,verdict:'needs_changes'});
  board.SCENES[0].shot.size = 'ws';
  save();
  recordSceneCameraReview(episode,board,2,packet().revision,{...ready,corrections:'Restored the wider entrance.'});
  const source = JSON.stringify({cycles:[{id:'C1',shotIds:['s1','s2']}]});
  writeFileSync(cycleFile,source);
  const status = evaluateSceneCameraReadiness(episode,board,2,episode);
  assert.equal(status.status,'stale');
  assert.equal(status.evidenceFiles[cycleFile],createHash('sha256').update(source).digest('hex'));
  assert.equal(status.revision,packet().revision);
});

function cameraCase(t) {
  const episode=mkdtempSync(join(tmpdir(),'camera-evidence-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  mkdirSync(join(episode,'.work'));
  writeFileSync(join(episode,'.work/model-settings.json'),JSON.stringify({config:{videoType:{id:'drama'}}}));
  const scene={no:1,videoDirection:{stagedAction:false},pictureBeats:[{key:'a',opening:'She blushes.'}]};
  const card={id:'s0001',scene:1,type:'points',duration:5,shot:{feel:'Shyness',info:'Her cheeks turn red.',
    size:'mcu',angle:'high',depth:{mode:'shallow',focus:'her eyes'},
    cameraWork:{technique:'camera.static',reason:'Hold instead of a dolly-in to see the blush.'}},
    moments:[{id:'open',beatKey:'a',visible:'She blushes.',pictureNeed:'opening'}]};
  card.shot.directedFor=card.shot.intentKey=intentKey(card,scene);
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]},SCENES:[card]};
  const file=join(episode,'storyboard/scenes.js');
  const receipt=join(episode,'.work/scene-camera-reviews/1.json');
  const packet=()=>cameraReviewPacket(episode,board,1);
  const assess={shotIds:[card.id],observation:'The blush reaches her ears.',alternative:'Move back to show both hands.',
    reason:'The hesitation in her eyes changes the meaning of her reply.'};
  const record=(row=assess)=>recordSceneCameraReview(episode,board,1,packet().revision,
    {reviewer:'Reader',independent:true,verdict:'ready',assessments:[row]});
  const save=()=>writeFileSync(file,'window.SCENES='+JSON.stringify(board.SCENES)+';');
  save();
  return {episode,board,scene,card,receipt,packet,assess,record,save};
}

test('v2 review requires camera decisions, valid authored focus and a specific assessment on both read and write', t=>{
  const {card,packet,record,assess,episode,board,receipt,save}=cameraCase(t);
  assert.equal(packet().shots[0].directingBasis.videoType,'drama');
  assert.equal(packet().shots[0].directingBasis.priority,'viewer');
  delete card.shot.depth;
  save();
  assert.doesNotThrow(()=>record());
  for (const key of ['feel','info','angle','size']) {
    const value=card.shot[key];
    delete card.shot[key];
    assert.throws(()=>record(),/camera_direction_incomplete/);
    card.shot[key]=value;
  }
  delete card.shot.intentKey;
  delete card.shot.directedFor;
  assert.throws(()=>record(),/camera_intent_stale/);
  card.shot.directedFor=card.shot.intentKey=intentKey(card);
  card.shot.depth={mode:'deep',focus:'eyes'};
  assert.throws(()=>record(),/camera_depth_invalid/);
  card.shot.depth={mode:'shallow',focus:'the back wall'};
  card.shot.angle='overhead';
  assert.deepEqual(packet().unresolvedConflicts.map(c=>c.code).sort(),['shot_angle_intent','shot_focus_intent']);
  assert.throws(()=>record(),/conflict_unresolved/);
  card.shot.depth.focus='her eyes';
  card.shot.angle='high';
  card.shot.cameraWork.reason='Dolly from full length to a portrait.';
  assert.throws(()=>record(),/shot_static_travel/);
  card.shot.cameraWork.reason='No dolly-in. Hold for the blush.';
  save();
  assert.throws(()=>record({...assess,observation:'OK!'}),/camera_review_superficial/);
  const good=record();
  assert.equal(packet().status,'ready');
  const invalidate=old=>writeFileSync(receipt,JSON.stringify(old));
  invalidate({...good,assessments:[{...assess,reason:'확인'}]});
  assert.equal(packet().status,'stale');
  assert.equal(evaluateSceneCameraReadiness(episode,board,1).status,'stale');
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]),/camera_review_required/);
  invalidate(good);
  assert.equal(packet().status,'ready');
  card.shot.angle='low';
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1],undefined,true),/camera_review_required/);
});

test('a conflict that appears once the board words are joined advises the reader and leaves a receipt current', t=>{
  const {card,packet,record}=cameraCase(t);
  assert.ok(!packet().advice?.some(a=>a.startsWith('shot_setup_change')));
  card.shot.videoDesign={continuity:'Keep the wide shot of the counter.'};
  record();
  const read=packet();
  assert.ok(read.advice.some(a=>a.startsWith('shot_setup_change: s0001 ')&&a.includes('wide shot of the counter')));
  assert.equal(read.status,'ready');
  assert.equal(read.cameraCoverage.routeProblems,undefined);
});

test('camera review follows the same scene route as v2 viewer intent when a shot retains old render metadata', t=>{
  const {scene,card,packet}=cameraCase(t);
  delete card.shot.directedFor;
  delete card.shot.cameraWork;
  card.shot.render={mode:'still_camera',camera:{effect:'hold'}};
  scene.render={mode:'generated_video'};
  const generated=packet().cameraCoverage;
  assert.match(generated.routeProblems.join(' '),/camera_intent_stale/);
  assert.deepEqual(generated.unresolvedShotIds,[card.id]);
  scene.render={mode:'still_camera'};
  const still=packet().cameraCoverage;
  assert.doesNotMatch((still.routeProblems ?? []).join(' '),/camera_intent_stale/);
  assert.deepEqual(still.unresolvedShotIds,[]);
  scene.render={mode:'generated_video'};
  card.type='broll';
  assert.deepEqual(packet().cameraCoverage.unresolvedShotIds,[]);
});

test('one resolution cannot cover two different unreadable moments, and required movement evidence cannot be waived', t=>{
  const {card,scene,packet,record,assess,save,receipt}=cameraCase(t);
  scene.videoDirection={stagedAction:true,actionKind:'noncontact'};
  scene.pictureBeats=['start','change','change','reaction'].map((phase,i)=>({key:'beat'+i,action:{phase,exchange:'dodge'}}));
  Object.assign(card.shot,{size:'fs',angle:'eye',feel:'Alarm',info:'The runner dodges twice.',
    depth:{mode:'deep',planes:['runner','arch']},landing:{subject:'runner',crop:'chest up'},
    cameraWork:{technique:'camera.dolly-in',cue:'The runner swerves.',target:'runner',path:'Approach past the arch.',end:'Chest up on the runner.'}});
  card.shot.directedFor=card.shot.intentKey=intentKey(card,scene);
  card.moments=['She enters.','She ducks.','She swerves.','Her eyes close.'].map((visible,i)=>({
    id:'m'+i,visible,beatKey:'beat'+i,pictureNeed:i?'optional':'opening'}));
  card.visual={guideFrames:[{cameraAnchor:'start',triggers:['opening'],picture:'She enters.',momentIds:['m0']},
    {cameraAnchor:'end',triggers:['result'],picture:'Her eyes close.',momentIds:['m3']}]};
  save();
  assert.equal(packet().shots[0].directingBasis.priority,'physical');
  assert.deepEqual(packet().unresolvedConflicts.map(c=>c.momentId),['m1','m2']);
  const first={code:'moment_coverage_conflict',momentId:'m1',justification:'The duck stays below the arch in a full view at the first dodge.'};
  const second={...first,momentId:'m2',justification:'The second gap stays visible between both shoulders as the runner swerves.'};
  assert.throws(()=>record({...assess,conflictResolutions:[first]}),/conflict_unresolved/);
  assert.throws(()=>record({...assess,conflictResolutions:[{...first,momentId:undefined}]}),/conflict_invalid/);
  const both={...assess,conflictResolutions:[first,second]};
  const approved=record(both);
  assert.equal(packet().status,'ready');
  writeFileSync(receipt,JSON.stringify({...approved,assessments:[assess]}));
  assert.equal(packet().status,'stale');
  assert.match(packet().advice.join(' '),/conflict_unresolved/);
  card.moments[1].pictureNeed='required';
  card.moments[1].readWindow={start:1,end:2};
  save();
  assert.throws(()=>record(both),/timed required picture/);
  card.moments[1].pictureNeed='optional';
  card.moments[1].requiresRead=true;
  save();
  assert.throws(()=>record(both),/requiresRead:true/);
  card.moments[1].pictureNeed='none';
  card.moments[1].cameraSize='fs';
  card.moments[2].referenceUse='pose';
  card.moments[2].cameraSize='fs';
  assert.equal(packet().unresolvedConflicts,undefined);
  card.moments[1].cameraSize='mcu';
  assert.throws(()=>record(),/requiresRead:true/);
  delete card.moments[1].cameraSize;
  delete card.moments[2].cameraSize;
  card.moments[1].pictureNeed='optional';
  card.moments[2].referenceUse='composition';
  card.visual.guideFrames.splice(1,0,...[1,2].map(i=>({momentIds:['m'+i],picture:card.moments[i].visible,
    triggers:['continuity'],framing:{subjectId:'runner',size:'fs'}})));
  save();
  assert.equal(packet().unresolvedConflicts,undefined);
  record();
  assert.equal(packet().status,'ready');
});

test('the pre-prompt reader sees listener changes, explicit looks and the optical cue', t=>{
  const episode=mkdtempSync(join(tmpdir(),'sf-looks-'));
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(join(episode,'storyboard'));
  const eye=(subject,target,horizontal)=>({mode:'look',subject,target,horizontal,vertical:'level',targetDistance:'near'});
  const pair=(id,subject,target)=>({id,scene:1,type:'points',duration:4,
    visual:{character:['guest','host','clerk'],camera:{lensMm:50,fStop:2.8,focusDistanceM:2}},
    shot:{size:'ms',angle:'eye',feel:'Distrust.',info:'Who answers?',eyeline:eye(subject,target,'right'),
      cameraWork:{technique:'camera.static',reason:'Hold the argument.'}},
    performance:[{key:id,kind:'dialogue',character:subject,to:target}]});
  const a=pair('s0001','guest','host'), b=pair('s0002','host','guest'), c=pair('s0003','guest','host');
  c.performance[0].to='clerk';
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1,render:{mode:'generated_video'}}]},SCENES:[a,b,c]};
  const prepare=()=>cameraReviewPacket(episode,board,1);
  const result=prepare();
  assert.equal(result.shots[2].dialogueTurns[0].previous.to,'host');
  assert.match(result.shots[0].optics,/50 mm lens.*f\/2.8.*2 m/);
  for (const code of ['eyeline_parallel','listener_ambiguous']) assert.ok(result.unresolvedConflicts.some(f=>f.code===code));
  c.performance[0].group=1;
  c.narration=[{speaker:'guest',tts:'One reply.',delivery:'off_screen'}];
  assert.ok(prepare().unresolvedConflicts?.some(f=>f.code==='listener_ambiguous'));
  c.shot.eyeline={mode:'none',reason:'Only the ticket is visible.'};
  assert.ok(prepare().unresolvedConflicts?.some(f=>f.code==='listener_ambiguous'));
  c.shot.eyeline=eye('clerk','guest','right');
  assert.ok(!prepare().unresolvedConflicts?.some(f=>f.code==='listener_ambiguous'));
  delete c.narration;
  delete c.performance[0].group;
  b.shot.eyeline.horizontal='left';
  c.shot.eyeline=eye('guest','clerk','left');
  assert.ok(!prepare().unresolvedConflicts?.some(f=>['listener_ambiguous','eyeline_parallel'].includes(f.code)));
  c.shot.techniques=[{id:'camera.rack-focus',from:'Guest',to:'Clerk',on:'The reply'}];
  c.shot.depth={mode:'shallow',focus:'Guest'};
  assert.match(prepare().cameraCoverage.routeProblems.join(),/camera_rack_settle/);
  delete c.performance;
  c.moments=[{id:'cue',visible:'The reply starts.'},{id:'settle',visible:'Nothing changes.',readWindow:{start:2,end:3}}];
  assert.match(prepare().cameraCoverage.routeProblems.join(),/camera_rack_anchor/);
  c.moments[1].visible='Clerk comes into focus.';
  c.visual.guideFrames=[{triggers:['result'],momentIds:['settle']}];
  assert.doesNotMatch(prepare().cameraCoverage.routeProblems.join(),/camera_rack_/);
});

test('a shot camera receipt covers neither its neighbor nor the full scene and detects a changed join',t=>{
  const {episode,board,card,save,assess}=cameraCase(t);
  const other=structuredClone(card);
  other.id='s0002';
  other.shot.size='ws';
  delete other.shot.cameraWork;
  board.SCENES.push(other);
  save();
  const packet=()=>cameraReviewPacket(episode,board,1,undefined,card.id);
  const check=id=>requireSceneCameraReviews(episode,board,[1],undefined,false,id);
  const review={reviewer:'Reader',independent:true,verdict:'ready',assessments:[assess]};
  assert.deepEqual(packet().shots.map(s=>s.id),[card.id]);
  assert.throws(()=>cameraReviewPacket(episode,board,1,undefined,'../other'),/scope/);
  const revision=packet().revision;
  assert.throws(()=>recordSceneCameraReview(episode,board,1,revision,review),/stale/);
  recordSceneCameraReview(episode,board,1,revision,review,undefined,card.id);
  check(card.id);
  assert.equal(evaluateSceneCameraReadiness(episode,board,1,undefined,card.id).status,'ready');
  const inspect=cameraReadinessSnapshot(episode,board,episode);
  for (const id of [other.id,undefined,card.id,other.id])
    assert.deepEqual(inspect(1,id),evaluateSceneCameraReadiness(episode,board,1,episode,id));
  assert.throws(()=>check(),/camera_review_required/);
  assert.throws(()=>check(other.id),/camera_review_required/);
  other.shot.size='ls';
  save();
  assert.equal(cameraReadinessSnapshot(episode,board,episode)(1,card.id).status,'stale');
  assert.throws(()=>check(card.id),/camera_review_required/);
  delete board.STORY.shotVideoVersion;
  assert.throws(packet,/scope/);
});

test('changing review scope cannot erase an unresolved camera objection',t=>{
  for (const rejectScene of [true,false]) {
    const {episode,board,card,assess,save}=cameraCase(t);
    const review=(id,verdict,corrections)=>recordSceneCameraReview(episode,board,1,
      cameraReviewPacket(episode,board,1,undefined,id).revision,
      {reviewer:'Reader',independent:true,verdict,assessments:[assess],corrections},undefined,id);
    const source=rejectScene ? undefined : card.id;
    const target=rejectScene ? card.id : undefined;
    review(source,'needs_changes');
    assert.throws(()=>review(target,'ready','I have read the same shot.'),/camera_review_unresolved/);
    assert.equal(cameraReviewPacket(episode,board,1,undefined,target).openReviews.length,1);
    card.shot.angle='eye';
    save();
    assert.throws(()=>review(target,'ready'),/camera_review_resolution_required/);
    review(target,'ready','The lower angle now shows the blush on her cheek.');
    requireSceneCameraReviews(episode,board,[1],undefined,false,target);
    card.shot.angle='high';
    save();
    assert.equal(cameraReviewPacket(episode,board,1,undefined,target).openReviews[0].unchanged,true);
    assert.throws(()=>review(target,'ready','The angle was reverted.'),/camera_review_unresolved/);
  }
});

test('a sibling edit cannot resolve the rejected shot when the reviewer changes scope',t=>{
  const {episode,board,card,scene,assess,save}=cameraCase(t);
  const other=structuredClone(card);
  other.id='s0002';
  other.shot.directedFor=other.shot.intentKey=intentKey(other,scene);
  board.SCENES.push(other);
  save();
  const review=(id,verdict,assessments)=>recordSceneCameraReview(episode,board,1,
    cameraReviewPacket(episode,board,1,undefined,id).revision,
    {reviewer:'Reader',independent:true,verdict,assessments,corrections:'The shot now uses an eye-level view.'},undefined,id);
  review(undefined,'needs_changes',[{...assess,shotIds:[card.id,other.id]}]);
  other.shot.angle='eye';
  save();
  assert.throws(()=>review(card.id,'ready',[assess]),/camera_review_unresolved/);
  review(other.id,'ready',[{...assess,shotIds:[other.id]}]);
});

test('reverting a corrected shot cannot revive an older ready scene',t=>{
  const {episode,board,card,assess,save,record}=cameraCase(t);
  record();
  const review=verdict=>recordSceneCameraReview(episode,board,1,
    cameraReviewPacket(episode,board,1,undefined,card.id).revision,
    {reviewer:'Reader',independent:true,verdict,assessments:[assess],corrections:'The lower view reveals her blush.'},undefined,card.id);
  review('needs_changes');
  card.shot.angle='low';
  save();
  review('ready');
  card.shot.angle='high';
  save();
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]),/camera_review_required/);
  const inspect=cameraReadinessSnapshot(episode,board);
  assert.equal(inspect(1).status,'stale');
  assert.equal(cameraReviewPacket(episode,board,1).status,'stale');
  record();
  requireSceneCameraReviews(episode,board,[1]);
});

test('a changed join needs a full recheck to resolve an objection on an otherwise unchanged shot',t=>{
  const {episode,board,scene,card,assess,save}=cameraCase(t);
  const neighbor=structuredClone(card);
  neighbor.id='s0002';
  neighbor.shot.directedFor=neighbor.shot.intentKey=intentKey(neighbor,scene);
  board.SCENES.push(neighbor);
  save();
  const review=(id,verdict,corrections)=>recordSceneCameraReview(episode,board,1,
    cameraReviewPacket(episode,board,1,undefined,id).revision,
    {reviewer:'Reader',independent:true,verdict,assessments:(id?[id]:[card.id,neighbor.id]).map(own=>({...assess,shotIds:[own],reason:assess.reason+' '+own})),corrections},undefined,id);
  review(card.id,'needs_changes');
  neighbor.shot.angle='eye';
  save();
  assert.throws(()=>review(card.id,'ready','I saw a new angle.'),/camera_review_unresolved/);
  assert.throws(()=>review(undefined,'ready'),/camera_review_resolution_required/);
  review(undefined,'ready','The incoming eye-level angle keeps the sightline across the cut.');
  requireSceneCameraReviews(episode,board,[1]);
});

test('a shared face and low hand needs a justified review, while cropping the hand is non-waivable',t=>{
  const {episode,board,scene,card,packet,assess,record,save,receipt}=cameraCase(t);
  const visible='Her eyes narrow while her hand hovers beside the holster on her hip.';
  Object.assign(card.shot,{feel:'Tension',info:visible,size:'mfs',angle:'eye',why:'Show both cues.'});
  delete card.shot.depth;
  Object.assign(card.moments[0],{visible,requiresRead:true,readWindow:{start:0.2,end:2.1}});
  card.visual={camera:{view:{subject:'The gunfighter',subjectType:'person',mode:'front',
    crop:'Mid-thigh up, both eyes and the hand at her hip visible.',reason:'Preserve the gap.'}}};
  card.shot.directedFor=card.shot.intentKey=intentKey(card,scene);
  save();
  const decision={...assess,conflictResolutions:[{code:'moment_coverage_review',momentId:'open',
    justification:'The face and the hovering hand share the lit foreground with a clear gap to the holster.'}]};
  assert.throws(()=>record(),/camera_review_conflict_unresolved/);
  const accepted=record(decision);
  assert.equal(packet().status,'ready');
  assert.equal(packet().shots[0].directingHint.size,'mfs');
  card.shot.size='cu';
  card.visual.camera.view.crop='Only her face, forehead to chin.';
  save();
  assert.equal(compositionPreview(board,'hash',1).status,'blocked');
  assert.ok(packet().unresolvedConflicts.some(c=>c.momentId==='open' && c.requiresRead));
  assert.throws(()=>record(decision),/camera_review_conflict_unresolved/);
  // A receipt issued under older checks may have a matching revision.
  const current=packet();
  writeFileSync(receipt,JSON.stringify({...accepted,revision:current.revision,directionRevision:current.directionRevision}));
  assert.equal(packet().status,'stale');
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]),/camera_review_required/);
  assert.doesNotThrow(()=>requireSceneCameraReviews(episode,board,[1],undefined,true));
});

test('prepare and status list exactly what a ready verdict refuses, in the scope that was asked for',t=>{
  const {episode,board,scene,card,packet,assess,record,save}=cameraCase(t);
  const other=structuredClone(card);
  other.id='s0002';
  other.shot.directedFor=other.shot.intentKey=intentKey(other,scene);
  board.SCENES.push(other);
  save();
  const both={...assess,shotIds:[card.id,other.id]};
  const readiness=id=>evaluateSceneCameraReadiness(episode,board,1,undefined,id);
  assert.deepEqual(packet().blockedBy,[]);
  const {cameraWork,size}=card.shot, [moment]=card.moments;
  const blocks=[
    [()=>{delete card.shot.cameraWork;},()=>{card.shot.cameraWork=cameraWork;},/^camera_review_direction_missing: .*s0001/],
    [()=>{delete card.shot.size;},()=>{card.shot.size=size;},/^camera_direction_incomplete: s0001/],
    [()=>{card.moments[0]={...moment,visible:'Her eyes narrow while her hand hovers beside the holster on her hip.',requiresRead:true,readWindow:{start:0.2,end:2.1}};
      card.visual={camera:{view:{subject:'The gunfighter',subjectType:'person',mode:'front',crop:'Only her face, forehead to chin.',reason:'Stay on her eyes.'}}};
      card.shot.size='cu';},()=>{card.moments[0]=moment;card.shot.size=size;delete card.visual;},/^camera_review_conflict_unresolved: s0001\/open/],
  ];
  for (const [spoil,repair,names] of blocks) {
    spoil();
    save();
    const {blockedBy}=packet();
    assert.ok(blockedBy.some(line=>names.test(line)),blockedBy.join('\n'));
    assert.deepEqual(readiness().blockedBy,blockedBy);
    assert.throws(()=>record(both),error=>blockedBy.every(line=>error.message.includes(line)));
    assert.deepEqual(readiness(card.id).blockedBy,cameraReviewPacket(episode,board,1,undefined,card.id).blockedBy);
    assert.deepEqual(cameraReviewPacket(episode,board,1,undefined,other.id).blockedBy,[]);
    repair();
    save();
  }
  // An objection stays recordable while the board is blocked, and a reader may still justify an ordinary conflict.
  delete card.shot.cameraWork;
  save();
  recordSceneCameraReview(episode,board,1,packet().revision,{reviewer:'Reader',independent:true,verdict:'needs_changes',assessments:[both]});
  assert.ok(readiness(other.id).status==='needs_changes' && !readiness(other.id).blockedBy.length && readiness(card.id).blockedBy.length);
  const coverage={unresolvedShotIds:[],allowsModelDiscretion:false};
  const conflict={shotId:card.id,message:'Same view.'};
  assert.equal(cameraBlockers({cameraCoverage:coverage,unresolvedConflicts:[{...conflict,code:'staged_ensemble_repeat'}]}).length,1);
  assert.deepEqual(cameraBlockers({cameraCoverage:coverage,unresolvedConflicts:[{...conflict,code:'shot_size_intent'}]}),[]);
  assert.deepEqual(cameraBlockers({cameraCoverage:{unresolvedShotIds:[card.id],allowsModelDiscretion:true}}),[]);
  writeFileSync(join(episode,'.work/scene-camera-reviews/1.json'),'{');
  assert.deepEqual([readiness().status,readiness().blockedBy],['invalid',[readiness().reason]]);
});

test('a stale receipt names the changed shots as a hint and asks for the full scene when it cannot tell',t=>{
  const {episode,board,scene,card,receipt,packet,assess,save}=cameraCase(t);
  for (const id of ['s0002','s0003']) {
    const next=structuredClone(card);
    next.id=id;
    next.shot.directedFor=next.shot.intentKey=intentKey(next,scene);
    board.SCENES.push(next);
  }
  const [first,middle]=board.SCENES;
  first.visual={guideFrames:[{triggers:['opening'],picture:'She blushes.',path:'first.png'}]};
  writeFileSync(join(episode,'storyboard/first.png'),'one');
  save();
  const saved=recordSceneCameraReview(episode,board,1,packet().revision,{reviewer:'Reader',independent:true,verdict:'ready',
    assessments:board.SCENES.map(s=>({...assess,shotIds:[s.id],reason:assess.reason+' '+s.id}))});
  const hint=()=>{const {status,changedShotIds,sharedChanged,changeScope}=packet();return {status,changedShotIds,sharedChanged,changeScope};};
  const known=(changedShotIds,sharedChanged)=>({status:'stale',changedShotIds,sharedChanged,changeScope:undefined});
  const none={status:'ready',changedShotIds:undefined,sharedChanged:undefined,changeScope:undefined};
  assert.deepEqual(hint(),none);
  // Filling an empty slot is no change, alone or beside a real one.
  first.referenceImage='late.png';
  writeFileSync(join(episode,'storyboard/late.png'),'late');
  assert.deepEqual(hint(),none);
  middle.shot.angle='eye';
  assert.deepEqual(hint(),known(['s0002'],false));
  assert.deepEqual(evaluateSceneCameraReadiness(episode,board,1).changedShotIds,['s0002']);
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1],undefined,false,'s0003'),/camera_review_required/);
  middle.shot.angle='high';
  scene.place='A narrow hall';
  assert.deepEqual(hint(),known([],true));
  delete scene.place;
  writeFileSync(join(episode,'storyboard/first.png'),'two');
  assert.deepEqual(hint(),known(['s0001'],false));
  writeFileSync(join(episode,'storyboard/first.png'),'one');
  // A receipt from an earlier build keeps its status and claims no scope.
  const {diagnostics,...old}=saved;
  assert.deepEqual(Object.keys(diagnostics.shots),['s0001','s0002','s0003']);
  writeFileSync(receipt,JSON.stringify(old));
  assert.deepEqual(hint(),none);
  middle.shot.angle='eye';
  assert.deepEqual(hint(),{status:'stale',changedShotIds:undefined,sharedChanged:undefined,changeScope:'unknown'});
});

// Five directed shots in scene 1 and the opening of scene 2.
function sceneReading(t) {
  const {episode,board,scene,card,save,receipt}=cameraCase(t);
  const next={no:2,videoDirection:{stagedAction:false},pictureBeats:[{key:'n',opening:'The gate opens.'}]};
  board.STRUCTURE.sequences=[{scenes:[1,2]}];
  board.STRUCTURE.scenes.push(next);
  const add=(id,owner,beatKey)=>{
    const shot=structuredClone(card);
    Object.assign(shot,{id,scene:owner.no,moments:[{...card.moments[0],beatKey}]});
    shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,owner);
    board.SCENES.push(shot);
  };
  for (const id of ['s0002','s0003','s0004','s0005']) add(id,scene,'a');
  add('s0006',next,'n');
  save();
  const ids=['s0001','s0002','s0003','s0004','s0005'];
  const row=id=>({shotIds:[id],observation:'The blush reaches her ears in '+id+'.',alternative:'Show both hands in '+id+'.',reason:'Her hesitation changes the reply in '+id+'.'});
  const read=(verdict,{shotId,...extra}={})=>recordSceneCameraReview(episode,board,1,cameraReviewPacket(episode,board,1,undefined,shotId).revision,
    {reviewer:'Reader',independent:true,verdict,assessments:(shotId ? [shotId] : ids).map(row),...extra},undefined,shotId);
  const closed=()=>ids.filter(id=>{
    const {status}=evaluateSceneCameraReadiness(episode,board,1,undefined,id);
    const gate=()=>requireSceneCameraReviews(episode,board,[1],{},false,id);
    if (status==='ready') gate(); else assert.throws(gate,/camera_review_required/);
    return status!=='ready';
  });
  const status=()=>cameraStatusSummary(cameraReadinessSnapshot(episode,board),episode,1,ids);
  return {episode,board,scene,next,shots:board.SCENES,ids,row,read,closed,status,save,receipt};
}

test('a new approval says what won each frame, and a saved one is never asked',t=>{
  const {episode,board,ids,row,read,closed,receipt}=sceneReading(t);
  const attention=id=>({first:'Her ears redden in '+id+'.',change:'Her mouth closes after his reply in '+id+'.',rival:'His shoulder, 12 percent of the height, stays soft in '+id+'.'});
  const seen=(id,over)=>({...row(id),attention:{...attention(id),...over}});
  const record=(verdict,assessments,extra)=>recordReading(episode,board,1,cameraReviewPacket(episode,board,1).revision,
    {reviewer:'Reader',independent:true,verdict,assessments,...extra});
  const rest=ids.slice(1).map(id=>seen(id));
  assert.throws(()=>record('ready',ids.map(row)),/camera_review_attention: s0001, s0002, s0003, s0004, s0005 /);
  assert.throws(()=>record('ready',[seen('s0001',{rival:'None'}),...rest]),/camera_review_attention: s0001 /);
  assert.throws(()=>record('ready',[seen('s0001'),{...seen('s0002'),attention:attention('s0001')},...rest.slice(1)]),/camera_review_attention: s0002 /);
  assert.throws(()=>record('ready',[{...seen('s0001'),shotIds:['s0001','s0002']},...rest.slice(1)]),/camera_review_attention: s0001, s0002 /);
  // A partial objection approves the shots it leaves out, so only those answer.
  assert.throws(()=>record('needs_changes',ids.map(row),{openShotIds:['s0001']}),/camera_review_attention: s0002, s0003, s0004, s0005 /);
  record('needs_changes',[row('s0001'),...rest],{openShotIds:['s0001']});
  assert.deepEqual(closed(),['s0001']);
  rmSync(receipt);
  // An installed build reads the rows strictly, so the answers sit under diagnostics.
  const saved=record('ready',ids.map(id=>seen(id)));
  assert.deepEqual(saved.assessments,ids.map(row));
  assert.deepEqual(saved.diagnostics.attention.s0003,attention('s0003'));
  const {attention:_answers,...diagnostics}=saved.diagnostics;
  writeFileSync(receipt,JSON.stringify({...JSON.parse(readFileSync(receipt,'utf8')),diagnostics}));
  assert.deepEqual(closed(),[]);
  assert.equal(read('ready').verdict,'ready');
});

test('one scene reading approves each shot, and a later edit reopens that shot and the camera setups beside it',t=>{
  const {episode,board,scene,next,shots,ids,row,read,closed,status,save,receipt}=sceneReading(t);
  assert.deepEqual(Object.keys(read('ready').diagnostics.scoped),ids);
  const edits=[
    [()=>{shots[2].summary='She waits longer.';},['s0003']],
    [()=>{shots[2].shot.size='cu';},['s0002','s0003','s0004']],
    [()=>{shots[5].summary='The guard opens the gate.';},['s0005']],
    [()=>{next.title='The gate';},[]],
    [()=>{shots.splice(1,1);},['s0001','s0002','s0003']],
    [()=>{[shots[3],shots[4]]=[shots[4],shots[3]];},['s0003','s0004','s0005']],
    [()=>{scene.place='A narrow hall';},ids],
  ];
  const original=structuredClone(board.SCENES), {place,title}=scene;
  for (const [edit,expected] of edits) {
    edit();
    save();
    const present=ids.filter(id=>shots.some(s=>s.id===id));
    assert.deepEqual(present.filter(id=>evaluateSceneCameraReadiness(episode,board,1,undefined,id).status!=='ready'),expected.filter(id=>present.includes(id)),String(edit));
    shots.splice(0,shots.length,...structuredClone(original));
    Object.assign(scene,{place,title});
    delete next.title;
    save();
    assert.deepEqual(closed(),[]);
  }
  shots[2].shot.size='cu';
  save();
  // The scene itself still needs its full reading. Status names only what a shot reader has left.
  assert.equal(status().status,'stale');
  assert.deepEqual(status().recheckShotIds,['s0002','s0003','s0004']);
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]),/camera_review_required/);
  for (const shotId of ['s0002','s0003','s0004']) read('ready',{shotId});
  assert.deepEqual([closed(),status().recheckShotIds],[[],[]]);
  // On an older board one row for several shots compares them. It approves the scene and no single shot.
  board.STORY.shotVideoVersion=1;
  save();
  const {scoped}=read('ready',{assessments:[{...row('s0001'),shotIds:['s0001','s0002']},...['s0003','s0004','s0005'].map(row)]}).diagnostics;
  assert.deepEqual(Object.keys(scoped),['s0003','s0004','s0005']);
  // A receipt without the per-shot evidence keeps its own rule.
  const saved=JSON.parse(readFileSync(receipt,'utf8'));
  delete saved.diagnostics.scoped;
  writeFileSync(receipt,JSON.stringify(saved));
  shots[0].summary='She looks up.';
  save();
  assert.equal(evaluateSceneCameraReadiness(episode,board,1,undefined,'s0005').status,'stale');
  assert.equal(status().recheckShotIds,undefined);
});

test('every shot answers for a join whose end the board does not name',t=>{
  const {board,shots,ids,row,read,closed,save}=sceneReading(t);
  board.STORY.shotVideoVersion=1;
  delete shots[4].id;
  save();
  read('ready',{assessments:[...ids.slice(0,4),'shot-5'].map(row)});
  shots[0].summary='She looks up.';
  save();
  const present=()=>closed().filter(id=>id!=='s0005');
  assert.deepEqual(present(),['s0001']);
  shots[5].summary='The guard opens the gate.';
  save();
  assert.deepEqual(present(),ids.slice(0,4));
});

test('an objection that names its shots leaves the rest approved and cannot be cleared by another edit',t=>{
  const {episode,board,shots,ids,read,closed,save}=sceneReading(t);
  for (const [verdict,extra] of [['ready',{openShotIds:['s0003']}],['needs_changes',{openShotIds:['s0009']}],['needs_changes',{openShotIds:['s0003'],shotId:'s0003'}]])
    assert.throws(()=>read(verdict,extra),/camera_review_open_shots/);
  read('needs_changes',{openShotIds:['s0003']});
  assert.deepEqual(closed(),['s0003']);
  const fixed='The lower view shows the blush.';
  // Reading the same scene again cannot drop the objection or trade it for another.
  for (const [verdict,extra] of [['ready',{}],['needs_changes',{openShotIds:['s0004']}]])
    assert.throws(()=>read(verdict,{...extra,corrections:fixed}),/camera_review_unresolved/);
  assert.throws(()=>read('ready',{shotId:'s0003',corrections:fixed}),/camera_review_unresolved/);
  shots[0].summary='She looks up.';
  save();
  assert.throws(()=>read('ready',{shotId:'s0003',corrections:fixed}),/camera_review_unresolved/);
  // The first shot was never rejected, so its reader owes no correction.
  read('ready',{shotId:'s0001'});
  shots[2].shot.angle='low';
  save();
  assert.throws(()=>read('ready',{shotId:'s0003'}),/camera_review_resolution_required/);
  read('ready',{shotId:'s0003',corrections:fixed});
  assert.deepEqual(closed(),['s0002','s0004']);
  for (const shotId of ['s0002','s0004']) read('ready',{shotId});
  assert.deepEqual(closed(),[]);
  // A later rejection of one shot outranks the scene reading, and a sibling's edit does not lift it.
  read('needs_changes',{shotId:'s0001'});
  shots[4].summary='She leaves.';
  save();
  assert.deepEqual(closed(),['s0001','s0005']);
  // Undoing an approved correction does not bring the older scene reading back.
  shots[0].shot.angle='low';
  save();
  read('ready',{shotId:'s0001',corrections:fixed});
  shots[0].shot.angle='high';
  save();
  assert.ok(closed().includes('s0001'));
  assert.throws(()=>requireSceneCameraReviews(episode,board,[1]),/camera_review_required/);
});

test('a scene reading that approves only some shots answers for every earlier objection it drops',t=>{
  const {shots,ids,read,closed,save}=sceneReading(t);
  const corrections='The new view shows the blush.';
  // An objection to the whole scene stays whole until the scene is revised.
  read('needs_changes');
  assert.deepEqual(closed(),ids);
  assert.throws(()=>read('needs_changes',{openShotIds:['s0004'],corrections}),/camera_review_unresolved/);
  shots[3].summary='She waits longer.';
  save();
  assert.throws(()=>read('needs_changes',{openShotIds:['s0004']}),/camera_review_resolution_required/);
  read('needs_changes',{openShotIds:['s0004'],corrections});
  assert.deepEqual(closed(),['s0004']);
  // Another shot's edit cannot bury the named objection, or one recorded on a single shot.
  read('needs_changes',{shotId:'s0001'});
  shots[4].summary='She leaves.';
  save();
  assert.throws(()=>read('needs_changes',{openShotIds:['s0001','s0005'],corrections}),/camera_review_unresolved/);
  assert.throws(()=>read('needs_changes',{openShotIds:['s0004'],corrections}),/camera_review_unresolved/);
  read('needs_changes',{openShotIds:['s0001','s0004']});
  assert.deepEqual(closed(),['s0001','s0004']);
});

test('a scene reading approves only the evidence its reader was shown',t=>{
  const {episode,board,shots,row,read,closed,save}=sceneReading(t);
  const prepared=(no,id)=>cameraReviewPacket(episode,board,no,undefined,id);
  const seen=prepared(2);
  assert.equal(seen.crossSceneContext.previousShot.id,'s0005');
  shots[4].shot.size='cu';
  save();
  assert.throws(()=>recordSceneCameraReview(episode,board,2,seen.revision,
    {reviewer:'Reader',independent:true,verdict:'ready',assessments:[row('s0006')]}),/camera_review_stale/);
  // A shot reader follows the whole scene. A sibling's action that moves meanwhile needs another look, and later edits do not.
  const {revision,sceneActions}=prepared(1,'s0001');
  assert.equal(sceneActions.length,5);
  shots[4].summary='She leaves.';
  save();
  assert.notEqual(prepared(1,'s0001').revision,revision);
  // The last approval came from a scene reading, so a shot reader still answers for a flattened angle.
  for (const shot of shots) shot.shot.angle='low';
  save();
  read('ready');
  shots[2].shot.angle='eye';
  save();
  assert.ok(prepared(1,'s0003').unresolvedConflicts.some(c=>c.code==='camera_emotion_regression'));
  assert.deepEqual(closed(),['s0002','s0003','s0004']);
});

test('a shot with an explained conflict keeps comparing every camera setup in the scene',t=>{
  const {episode,board,scene,shots,row,read,closed,save}=sceneReading(t);
  shots[1].shot.info='Her chin drops.';
  shots[1].shot.directedFor=shots[1].shot.intentKey=intentKey(shots[1],scene);
  shots[4].shot.angle='low';
  save();
  const {unresolvedConflicts=[]}=cameraReviewPacket(episode,board,1);
  const explained=new Set(unresolvedConflicts.map(c=>c.shotId));
  assert.deepEqual([...explained],['s0002','s0003']);
  read('ready',{assessments:['s0001','s0002','s0003','s0004','s0005'].map(id=>({...row(id),...(explained.has(id) ? {conflictResolutions:
    unresolvedConflicts.filter(c=>c.shotId===id).map(({code,momentId})=>({code,...(momentId ? {momentId} : {}),justification:'The low view in s0005 restores her authority after '+id+'.'}))} : {})}))});
  assert.deepEqual(closed(),[]);
  shots[4].shot.angle='eye';
  save();
  assert.deepEqual(closed(),['s0002','s0003','s0004','s0005']);
});

test('a shot reader gets the camera reports about its own shot, as advice and never as a conflict to resolve', t => {
  const episode=mkdtempSync(join(tmpdir(),'sf-hold-run-')), directory=join(episode,'storyboard');
  t.after(()=>rmSync(episode,{recursive:true,force:true}));
  mkdirSync(directory);
  const card=(n,scene)=>({id:'s000'+n,scene,type:'points',duration:4,shot:{cameraWork:{technique:'camera.static',reason:'Reason '+n}}});
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[1,2,3].map(no=>({no,render:{mode:'generated_video'}}))},
    SCENES:[card(1,1),card(2,1),card(3,1),card(4,2),card(5,2),card(6,3)]};
  board.SCENES[5].shot.cameraWork={technique:'camera.dolly-in',cue:'He turns.',target:'the door',amplitude:'micro',scale:1.06};
  writeFileSync(join(directory,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  const packet=(no,id)=>cameraReviewPacket(episode,board,no,undefined,id);
  const told=p=>(p.advice ?? []).some(line=>line.startsWith('camera_hold_run: '));
  assert.ok(told(packet(1)) && told(packet(2,'s0005')));
  assert.ok(!told(packet(3)));
  assert.ok(!(packet(1).unresolvedConflicts ?? []).some(row=>row.code==='camera_hold_run'));
});

test('scene camera review tracks viewPerspective, exposes neighbor viewpoints, and flags flattened viewMode or viewPerspective as camera_emotion_regression', t => {
  const { episode, board, scene, card, assess, record, save } = cameraCase(t);
  card.visual = {
    camera: {
      view: {
        mode: 'ots',
        perspective: 'reflection',
        subject: 'Her reflection in the glass',
        subjectId: 'mina',
        viewerId: 'jun',
      },
    },
  };
  card.shot.directedFor = card.shot.intentKey = intentKey(card, scene);

  const scene2 = { no: 2, videoDirection: { stagedAction: false }, pictureBeats: [{ key: 'b', opening: 'The hall opens.' }] };
  const card2 = {
    id: 's0002', scene: 2, type: 'points', duration: 4,
    shot: {
      feel: 'Relief', info: 'The door opens onto the courtyard.',
      size: 'ws', angle: 'eye', depth: { mode: 'deep', planes: ['door', 'courtyard'] },
      cameraWork: { technique: 'camera.static', reason: 'Hold to let the light register.' },
    },
    visual: { camera: { view: { mode: 'front', perspective: 'objective', subject: 'The courtyard door' } } },
    moments: [{ id: 'open2', beatKey: 'b', visible: 'The door opens.', pictureNeed: 'opening' }],
  };
  card2.shot.directedFor = card2.shot.intentKey = intentKey(card2, scene2);
  board.STRUCTURE.sequences = [{ scenes: [1, 2] }];
  board.STRUCTURE.scenes.push(scene2);
  board.SCENES.push(card2);
  save();

  // Neighbor summaries expose viewMode and non-objective viewPerspective while omitting objective.
  const packet1 = cameraReviewPacket(episode, board, 1);
  assert.equal(packet1.crossSceneContext?.nextShot?.viewMode, 'front');
  assert.equal(packet1.crossSceneContext?.nextShot?.viewPerspective, undefined);
  const packet2 = cameraReviewPacket(episode, board, 2);
  assert.equal(packet2.crossSceneContext?.previousShot?.viewMode, 'ots');
  assert.equal(packet2.crossSceneContext?.previousShot?.viewPerspective, 'reflection');

  // Receipt schema accepts and persists viewPerspective on approved baseline.
  const approved = record(assess);
  assert.equal(approved.shotDirections?.s0001?.viewMode, 'ots');
  assert.equal(approved.shotDirections?.s0001?.viewPerspective, 'reflection');
  assert.equal(cameraReviewPacket(episode, board, 1).status, 'ready');

  // Flattening viewMode (ots -> front) and viewPerspective (reflection -> objective) with unchanged feel/info flags camera_emotion_regression.
  card.visual.camera.view.mode = 'front';
  card.visual.camera.view.perspective = 'objective';
  save();
  const flattened = cameraReviewPacket(episode, board, 1);
  assert.equal(flattened.status, 'stale');
  assert.ok(flattened.directionChanges?.s0001?.regressions.includes('view flattened (ots -> front)'));
  assert.ok(flattened.directionChanges?.s0001?.regressions.includes('perspective flattened (reflection -> objective)'));
  assert.ok(flattened.advice?.some(line => line.startsWith('camera_emotion_regression: s0001')));
  assert.ok(flattened.unresolvedConflicts?.some(c => c.code === 'camera_emotion_regression' && c.shotId === 's0001'));
});

test('scene camera review exposes composition and space, and emits non-blocking composition_position_unstaged advice', t => {
  const { episode, board, scene, card, assess, record, save } = cameraCase(t);
  card.shot.angle = 'eye';
  card.shot.composition = {
    mode: 'intentional', subject: 'mina', subjectKind: 'face',
    position: 'far-left', eyeHeight: 0.55, headroom: 'tight',
    lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
    reason: 'Pin her against the left edge'
  };
  card.shot.space = { line: 'Mina far left, empty doorway right' };
  card.shot.directedFor = card.shot.intentKey = intentKey(card, scene);
  card.visual = { locationId: 'room', character: ['mina'] };
  // Seed a centered spatial projection point (x ~ 0.50, y ~ 0.48) vs planned far-left / eyeHeight 0.55.
  board.SB_DOC = {
    spatialContinuity: {
      version: 1,
      places: {
        room: {
          actors: { mina: { height: 1.65, position: [0, 0, 0] } },
          cameras: { s0001: { position: [0, -3, 1.5], target: [0, 0, 1.5], lensMm: 50, width: 960, height: 540 } }
        }
      }
    }
  };
  save();

  const packet = cameraReviewPacket(episode, board, 1);
  assert.deepEqual(packet.shots[0].composition, card.shot.composition);
  assert.deepEqual(packet.shots[0].space, card.shot.space);
  assert.ok(packet.advice?.some(line => line.startsWith('composition_position_unstaged: s0001')));
  assert.ok(!(packet.unresolvedConflicts ?? []).some(c => c.code === 'composition_position_unstaged'));
  assert.ok(!(packet.cameraCoverage.routeProblems ?? []).some(p => p.includes('composition_position_unstaged')));

  // Advisory note never blocks ready approval.
  const receipt = record(assess);
  assert.equal(receipt.verdict, 'ready');
});

test('dialogue focus reaches preview and scoped packets as advice and keeps a defended hold ready',t=>{
  const {episode,board,scene,card,packet,record,assess,save}=cameraCase(t);
  card.moments[0].visible='Her smile fades.';
  card.visual={character:['a','b']};
  card.narration=[{character:'a',tts:'Stay.',delivery:'on_screen'}];
  card.shot.directedFor=card.shot.intentKey=intentKey(card,scene);
  save();
  const preview=compositionPreview(board,'a'.repeat(64),1,undefined,undefined,join(episode,'storyboard'));
  const found=preview.findings.filter(f=>f.code==='dialogue_focus_review');
  assert.equal(found.length,1);
  assert.equal(found[0].level,'warn');
  const before=packet();
  for (const p of [before,compactCameraPacket(episode,before),cameraReviewPacket(episode,board,1,undefined,card.id)]) {
    assert.equal(p.advice.filter(a=>a.startsWith('dialogue_focus_review:') && a.includes(found[0].message)).length,1);
    assert.ok(!p.unresolvedConflicts?.some(c=>c.code==='dialogue_focus_review'));
  }
  record({...assess,observation:'Her smile fades as he finishes.',alternative:'Cut to a single on her.',
    reason:'We see him notice the change in the same breath. A reverse would lose that timing.'});
  assert.equal(packet().revision,before.revision);
  assert.equal(evaluateSceneCameraReadiness(episode,board,1).status,'ready');
});
