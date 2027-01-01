import {research} from './fixtures/asset-research.mjs';
import {flowInputs,localSources} from '../dist/flow-inputs.js';
import { stagedPictureBasis } from '../dist/shot-image-basis.js';
import layout from '../../skills/storyboard/references/screen-layout.js';
import locations from '../../skills/storyboard/references/location-assets.js';
import {shotVisualParts,sceneTurnDirection,resolvedDirection} from '../dist/video-prompt.js';
import {intentKey} from '../dist/viewer-intent.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pcmToWav} from '../dist/media-utils.js';
import {attended,setupProject} from './workflow-fixture.mjs';
import {planImage} from '../dist/image-routing.js';
import {flowSession} from '../dist/flow-session.js';
import {manageVideoPreview,skipVideoPreview} from '../dist/video-preview.js';
import {drive as liveDriver} from '../../skills/generate-cut-videos/references/flow-live.mjs';
import {cameraReviewPacket,recordSceneCameraReview} from '../dist/scene-camera-review.js';
import {routingHash} from '../dist/routing-files.js';
import {withMomentGuides} from '../dist/shot-composition.js';
import {readBoard,serializeBoard} from '../dist/storyboard.js';
import {videoStatus} from '../dist/video-routing.js';
import {readVideoProduction} from '../dist/video-review.js';
import takes from '../../skills/produce/references/scene-takes.js';
import {verifyManifest} from '../../skills/produce/references/verify-build-plan.js';
import {TOOLS} from '../dist/tools.js';

const spaceId=9, requestId='flow-first', scope={sceneNo:1,part:'s0001'}, request={spaceId,requestId};
const hex='a'.repeat(64);
async function fixture(t,scoped=false) {
  const root=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'flow-test-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const channel=scoped?join(root,'data','isekai-minimap'):root;
  const episode=join(channel,'episodes','pilot'), dir=join(episode,'storyboard');
  fs.mkdirSync(dir,{recursive:true});
  fs.mkdirSync(join(episode,'.work'));
  fs.writeFileSync(join(episode,'.work/model-settings.json'),JSON.stringify({config:{models:{speech:{engine:'none'}}}}));
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  fs.writeFileSync(join(dir,'boat.png'),image);
  const states=['One boat rests on water.','It glides to the right.','A ripple reaches the shore.'];
  const shot=withMomentGuides({scene:1,id:'s0001',type:'points',duration:4,referenceImage:'boat.png',narration:[],
    shot:{cameraWork:{technique:'camera.static',reason:'Follow the water.'},
      videoDesign:{before:states[0],action:states[1],after:states[2]}},
    sound:{audioSource:'video',diegetic:'Lapping water.'},visual:{},
    boundaryBefore:{kind:'scene_start',reason:'Introduce the boat.'},
    moments:states.map((visible,i)=>({id:'m'+i,beatKey:'boat',visible,pictureNeed:i?'none':'opening'})),
    videoDirection:{prompt:'Hold still. No voices. Lapping water.'}});
  const scene={no:1,render:{mode:'generated_video'},videoDirection:{fps:24},
    pictureBeats:[{key:'boat',setupId:'water',opening:states[0],summary:'The boat moves.'}]};
  Object.assign(shot.shot,{size:'cu',angle:'eye',depth:{mode:'shallow',focus:'boat'}});
  shot.shot.feel='Suspense';
  shot.shot.info='The first small movement gives away the outcome.';
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  const board={STORY:{shotVideoVersion:2,language:'en'},STRUCTURE:{scenes:[scene]},SCENES:[shot]};
  const writeOnly=()=>fs.writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
  const review=(verdict='ready',corrections)=>{
    const loaded=readBoard(join(dir,'scenes.js')).win;
    for (const s of loaded.STRUCTURE?.scenes ?? []) {
      const members=(loaded.SCENES ?? []).filter(c=>c.scene===s.no);
      if (!members.length) continue;
      const packet=cameraReviewPacket(episode,loaded,s.no);
      const needsFix=verdict==='ready' && packet.lastReview?.verdict==='needs_changes';
      recordSceneCameraReview(episode,loaded,s.no,packet.revision,attended({
        reviewer:'Independent QA',independent:true,verdict,
        assessments:members.map(c=>({shotIds:[c.id],observation:'Verified '+c.id,alternative:'Alternative angle.',reason:'Intent matched.'})),
        ...(needsFix?{corrections:corrections??'Resolved findings.'}:{}),
      }));
    }
  };
  const write=()=>{writeOnly();try{review('ready');}catch{}};
  write();
  skipVideoPreview({episode,request:'Fixture: skip pre-video preview'});
  const resultId=randomUUID(),binding={project:randomUUID(),name:'Private QA',account:hex};
  const calls=[],images=new Map();
  const options={submitted:{state:'processing'},match:true,broken:false};
  const drive=async(space,profile,job)=>{
    assert.equal(space,options.space??spaceId);
    assert.equal(profile,'Test');
    calls.push(job.action);
    switch(job.action) {
      case 'voice': {
        if(options.lost)throw new Error('interrupted');
        const {sample,metadata}=options.preview;
        fs.writeFileSync(job.file,sample);
        return {...metadata,characterId:job.characterId};
      }
      case 'balance':return {credits:31};
      case 'character':return {...(job.expected??{id:randomUUID(),key:randomUUID()}),
        ...(job.body?{bodyKey:options.changed?randomUUID():job.expected?.bodyKey??randomUUID()}:{})};
      case 'bind':return {binding};
      case 'sync':return {items:job.items.map(item=>{
        assert.match(item.name,/^sf-[0-9a-f]{24}\.(png|mp4)$/);
        const id=images.get(item.sha256)??randomUUID();
        assert.equal(item.id,images.get(item.sha256));
        images.set(item.sha256,id);
        return {sha256:item.sha256,id,uploaded:!item.id};
      })};
      case 'draft':options.draftCast=job.characters;return {credits:options.credits??12,before:[...images.values()],readback:hex};
      case 'generate':options.generateCast=job.characters;if(options.lost)throw new Error('interrupted'); return options.submitted;
      case 'observe':return {state:'candidate',id:resultId,promptMatches:options.match};
      case 'download':{
        if(options.broken)fs.writeFileSync(job.file,'truncated');
        else execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1280x720:r=24:d=4','-f','lavfi','-i',
          'sine=d=4','-c:v','libx264','-threads','2','-preset','ultrafast','-c:a','aac',job.file]);
        return {id:resultId};
      }
      default:throw new Error('Unexpected action');
    }
  };
  const call=(action,body={})=>flowSession({action,episode,...body},drive);
  await call('bind',{name:binding.name,confirmProject:true,spaceId,profileId:'Test'});
  const plan=await call('diff',scope);
  if (!scoped) assert.deepEqual(plan.blockers,[]);
  const sync={spaceId,...scope,rights:true,manifest:plan.manifest,images:plan.items.map(i=>i.sha256)};
  const draft={...scope,...request,rights:true,manifest:plan.manifest};
  const prepare=async()=>{
    await call('sync',sync);
    const job=await call('draft',draft);
    return {...request,planId:job.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12};
  };
  return {episode,dir,call,drive,options,calls,board,shot,write,writeOnly,review,prepare,sync,draft,resultId};
}

test('Flow reports missing cycle review on an untracked board before new shot work',async t=>{
  const {call,draft,sync}=await fixture(t,true);
  assert.match((await call('diff',scope)).blockers.join(' '),/cycle_review: .*pacing_required/);
  await assert.rejects(call('sync',sync),/pacing_required/);
  await assert.rejects(call('draft',draft),/pacing_required/);
});

test('only the approved scope, image revisions, quote and explicit generation pass the channel gate',async t=>{
  const {call,calls,draft,sync,prepare,shot,write}=await fixture(t);
  const schema=TOOLS.find(tool=>tool.name==='flow_session').inputSchema;
  assert.deepEqual(schema.required.sort(),['action','episode']);
  assert.ok(schema.properties.action.enum.includes('generate'));
  await assert.rejects(call('draft',draft),/sync_required/);
  await assert.rejects(call('sync',{...sync,images:[hex]}),/asset_scope/);
  await assert.rejects(call('sync',{...sync,rights:false}));
  await assert.rejects(call('sync',{...sync,images:sync.images.concat(sync.images)}),/asset_scope/);
  assert.equal((await call('sync',sync)).items[0].uploaded,true);
  assert.equal((await call('sync',sync)).items[0].uploaded,false);
  const approval=await prepare();
  await assert.rejects(call('generate',{...approval,confirmCharge:false}));
  await assert.rejects(call('generate',{...approval,confirmDirect:false}));
  await assert.rejects(call('generate',{...approval,maxCredits:11}),/budget_exceeded/);
  await assert.rejects(call('generate',{...approval,maxTotalCredits:10}),/budget_exceeded/);
  await assert.rejects(call('generate',{...approval,planId:hex}),/already_dispatched/);
  await assert.rejects(call('generate',{...approval,prompt:'replace'}));
  await call('stop');
  await assert.rejects(call('generate',approval),/flow_stopped/);
  await call('resume',{confirmProject:true});
  shot.videoDirection.prompt='Change the light.';
  write();
  await assert.rejects(call('generate',approval),/manifest_changed/);
  assert.equal(calls.includes('generate'),false);
  assert.equal((await call('status')).creditsCommitted,0);
});

test('an uncertain click keeps its full quote across restart, lost confirmation, stop and closure',async t=>{
  const {call,calls,prepare,options,resultId}=await fixture(t);
  const approval=await prepare();
  options.lost=true;
  await assert.rejects(call('generate',approval),/interrupted/);
  assert.equal((await call('status')).jobs[0].phase,'unknown');
  await assert.rejects(call('generate',approval),/already_dispatched/);
  options.match=false;
  assert.equal((await call('observe',request)).phase,'unknown');
  await assert.rejects(call('download',{...request,resultId}),/result_unconfirmed/);
  assert.equal((await call('stop')).remoteCancel,false);
  await call('resume',{confirmProject:true});
  const close={requestId,planId:approval.planId,confirmFullCharge:true};
  await assert.rejects(call('close',{...close,planId:hex}),/not_pending/);
  assert.equal((await call('close',close)).phase,'closed');
  assert.equal((await call('generate',approval)).phase,'closed');
  assert.equal((await call('status')).creditsCommitted,12);
  assert.equal(calls.filter(a=>a==='generate').length,1);
});

test('an explicit free-only Veo approval adds nothing to a previously charged channel',async t=>{
  const {call,prepare,options,draft}=await fixture(t);
  const approval=await prepare();
  await call('generate',approval);
  await call('close',{requestId,planId:approval.planId,confirmFullCharge:true});
  const model='Veo 3.1 - Lite [Lower Priority]';
  const {manifest}=await call('diff',{...scope,model});
  options.credits=0;
  const free=await call('draft',{...draft,model,manifest,requestId:'flow-free'});
  const send={...approval,requestId:free.requestId,planId:free.planId,maxCredits:0,maxTotalCredits:0};
  await assert.rejects(call('generate',{...send,maxCredits:1}),/budget_exceeded/);
  options.submitted={state:'processing'};
  assert.equal((await call('generate',send)).phase,'processing');
  assert.equal((await call('status')).creditsCommitted,12);
});

test('a failed preflight is terminal and reserves no credits, and a shot with speech never reaches the editor',async t=>{
  const {call,prepare,options,shot,write,calls,draft}=await fixture(t);
  const approval=await prepare();
  options.submitted={state:'not_sent',reason:'flow_prompt_changed'};
  assert.equal((await call('generate',approval)).phase,'not_sent');
  assert.equal((await call('status')).creditsCommitted,0);
  shot.narration=[{id:'line',tts:'There.',speaker:'sailor',delivery:'off_screen'}];
  shot.videoDirection.prompt+=' A sailor says "There."';
  write();
  const plan=await call('diff',scope);
  assert.ok(plan.blockers.includes('pinned_voice_unsupported'));
  assert.equal(plan.voices[0].localOnly,true);
  assert.equal(plan.items.length,1);
  await assert.rejects(call('draft',{...draft,requestId:'flow-next',manifest:plan.manifest}),/blocked/);
  assert.equal(calls.filter(a=>a==='draft').length,1);
});

test('download verifies the original before import, preserves prior files and requires a current receipt for assembly',async t=>{
  const {call,episode,dir,board,shot,write,prepare,calls,resultId,options}=await fixture(t);
  const approval=await prepare();
  assert.equal((await call('generate',approval)).phase,'processing');
  assert.equal((await call('observe',request)).phase,'candidate');
  const download={...request,resultId};
  await assert.rejects(call('download',{...download,resultId:randomUUID()}),/result_unconfirmed/);
  options.broken=true;
  await assert.rejects(call('download',download),/Unreadable/);
  const folder=join(dir,'videos/google-flow');
  assert.deepEqual(fs.readdirSync(folder),[]);
  const expected=join(folder,approval.planId+'.mp4');
  fs.writeFileSync(expected,'unrelated');
  await assert.rejects(call('download',download),/download_identity/);
  assert.equal(fs.readFileSync(expected,'utf8'),'unrelated');
  fs.unlinkSync(expected);
  options.broken=false;
  const job=await call('download',download);
  assert.equal(job.phase,'completed');
  assert.equal(job.output.file,expected);
  assert.equal((await call('download',download)).output.sha256,job.output.sha256);
  assert.equal(calls.filter(a=>a==='download').length,2);
  const read=()=>readVideoProduction(episode);
  assert.equal(read().selectedPartVideos['1-s0001'].status,'unselected');
  assert.equal(read().candidates[0].endpoint,'https://flow.google.com');
  assert.equal(read().candidates[0].cost.credits,12);
  const select=()=>videoStatus({episode,requestId,action:'select_take',planId:job.output.selectionPlanId,mediaSha256:job.output.sha256});
  await select();
  const assemble=()=>takes.selectedSceneTakes(dir,board.SCENES);
  assert.equal(read().selectedPartVideos['1-s0001'].status,'selected');
  assert.equal(assemble()[0].source,expected);
  const work=join(episode,'.work');
  const manifest=()=>verifyManifest(work,dir,board.SCENES,'16:9');
  fs.writeFileSync(join(work,'segs.tsv'),'0\t0\t'+expected+'\t\t\n');
  assert.equal(manifest()[expected],job.output.sha256);
  assert.equal(shot.visual.video?.clip,undefined);
  fs.writeFileSync(join(work,'segs.tsv'),'0\t0\tother.mp4\t\t\n');
  assert.throws(manifest,/segment media differs/);
  const receipt=expected+'.flow.json', original=fs.readFileSync(receipt);
  fs.writeFileSync(receipt,JSON.stringify({...JSON.parse(original),resultId:randomUUID()}));
  assert.equal(read().candidates[0].clip,null);
  await assert.rejects(select(),/scene_take_mismatch/);
  assert.throws(assemble,/scene_take_stale/);
  fs.writeFileSync(receipt,original);
  shot.videoDirection.prompt='Different direction.';
  write();
  assert.equal(read().candidates[0].stale,true);
  assert.equal(assemble()[0].source,expected);
  await select();
  // A new picture is a new file, and a silent take does not speak a line added later.
  const picture=shot.referenceImage;
  for(const change of [()=>{fs.copyFileSync(join(dir,'boat.png'),join(dir,'boat-v2.png'));fs.appendFileSync(join(dir,'boat-v2.png'),'v2');shot.referenceImage='boat-v2.png';},
    ()=>{fs.copyFileSync(join(dir,'boat.png'),join(dir,'buoy.png'));fs.appendFileSync(join(dir,'buoy.png'),'buoy');
      board.SB_DOC={props:[{id:'buoy',imageUrl:'buoy.png'}]};shot.visual={...shot.visual,props:['buoy']};},
    ()=>{shot.narration=[{id:'s0001-l1',speaker:'mina',delivery:'on_screen',tts:'Hello.',sub:'Hello.'}];}]) {
    change();write();
    await assert.rejects(select(),/scene_take_mismatch/);
    assert.throws(assemble,/scene_take_stale/);
    shot.referenceImage=picture;delete shot.narration;delete shot.visual.props;delete board.SB_DOC;write();
    assert.equal(assemble()[0].source,expected);
  }
  // A person sent outside imageBindings and since taken off the shot is still in the picture.
  const record=join(episode,'.work/video-routing/plans',job.output.selectionPlanId+'.json'), sent=fs.readFileSync(record);
  const plan=JSON.parse(sent), person=join(dir,'boat-v2.png');
  plan.inputs[person]=createHash('sha256').update(fs.readFileSync(person)).digest('hex');
  fs.writeFileSync(record,JSON.stringify(plan));
  assert.equal(read().candidates[0].otherPicture,true);
  assert.throws(assemble,/scene_take_stale/);
  // A guide kept local and the sent opening trade places: the same files, another request.
  const guide={id:'swap',path:'boat-v2.png',triggers:['angle']};
  const opening=shot.visual.guideFrames;
  shot.visual.guideFrames=[...opening ?? [],guide];write();
  assert.equal(read().candidates[0].otherPicture,undefined);
  shot.referenceImage='boat-v2.png';
  shot.visual.guideFrames=[...(opening ?? []).map(g=>g.path?{...g,path:'boat-v2.png'}:g),{...guide,path:'boat.png'}];write();
  assert.equal(read().candidates[0].otherPicture,true);
  // A guide file that cannot be read matches no take.
  shot.referenceImage=picture;shot.visual.guideFrames=[...opening ?? [],{...guide,path:'gone.png'}];write();
  assert.equal(read().candidates[0].otherPicture,true);
  shot.visual.guideFrames=opening;if(!opening)delete shot.visual.guideFrames;write();
  fs.writeFileSync(record,sent);
  assert.equal(assemble()[0].source,expected);
  fs.appendFileSync(join(dir,'boat.png'),'changed');
  await assert.rejects(select(),/scene_take_mismatch/);
  assert.throws(assemble,/scene_take_stale/);
});

