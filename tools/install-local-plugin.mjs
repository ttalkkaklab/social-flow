#!/usr/bin/env node
// Apply a reviewed local build only when every target still matches its prepared snapshot.
// Usage: --prepare BUILD TARGET... writes a plan; --apply PLAN installs it with backups.
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const state = join(homedir(), '.local/state/social-flow-props');
const TRANSFORM_VERSION = 1;
const REVIEWER_AGENT_RE = /^agents\/[a-z0-9-]+-reviewer\.md$/;
const GEMINI_HOST_RE = /(?:^|[\\/])\.(?:gemini|antigravity)(?:[\\/]|$)/;

export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const modeBits = file => lstatSync(file).mode & 0o777;
const fingerprintBytes = (mode, bytes) => mode + ':' + hash(bytes);
const fingerprint = file => fingerprintBytes(modeBits(file), readFileSync(file));

/**
 * Strip Claude-Code-only reviewer `tools: [Read, Grep, Glob, Bash]` frontmatter
 * when installing into an Antigravity/Gemini plugin directory, leaving source
 * files and Claude/Codex targets byte-identical.
 */
export function transformForTarget(targetPath, relFile, sourceBytes) {
  if (!GEMINI_HOST_RE.test(resolve(targetPath)) || !REVIEWER_AGENT_RE.test(relFile)) {
    return sourceBytes;
  }
  const text = sourceBytes.toString('utf8');
  const fm = /^(---\r?\n)([\s\S]*?\r?\n)(---\r?\n)/.exec(text);
  if (!fm) return sourceBytes;
  const cleaned = fm[2].replace(/^tools:\s*\[Read,\s*Grep,\s*Glob,\s*Bash\][ \t]*\r?\n/m, '');
  if (cleaned === fm[2]) return sourceBytes;
  return Buffer.from(fm[1] + cleaned + fm[3] + text.slice(fm[0].length), 'utf8');
}

export function inventory(root) {
  const result = {};
  function walk(dir, prefix = '') {
    for (const name of readdirSync(dir).sort()) {
      if (['node_modules', '.git', 'data'].includes(name) || name.startsWith('.env') || /\.(pem|key)$/.test(name)) continue;
      const rel = prefix + name, file = join(dir, name), stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new Error('Refusing symbolic link: ' + file);
      if (stat.isDirectory()) walk(file, rel + '/');
      else if (stat.isFile()) result[rel] = fingerprint(file);
    }
  }
  walk(root);
  return result;
}

export function expectedTargetInventory(sourceRoot, sourceFiles, targetPath) {
  const result = {};
  for (const file of Object.keys(sourceFiles).sort()) {
    const src = join(sourceRoot, file);
    const bytes = transformForTarget(targetPath, file, readFileSync(src));
    result[file] = fingerprintBytes(modeBits(src), bytes);
  }
  return result;
}

export function preparePlan(sourceInput, targetPaths, stateDir = state) {
  if (!sourceInput || !targetPaths.length) throw new Error('Supply a tested build and explicit existing targets.');
  mkdirSync(stateDir, { recursive: true });
  const source = resolve(sourceInput), id = new Date().toISOString().replace(/[:.]/g, '-');
  const files = inventory(source);
  const targets = targetPaths.map(path => {
    const target = resolve(path);
    if (!existsSync(target) || lstatSync(target).isSymbolicLink()) throw new Error('Target must be an existing directory: ' + target);
    return {
      target,
      before: inventory(target),
      expected: expectedTargetInventory(source, files, target),
      transformVersion: TRANSFORM_VERSION,
    };
  });
  const plan = join(stateDir, 'plan-' + id + '.json');
  writeFileSync(plan, JSON.stringify({ id, transformVersion: TRANSFORM_VERSION, source, files, targets }, null, 2), { flag: 'wx' });
  return plan;
}

export function applyPlan(planPath, stateDir = state) {
  mkdirSync(stateDir, { recursive: true });
  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(inventory(plan.source), plan.files)) throw new Error('Build changed after preparation.');
  const computedExpected = plan.targets.map(item => {
    if (!existsSync(item.target) || lstatSync(item.target).isSymbolicLink()) {
      throw new Error('Target changed: ' + item.target);
    }
    const expected = item.transformVersion === TRANSFORM_VERSION
      ? expectedTargetInventory(plan.source, plan.files, item.target)
      : plan.files;
    if (item.expected && !same(expected, item.expected)) {
      throw new Error('Target transform mismatch: ' + item.target);
    }
    return expected;
  });
  // Check every target before the first mutation; never silently overwrite another session.
  for (const item of plan.targets) {
    if (!same(inventory(item.target), item.before)) throw new Error('Target changed: ' + item.target);
  }
  const installations = [];
  for (const [i, item] of plan.targets.entries()) {
    const expected = computedExpected[i];
    const pending = Object.entries(expected).filter(([file, digest]) => item.before[file] !== digest);
    let backup = null;
    if (pending.length > 0) {
      backup = join(stateDir, 'backups', plan.id, String(i));
      cpSync(item.target, backup, { recursive: true, dereference: false });
      for (const [file] of pending) {
        const dest = join(item.target, file);
        const existedBefore = Object.hasOwn(item.before, file);
        if (existedBefore ? (!existsSync(dest) || fingerprint(dest) !== item.before[file]) : existsSync(dest)) {
          throw new Error('Concurrent edit: ' + dest);
        }
        mkdirSync(dirname(dest), { recursive: true });
        const src = join(plan.source, file);
        const outBytes = item.transformVersion === TRANSFORM_VERSION
          ? transformForTarget(item.target, file, readFileSync(src))
          : readFileSync(src);
        const tmp = dest + '.props-install-' + process.pid;
        try {
          writeFileSync(tmp, outBytes, { flag: 'wx' });
          chmodSync(tmp, modeBits(src));
          renameSync(tmp, dest);
        } finally {
          if (existsSync(tmp)) unlinkSync(tmp);
        }
      }
    }
    const actual = inventory(item.target);
    for (const [file, digest] of Object.entries(expected)) {
      if (actual[file] !== digest) throw new Error('Installed hash mismatch: ' + file);
    }
    installations.push({
      target: item.target,
      backup,
      updatedFiles: pending.length,
      verifiedFiles: Object.keys(expected).length,
    });
  }
  const report = { installedAt: new Date().toISOString(), source: plan.source, plan: resolve(planPath), installations };
  writeFileSync(join(stateDir, 'latest-install.json'), JSON.stringify(report, null, 2));
  return report;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isMain) {
  const [mode, input, ...paths] = process.argv.slice(2);
  if (mode === '--prepare') {
    console.log(preparePlan(input, paths));
  } else if (mode === '--apply') {
    if (!input) throw new Error('Use --prepare BUILD TARGET... or --apply PLAN.');
    console.log(JSON.stringify(applyPlan(input), null, 2));
  } else {
    throw new Error('Use --prepare BUILD TARGET... or --apply PLAN.');
  }
}
