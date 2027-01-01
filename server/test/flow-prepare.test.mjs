import {intentKey} from '../dist/viewer-intent.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareFlow, sizeFlowFixture } from '../dist/flow-prepare.js';
import { cameraReviewPacket, recordSceneCameraReview } from '../dist/scene-camera-review.js';
import { attended } from './workflow-fixture.mjs';
import { shotAssignment, withMomentGuides } from '../dist/shot-composition.js';
import { guideImageBasis, sceneImageDirection, startImageBasis } from '../dist/shot-image-basis.js';
import { readBoard, serializeBoard } from '../dist/storyboard.js';
import { ROUTES } from '../dist/handlers.js';
import { TOOLS } from '../dist/tools.js';
import { isBillableTool } from '../dist/usage-ledger.js';
import { selectedVideoTool } from '../dist/video-routing.js';

const sha = data=>createHash('sha256').update(data).digest('hex');
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'social-flow-test-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const channel = join(root,'channel'), episode = join(channel,'episodes','pilot'), dir = join(episode,'storyboard');
  mkdirSync(dir,{recursive:true});
  const file = join(dir,'scenes.js');
  const states = ['The case is closed.', 'The latch lifts.', 'The case opens.'];
  const scene = {no:1,render:{mode:'generated_video'},videoDirection:{fps:24},
    pictureBeats:[{key:'case',setupId:'table',opening:states[0],summary:'The case opens.'}]};
  const shot = withMomentGuides({scene:1,id:'s0001',type:'points',duration:4,referenceImage:'start.png',narration:[],
    shot:{cameraWork:{technique:'camera.static',reason:'Watch the latch.'},
      videoDesign:{before:states[0],action:states[1],after:states[2]}},
    sound:{audioSource:'video',diegetic:'One soft click.'},visual:{},
    boundaryBefore:{kind:'scene_start',reason:'Establish the case.'},
    moments:states.map((visible,i)=>({id:'m'+i,beatKey:'case',visible,pictureNeed:i?'none':'opening'})),
    videoDirection:{prompt:'Hold a tight insert. One soft click.'}});
  Object.assign(shot.shot,{size:'cu',angle:'eye',depth:{mode:'shallow',focus:'latch'}});
  shot.shot.feel='Suspense';
  shot.shot.info='The first small movement gives away the outcome.';
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  const board = {STORY:{shotVideoVersion:2,language:'en'},STRUCTURE:{scenes:[scene]},SCENES:[shot]};
  writeFileSync(join(dir,'start.png'),image);
  const save = ()=>writeFileSync(file,serializeBoard(board));
  const args = {action:'inspect',episode};
  const run = (fields={})=>{save();return prepareFlow({...args,...fields}).units[0];};
  return {root,channel,episode,dir,file,scene,shot,board,save,args,run};
}

test('the MCP inspection is idempotent, cannot execute and never initializes routing or rewrites the board', async t=>{
  const {episode,file,shot,save,args,run} = fixture(t);
  save();
  const before = readFileSync(file), tree = readdirSync(episode,{recursive:true});
  const read = async ()=>JSON.parse((await ROUTES.flow_prepare(args)).content[0].text);
  const report = await read();
  assert.deepEqual(await read(),report);
  assert.equal(report.executable,false);
  assert.equal(report.quote,null);
  assert.equal(report.boardSha256,sha(before));
  assert.equal(TOOLS.find(t=>t.name==='flow_prepare').annotations.readOnlyHint,true);
  assert.equal(isBillableTool('flow_prepare'),false);
  assert.equal(selectedVideoTool({engine:'google-flow',operation:'image'}),undefined);
  const unit = report.units[0];
  assert.deepEqual(unit.blockers,[]);
  assert.equal(unit.takeKey,'1-s0001');
  assert.equal(unit.inputs[0].source.sha256,sha(image));
  assert.match(unit.prompt.rendered,/Open on Start The case is closed\. Then The latch lifts\. Then The case opens\./);
  assert.match(unit.prompt.rendered,/Storyboard camera/);
  assert.equal(unit.length.pilot.bodyFrames,96);
  for (const invalid of [{action:'run'},{consent:true},{episode:'relative'},{part:'s0001'},{sceneNo:1,part:'missing'}])
    await assert.rejects(ROUTES.flow_prepare({...args,...invalid}));
  assert.deepEqual(readFileSync(file),before);
  assert.deepEqual(readdirSync(episode,{recursive:true}),tree);
  delete shot.duration;
  assert.equal(run().length.source,'empty');
  shot.performance = [{kind:'action',text:'Wait.',durationSeconds:5},{kind:'action',text:'Lift.'}];
  const incomplete = run();
  assert.equal(incomplete.length.minimumSeconds,5);
  assert.equal(incomplete.length.pilot,null);
  assert.ok(incomplete.blockers.includes('shot_time_unknown'));
});

