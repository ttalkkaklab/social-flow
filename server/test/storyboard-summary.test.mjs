import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readStoryboard, storyboardReadSchema } from '../dist/storyboard.js';

const shot = (n, scene, extra = {}) => ({ id: 's' + String(n).padStart(4, '0'), ...(scene && { scene }), type: 'points', duration: 6, title: 'Shot ' + n,
  shot: { size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'She waits.' } }, visual: { characters: ['mina'] }, ...extra });
const tenShots = () => Array.from({ length: 10 }, (_, i) => shot(i + 1, i < 6 ? 1 : 2));
function board(t, shots, sheets = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'summary-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const win = { STORY: { shotVideoVersion: 1 }, SCENES: shots, SB_DOC: { characters: [{ id: 'mina', appearance: 'A courier.' }], props: [{ id: 'key', imageUrl: 'props/key.png' }], ...sheets },
    STRUCTURE: { sequences: [{ id: 'q1', scenes: [1] }, { id: 'q2', scenes: [2, 3] }],
      scenes: [{ no: 1, place: 'Office', exitTransition: { transition: 'cut' } }, { no: 2, place: 'Street' }, { no: 3, place: 'Bus' }] } };
  writeFileSync(join(dir, 'scenes.js'), Object.entries(win).map(([key, value]) => `window.${key} = ${JSON.stringify(value)};`).join('\n'));
  return args => readStoryboard(storyboardReadSchema.parse({ path: dir, level: 'summary', ...args }));
}
const ids = result => result.shots.map(row => row.id);

