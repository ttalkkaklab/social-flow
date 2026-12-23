import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import releaseTool from '../../skills/platform-guide/references/plugin-release.js';

const { MANIFESTS, releaseFiles, release } = releaseTool;

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'social-flow-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [...MANIFESTS, '.claude-plugin/marketplace.json', 'server/package.json',
    'server/package-lock.json', 'server/src/index.ts']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(resolve(import.meta.dirname, '../..', file), join(root, file));
  }
  releaseFiles(root).write('1.2.9');
  return root;
}

test('prepare one patch per release, including a version already on staging', t => {
  const root = fixture(t);
  const bases = ['1.2.8', '1.2.9'];
  assert.throws(() => release('--check', bases, root));
  assert.equal(release('--prepare', bases, root), '1.2.10');
  assert.equal(release('--prepare', bases, root), '1.2.10');
  assert.equal(release('--check', bases, root), '1.2.10');
  assert.deepEqual([...new Set(Object.values(releaseFiles(root).versions))], ['1.2.10']);
  assert.throws(() => release('--prepare', ['1.3.0'], root));
  assert.throws(() => release('--check', ['bad'], root));
});
