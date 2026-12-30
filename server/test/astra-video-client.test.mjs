/**
 * ASTRA video client — body construction, per-mode field rules, and the validators.
 *
 * No real call is made here. What this file locks is the layer between the tool arguments
 * and the wire: the six per-mode allow-lists (measured from the server's own 400s, see the
 * PR body), the 8k+1 frame grid, the 64/32 pixel grids, the keyframe index range, and the
 * fields each mode refuses. Those are exactly the rules that, when wrong, cost a queue slot
 * on a box that renders one job at a time.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { config } from '../dist/config.js';
import { dispatchVideo, ROUTES } from '../dist/handlers.js';

// The client really sleeps 5 s between polls and up to a minute for its rate limits.
// Run that clock forward instead of waiting it out; sub-second timers stay real.
const realNow = Date.now;
const realSetTimeout = globalThis.setTimeout;
let skippedMs = 0;
Date.now = () => realNow() + skippedMs;
globalThis.setTimeout = (fn, ms = 0, ...args) => {
  if (ms < 1_000) return realSetTimeout(fn, ms, ...args);
  skippedMs += ms;
  return realSetTimeout(fn, 0, ...args);
};

import { ASTRA_VIDEO_ALLOWED_FIELDS, ASTRA_VIDEO_USER_AGENT, astraAudio2VideoSchema, astraIcLoraSchema, astraKeyframeVideoSchema, astraText2VideoSchema, buildJobBody, checkAudioCoversVideo, checkAudioSource, checkAutoDuration, checkDimensions, checkRetakeSource, framesForSeconds, upscaleGeometry } from '../dist/astra-video-client.js';

const parseFails = (schema, args) => {
  const result = schema.safeParse(args);
  assert.equal(result.success, false, `expected a refusal, got ${JSON.stringify(result.data)}`);
  return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
};

const parseOk = (schema, args) => {
  const result = schema.safeParse(args);
  assert.equal(result.success, true, `expected acceptance, got ${result.error?.issues?.map((i) => i.message).join('; ')}`);
  return result.data;
};

describe('buildJobBody — wire shape', () => {

  it('retake carries the span and nothing about size or length', () => {
    const body = buildJobBody('retake', {
      prompt: 'x',
      videoUploadId: 'd'.repeat(32),
      startTime: 1,
      endTime: 3,
      seed: 42,
    });
    assert.deepEqual(Object.keys(body).sort(), ['end_time', 'mode', 'prompt', 'seed', 'start_time', 'video_upload_id']);
  });

  it('refuses a field the mode does not own, before the call', () => {
    assert.throws(
      () => buildJobBody('keyframe', { prompt: 'x', autoDuration: { minSeconds: 1, maxSeconds: 4 } }),
      /mode keyframe does not accept auto_duration/,
    );
    assert.throws(
      () => buildJobBody('generate', { prompt: 'x', negativePrompt: 'blurry' }),
      /mode generate does not accept negative_prompt/,
    );
    assert.throws(
      () => buildJobBody('guided', { prompt: 'x', lora: ['cinemagraph'] }),
      /mode guided does not accept lora/,
    );
    assert.throws(
      () => buildJobBody('retake', { prompt: 'x', videoUploadId: 'e'.repeat(32), startTime: 0, endTime: 1, numFrames: 121 }),
      /mode retake does not accept num_frames/,
    );
  });

});

describe('validators', () => {
  it('generate frame counts are 8k+1 within 25..361', () => {
    for (const good of [25, 33, 121, 193, 361]) {
      parseOk(astraText2VideoSchema, { prompt: 'x', numFrames: good });
    }
    for (const bad of [9, 24, 120, 194, 362, 369, 481, 489]) {
      parseFails(astraText2VideoSchema, { prompt: 'x', numFrames: bad });
    }
  });

  it('dimensions sit on a 64 grid, or 32 within 32..1920 on guided_fast', () => {
    assert.equal(checkDimensions(1536, 1024, 'generate'), null);
    assert.match(checkDimensions(1500, 1024, 'generate'), /multiple of 64/);
    assert.equal(checkDimensions(768, 512, 'guided_fast'), null);
    assert.match(checkDimensions(63, 512, 'guided_fast'), /multiple of 32/);
    assert.match(checkDimensions(1952, 32, 'guided_fast'), /between 32 and 1920/);
  });

  it('autoDuration enforces the final 121-frame grid examples', () => {
    assert.equal(checkAutoDuration({ minSeconds: 1, maxSeconds: 5 }, 24), null);
    assert.match(checkAutoDuration({ minSeconds: 1, maxSeconds: 1 }, 24), /contain an 8k\+1 frame count/);
    assert.match(checkAutoDuration({ minSeconds: 1, maxSeconds: 20 }, 24), /121 frames or earlier/);
    assert.equal(checkAutoDuration({ minSeconds: 1, maxSeconds: 2.02 }, 60), null);
    assert.match(checkAutoDuration({ minSeconds: 1, maxSeconds: 2.03 }, 60), /121 frames or earlier/);

    parseOk(astraText2VideoSchema, { prompt: 'x', autoDuration: { minSeconds: 1, maxSeconds: 5 } });
    parseFails(astraText2VideoSchema, { prompt: 'x', autoDuration: { minSeconds: 1, maxSeconds: 1 } });
    parseFails(astraText2VideoSchema, { prompt: 'x', autoDuration: { minSeconds: 1, maxSeconds: 20 } });
    parseOk(astraText2VideoSchema, { prompt: 'x', frameRate: 60, autoDuration: { minSeconds: 1, maxSeconds: 2.02 } });
    parseFails(astraText2VideoSchema, { prompt: 'x', frameRate: 60, autoDuration: { minSeconds: 1, maxSeconds: 2.03 } });
    // The plugin rejects ambiguous selectors even when explicit frames would take precedence upstream.
    parseFails(astraText2VideoSchema, { prompt: 'x', numFrames: 121, autoDuration: { minSeconds: 1, maxSeconds: 20 } });
  });

});

describe('per-tool schemas', () => {

  it('audio upload metadata rejects starts at the end and more than 361 selected frames', () => {
    const audio = { uploadId: 'a'.repeat(32), bytes: 1, kind: 'audio', duration: 30 };
    assert.equal(checkAudioSource(audio, { audioStartTime: 0, audioMaxDuration: 8.1, frameRate: 24 }), null);
    assert.match(
      checkAudioSource(audio, { audioStartTime: 0, audioMaxDuration: 15.4, frameRate: 24 }),
      /selects 369 frames.*maximum is 361/,
    );
    assert.match(checkAudioSource(audio, { audioStartTime: 30, numFrames: 121 }), /must be less than the source duration/);
  });

  it('retake upload metadata enforces 8k+1 frames, the 32 grid and source duration', () => {
    const source = {
      uploadId: 'b'.repeat(32),
      bytes: 1,
      kind: 'video',
      width: 1536,
      height: 1024,
      frames: 121,
      fps: 24,
    };
    assert.equal(checkRetakeSource(source, 1, 3), null);
    assert.match(checkRetakeSource({ ...source, frames: 120 }, 1, 3), /frames must be 8k\+1/);
    assert.match(checkRetakeSource({ ...source, width: 1530 }, 1, 3), /width must be a positive multiple of 32/);
    assert.match(checkRetakeSource(source, 1, 5.05), /endTime must be at most the source duration/);
  });

});

// All network requests are intercepted. Unexpected routes fail; no LTX calls are made.
describe('mocked tool calls', () => {
  async function withServer(fn) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-contract-'));
    const oldKey = config.astraVideoApiKey;
    const oldFetch = globalThis.fetch;
    config.astraVideoApiKey = 'test-only-key';
    const uploads = [], jobs = [];
    let duration = 30, rejectJob = false, onStatus = null;
    globalThis.fetch = async (url, init = {}) => {
      const pathname = new URL(url).pathname;
      if (pathname === '/v1/uploads') {
        const kind = init.headers['Content-Type'].startsWith('image/') ? 'image' : 'audio';
        uploads.push(kind);
        return Response.json({ upload_id: `${kind}-id`, kind, bytes: 4, duration, expires_at: '2026-10-01T04:00:00Z' }, { status: 201 });
      }
      if (pathname === '/v1/jobs') {
        jobs.push(JSON.parse(init.body));
        if (rejectJob) return new Response('expired audio upload', { status: 400 });
        return Response.json({ job_id: 'test-job' }, { status: 202 });
      }
      if (pathname === '/v1/jobs/test-job') {
        const override = onStatus?.();
        return override || Response.json({ status: 'succeeded', request: jobs.at(-1) });
      }
      if (pathname === '/v1/jobs/test-job/result') return new Response('mock-mp4');
      throw new Error(`Unexpected mocked route ${pathname}`);
    };
    fs.writeFileSync(path.join(dir, 'a.wav'), 'wave');
    fs.writeFileSync(path.join(dir, 'face.png'), 'png');
    try { await fn({ dir, uploads, jobs, setDuration: value => { duration = value; }, rejectJob: () => { rejectJob = true; }, onStatus: fn => { onStatus = fn; } }); }
    finally { globalThis.fetch = oldFetch; config.astraVideoApiKey = oldKey; fs.rmSync(dir, { recursive: true, force: true }); }
  }

  it('uploads audio and portrait, pins frame zero and reports reusable metadata', async () => {
    await withServer(async ({ dir, uploads, jobs }) => {
      const result = await dispatchVideo('astra_audio2video', { prompt: 'x', audioPath: path.join(dir, 'a.wav'), imagePath: path.join(dir, 'face.png'), outputPath: dir });
      assert.deepEqual(uploads, ['audio', 'image']);
      assert.equal(jobs[0].audio_upload_id, 'audio-id');
      const receipt = JSON.parse(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(file=>file.endsWith('.astra-job.json')))));
      const {conditioningAudioSha256} = await import('../../skills/_shared/character-speech.js');
      assert.equal(conditioningAudioSha256(receipt.videoPath),createHash('sha256').update(fs.readFileSync(path.join(dir,'a.wav'))).digest('hex'));
      assert.deepEqual(jobs[0].images, [{ upload_id: 'image-id', frame_idx: 0, strength: 0.9 }]);
      assert.match(result.content[0].text, /audioUploadId: audio-id/);
      assert.match(result.content[0].text, /Audio expires at: 2026-10-01T04:00:00Z/);
      assert.match(result.content[0].text, /Audio duration \(seconds\): 30/);
      assert.equal(jobs.length, 1, 'the speech sync check and its reseed are opt-in');
      assert.doesNotMatch(result.content[0].text, /Speech sync check/);
    });
  });

  it('persists the accepted job before polling and the complete response beside the video', async () => {
    await withServer(async ({ dir, onStatus }) => {
      const receipt = path.join(dir, 'recover.mp4.astra-job.json');
      let observedPending = false;
      onStatus(() => {
        const saved = JSON.parse(fs.readFileSync(receipt, 'utf8'));
        assert.equal(saved.status, 'submitted');
        assert.equal(saved.jobId, 'test-job');
        assert.equal(saved.submittedRequest.prompt, 'receipt test');
        observedPending = true;
      });
      await dispatchVideo('astra_text2video', { prompt: 'receipt test', outputPath: dir, filename: 'recover.mp4' });
      assert.equal(observedPending, true);
      const saved = JSON.parse(fs.readFileSync(receipt, 'utf8'));
      assert.equal(saved.status, 'completed');
      assert.equal(saved.request.prompt, 'receipt test');
      assert.equal(saved.bytes, fs.statSync(saved.videoPath).size);
      assert.ok(saved.completedAt);
      assert.ok(!fs.readFileSync(receipt, 'utf8').includes('test-only-key'));
    });
  });

  it('retains the accepted job identity when status retrieval fails', async () => {
    await withServer(async ({ dir, onStatus }) => {
      onStatus(() => new Response('access denied', { status: 401 }));
      await assert.rejects(dispatchVideo('astra_text2video', { prompt: 'pending test', outputPath: dir, filename: 'pending.mp4' }), /401/);
      const saved = JSON.parse(fs.readFileSync(path.join(dir, 'pending.mp4.astra-job.json'), 'utf8'));
      assert.equal(saved.status, 'submitted');
      assert.equal(saved.jobId, 'test-job');
      assert.equal(fs.existsSync(saved.videoPath), false);
    });
  });

  it('rejects invalid input and fresh audio duration before job submission', async () => {
    await withServer(async ({ dir, uploads, jobs, setDuration }) => {
      await assert.rejects(dispatchVideo('astra_audio2video', { prompt: 'x', audioPath: 'a.wav', audioUploadId: 'reuse' }), /exactly one/);
      await assert.rejects(dispatchVideo('astra_audio2video', { prompt: 'x', audioUploadId: 'reuse', imagePath: 'not-image.wav' }), /must be an image/);
      await assert.rejects(dispatchVideo('astra_img2video', { prompt: 'x', firstFramePath: 'face.png', tier: 'guided', width: 1080, height: 1920 }), /multiple of 64/);
      assert.deepEqual(uploads, []);
      setDuration(1);
      await assert.rejects(dispatchVideo('astra_audio2video', { prompt: 'x', audioPath: path.join(dir, 'a.wav'), audioStartTime: 1 }), /source duration/);
      assert.deepEqual(jobs, []);
    });
  });

  it('HQ image requests preserve authored portrait dimensions and controls on the wire', async () => {
    await withServer(async ({ dir, jobs }) => {
      await dispatchVideo('astra_img2video', { prompt: 'x', tier: 'hq', width: 1024, height: 1920,
        firstFramePath: path.join(dir, 'face.png'), guidance: { videoCfgGuidanceScale: 4 },
        generateAudio: false, duration: 2, outputPath: dir });
      assert.equal(jobs[0].mode, 'guided_hq');
      assert.equal(jobs[0].width, 1024);
      assert.equal(jobs[0].height, 1920);
      assert.equal(jobs[0].num_frames, 49);
      assert.equal(jobs[0].generate_audio, false);
      assert.deepEqual(jobs[0].guidance, { video_cfg_guidance_scale: 4 });
    });
  });

  it('image calls send auto_duration from a first still, and refuse the wrong tier before any upload', async () => {
    await withServer(async ({ dir, uploads, jobs }) => {
      await assert.rejects(dispatchVideo('astra_img2video', { prompt: 'x', firstFramePath: path.join(dir, 'face.png'), negativePrompt: 'subtitles' }), /only on tier "guided"/);
      assert.deepEqual(uploads, []);
      await dispatchVideo('astra_img2video', { prompt: 'x', firstFramePath: path.join(dir, 'face.png'), autoDuration: { minSeconds: 2, maxSeconds: 5 }, outputPath: dir });
      assert.deepEqual(jobs[0].auto_duration, { min_seconds: 2, max_seconds: 5 });
      assert.equal(jobs[0].num_frames, undefined);
      assert.deepEqual(jobs[0].images.map(i => i.frame_idx), [0]);
    });
  });
});

// Fixtures only, not live-server evidence. Assertions run in-process, so node:test
// owns failures directly; no child process or output-only pass criterion is used.
describe('ASTRA upload management', () => {
  const upload_id = 'a'.repeat(32);
  const content = result => result.content.map(x => x.text ?? '').join('\n');
  async function withReply(status, body, run) {
    const savedFetch = globalThis.fetch;
    const savedKey = config.astraVideoApiKey;
    const calls = [];
    config.astraVideoApiKey = 'test-upload-key-do-not-expose';
    globalThis.fetch = async (url, init) => {
      calls.push({ url, ...init });
      return new Response(status === 204 ? null : body, { status });
    };
    try { await run(calls); }
    finally { globalThis.fetch = savedFetch; config.astraVideoApiKey = savedKey; }
  }
  const routes = [['astra_video_list_uploads', {}], ['astra_video_delete_upload', { uploadId: upload_id }]];

  for (const status of [200, 204]) it(`confirms deletion with HTTP ${status}`, async () => {
    await withReply(status, JSON.stringify({ upload_id, deleted: true }), async calls => {
      const result = await ROUTES.astra_video_delete_upload({ uploadId: upload_id });
      assert.notEqual(result.isError, true);
      assert.deepEqual(JSON.parse(content(result)), { upload_id, deleted: true });
      assert.equal(calls.length, 1);
      assert.ok(calls[0].url.endsWith(`/v1/uploads/${upload_id}`));
      assert.equal(calls[0].method, 'DELETE');
      assert.equal(calls[0].headers.Authorization, 'Bearer test-upload-key-do-not-expose');
      assert.equal(calls[0].headers['User-Agent'], ASTRA_VIDEO_USER_AGENT);
      assert.equal(calls[0].body, undefined);
    });
  });

  for (const body of ['<html>console SPA</html>', JSON.stringify({ upload_id: 'wrong', deleted: true })]) {
    it(`rejects invalid HTTP 200 deletion response: ${body}`, async () => {
      await withReply(200, body, async () => {
        const result = await ROUTES.astra_video_delete_upload({ uploadId: upload_id });
        assert.equal(result.isError, true);
        assert.match(content(result), /no deletion is confirmed/);
      });
    });
  }
  it('does not treat 202 acceptance as completed deletion', async () => {
    await withReply(202, JSON.stringify({ upload_id, deleted: true }), async () => {
      assert.equal((await ROUTES.astra_video_delete_upload({ uploadId: upload_id })).isError, true);
    });
  });
  for (const status of [401, 500]) it(`reports HTTP ${status} without the raw body`, async () => {
    await withReply(status, 'test-upload-key-do-not-expose', async calls => {
      for (const [name, args] of routes) {
        const result = await ROUTES[name](args);
        assert.equal(result.isError, true);
        assert.match(content(result), new RegExp(`HTTP ${status}`));
        assert.doesNotMatch(content(result), /test-upload-key/);
      }
      assert.equal(calls.length, 2);
    });
  });
  it('rejects unexpected arguments and unsafe ids before fetching', async () => {
    await withReply(200, '{}', async calls => {
      for (const args of [{}, { uploadId: '' }, { uploadId: '../jobs' }, { uploadId: 'a/b' }, { uploadId: upload_id, all: true }]) {
        await assert.rejects(() => ROUTES.astra_video_delete_upload(args));
      }
      await assert.rejects(() => ROUTES.astra_video_list_uploads({ page: 1 }));
      assert.equal(calls.length, 0);
    });
  });
  it('reports a network failure without echoing its message', async () => {
    await withReply(200, '{}', async () => {
      globalThis.fetch = async () => { throw new Error('test-upload-key-do-not-expose'); };
      const result = await ROUTES.astra_video_list_uploads({});
      assert.equal(result.isError, true);
      assert.match(content(result), /HTTP 502/);
      assert.doesNotMatch(content(result), /test-upload-key/);
    });
  });
});

// Stage 2 (room 3b9a99e6 DESIGN §2-3): the contract the server PR ltx-api `247ad209` accepts.
describe('stage 2 — ic_lora, guided_hq, guidance, lora strength', () => {

  it('the tool sends ingredients without adapter, and ic_lora with adapter, mask and skip_stage_2', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-iclora-'));
    const oldKey = config.astraVideoApiKey;
    const oldFetch = globalThis.fetch;
    config.astraVideoApiKey = 'test-only-key';
    const jobs = [];
    let n = 0;
    globalThis.fetch = async (url, init = {}) => {
      const pathname = new URL(url).pathname;
      if (pathname === '/v1/uploads') {
        const kind = init.headers['Content-Type'].startsWith('image/') ? 'image' : 'video';
        return Response.json({ upload_id: `${kind}-${n++}`, kind, bytes: 4, frames: kind === 'video' ? 121 : 1, width: 640, height: 360, expires_at: '2026-10-18T00:00:00Z' }, { status: 201 });
      }
      if (pathname === '/v1/jobs') { jobs.push(JSON.parse(init.body)); return Response.json({ job_id: 'test-job' }, { status: 202 }); }
      if (pathname === '/v1/jobs/test-job') return Response.json({ status: 'succeeded', request: jobs.at(-1) });
      if (pathname === '/v1/jobs/test-job/result') return new Response('mock-mp4');
      throw new Error(`Unexpected mocked route ${pathname}`);
    };
    for (const f of ['r.png', 'r.mp4', 'm.mp4']) fs.writeFileSync(path.join(dir, f), 'x');
    try {
      await dispatchVideo('astra_ic_lora', { prompt: 'x', adapter: 'ingredients', referencePath: path.join(dir, 'r.png'), outputPath: dir, filename: 'a.mp4' });
      assert.deepEqual(jobs[0], { mode: 'ingredients', prompt: 'x', references: [{ upload_id: 'image-0' }] });
      const result = await dispatchVideo('astra_ic_lora', {
        prompt: 'x', adapter: 'deblur', referencePath: path.join(dir, 'r.mp4'), referenceStrength: 0.8,
        conditioningMaskPath: path.join(dir, 'm.mp4'), conditioningMaskStrength: 0.5, skipStage2: true, outputPath: dir, filename: 'b.mp4',
      });
      assert.deepEqual(jobs[1], {
        mode: 'ic_lora', prompt: 'x', adapter: 'deblur',
        references: [{ upload_id: 'video-1', strength: 0.8 }],
        conditioning_mask: { upload_id: 'video-2', strength: 0.5 },
        skip_stage_2: true,
      });
      assert.match(result.content[0].text, /Adapter: deblur/);
      // A moving reference at an output over the ceiling never reaches /v1/jobs.
      await assert.rejects(dispatchVideo('astra_ic_lora', { prompt: 'x', adapter: 'deblur', referencePath: path.join(dir, 'r.mp4'), width: 1536, height: 1344, outputPath: dir, filename: 'c.mp4' }), /reference refused/);
      assert.equal(jobs.length, 2);
      // A mask that would trip the engine assert never reaches /v1/jobs either (still reference, clip mask).
      await assert.rejects(dispatchVideo('astra_ic_lora', { prompt: 'x', adapter: 'deblur', referencePath: path.join(dir, 'r.png'), conditioningMaskPath: path.join(dir, 'm.mp4'), outputPath: dir, filename: 'd.mp4' }), /conditioning mask refused/);
      assert.equal(jobs.length, 2);
    } finally { globalThis.fetch = oldFetch; config.astraVideoApiKey = oldKey; fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('astra_video_upscale doubles the clip, keeps 8k+1 frames and puts the source audio back', async () => {
    assert.deepEqual(upscaleGeometry(512, 896, 121), { width: 1024, height: 1792, numFrames: 121 });
    assert.throws(() => upscaleGeometry(768, 1024, 121), /ceiling/);
    assert.throws(() => upscaleGeometry(500, 896, 121), /multiples of 32/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-upscale-'));
    const oldFetch = globalThis.fetch, oldKey = config.astraVideoApiKey; config.astraVideoApiKey = 'k';
    const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
    ff('-f', 'lavfi', '-i', 'color=s=64x32:r=24', '-f', 'lavfi', '-i', 'sine', '-frames:v', '27', '-t', '1.125', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(dir, 'src.mp4'));
    ff('-f', 'lavfi', '-i', 'color=s=128x64:r=24', '-frames:v', '25', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(dir, 'out.mp4'));
    const jobs = [];
    globalThis.fetch = async (url, init = {}) => {
      const pathname = new URL(url).pathname;
      if (pathname === '/v1/uploads') return Response.json({ upload_id: 'v', kind: 'video', bytes: 4, frames: 27, width: 64, height: 32, expires_at: '2026-10-31T00:00:00Z' }, { status: 201 });
      if (pathname === '/v1/jobs') { jobs.push(JSON.parse(init.body)); return Response.json({ job_id: 'up' }, { status: 202 }); }
      if (pathname === '/v1/jobs/up') return Response.json({ status: 'succeeded', request: jobs.at(-1) });
      if (pathname === '/v1/jobs/up/result') return new Response(fs.readFileSync(path.join(dir, 'out.mp4')));
      throw new Error(`Unexpected mocked route ${pathname}`);
    };
    try {
      const result = await ROUTES.astra_video_upscale({ sourceVideoPath: path.join(dir, 'src.mp4'), prompt: 'a grey wall' });
      assert.ok(!result.isError);
      assert.deepEqual([jobs[0].mode, jobs[0].adapter, jobs[0].width, jobs[0].height, jobs[0].num_frames, jobs[0].frame_rate], ['ic_lora', 'pixel-upscaler-x2', 128, 64, 25, 24]);
      const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path.join(dir, 'src-x2.mp4')], { encoding: 'utf8' });
      assert.deepEqual(streams.trim().split('\n'), ['video', 'audio']);
    } finally { globalThis.fetch = oldFetch; config.astraVideoApiKey = oldKey; fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

// Stage 3 (leader 43da766d, server contract bc4ba45f): duration, generateAudio, capabilities.
describe('stage 3 — duration, generateAudio, capabilities', () => {
  it('framesForSeconds is the server rule: nearest 8k+1, the shorter on a tie', () => {
    assert.deepEqual([5, 4, 2, 1, 15].map((s) => framesForSeconds(s)), [121, 97, 49, 25, 361]);
    assert.equal(framesForSeconds(5, 30), 153); // 150 → 153 is nearer than 145
    assert.equal(framesForSeconds(117 / 24), 113); // 117 sits halfway between 113 and 121 → shorter
    assert.equal(framesForSeconds(117.1 / 24), 121);
    // A float near-tie follows the server's epsilon (ltx-api duration_to_frames), not the raw float.
    assert.equal(framesForSeconds(2.210543877210544, 23.976), 49);
    assert.equal(framesForSeconds(4.36, 25), 105);
  });

  it('duration becomes numFrames, so the frame rules apply to it, and it excludes the other lengths', () => {
    assert.equal(parseOk(astraText2VideoSchema, { prompt: 'x', duration: 4 }).numFrames, 97);
    assert.equal('duration' in parseOk(astraText2VideoSchema, { prompt: 'x', duration: 4 }), false);
    assert.equal(parseOk(astraText2VideoSchema, { prompt: 'x', duration: 5, frameRate: 30 }).numFrames, 153);
    assert.match(parseFails(astraText2VideoSchema, { prompt: 'x', tier: 'guided', duration: 16 }), /duration 16s at 24fps is 385 frames; mode guided takes 25-361 frames, i\.e\. duration more than 0\.8750s and at most 15\.2083s/);
    assert.match(parseFails(astraText2VideoSchema, { prompt: 'x', duration: 0.5 }), /duration 0.5s/);
    assert.match(parseFails(astraText2VideoSchema, { prompt: 'x', duration: 4, numFrames: 97 }), /duration and numFrames are mutually exclusive/);
    assert.match(parseFails(astraText2VideoSchema, { prompt: 'x', duration: 4, autoDuration: { minSeconds: 1, maxSeconds: 4 } }), /duration and autoDuration/);
    assert.match(parseFails(astraAudio2VideoSchema, { prompt: 'x', audioPath: 'a.wav', duration: 4, audioMaxDuration: 4 }), /duration and audioMaxDuration/);
    // keyframe indices are checked against the converted length: 2s = 49 frames = 0..48.
    const images = [{ imagePath: 'a.png', frameIdx: 0 }, { imagePath: 'b.png', frameIdx: 60 }];
    assert.match(parseFails(astraKeyframeVideoSchema, { prompt: 'x', images, duration: 2 }), /between 0 and 48/);
    assert.equal(parseOk(astraKeyframeVideoSchema, { prompt: 'x', images, duration: 3 }).numFrames, 73);
    assert.equal(parseOk(astraIcLoraSchema, { prompt: 'x', adapter: 'deblur', referencePath: 'r.mp4', duration: 2 }).numFrames, 49);
  });

});

// Server D6 (ltx-api 10e6e74, contract 3b893376): a WAV that surely cannot cover the video is refused before the job.
describe('audio2video — audio must cover the video (D6)', () => {
  it('matches the server rule and its fixes on the 12:22Z live failure', () => {
    // 5.71s of audio against 145 frames = 6.0417s at 24fps: fails live; the server proposes 137 frames.
    const message = checkAudioCoversVideo(5.71, 145, 24);
    assert.match(message, /usable audio 5\.710s vs 145 frames = 6\.0417s at 24fps/);
    assert.match(message, /\(1\) re-upload audio of at least 6\.0417s · \(2\) set numFrames to 137 or less \(duration 5\.7083s or less\) · \(3\) use audioMaxDuration/);
    // The user's 12:27Z retry with 6.04s of audio rendered: inside the slack.
    assert.equal(checkAudioCoversVideo(6.04, 145, 24), null);
    // 0.08s is the edge: just inside passes, just past it is refused.
    assert.equal(checkAudioCoversVideo(121 / 24 - 0.0799, 121, 24), null);
    assert.notEqual(checkAudioCoversVideo(121 / 24 - 0.0801, 121, 24), null);
    // ffprobe's six decimals must not cost a grid step: 137/24 = 5.708333 still fits 137.
    assert.match(checkAudioCoversVideo(5.708333, 153, 24), /numFrames to 137 or less/);
    // Too short for any 8k+1 of 25+: the numFrames fix is dropped.
    assert.doesNotMatch(checkAudioCoversVideo(0.9, 121, 24), /set numFrames/);
    // fit exactly 25 still offers the numFrames fix (24fps · 1.05s → 25.2 frames).
    assert.match(checkAudioCoversVideo(1.05, 121, 24), /set numFrames to 25 or less/);
  });

  it('applies to wav without audioMaxDuration only, using numFrames (121 when omitted) after audioStartTime', () => {
    const wav = { uploadId: 'a', kind: 'audio', duration: 4 };
    assert.match(checkAudioSource(wav, { wav: true }), /121 frames = 5\.0417s/);
    assert.equal(checkAudioSource(wav, { wav: true, numFrames: 97 }), null);
    assert.match(checkAudioSource(wav, { wav: true, numFrames: 97, audioStartTime: 1 }), /usable audio 3\.000s \(after audioStartTime\)/);
    assert.equal(checkAudioSource(wav, { wav: false }), null); // mp3: length may be an estimate
    assert.equal(checkAudioSource(wav, { wav: true, audioMaxDuration: 4 }), null);
    // frameRate is honoured: 121 frames at 30fps = 4.0333s is covered by 4s of audio, at 24fps it is not.
    assert.equal(checkAudioSource(wav, { wav: true, frameRate: 30 }), null);
    assert.match(checkAudioSource({ uploadId: 'a', kind: 'audio', duration: 3.5 }, { wav: true, frameRate: 30 }), /121 frames = 4\.0333s at 30fps/);
  });

});

describe('2026-10-18 live contract snapshot (read-only capture; no render claims)', () => {
  const models = JSON.parse(fs.readFileSync(new URL('./fixtures/astra-v1-models.json', import.meta.url), 'utf8')).data[0];
  const openapi = JSON.parse(fs.readFileSync(new URL('./fixtures/astra-openapi-20261018.json', import.meta.url), 'utf8'));
  const schemas = openapi.paths['/v1/jobs'].post.requestBody.content['application/json'].schema.oneOf;
  it('wire allow-lists track both operational sources; duration is the deliberate local conversion', () => {
    for (const mode of models.modes) {
      const schema = schemas.find(s => s.properties.mode.const === mode.mode);
      assert.deepEqual([...ASTRA_VIDEO_ALLOWED_FIELDS[mode.mode]].sort(), mode.allowed_fields.filter(k => k !== 'duration').sort());
      assert.deepEqual(Object.keys(schema.properties).sort(), [...mode.allowed_fields].sort());
    }
  });
  it('HDR and guidance enums/ranges are backed by the OpenAPI rather than a prose assertion', () => {
    const wire = schemas.find(s => s.properties.mode.const === 'guided').properties;
    for (const hdr of wire.hdr.enum.filter(Boolean))
      assert.equal(astraText2VideoSchema.parse({ prompt: 'x', hdr }).hdr, hdr);
    for (const [key, spec] of Object.entries(wire.guidance.properties)) {
      const toolKey = key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
      const args = value => ({ prompt: 'x', tier: 'guided', guidance: { [toolKey]: value } });
      if (spec.type === 'number' || spec.type === 'integer') {
        parseOk(astraText2VideoSchema, args(spec.minimum));
        parseOk(astraText2VideoSchema, args(spec.maximum));
        parseFails(astraText2VideoSchema, args(spec.minimum - 1));
        parseFails(astraText2VideoSchema, args(spec.maximum + 1));
      }
    }
  });
});
