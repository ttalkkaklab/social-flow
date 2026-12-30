import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';

import { createPowerGuard } from '../dist/power-guard.js';

function fakeClock() {
  const timers = new Map();
  let nextId = 1;
  return {
    timers,
    setTimer(fn, ms) {
      const id = nextId++;
      let unreffed = false;
      const handle = {
        id,
        ms,
        fn,
        get unreffed() {
          return unreffed;
        },
        unref() {
          unreffed = true;
        },
      };
      timers.set(id, handle);
      return handle;
    },
    clearTimer(handle) {
      if (handle && typeof handle === 'object') timers.delete(handle.id);
    },
    fireAll() {
      for (const [id, handle] of [...timers.entries()]) {
        timers.delete(id);
        handle.fn();
      }
    },
  };
}

function fakeChildFactory() {
  const spawned = [];
  const spawnFn = (command, args, options) => {
    const emitter = new EventEmitter();
    const child = Object.assign(emitter, {
      command,
      args,
      options,
      killedWith: null,
      unreffed: false,
      kill(signal) {
        this.killedWith = signal;
        this.emit('exit', 0, signal);
        return true;
      },
      unref() {
        this.unreffed = true;
      },
    });
    spawned.push(child);
    return child;
  };
  return { spawned, spawnFn };
}

describe('createPowerGuard', () => {
  it('holds one caffeinate child across overlapping calls and releases after the idle window', () => {
    const clock = fakeClock();
    const { spawned, spawnFn } = fakeChildFactory();
    const guard = createPowerGuard({
      platform: 'darwin',
      env: {},
      homedir: '/Users/operator',
      pid: 4242,
      idleMs: 1_200_000,
      existsSync: (file) => file === '/usr/bin/caffeinate',
      spawnFn,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
    });

    assert.equal(guard.enabled, true);
    assert.equal(guard.holding, false);

    const releaseFirst = guard.acquire();
    assert.equal(spawned.length, 1);
    assert.deepEqual(spawned[0].args, ['-i', '-w', '4242']);
    assert.equal(spawned[0].unreffed, true);
    assert.equal(guard.activeCalls, 1);
    assert.equal(guard.holding, true);

    const releaseSecond = guard.acquire();
    assert.equal(spawned.length, 1);
    assert.equal(guard.activeCalls, 2);

    // Idempotent release decrements once.
    releaseFirst();
    releaseFirst();
    assert.equal(guard.activeCalls, 1);
    assert.equal(clock.timers.size, 0);

    releaseSecond();
    assert.equal(guard.activeCalls, 0);
    assert.equal(guard.holding, true);
    assert.equal(clock.timers.size, 1);
    const [scheduled] = [...clock.timers.values()];
    assert.equal(scheduled.ms, 1_200_000);
    assert.equal(scheduled.unreffed, true);

    // A new call during the inter-turn thinking gap cancels the pending timer and keeps the child.
    const releaseThird = guard.acquire();
    assert.equal(clock.timers.size, 0);
    assert.equal(spawned.length, 1);
    releaseThird();
    assert.equal(clock.timers.size, 1);

    clock.fireAll();
    assert.equal(spawned[0].killedWith, 'SIGTERM');
    assert.equal(guard.holding, false);
  });

  it('degrades silently when spawn throws synchronously or emits an async error', () => {
    const errors = [];
    const clock = fakeClock();
    const syncThrowGuard = createPowerGuard({
      platform: 'darwin',
      env: {},
      homedir: '/Users/operator',
      existsSync: () => true,
      spawnFn: () => {
        throw new Error('EPERM sandbox block');
      },
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      onError: (err) => errors.push(err),
    });

    const releaseSync = syncThrowGuard.acquire();
    assert.equal(syncThrowGuard.holding, false);
    assert.equal(errors.length, 1);
    assert.doesNotThrow(() => releaseSync());

    const { spawned, spawnFn } = fakeChildFactory();
    const asyncErrGuard = createPowerGuard({
      platform: 'darwin',
      env: {},
      homedir: '/Users/operator',
      existsSync: () => true,
      spawnFn,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      onError: (err) => errors.push(err),
    });
    const releaseAsync = asyncErrGuard.acquire();
    assert.equal(asyncErrGuard.holding, true);
    spawned[0].emit('error', new Error('ENOENT'));
    assert.equal(asyncErrGuard.holding, false);
    assert.equal(errors.length, 2);
    releaseAsync();

    // Next call recovers cleanly by spawning a fresh child, and dispose() tears it down immediately.
    const releaseRecovered = asyncErrGuard.acquire();
    assert.equal(spawned.length, 2);
    assert.equal(asyncErrGuard.holding, true);
    asyncErrGuard.dispose();
    assert.equal(spawned[1].killedWith, 'SIGTERM');
    assert.equal(asyncErrGuard.holding, false);
    assert.doesNotThrow(() => releaseRecovered());
  });

  it('stays disabled off macOS and under hermetic test contexts', () => {
    const cases = [
      { platform: 'linux', env: {}, homedir: '/home/operator' },
      { platform: 'darwin', env: { NODE_TEST_CONTEXT: 'child-v8' }, homedir: '/Users/operator' },
      { platform: 'darwin', env: { SOCIAL_FLOW_NO_CAFFEINATE: '1' }, homedir: '/Users/operator' },
      { platform: 'darwin', env: {}, homedir: '/tmp/social-flow-test-home-abc123' },
    ];
    for (const opts of cases) {
      let called = false;
      const guard = createPowerGuard({
        ...opts,
        existsSync: () => true,
        spawnFn: () => {
          called = true;
          throw new Error('must not spawn');
        },
      });
      assert.equal(guard.enabled, false);
      const release = guard.acquire();
      release();
      assert.equal(called, false);
    }
  });
});