test('a part is held to its own opening picture, not the scene\'s',async t=>{
  const {episode,dir}=await fixture(t);
  const {takePictures}=await import('../dist/flow-inputs.js');
  fs.copyFileSync(join(dir,'boat.png'),join(dir,'later.png'));fs.appendFileSync(join(dir,'later.png'),'later');
  const board={STORY:{},STRUCTURE:{scenes:[{no:1,frames:{start:'boat.png'},parts:[{from:'s0002',frames:{start:'later.png'}}]}]},
    SCENES:['s0001','s0002'].map(id=>({id,scene:1,visual:{}}))};
  const sha=file=>createHash('sha256').update(fs.readFileSync(join(dir,file))).digest('hex');
  const of=takePictures(episode,board);
  assert.deepEqual([of(1,'A',['s0001'])[0],of(1,'B',['s0002'])[0]],
    [{role:'start',sha256:sha('boat.png')},{role:'start',sha256:sha('later.png')}]);
});

test('a signed request is collected after its shot and inputs changed, before a broken new entry stops the batch',async t=>{
  const {episode,dir,call,shot,write,prepare,calls}=await fixture(t);
  await call('generate',await prepare());
  const plan=await call('diff',scope);
  shot.videoDirection.prompt='A different direction.';
  write();
  fs.renameSync(join(dir,'boat.png'),join(dir,'moved.png'));
  const batch={spaceId,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:24};
  const entry={...scope,requestId,manifest:plan.manifest,maxCredits:12};
  await assert.rejects(call('batch',{...batch,entries:[{...entry,requestId:'flow-new',manifest:'0'.repeat(64)},entry]}));
  const file=join(episode,'../../.work/google-flow/session.json'), job=JSON.parse(fs.readFileSync(file,'utf8')).jobs[requestId];
  assert.equal(job.phase,'completed');
  assert.equal(job.signedPlan,undefined);
  assert.equal(calls.filter(action=>action==='generate').length,1);
  assert.equal(readVideoProduction(episode).candidates[0].mediaSha256,null); // its picture is gone, so it cannot be chosen
});

test('a channel sync uses registered views only, shares identical bytes and detects a replacement before upload',async t=>{
  const {episode,dir,board,shot,write,call,options,resultId}=await fixture(t);
  const shared=join(episode,'../../assets'),person=join(shared,'characters/mina'),place=join(shared,'locations/dock');
  for(const folder of [person,place])fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(join(person,'identity.md'),'# Mina');
  fs.writeFileSync(join(person,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'body.png'}}}));
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  fs.writeFileSync(join(place,'background.json'),JSON.stringify({id:'dock',research:research(place),panels:{front:'light.png'}}));
  for(const file of [join(person,'face.png'),join(person,'body.png'),join(place,'light.png')])
    fs.copyFileSync(join(dir,'boat.png'),file);
  fs.writeFileSync(join(person,'unregistered.png'),'never upload');
  board.SB_DOC={props:[{id:'buoy',imageUrl:'boat.png',research:research(dir)}]};
  shot.visual={...shot.visual,characters:['mina'],props:['buoy'],locationId:'dock',locationView:'front'};
  write();
  const sheets=await call('sheets');
  assert.deepEqual(sheets.voices,[{owner:'mina',localOnly:true,status:'pending'}]);
  assert.equal(sheets.items.length,1);
  assert.deepEqual(sheets.items[0].uses.map(u=>u.role),['face','outfit','background','prop']);
  const sync={spaceId,sheets:true,manifest:sheets.manifest,images:[sheets.items[0].sha256],rights:true};
  await assert.rejects(call('sync',{...sync,sceneNo:1}),/sheet_scope/);
  const unit={...scope,mode:'ingredients'};
  const pending=await call('diff',unit);
  assert.ok(pending.blockers.includes('registration_required:background:dock.image'));
  assert.ok(pending.blockers.includes('registration_required:prop:buoy.image'));
  const uploaded=await call('sync',sync);
  assert.equal(uploaded.items[0].uploaded,true);
  const registered=await call('diff',unit);
  assert.ok(!registered.blockers.some(b=>b.startsWith('registration_required:')));
  await assert.rejects(call('draft',{...unit,...request,manifest:registered.manifest,
    rights:true,compositionGuide:true}),/character_required:mina/);
  const character={spaceId,face:sheets.items[0].sha256,manifest:sheets.manifest,name:'Mina',owner:'mina',rights:true};
  await assert.rejects(call('character',{...character,owner:'other'}),/character_face_required/);
  const saved=await call('character',character);
  assert.deepEqual(await call('character',character),saved);
  assert.deepEqual((await call('sheets')).characters,[saved]);
  assert.equal((await call('diff',unit)).registrations.find(r=>r.role==='face').characterId,saved.id);
  await assert.rejects(call('character',{...character,name:'Different'}),/character_name_conflict/);
  const file='flow-turnaround.png',pair=join(person,'flow-turnaround.json');
  const picture=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x8','-frames:v','1','-c:v','png','-f','image2pipe','-']);
  fs.writeFileSync(join(person,file),picture);
  const face=character.face,turnaround=createHash('sha256').update(picture).digest('hex');
  const record={file,sha256:turnaround,face,front:face,back:face};
  fs.writeFileSync(pair,JSON.stringify(record));
  assert.ok((await call('sheets')).issues.some(i=>i.problem==='turnaround_stale'));
  const registry=join(person,'panels.json'),original=fs.readFileSync(registry);
  const views={...JSON.parse(original).panels,back:{file:'body.png'}};
  // A registered side panel has to be in the turnaround too.
  fs.writeFileSync(registry,JSON.stringify({panels:{...views,side:{file:'body.png'}}}));
  assert.ok((await call('sheets')).issues.some(i=>i.problem==='turnaround_stale'));
  fs.writeFileSync(pair,JSON.stringify({...record,side:face}));
  assert.ok(!(await call('sheets')).issues.some(i=>i.problem==='turnaround_stale'));
  fs.writeFileSync(pair,JSON.stringify(record));
  fs.writeFileSync(registry,JSON.stringify({panels:views}));
  const other=join(shared,'characters/other');
  fs.mkdirSync(other);
  fs.copyFileSync(join(person,'identity.md'),join(other,'identity.md'));
  fs.copyFileSync(join(person,'face.png'),join(other,'face.png'));
  fs.writeFileSync(join(other,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  const {manifest}=await call('sheets');
  const dual={...character,manifest,turnaround};
  await assert.rejects(call('character',dual),/character_turnaround_required/);
  await call('sync',{...sync,manifest,images:[turnaround]});
  await assert.rejects(call('character',{...dual,turnaround:face}),/character_turnaround_required/);
  await assert.rejects(call('character',{...dual,owner:'other',name:'Other'}),/character_turnaround_required/);
  const linked=await call('character',dual);
  assert.equal(linked.id,saved.id);
  assert.equal(linked.key,saved.key);
  assert.ok(linked.bodyKey);
  assert.deepEqual(await call('character',dual),linked);
  options.changed=true;
  await assert.rejects(call('character',dual),/character_changed/);
  options.changed=false;
  const revised=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=32x16','-frames:v','1','-c:v','png','-f','image2pipe','-']);
  const digest=createHash('sha256').update(revised).digest('hex');
  fs.writeFileSync(join(person,file),revised);
  fs.writeFileSync(pair,JSON.stringify({...record,sha256:digest}));
  const next={...dual,turnaround:digest,manifest:(await call('sheets')).manifest};
  await call('sync',{...sync,manifest:next.manifest,images:[digest]});
  await assert.rejects(call('character',next),/character_name_conflict/);
  next.name='Mina 2';
  const revision=await call('character',next);
  assert.notEqual(revision.id,saved.id);
  assert.equal(revision.turnaround,digest);
  assert.deepEqual(await call('character',next),revision);
  fs.writeFileSync(registry,original);
  fs.unlinkSync(pair);
  fs.rmSync(other,{recursive:true});
  await assert.rejects(call('character',character),/character_turnaround_required/);
  const shotPlan=await call('diff',{...scope,mode:'ingredients'});
  assert.equal(shotPlan.items[0].id,uploaded.items[0].id);
  assert.ok(!shotPlan.blockers.includes('panel_unverified'));
  assert.equal(shotPlan.items[0].uses.find(u=>u.role==='background').owner,'dock');
  options.submitted={state:'candidate',id:resultId,promptMatches:true};
  const draft=await call('draft',{...scope,...request,mode:'ingredients',manifest:shotPlan.manifest,
    rights:true,compositionGuide:true});
  await call('generate',{...request,planId:draft.planId,confirmDirect:true,confirmCharge:true,maxCredits:12,maxTotalCredits:12});
  const {output}=await call('download',{...request,resultId});
  const select=()=>videoStatus({episode,requestId,action:'select_take',planId:output.selectionPlanId,mediaSha256:output.sha256});
  await select();
  fs.writeFileSync(join(person,'face.png'),'bad panel');
  await assert.rejects(select(),/scene_take_mismatch/);
  await assert.rejects(call('sync',sync),/manifest_changed/);
  assert.equal((await call('sheets')).issues[0].problem,'source_format_unverified');
  const old=(await call('status')).projectId;
  await assert.rejects(call('replace',{spaceId,profileId:'Test',name:'Private QA',confirmProject:true,previousProject:randomUUID()}),/replacement_blocked/);
  await call('replace',{spaceId,profileId:'Test',name:'Private QA',confirmProject:true,previousProject:old});
  assert.equal((await call('status')).assets,0);
  assert.deepEqual((await call('sheets')).characters,[]);
});

test('concurrent calls share one reservation and omitting the only shot ID never resets the attempt cap',async t=>{
  const {call,calls,options,draft,sync}=await fixture(t);
  await call('sync',sync);
  options.submitted={state:'unknown'};
  const time=Date.now;
  for(let i=0;i<=21;i++) {
    const id='flow-race-'+i;
    const spec={...draft,part:i%2?undefined:scope.part,requestId:id};
    if(i===11)await assert.rejects(call('draft',spec),/attempt_limit/);
    if(i>10)spec.approvedAttemptLimit=20;
    if(i===21) {
      await assert.rejects(call('draft',spec),/attempt_limit/);
      break;
    }
    const {planId}=await call('draft',spec);
    const approve={planId,spaceId,requestId:id,confirmDirect:true,confirmCharge:true,maxCredits:12,maxTotalCredits:252};
    if(i===0) {
      try {
        Date.now=()=>time()+16*60*1000;
        await assert.rejects(call('generate',approve),/approval_expired/);
      } finally {Date.now=time;}
      continue;
    }
    if(i===11)await assert.rejects(call('generate',approve),/attempt_limit/);
    if(i>10)approve.approvedAttemptLimit=20;
    const results=await Promise.allSettled(Array.from({length:8},()=>call('generate',approve)));
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    for(const {reason} of results.filter(r=>r.status==='rejected'))assert.match(reason.message,/already_dispatched/);
    assert.equal(calls.filter(a=>a==='generate').length,i);
    await call('close',{requestId:id,planId,confirmFullCharge:true});
  }
  assert.equal((await call('status')).creditsCommitted,240);
});

test('an approved batch resumes a pending ID and rejects duplicate entries and scope changes',async t=>{
  const {call,calls,draft,episode}=await fixture(t);
  assert.deepEqual(await call('balance',{spaceId}),{credits:31});
  const entry={requestId,...scope,manifest:draft.manifest,maxCredits:12};
  const batch={entries:[entry],spaceId,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:12};
  await assert.rejects(call('batch',{...batch,entries:[entry,{...entry,requestId:'flow-another'}]}),/duplicate_batch_entry/);
  await assert.rejects(call('batch',{...batch,entries:[{...entry,manifest:hex}]}),/batch_manifest/);
  await assert.rejects(call('batch',{...batch,confirmCharge:false}));
  assert.equal(calls.includes('sync'),false);
  assert.equal((await call('batch',batch)).pending.phase,'processing');
  const parked=await call('batch',{...batch,spaceId:spaceId+1});
  assert.equal(parked.pending.requiresOriginalSpace,true);
  assert.equal(parked.pending.spaceId,spaceId);
  assert.equal(parked.pending.action,'observe');
  await call('stop');
  await assert.rejects(call('batch',batch),/flow_stopped/);
  await call('resume',{confirmProject:true});
  const result=await call('batch',batch);
  assert.equal(result.completed[0].phase,'completed');
  assert.deepEqual(await call('batch',batch),result);
  // The oldest records name only a scene, which a split may since have renumbered.
  const file=join(episode,'../../.work/google-flow/session.json'), saved=fs.readFileSync(file), state=JSON.parse(saved);
  const old=state.jobs[requestId];delete old.attempt;delete old.source.part;old.source.sceneNo=9;
  fs.writeFileSync(file,JSON.stringify(state));
  await assert.rejects(call('batch',{...batch,entries:[entry,{...entry,requestId:'flow-another'}],maxTotalCredits:24}),/duplicate_batch_entry/);
  fs.writeFileSync(file,saved);
  assert.equal(calls.filter(a=>a==='generate').length,1);
  assert.equal(calls.filter(a=>a==='download').length,1);
});

