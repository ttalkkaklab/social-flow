import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {plan, shotRows, takesOf} from '../../skills/join-cut-videos/references/join-takes.mjs';

const TOOL = path.resolve(import.meta.dirname, '../../skills/join-cut-videos/references/join-takes.mjs');
const FRAME = 2000;                                                   // samples of one frame at 24 fps
const info = {a: {frames: 200}, b: {frames: 200}};
const A = {shot: 'A', file: 'a', in: 20, out: 100}, B = {shot: 'B', file: 'b', in: 30, out: 90};
const joined = (join, inside) => plan({cuts: [A, {...B, join}]}, info, 24, inside);

test('only a hold makes the film longer, and a take keeps its picture and its sound together', () => {
  assert.equal(joined().frames, 140);
  assert.equal(joined({picture: 'dissolve', frames: 15}).frames, 140);
  assert.equal(joined({lead: 12, tail: 6}).frames, 140);
  const black = joined({picture: 'black', out: 35, hold: 10, in: 28});
  assert.equal(black.frames, 150);
  assert.deepEqual(black.cuts.map(c => c.at), [0, 90]);
  assert.deepEqual([black.rows[0].fadeOut, black.rows[1].fadeIn], [35 * FRAME, 28 * FRAME]);
  const early = joined({lead: 12}).rows[1], late = joined({tail: 24}).rows;
  assert.deepEqual([early.at, early.in, early.fadeIn], [68, 18, 6 * FRAME]);
  assert.deepEqual([late[0].out, late[1].fadeIn], [124, 480]);
});

test('a list that cannot be made is refused, one line for each cause', () => {
  const refused = (join, count = 1) => assert.equal(joined(join).fail.length, count, JSON.stringify(join));
  // More than the take or the shot has, a kind of edit that is not made, a length that is missing or not a whole frame, a field nobody reads.
  for (const join of [{tail: 101}, {lead: 31}, {picture: 'dissolve', frames: 61}, {picture: 'black', out: 81}, {picture: 'black', in: 61},
    {picture: 'whip'}, {picture: 'dissolve'}, {picture: 'black'}, {lead: -6}, {picture: 'dissolve', frames: 7.5}, {length: 8}, {picture: 'cut', frames: 8}])
    refused(join);
  refused({picture: 'dissolve', frames: 12, tail: 12});               // it would end inside the dissolve and hold nothing
  refused({picture: 'dissolve', frames: 12, tail: 13}, 0);
  const lists = [
    [{...A, join: {lead: 2}}],                                        // nothing stands before the first shot
    [A, {...B, file: 'x'}, A],                                        // a row without a take does not hide the others
    [A, {...B, sounds: []}],
    [{...A, out: 201}, B],
    [{...A, out: 24}, {...B, join: {lead: 12}}],                      // sound before the film starts, and after it ends
    [A, {...B, in: 0, out: 8, join: {tail: 24}}],
    [A, {...B, out: 50, join: {picture: 'dissolve', frames: 15}}, {...A, in: 110, out: 150, join: {picture: 'black', out: 10}}],
    [A, {...A, in: 90, out: 120, join: {tail: 12}}],                  // the same stretch twice at once
    [A, {...B, gainDb: '3'}],
  ];
  for (const cuts of lists) assert.equal(plan({cuts}, info).fail.length, 1, JSON.stringify(cuts));
  for (const cuts of lists.slice(4, 6)) assert.equal(plan({cuts}, info, 24, undefined, 3).fail.length, 0, 'the film around an excerpt has that sound');
  assert.match(plan({cuts: [A, {...B, join: {tail: 101}}]}, info, 24, undefined, 15).fail[0], /^15 /);
});

test('inside one scene the picture cuts straight unless the list holds the words of the user', () => {
  const inside = () => true, dissolve = asked => joined({picture: 'dissolve', frames: 4, asked}, inside).fail.length;
  assert.deepEqual([undefined, true, ' ', '여기는 천천히 넘어가게 해줘'].map(dissolve), [1, 1, 1, 0]);
  assert.equal(joined({lead: 20}, inside).fail.length, 0);
});

