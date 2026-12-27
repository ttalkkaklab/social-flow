import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { productionMetrics, measureProductionCall } from '../dist/production-metrics.js';

test('a checkpoint finds calls made through an episode alias',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'sf-metrics-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const alias=join(dir,'alias');
  symlinkSync(dir,alias,'junction');
  await measureProductionCall('flow_session',{episode:alias,action:'preflight'},async()=>({content:[]}));
  assert.equal(productionMetrics(dir).stages[0].calls,1);
});

test('metrics count UTF-8 text and failed calls without recording private data or changing results',async()=>{
  const episode='/sample/ep01';
  const args={episode,action:'diff'};
  const reply={content:[{type:'text',text:'한글'},{type:'image',data:'secret'}]};
  assert.equal(await measureProductionCall('flow_session',args,async()=>reply),reply);
  await assert.rejects(measureProductionCall('flow_session',args,async()=>{throw Error('secret');}),/secret/);
  await measureProductionCall('flow_session',{episode,action:'secret'},async()=>({...reply,isError:true}));
  await measureProductionCall('flow_session',{episode,action:'checkpoint'},async()=>reply);
  const report=productionMetrics(episode);
  assert.equal(report.stages.length,2);
  assert.equal(JSON.stringify(report).includes('secret'),false);
  const {ms,...row}=report.stages.find(r=>r.stage==='flow_session.diff');
  assert.ok(ms>=0);
  assert.deepEqual(row,{stage:'flow_session.diff',calls:2,errors:1,textBytes:6});
  assert.equal(report.stages.find(r=>r.stage==='flow_session').errors,1);
  assert.deepEqual(productionMetrics(episode+'2').stages,[]);
  for(let i=0;i<16;i++) await measureProductionCall('storyboard_read',{episode:episode+'/'+i},async()=>reply);
  assert.deepEqual(productionMetrics(episode).stages,[]);
});
