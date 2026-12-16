import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import policy from '../../skills/storyboard/references/action-policy.js';
import phases from '../../skills/storyboard/references/action-exchanges.js';
import {inspectAction} from '../dist/action-review.js';

const shared='Their momentum meets mid-stride. Both bodies visibly jolt together.';
const cue='The courier passes the parcel to the rider.';
const event={id:'handover',kind:'directed',initiator:'courier',actors:['courier','rider'],
  from:0,to:cue.length,original:cue,before:'Courier holds parcel',after:'The rider leaves with it.',
  action:cue,beats:['a','b','c'],channel:'picture',emotion:'Relief',camera:'Side view.',
  responses:{courier:'The courier lets go.',rider:'The rider takes the weight.'},
  goals:{courier:'Deliver',rider:'Take custody'}};
const prompt=[event.camera,cue,event.responses.rider,event.responses.courier,event.after].join(' ');
const phasesOf=['start','change','reaction'];
function scene(kind) {
  return {no:1,videoDirection:{stagedAction:true,actionKind:kind},pictureBeats:['a','b','c'].map((key,i)=>({
    key,opening:['Courier approaches.',cue,event.after][i],action:{exchange:'handover',phase:phasesOf[i]}}))};
}
test('the same shared jolt fails as a directed event, including false opt-out, while a source-backed accident can be planned',()=>{
  for(const value of [shared,'The giant stumbles under his own weight.', '둘이 서로 부딪힌다.']) {
    const s=scene('directed');
    s.pictureBeats[1].opening=value;
    assert.equal(phases.sceneIssue(s,[]).code,'action_changed');
    s.videoDirection.stagedAction=false;
    assert.equal(phases.sceneIssue(s,[]).code,'action_changed');
    s.videoDirection={stagedAction:true,actionKind:'collision'};
    assert.equal(phases.sceneIssue(s,[]),undefined);
  }
  assert.equal(phases.sceneIssue({no:2,videoDirection:{stagedAction:false,prompt:'She says "Both bodies visibly jolt together."'}},[]),undefined);
  for(const kind of ['noncontact','solo','sustained','ensemble','stillness'])
    for(const medium of ['image','video'])for(const phase of phasesOf)
      assert.doesNotMatch(phases.phaseWords(scene(kind),phase,medium),/contact/);
  policy.checkPrompt([event],prompt);
  policy.checkPrompt([{...event,rhythm:'old cue',settle:'old ending'}],prompt);
  for(const wrong of [shared,prompt.replace(cue,'The courier slips.'),prompt.replace(cue,'"'+cue+'"'),
    prompt.replace(cue,'The rider passes the parcel to the courier.'),prompt+' '+shared,prompt.replace(event.camera,'')])
    assert.throws(()=>policy.checkPrompt([event],wrong),/action_changed|action_unreadable/);
});
test('weight can transfer during a hold, simultaneous stops need matching boundaries',()=>{
  const ranges={courier:{start:10,end:40},rider:{start:20,end:40}};
  const check=relation=>policy.intervals({...event,relations:[{a:'courier',b:'rider',...relation}]},ranges,40);
  check({type:'overlaps'});
  check({type:'coincides',left:'end',right:'end'});
  assert.throws(()=>check({type:'coincides',left:'start',right:'start'}),/action_timing/);
  assert.throws(()=>check({type:'before'}),/action_timing/);
  ranges.courier.end=20;
  check({type:'before'});
  assert.throws(()=>check({type:'overlaps'}),/action_timing/);
});
test('derived, cyclic and missing provenance cannot turn a layout proxy into appearance',()=>{
  const asset=(n,role,...parents)=>({sha256:String(n).repeat(64),role,origin:'local',revision:'1',parents:parents.map(x=>String(x).repeat(64))});
  for(const assets of [[asset(1,'appearance',2),asset(2,'proxy')],[asset(1,'appearance',2)],[asset(1,'appearance',1)]]){
    assert.throws(()=>policy.assets({assets},[assets[0].sha256]),/proxy_unapproved/);
  }
});
test('signed intake, blind answers, single attempt, decoded playback, edit and release bind to the actual bytes', t=>{
  const dir=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'action-test-')));
  const root=join(dir,'public'),host=join(dir,'private'),episode=join(dir,'episodes','fixture');
  for(const path of [root,host,join(episode,'storyboard')])fs.mkdirSync(path,{recursive:true});
  process.env.SOCIAL_FLOW_ACTION_AUTHORITY=root;
  t.after(()=>{delete process.env.SOCIAL_FLOW_ACTION_AUTHORITY;fs.rmSync(dir,{recursive:true,force:true})});
  const issue=(op,data)=>execFileSync(process.execPath,[resolve(import.meta.dirname,'../../tools/action-authority.mjs'),op,episode],
    {encoding:'utf8',env:{...process.env,SOCIAL_FLOW_REVIEW_HOST:host},input:JSON.stringify(data),stdio:'pipe'}).trim();
  issue('init',{});
  assert.throws(()=>issue('init',{}),/authority_exists/);
  const board=join(episode,'storyboard/scenes.js');
  fs.writeFileSync(board,'window.STORY={actionPolicyVersion:1};window.SCENES=[];window.STRUCTURE={scenes:[{no:1,pictureBeats:[{opening:"A quiet room."}]}]};');
  assert.equal(policy.context(episode,1).required,false);
  assert.equal(policy.context(episode,1,shared).required,true);
  fs.writeFileSync(board,'window.STORY={actionPolicyVersion:1};window.SCENES=[];window.STRUCTURE='+JSON.stringify({scenes:[scene('directed')]})+';');
  const report=inspectAction({episode});
  assert.equal(report.issues[0].code,'intent_missing');
  const expiresAt=Date.now()+60000;
  const unit={sceneNo:1,classification:'action',beats:event.beats,events:[event]};
  const intake={boardHash:report.boardHash,source:cue,revision:'R1',family:'story',authenticatedInstruction:'U1',locale:'en',
    authors:['author'],intake:'director',actors:event.actors,units:[unit],assets:[],expiresAt};
  for(const change of [{beats:['c','a','b']},{events:[]},{events:[{...event,causedBy:event.id}]}])
    assert.throws(()=>policy.validateIntent({...intake,units:[{...unit,...change}]},policy.context(episode).board));
  const source=issue('intent',intake);
  const plan={episode,tool:'fixture',args:{prompt},id:'a'.repeat(64),requestId:'req',sceneNo:1,inputs:{},quote:{reserveUsd:1}};
  const {request}=policy.inspect(episode,plan);
  const read={id:event.id,actors:event.actors,initiator:event.initiator,channel:'picture',action:cue,result:event.after,evidence:cue,
    ...Object.fromEntries(policy.dimensions.map(k=>[k,'Observed '+k+' during transfer.']))};
  const review=(stage,scope,extra)=>{
    const assignment=randomUUID(),reader=stage+'-reader'+(extra.attempt?.currency==='FlowCredits'?'-flow':''),answers=extra.observations??['The rider took the parcel from the courier.'];
    const base={source,assignment,reader,scope};
    issue('assign',{...base,stage,lineage:[reader]});
    issue('seal',{...base,answers});
    return issue('issue',{...base,comparison:'judge',expiresAt,request:stage==='prompt'?scope:request,verdict:'pass',answerDigest:policy.digest(answers),...extra});
  };
  assert.throws(()=>policy.consume(episode,plan),/review_unavailable/);
  const proof=review('prompt',request,{observations:[read],attempt:{grant:'approved',count:1,ordinal:1,expiresAt,currency:'USD',ceiling:1}});
  assert.throws(()=>issue('assign',{source,reader:'prompt-reader',lineage:['new'],assignment:'x',stage:'playback',scope:request}));
  assert.throws(()=>policy.consume(episode,{...plan,args:{prompt:prompt+' '+shared}}),/action_changed/);
  assert.equal(policy.consume(episode,plan),request);
  assert.throws(()=>policy.consume(episode,{...plan,requestId:'other'}),/action_attempt_used/);
  const flow={items:[],sceneNo:1,boardSha256:report.boardHash,prompt,destination:{project:'production'}};
  const flowScope=policy.inspect(episode,flow).request;
  const quote={readback:'c'.repeat(64),credits:12,expiresAt};
  review('prompt',flowScope,{observations:[read],attempt:{...quote,project:'production',grant:'flow-grant',
    count:1,ordinal:1,currency:'FlowCredits',ceiling:12}});
  for(const change of [{credits:13},{readback:'e'.repeat(64)},{expiresAt:0}])
    assert.throws(()=>policy.consume(episode,flow,{...quote,...change}),/action_quote_changed/);
  assert.equal(policy.consume(episode,flow,quote),flowScope);
  assert.throws(()=>policy.consume(episode,flow,quote),/action_attempt_used/);
  const file=join(episode,'storyboard/clip.mp4');
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=s=128x72:r=24:d=1','-f','lavfi','-i','sine=d=1','-c:v','libx264','-c:a','aac',file]);
  const media=policy.fileHash(file);
  const pin={planId:plan.id,requestId:plan.requestId,sceneNo:1,sha256:media,source:file};
  const {clock,duration,count}=policy.timeline(file);
  const film={media,planId:plan.id,requestId:plan.requestId,sceneNo:1,clock,rate:1,fromUs:0,toUs:duration,
    muted:true,audible:true,nativeLines:true,observations:[{...read,frames:[0,5,count-1],ranges:{courier:{start:0,end:700000},rider:{start:400000,end:duration}}}]};
  assert.throws(()=>policy.assembly(episode,[pin]),/playback_unverified/);
  review('playback',media,film);
  policy.assembly(episode,[pin]);
  assert.throws(()=>policy.assembly(episode,[{...pin,cutFrame:5}]),/evidence_stale/);
  assert.throws(()=>policy.assembly(episode,[]),/cut_lost_event/);
  review('release',media,{media,tracks:[],events:[event.id],revealOrder:true,muted:true,audible:true});
  policy.release(file);
  assert.throws(()=>policy.release(file,[board]),/cut_lost_event/);
  issue('revoke',{id:proof});
  assert.throws(()=>policy.assembly(episode,[pin]),/evidence_stale/);
  fs.appendFileSync(board,'\n');
  assert.throws(()=>policy.release(file),/evidence_stale/);
});
