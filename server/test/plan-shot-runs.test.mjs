import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import planner from '../../skills/storyboard/references/plan-shot-runs.js';

const CLI = fileURLToPath(new URL('../../skills/storyboard/references/plan-shot-runs.js', import.meta.url));

test('CLI and direct API report needs_timing on average-guessed proposals, read project route settings, and enforce shorter route and voice caps', t => {
  let cliPayload;
  try {
    execFileSync(process.execPath, [CLI], {
      input: JSON.stringify({
        hasDialogue: true,
        totalTargetSeconds: 45,
        claimedShotCount: 5,
        assumedAverageSeconds: 9,
        proposedShots: Array.from({ length: 5 }, (_, i) => ({ id: `s000${i + 1}`, summary: `Speaker talks ${i + 1}`, duration: 9 })),
      }),
      encoding: 'utf8',
    });
    assert.fail('Expected non-zero exit for missing dialogue timing');
  } catch (err) {
    assert.equal(err.status, 1);
    cliPayload = JSON.parse(err.stdout);
  }
  assert.equal(cliPayload.status, 'needs_timing');
  assert.equal(cliPayload.route.status, 'unverified');
  assert.ok(cliPayload.findings.some(f => f.code === 'route_limit_unverified'));
  assert.ok(cliPayload.findings.some(f => f.code === 'dialogue_timing_missing'));
  assert.ok(cliPayload.findings.some(f => f.code === 'average_split_guess'));

  // Shorter 8s route ceiling and 2-voice limit split runs cleanly at turn boundaries without fixed quotas.
  const tightRoute = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 8, voiceLimit: 2 },
    events: [
      { id: 't1', place: 'office', time: 'day', kind: 'dialogue', speaker: 'a', text: 'Did you check the effective date on the quarterly supply contract yet?' },
      { id: 't2', place: 'office', time: 'day', kind: 'dialogue', speaker: 'b', text: 'Legal signed off yesterday afternoon, why are you asking right now?' },
      { id: 't3', place: 'office', time: 'day', kind: 'dialogue', speaker: 'c', text: 'Wait, the header still shows last January on every page.' },
    ],
  });
  assert.equal(tightRoute.route.effectiveMaxSeconds, 8);
  assert.ok(tightRoute.recommendedRuns.every(r => r.estimatedSeconds <= 8 && r.speakers.length <= 2));
  assert.ok(tightRoute.recommendedRuns.some(r => r.boundaryKind === 'duration_cut'));
});

test('a cut kept because another face wins the shared frame survives into the recommended runs', () => {
  const join = keepCutReason => { const plan = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 14, voiceLimit: 2 },
    events: [
      { id: 'ask', place: 'room', time: 'day', kind: 'dialogue', speaker: 'son', text: 'How much do you make in an hour?' },
      { id: 'laugh', place: 'room', time: 'day', kind: 'dialogue', speaker: 'father', text: 'Not much. Why?' },
    ],
    proposedShots: [
      { id: 's1', eventIds: ['ask'] },
      { id: 's2', eventIds: ['laugh'], boundaryBefore: { kind: 'editorial_cut', keepCutReason } },
    ],
  }); return [plan.proposedEvaluation.joins[0].verdict, plan.recommendedRuns.length]; };
  for (const reason of [
    'In the shared view his face is smaller than the competing face in front.',
    'His change loses to the larger foreground face.',
    'By the door he is only a small figure.',
    '함께 잡으면 앞사람 얼굴이 더 커서 이 사람의 변화가 밀린다.',
    '공유 화면에서는 아이 얼굴이 아버지 얼굴보다 작다.',
  ]) assert.deepEqual(join(reason), ['keep', 2], reason);
  for (const reason of ['The next person speaks.', 'The red cup is smaller than the blue cup.', 'A larger face for variety.',
    'No competing face or action.', '다음 사람이 말한다.', '얼굴을 더 크게 잡는다.'])
    assert.deepEqual(join(reason), ['co_stage_candidate', 1], reason);
});

