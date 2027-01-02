'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PROJECT_FIELDS, validateProjectFields } = require('./project-config.js');
const localH3 = require('./local-h3.js');

const SETTINGS_FILE = '.social-flow/models.json';
const SNAPSHOT_FILE = '.work/model-settings.json';
const VIDEO_TYPES = require('./video-types.json').types;
const VIDEO_ADAPTERS = require('./video-catalog.json').adapters;
const VIDEO_ENGINES = ['host', ...new Set(VIDEO_ADAPTERS.map(adapter => adapter.engine))];
const ENGINES = {
  video: VIDEO_ENGINES,
  speech: ['none', 'gemini', 'elevenlabs', 'astra-genai', 'mlx-audio'],
  image: ['host', 'gemini-image', 'gpt-image', 'zimage', 'ideogram-local', 'mlx', 'astra-genai', 'astra-genai-native'],
  music: ['ace', 'lyria', 'suno-api', 'elevenlabs', 'mlx', 'stable-audio-mlx', 'none'],
};
const RETIRED_ELEVENLABS_MODELS = ['eleven_multilingual_v2', 'eleven_v3', 'eleven_v3_conversational', 'eleven_flash_v2_5', 'eleven_turbo_v2_5'];
function retiredSpeech(choice) {
  return choice && (['supertonic', 'mlx'].includes(choice.engine) || (choice.engine === 'elevenlabs' && RETIRED_ELEVENLABS_MODELS.includes(choice.model)));
}
// Video engines that cannot keep a character's voice left on 2026-10-31 (owner directive).
function retiredVideo(choice) {
  return Boolean(choice) && ((choice.engine === 'veo' && /(?:-preview|-exp|^veo-[23]\.0-)/.test(choice.model || '')) || choice.engine === 'omni' || (choice.engine === 'seedance' && /^seedance-1-/.test(choice.model)));
}
// GPT Image models past the shutdown date in the generated image catalog (snapshots map to their family).
function retiredImage(choice, today = new Date().toISOString().slice(0, 10)) {
  if (!choice || choice.engine !== 'gpt-image' || typeof choice.model !== 'string') return false;
  const contracts = require('./image-catalog.json').gptContracts;
  const family = require('./image-catalog.json').gptFamilies[choice.model];
  const shutdown = family && contracts[family].shutdown;
  return Boolean(shutdown) && today >= shutdown;
}
function retiredMusic(choice) {
  return Boolean(choice) && choice.engine === 'lyria' && choice.model === 'models/lyria-realtime-exp';
}
function retiredChoice(kind, choice) {
  if (kind === 'image') return retiredImage(choice);
  if (kind === 'music') return retiredMusic(choice);
  return kind === 'speech' ? retiredSpeech(choice) : kind === 'video' && retiredVideo(choice);
}
const FIELDS = {
  video: ['engine', 'model', 'resolution', 'host', 'operation', ...localH3.LOCAL_H3_VIDEO_KEYS],
  speech: ['engine', 'model'],
  image: ['engine', 'model', 'quality', 'host', 'imageSize'],
  music: ['engine', 'model'],
};
const TYPED_VIDEO_FIELDS = {
  steps: value => Number.isInteger(value) && value > 0,
  frameSteps: value => Number.isInteger(value) && value > 0,
  turbo: value => typeof value === 'boolean',
  frameTurbo: value => typeof value === 'boolean',
};

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateVideoType(choice) {
  if (!object(choice) || !VIDEO_TYPES.some(type => type.id === choice.id)) {
    throw new Error('videoType.id must name a video type from model-settings.js types');
  }
  for (const [key, value] of Object.entries(choice)) {
    if (!['id', 'detail'].includes(key) || !nonempty(value) || value.length > 1000) throw new Error(`Invalid videoType.${key}`);
  }
  if (choice.id === 'custom' && !nonempty(choice.detail)) throw new Error('Custom videoType requires detail describing the type and speech approach');
  return choice;
}

