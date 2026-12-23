import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LiveKnowledge } from '../dist/live-knowledge.js';

test('an explicit empty knowledge base is valid, missing sources fail, and edits rebuild the searchable index', (t) => {
  const project = mkdtempSync(join(tmpdir(), 'knowledge-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  assert.deepEqual(new LiveKnowledge(project, [], 'ko').search('ginger'), []);
  assert.throws(() => new LiveKnowledge(project, ['missing.txt'], 'ko'));
  writeFileSync(join(project, 'tea.md'), 'Ginger tea is sold in fifteen sachets.');
  const first = new LiveKnowledge(project, ['tea.md'], 'ko');
  assert.equal(first.search('sachets')[0].file, 'tea.md');
  writeFileSync(join(project, 'tea.md'), 'Cinnamon tea comes in ten sachets.');
  const second = new LiveKnowledge(project, ['tea.md'], 'ko');
  assert.notEqual(first.fingerprint, second.fingerprint);
  assert.match(second.search('sachets')[0].text, /ten sachets/);
});
