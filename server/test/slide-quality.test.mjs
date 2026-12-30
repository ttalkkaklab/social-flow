import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../../skills/storyboard/references');
const { checkObjectSheet, decodePNG } = require(path.join(root, 'object-sheet.js'));
const { makeSheet } = require(path.join(root, 'object-sheet-fixture.js'));
test('sheet gate rejects frozen pixels, invisible-only changes, bad geometry and ranges', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'object-sheet-'));
  const file = path.join(dir, 'sheet.png');
  const meta = {cell:[4,4], cols:3, n:3, ranges:{1:[0,2]}};
  try {
    writeFileSync(file, makeSheet());
    assert.equal(checkObjectSheet(meta, file).pixelChange, 'pass');
    assert.throws(() => checkObjectSheet({...meta, cell:[5,4]}, file), /dimensions/);
    assert.throws(() => checkObjectSheet({...meta, ranges:{1:[1,2]}}, file), /discontinuous/);
    writeFileSync(file, makeSheet([4,4],3,3,true));
    assert.throws(() => checkObjectSheet(meta, file), /frozen/);
    writeFileSync(file, makeSheet([4,4],3,3,false,0));
    assert.throws(() => checkObjectSheet(meta, file), /frozen/);
    writeFileSync(file, makeSheet([4,4],5,5,'tail'));
    assert.throws(() => checkObjectSheet({...meta, cols:5, n:5, ranges:{1:[0,4]}}, file), /frozen/);
    assert.throws(() => decodePNG(Buffer.from('not a png')), /PNG/);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});
