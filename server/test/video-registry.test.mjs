import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adapterParameters } from '../dist/adapter-parameters.js';
import { VIDEO_ADAPTERS, clipFrames, pictureInputs, sceneRouteTool, videoCatalog } from '../dist/video-registry.js';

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
