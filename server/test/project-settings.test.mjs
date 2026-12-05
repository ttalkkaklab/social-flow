import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { manageProject } = require('../../skills/_shared/project-settings.js');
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
test('optional spoken/subtitle/review languages survive a new episode snapshot', t => {
  const root = workspace(t);
  const languages = { speech: 'vi', subtitles: ['ko', 'en', 'zh-Hans', 'ja'], review: ['vi', 'ko', 'en', 'zh-Hans', 'ja'] };
  assert.equal(init(root, { ...defaults(), languages }).status, 'ready');
  const episode = call(root, 'episode', { topic: 'one' });
  assert.deepEqual(episode.handoff.LANGUAGES, languages);
  assert.throws(() => call(root, 'update', { expectedRevision: call(root, 'status').revision, request: 'Use invalid language', settings: { languages: { ...languages, speech: 'vi_VN' } } }), /languages requires/);
  assert.deepEqual(call(root, 'status').config.languages, languages);
});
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

test('H3 music preference survives the episode snapshot and board handoff', t => {
  const root = workspace(t);
  const project = init(root);
  assert.equal(call(root, 'episode', { topic: 'before' }).handoff.PRODUCTION.h3BackgroundMusic, undefined);
  const update = value => call(root, 'update', { expectedRevision: project.revision, request: 'Change H3 background music',
    settings: { production: { ...project.config.production, h3BackgroundMusic: value } } });
  assert.throws(() => update('false'), /h3BackgroundMusic must be a boolean/);
  update(false);
  const episode = call(root, 'episode', { topic: 'after' });
  assert.equal(episode.snapshot.config.production.h3BackgroundMusic, false);
  assert.equal(episode.handoff.PRODUCTION.h3BackgroundMusic, false);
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

test('legacy settings accept each missing model without changing prior selections or snapshots', t => {
  const root = workspace(t), state = init(root);
  const snap = call(root, 'episode', { topic: 'old' }).snapshot.file;
  const before = fs.readFileSync(snap);
  const old = state.config;
  delete old.workspace;
  delete old.models.music;
  delete old.models.speech;
  fs.writeFileSync(state.file, JSON.stringify(old));
  assert.deepEqual(call(root, 'status').missing.sort(), ['models.music', 'models.speech', 'workspace']);
  call(root, 'select', { request: 'Keep this workspace' });
  assert.equal(init(root, { models: { music: { engine: 'none' }, speech: { engine: 'none' } } }).status, 'ready');
  assert.deepEqual(call(root, 'status').config.models.video, old.models.video);
  assert.deepEqual(fs.readFileSync(snap), before);
});

test('first setup offers the BGM choice after video and carries an explicit decline into episodes', t => {
  const root = workspace(t);
  const menu = call(root, 'options');
  assert.deepEqual(menu.modelSetupOrder, ['video', 'music', 'image', 'speech']);
  assert.equal(menu.musicCatalog.noGeneration.engine, 'none');
  const choices = defaults();
  choices.models.music = menu.musicCatalog.noGeneration;
  assert.equal(init(root, choices).status, 'ready');
  assert.deepEqual(call(root, 'episode', { topic: 'one' }).snapshot.config.models.music, choices.models.music);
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

test('project status exposes retired speech and explicit updates repair it without resetting other choices', t => {
  const root = workspace(t), initial = init(root);
  const old = initial.config;
  old.models.speech = { engine: 'supertonic' };
  fs.writeFileSync(initial.file, JSON.stringify(old));
  const pending = call(root, 'status');
  assert.equal(pending.status, 'migration_required');
  assert.ok(pending.missing.includes('models.speech'));
  assert.throws(() => call(root, 'episode', { topic: 'blocked' }), /models.speech/);
  const fixed = call(root, 'update', { expectedRevision: pending.revision, request: 'Use ElevenLabs v4', settings: { models: { speech: { engine: 'elevenlabs', model: 'eleven_v4' } } } });
  assert.equal(fixed.status, 'ready');
  assert.deepEqual(fixed.config.sns, pending.config.sns);
  assert.deepEqual(fixed.config.models.video, pending.config.models.video);
});
test('resuming an existing episode still requires complete project setup', t => {
  const root = workspace(t); init(root);
  call(root, 'episode', { topic: 'resume' });
  fs.rmSync(path.join(root, 'data/history/profile.md'));
  assert.throws(() => call(root, 'episode', { topic: 'resume' }), /project_setup_required/);
});

test('the channel music direction is saved with the production settings and bad notes are refused', t => {
  const root = workspace(t), ready = init(root);
  const note = '2026-11-08 user: music under every shot is too much; score the turns';
  const saved = call(root, 'update', { expectedRevision: ready.revision, request: 'Record the music feedback',
    settings: { production: { ...defaults().production, musicDirection: [note] } } });
  assert.deepEqual(call(root, 'status').config.production.musicDirection, [note]);
  assert.throws(() => call(root, 'update', { expectedRevision: saved.revision, request: 'Empty note',
    settings: { production: { ...defaults().production, musicDirection: [''] } } }), /musicDirection/);
});

test('the standing cliché choice is saved as on or off and handed to new episode boards', t => {
  const root = workspace(t), ready = init(root);
  assert.equal(call(root, 'episode', { topic: 'before' }).handoff.PRODUCTION.clicheUse, undefined);
  const saved = call(root, 'update', { expectedRevision: ready.revision, request: 'Never use clichés on this channel',
    settings: { production: { ...defaults().production, clicheUse: 'off' } } });
  assert.equal(call(root, 'episode', { topic: 'after' }).handoff.PRODUCTION.clicheUse, 'off');
  assert.throws(() => call(root, 'update', { expectedRevision: saved.revision, request: 'Sometimes',
    settings: { production: { ...defaults().production, clicheUse: 'sometimes' } } }), /clicheUse is "on" or "off"/);
});

test('TikTok can be added to a legacy four-platform project without changing other connections', t => {
  const root = workspace(t);
  const initial = init(root);
  const updated = call(root, 'update', { expectedRevision: initial.revision, request: 'Connect TikTok', settings: {
    sns: { ...initial.config.sns, tiktok: { enabled: true, status: 'pending', handle: 'mochiandbovn' } },
  } });
  assert.deepEqual(updated.config.sns.youtube, initial.config.sns.youtube);
  assert.equal(updated.config.sns.tiktok.credentialRef, '${SNS_TOKEN_DIR}/history/tiktok-oauth.json');
  assert.ok(updated.pendingConnections.includes('tiktok'));
  assert.ok(call(root, 'episode', { topic: 'with-tiktok' }).snapshot.config.sns.tiktok.enabled);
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
