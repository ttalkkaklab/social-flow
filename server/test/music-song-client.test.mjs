import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lyriaSongSchema, elevenMusicSchema, generateElevenMusic, generateLyriaSong, classifyLyriaError, LyriaSongError } from '../dist/music-song-client.js';
import { config } from '../dist/config.js';
function wavBytes(seconds = 3.2) {
  const sampleRate = 8000;
  const pcmLen = Math.ceil(sampleRate * seconds) * 2;
  const data = Buffer.alloc(44 + pcmLen);
  data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(pcmLen, 40);
  return data;
}
test('native song schemas distinguish prompt convenience from plan-only controls', () => {
  assert.equal(lyriaSongSchema.parse({ prompt: 'p', lyrics: '안녕', instrumental: false }).lyrics, '안녕');
  assert.throws(() => lyriaSongSchema.parse({ prompt: 'p', lyrics: '안녕' }));
  assert.throws(() => lyriaSongSchema.parse({ prompt: 'p', bpm: 90 }));
  assert.throws(() => lyriaSongSchema.parse({ model: 'lyria-3-clip-preview', prompt: 'p', responseFormat: 'wav' }));
  assert.throws(() => lyriaSongSchema.parse({ model: 'lyria-3.5', prompt: 'p', refAudioPath: 'a.wav' }));
  assert.throws(() => lyriaSongSchema.parse({ model: 'lyria-3.5', prompt: 'p', previousInteractionId: 'id-1' }));
  assert.throws(() => lyriaSongSchema.parse({ model: 'lyria-4', prompt: 'p', responseFormat: 'wav', filename: 'out.mp3' }));
  assert.throws(() => lyriaSongSchema.parse({ model: 'lyria-4', prompt: 'p', filename: 'out.ogg' }));
  // Multi-turn edit allows lyrics without forcing instrumental:false.
  assert.equal(lyriaSongSchema.parse({ model: 'lyria-4', prompt: 'rewrite chorus', previousInteractionId: 'id-1', lyrics: '새 가사' }).lyrics, '새 가사');
  assert.throws(() => elevenMusicSchema.parse({ prompt: 'p', seed: 42 }));
  const compositionPlan = { chunks: [{ text: '[Verse]\n안녕', durationMs: 3000, positiveStyles: ['piano'], negativeStyles: [] }] };
  assert.equal(elevenMusicSchema.parse({ compositionPlan, seed: 42 }).seed, 42);
  const { negativeStyles, ...withoutNegative } = compositionPlan.chunks[0];
  assert.equal(elevenMusicSchema.parse({ compositionPlan: { chunks: [withoutNegative] } }).compositionPlan.chunks[0].negativeStyles, undefined);
  for (const extra of [{ prompt: 'p' }, { forceInstrumental: true }, { musicLengthMs: 5000 }]) assert.throws(() => elevenMusicSchema.parse({ compositionPlan, ...extra }));
  assert.throws(() => elevenMusicSchema.parse({ compositionPlan: { chunks: [{ ...compositionPlan.chunks[0], text: 'a'.repeat(201) }] } }));
});
test('ElevenLabs sends the documented body once and persists the binary and song id', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eleven-music-')); const old = config.elevenLabsApiKey;
  config.elevenLabsApiKey = 'mock-key'; t.after(() => { config.elevenLabsApiKey = old; fs.rmSync(dir, { recursive: true, force: true }); });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++; assert.match(String(url), /\/v1\/music\?output_format=mp3_48000_192$/);
    assert.equal(options.headers['xi-api-key'], 'mock-key');
    assert.deepEqual(JSON.parse(options.body), { model_id: 'music_v2_5', prompt: '조용한 피아노', music_length_ms: 30000, force_instrumental: true, store_for_inpainting: false });
    return new Response(Buffer.from('provider-audio'), { headers: { 'song-id': 'song-1' } });
  });
  const result = await generateElevenMusic({ prompt: '조용한 피아노', musicLengthMs: 30000, forceInstrumental: true, outputPath: dir });
  assert.equal(calls, 1); assert.equal(result.providerId, 'song-1'); assert.equal(fs.readFileSync(result.audioPath, 'utf8'), 'provider-audio');
});
test('Lyria request maps Korean lyrics into input and extracts steps audio without automatic retry', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyria-song-')); const old = config.geminiApiKey;
  config.geminiApiKey = 'mock-key'; t.after(() => { config.geminiApiKey = old; fs.rmSync(dir, { recursive: true, force: true }); });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.match(String(typeof url === 'string' ? url : url.url), /\/v1beta\/interactions/);
    const body = JSON.parse(options?.body ?? await url.text());
    assert.equal(body.model, 'lyria-3.5'); assert.match(body.input, /Lyrics:\n안녕/);
    assert.equal(body.lyrics, undefined);
    return new Response(JSON.stringify({ id: 'interaction-1', steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/mp3', data: Buffer.from('audio').toString('base64') }] }] }), { headers: { 'content-type': 'application/json' } });
  });
  const result = await generateLyriaSong({ model: 'lyria-3.5', prompt: 'piano', lyrics: '안녕', instrumental: false, outputPath: dir });
  assert.equal(result.providerId, 'interaction-1'); assert.equal(calls, 1);
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('unavailable', { status: 503 }); });
  await assert.rejects(generateLyriaSong({ model: 'lyria-3.5', prompt: 'piano', outputPath: dir })); assert.equal(calls, 2);
});
test('Lyria 4 supports WAV output, inline instrumental reference, multi-turn edits, interleaved lyrics and zero-charge block classification', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyria4-')); const old = config.geminiApiKey;
  config.geminiApiKey = 'mock-key'; t.after(() => { config.geminiApiKey = old; fs.rmSync(dir, { recursive: true, force: true }); });
  const refPath = path.join(dir, 'ref.wav');
  fs.writeFileSync(refPath, wavBytes(3.5));
  const shortRef = path.join(dir, 'short.wav');
  fs.writeFileSync(shortRef, wavBytes(1.0));

  // Short reference (<3s) fails pre_dispatch with terminal:true before any network call.
  await assert.rejects(
    generateLyriaSong({ prompt: 'groove', refAudioPath: shortRef, outputPath: dir }),
    err => err instanceof LyriaSongError && err.terminal === true && err.phase === 'pre_dispatch' && /duration/.test(err.message),
  );

  // Turn 1: WAV + inline instrumental reference + interleaved text steps preserved.
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(String(typeof url === 'string' ? url : url.url), /\/v1beta\/interactions/);
    const body = JSON.parse(options?.body ?? await url.text());
    bodies.push(body);
    return new Response(JSON.stringify({
      id: `int-${bodies.length}`,
      output_text: 'verse B',
      steps: [{
        type: 'model_output',
        content: [
          { type: 'text', text: 'verse A' },
          { type: 'audio', mime_type: 'audio/wav', data: wavBytes(0.1).toString('base64') },
          { type: 'text', text: 'verse B' },
        ],
      }],
    }), { headers: { 'content-type': 'application/json' } });
  });
  const turn1 = await generateLyriaSong({ prompt: 'lo-fi jazz', refAudioPath: refPath, responseFormat: 'wav', outputPath: dir });
  assert.equal(turn1.model, 'lyria-4');
  assert.equal(turn1.providerId, 'int-1');
  assert.equal(turn1.refTransport, 'inline');
  assert.ok(turn1.audioPath.endsWith('music.wav'));
  assert.equal(turn1.lyrics, 'verse A\nverse B');
  assert.equal(bodies[0].store, true);
  assert.deepEqual(bodies[0].response_format, { type: 'audio', mime_type: 'audio/wav' });
  assert.equal(Array.isArray(bodies[0].input), true);
  assert.equal(bodies[0].input[1].mime_type, 'audio/wav');

  // Turn 2: Multi-turn edit preserves vocal state (no forced "Instrumental only") and includes replacement lyrics.
  const turn2 = await generateLyriaSong({
    prompt: 'rewrite verse 2', previousInteractionId: turn1.providerId, lyrics: '새로운 2절', responseFormat: 'wav', outputPath: dir, filename: 'edit.wav',
  });
  assert.equal(turn2.providerId, 'int-2');
  assert.equal(bodies[1].previous_interaction_id, 'int-1');
  assert.doesNotMatch(bodies[1].input, /Instrumental only/);
  assert.match(bodies[1].input, /Lyrics:\n새로운 2절/);

  // Error classification: only documented zero-charge block codes on HTTP 400 are terminal.
  assert.equal(classifyLyriaError({ status: 400, error: { code: 'prohibited_content' } }, 'provider').terminal, true);
  assert.equal(classifyLyriaError({ status: 400, error: { code: 'INVALID_ARGUMENT' } }, 'provider').terminal, false);
  assert.equal(classifyLyriaError({ status: 503 }, 'provider').terminal, false);

  // Post-response parse failure preserves providerId for reconciliation.
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    id: 'billed-bad-mime',
    steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/ogg', data: Buffer.from('x').toString('base64') }] }],
  }), { headers: { 'content-type': 'application/json' } }));
  await assert.rejects(
    generateLyriaSong({ prompt: 'piano', outputPath: dir }),
    err => err instanceof LyriaSongError && err.providerId === 'billed-bad-mime' && err.terminal === false && err.phase === 'post_response',
  );
});
