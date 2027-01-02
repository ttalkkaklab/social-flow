'use strict';

const catalog = require('./local-h3-packs.json');
const PACKS = catalog.packs;

const LOCAL_H3_REF2VA_MODELS = Object.keys(PACKS).filter(id => PACKS[id].kind === 'ref2va');
const LOCAL_H3_FL2VA_MODELS = Object.keys(PACKS).filter(id => PACKS[id].kind === 'fl2va');
const LOCAL_H3_ALL_MODELS = Object.keys(PACKS);
const LOCAL_H3_TOOLS = ['fasth3_text2video', 'fasth3_img2video', 'fasth3_omni_reference', 'fasth3_extend'];
const LOCAL_H3_VIDEO_KEYS = ['steps', 'turbo', 'frameModel', 'frameSteps', 'frameTurbo'];

function packOf(id) {
  return typeof id === 'string' && Object.hasOwn(PACKS, id) ? PACKS[id] : null;
}

function isLocalH3Ref2vaModel(id) {
  return packOf(id)?.kind === 'ref2va';
}

function isLocalH3Fl2vaModel(id) {
  return packOf(id)?.kind === 'fl2va';
}

function isAnyLocalH3Model(id) {
  return packOf(id) !== null;
}

function localH3Tool(tool) {
  return typeof tool === 'string' && LOCAL_H3_TOOLS.includes(tool);
}

function localH3Speaks(tool, model) {
  return tool === 'fasth3_omni_reference' || (tool === 'fasth3_extend' && isLocalH3Ref2vaModel(model));
}

function acceptsLocalH3ToolModel(tool, id) {
  const pack = packOf(id);
  if (!pack) return false;
  if (tool === 'fasth3_omni_reference') return pack.kind === 'ref2va';
  if (tool === 'fasth3_text2video' || tool === 'fasth3_img2video') return pack.kind === 'fl2va';
  if (tool === 'fasth3_extend') return true;
  return false;
}

function packsOf(selection) {
  if (!selection || selection.engine !== 'mlx') return { ref2va: false, fl2va: false, primary: null, companion: null };
  const primary = packOf(selection.model);
  if (!primary) return { ref2va: false, fl2va: false, primary: null, companion: null };
  const companion = selection.frameModel ? packOf(selection.frameModel) : null;
  return {
    primary,
    companion,
    ref2va: primary.kind === 'ref2va',
    fl2va: primary.kind === 'fl2va' || companion?.kind === 'fl2va',
  };
}

function checkSteps(model, steps, turbo, field = 'steps') {
  const pack = packOf(model);
  if (!pack) throw new Error(`Unknown local MiniMax H3 pack: ${String(model)}`);
  if (turbo !== undefined && typeof turbo !== 'boolean') throw new Error(`Invalid video.${field === 'frameSteps' ? 'frameTurbo' : 'turbo'}: expected boolean`);
  if (turbo === true && !pack.turbo) {
    throw new Error(`${model} does not use Turbo LoRA; omit ${field === 'frameSteps' ? 'frameTurbo' : 'turbo'} and use ${pack.steps.min === pack.steps.max ? `${pack.steps.min} steps` : `${pack.steps.min}–${pack.steps.max} steps`}`);
  }
  const range = turbo === true ? pack.turbo : pack.steps;
  if (steps !== undefined) {
    if (!Number.isInteger(steps) || steps < range.min || steps > range.max) {
      const desc = range.min === range.max ? `exactly ${range.min} steps` : `${range.min}–${range.max} steps${turbo === true ? ' with turbo:true' : ''}`;
      throw new Error(`Invalid video.${field} (${steps}) for ${model}: expected ${desc}`);
    }
  }
  return steps ?? range.default;
}

function validateLocalH3Resolution(resolution) {
  const match = typeof resolution === 'string' && /^(\d+)x(\d+)$/.exec(resolution);
  if (!match) throw new Error('Local H3 video.resolution must be WIDTHxHEIGHT (multiples of 32 between 256 and 1536, e.g. 448x768 or 768x448)');
  const width = Number(match[1]), height = Number(match[2]);
  if (width < 256 || width > 1536 || height < 256 || height > 1536 || width % 32 !== 0 || height % 32 !== 0) {
    throw new Error(`Local H3 video.resolution ${resolution} must use dimensions between 256 and 1536 divisible by 32`);
  }
  return { width, height };
}

