import {manageProject} from '../dist/project.js';
import {manageWorkflow,requirePromptHandoff} from '../dist/production-workflow.js';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sequences from '../../skills/storyboard/references/story-sequences.js';
import groups from '../../skills/storyboard/references/story-cycles.js';
import cuts from '../../skills/storyboard/references/cut-review.js';
import compare from '../../skills/storyboard/references/compare-ending.js';
import migration from '../../skills/storyboard/references/migrate-sequences.js';
import contract from '../../skills/storyboard/references/structure-contract.js';
import documents from '../../skills/storyboard/references/revise-story-documents.js';
import {applyPatch,storyboardApplySchema,applyStoryboard,readStoryboard,serializeBoard,readBoard,storySequenceSchema,structureSchema} from '../dist/storyboard.js';
import {readBoardCycleGroups} from '../dist/directing-context.js';
import {setupProject,cycle,readFixture} from './workflow-fixture.mjs';

const draft = t=>{
  const dir=mkdtempSync(join(tmpdir(),'sequence-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  setupProject(dir);
  const q={id:'first',title:'The ticket',purpose:'Make a sacrifice.',actor:'Rae',phase:'plan',
    question:'Who will ride?',stakes:'Rae will have to walk.',scenes:[1],answerEvent:'gift',
    steps:{goal:['fare'],attempt:['fare'],discovery:['empty'],judgment:['gift'],choice:['gift'],consequence:['wave']},
    mustUnderstand:[{before:'gift',fact:'He cannot pay.',evidence:['empty']}],
    withholdUntil:[{event:'gift',fact:'She gives him the coin.'}],payoffLinks:[{from:'fare',to:'gift'}]};
  const actions=['Rae holds her last coin.','He turns out empty pockets.','She gives him the coin.','He waves from the bus.'];
  const shots=['fare','empty','gift','wave'].map((key,i)=>({id:'s000'+(i+1),type:'points',duration:3,scene:1,
    shot:{feel:'Hope',info:'His fare'},performance:[{kind:'action',key,text:actions[i]}]}));
  const board={STORY:{kind:'fiction'},SCENES:shots,STRUCTURE:{version:'structure-v2',scenes:[{no:1}],sequences:[q]}};
  const review=[{sequence:q.id,stakes:q.stakes,shorterVersion:'Start on him boarding the bus.',earlierRevealCost:'Lose the uncertainty about who gets home.',
    comparison:{before:'Rae can ride.',after:'Rae walks.',axis:'cost',firstChange:{id:shots[1].id,quote:actions[1]},verdict:'keep'},
    understanding:[{before:'gift',quotes:[actions[1]],inference:'He cannot afford the ride.',verdict:'clear'}],
    reveals:[{event:'gift',quote:actions[2],verdict:'held'}],
    shots:shots.map((s,i)=>({id:s.id,quote:actions[i],verdict:'keep',change:'New fact '+i,loss:'Specific inference '+i}))}];
  return {dir,q,shots,board,review,actions};
};

test('one source drives playback including inserts, answer, role cues, timing and direction',t=>{
  const {dir,board,shots,q}=draft(t);
  const insert={id:'s0005',type:'broll',after:0,duration:1,shot:{feel:'Curious',info:'Coin'},
    performance:[{kind:'action',key:'insert',text:'The edge is chipped.'}]};
  shots.push(insert,{id:'s0006',type:'outro'});
  const second={...q,scenes:[],fromShot:insert.id,id:'시퀀스.2',steps:{...q.steps,goal:['insert'],attempt:['insert']}};
  const first={...q,answerEvent:'fare',payoffLinks:[],withholdUntil:[],mustUnderstand:[],
    steps:Object.fromEntries(sequences.fields.map(k=>[k,['fare']]))};
  board.STRUCTURE.sequences=[first,second];
  const report=groups.readCycles(dir,board);
  assert.equal(report.issue,undefined);
  assert.deepEqual(report.cycles[1].shotIds,['s0005','s0002','s0003','s0004']);
  assert.equal(report.cycles[1].payoff,1);
  assert.deepEqual(contract.sequenceRanges(board).ranges[1].numbers,[5,2,3,4]);
  assert.deepEqual(readBoardCycleGroups(board)[1].stepShots.choice,['s0003']);
  writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
  for (const level of ['outline','direction']) {
    const view=readStoryboard({path:dir,level});
    assert.equal(view.storyCycles,undefined);
    assert.equal(view.sequences[1].answerShot,'s0003');
    assert.deepEqual(view.sequences[1].steps.choice.shots,['s0003']);
    assert.equal(view.sequences[1].timing.editedSeconds,10);
    assert.equal(view.sequenceReview.cutReview.groups[1].sequence,second.id);
  }
  second.withholdUntil=[{event:'wave',fact:'The last ride.'}];
  // The choice in the first range cannot require a fact held for the next one.
  shots[0].performance.unshift({kind:'action',key:'look',text:'An empty purse.'});
  first.mustUnderstand=[{before:'fare',fact:'The last ride.',evidence:['look']}];
  assert.throws(()=>sequences.resolveSequences(board),/before its reveal/);
  first.mustUnderstand=[];
  const complete=second.steps;
  shots[0].beat='cta';
  const standalone=groups.readCycles(dir,board);
  assert.ok(standalone.findings.some(f=>f.code==='sequence_no_performance' && f.where==='first'));
  delete shots[0].beat;
  delete second.steps;
  const partial=groups.readCycles(dir,board);
  assert.equal(partial.draft,true);
  assert.equal(partial.timing.length,2);
  assert.equal(partial.cycles[0].choice.shots[0],'s0001');
  assert.equal(readBoardCycleGroups(board)[1].shotIds[0],insert.id);
  assert.ok(partial.findings.some(f=>f.where===second.id && f.level==='bad'));
  assert.throws(()=>cuts.requireCutReview(board,partial,[]),/cut_review_plan/);
  second.steps=complete;
  second.fromShot='s0001';
  assert.match(groups.readCycles(dir,board).issue,/playback order/);
  second.fromShot=insert.id;
  writeFileSync(join(dir,'story-cycles.json'),'{}');
  assert.match(groups.readCycles(dir,board).issue,/two active/);
  assert.deepEqual(readBoardCycleGroups({...board,SCENES:[]}),[]);
});

test('the audience needs a retained cue before a decision, even inside a single shot',t=>{
  const {dir,board,shots,q,review}=draft(t);
  shots[0].duration=shots[3].duration=12;
  const report=groups.readCycles(dir,board);
  assert.equal(report.issue,undefined);
  writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
  const prefix=execFileSync(process.execPath,[fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url)),dir,'--text','--cuts','--before-event=gift'],{encoding:'utf8'});
  assert.match(prefix,/empty pockets/);
  assert.doesNotMatch(prefix,/gives him|waves|Who will ride|Rae will have/);
  const validate=()=>cuts.requireCutReview(board,report,review);
  validate();
  const read=review[0];
  read.reveals[0].verdict='leaked';
  assert.throws(validate,/sequence_reveal/);
  read.reveals[0].verdict='held';
  read.understanding[0].quotes=['A clue from a future shot.'];
  assert.throws(validate,/sequence_understanding/);
  const resolve=()=>sequences.resolveSequences(board);
  q.payoff=2;
  assert.throws(resolve,/conflict/);
  delete q.payoff;
  q.steps.choice={events:['gift'],shots:['s0002']};
  assert.throws(resolve,/conflict/);
  q.steps.choice=['gift'];
  // A missing or trimmed visual cannot support a choice in the following shot.
  shots[1].moments=[{beatKey:'other',requiresRead:true}];
  assert.throws(resolve,/missing, cut/);
  shots[1].moments[0].readWindow={start:3,end:5};
  assert.throws(resolve,/missing, cut/);
  delete shots[1].moments;
  shots[1].edit={in:1,out:2};
  assert.throws(resolve,/missing, cut/);
  delete shots[1].edit;
  shots[1].performance.push(...shots.splice(2,1)[0].performance);
  resolve();
  shots[1].performance.reverse();
  assert.throws(resolve,/must be seen/);
  shots[1].performance=[{kind:'action',text:'His pockets are empty.',key:'empty',withGroup:1},
    {kind:'dialogue',key:'gift',group:1}];
  shots[1].narration=[{tts:'Take mine.'}];
  assert.throws(resolve,/must be seen/);
  shots[1].performance[0].withGroup=undefined;
  resolve();
  board.STRUCTURE.scenes[0].pictureBeats=[{key:'find',scenarioEvents:['empty']},{key:'pay',scenarioEvents:['gift']}];
  shots[1].moments=[{beatKey:'find',requiresRead:true,readWindow:{start:0,end:1.5}},
    {beatKey:'pay',requiresRead:true,readWindow:{start:1,end:2}}];
  assert.throws(resolve,/must be seen/);
  shots[1].moments.push({beatKey:'find',readWindow:{start:2.5,end:3}});
  writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
  assert.throws(()=>execFileSync(process.execPath,[fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url)),dir,
    '--text','--cuts','--before-event=gift'],{stdio:'pipe'}),/cannot verify/);
  assert.throws(resolve,/must be seen/);
  shots[1].moments.pop();
  const window=shots[1].moments[1].readWindow;
  delete shots[1].moments[1].readWindow;
  shots[1].moments[1].requiresRead=false;
  assert.throws(resolve,/must be seen/);
  shots[1].moments[1].readWindow=window;
  shots[1].moments[0].readWindow.end=1;
  resolve();
  delete shots[1].moments[0].readWindow;
  assert.throws(resolve,/missing, cut/);
  const direct=structuredClone(board);
  const shot=direct.SCENES[1];
  delete shot.narration;
  direct.STRUCTURE.scenes[0].pictureBeats=[{key:'empty'},{key:'gift'}];
  shot.performance[1]={kind:'action',key:'gift',text:'She hands him a coin.'};
  shot.moments=[{beatKey:'empty',visible:'The purse.',requiresRead:true,readWindow:{start:2,end:3}},
    {beatKey:'gift',visible:'The coin.',readWindow:{start:1,end:2}}];
  assert.throws(()=>sequences.resolveSequences(direct),/must be seen/);
  shot.moments[0].readWindow={start:0,end:1};
  sequences.resolveSequences(direct);
  shot.moments[0].beatKey='other';
  assert.throws(()=>sequences.resolveSequences(direct),/must be seen/);
  shot.moments[0].beatKey='empty';
  delete shot.moments[0].readWindow;
  assert.throws(()=>sequences.resolveSequences(direct),/missing, cut/);
  // A handwritten turn can be split into two segments on the same beat.
  shot.duration=5;
  shot.performance=[{kind:'action',key:'open',text:'He opens his purse.'},
    {kind:'dialogue',group:1},{kind:'dialogue',group:2},shot.performance[1]];
  shot.narration=['No fare.','No coins.'].map(tts=>({speaker:'Boy',scenarioLine:'empty',tts,spokenSeconds:1.5}));
  direct.STRUCTURE.scenes[0].pictureBeats[0]={key:'ask',scenarioEvents:['empty']};
  shot.moments[0]={beatKey:'ask',readWindow:{start:.5,end:1}};
  shot.moments[1].readWindow={start:2.5,end:3.5};
  assert.throws(()=>sequences.resolveSequences(direct),/must be seen/);
  shot.moments[1].readWindow={start:3.5,end:4.5};
  sequences.resolveSequences(direct);
  delete shots[1].moments;
  shots[0].performance.push({key:'gift',kind:'action',text:'Duplicate.'});
  assert.throws(resolve,/ambiguous event/);
});

