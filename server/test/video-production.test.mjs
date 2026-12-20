import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const require=createRequire(import.meta.url);
const review=require('../../skills/storyboard/references/video-production.js');

test('generation icons follow the primary input of the saved request', () => {
 const adapters=require('../../skills/_shared/video-catalog.json').adapters;
 const mode=(tool,args)=>review.generationMode({engine:'astra-genai',operation:'text'},tool,args,adapters);
 const cast=[{id:'actor',images:[{imagePath:'face.png'}],voicePath:'sample.wav'}];
 for(const [tool,args,expected] of [
  ['astra_genai_scene',{model:'minimax-h3',cast},'I2V'],
  ['astra_genai_scene',{model:'minimax-h3',cast,sourceVideoPath:'original.mp4'},'V2V'],
  ['astra_genai_img2video',{imagePath:'start.png',references:[{imagePath:'face.png',audioPath:'voice.wav'}]},'I2V'],
  ['astra_genai_msr',{references:[{imagePath:'face.png'}]},'I2V'],
  ['astra_genai_audio2video',{audioPath:'performance.wav',imagePath:'start.png'},'A2V'],
  ['astra_genai_text2video',{generateAudio:true},'T2V'],
  ['seedance_reference',{omniReferenceTaskType:'edit',referenceVideoPaths:['clip.mp4'],referenceImagePaths:['face.png']},'V2V'],
  ['seedance_reference',{referenceAudioPaths:['performance.wav']},'A2V'],
  ['fasth3_omni_reference',{referenceVideoPaths:['motion.mp4'],referenceImagePaths:['face.png']},'I2V'],
  ['veo_extend',{sourceVideoPath:'source.mp4'},'V2V'],
  ['ltx_video_generate',{firstFrameImagePath:'start.png'},'I2V'],
  ['higgsfield_scene',{medias:[{role:'start_image',sourcePath:'start.png'},{role:'video_references',sourcePath:'motion.mp4'}]},'I2V'],
 ])assert.equal(mode(tool,args),expected,tool);
 assert.equal(review.generationMode(null,'seedance_reference',{referenceAudioPaths:['sample.wav']},adapters,
  [{audioIndex:1,reference:{path:'sample.wav'}}]),'T2V');
 assert.equal(review.generationMode(null,null),null);
});

test('settings include an optional MLX starting image, a Seedance video guide and a gateway H3 edit', t => {
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'offline-mode-settings-')),dir=path.join(episode,'storyboard');
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 fs.mkdirSync(dir);
 const shot={id:'s0001',duration:3,narration:[],shot:{render:{mode:'generated_video'}}};
 function modes(videoModel,visual,scene) {
  const card={...shot,visual,...(scene ? {scene:1} : {})};
  const board={PRODUCTION:{videoModel},SCENES:[card],...(scene ? {STRUCTURE:{scenes:[scene]}} : {})};
  fs.writeFileSync(path.join(dir,'scenes.js'),Object.entries(board).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  return review.read(dir,board);
 }
 const mlx={engine:'mlx',model:'ltx',operation:'text'};
 assert.deepEqual(modes(mlx,{frames:{mode:'first',start:'start.png'}}).shotModes,{s0001:'I2V'});
 assert.deepEqual(modes(mlx,{}).shotModes,{s0001:'T2V'});
 const seedance={engine:'seedance',model:'dreamina-seedance-2-5-flash-261115',operation:'reference'};
 assert.deepEqual(modes(seedance,{video:{referenceVideoPaths:['source.mp4']}}).shotModes,{s0001:'V2V'});
 const h3={engine:'astra-genai',model:'minimax-h3',operation:'reference'};
 const scene={no:1,speakers:[],frames:{start:'start.png'},videoDirection:{sourceVideoPath:'source.mp4'}};
 assert.deepEqual(modes(h3,{frames:scene.frames},scene).sceneModes,{'1':'V2V'});
});

test('an ungrouped silent shot displays the canonical image route even in a reference project', t => {
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'offline-shot-mode-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const dir=path.join(episode,'storyboard');
 fs.mkdirSync(dir);
 const board={PRODUCTION:{videoModel:{engine:'astra-genai',model:'ltx-2.5-22b-distilled',operation:'reference',resolution:'720x1280'}},
  SCENES:[{id:'silent',duration:2,narration:[],shot:{render:{mode:'generated_video'}},visual:{frames:{mode:'first',start:'start.png'}}},
   {id:'old-quote',type:'quote',duration:2,narration:[{delivery:'on_screen',speaker:'actor',tts:'Hi'}],visual:{clip:{prompt:'A greeting.'}}}]};
 fs.writeFileSync(path.join(dir,'scenes.js'),Object.entries(board).map(([key,value])=>'window.'+key+'='+JSON.stringify(value)+';').join('\n'));
 assert.deepEqual(review.read(dir,board).shotModes,{silent:'I2V','old-quote':'I2V'});
});

