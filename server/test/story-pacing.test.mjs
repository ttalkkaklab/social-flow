import {intentKey} from '../dist/viewer-intent.js';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import locations from '../../skills/storyboard/references/location-assets.js';
import requireBoard from '../../skills/_shared/episode-authoring/storyboard.js';
import performance from '../../skills/storyboard/references/story-performance.js';
import pacing from '../../skills/storyboard/references/story-pacing.js';
import cycles from '../../skills/storyboard/references/story-cycles.js';
import {ROUTES} from '../dist/handlers.js';
import {manageProject} from '../dist/project.js';
import {setupProject,synopsisFixture,fictionRead,cycle,ticketCutReview} from './workflow-fixture.mjs';
import {manageWorkflow,requirePromptHandoff,selectedFlowDurations} from '../dist/production-workflow.js';

const {analysePacing} = pacing;
const action = (key,text) => ({key,kind:'action',text});
const change = (at,level='cycle') => ({at,level,change:'The viewer now sees '+at,question:'Will the child make the bus?',
  stakes:'Missing the last bus',answer:'The courier intervenes at '+at,next:'Who gets home?'});
const codes = report=>report.findings.map(f=>f.code);
const build = (estimates,turns,profile='fast_serial_drama') => ({
  beats:Object.keys(estimates).map(key=>({events:[action(key,'The camera shows '+key)]})),pacing:{profile,estimates,turns},
});

test('a rapid chain needs an observed motive and the action caused by each answer',()=>{
  const data=build({ask:2,fail:2,look:1,wait:12,walk:2,arrive:4},[change('fail'),change('look','micro'),change('arrive')]);
  data.beats[1].events[0].requires=['ask'];
  data.beats[2].events[0].requires=['fail'];
  data.beats[4].events[0].requires=['look'];
  data.beats[5].events[0].requires=['walk'];
  const reading={observations:data.pacing.turns.map(t=>({at:t.at,level:t.level,reading:t.change,
    quote:'The camera shows '+t.at,engagement:'invested',interest:'What will she do now?'}))};
  const check=()=>analysePacing(data,{reading,required:true});
  data.pacing.version=2;
  assert.ok(codes(check()).includes('pacing_link'));
  data.pacing.links=[{from:null,at:'ask',because:'She needs a ride.'},
    {from:'fail',at:'walk',because:'She missed the coach and must go on foot.'}];
  reading.links=data.pacing.links.map(({from,at})=>({from,at,quote:'The camera shows '+at,
    cue:'The camera shows '+(from ?? at),reason:'I saw '+at,clarity:'clear'}));
  reading.links[0].motive='She needs a ride.';
  assert.ok(codes(check()).includes('pacing_connection'));
  reading.links[1].reaction={at:'look',quote:'The camera shows look'};
  assert.equal(check().status,'reviewed');
  assert.equal(check().links[1].decisionWait,13);
  assert.equal(check().links[1].wait,0);
  assert.ok(codes(check()).includes('pacing_delay'));
  const interest=reading.observations[0].interest;
  reading.observations[0].interest='모르겠다.';
  assert.ok(codes(check()).includes('pacing_reader_disagrees'));
  reading.observations[0].interest=interest;
  const firstReading=reading.observations[0].reading;
  reading.observations[0].reading='모르겠다';
  assert.equal(check().turns[0].supported,false);
  assert.equal(check().turns[0].seen,'모르겠다');
  reading.observations[0].reading='누가 배신자인지는 아직 모른다.';
  assert.equal(check().status,'reviewed');
  assert.equal(check().links[0].sharedChoice,true);
  reading.observations[1].reading=reading.observations[0].reading;
  reading.observations[1].difference='몰라요';
  assert.equal(check().turns[1].supported,false);
  reading.observations[1].reading=data.pacing.turns[1].change;
  delete reading.observations[1].difference;
  reading.observations[0].reading=firstReading;
  reading.observations.push({at:'ask',quote:'The camera shows ask',level:'unclear',reading:'Why?'});
  assert.ok(codes(check()).includes('pacing_connection'));
  assert.deepEqual(check().links[0].contested,['ask']);
  assert.deepEqual(check().links[1].inherited,['ask']);
  assert.equal(check().links[1].confirmed,true);
  reading.observations.pop();
  reading.observations[1].level='unclear';
  assert.ok(codes(check()).includes('pacing_connection'));
  reading.observations[1].level='micro';
  data.pacing.links[0].cueAt='ask';
  data.pacing.links[0].at='fail';
  Object.assign(reading.links[0],{at:'fail',cueAt:'ask',quote:'The camera shows fail'});
  assert.equal(check().status,'reviewed');
  delete data.pacing.links[0].cueAt;
  data.pacing.links[0].at='ask';
  Object.assign(reading.links[0],{at:'ask',quote:'The camera shows ask'});
  assert.equal(check().links[1].reaction,'look');
  data.beats[5].events[0].requires=[];
  assert.ok(codes(check()).includes('pacing_cause'));
  data.beats[5].events[0].requires=['walk'];
  reading.links[0].reaction={at:'missing',quote:'No evidence'};
  assert.ok(codes(check()).includes('pacing_connection'));
  delete reading.links[0].reaction;
  delete data.pacing.version;
  assert.ok(codes(check()).includes('pacing_version'));
  data.pacing.version=2;
  data.beats[1].events[0].requires=[];
  assert.ok(codes(check()).includes('pacing_opening'));
  data.beats[1].events[0].requires=['ask','walk'];
  assert.ok(codes(check()).includes('pacing_cause'));
  data.beats[1].events[0].requires=['ask'];
  data.beats[2].events[0].requires=['wait'];
  data.beats[3].events[0].requires=['fail'];
  assert.ok(codes(check()).includes('pacing_cause'));
  data.beats[2].events[0].requires=['fail'];
  data.pacing.links[0].at='fail';
  assert.ok(codes(check()).includes('pacing_opening'));
  data.pacing.links[0].at='ask';
  data.beats[4].events[0].requires=[];
  assert.ok(codes(check()).includes('pacing_cause'));
  data.beats[4].events[0].requires=['look'];
  reading.links[1].clarity='unclear';
  assert.ok(codes(check()).includes('pacing_connection'));
  reading.links[1].clarity='clear';
  reading.links[0].quote='An invented motive';
  assert.ok(codes(check()).includes('pacing_connection'));
  data.pacing.links[1].at='ask';
  assert.ok(codes(check()).includes('pacing_link'));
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
  // The major interval is a recommendation. The sequence clock still blocks.
  assert.equal(timed.findings.find(f=>f.code==='pacing_major').level,'warn');
  assert.equal(analysePacing(build({a:31},[change('a')])).findings.find(f=>f.code==='pacing_cycle').level,'bad');
  assert.deepEqual(timed.windows.filter(w=>w.level==='cycle').map(w=>w.seconds),[30,30,30,1]);
  plan.pacing.turns[2].level='major';
  assert.ok(!codes(analysePacing(plan)).includes('pacing_major'));
});

