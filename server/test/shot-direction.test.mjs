import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const direction = require('../../skills/storyboard/references/shot-direction.js');

test('unknown timing never creates an invented duration or cumulative clock', () => {
  const values = [undefined, 0, -1, NaN, Infinity, '3', null];
  for (const duration of values) assert.equal(direction.secondsOf({ duration }), null);
  assert.equal(direction.secondsOf({ duration: 1.25 }), 1.25);
  const html = direction.timeline([{ duration: 1.25 }, {}, { duration: 2 }], 'en');
  assert.match(html, /Unknown 1/);
  assert.doesNotMatch(html, /Planned total|NaN|Infinity/);
  assert.match(html, /length unknown/);
  assert.match(direction.timeline([{ duration: 1.25 }, { duration: 2 }], 'en'), /Planned total 3.25s/);
  const scenes = Object.freeze([Object.freeze({type:'cover',duration:3}), Object.freeze({type:'outro'})]);
  const doc = Object.freeze({outro:Object.freeze({seconds:9})});
  assert.match(direction.timeline(scenes, 'en', doc), /Planned total 12s/);
  assert.match(direction.timeline(scenes, 'en', doc), /Shot 2: 9s/);
  assert.match(direction.summary(scenes[1], 1, scenes[0], 'en', doc), /Planned 9s/);
  assert.match(direction.timeline(scenes, 'en', {outro:{seconds:'9'}}), /Unknown 1/);
});

