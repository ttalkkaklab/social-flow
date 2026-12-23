/**
 * MLX Core / mlx-serve client — schema, parsers, fail-closed, and mocked HTTP.
 * No live :11234 call.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import { MLX_VIDEO_FPS, buildLtxVideoBody, editMlxImage, executeMlxVideo, generateMlxImage } from '../dist/mlx-serve-client.js';

const origFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = origFetch;
});

function jsonResponse(status, body, contentType = 'application/json') {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const buf = Buffer.from(text);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null) },
    text: async () => text,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

describe('mlx generate — mocked fetch', () => {
  it('never sends default:true on load-model, then writes the png', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mlx-img-'));
    let modelsCalls = 0;
    const loadBodies = [];
    globalThis.fetch = async (url, opts) => {
      const path = String(url);
      if (path.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (path.endsWith('/v1/models')) {
        modelsCalls += 1;
        const state = modelsCalls === 1 ? 'unloaded' : 'ready';
        return jsonResponse(200, { data: [{ id: 'krea', state, capabilities: ['image'] }] });
      }
      if (path.endsWith('/v1/load-model')) {
        loadBodies.push(JSON.parse(String(opts.body)));
        return jsonResponse(200, { ok: true });
      }
      if (path.endsWith('/v1/images/generations')) {
        const body = JSON.parse(String(opts.body));
        assert.equal(body.model, 'krea');
        assert.equal(body.size, '1024x1024');
        assert.ok(!('default' in body));
        return jsonResponse(200, { data: [{ b64_json: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=' }] });
      }
      throw new Error(`unexpected ${path}`);
    };
    try {
      const result = await generateMlxImage({
        prompt: 'a lamp',
        model: 'krea',
        width: 1024,
        height: 1024,
        outputPath: dir,
        filename: 'out.png',
      });
      assert.equal(result.success, true, result.error);
      assert.equal(result.width, 1);
      assert.equal(result.height, 1); // Actual PNG, not requested 1024x1024.
      assert.equal(loadBodies.length, 1);
      assert.deepEqual(loadBodies[0], { model: 'krea' });
      assert.ok(!('default' in loadBodies[0]));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps H3 requests unresolved on a lost render response and treats a rejected input as terminal', async () => {
    const model = 'ddalcu/MiniMax-H3-Image-MLX-Serve-4bit';
    const dir = mkdtempSync(join(tmpdir(), 'mlx-h3-lost-'));
    try {
      for (const status of [502,400]) {
        globalThis.fetch = async url => {
          if (String(url).endsWith('/health')) return jsonResponse(200,{ok:true});
          if (String(url).endsWith('/v1/models')) return jsonResponse(200,{data:[{id:model,state:'ready',capabilities:['image']}]});
          return jsonResponse(status,{error:'render failed'});
        };
        const result = await generateMlxImage({prompt:'a dish',model,width:256,height:256,outputPath:dir,filename:'dish.png'});
        assert.equal(result.submissionUnknown,status === 502);
      }
    } finally { rmSync(dir,{recursive:true,force:true}); }
  });

  it('edit posts mode:edit and not multipart /v1/images/edits', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mlx-edit-'));
    const src = join(dir, 'src.png');
    writeFileSync(src, 'src-img');
    const urls = [];
    globalThis.fetch = async (url, opts) => {
      const path = String(url);
      urls.push(path);
      if (path.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (path.endsWith('/v1/models')) {
        return jsonResponse(200, { data: [{ id: 'Mage-Flow-Edit-Turbo', state: 'ready', capabilities: ['image'] }] });
      }
      if (path.endsWith('/v1/images/generations')) {
        const body = JSON.parse(String(opts.body));
        assert.equal(body.mode, 'edit');
        assert.equal(typeof body.image, 'string');
        return jsonResponse(200, { data: [{ b64_json: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=' }] });
      }
      throw new Error(`unexpected ${path}`);
    };
    try {
      const result = await editMlxImage({ prompt: 'night', imagePath: src, outputPath: dir, filename: 'e.png' });
      assert.equal(result.success, true, result.error);
      assert.ok(urls.every((u) => !u.includes('/v1/images/edits')));
      assert.equal(result.width, 1);
      assert.equal(result.height, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('streams the selected MiniMax H3 REF2VA pack and muxes its native audio', async t => {
    const { generateLocalVideo } = await import('../dist/local-video-models.js');
    const dir = mkdtempSync(join(tmpdir(), 'mlx-ref2va-'));
    t.after(() => rmSync(dir, {recursive:true,force:true}));
    const image = join(dir,'reference.png');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x64','-frames:v','1',image]);
    const model = 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit';
    let submitted;
    globalThis.fetch = async (url, options) => {
      if (String(url).endsWith('/health')) return jsonResponse(200,{ok:true});
      if (String(url).endsWith('/v1/models')) return jsonResponse(200,{data:[{id:model,state:'ready',capabilities:['video']}]});
      assert.ok(String(url).endsWith('/v1/video/generations'));
      assert.ok(options.dispatcher);
      submitted = JSON.parse(options.body);
      const event = {type:'complete',format:'rgb8',width:256,height:256,frames:124,fps:24,
        data:Buffer.alloc(256*256*3*124).toString('base64'),
        audio_data:Buffer.alloc(32000*4*5).toString('base64'),audio_sample_rate:32000,audio_channels:2};
      return new Response('data: '+JSON.stringify(event)+'\n\n',{headers:{'content-type':'text/event-stream'}});
    };
    const result = await generateLocalVideo('fasth3_omni_reference',{model,prompt:'Pan across <Picture 1>.',
      referenceImagePaths:[image],width:256,height:256,outputPath:dir,filename:'clip.mp4'});
    assert.equal(result.success,true,result.error);
    assert.deepEqual([submitted.model,submitted.steps,submitted.ref_images.length,submitted.stream],[model,30,1,true]);
    const tracks = execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type','-of','csv=p=0',join(dir,'clip.mp4')],{encoding:'utf8'});
    assert.deepEqual(tracks.trim().split('\n').sort(),['audio','video']);
  });

  it('keeps every requested frame when the audio track is shorter than the picture', async () => {
    const width = 256;
    const height = 256;
    const frames = 49;
    const sampleRate = 16_000;
    const channels = 2;
    // The picture is 49/24 = 2.0417s; LTX hands back 2.010s of audio. -shortest used to cut a frame.
    const audioSamples = Math.round(2.01 * sampleRate);
    globalThis.fetch = async (url) => {
      const path = String(url);
      if (path.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (path.endsWith('/v1/models')) {
        return jsonResponse(200, { data: [{ id: 'ltx', state: 'ready', capabilities: ['video'] }] });
      }
      if (path.endsWith('/v1/video/generations')) {
        return jsonResponse(200, {
          format: 'rgb8',
          frames,
          width,
          height,
          fps: MLX_VIDEO_FPS,
          data: Buffer.alloc(frames * width * height * 3, 9).toString('base64'),
          audio_data: Buffer.alloc(audioSamples * channels * 2, 0).toString('base64'),
          audio_sample_rate: sampleRate,
          audio_channels: channels,
        });
      }
      throw new Error(`unexpected ${path}`);
    };
    const dir = mkdtempSync(join(tmpdir(), 'mlx-video-test-'));
    try {
      const request = { prompt: 'walk', width, height, numFrames: frames, outputPath: dir, filename: 'clip.mp4' };
      const result = await executeMlxVideo(request, buildLtxVideoBody(request));
      assert.equal(result.success, true, result.error);
      const probed = JSON.parse(
        execFileSync(
          'ffprobe',
          ['-v', 'error', '-count_frames', '-select_streams', 'v:0',
           '-show_entries', 'stream=nb_read_frames', '-of', 'json', join(dir, 'clip.mp4')],
          { encoding: 'utf8' },
        ),
      ).streams[0];
      assert.equal(Number(probed.nb_read_frames), frames);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

});

describe('long video progress stream', () => {
  it('consumes chunked progress and returns completion; premature EOF fails without resubmission', async () => {
    const { requestMlxVideo } = await import('../dist/mlx-serve-client.js');
    const original = globalThis.fetch;
    let calls = 0;
    const stream = content => new Response(new ReadableStream({ start(c) {
      for (let i=0;i<content.length;i+=7) c.enqueue(new TextEncoder().encode(content.slice(i,i+7)));
      c.close();
    }}), { headers:{'content-type':'text/event-stream'} });
    try {
      globalThis.fetch = async () => { calls++; return stream('data: {"type":"progress","step":1}\r\n\r\ndata: {"type":"complete","frames":124}\n\n'); };
      const ok=await requestMlxVideo({stream:true});assert.equal(ok.ok,true);assert.equal(JSON.parse(ok.body).frames,124);
      globalThis.fetch = async () => { calls++; return stream('data: {"type":"progress"}\n\n'); };
      const failure=await requestMlxVideo({stream:true});assert.equal(failure.ok,false);assert.equal(calls,2);
    } finally { globalThis.fetch=original; }
  });
});
