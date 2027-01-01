import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import planner from '../../skills/storyboard/references/plan-shot-runs.js';

const CLI = fileURLToPath(new URL('../../skills/storyboard/references/plan-shot-runs.js', import.meta.url));

test('CLI and direct API report needs_timing on average-guessed proposals, read project route settings, and enforce shorter route and voice caps', t => {
  let cliPayload;
  try {
    execFileSync(process.execPath, [CLI], {
      input: JSON.stringify({
        hasDialogue: true,
        totalTargetSeconds: 45,
        claimedShotCount: 5,
        assumedAverageSeconds: 9,
        proposedShots: Array.from({ length: 5 }, (_, i) => ({ id: `s000${i + 1}`, summary: `Speaker talks ${i + 1}`, duration: 9 })),
      }),
      encoding: 'utf8',
    });
    assert.fail('Expected non-zero exit for missing dialogue timing');
  } catch (err) {
    assert.equal(err.status, 1);
    cliPayload = JSON.parse(err.stdout);
  }
  assert.equal(cliPayload.status, 'needs_timing');
  assert.equal(cliPayload.route.status, 'unverified');
  assert.ok(cliPayload.findings.some(f => f.code === 'route_limit_unverified'));
  assert.ok(cliPayload.findings.some(f => f.code === 'dialogue_timing_missing'));
  assert.ok(cliPayload.findings.some(f => f.code === 'average_split_guess'));

  // Shorter 8s route ceiling and 2-voice limit split runs cleanly at turn boundaries without fixed quotas.
  const tightRoute = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 8, voiceLimit: 2 },
    events: [
      { id: 't1', place: 'office', time: 'day', kind: 'dialogue', speaker: 'a', text: 'Did you check the effective date on the quarterly supply contract yet?' },
      { id: 't2', place: 'office', time: 'day', kind: 'dialogue', speaker: 'b', text: 'Legal signed off yesterday afternoon, why are you asking right now?' },
      { id: 't3', place: 'office', time: 'day', kind: 'dialogue', speaker: 'c', text: 'Wait, the header still shows last January on every page.' },
    ],
  });
  assert.equal(tightRoute.route.effectiveMaxSeconds, 8);
  assert.ok(tightRoute.recommendedRuns.every(r => r.estimatedSeconds <= 8 && r.speakers.length <= 2));
  assert.ok(tightRoute.recommendedRuns.some(r => r.boundaryKind === 'duration_cut'));
});

test('a cut kept because another face wins the shared frame survives into the recommended runs', () => {
  const join = keepCutReason => { const plan = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 14, voiceLimit: 2 },
    events: [
      { id: 'ask', place: 'room', time: 'day', kind: 'dialogue', speaker: 'son', text: 'How much do you make in an hour?' },
      { id: 'laugh', place: 'room', time: 'day', kind: 'dialogue', speaker: 'father', text: 'Not much. Why?' },
    ],
    proposedShots: [
      { id: 's1', eventIds: ['ask'] },
      { id: 's2', eventIds: ['laugh'], boundaryBefore: { kind: 'editorial_cut', keepCutReason } },
    ],
  }); return [plan.proposedEvaluation.joins[0].verdict, plan.recommendedRuns.length]; };
  for (const reason of [
    'In the shared view his face is smaller than the competing face in front.',
    'His change loses to the larger foreground face.',
    'By the door he is only a small figure.',
    '함께 잡으면 앞사람 얼굴이 더 커서 이 사람의 변화가 밀린다.',
    '공유 화면에서는 아이 얼굴이 아버지 얼굴보다 작다.',
  ]) assert.deepEqual(join(reason), ['keep', 2], reason);
  for (const reason of ['The next person speaks.', 'The red cup is smaller than the blue cup.', 'A larger face for variety.',
    'No competing face or action.', '다음 사람이 말한다.', '얼굴을 더 크게 잡는다.'])
    assert.deepEqual(join(reason), ['co_stage_candidate', 1], reason);
});

test('a reaction cut stays on the person who answers', () => {
  const plan = planner.planShotRuns({
    language: 'en',
    route: { engine: 'veo', model: 'veo-3.1', maxSeconds: 14, voiceLimit: 2 },
    events: [
      { id: 'ask', place: 'room', time: 'day', kind: 'dialogue', speaker: 'son', text: 'How much do you make in an hour?' },
      { id: 'flinch', place: 'room', time: 'day', role: 'reaction', text: 'The father flinches.', seconds: 1.5, keepCutReason: 'The son\'s head hides his face.' },
      { id: 'reply', place: 'room', time: 'day', kind: 'dialogue', speaker: 'father', text: 'Not much. Why?' },
    ],
  });
  assert.deepEqual(plan.recommendedRuns.map(r => r.eventIds), [['ask'], ['flinch', 'reply']]);
});
