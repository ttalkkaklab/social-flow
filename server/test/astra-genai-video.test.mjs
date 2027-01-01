import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config } from '../dist/config.js';
import { astraGenaiBaseUrl, genaiProductionWait } from '../dist/astra-genai-client.js';
import { genaiTextToVideoSchema, genaiImageToVideoSchema, genaiReferenceSchema, buildGenaiVideoBody, buildGenaiReferenceBody, generateGenaiVideo, getGenaiVideoStatus, upscaleH3Video, h3UploadPath, h3CommonFrames, checkH3CommonValidation } from '../dist/astra-genai-video.js';
import { parseVideoArgs, speechVideoCapabilities } from '../dist/video-registry.js';
import { scenePromptProfile, promptGuidance } from '../dist/scene-prompt-profile.js';
const base = { prompt: 'Clouds cross the sky.', model: 'ltx-2.5-22b-distilled', duration: 5, resolution: '1280x704', reserveUsd: 0 };
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genai-video-'));
  const fetch = globalThis.fetch, key = config.astraGenaiApiKey; config.astraGenaiApiKey = 'fixture';
  t.after(() => { globalThis.fetch = fetch; config.astraGenaiApiKey = key; fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}
const route = url => new URL(String(url)).pathname;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const heroOpening = [{ character: 'hero', images: [1], position: 'standing on the left by the desk' }];
const pairOpening = [...heroOpening, { character: 'witness', images: [2], position: 'seated in the right foreground' }];

test('H3 source edits require uploaded video and recover the same request on the production origin', async t => {
  const dir = setup(t), source = path.join(dir,'motion.mp4'), opening = path.join(dir,'opening.png');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=yellow:s=32x32:d=0.2','-c:v','libx264',source]);
  execFileSync('ffmpeg',['-v','error','-i',source,'-frames:v','1',opening]);
  const args = {model:'minimax-h3',resolution:'544x960',reserveUsd:0,outputPath:dir,filename:'edit.mp4',
    sourceVideoPath:source,shots:[{id:'picture',frames:141,imagePath:opening}],prompt:'Edit <Video 1> with the doorway in {picture.image}.'};
  const receiptPath = path.join(dir,'edit.mp4.astra-genai.json');
  const posts = [], bodies = [];
  let upload = false;
  globalThis.fetch = async (url, options) => {
    const endpoint = route(url);
    assert.equal(new URL(url).origin,'https://genai.astravision.co.kr');
    if (endpoint === '/v1/uploads') {
      if (!upload) return new Response(null,{status:404});
      const {sha256} = JSON.parse(options.body);
      return Response.json({upload_id:sha256,chunk_size:65536,chunks:1});
    }
    if (endpoint.includes('/chunks/')) return Response.json({});
    if (endpoint.endsWith('/complete')) {
      const id = endpoint.split('/')[3];
      return Response.json({file_id:id,uri:'genai-file://' + id});
    }
    if (endpoint.endsWith('/validate')) {
      const request = JSON.parse(options.body);
      assert.equal(request.mode,'video2video');
      assert.equal(request.input.source_video.url,'genai-file://' + sha256(fs.readFileSync(source)));
      return Response.json({resolved:{...request.parameters,model:args.model,mode:request.mode,source_video:'<Video 1>'},warnings:[]});
    }
    if (endpoint === '/v1/generations') {
      posts.push(options.headers['X-Request-ID']); bodies.push(options.body);
      return posts.length === 1 ? new Response(null,{status:503}) : Response.json({id:'edit-job'},{status:202});
    }
    return Response.json({id:'edit-job',status:'running'});
  };
  await assert.rejects(generateGenaiVideo('scene',args),/genai_edit_upload_required/);
  assert.equal(fs.existsSync(receiptPath),false); assert.equal(posts.length,0);
  upload = true;
  await assert.rejects(generateGenaiVideo('scene',args),/503/);
  const saved = JSON.parse(fs.readFileSync(receiptPath));
  assert.deepEqual([saved.baseUrl,saved.operation,saved.h3Stage],['https://genai.astravision.co.kr','video2video',undefined]);
  assert.equal((await getGenaiVideoStatus({receiptPath,download:false})).jobId,'edit-job');
  assert.equal(posts.length,2); assert.equal(posts[0],posts[1]); assert.equal(bodies[0],bodies[1]);
});

test('image-to-video body follows the common schema and leaves automatic duration to the gateway', () => {
  const args = genaiImageToVideoSchema.parse({ ...base, duration: null, imageUri: 'https://example.com/start.png', lastFrameUri: null });
  assert.deepEqual(buildGenaiVideoBody(args), {
    kind: 'video', model: base.model, mode: 'image2video',
    input: { text: base.prompt, images: [{ url: 'https://example.com/start.png' }] },
    parameters: { width: 1280, height: 704, fps: 24, generate_audio: true },
  });
  assert.equal(buildGenaiVideoBody(genaiTextToVideoSchema.parse(base), 'text-to-video').parameters.duration_seconds, 5);
  for (const input of [{ ...base, fps: 30 }, { ...base, seed: -1 }, { ...base, model: 'ltx-2-5-pro' }]) assert.equal(genaiTextToVideoSchema.safeParse(input).success, false);
  assert.throws(() => parseVideoArgs('astra_genai_text2video', { ...base, requiredSeconds: 5 }), /not supported/);
  assert.equal(speechVideoCapabilities('astra-genai', base.model).audioConditioning, false);
  assert.equal(speechVideoCapabilities('astra-genai', base.model, 'audio').audioConditioning, true);
  // A local start frame travels as a checked data URI; a non-HTTPS URI or two sources are refused.
  const png = path.join(os.tmpdir(), `genai-frame-${process.pid}.png`);
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64'));
  try { assert.match(buildGenaiVideoBody(genaiImageToVideoSchema.parse({ ...base, imagePath: png })).input.images[0].url, /^data:image\/png;base64,/); }
  finally { fs.rmSync(png, { force: true }); }
  for (const frame of [{ imageUri: 'file:///tmp/a.png' }, { imageUri: 'https://example.com/a.png', imagePath: png }, {}])
    assert.equal(genaiImageToVideoSchema.safeParse({ ...base, ...frame }).success, false, JSON.stringify(frame));
});
test('submission is persisted before status failure and the same receipt resumes without another POST', async t => {
  const dir = setup(t), args = { ...base, outputPath: dir, filename: 'clip.mp4' };
  let posts = 0;
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') { posts++; return Response.json({ id: 'job-1' }, { status: 202 }); }
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'clip.mp4.astra-genai.json')));
    assert.equal(saved.jobId, 'job-1');
    return Response.json({ id: 'job-1', status: 'unrecognized' });
  };
  await assert.rejects(generateGenaiVideo('text-to-video', args));
  await assert.rejects(generateGenaiVideo('text-to-video', args));
  assert.equal(posts, 1);
  await assert.rejects(generateGenaiVideo('text-to-video', { ...args, prompt: 'changed' }), /conflicts/);
});
test('I2V references travel on the common route with their frame fields and resume without another POST', async t => {
  const dir=setup(t), args={...base,imageUri:'https://example.com/start.png',lastFrameUri:'https://example.com/end.png',
    openingPositions:heroOpening, references:[{imageUri:'https://example.com/hero.png'},{imageUri:'https://example.com/room.png',background:true}],
    generateAudio:false,outputPath:dir,filename:'combined.mp4'};
  assert.equal(genaiImageToVideoSchema.safeParse({...args,model:'ltx-2.5-22b-dev'}).success,false);
  assert.equal(genaiImageToVideoSchema.safeParse({...args,duration:null}).success,false);
  assert.equal(genaiImageToVideoSchema.safeParse({...args,references:[{imageUri:args.imageUri,background:true}]}).success,false);
  let posts=0;
  globalThis.fetch=async(url,options)=>{
    if(options.method==='POST'){
      posts++;assert.equal(route(url),'/v1/generations');
      const body=JSON.parse(options.body);
      assert.deepEqual([body.kind,body.model,body.mode],['video',args.model,'image2video']);
      assert.deepEqual(body.input.images,[{url:args.imageUri}]);assert.deepEqual(body.input.last_frame,{url:args.lastFrameUri});
      assert.equal(body.parameters.generate_audio,false);
      assert.deepEqual(body.input.references,[{url:args.references[0].imageUri,background:false},{url:args.references[1].imageUri,background:true}]);
      return Response.json({id:'combined-job'}, {status:202});
    }
    assert.equal(route(url),'/v1/generations/combined-job');
    return Response.json({id:'combined-job',status:'failed',error:{message:'fixture'}});
  };
  await assert.rejects(generateGenaiVideo('image-to-video',args),error=>error.terminal===true);
  assert.equal(posts,1);
  await assert.rejects(generateGenaiVideo('image-to-video',args),error=>error.terminal===true);
  assert.equal(posts,1);
});
test('I2V keeps the opening frame and both subject voice slots in a single request', async t => {
  const dir = setup(t);
  const refs = [1, 2].map(n => ({ imageUri: `https://example.com/${n}.png`, audioUri: `https://example.com/${n}.wav` }));
  const args = { ...base, imageUri: 'https://example.com/start.png', references: refs, openingPositions: pairOpening, outputPath: dir };
  for (const references of [[{ ...refs[0], background: true }, refs[1]], [refs[0], refs[1], refs[0]]])
    assert.equal(genaiImageToVideoSchema.safeParse({ ...args, references }).success, false);
  for (const openingPositions of [undefined, [], heroOpening, [heroOpening[0], heroOpening[0]], [{ ...heroOpening[0], images: [1, 3] }]])
    assert.equal(genaiImageToVideoSchema.safeParse({ ...args, openingPositions }).success, false);
  let posts = 0;
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') {
      posts++;
      const body = JSON.parse(options.body);
      assert.deepEqual(body.input.images, [{ url: args.imageUri }]);
      assert.match(body.input.text, /witness \(Image 2\): seated in the right foreground/);
      assert.deepEqual(body.input.references.map(r => [r.url, r.audio.url]), refs.map(r => [r.imageUri, r.audioUri]));
      return Response.json({ id: 'pinned' }, { status: 202 });
    }
    return Response.json({ id: 'pinned', status: 'failed', error: { message: 'fixture' } });
  };
  await assert.rejects(generateGenaiVideo('image-to-video', args), e => e.terminal === true);
  assert.equal(posts, 1);
});
test('a rejected submission frees its output name; one status 5xx is polled through and a failed job is terminal', async t => {
  const dir = setup(t), args = { ...base, outputPath: dir, filename: 'clip.mp4' };
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms = 0, ...rest) => realSetTimeout(fn, ms >= 1000 ? 0 : ms, ...rest);
  t.after(() => { globalThis.setTimeout = realSetTimeout; });
  globalThis.fetch = async () => Response.json({ detail: 'unsupported resolution' }, { status: 422 });
  await assert.rejects(generateGenaiVideo('text-to-video', args), error => error.terminal === true);
  assert.equal(fs.existsSync(path.join(dir, 'clip.mp4.astra-genai.json')), false);
  let gets = 0;
  globalThis.fetch = async (url, options) => options.method === 'POST' ? Response.json({ id: 'job-3' })
    : ++gets === 1 ? new Response('busy', { status: 503 }) : Response.json({ id: 'job-3', status: 'failed', error: { message: 'oom' } });
  await assert.rejects(generateGenaiVideo('text-to-video', args), error => error.terminal === true && /oom/.test(error.message));
  assert.equal(gets, 2);
  let recoveryGets = 0;
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.method, 'GET');
    return ++recoveryGets < 4 ? new Response('busy', {status:503}) : Response.json({id:'job-3', status:'cancelled'});
  };
  await assert.rejects(generateGenaiVideo('text-to-video', args, undefined, {statusRetries:3}), error => error.terminal && error.httpStatus === 200);
  assert.equal(recoveryGets, 4);
});
test('cancelling a refused generation stops the retry but an in-flight acceptance still gets a receipt', async t => {
  const dir = setup(t), args = { ...base, outputPath: dir, filename: 'held.mp4' };
  const receipt = path.join(dir, 'held.mp4.astra-genai.json');
  const sleep = genaiProductionWait.sleep;
  t.after(() => { genaiProductionWait.sleep = sleep; });
  const cancelled = new AbortController();
  let posts = 0, waitSignal;
  genaiProductionWait.sleep = async (_, signal) => { waitSignal = signal; cancelled.abort(); };
  globalThis.fetch = async (_url, options) => {
    if (options.method === 'GET') return Response.json({data:[]});
    if (++posts > 1) return Response.json({id:'unexpected'});
    return Response.json({error:{code:'service_unavailable', message:'production_priority: busy'}},
      {status:503, headers:{'Retry-After':'120'}});
  };
  await assert.rejects(generateGenaiVideo('text-to-video', args, cancelled.signal), {name:'AbortError'});
  assert.equal(posts, 1);
  assert.equal(waitSignal, cancelled.signal);
  assert.equal(fs.existsSync(receipt), false);

  const accepted = new AbortController();
  globalThis.fetch = async (_url, options) => {
    if (options.method === 'GET') return Response.json({data:[]});
    accepted.abort();
    options.signal.throwIfAborted();
    return Response.json({id:'accepted'});
  };
  await assert.rejects(generateGenaiVideo('text-to-video', args, accepted.signal), {name:'AbortError'});
  assert.equal(JSON.parse(fs.readFileSync(receipt)).jobId, 'accepted');
});

