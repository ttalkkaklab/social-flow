import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { manageProject, requireReadyProject, savedSpelling } = require('../../skills/_shared/project-settings.js');
const { savedPaths } = await import('../dist/project.js');
const modelSettings = require('../../skills/_shared/model-settings.js');
const hook = require.resolve('../../hooks/project-context.js');
const defaults = () => ({
  project: { name: 'History', channel: 'history' }, videoType: { id: 'documentary' },
  models: { music: { engine: 'none' }, video: { engine: 'seedance', model: 'dreamina-seedance-2-0-260128', resolution: '720p' }, speech: { engine: 'elevenlabs', model: 'eleven_v4' }, image: { engine: 'host', model: 'host-managed', host: 'codex' } },
  style: { preset: 'webtoon', palette: 'ochre and blue' },
  production: { mode: 'video_50', renderRatioVersion: 1, format: 'shorts-9x16', previzRenderer: 'blender', episodeBudgetUsd: 5 },
  sns: Object.fromEntries(['threads', 'instagram', 'facebook', 'youtube'].map(p => [p, { enabled: p === 'youtube', status: p === 'youtube' ? 'pending' : 'disabled' }])),
});
const profileMarkdown = '---\nname: History\nslug: history\n---\n# History\n\nAn existing authored channel profile.\n';
function workspace(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'social flow project ')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function init(root, settings = defaults()) {
  call(root, 'select', { request: 'Use this project directory' });
  return manageProject({ action: 'init', workspace: root, settings, request: 'Use the selected history project defaults', profileMarkdown });
}
function call(root, action, extra = {}) { return manageProject({ workspace: root, action, ...extra }); }

test('initial setup records every preference and creates reusable directories without credentials', t => {
  const root = workspace(t);
  const initial = call(root, 'status');
  assert.equal(initial.status, 'project_setup_required');
  assert.throws(() => call(root, 'init', { settings: defaults(), profileMarkdown, request: 'Use these models' }), /project_setup_required: workspace/);
  assert.deepEqual(fs.readdirSync(root), []);
  const state = init(root);
  assert.equal(state.status, 'ready');
  assert.deepEqual(state.pendingConnections, ['youtube']);
  assert.equal(state.config.sns.youtube.credentialRef, '${SNS_TOKEN_DIR}/history/youtube-oauth-client.json');
  assert.equal(state.config.style.preset, 'webtoon');
  assert.equal(state.config.production.mode, 'video_50');
  assert.equal(fs.readFileSync(state.paths.profile, 'utf8'), profileMarkdown);
  assert.ok(fs.statSync(state.paths.episodes).isDirectory());
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /\/\.social-flow\//);
  assert.equal(fs.existsSync(path.join(root, 'data/history/assets/branding')), false);
});

test('the selected directory persists before setup and copied settings need their own selection', t => {
  const root = path.join(workspace(t), 'new project');
  assert.throws(() => manageProject({ action: 'select' }), /project_setup_required: workspace/);
  assert.throws(() => call(root, 'select'), /directory selection/);
  assert.ok(!fs.existsSync(root));
  const selected = call(root, 'select', { request: 'Work in the new project directory' });
  assert.equal(selected.config.workspace, root);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^\/\.social-flow\/\s*$/m);
  assert.equal(selected.status, 'project_setup_required');
  const choices = defaults();
  for (const kind of Object.keys(choices.models)) {
    const incomplete = structuredClone(choices);
    delete incomplete.models[kind];
    assert.ok(selected.missing.includes('models.' + kind));
    assert.throws(() => init(root, incomplete), new RegExp('models\\.' + kind));
  }
  assert.equal(call(root, 'status').revision, selected.revision);
  assert.throws(() => call(root, 'episode', { topic: 'blocked' }), /project_setup_required/);
  assert.ok(!fs.existsSync(path.join(root, 'data')));
  init(root, choices);
  const other = workspace(t);
  fs.cpSync(root, other, { recursive: true });
  const copied = call(other, 'status');
  assert.deepEqual(copied.missing, ['workspace']);
  assert.throws(() => call(other, 'episode', { topic: 'blocked' }), /project_setup_required: workspace/);
  const ready = call(other, 'select', { request: 'Use these choices in the copy' });
  assert.equal(ready.status, 'ready');
  assert.deepEqual(ready.config.models, choices.models);
  assert.equal(call(other, 'episode', { topic: 'first' }).snapshot.config.workspace, other);
  assert.equal(call(root, 'status').config.workspace, root);
});

