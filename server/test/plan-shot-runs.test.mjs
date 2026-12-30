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
