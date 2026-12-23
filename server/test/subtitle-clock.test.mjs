import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const ref=path.resolve(import.meta.dirname,'../../skills/produce/references');
const {bound}=require(path.join(ref,'subtitle-clock.js'));
test('inside ticks and aligned one-tick windows remain unchanged; only outside endpoints move',()=>{
  assert.deepEqual(bound(1,60,30,'00:00:00,033','00:00:02,033','0:00:00.03','0:00:02.03'),['00:00:00,034','00:00:02,033','0:00:00.04','0:00:02.03']);
  assert.deepEqual(bound(0,2,30,'00:00:00,000','00:00:00,067','0:00:00.00','0:00:00.07'),['00:00:00,000','00:00:00,066','0:00:00.00','0:00:00.06']);
  assert.deepEqual(bound(0,180,30,'00:00:00,280','00:00:05,280','0:00:00.28','0:00:05.28'),['00:00:00,280','00:00:05,280','0:00:00.28','0:00:05.28']);
  assert.deepEqual(bound(1,1,100,'00:00:00,010','00:00:00,020','0:00:00.01','0:00:00.02'),['00:00:00,010','00:00:00,020','0:00:00.01','0:00:00.02']);
});
test('minute/hour carry uses integer ticks, including a legacy printf rounding seconds to 60',()=>{
  assert.deepEqual(bound(1799,2,30,'00:00:59,967','00:01:00,033','0:00:59.97','0:01:00.03'),['00:00:59,967','00:01:00,033','0:00:59.97','0:01:00.03']);
  assert.deepEqual(bound(107999,2,30,'00:59:59,967','01:00:00,033','0:59:59.97','1:00:00.03'),['00:59:59,967','01:00:00,033','0:59:59.97','1:00:00.03']);
  assert.deepEqual(bound(1799,2,30,'00:00:60,000','00:01:00,030','0:00:60.00','0:01:00.03'),['00:01:00,000','00:01:00,030','0:01:00.00','0:01:00.03']);
});
