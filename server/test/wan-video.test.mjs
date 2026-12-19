import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildWanWireBody,
  generateWanVideo,
  prepareWanRequest,
  scanWanPromptTags,
  WAN_CONSTRAINTS,
  wanApprovedDigests,
  wanPictureInputs,
  wanSeconds,
  wanVoiceLimit,
} from '../dist/wan-video.js';
import { videoEvents } from '../dist/video-events.js';
import { falAccountFingerprint } from '../dist/fal-queue.js';

// Minimal valid 1x1 PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
  'base64',
);

const mockProbe = (overrides = {}) => file => {
  if (file.endsWith('.wav') || file.endsWith('.mp3')) {
    return {
      format: { format_name: file.endsWith('.wav') ? 'wav' : 'mp3', duration: String(overrides[file]?.duration ?? 6) },
      streams: [{ codec_type: 'audio', codec_name: 'pcm_s16le', duration: String(overrides[file]?.duration ?? 6) }],
    };
  }
  return {
    format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: String(overrides[file]?.duration ?? 5) },
    streams: [{
      codec_type: 'video', codec_name: 'h264',
      width: overrides[file]?.width ?? 1280,
      height: overrides[file]?.height ?? 720,
      avg_frame_rate: overrides[file]?.fps ?? '24/1',
      r_frame_rate: overrides[file]?.fps ?? '24/1',
      duration: String(overrides[file]?.duration ?? 5),
    }],
  };
};

test('WAN_CONSTRAINTS rejects happywan-prime and exposes per-op limits', () => {
  assert.deepEqual(Object.keys(WAN_CONSTRAINTS), ['happywan']);
  assert.equal(wanSeconds('happywan').length, 44);
  assert.equal(wanSeconds('happywan')[0], 2);
  assert.equal(wanSeconds('happywan').at(-1), 45);
  assert.equal(wanVoiceLimit('happywan', 'reference'), 10);
  assert.equal(wanVoiceLimit('happywan', 'extend'), 0);
  assert.deepEqual(wanPictureInputs('happywan', 'reference'), { start: 'guide', slots: 50 });
  assert.equal(wanPictureInputs('happywan', 'extend'), undefined);
  assert.throws(
    () => prepareWanRequest('wan_text2video', { model: 'happywan-prime', prompt: 'Hello' }),
    /Invalid enum value|Unsupported Wan model|happywan/,
  );
});