test('a full-length edit preserves the signed card, while a real trim stays blocked', async t=>{
  const {shot,run,args,file}=fixture(t);
  shot.edit={in:0,out:4};
  const original=run();
  const bytes=readFileSync(file);
  assert.ok(!original.blockers.includes('pilot_edit_unsupported'));
  const summary=JSON.parse((await ROUTES.flow_prepare({...args,detail:'summary'})).content[0].text);
  assert.deepEqual(summary.units[0].blockers,original.blockers);
  assert.equal(summary.units[0].seconds,4);
  assert.ok(!('prompt' in summary.units[0]) && !('inputs' in summary.units[0]));
  assert.deepEqual(readFileSync(file),bytes);
  for (const edit of [{in:0,out:3.99},{in:1,out:4},{out:4.01},{in:1},{in:0,out:4,continuousTake:'a'}]) {
    shot.edit=edit;
    assert.ok(run().blockers.includes('pilot_edit_unsupported'),JSON.stringify(edit));
  }
});

test('preserve original performance, parts, multi-card groups and the two clocks', t=>{
  const {board,shot,scene,run,episode} = fixture(t);
  const grid = {min:72,max:240,step:24,offset:0,fps:24};
  assert.deepEqual(sizeFlowFixture(4,.4,grid,[4,6,8]),{bodyFrames:96,tailFrames:10,editFrames:132,seconds:6});
  assert.equal(sizeFlowFixture(3.75,.25,grid,[4,5]).seconds,5);
  assert.equal(sizeFlowFixture(10,.25,grid,[10,11]).seconds,null);
  const second = {...shot,id:'s0002'};
  board.SCENES.push(second);
  const key = 'g'+sha(JSON.stringify([1,1,['s0001','s0002']]));
  const state = join(episode,'.work/video-routing/state.json');
  mkdirSync(join(episode,'.work/video-routing'),{recursive:true});
  writeFileSync(state,JSON.stringify({version:1,jobs:{},shotGroups:{1:{version:1,groups:[{key,shotIds:['s0001','s0002']}]}}}));
  const grouped = run({sceneNo:1,part:'s0001'});
  assert.equal(grouped.part,key);
  assert.ok(grouped.blockers.includes('h3_group_unsupported'));
  assert.equal(grouped.shots.length,2);
  writeFileSync(state,JSON.stringify({version:2,jobs:{}}));
  assert.throws(()=>run(),/flow_state_unsupported/);
  rmSync(state);
  board.STORY.shotVideoVersion=1;
  delete shot.moments;
  delete shot.duration;
  shot.performance = ['Wait.','Lift.'].map(text=>({kind:'action',text,durationSeconds:3}));
  assert.equal(run().length.minimumSeconds,6);
  delete board.STORY.shotVideoVersion;
  assert.ok(run().blockers.includes('multiple_cards_unsupported'));
  scene.parts = [{from:'s0002',videoDirection:{prompt:'Second part.'}}];
  assert.equal(run({sceneNo:1,part:'B'}).takeKey,'1-B');
  delete scene.parts;
  board.SCENES.pop();
  scene.frames = {start:'start.png'};
  scene.videoDirection.prompt='Hold still.';
  board.PRODUCTION={mode:'no_video'};
  assert.equal(run().takeKey,'1');
  assert.ok(run().blockers.includes('no_video'));
});