test('Flow requires an episode voice for native speech and keeps the original reference across mirror changes',async t=>{
  const {episode,dir,call,board,shot,write,options,resultId}=await fixture(t);
  const tts={language:'en',engine:'elevenlabs',model:'eleven_v4'};
  const sample=pcmToWav(Buffer.alloc(48000,20),24000,1);
  const folder=join(episode,'../../assets/characters/mina');
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(join(folder,'identity.md'),'# Mina');
  fs.writeFileSync(join(folder,'voice.wav'),sample);
  const sampleSha256=createHash('sha256').update(sample).digest('hex');
  const person={id:'mina',voiceOnly:true,tts,voiceReference:{path:'../../../assets/characters/mina/voice.wav',sha256:sampleSha256,tts}};
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  board.SB_DOC={characters:[person]};
  const acting={direction:'Very softly.',visual:'Blink once.',vocal:'A dry whisper.',tags:['breathy'],leadInSeconds:0.2,tailOutSeconds:0.4};
  shot.narration=[{speaker:'mina',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Wait.',acting}];
  shot.videoDirection.prompt='Mina private inner voice, lips still in the voice of {mina.voice}: "Wait." The sign reads "EXIT".';
  write();
  const direction={speaker:'mina',sampleSha256,direction:'Quiet low register.'};
  const settings={...scope,mode:'ingredients',voiceDirections:[direction]};
  // A recurring character still needs a registered portrait when heard off camera.
  person.voiceOnly=false;
  write();
  assert.ok((await call('diff',settings)).blockers.includes('character_required:mina'));
  fs.copyFileSync(join(dir,'boat.png'),join(folder,'face.png'));
  fs.writeFileSync(join(folder,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  const offscreen=await call('diff',settings);
  assert.equal(offscreen.registrations[0].slot,'mina.face');
  assert.ok(offscreen.blockers.includes('character_required:mina'));
  await assert.rejects(call('batch',{spaceId,entries:[{...settings,requestId,manifest:offscreen.manifest,maxCredits:12}],
    confirmDirect:true,confirmCharge:true,rights:true,maxTotalCredits:12}),/batch_manifest/);
  person.voiceOnly=true;
  board.SB_DOC.characters={mina:person};
  write();
  assert.ok((await call('diff',settings)).blockers.includes('voice_sync_required:mina'));
  const sheets=await call('sheets');
  assert.deepEqual(sheets.pendingVoices,['mina']);
  const {currentSceneVoice}=await import('../dist/video-voice.js');
  // Flow still waits for its voice above; other video models keep the sample the cast entry pins.
  assert.equal(currentSceneVoice(board,dir,shot,'mina',[]).sha256,sampleSha256);
  const unpinned={...person,voiceReference:{path:person.voiceReference.path}};
  assert.throws(()=>currentSceneVoice({SB_DOC:{characters:[unpinned]}},dir,shot,'mina',[]),/flow_voice_sync_required:mina/);
  const legacy={SB_DOC:{characters:[{...unpinned,id:'Mina_1'}]}};
  assert.throws(()=>currentSceneVoice(legacy,dir,shot,'Mina_1',[]),/flow_voice_sync_required:Mina_1/);
  const voiceName='Mina',flowAudioId=randomUUID();
  const metadata={voiceName,flowAudioId,audioSha256:sampleSha256,sampleText:'Good morning.',direction:'Gentle.'};
  const input={spaceId,owner:'mina',revision:sheets.voiceStatus[0].revision,
    voice:{operation:'sync',voiceName,flowAudioId,audioSha256:sampleSha256,language:'en',rights:true}};
  options.preview={sample,metadata:{...metadata,flowAudioId:randomUUID()}};
  await assert.rejects(call('voice',input),/preview_changed/);
  assert.equal(fs.existsSync(join(dir,'flow-voices.json')),false);
  options.preview={sample,metadata};
  const saved=await call('voice',input);
  assert.equal(saved.status,'pinned');
  assert.equal(currentSceneVoice(board,dir,shot,'mina',[]).path,saved.audioPath);
  assert.deepEqual((await call('sheets')).pendingVoices,[]);
  assert.ok(fs.readFileSync(join(dir,'review-files.js'),'utf8').includes('flow-'+sampleSha256+'/sample.wav'));
  await assert.rejects(call('voice',input),/revision_changed/);
  assert.ok((await call('diff',scope)).blockers.includes('voice_ingredients_required'));
  const synced=await call('diff',{...scope,mode:'ingredients'});
  assert.deepEqual(synced.blockers,[]);
  assert.deepEqual(synced.voiceLinks.map(v=>[v.id,v.standalone]),[[flowAudioId,true]]);
  assert.match(synced.prompt,/Mina \(voice of mina\)/);
  assert.deepEqual((await call('diff',settings)).blockers,[]);
  board.SB_DOC.characters=[person];
  write();
  for(const patch of [{sampleSha256:hex},{speaker:'anna'}]) {
    const plan=await call('diff',{...scope,voiceDirections:[{...direction,...patch}]});
    assert.ok(plan.blockers.includes('voice_direction_mismatch'));
  }
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  const cue=sceneTurnDirection(acting,'Wait.');
  assert.ok(plan.prompt.includes('1 / mina / inner_thought / '+cue));
  assert.equal(plan.prompt.split(cue).length,2);
  assert.equal(plan.prompt.match(/"Wait\."/g).length,1);
  assert.match(plan.prompt,/\[Line 1\] "Wait\." The sign reads "EXIT"/);
  const plain=await call('diff',{...settings,plainSpokenLine:true});
  assert.match(plain.prompt,/\[Line 1\] Wait\. The sign reads "EXIT"/);
  assert.notEqual(plain.manifest,plan.manifest);
  assert.match(plan.prompt,/Leave all other quoted text silent/);
  assert.match(plan.prompt,/only to the visible speaker of each on-screen line/);
  assert.match(plan.prompt,/Never lip-sync thoughts, narration or off-screen lines/);
  assert.match(plan.prompt,/wordless facial reactions without mouthing dialogue/);
  assert.doesNotMatch(plan.prompt,/Only an on-screen speaker moves their lips/);
  assert.doesNotMatch(plan.prompt,/voice\.wav|\{mina.voice\}/);
  assert.equal(plan.voices[0].localOnly,false);
  assert.equal(plan.items.length,1);
  const entry={...scope,mode:'ingredients',compositionGuide:true,requestId,manifest:(await call('diff',{...scope,mode:'ingredients'})).manifest,maxCredits:12};
  options.submitted={state:'candidate',id:resultId,promptMatches:true};
  const response=await call('batch',{spaceId,entries:[entry],maxTotalCredits:12,rights:true,confirmDirect:true,confirmCharge:true});
  const output=response.completed[0].output;
  const job=JSON.parse(fs.readFileSync(join(episode,'../../.work/google-flow/session.json'))).jobs[requestId];
  assert.deepEqual(job.speakers,['mina']);
  assert.equal(job.source.voiceDirections,undefined);
  const read=()=>readVideoProduction(episode).candidates[0];
  assert.equal(read().nativeSceneDialogue[0].text,'Wait.');
  assert.equal(read().nativeSceneDialogue[0].lineId,undefined);
  const observed=await videoStatus({episode,requestId,action:'compare_dialogue',shotId:'s0001',
    mediaSha256:output.sha256,transcript:'Wait.'});
  assert.deepEqual([observed.insertions,observed.deletions,observed.substitutions],[0,0,0]);
  await videoStatus({episode,action:'select_take',requestId,planId:output.selectionPlanId,mediaSha256:output.sha256});
  assert.equal(takes.selectedNativeSpeech(dir,board).get(shot.id)?.source,output.file);
  const file=output.file+'.flow.json',original=fs.readFileSync(file);
  fs.writeFileSync(file,JSON.stringify({...JSON.parse(original),promptSha256:hex}));
  assert.equal(read().nativeSceneDialogue,undefined);
  fs.writeFileSync(file,original);
  fs.writeFileSync(join(folder,'voice.wav'),'changed');
  assert.equal(read().nativeSceneDialogue[0].text,'Wait.');
  fs.writeFileSync(saved.audioPath,'changed');
  assert.equal(read().nativeSceneDialogue,undefined);
  assert.ok((await call('diff',settings)).blockers.length);
});

function stagePicture({dir,board,shot,write}){
  const digest=file=>createHash('sha256').update(fs.readFileSync(join(dir,file))).digest('hex');
  fs.copyFileSync(join(dir,'boat.png'),join(dir,'guide.png'));
  execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=red:s=36x64','-frames:v','1',join(dir,'boat.png')]);
  board.FORMAT='shorts-9x16';
  shot.shot.render=board.STRUCTURE.scenes[0].render;
  shot.shot.location={staging:{camera:[{at:0,fromShot:true}]}};
  const guide={path:'guide.png',sha256:digest('guide.png')};
  const preview=shot.visual.stagingPreview={start:guide,end:guide,middle:guide,frames:96,fingerprint:hex};
  preview.evidenceKey=locations.renderEvidence(preview);
  preview.layoutKey=layout.layoutKey(shot,preview);
  const pin={shotId:shot.id,guide:guide.sha256,fingerprint:hex,image:digest('boat.png'),basis:stagedPictureBasis(shot,board,'start')};
  shot.visual.stagedPictures={start:pin};
  write();
  return pin;
}

test('Flow selects the bound zone and camera side without changing earlier paid attachments',async t=>{
  const f=await fixture(t),{episode,board,shot}=f;
  const scene=board.STRUCTURE.scenes[0];
  stagePicture(f);
  Object.assign(shot.shot.location,{id:'dock',zoneId:'pier'});
  shot.visual.locationId='dock';
  shot.visual.locationView='front';
  shot.visual.references=[{role:'background',use:'image',path:'boat.png'}];
  board.SB_DOC={locations:[{id:'dock',panels:{front:'boat.png','pier-front':'boat.png','pier-back':'guide.png'}}]};
  const background=previous=>flowInputs(localSources(episode),board,false,false,false,false,previous)
    (shot,scene,true,[],new Set()).inputs.find(i=>i.role==='background');
  delete shot.visual.locationView;
  assert.equal(background(false).detail.view,'pier-front');
  shot.visual.locationView='front';
  shot.visual.camera={backgroundView:'back'};
  assert.equal(background(false).detail.view,'pier-back');
  assert.match(background(false).source.path,/guide\.png$/);
  assert.equal(background(true).detail.view,'front');
  delete board.SB_DOC.locations[0].panels['pier-back'];
  assert.equal(background(false).problem,'source_missing');
});

test('an earlier paid Flow request keeps its staged opening without newly inferred sheet references',async t=>{
  const f=await fixture(t),{episode,board,shot}=f;
  const scene=board.STRUCTURE.scenes[0];
  scene.locationId='dock';
  board.SB_DOC={locations:[{id:'dock',panels:{front:'boat.png'}}]};
  shot.visual.locationView='front';
  const start=stagePicture(f);
  const roles=previousAssets=>flowInputs(localSources(episode),board,false,false,false,false,previousAssets)
    (shot,scene,true,[],new Set()).inputs.map(i=>i.role);
  assert.ok(roles(false).includes('background'));
  assert.deepEqual(roles(true),['start']);
  assert.equal(shot.visual.stagedPictures.start.image,start.image);
});

test('staged Flow uses the reviewed portrait as Start and rejects substitutions before upload',async t=>{
  const f=await fixture(t),{dir,call,shot,write}=f;
  const pin=stagePicture(f),settings={...scope,reviewedStart:pin.image};
  const unreviewed=await call('diff',scope);
  assert.equal(unreviewed.settings.aspect,'9:16');
  assert.ok(unreviewed.blockers.includes('staged_start_review_required'));
  await assert.rejects(call('sync',{...scope,spaceId,rights:true,manifest:unreviewed.manifest,images:[pin.image]}),/staged_start_review_required/);
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  assert.deepEqual(plan.items.map(a=>a.sha256),[pin.image]);
  assert.equal(plan.settings.mode,'frames');
  assert.notEqual(unreviewed.manifest,plan.manifest);
  assert.ok((await call('diff',{...settings,aspect:'16:9'})).blockers.includes('staged_aspect_mismatch'));
  await call('sync',{...settings,spaceId,rights:true,manifest:plan.manifest,images:[pin.image]});
  assert.equal((await call('draft',{...settings,...request,rights:true,manifest:plan.manifest})).phase,'draft');
  f.board.STRUCTURE.scenes[0].directionDefaults={cameraMoves:[{technique:'camera.dolly-in',amplitude:'micro',scale:1.08}]};
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_picture_required'));
  delete f.board.STRUCTURE.scenes[0].directionDefaults;
  delete shot.visual.stagedPictures;
  write();
  assert.ok((await call('diff',{...settings,mode:'ingredients'})).blockers.includes('staged_picture_required'));
  shot.visual.stagedPictures={start:pin};
  shot.shot.location.staging.camera[0].rollDeg=5;
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_preview_stale'));
  delete shot.shot.location.staging.camera[0].rollDeg;
  write();
  fs.copyFileSync(join(dir,'guide.png'),join(dir,'boat.png'));
  const swapped=await call('diff',{...scope,reviewedStart:pin.guide});
  assert.ok(swapped.blockers.includes('staged_proxy_input') && swapped.blockers.includes('staged_aspect_mismatch'));
  assert.ok(swapped.blockers.includes('staged_picture_required'));
});

test('Flow binds the measured report, guide, opening and manifest until dispatch without blocking paid recovery',async t=>{
  assert.ok(!('runEgo' in await import('../dist/flow-session.js')));
  const f=await fixture(t),{dir,call,shot,write,episode}=f;
  const start=stagePicture(f),settings={...scope,reviewedStart:start.image};
  const preview=shot.visual.stagingPreview, report=join(dir,'staging.json');
  preview.contact={samples:[]};
  preview.evidenceKey=locations.renderEvidence(preview);
  preview.layoutKey=layout.layoutKey(shot,preview);
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_preview_stale'));
  fs.writeFileSync(report,JSON.stringify(preview.contact));
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  const {manifest,evidenceGuard}=plan;
  for(const file of [report,join(dir,'guide.png'),join(dir,'boat.png')])
    assert.equal(evidenceGuard[file],locations.fileHash(file));
  const sync={...settings,spaceId,rights:true,manifest,images:[start.image]};
  await assert.rejects(flowSession({action:'sync',episode,...sync},async (_space,_profile,job)=>{
    assert.equal(job.manifest,manifest);
    fs.writeFileSync(report,'{"samples":[{}]}');
    return liveDriver(null,job);
  }),/flow_review_changed/);
  assert.ok((await call('diff',settings)).blockers.includes('staged_preview_stale'));
  fs.writeFileSync(report,JSON.stringify(preview.contact));
  await call('sync',sync);
  const draft=await call('draft',{...settings,...request,rights:true,manifest});
  const approve={...request,planId:draft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12};
  assert.equal((await call('generate',approve)).phase,'processing');
  fs.unlinkSync(report);
  fs.unlinkSync(join(dir,'guide.png'));
  assert.equal((await call('observe',request)).phase,'candidate');
});

test('Frames accepts only the exact set of sheet revisions incorporated into the opening',async t=>{
  const {dir,call,shot,write,board}=await fixture(t);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=16x16','-frames:v','1',join(dir,'key.png')]);
  board.SB_DOC={props:[{id:'key',imageUrl:'key.png',research:research(dir)}]};
  shot.visual.props=['key'];
  write();
  const plain=await call('diff',scope);
  assert.ok(plain.blockers.includes('exact_start_extra_inputs'));
  const settings={...scope,openingContains:[plain.items[1].sha256]};
  const first=await call('diff',settings);
  assert.deepEqual(first.blockers,['registration_required:prop:key.image']);
  const sheets=await call('sheets');
  await call('sync',{spaceId,manifest:sheets.manifest,sheets:true,images:settings.openingContains,rights:true});
  assert.deepEqual((await call('diff',settings)).blockers,[]);
  assert.equal(first.items.length,1);
  assert.equal(first.embedded[0].uses[0].owner,'key');
  const invalid=await call('diff',{...scope,openingContains:[plain.items[0].sha256]});
  assert.ok(invalid.blockers.includes('opening_scope_mismatch'));
  fs.appendFileSync(join(dir,'boat.png'),'revision');
  await assert.rejects(call('sync',{...settings,spaceId,manifest:first.manifest,images:[first.items[0].sha256],rights:true}),/manifest_changed/);
  fs.appendFileSync(join(dir,'key.png'),'new');
  assert.ok((await call('diff',settings)).blockers.includes('opening_scope_mismatch'));
});

test('a silent movement guide needs Ingredients, exact duration and verified source bytes',async t=>{
  const {call,shot,dir,write,episode,calls}=await fixture(t);
  const file=join(dir,'move.mp4');
  const render=d=>execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=s=128x72:r=24:d='+d,'-c:v','libx264',file]);
  shot.videoDirection.motionReferencePaths=['move.mp4'];
  write();
  render(3);
  const auto=await call('diff',scope);
  assert.equal(auto.items.length,1);
  assert.ok(auto.localMotion);
  assert.doesNotMatch(auto.prompt,/Video 1/);
  const explicit={...scope,motionApproval:auto.localMotion};
  assert.ok((await call('diff',explicit)).blockers.includes('motion_ingredients_required'));
  const settings={...explicit,mode:'ingredients'};
  const sync=(plan,params)=>call('sync',{...params,spaceId,rights:true,manifest:plan.manifest,images:[plan.items.at(-1).sha256]});
  const short=await call('diff',settings);
  await assert.rejects(sync(short,settings),/motion_invalid/);
  render(4);
  await assert.rejects(sync(short,settings),/manifest_changed/);
  const local=await call('diff',scope);
  settings.motionApproval=local.localMotion;
  // A renamed preview remains local even with a matching historical approval.
  shot.visual.video={previz:{clip:'previz/shot.mp4',sha256:local.localMotion,handoff:'reference_video'}};
  write();
  const held=await call('diff',settings);
  assert.ok(held.blockers.includes('proxy_unapproved'));
  assert.equal(held.items.length,1);
  assert.doesNotMatch(held.prompt,/Video 1/);
  shot.videoDirection.motionReferencePaths=['previz/shot.mp4'];
  write();
  assert.deepEqual((await call('diff',scope)).blockers,[]);
  delete shot.visual.video;
  shot.videoDirection.motionReferencePaths=['move.mp4'];
  write();
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  assert.match(plan.prompt,/Video 1 supplies only timing/);
  assert.equal((await sync(plan,settings)).items[0].uploaded,true);
  const longer={...settings,seconds:12};
  const changed=await call('diff',longer);
  assert.ok(changed.blockers.includes('motion_duration_unverified'));
  await assert.rejects(call('draft',{...longer,...request,rights:true,compositionGuide:true,manifest:changed.manifest}),/motion_duration_unverified/);
});

test('staged Flow keeps pose stills local and supports storyImages and endFrame',async t=>{
  const {call,shot,board,write,options,resultId,episode}=await fixture(t);
  board.STRUCTURE.scenes[0].videoDirection.stagedAction=true;
  shot.shot.size='fs';
  shot.shot.info='See the whole boat and where its wake reaches the shore.';
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,board.STRUCTURE.scenes[0]);
  board.STRUCTURE.scenes[0].pictureBeats=shot.moments.map((m,i)=>{
    m.beatKey='beat'+i;
    if(i)m.pictureNeed='required';
    return {key:m.beatKey,opening:m.visible,summary:m.visible,setupId:'water',action:{exchange:'wave',phase:['start','change','reaction'][i]}};
  });
  Object.assign(shot,withMomentGuides(shot));
  shot.visual.guideFrames.slice(1).forEach((g,i)=>{
    g.path='phase'+i+'.png';
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x'+(8+i*2),'-frames:v','1',join(episode,'storyboard',g.path)]);
  });
  write();
  const settings={...scope,mode:'ingredients'};
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  const storyImages=[...plan.items,...plan.localGuides].map(a=>a.sha256);
  const illustrated=await call('diff',{...settings,noPreviz:true,storyImages});
  assert.deepEqual(illustrated.items.map(a=>a.sha256),storyImages);
  assert.match(illustrated.prompt,/Dynamic, fast-paced action/);
  assert.match(illustrated.prompt,/Respect the authored rhythm/);
  assert.doesNotMatch(illustrated.prompt,/\[\/?Storyboard camera\]/);
  assert.match(illustrated.prompt,/Image 2 \(continuity anchor\)/);
  assert.match(illustrated.prompt,/Then Image 2/);
  assert.ok((await call('diff',{...settings,noPreviz:true,storyImages:[...storyImages].reverse()})).blockers.includes('story_images_mismatch'));
  const framed=await call('diff',{...scope,mode:'frames',noPreviz:true,endFrame:storyImages.at(-1)});
  assert.deepEqual(framed.blockers,[]);
  assert.deepEqual(framed.items.map(a=>a.sha256),[storyImages[0],storyImages.at(-1)]);
  assert.equal(framed.items[1].uses[0].role,'end');
  assert.equal(framed.localGuides.length,1);
  assert.match(framed.prompt,/Animate directly from Start into End/);
  assert.match(framed.prompt,/Then End /);
  assert.doesNotMatch(framed.prompt,/ {2,}/);
  assert.ok((await call('diff',{...scope,mode:'frames',noPreviz:true,endFrame:storyImages[0]})).blockers.includes('end_frame_mismatch'));
  shot.videoDirection.motionReferencePaths=['move.mp4'];
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=128x72:r=24:d=4','-c:v','libx264',join(episode,'storyboard','move.mp4')]);
  write();
  const local=await call('diff',settings);
  assert.equal(local.items.length,1);
  assert.equal(local.localGuides.length,3);
  assert.doesNotMatch(local.prompt,/Video 1/);
  const explicit={...settings,motionApproval:local.localMotion};
  const movie=await call('diff',explicit);
  assert.ok((await call('diff',{...explicit,noPreviz:true})).blockers.includes('no_previz_conflict'));
  assert.equal(movie.localGuides.length,2);
  assert.equal(movie.items.length,2);
  assert.match(movie.prompt,/Then Video 1/);
  delete shot.videoDirection.motionReferencePaths;
  write();
  const plain=await call('diff',{...settings,noPreviz:true});
  assert.equal(plain.localGuides.length,2);
  assert.equal(plain.items.length,1);
  assert.doesNotMatch(plain.prompt,/Video 1|Image 2/);
  assert.match(plain.prompt,/A ripple reaches the shore/);
  const guide=shot.visual.guideFrames[1];
  const original=guide.path;
  delete guide.path;
  write();
  assert.ok((await call('diff',settings)).blockers.includes('source_missing'));
  const written=await call('diff',{...settings,noPreviz:true});
  assert.deepEqual(written.blockers,[]);
  assert.equal(written.items.length,1);
  assert.match(written.prompt,/A ripple reaches the shore/);
  guide.path=original;
  write();
  const spec={...settings,spaceId,manifest:plan.manifest,rights:true};
  await call('sync',{...spec,images:plan.items.map(i=>i.sha256)});
  const draft=await call('draft',{...spec,requestId,compositionGuide:true});
  assert.equal(draft.phase,'draft');
});

test('a submitted Flow job is collected after the compiler and the board change', async t=>{
  const {call,shot,board,write,resultId}=await fixture(t);
  const actions=(await import('../../skills/storyboard/references/action-exchanges.js')).default;
  const original=actions.bindActionLead;
  // Keep the authored optics identical across the old and current prompt compilers.
  const coverage=resolvedDirection(board.STRUCTURE.scenes[0],[shot]);
  for (const part of shotVisualParts(shot,coverage.shots[0],{},''))
    if (part.kind!=='camera') shot.videoDirection.prompt+='\n'+part.text;
  board.STRUCTURE.scenes[0].videoDirection.actionPace='continuous';
  write();
  try {
    actions.bindActionLead=(s,p)=>original(s,p,true);
    const plan=await call('diff',scope);
    assert.match(plan.prompt,/zero pause/);
    const settings={...scope,spaceId,rights:true,manifest:plan.manifest};
    await call('sync',{...settings,images:plan.items.map(i=>i.sha256)});
    const job=await call('draft',{...request,...settings});
    await call('generate',{...request,planId:job.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12});
  } finally { actions.bindActionLead=original; }
  assert.doesNotMatch((await call('diff',scope)).prompt,/zero pause/);
  assert.equal((await call('observe',request)).phase,'candidate');
  shot.videoDirection.prompt='A different direction.';
  write();
  assert.equal((await call('download',{...request,resultId})).phase,'completed');
});

test('a Frames job submitted before episode registration can finish without a second generation', async t=>{
  const {episode,dir,call,shot,write,prepare,calls,resultId}=await fixture(t);
  const {settings}=await call('diff',scope);
  await call('generate',await prepare());
  const person=join(episode,'../../assets/characters/mina');
  fs.mkdirSync(person,{recursive:true});
  fs.writeFileSync(join(person,'identity.md'),'# Mina');
  fs.copyFileSync(join(dir,'boat.png'),join(person,'face.png'));
  fs.copyFileSync(join(dir,'boat.png'),join(person,'body.png'));
  fs.writeFileSync(join(person,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'body.png'},back:{file:'body.png'}}}));
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  shot.visual.character=[{id:'mina'}];
  write();
  // Reconstruct the original board byte-for-byte for the pinned historical digest.
  for (const key of ['feel','info','intentKey','directedFor','size','angle','depth']) delete shot.shot[key];
  write();
  const {prompt}=await call('diff',scope);
  // 0.136.4 included the object-form cast in the board but omitted its face from the shot inputs.
  const file=join(episode,'../../.work/google-flow/session.json');
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  const job=state.jobs[requestId];
  const source='79f55b0a358db1a0292ffc2910bacbf5fbaf9b91764ef27bb7d98e1c252a6224';
  const manifest=routingHash({root:episode,binding:state.binding,settings,source,text:prompt});
  job.source.manifest=job.manifest=manifest;
  delete job.signedPlan;delete job.planSha256; // drafted before plans were kept
  const {phase,planId,...signed}=job;
  job.planId=routingHash(signed);
  fs.writeFileSync(file,JSON.stringify(state));
  const current=await call('diff',scope);
  assert.notEqual(current.manifest,manifest);
  assert.ok(current.blockers.includes('character_required:mina'));
  assert.equal((await call('observe',request)).phase,'candidate');
  shot.visual.character=[{id:'other'}];
  write();
  await assert.rejects(call('download',{...request,resultId}),/manifest_changed/);
  shot.visual.character=[{id:'mina'}];
  write();
  assert.equal((await call('download',{...request,resultId})).phase,'completed');
  assert.equal(calls.filter(action=>action==='generate').length,1);
  await assert.rejects(call('draft',{...scope,spaceId,requestId:'flow-next',rights:true,manifest:current.manifest}),/character_required:mina/);
});