test('offline plans identify LTX conditioning independently of H3 edits and voice samples', t => {
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'offline-mode-plans-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const dir=path.join(episode,'storyboard'),store=path.join(episode,'.work/video-routing/plans');
 fs.mkdirSync(dir);fs.mkdirSync(store,{recursive:true});
 const model='ltx-2.5-22b-distilled', refs=[{imagePath:'face.png',audioPath:'voice.wav'}];
 const plans=[
  ['astra_genai_msr',{references:refs},'I2V',true],
  ['astra_genai_img2video',{model,references:refs},'I2V',true],
  ['astra_genai_img2video',{model},'I2V',false],
  ['astra_genai_scene',{model},'I2V',true],
  ['astra_genai_scene',{model:'minimax-h3',cast:[{id:'a',voicePath:'sample.wav'}]},'I2V',false],
  ['astra_genai_scene',{model:'minimax-h3',sourceVideoPath:'original.mp4'},'V2V',false],
 ];
 plans.forEach(([tool,args],i)=>{
  const id=i.toString().padStart(64,'0');
  fs.writeFileSync(path.join(store,id+'.json'),JSON.stringify({id,episode,tool,requestId:id,shotId:'s1',args:{...args,prompt:'Test.'}}));
 });
 const {candidates}=review.read(dir,{SCENES:[]});
 for(const c of candidates) {
  const [, , mode, msr]=plans[Number(c.planId)];
  assert.equal(c.generationMode,mode);
  assert.equal(Boolean(c.msrConditioning),msr);
 }
 assert.equal(candidates.length,plans.length);
});

test('local review preserves ambiguous jobs and strips provider secrets; export and rendering escape authored text',t=>{
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'sf-production-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const board=path.join(episode,'storyboard'),store=path.join(episode,'.work/video-routing');
 fs.mkdirSync(board,{recursive:true});fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 fs.writeFileSync(path.join(board,'scenes.js'),'window.SCENES=[{id:"s0001"}];');
 const id='a'.repeat(64),output=path.join(episode,'take.mp4');
 const plan={id,episode,tool:'astra_genai_img2video',shotId:'s0001',requestId:'a',args:{prompt:'</script><img src=x onerror=alert(1)>',apiKey:'never-export-this',outputPath:episode,filename:'take.mp4'},selection:{engine:'astra-genai'},inputs:{},quote:{reserveUsd:0,basis:'local'}};
 fs.writeFileSync(path.join(store,'plans',id+'.json'),JSON.stringify(plan));
 fs.writeFileSync(output+'.astra-genai.json',JSON.stringify({baseUrl:'http://user:secret@localhost:18081/?apiKey=hidden',status:'submitted',jobId:'provider-job'}));
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({jobs:{a:{planId:id,requestId:'a',shotId:'s0001',status:'submission_unknown',tool:'astra_genai_img2video',reserveUsd:0}}}));
 const report=review.read(board);
 assert.equal(report.summary.completedShots,0);assert.equal(report.summary.unknownRequests,1);
 const c=report.candidates[0];assert.equal(c.endpoint,'http://localhost:18081');assert.equal(c.clip,null);
 assert.equal(c.recovery.action,'refresh');assert.equal(c.recovery.requestId,'a');
 assert.doesNotMatch(JSON.stringify(report),/never-export-this|apiKey=hidden|user:secret/);
 review.write(episode);
 const script=fs.readFileSync(path.join(board,'video-production-data.js'),'utf8');
 assert.doesNotMatch(script,/<\/script>/);assert.match(script,/\\u003c/);
 const html=review.render(report,'s0001','en');
 assert.doesNotMatch(html,/img src=x/);
 const prompts=review.renderPrompts(report,'en',{shotId:'s0001'});
 assert.doesNotMatch(prompts,/<img src=x/);assert.match(prompts,/&lt;img/);
 c.sceneNo=2; c.shotIds=['s0001','s0002']; c.clip='take.mp4';
 assert.match(review.render(report,null,'en',2),/<video/);
 assert.doesNotMatch(review.render(report,null,'en',2),/attach_video/);
 assert.equal(review.render(report,'s0001','en'),'');
 delete c.sceneNo;
 c.clip='javascript:alert(1)';assert.doesNotMatch(review.render(report,'s0001','en'),/<video/);
 fs.writeFileSync(path.join(store,'plans','b'.repeat(64)+'.json'),'broken');
 const warned=review.read(board);
 assert.equal(warned.warnings.length,1);
 assert.doesNotMatch(review.renderSummary(warned,'en'),/<details>/);
 warned.warnings.push('<unsafe>');
 assert.match(review.renderSummary(warned,'en'),/<details><summary>Production warnings \(2\)<\/summary>.*&lt;unsafe&gt;/);
 assert.match(review.renderSummary(warned,'ko'),/제작 기록 경고 2건/);
 const stateFile=path.join(store,'state.json'),state=JSON.parse(fs.readFileSync(stateFile));
 Object.assign(state.jobs.a,{providerId:'provider-job',observedAt:'2026-01-02T03:04:05Z'});
 for (const [remote,label] of [['pending','Queued by provider'],['processing','Generating on provider']]) {
  state.jobs.a.providerStatus=remote;
  fs.writeFileSync(stateFile,JSON.stringify(state));
  const observed=review.read(board);
  assert.equal(observed.candidates[0].status,'submission_unknown');
  assert.deepEqual([observed.summary.pendingRequests,observed.summary.unknownRequests],[1,0]);
  assert.ok(review.render(observed,'s0001','en').includes(label));
 }
 state.jobs.a.status='failed';
 fs.writeFileSync(stateFile,JSON.stringify(state));
 assert.match(review.render(review.read(board),'s0001','en'),/ · Failed<\/h4>/);
 const requestPath=output+'.one.generation.json';
 fs.writeFileSync(output,'rendered media');
 fs.writeFileSync(requestPath,JSON.stringify({input:{prompt:'Exact submitted text.'}}));
 const receipt={jobId:'provider-job',requestPath,sha256:createHash('sha256').update('rendered media').digest('hex')};
 fs.writeFileSync(output+'.astra-genai.json',JSON.stringify(receipt));
 state.jobs.a.status='completed';
 fs.writeFileSync(stateFile,JSON.stringify(state));
 assert.equal(review.read(board).candidates[0].submittedPrompt,'Exact submitted text.');
 fs.writeFileSync(output+'.astra-genai.json',JSON.stringify({...receipt,jobId:'another-take'}));
 assert.equal(review.read(board).candidates[0].submittedPrompt,undefined);
});

