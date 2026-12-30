/** ElevenLabs v4 schema, payload and mocked provider contracts. No paid network calls. */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { config } from '../dist/config.js';
import { createElevenLabsDictionary, elevenLabsDialogueSchema, elevenLabsDialogueRequestBody, elevenLabsGenerateSchema, generateElevenLabsDialogue, generateElevenLabsSpeech, wavDurationSeconds, ELEVENLABS_SFX_MODEL, elevenLabsSfxSchema, generateElevenLabsSoundEffect, soundEffectRequestBody } from '../dist/elevenlabs-client.js';
import { pcmToWav } from '../dist/media-utils.js';

config.elevenLabsApiKey = 'test-key-never-sent';
const VOICE = '21m00Tcm4TlvDq8ikWAM';

describe('ElevenLabs generate schema — guards that run before the paid call', () => {
  it('voiceId is required and must be a path-safe identifier', () => {
    assert.equal(elevenLabsGenerateSchema.safeParse({ text: 'x' }).success, false, 'no default voice');
    for (const bad of ['bad/../id', 'a b', 'id?x=1', '']) {
      assert.equal(elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: bad }).success, false, `accepted "${bad}"`);
    }
    assert.ok(elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: 'eLDc7xhWxG2FElT3kUTj' }).success);
  });

  it('the filename extension has to match the format — a mislabeled file is misread by the builder', () => {
    const mp3Name = elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: VOICE, filename: 'c1.mp3' });
    assert.equal(mp3Name.success, false);
    assert.deepEqual(mp3Name.error.issues[0].path, ['filename']);
    assert.ok(elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: VOICE, filename: 'c1.mp3', outputFormat: 'mp3_44100_128' }).success);
    assert.equal(elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: VOICE, filename: 'c1.wav', outputFormat: 'mp3_44100_128' }).success, false);
    assert.equal(elevenLabsGenerateSchema.safeParse({ text: 'x', voiceId: VOICE, filename: '../c1.wav' }).success, false, 'traversal');
  });

});

describe('wavDurationSeconds', () => {
  it('walks past a LIST chunk before data — the vendor WAV carries one (measured)', () => {
    const plain = pcmToWav(Buffer.alloc(48_000), 24_000, 1); // 1s
    const list = Buffer.alloc(8 + 26);
    list.write('LIST', 0);
    list.writeUInt32LE(26, 4);
    list.write('INFOISFT', 8);
    // splice LIST between the fmt chunk (ends at byte 36) and the data chunk
    const withList = Buffer.concat([plain.subarray(0, 36), list, plain.subarray(36)]);
    withList.writeUInt32LE(withList.length - 8, 4);
    assert.equal(wavDurationSeconds(withList), 1);
  });

});

/**
 * Sound effects — POST /v1/sound-generation. The endpoint's output_format enum has no wav_*
 * entry (docs, read 2026-09-16), so the lane asks for PCM and wraps it itself; what is pinned
 * here is the request mapping and the pre-call guards.
 */
describe('ElevenLabs sound effects (sfx_elevenlabs_generate)', () => {
  it('the vendor body carries the model and only the fields that were asked for', () => {
    assert.deepEqual(soundEffectRequestBody(elevenLabsSfxSchema.parse({ text: 'x' })), {
      text: 'x',
      model_id: ELEVENLABS_SFX_MODEL,
    });
    assert.deepEqual(
      soundEffectRequestBody(elevenLabsSfxSchema.parse({ text: 'room tone', durationSeconds: 12, promptInfluence: 0.7, loop: true })),
      { text: 'room tone', model_id: 'eleven_text_to_sound_v2', duration_seconds: 12, prompt_influence: 0.7, loop: true },
    );
  });

});

