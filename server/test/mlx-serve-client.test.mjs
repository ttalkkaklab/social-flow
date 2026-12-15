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

import {
  DEFAULT_MLX_IMAGE_SIZE,
  DEFAULT_MLX_MUSIC_SECONDS,
  DEFAULT_MLX_VIDEO_FRAMES,
  DEFAULT_MLX_VIDEO_HEIGHT,
  DEFAULT_MLX_VIDEO_WIDTH,
  MAX_MLX_VIDEO_FRAMES,
  MLX_VIDEO_FPS,
  editMlxImage,
  generateMlxImage,
  generateMlxMusic,
  generateMlxVideo,
  mlxImageGenerateSchema,
  mlxMusicGenerateSchema,
  mlxVideoGenerateSchema,
  parseVideoResponse,
  pickModel,
} from '../dist/mlx-serve-client.js';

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

function bytesResponse(status, buf, contentType) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null) },
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

describe('mlx schemas', () => {
  it('image generate fills 1024² and rejects 1080', () => {
    const parsed = mlxImageGenerateSchema.parse({ prompt: 'a chair' });
    assert.equal(parsed.width, DEFAULT_MLX_IMAGE_SIZE);
    assert.equal(parsed.height, DEFAULT_MLX_IMAGE_SIZE);
    assert.equal(mlxImageGenerateSchema.safeParse({ prompt: 'x', width: 1080, height: 1920 }).success, false);
    assert.equal(mlxImageGenerateSchema.safeParse({ prompt: 'x', width: 1088, height: 1920 }).success, true);
  });

  it('music defaults instrumental true and rejects lyrics beside it', () => {
    const parsed = mlxMusicGenerateSchema.parse({ prompt: 'lofi bed' });
    assert.equal(parsed.instrumental, true);
    assert.equal(parsed.durationSeconds, DEFAULT_MLX_MUSIC_SECONDS);
    const bad = mlxMusicGenerateSchema.safeParse({ prompt: 'song', instrumental: true, lyrics: 'la la' });
    assert.equal(bad.success, false);
    assert.match(bad.error.issues[0].message, /instrumental:true cannot be sent beside lyrics/);
    assert.equal(
      mlxMusicGenerateSchema.safeParse({ prompt: 'song', instrumental: false, lyrics: 'la la' }).success,
      true,
    );
  });

  it('video rejects 1080, 8s at 1088×1920, and under 9 frames', () => {
    const ok = mlxVideoGenerateSchema.parse({ prompt: 'walk' });
    assert.equal(ok.width, DEFAULT_MLX_VIDEO_WIDTH);
    assert.equal(ok.height, DEFAULT_MLX_VIDEO_HEIGHT);
    assert.equal(ok.numFrames, DEFAULT_MLX_VIDEO_FRAMES);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 1080, height: 1920 }).success, false);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 1088, height: 1920, numFrames: 192 }).success, false);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', numFrames: 8 }).success, false);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 768, height: 1280, numFrames: 49 }).success, true);
  });

  it('video takes the 32px grid only on one_stage, and only 8k+1 frames', () => {
    // 800 is on the server's 32px grid but off the two-stage 64px one.
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 800, height: 1280 }).success, false);
    assert.equal(
      mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 800, height: 1280, pipeline: 'one_stage' }).success,
      true,
    );
    // 1080 is off both grids, so one_stage does not rescue it.
    assert.equal(
      mlxVideoGenerateSchema.safeParse({ prompt: 'x', width: 1080, height: 1920, pipeline: 'one_stage' }).success,
      false,
    );
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', pipeline: 'two_stage_hq' }).success, true);

    // mlx-serve answers 200 on a frame count off the 8k+1 ladder and quietly uses its own.
    const off = mlxVideoGenerateSchema.safeParse({ prompt: 'x', numFrames: 50 });
    assert.equal(off.success, false);
    assert.match(off.error.issues[0].message, /8k\+1/);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', numFrames: 57 }).success, true);
    assert.equal(mlxVideoGenerateSchema.safeParse({ prompt: 'x', numFrames: MAX_MLX_VIDEO_FRAMES }).success, true);
  });
});

