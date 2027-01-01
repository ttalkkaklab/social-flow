import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { lightingSpecSchema, shotLightingSchema } from '../dist/msr-opening.js';
import { blenderSceneBuildSchema, blenderRenderPrevizSchema } from '../dist/blender-bridge.js';
import { locationSchema } from '../dist/location.js';
import { shotVisualParts } from '../dist/video-prompt.js';
import { buildSequenceDirectingContext } from '../dist/directing-context.js';
import { resolveSequenceDirecting } from '../dist/directing-resolver.js';

const load = createRequire(import.meta.url);
const repo = path.resolve(import.meta.dirname, '../..');
const lighting = load(path.join(repo, 'skills/storyboard/references/lighting-contract.js'));
const sceneDirection = load(path.join(repo, 'skills/storyboard/references/scene-direction.js'));
const productionMode = load(path.join(repo, 'skills/storyboard/references/production-mode.js'));
const bgPrompt = load(path.join(repo, 'skills/storyboard/references/assemble-bg-prompt.js'));
const compCheck = load(path.join(repo, 'skills/storyboard/references/composition-check.js'));

const SAMPLE_SCENE = {
  no: 1,
  directionDefaults: {
    lightingSpec: {
      ambientBase: 'dim blue rainlight filtering through tall stairwell windows',
      baseExposure: 'low_key',
      arc: 'deepening_contrast',
      motivatedSources: [
        { id: 'stair-window', kind: 'window', positionInSet: 'tall wet stairwell window behind the landing', colorTemp: 'cool overcast blue', worldPosition: [2.4, 3.1, 2.2] },
        { id: 'phone-screen', kind: 'screen', positionInSet: 'smartphone held at chest height', colorTemp: 'cold cyan' },
      ],
    },
  },
};

test('lightingSpecSchema and shotLightingSchema validate structured lighting and reject invalid prose', () => {
  assert.doesNotThrow(() => lightingSpecSchema.parse(SAMPLE_SCENE.directionDefaults.lightingSpec));
  // Duplicate motivatedSources[].id rejected.
  assert.throws(() => lightingSpecSchema.parse({
    ambientBase: 'dim room light',
    baseExposure: 'low_key',
    arc: 'steady',
    motivatedSources: [
      { id: 'lamp', kind: 'practical', positionInSet: 'desk corner', colorTemp: 'warm amber' },
      { id: 'lamp', kind: 'window', positionInSet: 'far wall', colorTemp: 'cool blue' },
    ],
  }), /unique/i);
  // Non-English prose rejected.
  assert.throws(() => lightingSpecSchema.parse({ ambientBase: '어두운 방 조명', baseExposure: 'low_key', arc: 'steady' }));
  // Placeholder rejected.
  assert.throws(() => lightingSpecSchema.parse({ ambientBase: 'light from {lamp}', baseExposure: 'low_key', arc: 'steady' }));
  // Discriminated union accepts inherit_scene and motivated_change.
  assert.doesNotThrow(() => shotLightingSchema.parse({ mode: 'inherit_scene' }));
  assert.doesNotThrow(() => shotLightingSchema.parse({
    mode: 'motivated_change',
    keyDirection: 'rear-left-rim',
    contrastLevel: 'high_contrast_low_key',
    faceExposure: 'front_in_shadow_rim_only',
    backgroundFalloff: 'dark_suppressed',
  }));
});

test('resolveSceneLighting propagates carryToNext and breaks cleanly on inherit_scene', () => {
  const cards = [
    { id: 's0001', scene: 1, shot: { size: 'ws' } },
    {
      id: 's0002', scene: 1,
      shot: {
        size: 'cu',
        lighting: {
          mode: 'motivated_change',
          keyDirection: 'rear-left-rim',
          contrastLevel: 'high_contrast_low_key',
          faceExposure: 'front_in_shadow_rim_only',
          backlight: { sourceId: 'stair-window', target: 'hair_and_shoulders', colorTint: 'cool blue' },
          eyeLight: { mode: 'pinpoint_catchlight' },
          backgroundFalloff: 'dark_suppressed',
          carryToNext: true,
          reason: 'Isolation at the reveal',
        },
      },
    },
    { id: 's0003', scene: 1, shot: { size: 'mcu' } },
    { id: 's0004', scene: 1, shot: { size: 'ms', lighting: { mode: 'inherit_scene' } } },
  ];

  const { ordered: rows } = lighting.resolveSceneLighting(SAMPLE_SCENE, cards);
  assert.equal(rows[0].structured, true);
  assert.equal(rows[0].source, 'scene');
  assert.equal(rows[1].source, 'shot');
  assert.equal(rows[1].spec.faceExposure, 'front_in_shadow_rim_only');
  assert.equal(rows[2].source, 'carry');
  assert.equal(rows[2].spec.faceExposure, 'front_in_shadow_rim_only');
  assert.equal(rows[3].source, 'scene');
  assert.equal(rows[3].spec, undefined);
});

