import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pacing = require('../../skills/produce/references/check-audio-pacing.js');

function fillLevels(segments) {
  const out = [];
  for (const [seconds, db] of segments) {
    const count = Math.round(seconds / 0.02);
    for (let i = 0; i < count; i++) out.push(db);
  }
  return out;
}

test('findQuietSpans detects mid-track quiet gaps and merges brief micro-blips', () => {
  const levels = fillLevels([
    [1.0, -18],
    [0.9, -62],
    [0.08, -20], // brief click/breath (< 0.16s) inside silence
    [1.0, -62],
    [1.0, -18],
  ]);
  const spans = pacing.findQuietSpans(levels, { minSeconds: 0.5 });
  assert.equal(spans.length, 1);
  assert.ok(spans[0][0] >= 0.95 && spans[0][0] <= 1.05, `start ${spans[0][0]}`);
  assert.ok(spans[0][1] >= 2.95 && spans[0][1] <= 3.05, `end ${spans[0][1]}`);
});

test('findQuietSpans handles constant active audio, sparse dialogue, and 1-hour arrays without stack overflow', () => {
  // Constant -20 dBFS active audio must not be flagged as quiet.
  const constant = fillLevels([[10.0, -20]]);
  assert.deepEqual(pacing.findQuietSpans(constant, { minSeconds: 0.5 }), []);

  // Sparse dialogue (< 3% active) must still be recognized as signal with quiet spans around it.
  const sparse = fillLevels([[5.0, -65], [0.25, -18], [5.0, -65]]);
  const sparseSpans = pacing.findQuietSpans(sparse, { minSeconds: 0.5 });
  assert.equal(sparseSpans.length, 2);

  // One hour at 20 ms step = 180,000 samples (used to overflow Math.max(...levels)).
  const oneHour = new Array(180000).fill(-22);
  assert.deepEqual(pacing.findQuietSpans(oneHour, { minSeconds: 0.5 }), []);
});

test('evaluate flags hook drop and excludes cut-crossing motion spikes from hiding dead air', () => {
  const scenes = [
    { id: 's1', duration: 4, narration: [{ tts: 'Opening hook line.' }], sound: { audioSource: 'video' } },
    { id: 's2', duration: 4, narration: [{ tts: 'Second line.' }], sound: { audioSource: 'video' } },
  ];
  const timelineRows = [
    ['0', '0', '120', 'cut', '0', '0', '0'],
    ['1', '120', '120', 'cut', '0', '0', '0'],
  ];
  // Static motion everywhere EXCEPT a huge cut-crossing spike right at t=4.0s.
  const motionSamples = [
    { time: 0.5, diff: 0.4 },
    { time: 1.0, diff: 0.5 },
    { time: 3.5, diff: 0.5 },
    { time: 4.0, diff: 45.0 }, // cut boundary spike must be excluded
    { time: 4.5, diff: 0.4 },
  ];
  const result = pacing.evaluate({
    scenes,
    timelineRows,
    fps: 30,
    masterSilenceSpans: [],
    masterQuietSpans: [[0.2, 1.3], [3.2, 5.0]],
    foregroundQuietSpans: [[0.2, 1.3], [3.2, 5.0]],
    motionSamples,
  });

  assert.equal(result.status, 'needs-review');
  assert.equal(result.findings.length, 2);
  // First finding is in the 0-3s hook window -> high severity.
  assert.equal(result.findings[0].severity, 'high');
  assert.equal(result.findings[0].inHook, true);
  // Second finding crosses card 0 -> 1 boundary; cut spike excluded -> low motion -> high severity.
  assert.equal(result.findings[1].location, 'boundary');
  assert.equal(result.findings[1].severity, 'high');
  assert.ok(result.findings[1].motion.meanDiff < 1.0);
  // Boundary suggestion must NOT auto-recommend J-cut.
  assert.equal(result.findings[1].suggestion.action, 'trim_boundary');
});

