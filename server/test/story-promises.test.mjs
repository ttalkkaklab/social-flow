import {intentKey} from '../dist/viewer-intent.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {synopsisFixture,fictionRead as readFixture,setupProject,storyStages,cycle,ticketCutReview} from './workflow-fixture.mjs';
import {manageProject} from '../dist/project.js';
import {ROUTES} from '../dist/handlers.js';
import {TOOLS} from '../dist/tools.js';
import promises from '../../skills/_shared/episode-authoring/story-promises.js';
import continuity from '../../skills/storyboard/references/scenario-continuity.js';
import review from '../../skills/storyboard/references/storyboard-html.js';
import locations from '../../skills/storyboard/references/location-assets.js';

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

test('inline evidence has its own revision, a plain blind packet and non-blocking findings',async()=>{
  const {option} = synopsisFixture({promises:plan,displayLanguage:'ko'});
  option.reading.promiseRead = read();
  const check = input => call('scenario_check',{synopses:[input]});
  const schema = TOOLS.find(t=>t.name==='scenario_check').inputSchema.properties.synopses.items.properties;
  assert.ok(schema.promises && schema.reading.properties.promiseRead);
  const packet = (await check({...option,reading:undefined})).reviewPackets.D1;
  assert.equal(packet.audienceText, option.text);
  const result = await check(option);
  assert.deepEqual(Object.keys(packet).sort(),['audienceText','revision']);
  assert.match(result.handoffs.D1.presentation,/셋업과 페이오프/);
  assert.equal(result.promiseCoverage.D1.interpretation,'supported');
  for (const invalid of [{unresolved:['No evidence who paid.']},{cost:'nonexistent transport'}]) {
    const failed = await check({...option,reading:{...option.reading,...invalid}});
    assert.ok(failed.violations);
    assert.equal(failed.promiseCoverage.D1.interpretation,'stale');
  }
  const conflicting=structuredClone(option);
  conflicting.reading.promiseRead.comparisons.push({subject:'main',observations:[],assessment:'disputed',reason:'The bus never arrives.'});
  const conflict=(await check(conflicting)).promiseCoverage.D1;
  assert.equal(conflict.interpretation,'disputed');
  assert.equal(conflict.subjects[0].reason,'The bus never arrives.');
  const literal=synopsisFixture({promises:{...plan,main:{...main,question:'Which <bus> [wins](#)?'}}});
  assert.ok((await check(literal.option)).handoffs.D1.presentation.includes('Which &lt;bus&gt; \\[wins\\](#)?'));
  const other = structuredClone(option);
  other.promises.main.question = 'Does a key unlock the safe?';
  assert.equal((await check(other)).handoffs,undefined);
  const unrelated = structuredClone(option);
  unrelated.reading.promiseRead.observations[1].quote='walks home';
  assert.equal((await check(unrelated)).promiseCoverage.D1.interpretation,'disputed');
  const missing = synopsisFixture({promises:{...plan,main:{...main,setup:{beat:1,quote:'hidden key'}}}});
  const advisory = await check(missing.option);
  assert.equal(advisory.violations,0);
  assert.ok(advisory.warnings && advisory.handoffs.D1);
  assert.equal(advisory.promiseCoverage.D1.status,'needs_attention');
});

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