test('compare the previous ending with the complete omission and protect a change of agency',()=>{
  const unit=(id,quote)=>({id,cues:[{quote}]});
  const previous=unit('last','We are family now.');
  const rows=[unit('tea','Please have tea, mother.'),unit('look','The couple exchange a startled look.')];
  const comparison={previous:previous.cues[0].quote,before:'The families agree.',after:'The families agree!',
    firstChange:{id:'tea',quote:rows[0].cues[0].quote},axis:'relationship',verdict:'keep'};
  const check=()=>compare.compareEnding({previous,rows,comparison});
  assert.equal(check(),'compare-shorter');
  comparison.axis='agency';
  comparison.after='The parents set a date without asking the couple.';
  comparison.firstChange={id:'look',quote:rows[1].cues[0].quote};
  assert.equal(check(),'protect');
  rows.pop();
  assert.equal(check(),'check');
  comparison.verdict='restore';
  assert.equal(check(),'restore');
  const ok=unit('ok','OK.');
  assert.equal(compare.compareEnding({previous:ok,rows:[ok],comparison:{...comparison,
    previous:'OK.',firstChange:{id:'ok',quote:'OK.'},verdict:'keep'}}),'protect');
});

test('legacy conversion keeps both sources byte for byte, combines notes, refuses stale inputs and a second writer',t=>{
  const {dir,shots,board}=draft(t);
  board.STRUCTURE.version='structure-v1';
  const old={id:'첫 번째',title:'One ride',purpose:'A sacrifice',scenes:[1],question:'Who rides?',payoff:1};
  board.STRUCTURE.sequences=[old];
  const plan={version:1,cycles:[cycle('c1',shots.slice(0,2).map(s=>s.id)),cycle('c2',shots.slice(2).map(s=>s.id))]};
  const file=join(dir,'scenes.js'), side=join(dir,'story-cycles.json');
  const original=serializeBoard(board);
  writeFileSync(file,original);
  writeFileSync(side,JSON.stringify(plan));
  assert.throws(()=>migration.migrate(board,{...plan,cycles:[{...plan.cycles[0],id:old.id},plan.cycles[1]]}),/cycle_identity/);
  const preview=migration.runLocked(dir);
  assert.equal(readFileSync(file,'utf8'),original);
  writeFileSync(side,JSON.stringify(plan)+'\n');
  assert.throws(()=>migration.runLocked(dir,preview.token),/head_moved/);
  writeFileSync(side,JSON.stringify(plan));
  const result=migration.runLocked(dir,preview.token);
  assert.equal(existsSync(side),false);
  assert.equal(readFileSync(join(result.archive,'scenes.js'),'utf8'),original);
  assert.deepEqual(JSON.parse(readFileSync(join(result.archive,'story-cycles.json'))),plan);
  const {win,sha256}=readBoard(dir);
  const q=structureSchema.parse(win.STRUCTURE).sequences[0];
  assert.equal(q.id,old.id);
  assert.deepEqual(q.legacySources.map(source=>source.id),['c1','c2']);
  assert.equal(q.legacySources[1].title,plan.cycles[1].title);
  assert.equal(q.legacySources[0].last,shots[1].id);
  assert.equal(q.steps.choice.notes[1].text,plan.cycles[1].choice.text);
  assert.equal(q.payoff,old.payoff);
  const clear={id:q.id,payoff:null,steps:{goal:null}};
  storySequenceSchema.parse({path:dir,sequences:[clear]});
  const patch=storyboardApplySchema.parse({path:dir,draft:true,sequences:[clear]});
  const updated=applyPatch(win,patch).win.STRUCTURE.sequences[0];
  assert.equal(Object.hasOwn(updated,'payoff'),false);
  assert.equal(Object.hasOwn(updated.steps,'goal'),false);
  assert.equal(updated.legacySources[0].id,'c1');
  assert.equal(updated.steps.choice.notes.length,2);
  const cleared=applyPatch(win,{draft:true,sequences:[{id:q.id,steps:null}]}).win;
  const reset=groups.readCycles(dir,cleared);
  assert.equal(reset.draft,true);
  assert.equal(reset.cycles[0].shotIds.length,4);
  assert.equal(reset.cycles[0].legacySources.length,2);
  const edit=structuredClone(win.STRUCTURE);
  edit.sequences[0].actor='Another actor';
  assert.throws(()=>applyStoryboard({path:dir,draft:true,dryRun:true,expectedSha256:sha256,structure:edit}),/sequence_loss/);
  const replacement=structuredClone(win.STRUCTURE);
  replacement.sequences[0].steps.choice=['gift'];
  for (const edit of [{structure:replacement},{set:{structure:replacement,shots}}]) {
    assert.throws(()=>applyStoryboard({path:dir,draft:true,dryRun:true,expectedSha256:sha256,...edit}),/sequence_loss/);
  }
  assert.throws(()=>documents.prepare(dir,{expectedStoryboardSha256:sha256,documents:[
    {name:'story-cycles.json',expectedSha256:null,content:JSON.stringify(plan)}]}),/sequence_conflict/);
  assert.throws(()=>storySequenceSchema.parse({path:dir,sequences:[q]}));
  delete old.title;
  assert.equal(migration.migrate(board,plan).candidate.STRUCTURE.sequences[0].title,plan.cycles[0].title);
  const evidence=applyPatch({...board,STORY:{kind:'evidence'}},{draft:true,sequences:[{id:old.id,stakes:'Check proof'}]}).win;
  assert.equal(evidence.STRUCTURE.version,'structure-v1');
  board.STRUCTURE.sequences.push({...old,id:'q2',fromShot:'s0002',scenes:[]});
  assert.throws(()=>migration.migrate(board,plan),/sequence_crossing/);
});