test('the board shows shot direction and compares a revision against its exact saved plan',t=>{
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'sf-revision-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const board=path.join(episode,'storyboard'),plans=path.join(episode,'.work/video-routing/plans');
 fs.mkdirSync(board);
 fs.mkdirSync(plans,{recursive:true});
 const windowShot={id:'window',scene:1};
 const data={SCENES:[windowShot],STRUCTURE:{scenes:[{no:1}]}};
 const save=plan=>fs.writeFileSync(path.join(plans,plan.id+'.json'),JSON.stringify(plan));
 const first={id:'1'.repeat(64),requestId:'source',episode,shotId:'window',shotIds:['window'],sceneNo:1,
   args:{prompt:'[Shot 1]\nThe window is visible.',imagePath:'opening.png'},inputs:{}};
 save(first);
 save({...first,id:'2'.repeat(64),args:{prompt:'Unrelated version.'}});
 const corrected={...first,id:'3'.repeat(64),requestId:'retake',basedOnRequestId:'source',basedOnPlanId:first.id,
   args:{prompt:'[Shot 1]\nReveal Earth at the end.',imagePath:'bar.png'},
   viewingIntent:{opening:'A wooden bar.',closing:'Earth in the window.',closingGuide:'text_only',
     payoff:{shotId:'window',quote:'Earth appears.',reveal:'held'},shots:[{shotId:'window',
       sourceAction:'전등을 하나씩 끈다.',modelAction:'',groupAction:'Close the <bar>.',usesGroupAction:true}]}};
 save(corrected);
 const html=review.render(review.read(board,data),null,'en',1);
 for(const evidence of ['전등을 하나씩 끈다.','Close the &lt;bar&gt;.','closing state in text','first moment the viewer can tell'])
   assert.ok(html.includes(evidence),evidence);
 assert.doesNotMatch(html,/The window is visible|Reveal Earth at the end|Unrelated version/);
 const view=()=>review.renderPrompts(review.read(board,data),'en',{sceneNo:1});
 const prompts=view();
 for(const evidence of ['− The window is visible.','+ Reveal Earth at the end.','opening.png','bar.png'])assert.ok(prompts.includes(evidence),evidence);
 assert.doesNotMatch(prompts,/− Unrelated version/);
 delete corrected.basedOnPlanId;
 save(corrected);
 assert.match(view(),/Could not identify the exact source plan/);
});