test('keep voice-only thoughts, distinguish owners sharing bytes and reject escaped or stale sources', t=>{
  const {dir,root,shot,board,channel,run} = fixture(t);
  const tts = {language:'en',engine:'elevenlabs',model:'eleven_v4'};
  const audio = Buffer.from('RIFF0000WAVEdata');
  const folder = join(channel,'assets/characters/mina');
  mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,'identity.md'),'# Mina');
  writeFileSync(join(folder,'voice.wav'),audio);
  const person = {id:'mina',voiceOnly:true,tts,voiceReference:{path:'../../../assets/characters/mina/voice.wav',sha256:sha(audio),tts}};
  writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina',source:'../../../assets/characters/mina/identity.md'}]}));
  board.SB_DOC = {characters:[person],props:['case','key'].map(id=>({id,imageUrl:'start.png'}))};
  shot.visual.props=['case','key'];
  shot.narration=[{id:'thought',speaker:'mina',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Keep it.'}];
  shot.videoDirection.prompt = 'Mina thinks in the voice of {mina.voice}: "Keep it."';
  const unit = run();
  assert.deepEqual(unit.inputs.map(i=>i.role),['start','voice','prop','prop']);
  assert.equal(unit.inputs[1].alias,undefined);
  assert.equal(unit.inputs[1].source.sha256,sha(audio));
  assert.equal(unit.inputs[2].alias,unit.inputs[3].alias);
  assert.ok(unit.blockers.includes('pinned_voice_unsupported'));
  assert.equal(unit.turns[0].kind,'inner_thought');
  assert.ok(unit.blockers.includes('shot_acting_required'));
  assert.equal(unit.prompt.nodes.find(n=>n.kind==='line').turnId,'thought');
  shot.videoDirection.prompt += ' "Keep it."';
  assert.ok(run().blockers.includes('turn_order_mismatch'));
  writeFileSync(join(folder,'voice.wav'),Buffer.from('RIFF0000WAVEchanged'));
  assert.equal(run().inputs[1].problem,'source_changed');
  writeFileSync(join(root,'outside.png'),image);
  symlinkSync(join(root,'outside.png'),join(dir,'escape.png'));
  for (const name of ['escape.png','https://invalid.example/image.png']) {
    shot.referenceImage=name;
    const report=run();
    assert.equal(report.inputs[0].source,undefined);
    assert.ok(report.blockers.includes('shot_image_required'));
  }
});

test('prepareFlow blocks stale angle-dependent opening, guide and prompt evidence while legacy replay stays recoverable', t=>{
  const {dir,shot,board,args,save,run} = fixture(t);
  board.FORMAT='9x16';
  shot.shot.render={mode:'generated_video'};
  shot.shot.angle='eye';
  shot.moments[1].pictureNeed='required';
  writeFileSync(join(dir,'guide.png'),image);
  const openingGuide=shot.visual.guideFrames[0];
  openingGuide.path='start.png';
  openingGuide.sha256=sha(image);
  const midGuide={id:'m1',momentIds:['m1'],triggers:['continuity'],picture:shot.moments[1].visible,required:true,path:'guide.png',sha256:sha(image)};
  shot.visual.guideFrames.push(midGuide);
  openingGuide.basis=guideImageBasis(shot,openingGuide,board);
  midGuide.basis=guideImageBasis(shot,midGuide,board);
  shot.pictureSources={shot_reference:{image:'start.png',opening:shot.moments[0].visible,basis:startImageBasis(shot,board.FORMAT,sceneImageDirection(board,shot))}};
  shot.videoPromptBasis=shotAssignment(board,1,'s0001');
  const fresh=run();
  for (const b of ['shot_image_stale','moment_image_stale','shot_prompt_stale'])
    assert.ok(!fresh.blockers.includes(b),b);

  // Change only angle with unchanged image bytes and unchanged saved prompt.
  shot.shot.angle='high';
  save();
  const stale=prepareFlow(args).units[0];
  assert.ok(stale.blockers.includes('shot_image_stale'));
  assert.ok(stale.blockers.includes('moment_image_stale'));
  assert.ok(stale.blockers.includes('shot_prompt_stale'));

  // Historical recovery (legacy=true) does not inject these blockers into older signed manifests.
  const recovered=prepareFlow(args,false,true,true,true).units[0];
  for (const b of ['shot_image_stale','moment_image_stale','shot_prompt_stale'])
    assert.ok(!recovered.blockers.includes(b),b);
});