test('a legacy speech turn uses every consecutive fragment, including the last shot',t=>{
  const {board,shots,q}=draft(t);
  const say=tts=>({speaker:'Rae',scenarioLine:'gift',tts});
  delete shots[2].performance;
  shots[2].narration=[say('Wait.'),say('Here.')];
  const end={id:'s0005',scene:1,type:'points',duration:2,visual:{action:'Her fingers uncurl.'},narration:[say('Take my coin.')]};
  shots.splice(3,0,end);
  assert.equal(sequences.audienceEvents({SCENES:shots}).get('gift').quote,'Wait. Here. Take my coin.');
  const [resolved]=sequences.resolveSequences(board);
  assert.deepEqual(resolved.choice.shots,['s0003','s0005']);
  assert.equal(resolved.answerShot,'s0005');
  q.mustUnderstand.push({before:'wave',fact:'Rae offers the coin.',evidence:['gift']});
  sequences.resolveSequences(board);
  shots[2].performance=[{kind:'dialogue',group:1},{kind:'action',text:'She beckons.',withGroup:2},{kind:'dialogue',group:2}];
  sequences.resolveSequences(board);
  shots[2].narration.splice(1,0,{speaker:'Rae',tts:'Something else.'});
  delete shots[2].performance;
  assert.throws(()=>sequences.resolveSequences(board),/ambiguous/);
  shots[2].narration.splice(1,1);
  end.edit={in:1,out:1.1};
  assert.throws(()=>sequences.resolveSequences(board),/ambiguous/);
  delete end.edit;
  end.narration[0].speaker='Other';
  assert.throws(()=>sequences.resolveSequences(board),/ambiguous/);
});

