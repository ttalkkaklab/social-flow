import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import locations from '../../skills/storyboard/references/location-assets.js';
import requireBoard from '../../skills/_shared/episode-authoring/storyboard.js';
import performance from '../../skills/storyboard/references/story-performance.js';
import pacing from '../../skills/storyboard/references/story-pacing.js';
import {ROUTES} from '../dist/handlers.js';
import {manageProject} from '../dist/project.js';
import {setupProject,synopsisFixture,readFixture} from './workflow-fixture.mjs';
import {manageWorkflow} from '../dist/production-workflow.js';

const {analysePacing} = pacing;
const action = (key,text) => ({key,kind:'action',text});
const change = (at,level='cycle') => ({at,level,change:'The viewer now sees '+at,question:'Will the child make the bus?',
  stakes:'Missing the last bus',answer:'The courier intervenes at '+at,next:'Who gets home?'});
const codes = report=>report.findings.map(f=>f.code);
const build = (estimates,turns,profile='fast_serial_drama') => ({
  beats:Object.keys(estimates).map(key=>({events:[action(key,'The camera shows '+key)]})),pacing:{profile,estimates,turns},
});

test('each clock crosses scenes, closes its own tier and includes the unresolved tail',()=>{
  for (const [profile,max] of Object.entries({short_comedy:10,short_drama:15,fast_serial_drama:30,fantasy:30,
    mystery:30,romance:40,emotional_drama:60})) {
    for (const extra of [0,0.01]) {
      const result = analysePacing(build({a:max+extra},[change('a')],profile));
      assert.equal(codes(result).includes('pacing_cycle'),extra>0);
      assert.equal(codes(result).includes('pacing_micro'),max+extra>10);
    }
  }
  const plan = build({a:10,b:20,c:30,d:30},[change('a','micro'),change('b'),change('c'),change('d')]);
  assert.deepEqual(codes(analysePacing(plan)),Array(3).fill('pacing_micro'));
  plan.beats.push({events:[action('e','The room goes dark.')]});
  plan.pacing.estimates.e = 1;
  const timed = analysePacing(plan);
  assert.equal(timed.policy.target,22);
  assert.ok(codes(timed).includes('pacing_major'));
  assert.deepEqual(timed.windows.filter(w=>w.level==='cycle').map(w=>w.seconds),[30,30,30,1]);
  plan.pacing.turns[2].level='major';
  assert.ok(!codes(analysePacing(plan)).includes('pacing_major'));
});

test('a repeated refusal does not buy more time, a costly new choice can',()=>{
  const data = build({order:24,refusal:24,again:24,child:24},[change('order'),change('refusal'),change('again'),change('child')]);
  const rows = data.beats.map(b=>b.events[0]);
  rows[1].text='The keeper refuses to ring the bell.';
  rows[2].text='The keeper shakes his head again.';
  const reading = {observations:rows.map(e=>({at:e.key,quote:e.text,reading:'The public cue is '+e.key,
    level:e.key==='again'?'repeat':'cycle',engagement:'invested',interest:'Will he lose the child?'}))};
  const slow = analysePacing(data,{reading});
  assert.ok(['pacing_reader_disagrees','pacing_cycle','pacing_major'].every(c=>codes(slow).includes(c)));
  assert.equal(slow.longest[0].seconds,48);
  rows[2].text='The keeper gives up his title to free the child.';
  Object.assign(reading.observations[2],{level:'major',reading:'He gives up his rank.',quote:rows[2].text});
  data.pacing.turns[2].level='major';
  assert.equal(analysePacing(data,{reading}).status,'reviewed');
  rows[2].text=rows[1].text;
  assert.ok(codes(analysePacing(data)).includes('pacing_repeat'));
});

test('only a grounded exception for the actual interval protects an earned hold',()=>{
  const data = build({choice:5,breath:9,bow:24},[change('choice'),change('bow')]);
  const observations = data.beats.filter((_,i)=>i!==1).map(b=>({at:b.events[0].key,quote:b.events[0].text,
    reading:'The accusation falters at '+b.events[0].key,level:'cycle',engagement:'invested',interest:'Will she apologize?'}));
  const hold={level:'cycle',from:'choice',to:'bow',at:'breath',quote:data.beats[1].events[0].text,reason:'She cannot bring herself to answer.'};
  assert.equal(analysePacing(data,{reading:{observations,holds:[hold]}}).status,'reviewed');
  for (const patch of [{at:'choice'},{to:'breath'},{quote:'missing'},{level:'major'}])
    assert.equal(analysePacing(data,{reading:{observations,holds:[{...hold,...patch}]}}).status,'revise');
});

