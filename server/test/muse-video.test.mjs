import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { config } from '../dist/config.js';
import {
  MUSE_AUDIO_COPY_TEMPLATES,
  MUSE_CONSTRAINTS,
  MUSE_DEFAULT_MODEL,
  MUSE_FILE_EXPIRY_SECONDS,
  MUSE_FRESH_404_GRACE_MS,
  buildMuseSchemas,
  buildMuseWireBody,
  generateMuseVideo,
  musePictureInputs,
  museProjectFingerprint,
  museVoiceLimit,
  parseMuseAudioCopyDirectives,
  pollMuse,
  prepareMuseRequest,
  scanMusePromptTags,
  stripMuseVoiceAdjectives,
  uploadMuseFile,
  verifyMuseVideo,
} from '../dist/muse-video.js';

function makePng(file, size = '128x128') {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=blue:s=${size}:d=0.04`, '-frames:v', '1', file]);
  return file;
}

function makeWav(file, seconds = 4) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-ar', '48000', '-ac', '2', file]);
  return file;
}

function makeMp4(file, { seconds = 4, size = '1280x720', fps = 24, audio = true } = {}) {
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=navy:s=${size}:r=${fps}:d=${seconds}`];
  if (audio) args.push('-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-c:a', 'aac', '-shortest');
  args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', String(fps), file);
  execFileSync('ffmpeg', args);
  return file;
}

const origFetch = globalThis.fetch;
const origKey = config.metaModelApiKey;
const origBase = config.metaModelBaseUrl;

afterEach(() => {
  globalThis.fetch = origFetch;
  config.metaModelApiKey = origKey;
  config.metaModelBaseUrl = origBase;
});

describe('Meta Muse Video 2 schemas & per-model capability gating', () => {
  it('enforces strict schemas, rejects unknown wire aliases, and enforces XOR on muse_extend', () => {
    const schemas = buildMuseSchemas();
    assert.throws(() => schemas.text.parse({ prompt: 'Hello', aspect_ratio: '16:9' }));
    assert.throws(() => schemas.text.parse({ prompt: 'Hello', generateAudio: false }));
    assert.throws(() => schemas.extend.parse({ prompt: 'Continue the previous video.' }));
    assert.throws(() => schemas.extend.parse({
      prompt: 'Continue the previous video.',
      sourceVideoPath: '/tmp/a.mp4',
      previousVideoId: 'vid_123',
    }));
    const ok = schemas.text.parse({ prompt: 'A quiet harbor at dawn.' });
    assert.equal(ok.prompt, 'A quiet harbor at dawn.');
  });

  it('derives capabilities, schemas, voice limits, and picture slots from a synthetic 2nd model', () => {
    const syntheticCatalog = {
      ...MUSE_CONSTRAINTS,
      'muse-video-3.0-test': {
        ...MUSE_CONSTRAINTS[MUSE_DEFAULT_MODEL],
        resolutions: ['1080p'],
        defaultResolution: '1080p',
        sizesByResolution: { '1080p': { '16:9': '1920x1080', '9:16': '1080x1920', '4:3': '1440x1080', '3:4': '1080x1440', '1:1': '1080x1080', '21:9': '2520x1080' } },
        operations: ['text', 'image', 'reference'],
        durationRange: [4, 15],
        defaultDurationSeconds: 6,
        maxReferenceImages: 8,
        maxReferenceAudios: 2,
        soundtrackCopy: false,
        extend: false,
      },
    };
    const schemas = buildMuseSchemas(syntheticCatalog);
    assert.equal(museVoiceLimit('muse-video-3.0-test', 'reference', syntheticCatalog), 2);
    assert.equal(museVoiceLimit('muse-video-3.0-test', 'text', syntheticCatalog), 0);
    assert.equal(museVoiceLimit('muse-video-3.0-test', 'audio', syntheticCatalog), 0);
    assert.equal(museVoiceLimit('muse-video-3.0-test', 'extend', syntheticCatalog), 0);
    assert.deepEqual(musePictureInputs('muse-video-3.0-test', 'reference', syntheticCatalog), { start: 'guide', slots: 8 });
    assert.throws(() => schemas.text.parse({ model: 'muse-video-3.0-test', prompt: 'Hi', durationSeconds: 20 }));
    assert.throws(() => schemas.text.parse({ model: 'muse-video-3.0-test', prompt: 'Hi', resolution: '720p' }));
    assert.throws(() => schemas.extend.parse({ model: 'muse-video-3.0-test', prompt: 'Hi', previousVideoId: 'vid_1' }));
    assert.throws(() => schemas.audio.parse({ model: 'muse-video-3.0-test', prompt: 'Hi', audioPath: '/tmp/a.wav' }));
    const prep = prepareMuseRequest('muse_text2video', { model: 'muse-video-3.0-test', prompt: 'Harbor light.' }, { catalog: syntheticCatalog });
    assert.equal(prep.resolution, '1080p');
    assert.equal(prep.targetSize, '1920x1080');
    assert.equal(prep.durationSeconds, 6);
  });
});