test('canonical reviews keep completed remote history and recognise a separately edited shot',t=>{
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'sf-edit-history-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const board=path.join(episode,'storyboard'),store=path.join(episode,'.work/video-routing');
 const relative='.work/render',root=path.join(episode,relative),archive=path.join(root,'.work/video-routing');
 fs.mkdirSync(board);fs.mkdirSync(store,{recursive:true});fs.mkdirSync(path.join(archive,'plans'),{recursive:true});
 fs.writeFileSync(path.join(store,'archives.json'),JSON.stringify([relative,relative,'../another-episode']));
 const id='e'.repeat(64);
 fs.writeFileSync(path.join(archive,'plans',id+'.json'),JSON.stringify({id,episode:root,shotId:'s1',requestId:'render',args:{outputPath:root,filename:'take.mp4'},inputs:{}}));
 fs.writeFileSync(path.join(archive,'state.json'),JSON.stringify({jobs:{render:{planId:id,status:'completed',settledUsd:1}}}));
 fs.writeFileSync(path.join(root,'take.mp4'),'provider source');
 fs.writeFileSync(path.join(episode,'edit.mp4'),'trimmed picture');
 const win={SCENES:[{id:'s1',visual:{video:{clip:'../edit.mp4'}},productionPlan:{cuts:[null,{kind:'generated_video',path:'../edit.mp4'}]}}]};
 const result=review.read(board,win);
 assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].selected,false);
 assert.equal(result.candidates[0].clip,'../.work/render/take.mp4');
 assert.equal(result.summary.attachedShots,1);assert.equal(result.summary.reservedOrSpentUsd,1);
 assert.equal(result.summary.completedShots,1);assert.equal(result.summary.reviewedShots,0);
 const liveId='1'.repeat(64),revisionId='2'.repeat(64);
 fs.mkdirSync(path.join(store,'plans'));
 const live={id:liveId,episode,shotId:'s1',requestId:'render',args:{prompt:'live take'},inputs:{}};
 fs.writeFileSync(path.join(store,'plans',liveId+'.json'),JSON.stringify(live));
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({jobs:{render:{planId:liveId,status:'completed',settledUsd:2}}}));
 fs.writeFileSync(path.join(archive,'plans',revisionId+'.json'),JSON.stringify({id:revisionId,episode:root,shotId:'s1',requestId:'revision',basedOnRequestId:'render',args:{},inputs:{}}));
 fs.writeFileSync(path.join(archive,'state.json'),JSON.stringify({jobs:{render:{planId:id,status:'completed',settledUsd:1},revision:{planId:revisionId,status:'completed',settledUsd:3}}}));
 const combined=review.read(board,win);
 assert.equal(combined.candidates.length,3);assert.equal(combined.summary.reservedOrSpentUsd,6);
 assert.deepEqual(combined.candidates.find(c=>c.planId===revisionId).changes,[]);
 fs.writeFileSync(path.join(archive,'state.json'),JSON.stringify({jobs:{render:{planId:id,status:'submission_unknown'}}}));
 assert.deepEqual(review.read(board,win).candidates.map(c=>c.planId),[liveId]);
 const scenePlan={id,episode:root,sceneNo:1,shotId:'s1',shotIds:['s1'],requestId:'render',args:{},inputs:{}};
 fs.writeFileSync(path.join(archive,'plans',id+'.json'),JSON.stringify(scenePlan));
 const observed=review.read(board,{SCENES:win.SCENES.map(card=>({...card,scene:1}))});
 assert.equal(observed.candidates.find(c=>c.planId===id).recovery.episode,root);
 assert.equal(observed.summary.pendingRequests,1);
});

test('a scene moved by a split keeps its take and receipt; the old combined scene stays in history',t=>{
 const ep=fs.mkdtempSync(path.join(os.tmpdir(),'sf-scene-numbers-'));t.after(()=>fs.rmSync(ep,{recursive:true,force:true}));
 const board=path.join(ep,'storyboard'),store=path.join(ep,'.work/video-routing');
 fs.mkdirSync(board);fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 const original='a'.repeat(64),moved='b'.repeat(64);
 const plan=(id,sceneNo,shotIds)=>({id,episode:ep,requestId:id,sceneNo,shotId:shotIds[0],shotIds,args:{prompt:'A full take.',outputPath:ep,filename:id+'.mp4'},inputs:{}});
 for(const p of [plan(original,1,['s1','s2']),plan(moved,2,['s3','s4'])]){
  fs.writeFileSync(path.join(store,'plans',p.id+'.json'),JSON.stringify(p));
  fs.writeFileSync(path.join(ep,p.id+'.mp4'),'fixture');
 }
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({jobs:Object.fromEntries([original,moved].map(id=>[id,{planId:id,status:'completed'}]))}));
 fs.writeFileSync(path.join(store,'approvals.json'),JSON.stringify({plans:{[moved]:{at:'2026-01-02'}}}));
 const shots=[{id:'s1',scene:1},{id:'s2',scene:2},{id:'s3',scene:3},{id:'s4',scene:3}];
 const r=review.read(board,{SCENES:shots});
 assert.equal(r.candidates.find(c=>c.planId===original).historicalScene,true);
 const take=r.candidates.find(c=>c.planId===moved);
 assert.deepEqual([take.sceneNo,take.submittedSceneNo,take.requestId],[3,2,moved]);
 assert.equal(r.sceneApprovals[3].planId,moved);
 assert.doesNotMatch(review.render(r,null,'en',1),/<video/);
 assert.doesNotMatch(review.render(r,null,'en',2),/<video/);
 assert.match(review.render(r,null,'en',3),/<video/);
 assert.equal(JSON.parse(fs.readFileSync(path.join(store,'plans',moved+'.json'))).sceneNo,2);
});

