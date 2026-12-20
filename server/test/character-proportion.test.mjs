import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  evaluateBoardProportionGate,
  manageCharacterProportion,
  probeSilhouetteProportion,
  selectProportionReference,
} from '../dist/character-proportion.js';
import { manageCharacter } from '../dist/character-manage.js';
import { ROUTES } from '../dist/handlers.js';
import { shotImageRequest } from '../dist/storyboard.js';
import { approveVideo, executeVideo, planManagedVideo, planVideo } from '../dist/video-routing.js';
import { flowSession } from '../dist/flow-session.js';
import { sheetInventory, localSources } from '../dist/flow-inputs.js';
import { reviewedFixture, setupProject } from './workflow-fixture.mjs';
import { offline } from './fixtures/asset-research.mjs';

const require = createRequire(import.meta.url);
const reviewLibrary = require('../../skills/channel/references/review-library.js');
const locations = require('../../skills/storyboard/references/location-assets.js');
const modelSettings = require('../../skills/_shared/model-settings.js');

const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/**
 * Draw a deterministic synthetic PNG figure on a uniform studio background using ffmpeg drawbox,
 * or a cluttered/asymmetric image to test uncertainty detection in probeSilhouetteProportion.
 */
function makeFigurePng(file, {
  width = 400,
  height = 600,
  bg = '0xdddddd',
  headH = 56,
  headW = 42,
  neckH = 14,
  neckW = 20,
  shoulderW = 124,
  bodyH = 494,
  topMargin = 48,
  headShiftX = 0,
  cluttered = false,
} = {}) {
  const cx = Math.round(width / 2);
  const headX = Math.round(cx - headW / 2 + headShiftX);
  const headY = topMargin;
  const neckX = Math.round(cx - neckW / 2);
  const neckY = headY + headH;
  const torsoY = neckY + neckH;
  const torsoH = Math.max(20, Math.round((bodyH - headH - neckH) * 0.42));
  const legsY = torsoY + torsoH;
  const legsH = Math.max(20, bodyH - headH - neckH - torsoH);
  const shoulderX = Math.round(cx - shoulderW / 2);
  const legW = Math.round(shoulderW * 0.62);
  const legX = Math.round(cx - legW / 2);

  const filters = [];
  if (cluttered) {
    // High-contrast striped background so border variance triggers cluttered_background.
    filters.push(`drawbox=x=0:y=0:w=${width}:h=20:color=0x111111:t=fill`);
    filters.push(`drawbox=x=0:y=20:w=${width}:h=20:color=0xf5f5f5:t=fill`);
    filters.push(`drawbox=x=0:y=${height - 20}:w=${width}:h=20:color=0x101010:t=fill`);
    filters.push(`drawbox=x=0:y=0:w=20:h=${height}:color=0x222222:t=fill`);
    filters.push(`drawbox=x=${width - 20}:y=0:w=20:h=${height}:color=0xffffff:t=fill`);
  }
  filters.push(
    `drawbox=x=${headX}:y=${headY}:w=${headW}:h=${headH}:color=0x3a2e28:t=fill`,
    `drawbox=x=${neckX}:y=${neckY}:w=${neckW}:h=${neckH}:color=0x3a2e28:t=fill`,
    `drawbox=x=${shoulderX}:y=${torsoY}:w=${shoulderW}:h=${torsoH}:color=0x2c3e50:t=fill`,
    `drawbox=x=${legX}:y=${legsY}:w=${legW}:h=${legsH}:color=0x1e272e:t=fill`,
  );
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${bg}:s=${width}x${height}:d=1`, '-vf', filters.join(','), '-frames:v', '1', file],
    { timeout: 15_000, stdio: 'pipe' },
  );
  return file;
}

function makeWorkspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'sf-prop-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  setupProject(root);
  const channelDir = join(root, 'data', 'ch');
  mkdirSync(channelDir, { recursive: true });
  writeFileSync(join(channelDir, 'profile.md'), '# Test Channel\n');
  return { root, channelDir };
}

function makeCharacter(channelDir, id, {
  name = 'Character A',
  heightCm = 190,
  proportions = '8.82 heads tall',
  build = 'tall lean athletic build with broad shoulders',
  outfit = 'white dress shirt and dark tailored vest',
} = {}) {
  const folder = join(channelDir, 'assets', 'characters', id);
  const identityPath = join(folder, 'identity.md');
  manageCharacter({
    identityPath,
    name,
    gender: 'male',
    species: 'human',
    age: 'late 20s',
    role: 'protagonist',
    summary: 'Tall lead character',
    heightCm,
    fields: {
      physical: {
        build,
        proportions,
        appearance: 'short dark hair, calm sharp eyes',
        outfit,
      },
    },
  });
  const face = makeFigurePng(join(folder, `${id}-face-v1.png`), { width: 256, height: 256, headH: 140, headW: 110, bodyH: 180, topMargin: 40 });
  const front = makeFigurePng(join(folder, `${id}-front-v1.png`), { width: 256, height: 384, headH: 36, headW: 28, shoulderW: 84, bodyH: 320, topMargin: 32 });
  const back = makeFigurePng(join(folder, `${id}-back-v1.png`), { width: 256, height: 384, headH: 36, headW: 28, shoulderW: 84, bodyH: 320, topMargin: 32 });
  writeFileSync(join(folder, 'panels.json'), JSON.stringify({
    schemaVersion: 1,
    panels: {
      face: { file: `${id}-face-v1.png`, purpose: 'character_reference', view: 'face', sha256: sha(face), framing: { status: 'not_reviewed' } },
      front: { file: `${id}-front-v1.png`, purpose: 'character_reference', view: 'front', wardrobe: 'fitting', sha256: sha(front), framing: { status: 'not_reviewed' } },
      back: { file: `${id}-back-v1.png`, purpose: 'character_reference', view: 'back', wardrobe: 'fitting', sha256: sha(back), framing: { status: 'not_reviewed' } },
    },
  }, null, 2));
  return { folder, identityPath, face, front, back };
}

test('registers versioned face+body baselines, detects identity/file drift, and refreshes sheets', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'actor-tall', { heightCm: 190, proportions: '8.82 heads tall' });

  // 8.82 heads tall: bodyH=494, headH=56 => 494/56 = 8.8214; headW=42, shoulderW=124 => 0.3387
  const fullRef = makeFigurePng(join(actor.folder, 'approved-full-v1.png'), {
    width: 400, height: 600, headH: 56, headW: 42, neckH: 14, neckW: 20, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  const upperRef = makeFigurePng(join(actor.folder, 'approved-upper-v1.png'), {
    width: 400, height: 400, headH: 88, headW: 66, neckH: 20, neckW: 32, shoulderW: 194, bodyH: 340, topMargin: 28,
  });

  // Rejects baseline missing a full_body face+body anchor.
  assert.throws(() => manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'director',
    references: [{ id: 'upper-only', framing: 'upper_body', viewpoint: 'front', file: upperRef, measurements: { headWidthToShoulderWidth: 0.34 } }],
  }), /proportion_full_body_required/);

  // Register v1 with full_body (auto-probed) + upper_body (landmarks).
  const v1 = manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'director',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: fullRef, showsFaceAndBody: true, autoProbe: true },
      {
        id: 'upper-front',
        framing: 'upper_body',
        viewpoint: 'front',
        file: upperRef,
        showsFaceAndBody: true,
        landmarks: { coordinateSpace: 'normalized', headBox: [0.4175, 0.07, 0.165, 0.22], shoulderSpan: { leftX: 0.2575, rightX: 0.7425, y: 0.34 } },
      },
    ],
  });
  assert.equal(v1.activeVersion, 'v1');
  assert.equal(v1.baseline.heightCm, 190);
  assert.equal(v1.baseline.declaredHeadsTall, 8.82);
  const fullMeasured = v1.baseline.references[0].measurements;
  assert.ok(fullMeasured.headsTall >= 8.4 && fullMeasured.headsTall <= 9.2, `expected ~8.82 heads, got ${fullMeasured.headsTall}`);
  assert.ok(fullMeasured.headWidthToShoulderWidth >= 0.31 && fullMeasured.headWidthToShoulderWidth <= 0.37);

  // Refuses duplicate version overwrite; v2 copies external channel file and supersedes v1.
  assert.throws(() => manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'director',
    version: 'v1',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: fullRef, measurements: { headsTall: 8.82 } }],
  }), /proportion_version_exists/);

  const externalOutfit = makeFigurePng(join(channelDir, 'approved-outfit-v10.png'), {
    width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  const v2 = manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'director',
    note: 'Updated baseline with approved outfit preview',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: fullRef, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } },
      { id: 'upper-front', framing: 'upper_body', viewpoint: 'front', file: upperRef, showsFaceAndBody: true, measurements: { headWidthToShoulderWidth: 0.34 } },
      { id: 'outfit-vest', framing: 'outfit_preview', viewpoint: 'front', file: externalOutfit, showsFaceAndBody: true, outfit: 'white-shirt-vest', measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } },
    ],
  });
  assert.equal(v2.activeVersion, 'v2');
  assert.match(v2.baseline.references[2].file, /^proportion-refs\/v2-outfit-vest\.png$/);
  assert.equal(existsSync(join(actor.folder, v2.baseline.references[2].file)), true);

  // Framing/viewpoint selection picks upper-front for upper_body and full-front for full_body.
  const pickUpper = selectProportionReference(actor.folder, { framing: 'upper_body', viewpoint: 'front' });
  assert.equal(pickUpper.status, 'ready');
  assert.equal(pickUpper.version, 'v2');
  assert.equal(pickUpper.reference.id, 'upper-front');
  assert.match(pickUpper.promptGuidance, /8\.82 heads tall/);

  // Review library HTML displays approved baseline section.
  const exported = reviewLibrary.exportChannel(channelDir);
  const sheetHtml = readFileSync(join(actor.folder, 'index.html'), 'utf8');
  assert.match(sheetHtml, /id="proportion-baselines"/);
  assert.match(sheetHtml, /v2\/full-front/);
  assert.equal(exported.contentWarnings.some(w => w.domain === 'proportion-baseline'), false);

  // Changing heightCm/proportions in identity.md marks baseline stale with identityDrift.
  const updated = manageCharacter({
    identityPath: actor.identityPath,
    name: 'Character A',
    gender: 'male',
    species: 'human',
    age: 'late 20s',
    role: 'protagonist',
    summary: 'Tall lead character',
    heightCm: 175,
    fields: { physical: { proportions: '7.5 heads tall' } },
  });
  assert.equal(updated.proportionBaseline.status, 'stale');
  assert.equal(updated.proportionBaseline.identityDrift, true);
  assert.ok(updated.sheet.warnings.some(w => /proportion_baseline_drift/.test(w)));
});

test('catches oversized head (~0.86x correction factor) in both landmarks and studio autoProbe, and tracks V8 -> V10 improvement', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'lead-one', { heightCm: 190, proportions: '8.82 heads tall' });
  const baselineImg = makeFigurePng(join(actor.folder, 'base-full.png'), {
    width: 400, height: 600, headH: 56, headW: 42, neckH: 14, neckW: 20, shoulderW: 124, bodyH: 494, topMargin: 48,
  });

  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [
      {
        id: 'full-front',
        framing: 'full_body',
        viewpoint: 'front',
        file: baselineImg,
        showsFaceAndBody: true,
        measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 },
      },
    ],
  });

  // V8: oversized head (headH = 65 vs baseline 56 => 56/65 = 0.8615x target scale; ~7.6 heads tall).
  const v8File = makeFigurePng(join(channelDir, 'outfit-v8.png'), {
    width: 400, height: 600, headH: 65, headW: 49, neckH: 14, neckW: 20, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  // V10: corrected head (0.86x of V8 head => headH = 56, matching 8.82 heads tall).
  const v10File = makeFigurePng(join(channelDir, 'outfit-v10.png'), {
    width: 400, height: 600, headH: 56, headW: 42, neckH: 14, neckW: 20, shoulderW: 124, bodyH: 494, topMargin: 48,
  });

  // 1) Pixel autoProbe catches V8 as fail with correctionFactor near 0.86.
  const probeV8 = probeSilhouetteProportion(v8File);
  assert.equal(probeV8.usable, true);
  assert.ok(probeV8.confidence >= 0.75);
  const reviewV8Auto = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: v8File,
    source: 'outfit_preview',
    target: { outfitName: 'white-shirt-vest-v8' },
    characters: [{ characterId: 'lead-one', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  assert.equal(reviewV8Auto.receipt.verdict, 'fail');
  assert.equal(reviewV8Auto.receipt.promotionAllowed, false);
  const rec = reviewV8Auto.receipt.characters[0].recommendedCorrection;
  assert.equal(rec.direction, 'oversized_head');
  assert.ok(rec.correctionFactor >= 0.82 && rec.correctionFactor <= 0.90, `expected ~0.86, got ${rec.correctionFactor}`);

  // Cannot approve a hard fail via resolve_manual.
  assert.throws(() => manageCharacterProportion({
    action: 'resolve_manual',
    channelDir,
    imagePath: v8File,
    imageSha256: reviewV8Auto.receipt.imageSha256,
    decision: 'approve',
    reviewer: 'reviewer-1',
    rationale: 'Attempting to override hard fail',
  }), /proportion_out_of_spec_requires_correction/);

  // 2) Plan proportion-preserving correction from V8 review.
  const fixPlan = manageCharacterProportion({
    action: 'plan_correction',
    channelDir,
    imagePath: v8File,
    preserveDetails: 'Keep white dress shirt collar, dark vest buttons and folds unchanged.',
  });
  assert.deepEqual(fixPlan.targetCharacters, ['lead-one']);
  assert.equal(realpathSync(fixPlan.inputs[0]), realpathSync(v8File));
  assert.equal(fixPlan.inputRoles[1].role, 'proportion_baseline');
  assert.equal(fixPlan.inputRoles[2].role, 'face_identity');
  assert.match(fixPlan.prompt, /factor 0\.8\d+x/);
  assert.match(fixPlan.prompt, /Keep white dress shirt collar/);

  // 3) Re-review corrected V10 referencing V8's SHA-256 -> passes & records ~0.86 head scale change.
  const reviewV10 = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: v10File,
    source: 'outfit_preview',
    previousImageSha256: reviewV8Auto.receipt.imageSha256,
    target: { outfitName: 'white-shirt-vest-v10' },
    characters: [{ characterId: 'lead-one', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  assert.equal(reviewV10.receipt.verdict, 'pass');
  assert.equal(reviewV10.receipt.promotionAllowed, true);
  assert.ok(reviewV10.receipt.improvement?.length >= 1);
  const delta = reviewV10.receipt.improvement.find(r => r.metric === 'headHeightToBodyHeight');
  assert.ok(delta.relativeHeadScaleChange >= 0.82 && delta.relativeHeadScaleChange <= 0.90, `expected ~0.86, got ${delta.relativeHeadScaleChange}`);
});

test('routes uncertain poses (profile, occlusion, seated, viewpoint mismatch, low confidence, cluttered background) to manual_review without false verdicts', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'actor-two', { heightCm: 180, proportions: '8 heads tall' });
  const baseImg = makeFigurePng(join(actor.folder, 'base-full.png'), { width: 400, height: 600, headH: 62, headW: 44, shoulderW: 130, bodyH: 496, topMargin: 48 });

  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.0, headWidthToShoulderWidth: 0.34 } },
    ],
  });

  const candidate = makeFigurePng(join(channelDir, 'cand.png'), { width: 400, height: 600, headH: 62, headW: 44, shoulderW: 130, bodyH: 496, topMargin: 48 });

  // 1) Side profile -> manual_review (even if oversized numbers were supplied, never false fail!).
  const profile = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'upper_body', viewpoint: 'profile_left', measurements: { headWidthToShoulderWidth: 0.65 }, confidence: 0.9 }],
  });
  assert.equal(profile.receipt.verdict, 'manual_review');
  assert.equal(profile.receipt.promotionAllowed, false);
  assert.ok(profile.receipt.characters[0].reasons.some(r => r.startsWith('uncertain_viewpoint:')));

  // 2) Upper body with bulky garment / occluded shoulders -> manual_review (not false pass/fail).
  const occluded = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'upper_body', viewpoint: 'front', occlusions: ['bulky_garment'], measurements: { headWidthToShoulderWidth: 0.50 }, confidence: 0.9 }],
  });
  assert.equal(occluded.receipt.verdict, 'manual_review');
  assert.ok(occluded.receipt.characters[0].skippedMetrics.some(s => s.reason === 'shoulders_occluded_or_bulky'));

  // 3) Upper body at three_quarter_front when baseline only has front shoulder ratio -> viewpoint mismatch -> manual_review.
  const viewMismatch = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'upper_body', viewpoint: 'three_quarter_front', measurements: { headWidthToShoulderWidth: 0.48 }, confidence: 0.9 }],
  });
  assert.equal(viewMismatch.receipt.verdict, 'manual_review');
  assert.ok(viewMismatch.receipt.characters[0].reasons.some(r => r.includes('viewpoint_mismatch')));

  // 4) Seated figure in full_body framing skips standing height ratio; without shoulder metric -> manual_review.
  const seated = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'full_body', viewpoint: 'front', posture: 'seated', measurements: { headsTall: 6.0 }, confidence: 0.9 }],
  });
  assert.equal(seated.receipt.verdict, 'manual_review');
  assert.ok(seated.receipt.characters[0].skippedMetrics.some(s => s.reason === 'posture_not_upright:seated'));

  // 5) Low confidence -> manual_review.
  const lowConf = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 6.5 }, confidence: 0.45 }],
  });
  assert.equal(lowConf.receipt.verdict, 'manual_review');
  assert.ok(lowConf.receipt.characters[0].reasons.some(r => r.startsWith('low_confidence:')));

  // 6) Cluttered background autoProbe -> manual_review (never fabricates measurements).
  const clutteredImg = makeFigurePng(join(channelDir, 'cluttered.png'), { width: 400, height: 600, cluttered: true });
  const clutteredReview = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: clutteredImg,
    characters: [{ characterId: 'actor-two', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  assert.equal(clutteredReview.receipt.verdict, 'manual_review');
  assert.ok(clutteredReview.receipt.characters[0].reasons.includes('cluttered_background'));

  // 7) Close-up face-only shot -> not_applicable (overall pass, does not block).
  const closeUp = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: candidate,
    characters: [{ characterId: 'actor-two', framing: 'close_up', viewpoint: 'front' }],
  });
  assert.equal(closeUp.receipt.verdict, 'pass');
  assert.equal(closeUp.receipt.characters[0].status, 'not_applicable');

  // 8) Manual resolution approves the cluttered manual_review for that exact SHA-256.
  const resolved = manageCharacterProportion({
    action: 'resolve_manual',
    channelDir,
    imagePath: clutteredImg,
    imageSha256: clutteredReview.receipt.imageSha256,
    decision: 'approve',
    reviewer: 'art-director',
    rationale: 'Visually verified head height against torso and ground plane despite busy street background.',
  });
  assert.equal(resolved.receipt.promotionAllowed, true);
  assert.equal(resolved.receipt.manualResolution.decision, 'approve');
});

test('upper_body compares headWidthToShoulderWidth at comparable frontal viewpoint without fabricating headsTall', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'actor-upper', { heightCm: 185, proportions: '8.5 heads tall' });
  const baseImg = makeFigurePng(join(actor.folder, 'base-full.png'), { width: 400, height: 600, headH: 58, headW: 42, shoulderW: 124, bodyH: 493, topMargin: 48 });

  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.5, headWidthToShoulderWidth: 0.34 } },
    ],
  });

  const mcuGood = makeFigurePng(join(channelDir, 'mcu-good.png'), { width: 400, height: 400 });
  const good = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: mcuGood,
    characters: [{
      characterId: 'actor-upper',
      framing: 'upper_body',
      viewpoint: 'front',
      landmarks: { coordinateSpace: 'normalized', headBox: [0.415, 0.10, 0.17, 0.24], shoulderSpan: { leftX: 0.25, rightX: 0.75, y: 0.40 } },
      confidence: 0.92,
    }],
  });
  assert.equal(good.receipt.verdict, 'pass');
  assert.equal(good.receipt.characters[0].comparisons.length, 1);
  assert.equal(good.receipt.characters[0].comparisons[0].metric, 'headWidthToShoulderWidth');
  assert.ok(good.receipt.characters[0].skippedMetrics.some(s => s.metric === 'headHeightToBodyHeight'));

  const mcuBigHead = makeFigurePng(join(channelDir, 'mcu-big-head.png'), { width: 400, height: 400 });
  const bad = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: mcuBigHead,
    characters: [{
      characterId: 'actor-upper',
      framing: 'upper_body',
      viewpoint: 'front',
      landmarks: { coordinateSpace: 'normalized', headBox: [0.40, 0.10, 0.20, 0.28], shoulderSpan: { leftX: 0.25, rightX: 0.75, y: 0.42 } },
      confidence: 0.92,
    }],
  });
  assert.equal(bad.receipt.verdict, 'fail');
  assert.equal(bad.receipt.characters[0].comparisons[0].direction, 'oversized_head');
  assert.ok(bad.receipt.characters[0].recommendedCorrection.correctionFactor < 0.88);
});

test('plan_outfit_preview wires proportion baseline, face, body build and garment references together', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'actor-wardrobe', { heightCm: 190, proportions: '8.82 heads tall' });
  const baseImg = makeFigurePng(join(actor.folder, 'base-full.png'), { width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const garment = makeFigurePng(join(channelDir, 'garment-vest.png'), { width: 256, height: 256 });

  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });

  const plan = manageCharacterProportion({
    action: 'plan_outfit_preview',
    identityPath: actor.identityPath,
    outfitName: 'White Shirt Vest',
    outfitDescription: 'Crisp white dress shirt under a fitted charcoal tailored vest',
    framing: 'full_body',
    viewpoint: 'front',
    garmentReferences: [garment],
  });
  assert.equal(plan.baselineVersion, 'v1');
  assert.deepEqual(plan.inputRoles.map(r => r.role), ['proportion_baseline', 'face', 'body_build', 'garment']);
  assert.match(plan.prompt, /190 cm tall/);
  assert.match(plan.prompt, /8\.82 heads tall/);
  assert.match(plan.prompt, /White Shirt Vest/);
});

test('multi-character shot flags only the out-of-spec person and plans correction targeting only them', (t) => {
  const { channelDir } = makeWorkspace(t);
  const a = makeCharacter(channelDir, 'char-a', { heightCm: 190, proportions: '8.82 heads tall' });
  const b = makeCharacter(channelDir, 'char-b', { heightCm: 168, proportions: '7.5 heads tall' });
  const baseA = makeFigurePng(join(a.folder, 'base-a.png'), { width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const baseB = makeFigurePng(join(b.folder, 'base-b.png'), { width: 400, height: 600, headH: 64, headW: 44, shoulderW: 112, bodyH: 480, topMargin: 56 });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: a.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseA, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: b.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseB, showsFaceAndBody: true, measurements: { headsTall: 7.5, headWidthToShoulderWidth: 0.39 } }],
  });
  const groupImg = makeFigurePng(join(channelDir, 'group-shot.png'), { width: 640, height: 360 });
  const review = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: groupImg,
    source: 'shot_image',
    characters: [
      { characterId: 'char-a', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 8.75, headWidthToShoulderWidth: 0.34 }, confidence: 0.92 },
      { characterId: 'char-b', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 6.2, headWidthToShoulderWidth: 0.48 }, confidence: 0.92 },
    ],
  });
  assert.equal(review.receipt.verdict, 'fail');
  assert.equal(review.receipt.characters[0].status, 'pass');
  assert.equal(review.receipt.characters[1].status, 'fail');
  const fix = manageCharacterProportion({ action: 'plan_correction', channelDir, imagePath: groupImg });
  assert.deepEqual(fix.targetCharacters, ['char-b']);
  assert.doesNotMatch(fix.prompt, /For char-a:/);
  assert.match(fix.prompt, /For char-b:/);
});

test('shot_image reuses approved proportion baseline, supports fixProportion edit, and video_plan/flow_session block unreviewed or out-of-spec images (including Google Flow external images and costume sheets)', async (t) => {
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  const { root, channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'hero', { heightCm: 190, proportions: '8.82 heads tall' });
  const episodeDir = join(channelDir, 'episodes', 'ep-prop');
  const boardDir = join(episodeDir, 'storyboard');
  mkdirSync(join(boardDir, 'images'), { recursive: true });
  modelSettings.snapshotSettings(root, episodeDir);
  offline(boardDir);

  // Use distinct image bytes for external start, costume sheet, and corrected opening (no accidental SHA sharing).
  const externalStart = makeFigurePng(join(boardDir, 'images', 's0001-flow-v8.png'), {
    width: 400, height: 600, bg: '0xdcdcdc', headH: 65, headW: 49, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  const costumeImg = makeFigurePng(join(boardDir, 'images', 'vest-costume.png'), {
    width: 400, height: 600, bg: '0xd4d4d4', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });

  writeFileSync(join(boardDir, 'cast.json'), JSON.stringify({
    characters: [{ id: 'hero', source: '../../../assets/characters/hero/identity.md' }],
  }));

  const scenesContent = `
window.FORMAT = 'shorts-9x16';
window.STORY = { version: 'story-v2', language: 'en' };
window.STRUCTURE = {
  sequences: [{ id: 'seq1', title: 'Seq 1', scenes: [1] }],
  scenes: [{ no: 1, title: 'Hall', summary: 'Hero walks in.', shots: ['s0001'], render: { mode: 'generated_video' } }],
};
window.SB_DOC = {
  characters: [{
    id: 'hero',
    name: 'Character A',
    panels: {
      face: '../../../assets/characters/hero/hero-face-v1.png',
      front: '../../../assets/characters/hero/hero-front-v1.png',
      back: '../../../assets/characters/hero/hero-back-v1.png',
    },
    character: ${JSON.stringify(JSON.parse(readFileSync(actor.identityPath, 'utf8').match(/```json\s*\n([\s\S]*?)```/)[1]).character)},
  }],
  locations: [{ id: 'hall', name: 'Hall', imageUrl: 'images/s0001-flow-v8.png', panels: { front: 'images/s0001-flow-v8.png' } }],
  props: [{ id: 'white-vest', name: 'White Shirt Vest', kind: 'costume', wearerId: 'hero', imageUrl: 'images/vest-costume.png' }],
};
window.SCENES = [{
  id: 's0001',
  scene: 1,
  type: 'dialogue',
  duration: 4,
  summary: 'Hero stands in the hall.',
  referenceImage: 'images/s0001-flow-v8.png',
  shot: {
    size: 'fs',
    angle: 'eye',
    render: { mode: 'generated_video' },
    cameraWork: { technique: 'camera.static', reason: 'Hold full figure' },
    videoDesign: { before: 'Hero stands upright in the hall.', action: 'Hero steps forward.', after: 'Hero stops.' },
  },
  visual: {
    character: ['hero'],
    locationId: 'hall',
    props: ['white-vest'],
    worn: { hero: 'white-vest' },
    camera: { view: { subject: 'hero', subjectId: 'hero', subjectType: 'person', crop: 'head to toe full figure', mode: 'front', reason: 'Show full build' } },
    frames: { mode: 'reference', start: 'images/s0001-flow-v8.png' },
    bg: 'images/s0001-flow-v8.png',
  },
  narration: [],
}];
`;
  const scenesFile = join(boardDir, 'scenes.js');
  writeFileSync(scenesFile, scenesContent);
  reviewedFixture(episodeDir);

  // Legacy compatibility: BEFORE registering proportion-references.json, gate is ready and shot_image does not attach a proportion ref.
  const win = {
    SCENES: [{
      id: 's0001',
      visual: {
        character: ['hero'],
        props: ['white-vest'],
        worn: { hero: 'white-vest' },
        frames: { start: 'images/s0001-flow-v8.png' },
      },
      shot: { size: 'fs' },
      referenceImage: 'images/s0001-flow-v8.png',
    }],
    SB_DOC: {
      characters: [{ id: 'hero' }],
      props: [{ id: 'white-vest', kind: 'costume', wearerId: 'hero', imageUrl: 'images/vest-costume.png' }],
    },
  };
  assert.equal(evaluateBoardProportionGate(episodeDir, win, ['s0001']).status, 'ready');

  // Now register approved proportion baseline v1 for hero.
  const baseImg = makeFigurePng(join(actor.folder, 'approved-full-v1.png'), {
    width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });

  // Flow sheetInventory picks up the registered proportion baseline reference automatically.
  const inv = sheetInventory(localSources(episodeDir), { SB_DOC: {} });
  assert.ok(inv.pictures.some(p => p.owner === 'hero' && p.slot === 'hero.proportion.full-front'));

  // Gate now blocks unreviewed external Google Flow start image AND unreviewed costume sheet.
  const gateUnreviewed = evaluateBoardProportionGate(episodeDir, win, ['s0001']);
  assert.equal(gateUnreviewed.status, 'blocked');
  assert.ok(gateUnreviewed.issues.some(i => i.code === 'proportion_review_required' && i.role === 'start'));
  assert.ok(gateUnreviewed.issues.some(i => i.code === 'proportion_review_required' && i.role === 'costume:white-vest'));

  // Review costume sheet as pass, and external Google Flow start image (V8) as fail.
  manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: costumeImg,
    source: 'outfit_preview',
    target: { propId: 'white-vest' },
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  const badStartReview = manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: externalStart,
    source: 'google_flow',
    target: { shotId: 's0001', frame: 'start' },
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  assert.equal(badStartReview.receipt.verdict, 'fail');

  // Gate reports proportion_out_of_spec on s0001.
  const gateFail = evaluateBoardProportionGate(episodeDir, win, ['s0001']);
  assert.equal(gateFail.status, 'blocked');
  assert.equal(gateFail.issues.length, 1);
  assert.equal(gateFail.issues[0].code, 'proportion_out_of_spec');

  // shot_image with editExisting:true + fixProportion:true builds proportion-preserving edit using baseline + face panel.
  const fixReq = shotImageRequest({
    path: scenesFile,
    id: 's0001',
    frame: 'start',
    editExisting: true,
    fixProportion: true,
  });
  const fixInputsReal = fixReq.inputs.map(p => realpathSync(p));
  assert.ok(fixInputsReal.includes(realpathSync(externalStart)));
  assert.ok(fixInputsReal.includes(realpathSync(baseImg)));
  assert.ok(fixInputsReal.includes(realpathSync(actor.face)));
  assert.match(fixReq.prompt, /correct character head-to-body proportions ONLY/);
  assert.match(fixReq.prompt, /Preserve exact facial identity, hair, outfit\/garment cut/);

  // shot_image normal generation also attaches the approved proportion baseline reference and prompt guidance.
  const genReq = shotImageRequest({
    path: scenesFile,
    id: 's0001',
    frame: 'start',
    prompt: 'Hero stands upright in the hall in white dress shirt and dark vest.',
  });
  assert.ok(genReq.inputs.map(p => realpathSync(p)).includes(realpathSync(baseImg)));
  assert.match(genReq.prompt, /approved proportion baseline \(v1/);

  // video_plan refuses to promote s0001 specifically with proportion_out_of_spec while start image is out of spec.
  await assert.rejects(
    () => planManagedVideo({ episode: episodeDir, sceneNo: 1, requestId: 'req-prop-block', args: { reserveUsd: 0 } }),
    /proportion_out_of_spec/,
  );

  // flow_session diff includes proportion_out_of_spec in blockers.
  const flowStateDir = join(channelDir, '.work', 'google-flow');
  mkdirSync(flowStateDir, { recursive: true });
  writeFileSync(join(flowStateDir, 'session.json'), JSON.stringify({
    version: 1,
    binding: { name: 'test-proj', profileId: 'p1', account: 'a'.repeat(64), project: '11111111-1111-4111-8111-111111111111' },
    assets: {},
    jobs: {},
  }));
  const diffFail = await flowSession({ action: 'diff', episode: episodeDir, sceneNo: 1, mode: 'ingredients', seconds: 4 });
  assert.ok(diffFail.blockers.some(b => b.startsWith('proportion_out_of_spec')), `expected proportion_out_of_spec in ${JSON.stringify(diffFail.blockers)}`);

  // Replace start image with corrected V10 and pass re-review -> gate, video_plan, and flow_session diff all clear proportion blockers!
  const fixedStart = makeFigurePng(join(boardDir, 'images', 's0001-flow-v10.png'), {
    width: 400, height: 600, bg: '0xe2e2e2', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  writeFileSync(scenesFile, scenesContent.replaceAll('s0001-flow-v8.png', 's0001-flow-v10.png').replace("mode: 'first'", "mode: 'reference'"));
  reviewedFixture(episodeDir);
  win.SCENES[0].referenceImage = 'images/s0001-flow-v10.png';
  win.SCENES[0].visual.frames.start = 'images/s0001-flow-v10.png';

  const passReview = manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: fixedStart,
    source: 'google_flow',
    previousImageSha256: badStartReview.receipt.imageSha256,
    target: { shotId: 's0001', frame: 'start' },
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  assert.equal(passReview.receipt.verdict, 'pass');
  assert.equal(evaluateBoardProportionGate(episodeDir, win, ['s0001']).status, 'ready');

  const diffPass = await flowSession({ action: 'diff', episode: episodeDir, sceneNo: 1, mode: 'ingredients', seconds: 4 });
  assert.equal(diffPass.blockers.some(b => b.startsWith('proportion_')), false);

  // Confirm video_plan no longer blocks on proportion once corrected V10 passes review.
  try {
    await planManagedVideo({ episode: episodeDir, sceneNo: 1, requestId: 'req-prop-pass', args: { reserveUsd: 0 } });
  } catch (error) {
    assert.doesNotMatch(String(error?.message ?? error), /proportion_/);
  }

  // MCP tool route check_gate works end-to-end.
  const routeResp = await ROUTES.character_proportion({ action: 'check_gate', channelDir, episodeDir, shotIds: ['s0001'] });
  assert.equal(Boolean(routeResp.isError), false);
  assert.equal(JSON.parse(routeResp.content[0].text).status, 'ready');
});

test('adversarial regressions: P0 resolved inputs, production copies, detail bypass, versioned costumes, symlinks, and scope conflicts', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'hero', { heightCm: 190, proportions: '8.82 heads tall' });
  const baseImg = makeFigurePng(join(actor.folder, 'base-full.png'), {
    width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });

  const episodeDir = join(channelDir, 'episodes', 'ep-adv');
  const boardDir = join(episodeDir, 'storyboard');
  mkdirSync(join(boardDir, 'images'), { recursive: true });

  const passImg = makeFigurePng(join(boardDir, 'images', 'pass-opening.png'), { width: 400, height: 600, bg: '0xd8d8d8', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const failSceneImg = makeFigurePng(join(boardDir, 'images', 'fail-scene-start.png'), { width: 400, height: 600, bg: '0xd0d0d0', headH: 66, headW: 50, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const failRefImg = makeFigurePng(join(boardDir, 'images', 'fail-video-ref.png'), { width: 400, height: 600, bg: '0xc8c8c8', headH: 66, headW: 50, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const costumeV1 = makeFigurePng(join(boardDir, 'images', 'costume-v1.png'), { width: 400, height: 600, bg: '0xdadada', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const costumeV2 = makeFigurePng(join(boardDir, 'images', 'costume-v2.png'), { width: 400, height: 600, bg: '0xc4c4c4', headH: 66, headW: 50, shoulderW: 124, bodyH: 494, topMargin: 48 });

  // Review passImg and costumeV1 as pass; failSceneImg, failRefImg, costumeV2 as fail.
  for (const img of [passImg, costumeV1]) {
    const r = manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: img, characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }] });
    assert.equal(r.receipt.verdict, 'pass');
  }
  for (const img of [failSceneImg, failRefImg, costumeV2]) {
    const r = manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: img, characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }] });
    assert.equal(r.receipt.verdict, 'fail');
  }

  // P0-1: Different scene.frames.start and secondary video reference MUST be caught even when card.referenceImage passed.
  const boardP01 = {
    STRUCTURE: { scenes: [{ no: 1, frames: { start: 'images/fail-scene-start.png' } }] },
    SB_DOC: { characters: [{ id: 'hero' }], props: [] },
    SCENES: [{
      id: 's0001',
      scene: 1,
      referenceImage: 'images/pass-opening.png',
      shot: { size: 'fs' },
      visual: {
        character: ['hero'],
        references: [{ id: 'extra-ref', path: 'images/fail-video-ref.png', role: 'character', use: 'video', character: 'hero' }],
      },
    }],
  };
  const gateP01 = evaluateBoardProportionGate(episodeDir, boardP01, ['s0001']);
  assert.equal(gateP01.status, 'blocked');
  assert.ok(gateP01.issues.some(i => i.role === 'scene_start' && i.code === 'proportion_out_of_spec'));
  assert.ok(gateP01.issues.some(i => i.role === 'reference:extra-ref' && i.code === 'proportion_out_of_spec'));

  // P0-4: Versioned costume prop selecting v2 via appearanceVersion MUST block even when imageUrl points to passing v1.
  const boardP04 = {
    SB_DOC: {
      characters: [{ id: 'hero' }],
      props: [{
        id: 'suit',
        kind: 'costume',
        wearerId: 'hero',
        imageUrl: 'images/costume-v1.png',
        appearanceVersion: 'v2',
        references: [
          { version: 'v1', path: 'images/costume-v1.png' },
          { version: 'v2', path: 'images/costume-v2.png' },
        ],
      }],
    },
    SCENES: [{
      id: 's0001',
      scene: 1,
      referenceImage: 'images/pass-opening.png',
      shot: { size: 'fs' },
      visual: { character: ['hero'], props: ['suit'] },
    }],
  };
  const gateP04 = evaluateBoardProportionGate(episodeDir, boardP04, ['s0001']);
  assert.equal(gateP04.status, 'blocked');
  assert.ok(gateP04.issues.some(i => i.role === 'costume:suit' && i.code === 'proportion_out_of_spec'));

  // P0-2: Production copy under <episode>/.work/retake MUST NOT bypass the gate.
  const retakeDir = join(episodeDir, '.work', 'retake');
  mkdirSync(join(retakeDir, 'storyboard', 'images'), { recursive: true });
  const unreviewedInCopy = makeFigurePng(join(retakeDir, 'storyboard', 'images', 'unreviewed.png'), { width: 400, height: 600, bg: '0xcccccc', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const boardCopy = {
    SB_DOC: { characters: [{ id: 'hero' }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: 'images/unreviewed.png', shot: { size: 'fs' }, visual: { character: ['hero'] } }],
  };
  const gateCopy = evaluateBoardProportionGate(retakeDir, boardCopy, ['s0001']);
  assert.equal(gateCopy.status, 'blocked');
  assert.equal(gateCopy.issues[0].code, 'proportion_review_required');
  assert.ok(existsSync(unreviewedInCopy));

  // P0-3: Cannot clear a prior failed image using detail/close_up framing, and a detail receipt cannot satisfy a bodied shot.
  assert.throws(() => manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: failSceneImg,
    characters: [{ characterId: 'hero', framing: 'detail' }],
  }), /proportion_review_downgrade_refused/);

  const detailOnlyImg = makeFigurePng(join(boardDir, 'images', 'detail-trick.png'), { width: 400, height: 600, bg: '0xc0c0c0', headH: 65, headW: 49, shoulderW: 124, bodyH: 494, topMargin: 48 });
  manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: detailOnlyImg,
    characters: [{ characterId: 'hero', framing: 'detail' }],
  });
  const boardDetailTrick = {
    SB_DOC: { characters: [{ id: 'hero' }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: 'images/detail-trick.png', shot: { size: 'fs' }, visual: { character: ['hero'] } }],
  };
  const gateDetailTrick = evaluateBoardProportionGate(episodeDir, boardDetailTrick, ['s0001']);
  assert.equal(gateDetailTrick.status, 'blocked');
  assert.equal(gateDetailTrick.issues[0].code, 'proportion_review_stale');

  // P1-7: Symlinked unreviewed image MUST NOT escape the gate.
  const targetUnrev = makeFigurePng(join(boardDir, 'images', 'real-unrev.png'), { width: 400, height: 600, bg: '0xbababa', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  symlinkSync(targetUnrev, join(boardDir, 'images', 'link-unrev.png'));
  const boardSymlink = {
    SB_DOC: { characters: [{ id: 'hero' }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: 'images/link-unrev.png', shot: { size: 'fs' }, visual: { character: ['hero'] } }],
  };
  assert.equal(evaluateBoardProportionGate(episodeDir, boardSymlink, ['s0001']).status, 'blocked');

  // P1-6: Newer channel-level fail MUST override an older episode-level pass for the same bytes.
  const conflictImg = makeFigurePng(join(boardDir, 'images', 'conflict.png'), { width: 400, height: 600, bg: '0xb2b2b2', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir,
    imagePath: conflictImg,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 8.82 }, confidence: 0.9 }],
  });
  manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: conflictImg,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 6.5 }, confidence: 0.9 }],
  });
  const boardConflict = {
    SB_DOC: { characters: [{ id: 'hero' }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: 'images/conflict.png', shot: { size: 'fs' }, visual: { character: ['hero'] } }],
  };
  const gateConflict = evaluateBoardProportionGate(episodeDir, boardConflict, ['s0001']);
  assert.equal(gateConflict.status, 'blocked');
  assert.equal(gateConflict.issues[0].code, 'proportion_out_of_spec');
});

test('adversarial regressions: P1/P2 uncertainty gating, framing-specific baseline lookup, interior clutter, guide framing/visibility, float boundary, legacy advisory, nested panels & transactional registration', (t) => {
  const { channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'actor-prec', { heightCm: 180, proportions: '8 heads tall' });
  const baseFull = makeFigurePng(join(actor.folder, 'base-full.png'), { width: 400, height: 600, headH: 62, headW: 44, shoulderW: 130, bodyH: 496, topMargin: 48 });
  const baseUpper = makeFigurePng(join(actor.folder, 'base-upper.png'), { width: 400, height: 400, bg: '0xd6d6d6', headH: 88, headW: 80, shoulderW: 178, bodyH: 340, topMargin: 28 });

  // P2-1: Reject low-confidence baseline measurement (0.05).
  assert.throws(() => manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseFull, showsFaceAndBody: true, measurements: { headsTall: 8.0 }, confidence: 0.05 }],
  }), /proportion_baseline_low_confidence/);

  // P2-6: Failed second reference cleans up copied first reference so retry does not hit proportion_reference_conflict.
  const extFirst = makeFigurePng(join(channelDir, 'ext-first.png'), { width: 400, height: 600, bg: '0xd2d2d2', headH: 62, headW: 44, shoulderW: 130, bodyH: 496, topMargin: 48 });
  assert.throws(() => manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    version: 'v1',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: extFirst, showsFaceAndBody: true, measurements: { headsTall: 8.0 } },
      { id: 'bad-upper', framing: 'upper_body', viewpoint: 'front', file: baseUpper, showsFaceAndBody: true, measurements: { headsTall: 8.0 } },
    ],
  }), /proportion_upper_body_metric_required/);
  assert.equal(existsSync(join(actor.folder, 'proportion-refs', 'v1-full-front.png')), false);

  // Register v1 with distinct full_body shoulder ratio (0.34) vs upper_body shoulder ratio (0.45).
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    version: 'v1',
    references: [
      { id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseFull, showsFaceAndBody: true, measurements: { headsTall: 8.0, headWidthToShoulderWidth: 0.34 } },
      { id: 'upper-front', framing: 'upper_body', viewpoint: 'front', file: baseUpper, showsFaceAndBody: true, measurements: { headWidthToShoulderWidth: 0.45 } },
    ],
  });

  const cand = makeFigurePng(join(channelDir, 'cand-prec.png'), { width: 400, height: 600, bg: '0xcecece', headH: 62, headW: 44, shoulderW: 130, bodyH: 496, topMargin: 48 });

  // P1-2: upper_body candidate measuring 0.45 MUST compare against upper-front (0.45) and PASS, not full-front (0.34)!
  const upperMatch = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: cand,
    characters: [{ characterId: 'actor-prec', framing: 'upper_body', viewpoint: 'front', measurements: { headWidthToShoulderWidth: 0.45 }, confidence: 0.9 }],
  });
  assert.equal(upperMatch.receipt.verdict, 'pass');
  assert.equal(upperMatch.receipt.characters[0].comparisons[0].referenceId, 'upper-front');

  // P1-1: Mixed uncertainty cases MUST route to manual_review even when shoulder measurements are present!
  for (const [label, obs] of [
    ['seated+shoulders', { framing: 'full_body', viewpoint: 'front', posture: 'seated', measurements: { headWidthToShoulderWidth: 0.34 }, confidence: 0.9 }],
    ['bent+oversized', { framing: 'full_body', viewpoint: 'front', posture: 'bent', measurements: { headWidthToShoulderWidth: 0.55 }, confidence: 0.9 }],
    ['occluded_legs+shoulders', { framing: 'full_body', viewpoint: 'front', occlusions: ['feet_or_legs'], measurements: { headWidthToShoulderWidth: 0.34 }, confidence: 0.9 }],
    ['three_quarter_vs_front_only', { framing: 'full_body', viewpoint: 'three_quarter_front', measurements: { headsTall: 8.0, headWidthToShoulderWidth: 0.34 }, confidence: 0.9 }],
    ['full_body_shoulders_only', { framing: 'full_body', viewpoint: 'front', measurements: { headWidthToShoulderWidth: 0.34 }, confidence: 0.9 }],
  ]) {
    const r = manageCharacterProportion({ action: 'review', channelDir, imagePath: cand, characters: [{ characterId: 'actor-prec', ...obs }] });
    assert.equal(r.receipt.verdict, 'manual_review', `${label} should route to manual_review`);
  }

  // P1-8: Interior disconnected clutter MUST trigger uncertainty in autoProbe instead of false fail.
  const interiorClutter = join(channelDir, 'interior-clutter.png');
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0xdddddd:s=400x600:d=1',
    '-vf', [
      'drawbox=x=179:y=48:w=42:h=56:color=0x3a2e28:t=fill',
      'drawbox=x=190:y=104:w=20:h=14:color=0x3a2e28:t=fill',
      'drawbox=x=138:y=118:w=124:h=180:color=0x2c3e50:t=fill',
      'drawbox=x=162:y=298:w=76:h=244:color=0x1e272e:t=fill',
      // Two disconnected interior objects flanking the shoulders.
      'drawbox=x=30:y=140:w=50:h=60:color=0x222222:t=fill',
      'drawbox=x=320:y=140:w=50:h=60:color=0x222222:t=fill',
    ].join(','),
    '-frames:v', '1', interiorClutter,
  ], { timeout: 15_000, stdio: 'pipe' });
  const probeClutter = probeSilhouetteProportion(interiorClutter);
  assert.equal(probeClutter.usable, false);
  assert.ok(probeClutter.uncertaintyReasons.includes('interior_clutter'));

  // P2-4: Disjoint landmarks & contradictory reciprocals throw; exact 8% boundary (0.135 vs 0.125) passes; +25% head uses ~20% reduction!
  assert.throws(() => manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: cand,
    characters: [{
      characterId: 'actor-prec',
      framing: 'full_body',
      viewpoint: 'front',
      landmarks: { coordinateSpace: 'normalized', headBox: [0.05, 0.05, 0.1, 0.1], bodyBox: [0.5, 0.1, 0.2, 0.8] },
      confidence: 0.9,
    }],
  }), /proportion_landmark_invalid/);

  assert.throws(() => manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: cand,
    characters: [{
      characterId: 'actor-prec',
      framing: 'full_body',
      viewpoint: 'front',
      measurements: { headsTall: 5.0, headHeightToBodyHeight: 0.125 },
      confidence: 0.9,
    }],
  }), /proportion_measurement_contradiction/);

  const boundaryImg = makeFigurePng(join(channelDir, 'boundary.png'), { width: 400, height: 600, bg: '0xc9c9c9' });
  const boundary = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: boundaryImg,
    characters: [{ characterId: 'actor-prec', framing: 'full_body', viewpoint: 'front', measurements: { headHeightToBodyHeight: 0.135 }, confidence: 0.9 }],
  });
  assert.equal(boundary.receipt.verdict, 'pass');

  const big25Img = makeFigurePng(join(channelDir, 'big25.png'), { width: 400, height: 600, bg: '0xc7c7c7' });
  const big25 = manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: big25Img,
    characters: [{ characterId: 'actor-prec', framing: 'full_body', viewpoint: 'front', measurements: { headHeightToBodyHeight: 0.15625 }, confidence: 0.9 }],
  });
  assert.equal(big25.receipt.verdict, 'fail');
  assert.equal(big25.receipt.characters[0].recommendedCorrection.adjustmentPercent, 20);
  assert.match(big25.receipt.characters[0].recommendedCorrection.instruction, /~20% reduce/);

  // P2-3: After replacing baseline with v2, plan_correction against stale v1 review is refused!
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    version: 'v2',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseFull, showsFaceAndBody: true, measurements: { headsTall: 6.4 } }],
  });
  assert.throws(() => manageCharacterProportion({
    action: 'plan_correction',
    channelDir,
    imagePath: big25Img,
  }), /proportion_review_stale/);

  // P1-4: Guide-specific framing & visibility (CU opening + FS guide + empty guide).
  const epGuide = join(channelDir, 'episodes', 'ep-guides');
  mkdirSync(join(epGuide, 'storyboard', 'images'), { recursive: true });
  const cuImg = makeFigurePng(join(epGuide, 'storyboard', 'images', 'cu.png'), { width: 400, height: 400, bg: '0xc5c5c5' });
  const fsGuideImg = makeFigurePng(join(epGuide, 'storyboard', 'images', 'fs-guide.png'), { width: 400, height: 600, bg: '0xc3c3c3' });
  const emptyGuideImg = makeFigurePng(join(epGuide, 'storyboard', 'images', 'empty-guide.png'), { width: 400, height: 600, bg: '0xc1c1c1' });
  const boardGuides = {
    SB_DOC: { characters: [{ id: 'actor-prec' }] },
    SCENES: [{
      id: 's0001',
      scene: 1,
      referenceImage: 'images/cu.png',
      shot: { size: 'cu' },
      visual: {
        character: ['actor-prec'],
        guideFrames: [
          { path: 'images/fs-guide.png', framing: { size: 'fs' }, visibleSubjects: ['actor-prec'] },
          { path: 'images/empty-guide.png', framing: { size: 'fs' }, visibleSubjects: [] },
        ],
      },
    }],
  };
  const gateGuides = evaluateBoardProportionGate(epGuide, boardGuides, ['s0001']);
  assert.equal(gateGuides.status, 'blocked');
  assert.equal(gateGuides.issues.length, 1);
  assert.equal(gateGuides.issues[0].role, 'guide-1');
  assert.ok(existsSync(cuImg) && existsSync(fsGuideImg) && existsSync(emptyGuideImg));

  // A wide shot starts empty and cuts to a face. The provider repeats the same guides by path.
  const empty = 'images/empty-guide.png';
  const entry = {
    SB_DOC: boardGuides.SB_DOC,
    STRUCTURE: { scenes: [{ no: 1, frames: { start: empty } }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: empty, shot: { size: 'wide' },
      visual: { character: ['actor-prec'], frames: { start: empty, end: 'images/cu.png' },
        guideFrames: [boardGuides.SCENES[0].visual.guideFrames[1],
          { path: 'images/cu.png', framing: { size: 'cu' }, visibleSubjects: ['actor-prec'] }] } }],
  };
  const wires = [
    { path: emptyGuideImg, role: 'start', shotId: 's0001' },
    { path: emptyGuideImg, role: 'reference' },
    { path: cuImg, role: 'reference', shotId: 's0001' },
  ];
  const entering = inputs => evaluateBoardProportionGate(epGuide, entry, ['s0001'], inputs);
  assert.equal(entering(wires).status, 'ready');
  assert.equal(entering([...wires, { path: fsGuideImg, role: 'reference', shotId: 's0001' }]).status, 'blocked');
  assert.equal(entering([{ path: emptyGuideImg, role: 'reference', characterIds: ['actor-prec'] }]).status, 'blocked');

  // P2-5: Legacy character without proportion-references.json stays ready even after running advisory review.
  makeCharacter(channelDir, 'legacy-char', { heightCm: 170, proportions: '7.5 heads tall' });
  const epLegacy = join(channelDir, 'episodes', 'ep-legacy');
  mkdirSync(join(epLegacy, 'storyboard', 'images'), { recursive: true });
  const legacyImg = makeFigurePng(join(epLegacy, 'storyboard', 'images', 'legacy-start.png'), { width: 400, height: 600, bg: '0xbebebe' });
  const legacyReview = manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir: epLegacy,
    imagePath: legacyImg,
    characters: [{ characterId: 'legacy-char', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 7.5 }, confidence: 0.9 }],
  });
  assert.equal(legacyReview.receipt.verdict, 'manual_review');
  const boardLegacy = {
    SB_DOC: { characters: [{ id: 'legacy-char' }] },
    SCENES: [{ id: 's0001', scene: 1, referenceImage: 'images/legacy-start.png', shot: { size: 'fs' }, visual: { character: ['legacy-char'] } }],
  };
  assert.equal(evaluateBoardProportionGate(epLegacy, boardLegacy, ['s0001']).status, 'ready');
});

test('adversarial regressions: Flow driver receives ZERO upload/draft/generate calls when blocked, and sheet sync rejects failed costume previews', async (t) => {
  const { root, channelDir } = makeWorkspace(t);
  const actor = makeCharacter(channelDir, 'hero', { heightCm: 190, proportions: '8.82 heads tall' });
  const baseImg = makeFigurePng(join(actor.folder, 'base-full.png'), {
    width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48,
  });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: actor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: baseImg, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });

  const episodeDir = join(channelDir, 'episodes', 'ep-flow-zero');
  const boardDir = join(episodeDir, 'storyboard');
  mkdirSync(join(boardDir, 'images'), { recursive: true });
  modelSettings.snapshotSettings(root, episodeDir);
  offline(boardDir);

  const badStart = makeFigurePng(join(boardDir, 'images', 's0001-bad.png'), { width: 400, height: 600, bg: '0xd1d1d1', headH: 66, headW: 50, shoulderW: 124, bodyH: 494, topMargin: 48 });
  const badCostume = makeFigurePng(join(boardDir, 'images', 'bad-costume.png'), { width: 400, height: 600, bg: '0xc2c2c2', headH: 66, headW: 50, shoulderW: 124, bodyH: 494, topMargin: 48 });
  for (const f of [badStart, badCostume]) {
    const r = manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: f, characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }] });
    assert.equal(r.receipt.verdict, 'fail');
  }

  writeFileSync(join(boardDir, 'cast.json'), JSON.stringify({ characters: [{ id: 'hero', source: '../../../assets/characters/hero/identity.md' }] }));
  writeFileSync(join(boardDir, 'scenes.js'), `
window.FORMAT = 'shorts-9x16';
window.STORY = { version: 'story-v2', language: 'en' };
window.STRUCTURE = {
  sequences: [{ id: 'seq1', title: 'Seq', scenes: [1] }],
  scenes: [{ no: 1, title: 'Hall', summary: 'Hero stands.', shots: ['s0001'], render: { mode: 'generated_video' } }],
};
window.SB_DOC = {
  characters: [{ id: 'hero', name: 'Hero', panels: { face: '../../../assets/characters/hero/hero-face-v1.png', front: '../../../assets/characters/hero/hero-front-v1.png', back: '../../../assets/characters/hero/hero-back-v1.png' } }],
  props: [{ id: 'bad-vest', name: 'Bad Vest', kind: 'costume', wearerId: 'hero', imageUrl: 'images/bad-costume.png' }],
};
window.SCENES = [{
  id: 's0001', scene: 1, type: 'dialogue', duration: 4, summary: 'Hero stands.',
  referenceImage: 'images/s0001-bad.png',
  shot: { size: 'fs', angle: 'eye', render: { mode: 'generated_video' }, cameraWork: { technique: 'camera.static', reason: 'Hold' }, videoDesign: { before: 'Hero stands.', action: 'Hero steps.', after: 'Hero stops.' } },
  visual: { character: ['hero'], props: ['bad-vest'], worn: { hero: 'bad-vest' }, frames: { mode: 'reference', start: 'images/s0001-bad.png' } },
  narration: [],
}];
`);
  reviewedFixture(episodeDir);

  const flowDir = join(channelDir, '.work', 'google-flow');
  mkdirSync(flowDir, { recursive: true });
  writeFileSync(join(flowDir, 'session.json'), JSON.stringify({
    version: 1,
    binding: { name: 'proj', profileId: 'p1', account: 'a'.repeat(64), project: '11111111-1111-4111-8111-111111111111' },
    assets: {},
    jobs: {},
  }));

  let driverCalls = 0;
  const mockDriver = async () => { driverCalls++; throw new Error('driver_should_not_be_called'); };

  // P1-5: flow_session sheets excludes failed costume preview and records proportion_out_of_spec issue.
  const sheets = await flowSession({ action: 'sheets', episode: episodeDir }, mockDriver);
  assert.ok(sheets.issues.some(i => i.owner === 'bad-vest' && i.problem === 'proportion_out_of_spec'));
  assert.equal(sheets.items.some(i => i.sha256 === sha(badCostume)), false);

  // Attempting sheet sync with the failed costume digest fails with zero driver calls!
  await assert.rejects(
    () => flowSession({ action: 'sync', episode: episodeDir, spaceId: 1, manifest: sheets.manifest, rights: true, sheets: true, images: [sha(badCostume)] }, mockDriver),
    /flow_asset_scope/,
  );

  // Attempting shot sync, draft, and batch against failed opening all fail with ZERO driver calls!
  const diff = await flowSession({ action: 'diff', episode: episodeDir, sceneNo: 1, mode: 'ingredients', seconds: 4 }, mockDriver);
  assert.ok(diff.blockers.some(b => b.startsWith('proportion_out_of_spec')));

  await assert.rejects(
    () => flowSession({ action: 'sync', episode: episodeDir, spaceId: 1, sceneNo: 1, mode: 'ingredients', seconds: 4, manifest: diff.manifest, rights: true, images: [sha(badStart)] }, mockDriver),
    /proportion_out_of_spec/,
  );
  await assert.rejects(
    () => flowSession({ action: 'draft', episode: episodeDir, spaceId: 1, requestId: 'flow-blocked-1', sceneNo: 1, mode: 'ingredients', seconds: 4, manifest: diff.manifest, rights: true, compositionGuide: true }, mockDriver),
    /proportion_out_of_spec/,
  );
  await assert.rejects(
    () => flowSession({
      action: 'batch',
      episode: episodeDir,
      spaceId: 1,
      rights: true,
      maxTotalCredits: 100,
      confirmCharge: true,
      confirmDirect: true,
      entries: [{ sceneNo: 1, mode: 'ingredients', seconds: 4, requestId: 'flow-batch-1', manifest: diff.manifest, compositionGuide: true, maxCredits: 50 }],
    }, mockDriver),
    /flow_batch_manifest/,
  );
  assert.equal(driverCalls, 0);

  // P2-7: Nested face panel directory (panels/face-v1.png) still resolves character root and reuses approved proportion baseline in shot_image.
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  const nestedActor = makeCharacter(channelDir, 'nested-hero', { heightCm: 190, proportions: '8.82 heads tall' });
  mkdirSync(join(nestedActor.folder, 'panels'), { recursive: true });
  const nestedFace = makeFigurePng(join(nestedActor.folder, 'panels', 'face-v1.png'), { width: 256, height: 256, headH: 140, headW: 110, bodyH: 180, topMargin: 40 });
  writeFileSync(join(nestedActor.folder, 'panels.json'), JSON.stringify({
    schemaVersion: 1,
    panels: {
      face: { file: 'panels/face-v1.png', purpose: 'character_reference', view: 'face', sha256: sha(nestedFace), framing: { status: 'not_reviewed' } },
      front: { file: 'nested-hero-front-v1.png', purpose: 'character_reference', view: 'front', wardrobe: 'fitting', sha256: sha(nestedActor.front), framing: { status: 'not_reviewed' } },
      back: { file: 'nested-hero-back-v1.png', purpose: 'character_reference', view: 'back', wardrobe: 'fitting', sha256: sha(nestedActor.back), framing: { status: 'not_reviewed' } },
    },
  }, null, 2));
  const nestedBase = makeFigurePng(join(nestedActor.folder, 'approved-nested.png'), { width: 400, height: 600, headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  manageCharacterProportion({
    action: 'register_baseline',
    identityPath: nestedActor.identityPath,
    approvedBy: 'lead',
    references: [{ id: 'full-front', framing: 'full_body', viewpoint: 'front', file: nestedBase, showsFaceAndBody: true, measurements: { headsTall: 8.82, headWidthToShoulderWidth: 0.34 } }],
  });
  const nestedEp = join(channelDir, 'episodes', 'ep-nested');
  const nestedBoardDir = join(nestedEp, 'storyboard');
  mkdirSync(join(nestedBoardDir, 'images'), { recursive: true });
  modelSettings.snapshotSettings(root, nestedEp);
  offline(nestedBoardDir);
  const nestedPlace = makeFigurePng(join(nestedBoardDir, 'images', 'room.png'), { width: 400, height: 600, bg: '0xaaaaaa' });
  writeFileSync(join(nestedBoardDir, 'scenes.js'), `
window.FORMAT = 'shorts-9x16';
window.STORY = { version: 'story-v2', language: 'en' };
window.STRUCTURE = { sequences: [{ id: 'q1', title: 'Q', scenes: [1] }], scenes: [{ no: 1, title: 'Room', summary: 'Nested stands.', shots: ['s0001'], render: { mode: 'generated_video' } }] };
window.SB_DOC = {
  characters: [{ id: 'nested-hero', name: 'Nested', panels: { face: '../../../assets/characters/nested-hero/panels/face-v1.png', front: '../../../assets/characters/nested-hero/nested-hero-front-v1.png', back: '../../../assets/characters/nested-hero/nested-hero-back-v1.png' } }],
  locations: [{ id: 'room', name: 'Room', imageUrl: 'images/room.png', panels: { front: 'images/room.png' } }],
  props: [],
};
window.SCENES = [{
  id: 's0001', scene: 1, type: 'dialogue', duration: 4, summary: 'Nested stands.',
  shot: { size: 'fs', angle: 'eye', render: { mode: 'generated_video' }, cameraWork: { technique: 'camera.static', reason: 'Hold' }, videoDesign: { before: 'Nested stands.', action: 'Nested nods.', after: 'Nested holds.' } },
  visual: { character: ['nested-hero'], locationId: 'room', camera: { view: { subject: 'nested-hero', subjectId: 'nested-hero', subjectType: 'person', crop: 'head to toe full figure', mode: 'front', reason: 'Full build' } }, frames: { mode: 'reference' } },
  narration: [],
}];
`);
  reviewedFixture(nestedEp);
  assert.ok(existsSync(nestedPlace));
  const nestedReq = shotImageRequest({ path: join(nestedBoardDir, 'scenes.js'), id: 's0001', frame: 'start', prompt: 'Nested stands upright in the room.' });
  assert.ok(nestedReq.inputs.map(p => realpathSync(p)).includes(realpathSync(nestedBase)), 'nested face panel must still resolve character root proportion baseline');

  // P1-3: approveVideo and executeVideo both reject when a previously passing shot later gets a failing review.
  const epApprove = join(channelDir, 'episodes', 'ep-approve-gate');
  const approveBoardDir = join(epApprove, 'storyboard');
  mkdirSync(join(approveBoardDir, 'images'), { recursive: true });
  const currentSettings = modelSettings.readSettings(root);
  modelSettings.saveSettings(root, {
    ...currentSettings.config.models,
    video: { engine: 'ltx-api', model: 'ltx-2-5-pro', resolution: '1920x1080' },
  }, { expectedRevision: currentSettings.revision, request: 'Fixture: LTX API for approve/execute gate test' });
  modelSettings.snapshotSettings(root, epApprove);
  offline(approveBoardDir);
  const startPic = makeFigurePng(join(approveBoardDir, 'images', 's0001-start.png'), { width: 400, height: 600, bg: '0xbbbbbb', headH: 56, headW: 42, shoulderW: 124, bodyH: 494, topMargin: 48 });
  writeFileSync(join(approveBoardDir, 'cast.json'), JSON.stringify({ characters: [{ id: 'hero', source: '../../../assets/characters/hero/identity.md' }] }));
  writeFileSync(join(approveBoardDir, 'scenes.js'), `
window.FORMAT = 'shorts-9x16';
window.PRODUCTION = { videoAuthorization: { reference: 'Fixture authorization', maxUsd: 10, maxConcurrent: 2 } };
window.STORY = { version: 'story-v2', language: 'en' };
window.STRUCTURE = { sequences: [{ id: 'q1', title: 'Q', scenes: [1] }], scenes: [{ no: 1, title: 'Hall', summary: 'Hero walks.', shots: ['s0001'], render: { mode: 'generated_video' } }] };
window.SB_DOC = {
  characters: [{ id: 'hero', name: 'Hero', panels: { face: '../../../assets/characters/hero/hero-face-v1.png', front: '../../../assets/characters/hero/hero-front-v1.png', back: '../../../assets/characters/hero/hero-back-v1.png' } }],
  locations: [{ id: 'hall', name: 'Hall', imageUrl: 'images/s0001-start.png', panels: { front: 'images/s0001-start.png' } }],
  props: [],
};
window.SCENES = [{
  id: 's0001', scene: 1, type: 'dialogue', duration: 6, summary: 'Hero stands.',
  referenceImage: 'images/s0001-start.png',
  shot: { size: 'fs', angle: 'eye', render: { mode: 'generated_video' }, cameraWork: { technique: 'camera.static', reason: 'Hold' }, videoDesign: { before: 'Hero stands.', action: 'Hero steps forward.', after: 'Hero stops.' } },
  visual: {
    character: ['hero'],
    locationId: 'hall',
    frames: { mode: 'first', start: 'images/s0001-start.png' },
    bg: 'images/s0001-start.png',
  },
  narration: [],
}];
`);
  reviewedFixture(epApprove);
  // First pass review -> planVideo succeeds!
  manageCharacterProportion({
    action: 'review',
    channelDir,
    episodeDir: epApprove,
    imagePath: startPic,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', autoProbe: true }],
  });
  const goodPlan = planVideo({ episode: epApprove, sceneNo: 1, requestId: 'req-approve-gate', args: { durationSeconds: 6 } });
  assert.ok(goodPlan.id);

  // Now record a newer channel-level failing review on the same bytes -> approveVideo MUST refuse!
  manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: startPic,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 6.5 }, confidence: 0.9 }],
  });
  assert.throws(
    () => approveVideo({ episode: epApprove, planIds: [goodPlan.id], request: 'Approve after fail' }),
    /proportion_out_of_spec/,
  );

  // Even if approval existed before the failing review, executeVideo refuses before dispatching!
  let dispatched = 0;
  const fakeDispatch = async () => { dispatched++; return { content: [{ type: 'text', text: 'ok' }] }; };
  // Approve with a fresh passing channel review first, then supersede with a failing review and test executeVideo.
  manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: startPic,
    supersedePriorReview: true,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 8.82 }, confidence: 0.9 }],
  });
  approveVideo({ episode: epApprove, planIds: [goodPlan.id], request: 'Approve while passing' });
  // Now fail again before executeVideo!
  manageCharacterProportion({
    action: 'review',
    channelDir,
    imagePath: startPic,
    characters: [{ characterId: 'hero', framing: 'full_body', viewpoint: 'front', measurements: { headsTall: 6.5 }, confidence: 0.9 }],
  });
  await assert.rejects(
    () => executeVideo({ episode: epApprove, planId: goodPlan.id }, fakeDispatch),
    /proportion_out_of_spec/,
  );
  assert.equal(dispatched, 0);
});
