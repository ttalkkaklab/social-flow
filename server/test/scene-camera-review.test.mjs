import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertCameraPrompt, cameraReviewPacket, recordSceneCameraReview, requireSceneCameraReviews } from '../dist/scene-camera-review.js';
import { cameraMoveWords, withSceneCamera } from '../dist/video-prompt.js';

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

test('scene camera prompts keep the move in its setup, separate lettering from speech and preserve ordered turns', () => {
  const scene = {no:1,directionDefaults:{cameraMoves:[{pictureBeat:'tray',technique:'camera.follow',
    cue:'Mina takes a step.',target:'Mina',path:'Past the pillar.',end:'The key in the tray.'}]}};
  const cards = [{id:'hook'},{id:'tray',pictureBeat:'tray',narration:[{tts:'Past the pillar.'}]},{id:'answer',narration:[{tts:'Here it is.'}]}];
  const prompt = '[Shot 1] The label reads "Keys".\n[Shot 2] Follow Mina to the tray. Mina says “Past the pillar.”\n[Shot 3] Ari replies 「Here it is.」';
  const check = text => assertCameraPrompt(scene,cards,text);
  check(prompt);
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