test('a reaction cut stays on the person who answers', () => {
  const plan = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 14, voiceLimit: 2 },
    events: [
      { id: 'ask', place: 'room', time: 'day', kind: 'dialogue', speaker: 'son', text: 'How much do you make in an hour?' },
      { id: 'flinch', place: 'room', time: 'day', role: 'reaction', text: 'The father flinches.', seconds: 1.5, keepCutReason: 'The son\'s head hides his face.' },
      { id: 'reply', place: 'room', time: 'day', kind: 'dialogue', speaker: 'father', text: 'Not much. Why?' },
    ],
  });
  assert.deepEqual(plan.recommendedRuns.map(r => r.eventIds), [['ask'], ['flinch', 'reply']]);
});

const speech=(id,speaker,spokenSeconds,delivery='on_screen')=>({id,kind:'dialogue',text:'Yes.',speaker,spokenSeconds,delivery});
const owner=(...eventIds)=>({eventIds});
const reverse={kind:'setup_cut',keepCutReason:'His shoulder hides her face.'};
const propose=(events,proposedShots,maxSeconds=14)=>planner.planShotRuns({language:'en',place:'room',time:'day',
  route:{engine:'astra-genai',model:'minimax-h3',maxSeconds,voiceLimit:2},events,proposedShots});
const ids=p=>p.recommendedRuns.map(r=>r.eventIds);
const issues=p=>p.findings.map(f=>f.code);
const a=speech('a','A',5),b=speech('b','B',2),c=speech('c','A',2);
const date={id:'date',kind:'action',role:'detail',requiresRead:true,durationSeconds:1.5,text:'The contract date.'};

test('duration and voice precedence never move an earned reverse or time cut into the reply',()=>{
  const views=[owner('a'),{...owner('b','c'),boundaryBefore:reverse}];
  for (const [p,basis] of [[propose([a,b,c],views,8),'route_duration_limit'],
    [propose([a,b,{...c,speaker:'C'}],views),'route_voice_limit']]) {
    assert.equal(p.proposedEvaluation.joins[0].basis,basis);
    assert.deepEqual(ids(p),[['a'],['b','c']]);
  }
  const shots=[{lines:[a]},{lines:[b],boundaryBefore:{kind:'time_cut',reason:'Later.'}}];
  const original=structuredClone(shots);
  assert.equal(propose(undefined,shots).recommendedRuns[1].boundaryKind,'time_cut');
  assert.deepEqual(shots,original);
  const face={...owner('b','c'),cutRole:'reaction',requiresRead:true,boundaryBefore:{kind:'setup_cut',reason:reverse.keepCutReason}};
  assert.deepEqual(ids(propose([a,b,c],[owner('a'),face])),[['a'],['b','c']]);
  const listener={...owner('b'),summary:'The listener’s eyes widen.',requiresRead:true,boundaryBefore:face.boundaryBefore};
  const speechOver=[speech('a','A',4),speech('b','B',3,'off_screen')];
  for (const reason of [reverse.keepCutReason,'His shoulder is hiding her face.','His shoulder would have hidden her face.']) {
    listener.boundaryBefore.reason=reason;
    assert.deepEqual(ids(propose(speechOver,[owner('a'),listener],8)),[['a'],['b']],reason);
  }
  for (const reason of ['Keep the blocking simple.', 'She waits behind the counter.','Nothing is hidden.','The shoulder does not hide her face.']) {
    face.boundaryBefore.reason=reason;
    assert.deepEqual(ids(propose([a,b,c],[owner('a'),face])),[['a','b','c']],reason);
  }
});

test('the insert owner protects both edges even when its first event is off-screen speech',()=>{
  const line=speech('b','B',4,'off_screen'), d={...date,concurrentWith:'b'};
  const views=[owner('a'),{...owner('b','date'),shot:{cutRole:'insert'}},owner('c')];
  const p=propose([a,line,d,c],views);
  assert.deepEqual(ids(p),[['a'],['b','date'],['c']]);
  assert.equal(p.recommendedRuns[1].estimatedSeconds,4);
  assert.deepEqual(p.proposedEvaluation.joins.map(j=>j.basis),['visual_constraint','visual_constraint']);
  assert.deepEqual(ids(propose([a,date,c])),[['a'],['date'],['c']]);
  assert.deepEqual(ids(propose([a,date])),[['a'],['date']]);
  assert.ok(issues(propose([a,b,d,c],views)).includes('cut_restage_required'));
  const reaction={...owner('b','date','c'),cutRole:'reaction',boundaryBefore:reverse};
  assert.deepEqual(ids(propose([a,line,{...d,text:'The ring on her finger.'},c],[owner('a'),reaction])),[['a'],['b','date','c']]);
  const raw=propose([a,{...date,concurrentWith:'a'},b]);
  assert.equal(raw.status,'review_cuts');
  assert.deepEqual(ids(raw),[['a','date'],['b']]);
  assert.match(raw.findings.find(f=>f.code==='cut_restage_required').message,/date during a.*return at b/);
  assert.equal(raw.recommendedRuns[0].estimatedSeconds,null);
});

