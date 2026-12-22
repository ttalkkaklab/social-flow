import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ROUTES} from '../dist/handlers.js';
import {manageProject} from '../dist/project.js';
import {setupProject,synopsisFixture,storyStages} from './workflow-fixture.mjs';
import returns from '../../skills/_shared/episode-authoring/return-viewing.js';
import {assessSynopsis} from '../../skills/_shared/episode-authoring/synopsis-plan.js';

const recognition={beat:1,quote:'One bus fare'},change={beat:2,quote:'she pays his'};
const promises={version:1,continuity:'standalone',main:{question:'Who rides?',setup:recognition,payoff:change}};
const returnPlan={version:1,primary:'character',recognition,change,reason:'What else would she give up?',
  repeat:'A rider helps a stranger.',variation:'She gives up her ride.'};
async function call(name,args) {
  const r=await ROUTES[name](args);
  assert.ok(!r.isError,r.content[0].text);
  return JSON.parse(r.content[0].text);
}

test('a plan binds the read, leaves the blind text alone and cannot fabricate a cue',async()=>{
  const {option}=synopsisFixture({promises,returnPlan});
  const result=await call('scenario_check',{synopses:[option]});
  assert.equal(result.returnCoverage.D1.tier,'preview');
  assert.equal((await call('scenario_check',{synopses:[{...option,reading:undefined}]})).reviewPackets.D1.audienceText,option.text);
  assert.equal(result.violations,0);
  assert.match(result.handoffs.D1.document,/returnPlan/);
  const before=assessSynopsis({...option,returnPlan:undefined});
  assert.notEqual(before.packet.revision,option.reading.revision);
  assert.equal(before.packet.revision,synopsisFixture({promises}).option.reading.revision);
  for (const patch of [{change:{beat:1,quote:'invented'}},{secondary:'character'},{primary:'cliffhanger'},
    {unrecognized:true},{callback:{episode:'../outside',anchor:recognition}}]) {
    assert.throws(()=>returns.validate({...option,returnPlan:{...returnPlan,...patch}}),/returnPlan/);
  }
});

test('route handles all motives and distinguishes fictional suggestions from poll results',async()=>{
  const {motives}=await call('story_return_review',{action:'catalog'});
  assert.equal(new Set(motives.map(m=>m.id)).size,10);
  const {option}=synopsisFixture({promises,returnPlan});
  const input={mode:'fictional',suggestion:'Give him the fare.'};
  const p={...returnPlan,primary:'participation',input};
  returns.validate({...option,returnPlan:p});
  assert.equal(returns.project(p,'synopsis','r').motives[0].question.en,'Will the suggestion work?');
  const observed={mode:'observed',claim:'poll',suggestion:'Give him the fare.',platform:'youtube',evidenceId:'vote1',
    action:change,observedAt:'2026-12-21T12:00:00Z'};
  const check=vote=>returns.validate({...option,returnPlan:{...p,input:{...observed,...(vote?{vote}:{})}}});
  const vote={options:['Ride','Walk'],counts:[1,2],closedAt:observed.observedAt,rule:'unique_plurality',selected:1};
  check(vote);
  assert.throws(()=>check());
  assert.throws(()=>check({...vote,counts:[2,2]}));
  assert.throws(()=>check({...vote,selected:0}));
});

test('saved informal feedback, pre-comparison withdrawal and per-platform delivery use independent revisions',async t=>{
  const workspace=mkdtempSync(join(tmpdir(),'return-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace);
  const {episode}=manageProject({action:'episode',workspace,topic:'fare'});
  const dir=join(episode,'storyboard');
  const run=(action,data)=>call('story_return_review',{episode,action,data});
  const withdrawn=await run('withdrawInput',{expectedHead:null,evidenceId:'vote1'});
  const plan={...returnPlan,secondary:'participation',input:{mode:'observed',claim:'suggestion',suggestion:'Help him.',
    platform:'youtube',evidenceId:'vote1',action:change,observedAt:'2026-12-21T12:00:00Z'}};
  const fixture=synopsisFixture({promises,returnPlan:plan});
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(storyStages));
  writeFileSync(join(dir,'synopsis.md'),fixture.document);
  const saved=await call('story_read',{episode});
  assert.equal(saved.returnCoverage.findings[0].code,'participation_withdrawn');
  const {head}=await run('informalNote',{expectedHead:withdrawn.head,stage:'synopsis',revision:saved.returnCoverage.revision,
    note:{readerLabel:'A',outcome:'She walks.',reasonOrNull:null,missingContext:[],observations:[]}});
  assert.equal((await call('story_read',{episode})).returnCoverage.informalReads[0].reasonOrNull,null);
  await assert.rejects(run('withdrawInput',{expectedHead:null,evidenceId:'vote2'}),/head_moved/);
  writeFileSync(join(dir,'scenes.js'),'window.SCENES=[];window.STORY={};');
  assert.equal((await run('status')).returnCoverage.stage,'synopsis');
  writeFileSync(join(dir,'scenes.js'),'window.SCENES=[{id:"s0001",scene:1,type:"main"}];window.STORY={};');
  writeFileSync(join(episode,'a.mp4'),'a');
  writeFileSync(join(episode,'b.mp4'),'b');
  const a=await run('selectCut',{expectedHead:head,platform:'youtube',file:'a.mp4'});
  const b=await run('selectCut',{expectedHead:a.head,platform:'tiktok',file:'b.mp4'});
  const status=await run('status');
  const check={expectedHead:b.head,selectionDigest:a.head,platform:'youtube',boardRevision:status.returnCoverage.revision,
    editorId:'editor',durationMs:10000,openingMs:0,payoffMs:9000,roles:[
      {role:'recognition',status:'present',startMs:0,endMs:1000},{role:'change',status:'removed',startMs:null,endMs:null}]};
  await run('recordCutCheck',check);
  assert.deepEqual((await run('status')).deliveries.map(d=>d.status),['removed','unchecked']);
  writeFileSync(join(episode,'a.mp4'),'changed');
  assert.equal((await run('status')).deliveries[0].status,'stale');
});

test('channel suspension and recovery project pending even without a local comparison',async t=>{
  const workspace=mkdtempSync(join(tmpdir(),'return-status-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace);
  const create=topic=>manageProject({action:'episode',workspace,topic}).episode;
  const episode=create('a'),other=create('b');
  const fixture=synopsisFixture({promises,returnPlan});
  writeFileSync(join(other,'storyboard','synopsis.md'),fixture.document);
  let head=null;
  for (const state of ['suspended','recovering','informal']) {
    const saved=await call('story_return_review',{episode,action:'setReviewState',data:{state,expectedHead:head,reason:'Audit'}});
    head=saved.head;
    const status=await call('story_return_review',{episode:other,action:'status'});
    assert.equal(status.verification,state);
    assert.equal(status.returnCoverage.review?.status,state==='informal'?undefined:'pending');
    assert.deepEqual(status.returnCoverage.review,status.review);
  }
  writeFileSync(join(episode,'..','..','.work','return-reviews','000000000000.json'),'{}');
  const broken=await call('story_return_review',{episode:other,action:'status'});
  assert.equal(broken.writable,false);
  assert.equal(broken.returnCoverage.review.status,'pending');
});