test('legacy unstructured boards stay structured:false and emit empty video locks', () => {
  const legacyScene = { no: 1, directionDefaults: { lighting: 'Late afternoon light enters through the window.' } };
  const legacyCards = [{ id: 's0001', scene: 1, shot: { size: 'mcu' } }];
  const resolved = lighting.resolveShotLighting(legacyScene, legacyCards, 's0001');
  assert.equal(resolved.structured, false);
  assert.equal(lighting.compileVideoLightingLock(resolved, { hasCharacterSheets: true }), '');
  assert.equal(lighting.sheetDecouplingClause(resolved, 'face'), '');
  assert.equal(lighting.placeExposureClause(resolved, 'Image 2'), '');
  assert.equal(lighting.compileBlenderLightingRig(resolved), null);
});

test('compileImageLighting supports all 8 presets, scopes face/eyes, and stays NEG_RE-safe', () => {
  const cards = [{
    id: 's0001', scene: 1,
    moments: [{ id: 'm1', visible: 'waiting in shadow' }, { id: 'm2', visible: 'phone screen lights up' }],
    shot: {
      size: 'cu',
      lighting: {
        mode: 'angle_and_exposure',
        keyDirection: 'rear-left-rim',
        contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only',
        backlight: { sourceId: 'stair-window', target: 'hair_and_shoulders', colorTint: 'cool cyan' },
        eyeLight: { mode: 'screen_reflection' },
        motivatedLightProp: { propId: 'phone', glow: 'cold cyan phone glow', castOn: ['hands', 'face', 'eyes'] },
        negativeSpaceDarkness: 'look_direction',
        backgroundFalloff: 'dark_suppressed',
        inShotChange: {
          before: 'dim cool rainlight from behind',
          cue: 'the phone screen lights up in her hands',
          after: 'cold cyan screen glow lifting her eyes out of shadow',
          onMomentId: 'm2',
        },
      },
    },
  }];
  const resolved = lighting.resolveShotLighting(SAMPLE_SCENE, cards, 's0001');

  for (const preset of Object.keys(productionMode.STYLES)) {
    const clause = lighting.compileImageLighting(resolved, {
      stylePreset: preset, visibleFace: true, visibleEyes: true, hasPeople: true, phase: 'after',
    });
    assert.ok(clause.startsWith('Shot lighting: '), `expected prefix for ${preset}`);
    assert.ok(clause.includes('cold cyan screen glow lifting her eyes out of shadow'));
    assert.equal(bgPrompt.negDirectiveHits(clause).length, 0, `NEG_RE hit in ${preset}: ${clause}`);
  }

  // Faceless object shot must omit face & eye directives.
  const faceless = lighting.compileImageLighting(resolved, {
    stylePreset: 'cinematic-miniature', hasVisibleFace: false, faceCount: 0, phase: 'before', hasEyeFocus: false,
  });
  assert.ok(!/eye|face|facial/i.test(faceless), `unexpected face/eye wording on faceless shot: ${faceless}`);

  // guideLightingPhase binds onMomentId and explicit lightingPhase.
  assert.equal(lighting.guideLightingPhase(cards[0], { momentIds: ['m1'] }), 'before');
  assert.equal(lighting.guideLightingPhase(cards[0], { momentIds: ['m2'] }), 'after');
  assert.equal(lighting.guideLightingPhase(cards[0], { momentIds: ['m1'], lightingPhase: 'after' }), 'after');
});