test('the board group clock binds late actions and reports a possible carry only where it changes fit',()=>{
  const action={id:'turn',kind:'action',text:'She turns.',concurrent:true,durationSeconds:6};
  const late=propose([speech('a','A',8),speech('b','B',6),{...action,durationSeconds:9,concurrentWith:'a'}]);
  assert.deepEqual(ids(late),[['a','turn'],['b']]);
  assert.deepEqual(late.recommendedRuns.map(r=>r.estimatedSeconds),[9,6]);
  const lead=propose([{...b,leadInSeconds:2,tailOutSeconds:1},{...action,concurrentWith:'b'},
    {...action,id:'other',concurrentWith:'b',durationSeconds:5}]);
  assert.equal(lead.totalPerformedSeconds,8);
  for (const concurrentWith of [undefined,'a']) {
    const p=propose(undefined,[{lines:[speech('a','A',4),speech('b','B',3)],actions:[{...action,concurrentWith}]}],8);
    assert.deepEqual(issues(p),['cut_overlap_review']);
    assert.equal(p.recommendedRuns[0].timingComplete,false);
    assert.equal(p.proposedEvaluation.shots[0].performedSeconds,null);
  }
  const held=propose([a,action,speech('b','B',6),speech('c','A',2.5),speech('d','A',3)]);
  assert.deepEqual(issues(held),['cut_overlap_review']);
  assert.deepEqual(ids(held),[['a','turn','b','c'],['d']]);
  assert.deepEqual(held.recommendedRuns.map(r=>r.estimatedSeconds),[null,3]);
  for (const at of [5,6]) {
    const turns=Array.from({length:12},(_,i)=>speech('l'+(i+1),i%2?'A':'B',4));
    turns.splice(at,0,{...action,durationSeconds:1});
    const p=propose(turns);
    assert.deepEqual(p.recommendedRuns.map(r=>r.estimatedSeconds),[12,12,12,12]);
    assert.equal(p.status,'ready');
    assert.deepEqual(ids(p).flat(),turns.map(e=>e.id));
  }
});

test('an untimed performance action needs its own clock unless bound to a spoken group',()=>{
  const action={id:'leave',kind:'action',text:'She walks away.'};
  const narration=[speech('a','A',4)];
  const card={id:'A',narration,performance:[{kind:'dialogue',character:'A',group:1},action]};
  const plan=()=>propose(undefined,[card],8);
  assert.deepEqual(issues(plan()),['action_timing_unresolved']);
  assert.equal(plan().status,'review_cuts');
  assert.equal(plan().totalPerformedSeconds,null);
  action.durationSeconds=2;
  assert.equal(plan().totalPerformedSeconds,6);
  delete action.durationSeconds;
  action.withGroup=1;
  assert.equal(plan().totalPerformedSeconds,4);
  delete action.withGroup;
  assert.equal(propose(undefined,[{narration,actions:[action]}],8).totalPerformedSeconds,4);
});