test('a take that runs on is left alone, also under a cutaway', () => {
  const next = {shot: 'A', file: 'a', in: 100, out: 120};
  assert.equal(plan({cuts: [A, next]}, info).rows[0].fadeOut, 0);
  const under = plan({cuts: [A, {...B, in: 30, out: 40, join: {tail: 10}}, {...next, in: 110}]}, info);
  assert.deepEqual([under.rows[0].fadeOut, under.rows[2].fadeIn, under.fail.length], [0, 0, 0]);
});

test('each board shot gets one row; a hold, a card or another stretch counts to the shot before it', () => {
  const cards = ['s1', 's2', 's3'].map((id, card) => ({id, card}));
  const cuts = [{shot: 's1', file: 'a', in: 0, out: 30, at: 0}, {shot: 's2', file: 'b', in: 0, out: 24, at: 30}, {shot: 's1', file: 'a', in: 36, out: 54, at: 54},
    {shot: 'card', file: 'c', in: 0, out: 24, at: 72}, {shot: 's3', file: 'd', in: 5, out: 53, at: 112}];
  assert.deepEqual(shotRows({cuts, frames: 160}, cards).map(r => [r.card, r.start, r.frames, r.in, r.out]), [[0, 0, 30, 0, 30], [1, 30, 82, 0, 24], [2, 112, 48, 5, 53]]);
  const lent = [{shot: 's1', file: 'a', in: 0, out: 30, at: 0}, {shot: 's2', file: 'b', in: 90, out: 102, at: 30}, {shot: 's1', file: 'a', in: 30, out: 60, at: 42},
    {shot: 's2', file: 'b', in: 0, out: 72, at: 72}, {shot: 's3', file: 'd', in: 0, out: 48, at: 144}];
  const spans = cuts => shotRows({cuts, frames: 192}, cards).map(r => [r.start, r.in, r.out]);
  assert.deepEqual(spans(lent), [[0, 0, 60], [72, 0, 72], [144, 0, 48]]);                  // the next shot lends a cutaway,
  assert.deepEqual(spans(lent.with(1, {...lent[1], file: 'e', in: 0, out: 12})), spans(lent));      // from another of its takes too;
  assert.deepEqual(spans(lent.with(3, {...lent[3], in: 102, out: 174}))[1], [30, 90, 174]);         // here the two shots alternate
  assert.deepEqual(shotRows({cuts: lent, frames: 192}, cards)[1].used.map(u => u.in), [0, 90, 0]);
  const lookBack = [['s1', 'a', 0], ['s2', 'b', 24], ['s3', 'd', 0], ['s1', 'a', 30], ['s2', 'b', 0]].map(([shot, file, from], i) => ({shot, file, in: from, out: from + 24, at: i * 24}));
  assert.deepEqual(spans(lookBack).map(([start]) => start), [0, 24, 48]);                          // what comes back at the end was not lent
  assert.throws(() => shotRows({cuts: cuts.slice(0, 4), frames: 96}, cards), /s3 is on the board but not in the list/);
  assert.throws(() => shotRows({cuts: cuts.slice(1), frames: 130}, cards), /opens with s2/);
});