test('prepareFlow reports camera review readiness outside hashed digests and confines evidence reads to the channel', t=>{
  const {dir,root,episode,shot,save,args}=fixture(t);
  save();
  const missing=prepareFlow(args);
  assert.ok(missing.blockers.includes('camera_review_required'));
  assert.equal(missing.cameraReviews[0].status,'missing');
  // Camera review status stays outside the signed inspection digest so historical recovery hashes stay intact.
  const loadedBoard=readBoard(join(dir,'scenes.js')).win;
  const packet=cameraReviewPacket(episode,loadedBoard,1);
  recordSceneCameraReview(episode,loadedBoard,1,packet.revision,attended({
    reviewer:'Second director',independent:true,verdict:'ready',
    assessments:[{shotIds:['s0001'],observation:'Latch fills frame.',alternative:'Wider table view.',reason:'Keep latch readable.'}],
  }));
  const ready=prepareFlow(args);
  assert.ok(!ready.blockers.includes('camera_review_required'));
  assert.equal(ready.cameraReviews[0].status,'ready');
  assert.equal(ready.inspectionSha256,missing.inspectionSha256);
  assert.equal(ready.units[0].previewSha256,missing.units[0].previewSha256);

  // Editing camera direction stales the review and re-raises camera_review_required.
  shot.shot.angle='high';
  save();
  const stale=prepareFlow(args);
  assert.ok(stale.blockers.includes('camera_review_required'));
  assert.equal(stale.cameraReviews[0].status,'stale');

  // Corrupt JSON receipt reports invalid instead of crashing inspection.
  writeFileSync(join(episode,'.work/scene-camera-reviews/1.json'),'{not valid json');
  const invalid=prepareFlow(args);
  assert.ok(invalid.blockers.includes('camera_review_required'));
  assert.equal(invalid.cameraReviews[0].status,'invalid');

  // Symlinked picture outside channel is caught by confined readiness check (even after removing the corrupt receipt).
  rmSync(join(episode,'.work/scene-camera-reviews/1.json'));
  writeFileSync(join(root,'escaped.png'),image);
  symlinkSync(join(root,'escaped.png'),join(dir,'escaped-pic.png'));
  shot.visual.frames={end:'escaped-pic.png'};
  save();
  const escaped=prepareFlow(args);
  assert.ok(escaped.blockers.includes('camera_review_required'));
  assert.equal(escaped.cameraReviews[0].status,'invalid');
  assert.match(escaped.cameraReviews[0].reason ?? '',/outside_channel/);
});

