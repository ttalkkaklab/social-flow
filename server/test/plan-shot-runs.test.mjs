import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import planner from '../../skills/storyboard/references/plan-shot-runs.js';

const CLI = fileURLToPath(new URL('../../skills/storyboard/references/plan-shot-runs.js', import.meta.url));

test('45s office dialogue split into 14 micro-shots flags co-stageable cuts, overlaps concurrent reactions, and preserves a justified readable-date cut', () => {
  const events = [
    { id: 'e1', place: 'office', time: 'day', kind: 'dialogue', speaker: 'lead', text: '이번 분기 납품 계약서 초안 방금 올라왔는데, 발효 날짜 다시 확인해 봤어요?' },
    { id: 'e2', place: 'office', time: 'day', kind: 'action', role: 'prop', subject: 'paper', text: 'Slides the printed contract across the desk.', concurrentWith: 'e1' },
    { id: 'e3', place: 'office', time: 'day', kind: 'reaction', subject: 'minji', text: 'Minji looks down at the sheet, startled.', concurrentWith: 'e1' },
    { id: 'e4', place: 'office', time: 'day', kind: 'dialogue', speaker: 'minji', text: '네? 어제 법무팀에서 검토 끝났다고 들었는데 무슨 문제라도 있나요?' },
    { id: 'e5', place: 'office', time: 'day', kind: 'detail', subject: 'date', text: 'Printed effective date reads 2025-01-15 instead of 2026-01-15.', requiresRead: true, durationSeconds: 2.0, keepCutReason: 'Small printed date text on the contract is illegible in the two-shot desk framing.' },
    { id: 'e6', place: 'office', time: 'day', kind: 'reaction', role: 'bystander', subject: 'colleague', text: 'Colleague at neighboring desk stops typing and glances over.', concurrentWith: 'e7' },
    { id: 'e7', place: 'office', time: 'day', kind: 'dialogue', speaker: 'minji', text: '잠깐만요, 여기 상단 발효일이 작년 날짜로 잘못 찍혀 있잖아요!' },
    { id: 'e8', place: 'office', time: 'day', kind: 'dialogue', speaker: 'lead', text: '그 상태로 오늘 오후에 직인 찍혔으면 정산 일정이 통째로 꼬일 뻔했어요.' },
    { id: 'e9', place: 'office', time: 'day', kind: 'action', role: 'prop', subject: 'paper', text: 'Minji pulls the contract back and marks the header line.', concurrentWith: 'e10' },
    { id: 'e10', place: 'office', time: 'day', kind: 'dialogue', speaker: 'minji', text: '지금 바로 원본 회수하고 날짜 수정해서 십 분 안에 다시 올리겠습니다.' },
    { id: 'e11', place: 'office', time: 'day', kind: 'reaction', subject: 'lead', text: 'Lead nods once and lowers shoulders.', concurrentWith: 'e10' },
    { id: 'e12', place: 'office', time: 'day', kind: 'reaction', role: 'bystander', subject: 'colleague', text: 'Colleague exhales quietly and turns back to monitor.', concurrentWith: 'e13' },
    { id: 'e13', place: 'office', time: 'day', kind: 'dialogue', speaker: 'lead', text: '좋아요, 발송 전에 수정본 날짜란만 저한테 먼저 보여 주세요.' },
    { id: 'e14', place: 'office', time: 'day', kind: 'dialogue', speaker: 'minji', text: '네, 바로 확인 요청드리겠습니다.' },
  ];

  // 14-shot fragmented proposal: one shot per line, paper, startled face, date, and bystander.
  const proposedShots = events.map((ev, idx) => ({
    id: `s${String(idx + 1).padStart(4, '0')}`,
    eventIds: [ev.id],
    cutKind: idx === 0 ? 'scene_start' : 'editorial_cut',
    reason: `Show ${ev.subject || ev.speaker || ev.role}`,
    ...(ev.keepCutReason ? { keepCutReason: ev.keepCutReason } : {}),
  }));

  const report = planner.planShotRuns({
    language: 'ko',
    route: { engine: 'astra-genai', model: 'minimax-h3', maxSeconds: 14, voiceLimit: 2 },
    events,
    proposedShots,
  });

  assert.equal(report.route.status, 'verified');
  assert.equal(report.route.effectiveMaxSeconds, 14);
  assert.ok(report.totalPerformedSeconds > 35 && report.totalPerformedSeconds < 55);
  assert.ok(report.findings.some(f => f.code === 'fragmented_exchange_review'));
  assert.ok(report.findings.some(f => f.code === 'co_stage_candidate' && f.role === 'prop'));
  assert.ok(report.findings.some(f => f.code === 'co_stage_candidate' && f.role === 'reaction'));
  assert.ok(report.findings.some(f => f.code === 'co_stage_candidate' && f.role === 'bystander'));

  // The justified micro-legibility cut onto the printed date (s0005) is preserved, never flagged for merging.
  const intoDate = report.proposedEvaluation.joins.find(j => j.to === 's0005');
  assert.equal(intoDate.verdict, 'keep');
  assert.equal(intoDate.basis, 'visual_constraint');

  // Recommended runs stay within the 14s ceiling, preserve the isolated date insert, and co-stage reactions/props/bystanders.
  assert.ok(report.recommendedRuns.every(r => r.estimatedSeconds <= 14));
  assert.ok(report.recommendedRuns.some(r => r.eventIds.includes('e5') && r.boundaryKind === 'editorial_cut'));
  assert.ok(report.recommendedRuns.some(r => r.coStagedRoles.includes('dialogue') && r.coStagedRoles.includes('reaction')));
});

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
