import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatQueue, liveConfig, RATE, synthesize } from '../dist/live-character.js';
import { pcmToWav } from '../dist/media-utils.js';

test('chat deduplicates per platform, caps pending events and refuses malformed messages', () => {
  const q = new ChatQueue(),
    first = { source: 'youtube', id: '42', text: 'shade?' };
  assert.ok(q.add(first));
  assert.equal(q.add(first), false);
  assert.ok(q.add({ ...first, source: 'tiktok' }));
  assert.equal(q.add({ ...first, source: 'bogus' }), false);
  assert.equal(q.add({ ...first, id: 'huge', text: 'x'.repeat(501) }), false);
  for (let i = 0; i < 6; i++) assert.ok(q.add({ ...first, id: String(i) }));
  assert.equal(q.add({ ...first, id: 'overflow' }), false);
  assert.deepEqual(q.next(), first);
  assert.equal(q.next().source, 'tiktok');
});

test('speech accepts a complete 30-second utterance and rejects one extra sample before playback', async (t) => {
  const url = process.env.ASTRA_GENAI_SPEECH_URL;
  const key = process.env.ASTRA_GENAI_SPEECH_API_KEY;
  t.after(() => {
    if (url === undefined) delete process.env.ASTRA_GENAI_SPEECH_URL;
    else process.env.ASTRA_GENAI_SPEECH_URL = url;
    if (key === undefined) delete process.env.ASTRA_GENAI_SPEECH_API_KEY;
    else process.env.ASTRA_GENAI_SPEECH_API_KEY = key;
  });
  process.env.ASTRA_GENAI_SPEECH_URL = 'http://localhost.invalid';
  process.env.ASTRA_GENAI_SPEECH_API_KEY = 'test-only';
  let samples = RATE * 30;
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(pcmToWav(Buffer.alloc(samples * 2, 64), RATE, 1), {
        headers: { 'content-type': 'audio/wav' }
      })
  );
  const speaker = { model: 'test', voice: 'test' };
  assert.equal((await synthesize(speaker, 'boundary')).length, samples * 2);
  samples++;
  await assert.rejects(synthesize(speaker, 'over boundary'), /30-second/);
});
test('live config rejects offsets outside the canvas and path traversal in channel slug', () => {
  const cfg = {
    project: '/tmp',
    channel: 'test',
    character: 'actor',
    mouth: { x: 0.5, y: 0.45, width: 0.08, height: 0.04 },
    opening: 'Hello',
    chatModel: 'local'
  };
  assert.ok(liveConfig.safeParse(cfg).success);
  assert.ok(
    liveConfig.safeParse({ ...cfg, speechLanguage: 'ko', youtubeCredentialChannel: 'destination' }).success
  );
  assert.equal(liveConfig.safeParse({ ...cfg, youtubeCredentialChannel: '../other' }).success, false);
  assert.equal(liveConfig.safeParse({ ...cfg, speechLanguage: 'ko; override' }).success, false);
  assert.equal(liveConfig.safeParse({ ...cfg, channel: '../secrets' }).success, false);
  assert.equal(liveConfig.safeParse({ ...cfg, mouth: { ...cfg.mouth, x: 1.1 } }).success, false);
});

test('a paraphrase searches a bounded shortlist, a miss is learnable and a private answer is single-use', async t => {
  const { LiveAnswers } = await import('../dist/live-answers.js');
  const { planViewerReply } = await import('../dist/live-character.js');
  const { config } = await import('../dist/config.js');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const project = mkdtempSync(join(tmpdir(), 'viewer-plan-'));
  const key = config.astraGenaiApiKey;
  t.after(() => { config.astraGenaiApiKey = key; rmSync(project, { recursive: true, force: true }); });
  config.astraGenaiApiKey = 'fixture';
  const library = new LiveAnswers(Array.from({ length: 25 }, (_, i) => ({
    questions: ['What is in package ' + i + '?'], answer: 'Package ' + i + ' contains tea.'
  })), project, ['tea']);
  const knowledge = { passages: [{file:'source',text:'Brew tea at 70 degrees.'}], search: () => [{file:'source',text:'Brew tea at 70 degrees.'}] };
  const inputs = [];
  const outputs = ['package, contents', '[USE 1]', 'temperature', '[SAVE] Brew at 70 degrees.', 'SUPPORTED',
    'delivery', '[ONCE] Please check your order confirmation.', 'UNKNOWN', 'package', '[USE 999]', 'Please check the label.', 'UNKNOWN', 'temperature', '[SAVE] Brew at 90 degrees.'];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    inputs.push(JSON.parse(JSON.parse(init.body).messages.at(-1).content));
    return Response.json({choices:[{message:{content:outputs.shift()}}]});
  });
  const plan = text => planViewerReply({ character:'host', channel:'demo', chatModel:'local', reactions:[] },
    { language:'en', persona:'tea host' }, library, { text, speaker:'viewer' }, {}, true, new AbortController().signal, knowledge);
  const hotkey = await planViewerReply({ reactions: [{questions:['Sound check?'],answer:'Audible.'}] },
    {}, library, {text:'SOUND CHECK!'}, {}, true, new AbortController().signal);
  assert.equal(hotkey.text, 'Audible.');
  assert.equal(inputs.length, 0);
  library.remember('Which package contains tea?', 'A different product is packaged loose.', join(project, 'old.mp4'));
  const hit = await plan('Which package contains tea?');
  assert.equal(hit.text, inputs[1].answers[0].answer);
  assert.equal(hit.matched, true);
  assert.equal(inputs[1].answers.length, 8);
  assert.equal(inputs[0].answers, undefined);
  const miss = await plan('How hot should the water be?');
  assert.equal(miss.learn, true);
  assert.equal(library.exact('How hot should the water be?'), undefined);
  assert.equal((await plan('When will my order arrive?')).learn, false);
  assert.equal((await plan('What does this packet say?')).learn, false);
  assert.deepEqual(inputs.at(-1).knowledge, knowledge.passages);
  const unsupported = await plan('Should it be 90 degrees?');
  assert.equal(unsupported.learn, false);
  assert.doesNotMatch(unsupported.text, /90/);
  assert.deepEqual(outputs, []);
});

