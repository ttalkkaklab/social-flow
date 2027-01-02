'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const models = require('./model-settings.js');
const config = require('./project-config.js');
const localH3 = require('./local-h3.js');
const { episodeIdentity, sameFolder } = require('./episode-identity.js');
const SETTINGS_KEYS = ['models', 'videoType', ...config.PROJECT_FIELDS];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// All paths we create are under the explicit workspace; no linked managed directories.
function managed(root, relative, type) {
  const parts = relative.split('/');
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (stat.isSymbolicLink()) throw new Error(`Managed path is a symbolic link: ${relative}`);
    const expected = i === parts.length - 1 ? type : 'directory';
    if (expected === 'directory' ? !stat.isDirectory() : !stat.isFile()) throw new Error(`Expected ${expected}: ${relative}`);
  }
  return current;
}

function read(root) {
  managed(root, '.social-flow/models.json', 'file');
  try { return models.readSettings(root); }
  catch { throw new Error('Project settings are invalid or unreadable; repair .social-flow/models.json explicitly, do not reset it'); }
}

function layout(root, channel) {
  if (!config.SLUG.test(channel || '')) throw new Error('Invalid channel slug');
  const base = `data/${channel}`;
  return {
    profile: managed(root, `${base}/profile.md`, 'file'),
    catalog: managed(root, `${base}/assets/catalog.md`, 'file'),
    episodes: managed(root, `${base}/episodes`, 'directory'),
  };
}

// macOS keeps a folder name in the form it was created with, and the same Korean name also arrives in the other
// Unicode form. Plans and settings compare paths as text, so give a path the spelling its project saved.
function savedSpelling(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || /^[\x00-\x7f]*$/.test(file)) return file;
  for (let dir = file; ; dir = path.dirname(dir)) {
    const root = path.resolve(dir), settings = path.join(root, models.SETTINGS_FILE);
    // "a/../b" still names a step inside the project. Stop at the project folder itself.
    if (root === dir.replace(/(?<=.)\/+$/, '') && fs.existsSync(settings)) {
      let saved;
      try { saved = JSON.parse(fs.readFileSync(settings, 'utf8')).workspace; } catch { return file; }
      if (typeof saved !== 'string' || saved === root || saved.normalize() !== root.normalize()) return file;
      const [a, b] = [saved, root].map(folder => fs.statSync(folder, { throwIfNoEntry: false }));
      // Only the folder part changes. A sentence that starts with this path keeps the rest of its text.
      return a && b && a.dev === b.dev && a.ino === b.ino ? saved + file.slice(dir.replace(/\/+$/, '').length) : file;
    }
    if (dir === path.dirname(dir)) return file;
  }
}
const samePath = (a, b) => a === b || savedSpelling(a) === savedSpelling(b);

function status(root) {
  const saved = read(root);
  const missing = config.missingProjectFields(saved.config);
  if (!samePath(saved.config?.workspace, root)) missing.unshift('workspace');
  if (saved.status === 'migration_required') missing.push(...saved.retired);
  const paths = saved.config?.project ? layout(root, saved.config.project.channel) : undefined;
  if (paths) for (const [key, file] of Object.entries(paths)) if (!fs.existsSync(file)) missing.push(key);
  const advice = localH3.missingLocalH3SetupFields(saved.config?.models?.video);
  return {
    ...saved, workspace: root, status: saved.status === 'migration_required' ? 'migration_required' : missing.length ? 'project_setup_required' : 'ready', missing,
    ...(advice.length ? { advice } : {}),
    paths,
    pendingConnections: Object.entries(saved.config?.sns || {}).filter(([, a]) => a.enabled && a.status !== 'connected').map(([name]) => name),
    connectionNote: 'Saved connection status is historical. Recheck sns_account_check before publishing; setup does not authorize publication.',
  };
}