function validateLocalH3Selection(choice) {
  const primary = packOf(choice.model);
  if (!primary) throw new Error(`Unknown local MiniMax H3 model "${choice.model}"; choose an installed pack from video_catalog`);
  checkSteps(choice.model, choice.steps, choice.turbo, 'steps');
  if (choice.resolution !== undefined) validateLocalH3Resolution(choice.resolution);
  if (choice.frameModel === undefined) {
    if (choice.frameSteps !== undefined || choice.frameTurbo !== undefined) {
      throw new Error('video.frameSteps and video.frameTurbo require video.frameModel');
    }
  } else {
    if (primary.kind !== 'ref2va') {
      throw new Error('video.frameModel is only valid when video.model is a REF2VA pack');
    }
    const companion = packOf(choice.frameModel);
    if (!companion || companion.kind !== 'fl2va') {
      throw new Error('video.frameModel must be a canonical MiniMax H3 FL2VA pack from video_catalog');
    }
    checkSteps(choice.frameModel, choice.frameSteps, choice.frameTurbo, 'frameSteps');
  }
  const caps = packsOf(choice);
  if (choice.operation === 'reference' && !caps.ref2va) {
    throw new Error(`${choice.model} is an FL2VA pack and does not support operation:"reference"; choose a REF2VA pack for character/voice references`);
  }
  if ((choice.operation === 'text' || choice.operation === 'image') && !caps.fl2va) {
    throw new Error(`${choice.model} is a REF2VA pack and cannot run operation:"${choice.operation}" without a companion FL2VA video.frameModel`);
  }
}

function missingLocalH3SetupFields(video) {
  if (!video || video.engine !== 'mlx') return [];
  const primary = packOf(video.model);
  if (!primary) return [];
  const missing = [];
  if (!primary.steps.fixed && video.steps === undefined) missing.push('models.video.steps');
  if (video.frameModel) {
    const companion = packOf(video.frameModel);
    if (companion && !companion.steps.fixed && video.frameSteps === undefined) missing.push('models.video.frameSteps');
  }
  if (!video.resolution) missing.push('models.video.resolution');
  return missing;
}

/**
 * Project the saved workspace/episode selection into the effective pack + steps for a specific route.
 * On single-pack selections without explicit steps/turbo, returns a minimal object so existing plan IDs stay unchanged.
 */
function renderSelection(saved, route = {}) {
  if (!saved || saved.engine !== 'mlx') return saved;
  const primary = packOf(saved.model);
  if (!primary) return saved;
  const op = route.operation ?? saved.operation;
  const useFramePack = primary.kind === 'ref2va' && Boolean(saved.frameModel) && (
    op === 'text' ||
    op === 'image' ||
    (op === 'extend' && !(route.speakers && route.speakers.length) && !route.needsReferences)
  );
  const { frameModel, frameSteps, frameTurbo, steps, turbo, ...base } = saved;
  const model = useFramePack ? frameModel : saved.model;
  const effectiveTurbo = useFramePack ? frameTurbo : turbo;
  const effectiveSteps = useFramePack ? frameSteps : steps;
  return {
    ...base,
    model,
    ...(op ? { operation: op } : {}),
    ...(effectiveSteps !== undefined ? { steps: effectiveSteps } : {}),
    ...(effectiveTurbo !== undefined ? { turbo: effectiveTurbo } : {}),
  };
}

function localH3Options() {
  return {
    packs: Object.entries(PACKS).map(([id, spec]) => ({ id, ...spec })),
    recommendedResolutions: {
      'shorts-9x16': ['448x768', '384x672'],
      'youtube-long-16x9': ['768x448', '672x384'],
    },
  };
}

module.exports = {
  PACKS,
  LOCAL_H3_REF2VA_MODELS,
  LOCAL_H3_FL2VA_MODELS,
  LOCAL_H3_ALL_MODELS,
  LOCAL_H3_TOOLS,
  LOCAL_H3_VIDEO_KEYS,
  packOf,
  isLocalH3Ref2vaModel,
  isLocalH3Fl2vaModel,
  isAnyLocalH3Model,
  localH3Tool,
  localH3Speaks,
  acceptsLocalH3ToolModel,
  packsOf,
  checkSteps,
  validateLocalH3Resolution,
  validateLocalH3Selection,
  missingLocalH3SetupFields,
  renderSelection,
  localH3Options,
};