test('blind prefix checks speech endpoints and unkeyed, aliased or duplicated actions against actual windows',t=>{
  const {board,shots}=draft(t);
  const shot=shots[0];
  board.SCENES=[shot];
  shot.duration=5;
  shot.narration=[{speaker:'Boy',tts:"I'm broke.",scenarioLine:'broke'}];
  const ask={kind:'dialogue',group:1}, gift={kind:'action',key:'gift',text:'She hands him a coin.'};
  shot.performance=[ask,gift];
  const source={key:'ask',scenarioEvents:['broke'],sourceSpeech:{text:"I'm broke."}};
  const offer={key:'offer',scenarioEvents:['gift'],scenarioEvidence:{gift:gift.text}};
  const beats=board.STRUCTURE.scenes[0].pictureBeats=[source,offer];
  const window={beatKey:'offer',requiresRead:true,readWindow:{start:2.5,end:4.5},visible:gift.text};
  shot.moments=[window];
  const prefix=()=>{
    const positions=new Map(), events=sequences.audienceEvents(board,positions);
    const target=events.get('gift');
    const rows=cuts.cutPerformance(board);
    sequences.checkPrefix(positions,rows.slice(0,rows.findIndex(r=>r.event===target.event)),target);
    return rows;
  };
  assert.equal(prefix()[0].quote,"I'm broke.");
  window.readWindow.start=.01;
  assert.throws(prefix,/cannot verify/);
  window.readWindow.start=2.5;
  const initial={beatKey:'ask',requiresRead:true,readWindow:{start:0,end:2},visible:'He opens an empty purse.'};
  shot.moments.unshift(initial);
  shot.visual={action:initial.visible+' '+gift.text};
  delete shot.performance;
  assert.equal(prefix()[0].quote,initial.visible);
  delete source.scenarioEvents;
  assert.equal(prefix()[1].quote,"I'm broke.");
  // The visual's short window cannot truncate the audible part of a clue.
  initial.readWindow.end=.5;
  shot.narration[0].spokenSeconds=4;
  assert.throws(prefix,/cannot verify/);
  delete shot.narration[0].spokenSeconds;
  initial.readWindow.end=2;
  const late={key:'late',kind:'action',text:initial.visible};
  shot.performance=[late,ask,gift];
  beats[0]={key:'ask',scenarioEvents:['alias'],scenarioEvidence:{alias:late.text}};
  initial.visible='The purse.';
  initial.readWindow={start:3,end:4};
  const events=sequences.audienceEvents(board);
  assert.deepEqual(events.get('late').window,events.get('alias').window);
  assert.throws(prefix,/cannot verify/);
  shot.performance.unshift({...late,text:'Another purse.'});
  delete window.readWindow;
  window.requiresRead=false;
  assert.throws(prefix,/cannot verify/);
});

