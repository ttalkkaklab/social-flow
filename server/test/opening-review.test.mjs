import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { runOpeningReview as run, readOpeningReviewSummary as summary } from '../dist/opening-review.js';
import {readBoard, readStoryboard, storySequenceSchema, writeStorySequences} from '../dist/storyboard.js';
import {setupProject} from './workflow-fixture.mjs';

const settings = {surface:'Instagram Reels',audience:'home cooks'};
const option = (detail, direction='D1') => {
  const text = 'The lid reveals '+detail+'.';
  return {direction,primaryHookType:'cause_mystery',text:text+' Later the seal breaks.',opening:[{kind:'visual',start:0,end:2,text}]};
};
function assess(prepared, scores, extra={}, direction='D1') {
  const item = prepared.packets.find(p => p.direction === direction);
  const verdicts = scores.map((sum,i) => {
    const total = sum/10;
    return {reviewerId:item.sourceRevision+'-'+i,reasonToStay:'At the opening the lid has one visibly split row.',ratings:Array.from({length:5},(_,index) => {
      const score = Math.max(0,Math.min(2,total-2*index));
      return score ? {score,evidence:'At 1 second the split is still hidden.'} : {score};
    })};
  });
  return run({action:'record',stage:prepared.stage,runId:prepared.runId,
    ...(prepared.receipt ? {receipt:prepared.receipt} : {}),direction,
    sourceRevision:item.sourceRevision, packetDigest:item.packetDigest,policyVersion:prepared.policyVersion, verdicts,...extra});
}
const keys = p => p.packets.map(({direction,sourceRevision}) => ({direction,sourceRevision}));
const reserve = (rated,candidates,requestId,extra={}) => run({action:'reserve_revision',stage:rated.stage,runId:rated.runId,
  ...(rated.receipt ? {receipt:rated.receipt} : {}), candidates,requestId,expectedReceiptRevision:rated.receiptRevision,...extra});
const inline = (opts,extra={}) => run({action:'prepare',stage:'synopsis',synopses:opts,...settings,...extra});

