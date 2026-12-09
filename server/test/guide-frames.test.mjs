import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import guides from '../../skills/storyboard/references/guide-frames.js';

test('coverage distinguishes ordered compositions, unique pictures and missing media in a continuous shot', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'visual-guides-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for (const name of ['original.png','copy.png']) fs.writeFileSync(path.join(dir,name),'same bytes');
  const win={STRUCTURE:{scenes:[{no:1,videoDirection:{durationSeconds:10}}]},SCENES:[{id:'s0001',type:'points',scene:1,
    visual:{guideFrames:[{triggers:['opening'],picture:'She reaches.',path:'original.png'},
      {triggers:['reaction'],picture:'He turns.',path:'copy.png'}, {triggers:['result'],picture:'Both stop.',path:'absent.png'}]}}]};
  const report=guides.guideCoverage(win,dir), p=report.parts[0];
  assert.equal(report.distinctFiles,1);
  assert.deepEqual(report.sceneDurations,[{scene:1,parts:1,shots:1,seconds:10}]);
  assert.deepEqual([p.target,p.planned,p.additionalPlans,p.present,p.uniqueFiles,p.pending,p.duplicateFileUses],[1,3,0,2,1,1,1]);
  assert.equal(p.additionalImages,0);
  assert.deepEqual(p.openings,{total:1,present:1});
  assert.equal(p.shots.length,1);
  assert.deepEqual(p.shots[0].openingWindow,{earliest:0,latest:0,basis:'part_start'});
  win.SCENES.push({id:'s0002',type:'points',scene:1,summary:'She leaves.'});
  assert.deepEqual(guides.guideCoverage(win,dir).parts[0].shots[1].openingWindow,{earliest:0,latest:10,basis:'within_part'});
  delete win.STRUCTURE.scenes[0].videoDirection;
  assert.equal(guides.guideCoverage(win,dir).parts[0].target,2);
  assert.equal(guides.guideCoverage(win,dir).parts[0].additionalImages,1);
  assert.equal(guides.guideCoverage(win,dir).sceneDurations[0].seconds,null);
});

test('opening windows follow the playback shots when scene owners were saved in another order', () => {
  const board = {
    STRUCTURE: {
      sequences: [{id:'seq1', scenes:[1,2]}],
      scenes: [{no:2,videoDirection:{durationSeconds:5}}, {no:1,videoDirection:{durationSeconds:9}}]
    },
    SCENES: [{id:'first',scene:1,type:'points'}, {id:'later',scene:2,type:'points'}]
  };
  const report = guides.guideCoverage(board, os.tmpdir());
  assert.deepEqual(report.sceneDurations.map(row => row.scene), [1,2]);
  assert.deepEqual(report.parts.map(part => [part.key,part.startSeconds,part.endSeconds]), [['1',0,9],['2',9,14]]);
  assert.equal(report.parts[1].shots[0].openingWindow.earliest, 9);
});

test('coverage counts legacy generated openings and keeps graphic shots in playback order', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-openings-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  fs.writeFileSync(path.join(dir,'room.png'),'room');
  const board = {STRUCTURE:{scenes:[{no:1,render:{mode:'generated_video'}}, {no:2}]},SCENES:[
    {id:'room',scene:1,type:'points',visual:{bg:'room.png'}},
    {id:'map',scene:2,type:'points',shot:{render:{mode:'motion_html'}}},
    {id:'door',scene:2,type:'points',shot:{render:{mode:'generated_video'}}}
  ]};
  const [room, mixed] = guides.guideCoverage(board,dir).parts;
  assert.deepEqual(room.openings,{total:1,present:1});
  assert.deepEqual(mixed.openings,{total:1,present:0});
  assert.deepEqual(mixed.shots.map(shot => shot.shotId),['map','door']);
  assert.equal(mixed.additionalImages,1);
  assert.equal(mixed.additionalPlans,1);
  board.STRUCTURE.scenes[1].render = {mode:'motion_html'};
  assert.deepEqual(guides.guideCoverage(board,dir).parts[1].openings,{total:0,present:0});
});

test('an archived supplemental image does not add a second shot opening', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reused-pictures-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  fs.writeFileSync(path.join(dir,'wide.png'), 'same picture');
  fs.copyFileSync(path.join(dir,'wide.png'), path.join(dir,'insert.png'));
  const scene = {no:1,videoDirection:{durationSeconds:6}};
  const shot = {id:'s0001',type:'points',scene:1,visual:{guideFrames:[
    {triggers:['opening'],picture:'The whole invitation.',path:'wide.png'},
    {triggers:['angle'],picture:'The seal fills the frame.',path:'insert.png'}
  ]}};
  const [part] = guides.guideCoverage({STRUCTURE:{scenes:[scene]},SCENES:[shot]},dir).parts;
  assert.deepEqual([part.pending,part.additionalPlans,part.additionalImages],[0,0,0]);
  assert.deepEqual(part.openings,{total:1,present:1});
});

test('each speaker change in an uninterrupted view needs its own composition cue', () => {
  const shot = {id:'s1',type:'points',scene:1,narration:['a','b','a'].map(speaker=>({speaker,tts:'Yes.'})),
    visual:{guideFrames:[{triggers:['opening','speaker'],picture:'A speaks.'}]}};
  const next = {id:'s2',type:'points',scene:1,narration:[{speaker:'a',tts:'One more.'}]};
  const board = {STRUCTURE:{scenes:[{no:1}]},SCENES:[shot,next]};
  const check = () => guides.guideCoverage(board,os.tmpdir()).parts[0].shots;
  const [a,b] = check();
  assert.deepEqual(a.speakerChanges,['a','b','a']);
  assert.deepEqual(a.reviewTriggers,['speaker']);
  assert.deepEqual(b.speakerChanges,[]);
  shot.visual.guideFrames.push({triggers:['speaker'],picture:'B answers.'},{triggers:['speaker'],picture:'A turns back.'});
  assert.deepEqual(check()[0].reviewTriggers,[]);
});