// Episode and channel paths select their own project, even inside another configured workspace.
// A missing settings file there must never fall back to an enclosing project's choices.
function requireReadyProject(target, output, { allowVideoSnapshot = false } = {}) {
  if (typeof target !== 'string' || !path.isAbsolute(target))
    throw new Error('project_setup_required: workspace — ask the user for the project directory');
  let existing = path.resolve(target);
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) throw new Error('project_setup_required: workspace does not exist');
    existing = parent;
  }
  let dir = path.join(fs.realpathSync(existing), path.relative(existing, path.resolve(target)));
  for (;;) {
    const parent = path.dirname(dir);
    const channelData = path.dirname(parent);
    const channelPath = ['episodes', 'assets'].includes(path.basename(dir)) && path.basename(channelData) === 'data';
    if (channelPath || fs.existsSync(path.join(dir, '.social-flow/models.json'))) {
      const root = channelPath ? path.dirname(channelData) : dir;
      if (!fs.existsSync(root)) throw new Error(`project_setup_required: workspace — ask the user to select the project directory for ${root}`);
      const state = status(root);
      if (state.status === 'migration_required' && allowVideoSnapshot && state.missing.every(field => field === 'models.video') &&
          fs.existsSync(target) && path.dirname(fs.realpathSync(target)) === state.paths?.episodes) {
        const snapshotFile = managed(root, path.relative(root, path.join(target, models.SNAPSHOT_FILE)), 'file');
        if (fs.existsSync(snapshotFile)) {
          const snapshot = models.snapshotSettings(root, target);
          if (samePath(snapshot.source, state.file)) return state; // The planner still checks the episode's effective model.
        }
      }
      if (state.status !== 'ready') throw new Error(`project_setup_required: ${root} — ${state.missing.join(', ')}; complete project-init for this directory`);
      if (output && !samePath(requireReadyProject(output).workspace, state.workspace))
        throw new Error('project_setup_required: the storyboard and output must belong to the same selected workspace');
      return state;
    }
    if (dir === parent) throw new Error('project_setup_required: workspace — ask the user for the project directory and complete project-init');
    dir = parent;
  }
}

function validateInputSettings(input) {
  if (!object(input) || !Object.keys(input).length || Object.keys(input).some(key => !SETTINGS_KEYS.includes(key))) throw new Error('settings must contain supported project fields only; never pass credentials');
  if (Object.hasOwn(input, 'models') && !object(input.models)) throw new Error('models must be an object');
}

function candidate(current, input, request, { forNewVideo = false } = {}) {
  validateInputSettings(input);
  if (typeof request !== 'string' || !request.trim()) throw new Error('Record the actual user selection/change request');
  const next = { ...current, ...input, models: { ...current?.models, ...input.models }, version: 1, request, updatedAt: new Date().toISOString() };
  if (input.sns && next.project) {
    next.sns = Object.fromEntries(Object.entries(input.sns).map(([platform, account]) => {
      if (!object(account)) throw new Error('Invalid SNS account record');
      return [platform, { ...account, credentialRef: account.credentialRef ?? config.credentialRef(next.project.channel, platform) }];
    }));
  }
  const missing = config.missingProjectFields(next, { forNewVideo });
  if (missing.length) throw new Error(`project_setup_required: ${missing.join(', ')}`);
  models.validateConfig(next);
  return next;
}