test('speech, linked action, silence, draft errors and echo order',()=>{
  const data=build({look:4,pay:6},[change('pay')]);
  data.beats[0].events[0].withGroup=1;
  data.beats[0].events.push({key:'line',kind:'dialogue',text:'If only I could.',group:1});
  data.pacing.echoes=[{plant:'line',payoff:'pay',first:'She lacks a gift.',truth:'She hides one.',performance:'Meet his eyes.'}];
  assert.equal(analysePacing(data).seconds,10);
  assert.equal(analysePacing(data).timeline.length,2);
  data.pacing.estimates.line=20;
  assert.equal(analysePacing(data).seconds,26);
  data.pacing.echoes[0].plant='pay';
  assert.ok(codes(analysePacing(data)).includes('pacing_echo'));
  delete data.pacing.estimates.pay;
  assert.ok(codes(analysePacing(data)).includes('pacing_unknown_time'));
  assert.equal(analysePacing({beats:[]}),undefined);
});

test('board clocks follow performed spans, inserted playback and trims and refuse missing placements',()=>{
  const data=build({start:1,exit:2},[change('exit')]);
  const cards=data.beats.map(({events:[e]},i)=>({id:'s'+i,scene:1,type:'points',duration:14,pictureBeat:e.key,visual:{action:e.text}}));
  const board={STORY:{authoring:'story-first'},SCENES:cards,STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,
    pictureBeats:cards.map(c=>({key:c.pictureBeat,scenarioEvents:[c.pictureBeat]}))}]}};
  const staged=structuredClone(board);
  staged.SCENES.forEach(c=>delete c.duration);
  const [scene]=staged.STRUCTURE.scenes;
  scene.videoDirection={h3Pacing:{seconds:12}};
  const silent=analysePacing(data,{board:staged});
  assert.deepEqual(silent.timeline.map(e=>e.end),[4,12.25]);
  scene.parts=[{from:'s1',videoDirection:{durationSeconds:13}}];
  assert.deepEqual(analysePacing(data,{board:staged}).timeline.map(e=>e.end),[12.25,25.25]);
  delete scene.videoDirection;
  assert.ok(codes(analysePacing(data,{board:staged})).includes('pacing_unknown_time'));
  cards.push({id:'extra',type:'broll',after:0,duration:6},{id:'end',type:'outro',duration:10});
  const report=analysePacing(data,{board});
  assert.equal(report.seconds,34,JSON.stringify(report));
  assert.ok(codes(report).includes('pacing_cycle'));
  cards[0].edit={in:0,out:9};
  assert.equal(analysePacing(data,{board}).seconds,29);
  const {boardDirection}=requireBoard;
  const signed=JSON.stringify(boardDirection(board,{paced:true}));
  const legacy=JSON.stringify(boardDirection(board));
  cards[0].edit.out=13;
  assert.notEqual(JSON.stringify(boardDirection(board,{paced:true})),signed);
  assert.equal(JSON.stringify(boardDirection(board)),legacy);
  const cue='The child uses the last ticket.';
  cards[1].visual.action=cue;
  board.STRUCTURE.scenes[0].pictureBeats[1].scenarioEvidence={exit:cue};
  const measurement={source:'edit-1',scenarioSha256:'match',durationSeconds:65,ends:{start:3,exit:28}};
  const reading={observations:[{at:'exit',quote:cue,reading:'She cannot go home.',level:'cycle',
    engagement:'invested',interest:'How will she return?'}],holds:[{level:'cycle',from:'exit',to:'exit',
      at:'exit',quote:cue,reason:'She remains in the frame as the bus leaves.'}]};
  const edit=analysePacing(data,{board,measurement,scenarioSha256:'match',reading});
  assert.equal(edit.status,'reviewed',JSON.stringify(edit.findings));
  assert.equal(edit.windows.find(w=>w.level==='cycle' && w.partial).seconds,37);
  cards[1].visual.action='Completely changed ending.';
  assert.ok(codes(analysePacing(data,{board})).includes('pacing_placement'));
});

