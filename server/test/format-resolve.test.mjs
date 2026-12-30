import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REF = resolve(HERE, '../../skills/platform-guide/references');
const RESOLVE = join(REF, 'format-resolve.js');

const run = (...args) =>
  execFileSync(process.execPath, [RESOLVE, ...args], { encoding: 'utf8' });

/** Digs the emission block out as {key: value}. */
function parseEnv(sh) {
  const out = {};
  for (const m of sh.matchAll(/:\s*"\$\{([A-Z_]+):=([^}]*)\}"/g)) out[m[1]] = m[2];
  return out;
}

test('emitted values are not empty — blocks wiring that leaks null as an empty string', () => {
  for (const key of ['shorts-9x16', 'youtube-long-16x9']) {
    const env = parseEnv(run('--format', key, '--sh'));
    for (const [k, v] of Object.entries(env)) {
      assert.notEqual(v, '', `${key}: the ${k} emission value is empty`);
    }
  }
});

test('both formats reject explicit burn-in and default to optional separate subtitles', () => {
  const { FORMATS } = require(join(REF, 'formats.js'));
  for (const format of Object.keys(FORMATS)) {
  const env = parseEnv(run('--format', format, '--sh'));
  assert.equal(env.SUB, '0');
  assert.equal(env.BURN, '0');
  assert.equal(FORMATS[format].burn, false);
  assert.ok(!FORMATS[format].outputs.includes('reel-sub.mp4'));
  assert.ok(!FORMATS[format].outputs.includes('subs.srt'));
  assert.ok(FORMATS[format].optionalOutputs.includes('subs.srt'));
  assert.throws(
    () => run('--format', format, '--burn', '1', '--sh'),
    /BURN=1.*subtitle-free/,
    'no format can enable burned captions',
  );
  }
});

test('an unknown FORMAT value does not quietly fall back to portrait', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fmt-'));
  const scenes = join(dir, 'scenes.js');
  writeFileSync(scenes, 'window.FORMAT="tiktok-9x16";window.SCENES=[];\n');
  assert.throws(() => run(scenes, '--sh'), /unknown value/);
});