test('every channel checks the six ordered steps and the inclusive edited sequence length',t=>{
  const {dir,board,shots,q}=draft(t);
  const report=()=>groups.readCycles(dir,board);
  const errors=()=>report().findings.filter(f=>f.level==='bad').map(f=>f.code);
  for (const seconds of [30,80,29.99,80.01]) {
    for (const shot of shots) shot.duration=seconds/4;
    assert.equal(report().timing[0].editedSeconds,seconds);
    assert.equal(errors().includes('sequence_underrun'),seconds<30);
    assert.equal(errors().includes('sequence_overrun'),seconds>80);
    assert.ok(!errors().includes('pacing_required'));
  }
  for (const shot of shots) {
    shot.edit={in:0,out:10};
    shot.performance[0].durationSeconds=6;
  }
  assert.equal(report().timing[0].editedSeconds,40);
  assert.deepEqual(errors(),[],report().issue);
  q.steps.attempt=['gift'];
  assert.match(report().issue,/discovery precedes attempt/);
  q.steps.attempt={shots:['s0001'],text:'Asks about the fare.'};
  assert.ok(errors().includes('sequence_incomplete'));
  delete q.steps.attempt;
  assert.ok(errors().includes('sequence_plan'));
});

test('a sequence that runs on past its answer names those shots by their edited length',t=>{
  const {dir,board,shots,q}=draft(t);
  const found=()=>groups.readCycles(dir,board).findings.filter(f=>f.code==='sequence_after_answer');
  for (const shot of shots) shot.duration=12;
  const answer=groups.readCycles(dir,board).cycles[0].answerShot;
  const rest=shots.slice(shots.findIndex(s=>s.id===answer)+1);
  assert.ok(rest.length,'the fixture needs a shot after its answer');
  assert.deepEqual(found().map(f=>[f.level,f.where]),[['warn',q.id]]);
  for (const shot of rest) shot.edit={in:0,out:10/rest.length};
  assert.deepEqual(found(),[]);
});

