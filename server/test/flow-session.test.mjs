import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {flowSession} from '../dist/flow-session.js';
import {withMomentGuides} from '../dist/shot-composition.js';
import {serializeBoard} from '../dist/storyboard.js';
import {videoStatus} from '../dist/video-routing.js';
import {readVideoProduction} from '../dist/video-review.js';
import takes from '../../skills/produce/references/scene-takes.js';
import {verifyManifest} from '../../skills/produce/references/verify-build-plan.js';
import {TOOLS} from '../dist/tools.js';

const spaceId=9, requestId='flow-first', scope={sceneNo:1,part:'s0001'}, request={spaceId,requestId};
const hex='a'.repeat(64);
async function fixture(t) {
  const channel=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'flow-test-')));
  t.after(()=>fs.rmSync(channel,{recursive:true,force:true}));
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
  const board={STORY:{shotVideoVersion:2,language:'en'},STRUCTURE:{scenes:[scene]},SCENES:[shot]};
  const write=()=>fs.writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
  write();
  const resultId=randomUUID(),binding={project:randomUUID(),name:'Private QA',account:hex};
  const calls=[],images=new Map();
  const options={submitted:{state:'processing'},match:true,broken:false};
  const drive=async(space,profile,job)=>{
    assert.equal(space,spaceId);
    assert.equal(profile,'Test');
    calls.push(job.action);
    switch(job.action) {
      case 'balance':return {credits:31};
      case 'character':return job.expected??{id:randomUUID(),key:randomUUID()};
      case 'bind':return {binding};
      case 'sync':return {items:job.items.map(item=>{
        assert.match(item.name,/^sf-[0-9a-f]{24}\.png$/);
        const id=images.get(item.sha256)??randomUUID();
        assert.equal(item.id,images.get(item.sha256));
        images.set(item.sha256,id);
        return {sha256:item.sha256,id,uploaded:!item.id};
      })};
      case 'draft':return {credits:12,before:[...images.values()],readback:hex};
      case 'generate':if(options.lost)throw new Error('interrupted'); return options.submitted;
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
  assert.deepEqual(plan.blockers,[]);
  const sync={spaceId,...scope,rights:true,manifest:plan.manifest,images:plan.items.map(i=>i.sha256)};
  const draft={...scope,...request,rights:true,manifest:plan.manifest};
  const prepare=async()=>{
    await call('sync',sync);
    const job=await call('draft',draft);
    return {...request,planId:job.planId,confirmCharge:true,confirmDirect:true,maxCredits:12,maxTotalCredits:12};
  };
  return {episode,dir,call,options,calls,board,shot,write,prepare,sync,draft,resultId};
}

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
  fs.writeFileSync(join(place,'background.json'),JSON.stringify({id:'dock',panels:{front:'light.png'}}));
  for(const file of [join(person,'face.png'),join(person,'body.png'),join(place,'light.png')])
    fs.copyFileSync(join(dir,'boat.png'),file);
  fs.writeFileSync(join(person,'unregistered.png'),'never upload');
  board.SB_DOC={props:[{id:'buoy',imageUrl:'boat.png'}]};
  shot.visual={...shot.visual,characters:['mina'],props:['buoy'],locationId:'dock',locationView:'front'};
  write();
  const sheets=await call('sheets');
  assert.deepEqual(sheets.voices,[{owner:'mina',localOnly:true,status:'pending'}]);
  assert.equal(sheets.items.length,1);
  assert.deepEqual(sheets.items[0].uses.map(u=>u.role),['face','outfit','background','prop']);
  const sync={spaceId,sheets:true,manifest:sheets.manifest,images:[sheets.items[0].sha256],rights:true};
  await assert.rejects(call('sync',{...sync,sceneNo:1}),/sheet_scope/);
  const uploaded=await call('sync',sync);
  assert.equal(uploaded.items[0].uploaded,true);
  const character={spaceId,face:sheets.items[0].sha256,manifest:sheets.manifest,name:'Mina',owner:'mina',rights:true};
  await assert.rejects(call('character',{...character,owner:'other'}),/character_face_required/);
  const saved=await call('character',character);
  assert.deepEqual(await call('character',character),saved);
  assert.deepEqual((await call('sheets')).characters,[saved]);
  await assert.rejects(call('character',{...character,name:'Different'}),/character_name_conflict/);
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
  for(let i=0;i<=6;i++) {
    const id='flow-race-'+i;
    const {planId}=await call('draft',{...draft,part:i%2?undefined:scope.part,requestId:id});
    const approve={planId,spaceId,requestId:id,confirmDirect:true,confirmCharge:true,maxCredits:12,maxTotalCredits:120};
    if(i===0) {
      try {
        Date.now=()=>time()+16*60*1000;
        await assert.rejects(call('generate',approve),/approval_expired/);
      } finally {Date.now=time;}
      continue;
    }
    if(i===6) {
      await assert.rejects(call('generate',approve),/attempt_limit/);
      continue;
    }
    const results=await Promise.allSettled(Array.from({length:8},()=>call('generate',approve)));
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(calls.filter(a=>a==='generate').length,i);
    await call('close',{requestId:id,planId,confirmFullCharge:true});
  }
  assert.equal((await call('status')).creditsCommitted,60);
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

test('native voice direction keeps the pinned source local and ties speech review to its revision',async t=>{
  const {episode,dir,call,board,shot,write,options,resultId}=await fixture(t);
  const tts={language:'en',engine:'elevenlabs',model:'eleven_v4'};
  const sample=Buffer.from('RIFF0000WAVEdata');
  const folder=join(episode,'../../assets/characters/mina');
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(join(folder,'identity.md'),'# Mina');
  fs.writeFileSync(join(folder,'voice.wav'),sample);
  const sampleSha256=createHash('sha256').update(sample).digest('hex');
  const person={id:'mina',voiceOnly:true,tts,voiceReference:{path:'../../../assets/characters/mina/voice.wav',sha256:sampleSha256,tts}};
  fs.writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'mina'}]}));
  board.SB_DOC={characters:[person]};
  shot.narration=[{speaker:'mina',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Wait.'}];
  shot.videoDirection.prompt='Mina private inner voice, lips still in the voice of {mina.voice}: "Wait." The sign reads "EXIT".';
  write();
  const direction={speaker:'mina',sampleSha256,direction:'Quiet low register.'};
  const settings={...scope,voiceDirections:[direction]};
  for(const patch of [{sampleSha256:hex},{speaker:'anna'}]) {
    const plan=await call('diff',{...scope,voiceDirections:[{...direction,...patch}]});
    assert.ok(plan.blockers.includes('voice_direction_mismatch'));
  }
  const plan=await call('diff',settings);
  assert.deepEqual(plan.blockers,[]);
  assert.match(plan.prompt,/inner_thought/);
  assert.match(plan.prompt,/\[Line 1\] "Wait\." The sign reads "EXIT"/);
  assert.match(plan.prompt,/Leave all other quoted text silent/);
  assert.match(plan.prompt,/only to the visible speaker of each on-screen line/);
  assert.match(plan.prompt,/Never lip-sync thoughts, narration or off-screen lines/);
  assert.match(plan.prompt,/wordless facial reactions without mouthing dialogue/);
  assert.doesNotMatch(plan.prompt,/Only an on-screen speaker moves their lips/);
  assert.doesNotMatch(plan.prompt,/voice\.wav|\{mina.voice\}/);
  assert.equal(plan.voices[0].localOnly,true);
  assert.equal(plan.items.length,1);
  const entry={...settings,requestId,manifest:plan.manifest,maxCredits:12};
  options.submitted={state:'candidate',id:resultId,promptMatches:true};
  const response=await call('batch',{spaceId,entries:[entry],maxTotalCredits:12,rights:true,confirmDirect:true,confirmCharge:true});
  const output=response.completed[0].output;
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
  assert.equal(read().nativeSceneDialogue,undefined);
  assert.ok((await call('diff',settings)).blockers.length);
});

