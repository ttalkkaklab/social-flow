import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStandbyFraming } from '../dist/live-idle.js';

test('checks the common camera anchor, rejects cuts and holds, and accepts a quiet blink', () => {
  const reference = Buffer.alloc(24 * 40 * 3, 130);
  const blink = Buffer.from(reference);
  blink.fill(40, 90, 150);
  const other = Buffer.alloc(reference.length, 220);
  const clip = (...frames) => Buffer.concat(frames);
  assert.deepEqual(checkStandbyFraming(clip(reference, blink, reference)), reference);
  assert.throws(() => checkStandbyFraming(clip(reference, reference)), /still frame/);
  assert.throws(() => checkStandbyFraming(clip(reference, other, reference)), /framing/);
  assert.throws(() => checkStandbyFraming(clip(other, blink, other), reference), /different shot/);
});
