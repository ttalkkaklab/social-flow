import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../dist/config.js';
import { videoEvents } from '../dist/video-events.js';
import { buildOmniBody, generateOmni, omniTextSchema, omniImageSchema, omniReferenceSchema, pollOmni } from '../dist/gemini-omni.js';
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
