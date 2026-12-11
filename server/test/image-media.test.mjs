import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { imagePixelHash } from '../dist/image-media.js';

test('action reference hashes preserve alpha and 16-bit detail across lossless layout changes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-pixel-test-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  function digest(format, samples) {
    const file = join(dir, 'pixel.png');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pixel_format', format, '-video_size', '1x1',
      '-i', 'pipe:0', '-frames:v', '1', '-pix_fmt', format, file], {input:Buffer.from(samples)});
    return imagePixelHash(file);
  }
  const pixel = digest('rgb24', [0, 127, 255]);
  assert.equal(digest('rgba', [0, 127, 255, 255]), pixel);
  assert.equal(digest('rgb48be', [0, 0, 127, 127, 255, 255]), pixel);
  assert.equal(digest('rgba64be', [0, 0, 127, 127, 255, 255, 255, 255]), pixel);
  assert.notEqual(digest('rgba', [0, 127, 255, 254]), pixel);
  assert.notEqual(digest('rgb48be', [0, 1, 127, 127, 255, 255]), pixel);
});