test('part galleries keep playable history in order, including a previous shot list and one full-scene edit',t=>{
 const ep=fs.mkdtempSync(path.join(os.tmpdir(),'sf-scene-takes-'));t.after(()=>fs.rmSync(ep,{recursive:true,force:true}));
 const dir=path.join(ep,'storyboard'),store=path.join(ep,'.work/video-routing');
 fs.mkdirSync(dir);fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 for(const clip of ['a.mp4','b.mp4','whole.mp4','old-b.mp4','former-c.mp4','old-a.mp4','old-a-edit.mp4'])fs.writeFileSync(path.join(dir,clip),'media');
 const id='d'.repeat(64);
 fs.writeFileSync(path.join(store,'plans',id+'.json'),JSON.stringify({id,episode:ep,requestId:'older',sceneNo:1,part:'B',
  shotId:'b',shotIds:['b','departed'],args:{outputPath:dir,filename:'old-b.mp4'},inputs:{}}));
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({jobs:{older:{planId:id,status:'completed',finishedAt:'2026-10-05'}}}));
 const board={SCENES:[{id:'a',scene:1},{id:'b',scene:1},{id:'c',scene:1}],STRUCTURE:{scenes:[{no:1,parts:[{from:'b'},{from:'c'}]}]},
  SB_DOC:{sceneTakeHistory:{1:['whole.mp4'],'1-B':['missing.mp4','old-b.mp4'],
   '1-A':[{clip:'old-a.mp4',shots:['b','c']}],
   '1-C':[{clip:'former-c.mp4',shots:['b'],createdAt:'2026-10-01'}]},partReviewTakes:{
   '1A':[{clip:'a.mp4',shots:['a']},{clip:'old-a-edit.mp4',shots:['b','c']}],'1B':[{clip:'b.mp4',shots:['b'],createdAt:'2026-11-01'}]}}};
 const galleries=review.read(dir,board).sceneTakes;
 const clips=key=>galleries[key].takes.map(take=>take.clip);
 assert.deepEqual(new Set(clips('1-A')),new Set(['a.mp4','whole.mp4']));
 assert.deepEqual(new Set(clips('1-B')),new Set(['b.mp4','old-b.mp4','former-c.mp4','old-a.mp4','old-a-edit.mp4']));
 assert.deepEqual(clips('1-C'),[]);
 assert.equal(galleries['1-A'].takes.find(t=>t.clip==='whole.mp4').scope,'scene');
 for(const clip of ['old-b.mp4','old-a.mp4','old-a-edit.mp4'])assert.equal(galleries['1-B'].takes.find(t=>t.clip===clip).scope,'previous');
});

test('a completed final becomes the default, an explicit draft pin wins until cleared, and its verified upscale follows it',async t=>{
 const {videoStatus}=await import('../dist/video-routing.js');
 const ep=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-final-selection-')));
 t.after(()=>fs.rmSync(ep,{recursive:true,force:true}));
 const dir=path.join(ep,'storyboard'),store=path.join(ep,'.work/video-routing');
 fs.mkdirSync(dir);fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 const boardFile=path.join(dir,'scenes.js');
 const card={id:'s1',scene:1,duration:2,visual:{frames:{mode:'first',start:'start.png'},video:{engine:'veo',model:'veo-3.1-fast-generate-001'}}};
 const writeBoard=scene=>fs.writeFileSync(boardFile,'window.SCENES='+JSON.stringify([card])+';window.STRUCTURE='+JSON.stringify({scenes:[scene]})+';');
 const scene={no:1,videoDirection:{openingPositions:[],camera:'Hold wide.'}};
 writeBoard(scene);
 const revision=require('../../skills/_shared/video-selection.js').readVideoContext(ep,card.id,1).revision;
 const digest=x=>createHash('sha256').update(x).digest('hex'),jobs={};
 function completed(name,purpose,day) {
  const id=digest(name),clip=name+'.mp4',target=path.join(dir,clip);
  fs.writeFileSync(target,name);
  fs.writeFileSync(path.join(store,'plans',id+'.json'),JSON.stringify({id,episode:ep,sceneNo:1,shotId:'s1',shotIds:['s1'],
   requestId:name,purpose,contextRevision:revision,inputs:{},args:{outputPath:dir,filename:clip}}));
  jobs[name]={planId:id,status:'completed',reserveUsd:0,settledUsd:0,finishedAt:'2026-12-'+day+'T10:00:00Z',providerId:name};
  fs.writeFileSync(target+'.astra-genai.json',JSON.stringify({model:'minimax-h3',operation:'scene',h3Stage:0,
   jobId:name,baseUrl:'https://genai.astravision.co.kr',status:'completed',sha256:id,expected:{width:960,height:544},native:{},videoPath:target}));
  return {episode:ep,requestId:name,mediaSha256:id,planId:id};
 }
 completed('first','final','01');const draft=completed('sample','draft','03');completed('new','final','02');
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({version:1,jobs}));
 const final=()=>review.read(dir).selectedPartVideos['1'];
 assert.equal(final().clip,'new.mp4');
 writeBoard({no:1});
 assert.equal(review.read(dir).candidates.find(t=>t.requestId==='new').boardMatches,false);
 assert.equal(final().status,'unselected');
 assert.equal(review.read(dir).sceneTakes['1'].takes.find(t=>t.clip==='new.mp4').scope,'previous');
 writeBoard({...scene,videoOpeningSha256:digest('missing opening')});
 assert.equal(review.read(dir).candidates.find(t=>t.requestId==='new').boardMatches,null);
 assert.equal(final().status,'unselected');
 await videoStatus({...draft,action:'select_take'});
 assert.equal(final().clip,'sample.mp4');assert.equal(final().selection,'user');
 const target=path.join(dir,'sample.level1.mp4');
 fs.writeFileSync(target,'larger');
 fs.writeFileSync(target+'.astra-genai.json',JSON.stringify({model:'minimax-h3',operation:'h3-upscale',sourceJobId:'sample',
  h3Stage:1,baseUrl:'https://genai.astravision.co.kr',status:'completed',jobId:'larger',sha256:digest('larger'),
  expected:{width:1920,height:1088},videoPath:target}));
 require('../../skills/storyboard/references/scene-delivery.js').refresh(path.join(dir,'sample.mp4'));
 assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'selected-part-videos.json'))).parts['1'].delivery.clip,'sample.level1.mp4');
 assert.equal(review.scenePlayback(review.read(dir),null,1,['s1']),'sample.level1.mp4');
 await videoStatus({...draft,action:'clear_take'});assert.equal(final().status,'unselected');
 writeBoard({no:1});
 const oldUpscale=review.read(dir).sceneTakes['1'].takes.find(t=>t.clip==='sample.level1.mp4');
 assert.equal(oldUpscale.scope,'upscale');
 assert.equal(oldUpscale.previous,true);
 writeBoard(scene);assert.equal(final().clip,'new.mp4');
 assert.ok(!review.read(dir).sceneTakes['1'].takes.find(t=>t.clip==='sample.level1.mp4').previous);
});

