import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoardDirectingContext, buildSequenceDirectingContext } from '../dist/directing-context.js';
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

test('cross-scene cycle directing detects similar-size eye-level flatlines, setup repeats and depth conflicts while preserving intentional callback holds and static scale contrast', () => {
  const makeBoard = (overrides = {}) => ({
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: {
      sequences: [{ id: 'q1', scenes: [1, 2, 3, 4] }],
      scenes: [1, 2, 3, 4].map(no => ({ no, render: { mode: 'generated_video' } })),
    },
    SCENES: [
      {
        id: 's0001', scene: 1,
        shot: { feel: '설렘', info: '카페 문을 열고 들어선다', size: 'fs', why: 'Show entrance.', angle: 'eye', depth: { mode: 'deep', planes: ['door', 'table'] }, directedFor: '1', cameraWork: { technique: 'camera.static', reason: 'Hold on entrance.' }, ...overrides.s1 },
        moments: [{ id: 'm0', visible: 'Mina enters the cafe.' }],
      },
      {
        id: 's0002', scene: 2,
        shot: { feel: '기대', info: '창가 쪽으로 걸어간다', size: 'mfs', why: 'Follow walk.', angle: 'eye', depth: { mode: 'deep', planes: ['aisle', 'window'] }, directedFor: '2', cameraWork: { technique: 'camera.static', reason: 'Hold on aisle.' }, ...overrides.s2 },
        moments: [{ id: 'm0', visible: 'Mina walks toward the window.' }],
      },
      {
        id: 's0003', scene: 3,
        shot: { feel: '쓸쓸한 상실감', info: '텅 빈 의자와 혼자 서 있는 미나', size: 'ms', why: 'Show table.', angle: 'eye', depth: { mode: 'shallow', focus: 'Mina' }, directedFor: '3', cameraWork: { technique: 'camera.static', reason: 'Hold on table.' }, ...overrides.s3 },
        moments: [{ id: 'm0', visible: 'Mina stops beside the empty chair.' }],
      },
      {
        id: 's0004', scene: 4,
        shot: { feel: '서운함', info: '표정이 굳고 고개를 숙인다', size: 'mfs', why: 'Show posture.', angle: 'eye', depth: { mode: 'deep', planes: ['Mina', 'chair'] }, directedFor: '4', cameraWork: { technique: 'camera.static', reason: 'Hold on table.' }, ...overrides.s4 },
        moments: [{ id: 'm0', visible: 'Mina lowers her head.' }],
      },
    ],
  });

  const cycleGroups = [{
    cycleId: 'C01',
    shotIds: ['s0001', 's0002', 's0003', 's0004'],
    stepShots: { goal: ['s0001'], attempt: ['s0002'], discovery: ['s0003'], consequence: ['s0004'] },
  }];

  // s0003 uses shallow depth on an empty-chair spatial cue -> shot_depth_intent conflict.
  const depthConflictReport = resolveSequenceDirecting(buildBoardDirectingContext(makeBoard(), { cycleGroups }));
  assert.ok(depthConflictReport.shots.s0003.findings.some(f => f.code === 'shot_depth_intent' && f.consequential));

  // When all 4 scenes stay locked in eye-level fs/mfs/ms with deep focus, cycle_camera_flatline fires on s0003 and s0004.
  const flatBoard = makeBoard({ s3: { depth: { mode: 'deep', planes: ['Mina', 'empty chair'] } } });
  const flatReport = resolveSequenceDirecting(buildBoardDirectingContext(flatBoard, { cycleGroups }));
  const flatShots = flatReport.sequenceFindings.filter(f => f.code === 'cycle_camera_flatline').map(f => f.shotId);
  assert.deepEqual(flatShots, ['s0003', 's0004']);

  const shifted = makeBoard({
    s1: { size:'ws' }, s2: { size:'fs' }, s3: { size:'mfs', depth:{mode:'deep'} }, s4: { size:'ms' },
  });
  const overlapping = resolveSequenceDirecting(buildBoardDirectingContext(shifted, { cycleGroups }));
  assert.deepEqual(overlapping.sequenceFindings.find(f => f.code === 'cycle_camera_flatline')?.relatedShotIds,
    ['s0002','s0003','s0004']);

  // Preserving 100% static holds while varying shot size/depth (ws -> ms -> mcu -> cu) produces ZERO flatline findings.
  const staticVaried = makeBoard({
    s1: { size: 'ws' },
    s2: { size: 'ms' },
    s3: { size: 'ws', depth: { mode: 'deep', planes: ['Mina', 'empty chair'] } },
    s4: { size: 'cu', depth: { mode: 'shallow', focus: 'Mina eyes' } },
  });
  const variedReport = resolveSequenceDirecting(buildBoardDirectingContext(staticVaried, { cycleGroups }));
  assert.equal(variedReport.sequenceFindings.some(f => f.code === 'cycle_camera_flatline'), false);

  // Explicit recurring/parallel formal callback holds are preserved without cycle_camera_flatline.
  const callbackHold = { cameraWork: { technique: 'camera.static', reason: 'Recurring fixed frame callback across mornings to compare her posture.' } };
  const callbackBoard = makeBoard({
    s1: callbackHold,
    s2: callbackHold,
    s3: { ...callbackHold, depth: { mode: 'deep', planes: ['Mina', 'chair'] } },
    s4: callbackHold,
  });
  const callbackReport = resolveSequenceDirecting(buildBoardDirectingContext(callbackBoard, { cycleGroups }));
  assert.equal(callbackReport.sequenceFindings.some(f => f.code === 'cycle_camera_flatline' || f.code === 'cross_scene_setup_repeat'), false);

  // Adjacent 2-scene exact setup repeat across distinct feel/info triggers cross_scene_setup_repeat.
  const twoSceneBoard = {
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: { scenes: [{ no: 1 }, { no: 2 }] },
    SCENES: [
      { id: 's0001', scene: 1, shot: { feel: '기대', info: '문을 본다', size: 'ms', why: 'Wait.', angle: 'eye', directedFor: '1', cameraWork: { technique: 'camera.static', reason: 'Hold.' } }, moments: [{ id: 'm0', visible: 'Looks at door.' }] },
      { id: 's0002', scene: 2, shot: { feel: '실망', info: '고개를 떨군다', size: 'ms', why: 'React.', angle: 'eye', directedFor: '2', cameraWork: { technique: 'camera.static', reason: 'Hold.' } }, moments: [{ id: 'm0', visible: 'Drops head.' }] },
    ],
  };
  const twoSceneReport = resolveSequenceDirecting(buildBoardDirectingContext(twoSceneBoard));
  assert.ok(twoSceneReport.sequenceFindings.some(f => f.code === 'cross_scene_setup_repeat' && f.shotId === 's0002'));
  for (const optics of [{depth:{mode:'deep'}}, {techniques:[{id:'camera.rack-focus',from:'door',to:'eyes'}]}]) {
    const varied = structuredClone(twoSceneBoard);
    Object.assign(varied.SCENES[0].shot, optics);
    varied.SCENES[1].shot.depth = {mode:'shallow',focus:'eyes'};
    const result = resolveSequenceDirecting(buildBoardDirectingContext(varied));
    assert.equal(result.sequenceFindings.some(f => f.code === 'cross_scene_setup_repeat'), false);
  }
  const interrupted = makeBoard({s1:{size:'ms'}, s2:{size:'cu'}, s3:{size:'ms',depth:{mode:'deep',planes:['door','table']}}, s4:{size:'ws'}});
  const stale = [{cycleId:'C01',shotIds:['s0001','s0003']}];
  const result = resolveSequenceDirecting(buildBoardDirectingContext(interrupted, {cycleGroups:stale}));
  assert.equal(result.sequenceFindings.some(f => f.code === 'cross_scene_setup_repeat'), false);
});
