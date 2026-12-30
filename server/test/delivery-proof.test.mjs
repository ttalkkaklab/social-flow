import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const delivery=require('../../skills/produce/references/delivery-proof.js');
const {normalize}=require('../../skills/produce/references/check-tts-quality.js');
const hash=s=>createHash('sha256').update(s).digest('hex');
test('delivery gate rejects ad hoc exports, stale media and changed storyboards',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'cinematic-delivery-'));
 try{
  mkdirSync(path.join(dir,'output/video'),{recursive:true});mkdirSync(path.join(dir,'storyboard'));mkdirSync(path.join(dir,'.work'));
  const source='window.SCENES=[{type:"points",transition:"cut"}];';writeFileSync(path.join(dir,'storyboard/scenes.js'),source);
  const out=path.join(dir,'output/video');writeFileSync(path.join(out,'video.mp4'),'master');writeFileSync(path.join(out,'subs.srt'),'subtitles');
  assert.match(delivery.check(dir),/no current assembly proof/);
  const proof={version:1,kind:'storyboard',scenesSha256:hash(source),editCheckSha256:hash('edit'),assembledSha256:hash('assembly'),outputs:{'video.mp4':hash('master'),'video-sub.mp4':null,'subs.srt':hash('subtitles')}};
  writeFileSync(path.join(out,'delivery-proof.json'),JSON.stringify(proof));assert.equal(delivery.check(dir),null);
  writeFileSync(path.join(out,'video-sub.mp4'),'stale burn');assert.match(delivery.check(dir),/output changed/);rmSync(path.join(out,'video-sub.mp4'));
  writeFileSync(path.join(dir,'storyboard/scenes.js'),source+'\n');assert.match(delivery.check(dir),/storyboard changed/);
  rmSync(path.join(dir,'storyboard/scenes.js'));assert.match(delivery.check(dir),/storyboard missing/);
  writeFileSync(path.join(dir,'storyboard/scenes.js'),source+'\n');
  assert.throws(()=>delivery.record(path.join(dir,'.work'),1),/common builder proof/);
  writeFileSync(path.join(dir,'.work/edit.json'),'{}');assert.throws(()=>delivery.record(path.join(dir,'.work'),1),/cannot waive/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('an episode delivered with chapter listening evidence still verifies, and altered evidence does not',t=>{
 const chapters=require('../../skills/produce/references/final-speech-chapters.js');
 const dir=mkdtempSync(path.join(tmpdir(),'chapter-delivery-')),out=path.join(dir,'output/video');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 mkdirSync(out,{recursive:true});mkdirSync(path.join(dir,'storyboard'));
 const text='The last bus is gone. We walk home.',source=`window.SCENES=[{id:"s1",type:"points",narration:[{tts:"${text}",sub:"${text}"}]}];`;
 writeFileSync(path.join(dir,'storyboard/scenes.js'),source);
 const media=path.join(out,'video.mp4');
 const made=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=220:duration=3','-c:a','aac','-y',media]);
 assert.equal(made.status,0,String(made.stderr));
 const pcm=chapters.decode(media),totalSamples=pcm.length/chapters.BYTES,mediaSha256=chapters.hash(readFileSync(media));
 const segments=[{startSeconds:0,expectedText:'The last bus is gone.'},{startSeconds:1.5,expectedText:'We walk home.'}];
 const review={complete:true,confidence:0.95,issues:[],accuracy:99,pronunciation:98,naturalness:97,clarity:98,continuity:97,
  evidence:'Every word is audible to the end.',continuityEvidence:'Both sentences keep one voice.'};
 const pieces=chapters.plan(segments,totalSamples,text).map(piece=>({...piece,model:'reviewer',transcript:null,review,status:'pass',failures:[],
  pcmSha256:chapters.hash(pcm.subarray(piece.startSample*chapters.BYTES,piece.endSample*chapters.BYTES)),payloadBytes:1000,audioSha256:'a'.repeat(64),
  signal:{duration:(piece.endSample-piece.startSample)/chapters.RATE,rmsDb:-20,clippedFraction:0}}));
 const finalSpeech={policy:chapters.POLICY,version:1,model:'reviewer',sampleRate:chapters.RATE,totalSamples,pcmSha256:chapters.hash(pcm),mediaSha256,
  expectedText:text,textSha256:chapters.hash(normalize(text)),segments,pieces,status:'pass',failures:[]};
 finalSpeech.manifestSha256=chapters.manifest(finalSpeech);
 const deliver=speech=>{
  writeFileSync(path.join(out,'delivery-proof.json'),JSON.stringify({version:1,kind:'storyboard',scenesSha256:hash(source),editCheckSha256:hash('edit'),
   assembledSha256:hash('assembly'),outputs:{'video.mp4':mediaSha256,'video-sub.mp4':null,'subs.srt':null},requiresFinalSpeech:true,finalSpeech:speech}));
  return delivery.check(dir);
 };
 assert.equal(deliver(finalSpeech),null);
 const altered=structuredClone(finalSpeech);altered.pieces[0].review.accuracy=100;
 assert.match(deliver(altered),/altered chapter/);
 altered.manifestSha256=chapters.manifest(altered);altered.pcmSha256=hash('other audio');
 assert.match(deliver(altered),/other audio/);
});

test('nested assembly directories record unreviewed speech from the explicit source board',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'nested-delivery-'));
 const assembled=require('../../skills/produce/references/verify-assembled.js'),original=assembled.check;
 try{
  const board=path.join(dir,'storyboard'),work=path.join(dir,'.work/upscale/assembly');
  mkdirSync(board,{recursive:true});mkdirSync(work,{recursive:true});
  const source='window.SCENES=[{id:"s1",type:"points",narration:[{tts:"hello",sub:"hello"}]}];';
  writeFileSync(path.join(board,'scenes.js'),source);
  const output = path.join(board,'video/deliveries','clip-abcdef1234567890-h3-1.mp4');
  mkdirSync(path.dirname(output),{recursive:true}); writeFileSync(output,'checked media');
  const clipHash = hash('checked media'), stage = {level:1,jobId:'stage-one',sha256:hash('source stage')};
  const build = {storyboard:board,scenesSha256:hash(source),videoSha256:{[output]:clipHash}};
  writeFileSync(path.join(work,'build-plan-check.json'),JSON.stringify(build));
  writeFileSync(path.join(work,'edit-check.json'),'{}');writeFileSync(path.join(work,'assembled-check.json'),'{}');
  writeFileSync(path.join(work,'reel-fast.mp4'),'checked master');
  // This regression tests board resolution, not the separately tested media verifier.
  assembled.check=()=>{};
  assert.throws(()=>delivery.record(work,1), /Recheck the assembly plan/);
  writeFileSync(path.join(work,'build-plan-check.json'),JSON.stringify({...build,h3Deliveries:{[clipHash]:[stage]}}));
  delivery.record(work,1);
  const proof=JSON.parse(require('node:fs').readFileSync(path.join(work,'delivery-proof.json'),'utf8'));
  assert.deepEqual(proof.h3Sources,[stage]);
  assert.equal(proof.requiresFinalSpeech,true);
  assert.equal(proof.finalSpeech.policy,'speech-unreviewed-v1');
  assert.equal(proof.finalSpeech.mediaSha256,hash('checked master'));
  const speech=require('../../skills/produce/references/check-final-tts.js');
  speech.review(work);
  assert.equal(JSON.parse(require('node:fs').readFileSync(path.join(work,'final-tts-warnings.json'),'utf8')).status,'not_reviewed');
 }finally{assembled.check=original;rmSync(dir,{recursive:true,force:true});}
});

