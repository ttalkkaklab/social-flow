import { setupProject } from './workflow-fixture.mjs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const refs = path.resolve(import.meta.dirname, '../../skills/produce/references');
const { timelineFindings, spottingReport, compileTimeline, resolveTimeline, renderTimeline } = require(path.join(refs, 'music-timeline.js'));
const shots = [0, 1, 2].map(i => ({ id: `s000${i + 1}`, type: 'points', duration: 99 }));
const rows = shots.map((_, i) => [String(i), String(i * 48), '48']);
const span = { id: 'reaction', cue: 'piano', start: { shotId: 's0001', atSeconds: 1.25 }, end: { shotId: 's0003', atSeconds: 1 } };
const music = extra => ({ piano: { prompt: 'sparse piano' }, $timeline: [{ ...span, ...extra }] });
const ff = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { maxBuffer: 8 * 1024 * 1024 });
const pcm = file => ff(['-i', file, '-ac', '1', '-f', 'f32le', '-']);
function rms(bytes, start, end) {
  let energy = 0;
  for (let i = Math.round(start * 48000); i < Math.round(end * 48000); i++) energy += bytes.readFloatLE(i * 4) ** 2;
  return Math.sqrt(energy / Math.round((end - start) * 48000));
}

test('anchors follow stable ids and actual frame counts; invalid plans do not resolve', () => {
  const plan = compileTimeline(music(), shots, () => '/cue.wav');
  assert.equal(resolveTimeline(plan, rows, 24, 6)[0].startSeconds, 1.25);
  assert.equal(resolveTimeline(plan, rows, 24, 6)[0].endSeconds, 5);
  const verified = compileTimeline(music(),shots,()=>'/cue.wav');
  verified.spans[0].auditionClock = shots.map(s=>({shotId:s.id,durationSeconds:2}));
  assert.equal(resolveTimeline(verified,rows,24,6)[0].durationSeconds,3.75);
  verified.spans[0].auditionClock[1].durationSeconds = 1.5;
  assert.throws(()=>resolveTimeline(verified,rows,24,6),/differs from the audition/);
  const reordered = [shots[2], shots[1], shots[0]];
  const reverse = compileTimeline(music(), reordered, () => '/cue.wav');
  assert.throws(() => resolveTimeline(reverse, rows, 24, 6), /Invalid span/);
  assert.throws(() => resolveTimeline(plan, rows.slice(0, 2), 24, 4), /missing/);
  assert.throws(() => resolveTimeline(plan, rows, 24, 7), /differs/);
  const badOffsets = compileTimeline(music({ start: { shotId: 's0001', atSeconds: 3 } }), shots, () => '/cue.wav');
  assert.throws(() => resolveTimeline(badOffsets, rows, 24, 6), /actual rendered duration/);
  const overlongGain = compileTimeline(music({ gain: [{ atSeconds: 0, gainDb: 0 }, { atSeconds: 5, gainDb: 1 }] }), shots, () => '/cue.wav');
  assert.throws(() => resolveTimeline(overlongGain, rows, 24, 6), /inside the shot/);
  for (const invalid of [null, {}, [null], [{ ...span, cue: '$mix' }], [{ ...span, id: '../bad' }], [{ ...span, start: { shotId: 'missing', atSeconds: 0 } }], [{ ...span, fadeOutSeconds: -1 }], [{ ...span, gain: [] }]])
    assert.ok(timelineFindings({ ...music(), $timeline: invalid }, shots).length, JSON.stringify(invalid));
  assert.ok(timelineFindings(music(), [{ ...shots[0], sound: { cue: 'piano' } }, ...shots.slice(1)]).length);
  assert.deepEqual(timelineFindings({ $timeline: [] }, shots), []);
});

