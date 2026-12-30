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
