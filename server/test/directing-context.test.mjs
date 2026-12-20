import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequenceDirectingContext, normalizeTargetFormat } from '../dist/directing-context.js';

test('buildSequenceDirectingContext excludes pose guides, preserves full moment order, and respects authoring stage', () => {
  const board = {
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2, language: 'ko' },
    STRUCTURE: {
      scenes: [{
        no: 1,
        videoDirection: { stagedAction: true, actionKind: 'solo' },
        pictureBeats: [
          { key: 'b1', action: { exchange: 'e1', phase: 'start' } },
          { key: 'b2', action: { exchange: 'e1', phase: 'change' } },
        ],
      }],
    },
  };
  const scene = board.STRUCTURE.scenes[0];
  const cards = [
    // intent_only shot (first save before directing)
    { id: 's0001', scene: 1, shot: { feel: '긴장', info: '절벽 끝을 본다' } },
    // directed v2 shot with exchange + dialogue + pose-only ECU guide
    {
      id: 's0002',
      scene: 1,
      shot: {
        feel: '분노에서 공포',
        info: '돌진 후 표정이 굳는다',
        size: 'fs',
        angle: 'low',
        directedFor: 'hash-1',
        cameraWork: { technique: 'camera.dolly-in', cue: 'lunge', target: 'hero', path: 'push in', end: 'cu on face' },
      },
      moments: [
        { id: 'm0', beatKey: 'b1', visible: 'Hero sprints along the ledge.' },
        { id: 'm1', visible: 'Hero mutters a warning.' },
        { id: 'm2', beatKey: 'b2', visible: 'Grip slips on the wet stone.' },
      ],
      visual: {
        guideFrames: [
          { triggers: ['opening'], cameraAnchor: 'start', momentIds: ['m0'], framing: { size: 'fs' }, picture: 'Full ledge' },
          { triggers: ['pose'], referenceUse: 'pose', momentIds: ['m2'], framing: { size: 'ecu' }, picture: 'Hand pose ref' },
          { triggers: ['result'], cameraAnchor: 'end', momentIds: ['m2'], framing: { size: 'cu' }, picture: 'Terrified face' },
        ],
      },
    },
  ];

  assert.equal(normalizeTargetFormat(board), 'shorts-9x16');
  assert.equal(normalizeTargetFormat({ FORMAT: 'youtube-long-16x9' }), 'youtube-long-16x9');
  assert.equal(normalizeTargetFormat({}), 'unknown');

  const ctx = buildSequenceDirectingContext(board, scene, cards, [{ cycleId: 'C01', shotIds: ['s0001', 's0002'] }]);
  assert.equal(ctx.format, 'shorts-9x16');
  assert.equal(ctx.shots[0].stage, 'intent_only');
  assert.equal(ctx.shots[0].actionEvidence, 'interval'); // stagedAction + solo without exchange
  assert.equal(ctx.shots[1].stage, 'directed');
  assert.equal(ctx.shots[1].cycleId, 'C01');
  assert.equal(ctx.shots[1].actionEvidence, 'exchange');
  assert.equal(ctx.shots[1].moments.length, 3); // dialogue moment m1 preserved
  assert.equal(ctx.shots[1].moments[0].compositionFraming?.size, 'fs');
  // Pose-only ECU guide is ignored; non-pose end guide provides CU for m2.
  assert.equal(ctx.shots[1].moments[2].compositionFraming?.size, 'cu');
  assert.equal(ctx.shots[1].closingSize, 'cu');
});