test('real bed starts at source time zero inside a shot and keeps phase and gain across cuts', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-clock-'));
  try {
    const source = path.join(dir, 'cue.wav'), output = path.join(dir, 'bed.wav');
    ff(['-f', 'lavfi', '-i', 'sine=frequency=437.3:duration=8:sample_rate=48000', '-ac', '2', source]);
    const gain = [{ atSeconds: 0, gainDb: -12 }, { atSeconds: 3.75, gainDb: 0 }];
    const plan = compileTimeline(music({ gain, fadeOutSeconds: 0.2 }), shots, () => source);
    const report = renderTimeline(plan, rows, 24, 6, -30, output);
    const {passageMix} = require(path.join(refs,'music-timeline.js'));
    const windows=passageMix(plan,report,rows,source,output,[{narration:[{tts:'hello'}],sound:{audioSource:'video'}},{},{}]);
    assert.deepEqual(windows.map(w=>w.gainTime),[0,0.75,2.75]);
    assert.equal(windows[0].status,'composite_proxy');
    assert.equal(windows[1].differenceLu,undefined);
    const result = pcm(output), original = pcm(source);
    assert.equal(result.length, 6 * 48000 * 4);
    assert.equal(rms(result, 0, 1.25), 0, 'no default bed before the anchor');
    assert.equal(rms(result, 5, 6), 0, 'music ends independently of the final shot');
    assert.ok(rms(result, 1.3, 1.5) > 0.001);
    assert.ok(rms(result, 4.4, 4.6) > rms(result, 2.1, 2.3) * 1.8, 'one envelope grows through every cut');
    // A restarted source or reset gain at either cut breaks this sample-level reference.
    for (const at of [1.8, 2.03, 3.9, 4.03, 4.6]) {
      const sourceAt = Math.round((at - 1.25) * 48000), outputAt = sourceAt + 60000;
      let xx = 0, yy = 0, xy = 0;
      for (let i = 0; i < 960; i++) {
        const x = original.readFloatLE((sourceAt + i) * 4), y = result.readFloatLE((outputAt + i) * 4);
        xx += x * x; yy += y * y; xy += x * y;
      }
      assert.ok(xy / Math.sqrt(xx * yy) > 0.9999, `continuous source phase at ${at}s`);
    }
    renderTimeline({ version: 1, shots: plan.shots, spans: [] }, rows, 24, 6, -30, output);
    assert.equal(rms(pcm(output), 0, 6), 0, '[] supports dialogue/ambience with no music file');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('compiler owns timeline manifests, validates before writes and removes them on return to legacy', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-compile-'));
  try {
    const work = path.join(dir, 'work'), board = path.join(dir, 'scenes.js'); mkdirSync(work);
    writeFileSync(path.join(work, 'bgm-piano.wav'), 'asset');
    const save = value => writeFileSync(board, `window.MUSIC=${JSON.stringify(value)};window.SCENES=${JSON.stringify(shots)};`);
    const run = () => spawnSync(process.execPath, [path.join(refs, 'compile-sound-plan.js'), board, work, dir], { encoding: 'utf8' });
    save(music()); assert.equal(run().status, 0);
    const manifest = readFileSync(path.join(work, 'music-timeline.json'), 'utf8');
    save({ ...music(), $timeline: [{ ...span, cue: 'unknown' }] }); assert.notEqual(run().status, 0);
    assert.equal(readFileSync(path.join(work, 'music-timeline.json'), 'utf8'), manifest);
    save({ $timeline: [] }); assert.equal(run().status, 0);
    assert.deepEqual(JSON.parse(readFileSync(path.join(work, 'music-timeline.json'), 'utf8')).spans, []);
    // Human edits must be preserved, but an orphan is not an active timeline.
    writeFileSync(path.join(work, 'music-timeline.json'), readFileSync(path.join(work, 'music-timeline.json'), 'utf8') + '\n');
    save({}); const edited = run(); assert.equal(edited.status, 0);
    assert.match(edited.stderr, /keeping the human-edited file/);
    const builder = readFileSync(path.join(refs, 'build-reel.sh'), 'utf8');
    const selection = builder.split('\n').find(line => line.startsWith('MUSIC_TIMELINE=$('));
    const selected = spawnSync('bash', ['-c', selection + '\nprintf "%s" "$MUSIC_TIMELINE"'], { cwd: work, encoding: 'utf8' });
    assert.equal(selected.status, 0); assert.equal(selected.stdout, '0');
    save({ $timeline: [] }); assert.equal(run().status, 0);
    save({}); const result = run(); assert.equal(result.status, 0);
    assert.ok(JSON.parse(result.stdout).removed.includes('music-timeline.json'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('full builder adds timeline music after editing without requiring a default bed', { timeout: 60000 }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-assembly-'));
  setupProject(dir);
  try {
    const work = path.join(dir, 'work'), board = path.join(dir, 'storyboard');
    mkdirSync(work); mkdirSync(board);
    const source = path.join(work, 'source.mp4');
    ff(['-f', 'lavfi', '-i', 'testsrc2=size=128x224:rate=24:duration=2', '-f', 'lavfi', '-i',
      'sine=frequency=210:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', source]);
    ff(['-f', 'lavfi', '-i', 'sine=frequency=437.3:duration=8:sample_rate=48000', '-ac', '2', path.join(work, 'bgm-piano.wav')]);
    const cards = shots.map(shot => ({ ...shot, duration: 2, narration: [], visual: { clip: source }, sound: { audioSource: 'video' } }));
    const save = timeline => writeFileSync(path.join(board, 'scenes.js'),
      `window.SCENES=${JSON.stringify(cards)};window.MUSIC=${JSON.stringify({ ...music(), $timeline: timeline, $mix: { ducking: { mix: 0 } } })};`);
    writeFileSync(path.join(work, 'cards.tsv'), cards.map((_, i) => `${i}\tbgm-piano.wav\t1\tnone`).join('\n') + '\n');
    writeFileSync(path.join(work, 'segs.tsv'), cards.map((_, i) => `${i}\t0\t${source}\t\t`).join('\n') + '\n');
    writeFileSync(path.join(work, 'music-gain.tsv'), '1\t[{"atSeconds":0,"gainDb":-60}]\n');
    const run = (...args) => spawnSync('bash', [path.join(refs, 'build-reel.sh'), work, board, ...args], {
      encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, W: '128', H: '224', FPS: '24', OUTRO: '0', COVER_TS: '1' },
    });
    save([span]);
    let result = run('--music','compare','--from-shot','s0001','--to-shot','s0003'); assert.equal(result.status, 0, result.stdout + result.stderr);
    const preview = name => path.join(work,'music-'+name+'.mov');
    const videoHash = file => createHash('sha256').update(ff(['-i',file,'-an','-f','framemd5','-'])).digest('hex');
    assert.equal(videoHash(preview('off')),videoHash(preview('on')));
    const on=pcm(preview('on')), off=pcm(preview('off'));
    const samples=(buf,a,b)=>buf.subarray(a*48000*4,b*48000*4);
    assert.deepEqual(samples(on,0,1),samples(off,0,1),'room and speech are identical before entry');
    assert.notDeepEqual(samples(on,2,3),samples(off,2,3),'the selected score changes the mix in its span');
    assert.ok(rms(off,2,3)>0.01,'dry preview retains the scene audio');
    const listen = spawnSync(process.execPath,[path.join(refs,'score-review.js'),path.join(board,'scenes.js'),path.join(work,'music-comparison.json'),'on','The accent follows the reaction'],{encoding:'utf8'});
    assert.equal(listen.status,0,listen.stderr);
    const {listeningEvidence} = require(path.join(refs,'score-review.js'));
    assert.equal(listeningEvidence(board).choice,'on');
    const comparisonFile = path.join(work,'music-comparison.json');
    const compare = require(path.join(refs,'score-review.js'));
    compare.writeComparison(path.join(board,'scenes.js'),'s0001','s0002',work);
    const second = spawnSync(process.execPath,[path.join(refs,'score-review.js'),path.join(board,'scenes.js'),
      comparisonFile,'off','The pause carries the exchange'],{encoding:'utf8'});
    assert.equal(second.status,0,second.stderr);
    assert.deepEqual(listeningEvidence(board).reviews.map(r=>r.choice),['on','off']);
    const saved = JSON.parse(readFileSync(path.join(board,'score-listening.json')));
    writeFileSync(path.join(board,saved.reviews[0].comparison.media[1].file),'changed');
    assert.equal(listeningEvidence(board).status,'stale');
    const rendered = JSON.parse(readFileSync(path.join(work, 'work/music-timeline-resolved.json'), 'utf8'));
    assert.equal(rendered.spans[0].startSeconds, 1.25);
    assert.equal(rendered.spans[0].endSeconds, 5);
    assert.ok(Number.isFinite(rendered.spans[0].separationLu), 'each span records its measured distance under the speech');
    assert.match(readFileSync(path.join(work, 'build-report.txt'), 'utf8'), /⚠ music cue "piano": .*no generation receipt in this episode/);
    const bed = pcm(path.join(work, 'work/bed.wav'));
    assert.equal(rms(bed, 0, 1.25), 0); assert.ok(rms(bed, 2, 4) > 0.001); assert.equal(rms(bed, 5, 6), 0);
    const ducked = pcm(path.join(work, 'work/bed-ducked.wav'));
    assert.ok(rms(ducked, 2.1, 2.5) > rms(ducked, 4.1, 4.5) * 0.9, 'stale markerless shot gain must not override a timeline span');
    assert.ok(rms(pcm(path.join(work, 'reel.mp4')), 0.2, 0.8) > 0.01, 'native scene audio survives the music-free opening');
    save([]); result = run(); assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(rms(pcm(path.join(work, 'work/bed.wav')), 0, 6), 0);
    assert.ok(rms(pcm(path.join(work, 'reel.mp4')), 0.2, 0.8) > 0.01, 'no score does not turn the film silent');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a span starts its cue at sourceStartSeconds, and a cue too short from there is reported as a loop', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-offset-'));
  try {
    // 4 s at 300 Hz, then 4 s at 900 Hz: the pitch heard says which part of the cue the span plays.
    const source = path.join(dir, 'cue.wav'), output = path.join(dir, 'bed.wav');
    ff(['-f', 'lavfi', '-i', 'sine=frequency=300:duration=4:sample_rate=48000', '-f', 'lavfi', '-i', 'sine=frequency=900:duration=4:sample_rate=48000',
      '-filter_complex', '[0:a][1:a]concat=n=2:v=0:a=1', '-ac', '2', source]);
    const crossings = bytes => { let n = 0; for (let i = 2 * 48000 + 1; i < 3 * 48000; i++) if (bytes.readFloatLE(i * 4) >= 0 !== bytes.readFloatLE((i - 1) * 4) >= 0) n++; return n; };
    const render = extra => renderTimeline(compileTimeline(music(extra), shots, () => source), rows, 24, 6, -30, output);
    assert.deepEqual(render({}).warnings, []);
    assert.ok(crossings(pcm(output)) < 700, 'without an offset the span plays the 300 Hz opening');
    assert.deepEqual(render({ sourceStartSeconds: 4 }).warnings, []);
    assert.ok(crossings(pcm(output)) > 1700, 'the offset moves the span to the 900 Hz section');
    assert.match(render({ sourceStartSeconds: 6 }).warnings[0], /2\.0s from its start point for a 3\.8s span, so it loops/);
    for (const late of [7.9, 8, 9]) assert.throws(() => render({ sourceStartSeconds: late }), /sourceStartSeconds leaves 0\.\d\ds of cue piano \(8\.000s long\) — start it earlier/, String(late));
    assert.ok(timelineFindings(music({ sourceStartSeconds: -1 }), shots).length);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a replaced ACE take cannot be rendered under its previous song ID', () => {
  const dir=mkdtempSync(path.join(tmpdir(),'bound-score-'));
  try {
    const file=path.join(dir,'cue.wav'), out=path.join(dir,'bed.wav');
    const tone=hz=>ff(['-f','lavfi','-i','sine=frequency='+hz+':duration=8','-ar','48000',file]);
    tone(220);
    const m=music({sourceStartSeconds:1});
    m.piano.recording={songId:'so_hero',sha256:createHash('sha256').update(readFileSync(file)).digest('hex')};
    const plan=compileTimeline(m,shots,()=>file);
    renderTimeline(plan,rows,24,6,-30,out);
    const previous=readFileSync(out);
    tone(700);
    assert.throws(()=>renderTimeline(plan,rows,24,6,-30,out),/changed before rendering/);
    assert.deepEqual(readFileSync(out),previous);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('a span resting further under the speech than the review line is reported with its measured distance', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'music-quiet-'));
  try {
    const source = path.join(dir, 'cue.wav'), output = path.join(dir, 'bed.wav');
    ff(['-f', 'lavfi', '-i', 'sine=frequency=437.3:duration=8:sample_rate=48000', '-ac', '2', source]);
    // The bed target is 14 LU under a -16 LUFS voice; the authored gain decides the rest.
    const render = gainDb => renderTimeline(compileTimeline(music({ gain: [{ atSeconds: 0, gainDb }] }), shots, () => source), rows, 24, 6, -30, output,
      { speechLufs: -16, maximumSeparationLu: 20 });
    const resting = render(0);
    assert.deepEqual(resting.warnings, []);
    assert.ok(Math.abs(resting.spans[0].separationLu - 14) < 1.5, String(resting.spans[0].separationLu));
    const quiet = render(-12);
    assert.ok(quiet.spans[0].separationLu > 24, String(quiet.spans[0].separationLu));
    assert.match(quiet.warnings[0], /reaction: cue piano sits [\d.]+ LU under the speech before ducking \(review line 20 LU\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a scene nobody decided reads undecided, and a decision the timeline contradicts is a mismatch', () => {
  const report = spottingReport({
    STRUCTURE: { sequences: [{ id: 'q1', payoff: 2, scenes: [1, 2, 3] }], scenes: [
      { no: 1, music: { decision: 'none', reason: 'only the line' } }, { no: 2, turn: 'the letter is read', music: { decision: 'score', reason: 'regret', span: 'scene-2' } }, { no: 3 }] },
    SCENES: [{ id: 's0001', scene: 1 }, { id: 's0002', scene: 2 }, { id: 's0003', scene: 3 }],
    MUSIC: { piano: {}, $timeline: [{ id: 'early', cue: 'piano', start: { shotId: 's0001', atSeconds: 0 }, end: { shotId: 's0002', atSeconds: 0 } }] },
  });
  assert.deepEqual(report.undecided, [3]);
  assert.deepEqual(report.mismatch, [1, 2]);
  const partial={STRUCTURE:{scenes:[{no:1,music:{decision:'none'}}]},SCENES:[{id:'s0001',scene:1}],MUSIC:{piano:{},$timeline:[{id:'wrong',cue:'piano',start:{shotId:'s0001',atSeconds:0},end:{shotId:'s0001',atSeconds:'end'}}]}};
  assert.deepEqual(spottingReport(partial).mismatch,[1]);
  assert.deepEqual(report.scenes[1], { scene: 2, sequence: 'q1', payoff: true, turn: true, decision: 'score', reason: 'regret', cues: [], mismatch: 'decided score, but no span plays here' });
  // It runs inside storyboard_read, shot_prompt and the sound compiler: a hand-broken board must not stop them.
  for (const broken of [null, { STRUCTURE: 'x' }, { STRUCTURE: { sequences: {}, scenes: [null] } }, { STRUCTURE: { sequences: [null, { id: 'q', scenes: 'x' }, { id: 'r', scenes: [1] }], scenes: 'x' }, SCENES: 'x', MUSIC: { $timeline: [null, {}] } }])
    assert.deepEqual(spottingReport(broken).undecided, broken?.STRUCTURE?.sequences?.[2] ? [1] : []);
});

test('the final cut reports extra, missing, substituted and mistimed score placements', () => {
  const { comparePlaybackScore }=require(path.join(refs,'music-timeline.js'));
  const board=music({sourceStartSeconds:2});board.piano.recording={songId:'so_hero'};
  const expected=resolveTimeline(compileTimeline(board,shots,()=>'/test'),rows,24,6);
  const cut={id:'reaction',songId:'so_hero',sourceStartSeconds:2,startFrame:30,endFrame:120};
  assert.deepEqual(comparePlaybackScore(board,[cut],expected,24),[]);
  assert.match(comparePlaybackScore(board,[],expected,24).join(),/Missing/);
  assert.match(comparePlaybackScore({$timeline:[]},[cut]).join(),/Unplanned/);
  const wrong={...cut,songId:'so_farewell',sourceStartSeconds:5,startFrame:12};
  assert.deepEqual(comparePlaybackScore(board,[wrong],expected,24),[
    'Wrong playback recording: reaction','Wrong playback timing: reaction','Wrong source excerpt: reaction']);
});

test('custom playback cannot pass the right song ID with a substituted file, digest or missing evidence', () => {
  const dir=mkdtempSync(path.join(tmpdir(),'score-playback-'));
  try {
    const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
    writeFileSync(path.join(dir,'hero.wav'),'hero'); writeFileSync(path.join(dir,'farewell.wav'),'farewell');
    const m=music({});m.piano.recording={file:'hero.wav',songId:'so_hero',sha256:sha('hero')};
    const cut={id:span.id,songId:'so_hero',startFrame:30,endFrame:120};
    const clock=path.join(dir,'clock.tsv'), board=path.join(dir,'scenes.js');
    writeFileSync(clock,rows.map(row=>row.join('\t')).join('\n'));
    const audit=extra=>{
      writeFileSync(board,'window.SCENES='+JSON.stringify(shots)+';window.MUSIC='+JSON.stringify(m)+
        ';window.SB_DOC='+JSON.stringify({playback:{scoreCues:[{...cut,...extra}]}})+';');
      return spawnSync(process.execPath,[path.join(refs,'music-timeline.js'),'--audit-playback',board,clock,'24'],{encoding:'utf8'});
    };
    assert.equal(audit({file:'hero.wav'}).status,0);
    for (const extra of [{file:'farewell.wav',sourceSha256:sha('farewell')},{file:'farewell.wav',sourceSha256:sha('hero')},
      {file:'hero.wav',sha256:sha('farewell')},{file:'absent.wav'},{}]) {
      const result=audit(extra); assert.equal(result.status,1); assert.match(result.stdout,/recording/);
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});


test('the unused tail of a source does not set the gain of its audible excerpt', t => {
  const dir = mkdtempSync(path.join(tmpdir(),'excerpt-gain-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const loudness = [];
  for (const gain of [0.1,1]) {
    const file = path.join(dir,'source.wav');
    ff(['-f','lavfi','-i','sine=frequency=440:duration=8:sample_rate=48000',
      '-af',`volume='if(lt(t,5),0.1,${gain})':eval=frame`,file]);
    const report = renderTimeline(compileTimeline(music({sourceStartSeconds:1}),shots,()=>file),
      rows,24,6,-30,path.join(dir,'bed.wav'));
    loudness.push(report.spans[0].measuredLufs);
    const short = {...span,start:{shotId:'s0001',atSeconds:0.2},end:{shotId:'s0001',atSeconds:0.36},
      sourceStartSeconds:7.8,fadeInSeconds:0,fadeOutSeconds:0};
    const hit = path.join(dir,'hit.wav');
    renderTimeline(compileTimeline({...music(),$timeline:[short]},shots,()=>file),rows,24,6,-30,hit);
    assert.ok(rms(pcm(hit),0.21,0.35) > 0.001);
    assert.equal(rms(pcm(hit),0.37,1),0);
  }
  assert.ok(Math.abs(loudness[0]-loudness[1]) < 0.2,JSON.stringify(loudness));
});

test('an editor manifest is bound to the actual master and exposes undeclared music', t => {
  const dir = mkdtempSync(path.join(tmpdir(),'score-export-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const board = {MUSIC:{$timeline:[]},SCENES:shots,SB_DOC:{playback:{video:'master.mp4',scoreCues:[]}}};
  const master = path.join(dir,'master.mp4');
  ff(['-f','lavfi','-i','color=s=32x32:r=24:d=6','-c:v','libx264',master]);
  const manifest = {masterSha256:createHash('sha256').update(readFileSync(master)).digest('hex'),fps:24,clock:rows,scoreCues:[]};
  const store = () => writeFileSync(path.join(dir,'score-export.json'),JSON.stringify(manifest));
  const status = () => spottingReport(board,dir).finalCut.status;
  assert.equal(status(),'unverified');
  store(); assert.equal(status(),'manifest_matched');
  manifest.scoreCues.push({id:'extra'});store();assert.equal(status(),'mismatch');
  writeFileSync(master,'replacement');assert.equal(status(),'unverified');
});

test('a standard delivery must match the authored cue list, excerpt and edit clock', t => {
  const episode = mkdtempSync(path.join(tmpdir(),'standard-score-'));
  t.after(() => rmSync(episode,{recursive:true,force:true}));
  const boardDir = path.join(episode,'storyboard'), out = path.join(episode,'output/video');
  mkdirSync(boardDir); mkdirSync(out,{recursive:true});
  const boardFile = path.join(boardDir,'scenes.js'), master = path.join(out,'video.mp4');
  const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
  const board = {MUSIC:music(),SCENES:shots};
  writeFileSync(boardFile,'window.SCENES='+JSON.stringify(shots)+'; window.MUSIC='+JSON.stringify(board.MUSIC));
  ff(['-f','lavfi','-i','color=s=32x32:r=24:d=6','-c:v','libx264',master]);
  const score = resolveTimeline(compileTimeline(board.MUSIC,shots,()=>undefined),rows,24,6);
  const segments = [{bodyStart:0,splicedStart:0}];
  const proof = {version:1,kind:'storyboard',editCheckSha256:'edit',assembledSha256:'assembly',speed:1,
    scenesSha256:hash(boardFile),outputs:{'video.mp4':hash(master)},musicEdit:{rows,fps:24,durationSeconds:6,segments,muted:[]},
    music:require(path.join(refs,'delivery-proof.js')).deliveryScore(score,segments,1)};
  const evidence = () => {
    writeFileSync(path.join(out,'delivery-proof.json'),JSON.stringify(proof));
    return spottingReport(board,boardDir).finalCut;
  };
  assert.equal(evidence().status,'manifest_matched');
  proof.music[0].deliveryRanges[0].startSeconds+=1;
  assert.equal(evidence().status,'mismatch');
  proof.music = [{id:'unplanned',cue:'extra'}];
  assert.match(evidence().findings.join(' '),/Unplanned playback score/);
});

test('a replaced slide or picture asset invalidates its listening decision', t => {
  const episode = mkdtempSync(path.join(tmpdir(),'slide-listening-'));
  t.after(() => rmSync(episode,{recursive:true,force:true}));
  const board = path.join(episode,'storyboard'), work = path.join(episode,'work');
  const assets = path.join(board,'slides/assets');
  mkdirSync(assets,{recursive:true}); mkdirSync(work);
  const slide = path.join(board,'slides/a.html'), picture = path.join(assets,'picture.png');
  writeFileSync(slide,'<img src="assets/picture.png">'); writeFileSync(picture,'picture A');
  const boardFile = path.join(board,'scenes.js');
  writeFileSync(boardFile,'window.SCENES=[{id:"s0001",visual:{slide:{file:"slides/a.html"}}}];');
  for (const mode of ['off','on']) writeFileSync(path.join(work,'music-'+mode+'.mov'),mode);
  const rendered = path.join(work,'r1.mp4');
  writeFileSync(rendered,'Rendered slide A');
  const renderedHash = createHash('sha256').update(readFileSync(rendered)).digest('hex');
  writeFileSync(path.join(work,'build-plan-check.json'),JSON.stringify({mediaSha256:{[rendered]:renderedHash}}));
  const ambient = path.join(work,'room.wav'), legacyBed = path.join(work,'bed.wav');
  writeFileSync(ambient,'room sound'); writeFileSync(legacyBed,'legacy bed');
  writeFileSync(path.join(work,'amb.tsv'),'0\troom.wav\n1\t-\n');
  mkdirSync(path.join(work,'work'));
  writeFileSync(path.join(work,'work/bgmcue.list'),'0.0000\tbed.wav\n');
  const review = require(path.join(refs,'score-review.js'));
  review.writeComparison(boardFile,'s0001','s0001',work);
  execFileSync(process.execPath,[path.join(refs,'score-review.js'),boardFile,path.join(work,'music-comparison.json'),'off','Hold the silence']);
  assert.equal(review.listeningEvidence(board).status,'reviewed');
  writeFileSync(ambient,'different room'); assert.equal(review.listeningEvidence(board).status,'stale');
  writeFileSync(ambient,'room sound');
  writeFileSync(legacyBed,'different music'); assert.equal(review.listeningEvidence(board).status,'stale');
  writeFileSync(legacyBed,'legacy bed');
  writeFileSync(rendered,'Unexpected replacement'); assert.equal(review.listeningEvidence(board).status,'stale');
  writeFileSync(rendered,'Rendered slide A');
  writeFileSync(picture,'picture B'); assert.equal(review.listeningEvidence(board).status,'stale');
  writeFileSync(picture,'picture A'); writeFileSync(slide,'<p>Different reveal</p>'); assert.equal(review.listeningEvidence(board).status,'stale');
});