test('offline export and storyboard_read agree on stable IDs, coverage and missing evidence',async t=>{
  const {dir} = workspace(t)('fare');
  const {story} = save(dir);
  const current = board(story.option.text);
  writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  const result = await call('storyboard_read',{path:dir,level:'outline'});
  assert.equal(result.scenarioContinuity.promiseCoverage.subjects[0].endpoints[0].at,'s0001');
  review.storyboardHtml(dir);
  const data=readFileSync(join(dir,'review-files.js'),'utf8');
  const exported=JSON.parse(data.match(/window.EPISODE_AUTHORING = (.*);/)[1]);
  assert.deepEqual(exported.promiseCoverage,result.scenarioContinuity.promiseCoverage);
  assert.doesNotMatch(exported.synopsis,/## Setup and payoff/);
  assert.match(exported.synopsis,/## Beat sheet/);
  assert.deepEqual(exported.storyTerms,(await call('glossary_read',{})).story);
});

test('only distinct, ordered disclosures on identifiable shots can support a payoff',async t=>{
  const {dir} = workspace(t)('order');
  const {story,fixture} = save(dir);
  const current = board(story.option.text);
  const report = () => promises.episodeCoverage(dir,{board:current});
  const pending=promises.episodeCoverage(dir,{board:{...current,SCENES:[]}});
  assert.equal(pending.status,'pending');
  assert.deepEqual(pending.findings,[]);
  const sequence = current.STRUCTURE.sequences[0];
  Object.assign(sequence,{question:main.question,payoff:2});
  assert.ok(report().findings.some(f=>f.code==='promise_order'));
  sequence.payoff=1;
  assert.equal(report().status,'linked');
  current.SCENES[0].timeline.action=story.option.beats[0].quote;
  assert.match(report().findings[0].what,/gift on s0001/);
  current.SCENES[0].timeline.action=story.option.text;
  current.SCENES.push({...current.SCENES[0],pictureBeat:'elsewhere'});
  assert.equal(report().status,'needs_attention');
  const reversed=structuredClone(fixture);
  reversed.beats[1].events[0].text='walks home. she pays his,';
  reversed.synopsisBeatAnchors=['One bus fare','she pays his'];
  const scenario=readFileSync(join(dir,'scenario.md'),'utf8').replace(/\{"primaryHookType".*\}/,JSON.stringify(reversed));
  assert.ok(promises.episodeCoverage(dir,{scenario}).findings.some(f=>f.code==='promise_order'));
  const events = fixture.beats.flatMap(b=>b.events);
  events[0].withGroup=1;
  Object.assign(events[1],{kind:'dialogue',group:1});
  fixture.beats=[{events}];
  const check = (target,draft) => promises.coverage({option:{...story.option,promises:target},draft});
  assert.ok(check(plan,fixture).findings.some(f=>f.code==='promise_order'));
  assert.ok(check({...plan,main:{...main,payoff:main.response,response:main.payoff}}).findings.some(f=>f.code==='promise_order'));
  const tease = {id:'home',kind:'cliffhanger',question:'How far?',cue:main.payoff};
  assert.ok(check({...plan,continuity:'serial',main:{...main,payoff:main.response},outgoing:[tease]})
    .findings.some(f=>f.code==='cliffhanger_unearned'));
});

test('an arc keeps its origin through an advance and refuses stale history',async t=>{
  const make = workspace(t);
  const serial = {...plan,continuity:'serial'};
  async function finish(slug,extra) {
    const {episode,dir}=make(slug);
    save(dir,{...serial,...extra});
    const revision=(await call('production_workflow',{episode,action:'status'})).authoringStatus.storyRevision;
    const completed=await call('production_workflow',{episode,action:'complete',authoringStage:'story',
      expectedRevision:revision,decisionRead:readFixture(revision)});
    assert.equal(completed.promiseCoverage.status,'linked');
    return {dir,reference:{episode:slug,storyRevision:revision}};
  }
  const origin=await finish('start',{outgoing:[{id:'fare',kind:'arc',question:'Why is he alone?',cue:main.setup}]});
  const source={...origin.reference,id:'fare'};
  const next=await finish('next',{previous:origin.reference,incoming:[{source,action:'advance',evidence:main.response}]});
  const {dir}=make('last');
  save(dir,{...serial,previous:next.reference});
  assert.ok(promises.episodeCoverage(dir).findings.some(f=>f.code==='carry_unanswered'));
  save(dir,{...serial,previous:next.reference,incoming:[{source,action:'answer',evidence:main.payoff}]});
  assert.equal(promises.episodeCoverage(dir).status,'linked');
  writeFileSync(join(origin.dir,'story-stages.json'),JSON.stringify({...storyStages,goal:'An unrelated goal'}));
  assert.ok(promises.episodeCoverage(dir).findings.some(f=>f.code==='carry_source_uncertain'));
});

test('draft checks warn without saving or holding a handoff',async t=>{
  const {episode}=workspace(t)('draft');
  const {document}=synopsisFixture({promises:{...plan,main:{...main,setup:{beat:1,quote:'A blue key'}}}});
  const saved=await call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:null,storyStages});
  const preview=await call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:saved.files[0].afterSha256,
    synopsis:{content:document,expectedSha256:null},dryRun:true});
  assert.ok(preview.warnings.some(f=>f.code==='promise_anchor_missing'));
  assert.equal((await call('story_read',{episode})).synopsis.content,null);
});