test('shot requests keep local sequence checks and the full review still reports unrelated errors',t=>{
  const {dir,board,shots,q}=draft(t);
  shots[0].duration=32;
  const first={...q,answerEvent:'fare',payoffLinks:[],withholdUntil:[],
    mustUnderstand:[],steps:Object.fromEntries(sequences.fields.map(k=>[k,['fare']]))};
  const second={...q,scenes:[],fromShot:'s0002',id:'next',mustUnderstand:[],payoffLinks:[],
    steps:{...q.steps,goal:['empty'],attempt:['gift']}};
  board.STRUCTURE.sequences=[first,second];
  const check=ids=>groups.readCycles(dir,board,undefined,undefined,ids);
  const errors=ids=>check(ids).findings.filter(f=>f.level==='bad').map(f=>f.code);
  const full=errors();
  for (const code of ['sequence_plan','sequence_underrun','sequence_incomplete']) assert.ok(full.includes(code));
  for (const ids of [[],['unknown'],['s0001','s0002']]) assert.deepEqual(errors(ids),full);
  assert.deepEqual(errors(['s0001']),['sequence_incomplete']);
  shots[0].performance.unshift({kind:'action',key:'look',text:'An empty purse.'});
  first.mustUnderstand=[{before:'fare',fact:'No money.',evidence:['look']}];
  assert.deepEqual(errors(['s0001']),[]);
  assert.deepEqual(check(['s0001']).cycles.map(c=>c.id),['first','next']);
  assert.deepEqual(errors(['s0002']),errors());
  assert.equal(errors().length,3);
  second.steps.discovery=['missing'];
  assert.ok(errors(['s0001']).includes('sequence_plan'));
});