test('a shot plays the checked selection, then an unchanged pin, then its card, then the review page', t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-takes-of-')));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  for (const name of ['chosen', 'upscaled', 'pin', 'card', 'review', 'new']) fs.writeFileSync(path.join(dir, `${name}.mp4`), name);
  const onCard = {visual: {video: {clip: 'card.mp4'}}}, unit = {shotIds: ['a']};
  const open = ({shot = {}, doc, candidates = [], pin, selected = {status: 'unverified'}, takes = []}) => {
    const s = {id: 'a', narration: [], ...shot};
    const report = {candidates, pinnedTakes: pin ? {'1-a': {...unit, clip: 'pin.mp4', sha256: createHash('sha256').update('pin').digest('hex'), ...pin}} : {},
      selectedPartVideos: {'1-a': {...unit, ...selected}}, sceneTakes: {'1-a': {...unit, takes}}};
    return [takesOf({SCENES: [s], SB_DOC: doc}, report, dir), s];
  };
  const use = options => { const [takes, s] = open(options); return takes.use(s); }, used = options => path.basename(use(options).file, '.mp4');
  assert.equal(used({shot: onCard, selected: {status: 'selected', selection: 'edit', clip: 'chosen.mp4'}}), 'chosen');
  assert.equal(used({selected: {status: 'selected', selection: 'user', clip: 'chosen.mp4', delivery: {clip: 'upscaled.mp4'}}}), 'upscaled');
  assert.equal(used({shot: onCard, pin: {}}), 'pin');                 // the board changed after the user chose
  assert.equal(used({shot: onCard, pin: {sha256: '0'}}), 'card');     // the file changed, was refused, or was chosen for another shot list
  assert.equal(used({shot: onCard, pin: {}, candidates: [{rejectedClip: 'pin.mp4'}]}), 'card');
  assert.equal(used({shot: onCard, pin: {shotIds: ['a', 'b']}}), 'card');
  assert.equal(used({shot: onCard, pin: {planId: 'p'}, candidates: [{planId: 'p', otherLines: true}]}), 'card'); // its acting changed since
  assert.equal(used({shot: onCard, pin: {planId: 'p'}, candidates: [{planId: 'p', otherPicture: true}]}), 'card');
  assert.match(use({shot: onCard, pin: {planId: 'p'}, candidates: [{planId: 'p', otherPicture: true}]}).by, /no longer matches/);
  assert.equal(used({doc: {shotReviewClips: {a: ['x', 'review.mp4']}}}), 'review');
  const trimmed = {...onCard, edit: {in: 1}};                         // a trim belongs to the file it was set on
  assert.deepEqual(['chosen', 'card'].map(name => use({shot: trimmed, selected: {status: 'selected', selection: 'edit', clip: `${name}.mp4`}}).trim), [{}, {in: 1}]);
  assert.equal(open({candidates: [{rejectedClip: 'pin.mp4'}]})[0].rejected(path.join(dir, 'pin.mp4')), true);

  const other = {clip: 'new.mp4', shotIds: ['z'], dialogue: [{text: 'other'}], dialogueChecks: [{deletions: 1}]};
  const [takes, s] = open({candidates: [other], takes: [{clip: 'new.mp4', scope: 'previous', at: 1}, {clip: 'review.mp4', scope: 'scene', at: 2}]});
  assert.equal(takes.others(s, null).length, 1);
  assert.equal(takes.mark(s, path.join(dir, 'new.mp4')), 'made for z; its words were wrong when checked; other words than the board: other');
});