test('a signed timed Flow take from 0.136.3 can be recovered but never resubmitted',async t=>{
  const {episode,call,prepare,shot,board,write,calls}=await fixture(t);
  const approval=await prepare();
  await call('generate',approval);
  // Reconstruct the original board byte-for-byte for the pinned historical digest.
  for (const key of ['feel','info','intentKey','directedFor','size','angle','depth']) delete shot.shot[key];
  write();
  board.STRUCTURE.scenes[0].videoDirection.actionPace='continuous';
  shot.moments[0].actionCue={atSeconds:0,basisSeconds:4};
  shot.moments[1].actionCue={atSeconds:1};
  shot.moments[2].actionCue={atSeconds:3};
  write();
  const current=await call('diff',scope);
  assert.ok(current.blockers.includes('action_cue_timed'));
  assert.doesNotMatch(current.prompt,/Action at about/);
  const file=join(episode,'../../.work/google-flow/session.json');
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  const job=state.jobs[requestId];
  // The 0.136.3 compiler produced this inspection digest and prompt for the fixture above.
  const text=`The camera holds a static frame.
Hold still. No voices. Lapping water.
Keep one uninterrupted shot. Follow these states in order without cuts: Action at about 0s.
Open on Start One boat rests on water. Action at about 1s.
Then It glides to the right. Action at about 3s.
Then A ripple reaches the shore.`;
  const manifest=routingHash({root:episode,binding:state.binding,settings:current.settings,
    source:'4d10076e6a684d481336b2cbb0a07bc288805717601b0099cc92d7b87e42e54a',text});
  job.source.manifest=job.manifest=manifest;
  delete job.signedPlan;delete job.planSha256; // drafted before plans were kept
  const {phase,planId,...signed}=job;
  job.planId=routingHash(signed);
  fs.writeFileSync(file,JSON.stringify(state));
  const batch={entries:[{...scope,requestId,manifest,maxCredits:12}],spaceId,rights:true,
    confirmDirect:true,confirmCharge:true,maxTotalCredits:12};
  await assert.rejects(call('batch',{...batch,entries:[{...batch.entries[0],requestId:'flow-other'}]}),/batch_manifest/);
  shot.moments[1].actionCue.atSeconds=2;
  write();
  await assert.rejects(call('observe',request),/manifest_changed/);
  shot.moments[1].actionCue.atSeconds=1;
  write();
  assert.equal((await call('batch',batch)).completed[0].phase,'completed');
  assert.equal(calls.filter(action=>action==='generate').length,1);
});

