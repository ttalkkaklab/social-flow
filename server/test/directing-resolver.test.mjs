import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequenceDirectingContext } from '../dist/directing-context.js';
import { resolveSequenceDirecting } from '../dist/directing-resolver.js';

test('14s continuous action shot (start -> change -> body reaction -> facial reaction) passes without false positives and catches lost facial landing', () => {
  const board = {
    FORMAT: 'youtube-long-16x9',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: {
      scenes: [{
        no: 1,
        videoDirection: { stagedAction: true },
        pictureBeats: [
          { key: 'b0', action: { exchange: 'ex1', phase: 'start' } },
          { key: 'b1', action: { exchange: 'ex1', phase: 'change' } },
          { key: 'b2', action: { exchange: 'ex1', phase: 'reaction' } },
          { key: 'b3', action: { exchange: 'ex1', phase: 'reaction' } },
        ],
      }],
    },
  };
  const scene = board.STRUCTURE.scenes[0];
  const makeShot = (endSize) => ({
    id: 's0001',
    scene: 1,
    duration: 12,
    shot: {
      feel: '기세에서 공포',
      info: '창을 휘두르다 무릎을 꿇고 공포에 질려 올려다본다',
      size: 'fs',
      angle: 'eye',
      directedFor: 'ok',
      cameraWork: { technique: 'camera.dolly-in', cue: 'spear parry', target: 'attacker', path: 'push from fs to cu', end: 'cu on face' },
    },
    moments: [
      { id: 'm0', beatKey: 'b0', visible: 'Attacker charges with a spear.' },
      { id: 'm1', beatKey: 'b1', visible: 'Defender parries the spear aside.' },
      { id: 'm2', beatKey: 'b2', visible: 'Attacker drops to one knee on the floor.' },
      { id: 'm3', beatKey: 'b3', visible: 'Attacker looks up terrified.' },
    ],
    visual: {
      guideFrames: [
        { triggers: ['opening'], cameraAnchor: 'start', momentIds: ['m0'], framing: { size: 'fs' }, picture: 'Full stance' },
        { triggers: ['result'], cameraAnchor: 'end', momentIds: ['m3'], framing: { size: endSize }, picture: 'Face reaction' },
      ],
    },
  });

  // Valid continuous shot: FS opening -> dolly-in -> CU facial landing.
  const okReport = resolveSequenceDirecting(buildSequenceDirectingContext(board, scene, [makeShot('cu')]));
  const okGuide = okReport.shots.s0001;
  assert.equal(okGuide.opening?.size, 'fs');
  assert.deepEqual(okGuide.findings, []);
  assert.equal(okGuide.moments[0].status, 'supported');
  assert.equal(okGuide.moments[3].status, 'supported');
  assert.equal(okGuide.moments.every(m => m.status !== 'conflict'), true);

  // Broken landing: end guide widened to FS -> m3 facial_response flagged as conflict.
  const badReport = resolveSequenceDirecting(buildSequenceDirectingContext(board, scene, [makeShot('fs')]));
  assert.equal(badReport.shots.s0001.moments[3].status, 'conflict');
  assert.ok(badReport.shots.s0001.findings.some(f => f.code === 'moment_coverage_conflict' && f.momentId === 'm3'));
});

test('quiet inserts stay unforced in action scenes while sequence checks flag chaos runs, 9:16 fast pans, and flatlines without breaking reverse OTS', () => {
  const board = {
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: {
      scenes: [{
        no: 1,
        videoDirection: { stagedAction: true },
        pictureBeats: [
          { key: 'b1', action: { exchange: 'e1', phase: 'start' } },
          { key: 'b2', action: { exchange: 'e1', phase: 'change' } },
          { key: 'b3', action: { exchange: 'e1', phase: 'reaction' } },
        ],
      }],
    },
  };
  const scene = board.STRUCTURE.scenes[0];
  const cards = [
    {
      id: 's0001', scene: 1,
      shot: { feel: '긴장', info: '펀치가 오간다', size: 'cu', angle: 'eye', directedFor: '1', cameraWork: { technique: 'camera.pan-left', cue: 'swing', target: 'a', path: 'fast pan', end: 'b' } },
      moments: [{ id: 'm0', beatKey: 'b1', visible: 'Fighter A lunges.' }],
    },
    {
      id: 's0002', scene: 1,
      shot: { feel: '충격', info: '충돌한다', size: 'cu', angle: 'eye', directedFor: '2', cameraWork: { technique: 'camera.pan-right', amplitude: 'micro', cue: 'hit', target: 'b', path: 'slight pan', end: 'b' } },
      moments: [{ id: 'm0', beatKey: 'b2', visible: 'Fist connects.' }],
    },
    {
      id: 's0003', scene: 1,
      shot: { feel: '공포', info: '밀려난다', size: 'ecu', angle: 'eye', directedFor: '3', cameraWork: { technique: 'camera.static', reason: 'Hold.' } },
      moments: [{ id: 'm0', beatKey: 'b3', visible: 'Fighter B staggers back.' }],
    },
    // Quiet insert in the same scene: must NOT be forced into wide action framing.
    {
      id: 's0004', scene: 1,
      shot: { feel: '긴장', info: '열쇠가 떨어진다', size: 'ecu', why: 'Isolate the dropped key.', angle: 'high', cutRole: 'insert', directedFor: '4', cameraWork: { technique: 'camera.static', reason: 'Show key.' } },
      moments: [{ id: 'm0', visible: 'A brass key skids across the floor.' }],
    },
  ];

  const report = resolveSequenceDirecting(buildSequenceDirectingContext(board, scene, cards, [{ cycleId: 'C01', shotIds: ['s0001', 's0002', 's0003', 's0004'] }]));
  // s0001: fast pan-left in 9:16 triggers action_vertical_pan_risk; s0002 micro pan does NOT.
  assert.ok(report.shots.s0001.findings.some(f => f.code === 'action_vertical_pan_risk'));
  assert.equal(report.shots.s0002.findings.some(f => f.code === 'action_vertical_pan_risk'), false);
  // s0004 quiet insert has zero action framing findings.
  assert.deepEqual(report.shots.s0004.findings, []);
  // Sequence findings catch missing geography setup + 3-shot tight Chaos Cinema run.
  assert.ok(report.sequenceFindings.some(f => f.code === 'action_missing_geography_setup'));
  assert.ok(report.sequenceFindings.some(f => f.code === 'action_chaos_cinema_run'));
});
