import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { elevenLabsGenerateSchema } from '../dist/elevenlabs-client.js';
const require = createRequire(import.meta.url);
const { authorizeSpeed } = require('../../skills/produce/references/tts-speed-policy.js');
const approval = { source: 'explicit-user-request', scope: 'generation', factor: 1.2, request: 'Please read this episode at 1.2x.', requestedAt: '2026-09-12T00:00:00Z' };
function setup(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tts-speed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function save(dir, requests) { writeFileSync(path.join(dir, 'speed-authorization.json'), JSON.stringify({ version: 1, requests })); }

test('1.0 works without approval; exact scope and explicit request are required otherwise', t => {
  const dir = setup(t);
  assert.equal(elevenLabsGenerateSchema.parse({ text: 'Hello.', voiceId: 'voice', speed: 1 }).speed, 1);
  assert.equal(authorizeSpeed(dir, 'generation', 1), null);
  for (const factor of [0.88, 1.05, 1.2]) assert.throws(() => authorizeSpeed(dir, 'generation', factor), /explicit user request/);
  for (const mutation of [{ source: 'channel-profile' }, { scope: 'final' }, { factor: 1.1 }, { request: '' }, { requestedAt: 'invalid' }]) {
    save(dir, [{ ...approval, ...mutation }]);
    assert.throws(() => authorizeSpeed(dir, 'generation', 1.2), /explicit user request/);
  }
  save(dir, [approval]);
  assert.deepEqual(authorizeSpeed(dir, 'generation', 1.2), approval);
  assert.throws(() => authorizeSpeed(dir, 'final', 1.2), /explicit user request/);
});