test('every non-voiceOnly episode character must be registered before shot sync, draft, generate or batch, even on a characterless shot',async t=>{
  const f=await fixture(t),{episode,dir,call,shot,write,options}=f;
  const person=join(episode,'../../assets/characters/mina');
  fs.mkdirSync(person,{recursive:true});
  fs.writeFileSync(join(person,'identity.md'),'# Mina');
  fs.copyFileSync(join(dir,'boat.png'),join(person,'face.png'));
  fs.copyFileSync(join(dir,'boat.png'),join(person,'body.png'));
  fs.writeFileSync(join(person,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'},front:{file:'body.png'},back:{file:'body.png'}}}));
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  // Shot 1 shows only the boat (no visual.character), yet episode cast requires Mina first.
  write();
  const initialSheets=await call('sheets');
  assert.deepEqual(initialSheets.pendingCharacters,['mina']);
  assert.equal(initialSheets.requiredCharacters[0].registered,false);
  assert.deepEqual((await call('status')).pendingCharacters,['mina']);
  const blocked=await call('diff',scope);
  assert.equal(blocked.items.length,1);
  assert.ok(blocked.blockers.includes('character_required:mina'));
  assert.ok(blocked.blockers.includes('registration_required:face:mina.face'));
  await assert.rejects(call('sync',{spaceId,...scope,rights:true,manifest:blocked.manifest,images:blocked.items.map(i=>i.sha256)}),/character_required:mina/);
  await assert.rejects(call('draft',{...scope,...request,rights:true,manifest:blocked.manifest}),/character_required:mina/);
  await assert.rejects(call('batch',{spaceId,entries:[{...scope,requestId,manifest:blocked.manifest,maxCredits:12}],
    rights:true,confirmCharge:true,confirmDirect:true,maxTotalCredits:12}),/batch_manifest/);
  const faceSha=initialSheets.requiredCharacters[0].face;
  await call('sync',{spaceId,sheets:true,manifest:initialSheets.manifest,images:[faceSha],rights:true});
  const registered=await call('character',{spaceId,manifest:initialSheets.manifest,rights:true,owner:'mina',face:faceSha,name:'Mina'});
  assert.deepEqual((await call('sheets')).pendingCharacters,[]);
  assert.deepEqual((await call('status')).pendingCharacters,[]);
  const ready=await call('diff',scope);
  assert.deepEqual(ready.blockers,[]);
  assert.deepEqual(ready.characters,[]);
  assert.equal(ready.registrations.find(r=>r.owner==='mina').characterName,registered.name);
  assert.equal((await call('sync',{spaceId,...scope,rights:true,manifest:ready.manifest,images:ready.items.map(i=>i.sha256)})).items[0].uploaded,false);
  const job=await call('draft',{...scope,...request,rights:true,manifest:ready.manifest});
  assert.equal(job.phase,'draft');
  // Adding a valid turnaround sheet requires upgrading the Flow character before new shot work.
  const turnaroundImg=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x8','-frames:v','1','-c:v','png','-f','image2pipe','-']);
  fs.writeFileSync(join(person,'flow-turnaround.png'),turnaroundImg);
  const turnaroundSha=createHash('sha256').update(turnaroundImg).digest('hex');
  fs.writeFileSync(join(person,'flow-turnaround.json'),JSON.stringify({file:'flow-turnaround.png',sha256:turnaroundSha,face:faceSha,front:faceSha,back:faceSha}));
  const needsBody=await call('diff',scope);
  assert.ok(needsBody.blockers.includes('character_required:mina'));
  assert.ok(needsBody.blockers.includes('registration_required:outfit:mina.turnaround'));
  await assert.rejects(call('sync',{spaceId,...scope,rights:true,manifest:needsBody.manifest,images:needsBody.items.map(i=>i.sha256)}),/character_required:mina/);
  const updatedSheets=await call('sheets');
  assert.deepEqual(updatedSheets.pendingCharacters,['mina']);
  await call('sync',{spaceId,sheets:true,manifest:updatedSheets.manifest,images:[turnaroundSha],rights:true});
  await call('character',{spaceId,manifest:updatedSheets.manifest,rights:true,owner:'mina',face:faceSha,turnaround:turnaroundSha,name:'Mina'});
  assert.deepEqual((await call('diff',scope)).blockers,[]);
  const originalVisual=shot.visual;
  // Verify object visual.character, locationFrame.headed, and image-only character references are recognized.
  shot.visual={character:[{id:'mina'}],locationFrame:{headed:['mina']},references:[{id:'ref-mina',role:'character',character:'mina',use:'image',path:'boat.png'}]};
  write();
  const detailed=await call('diff',{...scope,mode:'ingredients'});
  assert.deepEqual(detailed.characters,[{owner:'mina',id:registered.id,name:'Mina',face:faceSha}]);
  assert.match(detailed.prompt,/^Mina \(mina\) /);
  const frames=await call('diff',{...scope,openingContains:[faceSha]});
  assert.ok(frames.blockers.includes('character_ingredients_required'));
  await assert.rejects(call('sync',{spaceId,...scope,openingContains:[faceSha],manifest:frames.manifest,
    rights:true,images:[faceSha]}),/character_ingredients_required/);
  assert.equal(detailed.registrations.some(r=>r.owner==='mina' && r.role==='face' && r.characterId===registered.id),true);

  shot.visual={...originalVisual,character:['mina']};
  write();
  const settings={...scope,mode:'ingredients'};
  const current=await call('diff',settings);
  assert.deepEqual(current.blockers,[]);
  const next={spaceId,requestId:'flow-with-actor'};
  const approved=await call('draft',{...settings,...next,rights:true,compositionGuide:true,manifest:current.manifest});
  assert.deepEqual(options.draftCast,detailed.characters);
  await call('generate',{...next,planId:approved.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12});
  assert.deepEqual(options.generateCast,detailed.characters);
  await call('close',{requestId:next.requestId,planId:approved.planId,confirmFullCharge:true});
  const pin=stagePicture(f);
  const start=await call('diff',{...scope,openingContains:[faceSha],reviewedStart:pin.image});
  assert.deepEqual(start.blockers,['character_ingredients_required']);
  assert.match(start.modeAdvice,/\/video.*compositionGuide.*not pinned/);
  await assert.rejects(call('sync',{...scope,spaceId,rights:true,openingContains:[faceSha],
    reviewedStart:pin.image,manifest:start.manifest,images:[pin.image]}),/character_ingredients_required/);
  const reference=await call('diff',{...settings,reviewedStart:pin.image});
  assert.deepEqual(reference.blockers,[]);
  assert.deepEqual(reference.characters,detailed.characters);
  assert.deepEqual(start.characters,detailed.characters);
  assert.deepEqual(start.items.map(a=>a.sha256),[pin.image]);
});

test('indistinguishable Flow results cannot compete across episodes or editors',async t=>{
  const {call,drive,episode,prepare,sync,draft,options}=await fixture(t);
  const second=join(episode,'..','copy');
  fs.cpSync(episode,second,{recursive:true});
  const other=(action,body)=>flowSession({...body,episode:second,action},drive);
  const approval=await prepare();
  options.space=spaceId+1;
  const {manifest}=await other('diff',scope);
  await other('sync',{...sync,spaceId:options.space,manifest});
  const req={requestId:'flow-copy',spaceId:options.space};
  const copy=await other('draft',{...draft,...req,manifest});
  options.space=spaceId;
  await call('generate',approval);
  options.space=req.spaceId;
  await assert.rejects(other('generate',{...approval,...req,planId:copy.planId,maxTotalCredits:24}),/already_dispatched/);
  await assert.rejects(other('draft',{...draft,spaceId:options.space,requestId:'flow-copy-2',manifest}),/pending_request/);
  assert.equal((await call('status')).creditsCommitted,12);
});

test('separate Flow episodes can render concurrently without sharing a page, budget or result',async t=>{
  const {call,drive,episode,prepare,sync,draft,options,shot,write}=await fixture(t);
  const second=join(episode,'..','second');
  const original=shot.videoDirection.prompt;
  shot.videoDirection.prompt='Hold still in blue light. No voices. Lapping water.';
  write();
  fs.cpSync(episode,second,{recursive:true});
  shot.videoDirection.prompt=original;
  write();
  const approval=await prepare();
  assert.equal((await call('generate',approval)).phase,'processing');
  await assert.rejects(call('sync',sync),/pending_request/);
  const other=(action,body)=>flowSession({...body,episode:second,action},drive);
  const plan=await other('diff',scope);
  const fresh={...sync,manifest:plan.manifest};
  await assert.rejects(other('sync',fresh),/pending_request/);
  options.space=spaceId+1;
  await other('sync',{...fresh,spaceId:options.space});
  const req={requestId:'flow-second',spaceId:options.space};
  const d=await other('draft',{...draft,...req,manifest:plan.manifest});
  const send={...approval,...req,planId:d.planId};
  await assert.rejects(other('generate',send),/budget_exceeded/);
  assert.equal((await other('generate',{...send,maxTotalCredits:24})).phase,'processing');
  assert.equal((await other('observe',req)).phase,'candidate');
  options.space=spaceId;
  await assert.rejects(call('observe',request),/duplicate_result/);
  assert.equal((await call('status')).creditsCommitted,24);
});

// Two editors reach the same browser step together, so neither may be waiting for the other's.
const together=(drive,options,actions)=>{
  const waiting=new Map();
  return async(space,profile,job)=>{
    if(actions.includes(job.action))await new Promise((resolve,reject)=>{
      const other=waiting.get(job.action);
      if(other) {waiting.delete(job.action);other();resolve();return;}
      const late=setTimeout(()=>reject(new Error(job.action+' ran alone')),5000);
      waiting.set(job.action,()=>{clearTimeout(late);resolve();});
    });
    options.space=space;
    return drive(space,profile,job);
  };
};

test('two editors at the same browser step both keep their ledger rows and share one credit cap',async t=>{
  const {call,drive,episode,shot,write,sync,draft,options}=await fixture(t);
  const second=join(episode,'..','second'),original=shot.videoDirection.prompt;
  shot.videoDirection.prompt='Hold still in blue light. No voices. Lapping water.';
  write();
  fs.cpSync(episode,second,{recursive:true});
  shot.videoDirection.prompt=original;
  write();
  await call('sync',sync);
  const paired=together(drive,options,['draft']);
  const editor=(root,requestId,space)=>(action,body)=>flowSession({requestId,spaceId:space,...body,episode:root,action},paired);
  const a=editor(episode,'flow-a',spaceId),b=editor(second,'flow-b',spaceId+1);
  const other=await flowSession({...scope,episode:second,action:'diff'},drive);
  const [first,next]=await Promise.all([a('draft',{...draft,requestId:'flow-a'}),
    b('draft',{...draft,requestId:'flow-b',spaceId:spaceId+1,manifest:other.manifest})]);
  const send={confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12};
  const sent=await Promise.allSettled([a('generate',{...send,planId:first.planId}),b('generate',{...send,planId:next.planId})]);
  assert.deepEqual(sent.map(r=>r.status).sort(),['fulfilled','rejected']);
  assert.match(sent.find(r=>r.status==='rejected').reason.message,/budget_exceeded/);
  const {jobs}=JSON.parse(fs.readFileSync(join(episode,'../../.work/google-flow/session.json'),'utf8'));
  assert.deepEqual(Object.values(jobs).map(j=>j.phase).sort(),['draft','processing']);
});

async function threeShotBatch(t,fourth=false) {
  const {episode,call,drive,board,shot,writeOnly,review,options}=await fixture(t);
  const blue={prompt:'Hold still in blue light. No voices. Lapping water.'},cut={kind:'setup_cut',reason:'Read the water from another side.',keepCutReason:'The new side hides the first boat.'};
  const later=(id,beatKey,changes)=>{
    const next={...structuredClone(shot),id,boundaryBefore:cut,...changes};
    next.moments=next.moments.map(({id,visible,pictureNeed})=>({id,beatKey,visible:'On the '+beatKey+': '+visible,pictureNeed}));
    const beats=board.STRUCTURE.scenes[0].pictureBeats;
    beats.push({...beats[0],key:beatKey,opening:next.moments[0].visible});
    return withMomentGuides(next);
  };
  board.SCENES.push(later('s0002','shore',{videoDirection:blue}),later('s0003','bay'));
  if(fourth)board.SCENES.push(later('s0004','pier'));
  for(const card of board.SCENES)card.shot.directedFor=card.shot.intentKey=intentKey(card,board.STRUCTURE.scenes[0]);
  writeOnly();
  review();
  const entries=[];
  for(const {id:part} of board.SCENES) {
    const plan=await call('diff',{...scope,part});
    assert.deepEqual(plan.blockers,[]);
    entries.push({...scope,part,requestId:'flow-'+part,manifest:plan.manifest,maxCredits:12});
  }
  const batch={episode,action:'batch',spaceId,parallelSpaceIds:[spaceId+1],entries,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:12*entries.length};
  return {batch,call,drive,options,board,shot,writeOnly};
}

test('Flow opens four editors by default and observes each video in its original space after restart',async t=>{
  const {batch,drive,options}=await threeShotBatch(t,true);
  delete batch.parallelSpaceIds;
  let opened=0,clicks=0;
  const homes=new Set();
  const editor=async(space,profile,job)=>{
    if(job.action==='openEditor')return {spaceId:spaceId+(++opened)};
    options.space=space;
    if(job.action==='generate') {clicks++;homes.add(space);}
    return drive(space,profile,job);
  };
  const result=await flowSession({...batch,continueIndependent:true},editor);
  assert.equal(opened,3);
  assert.equal(clicks,4);
  assert.equal(homes.size,4);
  assert.deepEqual(result.pending.map(j=>j.spaceId).sort(),[...homes].sort());
  const seen=[];
  const next=await flowSession({...batch,continueIndependent:true},(space,profile,job)=>{
    assert.equal(job.action,'observe');
    seen.push(space);
    return {state:'processing'};
  });
  assert.deepEqual(seen.sort(),[...homes].sort());
  assert.deepEqual(result.pending,next.pending);
  assert.deepEqual(next.editorSpaceIds,result.editorSpaceIds);
});

test('independent Flow image plans fill four editors, reuse them and never resend an uncertain click',async t=>{
  const {episode,board,dir,writeOnly}=await fixture(t);
  const image={engine:'gemini-image',model:'gemini-nano-banana-3',imageSize:'2K'};
  setupProject(join(episode,'../..'),{image});
  fs.unlinkSync(join(episode,'.work/model-settings.json'));
  board.PRODUCTION={modelSettings:{models:{image}}};
  writeOnly();
  const directory=fs.realpathSync(join(episode,'../..'));
  const plans=Array.from({length:5},(_,i)=>planImage({directory,requestId:'still-'+i,
    assetId:'prop-'+i,operation:'edit',args:{prompt:'A blue boat '+i,aspectRatio:'1:1',imagePath:join(dir,'boat.png')}}));
  const batch={episode,spaceId,action:'image_batch',confirmDirect:true,rights:true,maxCredits:0,
    imageEntries:plans.map(p=>({directory,planId:p.id}))};
  const fail=()=>assert.fail('unexpected dispatch');
  await assert.rejects(flowSession({...batch,parallelism:5},fail));
  await assert.rejects(flowSession({...batch,maxCredits:1},fail));
  await assert.rejects(flowSession({...batch,imageEntries:[batch.imageEntries[0],batch.imageEntries[0]]},fail),/duplicate_batch/);
  const original=join(dir,'original.png');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=2048x2048','-frames:v','1','-threads','1',original]);
  const ref=randomUUID(),results=new Map(),entered=[];
  let opened=0,release;
  const ready=new Promise(resolve=>{release=resolve;});
  const editor=async(space,profile,job)=>{
    assert.equal(profile,'Test');
    if(job.action==='openEditor')return {spaceId:spaceId+(++opened)};
    if(job.action==='sync')return {items:[{id:ref,sha256:job.items[0].sha256,uploaded:!job.items[0].id}]};
    if(job.action==='image'){
      assert.equal(job.items[0].id,ref);
      assert.equal(job.model,'Nano Banana 3');
      assert.equal(job.tier,'2K');
      entered.push(space);
      if(entered.length===4)release();
      await ready;
      if(entered.length===5) {
        fs.unlinkSync(join(job.stop,'..','dispatch-'+job.handoff+'.sha256'));
        throw Error('flow_ego_unconfirmed');
      }
      const id=randomUUID();
      results.set(id,space);
      return {state:'candidate',id};
    }
    assert.equal(job.action,'imageDownload');
    assert.equal(results.get(job.id),space);
    fs.copyFileSync(original,job.file);
    return {id:job.id};
  };
  const result=await flowSession(batch,editor);
  assert.equal(opened,3);
  assert.equal(new Set(entered.slice(0,4)).size,4);
  assert.equal(entered.length,5);
  assert.equal(result.images.filter(j=>j.phase==='completed').length,4);
  const lost=result.images.find(j=>j.error);
  assert.equal(lost.error,'flow_ego_unconfirmed');
  assert.equal(lost.phase,'dispatching');
  const checkpoint=await flowSession({episode,action:'checkpoint'},fail);
  assert.deepEqual(checkpoint.pendingImages.map(i=>i.requestId),[lost.requestId]);
  const replay=await flowSession(batch,fail);
  assert.deepEqual(replay.images.map(i=>i.phase),result.images.map(i=>i.phase));
  const extra=planImage({directory,assetId:'poster',requestId:'poster-v1',operation:'text',
    args:{prompt:'A poster',aspectRatio:'1:1'}});
  const single={...batch,spaceId:33,imageEntries:[{planId:extra.id,directory}]};
  const candidate=randomUUID();
  const interrupted=await flowSession(single,async(space,profile,job)=>{
    if(job.action==='image')return {state:'candidate',id:candidate};
    assert.equal(job.action,'imageDownload');
    fs.copyFileSync(join(dir,'boat.png'),job.file);
    return {id:candidate};
  });
  assert.equal(interrupted.images[0].phase,'candidate');
  assert.match(interrupted.images[0].error,/image_resolution_mismatch/);
  assert.ok(!fs.existsSync(extra.outputFile));
  const retry=await flowSession(single,async(space,profile,job)=>{
    assert.equal(job.action,'imageDownload');
    assert.equal(job.id,candidate);
    throw Error('offline');
  });
  assert.equal(retry.images[0].error,'offline');
  const more=['east','west'].map(id=>planImage({directory,assetId:id,requestId:id+'-v1',operation:'text',
    args:{prompt:'A '+id+' view',aspectRatio:'1:1'}}));
  const serial={...batch,spaceId:56,parallelism:1,imageEntries:more.map(p=>({directory,planId:p.id}))};
  const before=await flowSession(serial,async()=>{throw Error('flow_wrong_space');});
  assert.equal(before.images[0].error,'flow_wrong_space');
  assert.equal(before.images[0].phase,'untouched');
  const firstId=randomUUID();
  const pause=await flowSession(serial,async(space,profile,job)=>{
    if(job.action==='image')return {state:'candidate',id:firstId};
    throw Error('download interrupted');
  });
  assert.deepEqual(pause.images.map(i=>i.phase),['candidate','untouched']);
  const calls=[];
  const done=await flowSession(serial,async(space,profile,job)=>{
    calls.push(job.action);
    if(job.action==='image')return {state:'candidate',id:randomUUID()};
    fs.copyFileSync(original,job.file);
    return {id:job.id};
  });
  assert.deepEqual(calls,['imageDownload','image','imageDownload']);
  assert.deepEqual(done.images.map(i=>i.phase),['completed','completed']);
  assert.deepEqual(replay.images[0].usedReferenceImages,[join(dir,'boat.png')]);
});

test('a batch renders in two editors at once, uploads one picture at a time and keeps each request in its own editor',async t=>{
  const {batch,call,drive,options}=await threeShotBatch(t);
  let uploading=0,finished=false;
  const ids=new Map(),homes=new Map(),spaces=new Set(),paired=together(drive,options,['generate']);
  const alone=async(space,profile,job)=>{options.space=space;return drive(space,profile,job);};
  const editor=async(space,profile,job)=>{
    if(job.action==='sync')assert.equal(++uploading,1);
    try {
      if(job.action==='generate') {spaces.add(space);ids.set(job.prompt,randomUUID());homes.set(job.prompt,space);}
      if(job.action==='observe')assert.equal(homes.get(job.prompt),space);
      if(job.action==='observe')return {state:'candidate',id:ids.get(job.prompt),promptMatches:true};
      const value=await (finished?alone:paired)(space,profile,job);
      return job.action==='download' ? {id:job.resultId} : value;
    } finally {if(job.action==='sync')uploading--;}
  };
  const run=()=>flowSession(batch,editor);
  const paused=await run();
  assert.deepEqual([paused.pending,...paused.alsoPending].map(j=>[j.requestId,j.phase]).sort(),
    [['flow-s0001','processing'],['flow-s0002','processing']]);
  assert.deepEqual(new Set([spaceId,spaceId+1]),spaces);
  finished=true;
  const next=await run();
  assert.deepEqual([next.completed.length,next.pending.requestId,next.alsoPending],[2,'flow-s0003',undefined]);
  assert.equal((await run()).completed.length,3);
  assert.equal((await call('status')).creditsCommitted,36);
});

test('independent batches isolate shot blockers and stop on a changed quote without retrying a charge',async t=>{
  const {batch,call,drive}=await threeShotBatch(t);
  delete batch.parallelSpaceIds;
  batch.parallelism=1; // Pin the serial stop-before-next-click case.
  const first=batch.entries[0], short=await call('diff',{...scope,seconds:3});
  Object.assign(first,{seconds:3,manifest:short.manifest});
  await assert.rejects(flowSession(batch,drive),/batch_manifest/);
  let clicks=0;
  const editor=(space,profile,job)=>job.action==='generate'
    ? (++clicks,{state:'not_sent',reason:'flow_quote_changed'}):drive(space,profile,job);
  const run=()=>flowSession({...batch,continueIndependent:true},editor);
  const result=await run();
  assert.deepEqual(result.failed.map(j=>[j.part,j.reason]),[['s0001','duration_too_short'],['s0002','flow_quote_changed']]);
  assert.deepEqual(result.untouched.map(j=>j.part),['s0003']);
  assert.deepEqual(await run(),result);
  assert.equal(clicks,1);
  assert.equal((await call('status')).creditsCommitted,0);
});

test('a delayed submission parks one editor while independent shots finish and checkpoint exposes only recovery details',async t=>{
  const {batch,call,drive,options}=await threeShotBatch(t);
  const submitted=[],held=spaceId+1,timeout=setTimeout;
  let observations=0;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>timeout(fn,ms===5000?0:ms,...args));
  const run=(waitSeconds=0)=>flowSession({...batch,continueIndependent:true,waitSeconds},async(space,profile,job)=>{
    options.space=space;
    if(job.action==='generate')submitted.push(space);
    if(job.action==='observe')observations++;
    if(job.action==='generate' || job.action==='observe')return space===held
      ? {state:'unknown',reason:'flow_submission_unconfirmed'}:{state:'candidate',id:randomUUID(),promptMatches:true};
    const value=await drive(space,profile,job);
    return job.action==='download'?{id:job.resultId}:value;
  });
  const result=await run(60);
  assert.equal(observations,1);
  assert.deepEqual(result.completed.map(j=>j.part),['s0001','s0003']);
  assert.deepEqual(result.pending.map(j=>[j.part,j.spaceId,j.action]),[['s0002',held,'observe']]);
  assert.deepEqual(await run(),result);
  assert.equal(observations,2);
  assert.equal(submitted.length,3);
  const parked=await flowSession({...batch,parallelSpaceIds:undefined,continueIndependent:true},()=>assert.fail('wrong editor'));
  assert.equal(parked.pending[0].requiresOriginalSpace,true);
  assert.equal(parked.pending[0].spaceId,held);
  const replay=await flowSession({...batch,parallelSpaceIds:undefined},()=>assert.fail('wrong editor'));
  assert.equal(replay.pending.spaceId,held);
  assert.equal(replay.completed.length,2);
  const file=join(batch.episode,'.work/video-routing/state.json');
  const state=JSON.parse(fs.readFileSync(file));
  const {requestId,selectionPlanId:planId}=result.completed[0];
  state.selectedTakes={one:{requestId,planId,sha256:state.jobs[requestId].result.sha256,shotIds:['s0001']}};
  fs.writeFileSync(file,JSON.stringify(state));
  await call('stop');
  const snapshot=await call('checkpoint');
  assert.equal(snapshot.stopped,true);
  assert.equal(snapshot.selectionVerified,false);
  assert.deepEqual(snapshot.runtime.stages,[]);
  assert.equal(typeof snapshot.runtime.restartRequired,'boolean');
  assert.deepEqual(snapshot.counts,{planned:3,selected:1,completed:1,pending:1});
  assert.deepEqual(snapshot.pending,result.pending);
  assert.deepEqual(snapshot.completed,result.completed.slice(1));
  assert.doesNotMatch(JSON.stringify(snapshot),/prompt|signedPlan|Hold still/);
  fs.unlinkSync(join(batch.episode,'storyboard/scenes.js'));
  assert.deepEqual((await call('checkpoint')).pending,snapshot.pending);
  for (const damagedFile of ['{','null',... [[],['s0002']].map(shotIds=>JSON.stringify({
    ...state,selectedTakes:{one:{...state.selectedTakes.one,shotIds}},
  }))]) {
    fs.writeFileSync(file,damagedFile);
    const damaged=await call('checkpoint');
    assert.deepEqual(damaged.pending,snapshot.pending);
    assert.equal(damaged.selectionIssue,'flow_selection_unavailable');
    assert.equal(damaged.counts.selected,null);
    assert.equal(damaged.completed.length,2);
  }
});

test('Flow enforces ready camera review on new shot sync, draft, generate and batch while keeping sheet registration and paid recovery intact',async t=>{
  const {episode,dir,call,shot,board,writeOnly,review,prepare,sync,draft,calls,resultId}=await fixture(t);

  // 1. Editing direction without re-reviewing makes the camera review stale and blocks diff/sync/draft/batch.
  shot.shot.angle='high';
  writeOnly();
  const stale=await call('diff',scope);
  assert.ok(stale.blockers.includes('camera_review_required'));
  assert.equal(stale.cameraReviews[0].status,'stale');
  await assert.rejects(call('sync',{...scope,spaceId,rights:true,manifest:stale.manifest,images:stale.items.map(i=>i.sha256)}),/camera_review_required/);
  await assert.rejects(call('draft',{...scope,...request,rights:true,manifest:stale.manifest}),/camera_review_required/);
  await assert.rejects(call('batch',{spaceId,rights:true,maxTotalCredits:12,confirmCharge:true,confirmDirect:true,
    entries:[{...scope,requestId,manifest:stale.manifest,maxCredits:12}]}),/batch_manifest/);

  // 2. Character sheet registration (sync {sheets:true}) remains exempt from scene camera review.
  const charDir=join(dir,'../../../assets/characters/mina');
  fs.mkdirSync(charDir,{recursive:true});
  fs.writeFileSync(join(charDir,'identity.md'),'# Mina');
  fs.copyFileSync(join(dir,'boat.png'),join(charDir,'face.png'));
  fs.writeFileSync(join(charDir,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  board.SB_DOC={characters:[{id:'mina'}]};
  writeOnly();
  const sheets=await call('sheets');
  assert.equal(sheets.pendingCharacters.includes('mina'),true);
  const syncedSheets=await call('sync',{spaceId,sheets:true,manifest:sheets.manifest,rights:true,images:[sheets.items[0].sha256]});
  assert.equal(syncedSheets.items.length,1);
  // Restore clean board without unregistered character for video submission tests.
  delete board.SB_DOC;
  fs.rmSync(join(dir,'cast.json'));
  shot.shot.angle='eye';
  writeOnly();
  review('ready');

  // 3. Revoking review between draft and generate blocks generate with zero remote generate calls.
  const readyPlan=await call('diff',scope);
  assert.deepEqual(readyPlan.blockers,[]);
  const approval=await prepare();
  review('needs_changes');
  await assert.rejects(call('generate',approval),/camera_review_required/);
  assert.equal(calls.includes('generate'),false);

  // 4. Revise & re-approve, draft/submit, then delete/corrupt the camera review receipt — observe & download STILL recover cleanly!
  shot.shot.angle='high';
  // A local preview stays out of both the submitted and recovered input lists.
  shot.videoDirection.motionReferencePaths=['previz/shot.mp4'];
  writeOnly();
  review('ready','Set an elevated angle and restored approved camera review.');
  const revisedPlan=await call('diff',scope);
  assert.deepEqual(revisedPlan.blockers,[]);
  const r2={spaceId,requestId:'flow-recovered'};
  await call('sync',{...scope,spaceId,rights:true,manifest:revisedPlan.manifest,images:revisedPlan.items.map(i=>i.sha256)});
  const job2=await call('draft',{...scope,...r2,rights:true,manifest:revisedPlan.manifest});
  await call('generate',{...r2,planId:job2.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12});
  const receiptPath=join(episode,'.work/scene-camera-reviews/1.json');
  fs.unlinkSync(receiptPath);
  const observed=await call('observe',r2);
  assert.equal(observed.phase,'candidate');
  assert.equal(observed.resultId,resultId);
  fs.writeFileSync(receiptPath,'{corrupt');
  const downloaded=await call('download',{...r2,resultId});
  assert.equal(downloaded.phase,'completed');

  // 5. P1-1: no_video / stills_only shot assets cannot bypass shot sync.
  board.PRODUCTION={mode:'stills_only'};
  writeOnly();
  const noVid=await call('diff',scope);
  assert.ok(noVid.blockers.includes('no_video'));
  await assert.rejects(call('sync',{...scope,spaceId,rights:true,manifest:noVid.manifest,images:noVid.items.map(i=>i.sha256)}),/no_video/);
});

test('a lost Flow preview is not recreated and never replaces a sheet',async t=>{
  const {episode,dir,call,board,write,options,calls}=await fixture(t);
  const folder=join(episode,'../../assets/characters/narrator');
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(join(folder,'identity.md'),'# Speaker');
  const cast={characters:[{id:'narrator',voiceOnly:true}]};
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify(cast));
  board.SB_DOC=cast;
  write();
  const voice={operation:'create',preset:'Kore',voiceName:'Nora',direction:'Soft and friendly',
    sampleText:'What a morning!',language:'en',confirmCreate:true,rights:true,requestId:'voice-one'};
  const input={spaceId,owner:'narrator',revision:(await call('sheets')).voiceStatus[0].revision,voice};
  options.lost=true;
  await assert.rejects(call('voice',input),/interrupted/);
  await assert.rejects(call('voice',input),/request_used/);
  assert.equal(calls.filter(action=>action==='voice').length,1);
  assert.equal(fs.existsSync(join(folder,'voice.wav')),false);
  assert.equal(fs.existsSync(join(dir,'flow-voices.json')),false);
});

test('a visible speaker uses the active character and refuses stale bindings and corrupt previews',async t=>{
  const {episode,dir,call,shot,board,write,options}=await fixture(t);
  const owner='mina',folder=join(episode,'../../assets/characters',owner);
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(join(folder,'identity.md'),'# Mina');
  fs.copyFileSync(join(dir,'boat.png'),join(folder,'face.png'));
  fs.writeFileSync(join(folder,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:owner}]}));
  board.SB_DOC={characters:[{id:owner}]};
  shot.visual.character=[owner];
  shot.narration=[{speaker:owner,delivery:'on_screen',tts:'Hello.'}];
  shot.videoDirection.prompt='Mina speaks with {mina.voice}: "Hello."';
  write();
  const sheets=await call('sheets'),face=sheets.requiredCharacters[0].face;
  await call('sync',{spaceId,sheets:true,manifest:sheets.manifest,images:[face],rights:true});
  const actor=await call('character',{spaceId,manifest:sheets.manifest,rights:true,owner,face,name:'Mina'});
  const sample=pcmToWav(Buffer.alloc(288000,15),24000,1);
  const metadata={voiceName:'Mina B',flowAudioId:randomUUID(),audioSha256:createHash('sha256').update(sample).digest('hex'),
    sampleText:'Hello.',direction:'Clear.'};
  const row=async()=>(await call('sheets')).voiceStatus[0];
  const {voiceName,flowAudioId,audioSha256}=metadata;
  const voice={operation:'attach',voiceName,flowAudioId,audioSha256,language:'en',rights:true,confirmAttach:true};
  const sync=async()=>call('voice',{spaceId,owner,revision:(await row()).revision,voice});
  options.preview={metadata,sample:sample.subarray(0,500)};
  await assert.rejects(sync(),/sample_changed/);
  options.preview={metadata,sample};
  assert.equal((await sync()).characterId,actor.id);
  const settings={...scope,mode:'ingredients'};
  // Even a verified voice and the correct script cannot replace the line's performance.
  const scan=await call('preflight',{checks:[settings]});
  assert.equal(scan.blocked,1);
  assert.deepEqual(scan.checks[0].blockers.map(i=>scan.issues[i]),['shot_acting_required']);
  const blocked=await call('diff',settings);
  await assert.rejects(call('draft',{...settings,...request,rights:true,compositionGuide:true,manifest:blocked.manifest}),/shot_acting_required/);
  shot.narration[0].acting={direction:'Start low and lift the last syllable.'};
  write();
  const diff=await call('diff',settings);
  assert.deepEqual(diff.blockers,[]);
  assert.ok(diff.prompt.includes('1 / mina / on_screen / '+shot.narration[0].acting.direction));
  assert.deepEqual(diff.voiceLinks,[{owner,id:flowAudioId,sha256:audioSha256,name:voiceName,characterId:actor.id,standalone:false}]);
  const withStills={...settings,voiceWithImages:true,seconds:8};
  const direct=await call('diff',withStills);
  assert.deepEqual(direct.blockers,[]);
  assert.equal(direct.settings.model,'Omni 1.2 Flash');
  assert.deepEqual(direct.characters,[]);
  assert.equal(direct.voiceLinks[0].linkedActor.id,actor.id);
  assert.equal(direct.voiceLinks[0].id,flowAudioId);
  assert.equal(direct.voiceLinks[0].standalone,true);
  assert.equal(direct.prompt.split('"Hello."').length,2);
  assert.notEqual(direct.manifest,diff.manifest);
  const saved=shot.videoDirection.prompt;
  shot.narration.push({...shot.narration[0],tts:'Again.'});
  shot.videoDirection.prompt=saved+'\nMina speaks with {mina.voice}: "Again."';
  write();
  const repeated=await call('diff',settings);
  assert.deepEqual(repeated.blockers,[]);
  assert.ok(repeated.prompt.includes('2 / mina / on_screen / '+shot.narration[1].acting.direction));
  assert.equal(repeated.prompt.split(shot.narration[0].acting.direction).length,3);
  shot.narration.pop();
  shot.videoDirection.prompt='Mina says: "Hello."';
  write();
  const withSound=await call('diff',withStills);
  assert.deepEqual(withSound.blockers,[]);
  assert.ok(withSound.prompt.includes(shot.sound.diegetic));
  assert.equal(withSound.prompt.split('"Hello."').length,2);
  shot.videoDirection.prompt=saved;
  write();
  const explicit={...withStills,model:'Veo 3.1 - Lite [Lower Priority]'};
  assert.deepEqual((await call('diff',explicit)).blockers,[]);
  assert.ok((await call('diff',{...explicit,seconds:6})).blockers.includes('veo_lite_voice_unsupported'));
  assert.ok((await call('diff',{...explicit,mode:'frames'})).blockers.includes('single_visible_speaker_required'));
  // A signed request keeps its own copy, so an unsettled one no longer holds up its speaker.
  await call('sync',{...settings,spaceId,rights:true,manifest:diff.manifest,images:diff.items.map(i=>i.sha256)});
  const {planId}=await call('draft',{...settings,...request,rights:true,compositionGuide:true,manifest:diff.manifest});
  await call('generate',{...request,planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12});
  options.space=spaceId+1;
  const relink=async(changes={})=>call('voice',{spaceId:options.space,owner,revision:(await row()).revision,voice:{...voice,...changes}});
  await relink();
  await assert.rejects(relink({flowAudioId:randomUUID(),confirmReplace:true}),/voice_pending_request/);
  const ledger=join(episode,'../../.work/google-flow/session.json'),state=JSON.parse(fs.readFileSync(ledger));
  delete state.jobs[requestId].signedPlan;
  fs.writeFileSync(ledger,JSON.stringify(state));
  await assert.rejects(relink(),/voice_pending_request/);
  const path=join(dir,'flow-voices.json'),pins=JSON.parse(fs.readFileSync(path));
  for(const [key,field,status] of [['characterId',randomUUID(),'variant_changed'],['project',randomUUID(),'stale'],['account','b'.repeat(64),'stale']]){
    fs.writeFileSync(path,JSON.stringify({mina:{...pins.mina,[key]:field}}));
    assert.equal((await row()).status,status);
    assert.ok((await call('diff',settings)).blockers.length);
  }
});

