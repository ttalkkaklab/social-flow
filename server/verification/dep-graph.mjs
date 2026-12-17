#!/usr/bin/env node
/**
 * Inventory resolved server/src -> skills/ dependency edges across static imports,
 * createRequire calls, dynamic path helpers, and resource reads.
 * Read-only baseline tool (Phase 0).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const srcDir = join(root, 'server/src');

const patterns = [
  { kind: 'static_import', re: /\bfrom\s+['"]([^'"]*skills\/[^'"]+)['"]/g },
  { kind: 'dynamic_import', re: /\bimport\(\s*['"]([^'"]*skills\/[^'"]+)['"]\s*\)/g },
  { kind: 'create_require', re: /\b(?:load|require|loadSceneRuntime|req)\(\s*['"]([^'"]*skills\/[^'"]+)['"]\s*\)/g },
  { kind: 'literal_skill_path', re: /['"]((?:(?:\.\.\/)*)?skills\/[A-Za-z0-9_./-]+\.(?:c?js|mjs|json|py|sh|tsv|md|html))['"]/g },
];

const edges = [];
const seen = new Set();

for (const entry of readdirSync(srcDir).sort()) {
  if (!entry.endsWith('.ts')) continue;
  const abs = join(srcDir, entry);
  const rel = relative(root, abs);
  const text = readFileSync(abs, 'utf8');
  for (const { kind, re } of patterns) {
    re.lastIndex = 0;
    for (const match of text.matchAll(re)) {
      const rawTarget = match[1];
      const normalized = rawTarget.startsWith('skills/')
        ? rawTarget
        : relative(root, resolve(dirname(abs), rawTarget));
      if (!normalized.startsWith('skills/')) continue;
      const key = `${rel}|${kind}|${normalized}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ importer: rel, kind, target: normalized });
    }
  }
}

const byKind = {};
for (const edge of edges) byKind[edge.kind] = (byKind[edge.kind] ?? 0) + 1;

const summary = {
  scannedTsFiles: readdirSync(srcDir).filter((f) => f.endsWith('.ts')).length,
  uniqueEdges: edges.length,
  byKind,
  edges,
};

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
} else {
  process.stdout.write(
    `dep-graph: ${summary.scannedTsFiles} TS files, ${summary.uniqueEdges} unique server/src -> skills/ edges (${JSON.stringify(byKind)})\n`,
  );
}
