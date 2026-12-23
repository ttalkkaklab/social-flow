import {research} from './fixtures/asset-research.mjs';
import {flowInputs,localSources} from '../dist/flow-inputs.js';
import {guideImageBasis,stagedPictureBasis} from '../dist/shot-image-basis.js';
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
import {flowSession} from '../dist/flow-session.js';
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
      recordSceneCameraReview(episode,loaded,s.no,packet.revision,{
        reviewer:'Independent QA',independent:true,verdict,
        assessments:members.map(c=>({shotIds:[c.id],observation:'Verified '+c.id,alternative:'Alternative angle.',reason:'Intent matched.'})),
        ...(needsFix?{corrections:corrections??'Resolved findings.'}:{}),
      });
    }
  };
  const write=()=>{writeOnly();try{review('ready');}catch{}};
  write();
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
      case 'draft':options.draftCast=job.characters;return {credits:12,before:[...images.values()],readback:hex};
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
  await assert.rejects(select(),/scene_take_mismatch/);
  assert.throws(assemble,/scene_take_stale/);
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
  fs.writeFileSync(registry,JSON.stringify({panels:{...JSON.parse(original).panels,back:{file:'body.png'}}}));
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
    const {planId}=await call('draft',{...draft,part:i%2?undefined:scope.part,requestId:id});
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
    if(i===21) {
      await assert.rejects(call('generate',approve),/attempt_limit/);
      continue;
    }
    const results=await Promise.allSettled(Array.from({length:8},()=>call('generate',approve)));
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(calls.filter(a=>a==='generate').length,i);
    await call('close',{requestId:id,planId,confirmFullCharge:true});
  }
  assert.equal((await call('status')).creditsCommitted,240);
});