// Model IDs and adapter-specific dimensions are checked by the actual generation tool.
// Fixed-model tools omit model; host tools use "host-managed" if they expose no selector.
// allowRetired lets saved settings and episode snapshots load so callers can report migration_required.
function validateModels(models, partial = false, allowRetired = false) {
  if (!object(models)) throw new Error('models must be an object');
  for (const key of Object.keys(models)) {
    if (!Object.hasOwn(ENGINES, key)) throw new Error(`Unknown model category: ${key}`);
  }
  if (partial && !Object.keys(models).length) throw new Error('Model update is empty');
  for (const [kind, engines] of Object.entries(ENGINES)) {
    if (partial && !Object.hasOwn(models, kind)) continue;
    if (kind === 'music' && !Object.hasOwn(models, kind)) continue; // Existing projects retain their snapshots.
    const choice = models[kind];
    const retired = allowRetired && retiredChoice(kind, choice);
    if (!object(choice) || (!engines.includes(choice.engine) && !retired)) throw new Error(`${kind}.engine must be one of ${engines.join(', ')}`);
    if (kind === 'speech' && choice.engine === 'mlx-audio' && choice.model !== 'voxcpm2') throw new Error('Local mlx-audio speech requires model voxcpm2');
    if (kind === 'video' && choice.engine === 'ltx-desktop-local') {
      if (!/^ltx-[a-z0-9.-]+$/i.test(choice.model || '') || !/^(270|360|540|720|1080|1440|2160)p$/.test(choice.resolution || '') ||
          (choice.operation && !VIDEO_ADAPTERS.some(a => a.engine === choice.engine && a.operation === choice.operation)))
        throw new Error('Choose a local Desktop offering, resolution and operation from video_catalog with engine ltx-desktop-local');
    }
    if (kind === 'video' && choice.engine === 'host' && /^gemini-omni-/.test(choice.model || ''))
      throw new Error('Select engine gemini-omni for Gemini Omni');
    if (kind === 'video' && choice.engine === 'host' && /^veo-/.test(choice.model || ''))
      throw new Error('Select engine veo for a Google Cloud Veo model; host handoff cannot verify this model');
    if (kind === 'video' && choice.engine === 'seedance' && !retiredVideo(choice)) {
      const spec = VIDEO_ADAPTERS.find(a => a.engine === 'seedance').modelConstraints;
      if (!Object.hasOwn(spec, choice.model)) throw new Error('Unknown Seedance model; consult video_catalog');
      if (choice.resolution && !spec[choice.model].resolutions.includes(choice.resolution))
        throw new Error('Unsupported Seedance resolution for ' + choice.model);
      if (choice.operation && !VIDEO_ADAPTERS.some(a => a.engine === 'seedance' && a.operation === choice.operation))
        throw new Error('Unsupported Seedance operation: ' + choice.operation);
    }
    if (kind === 'video' && choice.engine === 'higgsfield') {
      const models = VIDEO_ADAPTERS.find(a => a.engine === 'higgsfield').modelConstraints;
      if (!Object.hasOwn(models,choice.model) || choice.resolution && !models[choice.model].resolutions.includes(choice.resolution) ||
          choice.operation && choice.operation !== 'reference') throw new Error('Choose a Higgsfield storyboard model and resolution from video_catalog');
    }
    if (kind === 'video' && choice.engine === 'gemini-omni') {
      const specs = VIDEO_ADAPTERS.find(a => a.engine === choice.engine).modelConstraints;
      if (!Object.hasOwn(specs, choice.model) || choice.resolution && !specs[choice.model].resolutions.includes(choice.resolution) ||
          choice.operation && !specs[choice.model].operations.includes(choice.operation))
        throw new Error('Choose a supported Gemini Omni model, resolution and operation from video_catalog');
    }
    if (kind === 'video' && choice.engine === 'veo' && !retiredVideo(choice)) {
      const { modelConstraints } = VIDEO_ADAPTERS.find(a => a.engine === 'veo');
      if (!Object.hasOwn(modelConstraints, choice.model)) throw new Error('Unknown Google Cloud Veo model; consult video_catalog');
      const spec = modelConstraints[choice.model];
      if (choice.resolution && !spec.resolutions.includes(choice.resolution)) throw new Error('Unsupported Veo resolution for ' + choice.model);
      if (choice.operation && !spec.operations.includes(choice.operation)) throw new Error('Unsupported Veo operation for ' + choice.model);
    }
    if (kind === 'video' && choice.engine === 'muse') {
      const museAdapter = VIDEO_ADAPTERS.find(a => a.engine === 'muse');
      const modelConstraints = museAdapter?.modelConstraints ?? {};
      if (!Object.hasOwn(modelConstraints, choice.model)) throw new Error('Unknown Meta Muse model; consult video_catalog');
      const spec = modelConstraints[choice.model];
      if (choice.resolution && !spec.resolutions.includes(choice.resolution)) throw new Error('Unsupported Meta Muse resolution for ' + choice.model);
      if (choice.operation && !spec.operations.includes(choice.operation)) throw new Error('Unsupported Meta Muse operation for ' + choice.model);
    }
    if (kind === 'video' && choice.engine === 'wan') {
      const wanAdapter = VIDEO_ADAPTERS.find(a => a.engine === 'wan');
      const modelConstraints = wanAdapter?.modelConstraints ?? {};
      if (!Object.hasOwn(modelConstraints, choice.model)) throw new Error('Unknown Wan model; consult video_catalog');
      const spec = modelConstraints[choice.model];
      if (choice.resolution && !spec.resolutions.includes(choice.resolution)) throw new Error('Unsupported Wan resolution for ' + choice.model);
      if (choice.operation && !spec.operations.includes(choice.operation)) throw new Error('Unsupported Wan operation for ' + choice.model);
    }
    if (kind === 'video' && choice.engine === 'kling') {
      const klingAdapter = VIDEO_ADAPTERS.find(a => a.engine === 'kling');
      const modelConstraints = klingAdapter?.modelConstraints ?? {};
      if (!Object.hasOwn(modelConstraints, choice.model)) throw new Error('Unknown Kling model; consult video_catalog');
      const spec = modelConstraints[choice.model];
      if (choice.resolution && !spec.resolutions.includes(choice.resolution)) throw new Error('Unsupported Kling resolution for ' + choice.model);
      if (choice.operation && !spec.operations.includes(choice.operation)) throw new Error('Unsupported Kling operation for ' + choice.model);
    }
    if (kind === 'video' && retiredVideo(choice) && !retired) throw new Error(`${choice.model} cannot keep a character's voice; choose Seedance 2.x or an LTX engine`);
    if (kind === 'image' && retiredImage(choice) && !retired) throw new Error(`${choice.model} reached its shutdown date; choose a current image model from image_catalog`);
    for (const [key, value] of Object.entries(choice)) {
      const checkValue = kind === 'video' && Object.hasOwn(TYPED_VIDEO_FIELDS, key) ? TYPED_VIDEO_FIELDS[key] : nonempty;
      if (!FIELDS[kind].includes(key) || !checkValue(value)) throw new Error(`Invalid ${kind}.${key}`);
    }
    if (kind === 'video') {
      const isLocalH3 = choice.engine === 'mlx' && localH3.isAnyLocalH3Model(choice.model);
      if (!isLocalH3 && localH3.LOCAL_H3_VIDEO_KEYS.some(key => choice[key] !== undefined)) {
        throw new Error('Local H3 step/turbo/frameModel fields are only valid when video.engine is mlx with a MiniMax H3 pack');
      }
      if (choice.engine === 'mlx') {
        if (isLocalH3) localH3.validateLocalH3Selection(choice);
        else if (nonempty(choice.model) && !/ltx/i.test(choice.model))
          throw new Error('Unknown MLX video model; choose a local MiniMax H3 or LTX pack from video_catalog');
      }
    }
    if (choice.engine === 'none' || (kind === 'music' && choice.engine === 'ace')) {
      if (Object.keys(choice).length !== 1) throw new Error(`${kind}.${choice.engine} accepts only engine; omit model`);
      continue;
    }
    const fixed = ['zimage', 'astra'].includes(choice.engine) || (retired && choice.engine === 'supertonic');
    if (choice.engine === 'host' && !nonempty(choice.host)) throw new Error(`${kind}.host must identify the selected CLI, such as codex or grok`);
    if (choice.engine !== 'host' && choice.host !== undefined) throw new Error(`${kind}.host is only valid for a host engine`);
    if (!fixed && !nonempty(choice.model)) throw new Error(`${kind}.model is required`);
    if (fixed && choice.model !== undefined) throw new Error(`${kind}.${choice.engine} uses a fixed server model; omit model`);
    if (kind === 'image') {
      if (choice.engine === 'gemini-image' && !Object.hasOwn(require('./image-catalog.json').gemini, choice.model))
        throw new Error('Unsupported Gemini image model; consult image_catalog');
      if (choice.imageSize !== undefined) {
        const sizes = choice.engine === 'gemini-image' ? Object.keys(require('./image-catalog.json').gemini[choice.model].outputTokens)
          : choice.engine === 'host' ? ['1K','2K','4K','8K'] : [];
        if (!sizes.includes(choice.imageSize)) throw new Error('Unsupported imageSize for ' + choice.engine + ' ' + (choice.model || ''));
      }
      if (choice.engine === 'gpt-image') {
        const catalog = require('./image-catalog.json');
        if (!catalog.gptModels.includes(choice.model)) throw new Error('Unsupported image model; consult image_catalog');
        const contract = catalog.gptContracts[catalog.gptFamilies[choice.model]];
        if (choice.quality !== undefined && !(contract.qualities || ['auto', 'low', 'medium', 'high']).includes(choice.quality)) throw new Error('Invalid image quality');
      } else if (choice.engine !== 'host' && choice.quality !== undefined) {
        throw new Error('Image quality tiers are not supported by the selected adapter');
      }
      if (choice.engine === 'host' && choice.model !== 'host-managed') throw new Error('Host image model must be host-managed');
      if (choice.engine === 'ideogram-local' && choice.model !== require('./image-catalog.json').ideogramLocal.model)
        throw new Error('Unsupported local Ideogram model; consult image_catalog');
    }
    if (kind === 'video' && choice.operation !== undefined) {
      const keyframes = choice.operation === 'keyframe' && ['astra','astra-genai-desktop'].includes(choice.engine);
      const extend = choice.operation === 'extend' && (['veo','muse','wan'].includes(choice.engine) || (choice.engine === 'mlx' && localH3.isAnyLocalH3Model(choice.model)));
      const edit = choice.operation === 'edit' && choice.engine === 'wan';
      const draftUpgrade = choice.operation === 'draft_upgrade' && choice.engine === 'kling';
      if (!keyframes && !extend && !edit && !draftUpgrade && !['text','image','audio','reference'].includes(choice.operation))
        throw new Error('video.operation must be supported by this engine');
    }
    if (kind === 'music' && retiredMusic(choice) && !retired) throw new Error(`${choice.model} was shut down on 2026-12-15; choose the current Google Lyria model`);
    if (kind === 'music' && choice.engine !== 'mlx') {
      const supported = require('./music-catalog.json').models;
      if (!supported.some(m => m.engine === choice.engine && m.model === choice.model)) throw new Error('Unsupported music selection; consult music_catalog');
    }
    if (kind === 'speech' && choice.engine === 'elevenlabs' && choice.model !== 'eleven_v4' && !retired) throw new Error('ElevenLabs speech requires eleven_v4');
  }
  return models;
}