test('a successor cannot certify an unreviewed, disputed or dropped cue',async t=>{
  const make=workspace(t), first=make('before'), second=make('after');
  const serial={...plan,continuity:'serial'};
  const {story}=save(first.dir,{...serial,outgoing:[{kind:'cliffhanger',id:'walk',question:'Can she get home?',cue:main.response}]});
  async function complete({episode},extra) {
    const revision=(await call('production_workflow',{episode,action:'status'})).authoringStatus.storyRevision;
    const promiseRead=read(['fare','gift']);
    if (extra) {
      promiseRead.observations.push(extra.observation);
      promiseRead.comparisons.push({subject:extra.subject,observations:[4],assessment:extra.assessment,reason:extra.reason});
    }
    return call('production_workflow',{episode,action:'complete',authoringStage:'story',expectedRevision:revision,
      decisionRead:{...readFixture(revision),promiseRead}});
  }
  const previous={episode:'before',storyRevision:(await complete(first)).authoringStatus.storyRevision};
  save(second.dir,{...serial,previous,incoming:[{source:{...previous,id:'walk'},action:'answer',evidence:main.setup}]});
  const answer={subject:'in:before:walk',observation:{role:'evidence',at:'fare',text:'Another fare.',quote:main.setup.quote},
    assessment:'supported',reason:'She found another fare.'};
  assert.equal((await complete(second,answer)).promiseCoverage.interpretation,'not_reviewed');
  const cue={subject:'out:walk',observation:{role:'cue',at:'gift',quote:'walks home',text:'She walks.'},
    assessment:'disputed',reason:'Nothing prevents her walking.'};
  await complete(first,cue);
  const status=async()=> (await call('story_read',{episode:second.episode})).promiseCoverage;
  assert.ok((await status()).findings.some(f=>f.code==='carry_source_uncertain'));
  await complete(first,{...cue,assessment:'supported',reason:'Her walk has begun.'});
  assert.equal((await status()).interpretation,'supported');
  const current=board(story.option.beats[0].quote);
  writeFileSync(join(first.dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  assert.ok((await status()).findings.some(f=>f.code==='carry_source_uncertain'));
});

test('the blind export hides cast IDs and the board check names the broken shot',async t=>{
  const {dir}=workspace(t)('blind');
  const {story}=save(dir);
  const current=board(story.option.beats[0].quote);
  current.STRUCTURE.scenes[0].summary='Two riders';
  Object.assign(current.SCENES[0],{summary:'One fare',type:'points',narration:[{speaker:'hidden_identity',delivery:'on_screen',tts:'Hello.'}]});
  writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  const cli=fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url));
  const text=execFileSync(process.execPath,[cli,dir,'--text'],{encoding:'utf8'});
  assert.match(text,/Hello/);
  assert.doesNotMatch(text,/hidden_identity|Who gets to ride|walks home/);
  const checked=await ROUTES.storyboard_check({path:dir});
  assert.match(checked.content[0].text,/gift on s0001/);
});

test('the audience sees only the selected graphic beats or supplied recording action',t=>{
  const {dir}=workspace(t)('route');
  const {story}=save(dir), current=board(story.option.text), shot=current.SCENES[0];
  const cli=fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url));
  function check() {
    writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
    const text=execFileSync(process.execPath,[cli,dir,'--text'],{encoding:'utf8'});
    assert.doesNotMatch(text,/walks home/);
    assert.ok(promises.episodeCoverage(dir,{board:current}).findings.some(f=>f.code==='promise_shot_missing'));
    return text;
  }
  shot.shot={render:{mode:'motion_html'},motionGraphic:{beats:[{action:'One bus fare, two riders;'}]}};
  assert.match(check(),/One bus fare/);
  shot.visual={source:'recording',action:'Recorded fare only.'};
  assert.match(check(),/Recorded fare only/);
  shot.performance=[{kind:'action',text:story.option.text}];
  for (const visual of [shot.visual,{}]) {
    shot.visual=visual;
    writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
    assert.throws(()=>execFileSync(process.execPath,[cli,dir,'--text'],{stdio:'pipe'}),/Reconcile the authored action/);
  }
});