test('blind synopsis quotes source cues, excludes the ending and threshold, validates IDs and reviewer evidence',async () => {
  const candidate = option('one split row');
  candidate.opening.push({kind:'sound',start:3,end:4,text:'Later the seal breaks.'});
  const p = await inline([candidate]);
  assert.doesNotMatch(JSON.stringify(p.packets[0].packet),/cause_mystery|Later|40|payoff/);
  assert.equal(p.editsUsed,0);
  await assert.rejects(inline([{...candidate,primaryHookType:'unknown'}]),/hook_type_invalid/);
  await assert.rejects(inline([{...candidate,opening:[{start:0,end:2,text:'Invented words',kind:'speech'}]}]),/must quote/);
  const ratings = Array.from({length:5},()=>({score:1}));
  await assert.rejects(assess(p,[0,0,0],{verdicts:['a','b','c'].map(reviewerId=>({reviewerId,ratings,reasonToStay:'The lid is visible.'}))}),/needs the cue/);
  await assert.rejects(assess(p,[0,0,0],{verdicts:['a','a','c'].map(reviewerId=>({reviewerId,ratings}))}),/distinct/);
  await assert.rejects(assess(p,[0,0,0],{verdicts:['a','b','c'].map(reviewerId=>({reviewerId,ratings:Array.from({length:5},()=>({score:0}))}))}),/witnessed reason/);
  const rated = await assess(p,[30,40,50]);
  assert.equal(rated.metric.value,40); assert.equal(rated.status,'pass');
  await assert.rejects(reserve(rated,keys(p),'invalid'),/Only the current/);
});
test('qualified exact-version observations take precedence; unrelated metrics keep editorial points',async () => {
  const prepare = () => inline([option('one split row')],{policy:{minStarts:100,observedCeiling:35}});
  const p = await prepare(), measured = {source:'channel report',sourceRevision:p.packets[0].sourceRevision,...settings,
    window:'release week',starts:100,endedBefore3:38,durationSeconds:15,denominator:'eligible starts',definition:'ended_before_3s'};
  const rated = await assess(p,[0,0,0],{measurement:measured});
  assert.equal(rated.status,'high'); assert.equal(rated.metric.unit,'percent'); assert.equal(rated.metric.value,38);
  for (const patch of [{starts:99},{sourceRevision:'0'.repeat(64)},{definition:'other'},{durationSeconds:2}]) {
    const fallback = await assess(await prepare(),[10,20,20],{measurement:{...measured,...patch}});
    assert.equal(fallback.status,'pass'); assert.equal(fallback.metric.unit,'points');
  }
});
function makeBoard(t) {
  const path = mkdtempSync(join(tmpdir(),'opening-review-')); t.after(()=>rmSync(path,{recursive:true,force:true}));
  const file = join(path,'scenes.js');
  const shot = (id,duration,action) => ({id,type:'points',scene:1,duration,visual:{action}});
  const data = {STORY:{primaryHookType:'cause_mystery'},STRUCTURE:{sequences:[],scenes:[{no:1}]},
    SCENES:[shot('s0001',2.5,'The lid opens.'), shot('s0002',0.5,'A drop falls.'), shot('s0003',7,'The secret ending.')]};
  const save = () => {
    const raw = Object.entries(data).map(([key,val]) => 'window.'+key+' = '+JSON.stringify(val)+';').join('\n');
    writeFileSync(file,raw); return {path,expectedSha256:createHash('sha256').update(raw).digest('hex')};
  };
  return {data,save,path,file};
}
test('untimed generated openings expose only the witnessed actions and speech, bound to the saved board and playback',async t => {
  const board=makeBoard(t);
  setupProject(board.path);
  const first=board.data.SCENES[0];
  const sequences=[{id:'q1',title:'The lid',purpose:'Find the bell'}];
  board.data.STRUCTURE.sequences=[{...sequences[0],scenes:[1]}];
  board.data.STRUCTURE.scenes[0].summary='The lid opens before the bell rings.';
  for (const shot of board.data.SCENES) shot.summary=shot.visual.action;
  delete first.duration;
  first.shot={render:{mode:'generated_video'}};
  first.visual.character=['mina'];
  first.performance=[{kind:'action',text:'The lid opens. A red hand reaches inside.'},{kind:'dialogue',group:1,character:'mina'}];
  first.narration=[{id:'line1',speaker:'mina',delivery:'on_screen',tts:'Wait for the bell. It only rings once.',estimatedSeconds:6}];
  Object.assign(board.data.STORY,{authoring:'story-first',hookContractVersion:1});
  const prepare=(io,extra={})=>run({action:'prepare',stage:'storyboard',...settings,...io,...extra});
  const io=board.save();
  const absent=await prepare(io);
  assert.equal(absent.packets[0].status,'incomplete');
  assert.deepEqual(absent.packets[0].packet.cues,[]);
  const visual={shotId:first.id,event:1,kind:'visual',text:'The lid opens.',start:0,end:3};
  const speech={shotId:first.id,event:2,kind:'speech',text:'Wait for the bell.',start:0.2,end:2.7};
  const opening={promise:'Who rang the bell?',firstFrame:'The lid opens.',reviewWitness:{cues:[visual,speech]}};
  const saved=writeStorySequences(storySequenceSchema.parse({...io,sequences,opening}));
  assert.equal(saved.written,true,JSON.stringify(saved.findings));
  const read=readStoryboard({path:board.path,level:'outline'});
  assert.deepEqual(JSON.parse(JSON.stringify(read.opening.plan.reviewWitness)),opening.reviewWitness);
  assert.equal(readBoard(board.path).win.SCENES[0].duration,undefined);
  const latest={path:board.path,expectedSha256:read.sha256};
  const reviewed=await prepare(latest);
  const entry=reviewed.packets[0];
  assert.deepEqual(entry.packet.cues,[visual,speech].map(({shotId,event,...cue})=>cue));
  assert.deepEqual(entry.packet.timing,'authored estimate');
  assert.doesNotMatch(JSON.stringify(entry.packet),/red hand|rings once|Who rang|s0001|secret ending/);
  assert.equal((await assess(reviewed,[10,10,10],latest)).status,'pass');
  board.data.STORY.opening=opening;
  first.performance[0].videoDirection='Hold the closed lid longer.';
  const revised=board.save();
  assert.equal(summary(board.path).status,'stale');
  await assert.rejects(assess(reviewed,[10,10,10],revised),/changed|stale/);
  const muted=makeBoard(t);
  Object.assign(muted.data,board.data);
  const silent=await prepare(muted.save(),{playback:'muted'});
  assert.deepEqual(silent.packets[0].packet.cues.map(c=>c.text),[visual.text]);
  assert.notEqual(silent.packets[0].packetDigest,entry.packetDigest);
  for (const [badVisual,badSpeech] of [
    [{...visual,start:0.5},speech], [{...visual,end:2.5},speech], [{...visual,end:4},speech],
    [{...visual,shotId:'s0002'},speech], [{...visual,text:'A secret is waiting.'},speech],
    [visual,{...speech,text:'It only rings once.'}], [visual,{...speech,text:first.narration[0].tts}],
    [visual,{...speech,event:1}], [visual,{...speech,shotId:'s0002'}],
  ]) {
    board.data.STORY.opening={...opening,reviewWitness:{cues:[badVisual,badSpeech]}};
    await assert.rejects(prepare(board.save()),/witness|less than or equal to 3/i);
  }
  // On a shot-video board a stated length asks for a longer take and times nothing inside it.
  board.data.STORY.opening=opening;
  first.duration=4.25;
  const witnessed=[visual,speech].map(({shotId,event,...cue})=>cue);
  assert.notDeepEqual((await prepare(board.save())).packets[0].packet.cues,witnessed);
  board.data.STORY.shotVideoVersion=1;
  assert.deepEqual((await prepare(board.save())).packets[0].packet.cues,witnessed);
});
test('shared limit, fourth synopsis handoff, idempotent concurrent board reservation and best opening recovery',async t => {
  let p = await inline([option('a plain lid')],{policy:{combined:true}}), result;
  for (let round=0;round<4;round++) {
    result = await assess(p,[50,50,50]);
    const reserved = await reserve(result,keys(p),'syn-'+round);
    assert.equal(reserved.slot,round+1);
    const candidate = option('a lid with mark '+round);
    p = await inline([candidate],{receipt:reserved.receipt});
  }
  result = await assess(p,[80,90,100]);
  assert.equal(result.status,'limit_reached'); assert.equal(result.editsRemaining,1);
  const best = result.bestDraft; assert.match(best.snapshot.synopsis.text,/a plain lid/);
  const saved = await reserve(result,keys(p),'no-fifth-synopsis'); assert.equal(saved.status,'limit_reached');
  const board = makeBoard(t);
  board.data.SCENES[0].shot={render:{mode:'still_camera',reason:'The producer prefers the initial render.'}};
  const io=board.save();
  p = await run({action:'prepare',stage:'storyboard',...io,receipt:result.receipt});
  assert.deepEqual(p.packets[0].packet.cues.map(c=>c.text),['The lid opens.','A drop falls.']);
  assert.doesNotMatch(JSON.stringify(p.packets[0].packet),/secret ending|cause_mystery/);
  result = await assess(p,[50,50,60],io);
  const reservations = await Promise.all([reserve(result,keys(p),'board-5',io),reserve(result,keys(p),'board-5',io)]);
  assert.deepEqual(reservations.map(r=>r.slot),[5,5]);
  board.data.SCENES[0].visual.action = 'The blank wall fills the frame.';
  const changed = board.save();
  assert.equal(summary(board.path).status,'stale');
  p = await run({action:'prepare',stage:'storyboard',...changed});
  const last = await assess(p,[60,70,80],changed);
  assert.equal(last.status,'limit_reached'); assert.equal(last.editsRemaining,0);
  assert.equal(last.bestDraft.snapshot.openingShots[0].visual.action,'The lid opens.');
  assert.equal(summary(board.path).metric.value,70);
  board.data.SCENES[0].shot.render.reason='A subsequent budget decision for the same picture.';
  board.save();
  assert.equal(summary(board.path).sourceRevision,last.sourceRevision);
  const patch=last.bestDraft.restorePatch;
  assert.deepEqual(patch.changes,[{path:['shotsById','s0001','visual','action'],operation:'set',
    expected:'The blank wall fills the frame.',value:'The lid opens.'}]);
  assert.doesNotMatch(JSON.stringify(last.bestDraft.snapshot),/producer prefers|render.reason/);
  board.data.SCENES[0].visual.action=patch.changes[0].value;
  const restored=board.save();
  assert.equal(summary(board.path).sourceRevision,last.bestRevision);
  const known=await run({action:'prepare',stage:'storyboard',...restored});
  assert.equal(known.packets[0].sourceRevision,last.bestRevision);
  assert.equal(known.editsRemaining,0); assert.equal(known.packets[0].status,'limit_reached');
  assert.equal(board.data.SCENES[0].shot.render.reason,'A subsequent budget decision for the same picture.');
  const ledger = JSON.parse(readFileSync(join(board.path,'opening-review.json'),'utf8'));
  assert.equal(ledger.ledger.reservations.length,5);
});
test('unresolved speech across three seconds is withheld and a timing-only repair consumes zero revisions',async t => {
  const board=makeBoard(t);
  board.data.SCENES[0]={id:'s0001',type:'points',scene:1,duration:5,shot:{videoDesign:{before:'A closed lid.'}},
    narration:[{id:'line1',speaker:'cook',tts:'The seal breaks in the final word.',estimatedSeconds:5}]};
  let io=board.save();
  let p=await run({action:'prepare',stage:'storyboard',...settings,...io});
  const early = p.packets[0];
  assert.doesNotMatch(JSON.stringify(early.packet),/final word/);
  const incomplete = await assess(p,[0,0,0],io); assert.equal(incomplete.status,'incomplete'); assert.equal(incomplete.editsUsed,0);
  board.data.SCENES[0].narration[0].estimatedSeconds=2;
  io=board.save(); p=await run({action:'prepare',stage:'storyboard',...io});
  assert.notEqual(early.packetDigest,p.packets[0].packetDigest);
  const repaired = await assess(p,[0,0,0],io); assert.equal(repaired.status,'pass'); assert.equal(repaired.editsUsed,0);
});