function revision(config) {
  return crypto.createHash('sha256').update(JSON.stringify(config)).digest('hex');
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error(`Cannot read ${file}: ${error.message}`);
  }
}

function validateConfig(config, allowRetired = false, allowMissing = false) {
  if (!object(config) || config.version !== 1 || !nonempty(config.request) || !nonempty(config.updatedAt)) {
    throw new Error('Invalid model settings version or selection record; repair explicitly, do not reset');
  }
  const emptyModels = config.models === undefined || (object(config.models) && !Object.keys(config.models).length);
  if (!allowMissing || !emptyModels) validateModels(config.models, allowMissing, allowRetired);
  if (config.workspace !== undefined && (typeof config.workspace !== 'string' || !path.isAbsolute(config.workspace)))
    throw new Error('Invalid saved workspace path');
  if (config.videoType !== undefined) validateVideoType(config.videoType);
  validateProjectFields(config);
  return config;
}

function settingsPath(workspace) {
  return path.join(fs.realpathSync(workspace), SETTINGS_FILE);
}

function readSettings(workspace) {
  const file = settingsPath(workspace);
  const config = readJson(file);
  if (config === undefined) return { status: 'setup_required', file };
  const retired = ['speech', 'video', 'image', 'music'].filter(kind => retiredChoice(kind, config?.models?.[kind]));
  validateConfig(config, retired.length > 0, true);
  if (retired.length) return { status: 'migration_required', file, revision: revision(config), config, retired: retired.map(kind => `models.${kind}`), migration: [
    retired.includes('speech') && 'Speech model is retired. Explicitly update speech to Gemini or ElevenLabs eleven_v4 before new generation.',
    retired.includes('video') && 'Saved video endpoint is retired. Select a current video_catalog model before new generation; Google Cloud Veo requires its own credentials.',
    retired.includes('image') && 'Image model reached its provider shutdown date. Explicitly choose a current image model before new generation.',
    retired.includes('music') && 'Saved music model (models/lyria-realtime-exp) was shut down on 2026-12-15. Explicitly choose the current Google Lyria model before new generation.',
    'Saved media and episode snapshots are preserved.'].filter(Boolean).join(' ') };
  const incomplete = ['video', 'image', 'speech'].some(kind => !config.models?.[kind]);
  return { status: incomplete ? 'setup_required' : config.videoType ? 'configured' : 'video_type_required', file, revision: revision(config), config };
}

