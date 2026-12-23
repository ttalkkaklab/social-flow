import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('each external launch needs a start decision before looking up assets or credentials', () => {
  const cli = fileURLToPath(new URL('../dist/character-live.bundle.js', import.meta.url));
  const choices = JSON.parse(execFileSync(process.execPath, [cli, 'choices'], { encoding: 'utf8' }));
  assert.deepEqual(choices.choices.map(choice => choice.id), ['ready', 'preview', 'cancel']);
  assert.ok(choices.speechLanguages.some(item => item.tag === 'vi' && item.label));
  assert.deepEqual(choices.output, [720, 1280]);
  assert.equal(choices.spatialUpscale, false);
  assert.equal(choices.faceComposite, false);
  for (const destination of ['--youtube', '--tiktok']) {
    const args = [cli, 'run', '--config', '/nonexistent/session.json', destination];
    const missing = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /start choice is required/);
    const cancelled = JSON.parse(execFileSync(process.execPath, [...args, '--start', 'cancel'], { encoding: 'utf8' }));
    assert.equal(cancelled.state, 'cancelled');
  }
});
