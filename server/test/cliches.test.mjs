// cliches.js — the tagged catalogue, the mode rule, the picker and the reading of a board's record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const file = require.resolve('../../skills/storyboard/references/cliches.js');
const C = require(file);

test("earlier episodes' applied clichés are found, and the picker CLI leaves them out", (t) => {
  const root = mkdtempSync(join(tmpdir(), 'cliche-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const board = (topic, source) => { const dir = join(root, 'episodes', topic, 'storyboard'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'scenes.js'), source); return dir; };
  const pool = C.pick({ needs: ['obstacle'], limit: 40 }).candidates.map(item => item.id);
  const [used, offered] = pool;
  board('e1', `window.SCENES=[];window.CLICHES=${JSON.stringify({ uses: [{ id: used, name: 'A', basis: 'default' }, { id: offered, name: 'B', offered: true }, { name: 'custom' }] })};`);
  board('e2', 'window.SCENES = [;');                                             // unreadable: skipped
  const current = board('e3', `window.SCENES=[];window.CLICHES=${JSON.stringify({ uses: [{ id: pool[2], name: 'C' }] })};`);
  const episodes = join(root, 'episodes');
  assert.deepEqual(C.earlierUses(episodes, current), [{ id: used, name: 'A', episode: 'e1' }]);
  assert.deepEqual(C.earlierUses(join(root, 'missing')), []);
  // On the command line a path that is not a directory would turn repeat detection off unnoticed.
  assert.throws(() => C.main(['pick', '--need', 'obstacle', '--episodes', join(root, 'missing')]), /--episodes: no directory at/);

  const out = JSON.parse(C.main(['pick', '--need', 'obstacle', '--limit', '40', '--episodes', episodes, '--except', current, '--json']));
  assert.ok(!out.candidates.some(item => item.id === used));
  assert.ok(out.candidates.some(item => item.id === offered));
  assert.equal(out.left.used, 1);
  assert.match(C.main(['mode', 'custom', '로맨스', '숏폼', '--saved', 'off']), /^off — /);
  assert.match(C.main(['show', String(used)]), new RegExp(`^#${used} .*\\n  needs: .*evidence: `));
  assert.match(C.main(['needs']), /obstacle — blocks the relationship or the goal from outside/);
  assert.deepEqual(JSON.parse(C.main(['board', current])).applied.map(use => use.id), [pool[2]]);
  // One spawned run: a bad request exits 2 with the vocabulary on stderr.
  assert.throws(() => execFileSync(process.execPath, [file, 'pick', '--need', 'fame'], { stdio: 'pipe' }),
    error => error.status === 2 && /unknown need "fame" — one of: meet, bind/.test(String(error.stderr)));
});