/** Mocked provider boundary: paid calls are replaced with deterministic responses. */
describe('ElevenLabs provider boundary (mocked fetch)', () => {
  const VOICE = 'test_voice';

  const alignment = { characters: ['안', '녕'], character_start_times_seconds: [0, 0.1], character_end_times_seconds: [0.1, 0.2] };
  const segments = [{ voice_id: VOICE, start_time_seconds: 0, end_time_seconds: 0.2, character_start_index: 0, character_end_index: 2, dialogue_input_index: 0 }];

  function audioResponse(timestamps = false) {
    const wav = pcmToWav(Buffer.alloc(24_000 * 2), 24_000, 1);
    return timestamps
      ? new Response(JSON.stringify({ audio_base64: wav.toString('base64'), alignment, normalized_alignment: alignment, voice_segments: segments }), { headers: { 'content-type': 'application/json', 'character-cost': '2', 'request-id': 'mock-v4' } })
      : new Response(wav, { headers: { 'content-type': 'audio/wav', 'character-cost': '2' } });
  }

  it('v4 payload uses dialogue settings and preserves inline audio directions', () => {
    const request = elevenLabsDialogueSchema.parse({ inputs: [{ text: '[whispers] 안녕.', voiceId: VOICE }], stability: 0.4, similarity: 0.8, speed: 1, previousText: '앞말', nextText: '뒷말', seed: 42, languageCode: 'ko', pronunciationDictionaryLocators: [{ pronunciationDictionaryId: 'dict', versionId: 'v1' }] });
    assert.deepEqual(elevenLabsDialogueRequestBody(request), {
      inputs: [{ text: '[whispers] 안녕.', voice_id: VOICE }], model_id: 'eleven_v4', settings: { stability: 0.4, similarity: 0.8 },
      previous_text: '앞말', future_text: '뒷말', seed: 42, language_code: 'ko', pronunciation_dictionary_locators: [{ pronunciation_dictionary_id: 'dict', version_id: 'v1' }],
    });
    const legacy = elevenLabsDialogueSchema.parse({ inputs: [{ text: '안녕.', voiceId: VOICE }], similarityBoost: 0.6 });
    assert.deepEqual(elevenLabsDialogueRequestBody(legacy).settings, { similarity: 0.6 });
  });

  it('single-voice synthesis calls v4 dialogue and keeps timestamp/voice provenance', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-v4-'));
    const savedFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: new URL(url), body: JSON.parse(init.body) });
      return audioResponse(true);
    };
    try {
      const result = await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: '[whispers] 안녕', voiceId: VOICE, timestamps: true, outputPath: dir, filename: 'acted.wav', similarity: 0.85, speed: 1 }));
      assert.equal(result.success, true, result.error);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url.pathname, '/v1/text-to-dialogue/with-timestamps');
      assert.equal(calls[0].url.searchParams.get('output_format'), 'wav_24000');
      assert.deepEqual(calls[0].body, { inputs: [{ text: '[whispers] 안녕', voice_id: VOICE }], model_id: 'eleven_v4', settings: { similarity: 0.85 } });
      assert.equal(result.model, 'eleven_v4');
      assert.equal(result.durationSeconds, 1);
      assert.equal(result.characterCost, 2);
      assert.equal(result.voiceSegments, 1);
      const sidecar = JSON.parse(readFileSync(result.alignmentPath, 'utf8'));
      assert.deepEqual(sidecar.alignment, alignment);
      assert.deepEqual(sidecar.voice_segments, segments);
      assert.equal(sidecar.voice_id, VOICE);
      assert.equal(sidecar.text, '[whispers] 안녕');
      assert.deepEqual(sidecar.request, calls[0].body);
    } finally {
      globalThis.fetch = savedFetch;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('direct adapter calls reject old models and unsupported controls before fetch', async () => {
    const savedFetch = globalThis.fetch;
    let count = 0;
    globalThis.fetch = async () => { count++; throw new Error('unexpected fetch'); };
    try {
      for (const extra of [{ model: 'eleven_v3' }, { model: 'eleven_v4_turbo' }, { speed: 1.2 }, { style: 0 }, { useSpeakerBoost: false }]) {
        const result = await generateElevenLabsSpeech({ text: '안녕', voiceId: VOICE, ...extra });
        assert.equal(result.success, false, JSON.stringify(extra));
      }
      assert.equal((await generateElevenLabsDialogue({ inputs: [{ text: '안녕', voiceId: VOICE }], model: 'eleven_v3' })).success, false);
      assert.equal(count, 0);
    } finally { globalThis.fetch = savedFetch; }
  });

  it('provider refusal returns an error without switching models or endpoints', async t => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-refusal-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const savedFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: new URL(url), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ detail: { status: 'model_not_found', message: 'Model unavailable' } }), { status: 400 });
    };
    try {
      const result = await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: '안녕', voiceId: VOICE, outputPath: dir }));
      assert.equal(result.success, false);
      assert.match(result.error, /eleven_v4/);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].body.model_id, 'eleven_v4');
      assert.equal(calls[0].url.pathname, '/v1/text-to-dialogue');
    } finally { globalThis.fetch = savedFetch; }
  });

  it('continuity and clone controls reach both routes in provider field names', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-v4-controls-'));
    const savedFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
      const parsedUrl = new URL(url);
      calls.push({ url: parsedUrl, body: JSON.parse(init.body) });
      return audioResponse(parsedUrl.pathname.endsWith('/with-timestamps'));
    };
    try {
      for (const timestamps of [false, true]) {
        const controls = { languageCode: 'yue', previousRequestIds: ['oldest', 'closest'], nextRequestIds: ['following', 'latest'], usePvcAsIvc: false, enableLogging: true, timestamps, outputPath: dir, filename: `take-${timestamps}.wav` };
        const result = timestamps
          ? await generateElevenLabsDialogue(elevenLabsDialogueSchema.parse({ inputs: [{ text: '/həˈloʊ/', voiceId: VOICE }, { text: 'hello', voiceId: 'other-voice' }], ...controls }))
          : await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: '/həˈloʊ/', voiceId: VOICE, ...controls }));
        assert.equal(result.success, true, result.error);
        const { url, body } = calls.at(-1);
        assert.equal(url.searchParams.get('enable_logging'), 'true');
        assert.deepEqual(body.previous_request_ids, ['oldest', 'closest']);
        assert.deepEqual(body.next_request_ids, ['following', 'latest']);
        assert.equal(body.use_pvc_as_ivc, false);
        assert.equal(body.language_code, 'yue');
        assert.equal(body.enable_logging, undefined);
        assert.equal(body.output_format, undefined);
        assert.equal(body.inputs[0].text, '/həˈloʊ/');
        if (timestamps) {
          const sidecar = JSON.parse(readFileSync(result.alignmentPath, 'utf8'));
          assert.deepEqual(sidecar.request, body);
          assert.equal(sidecar.requestId, 'mock-v4');
          assert.equal(sidecar.characterCost, 2);
          assert.equal(sidecar.enable_logging, true);
          assert.equal(sidecar.output_format, 'wav_24000');
          assert.deepEqual(sidecar.normalized_alignment, alignment);
        }
      }
      for (const timestamps of [false, true]) {
        const result = await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: 'hi', voiceId: VOICE, enableLogging: false, usePvcAsIvc: true, timestamps, outputPath: dir, filename: `private-${timestamps}.wav` }));
        assert.equal(result.success, true, result.error);
        assert.equal(calls.at(-1).url.searchParams.get('enable_logging'), 'false');
        assert.equal(calls.at(-1).body.use_pvc_as_ivc, true);
        if (timestamps) assert.equal(JSON.parse(readFileSync(result.alignmentPath, 'utf8')).enable_logging, false);
      }
      const result = await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: 'hi', voiceId: VOICE, outputPath: dir, filename: 'defaults.wav' }));
      assert.equal(result.success, true);
      assert.equal(calls.at(-1).url.searchParams.has('enable_logging'), false);
      for (const key of ['previous_request_ids', 'next_request_ids', 'use_pvc_as_ivc']) assert.equal(Object.hasOwn(calls.at(-1).body, key), false);
      assert.equal(calls.length, 5, 'no hidden chunking, audition or fallback requests');
    } finally {
      globalThis.fetch = savedFetch;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('preserves SFX WAV headers and stereo PCM duration without using the mono speech wrapper', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-sfx-channels-'));
    const savedFetch = globalThis.fetch, savedKey = config.elevenLabsApiKey;
    const pcm = Buffer.alloc(24_000 * 2 * 2 * 3);
    const wav = pcmToWav(pcm, 24_000, 2);
    config.elevenLabsApiKey = 'test-key';
    try {
      for (const format of ['pcm_24000', 'wav_24000']) {
        globalThis.fetch = async () => new Response(format.startsWith('wav') ? wav : pcm);
        const result = await generateElevenLabsSoundEffect(elevenLabsSfxSchema.parse({ text: 'paper', durationSeconds: 3, outputFormat: format, outputPath: dir, filename: format + '.wav' }));
        assert.equal(result.success, true);
        const bytes = readFileSync(result.audioPath);
        assert.deepEqual(bytes, wav);
        assert.equal(bytes.readUInt16LE(22), 2);
        assert.equal(result.durationSeconds, 3);
      }
      globalThis.fetch = async () => new Response(pcm);
      const invalid = await generateElevenLabsSoundEffect(elevenLabsSfxSchema.parse({ text: 'paper', outputFormat: 'wav_24000', outputPath: dir, filename: 'invalid.wav' }));
      assert.equal(invalid.success, false);
    } finally {
      globalThis.fetch = savedFetch;
      config.elevenLabsApiKey = savedKey;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a paid sound effect and a dictionary POST are submitted once, even on a 5xx', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-once-'));
    const savedFetch = globalThis.fetch, savedKey = config.elevenLabsApiKey;
    let calls = 0;
    config.elevenLabsApiKey = 'test-key';
    globalThis.fetch = async () => { calls++; return new Response('busy', { status: 503 }); };
    try {
      const sfx = await generateElevenLabsSoundEffect(elevenLabsSfxSchema.parse({ text: 'whoosh', outputPath: dir }));
      assert.equal(sfx.success, false);
      assert.equal(calls, 1);
      await assert.rejects(createElevenLabsDictionary({ name: 'test', rules: [{ stringToReplace: 'a', alias: 'b' }] }));
      assert.equal(calls, 2);
    } finally {
      globalThis.fetch = savedFetch;
      config.elevenLabsApiKey = savedKey;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('dictionary and v4 context reach the real HTTP serialization without a speed control', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'eleven-v4-dict-'));
    const savedFetch = globalThis.fetch;
    const requests = [];
    globalThis.fetch = async (url, init) => {
      requests.push({ url: String(url), body: JSON.parse(init.body) });
      return String(url).includes('add-from-rules') ? new Response(JSON.stringify({ id: 'dict', version_id: 'v1' })) : new Response(pcmToWav(Buffer.alloc(48000), 24000, 1));
    };
    try {
      const dict = await createElevenLabsDictionary({ name: 'test', rules: [{ stringToReplace: '어을우동', alias: '어으루동' }] });
      const result = await generateElevenLabsSpeech(elevenLabsGenerateSchema.parse({ text: '어을우동', voiceId: 'voice', outputPath: dir, filename: 'out.wav', seed: 210836, speed: 1, previousText: '앞 문장', nextText: '뒷 문장', pronunciationDictionaryLocators: [dict] }));
      assert.equal(result.success, true, result.error);
      const [d, r] = requests;
      assert.deepEqual(d.body.rules, [{ type: 'alias', string_to_replace: '어을우동', alias: '어으루동' }]);
      assert.equal(r.body.inputs[0].text, '어을우동'); assert.equal(r.body.model_id, 'eleven_v4'); assert.equal(r.body.seed, 210836); assert.equal(r.body.voice_settings?.speed, undefined); assert.equal(r.body.previous_text, '앞 문장'); assert.equal(r.body.future_text, '뒷 문장');
      assert.deepEqual(r.body.pronunciation_dictionary_locators, [{ pronunciation_dictionary_id: 'dict', version_id: 'v1' }]);
    } finally {
      globalThis.fetch = savedFetch;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

it('shares a paid channel asset once and preserves uncertain submissions across retries', async () => {
  const dir=mkdtempSync(path.join(tmpdir(),'sfx-reuse-')),savedFetch=globalThis.fetch,savedKey=config.elevenLabsApiKey;
  const request=elevenLabsSfxSchema.parse({text:'falling pluck',outputPath:path.join(dir,'assets/audio/sfx'),filename:'bend.wav',outputFormat:'wav_24000'});
  let calls=0;
  config.elevenLabsApiKey='test-key';
  try {
    globalThis.fetch=async()=>{calls++;return new Response(pcmToWav(Buffer.alloc(48000),24000,1));};
    const results=await Promise.all([generateElevenLabsSoundEffect(request),generateElevenLabsSoundEffect(request)]);
    assert.equal(calls,1);assert.equal(results.filter(r=>r.success).length,1);
    assert.equal((await generateElevenLabsSoundEffect(request)).reused,true);assert.equal(calls,1);
    assert.equal((await generateElevenLabsSoundEffect({...request,text:'different'})).success,false);
    globalThis.fetch=async()=>{calls++;throw new Error('connection interrupted');};
    const lost={...request,filename:'lost.wav'};
    assert.equal((await generateElevenLabsSoundEffect(lost)).submitted,true);
    assert.equal((await generateElevenLabsSoundEffect(lost)).submitted,false);
    assert.equal(calls,2);
    writeFileSync(path.join(request.outputPath,'incomplete.wav'),'unverified bytes');
    const incomplete=await generateElevenLabsSoundEffect({...request,filename:'incomplete.wav'});
    assert.match(incomplete.error,/Incomplete catalog asset/);
    assert.equal(incomplete.submitted,false);assert.equal(calls,2);
  } finally {globalThis.fetch=savedFetch;config.elevenLabsApiKey=savedKey;rmSync(dir,{recursive:true,force:true});}
});