test('an invalid old framing label blocks dispatch but its signed Flow job can still finish',async t=>{
  const {episode,call,shot,board,write,prepare,calls,resultId}=await fixture(t);
  const {settings}=await call('diff',scope);
  await call('generate',await prepare());
  shot.shot.depth={mode:'shallow',focus:'민혁 미디엄'};
  board.STORY.language='ko';
  write();
  const current=await call('diff',scope);
  assert.ok(current.blockers.includes('shot_depth_invalid'));
  assert.doesNotMatch(current.prompt,/only 민혁 미디엄/);
  const file=join(episode,'../../.work/google-flow/session.json');
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  const job=state.jobs[requestId];
  // Frozen with the 0.136.13 compiler, before the target check or wording change.
  const source='f87efa7d9dbfb0d71a10246ec275201d1aefadaf38aedad9695f2a5df57e77b1';
  const text=['The camera holds a static frame.','Hold still. No voices. Lapping water.',
    'Close-up, the face and the top of the shoulders, crown lightly cropped, at eye level.',
    'Shallow depth of field: only 민혁 미디엄 is sharp, everything nearer and farther falls softly out of focus.',
    'Keep one uninterrupted shot. Follow these states in order without cuts: Open on Start One boat rests on water. Then It glides to the right. Then A ripple reaches the shore.'].join('\n');
  const manifest=routingHash({root:episode,binding:state.binding,settings,source,text});
  job.source.manifest=job.manifest=manifest;
  delete job.signedPlan;delete job.planSha256; // drafted before plans were kept
  const {phase,planId,...signed}=job;
  job.planId=routingHash(signed);
  fs.writeFileSync(file,JSON.stringify(state));
  assert.equal((await call('observe',request)).phase,'candidate');
  assert.equal((await call('download',{...request,resultId})).phase,'completed');
  assert.equal(calls.filter(c=>c==='generate').length,1);
});

