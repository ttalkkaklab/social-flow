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
  mkdirSync(join(dir, 'storyboard'), { recursive: true });
  writeFileSync(join(dir, 'storyboard', 'scenes.js'), `window.STORY=${JSON.stringify(board.STORY)};window.STRUCTURE=${JSON.stringify(board.STRUCTURE)};window.SCENES=${JSON.stringify(board.SCENES)};`);
  const packet = cameraReviewPacket(dir, board, 1);
  assert.ok(packet.advice?.some(line => line.startsWith('camera_move_overload:')));
  assert.ok(packet.advice?.some(line => line.startsWith('camera_landing_unpinned:')));
  assert.ok(!(packet.cameraCoverage.routeProblems ?? []).some(p => p.startsWith('camera_move_overload') || p.startsWith('camera_landing_unpinned')));
  const receipt = recordSceneCameraReview(dir, board, 1, packet.revision, {
    reviewer: 'tester', independent: true, verdict: 'ready',
    assessments: [{ shotIds: ['clash'], observation: 'ok', alternative: 'static', reason: 'push fits beat' }]
  });
  assert.equal(receipt.verdict, 'ready');
});
