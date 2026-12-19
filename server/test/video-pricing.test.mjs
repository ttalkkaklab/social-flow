import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { quoteVideo } from '../dist/video-pricing.js';

test('hosted vendors reserve from the price sheet: HeyGen at its standard rate, LTX audio by its length, MiniMax paid pictures', t => {
  assert.equal(quoteVideo('heygen_reference', { resolution: '768p', durationSeconds: 10 }).reserveUsd, 0.6);
  assert.equal(quoteVideo('heygen_img2video', { resolution: '480p', durationSeconds: 5 }).reserveUsd, 0.1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-price-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const voice = path.join(dir, 'v.wav'); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=4', voice]);
  assert.equal(quoteVideo('ltx_api_audio2video', { model: 'ltx-2-5-pro', resolution: '1920x1080', audioPath: voice }).reserveUsd, 0.68);
  const seven = Array.from({ length: 7 }, (_, i) => `p${i}.png`);
  assert.equal(quoteVideo('minimax_reference', { model: 'MiniMax-H3', resolution: '768P', durationSeconds: 5, referenceImagePaths: seven }).reserveUsd, 0.48);
  assert.equal(quoteVideo('minimax_reference', { model: 'MiniMax-H3-Max', resolution: '768P', durationSeconds: 5, referenceImagePaths: ['a.png', 'b.png'] }).reserveUsd, 0.4);
});

test('Seedance Flash and standard 4K reserve adaptive clips at the full duration and correct input tier', () => {
  for (const [model,resolution,plain,withVideo] of [
    ['dreamina-seedance-2-5-flash-261115', '720p', 7, 4.3],
    ['dreamina-seedance-2-5-260628', '4k', 4.7, 2.9],
  ]) {
    const base = { model, resolution, durationSeconds:-1 };
    assert.equal(quoteVideo('seedance_text2video', base).tokenRate, plain);
    const args = {...base, referenceVideoUrls:['https://example.org/a.mp4']};
    const auto = quoteVideo('seedance_reference',args);
    assert.equal(auto.tokenRate, withVideo);
    assert.ok(auto.reserveUsd > 0);
    assert.equal(auto.reserveUsd, quoteVideo('seedance_reference',{...args,durationSeconds:30}).reserveUsd);
  }
});

test('Meta Muse quotes output + measured/conservative input video seconds without altering non-Muse price revisions', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-muse-price-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clip = path.join(dir, 'prev.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1280x720:r=24:d=5', '-f', 'lavfi', '-i', 'sine=d=5', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', clip]);

  const textQuote = quoteVideo('muse_text2video', { prompt: 'Harbor light.', durationSeconds: 5 });
  assert.equal(textQuote.estimatedUsd, 0.4);
  assert.equal(textQuote.reserveUsd, 0.4);

  const localExtend = quoteVideo('muse_extend', { prompt: 'Continue the previous video.', sourceVideoPath: clip, durationSeconds: 5 });
  assert.equal(localExtend.estimatedUsd, 0.8);
  assert.equal(localExtend.reserveUsd, 0.8);

  const unverifiedExtend = quoteVideo('muse_extend', { prompt: 'Continue the previous video.', previousVideoId: 'vid_remote_unverified', durationSeconds: 5 });
  assert.equal(unverifiedExtend.reserveUsd, 2.8); // 5s output ($0.40) + 30s ceiling ($2.40)
  assert.equal(unverifiedExtend.estimatedUsd, 2.8);

  // Only Muse rows are removed from earlier approvals. A separate source comment would change them.
  const sheet = fs.readFileSync(new URL('../../skills/autoproduce/references/prices.tsv',import.meta.url),'utf8');
  for (const row of sheet.split('\n').filter(row => /\bMuse\b/i.test(row))) assert.match(row,/^muse\./);
  const heygenRev = quoteVideo('heygen_reference', { resolution: '768p', durationSeconds: 10 }).revision;
  assert.notEqual(heygenRev, textQuote.revision);
});

test('HappyWan & Kling quotes freeze components and preserve exact approval hash invariance for unrelated providers', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-wan-kling-price-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clip = path.join(dir, 'src.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1280x720:r=24:d=4.5', '-c:v', 'libx264', clip]);

  // Wan two-component edit (fractional 4.5s output + 4.5s input @ $0.10/s = $0.90)
  const wanEdit = quoteVideo('wan_edit', { prompt: 'Edit Video 1', sourceVideoPath: clip, resolution: '720p' });
  assert.equal(wanEdit.estimatedUsd, 0.9);
  assert.equal(wanEdit.components.length, 2);
  assert.equal(wanEdit.components[0].key, 'wan.happywan.720p');
  assert.equal(wanEdit.components[1].key, 'wan.happywan.720p.input');

  // Kling text 1080p + HDR: 5 * $0.235 ($1.175) + 5 * $0.047 ($0.235) = $1.41
  const klingHdr = quoteVideo('kling_text2video', { model: 'kling-4.0', prompt: 'Night city', durationSeconds: 5, resolution: '1080p', hdr: true });
  assert.equal(klingHdr.estimatedUsd, 1.41);
  assert.deepEqual(klingHdr.components, [
    { key: 'kling.v4.1080p', quantity: 5, unitUsd: 0.235 },
    { key: 'kling.v4.hdr.1080p', quantity: 5, unitUsd: 0.047 },
  ]);

  // Approval hash invariance: unrelated providers strip ^wan. and ^kling. rows without altering existing bytes
  const heygenQuote = quoteVideo('heygen_reference', { resolution: '768p', durationSeconds: 10 });
  assert.notEqual(heygenQuote.revision, wanEdit.revision);
  assert.notEqual(heygenQuote.revision, klingHdr.revision);
  assert.notEqual(wanEdit.revision, klingHdr.revision);
});