test('only a grounded exception for the actual interval protects an earned hold',()=>{
  const data = build({choice:5,breath:9,bow:24},[change('choice'),change('bow')]);
  const observations = data.beats.filter((_,i)=>i!==1).map(b=>({at:b.events[0].key,quote:b.events[0].text,
    reading:'The accusation falters at '+b.events[0].key,level:'cycle',engagement:'invested',interest:'Will she apologize?'}));
  const hold={level:'cycle',from:'choice',to:'bow',at:'breath',quote:data.beats[1].events[0].text,reason:'She cannot bring herself to answer.'};
  assert.equal(analysePacing(data,{reading:{observations,holds:[hold]}}).status,'reviewed');
  for (const patch of [{at:'choice'},{to:'breath'},{quote:'missing'},{level:'major'}])
    assert.equal(analysePacing(data,{reading:{observations,holds:[{...hold,...patch}]}}).status,'revise');
  const dir=join(tmpdir(),'data','isekai-minimap','episodes','pilot','storyboard');
  const options={dir,reading:{observations,holds:[hold]}};
  data.pacing.profile='fantasy';
  data.pacing.estimates.choice=30;
  data.pacing.turns[0].level=observations[0].level='major';
  for (const seconds of [30,50,58,80]) {
    data.pacing.estimates.bow=seconds-9;
    assert.equal(analysePacing(data,options).status,'reviewed');
    assert.equal(analysePacing(data,{dir,reading:{observations}}).status,'reviewed');
  }
  data.pacing.estimates.bow=20;
  assert.ok(codes(analysePacing(data,options)).includes('pacing_cycle_minimum'));
  data.pacing.estimates.bow=72;
  assert.ok(codes(analysePacing(data,options)).includes('pacing_cycle_maximum'));
  assert.equal(analysePacing(data,{...options,dir:undefined}).status,'reviewed');
  const measurement={source:'cut',scenarioSha256:'abc',durationSeconds:111,ends:{choice:30,breath:39,bow:111}};
  assert.ok(codes(analysePacing(data,{...options,scenarioSha256:'abc',measurement})).includes('pacing_cycle_maximum'));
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
  assert.equal(edit.status,'provisional');
  assert.equal(edit.pictures.source,'unverified');
  assert.equal(edit.windows.find(w=>w.level==='cycle' && w.partial).seconds,37);
  measurement.views=[{view:'hold',end:65}];
  const merged=analysePacing(data,{board,measurement,scenarioSha256:'match'});
  assert.deepEqual(merged.pictures.comparison,{boardChanges:2,editChanges:0,scope:'counts',
    differences:[{at:'exit',start:3,end:28,planned:['extra','s1'],entered:[]}]});
  measurement.views=['face','door','face','token','face','door'].map((view,i)=>({view,end:[.1,.4,.7,1,2,65][i]}));
  const split=analysePacing(data,{board,measurement,scenarioSha256:'match'});
  assert.equal(split.pictures.comparison.editChanges,5);
  assert.equal(split.pictures.comparison.differences[0].at,'start');
  assert.equal(split.pictures.bursts[0].views.length,6);
  measurement.views=[{view:'station',shot:'s1',end:3},{view:'clock',shot:'extra',end:7},{view:'boy',shot:'s0',end:65}];
  const swapped=analysePacing(data,{board,measurement,scenarioSha256:'match'});
  assert.equal(swapped.pictures.comparison.scope,'order');
  assert.equal(swapped.pictures.comparison.differences.length,2);
  measurement.views[0].shot='unknown';
  const replaced=analysePacing(data,{board,measurement,scenarioSha256:'match'});
  assert.equal(replaced.pictures.comparison.scope,'partial');
  assert.deepEqual(replaced.pictures.comparison.unmapped,['unknown']);
  cards[1].visual.action='Completely changed ending.';
  assert.ok(codes(analysePacing(data,{board})).includes('pacing_placement'));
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

test('cycle budgets count model padding once, then apply trims and time each evidence shot',t=>{
  const root=mkdtempSync(join(tmpdir(),'sf-cycles-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const episode=join(root,'data','isekai-minimap','episodes','pilot'),dir=join(episode,'storyboard');
  mkdirSync(dir,{recursive:true});
  const cards=Array.from({length:16},(_,i)=>({id:'q'+i,scene:1,type:'points',duration:2}));
  const board={STORY:{shotVideoVersion:2},PRODUCTION:{videoModel:{model:'minimax-h3',engine:'astra-genai'}},
    STRUCTURE:{scenes:[{no:1}]},SCENES:[...cards,{id:'end',type:'outro',duration:9}]};
  const ids=cards.map(c=>c.id),group=cycle('C02',ids);
  group.goal.shots=['q5','q3'];
  const save=rows=>writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:rows}));
  const check=()=>cycles.readCycles(dir,board);
  assert.ok(codes(check()).includes('cycle_plan'));
  save([group]);
  const report=check();
  assert.ok(codes(report).includes('cycle_overrun'),JSON.stringify(report));
  const [row]=report.timing;
  assert.equal(row.plannedSeconds,32);
  assert.equal(row.rawSeconds,82.667);
  assert.equal(row.editedSeconds,82.667);
  assert.deepEqual(row.steps.goal,{shot:'q3',start:15.5});
  assert.equal(row.steps.choice.start,77.5);
  assert.ok(codes(report).includes('cycle_late_turn'));
  save([cycle('A',ids.slice(0,8)),cycle('B',ids.slice(8))]);
  assert.deepEqual(check().findings.filter(f=>f.level==='bad'),[]);
  save([group]);
  cards.forEach(c=>c.edit={in:0,out:5});
  assert.equal(check().timing[0].editedSeconds,80);
  assert.ok(codes(check()).includes('cycle_handles'));
  assert.deepEqual(check().findings.filter(f=>f.level==='bad'),[]);
  cards[0].edit.out+=1/24;
  assert.ok(codes(check()).includes('cycle_overrun'));
  cards.forEach(c=>c.edit.out=30/16);
  assert.deepEqual(check().findings.filter(f=>f.level==='bad'),[]);
  cards[0].edit.out-=1/24;
  assert.ok(codes(check()).includes('cycle_underrun'));
  cards[0].edit.out=8;
  assert.ok(codes(check()).includes('cycle_unknown_time'));
  cards[0].edit.out=1;
  delete cards[0].duration;
  assert.equal(check().timing[0].editedSeconds,null);
  assert.ok(codes(check()).includes('cycle_unknown_time'));
  symlinkSync(dir,join(root,'alias'));
  for (const folder of [dir,join(root,'alias'),join(episode,'.work','draft','storyboard')])
    assert.ok(codes(pacing.pacingReport('',{dir:folder})).includes('pacing_required'));
  assert.equal(pacing.pacingReport('',{dir:join(root,'data','another','episodes','pilot','storyboard')}),undefined);
});

test('a shared take uses absolute edit ranges while separate Flow calls use the requested duration',()=>{
  const dir=join(tmpdir(),'data','isekai-minimap','episodes','pilot','storyboard');
  const cards=Array.from({length:13},(_,i)=>({id:'f'+i,scene:1,type:'points',duration:3}));
  const group=cycle('C01',cards.map(c=>c.id));
  const board={STORY:{shotVideoVersion:2},PRODUCTION:{videoModel:{engine:'google-flow',model:'omni'}},
    STRUCTURE:{scenes:[{no:1}]},SCENES:cards};
  const requests=new Map(cards.map(c=>[c.id,4]));
  const draft=cycles.cycleTiming(dir,board,[group]);
  assert.equal(draft.timing[0].editedSeconds,39);
  const submitted=cycles.cycleTiming(dir,board,[group],requests);
  assert.equal(submitted.timing[0].editedSeconds,52);
  assert.deepEqual(submitted.findings.filter(f=>f.level==='bad'),[]);
  assert.ok(codes(cycles.cycleTiming(dir,board,[group],new Map(cards.map(c=>[c.id,7])))).includes('cycle_overrun'));
  const state={jobs:{},selectedTakes:{}};
  const choose=(id,duration)=>{
    const requestId=id+'-'+duration,planId='take-'+requestId;
    state.jobs[requestId]={planId,tool:'google_flow_video',result:{duration}};
    state.selectedTakes[id]={requestId,planId,shotIds:[id]};
  };
  cards.splice(6);
  cards.slice(2).forEach(c=>c.duration=14);
  const selection=()=>cycles.cycleTiming(dir,board,[cycle('C01',cards.map(c=>c.id))],selectedFlowDurations(state));
  choose('f0',15);
  choose('f1',3);
  assert.equal(selection().timing[0].editedSeconds,74);
  assert.deepEqual(selection().findings.filter(f=>f.level==='bad'),[]);
  choose('f1',15);
  assert.equal(selection().timing[0].editedSeconds,86);
  assert.ok(codes(selection()).includes('cycle_overrun'));
  delete board.STORY.shotVideoVersion;
  board.STRUCTURE.scenes[0].videoDirection={durationSeconds:8};
  cards.splice(2);
  cards.forEach((c,i)=>{c.duration=4;c.edit={in:i*4,out:(i+1)*4};});
  const shared=()=>cycles.cycleTiming(dir,board,[cycle('C01',cards.map(c=>c.id))]);
  assert.equal(shared().timing[0].editedSeconds,8);
  assert.equal(shared().timing[0].rawSeconds,8);
  const data=build({a:4,b:4},[change('b')]);
  board.STORY.authoring='story-first';
  board.STRUCTURE.sequences=[{scenes:[1]}];
  board.STRUCTURE.scenes[0].pictureBeats=cards.map((c,i)=>{
    const event=data.beats[i].events[0];
    c.pictureBeat=event.key;
    c.visual={action:event.text};
    c.performance=[{...event,durationSeconds:4}];
    return {key:event.key,scenarioEvents:[event.key]};
  });
  const measurement={source:'edit',scenarioSha256:'test',durationSeconds:8,ends:{a:4,b:8}};
  for (const cut of [undefined,measurement]) {
    const report=analysePacing(data,{board,scenarioSha256:'test',measurement:cut});
    assert.deepEqual(report.findings.filter(f=>f.level==='bad'),[]);
    assert.equal(report.seconds,8);
  }
  cards[1].edit.out=9;
  assert.ok(codes(shared()).includes('cycle_unknown_time'));
  cards[1].edit={in:3,out:8};
  assert.ok(codes(shared()).includes('cycle_unknown_time'));
  // A full-take edit must not count the other card's estimated frames again.
  for (const card of cards) {
    cards.forEach(c=>delete c.edit);
    card.edit={in:0,out:8};
    const partial=shared();
    assert.equal(partial.timing[0].editedSeconds,null);
    assert.ok(partial.findings.some(f=>f.code==='cycle_unknown_time' && f.level==='bad'));
  }
  cards.forEach(c=>delete c.edit);
  assert.equal(shared().timing[0].editedSeconds,8);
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

function ticketBoard(dir,plan) {
  const board={STORY:{version:'story-v2',authoring:'story-first'},PRODUCTION:{mode:'full_video'},
    STRUCTURE:{version:'structure-v1',sequences:[{id:'s',scenes:[1]}],scenes:[{no:1,place:'Station',time:'Morning',summary:plan.option.text,render:{mode:'generated_video',purpose:'live_action',reason:'Capture the choice.'},
      directionDefaults:{cameraMoves:[]},pictureBeats:[{key:'fare',scenarioEvents:['fare','gift'],opening:'Two riders.'}],
      exitTransition:{transition:'end'}}]},
    SCENES:[{id:'s0001',scene:1,type:'points',summary:plan.option.text,pictureBeat:'fare',shot:{size:'cu',angle:'eye'},duration:10,
      visual:{character:[],action:plan.option.text}}]};
  const camera=board.SCENES[0].shot;
  camera.feel='Apprehension';
  camera.info='The courier gives away her fare.';
  camera.directedFor=camera.intentKey=intentKey(board.SCENES[0]);
  const save=()=>writeFileSync(join(dir,'scenes.js'),Object.entries(board).map(([key,v])=>'window.'+key+'='+JSON.stringify(v)+';').join('\n'));
  return {board,save};
}

test('the fantasy channel requires reviewed pacing and binds the handoff to the exact cycle plan',t=>{
  t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  const workspace=mkdtempSync(join(tmpdir(),'sf-cycle-review-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace,{},'isekai-minimap');
  const {episode}=manageProject({action:'episode',workspace,topic:'ticket'});
  const dir=join(episode,'storyboard'),plan=synopsisFixture();
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  const saveScript=pacing=>writeFileSync(join(dir,'scenario.md'),'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+
    JSON.stringify({primaryHookType:'in_medias_res',synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],...plan.fiction,pacing})+'\n```\n');
  const summary=()=>manageWorkflow({episode,action:'status'}).authoringStatus;
  const complete=authoringStage=>{
    const expectedRevision=authoringStage==='story'?summary().storyRevision:summary().boardRevision;
    const pacingRead={observations:[{at:'gift',level:'cycle',engagement:'invested',interest:'Who gets home?',
      quote:plan.events[1].text,reading:'She gives up her seat.'}],
      links:[{from:null,at:'fare',quote:plan.events[0].text,cue:plan.events[0].text,
        motive:'She needs a ride.',reason:'She has a single fare.',clarity:'clear'}]};
    return manageWorkflow({episode,action:'complete',authoringStage,expectedRevision,
      decisionRead:{...fictionRead(expectedRevision,authoringStage),pacingRead,...(authoringStage==='storyboard' && {cutReview:ticketCutReview(2)})}});
  };
  saveScript();
  assert.throws(()=>complete('story'),/pacing_required/);
  const tempo={version:2,profile:'romance',estimates:{fare:15,gift:15},turns:[change('gift')],
    links:[{from:null,at:'fare',because:'She needs a ride.'}]};
  saveScript(tempo);
  assert.throws(()=>complete('story'),/pacing_required/);
  saveScript({...tempo,profile:'fantasy'});
  complete('story');
  const {board,save}=ticketBoard(dir,plan);
  save();
  assert.throws(()=>complete('storyboard'),/cycle_plan/);
  let group=cycle('first',['s0001']);
  const write=()=>writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[group]}));
  write();
  board.SCENES[0].duration=81;
  save();
  assert.throws(()=>complete('storyboard'),/cycle_overrun/);
  board.SCENES[0].duration=10;
  save();
  assert.throws(()=>complete('storyboard'),/cycle_underrun/);
  const scene=board.STRUCTURE.scenes[0];
  board.STRUCTURE.sequences[0].scenes.push(2);
  board.STRUCTURE.scenes.push({...scene,no:2,pictureBeats:[{key:'gift',scenarioEvents:['gift'],opening:'One rider.'}]});
  scene.pictureBeats[0].scenarioEvents=['fare'];
  scene.exitTransition={transition:'cut'};
  board.SCENES=plan.events.map((event,i)=>{
    const card={...structuredClone(board.SCENES[0]),id:'s000'+(i+1),scene:i+1,pictureBeat:event.key,duration:15};
    card.visual.action=event.text;
    card.shot.directedFor=card.shot.intentKey=intentKey(card);
    return card;
  });
  group=cycle('first',['s0001','s0002']);
  write();
  save();
  complete('storyboard');
  requirePromptHandoff(episode);
  const revision=summary().boardRevision;
  group.choice.text='She gives up her seat.';
  write();
  assert.notEqual(summary().boardRevision,revision);
  assert.equal(summary().stage,'storyboard');
  assert.throws(()=>requirePromptHandoff(episode),/cycle_review_required/);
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
    ...plan.fiction,pacing:{profile:'fast_serial_drama',estimates:{fare:3,gift:29},turns:[turn],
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
  const completion={episode,action:'complete',authoringStage:'story',expectedRevision:revision,decisionRead:fictionRead(revision)};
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
  const {board,save}=ticketBoard(dir,plan);
  save();
  writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[cycle('first',['s0001'])]}));
  const boardRevision=manageWorkflow({episode,action:'status'}).authoringStatus.boardRevision;
  const handoff={episode,action:'complete',authoringStage:'storyboard',expectedRevision:boardRevision,
    decisionRead:{...fictionRead(boardRevision),transitions:[]}};
  await assert.rejects(tool('production_workflow',handoff),/pacing_read/);
  handoff.decisionRead.pacingRead={observations};
  await assert.rejects(tool('production_workflow',handoff),/cut_review_required/);
  handoff.decisionRead.cutReview=ticketCutReview();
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

test('a single local edit replaces the speech estimate only for playback',t=>{
  const dir=mkdtempSync(join(tmpdir(),'edit-clock-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const card={id:'s0001',scene:1,type:'points',duration:1,narration:[{tts:'This line was delivered much faster in the final version of the bulletin.'}]};
  const board={STORY:{shotVideoVersion:2,language:'en'},STRUCTURE:{scenes:[{no:1}]},SCENES:[card],
    SB_DOC:{shotReviewClips:{s0001:['Bulletin','clip.mp4']}}};
  const q=cycle('one',[card.id]);
  q.phase='edit';
  const read=takes=>cycles.cycleTiming(dir,board,[q],takes).timing[0];
  const estimate=read().editedSeconds;
  assert.ok(estimate>2);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=32x32:r=8:d=2','-c:v','mpeg4',join(dir,'clip.mp4')]);
  assert.equal(read().editedSeconds,2);
  assert.equal(read().plannedSeconds,estimate);
  assert.equal(read(new Map([[card.id,6]])).editedSeconds,6);
  card.edit={out:1.25};
  assert.equal(read().editedSeconds,1.25);
  delete card.edit;
  q.phase='plan';
  assert.equal(read().editedSeconds,estimate);
  q.phase='edit';
  symlinkSync('clip.mp4',join(dir,'alias.mp4'));
  for (const file of ['clip.mp4','./clip.mp4','alias.mp4']) {
    board.SB_DOC.shotReviewClips.s0002=['shared',file];
    assert.equal(read().editedSeconds,estimate);
  }
});