test('two live preparations follow the same accepted job after racing to claim its filename', async t => {
  const dir = setup(t), args = { ...base, outputPath: dir, filename: 'shared.mp4' };
  let posts = 0;
  globalThis.fetch = async (_url, options) => {
    if (options.method === 'POST') {
      posts++;
      return Response.json({ id: 'shared-job' });
    }
    return Response.json({ id: 'shared-job', status: 'failed', error: { message: 'terminal fixture' } });
  };
  const run = () => generateGenaiVideo('text-to-video', args, new AbortController().signal);
  const results = await Promise.allSettled([run(), run()]);
  assert.equal(posts, 1);
  for (const result of results) {
    assert.equal(result.status, 'rejected');
    assert.match(result.reason.message, /shared-job failed.*terminal fixture/);
  }
});

test('completed LTX result downloads verified video and cached recovery needs no network', async t => {
  const dir = setup(t), source = path.join(dir, 'source.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:d=0.1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', source]);
  const bytes = fs.readFileSync(source); let posts = 0, privateResult = false;
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') { posts++; return Response.json({ id: 'job-2' }); }
    if (route(url) === '/v1/generations/job-2') return Response.json({ id: 'job-2', status: 'succeeded', outputs: [privateResult
      ? { url: '/v1/ltx/desktop/assets/video-id/bytes', authentication: 'gateway_token' } : { url: 'https://results.example/out.mp4' }] });
    if (privateResult) assert.equal(options.headers.Authorization, 'Bearer fixture');
    else assert.equal(options.headers, undefined);
    return new Response(bytes);
  };
  const result = await generateGenaiVideo('image-to-video', { ...base, imageUri: 'https://example.com/start.png', outputPath: dir, filename: 'clip.mp4' });
  assert.equal(result.downloaded, true); assert.equal(posts, 1);
  privateResult = true;
  assert.equal((await generateGenaiVideo('image-to-video', { ...base, imageUri: 'https://example.com/start.png', outputPath: dir, filename: 'private.mp4' })).downloaded, true);
  globalThis.fetch = async () => assert.fail('cached result must not make a request');
  assert.equal((await getGenaiVideoStatus({ receiptPath: result.receiptPath, download: true })).videoPath, result.videoPath);
  fs.writeFileSync(result.videoPath, 'changed');
  await assert.rejects(getGenaiVideoStatus({ receiptPath: result.receiptPath, download: true }), /changed/);
});

