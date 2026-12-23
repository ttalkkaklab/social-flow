/**
 * config.ts — the .env file under SNS_TOKEN_DIR (the key path for hosts that start the server
 * without a shell: Cowork, Claude Desktop, the ChatGPT desktop app) and the Blender binary lookup.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { loadEnvFile } from '../dist/config.js';

describe('env file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-env-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('fills unset, empty and unexpanded variables, never one the shell set', () => {
    const file = join(dir, '.env');
    writeFileSync(file, [
      '# comment',
      'SF_T_UNSET=a',
      'SF_T_EMPTY="b c"',
      "SF_T_TEMPLATE='d'",
      'export SF_T_SET=e',
      'not a line',
      '=bad',
      '',
    ].join('\n'));
    process.env.SF_T_EMPTY = '';
    process.env.SF_T_TEMPLATE = '${SF_T_TEMPLATE:-}';
    process.env.SF_T_ABSENT = '${SF_T_ABSENT}'; // a template the file does not resolve
    process.env.SF_T_SET = 'shell';

    assert.deepEqual(loadEnvFile(file), ['SF_T_UNSET', 'SF_T_EMPTY', 'SF_T_TEMPLATE']);
    assert.equal(process.env.SF_T_UNSET, 'a');
    assert.equal(process.env.SF_T_EMPTY, 'b c');
    assert.equal(process.env.SF_T_TEMPLATE, 'd');
    assert.equal(process.env.SF_T_ABSENT, undefined);
    assert.equal(process.env.SF_T_SET, 'shell');
  });

});

// npm test loads test/isolate.mjs into every file, so the developer's keys and ~/.config/social-flow stay out.
it('npm test runs every file on an empty home without the shell\'s provider keys', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(scripts.test, /node --import \.\/test\/isolate\.mjs --test /);
  const isolate = fileURLToPath(new URL('./isolate.mjs', import.meta.url));
  const seen = JSON.parse(execFileSync(process.execPath, ['--import', isolate, '-e',
    'console.log(JSON.stringify({ home: require("node:os").homedir(), keys: Object.keys(process.env).filter((k) => /^(ASTRA|GEMINI|SNS_TOKEN|SOCIAL_FLOW)_/.test(k)), blender: process.env.BLENDER ?? null }))'],
  { encoding: 'utf8', env: { ...process.env, HOME: '/real-home', ASTRA_GENAI_URL: 'http://x', GEMINI_API_KEY: 'k', SNS_TOKEN_DIR: '/real-home/sns',
    SOCIAL_FLOW_TOOLS: 'off', BLENDER: tmpdir() } }));
  assert.deepEqual([seen.keys, seen.blender, seen.home.startsWith(join(tmpdir(), 'social-flow-test-home-'))], [[], null, true]);
  assert.equal(existsSync(seen.home), false);   // removed when the process ends
});