describe('Muse audio-copy directives, short audio clamp, and tag/email parsing', () => {
  it('parses all 8 Meta audio-copy templates, enforces standalone-only, and stays idempotent', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-copy-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const shortWav = makeWav(path.join(dir, 'short.wav'), 2.2);

    assert.equal(MUSE_AUDIO_COPY_TEMPLATES.length, 8);
    const samples = [
      'Copy the audio from @Audio1 exactly without any changes.',
      'Copy the audio from @Audio1 as is.',
      'Keep the audio from @Audio1 unchanged.',
      'Preserve the audio from @Audio1 unchanged.',
      "Keep @Audio1's original audio unchanged.",
      "Preserve @Audio1's original audio unchanged.",
      'Use @Audio1 as the unaltered soundtrack.',
      'Use @Audio1 as the unchanged soundtrack.',
    ];
    for (const line of samples) {
      assert.equal(parseMuseAudioCopyDirectives(`Scene opens.\n${line}`).length, 1, line);
      assert.throws(() => prepareMuseRequest('muse_text2video', { prompt: `Scene.\n${line}` }), /muse_audio_copy_forbidden/);
    }
    // Video copy template also forbidden on non-audio lanes
    assert.throws(() => prepareMuseRequest('muse_text2video', { prompt: 'Scene.\nUse @Video1 as the unchanged soundtrack.' }), /muse_audio_copy_forbidden/);
    // Episode context blocks muse_audio2video
    assert.throws(() => prepareMuseRequest('muse_audio2video', { prompt: 'Rain falls.', audioPath: shortWav }, { isEpisode: true }), /muse_audio2video_episode_forbidden/);

    // Short 2.2 s audio clamps to 4 s minimum with warning, appends copy directive idempotently
    const first = prepareMuseRequest('muse_audio2video', { prompt: 'Rain falls on glass.', audioPath: shortWav }, { isEpisode: false });
    assert.equal(first.durationSeconds, 4);
    assert.ok(first.warnings.some(w => w.includes('muse_audio_padded_to_min_duration')));
    assert.ok(first.finalPrompt.endsWith('Copy the audio from @Audio1 as is.'));

    const second = prepareMuseRequest('muse_audio2video', { prompt: first.finalPrompt, audioPath: shortWav }, { isEpisode: false });
    assert.equal(second.finalPrompt, first.finalPrompt);

    // Duplicate or misplaced audio copy directive is refused
    assert.throws(() => prepareMuseRequest('muse_audio2video', {
      prompt: 'Copy the audio from @Audio1 as is.\nMore action afterwards.',
      audioPath: shortWav,
    }, { isEpisode: false }), /muse_audio_copy_invalid/);
    assert.throws(() => prepareMuseRequest('muse_audio2video', {
      prompt: 'Rain.\nCopy the audio from @Audio1 as is.\nKeep the audio from @Audio1 unchanged.',
      audioPath: shortWav,
    }, { isEpisode: false }), /muse_audio_copy_invalid/);
  });

  it('masks emails and quotes when scanning tags and stripping vocal timbre adjectives', () => {
    const prompt = 'Contact a_@Image1.com or abc+@Image1.com while @Image1 says "deep raspy @Image99" in a deep raspy voice with @Audio1.';
    const tags = scanMusePromptTags(prompt);
    assert.deepEqual(tags.map(t => t.raw), ['@Image1', '@Audio1']);
    const cleaned = stripMuseVoiceAdjectives(prompt);
    assert.ok(cleaned.includes('"deep raspy @Image99"'), 'quoted dialogue must be preserved verbatim');
    assert.ok(!cleaned.includes('deep raspy voice'), 'vocal timbre adjectives outside quotes should be stripped');
  });
});