test('a whispered repetition can accompany a costly choice, lost engagement cannot',()=>{
  const data=build({hand:16,escape:16},[change('hand'),change('escape')]);
  const first=data.beats[0].events;
  first[0].withGroup=1;
  first.push({kind:'dialogue',key:'ban',text:'No one passes.',character:'keeper',group:1});
  const observations=data.beats.map(({events:[e]})=>({at:e.key,reading:'I see '+e.key,quote:e.text,level:'cycle',
    engagement:'invested',interest:'Can he save her?'}));
  observations.push({at:'ban',level:'repeat',quote:'No one passes.',reading:'His words do not change.'});
  const read=()=>analysePacing(data,{reading:{observations}});
  assert.equal(read().status,'reviewed');
  assert.deepEqual(read().windows.filter(w=>w.level==='cycle').map(w=>w.seconds),[16,16]);
  observations[2].engagement='lost';
  assert.ok(codes(read()).includes('pacing_cycle'));
});

test('a repeated interpretation, lost interest, spoiled secret or missed acting cue cannot certify a turn',()=>{
  const data=build({cover:16,smile:16,child:16},[change('cover'),change('smile'),change('child')]);
  const truth='The keeper spares the sleeping wolf.';
  data.pacing.echoes=[{plant:'cover',payoff:'child',first:'He protects his bell.',truth,performance:'He winds wool around the bell.'}];
  data.pacing.performances=[{at:'smile',via:'silence',trigger:'She looks back.',intent:'Reassure her.',
    cue:'He smiles at the girl.',response:'She takes a step.',withoutLine:'She trusts the keeper.'}];
  const observations=data.beats.map(({events:[e]},i)=>({at:e.key,quote:e.text,reading:['He protects his bell.',
    'He waves the child forward.','The wolf sleeps through the crossing.'][i],
    level:'cycle',engagement:'invested',interest:'Can the child get across?'}));
  Object.assign(observations[0],{impression:'open'});
  Object.assign(observations[1],{delivery:'landed',noticed:'He smiles back at her.'});
  Object.assign(observations[2],{payoff:'reinterpreted',reread:truth});
  const check=()=>analysePacing(data,{reading:{observations}});
  assert.equal(check().status,'reviewed');
  for (const [i,patch,code] of [
    [0,{reading:truth},'exposed'],[0,{impression:'exposed'},'exposed'],
    [1,{engagement:'lost'},'reader_disagrees'],[1,{delivery:'telegraphed'},'delivery'],
    [1,{reading:observations[0].reading},'repeat'],[2,{payoff:'unchanged'},'reinterpretation'],
  ]) {
    const original=observations[i];
    observations[i]={...original,...patch};
    assert.ok(codes(check()).includes('pacing_'+code),code);
    if (i===1) assert.ok(codes(check()).includes('pacing_cycle'));
    observations[i]=original;
  }
  data.pacing.turns.pop();
  observations[2].level='unclear';
  assert.ok(codes(check()).includes('pacing_reinterpretation'));
});

test('independent H3 calls include the minimum take before trims',()=>{
  const data=build({a:1,b:1,c:1,d:1,e:1,f:1},[change('f')]);
  const cards=data.beats.map(({events:[e]})=>({id:e.key,pictureBeat:e.key,visual:{action:e.text},scene:1,duration:1}));
  const board={STORY:{authoring:'story-first',shotVideoVersion:2},
    PRODUCTION:{videoModel:{model:'minimax-h3',engine:'astra-genai'}},SCENES:cards,
    STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,pictureBeats:cards.map(c=>({key:c.id,scenarioEvents:[c.id]}))}]}};
  const report=analysePacing(data,{board});
  assert.equal(report.seconds,31,JSON.stringify(report.findings));
  assert.ok(codes(report).includes('pacing_cycle'));
  cards.forEach(c=>delete c.duration);
  assert.equal(analysePacing(data,{board}).seconds,31);
  cards[0].edit={in:0,out:2};
  assert.equal(analysePacing(data,{board}).seconds,27.833333);
  delete board.STORY.shotVideoVersion;
  cards.splice(3);
  data.beats.splice(3);
  data.pacing.estimates={a:2,b:2,c:2};
  data.pacing.turns=[change('c')];
  board.STRUCTURE.sequences[0].scenes=[1,2,3];
  board.STRUCTURE.scenes=cards.map((c,i)=>{
    delete c.edit;
    c.scene=i+1;
    return {no:c.scene,videoDirection:{h3Pacing:{seconds:10}},pictureBeats:[{key:c.id,scenarioEvents:[c.id]}]};
  });
  const paced=analysePacing(data,{board});
  assert.equal(paced.seconds,30.375);
  assert.ok(codes(paced).includes('pacing_cycle'));
});

