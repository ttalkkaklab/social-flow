import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

import { checkStoryboard } from '../dist/storyboard.js';

const shot = (id, actor, image, extra = {}) => ({
  id, type: 'points', scene: 'studio', duration: 3,
  visual: { character: actor, bg: image, camera: { framing: `${actor} at table`, movement: 'static' } },
  shot: { size: 'mcu', angle: 'eye', composition: { position: 'center' },
    render: { mode: 'generated_video' } }, ...extra,
});
function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'shot-images-'));
  try { run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('piped checker output and storyboard adapter preserve diagnostics larger than one MiB', () => fixture(dir => {
  const scenes = Array.from({ length: 12 }, (_, i) => shot(`s${String(i + 1).padStart(4, '0')}`,
    `actor${i}`, `missing-${i}-${'x'.repeat(48000)}.png`));
  writeFileSync(join(dir, 'scenes.js'), 'window.SCENES=' + JSON.stringify(scenes) + ';');
  const cli = spawnSync(process.execPath, [resolve(import.meta.dirname, '../../skills/storyboard/references/check-scenes.js'),
    dir, '--draft', '--json'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  assert.equal(cli.status, 0, cli.stderr);
  assert.ok(Buffer.byteLength(cli.stdout) > 1024 * 1024);
  assert.equal(JSON.parse(cli.stdout).shots, 12);
  const result = checkStoryboard({ path: dir, draft: true });
  const unknown = result.contract.filter(f => f.code === 'unverified_source_image');
  assert.equal(unknown.length, 12);
  assert.equal(unknown[11].references[0].image, scenes[11].visual.bg);
}));
