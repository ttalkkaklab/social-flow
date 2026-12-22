import {research} from './fixtures/asset-research.mjs';
import {intentKey,managed} from '../dist/viewer-intent.js';
import { prepareVideoImages } from '../dist/video-image-inputs.js';
import { bindDraftCamera } from '../dist/video-prompt.js';
import { setupProject, png, reviewedFixture } from './workflow-fixture.mjs';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { previousAttempts, planManagedVideo, planVideo, executeVideo, routeLegacyVideo, routingContext, approveVideo, sceneVideoTiming, readShotVideoTiming, videoStatus } from '../dist/video-routing.js';
import { buildLtxApiBody } from '../dist/ltx-api-video.js';
import { generateWithReferences, seedanceReferenceSchema } from '../dist/seedance-client.js';
import { buildVeoBody } from '../dist/veo-video.js';
import { openingPrompt, sceneCastProse } from '../dist/msr-opening.js';
import { VIDEO_ADAPTERS, videoCatalog, speechVideoCapabilities } from '../dist/video-registry.js';
import { videoTransaction } from '../dist/video-state.js';
import { recordVideoSubmission, recordVideoTokens } from '../dist/video-events.js';
import { manageSpeech } from '../dist/speech.js';
import { config } from '../dist/config.js';
import { refreshGenaiVideoCatalog } from '../dist/astra-genai-video.js';
import { dispatchVideo, ROUTES } from '../dist/handlers.js';
import {readBoard} from '../dist/storyboard.js';
import { guideImageBasis, sceneImageDirection, startImageBasis, stagedPictureBasis, stagedPictureKey } from '../dist/shot-image-basis.js';
import { TOOLS } from '../dist/tools.js';
import { astraGenaiBaseUrl } from '../dist/astra-genai-client.js';
import { verifyHiggsfieldOutput } from '../dist/higgsfield-video.js';
import { assertSceneDialogue } from '../dist/scene-prompt.js';
import { genaiSceneBody, genaiSceneFrames, resolveScenePrompt, sceneLabels } from '../dist/genai-scene.js';
const require = createRequire(import.meta.url);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const settings = require('../../skills/_shared/model-settings.js');
const selection = { engine:'seedance', model:'dreamina-seedance-2-0-fast-260128', resolution:'720p' };
// What GET /v1/models lists for scene mode on the distilled model; voices are what voice binding reads.
const sceneCatalog = [{id:'ltx-2.5-22b-distilled', kind:'video', modes:['image2video','scene'], parameters_by_mode:{image2video:['num_frames']},
  scene:{prompt:{max_chars:2000}, voices:{max:2, max_seconds:10}}}];
// The prompt a GenAI scene's model reads: each placeholder replaced with the number the gateway gives it.
const numbered = plan => resolveScenePrompt(plan.args.prompt, sceneLabels(plan.args));
// A fake gateway for GenAI scenes. GET /v1/models lists sceneCatalog, uploads are refused so files travel inline,
// validation compiles the posted scene the way the gateway numbers it, and a submission is recorded and refused (422),
// so nothing renders. Calls are recorded for the test to assert; nothing is asserted inside the mock.
function sceneGateway(t) {
 const calls = [], submitted = [];
 t.mock.method(globalThis,'fetch',async (url, options) => {
   const endpoint = new URL(url).pathname;
   calls.push(options.method + ' ' + endpoint);
   if (endpoint === '/v1/models') return Response.json({data:sceneCatalog});
   if (endpoint === '/v1/uploads') return Response.json({error:'No upload route'},{status:404});
   if (endpoint === '/v1/generations/validate') return Response.json(compileScene(JSON.parse(options.body)));
   if (endpoint === '/v1/generations') submitted.push(JSON.parse(options.body));
   return Response.json({error:'Fixture stopped after capture'},{status:422});
 });
 return {calls, submitted};
}
// What the gateway's validation answers for a scene body: its rendered frame count, numbered prompt and cut frames.
function compileScene({model, input, parameters}) {
 const labels = sceneLabels({model, cast:input.cast.map(member => ({...member, voicePath:member.voice?.uri})), references:input.references});
 let start = 0;
 const shots = input.shots.map(shot => { const at = start; start += Math.round(shot.seconds * parameters.fps); return {id:shot.id, start_frame:at}; });
 const h3 = model === 'minimax-h3' ? {workflow:'draft_544', num_inference_steps:6, width:parameters.width, height:parameters.height} : {};
 return {resolved:{num_frames:genaiSceneFrames(start, model), prompt:resolveScenePrompt(input.prompt, labels), labels, shots, ...h3}, warnings:[]};
}
test('a snapshot or a saved plan cannot authorize work in an unconfigured directory', async t => {
  const f = fixture(t), plan = f.plan();
  fs.unlinkSync(path.join(f.root, '.social-flow/models.json'));
  assert.throws(() => f.plan('another'), /project_setup_required/);
  assert.throws(() => approveVideo({ episode: f.episode, auto: true, request: 'Approve' }), /project_setup_required/);
  const unused = async () => assert.fail('must stop before the provider');
  await assert.rejects(executeVideo({ episode: f.episode, planId: plan.id }, unused), /project_setup_required/);
  await assert.rejects(routeLegacyVideo('seedance_text2video', { prompt: 'A bird', outputPath: f.episode }, unused), /project_setup_required/);
});
function fixture(t, video = selection, auth = {}, speech = {engine:'gemini',model:'gemini-2.5-flash-preview-tts'}) {
 const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-router-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 setupProject(root);
 settings.saveSettings(root,{video,speech,image:{engine:'host',model:'host-managed',host:'codex'}},{expectedRevision:settings.readSettings(root).revision,videoType:{id:'drama'},request:'Fixture selection'});
 const episode = path.join(root,'data/c/episodes/e'); fs.mkdirSync(path.join(episode,'storyboard'),{recursive:true});
 settings.snapshotSettings(root,episode);
 approveVideo({episode,auto:true,request:'Fixture: approve every shot'});
 fs.writeFileSync(path.join(episode,'storyboard/opening.png'),png);
 const board = {PRODUCTION:{videoAuthorization:{reference:'Explicit fixture spending instruction',maxUsd:10,maxConcurrent:3,...auth}},
   SCENES:['s1','s2'].map(id=>({id,visual:{frames:{mode:'first',start:'opening.png'},video:{...video,prompt:'A boat crosses a lake.'}}}))};
 const save = () => {
   for (const [index, card] of board.SCENES.entries()) card.scene ??= index + 1;
   board.STRUCTURE ??= {scenes:[{no:1},{no:2}]};
   if (managed(board)) for (const card of board.SCENES) {
     const plan=card.shot ??= {};
     plan.feel ??='Anticipation';
     plan.info ??=card.summary || card.moments?.[0]?.visible || 'The next visitor is approaching.';
     plan.directedFor=plan.intentKey=intentKey(card);
   }
   fs.writeFileSync(path.join(episode,'storyboard/scenes.js'),Object.entries(board).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
   reviewedFixture(episode, board);
 };
 save();
 const old=config.arkApiKey; config.arkApiKey='fixture'; t.after(()=>{config.arkApiKey=old;});
 const plan = (requestId='a',args={},shotId='s1')=>planVideo({episode,sceneNo:board.SCENES.find(card=>card.id===shotId).scene,requestId,operation:'image',args:{durationSeconds:8,...args}});
 const execute = (p,dispatch)=>executeVideo({episode,planId:p.id},dispatch);
 const state=()=>JSON.parse(fs.readFileSync(path.join(episode,'.work/video-routing/state.json')));
 return {root,episode,board,save,plan,execute,state};
}

test('a plan checks a named engine and model against the saved selection and never switches it', t => {
  const f = fixture(t), call = {episode:f.episode,sceneNo:1,requestId:'a',operation:'image',args:{durationSeconds:8}};
  const plain = f.plan('a');
  assert.equal(planVideo({...call,engine:selection.engine,model:selection.model}).id,plain.id);
  for (const expected of [{engine:'astra-genai'},{model:'ltx-2.5-22b-distilled'}])
    assert.throws(()=>planVideo({...call,requestId:'other',...expected}),/model_selection_mismatch/);
  assert.equal(f.plan('other').tool,plain.tool);
  assert.deepEqual(f.plan('other').selection,plain.selection);
});

test('viewer-only names preserve an existing video plan and a changed performance invalidates it', t => {
  const f = fixture(t);
  const event = {kind:'action', character:'the-deckhand', text:'The deckhand pulls the rope.', durationSeconds:1};
  f.board.SCENES[0].performance = [event]; f.save();
  const original = f.plan('before');
  event.audience = {speaker:'A stranger', listener:'The passenger'}; f.save();
  const revised = f.plan('after');
  assert.equal(revised.contextRevision, original.contextRevision);
  assert.equal(revised.args.prompt, original.args.prompt);
  assert.deepEqual(revised.performance, original.performance);
  approveVideo({episode:f.episode, planIds:[original.id], request:'Approve this take.'});
  event.text = 'The deckhand lets go.'; f.save();
  assert.throws(() => approveVideo({episode:f.episode, planIds:[original.id], request:'Approve this take.'}), /video_plan_stale/);
});

function singleSpeakerScene(f, seconds, trackSeconds = seconds) {
 const dir = path.join(f.episode, 'storyboard');
 const audio = path.join(dir, 'dialogue.wav');
 execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','sine=duration='+trackSeconds,'-ar','48000',audio]);
 const shot = f.board.SCENES[0];
 Object.assign(shot, {duration:seconds, narration:[{id:'line',speaker:'hero',delivery:'on_screen',tts:'Hello'}]});
 f.board.STRUCTURE.scenes[0] = {no:1,speakers:['hero'],frames:{start:'opening.png'},videoDirection:{
   emotion:'Relief.',openingPositions:[{character:'hero',images:[],position:'By the desk.'}],audio:{path:'dialogue.wav',cues:[]}}};
 f.board.SB_DOC = {characters:[{id:'hero',name:'Hero',tts:{engine:'gemini',voiceId:'Kore',language:'en',speed:1}}]};
 f.save();
 return audio;
}

async function pinnedSpeakerScene(t, operation, ids = ['hero','guest'], video = {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'}, frames = [57,56], sampleSeconds = 1, speech) {
 const f = fixture(t,{...video,...(operation?{operation}:{})},{},speech);
 const dir = path.join(f.episode,'storyboard');
 const actors = ids.map((id,i) => {
   const tts = {engine:'gemini',voiceId:i?'Orus':'Kore',language:'en',speed:1};
   const face = id+'.png', wav = id+'.wav';
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+ ['blue','red','green'][i] +':s=32x32','-frames:v','1',path.join(dir,face)]);
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`sine=frequency=${400+200*i}:duration=${sampleSeconds}`,path.join(dir,wav)]);
   return {id,tts,panels:{face},voiceReference:{path:wav,tts,sha256:digest(fs.readFileSync(path.join(dir,wav))),imagePaths:[face]}};
 });
 f.board.SB_DOC = {characters:actors};
 f.board.STRUCTURE = {scenes:[{no:1,speakers:actors.map(a=>a.id),frames:{start:'opening.png'},
   speakerReferences:actors.map(a=>({character:a.id,path:a.panels.face})),videoDirection:{emotion:'Relief.',
   openingPositions:actors.map((a,i)=>({character:a.id,images:[i+1],position:i?'By the left door.':'By the right lamp.'}))}}]};
 f.board.SCENES = actors.map((actor,i) => ({id:'s'+(i+1),scene:1,duration:(frames[i] ?? 56)/24,shot:{size:'ms',angle:'eye'},
   visual:{action:i?'The guest looks up.':'The host greets the visitor.'},
   narration:[{id:'line-'+i,speaker:actor.id,delivery:'on_screen',tts:['You came.','I stayed.','Wait for me.'][i]}]}));
 if (video.model==='minimax-h3') f.board.STRUCTURE.scenes[0].videoDirection.referenceContinuity={
   opening:'The host stands to the right of the door.',bridge:'The visitor comes through the same door.',
   closing:'Both stand beside the doorway.',groups:[{throughCard:ids.length,action:'The visitor returns.'}]};
 f.save();
 const key = config.astraGenaiApiKey;
 config.astraGenaiApiKey = 'fixture';
 t.after(()=>{config.astraGenaiApiKey=key;});
 f.gateway = sceneGateway(t);
 await refreshGenaiVideoCatalog(true);
 return f;
}

test('single-shot scene keeps the performance and sound with and without frame-addressed planning', t => {
  const f = fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',operation:'image',resolution:'576x1024'});
  const shot = f.board.SCENES[0];
  f.board.SCENES = [shot];
  shot.scene = 1; shot.duration = 2;
  shot.shot = {size:'cu',angle:'low',videoDesign:{before:'The envelope rests against the lamp.'}};
  shot.visual.frames = {mode:'first',start:'start.png'};
  shot.visual.video.promptSource = {action:'Flip the envelope.',sound:'Paper rustles.'};
  shot.performance = [{kind:'action',text:'종을 친다.',videoDirection:'Tap the brass bell twice.',durationSeconds:1}];
  fs.writeFileSync(path.join(f.episode,'storyboard/start.png'),png);
  const sc = {no:1, directionDefaults:{camera:'camera.static', lighting:'Soft window light.'},
    videoDirection:{openingPositions:[],emotion:'Doubt turns to hope.'}};
  f.board.STRUCTURE = {scenes:[sc]};
  for (const timed of [false,true]) {
    if (timed) sc.videoDirection.fps = 24;
    f.save();
    const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'single',args:{reserveUsd:0}},false);
    for (const cue of ['Flip the envelope','Paper rustles','The envelope rests','Tap the brass bell twice','Soft window light','static frame','Close-up'])
      assert.ok(plan.args.prompt.includes(cue), cue + ' timed=' + timed + ': ' + plan.args.prompt);
  }
});
test('a new LTX scene rejects a generated score with every spotting decision', t => {
  const f = fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',operation:'image',resolution:'576x1024'});
  const shot = f.board.SCENES[0];
  f.board.SCENES = [shot]; shot.scene = 1; shot.duration = 2;
  shot.visual.frames = {mode:'first',start:'start.png'};
  fs.writeFileSync(path.join(f.episode,'storyboard/start.png'),png);
  const scene = {no:1,videoDirection:{openingPositions:[],emotion:'Doubt turns to hope.'}};
  f.board.STRUCTURE = {scenes:[scene]};
  for (const decision of [undefined,'none','score']) {
    if (decision) scene.music = {decision,reason:'Let the paper draw attention'};
    const plan = () => planVideo({episode:f.episode,sceneNo:1,requestId:'music-'+(decision || 'undecided'),args:{reserveUsd:0}},false);
    shot.visual.video.promptSource = {action:'Flip the envelope.',sound:'Include an instrumental background score.'};
    f.save(); assert.throws(plan,/scene_music_conflict/);
    shot.visual.video.promptSource.sound = 'Only the paper rustles.';
    f.save();
    const dry = plan();
    assert.equal(dry.tool,'astra_genai_scene');
    assert.match(dry.args.prompt,/Only the paper rustles/);
  }
  f.board.MUSIC = {theme:{identity:{worldSource:'the tabletop radio',sourceScenes:[1]}}};
  const radioPlan = () => planVideo({episode:f.episode,sceneNo:1,requestId:'source-radio',args:{reserveUsd:0}},false);
  for (const text of ["The radio's music swells into the room.",'The radio’s song fills the gym.']) {
    shot.visual.video.promptSource.sound = text;
    f.save(); assert.throws(radioPlan,/editor supplies/);
  }
  shot.visual.video.promptSource = {action:'She tries to score a basket.',sound:'The radio switch clicks.'};
  f.save();
  const wire = radioPlan().args.prompt;
  assert.match(wire,/score a basket/); assert.match(wire,/radio switch clicks/);
  assert.match(wire,/tabletop radio.*Leave its song silent for the editor/);
});
const result={content:[{type:'text',text:'fixture media'}]};
function writeTinyMp4(dir, filename, seconds = 1) {
  fs.mkdirSync(dir, {recursive:true});
  const file = path.join(dir, filename);
  execFileSync('ffmpeg', ['-loglevel','error','-f','lavfi','-i','color=s=64x64:r=24:d='+seconds,
    '-c:v','libx264','-threads','1','-movflags','+faststart',file]);
  return fs.readFileSync(file);
}
function verifyReferencePromptUpgrade(input,addedSentence) {
 const preview=planVideo(input,false);
 assert.ok(preview.args.prompt.includes(addedSentence));
 const oldFile=path.join(input.episode,'.work/video-routing/scene-prompts',String(input.sceneNo),preview.contextRevision);
 const oldDigest=digest(JSON.stringify(preview.args.prompt.replace(addedSentence+'\n','').replace(addedSentence,'')));
 fs.mkdirSync(path.dirname(oldFile),{recursive:true});
 fs.writeFileSync(oldFile,oldDigest);
 const saved=planVideo(input,true);
 assert.equal(saved.args.prompt,preview.args.prompt);
 assert.equal(fs.readFileSync(oldFile,'utf8'),oldDigest);
 const newFile=oldFile+'.reference-voice-v2.camera-path-v1.reference-roles-v1.cast-v1';
 assert.equal(fs.readFileSync(newFile,'utf8'),digest(JSON.stringify(saved.args.prompt)));
 fs.writeFileSync(newFile,oldDigest);
 assert.throws(()=>planVideo({...input,requestId:'conflicting-take'},true),/scene_prompt_mismatch/);
 fs.writeFileSync(newFile,digest(JSON.stringify(saved.args.prompt)));
}

test('two pinned voices reach the scene once and a later dialogue or voice edit invalidates approval',async t=>{
 const f = await pinnedSpeakerScene(t);
 verifyReferencePromptUpgrade({episode:f.episode,sceneNo:1,requestId:'upgraded',args:{reserveUsd:0}},
   'Use the samples for timbre only. Speak only the written turns.');
 const make = id => planVideo({episode:f.episode,sceneNo:1,requestId:id,args:{reserveUsd:0}});
 const p = make('dialogue');
 assert.deepEqual(p.voiceContinuity.speakers.map(s=>[s.speaker,s.audioIndex]),[['hero',1],['guest',2]]);
 for (const card of f.board.SCENES) assert.equal(p.args.prompt.split(card.narration[0].tts).length,2);
 const noCall = async()=>assert.fail('stale input reached dispatch');
 f.board.SCENES[0].narration[0].tts = 'New words';f.save();
 await assert.rejects(f.execute(p,noCall),/video_plan_stale/);
 const next = make('next');
 fs.appendFileSync(path.join(f.episode,'storyboard/guest.wav'),'changed');
 await assert.rejects(f.execute(next,noCall),/voice_reference_stale|video_plan_stale/);
});

test('a managed GenAI scene plan carries one pinned sample on its speaker and is validated by the gateway',async t=>{
 const f=await pinnedSpeakerScene(t,'image',['hero']);
 const response=await ROUTES.video_plan({episode:f.episode,sceneNo:1,requestId:'solo',args:{reserveUsd:0}});
 const plan=JSON.parse(response.content[0].text);
 assert.equal(plan.tool,'astra_genai_scene');
 assert.equal(plan.voiceContinuity.strategy,'reference_voice');
 assert.deepEqual(plan.args.cast.map(member=>[member.id,member.images.map(image=>path.basename(image.imagePath)),path.basename(member.voicePath)]),
   [['hero',['hero.png'],'hero.wav']]);
 assert.equal(plan.args.shots[0].imagePath,path.join(f.episode,'storyboard/opening.png'));
 assert.match(plan.sceneRequest.prompt,/hero \(Image 1, Audio 1\): "You came\."/);
 // The gateway compiled the scene when it was planned. Its answer is said with the plan and stays out of the approved manifest.
 assert.deepEqual(f.gateway.calls.filter(call=>call.includes('/v1/generations')),['POST /v1/generations/validate']);
 assert.equal(plan.sceneValidation.prompt,plan.sceneRequest.prompt);
 const saved=JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',plan.id+'.json'),'utf8'));
 assert.equal(saved.sceneValidation,undefined);
});

test('three speaking subjects exceed one distilled MSR render, including an uninterrupted take',async t=>{
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest','friend']);
 const input={episode:f.episode,sceneNo:1,requestId:'three-voices',args:{reserveUsd:0}};
 const check=()=>planVideo(input);
 // A speaker counts where their line is, even when the opening already places them, so the scene splits before s3.
 assert.throws(check, e => e.report?.code === 'scene_cast_exceeded' && e.report.splitBefore.join() === 's3');
 const [shot]=f.board.SCENES;
 shot.narration=f.board.SCENES.flatMap(card=>card.narration);
 shot.duration=169/24;
 f.board.SCENES=[shot];
 f.board.STRUCTURE.scenes[0].videoDirection.oneTake=true;
 f.save();
 assert.throws(check, /shot_multiple_speakers: s1/);
 assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/plans')),false);
});
test('remuxing the same recording cannot authorize a second speaker',async t=>{
 const f = await pinnedSpeakerScene(t);
 const [first, second] = f.board.SB_DOC.characters;
 const voiceDir=path.join(f.episode,'storyboard');
 const secondFile = path.join(voiceDir,second.voiceReference.path);
 execFileSync('ffmpeg',['-y','-v','error','-i',path.join(voiceDir,first.voiceReference.path),
   '-c:a','copy','-metadata','title=Guest',secondFile]);
 second.voiceReference.sha256=digest(fs.readFileSync(secondFile));
 assert.notEqual(second.voiceReference.sha256,first.voiceReference.sha256);
 f.save();
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'shared',args:{reserveUsd:0}}),/scene_speech_references/);
 assert.ok(!fs.existsSync(path.join(f.episode,'.work/video-routing/plans')));
});

test('planning compiles camera direction and refuses a caller replacing the scene prompt', t => {
 const f=fixture(t);
 f.board.SCENES[0].visual={...f.board.SCENES[0].visual,video:{prompt:'Old camera wording.',promptSource:{action:'A boat crosses the lake.'}},camera:{movement:'dolly in',speed:'slow',target:'the boat'}};
 f.board.SCENES[0].shot={...f.board.SCENES[0].shot,techniques:[{id:'camera.dolly-in'}]};
 f.save();
 const before=planVideo({episode:f.episode,sceneNo:1,requestId:'direction-a',operation:'image',args:{generateAudio:false}});
 assert.match(before.args.prompt,/slowly pushes in toward the boat/);
 assert.throws(()=>f.plan('manual',{prompt:'A boat crosses a lake. Camera stays locked.'}),/scene_video_prompt/);
 // An authored prompt is sent in place of the planner's: the plan names it as the source and reports no reading of the prompt it replaces.
 const own=(requestId,args={})=>planVideo({episode:f.episode,sceneNo:1,requestId,operation:'image',args,prompt:'A boat sits still. The camera holds.'},false);
 const sent=own('own-a',{generateAudio:false});
 assert.ok(before.directionBindings.some(binding=>binding.via==='prompt'));
 assert.deepEqual([sent.sourcePrompt,sent.directionWarnings,sent.directionBindings.filter(binding=>binding.via==='prompt')],['A boat sits still. The camera holds.',[],[]]);
 delete f.board.SCENES[0].visual.video.promptSource;
 f.board.SCENES[0].visual.video.prompt='The camera pulls back.';
 f.save();
 const legacy=planVideo({episode:f.episode,sceneNo:1,requestId:'legacy',operation:'image'});
 assert.match(legacy.args.prompt,/slowly pushes in toward the boat/);
 assert.doesNotMatch(legacy.args.prompt + legacy.sourcePrompt,/pulls back/);
 assert.deepEqual(own('own-b').directionWarnings,[]);
 f.board.SCENES[0].visual.video.promptSource={action:'A boat crosses the lake.'};
 f.board.SCENES[0].visual.camera={movement:'static'}; f.save();
 const after=planVideo({episode:f.episode,sceneNo:1,requestId:'direction-b',operation:'image',args:{generateAudio:false}});
 assert.match(after.args.prompt,/holds a static frame/);
 assert.doesNotMatch(after.args.prompt,/Old camera|pushes in/);
 assert.equal(after.directionBindings.find(b=>b.attribute==='move').via,'prompt');
 assert.throws(()=>f.plan('raw-shots',{shots:[{description:'A different scene.'}]}),/scene_split_required/);
});
test('snapshot wins over current defaults; explicit shot replaces episode override', t=>{
 const f=fixture(t); const current=settings.readSettings(f.root);
 settings.saveSettings(f.root,{video:{...selection,model:'dreamina-seedance-2-0-260128'}},{expectedRevision:current.revision,request:'Change future defaults'});
 assert.equal(f.plan().selection.model,selection.model);
 f.board.PRODUCTION.modelSettings={overrides:[{scope:'episode',request:'episode change',video:{...selection,model:'dreamina-seedance-2-0-260128'}},{scope:'shot',shotId:'s1',request:'shot change',video:{...selection,model:'dreamina-seedance-2-0-mini-260615'}}]};f.save();
 assert.equal(f.plan().source,'shot_override'); assert.equal(f.plan().selection.model,'dreamina-seedance-2-0-mini-260615');
 assert.equal(f.plan('b',{},'s2').source,'episode_override');
});
test('plan validates selection, unsupported options, cross-field constraints and missing files before dispatch',t=>{
 const f=fixture(t);
 assert.throws(()=>f.plan('a',{model:'dreamina-seedance-2-0-260128'}),/mismatch/);
 assert.throws(()=>f.plan('a',{resolution:'1080p'}),/mismatch/);
 assert.throws(()=>f.plan('a',{fakeOption:true}),/Unsupported/);
 assert.throws(()=>f.plan('a',{durationSeconds:3}),/supports durations/);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'a',operation:'audio',args:{prompt:'x'}}),/scene_speech_route/);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'a',operation:'image',args:{sourceImagePath:'missing.png'}}),/ENOENT/);
 assert.throws(()=>f.plan('a',{outputPath:os.tmpdir()}),/inside/);
 f.board.SCENES[0].visual.video.prompt='A boat crosses a lake. 배가 호수를 건넌다.';f.save();
 assert.throws(()=>f.plan('ko'),/video_prompt_language/);
 assert.throws(()=>f.plan('invented-dialogue',{prompt:'The rower says "건너자" and pushes off.'}),/scene_video_prompt/);
});
test('completed request is reused and altered request ID payload is rejected',async t=>{
 const f=fixture(t); let calls=0; const dispatch=async(_tool,args)=>{calls++;recordVideoSubmission('op-1');writeTinyMp4(args.outputPath,args.filename);return result;}; const p=f.plan();
 await f.execute(p,dispatch); await f.execute(p,dispatch); assert.equal(calls,1);
 assert.equal(f.state().jobs.a.providerId,'op-1'); assert.equal(f.state().jobs.a.status,'completed');
 await assert.rejects(f.execute(f.plan('a',{filename:'different.mp4'}),dispatch),/request_id_conflict/);
});
test('a shot video runs only after the user approves its plan or every shot; the plan sends the shot prompt',async t=>{
 const f=fixture(t); let calls=0; const dispatch=async()=>{calls++;return result;};
 approveVideo({episode:f.episode,auto:false,request:'Ask me before each shot'});
 f.board.SCENES[0].visual.video.prompt='A heron lands on the dock.';f.save();
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'a',operation:'image',args:{durationSeconds:8}});
 assert.ok(p.args.prompt.startsWith('A heron lands on the dock.'));
 await assert.rejects(f.execute(p,dispatch),/video_approval_required/);
 approveVideo({episode:f.episode,planIds:[p.id],request:'Shot 1 looks right'});
 const view=()=>JSON.parse(fs.readFileSync(path.join(f.episode,'storyboard/video-approvals.js'),'utf8').replace(/^window\.VIDEO_APPROVALS = |;\n$/g,''));
 assert.deepEqual(view().scenes[1],{planId:p.id,requestId:"a",at:JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/approvals.json'))).plans[p.id].at,shown:{prompt:p.args.prompt,start:'opening.png',callPrompt:true,lines:[]}});
 await f.execute(p,dispatch); assert.equal(calls,1);
 // A plan with its own prompt is marked so; a plan whose shot changed before the yes takes none.
 approveVideo({episode:f.episode,planIds:[f.plan('c').id],request:'That prompt is fine'});
 assert.equal(view().scenes[1].shown.callPrompt,true);
 const stale=planVideo({episode:f.episode,sceneNo:1,requestId:'d',operation:'image',args:{durationSeconds:8}});
 f.board.SCENES[0].visual.video.prompt='A heron takes off.';f.save();
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[stale.id],request:'Yes'}),/video_plan_stale/);
 const spoken=f.plan('e');f.board.SCENES[0].narration=[{speaker:'hero',delivery:'on_screen',tts:'Over here!'}];f.save();
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[spoken.id],request:'Yes'}),/video_plan_stale/);delete f.board.SCENES[0].narration;f.save();
 await assert.rejects(f.execute(f.plan('b'),dispatch),/video_approval_required/);
 approveVideo({episode:f.episode,auto:true,request:'Make every shot without asking'});
 assert.equal(view().auto,JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/approvals.json'))).auto.at);
 await f.execute(f.plan('b'),dispatch); assert.equal(calls,2);
});
function saveHistoricalPlan(episode,current,edit) {
 const directory=path.join(episode,'.work/video-routing/plans');
 const {id:currentId,...historical}=JSON.parse(fs.readFileSync(path.join(directory,current.id+'.json')));
 assert.equal(currentId,current.id);
 edit(historical);
 const serialized=JSON.stringify(historical,(_,value)=>value && typeof value==='object' && !Array.isArray(value)
   ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);
 const id=digest(serialized);
 fs.writeFileSync(path.join(directory,id+'.json'),JSON.stringify({...historical,id}));
 return id;
}
test('a signed historical plan without a speaker route cannot be approved or dispatched', async t => {
 const f=fixture(t), current=f.plan();
 const id=saveHistoricalPlan(f.episode,current,plan=>{delete plan.speechRoute;});
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[id],request:'Approve the old plan'}),/video_plan_stale/);
 await assert.rejects(executeVideo({episode:f.episode,planId:id},()=>assert.fail('historical plan dispatched')),/video_plan_stale/);
 assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/state.json')),false);
});
test('budget gates before dispatch and includes prior successful reservations',async t=>{
 const f=fixture(t,selection,{maxUsd:1.5});let calls=0;
 await f.execute(f.plan(),async()=>{calls++;return result;});
 await assert.rejects(f.execute(f.plan('b'),async()=>{calls++;return result;}),/budget/);assert.equal(calls,1);
});
test('off-screen-only Seedance dialogue keeps the supplied voice outside the picture', t => {
 const f=fixture(t,{...selection,operation:'reference'}), shot=f.board.SCENES[0];
 f.board.SB_DOC={characters:[{id:'hero',tts:{language:'en',voiceId:'Kore'}}]};
 Object.assign(shot,{duration:5,narration:[{speaker:'hero',delivery:'off_screen',tts:'Wait for me.'}]});
 f.board.STRUCTURE.scenes[0]={no:1,speakers:['hero'],frames:{start:'opening.png'},
   videoDirection:{openingPositions:[],emotion:'The listener hesitates.'}};
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'offscreen'};
 const p=planVideo(input);
 assert.equal(p.tool,'seedance_img2video');
 assert.equal(p.voiceContinuity.strategy,'external_tts');
 assert.equal(p.args.referenceAudioPaths,undefined);
 assert.equal(p.args.sourceImagePath,path.join(f.episode,'storyboard/opening.png'));
 assert.doesNotMatch(p.args.prompt,/Wait for me/);
 assert.throws(()=>planVideo({...input,operation:'reference'}),/scene_speech_route/);
 f.board.STRUCTURE.scenes[0].videoDirection.audio={path:'caller.wav',mode:'conditioning',cues:[]};
 f.save();
 assert.throws(()=>planVideo(input),/scene_speech_route/);
});

test('an uncertain or closed Flow take consumes the last attempt on the gateway too', async t => {
 const f=fixture(t,selection,{maxUsd:50});
 const folder=path.resolve(f.episode,'../../.work/google-flow');
 fs.mkdirSync(folder,{recursive:true});
 const setPhase=phase=>fs.writeFileSync(path.join(folder,'session.json'),JSON.stringify({version:1,
  jobs:{'flow-final':{episode:f.episode,phase,attempt:{sceneNo:1}}}}));
 for(let i=1;i<=9;i++)await f.execute(f.plan('take-'+i),async()=>result);
 for(const phase of ['dispatching','unknown','candidate','closed']) {
  setPhase(phase);
  await assert.rejects(f.execute(f.plan('after-'+phase),async()=>assert.fail('eleventh attempt dispatched')),/video_attempt_limit/);
 }
 setPhase('not_sent');
 await f.execute(f.plan('tenth'),async()=>result);
});

test('ten attempts belong to the scene number across revisions and shot moves', async t => {
 const f = fixture(t, selection, { maxUsd: 50, maxAttempts: 1 });
 const first = f.plan('take-1');
 await f.execute(first, async () => ({ isError: true, terminal: true, content: [{ type: 'text', text: 'Provider failed' }] }));
 assert.equal(f.state().jobs['take-1'].status, 'failed');

 const historical = saveHistoricalPlan(f.episode, first, plan => {
  delete plan.sceneNo;
  delete plan.shotIds;
  plan.requestId = 'shot-only';
  plan.args.filename = 'shot-only.mp4';
 });
 const state = f.state();
 state.jobs['shot-only'] = { ...state.jobs['take-1'], requestId: 'shot-only', planId: historical };
 fs.writeFileSync(path.join(f.episode, '.work/video-routing/state.json'), JSON.stringify(state));

 for (let attempt = 2; attempt <= 5; attempt++) {
  await f.execute(f.plan('take-' + attempt), async () => result);
 }
 const [firstShot, secondShot] = f.board.SCENES;
 [firstShot.scene, secondShot.scene] = [2, 1];
 f.save();
 const sixth=f.plan('approved-sixth',{},secondShot.id);
 assert.throws(()=>approveVideo({episode:f.episode,auto:true,extraAttempt:true,request:'Approve all'}));
 approveVideo({episode:f.episode,planIds:[sixth.id],extraAttempt:7,request:'Only the seventh take'});
 await assert.rejects(f.execute(sixth,async()=>assert.fail('early seventh attempt dispatched')),/video_attempt_limit/);
 approveVideo({episode:f.episode,planIds:[sixth.id],request:'Approve this take'});
 await f.execute(sixth,async()=>result);
 const seventh=f.plan('seventh',{},secondShot.id);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[seventh.id],attemptNumber:7,request:'Seven'}));
 approveVideo({episode:f.episode,planIds:[seventh.id],extraAttempt:true,attemptNumber:7,request:'Approve take seven'});
 const inFlight=f.execute(seventh,async()=>assert.fail('superseded approval dispatched'));
 approveVideo({episode:f.episode,planIds:[seventh.id],extraAttempt:true,attemptNumber:8,request:'Only attempt eight'});
 await assert.rejects(inFlight,/next attempt 7/);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[seventh.id],extraAttempt:7,attemptNumber:8,request:'Conflicting take numbers'}));
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[seventh.id],extraAttempt:8,request:'Permit an eighth take'}));
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[sixth.id,seventh.id],extraAttempt:7,request:'Permit two seventh takes'}));
 approveVideo({episode:f.episode,planIds:[seventh.id],extraAttempt:7,request:'Permit this seventh take alone'});
 await f.execute(seventh,async()=>result);
 const eighth = f.plan('eighth',{},secondShot.id);
 approveVideo({episode:f.episode,planIds:[eighth.id],extraAttempt:true,attemptNumber:8,request:'Approve this eighth take'});
 await f.execute(eighth,async()=>result);
 for (const n of [9,10]) await f.execute(f.plan('take-'+n,{},secondShot.id),async()=>result);
 const over=f.plan('eleventh',{},secondShot.id);
 for (const approval of [{},{extraAttempt:true},{extraAttempt:true,attemptNumber:11}]) {
  approveVideo({episode:f.episode,planIds:[over.id],...approval,request:'Approve this plan'});
  await assert.rejects(f.execute(over,async()=>assert.fail('eleventh attempt dispatched')),/video_attempt_limit: scene 1/);
 }
 const early=f.plan('early-seventh',{},firstShot.id);
 approveVideo({episode:f.episode,planIds:[early.id],extraAttempt:7,request:'Only the seventh take'});
 await assert.rejects(f.execute(early,async()=>assert.fail('seventh approval dispatched another ordinal')),/video_attempt_limit/);
 await f.execute(f.plan('other-scene', {}, firstShot.id), async () => result);
 assert.equal(f.state().jobs['other-scene'].status, 'completed');
});
test('concurrent execution reserves once; duplicate in-flight call never dispatches',async t=>{
 const f=fixture(t,selection,{maxConcurrent:1});let release;const wait=new Promise(r=>release=r);let calls=0;const p=f.plan();
 const first=f.execute(p,async()=>{calls++;await wait;return result;});
 await assert.rejects(f.execute(p,async()=>result),/pending/);
 await assert.rejects(f.execute(f.plan('b',{},'s2'),async()=>result),/concurrency/);
 release();await first;assert.equal(calls,1);
});
test('ambiguous failure retains budget and ID across process-like reentry',async t=>{
 const f=fixture(t);const p=f.plan();let calls=0;
 await assert.rejects(f.execute(p,async()=>{calls++;recordVideoSubmission('accepted-1');throw new Error('connection lost');}),/connection/);
 assert.equal(f.state().jobs.a.status,'submission_unknown');assert.equal(f.state().jobs.a.providerId,'accepted-1');
 await assert.rejects(f.execute(p,async()=>{calls++;return result;}),/pending/);assert.equal(calls,1);
});
test('a board prompt longer than the GenAI image lane takes is fitted with its camera move whole', t=>{
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'1280x704',operation:'image'});
 fs.writeFileSync(path.join(f.episode,'image.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64'));
 const long=word=>(word+' ').repeat(80).trim()+'.';
 f.board.SCENES[0].shot={techniques:[{id:'camera.dolly-in',reason:'The realization lands while the shot runs.'}],videoDesign:{before:long('lamp'),after:long('door'),continuity:long('rain')}};
 f.board.SCENES[0].visual={frames:{mode:'first',start:'../image.png'},camera:{movement:'dolly in',speed:'slow',target:'the letter'},
  expression:{hero:long('still')},video:{prompt:'stale',promptSource:{action:'The hero reads the letter.'}}};
 f.save();
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'fit',operation:'image',args:{duration:5,reserveUsd:0}});
 assert.equal(p.tool,'astra_genai_scene');
 const prompt=numbered(p);
 assert.ok(prompt.length<=2000,String(prompt.length));
 assert.match(prompt,/The camera slowly pushes in toward the letter/);
 assert.match(prompt,/The hero reads the letter\..*No speech or vocalization/);
 assert.match(p.directionWarnings.join(),/prompt_fitted/);
});

// The scene single_msr and auto covered: hero, guest, hero again, each line in its own shot.
async function threeTurnScene(t) {
 const f = await pinnedSpeakerScene(t);
 const cards = f.board.SCENES;
 cards.push({...structuredClone(cards[0]), id:'s3', duration:56/24, narration:[{...cards[0].narration[0],id:'line-3',tts:'Found it.'}]});
 cards[0].referenceImage = 'opening.png';
 for (const card of cards.slice(1)) card.referenceImage = card.narration[0].speaker + '.png';
 f.save();
 return {f, input:{episode:f.episode,sceneNo:1,requestId:'three-turns',args:{reserveUsd:0}}};
}

// A GenAI scene is one scene-mode request whose prompt the planner writes and the author may edit (user directive 2026-11-25).
test('a three-shot GenAI scene is one scene-mode request carrying the prompt its plan showed', async t => {
 const {f, input} = await threeTurnScene(t);
 // The rendering modes are gone with the per-shot route; a call naming one is refused, not ignored.
 for (const sceneRendering of ['auto','single_msr'])
   assert.throws(()=>planVideo({...input,sceneRendering},false),/sceneRendering/);
 const composed = JSON.parse((await ROUTES.video_plan(input)).content[0].text);
 assert.equal(composed.tool,'astra_genai_scene');
 assert.deepEqual(composed.shotIds,['s1','s2','s3']);
 // The author's names, each with the number the gateway gives the reference it points at.
 assert.deepEqual(Object.fromEntries(composed.promptSlots.map(slot=>[slot.key,slot.label])),
   {'hero.face':'Image 1','hero.image':'Image 1','guest.face':'Image 2','guest.image':'Image 2','hero.voice':'Audio 1','guest.voice':'Audio 2'});
 // Each later shot opens on its own composition picture.
 assert.deepEqual(composed.args.shots.map(shot=>[shot.id,shot.frames,path.basename(shot.imagePath)]),
   [['s1',57,'opening.png'],['s2',56,'guest.png'],['s3',56,'hero.png']]);
 await assert.rejects(ROUTES.video_execute({episode:f.episode,planId:composed.id}),error=>error.httpStatus===422);
 // The gateway compiled the scene at planning and again before the one submission.
 assert.deepEqual(f.gateway.calls.filter(call=>call.includes('/v1/generations')),
   ['POST /v1/generations/validate','POST /v1/generations/validate','POST /v1/generations']);
 const [body] = f.gateway.submitted;
 assert.deepEqual([Object.keys(body).sort(),body.kind,body.mode,body.model],[['input','kind','mode','model','parameters'],'video','scene','ltx-2.5-22b-distilled']);
 assert.equal(body.input.prompt,composed.args.prompt);
 assert.deepEqual(body.input.shots.map(shot=>shot.id),['s1','s2','s3']);
 const voices = body.input.cast.map(member=>member.voice.uri);
 assert.equal(new Set(voices).size,2);
 assert.deepEqual([...composed.sceneRequest.prompt.matchAll(/(\w+) \(Image (\d), Audio (\d)\): "([^"]+)"/g)].map(turn=>turn.slice(1).join(' ')),
   ['hero 1 1 You came.','guest 2 2 I stayed.','hero 1 1 Found it.']);
 // The author drops one of the planner's sentences and keeps the names, which the gateway numbers.
 const sentence = 'Speak the turns in order, with a brief pause between speakers and no overlapping speech.';
 assert.ok(composed.promptTemplate.includes(sentence) && composed.promptTemplate.includes('{guest.voice}'));
 const authored = planVideo({...input,requestId:'authored',prompt:composed.promptTemplate.replace(sentence,'').trim()},false);
 assert.ok(!authored.args.prompt.includes(sentence) && authored.args.prompt.includes('{guest.voice}'));
 assert.equal(numbered(authored),authored.sceneRequest.prompt);
 assert.throws(()=>planVideo({...input,requestId:'reworded',prompt:composed.promptTemplate.replace('You came.','You made it.')},false),/scene_dialogue_mismatch/);
});

test('a later staged card in a continuous scene checks only the actual submitted marks',async t=>{
 const f=await pinnedSpeakerScene(t);
 const card=f.board.SCENES[1],dir=path.join(f.episode,'storyboard');
 const guide={path:'layout.png',sha256:'1'.repeat(64)};
 card.shot.location={staging:{camera:[{at:0,fromShot:true}]}};
 card.visual.stagingPreview={start:guide,middle:guide,end:guide,fingerprint:'current'};
 f.save();
 const make=()=>planVideo({episode:f.episode,sceneNo:1,requestId:'shared-opening',args:{reserveUsd:0}},false);
 const plan=make();
 assert.deepEqual(plan.shotIds,['s1','s2']);
 assert.equal(plan.args.shots[1].imagePath,undefined);
 card.referenceImage='guest.png';
 f.save();
 assert.throws(make,/staged_picture_required/);
});

test('a plan saved under a retired rendering mode never reaches the gateway, and the job it submitted is still collected', async t => {
 const {f, input} = await threeTurnScene(t);
 const current = planVideo(input);
 const id = saveHistoricalPlan(f.episode, current, plan => { plan.sceneRendering = 'single_msr'; });
 f.gateway.calls.length = 0;
 const retiredMode = /video_plan_stale: this plan used the retired single_msr rendering/;
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[id],request:'Approve the old plan'}),retiredMode);
 await assert.rejects(executeVideo({episode:f.episode,planId:id},()=>assert.fail('dispatched a retired plan')),retiredMode);
 assert.deepEqual(f.gateway.calls,[]);
 // Planning the request again gives the scene-mode plan under its own id. The retired id stays refused.
 assert.equal(planVideo(input,false).id,current.id);
 assert.notEqual(current.id,id);
 const retired = JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',id+'.json'),'utf8'));
 const clip = path.join(f.root,'render.mp4'), calls = [];
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=size=576x1024:rate=24','-f','lavfi','-i','sine=frequency=440',
   '-frames:v','169','-t','7.05','-preset','ultrafast','-pix_fmt','yuv420p',clip]);
 t.mock.method(globalThis,'fetch',async url => {
   const endpoint = new URL(url).pathname;
   calls.push(endpoint);
   if (endpoint === '/v1/generations/job-7') return Response.json({id:'job-7',status:'succeeded',outputs:[{url:'https://example.com/render.mp4'}]});
   return new Response(fs.readFileSync(clip));
 });
 const output = path.join(retired.args.outputPath,retired.args.filename);
 fs.mkdirSync(retired.args.outputPath,{recursive:true});
 fs.writeFileSync(output+'.astra-genai.json',JSON.stringify({version:1,baseUrl:astraGenaiBaseUrl(),operation:require('../../skills/_shared/scene-speech-receipt.js').PER_SHOT_SCENE_OPERATION,fingerprint:id,
   requestId:'scene-'+id,videoPath:output,jobId:'job-7',status:'submitted'}));
 videoTransaction(f.episode,state=>{state.jobs[retired.requestId]={planId:id,requestId:retired.requestId,shotId:retired.shotId,tool:retired.tool,
   status:'submitted',reserveUsd:0,providerId:'job-7'};});
 assert.equal((await videoStatus({episode:f.episode,requestId:retired.requestId,action:'refresh'})).status,'completed');
 assert.deepEqual(calls,['/v1/generations/job-7','/render.mp4']);
 assert.deepEqual(fs.readFileSync(output),fs.readFileSync(clip));
});

// Validation runs before any receipt exists, so a scene it stops was never submitted and holds no budget or slot.
test('a GenAI scene stopped before submission releases managed budget and concurrency', async t => {
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'1280x704',operation:'image'},{maxConcurrent:1});
 const key=config.astraGenaiApiKey;config.astraGenaiApiKey='fixture';t.after(()=>{config.astraGenaiApiKey=key;});
 const calls=[];
 for (const failure of ['refused','network','malformed']) {
  t.mock.method(globalThis,'fetch',async (url,options)=>{
   const endpoint=new URL(url).pathname;
   calls.push(options.method+' '+endpoint);
   if (endpoint==='/v1/models') return Response.json({data:sceneCatalog});
   if (endpoint==='/v1/uploads') return Response.json({error:'No upload route'},{status:404});
   if (endpoint!=='/v1/generations/validate') return Response.json({error:'Unexpected request'},{status:500});
   if (failure==='network') throw new TypeError('fetch failed');
   return failure==='refused' ? Response.json({error:'Scene refused'},{status:422}) : Response.json({resolved:{}});
  });
  const p=planVideo({episode:f.episode,sceneNo:1,requestId:failure,operation:'image',args:{duration:5,reserveUsd:0.25}});
  await assert.rejects(f.execute(p,dispatchVideo));
  const job=f.state().jobs[failure];
  assert.deepEqual([failure,job.status,job.settledUsd,job.providerId],[failure,'failed',0,undefined]);
 }
 assert.ok(!calls.includes('POST /v1/generations'));
});
test('a terminal adapter failure closes as failed and frees the slot; reconcile settles an unknown request',async t=>{
 const { videoStatus } = await import('../dist/video-routing.js');
 const { GenaiRequestError } = await import('../dist/astra-genai-client.js');
 const f=fixture(t,selection,{maxConcurrent:1});
 const rejected={isError:true,terminal:true,content:[{type:'text',text:'HTTP 400 InvalidParameter'}]};
 assert.equal((await f.execute(f.plan(),async()=>rejected)).isError,true);
 assert.equal(f.state().jobs.a.status,'failed');assert.equal(f.state().jobs.a.settledUsd,0);
 await assert.rejects(f.execute(f.plan(),async()=>result),/video_request_failed/);
 await assert.rejects(f.execute(f.plan('b'),async()=>{throw new GenaiRequestError('ASTRA GenAI HTTP 422',true,422);}),/422/);
 assert.equal(f.state().jobs.b.status,'failed');
 await assert.rejects(f.execute(f.plan('c'),async()=>{recordVideoSubmission('task-9');throw new Error('connection lost');}),/connection/);
 assert.equal(f.state().jobs.c.status,'submission_unknown');
 await assert.rejects(f.execute(f.plan('d',{},'s2'),async()=>result),/concurrency/);
 await assert.rejects(videoStatus({episode:f.episode,requestId:'c',action:'reconcile'}),/billing_evidence/);
 const settled=await videoStatus({episode:f.episode,requestId:'c',action:'reconcile',evidence:'ModelArk task-9 failed, not billed',spentUsd:0});
 assert.equal(settled.status,'failed');assert.equal(settled.settledUsd,0);
 assert.deepEqual((await f.execute(f.plan('d',{},'s2'),async()=>result)).content,result.content);
});
test('a lock left by a dead process is recovered; a reconciled opening spend replaces unpriced history',async t=>{
 const f=fixture(t,selection,{openingSpendUsd:1});
 fs.writeFileSync(path.join(f.episode,'.work/events.jsonl'),JSON.stringify({tool:'astra_genai_text2video',key:'video.astra-genai',quantity:5})+'\n');
 const lock=path.join(f.episode,'.work/video-routing/state.lock');fs.mkdirSync(path.dirname(lock),{recursive:true});
 const dead=spawnSync(process.execPath,['-e','']).pid;fs.writeFileSync(lock,`${dead}@${os.hostname()}`);
 await f.execute(f.plan(),async()=>result);
 assert.equal(f.state().openingSpendUsd,1);assert.equal(f.state().jobs.a.status,'completed');assert.equal(fs.existsSync(lock),false);
});
test('disabled tool, missing key, changed input and changed authorization fail before execution',async t=>{
 const f=fixture(t);const p=f.plan();let calls=0;const dispatch=async()=>{calls++;return result;};
 process.env.SOCIAL_FLOW_TOOL_SEEDANCE_IMG2VIDEO='off';
 try { await assert.rejects(f.execute(p,dispatch),/disabled/); } finally {delete process.env.SOCIAL_FLOW_TOOL_SEEDANCE_IMG2VIDEO;}
 config.arkApiKey='';await assert.rejects(f.execute(p,dispatch),/unconfigured/);config.arkApiKey='fixture';
 f.board.PRODUCTION.videoAuthorization.maxUsd=9;f.save();await assert.rejects(f.execute(p,dispatch),/stale/);
 const image=path.join(f.episode,'storyboard/opening.png');
 const q=f.plan('i');
 execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=red:s=32x32','-frames:v','1',image]);await assert.rejects(f.execute(q,dispatch),/stale/);assert.equal(calls,0);
});
test('configured legacy route requires context and explicit mismatch cannot bypass it',async t=>{
 const f=fixture(t); let calls=0;const dispatch=async()=>{calls++;return result;};
 await assert.rejects(routeLegacyVideo('seedance_text2video',{prompt:'x',outputPath:f.episode},dispatch),/context_required/);
 await assert.rejects(routeLegacyVideo('astra_genai_text2video',{prompt:'x',videoContext:{episode:f.episode,sceneNo:1,requestId:'a'}},dispatch),/mismatch/);
 await assert.rejects(routeLegacyVideo('seedance_text2video',{prompt:'x',videoContext:{episode:f.episode,sceneNo:1,requestId:'a'}},dispatch),/scene_speech_route/);
 await routeLegacyVideo('seedance_img2video',{videoContext:{episode:f.episode,sceneNo:1,requestId:'a'}},dispatch);assert.equal(calls,1);
});
test('channel assets under data/<channel>/assets/ need no context but follow the saved video model',async t=>{
 const f=fixture(t); let seen=null; const dispatch=async(tool,args)=>{seen={tool,args};return result;};
 const intro=path.join(f.root,'data/c/assets/intro'); fs.mkdirSync(intro,{recursive:true});
 await routeLegacyVideo('seedance_text2video',{prompt:'x',outputPath:intro},dispatch);
 assert.equal(seen.tool,'seedance_text2video'); assert.equal(seen.args.model,selection.model); assert.equal(seen.args.resolution,selection.resolution);
 assert.equal(seen.args.outputPath,intro); assert.equal(seen.args.videoContext,undefined);
 await assert.rejects(routeLegacyVideo('astra_genai_text2video',{prompt:'x',outputPath:intro},dispatch),/model_selection_mismatch/);
 await assert.rejects(routeLegacyVideo('seedance_text2video',{prompt:'x',model:'dreamina-seedance-2-0-260128',outputPath:intro},dispatch),/model_selection_mismatch/);
 const log=fs.readFileSync(path.join(f.root,'data/c/assets/.work/video-requests.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
 assert.equal(log.length,1); assert.equal(log[0].kind,'channel_asset'); assert.equal(log[0].tool,'seedance_text2video'); assert.equal(log[0].selection.engine,'seedance'); assert.equal(log[0].ok,true);
 // Episode outputs and every other workspace path still need videoContext.
 await assert.rejects(routeLegacyVideo('seedance_text2video',{prompt:'x',outputPath:path.join(f.episode,'.work')},dispatch),/context_required/);
 await assert.rejects(routeLegacyVideo('seedance_text2video',{prompt:'x',outputPath:path.join(f.root,'data/c/other')},dispatch),/context_required/);
});
test('public MCP legacy handler validates context before reaching a real provider',async t=>{
 const f=fixture(t);
 await assert.rejects(ROUTES.astra_genai_text2video({prompt:'x',videoContext:{episode:f.episode,sceneNo:1,requestId:'a'}}),/mismatch/);
 for(const name of Object.keys(VIDEO_ADAPTERS)) assert.ok(TOOLS.find(t=>t.name===name)?.inputSchema.properties.videoContext,name);
 for(const name of ['video_catalog','video_plan','video_execute']) assert.ok(ROUTES[name]);
});
test('a host without a verifiable episode adapter cannot hand off the scene',t=>{
 const f=fixture(t,{engine:'host',model:'host-managed',host:'grok'});
 assert.throws(()=>f.plan(),/scene_speech_route/);
 assert.ok(!fs.existsSync(path.join(f.episode,'.work/video-routing/plans')));
});

test('malformed snapshot and non-explicit overrides do not fall back',t=>{
 const f=fixture(t);f.board.PRODUCTION.modelSettings={overrides:[{scope:'shot',shotId:'s1',video:selection}]};f.save();
 assert.throws(()=>f.plan(),/actual user request/);
 fs.writeFileSync(path.join(f.episode,'.work/model-settings.json'),'{}');assert.throws(()=>routingContext(f.episode,'s1'));
});
test('cross-process lock refuses a competing transaction without removing the owner lock',async t=>{
 const f=fixture(t);const lock=path.join(f.episode,'.work/video-routing/state.lock');fs.mkdirSync(path.dirname(lock),{recursive:true});fs.writeFileSync(lock,'owner');
 const moduleUrl=new URL('../dist/video-state.js',import.meta.url).href;
 const script=`import {videoTransaction} from ${JSON.stringify(moduleUrl)};try{videoTransaction(${JSON.stringify(f.episode)},()=>{});process.exit(1)}catch(e){if(!e.message.includes('video_state_busy'))throw e}`;
 const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['--input-type=module','-e',script],{stdio:'pipe'});child.on('error',reject);child.on('exit',resolve);});
 assert.equal(code,0);assert.equal(fs.readFileSync(lock,'utf8'),'owner');fs.unlinkSync(lock);
});
test('unknown ledger values fail closed without resetting spend',t=>{
 const f=fixture(t);const file=path.join(f.episode,'.work/video-routing/state.json');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify({version:1,jobs:{x:{reserveUsd:-1,status:'completed'}}}));
 assert.throws(()=>videoTransaction(f.episode,()=>{}),/Invalid video job/);
});
test('pre-existing per-cut choice survives the episode snapshot',t=>{
 const f=fixture(t);f.board.SCENES[0].visual.video.model='dreamina-seedance-2-0-260128';f.save();
 assert.equal(f.plan().selection.model,'dreamina-seedance-2-0-260128');assert.equal(f.plan().source,'board_shot');
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'m',tool:'seedance_text2video',operation:'image',args:{prompt:'x'}}),/disagree/);
});
test('provider tokens settle once; status exposes receipt and legacy events are not duplicated',async t=>{
 const f=fixture(t,{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'720p'});
 const old=config.arkApiKey;config.arkApiKey='fixture';t.after(()=>config.arkApiKey=old);
 const p=f.plan();const dispatch=async(_tool,args)=>{recordVideoSubmission('task-2');recordVideoTokens(10000);writeTinyMp4(args.outputPath,args.filename);return result;};
 await f.execute(p,dispatch);await f.execute(p,dispatch);
 assert.equal(f.state().jobs.a.settledUsd,0.07);
 const status=JSON.parse((await ROUTES.video_status({episode:f.episode,requestId:'a'})).content[0].text);
 assert.equal(status.providerId,'task-2');assert.equal(status.status,'completed');
 assert.equal(fs.readFileSync(path.join(f.episode,'.work/events.jsonl'),'utf8').trim().split('\n').length,1);
});
test('historical events count toward the first reservation',async t=>{
 const f=fixture(t,selection,{maxUsd:1.5});
 fs.writeFileSync(path.join(f.episode,'.work/events.jsonl'),JSON.stringify({tool:'veo_text2video',key:'veo.fast.720p',quantity:8})+'\n');
 await assert.rejects(f.execute(f.plan(),async()=>{throw new Error('must not dispatch');}),/budget/);
});
test('managed speech rejects forged adapter capability claims before media generation',async t=>{
 const {manageSpeech}=await import('../dist/speech.js');const f=fixture(t,{engine:'ltx-api',model:'ltx-2-5-pro',resolution:'1280x720'});
 singleSpeakerScene(f,4);
 assert.throws(()=>manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:'s1',capabilities:{provider:'ltx-api',model:'ltx-2-5-pro',audioConditioning:true,lipSync:true,postLipSync:false,evidence:'forged'}}),/disagree/);
});
test('speech preparation uses the finished performance on a model with audio conditioning',async t=>{
 const {manageSpeech}=await import('../dist/speech.js');
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-dev',resolution:'1792x1024',operation:'image'});
 singleSpeakerScene(f,5);
 const plan=tool=>manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:'s1',tool}).plan;
 assert.equal(plan().mode,'audio_conditioned');
 assert.throws(()=>plan('astra_genai_msr'),/scene_speech_route/);
 assert.equal(plan('astra_genai_audio2video').mode,'audio_conditioned');
 assert.throws(()=>plan('seedance_text2video'),/model_selection_mismatch/);
 const allFalse={provider:'astra-genai',model:'ltx-2.5-22b-dev',audioConditioning:false,lipSync:false,postLipSync:false,evidence:'old caller'};
 assert.throws(()=>manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:'s1',capabilities:allFalse}),/disagree/);
});
test('a visual reference does not turn an off-screen-only scene into model dialogue', t => {
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',operation:'image',resolution:'576x1024'});
 const shot=f.board.SCENES[0];
 shot.narration=[{id:'line',speaker:'caller',delivery:'off_screen',tts:'Wait for me.'}];
 shot.visual.references=[{id:'phone',role:'prop',use:'video',path:'phone.png'}];
 f.board.SB_DOC={characters:[{id:'caller',name:'Caller',tts:{engine:'gemini',voiceId:'Kore',language:'en',speed:1}}]};
 f.save();
 const {plan}=manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:shot.id});
 assert.equal(plan.mode,'voiceover');
 assert.equal(plan.audioFirst,true);
});
test('local LTX accepts an explicit image operation together with its multi-operation tool', t => {
 const f=fixture(t,{engine:'mlx',model:'LTX-2.3',resolution:'320x320'});
 const input={episode:f.episode,sceneNo:1,requestId:'local-opening',tool:'ltx_video_generate',operation:'image'};
 const plan=planVideo(input,false);
 assert.equal(plan.tool,input.tool);
 assert.ok(plan.imageBindings.some(image=>image.id==='start' && image.submitted));
});
test('FastH3 speech preparation uses the two-speaker reference capability on both shots', t => {
 const f=fixture(t,{engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit',operation:'reference'});
 const cast=['hero','guest'];
 f.board.SB_DOC={characters:cast.map(id=>({id,name:id,tts:{engine:'gemini',voiceId:'Kore',language:'en',speed:1}}))};
 f.board.SCENES.forEach((card,i)=>Object.assign(card,{scene:1,narration:[{id:'line'+i,speaker:cast[i],delivery:'on_screen',tts:'Ready.'}]}));
 f.save();
 for (const card of f.board.SCENES) {
   const speech=manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:card.id});
   assert.equal(speech.plan.mode,'native');
 }
});
test('A2V plans physical dialogue without certifying lips and checks the supplied clip covers the shot', async t => {
 const {manageSpeech}=await import('../dist/speech.js');
 for (const video of [
   {engine:'astra-genai-desktop',model:'ltx-2.5-fast',resolution:'270p'},
   {engine:'ltx-api',model:'ltx-2-5-pro',resolution:'1280x720'},
 ]) {
   const f=fixture(t,{...video,operation:'audio'});
   const track=singleSpeakerScene(f,8,3);
   const speech=manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:'s1'});
   assert.equal(speech.plan.mode,'audio_conditioned');
   assert.equal(speech.plan.capabilities.lipSync,false);
   const input={episode:f.episode,sceneNo:1,requestId:'short-track',args:video.engine==='ltx-api'?{}:{reserveUsd:0}};
   assert.throws(()=>planVideo(input),/scene_audio_timing/);
   execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','8',track]);
   assert.throws(()=>planVideo({...input,requestId:'silent-track'}),/scene_speech_audio/);
   assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/plans')),false);
 }
 // GenAI scene mode renders its own soundtrack and takes no supplied track.
 const genai=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'640x384',operation:'audio'});
 singleSpeakerScene(genai,8);
 assert.throws(()=>planVideo({episode:genai.episode,sceneNo:1,requestId:'track',args:{reserveUsd:0}}),/scene_mode_audio_unsupported/);
});
test('LTX API and Desktop compare the delivered performance against the signed scene recording',async t=>{
 for(const video of [
   {engine:'ltx-api',model:'ltx-2-5-pro',resolution:'1280x720'},
   {engine:'astra-genai-desktop',model:'ltx-2.5-fast',resolution:'270p'},
 ]) {
   const f=fixture(t,{...video,operation:'audio'});
   const seconds=97/24;
   const track=singleSpeakerScene(f,seconds);
   execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','anoisesrc=color=pink:seed=6:duration='+seconds,track]);
   const request={episode:f.episode,requestId:'compare-track'};
   const plan=planVideo({...request,sceneNo:1,args:video.engine==='ltx-api'?{}:{reserveUsd:0}},true);
   assert.equal(plan.voiceContinuity.strategy,'supplied_audio');
   const target=path.join(plan.args.outputPath,plan.args.filename);
   fs.mkdirSync(plan.args.outputPath,{recursive:true});
   const render=(filter)=>execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=s=64x64:r=24:d='+seconds,'-i',track,
     '-af',filter,'-c:v','libx264','-c:a','aac','-shortest',target]);
   videoTransaction(f.episode,state=>{state.jobs[request.requestId]={planId:plan.id,tool:plan.tool,requestId:request.requestId,shotId:'s1',status:'completed',reserveUsd:0};});
   const check=async()=> (await videoStatus({...request,action:'check_voice'})).voiceReferenceCheck;
   render('volume=0.6');
   const evidence=await check();
   assert.equal(evidence.delivered.status,'supplied_waveform_consistent',JSON.stringify(evidence));
   assert.equal(evidence.sourceSha256,plan.inputs[track]);
   const comparison=await videoStatus({...request,action:'compare_dialogue',transcript:'Hello again',mediaSha256:evidence.delivered.sha256});
   assert.equal(comparison.insertions,1);
   render("volume=0:enable='between(t,1,2)'");
   assert.equal((await check()).delivered.status,'supplied_track_differs');
   fs.appendFileSync(track,'changed');
   assert.equal((await check()).delivered.status,'unmeasured');
 }
});
test('historical tally cannot hide costs absent from the event stream',async t=>{
 const f=fixture(t);fs.writeFileSync(path.join(f.episode,'.work/events.jsonl'),'');
 fs.writeFileSync(path.join(f.episode,'.work/cost-tally.tsv'),'veo.fast.720p\t80\timported generation\n');
 await assert.rejects(f.execute(f.plan(),async()=>result),/absent from events/);
});
test('host and local selection preserve narrator voiceover without invented lip-sync support',async t=>{
 const {speechVideoCapabilities}=await import('../dist/video-registry.js');
 const {speechVideoPlan}=await import('../dist/speech.js');
 for(const engine of ['host','mlx']) {
  const caps=speechVideoCapabilities(engine,'selected');
  assert.equal(speechVideoPlan([{id:'n',speaker:'narrator',delivery:'voiceover',tts:'Hello'}],caps).mode,'voiceover');
  assert.throws(()=>speechVideoPlan([{id:'n',speaker:'hero',delivery:'on_screen',tts:'Hello'}],caps),/cannot synchronize/);
 }
});
test('an episode retake cannot substitute for the required scene operation',t=>{
 const f=fixture(t,{engine:'astra',resolution:'64x64'});
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'retake',operation:'retake',args:{sourceVideoPath:'source.mp4',startTime:0,endTime:1}}),/scene_speech_route/);
});

test('managed ASTRA audio disables internal generations and never completes a hidden ambiguous child',async t=>{
 const f=fixture(t,{engine:'astra',resolution:'1024x1920'});
 const old=config.astraVideoApiKey;config.astraVideoApiKey='fixture';t.after(()=>config.astraVideoApiKey=old);
 singleSpeakerScene(f,49/24);
 const args={expectLipSync:true};
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'multi',operation:'audio',args:{...args,maxAttempts:2}}),/one submission/);
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'a',operation:'audio',args});
 assert.equal(p.args.maxAttempts,1);
 await assert.rejects(f.execute(p,async()=>{
   recordVideoSubmission('first-completed');
   // Defensive envelope: an adapter that swallows a later poll failure still cannot complete.
   recordVideoSubmission('second-accepted-poll-failed');
   return result;
 }),/multiple provider submissions/);
 assert.equal(f.state().jobs.a.status,'submission_unknown');
 assert.deepEqual(f.state().jobs.a.providerIds,['first-completed','second-accepted-poll-failed']);
 await assert.rejects(f.execute(p,async()=>result),/pending/);
});
test('unrelated billable tools retain normal accounting with stray videoContext',async()=>{
 const {isManagedVideoCall}=await import('../dist/video-registry.js');
 const {isBillableTool}=await import('../dist/usage-ledger.js');
 for(const tool of ['gpt_image_text2img','tts_generate','music_generate']) {
  assert.equal(isBillableTool(tool),true);assert.equal(isManagedVideoCall(tool,{videoContext:{episode:'/tmp/e'}}),false);
 }
 assert.equal(isManagedVideoCall('seedance_text2video',{videoContext:{episode:'/tmp/e'}}),true);
 assert.equal(isManagedVideoCall('seedance_text2video',{prompt:'Standalone'}),false);
});

test('GenAI selection binds its model and reservation; managed recovery completes without another submission', async t => {
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'1280x704'});
 const old=config.astraGenaiApiKey;config.astraGenaiApiKey='fixture';t.after(()=>config.astraGenaiApiKey=old);
 t.mock.method(globalThis,'fetch',async()=>Response.json({data:sceneCatalog}));
 const args={prompt:'A boat crosses a lake.',duration:5,reserveUsd:0.25};
 const make=extra=>planVideo({episode:f.episode,sceneNo:1,requestId:'genai',operation:'image',args:{...args,...extra}});
 assert.throws(()=>make({reserveUsd:undefined}),/reserveUsd/);
 const p=make();assert.equal(p.tool,'astra_genai_scene');assert.equal(p.quote.reserveUsd,0.25);
 assert.equal(p.args.model,'ltx-2.5-22b-distilled');assert.equal(p.args.resolution,'1280x704');
 // A stale preset conversion must not replace the explicitly selected geometry.
 for (const saved of ['1792x1024','1024x1792','1080x720']) {
  const g=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:saved});
  assert.equal(planVideo({episode:g.episode,sceneNo:1,requestId:'v2',operation:'image',args}).args.resolution,saved);
 }
 // Scene mode is one request from the opening and the cast on the distilled model: no audio route, no dev model, no negative pass.
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'speech',operation:'audio',args}),/scene_speech_route/);
 const dev=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-dev',resolution:'1280x704'});
 assert.throws(()=>planVideo({episode:dev.episode,sceneNo:1,requestId:'dev',operation:'image',args}),/scene_mode_model_unsupported/);
 assert.throws(()=>make({negativePrompt:'has_subtitles, captions'}),/negativePrompt/);
 let calls=0;
 await assert.rejects(f.execute(p,async (_tool,input)=>{
   calls++;recordVideoSubmission('recover-1');fs.mkdirSync(input.outputPath,{recursive:true});
   // The recovered clip has the plan's size, frames and soundtrack: the completed receipt's file is probed against the plan.
   const file=path.join(input.outputPath,input.filename);
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=size=1280x704:rate=24','-f','lavfi','-i','sine=frequency=440',
     '-frames:v','120','-t','5','-preset','ultrafast','-pix_fmt','yuv420p',file]);
   fs.writeFileSync(file+'.astra-genai.json',JSON.stringify({version:1,baseUrl:astraGenaiBaseUrl(),operation:'scene',fingerprint:'fixture',videoPath:file,jobId:'recover-1',status:'completed',sha256:digest(fs.readFileSync(file))}));
   throw new Error('caller interrupted');
 }),/interrupted/);
 assert.equal((await videoStatus({episode:f.episode,requestId:'genai',action:'refresh'})).status,'completed');
 await f.execute(p,async()=>assert.fail('must reuse recovered result'));assert.equal(calls,1);
});

test('a paired GenAI scene opens shot 1 on the opening, keeps each line with its speaker, rejects a missing voice and reproduces the approved request', async t => {
 const f=await pinnedSpeakerScene(t,'reference');
 const input={episode:f.episode,sceneNo:1,requestId:'msr',args:{reserveUsd:.25}};
 const p=planVideo(input);
 assert.equal(p.tool,'astra_genai_scene');
 assert.equal(p.args.resolution,'576x1024');
 assert.deepEqual(p.args.shots.map(shot=>[shot.id,shot.frames,shot.imagePath]),[['s1',57,path.join(f.episode,'storyboard/opening.png')],['s2',56,undefined]]);
 assert.deepEqual(p.args.cast.map(member=>[member.id,path.basename(member.voicePath)]),[['hero','hero.wav'],['guest','guest.wav']]);
 assert.deepEqual(p.args.references,[]);
 assert.ok(p.imageBindings.some(i=>i.id==='start' && i.submitted));
 const [first,second]=p.sceneRequest.prompt.split('Then cut directly.');
 assert.match(first,/hero \(Image 1, Audio 1\): "You came\."/);
 assert.match(second,/guest \(Image 2, Audio 2\): "I stayed\."/);
 assert.ok(p.sceneRequest.prompt.length<=2000);
 assert.equal(p.quote.reserveUsd,.25);
 const stored=JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',p.id+'.json')));
 assert.equal(planVideo({...input,tool:p.tool,args:stored.sourceArgs}).id,p.id);
 delete f.board.SB_DOC.characters[1].voiceReference;f.save();
 assert.throws(()=>planVideo({...input,requestId:'missing-voice'}),/scene_speech_references/);
});

test('native gateway video settings select the Desktop adapter and preserve audio loss policy',t=>{
 const f=fixture(t,{engine:'astra-genai-desktop',model:'ltx-2.5-fast',resolution:'270p'});
 const audio=singleSpeakerScene(f,121/24);
 const shot=f.board.SCENES[0], scene=f.board.STRUCTURE.scenes[0];

 scene.videoDirection.openingPositions.push({character:'guest',images:[],position:'Across the desk.'});
 f.board.SB_DOC.characters.push({id:'guest'});
 f.save();
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'desktop',args:{reserveUsd:0}});
 assert.equal(p.tool,'astra_genai_desktop_audio2video');assert.equal(p.args.allowAudioTruncation,false);assert.equal(p.args.model,'ltx-2.5-fast');assert.equal(p.args.resolution,'270p');assert.ok(p.inputs[audio]);
 assert.equal(p.voiceContinuity.strategy,'supplied_audio');
 assert.deepEqual(p.speechRoute.speakers,['hero']);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'wrong',operation:'image',args:{prompt:'ball',imagePath:audio,duration:2,loras:[{ref:'x'}],reserveUsd:0}}));
});
test('a saved engine that cannot keep a voice is refused by name, not as a missing adapter',t=>{
 const f=fixture(t);
 for (const video of [{engine:'veo',model:'veo-3.1-fast-generate-preview',resolution:'720p'},{engine:'seedance',model:'seedance-1-5-pro-251215',resolution:'720p'}]) {
  f.board.PRODUCTION.modelSettings={overrides:[{scope:'shot',shotId:'s1',request:'Old choice',video}]};f.save();
  assert.throws(()=>f.plan(),/video_engine_unsupported/);
 }
 assert.throws(()=>speechVideoCapabilities('veo','veo-3.1-fast-generate-preview'),/video_engine_unsupported/);
});


test('storyboard timing follows snapshot, scoped overrides, source trim and outgoing handles before media', async t => {
  const f = fixture(t, selection);
  Object.assign(f.board.SCENES[0], { duration: 14, edit: { in: .5 }, shot: { render: { mode: 'generated_video' } } });
  f.board.SCENES[0].visual.bg = 'opening.png';
  fs.writeFileSync(path.join(f.episode,'storyboard','opening.png'),png);
  f.board.SCENES[1].transition = 'dissolve';
  f.save();
  const fit = readShotVideoTiming(f.episode, 's1');
  assert.equal(fit.status, 'fits');
  assert.equal(fit.maxSeconds, 15);
  assert.ok(Math.abs(fit.requiredSeconds - 14.9) < 1e-9);
  assert.equal(fit.request.durationSeconds, 15);
  const { readStoryboard, storyboardReadSchema } = await import('../dist/storyboard.js');
  assert.equal(readStoryboard(storyboardReadSchema.parse({ path: path.join(f.episode, 'storyboard') })).videoTiming[0].status, 'fits');
  f.board.SCENES[0].duration = 21; f.save();
  assert.equal(readShotVideoTiming(f.episode, 's1').status, 'split_required');
  assert.throws(() => planVideo({ episode: f.episode, sceneNo:1, requestId: 'over', args: {} }), /video_duration_exceeded/);
  assert.equal(fs.existsSync(path.join(f.episode, '.work/video-routing/plans')), false);
  f.board.PRODUCTION.modelSettings = { overrides: [{ scope: 'shot', shotId: 's1', request: 'Fixture route change',
    video: { engine: 'seedance', model: 'dreamina-seedance-2-0-260128', resolution: '720p', operation: 'reference' } }] };
  // Use the registered 30-second model, not a family-wide limit.
  const { SEEDANCE_MODEL_SPECS } = await import('../dist/seedance-client.js');
  f.board.PRODUCTION.modelSettings.overrides[0].video.model = Object.entries(SEEDANCE_MODEL_SPECS).find(([, spec]) => spec.duration[1] === 30)[0];
  delete f.board.SCENES[0].visual.video;
  f.save();
  const changed = readShotVideoTiming(f.episode, 's1');
  assert.equal(changed.source, 'shot_override');
  assert.equal(changed.maxSeconds, 30);
  assert.equal(changed.status, 'fits');
});

test('storyboard timing on a GenAI project reads the scene grid', t => {
  const f = fixture(t, {engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'576x1024', operation:'reference'});
  Object.assign(f.board.SCENES[0], { duration: 5, shot: { render: { mode: 'generated_video' } } });
  f.save();
  const fit = readShotVideoTiming(f.episode, 's1');
  assert.equal(fit.status, 'fits');
  assert.ok(Math.abs(fit.maxSeconds - 361/24) < 1e-9);
  f.board.SCENES[0].duration = 16; f.save();
  assert.equal(readShotVideoTiming(f.episode, 's1').status, 'split_required');
});

test('two-speaker planning preserves the exact scene duration and refuses a stale performance',async t=>{
 const f=await pinnedSpeakerScene(t);
 const input={episode:f.episode,sceneNo:1,requestId:'timed',args:{reserveUsd:0}};
 const plan=planVideo(input);
 assert.deepEqual(plan.args.shots.map(shot=>shot.frames),[57,56]);
 assert.equal(plan.sceneRequest.frameCount,113);
 assert.deepEqual(plan.sceneRequest.shots.map(s=>[s.startFrame,s.endFrame]),[[0,57],[57,113]]);
 assert.throws(()=>planVideo({...input,args:{...input.args,numFrames:49}}),/scene_video_timing/);
 f.board.SCENES[1].duration=64/24;f.save();
 await assert.rejects(f.execute(plan,async()=>assert.fail('stale scene reached provider')),/video_plan_stale/);
 const next=planVideo({...input,requestId:'longer'});
 assert.deepEqual(next.args.shots.map(shot=>shot.frames),[57,64]);
});

test('a GenAI reference project plans silent and thought shots as scenes on their opening and requires bindings for a second speaking face', async t => {
 const {manageSpeech}=await import('../dist/speech.js');
 const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'1792x1024',operation:'reference'});
 const img=path.join(f.episode,'opening.png');
 fs.writeFileSync(img,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64'));
 const shot=f.board.SCENES[0];
 shot.visual.frames={mode:'reference',start:'../opening.png'};
 shot.visual.video.promptSource={action:'The character notices the open door.'};
 f.board.SB_DOC={characters:[{id:'hero',tts:{engine:'gemini',voiceId:'Kore',language:'ko',speed:1}}]};
 const plan=(generateAudio)=>planVideo({episode:f.episode,sceneNo:1,requestId:'thought',args:{duration:5,reserveUsd:0.25,generateAudio}},false);
 for(const narration of [[],[{id:'l1',speaker:'hero',delivery:'voiceover',tts:'A secret thought.'}]]) {
  shot.narration=narration;
  shot.performance=narration.length ? undefined : [{kind:'action',character:'hero',text:'Glances toward the open door.',durationSeconds:1}];
  f.save();
  const p=plan();
  assert.equal(p.tool,'astra_genai_scene');assert.equal(p.selection.operation,'image');
  assert.equal(p.selection.model,'ltx-2.5-22b-distilled');assert.equal(p.args.resolution,'1792x1024');
  assert.equal(p.args.generateAudio,narration.length===0);
  // With no cast picture, the opening is the scene's one subject as well as the first shot's picture.
  assert.deepEqual([p.args.cast,p.args.references,p.args.shots[0].imagePath],[[],[{id:'opening',role:'object',imagePath:img}],img]);
  assert.equal(p.args.prompt.includes('natural ambience'),narration.length===0);
  const withEffects = plan(true);
  assert.equal(withEffects.args.generateAudio,narration.length===0);
  assert.equal(withEffects.args.prompt.includes('sound effects from the visible actions'),narration.length===0);
  assert.doesNotMatch(withEffects.args.prompt,/silent scene/);
  const withPostSound = plan(false);
  assert.equal(withPostSound.args.generateAudio,false);
  assert.doesNotMatch(withPostSound.args.prompt,/natural ambience/);
  assert.equal(p.imageBindings.find(b=>b.id==='start').path,img);
  assert.match(p.args.prompt,/Start from the given first frame/);assert.match(p.args.prompt,/mouths stay closed/);
  assert.doesNotMatch(p.args.prompt,/A secret thought/);
  assert.equal(manageSpeech({path:path.join(f.episode,'storyboard'),action:'plan_video',shotId:'s1'}).plan.mode,'voiceover');
  assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'wrong',tool:'astra_genai_msr'}),/scene_render_selection/);
 }
 shot.visual.video.promptSource.action='She thinks: “A secret thought.”';
 f.save();
 assert.throws(plan,/video_voiceover_embedded/);
 shot.visual.video.promptSource.action='The character notices the open door.';
 shot.duration=5.1;f.save();
 assert.throws(plan,/video_duration_short/);
 // The scene takes the whole seconds the duration plan gives the shot, as frames.
 const frames=plan=>plan.args.shots.map(shot=>shot.frames);
 const timed=planVideo({episode:f.episode,sceneNo:1,requestId:'timed-thought',args:{reserveUsd:0.25}});
 assert.deepEqual(frames(timed),[144]);assert.ok(Math.abs(timed.durationPlan.requiredSeconds-5.1)<1e-9);
 const required=seconds=>planVideo({episode:f.episode,sceneNo:1,requestId:'required-thought',args:{requiredSeconds:seconds,reserveUsd:0.25}});
 assert.deepEqual(frames(required(5.1)),[144]);assert.deepEqual(frames(required(8.1)),[216]);
 assert.deepEqual(frames(required(1)),[144]);assert.equal(required(5.1).args.requiredSeconds,undefined);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'conflict',args:{requiredSeconds:5.1,duration:6,reserveUsd:0.25}}),/mutually exclusive/);
 shot.narration=[];delete shot.duration;
 shot.visual.video.promptSource.sound='Silent; narration is supplied separately.';
 f.save();
 assert.equal(plan().args.generateAudio,false);
 shot.narration=[{id:'l1',speaker:'hero',delivery:'on_screen',tts:'Hello'},{id:'l2',speaker:'friend',delivery:'on_screen',tts:'Hi'}];f.save();
 assert.throws(plan,/shot_multiple_speakers/);
 shot.narration[1]={id:'l2',speaker:'hero',delivery:'voiceover',tts:'A thought'};f.save();
 assert.throws(plan,/msr_speech_route|scene_video_mixed_delivery/);
});

test('H3 revisions compare the exact baseline shot text and reference before any generation', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 f.board.SCENES[1].referenceImage='guest.png';
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'draft',args:{reserveUsd:0}};
 const original=planVideo(input);
 f.board.SCENES[1].visual.action='The guest turns to the window.';
 f.save();
 const alternate=planVideo(input);
 const next={...input,requestId:'new',purpose:'revision',basedOnRequestId:'draft'};
 assert.throws(()=>planVideo(next,false),/video_parent_ambiguous/);
 const revised=planVideo({...next,basedOnPlanId:original.id},false);
 assert.equal(revised.revisionComparison.basedOnPlanId,original.id);
 const beat=revised.revisionComparison.promptChanges.find(change=>change.section==='Shot 2 (s2)');
 assert.match(beat.before.join(' '),/looks up/);
 assert.match(beat.after.join(' '),/turns to the window/);
 // A revision that names a base and sends the same request again is refused; a new take without a base still plans.
 assert.throws(()=>planVideo({...next,basedOnPlanId:alternate.id},false),/video_revision_unchanged/);
 assert.equal(planVideo({...input,requestId:'again'},false).args.prompt,alternate.args.prompt);
 assert.throws(()=>planVideo({...next,basedOnRequestId:'other',basedOnPlanId:original.id},false),/video_parent_missing/);
 const other='alternate-opening.png';
 fs.copyFileSync(path.join(f.episode,'storyboard/hero.png'),path.join(f.episode,'storyboard',other));
 f.board.STRUCTURE.scenes[0].frames.start=other;
 f.save();
 const withReference=planVideo({...next,basedOnPlanId:original.id},false);
 assert.ok(withReference.revisionComparison.referenceChanges.some(change=>change.after?.includes(other)));
 assert.equal(f.gateway.submitted.length,0);
});

test('H3 previews the actual picture dimensions and explains draft-only controls outside the request', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[72,72]);
 const dir=path.join(f.episode,'storyboard');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=yellow:s=64x96','-frames:v','1',path.join(dir,'cup.png')]);
 f.board.SCENES[1].referenceImage='cup.png';
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'sheet-size',maxCostUsd:0};
 const plan=planVideo({...input,args:{referenceImageShortEdge:1024,numInferenceSteps:24}},false);
 const {referenceImages,advice}=plan.promptGuidance;
 assert.deepEqual(referenceImages.slice(0,2).map(r=>[r.label,r.width,r.height,r.shortEdge]),
   [['<Picture 1>',32,32,32],['<Picture 2>',32,32,32]]);
 assert.ok(referenceImages.some(r=>r.role==='object'&&r.width===64&&r.height===96&&r.shortEdge===64));
 assert.equal(referenceImages.length,plan.args.cast.flatMap(m=>m.images).length+plan.args.references.length+plan.args.shots.filter(s=>s.imagePath).length);
 assert.ok(referenceImages.every(r=>plan.promptSlots.some(slot=>slot.key===r.key&&slot.label===r.label)));
 assert.ok(advice.some(a=>a.code==='h3_draft_controls'));
 assert.deepEqual(plan.args,planVideo(input,false).args);
});

test('H3 preserves a declared silent listener in a free picture slot without giving them a voice', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[72,72]);
 f.board.STRUCTURE.scenes[0].speakers=['hero'];
 f.board.SCENES[1].visual.character=['guest'];
 f.board.SCENES[1].referenceImage='guest.png';
 f.board.SCENES[1].narration=[];
 f.save();
 const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'listener',maxCostUsd:0},false);
 assert.deepEqual(plan.args.cast.map(person=>[person.id,Boolean(person.voicePath)]),[['hero',true],['guest',false]]);
 assert.equal(plan.directionWarnings.some(w=>w.startsWith('scene_cast_unreferenced:')),false);
});

test('sheet policy follows reference-capable models and leaves the opening-only contract intact', t => {
  for (const video of [
    {engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit'},
    {engine:'minimax',model:'MiniMax-H3',resolution:'768P'},
    {engine:'heygen',model:'heygen-video-1'},
    {engine:'veo',model:'veo-3.1-generate-001',resolution:'720p'},
    {engine:'higgsfield',model:'seedance_2_5',resolution:'720p'},
    {engine:'veo',model:'veo-3.1-generate-001',resolution:'720p',operation:'image'}
  ]) {
    const selection={operation:'reference',...video};
    const f=fixture(t,selection);
    const card=f.board.SCENES[0];
    const folder=path.join(f.root,'data/c/assets/characters/hero');
    fs.mkdirSync(folder,{recursive:true});
    const panels={};
    for (const view of ['face','front','back']) {
      fs.writeFileSync(path.join(folder,view+'.png'),png);
      panels[view]={file:view+'.png'};
    }
    fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
    f.board.SB_DOC={characters:[{id:'hero',panels:{face:path.relative(path.join(f.episode,'storyboard'),path.join(folder,'face.png'))}}]};
    card.visual.character=['hero'];
    card.shot={size:'ms',angle:'eye'};
    if (selection.operation==='reference') card.visual.frames={mode:'reference'};
    card.visual.action='The visitor waves.';
    card.duration=8;
    f.save();
    const ctx=routingContext(f.episode,undefined,1);
    const refs=ctx.shot.visual.references?.filter(ref=>ref.use!=='image') ?? [];
    assert.equal(ctx.selection.operation,selection.operation,video.engine);
    if (video.operation==='image') {
      assert.equal(refs.length,0);
      assert.equal(ctx.shot.visual.frames.start,'opening.png');
    } else {
      assert.equal(refs.length,2,video.engine);
      if (video.engine!=='higgsfield') {
        const tool=video.engine==='mlx'?'fasth3_omni_reference':video.engine+'_reference';
        const request=prepareVideoImages(tool,{model:video.model,prompt:'The visitor waves.'},ctx.shot,f.episode);
        assert.equal(request.args.referenceImagePaths[0],path.resolve(f.episode,'storyboard',refs[0].path));
        assert.match(request.args.prompt,/panel layout/);
      }
      assert.match(refs[0].path,/hero\/face\.png$/,video.engine);
      assert.match(refs[1].path,/hero\/sheet-[a-f0-9]{64}\.png$/,video.engine);
    }
  }
});

for (const video of [
  {engine:'minimax',model:'MiniMax-H3',resolution:'768P'},
  {engine:'heygen',model:'heygen-video-1'},
  {engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit'},
  {engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'480p'}
]) test('silent shot reference plan preserves the face and start on '+video.engine, async t => {
  const f=await pinnedSpeakerScene(t,'reference',['hero'],video,[144]);
  const dir=path.join(f.episode,'storyboard'), folder=path.join(f.root,'data/c/assets/characters/hero');
  const actor=f.board.SB_DOC.characters[0];
  fs.mkdirSync(folder,{recursive:true});
  const panels={};
  for(const view of ['face','front','back']) {
    const file=view+'.png';
    fs.copyFileSync(path.join(dir,'hero.png'),path.join(folder,file));
    panels[view]={file};
    actor.panels[view]=path.relative(dir,path.join(folder,file));
  }
  fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
  if (video.engine==='seedance') registeredFace(t,folder,'asset-hero');
  delete f.board.STRUCTURE.scenes[0].speakerReferences;
  const card=f.board.SCENES[0];
  card.visual.character=['hero'];
  card.referenceImage='opening.png';
  card.shot.videoDesign={before:'A hand holds the cup.',action:'A hand raises the cup.',after:'The hand is still.'};
  Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
  const shot=f.board.SCENES[0];
  shot.shot.cameraWork={technique:'camera.static',reason:'Hold the crop.'};
  shot.narration=[];
  const plan=()=>{ f.save(); return planVideo({episode:f.episode,sceneNo:1,part:'s1',requestId:'silent-face',maxCostUsd:10},false); };
  shot.visual.locationFrame={headed:[]};
  const insert=plan();
  assert.equal(insert.selection.operation,'reference');
  assert.deepEqual(insert.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
  assert.match(insert.args.prompt,/no face in view/);
  assert.equal(insert.args.referenceAudioPaths?.length??0,0);
  shot.visual.character=[];
  shot.visual.characterInputs=[{character:'hero',visibility:'hands_only'}];
  const owned=plan();
  assert.deepEqual(owned.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
  assert.match(owned.args.prompt,/no face in view/);
  delete shot.visual.characterInputs;
  f.save();
  const object=routingContext(f.episode,undefined,1,false,'s1');
  assert.ok(!object.shot.visual.references?.some(ref=>ref.character));
  shot.visual.character=['hero'];
  delete shot.visual.locationFrame;
  const originalSize=shot.shot.size;
  for (const [size,field] of [['cu','cutType'],['ecu','cutType'],['cu','cutRole'],['cu','hands']]) {
    shot.shot.size=size;
    if (field==='hands') shot.visual.characterInputs=[{character:'hero',visibility:'hands_only'}];
    else shot.shot[field]='insert';
    const detail=plan();
    assert.deepEqual(detail.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
    assert.match(detail.args.prompt,/no face in view/);
    assert.doesNotMatch(detail.args.prompt,/appearance: hero|face and the top of the shoulders|crown lightly cropped/i);
    delete shot.visual.characterInputs;
    delete shot.shot[field];
  }
  shot.shot.size='back';
  shot.shot.videoDesign={before:'The visitor faces the wall.',action:'She stands still with her back to the camera.',after:'She remains facing away.'};
  const held=plan();
  assert.deepEqual(held.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','back.png','opening.png']);
  assert.match(held.args.prompt,/Keep the rear view/);
  assert.doesNotMatch(held.args.prompt,/appearance: hero/);
  shot.shot.size=originalSize;
  shot.shot.videoDesign=card.shot.videoDesign;
  shot.visual.locationFrame={headed:[]};
  fs.unlinkSync(path.join(folder,'back.png'));
  assert.deepEqual(plan().args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
  if (video.engine==='seedance') {
    delete shot.visual.locationFrame;
    shot.shot.size='cu';
    const close=plan();
    assert.deepEqual(close.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
    assert.equal(close.characterBindings.find(row=>row.role==='face').asset.assetId,'asset-hero');
    fs.copyFileSync(path.join(dir,'hero.png'),path.join(folder,'back.png'));
    shot.shot.size='ms';
    shot.shot.videoDesign={before:'The coat hangs still.',action:'The coat sways.',after:'The coat settles.'};
    shot.visual.characterInputs=[{character:'hero',bodyView:'front',visibility:'body_only'}];
    assert.throws(plan,/modelark_asset_registration_required/);
    const sheet=fs.readdirSync(folder).find(file=>/^sheet-[a-f0-9]{64}\.png$/.test(file));
    assert.ok(sheet);
    registeredFace(t,folder,'asset-hero',sheet);
    const body=plan();
    assert.deepEqual(body.args.referenceImagePaths.map(file=>path.basename(file)),['face.png',sheet,'opening.png']);
    assert.match(body.args.prompt,/hero only: Keep the body-only crop\. Use the portrait for identity only\. Keep the face outside the crop/);
    assert.doesNotMatch(body.args.prompt,/appearance: hero/);
    shot.visual.characterInputs[0].visibility='face_visible';
    const visible=plan();
    assert.deepEqual(visible.args.referenceImagePaths,body.args.referenceImagePaths);
    assert.match(visible.args.prompt,/appearance: hero/);
    assert.doesNotMatch(visible.args.prompt,/Keep the face outside the crop/);
    shot.visual.characterInputs[0].bodyView='back';
    shot.shot.videoDesign={before:'A visitor shows the collar of a coat.',action:'The visitor smiles over her shoulder.',after:'She holds the pose.'};
    const shoulder=plan();
    assert.deepEqual(shoulder.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','back.png','opening.png']);
    assert.match(shoulder.args.prompt,/appearance: hero/);
    assert.doesNotMatch(shoulder.args.prompt,/Keep the face outside the crop|Keep the rear view/);
    shot.visual.characterInputs[0].visibility='body_only';
    const hidden=plan();
    assert.deepEqual(hidden.args.referenceImagePaths,shoulder.args.referenceImagePaths);
    assert.match(hidden.args.prompt,/hero only: Keep the rear view/);
    assert.doesNotMatch(hidden.args.prompt,/appearance: hero/);
    return;
  }
  fs.copyFileSync(path.join(dir,'hero.png'),path.join(folder,'back.png'));
  shot.visual.locationFrame={headed:['hero']};
  const medium=plan();
  assert.deepEqual(medium.args.referenceImagePaths.map(file=>path.basename(file).replace(/sheet-[a-f0-9]{64}/,'sheet')),
    ['face.png','sheet.png','opening.png']);
  shot.shot.size='back';
  shot.shot.videoDesign={before:'She faces away.',action:'She turns around.',after:'She smiles at the camera.'};
  assert.deepEqual(plan().args.referenceImagePaths,medium.args.referenceImagePaths);
  shot.shot.videoDesign={before:'She faces the camera.',action:'She waves.',after:'She stays still.'};
  shot.visual.camera={view:{mode:'front',subject:'The visitor',crop:'Waist up',reason:'See the wave.'}};
  assert.deepEqual(plan().args.referenceImagePaths,medium.args.referenceImagePaths);
  shot.shot.size=originalSize;
  shot.visual.camera={view:{mode:'rear',subject:'The visitor',crop:'Waist up',reason:'Begin behind the visitor.'}};
  for (const [action,after] of [
    ['The visitor turns to face the camera.','The visitor faces the camera.'],
    ['She turns 180 degrees.','We see her face in full.'],
    ['She turns slowly.','She looks directly into the lens.'],
    ['She turns on her heel.','She smiles.'],
    ['She turns 180 degrees to face the camera, waves, then turns back to the wall.','Her back faces the camera again.'],
    ['She turns away from the wall to face the camera, waves, then turns back to the wall.','Her back faces the camera again.'],
    ['She makes a half turn and steps back.','She faces the wall again.'],
    ['She turns in her chair.','Her face is now visible.']
  ]) {
    shot.shot.videoDesign={before:'The visitor faces away.',action,after};
    const turn=plan();
    assert.deepEqual(turn.args.referenceImagePaths,medium.args.referenceImagePaths);
    assert.doesNotMatch(turn.args.prompt,/Keep the face outside the crop/);
  }
  for (const action of ['She turns the head of the screw.','She turns on the lamp.','She turns a full page in the book.',
    'She turns the dial a quarter turn.','She gives the knob a half turn.']) {
    shot.shot.videoDesign={before:'She faces the wall.',action,after:'Her back stays toward the camera.'};
    const rear=plan();
    assert.deepEqual(rear.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','back.png','opening.png']);
    assert.match(rear.args.prompt,/Keep the face outside the crop/);
  }
});

for (const video of [{engine:'minimax',model:'MiniMax-H3',resolution:'768P'},{engine:'heygen',model:'heygen-video-1'},
  {engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit'}])
test('a hosted reference shot reserves faces before additional views on '+video.engine, async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest','third'],video,[144,144,144],2);
 const dir=path.join(f.episode,'storyboard');
 for (const actor of f.board.SB_DOC.characters) {
   const folder=path.join(f.root,'data/c/assets/characters',actor.id);
   fs.mkdirSync(path.join(folder,'heads'),{recursive:true});
   const panels={};
   for(const view of ['face','front','back']) {
     const file=(view==='face'?'heads/':'')+view+'.png';
     fs.copyFileSync(path.join(dir,actor.id+'.png'),path.join(folder,file));
     panels[view]={file};
     actor.panels[view]=path.relative(dir,path.join(folder,file));
   }
   fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
 }
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 for (const card of f.board.SCENES) {
   card.shot.videoDesign={before:'The trio waits.',action:card.visual.action,after:'They listen.'};
   card.referenceImage='opening.png';
 }
 Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
 const card=f.board.SCENES[0];
 for (const row of f.board.SCENES) row.shot.cameraWork={technique:'camera.static',reason:'Keep the three together.'};
 const files=(omitted='third')=>{
   f.save();
   const plan=planVideo({episode:f.episode,sceneNo:1,part:'s1',requestId:'hosted-trio',maxCostUsd:10},false);
   if (card.visual.character.length===3 && video.engine!=='mlx')
     assert.ok(plan.directionWarnings.some(line=>line.startsWith('character_sheet_omitted: '+omitted)));
   return plan.args.referenceImagePaths.map(file=>path.relative(dir,file));
 };
 card.visual.character=['guest','hero','third'];
 const principals=video.engine==='mlx'?3:2;
 assert.deepEqual(files().slice(0,principals),f.board.SB_DOC.characters.slice(0,principals).map(actor=>actor.panels.face));
 for (const portrait of ['third.png',f.board.SB_DOC.characters[2].panels.face]) {
   f.board.STRUCTURE.scenes[0].speakerReferences=[{character:'third',path:portrait}];
   const reserved=files('guest');
   assert.deepEqual(reserved.slice(0,2),[f.board.SB_DOC.characters[0].panels.face,portrait]);
   assert.equal(reserved.at(-1),'opening.png');
 }
 card.visual.character=['guest','hero'];
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 const pair=files();
 assert.deepEqual(pair.slice(0,2),f.board.SB_DOC.characters.slice(0,2).map(actor=>actor.panels.face));
 assert.match(pair[2],/hero\/sheet-/);
 assert.match(pair[3],/guest\/sheet-/);
 assert.equal(pair.at(-1),'opening.png');
 f.board.STRUCTURE.scenes[0].speakerReferences=[{character:'guest',path:'guest.png'}];
 const selected=files();
 assert.deepEqual(selected.slice(0,2),[f.board.SB_DOC.characters[0].panels.face,'guest.png']);
 assert.match(selected[2],/hero\/sheet-/);
 assert.equal(selected.at(-1),'opening.png');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=cyan:s=32x32','-frames:v','1',path.join(dir,'chosen.png')]);
 f.board.STRUCTURE.scenes[0].speakerReferences=[{character:'guest',path:'chosen.png'}];
 card.visual.characterInputs=[{character:'guest',bodyView:'back'},{character:'hero',bodyView:'front'}];
 const chosen=files();
 assert.deepEqual(chosen,[pair[0],'chosen.png',pair[2],f.board.SB_DOC.characters[1].panels.back,'opening.png']);
 const context=routingContext(f.episode,undefined,1,false,'s1');
 const guest=context.shot.visual.characterInputs.find(person=>person.character==='guest');
 assert.equal(guest.face.path,'chosen.png');
 assert.equal(guest.bodyView,'back');
 assert.deepEqual(Array.from(context.sceneDirection.openingPositions.find(row=>row.character==='guest').images),[2,4]);
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 card.narration=[];
 card.visual.characterInputs=[{character:'guest',bodyView:'back'},{character:'hero',bodyView:'front'}];
 card.visual.camera={view:{mode:'rear',subjectId:'guest',subjectType:'person',subject:'The guest',crop:'Waist up',reason:'Watch the host behind the guest.'}};
 card.shot.videoDesign={before:'The hero faces the door and the guest shows her back.',
   action:'The hero turns around. The guest keeps her back to the camera.',after:'The guest remains facing away.'};
 f.save();
 const mixed=planVideo({episode:f.episode,sceneNo:1,part:'s1',requestId:'mixed-views',maxCostUsd:10},false);
 const pictures=mixed.args.referenceImagePaths.map(file=>path.relative(dir,file));
 assert.deepEqual(pictures.slice(0,2).sort(),pair.slice(0,2).sort());
 assert.ok(pictures.some(file=>/hero\/sheet-/.test(file)));
 assert.ok(pictures.some(file=>/guest\/back\.png$/.test(file)));
 assert.equal(pictures.at(-1),'opening.png');
 assert.match(mixed.args.prompt,/guest only: Keep the rear view/);
 assert.doesNotMatch(mixed.args.prompt,/hero only: Keep the rear view|hero facial identity and hair only\. Keep the face outside/);
 delete card.visual.camera;
 delete card.visual.characterInputs;
 card.visual.character=['hero'];
 const root=path.join(f.root,'data/c/assets/characters/hero');
 const manifest=path.join(root,'panels.json');
 const current=JSON.parse(fs.readFileSync(manifest,'utf8'));
 const saveFace=face=>{
   current.panels.face=face;
   fs.writeFileSync(manifest,JSON.stringify(current));
 };
 const {canonicalReferences}=require('../../skills/channel/references/character-panels.js');
 card.visual.references=canonicalReferences(dir,card.id,['hero'],'both');
 card.visual.frames={mode:'reference',start:'opening.png'};
 const previous=files();
 assert.match(previous[0],/hero\/heads\/face\.png$/);
 assert.match(previous[1],/hero\/sheet-/);
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=32x32','-frames:v','1',path.join(root,'new.png')]);
 saveFace({file:'new.png'});
 const updated=files();
 assert.equal(updated.length,3);
 assert.match(updated[0],/hero\/new\.png$/);
 assert.match(updated[1],/hero\/sheet-/);
 assert.notEqual(updated[1],previous[1]);
 assert.equal(updated[2],'opening.png');
 const refreshed=planVideo({episode:f.episode,sceneNo:1,part:'s1',requestId:'refreshed',maxCostUsd:10},false);
 assert.match(refreshed.args.prompt,/appearance: hero \([^)]*1>?\)/);
 assert.match(card.visual.references[0].path,/heads\/face\.png$/);
 fs.unlinkSync(path.join(root,'new.png'));
 assert.throws(files,/character_panel_missing: hero.*face/);
 f.board.STRUCTURE.scenes[0].speakerReferences=[{character:'hero',path:'hero.png'}];
 assert.deepEqual(files(),['hero.png','opening.png']);
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 saveFace({file:'heads/face.png',purpose:'episode_scene'});
 assert.throws(files,/character_panel_missing: hero.*face/);
 fs.writeFileSync(manifest,'{');
 assert.throws(files,/character_sheet_missing: hero.*unreadable/);
});

test('H3 scopes a hand insert to its own shot when its owner also speaks on camera', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[72,72]);
 const dir=path.join(f.episode,'storyboard'), folder=path.join(f.root,'data/c/assets/characters/hero');
 fs.mkdirSync(folder,{recursive:true});
 const panels={};
 for (const view of ['face','front','back']) {
   const file=view+'.png';
   fs.copyFileSync(path.join(dir,'hero.png'),path.join(folder,file));
   panels[view]={file};
   f.board.SB_DOC.characters[0].panels[view]=path.relative(dir,path.join(folder,file));
 }
 fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
 const scene=f.board.STRUCTURE.scenes[0];
 scene.speakers=['hero'];
 delete scene.speakerReferences;
 scene.videoDirection.openingPositions=scene.videoDirection.openingPositions.slice(0,1);
 const [speaker,insert]=f.board.SCENES;
 speaker.visual.character=['hero'];
 insert.visual.character=['hero'];
 insert.narration=[];
 insert.referenceImage='cup.png';
 fs.writeFileSync(path.join(dir,insert.referenceImage),png);
 insert.shot.size='insert';
 insert.visual.action='The hand lifts a cup.';
 insert.visual.characterInputs=[{character:'hero',visibility:'hands_only'}];
 f.save();
 const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'speaker-insert',maxCostUsd:0},false);
 assert.deepEqual(plan.args.cast.map(person=>[person.id,...person.images.map(image=>image.role)]),[['hero','face','sheet']]);
 assert.ok(path.basename(plan.args.cast[0].voicePath).startsWith(f.board.SB_DOC.characters[0].voiceReference.sha256));
 const wire=genaiSceneBody(plan.args,file=>'asset://'+path.basename(file)).input;
 assert.match(JSON.stringify(wire),/opening.png/);
 assert.match(wire.prompt,/Keep the speaking face visible/);
 assert.match(wire.prompt,/Shot 2: .*no face in view/);
 assert.doesNotMatch(wire.prompt,/Keep the face outside the crop|Shot 1: .*no face in view/);
});

test('shot video sends the face first with the useful additional view and keeps the voice and opening', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest','third'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[168,72,72]);
 const board=path.join(f.episode,'storyboard');
 for (const actor of f.board.SB_DOC.characters) {
   const folder=path.join(f.root,'data/c/assets/characters',actor.id);
   fs.mkdirSync(folder,{recursive:true});
   const panels={};
   for(const view of ['face','front','back']) {
     const file=view+'.png';
     fs.copyFileSync(path.join(board,actor.id+'.png'),path.join(folder,file));
     panels[view]={file,view,purpose:'character_reference'};
     actor.panels[view]=path.relative(board,path.join(folder,file));
   }
   fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
 }
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 for (const card of f.board.SCENES) {
   card.visual.character=[card.narration[0].speaker];
   card.shot.videoDesign={before:'At the door.',action:card.visual.action,after:'They wait.'};
   card.referenceImage='opening.png';
 }
 Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
 for (const card of f.board.SCENES) card.shot.cameraWork={technique:'camera.static',reason:'Hold on the speaker.'};
 const card=f.board.SCENES[0];
 const run=()=>{f.save();return planVideo({episode:f.episode,sceneNo:1,part:'s1',requestId:'sheet-shot',maxCostUsd:0},false);};
 const roles=plan=>plan.args.cast.map(person=>[person.id,...person.images.map(image=>image.role)]);
 card.shot.render={mode:'generated_video'};
 f.save();
 const preview=require('../../skills/storyboard/references/video-production.js').read(board,f.board);
 assert.deepEqual(preview.shotPictures.s1.references.map(ref=>path.basename(ref.path)),['face.png']);
 const folder=path.join(f.root,'data/c/assets/characters/hero');
 readShotVideoTiming(f.episode,'s1');
 assert.ok(!fs.readdirSync(folder).some(file=>file.startsWith('sheet-')));
 const wide=run();
 assert.deepEqual(roles(wide),[['hero','face','sheet']]);
 assert.ok(path.basename(wide.args.cast[0].voicePath).startsWith(f.board.SB_DOC.characters[0].voiceReference.sha256));
 assert.match(wide.args.cast[0].images[1].imagePath,/hero\/sheet-[a-f0-9]{64}\.png$/);
 const wire=genaiSceneBody(wide.args,file=>'asset://'+path.basename(file)).input;
 assert.match(JSON.stringify(wire),/opening.png/);
 assert.match(wire.prompt,/panel layout/);
 fs.appendFileSync(path.join(folder,'back.png'),'updated');
 const changed=run();
 assert.notEqual(changed.contextRevision,wide.contextRevision);
 assert.notEqual(changed.args.cast[0].images[1].imagePath,wide.args.cast[0].images[1].imagePath);
 const manifest=path.join(folder,'panels.json'), registration=JSON.parse(fs.readFileSync(manifest));
 const identity=path.join(folder,'identity.md');
 fs.writeFileSync(identity,'# Hero');
 fs.writeFileSync(path.join(board,'cast.json'),JSON.stringify({characters:[{id:'hero',source:path.relative(board,identity)}]}));
 const current=path.join(folder,'current.png');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=cyan:s=32x32','-frames:v','1',current]);
 registration.panels.face.file='current.png';
 fs.writeFileSync(manifest,JSON.stringify(registration));
 const refreshed=run();
 assert.ok(fs.existsSync(path.join(folder,'face.png')));
 assert.deepEqual(roles(refreshed),[['hero','face','sheet']]);
 assert.equal(refreshed.args.cast[0].images[0].imagePath,current);
 assert.notEqual(refreshed.args.cast[0].images[1].imagePath,changed.args.cast[0].images[1].imagePath);
 assert.notEqual(refreshed.contextRevision,changed.contextRevision);
 assert.notEqual(refreshed.id,changed.id);
 registration.panels.face.file='face.png';
 fs.writeFileSync(manifest,JSON.stringify(registration));
 fs.unlinkSync(path.join(board,'cast.json'));
 card.shot.size='cu';
 assert.deepEqual(roles(run()),[['hero','face']]);
 card.shot.size='ms';
 card.shot.videoDesign.action='He turns around.';
 assert.deepEqual(roles(run()),[['hero','face','sheet']]);
 card.visual.character=['guest','hero'];
 assert.deepEqual(roles(run()),[['hero','face'],['guest','face']]);
 card.visual.characterInputs=[{character:'hero',bodyView:'front'},{character:'guest',visibility:'hands_only'}];
 card.visual.locationFrame={headed:['hero']};
 const mixed=run();
 assert.deepEqual(roles(mixed),[['hero','face'],['guest','face']]);
 assert.ok(path.basename(mixed.args.cast[0].voicePath).startsWith(f.board.SB_DOC.characters[0].voiceReference.sha256));
 assert.equal(mixed.args.cast[1].voicePath,undefined);
 const mixedWire=genaiSceneBody(mixed.args,file=>'asset://'+path.basename(file)).input;
 assert.match(mixedWire.prompt,/show only the hands of guest/);
 assert.doesNotMatch(mixedWire.prompt,/appearance: guest|no face in view/);
 assert.match(JSON.stringify(mixedWire),/opening.png/);
 delete card.visual.locationFrame;
 delete card.visual.characterInputs;
 card.visual.character=['guest','third','hero'];
 const crowd=run();
 assert.deepEqual(roles(crowd),[['hero','face'],['guest','face']]);
 assert.ok(crowd.directionWarnings.some(line=>line.startsWith('character_sheet_omitted: third')));
 for (const portrait of ['third.png',f.board.SB_DOC.characters[2].panels.face]) {
   f.board.STRUCTURE.scenes[0].speakerReferences=[{character:'third',path:portrait}];
   const reserved=run();
   assert.deepEqual(roles(reserved),[['hero','face'],['third','face']]);
   assert.equal(reserved.args.cast[1].images[0].imagePath,path.resolve(board,portrait));
   assert.ok(reserved.directionWarnings.some(line=>line.startsWith('character_sheet_omitted: guest')));
   assert.match(JSON.stringify(genaiSceneBody(reserved.args,file=>'asset://'+path.basename(file)).input),/opening.png/);
 }
 delete f.board.STRUCTURE.scenes[0].speakerReferences;
 f.board.STORY.shotBoundaryVersion=1;
 card.narration[0].delivery='off_screen';
 const offscreen=run();
 assert.deepEqual(roles(offscreen),[['hero','face'],['guest','face']]);
 assert.ok(path.basename(offscreen.args.cast[0].voicePath).startsWith(f.board.SB_DOC.characters[0].voiceReference.sha256));
 assert.ok(offscreen.directionWarnings.some(line=>line.startsWith('character_sheet_omitted: third')));
 card.visual.character=['hero'];
 card.narration=[];
 card.shot.videoDesign.action='He waits.';
 assert.deepEqual(roles(run()),[['hero','face','sheet']]);
 card.visual.camera={view:{mode:'rear',subject:'Hero',crop:'Waist up',reason:'Keep the visitor anonymous.'}};
 card.videoDirection={prompt:'The visitor waits by the door.'};
 const fixed=run();
 assert.deepEqual(roles(fixed),[['hero','face','back']]);
 const fixedWire=genaiSceneBody(fixed.args,file=>'asset://'+path.basename(file)).input;
 assert.match(fixedWire.prompt,/Keep the face outside the crop/);
 assert.doesNotMatch(fixedWire.prompt,/appearance: hero/);
 delete card.visual.camera;
 card.visual.character=['hero','guest'];
 card.visual.locationFrame={headed:['hero']};
 const partial=run();
 assert.deepEqual(roles(partial),[['hero','face'],['guest','face']]);
 const partialWire=genaiSceneBody(partial.args,file=>'asset://'+path.basename(file)).input;
 assert.match(partialWire.prompt,/guest only: Keep the authored crop/);
 assert.doesNotMatch(partialWire.prompt,/appearance: guest|no face in view/);
 // A staged camera can measure the chest and face with a world-space target.
 card.visual.camera={view:{mode:'front',subjectId:'hero',subject:'The runner',reason:'Follow the retreat',
   crop:'His face, shoulders and both hands fill the frame.',target:{point:[1,2,1.5],span:1.2}}};
 for (const type of [undefined,'detail']) {
   if (type) card.visual.camera.view.subjectType=type;
   const tracked=genaiSceneBody(run().args,file=>'asset://'+path.basename(file)).input;
   assert.doesNotMatch(tracked.prompt,/no face in view|hero only: Keep the authored crop/);
   assert.match(tracked.prompt,/guest only: Keep the authored crop/);
 }
 // A required face in a later guide must not turn an empty opening into a
 // prohibition on faces for the entire take.
 const panels=require('../../skills/channel/references/character-panels.js');
 delete card.visual.locationFrame;
 card.visual.guideFrames=[{triggers:['opening'],picture:'The runner arrives.',visibleSubjects:[]},
   {triggers:['reaction'],picture:'His face enters the frame.',visibleRegions:[{actor:'hero',part:'face'}]}];
 assert.equal(panels.detailOnly(card),false);
 assert.equal(panels.portraitHidden(card,'hero'),false);
 card.visual.locationFrame={headed:[]};
 for(const part of ['face','eyes','mouth']) {
   card.visual.guideFrames[1].visibleRegions[0].part=part;
   assert.equal(panels.portraitHidden(card,'hero'),false);
   const guided=genaiSceneBody(run().args,file=>'asset://'+path.basename(file)).input;
   assert.doesNotMatch(guided.prompt,/no face in|nobody else enters|hero only: Keep the authored crop/);
   assert.match(guided.prompt,/guest only: Keep the authored crop/);
   assert.deepEqual(card.visual.locationFrame.headed,[]);
 }
 card.visual.characterInputs=[{character:'hero',visibility:'hands_only'}];
 assert.equal(panels.portraitHidden(card,'hero'),true);
 assert.match(run().args.prompt,/no face in view/);
 delete card.visual.characterInputs;
 delete card.visual.guideFrames;
 card.visual.camera.view.crop='Only the runner’s hands fill the frame.';
 assert.match(run().args.prompt,/no face in view/);
 delete card.visual.camera;
 delete card.visual.locationFrame;
 card.visual.character=['hero'];
 card.visual.characterInputs=[{character:'hero',visibility:'hands_only'}];
 card.videoDirection={prompt:'The palm moves under a lamp.'};
 const palm=run();
 assert.deepEqual(roles(palm),[['hero','face']]);
 const palmWire=genaiSceneBody(palm.args,file=>'asset://'+path.basename(file)).input;
 assert.match(palmWire.prompt,/no face in view/);
 assert.match(palmWire.prompt,/The palm moves/);
 assert.doesNotMatch(palmWire.prompt,/appearance: hero/);
 assert.match(JSON.stringify(palmWire),/opening.png/);
 delete card.videoDirection;
 delete card.visual.characterInputs;
 card.visual.locationFrame={headed:[]};
 const insert=run();
 assert.deepEqual(roles(insert),[['hero','face']]);
 assert.match(insert.args.prompt,/no face in view/);
 const scene=f.board.STRUCTURE.scenes[0];
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=cyan:s=32x32','-frames:v','1',path.join(board,'alternate.png')]);
 scene.speakerReferences=[{character:'hero',path:'alternate.png'}];
 const selected=run();
 assert.equal(selected.args.cast[0].images[0].imagePath,path.join(board,'alternate.png'));
 assert.match(selected.args.prompt,/no face in view/);
 scene.speakerReferences[0].path='guest.png';
 assert.throws(run,/scene_reference_owner/);
 delete scene.speakerReferences;
 fs.unlinkSync(path.join(folder,'back.png'));
 assert.deepEqual(roles(run()),[['hero','face']]);
 fs.unlinkSync(path.join(folder,'panels.json'));
 assert.deepEqual(roles(run()),[['hero','face']]);
 card.visual.character=[];
 assert.deepEqual(roles(run()),[]);
});

test('a shot-video board plans one shot per call with its own speaker, length and camera work', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[168,72]);
 f.board.SCENES[1].referenceImage='guest.png';
 for (const card of f.board.SCENES) card.shot.videoDesign={before:'They face each other at the door.',action:card.visual.action,after:'They hold the look.'};
 Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
 const shotVideo=require('../../skills/storyboard/references/shot-video.js');
 const plan=(part,requestId=part)=>planVideo({episode:f.episode,sceneNo:1,part,requestId:'shot-'+requestId,maxCostUsd:0},false);
 // A shot states its camera work and its action before its call; the camera review cannot pass without the first.
 assert.throws(()=>f.save(),/camera_review_direction_missing: state the camera work of s1, s2 with shot_icons move/);
 assert.throws(()=>plan('s1'),/shot_camera_required: state the camera work of s1 /);
 for (const card of f.board.SCENES) card.shot.cameraWork={technique:'camera.static',reason:'The line lands on a still frame.'};
 // No length is asked of a shot. The first states a staged action of seven seconds; the second states none
 // and its call follows its line.
 delete f.board.SCENES[1].duration;
 const stated={before:f.board.SCENES[1].shot.videoDesign.before};
 delete f.board.SCENES[1].shot.videoDesign.before;
 f.save();
 assert.throws(()=>plan('s2'),/shot_action_required/);
 f.board.SCENES[1].shot.videoDesign.before=stated.before;
 f.save();
 assert.throws(()=>plan(undefined,'none'),/scene_shot_required/);
 assert.throws(()=>plan('B'),/scene_shot_required/);
 const action='Two passersby glance at each other in turn.';
 f.board.SCENES[0].shot.backgroundAction={mode:'motion',cue:action};
 f.save();
 const first=plan('s1'), second=plan('s2');
 assert.ok(first.sceneRequest.prompt.includes(action));
 assert.ok(!second.sceneRequest.prompt.includes(action));
 assert.deepEqual([first.part,first.shotIds,second.part,second.shotIds],['s1',['s1'],'s2',['s2']]);
 // Each call carries the one person who speaks in it, and only that shot's line.
 assert.deepEqual(first.args.cast.map(person=>[person.id,Boolean(person.voicePath)]),[['hero',true]]);
 assert.deepEqual(second.args.cast.map(person=>[person.id,Boolean(person.voicePath)]),[['guest',true]]);
 assert.match(numbered(first),/"You came\."/);
 assert.doesNotMatch(numbered(first),/I stayed/);
 // The call renders what the shot holds on H3's clip grid (17k+5 frames, 124 at least): the stated seven seconds become
 // 175 frames and a short line the shortest clip. The take is kept whole, and a take half a second or more past what
 // its shot holds is reported for the edit to cut.
 assert.deepEqual([first.args.shots[0].frames,second.args.shots[0].frames],[175,124]);
 assert.deepEqual([first,second].map(p=>p.sceneDurationSeconds),[7,1].map(seconds=>shotVideo.takeSeconds(seconds,videoCatalog().adapters.find(row=>row.tool==='astra_genai_scene').clipFrames['minimax-h3'])));
 assert.deepEqual([first,second].map(p=>p.promptGuidance.advice.filter(row=>row.code==='shot_take_handle').length),[0,1]);
 // The video_plan tool plans through the gateway and carries the same report, outside the id an approval signs.
 const managed=await planManagedVideo({episode:f.episode,sceneNo:1,part:'s2',requestId:'shot-s2',maxCostUsd:0});
 assert.deepEqual([managed.id,managed.promptGuidance.advice.some(row=>row.code==='shot_take_handle')],[second.id,true]);
 assert.notEqual(first.id,second.id);
 // A held shot's call names no camera movement to follow, and the plan's own prompt saved on the shot is sent
 // with its camera sentence stated once.
 assert.match(first.promptTemplate,/^Hold the camera fixed for this setup\./);
 assert.doesNotMatch(first.promptTemplate,/camera movement/);
 f.board.SCENES[0].videoDirection={prompt:first.promptTemplate};
 f.save();
 assert.equal(plan('s1','stored').args.prompt.split(action).length,2);
 assert.equal(plan('s1','stored').promptTemplate.match(/Hold the camera fixed for this setup\./g).length,1);
 // The call words its camera work once, at its opening: the shot paragraph repeats neither a hold nor a move.
 assert.doesNotMatch(first.promptTemplate,/The camera holds a static frame/);
 f.board.SCENES[1].shot.cameraWork={technique:'camera.handheld',cue:'The guest steps closer.',target:'the guest',amplitude:'micro'};
 f.save();
 assert.equal(plan('s2','moving').promptTemplate.match(/Camera cue: The guest steps closer\./g).length,1);
});

test('staged action binds both registered silent leads and keeps a shot-specific change to the same face', async t => {
 for (const model of ['minimax-h3','ltx-2.5-22b-distilled']) await t.test(model,async t => {
   const f=await pinnedSpeakerScene(t,'reference',['blue','orange'],{engine:'astra-genai',model,resolution:'544x960'},[72,72]);
   const scene=f.board.STRUCTURE.scenes[0];
   scene.speakers=[]; delete scene.speakerReferences; scene.videoDirection.stagedAction=true;
   for (const [i,card] of f.board.SCENES.entries()) {
     card.narration=[]; card.visual.character=['blue','orange'];
     card.referenceImage=i?'orange.png':'opening.png';
     card.visual.references=[{id:'s'+i+'-blue-face',character:'blue',role:'character',use:'video',path:'blue.png',
       purpose:i?'Show the closing expression.':'Identify the blue robot.',preserve:[i?'raised brow':'round eyes'],avoid:['the backdrop']}];
   }
   f.save();
   const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'two-leads',maxCostUsd:0},false);
   assert.deepEqual(plan.args.cast.map(({id,voicePath})=>[id,voicePath]),[['blue',undefined],['orange',undefined]]);
   const text=numbered(plan);
   assert.match(text,/Shot 1: Identify the blue robot\. Preserve: round eyes\. Do not take from this reference: the backdrop\./);
   assert.match(text,/Shot 2: Show the closing expression\. Preserve: raised brow\./);
   assert.doesNotMatch(text,/(?:<Audio|Audio) \d/);
   const dir=path.join(f.episode,'storyboard');
   delete f.board.SB_DOC.characters[1].panels.face;
   fs.writeFileSync(path.join(dir,'cast.json'),JSON.stringify({characters:[{id:'blue'},{id:'orange'}]}));
   f.save();
   const partial=planVideo({episode:f.episode,sceneNo:1,requestId:'available-poses',maxCostUsd:0},false);
   assert.deepEqual(partial.actionReferenceCoverage.unavailableFaces,['orange']);
   assert.deepEqual(partial.args.cast.map(member=>member.id),['blue']);
   assert.ok(partial.actionReferenceCoverage.shots.every(row=>row.fileInRequest));
   // Raised to a shot-video board, a shot's call opens where shot_prompt recorded its people: LTX prints the
   // positions, and H3, which prints none, opens on the shot's opening state.
   Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
   for (const card of f.board.SCENES) card.shot={...card.shot,cameraWork:{technique:'camera.static',reason:'The look holds.'},
     videoDesign:{before:'The robots face each other.',action:card.visual.action,after:'They hold the look.'}};
   const [opening]=f.board.SCENES;
   opening.visual.video={...opening.visual.video,openingPositions:[{character:'blue',images:[],position:'Blue stands at the east gate.'},{character:'orange',images:[],position:'Orange waits by the well.'}]};
   f.save();
   const own=planVideo({episode:f.episode,sceneNo:1,part:opening.id,requestId:'own-opening',maxCostUsd:0},false);
   assert.equal(/Blue stands at the east gate\./.test(own.args.prompt),model!=='minimax-h3');
 });
});

test('Seedance counts each repeated shot binding before allocating optional guide pictures', t => {
 const f=fixture(t,{engine:'seedance',model:'dreamina-seedance-2-0-fast-260128',operation:'reference',resolution:'720p'});
 const dir=path.join(f.episode,'storyboard');
 f.board.STRUCTURE={scenes:[{no:1,speakers:[],frames:{start:'opening.png'},videoDirection:{stagedAction:true,emotion:'The robot watches the stripe.',openingPositions:[]}}]};
 f.board.SCENES=Array.from({length:8},(_,i)=>({id:'s'+(i+1),scene:1,duration:1,narration:[],
   referenceImage:'opening.png',shot:{size:'wide',angle:'eye'},visual:{action:'The robot watches the stripe.'}}));
 f.board.SCENES[0].visual.guideFrames=['red','blue'].map(color=>{
   const file=color+'.png';
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+color+':s=16x16','-frames:v','1',path.join(dir,file)]);
   return {triggers:['reaction'],picture:'The stripe turns '+color+'.',path:file};
 });
 f.save();
 const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'repeated-bindings',maxCostUsd:2},false);
 const files=plan.args.referenceImagePaths.map(file=>path.basename(file));
 assert.equal(files.length,9);
 assert.equal(files.filter(file=>file==='opening.png').length,8);
 assert.ok(files.includes('red.png'));
 assert.deepEqual(plan.guideFrameInputs.map(row=>row.status),['in_request','board_only']);
 const folder=path.join(f.root,'data/c/assets/characters/hero');
 fs.mkdirSync(folder,{recursive:true});
 const panels={};
 for (const view of ['face','front','back']) {
   const file=view+'.png';
   fs.copyFileSync(path.join(dir,'blue.png'),path.join(folder,file));
   panels[view]={file};
 }
 fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
 registeredFace(t,folder,'asset-hero');
 f.board.SB_DOC={characters:[{id:'hero',panels:{face:path.relative(dir,path.join(folder,'face.png'))}}]};
 delete f.board.SCENES[0].visual.guideFrames;
 f.board.STRUCTURE.scenes[0].videoDirection.openingPositions=[{character:'hero',images:[1],position:'At the stripe.'}];
 for (const [i,card] of f.board.SCENES.entries()) {
   card.visual.character=['hero'];
   if (i) {
     card.referenceImage='cut-'+i+'.png';
     fs.copyFileSync(path.join(dir,'opening.png'),path.join(dir,card.referenceImage));
   }
 }
 f.save();
 const full=planVideo({episode:f.episode,sceneNo:1,requestId:'eight-openings',maxCostUsd:2},false);
 assert.deepEqual(full.args.referenceImagePaths.map(file=>path.basename(file)).sort(),
   ['face.png',...f.board.SCENES.map(card=>card.referenceImage)].sort());
});

test('staged action carries the shot pictures and their authored jobs across scene models', async t => {
 for (const selected of [
   {engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},
   {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'},
   {engine:'higgsfield',model:'seedance_2_5',resolution:'720p'},
   {engine:'higgsfield',model:'magi_2',resolution:'1080p'},
   {engine:'seedance',model:'dreamina-seedance-2-0-fast-260128',resolution:'720p'},
   {engine:'seedance',model:'dreamina-seedance-2-0-fast-260128',resolution:'720p',operation:'image'},
 ]) await t.test(selected.model + ' ' + (selected.operation ?? 'reference'), async t => {
   const f=fixture(t,{operation:'reference',...selected}), dir=path.join(f.episode,'storyboard');
   for (const [file,color] of [['middle','red'],['recovery','blue'],['set','white']])
     execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+color+':s=16x16','-frames:v','1',path.join(dir,file+'.png')]);
   const direction={stagedAction:true,openingPositions:[],emotion:'The two robots recover their balance.',
     referenceContinuity:{opening:'The robots face the stripe.',bridge:'A pulse crosses the stripe.',closing:'The orange robot looks back.',
       groups:[{throughCard:2,action:'A flash spreads.'},{throughCard:3,action:'The robots recover.'}]}};
   f.board.STRUCTURE={scenes:[{no:1,speakers:[],frames:{start:'opening.png'},videoDirection:direction}]};
   f.board.SCENES=['opening','middle','recovery'].map((name,i)=>({id:'s'+(i+1),scene:1,duration:2,narration:[],
     referenceImage:name+'.png',shot:{size:'wide',angle:'eye'},visual:{action:['Both robots face the stripe.','A pulse flashes.','The orange robot looks back.'][i]}}));
   const first=f.board.SCENES[0];
   if (selected.model==='magi_2') {
     delete f.board.STRUCTURE.scenes[0].frames;
     delete f.board.STRUCTURE.scenes[0].speakers;
     first.visual.frames={mode:'reference',start:'opening.png'};
   }
   first.visual.references=[{id:'set',role:'background',scope:'scene',use:'video',path:'set.png',purpose:'Anchor the arch.',preserve:['the floor stripe'],avoid:['the poster']}];
   if (selected.operation==='image') first.visual.references[0].use='image';
   const input={episode:f.episode,sceneNo:1,requestId:'poses',maxCostUsd:2};
   f.save();
   const plan=planVideo(input,false);
   const prompt=plan.tool==='astra_genai_scene'?numbered(plan):plan.args.prompt;
   if (selected.operation==='image') assert.doesNotMatch(prompt,/the poster/);
   else assert.match(prompt,/Anchor the arch\. Preserve: the floor stripe\. Do not take from this reference: the poster\./);
   assert.match(prompt,/The orange robot looks back/);
   assert.deepEqual(plan.actionReferenceCoverage.shots.map(row=>row.fileInRequest),[true,selected.operation!=='image',selected.operation!=='image']);
   assert.equal(plan.actionReferenceCoverage.distinctInputPictures,selected.operation==='image'?1:4);
   if (selected.model!=='minimax-h3') {
     for (const card of f.board.SCENES) card.visual.guideFrames=[{picture:card.visual.action,triggers:['opening'],path:card.referenceImage}];
     f.save();
     const guided=planVideo(input,false);
     assert.deepEqual(guided.guideFrameInputs.map(row=>row.status==='in_request'),plan.actionReferenceCoverage.shots.map(row=>row.fileInRequest));
     if (selected.engine==='higgsfield' || selected.engine==='seedance') {
       const file='glove-turns.png';
       execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=yellow:s=16x16','-frames:v','1',path.join(dir,file)]);
       first.visual.guideFrames.push({triggers:['reaction'],picture:'The glove turns.',path:file});
       fs.copyFileSync(path.join(dir,file),path.join(dir,'reused-pose.png'));
       first.visual.guideFrames.push({triggers:['continuity'],picture:'The same glove rests.',path:'reused-pose.png'});
       f.save();
       const pose=planVideo(input,false), added=pose.guideFrameInputs.find(row=>row.path===file);
       assert.equal(added.status,selected.operation==='image' ? 'board_only' : 'in_request');
       assert.equal(pose.guideFrameInputs.find(row=>row.path==='reused-pose.png').status,'board_only');
       if (selected.operation!=='image') {
         assert.match(pose.args.prompt,/Composition 2 in shot 1 \(reaction\)/);
         const projected=pose.sceneRequest.images.find(image=>image.path.endsWith(file));
         assert.equal(projected.reference.scope,'shot_guide');
         assert.equal(projected.role,'composition');
       }
     }
   }
   if (selected.model==='minimax-h3') {
     const finalCard=f.board.SCENES.at(-1);
     finalCard.visual.references=[{id:'outcome',role:'composition',use:'video',path:'set.png',purpose:'Keep the final pose.'}];
     direction.referenceContinuity.closingReference='outcome';
     f.save();
     const outcome=planVideo(input,false);
     const label=outcome.viewingIntent.closingReference.label;
     assert.equal(label,sceneLabels(outcome.args)['outcome.image']);
     assert.ok(numbered(outcome).split('[Shot 3]')[1].includes('match the resulting pose and positions in '+label));
     assert.ok(!numbered(outcome).split('[Shot 3]')[0].includes('Keep the final pose.'));
     assert.ok(numbered(outcome).split('[Shot 3]')[1].includes('Keep the final pose.'));
     assert.equal(outcome.viewingIntent.closingGuide,'untimed_closing_reference');
     assert.ok(!outcome.directionWarnings.some(w=>w.startsWith('scene_composition_differs: s3')));
     finalCard.shot.videoDesign={motion:{kind:'subject_action',subject:'The orange robot',visibleChange:'The visor rises.',
       beats:[{state:'The glove leaves the rail.'},{state:'The visor faces the arch.'}]}};
     f.save();
     const revised=planVideo(input,false);
     assert.match(numbered(revised),/Moving subject: The orange robot\.[\s\S]*The glove leaves the rail\.[\s\S]*The visor faces the arch\./);
     assert.equal(revised.sceneRequest.shots.at(-1).closingState,'The visor faces the arch.');
     delete finalCard.shot.videoDesign;
     const priorAction=finalCard.visual.action;
     finalCard.visual.action='Frame the wide landing, then cut to a close-up of the gloved hand.';
     f.save();
     assert.ok(planVideo(input,false).promptGuidance.advice.some(row=>row.code==='action_cut_within_shot' && row.detail.includes('s3')));
     finalCard.visual.action='Cut to a close-up of the gloved hand as the cloth settles.';
     f.save();
     assert.ok(!planVideo(input,false).promptGuidance.advice.some(row=>row.code==='action_cut_within_shot'));
     finalCard.visual.action=priorAction;
     direction.referenceContinuity.closingReference='missing';
     f.save();
     assert.throws(()=>planVideo(input,false),/scene_closing_reference/);
     direction.referenceContinuity.closingReference='outcome';
     const savedOpening=finalCard.referenceImage;
     delete finalCard.referenceImage;
     f.save();
     assert.throws(()=>planVideo(input,false),/action_composition_required.*s3/);
     finalCard.referenceImage=savedOpening;
     delete direction.referenceContinuity.closingReference;
     delete finalCard.visual.references;
     f.save();
     assert.match(prompt,/\[Shot 2\][\s\S]*?Use <Picture \d+> as the composition guide for this shot/);
     const source=path.join(dir,'previs.mp4'); writeTinyMp4(dir,'previs.mp4');
     direction.sourceVideoPath='previs.mp4'; f.save();
     const edit=planVideo(input,false);
     assert.equal(edit.inputs[source],digest(fs.readFileSync(source)));
     assert.equal(genaiSceneBody(edit.args,file=>file).input.source_video.url,source);
     assert.ok(edit.promptGuidance.advice.some(row=>row.code==='edit_reference_order_local'));
     delete direction.sourceVideoPath;
     first.visual.references.push({id:'flash',role:'prop',use:'video',path:'middle.png',purpose:'Keep the blue flash.'});
     f.save();
     const reused=planVideo(input,false);
     assert.equal(reused.args.references.filter(ref=>path.basename(ref.imagePath)==='middle.png').length,1);
     assert.match(reused.args.prompt,/\{flash\.image\} provides the object reference for flash\. Keep the blue flash\./);
     assert.match(reused.args.prompt,/\[Shot 2\][\s\S]*?Use \{flash\.image\} as the composition guide/);
     first.visual.references.pop();
     for (let i=0; i<6; i++) {
       const prop='light-'+i+'.png';
       execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=0x00aa0'+i+':s=16x16','-frames:v','1',path.join(dir,prop)]);
       first.visual.references.push({id:'light-'+i,role:'prop',use:'video',path:prop,purpose:'Keep this lamp design.'});
     }
     f.save();
     const full=planVideo(input,false);
     assert.equal(full.args.references.length,9);
     assert.deepEqual(full.actionReferenceCoverage.shots.map(row=>row.fileInRequest),[true,false,true]);
     assert.ok(full.directionWarnings.some(row=>row.includes('s2 All available picture slots')));
   }
   delete f.board.SCENES[1].referenceImage; f.save();
   assert.throws(()=>planVideo(input,false),/action_composition_required.*s2/);
 });
});

test('a regrouped shot retains the most used source budget and charges each shared take once', () => {
 const take = (part,sourceShotIds,sceneNo=1) => ({part,sourceShotIds,sceneNo});
 const prior = [take('s0001'),take('s0001'),take('s0002'),take('s0001',undefined,2)];
 const merged = take('s0004',['s0001','s0002']);
 assert.equal(previousAttempts(merged,prior),2);
 prior.push(merged);
 assert.equal(previousAttempts(merged,prior),3);
 assert.equal(previousAttempts(take('s0002'),prior),2);
 assert.equal(previousAttempts(take('s0003'),prior),0);
 assert.equal(previousAttempts(take('A'),[take(undefined)]),1);
 const original={...take('s0001'),sourceBeatKeys:['opening','exit']};
 assert.equal(previousAttempts({...original,sceneNo:2},[original]),1);
 assert.equal(previousAttempts({...original,part:'s0002'},[original]),1);
 assert.equal(previousAttempts({...original,part:'s0002',sceneNo:2},[original]),0);
});

async function departureStory(t) {
 const {momentImageBasis} = await import('../dist/shot-image-basis.js');
 const {shotComposition,compositionPreview} = await import('../dist/shot-composition.js');
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],
   {engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},undefined,1,{engine:'none'});
 const dir=path.join(f.episode,'storyboard');
 const [scene]=f.board.STRUCTURE.scenes;
 Object.assign(f.board.STRUCTURE,{version:'structure-v1',sequences:[{id:'travel',title:'Departure',scenes:[1]}]});
 const words=['Leave at 10:30. Are you ready?', 'Yes.', 'Yes.'];
 const cast=['hero','guest'];
 f.board.STORY={shotVideoVersion:2,shotBoundaryVersion:1,language:'en',title:'Departure'};
 const poses=['Two friends stand near a door.','The guest reaches for the key.','The host opens the door.','The empty hall.'];
 scene.pictureBeats=poses.map((opening,i)=>({key:'b'+i,opening,summary:opening,setupId:'hall',
   ...(i<3?{sourceSpeech:{sentenceId:'line-'+i,source:words[i],text:words[i],start:0,end:words[i].length}}:{})}));
 const card={id:'s0001',type:'points',scene:1,duration:8,edit:{in:0,out:8},
   narration:words.map((tts,i)=>({id:'line-'+i,tts,speaker:cast[i%2],delivery:'on_screen'})),
   boundaryBefore:{kind:'scene_start',reason:'Watch the departure.'},
   shot:{size:'ms',angle:'eye',depth:{mode:'shallow',focus:'both friends at the door'},cameraWork:{technique:'camera.static',reason:'Keep both friends visible.'},
     videoDesign:{action:'The friends leave the room.'}},
   referenceImage:'opening.png',visual:{character:cast,video:{openingPositions:scene.videoDirection.openingPositions}},
   moments:poses.slice(0,3).map((visible,i)=>({id:'m'+i,caption:visible,visible,beatKey:'b'+i,pictureNeed:i?'required':'opening'}))};
 const hall={id:'s0002',type:'points',scene:1,duration:3,narration:[],referenceImage:'hall.png',visual:{},
   boundaryBefore:{kind:'editorial_cut',reason:'Return to the empty room after the two friends leave.'},
   shot:{size:'ms',angle:'eye',depth:{mode:'shallow',focus:'the door'},cameraWork:{technique:'camera.static',reason:'Stay on the empty hall until the door shuts.'},videoDesign:{action:'The door swings shut.',after:'The door rests against its frame.'}},
   moments:[{id:'empty',beatKey:'b3',pictureNeed:'opening',visible:poses[3]}]};
 delete scene.frames;
 delete scene.videoDirection.referenceContinuity;
 scene.videoDirection.openingPositions=[];
 Object.assign(scene,{place:'Hall',time:'Morning',event:'A guest takes the key.',summary:'Two friends leave the room.'});
 f.board.SCENES=[card,hall];
 for(const shot of f.board.SCENES) {
   const rows=shot.visual.guideFrames=shotComposition().guides(shot);
   for(const [i,row] of rows.entries()) {
     row.path=i?'pose-'+i+'.png':shot.referenceImage;
     const file=path.join(dir,row.path);
     if(!fs.existsSync(file)) execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+['orange','yellow','green'][i]+':s=16x16','-frames:v','1',file]);
     row.sha256=digest(fs.readFileSync(file));
     row.basis=momentImageBasis(shot,shot.moments[i].id);
   }
 }
 f.save();
 const saved=await ROUTES.storyboard_apply({path:dir,expectedSha256:readBoard(dir).sha256,draft:false,dryRun:false});
 assert.equal(saved.isError,false,saved.content[0].text);
 const roundtrip=readBoard(dir);
 assert.deepEqual(roundtrip.win.SCENES.map(c=>c.narration),[card.narration,hall.narration]);
 Object.assign(f.board,roundtrip.win);
 const [first,second]=f.board.SCENES;
 const preview=compositionPreview(f.board,roundtrip.sha256,1);
 assert.equal(preview.status,'ready',JSON.stringify(preview.findings));
 assert.deepEqual(preview.groups.map(g=>g.requiredImages),[3,1]);
 const make=(n,shot=first)=>planManagedVideo({episode:f.episode,sceneNo:1,part:shot.id,requestId:'friends-'+n,maxCostUsd:0});
 return {f,card:first,hall:second,words,cast,dir,make};
}

test('H3 edits use stereo copies of the pinned voices without overwriting the mono draft cache',async t=>{
 const {f,make,card,dir}=await departureStory(t);
 const hero=f.board.SB_DOC.characters[0].voiceReference;
 const original=path.join(dir,hero.path);
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=frequency=400:sample_rate=32000:duration=1',original]);
 hero.sha256=digest(fs.readFileSync(original));
 f.save();
 const draft=await make('draft-voice');
 assert.equal(draft.args.cast[0].voicePath,original);
 const prior=draft.args.cast.map(c=>digest(fs.readFileSync(c.voicePath)));
 writeTinyMp4(dir,'move.mp4');
 card.videoDirection={...card.videoDirection,sourceVideoPath:'move.mp4'};
 f.save();
 const edit=planVideo({episode:f.episode,sceneNo:1,part:card.id,requestId:'edit-voice',maxCostUsd:0},false);
 assert.match(edit.args.prompt,/Follow the movement and timing of <Video 1>/);
 const samples=(file,channel)=>execFileSync('ffmpeg',['-v','error','-i',file,'-af','pan=mono|c0=c'+channel,'-f','s16le','-']);
 for(const [i,actor] of edit.args.cast.entries()){
   const {voicePath}=actor;
   const mono=draft.args.cast[i].voicePath;
   assert.notEqual(voicePath,mono);
   assert.equal(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=sample_rate,channels','-of','csv=p=0',voicePath],{encoding:'utf8'}).trim(),'32000,2');
   assert.equal(digest(fs.readFileSync(mono)),prior[i]);
   assert.equal(edit.inputs[voicePath],digest(fs.readFileSync(voicePath)));
   assert.deepEqual(samples(voicePath,0),samples(voicePath,1));
   if(i===0) assert.deepEqual(samples(voicePath,0),samples(mono,0));
 }
});

test('H3 sends the measured screen layout with its own image even when the camera crosses the set',async t=>{
 const {f,make,card,dir}=await departureStory(t);
 const {layoutKey}=await import('../../skills/storyboard/references/screen-layout.js');
 const {guideImageBasis}=await import('../dist/shot-image-basis.js');
 const {shotAssignment}=await import('../dist/shot-composition.js');
 const point=(x,depth)=>({inFrame:true,xy:[x,.7],depth,blockedBy:null});
 const sample=(frame,guides,hero,guest)=>({frame,guides,subjects:{hero,guest}});
 card.shot.cameraWork={technique:'camera.arc',cue:'The guest turns.',target:'The guest',
   path:'Arc around the guest as the key changes hands.',end:'The guest stands left of the host.'};
 delete card.videoDirection;
 const rows=card.visual.guideFrames;
 rows[0].cameraAnchor='start';
 rows[2].cameraAnchor='end';
 const file=path.join(dir,'axis.png');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=pink:s=16x16','-frames:v','1',file]);
 rows.splice(1,0,{id:'axis',triggers:['angle'],cameraAnchor:'via',required:true,picture:'The door between the friends.',path:'axis.png',sha256:digest(fs.readFileSync(file))});
 f.board.SB_DOC.locations=[{id:'hall',research:research(dir)}];
 card.shot.location={id:'hall',staging:{camera:[{at:0,fromShot:true},{at:.2,guideFrame:2},{at:1}]},blocking:{actors:[{id:'guest'},{id:'hero'}]}};
 const preview=card.visual.stagingPreview={frames:192,renderKey:'camera-run',contact:{samples:[
   sample(1,[],point(.2,2),point(.8,3)),sample(40,[2],point(.1,2),point(.9,3)),sample(96,[3],point(.5,3),point(.6,2)),sample(192,[3],point(.8,3),point(.2,2))]}};
 const layout=path.join(dir,'layout.png');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=navy:s=16x16','-frames:v','1',layout]);
 const guide={path:'layout.png',sha256:digest(fs.readFileSync(layout))};
 Object.assign(preview,{start:guide,middle:guide,end:guide,waypoints:{2:guide,3:guide},fingerprint:'axis'});
 preview.layoutKey=layoutKey(card,preview);
 for(const row of rows)row.basis=guideImageBasis(card,row,f.board);
 const before=shotAssignment(f.board,1,card.id);
 f.save();
 await assert.rejects(async()=>make('no-pins'),/staged_picture_required/);
 card.visual.stagedPictures=Object.fromEntries(rows.map((row,i)=>{
   const key=stagedPictureKey(card,'start',i+1);
   return [key,{shotId:card.id,guide:guide.sha256,fingerprint:preview.fingerprint,
     image:row.sha256,basis:stagedPictureBasis(card,f.board,key)}];
 }));
 f.save();
 const plan=await make('axis');
 for(const prompt of [plan.sceneRequest.prompt,plan.promptTemplate]){
   assert.equal(prompt.split('hero (far left, nearest)').length-1,1);
   assert.match(prompt,/via [^,]+ \(Screen positions from left to right: hero \(far left, nearest\), guest \(far right, farthest\)/);
   assert.match(prompt,/near a door\. Screen positions from left to right: hero \(left, nearest\), guest \(right, farthest\)/);
   assert.match(prompt,/reaches for the key\. Screen positions from left to right: hero \(centre, farthest\)/);
   assert.match(prompt,/opens the door\. Screen positions from left to right: guest \(left, nearest\), hero \(right, farthest\)/);
 }
 preview.contact.samples[3].subjects.guest.xy=[.9,.5];
 assert.notEqual(shotAssignment(f.board,1,card.id),before);
});

test('clearing every staging field leaves the shot tied to its on-disk Blender measurement',async t=>{
 const {dir,card,make}=await departureStory(t);
 const folder=path.join(dir,'locations',card.id+'-stage-1234abcd');
 fs.mkdirSync(folder,{recursive:true});
 fs.writeFileSync(path.join(folder,'staging.json'),'{}');
 await assert.rejects(async()=>make('cleared'),/blender_previz_required/);
});

test('a continuous shot keeps literal braces in native dialogue through gateway resolution',async t=>{
 const {f,make,card}=await departureStory(t);
 for(const [i,tts] of ['The word is {guest.face}.','Enter {{name}} exactly as written.','Leave a single } here.'].entries()){
   card.narration[0].tts=tts;
   Object.assign(f.board.STRUCTURE.scenes[0].pictureBeats[0].sourceSpeech,{source:tts,text:tts,end:tts.length});
   delete card.videoDirection;
   f.save();
   const plan=await make('braces-'+i);
   assert.ok(plan.sceneRequest.prompt.includes('"'+tts+'"'),tts);
   assert.ok(plan.promptTemplate.includes('"'+tts+'"'));
   card.videoDirection={prompt:plan.promptTemplate};
   f.save();
   assert.equal((await make('braces-stored-'+i)).sceneRequest.prompt,plan.sceneRequest.prompt);
 }
});

test('a continuous shot reports an untranslated acting cue before approval',async t=>{
 const {f,make,card}=await departureStory(t);
 for(const acting of [{direction:'조용히 속삭인다.'},{vocal:'quiet',direction:'낮게'},{vocal:'속삭인다.',direction:'Softly.'}]){
   card.narration[0].acting=acting;
   f.save();
   await assert.rejects(make('translate'),/video_prompt_language/);
 }
 card.narration[0].acting={direction:'Whisper softly.'};
 f.save();
 assert.match((await make('translated')).sceneRequest.prompt,/Whisper softly/i);
});

test('a spoken turn never substitutes for the visible action or the final state',async t=>{
 const {f,card,make}=await departureStory(t);
 const episode=f.episode;
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 const action=card.shot.videoDesign.action;
 const after=card.shot.videoDesign.after='The suitcase stays behind.';
 const lines=[action,after,'He said "go."'];
 for(const [i,tts] of lines.entries()){
   card.narration[i].tts=tts;
   Object.assign(f.board.STRUCTURE.scenes[0].pictureBeats[i].sourceSpeech,{source:tts,text:tts,end:tts.length});
 }
 f.save();
 const base=await make('shared');
 const read=async()=>JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
 const {sha256,boardRevision}=await read();
 const shortened=base.promptTemplate.split('\n').map(row=>row.includes('in the voice of')?row:
   row.replace(action,'').replace(after,'')).join('\n');
 assert.notEqual(shortened,base.promptTemplate);
 const saved=await ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,
   videoPrompts:[{sceneNo:1,part:card.id,prompt:shortened}]});
 assert.ok(!saved.isError,saved.content[0].text);
 const plan=await make('restored');
 const verify=body=>{
   for(const cue of [action,after]){
     assert.ok(body.includes('"'+cue+'"'),cue+' in speech');
     assert.ok(body.replace('"'+cue+'"','').includes(cue),cue+' in direction');
   }
 };
 let calls=0;
 await f.execute(plan,async(_,args)=>{
   calls++;
   verify(args.prompt);
   return {isError:true,terminal:true,content:[]};
 });
 assert.equal(calls,1);
 verify(plan.promptTemplate);
 verify(plan.sceneRequest.prompt);
});

test('an exact native H3 turn can lead into its own action while the full guide stays ordered',async t=>{
 const {shotAssignment,staleShotPrompt}=await import('../dist/shot-composition.js');
 const {f,card,make}=await departureStory(t);
 const beat=f.board.STRUCTURE.scenes[0].pictureBeats[2];
 beat.scenarioEvents=['door-response'];
 const last=card.narration[2];
 last.scenarioLine='door-response';
 last.acting={visual:'He nods sharply.',leadInSeconds:.25};
 f.save();
 const initial=await make('ordinary-dialogue');
 const text=initial.promptTemplate;
 const turn=text.slice(text.indexOf('Pause before speaking. He nods sharply.'),text.lastIndexOf('"Yes."')+6);
 assert.ok(turn.includes('in the voice of {hero.voice}'),text);
 const marker='Then {s0001-guide-3.image}';
 assert.ok(text.includes(marker),text);
 const place=where=>text.replace(turn+'\n','').replace(' '+where,'\n'+turn+'\n'+where);
 card.videoDirection={prompt:place('Then {s0001-guide-2.image}')};
 f.save();
 await assert.rejects(make('wrong-moment'),/moment_prompt_stale/);
 card.videoDirection={prompt:place(marker).replace('The guest reaches for the key.','')};
 f.save();
 await assert.rejects(make('lost-movement'),/moment_prompt_stale/);
 card.videoDirection={prompt:place(marker).replace('He nods sharply.','He waves.')};
 f.save();
 await assert.rejects(make('changed-performance'),/moment_prompt_stale|scene_dialogue_direction/);
 card.videoDirection={prompt:text.replace(' '+marker,'\n'+turn+'\n'+marker)};
 f.save();
 await assert.rejects(make('repeated-turn'),/scene_dialogue_speaker: keep each voice reference/);
 card.videoDirection={prompt:place(marker)};
 beat.scenarioEvents=[];
 f.board.STRUCTURE.scenes[0].pictureBeats[0].scenarioEvents=['door-response'];
 f.save();
 await assert.rejects(make('opening-turn'),/moment_prompt_stale/);
 f.board.STRUCTURE.scenes[0].pictureBeats[0].scenarioEvents=[];
 beat.scenarioEvents=['door-response'];
 f.save();
 const accepted=await make('right-moment');
 card.videoPromptBasis=shotAssignment(f.board,1,card.id);
 assert.equal(staleShotPrompt(f.board,1,card.id),false);
 last.scenarioLine='other-response';
 assert.equal(staleShotPrompt(f.board,1,card.id),true);
 delete last.scenarioLine;
 assert.equal(staleShotPrompt(f.board,1,card.id),true);
 for(const prompt of [accepted.promptTemplate,accepted.args.prompt]){
   assert.ok(prompt.includes(turn+'\n'+marker));
   assert.equal(prompt.split('He nods sharply.').length,2);
   assert.equal(prompt.split('Keep one uninterrupted shot.').length,2);
   assert.equal(prompt.split('in the voice of ').length,4);
 }
});

test('v2 native gesture and pause cues follow the actual turn of a returning speaker', async t=>{
 const {f,card,make}=await departureStory(t);
 const visual='He turns over the key.';
 const acting={visual,leadInSeconds:1,tailOutSeconds:1};
 const [first,,last]=card.narration;
 first.acting=acting;
 f.save();
 const opening=await make('turn-one');
 delete first.acting;
 last.acting=acting;
 f.save();
 const ending=await make('turn-three');
 const inspect=(body,expected)=>{
   const at=[...body.matchAll(/in the voice of /g)].map(m=>m.index);
   assert.equal(at.length,3);
   for(const cue of [visual,'Pause before speaking.','Let the reaction play after the line.']){
     assert.equal(body.split(cue).length,2,cue);
     assert.equal(at.filter(position=>position<body.indexOf(cue)).length,expected,cue);
   }
 };
 for(const [n,plan] of [[0,opening],[2,ending]]){
   inspect(plan.promptTemplate,n);
   inspect(plan.sceneRequest.prompt,n);
 }
 card.videoDirection={prompt:opening.promptTemplate};
 f.save();
 await assert.rejects(make('wrong-cue'),/scene_dialogue_direction|shot_prompt_stale/);
 card.videoDirection={prompt:ending.promptTemplate};
 f.save();
 const stored=await make('right-cue');
 let sent=0;
 await f.execute(stored,async(_,args)=>{
   inspect(args.prompt,2);
   sent++;
   return {isError:true,terminal:true,content:[]};
 });
 assert.equal(sent,1);
});

test('a voice-only narrator reuses the opening slot for a full set of nine ordered pictures',async t=>{
 const {f,card,dir,make}=await departureStory(t);
 const {shotComposition}=await import('../dist/shot-composition.js');
 const owner=f.board.STRUCTURE.scenes[0];
 owner.speakerReferences=[];
 for(const actor of f.board.SB_DOC.characters) actor.voiceOnly=true;
 for(const line of card.narration) Object.assign(line,{speaker:'hero',delivery:'voiceover',voiceoverKind:'narration'});
 card.visual.character=[];
 card.visual.video.openingPositions=[];
 for(let i=3;i<9;i++){
   const visible='The door reveals panel '+i+'.';
   owner.pictureBeats.splice(i,0,{key:'p'+i,summary:visible,opening:visible,setupId:'hall'});
   card.moments.push({id:'m'+i,beatKey:'p'+i,visible,pictureNeed:'required'});
 }
 const rows=card.visual.guideFrames=shotComposition().guides(card);
 for(const [i,row] of rows.entries()){
   row.path=i?'panel-'+i+'.png':card.referenceImage;
   const file=path.join(dir,row.path);
   if(i) execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+['','red','blue','green','white','purple','gray','yellow','orange'][i]+':s=16x16','-frames:v','1',file]);
   row.sha256=digest(fs.readFileSync(file));
   row.basis=guideImageBasis(card,row);
 }
 f.save();
 const plan=await make('narrator-nine');
 assert.equal(plan.args.references.length,8);
 assert.deepEqual(plan.args.references.map(r=>path.basename(r.imagePath)),rows.slice(1).map(r=>r.path));
 assert.equal(plan.requiredPictures[0].promptKey,'hero.opening');
 assert.deepEqual(plan.requiredPictures.map(p=>p.promptKey),['hero.opening',...plan.args.references.map(r=>r.id+'.image')]);
 assert.equal(plan.args.cast[0].images[0].role,'opening');
 assert.match(plan.args.prompt,/\{hero\.opening\}/);
});

test('a speaking turn carries its own acting and allows a listener to stay silent',async t=>{
 const {f,card,make}=await departureStory(t);
 const listener='The listener does not answer while the speaker finishes the line.';
 card.narration[0].acting={emotion:'After a long wait.',intent:'Win back trust.',context:'The last train is due.',visual:listener};
 f.save();
 const draft=await make('listener');
 assert.match(draft.args.prompt,/After a long wait/);
 assert.ok(draft.args.prompt.includes(listener));
 for(const [i,action] of ['The listener does not answer.','She reaches out without saying a word.',
   'She nods without speaking as the last line ends.','He does not respond until the final word.',
   'No extra dialogue. No speech from the crowd.','No dialogue after the response.'].entries()){
   card.videoDirection={prompt:draft.promptTemplate+' '+action};
   f.save();
   assert.ok((await make('listener-'+i)).args.prompt.includes(action));
 }
 for(const [i,action] of ['Do not speak.','Do not say a word.','She does not speak the final line.','The guest speaks: Goodbye.'].entries()){
   card.videoDirection={prompt:draft.promptTemplate+' '+action};
   f.save();
   await assert.rejects(make('cancel-turn-'+i),/scene_dialogue_direction/);
 }
});

test('a silent performance accepts silent acting and still rejects introduced speech',async t=>{
 const {card,plan}=await ballShot(t);
 const draft=plan().args.prompt;
 for(const acting of ['She reaches out without saying a word.','He does not respond.','No dialogue.']){
   card.videoDirection={prompt:draft+' '+acting};
   assert.ok(plan().args.prompt.includes(acting));
 }
 card.videoDirection={prompt:draft+' She says: Goodbye.'};
 assert.throws(plan,/scene_dialogue_direction/);
});

test('continuous drafts reject an unstaged edit or a contradictory speech instruction before saving and sending',async t=>{
 const {f,card,dir,make}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 f.save();
 const original=await make('draft-check');
 const episode=f.episode;
 const approved=()=>approveVideo({episode,planIds:[original.id],request:'Approve this performance only.'});
 approved();
 let submitted=0;
 const dispatch=async()=>{submitted++;return {isError:true,terminal:true,content:[]};};
 const {sha256,boardRevision}=JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
 const save=prompt=>ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,
   videoPrompts:[{sceneNo:1,part:card.id,prompt}]});
 const action=card.shot.videoDesign.action;
 for(const [text,problem] of [
   ['Time jump to the following morning.',/shot_setup_change/],
   ['Jump forward ten minutes.',/shot_setup_change/],
   ['The final line is omitted.',/scene_dialogue_direction/],
   ['Overhead angle. Then a side angle of the guest.',/shot_setup_change/],
   ['Aerial view of the station. Interior wide shot of the hallway.',/shot_setup_change/],
   ['Match the action across a splice to the train.',/shot_setup_change/],
   ['Do not speak the final line.',/scene_dialogue_direction/],
   ['Do not speak during this shot.',/scene_dialogue_direction/],
   ['No dialogue.',/scene_dialogue_direction/],
   ['No speech throughout the take.',/scene_dialogue_direction/],
   ['Keep the entire shot silent.',/scene_dialogue_direction/],
   ['The listener does not answer while she speaks. Omit the second turn.',/scene_dialogue_direction/],
   ['Repeat the last reply three times.',/scene_dialogue_direction/],
   ['The guest replies: Goodbye.',/scene_dialogue_direction/],
   ['Skip the first turn.',/scene_dialogue_direction/],
   ['Swap the voices of the two speakers.',/scene_dialogue_direction/],
 ]){
   const prompt=original.promptTemplate.replace(action,action+' '+text);
   assert.notEqual(prompt,original.promptTemplate);
   await assert.rejects(save(prompt),problem,text);
   assert.equal(readBoard(dir).sha256,sha256);
   card.videoDirection={prompt};
   f.save();
   await assert.rejects(make('changed-draft'),problem,text);
   assert.throws(approved,/shot_setup_change|scene_dialogue_direction|video_plan_stale|shot_prompt_stale/);
   await assert.rejects(f.execute(original,dispatch),/shot_setup_change|scene_dialogue_direction|video_plan_stale|shot_prompt_stale/);
   delete card.videoDirection;
   f.save();
 }
 assert.equal(submitted,0);
 const natural=original.promptTemplate.replace(action,action+' She looks back after the last line. Do not repeat the dialogue. Do not omit the final line. The wall clock jumps forward ten minutes.');
 const result=await save(natural);
 assert.ok(!result.isError,result.content[0].text);
 assert.match((await make('approved-direction')).sceneRequest.prompt,/She looks back after the last line/);
});

test('an edit in a single shot cannot reach dispatch through an action or a saved draft',async t=>{
 const {f,card,dir,make}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 f.save();
 const original=await make('initial');
 const episode=f.episode;
 const approved=()=>approveVideo({episode,planIds:[original.id],request:'Approve only this take.'});
 approved();
 let calls=0;
 const dispatch=async()=>{calls++;return {isError:true,terminal:true,content:[]};};
 const action=card.shot.videoDesign.action;
 const before=readBoard(dir).sha256;
 for(const words of ['She exits. Straight cut. Outside the guest waves.', 'They leave. Switch to a high-angle shot of the street.',
      'Cut once to a close-up of the key.',
      'Cut mid-sentence to the guest.',
      'Insert a close-up of the key between the two replies.',
      'The guest takes the key. An insert shows the key turning in the lock. Resume on the friends as they leave.',
      'The friends leave. Fade out. The street fades in.',
      'The friends leave. Wipe left. Another street comes into view.',
      'A shot of the guest follows a shot of the host.',
      'A shot of the host followed by a shot of the guest.',
      'The host accepts the key. Crossfade. An exterior view shows the friends walking down the street.',
      'Smash to black.',
      'Dip through white.',
      'The picture dissolves. Another room appears.',
      'Alternate between a locked close-up of the key and a locked wide shot of the street.',
      'The two views alternate on every line.',
      'A locked close-up of the key followed by a fixed wide shot of the hall.',
      'We see a close-up of the key, then a wide shot of the street.',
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
      'From a second camera across the street, show the guest through the window.',
      'Splice in a very brief wide shot.']){
   const result=await ROUTES.shot_prompt({path:dir,id:card.id,action:words});
   assert.ok(result.isError,result.content[0].text);
   assert.match(result.content[0].text,/shot_setup_change/);
   assert.equal(readBoard(dir).sha256,before);
   for(const field of ['action','prompt']){
     if(field==='action')card.shot.videoDesign.action=words;
     else card.videoDirection={prompt:original.promptTemplate+'\n'+words};
     f.save();
     await assert.rejects(make('changed-'+field),/shot_setup_change/);
     assert.throws(approved,/shot_setup_change|video_plan_stale|shot_prompt_stale/);
     await assert.rejects(f.execute(original,dispatch),/shot_setup_change|video_plan_stale|shot_prompt_stale/);
     delete card.videoDirection;
     card.shot.videoDesign.action=action;
     f.save();
   }
 }
 assert.equal(calls,0);
});

test('v2 rehearsed speech controls preview, planning, stale approval and the 14 second boundary',async t=>{
 const {f,card,dir,make}=await departureStory(t);
 const {compositionPreview}=await import('../dist/shot-composition.js');
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 delete card.edit;
 f.save();
 const write=times=>ROUTES.shot_dialogue({path:dir,shots:[{id:card.id,lines:card.narration.map(({id,speaker,tts,delivery},i)=>
   ({id,speaker,tts,delivery,spokenSeconds:times[i]}))}]});
 const prior=readBoard(dir).sha256;
 const tooLong=await write([8,3,3.25]);
 assert.ok(tooLong.isError,tooLong.content[0].text);
 assert.match(tooLong.content[0].text,/shot_over_14s/);
 assert.equal(readBoard(dir).sha256,prior);
 const saved=await write([8,3,3]);
 assert.ok(!saved.isError,saved.content[0].text);
 const current=readBoard(dir);
 const preview=compositionPreview(current.win,current.sha256,1);
 assert.equal(preview.status,'ready',JSON.stringify(preview.findings));
 assert.equal(preview.groups[0].seconds,14);
 reviewedFixture(f.episode);
 const planned=await make('rehearsed');
 assert.equal(preview.groups[0].frames,336);
 assert.equal(planned.args.shots[0].frames,genaiSceneFrames(336,'minimax-h3',true));
 const approve=()=>approveVideo({episode:f.episode,planIds:[planned.id],request:'Use the rehearsed delivery.'});
 approve();
 Object.assign(f.board,current.win);
 f.board.SCENES[0].narration[2].spokenSeconds=3.25;
 f.save();
 const late=readBoard(dir);
 assert.equal(compositionPreview(late.win,late.sha256,1).status,'blocked');
 await assert.rejects(make('slower'),/shot_over_14s/);
 assert.throws(approve,/shot_over_14s|video_plan_stale/);
 let called=0;
 await assert.rejects(f.execute(planned,async()=>{called++;return {isError:true,terminal:true,content:[]};}),/shot_over_14s|video_plan_stale/);
 assert.equal(called,0);
});

test('a stored v2 shot must cover the entire locked source before preview, planning and dispatch',async t=>{
 const {f,make,card,dir,words}=await departureStory(t);
 const {compositionPreview}=await import('../dist/shot-composition.js');
 const p=await make('complete');
 const approve=()=>approveVideo({episode:f.episode,planIds:[p.id],request:'Approve the entire exchange.'});
 approve();
 const source=f.board.STRUCTURE.scenes[0].pictureBeats[0].sourceSpeech;
 let sent=0;
 const dispatch=async()=>{sent++;return {isError:true,terminal:true,content:[]};};
 for(const [key,start,end] of [['suffix',0,15],['prefix',16,words[0].length],['offset',0,14]]){
   const text=key==='offset'?words[0]:words[0].slice(start,end);
   Object.assign(source,{text,start,end});
   card.narration[0].tts=text;
   f.save();
   const {win,sha256}=readBoard(dir);
   const preview=compositionPreview(win,sha256,1);
   assert.equal(preview.status,'blocked',key);
   assert.ok(preview.findings.some(issue=>issue.code==='shot_source_speech_changed'));
   await assert.rejects(make('incomplete-'+key),/shot_source_speech_changed/);
   assert.throws(approve,/shot_source_speech_changed|video_plan_stale/);
   await assert.rejects(f.execute(p,dispatch),/shot_source_speech_changed|video_plan_stale/);
 }
 assert.equal(sent,0);
});

test('a quoted action cue cannot replace an attributed turn on a continuous shot',async t=>{
 const {f,card,dir,make,words}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 f.save();
 const episode=f.episode,id=card.id;
 const save=async prompt=>{
   const {sha256,boardRevision}=JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
   return ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,videoPrompts:[{sceneNo:1,part:id,prompt}]});
 };
 const action='On "'+words[0]+'" the guest takes the key.';
 const wrote=await ROUTES.shot_prompt({path:dir,id,action});
 assert.ok(!wrote.isError,wrote.content[0].text);
 reviewedFixture(episode);
 const {promptTemplate}=await make('cue');
 const missing=promptTemplate.split('\n').filter(row=>!row.includes('{hero.voice}: "' + words[0] + '"')).join('\n');
 assert.ok(missing.includes(action));
 assert.notEqual(missing,promptTemplate);
 const prior=readBoard(dir);
 await assert.rejects(save(missing),/scene_camera_speech|scene_dialogue/);
 assert.equal(readBoard(dir).sha256,prior.sha256);
 Object.assign(f.board,prior.win);
 f.board.SCENES[0].videoDirection={prompt:missing};
 f.save();
 await assert.rejects(make('missing'),/scene_dialogue|scene_camera_speech|scene_native_speech_required/);
 delete f.board.SCENES[0].videoDirection;
 f.save();
 reviewedFixture(episode);
 const saved=await save(promptTemplate);
 assert.ok(!saved.isError,saved.content[0].text);
 const plan=await make('with-cue');
 approveVideo({episode,planIds:[plan.id],request:'Approve the complete exchange.'});
 let calls=0;
 await f.execute(plan,async(_,args)=>{
   calls++;
   assert.ok(args.prompt.includes(action));
   assert.ok(args.prompt.includes('{hero.voice}: "'+words[0]+'"'));
   return {isError:true,terminal:true,content:[]};
 });
 assert.equal(calls,1);
});

test('a nested quote inside approved dialogue keeps a continuous shot intact',async t=>{
 const {f,make,card}=await departureStory(t);
 const tts='Did you say, "Cut to the chase"?';
 card.narration[0].tts=tts;
 Object.assign(f.board.STRUCTURE.scenes[0].pictureBeats[0].sourceSpeech,{source:tts,text:tts,end:tts.length});
 f.save();
 const plan=await make('nested');
 assert.ok(plan.args.prompt.includes(tts));
 card.videoDirection={prompt:plan.promptTemplate};
 f.save();
 assert.equal((await make('quoted')).args.prompt,plan.args.prompt);
 card.videoDirection.prompt+=' Cut to the guest.';
 f.save();
 await assert.rejects(make('real-cut'),/shot_setup_change/);
});

test('lettering on a guide remains visible when a spoken word or phrase matches it',async t=>{
 const {f,make,card}=await departureStory(t);
 const {momentImageBasis}=await import('../dist/shot-image-basis.js');
 const guide=card.visual.guideFrames[1];
 for(const [i,visible] of ['The door reads “Yes.”','On the key is “10:30”.',
    'The panel has four separate lines, “Open”, “Today”, “Time”, then a large gold “10:30”.'].entries()){
   card.moments[1].visible=guide.picture=visible;
   guide.basis=momentImageBasis(card,card.moments[1].id,f.board);
   f.save();
   const plan=await make('letter-'+i);
   for(const prompt of [plan.args.prompt,plan.sceneRequest.prompt]){
     assert.ok(prompt.includes(visible));
     assert.match(prompt,/only visible writing is the quoted words/);
     assert.doesNotMatch(prompt,/image text-free|no letters/);
   }
   const read=JSON.parse((await ROUTES.prompt_read({episode:f.episode})).content[0].text);
   const saved=await ROUTES.prompt_write({episode:f.episode,expectedSha256:read.sha256,expectedBoardRevision:read.boardRevision,
     videoPrompts:[{sceneNo:1,part:card.id,prompt:plan.promptTemplate}]});
   assert.ok(!saved.isError,saved.content[0].text);
   assert.match((await make('saved-'+i)).args.prompt,/only visible writing is the quoted words/);
 }
});

test('native H3 keeps the approved delivery next to the attributed words',async t=>{
 const {f,card,make,dir}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 card.narration[1].acting={direction:'Whisper.'};
 f.save();
 const episode=f.episode,part=card.id;
 const {promptTemplate}=await make('whisper');
 const save=async prompt=>{
   const {sha256,boardRevision}=JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
   return ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,videoPrompts:[{sceneNo:1,part,prompt}]});
 };
 const hash=readBoard(dir).sha256;
 for(const direction of ['Do not speak the next line.', 'Shout at full volume.']){
   const prompt=promptTemplate.replace('Whisper.\n','Whisper.\n'+direction+'\n');
   assert.notEqual(prompt,promptTemplate);
   await assert.rejects(save(prompt),/scene_dialogue_direction/);
   assert.equal(readBoard(dir).sha256,hash);
   card.videoDirection={prompt};
   f.save();
   await assert.rejects(make('interrupted'),/scene_dialogue_direction/);
   delete card.videoDirection;
   f.save();
 }
 const ok=await save(promptTemplate);
 assert.ok(!ok.isError,ok.content[0].text);
 assert.match((await make('ready')).sceneRequest.prompt,/Whisper\.\n.*<Audio 2>:/);
});

test('a saved v2 H3 prompt keeps the current acting cue on its own turn', async t=>{
 const {card,make,f}=await departureStory(t);
 const initial=await make('initial');
 card.videoDirection={prompt:initial.promptTemplate};
 card.narration[1].acting={direction:'Whisper.'};
 f.save();
 await assert.rejects(make('no-cue'),/scene_dialogue_direction: .*line 2 by guest/);
 delete card.videoDirection;
 f.save();
 const current=await make('recomposed');
 assert.equal(current.sceneRequest.shots[0].dialogue[1].direction,'Whisper.');
 assert.match(current.args.prompt,/Whisper\.\n.*\{guest.voice\}/);
 card.videoDirection={prompt:current.promptTemplate};
 f.save();
 assert.equal((await make('saved')).args.prompt,current.args.prompt);
 card.videoDirection.prompt='Whisper.\n'+initial.promptTemplate;
 f.save();
 await assert.rejects(make('wrong-turn'),/scene_dialogue_direction/);
 card.videoDirection.prompt=current.promptTemplate;
 card.narration[1].acting.vocal='Breathless.';
 f.save();
 await assert.rejects(make('changed-cue'),/scene_dialogue_direction/);
});

test('a v2 H3 prompt checks the assigned speaker and delivery even for a repeated reply outside the frame', async t=>{
 const {card,make,f}=await departureStory(t);
 const original=await make('script');
 const locked=f.board.STRUCTURE.scenes[0].pictureBeats;
 const prior=structuredClone(locked), speech=structuredClone(card.narration);
 for(const [i,text] of ['go '.repeat(65).trim(),'…','Yes.'].entries()) {
   card.narration[i].tts=text;
   Object.assign(locked[i].sourceSpeech,{source:text,text,end:text.length});
 }
 f.save();
 await assert.rejects(make('long'),/shot_over_14s/);
 f.board.STRUCTURE.scenes[0].pictureBeats=prior;
 card.narration=speech;
 const turns=card.narration;
 card.narration=[{...turns[0],tts:turns.map(row=>row.tts).join(' ')}];
 f.save();
 await assert.rejects(make('collapsed'),/shot_source_speech_changed/);
 card.narration=turns;
 card.videoDirection={prompt:original.promptTemplate.replace('{guest.face} speaks in the voice of {guest.voice}', 'hero says')};
 f.save();
 await assert.rejects(make('wrong-name'),/scene_dialogue_speaker/);
 delete card.videoDirection;
 for(const [delivery,voiceoverKind] of [['voiceover','inner_thought'],['off_screen',undefined]]) {
   Object.assign(card.narration[1],{delivery,voiceoverKind});
   f.save();
   const template=(await make(delivery)).promptTemplate;
   const line=template.split('\n').find(row=>row.includes('Yes.'));
   assert.ok(line.includes('{guest.voice}'));
   const saved=key=>{f.save();return make(delivery+'-'+key);};
   card.videoDirection={prompt:template};
   assert.equal((await saved('same')).promptTemplate,template);
   card.videoDirection.prompt=template.replace(line,line.replace('{guest.voice}','{hero.voice}'));
   await assert.rejects(saved('swap'),/scene_dialogue_speaker/);
   card.videoDirection.prompt=template.replace(line,'{guest.face} speaks in the voice of {guest.voice}: "Yes."');
   await assert.rejects(saved('shown'),/scene_dialogue_speaker/);
   delete card.videoDirection;
 }
});

function retake(f,name='retake') {
 const episode=path.join(f.episode,'.work',name);
 fs.mkdirSync(path.join(episode,'.work'),{recursive:true});
 fs.cpSync(path.join(f.episode,'storyboard'),path.join(episode,'storyboard'),{recursive:true});
 fs.copyFileSync(path.join(f.episode,'.work/model-settings.json'),path.join(episode,'.work/model-settings.json'));
 reviewedFixture(episode);
 const plan=requestId=>planManagedVideo({episode,sceneNo:1,part:'s0001',requestId,maxCostUsd:0});
 const approve=p=>approveVideo({episode,planIds:[p.id],request:'Approve this rehearsal.'});
 return {episode,plan,approve,execute:(p,dispatch)=>executeVideo({episode,planId:p.id},dispatch)};
}

test('v2 direction and saved prompts share one opening and a changed action needs a fresh draft', async t=>{
 const {f,card,dir,make}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 f.save();
 const id=card.id,episode=f.episode;
 const base=await make('initial');
 const read=async()=>JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
 const save=async prompt=>{
   const {sha256,boardRevision}=await read();
   return ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,videoPrompts:[{sceneNo:1,part:id,prompt}]});
 };
 const edit=options=>ROUTES.shot_prompt({path:dir,id,action:card.shot.videoDesign.action,...options});
 const before=readBoard(dir).sha256;
 await assert.rejects(async()=>edit({start:'The host stands with a red suitcase next to the guest.'}),/shot_opening_conflict/);
 assert.equal(readBoard(dir).sha256,before);
 const initial=await save(base.promptTemplate);
 assert.ok(!initial.isError,initial.content[0].text);
 const p=await make('prior');
 approveVideo({episode,planIds:[p.id],request:'Approve this rehearsal.'});
 const prior=(await read()).videoPrompts[0].prompt;
 const action='The guest pockets the key before the two friends leave the room.';
 const end='A suitcase remains in the doorway.';
 const wrote=await edit({action,end});
 assert.ok(!wrote.isError,wrote.content[0].text);
 reviewedFixture(episode);
 const draft=(await read()).videoPrompts[0];
 assert.equal(draft.prompt,prior);
 assert.equal(draft.refreshRequired,true);
 let sent=0;
 const dispatch=async(_,args)=>{
   sent++;
   assert.ok(args.prompt.includes(action));
   assert.ok(args.prompt.includes(end));
   return {isError:true,terminal:true,content:[{type:'text',text:'Fixture response'}]};
 };
 await assert.rejects(make('unchanged'),/shot_prompt_stale/);
 assert.throws(()=>approveVideo({episode,planIds:[p.id],request:'Approve old text.'}),/shot_prompt_stale|video_plan_stale/);
 await assert.rejects(executeVideo({episode,planId:p.id},dispatch),/shot_prompt_stale|video_plan_stale/);
 assert.equal(sent,0);
 await assert.rejects(save(prior),/shot_prompt_stale/);
 const cosmetic=prior.replace('Let each line finish naturally.', 'Let each turn finish naturally.');
 assert.notEqual(cosmetic,prior);
 for(const draft of [cosmetic,cosmetic+'\n'+action,cosmetic+'\n'+end]) {
   await assert.rejects(save(draft),/shot_prompt_stale/);
   assert.equal((await read()).videoPrompts[0].refreshRequired,true);
   await assert.rejects(make('still-stale'),/shot_prompt_stale/);
 }
 const updated=await save(prior.replace(card.shot.videoDesign.action,action)+'\n'+end);
 assert.ok(!updated.isError,updated.content[0].text);
 assert.ok(!(await read()).videoPrompts[0].refreshRequired);
 const revised=await make('revised');
 await f.execute(revised,dispatch);
 assert.equal(sent,1);
});

test('a v2 retake follows the original action and closing state while a caption edit stays local', async t=>{
 const {f,card,dir,make}=await departureStory(t);
 card.shot.render={mode:'generated_video'};
 Object.assign(f.board.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
 f.save();
 const copy=retake(f);
 const approved=await copy.plan('original');
 copy.approve(approved);
 const pending=await copy.plan('pending');
 card.moments[0].caption='The friends prepare to leave.';
 f.save();
 await copy.plan('caption');
 let calls=0;
 const submit=async()=>{calls++;return result;};
 const original=card.shot.videoDesign.action;
 for(const [key,change,word] of [
   ['action',{action:'The guest pockets the key before the two friends leave the room.'},'pockets'],
   ['ending',{action:original,end:'A suitcase remains in the doorway.'},'suitcase']
 ]) {
   f.save();
   const write=await ROUTES.shot_prompt({path:dir,id:card.id,...change});
   assert.equal(write.isError,false,write.content[0].text);
   const design=readBoard(dir).win.SCENES[0].shot.videoDesign;
   assert.equal(design.action,change.action);
   if(change.end)assert.equal(design.after,change.end);
   reviewedFixture(f.episode);
   assert.ok((await make(key)).args.prompt.includes(word),key);
   await assert.rejects(copy.plan(key),/scene_split_required/);
   assert.throws(()=>copy.approve(pending),/scene_split_required/);
   await assert.rejects(copy.execute(approved,submit),/scene_split_required/);
   assert.equal(calls,0);
 }
});

test('a v2 production copy follows the original moments, speakers and delivered words up to dispatch', async t=>{
 const {f,card}=await departureStory(t);
 const copy=retake(f);
 const approved=await copy.plan('approved');
 copy.approve(approved);
 const pending=await copy.plan('pending');
 const line=card.narration[1], source=f.board.STRUCTURE.scenes[0].pictureBeats[1].sourceSpeech;
 line.delivery='off_screen';
 f.save();
 await assert.rejects(copy.plan('delivery'),/scene_split_required/);
 line.delivery='on_screen';
 line.acting={direction:'Whisper.'};
 f.save();
 await assert.rejects(copy.plan('acting'),/scene_split_required/);
 delete line.acting;
 let calls=0;
 const submit=async()=>{calls++;return result;};
 line.spokenSeconds=2.75;
 f.save();
 await assert.rejects(copy.plan('reading'),/scene_split_required/);
 assert.throws(()=>copy.approve(pending),/scene_split_required/);
 await assert.rejects(copy.execute(approved,submit),/scene_split_required/);
 line.spokenSeconds=14+1/24;
 f.save();
 await assert.rejects(copy.plan('long-reading'),/shot_over_14s/);
 assert.throws(()=>copy.approve(pending),/shot_over_14s/);
 await assert.rejects(copy.execute(approved,submit),/shot_over_14s/);
 delete line.spokenSeconds;
 line.tts=source.source=source.text='No. I need the key.';
 source.end=line.tts.length;
 f.save();
 await assert.rejects(copy.plan('changed'),/scene_split_required/);
 assert.throws(()=>copy.approve(pending),/scene_split_required/);
 await assert.rejects(copy.execute(approved,submit),/scene_split_required/);
 assert.equal(calls,0);
 const short=retake(f,'short');
 const dir=path.join(short.episode,'storyboard'),{win}=readBoard(dir);
 const first=win.SCENES[0];
 first.narration.splice(1,1);
 first.moments.splice(1,1);
 first.visual.guideFrames.splice(1,1);
 win.STRUCTURE.scenes[0].pictureBeats.splice(1,1);
 fs.writeFileSync(path.join(dir,'scenes.js'),Object.entries(win).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
 reviewedFixture(short.episode);
 await assert.rejects(short.plan('missing'),/scene_split_required/);
});

test('a v2 shot shares the last attempt across the original episode and its production copies', async t=>{
 const {f,make}=await departureStory(t);
 const copy=retake(f), other=retake(f,'other');
 let calls=0;
 const submit=async()=>{calls++;return {isError:true,terminal:true,content:[{type:'text',text:'Rejected fixture'}]};};
 await f.execute(await make('first'),submit);
 for (let n=2; n<=9; n++) {
   const take=await copy.plan('copy-'+n);
   copy.approve(take);
   await copy.execute(take,submit);
 }
 // A completed production folder can be archived before the next rehearsal.
 const records=Object.values(f.state().copyAttempts);
 assert.equal(records.length,8);
 assert.ok(records.every(job=>job.status==='failed' && job.settledUsd===0));
 fs.renameSync(copy.episode,copy.episode+'-archived');
 const last=await make('last'),alternative=await other.plan('alternative');
 other.approve(alternative);
 const attempts=await Promise.allSettled([f.execute(last,submit),other.execute(alternative,submit)]);
 assert.equal(calls,10);
 const denied=attempts.filter(row=>row.status==='rejected');
 assert.equal(denied.length,1);
 assert.match(denied[0].reason.message,/video_attempt_limit/);
 const fresh=retake(f,'fresh');
 const extra=await fresh.plan('another');
 fresh.approve(extra);
 await assert.rejects(fresh.execute(extra,submit),/video_attempt_limit/);
 await assert.rejects(f.execute(await make('another'),submit),/video_attempt_limit/);
 assert.equal(calls,10);
});

test('a continuous boundary checks its neighbor again before planning, approval and dispatch', async t => {
 const {f,card,hall,make}=await departureStory(t);
 const plan=await make('unchanged');
 const approve=()=>approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve this exchange.'});
 const approvalFile=path.join(f.episode,'.work/video-routing/approvals.json');
 const before=fs.readFileSync(approvalFile,'utf8');
 let calls=0;
 const dispatch=async()=>{calls++; return {isError:true,terminal:true,content:[]};};
 const seconds=hall.duration;
 delete hall.duration;
 for (const kind of ['duration_cut','setup_cut']) {
   hall.boundaryBefore.kind=kind;
   f.save();
   await assert.rejects(make('unresolved-'+kind),/shot_time_unknown/);
   assert.throws(approve,/shot_time_unknown/);
   await assert.rejects(f.execute(plan,dispatch),/shot_time_unknown/);
 }
 hall.boundaryBefore.kind='time_cut';
 f.save();
 assert.deepEqual((await make('later')).shotIds,[card.id]);
 hall.duration=seconds;
 hall.boundaryBefore.kind='duration_cut';
 f.save();
 assert.throws(approve,/shot_merge_candidate/);
 assert.equal(fs.readFileSync(approvalFile,'utf8'),before);
 assert.equal(calls,0);
});

async function adjacentSetups(t) {
 const {f,card,hall,dir,words}=await departureStory(t);
 const opts={episode:f.episode,sceneNo:1};
 Object.assign(f.board.PRODUCTION.videoAuthorization,{maxUsd:5,openingSpendUsd:4});
 f.board.SB_DOC.locations=[{id:'hall',research:research(dir)}];
 const location={id:'hall',revision:1,continuityGroup:'entry',stateId:'morning',blocking:{axis:['hero','guest']}};
 delete card.edit;
 hall.boundaryBefore={kind:'setup_cut',reason:'The door closes behind the friends.',keepCutReason:'The portrait omits the friends crossing the threshold.'};
 hall.transitionCue='The two friends step through the door.';
 hall.shot.size='ws';
 f.board.STRUCTURE.scenes[0].pictureBeats.at(-1).setupId='exit';
 return {f,card,hall,dir,words,opts,location};
}

test('a quiet first setup cannot hide required local poses in the second setup',async t=>{
 const {previewVideoGroups,applyVideoGroups}=await import('../dist/camera-groups.js');
 const {shotComposition}=await import('../dist/shot-composition.js');
 const {f,card,hall,dir,opts,location}=await adjacentSetups(t);
 f.board.STORY.actionPolicyVersion=1;
 f.board.STRUCTURE.scenes[0].videoDirection.stagedAction=true;
 const beats=f.board.STRUCTURE.scenes[0].pictureBeats;
 for(const m of card.moments.slice(1))m.referenceUse='pose';
 beats.at(-1).action={exchange:'door',phase:'start'};
 for(const [i,visible] of ['The door swings across the hall.','The door stops flush against the jamb.'].entries()){
   const key='b'+(4+i);
   beats.push({key,opening:visible,summary:visible,setupId:'exit',action:{exchange:'door',phase:i?'reaction':'change'}});
   hall.moments.push({id:'door'+i,beatKey:key,pictureNeed:'required',referenceUse:'pose',visible});
 }
 hall.visual.guideFrames=shotComposition().guides(hall);
 for(const [i,row] of hall.visual.guideFrames.entries()){
   row.path=i?'hall-'+i+'.png':hall.referenceImage;
   const file=path.join(dir,row.path);
   if(i)execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+['','pink','purple'][i]+':s=16x16','-frames:v','1',file]);
   row.sha256=digest(fs.readFileSync(file));
 }
 for(const shot of [card,hall]){
   shot.shot.location=location;
   for(const frame of shot.visual.guideFrames)frame.basis=guideImageBasis(shot,frame,f.board);
 }
 f.save();
 const preview=previewVideoGroups(opts);
 assert.equal(preview.units.length,1,JSON.stringify(preview.findings));
 applyVideoGroups({...opts,expectedRevision:preview.revision,proposalId:preview.proposalId});
 const plan=await planManagedVideo({...opts,part:preview.units[0].part,requestId:'quiet-pair',maxCostUsd:0});
 assert.deepEqual(plan.actionReferenceCoverage.shots.filter(row=>!row.fileInRequest).map(row=>row.momentId),['m1','m2','door0','door1']);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[plan.id],localPoseIds:[card.id+'/m1',card.id+'/m2'],request:'Review the first shot only.'}),/local_pose_review/);
});

test('adjacent H3 setups retain ordered pictures, voices and shot ownership in one submitted request', async t => {
 const {previewVideoGroups,applyVideoGroups}=await import('../dist/camera-groups.js');
 const {f,card,hall,dir,words,opts,location}=await adjacentSetups(t);
 for(const shot of [card,hall]) {
   shot.shot.location=location;
   for(const frame of shot.visual.guideFrames) frame.basis=guideImageBasis(shot,frame,f.board);
 }
 f.save();
 const before=fs.readFileSync(path.join(dir,'scenes.js'),'utf8');
 const preview=previewVideoGroups(opts);
 assert.equal(preview.units.length,1,JSON.stringify(preview.findings));
 const {part,shotIds}=preview.units[0];
 assert.deepEqual(shotIds,[card.id,hall.id]);
 const apply={...opts,expectedRevision:preview.revision,proposalId:preview.proposalId};
 assert.throws(()=>applyVideoGroups({...apply,proposalId:'0'.repeat(64)}),/group_stale/);
 assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/state.json')),false);
 applyVideoGroups(apply);
 assert.equal(f.state().openingSpendUsd,4);
 const expensive=await planManagedVideo({...opts,part,requestId:'over-budget',maxCostUsd:2});
 assert.equal(expensive.quote.reserveUsd,2);
 await assert.rejects(f.execute(expensive,async()=>assert.fail('spent beyond authorization')),/video_budget_exceeded/);
 assert.deepEqual(f.state().jobs,{});
 assert.equal(fs.readFileSync(path.join(dir,'scenes.js'),'utf8'),before);
 assert.throws(()=>applyVideoGroups(apply),/group_stale/);
 const make=key=>planManagedVideo({...opts,part:key,requestId:'grouped-departure',maxCostUsd:0});
 for(const id of shotIds) await assert.rejects(make(id),/group_member/);
 const plan=await make(part);
 assert.deepEqual(plan.shotIds,shotIds);
 assert.deepEqual(plan.sourceShotIds,shotIds);
 assert.deepEqual(plan.sourceBeatKeys,['b0','b1','b2','b3']);
 assert.deepEqual(plan.requiredPictures.map(p=>p.shotId),[card.id,card.id,card.id,hall.id]);
 assert.equal(plan.args.shots.length,1);
 assert.equal(plan.args.shots[0].frames,preview.frames);
 const replay=prompt=>planVideo({...opts,part,requestId:'reviewed-pair',maxCostUsd:0,prompt},false);
 assert.equal(replay(plan.promptTemplate).args.prompt,plan.args.prompt);
 const guides=plan.promptTemplate.match(/^Keep one uninterrupted shot\..*$/gm);
 assert.equal(guides.length,2);
 const restored=replay(plan.promptTemplate.replace(guides[0],'')).args.prompt.split(/\[Shot \d+\]/);
 assert.ok(restored[1].includes(guides[0]) && restored[2].includes(guides[1]));
 assert.throws(()=>replay(plan.promptTemplate.replace(guides[1],guides[0])),/moment_prompt_stale/);
 const production=require('../../skills/storyboard/references/video-production.js').read(dir);
 assert.deepEqual(production.cameraGroups[0].shotIds,shotIds);
 assert.deepEqual(Object.keys(production.selectedPartVideos),['1-'+part]);
 const split={...opts,boundaries:[{before:hall.id,mode:'separate'}]};
 const separate=previewVideoGroups(split);
 assert.equal(separate.units.length,2);
 approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve the two views.'});
 assert.throws(()=>applyVideoGroups({...split,expectedRevision:separate.revision,proposalId:separate.proposalId}),/group_protected|group_stale/);
 let sent=0;
 await f.execute(plan,async (_,args)=>{
   const sections=args.prompt.split(/\[Shot \d+\]/);
   assert.equal(sections.length,3);
   for(const text of words) assert.ok(sections[1].includes('"'+text+'"'));
   assert.match(sections[1],/\{hero.voice\}.*\{guest.voice\}/s);
   assert.ok(sections[2].includes(hall.transitionCue));
   assert.equal(sections[2].includes('speaks in the voice'),false);
   assert.equal(args.shots.length,1);
   sent++;
   return {isError:true,terminal:true,content:[{type:'text',text:'Fixture response'}]};
 });
 assert.equal(sent,1);
 // An edited, settled pair keeps its two IDs, but the old plan cannot authorize the new action.
 videoTransaction(f.episode,state=>{state.jobs[plan.requestId].status='submitted';});
 const join={...opts,boundaries:[{before:hall.id,mode:'join'}]};
 assert.throws(()=>previewVideoGroups(join),/group_protected/);
 videoTransaction(f.episode,state=>{state.jobs[plan.requestId].status='completed';});
 hall.shot.videoDesign.action='The door swings shut and the latch catches.';
 hall.duration=5;
 f.save();
 await assert.rejects(make(part),/group_stale/);
 const revised=previewVideoGroups(join);
 const next=applyVideoGroups({...join,expectedRevision:revised.revision,proposalId:revised.proposalId});
 assert.equal(next.units[0].part,part);
 const retake=await planManagedVideo({...opts,part,requestId:'revised-pair',maxCostUsd:0});
 assert.match(retake.args.prompt,/latch catches/);
 assert.notEqual(retake.contextRevision,plan.contextRevision);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve older pair'}),/video_plan_stale/);
 assert.equal(f.state().jobs[plan.requestId].planId,plan.id);
 // The observed cut belongs to the selected file, even after a longer revision.
 const frames=plan.sceneRequest.frameCount;
 assert.notEqual(frames,retake.sceneRequest.frameCount);
 const output=path.join(plan.args.outputPath,plan.args.filename);
 fs.mkdirSync(path.dirname(output),{recursive:true});
 const clip=count=>execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=s=32x32:r=24','-frames:v',String(count),'-c:v','libx264',output]);
 const choose=cutFrame=>videoStatus({episode:f.episode,requestId:plan.requestId,planId:plan.id,
   action:'select_take',mediaSha256:digest(fs.readFileSync(output)),cutFrame});
 clip(retake.sceneRequest.frameCount);
 await assert.rejects(choose(72),/group_spans/);
 clip(frames);
 for(const cut of [undefined,frames,frames+1]) await assert.rejects(choose(cut),/group_spans/);
 const review=require('../../skills/storyboard/references/video-production.js');
 const selectionHtml=()=>review.render(review.read(dir),undefined,'en',1).replaceAll('&quot;','"');
 assert.match(selectionHtml(),/"cutFrame": null/);
 const {selected}=await choose(72);
 assert.equal(selected.pairFrames,frames);
 assert.match(selectionHtml(),/"cutFrame": 72/);
 const {selectedSceneTakes}=require('../../skills/produce/references/scene-takes.js');
 assert.equal(selectedSceneTakes(dir,f.board.SCENES)[0].cutFrame,72);
 await videoStatus({episode:f.episode,requestId:plan.requestId,planId:plan.id,action:'clear_take',mediaSha256:selected.sha256});
 assert.deepEqual(selectedSceneTakes(dir,f.board.SCENES,{strict:false}),[]);
 assert.throws(()=>selectedSceneTakes(dir,f.board.SCENES),/group_spans/);
});

test('a v2 exchange preserves two voices across three turns, approval, an editorial cut and the attempt limit', async t => {
 const {momentImageBasis}=await import('../dist/shot-image-basis.js');
 const {storyboardHtml}=require('../../skills/storyboard/references/storyboard-html.js');
 const {f,card,hall,words,cast,dir,make}=await departureStory(t);
 const plan=await make(1);
 assert.deepEqual(plan.sourceBeatKeys,['b0','b1','b2']);
 assert.deepEqual(plan.requiredPictures.flatMap(g=>g.momentIds),['m0','m1','m2']);
 const expectTurns=prompt=>{
   assert.doesNotMatch(prompt,/only (?:hero|guest) .*speaks|\[Shot 2\]/);
   const lines=prompt.split('\n').filter(s=>s.includes('speaks in the voice of'));
   assert.equal(lines.length,3,prompt);
   for(const [i,line] of lines.entries()) {
     assert.ok(line.includes('{'+cast[i%2]+'.face}') && line.includes('{'+cast[i%2]+'.voice}'),line);
     assert.ok(line.includes('"'+words[i]+'"'),line);
   }
 };
 expectTurns(plan.args.prompt);
 card.moments[1].caption='The guest takes the key.';
 f.save();
 approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve this staged exchange.'});
 let submitted=0;
 const submit=async(_,args)=>{
   expectTurns(args.prompt);
   submitted++;
   return {isError:true,terminal:true,content:[{type:'text',text:'Fixture response'}]};
 };
 await f.execute(plan,submit);
 for(let i=2;i<=10;i++) await f.execute(await make(i),submit);
 assert.equal(submitted,10);
 const {sha256}=readBoard(dir);
 await assert.rejects(ROUTES.storyboard_apply({path:dir,expectedSha256:sha256,draft:true,
   shots:[{no:1,shot:{...card,id:'s0099'}}]}),/shot_id_changed/);
 assert.equal(readBoard(dir).sha256,sha256);
 storyboardHtml(dir);
 assert.deepEqual(storyboardHtml(dir,true),[]);
 const saved=readBoard(dir).win.SCENES;
 assert.deepEqual(saved.map(c=>c.boundaryBefore.kind),['scene_start','editorial_cut']);
 assert.deepEqual(saved[0].edit,card.edit);
 assert.deepEqual(saved[0].narration,card.narration);
 assert.equal(saved[0].moments[1].caption,card.moments[1].caption);
 card.videoDirection={prompt:plan.promptTemplate};
 f.save();
 const savedPlan=await make('saved');
 assert.equal(savedPlan.args.prompt,plan.args.prompt);
 expectTurns(savedPlan.args.prompt);
 delete card.videoDirection;
 const second=await make('hall',hall);
 assert.deepEqual(second.shotIds,['s0002']);
 assert.ok(!second.args.prompt.includes(words[0]));
 card.id='s0099';
 for(const [i,row] of card.visual.guideFrames.entries()) row.basis=momentImageBasis(card,card.moments[i].id);
 f.save();
 await assert.rejects(f.execute(await make(11),submit),/video_attempt_limit/);
 assert.equal(submitted,10);
});

test('a v2 run carries every unillustrated state through H3, LTX and Seedance even with a saved action', async t=>{
 const {shotComposition}=await import('../dist/shot-composition.js');
 const steps=['An open hand holds a key.','The traveler hides the key inside his shoe.','He leaves empty-handed.'];
 for (const video of [
   {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'},
   {engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'720p'},
   {engine:'astra-genai',model:'minimax-h3',resolution:'544x960'}]) {
   const f=fixture(t,{...video,operation:'reference'});
   const scene={no:1,frames:{},speakers:[],videoDirection:{stagedAction:false,openingPositions:[],fps:24},
     pictureBeats:steps.map((opening,i)=>({key:'b'+i,opening,summary:opening}))};
   const card={id:'s0001',scene:1,duration:6,narration:[],referenceImage:'opening.png',
     boundaryBefore:{kind:'scene_start',reason:'Watch the traveler.'},
     shot:{size:'ms',angle:'eye',depth:{mode:'shallow',focus:'the traveler'},cameraWork:{technique:'camera.static',reason:'Watch the door.'},
       videoDesign:{action:'The traveler crosses the hall.'}},visual:{},
     moments:steps.map((visible,i)=>({id:'key'+i,beatKey:'b'+i,pictureNeed:i?'none':'opening',visible}))};
   card.visual.guideFrames=shotComposition().guides(card);
   const [opening]=card.visual.guideFrames;
   opening.sha256=digest(fs.readFileSync(path.join(f.episode,'storyboard',card.referenceImage)));
   opening.basis=guideImageBasis(card,opening);
   Object.assign(f.board,{STORY:{shotVideoVersion:2,language:'en'},SCENES:[card],STRUCTURE:{scenes:[scene]}});
   const plan=()=>{f.save();return planVideo({episode:f.episode,sceneNo:1,part:card.id,requestId:'travel',maxCostUsd:10},false);};
   const verify=p=>{
     for(const prompt of [p.args.prompt,p.promptTemplate,p.sceneRequest.prompt]) {
       const at=steps.map(step=>prompt.indexOf(step));
       assert.ok(at[0]>=0 && at[0]<at[1] && at[1]<at[2],prompt);
       assert.equal(prompt.split('Follow these states in order').length,2);
     }
   };
   const original=plan();
   verify(original);
   card.moments[1].visible='The traveler hides the key under a card marked “KEY”.';
   assert.match(plan().args.prompt,/only visible writing is the quoted words/);
   card.moments[1].visible=steps[1];
   card.videoDirection={prompt:'The traveler steps past the door.'};
   card.shot.videoDesign.after='An envelope remains on the bench.';
   const saved=plan();
   verify(saved);
   for(const prompt of [saved.args.prompt,saved.promptTemplate,saved.sceneRequest.prompt]){
     assert.equal(prompt.split(card.shot.videoDesign.action).length,2);
     assert.equal(prompt.split(card.shot.videoDesign.after).length,2);
   }
   card.videoDirection.prompt=saved.promptTemplate;
   verify(plan());
   card.moments[1].visible='The traveler conceals the key behind a curtain.';
   assert.throws(plan,/moment_prompt_stale/);
 }
});

async function ballShot(t,video={operation:'reference',engine:'astra-genai',model:'minimax-h3',resolution:'544x960'}) {
 const {momentImageBasis} = await import('../dist/shot-image-basis.js');
 const {shotComposition} = await import('../dist/shot-composition.js');
 const f=fixture(t,video);
 const dir=path.join(f.episode,'storyboard');
 const moments=['The ball leaves the floor.','The ball touches the white line.','The ball comes to rest.']
   .map((visible,i)=>({id:'m'+i,beatKey:'b'+i,visible,pictureNeed:i?'required':'opening'}));
 const scene={no:1,speakers:[],frames:{},videoDirection:{stagedAction:true,openingPositions:[],fps:24},
   pictureBeats:moments.map(({beatKey:key,visible:opening},i)=>({key,summary:key,opening,action:{exchange:'play',phase:['start','change','reaction'][i]}}))};
 const card={id:'s0001',scene:1,duration:1.75,narration:[],moments,referenceImage:'opening.png',
   boundaryBefore:{kind:'scene_start',reason:'Show the line and the entire arc.'},
   shot:{size:'fs',angle:'eye',depth:{mode:'shallow',focus:'the line and ball'},cameraWork:{technique:'camera.static',reason:'Keep the line in view.'},
     videoDesign:{action:'The ball bounces once and settles.'}},visual:{}};
 const pics=card.visual.guideFrames=shotComposition().guides(card);
 for (const [i,row] of pics.entries()) {
   row.path=i?'pose-'+i+'.png':'opening.png';
   const file=path.join(dir,row.path);
   if(i) execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+['','blue','green'][i]+':s=16x16','-frames:v','1',file]);
   row.sha256=digest(fs.readFileSync(file));
   row.basis=momentImageBasis(card,moments[i].id);
 }
 Object.assign(f.board,{STORY:{shotVideoVersion:2,shotBoundaryVersion:1},SCENES:[card],STRUCTURE:{scenes:[scene]}});
 const input={episode:f.episode,sceneNo:1,part:card.id,requestId:'continuous-ball',maxCostUsd:2};
 const plan=(persist=false)=>{ f.save(); return planVideo(input,persist); };
 const refresh=()=>{for(const row of pics) row.basis=guideImageBasis(card,row);};
 return {f,scene,card,pics,plan,dir,moments,refresh};
}

test('premium action uses the cuboid movie for timing and production stills for appearance', async t=>{
 const models=[['higgsfield','seedance_2_5'],['wan','happywan'],['kling','kling-4.0'],
   ['muse','muse-video-2.0'],['seedance','dreamina-seedance-2-0-fast-260128']];
 for (const [engine,model] of models) await t.test(engine,async t=>{
   const {card,f,plan,dir,refresh,pics}=await ballShot(t,{engine,model,resolution:'720p'});
   for (const [i,row] of pics.entries()) {
     const file=path.join(dir,row.path);
     execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color='+['red','blue','green'][i]+':s=360x640','-frames:v','1',file]);
     row.sha256=digest(fs.readFileSync(file));
   }
   f.board.STORY.actionPolicyVersion=1;
   card.duration=5;
   refresh();
   assert.throws(()=>plan(),/cuboid_motion_required/);
   const file='motion/s0001-cuboid.mp4';
   fs.mkdirSync(path.join(dir,'motion'));
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=720x1280:r=24:d=5',path.join(dir,file)]);
   card.videoDirection={motionReferencePaths:[file]};
   if (engine==='higgsfield') {
     card.moments.push({id:'study',beatKey:'b3',visible:'The ball rests beside the chalk.',pictureNeed:'optional'});
     f.board.STRUCTURE.scenes[0].pictureBeats.push({key:'b3',summary:'Rest',opening:'The ball rests beside the chalk.'});
     const proxy='previz/study.png';
     fs.mkdirSync(path.join(dir,'previz'));
     execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=yellow:s=360x640','-frames:v','1',path.join(dir,proxy)]);
     pics.push({momentIds:['study'],triggers:['continuity'],picture:card.moments.at(-1).visible,
       path:proxy,required:false,sha256:digest(fs.readFileSync(path.join(dir,proxy)))});
   }
   refresh();
   const p=plan();
   assert.deepEqual(p.args.medias?.filter(m=>m.role==='video_references').map(m=>m.sourcePath) ?? p.args.referenceVideoPaths,[fs.realpathSync(path.join(dir,file))]);
   assert.match(p.args.prompt,/only for trajectories, contact timing/);
   assert.ok(!Object.keys(p.inputs).some(file=>file.endsWith('/study.png')));
   assert.ok(p.actionReferenceCoverage.shots.every(row=>row.fileInRequest));
 });
});

test('a v2 moving shot verifies camera-only guides and retains the ordered poses during a micro dolly', async t => {
 const {f,card,pics,plan,dir,refresh}=await ballShot(t);
 const {compositionPreview}=await import('../dist/shot-composition.js');
 card.shot.cameraWork={technique:'camera.follow',cue:'It rises.',target:'The ball',
   path:'Follow the ball through the arch.',end:'The ball rests by the goal.'};
 const preview=()=>compositionPreview(f.board,readBoard(dir).sha256,1);
 assert.equal(preview().status,'blocked');
 assert.ok(preview().findings.some(row=>row.code==='scene_camera_anchors'));
 pics[0].cameraAnchor='start';
 const end={id:'landing',triggers:['result'],picture:'The empty goal.',cameraAnchor:'end',required:true,path:'goal.png'};
 pics.push(end);
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=pink:s=16x16','-frames:v','1',path.join(dir,end.path)]);
 assert.equal(preview().status,'ready');
 refresh();
 assert.throws(plan,/moment_image_unrecorded/);
 end.sha256=digest(fs.readFileSync(path.join(dir,end.path)));
 assert.deepEqual(plan().requiredPictures.map(p=>p.role),['opening','guide-2','guide-3','camera-end-4']);
 f.board.STORY.actionPolicyVersion=1;
 for(const m of card.moments.slice(1))m.referenceUse='pose';
 refresh();
 for(const required of [true,false]){
   end.required=required;
   const bound=plan();
   assert.deepEqual(bound.requiredPictures.map(p=>p.role),['opening','guide-2','camera-end-4']);
   assert.ok(bound.requiredPictures.every(row=>bound.promptTemplate.includes('{'+row.promptKey+'}')));
   assert.deepEqual(bound.actionReferenceCoverage.shots.map(row=>row.fileInRequest),[true,true,false]);
 }
 const locks=path.join(f.episode,'.work/video-routing/scene-prompts/1-s0001');
 const locked=plan(true);
 const name=fs.readdirSync(locks).find(name=>name.startsWith(locked.contextRevision)&&name.endsWith('.h3-framing-v3'));
 assert.ok(name);
 assert.match(name,/change-stills-v1/);
 const old=path.join(locks,name.replace('.change-stills-v1',''));
 fs.writeFileSync(old,'obsolete camera prompt');
 assert.equal(plan(true).id,locked.id);
 assert.equal(fs.readFileSync(old,'utf8'),'obsolete camera prompt');
 end.required=true;
 delete f.board.STORY.actionPolicyVersion;
 for(const m of card.moments.slice(1))delete m.referenceUse;
 card.shot.cameraWork.path='Follow the ball through the arch to reveal a new view of the goal.';
 refresh();
 assert.equal(plan().shotIds.length,1);
 card.shot.cameraWork.path='Follow the ball through the arch.';
 refresh();
 end.picture='A different goal.';
 assert.throws(plan,/moment_image_stale/);
 refresh();
 end.sha256=pics[0].sha256;
 assert.throws(plan,/moment_image_stale/);
 pics.pop();
 delete pics[0].cameraAnchor;
 execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=pink:s=240x320','-frames:v','1',path.join(dir,card.referenceImage)]);
 pics[0].sha256=digest(fs.readFileSync(path.join(dir,card.referenceImage)));
 for(const [technique,scale] of [['camera.dolly-in',1.06],['camera.dolly-out',0.94]]) {
   card.shot.cameraWork={technique,amplitude:'micro',scale,cue:'It rises.',target:'The ball'};
   refresh();
   const guided=plan();
   assert.deepEqual(guided.requiredPictures.flatMap(p=>p.momentIds||[]),['m0','m1','m2']);
   assert.equal(guided.requiredPictures.at(-1).role,'camera-end-4');
 }
});

function registerSetProps(f,card,dir,refresh) {
 const refs=card.visual.references;
 f.board.SB_DOC={props:refs.map(r=>({id:r.id,imageUrl:r.path,research:research(dir)}))};
 card.visual.props=refs.map(r=>r.id);
 refresh();
}

test('a v2 optional guide keeps its position on the wire and its lettering even without an action summary', async t=>{
 const {f,scene,card,pics,plan,moments,refresh,dir}=await ballShot(t);
 delete card.shot.videoDesign;
 scene.videoDirection.stagedAction=false;
 for(const beat of scene.pictureBeats) delete beat.action;
 moments[1].pictureNeed='optional';
 pics[1].required=false;
 moments[1].visible=pics[1].picture='The ball touches the chalk line marked “STOP”.';
 refresh();
 const result=plan();
 assert.deepEqual(result.args.references.map(ref=>ref.id),['s0001','s0001-guide-2','s0001-guide-3']);
 for (const prompt of [result.args.prompt,numbered(result)]) {
   assert.match(prompt,/only visible writing is the quoted words/);
   assert.doesNotMatch(prompt,/image text-free|no letters/);
   for(const step of moments) assert.equal(prompt.split(step.visible).length,2,prompt);
 }
 card.videoDirection={prompt:result.promptTemplate};
 assert.equal(plan().args.prompt,result.args.prompt);
 delete card.videoDirection;
 // The mandatory landing has priority when there is only one guide slot left.
 card.visual.references=Array.from({length:7},(_,i)=>{
   const file='shelf-'+i+'.png';
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=0x00aa0'+i+':s=16x16','-frames:v','1',path.join(dir,file)]);
   return {id:'shelf-'+i,role:'prop',use:'video',path:file,purpose:'Keep the shelf.'};
 });
 assert.throws(plan,/bind the video prop reference/);
 registerSetProps(f,card,dir,refresh);
 const tight=plan();
 assert.ok(tight.args.references.some(r=>r.id==='s0001-guide-3'));
 assert.ok(!tight.args.references.some(r=>r.id==='s0001-guide-2'));
 assert.ok(tight.args.prompt.includes(moments[1].visible));
});

test('a v2 stored prompt names the current poses exactly once and keeps the opening size', async t => {
 const {scene,card,pics,plan,moments,refresh}=await ballShot(t);
 for(const size of ['ms','cu','ws','fs']) {
   card.shot.size=size;
   refresh();
   const original=plan();
   card.videoDirection={prompt:original.promptTemplate};
   assert.equal(plan().args.prompt,original.args.prompt);
   delete card.videoDirection;
 }
 card.videoDirection={prompt:'Begin with {s0001-guide-3.image}, then show {s0001-guide-2.image}, and finish on {s0001.image}.'};
 assert.throws(plan,/moment_order/);
 for(const order of ['Begin with {s0001-guide-3.image}.','Use {s0001-guide-3.image} first.',
   'First, show {s0001-guide-2.image}.','End on {s0001-guide-2.image}.','Use {s0001.image} as the closing pose.']) {
   card.videoDirection.prompt=order;
   assert.throws(plan,/moment_order/,order);
 }
 card.videoDirection.prompt='Use the three images in reverse order.';
 assert.throws(plan,/moment_order/);
 for (const timed of ['Frame 25 shows', 'Two seconds later, show', 'At second 3, show']) {
   card.videoDirection.prompt=timed+' {s0001-guide-2.image}.';
   assert.throws(plan,/moment_clock/);
 }
 delete card.videoDirection;
 for (const timed of ['At frame 36 show the pose from the second picture.', 'Use the second guide at two seconds.', 'Frame 12 shows the result.']) {
   for (const field of ['action','after']) {
     const prior=card.shot.videoDesign[field];
     card.shot.videoDesign[field]=timed;
     assert.throws(plan,/moment_clock/,field+' '+timed);
     if(prior)card.shot.videoDesign[field]=prior;
     else delete card.shot.videoDesign[field];
   }
 }
 card.videoDirection={prompt:plan().promptTemplate};
 moments[1].visible=pics[1].picture=scene.pictureBeats[1].opening='The ball touches the red line.';
 refresh();
 assert.throws(plan,/moment_prompt_stale/);
 delete card.videoDirection;
 const revised=plan();
 assert.equal(revised.args.prompt.match(/Follow these states/g).length,1);
 assert.ok(revised.args.prompt.includes(moments[1].visible));
 assert.ok(!revised.args.prompt.includes('white line'));
});

test('a v2 continuous shot binds its ordered poses to one H3 request and checks what actually goes out', async t => {
 const {f,card,pics,plan,dir,moments,refresh}=await ballShot(t);
 const ok=plan();
 assert.deepEqual(ok.shotIds,[card.id]);
 assert.equal(ok.args.references.length,3);
 assert.deepEqual(ok.requiredPictures.flatMap(p=>p.momentIds),['m0','m1','m2']);
 assert.deepEqual(ok.actionReferenceCoverage.shots.map(p=>[p.shotId,p.phase,p.fileInRequest]),
   ['start','change','reaction'].map(phase=>[card.id,phase,true]));
 const order=ok.requiredPictures.map(p=>ok.args.prompt.lastIndexOf('{'+p.promptKey+'}'));
 assert.ok(order[0]>=0 && order[0]<order[1] && order[1]<order[2]);
 assert.ok(ok.args.prompt.includes(moments[1].visible));
 assert.doesNotMatch(ok.args.prompt,/\[Shot 2\]/);
 assert.equal(ok.args.shots[0].frames,124);
 card.duration=14;
 assert.equal(plan().args.shots[0].frames,345);
 const paced=seconds=>planVideo({episode:f.episode,sceneNo:1,part:card.id,requestId:'custom',maxCostUsd:2,args:{pacing:{seconds}}},false);
 assert.throws(()=>paced(5.5),/shot_time_short/);
 assert.throws(()=>paced(14.2),/shot_over_14s/);
 assert.equal(paced(14).args.shots[0].frames,345);
 card.duration=337/24;
 assert.throws(plan,/shot_over_14s/);
 card.duration=1.75;
 const state=moments[1].visible;
 for(const [visible,reason] of [
   ['Frame 25. The ball hits the line.',/moment_clock/],['At t=2.0s the ball hits the line.',/moment_clock/],
   ['The ball hits the line on frame 10.',/moment_clock/],['Intercut with the audience in the stands.',/shot_setup_change/],
   ['A reverse angle reveals the crowd.',/shot_setup_change/]]) {
   moments[1].visible=pics[1].picture=visible;
   refresh();
   assert.throws(plan,reason,visible);
 }
 moments[1].visible=pics[1].picture=state;
 refresh();
 const middle=pics[1].path;
 delete pics[1].path;
 assert.throws(plan,/moment_image_missing/);
 pics[1].path='opening.png';
 assert.throws(plan,/action_picture_duplicate/);
 pics[1].path=middle;
 moments[1].visible=pics[1].picture='The ball hits a red line.';
 assert.throws(plan,/moment_image_stale/);
 moments[1].visible=pics[1].picture='From a second camera across the street, show the ball through the window.';
 refresh();
 assert.throws(plan,/shot_setup_change/);
 moments[1].visible=pics[1].picture='The ball touches the white line.';
 refresh();
 const note=ok.args.prompt.split('Follow these states in order without cuts: ')[1].split('\n')[0];
 assert.doesNotMatch(note,/\d+\s*(?:s\b|seconds|frames|초)|\d+:\d+/);
 for (const command of ['The ball bounces. Smash cut to the crowd.', 'Then cut directly. Show the crowd.',
   'The camera cuts from the ball to a new view of the dog.', 'Then crossfade to a close-up of the dog.',
   'Then change the camera angle to the right side.', 'Camera B takes over.', 'A new shot shows the coach.',
   'Switch directly to the second camera on the door.', 'The view instantly switches to the street.',
   'Fade out. Fade in on another camera.', 'The camera now switches directly to a wide shot.',
   'Switch to camera two.', 'Switch back to camera B.', 'Camera three takes over.', 'Switch to the other camera.',
   'Cut on his nod to the guest.', 'Cut at the door slam to a reaction.',
   'Cut on action, showing the spectator.', 'Then we see Shot 2: the fans cheer.', 'Cut as she turns.',
   'Cut here. The crowd cheers.', 'Cut briefly away to the audience cheering.', 'Wipe to the crowd.',
   'A cut takes us to a detail of the key.', 'Cut — we are outside.', 'An edit brings the crowd into view.',
   'She exits. Straight cut. Outside the guest waves.', 'They leave. Switch to a high-angle shot of the street.',
   'Abrupt edit to an overhead angle.', 'Cutaway: A crowd waves.']) {
   card.videoDirection={prompt:command};
   assert.throws(plan,/shot_setup_change/);
   delete card.videoDirection;
   card.shot.videoDesign.after=command;
   assert.throws(plan,/shot_setup_change/);
   delete card.shot.videoDesign.after;
 }
 card.visual.locationFrame={headed:[]};
 Object.assign(pics[0],{visibleSubjects:[]});
 Object.assign(pics[1],{visibleSubjects:['guest','ball']});
 card.visual.character=['guest'];
 refresh();
 const entry=plan();
 assert.match(entry.args.prompt,/appearance: guest \(\{s0001-guide-2.image\}\)/);
 assert.doesNotMatch(entry.args.prompt,/nobody else enters/);
 card.videoDirection={prompt:entry.args.prompt};
 assert.equal(plan().args.prompt,entry.args.prompt);
 delete card.videoDirection;
 // The region alone identifies the actor even without a repeated subject list.
 pics[1].visibleSubjects=['ball'];
 pics[1].visibleRegions=[{actor:'guest',part:'face'}];
 refresh();
 const reveal=plan();
 assert.match(reveal.args.prompt,/appearance: guest \(\{s0001-guide-2.image\}\)/);
 assert.doesNotMatch(numbered(reveal),/nobody else enters|no face in/);
 delete pics[1].visibleRegions;
 delete card.visual.character;
 delete card.visual.locationFrame;
 delete pics[0].visibleSubjects;
 delete pics[1].visibleSubjects;
 refresh();
 const reaction=path.join(dir,pics[2].path), saved=fs.readFileSync(reaction);
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=blue:s=16x16','-frames:v','1','-compression_level','0',reaction]);
 pics[2].sha256=digest(fs.readFileSync(reaction));
 assert.notEqual(pics[2].sha256,pics[1].sha256);
 assert.throws(plan,/action_picture_duplicate/);
 fs.writeFileSync(reaction,saved);
 pics[2].sha256=digest(saved);
 const extra=Array.from({length:7},(_,i)=>{
   const file='light-'+i+'.png';
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=0x00aa0'+i+':s=16x16','-frames:v','1',path.join(dir,file)]);
   return {id:'lamp-'+i,role:'prop',use:'video',path:file,purpose:'Keep the blue lamp.'};
 });
 card.visual.references=extra;
 registerSetProps(f,card,dir,refresh);
 assert.throws(plan,/shot_capacity_exceeded/);
 delete card.visual.references;
 delete card.visual.props;
 delete f.board.SB_DOC;
 refresh();
 fs.copyFileSync(path.join(dir,extra[0].path),path.join(dir,middle));
 assert.throws(plan,/moment_image_stale/);
});

test('H3 guide selection rejects ambiguous slots and counts selected stills alongside local poses', async t => {
 const {f,card,moments,pics,dir}=await ballShot(t);
 const {compositionPreview,shotComposition}=await import('../dist/shot-composition.js');
 const {guideCoverage}=require('../../skills/storyboard/references/guide-frames.js');
 moments[1].pictureNeed='optional';
 pics[1].required=false;
 moments[2].referenceUse='pose';
 f.board.STORY.actionPolicyVersion=1;
 card.videoDirection={actionGuides:['opening','guide-2']};
 const preview=()=>compositionPreview(f.board,'a'.repeat(64),1);
 assert.equal(preview().groups[0].requiredImages,3);
 assert.equal(guideCoverage(f.board,dir).parts[0].target,3);
 pics[2].id='guide-2';
 assert.throws(()=>shotComposition().resolveActionGuides(card),/action_picture_duplicate/);
 assert.ok(preview().findings.some(issue=>issue.code==='action_picture_duplicate'));
});

test('H3 sends contact pictures and camera anchors by default and preserves explicit actionGuides', async t => {
 const {guideImageBasis} = await import('../dist/shot-image-basis.js');
 const {shotComposition,compositionPreview} = await import('../dist/shot-composition.js');
 const f=await pinnedSpeakerScene(t,'reference',['hero','rival'],
   {engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},undefined,1,{engine:'none'});
 const dir=path.join(f.episode,'storyboard');
 const paint=(rel,color)=>{
   const full=path.join(dir,rel);
   fs.mkdirSync(path.dirname(full),{recursive:true});
   execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color='+color+':s=32x32','-frames:v','1',full]);
   return full;
 };
 const beatSpecs=[
   ['e1-start','clash','start','Hero lunges low toward the stone pillar.','Rival pivots into high guard.'],
   ['e1-change','clash','change','Hero blade strikes rival vambrace in a burst of sparks.','Rival forearm buckles backward.'],
   ['e1-reaction','clash','reaction','Rival slides back half a step across the flagstones.','Hero torque carries the blade down.'],
   ['e2-start','counter','start','Rival drives a counter-slash off the back foot.','Hero raises the crossguard to meet it.'],
   ['e2-change','counter','change','Rival edge locks against hero crossguard at chest height.','Hero boots skid on the wet stone.'],
   ['e2-reaction','counter','reaction','Hero breaks the lock and spins clear into low guard as dust billows.','Rival holds the pillar line.'],
 ];
 const [scene]=f.board.STRUCTURE.scenes;
 Object.assign(f.board.STRUCTURE,{version:'structure-v1',sequences:[{id:'duel',title:'Courtyard duel',scenes:[1]}]});
 delete scene.frames;
 delete scene.videoDirection.referenceContinuity;
 Object.assign(scene,{
   place:'Courtyard',time:'Dusk',event:'Hero and rival trade two blade exchanges.',summary:'Two rapid exchanges around the pillar.',
   speakers:[],
   pictureBeats:beatSpecs.map(([key,exchange,phase,opening])=>({key,summary:opening,opening,setupId:'courtyard',action:{exchange,phase}})),
   videoDirection:{stagedAction:true,actionKind:'directed',openingPositions:[],fps:24,emotion:'Fierce courtyard duel.'},
 });
 const moments=beatSpecs.map(([beatKey,,,visible,response],i)=>({
   id:'m'+(i+1),beatKey,visible,pictureNeed:i?'required':'opening',
   actionCue:i%3===2?{consequence:response}:{response},
 }));
 const card={
   id:'s0001',type:'points',scene:1,duration:8,narration:[],referenceImage:'images/duel-1.png',
   boundaryBefore:{kind:'scene_start',reason:'Keep both exchanges on one uninterrupted 8s arc.'},
   shot:{
     size:'ws',angle:'eye',depth:{mode:'deep',planes:['fighters','pillar']},feel:'Pressure',info:'Both fighters trade initiative around the pillar.',why:'Keep footwork and blade distance legible.',
     cameraWork:{technique:'camera.arc',cue:'Sparks fly on the first parry.',target:'Both fighters',
       path:'Arc clockwise past the stone pillar as they circle.',end:'Hero crouched low on the left and rival holding by the pillar.'},
     videoDesign:{before:moments[0].visible,action:'Hero and rival trade two continuous sword exchanges around the pillar.',after:moments[5].visible},
   },
   visual:{character:['hero','rival'],video:{openingPositions:[]}},
   moments,
 };
 const rows=card.visual.guideFrames=shotComposition().guides(card);
 rows[0].cameraAnchor='start';
 rows.splice(3,0,{id:'cam-via',triggers:['angle'],cameraAnchor:'via',required:true,picture:'Arc midpoint passing the stone pillar between exchanges.'});
 rows[6].cameraAnchor='end';
 assert.equal(rows.length,7);
 const colors=['0x112233','0x224466','0x336699','0x4488aa','0x55aa77','0x887744','0xaa4433'];
 f.board.STORY={version:'story-v2',authoring:'story-first',shotVideoVersion:2,shotBoundaryVersion:1,actionDecisionVersion:1,actionPolicyVersion:1,language:'en',title:'Duel'};
 f.board.SCENES=[card];
 const refresh=()=>{
   rows.forEach((row,i)=>{
     row.path=i===0?card.referenceImage:'images/duel-'+(i+1)+'.png';
     const full=path.join(dir,row.path);
     if(!fs.existsSync(full)) paint(row.path,colors[i]);
     row.sha256=digest(fs.readFileSync(full));
     row.basis=guideImageBasis(card,row,f.board);
   });
 };
 refresh();
 const plan=(reqId='duel-plan')=>{ f.save(); return planVideo({episode:f.episode,sceneNo:1,part:card.id,requestId:reqId,maxCostUsd:2},false); };

 // Each exchange contributes its contact picture even when authored as a pose.
 for (const m of moments.slice(1,-1)) m.referenceUse='pose';
 rows[2].id='guide-2';
 refresh();
 const defaultPlan=plan('duel-default');
 assert.equal(defaultPlan.args.shots.length,1);
 assert.equal(defaultPlan.args.shots[0].frames,192);
 assert.equal(defaultPlan.sceneDurationSeconds,8);
 assert.deepEqual(defaultPlan.args.cast.map(c=>c.id),['hero','rival']);
 assert.deepEqual(defaultPlan.args.references.map(r=>r.id),['s0001','s0001-guide-2','s0001-guide-4','s0001-guide-6','s0001-guide-7']);
 assert.deepEqual(defaultPlan.guideFrameInputs.map(g=>g.status),['in_request','in_request','board_only','in_request','board_only','in_request','in_request']);
 assert.deepEqual(defaultPlan.actionReferenceCoverage.shots.map(s=>[s.momentId,s.fileInRequest]),
   [['m1',true],['m2',true],['m3',false],['m4',false],['m5',true],['m6',true]]);
 let prevAt=-1;
 for(const [,,,visible] of beatSpecs) {
   const at=defaultPlan.sceneRequest.prompt.indexOf(visible);
   assert.ok(at>prevAt,'missing ordered beat in default prompt: '+visible);
   prevAt=at;
 }

 delete rows[2].id;
 refresh();
 // A partial selection still discloses each unsubmitted pose for approval.
 card.videoDirection={actionGuides:['opening','guide-2','cam-via','images/duel-7.png']};
 const partial=plan('duel-partial');
 assert.deepEqual(partial.actionReferenceCoverage.shots.filter(s=>s.delivery==='local_pose_only').map(s=>s.momentId),['m3','m4','m5']);
 assert.deepEqual(partial.args.references.map(r=>r.id),['s0001','s0001-guide-2','s0001-guide-4','s0001-guide-7']);

 // 2. Opt-in via actionGuides sends all seven expressly selected production stills in order alongside the two cast faces (2 + 7 = 9).
 for (const m of moments.slice(1,-1)) delete m.referenceUse;
 refresh();
 assert.throws(()=>plan('duel-omitted-composition'),/moment_image_unbound/);
 const sevenGuides=['opening','m2','m3','cam-via','m4','m5','m6'];
 card.videoDirection={actionGuides:sevenGuides};
 assert.equal(compositionPreview(f.board,'a'.repeat(64),1).status,'ready');
 const opted=plan('duel-opted');
 assert.equal(opted.args.shots.length,1);
 assert.equal(opted.args.shots[0].frames,192);
 assert.equal(opted.args.cast.reduce((n,c)=>n+c.images.length,0),2);
 assert.deepEqual(opted.args.references.map(r=>r.id),
   ['s0001','s0001-guide-2','s0001-guide-3','s0001-guide-4','s0001-guide-5','s0001-guide-6','s0001-guide-7']);
 assert.deepEqual(opted.args.references.map(r=>path.basename(r.imagePath)),
   ['duel-1.png','duel-2.png','duel-3.png','duel-4.png','duel-5.png','duel-6.png','duel-7.png']);
 assert.deepEqual(opted.guideFrameInputs.map(g=>g.status),Array(7).fill('in_request'));
 assert.deepEqual(opted.requiredPictures.map(p=>p.role),
   ['opening','guide-2','guide-3','camera-via-4','guide-5','guide-6','camera-end-7']);
 assert.equal(opted.actionReferenceCoverage.distinctInputPictures,9);
 assert.deepEqual(opted.actionReferenceCoverage.exchanges.map(e=>[e.exchange,e.shots.map(s=>s.phase)]),
   [['clash',['start','change','reaction']],['counter',['start','change','reaction']]]);
 assert.ok(opted.actionReferenceCoverage.shots.every(s=>s.fileInRequest));

 const wirePrompt=opted.sceneRequest.prompt;
 assert.match(wirePrompt,/One uninterrupted camera move: start <Picture 3>, via <Picture 6>, end <Picture 9>\./);
 const statesLine=wirePrompt.split('Keep one uninterrupted shot. Follow these states in order without cuts: ')[1].split('\n')[0];
 assert.doesNotMatch(statesLine,/\d+\s*(?:s\b|sec|seconds|frames|초)|\d+:\d+/);
 const expectedMomentPictures=['<Picture 3>','<Picture 4>','<Picture 5>','<Picture 7>','<Picture 8>','<Picture 9>'];
 let cursor=-1;
 expectedMomentPictures.forEach((pic,i)=>{
   const clause=(i?'Then ':'Open on ')+pic+' '+beatSpecs[i][3];
   const at=statesLine.indexOf(clause);
   assert.ok(at>cursor,'expected ordered binding: '+clause+' in '+statesLine);
   cursor=at;
 });

 // 3. Subset opt-in keeps an unselected 8th board guide local (board_only) while still enforcing an expressly selected optional guide.
 paint('images/duel-m3b.png','0x6633aa');
 moments.splice(3,0,{id:'m3b',beatKey:'e1-reaction',visible:'Hero adjusts grip behind the pillar.',pictureNeed:'optional'});
 rows.splice(4,0,{id:'m3b',momentIds:['m3b'],triggers:['continuity'],required:false,picture:'Hero adjusts grip behind the pillar.',
   path:'images/duel-m3b.png',sha256:digest(fs.readFileSync(path.join(dir,'images/duel-m3b.png')))});
 rows.forEach(row=>{ if(row.path) row.basis=guideImageBasis(card,row,f.board); });
 const subsetPlan=plan('duel-subset');
 assert.equal(subsetPlan.args.references.length,7);
 assert.deepEqual(subsetPlan.guideFrameInputs.map(g=>g.status),
   ['in_request','in_request','in_request','in_request','board_only','in_request','in_request','in_request']);
 assert.match(subsetPlan.sceneRequest.prompt,/Then Hero adjusts grip behind the pillar\. Then <Picture 7>/);
 // Selecting that optional guide without a file is refused (never silently omitted).
 delete rows[4].path;
 card.visual.character=['hero'];
 rows.forEach(row=>{ if(row.path) row.basis=guideImageBasis(card,row,f.board); });
 card.videoDirection={actionGuides:['opening','m2','m3','cam-via','m3b','m4','m5','m6']};
 assert.throws(()=>plan('duel-optional-missing'),/moment_image_missing/);
 card.visual.character=['hero','rival'];
 moments.splice(3,1);
 rows.splice(4,1);
 card.videoDirection={actionGuides:sevenGuides};
 refresh();

 // 4. Clear refusals before submission: missing selector, missing file, bad order, missing camera anchor, duplicate, previz/proxy, over-cap.
 card.videoDirection={actionGuides:['opening','no-such-guide']};
 assert.throws(()=>plan('duel-missing-id'),/action_guide_missing/);

 card.videoDirection={actionGuides:['m2','opening','m3','cam-via','m4','m5','m6']};
 assert.throws(()=>plan('duel-no-open'),/moment_order/);

 card.videoDirection={actionGuides:['opening','m3','m2','cam-via','m4','m5','m6']};
 assert.throws(()=>plan('duel-disordered'),/moment_order/);

 card.videoDirection={actionGuides:['opening','m2','m3','m4','m5','m6']};
 assert.throws(()=>plan('duel-missing-via'),/scene_camera_anchor_unbound/);

 card.videoDirection={actionGuides:['opening','m2','m2','cam-via','m4','m5','m6']};
 assert.throws(()=>plan('duel-dup-id'),/action_picture_duplicate/);

 card.videoDirection={actionGuides:sevenGuides};
 const g5File=path.join(dir,rows[4].path), g5Saved=fs.readFileSync(g5File);
 fs.rmSync(g5File);
 assert.throws(()=>plan('duel-missing-file'),/moment_image_missing/);

 // Duplicate decoded pixels across two distinct files are refused.
 execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color='+colors[1]+':s=32x32','-frames:v','1','-compression_level','0',g5File]);
 rows[4].sha256=digest(fs.readFileSync(g5File));
 assert.throws(()=>plan('duel-dup-pixels'),/action_picture_duplicate/);
 fs.writeFileSync(g5File,g5Saved);
 rows[4].sha256=digest(g5Saved);

 // Blender stagingPreview / previz proxy stills are refused in actionGuides.
 const proxyFile=paint('previz/proxy-via.png','0xabcdef');
 const proxySha=digest(fs.readFileSync(proxyFile));
 const oldViaPath=rows[3].path, oldViaSha=rows[3].sha256;
 rows[3].path='previz/proxy-via.png';
 rows[3].sha256=proxySha;
 assert.throws(()=>plan('duel-previz-path'),/previz_local_only/);
 rows[3].path=oldViaPath;
 rows[3].sha256=oldViaSha;
 card.visual.stagingPreview={start:{path:'staging/start.png',sha256:'1'.repeat(64)},middle:{path:'staging/mid.png',sha256:'2'.repeat(64)},
   end:{path:'staging/end.png',sha256:'3'.repeat(64)},waypoints:{4:{path:'staging/via.png',sha256:oldViaSha}}};
 assert.throws(()=>plan('duel-staging-proxy'),/previz_local_only/);
 delete card.visual.stagingPreview;
 card.visual.video.previz={renderer:'blender',firstFrame:'locations/old/start.png',locationBinding:{frameSha256:oldViaSha}};
 assert.throws(()=>plan('duel-legacy-previz-copy'),/previz_local_only/);
 delete card.visual.video.previz;
 const {reviewStills}=require('../../skills/_shared/video-selection.js');
 const legacy={renderer:'blender',frames:{end:{path:'locations/old/end.png',sha256:oldViaSha}}};
 assert.ok(reviewStills({SCENES:[{visual:{location:legacy}}]},dir)(oldViaPath,oldViaSha));

 // Exceeding H3's 9-picture cap (2 cast + 1 prop + 7 selected guides = 10, or 2 cast + 8 selected guides = 10) is refused rather than silently omitting a guide.
 paint('prop-banner.png','0x991144');
 card.visual.references=[{id:'war-banner',role:'prop',use:'video',path:'prop-banner.png',purpose:'Keep the torn banner.'}];
 card.visual.props=['war-banner'];
 f.board.SB_DOC={...f.board.SB_DOC,props:[{id:'war-banner',imageUrl:'prop-banner.png',research:research(dir)}]};
 refresh();
 assert.throws(()=>plan('duel-over-cap'),/shot_capacity_exceeded/);
 delete card.visual.references;
 delete card.visual.props;
 moments.splice(3,0,{id:'m3b',beatKey:'e1-reaction',visible:'Hero adjusts grip behind the pillar.',pictureNeed:'optional'});
 rows.splice(4,0,{id:'m3b',momentIds:['m3b'],triggers:['continuity'],required:false,picture:'Hero adjusts grip behind the pillar.',
   path:'images/duel-m3b.png',sha256:digest(fs.readFileSync(path.join(dir,'images/duel-m3b.png')))});
 rows.forEach(row=>{ if(row.path) row.basis=guideImageBasis(card,row,f.board); });
 card.videoDirection={actionGuides:['opening','m2','m3','cam-via','m3b','m4','m5','m6']};
 assert.throws(()=>plan('duel-8-guides-over-cap'),/shot_capacity_exceeded/);
});

test('an action exchange sends its start, change and reaction pictures with their phase sentences, or the plan is refused', async t => {
 const f=fixture(t,{operation:'reference',engine:'astra-genai',model:'minimax-h3',resolution:'544x960'}), dir=path.join(f.episode,'storyboard');
 const paint=(file,color)=>execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color='+color+':s=16x16','-frames:v','1',path.join(dir,file+'.png')]);
 for (const [file,color] of [['wind','red'],['land','blue'],['fall','white'],['table','yellow']]) paint(file,color);
 // The reaction takes two views: the body falling, then the table it lands on.
 const beats=[['wind','start','The orange robot draws its arm back.'],['land','change','The orange arm meets the blue chest plate.'],
   ['fall','reaction','The blue robot tips backward.'],['table','reaction','The blue robot lies across the table.']]
   .map(([key,phase,opening])=>({key,summary:key,opening,action:{exchange:'strike',phase}}));
 const direction={stagedAction:true,openingPositions:[],emotion:'A sudden blow.',
   referenceContinuity:{opening:'The robots face each other.',bridge:'The arm swings across.',closing:'The blue robot lies on the table.',groups:[{throughCard:4,action:'One blow lands.'}]}};
 const scene={no:1,speakers:[],frames:{start:'wind.png'},pictureBeats:beats,videoDirection:direction};
 f.board.STRUCTURE={scenes:[scene]};
 f.board.SCENES=beats.map((beat,i)=>({id:'s'+(i+1),scene:1,duration:2,narration:[],pictureBeat:beat.key,referenceImage:beat.key+'.png',
   shot:{size:'wide',angle:'eye'},visual:{action:['The arm swings.','The blow lands.','The robot falls.','The table shakes.'][i]}}));
 // shot_image records what each picture was drawn from; these cards carry that record for the current phases.
 const record=card=>{ card.pictureSources={shot_reference:{image:card.referenceImage,opening:beats.find(beat=>beat.key===card.pictureBeat).opening,
   basis:startImageBasis(card,f.board.FORMAT,sceneImageDirection(f.board,card))}}; };
 const [start,change,reaction]=f.board.SCENES;
 f.board.SCENES.forEach(record); f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'strike',maxCostUsd:2};
 const plan=planVideo(input,false);
 const words=['as the move begins, before any contact','on the instant of contact','after the contact, on its visible result','after the contact, on its visible result'];
 const paragraphs=plan.args.prompt.split(/\[Shot \d\]/).slice(1);
 words.forEach((phrase,i)=>assert.ok(paragraphs[i].includes('This shot opens '+phrase),phrase));
 assert.match(paragraphs[0],/last instant before contact/);
 assert.match(paragraphs[1],/from contact into the immediate response/);
 const oldPrompt=plan.args.prompt.replace('Show the motion up to the last instant before contact, then cut.\n','')
   .replace('Carry the motion forward from contact into the immediate response.\n','');
 assert.notEqual(oldPrompt,plan.args.prompt);
 const lockDir=path.join(f.episode,'.work/video-routing/scene-prompts','1');
 const oldLock=path.join(lockDir,plan.contextRevision+(plan.voiceContinuity?'.voice-v2':'')+'.h3-music-off-v5.camera-path-v1.reference-roles-v1.cast-v1');
 fs.mkdirSync(lockDir,{recursive:true});
 fs.writeFileSync(oldLock,digest(JSON.stringify(oldPrompt)));
 assert.equal(planVideo(input,true).args.prompt,plan.args.prompt);
 assert.equal(fs.readFileSync(oldLock,'utf8'),digest(JSON.stringify(oldPrompt)));
 assert.equal(fs.readFileSync(oldLock+'.action-cut-v1.h3-framing-v2','utf8'),digest(JSON.stringify(plan.args.prompt)));
 assert.ok(!plan.directionWarnings.some(line=>/^action_(cut_replay|framing_conflict)/.test(line)));
 assert.deepEqual(plan.actionReferenceCoverage.shots.map(row=>[row.phase,row.fileInRequest]),[['start',true],['change',true],['reaction',true],['reaction',true]]);
 assert.deepEqual(plan.actionReferenceCoverage.exchanges,[{exchange:'strike',shots:['start','change','reaction','reaction'].map((phase,i)=>({shotId:'s'+(i+1),phase,beat:beats[i].key}))}]);
 for (const file of ['wind','land','fall','table']) assert.ok([...plan.args.references,...plan.args.cast.flatMap(member=>member.images)].some(ref=>path.basename(ref.imagePath)===file+'.png'),file);
 const refused=(pattern,change,undo)=>{ change(); f.save(); assert.throws(()=>planVideo(input,false),pattern); undo(); f.save(); };
 // A phase with no card, an attached picture, a picture older than its phase and one picture for two phases.
 refused(/action_shot_missing.*strike reaction \(fall\)/,()=>{ delete reaction.pictureBeat; },()=>{ reaction.pictureBeat='fall'; });
 // A board with the version marker plans no take for a scene that has not said whether it stages action.
 refused(/action_decision_required: scene 1 has no stagedAction decision/,()=>{ f.board.STORY={...f.board.STORY,actionDecisionVersion:1}; delete direction.stagedAction; scene.pictureBeats=[]; },
   ()=>{ delete f.board.STORY.actionDecisionVersion; direction.stagedAction=true; scene.pictureBeats=beats; });
 // Shots reordered so the reaction cuts before the change are refused before the plan.
 const swap=()=>{ const cards=f.board.SCENES; [cards[1],cards[2]]=[cards[2],cards[1]]; };
 refused(/action_order: scene 1 s2 shows the change of the exchange "strike" after s3 shows its reaction/,swap,swap);
 refused(/action_picture_unrecorded: s2/,()=>{ delete change.pictureSources; },()=>record(change));
 refused(/action_picture_stale: s2/,()=>{ change.pictureSources.shot_reference.basis='0'.repeat(64); },()=>record(change));
 refused(/action_picture_stale: s3/,()=>{ beats[2].opening='The blue robot slides off the table.'; },()=>{ beats[2].opening='The blue robot tips backward.'; });
 refused(/action_picture_duplicate: s2 and s3/,()=>{ fs.copyFileSync(path.join(dir,'land.png'),path.join(dir,'fall.png')); },()=>paint('fall','white'));
 refused(/action_picture_duplicate: s2 and s3/,()=>{
   execFileSync('ffmpeg',['-y','-v','error','-i',path.join(dir,'land.png'),'-frames:v','1','-compression_level','0',path.join(dir,'fall.png')]);
   assert.notDeepEqual(fs.readFileSync(path.join(dir,'land.png')),fs.readFileSync(path.join(dir,'fall.png')));
 },()=>paint('fall','white'));
 // Review the submitted prose for both saved overrides and compiled card directions.
 const replay='Replay the very same button tap from its beginning.';
 const conflict='Show the horse ears at the bottom of the frame. Keep the bottom of that frame completely empty throughout the same shot.';
 direction.prompt=plan.args.prompt.replace('[Shot 3]','[Shot 3] '+conflict);
 f.save();
 assert.throws(()=>planVideo(input,false),/action_framing_conflict: s3/);
 direction.prompt=plan.args.prompt.replace('[Shot 2]','[Shot 2] '+replay);
 f.save();
 const savedWarnings=planVideo(input,false).directionWarnings;
 assert.ok(savedWarnings.some(line=>line.startsWith('action_cut_replay: s1 → s2')));
 delete direction.prompt;
 const original=change.visual.action;
 change.visual.action=replay; record(change); f.save();
 assert.ok(planVideo(input,false).directionWarnings.some(line=>line.startsWith('action_cut_replay: s1 → s2')));
 change.visual.action=original; record(change); f.save();
 // A stored prompt is sent as written, so it states each phase itself.
 const contact='This shot opens on the instant of contact, as its composition picture shows.';
 refused(/action_phase_unstated.*s2 opens on the change/,()=>{ direction.prompt=plan.args.prompt.replace(contact,''); },()=>{ delete direction.prompt; });
 refused(/action_picture_unnamed: s2 .*\{s2-composition\.image\}/,()=>{ direction.prompt=plan.args.prompt.replace('Use {s2-composition.image} as the composition guide for this shot.\n',''); },()=>{ delete direction.prompt; });
 // The sentence belongs to its own shot: said under shot 1, it leaves shot 2 unstated.
 refused(/action_phase_unstated.*Add this sentence to shot 2/,()=>{ direction.prompt=plan.args.prompt.replace(contact,'').replace('The arm swings.','The arm swings. '+contact); },()=>{ delete direction.prompt; });
 direction.prompt=plan.args.prompt; f.save();
 assert.equal(planVideo(input,false).args.prompt,plan.args.prompt);
 delete direction.prompt;
 // When the picture slots run out, the plan stops and names a seam that keeps the exchange whole.
 paint('look','green');
 f.board.SCENES.unshift({id:'s0',scene:1,duration:2,narration:[],referenceImage:'look.png',shot:{size:'wide',angle:'eye'},visual:{action:'The robots circle.'}});
 direction.referenceContinuity.groups=[{throughCard:5,action:'One blow lands.'}];
 scene.frames.start='look.png';
 start.visual.references=[];
 for (let i=0; i<5; i++) {
   paint('light-'+i,'0x00aa0'+i);
   start.visual.references.push({id:'light-'+i,role:'prop',use:'video',path:'light-'+i+'.png',purpose:'Keep this lamp design.'});
 }
 f.save();
 assert.throws(()=>planVideo(input,false),/action_image_unbound: s3 shows the reaction of the exchange "strike".*parts at s1,/);
 // That seam plans: part B carries the whole exchange. A seam inside the exchange is refused even on a board edited by hand.
 scene.parts=[{from:'s1',videoDirection:{referenceContinuity:{...direction.referenceContinuity,groups:[{throughCard:4,action:'One blow lands.'}]}}}];
 direction.referenceContinuity.groups=[{throughCard:1,action:'The robots circle.'}];
 f.save();
 assert.equal(planVideo({...input,part:'A'},false).actionReferenceCoverage.exchanges,undefined);
 const partB=planVideo({...input,part:'B'},false);
 assert.deepEqual(partB.actionReferenceCoverage.exchanges.map(row=>row.shots.map(shot=>shot.shotId)),[['s1','s2','s3','s4']]);
 assert.equal(partB.args.prompt.match(/This shot opens /g).length,4);
 scene.parts[0].from='s3'; f.save();
 assert.throws(()=>planVideo({...input,part:'B'},false),/scene_part_action_split: s3 .*s1 keeps it whole/);
 // The raise is the last step of this case: the board stays a shot-video board from here.
 await t.test('on a shot-video board each phase is its own call and still cannot share a picture with another phase', () => {
   Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
   for (const card of f.board.SCENES) {
     card.shot={...card.shot,cameraWork:{technique:'camera.static',reason:'The blow reads in a still frame.'},
       videoDesign:{before:'The robots face each other.',action:card.visual.action,after:'The pose settles.'}};
     if (card.pictureBeat) record(card);
   }
   f.save();
   const shot=id=>planVideo({episode:f.episode,sceneNo:1,part:id,requestId:'phase-'+id,maxCostUsd:2},false);
   assert.deepEqual(shot('s2').actionReferenceCoverage.shots.map(row=>[row.shotId,row.phase,row.fileInRequest]),[['s2','change',true]]);
   fs.copyFileSync(path.join(dir,'land.png'),path.join(dir,'fall.png')); f.save();
   assert.throws(()=>shot('s2'),/action_picture_duplicate: s2 and s3/);
   // A phase shot's call opens on its own start image: a stored frame does not stand in for a missing one.
   const phase=f.board.SCENES.find(card=>card.id==='s2');
   phase.visual={...phase.visual,frames:{mode:'first',start:phase.referenceImage}}; delete phase.referenceImage; f.save();
   assert.throws(()=>shot('s2'),/action_composition_required: prepare the opening or changed pose for s2 /);
 });
});

test('H3 binds each shot composition in its shot, keeps quoted prop words and never shortens an over-long board', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 const dir=path.join(f.episode,'storyboard'), direction=f.board.STRUCTURE.scenes[0].videoDirection;
 for (const id of ['look','door']) fs.copyFileSync(path.join(dir,'guest.png'),path.join(dir,id+'.png'));
 const composition=id=>[{id,path:id+'.png',role:'composition',use:'video',purpose:'The same doorway.'}];
 f.board.SCENES[1].visual.references=composition('look');
 f.board.SCENES.push({id:'s3',scene:1,duration:3,shot:{size:'ms',angle:'eye'},referenceImage:'guest.png',
   visual:{action:'They sit down together.',references:composition('door')}});
 direction.referenceContinuity.groups=[{throughCard:3,action:'The visitor returns.'}];
 direction.referenceContinuity.closing='She whispers "came" once more.';
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'take',maxCostUsd:0};
 f.board.SCENES[2].performance=[{kind:'action',text:'쪽지에 ‘신발 주인’이라고 쓴다.'}];
 f.save();
 const initial=planVideo(input,false);
 assert.ok(initial.directionWarnings.some(w=>w.startsWith('scene_quoted_words_omitted: s3')));
 assert.ok(initial.directionWarnings.some(w=>w.startsWith('scene_composition_differs: s3')));
 const [header,,second,third]=initial.args.prompt.split(/\[Shot \d\]/);
 assert.match(second,/Use \{look\.image\} as the composition guide for this shot\./);
 assert.doesNotMatch(header,/look\.image/);
 // The last shot opens on its scene composition; its own reference keeps the scene-level sentence.
 assert.equal(third.split('as the composition guide').length-1,1);
 assert.match(header,/\{door\.image\} provides the object reference/);
 // A quoted piece of a spoken line is a cue, not writing.
 assert.match(header,/text-free/);
 direction.referenceContinuity.closing='Both stand under a sign reading "어서 오세요".';
 // The stored prompt is sent as written. A stored prompt that drops an approved line refuses, since H3 takes the lines only from the prompt.
 direction.prompt='The sign reads "어서 오세요".';
 f.save();
 assert.throws(()=>planVideo(input,false),/scene_dialogue_mismatch/);
 delete direction.prompt; f.save();
 const composedPrompt=planVideo(input,false).args.prompt;
 direction.prompt='The camera slowly pushes in. The sign reads "어서 오세요".\n'+composedPrompt;
 f.save();
 const shown=planVideo(input,false);
 assert.ok(shown.args.prompt.startsWith('The camera slowly pushes in. The sign reads "어서 오세요".\n'));
 assert.equal(shown.promptGuidance.advice.some(a=>a.code==='scene_prompt_not_sent'),false);
 // 400 board frames do not fit one 345-frame request, however short the chosen take.
 for (const card of f.board.SCENES) card.duration=150/24;
 direction.h3Pacing={seconds:9,brief:'A reunion.'};
 f.save();
 assert.throws(()=>planVideo(input,false),/scene_duration_exceeded/);
 assert.equal(sceneVideoTiming(f.board,f.episode)[0].finding?.code,'scene_duration_exceeded');
});

test('stored H3 dialogue binds each on-screen turn to its submitted face and voice', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 const direction=f.board.STRUCTURE.scenes[0].videoDirection;
 f.board.SCENES[1].referenceImage='guest.png';
 direction.prompt='[Shot 1] {hero.voice} asks: "You came."\n[Shot 2] {guest.voice} replies: "I stayed."';
 f.board.SCENES[0].openingSound={description:'A bicycle bell rings.',atSeconds:.08};
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'speaker-links',maxCostUsd:0};
 const plan=planVideo(input,false);
 assert.throws(()=>planVideo({...input,args:{generateAudio:false}},false),/scene_(?:opening_sound|dialogue_audio)_required/);
 assert.match(plan.sceneRequest.prompt,/Opening sound for shot 1\. 0\.08 seconds after this shot opens: A bicycle bell rings\./);
 assert.match(plan.args.prompt,/shot 1, only hero \(\{hero.face\}\) speaks using \{hero.voice\}/);
 assert.match(plan.sceneRequest.prompt,/shot 2, only guest \(<Picture 2>\) speaks using <Audio 2>/);
 direction.prompt=direction.prompt.replace('{guest.voice} replies: ', '{hero.voice} replies:\n');
 f.save();
 assert.throws(()=>planVideo(input,false),/scene_dialogue_speaker/);
 delete direction.prompt;
 f.save();
 direction.prompt=planVideo(input,false).args.prompt;
 assert.equal(direction.prompt.match(/A bicycle bell rings\./g)?.length,1);
 f.board.SCENES[0].openingSound={description:'A coin drops.',atSeconds:.16};
 f.save();
 const revised=planVideo(input,false).sceneRequest.prompt;
 assert.doesNotMatch(revised,/bicycle bell/);
 assert.match(revised,/Opening sound for shot 1\. 0\.16 seconds after this shot opens: A coin drops\./);
 delete f.board.SCENES[0].openingSound;
 f.save();
 assert.doesNotMatch(planVideo(input,false).sceneRequest.prompt,/bicycle bell|coin drops/);
});

test('each part of a scene spends its own ten attempts and pins its own take key', async t => {
 const f=fixture(t,selection,{maxUsd:150});
 for (const card of f.board.SCENES) card.scene=1;
 f.board.STRUCTURE={scenes:[{no:1,parts:[{from:'s2'}]}]};
 f.save();
 const plan=(requestId,part)=>planVideo({episode:f.episode,sceneNo:1,part,requestId,operation:'image',args:{durationSeconds:8}});
 for (let attempt=1; attempt<=10; attempt++) await f.execute(plan('a'+attempt,'A'),async()=>result);
 await assert.rejects(f.execute(plan('a11','A'),async()=>assert.fail('eleventh attempt dispatched')),/video_attempt_limit: scene 1-A/);
 const b=plan('b1','B');
 assert.deepEqual([b.part,b.shotIds],['B',['s2']]);
 await f.execute(b,async()=>result);
 assert.equal(f.state().jobs.b1.status,'completed');
 approveVideo({episode:f.episode,planIds:[b.id],request:'Approve part B.'});
 const view=fs.readFileSync(path.join(f.episode,'storyboard/video-approvals.js'),'utf8');
 assert.match(view,/"1-B":\{"planId":"/);
 for (let attempt=2; attempt<=10; attempt++) await f.execute(plan('b'+attempt,'B'),async()=>result);
 await assert.rejects(f.execute(plan('b11','B'),async()=>assert.fail('eleventh attempt dispatched')),/video_attempt_limit: scene 1-B/);
});

test('a scene longer than one call keeps its number and plans one request per part', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest','third'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[150,150,150]);
 const scene=f.board.STRUCTURE.scenes[0];
 f.board.SCENES[1].referenceImage='guest.png';
 f.board.SCENES[2].referenceImage='third.png';
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'whole',args:{reserveUsd:0}};
 // 18.75 s of board in one 14.375 s request: the finding names where part B can start.
 const [whole]=sceneVideoTiming(f.board,f.episode);
 assert.equal(whole.finding?.code,'scene_duration_exceeded');
 assert.match(whole.finding.what,/B starts at s2 \(A 6\.25 s\), s3 \(A 12\.5 s\)/);
 assert.throws(()=>planVideo(input,false),/scene_duration_exceeded|scene_cast_exceeded/);
 scene.videoDirection.referenceContinuity.groups=[{throughCard:2,action:'The visitor returns.'}];
 scene.parts=[{from:'s3',videoDirection:{openingPositions:[{character:'third',images:[1],position:'At the window.'}],
   referenceContinuity:{opening:'The third guest waits at the window.',bridge:'She turns toward the door.',closing:'She faces the door.',groups:[{throughCard:1,action:'The third guest answers.'}]}}}];
 f.save();
 assert.throws(()=>planVideo(input,false),/scene_part_required/);
 const timing=sceneVideoTiming(f.board,f.episode);
 assert.deepEqual(timing.map(row=>[row.part,row.shotIds,row.finding?.code]),[['A',['s1','s2'],undefined],['B',['s3'],undefined]]);
 const a=planVideo({...input,requestId:'a',part:'A'},false), b=planVideo({...input,requestId:'b',part:'B'},false);
 assert.deepEqual([a.sceneNo,a.part,a.shotIds],[1,'A',['s1','s2']]);
 assert.deepEqual([b.sceneNo,b.part,b.shotIds],[1,'B',['s3']]);
 assert.deepEqual(b.args.cast.map(member=>member.id),['third']);
 // Without parts the same request is one call, with the plan id it had before parts existed.
 delete scene.parts; f.save();
 assert.throws(()=>planVideo({...input,part:'A'},false),/scene_part_unknown/);
});

test('candidate lineage survives revalidation; overview is local and output files cannot be reused',async t=>{
 const f=fixture(t);
 f.board.SCENES[0].visual.video.prompt='Open the door.';f.save();
 const options={episode:f.episode,sceneNo:1,operation:'image',args:{durationSeconds:8}};
 const unbound=planVideo({...options,purpose:'revision',requestId:'unbound'});
 assert.match(unbound.revisionComparisonUnavailable,/No matching baseline/);
 const first=planVideo({...options,requestId:'draft-a',purpose:'draft'});
 await f.execute(first,async(_tool,args)=>{fs.mkdirSync(args.outputPath,{recursive:true});fs.writeFileSync(path.join(args.outputPath,args.filename),'fixture');return result;});
 await videoStatus({episode:f.episode,action:'select_take',requestId:first.requestId,planId:first.id,mediaSha256:digest('fixture')});
 // A plan made before a selection retains its original approval identity.
 approveVideo({episode:f.episode,planIds:[unbound.id],request:'Use the previously planned revision.'});
 assert.equal(planVideo({...options,purpose:'revision',requestId:'pinned'},false).basedOnPlanId,first.id);
 f.board.SCENES[0].visual.video.prompt='Hold on the doorway.';f.save();
 const second=planVideo({episode:f.episode,sceneNo:1,requestId:'final-b',purpose:'final',basedOnRequestId:'draft-a',changeNote:'End on the doorway.',operation:'image',args:{durationSeconds:8}});
 assert.equal(second.basedOnPlanId,first.id);
 assert.match(second.revisionComparison.promptChanges.flatMap(change=>change.before).join(' '),/Open the door/);
 assert.match(second.revisionComparison.promptChanges.flatMap(change=>change.after).join(' '),/Hold on the doorway/);
 assert.deepEqual(second.revisionComparison.referenceChanges,[]);
 await f.execute(second,async()=>result);
 const report=await videoStatus({episode:f.episode});
 assert.equal(report.candidates.length,3);
 assert.equal(report.summary.completedShots,1);
 const candidate=report.candidates.find(c=>c.requestId==='final-b');
 assert.equal(candidate.purpose,'final');assert.ok(candidate.changes.includes('prompt'));
 assert.equal(candidate.status,'completed');assert.equal(candidate.review,'not_reviewed');
 assert.ok(candidate.finishedAt);assert.ok(candidate.startedAt);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:2,requestId:'wrong',basedOnRequestId:'draft-a',operation:'image',args:{}}),/video_parent_missing/);
 const conflict=f.plan('conflict',{filename:first.args.filename});
 await assert.rejects(f.execute(conflict,async()=>{assert.fail('must not dispatch');}),/video_output_conflict/);
 await assert.rejects(videoStatus({episode:f.episode,action:'refresh'}),/requestId is required/);
 assert.ok(fs.readFileSync(path.join(f.episode,'storyboard/video-production-data.js'),'utf8').startsWith('window.VIDEO_PRODUCTION = '));
});
// A second cast voice, heard on the phone, gives reference adapters a two-speaker scene.
function addPhoneReply(f, card, opening='opening.png') {
  const dir = path.join(f.episode, 'storyboard');
  const tts = {engine:'gemini',voiceId:'Puck',language:'en',speed:1};
  const voice = path.join(dir,'caller.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=750:duration=2',voice]);
  f.board.SB_DOC.characters.push({id:'caller',voiceOnly:true,tts,
    voiceReference:{path:voice,tts,sha256:digest(fs.readFileSync(voice))}});
  const lead = card.narration[0].speaker;
  card.scene=1;
  card.visual.action ??= 'The visitor opens the door.';
  card.duration ??= 5;
  f.board.SCENES.push({id:'reply',scene:1,duration:1,referenceImage:opening,
    shot:{size:'ms',angle:'eye'},visual:{action:'The visitor listens.'},
    narration:[{id:'reply',speaker:'caller',delivery:'off_screen',tts:'Yes.'}]});
  card.duration -= 1;
  card.shot ??= {size:'ms',angle:'eye'};
  card.visual.frames={mode:'reference',start:opening};
  f.board.STRUCTURE.scenes[0].frames={start:opening};
  f.board.STRUCTURE.scenes[0].videoDirection = {emotion:'A warm reply.',openingPositions:[
    {character:lead,images:[],position:'At the door.'},{character:'caller',images:[],position:'Off screen on the phone.'}]};
}

test('hosted reference video binds one or two voices and ends its image list with the opening', t => {
 const f=fixture(t,{engine:'minimax',model:'MiniMax-H3',resolution:'768P',operation:'reference'});
 const png=(name,size)=>{const file=path.join(f.episode,name);execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`color=c=gray:s=${size}`,'-frames:v','1',file]);return file;};
 png('face.png','32x32');png('place.png','64x36');png('start.png','64x36');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=d=3',path.join(f.episode,'hero.wav')]);
 f.board.SB_DOC={characters:[{id:'hero',name:'Hero',tts:{engine:'gemini',voiceId:'Kore',language:'en'},voiceReference:{path:'../hero.wav',imagePaths:['../face.png']}}]};
 f.board.SCENES[0]={id:'s1',narration:[{id:'l1',speaker:'hero',delivery:'on_screen',tts:'Hello there'}],visual:{frames:{mode:'reference',start:'../start.png'},
  references:[{id:'hero-face',path:'../face.png',role:'character',use:'both',purpose:'Hero face'},{id:'street',path:'../place.png',role:'background',scope:'scene',use:'both',purpose:'the street'}],video:{prompt:'Hero greets the viewer.'}}};
 f.board.SCENES[1]={id:'s2',visual:{frames:{mode:'first',start:'../start.png'},references:[],video:{prompt:'Hero walks on.'}}};const hero=f.board.SB_DOC.characters[0];
 Object.assign(hero.voiceReference,{tts:hero.tts,sha256:digest(fs.readFileSync(path.join(f.episode,'hero.wav')))});
 addPhoneReply(f,f.board.SCENES[0],'../start.png');
 f.save();
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'ref'});
 assert.equal(p.tool,'minimax_reference');
 assert.deepEqual(p.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','start.png','start.png']);
 assert.equal(p.args.ratio,'16:9');
 assert.deepEqual(p.args.referenceAudioPaths.map(file=>path.basename(file)),['hero.wav','caller.wav']);
 assert.match(p.args.prompt,/reference image 3 \(start/);
 assert.match(p.args.prompt,/hero \(reference image 1, reference audio 1\):/);
 assert.ok(p.quote.reserveUsd>0);
 assert.match(p.args.prompt,/"Hello there"/);
 assert.match(p.args.prompt,/"Yes\."/);
 f.board.SCENES.pop();
 f.board.STRUCTURE.scenes[0].videoDirection.openingPositions.pop();
 f.save();
 const solo=planVideo({episode:f.episode,sceneNo:1,requestId:'one-voice'});
 assert.equal(solo.tool,'minimax_reference');
 assert.deepEqual(solo.args.referenceAudioPaths,[path.join(f.episode,'hero.wav')]);
 assert.doesNotMatch(solo.args.prompt,/"Yes\."/);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:2,requestId:'forced',operation:'reference'}),/scene_speech_route/);
 const silent=planVideo({episode:f.episode,sceneNo:2,requestId:'silent'});
 assert.equal(silent.tool,'minimax_img2video');
 assert.match(silent.args.prompt,/No speech/);
 assert.equal(path.basename(silent.args.sourceImagePath),'start.png');
 assert.equal(silent.args.generateAudio,true);
 f.board.SCENES[1].visual.video.prompt='Hero walks on. Audio: silent';
 f.save();
 assert.equal(planVideo({episode:f.episode,sceneNo:2,requestId:'quiet'}).args.generateAudio,false);
});

test('a GenAI scene names each shot missing its direction and preserves ordered dialogue on a legacy single-shot board', async t => {
 const f = fixture(t, {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024',operation:'image'});
 const positions = [
  {character:'witness',images:[1],position:'standing at the near witness rail'},
  {character:'heir',images:[2],position:'seated at the far-right desk'},
 ];
 const direction = {openingPositions:positions,emotion:'The heir is angry. The witness feels ashamed.'};
 f.board.STRUCTURE = {version:'1',sequences:[{id:'q',scenes:[1]}],scenes:[{no:1,videoDirection:direction}]};
 const dir = path.join(f.episode,'storyboard');
 for (const name of ['opening','witness','heir'])
  fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64'));
 f.board.SB_DOC = {characters:positions.map(p=>({id:p.character,tts:{language:'ko',voiceId:'fixture'},voiceReference:{imagePaths:[p.character+'.png']}}))};
 const oldKey=config.astraGenaiApiKey;
 config.astraGenaiApiKey='fixture';
 t.after(()=>{config.astraGenaiApiKey=oldKey;});
 t.mock.method(globalThis,'fetch',async()=>Response.json({data:sceneCatalog}));
 await refreshGenaiVideoCatalog(true);
 for (const [index, person] of f.board.SB_DOC.characters.entries()) {
  person.voiceReference.path=path.join(dir,person.id+'.wav');
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','sine='+[450,800][index]+':duration=0.12',person.voiceReference.path]);
  Object.assign(person.voiceReference,{tts:person.tts,sha256:digest(fs.readFileSync(person.voiceReference.path))});
 }
 const words = ['왜 그랬어요?', '제가 찢었습니다.'];
 for (const [i,shot] of f.board.SCENES.entries()) {
  shot.scene=1; shot.duration=4+i; shot.visual.frames={mode:'first',start:'opening.png'};
  shot.visual.character=[positions[i].character];
  shot.visual.references=[{id:'p'+i,path:positions[i].character+'.png',use:'both',role:'character',purpose:'Face and clothing.'}];
  shot.narration=[{id:'l'+i,speaker:positions[1-i].character,tts:words[i],delivery:'on_screen',acting:{direction:'Walk over to the witness.',vocal:'Whisper the answer.'}}];
 }
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'whole-scene',args:{reserveUsd:0.1}};
 // Scene mode paces the cut and carries both voices; what it still needs is each shot's framing and action.
 assert.throws(()=>planVideo(input),error => {
   assert.equal(error.tool,'astra_genai_scene');
   assert.deepEqual(error.missing.map(m => [m.input,m.shotId,m.frame]), [['direction','s1',0],['direction','s2',96]]);
   for (const [i,card] of error.sceneRequest.shots.entries()) {
     const speaker = positions[1-i].character;
     assert.equal(card.dialogue[0].text,words[i]);
     assert.equal(card.dialogue[0].voice.path,path.join(dir,speaker+'.wav'));
   }
   return true;
 });
 delete f.board.STRUCTURE.scenes[0].videoDirection;
 f.save();
 assert.throws(()=>planVideo(input),error=>error.sceneRequest.cuts[0].frame===96 &&
   error.missing.some(m=>m.role==='scene_direction') && error.missing.some(m=>m.lineId==='l1'));
 // A failed preflight may disclose a fully composed prompt only after camera review.
 fs.rmSync(path.join(f.episode,'.work/scene-camera-reviews/1.json'));
 assert.throws(()=>planVideo(input,false), error => /camera_review_required/.test(error.message) && !error.sceneRequest);
 f.board.STRUCTURE.scenes[0].videoDirection=direction;
 f.save();
 assert.throws(()=>planVideo({...input,sceneNo:undefined,shotId:'s2'}),/sceneNo|shotId/);
 // The older single-camera board has one shot with both turns and both opening reference panels.
 const [first, second] = f.board.SCENES;
 first.duration += second.duration;
 first.narration.push(...second.narration);
 first.visual.character.push(...second.visual.character);
 first.visual.references.push(...second.visual.references);
 f.board.SCENES = [first];
 f.save();
 assert.throws(()=>planVideo(input),/shot_multiple_speakers/);
 first.narration[1].speaker=first.narration[0].speaker;
 f.save();
 const plan=planVideo(input);
 assert.deepEqual(plan.shotIds,['s1']);
 assert.equal(plan.sceneNo,1); assert.equal(plan.tool,'astra_genai_scene');
 assert.deepEqual(plan.args.shots.map(shot=>[shot.id,shot.frames,path.basename(shot.imagePath)]),[['s1',216,'opening.png']]);
 // Each speaker's picture carries their sample; the opening stays the background.
 assert.deepEqual(plan.args.cast.map(member=>[member.id,path.basename(member.voicePath)]),[['heir','heir.wav']]);
 assert.deepEqual(plan.args.references.map(ref=>[ref.role,path.basename(ref.imagePath)]),[['background','opening.png']]);
 const sent=numbered(plan);
 assert.ok(sent.startsWith('Opening frame'));
 assert.match(sent,/heir \(Image 1, Audio 1\): "왜 그랬어요\?"[\s\S]+heir \(Image 1, Audio 1\): "제가 찢었습니다\."/);
 assert.equal(sent.split(words[0]).length,2);
 assert.match(sent,/Whisper the answer/);
 assert.doesNotMatch(sent,/hard cut|camera holds|tripod|gets to his feet|walk over/i);
 assert.throws(()=>planVideo({...input,shotId:'s1'}),/shotId/);
 assert.throws(()=>planVideo({...input,args:{duration:3}}),/video_duration_short/);
 // The fixture's standing approval covers execution; a yes to this one plan is checked last.
 let calls=0;
 await f.execute(plan,async (tool,args)=>{
  calls++;
  assert.equal(tool,plan.tool); assert.equal(args.prompt,plan.args.prompt);
  assert.equal(args.cast[0].voicePath,path.join(dir,'heir.wav'));
  return result;
 });
 await assert.rejects(f.execute(plan,async()=>assert.fail('duplicate scene submission')), /ENOENT/);
 assert.equal(calls,1);
 first.performance=[{kind:'dialogue',group:2,character:first.narration[1].speaker},
   {kind:'action',text:'Touch the latch.'},{kind:'dialogue',group:1,character:first.narration[0].speaker}];
 f.save();
 const reordered=planVideo({...input,requestId:'reordered'},false);
 const prompt=reordered.args.prompt;
 assert.ok(prompt.indexOf(words[1])>=0 && prompt.indexOf(words[1])<prompt.indexOf(words[0]));
 assert.match(prompt,/Touch the latch/);
 f.board.STRUCTURE.scenes[0].directionDefaults={camera:'camera.static'};
 first.narration[0].acting={direction:'Stammer on the first syllable.',vocal:'Whisper the answer.',tags:['sighs']};
 f.save();
 const directed=planVideo({...input,requestId:'scene-direction'},false);
 assert.match(directed.args.prompt,/Stammer on the first syllable\. Whisper the answer\. sighs/);
 f.board.SCENES[0].narration[1].tts='다른 대사'; f.save();
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[plan.id],request:'old'}),/stale/);
 await assert.rejects(f.execute(plan,async()=>assert.fail('stale scene submitted')),/stale/);
 const current=planVideo({...input,requestId:'approved'});
 approveVideo({episode:f.episode,planIds:[current.id],request:'Approve this whole scene'});
});

test('the same managed call maps storyboard frames to the saved LTX or Veo deployment', async t => {
  const calls = [];
  const oldKey = config.astraGenaiApiKey, oldUrl = process.env.ASTRA_GENAI_URL;
  config.astraGenaiApiKey = 'fixture';
  process.env.ASTRA_GENAI_URL = 'http://gateway.fixture.invalid';
  t.after(() => {
    config.astraGenaiApiKey = oldKey;
    if (oldUrl === undefined) delete process.env.ASTRA_GENAI_URL;
    else process.env.ASTRA_GENAI_URL = oldUrl;
  });
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url));
    return Response.json({ voice_references: false });
  });
  const first = png;
  const last = execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=red:s=2x2','-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1']);
  const variants = [
    [{ engine:'veo', model:'veo-3.1-fast-generate-001', resolution:'720p' }, 'veo_img2video'],
    [{ engine:'ltx-api', model:'ltx-2-5-pro', resolution:'1280x720' }, 'ltx_api_img2video'],
    [{ engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'1792x1024' }, 'astra_genai_scene'],
  ];
  for (const [video, tool] of variants) {
    const f = fixture(t, video);
    const shot = f.board.SCENES[0];
    delete shot.visual.video;
    shot.scene = 1;
    shot.duration = 8;
    shot.visual.frames = {mode:'first_last', start:'first.png', end:'last.png'};
    shot.visual.video = {prompt:'An envelope opens.'};
    f.board.STRUCTURE = {scenes:[{no:1,videoDirection:{emotion:'Calm.',action:'Open the envelope.',openingPositions:[],fps:24}}]};
    for (const [file, bytes] of [['first.png',first], ['last.png',last]])
      fs.writeFileSync(path.join(f.episode,'storyboard',file),bytes);
    f.save();
    if (tool === 'astra_genai_scene') {
      // Scene mode opens each shot on one picture and has no slot for its ending: the plan names it by shot, role and frame.
      const paired = planVideo({episode:f.episode,sceneNo:1,requestId:'auto',args:{reserveUsd:0}},false);
      assert.equal(paired.tool, tool);
      assert.ok(paired.directionWarnings.some(warning => warning.startsWith('scene_picture_omitted: s1 end picture at frame 191')));
      delete f.board.STRUCTURE.scenes[0].videoDirection;
      shot.visual = {bg:'first.png',video:{prompt:'An envelope opens.'}};
      f.save();
      const lastFramePath = path.join(f.episode,'storyboard/last.png');
      assert.throws(() => planVideo({episode:f.episode,sceneNo:1,requestId:'legacy-pair',args:{lastFramePath,reserveUsd:0}},false),
        /scene_inputs_unsupported: astra_genai_scene takes no lastFramePath/);
      continue;
    }

    for (const scope of [{sceneNo:1}]) {
      if (scope.shotId) {
        delete f.board.STRUCTURE.scenes[0].videoDirection.fps;
        f.save();
      }
      const input = {episode:f.episode,...scope,requestId:'auto',maxCostUsd:3};
      const response = await ROUTES.video_plan(input);
      const plan = JSON.parse(response.content[0].text);
      assert.equal(plan.tool, tool);
      assert.equal(plan.sceneNo, scope.sceneNo);
      assert.equal(plan.args.model, video.model);
      assert.equal(plan.maxCostUsd, 3);
      const first64 = first.toString('base64'), last64 = last.toString('base64');
      if (tool === 'veo_img2video') {
        const {instances:[instance], parameters} = buildVeoBody(plan.args);
        assert.equal(instance.image.bytesBase64Encoded, first64);
        assert.equal(instance.lastFrame.bytesBase64Encoded, last64);
        assert.equal(parameters.durationSeconds, 8);
      } else {
        const wire = buildLtxApiBody(plan.args).body;
        assert.equal(wire.image_uri, 'data:image/png;base64,' + first64);
        assert.equal(wire.last_frame_uri, 'data:image/png;base64,' + last64);
        assert.equal(wire.duration, 8);
        assert.equal(wire.reserveUsd, undefined);
      }
      assert.throws(() => planVideo({...input,maxCostUsd:0}), /video_quote_exceeded/);
    }
    delete f.board.STRUCTURE.scenes[0].videoDirection;
    shot.visual = {bg:'first.png',video:{lastImagePath:'last.png',prompt:'An envelope opens.'}};
    f.save();
    const firstFile = path.join(f.episode, 'storyboard/first.png'), lastFile = path.join(f.episode, 'storyboard/last.png');
    const explicitFirst = {sourceImagePath:firstFile};
    const explicitLast = {lastImagePath:lastFile};
    for (const [opening, args] of [['first.png',explicitFirst], ['first.png',explicitLast]]) {
      shot.visual.bg = opening;
      f.save();
      const response = await ROUTES.video_plan({episode:f.episode,sceneNo:1,requestId:'legacy-pair',maxCostUsd:3,args});
      const plan = JSON.parse(response.content[0].text);
      if (video.engine === 'veo') {
        const {instances:[wire]} = buildVeoBody(plan.args);
        assert.equal(wire.image.bytesBase64Encoded, first.toString('base64'));
        assert.equal(wire.lastFrame.bytesBase64Encoded, last.toString('base64'));
      } else {
        const wire = buildLtxApiBody(plan.args).body;
        assert.equal(wire.image_uri, 'data:image/png;base64,' + first.toString('base64'));
        assert.equal(wire.last_frame_uri, 'data:image/png;base64,' + last.toString('base64'));
      }
    }
    if (video.engine === 'veo') {
      shot.visual.bg = 'first.png';
      f.board.PRODUCTION.modelSettings = {overrides:[{scope:'episode',request:'Use Veo text.',video:{...video,operation:'text'}}]};
      for (const end of ['last.png',undefined]) {
        shot.visual.video.lastImagePath = end;
        f.save();
        for (const scope of [{sceneNo:1}])
          await assert.rejects(ROUTES.video_plan({episode:f.episode,...scope,requestId:'text-frames',operation:'text'}), /scene_speech_route/);
      }
    }
  }
  // LTX API and Veo plans are made without a network call.
  assert.deepEqual(calls, []);
});

test('a Veo reference picture cannot replace the authored opening on a silent legacy scene', async t => {
  const f = fixture(t,{engine:'veo',model:'veo-3.1-generate-001',resolution:'720p'});
  const card = f.board.SCENES[0];
  card.duration = 8;
  card.visual = {video:{referenceImagePaths:['ref.png'],prompt:'The animal turns.'}};
  fs.writeFileSync(path.join(f.episode,'storyboard/ref.png'),png);
  f.save();
  await assert.rejects(ROUTES.video_plan({episode:f.episode,sceneNo:1,requestId:'ref-only'}), /opening|scene_speech_route/);
  card.visual.frames = {mode:'first',start:'opening.png'};
  f.save();
  await assert.rejects(ROUTES.video_plan({episode:f.episode,sceneNo:1,requestId:'force-reference',tool:'veo_reference'}), /scene_speech_route/);
});

test('Veo refuses extra subject files on a silent scene with an authored opening', t => {
  const f = fixture(t,{engine:'veo',model:'veo-3.1-generate-001',resolution:'720p'});
  const card = f.board.SCENES[0]; card.duration = 8;
  card.visual.references = [{id:'clock',path:'clock.png',role:'prop',use:'video',purpose:'Keep the red clock.'}];
  fs.writeFileSync(path.join(f.episode,'storyboard/clock.png'),png);
  f.save();
  assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'extra-prop'}),/unsupported|cannot combine/i);
});

test('Veo keeps off-screen voices external, honors native dialogue authorization and rejects saved post-lip-sync', async t => {
  const f = fixture(t, {engine:'veo',model:'veo-3.1-fast-generate-001',resolution:'720p'});
  const scene = {no:1,speakers:['guest'],frames:{start:'opening.png'},videoDirection:{
    openingPositions:[],emotion:'The listener recognizes a friend.'}};
  f.board.STRUCTURE = {scenes:[scene]};
  const card=f.board.SCENES[0]; f.board.SCENES=[card];
  card.duration=4; card.shot={size:'ms',angle:'eye'}; card.visual.action='The listener looks up.';
  card.narration=[{speaker:'guest',delivery:'off_screen',tts:'Come in.'}];
  const plan=()=>planVideo({episode:f.episode,sceneNo:1,requestId:'phone'});
  f.save();
  const accepted=plan();
  assert.equal(accepted.tool,'veo_img2video');
  assert.equal(accepted.voiceContinuity.strategy,'external_tts');
  assert.doesNotMatch(buildVeoBody(accepted.args).instances[0].prompt,/Come in\./);
  card.narration[0].delivery='on_screen';
  scene.videoDirection.openingPositions.push({character:'guest',images:[],position:'At the door.'});
  f.save();
  assert.throws(plan,/scene_speech_references|voice_lane_required/);
  scene.videoDirection.dialogueVoice='model_generated';
  const tts={engine:'gemini',voiceId:'Kore',language:'en',speed:1};
  const sample=path.join(f.episode,'storyboard','sample.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=d=1',sample]);
  f.board.SB_DOC={characters:[{id:'guest',tts,voiceReference:{tts,path:'sample.wav',sha256:digest(fs.readFileSync(sample))}}]};
  f.save();
  const generated=plan();
  assert.equal(generated.tool,'veo_img2video');
  assert.equal(generated.voiceContinuity.strategy,'model_generated');
  const body=buildVeoBody(generated.args);
  assert.equal(generated.voiceContinuity.speakers[0].reviewReference.path,sample);
  assert.equal(generated.voiceContinuity.speakers[0].audioIndex,undefined);
  assert.equal(generated.inputs[sample],undefined);
  assert.ok(!JSON.stringify(body).includes('sample.wav'));
  assert.equal(body.parameters.generateAudio,true);
  assert.match(body.instances[0].prompt,/Come in\./);
  assert.match(body.instances[0].prompt,/shot 1, only guest in the shot composition speaks/);
  // A portrait registered to someone else cannot stand in for this shot's speaker.
  f.board.SB_DOC.characters.push({id:'listener',panels:{face:'opening.png'}});
  f.save();
  assert.throws(plan,/character_image_required: s1.*guest/);
  const lines = card.narration;
  card.narration=[]; scene.speakers=[]; delete scene.videoDirection.dialogueVoice; f.save();
  assert.throws(plan,/character_image_required: s1.*guest/);
  card.narration=lines; scene.speakers=['guest']; scene.videoDirection.dialogueVoice='model_generated';
  f.board.SB_DOC.characters.pop(); f.save();
  const id=saveHistoricalPlan(f.episode,generated,plan=>{plan.args.postLipSync=true;});
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('Historical post-lip-sync plan reached the provider'));
  await assert.rejects(ROUTES.video_approve({episode:f.episode,planIds:[id],request:'Approve the historical take'}),/post_lipsync_forbidden/);
  await assert.rejects(ROUTES.video_execute({episode:f.episode,planId:id}),/post_lipsync_forbidden/);
  assert.equal(fetch.mock.callCount(),0);
  assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/state.json')),false);
  writeTinyMp4(generated.args.outputPath,generated.args.filename);
  videoTransaction(f.episode,state=>{state.jobs.phone={planId:generated.id,tool:generated.tool,requestId:'phone',shotId:'s1',status:'completed',reserveUsd:0};});
  const check=await videoStatus({episode:f.episode,requestId:'phone',action:'check_voice'});
  assert.equal(check.voiceReferenceCheck.delivered.status,'missing_soundtrack');
  const delivered=path.join(generated.args.outputPath,generated.args.filename);
  execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=1','-i',sample,'-c:a','aac','-shortest',delivered]);
  assert.equal((await videoStatus({episode:f.episode,requestId:'phone',action:'check_voice'})).voiceReferenceCheck.delivered.status,'listening_required');
  const {candidates}=await videoStatus({episode:f.episode});
  assert.equal(candidates.find(c=>c.planId===generated.id).voiceContinuity.speakers[0].sample,'sample.wav');
});

test('choosing a generated voice on Seedance Mini still requires the visible character’s identity', t => {
  const f = fixture(t,{engine:'seedance',model:'dreamina-seedance-2-0-mini-260615',resolution:'480p'});
  const card=f.board.SCENES[0];
  card.narration=[{speaker:'guest',delivery:'on_screen',tts:'Wait.'}];
  card.duration=4;
  f.board.STRUCTURE.scenes[0]={no:1,speakers:['guest'],frames:{start:'opening.png'},
    videoDirection:{dialogueVoice:'model_generated',openingPositions:[{character:'guest',images:[],position:'At the door.'}],emotion:'She hesitates.'}};
  f.save();
  const plan=()=>planVideo({episode:f.episode,sceneNo:1,requestId:'generated-voice'},false);
  assert.throws(plan,/character_input_required/);
});

test('Google Cloud Veo uses saved settings, model-specific budgets, voice policy and polling recovery', async t => {
  const video = { engine: 'veo', model: 'veo-3.1-fast-generate-001', resolution: '720p', operation: 'text' };
  const f = fixture(t, video);
  f.board.FORMAT = 'shorts-9x16';
  f.save();
  const old = config.googleCloudProject;
  config.googleCloudProject = 'test-project';
  const plan = f.plan('veo-recover');
  assert.equal(plan.providerProject, 'test-project');
  assert.equal(plan.tool, 'veo_img2video');
  assert.equal(plan.args.aspectRatio, '9:16');
  assert.equal(plan.quote.reserveUsd, 0.8);
  assert.throws(() => f.plan('quiet', { generateAudio: false }), /scene_prompt_mismatch/);
  assert.equal(planVideo({episode:f.episode,sceneNo:1,requestId:'estimate',args:{durationSeconds:8,generateAudio:false}},false).quote.reserveUsd,0.64);
  f.board.SCENES[0].narration = [{ speaker:'hero', delivery:'on_screen', tts:'Hello' }];
  f.save();
  assert.throws(() => f.plan('spoken'), /scene_speech_route|Unsupported Veo operation/);
  delete f.board.SCENES[0].narration;
  f.save();
  process.env.GOOGLE_OAUTH_ACCESS_TOKEN = 'fixture';
  t.after(() => { config.googleCloudProject = old; delete process.env.GOOGLE_OAUTH_ACCESS_TOKEN; });
  const id = 'projects/test-project/locations/us-central1/publishers/google/models/' + video.model + '/operations/abc';
  const { recordVideoSubmission } = await import('../dist/video-events.js');
  await f.execute(plan, async () => { recordVideoSubmission(id); return { isError:true, content:[{type:'text',text:'status connection lost'}] }; });
  let polls = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(url.endsWith(':fetchPredictOperation')); assert.deepEqual(JSON.parse(init.body), { operationName:id }); polls++;
    return Response.json({ done:true, response:{ videos:[{ mimeType:'video/mp4',bytesBase64Encoded:'AAAAFGZ0eXBpc29tAAAAAGlzb20=' }] } });
  });
  const recovery = { episode:f.episode, requestId:plan.requestId, action:'refresh' };
  assert.equal((await videoStatus(recovery)).status, 'completed');
  assert.equal((await videoStatus(recovery)).status, 'completed'); assert.equal(polls, 1);
  assert.equal(fs.readFileSync(path.join(plan.args.outputPath, plan.args.filename)).toString('ascii', 4, 8), 'ftyp');
  assert.throws(() => settings.validateModels({video:{engine:'host',host:'grok',model:video.model}},true), /engine veo/);
});

test('registered hosted tools require episode context and video_execute dispatches one paid request', async t => {
  const model = 'veo-3.1-fast-generate-001';
  const f = fixture(t, { engine: 'veo', model, resolution: '720p', operation: 'text' });
  for (const name of ['veo_text2video', 'veo_img2video', 'veo_reference', 'veo_extend', 'ltx_api_img2video', 'ltx_api_audio2video'])
    await assert.rejects(ROUTES[name]({ outputPath: f.episode }), /video_context_required/);
  const previous = config.googleCloudProject;
  config.googleCloudProject = 'test-project';
  process.env.GOOGLE_OAUTH_ACCESS_TOKEN = 'fixture';
  t.after(() => { config.googleCloudProject = previous; delete process.env.GOOGLE_OAUTH_ACCESS_TOKEN; });
  const timer = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => timer(fn, ms === 10000 ? 0 : ms, ...args));
  const calls = [];
  const operation = 'projects/test-project/locations/us-central1/publishers/google/models/' + model + '/operations/run';
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url.split(':').at(-1));
    return Response.json(url.endsWith(':predictLongRunning') ? { name: operation } :
      { done: true, response: { videos: [{ mimeType: 'video/mp4', bytesBase64Encoded: 'AAAAFGZ0eXBpc29tAAAAAGlzb20=' }] } });
  });
  const plan = f.plan('public-route');
  const request = { episode: f.episode, planId: plan.id };
  config.googleCloudProject = 'changed-project';
  await assert.rejects(ROUTES.video_execute(request), /video_plan_stale/);
  config.googleCloudProject = 'test-project';
  const result = await ROUTES.video_execute(request);
  assert.ok(!result.isError);
  await ROUTES.video_execute(request);
  assert.deepEqual(calls, ['predictLongRunning', 'fetchPredictOperation']);
  assert.equal(f.state().jobs['public-route'].status, 'completed');
});

test('managed video plans can resume an active snapshot after a workspace Veo preview retires', t => {
  const f = fixture(t, { engine: 'veo', model: 'veo-3.1-fast-generate-001', resolution: '720p', operation: 'text' });
  const { file, config: saved } = settings.readSettings(f.root);
  saved.models.video.model = 'veo-3.1-fast-generate-preview';
  fs.writeFileSync(file, JSON.stringify(saved));
  assert.equal(f.plan('resumed').args.model, 'veo-3.1-fast-generate-001');
  delete saved.workspace;
  fs.writeFileSync(file, JSON.stringify(saved));
  assert.throws(() => f.plan('missing-workspace'), /project_setup_required/);
});

test('a Seedance Flash camera move binds both scalar frame inputs', t => {
 const f = fixture(t,{engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'});
 const dir = path.join(f.episode,'storyboard'), card = f.board.SCENES[0], scene = f.board.STRUCTURE.scenes[0];
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=4x4','-frames:v','1',path.join(dir,'clock.png')]);
 scene.pictureBeats = [{key:'clock'}];
 scene.directionDefaults = {cameraMoves:[{pictureBeat:'clock',technique:'camera.tilt-up',cue:'The conductor raises a finger.',
   target:'The station clock',path:'Tilt up along the tower.',end:'The clock fills the frame.'}]};
 card.pictureBeat = 'clock';
 card.visual.frames = {mode:'first_last',start:'opening.png',end:'clock.png',endState:'The clock fills the frame.'};
 card.visual.guideFrames = [{cameraAnchor:'start',picture:'The base of the tower.',path:'opening.png',triggers:['opening']},
   {cameraAnchor:'end',picture:'The clock face.',path:'clock.png',triggers:['result']}];
 f.save();
 const planned = planVideo({episode:f.episode,sceneNo:1,requestId:'flash-clock'},false);
 assert.deepEqual(planned.requiredPictures.map(row => [row.role,row.field]),
   [['camera-start-1','sourceImagePath'],['camera-end-2','lastImagePath']]);
});

test('a micro push-in binds its opening and a crop of it, with advice kept outside the approved plan', t => {
 const f = fixture(t,{engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'});
 const dir = path.join(f.episode,'storyboard'), card = f.board.SCENES[0], scene = f.board.STRUCTURE.scenes[0];
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc=s=64x36','-frames:v','1',path.join(dir,'opening.png')]);
 scene.pictureBeats = [{key:'clock'}];
 scene.directionDefaults = {cameraMoves:[{pictureBeat:'clock',technique:'camera.dolly-in',cue:'The conductor raises a finger.',
   target:'the conductor',amplitude:'micro',scale:1.08}]};
 card.pictureBeat = 'clock';
 f.board.STORY = {shotBoundaryVersion:1,sceneCameraVersion:2};
 f.board.STRUCTURE.scenes[1].directionDefaults = {cameraMoves:[]};
 f.save();
 const plan = (requestId, directionDefaults, keep = false) => {
   if (directionDefaults) { scene.directionDefaults = directionDefaults; f.save(); }
   return planVideo({episode:f.episode,sceneNo:1,requestId},keep);
 };
 // Approval rebuilds the plan from the board and has to find the same crop.
 const approve = row => approveVideo({episode:f.episode,planIds:[row.id],request:'Approve this take.'});
 const planned = plan('micro-push',undefined,true);
 approve(planned);
 // The opening is the first frame and its crop the last: no second picture was drawn.
 assert.deepEqual(planned.requiredPictures.map(row => [row.role,row.field]),
   [['opening','sourceImagePath'],['camera-start-1','sourceImagePath'],['camera-end-2','lastImagePath']]);
 assert.equal(planned.args.sourceImagePath, path.join(dir,'opening.png'));
 assert.match(path.relative(dir, planned.args.lastImagePath), /^images\/camera-guides\/s1-[0-9a-f]{16}\.png$/);
 assert.match(planned.args.prompt, /The camera pushes in slightly toward the conductor\. Closing frame: the same framing with the conductor about 8% larger\./);
 assert.equal(readBoard(dir).win.SCENES[0].visual.guideFrames, undefined, 'planning writes no anchor onto the board');
 // A pull-back opens on the crop and lands on the picture.
 const pulled = plan('micro-pull', {cameraMoves:[{...scene.directionDefaults.cameraMoves[0],technique:'camera.dolly-out',scale:.92}]}, true);
 approve(pulled);
 assert.equal(pulled.args.lastImagePath, path.join(dir,'opening.png'));
 assert.match(path.relative(dir, pulled.args.sourceImagePath), /^images\/camera-guides\//);
 assert.equal(pulled.requiredPictures.find(row => row.role === 'opening').path, pulled.args.sourceImagePath, 'the shot opens on the crop');
 assert.match(pulled.args.prompt, /The camera pulls back slightly from the conductor\./);
 // A locked beat and a reasoned hold send the same request; only the report beside the plan differs.
 const codes = row => row.promptGuidance.advice.map(advice => advice.code);
 const locked = plan('locked', {cameraMoves:[]}), held = plan('held', {cameraMoves:[],cameraHolds:[{pictureBeat:'clock',reason:'The clock has to be read.'}]});
 assert.match(locked.args.prompt, /The camera holds a static frame\./);
 assert.equal(held.args.prompt, locked.args.prompt);
 assert.deepEqual([codes(locked), codes(held)], [['camera_hold_unreasoned'], []]);
 // A beat left to the model compiles with no camera sentence, and the report stays outside what an approval signs.
 const unset = plan('unset', {cameraMoves:[],cameraRest:'unset'});
 assert.doesNotMatch(unset.args.prompt, /camera/i);
 assert.deepEqual(codes(unset), ['camera_move_unset']);
 assert.doesNotMatch(JSON.stringify([unset.warnings ?? [], unset.directionWarnings ?? []]), /camera_move_unset/);
 const stored = planVideo({episode:f.episode,sceneNo:1,requestId:'unset-saved'});
 assert.deepEqual(codes(stored), ['camera_move_unset']);
 assert.equal('promptGuidance' in JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',stored.id + '.json'),'utf8')), false);
});

test('the saved Flash model keeps its paired frames and recovers the original provider job', async t => {
 const model='dreamina-seedance-2-5-flash-261115', f=fixture(t,{engine:'seedance',model,resolution:'720p'});
 const card=f.board.SCENES[0], dir=path.join(f.episode,'storyboard');
 card.visual.video.prompt='The umbrella opens.';
 const plan=(id,args={})=>planVideo({episode:f.episode,sceneNo:1,requestId:id,args});
 assert.throws(()=>settings.validateModels({video:{engine:'seedance',model,resolution:'1080p'}},true),/resolution/);
 assert.throws(()=>settings.validateModels({video:{engine:'seedance',model,operation:'audio'}},true),/operation/);
 f.board.FORMAT='shorts-9x16'; f.save();
 card.sound = {audioSource:'speech'}; f.save();
 const first=plan('flash-silent');
 assert.equal(first.args.generateAudio, false);
 card.sound = {audioSource:'video', effects:[{delivery:'native'}]}; f.save();
 assert.equal(plan('flash-effects').args.generateAudio, true);
 delete card.sound;
 assert.equal(first.tool,'seedance_img2video'); assert.equal(first.args.model,model); assert.equal(first.args.ratio,'adaptive');
 for (const file of ['open.png','close.png']) fs.writeFileSync(path.join(dir,file),png);
 card.visual.frames={mode:'first_last',start:'open.png',end:'close.png',reason:'Keep both states.',endState:'Open umbrella.'}; f.save();
 const image=plan('flash-image');
 assert.equal(image.tool,'seedance_img2video'); assert.equal(image.args.lastImagePath,path.join(dir,'close.png')); assert.equal(image.args.ratio,'adaptive');
 const reference=image;
 const pending=await f.execute(reference,async()=>{recordVideoSubmission('cgt-test');return {isError:true,content:[{type:'text',text:'poll interrupted'}]};});
 assert.equal(pending.isError,true);
 const fetch=globalThis.fetch, methods=[]; t.after(()=>{globalThis.fetch=fetch;});
 const bytes = writeTinyMp4(dir, 'fixture.mp4');
 const bodies = [Buffer.from('<html>upstream error</html>'), bytes.subarray(0, Math.floor(bytes.length * .8)), bytes];
 globalThis.fetch = async (url, init) => {
   methods.push(init.method || 'GET');
   return url.endsWith('/cgt-test')
     ? Response.json({status:'succeeded',content:{video_url:'https://example.org/recovered'},usage:{completion_tokens:100000}})
     : new Response(bodies.shift());
 };
 const refresh = () => videoStatus({episode:f.episode,requestId:'flash-image',action:'refresh'});
 const target = path.join(reference.args.outputPath, reference.args.filename);
 for (let i = 0; i < 2; i++) {
   const invalid = await refresh();
   assert.equal(invalid.status, 'submission_unknown');
   assert.equal(invalid.settledUsd, .7);
   assert.equal(fs.existsSync(target), false);
 }
 const recovered = await refresh();
 assert.equal(recovered.status,'completed'); assert.equal(recovered.tokens,100000); assert.equal(recovered.settledUsd,.7);
 assert.equal((await refresh()).status,'completed');
 assert.deepEqual(methods,Array(6).fill('GET'));
 fs.unlinkSync(target); bodies.push(bytes);
 await assert.rejects(f.execute(reference, () => assert.fail('duplicate POST')), /video_output_unverified/);
 assert.equal((await refresh()).status,'completed');
 assert.deepEqual(fs.readFileSync(target),bytes);
 assert.deepEqual(methods,Array(8).fill('GET'));
});

test('a Flash edit cannot substitute for generation and a paid short render still settles actual usage', async t => {
  const f=fixture(t,{engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'});
  const card=f.board.SCENES[0], slot=card.visual.video;
  Object.assign(slot,{omniReferenceTaskType:'edit',referenceVideoUrls:['asset://original']}); f.save();
  assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'edit'}),/scene_speech_route/);
  assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/state.json')),false);
  delete slot.omniReferenceTaskType; delete slot.referenceVideoUrls;
  slot.prompt='An umbrella opens.'; card.duration=5; f.save();
  const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'short-render',args:{durationSeconds:-1}});
  const response=await f.execute(plan, async (_tool,args) => {
    recordVideoSubmission('cgt-short');
    recordVideoTokens(100000);
    writeTinyMp4(args.outputPath,args.filename);
    return result;
  });
  assert.ok(response.isError);
  assert.match(response.content[0].text,/needs 5s|shorter than|duration/);
  assert.equal(f.state().jobs['short-render'].settledUsd,0.7);
  await assert.rejects(f.execute(plan,()=>assert.fail('duplicate submission')),/video_request_failed/);
});

test('approved Seedance media, task type and audio changes invalidate both approval and dispatch', async t => {
  const f = fixture(t, {engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'});
  const slot = f.board.SCENES[0].visual.video;
  const original = {generateAudio:false};
  Object.assign(slot, original); f.save();
  const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'approved',args:{}});
  assert.equal(plan.sourceArgs.referenceVideoUrls, undefined);
  approveVideo({episode:f.episode,planIds:[plan.id],request:'Use the original clip'});
  for (const change of [{referenceVideoUrls:['asset://other']},{omniReferenceTaskType:'edit'},{generateAudio:true}]) {
    delete slot.referenceVideoUrls; delete slot.omniReferenceTaskType;
    Object.assign(slot, original, change); f.save();
    assert.throws(() => approveVideo({episode:f.episode,planIds:[plan.id],request:'Old approval'}), /video_plan_stale/);
    await assert.rejects(f.execute(plan, () => assert.fail('stale paid call')), /video_plan_stale/);
  }
});

test('Seedance moderation releases the budget on normal polling and recovery', async t => {
  const f = fixture(t, selection, {maxUsd:1.2,maxAttempts:3});
  const timer = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => timer(fn, ms === 10000 ? 0 : ms, ...args));
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(init.method || 'GET');
    return Response.json(init.method === 'POST' ? { id:'cgt-normal' } : {status:'failed',error:{message:'moderation'}});
  });
  execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=s=320x320','-frames:v','1',path.join(f.episode,'storyboard/opening.png')]);
  reviewedFixture(f.episode);
  const first = f.plan('normal');
  assert.ok(first.quote.reserveUsd * 2 > 1.2);
  await ROUTES.video_execute({episode:f.episode,planId:first.id});
  assert.equal(f.state().jobs.normal.settledUsd, 0);
  const second = f.plan('interrupted');
  await f.execute(second, () => {
    recordVideoSubmission('cgt-interrupted');
    return {isError:true,content:[{type:'text',text:'poll interrupted'}]};
  });
  assert.equal(f.state().jobs.interrupted.settledUsd, undefined);
  const job = await videoStatus({episode:f.episode,requestId:'interrupted',action:'refresh'});
  assert.equal(job.status,'failed'); assert.equal(job.settledUsd,0);
  await ROUTES.video_execute({episode:f.episode,planId:f.plan('next').id});
  assert.deepEqual(calls,['POST','GET','GET','POST','GET']);
});

test('Seedance episode slots cannot use editing or extension to bypass the scene operation', t => {
  const flash = 'dreamina-seedance-2-5-flash-261115';
  for (const type of ['points','broll','quote']) {
    const f = fixture(t,selection);
    const slot={engine:'seedance',model:flash,resolution:'720p',referenceVideoUrls:['asset://source']};
    const card={id:'s1',scene:1,type,duration:5,shot:{size:'ms',angle:'eye'},
      visual:type==='broll'?slot:type==='quote'?{clip:slot}:{video:slot}};
    card.visual.frames={mode:'first',start:'opening.png'};
    f.board.SCENES=[card];
    for (const task of ['edit','extend']) {
      slot.omniReferenceTaskType=task; f.save();
      assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'task',tool:'seedance_reference'}),/scene_speech_route/);
    }
  }
});

test('a direct Seedance reference call cannot substitute prop references for silent image-to-video', async t => {
  const f=fixture(t,{engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'});
  await assert.rejects(routeLegacyVideo('seedance_reference',{videoContext:{episode:f.episode,sceneNo:1,requestId:'direct'},
    referenceImagePaths:['prop.png'],prompt:'A red umbrella.'},()=>assert.fail('unexpected dispatch')),/scene_speech_route/);
});

test('a blocked ModelArk portrait releases the reservation so the same approved plan can execute', async t => {
  const f = fixture(t, selection, {maxAttempts:1, maxConcurrent:1});
  const plan = f.plan();
  const detail = {code:'modelark_asset_entitlement_required', stage:'modelark_portrait', providerCode:'SubscriptionRequired', videoSubmitted:false};
  const blocked = await f.execute(plan, async () => ({isError:true, terminal:true, structuredContent:detail, content:[{type:'text',text:JSON.stringify(detail)}]}));
  assert.deepEqual(blocked.structuredContent,detail);
  assert.deepEqual(f.state().jobs,{});
  let calls=0;
  await f.execute(plan,async()=>{calls++;recordVideoSubmission('cgt-after-activation');return result;});
  assert.equal(calls,1);
  assert.equal(f.state().jobs.a.providerId,'cgt-after-activation');
});

function registeredFace(t, folder, assetId, sheet) {
  for (const name of ['BYTEPLUS_ACCESS_KEY_ID','BYTEPLUS_SECRET_ACCESS_KEY','BYTEPLUS_PROJECT_NAME']) {
    const prior = process.env[name];
    process.env[name] = 'fixture';
    t.after(() => { if (prior === undefined) delete process.env[name]; else process.env[name] = prior; });
  }
  const scope = digest('fixture\nfixture').slice(0,20);
  const shelf = {project:'fixture',groupType:'AIGC',groupId:'group-'+path.basename(folder),
    assets:{'face.png':{id:assetId,status:'Active',sha256:digest(fs.readFileSync(path.join(folder,'face.png')))}}};
  if (sheet) shelf.assets[sheet]={id:assetId+'-sheet',status:'Active',sha256:digest(fs.readFileSync(path.join(folder,sheet)))};
  const doc = {character:{version:1},modelArk:{kind:'AIGC', libraries:{[scope]:shelf}}};
  fs.writeFileSync(path.join(folder,'identity.md'),'```json\n'+JSON.stringify(doc)+'\n```\n');
}

test('a workshop and a voice cannot buy an on-screen principal for either legacy selector', async t => {
  const f = fixture(t, selection, {maxAttempts:1});
  const shot = f.board.SCENES[0], character = 'han-seoyun';
  Object.assign(shot,{id:'s0001',scene:1,duration:5,shot:{size:'fs',angle:'eye'},
    narration:[{speaker:character,delivery:'on_screen',tts:'Come in.'}],
    visual:{character:[character],camera:{movement:'static'},video:{realFaceInput:false,prompt:'Use Image 1 for the workshop. She speaks to the lens.'}}});
  f.board.STRUCTURE={scenes:[{no:1,videoDirection:{openingPositions:[{character,images:[],position:'In the center.'}],emotion:'A warm welcome.'}}]};
  f.board.SB_DOC={characters:[{id:character}]};
  addPhoneReply(f,shot);
  f.save();
  const post = t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected provider call'));
  const args={generateAudio:true,referenceImagePaths:['workshop-front.png'],referenceAudioPaths:['voice.wav']};
  const input={episode:f.episode,requestId:'incident',tool:'seedance_reference',args};
  for (const selector of [{sceneNo:1}]) {
    const result = await ROUTES.video_plan({...input,...selector});
    assert.equal(result.structuredContent.character,character);
    assert.equal(result.structuredContent.role,'face');
    assert.equal(result.structuredContent.shotId,'s0001');
    assert.equal(result.structuredContent.executable,false);
    assert.equal(result.structuredContent.videoSubmitted,false);
  }
  await assert.rejects(routeLegacyVideo('seedance_reference',{...args,videoContext:{episode:f.episode,sceneNo:1,requestId:'direct'}},()=>assert.fail()),/character_input_required/);
  assert.equal(post.mock.callCount(),0);
  const {render,read}=require('../../skills/storyboard/references/video-production.js');
  assert.match(render(read(path.join(f.episode,'storyboard')),null,'en',1),/han-seoyun.*face/);
  // A second principal's appearance is evaluated on their own scene interval.
  const later={...shot,id:'s0002',visual:{character:'later-actor'},narration:[{speaker:'later-actor',delivery:'on_screen',tts:'Wait.'}]};
  delete shot.visual.character; shot.narration=[{speaker:character,delivery:'on_screen',tts:'Come in.'}];
  fs.writeFileSync(path.join(f.episode,'storyboard/cast.json'),JSON.stringify({characters:{[character]:{}}}));
  for (const [view,role] of [
    [{mode:'front',subjectId:character},'face'],
    [{mode:'ots',subjectType:'object',subjectId:'workbench',viewerId:character},'body']
  ]) {
    shot.visual.camera.view=view;
    f.save();
    const camera=await ROUTES.video_plan({...input,sceneNo:shot.scene,requestId:'camera-'+view.mode});
    assert.equal(camera.structuredContent.character,character);
    assert.equal(camera.structuredContent.role,role);
    assert.equal(camera.structuredContent.videoSubmitted,false);
  }
  delete shot.visual.camera.view; shot.narration=[];
  f.board.SCENES.push(later);f.save();
  const blocked=await ROUTES.video_plan({...input,sceneNo:1,requestId:'second-shot'});
  assert.equal(blocked.structuredContent.shotId,'s0002');
  assert.equal(blocked.structuredContent.character,'later-actor');
  for (const name of ['plans','state.json']) assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing',name)),false);
  // Establish a previously valid silent plan and add an on-screen line to the same card.
  f.board.SCENES = [shot]; f.board.STRUCTURE = {scenes:[{no:1}]};
  shot.visual={frames:{mode:'first',start:'opening.png'},video:{prompt:'A still workshop.'}};
  f.save();
  const historical=planVideo({episode:f.episode,sceneNo:1,requestId:'old-approval'});
  shot.visual.character=character; shot.narration=[{speaker:character,delivery:'on_screen',tts:'Come in.'}];
  f.save();
  assert.throws(()=>approveVideo({episode:f.episode,planIds:[historical.id],request:'Reuse the old plan'}),/character_input_required|scene_speech_route|Unsupported Seedance operation/);
  await assert.rejects(f.execute(historical,()=>assert.fail('old plan reached dispatch')),/character_input_required|scene_speech_route|Unsupported Seedance operation/);
  assert.equal(fs.existsSync(path.join(f.episode,'.work/video-routing/state.json')),false);
});

test('the paid Seedance body matches the approved set, face, wardrobe and voice slots', async t => {
  const f = fixture(t,{...selection,model:'dreamina-seedance-2-0-260128'}, {maxAttempts:1});
  const dir=path.join(f.episode,'storyboard'), character='han-seoyun', sheet=path.join(f.root,'assets/characters',character);
  fs.mkdirSync(sheet,{recursive:true});
  const room=path.join(dir,'workshop.png'), face=path.join(sheet,'face.png'), front=path.join(sheet,'front.png'), voice=path.join(dir,'voice.wav');
  for(const [file,color] of [[room,'red'],[face,'blue'],[front,'green']])
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+color+':s=320x320','-frames:v','1',file]);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=440:duration=2','-ar','16000',voice]);
  fs.writeFileSync(path.join(sheet,'panels.json'), JSON.stringify({panels:{face:{file:'face.png'},front:{file:'front.png'}}}));
  const tts={engine:'gemini',voiceId:'Kore',language:'en',speed:1};
  f.board.SB_DOC={characters:[{id:character,tts,voiceReference:{path:voice,sha256:digest(fs.readFileSync(voice)),tts}}]};
  const shot=f.board.SCENES[0];
  shot.visual={character,characterInputs:[{character,bodyView:'front'}],
    video:{realFaceInput:false,prompt:'In the workshop she waves at the camera.'}};
  shot.narration=[{speaker:character,delivery:'on_screen',tts:'Come in.'}];
  addPhoneReply(f,shot,'workshop.png');
  f.save();
  const input={episode:f.episode,sceneNo:1,requestId:'preview',args:{durationSeconds:5}};
  registeredFace(t,sheet,'asset-seoyun');
  const bodies=[];
  let remoteGroup='group-'+character;
  t.mock.method(globalThis,'fetch', async (url,options={})=>{
    if(new URL(url).searchParams.get('Action')==='GetAsset')
      return Response.json({Result:{Id:'asset-seoyun',Name:'sf-'+digest(fs.readFileSync(face)).slice(0,48),GroupId:remoteGroup,AssetType:'Image',Status:'Active'}});
    if(options.method==='POST') {bodies.push(JSON.parse(options.body));return Response.json({id:'cgt-preview'});}
    return Response.json({status:'failed',error:{message:'offline test stop'}});
  });
  const timer=setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>timer(fn,ms===10000?0:ms,...args));
  const planned=await ROUTES.video_plan(input);
  const plan=JSON.parse(planned.content[0].text);
  assert.deepEqual(plan.args.referenceImagePaths,[face,front,room,room]);
  assert.deepEqual(plan.characterBindings.filter(b=>b.character).map(b=>[b.role,b.slot,b.character]),
    [['face',1,character],['front',2,character],['voice',1,character],['voice',2,'caller']]);
  approveVideo({episode:f.episode,planIds:[plan.id],request:'Use the reviewed sheet.'});
  // Swap the serialized files after plan revalidation, as a faulty adapter might.
  const other=path.join(f.root,'assets/characters/guest');
  fs.mkdirSync(other,{recursive:true});
  fs.copyFileSync(room,path.join(other,'face.png'));
  fs.copyFileSync(front,path.join(other,'front.png'));
  fs.copyFileSync(path.join(sheet,'panels.json'),path.join(other,'panels.json'));
  registeredFace(t,other,'asset-guest');

  const duet=planVideo({...input,requestId:'duet'});
  const faces=duet.characterBindings.filter(b=>b.role==='face');
  assert.deepEqual(faces.map(b=>[b.character,b.slot,b.asset.assetId]),[[character,1,'asset-seoyun']]);
  const swapped=await f.execute(duet,async (_tool,args)=>{
    const paths=[...args.referenceImagePaths];
    paths[0] = path.join(other,'face.png');
    const result=await generateWithReferences(seedanceReferenceSchema.parse({...args,referenceImagePaths:paths}));
    assert.equal(result.portraitProblem.code,'modelark_asset_stale');
    return {isError:true,terminal:true,structuredContent:result.portraitProblem,content:[]};
  });
  assert.equal(swapped.structuredContent.videoSubmitted,false);
  assert.equal(bodies.length,0);
  assert.deepEqual(f.state().jobs,{});

  remoteGroup='group-other';
  const execute=()=>ROUTES.video_execute({episode:f.episode,planId:plan.id});
  const rejected=await execute();
  assert.equal(rejected.structuredContent.code,'modelark_asset_identity_conflict');
  assert.equal(bodies.length,0);
  assert.deepEqual(f.state().jobs,{});
  remoteGroup='group-'+character;
  // Exercise the cap on the final JSON without allocating a 64 MiB media fixture.
  const byteLength=Buffer.byteLength;
  const size=t.mock.method(Buffer,'byteLength',(value,...rest)=>
    typeof value==='string' && value.includes('"content":[') && value.includes('"model":"dreamina-seedance')
      ? 64*1024*1024+1 : byteLength(value,...rest));
  for (const [tool,frames] of [['seedance_text2video',{}],['seedance_img2video',{sourceImagePath:room,lastImagePath:room}]]) {
    const result=await dispatchVideo(tool,{model:plan.args.model,prompt:'The workshop doors open.',...frames});
    assert.match(result.structuredContent.message,/exceeds 64 MB/);
    assert.equal(result.structuredContent.videoSubmitted,false);
  }
  const oversized=await execute();
  size.mock.restore();
  assert.equal(oversized.structuredContent.stage,'seedance_inputs');
  assert.equal(oversized.structuredContent.videoSubmitted,false);
  assert.equal(bodies.length,0);
  assert.deepEqual(f.state().jobs,{});
  await execute();
  assert.equal(bodies.length,1);
  const parts=bodies[0].content.filter(p=>p.type!=='text');
  assert.deepEqual(parts.map(p=>p.role),['reference_image','reference_image','reference_image','reference_image','reference_audio','reference_audio']);
  const hashUri=uri=>digest(Buffer.from(uri.split(',')[1],'base64'));
  assert.equal(parts[0].image_url.url,'asset://asset-seoyun');
  assert.equal(hashUri(parts[1].image_url.url),digest(fs.readFileSync(front)));
  assert.equal(hashUri(parts[2].image_url.url),digest(fs.readFileSync(room)));
  assert.equal(hashUri(parts[3].image_url.url),digest(fs.readFileSync(room)));
  assert.equal(hashUri(parts[4].audio_url.url),digest(fs.readFileSync(voice)));
  assert.equal(hashUri(parts[5].audio_url.url),digest(fs.readFileSync(path.join(dir,'caller.wav'))));
  assert.deepEqual(f.state().jobs.preview.characterBindings,plan.characterBindings);
});

test('Seedance sheet policy checks independent portrait approval, ordered props and the pinned voice', t => {
  const f=fixture(t,{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'480p'});
  const board = path.join(f.episode, 'storyboard'), folder = path.join(f.root,'assets/characters/hero');
  fs.mkdirSync(folder, {recursive:true});
  const panels = {};
  for (const view of ['face','front','back']) {
    fs.writeFileSync(path.join(folder, view+'.png'), png);
    panels[view] = {file:view+'.png',view,purpose:'character_reference'};
  }
  fs.writeFileSync(path.join(folder,'panels.json'), JSON.stringify({panels}));
  registeredFace(t,folder,'asset-hero');
  const tts = {engine:'gemini',voiceId:'Kore',language:'ko',speed:1};
  const wav = path.join(board, 'speaker.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=440:duration=2','-ar','16000',wav]);
  const sha256=digest(fs.readFileSync(wav));
  f.board.SB_DOC = {characters:[{id:'hero',tts,voiceReference:{path:wav,tts,sha256}}]};
  const card = f.board.SCENES[0];
  card.visual.character = 'hero';
  card.visual.frames = {mode:'reference'};
  card.visual.video.prompt = 'A person waves from a doorway.';
  card.visual.video.openingPositions = [{character:'hero',images:[1,2],position:'standing in the doorway'}];
  card.narration = [{id:'spoken',speaker:'hero',delivery:'on_screen',tts:'문 앞이야.'}];
  card.visual.frames.start='opening.png';
  const plan = () => planVideo({episode:f.episode,sceneNo:1,requestId:'cast',maxCostUsd:4}, false);
  let sheet;
  for (const mode of ['front','rear']) {
    card.visual.camera = {view:{mode,subjectId:'hero',subject:'The visitor',reason:'Show the moving body.',crop:'Waist up.',subjectType:'person'}};
    f.save();
    if (mode==='front') {
      assert.throws(plan,/modelark_asset_registration_required/);
      sheet=fs.readdirSync(folder).find(file=>/^sheet-[a-f0-9]{64}\.png$/.test(file));
      assert.ok(sheet);
      registeredFace(t,folder,'asset-hero',sheet);
    }
    if(mode==='front') verifyReferencePromptUpgrade({episode:f.episode,sceneNo:1,requestId:'upgrade',maxCostUsd:4},
      'Use the delivery written for each turn. Leave out words and intonation from the reference recordings.');
    const p=plan();
    assert.equal(p.characterInputs[0].bodyView, mode==='rear'?'back':'sheet');
    if(mode==='front') assert.equal(p.characterBindings.find(row=>row.role==='sheet').asset.assetId,'asset-hero-sheet');
    assert.deepEqual(p.imageBindings.filter(ref=>ref.submitted).map(ref=>path.basename(ref.path)),
      mode==='rear'?['face.png','back.png','opening.png']:['face.png',sheet,'opening.png']);
    assert.deepEqual(p.args.referenceAudioPaths,[wav]);
    assert.equal(p.voiceContinuity.speakers[0].reference.sha256,sha256);
    assert.match(p.args.prompt,/문 앞이야/);
  }
  fs.writeFileSync(path.join(board,'bag.png'),png);
  card.visual.references = [
    {id:'prop',path:'bag.png',role:'prop',use:'video',purpose:'A green bag.'},
    {id:'portrait',path:path.join(folder,'face.png'),role:'character',use:'both',purpose:'Preserve the scar.'},
  ];
  card.visual.characterInputs = [{character:'hero', bodyView:'back', visibility:'face_visible'}];
  card.visual.video.realFaceInput = true;
  card.visual.video.prompt = 'Image 1 is the green bag. Image 2 is the face.';
  f.save();
  const ordered = plan();
  assert.deepEqual(ordered.args.referenceImagePaths.map(file=>path.basename(file)), ['bag.png','face.png','back.png','opening.png']);
  assert.deepEqual(ordered.imageBindings.map(r=>r.id), ['prop','scene-1-hero-face','scene-1-hero-back','start']);
  assert.match(ordered.args.prompt,/Preserve the scar/);
  assert.throws(() => planVideo({episode:f.episode,sceneNo:1,requestId:'bypass',args:{realFaceInput:false}}), /character_inputs_mismatch/);
  delete f.board.SB_DOC.characters[0].voiceReference;
  f.save();
  assert.throws(plan, /character_voice_required|scene_speech_references/);
});

test('Seedance original face IDs are checked on the account before saving a plan and never persist a signed URL', async t => {
  const f = fixture(t, {engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'480p'});
  const board = path.join(f.episode,'storyboard'), sheet = path.join(f.root,'assets/characters/hero');
  fs.mkdirSync(sheet,{recursive:true});
  fs.writeFileSync(path.join(sheet,'body.png'),png);
  fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels:{front:{file:'body.png'}}}));
  const card = f.board.SCENES[0];
  const tts = {engine:'gemini',voiceId:'Kore',language:'en',speed:1};
  const wav = path.join(board,'hero.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=440:duration=2','-ar','16000',wav]);
  f.board.SB_DOC = {characters:[{id:'hero',tts,voiceReference:{path:wav,tts,sha256:digest(fs.readFileSync(wav))}}]};
  card.narration = [{speaker:'hero',delivery:'on_screen',tts:'Hello.'}];
  card.visual = {character:'hero', frames:{mode:'reference'}, video:{prompt:'A full-length dancer taps one shoe.'},
    characterInputs:[{character:'hero',bodyView:'front',faceTaskId:'cgt-original',faceReviewPath:'cast-review.json'}]};
  card.duration=4; card.visual.frames.start='opening.png';
  f.save();
  const model = 'dreamina-seedance-2-0-260128', original = 'https://example.org/file?signature=private';
  const task = {id:'cgt-original',model,status:'succeeded',duration:4,created_at:Math.floor(Date.now()/1000),content:{video_url:original}};
  let remote = task;
  const calls = [];
  t.mock.method(globalThis,'fetch',async (url, options) => {
    assert.ok(url.endsWith('/cgt-original')); assert.ok(options.headers.Authorization);
    calls.push(options.method ?? 'GET');
    return Response.json(remote, {status:remote.status === 'missing' ? 404 : 200});
  });
  const {planManagedVideo} = await import('../dist/video-routing.js');
  const args = {episode:f.episode,sceneNo:1,requestId:'trusted',args:{durationSeconds:4}};
  const review={character:'hero',providerJob:task.id,status:'failed'};
  for (const invalid of [review,{...review,status:'passed',character:'other'}]) {
    fs.writeFileSync(path.join(board,'cast-review.json'),JSON.stringify(invalid));
    await assert.rejects(planManagedVideo(args), /character_face_review_required/);
  }
  fs.writeFileSync(path.join(board,'cast-review.json'),JSON.stringify({...review,status:'passed'}));
  for (const bad of [{status:'running'}, {id:'other'}, {created_at:0}, {status:'missing'}, {duration:90}]) {
    remote = {...task,...bad};
    await assert.rejects(planManagedVideo(args), /seedance_original_|different task ID|404/);
  }
  remote = task;
  const p = await planManagedVideo(args);
  assert.deepEqual(p.args.referenceVideoTaskIds,[task.id]);
  assert.ok(p.quote.tokenRate > 0);
  assert.match(p.args.prompt,/Video 1 only for hero/);
  assert.ok(!JSON.stringify(p).includes(original));
  assert.deepEqual(calls,Array(6).fill('GET'));
  assert.ok(fs.existsSync(path.join(board,'scenes.js')));
  remote = {...task,status:'missing'};
  const blocked = await ROUTES.video_execute({episode:f.episode,planId:p.id});
  assert.equal(blocked.structuredContent.stage,'seedance_original_lookup');
  assert.equal(blocked.structuredContent.videoSubmitted,false);
  assert.deepEqual(f.state().jobs,{});
  const again = await ROUTES.video_execute({episode:f.episode,planId:p.id});
  assert.equal(again.structuredContent.videoSubmitted,false);
  assert.deepEqual(calls,Array(8).fill('GET'));
});

test('one Seedance scene binds all three original characters and their voices in speaking order', t => {
  const f = fixture(t,{engine:'seedance', model:'dreamina-seedance-2-0-260128', resolution:'480p'});
  const dir=path.join(f.episode,'storyboard');
  const speakers=['ada','bo','cy'];
  f.board.SCENES.push({id:'s3'});
  f.board.SB_DOC={characters:[]};
  f.board.STRUCTURE={scenes:[{no:1,speakers,frames:{start:'opening.png'},videoDirection:{emotion:'Hope returns.',openingPositions:speakers.map((character,i)=>({character,images:[],position:i?'At the gate.':'On the bike.'}))}}]};
  for (const [i,id] of speakers.entries()) {
    const tts={engine:'gemini',voiceId:i?'Kore':'Puck',language:'en',speed:1};
    const wav=path.join(dir,id+'.wav'),sheet=path.join(f.root,'assets/characters',id);
    fs.mkdirSync(sheet,{recursive:true});
    fs.writeFileSync(path.join(sheet,'face.png'),png); fs.writeFileSync(path.join(sheet,'front.png'),png);
    fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'front.png'}}}));
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine='+[400,650,900][i]+':duration=2','-ar','16000',wav]);
    f.board.SB_DOC.characters.push({id,tts,voiceReference:{path:wav,tts,sha256:digest(fs.readFileSync(wav))}});
    fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify({status:'passed',character:id,providerJob:'cgt-'+id}));
    Object.assign(f.board.SCENES[i],{scene:1,duration:2,shot:{size:'ms',angle:'eye'},narration:[{speaker:id,tts:['Wait.','Go.','Ready.'][i],delivery:'on_screen'}],
      visual:{character:id,video:{promptSource:{action:'The rider looks at the gate.'}},characterInputs:[{character:id,bodyView:'front',faceTaskId:'cgt-'+id,faceReviewPath:id+'.json'}]}});
  }
  f.save();
  fs.writeFileSync(path.join(dir,'guide.png'),png);
  f.board.SCENES[1].referenceImage = 'guide.png';
  f.save();
  const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'three-originals'},false);
  const shots = plan.args.prompt.split(/^Shot \d+: /m).slice(1);
  assert.equal(shots.length, 3);
  assert.match(shots[0], /ada[^"\n]*Audio 1[^"\n]*"Wait\."/);
  assert.doesNotMatch(shots[0], /"Go\."/);
  assert.match(shots[1], /bo[^"\n]*Audio 2[^"\n]*"Go\."/);
  assert.doesNotMatch(shots[1], /"Wait\."/);
  assert.match(shots[2], /cy[^"\n]*Audio 3[^"\n]*"Ready\."/);
  assert.doesNotMatch(plan.args.prompt, /Hold this view for about|\[\d+–\d+s\]/);
  assert.equal(plan.characterBindings.find(binding=>binding.role==='composition').shotId,'s2');
  assert.deepEqual(plan.args.referenceVideoTaskIds,speakers.map(id=>'cgt-'+id));
  assert.deepEqual(plan.args.referenceAudioPaths,speakers.map(id=>path.join(dir,id+'.wav')));
  assert.deepEqual(plan.args.referenceImagePaths.map(file=>path.basename(file)),['front.png','front.png','front.png','guide.png','opening.png']);
  assert.deepEqual(plan.characterBindings.filter(item=>item.role==='face').map(item=>[item.character,item.taskId]),speakers.map(id=>[id,'cgt-'+id]));
  const input={episode:f.episode,sceneNo:1,requestId:'changed-voices'};
  assert.throws(()=>planVideo({...input,operation:'audio'},false),/scene_speech_route/);
  f.board.SCENES[2].narration=[];
  f.board.STRUCTURE.scenes[0].speakers=speakers.slice(0,2);
  f.save();
  const listener=planVideo(input,false);
  assert.deepEqual(listener.args.referenceVideoTaskIds,plan.args.referenceVideoTaskIds);
  assert.deepEqual(listener.args.referenceAudioPaths,plan.args.referenceAudioPaths.slice(0,2));
  assert.ok(listener.characterBindings.some(binding=>binding.character==='cy' && binding.role==='front'));
  assert.doesNotMatch(listener.args.prompt,/"Ready\."/);
  const [first,second]=f.board.SB_DOC.characters;
  execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','anullsrc=r=16000:cl=mono','-t','0.005',second.voiceReference.path]);
  second.voiceReference.sha256=digest(fs.readFileSync(second.voiceReference.path));
  f.save();
  assert.throws(()=>planVideo(input,false),/scene_speech_references/);
  second.voiceReference={...first.voiceReference,tts:second.tts};
  f.save();
  assert.throws(()=>planVideo(input,false),/scene_speech_references/);
  delete f.board.STRUCTURE.scenes[0].frames.start;
  f.save();
  assert.throws(()=>planVideo(input,false),/scene_speech_opening/);
});
test('scene submission requires shot images and distinguishes soft references from temporal endpoints', t => {
  const f = fixture(t,{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'480p'});
  const dir = path.join(f.episode,'storyboard');
  const scene = {no:1,speakers:[],frames:{},videoDirection:{openingPositions:[],emotion:'The rider relaxes.',action:'The blue bike rounds a bend.'}};
  f.board.STRUCTURE = {scenes:[scene]};
  const input = {episode:f.episode,sceneNo:1,requestId:'whole-scene'};
  for (const [i,card] of f.board.SCENES.entries()) {
    card.scene = 1; card.duration = 2; card.shot = {size:'ms',angle:'eye',render:{mode:'generated_video'}};
    card.visual = {video:{promptSource:{action:i ? 'The wheels clear the bend.' : 'The rider grips the bars.'}}};
    card.referenceImage = 'guide'+i+'.png';
    if (i === 0) card.transition = 'dip'; // The incoming scene edit precedes the first frame of this request.
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c='+['blue','red'][i]+':s=320x320','-frames:v','1',path.join(dir,card.referenceImage)]);
  }
  f.save();
  assert.throws(()=>planVideo(input,false),/scene_speech_opening/);
  assert.throws(()=>planVideo({...input,shotId:'s2'}),/shotId/);
  scene.frames = {start:'guide1.png',end:'guide0.png'};
  f.board.SCENES[0].visual.frames = {mode:'first',start:'obsolete.png'};
  delete f.board.SCENES[0].referenceImage;
  delete f.board.SCENES[1].referenceImage;
  f.save();
  assert.throws(()=>planVideo(input,false), /shot_image_required:.*shot s2 has no shot image/);
  f.board.SCENES[1].referenceImage = 'corrupted.png';
  fs.writeFileSync(path.join(dir,'corrupted.png'),'not a picture');
  f.save();
  assert.throws(()=>planVideo(input,false), /shot_image_required:.*shot s2 has an unreadable shot image/);
  f.board.SCENES[1].referenceImage = 'later.png';
  fs.copyFileSync(path.join(dir,'guide0.png'),path.join(dir,'later.png'));
  f.save();
  const anchored = planVideo({...input,requestId:'anchored'},false);
  assert.equal(anchored.tool,'seedance_img2video');
  assert.deepEqual(anchored.sceneRequest.images.map(image=>[image.role,image.frame]),[['start',0],['end',95]]);
  const [guide] = anchored.sceneRequest.shotReferenceImages;
  assert.equal(guide.shotId,'s2');
  assert.equal(guide.submitted,false);
  assert.ok(guide.reason);
  f.board.SCENES[0].referenceImage = scene.frames.start;
  f.save();
  assert.deepEqual(planVideo(input,false).sceneRequest.shotReferenceImages.map(g=>g.shotId),['s2']);
  assert.equal(anchored.args.referenceImagePaths,undefined);
  f.board.STORY = {shotBoundaryVersion:1};
  f.board.STRUCTURE.scenes[0].directionDefaults = {cameraPolicy:'Hold a fixed frame.'};
  f.save();
  assert.throws(()=>planVideo(input,false),/shot_image_unbound: s2 opening.*parts at s2/);
  const originalFrames = scene.frames;
  scene.parts = [{from:'s2',frames:{start:'later.png'}}];
  scene.frames = {start:'guide1.png'};
  for (const card of f.board.SCENES) card.duration = 4;
  f.save();
  for (const [part,shotId] of [['A','s1'],['B','s2']]) {
    const take = planVideo({...input,part},false);
    assert.equal(take.part,part);
    assert.deepEqual(take.requiredPictures.map(row => [row.shotId,row.field]),[[shotId,'sourceImagePath']]);
  }
  scene.frames = originalFrames;
  delete scene.parts;
  for (const card of f.board.SCENES) card.duration = 2;
  delete f.board.STORY;

  for (const [index,id] of ['ada','bo'].entries()) {
    const card = f.board.SCENES[index];
    (card.narration ??= []).push({speaker:id,tts:'Hello.',delivery:index===1?'voiceover':'off_screen'});
  }
  scene.speakers=['ada','bo']; f.save();
  const external=planVideo(input,false);
  assert.equal(external.tool,'seedance_img2video');
  assert.equal(external.voiceContinuity.strategy,'external_tts');
  assert.equal(external.args.referenceAudioPaths,undefined);
  assert.doesNotMatch(external.args.prompt,/Hello\./);
});

test('a voice-only phone caller counts as a scene speaker without a face or a blocking position', () => {
  const {projectSceneCast} = require('../../skills/_shared/scene-cast.js');
  const board = {SB_DOC:{characters:[{id:'caller',voiceOnly:true,panels:{face:'caller.png'}}]}};
  const scene = {no:9,speakers:['caller'],frames:{},videoDirection:{openingPositions:[]}};
  const card = {id:'call',narration:[{speaker:'caller',delivery:'off_screen',tts:'Hello.'}]};
  const projection = projectSceneCast(scene,[card],board,os.tmpdir(),'astra-genai');
  assert.deepEqual(projection.speakers,[]);
  assert.deepEqual(projection.members[0].narration,card.narration);
  scene.speakerReferences = [{character:'caller',path:'caller.png'}];
  assert.throws(()=>projectSceneCast(scene,[card],board,os.tmpdir(),'astra-genai'),/scene_reference_owner/);
});

test('audio conditioning reports an explicit speaker reference it cannot submit', () => {
  const {projectSceneCast} = require('../../skills/_shared/scene-cast.js');
  const board={SB_DOC:{characters:[{id:'rider'}]}};
  const scene={no:1,speakers:['rider'],frames:{},speakerReferences:[{character:'rider',path:'rider.png'}],
    videoDirection:{audio:{mode:'conditioning'},openingPositions:[{character:'rider',images:[1],position:'On the bike.'}]}};
  const card={id:'s1',narration:[{speaker:'rider',delivery:'on_screen',tts:'Wait.'}]};
  assert.throws(()=>projectSceneCast(scene,[card],board,os.tmpdir(),'astra-genai'),/scene_inputs_unsupported/);
  delete scene.speakerReferences;
  const projection=projectSceneCast(scene,[card],board,os.tmpdir(),'astra-genai');
  assert.deepEqual(projection.direction.openingPositions[0].images,[]);
});

test('a guide on the first shot of a silent GenAI scene leaves the request unchanged and is reported', t => {
  const f=fixture(t,{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'});
  const [shot]=f.board.SCENES;
  f.board.SCENES=[shot]; shot.duration=5;
  const scene={no:1,speakers:[],frames:{start:'opening.png'},videoDirection:{openingPositions:[],emotion:'The dust settles.'}};
  f.board.STRUCTURE={scenes:[scene]};
  const dir=path.join(f.episode,'storyboard');
  fs.writeFileSync(path.join(dir,'opening.png'),png);
  fs.writeFileSync(path.join(dir,'guide.png'),png);
  const input={episode:f.episode,sceneNo:1,requestId:'silent-guide',args:{reserveUsd:0}};
  f.save();
  const original=planVideo(input,false);
  shot.referenceImage='guide.png'; f.save();
  const plan=planVideo(input,false);
  assert.deepEqual(plan.args,original.args);
  // With no cast picture, the opening is the scene's one subject as well as the first shot's picture.
  const opening=path.join(dir,'opening.png');
  assert.deepEqual([plan.args.references,plan.args.shots[0].imagePath],[[{id:'opening',role:'object',imagePath:opening}],opening]);
  const [guide]=plan.sceneRequest.shotReferenceImages;
  assert.equal(guide.submitted,false);
  // A designated input the request does not carry is named before generation.
  assert.ok(plan.directionWarnings.some(message => message.startsWith('shot_reference_omitted: ' + guide.shotId)));
  f.board.STORY = {shotBoundaryVersion:1};
  f.board.STRUCTURE.scenes[0].directionDefaults = {cameraPolicy:'Hold a fixed frame.'};
  f.save();
  assert.throws(()=>planVideo(input,false),/shot_image_unbound: s1 opening/);
  shot.referenceImage = 'opening.png';
  f.save();
  assert.equal(planVideo(input,false).requiredPictures[0].field,'shots[0].imagePath');

});

test('a silent GenAI scene binds two declared faces and reports unbound pictures', t => {
  const f = fixture(t, {engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'576x1024'});
  const dir = path.join(f.episode, 'storyboard');
  const ids = ['ada','bo','cy'];
  for (const file of [...ids, 'end', 'hall']) fs.writeFileSync(path.join(dir,file+'.png'),png);
  f.board.SB_DOC = {characters:ids.map(id => ({id, panels:{face:id+'.png'}}))};
  f.board.STRUCTURE = {scenes:[{no:1, speakers:[], frames:{start:'opening.png',end:'end.png'},
    speakerReferences:ids.slice(0,2).map(character => ({character,path:character+'.png'})),
    videoDirection:{openingPositions:ids.map(character => ({character,images:[],position:'By the door.'})),emotion:'They relax.'}}]};
  const shot = {id:'s0001', scene:1, duration:121/24, narration:[],
    visual:{character:ids.slice(0,2), bystanders:['cy'], references:[
      {id:'cy-face',character:'cy',role:'bystander',use:'image',path:'cy.png',purpose:'Draw the witness.'},
      {id:'hall',role:'background',use:'video',path:'hall.png',purpose:'Keep the tiled hall.'}]},
    timeline:{startFrame:0,endFrame:121,transition:'open',framing:'Wide shot.',action:'The visitors enter.',images:[]}};
  f.board.SCENES = [shot]; f.save();
  const input = {episode:f.episode,sceneNo:1,requestId:'silent-refs',args:{reserveUsd:0}};
  const omitted = plan => plan.directionWarnings.filter(warning => warning.startsWith('scene_reference_omitted')).map(warning => warning.split(' ').slice(1, 4).join(' '));
  const legacy = planVideo(input,false);
  assert.deepEqual(legacy.args.cast,[]);
  assert.deepEqual(omitted(legacy),['scene 1 ada.png','scene 1 bo.png']);
  f.board.STRUCTURE.scenes[0].videoDirection.stagedAction=true; f.save();
  const plan = planVideo(input,false);
  assert.deepEqual(plan.args.cast.map(({id,images,voicePath}) => [id,path.basename(images[0].imagePath),voicePath]),
    [['ada','ada.png',undefined],['bo','bo.png',undefined]]);
  assert.deepEqual(plan.args.references.map(ref => [ref.role,path.basename(ref.imagePath)]),[['background','hall.png']]);
  assert.ok(plan.directionWarnings.some(warning => warning.startsWith('scene_picture_omitted: s0001 end')));
  assert.deepEqual(omitted(plan),[]);
  shot.timeline.images.push({frame:0,path:'cy.png',role:'face',character:'cy'}); f.save();
  assert.deepEqual(omitted(planVideo(input,false)),['s0001 cy.png is']);
  f.board.STRUCTURE.scenes[0].speakerReferences = [];
  f.save();
  assert.deepEqual(planVideo(input,false).args.cast.map(member=>member.id),['ada','bo']);
  delete f.board.STRUCTURE.scenes[0].videoDirection.stagedAction;
  f.save();
  assert.deepEqual(planVideo(input,false).args.cast,[]);
});

test('a GenAI scene with a silent third person references its two speakers and keeps the shot pictures and a prop', async t => {
  for (const model of ['ltx-2.5-22b-distilled', 'minimax-h3']) await t.test(model, async t => {
    const f = await pinnedSpeakerScene(t, 'reference', ['hero','guest','friend'], {engine:'astra-genai', model, resolution:'576x1024'});
    const dir = path.join(f.episode, 'storyboard'), [first, , third] = f.board.SCENES, scene = f.board.STRUCTURE.scenes[0];
    // The friend walks in silent, with the face the shot named for them.
    third.narration = [];
    third.visual.character = ['friend'];
    third.visual.references = [{id:'s3-friend-face', role:'character', character:'friend', path:'friend.png', use:'video', purpose:'The friend.'}];
    scene.speakers = ['hero','guest'];
    scene.speakerReferences.pop();
    scene.videoDirection.openingPositions.pop();
    for (const [i, card] of f.board.SCENES.entries()) if (i) { fs.writeFileSync(path.join(dir, 'shot' + i + '.png'), png); card.referenceImage = 'shot' + i + '.png'; }
    const ltx = model === 'ltx-2.5-22b-distilled';
    if (ltx) {
      fs.writeFileSync(path.join(dir, 'key.png'), png);
      first.visual.references = [{id:'s1-key', role:'prop', path:'key.png', use:'video', purpose:'The brass key.'}];
    }
    f.save();
    const plan = planVideo({episode:f.episode, sceneNo:1, requestId:'silent-third', args:{reserveUsd:0}}, false);
    assert.deepEqual(plan.args.cast.map(member => [member.id, member.images.length, Boolean(member.voicePath)]), [['hero',1,true], ['guest',1,true]]);
    if (ltx) assert.deepEqual(plan.args.shots.map(shot => path.basename(shot.imagePath)), ['opening.png','shot1.png','shot2.png']);
    else assert.deepEqual(plan.args.references.map(ref => path.basename(ref.imagePath)), ['opening.png','shot2.png']);
    if (ltx) assert.deepEqual(plan.args.references.map(ref => [ref.role, path.basename(ref.imagePath)]), [['object','key.png']]);
    else assert.deepEqual(plan.promptGuidance.advice, []);
    assert.ok(plan.directionWarnings.includes("scene_reference_omitted: s3 friend.png is not sent; this render voices no line of friend's, so the shot pictures carry their look"));
  });
});

test('H3 with separate speech disabled records narration and an unseen caller in the scene soundtrack', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 settings.saveSettings(f.root,{speech:{engine:'none'}},{expectedRevision:settings.readSettings(f.root).revision,request:'Use the native scene soundtrack'});
 // The episode predates the project-wide native speech selection. Keep its saved snapshot.
 const owner=f.board.STRUCTURE.scenes[0];
 owner.speakerReferences=[];owner.videoDirection.openingPositions=[];
 const [first,last]=f.board.SCENES;
 for (const actor of f.board.SB_DOC.characters) actor.voiceOnly=true;
 for (const card of [first,last]) card.referenceImage='opening.png';
 Object.assign(first.narration[0],{delivery:'voiceover',voiceoverKind:'inner_thought'});
 last.narration[0].delivery='off_screen';
 f.save();
 const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'native-unseen',maxCostUsd:1},false);
 assert.deepEqual(plan.args.cast.map(actor=>[actor.id,actor.images[0].role,!!actor.voicePath]),[['hero','opening',true],['guest','opening',true]]);
 assert.equal(plan.sceneRequest.shots[0].dialogue[0].voiceoverKind,'inner_thought');
 assert.match(plan.sceneRequest.shots[0].dialogue[0].speechRevision,/^[0-9a-f]{64}$/);
 assert.match(plan.args.prompt,/Private inner voice, lips still in the voice of \{hero\.voice\}: "You came\."/);
 assert.match(plan.args.prompt,/Voice from outside the frame in the voice of \{guest\.voice\}: "I stayed\."/);
 assert.deepEqual(plan.sceneRequest.shots.flatMap(shot=>shot.dialogue.map(line=>line.delivery)),['voiceover','off_screen']);
});

test('a GenAI scene whose lines are all off screen sends no faces, since its voices ride on the soundtrack', async t => {
  const f = await pinnedSpeakerScene(t, 'reference', ['hero','guest']);
  for (const card of f.board.SCENES) card.narration[0].delivery = 'off_screen';
  f.save();
  const plan = planVideo({episode:f.episode, sceneNo:1, requestId:'off-screen', args:{reserveUsd:0}}, false);
  assert.deepEqual(plan.args.cast, []);
  assert.deepEqual(plan.directionWarnings.filter(warning => warning.startsWith('scene_reference_omitted')).map(warning => warning.split(' ').slice(1, 4).join(' ')),
    ['scene 1 hero.png', 'scene 1 guest.png']);
});

test('a GenAI scene sends one cast for the speakers of all its shots, by the panel rule for that count', async t => {
  const f = fixture(t, {engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'576x1024'});
  const directory = path.join(f.episode, 'storyboard');
  fs.writeFileSync(path.join(directory, 'opening.png'), png);
  const panel = (id, view) => path.join(f.root, 'assets/characters', id, view + '.png');
  for (const id of ['hero', 'guest']) {
    fs.mkdirSync(path.dirname(panel(id, 'face')), {recursive:true});
    const panels = {};
    for (const view of ['face', 'front', 'back']) { fs.writeFileSync(panel(id, view), png); panels[view] = {file:view + '.png'}; }
    fs.writeFileSync(path.join(path.dirname(panel(id, 'face')), 'panels.json'), JSON.stringify({panels}));
  }
  // A speaker's pinned voice rides on their picture.
  f.board.SB_DOC = {characters:['hero', 'guest'].map((id, i) => {
    const tts = {engine:'gemini', voiceId:i ? 'Orus' : 'Kore', language:'en', speed:1}, wav = id + '.wav';
    execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i',`sine=frequency=${400 + 200 * i}:duration=1`,path.join(directory, wav)]);
    const face = path.relative(directory, panel(id, 'face'));
    return {id, tts, panels:{face}, voiceReference:{path:wav, tts, sha256:digest(fs.readFileSync(path.join(directory, wav))), imagePaths:[face]}};
  })};
  const key = config.astraGenaiApiKey;
  config.astraGenaiApiKey = 'fixture';
  t.after(() => { config.astraGenaiApiKey = key; });
  sceneGateway(t);
  await refreshGenaiVideoCatalog(true);
  f.board.STRUCTURE = {scenes:[{no:1, speakers:['hero', 'guest'], frames:{start:'opening.png'},
    videoDirection:{openingPositions:[{character:'hero', images:[], position:'At the left by the door.'}], emotion:'The guest surprises the host.'}}]};
  // Each shot named its own speaker with all three panels, as one-person shots do.
  for (const [i, [card, id]] of f.board.SCENES.map((card, i) => [card, i ? 'guest' : 'hero']).entries()) {
    Object.assign(card, {id:'s' + i, scene:1, duration:[56, 57][i] / 24, transition:'cut', shot:{size:'ms', angle:'eye'},
      narration:[{id:'s' + i + '-line', speaker:id, delivery:'on_screen', tts:i ? 'Surprise.' : 'Who is it?'}],
      visual:{action:i ? 'The guest steps in.' : 'The host waits.', character:[id],
        references:['face', 'front', 'back'].map(view => ({id:'s' + i + '-' + id + '-' + view, role:'character', character:id, path:panel(id, view), use:'video', purpose:id + ' ' + view + '.'}))}});
  }
  f.save();
  const plan = planVideo({episode:f.episode, sceneNo:1, requestId:'pooled', args:{reserveUsd:0}}, false);
  // Each person gets one face. The plan identifies the omitted body panels.
  assert.deepEqual(plan.args.cast.map(member => [member.id, member.images.map(image => path.basename(image.imagePath))]),
    [['hero', ['face.png']], ['guest', ['face.png']]]);
  assert.deepEqual(plan.directionWarnings.filter(warning => warning.startsWith('scene_reference_omitted')).map(warning => warning.split(' ').slice(1, 3).join(' ')),
    ['s0 ' + panel('hero', 'front'), 's0 ' + panel('hero', 'back'), 's1 ' + panel('guest', 'front'), 's1 ' + panel('guest', 'back')]);
  // The person who enters later still has an opening row, so the gateway is told where they start.
  assert.match(plan.args.prompt, /guest \(\{guest\.(?:face|image)\}\): Not in the opening view; appears in a later shot\./);
  // Over the cap, optional lighting and expressions go. The prop, viewpoint, blocking and closing framing still reach the gateway.
  const host = f.board.SCENES[0].visual;
  host.camera = {view:{mode:'ots', viewerId:'guest', subjectId:'hero', subject:'the brass key',
    crop:'The guest’s shoulder on screen left and the host’s hand in the center', reason:'Disclose the clue'},
    end:'Settle on the brass key.'};
  f.board.SCENES[0].shot.space = {light:'The host stands at the left by the open door under the hall lamp. '.repeat(14).trim()};
  f.board.SCENES[0].shot.videoDesign = {motion:{beats:[{at:.5,state:'The key flashes in his palm.'}]}};
  host.expression = {hero:'brows raised, lips parted and shoulders drawn up toward the door. '.repeat(24).trim()};
  f.save();
  const fitted = planVideo({episode:f.episode, sceneNo:1, requestId:'pooled', args:{reserveUsd:0}}, false);
  assert.match(fitted.directionWarnings.find(warning => warning.startsWith('scene_prompt_fitted')),
    /cap the scene leaves out repeated sentences and the long panel sentence; lighting and attention notes; vocal directions and delivery labels; shot expressions$/);
  assert.doesNotMatch(fitted.args.prompt, /hall lamp|brows raised/);
  assert.match(fitted.args.prompt, /The host waits\.[\s\S]*The guest steps in\./);
  const fittedWire = genaiSceneBody(fitted.args, file => 'asset://' + path.basename(file)).input.prompt;
  assert.match(fittedWire, /Opening attention: the brass key\. Opening crop: The guest’s shoulder on screen left.*Opening viewpoint: over the named observer’s shoulder.*Closing frame: Settle on the brass key/);
  assert.match(fittedWire, /At 0\.5 s into this shot: The key flashes in his palm\./);
  const originalSubject = host.camera.view.subject;
  host.camera.view.subject = '파란 열쇠';
  f.save();
  assert.throws(() => planVideo({episode:f.episode,sceneNo:1,requestId:'foreign-view'}, false),
    /video_prompt_language: s0 view\.subject/);
  host.camera.view.subject = originalSubject;
  // The short panel sentence keeps every reference name whole, so the gateway's numbering still reaches it.
  assert.match(fitted.args.prompt, /\{hero\.(?:face|image)\}/);
  // The gateway caps the numbered prompt; a scene still longer at the last step is refused before any file is uploaded.
  f.board.SCENES[1].visual.action = 'The guest steps in. '.repeat(100).trim();
  f.save();
  assert.throws(() => planVideo({episode:f.episode, sceneNo:1, requestId:'pooled', args:{reserveUsd:0}}), /scene_prompt_too_long: scene prompt runs \d+ characters after numbering; ltx-2\.5-22b-distilled takes at most 2000/);
  // No step of the retry leaves a plan or a blocked-plan record behind.
  assert.deepEqual(['plans', 'blocked'].filter(dir => fs.existsSync(path.join(f.episode, '.work/video-routing', dir))), []);
});

test('a scene dip and two fractional shot lengths still fit exactly 113 frames', t => {
  const f = fixture(t, {engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'576x1024'});
  f.board.STRUCTURE = {scenes:[{no:1, speakers:[], frames:{start:'opening.png'},
    videoDirection:{fps:24, openingPositions:[], emotion:'The cart picks up speed.'}}]};
  fs.writeFileSync(path.join(f.episode, 'storyboard', 'opening.png'), png);
  for (const [i, card] of f.board.SCENES.entries()) {
    Object.assign(card, {id:i ? 's0002' : 's0001', scene:1, duration:[56,57][i]/24, transition:i ? 'cut' : 'dip',
      narration:[], shot:{size:i ? 'insert' : 'ms', angle:'eye'},
      visual:{action:i ? 'The wheel hits the curb.' : 'The cart rolls.'}});
  }
  f.save();
  const plan = planVideo({episode:f.episode, sceneNo:1, requestId:'fractional-coverage', args:{reserveUsd:0}}, false);
  assert.deepEqual(plan.args.shots.map(shot => shot.frames), [56,57]);
  assert.equal(plan.sceneRequest.modelPacedCuts, true);
  assert.ok(plan.directionWarnings.some(warning => warning.startsWith('scene_cut_timing_model_paced:')));
  assert.deepEqual(plan.sceneRequest.cuts.map(cut => [cut.frame,cut.transition]), [[56,'hard_cut']]);
  assert.match(plan.args.prompt, /The cart rolls\.[\s\S]*Then cut directly\.[\s\S]*The wheel hits the curb\./);
  assert.doesNotMatch(plan.args.prompt, /s\d{4}|Frame numbers start|Scene at \d+ fps|At \d+(?:\.\d+)? seconds/);
  assert.deepEqual(plan.sceneRequest.shotIds, f.board.SCENES.map(card => card.id));
});

test('a GenAI scene names an ending or a timed picture inside a shot that it leaves out, by shot, role and frame', t => {
  const f = fixture(t, {engine:'astra-genai', model:'ltx-2.5-22b-distilled', resolution:'576x1024'});
  const frames = {start:'opening.png', end:'ending.png'};
  const direction = {openingPositions:[], emotion:'The load slips.', keyframes:[{frame:63,path:'release.png',strength:0.8}]};
  const directory = path.join(f.episode, 'storyboard');
  for (const name of [frames.start,frames.end,'release.png']) fs.writeFileSync(path.join(directory,name),png);
  f.board.STRUCTURE = {scenes:[{no:1,speakers:[],frames,videoDirection:direction}]};
  for (const [i,card] of f.board.SCENES.entries()) {
    Object.assign(card,{id:'shot'+i,scene:1,duration:[56,57][i]/24,transition:'cut',narration:[],
      shot:{size:'ms',angle:'eye'},visual:{action:i ? 'The rail leaves her hands.' : 'She grips the rail.'}});
  }
  const plan = () => planVideo({episode:f.episode,sceneNo:1,requestId:'action-states',args:{reserveUsd:0}},false);
  f.save();
  assert.deepEqual(plan().directionWarnings.filter(warning => warning.startsWith('scene_picture_omitted')).map(warning => warning.split(' is ')[0]),
    ['scene_picture_omitted: shot1 keyframe picture at frame 63', 'scene_picture_omitted: shot1 end picture at frame 112']);
  direction.keyframes[0].frame=113;
  f.save();
  assert.throws(plan,/scene_image_timing/);
});

test('scene prompt uses a cast name without changing quoted speech or doubling the opening', () => {
  const positions = [{character:'ep13-linh',images:[1],position:'On the right.'}];
  const line = 'ep13-linh says "ep13-linh" to her friend.';
  const spoken = sceneCastProse(openingPrompt(line,positions),positions,[{speaker:'ep13-linh',name:'Linh'}]);
  assert.equal(openingPrompt(spoken.prompt,spoken.positions),spoken.prompt);
  assert.match(spoken.prompt,/Linh \(Image 1\): On the right/);
  assert.ok(spoken.prompt.endsWith('Linh says "ep13-linh" to her friend.'));
});

test('model-paced MSR scenes keep bound dialogue inside the corresponding shot', async t => {
  const oldKey = config.astraGenaiApiKey;
  config.astraGenaiApiKey = 'fixture';
  t.after(() => { config.astraGenaiApiKey = oldKey; });
  t.mock.method(globalThis,'fetch',async () => Response.json({data:sceneCatalog}));
  await refreshGenaiVideoCatalog(true);
  const f = fixture(t, {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'});
  const dir = path.join(f.episode,'storyboard');
  const tts = {engine:'gemini',voiceId:'Kore',language:'vi',speed:1};
  const wav = path.join(dir,'speaker.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=400:duration=1',wav]);
  for (const file of ['opening.png','face.png']) fs.writeFileSync(path.join(dir,file),png);
  f.board.SB_DOC = {characters:[{id:'speaker',name:'Rowan',tts,voiceReference:{path:wav,tts,sha256:digest(fs.readFileSync(wav)),imagePaths:[path.join(dir,'face.png')]}}]};
  f.board.STRUCTURE = {scenes:[{no:1,speakers:['speaker'],frames:{start:'opening.png'},
    speakerReferences:[{character:'speaker',path:'face.png'}],videoDirection:{emotion:'Hope.',openingPositions:[{character:'speaker',images:[1],position:'On the right.'}]}}]};
  const words = ['Will you marry me?', '', "It costs $&."];
  f.board.SCENES = words.map((line,i) => ({id:'card'+i,scene:1,
    shot:{size:'ms',angle:'eye'},visual:{action:['She proposes.','The listener lets go.','She opens the door.'][i]},
    narration:line?[{id:'line'+i,speaker:'speaker',delivery:'on_screen',tts:line}]:[]}));
  // Repeated words still belong to two distinct people in the correct shots.
  fs.writeFileSync(path.join(dir,'second.png'),png);
  const secondVoice = path.join(dir,'second.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=600:duration=1',secondVoice]);
  f.board.SB_DOC.characters.push({id:'guest',name:'Guest',tts,voiceReference:{path:secondVoice,tts,sha256:digest(fs.readFileSync(secondVoice)),imagePaths:[path.join(dir,'second.png')]}});
  const scene = f.board.STRUCTURE.scenes[0];
  scene.videoDirection.durationSeconds = 113 / 24;
  scene.speakers.push('guest');
  scene.speakerReferences.push({character:'guest',path:'second.png'});
  scene.videoDirection.openingPositions.push({character:'guest',images:[2],position:'On the left.'});
  f.board.SCENES[2].narration[0].speaker='guest';
  f.save();
  const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'native-turn-placement',args:{reserveUsd:0}},false);
  const prompt = plan.sceneRequest.prompt;
  const [opening,reaction,ending] = prompt.split('Then cut directly.');
  assert.ok(opening.includes('speaker (Image 1, Audio 1): "'+words[0]+'"'),opening);
  assert.doesNotMatch(reaction,/marry|costs/);
  assert.ok(ending.includes('guest (Image 2, Audio 2): "'+words[2]+'"'));
  assert.equal(prompt.split(words[0]).length,2);
  assert.equal(prompt.split(words[2]).length,2);
  assert.doesNotMatch(prompt,/Hold this view for about/);
  assert.match(opening,/Only the named on-screen speaker/);
  assert.match(reaction,/No foreground dialogue/);
  f.board.SCENES[2].narration[0].delivery = 'off_screen';
  f.save();
  const next = planVideo({episode:f.episode,sceneNo:1,requestId:'phone',args:{reserveUsd:0}},false);
  const call = next.sceneRequest.prompt.split('Then cut directly.').at(-1);
  assert.ok(call.includes('The voice stays off screen. Visible mouths stay closed.'));
  assert.ok(call.includes('Audio 2, off screen): "'+words[2]+'"'));

  Object.assign(f.board.SCENES[2].narration[0],{speaker:'guest',delivery:'on_screen',tts:words[0]});
  f.save();
  const second = planVideo({episode:f.episode,sceneNo:1,requestId:'echo',args:{reserveUsd:0}},false);
  const echo = second.sceneRequest.prompt.split('Then cut directly.');
  assert.ok(echo[0].includes('speaker (Image 1, Audio 1): "'+words[0]+'"'));
  assert.ok(echo[2].includes('guest (Image 2, Audio 2): "'+words[0]+'"'));
  f.board.SCENES[2].narration.push({id:'phone',speaker:'speaker',delivery:'off_screen',tts:'Come in.'});
  f.save();
  assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'offscreen-reply',args:{reserveUsd:0}},false),/shot_multiple_speakers/);
  f.board.SCENES[2].narration.pop();
  // A nearly full prompt drops optional pacing prose before sacrificing either bound quote.
  const padding = 'The lane is wet. '.repeat(Math.max(0,Math.floor((2050-second.sceneRequest.prompt.length)/17)));
  f.board.SCENES[0].visual.action += ' ' + padding;
  f.save();
  const compact = planVideo({episode:f.episode,sceneNo:1,requestId:'tight-budget',args:{reserveUsd:0}},false);
  assert.doesNotMatch(compact.sceneRequest.prompt,/Hold this view for about/);
  assert.equal(compact.sceneRequest.prompt.split(words[0]).length,3);
  assert.ok(compact.sceneRequest.prompt.length <= 2000);

});

test('an authored scene prompt names its references and takes the numbers the gateway gives them',async t=>{
 const f=await pinnedSpeakerScene(t,'reference');
 const input={episode:f.episode,sceneNo:1,requestId:'authored',args:{reserveUsd:0}};
 const compiled=planVideo(input,false);
 // The template is the planner's prompt with a name for every number; planned back as written it gives the same request.
 assert.match(compiled.promptTemplate,/\{hero\.face\}.*\{guest\.voice\}/s);
 assert.doesNotMatch(compiled.promptTemplate,/Image \d|Audio \d/);
 assert.ok(compiled.promptHeader.startsWith('Opening frame'));
 assert.equal(planVideo({...input,requestId:'round-trip',prompt:compiled.promptTemplate},false).args.prompt,compiled.args.prompt);
 assert.equal(numbered(compiled),compiled.sceneRequest.prompt);
 // The author's sentences go out as written after the opening positions this lane always states; only the names change.
 const own='{hero.face} waits by the left door and says with {hero.voice}, "You came." Then cut directly. {guest.image} answers with {guest.voice}, "I stayed."';
 assert.throws(()=>planVideo({...input,args:{...input.args,shots:[{id:'s1'}]}}),/scene_split_required/);
 assert.throws(()=>planVideo({...input,prompt:own}),/scene_prompt_mismatch/);
 f.board.STRUCTURE.scenes[0].videoDirection.prompt=own;
 f.save();
 const authored=planVideo({...input,prompt:own});
 const body='Image 1 waits by the left door and says with Audio 1, "You came." Then cut directly. Image 2 answers with Audio 2, "I stayed."';
 assert.ok(authored.sceneRequest.prompt.startsWith('Opening frame') && authored.sceneRequest.prompt.endsWith('\n\n'+body));
 assert.equal(numbered(authored),authored.sceneRequest.prompt);
 // The opening is shot 1's picture, not a reference, so every submitted reference is named here.
 assert.deepEqual(authored.promptIssues.map(issue=>issue.code),['text_policy_missing']);
 // The names follow the request itself: the guest's picture and the sample riding on it.
 const guest=authored.args.cast.find(member=>member.id==='guest');
 assert.deepEqual([path.basename(guest.images[0].imagePath),path.basename(guest.voicePath)],['guest.png','guest.wav']);
 assert.deepEqual(['guest.face','guest.voice'].map(key=>authored.promptSlots.find(slot=>slot.key===key).label),['Image 2','Audio 2']);
 assert.deepEqual(authored.voiceContinuity.speakers.find(s=>s.speaker==='guest').imageIndices,[2]);
 // A saved plan keeps the author's text, so a later rebuild resolves it again.
 const saved=JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',authored.id+'.json'),'utf8'));
 assert.equal(saved.authoredPrompt,own);
 assert.equal(saved.promptTemplate,undefined);
 let sent;
 await f.execute(authored,async(tool,args)=>{sent=args.prompt;return result;});
 assert.equal(sent,authored.args.prompt);
 delete f.board.STRUCTURE.scenes[0].videoDirection.prompt;
 f.save();
 // The author can retrieve the original edit. Scene mode sends the author's white space as written, so none is reported as normalized.
 const spaced=' \n'+own.replace(' waits','  waits\n')+'  \n';
 const normalized=planVideo({...input,prompt:spaced},false);
 assert.equal(normalized.authoredPrompt,spaced);
 assert.ok(!normalized.promptIssues.some(issue => issue.code === 'prompt_whitespace_normalized'));
 assert.ok(normalized.sceneRequest.prompt.endsWith('\n\n \n'+body.replace(' waits','  waits\n')+'  \n'));
 assert.equal(numbered(normalized),normalized.sceneRequest.prompt);
 assert.throws(()=>planVideo({...input,prompt:' \n '},false),/^Error: scene_prompt_empty: /);
 assert.throws(()=>planVideo({...input,prompt:'{friend.face} speaks.'},false),/placeholder_unresolved: \{friend\.face\}/);
 assert.throws(()=>planVideo({...input,prompt:own+' {sigh}'},false),/placeholder_unresolved: \{sigh\} is not a reference name/);
 assert.throws(()=>planVideo({...input,prompt:own+' '+'x'.repeat(9000)},false),/prompt_too_long: \d+ characters with the \d+-character opening header/);
 assert.throws(()=>planVideo({...input,prompt:own+' 문이 열린다.'},false),/video_prompt_language/);
 assert.throws(()=>planVideo({...input,args:{reserveUsd:0,prompt:own}},false),/scene_video_prompt/);
 // A scene without direction takes an authored prompt the same way; the silent-picture sentence it leaves out is reported.
 const plain=fixture(t);
 const quiet=planVideo({episode:plain.episode,sceneNo:1,requestId:'quiet',operation:'image',args:{durationSeconds:8},prompt:'A calm street at dawn.'},false);
 assert.equal(quiet.args.prompt,'A calm street at dawn.');
 assert.deepEqual(quiet.promptIssues.map(issue=>issue.code),['silent_direction_missing']);
 // A spoken line with braces or a number in it is the board's text, and the model reads it as written.
 const line=f.board.SCENES[0].narration[0];
 line.tts='{a} Image 1';f.save();
 const braced=planVideo(input,false);
 assert.ok(braced.sceneRequest.prompt.includes('"{a} Image 1"'));
 // Sending a template back unchanged reproduces its plan, with that line and without it.
 const back=planVideo({...input,prompt:braced.promptTemplate},false);
 assert.deepEqual([back.args.prompt,back.promptIssues],[braced.args.prompt,undefined]);
 line.tts='You came.';f.save();
 const again=planVideo({...input,prompt:compiled.promptTemplate},false);
 assert.deepEqual([again.args.prompt,again.promptIssues],[compiled.args.prompt,undefined]);
});

test('a remote H3 take retains voice versions, transcript errors and the selected scene source',async t=>{
 const f=await pinnedSpeakerScene(t,'reference',['guest','hero'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 const board=path.join(f.episode,'storyboard');
 f.board.SCENES[1].referenceImage='hero.png';
 const actor=f.board.SB_DOC.characters[0];
 actor.character={speech:{timbre:{status:'confirmed',value:'Warm and airy'}}};
 const line=f.board.SCENES[0].narration[0];
 line.acting={vocal:'Whisper with relief.'}; line.tts='Where have you been today?';
 fs.writeFileSync(path.join(board,'audition.json'),JSON.stringify({sampleText:'Where have you been all day?',candidates:[{audioSha256:actor.voiceReference.sha256,tts:actor.tts}]}));
 f.save();
 const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'old',maxCostUsd:0},true);
 assert.deepEqual(plan.voiceContinuity.speakers.map(s=>[s.speaker,s.audioIndex]),[['guest',1],['hero',2]]);
 assert.equal(plan.voiceContinuity.speakers[0].voiceRevision,actor.voiceReference.sha256);
 assert.match(plan.args.prompt,/Warm and airy/);
 assert.match(plan.args.prompt,/Whisper with relief/);
 assert.ok(plan.directionWarnings.some(w=>w.includes('voice_sample_overlap: guest') && w.includes('where have you been')));
 const source=path.join(plan.args.outputPath,plan.args.filename);
 fs.mkdirSync(plan.args.outputPath,{recursive:true});
 const bytes=writeTinyMp4(plan.args.outputPath,plan.args.filename);
 const sha=digest(bytes);
 fs.writeFileSync(source+'.astra-genai.json',JSON.stringify({sha256:sha}));
 const completed=p=>videoTransaction(f.episode,state=>{state.jobs[p.requestId]={planId:p.id,tool:p.tool,requestId:p.requestId,shotId:p.shotId,status:'completed',reserveUsd:0};});
 completed(plan);
 const request={episode:f.episode,requestId:'old',mediaSha256:sha};
 const cmp=await videoStatus({...request,action:'compare_dialogue',lineId:line.id,transcript:line.tts+' Again.'});
 assert.deepEqual([cmp.insertions,cmp.deletions,cmp.substitutions],[1,0,0]);
 const check=await videoStatus({...request,action:'check_voice'});
 assert.equal(check.voiceReferenceCheck.delivered.status,'unmeasured');
 const choose={...request,action:'select_take',planId:plan.id};
 await assert.rejects(videoStatus({...choose,mediaSha256:'0'.repeat(64)}),/mismatch/);
 await assert.rejects(videoStatus(choose),/scene_dialogue_mismatch/);
 const beforeCorrection=await videoStatus({episode:f.episode});
 assert.equal(beforeCorrection.candidates.find(c=>c.planId===plan.id).dialogueChecks[0].insertions,1);
 await videoStatus({...request,action:'compare_dialogue',lineId:line.id,transcript:line.tts});
 assert.deepEqual((await videoStatus(choose)).selected.nativeSpeechShotIds,plan.shotIds);
 const newer=planVideo({episode:f.episode,sceneNo:1,requestId:'new',maxCostUsd:0},true);
 fs.copyFileSync(source,path.join(newer.args.outputPath,newer.args.filename)); completed(newer);
 const report=await videoStatus({episode:f.episode});
 assert.deepEqual(report.candidates.filter(c=>c.selected).map(c=>c.requestId),['old']);
 assert.ok(report.candidates.find(c=>c.selected).voiceContinuity.speakers[0].sample);
 const readTakes=require('../../skills/produce/references/scene-takes.js').selectedSceneTakes;
 assert.deepEqual(readTakes(board,f.board.SCENES).map(p=>p.source),[source]);
 fs.appendFileSync(source,'changed');
 assert.throws(()=>readTakes(board,f.board.SCENES),/scene_take_stale/);
 assert.equal((await videoStatus({episode:f.episode})).candidates.filter(c=>c.selected).length,0);
 await assert.rejects(videoStatus({...choose,action:'clear_take',mediaSha256:'0'.repeat(64)}),/scene_take_mismatch/);
 assert.equal((await videoStatus({...choose,action:'clear_take'})).cleared.planId,plan.id);
 assert.deepEqual(readTakes(board,f.board.SCENES).map(take=>[take.requestId,take.selection]),[['new','automatic']]);
});

test('one untimed H3 shot preserves its spoken words, speaker and original soundtrack',async t=>{
 const f=await pinnedSpeakerScene(t,'reference',['hero'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72]);
 const board=path.join(f.episode,'storyboard'),work=path.join(f.episode,'.work'),store=path.join(work,'video-routing');
 const input={episode:f.episode,sceneNo:1,requestId:'one-voice',maxCostUsd:0,args:{h3BackgroundMusic:false}};
 const continuity=f.board.STRUCTURE.scenes[0].videoDirection.referenceContinuity;
 continuity.opening='The door is shut.';
 continuity.closing='The door is shut.';
 f.board.SCENES[0].visual.action='The host opens the door to look outside.';
 f.save();
 const preview=planVideo(input,false);
 const lockDir=path.join(store,'scene-prompts','1');
 fs.mkdirSync(lockDir,{recursive:true});
 const lockPrefix=path.join(lockDir,preview.contextRevision+'.voice-v2.h3-music-');
 const archivedDigest=digest('previous compiler output');
 fs.writeFileSync(lockPrefix+'on-v4.camera-path-v1',archivedDigest);
 const plan=planVideo(input,true);
 assert.equal(fs.readFileSync(lockPrefix+'on-v4.camera-path-v1','utf8'),archivedDigest);
 assert.equal(fs.readFileSync(lockPrefix+'off-v5.camera-path-v1.reference-roles-v1.cast-v1.h3-framing-v2','utf8'),digest(JSON.stringify(plan.args.prompt)));
 assert.equal(plan.args.prompt.split('{s1.image}').length-1,1);
 assert.match(plan.args.prompt,/Opening composition[^\n]*\nThe door is shut\.[\s\S]*opens the door[\s\S]*Closing state: The door is shut\./);
 const line=f.board.SCENES[0].narration[0],turn=plan.sceneRequest.shots[0].dialogue[0];
 assert.deepEqual([turn.speaker,turn.lineId,turn.text],[line.speaker,line.id,line.tts]);
 const source=path.join(plan.args.outputPath,plan.args.filename);
 fs.mkdirSync(plan.args.outputPath,{recursive:true});
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=1','-f','lavfi','-i','sine=d=1','-c:v','libx264','-c:a','aac','-shortest',source]);
 const sha=digest(fs.readFileSync(source));
 fs.writeFileSync(source+'.astra-genai.json',JSON.stringify({sha256:sha}));
 const completed=(id,requestId)=>videoTransaction(f.episode,state=>{state.jobs[requestId]={planId:id,tool:plan.tool,requestId,shotId:plan.shotId,providerId:'gateway-'+requestId,status:'completed',reserveUsd:0};});
 completed(plan.id,input.requestId);
 const request={episode:f.episode,requestId:input.requestId,mediaSha256:sha};
 const compare={...request,action:'compare_dialogue',transcript:line.tts,lineId:line.id};
 const comparison=await videoStatus(compare);
 assert.deepEqual([comparison.insertions,comparison.deletions,comparison.substitutions],[0,0,0]);
 const {selected} = await videoStatus({...request,action:'select_take',planId:plan.id});
 assert.equal(selected.generationId,'gateway-'+request.requestId);
 assert.deepEqual(selected.nativeSpeechShotIds,[plan.shotId]);
 assert.equal(selected.h3BackgroundMusic,false);
 const shot={...f.board.SCENES[0],visual:{clip:source}};
 fs.writeFileSync(path.join(work,'segs.tsv'),['0','0',source,line.tts,line.tts].join('\t')+'\n');
 const verify=require('../../skills/produce/references/verify-build-plan.js').verifyManifest;
 assert.throws(()=>verify(work,board,[shot]),/scene_take_soundtrack/);
 shot.sound={audioSource:'video'};
 assert.equal(verify(work,board,[shot])[source],sha);
 // Historical signed templates predate per-shot dialogue. Recover words even
 // after the board changes; use current line IDs only for the original revision.
 const old=JSON.parse(fs.readFileSync(path.join(store,'plans',plan.id+'.json')));
 delete old.id; delete old.sceneRequest.shots[0].dialogue; delete old.voiceContinuity;
 old.requestId='archived-one'; old.id=(await import('../dist/routing-files.js')).routingHash(old);
 fs.writeFileSync(path.join(store,'plans',old.id+'.json'),JSON.stringify(old)); completed(old.id,old.requestId);
 assert.equal((await videoStatus({...compare,requestId:old.requestId})).expected,line.tts);
 f.board.SCENES[0].narration[0].tts='Another day.'; f.save();
 assert.equal((await videoStatus({...compare,lineId:undefined,requestId:old.requestId})).expected,'You came.');
 await assert.rejects(videoStatus({...compare,requestId:old.requestId}),/unambiguous/);
});

test('new H3 takes preserve speech and source music while all new score goes to ACE', async t => {
 const f = await pinnedSpeakerScene(t, 'reference', ['hero'], {engine:'astra-genai',model:'minimax-h3',resolution:'288x512'}, [144]);
 const scene=f.board.STRUCTURE.scenes[0];
 scene.videoDirection.emotion = 'Reunion in a quiet room. No captions, titles or background music.';
 scene.videoDirection.sound = 'Rain patters on the roof. Use a quiet instrumental background score after the door closes. Music plays from the radio.';
 f.board.PRODUCTION.h3BackgroundMusic=true; f.save();
 const plan=(requestId,args={})=>planVideo({episode:f.episode,sceneNo:1,requestId,maxCostUsd:0,args},true);
 const wire=plan=>genaiSceneBody(plan.args,file=>'asset://'+path.basename(file)).input.prompt;
 const first=plan('default');
 assert.equal(first.h3BackgroundMusic,false);
 assert.equal(first.args.generateAudio,true);
 assert.match(wire(first),/No background music/);
 assert.match(wire(first),/Rain patters on the roof/);
 assert.match(wire(first),/Music plays from the radio/);
 assert.match(wire(first),/You came/);
 assert.doesNotMatch(wire(first),/quiet instrumental background score/);
 f.board.MUSIC = {theme:{identity:{worldSource:'the tabletop radio',sourceScenes:[1]}}};
 scene.videoDirection.sound='The radio switch clicks and she turns toward it.';
 f.save();
 const radioPlan=plan('selected-radio');
 assert.match(wire(radioPlan),/tabletop radio.*Leave its song silent/);
 assert.match(wire(radioPlan),/radio switch clicks/);
 assert.match(wire(radioPlan),/You came/);
 scene.videoDirection.sound='Music plays from the tabletop radio.';
 f.save(); assert.throws(()=>plan('generated-selected-radio'),/editor supplies/);
 delete f.board.MUSIC;
 scene.videoDirection.sound='Rain patters on the roof. Use a quiet instrumental background score after the door closes. Music plays from the radio.';
 f.save();
 assert.equal(plan('default').id,first.id);
 assert.throws(()=>plan('take-override',{h3BackgroundMusic:true}),/scene_music_conflict/);
 assert.throws(()=>plan('invalid',{h3BackgroundMusic:'false'}),/boolean/);
 f.board.STORY={...f.board.STORY,authoring:'story-first'};
 for(const projectPreference of [true,false]) {
   f.board.PRODUCTION.h3BackgroundMusic=projectPreference;
   scene.music={decision:'native',reason:'Historical native take'};f.save();
   assert.throws(()=>plan('new-native-'+projectPreference),/ACE recording/);
   for(const decision of ['none','score',undefined]) {
     if(decision)scene.music={decision,reason:'Only native dialogue'};else delete scene.music;
     f.save();assert.equal(plan('dry-'+projectPreference+'-'+decision).h3BackgroundMusic,false);
     assert.throws(()=>plan('force-'+decision,{h3BackgroundMusic:true}),/scene_music_conflict/);
   }
 }
 scene.videoDirection.prompt=first.promptTemplate.replace('No background music. Preserve the sounds made within the scene.',
   'Include audible instrumental background music suited to the scene.');
 f.save();assert.throws(()=>plan('stale-scored-prompt'),/scene_music_conflict/);
 for(const instruction of ['Generate instrumental background music during the reveal.',
   'An orchestral score swells as the door opens.', 'No background music until the reveal.',
   'Add music for the reveal.', 'No music until the reveal.', 'Music: soft strings under the dialogue.',
   'A driving soundtrack builds under the chase.', 'Compose a melancholic score for the reveal.',
   'The score should swell under the dialogue.', 'Music: none until the reveal.', 'No speech or music until the rider falls.',
   'The radio plays music and add a cinematic cue under the dialogue.', 'Add a piano score.',
   'Soft strings rise beneath her last words.', 'Fade in a piano underneath the dialogue.']) {
   scene.videoDirection.prompt=first.promptTemplate+'\n'+instruction; f.save();
   assert.throws(()=>plan('conflicting-direction'),/scene_music_conflict/);
 }
 const localSound='No speech or music. No dialogue, narration, or background music. Background music: none. Background music plays from the radio. Music is heard from the radio. The radio music cuts out when she pulls the plug. The violinist plays orchestral music in the square. She opens a music box. He checks the score.';
 scene.videoDirection.prompt=first.promptTemplate+'\n'+localSound;f.save();
 assert.ok(wire(plan('diegetic-radio')).includes(localSound));
 scene.videoDirection.prompt=first.promptTemplate.replace('No background music. Preserve the sounds made within the scene.','She reads the label "No background music".');f.save();
 assert.match(wire(plan('quoted-music-guard')),/No background music\. Preserve the sounds made within the scene\./);
 delete scene.videoDirection.prompt;
 scene.videoDirection.sound='Generate instrumental background music during the reveal.';f.save();
 assert.throws(()=>plan('conflicting-scene-sound'),/scene_music_conflict/);
 scene.videoDirection.sound='No background music, only the wind and the radio.';
 scene.videoDirection.emotion='She reads the message "Be still. No music. Come back."'; f.save();
 assert.match(wire(plan('radio')),/Environmental sound: only the wind and the radio\./i);
 assert.ok(wire(plan('quotation')).includes('"Be still. No music. Come back."'));
 f.board.SCENES[0].narration=[];scene.speakers=[];f.save();
 const silent=plan('silent',{generateAudio:false});
 assert.equal(silent.args.generateAudio,false);
 assert.equal(silent.h3BackgroundMusic,false);
 const other = fixture(t, {engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'});
 other.board.STRUCTURE.scenes[0].music = {decision:'native',reason:'Use H3 audio.'};
 other.save();
 assert.throws(() => planVideo({episode:other.episode,sceneNo:1,requestId:'other-model',maxCostUsd:0}), /scene_native_music_unsupported/);
});

test('H3 previews the saved shot against its physical route before submitting', t => {
 const f = fixture(t,{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'});
 const scene = {no:1,directionDefaults:{cameraPolicy:'The camera tracks alongside the wagon.'},
   videoDirection:{openingPositions:[],emotion:'Tense anticipation.',h3Pacing:{seconds:5},referenceContinuity:{
     opening:'A wagon waits at the arch.',bridge:'The wagon enters the town.',closing:'The wagon reaches the inner street.',
     groups:[{throughCard:1,action:'The wagon enters the town.'}]}}};
 const card = {id:'s1',scene:1,referenceImage:'opening.png',shot:{render:{mode:'generated_video'}},
   visual:{camera:{movement:'truck parallel to the subject',target:'the wagon',path:'Track beside the wagon through the arch to the inner street.'}}};
 f.board.STRUCTURE.scenes = [scene];
 f.board.SCENES = [card];
 const check = (words, id) => {
   scene.videoDirection.prompt = '[Shot 1] {s1.image} ' + words;
   f.save();
   const planned = planVideo({episode:f.episode,sceneNo:1,requestId:id,maxCostUsd:0}, false);
   assert.ok(planned.args.prompt.includes(words));
   return planned.directionWarnings.filter(w => w.startsWith('h3_camera_'));
 };
 assert.deepEqual(check('The camera trucks beside the wagon through the arch and stops on the inner street.','valid'),[]);
 assert.match(check('The wagon enters the inner street. The camera trucks alongside a flag on the roof.','wrong-route').join(' '),/h3_camera_path_unconfirmed: s1/);
 assert.match(check('The wagon crosses the arch. The camera pans right.','wrong-family').join(' '),/h3_camera_contradicted: s1/);
 assert.throws(()=>planVideo({episode:f.episode,sceneNo:1,requestId:'production-wrong-family',maxCostUsd:0}),/scene_camera_conflict/);
 assert.match(check('The wagon moves through the arch to the inner street.','actor-only').join(' '),/h3_camera_missing: s1/);
 delete card.visual.camera;
 assert.match(check('The wagon enters town.','scene-policy').join(' '),/h3_camera_route_unconfirmed/);
 // Each part owns its local moves. The whole-scene policy also names the other part.
 scene.directionDefaults.cameraPolicy='Truck beside the wagon, then dolly out on the driver.';
 scene.videoDirection.camera='Truck beside the wagon.';
 card.visual.camera={movement:'truck parallel to the subject'};
 const later=structuredClone(card);
 later.id='s2'; later.visual.camera={movement:'dolly out'};
 f.board.SCENES.push(later);
 scene.videoDirection.prompt='[Shot 1] {s1.image} The camera trucks beside the wagon.';
 scene.parts=[{from:'s2',videoDirection:{...scene.videoDirection,camera:'Dolly out on the driver.',
   prompt:'[Shot 1] {s2.image} The camera dollies out from the driver.'}}];
 f.save();
 for (const part of ['A','B']) {
   const plan=planVideo({episode:f.episode,sceneNo:1,part,requestId:'parts-'+part,maxCostUsd:0},false);
   assert.deepEqual(plan.directionWarnings.filter(w=>w.startsWith('h3_camera_')),[]);
 }

});

test('a silent H3 scene can use its shot picture as the only composition', async t => {
 const f = fixture(t,{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'});
 const scene = {no:1,videoDirection:{openingPositions:[],emotion:'Stillness.',h3Pacing:{seconds:5},referenceContinuity:{
   opening:'A letter on the sill.',bridge:'A gust reaches the paper.',closing:'The sill is bare.',
   groups:[{throughCard:1,action:'The letter blows out the window.'}]}}};
 const card = {id:'s1',scene:1,referenceImage:'opening.png',shot:{render:{mode:'generated_video'}},visual:{action:'The letter lifts.'}};
 f.board.STRUCTURE.scenes = [scene];
 f.board.SCENES = [card]; f.save();
 const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'single-picture',maxCostUsd:0},false);
 assert.deepEqual(plan.args.references.map(ref => ref.id),[card.id]);
 assert.equal(plan.sceneRequest.shotReferenceImages[0].submitted,true);
 assert.deepEqual(plan.sceneRequest.cuts,[]);
 scene.exitTransition = {transition:'dissolve',transitionSeconds:.375,reason:'The next room comes into view.'};
 f.save();
 const exitPlan = planVideo({episode:f.episode,sceneNo:1,requestId:'exit-picture',maxCostUsd:0},false);
 assert.equal(exitPlan.sceneRequest.frameCount,141);
 assert.match(exitPlan.args.prompt,/keep filming the closing picture/);
 card.duration = 10;
 f.save();
 const longerBody = planVideo({episode:f.episode,sceneNo:1,requestId:'longer-body',maxCostUsd:0},false);
 assert.equal(longerBody.sceneRequest.frameCount,260);
 scene.exitTransition.transition = 'dip';
 delete scene.exitTransition.transitionSeconds;
 f.save();
 const dip = planVideo({episode:f.episode,sceneNo:1,requestId:'dip-picture',maxCostUsd:0},false);
 assert.match(dip.sceneRequest.prompt,/normal exposure through the last frame/);
 scene.exitTransition = {transition:'dissolve',transitionSeconds:.375,reason:'The next room comes into view.'};
 scene.videoDirection.h3Pacing.seconds = 14.3;
 f.save();
 assert.throws(() => planVideo({episode:f.episode,sceneNo:1,requestId:'exit-limit',maxCostUsd:0},false),/scene_duration_exceeded/);

});

test('gateway H3 plans ordered shot pictures with only a whole-scene duration', async t => {
 const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'});
 const [host, guest] = f.board.SCENES;
 const direction = f.board.STRUCTURE.scenes[0].videoDirection;
 delete host.duration;
 delete guest.duration;
 guest.referenceImage = 'guest.png';
 host.narration[0].tts = 'Wait for 2 seconds.';
 direction.referenceContinuity.bridge = 'Track the visitor for 1.4 seconds, then follow the hand. 0-3 seconds the door opens. At the 4-second mark, the lamp lights up. The latch clicks at [00:04].';
 direction.emotion = 'Frame in [9:16] for 80s nostalgia.';
 guest.visual.action = 'By three seconds, her hand reaches a sign that reads "Open for 3 seconds".';
 const dir = path.join(f.episode,'storyboard');
 fs.copyFileSync(path.join(dir,'opening.png'),path.join(dir,'key.png'));
 const insert = {id:'insert',scene:1,referenceImage:'key.png',shot:{size:'cu',render:{mode:'generated_video'}},visual:{
   action:'The key turns.',references:[{id:'key-view',path:'key.png',role:'composition',use:'video',purpose:'The key in the lock.'}]}};
 f.board.SCENES.splice(1,0,insert);
 direction.referenceContinuity.groups[0].throughCard = 3;
 f.save();
 const input = {episode:f.episode,sceneNo:1,requestId:'untimed',maxCostUsd:0};
 assert.throws(() => planVideo(input,false), /scene_duration_required.*h3Pacing.seconds/);
 const override = planVideo({...input,args:{pacing:{seconds:9}}},false);
 direction.h3Pacing = {seconds:9};
 f.save();
 const plan = planVideo(input,false), request = plan.sceneRequest;
 assert.deepEqual(plan.args,override.args);
 const wire = genaiSceneBody(plan.args,file => 'asset://' + path.basename(file)).input;
 assert.deepEqual(wire.shots,[{id:'duration',seconds:226/24}]);
 assert.deepEqual(wire.references.map(ref => ref.id), ['key-view',host.id,guest.id]);
 assert.deepEqual(request.shots.map(shot => shot.shotId),[host.id,'insert',guest.id]);
 assert.equal(request.frameCount,226);
 assert.ok(request.shots.every(shot => !('startFrame' in shot) && !('endFrame' in shot)));
 assert.ok([...request.cuts,...request.images].every(row => !('frame' in row)));
 assert.deepEqual(request.cuts.map(cut => [cut.from,cut.to]),[[host.id,'insert'],['insert',guest.id]]);
 assert.deepEqual(request.shotReferenceImages.map(pic => [pic.shotId,pic.submitted]),[[host.id,true],['insert',true],[guest.id,true]]);
 const sections = wire.prompt.split(/^\[Shot \d+\]$/m);
 assert.match(sections[1], /"Wait for 2 seconds\."/);
 assert.match(sections[2], /composition guide[\s\S]*The key turns/);
 assert.match(sections[3], /her hand reaches a sign that reads "Open for 3 seconds"/i);
 assert.match(sections[0], /Track the visitor, then follow the hand/);
 assert.match(sections[0], /the door opens.*the lamp lights up.*The latch clicks\./i);
 assert.match(sections[0], /Frame in \[9:16\] for 80s nostalgia\./);
 assert.doesNotMatch(wire.prompt,/1\.4 seconds|by three seconds|0-3 seconds|4-second mark|00:04/i);
 assert.equal(sceneVideoTiming(f.board,f.episode)[0].status,'fits');
 // An existing card may retain an editorial interval. It does not change this take.
 guest.duration = 4;
 guest.timeline = {startFrame:96,endFrame:192,transition:'whip_pan',transitionCue:'At 2 seconds, pan to the lock.',framing:'Eye level.',action:guest.visual.action};
 f.save();
 const mixed = planVideo(input,false);
 assert.deepEqual(mixed.args.shots,plan.args.shots);
 assert.deepEqual(mixed.args.references,plan.args.references);
 assert.ok(mixed.sceneRequest.shots.every(shot => !('startFrame' in shot)));
 assert.equal(mixed.sceneRequest.cuts.at(-1).transitionCue, 'pan to the lock.');
 assert.equal(mixed.sceneRequest.shots.at(-1).transitionCue, mixed.sceneRequest.cuts.at(-1).transitionCue);
 guest.timeline.endFrame = 496;
 f.save();
 assert.equal(sceneVideoTiming(f.board,f.episode)[0].status,'split_required');
 assert.throws(() => planVideo(input,false),/scene_duration_exceeded/);
 delete guest.timeline;
 delete insert.referenceImage;
 f.save();
 assert.throws(() => planVideo(input,false),/shot_image_required.*insert/);
});

test('H3 compiles the storyboard compositions, spatial bridge, grouped dialogue and pinned voices', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 f.board.SCENES[1].referenceImage='guest.png';
 const direction=f.board.STRUCTURE.scenes[0].videoDirection;
 const second = f.board.SCENES[1];
 const rain = 'Rain taps against the window throughout.';
 const latch = 'The door latch clicks as her hand leaves the handle.';
 second.timeline = {startFrame:72,endFrame:144,transition:'whip_pan',
   transitionCue:'Pan right through the blur and land on the guest beside the window.',
   framing:'Low angle.', action:'The guest raises her hand.',
   openingPositions:[{character:'guest',images:[],position:'She stands by the near window.'}]};
 const tracking = {movement:'tracking backward in front of the subject', target:'the guest',
   cue:'the bell rings', path:'Keep her face centered as the window frames slide past.', speed:'slow', amplitude:'small', end:'Keep her face and her hand at her pocket in view.'};
 second.visual.camera = tracking;
 f.board.STRUCTURE.scenes[0].directionDefaults = {camera:'camera.static',cameraPolicy:'Keep the doorway on screen left.',axis:'Stay on the audience side.'};
 f.board.STORY = {...f.board.STORY, language:'vi'};
 for (const card of f.board.SCENES) for (const line of card.narration) line.language = 'en';
 second.visual.action = 'Bé giơ tay đón khách.';
 second.shot = {...second.shot, videoDesign:{motion:{visibleChange:'The drawer opens.',beats:[{at:0.5,state:'Her hand catches the falling key.'}]}}};
 second.performance = [{kind:'action',withGroup:1,text:'Cô xoay chìa khóa.',videoDirection:'Her wrist turns.'}];
 direction.sound = ' ';
 second.sound = {diegetic:''};
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'first-take',maxCostUsd:0};
 const withoutSound = planVideo(input,false).args.prompt;
 assert.doesNotMatch(withoutSound, /^(?:Environmental sound|Sound):/m);
 direction.sound = rain;
 f.board.SCENES[0].sound = {diegetic:rain,perspective:'near'};
 second.sound = {diegetic:latch};
 f.save();
 const auto = planVideo(input,false);
 const wire = genaiSceneBody(auto.args, file => 'asset://' + path.basename(file));
 const sections = wire.input.prompt.split(/^\[Shot \d+\]$/m);
 assert.match(sections[0], /Across shots 1–2: The visitor returns\./);
 assert.ok(sections.slice(1).every(section => !section.includes('The visitor returns.')));
 assert.deepEqual(sections.map(section => [section.split(rain).length - 1, section.split(latch).length - 1]),
   [[1,0], [0,0], [0,1]], 'rain belongs to the scene and the latch belongs to shot 2');
 assert.match(sections[1], /Sound perspective: close to the subject/);
 // A previous compiler locked a different prompt under the same board revision.
 const previousLock = path.join(f.episode,'.work/video-routing/scene-prompts/1',auto.contextRevision+'.voice-v2.h3-sound-v1');
 fs.mkdirSync(path.dirname(previousLock), {recursive:true});
 const previousDigest = digest(JSON.stringify(withoutSound));
 fs.writeFileSync(previousLock, previousDigest);
 assert.equal(planVideo(input,true).args.prompt, wire.input.prompt);
 assert.equal(fs.readFileSync(previousLock,'utf8'), previousDigest);
 assert.match(wire.input.prompt,/The visitor comes through the same door/);
 assert.equal(wire.input.shots.length,1);
 assert.doesNotMatch(wire.input.prompt,/Then cut|Shot [0-9]+:|for about/);
 const paced=planVideo({...input,args:{pacing:{seconds:9,brief:'A reunion feels bittersweet.'}}},false);
 assert.throws(() => planVideo({...input,args:paced.sourceArgs}), /scene_prompt_mismatch/);
 const free=genaiSceneBody(paced.args,file=>'asset://' + path.basename(file)).input;
 assert.deepEqual(free.shots,[{id:'duration',seconds:226/24}]);
 assert.equal(paced.sceneDurationSeconds,226/24);
 assert.deepEqual(free.references.slice(-2).map(ref=>ref.id),paced.shotIds);
 assert.match(free.prompt,/A reunion feels bittersweet/);
 assert.match(free.prompt,/You came/);
 assert.doesNotMatch(free.prompt,/for about|At [\d.]+ seconds/);
 assert.doesNotMatch(free.prompt,/Bé giơ tay|Cô xoay/);
 assert.match(free.prompt,/Low angle/);
 assert.match(free.prompt,/near window/);
 assert.match(free.prompt,/the bell rings.*slowly tracks backward ahead of the guest.*small amplitude/i);
 assert.match(free.prompt,/You came[\s\S]+raises her hand[\s\S]+I stayed/);
 assert.match(free.prompt,/her hand at her pocket/);
 assert.match(free.prompt,/Pan right through the blur/);
 const [sceneRules, firstShot, secondShot] = free.prompt.split(/\[Shot \d+\]/);
 assert.match(sceneRules,/Keep the doorway on screen left/);
 assert.match(sceneRules,/Stay on the audience side/);
 assert.doesNotMatch(firstShot + secondShot,/Stay on the audience side/);
 assert.doesNotMatch(sceneRules,/static frame|tracks backward/);
 assert.match(firstShot,/static frame[\s\S]+You came/);
 assert.doesNotMatch(firstShot,/tracks backward|hand at her pocket|window frames slide past/);
 assert.match(secondShot,/window frames slide past/);
 assert.doesNotMatch(free.prompt,/short pause on the opening and closing/);
 assert.match(secondShot,/tracks backward[\s\S]+hand at her pocket[\s\S]+I stayed/);
 assert.doesNotMatch(secondShot,/static frame/);
 assert.doesNotMatch(secondShot,/0\.5 s into this shot/);
 for (const cue of ['The drawer opens.', 'Her wrist turns.', 'Her hand catches the falling key.']) {
   assert.ok(secondShot.includes(cue),cue);
   assert.ok(!(sceneRules + firstShot).includes(cue),cue);
 }
 second.visual.camera = {movement:'static'};
 f.save();
 const held = genaiSceneBody(planVideo(input,false).args,file=>'asset://' + path.basename(file)).input;
 assert.match(held.prompt,/camera holds a static frame/);
 assert.doesNotMatch(held.prompt,/tracks backward ahead/);
 assert.deepEqual(held.shots,wire.input.shots);
 second.visual.camera = tracking;
 f.save();
 const endpoints=planVideo({...input,args:{pacing:{seconds:9,brief:'A reunion.',endpoints:{
   openingSpeaker:'hero',closingSpeaker:'guest',beats:['He arrives.','She welcomes him.']}}}},false);
 const boundary=genaiSceneBody(endpoints.args,file=>'asset://' + path.basename(file)).input;
 assert.deepEqual(boundary.references,[]);
 assert.equal(boundary.cast.flatMap(person=>person.images).length,2);
 assert.ok(boundary.cast.every(person=>person.voice));
 assert.match(boundary.prompt,/The visitor returns/);
 assert.doesNotMatch(boundary.prompt,/cut directly/i);
 direction.h3Pacing={seconds:9,brief:'A reunion feels bittersweet.'}; f.save();
 assert.deepEqual(planVideo(input,false).args,paced.args);
 delete direction.h3Pacing; f.save();
 assert.equal(numbered(auto),auto.sceneRequest.prompt);
 const dialogue = ['{hero.face} speaks in the voice of {hero.voice}: "You came."',
   'Cut directly. {guest.face} speaks in the voice of {guest.voice}: "I stayed."'];
 direction.prompt=dialogue.join('\n'); f.save();
 assert.throws(()=>planVideo(input),/scene_camera_scope/);
 const numberedDraft = dialogue.map((line,i) => '[Shot '+(i+1)+'] '+line).join('\n');
 direction.prompt=numberedDraft; f.save();
 assert.throws(()=>planVideo(input),/scene_camera_missing/);
 direction.prompt=bindDraftCamera(numberedDraft,[{shotId:f.board.SCENES[0].id,movement:'static'},{shotId:second.id,...tracking}]);
 f.save();
 const p=planVideo(input);
 assert.match(p.args.prompt,/"You came\."[\s\S]*"I stayed\."/);
 assert.doesNotMatch(p.args.prompt,/Spatial continuity/);
 assert.deepEqual(p.args.references.map(ref=>ref.id),p.shotIds);
 assert.deepEqual(p.args.cast.map(c=>c.id),['hero','guest']);
 assert.ok(p.args.cast.every(c=>c.voicePath.endsWith('-32000.wav')));
 assert.equal(p.args.outputPath, path.join(f.episode, 'storyboard/video'));
 const candidate = planVideo({...input, args:{outputPath:'output/candidates'}}, false);
 assert.equal(candidate.args.outputPath, path.join(f.episode, 'output/candidates'));
 assert.throws(() => planVideo({...input, args:{outputPath:path.join(f.root, 'output')}}, false),
   /Video output must stay inside the selected episode/);
 assert.equal(planVideo({...input,requestId:'second-take'}).args.prompt,p.args.prompt);
 assert.throws(()=>planVideo({...input,requestId:'suffix',prompt:'Only the second shot.'}),/scene_prompt_mismatch/);
 second.visual.frames = {storyboardKeyframes:[{file:'opening.png',startFrame:90}]};
 f.save();
 assert.throws(() => planVideo(input, false), /scene_inputs_unsupported/);
 delete second.visual.frames;
 direction.referenceContinuity.groups[0].throughCard=1; f.save();
 assert.throws(() => planVideo(input,false),/scene_reference_continuity/);
 delete direction.referenceContinuity; f.save();
 assert.throws(() => planVideo(input,false),/scene_reference_continuity/);
 direction.prompt = p.args.prompt;
 direction.dialogueVoice = 'model_generated';
 f.save();
 assert.throws(() => planVideo(input, false), /voice_lane_required/);
});

test('H3 preview pairs the storyboard action with the transmitted direction and resolves a held payoff on its own shot', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72]);
 const card=f.board.SCENES[0], direction=f.board.STRUCTURE.scenes[0].videoDirection;
 const switches='바텐더가 전등을 차례로 끈다.', earth='창밖에 지구가 보인다.';
 card.visual.action=switches;
 card.narration[0].language='en';
 card.performance=[{kind:'action',text:switches},{kind:'action',text:earth}];
 direction.referenceContinuity={opening:'Only the bar is in view.',bridge:'He walks toward the window.',
   closing:'Earth fills the window.',groups:[{throughCard:1,action:'The bartender closes the bar.'}]};
 f.board.STORY={...f.board.STORY,language:'ko',reveal:'held',payoff:{shot:1,event:2,quote:earth}};
 const plan=()=>{f.save();return planVideo({episode:f.episode,sceneNo:1,requestId:'reveal',maxCostUsd:0},false);};
 const take=plan(), preview=take.viewingIntent;
 assert.deepEqual([preview.opening,preview.bridge,preview.closing,preview.closingGuide],[
   'Only the bar is in view.','He walks toward the window.','Earth fills the window.','text_only']);
 assert.deepEqual(preview.payoff,{shotId:card.id,event:2,quote:earth,reveal:'held'});
 assert.deepEqual(preview.shots,[{shotId:card.id,sourceAction:switches+' '+earth,modelAction:'',
   groupAction:'The bartender closes the bar.',usesGroupAction:true}]);
 assert.ok(take.sceneRequest.prompt.includes(preview.shots[0].groupAction));
 assert.doesNotMatch(take.sceneRequest.prompt,/바텐더|지구/);
 assert.ok(take.directionWarnings.some(w=>w.startsWith('scene_group_action:')));
 card.shot.videoDesign={action:'He switches the lights off one by one.'};
 f.board.STORY.payoff.quote='an obsolete event';
 const fixed=plan();
 assert.equal(fixed.viewingIntent.payoff,undefined);
 assert.equal(fixed.viewingIntent.shots[0].usesGroupAction,false);
 assert.equal(fixed.viewingIntent.shots[0].modelAction,card.shot.videoDesign.action);
 assert.ok(fixed.sceneRequest.prompt.includes(card.shot.videoDesign.action));
});

test('gateway H3 keeps each endpoint composition and its action with the intended speaker or reaction shot', async t => {
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'},[72,72]);
 const [first,last]=f.board.SCENES, scene=f.board.STRUCTURE.scenes[0].videoDirection;
 last.referenceImage='guest.png';
 const opening='The host turns toward the door.', closing='The guest sets the key on the table. Cut on contact.';
 first.visual.action=opening;
 last.visual.action=closing;
 scene.referenceContinuity={opening,closing,bridge:opening+' The doorway stays on the left. '+closing,
   groups:[{throughCard:1,action:opening},{throughCard:2,action:closing}]};
 const wire=()=>{
   f.save();
   const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'framing',maxCostUsd:0},false);
   return genaiSceneBody(plan.args,file=>'asset://'+path.basename(file)).input.prompt;
 };
 const prompt=wire(), [header,firstShot,lastShot]=prompt.split(/\[Shot \d+\]/);
 assert.match(header,/The doorway stays on the left/);
 assert.match(firstShot,/\{s1.image\}[\s\S]*The host turns/);
 assert.match(lastShot,/\{s2.image\}[\s\S]*The guest sets[\s\S]*speaking face[\s\S]*I stayed/);
 assert.equal(prompt.split(closing).length-1,1);
 assert.equal(prompt.split(opening).length-1,1);
 first.visual.action='She opens the U.S. passport.';
 scene.referenceContinuity.groups[0].action='She opens the U.S. consulate door.';
 const firstWithAbbreviation=wire().split('[Shot 1]')[1].split('[Shot 2]')[0];
 assert.ok(firstWithAbbreviation.includes(first.visual.action));
 assert.ok(firstWithAbbreviation.includes(scene.referenceContinuity.groups[0].action));
 for(const override of [{cutRole:'insert'},{cutRole:'reaction'},{size:'back'},{size:'Only the hands and the key'},{size:'ots'},
   {composition:{mode:'intentional',subject:'guest',subjectKind:'body',
   position:'center',movement:'stationary',leadRoom:'balanced',reason:'Frame the coat and the hands.'}}]){
   last.shot={size:'ms',angle:'eye',...override};
   assert.doesNotMatch(wire().split('[Shot 2]')[1],/speaking face/);
 }
 last.shot={size:'ms',angle:'eye'};
 last.visual.camera={view:{mode:'ots',viewerId:'guest',subjectId:'hero',subject:'The listener by the door',crop:'Waist-up',reason:'Hold on the listener.'}};
 assert.doesNotMatch(wire().split('[Shot 2]')[1],/speaking face/);
 last.narration[0].delivery='off_screen';
 assert.match(wire().split('[Shot 2]')[1],/remains off screen[\s\S]*I stayed/);
});

test('a video request composes scene rules, shot choices and beat triggers from the current board', async t => {
  const f = await pinnedSpeakerScene(t, 'reference');
  const [a, b] = f.board.SCENES, owner = f.board.STRUCTURE.scenes[0];
  owner.directionDefaults = {camera:'camera.static',cameraPolicy:'Move only after the latch opens.',
    lighting:'Amber window light.',axis:'Keep the door on screen left.',attention:'Withhold the seal until the reveal.',
    continuity:'The letter stays on the table.',depthPolicy:'Keep the doorway legible.',lensPolicy:'Use spherical lenses.',soundPerspective:'full'};
  a.shot = {...a.shot,size:'ms',angle:'eye',arrangement:'two',cutRole:'reaction',depth:{mode:'shallow',focus:'the latch'},
    techniques:[{id:'camera.rack-focus',from:'the latch',to:'the seal',on:'the bell rings'}],videoDesign:{continuity:'The envelope is open.'}};
  a.visual.camera = {...a.visual.camera,movement:'dolly in',target:'the envelope',cue:'the latch opens',lensMm:50,fStop:2,focusDistanceM:1.5};
  a.sound = {...a.sound,perspective:'near',diegetic:'A hinge creaks.'};
  b.shot = {...b.shot,depth:{mode:'shallow',focus:'both eyes on the same plane',reads:2}};
  b.visual.video = {...b.visual.video,prompt:'Obsolete rainstorm.',promptSource:{action:'Obsolete stage action.'}};
  f.save();
  const input = {episode:f.episode,sceneNo:1,requestId:'attributes',wholeScene:true,args:{reserveUsd:0}};
  const request = planVideo(input,false);
  const body = request.args.prompt, [first,second] = request.sceneRequest.shots;
  for (const word of ['latch opens','Amber window light','door on screen left','Withhold the seal','letter stays','doorway legible',
    'spherical lenses','two-shot','reaction shot','50 mm lens','f/2','1.5 m','bell rings','the latch to the seal','envelope is open',
    'hinge creaks','same plane','close to the subject','whole room']) assert.ok(body.toLowerCase().includes(word.toLowerCase()),word);
  assert.doesNotMatch(body,/Obsolete/);
  assert.match(first.sound,/close to the subject/);
  assert.match(second.sound,/whole room/);
  assert.match(first.framing,/Opening focus.*keep the latch crisp/);
  assert.doesNotMatch(first.framing,/both eyes/);
  assert.match(second.framing,/both eyes on the same plane/);
  assert.doesNotMatch(second.framing,/bell rings|envelope is open|50 mm/);
  a.visual.camera.lensMm = 35;
  f.save();
  assert.match(planVideo(input,false).args.prompt,/35 mm lens/);
  assert.doesNotMatch(planVideo(input,false).args.prompt,/50 mm lens/);
});

test('archived drafts cannot override attributes and production uses the current storyboard prompt', async t => {
  const f = await pinnedSpeakerScene(t,'reference');
  const input = {episode:f.episode, sceneNo:1, requestId:'whole-storyboard', wholeScene:true, args:{reserveUsd:0}};
  const preview = planVideo(input, false);
  const owner = f.board.STRUCTURE.scenes[0].videoDirection;
  const draft = {engine:preview.selection.engine, model:preview.selection.model, operation:'reference',
    prompt:preview.promptTemplate + '\nHold on the brass key.'};
  const other = {...draft, model:'other-model', prompt:'Other approved scene.'};
  owner.promptDrafts = [other];
  f.save();
  assert.equal(planVideo(input, false).args.prompt, preview.args.prompt);
  owner.promptDrafts.push(draft);
  f.save();
  assert.equal(planVideo(input, false).args.prompt, preview.args.prompt);
  assert.throws(() => planVideo({...input, prompt: draft.prompt}), /scene_prompt_mismatch/);
  owner.prompt = draft.prompt; f.save();
  const saved = planVideo({...input, prompt: draft.prompt});
  assert.equal(saved.wholeScene, true);
  assert.equal(saved.shotIds.length, 2);
  assert.equal(numbered(saved), saved.sceneRequest.prompt);
  assert.ok(saved.args.prompt.endsWith('Hold on the brass key.'));
  assert.equal(saved.authoredPrompt, draft.prompt);
  const submissions = [];
  const dispatch = async (tool, args) => {
    submissions.push({tool, prompt:args.prompt});
    return result;
  };
  await f.execute(saved, dispatch);
  assert.deepEqual(submissions, [{tool:saved.tool, prompt:saved.args.prompt}]);
  assert.throws(() => planVideo({...input,prompt:draft.prompt.replace('You came.','Wrong line.')}, false), /scene_dialogue_mismatch/);
  assert.throws(() => planVideo({...input,prompt:draft.prompt + ' {missing.face}'}, false), /placeholder_unresolved/);
  assert.throws(() => planVideo({...input,prompt:'{guest.face} with {guest.voice}: "You came." {hero.face} with {hero.voice}: "I stayed."'}, false), /scene_dialogue_speaker/);
  for (const changed of [
    '{guest.face} speaks with {guest.voice}, "You came." {hero.face} answers with {hero.voice}, "I stayed."',
    '{guest.face} speaks with {hero.voice}: "You came." {guest.face} answers with {guest.voice}: "I stayed."',
    'Guest says, "You came." Hero answers, "I stayed."',
  ]) assert.throws(() => planVideo({...input,prompt:changed},false), /scene_dialogue_speaker/);
  assert.throws(() => planVideo({...input,prompt:draft.prompt + ' Hero says, "Extra."'},false), /scene_dialogue_mismatch/);
  assert.throws(() => planVideo({...input,prompt:draft.prompt + ' Match Audio 99 and Image 88.'},false), /reference_unknown/);
  assert.throws(() => planVideo({...input,prompt:draft.prompt + ' Match Image 1.'},false), /label_literal/);
  const padded = planVideo({...input,prompt:draft.prompt + '  '},false);
  assert.equal(numbered(padded), padded.sceneRequest.prompt);
  const sameTurns = 'Hero looks at Guest and asks, “You came.” Then cut directly. Guest replies to Hero, “I stayed.”';
  assert.throws(()=>planVideo({...input,prompt:sameTurns.replace('Then cut directly. ','')},false),/shot_multiple_speakers/);
  assert.ok(planVideo({...input,prompt:sameTurns}, false).args.prompt.endsWith(sameTurns));
  assert.throws(() => planVideo({...input,prompt:'Use {guest.voice} for Hero in {hero.face}. Use {hero.voice} for Guest in {guest.face}. ' + sameTurns},false), /scene_dialogue_speaker/);
  for (const extra of ["Guest whispers, ‘Come inside.’", "Guest adds: Come inside.", "Guest says, 'Come inside.'"])
    assert.throws(() => planVideo({...input,prompt:sameTurns + ' ' + extra},false), /scene_dialogue_mismatch/);
  assert.equal(owner.promptDrafts[0].prompt, 'Other approved scene.');
  for (const cue of ["Hero speaks in Guest's voice.", "Use {guest.face} for Hero's face.", "Guest says goodbye."])
    assert.throws(() => planVideo({...input,prompt:preview.promptTemplate + '\n' + cue},false), /scene_dialogue_/);
  const blocking = "Use a wide shot of Hero and Guest. Hero is standing behind Guest. Hero watches Guest's face.";
  assert.ok(planVideo({...input,prompt:blocking + ' ' + sameTurns},false).args.prompt.includes(blocking));
  const addressed = sameTurns.replace('Hero looks at Guest and asks,','Hero reassures Guest, using {hero.voice}:');
  assert.ok(planVideo({...input,prompt:addressed},false).sceneRequest.prompt.includes('Hero reassures Guest, using Audio 1:'));
  const nested = 'Did he say "wait here by Image 1"?';
  f.board.SCENES[0].narration[0].tts = nested;
  delete owner.prompt;
  delete owner.promptDrafts;
  f.save();
  const nestedPreview = planVideo(input,false);
  const nestedEdit = planVideo({...input,prompt:nestedPreview.promptTemplate},false);
  assert.ok(nestedEdit.sceneRequest.prompt.includes(nested));
  assert.equal(nestedEdit.sceneRequest.prompt,nestedPreview.sceneRequest.prompt);
});

test('a shot image sent as a timed frame has no name in the prompt',async t=>{
 const f=await pinnedSpeakerScene(t,'image',['hero']);
 const input={episode:f.episode,sceneNo:1,requestId:'pin',args:{reserveUsd:0}};
 const compiled=planVideo(input,false);
 assert.equal(compiled.tool,'astra_genai_scene');
 assert.throws(()=>planVideo({...input,prompt:'{hero.face} speaks with {hero.voice}: "You came." Open on {s1.image}.'},false),/placeholder_unlabeled: \{s1\.image\}/);
 const own=planVideo({...input,prompt:'{hero.face} speaks with {hero.voice}: "You came."'},false);
 assert.ok(own.sceneRequest.prompt.startsWith('Opening frame') && own.sceneRequest.prompt.endsWith('\n\nImage 1 speaks with Audio 1: "You came."'));
 assert.equal(numbered(own),own.sceneRequest.prompt);
 assert.equal(planVideo({...input,prompt:compiled.promptTemplate},false).sceneRequest.prompt,compiled.sceneRequest.prompt);
});
test('the same authored names take picture and audio tags on the H3 reference lane',async t=>{
 // The transport is injected. Its configuration must be independent of the host's installed apps.
 const priorUrl = process.env.MLX_SERVE_URL;
 process.env.MLX_SERVE_URL = 'http://127.0.0.1:1';
 t.after(() => { if (priorUrl === undefined) delete process.env.MLX_SERVE_URL; else process.env.MLX_SERVE_URL = priorUrl; });
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit'},[62,62],2);
 const input={episode:f.episode,sceneNo:1,requestId:'h3',args:{}};
 const compiled=planVideo(input,false);
 // The adapter takes 362 frames; the model's reference pipeline ends at 345, and a longer plan says so without being refused.
 const long=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'mlx',model:'ddalcu/FastH3-Omni-MLX-Serve-8bit'},[181,181],2);
 assert.deepEqual([compiled,planVideo({...input,episode:long.episode,args:{width:512,height:288}},false)].map(plan => plan.promptGuidance.advice.map(item => item.code)),[[],['frames_over_reference_pipeline']]);
 const motion = path.join(f.episode,'storyboard','motion-with-audio.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x64:r=12','-f','lavfi','-i','sine=frequency=330',
   '-t','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',motion]);
 f.board.STRUCTURE.scenes[0].videoDirection.motionReferencePaths = [path.basename(motion)];
 f.save();
 const shifted = planVideo({...input,wholeScene:true,args:{trimReferenceVideos:true}},false);
 const voiceMap = shifted.voiceContinuity.speakers.map(s => [s.speaker, s.audioIndex]);
 assert.deepEqual(voiceMap, [['hero',2],['guest',3]]);
 const rebound = planVideo({...input,wholeScene:true,prompt:shifted.promptTemplate,args:{trimReferenceVideos:true}},false);
 assert.equal(rebound.args.prompt,shifted.args.prompt);
 const clips = f.board.STRUCTURE.scenes[0].videoDirection;
 const dolly = path.join(path.dirname(motion),'dolly.mp4');
 fs.copyFileSync(motion,dolly);
 clips.motionReferencePaths.push('dolly.mp4');
 const edit = shifted.promptTemplate + '\nFollow {motion-with-audio.motion}. Match {motion-with-audio.soundtrack}.';
 clips.prompt = edit;
 f.save();
 const options = {...input,wholeScene:true,prompt:edit,args:{trimReferenceVideos:true}};
 assert.match(planVideo(options,false).args.prompt,/Follow <Video 1>. Match <Audio 1>/);
 clips.motionReferencePaths.reverse();
 f.save();
 const reordered = planVideo(options);
 assert.match(reordered.args.prompt,/Follow <Video 2>. Match <Audio 2>/);
 assert.equal(reordered.args.referenceVideoPaths[1],motion);
 const originalDoc=f.board.SB_DOC;
 f.board.SB_DOC={...originalDoc,stagingAnimatics:{1:{clip:'animatic/old.mp4',sha256:reordered.inputs[motion]}}};
 f.save();
 assert.throws(()=>planVideo(options,false),/previz_local_only/);
 f.board.SB_DOC=originalDoc;
 f.save();
 for (const direction of ['Track {dolly.motion} and its {motion-with-audio.soundtrack}.',
   'Track {dolly.motion} and  its {motion-with-audio.soundtrack}.',
   'Track {motion-with-audio.soundtrack} AND ITS {dolly.motion}.']) {
   assert.throws(() => planVideo({...options,prompt:edit + '\n' + direction},false),/scene_media_owner/);
 }
 assert.throws(() => planVideo({...options,prompt:edit + '\nFollow the camera movement in {dolly.soundtrack}.'},false),/scene_media_type/);
 const paired = planVideo({...options,prompt:edit + '\nTrack {motion-with-audio.soundtrack} and  its {motion-with-audio.motion}.'},false);
 assert.ok(paired.args.prompt.endsWith('Track <Audio 2> and  its <Video 2>.'));
 let submitted;
 await f.execute(reordered,async (_tool,args) => {
   submitted=args;
   fs.mkdirSync(args.outputPath,{recursive:true});
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',`color=s=${args.width}x${args.height}:r=24`,
     '-f','lavfi','-i','anullsrc','-t',String(args.numFrames / 24),'-c:v','libx264','-preset','ultrafast',
     '-c:a','aac',path.join(args.outputPath,args.filename)]);
   return result;
 });
 assert.equal(submitted.prompt, reordered.sceneRequest.prompt);
 assert.deepEqual(submitted.referenceVideoPaths,reordered.args.referenceVideoPaths);
 assert.ok(reordered.promptSlots.some(slot => slot.key === 'dolly.motion' && slot.label === '<Video 1>'));
 assert.throws(() => planVideo({...options,prompt:edit + ' Follow <Video 1>.'},false), /label_literal/);
 delete clips.prompt;
 delete f.board.STRUCTURE.scenes[0].videoDirection.motionReferencePaths;
 f.save();
 assert.equal(compiled.tool,'fasth3_omni_reference');
 assert.doesNotMatch(compiled.promptTemplate,/<(Picture|Audio) \d+>/);
 assert.equal(planVideo({...input,prompt:compiled.promptTemplate},false).args.prompt,compiled.args.prompt);
 const authored=planVideo({...input,prompt:'{hero.face} speaks with {hero.voice}: "You came." Hard cut to the next camera setup. {guest.face} replies with {guest.voice}: "I stayed." Match {s1.image}.'},false);
 assert.match(authored.args.prompt,/^Shot 1 appearance: guest \(<Picture 2>\)\.\n<Picture 1> speaks with <Audio 1>: "You came\." Hard cut to the next camera setup\. <Picture 2> replies with <Audio 2>: "I stayed\." Match <Picture \d>\.$/);
});

test('local MiniMax H3 REF2VA keeps the selected pack, schedule and pinned voices in a scene plan', async t => {
  const model = 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit';
  const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'mlx',model},[62,62],2);
  const input = {episode:f.episode,sceneNo:1,requestId:'local-h3',args:{}};
  const plan = planVideo(input,false);
  assert.deepEqual([plan.tool,plan.args.model,plan.args.steps,plan.mlxDeployment.renderFrames],
    ['fasth3_omni_reference',model,30,124]);
  assert.equal(plan.args.referenceAudioPaths.length,2);
  assert.match(plan.args.prompt,/You came/);
  assert.equal(planVideo({...input,args:{steps:16}},false).args.steps,16);
});

test('Seedance scene previews bind local motion to the selected model dialect', async t => {
  for (const [model,prefix] of [['dreamina-seedance-2-0-260128',''],['dreamina-seedance-2-5-flash-261115','@']]) {
    await t.test(model, async t => {
      const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'seedance',model,resolution:'720p'},[60,60],3);
      for (const card of f.board.SCENES) {
        const character = card.narration[0].speaker;
        const sheet = path.join(f.root,'assets/characters',character);
        fs.mkdirSync(sheet,{recursive:true});
        for (const view of ['face','front']) fs.copyFileSync(path.join(f.episode,'storyboard',character+'.png'),path.join(sheet,view+'.png'));
        fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'front.png'}}}));
        registeredFace(t,sheet,'asset-'+character);
        f.board.SB_DOC.characters.find(person => person.id === character).voiceReference.imagePaths = [path.join(sheet,'face.png')];
        card.visual.character = character;
        card.visual.characterInputs = [{character,bodyView:'front'}];
      }
      delete f.board.STRUCTURE.scenes[0].speakerReferences;
      writeTinyMp4(path.join(f.episode,'storyboard'),'pan.mp4',3);
      f.board.STRUCTURE.scenes[0].videoDirection.motionReferencePaths = ['pan.mp4'];
      f.save();
      const input = {episode:f.episode, sceneNo:1, requestId:'scene-dialect', wholeScene:true};
      const preview = planVideo(input,false);
      for (const [key,label] of [['hero.face','Image 1'],['guest.voice','Audio 2'],['pan.motion','Video 1']])
        assert.ok(preview.promptSlots.some(slot => slot.key === key && slot.label === prefix + label),key);
      assert.ok(preview.promptTemplate.includes('{pan.motion}'));
      assert.equal(planVideo({...input,prompt:preview.promptTemplate},false).args.prompt,preview.args.prompt);
      // Both series number their shots, and a draft in the wording before that still plans.
      assert.deepEqual(preview.args.prompt.match(/^Shot \d+:/gm),['Shot 1:','Shot 2:']);
      const earlier = preview.promptTemplate.replace(/^Shot 1: /m,'').replace(/^Shot 2: Cut directly\. /m,'Then cut directly. ');
      assert.match(planVideo({...input,prompt:earlier},false).args.prompt,/^Then cut directly\. /m);
      // The vendor's recommended ranges are said beside the plan and stay out of the manifest an approval signs.
      assert.ok(preview.promptGuidance.reference.endsWith('prompt-seedance.md'));
      assert.deepEqual([...new Set(preview.promptGuidance.advice.map(item => item.code))],[prefix ? 'voice_sample_length' : 'reference_assets_over_recommended']);
      const saved = planVideo(input);
      const manifest = JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/plans',saved.id + '.json'),'utf8'));
      assert.deepEqual([saved.id,manifest.promptGuidance],[preview.id,undefined]);
      const [first, second] = f.board.SCENES;
      first.duration = 2;
      second.duration = 3;
      fs.writeFileSync(path.join(f.episode,'storyboard','cedar-reveal.png'),png);
      second.referenceImage = 'cedar-reveal.png';
      first.timeline = {startFrame:0,endFrame:48,transition:'open',framing:'Wide view.', action:'The host waits.'};
      second.timeline = {startFrame:48,endFrame:120,transition:'foreground_wipe',framing:'Low angle.',
        transitionCue:'The near cedar fills the frame, then clears to reveal the guest.', action:'The guest looks back.'};
      f.save();
      const cut = planVideo({...input,requestId:'foreground-join'},false);
      assert.equal(cut.sceneRequest.modelPacedCuts,true);
      assert.match(cut.args.prompt, /Shot 2: (?:\[2–5s\] )?Cut to the next view while the foreground fills the frame\. The near cedar fills the frame, then clears to reveal the guest/);
      assert.equal(cut.args.prompt.includes('[2–5s]'),false);
      assert.ok(cut.args.referenceImagePaths.some(file => file.endsWith('/cedar-reveal.png')));
      const untimed = cut.promptTemplate.replace(/^(Shot \d+: )\[\d+–\d+s\] /gm,'$1');
      assert.doesNotThrow(() => planVideo({...input,requestId:'older-template',prompt:untimed},false));
      second.timeline.transition = 'dissolve';
      delete second.timeline.transitionCue;
      f.save();
      assert.match(planVideo({...input,requestId:'dissolve'},false).args.prompt,/Shot 2: .*Dissolve to the next view/);
      second.timeline.images = [{frame:48,role:'start',path:'guest.png'}];
      f.save();
      assert.throws(() => planVideo({...input,requestId:'exact-pin'},false),/scene_image_scope: .* s2/);
    });
  }
});

test('a stored cast declaration cannot silently reverse the submitted face bindings', async t => {
  const f=await pinnedSpeakerScene(t,'reference');
  const dir=path.join(f.episode,'storyboard');
  const characters=['hero','guest'].map(id=>{
    const sheet=path.join(f.root,'assets','characters',id);
    fs.mkdirSync(sheet,{recursive:true});fs.writeFileSync(path.join(sheet,'identity.md'),'# '+id);
    const panels={};
    for(const k of ['face','front','back']) {fs.copyFileSync(path.join(dir,id+'.png'),path.join(sheet,k+'.png'));panels[k]={file:k+'.png'};}
    fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels}));
    return {id,source:path.relative(dir,path.join(sheet,'identity.md'))};
  });
  fs.writeFileSync(path.join(dir,'cast.json'),JSON.stringify({characters}));
  f.board.STRUCTURE.scenes[0].exitTransition = {transition:'end'};
  f.board.STRUCTURE.version='structure-v1';
  f.board.STRUCTURE.sequences=[{id:'q1',title:'The visitor',purpose:'A reunion',scenes:[1]}];
  f.board.STORY = { ...f.board.STORY, primaryHookType: 'in_medias_res', hookContractVersion: 1 };
  f.board.SCENES.forEach((s,i)=>{s.id='s000'+(i+1);s.summary=s.visual.action;s.type='hooking';s.visual.character=s.narration[0].speaker;});
  f.save();
  const scene = {...f.board.STRUCTURE.scenes[0],sequence:'q1',place:'Doorway',time:'Night',
    event:'The guest returns',summary:'The guest comes home.'};
  await ROUTES.story_scene({path:dir,scenes:[scene]});
  reviewedFixture(f.episode);
  const input={episode:f.episode,sceneNo:1,wholeScene:true,args:{reserveUsd:0}};
  const get=async (id,prompt)=>JSON.parse((await ROUTES.video_plan({...input,requestId:id,...(prompt ? {prompt} : {})})).content[0].text);
  const original = await get('opening');
  assert.equal(numbered(original),original.sceneRequest.prompt);
  assert.deepEqual(original.args.cast.map(member => [member.id,path.basename(member.images[0].imagePath)]),[['hero','hero.png'],['guest','guest.png']]);
  const swapped = original.promptTemplate.replace('{hero.face}: character, hero','{guest.face}: character, hero')
    .replace('{guest.face}: character, guest','{hero.face}: character, guest');
  assert.notEqual(swapped,original.promptTemplate);
  async function saveDraft(prompt) {
    const draft = {engine:original.selection.engine,model:original.selection.model,operation:'reference',prompt};
    const stored = await ROUTES.story_scene({path:dir,scenes:[{...scene,videoDirection:{...scene.videoDirection,promptDrafts:[draft]}}]});
    assert.ok(!stored.isError, stored.content[0].text);
  }
  async function savePrompt(prompt) {
    const result = await ROUTES.story_scene({path:dir,scenes:[{...scene,videoDirection:{...scene.videoDirection,prompt}}]});
    assert.ok(!result.isError,result.content[0].text);
  }
  const edit = text => original.promptTemplate + '\n' + text;
  for (const [invalid,reason] of [
    [swapped,/scene_dialogue_speaker/],
    [edit('Hero ({guest.face}) waits by the door. Guest ({hero.face}) stands beside the lamp.'),/scene_dialogue_speaker/],
    [edit('Hero — {guest.face}\nGuest — {hero.face}'),/scene_dialogue_speaker/],
    [edit('Hero:\n{guest.face} waits by the door.'),/scene_dialogue_speaker/],
    [edit('Hero takes on Guest’s voice throughout.'),/scene_dialogue_speaker/],
    [edit('The actor in {guest.face} delivers the first spoken line. The actor in {hero.face} delivers the second spoken line.'),/scene_dialogue_mismatch/],
    [edit('Give line two to Hero. The opening words belong to Guest.'),/scene_dialogue_mismatch/],
    [edit('Guest mouths Hero’s words. Hero recites Guest’s lines.'),/scene_dialogue_mismatch/],
    [edit('Switch the faces of Hero and Guest for every shot.'),/scene_dialogue_speaker/],
    [edit('Cast Hero as Guest and Guest as Hero throughout.'),/scene_dialogue_speaker/],
    [edit('Hero is played by Guest. Guest is played by Hero.'),/scene_dialogue_speaker/],
    [edit('Hero plays the part of Guest.'),/scene_dialogue_speaker/],
    [edit("The first person delivers the second person's quotation."),/scene_direction_unverified/],
    [edit('Have the two people dub each other throughout the scene.'),/scene_direction_unverified/],
    [edit('Show the actors swapping voices.'),/scene_dialogue_speaker/],
    [edit('Show the two performers exchanging faces.'),/scene_dialogue_speaker/],
    [edit('Give all of Hero’s lines to Guest and all of Guest’s lines to Hero.'),/scene_dialogue_mismatch/],
    [original.promptTemplate.replace('hero ({hero.face}, {hero.voice}):','Hero (off screen):'),/scene_dialogue_speaker/],
    [edit('Exchange their roles.'),/scene_dialogue_speaker/],
    [edit('Hero plays Guest. Guest plays Hero.'),/scene_dialogue_speaker/],
    [edit('Reverse the dialogue order.'),/scene_dialogue_mismatch/],
    [original.promptTemplate.replace('hero ({hero.face}, {hero.voice}):','Hero waits, listening to Guest, who says:')
      .replace('guest ({guest.face}, {guest.voice}):','Guest turns to Hero, who replies:'),/scene_dialogue_speaker/],
  ]) {
    await savePrompt(invalid);
    await assert.rejects(get('refused'),reason);
  }
  const focus = 'Keep Hero’s face sharp as Guest steps back. Hero and Guest exchange a glance across the doorway. ' +
    'Hold on Guest after the first spoken line. Hold on Hero until Guest finishes her last line. Hero raises a hand to answer the door.';
  await assert.rejects(saveDraft(swapped),/promptDrafts|video_prompt_deferred/);
  await savePrompt(edit(focus + ' Hero ({hero.face}) waits by the door.')
    .replace('hero ({hero.face}, {hero.voice}):','Hero says to Guest:')
    .replace('guest ({guest.face}, {guest.voice}):','Guest replies to Hero:'));
  const accepted = await get('focus');
  assert.equal(numbered(accepted),accepted.sceneRequest.prompt);
  assert.ok(accepted.sceneRequest.prompt.endsWith(focus + ' Hero (Image 1) waits by the door.'));
});

test('a Seedance 2.5 face video takes the @ label the rest of its prompt uses', async () => {
  const {VIDEO_ADAPTERS} = await import('../dist/video-registry.js');
  const cast = [{character:'hero', face:{taskId:'cgt-1'}, bodyView:'front', bodyPath:'hero.png', voiceRequired:false}];
  const bind = model => VIDEO_ADAPTERS.seedance_reference.bindCharacterSources({model, prompt:'p'}, cast).prompt;
  assert.match(bind('dreamina-seedance-2-5-260628'), /Use @Video 1 only for hero/);
  assert.match(bind('dreamina-seedance-2-0-260128'), /Use Video 1 only for hero/);
});

test('a public timed-action edit replaces copied action and sound while keeping independent performance beats', async t => {
  const f = fixture(t);
  const location = path.join(f.episode, 'storyboard');
  f.board.STORY = {version:'story-v2',authoring:'story-first',hookContractVersion:1,primaryHookType:'cause_mystery',language:'en'};
  f.board.STRUCTURE = {version:'structure-v1',sequences:[{id:'q1',title:'Door',purpose:'Who is there?',scenes:[1]}],
    scenes:[{no:1,place:'Cabin',time:'Day',event:'A visitor waits.',summary:'At the hatch.',frames:{start:'opening.png'},
      videoDirection:{fps:24,emotion:'Suspense.',openingPositions:[]}}]};
  const old = 'The hatch opens.';
  const current = 'The hatch stays closed throughout.';
  const card = {id:'s0001',scene:1,type:'points',duration:4,summary:'At the hatch.',
    timeline:{startFrame:0,endFrame:96,transition:'open',framing:'Frame the hatch.',action:old},
    shot:{size:'ms',render:{mode:'generated_video',reason:'Show the knock.',purpose:'action'},videoDesign:{action:old}},
    visual:{action:old,character:[],frames:{mode:'first',start:'opening.png'}},narration:[],
    performance:[{kind:'action',text:'A sleeve brushes the rail.',durationSeconds:1}]};
  f.board.SCENES = [card]; f.save();
  const input = {episode:f.episode,sceneNo:1,requestId:'hatch-current',wholeScene:true};
  const ask = async () => JSON.parse((await ROUTES.video_plan(input)).content[0].text).args.prompt;
  const before = await ask();
  assert.match(before,/The hatch opens/);
  const wrote = await ROUTES.shot_prompt({path:location,id:card.id,action:current,sound:'Soft footsteps echo.'});
  assert.match(wrote.content[0].text,/Wrote/);
  reviewedFixture(f.episode);
  const after = await ask();
  assert.doesNotMatch(after,/The hatch opens/);
  assert.equal(after.split(current).length-1,1);
  assert.match(after,/A sleeve brushes the rail/);
  assert.match(after,/Soft footsteps echo/);
  const findings = (await ROUTES.storyboard_check({path:location})).content[0].text;
  assert.doesNotMatch(findings,/no diegetic sound direction|no visual\.audio/);
  const later = 'Only the upper hatch moves.';
  const saved = readBoard(location).win.SCENES[0];
  const changed = await ROUTES.storyboard_apply({path:location, shotsById:[{id:card.id,shot:{...saved,timeline:{...saved.timeline,action:later}}}],draft:true});
  assert.match(changed.content[0].text,/Wrote/);
  reviewedFixture(f.episode);
  const revised = await ask();
  assert.match(revised,/Only the upper hatch moves/);
  assert.doesNotMatch(revised,/stays closed|The hatch opens/);
});

test('a legacy camera default returns after the middle dolly in the public Seedance request', async t => {
  const f = fixture(t);
  const legacy = 'Keep the camera locked throughout.';
  f.board.STRUCTURE = {scenes:[{no:1,frames:{start:'opening.png'},videoDirection:{emotion:'Suspense.',camera:legacy,openingPositions:[]},
    directionDefaults:{cameraPolicy:'Keep the horizon level.'}}]};
  f.board.SCENES = ['She waits.','She touches the latch.','She steps away.'].map((action,i) => ({
    id:'s000'+(i+1),scene:1,type:'points',duration:2,referenceImage:'opening.png',shot:{size:'ms',render:{mode:'generated_video'}},
    visual:{action,frames:{mode:'first',start:'opening.png'}, ...(i===1 ? {camera:{movement:'dolly in',speed:'slow',target:'the brass latch'}} : {})}
  }));
  f.save();
  const plan = JSON.parse((await ROUTES.video_plan({episode:f.episode,sceneNo:1,requestId:'historical-camera',wholeScene:true})).content[0].text);
  assert.match(plan.tool,/seedance/);
  assert.match(plan.sceneRequest.sceneDirection.camera, /horizon level/);
  assert.doesNotMatch(plan.sceneRequest.sceneDirection.camera,/camera locked/);
  const [first, middle, last] = plan.sceneRequest.shots;
  assert.match(first.framing,/camera locked/);
  assert.match(middle.framing,/slowly pushes in toward the brass latch/);
  assert.doesNotMatch(middle.framing,/camera locked/);
  assert.match(last.framing,/camera locked/);
  assert.equal(plan.args.prompt.split(legacy).length-1,2);
});

test('timed shot positions, closing frames and opening crops agree in the actual request after public edits', async t => {
  const f=await pinnedSpeakerScene(t, 'image', []), root=path.join(f.episode,'storyboard');
  const position=place=>[{character:'witness',images:[],position:place}];
  f.board.STORY={version:'story-v2',authoring:'story-first',hookContractVersion:1,primaryHookType:'cause_mystery',language:'en'};
  f.board.STRUCTURE={version:'structure-v1',sequences:[{id:'q1',title:'Arrival',purpose:'Find the witness.',scenes:[1]}],
    scenes:[{no:1,place:'Room',time:'Day',event:'Someone arrives.',summary:'At the hatch.',frames:{start:'opening.png'},videoDirection:{fps:24,emotion:'Alarm.',openingPositions:[]}}]};
  f.board.SCENES=[0,1].map(i=>({id:'s000'+(i+1),type:'points',scene:1,duration:2,referenceImage:'opening.png',
    summary:'A trace of light.',shot:{size:'ls',angle:'eye',render:{mode:'generated_video',purpose:'action',reason:'Follow the light.'}},
    visual:{character:[],frames:{mode:'first_last',start:'opening.png',end:'opening.png',endState:'The latch is shut.'}},narration:[],
    timeline:{startFrame:48*i,endFrame:48*(i+1),transition:i?'hard_cut':'open',framing:'Wide full-figure shot. The rail crosses the foreground.',
      action:'A trace of light moves.',...(i?{openingPositions:position('At the old red door.')}:{})}}));
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=32x32','-frames:v','1',path.join(root,'window.png')]);
  f.board.SCENES[1].referenceImage = 'window.png';
  f.board.SCENES[1].visual.frames.start = 'window.png';
  f.save();
  const getPlan=async()=>JSON.parse((await ROUTES.video_plan({episode:f.episode,sceneNo:1,wholeScene:true,requestId:'edit-openings',args:{reserveUsd:0}})).content[0].text);
  const id='s0002', positions=position('Beside the new blue window.');
  assert.match((await ROUTES.shot_prompt({path:root,id,action:'The light dims.',openingPositions:positions,end:'The latch stands wide open.'})).content[0].text,/Wrote/);
  reviewedFixture(f.episode);
  const revised=await getPlan();
  assert.deepEqual(revised.sceneRequest.shots[1].openingPositions,positions);
  assert.ok(revised.args, JSON.stringify({keys:Object.keys(revised),code:revised.code,missing:revised.missing}));
  assert.match(revised.args.prompt,/new blue window/);
  assert.doesNotMatch(revised.args.prompt,/old red door|latch is shut/);
  assert.match(revised.args.prompt,/latch stands wide open/);
  const {assemble,frameOptions}=(await import('../../skills/storyboard/references/assemble-bg-prompt.js')).default;
  const current=()=>readBoard(root).win.SCENES[1];
  const endImage=()=>assemble(frameOptions(current(),'end')).prompt;
  assert.match(endImage(),/latch stands wide open/);
  assert.doesNotMatch(endImage(),/latch is shut/);
  assert.match((await ROUTES.shot_icons({path:root,shots:[{id,size:'cu',frames:{mode:'first_last',endState:'The latch falls shut.'}}]})).content[0].text,/Wrote/);
  assert.match(endImage(),/latch falls shut/);
  reviewedFixture(f.episode);
  await assert.rejects(getPlan,/shot_framing_conflict.*s0002.*timeline.framing/);
  const saved=current(), framing='Close-up of the dial at first. Wide shot at the end as the camera pulls back to reveal the room.';
  assert.match((await ROUTES.storyboard_apply({path:root,shotsById:[{id,shot:{...saved,timeline:{...saved.timeline,framing}}}],draft:true})).content[0].text,/Wrote/);
  reviewedFixture(f.episode);
  const fixed=await getPlan();
  assert.ok(fixed.args.prompt.includes(framing));
  assert.match(fixed.args.prompt,/latch falls shut/);
  assert.doesNotMatch(fixed.args.prompt,/latch stands wide open/);
});

test('production copies cannot submit a subset or a reordered original scene',t=>{
 const f=fixture(t);
 const copy=path.join(f.episode,'.work','retake');
 fs.mkdirSync(copy,{recursive:true});
 fs.cpSync(path.join(f.episode,'storyboard'),path.join(copy,'storyboard'),{recursive:true});
 fs.mkdirSync(path.join(copy,'.work'),{recursive:true});
 fs.copyFileSync(path.join(f.episode,'.work/model-settings.json'),path.join(copy,'.work/model-settings.json'));
 reviewedFixture(copy);
 f.board.SCENES[1].scene=1;f.save();
 const input={episode:copy,sceneNo:1,requestId:'test-original-scope',operation:'image',args:{durationSeconds:8}};
 assert.throws(()=>planVideo(input,false),/original scene 1.*s1, s2.*has \[s1\]/);
 const copyFile=path.join(copy,'storyboard/scenes.js');
 f.board.STRUCTURE.scenes[0].videoDirection={openingPositions:[]};
 const reordered={...f.board,SCENES:[...f.board.SCENES].reverse().map(shot=>({...shot,duration:2}))};
 fs.writeFileSync(copyFile,Object.entries(reordered).map(([key,value])=>'window.'+key+'='+JSON.stringify(value)+';').join('\n'));
 reviewedFixture(copy);
 assert.throws(()=>planVideo(input),/original scene 1.*s1, s2.*has \[s2, s1\]/);
});

test('the single-request ceiling covers every frame across shots for the selected API, operation, resolution and clock', () => {
  const episode = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-clock-'));
  try {
    for (const [engine, model, resolution, fps, cap, operation] of [
      ['seedance','dreamina-seedance-2-0-260128','720p',24,15],
      ['seedance','dreamina-seedance-2-0-fast-260128','720p',24,15], ['seedance','dreamina-seedance-2-0-mini-260615','720p',24,15],
      ['seedance','dreamina-seedance-2-5-260628','720p',24,30], ['seedance','dreamina-seedance-2-5-flash-261115','720p',24,30],
      ['veo','veo-3.1-generate-001','720p',24,8],
      ['minimax','MiniMax-H3','768P',24,15], ['minimax','MiniMax-H3-Max','768P',24,15],
      ['heygen','heygen-video-1','720p',24,15],
      ['astra-genai','minimax-h3','576x1024',24,345/24],
      ['astra-genai','ltx-2.5-22b-distilled','576x1024',24,361/24],
      ['astra-genai','ltx-2.5-22b-distilled','576x1024',48,361/48],
      ['ltx-api','ltx-2-5-pro','1920x1080',24,10], ['ltx-api','ltx-2-5-fast','1920x1080',24,20],
      ['ltx-api','ltx-2-5-fast','3840x2160',24,10], ['ltx-api','ltx-2-5-fast','1920x1080',48,10],
      ['ltx-api','ltx-2-5-fast','1920x1080',48,20,'audio'],
      ['astra-genai-desktop','ltx-2.5-fast','720p',24,20],
    ]) {
      const scene = {no:1, speakers:operation ? ['mina'] : [], videoDirection:{fps,...(operation && {audio:{path:'track.wav'}})}};
      const videoModel = {engine,model,resolution,...(operation && {operation})};
      const board = {STRUCTURE:{scenes:[scene]}, PRODUCTION:{videoModel},
        SCENES:[{id:'s0001',scene:1,type:'points',duration:4},{id:'s0002',scene:1,type:'points',duration:cap-4}]};
      const read = () => sceneVideoTiming(board, episode)[0];
      assert.deepEqual([read().status,read().maxSeconds], [engine === 'astra-genai-desktop' ? 'limits_unknown' : 'fits',cap], JSON.stringify([videoModel,read()]));
      board.SCENES.push({id:'s0003',type:'points',scene:1,duration:5,shot:{render:{mode:'still_camera'}}});
      assert.deepEqual([read().status,read().knownSeconds,read().shotIds],['mixed_media',Number((cap+5).toFixed(9)),['s0001','s0002','s0003']],model);
      board.SCENES.pop();
      board.SCENES[1].duration += 1/fps;
      assert.equal(read().finding?.code,'scene_duration_exceeded',model);
      board.SCENES[0].visual = {reuse:{clip:'from-archive.mp4'}};
      assert.equal(read().finding?.code,'scene_duration_exceeded',model);
      delete board.SCENES[0].visual;
      if (engine === 'astra-genai' && model === 'minimax-h3') {
        scene.videoDirection.fps = 48;
        assert.equal(read().finding?.code,'scene_video_fps');
        scene.videoDirection.fps = fps;
      }
      board.SCENES[1].duration = undefined;
      assert.equal(read().status,'timing_unknown',model);
      board.SCENES[0].duration = cap+1;
      assert.equal(read().finding?.code,'scene_duration_exceeded',model);
    }
  } finally { fs.rmSync(episode,{recursive:true,force:true}); }
});

test('Higgsfield quotes the ordered scene, approves exact credits and recovers a lost acknowledgement by quote', async t => {
  const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],
    {engine:'higgsfield',model:'seedance_2_5',resolution:'720p'},[72,72]);
  const dir = path.join(f.episode,'storyboard');
  f.board.FORMAT = 'shorts-9x16';
  f.board.SCENES[1].referenceImage = 'guest.png';
  f.save();
  const origin = 'https://genai.astravision.co.kr', id='57b3aaed-64cd-48e0-ada2-02bde49686a1';
  const uploaded = new Map();
  const takes = path.join(dir,'fixture-source.mp4');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=720x1280:r=12:d=6',
    '-f','lavfi','-i','sine=duration=6','-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest',takes]);
  const video = fs.readFileSync(takes);
  let receipt, submissionCount=0, quotedInput, wrongOrigin=false, failBeforeReceive=true, expired=false, served=video;
  t.mock.method(globalThis,'fetch',async (target,request) => {
    const url = new URL(target);
    if (url.host==='media.example') return new Response(served);
    assert.equal(url.origin,origin);
    if (url.pathname === '/v1/uploads') {
      const input=JSON.parse(request.body), handle=input.sha256.slice(0,32);
      uploaded.set(handle,input);
      return Response.json({upload_id:handle,chunk_size:100000,chunks:Math.ceil(input.size/100000)});
    }
    if (url.pathname.includes('/chunks/')) return new Response(null,{status:204});
    if (url.pathname.endsWith('/complete')) {
      const handle=url.pathname.split('/')[3];
      return Response.json({file_id:handle,uri:'genai-file://'+handle});
    }
    if (url.pathname === '/v1/higgsfield/quotes') {
      quotedInput=JSON.parse(request.body);
      receipt={id,request_key:quotedInput.key,workspace_id:'studio',quote_ref:'quote:scene',credits:42.5,gateway_origin:origin,
        medias:quotedInput.medias.map((m,i)=>({role:m.role,value:'media-'+i,sha256:m.sha256})),status:'quoted',job_id:null,result_url:null,detail:null};
      return Response.json({...receipt,gateway_origin:wrongOrigin?'https://other.example':origin});
    }
    assert.ok(url.pathname.startsWith('/v1/higgsfield/quotes/'+id));
    if (url.pathname.endsWith('/submit')) {
      if (expired) {
        receipt={...receipt,status:'failed',detail:'Quote expired before submission. Use a new request ID.'};
        return Response.json(receipt);
      }
      if (failBeforeReceive) { failBeforeReceive=false; throw new TypeError('request lost before gateway'); }
      submissionCount++;
      receipt={...receipt,status:'completed',job_id:'job-one',result_url:'https://media.example/take.mp4'};
      throw new TypeError('connection lost after submit');
    }
    assert.equal(request.method,'GET');
    return Response.json(receipt);
  });
  const input={episode:f.episode,sceneNo:1,requestId:'hf-first',maxCostUsd:1,args:{maxCredits:43}};
  await assert.rejects(planManagedVideo({...input,args:{maxCredits:42}}),/credit_limit/);
  wrongOrigin=true;
  await assert.rejects(planManagedVideo(input),/gateway_origin/);
  wrongOrigin=false;
  const plan=await planManagedVideo(input);
  assert.deepEqual(plan.shotIds,['s1','s2']);
  assert.equal(quotedInput.duration,6);
  assert.equal(quotedInput.aspect_ratio,'9:16');
  const longAudio=path.join(dir,'long.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=duration=31','-ar','8000',longAudio]);
  const firstSlot=f.board.SCENES[0].visual.video;
  f.board.SCENES[0].visual.video={...firstSlot,referenceAudioPaths:['long.wav']};
  f.save();
  assert.throws(()=>planVideo(input,false),/30 seconds total/);
  f.board.SCENES[0].visual.video=firstSlot;
  f.save();
  assert.match(quotedInput.prompt,/Shot 1:[\s\S]*hero says: "You came\."[\s\S]*Shot 2:[\s\S]*guest says: "I stayed\."/);
  assert.match(quotedInput.prompt,/@Audio 2/);
  const sceneDirection=f.board.STRUCTURE.scenes[0].videoDirection;
  sceneDirection.prompt='Shot 1: hero says: "You came."\nShot 2: guest says: "I stayed."';
  f.save();
  const authored=planVideo(input,false).args.prompt;
  assert.match(authored,/@Audio 1 supplies the speaking timbre for hero/);
  assert.match(authored,/@Audio 2 supplies the speaking timbre for guest/);
  assert.match(authored,/@Image \d+ provides/);
  f.board.SB_DOC.characters[0].name='Mina';
  f.board.SCENES[0].visual.references=[{id:'branch',role:'object',use:'video',path:'opening.png',purpose:'The willow branch.'}];
  sceneDirection.prompt='Shot 1: Hold on {branch.image}. Mina says: "You came."\nShot 2: guest says: "I stayed."';
  f.save();
  const byName=planVideo(input,false);
  assert.match(byName.args.prompt,/Hold on @Image \d+\. Mina says: "You came\."/);
  assert.equal(byName.authoredPrompt,sceneDirection.prompt);
  assert.throws(()=>planVideo({...input,prompt:sceneDirection.prompt.replace('Mina says','guest says')},false),/scene_dialogue_speaker/);
  assert.throws(()=>planVideo({...input,prompt:sceneDirection.prompt.replace('branch.image','unknown.image')},false),/placeholder_unresolved/);
  delete f.board.SB_DOC.characters[0].name;
  delete f.board.SCENES[0].visual.references;
  f.board.SCENES[0].timeline={startFrame:0,endFrame:72,transition:'open',framing:'Medium shot.',action:'The host greets the visitor.',
    dialogueCues:[{lineId:'line-0',frame:15}]};
  f.save(); assert.throws(()=>planVideo(input,false),/exact onset.*line-0.*15/);
  delete f.board.SCENES[0].timeline;
  sceneDirection.prompt='Shot 1:\nShot 2: hero says: "You came." guest says: "I stayed."';
  f.save(); assert.throws(()=>planVideo(input,false),/scene_dialogue_shot/);
  delete sceneDirection.prompt;
  f.save();
  const twoTurns='Shot 1: hero says: "You came." guest says: "I stayed."\nShot 2: The boat tilts.';
  const speakers=[{speaker:'hero',name:'hero'},{speaker:'guest',name:'guest'}];
  const sameShot=speakers.map((s,i)=>({...s,shotNumber:1,tts:i?'I stayed.':'You came.'}));
  assert.doesNotThrow(()=>assertSceneDialogue(twoTurns,sameShot,speakers,twoTurns,true,false,true));
  assert.ok(uploaded.size>=4);
  assert.deepEqual(plan.higgsfieldQuote.medias.map(m=>m.role),quotedInput.medias.map(m=>m.role));
  assert.ok(quotedInput.medias.some(m=>m.role==='start_image'));
  const call={episode:f.episode,planId:plan.id};
  await assert.rejects(executeVideo(call,dispatchVideo),/approval_required/);
  approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve 42.5 workspace credits'});
  const old=fs.readFileSync(path.join(dir,'hero.wav'));
  fs.appendFileSync(path.join(dir,'hero.wav'),'changed');
  await assert.rejects(executeVideo(call,dispatchVideo),/stale|pin the approved voice|scene_speech/);
  fs.writeFileSync(path.join(dir,'hero.wav'),old);
  await assert.rejects(executeVideo(call,dispatchVideo),/lost before gateway/);
  assert.equal((await videoStatus({episode:f.episode,requestId:input.requestId,action:'refresh'})).status,'reserved');
  assert.equal(submissionCount,0);
  await assert.rejects(executeVideo(call,dispatchVideo),/connection lost/);
  const recovered=await videoStatus({episode:f.episode,requestId:input.requestId,action:'refresh'});
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.providerId,'job-one');
  const result=JSON.parse(recovered.result.content[0].text);
  assert.equal(result.meta.gatewayOrigin,origin);
  assert.equal(result.meta.credits,42.5);
  assert.deepEqual(fs.readFileSync(result.videoPath),video);
  assert.deepEqual(await executeVideo(call,dispatchVideo),recovered.result);
  await assert.rejects(verifyHiggsfieldOutput(takes,{...plan.args,resolution:'4k'}),/approved 4k tier/);
  const review=require('../../skills/storyboard/references/video-production.js');
  const select=mediaSha256=>videoStatus({episode:f.episode,action:'select_take',requestId:input.requestId,planId:plan.id,mediaSha256});
  const refresh=()=>videoStatus({episode:f.episode,requestId:input.requestId,action:'refresh'});
  const report=()=>videoStatus({episode:f.episode});
  const card=review.render(await report(),undefined,'en',1);
  assert.match(card,/Higgsfield quote \(credits\)<\/dt><dd>42\.5</);
  assert.match(card,/Higgsfield workspace<\/dt><dd>studio</);
  assert.match(card,/Cost \(USD\)/);
  const replaced=Buffer.concat([video,Buffer.from('other bytes')]);
  const stored={shots:plan.shotIds,path:path.relative(dir,result.videoPath)};
  fs.writeFileSync(result.videoPath,replaced);
  await assert.rejects(select(digest(replaced)),/take_mismatch/);
  assert.equal(review.scenePlayback(await report(),stored,1,plan.shotIds),undefined);
  await refresh();
  assert.deepEqual(fs.readFileSync(result.videoPath),video);
  await select(digest(video));
  assert.equal(review.scenePlayback(await report(),stored,1,plan.shotIds),stored.path);
  fs.writeFileSync(result.videoPath,replaced);
  const changed=await report();
  assert.equal(changed.summary.attachedShots,0);
  assert.equal(changed.candidates.find(c=>c.planId===plan.id).mediaSha256,null);
  assert.equal(review.scenePlayback(changed,stored,1,plan.shotIds),undefined);
  served=replaced;
  assert.equal((await refresh()).status,'submission_unknown');
  served=video;
  assert.equal((await refresh()).status,'completed');
  assert.equal(review.scenePlayback(await report(),stored,1,plan.shotIds),stored.path);
  const oldPlan=await planManagedVideo({...input,requestId:'hf-expiring'});
  approveVideo({episode:f.episode,planIds:[oldPlan.id],request:'Approve this quote.'});
  expired=true;
  const denied=await executeVideo({episode:f.episode,planId:oldPlan.id},dispatchVideo);
  assert.equal(denied.terminal,true);
  const expiredJob=await videoStatus({episode:f.episode,requestId:'hf-expiring'});
  assert.equal(expiredJob.status,'failed');
  assert.equal(expiredJob.settledUsd,0);
  expired=false;
  const fresh=await planManagedVideo({...input,requestId:'hf-fresh'});
  assert.notEqual(fresh.id,oldPlan.id);
  await assert.rejects(executeVideo({episode:f.episode,planId:fresh.id},dispatchVideo),/approval_required/);
  assert.equal(submissionCount,1);
});

test('Higgsfield preserves each shot and refuses model or frame constraints before a quote', t => {
  const f=fixture(t,{engine:'higgsfield',model:'magi_2',resolution:'1080p'});
  f.board.FORMAT='shorts-9x16';
  f.board.SCENES=f.board.SCENES.map((card,i)=>({...card,scene:1,duration:3,shot:{size:'ms'},referenceImage:'opening.png',
    visual:{frames:{mode:'reference',start:'opening.png'},action:i?'The bird takes off.':'The bird lands.'}}));
  f.board.STRUCTURE={scenes:[{no:1,videoDirection:{openingPositions:[],emotion:'Anticipation.'}}]};
  f.save();
  const input={episode:f.episode,sceneNo:1,requestId:'magi-dry',maxCostUsd:1};
  const dry=()=>planVideo(input,false);
  assert.equal(dry().args.resolution,'1080p');
  assert.equal(dry().args.medias.filter(m=>m.role==='image_references').length,1);
  f.board.SCENES[0].visual.video={generateAudio:false};
  f.save(); assert.equal(dry().args.generateAudio,false);
  assert.throws(()=>planVideo({...input,args:{generateAudio:true}},false),/scene_audio_conflict/);
  f.board.SCENES[1].visual.video={generateAudio:true};
  f.save(); assert.throws(dry,/scene_audio_conflict/);
  delete f.board.SCENES[0].visual.video;
  delete f.board.SCENES[1].visual.video;
  f.save();
  assert.throws(()=>planVideo(input),/quote_required/);
  f.board.STRUCTURE.scenes[0].videoDirection.prompt='Shot 2: The bird flies.\nShot 1: The bird lands.';
  f.save(); assert.throws(dry,/numbered shot/);
  delete f.board.STRUCTURE.scenes[0].videoDirection.prompt;
  for (const [index,role,frame] of [[0,'end',35],[0,'end',71],[1,'start',72],[1,'start',99]]) {
    f.board.SCENES[index].timeline={startFrame:index*72,endFrame:(index+1)*72,transition:index?'hard_cut':'open',
      framing:'Medium shot.',action:'The bird lands.',images:[{frame,role,path:'opening.png'}]};
    f.save(); assert.throws(dry,new RegExp('scene_image_scope:.*s'+(index+1)+' '+role+' at frame '+frame));
    delete f.board.SCENES[index].timeline;
  }
  f.board.STRUCTURE.scenes[0].videoDirection.keyframes=[{frame:24,path:'opening.png'}];
  f.save(); assert.throws(dry,/interior keyframe/);
  delete f.board.STRUCTURE.scenes[0].videoDirection.keyframes;
  f.board.STRUCTURE.scenes[0].frames={start:'opening.png'};
  f.save(); assert.throws(dry,/MAGI 2 accepts/);
  f.board.SCENES[0].visual.frames.keyframes=[{atSeconds:1,image:'opening.png',state:'The bird turns.',strength:0.4}];
  f.save(); assert.throws(dry,/interior keyframe/);
  delete f.board.SCENES[0].visual.frames.keyframes;
  f.board.SCENES[0].visual.frames.storyboardKeyframes=[{file:'opening.png',startSeconds:1}];
  f.save(); assert.throws(dry,/interior keyframe/);
  f.board.SCENES=f.board.SCENES.slice(0,1);
  f.board.SCENES[0].duration=5;
  f.board.SCENES[0].visual.frames={mode:'first',start:'opening.png'};
  delete f.board.STRUCTURE.scenes[0].frames;
  f.save(); assert.deepEqual(dry().args.medias.map(m=>m.role),['start_image']);
  f.board.STRUCTURE.scenes[0].videoDirection.prompt='The bird settles carefully on the rain-soaked branch.';
  f.save(); assert.ok(dry().args.prompt.endsWith(f.board.STRUCTURE.scenes[0].videoDirection.prompt));
  delete f.board.STRUCTURE.scenes[0].videoDirection.prompt;
  f.board.SCENES[0].visual.action='Hold on {s1.image}.';
  f.save(); assert.match(dry().args.prompt,/Hold on the opening frame/);
  const shot = f.board.SCENES[0];
  fs.writeFileSync(path.join(f.episode,'storyboard','closing.png'),png);
  shot.visual.frames = {mode:'first_last',start:'opening.png',end:'closing.png'};
  shot.visual.guideFrames = [{required:true,path:'closing.png'}];
  f.board.STORY = {shotBoundaryVersion:1};
  f.board.STRUCTURE.scenes[0].directionDefaults = {cameraPolicy:'Hold a fixed frame.'};
  f.save();
  const plan = dry();
  assert.deepEqual(plan.requiredPictures.map(row=>row.field),['medias[0].sourcePath','medias[1].sourcePath']);
  assert.equal(plan.args.medias[1].role,'end_image');
  const folder=path.join(f.root,'data/c/assets/characters/hero');
  fs.mkdirSync(folder,{recursive:true});
  const panels={};
  for (const view of ['face','front','back']) {
    panels[view]={file:view+'.png'};
    fs.writeFileSync(path.join(folder,view+'.png'),png);
  }
  fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
  f.board.SB_DOC={characters:[{id:'hero',panels:{face:path.relative(path.join(f.episode,'storyboard'),path.join(folder,'face.png'))}}]};
  shot.visual.character=['hero'];
  shot.visual.action='The hero stands at the door.';
  const direction=f.board.STRUCTURE.scenes[0].videoDirection;
  direction.openingPositions=[{character:'hero',position:'At the door.',images:[]}];
  delete shot.visual.guideFrames;
  f.save();
  assert.deepEqual(dry().args.medias.map(m=>m.role),['start_image','end_image']);
  shot.visual.frames={mode:'first',start:'opening.png'};
  for (const staged of [false,true]) {
    direction.stagedAction=staged;
    f.save();
    assert.deepEqual(dry().args.medias.map(m=>m.role),['start_image']);
  }
  assert.ok(!fs.readdirSync(folder).some(file=>file.startsWith('sheet-')));
  shot.visual.references=[{id:'coat',role:'prop',use:'video',path:'closing.png',purpose:'Keep the blue coat.'}];
  f.save();
  assert.throws(dry,/MAGI 2 accepts/);
  delete shot.visual.references;
  shot.visual.frames.mode='reference';
  f.save();
  const references=dry().args.medias;
  assert.ok(references.every(m=>m.role==='image_references'));
  assert.deepEqual(references.map(m=>path.basename(m.sourcePath).replace(/sheet-[a-f0-9]{64}/,'sheet')).sort(),
    ['face.png','opening.png','sheet.png']);
  delete direction.stagedAction;
  shot.shot.videoDesign={before:'The hero waits.',action:shot.visual.action,after:'The hero listens.'};
  Object.assign(f.board,require('../../skills/storyboard/references/shot-video-raise.js').raiseToShotVideo(f.board).board);
  f.board.SCENES[0].shot.cameraWork={technique:'camera.static',reason:'Hold on the hero.'};
  f.save();
  assert.deepEqual(planVideo({...input,part:'s1'},false).args.medias.map(m=>m.role),['start_image']);
  assert.throws(()=>settings.validateModels({video:{engine:'higgsfield',model:'seedance_2_5_flash',resolution:'1080p'}},true),/Higgsfield/);
});

test('Higgsfield project handoff and production forecast select the same storyboard adapter', t => {
  const {handoff}=require('../../skills/_shared/project-settings.js');
  const {resolveVideoChoice}=require('../../skills/storyboard/references/production-mode.js');
  const {quote}=require('../../skills/autoproduce/references/production-cost.js');
  const {scenePlan}=require('../../skills/produce/references/seedance-route.js');
  for (const model of ['seedance_2_5','seedance_2_5_flash','magi_2']) {
    const choice={engine:'higgsfield',model,resolution:model==='magi_2'?'1080p':'720p'};
    const f=fixture(t,choice);
    const saved=handoff(settings.snapshotSettings(f.root,f.episode));
    Object.assign(f.board.PRODUCTION,saved.PRODUCTION,{mode:'full_video'});
    f.board.FORMAT='shorts-9x16';
    f.board.STRUCTURE={scenes:[{no:1,videoDirection:{emotion:'Calm.',openingPositions:[]}}]};
    for (const [index,card] of f.board.SCENES.entries()) Object.assign(card,{type:'points',duration:3,scene:1,shot:{size:'ms'},
      visual:{video:{prompt:'The bird lands.'},action:index?'The bird looks up.':'The bird lands.',frames:{mode:'reference',start:'opening.png'}}});
    assert.equal(saved.PRODUCTION.videoModel.engine,'higgsfield');
    for (const shape of ['handoff','model-only','explicit-shot']) {
      if (shape==='model-only') {
        delete f.board.PRODUCTION.videoModel.engine;
        for (const card of f.board.SCENES) card.visual.video.model=model;
      }
      if (shape==='explicit-shot') for (const card of f.board.SCENES) card.visual.video.engine='higgsfield';
      f.save();
      const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'handoff',maxCostUsd:1},false);
      assert.equal(plan.tool,'higgsfield_scene');
      assert.equal(plan.args.model,model);
      assert.equal(scenePlan(f.board.SCENES[0],f.board.PRODUCTION).liveQuoteRequired,true);
      const cost=quote(f.board);
      assert.equal(cost.videoProvider,'higgsfield');
      assert.deepEqual(cost.options.full_video.pendingCreditScenes,[1]);
      assert.deepEqual([cost.options.full_video.clips,cost.options.full_video.firstPassUsd,cost.options.full_video.rows[0].usd],[1,null,null]);
      if (shape==='handoff') {
        const dir=path.join(f.episode,'storyboard');
        const preview=JSON.parse(execFileSync(process.execPath,[require.resolve('../../skills/autoproduce/references/cost-preview.js'),dir,'--json'],{encoding:'utf8'}));
        assert.deepEqual(preview.forecast.pendingCreditScenes,[1]);
        assert.equal(preview.forecast.rows.find(row=>row.engine==='higgsfield').key,null);
        const cli=execFileSync(process.execPath,[require.resolve('../../skills/autoproduce/references/production-cost.js'),dir],{encoding:'utf8'});
        assert.match(cli,/Higgsfield credit quote pending/);
      }
    }
    const legacy=resolveVideoChoice({videoModel:{model}}, {id:'old',visual:{}});
    assert.equal(legacy.selection.engine,'higgsfield');
  }
  const caps=videoCatalog().adapters.find(row=>row.tool==='higgsfield_scene').sceneInputs;
  assert.ok(caps.openingImage && caps.endingImage);
});

test('H3 fills free slots with spoken and reaction compositions and reports only files in the request', async t => {
 const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'});
 const [first,last] = f.board.SCENES, dir=path.join(f.episode,'storyboard');
 delete first.duration; delete last.duration;
 last.referenceImage='guest.png';
 f.board.STRUCTURE.scenes[0].videoDirection.h3Pacing={seconds:9};
 const frames=Array.from({length:11},(_,i) => {
   const file='pose-'+i+'.png';
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=0x20'+(25*i).toString(16).padStart(2,'0')+'a0:s=16x16','-frames:v','1',path.join(dir,file)]);
   return {path:file,triggers:[i%2?'reaction':'angle'],picture:'Pose '+i};
 });
 first.visual={...first.visual,guideFrames:frames.slice(0,5)};
 last.visual={...last.visual,guideFrames:[...frames.slice(5),{triggers:['result'],picture:'Empty hand'}]};
 f.save();
 const p=planVideo({episode:f.episode,sceneNo:1,requestId:'pose-guides',maxCostUsd:0},false);
 const submitted=new Set(p.args.references.map(ref => ref.imagePath));
 assert.ok(p.guideFrameInputs.some(row=>row.status==='in_request'));
 assert.ok(p.guideFrameInputs.some(row=>row.status==='board_only'));
 assert.equal(p.guideFrameInputs.at(-1).status,'pending');
 for (const row of p.guideFrameInputs.filter(r=>r.path))
   assert.equal(row.status==='in_request',submitted.has(path.join(dir,row.path)));
 assert.match(p.args.prompt,/Shot 1 follows these visual states in order:.*guide-1\.image.*guide-2\.image/);
 assert.match(p.args.prompt,/Shot 2 follows these visual states in order/);
 assert.ok(p.args.references.length + p.args.cast.reduce((n,c)=>n+c.images.length,0) <=9);
 assert.equal(p.args.shots.length,1);
});

test('a stored H3 prompt can refer to the stable ID of a middle storyboard picture', async t => {
 const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'});
 const [first,last]=f.board.SCENES, direction=f.board.STRUCTURE.scenes[0].videoDirection;
 delete first.duration; delete last.duration; last.referenceImage='guest.png';
 direction.h3Pacing={seconds:9}; direction.referenceContinuity.groups[0].throughCard=3;
 const file=path.join(f.episode,'storyboard','turned.png');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=32x16','-frames:v','1',file]);
 f.board.SCENES.splice(1,0,{id:'s0911',scene:1,referenceImage:'turned.png',shot:{size:'cu',render:{mode:'generated_video'}},visual:{action:'The buckle turns.'}});
 const input={episode:f.episode,sceneNo:1,requestId:'middle-guide',maxCostUsd:0};
 f.save();
 const p=planVideo(input,false);
 direction.prompt=p.args.prompt.replace('[Shot 2]','[Shot 2] Match {s0911.image}.');
 f.save();
 const named=planVideo(input,false);
 assert.ok(named.args.references.some(row=>row.id==='s0911' && row.imagePath===file));
 assert.match(named.args.prompt,/Match \{s0911\.image\}/);
});

test('a micro pull-back on the first speaking shot travels as reference pictures on Seedance and Higgsfield scenes', async t => {
 for (const video of [{engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',resolution:'720p'},{engine:'higgsfield',model:'seedance_2_5',resolution:'720p'}]) await t.test(video.engine, async t => {
  const seedance = video.engine === 'seedance';
  const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],video,...(seedance ? [[60,60],3] : [[72,72]]));
  const dir = path.join(f.episode,'storyboard'), scene = f.board.STRUCTURE.scenes[0], [first, second] = f.board.SCENES;
  if (seedance) {
    for (const card of f.board.SCENES) {
      const character = card.narration[0].speaker, sheet = path.join(f.root,'assets/characters',character);
      fs.mkdirSync(sheet,{recursive:true});
      for (const view of ['face','front']) fs.copyFileSync(path.join(dir,character+'.png'),path.join(sheet,view+'.png'));
      fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'front.png'}}}));
      registeredFace(t,sheet,'asset-'+character);
      f.board.SB_DOC.characters.find(person => person.id === character).voiceReference.imagePaths = [path.join(sheet,'face.png')];
      card.visual.character = character;
      card.visual.characterInputs = [{character,bodyView:'front'}];
    }
    delete scene.speakerReferences;
  } else f.board.FORMAT = 'shorts-9x16';
  for (const [file, source] of [['opening.png','testsrc=s=64x36'],['second.png','smptebars=s=64x36']])
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',source,'-frames:v','1',path.join(dir,file)]);
  second.referenceImage = 'second.png';
  f.board.STORY = {...f.board.STORY,shotBoundaryVersion:1,sceneCameraVersion:2};
  scene.pictureBeats = [{key:'ask'},{key:'answer'}];
  first.pictureBeat = 'ask'; second.pictureBeat = 'answer';
  scene.directionDefaults = {cameraMoves:[{pictureBeat:'ask',technique:'camera.dolly-out',cue:'The host looks up.',target:'the host',amplitude:'micro',scale:.94}]};
  f.save();
  const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'pull-first',...(seedance ? {wholeScene:true} : {maxCostUsd:1,args:{maxCredits:43}})},seedance);
  // The shot opens on its crop and lands on the scene picture. Neither route can pin an ending to a frame, so both travel as references.
  assert.deepEqual(plan.requiredPictures.filter(row => row.shotId === first.id).map(row => [row.role,path.relative(dir,row.path).startsWith('images/camera-guides/')]),
    [['opening',true],['camera-start-1',true],['camera-end-2',false]]);
  assert.match(plan.args.prompt, /The camera pulls back slightly from the host\./);
  assert.match(plan.args.prompt, /You came\.[\s\S]*I stayed\./);
  if (seedance) approveVideo({episode:f.episode,planIds:[plan.id],request:'Approve this take.'});
 });
});

test('a scene with a hold, a micro move and an unset beat compiles each state for H3 and for LTX', async t => {
 for (const model of ['minimax-h3','ltx-2.5-22b-distilled']) await t.test(model, async t => {
  const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model,resolution:model==='minimax-h3'?'288x512':'576x1024'});
  const [host, guest] = f.board.SCENES;
  const dir = path.join(f.episode,'storyboard'), scene = f.board.STRUCTURE.scenes[0];
  f.board.STORY = {...f.board.STORY,shotBoundaryVersion:1};
  guest.referenceImage = 'guest.png';
  host.narration[0].tts = 'Wait.';
  guest.narration[0].tts = 'Yes.';
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=s=64x36','-frames:v','1',path.join(dir,'key.png')]);
  const insert = {id:'insert',scene:1,duration:2,shot:{size:'cu',angle:'eye'},referenceImage:'key.png',visual:{action:'The key turns.'}};
  f.board.SCENES.splice(1,0,insert);
  scene.pictureBeats = [{key:'ask'},{key:'key'},{key:'answer'}];
  host.pictureBeat = 'ask'; insert.pictureBeat = 'key'; guest.pictureBeat = 'answer';
  scene.directionDefaults = {cameraMoves:[{pictureBeat:'key',technique:'camera.dolly-in',cue:'The key turns.',target:'the key',amplitude:'micro',scale:1.06}],
    cameraHolds:[{pictureBeat:'ask',reason:'Her line carries the beat.'}],cameraRest:'unset'};
  if (scene.videoDirection.referenceContinuity) scene.videoDirection.referenceContinuity.groups[0].throughCard = 3;
  if (model==='minimax-h3') scene.videoDirection.h3Pacing = {seconds:9};
  f.save();
  const plan = planVideo({episode:f.episode,sceneNo:1,requestId:'four-states',maxCostUsd:0},false);
  const prompt = plan.args.prompt, crop = plan.guideFrameInputs.at(-1);
  assert.match(crop.path, /^images\/camera-guides\/insert-[0-9a-f]{16}\.png$/);
  assert.deepEqual(plan.promptGuidance.advice.filter(row => row.code.startsWith('camera_')).map(row => row.code), ['camera_move_unset']);
  if (model === 'minimax-h3') {
    const [, held, micro, unset] = prompt.split(/\[Shot \d\]/);
    assert.match(held,/Hold the camera fixed for this setup\./);
    assert.doesNotMatch(held,/The camera holds a static frame/);
    assert.match(micro, /The camera pushes in with small amplitude at slow speed toward the key\. Final composition: the same framing with the key about 6% larger\. One uninterrupted camera move: start \{insert-composition\.image\}, end \{insert-guide-2\.image\}\./);
    assert.doesNotMatch(unset.split('Closing state:')[0], /camera/i);
    assert.equal(crop.status, 'in_request');
    assert.ok(plan.requiredPictures.some(row => row.shotId === 'insert' && row.role === 'camera-end-2' && path.relative(dir,row.path) === crop.path));
  } else {
    // LTX takes one picture per shot: the move travels in words and the crop stays on the board.
    const [held, micro, unset] = prompt.split('Relief.')[1].split('Then cut directly.');
    assert.match(held, /The camera holds a static frame\./);
    assert.match(micro, /The camera pushes in toward the key\. Final composition: the same framing with the key about 6% larger\./);
    assert.doesNotMatch(unset.split('Keep the entire video image')[0], /camera/i);
    assert.equal(crop.status, 'board_only');
    assert.equal(plan.requiredPictures.some(row => row.role === 'camera-end-2'), false);
  }
  if (model === 'minimax-h3') {
    // The prompt tool binds each state in this model's wording, and the stored prompt plans and is approved with no camera report.
    const read = JSON.parse((await ROUTES.prompt_read({episode:f.episode})).content[0].text);
    const draft = plan.promptTemplate.replace('Follow the described camera movement and actions in order.\n','').replace(/Shot 2 follows these visual states in order:[^\n]*\n/,'');
    const wrote = await ROUTES.prompt_write({episode:f.episode,expectedSha256:read.sha256,expectedBoardRevision:read.boardRevision,videoPrompts:[{sceneNo:1,prompt:draft}]});
    assert.ok(!wrote.isError, wrote.content[0].text);
    const [, held, micro, unset] = readBoard(dir).win.STRUCTURE.scenes[0].videoDirection.prompt.split(/\[Shot \d\]/);
    assert.match(held, /\[Storyboard camera\] The camera holds a static frame\. \[\/Storyboard camera\]/);
    assert.match(micro, /\[Storyboard camera\] Camera cue: The key turns\. The camera pushes in with small amplitude at slow speed toward the key\. Final composition: the same framing with the key about 6% larger\. \[\/Storyboard camera\]/);
    assert.doesNotMatch(unset, /\[Storyboard camera\]/);
    const stored = planVideo({episode:f.episode,sceneNo:1,requestId:'stored',maxCostUsd:0});
    assert.doesNotMatch(JSON.stringify([stored.warnings ?? [], stored.directionWarnings ?? []]), /h3_camera_|scene_camera_stale/);
    approveVideo({episode:f.episode,planIds:[stored.id],request:'Approve this take.'});
  }
  // A pull-back opens its shot on the crop: on the insert, and on the speaking shot whose picture is the scene opening.
  // The crop is a guide, never an ending the route cannot send, and each plan is approved as planned.
  execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','smptebars=s=64x36','-frames:v','1',path.join(dir,'opening.png')]);
  for (const [beat, id] of [['key','insert'],['ask',host.id]]) {
    scene.directionDefaults = {cameraMoves:[{pictureBeat:beat,technique:'camera.dolly-out',cue:'The key turns.',target:'the key',amplitude:'micro',scale:.94}]};
    f.save();
    const pulled = planVideo({episode:f.episode,sceneNo:1,requestId:'pull-'+id,maxCostUsd:0});
    assert.match(path.relative(dir, pulled.requiredPictures.find(row => row.shotId === id && row.role === 'opening').path), /^images\/camera-guides\//, id);
    assert.match(pulled.args.prompt, /The camera pulls back (?:with small amplitude at slow speed )?from the key\./);
    assert.match(pulled.args.prompt, /"Wait\."[\s\S]*"Yes\."/);
    assert.doesNotMatch(JSON.stringify(pulled.directionWarnings ?? []), /scene_picture_omitted/);
    approveVideo({episode:f.episode,planIds:[pulled.id],request:'Approve this take.'});
  }
 });
});

test('strict H3 binds every shot opening in its own paragraph and refuses a missing required guide', async t => {
  const f = await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'288x512'});
  const [host, guest] = f.board.SCENES;
  const dir = path.join(f.episode,'storyboard');
  const direction = f.board.STRUCTURE.scenes[0].videoDirection;
  f.board.STORY = {...f.board.STORY,shotBoundaryVersion:1};
  f.board.STRUCTURE.scenes[0].directionDefaults = {cameraPolicy:'Hold a fixed frame.'};
  guest.referenceImage = 'guest.png';
  host.narration[0].tts = 'Wait.';
  guest.narration[0].tts = 'Yes.';
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=gold:s=32x32','-frames:v','1',path.join(dir,'key.png')]);
  const insert = {id:'insert',scene:1,referenceImage:'key.png',visual:{action:'The key turns.'}};
  f.board.SCENES.splice(1,0,insert);
  direction.referenceContinuity.groups[0].throughCard = 3;
  direction.h3Pacing = {seconds:9};
  f.save();
  const input = {episode:f.episode,sceneNo:1,requestId:'openings',maxCostUsd:0};
  const plan = planVideo(input,false);
  assert.deepEqual(plan.requiredPictures.map(row=>row.shotId),[host.id,'insert',guest.id]);
  assert.match(plan.args.prompt.split('[Shot 2]')[1].split('[Shot 3]')[0],/\{insert-composition.image\}/);
  insert.visual.guideFrames = [{triggers:['result'],picture:'The lock falls.',required:true}];
  f.save();
  assert.throws(()=>planVideo(input,false),/shot_image_required: draw insert guide-1/);
});

test('a scene-owned move binds start, waypoint and landing to one H3 shot', t => {
 const f = fixture(t,{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'});
 const dir = path.join(f.episode,'storyboard');
 for (const color of ['red','blue']) execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c='+color+':s=4x4',
   '-frames:v','1',path.join(dir,color+'.png')]);
 const move = {pictureBeat:'arch',technique:'camera.follow',target:'Mira',cue:'Mira steps forward.',
   path:'Follow Mira through the arch.',end:'The boat beyond her shoulder.'};
 const scene = {no:1,pictureBeats:[{key:'arch'}],directionDefaults:{cameraMoves:[move]},
   videoDirection:{openingPositions:[],emotion:'Discovery.',h3Pacing:{seconds:5},prompt:'[Shot 1] Mira walks through the arch.',
     referenceContinuity:{opening:'Mira faces the arch.',bridge:'Mira crosses the arch.',closing:'The boat appears.',
       groups:[{throughCard:1,action:'Mira walks through the arch.'}]}}};
 const guides = ['start','via','end'].map((cameraAnchor,i)=>({cameraAnchor,triggers:[i?'continuity':'opening'],
   path:['opening.png','red.png','blue.png'][i],picture:['Before the arch.','Under the arch.','Beyond the arch.'][i]}));
 const card = {id:'s0001',scene:1,pictureBeat:'arch',referenceImage:'opening.png',visual:{guideFrames:guides},
   shot:{render:{mode:'generated_video'}}};
 f.board.STRUCTURE.scenes = [scene];
 f.board.SCENES = [card];
 f.save();
 const make = () => planVideo({episode:f.episode,sceneNo:1,requestId:'arch',maxCostUsd:0},false);
 const plan = make();
 assert.deepEqual(plan.shotIds,['s0001']);
 assert.deepEqual(plan.requiredPictures.map(p=>p.role),['camera-start-1','camera-via-2','camera-end-3']);
 assert.equal(new Set(plan.requiredPictures.map(p=>p.field)).size,3);
 assert.match(plan.args.prompt,/one uninterrupted camera move: start \{[^}]+\}, via \{[^}]+\}, end \{[^}]+\}/i);
 const originalPrompt = scene.videoDirection.prompt;
 scene.videoDirection.prompt = bindDraftCamera(originalPrompt,[{...move,shotId:card.id,movement:'tracking from behind'}]);
 f.save();
 const compiled = make().sceneRequest.prompt;
 for (const text of [move.cue,move.path,move.end]) assert.equal(compiled.split(text).length-1, 1, text);
 assert.doesNotMatch(compiled,/\[Storyboard camera\]/);
 scene.videoDirection.prompt = originalPrompt;
 const pathBefore = move.path;
 move.path = 'Cut to an overhead insert of the boat.';
 assert.throws(f.save,/scene_camera_conflict/);
 move.path = 'Pan on a locked tripod as Mira crosses the arch.';
 assert.throws(f.save,/scene_camera_conflict/);
 move.path = pathBefore;
 const group = scene.videoDirection.referenceContinuity.groups[0];
 const actionBefore = group.action;
 group.action = 'Cut away to an overhead insert, then cut back to Mira.';
 assert.throws(f.save,/scene_camera_conflict/);
 group.action = actionBefore;
 const duplicate = path.join(dir,'duplicate.png');
 fs.copyFileSync(path.join(dir,'red.png'),duplicate);
 guides[2].path = 'duplicate.png';
 assert.throws(f.save,/scene_camera_duplicate_picture/);
 guides[2].path = 'blue.png';
 scene.videoDirection.prompt = '[Shot 1] The camera stays fixed throughout.';
 f.save();
 assert.throws(make,/scene_camera_conflict/);
 delete scene.videoDirection.prompt;
 guides.pop();
 assert.throws(f.save,/scene_camera_anchors/);
});

test('H3 binds silent background direction once to its own setup, even on an edited camera template',async t=>{
 const f=await pinnedSpeakerScene(t,'reference',['hero','guest'],{engine:'astra-genai',model:'minimax-h3',resolution:'544x960'},[72,72]);
 const [first,second]=f.board.SCENES, scene=f.board.STRUCTURE.scenes[0];
 second.referenceImage='guest.png';
 scene.place='왕궁 무도회장';
 scene.pictureBeats=[{key:'arrival'},{key:'reply'}];
 first.pictureBeat='arrival'; second.pictureBeat='reply';
 scene.directionDefaults={cameraMoves:[]};
 first.visual.extras='Guests near the orchestra.';
 f.save();
 const input={episode:f.episode,sceneNo:1,requestId:'banquet',maxCostUsd:0};
 const original=planVideo(input,false);
 const advice=p=>p.promptGuidance.advice.filter(a=>a.code==='background_action_unchecked');
 assert.equal(advice(original).length,2);
 assert.doesNotMatch(original.args.prompt,/Silent background/);
 first.shot.backgroundAction={mode:'motion',cue:'A guest nods at the three-second mark.'};
 f.save();
 assert.throws(()=>planVideo(input,false),/background_action_time/);
 const cue='A guest lowers her glass as the violinist reverses the bow.';
 first.shot.backgroundAction={mode:'motion',cue};
 second.shot.backgroundAction={mode:'hold',cue:'The spectators freeze in shock.'};
 const fixed='Hold the camera fixed for this setup.';
 const legacy='The camera holds a static frame.';
 scene.videoDirection.prompt=original.promptTemplate.replace(fixed,fixed+' '+legacy+' {s1.image} '+legacy+' '+fixed)
   .replace('[Shot 2]','Medium shot, at eye level. '+legacy+' The listener looks up.\n[Shot 2]')
   .replace('Play the described actions in order.','Follow the described camera movement and actions in order.');
 f.save();
 const planned=planVideo(input,false);
 const wire=genaiSceneBody(planned.args,file=>'asset://'+path.basename(file)).input;
 const [,a,b]=wire.prompt.split(/\[Shot \d\]/);
 assert.equal(advice(planned).length,0);
 assert.equal(a.split(fixed).length,2);
 assert.ok(!wire.prompt.includes(legacy));
 assert.equal(a.split(cue).length,2);
 assert.doesNotMatch(a,/spectators/);
 assert.match(b,/Silent background hold: The spectators freeze in shock/);
 assert.doesNotMatch(b,/violinist/);
 assert.deepEqual(planned.args.cast,original.args.cast);
 assert.deepEqual(planned.args.references,original.args.references);
 assert.deepEqual(planned.args.shots,original.args.shots);
 assert.equal(wire.prompt.split('You came.').length,2);
 scene.videoDirection.prompt=planned.promptTemplate;
 f.save();
 const saved=await planManagedVideo(input);
 assert.equal(saved.args.prompt,planned.args.prompt);
 assert.equal(saved.sceneRequest.prompt.split(cue).length,2);
 scene.videoDirection.prompt=planned.promptTemplate.replace(/^Silent background (.+)$/gm,'  Silent background $1  ');
 second.shot.backgroundAction={mode:'absent'};
 first.shot.backgroundAction={mode:'motion',cue:'A guest blinks.'};
 f.save();
 const changed=planVideo(input,false);
 assert.doesNotMatch(changed.args.prompt,/spectators|violinist/);
 assert.match(changed.args.prompt,/A guest blinks/);
 assert.notEqual(changed.id,saved.id);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[saved.id],request:'Old take'}),/video_plan_stale/);
 assert.equal(f.gateway.submitted.length,0);
});

test('Gemini Omni plans native speech, keeps voice samples off the wire and resumes an accepted interaction', async t => {
  const video={engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'1080p'};
  const f=fixture(t,video,{}, {engine:'none'});
  const scene={no:1,speakers:['guest'],frames:{start:'opening.png'},videoDirection:{openingPositions:[{character:'guest',images:[],position:'Off screen behind the door.'}],emotion:'A listener hesitates.'}};
  f.board.STRUCTURE={scenes:[scene]};
  const card=f.board.SCENES[0]; f.board.SCENES=[card];
  f.board.FORMAT='shorts-9x16';
  card.duration=6;card.shot={size:'ms',angle:'eye'};card.visual.action='The listener looks up.';
  card.narration=[{speaker:'guest',delivery:'off_screen',tts:'Come in.'}];
  const plan=()=>planVideo({episode:f.episode,sceneNo:1,requestId:'omni'});
  f.save();
  assert.throws(plan,/voice_lane_required/);
  scene.videoDirection.dialogueVoice='model_generated';
  f.save();
  scene.videoDirection.fps=30; f.save();
  assert.throws(plan,/24 fps/);
  delete scene.videoDirection.fps; f.save();
  const first=plan();
  assert.equal(first.tool,'gemini_omni_img2video');
  assert.equal(first.args.durationSeconds,6);
  assert.equal(first.args.aspectRatio,'9:16');
  assert.equal(first.voiceContinuity.strategy,'model_generated');
  assert.match(first.args.prompt,/Come in\./);
  assert.equal(first.args.referenceAudioPaths,undefined);
  assert.ok(first.quote.reserveUsd>0.625);
  fs.writeFileSync(path.join(f.episode,'storyboard/guest.png'),png);
  f.board.SB_DOC={characters:[{id:'guest',panels:{face:'guest.png'}}]};
  f.save();
  const offscreen=plan();
  assert.equal(offscreen.tool,'gemini_omni_img2video');
  assert.equal(offscreen.args.referenceImagePaths,undefined);
  assert.match(offscreen.args.prompt,/Come in\./);
  card.narration=[{speaker:'guest',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Is it safe?'}];
  f.save();
  const thought=plan();
  assert.ok(thought.args.prompt.includes('Is it safe?'));
  assert.match(thought.args.prompt,/inner voice/i);
  const old=config.geminiApiKey;
  config.geminiApiKey='fixture';
  t.after(()=>{config.geminiApiKey=old;});
  await f.execute(thought,async()=>{recordVideoSubmission('v1_id');return {isError:true,content:[{type:'text',text:'network lost'}]};});
  const urls=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(init.method,'GET');
    assert.equal(init.headers['x-goog-api-key'],'fixture');
    urls.push(url);
    if (url.endsWith('/interactions/v1_id')) return Response.json({id:'v1_id',status:'completed',
      usage:{total_input_tokens:100,total_output_tokens:50000,output_tokens_by_modality:[{modality:'video',tokens:50000}]},
      steps:[{type:'model_output',content:[{type:'video',uri:'https://generativelanguage.googleapis.com/v1beta/files/test:download?alt=media'}]}]});
    if (url.endsWith('/files/test')) return Response.json({state:'ACTIVE'});
    assert.ok(url.endsWith('/files/test:download?alt=media'));
    return new Response(execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=6',
      '-f','lavfi','-i','sine=d=6','-c:v','libx264','-threads','1','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']));
  });
  const receipt=await videoStatus({episode:f.episode,requestId:'omni',action:'refresh'});
  assert.equal(receipt.status,'completed');
  assert.equal(receipt.settledUsd,0.60015);
  assert.equal(urls.length,3);
  const dir=path.join(f.episode,'storyboard');
  const file=path.join(thought.args.outputPath,thought.args.filename);
  const mediaSha256=digest(fs.readFileSync(file));
  const {selected}=await videoStatus({episode:f.episode,requestId:'omni',planId:thought.id,action:'select_take',mediaSha256});
  assert.deepEqual(selected.nativeSpeechShotIds,['s1']);
  card.visual.video.clip=path.relative(dir,file);
  card.sound={audioSource:'video'};
  const check=()=>require('../../skills/produce/references/prepare-source-audio.js').checkAssemblyRoutes(f.board,dir);
  assert.equal(check().nativeSceneSpeech.get('s1').sha256,mediaSha256);
  card.narration[0].tts='Changed.';
  assert.throws(check,/scene_take_soundtrack/);
});

test('Gemini Omni automatically routes a speaking character portrait to the subject inputs',t=>{
  const f=fixture(t,{engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'720p'}, {}, {engine:'none'});
  fs.writeFileSync(path.join(f.episode,'storyboard/face.png'),png);
  f.board.SB_DOC={characters:[{id:'hero',panels:{face:'face.png'}}]};
  const scene={no:1,speakers:['hero'],frames:{start:'opening.png'},speakerReferences:[{character:'hero',path:'face.png'}],
    videoDirection:{openingPositions:[{character:'hero',images:[1],position:'At the door.'}],emotion:'Relieved.',dialogueVoice:'model_generated'}};
  f.board.STRUCTURE={scenes:[scene]};
  const card=f.board.SCENES[0]; f.board.SCENES=[card];
  card.duration=4;card.shot={size:'ms',angle:'eye'};card.visual.action='The host waves.';
  card.narration=[{speaker:'hero',delivery:'on_screen',tts:'Come in.'}];
  f.save();
  const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'portrait'});
  assert.equal(plan.tool,'gemini_omni_reference');
  assert.deepEqual(plan.args.referenceImagePaths.map(file=>path.basename(file)),['face.png','opening.png']);
});

test('Gemini Omni automatically binds required poses on a silent continuous shot',async t=>{
  const {card,plan}=await ballShot(t,{engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'720p'});
  card.duration=4;
  const result=plan();
  assert.equal(result.tool,'gemini_omni_reference');
  assert.deepEqual(result.requiredPictures.map(row=>row.role),['opening','guide-2','guide-3']);
  assert.deepEqual(result.args.referenceImagePaths.map(file=>path.basename(file)),['pose-1.png','pose-2.png','opening.png']);
  const {sceneSpeechRoute}=require('../../skills/_shared/scene-cast.js');
  const route=guide=>sceneSpeechRoute({frames:{start:'a.png',end:'z.png'}},
    [{visual:{guideFrames:[guide]}}],{engine:'gemini-omni'}).operation;
  assert.equal(route({path:'z.png',cameraAnchor:'end'}),'image');
  assert.equal(route({path:'mid.png',cameraAnchor:'middle'}),'reference');
});

test('Gemini Omni transmits ordered subject pictures and the scene opening as a guide', t => {
  const f=fixture(t,{engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'720p',operation:'reference'}, {}, {engine:'none'});
  const dir=path.join(f.episode,'storyboard');
  fs.writeFileSync(path.join(dir,'cup.png'),png);
  const scene={no:1,speakers:[],frames:{start:'opening.png'},videoDirection:{openingPositions:[],emotion:'A quiet table.'}};
  f.board.STRUCTURE={scenes:[scene]};
  const card=f.board.SCENES[0]; f.board.SCENES=[card];
  card.duration=4;card.shot={size:'ms',angle:'eye'};card.visual.action='Steam rises.';
  card.visual.references=[{id:'cup',role:'prop',use:'video',path:'cup.png',purpose:'Keep the red glaze.'}];
  f.save();
  const plan=planVideo({episode:f.episode,sceneNo:1,requestId:'subjects'});
  assert.equal(plan.tool,'gemini_omni_reference');
  assert.deepEqual(plan.args.referenceImagePaths.map(file=>path.basename(file)),['cup.png','opening.png']);
  assert.match(plan.args.prompt,/red glaze/);
  assert.equal(plan.args.generateAudio,true);
});

test('Gemini Omni keeps text-only requests on channel assets and settles an episode render once',async t=>{
  const f=fixture(t,{engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'720p'}, {}, {engine:'none'});
  f.board.STRUCTURE={scenes:[{no:1,speakers:[],videoDirection:{openingPositions:[],emotion:'A quiet morning.'}}]};
  const card=f.board.SCENES[0]; f.board.SCENES=[card];
  delete card.visual.frames;
  card.duration=4;card.shot={size:'ms',angle:'eye'};card.visual.action='A lake ripples in the wind.';
  f.save();
  const request={episode:f.episode,sceneNo:1,requestId:'lake'};
  assert.throws(()=>planVideo(request),/scene_speech_opening/);
  await routeLegacyVideo('gemini_omni_text2video',{prompt:'A lake.',outputPath:path.join(f.root,'data/c/assets')},
    async(tool,args)=>{assert.equal(args.model,'gemini-omni-1.2-flash');return {content:[]};});
  f.board.STRUCTURE.scenes[0].frames={start:'opening.png'};
  f.save();
  const plan=planVideo(request);
  assert.equal(plan.tool,'gemini_omni_img2video');
  const old=config.geminiApiKey;
  config.geminiApiKey='fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const clip=writeTinyMp4(f.episode,'lake.mp4',4), calls=[];
  const timer=setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>timer(fn,ms===10000?0:ms,...args));
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push(init.method);
    if(init.method==='POST')return Response.json({id:'lake-id',status:'in_progress'});
    return Response.json({id:'lake-id',status:'completed',steps:[{type:'model_output',content:[{type:'video',data:clip.toString('base64')}]}],
      usage:{total_input_tokens:100,total_output_tokens:20000,output_tokens_by_modality:[{modality:'video',tokens:20000}]}});
  });
  const result=await f.execute(plan,dispatchVideo);
  assert.ok(!result.isError,result.content[0]?.text);
  await f.execute(plan,dispatchVideo);
  assert.deepEqual(calls,['POST','GET']);
  const receipt=await videoStatus({episode:f.episode,requestId:'lake'});
  assert.equal(receipt.settledUsd,0.24015);
  const file=path.join(plan.args.outputPath,plan.args.filename);
  fs.writeFileSync(file,'corrupt');
  await assert.rejects(f.execute(plan,dispatchVideo),/video_output_unverified/);
  const recovered=await videoStatus({episode:f.episode,requestId:'lake',action:'refresh'});
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.settledUsd,receipt.settledUsd);
  assert.deepEqual(fs.readFileSync(file),clip);
  assert.deepEqual(calls,['POST','GET','GET']);
});

test('Gemini Omni records a channel asset interaction before the first status check',async t=>{
  const f=fixture(t,{engine:'gemini-omni',model:'gemini-omni-1.2-flash',resolution:'720p'}, {}, {engine:'none'});
  const outputPath=path.join(f.root,'data/c/assets'), old=config.geminiApiKey, timer=setTimeout;
  config.geminiApiKey='fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const calls=[], observed=[];
  const read=()=>fs.readFileSync(path.join(outputPath,'.work/video-requests.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>timer(fn,ms===10000?0:ms,...args));
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push(init.method);
    if(init.method==='POST')return Response.json({id:'asset-id',status:'in_progress'});
    observed.push(read()[0].providerId);
    throw new Error('timeout');
  });
  const result=await routeLegacyVideo('gemini_omni_text2video',{prompt:'Waves.',outputPath,filename:'wave.mp4'},dispatchVideo);
  assert.equal(result.isError,true);
  assert.match(result.content[0].text,/asset-id.*terminal=false/);
  assert.deepEqual(calls,['POST','GET','GET']);
  assert.deepEqual(observed,['asset-id','asset-id']);
  assert.deepEqual(read().map(r=>[r.kind,r.providerId]),[['channel_asset_submission','asset-id'],['channel_asset','asset-id']]);
});

test('a Blender pullback carries one, two, then three people into the marked pictures and the H3 request',
 {skip:!fs.existsSync(process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender'),timeout:120000},async t=>{
  const {manageLocation}=await import('../dist/location.js');
  const {shotImageRequest,recordShotImage}=await import('../dist/storyboard.js');
  const {shotComposition}=await import('../dist/shot-composition.js');
  const L=require('../../skills/storyboard/references/location-assets.js');
  const spec=structuredClone(require('../../skills/storyboard/references/location-example.js').spec);
  const f=fixture(t,{operation:'reference',engine:'astra-genai',model:'minimax-h3',resolution:'960x544'});
  const dir=path.join(f.episode,'storyboard'),board=path.join(dir,'scenes.js'),assetRoot=path.join(f.root,'assets');
  const cast=['maya','toni','leo'],colors=['#a33636','#346eaa','#cfa638'];
  const marks=[[0,1.8,0],[.9,0,0],[-1.6,-1,0]];
  const actors=cast.map((id,i)=>({id,height:1.7,color:colors[i],start:{position:marks[i],rotationZDeg:[0,-90,90][i]}}));
  for(const {id,color,height} of actors){
    await manageLocation({action:'sheet_asset',assetRoot,asset:{kind:'character',id,version:1,height,color}});
    const folder=path.join(assetRoot,'characters',id),panels={};
    fs.mkdirSync(folder,{recursive:true});
    for(const view of ['face','front','back']){
      fs.writeFileSync(path.join(folder,view+'.png'),png);
      panels[view]={file:view+'.png'};
    }
    fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
  }
  spec.objects=spec.objects.filter(o=>o.id==='floor');
  spec.objects.push({id:'shelf',label:'Low shelf',kind:'box',position:[2.2,1.6,.6],size:[.55,.4,1.2],color:'#856846'});
  spec.states={day:{label:'Day',light:1,objects:{}}};
  spec.cameras={wide:{position:[0,-5,1.5],target:[0,1,1.2],lensMm:32,width:640,height:360}};
  const {manifest}=L.build({spec,root:path.join(f.root,'locations')});
  const moments=['Maya waits.','Toni appears on the right.','Leo comes into view on the left.'].map((visible,i)=>({
    id:'m'+i,beatKey:'b'+i,visible,pictureNeed:i?'required':'opening'}));
  const scene={no:1,locationId:spec.id,place:'Workshop',time:'Day',event:'Three friends wait.',speakers:[],videoDirection:{fps:24,openingPositions:[],emotion:'Quiet anticipation.'},
    pictureBeats:moments.map(m=>({key:m.beatKey,summary:m.visible,opening:m.visible,setupId:'workshop'}))};
  const card={id:'s0001',scene:1,duration:6,narration:[],type:'points',boundaryBefore:{kind:'scene_start',reason:'Show who is already here.'},
    moments,referenceImage:'opening.png',visual:{character:cast,camera:{}},shot:{size:'ms',angle:'eye',depth:{mode:'deep',planes:['Maya','friends']},render:{mode:'generated_video'},
      cameraWork:{technique:'camera.dolly-out',cue:'Maya smiles.',target:'Maya',path:'Pull back past Toni.',end:'All three friends stand by the shelf.'},
      videoDesign:{action:'Three friends stay in place as the camera reveals them.'}}};
  card.visual.guideFrames=shotComposition().guides(card).map((g,i)=>({...g,cameraAnchor:['start','via','end'][i],
    visibleSubjects:[...cast.slice(0,i+1),...(i===2?['shelf']:[])]}));
  card.visual.guideFrames[0].imageDirection={evidence:'A crease above her brow.',focus:'her eyes',expression:{maya:'Lips pursed.'}};
  card.visual.guideFrames[1].imageDirection={expression:{maya:'Jaw slack.'}};
  Object.assign(f.board,{FORMAT:'youtube-long-16x9',STORY:{shotVideoVersion:2,shotBoundaryVersion:1,language:'en'},
    SB_DOC:{locations:[{id:spec.id,name:'Workshop',research:research(dir)}],characters:cast.map(id=>({id}))},SCENES:[card],
    STRUCTURE:{version:'structure-v1',sequences:[{id:'arrival',title:'Arrival',scenes:[1]}],scenes:[scene]}});
  f.save();
  const camera=[-.3,-2.6,-5].map((y,i)=>({at:i/2,position:[0,y,1.45],target:[0,1.8,1.35],lensMm:35,...(i===1?{guideFrame:2}:{})}));
  await manageLocation({action:'bind',board,shotId:card.id,manifest,stateId:'day',cameraId:'wide',assetRoot,blocking:{actors},
    staging:{camera,actors:cast.map(id=>({id,version:1})),props:[],cue:'Maya smiles.',landing:'All three friends stand by the shelf.'}});
  await manageLocation({action:'animatic',board,sceneNo:1});
  const staged=readBoard(dir).win;
  reviewedFixture(f.episode,staged);
  const measured=staged.SCENES[0];
  const preview=measured.visual.stagingPreview;
  const layouts=[];
  for(const [i,row] of measured.visual.guideFrames.entries()){
    const request=shotImageRequest({path:dir,id:card.id,frame:'start',guideFrame:i+1});
    const words=request.prompt.match(/Screen positions from left to right: [^.]+\./)?.[0];
    assert.ok(words,request.prompt);
    if(i===0){
      const direct=shotImageRequest({path:dir,id:card.id,frame:'start'});
      for(const shot of [request,direct]){
        assert.match(shot.prompt,/Lips pursed/);
        assert.match(shot.prompt,/35 mm lens/);
        assert.match(shot.prompt,/her eyes/);
        assert.match(shot.prompt,/crease above her brow/);
        assert.doesNotMatch(shot.prompt,/Jaw slack|Toni appears|Leo comes/);
        assert.equal(shot.refs.find(ref=>ref.role==='composition').path,preview.start.path);
      }
    } else if(i===1) {
      assert.match(request.prompt,/Jaw slack/);
      assert.doesNotMatch(request.prompt,/Lips pursed|crease above her brow/);
    }
    for(const [j,id] of cast.entries()){
      assert.equal(words.includes(id+' ('),j<=i,words);
      assert.equal(request.refs.some(r=>r.role==='character' && r.id.includes('-'+id+'-')),j<=i);
    }
    assert.ok(!request.warnings.some(w=>w.what.includes('guide_subject_mismatch')));
    if(i===2)assert.match(request.prompt,/Set landmarks: shelf/);
    layouts.push(words);
    const image=[preview.start,preview.waypoints[2],preview.end][i];
    assert.equal(request.inputs[0],path.resolve(dir,image.path));
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color='+colors[i]+':s=640x360','-frames:v','1',request.file]);
    const kept=recordShotImage({path:dir,id:card.id,frame:'start',guideFrame:i+1},request);
    assert.ok(kept.written,JSON.stringify(kept.findings.filter(f=>f.level==='bad')));
    reviewedFixture(f.episode,readBoard(dir).win);
  }
  const planPullback=()=>planVideo({episode:f.episode,sceneNo:1,part:card.id,requestId:'pullback',maxCostUsd:0},false);
  const plan=planPullback();
  for(const prompt of [plan.promptTemplate,plan.sceneRequest.prompt]){
    let at=-1;
    for(const text of layouts){
      const next=prompt.indexOf(text);
      assert.ok(next>at,text);
      at=next;
    }
    assert.match(prompt,/Set landmarks: shelf/);
  }
  Object.assign(f.board,readBoard(dir).win);
  const saved=f.board.SCENES[0];
  const evidence=path.join(dir,path.dirname(preview.start.path),'staging.json');
  const original=fs.readFileSync(evidence);
  fs.writeFileSync(evidence,'{}');
  assert.throws(planPullback,/blender_previz_required/);
  fs.writeFileSync(evidence,original);
  delete saved.visual.stagedPictures.end;
  f.save();
  assert.throws(planPullback,/staged_picture_required/);
  delete saved.visual.stagedPictures;
  delete saved.visual.stagingPreview;
  delete f.board.SB_DOC.stagingAnimatics;
  L.saveBoard(board,f.board);
  assert.throws(()=>L.requireStoryboardPreviz(readBoard(dir).win,dir,1),/blender_previz_required/);
});

test('Meta Muse channel assets enforce requestId, APFS case-alias target locks, and crash recovery without duplicate POST', async t => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-asset-'));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  setupProject(workspace, { video: { engine: 'muse', model: 'muse-video-2.0', resolution: '720p' } });
  const outputPath = path.join(workspace, 'data/c/assets');
  fs.mkdirSync(outputPath, { recursive: true });

  let calls = 0;
  const mockDispatch = async (_tool, args) => {
    calls++;
    const file = path.join(args.outputPath, args.filename);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=navy:s=1280x720:r=24:d=4',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', file]);
    const sha = digest(fs.readFileSync(file));
    recordVideoSubmission('vid_asset_1');
    return { content: [{ type: 'text', text: JSON.stringify({ success: true, providerId: 'vid_asset_1', videoPath: file, meta: { seconds: 4, outputSha256: sha, model: 'muse-video-2.0', size: '1280x720' } }) }] };
  };

  // Missing assetContext.requestId is refused before dispatch
  await assert.rejects(
    routeLegacyVideo('muse_text2video', { outputPath, filename: 'intro.mp4', prompt: 'Calm ocean.', durationSeconds: 4 }, mockDispatch),
    /asset_request_id_required/,
  );
  assert.equal(calls, 0);

  // First valid request succeeds and writes durable claim + target lock
  const res1 = await routeLegacyVideo('muse_text2video', {
    outputPath, filename: 'intro.mp4', prompt: 'Calm ocean.', durationSeconds: 4,
    assetContext: { requestId: 'asset-req-1' },
  }, mockDispatch);
  assert.equal(res1.isError, undefined);
  assert.equal(calls, 1);

  // Different requestId targeting case-alias Intro.mp4 is refused (APFS collision protection)
  await assert.rejects(
    routeLegacyVideo('muse_text2video', {
      outputPath, filename: 'Intro.mp4', prompt: 'Different scene.', durationSeconds: 4,
      assetContext: { requestId: 'asset-req-2' },
    }, mockDispatch),
    /asset_target_conflict/,
  );
  assert.equal(calls, 1);

  // Replaying same requestId with identical args reuses verified output without a 2nd POST
  const res2 = await routeLegacyVideo('muse_text2video', {
    outputPath, filename: 'intro.mp4', prompt: 'Calm ocean.', durationSeconds: 4,
    assetContext: { requestId: 'asset-req-1' },
  }, mockDispatch);
  assert.equal(res2.isError, undefined);
  assert.equal(calls, 1);

  // Same requestId with different args is refused
  await assert.rejects(
    routeLegacyVideo('muse_text2video', {
      outputPath, filename: 'intro.mp4', prompt: 'Changed prompt.', durationSeconds: 4,
      assetContext: { requestId: 'asset-req-1' },
    }, mockDispatch),
    /asset_request_conflict/,
  );

  // video_status read works on channel-asset requestId
  const status = await videoStatus({ episode: outputPath, requestId: 'asset-req-1' });
  assert.equal(status.status, 'completed');
  assert.equal(status.providerId, 'vid_asset_1');
  assert.equal(status.settledUsd, 0.32);
});

test('Meta Muse sceneSpeechRoute enforces continuation > motionReferencePaths precedence and blocks audio2video', () => {
  const { sceneSpeechRoute } = createRequire(import.meta.url)('../../skills/_shared/scene-cast.js');
  const sel = { engine: 'muse', model: 'muse-video-2.0', resolution: '720p' };

  // Continuation + silent motionReferencePaths -> extend wins over reference
  const rExt = sceneSpeechRoute(
    { no: 1, videoDirection: { continuation: { previousVideoId: 'vid_1' }, motionReferencePaths: ['ref.mp4'] } },
    [{ id: 's0001', visual: { frames: { start: 'open.png' } } }],
    sel,
  );
  assert.equal(rExt.operation, 'extend');

  // Silent motionReferencePaths without continuation -> reference (never image)
  const rMotion = sceneSpeechRoute(
    { no: 1, videoDirection: { motionReferencePaths: ['ref.mp4'] } },
    [{ id: 's0001', visual: { frames: { start: 'open.png' } } }],
    sel,
  );
  assert.equal(rMotion.operation, 'reference');

  // Voiceover / inner thought / narration all route natively on muse_reference
  const rNative = sceneSpeechRoute(
    { no: 1, videoDirection: {} },
    [{ id: 's0001', narration: [{ id: 'l1', speaker: 'mina', delivery: 'voiceover', voiceoverKind: 'inner_thought', tts: 'Stay calm.' }] }],
    sel,
  );
  assert.equal(rNative.operation, 'reference');
  assert.equal(rNative.mode, 'reference');
  assert.deepEqual(rNative.speakers, ['mina']);

  // audio operation forbidden on episode boards
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: {} }, [{ id: 's0001' }], { ...sel, operation: 'audio' }),
    /muse_audio2video_episode_forbidden/,
  );
});

test('Muse recovers the approved prompt with an interrupted native take', async t => {
  const f = await pinnedSpeakerScene(t, 'reference', ['hero'],
    {engine:'muse',model:'muse-video-2.0',resolution:'720p'}, [96], 4, {engine:'none'});
  const dir = path.join(f.episode,'storyboard');
  const picture = fs.readFileSync(path.join(dir,'hero.png'));
  const sheet = 'sheet-'+digest(picture)+'.png';
  fs.writeFileSync(path.join(dir,sheet),picture);
  f.board.STRUCTURE.scenes[0].frames.start = sheet;
  f.board.FORMAT = 'shorts-9x16';
  const card = f.board.SCENES[0];
  Object.assign(card.narration[0], {delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Stay calm.'});
  f.save();
  const original = config.metaModelApiKey;
  config.metaModelApiKey = 'fixture';
  t.after(() => { config.metaModelApiKey = original; });
  const request = {episode:f.episode, requestId:'muse-recovery'};
  const plan = planVideo({...request, sceneNo:1});
  assert.equal(plan.tool, 'muse_reference');
  assert.match(plan.args.prompt,/Never draw the panel layout/);
  assert.equal(plan.musePrepared.finalPrompt,plan.args.prompt);
  assert.equal(plan.musePrepared.promptSha256,digest(plan.args.prompt));
  const preview = prompt => planVideo({...request,sceneNo:1,prompt},false);
  assert.match(preview(plan.promptTemplate).args.prompt,/Stay calm/);
  assert.throws(() => preview(plan.promptTemplate.replace(/“Stay calm\.”|"Stay calm\."/,'')),/scene_dialogue_mismatch/);
  await f.execute(plan, async () => {
    recordVideoSubmission('vid_thought');
    return {isError:true,content:[{type:'text',text:'network lost'}]};
  });
  const sample = path.join(dir,'take.mp4');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=720x1280:r=24:d=4',
    '-f','lavfi','-i','sine=d=4','-c:v','libx264','-preset','ultrafast','-threads','1',sample]);
  const bytes = fs.readFileSync(sample);
  fs.unlinkSync(sample);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.method ?? 'GET', 'GET');
    if (url.endsWith('/videos/vid_thought/content')) return new Response(bytes);
    assert.ok(url.endsWith('/videos/vid_thought'));
    return Response.json({id:'vid_thought',status:'completed',model:'muse-video-2.0',seconds:'4',size:'720x1280'});
  });
  const receipt = await videoStatus({...request, action:'refresh'});
  assert.equal(receipt.status, 'completed',receipt.recovery || receipt.evidence);
  const {selected} = await videoStatus({...request, action:'select_take', planId:plan.id, mediaSha256:digest(bytes)});
  assert.deepEqual(selected.nativeSpeechShotIds, ['s1']);
  card.visual.video = {clip:path.relative(dir,path.join(plan.args.outputPath,plan.args.filename))};
  card.sound = {audioSource:'video'};
  const routes = require('../../skills/produce/references/prepare-source-audio.js').checkAssemblyRoutes(f.board,dir);
  assert.equal(routes.nativeSceneSpeech.get('s1').sha256, digest(bytes));
});

test('Wan & Kling transactional channel-asset store stages via hard-link, releases target lock on failure/reconcile, and blocks case aliases', async t => {
  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-wan-kling-asset-')));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  setupProject(workspace, { video: { engine: 'wan', model: 'happywan', resolution: '720p' } });
  const outputPath = path.join(workspace, 'data/c/assets');
  fs.mkdirSync(outputPath, { recursive: true });

  // Terminal failure releases target lock so a new requestId can reuse the filename cleanly
  const failDispatch = async () => ({ isError: true, terminal: true, content: [{ type: 'text', text: 'Pre-POST validation failed' }] });
  const failed = await routeLegacyVideo('wan_text2video', {
    outputPath, filename: 'bumper.mp4', prompt: 'Ocean spray.', durationSeconds: 5,
    assetContext: { requestId: 'wan-fail-1' },
  }, failDispatch);
  assert.equal(failed.isError, true);
  const stateAfterFail = JSON.parse(fs.readFileSync(path.join(outputPath, '.work/asset-state.json'), 'utf8'));
  assert.equal(stateAfterFail.requests['wan-fail-1'].phase, 'failed');
  assert.equal(Object.keys(stateAfterFail.targets).length, 0);

  // Subsequent requestId claims bumper.mp4, renders to staging, and publishes atomically
  let calls = 0;
  const okDispatch = async (_tool, args) => {
    calls += 1;
    assert.match(args.filename, /\.staging\.mp4$/);
    const staging = path.join(args.outputPath, args.filename);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=navy:s=1280x720:r=24:d=5',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', staging]);
    const sha = digest(fs.readFileSync(staging));
    recordVideoSubmission('fal_wan_1', { appId: 'alibaba/happy-wan' });
    return { content: [{ type: 'text', text: JSON.stringify({ success: true, providerId: 'fal_wan_1', videoPath: staging, meta: { duration: 5, outputSha256: sha, model: 'happywan' } }) }] };
  };
  const ok = await routeLegacyVideo('wan_text2video', {
    outputPath, filename: 'bumper.mp4', prompt: 'Ocean spray.', durationSeconds: 5,
    assetContext: { requestId: 'wan-ok-1' },
  }, okDispatch);
  assert.equal(ok.isError, undefined);
  assert.equal(calls, 1);
  assert.equal(fs.existsSync(path.join(outputPath, 'bumper.mp4')), true);

  // APFS case-alias conflict blocked
  await assert.rejects(
    routeLegacyVideo('wan_text2video', {
      outputPath, filename: 'Bumper.mp4', prompt: 'Other.', durationSeconds: 5,
      assetContext: { requestId: 'wan-alias-2' },
    }, okDispatch),
    /asset_target_conflict/,
  );

  // Idempotent replay reuses verified bumper.mp4 without calling dispatch again
  const replay = await routeLegacyVideo('wan_text2video', {
    outputPath, filename: 'bumper.mp4', prompt: 'Ocean spray.', durationSeconds: 5,
    assetContext: { requestId: 'wan-ok-1' },
  }, okDispatch);
  assert.equal(replay.isError, undefined);
  assert.equal(calls, 1);

  // video_status read reports settled Wan cost ($0.50 = 5s * $0.10/s) and appId
  const status = await videoStatus({ episode: outputPath, requestId: 'wan-ok-1' });
  assert.equal(status.status, 'completed');
  assert.equal(status.appId, 'alibaba/happy-wan');
  assert.equal(status.settledUsd, 0.5);
});

test('Wan & Kling sceneSpeechRoute enforces native voice routing and refuses unsupported spoken operations', () => {
  const { sceneSpeechRoute } = createRequire(import.meta.url)('../../skills/_shared/scene-cast.js');
  const wanSel = { engine: 'wan', model: 'happywan', resolution: '720p' };
  const kling40 = { engine: 'kling', model: 'kling-4.0', resolution: '720p' };
  const kling45 = { engine: 'kling', model: 'kling-4.5-preview', resolution: '1080p' };
  const spokenCard = [{ id: 's0001', narration: [{ id: 'l1', speaker: 'mina', delivery: 'voiceover', voiceoverKind: 'inner_thought', tts: 'Hold still.' }] }];

  // Wan spoken cut routes natively on wan_reference across all deliveries
  const wSpoken = sceneSpeechRoute({ no: 1, videoDirection: {} }, spokenCard, wanSel);
  assert.equal(wSpoken.operation, 'reference');
  assert.equal(wSpoken.mode, 'reference');
  assert.deepEqual(wSpoken.speakers, ['mina']);

  // Spoken wan_extend, wan_edit, wan_img2video & wan_text2video refused
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: { continuation: { sourceVideoPath: 'prev.mp4' } } }, spokenCard, wanSel),
    /wan_extend_speech_unsupported/,
  );
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: { sourceVideoPath: 'prev.mp4' } }, spokenCard, wanSel),
    /wan_edit_speech_unsupported/,
  );
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: {} }, spokenCard, { ...wanSel, operation: 'image' }),
    /voice_lane_required/,
  );
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: {} }, spokenCard, { ...wanSel, operation: 'text' }),
    /voice_lane_required/,
  );

  // Non-speaking Wan first/last frame vs reference routing
  const silentFight = [{
    id: 's0001',
    visual: { character: ['hero', 'attacker1'], frames: { mode: 'first_last', start: 'start.png', end: 'end.png' } },
  }];
  assert.equal(
    sceneSpeechRoute({ no: 1, shotUnit: true, videoDirection: { stagedAction: true } }, silentFight, wanSel).operation,
    'image',
  );
  assert.equal(
    sceneSpeechRoute(
      { no: 1, shotUnit: true, videoDirection: { stagedAction: true } },
      [{ id: 's0001', visual: { character: ['hero', 'attacker1'], frames: { mode: 'first', start: 'start.png' } } }],
      { ...wanSel, operation: 'image' },
    ).operation,
    'image',
  );

  // Kling 4.0 spoken cut routes natively on kling_reference; Kling 4.5 refuses spoken cuts
  const kSpoken = sceneSpeechRoute({ no: 1, videoDirection: {} }, spokenCard, kling40);
  assert.equal(kSpoken.operation, 'reference');
  assert.equal(kSpoken.mode, 'reference');
  assert.deepEqual(kSpoken.speakers, ['mina']);
  assert.throws(
    () => sceneSpeechRoute({ no: 1, videoDirection: {} }, spokenCard, kling45),
    /voice_lane_required/,
  );
});

test('Wan keeps wanPrepared promptSha256 synchronized after bindShotCharacters, binds 9:16, and advises multi-attacker splits', async t => {
  const f = await pinnedSpeakerScene(t, 'reference', ['hero'],
    { engine: 'wan', model: 'happywan', resolution: '720p' }, [96], 4, { engine: 'none' });
  const dir = path.join(f.episode, 'storyboard');
  const picture = fs.readFileSync(path.join(dir, 'hero.png'));
  const sheet = 'sheet-' + digest(picture) + '.png';
  const c1 = 'c1-' + digest(picture).slice(0, 12) + '.png';
  const c2 = 'c2-' + digest(picture).slice(0, 12) + '.png';
  fs.writeFileSync(path.join(dir, sheet), picture);
  // Distinct pixel payloads for action exchange phases
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=0.1', '-frames:v', '1', path.join(dir, c1)]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=0.1', '-frames:v', '1', path.join(dir, c2)]);
  f.board.FORMAT = 'shorts-9x16';
  f.board.STRUCTURE.scenes[0].frames.start = sheet;
  f.board.STRUCTURE.scenes[0].pictureBeats = [
    { key: 'b1', summary: '공격 시작', opening: 'Attacker lunges.', action: { exchange: 'throw-1', phase: 'start' } },
    { key: 'b2', summary: '회피와 업어치기 접촉', opening: 'Hero pivots into empty space and loads shoulder throw.', action: { exchange: 'throw-1', phase: 'change' } },
    { key: 'b3', summary: '착지', opening: 'Attacker lands on the mat.', action: { exchange: 'throw-1', phase: 'reaction' } },
  ];
  f.board.STRUCTURE.scenes[0].videoDirection.stagedAction = true;
  f.board.STRUCTURE.scenes[0].videoDirection.openingPositions.push(
    { character: 'a1', images: [], position: 'Off screen right, rushes in.' },
    { character: 'a2', images: [], position: 'Off screen left, circles.' },
  );
  const card = f.board.SCENES[0];
  card.pictureBeat = 'b1';
  card.referenceImage = sheet;
  card.visual.character = ['hero', 'a1', 'a2'];
  Object.assign(card.narration[0], { delivery: 'on_screen', tts: '비켜!' });
  f.board.SCENES.push(
    {
      id: 's2', scene: 1, duration: 2, pictureBeat: 'b2', referenceImage: c1,
      shot: { size: 'ms', angle: 'low', videoDesign: { before: 'Attacker reaches.', action: 'Hero dodges leaving empty space and grips sleeve.', after: 'Throw loaded.', sound: 'Sharp cloth snap on grip.' } },
      visual: { character: ['hero', 'a1', 'a2'], camera: { movement: 'static' } },
    },
    {
      id: 's3', scene: 1, duration: 2, pictureBeat: 'b3', referenceImage: c2,
      shot: { size: 'ws', angle: 'eye', videoDesign: { before: 'Airborne arc.', action: 'Hero completes shoulder throw onto mat.', after: 'Attacker grounded.', sound: 'Heavy mat thud at landing.' } },
      visual: { character: ['hero', 'a1', 'a2'], camera: { movement: 'static' } },
    },
  );
  const beats = f.board.STRUCTURE.scenes[0].pictureBeats;
  for (const c of f.board.SCENES) {
    c.pictureSources = {
      shot_reference: {
        image: c.referenceImage,
        opening: beats.find(beat => beat.key === c.pictureBeat).opening,
        basis: startImageBasis(c, f.board.FORMAT, sceneImageDirection(f.board, c)),
      },
    };
  }
  f.save();

  const origFal = config.falApiKey;
  config.falApiKey = 'fal-test-key';
  t.after(() => { config.falApiKey = origFal; });

  assert.throws(
    () => planVideo({ episode: f.episode, requestId: 'wan-bad-img-speech', sceneNo: 1, operation: 'image' }),
    /voice_lane_required/,
  );

  const request = { episode: f.episode, requestId: 'wan-action-native' };
  const plan = planVideo({ ...request, sceneNo: 1 });
  assert.equal(plan.tool, 'wan_reference');
  assert.equal(plan.args.aspectRatio, '9:16');
  assert.match(plan.args.prompt, /Never draw the panel layout/);
  // Critical: wanPrepared must match the post-bindShotCharacters prompt & SHA-256!
  assert.equal(plan.wanPrepared.finalPrompt, plan.args.prompt);
  assert.equal(plan.wanPrepared.wireSkeleton.prompt, plan.args.prompt);
  assert.equal(plan.wanPrepared.promptSha256, digest(plan.args.prompt));
  const adviceCodes = plan.promptGuidance.advice.map(a => a.code);
  assert.ok(adviceCodes.includes('wan_multi_attacker_split'));
  assert.ok(adviceCodes.includes('wan_reference_untimed_guides'));

  await f.execute(plan, async (_tool, args) => {
    const out = path.join(args.outputPath, args.filename);
    fs.mkdirSync(args.outputPath, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=s=720x1280:r=24:d=8',
      '-f', 'lavfi', '-i', 'sine=d=8', '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '1', '-c:a', 'aac', '-shortest', out]);
    const sha = digest(fs.readFileSync(out));
    recordVideoSubmission('fal_wan_act_1', { appId: 'alibaba/happy-wan' });
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          success: true,
          providerId: 'fal_wan_act_1',
          videoPath: out,
          meta: { durationSeconds: 8, outputSha256: sha, promptSha256: plan.wanPrepared.promptSha256, model: 'happywan' },
        }),
      }],
    };
  });
  const outFile = path.join(plan.args.outputPath, plan.args.filename);
  const outSha = digest(fs.readFileSync(outFile));
  const { selected } = await videoStatus({ ...request, action: 'select_take', planId: plan.id, mediaSha256: outSha });
  assert.deepEqual(selected.nativeSpeechShotIds, ['s1']);
  for (const c of f.board.SCENES) {
    c.visual.video = { clip: path.relative(dir, outFile) };
  }
  card.sound = { audioSource: 'video' };
  const routes = require('../../skills/produce/references/prepare-source-audio.js').checkAssemblyRoutes(f.board, dir);
  assert.equal(routes.nativeSceneSpeech.get('s1').sha256, outSha);

  // Non-speaking first_last cut routes to wan_img2video with pinned start+end frames and 9:16
  f.board.STRUCTURE.scenes.push({
    no: 2,
    speakers: [],
    frames: { start: sheet, end: c1 },
    videoDirection: { stagedAction: true, openingPositions: [], emotion: 'Decisive throw.', camera: 'Static low-angle frame.' },
  });
  f.board.SCENES.push({
    id: 's4',
    scene: 2,
    duration: 4,
    narration: [],
    shot: { size: 'ws', angle: 'low', videoDesign: { before: 'Hero holds sleeve.', action: 'Hero completes clean shoulder throw into mat.', after: 'Opponent flat on mat.', sound: 'Crisp gi snap and simultaneous mat impact.' } },
    visual: { character: ['hero', 'a1'], frames: { mode: 'first_last', start: sheet, end: c1 }, camera: { movement: 'static' } },
  });
  f.save();
  const i2vPlan = planVideo({ episode: f.episode, requestId: 'wan-first-last', sceneNo: 2 });
  assert.equal(i2vPlan.tool, 'wan_img2video');
  assert.equal(i2vPlan.args.aspectRatio, '9:16');
  assert.equal(path.basename(i2vPlan.args.sourceImagePath), sheet);
  assert.equal(path.basename(i2vPlan.args.lastImagePath), c1);
  assert.equal(i2vPlan.wanPrepared.finalPrompt, i2vPlan.args.prompt);
  assert.equal(i2vPlan.wanPrepared.promptSha256, digest(i2vPlan.args.prompt));
  assert.ok(i2vPlan.promptGuidance.advice.some(a => a.code === 'wan_first_last_constraints'));
});

test('a required H3 pose outside an exchange still requires explicit review',async t=>{
 const {f,scene,plan,moments,refresh}=await ballShot(t);
 f.board.STORY.actionPolicyVersion=1;
 scene.videoDirection={stagedAction:false,openingPositions:[],fps:24,actionKind:'solo'};
 for(const beat of scene.pictureBeats)delete beat.action;
 for(const m of moments.slice(1))m.referenceUse='pose';
 refresh();
 const p=plan(true);
 assert.deepEqual(p.actionReferenceCoverage.exchanges,[]);
 assert.deepEqual(p.actionReferenceCoverage.shots.map(row=>row.momentId),['m1','m2']);
 assert.throws(()=>approveVideo({episode:f.episode,planIds:[p.id],request:'Check quiet shot approval.'}),/local_pose_review/);
});

test('marked H3 keeps verified acting poses local, preserves cue order and exposes the effective operation',async t=>{
 const {f,scene,card,plan,moments,refresh,pics}=await ballShot(t);
 const {rehearse,rehearsalSchema}=await import('../dist/action-rehearsal.js');
 const {checkOrderedStates}=await import('../dist/shot-composition.js');
 scene.videoDirection.actionKind='solo';
 scene.videoDirection.actionPace='authored';
 const initial=pics.map(({path,sha256,basis})=>({path,sha256,basis}));
 const result=rehearse(rehearsalSchema.parse({tool:'astra_genai_scene',model:'minimax-h3',kind:'solo',
   shots:[{id:card.id,duration:3,beats:moments.map(({id,visible},i)=>({id,motion:visible,rhythm:'carry',
     ...(i===1 && {response:'The chalk scatters.'})}))}]}));
 for(const [i,m] of moments.entries()){
   Object.assign(m,result.proposals[0].moments[i]);
 }
 assert.deepEqual(pics.map(row=>({path:row.path,sha256:row.sha256,basis:guideImageBasis(card,row)})),initial);
 assert.ok(plan().actionReferenceCoverage.shots.every(row=>row.fileInRequest));
 // Changing a picture's role is a separate editorial change and requires a fresh inspection.
 for(const m of moments.slice(1))m.referenceUse='pose';
 refresh();
 assert.ok(plan().actionReferenceCoverage.shots.every(row=>row.fileInRequest));
 f.board.STORY.actionPolicyVersion=1;
 assert.deepEqual(plan().requiredPictures.map(row=>row.role),['opening','guide-2']);
 card.videoDirection={actionGuides:['opening']};
 const p=plan(true);
 assert.equal(p.promptGuidance.actionDirection.route.model,'minimax-h3');
 assert.match(p.promptGuidance.actionDirection.paceReview,/speed lead/);
 assert.equal(p.requiredPictures.length,1);
 const local=p.actionReferenceCoverage.shots.filter(row=>!row.fileInRequest);
 assert.deepEqual(local.map(row=>row.delivery),['local_pose_only','local_pose_only']);
 assert.equal(local[0].sha256,pics[1].sha256);
 const {localPosePolicy}=await import('../dist/video-routing.js');
 assert.equal(localPosePolicy({...p,tool:'minimax_reference'},f.board),false);
 assert.equal(localPosePolicy(p,{STORY:{shotVideoVersion:1,actionPolicyVersion:1}}),false);
 assert.ok(JSON.parse(fs.readFileSync(path.join(f.episode,'.work/video-routing/approvals.json'))).auto);
 const approval={episode:f.episode,planIds:[p.id],request:'Fixture: approve the exact disclosed plan.'};
 assert.throws(()=>approveVideo(approval),/local_pose_review/);
 assert.throws(()=>approveVideo({...approval,localPoseIds:['s0001/m1']}),/local_pose_review/);
 assert.throws(()=>approveVideo({...approval,localPoseIds:['s0001/m1','s0001/m2','s0001/m3']}),/local_pose_review/);
 await assert.rejects(executeVideo({episode:f.episode,planId:p.id},async()=>assert.fail('unexpected dispatch')),/video_approval_required/);
 assert.ok(approveVideo({...approval,localPoseIds:['s0001/m1','s0001/m2']}).plans[p.id]);
 for(const prompt of [p.promptTemplate,p.sceneRequest.prompt]){
   assert.equal(prompt.split('The chalk scatters.').length,2);
   assert.throws(()=>checkOrderedStates(card,prompt.replace('The chalk scatters.','')),/moment_order/);
 }
 moments[1].referenceUse='composition';
 refresh();assert.throws(plan,/moment_image_unbound/);
 moments[1].referenceUse='pose';refresh();
 const previous=structuredClone(moments[1]);
 moments[1].visible=pics[1].picture='He moves to the left.';
 refresh();assert.throws(plan,/moment_image_unbound/);
 moments[1].visible=pics[1].picture=previous.visible;
 refresh();
 pics[1].sha256='b'.repeat(64);
 assert.throws(plan,/moment_image_stale/);
});

test('structured H3 action survives planning and rejects a competing prefix even with the same prompt basis',async t=>{
 const {f,scene,card,plan,refresh}=await ballShot(t);
 const {resolveAction,actionResidual,actionReceipts}=await import('../dist/action-spec.js');
 const {shotAssignment}=await import('../dist/shot-composition.js');
 const {protectedCameraDraft}=await import('../dist/video-prompt.js');
 const draft={version:1,source:'The ball leaves',entities:{ball:'the ball',line:'the white line',post:'the post'},
   motions:[{id:'arc',actor:'ball',shot:card.id,moment:'m0',kind:'solo',profiles:[],verb:'leap',path:'upward',rhythm:'drive',
     effects:[{id:'drop',shot:card.id,moment:'m1',target:'line',outcome:'land',witness:'post'}]}]};
 const resolved=resolveAction(f.board,'a'.repeat(64),{draft,sceneNo:1,expectedSha256:'a'.repeat(64),path:''});
 scene.actionSpec=resolved.draft;
 f.board.STORY.actionReceipts=actionReceipts(f.board);
 card.moments=resolved.shots[0].moments;
 for(const [i,g] of card.visual.guideFrames.entries())g.picture=card.moments[i].visible;
 const body=actionResidual(scene,card.id);
 card.videoDirection={prompt:protectedCameraDraft(scene,card,body)};
 f.save();
 card.videoPromptBasis=shotAssignment(f.board,1,card.id);
 refresh();
 const planned=plan();
 for(const text of [planned.sceneRequest.prompt,planned.args.prompt]){
   assert.match(text,/ball lands on the white line/);
   assert.equal(text.split('The ball leaps upward rapidly.').length,2);
 }
 const spec=scene.actionSpec;
 delete scene.actionSpec;
 assert.throws(plan,/action adoption record|shot_prompt_stale/);
 scene.actionSpec=spec;
 card.videoDirection.prompt='The ball strikes the player. '+card.videoDirection.prompt;
 assert.throws(plan,/action_projection_drift|scene_camera_stale/);
});

test('structured H3 action refreshes unchanged residuals with native speech and dispatches the guide once',async t=>{
 const {f,card,make}=await departureStory(t);
 const {resolveAction,actionReceipts}=await import('../dist/action-spec.js');
 const scene=f.board.STRUCTURE.scenes[0];
 const draft={version:1,source:'A guest takes the key.',entities:{guest:'the guest'},
   motions:[{id:'walk',actor:'guest',shot:card.id,moment:'m1',kind:'solo',profiles:[],verb:'advance',path:'forward',rhythm:'carry',effects:[]}]};
 const r=resolveAction(f.board,'a'.repeat(64),{draft,sceneNo:1,expectedSha256:'a'.repeat(64),path:''});
 scene.actionSpec=r.draft;
 f.board.STORY.actionReceipts=actionReceipts(f.board);
 card.moments=r.shots[0].moments;
 card.visual.guideFrames[1].picture=card.moments[1].visible;
 for(const g of card.visual.guideFrames)g.basis=guideImageBasis(card,g);
 scene.pictureBeats[2].scenarioEvents=['door-response'];
 card.narration[1].scenarioLine='door-response';
 card.narration[2].acting={visual:'He nods sharply.',leadInSeconds:.25};
 f.save();
 const episode=f.episode;
 async function write(){
    const {sha256,boardRevision,videoPrompts}=JSON.parse((await ROUTES.prompt_read({episode})).content[0].text);
    const result=await ROUTES.prompt_write({episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,
      videoPrompts:[{sceneNo:1,part:card.id,prompt:videoPrompts[0].structuredPrompt}]});
    assert.ok(!result.isError,result.content[0].text);
 }
 await write();
 const first=await make('structured-native');
 const file=path.join(episode,'storyboard/scenes.js');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/("videoPromptBasis"\s*:\s*")[a-f0-9]{64}/,'$1'+'a'.repeat(64)));
 await write();
 const plan=await make('structured-refresh');
 for(const text of [first.sceneRequest.prompt,plan.args.prompt]){
   assert.equal(text.split('The guest advances forward smoothly.').length,2);
   assert.equal(text.split('"Yes."').length,3);
   assert.ok(text.indexOf('He nods sharply.')>text.indexOf('The guest advances'),text);
 }
 let calls=0;
 await f.execute(plan,async(_,args)=>{
   calls++;
   assert.equal(args.prompt.split('The guest advances forward smoothly.').length,2);
   return {isError:true,terminal:true,content:[]};
 });
 assert.equal(calls,1);
});