test('playback links keep original shot numbers when an outro precedes an interleaved b-roll', () => {
  const scenes = [{ type: 'cover', duration: 3 }, { type: 'outro' }, { type: 'points' }, { type: 'broll', after: 2 }];
  assert.deepEqual(direction.playbackEntries(scenes).map(entry => entry.i), [0, 2, 3, 1]);
  assert.deepEqual([...direction.timeline(scenes, 'en').matchAll(/href="#shot-(\d+)"/g)].map(m => +m[1]), [1, 3, 4, 2]);
  scenes.push({type:'broll', after:2}, {type:'broll', after:100});
  assert.deepEqual(direction.playbackEntries(scenes).map(e=>e.i), [0,2,3,4,5,1]);
  assert.deepEqual(direction.playbackEntries(scenes).filter(e=>e.unscheduled).map(e=>e.i), [5]);
});
test('summary is read-only, escaped, visibly labeled and links to keyboard-accessible details', () => {
  const scene = Object.freeze({ duration: 4, transition: 'cut',
    shot: Object.freeze({ cutType: 'reaction' }),
    visual: Object.freeze({ camera: Object.freeze({ movement: 'dolly in' }) }),
    edit: Object.freeze({ continuity: '<script>alert(1)</script>' }) });
  const before = JSON.stringify(scene);
  const html = direction.summary(scene, 2, {}, 'en');
  assert.match(html, /href="#direction-shot-3"/);
  assert.match(html, />Dolly</);
  assert.match(html, />Reaction</);
  assert.match(html, /Planned 4s/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.equal(JSON.stringify(scene), before);
});

test('the direction plan reads as counts: scene order, runs, lengths by size and copied reasons', () => {
  const shot = (id, size, move, duration, why, extra = {}) => ({ id, scene: 1, duration, shot: { size, angle: 'eye', why,
    techniques: move ? [{ id: 'camera.' + move, reason: 'm ' + id }] : [] }, visual: { camera: move ? { movement: move === 'static' ? 'static' : 'dolly in' } : {} }, ...extra });
  const win = { SCENES: [shot('s0001', 'ls', 'dolly-in', 4, 'the room'), shot('s0002', 'cu', 'static', 2, 'same', { narration: [{ tts: 'x' }] }),
    shot('s0003', 'cu', 'static', 2, 'same'), shot('s0004', 'insert', 'static', 2, 'same', { performance: [{ kind: 'action' }, { kind: 'action' }, { kind: 'speech' }] }),
    { id: 's0005', scene: 2, duration: 3, shot: { size: 'ms' }, visual: {} }] };
  const before = JSON.stringify(win), facts = direction.facts(win);
  assert.equal(JSON.stringify(win), before, 'reading changes nothing');
  assert.deepEqual([facts.shots, facts.seconds, facts.sizes, facts.moves], [5, 13, { ls: 1, cu: 2, '-': 1, ms: 1 }, { 'dolly-in': 1, static: 3, unset: 1 }]);
  assert.deepEqual(facts.scenes[0], { scene: 1, seconds: 10, widest: 'ls', present: [], alone: 0, shots: ['s0001 ls eye dolly-in 4s', 's0002 cu eye static 2s line', 's0003 cu eye static 2s', 's0004 - eye static 2s'] });
  assert.deepEqual(facts.runs, { size: [{ value: 'cu', shots: 2, from: 's0002', to: 's0003' }], held: [{ value: 'held', shots: 3, from: 's0002', to: 's0004' }] });
  assert.deepEqual(facts.lengths.bySize.map((row) => [row.size, row.shots, row.median]), [['ls', 1, 4], ['ms', 1, 3], ['cu', 2, 2], ['-', 1, 2]]);
  assert.deepEqual([facts.lengths.common[0], facts.lengths.longest[0]], [{ seconds: 2, shots: 3 }, { id: 's0001', seconds: 4, actions: 0, lines: 0 }]);
  assert.deepEqual(facts.reasons, { copied: [{ field: 'shot.why', text: 'same', shots: ['s0002', 's0003', 's0004'] }], sizeWithoutWhy: ['s0005'], whyEqualsViewReason: [] });
  // A sentence shared by two shots is listed in the reading, and reported as a copy only from three.
  assert.deepEqual(direction.copiedReasons(win.SCENES.slice(0, 3)), []);
  assert.equal(direction.copiedReasons(win.SCENES)[0].shots.length, 3);
  // Held shots are counted by size; only a wide hold with no reason of its own is listed.
  assert.deepEqual(facts.held, { sizes: { cu: 2, '-': 1 }, wideWithoutReason: [], copiedReason: [] });
  const hold = (id, size, reason) => ({ id, shot: { size, techniques: [{ id: 'camera.static', ...(reason ? { reason } : {}) }] }, visual: { camera: { movement: 'static' } } });
  assert.deepEqual(direction.held([hold('s0001', 'ls'), hold('s0002', 'fs', 'the frame he walks out of'), hold('s0003', 'cu'), hold('s0004', 'els')]),
    { sizes: { ls: 1, fs: 1, cu: 1, els: 1 }, wideWithoutReason: ['s0001', 's0004'], copiedReason: [] });
});

test('the board digest counts who is in frame, the widest shot of each scene and the shots that carry a line', () => {
  const shot = (id, scene, size, character, extra = {}) => ({ id, scene, shot: { size, angle: 'eye' }, visual: { character, ...extra.visual }, narration: extra.line ? [{ tts: 'x' }] : [] });
  const win = { SCENES: [shot('s0001', 1, 'ms', ['a', 'b'], { line: true }), shot('s0002', 1, 'mcu', ['a'], { line: true }),
    shot('s0003', 2, 'ls', [{ id: 'a' }], { visual: { bystanders: ['c'], extras: 'four children chase a ball' } })] };
  const facts = direction.facts(win);
  assert.deepEqual(facts.people, { onScreen: { 2: 2, 1: 1 }, extras: 1, withLine: 2, withoutLine: 1 });
  assert.deepEqual(facts.scenes.map((row) => [row.widest, row.present, row.alone]), [['ms', ['a', 'b'], 1], ['ls', ['a', 'c'], 0]]);
  assert.deepEqual(direction.digest(win).slice(0, 4), [
    '3 shots — on screen: one 1 · two 2 · with extras 1 — a line in 2, none in 1',
    'one person framed where the scene has several: scene 1 1/2',
    // Sizes without moves: the move was never chosen, so the model decides the camera there.
    'sizes ms 1 · mcu 1 · ls 1 — angles eye 3 — moves not chosen 3',
    'widest shot of each scene: ls in 2 · ms in 1']);
  // A board with only its story written has nothing to count yet.
  assert.deepEqual(direction.digest({ SCENES: [{ id: 's0001', scene: 1 }] }), []);
});

test('the digest counts video shots whose camera move was never chosen; a card has no camera to choose', () => {
  const shot = (id, mode, movement) => ({ id, scene: 1, shot: { size: 'ms', angle: 'eye', render: { mode } }, visual: movement ? { camera: { movement } } : {} });
  const win = { SCENES: [shot('s0001', 'generated_video', 'static'), shot('s0002', 'generated_video'), shot('s0003', 'generated_video'), shot('s0004', 'editorial_html')] };
  assert.equal(direction.digest(win)[0], 'sizes ms 4 — angles eye 4 — moves static 1 · not chosen 2');
  win.STRUCTURE = {scenes:[{no:1,directionDefaults:{camera:'camera.dolly-in'}}]};
  assert.deepEqual(direction.facts(win).moves, {static:1,'dolly-in':2,'-':1});
  const warnings = require('../../skills/storyboard/references/production-mode.js').cameraDirectionWarnings(win.SCENES,win.STRUCTURE.scenes);
  assert.ok(!warnings.some(w => /camera-plan-missing|camera-purpose-missing.*shot [23]/.test(w)));
});

test('review flags a fixed camera with a follow instruction and a repeated angle across different subjects', () => {
  const {cameraDirectionWarnings} = require('../../skills/storyboard/references/production-mode.js');
  const cards = ['runner','coach','shoes'].map(subject => ({scene:1, shot:{angle:'eye',render:{mode:'generated_video'}},
    visual:{camera:{movement:'static',purpose:'Follow the runner to the line.',view:{subject,mode:'front'}}}}));
  const warnings = cameraDirectionWarnings(cards,[]);
  assert.ok(warnings.some(note => note.includes('camera-hold-or-follow')));
  assert.ok(warnings.some(note => note.includes('camera-view-repeated')));
  cards[2].shot.angle = 'low';
  assert.ok(!cameraDirectionWarnings(cards,[]).some(note => note.includes('camera-view-repeated')));
});

test('held beat review exposes actions and lines at any scale before references are chosen', () => {
  const card = (id, size, movement, reason) => ({ id, scene: 1, summary: 'She looks up.',
    shot: { size, render: { mode: 'generated_video' }, techniques: [{ id: movement, reason }] },
    visual: { camera: { movement: movement.replace('camera.', '').replace('-', ' '), purpose: 'Her gaze' } },
    narration: [{ tts: 'Two moons?' }] });
  const board = { SCENES: [card('a', 'mcu', 'camera.static'), card('b', 'ls', 'camera.static', 'Both witnesses react together.'),
    card('c', 'ms', 'camera.dolly-out')] };
  assert.deepEqual(direction.facts(board).heldBeats.map(({id, action, dialogue}) => [id, action, dialogue]),
    [['a', 'She looks up.', ['Two moons?']]]);
  assert.ok(direction.digest(board).some(line => line.includes('direction.heldBeats')));
  Object.assign(board.SCENES[2].visual.camera, { cue: 'on her question', path: 'back through the ferns', end: 'both moons' });
  const [moving] = direction.facts(board).movingBeats;
  assert.deepEqual([moving.id, moving.move, moving.cue, moving.path, moving.end],
    ['c', 'camera.dolly-out', 'on her question', 'back through the ferns', 'both moons']);
  assert.ok(direction.digest(board).some(line => line.includes('direction.movingBeats')));
  delete board.SCENES[2].visual.camera.movement;
  assert.equal(direction.facts(board).movingBeats[0].move, 'camera.dolly-out');
  board.SCENES[2].shot.techniques = [];
  board.SCENES[2].visual.camera.movement = 'tracking alongside the rider';
  assert.equal(direction.facts(board).movingBeats[0].move, 'tracking alongside the rider');
  delete board.SCENES[0].shot.render;
  assert.equal(direction.facts(board).heldBeats[0].id, 'a');
  board.SCENES[0].shot.render = { mode: 'motion_html' };
  assert.deepEqual(direction.facts(board).heldBeats, []);
});

test('accent review keeps moving and held actions, named cues and surrounding speech in order', () => {
  const accent = {id: 'camera.impact-shake', on: 'the crate landing', reason: 'Feel its weight.'};
  const board = {SCENES: [
    {id: 'a', scene: 1, summary: 'The hand arrives late.', shot: {techniques: [{id: 'camera.dolly-in'}]}},
    {id: 'b', scene: 1, performance: [{kind: 'action', text: 'The crate lands.'}], narration: [{tts: 'Here.'}],
      shot: {render: {mode: 'generated_video'}, techniques: [accent]}},
    {id: 'c', summary: 'Title', shot: {render: {mode: 'motion_html'}}}
  ]};
  assert.deepEqual(direction.facts(board).accentReview, [
    {id: 'a', scene: 1, action: 'The hand arrives late.', dialogue: [], accents: []},
    {id: 'b', scene: 1, action: 'The crate lands.', dialogue: ['Here.'], accents: [accent]}
  ]);
});

test('a copied action or title does not justify a held camera across the direction reports', () => {
  const { cameraDirectionWarnings } = require('../../skills/storyboard/references/production-mode.js');
  const cards = ['The last walker drops behind.', 'Meeting the guide'].map((purpose, i) => ({
    id: 's' + i, scene: 1, shot: { size: 'ws', editorialFraming: 'Meeting the guide', render: { mode: 'generated_video' } },
    performance: [{ kind: 'action', text: 'The last walker drops behind.' }],
    visual: { camera: { movement: 'static', purpose } }
  }));
  assert.deepEqual(direction.held(cards).wideWithoutReason, ['s0', 's1']);
  cards[1].shot.size = 'mcu';
  assert.deepEqual(direction.facts({SCENES: cards}).held.copiedReason, ['s0', 's1']);
  assert.equal(cameraDirectionWarnings(cards, []).filter(note => note.includes('camera-purpose-action-copy')).length, 2);
  cards[0].shot.techniques = [{ id: 'camera.static', reason: cards[0].performance[0].text }];
  assert.deepEqual(direction.facts({ SCENES: cards }).heldBeats.map(beat => beat.id), ['s0', 's1']);
  cards[0].shot.techniques = [{ id: 'camera.static', reason: 'Both doorways remain visible until the walker clears the second one.' }];
  assert.deepEqual(direction.held(cards).copiedReason, ['s1']);
  assert.deepEqual(direction.facts({ SCENES: cards }).heldBeats.map(beat => beat.id), ['s1']);
});

test('review reads the saved timeline action, visual action and displayed title', () => {
  const { cameraDirectionWarnings } = require('../../skills/storyboard/references/production-mode.js');
  const cards = [
    { id: 'timed', timeline: { action: 'She crosses the road.' } },
    { id: 'untimed', visual: { action: 'The gap widens.' } },
    { id: 'titled', title: 'Last in line' }
  ].map(card => {
    const reason = card.timeline?.action || card.visual?.action || card.title;
    return { ...card, shot: { size: 'ws', render: { mode: 'generated_video' }, techniques: [{ id: 'camera.static', reason }] },
      visual: { ...card.visual, camera: { movement: 'static' } } };
  });
  const report = direction.facts({ SCENES: cards });
  assert.deepEqual(report.held.copiedReason, ['timed', 'untimed', 'titled']);
  assert.deepEqual(report.heldBeats.map(beat => [beat.action, beat.title]),
    [['She crosses the road.', undefined], ['The gap widens.', undefined], [undefined, 'Last in line']]);
  assert.equal(cameraDirectionWarnings(cards, []).filter(note => note.includes('camera-purpose-action-copy')).length, 3);
});

test('a copied hold receives one review cue even when an angle has its own rationale', () => {
  const { cameraDirectionWarnings } = require('../../skills/storyboard/references/production-mode.js');
  const shot = { shot: { editorialFraming: 'The silent reply', render: { mode: 'generated_video' },
    techniques: [{ id: 'camera.high-angle', reason: 'See both palms from above.' }] },
    visual: { camera: { movement: 'static', purpose: 'The silent reply.' } } };
  const copied = () => cameraDirectionWarnings([shot], []).filter(note => note.includes('camera-purpose-action-copy'));
  assert.equal(copied().length, 1);
  assert.match(copied()[0], /preceding cue/);
  delete shot.visual.camera.purpose;
  shot.shot.techniques.push({ id: 'camera.static', reason: 'The silent reply.' });
  assert.match(copied()[0], /preceding cue/);
  shot.shot.techniques[1].reason = 'Keep both hands visible as she pockets the letter.';
  assert.deepEqual(copied(), []);
});

test('writing feedback identifies incompatible camera instructions before shot images', () => {
  const cards = [
    ['static', 'camera.dolly-out', 'Hold a close-up.'],
    ['static', 'camera.static', 'Tilt from the falling drops to both palms.'],
    ['static', 'camera.static', 'Rise with his gaze from the reflection to her face.'],
    ['static', 'camera.static', 'She tilts her head. Cut to the brooch. Shift focus to her face.'],
  ].map(([movement,id,action],i) => ({ id:'shot-'+i, scene:1, visual:{camera:{movement}},
    shot:{render:{mode:'generated_video'},techniques:[{id,reason:'Keep the doorway visible.'}],videoDesign:{action}} }));
  const board = { SCENES:cards };
  assert.deepEqual(direction.facts(board).cameraConflicts.map(row => row.id), ['shot-0','shot-1','shot-2']);
  assert.match(direction.digest(board).join(' '), /shot-1.*Tilt from the falling drops/);
});
