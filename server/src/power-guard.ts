import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync as nodeExistsSync } from 'node:fs';
import { homedir as nodeHomedir } from 'node:os';

const CAFFEINATE_BIN = '/usr/bin/caffeinate';
const DEFAULT_IDLE_MS = 20 * 60_000;

export interface PowerGuardOptions {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  homedir?: string;
  pid?: number;
  idleMs?: number;
  existsSync?: (file: string) => boolean;
  spawnFn?: (command: string, args: string[], options: { stdio: 'ignore' }) => Pick<ChildProcess, 'kill' | 'on' | 'unref'>;
  setTimer?: (fn: () => void, ms: number) => { unref?: () => void };
  clearTimer?: (timer: unknown) => void;
  onError?: (error: unknown) => void;
}

export interface PowerGuard {
  readonly enabled: boolean;
  readonly activeCalls: number;
  readonly holding: boolean;
  acquire(): () => void;
  dispose(): void;
}

/**
 * Prevents macOS idle system sleep (`caffeinate -i -w <pid>`) while the MCP server
 * runs tool calls and across bounded inter-call thinking/review turns.
 * Never throws: any spawn or signal error degrades silently to a no-op.
 */
export function createPowerGuard(options: PowerGuardOptions = {}): PowerGuard {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const home = options.homedir ?? safeHomedir();
  const pid = options.pid ?? process.pid;
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  const exists = options.existsSync ?? nodeExistsSync;
  const spawnChild = options.spawnFn ?? ((cmd, args, opts) => spawn(cmd, args, opts));
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const onError = options.onError;

  const enabled =
    platform === 'darwin' &&
    !env.NODE_TEST_CONTEXT &&
    !env.SOCIAL_FLOW_NO_CAFFEINATE &&
    !home.includes('social-flow-test-home-') &&
    safeExists(exists, CAFFEINATE_BIN);

  let active = 0;
  let disposed = false;
  let child: Pick<ChildProcess, 'kill' | 'on' | 'unref'> | null = null;
  let childSeq = 0;
  let idleTimer: { unref?: () => void } | null = null;

  function cancelIdleTimer() {
    if (idleTimer !== null) {
      clearTimer(idleTimer);
      idleTimer = null;
    }
  }

  function stopChild() {
    const current = child;
    child = null;
    childSeq++;
    if (!current) return;
    try {
      current.kill('SIGTERM');
    } catch {
      // Child already exited.
    }
  }

  function ensureChild() {
    if (!enabled || disposed || child) return;
    const seq = ++childSeq;
    let spawned: Pick<ChildProcess, 'kill' | 'on' | 'unref'>;
    try {
      spawned = spawnChild(CAFFEINATE_BIN, ['-i', '-w', String(pid)], { stdio: 'ignore' });
    } catch (error) {
      onError?.(error);
      return;
    }
    child = spawned;
    try {
      spawned.unref?.();
    } catch {
      // Ignore custom test doubles without unref support.
    }
    spawned.on('error', (error) => {
      if (childSeq === seq) child = null;
      onError?.(error);
    });
    spawned.on('exit', () => {
      if (childSeq === seq) child = null;
    });
  }

  function scheduleIdleRelease() {
    cancelIdleTimer();
    if (!enabled || disposed || active > 0 || !child) return;
    if (idleMs <= 0) {
      stopChild();
      return;
    }
    const timer = setTimer(() => {
      idleTimer = null;
      if (active === 0) stopChild();
    }, idleMs);
    timer?.unref?.();
    idleTimer = timer;
  }

  return {
    get enabled() {
      return enabled;
    },
    get activeCalls() {
      return active;
    },
    get holding() {
      return child !== null;
    },
    acquire() {
      if (!enabled || disposed) return () => {};
      cancelIdleTimer();
      active++;
      ensureChild();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active = Math.max(0, active - 1);
        if (active === 0) scheduleIdleRelease();
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active = 0;
      cancelIdleTimer();
      stopChild();
    },
  };
}

function safeHomedir(): string {
  try {
    return nodeHomedir();
  } catch {
    return '';
  }
}

function safeExists(exists: (file: string) => boolean, file: string): boolean {
  try {
    return exists(file);
  } catch {
    return false;
  }
}
