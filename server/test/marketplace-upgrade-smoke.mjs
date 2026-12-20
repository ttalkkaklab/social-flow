// Exercise the two Git marketplace clients against exact Git trees, without publishing either one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const [previous, candidate = 'HEAD'] = process.argv.slice(2);
if (!previous) throw new Error('Usage: node server/test/marketplace-upgrade-smoke.mjs PREVIOUS [CANDIDATE]');
const repo = resolve(import.meta.dirname, '../..');
const home = realpathSync(mkdtempSync(join(tmpdir(), 'social-flow-upgrade-')));
const remote = join(home, 'marketplace.git');
const plugin = 'social-flow@social-flow';
const source = 'https://marketplace.invalid/social-flow.git';
const env = {
  HOME: home, PATH: process.env.PATH, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', NO_COLOR: '1', GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'file', GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'url.' + pathToFileURL(remote).href + '.insteadOf', GIT_CONFIG_VALUE_0: source,
};
const run = (cmd, ...args) => execFileSync(cmd, args, {
  cwd: home, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024,
}).trim();
const git = (...args) => run('git', '-C', repo, ...args);
const local = (...args) => run('git', '--git-dir=' + remote, ...args);
const version = ref => JSON.parse(git('show', ref + ':plugin.json')).version;

// Create a two-commit remote even when the Actions checkout has shallow history.
function publish(ref, parent) {
  const tree = git('rev-parse', ref + '^{tree}');
  const commit = local('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    'commit-tree', tree, '-m', version(ref), ...(parent ? ['-p', parent] : []));
  local('update-ref', 'refs/heads/main', commit);
  return commit;
}

async function verify(ref) {
  const expected = version(ref);
  const claude = JSON.parse(run('claude', 'plugin', 'list', '--json')).find(p => p.id === plugin);
  const codex = JSON.parse(run('codex', 'plugin', 'list', '--marketplace', 'social-flow', '--json'))
    .installed.find(p => p.pluginId === plugin);
  const codexMcp = JSON.parse(run('codex', 'mcp', 'list', '--json')).find(p => p.name === 'social-flow');
  assert.equal(codexMcp?.enabled, true, 'Codex must register the Social Flow server');
  for (const [host, installed] of Object.entries({ claude, codex })) {
    assert.equal(installed?.enabled, true, host + ' must enable the plugin');
    assert.equal(installed.version, expected, host + ' installed version');
    const root = join(home, '.' + host, 'plugins/cache/social-flow/social-flow', expected);
    if (host === 'claude') assert.equal(realpathSync(installed.installPath), root);
    const bundle = 'server/dist/bundle.js';
    const server = host === 'claude' ? claude.mcpServers['social-flow'] : codexMcp.transport;
    assert.equal(server.command, 'node', host + ' MCP command');
    const expand = value => host === 'claude' ? value.replace('${CLAUDE_PLUGIN_ROOT}', root) : value;
    const args = server.args.map(expand);
    const cwd = expand(server.cwd ?? home);
    assert.deepEqual(args.map(arg => resolve(cwd, arg)), [join(root, bundle)], host + ' MCP path');
    for (const file of [bundle, 'skills/storyboard/SKILL.md']) {
      assert.equal(git('hash-object', join(root, file)), git('rev-parse', ref + ':' + file), host + ' ' + file);
    }
    const client = new Client({ name: 'marketplace-upgrade', version: '1' });
    try {
      await client.connect(new StdioClientTransport({ command: server.command, args, cwd, env, stderr: 'pipe' }));
      assert.equal(client.getServerVersion()?.version, expected);
      const result = await client.callTool({ name: 'project_manage', arguments: { action: 'options' } });
      assert.ok(!result.isError);
      const formats = JSON.stringify(result.content);
      for (const id of ['shorts-9x16', 'youtube-long-16x9']) assert.ok(formats.includes(id));
      console.log(host, expected, 'installed, files match and project_manage passed');
    } finally {
      await client.close();
    }
  }
}

try {
  mkdirSync(env.CODEX_HOME);
  mkdirSync(env.CLAUDE_CONFIG_DIR);
  run('git', 'init', '--bare', '--initial-branch=main', remote);
  writeFileSync(join(remote, 'objects/info/alternates'), git('rev-parse', '--path-format=absolute', '--git-path', 'objects') + '\n');
  const initial = publish(previous);
  run('claude', 'plugin', 'marketplace', 'add', source);
  run('claude', 'plugin', 'install', plugin);
  run('codex', 'plugin', 'marketplace', 'add', source);
  run('codex', 'plugin', 'add', plugin);
  await verify(previous);

  publish(candidate, initial);
  run('claude', 'plugin', 'marketplace', 'update', 'social-flow');
  run('claude', 'plugin', 'update', plugin);
  run('codex', 'plugin', 'marketplace', 'upgrade', 'social-flow');
  run('codex', 'plugin', 'add', plugin);
  await verify(candidate);
} finally {
  rmSync(home, { recursive: true, force: true });
}