test('structured Flow places native lines at the selected beat and rejects ambiguous cues',async t=>{
  const {board,scene,shot,run}=fixture(t);
  const {resolveAction,actionReceipts,actionResidual}=await import('../dist/action-spec.js');
  const {bindScenePrompt,boardCameraDirections}=await import('../dist/storyboard.js');
  scene.pictureBeats=shot.moments.map((m,i)=>{
    m.beatKey='case'+i;
    return {key:m.beatKey,opening:m.visible,summary:m.visible,setupId:'table',...(i===2?{scenarioEvents:['response']}:{})};
  });
  shot.narration=[{speaker:'mina',delivery:'off_screen',tts:'Wait.',scenarioLine:'response'},
    {speaker:'mina',delivery:'off_screen',tts:'Now.'}];
  const draft={version:1,source:'The case is closed.',entities:{latch:'the latch'},
    motions:[{id:'slide',actor:'latch',shot:shot.id,moment:'m1',kind:'solo',profiles:[],verb:'advance',path:'forward',rhythm:'carry',effects:[]}]};
  const result=resolveAction(board,sha('a'),{path:'.',expectedSha256:sha('a'),sceneNo:1,draft,route:'google_flow'});
  scene.actionSpec=result.draft;
  board.STORY.actionReceipts=actionReceipts(board);
  shot.moments=result.shots[0].moments;
  shot.shot.videoDesign.action=shot.moments[1].visible;
  const bind=words=>{
    shot.videoDirection.prompt=bindScenePrompt(scene,[shot],boardCameraDirections(board,words).cameraParts[0],actionResidual(scene,shot.id));
    shot.videoPromptBasis=shotAssignment(board,1,shot.id);
  };
  bind();
  const unit=run();
  assert.match(unit.prompt.rendered,/advances forward smoothly\.\s+"Wait\."\s+"Now\."\s+Then The case opens\./);
  assert.equal(unit.prompt.nodes.filter(n=>n.kind==='line').length,2);
  assert.doesNotMatch(unit.prompt.rendered,/One soft click/);
  assert.ok(unit.blockers.includes('pinned_voice_unsupported'));
  // A draft bound for the episode's saved model, or before the pace was written, is still the protected draft.
  const held=shot.shot.cameraWork;
  shot.shot.cameraWork={technique:'camera.dolly-in',cue:'The latch lifts.',target:'the latch',amplitude:'micro',scale:1.08};
  for (const words of [undefined,'plain','h3','seedance25']) {
    bind(words);
    assert.ok(!run().blockers.includes('action_projection_drift'),String(words));
  }
  shot.shot.cameraWork=held;
  scene.pictureBeats[1].scenarioEvents=['response'];
  bind();
  assert.ok(run().blockers.includes('action_projection_drift'));
  delete scene.actionSpec;
  assert.throws(()=>run(),/adoption record/);
});

test('a single Flow take verifies its adjacent joins despite an unrelated legacy edit',t=>{
  const {board,shot,run}=fixture(t);
  board.SCENES=['s0002','s0003','s0001','s0004'].map(id=>({...structuredClone(shot),id}));
  board.SCENES[0].edit={continuousTake:'old'};
  const scope={sceneNo:1,part:'s0001'};
  assert.equal(run(scope).length.handleSeconds,0);
  board.SCENES[3].edit={unknown:true};
  assert.ok(run(scope).blockers.includes('edit_plan_unverified'));
});

test('Flow inspection follows the effective camera decision on a single shot and reports newer shot objections',async t=>{
  const {episode,file,save,args}=fixture(t);
  save();
  const board=readBoard(file).win;
  const scope={...args,sceneNo:1,part:'s0001'};
  assert.equal(prepareFlow(scope).cameraReviews[0].revision,cameraReviewPacket(episode,board,1,undefined,scope.part).revision);
  const record=(id,verdict)=>{
    const {revision}=cameraReviewPacket(episode,board,1,undefined,id);
    recordSceneCameraReview(episode,board,1,revision,attended({
      reviewer:'Camera reader',independent:true,verdict,
      assessments:[{shotIds:['s0001'],observation:'The thumb hides the latch.',alternative:'Shift the camera left.',reason:'The latch reveals the break-in.'}],
    }),undefined,id);
  };
  record(scope.part,'ready');
  const approved=prepareFlow(scope);
  assert.equal(approved.cameraReviews[0].status,'ready');
  assert.ok(!approved.blockers.includes('camera_review_required'));
  record(undefined,'ready');
  record(scope.part,'needs_changes');
  const inspect=async input=>JSON.parse((await ROUTES.flow_prepare({...input,detail:'summary'})).content[0].text);
  const revised=await inspect(scope);
  assert.equal(revised.cameraReviews[0].status,'needs_changes');
  const all=await inspect(args);
  assert.ok(all.blockers.includes('camera_review_required'));
  assert.equal(all.cameraReviews[0].shotOverrides[0].status,'needs_changes');
});

