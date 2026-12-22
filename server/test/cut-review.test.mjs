import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import cuts from '../../skills/storyboard/references/cut-review.js';
import {cycle,ticketCutReview} from './workflow-fixture.mjs';

test('cut review questions copied lines and late changes without disqualifying meaningful repetitions',()=>{
  const line='Your last coin?';
  const scenario=kind=>'\x60\x60\x60scenario-json\n'+JSON.stringify({kind,beats:[{events:[
    {key:'offer',kind:'dialogue',text:line},{key:'doubt',kind:'dialogue',text:line},
  ]}]})+'\n\x60\x60\x60';
  assert.equal(cuts.scriptUnits(scenario('evidence')),undefined);
  assert.deepEqual(cuts.inspectCuts(cuts.scriptUnits(scenario('adapted')))[0].ids,['doubt','offer']);
  const board={SCENES:Array.from({length:5},(_,i)=>({id:'s000'+(i+1),scene:1,duration:3,
    shot:{info:'Your last coin.'},narration:[{tts:line,delivery:'on_screen'}]}))};
  const group=cycle('first',board.SCENES.map(s=>s.id));
  group.discovery.shots=['s0004'];
  const {findings}=cuts.cutPacket(board,[group]);
  assert.ok(findings.every(f=>f.level==='warn'));
  assert.equal(findings.find(f=>f.code==='cut_info_echo').ids.length,5);
  assert.ok(findings.some(f=>f.code==='cut_dialogue_run'));
  assert.equal(findings.find(f=>f.code==='cut_delayed_change').ids.length,3);
  board.SCENES[1].moments=[{visible:'His hand opens.',requiresRead:true}];
  assert.ok(!cuts.cutPacket(board,[group]).findings.some(f=>['cut_delayed_change','cut_dialogue_run'].includes(f.code)));
});

test('cut review needs specific retained evidence and a resolved decision in viewing order',()=>{
  const read=ticketCutReview(2), shots=read[0].shots;
  const board={SCENES:shots.map(({id,quote})=>({id,scene:1,shot:{videoDesign:{action:quote}}}))};
  const report={cycles:[cycle('first',shots.map(s=>s.id))]};
  const verify=()=>cuts.requireCutReview(board,report,read);
  verify();
  shots.reverse();
  assert.throws(verify,/cut_review_coverage/);
  shots.reverse();
  shots[1].verdict='merge';
  assert.throws(verify,/cut_review_unresolved/);
  shots[1].verdict='keep';
  shots[1].quote=shots[0].quote;
  assert.throws(verify,/cut_review_quote/);
  shots[1].quote=ticketCutReview(2)[0].shots[1].quote;
  shots[1].loss=shots[0].loss;
  assert.throws(verify,/cut_review_loss/);
  read[0].shorterVersion='TBD';
  assert.throws(verify,/cut_review_alternative/);
});

test('the blind cut review preserves silent reveals and contradictions without exposing director notes or lost cues',t=>{
  const dir=mkdtempSync(join(tmpdir(),'sf-quiet-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const board={SCENES:[
    {id:'s0001',scene:1,duration:4,moments:[{visible:'A coin glints.'}],shot:{info:'secret author explanation'}},
    {id:'s0002',scene:1,narration:[{tts:'I have no money.'}],moments:[{visible:'She closes her fist.'}]},
    {id:'s0003',scene:1,shot:{render:{mode:'motion_html'},motionGraphic:{beats:[{action:'The fare doubles.'}]}}},
    {id:'s0004',scene:1,beat:'cta',narration:[{tts:'Subscribe.'}]},
    {id:'s0005',scene:1,type:'branding',visual:{action:'Logo appears.'}},
  ]};
  writeFileSync(join(dir,'scenes.js'),'window.SCENES='+JSON.stringify(board.SCENES)+';');
  const cli=fileURLToPath(new URL('../../skills/storyboard/references/check-story.js',import.meta.url));
  const text=execFileSync(process.execPath,[cli,dir,'--text','--cuts'],{encoding:'utf8'});
  assert.match(text,/coin glints.*no money.*closes her fist.*fare doubles/s);
  assert.doesNotMatch(text,/secret|Subscribe|Logo/);
  board.SCENES[0].edit={in:2,out:4};
  assert.equal(cuts.cutPerformance(board).some(e=>e.shot===1),false);
});

test('cut review catches dialogue runs fragmented by silent reaction, prop and bystander cuts on v2 speech-timed shots',()=>{
  const board={
    STORY:{shotVideoVersion:2,language:'ko'},
    STRUCTURE:{scenes:[{no:1,place:'Office',time:'Day'}]},
    SCENES:[
      {id:'s0001',scene:1,narration:[{speaker:'lead',tts:'이번 계약서 날짜 봤어요?',delivery:'on_screen'}],moments:[{id:'m1',beatKey:'b1',visible:'Lead speaks.',pictureNeed:'opening'}]},
      {id:'s0002',scene:1,duration:2,moments:[{id:'m2',beatKey:'b2',visible:'Contract paper slides across desk.',pictureNeed:'opening'}]},
      {id:'s0003',scene:1,duration:2,moments:[{id:'m3',beatKey:'b3',visible:'Startled face of Minji.',pictureNeed:'opening'}]},
      {id:'s0004',scene:1,duration:2,moments:[{id:'m4',beatKey:'b4',visible:'Bystander glances from next desk.',pictureNeed:'opening'}]},
      {id:'s0005',scene:1,narration:[{speaker:'minji',tts:'작년 날짜로 잘못 찍혀 있네요!',delivery:'on_screen'}],moments:[{id:'m5',beatKey:'b5',visible:'Minji replies.',pictureNeed:'opening'}]},
    ],
  };
  const group=cycle('office',board.SCENES.map(s=>s.id));
  const {findings}=cuts.cutPacket(board,[group]);
  const runFinding=findings.find(f=>f.code==='cut_dialogue_run');
  assert.ok(runFinding);
  assert.deepEqual(runFinding.ids,['s0001','s0002','s0003','s0004','s0005']);

  // A specific visual/legibility keepCutReason protects a justified cut without silencing remaining micro-cut runs.
  board.SCENES[2].boundaryBefore={kind:'editorial_cut',reason:'Date detail',keepCutReason:'Printed date text is illegible in the two-shot.'};
  const afterJustified=cuts.cutPacket(board,[group]).findings.find(f=>f.code==='cut_dialogue_run');
  assert.equal(afterJustified,undefined);
});