test('a reserved synopsis batch cannot switch its selected hook or edit an unlisted high candidate',async () => {
  let p=await inline([option('the first row','D1'),option('the second row','D2')]);
  const d1=await assess(p,[60,60,60]);
  const d2=await assess({...p,receipt:d1.receipt},[60,60,60],{},'D2');
  const reserved=await reserve(d2,keys(p).slice(0,1),'only-first');
  await assert.rejects(inline([{...option('the revised row'),primaryHookType:'predict_outcome'}],{receipt:reserved.receipt}),/hook_type_conflict/);
  await assert.rejects(inline([option('an unlisted edit','D2')],{receipt:reserved.receipt}),/reservation/);
  const passedSecond=await assess({...p,receipt:d1.receipt},[0,0,0],{},'D2');
  const onlyFirst=await reserve(passedSecond,keys(p).slice(0,1),'first-fails');
  await assert.rejects(inline([option('updated first'), option('unlisted passing sibling','D2')],{receipt:onlyFirst.receipt}),/reservation/);
});
test('only an explicitly distinct board run resets the counter and preserves the prior receipt',async t => {
  const board=makeBoard(t), io=board.save(), prepare={action:'prepare',stage:'storyboard',...settings,...io};
  const p=await run(prepare), high=await assess(p,[60,60,60],io);
  const hold=await reserve(high,keys(p),'edit',io);
  assert.equal(summary(board.path).pendingSlot,1);
  await assert.rejects(run({...prepare,runId:'another-run'}),/run/);
  const restart={...prepare,startNewRun:true,runId:'another-run',expectedReceiptRevision:hold.receiptRevision};
  const fresh=await run(restart);
  assert.equal(fresh.editsUsed,0);assert.equal(fresh.runId,'another-run');
  assert.equal((await run(restart)).receiptRevision,fresh.receiptRevision);
  const history=JSON.parse(readFileSync(join(board.path,'opening-review.json'),'utf8')).previousRuns;
  assert.equal(history.length,1);assert.equal(history[0].ledger.reservations.length,1);
});