describe('mlx parsers and pickModel', () => {
  it('pickModel prefers a ready model with the capability', () => {
    const models = [
      { id: 'chat', state: 'ready', capabilities: ['text'] },
      { id: 'flux-cold', state: 'unloaded', capabilities: ['image'] },
      { id: 'krea', state: 'ready', capabilities: ['image'] },
    ];
    assert.equal(pickModel(models, 'image')?.id, 'krea');
    assert.equal(pickModel(models, 'video'), undefined);
    assert.equal(pickModel([{ id: 'ltx', capabilities: ['video'] }], 'video')?.id, 'ltx');
  });

  it('parseVideoResponse checks rgb8 length', () => {
    const frames = 2;
    const height = 2;
    const width = 2;
    const rgb = Buffer.alloc(frames * height * width * 3, 7);
    const ok = parseVideoResponse(
      JSON.stringify({ format: 'rgb8', frames, height, width, fps: 24, data: rgb.toString('base64') }),
    );
    assert.equal('rgb' in ok && ok.rgb.length, rgb.length);
    assert.equal('error' in parseVideoResponse(JSON.stringify({ format: 'mp4' })), true);
    const short = parseVideoResponse(
      JSON.stringify({ format: 'rgb8', frames, height, width, fps: 24, data: Buffer.alloc(3).toString('base64') }),
    );
    assert.match('error' in short ? short.error : '', /RGB length/);
  });
});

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

  it('a Qwen edit with three or more pictures reads them at 512 unless the call names a resolution', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'mlx-refres-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, 'src.png');
    writeFileSync(src, 'src-img');
    const model = 'ddalcu/Qwen-Image-2.1-Turbo-MLX-Serve-8bit';
    const sent = [];
    globalThis.fetch = async (url, opts) => {
      if (url.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (url.endsWith('/v1/models')) return jsonResponse(200, { data: [{ id: model, state: 'ready', capabilities: ['image'] }] });
      sent.push(JSON.parse(String(opts.body)).ref_resolution);
      return jsonResponse(200, { data: [{ b64_json: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=' }] });
    };
    const edit = (filename, extra) => editMlxImage({ prompt: 'p', imagePath: src, model, outputPath: dir, filename, ...extra });
    await edit('one.png', { refImagePaths: [src] });
    await edit('three.png', { refImagePaths: [src, src] });
    await edit('named.png', { refImagePaths: [src, src], refResolution: 768 });
    assert.deepEqual(sent, [undefined, 512, 768]);
  });

  it('routes native Music 3 controls and measures the returned WAV independently of its duration cap', async t => {
    const model = 'ddalcu/MiniMax-Music3-MLX-Serve-8bit';
    const dir = mkdtempSync(join(tmpdir(), 'music3-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const { pcmToWav } = await import('../dist/media-utils.js');
    const wav = pcmToWav(Buffer.alloc(44100 * 4), 44100, 2);
    let calls = 0;
    globalThis.fetch = async (url, init) => {
      if (url.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (url.endsWith('/v1/models')) return jsonResponse(200, { data: [{ id: model, state: 'ready', capabilities: ['music'] }] });
      assert.ok(url.endsWith('/v1/audio/music-generations'));
      calls++;
      assert.deepEqual(JSON.parse(init.body), { model, prompt: 'guitar', lyrics: '[verse]\nHello', instrumental: false,
        duration_seconds: 3, steps: 7, seed: 0, bpm: 92, keyscale: 'F minor' });
      return bytesResponse(200, wav, 'audio/wav');
    };
    const args = { prompt: 'guitar', lyrics: '[verse]\nHello', instrumental: false,
      durationSeconds: 3, steps: 7, seed: 0, bpm: 92, keyscale: 'F minor', outputPath: dir };
    assert.equal((await generateMlxMusic({ ...args, refAudioPath: 'unsupported.wav' })).success, false);
    assert.equal((await generateMlxMusic(args)).durationSeconds, 1);
    assert.equal(calls, 1);
  });

  it('music writes a wav and refuses a JSON error body posing as success', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mlx-music-'));
    globalThis.fetch = async (url) => {
      const path = String(url);
      if (path.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (path.endsWith('/v1/models')) {
        return jsonResponse(200, { data: [{ id: 'ace', state: 'ready', capabilities: ['music'] }] });
      }
      if (path.endsWith('/v1/audio/music-generations')) {
        return bytesResponse(200, Buffer.from('{"error":"nope"}'), 'application/json');
      }
      throw new Error(`unexpected ${path}`);
    };
    try {
      const result = await generateMlxMusic({
        prompt: 'bed',
        instrumental: true,
        durationSeconds: 10,
        outputPath: dir,
        filename: 'm.wav',
      });
      assert.equal(result.success, false);
      assert.match(result.error, /nope/);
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
      const result = await generateMlxVideo({
        prompt: 'walk',
        width,
        height,
        numFrames: frames,
        outputPath: dir,
        filename: 'clip.mp4',
      });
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

  it('video refuses an over-cap canvas before the POST', async () => {
    let posted = false;
    globalThis.fetch = async (url) => {
      const path = String(url);
      if (path.endsWith('/health')) return jsonResponse(200, { ok: true });
      if (path.endsWith('/v1/models')) {
        return jsonResponse(200, { data: [{ id: 'ltx', state: 'ready', capabilities: ['video'] }] });
      }
      if (path.endsWith('/v1/video/generations')) {
        posted = true;
        return jsonResponse(200, { format: 'rgb8' });
      }
      throw new Error(`unexpected ${path}`);
    };
    const result = await generateMlxVideo({
      prompt: 'walk',
      width: 1088,
      height: 1920,
      numFrames: 192,
    });
    assert.equal(result.success, false);
    assert.match(result.error, /over the 768MB cap/);
    assert.equal(posted, false);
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
