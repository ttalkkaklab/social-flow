import assert from 'node:assert/strict';
import {test} from 'node:test';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { synopsisFixture, fictionRead as readFixture, setupProject, storyStages } from './workflow-fixture.mjs';
import {manageProject} from '../dist/project.js';
import {ROUTES} from '../dist/handlers.js';
import promises from '../../skills/_shared/episode-authoring/story-promises.js';
import continuity from '../../skills/storyboard/references/scenario-continuity.js';

const main = {question:'Who gets to ride?',setup:{beat:1,quote:'One bus fare'},payoff:{beat:2,quote:'she pays his'},response:{beat:2,quote:'walks home'}};
const plan = {version:1,continuity:'standalone',main};
function read(at = ['1','2']) {
  return {observations:[
    {at:at[0],role:'setup',text:'Only one ticket.',quote:'One bus fare'},
    {at:at[1],role:'payoff',text:'The child rides.',quote:'she pays his'},
    {at:at[1],role:'response',text:'She has to walk.',quote:'walks home'},
  ],comparisons:[{subject:'main',observations:[1,2,3],assessment:'supported',reason:'The child gets the fare and she walks.'}]};
}
async function call(name,args) {
  const result = await ROUTES[name](args);
  assert.ok(!result.isError,result.content[0].text);
  return JSON.parse(result.content[0].text);
}
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(),'promise-test-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  setupProject(root);
  return topic => {
    const {episode} = manageProject({action:'episode',workspace:root,topic});
    return {episode,dir:join(episode,'storyboard')};
  };
}
function save(dir,intent = plan, pairs = []) {
  const story = synopsisFixture({promises:intent});
  story.events[0].witnesses=['courier'];
  story.events[1].knowledge={stance:'fact',unknown:'Will anyone help?',
    evidence:[{source:'fare',via:'seen',quote:story.events[0].text}]};
  const fixture = {primaryHookType:story.option.primaryHookType,synopsisRevision:story.revision,synopsisBeatEvents:['fare','gift'],
    kind:'fiction',expression:'visual',engine:'empathy',reveal:pairs.length?'held':'none',setups:pairs,
    cast:[{id:'courier',role:'lead',want:'ride',voice:'quiet',reason:'fare'}],
    beats:story.events.map(e=>({item:e.key,events:[{...e,character:'courier'}]}))};
  const scenario = ['---','version: scenario-v2','direction: D1','topic: fare','channel: c','---',story.option.text,
    '```scenario-json',JSON.stringify(fixture),'```',''].join('\n');
  writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[{id:'courier',source:'identity.md'}]}));
  writeFileSync(join(dir,'identity.md'),'Courier');
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(storyStages));
  writeFileSync(join(dir,'synopsis.md'),story.document);
  writeFileSync(join(dir,'scenario.md'),scenario);
  return {story,scenario,fixture};
}
function board(action) {
  return {STORY:{version:'story-v2',authoring:'story-first',scenarioContinuityVersion:1},
    STRUCTURE:{sequences:[{id:'ride',scenes:[1]}],scenes:[{no:1,pictureBeats:[{key:'seat',scenarioEvents:['fare','gift']}]}]},
    SCENES:[{id:'s0001',scene:1,type:'main',pictureBeat:'seat',timeline:{action}}]};
}