test('synopsis extraction starts at its first paragraph and reads consecutive sentences in source and playback order',async () => {
  const one=option('one row');
  const cue=(text,start=0,kind='visual')=>({kind,start,end:start+0.5,text});
  const closed='A vendor watches a closed lid in silence.';
  await assert.rejects(inline([{...one,text:closed+'\n\nTen minutes later, a hidden rivet breaks.',opening:[cue('a hidden rivet breaks.')]}]),/starting with the first sentence/);
  await assert.rejects(inline([{...one,text:closed+' The timer rings. A rivet breaks.',opening:[cue(closed),cue('A rivet breaks.',1)]}]),/consecutive/);
  await assert.rejects(inline([{...one,text:'One row splits. The seal leaks.',opening:[cue('The seal leaks.'),cue('One row splits.',1)]}]),/first sentence/);
  await assert.rejects(inline([{...one,text:'A vendor waits until the ending when a hidden rivet breaks.',opening:[cue('a hidden rivet breaks.')]}]),/performed clause/);
  const prose='Mina asks, “Which row split?” The vendor points to the left.\n\nThe hinge has a gap.';
  const p=await inline([{...one,text:prose,opening:[cue('Which row split?',0,'speech'),cue('The vendor points to the left.',1.5)]}]);
  assert.deepEqual(p.packets[0].packet.cues.map(c=>c.text),['Which row split?','The vendor points to the left.']);
  assert.doesNotMatch(JSON.stringify(p.packets[0].packet),/hinge|sourceMap/);
  await assert.rejects(inline([{...one,direction:' D2 '}]),/canonical direction/);
});
test('board handoff uses the selected scenario direction even when two candidates share a type',async t => {
  const board=makeBoard(t),io=board.save(), file=join(board.path,'scenario.md');
  const scenario=(direction,type='cause_mystery') => ['---','version: scenario-v2','direction: '+direction,'---','```scenario-json',JSON.stringify({primaryHookType:type}),'```',''].join('\n');
  writeFileSync(file,scenario('D2'));
  const onlyD1=await inline([option('the left row','D1')]);
  const prepare={action:'prepare',stage:'storyboard',...io,...settings};
  await assert.rejects(run({...prepare,receipt:onlyD1.receipt}),/direction/);
  const two=await inline([option('the left row','D1'),option('the right row','D2')]);
  await assert.rejects(run({...prepare,receipt:two.receipt,direction:'D1'}),/direction/);
  const p=await run({...prepare,receipt:two.receipt});
  assert.equal(p.packets[0].direction,'D2');
  const passed=await assess(p,[0,0,0],io,'D2');assert.equal(passed.status,'pass');
  writeFileSync(file,scenario('D2').replace('{"primaryHookType":','{  "primaryHookType" :  '));
  assert.equal(summary(board.path).status,'pass');
  assert.equal(summary(board.path).sourceRevision,passed.sourceRevision);
  writeFileSync(file,scenario('D1'));
  assert.equal(summary(board.path).status,'stale');
  await assert.rejects(assess(p,[0,0,0],io,'D2'),/direction/);
  writeFileSync(file,'bad');
  assert.equal(summary(board.path).status,'incomplete');
  await assert.rejects(run(prepare),/selected_scenario/);
  writeFileSync(file,scenario('D2','predict_outcome'));
  await assert.rejects(run(prepare),/hook_type_conflict/);
  const fresh=makeBoard(t),freshIo=fresh.save(); writeFileSync(join(fresh.path,'scenario.md'),scenario('D2'));
  assert.equal((await run({...prepare,...freshIo})).packets[0].direction,'D2');
});

