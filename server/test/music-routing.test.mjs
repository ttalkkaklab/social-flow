import { setupProject } from './workflow-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { planMusic, executeMusic, musicStatus, resumeMusic } from '../dist/music-routing.js';
import { config } from '../dist/config.js';
// Suno polls every 15 s; run that clock forward instead of waiting (astra-video-client.test.mjs).
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms = 0, ...args) => realSetTimeout(fn, ms < 1_000 ? ms : 0, ...args);
function fixture(t, auth = { reference: 'test allocation', maxUsd: 1, maxConcurrent: 1, maxAttempts: 3 }, music = { engine: 'elevenlabs', model: 'music_v2_5' }) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'music-route-')));
  setupProject(dir, { music });
  fs.mkdirSync(path.join(dir, 'storyboard'));
  const board = { modelSettings: { models: { music } }, musicAuthorization: auth };
  const write = () => fs.writeFileSync(path.join(dir, 'storyboard/scenes.js'), 'window.PRODUCTION=' + JSON.stringify(board)); write();
  const old = config.elevenLabsApiKey, oldSuno = config.sunoApiKey; config.elevenLabsApiKey = 'test-only'; config.sunoApiKey = 'test-only';
  t.after(() => { config.elevenLabsApiKey = old; config.sunoApiKey = oldSuno; fs.rmSync(dir, { recursive: true, force: true }); });
  const plan = (requestId = 'base-1', args = {}, extra = {}) => planMusic({ directory: dir, assetId: 'base', requestId, reserveUsd: 0.4, args: { prompt: 'soft piano', forceInstrumental: true, ...args }, ...extra });
  return { dir, board, write, plan, run: (p, dispatch) => executeMusic({ directory: dir, planId: p.id }, dispatch) };
}
function wav() {
  const data = Buffer.alloc(44 + 1600); data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(16000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(1600, 40);
  return data;
}

test('unknown submission retains budget and concurrency; reconciliation does not resubmit', async t => {
  const f = fixture(t), p = f.plan(); let calls = 0;
  await assert.rejects(f.run(p, async () => { calls++; throw new Error('timeout'); }), /timeout/);
  assert.equal(musicStatus({ directory: f.dir, requestId: p.requestId }).status, 'submission_unknown');
  await assert.rejects(f.run(p, async () => assert.fail()), /request_pending/);
  await assert.rejects(f.run(f.plan('next'), async () => assert.fail()), /concurrency_limit/);
  assert.throws(() => musicStatus({ directory: f.dir, requestId: p.requestId, action: 'reconcile' }), /requires_billing/);
  const job = musicStatus({ directory: f.dir, requestId: p.requestId, action: 'reconcile', spentUsd: 0.8, evidence: 'Provider terminal; invoice verified' });
  assert.equal(job.status, 'failed'); assert.equal(calls, 1);
  await assert.rejects(f.run(f.plan('next'), async () => assert.fail()), /budget_exceeded/);
});
test('resume finishes an interrupted Suno request from its task ID without resubmitting', async t => {
  const f = fixture(t, undefined, { engine: 'suno-api', model: 'V6' });
  const p = planMusic({ directory: f.dir, assetId: 'base', requestId: 'suno-1', reserveUsd: 0.4, args: { style: 'calm piano', instrumental: true, pickTrack: 1 } });
  await assert.rejects(f.run(p, async () => ({ isError: true, content: [{ type: 'text', text: 'poll lost' }], musicReceipt: { requestId: 'task-1' } })));
  assert.equal(musicStatus({ directory: f.dir, requestId: 'suno-1' }).status, 'submission_unknown');
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(String(url)); assert.equal(options?.method, undefined);
    if (String(url).includes('record-info')) return Response.json({ code: 200, data: { status: 'SUCCESS', response: { sunoData: [{ id: 'a', audioUrl: 'https://cdn.test/a.mp3' }, { id: 'b', audioUrl: 'https://cdn.test/b.mp3' }] } } });
    return new Response(wav());
  });
  const result = await resumeMusic({ directory: f.dir, requestId: 'suno-1', action: 'resume' });
  assert.equal(result.musicReceipt.output.channels, 2);
  assert.ok(urls[0].includes('taskId=task-1')); assert.ok(urls.every(u => !u.endsWith('/api/v1/generate')));
  assert.equal(musicStatus({ directory: f.dir, requestId: 'suno-1' }).status, 'completed');
  await assert.rejects(resumeMusic({ directory: f.dir, requestId: 'suno-1', action: 'resume' }), /resume_requires/);
});