test('compileVideoLightingLock emits positive lock and causal inShotChange wording', () => {
  const cards = [{
    id: 's0001', scene: 1,
    moments: [{ id: 'm1', visible: 'waiting in shadow' }, { id: 'm2', visible: 'phone screen lights up' }],
    shot: {
      size: 'cu',
      lighting: {
        mode: 'motivated_change',
        keyDirection: 'rear-backlight',
        contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only',
        backlight: { sourceId: 'stair-window', target: 'silhouette_edge' },
        eyeLight: { mode: 'pinpoint_catchlight' },
        backgroundFalloff: 'dark_suppressed',
      },
    },
  }];
  const resolved = lighting.resolveShotLighting(SAMPLE_SCENE, cards, 's0001');
  const lock = lighting.compileVideoLightingLock(resolved, { hasCharacterSheets: true, visibleFace: true });
  assert.ok(lock.includes('Lighting continuity:'));
  assert.ok(lock.includes('rear rim light'));
  assert.ok(lock.includes('deep front-face shadow'));

  // shotVisualParts tags the lock as lighting_lock and omits duplicate summary row.
  const parts = shotVisualParts(
    cards[0],
    { lighting: { value: 'duplicate summary', source: 'scene' } },
    {},
    '',
    undefined,
    false,
    false,
    false,
    lock,
  );
  assert.ok(parts.some(p => p.kind === 'lighting_lock' && p.text === lock));
  assert.ok(!parts.some(p => p.text.includes('duplicate summary')));

  cards[0].shot.lighting.inShotChange = {
    before: 'deep front-face shadow',
    cue: 'the doorway opens behind her',
    after: 'warm hallway light cutting across her cheek',
  };
  const shiftResolved = lighting.resolveShotLighting(SAMPLE_SCENE, cards, 's0001');
  const shiftLock = lighting.compileVideoLightingLock(shiftResolved, { hasCharacterSheets: true, visibleFace: true });
  assert.ok(shiftLock.includes('Lighting beat:'));
  assert.ok(!/\btransition from\b/i.test(shiftLock));
});

test('compileBlenderLightingRig produces deterministic camera-relative 3D rig and afterState phase', () => {
  const cards = [{
    id: 's0001', scene: 1,
    moments: [{ id: 'm1', visible: 'waiting in shadow' }, { id: 'm2', visible: 'phone screen lights up' }],
    shot: {
      size: 'cu',
      lighting: {
        mode: 'motivated_change',
        keyDirection: 'window-side',
        contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only',
        backlight: { sourceId: 'stair-window', target: 'hair_and_shoulders', colorTint: 'cool cyan' },
        backgroundFalloff: 'dark_suppressed',
        inShotChange: {
          before: 'dim front shadow',
          cue: 'lamp clicks on',
          after: 'warm sculpted key from camera-left',
          afterState: {
            keyDirection: 'camera-left',
            contrastLevel: 'sculpted_3to1',
            faceExposure: 'side_shadow_half',
            backgroundFalloff: 'soft_dim',
          },
        },
      },
    },
  }];
  const resolved = lighting.resolveShotLighting(SAMPLE_SCENE, cards, 's0001');
  const startRig = lighting.compileBlenderLightingRig(resolved, { phase: 'start' });
  const endRig = lighting.compileBlenderLightingRig(resolved, { phase: 'after' });
  assert.equal(startRig.contrastLevel, 'high_contrast_low_key');
  assert.deepEqual(startRig.rim.worldPosition, [2.4, 3.1, 2.2]);
  assert.equal(startRig.key.energy, 24);
  assert.equal(endRig.contrastLevel, 'sculpted_3to1');
  assert.equal(endRig.faceExposure, 'side_shadow_half');
  assert.ok(endRig.worldStrength > startRig.worldStrength);

  // Blender bridge and location schemas accept authored lighting, cycles engine, and lightPreview.
  assert.doesNotThrow(() => blenderSceneBuildSchema.parse({
    blendPath: '/tmp/lighting-test.blend',
    lighting: {
      ambientColor: '#10141c',
      ambientStrength: 0.08,
      exposure: -0.6,
      lights: [{ name: 'Key', type: 'AREA', location: [2, -2, 2.5], target: [0, 0, 1.4], energy: 300, color: '#ffeedd', size: 1.2 }],
    },
  }));
  assert.doesNotThrow(() => blenderRenderPrevizSchema.parse({
    blendPath: '/tmp/lighting-test.blend',
    engine: 'cycles',
  }));
  assert.doesNotThrow(() => locationSchema.parse({ action: 'animatic', board: '/tmp/scenes.js', lightPreview: true }));
  assert.throws(() => locationSchema.parse({ action: 'bind', board: '/tmp/scenes.js', lightPreview: true }), /lightPreview/);
});