describe('storyboard_read level summary', () => {
  it('describes ten shots inside 8,000 bytes with positions, scene ownership and bindings', t => {
    const shots = tenShots();
    shots[1].shot.location = { id: 'office', stateId: 'day', cameraId: 'desk' };
    shots.push(shot(11, undefined));
    const result = board(t, shots)();
    assert.ok(Buffer.byteLength(JSON.stringify({ ...result, shots: result.shots.slice(0, 10) })) <= 8000);
    assert.deepEqual(result.scenes.map(scene => [scene.no, scene.sequence, scene.shotIds.length]), [[1, 'q1', 6], [2, 'q2', 4], [3, 'q2', 0]]);
    assert.deepEqual(result.boundShotIds, ['s0002']);
    // A card no scene owns still counts, at its own position.
    assert.deepEqual([result.shots[10].id, result.shots[10].no, result.shots[10].scene], ['s0011', 11, null]);
    const { id, no, scene, size, angle, move, duration, cast, bound } = result.shots[1];
    assert.deepEqual({ id, no, scene, size, angle, move, duration, cast, bound },
      { id: 's0002', no: 2, scene: 1, size: 'ms', angle: 'eye', move: 'static', duration: 6, cast: ['mina'], bound: { place: 'office', state: 'day', camera: 'desk', preview: false } });
  });

  it('selects by shot and scene in board order and refuses unknown, ambiguous or contradictory selectors', t => {
    const read = board(t, tenShots());
    assert.deepEqual(ids(read({ shotIds: ['s0008', 's0002'] })), ['s0002', 's0008']);
    assert.deepEqual(ids(read({ sceneNos: [2] })), ['s0007', 's0008', 's0009', 's0010']);
    assert.deepEqual(ids(read({ shotId: 's0008', sceneNos: [2] })), ['s0008']);
    assert.throws(() => read({ shotIds: ['s0099'] }), /s0099: expected one match, found 0/);
    assert.throws(() => read({ sceneNos: [9] }), /sceneNo 9: expected one match, found 0/);
    assert.throws(() => read({ shotIds: ['s0002'], sceneNos: [2] }), /selection_conflict/);
    assert.throws(() => read({ shotIds: ['s0002'], sceneNos: [1, 2] }), /selection_conflict/);
    assert.throws(() => board(t, [shot(1, 1), shot(1, 1)])({ shotId: 's0001' }), /found 2/);
    for (const args of [{ shotId: 's0001', shotIds: ['s0002'] }, { shotIds: [] }, { shotIds: ['s0001', 's0001'] }, { level: 'shots', shotIds: ['s0001'] }, { level: 'assets', fields: ['shots.title'] }])
      assert.equal(storyboardReadSchema.safeParse({ path: 'x', level: 'summary', ...args }).success, false, JSON.stringify(args));
  });

  it('pages without gaps and refuses a later page of a changed board', t => {
    const read = board(t, tenShots()), first = read({ limit: 4 });
    assert.deepEqual(first.page, { offset: 0, total: 10, nextOffset: 4, omitted: 6 });
    const second = read({ limit: 4, offset: 4, expectedSha256: first.sha256 }), last = read({ limit: 4, offset: 8, expectedSha256: first.sha256 });
    assert.deepEqual([...ids(first), ...ids(second), ...ids(last)], ids(read()));
    assert.equal(last.page.nextOffset, null);
    assert.throws(() => read({ offset: 4, expectedSha256: 'f'.repeat(64) }), /head_moved/);
    assert.throws(() => read({ offset: 10, expectedSha256: first.sha256 }), /10 shots are selected/);
    assert.throws(() => read({ offset: 4 }), /expectedSha256/);
  });

  it('returns only the named fields and names what it could not match', t => {
    const shots = tenShots();
    shots[0].visual.guideFrames = [{ id: 'opening', path: 'images/a.png', note: 'unasked' }];
    const result = board(t, shots)({ shotIds: ['s0001', 's0002'], fields: ['shots.visual.guideFrames.path', 'shots.visual.nope.x', 'scenes.exitTransition', 'SB_DOC.props.imageUrl'] });
    assert.equal(result.partial, true);
    assert.deepEqual(result.shots, [{ id: 's0001', no: 1, scene: 1, visual: { guideFrames: [{ id: 'opening', path: 'images/a.png' }] } }, { id: 's0002', no: 2, scene: 1, visual: {} }]);
    assert.deepEqual(result.scenes, [{ no: 1, exitTransition: { transition: 'cut' } }]);
    assert.deepEqual(result.SB_DOC, { props: [{ id: 'key', imageUrl: 'props/key.png' }] });
    assert.deepEqual(result.projection.unmatched, [{ field: 'shots.visual.nope.x', missing: 'shots.visual.nope', available: ['characters', 'guideFrames'] }]);
    assert.deepEqual(result.projection.omittedSections, ['sequences', 'assetCoverage']);
  });

  it('leaves an oversized value out whole and says how to reach it', t => {
    const shots = tenShots();
    shots[0].visual.trace = { short: 'kept', long: 'x'.repeat(9000) };
    const read = board(t, shots), result = read({ shotId: 's0001', fields: ['shots.visual.trace', 'shots.title'] });
    assert.equal(result.shots[0].title, 'Shot 1');
    assert.equal(result.shots[0].visual.trace, undefined);
    assert.deepEqual(result.projection.oversized.map(({ field, rows, keys }) => ({ field, rows, keys })), [{ field: 'shots.visual.trace', rows: ['s0001'], keys: ['short', 'long'] }]);
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 2000);
    assert.equal(read({ shotId: 's0001', fields: ['shots.visual.trace.short'] }).shots[0].visual.trace.short, 'kept');
  });

  it('leaves out a row or a section that would not fit the page and names it', t => {
    const shots = tenShots(), long = 'x'.repeat(4000);
    shots[0].visual.samples = Array.from({ length: 20 }, () => ({ frame: { note: long }, id: 'f' }));
    for (const shot of shots.slice(1)) shot.title = long;
    const read = board(t, shots, { characters: Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, appearance: long })) });
    const result = read({ fields: ['shots.title', 'shots.visual.samples.frame.note', 'SB_DOC.characters.appearance'] });
    assert.deepEqual(result.shots[0], { id: 's0001', no: 1, scene: 1 });
    assert.equal(result.shots.length, 10);
    assert.equal(result.SB_DOC, undefined);
    assert.deepEqual(result.projection.oversized.map(({ field, rows }) => [field, rows]), [['shots', ['s0001']], ['SB_DOC', undefined]]);
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 64000);
    assert.equal(read({ shotId: 's0001', fields: ['SB_DOC.characters.appearance'] }).SB_DOC.characters.length, 12);
  });

  it('refuses inherited keys, unsupported sections, repeats and too many fields', () => {
    for (const fields of [[], ['shots'], ['shots.__proto__.x'], ['shots.constructor'], ['PRODUCTION.audio'], ['SB_DOC.notes'], ['assetCoverage.sheets'], ['shots.visual[0]'],
      ['shots.' + Array(9).fill('a').join('.')], ['shots.title', 'shots.title'], Array.from({ length: 33 }, (_, i) => 'shots.f' + i)])
      assert.equal(storyboardReadSchema.safeParse({ path: 'x', level: 'summary', fields }).success, false, JSON.stringify(fields).slice(0, 80));
  });

  it('scopes assets to the selected shots without the bulk sheets', t => {
    const read = board(t, tenShots()), scoped = read({ level: 'assets', shotIds: ['s0002', 's0003'] });
    assert.deepEqual(scoped.reports.map(report => report.id), ['s0002', 's0003']);
    // Worn assets come from the whole board, so a selection reads the same report.
    assert.deepEqual(scoped.reports, read({ level: 'assets' }).reports.filter(report => ['s0002', 's0003'].includes(report.id)));
    assert.deepEqual(read({ level: 'assets', sceneNos: [3] }).reports, []);
    assert.equal(scoped.sheets, undefined);
    assert.ok(read({ level: 'assets', shotId: 's0002' }).sheets);
  });
});
