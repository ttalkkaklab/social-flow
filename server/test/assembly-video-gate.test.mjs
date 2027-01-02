import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {decide,approve,check}=require('../../skills/produce/references/assembly-video-gate.js');
function fixture(fn){
 const root=mkdtempSync(path.join(tmpdir(),'assembly-hitl-'));
 const work=path.join(root,'.work'),board=path.join(root,'storyboard');
 mkdirSync(work);mkdirSync(board);
 try{fn({root,work,board});}finally{rmSync(root,{recursive:true,force:true});}
}
test('quality warnings continue automatically without inventing approval; explicit approval remains traceable',()=>fixture(({work,board})=>{
 const warnings=['shot 1: unresolved visual defects'],inputs={'clip.mp4':'abc'};
 assert.equal(decide(work,board,warnings,inputs).approved,false);
 assert.throws(()=>approve(work,''),/explicit user/);
 approve(work,'User: proceed with the displayed defects');
 const result=decide(work,board,warnings,inputs);
 assert.equal(result.status,'approved-with-warnings');
 assert.deepEqual(result.warnings,warnings);
 assert.equal(decide(work,board,warnings,inputs).approved,true);
 assert.equal(decide(work,board,['shot 1: new defect'],inputs).approved,false);
 assert.equal(decide(work,board,warnings,{'clip.mp4':'changed'}).approved,false);
}));
test('a clean check needs no approval; malformed approval never becomes verified consent',()=>fixture(({work,board})=>{
 assert.equal(decide(work,board,[],{}).status,'pass');
 assert.throws(()=>approve(work,'generic permission'),/present the warnings/);
 assert.equal(decide(work,board,['defect'],{}).status,'continue-with-warnings');
 approve(work,'User message');
 const file=path.join(work,'assembly-video-approval.json');
 const a=JSON.parse(readFileSync(file));
 writeFileSync(file,'{invalid');
 assert.equal(decide(work,board,['defect'],{}).approved,false);
 for(const change of [{kind:'standing'},{at:'invalid'},{reference:' '},{fingerprint:'stale'}]){
  writeFileSync(file,JSON.stringify({...a,...change}));
  assert.equal(decide(work,board,['defect'],{}).status,'continue-with-warnings');
 }
}));
test('unusable manifest wiring reports its error before encoding even with a generic approval',()=>fixture(({work,board})=>{
 writeFileSync(path.join(board,'scenes.js'),'window.SCENES=[{id:"s0001",type:"points",duration:4,narration:[]}];window.PRODUCTION={mode:"full_video"};');
 writeFileSync(path.join(work,'cards.tsv'),'9\tvoice.wav\t4\tnone\n');
 assert.throws(()=>check(work,board),/check-production:|Edit plan card order differs/);
}));

test('assembly rejects broken execution references before collecting quality warnings',()=>fixture(({work,board})=>{
 const shot={id:'s0001',type:'points',duration:4,narration:[]};
 for(const scenes of [[],[shot,shot],[{...shot,shot:{eyeline:{matchShot:'missing'}}}]]) {
  writeFileSync(path.join(board,'scenes.js'),'window.SCENES='+JSON.stringify(scenes)+';');
  assert.throws(()=>check(work,board),/Invalid assembly inputs:/);
 }
}));

import {dialogueBoard, dialogueScript, durationBoard, insertBoard} from './workflow-fixture.mjs';

test('assembly checks only the proposed join against the episode route, including completed shots',()=>fixture(({work,board})=>{
  function inspect(data) {
    writeFileSync(path.join(board,'scenes.js'),dialogueScript(data));
    return check(work,board);
  }
  for (const paths of [false,true]) {
    for (const data of [dialogueBoard(undefined,paths),durationBoard(paths),insertBoard(paths),insertBoard(paths,false)]) {
      const report=inspect(data);
      assert.doesNotMatch(report.warnings.join('\n'),/shot_merge_candidate|cut_capacity_unverified|dialogue_focus_review/);
      assert.ok(report.warnings.length);
      if (!paths) {
        approve(work,'User approved these specific warnings');
        assert.equal(inspect(data).approved,true);
        const changed=structuredClone(data);
        changed.SCENES[0].summary='New story evidence.';
        assert.equal(inspect(changed).approved,false);
      }
    }
    assert.throws(()=>inspect(dialogueBoard([['A'],['B']],paths)),/shot_merge_candidate/);
  }
  const data=durationBoard(true);
  data.SCENES[0].duration=10;
  data.SCENES[0].narration[0].spokenSeconds=10;
  const second=data.SCENES.pop();
  assert.doesNotMatch(inspect(data).warnings.join(),/shot_over_route_limit/);
  data.SCENES.push(second);
  assert.doesNotMatch(inspect(data).warnings.join(),/shot_over_route_limit/);
  data.SCENES[0].duration=15;
  assert.throws(()=>inspect(data),/shot_over_14s/);
}));
