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

test('archived shot-level MSR dialogue requires matching ordered picture and audio bindings',()=>{
 const turn='Turn 1: Image 1, teacher at SCREEN CENTER (navy tracksuit) speaks using Audio 1. Only this speaker\'s mouth moves; other visible mouths stay closed. Audio 1 (Image 1): "책 펴기 전에 소지품 검사."';
 const plan={tool:'astra_genai_msr',shotId:'s0002',voiceContinuity:{speakers:[{speaker:'teacher',audioIndex:1,imageIndices:[1]}]},args:{prompt:turn}};
 assert.deepEqual(transcript.plannedDialogue(plan),[{shotId:'s0002',speaker:'teacher',delivery:'on_screen',text:'책 펴기 전에 소지품 검사.'}]);
 for(const invalid of [turn.replace('using Audio 1','using Audio 2'),turn.replace('Turn 1','Turn 2'),turn+'\nSomeone says "more"'])
   assert.deepEqual(transcript.plannedDialogue({...plan,args:{prompt:invalid}}),[]);
});
