import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { stagedFramePrompt, inOpening } = require('../../skills/storyboard/references/staged-frame-prompt.js');

// screenPeople records (location-assets.js): head position across the frame, body turn in degrees, frame-height share, depth.
const figure = (id, across, turn, depth, more = {}) => ({ id, across, turn, depth, span: 0.6, outside: false,
  where: across < 40 ? 'left of centre' : across > 60 ? 'right of centre' : 'in the centre',
  body: turn < 30 ? 'facing the camera' : turn < 115 ? 'in profile, facing screen-left' : 'with the back to the camera', ...more });

test('a start image over a staged frame names each stand-in by its place and binds that person\'s pictures', () => {
  const { prompt, unnamed, missing } = stagedFramePrompt({
    figures: [figure('king', 70, 90, 2, { color: '#914b47', gaze: 'guest' }), figure('guest', 30, 10, 4), figure('page', 50, 170, 6), figure('guard', 90, 0, 8)],
    people: { guest: { face: 'Image 3', body: 'Image 4', expression: 'Eyes lowered.' }, king: { face: 'Image 5', body: 'Image 6' },
      page: { face: 'Image 7', body: 'Image 8', back: 'Image 9' }, herald: { body: 'Image 10' } },
    opening: 'The king sits with his hands on the chair arms', objects: ['Image 11 shows the goblet prop: a footed silver cup.'],
    rules: 'Lighting: One candle.', place: 'Image 2', style: ['Photoreal.'] });
  // People are listed from screen left to screen right, whatever order the staging holds them in.
  assert.ok(prompt.indexOf('guest is the figure left of centre') < prompt.indexOf('page is the figure in the centre'));
  assert.ok(prompt.indexOf('page is the figure in the centre') < prompt.indexOf('king is the figure right of centre'));
  assert.match(prompt, /^Repaint Image 1, an untextured 3D blockout/);
  assert.match(prompt, /Three named people are in this frame with one more described after them, and nobody else\./);
  assert.match(prompt, /guest is the figure left of centre, facing the camera, about 60% of the frame height: face and hair from Image 3, body and outfit from Image 4; Eyes lowered\./);
  assert.match(prompt, /king is the figure right of centre, nearest the camera, in profile, facing screen-left, about 60% of the frame height, looking at guest: face and hair from Image 5/);
  // A body turned past profile shows no face, and its back picture gives the look when one was sent.
  assert.match(prompt, /page is the figure in the centre, with the back to the camera, .*hair and head shape from Image 7, no face shown, body and outfit seen from behind from Image 9/);
  assert.match(prompt, /The first instant: The king sits with his hands on the chair arms\. Image 11 shows the goblet prop: a footed silver cup\. Lighting: One candle\./);
  assert.match(prompt, /Take materials, colours and light from Image 2, the real place/);
  // A stand-in's colour is never named: a colour in the request came back as the person's clothing.
  assert.doesNotMatch(prompt, /#914b47|\bred\b/);
  // The stand-in the card does not name and the person the frame does not show are returned for the caller to report.
  assert.deepEqual([unnamed, missing], [['guard'], ['herald']]);
});

test('the outfit sentence points only at people whose body picture was sent', () => {
  const words = people => stagedFramePrompt({ figures: [figure('king', 70, 10, 2), figure('guest', 30, 10, 4)], people }).prompt;
  const face = { face: 'Image 2' }, body = { face: 'Image 3', body: 'Image 4' };
  assert.match(words({ king: body, guest: body }), /each person wears the outfit of their own body picture/);
  assert.match(words({ king: body, guest: face }), /each person with a body picture wears/);
  assert.doesNotMatch(words({ king: face, guest: face }), /body picture/);
});

test('a start picture draws the people its opening frame shows, not one who enters later', () => {
  const figures = [{ id: 'king', across: 0.3 }, { id: 'elia', outside: true }, { id: 'knight', outside: true, partly: true }, { id: 'orc', behind: true }];
  // Elia walks in during the shot and the orc stands behind the camera: neither is in the first instant. A shoulder
  // at the edge counts, and so does the person whose own view the frame is.
  assert.deepEqual(inOpening(figures, ['king', 'elia', 'knight', 'orc', 'jinsu'], 'jinsu'), ['king', 'knight', 'jinsu']);
});

test('optional view emits high-priority OTS and perspective anchors without changing omitted-view prompts', () => {
  const base = {
    figures: [figure('mina', 25, 160, 1.5), figure('jae', 65, 10, 4)],
    people: { mina: { face: 'Image 2', back: 'Image 3' }, jae: { face: 'Image 4', body: 'Image 5' } },
    opening: 'Jae hesitates at the doorway',
  };
  const plain = stagedFramePrompt(base).prompt;
  const objective = stagedFramePrompt({ ...base, view: { mode: 'front', perspective: 'objective' } }).prompt;
  assert.equal(objective, plain);

  const ots = stagedFramePrompt({ ...base, view: { mode: 'ots', viewerId: 'mina', subjectId: 'jae' } }).prompt;
  const otsAnchor = "Over-the-shoulder view: keep mina's near shoulder and back of head soft in the foreground while jae stays sharp and readable beyond them.";
  assert.ok(ots.includes(otsAnchor));
  assert.ok(ots.indexOf(otsAnchor) < ots.indexOf('Two named people are in this frame'));

  const otsDeep = stagedFramePrompt({ ...base, deepFocus: true, view: { mode: 'ots', viewerId: 'mina', subjectId: 'jae' } }).prompt;
  assert.ok(otsDeep.includes("near shoulder and back of head in the foreground while jae"));
  assert.ok(!otsDeep.includes('soft in the foreground'));

  const otsObserverAbsent = stagedFramePrompt({
    figures: [figure('jae', 55, 10, 4)],
    people: { jae: { face: 'Image 2', body: 'Image 3' } },
    opening: 'Jae hesitates',
    view: { mode: 'ots', viewerId: 'mina', subjectId: 'jae' },
  }).prompt;
  assert.ok(!otsObserverAbsent.includes("mina's near shoulder"));

  const reflected = stagedFramePrompt({
    ...base,
    view: { mode: 'front', perspective: 'reflection', perspectiveDetail: 'bathroom mirror' },
  }).prompt;
  assert.ok(reflected.includes('Show the subject via the reflective surface (bathroom mirror).'));
  assert.ok(!reflected.includes('keep every figure and object exactly where it stands in Image 1'));

  const prepVoyeur = stagedFramePrompt({
    ...base,
    view: { mode: 'front', perspective: 'voyeuristic', perspectiveDetail: 'through half-open blinds' },
  }).prompt;
  assert.ok(prepVoyeur.includes('Frame through half-open blinds.'));
  assert.ok(!prepVoyeur.includes('obstruction (through'));

  for (const [perspective, detail, expected] of [
    ['direct', undefined, 'The subject looks directly into the camera lens.'],
    ['voyeuristic', 'half-open doorway', 'Frame through the foreground obstruction (half-open doorway).'],
    ['diegetic', 'CCTV monitor', 'Render from the in-world camera/screen viewpoint (CCTV monitor).'],
    ['inside-object', 'car trunk', 'Frame looking out from inside the object (car trunk).'],
  ]) {
    const out = stagedFramePrompt({ ...base, view: { mode: 'front', perspective, perspectiveDetail: detail } }).prompt;
    assert.ok(out.includes(expected), perspective);
  }
});

test('stagedFramePrompt preserves count lock on obscured figures, supports transparent foreground, facial-detail ECU, and sheet relighting', () => {
  const occluded = stagedFramePrompt({
    figures: [figure('seoyeon', 30, 10, 2, { obscured: true }), figure('friend', 70, 10, 3)],
    people: { seoyeon: { face: 'Image 3', body: 'Image 4', expression: 'Eyes wet.' }, friend: { face: 'Image 5', body: 'Image 6' } },
    place: 'Image 2',
  }).prompt;
  assert.match(occluded, /Keep the occlusions in Image 1/);
  assert.match(occluded, /Two named people are in this frame, and nobody else\./);
  assert.match(occluded, /seoyeon is the figure left of centre.*only the parts visible around the obstruction from Image 3, no hidden face uncovered, body and outfit from Image 4\./);
  assert.doesNotMatch(occluded, /Eyes wet\./);
  assert.match(occluded, /friend is the figure right of centre.*face and hair from Image 5, body and outfit from Image 6\./);

  const glassFramed = stagedFramePrompt({
    figures: [figure('seoyeon', 30, 10, 2, { obscured: true })],
    people: { seoyeon: { face: 'Image 3', body: 'Image 4', expression: 'Holding back tears.' } },
    transparentForeground: true,
    place: 'Image 2',
    ownLight: true,
  }).prompt;
  assert.match(glassFramed, /One named person is in this frame, and nobody else\./);
  assert.match(glassFramed, /Holding back tears\./);
  assert.match(glassFramed, /discard their flat even studio lighting and grey backdrop/i);
  assert.match(glassFramed, /overriding its baseline exposure and brightness/i);

  const eyeEcu = stagedFramePrompt({
    figures: [{ id: 'seoyeon', across: 50, turn: 0, depth: 1, span: 1.2, outside: true, partly: true, where: 'in the centre', body: 'facing the camera' }],
    people: { seoyeon: { face: 'Image 2', expression: 'Tear-glazed trembling pupils.' } },
    facialDetailOnly: true,
  }).prompt;
  assert.doesNotMatch(eyeEcu, /no face is in it/i);
});