test('repeated init and interrupted directory repair preserve settings, assets, profile and custom ignores', t => {
  const root = workspace(t);
  fs.writeFileSync(path.join(root, '.gitignore'), 'custom-file');
  const first = init(root);
  const bytes = fs.readFileSync(first.file, 'utf8');
  fs.writeFileSync(path.join(root, 'data/history/assets/custom.txt'), 'keep');
  init(root);
  assert.equal(fs.readFileSync(first.file, 'utf8'), bytes);
  fs.rmSync(first.paths.catalog);
  const repaired = call(root, 'init');
  assert.equal(repaired.revision, first.revision);
  assert.ok(fs.existsSync(first.paths.catalog));
  assert.equal(fs.readFileSync(path.join(root, 'data/history/assets/custom.txt'), 'utf8'), 'keep');
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^custom-file\n/);
  assert.throws(() => init(root, { ...defaults(), style: { preset: 'photoreal' } }), /use update/);
  assert.throws(() => call(root, 'init', { profileMarkdown: 'different' }), /Existing channel profile differs/);
});

test('multiple episodes inherit full snapshots and later default edits affect only new episodes', t => {
  const root = workspace(t);
  const first = init(root);
  const a = call(root, 'episode', { topic: 'history-01' });
  const b = call(root, 'episode', { topic: 'history-02' });
  assert.deepEqual(a.snapshot.config, b.snapshot.config);
  assert.equal(a.handoff.PRODUCTION.style.selection.kind, 'standing');
  assert.equal(a.handoff.FORMAT, 'shorts-9x16');
  assert.equal(a.handoff.PRODUCTION.previz.renderer, 'blender');
  fs.writeFileSync(path.join(a.episode, 'storyboard/scenes.js'), 'approved board');
  call(root, 'update', { expectedRevision: first.revision, request: 'Change future artwork', settings: { style: { preset: 'photoreal' } } });
  const resumed = call(root, 'episode', { topic: 'history-01' });
  assert.equal(resumed.status, 'resumed');
  assert.equal(resumed.snapshot.config.style.preset, 'webtoon');
  assert.equal(fs.readFileSync(path.join(a.episode, 'storyboard/scenes.js'), 'utf8'), 'approved board');
  assert.equal(call(root, 'episode', { topic: 'history-03' }).snapshot.config.style.preset, 'photoreal');
  assert.throws(() => call(root, 'update', { expectedRevision: first.revision, request: 'Stale change', settings: { style: { preset: 'webtoon' } } }), /revision/);
});

test('episode setup rejects a second spelling or take before creating a directory and keeps independent releases', t => {
  const root = workspace(t);
  init(root);
  const open = topic => call(root, 'episode', { topic });
  const original = open('s2e01-key');
  for (const topic of ['s2e1-key', 's2e01-key-copy-2', 's2e01-key-retake', 's2e01-key-v3', 's02e01-key']) {
    assert.throws(() => open(topic), e => e.message.includes('episode_exists') && e.message.includes(original.episode));
    assert.ok(!fs.existsSync(path.join(path.dirname(original.episode), topic)));
  }
  assert.equal(open('s2e01-key').status, 'resumed');
  for (const topic of ['s3e01-key', 'ep01-key', 'ep-l01-key', 'ep01-04-omnibus', 'ep01-key-part-2'])
    assert.equal(open(topic).status, 'created');
  open('minimap-guide');
  for (const suffix of ['draft', 'backup', 'take-2', 'v2'])
    assert.throws(() => open('minimap-guide-' + suffix), /episode_exists/);
  open('ep01-ep04-recap');
  assert.throws(() => open('ep1-ep04-recap'), /episode_exists/);
});