test('an approved batch resumes a pending ID and rejects duplicate entries and scope changes',async t=>{
  const {call,calls,draft}=await fixture(t);
  assert.deepEqual(await call('balance',{spaceId}),{credits:31});
  const entry={requestId,...scope,manifest:draft.manifest,maxCredits:12};
  const batch={entries:[entry],spaceId,rights:true,confirmDirect:true,confirmCharge:true,maxTotalCredits:12};
  await assert.rejects(call('batch',{...batch,entries:[entry,{...entry,requestId:'flow-another'}]}),/duplicate_batch_entry/);
  await assert.rejects(call('batch',{...batch,entries:[{...entry,manifest:hex}]}),/batch_manifest/);
  await assert.rejects(call('batch',{...batch,confirmCharge:false}));
  assert.equal(calls.includes('sync'),false);
  assert.equal((await call('batch',batch)).pending.phase,'processing');
  await call('stop');
  await assert.rejects(call('batch',batch),/flow_stopped/);
  await call('resume',{confirmProject:true});
  const result=await call('batch',batch);
  assert.equal(result.completed[0].phase,'completed');
  assert.deepEqual(await call('batch',batch),result);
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
  assert.throws(()=>currentSceneVoice(board,dir,shot,'mina',[]),/flow_voice_sync_required:mina/);
  const legacy={SB_DOC:{characters:[{...person,id:'Mina_1'}]}};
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
  assert.match(plan.prompt,/inner_thought/);
  assert.ok(plan.prompt.includes(sceneTurnDirection(acting,'Wait.')));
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

test('a cleared legacy shot still needs its on-disk Blender scene for a new upload',async t=>{
  const {call,dir,shot,write,sync,calls}=await fixture(t);
  const stage=join(dir,'locations',shot.id+'-stage-old');
  fs.mkdirSync(stage,{recursive:true});
  fs.writeFileSync(join(stage,'staging.json'),'{}');
  for(const legacy of [true,false]){
    if(legacy)shot.visual.locationFrame={manifest:'old/location.json',renderer:'blender'};
    else delete shot.visual.locationFrame;
    write();
    const plan=await call('diff',scope);
    assert.ok(plan.blockers.includes('staged_preview_stale'));
    await assert.rejects(call('sync',{...sync,manifest:plan.manifest}),/staged_preview_stale/);
  }
  assert.ok(!calls.includes('sync'));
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

test('a staged moment promoted to End keeps its own guide and requires the finished picture',async t=>{
  const f=await fixture(t),{dir,call,board,shot,write}=f;
  shot.moments[2].pictureNeed='required';
  Object.assign(shot,withMomentGuides(shot));
  const row=shot.visual.guideFrames.at(-1);
  row.path='arrival.png';
  const start=stagePicture(f),preview=shot.visual.stagingPreview;
  const n=shot.visual.guideFrames.length,key='guide-'+n;
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=36x64','-frames:v','1',join(dir,row.path)]);
  const image=locations.fileHash(join(dir,row.path));
  preview.waypoints={[n]:preview.start};
  preview.layoutKey=layout.layoutKey(shot,preview);
  preview.evidenceKey=locations.renderEvidence(preview);
  const basis=stagedPictureBasis(shot,board,key);
  Object.assign(row,{basis:guideImageBasis(shot,row,board),sha256:image});
  shot.visual.stagedPictures[key]={...start,image,basis};
  write();
  const settings={...scope,reviewedStart:start.image,endFrame:image};
  const planned=await call('diff',settings);
  assert.deepEqual(planned.blockers,[]);
  assert.deepEqual(planned.items.map(i=>i.uses[0].role),['start','end']);
  delete shot.visual.stagedPictures[key];
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_picture_required'));
  const end={id:'landing',triggers:['angle'],cameraAnchor:'end',required:true,picture:'The boat reaches shore.',path:'land.png'};
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=green:s=36x64','-frames:v','1',join(dir,end.path)]);
  end.sha256=locations.fileHash(join(dir,end.path));
  shot.shot.cameraWork={technique:'camera.arc',cue:'The boat moves.',target:'The boat',
    path:'Arc around the boat at the dock.',end:end.picture};
  shot.videoDirection.prompt='Arc around the boat. No voices. Lapping water.';
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,board.STRUCTURE.scenes[0]);
  shot.visual.guideFrames[0].cameraAnchor='start';
  row.cameraAnchor='via';
  shot.visual.guideFrames.push(end);
  row.basis=guideImageBasis(shot,row,board);
  preview.layoutKey=layout.layoutKey(shot,preview);
  start.basis=stagedPictureBasis(shot,board,'start');
  shot.visual.stagedPictures[key]={...start,image,basis:stagedPictureBasis(shot,board,key)};
  shot.visual.stagedPictures.end={...start,image:end.sha256,basis:stagedPictureBasis(shot,board,'end')};
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_end_required'));
  assert.ok((await call('diff',{...settings,noPreviz:true,endFrame:undefined})).blockers.includes('staged_end_required'));
  assert.deepEqual((await call('diff',{...settings,endFrame:end.sha256})).blockers,[]);
});

test('a continuity reference can accompany a staged opening but cannot replace its framing',async t=>{
  const f=await fixture(t),{dir,call,shot,write}=f;
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=36x64','-frames:v','1',join(dir,'water.png')]);
  shot.visual.references=[{id:'water',role:'continuity',use:'video',path:'water.png'}];
  const start=stagePicture(f),settings={...scope,mode:'ingredients',reviewedStart:start.image};
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  assert.deepEqual(plan.items.map(a=>a.uses[0].role),['start','reference']);
  shot.shot.coverage={azimuth:145,referenceAzimuth:35,referenceUse:'continuity',
    viewDescription:'See the boat from shore.',angleReason:'Reveal the dock.'};
  start.basis=stagedPictureBasis(shot,f.board,'start');
  write();
  assert.ok((await call('diff',settings)).blockers.includes('staged_opening_required'));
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

test('Flow binds the shot depth and focus cue to the outgoing prompt',async t=>{
  const {call,shot,write,episode,board}=await fixture(t);
  shot.shot.feel='The viewer wonders where the ripple will land.';
  shot.shot.info='The viewer discovers the shore as the boat turns.';
  shot.shot.depth={mode:'shallow',focus:'the boat',reason:'Keep the shore soft until the boat turns'};
  shot.shot.techniques=[{id:'camera.rack-focus',from:'the boat',to:'the shore',on:'the boat turns'}];
  shot.moments[1].visible=shot.shot.videoDesign.action='The boat turns.';
  shot.moments[2].readWindow={start:3,end:4};
  shot.moments[2].pictureNeed='required';
  Object.assign(shot,withMomentGuides(shot));
  const end=shot.visual.guideFrames.at(-1);
  end.path='shore.png';
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=36x64','-frames:v','1',join(episode,'storyboard',end.path)]);
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot);
  write();
  assert.ok((await call('diff',scope)).blockers.includes('camera_review_required'));
  shot.place='lake';
  Object.assign(shot.shot.techniques[0],{fromId:'boat',toId:'shore'});
  const props={boat:[0,0,1],shore:[.5,6,1]};
  board.SB_DOC={spatialContinuity:{version:1,places:{lake:{
    actors:{},cameras:{[shot.id]:{position:[0,-3,1],target:[0,0,1],lensMm:50}},
    focusMarks:{[shot.id]:{start:{ids:['boat'],props,distanceM:3,fStop:2},
      end:{ids:['shore'],props,distanceM:9,fStop:2}}}
  }}}};
  write();
  const sharedDiscovery=await call('diff',scope);
  assert.deepEqual(sharedDiscovery.blockers,[]);
  assert.match(sharedDiscovery.prompt,/Opening focus\. Shallow depth of field: keep the boat crisp/);
  assert.match(sharedDiscovery.prompt,/Rack focus from the boat to the shore, cued by the boat turns/);

  shot.shot.info='The viewer sees the shore before the boat turns.';
  const deep={ids:['boat','shore'],props,distanceM:4.5,fStop:16};
  board.SB_DOC.spatialContinuity.places.lake.focusMarks[shot.id]={start:deep,end:deep};
  shot.shot.depth={mode:'deep',planes:['the boat','the shore']};
  shot.shot.techniques=[];
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot);
  write();
  const earlyDiscovery=await call('diff',scope);
  assert.deepEqual(earlyDiscovery.blockers,[]);
  assert.notEqual(earlyDiscovery.manifest,sharedDiscovery.manifest);
  assert.match(earlyDiscovery.prompt,/Deep depth of field: sharp focus from the boat in the foreground to the shore in the background, all at once/);
  assert.doesNotMatch(earlyDiscovery.prompt,/Shallow depth of field|Rack focus/);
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

test('a staged Flow draft carries confirmed standing scale and a new manifest for changed height',async t=>{
  const {episode,dir,call,shot,board,write}=await fixture(t);
  const people=['lead','partner'];
  const person=(id,height)=>{
    const folder=join(episode,'../../assets/characters',id);
    fs.mkdirSync(folder,{recursive:true});
    const confirmed=value=>({status:'confirmed',value});
    const identity=Object.fromEntries(['gender','species','age','role','summary'].map(k=>[k,confirmed('recorded trait')]));
    const character={schemaVersion:1,version:1,identity,physical:{heightCm:confirmed(height)}};
    fs.writeFileSync(join(folder,'identity.md'),'\x60\x60\x60json\n'+JSON.stringify({character})+'\n\x60\x60\x60');
    fs.copyFileSync(join(dir,'boat.png'),join(folder,'face.png'));
    fs.writeFileSync(join(folder,'panels.json'),JSON.stringify({panels:{face:{file:'face.png'}}}));
  };
  person('lead',164);person('partner',213);
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:people.map(id=>({id}))}));
  shot.visual.characters=people;
  board.STRUCTURE.scenes[0].videoDirection.stagedAction=true;
  write();
  const plan=await call('diff',scope);
  assert.match(plan.prompt,/lead 164 cm, partner 213 cm/);
  assert.ok(plan.blockers.includes('action_exchange_required'));
  person('partner',224);
  const changed=await call('diff',scope);
  assert.match(changed.prompt,/partner 224 cm/);
  assert.notEqual(changed.manifest,plan.manifest);
  people.push('third','fourth');
  person('third',169);
  person('fourth',172);
  shot.visual.characters=people;
  write();
  const crowded=await call('diff',{...scope,mode:'ingredients'});
  assert.equal(crowded.visibleOwners.length,4);
  assert.ok(crowded.blockers.includes('character_limit_exceeded'));
});

test('Flow builds one performance from Start without per-action timestamps and keeps editorial windows separate',async t=>{
  const {call,shot,board,write}=await fixture(t);
  const scene=board.STRUCTURE.scenes[0];
  scene.videoDirection.actionPace='authored';
  shot.duration=12;
  shot.moments[1].readWindow={start:1.35,end:6.9};
  shot.moments[1].actionCue={response:'The rower leans back.',consequence:'The bow stays low.'};
  const settings={...scope,mode:'frames',noPreviz:true,seconds:12};
  const diff=()=>{write();return call('diff',settings);};
  const original=await diff();
  assert.deepEqual(original.blockers,[]);
  assert.equal(original.items.length,1);
  assert.match(original.prompt,/It glides to the right\. The rower leans back\. The bow stays low\.[^]*A ripple reaches the shore\./);
  assert.doesNotMatch(original.prompt,/Action at about|1\.35|6\.9|Dynamic, fast-paced|zero pause/);
  assert.equal(original.prompt.split('It glides to the right.').length,2);
  shot.moments[1].actionCue.response='The rower looks up.';
  assert.notEqual((await diff()).manifest,original.manifest);
  shot.videoDirection.prompt='0–4s: It moves.\n4–12s: It stops.';
  assert.ok((await diff()).blockers.includes('action_timeline_conflict'));
  shot.videoDirection.prompt='A 2–3 second pause. The clock reads "0-2s".';
  assert.deepEqual((await diff()).blockers,[]);
  shot.videoDirection.prompt='The rower looks up.';
  assert.ok((await diff()).blockers.includes('action_repeated'));
  shot.videoDirection.prompt='Lapping water.';
  shot.moments[0].actionCue={atSeconds:0,basisSeconds:12};
  assert.ok((await diff()).blockers.includes('action_cue_timed'));
  delete shot.moments[0].actionCue;
  delete shot.moments[1].actionCue;
  shot.videoDirection.prompt='0–4s: It moves.\n4–12s: It stops.';
  scene.videoDirection.actionPace='continuous';
  assert.ok((await diff()).blockers.includes('action_timeline_conflict'));
});

test('a structured shot owns its rhythm and permits a rounded Flow duration',async t=>{
  const {call,shot,board,write}=await fixture(t);
  shot.duration=5.5;
  board.STRUCTURE.scenes[0].videoDirection.actionPace='continuous';
  shot.moments[1].actionCue={response:'The rower braces.'};
  write();
  const plan=await call('diff',{...scope,seconds:6});
  assert.deepEqual(plan.blockers,[]);
  assert.doesNotMatch(plan.prompt,/Action at about|fast-paced|zero pause/);
  assert.equal(plan.promptGuidance.actionDirection.unsigned,true);assert.equal(plan.promptGuidance.actionDirection.route.tool,'google_flow_'+plan.settings.mode);
  shot.videoDirection.prompt='Begin on {'+plan.items[0].uses[0].slot+'}.';
  write();
  assert.ok((await call('diff',{...scope,seconds:6})).blockers.includes('start_duplicate'));
});

test('a previously submitted Flow job recovers only the exact earlier manifest', async t=>{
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
  const text=shot.videoDirection.prompt;
  shot.videoDirection.prompt='A different direction.';
  write();
  await assert.rejects(call('download',{...request,resultId}),/manifest_changed/);
  shot.videoDirection.prompt=text;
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

test('Flow parity preserves the regular camera and expression clauses and rejects changed intent',async t=>{
  const {call,shot,board,write,calls}=await fixture(t);
  Object.assign(shot.shot,{size:'mcu',angle:'eye',depth:{mode:'shallow',focus:'the sailor'}});
  shot.visual.expression={mina:'A hesitant smile.'};
  shot.visual.camera={framing:'Keep the sailor at screen left.'};
  write();
  const coverage=resolvedDirection(board.STRUCTURE.scenes[0],[shot]);
  const expected=shotVisualParts(shot,coverage.shots[0],{},'').filter(p=>p.kind!=='camera');
  for (const mode of ['frames','ingredients']) {
    const plan=await call('diff',{...scope,mode});
    assert.match(plan.prompt,/Medium close-up.*at eye level/);
    assert.match(plan.prompt,/A hesitant smile/);
    assert.match(plan.prompt,/Keep the sailor at screen left/);
    for (const part of expected) assert.equal(plan.prompt.split(part.text).length,2,part.text);
    assert.equal(plan.prompt.match(/Shallow depth of field/g)?.length,1);
  }
  shot.shot.feel='Dread';
  write();
  const stale=await call('diff',scope);
  assert.ok(stale.blockers.includes('viewer_intent_required'));
  await assert.rejects(call('draft',{...scope,...request,manifest:stale.manifest,rights:true}),/viewer_intent_required/);
  assert.ok(!calls.includes('generate') && !calls.includes('draft'));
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

test('parallel editors can render distinct shots of one episode while another take of the same shot waits',async t=>{
  const {call,board,shot,write,options}=await fixture(t);
  const next=structuredClone(shot);
  next.scene=2;
  next.id='s0002';
  const scene={...structuredClone(board.STRUCTURE.scenes[0]),no:2};
  next.videoDirection.prompt='Hold still at dusk. No voices. Lapping water.';
  next.shot.directedFor=next.shot.intentKey=intentKey(next,scene);
  board.STRUCTURE.scenes.push(scene);
  board.SCENES.push(next);
  write();
  for(const n of [1,2]){
    const unit={sceneNo:n,part:'s000'+n};
    options.space=spaceId+n;
    const plan=await call('diff',unit);
    const args={...unit,spaceId:options.space,manifest:plan.manifest,rights:true};
    await call('sync',{...args,images:plan.items.map(i=>i.sha256)});
    const req={spaceId:options.space,requestId:'flow-take-'+n};
    const job=await call('draft',{...args,...req});
    assert.equal((await call('generate',{...req,planId:job.planId,confirmCharge:true,
      confirmDirect:true,maxCredits:12,maxTotalCredits:24})).phase,'processing');
    await assert.rejects(call('draft',{...args,spaceId:spaceId+3,requestId:'flow-other-'+n}),/pending_request/);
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
  const diff=await call('diff',settings);
  assert.deepEqual(diff.blockers,[]);
  assert.deepEqual(diff.voiceLinks,[{owner,id:flowAudioId,sha256:audioSha256,name:voiceName,characterId:actor.id,standalone:false}]);
  const path=join(dir,'flow-voices.json'),pins=JSON.parse(fs.readFileSync(path));
  for(const [key,field,status] of [['characterId',randomUUID(),'variant_changed'],['project',randomUUID(),'stale'],['account','b'.repeat(64),'stale']]){
    fs.writeFileSync(path,JSON.stringify({mina:{...pins.mina,[key]:field}}));
    assert.equal((await row()).status,status);
    assert.ok((await call('diff',settings)).blockers.length);
  }
});

test('structured Flow sends the projected motion and its required outcome once to the editor',async t=>{
  const {board,shot,write,dir,call}=await fixture(t);
  const {resolveAction,actionReceipts,actionResidual}=await import('../dist/action-spec.js');
  const {bindScenePrompt,boardCameraDirections}=await import('../dist/storyboard.js');
  const {shotAssignment}=await import('../dist/shot-composition.js');
  const scene=board.STRUCTURE.scenes[0];
  scene.videoDirection.stagedAction=true;
  shot.shot.size='fs';
  shot.shot.info="See the closing distance between the hull and rock.";
  scene.pictureBeats=shot.moments.map((m,i)=>{
    m.beatKey='beat'+i;
    if(i)m.pictureNeed='required';
    return {key:m.beatKey,opening:m.visible,summary:m.visible,setupId:'water',action:{exchange:'rock',phase:['start','change','reaction'][i]}};
  });
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  const draft={version:1,source:'One boat rests on water.',entities:{boat:'the boat',rock:'the rock',shore:'the shore'},
    motions:[{id:'move',actor:'boat',shot:shot.id,moment:'m1',kind:'directed',profiles:[],verb:'advance',path:'forward',rhythm:'carry',
      effects:[{id:'hit',shot:shot.id,moment:'m2',target:'rock',outcome:'contact',sound:'stone',witness:'shore'}]}]};
  const answer=resolveAction(board,hex,{draft,path:dir,expectedSha256:hex,sceneNo:1,route:'google_flow'});
  assert.equal(answer.status,'preview_ready');
  assert.match(answer.requirements,/storyImages/);
  scene.actionSpec=answer.draft;
  board.STORY.actionReceipts=actionReceipts(board);
  shot.moments=answer.shots[0].moments;
  shot.shot.videoDesign.action=shot.moments[1].visible; shot.shot.videoDesign.after=shot.moments[2].visible;
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot,scene);
  Object.assign(shot,withMomentGuides(shot));
  shot.visual.guideFrames.slice(1).forEach((g,i)=>{
    g.path='rock'+i+'.png';
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x'+(8+i*2),'-frames:v','1',join(dir,g.path)]);
  });
  write();
  const loaded=readBoard(join(dir,'scenes.js')).win;
  shot.videoDirection.prompt=bindScenePrompt(loaded.STRUCTURE.scenes[0],loaded.SCENES,boardCameraDirections(loaded).cameraParts[0],actionResidual(scene,shot.id));
  shot.videoPromptBasis=shotAssignment(loaded,1,shot.id);
  write();
  const settings={...scope,mode:'ingredients',noPreviz:true};
  const local=await call('diff',settings);
  assert.ok(local.blockers.includes('action_story_images_required'),JSON.stringify(local.blockers));
  const storyImages=[...local.items,...local.localGuides].map(a=>a.sha256);
  const unit={...settings,storyImages};
  const plan=await call('diff',unit);
  assert.deepEqual(plan.blockers,[]);
  assert.deepEqual(plan.items.map(a=>a.sha256),storyImages);
  assert.equal(plan.prompt.split('The boat advances forward smoothly.').length,2);
  assert.match(plan.prompt,/Then Image 3 The boat strikes the rock/);
  assert.equal(plan.prompt.split('The boat strikes the rock by the shore.').length,2);
  assert.match(plan.prompt,/Stone cracks/);
  assert.doesNotMatch(plan.prompt,/Lapping water/);
  const sync={...unit,spaceId,rights:true,manifest:plan.manifest,images:storyImages};
  await call('sync',sync);
  const job=await call('draft',{...unit,...request,rights:true,manifest:plan.manifest,compositionGuide:true});
  assert.equal(job.prompt,plan.prompt);
  shot.videoDirection.prompt='The boat flies away. '+shot.videoDirection.prompt;
  write();
  assert.ok((await call('diff',unit)).blockers.includes('action_projection_drift'));
});

test('new Flow keeps a single optical direction outside quoted text and blocks conflicting templates',async t=>{
  const {call,shot,write}=await fixture(t);
  const original=shot.videoDirection.prompt;
  const old='Shallow depth of field: only boat is sharp, everything nearer and farther falls softly out of focus.';
  const current='Shallow depth of field: keep boat crisp with natural texture and gentle separation from the surroundings.';
  shot.videoDirection.prompt=[original,old,old.toUpperCase(),current].join('\n');
  write();
  const plan=await call('diff',scope);
  assert.equal(plan.prompt.split(current).length,2);
  assert.doesNotMatch(plan.prompt,/falls softly/i);
  assert.deepEqual(plan.blockers,[]);
  shot.videoDirection.prompt=original+'\nThe sign reads "'+current+'".';
  write();
  const quoted=await call('diff',scope);
  assert.ok(quoted.prompt.includes('"'+current+'"'));
  assert.equal(quoted.prompt.split(current).length,3);
  shot.videoDirection.prompt=original+'\nDeep depth of field: keep the whole shore sharp.';
  write();
  assert.ok((await call('diff',scope)).blockers.includes('shot_depth_conflict'));
  shot.videoDirection.prompt=original+' '+old+' '+current.replace('boat','Dr. Kim at 1.5 m')+'\nOpening focus. Deep depth of field: sharp focus from water in the foreground through boat in the middle ground to shore in the background, all at once; depth intent: Establish the lake. Opening focus detail: the bow.';
  shot.shot.info='The oar and the paddle touch the water together.';
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot);
  shot.shot.depth={mode:'moderate',planes:['oar','paddle']};
  write();
  const revised=await call('diff',scope);
  assert.deepEqual(revised.blockers,[]);
  assert.match(revised.prompt,/Moderate depth of field: keep oar and paddle crisp/);
  assert.equal(revised.prompt.match(/depth of field/gi).length,1);
  assert.doesNotMatch(revised.prompt,/Opening focus|Establish the lake|Dr\. Kim/);
  shot.videoDirection.prompt=original+' Old note. Shallow depth of field: keep the room bright. A hand stays crisp with natural texture and gentle separation from the surroundings.';
  write();
  const partial=await call('diff',scope);
  assert.ok(partial.blockers.includes('shot_depth_conflict'));
  assert.match(partial.prompt,/A hand stays crisp/);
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