test('board completion never credits a CTA or a plant heard after its payoff',async t=>{
  t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  const {dir,episode}=workspace(t)('cta');
  const {story,scenario,fixture}=save(dir);
  const current=board(story.option.text), shot=current.SCENES[0];
  Object.assign(current.STORY,{hookContractVersion:1,primaryHookType:'in_medias_res'});
  Object.assign(current.STRUCTURE.scenes[0],{summary:'Two riders',exitTransition:{transition:'end'}});
  Object.assign(shot,{type:'points',summary:'One fare',beat:'cta',visual:{characters:[],picture:'recording',
    source:'recording',clip:'demo.mp4',shot:'A coin',action:story.option.text}});
  const complete=async(stage,promiseRead,adaptation={})=>{
    const status=(await call('production_workflow',{episode,action:'status'})).authoringStatus;
    const revision=stage==='story' ? status.storyRevision : status.boardRevision;
    const account=readFixture(revision,adaptation.beatQuotes?.[1]);
    if (stage==='storyboard') account.cutReview=ticketCutReview();
    if (fixture.beats[0].events.length>1)
      account.knowledge.push({at:'voice',actor:'courier',quote:line,stance:'ordinary',reason:'She counts her own fare.',verdict:'supported'});
    return (await call('production_workflow',{episode,action:'complete',authoringStage:stage,expectedRevision:revision,
      decisionRead:{...account,promiseRead,...adaptation}})).promiseCoverage;
  };
  const direct=async (reading,adaptation)=>{
    writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
    return complete('storyboard',reading,adaptation);
  };
  await complete('story',read(['fare','gift']));
  const reading=read(['s0001','s0001']);
  await assert.rejects(direct(reading),/knowledge_placement/);
  shot.beat='body';
  writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[cycle('first',['s0001'])]}));
  assert.equal((await direct(reading)).interpretation,'supported');
  const approved=(await call('production_workflow',{episode,action:'status'})).authoringStatus;
  assert.equal(approved.validatedRevisions.storyboard,approved.boardRevision);
  shot.edit={in:1,out:2};
  assert.notEqual(promises.episodeCoverage(dir,{board:current}).interpretation,'supported');
  delete shot.edit;
  assert.equal(promises.episodeCoverage(dir,{board:current}).interpretation,'supported');
  const objection=read(['fare','gift']);
  objection.comparisons[0].assessment='disputed';
  const resubmitted=await complete('story',objection);
  assert.equal(resubmitted.stage,'story');
  assert.equal(resubmitted.interpretation,'disputed');
  await complete('story',read(['fare','gift']));
  const picture=current.STRUCTURE.scenes[0].pictureBeats[0];
  const adapted=async (passage,payoff,response)=>{
    const copy=structuredClone(reading);
    copy.observations[1].quote=payoff;
    copy.observations[2].quote=response;
    picture.scenarioEvidence={gift:passage};
    shot.visual.action=story.events[0].text+' '+passage;
    return direct(copy,{beatQuotes:[story.events[0].text,passage],cost:response,adaptations:[
      {key:'gift',sourceQuote:story.events[1].text,shotQuote:passage,equivalent:true,reason:'Same action and consequence.'}]});
  };
  assert.equal((await adapted('she pays his, walks home!','walks home','she pays his')).interpretation,'disputed');
  assert.equal((await adapted('walks home, she pays his.','she pays his','walks home')).status,'needs_attention');
  assert.equal((await adapted('집까지 걷는다. 아이 몫을 낸다.','아이 몫을 낸다','집까지 걷는다')).status,'needs_attention');
  assert.equal((await adapted('아이 몫을 낸다. 집까지 걷는다.','아이 몫을 낸다','집까지 걷는다')).interpretation,'supported');
  delete picture.scenarioEvidence;
  const line='I have one coin.';
  Object.assign(fixture,{expression:'mixed',premise:'Two riders have one fare.',viewerExperience:'Who gets to ride?',
    message:'Someone pays for each choice.',endingReason:'Walking home reveals her cost.'});
  fixture.beats[0].events.push({kind:'dialogue',key:'voice',character:'courier',to:'audience',knowledge:{stance:'ordinary'},text:line,delivery:'on_screen',basis:'invented'});
  fixture.setups=[{open:1,pay:2,openEvent:'voice',payEvent:'gift',detail:'One coin',reinterpretation:'It buys his ride.'}];
  writeFileSync(join(dir,'scenario.md'),scenario.replace(/\{"primaryHookType".*\}/,JSON.stringify(fixture)));
  await complete('story',read(['fare','gift']));
  current.STRUCTURE.scenes[0].pictureBeats[0].scenarioEvents=['fare','voice','gift'];
  shot.visual={characters:['courier']};
  shot.shot={size:'medium',feel:'Anxiety',info:'There is only one fare.'};
  shot.shot.directedFor=shot.shot.intentKey=intentKey(shot);
  current.STRUCTURE.scenes[0].render={mode:'generated_video',purpose:'live_action',reason:'A courier speaks.'};
  shot.narration=[{speaker:'courier',delivery:'on_screen',tts:line}];
  reading.observations.push({at:'s0001',role:'setup',text:'One coin.',quote:line});
  reading.comparisons.push({subject:'plant:1',observations:[4,2],assessment:'supported',reason:'She pays the fare.'});
  await assert.rejects(direct(reading),/knowledge_placement/);
  shot.performance=[{kind:'action',text:story.events[0].text},{kind:'dialogue',character:'courier',to:'audience',group:1},
    {kind:'action',text:story.events[1].text}];
  assert.equal((await direct(reading)).interpretation,'supported');
  for (const listener of ['unidentified','self','courier',undefined]) {
    shot.performance[1].to=listener;
    await assert.rejects(direct(reading),/knowledge_placement/);
  }
  shot.performance[1].to='audience';
  shot.performance.push({...shot.performance[1],to:'courier'});
  await assert.rejects(direct(reading),/knowledge_placement/);
  const cli=fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[cli,dir,'--text'],{stdio:'pipe'}),/each spoken group once/);
  shot.performance.pop();
  shot.narration.push({speaker:'courier',delivery:'on_screen',tts:'A second line.'});
  writeFileSync(join(dir,'scenes.js'),Object.entries(current).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  assert.throws(()=>execFileSync(process.execPath,[cli,dir,'--text'],{stdio:'pipe'}),/each spoken group once/);
});