test('MSR validates slots, geometry and frame timing against its independent contract', async () => {
  const { genaiMsrSchema, buildGenaiMsrBody } = await import('../dist/astra-genai-video.js');
  const ref = { imageUri: 'https://example.com/person.png' };
  const args = { prompt: 'Person in image 1 says hello in image 2.', openingPositions: heroOpening, references: [{ ...ref, audioUri: 'https://example.com/voice.wav' }, { ...ref, background: true }], reserveUsd: 0 };
  const body = buildGenaiMsrBody(genaiMsrSchema.parse({ ...args, duration: 5 }));
  assert.equal(genaiMsrSchema.safeParse({ ...args, openingPositions: undefined }).success, false);
  const objectOnly = genaiMsrSchema.parse({ ...args, references: [{ ...ref, nonCharacter: true }], openingPositions: [] });
  assert.equal(buildGenaiMsrBody(objectOnly).input.text, args.prompt);
  assert.equal(buildGenaiMsrBody(objectOnly).input.images[0].nonCharacter, undefined);
  assert.deepEqual([body.kind, body.model, body.mode], ['video', 'ltx-msr', 'msr']);
  assert.equal(body.parameters.duration_seconds, 5); assert.equal(body.parameters.num_frames, undefined);
  assert.deepEqual(body.input.images[0].audio, { url: 'https://example.com/voice.wav' });
  assert.equal(body.input.images[1].background, true);
  for (const extra of [{ references: Array(5).fill(ref) }, { references: Array(2).fill({ ...ref, background: true }) }, { width: 1920, height: 1920 }, { numFrames: 120 }, { duration: 5, numFrames: 121 }, { duration: 360 }, { model: base.model }, { references: [{ imagePath: 'x', imageUri: ref.imageUri }] }])
    assert.equal(genaiMsrSchema.safeParse({ ...args, ...extra }).success, false);
});

test('MSR preserves positive prompts and only sends effective negatives to an advertised backend', async t => {
  const { genaiMsrSchema, buildGenaiMsrBody } = await import('../dist/astra-genai-video.js');
  const dir = setup(t);
  const args = { prompt: 'The person says "Hello."', openingPositions: heroOpening, references: [{ imageUri: 'https://example.com/person.png' }], reserveUsd: 0, outputPath: dir, filename: 'negative.mp4' };
  const parsed = genaiMsrSchema.parse(args), body = buildGenaiMsrBody(parsed);
  assert.ok(body.input.text.endsWith(args.prompt));
  assert.match(body.input.text, /hero \(Image 1\): standing on the left by the desk/);
  assert.deepEqual(genaiMsrSchema.parse(parsed), parsed); // Planning and execution both parse.
  assert.equal(body.parameters.negative_prompt, undefined);
  assert.equal(body.parameters.guidance_scale, undefined); // Keep distilled CFG=1 unless explicitly changed.
  assert.equal(genaiMsrSchema.safeParse({ ...args, prompt: 'x'.repeat(2000 - (body.input.text.length - args.prompt.length)) }).success, true);
  assert.equal(genaiMsrSchema.safeParse({ ...args, prompt: 'x'.repeat(5001) }).success, false);
  const negative = { ...args, negativePrompt: 'subtitles, captions', guidanceScale: 2 };
  for (const extra of [{ guidanceScale: undefined }, { guidanceScale: 1 }, { guidanceScale: 11 }, { negativePrompt: ' ' }])
    assert.equal(genaiMsrSchema.safeParse({ ...negative, ...extra }).success, false);
  let posts = 0, fields = ['guidance_scale'];
  globalThis.fetch = async (url, options) => {
    if (route(url) === '/v1/models') return Response.json({ data: [{ id: 'ltx-msr', kind: 'video', parameters_by_mode: { msr: fields } }] });
    if (options.method === 'POST') {
      posts++;
      const sent = JSON.parse(options.body);
      assert.equal(sent.parameters.negative_prompt, negative.negativePrompt);
      assert.equal(sent.parameters.guidance_scale, 2);
      assert.equal(sent.input.text, body.input.text);
      return Response.json({ id: 'negative-job' }, { status: 202 });
    }
    return Response.json({ id: 'negative-job', status: 'unrecognized' });
  };
  await assert.rejects(generateGenaiVideo('msr', negative), /ltx_fields_unsupported/);
  assert.equal(posts, 0); assert.equal(fs.existsSync(path.join(dir, 'negative.mp4.astra-genai.json')), false);
  fields = ['negative_prompt', 'guidance_scale'];
  await assert.rejects(generateGenaiVideo('msr', negative));
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'negative.mp4.astra-genai.json'), 'utf8')).jobId, 'negative-job');
  await assert.rejects(generateGenaiVideo('msr', negative));
  assert.equal(posts, 1);
});

test('MSR sends local sources as chunked file ids, leaves HTTPS alone and resumes without uploading again', async t => {
  const dir = setup(t), source = path.join(dir, 'reference.png'), wav = path.join(dir, 'voice.wav');
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=s=256x128','-frames:v','1',source]);
  fs.writeFileSync(wav, Buffer.alloc(64, 1));
  const args = { prompt: 'The person says hello.', openingPositions: heroOpening, references: [{ imagePath: source, audioPath: wav }, { imageUri: 'https://example.com/place.png', background: true }],
    width:64,height:64,reserveUsd: 0, outputPath: dir, filename: 'msr.mp4' };
  const uploads = [];
  let submitted;
  globalThis.fetch = async (url, options) => {
    const at = route(url);
    if (at.startsWith('/v1/uploads')) {
      uploads.push(`${options.method} ${at}`);
      const id = `u${uploads.filter(call => call.endsWith('/v1/uploads')).length}`;
      if (at === '/v1/uploads' && id === 'u1') assert.equal(JSON.parse(options.body).size,fs.statSync(source).size);
      if (at === '/v1/uploads') return Response.json({ upload_id: id, chunk_size: 5 * 1024 * 1024, chunks: 1 });
      if (at.endsWith('/complete')) return Response.json({ file_id: at.split('/')[3], uri: `genai-file://${at.split('/')[3]}`, expires_at: '2099-01-01T00:00:00Z' });
      return new Response(null, { status: 204 });
    }
    if (at === '/v1/generations') { submitted = JSON.parse(options.body); return Response.json({ id: 'msr-job' }, { status: 202 }); }
    return Response.json({ id: 'msr-job', status: 'failed', error: { message: 'fixture' } });
  };
  await assert.rejects(generateGenaiVideo('msr', args), /fixture/);
  assert.equal(submitted.input.images[0].url, 'genai-file://u1');
  assert.equal(submitted.input.images[0].audio.url, 'genai-file://u2');
  assert.equal(submitted.input.images[1].url, 'https://example.com/place.png');
  assert.ok(JSON.stringify(submitted).length < 2000);
  const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'msr.mp4.astra-genai.json'), 'utf8'));
  const { genaiMsrSchema, buildGenaiMsrBody } = await import('../dist/astra-genai-video.js');
  // The receipt binds the request as written, not the per-upload file ids.
  assert.equal(receipt.fingerprint, sha256(JSON.stringify(buildGenaiMsrBody(genaiMsrSchema.parse(args)))));
  const before = uploads.length;
  await assert.rejects(generateGenaiVideo('msr', args), /fixture/);
  assert.equal(uploads.length, before);
});

test('an MSR 400 or 422 for a lost genai-file id uploads again and resubmits once', async t => {
  const { forgetGenaiUploads } = await import('../dist/astra-genai-upload.js');
  const dir = setup(t), source = path.join(dir, 'reference.png');
  fs.writeFileSync(source, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64'));
  for (const gone of [400, 422]) {
    forgetGenaiUploads();
    const args = { prompt: 'The person waves.', openingPositions: heroOpening, references: [{ imagePath: source }], reserveUsd: 0, outputPath: dir, filename: `gone-${gone}.mp4` };
    let creates = 0;
    const submissions = [];
    globalThis.fetch = async (url, options) => {
      const at = route(url);
      if (at === '/v1/uploads') { creates++; return Response.json({ upload_id: `g${creates}`, chunk_size: 4 * 1024 * 1024, chunks: 1 }, { status: 201 }); }
      if (at.endsWith('/complete')) return Response.json({ file_id: at.split('/')[3], uri: `genai-file://${at.split('/')[3]}`, expires_at: '2099-01-01T00:00:00Z' });
      if (at.startsWith('/v1/uploads')) return new Response(null, { status: 204 });
      if (at === '/v1/generations') {
        submissions.push(JSON.parse(options.body).input.images[0].url);
        if (submissions.length === 1) return Response.json({ error: { type: 'invalid_request_error', message: 'input.images.0.url: genai-file not found or expired' } }, { status: gone });
        return Response.json({ id: 'msr-gone' }, { status: 202 });
      }
      return Response.json({ id: 'msr-gone', status: 'failed', error: { message: 'fixture' } });
    };
    await assert.rejects(generateGenaiVideo('msr', args), /fixture/);
    assert.deepEqual(submissions, ['genai-file://g1', 'genai-file://g2'], String(gone));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, `gone-${gone}.mp4.astra-genai.json`), 'utf8')).jobId, 'msr-gone');
  }
});