test('scene-direction keeps all row values string-typed and exposes lightingByShot separately', () => {
  const cards = [
    { id: 's0001', scene: 1, shot: { size: 'cu', lighting: { mode: 'angle_and_exposure', keyDirection: 'camera-left', contrastLevel: 'sculpted_3to1', faceExposure: 'side_shadow_half', backgroundFalloff: 'dark_suppressed' } } },
  ];
  const res = sceneDirection.resolve(SAMPLE_SCENE, cards);
  assert.equal(typeof res.shots[0].lighting?.value, 'string');
  assert.equal(res.lightingByShot?.s0001?.structured, true);
  for (const row of Object.values(res.shots[0])) {
    if (row && typeof row === 'object' && 'value' in row) {
      assert.equal(typeof row.value, 'string');
    }
  }
});

test('production-mode preserves STYLES[preset].prompt and assemble-bg-prompt honors useUnlitTreatment', () => {
  assert.ok(/soft contact shadows/i.test(productionMode.STYLES['cinematic-miniature'].prompt));
  assert.ok(typeof productionMode.STYLES['cinematic-miniature'].unlitPrompt === 'string');
  assert.ok(!/soft contact shadows/i.test(productionMode.STYLES['cinematic-miniature'].unlitPrompt));

  const legacyOut = bgPrompt.assemble({
    style: { preset: 'cinematic-miniature' },
    scene: 'A small room.',
    noPerson: true,
  }).prompt;
  assert.ok(/soft contact shadows/i.test(legacyOut));

  const unlitOut = bgPrompt.assemble({
    style: { preset: 'cinematic-miniature', useUnlitTreatment: true },
    scene: 'Shot lighting: high-contrast low-key.',
    noPerson: true,
  }).prompt;
  assert.ok(!/soft contact shadows/i.test(unlitOut));
  assert.ok(unlitOut.includes('Shot lighting: high-contrast low-key.'));
});

test('directing-resolver emits strictly advisory lighting findings with bright/comedy/legacy positive controls', () => {
  const board = {
    FORMAT: 'shorts-9x16',
    STORY: { shotVideoVersion: 2 },
    STRUCTURE: { scenes: [SAMPLE_SCENE] },
    SCENES: [
      {
        id: 's0001', scene: 1, type: 'scene',
        shot: {
          size: 'cu', angle: 'eye', feel: 'dread and isolation', info: 'her face freezes',
          cameraWork: { technique: 'camera.static', reason: 'hold on the realization' },
          lighting: {
            mode: 'angle_and_exposure', keyDirection: 'ambient-diffused',
            contrastLevel: 'flat_neutral', faceExposure: 'even', backgroundFalloff: 'match_subject',
          },
        },
      },
      {
        id: 's0002', scene: 1, type: 'scene',
        shot: {
          size: 'cu', angle: 'eye', feel: 'cheerful comedy daytime joy', info: 'her broad grin',
          cameraWork: { technique: 'camera.static', reason: 'hold on the laugh' },
          lighting: {
            mode: 'angle_and_exposure', keyDirection: 'ambient-diffused',
            contrastLevel: 'flat_neutral', faceExposure: 'even', backgroundFalloff: 'match_subject',
          },
        },
      },
      {
        id: 's0003', scene: 1, type: 'scene',
        shot: {
          size: 'cu', angle: 'eye', feel: 'shock and betrayal', info: 'eyes widen',
          cameraWork: { technique: 'camera.static', reason: 'hold on the shock' },
          lighting: {
            mode: 'motivated_change', keyDirection: 'rear-left-rim',
            contrastLevel: 'high_contrast_low_key', faceExposure: 'front_in_shadow_rim_only',
            backlight: { sourceId: 'missing-lamp', target: 'hair_and_shoulders' },
            backgroundFalloff: 'dark_suppressed',
          },
        },
      },
    ],
  };
  const ctx = buildSequenceDirectingContext(board, SAMPLE_SCENE, board.SCENES);
  const report = resolveSequenceDirecting(ctx);

  const f1 = report.shots.s0001.findings.find(f => f.code === 'lighting_flat_cu_risk');
  assert.ok(f1, 'expected lighting_flat_cu_risk on flat dramatic CU');
  assert.equal(f1.consequential, false);

  // Positive control: cheerful comedy daytime CU must NOT trigger lighting_flat_cu_risk.
  assert.equal(report.shots.s0002.findings.some(f => f.code === 'lighting_flat_cu_risk'), false);

  // Ungrounded backlight sourceId emits strictly advisory lighting_source_ungrounded.
  const f3 = report.shots.s0003.findings.find(f => f.code === 'lighting_source_ungrounded');
  assert.ok(f3, 'expected lighting_source_ungrounded');
  assert.equal(f3.consequential, false);
});

