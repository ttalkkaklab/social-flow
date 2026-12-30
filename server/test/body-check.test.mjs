import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { compareBodies, inspectBodies } = createRequire(import.meta.url)('../../skills/storyboard/references/body-check.js');

// Crown and feet are fractions of the frame height from the top edge.
const person = (id, guide, picture, build) => ({ id, guide: { crown: guide[0], feet: guide[1] }, picture: { crown: picture[0], feet: picture[1] }, ...(build && { build }) });

test('compares each body with the guide and names what to draw again', () => {
  const father = person('father', [0.2, 0.9], [0.2, 0.9], 'match');
  assert.deepEqual(compareBodies([father, person('child', [0.4, 0.9], [0.4, 0.89], 'match')]).findings, []);
  // The child alone came out short: an edit of that one person is enough.
  const short = compareBodies([father, person('child', [0.4, 0.9], [0.5, 0.9])]);
  assert.deepEqual(short.findings, ['body_height_ratio child father 0.800']);
  assert.deepEqual(short.redo, ['child']);
  // Everyone grew: the camera moved in, so the picture is drawn again and nobody is singled out.
  const closer = compareBodies([person('father', [0.3, 0.8], [0.1, 0.9]), person('child', [0.4, 0.8], [0.2, 0.84])]);
  assert.equal(closer.redo, 'picture');
  // The right height with another build, and a figure too small to measure.
  const build = compareBodies([{ ...father, build: 'changed' }, person('far', [0.4, 0.5], [0.4, 0.6])]);
  assert.deepEqual([build.findings, build.redo, build.tooSmall], [['body_build father'], ['father'], ['far']]);
});

test('pairs a picture with its own guide and reports whether the request sent a body picture', () => {
  const files = { 'g.png': 'a', 'via.png': 'b', 'mina.png': 'p' };
  const asset = file => file && { path: file, sha256: files[file] };
  const card = { id: 's1', visual: { stagedPictures: { start: { guide: 'a' } }, stagingPreview: { start: { path: 'g.png' }, waypoints: { 2: { path: 'via.png' } } },
    guideFrames: [{ triggers: ['opening'] }, { triggers: ['reaction'], visibleSubjects: ['mina'] }] } };
  const inspect = reads => inspectBodies({ card, asset, reads, people: ['mina', 'big-mina'], panels: () => asset('mina.png'),
    sent: () => [{ id: 's1-mina-face' }, { id: 's1-big-mina-front' }],
    slots: [{ slot: 'guide-1', sha256: 'x' }, { slot: 'guide-2', sha256: 'y' }] });
  const [opening, later] = inspect([]);
  assert.deepEqual([opening.guide.path, opening.drawnFromThisGuide, opening.status], ['g.png', true, 'unread']);
  assert.deepEqual(opening.people.map(p => p.bodySent), [false, true]);
  assert.deepEqual([later.guide.path, later.people.map(p => p.id)], ['via.png', ['mina']]);
  const read = { slot: 'guide-1', sha256: 'x', guideSha256: 'a', people: [person('mina', [0.2, 0.9], [0.2, 0.9])] };
  assert.equal(inspect([read])[0].status, 'read');
  assert.equal(inspect([{ ...read, guideSha256: 'old' }])[0].status, 'stale');
});