test('an invented plant cannot inherit the decision reading or a linked shot', async t=>{
  const {episode,dir} = workspace(t)('fare');
  const pair = {open:1,pay:2,detail:'Blue key',reinterpretation:'It opens the safe.'};
  const {story,scenario,fixture} = save(dir,plan,[pair]);
  const raw = await call('scenario_check',{path:join(dir,'scenario.md'),authoring:true});
  assert.equal(raw.violations,0);
  assert.ok(raw.findings.some(f=>f.code==='promise_unreviewed'));
  const status = await call('production_workflow',{episode,action:'status'});
  const revision = status.authoringStatus.storyRevision;
  const complete = promiseRead => call('production_workflow',{episode,action:'complete',authoringStage:'story',
    expectedRevision:revision,decisionRead:{...readFixture(revision),promiseRead}});
  const reading = read(['fare','gift']);
  assert.equal((await complete(reading)).promiseCoverage.interpretation,'not_reviewed');
  reading.comparisons.push({subject:'plant:1',observations:[],assessment:'disputed',reason:'Only a fare appears.'});
  assert.equal((await complete(reading)).promiseCoverage.interpretation,'disputed');
  assert.equal((await call('story_read',{episode})).promiseCoverage.interpretation,'disputed');
  const current = board(story.option.text);
  const report = () => continuity.readScenarioContinuity(dir,current).promiseCoverage;
  assert.equal(report().status,'linked');
  assert.equal(report().interpretation,'not_reviewed');
  assert.equal(report().subjects[1].endpoints[1].at,'s0001');
  for (const action of ['One bus fare, two riders;',story.option.beats.toReversed().map(b=>b.quote).join(' ')]) {
    current.SCENES[0].timeline.action=action;
    assert.ok(report().findings.some(f=>f.code==='promise_shot_missing'));
  }
  current.SCENES[0].timeline.action=story.option.text;
  fixture.beats[0].events.push({kind:'action',key:'new',text:'She looks up.'});
  const amended = () => scenario.replace(/\{"primaryHookType".*\}/,JSON.stringify(fixture));
  const withPair = () => promises.episodeCoverage(dir,{scenario:amended()});
  assert.ok(withPair().findings.some(f=>f.code==='promise_anchor_missing'));
  pair.openEvent='gift';
  assert.equal(withPair().status,'needs_attention');
  pair.openEvent='fare';
  assert.equal(withPair().status,'linked');
  assert.equal(withPair().interpretation,'stale');
});

test('serials distinguish the next answer from an arc, verify source revisions and refuse redirected history',async t=>{
  const episode = workspace(t);
  const first = episode('start'), second = episode('next');
  const serial = {...plan,continuity:'serial'};
  const outgoing = [{id:'walk',kind:'cliffhanger',question:'Can she get home?',cue:main.response},
    {id:'past',kind:'arc',question:'Why is she alone?',cue:main.setup}];
  save(first.dir,{...serial,outgoing});
  const revision = (await call('production_workflow',{episode:first.episode,action:'status'})).authoringStatus.storyRevision;
  const previous = {episode:'start',storyRevision:revision};
  const incoming = outgoing.map(({id},i)=>({source:{...previous,id},action:i?'advance':'answer',evidence:main.setup}));
  const check = (overrides={}) => {
    save(second.dir,{...serial,previous,incoming,...overrides});
    return promises.episodeCoverage(second.dir);
  };
  assert.ok(check().findings.some(f=>f.code==='carry_source_uncertain'));
  await call('production_workflow',{episode:first.episode,action:'complete',authoringStage:'story',
    expectedRevision:revision,decisionRead:readFixture(revision)});
  assert.equal(check().status,'linked');
  assert.equal(check({incoming:[]}).findings.filter(f=>f.code==='carry_unanswered').length,2);
  assert.ok(check({incoming:[{...incoming[0],action:'advance'},incoming[1]]}).findings.some(f=>f.code==='carry_unanswered'));
  assert.equal(check({incoming:[{...incoming[0],evidence:main.payoff},incoming[1]]}).status,'needs_attention');
  symlinkSync(first.episode,join(first.episode,'..','linked'));
  for (const slug of ['../start','linked','next']) {
    const result=check({previous:{...previous,episode:slug},incoming:[]});
    assert.ok(result.findings.some(f=>f.code==='carry_source_uncertain'));
  }
  writeFileSync(join(first.dir,'scenario.md'),'Rewritten.');
  assert.ok(check().findings.some(f=>f.code==='carry_source_uncertain'));
  assert.ok(check({continuity:'standalone',incoming:[],previous:undefined,outgoing}).findings.some(f=>f.code==='cliffhanger_unearned'));
});