test('public music tools prepare Lyria briefs and refuse direct or mismatched generation', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const f = fixture(t);
  const pending = JSON.parse((await ROUTES.music_plan({directory:path.dirname(f.dir),scope:'standalone',assetId:'pulse',requestId:'pulse-1',args:{prompt:'Two low notes closing in'}})).content[0].text);
  const options = (await ROUTES.music_list_options({})).content[0].text;
  assert.match(options,/Google Lyria/);
  assert.match(options,/music_execute/);
  assert.deepEqual([pending.engine,pending.model,pending.planId], ['lyria','lyria-4',undefined]);
  assert.equal(pending.status,'pending');
  assert.equal(pending.prompt,'Two low notes closing in');
  const shots=[{id:'s0001',scene:1,duration:4,shot:{feel:'apprehension',info:'viewer first'},narration:[{tts:'Where is the letter?'},{tts:'No!',speaker:'A'}]},
    {id:'s0002',scene:2,duration:4,shot:{feel:'relief',info:'shared'}}];
  const music={king:{identity:{roles:['leitmotif','ostinato'],motifSubject:'secret king'},direction:{style:'Brass chamber thriller',instruments:'Low brass',tempo:'58 BPM'}},
    $timeline:[{id:'across',cue:'king',perspective:'child',audienceChange:'recognition',start:{shotId:'s0001',atSeconds:1},end:{shotId:'s0002',atSeconds:'end'}}]};
  const save=()=>fs.writeFileSync(path.join(f.dir,'storyboard/scenes.js'),'window.SCENES='+JSON.stringify(shots)+';window.MUSIC='+JSON.stringify(music));
  save();
  const turns=[{spanId:'across',shotId:'s0002',atSeconds:1,action:'Stop the pulse'}];
  const plan=extra=>ROUTES.music_plan({directory:f.dir,assetId:'king',requestId:'k',turns,...extra}).then(r=>JSON.parse(r.content[0].text));
  const first=await plan({});
  assert.equal(first.status,'preview');
  assert.equal(first.prompt,undefined);
  const ready=await plan({confirm:first.review});
  assert.equal(ready.status,'ready');
  const quoted = await plan({reserveUsd:0.10});
  await assert.rejects(plan({reserveUsd:0.10,confirm:quoted.review}), /music_selection_mismatch/);
  assert.match(ready.prompt,/around 4 s into this passage, Stop the pulse/);
  assert.doesNotMatch(ready.prompt,/secret king|letter|apprehension/);
  assert.equal((await plan({args:{prompt:'sing'}})).status,'blocked');
  assert.equal((await plan({assetId:'typo',scope:'standalone',args:{prompt:'sing'}})).status,'blocked');
  assert.equal((await plan({turns:[{...turns[0],action:'Where is the letter?'}]})).status,'blocked');
  shots[0].shot.info='shared';
  save();
  assert.equal((await plan({confirm:first.review})).reason,'stale_review');
  const cue = id => ROUTES.music_plan({directory:f.dir,assetId:id,requestId:id+'-1'}).then(r => JSON.parse(r.content[0].text));
  // A planned audience effect is found by its sound name: its brief is the description its plan recorded.
  fs.appendFileSync(path.join(f.dir,'storyboard/scenes.js'), ';window.SCENES=' + JSON.stringify([{id:'s0001',sound:{effects:[{id:'dot',sfx:'dot-hit',audience:{source:'ace'},description:'One low hit.'}]}}]));
  const hit = await cue('dot-hit');
  assert.deepEqual([hit.prompt, hit.audienceEffect], ['One low hit.', {shotId:'s0001',id:'dot',sfx:'dot-hit'}]);
  await assert.rejects(ROUTES.music_elevenlabs_generate({prompt:'pulse'}),/lyria_music_required/);
  const historical = f.plan();
  await assert.rejects(ROUTES.music_execute({directory:f.dir,planId:historical.id}),/lyria_music_required/);
  assert.equal(fs.existsSync(path.join(f.dir,'.work/music-routing/state.json')),false);
});