test('a project folder reached in the other Unicode form is the same project', t => {
  const name = '이세계 미니맵', saved = path.join(workspace(t), name.normalize('NFC')), other = path.join(path.dirname(saved), name.normalize('NFD'));
  fs.mkdirSync(other);
  if (!fs.existsSync(saved)) return t.skip('this file system tells the two forms apart');
  init(saved);
  const { episode } = call(saved, 'episode', { topic: 'one' });
  const settings = path.join(saved, '.social-flow/models.json'), before = fs.readFileSync(settings, 'utf8');
  assert.equal(call(other, 'status').status, 'ready');
  // Selecting the folder again in the other form must not rewrite the path that stored plans carry.
  assert.equal(call(other, 'select', { request: 'Use this project directory' }).workspace, saved);
  assert.equal(fs.readFileSync(settings, 'utf8'), before);
  const inside = path.join(other, path.relative(saved, episode));
  assert.equal(path.dirname(inside), requireReadyProject(inside, episode).paths.episodes);
  assert.deepEqual(savedPaths({ episode: inside, rows: [{ clip: inside + '/a.mp4' }], note: inside + '/../대사 // 대본' }),
    { episode, rows: [{ clip: episode + '/a.mp4' }], note: episode + '/../대사 // 대본' });
  // A copied folder still needs its own selection.
  const copy = path.join(path.dirname(saved), '복사본');
  fs.cpSync(saved, copy, { recursive: true });
  assert.equal(savedSpelling(copy), copy);
  assert.ok(call(copy, 'status').missing.includes('workspace'));
});

test('model-only legacy config gains only missing fields and legacy boards are not relabelled', t => {
  const root = workspace(t);
  const d = defaults();
  modelSettings.saveSettings(root, d.models, { request: 'Original model choices', videoType: d.videoType });
  const { models, videoType, ...missing } = d;
  assert.ok(call(root, 'status').missing.includes('sns'));
  const ready = init(root, missing);
  assert.deepEqual(ready.config.models, models);
  const dir = path.join(root, 'data/history/episodes/old/storyboard');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'scenes.js'), 'legacy board');
  assert.equal(call(root, 'episode', { topic: 'old' }).status, 'legacy_episode');
  assert.equal(fs.existsSync(path.join(dir, '../.work')), false);
  const updated = modelSettings.saveSettings(root, { image: { engine: 'zimage' } }, { request: 'Change image engine', expectedRevision: ready.revision });
  assert.deepEqual(updated.config.sns, ready.config.sns);
  assert.deepEqual(updated.config.production, ready.config.production);
});

test('invalid choices and credential payloads fail without creating content or overwriting config', t => {
  const root = workspace(t);
  for (const mutate of [
    d => { d.models = null; },
    d => { d.style.preset = 'unknown'; },
    d => { d.production.mode = 'hybrid'; },
    d => { d.production.episodeBudgetUsd = -1; },
    d => { d.production.renderRatioVersion = 2; },
    d => { d.sns.youtube.token = 'secret'; },
    d => { d.sns.youtube.status = 'connected'; },
    d => { d.project.channel = '../outside'; },
    d => { d.sns.youtube.credentialRef = '/tmp/token'; },
  ]) {
    const d = defaults(); mutate(d);
    assert.throws(() => init(root, d));
    assert.equal(fs.existsSync(path.join(root, 'data')), false);
    assert.equal(call(root, 'status').config.models, undefined);
  }
  const first = init(root);
  const bytes = fs.readFileSync(first.file, 'utf8');
  assert.throws(() => call(root, 'update', { expectedRevision: first.revision, request: 'Unknown fields', settings: { access_token: 'secret' } }), /supported project fields/);
  assert.equal(fs.readFileSync(first.file, 'utf8'), bytes);
});

test('path traversal, linked destinations and concurrent locks do not write outside the project', t => {
  const root = workspace(t), outside = workspace(t);
  fs.symlinkSync(outside, path.join(root, 'data'), 'dir');
  assert.throws(() => init(root), /symbolic link/);
  assert.deepEqual(fs.readdirSync(outside), []);
  fs.unlinkSync(path.join(root, 'data'));
  init(root);
  assert.throws(() => call(root, 'episode', { topic: '../escape' }), /slug/);
  fs.symlinkSync(outside, path.join(root, 'data/history/episodes/linked'), 'dir');
  assert.throws(() => call(root, 'episode', { topic: 'linked' }), /symbolic link/);
  fs.mkdirSync(path.join(root, '.social-flow/project.lock'));
  assert.throws(() => call(root, 'init'), /EEXIST/);
  assert.ok(fs.existsSync(path.join(root, '.social-flow/project.lock')));
});

test('corrupt files fail explicitly and the read-only hook never echoes file contents', t => {
  const root = workspace(t);
  fs.mkdirSync(path.join(root, '.social-flow'));
  fs.writeFileSync(path.join(root, '.social-flow/models.json'), '{secret_token: DO_NOT_ECHO');
  assert.throws(() => call(root, 'status'), /invalid or unreadable/);
  const result = spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: root }), encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.doesNotMatch(result.stdout, /DO_NOT_ECHO/);
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput.hookEventName, 'SessionStart');
  assert.equal(fs.readFileSync(path.join(root, '.social-flow/models.json'), 'utf8'), '{secret_token: DO_NOT_ECHO');
});

