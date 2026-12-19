'use strict';

const { adapters } = require('./video-catalog.json');
const { minimumDuration } = require('./video-duration.js');

function forecastHostedVideo({ scene, settings, engine, kind }) {
  const { model } = settings;
  const constraints = adapters.find(adapter => adapter.engine === engine).modelConstraints;
  if (engine === 'higgsfield') {
    const resolution = settings.resolution || (model === 'magi_2' ? '1080p' : '720p');
    if (!constraints[model]?.resolutions.includes(resolution) || settings.operation && settings.operation !== 'reference')
      throw new Error('Unsupported Higgsfield storyboard model, resolution or operation');
    return {kind, engine, model, resolution, durationSeconds:scene.duration, tool:'higgsfield_scene',
      liveQuoteRequired:true, reason:'video_plan quotes this scene in Higgsfield workspace credits'};
  }
  const speech = (scene.narration || []).filter(line => line.tts?.trim());
  const dialogue = speech.some(line => line.delivery !== 'voiceover');
  if (engine === 'ltx-desktop-local') {
    const { framePlan } = require('../storyboard/references/render-routing.js');
    const operation = settings.operation || (dialogue ? 'audio' : framePlan(scene).start ? 'image' : 'text');
    const adapter = adapters.find(a => a.engine === engine && a.operation === operation);
    if (!adapter || dialogue && adapter.voice.lane === 'none') throw new Error('Unsupported local Desktop operation for this shot');
    return {kind, engine, model, resolution:settings.resolution, durationSeconds:settings.durationSeconds ?? scene.duration,
      tool:adapter.tool, reason:'Local LTX Desktop GPU', priceKey:'video.ltx-desktop-local'};
  }
  if (engine === 'muse') {
    const spec = constraints[model];
    const resolution = settings.resolution || spec?.defaultResolution || '720p';
    const hasContinuation = Boolean(scene.visual?.video?.continuation || settings.continuation);
    const hasMotionRefs = Boolean(scene.visual?.video?.motionReferencePaths?.length || settings.motionReferencePaths?.length);
    const museOp = settings.operation || (hasContinuation ? 'extend' : (speech.length || hasMotionRefs || scene.visual?.frames?.mode === 'reference') ? 'reference' : 'image');
    if (museOp === 'audio') throw new Error('muse_audio2video_episode_forbidden: episode speech must use native muse_reference or muse_extend');
    if (!spec || !spec.resolutions.includes(resolution) || !spec.operations.includes(museOp))
      throw new Error('Unsupported Meta Muse model, resolution or operation');
    const museAdapter = adapters.find(a => a.engine === 'muse' && a.operation === museOp);
    if (!museAdapter) throw new Error('Unsupported muse operation: ' + museOp);
    const grid = Array.from({ length: spec.durationRange[1] - spec.durationRange[0] + 1 }, (_, i) => i + spec.durationRange[0]);
    const durationSeconds = minimumDuration(settings.durationSeconds ?? scene.duration, { seconds: grid }).requestedSeconds;
    return {
      kind, engine, model, resolution, durationSeconds, generateAudio: true, tool: museAdapter.tool,
      reason: 'Meta Muse Video 2 (native audio; input video billed separately when attached)',
      priceKey: spec.priceKeys.output,
      inputPriceKey: spec.priceKeys.inputVideo,
    };
  }
  const operation = settings.operation || (scene.visual?.frames?.mode === 'reference' ? 'reference' : dialogue && engine === 'ltx-api' ? 'audio' : 'image');
  const adapter = adapters.find(adapter => adapter.engine === engine && adapter.operation === operation);
  if (!adapter) throw new Error('Unsupported ' + engine + ' operation: ' + operation);
  if (engine === 'gemini-omni') {
    const spec = constraints[model], resolution = settings.resolution || '720p';
    if (!spec?.resolutions.includes(resolution) || !spec.operations.includes(operation) || settings.generateAudio === false)
      throw new Error('Unsupported Gemini Omni resolution, operation or audio setting');
    const seconds = settings.lastImagePath ? spec.interpolationSeconds : spec.durationSeconds;
    const durationSeconds = minimumDuration(settings.durationSeconds ?? scene.duration, {seconds}).requestedSeconds;
    return {kind, engine, model, resolution, durationSeconds, generateAudio:true, tool:adapter.tool,
      reason:'Gemini Omni video output only. video_plan also estimates input and thinking tokens.', priceKey:'omni.1.2-flash.' + resolution};
  }
  if (dialogue && adapter.voice.lane === 'none') throw new Error('voice_lane_required: selected model needs an adapter that accepts the character voice');
  const length = settings.durationSeconds ?? scene.duration;
  const generateAudio = !speech.length && (settings.generateAudio ?? (scene.sound?.audioSource !== 'speech' && !/(?:^|\bAudio:\s*)silent\b/i.test(String(settings.prompt || '').trim())));
  const result = { kind, engine, model, generateAudio, tool: adapter.tool };
  if (engine === 'veo') {
    if (!Object.hasOwn(constraints, model)) throw new Error('video_engine_unsupported: select a current Google Cloud Veo model');
    const spec = constraints[model], resolution = settings.resolution || '720p';
    if (!spec.operations.includes(operation) || !spec.resolutions.includes(resolution))
      throw new Error('Unsupported Google Cloud Veo operation or resolution for ' + model);
    const seconds = operation === 'reference' ? [spec.referenceSeconds] : spec.durationSeconds;
    const durationSeconds = operation === 'extend' ? spec.extensionSeconds : minimumDuration(length, { seconds }).requestedSeconds;
    return { ...result, resolution, durationSeconds, reason: 'Google Cloud Veo', priceKey: ['veo.vertex', spec.priceFamily, resolution, generateAudio ? 'audio' : 'silent'].join('.') };
  }
  const resolution = settings.resolution || '1920x1080';
  const tier = Object.entries(constraints.resolutions).find(([, sizes]) => sizes.includes(resolution))?.[0];
  if (!tier || !constraints.models.includes(model)) throw new Error('Unsupported LTX API model or resolution');
  const limit = constraints.limits[model][tier];
  const durationSeconds = operation === 'audio' ? Math.max(2, Number(length)) :
    minimumDuration(length, { seconds: (settings.fps ?? 24) <= 25 ? limit.imageSeconds : limit.highFpsSeconds }).requestedSeconds;
  if (!Number.isFinite(durationSeconds) || operation === 'audio' && durationSeconds > limit.audioMaxSeconds) throw new Error('Unsupported LTX API duration');
  return { ...result, resolution, durationSeconds, reason: operation === 'audio' ? 'LTX API estimate based on planned audio length' : 'LTX API', priceKey: ['ltx-api', model, tier].join('.') };
}

// Reuse the executor's precedence for saved selections and explicit per-shot overrides.
function hostedSelection(production = {}, scene) {
  const saved = production.modelSettings?.models?.video;
  const {videoSlot, resolveVideoChoice} = require('../storyboard/references/production-mode.js');
  const cut = videoSlot(scene);
  const configured = [saved, production.videoModel, ...(production.modelSettings?.overrides || []).map(change => change.video)];
  const relevant = [...configured, cut].some(choice => choice &&
    (['gemini-omni', 'veo', 'ltx-api', 'ltx-desktop-local', 'higgsfield', 'muse'].includes(choice.engine) ||
     Object.hasOwn(adapters.find(a=>a.engine==='higgsfield').modelConstraints,choice.model ?? '') || /^(gemini-omni-|veo-|muse-video-|ltx-2-5-(?:pro|fast)$)/.test(choice.model || ''))) ||
    configured.some(choice => choice?.engine === 'seedance');
  if (!relevant) return null;
  return resolveVideoChoice(production, scene, saved).selection;
}

module.exports = { forecastHostedVideo, hostedSelection };