test('only a reviewed cue can create a Lyria 4 WAV plan, with a matching saved project and quote', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const f = fixture(t, undefined, {engine:'lyria',model:'lyria-4'});
  const shots = [{id:'s0001',scene:1,duration:5,shot:{feel:'relief',info:'shared'}}];
  const score = {hush:{identity:{roles:['underscore']},direction:{style:'Intimate chamber nocturne',instruments:'Soft felt piano',tempo:'76 BPM'}},
    $timeline:[{id:'one',cue:'hush',perspective:'shared',audienceChange:'relief',start:{shotId:'s0001',atSeconds:0},end:{shotId:'s0001',atSeconds:'end'}}]};
  fs.appendFileSync(path.join(f.dir,'storyboard/scenes.js'), ';window.SCENES='+JSON.stringify(shots)+';window.MUSIC='+JSON.stringify(score));
  const plan = extra => ROUTES.music_plan({directory:f.dir,assetId:'hush',requestId:'take1',scope:'storyboard',reserveUsd:0.10,
    turns:[{spanId:'one',shotId:'s0001',atSeconds:1,action:'Hold the last note',use:'statement'}],...extra}).then(r=>JSON.parse(r.content[0].text));
  const preview = await plan({});
  assert.equal(preview.status,'preview');
  assert.equal(preview.planId,undefined);
  assert.equal((await plan({reserveUsd:0.20,confirm:preview.review})).reason,'stale_review');
  const ready = await plan({confirm:preview.review});
  assert.equal(ready.status,'ready');
  const stored=JSON.parse(fs.readFileSync(path.join(f.dir,'.work/music-routing/plans',ready.planId+'.json')));
  assert.deepEqual(stored.selection,{engine:'lyria',model:'lyria-4'});
  assert.deepEqual([stored.tool,stored.args.prompt,stored.args.instrumental,stored.args.responseFormat],['music_generate_song',preview.preview,true,'wav']);
  assert.equal(stored.quote.reserveUsd,0.10);
  assert.equal(fs.existsSync(path.join(f.dir,'.work/music-routing/state.json')),false);
  const oldKey=config.geminiApiKey;
  config.geminiApiKey='test-only';
  t.after(()=>{config.geminiApiKey=oldKey;});
  let calls=0;
  const boardFile = path.join(f.dir,'storyboard/scenes.js');
  const reviewed = fs.readFileSync(boardFile,'utf8');
  f.write(); // The editor removed the cue before execution.
  await assert.rejects(executeMusic({directory:f.dir,planId:ready.planId}, async () => { calls++; }, true), /music_plan_stale/);
  assert.equal(calls,0);
  assert.equal(fs.existsSync(path.join(f.dir,'.work/music-routing/state.json')),false);
  fs.writeFileSync(boardFile,reviewed);
  await executeMusic({directory:f.dir,planId:ready.planId}, async (name,args)=>{
    calls++;
    fs.mkdirSync(args.outputPath,{recursive:true});
    fs.writeFileSync(path.join(args.outputPath,args.filename),wav());
    return {content:[],musicReceipt:{requestId:'interaction-test'}};
  }, true);
  f.write(); // A later edit must not block recovery of the completed receipt.
  const cached=await ROUTES.music_execute({directory:f.dir,planId:ready.planId});
  assert.equal(cached.musicReceipt.requestId,'interaction-test');
  assert.equal(calls,1);
});

