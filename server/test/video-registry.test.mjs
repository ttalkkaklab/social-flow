import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adapterParameters } from '../dist/adapter-parameters.js';
import { VIDEO_ADAPTERS, acceptsGuidedReferences, clipFrames, nativeAllDeliveries, pictureInputs, sceneRouteTool, speechVideoCapabilities, videoCatalog, voiceReferenceLimit } from '../dist/video-registry.js';
import { DURATION_TOOLS } from '../dist/video-duration.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('the picture inputs a model is said to take are the limits its adapter enforces', () => {
  const limit = (tool, field) => {
    const { common, options } = adapterParameters(VIDEO_ADAPTERS[tool].schema, 'video');
    return { ...common.properties, ...options.properties }[field].maxItems;
  };
  for (const [tool, field, model] of [['astra_genai_msr', 'references'], ['astra_genai_img2video', 'references', 'ltx-2.5-22b-distilled'],
    ['fasth3_omni_reference', 'referenceImagePaths'], ['minimax_reference', 'referenceImagePaths'], ['heygen_reference', 'referenceImagePaths']])
    assert.equal(pictureInputs(tool, model).slots, limit(tool, field), tool);
  // Veo's schema takes three asset pictures; the model decides how many of them it accepts.
  const veo = videoCatalog().adapters.find(row => row.tool === 'veo_reference').pictureInputs;
  assert.equal(Math.max(...Object.values(veo).map(row => row.slots)), limit('veo_reference', 'referenceImagePaths'));
  // A start image is the first frame where the model opens on it, and one of the reference pictures where it only guides.
  assert.deepEqual(pictureInputs('astra_genai_scene', 'minimax-h3'), { start: 'guide', slots: 9, people: 2 });
  assert.deepEqual(pictureInputs('astra_genai_scene', 'ltx-2.5-22b-distilled'), { start: 'first_frame', slots: 5, people: 2 });
  assert.deepEqual(pictureInputs('minimax_img2video', 'any-model'), { start: 'first_frame', slots: 0 });
  assert.equal(pictureInputs('astra_genai_text2video'), undefined);
  // H3 renders 17k+5 frames and never fewer than 124; an adapter with no grid delivers the storyboard's frames.
  assert.deepEqual(clipFrames('astra_genai_scene', 'minimax-h3'), { min: 124, max: 345, step: 17, offset: 5, fps: 24 });
  assert.equal(clipFrames('astra_genai_scene', 'ltx-2.5-22b-distilled'), undefined);
  // Every scene on the GenAI engine is planned through its scene adapter; other engines choose by operation.
  assert.equal(sceneRouteTool('astra-genai'), 'astra_genai_scene');
  assert.equal(sceneRouteTool('seedance'), undefined);
});

test('Meta Muse derives per-model picture inputs, voice limits, guided references and speech capabilities from MUSE_CONSTRAINTS', () => {
  assert.deepEqual(pictureInputs('muse_reference', 'muse-video-2.0'), { start: 'guide', slots: 20 });
  assert.deepEqual(pictureInputs('muse_extend', 'muse-video-2.0'), { start: 'guide', slots: 20 });
  assert.deepEqual(pictureInputs('muse_img2video', 'muse-video-2.0'), { start: 'guide', slots: 1 });
  assert.equal(pictureInputs('muse_text2video', 'muse-video-2.0'), undefined);
  assert.equal(voiceReferenceLimit('muse_reference', 'muse-video-2.0'), 5);
  assert.equal(voiceReferenceLimit('muse_extend', 'muse-video-2.0'), 5);
  assert.equal(voiceReferenceLimit('muse_text2video', 'muse-video-2.0'), 0);
  assert.equal(voiceReferenceLimit('muse_audio2video', 'muse-video-2.0'), 0);
  assert.equal(acceptsGuidedReferences('muse_reference'), true);
  assert.equal(acceptsGuidedReferences('muse_extend'), true);
  assert.equal(acceptsGuidedReferences('muse_text2video'), false);
  const refCaps = speechVideoCapabilities('muse', 'muse-video-2.0', 'reference');
  assert.equal(refCaps.nativeSpeech, true);
  assert.equal(refCaps.nativeVoiceover, true);
  assert.equal(refCaps.postLipSync, false);
  const extCaps = speechVideoCapabilities('muse', 'muse-video-2.0', 'extend');
  assert.equal(extCaps.nativeSpeech, true);
  assert.equal(extCaps.nativeVoiceover, true);
  assert.throws(() => speechVideoCapabilities('muse', 'muse-unknown-9.0', 'reference'), /video_engine_unsupported/);
});

test('HappyWan and Kling derive pictureInputs, nativeAllDeliveries, DURATION_TOOLS, and voice capacity limits from constraints', () => {
  assert.deepEqual(pictureInputs('wan_reference', 'happywan'), { start: 'guide', slots: 50 });
  assert.deepEqual(pictureInputs('kling_reference', 'kling-4.0'), {
    start: 'first_frame', end: 'last_frame', middleFrames: 8, slots: 10, elements: 7, videoElements: 3,
  });
  assert.equal(nativeAllDeliveries('wan_reference', 'happywan'), true);
  assert.equal(nativeAllDeliveries('wan_extend', 'happywan'), false);
  assert.equal(nativeAllDeliveries('kling_reference', 'kling-4.0'), true);
  assert.equal(nativeAllDeliveries('kling_reference', 'kling-4.5-preview'), false);
  assert.equal(DURATION_TOOLS.includes('wan_extend'), true);
  assert.equal(DURATION_TOOLS.includes('wan_edit'), false);
  assert.equal(DURATION_TOOLS.includes('kling_draft_upgrade'), false);
  assert.equal(speechVideoCapabilities('wan', 'happywan', 'reference').nativeVoiceover, true);
  assert.equal(speechVideoCapabilities('kling', 'kling-4.0', 'reference').nativeVoiceover, true);
  assert.equal(speechVideoCapabilities('kling', 'kling-4.5-preview', 'text').nativeSpeech, false);
  assert.throws(() => speechVideoCapabilities('wan', 'happywan-prime', 'reference'), /video_engine_unsupported/);

  // Kling 3-voice limit rejects 4 voiceover speakers via voice.nativeAllDeliveries!
  const { assertRenderVoiceCapacity } = require('../../skills/_shared/scene-cast.js');
  const fourSpeakers = [{
    id: 's1',
    narration: ['a', 'b', 'c', 'd'].map(speaker => ({ speaker, delivery: 'voiceover', tts: `Line from ${speaker}` })),
  }];
  assert.throws(
    () => assertRenderVoiceCapacity({ tool: 'kling_reference', model: 'kling-4.0', scene: { no: 1 }, cards: fourSpeakers, route: { mode: 'reference' } }),
    /scene_render_voice_limit/,
  );
});
