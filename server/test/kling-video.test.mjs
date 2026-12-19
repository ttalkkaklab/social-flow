import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  assertVerifiedKlingDraftReceipt,
  buildKlingWireBody,
  generateKlingVideo,
  KLING_CONSTRAINTS,
  KLING_DRAFT_MAX_AGE_MS,
  KLING_VOICE_CREATE_USD,
  klingApprovedDigests,
  klingPictureInputs,
  klingSeconds,
  klingVoiceLimit,
  klingWeightedPromptRatio,
  lookupRegisteredKlingVoice,
  prepareKlingRequest,
  registerKlingVoice,
  scanKlingPromptTags,
  validateKlingVoiceStoreDir,
} from '../dist/kling-video.js';
import { falAccountFingerprint } from '../dist/fal-queue.js';
import { quoteVideo } from '../dist/video-pricing.js';
import { videoEvents } from '../dist/video-events.js';

function makePng(file, width = 320, height = 320) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=blue:s=${width}x${height}`, '-frames:v', '1', '-y', file]);
}

const mockProbe = (overrides = {}) => file => {
  if (file.endsWith('.wav') || file.endsWith('.mp3')) {
    return {
      format: { format_name: 'wav', duration: String(overrides[file]?.duration ?? 8) },
      streams: [{ codec_type: 'audio', codec_name: 'pcm_s16le', duration: String(overrides[file]?.duration ?? 8) }],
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

test('KLING_CONSTRAINTS exposes v4 / v4.5 specs, picture inputs, weighted prompt cap and tag scanner', () => {
  assert.deepEqual(Object.keys(KLING_CONSTRAINTS), ['kling-4.0', 'kling-4.5-preview']);
  assert.equal(klingSeconds('kling-4.0')[0], 3);
  assert.equal(klingSeconds('kling-4.0').at(-1), 30);
  assert.equal(klingSeconds('kling-4.5-preview').at(-1), 45);
  assert.equal(klingVoiceLimit('kling-4.0', 'reference'), 3);
  assert.equal(klingVoiceLimit('kling-4.5-preview', 'reference'), 0);
  assert.deepEqual(klingPictureInputs('kling-4.0', 'reference'), {
    start: 'first_frame', end: 'last_frame', middleFrames: 8, slots: 10, elements: 7, videoElements: 3,
  });
  assert.deepEqual(klingPictureInputs('kling-4.5-preview', 'image'), {
    start: 'first_frame', end: 'last_frame', slots: 2,
  });

  // Weighted prompt budget: 52,000 ASCII = 1.0; 22,000 Korean = 1.0
  assert.ok(Math.abs(klingWeightedPromptRatio('a'.repeat(52_000)) - 1) < 1e-6);
  assert.ok(Math.abs(klingWeightedPromptRatio('가'.repeat(22_000)) - 1) < 1e-6);
  assert.ok(klingWeightedPromptRatio('a'.repeat(30_000) + '가'.repeat(15_000)) > 1);

  // Tag scanner masks quotes and emails
  const tags = scanKlingPromptTags('@Element1 and @Image2 talk to test@Element9.com saying "ignore @Voice3" while @Voice1 narrates @image_1.');
  assert.deepEqual(tags.map(t => `${t.kind}:${t.index}`), ['element:1', 'image:2', 'voice:1', 'frame_image:1']);
});

test('prepareKlingRequest + buildKlingWireBody covers all 6 video operations + exact pricing matrix', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'kling-video-test-')));
  try {
    const imgA = join(dir, 'a.png');
    const imgB = join(dir, 'b.png');
    const imgC = join(dir, 'c.png');
    const vidEl = join(dir, 'elem.mp4');
    const vidRef = join(dir, 'ref.mp4');
    makePng(imgA, 400, 400);
    makePng(imgB, 400, 400);
    makePng(imgC, 400, 400);
    writeFileSync(vidEl, Buffer.from('0000ftypisom-elem'));
    writeFileSync(vidRef, Buffer.from('0000ftypisom-ref'));

    const probe = mockProbe({ [vidEl]: { duration: 3 }, [vidRef]: { duration: 10 } });
    const upload = async entry => `https://v3.fal.media/mock/${entry.sha256.slice(0, 8)}`;
    const falOpts = { apiKey: 'fal-kling-key', queueBaseUrl: 'https://queue.fal.run' };

    // 1. kling-4.0 text-to-video forbids aspectRatio:'auto' and HDR at 720p, serializes explicit 720p & 16:9
    assert.throws(() => prepareKlingRequest('kling_text2video', { model: 'kling-4.0', prompt: 'Hello', aspectRatio: 'auto' }), /auto|supports aspect ratios/);
    assert.throws(() => prepareKlingRequest('kling_text2video', { model: 'kling-4.0', prompt: 'Hello', resolution: '720p', hdr: true }), /HDR/);
    const v4t2v = prepareKlingRequest('kling_text2video', { model: 'kling-4.0', prompt: 'Sunset harbor' }, { falOpts });
    const v4t2vWire = await buildKlingWireBody(v4t2v, upload);
    assert.deepEqual(v4t2vWire, { prompt: 'Sunset harbor', duration: 5, resolution: '720p', aspect_ratio: '16:9' });

    // multi_prompt integer shots validated; mutually exclusive with prompt
    assert.throws(() => prepareKlingRequest('kling_text2video', {
      model: 'kling-4.0', prompt: 'A', multiPrompt: [{ prompt: 'B', duration: 5 }],
    }), /mutually exclusive/);
    const mp = prepareKlingRequest('kling_text2video', {
      model: 'kling-4.0',
      multiPrompt: [{ prompt: 'Shot 1', duration: 3 }, { prompt: 'Shot 2', duration: 4 }],
      durationSeconds: 7,
      resolution: '1080p',
      hdr: true,
    }, { falOpts });
    const mpWire = await buildKlingWireBody(mp, upload);
    assert.equal('prompt' in mpWire, false);
    assert.equal(mpWire.multi_prompt.length, 2);
    assert.equal(mpWire.hdr, true);

    // 2. kling-4.0 image-to-video allows omitted prompt + middleImagePaths + NO aspect_ratio on wire
    const v4i2v = prepareKlingRequest('kling_img2video', {
      model: 'kling-4.0', sourceImagePath: imgA, middleImagePaths: [imgB], lastImagePath: imgC,
    }, { falOpts });
    const v4i2vWire = await buildKlingWireBody(v4i2v, upload);
    assert.equal('prompt' in v4i2vWire, false);
    assert.equal('aspect_ratio' in v4i2vWire, false);
    assert.equal(v4i2vWire.middle_image_urls.length, 1);

    // 3. Pricing Matrix Verification (Blueprint §6):
    // 3a. 5 s 720p image-only Elements -> $0.785 (base rate $0.157/s, NOT 2x R2V!)
    const qImgElem = quoteVideo('kling_reference', {
      model: 'kling-4.0', prompt: '@Element1 walks down the pier', durationSeconds: 5, resolution: '720p',
      elements: [{ frontalImagePath: imgA }],
    }, { probeMedia: probe, falOpts });
    assert.equal(qImgElem.estimatedUsd, 0.785);
    assert.deepEqual(qImgElem.components, [{ key: 'kling.v4.720p', quantity: 5, unitUsd: 0.157 }]);

    // Verify empty reference_image_urls is omitted on image Element!
    const pElem = prepareKlingRequest('kling_reference', {
      model: 'kling-4.0', prompt: '@Element1 speaks', durationSeconds: 5, resolution: '1080p',
      elements: [{ frontalImagePath: imgA, voiceId: 'v-1' }],
    }, { probeMedia: probe, falOpts });
    const pElemWire = await buildKlingWireBody(pElem, upload);
    assert.equal('reference_image_urls' in pElemWire.elements[0], false);
    assert.equal(pElemWire.elements[0].voice_id, 'v-1');

    // 3b. 5 s 1080p images + voices -> $1.175 (5 * $0.235)
    const q1080ImgVoice = quoteVideo('kling_reference', {
      model: 'kling-4.0', prompt: '@Element1 talks to @Voice1', durationSeconds: 5, resolution: '1080p',
      elements: [{ frontalImagePath: imgA, voiceId: 'v-1' }], voiceIds: ['v-2'],
    }, { probeMedia: probe, falOpts });
    assert.equal(q1080ImgVoice.estimatedUsd, 1.175);

    // 3c. 5 s 1080p + 3 s video Element -> max(5+3, 2*5)=10 * $0.141 = $1.410!
    const q1080VidElem = quoteVideo('kling_reference', {
      model: 'kling-4.0', prompt: '@Element1 turns', durationSeconds: 5, resolution: '1080p',
      elements: [{ videoPath: vidEl }],
    }, { probeMedia: probe, falOpts });
    assert.equal(q1080VidElem.estimatedUsd, 1.41);

    // 3d. 5 s 1080p + 10 s ref video + HDR -> max(5+10, 10)=15 * $0.141 ($2.115) + 5 * $0.047 ($0.235) = $2.350!
    const q1080VidHdr = quoteVideo('kling_reference', {
      model: 'kling-4.0', prompt: 'Follow @Video1', durationSeconds: 5, resolution: '1080p',
      referenceVideoPaths: [vidRef], hdr: true,
    }, { probeMedia: probe, falOpts });
    assert.equal(q1080VidHdr.estimatedUsd, 2.35);
    assert.equal(q1080VidHdr.components.length, 2);

    // 3e. 4k R2V + HDR -> 15 * $0.329 ($4.935) + 5 * $0.078 ($0.390) = $5.325
    const q4kHdr = quoteVideo('kling_reference', {
      model: 'kling-4.0', prompt: 'Follow @Video1', durationSeconds: 5, resolution: '4k',
      referenceVideoPaths: [vidRef], hdr: true,
    }, { probeMedia: probe, falOpts });
    assert.equal(q4kHdr.estimatedUsd, 5.325);

    // keepAudio requires ref video and 0 voices
    assert.throws(() => prepareKlingRequest('kling_reference', {
      model: 'kling-4.0', prompt: 'Follow @Video1', referenceVideoPaths: [vidRef], voiceIds: ['v-1'], keepAudio: true,
    }, { probeMedia: probe, falOpts }), /keepAudio/);

    // 4. kling-4.5-preview 480p Draft ($0.049/s) & 1080p draft-to-video upgrade ($0.197/s, ONLY { draft_id } on wire!)
    const qDraft = quoteVideo('kling_text2video', {
      model: 'kling-4.5-preview', prompt: 'Draft scene', resolution: '480p', durationSeconds: 10,
    }, { falOpts });
    assert.equal(qDraft.estimatedUsd, 0.49);

    const acceptedAt = 1_700_000_000_000;
    const validReceipt = {
      draftId: 'draft-abc', engine: 'kling', model: 'kling-4.5-preview', originOperation: 'text',
      resolution: '480p', providerId: 'req-d1', outputSha256: 'a'.repeat(64), durationSeconds: 10,
      acceptedAt, draftExpiresAt: acceptedAt + 10 * 86_400_000,
      accountFingerprint: falAccountFingerprint(falOpts),
    };
    const up = prepareKlingRequest('kling_draft_upgrade', { draftId: 'draft-abc' }, {
      falOpts, now: () => acceptedAt + 5 * 86_400_000, resolveDraftReceipt: id => id === 'draft-abc' ? validReceipt : null,
    });
    const upWire = await buildKlingWireBody(up, upload);
    assert.deepEqual(upWire, { draft_id: 'draft-abc' });
    const qUpgrade = quoteVideo('kling_draft_upgrade', { draftId: 'draft-abc' }, {
      falOpts, now: () => acceptedAt + 5 * 86_400_000, resolveDraftReceipt: id => id === 'draft-abc' ? validReceipt : null,
    });
    assert.equal(qUpgrade.estimatedUsd, 1.97);

    // Draft expiry anchored to immutable acceptedAt & draftExpiresAt & accountFingerprint
    assert.throws(
      () => assertVerifiedKlingDraftReceipt(validReceipt, 'draft-abc', validReceipt.accountFingerprint, acceptedAt + KLING_DRAFT_MAX_AGE_MS + 1),
      /kling_draft_expired/,
    );
    assert.throws(
      () => assertVerifiedKlingDraftReceipt(validReceipt, 'draft-abc', validReceipt.accountFingerprint, validReceipt.draftExpiresAt + 1),
      /kling_draft_expired/,
    );
    assert.throws(
      () => assertVerifiedKlingDraftReceipt(validReceipt, 'draft-abc', 'wrong-account', acceptedAt + 1000),
      /kling_draft_account_mismatch/,
    );
    assert.throws(
      () => assertVerifiedKlingDraftReceipt(null, 'draft-abc', validReceipt.accountFingerprint, acceptedAt + 1000),
      /kling_draft_unverified/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('kling_voice_register enforces canonical storeDir, durable lock, string voice_id > MAX_SAFE_INTEGER, reconcile, ledger & conflict detection', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kling-voice-test-'));
  try {
    const epDir = join(root, 'data', 'ch1', 'episodes', 'ep01');
    const assetsDir = join(root, 'data', 'ch1', 'assets');
    const badDir = join(root, 'random-folder');
    mkdirSync(join(epDir, 'storyboard'), { recursive: true });
    mkdirSync(assetsDir, { recursive: true });
    mkdirSync(badDir, { recursive: true });
    writeFileSync(join(epDir, 'storyboard', 'scenes.js'), 'window.SCENES = [];');

    // Non-canonical storeDir rejected
    assert.throws(() => validateKlingVoiceStoreDir(badDir), /kling_voice_store_invalid/);
    assert.equal(validateKlingVoiceStoreDir(epDir).kind, 'episode');
    assert.equal(validateKlingVoiceStoreDir(assetsDir).kind, 'channel_assets');

    const wav = join(epDir, 'hero.wav');
    writeFileSync(wav, Buffer.from('RIFF0000WAVEfmt-hero-voice'));
    const wavSha = createHash('sha256').update(readFileSync(wav)).digest('hex');
    const falOpts = { apiKey: 'fal-v-key', queueBaseUrl: 'http://127.0.0.1:9999', allowInsecureLocalhost: true };
    const bigVoiceId = '9007199254740993123'; // > Number.MAX_SAFE_INTEGER!

    let submitCount = 0;
    const transport = async req => {
      if (req.method === 'POST') {
        submitCount += 1;
        return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ request_id: 'voice-job-1' })) };
      }
      if (req.url.endsWith('/status')) {
        return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ status: 'COMPLETED' })) };
      }
      return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ voice_id: bigVoiceId })) };
    };

    const first = await registerKlingVoice(
      { audioPath: wav, storeDir: epDir, standaloneVoice: true },
      { falOpts: { ...falOpts, transport }, upload: async () => 'https://v3.fal.media/hero.wav', probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }), pollIntervalMs: 1 },
    );
    assert.equal(first.cached, false);
    assert.equal(first.voiceId, bigVoiceId);
    assert.equal(first.spentUsd, KLING_VOICE_CREATE_USD);
    assert.equal(submitCount, 1);

    // Episode ledger recorded exactly 1 row!
    const epEvents = readFileSync(join(epDir, '.work', 'events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.equal(epEvents.length, 1);
    assert.equal(epEvents[0].key, 'kling.voice.create');

    // Second call is a free cache hit ($0) with 0 submits
    const hit = await registerKlingVoice(
      { audioPath: wav, storeDir: epDir, standaloneVoice: true },
      { falOpts: { ...falOpts, transport }, upload: async () => 'https://v3.fal.media/hero.wav', probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }), pollIntervalMs: 1 },
    );
    assert.equal(hit.cached, true);
    assert.equal(hit.spentUsd, 0);
    assert.equal(hit.voiceId, bigVoiceId);
    assert.equal(submitCount, 1);

    // Channel asset registration writes to video-requests.jsonl; conflicting voiceId fails lookup closed!
    const second = await registerKlingVoice(
      { audioPath: wav, storeDir: assetsDir, standaloneVoice: true },
      {
        falOpts: {
          ...falOpts,
          transport: async req => {
            if (req.method === 'POST') return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ request_id: 'voice-job-2' })) };
            if (req.url.endsWith('/status')) return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ status: 'COMPLETED' })) };
            return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ voice_id: 'DIFFERENT_VOICE_ID' })) };
          },
        },
        upload: async () => 'https://v3.fal.media/hero.wav', probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }), pollIntervalMs: 1,
      },
    );
    assert.equal(second.voiceId, 'DIFFERENT_VOICE_ID');
    assert.equal(existsSync(join(assetsDir, '.work', 'video-requests.jsonl')), true);
    assert.throws(
      () => lookupRegisteredKlingVoice(wavSha, { episodeDir: epDir, channelAssetsDir: assetsDir }, falOpts),
      /kling_voice_cache_conflict/,
    );

    // Ambiguous submitting crash refuses blind retry and supports action:'reconcile'
    const wav2 = join(epDir, 'narrator.wav');
    writeFileSync(wav2, Buffer.from('RIFF0000WAVEfmt-narrator'));
    await assert.rejects(
      () => registerKlingVoice(
        { audioPath: wav2, storeDir: epDir, standaloneVoice: true },
        {
          falOpts: { ...falOpts, transport: async () => ({ status: 504, headers: {}, body: Buffer.from('timeout') }) },
          upload: async () => 'https://v3.fal.media/narrator.wav', probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }),
        },
      ),
      /uncertain|504/,
    );
    await assert.rejects(
      () => registerKlingVoice(
        { audioPath: wav2, storeDir: epDir, standaloneVoice: true },
        { falOpts: { ...falOpts, transport }, upload: async () => 'https://v3.fal.media/narrator.wav', probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }) },
      ),
      /kling_voice_registration_ambiguous/,
    );
    const rec = await registerKlingVoice(
      { action: 'reconcile', audioPath: wav2, storeDir: epDir, evidence: 'Checked fal dashboard: not created', spentUsd: 0, executorStopped: true },
      { falOpts, probeMedia: mockProbe(), inspectAudio: () => ({ status: 'signal', duration: 8 }) },
    );
    assert.equal(rec.reconciled, true);
    assert.equal(rec.spentUsd, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('generateKlingVideo enforces approvedExecution and aborts on post-approval file swap', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kling-approval-test-'));
  try {
    const img = join(dir, 'start.png');
    makePng(img, 400, 400);
    const falOpts = { apiKey: 'fal-k-1', queueBaseUrl: 'https://queue.fal.run' };
    const prepared = prepareKlingRequest('kling_img2video', {
      model: 'kling-4.0', sourceImagePath: img, outputPath: dir, filename: 'out.mp4',
    }, { falOpts });

    // Swap file after approval
    makePng(img, 420, 420);
    let uploads = 0;
    const res = await videoEvents.run({
      approvedExecution: {
        requireApproved: true,
        bundle: {
          tool: 'kling_img2video', model: 'kling-4.0',
          accountFingerprint: prepared.accountFingerprint,
          approvedDigests: klingApprovedDigests(prepared),
          prepared,
        },
      },
      submitted() {}, usage() {},
    }, () => generateKlingVideo('kling_img2video', { model: 'kling-4.0', sourceImagePath: img }, {
      falOpts,
      upload: async () => { uploads += 1; return 'https://v3.fal.media/never'; },
    }));
    assert.equal(res.success, false);
    assert.equal(res.terminal, true);
    assert.match(res.error, /input_changed_after_approval/);
    assert.equal(uploads, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