test('Frames accepts only the exact set of sheet revisions incorporated into the opening',async t=>{
  const {dir,call,shot,write,board}=await fixture(t);
  fs.writeFileSync(join(dir,'key.png'),Buffer.concat([fs.readFileSync(join(dir,'boat.png')),Buffer.from('key')]));
  board.SB_DOC={props:[{id:'key',imageUrl:'key.png'}]};
  shot.visual.props=['key'];
  write();
  const plain=await call('diff',scope);
  assert.ok(plain.blockers.includes('exact_start_extra_inputs'));
  const settings={...scope,openingContains:[plain.items[1].sha256]};
  const first=await call('diff',settings);
  assert.deepEqual(first.blockers,[]);
  assert.equal(first.items.length,1);
  assert.equal(first.embedded[0].uses[0].owner,'key');
  const invalid=await call('diff',{...scope,openingContains:[plain.items[0].sha256]});
  assert.ok(invalid.blockers.includes('opening_scope_mismatch'));
  fs.appendFileSync(join(dir,'boat.png'),'revision');
  await assert.rejects(call('sync',{...settings,spaceId,manifest:first.manifest,images:[first.items[0].sha256],rights:true}),/manifest_changed/);
  fs.appendFileSync(join(dir,'key.png'),'new');
  assert.ok((await call('diff',settings)).blockers.includes('opening_scope_mismatch'));
});