test('rendered card words reach blind readers and a changed on-screen source invalidates its verdict', async t => {
  const board = makeBoard(t);
  const first = { id: 's0001', type: 'points', scene: 1, duration: 3, title: 'Deadline',
    footnote: 'Before noon', visual: { picture: 'still', overlay: 'html' } };
  board.data.SCENES = [first];
  let io = board.save();
  const prepared = await run({ action: 'prepare', stage: 'storyboard', ...settings, ...io });
  assert.deepEqual(prepared.packets[0].packet.cues.map(c => c.text), ['Deadline', 'Before noon']);
  await assess(prepared, [0, 0, 0], io);
  first.footnote = 'After midnight';
  board.save();
  assert.equal(summary(board.path).status, 'stale');

  const cover = makeBoard(t);
  cover.data.SCENES = [{ ...first, duration: 6, type: 'cover', kicker: 'From the archive', stat: '17', statLabel: 'witnesses' }];
  io = cover.save();
  const waiting = await run({ action: 'prepare', stage: 'storyboard', ...settings, ...io });
  assert.deepEqual(waiting.packets[0].packet.cues.map(c => c.text), ['From the archive', 'Deadline']);
  assert.ok(waiting.packets[0].missing.some(reason => reason.includes('reveals')));
  assert.equal(waiting.packets[0].status, 'incomplete');

  const quote = makeBoard(t);
  quote.data.SCENES = [{ ...first, type: 'quote', speaker: 'Mira', role: 'Witness', text: 'I saw the seal break.' }];
  io = quote.save();
  const quoted = await run({ action: 'prepare', stage: 'storyboard', ...settings, ...io });
  assert.deepEqual(quoted.packets[0].packet.cues.map(c => c.text), ['Mira', 'Witness', 'I saw the seal break.']);
});