test('FAQ drafting checks the same source grounds before a body can enter preflight', async t => {
  const { draftExpectedAnswers } = await import('../dist/live-character.js');
  const { config } = await import('../dist/config.js');
  const key = config.astraGenaiApiKey;
  t.after(() => { config.astraGenaiApiKey = key; });
  config.astraGenaiApiKey = 'fixture';
  const passages = [{ file:'tea.txt', text:'Brew tea at 70 degrees.' }];
  const replies = [JSON.stringify([
    { question:'How hot?', answer:'Brew at 900 degrees.' },
    { question:'What colour?', answer:'This tea is blue.' },
    { question:'What temperature?', answer:'Brew at 70 degrees.' }
  ]), 'UNKNOWN', 'SUPPORTED'];
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices:[{message:{content:replies.shift()}}] }));
  const result = await draftExpectedAnswers({topic:'tea',chatModel:'local'}, {language:'en',persona:'host'},
    {passages,sample:()=>passages}, 3, [], new AbortController().signal);
  assert.deepEqual(result, [{questions:['What temperature?'],answer:'Brew at 70 degrees.'}]);
  assert.deepEqual(replies, []);
});

test('loadCharacter includes confirmed speech, preserves config.persona override of personality, and omits story spoilers', async t => {
  const { loadCharacter } = await import('../dist/live-character.js');
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const project = mkdtempSync(join(tmpdir(), 'live-persona-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  mkdirSync(join(project, '.social-flow'), { recursive: true });
  writeFileSync(join(project, '.social-flow/models.json'), JSON.stringify({ languages: { speech: 'ko' } }));
  const charDir = join(project, 'data/demo/assets/characters/host');
  mkdirSync(charDir, { recursive: true });
  writeFileSync(join(charDir, 'face.png'), 'png');
  writeFileSync(join(charDir, 'panels.json'), JSON.stringify({ panels: { face: { file: 'face.png' } } }));
  const identity = {
    character: {
      schemaVersion: 1,
      version: 1,
      identity: { role: { status: 'confirmed', value: 'late-night DJ' } },
      personality: { traits: { status: 'confirmed', value: ['calm', 'observant'] } },
      speech: {
        register: { status: 'confirmed', value: '친근한 반말' },
        avoid: { status: 'confirmed', value: ['과장된 감탄사'] }
      },
      story: { arc: { status: 'confirmed', value: 'EP.09 leaves the station secretly' } }
    },
    tts: null
  };
  writeFileSync(join(charDir, 'identity.md'), '# Host\n\n```json\n' + JSON.stringify(identity) + '\n```\n');

  const base = { project, channel: 'demo', character: 'host', panel: 'face', opening: '안녕', chatModel: 'local', idleVideos: [], hostLines: [], reactions: [], maxConcurrentVideos: 3, tiktokChat: 'stdin' };
  const fromSheet = loadCharacter(base, 'standby');
  assert.match(fromSheet.persona, /친근한 반말/);
  assert.match(fromSheet.persona, /과장된 감탄사/);
  assert.match(fromSheet.persona, /observant/);
  assert.doesNotMatch(fromSheet.persona, /EP\.09/);

  const overridden = loadCharacter({ ...base, persona: 'special guest mood' }, 'standby');
  assert.match(overridden.persona, /친근한 반말/);
  assert.match(overridden.persona, /special guest mood/);
  assert.doesNotMatch(overridden.persona, /observant/);
  assert.doesNotMatch(overridden.persona, /EP\.09/);
});