test('Veo previews in workspace defaults preserve a running LTX episode and require migration for new episodes', t => {
  const root = workspace(t), choices = defaults();
  choices.models.video = { engine: 'ltx-api', model: 'ltx-2-5-pro', operation: 'image', resolution: '1920x1080' };
  const ready = init(root, choices);
  const first = call(root, 'episode', { topic: 'running' });
  const config = JSON.parse(fs.readFileSync(ready.file));
  config.models.video = { engine: 'veo', model: 'veo-3.1-fast-generate-preview' };
  fs.writeFileSync(ready.file, JSON.stringify(config));
  assert.equal(call(root, 'status').status, 'migration_required');
  assert.deepEqual(call(root, 'episode', { topic: 'running' }).snapshot.config.models.video, first.snapshot.config.models.video);
  assert.throws(() => call(root, 'episode', { topic: 'new' }), /migration_required/);
  const menu = call(root, 'options').videoAdapters;
  assert.equal(menu.filter(a => a.engine === 'veo').length, 4);
  assert.equal(menu.filter(a => a.engine === 'ltx-api').length, 2);
});

test('local MLX H3 setup gates variable steps and resolution on init/video-update/new-episode without breaking existing workspaces', t => {
  const root = workspace(t);
  const opts = call(root, 'options');
  assert.equal(opts.localH3.packs.length, 10);

  // Variable-step local H3 pack requires explicit steps and resolution on init.
  const missingSteps = defaults();
  missingSteps.models.speech = { engine: 'none' };
  missingSteps.models.video = { engine: 'mlx', model: 'ddalcu/MiniMax-H3-FL2VA-MLX-Serve-8bit', resolution: '448x768' };
  assert.throws(() => init(root, missingSteps), /models\.video\.steps/);

  const missingRes = structuredClone(missingSteps);
  missingRes.models.video = { engine: 'mlx', model: 'ddalcu/FastH3-Omni-MLX-Serve-8bit' };
  assert.throws(() => init(root, missingRes), /models\.video\.resolution/);

  // Dual-pack init requires frameSteps on a variable-step companion pack and propagates local H3 keys into episode handoff.
  const dual = structuredClone(missingSteps);
  dual.models.video = {
    engine: 'mlx',
    model: 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit',
    steps: 28,
    frameModel: 'hancheng-ai/HyperFlow-H3-Flash-FL2VA-MLX-Serve-8bit',
    resolution: '448x768',
  };
  assert.throws(() => init(root, dual), /models\.video\.frameSteps/);
  dual.models.video.frameSteps = 8;
  const ready = init(root, dual);
  assert.equal(ready.status, 'ready');
  const ep = call(root, 'episode', { topic: 'dual-pack-ep' });
  assert.equal(ep.handoff.PRODUCTION.videoModel.steps, 28);
  assert.equal(ep.handoff.PRODUCTION.videoModel.frameModel, 'hancheng-ai/HyperFlow-H3-Flash-FL2VA-MLX-Serve-8bit');
  assert.equal(ep.handoff.PRODUCTION.videoModel.frameSteps, 8);

  // Legacy pre-gate workspace without steps/resolution stays ready for status, requireReadyProject, existing episode resume, and SNS updates,
  // while gating new episode creation and video updates until steps + resolution are supplied.
  const legacyCfg = JSON.parse(fs.readFileSync(ready.file, 'utf8'));
  legacyCfg.models.video = { engine: 'mlx', model: 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit' };
  fs.writeFileSync(ready.file, JSON.stringify(legacyCfg, null, 2));
  const legacyStatus = call(root, 'status');
  assert.equal(legacyStatus.status, 'ready');
  assert.deepEqual(legacyStatus.advice, ['models.video.steps', 'models.video.resolution']);
  assert.equal(requireReadyProject(root).status, 'ready');
  assert.equal(call(root, 'episode', { topic: 'dual-pack-ep' }).status, 'resumed');
  const snsUpdated = call(root, 'update', {
    expectedRevision: legacyStatus.revision,
    request: 'Enable Instagram pending connection',
    settings: { sns: { ...legacyStatus.config.sns, instagram: { enabled: true, status: 'pending' } } },
  });
  assert.equal(snsUpdated.status, 'ready');
  assert.throws(() => call(root, 'episode', { topic: 'new-unconfigured-h3' }), /models\.video\.steps/);
});