test('audio-to-video follows the common audio2video body and its data URI limits', async t => {
  const { genaiAudioToVideoSchema, buildGenaiAudioBody, genaiAudioUri, GENAI_AUDIO_DATA_URI_MAX } = await import('../dist/astra-genai-video.js');
  const dir = setup(t), wav = path.join(dir, 'line.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=0.2', '-ac', '1', wav]);
  const audio = { prompt: 'A presenter speaks to camera.', model: 'ltx-2.5-22b-dev', resolution: '1280x720', reserveUsd: 0 };
  const body = buildGenaiAudioBody(genaiAudioToVideoSchema.parse({ ...audio, audioPath: wav, imageUri: 'https://example.com/a.png', lastFrameUri: 'https://example.com/b.png' }));
  // The track sets the length: no duration and no generate_audio.
  assert.deepEqual(body, { kind: 'video', model: audio.model, mode: 'audio2video',
    input: { text: audio.prompt, audio: { url: `data:audio/wav;base64,${fs.readFileSync(wav).toString('base64')}` },
      images: [{ url: 'https://example.com/a.png' }], last_frame: { url: 'https://example.com/b.png' } },
    parameters: { width: 1280, height: 720, fps: 24 } });
  globalThis.fetch=async (url,options)=>{
    if(options.method==='POST') {
      assert.equal(route(url),'/v1/generations');
      assert.equal(JSON.parse(options.body).input.audio.url,body.input.audio.url);
      return Response.json({id:'a2v-job'});
    }
    return Response.json({id:'a2v-job',status:'failed',error:{message:'fixture'}});
  };
  await assert.rejects(generateGenaiVideo('audio-to-video',{...audio,audioPath:wav,outputPath:dir,filename:'take.mp4'}),e=>e.terminal);
  const receipt=JSON.parse(fs.readFileSync(path.join(dir,'take.mp4.astra-genai.json')));
  assert.equal(receipt.conditioningAudioSha256,sha256(fs.readFileSync(wav)));
  for (const extra of [{}, { audioPath: wav, audioUri: 'https://example.com/a.wav' }, { audioPath: wav, model: 'ltx-2.5-22b-distilled', negativePrompt: 'subtitle' },
    { audioPath: wav, prompt: '  ' }, { audioPath: wav, duration: 6 }, { audioPath: wav, generateAudio: true }, { audioPath: wav, cameraMotion: 'static' },
    { audioPath: wav, lastFrameUri: 'https://example.com/b.png' }, { audioPath: wav, fps: 30 }])
    assert.equal(genaiAudioToVideoSchema.safeParse({ ...audio, ...extra }).success, false, JSON.stringify(Object.keys(extra)));
  assert.equal(GENAI_AUDIO_DATA_URI_MAX, 15_000_000);
  assert.ok(genaiAudioUri('data:audio/ogg;base64,' + 'A'.repeat(15_000_000)));
  assert.throws(() => genaiAudioUri('data:audio/ogg;base64,' + 'A'.repeat(15_000_004)), /15,000,000/);
  assert.throws(() => genaiAudioUri('data:audio/x-wav;base64,AAAA'), /audio\/wav/);
  assert.throws(() => genaiAudioUri(undefined, path.join(dir, 'line.flac')), /\.wav/);
});

test('private compatibility results cannot send the gateway token to foreign URLs', async t => {
  const dir = setup(t);
  for (const [i, url] of ['https://other.example/v1/ltx/desktop/assets/id/bytes',
    new URL('/v1/ltx/desktop/generations/id', astraGenaiBaseUrl()).href,
    new URL('/v1/ltx/desktop/assets/id/bytes?redirect=other', astraGenaiBaseUrl()).href].entries()) {
    let requests = 0;
    globalThis.fetch = async (_url, options) => {
      requests++;
      if (options.method === 'POST') return Response.json({ id: 'private-job' });
      if (requests > 2) assert.fail('Invalid private result was fetched');
      return Response.json({ id: 'private-job', status: 'succeeded', outputs: [{ url, authentication: 'gateway_token' }] });
    };
    await assert.rejects(generateGenaiVideo('text-to-video', { ...base, outputPath: dir, filename: `unsafe-${i}.mp4` }), /Invalid private/);
    assert.equal(requests, 2);
  }
});

test('exact frames reach the common body as num_frames with no seconds conversion', () => {
  const args = { ...base, duration: undefined, numFrames: 121 };
  const { parameters } = buildGenaiVideoBody(genaiTextToVideoSchema.parse(args), 'text-to-video');
  assert.equal(parameters.num_frames, 121);
  assert.equal(Object.hasOwn(parameters, 'duration_seconds'), false);
  for (const change of [{ duration: 5 }, { numFrames: 120 }])
    assert.equal(genaiTextToVideoSchema.safeParse({ ...args, ...change }).success, false);
});

// A scene's response can be lost after the gateway made the job. Its receipt keeps the exact body and X-Request-ID,
// and replaying them returns the job the first request made instead of rendering again.
test('a scene receipt without a job is linked by one replay of its saved request inside the window', async t => {
  const dir = setup(t), receiptPath = path.join(dir, 'scene.mp4.astra-genai.json'), requestPath = path.join(dir, 'scene.generation.json');
  const saved = { kind: 'video', model: 'ltx-2.5-22b-distilled', mode: 'scene', input: { prompt: '{hero.face} waves.' }, parameters: { width: 64, height: 64, fps: 24 } };
  fs.writeFileSync(requestPath, JSON.stringify(saved));
  const receipt = { version: 1, baseUrl: astraGenaiBaseUrl(), operation: 'scene', fingerprint: 'f', videoPath: path.join(dir, 'scene.mp4'),
    requestId: 'scene-f', requestPath, submittedAt: new Date().toISOString(), status: 'submitting' };
  fs.writeFileSync(receiptPath, JSON.stringify(receipt));
  // Cancelling recovery cannot establish whether the original submission was accepted.
  const cancelled = new AbortController();
  const sleep = genaiProductionWait.sleep;
  t.after(() => { genaiProductionWait.sleep = sleep; });
  genaiProductionWait.sleep = async (_, signal) => { cancelled.abort(); signal.throwIfAborted(); };
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts++;
    return Response.json({error:{code:'service_unavailable',message:'production_priority: busy'}},
      {status:503,headers:{'Retry-After':'120'}});
  };
  await assert.rejects(getGenaiVideoStatus({receiptPath, download:false, signal:cancelled.signal}), {name:'AbortError'});
  assert.equal(attempts, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(receiptPath)), receipt);
  assert.deepEqual(JSON.parse(fs.readFileSync(requestPath)), saved);

  const posts = [];
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') {
      posts.push({ at: route(url), requestId: options.headers['X-Request-ID'], body: JSON.parse(options.body) });
      return Response.json({ id: 'scene-job' }, { status: 202 });
    }
    assert.equal(route(url), '/v1/generations/scene-job');
    return Response.json({ id: 'scene-job', status: 'running' });
  };
  assert.deepEqual(await getGenaiVideoStatus({ receiptPath, download: false }), { jobId: 'scene-job', status: 'processing', downloaded: false, review: 'not_reviewed' });
  assert.deepEqual(posts, [{ at: '/v1/generations', requestId: 'scene-f', body: saved }]);
  const linked = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  assert.deepEqual([linked.jobId, linked.status], ['scene-job', 'submitted']);
  assert.equal((await getGenaiVideoStatus({ receiptPath, download: false })).jobId, 'scene-job');
  assert.equal(posts.length, 1);
  // Past the window the gateway may no longer tie the request ID to its job, so nothing is sent.
  fs.writeFileSync(receiptPath, JSON.stringify({ ...receipt, submittedAt: new Date(Date.now() - 24 * 3600_000).toISOString() }));
  globalThis.fetch = async () => assert.fail('no request after the replay window');
  await assert.rejects(getGenaiVideoStatus({ receiptPath, download: false }), /genai_replay_window_passed/);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath, 'utf8')).jobId, undefined);
});

