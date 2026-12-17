#!/usr/bin/env node
/**
 * Inspect runtime and TypeScript type exports of barrel modules using the
 * TypeScript Compiler API in memory (no --emitDeclarationOnly required).
 * Read-only baseline tool (Phase 0).
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = join(serverDir, 'tsconfig.json');
const parsed = ts.parseJsonConfigFileContent(
  ts.readConfigFile(configPath, ts.sys.readFile).config,
  ts.sys,
  serverDir,
);

const program = ts.createProgram({
  rootNames: parsed.fileNames,
  options: { ...parsed.options, noEmit: true },
});
const checker = program.getTypeChecker();

const defaultTargets = [
  'src/handlers.ts',
  'src/tools.ts',
  'src/sns-client.ts',
  'src/storyboard.ts',
  'src/video-routing.ts',
];

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const files = targets.length > 0 ? targets : defaultTargets;
const report = {};

for (const rel of files) {
  const abs = resolve(serverDir, rel);
  const sf = program.getSourceFile(abs);
  if (!sf) throw new Error(`Source file not in tsconfig program: ${rel}`);
  const modSym = checker.getSymbolAtLocation(sf);
  const exports = modSym ? checker.getExportsOfModule(modSym) : [];
  const runtimeExports = [];
  const typeExports = [];
  for (const sym of exports) {
    const resolved = (sym.flags & ts.SymbolFlags.Alias) ? checker.getAliasedSymbol(sym) : sym;
    const isValue = Boolean(resolved.flags & ts.SymbolFlags.Value);
    const decl = resolved.valueDeclaration ?? resolved.declarations?.[0];
    const sig = decl
      ? checker.typeToString(
          checker.getTypeOfSymbolAtLocation(sym, decl),
          decl,
          ts.TypeFormatFlags.NoTruncation,
        )
      : 'unknown';
    const row = { name: sym.name, kind: isValue ? 'runtime' : 'type', signature: sig };
    if (isValue) runtimeExports.push(row);
    else typeExports.push(row);
  }
  runtimeExports.sort((a, b) => a.name.localeCompare(b.name));
  typeExports.sort((a, b) => a.name.localeCompare(b.name));
  report[rel] = {
    runtimeCount: runtimeExports.length,
    typeCount: typeExports.length,
    totalCount: runtimeExports.length + typeExports.length,
    runtime: runtimeExports.map((r) => r.name),
    types: typeExports.map((r) => r.name),
  };
}

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} else {
  for (const [rel, info] of Object.entries(report)) {
    process.stdout.write(`${rel}: ${info.runtimeCount} runtime + ${info.typeCount} type = ${info.totalCount} exports\n`);
  }
}