test('bad partitions stop, uncertain ownership preserves the words and only a timed hold can be empty',()=>{
  for (const shots of [[owner('a'),owner('a','b')],[owner('b'),owner('a')],[owner('a'),owner('gone','b')],
    [owner('a')],[owner('a'),owner(),owner('b')]]) {
    const p=propose([a,b],shots);
    assert.ok(issues(p).includes('cut_event_mapping_invalid'));
    assert.deepEqual(p.recommendedRuns,[]);
  }
  const hold=propose([a,b],[owner('a'),{id:'pause',duration:2},owner('b')]);
  assert.equal(hold.totalPerformedSeconds,9);
  assert.deepEqual(hold.proposedEvaluation.shots[1].eventIds,['pause-e1']);
  const loose=propose([a,b],[{lines:[a]},{lines:[b]}]);
  assert.equal(loose.status,'review_cuts');
  assert.deepEqual(ids(loose).flat(),['a','b']);
  assert.equal(loose.recommendedRuns[0].timingComplete,false);
  for (const events of [[a,{...date,concurrentWith:'bogus'}],[{...date,concurrentWith:'date'}],
    [{...date,concurrentWith:'b'},{...date,id:'b',concurrentWith:'date'}]]) {
    assert.ok(issues(propose(events)).includes('cut_anchor_invalid'));
  }
  const crossed=propose([a,b,{...date,concurrentWith:'b'},c,speech('d','A',3)],
    [owner('a'),owner('b'),{...owner('date','c'),cutRole:'reaction'},owner('d')]);
  assert.ok(issues(crossed).includes('cut_restage_required'));
  assert.deepEqual(crossed.recommendedRuns.map(r=>r.timingComplete),[true,false,false,true]);
});

test('exact ceilings, unknown action lengths and consecutive alternatives are independent',()=>{
  for (const t of [7,7.0004]) {
    const p=propose([speech('a','A',t),speech('b','B',t)],[owner('a'),owner('b')]);
    assert.equal(ids(p).length,t===7?1:2);
  }
  assert.ok(issues(propose([speech('x','A',14.1)])).includes('cut_unit_over_limit'));
  assert.equal(propose([{kind:'action',text:'She waits.',requiresRead:true}]).status,'review_cuts');
  const shot=keepCutReason=>({...owner('b'),keepCutReason});
  assert.equal(ids(propose([a,b],[owner('a'),shot('엘리아의 눈빛 변화가 두 사람 사이를 흔드는 목걸이에 묻힌다.')])).length,2);
  assert.equal(ids(propose([a,b],[owner('a'),shot('앞사람 어깨가 아이의 얼굴을 가린다.')])).length,2);
  const unknown=propose([a,b],[owner('a'),shot('La mirada desaparece detrás del hombro.')]);
  assert.equal(unknown.status,'review_cuts');
  assert.match(unknown.proposedEvaluation.joins[0].suggestion,/proposed view/);
  const p=propose([a,b,c,speech('d','A',1)],[owner('a'),owner('b'),{...owner('c'),boundaryBefore:reverse},owner('d')]);
  assert.equal(p.proposedEvaluation.unnecessaryCuts,2);
  assert.ok(!issues(p).includes('fragmented_exchange_review'));
});

test('an action crossing the open edge stays provisional and a late explicit anchor cannot start early',()=>{
  const lines=[speech('a','A',4),speech('b','B',3)];
  const action={id:'gesture',kind:'action',text:'She turns.',concurrent:true,durationSeconds:6};
  const late=propose(undefined,[{lines,actions:[{...action,concurrentWith:'b'}]}],8);
  assert.ok(issues(late).includes('shot_over_route_limit'));
  assert.deepEqual(late.recommendedRuns.map(r=>r.estimatedSeconds),[4,6]);
  assert.ok(issues(propose(undefined,[{lines,actions:[{...action,withGroup:3}]}])).includes('cut_anchor_invalid'));
  const pending=propose([speech('a','A',7),speech('b','B',7),{...action,durationSeconds:8},speech('c','B',8),speech('d','B',2)]);
  assert.deepEqual(ids(pending),[['a','b','gesture','c'],['d']]);
  assert.deepEqual(pending.recommendedRuns.map(r=>r.estimatedSeconds),[null,2]);
  assert.deepEqual(issues(pending),['cut_overlap_review']);
  const mixed=propose([{...a,time:'Day'},{...b,time:'Evening'}],[owner('a','b')]);
  assert.ok(issues(mixed).includes('cut_restage_required'));
  assert.equal(mixed.recommendedRuns[1].boundaryKind,'time_cut');
  const crossing=propose([a,{...action,concurrentWith:'a'},b,c],[owner('a'),owner('gesture','b'),owner('c')]);
  assert.deepEqual(ids(crossing),[['a'],['gesture','b'],['c']]);
});