test('background snapshots distinguish unchecked review evidence from zero passed reviews',t=>{
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'sf-reviewed-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const board=path.join(episode,'storyboard'),store=path.join(episode,'.work/video-routing');
 fs.mkdirSync(board,{recursive:true});fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 const bytes=Buffer.from('reviewed fixture'),id='b'.repeat(64);
 fs.writeFileSync(path.join(episode,'take.mp4'),bytes);
 fs.writeFileSync(path.join(board,'scenes.js'),'window.SCENES='+JSON.stringify([{id:'s1',visual:{video:{clip:'../take.mp4',speechBinding:{videoSha256:createHash('sha256').update(bytes).digest('hex'),quality:{review:'pass'}}}}}])+';');
 fs.writeFileSync(path.join(store,'plans',id+'.json'),JSON.stringify({id,episode,shotId:'s1',requestId:'r1',args:{outputPath:episode,filename:'take.mp4'},inputs:{}}));
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({jobs:{r1:{planId:id,status:'completed'}}}));
 assert.equal(review.read(board).summary.reviewedShots,1);
 review.write(episode);
 const snapshot=JSON.parse(fs.readFileSync(path.join(board,'video-production-data.js'),'utf8').slice('window.VIDEO_PRODUCTION = '.length,-2));
 assert.equal(snapshot.summary.reviewedShots,null);
 assert.equal(snapshot.candidates[0].review,'unverified');
 assert.match(review.renderSummary(snapshot,'ko'),/검수 통과 미확인/);
 fs.writeFileSync(path.join(episode,'take.mp4'),'changed bytes');
 assert.equal(review.read(board).summary.reviewedShots,0);
});

test('scene playback matches the complete ordered group and prefers its edited delivery',()=>{
 const ids=['one','two'],stored={shots:ids,path:'video/mixed.mp4'};
 const take={sceneNo:4,shotIds:ids,selected:true,status:'completed',clip:'video/original.mp4'};
 const report={candidates:[take]};
 assert.equal(review.scenePlayback(report,stored,4,ids),stored.path);
 const edit={...stored,requestIds:['first']};
 const revision={...take,requestId:'later'};
 assert.equal(review.scenePlayback({candidates:[{...take,requestId:'first'}]},edit,4,ids),edit.path);
 assert.equal(review.scenePlayback({candidates:[revision]},edit,4,ids),revision.clip);
 assert.equal(review.scenePlayback({candidates:[{...revision,selected:false}]},edit,4,ids),edit.path);
 assert.equal(review.scenePlayback({candidates:[{...revision,status:'queued'}]},edit,4,ids),edit.path);
 assert.equal(review.scenePlayback({candidates:[revision]},stored,4,ids),stored.path);
 assert.equal(review.scenePlayback(report,undefined,4,ids),take.clip);
 const split={pinnedTakes:{'4-B':{}},candidates:[{...take,part:'B',pinned:false}]};
 assert.equal(review.scenePlayback(split,null,4,ids,'B'),undefined);
 split.candidates[0].pinned=true;
 assert.equal(review.scenePlayback(split,null,4,ids,'B'),take.clip);
 assert.equal(review.scenePlayback(report,stored,4,['two','one']),undefined);
 assert.equal(review.scenePlayback({candidates:[{...take,historicalScene:true}]},null,4,ids),undefined);
});

