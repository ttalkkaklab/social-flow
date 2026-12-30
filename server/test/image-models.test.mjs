import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMlxImageOperation } from '../dist/image-models.js';

test('MLX checks actual pack operation, reference limit, transparency and Turbo schedule', () => {
  assert.throws(() => validateMlxImageOperation('Krea-2-Turbo', 'edit', {}), /operation_unsupported/);
  assert.throws(() => validateMlxImageOperation('Mage-Flow-Edit-Turbo', 'variation', {}), /operation_unsupported/);
  assert.doesNotThrow(() => validateMlxImageOperation('Qwen-Image-2.1-Turbo-8bit', 'edit', { transparent: true, refImagePaths: Array(9).fill('x'), steps: 8 }));
  assert.throws(() => validateMlxImageOperation('Qwen-Image-2.1-Turbo-8bit', 'text', { steps: 40 }), /schedule_fixed/);
  assert.throws(() => validateMlxImageOperation('FLUX.2-klein-4B', 'edit', { refImagePaths: Array(4).fill('x') }), /reference_limit/);
  assert.doesNotThrow(() => validateMlxImageOperation('custom-pack', 'text', {}));
  assert.throws(() => validateMlxImageOperation('custom-pack', 'edit', {}), /operation_unsupported/);
});

test('direct H3 image accepts a source and nine references on its fixed schedule', () => {
  const model = 'ddalcu/MiniMax-H3-Image-MLX-Serve-4bit';
  assert.doesNotThrow(() => validateMlxImageOperation(model, 'edit', { refImagePaths: Array(9).fill('face.png') }));
  assert.throws(() => validateMlxImageOperation(model, 'edit', { refImagePaths: Array(10).fill('face.png') }), /reference_limit/);
  assert.throws(() => validateMlxImageOperation(model, 'variation', {}), /operation_unsupported/);
  assert.throws(() => validateMlxImageOperation(model, 'text', { steps: 8 }), /six-step/);
  assert.throws(() => validateMlxImageOperation(model, 'edit', { width: 512, height: 320 }), /source dimensions/);
});
