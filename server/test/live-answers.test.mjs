import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LiveAnswers } from '../dist/live-answers.js';
import { liveFaqCount } from '../dist/live-options.js';

test('the selected number of distinct FAQ bodies survives restart and buffered timing excludes cached answers', async (t) => {
  const project = mkdtempSync(join(tmpdir(), 'live-faq-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const scope = ['host', 'topic', 'source-hash'];
  const library = new LiveAnswers([], project, scope);
  const draft = async (n, prior) =>
    Array.from({ length: n }, (_, i) => ({
      questions: ['Question ' + (prior.length + i)],
      answer: 'Answer ' + (prior.length + i)
    }));
  for (const n of [10, 30, 50, 100]) {
    assert.equal(await liveFaqCount(String(n)), n);
    assert.equal((await library.plan(n, draft)).length, n);
  }
  await assert.rejects(liveFaqCount('20'));
  const resumed = new LiveAnswers([], project, scope);
  assert.equal((await resumed.plan(100, () => assert.fail('Redrafted existing FAQ'))).length, 100);
  resumed.recordDuration(10);
  const estimate = resumed.estimate(100, () => true, 1, 0);
  assert.equal(estimate.generationSeconds, 10);
  assert.equal(estimate.bufferSeconds, 120);
  assert.equal(Date.parse(estimate.expectedStartTime), 130000);
  const cold = new LiveAnswers([], project, ['other sources']);
  assert.equal(cold.exact('Question 1'), undefined);
  await assert.rejects(cold.plan(10, async () => []));
});

test('preflight requires every selected video to finish verification', async (t) => {
  const project = mkdtempSync(join(tmpdir(), 'preflight-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const rows = Array.from({ length: 10 }, (_, i) => ({ questions: ['Q' + i], answer: 'A' + i }));
  const library = new LiveAnswers(rows, project, []);
  const checked = [];
  const prepare = (fail) =>
    library.prepare(10, assert.fail, async (text) => {
      checked.push(text);
      if (fail && text === 'A8') throw Error('missing audio');
    });
  await assert.rejects(prepare(true), /missing audio/);
  assert.equal(checked.length, 9);
  checked.length = 0;
  assert.equal(await prepare(false), 10);
  assert.deepEqual(
    checked,
    rows.map((row) => row.answer)
  );
});
