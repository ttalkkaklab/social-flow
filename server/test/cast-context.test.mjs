import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { synopsisFixture } from './workflow-fixture.mjs';

const require = createRequire(import.meta.url);
const { castContext } = require('../../skills/_shared/episode-authoring/cast-context.js');
const { digest } = require('../../skills/_shared/episode-authoring/revision.js');

const confirmed = value => ({status:'confirmed', value});
function channel(t) {
  const root = mkdtempSync(join(tmpdir(), 'cast-context-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const board = episode => {
    const dir = join(root, 'episodes', episode, 'storyboard');
    mkdirSync(dir, {recursive:true});
    return dir;
  };
  const sheet = (id, fields = {}) => {
    const dir = join(root, 'assets/characters', id);
    mkdirSync(dir, {recursive:true});
    const character = {schemaVersion:1, version:3, identity:{gender:confirmed('female'), species:confirmed('human'), age:confirmed('24'),
      role:confirmed('courier'), summary:confirmed('Delivers keys.')}, physical:{heightCm:confirmed(165)}, ...fields};
    writeFileSync(join(dir, 'identity.md'), '# ' + id.toUpperCase() + '\n\n```json\n' + JSON.stringify({character, tts:null}) + '\n```\n');
  };
  const cast = (dir, ids) => writeFileSync(join(dir, 'cast.json'), JSON.stringify({characters:ids.map(id =>
    ({id, source:'../../../assets/characters/' + id + '/identity.md'}))}));
  const scenario = (dir, voice, events) => {
    const text = '---\nversion: scenario-v2\n---\n```scenario-json\n' + JSON.stringify({cast:[{id:'mina', voice}], beats:[{item:'Door', events}]}) + '\n```\n';
    writeFileSync(join(dir, 'scenario.md'), text);
    return text;
  };
  return {board, sheet, cast, scenario};
}
const line = (to, text, more = {}) => ({kind:'dialogue', character:'mina', to, text, ...more});

test('sheet notes are compiled per character and one unreadable sheet leaves the others', t => {
  const {board, sheet, cast} = channel(t);
  const dir = board('ep2');
  sheet('mina', {speech:{register:confirmed('Polite to strangers.')}, story:{relationships:{status:'not_applicable', value:null, reason:'works alone'}}});
  mkdirSync(join(dir, '../../../assets/characters/joon'), {recursive:true});
  writeFileSync(join(dir, '../../../assets/characters/joon/identity.md'), '# Joon\n\nA guard.\n');
  cast(dir, ['mina', 'joon']);
  const {cast:[mina, joon], previous} = castContext(dir);
  assert.equal(previous, undefined);
  assert.equal(mina.name, 'MINA');
  assert.match(mina.sheet.dialogue, /Polite to strangers\./);
  // not_applicable is a decision, not a gap.
  assert.deepEqual(mina.sheet.missing, ['speech.examples', 'personality.traits']);
  assert.ok(!('precedent' in mina));
  assert.ok(joon.sheet.unreadable);
  assert.deepEqual(castContext(board('empty')), {});
});

test('the previous episode gives the first and last line to each listener and is never inferred', t => {
  const {board, sheet, cast, scenario} = channel(t);
  const first = board('ep1'), second = board('ep2');
  sheet('mina');
  cast(first, ['mina']);
  scenario(first, 'Short and plain.', [
    line('joon', 'Good evening, sir.', {delivery:'on_screen', key:'d1', acting:{vocal:'careful'}}),
    {kind:'narration', character:'mina', text:'He knows.', voiceoverKind:'inner_thought'},
    line('joon', 'One moment, sir.'),
    line('joon', 'Give it back!', {direction:'snapping'}),
    line('mina', 'Breathe.'),
  ]);
  // No cast.json yet and no previous named: nothing is guessed from the sibling folder.
  assert.deepEqual(castContext(second), {});
  const {previous, castFrom, cast:[mina]} = castContext(second, {previous:'ep1'});
  assert.equal(castFrom, 'previous');
  assert.deepEqual([previous.state, previous.completed], ['unpinned', false]);
  assert.equal(mina.precedent.voice, 'Short and plain.');
  assert.equal(mina.precedent.total, 5);
  assert.deepEqual(mina.precedent.lines.map(row => [row.to, row.inner ?? false, row.text, row.note]), [
    ['joon', false, 'Good evening, sir.', 'careful'], ['joon', false, 'Give it back!', 'snapping'],
    ['self', true, 'He knows.', undefined], ['self', false, 'Breathe.', undefined]]);
  // An empty cast file is still no cast chosen.
  writeFileSync(join(second, 'cast.json'), JSON.stringify({characters:[]}));
  assert.equal(castContext(second, {previous:'ep1'}).castFrom, 'previous');
  assert.match(castContext(second, {previous:'ep0'}).previous.unresolved, /not an episode folder/);
});

test('a pinned revision that no longer matches the previous manuscript is reported as changed', t => {
  const {board, sheet, cast, scenario} = channel(t);
  const first = board('ep1'), second = board('ep2');
  sheet('mina');
  cast(second, ['mina']);
  const manuscript = scenario(first, 'Plain.', [line('joon', 'Wait.')]);
  const main = {question:'Who gets to ride?', setup:{beat:1, quote:'One bus fare'}, payoff:{beat:2, quote:'she pays his'}, response:{beat:2, quote:'walks home'}};
  const synopsis = storyRevision => synopsisFixture({promises:{version:1, continuity:'serial', main, previous:{episode:'ep1', storyRevision}}}).document;
  assert.equal(castContext(second, {synopsis:synopsis(digest([null, manuscript]))}).previous.state, 'same');
  const stale = castContext(second, {synopsis:synopsis('a'.repeat(64)), previous:'other'});
  assert.equal(stale.previous.state, 'changed');
  // The saved synopsis wins over the argument and the argument is echoed.
  assert.deepEqual([stale.previous.episode, stale.previous.given], ['ep1', 'other']);
});
