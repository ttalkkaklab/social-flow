import { spawn } from 'node:child_process';
import { existsSync as nodeExistsSync } from 'node:fs';
import { homedir as nodeHomedir } from 'node:os';
const CAFFEINATE_BIN = '/usr/bin/caffeinate';
const DEFAULT_IDLE_MS = 20 * 60_000;
/**
 * Prevents macOS idle system sleep (`caffeinate -i -w <pid>`) while the MCP server
 * runs tool calls and across bounded inter-call thinking/review turns.
 * Never throws: any spawn or signal error degrades silently to a no-op.
 */
export function createPowerGuard(options = {}) {
    const platform = options.platform ?? process.platform;
    const env = options.env ?? process.env;
    const home = options.homedir ?? safeHomedir();
    const pid = options.pid ?? process.pid;
    const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
    const exists = options.existsSync ?? nodeExistsSync;
    const spawnChild = options.spawnFn ?? ((cmd, args, opts) => spawn(cmd, args, opts));
    const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const clearTimer = options.clearTimer ?? ((t) => clearTimeout(t));
    const onError = options.onError;
    const enabled = platform === 'darwin' &&
        !env.NODE_TEST_CONTEXT &&
        !env.SOCIAL_FLOW_NO_CAFFEINATE &&
        !home.includes('social-flow-test-home-') &&
        safeExists(exists, CAFFEINATE_BIN);
    let active = 0;
    let disposed = false;
    let child = null;
    let childSeq = 0;
    let idleTimer = null;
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
        if (!current)
            return;
        try {
            current.kill('SIGTERM');
        }
        catch {
            // Child already exited.
        }
    }
    function ensureChild() {
        if (!enabled || disposed || child)
            return;
        const seq = ++childSeq;
        let spawned;
        try {
            spawned = spawnChild(CAFFEINATE_BIN, ['-i', '-w', String(pid)], { stdio: 'ignore' });
        }
        catch (error) {
            onError?.(error);
            return;
        }
        child = spawned;
        try {
            spawned.unref?.();
        }
        catch {
            // Ignore custom test doubles without unref support.
        }
        spawned.on('error', (error) => {
            if (childSeq === seq)
                child = null;
            onError?.(error);
        });
        spawned.on('exit', () => {
            if (childSeq === seq)
                child = null;
        });
    }
    function scheduleIdleRelease() {
        cancelIdleTimer();
        if (!enabled || disposed || active > 0 || !child)
            return;
        if (idleMs <= 0) {
            stopChild();
            return;
        }
        const timer = setTimer(() => {
            idleTimer = null;
            if (active === 0)
                stopChild();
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
            if (!enabled || disposed)
                return () => { };
            cancelIdleTimer();
            active++;
            ensureChild();
            let released = false;
            return () => {
                if (released)
                    return;
                released = true;
                active = Math.max(0, active - 1);
                if (active === 0)
                    scheduleIdleRelease();
            };
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            active = 0;
            cancelIdleTimer();
            stopChild();
        },
    };
}
function safeHomedir() {
    try {
        return nodeHomedir();
    }
    catch {
        return '';
    }
}
function safeExists(exists, file) {
    try {
        return exists(file);
    }
    catch {
        return false;
    }
}
