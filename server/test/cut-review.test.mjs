import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import cuts from '../../skills/storyboard/references/cut-review.js';
import {cycle,ticketCutReview} from './workflow-fixture.mjs';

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
  assert.throws(verify,e=>['cut_review_alternative','cut_review_loss'].every(code=>e.message.includes(code)));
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

test('time and earned detail joins break dialogue adjacency without changing deletion evidence',()=>{
  const cards=Array.from({length:4},(_,i)=>({id:'s000'+(i+1),scene:1,type:'points',duration:2,shot:{},
    narration:[{speaker:'A',tts:'Turn '+i+'.',delivery:'on_screen'}],boundaryBefore:{kind:'setup_cut'}}));
  const board={SCENES:cards}, group=[{id:'q',shotIds:cards.map(c=>c.id)}];
  const units=()=>cuts.boardUnits(board,group);
  const run=()=>cuts.inspectCuts(units()).some(f=>f.code==='cut_dialogue_run');
  assert.equal(run(),true);
  cards[1].boundaryBefore.kind='time_cut';
  assert.equal(run(),false);
  cards[1].boundaryBefore={kind:'setup_cut',reason:'The date is too small to read.'};
  cards[1].shot.cutRole='insert';
  assert.equal(run(),false);
  assert.equal(units()[1].outside,true);
  assert.ok(!JSON.stringify(units()).includes('too small'));
  cards[1].boundaryBefore.keepCutReason='Nothing is hidden.';
  const unit=units()[1];
  assert.equal(unit.protectedBeat,true);
  assert.equal(unit.outside,false);
});