function writeJson(file, value, exclusive = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const contents = JSON.stringify(value, null, 2) + '\n';
  if (exclusive) {
    fs.writeFileSync(file, contents, { flag: 'wx', mode: 0o600 });
    return;
  }
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, contents, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function saveSettings(workspace, models, { request, expectedRevision, videoType, selectedWorkspace, ...projectFields } = {}) {
  if (!nonempty(request)) throw new Error('Record the actual user selection/change request');
  if (Object.keys(projectFields).some(key => !PROJECT_FIELDS.includes(key))) throw new Error('Unknown project setting');
  const file = settingsPath(workspace);
  if (selectedWorkspace !== undefined && selectedWorkspace !== fs.realpathSync(workspace)) throw new Error('Selected workspace differs from the settings directory');
  // Serialize updates so two sessions cannot both overwrite the same revision.
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  fs.mkdirSync(lock);
  try {
    const current = readSettings(workspace);
    if (expectedRevision === undefined && current.config) throw new Error('Settings already exist; use update with the current revision and explicit user request');
    if (expectedRevision !== undefined && current.revision !== expectedRevision) throw new Error('Settings revision changed or settings are missing; read again');
    // Keep the user's directory selection across sessions while the model questions are open.
    if (selectedWorkspace && models === undefined && !videoType && !Object.keys(projectFields).length) {
      writeJson(file, { ...current.config, version: 1, workspace: selectedWorkspace, updatedAt: new Date().toISOString(), request: request.trim() });
      return readSettings(workspace);
    }
    const typeOnly = expectedRevision !== undefined && (videoType !== undefined || Object.keys(projectFields).length > 0) &&
      (models === undefined || (object(models) && !Object.keys(models).length));
    if (!typeOnly) validateModels(models, expectedRevision !== undefined);
    if (videoType !== undefined) validateVideoType(videoType);
    if (!current.config && videoType === undefined) throw new Error('Select a video type before saving initial settings');
    const config = {
      ...current.config,
      version: 1,
      models: { ...current.config?.models, ...models },
      ...(videoType || current.config?.videoType ? { videoType: videoType || current.config.videoType } : {}),
      ...projectFields,
      ...(selectedWorkspace !== undefined ? { workspace: selectedWorkspace } : {}),
      updatedAt: new Date().toISOString(),
      request: request.trim(),
    };
    validateConfig(config);
    writeJson(file, config);
    return readSettings(workspace);
  } finally {
    fs.rmdirSync(lock);
  }
}

function snapshotSettings(workspace, episode, {orderedAuthoring = false} = {}) {
  const root = fs.realpathSync(workspace);
  const episodeRoot = fs.realpathSync(episode);
  const relative = path.relative(root, episodeRoot);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Episode directory must be inside the selected workspace');
  }
  const file = path.join(episodeRoot, SNAPSHOT_FILE);
  const existing = readJson(file);
  if (existing !== undefined) {
    if (!object(existing) || existing.version !== 1 || !nonempty(existing.source)) throw new Error('Invalid episode model snapshot');
    validateConfig(existing.config, true);
    if (existing.revision !== revision(existing.config)) throw new Error('Episode model snapshot is inconsistent; repair explicitly');
    return { ...existing, file, resumed: true };
  }
  const current = readSettings(root);
  if (current.status === 'migration_required') throw new Error(`migration_required: explicitly update the retired ${current.retired.join(' and ')} before creating a new episode`);
  if (current.status === 'video_type_required') throw new Error('video_type_required: select a video type before starting a new episode; keep saved models');
  if (current.status !== 'configured') throw new Error('Select video, speech and image models and a video type before creating an episode snapshot');
  const snapshot = { version: 1, ...(orderedAuthoring ? {authoringVersion:1} : {}), source: current.file, revision: current.revision, config: current.config };
  writeJson(file, snapshot, true);
  return { ...snapshot, file, resumed: false };
}