test('staged actions keep their own endpoints through edits and inserts',()=>{
  const data=build({a:5,b:5,c:10},[change('a'),change('c')]);
  const events=data.beats.map(beat=>beat.events[0]);
  const board={STORY:{authoring:'story-first'},STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,pictureBeats:[
    {key:'start',scenarioEvents:['a','b']},{key:'end',scenarioEvents:['c']}]}]},
    SCENES:[{id:'first',type:'points',scene:1,pictureBeat:'start',duration:10,
      visual:{action:events[0].text+' '+events[1].text},
      performance:events.slice(0,2).map((e,i)=>({...e,durationSeconds:i?8:2}))},
    {id:'last',type:'points',scene:1,pictureBeat:'end',duration:10,visual:{action:events[2].text}},
    {id:'insert',type:'broll',duration:14,after:0}]};
  const check=()=>analysePacing(data,{board});
  assert.deepEqual(check().timeline?.map(e=>e.end),[2,10,34],JSON.stringify(check().findings));
  assert.ok(codes(check()).includes('pacing_cycle'));
  board.SCENES[0].edit={in:3,out:10};
  assert.ok(codes(check()).includes('pacing_trim'));
  const measured=analysePacing(data,{board,scenarioSha256:'abc',measurement:{
    source:'test',scenarioSha256:'abc',durationSeconds:34,ends:{a:2,b:10,c:34}}});
  assert.ok(codes(measured).includes('pacing_trim'));
  board.SCENES[0].edit={in:0,out:6};
  assert.ok(codes(check()).includes('pacing_trim'));
});

test('a short line and a concurrent long gesture survive different edit intervals',()=>{
  const line={key:'go',kind:'dialogue',text:'Go.',character:'sister',group:1};
  const pin={...action('pin','She fastens his brooch.'),withGroup:1,durationSeconds:8};
  const card={id:'station',scene:1,type:'points',pictureBeat:'leave',duration:8,
    visual:{action:pin.text},performance:[line,pin],openingSound:{atSeconds:2.2,description:'A horn.'},
    narration:[{speaker:'sister',tts:line.text,spokenSeconds:1,delivery:'on_screen'}]};
  const data={...build({go:1,pin:8},[change('go')]),beats:[{events:[line,pin]}]};
  const board={STORY:{authoring:'story-first'},SCENES:[card],STRUCTURE:{sequences:[{scenes:[1]}],
    scenes:[{no:1,pictureBeats:[{key:'leave',scenarioEvents:['go','pin']}]}]}};
  const read=()=>performance.storyPerformance(board,{audienceOnly:true}).flatMap(e=>[e.quote,...(e.sounds||[])]);
  assert.deepEqual(read(),[line.text,'A horn.',pin.text]);
  assert.deepEqual(analysePacing(data,{board}).findings,[]);
  card.edit={in:0,out:4};
  assert.deepEqual(read(),[line.text,'A horn.']);
  card.edit={in:3,out:8};
  assert.deepEqual(read(),[pin.text]);
  const measurement={source:'editor',scenarioSha256:'abc',durationSeconds:5,ends:{go:5,pin:5}};
  for (const options of [{},{measurement,scenarioSha256:'abc'}]) {
    const report=analysePacing(data,{board,...options});
    assert.ok(report.findings.some(f=>f.code==='pacing_trim' && f.where==='pacing.go'));
    assert.equal(report.status,'revise');
  }
  card.edit.in=0.5;
  assert.deepEqual(read(),[pin.text,'A horn.']);
  card.narration[0].acting={leadInSeconds:0.5,tailOutSeconds:1};
  card.edit.out=1.5;
  assert.deepEqual(read(),[line.text]);
});

