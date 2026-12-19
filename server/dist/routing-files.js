import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
export function atomicJson(file, value) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = file + '.' + randomUUID() + '.tmp';
    try {
        // fsync through the descriptor that wrote: Windows refuses it on a read-only one (EPERM).
        const fd = fs.openSync(temporary, 'wx', 0o600);
        try {
            fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n');
            fs.fsyncSync(fd);
        }
        finally {
            fs.closeSync(fd);
        }
        fs.renameSync(temporary, file);
    }
    finally {
        if (fs.existsSync(temporary))
            fs.unlinkSync(temporary);
    }
}
function stable(value) {
    if (Array.isArray(value))
        return value.map(stable);
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)]));
    return value;
}
export const routingHash = (value) => createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
export function canonicalPath(file) {
    if (fs.existsSync(file))
        return fs.realpathSync(file);
    const parent = path.dirname(file);
    if (parent === file)
        throw new Error('Cannot resolve path');
    return path.join(canonicalPath(parent), path.basename(file));
}
export function withinDirectory(root, file) {
    const relative = path.relative(root, file);
    return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}
function staleFileLock(lock) {
    try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 60_000)
            return true;
        const [pid, host] = fs.readFileSync(lock, 'utf8').split('@');
        if (host !== os.hostname() || !/^\d+$/.test(pid))
            return false;
        try {
            process.kill(Number(pid), 0);
            return false;
        }
        catch (error) {
            return error.code === 'ESRCH';
        }
    }
    catch {
        return false;
    }
}
/** Exclusive short cross-process lock; recovers dead-PID or >60s stale lock files. */
export function withFileLock(lockFile, busyCode, fn) {
    fs.mkdirSync(path.dirname(lockFile), { recursive: true });
    let fd;
    try {
        fd = fs.openSync(lockFile, 'wx', 0o600);
    }
    catch {
        if (!staleFileLock(lockFile))
            throw new Error(`${busyCode}: another transaction holds the lock; retry this local operation`);
        fs.rmSync(lockFile, { force: true });
        try {
            fd = fs.openSync(lockFile, 'wx', 0o600);
        }
        catch {
            throw new Error(`${busyCode}: another transaction holds the lock; retry this local operation`);
        }
    }
    fs.writeSync(fd, `${process.pid}@${os.hostname()}`);
    try {
        return fn();
    }
    finally {
        try {
            fs.closeSync(fd);
        }
        catch { /* ignore */ }
        try {
            fs.unlinkSync(lockFile);
        }
        catch { /* ignore */ }
    }
}
/** Serialized idempotent JSONL append keyed by `ledgerKey` under `<file>.lock`. */
export function appendJsonlIdempotent(file, entry) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    return withFileLock(`${file}.lock`, 'usage_ledger_busy', () => {
        if (fs.existsSync(file)) {
            const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
            for (const line of lines) {
                try {
                    const parsed = JSON.parse(line);
                    if (parsed.ledgerKey === entry.ledgerKey)
                        return { written: false, file };
                }
                catch { /* tolerate trailing partial line */ }
            }
        }
        fs.appendFileSync(file, JSON.stringify(entry) + '\n', { encoding: 'utf8', flag: 'a' });
        return { written: true, file };
    });
}
/** Board and document writers flock the storyboard directory for their final comparison and rename. */
export function replaceBoardFile(directory, temporary, target, expected, evidence = []) {
    execFileSync('python3', ['-c', [
            'import fcntl, hashlib, json, os, sys, tempfile',
            'from pathlib import Path',
            'directory, temporary, target = sys.argv[1:]',
            'def stamp(file):',
            '    try: s = file.stat()',
            '    except FileNotFoundError: return None',
            '    return (s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns)',
            'def checksum(file):',
            '    if not file.exists(): return None',
            '    h = hashlib.sha256()',
            '    with file.open("rb") as source:',
            '        for chunk in iter(lambda: source.read(1024*1024), b""): h.update(chunk)',
            '    return h.hexdigest()',
            'lock = os.open(directory, os.O_RDONLY)',
            'fcntl.flock(lock, fcntl.LOCK_EX)',
            'observed = {}',
            'expected, evidence = json.load(sys.stdin)',
            'for name, digest in expected.items():',
            '    file = Path(name)',
            '    observed[file] = stamp(file)',
            '    now = checksum(file)',
            '    if now != digest: sys.exit("head_moved: reread " + file.name)',
            'for entry in evidence:',
            '    dest = Path(entry["file"])',
            '    if dest.parent.resolve() != Path(directory).resolve() / ".music-history": sys.exit("invalid music history directory")',
            '    with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False) as out:',
            '        json.dump(entry["data"],out)',
            '    os.replace(out.name,dest)',
            'for file, original in observed.items():',
            '    if stamp(file) != original: sys.exit("head_moved: reread " + file.name)',
            'os.replace(temporary, target)',
        ].join('\n'), directory, temporary, target], { input: JSON.stringify([expected, evidence]), stdio: ['pipe', 'pipe', 'pipe'] });
}