function writeNew(file, contents) {
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { fs.writeFileSync(file, contents, { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}

function ignoreLocalPaths(ignore, paths) {
  const original = fs.existsSync(ignore) ? fs.readFileSync(ignore, 'utf8') : '';
  const lines = original.split(/\r?\n/);
  const additions = paths.filter(line => !lines.includes(line));
  if (!additions.length) return;
  const heading = '# social-flow local settings and content';
  const prefix = original && !original.endsWith('\n') ? '\n' : '';
  if (!lines.includes(heading)) additions.unshift('', heading);
  fs.appendFileSync(ignore, prefix + additions.join('\n') + '\n');
}

function ensureLayout(root, channel, profile) {
  const paths = layout(root, channel);
  const ignore = managed(root, '.gitignore', 'file');
  if (!fs.existsSync(paths.profile)) {
    if (typeof profile !== 'string' || !profile.trim()) throw new Error('Provide profileMarkdown authored from the channel profile template');
    const slug = /^slug:\s*["']?([a-z0-9-]+)["']?\s*$/m.exec(profile)?.[1];
    if (slug !== channel) throw new Error('profileMarkdown slug must match project.channel');
  } else if (profile !== undefined && fs.readFileSync(paths.profile, 'utf8') !== profile) {
    throw new Error('Existing channel profile differs; use channel update explicitly, never overwrite during project setup');
  }
  // Preflight every destination before the first write. Interrupted setup can safely resume.
  writeNew(paths.profile, profile);
  writeNew(paths.catalog, fs.readFileSync(path.join(__dirname, '../channel/references/assets-catalog-template.md'), 'utf8'));
  fs.mkdirSync(paths.episodes, { recursive: true });
  ignoreLocalPaths(ignore, ['/.social-flow/', '/data/']);
}

function save(root, current, next, request) {
  return models.saveSettings(root, next.models, {
    request, selectedWorkspace: root, ...(current.config ? { expectedRevision: current.revision } : {}), videoType: next.videoType,
    ...Object.fromEntries(config.PROJECT_FIELDS.map(key => [key, next[key]])),
  });
}

function handoff(snapshot) {
  const c = snapshot.config;
  const selection = { kind: 'standing', reference: snapshot.file };
  const production = {
    videoType: c.videoType,
    modelSettings: { source: snapshot.source, revision: snapshot.revision, models: c.models },
    // Saved video selection → the board's episode default (production-mode.md §Persist). host/astra adapters carry the engine name as model.
    ...(c.models?.video ? { videoModel: {
      engine: c.models.video.engine,
      model: ['host', 'astra'].includes(c.models.video.engine) ? c.models.video.engine : c.models.video.model,
      ...(c.models.video.resolution ? { resolution: c.models.video.resolution } : {}),
      ...Object.fromEntries(localH3.LOCAL_H3_VIDEO_KEYS.filter(k => c.models.video[k] !== undefined).map(k => [k, c.models.video[k]])),
      selection,
    } } : {}),
    ...(c.style ? { style: { ...c.style, selection } } : {}),
    ...(c.production ? { mode: c.production.mode, renderRatioVersion: c.production.renderRatioVersion, selection } : {}),
    ...(c.production?.previzRenderer ? { previz: { renderer: c.production.previzRenderer, selection } } : {}),
    ...(c.production?.h3BackgroundMusic !== undefined ? { h3BackgroundMusic: c.production.h3BackgroundMusic } : {}),
    ...(c.production?.clicheUse ? { clicheUse: c.production.clicheUse } : {}),
    projectSettings: { source: snapshot.source, revision: snapshot.revision, snapshot: snapshot.file },
  };
  return { FORMAT: c.production?.format, PRODUCTION: production, sns: c.sns,
    ...(c.production?.hookFactors !== undefined ? { hookFactors: c.production.hookFactors } : {}),
    ...(c.languages ? { LANGUAGES: c.languages } : {}),
    episodeBudgetUsd: c.production?.episodeBudgetUsd,
    note: 'Copy into a NEW board only, then translate models into adapter fields using model-settings.md. Preserve explicit episode overrides. A saved preference is not a cost quote or publication approval.' };
}

function createEpisode(root, topic) {
  if (!config.SLUG.test(topic || '')) throw new Error('Invalid episode topic slug');
  const state = status(root);
  if (state.status !== 'ready' && !(state.status === 'migration_required' && state.missing.every(field => field === 'models.video')))
    throw new Error(`project_setup_required: ${state.missing.join(', ')}`);
  const saved = read(root);
  if (!saved.config?.project) throw new Error('project_setup_required: choose the project channel first');
  const base = `data/${saved.config.project.channel}/episodes/${topic}`;
  const dir = managed(root, base, 'directory');
  const snap = managed(root, `${base}/.work/model-settings.json`, 'file');
  const board = managed(root, `${base}/storyboard/scenes.js`, 'file');
  if (fs.existsSync(snap)) {
    const snapshot = models.snapshotSettings(root, dir);
    return { status: 'resumed', episode: dir, snapshot, handoff: handoff(snapshot) };
  }
  if (fs.existsSync(board)) return { status: 'legacy_episode', episode: dir, note: 'Resume the existing board and its explicit choices; no snapshot or files were rewritten.' };
  if (state.status !== 'ready') throw new Error('migration_required: select a current video model before creating a new episode');
  const h3Missing = localH3.missingLocalH3SetupFields(saved.config?.models?.video);
  if (h3Missing.length) throw new Error(`project_setup_required: ${h3Missing.join(', ')} — ask the user to choose local H3 sampling steps and resolution with project_manage update`);
  // This runs under project.lock. Never redirect an authoring call to a different path.
  const key = episodeIdentity(topic);
  for (const entry of fs.readdirSync(state.paths.episodes, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === topic || entry.name.startsWith('.') ||
        !sameFolder(key, episodeIdentity(entry.name))) continue;
    const existing = path.join(state.paths.episodes, entry.name);
    if (fs.existsSync(path.join(existing, 'storyboard')))
      throw new Error(`episode_exists: resume ${existing} with topic "${entry.name}" instead of creating ${topic}`);
  }
  for (const sub of ['storyboard', '.work', 'output']) managed(root, `${base}/${sub}`, 'directory');
  for (const sub of ['storyboard', '.work', 'output']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const snapshot = models.snapshotSettings(root, dir, {orderedAuthoring:true});
  return { status: 'created', episode: dir, snapshot, handoff: handoff(snapshot) };
}

function manageProject(args) {
  if (!object(args) || Object.keys(args).some(key => !['action', 'workspace', 'settings', 'request', 'expectedRevision', 'profileMarkdown', 'topic'].includes(key))) throw new Error('Invalid project arguments');
  if (!['options', 'status', 'select', 'init', 'update', 'episode'].includes(args.action)) throw new Error('Unknown project action');
  if (args.action === 'options') return { videoTypes: models.VIDEO_TYPES, modelSetupOrder: ['video', 'music', 'image', 'speech'],
    videoAdapters: require('./video-catalog.json').adapters.map(({ engine, operation, tool }) => ({ engine, operation, tool })),
    musicCatalog: require('./music-catalog.json'), ...config.options() };
  if (typeof args.workspace !== 'string' || !path.isAbsolute(args.workspace)) throw new Error('project_setup_required: workspace must be an explicit absolute project directory selected by the user');
  if (args.action === 'select') {
    if (typeof args.request !== 'string' || !args.request.trim()) throw new Error('Record the user’s directory selection');
    if (args.settings !== undefined) throw new Error('Use init for model and project settings');
    fs.mkdirSync(args.workspace, { recursive: true });
  }
  if (!fs.existsSync(args.workspace)) throw new Error('project_setup_required: workspace does not exist; use select with the user-selected directory');
  const root = savedSpelling(fs.realpathSync(args.workspace));
  if (!fs.statSync(root).isDirectory()) throw new Error('workspace must be a directory');
  if (args.action === 'status') return status(root);
  if (args.action === 'episode' && !fs.existsSync(path.join(root, models.SETTINGS_FILE)))
    throw new Error(`project_setup_required: ${status(root).missing.join(', ')}`);
  managed(root, '.social-flow', 'directory');
  const saved = read(root); // Never create a lock over a corrupt or linked settings file.
  if (args.action !== 'select' && saved.config?.workspace !== root)
    throw new Error('project_setup_required: workspace — record the user’s directory with project_manage select first');
  fs.mkdirSync(path.join(root, '.social-flow'), { recursive: true });
  const lock = path.join(root, '.social-flow/project.lock');
  fs.mkdirSync(lock); // Atomic across MCP, CLI and overlapping sessions.
  try {
    if (args.action === 'episode') return createEpisode(root, args.topic);
    const current = read(root);
    if (args.action === 'select') {
      ignoreLocalPaths(managed(root, '.gitignore', 'file'), ['/.social-flow/']);
      if (current.config?.workspace !== root) models.saveSettings(root, undefined, {
        request: args.request, selectedWorkspace: root, expectedRevision: current.revision,
      });
      return status(root);
    }
    if (args.action === 'update' && (!current.config || !args.expectedRevision || current.revision !== args.expectedRevision)) throw new Error('Settings revision changed or missing; read status again before update');
    if (current.config?.workspace !== root) throw new Error('project_setup_required: workspace — select the project directory first');
    if (!args.settings) {
      if (args.action !== 'init' || config.missingProjectFields(current.config, { forNewVideo: true }).length) throw new Error('Initial settings are required');
      ensureLayout(root, current.config.project.channel, args.profileMarkdown);
      return status(root);
    }
    const touchesVideo = args.action === 'init' || Boolean(args.settings?.models && Object.hasOwn(args.settings.models, 'video'));
    const next = candidate(current.config, args.settings, args.request, { forNewVideo: touchesVideo });
    if (current.config?.project?.channel && next.project.channel !== current.config.project.channel) throw new Error('Changing project.channel would redirect existing content; use a separate workspace');
    if (args.action === 'init' && current.config) {
      for (const [kind, choice] of Object.entries(current.config.models || {})) {
        if (!isDeepStrictEqual(choice, next.models[kind])) throw new Error(`Existing models.${kind} differs; use update with the current revision`);
      }
      for (const key of SETTINGS_KEYS.filter(key => key !== 'models')) {
        if (current.config[key] !== undefined && !isDeepStrictEqual(current.config[key], next[key])) throw new Error(`Existing ${key} differs; use update with the current revision`);
      }
    }
    ensureLayout(root, next.project.channel, args.profileMarkdown);
    const unchanged = SETTINGS_KEYS.every(key => isDeepStrictEqual(current.config[key], next[key]));
    if (!unchanged) save(root, current, next, args.request);
    return status(root);
  } finally { fs.rmdirSync(lock); }
}

module.exports = { manageProject, handoff, requireReadyProject, savedSpelling };
if (require.main === module) {
  try {
    const [action, workspace, argument] = process.argv.slice(2);
    const input = ['select', 'init', 'update'].includes(action) ? JSON.parse(fs.readFileSync(0, 'utf8') || '{}') : {};
    if (action === 'require-ready') {
      const state = requireReadyProject(workspace, argument);
      console.log(state.workspace);
      return;
    }
    const result = manageProject({ ...input, action, workspace, ...(action === 'episode' ? { topic: argument } : {}) });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error('project-settings: ' + error.message); process.exitCode = 1; }
}
