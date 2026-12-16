import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { png } from './workflow-fixture.mjs';
import { ideogramGenerateSchema, ideogramEditSchema, generateIdeogramImage } from '../dist/ideogram-local.js';

// A stand-in for the venv python: it records the worker request, writes a PNG and replies as the worker does.
function fakeRuntime(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ideogram-'));
  const model = path.join(dir, 'model'), python = path.join(dir, 'python');
  fs.mkdirSync(model);
  fs.writeFileSync(path.join(model, 'model_index.json'), JSON.stringify({ _class_name: 'Ideogram46Pipeline' }));
  fs.writeFileSync(python, `#!${process.execPath}
const fs = require('node:fs');
const request = JSON.parse(fs.readFileSync(0, 'utf8'));
fs.writeFileSync(${JSON.stringify(path.join(dir, 'request.json'))}, JSON.stringify({ argv: process.argv.slice(2), request }));
if (request.prompt.includes('too long')) { console.log(JSON.stringify({ error: 'ValueError: prompt has 2300 tokens, exceeds 2048' })); process.exit(1); }
fs.writeFileSync(request.output, Buffer.from(${JSON.stringify(png.toString('base64'))}, 'base64'));
console.log(JSON.stringify({ width: request.width ?? 1, height: request.height ?? 1, load_seconds: 1, generate_seconds: 2 }));
`, { mode: 0o755 });
  process.env.IDEOGRAM46_PYTHON = python;
  process.env.IDEOGRAM46_MODEL_PATH = model;
  t.after(() => { delete process.env.IDEOGRAM46_PYTHON; delete process.env.IDEOGRAM46_MODEL_PATH; fs.rmSync(dir, { recursive: true, force: true }); });
  return { dir, model, sent: () => JSON.parse(fs.readFileSync(path.join(dir, 'request.json'), 'utf8')) };
}

test('steps default to 10 for text, 4 with snapback for one source, 12 without it for extra references', () => {
  assert.equal(ideogramGenerateSchema.parse({ prompt: 'a cup' }).steps, 10);
  assert.deepEqual(ideogramEditSchema.parse({ prompt: 'blue cup', imagePath: '/a.png' }), { prompt: 'blue cup', imagePath: '/a.png', steps: 4, snapback: true });
  const composed = ideogramEditSchema.parse({ prompt: 'two people', imagePath: '/frame.png', refImagePaths: ['/face.png'] });
  assert.equal(composed.steps, 12);
  assert.equal(composed.snapback, false);
  assert.equal(ideogramEditSchema.parse({ prompt: 'sky', imagePath: '/a.png', steps: 12, snapback: false }).steps, 12);
  assert.equal(ideogramGenerateSchema.safeParse({ prompt: 'x', width: 1080, height: 1920 }).success, false);
  assert.equal(ideogramEditSchema.safeParse({ prompt: 'x', imagePath: '/a.png', width: 1024 }).success, false);
});

test('the worker gets the request, a chosen seed and the pictures in order, and its refusal comes back as a failure', async t => {
  const runtime = fakeRuntime(t);
  const outputPath = path.join(runtime.dir, 'out');
  fs.mkdirSync(outputPath);
  const source = path.join(runtime.dir, 'source.png');
  fs.writeFileSync(source, png);
  const result = await generateIdeogramImage(ideogramEditSchema.parse({ prompt: 'blue cup', imagePath: source, outputPath, filename: 'edit.png' }));
  assert.equal(result.success, true, result.error);
  assert.equal(result.imagePath, path.join(outputPath, 'edit.png'));
  const { argv, request } = runtime.sent();
  assert.equal(argv[1], runtime.model);
  assert.match(argv[0], /skills\/_shared\/ideogram46-worker\.py$/);
  assert.deepEqual([request.steps, request.snapback, request.references], [4, true, [source]]);
  assert.equal(request.seed, result.seed);
  assert.ok(Number.isInteger(request.seed));
  const refused = await generateIdeogramImage(ideogramGenerateSchema.parse({ prompt: 'too long', outputPath, filename: 'long.png' }));
  assert.equal(refused.success, false);
  assert.match(refused.error, /exceeds 2048/);
  delete process.env.IDEOGRAM46_PYTHON;
  const unconfigured = await generateIdeogramImage(ideogramGenerateSchema.parse({ prompt: 'a cup', outputPath, filename: 'none.png' }));
  assert.match(unconfigured.error, /ideogram46\.json/);
});