test('fresh object close-ups preserve authored cuts and enforce the required subject without rewriting replay',t=>{
  const {shot,scene,save,args,file}=fixture(t);
  const visible='The number on the key becomes legible.';
  Object.assign(shot.moments[0],{visible,requiresRead:true,readWindow:{start:0.2,end:1}});
  scene.pictureBeats[0].opening=visible;
  Object.assign(shot.shot,{info:visible,cutRole:'insert',why:'Read the number.',depth:{mode:'shallow',focus:'key'}});
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  shot.visual.camera={view:{mode:'front',subjectType:'detail',subject:'The key',crop:'Only the key fills the frame.',reason:'See the number.'}};
  delete shot.visual.guideFrames;
  Object.assign(shot,withMomentGuides(shot));
  shot.videoDirection.prompt='The latch clicks.';
  const run=()=>{save();return prepareFlow(args).units[0];};
  const prior=()=>prepareFlow(args,false,false,false,false,false,false,{...readBoard(file),previousFraming:true},true).units[0];
  const fresh=run();
  assert.deepEqual(fresh.blockers,[]);
  assert.ok(prior().blockers.includes('shot_setup_change'));
  assert.match(fresh.prompt.rendered,/Close-up of the subject/);
  const line=fresh.prompt.rendered.split('\n').find(l=>l.startsWith('Close-up of the subject'));
  for (const saved of [line+'\nThe latch clicks.', 'The latch clicks.\n'+line]) {
    shot.videoDirection.prompt=saved;
    assert.deepEqual(run().blockers,[]);
  }
  for (const cut of ['Close-up of the subject.', 'Close-up of the key.', 'Cut to the latch.',line,'\n'+line+'\n'+line]) {
    shot.videoDirection.prompt='The latch clicks. '+cut;
    assert.ok(run().blockers.includes('shot_setup_change'),cut);
  }
  shot.videoDirection.prompt='The latch clicks.';
  shot.shot.size='ecu';
  const correct=run();
  assert.deepEqual(correct.blockers,[]);
  assert.equal(correct.previewSha256,prior().previewSha256);
  Object.assign(shot.visual.camera.view,{subject:'White mug',crop:'Only the white mug fills the screen.'});
  assert.ok(run().blockers.includes('moment_coverage_conflict'));
  assert.ok(!prior().blockers.includes('moment_coverage_conflict'));
});

test('a moving Flow shot states its pace without the scene hold rule, and words already sent stay exact',t=>{
  const {shot,scene,save,args,file}=fixture(t);
  scene.directionDefaults={cameraPolicy:'Hold unless a visible cue asks it to move.',axis:'The latch on the left.'};
  shot.shot.cameraWork={technique:'camera.dolly-in',cue:'The latch lifts.',target:'the latch',amplitude:'micro',scale:1.08};
  shot.shot.intentKey=shot.shot.directedFor=intentKey(shot,scene);
  shot.videoDirection.prompt='One soft click.';
  const words=()=>{save();return prepareFlow(args).units[0].prompt.rendered;};
  const sent=()=>prepareFlow(args,false,false,false,false,false,false,{...readBoard(file),previousFraming:true},true).units[0].prompt.rendered;
  assert.match(words(),/The camera slowly pushes in toward the latch\./);
  assert.doesNotMatch(words(),/Hold unless/);
  assert.match(words(),/The latch on the left/);
  assert.match(sent(),/The camera pushes in toward the latch\./);
  assert.match(sent(),/Hold unless/);
  // A draft saved before the pace was written is not reworded behind the author's back.
  const line=sent().split('\n').find(l=>l.startsWith('[Storyboard camera]'));
  shot.videoDirection.prompt=line+'\nOne soft click.';
  assert.ok(words().includes(line));
  shot.shot.cameraWork={technique:'camera.static',reason:'Watch the latch.'};
  shot.videoDirection.prompt='One soft click.';
  assert.match(words(),/Hold unless/);
});