test('audience cues follow measured insert pieces and final speed on either side of a seam', () => {
 const event=(a,b)=>({shotId:'s0007',id:'bend',bodyStartSeconds:a,bodyEndSeconds:b});
 const segments=[{bodyStart:0,splicedStart:0},{bodyStart:15,splicedStart:17.04}];
 const [left,right]=delivery.audienceDelivery([event(13.4,15),event(15,17)],segments,1.25);
 assert.equal(left.deliveryStartSeconds,10.72);
 assert.equal(left.deliveryEndSeconds,12);
 assert.ok(Math.abs(right.deliveryStartSeconds-17.04/1.25)<1e-8);
 assert.ok(Math.abs(right.deliveryEndSeconds-19.04/1.25)<1e-8);
 assert.equal(delivery.audienceDelivery([event(13.4,15)],undefined,1.25)[0].deliveryStartSeconds,undefined);
});

test('the final score clock excludes inserted footage and follows delivery speed',()=>{
 const [beat]=delivery.deliveryScore([{id:'hero',songId:'so_hero',startSeconds:1,endSeconds:4}],
   [{bodyStart:0,splicedStart:0},{bodyStart:2,splicedStart:5}],2);
 assert.deepEqual(beat.deliveryRanges,[{startSeconds:0.5,endSeconds:1},{startSeconds:2.5,endSeconds:3.5}]);
 const [muted]=delivery.deliveryScore([{id:'gate',startSeconds:1,endSeconds:7}],
   [{bodyStart:0,splicedStart:0}],1,[[2,4],[3,5],[6,8]]);
 assert.deepEqual(muted.deliveryRanges,[{startSeconds:1,endSeconds:2},{startSeconds:5,endSeconds:6}]);
 assert.deepEqual(delivery.deliveryScore([{startSeconds:1,endSeconds:2}],[{bodyStart:0,splicedStart:0}],1,[[0,3]])[0].deliveryRanges,[]);
 assert.equal(beat.songId,'so_hero');assert.equal(beat.listening,'not_reviewed');
});