test('evaluate respects broll.after split, per-cut intentional_still, authoredMargins, speechlessCard, and MUSIC.$timeline', () => {
  const scenes = [
    { id: 's1', duration: 4, narration: [{ tts: 'First card.' }], sound: { audioSource: 'video', drop: true } },
    { id: 'b1', type: 'broll', after: 0, duration: 2 },
    { id: 's2', duration: 4, narration: [{ tts: 'Second card.' }], performance: [{ kind: 'action', text: 'Untimed walk' }, { kind: 'dialogue', group: 1 }] },
    { id: 's3', duration: 4, narration: [], sound: { audioSource: 'video' } }, // speechless montage
    { id: 's4', duration: 5, narration: [{ tts: 'Internal pause card.' }], sound: { audioSource: 'video' }, shot: { render: { mode: 'generated_video' } } },
  ];
  const timelineRows = [
    ['0', '0', '120', 'cut', '0', '0', '0'],
    ['2', '120', '120', 'cut', '0', '0', '0'],
    ['3', '240', '120', 'cut', '0', '0', '0'],
    ['4', '360', '150', 'cut', '0', '0', '0'],
  ];
  const motionSamples = [];
  for (let t = 0.25; t <= 17; t += 0.25) motionSamples.push({ time: t, diff: 0.6 });

  const result = pacing.evaluate({
    board: { MUSIC: { $timeline: [] }, STORY: { authoring: 'story-first' } },
    scenes,
    timelineRows,
    fps: 30,
    masterSilenceSpans: [],
    masterQuietSpans: [],
    foregroundQuietSpans: [
      [2.2, 5.5],   // crosses card 0 -> card 2 where broll.after=0 sits -> must split!
      [8.5, 11.2],  // inside speechless card 3 -> must NOT flag foreground_quiet alone
      [13.0, 15.0], // internal mid-shot pause in card 4
    ],
    motionSamples,
    motionCards: [
      { card: 0, windows: [{ masterStart: 0, seconds: 4, kind: 'video' }] },
      { card: 2, windows: [{ masterStart: 4, seconds: 4, kind: 'video' }] },
      { card: 3, windows: [{ masterStart: 8, seconds: 4, kind: 'video' }] },
      { card: 4, windows: [{ masterStart: 12, seconds: 5, kind: 'video' }] },
    ],
  });

  // Span [2.2, 5.5] split at t=4.0:
  // - [2.2, 4.0] is card 0 tail (1.8s, sound.drop is recorded as musicMuted=true, NOT auto-exempt)
  // - [4.0, 5.5] is card 2 head (authoredMargins.lead === null from untimed action -> info/exempt)
  const card0Finding = result.findings.find(f => f.cards.includes(0));
  assert.ok(card0Finding);
  assert.equal(card0Finding.location, 'tail');
  assert.equal(card0Finding.severity, 'high');
  assert.equal(card0Finding.context.musicMuted, true);
  assert.ok(card0Finding.suggestion.blockers.includes('opening_duration_contract'));
  assert.equal(card0Finding.suggestion.keepDurationUnchanged, true);

  const card2Finding = result.findings.find(f => f.cards.includes(2));
  assert.ok(card2Finding);
  assert.equal(card2Finding.severity, 'info');
  assert.equal(card2Finding.context.authoredHold, true);

  // Speechless card 3 must not be flagged on foreground_quiet alone.
  assert.equal(result.findings.find(f => f.cards.includes(3)), undefined);

  // Internal pause in card 4 must warn against sound.musicGain when MUSIC.$timeline is present.
  const card4Finding = result.findings.find(f => f.cards.includes(4));
  assert.ok(card4Finding);
  assert.equal(card4Finding.location, 'internal');
  assert.match(card4Finding.suggestion.guidance, /do not add sound\.musicGain/);
});

test('evaluate reports contract blockers and degrades to partial when narration.wav is absent', () => {
  const scenes = [
    { id: 's1', duration: 4, narration: [{ tts: 'Intro' }], sound: { audioSource: 'video' } },
    {
      id: 's2',
      duration: 5,
      narration: [{ tts: 'Main line' }],
      sound: { audioSource: 'video', effects: [{ audience: 'hit', atSeconds: 1.0 }] },
      moments: [{ id: 'm1', readWindow: { start: 0.5, end: 2.0 } }],
    },
  ];
  const timelineRows = [
    ['0', '0', '120', 'cut', '0', '0', '0'],
    ['1', '120', '150', 'cut', '0', '0', '0'],
  ];
  const pinsByShot = new Map([['s2', { flow: true, shotIds: ['s2'] }]]);
  const result = pacing.evaluate({
    scenes,
    timelineRows,
    fps: 30,
    masterSilenceSpans: [[4.0, 6.0]],
    masterQuietSpans: [[4.0, 6.0]],
    foregroundQuietSpans: null, // missing narration.wav
    motionSamples: [{ time: 5.0, diff: 0.5 }],
    pinsByShot,
  });

  assert.equal(result.status, 'partial');
  assert.equal(result.findings.length, 1);
  const blockers = result.findings[0].suggestion.blockers;
  assert.ok(blockers.includes('flow_immutable_board'));
  assert.ok(blockers.includes('audience_effect_coupled'));
  assert.ok(blockers.includes('authored_or_observed_read_window'));
  assert.equal(result.findings[0].suggestion.safeToAutoTrim, false);
});

test('analyze detects mid-video dead air on a real synthetic FFmpeg fixture', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pacing-test-'));
  try {
    const workSub = path.join(dir, 'work');
    fs.mkdirSync(workSub, { recursive: true });
    const narration = path.join(workSub, 'narration.wav');
    const master = path.join(dir, 'reel.mp4');

    // 1.0s 440Hz tone + 1.8s silence + 0.7s 440Hz tone = 3.5s
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.0:sample_rate=48000',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo:d=1.8',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.7:sample_rate=48000',
      '-filter_complex', '[0:a]aformat=channel_layouts=stereo[a0];[2:a]aformat=channel_layouts=stereo[a2];[a0][1:a][a2]concat=n=3:v=0:a=1[a]',
      '-map', '[a]', '-c:a', 'pcm_s16le', narration,
    ]);
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=30:d=3.5',
      '-i', narration,
      '-map', '0:v', '-map', '1:a',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', master,
    ]);

    const result = pacing.analyze({
      work: dir,
      master,
      board: {},
      scenes: [{ id: 's1', duration: 3.5, narration: [{ tts: 'Test line' }], sound: { audioSource: 'video' } }],
      timeline: { rows: [['0', '0', '105', 'cut', '0', '0', '0']], fps: 30 },
      masterSignal: { status: 'signal', spans: [[1.0, 2.8]], duration: 3.5 },
      motionSamples: [
        { time: 0.5, diff: 0.0 },
        { time: 1.5, diff: 0.0 },
        { time: 2.0, diff: 0.0 },
        { time: 2.5, diff: 0.0 },
      ],
    });

    assert.equal(result.status, 'needs-review');
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].severity, 'high');
    assert.equal(result.findings[0].evidence, 'master_silence');
    assert.ok(result.findings[0].duration >= 1.6, `duration ${result.findings[0].duration}`);
    const warnings = pacing.formatWarnings(result);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^⚠ tempo \(high\):/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
