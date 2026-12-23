import {intentKey} from '../dist/viewer-intent.js';
import action from '../../skills/storyboard/references/action-exchanges.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareFlow, sizeFlowFixture } from '../dist/flow-prepare.js';
import { cameraReviewPacket, recordSceneCameraReview } from '../dist/scene-camera-review.js';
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

test('only current requests bind optics, once and before camera validation',t=>{
  const {shot,args,save,run}=fixture(t);
  shot.shot.depth={mode:'deep',planes:['the case','the door']};
  const prompt=run().prompt.rendered;
  assert.match(prompt,/Deep depth of field/);
  assert.doesNotMatch(prepareFlow(args,false,true).units[0].prompt.rendered,/Deep depth of field/);
  shot.videoDirection.prompt+=' '+prompt.match(/Deep depth of field[^.]+\./)[0];
  save();
  assert.equal(run().prompt.rendered.match(/Deep depth of field/g)?.length,1);
  shot.shot.depth={mode:'shallow',focus:'the case. The camera quickly pushes in.'};
  assert.ok(run().blockers.includes('scene_camera_conflict'));
});

test('a quiet insert in a staged scene keeps its own landing and timing in the Flow request', t=>{
  const {shot,scene,run}=fixture(t);
  scene.videoDirection.stagedAction=true;
  scene.videoDirection.actionPace='continuous';
  scene.pictureBeats.push({key:'run',setupId:'road',action:{exchange:'race',phase:'start'},opening:'The runners start.',summary:'The race starts.'});
  shot.shot.feel='Relief after the long wait.';
  shot.shot.info='The courier has made it.';
  shot.shot.landing={subject:'The brass latch',crop:'Close-up with both hinges visible.'};
  shot.videoDirection.prompt=action.actionLead(scene)+'\n'+shot.videoDirection.prompt;
  const unit=run();
  assert.equal(unit.authoredAction,true);
  assert.doesNotMatch(unit.prompt.rendered,/fast-paced|Relief after|courier has made/);
  assert.match(unit.prompt.rendered,/The brass latch.*both hinges/);
  shot.videoDirection.prompt+=' End on the empty lid with the latch out of frame.';
  assert.ok(run().blockers.includes('scene_camera_conflict'));
});

test('prepareFlow reports required non-voiceOnly episode cast for Flow character registration', t=>{
  const {dir,channel,board,save,args} = fixture(t);
  const folder = join(channel,'assets/characters/mina');
  mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,'identity.md'),'# Mina');
  writeFileSync(join(folder,'face.png'),image);
  writeFileSync(join(folder,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'},{id:'narrator',voiceOnly:true}]}));
  board.SB_DOC = {characters:[{id:'mina'},{id:'narrator',voiceOnly:true}]};
  save();
  const report = prepareFlow(args);
  assert.deepEqual(report.requiredCharacters,[{owner:'mina',slot:'mina.face',face:sha(image)}]);
  assert.ok(report.blockers.includes('character_registration_required'));
  assert.ok(report.requires.includes('character_registration'));
});

test('a conflicting opening crop blocks Flow and localized turn cues survive inspection',t=>{
  const {shot,run}=fixture(t);
  shot.shot.size='ms';
  shot.videoDirection.prompt='Chest up, hold on the sailor.';
  assert.ok(run().blockers.includes('shot_framing_conflict'));
  shot.videoDirection.prompt='Mina speaks in the voice of {mina.voice}: "Đợi nhé."';
  shot.narration=[{speaker:'mina',tts:'Đợi nhé.',delivery:'on_screen',acting:{direction:'작게 속삭인다.',visual:'She lowers her eyes.'}}];
  const unit=run();
  assert.ok(!unit.blockers.includes('video_prompt_language'));
  assert.match(unit.prompt.rendered,/She lowers her eyes. 작게 속삭인다.\nMina speaks/);
  assert.equal(unit.prompt.rendered.split('Đợi nhé.').length,2);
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

test('Flow checks reference framing and includes the horizontal bearing in the actual draft', t=>{
  const {shot,run}=fixture(t);
  shot.shot.coverage={azimuth:145,referenceAzimuth:35,referenceUse:'composition',
    viewDescription:'Look across the latch.',angleReason:'Reveal the gap.'};
  assert.ok(run().blockers.includes('shot_reference_angle_conflict'));
  shot.shot.coverage.referenceUse='continuity';
  const result=run();
  assert.equal(result.prompt.continuityOnly,true);
  assert.match(result.prompt.rendered,/Horizontal camera bearing 145 degrees/);
  assert.ok(!result.blockers.includes('shot_reference_angle_conflict'));
  shot.videoDirection.prompt+=' From 34 degrees nearer his front. From 34 degrees closer to profile.';
  assert.ok(run().blockers.includes('shot_azimuth_conflict'));
});

test('prepareFlow reports camera review readiness outside hashed digests and confines evidence reads to the channel', t=>{
  const {dir,root,episode,board,shot,save,args}=fixture(t);
  save();
  const missing=prepareFlow(args);
  assert.ok(missing.blockers.includes('camera_review_required'));
  assert.equal(missing.cameraReviews[0].status,'missing');
  // Camera review status stays outside the signed inspection digest so historical recovery hashes stay intact.
  const loadedBoard=readBoard(join(dir,'scenes.js')).win;
  const packet=cameraReviewPacket(episode,loadedBoard,1);
  recordSceneCameraReview(episode,loadedBoard,1,packet.revision,{
    reviewer:'Second director',independent:true,verdict:'ready',
    assessments:[{shotIds:['s0001'],observation:'Latch fills frame.',alternative:'Wider table view.',reason:'Keep latch readable.'}],
  });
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
  const bind=()=>{
    shot.videoDirection.prompt=bindScenePrompt(scene,[shot],boardCameraDirections(board).cameraParts[0],actionResidual(scene,shot.id));
    shot.videoPromptBasis=shotAssignment(board,1,shot.id);
  };
  bind();
  const unit=run();
  assert.match(unit.prompt.rendered,/advances forward smoothly\.\s+"Wait\."\s+"Now\."\s+Then The case opens\./);
  assert.equal(unit.prompt.nodes.filter(n=>n.kind==='line').length,2);
  assert.doesNotMatch(unit.prompt.rendered,/One soft click/);
  assert.ok(unit.blockers.includes('pinned_voice_unsupported'));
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