test('shortening a pause preserves the quote but losing a fragment in any shot invalidates it',()=>{
  const denial={kind:'dialogue',character:'witness',key:'denial',text:'I never said she stole it.',group:1};
  const data={...build({denial:4},[change('denial')]),beats:[{events:[denial]}]};
  const cards=['I never said','she stole it.'].map((tts,i)=>({id:'s'+i,scene:1,pictureBeat:'b'+i,type:'points',duration:4,
    performance:[{kind:'dialogue',character:'witness',group:1}],edit:{in:0,out:2},
    narration:[{speaker:'witness',sentenceId:'deny',tts,spokenSeconds:2,acting:{tailOutSeconds:2}}]}));
  const board={STORY:{authoring:'story-first'},STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,
    pictureBeats:[{key:'b0',scenarioEvents:['denial']},{key:'b1'}]}]},SCENES:cards};
  const check=measurement=>analysePacing(data,{board,scenarioSha256:'abc',measurement});
  const timing={source:'trial',scenarioSha256:'abc',durationSeconds:3,ends:{denial:3}};
  assert.deepEqual(check().findings,[]);
  assert.equal(check().seconds,4);
  for (const card of cards) {
    card.edit.in=1;
    for (const report of [check(),check(timing)]) assert.ok(codes(report).includes('pacing_trim'));
    card.edit.in=0;
  }
  cards.pop();
  denial.text=cards[0].narration[0].tts;
  cards[0].edit.out=3;
  assert.deepEqual(check().findings,[]);
  assert.equal(check().timeline[0].end,2);
  cards[0].edit.out=1.5;
  assert.ok(codes(check()).includes('pacing_trim'));
});