test('a split edit exports every selected H3 generation and invalidates the group when a source changes', t=>{
 const episode=fs.mkdtempSync(path.join(os.tmpdir(),'part-edit-'));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const dir=path.join(episode,'storyboard');
 fs.mkdirSync(dir);
 const digest=text=>createHash('sha256').update(text).digest('hex');
 const sources=['first','second'].map(id=>{
  const clip=id+'.mp4',videoPath=path.join(dir,clip),sha256=digest(id),requestPath=videoPath+'.saved.generation.json';
  fs.writeFileSync(videoPath,id);
  fs.writeFileSync(requestPath,JSON.stringify({input:{prompt:'Use '+id}}));
  fs.writeFileSync(videoPath+'.astra-genai.json',JSON.stringify({videoPath,sha256,requestPath,jobId:id,status:'completed',
   baseUrl:'https://genai.astravision.co.kr',model:'minimax-h3',operation:'scene',h3Stage:0,
   expected:{width:960,height:544,fps:24,audio:true},native:{width:960,height:544,fps:24,audio:true}}));
  return {clip,generationId:id,sha256};
 });
 const clip='edit.mp4', edit={shots:['a'],clip,finalEdit:{sha256:digest('cut'),sources}};
 fs.writeFileSync(path.join(dir,clip),'cut');
 const board={SCENES:[{id:'a',scene:1},{id:'b',scene:1}],STRUCTURE:{scenes:[{no:1,parts:[{from:'b'}]}]},
  SB_DOC:{partReviewTakes:{'1A':[edit]}}};
 const refresh=()=>{
  fs.writeFileSync(path.join(dir,'scenes.js'),Object.entries(board).map(([key,value])=>'window.'+key+'='+JSON.stringify(value)+';').join('\n'));
  review.write(episode);
  return JSON.parse(fs.readFileSync(path.join(dir,'selected-part-videos.json'))).parts;
 };
 let parts=refresh();
 const {editedMusic}=require('../../skills/produce/references/scene-takes.js');
 assert.equal(editedMusic(parts['1-A'].sources,[]),null);
 const dry={...parts['1-A'].sources[0],submittedPrompt:'No background music. Preserve the sounds made within the scene.'};
 const scored={...parts['1-A'].sources[1],submittedPrompt:'Include audible instrumental background music suited to the scene.'};
 assert.equal(editedMusic([dry],[]),false);
 assert.equal(editedMusic([dry,scored],[]),true);
 assert.equal(editedMusic([dry,parts['1-A'].sources[1]],[]),null);
 assert.equal(parts['1-A'].clip,clip);
 edit.finalEdit.basedOnPlanId='previous-selection';
 assert.equal(refresh()['1-A'].clip,clip);
 assert.deepEqual(parts['1-A'].sources.map(s=>[s.generationId,s.receiptPath,s.submittedPrompt]),
  sources.map(s=>[s.generationId,s.clip+'.astra-genai.json','Use '+s.generationId]));
 assert.deepEqual(parts['1-B'],{shotIds:['b'],status:'unselected',sources:[]});
 const shots=['a','b'];
 const mixed={path:clip,sha256:edit.finalEdit.sha256,shots,sourceSha256:sources.map(s=>s.sha256)};
 const selections=Object.fromEntries(sources.map((source,i)=>['1'+shots[i],[{
  shots:[shots[i]],clip:source.clip,finalEdit:{sha256:source.sha256,sources:[source]}
 }]]));
 const shotBoard={SCENES:board.SCENES,STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1}]},
  SB_DOC:{scenePlayback:{1:mixed},partReviewTakes:selections}};
 const exported=review.read(dir,shotBoard);
 const assembled=(report=review.read(dir,shotBoard))=>review.scenePlayback(report,mixed,1,shots);
 assert.equal(assembled(exported),clip);
 assert.ok(Object.values(exported.sceneTakes).every(unit=>unit.takes.every(take=>take.clip!==clip)));
 mixed.sourceSha256.reverse();
 assert.equal(assembled(exported),undefined);
 assert.equal(assembled(),undefined);
 mixed.sourceSha256.reverse();
 shots.reverse();
 assert.equal(assembled(exported),undefined);
 shots.reverse();
 mixed.sha256=digest('replaced');
 assert.equal(assembled(exported),undefined);
 assert.equal(assembled(),undefined);
 mixed.sha256=edit.finalEdit.sha256;
 fs.writeFileSync(path.join(dir,sources[0].clip),'changed');
 assert.equal(assembled(),undefined);
 parts=refresh();
 assert.deepEqual(parts['1-A'],{shotIds:['a'],status:'unverified',sources:[]});
 edit.shots=['b'];
 assert.equal(refresh()['1-A'].status,'unselected');
});

