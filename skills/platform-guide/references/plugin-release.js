#!/usr/bin/env node
// Keep the plugin cache key, marketplace entry and MCP handshake on one release.
'use strict';

const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../..');
const MANIFESTS = [
  '.claude-plugin/plugin.json', '.plugin/plugin.json', '.codex-plugin/plugin.json',
  '.grok-plugin/plugin.json', 'plugin.json', 'manifest.json',
];
const market = '.claude-plugin/marketplace.json';
const pkg = 'server/package.json';
const lock = 'server/package-lock.json';
const entry = 'server/src/index.ts';
const handshake = /(\{ name: 'social-flow', version: ')([^']+)(' \})/;

function releaseFiles(root = ROOT) {
  const read = file => readFileSync(path.join(root, file), 'utf8');
  const files = Object.fromEntries([...MANIFESTS, pkg, market, lock].map(file => [file, JSON.parse(read(file))]));
  const targets = [...MANIFESTS, pkg, lock].map(file => [file, files[file]]);
  targets.push([market, files[market].plugins.find(p => p.name === 'social-flow')],
    [lock + ' (root package)', files[lock].packages['']]);
  const source = read(entry);
  const versions = Object.fromEntries(targets.map(([key, obj]) => [key, obj?.version]));
  versions[entry] = source.match(handshake)?.[2];

  return {
    versions,
    write(version) {
      for (const [, obj] of targets) obj.version = version;
      for (const [file, json] of Object.entries(files)) {
        writeFileSync(path.join(root, file), JSON.stringify(json, null, 2) + '\n');
      }
      writeFileSync(path.join(root, entry), source.replace(handshake, (_, start, old, end) => start + version + end));
    },
  };
}

function parts(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('Expected a numeric major.minor.patch version, got ' + version);
  }
  return version.split('.').map(BigInt);
}

// A retry, a later dev change or an intentional minor release keeps its prepared version.
function nextVersion(current, bases) {
  const candidate = parts(current);
  let bump = false;
  for (const base of bases) {
    const prior = parts(base);
    const index = prior.findIndex((n, i) => n !== candidate[i]);
    if (index < 0) bump = true;
    else if (candidate[index] < prior[index]) throw new Error(current + ' is behind ' + base);
  }
  if (bump) candidate[2]++;
  return candidate.join('.');
}

function release(mode, bases, root = ROOT) {
  const { versions, write } = releaseFiles(root);
  const current = versions[pkg];
  for (const [file, version] of Object.entries(versions)) {
    if (version !== current) throw new Error(file + ' reports ' + version + ', expected ' + current);
  }
  const next = nextVersion(current, bases);
  if (next !== current) {
    if (mode !== '--prepare') throw new Error('Version ' + current + ' already used. Prepare ' + next + ' on dev first.');
    write(next);
  }
  return next;
}

if (require.main === module) {
  const [mode, ...refs] = process.argv.slice(2);
  if (!['--prepare', '--check'].includes(mode) || !refs.length) {
    throw new Error('Usage: plugin-release.js --prepare|--check BASE_REF [BASE_REF...]');
  }
  const bases = refs.map(ref => JSON.parse(execFileSync('git', ['show', ref + ':plugin.json'],
    { cwd: ROOT, encoding: 'utf8' })).version);
  console.log(release(mode, bases));
}

module.exports = { MANIFESTS, releaseFiles, release };