module.exports = { VIDEO_ENGINES, SETTINGS_FILE, SNAPSHOT_FILE, VIDEO_TYPES, validateVideoType, validateModels, validateConfig, readSettings, saveSettings, snapshotSettings };

if (require.main === module) {
  try {
    const [command, workspace, argument] = process.argv.slice(2);
    if (command === 'image-catalog') {
      console.log(JSON.stringify(require('./image-catalog.json'), null, 2));
      process.exit(0);
    }
    if (command === 'catalog') {
      console.log(JSON.stringify(require('./video-catalog.json'), null, 2));
      process.exit(0);
    }
    if (command === 'types') {
      console.log(JSON.stringify(VIDEO_TYPES, null, 2));
      process.exit(0);
    }
    if (!workspace || !['show', 'init', 'update', 'snapshot'].includes(command)) {
      throw new Error('Usage: model-settings.js types | show|init|update|snapshot WORKSPACE [REVISION|EPISODE]; init/update read {models,videoType,request} JSON from stdin');
    }
    let result;
    if (command === 'show') result = readSettings(workspace);
    else if (command === 'snapshot') {
      if (!argument) throw new Error('snapshot requires the episode directory');
      result = snapshotSettings(workspace, argument);
    } else {
      if (command === 'update' && !argument) throw new Error('update requires the revision returned by show');
      const input = JSON.parse(fs.readFileSync(0, 'utf8'));
      result = saveSettings(workspace, input.models, { request: input.request, videoType: input.videoType, expectedRevision: command === 'update' ? argument : undefined });
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('model-settings: ' + error.message);
    process.exitCode = 1;
  }
}