test('an edit retains only identical errors in a proven unrelated sequence',t=>{
  const {dir,board,shots,q}=draft(t);
  shots[0].duration=32;
  shots[0].performance.unshift({kind:'action',key:'look',text:'An empty purse.'});
  const first={...q,answerEvent:'fare',payoffLinks:[],withholdUntil:[],
    mustUnderstand:[{before:'fare',fact:'No money.',evidence:['look']}],
    steps:Object.fromEntries(sequences.fields.map(k=>[k,['fare']]))};
  const second={...q,scenes:[],fromShot:'s0002',id:'next',mustUnderstand:[],payoffLinks:[],
    steps:{...q.steps,goal:['empty'],attempt:['gift']}};
  board.STRUCTURE.sequences=[first,second];
  const edit=structuredClone(board);
  edit.SCENES[0].shot.info='The fare is at risk.';
  const findings=(before,after,ids=['s0001'])=>groups.editFindings(dir,before,after,ids,groups.readCycles(dir,after));
  const bad=items=>items.filter(f=>f.level==='bad');
  assert.ok(bad(groups.readCycles(dir,board).findings).length);
  assert.deepEqual(bad(findings(board,edit)),[]);
  assert.ok(bad(groups.readCycles(dir,edit).findings).length,'the production report keeps the errors');
  for (const ids of [[],['missing'],['s0001','s0001'],['s0001','s0002']])
    assert.ok(bad(findings(board,edit,ids)).length,'ambiguous scope must not be waived');
  const boundary=structuredClone(edit);
  boundary.STRUCTURE.sequences[1].fromShot='s0003';
  assert.ok(bad(findings(board,boundary)).length);
  const other=structuredClone(edit);
  other.SCENES[1].duration=2;
  assert.ok(bad(findings(board,other)).length);
  const global=structuredClone(edit);
  global.STORY.title='Changed episode';
  assert.ok(bad(findings(board,global)).length);
  const target=structuredClone(edit);
  target.SCENES[0].duration=1;
  assert.ok(bad(findings(board,target)).some(f=>f.where==='first'));
  const worse=structuredClone(edit);
  worse.SCENES[0].performance.push({kind:'action',key:'empty',text:'Another empty purse.'});
  assert.ok(bad(findings(board,worse)).some(f=>f.code==='sequence_plan'));
  const shared=structuredClone(board);
  shared.STRUCTURE.sequences[1].payoffLinks=[{from:'fare',to:'gift'}];
  const sharedEdit=structuredClone(shared);
  sharedEdit.SCENES[0].performance.find(e=>e.key==='fare').text='The fare changes.';
  assert.ok(bad(findings(shared,sharedEdit)).length,'an external reference to an edited event stays blocked');
  const unchangedEvent=structuredClone(shared);
  unchangedEvent.SCENES[0].shot.info='A different framing.';
  assert.deepEqual(bad(findings(shared,unchangedEvent)),bad(groups.readCycles(dir,unchangedEvent).findings),
    'an externally referenced event on an edited shot does not prove independence');
  const missing=structuredClone(shared);
  missing.STRUCTURE.sequences[1].payoffLinks[0].from='missing-event';
  const missingEdit=structuredClone(missing);
  missingEdit.SCENES[0].shot.info='A different framing.';
  assert.deepEqual(bad(findings(missing,missingEdit)),bad(groups.readCycles(dir,missingEdit).findings),
    'a missing external reference leaves the scope ambiguous');
  const ambiguous=structuredClone(shared);
  ambiguous.SCENES[0].performance.push({kind:'action',key:'fare',text:'A second fare.'});
  const ambiguousEdit=structuredClone(ambiguous);
  ambiguousEdit.SCENES[0].performance.find(e=>e.key==='fare').text='The first fare changes.';
  assert.deepEqual(bad(findings(ambiguous,ambiguousEdit)),bad(groups.readCycles(dir,ambiguousEdit).findings),
    'identical ambiguous events do not prove that an external reference is independent');
  const metadata=structuredClone(board);
  metadata.STRUCTURE.sharedReference={event:'fare'};
  const metadataEdit=structuredClone(metadata);
  metadataEdit.SCENES[0].performance.find(e=>e.key==='fare').text='The fare changes.';
  assert.ok(bad(findings(metadata,metadataEdit)).length,'a board-wide event reference stays blocked');
});

