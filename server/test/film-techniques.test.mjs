import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { shotSchema } from '../dist/storyboard.js';
const require=createRequire(import.meta.url);
const catalog=require('../../skills/storyboard/references/film-techniques.js');

test('untrusted technique ids and repeated malformed entries cannot crash diagnostics',()=>{
  for(const id of ['toString','constructor','__proto__']) {
    assert.equal(shotSchema.safeParse({type:'points',shot:{techniques:[{id,reason:'x'}]}}).success,false);
    assert.match(catalog.findings({shot:{techniques:[{id,reason:'x'}]}}).join(),/Unknown technique/);
  }
  assert.doesNotThrow(()=>catalog.findings({shot:{techniques:[null,null,{},{}]}}));
});
