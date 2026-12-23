import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWordCues} from '../../skills/produce/references/word-cue-map.mjs';

test('absolute subtitle starts become exact group-local onsets and preserve provenance',()=>{
 assert.deepEqual(parseWordCues('4.170\t4.500\t첫째\n4.500\t5.000\t둘째\n# aligned 100%',4000,2000),{offsets:[170,500],mode:'aligned'});
 assert.equal(parseWordCues('0\t1\t시험\n# proportional (no aligner)',0,2000).mode,'proportional');
});
test('invalid, unordered and out-of-window cue input fails explicitly',()=>{
 for(const text of ['# aligned','x\t1\t가','0\t-1\t가','1\t2\t가\n0\t1\t나','2\t3\t가'])assert.throws(()=>parseWordCues(text,0,2000));
});
