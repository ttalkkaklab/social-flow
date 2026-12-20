import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../dist/config.js';
import { videoEvents } from '../dist/video-events.js';
import { buildOmniBody, generateOmni, OMNI_RATES, omniExtendSchema, omniTextSchema, omniImageSchema, omniReferenceSchema, pollOmni } from '../dist/gemini-omni.js';
import { geminiUsageUsd, uploadGeminiFile } from '../dist/gemini-media.js';
import { png } from './workflow-fixture.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'gemini-omni-'));
  const key = config.geminiApiKey;
  config.geminiApiKey = 'fake-key';
  t.after(() => { config.geminiApiKey = key; rmSync(dir,{recursive:true,force:true}); });
  return dir;
}

test('Gemini Omni distinguishes two frames from two subjects before submission', t => {
  const dir = fixture(t), first = join(dir,'start.png'), last = join(dir,'end.png');
  writeFileSync(first,png);
  writeFileSync(last,Buffer.concat([png,Buffer.from('last')]));
  const args = { prompt:'Follow the cup.', sourceImagePath:first, lastImagePath:last, durationSeconds:10 };
  const frames = buildOmniBody(omniImageSchema.parse(args));
  assert.equal(frames.generation_config.video_config.task,'image_to_video');
  assert.deepEqual(frames.input.map(p=>p.type),['image','image','text']);
  assert.equal(frames.input[1].data,readFileSync(last,'base64'));
  const references = buildOmniBody(omniReferenceSchema.parse({prompt:args.prompt,referenceImagePaths:[last,first]}));
  assert.equal(references.generation_config.video_config.task,'reference_to_video');
  assert.equal(references.input[0].data,frames.input[1].data);
  assert.throws(()=>omniImageSchema.parse({...args,durationSeconds:11}),/10 seconds/);
  assert.throws(()=>omniReferenceSchema.parse({prompt:args.prompt,referenceImagePaths:Array(7).fill(first)}));
  for (const invalid of [{model:'gemini-omni-1.1-flash'}, {generateAudio:false}, {referenceAudioPaths:[first]}, {durationSeconds:2}])
    assert.throws(()=>omniTextSchema.parse({prompt:args.prompt,...invalid}));
});

test('Gemini Omni saves the accepted ID before polling and retries only reads',async t=>{
  const dir = fixture(t), calls = [], ids = [];
  const mp4 = execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=1',
    '-c:v','libx264','-threads','1','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  t.mock.method(globalThis,'setTimeout',fn=>queueMicrotask(fn));
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url:String(url),init});
    if (calls.length === 1) return Response.json({id:'accepted',status:'in_progress'});
    assert.deepEqual(ids,['accepted']);
    if (calls.length === 2) throw new Error('read timed out');
    if (calls.length === 3) return Response.json({id:'accepted',status:'in_progress'});
    return Response.json({id:'accepted',status:'completed',steps:[
      {type:'user_input',content:[{type:'video',data:'reject'}]},
      {type:'model_output',content:[{type:'video',data:mp4.toString('base64')}]}]});
  });
  const args = omniTextSchema.parse({prompt:'Waves break.',durationSeconds:15,resolution:'4k',outputPath:dir});
  const result = await videoEvents.run({submitted:id=>ids.push(id)},()=>generateOmni(args));
  assert.equal(result.success,true,result.error);
  assert.deepEqual(readFileSync(result.videoPath),mp4);
  assert.deepEqual(calls.map(c=>c.init.method),['POST','GET','GET','GET']);
  assert.equal(calls[0].init.headers['Api-Revision'],'2026-05-20');
  assert.deepEqual(JSON.parse(calls[0].init.body),{model:'gemini-omni-1.2-flash',background:true,store:true,
    input:[{type:'text',text:'Waves break.'}],generation_config:{video_config:{task:'text_to_video'}},
    response_format:{type:'video',delivery:'uri',resolution:'4k',duration:'15s',aspect_ratio:'16:9'}});
  assert.ok(calls.slice(1).every(c=>c.url.endsWith('/interactions/accepted')));
});

test('Gemini Omni waits for Files and restricts both the file URI and redirect destination',async t=>{
  fixture(t);
  let uri = 'https://example.org/files/untrusted', state = 'PROCESSING', target = 'https://example.org/stolen';
  const storage = [];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if (String(url).endsWith('/interactions/job')) return Response.json({id:'job',status:'completed',
      steps:[{type:'model_output',content:[{type:'video',uri}]}]});
    if (String(url).endsWith('/files/ready')) return Response.json({state});
    if (String(url).endsWith(':download?alt=media')) return Response.redirect(target);
    storage.push([String(url),init.headers]);
    return new Response(Buffer.from('AAAAFGZ0eXBpc29tAAAAAGlzb20=','base64'));
  });
  await assert.rejects(pollOmni('job'),/Files URI/);
  uri = 'files/ready';
  assert.equal((await pollOmni('job')).state,'running');
  state = 'FAILED';
  assert.deepEqual(await pollOmni('job'),{state:'failed',error:'Gemini file processing failed'});
  state = 'ACTIVE';
  await assert.rejects(pollOmni('job'),/download redirect/);
  target = 'https://storage.googleapis.com/signed/path';
  assert.equal((await pollOmni('job')).state,'done');
  assert.deepEqual(storage,[[target,undefined]]);
});