test('prepareWanRequest + buildWanWireBody serializes all 5 endpoints with explicit resolution & aspect_ratio', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'wan-video-test-')));
  try {
    const img1 = join(dir, 'img1.png');
    const img2 = join(dir, 'img2.png');
    const vidSrc = join(dir, 'src.mp4');
    const vidExtra = join(dir, 'extra.mp4');
    const aud1 = join(dir, 'voice.wav');
    writeFileSync(img1, TINY_PNG);
    writeFileSync(img2, TINY_PNG);
    writeFileSync(vidSrc, Buffer.from('0000ftypisom-src'));
    writeFileSync(vidExtra, Buffer.from('0000ftypisom-extra'));
    writeFileSync(aud1, Buffer.from('RIFF0000WAVEfmt '));

    const probe = mockProbe({ [vidSrc]: { duration: 4.5 }, [vidExtra]: { duration: 3.0 }, [aud1]: { duration: 8.0 } });
    const upload = async entry => `https://v3.fal.media/mock/${entry.sha256.slice(0, 8)}`;

    // 1. text-to-video with omitted resolution & aspectRatio -> explicitly serializes 720p & 16:9!
    const t2v = prepareWanRequest('wan_text2video', { prompt: 'Ocean waves at dawn' }, { probeMedia: probe });
    assert.equal(t2v.endpointId, 'alibaba/happy-wan/text-to-video');
    assert.equal(t2v.appId, 'alibaba/happy-wan');
    const t2vWire = await buildWanWireBody(t2v, upload);
    assert.deepEqual(t2vWire, {
      prompt: 'Ocean waves at dawn',
      duration: 5,
      resolution: '720p',
      aspect_ratio: '16:9',
      audio: true,
    });
    assert.equal('enable_safety_checker' in t2vWire, false);

    // 2. image-to-video with generateAudio: false
    const i2v = prepareWanRequest('wan_img2video', {
      prompt: 'Camera pushes in slowly', sourceImagePath: img1, lastImagePath: img2, generateAudio: false, resolution: '1080p',
    }, { probeMedia: probe });
    const i2vWire = await buildWanWireBody(i2v, upload);
    assert.equal(i2vWire.audio, false);
    assert.equal(i2vWire.resolution, '1080p');
    assert.equal(i2vWire.aspect_ratio, '16:9');
    assert.ok(i2vWire.start_image_url);
    assert.ok(i2vWire.end_image_url);

    // 3. reference-to-video with images, videos, WAV audio
    const r2v = prepareWanRequest('wan_reference', {
      prompt: 'Image 1 walks beside Video 1 and speaks with Audio 1',
      referenceImagePaths: [img1],
      referenceVideoPaths: [vidExtra],
      referenceAudioPaths: [aud1],
      durationSeconds: 6,
    }, { probeMedia: probe });
    const r2vWire = await buildWanWireBody(r2v, upload);
    assert.equal(r2vWire.reference_image_urls.length, 1);
    assert.equal(r2vWire.reference_video_urls.length, 1);
    assert.equal(r2vWire.reference_audio_urls.length, 1);
    assert.equal(r2v.billingInputs.outputSeconds, 6);
    assert.equal(r2v.billingInputs.measuredInputVideoSeconds, 3);

    // 4. edit-video: fractional source duration (4.5s), NO duration/aspect_ratio on wire, Video 1=source, Video 2=extra
    const edit = prepareWanRequest('wan_edit', {
      prompt: 'Edit Video 1 using style from Video 2 and Image 1',
      sourceVideoPath: vidSrc,
      referenceImagePaths: [img1],
      referenceVideoPaths: [vidExtra],
      resolution: '480p',
    }, { probeMedia: probe, isEpisode: false });
    assert.equal(edit.durationSeconds, 4.5);
    assert.equal(edit.manifest.sourceVideo.label, 'Video 1');
    assert.equal(edit.manifest.videos[0].label, 'Video 2');
    assert.equal(edit.billingInputs.outputSeconds, 4.5);
    assert.equal(edit.billingInputs.measuredInputVideoSeconds, 7.5);
    const editWire = await buildWanWireBody(edit, upload);
    assert.equal('duration' in editWire, false);
    assert.equal('aspect_ratio' in editWire, false);
    assert.equal(editWire.resolution, '480p');
    assert.ok(editWire.video_url);
    assert.equal(editWire.reference_video_urls.length, 1);

    // Episode spoken wan_edit is refused!
    assert.throws(
      () => prepareWanRequest('wan_edit', {
        prompt: 'Edit Video 1', sourceVideoPath: vidSrc, referenceAudioPaths: [aud1],
      }, { probeMedia: probe, isEpisode: true }),
      /wan_edit_speech_unsupported/,
    );

    // 5. extend-video: Video 1=source, Video 2..10=extra (test 9 extras!), NO aspect_ratio/images/audios
    const nineExtras = Array.from({ length: 9 }, (_, i) => {
      const f = join(dir, `ext-${i}.mp4`);
      writeFileSync(f, Buffer.from(`0000ftypisom-${i}`));
      return f;
    });
    const probe9 = mockProbe(Object.fromEntries([
      [vidSrc, { duration: 4 }],
      ...nineExtras.map(f => [f, { duration: 4 }]),
    ]));
    const ext = prepareWanRequest('wan_extend', {
      prompt: 'Continue Video 1 with motion from Video 10',
      sourceVideoPath: vidSrc,
      referenceVideoPaths: nineExtras,
      durationSeconds: 7,
    }, { probeMedia: probe9 });
    assert.equal(ext.manifest.sourceVideo.label, 'Video 1');
    assert.equal(ext.manifest.videos[0].label, 'Video 2');
    assert.equal(ext.manifest.videos[8].label, 'Video 10');
    const extWire = await buildWanWireBody(ext, upload);
    assert.equal('aspect_ratio' in extWire, false);
    assert.equal(extWire.duration, 7);
    assert.equal(extWire.reference_video_urls.length, 9);

    // Rejects >45s combined video and non-WAV/MP3 audio
    const m4a = join(dir, 'bad.m4a');
    writeFileSync(m4a, Buffer.from('bad-m4a'));
    assert.throws(
      () => prepareWanRequest('wan_reference', { prompt: 'Test', referenceAudioPaths: [m4a] }, { probeMedia: probe }),
      /WAV or MP3/,
    );
    const longProbe = mockProbe({ [vidSrc]: { duration: 30 }, [vidExtra]: { duration: 20 } });
    assert.throws(
      () => prepareWanRequest('wan_extend', { prompt: 'Test', sourceVideoPath: vidSrc, referenceVideoPaths: [vidExtra] }, { probeMedia: longProbe }),
      /45 s/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('scanWanPromptTags ignores quoted speech and emails', () => {
  const tags = scanWanPromptTags('Image 1 says "See Image 99 and mail test@Image2.com" while Video 2 pans.');
  assert.deepEqual(tags.map(t => `${t.kind}:${t.index}`), ['image:1', 'video:2']);
});

test('generateWanVideo enforces approvedExecution bundle, account scope, and post-approval file integrity', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wan-approval-test-'));
  try {
    const img = join(dir, 'start.png');
    writeFileSync(img, TINY_PNG);
    const falOpts = { apiKey: 'fal-secret-1', queueBaseUrl: 'https://queue.fal.run' };
    const prepared = prepareWanRequest('wan_img2video', {
      prompt: 'Gentle breeze', sourceImagePath: img, outputPath: dir, filename: 'out.mp4',
    }, { falOpts });

    // Missing bundle when requireApproved=true
    const missing = await videoEvents.run({
      approvedExecution: { requireApproved: true },
      submitted() {}, usage() {},
    }, () => generateWanVideo('wan_img2video', { prompt: 'Gentle breeze', sourceImagePath: img }, { falOpts }));
    assert.equal(missing.success, false);
    assert.equal(missing.terminal, true);
    assert.match(missing.error, /approval_bundle_required/);

    // Wrong account scope when requireApproved=true
    const wrongScope = await videoEvents.run({
      approvedExecution: {
        requireApproved: true,
        bundle: {
          tool: 'wan_img2video', model: 'happywan',
          accountFingerprint: falAccountFingerprint({ apiKey: 'other-key', queueBaseUrl: 'https://queue.fal.run' }),
          approvedDigests: wanApprovedDigests(prepared),
          prepared,
        },
      },
      submitted() {}, usage() {},
    }, () => generateWanVideo('wan_img2video', { prompt: 'Gentle breeze', sourceImagePath: img }, { falOpts }));
    assert.equal(wrongScope.success, false);
    assert.match(wrongScope.error, /account_scope_changed/);

    // Post-approval file swap aborts BEFORE upload with zero network calls!
    writeFileSync(img, Buffer.concat([TINY_PNG, Buffer.from('mutated')]));
    let uploadCalls = 0;
    const swapped = await videoEvents.run({
      approvedExecution: {
        requireApproved: true,
        bundle: {
          tool: 'wan_img2video', model: 'happywan',
          accountFingerprint: prepared.accountFingerprint,
          approvedDigests: wanApprovedDigests(prepared),
          prepared,
        },
      },
      submitted() {}, usage() {},
    }, () => generateWanVideo('wan_img2video', { prompt: 'Gentle breeze', sourceImagePath: img }, {
      falOpts,
      upload: async () => { uploadCalls += 1; return 'https://v3.fal.media/never'; },
    }));
    assert.equal(swapped.success, false);
    assert.equal(swapped.terminal, true);
    assert.match(swapped.error, /input_changed_after_approval/);
    assert.equal(uploadCalls, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