test('a blind prefix includes heard sounds in order without leaking later audio or private notes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'sf-listen-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cards=[{id:'one',scene:1,type:'points',openingSound:{description:'A brass bell rings.',atSeconds:0},
    sound:{diegetic:'The bell stops.',reason:'secret'},performance:[action('wind','She winds the wool.'),action('wait','They wait.')]},
    {id:'two',scene:1,type:'points',openingSound:{description:'A whistle.'},performance:[action('wave','She waves.')]}];
  writeFileSync(join(dir,'scenes.js'),'window.STORY={version:"story-v2"};window.SCENES='+JSON.stringify(cards)+';');
  const read=n=>execFileSync(process.execPath,[fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url)),
    dir,'--text','--through='+n],{encoding:'utf8'});
  assert.match(read(1),/A brass bell rings/);
  assert.doesNotMatch(read(1),/stops|whistle|secret/);
  assert.match(read(2),/The bell stops/);
  assert.doesNotMatch(read(2),/whistle|secret/);
  assert.match(read(3),/A whistle/);
  cards[0].openingSound.atSeconds=8;
  cards[0].performance.forEach((e,i)=>{ e.durationSeconds=i?8:2; });
  writeFileSync(join(dir,'scenes.js'),'window.STORY={version:"story-v2"};window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(1),/brass bell/);
  assert.match(read(2),/brass bell/);
  cards[0].edit={out:5};
  writeFileSync(join(dir,'scenes.js'),'window.STORY={version:"story-v2"};window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(3),/They wait|brass bell|bell stops/);
  cards[0].openingSound.atSeconds=2.2;
  cards[0].edit.out=4;
  writeFileSync(join(dir,'scenes.js'),'window.STORY={version:"story-v2"};window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(1),/brass bell/);
  assert.match(read(2),/brass bell/);
  assert.doesNotMatch(read(2),/They wait|bell stops|whistle/);
  const cue='She looks up.';
  cards[0]={id:'one',scene:1,type:'points',visual:{action:cue},narration:[{speaker:'girl',tts:'I hear it.',acting:{visual:cue}}]};
  writeFileSync(join(dir,'scenes.js'),'window.STORY={authoring:"story-first"};window.SCENES='+JSON.stringify(cards)+';');
  assert.match(read(2),/She looks up.*\n.*I hear it/);
  const reveal='A child steps out.';
  cards[0].moments=[{id:'m1',beatKey:'b1',visible:cue},{id:'m2',beatKey:'b2',visible:reveal}];
  cards[0].visual.action=cue+' '+reveal;
  writeFileSync(join(dir,'scenes.js'),'window.STORY={authoring:"story-first",shotVideoVersion:2};'+
    'window.STRUCTURE={scenes:[{no:1,pictureBeats:[{key:"b1",sourceSpeech:{text:"I hear it."}},{key:"b2"}]}]};'+
    'window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(2),/child/);
  assert.match(read(3),/I hear it.*\n.*child/);
  cards[0].narration=['I hear','it.'].map(tts=>({sentenceId:'line',tts,speaker:'girl'}));
  cards[0].moments[1].visible='The child emerges.';
  writeFileSync(join(dir,'scenes.js'),'window.STORY={authoring:"story-first",shotVideoVersion:2};'+
    'window.STRUCTURE={scenes:[{no:1,pictureBeats:[{key:"b1",sourceSpeech:{sentenceId:"line",text:"I hear it."}},{key:"b2"}]}]};'+
    'window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(3),/child/);
  assert.match(read(4),/it.*\n.*child/);
  cards[0].moments.push({id:'m3',beatKey:'b3',visible:'The missing crown sparkles.'});
  writeFileSync(join(dir,'scenes.js'),'window.STORY={authoring:"story-first",shotVideoVersion:2};'+
    'window.STRUCTURE={scenes:[{no:1,pictureBeats:[{key:"b1",sourceSpeech:{sentenceId:"line",text:"I hear it."}}]}]};'+
    'window.SCENES='+JSON.stringify(cards)+';');
  assert.doesNotMatch(read(6),/crown/);
});

test('a shared payoff needs one new reading per plant and a reader can flag a delay anywhere',()=>{
  const story=build({lock:4,wool:7,wait:3,child:5},[change('child')]);
  story.pacing.echoes=['lock','wool'].map(plant=>({plant,payoff:'child',first:'He is stealing.',truth:'He helps.',performance:'He smiles.'}));
  const observations=story.beats.map(({events:[e]})=>({at:e.key,quote:e.text,reading:'He handles '+e.key,level:'plant',impression:'open'}));
  const final=observations.at(-1);
  Object.assign(final,{level:'cycle',engagement:'invested',interest:'Can she cross?',reread:'He kept her safe.',payoff:'reinterpreted'});
  const check=()=>analysePacing(story,{reading:{observations}});
  assert.ok(codes(check()).includes('pacing_reinterpretation'));
  final.rereads=[{plant:'lock',payoff:'reinterpreted',reread:'He left her a way out.'},
    {plant:'wool',payoff:'reinterpreted',reread:'He kept her footsteps quiet.'}];
  observations[2].level='repeat';
  assert.equal(check().status,'reviewed');
  assert.equal(check().unplanned[0].at,'wait');
  Object.assign(observations[2],{impression:'exposed',delivery:'telegraphed'});
  assert.ok(codes(check()).includes('pacing_exposed'));
  assert.ok(codes(check()).includes('pacing_delivery'));
  observations[2].engagement='lost';
  assert.ok(codes(check()).includes('pacing_interest'));
});

test('episode tools bind the cold read to the revision, keep notes private and recheck a measured cut',async t=>{
  t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  const workspace=mkdtempSync(join(tmpdir(),'sf-tempo-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace);
  const {episode}=manageProject({action:'episode',workspace,topic:'ticket'});
  const dir=join(episode,'storyboard'),path=join(dir,'scenario.md');
  const tool=async(name,args)=>JSON.parse((await ROUTES[name](args)).content[0].text);
  const plan=synopsisFixture(),turn=change('gift');
  const script={primaryHookType:'in_medias_res',synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],
    beats:[{events:plan.events}],pacing:{profile:'fast_serial_drama',estimates:{fare:3,gift:29},turns:[turn],
      echoes:[{plant:'fare',payoff:'gift',first:'The courier has a seat.',truth:'hidden-answer',performance:'She steps back.'}]}};
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  writeFileSync(path,'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify(script)+'\n```\n');
  const read=await tool('story_read',{episode});
  const checked=await tool('scenario_check',{path});
  assert.equal(checked.pacing.seconds,32);
  assert.ok(codes(checked).includes('pacing_cycle'));
  assert.equal(read.pacing.status,'revise');
  const first=await tool('scenario_check',{path,throughEvent:1});
  assert.deepEqual(Object.keys(first),['audienceText']);
  assert.doesNotMatch(first.audienceText,/hidden-answer|walks home/);
  const revision=manageWorkflow({episode,action:'status'}).authoringStatus.storyRevision;
  const completion={episode,action:'complete',authoringStage:'story',expectedRevision:revision,decisionRead:readFixture(revision)};
  await assert.rejects(tool('production_workflow',completion),/pacing_read/);
  const observations=plan.events.map((e,i)=>({at:e.key,quote:e.text,reading:i?'She walks.':'Both want to ride.',
    level:i?'cycle':'plant',engagement:'invested',impression:i?undefined:'open',interest:'Who will give up the seat?'}));
  completion.decisionRead.pacingRead={observations};
  await assert.rejects(tool('production_workflow',completion),/pacing_reinterpretation/);
  observations[1].payoff='reinterpreted';
  observations[1].reread='The coin was meant for him.';
  completion.decisionRead.pacingRead.holds=[{level:'cycle',from:null,to:'gift',at:'fare',quote:plan.events[0].text,
    reason:'She compares two faces before giving up the seat.'}];
  await tool('production_workflow',completion);
  const reread=await tool('scenario_check',{path});
  assert.equal(reread.pacing.status,'reviewed');
  assert.ok(!codes(reread).includes('pacing_cycle'));
  assert.equal((await tool('story_read',{episode})).pacing.status,'reviewed');
  const pacingTiming={source:'edit-3',scenarioSha256:read.detail.sha256,durationSeconds:99,ends:{fare:6,gift:99}};
  const cut=await tool('scenario_check',{path,pacingTiming});
  assert.ok(codes(cut).includes('pacing_major'));
  assert.equal(cut.pacing.clock,'measured');
  pacingTiming.ends.gift=4;
  assert.ok(codes(await tool('scenario_check',{path,pacingTiming})).includes('pacing_measurement'));
  const board={STORY:{version:'story-v2',authoring:'story-first'},PRODUCTION:{mode:'full_video'},
    STRUCTURE:{version:'structure-v1',sequences:[{id:'s',scenes:[1]}],scenes:[{no:1,place:'Station',time:'Morning',summary:plan.option.text,render:{mode:'generated_video',purpose:'live_action',reason:'Capture the choice.'},
      directionDefaults:{cameraMoves:[]},pictureBeats:[{key:'fare',scenarioEvents:['fare','gift'],opening:'Two riders.'}],
      exitTransition:{transition:'end'}}]},
    SCENES:[{id:'s0001',scene:1,type:'points',summary:plan.option.text,pictureBeat:'fare',shot:{size:'cu',angle:'eye'},duration:10,
      visual:{character:[],action:plan.option.text}}]};
  const save=()=>writeFileSync(join(dir,'scenes.js'),Object.entries(board).map(([key,v])=>'window.'+key+'='+JSON.stringify(v)+';').join('\n'));
  save();
  const boardRevision=manageWorkflow({episode,action:'status'}).authoringStatus.boardRevision;
  const handoff={episode,action:'complete',authoringStage:'storyboard',expectedRevision:boardRevision,
    decisionRead:readFixture(boardRevision)};
  await assert.rejects(tool('production_workflow',handoff),/pacing_read/);
  handoff.decisionRead.pacingRead={observations};
  await tool('production_workflow',handoff);
  const readPacing=async()=> (await tool('storyboard_read',{path:dir,level:'scenes',includeTechniques:false})).pacing;
  assert.equal((await readPacing()).status,'reviewed');
  const modelFile=join(episode,'.work','model-settings.json');
  const original=readFileSync(modelFile,'utf8'),snapshot=JSON.parse(original);
  snapshot.config.models.video={engine:'astra-genai',model:'minimax-h3',operation:'image'};
  writeFileSync(modelFile,JSON.stringify(snapshot));
  const changed=manageWorkflow({episode,action:'status'}).authoringStatus;
  assert.notEqual(changed.boardRevision,boardRevision);
  assert.equal(changed.validatedRevisions.storyboard,null);
  assert.equal((await readPacing()).status,'provisional');
  writeFileSync(modelFile,original);
  assert.equal((await readPacing()).status,'reviewed');
  board.SCENES[0].edit={in:0,out:9};
  save();
  assert.equal((await readPacing()).status,'provisional');
  writeFileSync(path,readFileSync(path,'utf8')+'\n');
  assert.ok(codes(await tool('scenario_check',{path,pacingTiming})).includes('pacing_measurement'));
  assert.equal((await tool('story_read',{episode})).pacing.status,'revise');
});