test('a custom finalEdit built from verified managed Wan originals stays selected and fails closed on tampered provenance', t=>{
 const episode=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'wan-part-edit-')));
 t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
 const dir=path.join(episode,'storyboard'), copyRoot=path.join(episode,'.work','attacker-2'), copyStore=path.join(copyRoot,'.work/video-routing');
 const store=path.join(episode,'.work/video-routing');
 fs.mkdirSync(dir,{recursive:true});
 fs.mkdirSync(path.join(store,'plans'),{recursive:true});
 fs.mkdirSync(path.join(copyStore,'plans'),{recursive:true});
 const digest=text=>createHash('sha256').update(text).digest('hex');
 const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,val])=>[k,stable(val)])):v;
 const signPlan=body=>{const id=digest(JSON.stringify(stable(body))); return {...body,id};};

 function writeWanOriginal(ownerRoot,ownerStore,reqId,genId,promptText,clipRelToDir) {
  const clipAbs=path.resolve(dir,clipRelToDir);
  fs.mkdirSync(path.dirname(clipAbs),{recursive:true});
  const mediaBytes='wan-bytes-'+genId;
  fs.writeFileSync(clipAbs,mediaBytes);
  const mediaSha=digest(mediaBytes), promptSha=digest(promptText);
  const plan=signPlan({
   version:1, episode:ownerRoot, sceneNo:1, part:'s1', shotId:'s1', shotIds:['s1'], requestId:reqId,
   tool:'wan_reference', selection:{engine:'wan',model:'happywan',resolution:'720p',operation:'reference'},
   args:{model:'happywan',prompt:promptText,resolution:'720p',aspectRatio:'9:16',durationSeconds:4,generateAudio:true,
    outputPath:path.dirname(clipAbs),filename:path.basename(clipAbs)},
   wanPrepared:{engine:'wan',operation:'reference',model:'happywan',resolution:'720p',aspectRatio:'9:16',durationSeconds:4,
    generateAudio:true,finalPrompt:promptText,promptSha256:promptSha},
   inputs:{}, quote:{reserveUsd:0.4,estimatedUsd:0.4,revision:'r',basis:'test'}, execution:'server',
  });
  fs.writeFileSync(path.join(ownerStore,'plans',plan.id+'.json'),JSON.stringify(plan));
  const job={
   planId:plan.id, requestId:reqId, shotId:'s1', tool:'wan_reference', status:'completed',
   reserveUsd:0.4, settledUsd:0.4, providerId:genId, appId:'alibaba/happy-wan',
   result:{content:[{type:'text',text:JSON.stringify({
    success:true, providerId:genId, videoPath:clipAbs,
    meta:{model:'happywan',operation:'reference',outputSha256:mediaSha,promptSha256:promptSha,durationSeconds:4},
   })}]},
   finishedAt:'2026-12-20T10:00:00Z', updatedAt:'2026-12-20T10:00:00Z',
  };
  return {plan,job,source:{clip:clipRelToDir,generationId:genId,requestId:reqId,sha256:mediaSha}};
 }

 const first=writeWanOriginal(episode,store,'wan-atk-1','fal_req_1','Hero dodges attacker 1 into empty space and throws.','video/atk1.mp4');
 const second=writeWanOriginal(copyRoot,copyStore,'wan-atk-2','fal_req_2','Hero counters attacker 2 and lands throw on mat.','../.work/attacker-2/atk2.mp4');
 fs.writeFileSync(path.join(store,'state.json'),JSON.stringify({version:1,jobs:{[first.source.requestId]:first.job}}));
 fs.writeFileSync(path.join(copyStore,'state.json'),JSON.stringify({version:1,jobs:{[second.source.requestId]:second.job}}));

 const editClip='video/c02-throw-edit.mp4';
 fs.writeFileSync(path.join(dir,editClip),'spliced-wan-throw');
 const editSha=digest('spliced-wan-throw');
 const editEntry={label:'Wan per-attacker edit',shots:['s1'],clip:editClip,finalEdit:{sha256:editSha,sources:[first.source,second.source]}};
 const board={
  STORY:{shotVideoVersion:2},
  SCENES:[{id:'s1',scene:1,shot:{render:{mode:'generated_video'}}}],
  STRUCTURE:{scenes:[{no:1,render:{mode:'generated_video'}}]},
  SB_DOC:{partReviewTakes:{'1s1':[editEntry]}},
 };
 const readPart=()=>review.read(dir,board);
 const initial=readPart();
 const sel=initial.selectedPartVideos['1-s1'];
 assert.equal(sel.status,'selected');
 assert.equal(sel.selection,'edit');
 assert.equal(sel.clip,editClip);
 assert.deepEqual(sel.sources.map(s=>[s.generationId,s.requestId,s.submittedPrompt]),[
  ['fal_req_1','wan-atk-1','Hero dodges attacker 1 into empty space and throws.'],
  ['fal_req_2','wan-atk-2','Hero counters attacker 2 and lands throw on mat.'],
 ]);
 const galleryTake=initial.sceneTakes['1-s1'].takes.find(tk=>tk.clip===editClip);
 assert.equal(galleryTake?.selected,true);
 assert.equal(galleryTake?.label,'Wan per-attacker edit');

 // Tampering with plan manifest invalidates selection (no provenance weakening)
 const planPath=path.join(store,'plans',first.plan.id+'.json');
 const originalPlanBytes=fs.readFileSync(planPath,'utf8');
 fs.writeFileSync(planPath,JSON.stringify({...first.plan,args:{...first.plan.args,prompt:'Tampered prompt'}}));
 assert.equal(readPart().selectedPartVideos['1-s1'].status,'unverified');
 fs.writeFileSync(planPath,originalPlanBytes);
 assert.equal(readPart().selectedPartVideos['1-s1'].status,'selected');

 // Tampering with source clip bytes also fails closed
 fs.writeFileSync(path.resolve(dir,second.source.clip),'corrupted-bytes');
 assert.equal(readPart().selectedPartVideos['1-s1'].status,'unverified');
});