test('takes become a list, a sheet, a film with its receipt and one file for every card', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-join-')));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const episode = name => {
    const board = path.join(root, name, 'storyboard');
    fs.mkdirSync(board, {recursive: true});
    const shots = [1, 2, 3].map(i => ({id: `s000${i}`, type: 'shot', scene: i === 1 ? 1 : 2, visual: {clip: `t${i}.mp4`}, sound: {audioSource: 'video'}, ...(i === 3 ? {narration: [{tts: 'Now.'}]} : {})}));
    const scenes = [{no: 2, time: 'Years later', timeCue: 'A grey braid.', exitTransition: {transition: 'dip:white'}}, {no: 1, time: 'Evening'}];
    fs.writeFileSync(path.join(board, 'scenes.js'), `window.STRUCTURE=${JSON.stringify({sequences: [{scenes: [1, 2]}], scenes})};window.SCENES=${JSON.stringify(shots)};window.MUSIC={$timeline:[{start:{shotId:"s0001"}}]};`);
    return board;
  };
  const board = episode('one'), other = episode('two'), work = path.join(root, 'work'), take = i => path.join(board, `t${i}.mp4`);
  const opens = ['volume=0:enable=lt(t\\,0.06)', 'volume=0:enable=lt(t\\,0.06)', 'volume=0:enable=lt(t\\,0.04),volume=0.1:enable=lt(t\\,0.12)'];     // the third one starts softly
  for (const i of [1, 2, 3])                                          // 24 frames; the sound starts 60 ms late, as in most generated takes: one frame goes
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=64x96:rate=24:duration=1', '-f', 'lavfi', '-i',
      `sine=${i * 200}:duration=1`, '-af', opens[i - 1], '-pix_fmt', 'yuv420p', take(i)]);
  const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], {encoding: 'utf8'}), read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = path.join(work, 'film.json'), film = path.join(work, 'film.mp4'), receipt = path.join(work, 'film.receipt.json');

  assert.equal(run('draft', path.dirname(board), list, '1-2').status, 0);
  const drafted = read(list);
  assert.deepEqual(drafted.cuts.map(c => [c.shot, path.basename(c.file), c.in]), [['s0001', 't1.mp4', undefined], ['s0002', 't2.mp4', 1], ['s0003', 't3.mp4', 1]]);
  drafted.cuts.splice(0, 1, {...drafted.cuts[0], out: 6}, {...drafted.cuts[0], in: 12, out: 18});
  drafted.cuts[2].join = {picture: 'dissolve', frames: 6, why: 'The braid is grey.'};
  fs.writeFileSync(list, JSON.stringify(drafted));

  assert.match(run('pairs', list).stdout, /^2 .*s0001 > s0002  SCENE 1 > 2\n   time   Evening > Years later\n   cue    A grey braid\./m);
  assert.ok(fs.existsSync(path.join(work, 'film-joins-1.png')));
  assert.match(run('render', list, film).stdout, /58 frames[^]*Evening > Years later\n {6}used dissolve 6; board nothing saved; The braid is grey\./);
  assert.equal(read(receipt).part, 'film');
  assert.match(run('render', list, film).stderr, /exists; choose a new name/);

  fs.writeFileSync(path.join(work, 'cards.tsv'), 'written for the board');
  const deliver = (file, to) => run('deliver', file, work, '64x96', to), made = deliver(receipt, board);
  assert.equal(made.stdout.trim(), '24', made.stderr);
  assert.match(made.stderr, /s0001: its picture runs up to 6 frames ahead of its card/);
  assert.deepEqual(read(path.join(work, 'joined/rows.json')).rows.map(r => [r.shot, r.start, r.frames]), [['s0001', 0, 12], ['s0002', 12, 23], ['s0003', 35, 23]]);
  assert.equal(fs.readFileSync(path.join(work, 'cards.tsv.board'), 'utf8'), 'written for the board');
  // The clock names the same cut and the same rows without making anything. The ducking key holds only the shot somebody speaks in.
  const clocked = JSON.parse(run('clock', receipt, board).stdout), delivered = read(path.join(work, 'joined/rows.json'));
  assert.deepEqual([clocked.film, clocked.shots.map(s => [s.shotId, s.start, s.frames])], [delivered.film, delivered.rows.map(r => [r.shot, r.start, r.frames])]);
  const key = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(work, 'joined/key.wav'), '-ac', '1', '-f', 'f32le', '-']);
  const peak = (from, to) => { let most = 0; for (let i = from * 2000; i < to * 2000; i++) most = Math.max(most, Math.abs(key.readFloatLE(i * 4))); return most; };
  assert.ok(peak(0, 33) === 0 && peak(36, 58) > 0.01, `the key is silent until s0003 speaks: ${peak(0, 33)} then ${peak(36, 58)}`);
  for (const name of ['v0.mp4', 'v1.mp4', 'v2.mp4', 'n0.wav', 'n1.wav', 'n2.wav']) assert.ok(fs.existsSync(path.join(work, 'joined', name)), name);
  const light = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(work, 'joined/v2.mp4'), '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-']);
  assert.ok(light.at(-1) > 200 && light.at(-8) < 160, `the last scene leaves through white: ${light.at(-8)} to ${light.at(-1)}`);
  assert.match(deliver(receipt, other).stderr, /this list is for/);
  assert.match(deliver(list, board).stderr, /holds a list, not a film/);
  const edited = read(receipt), copy = path.join(work, 'edited.receipt.json');
  edited.list.cuts[0].out = 5;
  fs.writeFileSync(copy, JSON.stringify(edited));
  assert.match(deliver(copy, board).stderr, /was edited after the film was made/);
  fs.writeFileSync(copy, JSON.stringify({...drafted, fps: 35, cuts: drafted.cuts.map(({shot, file}) => ({shot, file}))}));
  assert.equal(run('render', copy, path.join(work, 'odd.mp4')).status, 0);                 // 35 frames do not divide 48,000 samples
  assert.match(deliver(path.join(work, 'odd.receipt.json'), board).stderr, /whole samples/);
  fs.copyFileSync(take(1), take(2));
  assert.match(deliver(receipt, board).stderr, /changed after the film was joined/);
});