test('Gemini Omni refuses a header without decodable frames and preserves the original file',async t=>{
  const outputPath=fixture(t), file=join(outputPath,'old.mp4');
  writeFileSync(file,'keep');
  t.mock.method(globalThis,'setTimeout',fn=>queueMicrotask(fn));
  t.mock.method(globalThis,'fetch',async()=>Response.json({id:'bad',status:'completed',
    steps:[{type:'model_output',content:[{type:'video',data:'AAAAFGZ0eXBpc29tAAAAAGlzb20='}]}]}));
  const result=await generateOmni(omniTextSchema.parse({prompt:'Waves.',filename:'old.mp4',outputPath}));
  assert.equal(result.terminal,false);
  assert.equal(result.providerId,'bad');
  assert.match(result.error,/Gemini Omni/);
  assert.equal(readFileSync(file,'utf8'),'keep');
});

test('Gemini Omni stops before a missing key, redacts refusals and never repeats an uncertain POST',async t=>{
  const outputPath=fixture(t);
  const args=omniTextSchema.parse({prompt:'A wave.',outputPath});
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    if (++calls===1) return Response.json({error:{message:'Invalid fake-key'}},{status:403});
    throw new Error('lost response');
  });
  config.geminiApiKey='';
  assert.equal((await generateOmni(args)).terminal,true);
  assert.equal(calls,0);
  config.geminiApiKey='fake-key';
  const rejected=await generateOmni(args);
  assert.equal(rejected.terminal,true);
  assert.doesNotMatch(rejected.error,/fake-key/);
  assert.equal((await generateOmni(args)).terminal,false);
  assert.equal(calls,2);
});

test('Gemini Omni supports reference videos, extend, audio usage settlement and Files API upload', async t => {
  const dir = fixture(t), img = join(dir, 'char.png'), clip2s = join(dir, 'ref2s.mp4'), clip4s = join(dir, 'ref4s.mp4');
  writeFileSync(img, png);
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=2','-c:v','libx264','-threads','1',clip2s]);
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=s=64x64:r=24:d=4','-c:v','libx264','-threads','1',clip4s]);

  const refBody = buildOmniBody(omniReferenceSchema.parse({
    prompt: 'Action leap.', referenceImagePaths: [img], referenceVideoPaths: [clip2s, clip2s], durationSeconds: 10,
  }));
  assert.equal(refBody.generation_config.video_config.task, 'reference_to_video');
  assert.deepEqual(refBody.input.map(p => p.type), ['image', 'video', 'video', 'text']);
  assert.throws(() => omniReferenceSchema.parse({ prompt: 'Action.' }), /at least one/);
  assert.throws(() => omniReferenceSchema.parse({ prompt: 'Action.', referenceVideoPaths: [clip2s, clip2s], durationSeconds: 11 }), /at most 1/);
  assert.throws(() => buildOmniBody(omniReferenceSchema.parse({ prompt: 'Action.', referenceVideoPaths: [clip4s] })), /up to 3 seconds/);

  const extBody = buildOmniBody(omniExtendSchema.parse({ prompt: 'Continue.', sourceVideoPath: clip4s, durationSeconds: 6 }));
  assert.equal(extBody.generation_config.video_config.task, 'extend');
  assert.deepEqual(extBody.input.map(p => p.type), ['video', 'text']);
  assert.throws(() => omniExtendSchema.parse({ prompt: 'Continue.', sourceVideoPath: clip4s, durationSeconds: 11 }));

  const usd = geminiUsageUsd({
    total_input_tokens: 1000, total_output_tokens: 30000, total_thought_tokens: 500,
    output_tokens_by_modality: [{ modality: 'video', tokens: 25000 }, { modality: 'audio', tokens: 5000 }],
  }, 'video', OMNI_RATES);
  assert.equal(usd, (1000 * 1.5 + 30000 * 12 + 500 * 9) / 1e6);
  assert.equal(geminiUsageUsd({
    total_input_tokens: 100, total_output_tokens: 200,
    output_tokens_by_modality: [{ modality: 'image', tokens: 100 }, { modality: 'audio', tokens: 100 }],
  }, 'image', OMNI_RATES), undefined);

  let step = 0;
  t.mock.method(globalThis, 'setTimeout', fn => queueMicrotask(fn));
  t.mock.method(globalThis, 'fetch', async (url) => {
    step++;
    if (step === 1) {
      assert.match(String(url), /\/upload\/v1beta\/files$/);
      return new Response(null, { status: 200, headers: { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=u1' } });
    }
    if (step === 2) {
      assert.match(String(url), /upload_id=u1/);
      return Response.json({ file: { name: 'files/up1', uri: 'https://generativelanguage.googleapis.com/v1beta/files/up1', state: 'PROCESSING' } });
    }
    assert.match(String(url), /\/files\/up1$/);
    return Response.json({ state: 'ACTIVE' });
  });
  const uploaded = await uploadGeminiFile(clip2s, 'video/mp4');
  assert.equal(uploaded.uri, 'https://generativelanguage.googleapis.com/v1beta/files/up1');
  assert.equal(step, 3);
});