test('a recorded opening quotes clip-local speech, checks source and groups, and never guesses words at the boundary', async t => {
  const board = makeBoard(t);
  const shot = {id:'s0001',type:'points',scene:1,duration:4,shot:{videoDesign:{before:'A green light.'}},
    visual:{source:'recording',clip:'recording.mp4'},narration:[],
    performance:[{kind:'dialogue',character:'cook',group:1},
      {kind:'action',withGroup:1,text:'The green light flashes.',durationSeconds:.4}]};
  board.data.SCENES=[{id:'s0002',type:'broll',after:1,duration:1},shot];
  const transcript = {shot:2,source:'recording.mp4',groups:[
    {speaker:'cook',text:'First click.',start:.5,end:1.5},
    {speaker:'cook',text:'Second click.',start:2,end:3},
    {speaker:'cook',text:'The ending.',start:3,end:3.75},
  ]};
  board.data.STORY.transcripts=[transcript];
  let io = board.save();
  const prepare = () => run({action:'prepare',stage:'storyboard',...settings,...io});
  const speech = prepared => prepared.packets[0].packet.cues.filter(cue => cue.kind === 'speech');
  const original = await prepare();
  assert.deepEqual(speech(original), [
    {kind:'speech',text:'First click.',start:.5,end:1.5},
    {kind:'speech',text:'Second click.',start:2,end:3},
  ]);
  assert.ok(original.packets[0].packet.cues.some(cue => cue.kind === 'visual' && cue.text === 'The green light flashes.' && cue.start === .5 && cue.end === .9));
  assert.equal((await assess(original,[0,0,0],io)).status,'pass');
  transcript.groups[0].text='A new click.'; io=board.save();
  assert.equal(summary(board.path).status,'stale');
  const revised=await prepare();
  assert.notEqual(revised.packets[0].packetDigest,original.packets[0].packetDigest);
  transcript.groups[1].end=3.2; transcript.groups[2].start=3.2; io=board.save();
  const crossing = await prepare();
  assert.deepEqual(speech(crossing),[{kind:'speech',text:'A new click.',start:.5,end:1.5}]);
  assert.equal((await assess(crossing,[0,0,0],io)).status,'incomplete');
  for (const corrupt of [
    () => {transcript.source='unrelated.mp4';},
    () => {transcript.source='recording.mp4'; transcript.groups[1].start=.7;},
    () => {transcript.groups[1].start=2; board.data.STORY.transcripts=[transcript,transcript];},
    () => {board.data.STORY.transcripts=[];},
  ]) {
    corrupt(); io=board.save();
    const invalid=await prepare();
    assert.deepEqual(speech(invalid),[]);
    assert.equal((await assess(invalid,[0,0,0],io)).status,'incomplete');
  }
});

test('an alluring false promise can clear the risk ceiling while remaining ineligible for restoration',async t => {
  const board=makeBoard(t),io=board.save();
  const p=await run({action:'prepare',stage:'storyboard',...settings,...io});
  const editorialFinding='The episode never reveals the promised source of the leak.';
  const recorded=await assess(p,[0,0,0],{...io,eligibleForRestore:false,editorialFinding});
  for (const result of [recorded,summary(board.path)]) {
    assert.equal(result.status,'pass'); assert.equal(result.metric.value,0);
    assert.equal(result.editorialValidity,'ineligible'); assert.equal(result.eligibleForRestore,false);
    assert.equal(result.bestRevision,undefined); assert.equal(result.editorialFinding,editorialFinding);
    assert.ok(result.findings.some(f => f.cue === editorialFinding));
    assert.equal(result.witnesses.length,3);
    assert.ok(result.witnesses.every(w => w.reasonToStay.includes('visibly split row')));
    assert.ok(result.findings.some(f => f.cue.includes('visibly split row')));
  }
  assert.equal(recorded.bestDraft,undefined);
  await assert.rejects(reserve(recorded,keys(p),'low-risk',io),/Only the current/);
  board.data.SCENES[0].visual.action='A different steamer opens.'; board.save();
  const stale=summary(board.path);
  assert.equal(stale.status,'stale'); assert.equal(stale.editorialValidity,'unverified'); assert.deepEqual(stale.witnesses,[]);
  const other=await inline([option('a blue lid')]);
  const fallback=await assess(other,[0,0,0],{eligibleForRestore:false});
  assert.match(fallback.editorialFinding,/excluded this revision from restoration/);
  assert.equal(fallback.eligibleForRestore,false);
});