test('a quotation follows its actual words across the cut in a spoken answer',()=>{
  const question='Who found it?', line='It was the gardener.';
  const intent={...plan,main:{question,setup:{beat:1,quote:question},payoff:{beat:2,quote:'the gardener'}}};
  const option={promises:intent,beats:[{quote:question},{quote:line}]};
  const draft={synopsisBeatEvents:['ask','reply'],beats:[{events:[{kind:'action',key:'ask',text:question}]},
    {events:[{kind:'dialogue',key:'reply',character:'guest',to:'host',delivery:'on_screen',text:line}]}]};
  const current=board(question);
  current.STRUCTURE.scenes[0].pictureBeats=[{key:'seat',scenarioEvents:['ask']},{key:'answer',scenarioEvents:['reply']}];
  for (const [id,tts] of [['s0002','It was'],['s0003','the gardener.']]) {
    current.SCENES.push({id,scene:1,type:'points',pictureBeat:id==='s0002'?'answer':'tail',
      performance:[{kind:'dialogue',character:'guest',group:1,to:'host'}],narration:[{speaker:'guest',delivery:'on_screen',tts}]});
  }
  const compare=at=>promises.coverage({stage:'storyboard',option,draft,revision:'test',
    shots:(keys,events)=>continuity.promiseShots(current,keys,events),
    reading:{revision:'test',readerId:'test-reader',promiseRead:{observations:[
      {at:'s0001',text:question,role:'setup',quote:question},
      {at,text:'The gardener found it.',role:'payoff',quote:'the gardener'}],
    comparisons:[{subject:'main',assessment:'supported',observations:[1,2],reason:'The reply names the gardener.'}]}}});
  const result=compare('s0003');
  assert.equal(result.interpretation,'supported');
  assert.deepEqual(result.subjects[0].endpoints[1].shotIds,['s0003']);
  assert.equal(compare('s0002').interpretation,'disputed');
  intent.main.payoff.quote='It was the gardener';
  assert.deepEqual(compare('s0003').subjects[0].endpoints[1].shotIds,['s0002','s0003']);
  assert.equal(compare('s0003').interpretation,'supported');
  const earlier='I spoke to the gardener.';
  current.SCENES[1].narration[0].tts=earlier;
  current.SCENES[2].narration[0].tts=line;
  option.beats[1].quote=draft.beats[1].events[0].text=earlier+' '+line;
  assert.deepEqual(compare('s0003').subjects[0].endpoints[1].shotIds,['s0003']);
  assert.equal(compare('s0002').interpretation,'disputed');
  assert.equal(compare('s0003').interpretation,'supported');
  current.SCENES[2].beat='cta';
  assert.equal(compare('s0003').status,'needs_attention');
});

test('a translated picture cue still needs the keyed source action in performance order',async()=>{
  const {promiseShots}=await import('../../skills/storyboard/references/scenario-continuity.js');
  const source='Elle prend le billet.', evidence='She takes the ticket.';
  const row={kind:'action',key:'take',text:source};
  const owner={id:'s1',index:0,playback:0,action:evidence,performance:[row]};
  const placements=new Map([['take',[{scene:1,owners:[owner],evidence,position:0,picture:0}]]]);
  const events=new Map([['take',{kind:'action',text:source}]]);
  const find=()=>promiseShots({SCENES:[{id:'s1'}]},['take'],events,placements).get('take').passages;
  assert.deepEqual(find(),[evidence]);
  row.key='return';
  assert.deepEqual(find(),[]);
  row.key='take';
  row.text='Elle attend.';
  assert.deepEqual(find(),[]);
  row.text=source;
  owner.action='She drops the ticket.';
  assert.deepEqual(find(),[]);
});