test('a new plan of the same scene sends its own request ID, so a retry after a failure is a new job', async t => {
  const dir = setup(t), face = path.join(dir, 'hero.png');
  fs.writeFileSync(face, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64'));
  const scene = filename => ({ model: 'ltx-2.5-22b-distilled', prompt: '{hero.face} waves.', resolution: '64x64', reserveUsd: 0, outputPath: dir, filename,
    cast: [{ id: 'hero', images: [{ role: 'face', imagePath: face }] }], shots: [{ id: 's1', frames: 24, imagePath: face }] });
  const ids = [];
  globalThis.fetch = async (url, options) => {
    if (route(url) === '/v1/uploads') return new Response(null, { status: 404 });
    if (route(url) === '/v1/generations/validate')
      return Response.json({ resolved: { num_frames: 25, prompt: 'Image 1 waves.', labels: { 'hero.face': 'Image 1' }, shots: [{ id: 's1', start_frame: 0 }] }, warnings: [] });
    if (options.method === 'POST') { ids.push(options.headers['X-Request-ID']); return Response.json({ id: 'job-' + ids.length }, { status: 202 }); }
    return Response.json({ id: route(url).split('/').pop(), status: 'failed', error: { message: 'out of memory' } });
  };
  for (const filename of ['take-1.mp4', 'take-2.mp4']) await assert.rejects(generateGenaiVideo('scene', scene(filename)), /failed/);
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  assert.ok(ids.every(id => /^scene-[a-f0-9]{64}$/.test(id)));

  // A status read must not start another submission while the first is waiting to retry.
  const cancelled = new AbortController(), sleep = genaiProductionWait.sleep;
  t.after(() => { genaiProductionWait.sleep = sleep; });
  const receiptPath = path.join(dir, 'held.mp4.astra-genai.json');
  const fetch = globalThis.fetch;
  let submissions = 0, savedRequest;
  globalThis.fetch = async (url, options) => {
    if (route(url) === '/v1/generations' && ++submissions === 1)
      return Response.json({error:{code:'service_unavailable',message:'production_priority: busy'}},
        {status:503,headers:{'Retry-After':'120'}});
    return fetch(url, options);
  };
  genaiProductionWait.sleep = async () => {
    savedRequest = JSON.parse(fs.readFileSync(receiptPath)).requestPath;
    await assert.rejects(getGenaiVideoStatus({receiptPath, download:false}), {code:'ELOCKED'});
    cancelled.abort();
  };
  await assert.rejects(generateGenaiVideo('scene', scene('held.mp4'), cancelled.signal), {name:'AbortError'});
  assert.equal(submissions, 1);
  assert.equal(fs.existsSync(receiptPath), false);
  assert.equal(fs.existsSync(savedRequest), false);
});

test('a scene download must have the native 8k+1 frames and is cut back to the storyboard frames', async t => {
  const dir = setup(t), receiptPath = path.join(dir, 'scene.mp4.astra-genai.json'), target = path.join(dir, 'scene.mp4');
  const clip = frames => {
    const file = path.join(dir, `native-${frames}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:r=24', '-f', 'lavfi', '-i', 'sine', '-frames:v', String(frames),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file]);
    return fs.readFileSync(file);
  };
  const native = clip(33), short = clip(25);
  // 28 storyboard frames render as the next 8k+1 count, 33.
  const receipt = { version: 1, baseUrl: astraGenaiBaseUrl(), operation: 'scene', fingerprint: 'f', videoPath: target, jobId: 'scene-job', status: 'submitted',
    expected: { width: 64, height: 64, fps: 24, frames: 28, audio: true }, native: { width: 64, height: 64, fps: 24, frames: 33, audio: true } };
  fs.writeFileSync(receiptPath, JSON.stringify(receipt));
  let served;
  globalThis.fetch = async url => route(url) === '/v1/generations/scene-job'
    ? Response.json({ id: 'scene-job', status: 'succeeded', outputs: [{ url: 'https://results.example/scene.mp4' }] })
    : new Response(served);
  served = short;
  await assert.rejects(getGenaiVideoStatus({ receiptPath, download: true }), /requested video frames/);
  assert.equal(fs.existsSync(target), false);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath, 'utf8')).status, 'submitted');
  served = native;
  assert.equal((await getGenaiVideoStatus({ receiptPath, download: true })).videoPath, target);
  const frames = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', target], { encoding: 'utf8' });
  assert.equal(Number(frames), 28);
  const done = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  assert.equal(done.status, 'completed');
  assert.equal(done.sha256, sha256(fs.readFileSync(target)));
  assert.equal(done.nativeSha256, sha256(native));
  assert.notEqual(done.sha256, done.nativeSha256);
  assert.deepEqual(fs.readFileSync(done.nativePath),native);
  assert.equal((await getGenaiVideoStatus({receiptPath,download:true})).nativePath,done.nativePath);
  const legacy={...done,model:'minimax-h3',h3Stage:0};
  delete legacy.fingerprint;
  fs.writeFileSync(receiptPath,JSON.stringify({...legacy,status:'submitted'}));
  await assert.rejects(getGenaiVideoStatus({receiptPath,download:true}),/fingerprint/);
  fs.writeFileSync(receiptPath,JSON.stringify(legacy));
  assert.equal((await getGenaiVideoStatus({receiptPath,download:true})).jobId,done.jobId);
  fs.writeFileSync(done.nativePath,'changed original');
  await assert.rejects(getGenaiVideoStatus({receiptPath,download:true}), /cached native output changed/);
});

test('a composite H3 upload requires a verified master at the requested level', async t => {
  const dir=setup(t), file=path.join(dir,'video.mp4'), proof=path.join(dir,'delivery-proof.json');
  fs.writeFileSync(file,'stand-in master');
  const outputs={'video.mp4':sha256(fs.readFileSync(file))};
  assert.equal(await h3UploadPath(file),file);
  fs.writeFileSync(proof,JSON.stringify({outputs,h3Sources:[{level:0}]}));
  await assert.rejects(h3UploadPath(file),/Rebuild the upload master/);
  fs.writeFileSync(proof,JSON.stringify({outputs,h3Sources:[{level:1}]}));
  assert.equal(await h3UploadPath(file,1),file);
  await assert.rejects(h3UploadPath(file,2),/Rebuild the upload master/);
  fs.writeFileSync(proof,JSON.stringify({outputs,h3Sources:[{level:2}]}));
  assert.equal(await h3UploadPath(file),file);
  fs.appendFileSync(file,'changed edit');
  await assert.rejects(h3UploadPath(file),/differs from its H3 assembly proof/);
});

test('MiniMax H3 text2video and image2video schemas, wire bodies, aspect ratio, lastFrame-only and LTX non-regression', t => {
  const dir = setup(t);
  const okPng = path.join(dir, 'ok.png'), widePng = path.join(dir, 'wide.png');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', okPng]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=256x32', '-frames:v', '1', widePng]);

  // H3 T2V: optional resolution omitted, 8000-char prompt, 17n+5 frame snapping, generate_audio always true on wire.
  const t2v = genaiTextToVideoSchema.parse({
    prompt: 'A'.repeat(3000), model: 'minimax-h3', duration: 6, numInferenceSteps: 20, seed: 7, generateAudio: false, reserveUsd: 0,
  });
  const t2vBody = buildGenaiVideoBody(t2v, 'text-to-video');
  assert.deepEqual(t2vBody, {
    kind: 'video', model: 'minimax-h3', mode: 'text2video',
    input: { text: 'A'.repeat(3000) },
    parameters: { fps: 24, generate_audio: true, duration_seconds: 6, num_inference_steps: 20, seed: 7 },
  });
  assert.equal(h3CommonFrames({ duration: 5 }), 124);
  assert.equal(h3CommonFrames({ duration: 5.17 }), 124);
  assert.equal(h3CommonFrames({ duration: 6 }), 158);
  assert.equal(h3CommonFrames({ duration: 14.38 }), 345);

  // H3 T2V schema rejections: blank prompt, non-32 resolution, non-24 fps, steps < 8, out-of-range frames, LTX-only fields.
  for (const bad of [
    { prompt: '   ', model: 'minimax-h3', reserveUsd: 0 },
    { prompt: 'Walk', model: 'minimax-h3', resolution: '500x500', reserveUsd: 0 },
    { prompt: 'Walk', model: 'minimax-h3', resolution: '1024x1024', reserveUsd: 0 }, // 1,048,576 > 1,032,192
    { prompt: 'Walk', model: 'minimax-h3', fps: 25, reserveUsd: 0 },
    { prompt: 'Walk', model: 'minimax-h3', duration: 4, reserveUsd: 0 }, // snaps to 107 < 124
    { prompt: 'Walk', model: 'minimax-h3', duration: 15, reserveUsd: 0 }, // snaps > 345
    { prompt: 'Walk', model: 'minimax-h3', numInferenceSteps: 6, reserveUsd: 0 },
    { prompt: 'Walk', model: 'minimax-h3', negativePrompt: 'subtitles', reserveUsd: 0 },
    { prompt: 'Walk', model: 'minimax-h3', lora: ['cinemagraph'], reserveUsd: 0 },
  ]) assert.equal(genaiTextToVideoSchema.safeParse(bad).success, false, JSON.stringify(bad));

  // H3 I2V: lastFrame alone allowed, duration optional, 1:4..4:1 aspect ratio enforced, LTX keyframes/references refused.
  const i2vLastOnly = genaiImageToVideoSchema.parse({
    prompt: 'Camera settles on the door.', model: 'minimax-h3', lastFramePath: okPng, reserveUsd: 0,
  });
  const i2vBody = buildGenaiVideoBody(i2vLastOnly, 'image-to-video');
  assert.equal(i2vBody.mode, 'image2video');
  assert.equal(i2vBody.input.images, undefined);
  assert.match(i2vBody.input.last_frame.url, /^data:image\/png;base64,/);
  assert.equal(i2vBody.parameters.width, undefined);
  assert.equal(i2vBody.parameters.generate_audio, true);

  assert.throws(() => buildGenaiVideoBody(genaiImageToVideoSchema.parse({
    prompt: 'Too wide.', model: 'minimax-h3', imagePath: widePng, reserveUsd: 0,
  }), 'image-to-video'), /image_aspect/);
  assert.equal(genaiImageToVideoSchema.safeParse({ prompt: 'No frames', model: 'minimax-h3', reserveUsd: 0 }).success, false);
  assert.equal(genaiImageToVideoSchema.safeParse({
    prompt: 'Bad refs', model: 'minimax-h3', imagePath: okPng,
    references: [{ imagePath: okPng }], openingPositions: heroOpening, duration: 6, reserveUsd: 0,
  }).success, false);

  // LTX non-regression: resolution still required, prompt > 2000 rejected, non-integer duration rejected, audio2video stays LTX-only.
  assert.equal(genaiTextToVideoSchema.safeParse({ prompt: 'Clouds.', model: 'ltx-2.5-22b-distilled', reserveUsd: 0 }).success, false);
  assert.equal(genaiTextToVideoSchema.safeParse({ ...base, prompt: 'A'.repeat(2001) }).success, false);
  assert.equal(genaiTextToVideoSchema.safeParse({ ...base, duration: 5.5 }).success, false);
  assert.equal(speechVideoCapabilities('astra-genai', 'minimax-h3', 'audio').audioConditioning, false);
  assert.equal(speechVideoCapabilities('astra-genai', 'minimax-h3', 'reference').nativeSpeech, true);
  assert.equal(scenePromptProfile('astra_genai_reference', 'minimax-h3').referenceLabels, 'picture_audio_tags');
  assert.match(promptGuidance('astra_genai_img2video', 'minimax-h3').reference, /prompt-h3\.md$/);
  assert.match(promptGuidance('astra_genai_img2video', 'ltx-2.5-22b-distilled').reference, /prompt-ltx-msr\.md$/);
});

test('MiniMax H3 T2V validates, replays via X-Request-Id within 23h, and locally mutes stereo output on generateAudio:false', async t => {
  const dir = setup(t);
  const stereoSource = path.join(dir, 'stereo-124.mp4');
  execFileSync('ffmpeg', [
    '-v', 'error', '-f', 'lavfi', '-i', 'color=s=544x960:r=24', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-ac', '2', '-frames:v', '124', '-t', String(124 / 24), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', stereoSource,
  ]);
  const stereoBytes = fs.readFileSync(stereoSource);
  const target = path.join(dir, 'h3-muted.mp4'), receiptPath = target + '.astra-genai.json';
  const posts = [], postBodies = [];
  let validateCalls = 0;
  globalThis.fetch = async (url, options) => {
    const endpoint = route(url);
    assert.equal(new URL(url).origin, 'https://genai.astravision.co.kr');
    if (endpoint === '/v1/generations/validate') {
      validateCalls++;
      const req = JSON.parse(options.body);
      assert.equal(req.mode, 'text2video');
      assert.equal(req.parameters.generate_audio, true);
      assert.equal(req.parameters.width, undefined);
      return Response.json({ resolved: { model: 'minimax-h3', mode: 'text2video', fps: 24, num_frames: 124, width: null, height: null, num_inference_steps: 16 }, warnings: [] });
    }
    if (endpoint === '/v1/generations') {
      posts.push(options.headers['X-Request-ID']);
      postBodies.push(options.body);
      return posts.length === 1 ? new Response('edge timeout', { status: 503 }) : Response.json({ id: 'h3-t2v-1' }, { status: 202 });
    }
    if (endpoint === '/v1/generations/h3-t2v-1') {
      return Response.json({
        id: 'h3-t2v-1', model: 'minimax-h3', mode: 'text2video', status: 'succeeded',
        outputs: [{ url: 'https://genai.astravision.co.kr/results/h3-t2v-1.mp4', duration_seconds: 5.167 }],
      });
    }
    if (endpoint === '/results/h3-t2v-1.mp4') return new Response(stereoBytes);
    throw new Error('unexpected route ' + endpoint);
  };

  // First call loses acknowledgement after POST -> persists receipt with requestId/requestPath/submittedSha256.
  await assert.rejects(generateGenaiVideo('text-to-video', {
    prompt: 'Rain falls across a quiet alley.', model: 'minimax-h3', generateAudio: false, reserveUsd: 0, outputPath: dir, filename: 'h3-muted.mp4',
  }), /503/);
  assert.equal(validateCalls, 1);
  assert.equal(posts.length, 1);
  const pending = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  assert.equal(pending.operation, 'text2video');
  assert.equal(pending.model, 'minimax-h3');
  assert.equal(pending.requestId, posts[0]);
  assert.ok(pending.requestPath && fs.existsSync(pending.requestPath));
  assert.match(pending.submittedSha256, /^[a-f0-9]{64}$/);

  // Recovery replays the exact same X-Request-ID and body, downloads stereo MP4, and strips audio losslessly while retaining .native.mp4.
  const recovered = await getGenaiVideoStatus({ receiptPath, download: true });
  assert.equal(posts.length, 2);
  assert.equal(posts[0], posts[1]);
  assert.equal(postBodies[0], postBodies[1]);
  assert.equal(recovered.jobId, 'h3-t2v-1');
  assert.equal(recovered.videoPath, target);
  assert.equal(recovered.nativePath, target + '.native.mp4');

  const deliveredStreams = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,channels', '-of', 'json', target], { encoding: 'utf8' })).streams;
  assert.equal(deliveredStreams.filter(s => s.codec_type === 'audio').length, 0);
  const nativeStreams = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,channels', '-of', 'json', recovered.nativePath], { encoding: 'utf8' })).streams;
  assert.equal(nativeStreams.find(s => s.codec_type === 'audio').channels, 2);

  // Repeated status call verifies cached muted + native outputs cleanly.
  assert.equal((await getGenaiVideoStatus({ receiptPath, download: true })).jobId, 'h3-t2v-1');
});

test('MiniMax H3 reference2video preserves request-order labels (including video soundtrack_label), validates uploads, and chains draft_544 to upscale', async t => {
  const dir = setup(t);
  const img = path.join(dir, 'face.png');
  const vidWithAudio = path.join(dir, 'motion.mp4');
  const aud = path.join(dir, 'voice.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=green:s=64x64', '-frames:v', '1', img]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=yellow:s=64x64:r=24', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000', '-ac', '2', '-t', '0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vidWithAudio]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=520:sample_rate=32000', '-ac', '2', '-t', '1', aud]);

  // Schema checks: audio-only rejected, split+ordered mixed rejected, draft_544 constraints enforced.
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Audio 1>', references: [{ type: 'audio', path: aud }], reserveUsd: 0 }).success, false);
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Picture 1>', references: [{ type: 'image', path: img }], referenceImagePaths: [img], reserveUsd: 0 }).success, false);
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Picture 1>', references: [{ type: 'image', path: img }], workflow: 'draft_544', resolution: '576x1024', reserveUsd: 0 }).success, false);
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Picture 1> <Video 1>', references: [{ type: 'image', path: img }, { type: 'video', path: vidWithAudio }], workflow: 'draft_544', resolution: '544x960', reserveUsd: 0 }).success, false);
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Picture 1>', references: [{ type: 'image', path: img }], workflow: 'draft_544', resolution: '544x960', numInferenceSteps: 8, reserveUsd: 0 }).success, false);
  assert.equal(genaiReferenceSchema.safeParse({ prompt: '<Video 1>', references: [{ type: 'video', path: vidWithAudio }], referenceImageShortEdge: 1024, reserveUsd: 0 }).success, false);

  // Ordered references [image, video-with-audio, audio] -> <Picture 1>, <Video 1> (+ soundtrack_label <Audio 1>), <Audio 2>.
  // Verify NO generate_audio field is sent on wire.
  const directArgs = genaiReferenceSchema.parse({
    prompt: '<Picture 1> copies <Video 1> and speaks with <Audio 2>: "Hello."',
    references: [{ type: 'image', path: img }, { type: 'video', path: vidWithAudio }, { type: 'audio', path: aud }],
    resolution: '576x1024', numFrames: 124, referenceImageShortEdge: 1024, reserveUsd: 0, outputPath: dir, filename: 'r2v-direct.mp4',
  });
  const directBody = buildGenaiReferenceBody(directArgs, (_r, i) => `genai-file://ref${i}`);
  assert.equal('generate_audio' in directBody.parameters, false);
  assert.deepEqual(directBody.input.references, [
    { type: 'image', url: 'genai-file://ref0' },
    { type: 'video', url: 'genai-file://ref1' },
    { type: 'audio', url: 'genai-file://ref2' },
  ]);
  assert.deepEqual(directBody.parameters.model_options, { h3: { reference_image_short_edge: 1024 } });

  // Validate label check catches prompt mentioning out-of-range <Audio 3> or gateway soundtrack mismatch.
  assert.throws(() => checkH3CommonValidation('reference2video', {
    ...directArgs, prompt: '<Picture 1> speaks with <Audio 3>.',
  }, {
    resolved: {
      model: 'minimax-h3', mode: 'reference2video', fps: 24, num_frames: 124, width: 576, height: 1024, workflow: 'direct', num_inference_steps: 16,
      references: [
        { index: 0, type: 'image', label: '<Picture 1>' },
        { index: 1, type: 'video', label: '<Video 1>', soundtrack_label: '<Audio 1>' },
        { index: 2, type: 'audio', label: '<Audio 2>' },
      ],
    },
    warnings: [],
  }), /genai_h3_reference_labels/);

  // Draft 544 R2V -> h3Stage: 0 -> chains directly into upscaleH3Video (Level 1 1088x1920 -> Level 2 2176x3840).
  const makeClip = (w, h, name) => {
    const file = path.join(dir, name);
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', `color=s=${w}x${h}:r=24`, '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-ac', '2', '-frames:v', '124', '-t', String(124 / 24), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file,
    ]);
    return fs.readFileSync(file);
  };
  const clip544 = makeClip(544, 960, 'src544.mp4');
  const clip1088 = makeClip(1088, 1920, 'src1088.mp4');
  const submittedModes = [];
  globalThis.fetch = async (url, options) => {
    const endpoint = route(url);
    if (endpoint === '/v1/uploads') {
      const { sha256: digest, size } = JSON.parse(options.body);
      return Response.json({ upload_id: digest, chunk_size: 65536, chunks: Math.ceil(size / 65536) });
    }
    if (endpoint.includes('/chunks/')) return Response.json({});
    if (endpoint.endsWith('/complete')) {
      const id = endpoint.split('/')[3];
      return Response.json({ file_id: id, uri: 'genai-file://' + id });
    }
    if (endpoint === '/v1/generations/validate') {
      const req = JSON.parse(options.body);
      assert.equal(req.parameters.model_options.h3.workflow, 'draft_544');
      assert.equal('num_inference_steps' in req.parameters, false);
      assert.equal('generate_audio' in req.parameters, false);
      return Response.json({
        resolved: {
          model: 'minimax-h3', mode: 'reference2video', fps: 24, num_frames: 124, width: 544, height: 960,
          workflow: 'draft_544', num_inference_steps: 6,
          references: [{ index: 0, type: 'image', label: '<Picture 1>' }, { index: 1, type: 'audio', label: '<Audio 1>' }],
        },
        warnings: [],
      });
    }
    if (endpoint === '/v1/generations') {
      const req = JSON.parse(options.body);
      submittedModes.push(req.mode);
      if (req.mode === 'reference2video') return Response.json({ id: 'draft-r2v-1' }, { status: 202 });
      if (req.mode === 'upscale') {
        assert.equal(req.input.generation_id, 'draft-r2v-1');
        assert.equal(req.parameters.level, 1);
        return Response.json({ id: 'upscale-l1-1' }, { status: 202 });
      }
    }
    if (endpoint === '/v1/generations/draft-r2v-1') {
      return Response.json({ id: 'draft-r2v-1', model: 'minimax-h3', mode: 'reference2video', status: 'succeeded', outputs: [{ url: 'https://genai.astravision.co.kr/results/d544.mp4' }] });
    }
    if (endpoint === '/v1/generations/upscale-l1-1') {
      return Response.json({ id: 'upscale-l1-1', model: 'minimax-h3', mode: 'upscale', status: 'succeeded', outputs: [{ url: 'https://genai.astravision.co.kr/results/u1088.mp4' }] });
    }
    if (endpoint === '/results/d544.mp4') return new Response(clip544);
    if (endpoint === '/results/u1088.mp4') return new Response(clip1088);
    throw new Error('unexpected route ' + endpoint);
  };

  const draftRes = await generateGenaiVideo('reference', {
    prompt: '<Picture 1> greets the camera with <Audio 1>: "Hi."',
    referenceImagePaths: [img], referenceAudioPaths: [aud],
    resolution: '544x960', workflow: 'draft_544', reserveUsd: 0, outputPath: dir, filename: 'r2v-draft.mp4',
  });
  const draftReceipt = JSON.parse(fs.readFileSync(draftRes.receiptPath, 'utf8'));
  assert.equal(draftReceipt.operation, 'reference2video');
  assert.equal(draftReceipt.h3Stage, 0);

  const upscaled = await upscaleH3Video({ receiptPath: draftRes.receiptPath, level: 1 });
  assert.equal(upscaled.level, 1);
  assert.equal(upscaled.width, 1088);
  assert.equal(upscaled.height, 1920);
  assert.deepEqual(submittedModes, ['reference2video', 'upscale']);

  // Direct R2V (without h3Stage) is refused by upscaleH3Video.
  const directReceiptPath = path.join(dir, 'direct-only.mp4.astra-genai.json');
  fs.writeFileSync(directReceiptPath, JSON.stringify({ ...draftReceipt, h3Stage: undefined }));
  await assert.rejects(upscaleH3Video({ receiptPath: directReceiptPath, level: 1 }), /draft_544/);
});

test('H3 extend_544 validates parent receipt, trims leading 22 overlap frames on upscale, and maps expired checkpoint 422', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genai-h3-extend-'));
  const previousFetch = globalThis.fetch;
  const previousKey = config.astraGenaiApiKey;
  const previousUrl = process.env.ASTRA_GENAI_URL;
  t.after(() => {
    globalThis.fetch = previousFetch;
    config.astraGenaiApiKey = previousKey;
    if (previousUrl === undefined) delete process.env.ASTRA_GENAI_URL; else process.env.ASTRA_GENAI_URL = previousUrl;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  config.astraGenaiApiKey = 'gk_test';
  delete process.env.ASTRA_GENAI_URL;

  const img = path.join(dir, 'hero.png');
  fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64'));
  const makeClip = (w, h, frames, name) => {
    const file = path.join(dir, name);
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', `color=s=${w}x${h}:r=24`,
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-ac', '2', '-frames:v', String(frames), '-t', String(frames / 24),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file,
    ]);
    return file;
  };
  const parentId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const extendId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  const upscaleId = 'cccccccccccccccccccccccccccccccc';
  const parentMp4 = makeClip(544, 960, 124, 'parent.mp4');
  const parentSha = createHash('sha256').update(fs.readFileSync(parentMp4)).digest('hex');
  const parentReceiptPath = parentMp4 + '.astra-genai.json';
  const parentReceipt = {
    version: 1, baseUrl: 'https://genai.astravision.co.kr', operation: 'scene', model: 'minimax-h3', h3Stage: 0,
    fingerprint: 'f'.repeat(64), videoPath: parentMp4, jobId: parentId, status: 'completed', sha256: parentSha,
    expected: { width: 544, height: 960, fps: 24, frames: 124, audio: true },
    native: { width: 544, height: 960, fps: 24, frames: 124, audio: true },
  };
  fs.writeFileSync(parentReceiptPath, JSON.stringify(parentReceipt));

  // Tail-trimmed parent receipt is refused before any gateway call.
  const trimmedReceiptPath = path.join(dir, 'trimmed.mp4.astra-genai.json');
  fs.writeFileSync(trimmedReceiptPath, JSON.stringify({ ...parentReceipt, expected: { ...parentReceipt.expected, frames: 100 } }));
  await assert.rejects(generateGenaiVideo('scene', {
    model: 'minimax-h3', resolution: '544x960', extendReceiptPath: trimmedReceiptPath,
    prompt: '{hero.face} continues walking.', cast: [{ id: 'hero', images: [{ role: 'face', imagePath: img }] }],
    shots: [{ id: 'duration', frames: 102 }], reserveUsd: 0, outputPath: dir, filename: 'refused.mp4',
  }), /extend_parent_tail_trimmed/);

  // Gateway without 'extend' in minimax-h3.modes refuses cleanly with 422 before submitting.
  globalThis.fetch = async url => {
    if (route(url) === '/v1/models') return Response.json({ data: [{ id: 'minimax-h3', kind: 'video', modes: ['scene', 'upscale'] }] });
    throw new Error('should not call ' + route(url));
  };
  await assert.rejects(generateGenaiVideo('scene', {
    model: 'minimax-h3', resolution: '544x960', extendReceiptPath: parentReceiptPath,
    prompt: '{hero.face} continues walking.', cast: [{ id: 'hero', images: [{ role: 'face', imagePath: img }] }],
    shots: [{ id: 'duration', frames: 102 }], reserveUsd: 0, outputPath: dir, filename: 'no-extend.mp4',
  }), /genai_h3_extend_unavailable/);

  const ext544Bytes = fs.readFileSync(makeClip(544, 960, 102, 'gw-ext544.mp4'));
  const up1088Bytes = fs.readFileSync(makeClip(1088, 1920, 124, 'gw-up1088.mp4')); // 102 delivered + 22 leading overlap
  let expiredNext = false;
  globalThis.fetch = async (url, options) => {
    const endpoint = route(url);
    if (endpoint === '/v1/models') {
      return Response.json({ data: [{ id: 'minimax-h3', kind: 'video', modes: ['scene', 'extend', 'upscale'] }] });
    }
    if (endpoint === '/v1/uploads') {
      const { sha256: digest, size } = JSON.parse(options.body);
      return Response.json({ upload_id: digest, chunk_size: 65536, chunks: Math.ceil(size / 65536) });
    }
    if (endpoint.includes('/chunks/')) return Response.json({});
    if (endpoint.endsWith('/complete')) {
      const id = endpoint.split('/')[3];
      return Response.json({ file_id: id, uri: 'genai-file://' + id });
    }
    if (endpoint === '/v1/generations/validate') {
      const req = JSON.parse(options.body);
      assert.equal(req.mode, 'extend');
      assert.equal(req.input.generation_id, parentId);
      assert.equal('width' in req.parameters, false);
      return Response.json({
        resolved: {
          workflow: 'extend_544', source_generation_id: parentId,
          num_frames: 124, overlap_frames: 22, delivered_frames: 102,
          width: 544, height: 960, prompt: '<Picture 1> continues walking.',
          labels: { 'hero.face': '<Picture 1>' }, shots: [{ id: 'duration', start_frame: 0 }],
        },
        warnings: [],
      });
    }
    if (endpoint === '/v1/generations') {
      const req = JSON.parse(options.body);
      if (req.mode === 'extend') {
        if (expiredNext) {
          return Response.json({ error: { code: 'invalid_input', message: 'input.generation_id: source checkpoint expired' } }, { status: 422 });
        }
        return Response.json({ id: extendId }, { status: 202 });
      }
      if (req.mode === 'upscale') {
        assert.equal(req.input.generation_id, extendId);
        assert.equal(req.parameters.level, 1);
        return Response.json({ id: upscaleId }, { status: 202 });
      }
    }
    if (endpoint === '/v1/generations/' + extendId) {
      return Response.json({ id: extendId, model: 'minimax-h3', mode: 'extend', status: 'succeeded', outputs: [{ url: 'https://genai.astravision.co.kr/results/ext544.mp4' }] });
    }
    if (endpoint === '/v1/generations/' + upscaleId) {
      return Response.json({ id: upscaleId, model: 'minimax-h3', mode: 'upscale', status: 'succeeded', outputs: [{ url: 'https://genai.astravision.co.kr/results/up1088.mp4', overlap_frames: 22 }] });
    }
    if (endpoint === '/results/ext544.mp4') return new Response(ext544Bytes);
    if (endpoint === '/results/up1088.mp4') return new Response(up1088Bytes);
    throw new Error('unexpected route ' + endpoint);
  };

  const extRes = await generateGenaiVideo('scene', {
    model: 'minimax-h3', resolution: '544x960', extendReceiptPath: parentReceiptPath,
    prompt: '{hero.face} continues walking.', cast: [{ id: 'hero', images: [{ role: 'face', imagePath: img }] }],
    shots: [{ id: 'duration', frames: 102 }], reserveUsd: 0, outputPath: dir, filename: 'seg2.mp4',
  });
  const extReceipt = JSON.parse(fs.readFileSync(extRes.receiptPath, 'utf8'));
  assert.equal(extReceipt.operation, 'extend');
  assert.equal(extReceipt.h3Stage, 0);
  assert.equal(extReceipt.sourceJobId, parentId);
  assert.equal(extReceipt.overlapFrames, 22);
  assert.equal(extReceipt.untrimmedFrames, 124);
  assert.equal(extReceipt.native.frames, 102);

  // Upscaling the extended take verifies overlap_frames=22, trims leading 22 frames + audio from delivered file, and retains 124f untrimmed .native.mp4.
  const upRes = await upscaleH3Video({ receiptPath: extRes.receiptPath, level: 1 });
  assert.equal(upRes.level, 1);
  assert.equal(upRes.width, 1088);
  assert.equal(upRes.height, 1920);
  const upReceipt = JSON.parse(fs.readFileSync(upRes.receiptPath, 'utf8'));
  assert.equal(upReceipt.overlapFrames, 22);
  assert.equal(upReceipt.trimStartFrames, 22);
  assert.equal(upReceipt.native.frames, 124);
  assert.equal(upReceipt.expected.frames, 102);
  assert.ok(upReceipt.nativePath && fs.existsSync(upReceipt.nativePath));
  const probeFrames = file => Number(JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'json', file], { encoding: 'utf8' })).streams[0].nb_read_frames);
  assert.equal(probeFrames(upRes.videoPath), 102);
  assert.equal(probeFrames(upReceipt.nativePath), 124);

  // Expired checkpoint 422 surfaces a clear terminal error and cleans up the receipt.
  expiredNext = true;
  const expiredOut = path.join(dir, 'expired.mp4');
  await assert.rejects(generateGenaiVideo('scene', {
    model: 'minimax-h3', resolution: '544x960', extendReceiptPath: parentReceiptPath,
    prompt: '{hero.face} continues walking.', cast: [{ id: 'hero', images: [{ role: 'face', imagePath: img }] }],
    shots: [{ id: 'duration', frames: 102 }], reserveUsd: 0, outputPath: dir, filename: 'expired.mp4',
  }), /extend_parent_checkpoint_expired/);
  assert.equal(fs.existsSync(expiredOut + '.astra-genai.json'), false);
});
