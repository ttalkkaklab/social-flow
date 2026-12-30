import {test} from 'node:test';
import assert from 'node:assert/strict';
import transcript from '../../skills/_shared/voice-transcript.js';

test('scene comparison retains tone marks, extra words, missing words and unspaced scripts',()=>{
 const {sampleOverlap,compareTranscript}=transcript;
 assert.deepEqual(compareTranscript('Má nói tên cô ấy','Ma nói cô ấy rồi nhé','vi'),{
   expectedUnits:5,observedUnits:6,insertions:2,deletions:1,substitutions:1});
 assert.deepEqual(compareTranscript('春天到了','春到啦','zh'),{
   expectedUnits:4,observedUnits:3,insertions:0,deletions:1,substitutions:1});
 assert.equal(sampleOverlap('Hỏi tên con gà hả?','HỎI tên con gà!','vi'),'hỏi tên con gà');
 assert.equal(sampleOverlap('Hỏi tên','Hỏi tên con gà','vi'),'');
});