test('an untimed shot holds back its own sequence and any take it shares, never a separate one',t=>{
  const {dir,board,shots,q}=draft(t);
  for (const shot of shots) shot.duration=15;
  shots[0].duration=32;
  shots[0].performance.unshift({kind:'action',key:'look',text:'An empty purse.'});
  const first={...q,answerEvent:'fare',payoffLinks:[],withholdUntil:[],
    mustUnderstand:[{before:'fare',fact:'No money.',evidence:['look']}],
    steps:Object.fromEntries(sequences.fields.map(k=>[k,['fare']]))};
  const second={...q,id:'next',scenes:[2],payoffLinks:[],steps:{...q.steps,goal:['empty'],attempt:['empty']}};
  board.STRUCTURE.sequences=[first,second];
  board.STRUCTURE.scenes=[{no:1},{no:2}];
  shots.slice(1).forEach(shot=>shot.scene=2);
  const untimed=ids=>groups.readCycles(dir,board,undefined,undefined,ids).findings.some(f=>f.code==='sequence_unknown_time');
  delete shots[0].duration;
  assert.equal(untimed(),true);
  assert.equal(untimed(['s0001']),true);
  assert.equal(untimed(['s0001','s0003']),true);
  assert.equal(untimed(['s0003']),false);
  // One generated scene can cross a sequence boundary. Its missing time affects both sides.
  shots.forEach(shot=>shot.scene=1);
  Object.assign(second,{scenes:[],fromShot:'s0002'});
  assert.equal(untimed(['s0003']),true);
  shots.slice(1).forEach(shot=>shot.scene=2);
  Object.assign(second,{scenes:[2],fromShot:undefined,steps:{...second.steps,choice:['missing']}});
  assert.equal(untimed(['s0003']),true);
});

test('an independent read renews only the requested shot in a previously approved sequence',t=>{
  const {dir,board,shots,review}=draft(t);
  const {episode}=manageProject({action:'episode',workspace:dir,topic:'ticket'});
  const folder=join(episode,'storyboard');
  mkdirSync(folder,{recursive:true});
  const file=join(episode,'.work','production-workflow.json');
  const old='a'.repeat(64);
  const authoring={story:old,storyboard:old,storyRead:readFixture(old),storyboardRead:{...readFixture(old),cutReview:review}};
  const write=()=>writeFileSync(join(folder,'scenes.js'),serializeBoard(board));
  for(const shot of shots)shot.duration=8;
  const target=shots[1];
  target.shot={...target.shot,size:'ms',angle:'eye',cameraWork:{technique:'camera.static',reason:'Hold the empty pockets.'}};
  target.moments=[{id:'opening',beatKey:'p2',visible:target.performance[0].text}];
  board.STRUCTURE.scenes[0].pictureBeats=[{key:'p2',scenarioEvents:['empty']}];
  const scenario={beats:[{events:target.performance}]};
  writeFileSync(join(folder,'synopsis.md'),'Rae has one coin.');
  writeFileSync(join(folder,'scenario.md'),'He turns out empty pockets.\n\n```scenario-json\n'+JSON.stringify(scenario)+'\n```\n');
  write();
  const status=()=>manageWorkflow({episode,action:'status'}).authoringStatus;
  const shotRead={...review[0].shots[1],readerId:'fresh-reader'};
  const record=(patch={},expectedRevision=status().boardRevision)=>manageWorkflow({episode,action:'review_shot',expectedRevision,shotRead:{...shotRead,...patch}});
  const check=(ids)=>requirePromptHandoff(episode,undefined,ids);
  assert.throws(()=>record(),/cut_review_scope/);
  writeFileSync(file,JSON.stringify({version:2,completed:[],authoring}));
  assert.throws(()=>record({},old),/head_moved/);
  assert.throws(()=>record({quote:'Imaginary dialogue.'}),/cut_review_quote/);
  assert.throws(()=>record({verdict:'merge'}),/cut_review_unresolved/);
  // A shot added while the story is being edited waits for both reads.
  const read=authoring.storyboardRead.cutReview;
  const inserted=read.map(group=>({...group,shots:group.shots.filter(s=>s.id!==target.id)}));
  const save=cutReview=>writeFileSync(file,JSON.stringify({version:2,completed:[],authoring:{...authoring,storyboardRead:{...authoring.storyboardRead,cutReview}}}));
  save(inserted);
  assert.throws(()=>record(),/joined after the last storyboard read/);
  save(read);
  const before=status();
  record();
  assert.deepEqual(status(),before);
  assert.doesNotThrow(()=>check([target.id]));
  for(const scope of [undefined,[],[shots[0].id],[target.id,shots[0].id]])assert.throws(()=>check(scope),/cut_review_required/);
  target.performance.push({kind:'dialogue',key:'extra',character:'Rae',group:1});
  target.narration=[{id:'extra',speaker:'Rae',delivery:'on_screen',tts:'Goodbye.'}];
  write();
  assert.throws(()=>check([target.id]),/cut_review_required|scenario_speech_changed/);
  assert.throws(()=>record(),/scenario_speech_changed/);
});