test('compareLightingSnapshots flags emotional flattening while ignoring editorial notes', () => {
  const before = {
    structured: true,
    contrastLevel: 'high_contrast_low_key',
    faceExposure: 'front_in_shadow_rim_only',
    backgroundFalloff: 'dark_suppressed',
    hasBacklight: true,
    eyeLightMode: 'pinpoint_catchlight',
  };
  const flattened = {
    structured: true,
    contrastLevel: 'flat_neutral',
    faceExposure: 'even',
    backgroundFalloff: 'match_subject',
    hasBacklight: false,
    eyeLightMode: 'natural',
  };
  const cmp = lighting.compareLightingSnapshots(before, flattened);
  assert.ok(cmp.regressions.length >= 2);

  const samePhysical = lighting.physicalShotLighting({
    mode: 'angle_and_exposure', keyDirection: 'camera-left', contrastLevel: 'sculpted_3to1',
    faceExposure: 'side_shadow_half', backgroundFalloff: 'dark_suppressed', reason: 'Draft A', arcNote: 'Beat 1',
  });
  const editedNote = lighting.physicalShotLighting({
    mode: 'angle_and_exposure', keyDirection: 'camera-left', contrastLevel: 'sculpted_3to1',
    faceExposure: 'side_shadow_half', backgroundFalloff: 'dark_suppressed', reason: 'Draft B', arcNote: 'Beat 2',
  });
  assert.deepEqual(samePhysical, editedNote);
});

test('composition-check measureLuminanceStats uses linearized sRGB, abstains on sparse input, and is strictly advisory', () => {
  assert.equal(compCheck.measureLuminanceStats({ width: 2, height: 2, channels: 3, pixels: new Uint8Array(12) }).status, 'insufficient_signal');

  const w = 32, h = 32;
  const flatPixels = new Uint8Array(w * h * 3).fill(180);
  const flatStats = compCheck.measureLuminanceStats(
    { width: w, height: h, channels: 3, pixels: flatPixels },
    { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
    { faceExposure: 'side_shadow_half', backgroundFalloff: 'dark_suppressed' },
  );
  assert.equal(flatStats.status, 'ok');
  assert.ok(flatStats.faceAsymmetryRatio <= 1.05);
  assert.ok(flatStats.advisoryNote && flatStats.advisoryNote.includes('side_shadow_half'));

  const splitPixels = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const v = x < w / 2 ? 220 : 25;
      splitPixels[i] = v; splitPixels[i + 1] = v; splitPixels[i + 2] = v;
    }
  }
  const splitStats = compCheck.measureLuminanceStats(
    { width: w, height: h, channels: 3, pixels: splitPixels },
    { x: 0.0, y: 0.0, w: 1.0, h: 1.0 },
    { faceExposure: 'side_shadow_half', backgroundFalloff: 'dark_suppressed' },
  );
  assert.equal(splitStats.status, 'ok');
  assert.ok(splitStats.faceAsymmetryRatio > 10);
  assert.equal(splitStats.advisoryNote, undefined);
});