test('speech cue indexing keeps the native line verbatim and leaves repeated cues ambiguous',async()=>{
  const {indexSpeechCues}=await import('../dist/flow-session.js');
  const line='하나 둘 하나 셋이에요.';
  const text='Finish gently on 요. Hold until the word 둘. On the word 하나 pause. '+line;
  assert.equal(indexSpeechCues(text,line),'Finish gently on the final syllable. Hold until spoken word number 2 of the line. On the word 하나 pause. '+line);
  assert.equal(indexSpeechCues(text+line,line),text+line);
});

test('saved Veo 3.1 Lite Flow default applies hybrid routing and validates explicit overrides',async t=>{
  const {episode,call,shot,write}=await fixture(t);
  const workspace=join(episode,'../..');
  fs.mkdirSync(join(workspace,'.social-flow'),{recursive:true});
  fs.writeFileSync(join(workspace,'.social-flow/models.json'),JSON.stringify({
    version:1,workspace,updatedAt:'2026-12-25T00:00:00.000Z',request:'hybrid Flow default',
    models:{video:{engine:'host',host:'google-flow',model:'Veo 3.1 - Lite [Lower Priority]',resolution:'720p'},
      image:{engine:'host',host:'ego-browser',model:'host-managed',quality:'2K'},speech:{engine:'none'},music:{engine:'none'}},
  }));
  // Silent 4/6/8s at 720p picks the 0-credit Veo 3.1 Lite [Lower Priority] model.
  for(const seconds of [4,6,8]){
    const d=await call('diff',{...scope,seconds,resolution:'720p'});
    assert.equal(d.settings.model,'Veo 3.1 - Lite [Lower Priority]');
    assert.deepEqual(d.blockers,[]);
  }
  // Other durations or 360p fall back automatically to Omni 1.2 Flash.
  assert.equal((await call('diff',{...scope,seconds:5,resolution:'720p'})).settings.model,'Omni 1.2 Flash');
  assert.equal((await call('diff',{...scope,seconds:10,resolution:'720p'})).settings.model,'Omni 1.2 Flash');
  assert.equal((await call('diff',{...scope,seconds:4,resolution:'360p'})).settings.model,'Omni 1.2 Flash');
  // Explicit Veo 3.1 Lite override blocks unsupported duration and resolution.
  assert.ok((await call('diff',{...scope,seconds:5,model:'Veo 3.1 - Lite [Lower Priority]'})).blockers.includes('veo_lite_duration_unsupported'));
  assert.ok((await call('diff',{...scope,seconds:4,resolution:'360p',model:'Veo 3.1 - Lite [Lower Priority]'})).blockers.includes('veo_lite_resolution_unsupported'));
  // Spoken shots fall back automatically to Omni 1.2 Flash and block explicit Veo 3.1 Lite override.
  shot.narration=[{speaker:'mina',delivery:'dialogue',tts:'Hello.'}];
  write();
  assert.equal((await call('diff',{...scope,mode:'ingredients',seconds:4})).settings.model,'Omni 1.2 Flash');
  assert.ok((await call('diff',{...scope,mode:'ingredients',seconds:4,model:'Veo 3.1 - Lite [Lower Priority]'})).blockers.includes('veo_lite_voice_unsupported'));
});