describe('Muse exact-bytes upload, 404 grace polling, output verification, and wire identity', () => {
  it('sends bracket-encoded expires_after, fails closed without expiry, and rejects post-validation file swaps', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-up-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const img = makePng(path.join(dir, 'hero.png'));
    config.metaModelApiKey = 'LLM_test_key';
    config.metaModelBaseUrl = 'https://api.meta.test/v1';

    const prep = prepareMuseRequest('muse_img2video', { prompt: 'Hero blinks slowly.', sourceImagePath: img });
    assert.ok(prep.finalPrompt.startsWith('Open directly on @Image1. '));
    // Idempotent second call
    const prep2 = prepareMuseRequest('muse_img2video', { prompt: prep.finalPrompt, sourceImagePath: img });
    assert.equal(prep2.finalPrompt, prep.finalPrompt);

    // Verify bracket-encoded multipart fields and fail-closed on missing expiry
    let seenBodyText = '';
    globalThis.fetch = async (_url, init) => {
      const form = init.body;
      seenBodyText = `purpose=${form.get('purpose')}&anchor=${form.get('expires_after[anchor]')}&seconds=${form.get('expires_after[seconds]')}`;
      const bytes = (await form.get('file').arrayBuffer()).byteLength;
      return new Response(JSON.stringify({ id: 'file_bad', bytes, purpose: 'user_data', created_at: 1000 }), { status: 200 });
    };
    await assert.rejects(() => uploadMuseFile(prep.manifest.images[0]), /file expiration policy/);
    assert.equal(seenBodyText, `purpose=user_data&anchor=created_at&seconds=${MUSE_FILE_EXPIRY_SECONDS}`);

    // Mutate file on disk after validation -> buildMuseWireBody must reject SHA-256 swap BEFORE upload!
    let uploadCalled = false;
    fs.appendFileSync(img, Buffer.from([0x00, 0x01]));
    await assert.rejects(() => buildMuseWireBody(prep, async () => { uploadCalled = true; return 'file_1'; }), /changed after validation/);
    assert.equal(uploadCalled, false);
  });

  it('honors 60 s fresh-job 404 grace window and rejects stale 404 after grace expires', async () => {
    config.metaModelApiKey = 'LLM_test_key';
    config.metaModelBaseUrl = 'https://api.meta.test/v1';
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'Not found' } }), { status: 404 });

    const fresh = await pollMuse('vid_fresh', { acceptedAt: 10_000, now: () => 10_000 + MUSE_FRESH_404_GRACE_MS - 1_000 });
    assert.deepEqual(fresh, { state: 'running' });

    await assert.rejects(
      () => pollMuse('vid_stale', { acceptedAt: 10_000, now: () => 10_000 + MUSE_FRESH_404_GRACE_MS + 1_000 }),
      /404 after/,
    );
  });

  it('verifies exact dimensions, 24 fps, native audio, and decoded frame count (rejecting 96 vs 120 frames)', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-ver-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const clip4s = makeMp4(path.join(dir, 'clip4s.mp4'), { seconds: 4, size: '1280x720', fps: 24, audio: true });
    const silent4s = makeMp4(path.join(dir, 'silent4s.mp4'), { seconds: 4, size: '1280x720', fps: 24, audio: false });

    await verifyMuseVideo(clip4s, { size: '1280x720', durationSeconds: 4, fps: 24, nativeAudio: true });
    // 96 frames for a 5 s (120 frame) request must fail!
    await assert.rejects(() => verifyMuseVideo(clip4s, { size: '1280x720', durationSeconds: 5, fps: 24, nativeAudio: true }), /frame count/);
    await assert.rejects(() => verifyMuseVideo(silent4s, { size: '1280x720', durationSeconds: 4, fps: 24, nativeAudio: true }), /missing native audio/);
    await assert.rejects(() => verifyMuseVideo(clip4s, { size: '720x1280', durationSeconds: 4, fps: 24, nativeAudio: true }), /dimensions/);
  });

  it('sends byte-identical approved prompt on the wire and cleans up uploaded files on completion', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-e2e-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const img = makePng(path.join(dir, 'ref.png'));
    const validMp4 = makeMp4(path.join(dir, 'out-fixture.mp4'), { seconds: 4, size: '1280x720', fps: 24, audio: true });
    const mp4Bytes = fs.readFileSync(validMp4);
    config.metaModelApiKey = 'LLM_test_key';
    config.metaModelBaseUrl = 'https://api.meta.test/v1';

    const prep = prepareMuseRequest('muse_reference', {
      prompt: 'Mina from @Image1 stands by the window. No speech.',
      referenceImagePaths: [img],
      durationSeconds: 4,
      ratio: '16:9',
      outputPath: dir,
      filename: 'result.mp4',
    });

    const wirePosts = [];
    const deletedFiles = [];
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.endsWith('/files') && init.method === 'POST') {
        const bytes = (await init.body.get('file').arrayBuffer()).byteLength;
        return new Response(JSON.stringify({ id: 'file_img_1', bytes, purpose: 'user_data', created_at: 1_000, expires_at: 1_000 + MUSE_FILE_EXPIRY_SECONDS }), { status: 200 });
      }
      if (u.endsWith('/videos') && init.method === 'POST') {
        wirePosts.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ id: 'vid_e2e_1', status: 'queued' }), { status: 200 });
      }
      if (u.endsWith('/videos/vid_e2e_1') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ id: 'vid_e2e_1', status: 'completed', model: 'muse-video-2.0', size: '1280x720', seconds: '4' }), { status: 200 });
      }
      if (u.endsWith('/videos/vid_e2e_1/content')) {
        return new Response(mp4Bytes, { status: 200, headers: { 'content-type': 'video/mp4' } });
      }
      if (u.includes('/files/') && init.method === 'DELETE') {
        deletedFiles.push(u.split('/files/')[1]);
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      throw new Error('Unexpected fetch: ' + u);
    };

    const res = await generateMuseVideo('muse_reference', {
      prompt: prep.finalPrompt,
      referenceImagePaths: [img],
      durationSeconds: 4,
      ratio: '16:9',
      outputPath: dir,
      filename: 'result.mp4',
    }, { pollIntervalMs: 1 });

    assert.equal(res.success, true, res.success ? '' : res.error);
    assert.equal(wirePosts.length, 1);
    assert.equal(wirePosts[0].prompt, prep.finalPrompt);
    assert.equal(wirePosts[0].ratio, '16:9');
    assert.equal(wirePosts[0].aspect_ratio, undefined);
    assert.equal(wirePosts[0].generate_audio, undefined);
    assert.deepEqual(wirePosts[0].reference_images, [{ file_id: 'file_img_1' }]);
    assert.deepEqual(deletedFiles, ['file_img_1']);
    assert.equal(res.meta.promptSha256, createHash('sha256').update(prep.finalPrompt).digest('hex'));
    assert.equal(res.meta.projectFingerprint, museProjectFingerprint());
  });
});
