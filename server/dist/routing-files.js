import * as fs from 'node:fs';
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
/** Board and document writers flock the storyboard directory for their final comparison and rename. */
export function replaceBoardFile(directory, temporary, target, expected, evidence = []) {
    execFileSync('python3', ['-c', [
            'import fcntl, hashlib, json, os, sys, tempfile',
            'from pathlib import Path',
            'directory, temporary, target, expected = sys.argv[1:]',
            'lock = os.open(directory, os.O_RDONLY)',
            'fcntl.flock(lock, fcntl.LOCK_EX)',
            'for name, digest in json.loads(expected).items():',
            '    file = Path(name)',
            '    now = hashlib.sha256(file.read_bytes()).hexdigest() if file.exists() else None',
            '    if now != digest: sys.exit("head_moved: reread " + file.name)',
            'for entry in json.load(sys.stdin):',
            '    dest = Path(entry["file"])',
            '    with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False) as out:',
            '        json.dump(entry["data"],out)',
            '    os.replace(out.name,dest)',
            'os.replace(temporary, target)',
        ].join('\n'), directory, temporary, target, JSON.stringify(expected)], { input: JSON.stringify(evidence), stdio: ['pipe', 'pipe', 'pipe'] });
}
