import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// The authoring helpers also run directly from a marketplace install without node_modules.
const result = await build({
  stdin: {
    contents: "export { default as MarkdownIt } from 'markdown-it'; export { Parser as HtmlParser } from 'htmlparser2';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'neutral',
  target: 'node20',
  mainFields: ['module', 'main'],
  format: 'cjs',
  minify: true,
  metafile: true,
  write: false,
});

// Carry the redistribution notices with the standalone file.
const packages = new Set();
for (const { inputs } of Object.values(result.metafile.outputs)) {
  for (const file of Object.keys(inputs)) {
    if (!file.startsWith('node_modules/')) continue;
    const root = file.match(/^(.*node_modules\/[^/]+)/)[1];
    packages.add(root);
  }
}
const notices = [];
for (const root of [...packages].sort()) {
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const licenses = readdirSync(root).filter(name => /^(?:license|copying)(?:[.-]|$)/i.test(name)).sort();
  if (!licenses.length) throw new Error('Missing redistribution notice for ' + root);
  for (const name of licenses) notices.push(manifest.name + ' ' + manifest.version + '\n' + readFileSync(path.join(root, name), 'utf8'));
}
writeFileSync('../skills/_shared/episode-authoring/markdown-runtime.cjs', '/*!\n' + notices.join('\n').replace(/[ \t]+$/gm, '').replaceAll('*/', '* /') + '\n*/\n' + result.outputFiles[0].text);
