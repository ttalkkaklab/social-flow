import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveProgram, LiveRenderPool } from '../dist/live-program.js';

test('a quiet ten-minute show rotates welcomes and topic clips, and admits replies at the next boundary', () => {
  const released = [];
  const program = new LiveProgram(clip => released.push(clip.id));
  const utterance = (source, id) => ({ source, id, text:id, reusable:source === 'standby' || source === 'host' });
  program.addStandby(utterance('standby','welcome'));
  program.addStandby(utterance('standby','listen'));
  program.ready.push(utterance('opening','opening'), utterance('host','book'));
  assert.equal(program.take(false), undefined);
  const played = [];
  for (let seconds = 0; seconds < 600; seconds += 5) {
    if (seconds === 100) program.queueReply(utterance('youtube','answer'));
    if (seconds === 200) program.ready.push(utterance('host','fresh topic'));
    const clip = program.take(true);
    assert.ok(clip);
    assert.notEqual(clip.id, played.at(-1));
    played.push(clip.id);
    program.finish(clip);
  }
  assert.equal(played[20], 'answer');
  assert.equal(played[40], 'fresh topic');
  assert.deepEqual(released,['opening','answer']);
  assert.equal(played.filter(id => id === 'answer').length, 1);
  assert.equal(played.filter(id => id === 'opening').length, 1);
  assert.ok(played.filter(id => id === 'welcome').length > 1);
  assert.equal(program.take(true, false), undefined);
  program.ready.push(utterance('host','follow-up after answer'));
  const waiting = program.take(true, true, true);
  assert.equal(waiting.source, 'standby');
  program.finish(waiting);
  program.queueReply(utterance('youtube','new answer'), true);
  assert.equal(program.take(true, true, true).id, 'new answer');
  assert.equal(program.take(true).id, 'follow-up after answer');
});

test('the configured video slots stay occupied until settled and waiting replies get the next slot', async () => {
  for (const limit of [1,3,4]) {
    const pool = new LiveRenderPool(limit), started = [], gates = [];
    const schedule = (name, viewer = false) => pool.run(viewer, () => {
      started.push(name);
      return new Promise(resolve => gates.push(resolve));
    });
    const jobs = Array.from({length:limit}, (_,i) => schedule('in flight ' + i));
    jobs.push(schedule('future host'), schedule('viewer',true));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(started.length,limit);
    gates.shift()();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(started.at(-1),'viewer');
    gates.shift()();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(started.at(-1),'future host');
    gates.forEach(resolve => resolve());
    await Promise.all(jobs);
  }
});