test('Flow allows four or more visible cast by prioritizing up to three chips and carrying the rest on Image 1',async t=>{
  const {episode,dir,call,board,shot,write,options}=await fixture(t);
  const tts={language:'en',engine:'elevenlabs',model:'eleven_v4'};
  const names=['alice','bob','carol','dave','eve'];
  const colors=['red','green','blue','yellow','cyan'];
  const faceSha=new Map(),voiceSha=new Map();
  const cast=[],people=[];
  for(const [i,id] of names.entries()) {
    const folder=join(episode,'../../assets/characters',id);
    fs.mkdirSync(folder,{recursive:true});
    fs.writeFileSync(join(folder,'identity.md'),'# '+id);
    const facePath=join(folder,'face.png');
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=c=${colors[i]}:s=16x16`,'-frames:v','1',facePath]);
    faceSha.set(id,createHash('sha256').update(fs.readFileSync(facePath)).digest('hex'));
    fs.writeFileSync(join(folder,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
    const wav=pcmToWav(Buffer.alloc(48000,10+i),24000,1);
    fs.writeFileSync(join(folder,'voice.wav'),wav);
    const sampleSha256=createHash('sha256').update(wav).digest('hex');
    voiceSha.set(id,{wav,sampleSha256});
    cast.push({id});
    people.push({id,tts,voiceReference:{path:`../../../assets/characters/${id}/voice.wav`,sha256:sampleSha256,tts}});
  }
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:cast}));
  board.SB_DOC={characters:people};
  board.STRUCTURE.scenes[0].speakers=['dave','carol'];
  shot.visual={...shot.visual,character:['alice','bob','carol','dave'],bystanders:['eve']};
  shot.narration=[
    {speaker:'dave',delivery:'on_screen',tts:'Hold on.',acting:{direction:'Slow and low.'}},
    {speaker:'carol',delivery:'on_screen',tts:'Watch out.',acting:{direction:'Shout sharply.'}},
  ];
  shot.videoDirection.prompt='bob ({bob.face}) waits by the rail. eve ({eve.face}) stands nearby. dave speaks with {dave.voice}: "Hold on." carol speaks with {carol.voice}: "Watch out."';
  write();
  const sheets=await call('sheets');
  await call('sync',{spaceId,sheets:true,manifest:sheets.manifest,images:[...faceSha.values()],rights:true});
  for(const id of names)
    await call('character',{spaceId,manifest:sheets.manifest,rights:true,owner:id,face:faceSha.get(id),name:id[0].toUpperCase()+id.slice(1)});
  for(const id of ['dave','carol']) {
    const status=(await call('sheets')).voiceStatus.find(v=>v.owner===id);
    const {wav,sampleSha256}=voiceSha.get(id);
    const flowAudioId=randomUUID(),voiceName=id[0].toUpperCase()+id.slice(1)+' Voice';
    options.preview={sample:wav,metadata:{voiceName,flowAudioId,audioSha256:sampleSha256,sampleText:'Sample.',direction:'Steady.'}};
    await call('voice',{spaceId,owner:id,revision:status.revision,voice:{operation:'sync',voiceName,flowAudioId,audioSha256:sampleSha256,language:'en',rights:true}});
  }
  const crowded=await call('diff',{...scope,mode:'ingredients'});
  assert.deepEqual(crowded.blockers,[]);
  assert.match(crowded.prompt,/1 \/ dave \/ on_screen \/ Slow and low\.\n2 \/ carol \/ on_screen \/ Shout sharply\./);
  assert.deepEqual(crowded.visibleOwners,['alice','bob','carol','dave','eve']);
  assert.deepEqual(crowded.characters.map(c=>c.owner),['dave','carol','alice']);
  assert.deepEqual(crowded.openingOnlyOwners,['bob','eve']);
  assert.deepEqual(crowded.voiceLinks.map(v=>[v.owner,v.standalone]),[['carol',false],['dave',false]]);
  assert.match(crowded.prompt,/Preserve additional visible cast from Image 1: bob, eve\./);
  assert.match(crowded.prompt,/bob \(bob\) waits by the rail\. eve \(eve\) stands nearby\./);

  // Four visible speakers in a single shot still exceed Flow's three-character chip cap.
  shot.narration=[
    {speaker:'alice',delivery:'on_screen',tts:'One.'},
    {speaker:'bob',delivery:'on_screen',tts:'Two.'},
    {speaker:'carol',delivery:'on_screen',tts:'Three.'},
    {speaker:'dave',delivery:'on_screen',tts:'Four.'},
  ];
  shot.videoDirection.prompt='{alice.voice}: "One." {bob.voice}: "Two." {carol.voice}: "Three." {dave.voice}: "Four."';
  write();
  const fourSpeakers=await call('diff',{...scope,mode:'ingredients'});
  assert.ok(fourSpeakers.blockers.includes('character_limit_exceeded'));
});

test('one preflight preserves diff manifests, isolates missing units and never opens the editor',async t=>{
  const {call,calls,dir,shot,writeOnly}=await fixture(t);
  const direct=await call('diff',scope);
  const before=fs.readdirSync(dir,{recursive:true}),network=calls.length;
  const checks=[scope,{sceneNo:2,part:'s0999'},{...scope,resolution:'360p'}];
  const scan=await call('preflight',{checks});
  assert.equal(scan.executable,false);
  assert.equal(scan.blocked,2);
  assert.equal(scan.batchBlocked,true);
  assert.equal(scan.checks[0].manifest,direct.manifest);
  assert.deepEqual(scan.checks[0].blockers,[]);
  assert.match(scan.issues[scan.checks[1].blockers[0]],/flow_unit_unknown/);
  assert.ok(scan.checks[2].blockers.some(i=>scan.issues[i]==='duplicate_shot'));
  assert.ok(!JSON.stringify(scan).includes('evidenceGuard'));
  assert.ok(!('review' in scan.checks[0]));
  const audit=await call('preflight',{checks:[scope],includeReview:true});
  assert.equal(audit.batchBlocked,false);
  const {evidenceGuard,boardSha256,blockers,manifest,shotIds,...review}=direct;
  assert.deepEqual(audit.checks[0].review,review);
  assert.equal(audit.boardSha256,boardSha256);
  assert.deepEqual(fs.readdirSync(dir,{recursive:true}),before);
  const ingredients=await call('preflight',{checks:[{...scope,mode:'ingredients'}]});
  assert.equal(ingredients.checks[0].requiresCompositionGuide,true);
  await call('stop');
  const stopped=await call('preflight',{checks:[scope]});
  assert.equal(stopped.blocked,0);
  assert.equal(stopped.batchBlocked,true);
  assert.equal(stopped.issues[stopped.batchBlockers[0]],'flow_stopped');
  await call('resume',{confirmProject:true});
  await assert.rejects(call('preflight',{checks:[{...scope,confirmCharge:true}]}));
  assert.equal(calls.length,network);
  shot.shot.angle='high';
  writeOnly();
  const changed=await call('preflight',{checks:[scope,scope]});
  assert.ok(changed.checks[1].blockers.some(i=>changed.issues[i]==='duplicate_shot'));
  assert.notEqual(changed.checks[0].manifest,direct.manifest);
  assert.ok(changed.issues.includes('camera_review_required'));
  assert.equal(calls.length,network);
});

test('an explicit full-length range can only admit the same requested duration',async t=>{
  const {call,shot,write}=await fixture(t);
  shot.duration=12;
  shot.edit={in:0,out:12};
  write();
  const take=await call('diff',{...scope,seconds:12});
  assert.deepEqual(take.blockers,[]);
  for (const seconds of [10,15]) {
    const mismatch=await call('preflight',{checks:[{...scope,seconds}]});
    assert.ok(mismatch.issues.includes('pilot_edit_unsupported'));
  }
});

test('an expired draft is reported even when its original editor is absent',async t=>{
  const {batch,call}=await threeShotBatch(t);
  const {maxCredits,...draft}=batch.entries[0];
  const plan=await call('diff',scope);
  await call('sync',{...scope,spaceId,manifest:plan.manifest,images:plan.items.map(i=>i.sha256),rights:true});
  const saved=await call('draft',{...draft,spaceId,rights:true});
  await assert.rejects(call('generate',{spaceId:spaceId+1,requestId:draft.requestId,planId:saved.planId,
    confirmDirect:true,confirmCharge:true,maxCredits,maxTotalCredits:36}),/original_space_required/);
  const previous=join(batch.episode,'storyboard/scenes.js');
  const source=fs.readFileSync(previous);
  fs.appendFileSync(previous,'\n// New board revision in another editor.\n');
  const absent=await flowSession({...batch,spaceId:spaceId+1,parallelSpaceIds:undefined,entries:batch.entries.slice(0,1),
    continueIndependent:true},()=>assert.fail('never move a draft to another editor'));
  assert.equal(absent.pending[0].requiresOriginalSpace,true);
  assert.equal(absent.pending[0].action,'status');
  fs.writeFileSync(previous,source);
  t.mock.method(Date,'now',()=>saved.expiresAt+1);
  for (const editor of [spaceId,spaceId+1]) {
    await assert.rejects(flowSession({...batch,spaceId:editor,parallelSpaceIds:undefined,entries:batch.entries.slice(0,1)},
      ()=>assert.fail('an expired draft cannot recover in either editor')),/flow_approval_expired/);
  }
  const expired=await flowSession({...batch,spaceId:spaceId+1,parallelSpaceIds:undefined,entries:batch.entries.slice(0,1),
    continueIndependent:true},()=>assert.fail('expired draft must stay offline'));
  assert.deepEqual(expired.pending,[]);
  assert.deepEqual(expired.failed.map(r=>[r.requestId,r.reason]),[[draft.requestId,'flow_approval_expired']]);
});

test('closing an uncertain charge keeps the global stop on replay even after a fresh entry',async t=>{
  const {batch,call,drive}=await threeShotBatch(t);
  delete batch.parallelSpaceIds;
  const first=await flowSession({...batch,entries:batch.entries.slice(0,1)},(space,profile,job)=>
    job.action==='generate'?{state:'unknown',reason:'flow_project_mismatch'}:drive(space,profile,job));
  const {requestId,planId}=first.pending;
  await call('close',{requestId,planId,confirmFullCharge:true});
  for(const entries of [batch.entries,[...batch.entries].reverse()]) {
    await assert.rejects(flowSession({...batch,entries},()=>assert.fail('a stopped batch cannot reach the editor')),
      /flow_batch_settled_request: flow-s0001 flow_project_mismatch/);
  }
  const replay=await flowSession({...batch,entries:[...batch.entries].reverse(),continueIndependent:true},
    ()=>assert.fail('a shared uncertainty must stop new editor actions'));
  assert.equal(replay.failed[0].reason,'flow_project_mismatch');
  assert.equal(replay.untouched.length,2);
  assert.equal((await call('status')).creditsCommitted,12);
});

test('a renamed beat cannot spend an eleventh attempt while the tenth is still rendering',async t=>{
  const {batch,call,drive}=await threeShotBatch(t);
  const journal=join(batch.episode,'../../.work/google-flow/session.json');
  const state=JSON.parse(fs.readFileSync(journal));
  const add=(i,phase)=>state.jobs['flow-prior-'+i]={
    episode:batch.episode,phase,requestId:'flow-prior-'+i,source:{spaceId:21,sceneNo:1,part:'s0099'},
    proof:{credits:1},resultKey:hex,attempt:{sceneNo:1,part:'s0099',shotIds:['s0099'],sourceShotIds:['s0099'],sourceBeatKeys:['boat']},
  };
  for(let i=1;i<10;i++)add(i,'closed');
  add(10,'processing');
  fs.writeFileSync(journal,JSON.stringify(state));
  const calls=[];
  const editor=(space,profile,job)=>{calls.push(job.action);return drive(space,profile,job);};
  const run=()=>flowSession({...batch,entries:batch.entries.slice(0,1),parallelSpaceIds:undefined,
    continueIndependent:true,maxTotalCredits:100},editor);
  const pending=await run();
  assert.deepEqual(calls,[]);
  assert.equal(pending.failed[0].reason,'flow_pending_request');
  add(10,'closed');
  fs.writeFileSync(journal,JSON.stringify(state));
  const result=await flowSession({...batch,entries:batch.entries.slice(0,2),parallelSpaceIds:undefined,
    continueIndependent:true,maxTotalCredits:100},editor);
  assert.equal(result.failed[0].reason,'flow_attempt_limit');
  assert.equal(result.pending[0].part,'s0002');
  assert.equal(calls.filter(c=>c==='draft').length,1);
  const limited=await call('preflight',{checks:[scope]});
  assert.ok(limited.issues.includes('flow_attempt_limit'));
  const extended=await call('preflight',{checks:[scope],approvedAttemptLimit:20});
  assert.ok(!extended.issues.includes('flow_attempt_limit'));
});

test('an impossible required frame parks only its own entry in an independent batch',async t=>{
  const {batch,call,drive,board,shot,writeOnly}=await threeShotBatch(t);
  delete batch.parallelSpaceIds;
  batch.entries.pop();
  const visible='Her hands tighten.';
  Object.assign(shot.moments[0],{visible,requiresRead:true,readWindow:{start:0.2,end:1}});
  const scene=board.STRUCTURE.scenes[0];
  scene.pictureBeats[0].opening=visible;
  shot.visual.camera={view:{subject:'The boat',subjectType:'detail',mode:'front',crop:'Only the boat fills the screen.',reason:'Show the hull.'}};
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  Object.assign(shot,withMomentGuides(shot));
  writeOnly();
  const loaded=readBoard(join(batch.episode,'storyboard','scenes.js')).win;
  const packet=cameraReviewPacket(batch.episode,loaded,1,undefined,'s0002');
  recordSceneCameraReview(batch.episode,loaded,1,packet.revision,attended({
    reviewer:'Independent QA',independent:true,verdict:'ready',
    assessments:[{shotIds:['s0002'],observation:'The shore and boat are visible.',alternative:'Widen to the bay.',reason:'The shore establishes the route.'}],
  }),undefined,'s0002');
  for(const entry of batch.entries) {
    const plan=await call('diff',{...scope,part:entry.part});
    if(entry.part==='s0001')assert.ok(plan.blockers.includes('moment_coverage_conflict'),plan.blockers.join(','));
    else assert.deepEqual(plan.blockers,[]);
    entry.manifest=plan.manifest;
  }
  const result=await flowSession({...batch,continueIndependent:true},drive);
  assert.deepEqual(result.failed.map(f=>f.part),['s0001']);
  assert.match(result.failed[0].reason,/moment_coverage_conflict/);
  assert.deepEqual(result.pending.map(job=>job.requestId),['flow-s0002']);
});

test('confirmed commerce parity gates new Flow sync, draft and generate without changing manifests or blocking submitted job recovery',async t=>{
  const {episode,dir,call,board,shot,write,resultId}=await fixture(t);
  const {manageCommerceParity}=await import('../dist/commerce-parity.js');
  const channel=join(episode,'../..');
  const propDir=join(channel,'assets','props','gift-bag');
  fs.mkdirSync(propDir,{recursive:true});
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=red:s=16x16','-frames:v','1',join(dir,'bag.png')]);
  const bagBytes=fs.readFileSync(join(dir,'bag.png'));
  const bagSha=createHash('sha256').update(bagBytes).digest('hex');
  fs.writeFileSync(join(propDir,'listing.png'),bagBytes);
  fs.writeFileSync(join(propDir,'product.json'),JSON.stringify({
    id:'gift-bag',
    parity:{
      variant:'Black pebble leatherette with gold turn-lock',
      photos:[{file:'listing.png',sha256:bagSha,view:'front'}],
      invariants:[{id:'clasp',expect:'Gold turn-lock clasp at centre flap',required:true}],
    },
  }));
  Object.assign(shot.moments[0],{requiresRead:true,readWindow:{start:0.2,end:1.5}});
  shot.visual.props=['gift-bag'];
  board.SB_DOC={props:[{id:'gift-bag',imageUrl:'bag.png',research:research(dir,'Black mini bag with gold turn-lock.')}]};
  write();

  const settings={...scope,openingContains:[bagSha]};
  const sheets=await call('sheets');
  await call('sync',{spaceId,manifest:sheets.manifest,sheets:true,images:[bagSha],rights:true});

  const beforeDiff=await call('diff',settings);
  assert.deepEqual(beforeDiff.blockers,[]);
  await call('sync',{spaceId,...settings,rights:true,manifest:beforeDiff.manifest,images:beforeDiff.items.map(i=>i.sha256)});

  // 1. Draft before commerce.json is confirmed; confirming commerce.json blocks generate before credits are spent
  const preDraft=await call('draft',{...settings,spaceId,requestId:'flow-predraft',rights:true,manifest:beforeDiff.manifest});
  const commerceFile=join(dir,'commerce.json');
  const confirmedPayload=JSON.stringify({
    version:1,status:'confirmed',
    products:[{propId:'gift-bag',reads:[{shotId:'s0001',momentId:'m0'}]}],
  });
  fs.writeFileSync(commerceFile,confirmedPayload);

  const gatedDiff=await call('diff',settings);
  assert.equal(gatedDiff.manifest,beforeDiff.manifest);
  assert.ok(gatedDiff.blockers.includes('commerce_parity_required: s0001'),gatedDiff.blockers.join(', '));
  assert.ok(gatedDiff.promptGuidance?.commerce?.some(c=>c.code==='commerce_sheet_not_sent'));
  await assert.rejects(call('generate',{spaceId,requestId:'flow-predraft',planId:preDraft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24}),/commerce_parity_required/);

  // 2. If a job was already dispatched before confirmation, observe and download stay unblocked after confirmation
  fs.unlinkSync(commerceFile);
  await call('generate',{spaceId,requestId:'flow-predraft',planId:preDraft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24});
  fs.writeFileSync(commerceFile,confirmedPayload);
  const observed=await call('observe',{spaceId,requestId:'flow-predraft'});
  assert.equal(observed.phase,'candidate');
  const downloaded=await call('download',{spaceId,requestId:'flow-predraft',resultId});
  assert.equal(downloaded.phase,'completed');

  // 3. New sync and draft remain blocked until the submitted still passes commerce_parity review
  await assert.rejects(call('sync',{spaceId,...settings,rights:true,manifest:gatedDiff.manifest,images:gatedDiff.items.map(i=>i.sha256)}),/commerce_parity_required/);
  await assert.rejects(call('draft',{...settings,spaceId,requestId:'flow-after',rights:true,manifest:gatedDiff.manifest}),/commerce_parity_required/);

  const prep=manageCommerceParity({action:'prepare',episodeDir:episode,propId:'gift-bag',target:'still',mediaPath:join(dir,'boat.png'),views:[{box:[0,0,1,1]}]});
  manageCommerceParity({action:'review',episodeDir:episode,evidenceId:prep.evidenceId,reviewer:'qa',observations:[{id:'clasp',state:'match',seen:'Gold turn-lock clasp matches listing'}]});

  const passedDiff=await call('diff',settings);
  assert.equal(passedDiff.manifest,beforeDiff.manifest);
  assert.deepEqual(passedDiff.blockers,[]);
  const afterDraft=await call('draft',{...settings,spaceId,requestId:'flow-after',rights:true,manifest:passedDiff.manifest});
  const sent=await call('generate',{spaceId,requestId:'flow-after',planId:afterDraft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24});
  assert.equal(sent.phase,'processing');
});

test('flow_session generate, batch (strict & continueIndependent), and preflight enforce pre-video shot-image preview HITL',async t=>{
  const {episode,call}=await fixture(t);
  const gateFile=join(episode,'.work/video-routing/preview-gate.json');
  fs.rmSync(gateFile,{force:true});
  const settings={...scope};
  const pre=await call('preflight',{checks:[settings]});
  assert.equal(pre.checks[0].preVideoPreview.status,'decision_required');
  assert.equal(pre.checks[0].preVideoPreview.readyForVideo,false);

  const diff=await call('diff',settings);
  assert.deepEqual(diff.blockers,[]);
  await call('sync',{spaceId,...settings,rights:true,manifest:diff.manifest,images:diff.items.map(i=>i.sha256)});
  const draft=await call('draft',{...settings,spaceId,requestId:'flow-preview-gate',rights:true,manifest:diff.manifest});

  // 1. Undecided preview gate blocks strict generate and batch, and isolates blocked entries in continueIndependent batch
  await assert.rejects(
    call('generate',{spaceId,requestId:'flow-preview-gate',planId:draft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24}),
    /video_preview_decision_required/,
  );
  await assert.rejects(
    call('batch',{spaceId,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:24,
      entries:[{...settings,requestId:'flow-preview-batch',manifest:diff.manifest,maxCredits:12}]}),
    /video_preview_decision_required/,
  );
  const independentBlocked=await call('batch',{spaceId,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:24,continueIndependent:true,
    entries:[{...settings,requestId:'flow-preview-batch',manifest:diff.manifest,maxCredits:12}]});
  assert.equal(independentBlocked.failed[0].reason,'video_preview_decision_required');

  // 2. Rendered temporary preview blocks generate until user approves
  const stub=async({destPath,width,height})=>{fs.mkdirSync(join(episode,'.work/shot-preview'),{recursive:true});fs.writeFileSync(destPath,'preview');return {width,height:height+200,language:'en',lines:0,untranslated:[],tight:[]};};
  const rendered=await manageVideoPreview({episode,action:'render',subtitleLanguage:'en'},{renderSubtitled:stub});
  await assert.rejects(
    call('generate',{spaceId,requestId:'flow-preview-gate',planId:draft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24}),
    /video_preview_approval_required/,
  );

  // 3. Approving the temporary preview unblocks generate and preflight reports approved
  await manageVideoPreview({episode,action:'approve',reviewId:rendered.reviewId,previewSha256:rendered.preview.sha256,request:'Preview approved, generate video'});
  const preAfter=await call('preflight',{checks:[settings]});
  assert.equal(preAfter.checks[0].preVideoPreview.status,'approved');
  assert.equal(preAfter.checks[0].preVideoPreview.readyForVideo,true);
  const sent=await call('generate',{spaceId,requestId:'flow-preview-gate',planId:draft.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:24});
  assert.equal(sent.phase,'processing');
});