test('a storyboard score is timed by the joined film, and a sung cue hands its words over beside the brief', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const f = fixture(t), board = path.join(f.dir, 'storyboard'), join = fileURLToPath(new URL('../../skills/join-cut-videos/references/join-takes.mjs', import.meta.url));
  // Two takes, 1 s and 2 s long, on cards planned at 4 s each. Only the second shot is scored.
  const shots = [1, 2].map(i => ({ id: 's000' + i, type: 'shot', scene: i, duration: 4, visual: { clip: `t${i}.mp4` }, sound: { audioSource: 'video' } }));
  const music = { song: { identity: { roles: ['feature'] }, direction: { style: '1970s Seoul trot ballad', vocal: 'A tired woman, close and dry' }, lyrics: '비가 와요\n문을 열어요' },
    $timeline: [{ id: 'walk', cue: 'song', perspective: 'viewer', audienceChange: 'loss', start: { shotId: 's0002', atSeconds: 0 }, end: { shotId: 's0002', atSeconds: 1.5 } }] };
  const save = () => fs.writeFileSync(path.join(board, 'scenes.js'), 'window.STRUCTURE=' + JSON.stringify({ sequences: [{ scenes: [1, 2] }], scenes: [{ no: 1 }, { no: 2 }] }) + ';window.SCENES=' + JSON.stringify(shots) + ';window.MUSIC=' + JSON.stringify(music));
  save();
  for (const i of [1, 2]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=64x96:rate=24:duration=${i}`, '-f', 'lavfi', '-i', `sine=${i * 200}:duration=${i}`, '-pix_fmt', 'yuv420p', path.join(board, `t${i}.mp4`)]);
  const tool = (...args) => assert.equal(spawnSync(process.execPath, [join, ...args], { encoding: 'utf8' }).status, 0, args[0]);
  const list = path.join(f.dir, 'output/film.json');
  fs.mkdirSync(path.join(f.dir, 'output'));
  tool('draft', f.dir, list, '1-2'); tool('render', list, path.join(f.dir, 'output/film.mp4'));
  const shorter = JSON.parse(fs.readFileSync(list, 'utf8')); shorter.cuts[1].out = 36;                     // the same takes, the second one cut at 1.5 s
  fs.writeFileSync(path.join(f.dir, 'output/short.json'), JSON.stringify(shorter)); tool('render', path.join(f.dir, 'output/short.json'), path.join(f.dir, 'output/short.mp4'));
  const plan = extra => ROUTES.music_plan({ directory: f.dir, assetId: 'song', requestId: 'song-1', ...extra }).then(r => JSON.parse(r.content[0].text));

  const cards = await plan({});
  assert.deepEqual([cards.status, cards.clock.source, cards.clock.receipts, cards.instrumental, cards.lyrics], ['preview', 'board cards', ['output/film.receipt.json', 'output/short.receipt.json'], false, music.song.lyrics]);
  const film = 'output/film.receipt.json', first = await plan({ film });
  assert.deepEqual([first.status, first.clock.source, first.clock.seconds, first.lengths], ['preview', 'joined film', 3, { passages: [{ span: 'walk', use: 'statement', seconds: 1.5 }], minimumSeconds: 1.5 }]);
  const ready = await plan({ film, confirm: first.review });
  // The idiom opens the brief, and the words travel beside it.
  assert.match(ready.prompt, /^1970s Seoul trot ballad\. .*Sung: A tired woman, close and dry\. The words are supplied as lyrics\.$/);
  assert.doesNotMatch(ready.prompt, /^Feature:|full dynamic arc/);
  assert.deepEqual([ready.status, ready.lyrics, ready.instrumental], ['ready', music.song.lyrics, false]);
  music.song.lyrics += '!';
  save();
  assert.equal((await plan({ film, confirm: first.review })).reason, 'stale_review');
  music.song.lyrics = first.lyrics;
  save();
  assert.equal((await plan({ film, args: { lyrics: 'other words' } })).reason, 'edit_direction');
  assert.equal((await plan({ film, args: { seconds: 1 } })).reason, 'seconds_short');
  // The review of one cut does not pass for another, and a receipt that is not this episode's film is refused.
  assert.equal((await plan({ film: 'output/short.receipt.json', confirm: first.review })).reason, 'stale_review');
  assert.equal((await plan({ film: 'output/film.json' })).reason, 'film_refused');
  music.$timeline[0].end.atSeconds = 2.5; save();                                                      // inside the 4 s card, past the 2 s take
  assert.equal((await plan({})).status, 'preview');
  assert.equal((await plan({ film })).reason, 'anchor_outside_film');
});

test('storyboard planning requires direction.style for non-stingers and avoids flat boilerplate or duplicate speech-room prose', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const f = fixture(t), board = path.join(f.dir, 'storyboard');
  const shots = [{ id: 's0001', scene: 1, duration: 4, narration: [{ tts: 'Listen closely.' }] }];
  const save = music => fs.writeFileSync(path.join(board, 'scenes.js'), 'window.SCENES=' + JSON.stringify(shots) + ';window.MUSIC=' + JSON.stringify(music));
  const plan = (assetId, turns = []) => ROUTES.music_plan({ directory: f.dir, assetId, requestId: assetId + '-1', turns }).then(r => JSON.parse(r.content[0].text));

  // Missing direction.style is blocked for non-stingers, but allowed for a standalone stinger.
  save({
    bed: { identity: { roles: ['underscore'] }, direction: { mood: 'Quiet', instruments: 'Felt piano' } },
    hit: { identity: { roles: ['stinger'] }, direction: { instruments: 'Dry woodblock' } },
    $timeline: [
      { id: 'a', cue: 'bed', start: { shotId: 's0001', atSeconds: 0 }, end: { shotId: 's0001', atSeconds: 2 } },
      { id: 'b', cue: 'hit', start: { shotId: 's0001', atSeconds: 2 }, end: { shotId: 's0001', atSeconds: 3 } },
    ],
  });
  assert.equal((await plan('bed')).reason, 'music_style_missing');
  assert.equal((await plan('hit')).status, 'preview');

  // Underscore drops flat-bed boilerplate and skips duplicate speechRoom when dialogueSpace is already set.
  save({
    jazz: { identity: { roles: ['underscore'] }, direction: { style: '1960s Tokyo jazz trio', instruments: 'Upright bass and brushed snare', dialogueSpace: 'Keep sax tacit during lines' } },
    $timeline: [{ id: 'a', cue: 'jazz', start: { shotId: 's0001', atSeconds: 0 }, end: { shotId: 's0001', atSeconds: 'end' } }],
  });
  const concise = await plan('jazz');
  assert.equal(concise.status, 'preview');
  assert.doesNotMatch(concise.preview, /dynamics even enough|Leave the vocal range clear/);
  assert.match(concise.preview, /^1960s Tokyo jazz trio\. .*Keep sax tacit during lines\./);
});
