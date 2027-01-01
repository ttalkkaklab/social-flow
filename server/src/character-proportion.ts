/**
 * Channel-agnostic character proportion baselines, visible-metric comparison,
 * uncertainty-aware manual review routing, proportion-preserving correction
 * planning, outfit preview planning, and video-promotion gates.
 */
import { parseInput } from './tool-define.js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { z } from 'zod';
import { currentPropPicture } from './asset-coverage.js';
import { verifyImageFile } from './image-media.js';
import { approveOutfitFrame, clipResolver, compareOutfit, keepOthers, OUTFIT_ASPECTS, OUTFIT_FRAMES_FILE, outfitCorrection, outfitObservationSchema,
  outfitPriority, outfitPurpose, outfitsForShot, retireOutfitFrame, staleOutfitMessage, visibleWords,
  type CharacterOutfit, type OutfitBoard, type OutfitComparison, type OutfitView } from './outfit-frames.js';
import { atomicJson, routingHash, withinDirectory } from './routing-files.js';
import { evaluateWindowScript } from './scenes-vm.js';

const load = createRequire(import.meta.url);
const FFMPEG = () => process.env.FFMPEG || 'ffmpeg';

export const PROPORTION_MANIFEST_FILE = 'proportion-references.json';
export const PROPORTION_REVIEWS_DIR = '.work/proportion-reviews';

export const FRAMINGS = [
  'full_body',
  'three_quarter_body',
  'upper_body',
  'medium_close_up',
  'outfit_preview',
  'close_up',
  'detail',
] as const;
export type ProportionFraming = (typeof FRAMINGS)[number];

export const BASELINE_FRAMINGS = [
  'full_body',
  'three_quarter_body',
  'upper_body',
  'medium_close_up',
  'outfit_preview',
] as const;
export type BaselineFraming = (typeof BASELINE_FRAMINGS)[number];

export const VIEWPOINTS = [
  'front',
  'three_quarter_front',
  'profile_left',
  'profile_right',
  'rear',
  'top_down',
  'worms_eye',
  'unknown',
] as const;
export type ProportionViewpoint = (typeof VIEWPOINTS)[number];

export const POSTURES = [
  'standing_upright',
  'seated',
  'crouched',
  'bent',
  'reclining',
  'dynamic',
  'unknown',
] as const;
export type ProportionPosture = (typeof POSTURES)[number];

export const OCCLUSIONS = [
  'none',
  'head',
  'crown_or_chin',
  'shoulders',
  'torso',
  'feet_or_legs',
  'foreground_object',
  'other_character',
  'bulky_garment',
  'hair_covering_shoulders',
] as const;
export type ProportionOcclusion = (typeof OCCLUSIONS)[number];

export const PERSPECTIVES = ['normal', 'foreshortened', 'extreme_angle', 'wide_distortion'] as const;
export type ProportionPerspective = (typeof PERSPECTIVES)[number];

export const DEFAULT_TOLERANCES = {
  headHeightToBodyHeight: 0.08,
  headWidthToShoulderWidth: 0.1,
  headHeightToTorsoHeight: 0.1,
  minConfidence: 0.7,
} as const;

const SHA256_RE = /^[a-f0-9]{64}$/;
const VERSION_RE = /^v[1-9]\d*$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FLOAT_EPS = 1e-9;

const boxTuple = z.tuple([
  z.number().finite().min(0),
  z.number().finite().min(0),
  z.number().finite().positive(),
  z.number().finite().positive(),
]);

export const landmarksSchema = z.object({
  coordinateSpace: z.enum(['normalized', 'pixels']).default('normalized'),
  headBox: boxTuple.optional().describe('[x, y, width, height] from crown to chin and cranium/face width'),
  bodyBox: boxTuple.optional().describe('[x, y, width, height] for full standing figure from crown to sole'),
  shoulderSpan: z.object({
    leftX: z.number().finite().min(0),
    rightX: z.number().finite().min(0),
    y: z.number().finite().min(0),
  }).strict().refine(s => s.rightX > s.leftX, 'shoulderSpan.rightX must exceed leftX').optional(),
  torsoBox: boxTuple.optional().describe('[x, y, width, height] from neck/shoulders to waist/hip'),
}).strict();
export type ProportionLandmarks = z.infer<typeof landmarksSchema>;

export const directMetricsSchema = z.object({
  headHeightToBodyHeight: z.number().finite().gt(0.05).lt(0.8).optional(),
  headsTall: z.number().finite().min(1.5).max(12).optional(),
  headWidthToShoulderWidth: z.number().finite().gt(0.1).lt(1.2).optional(),
  shoulderToHeadWidth: z.number().finite().gt(0.8).lt(8).optional(),
  headHeightToTorsoHeight: z.number().finite().gt(0.1).lt(1.5).optional(),
}).strict();
export type DirectProportionMetrics = z.infer<typeof directMetricsSchema>;

export const tolerancesSchema = z.object({
  headHeightToBodyHeight: z.number().finite().min(0.02).max(0.35).optional(),
  headWidthToShoulderWidth: z.number().finite().min(0.02).max(0.35).optional(),
  headHeightToTorsoHeight: z.number().finite().min(0.02).max(0.35).optional(),
  minConfidence: z.number().finite().min(0.3).max(0.99).optional(),
}).strict();
export type ProportionTolerances = {
  headHeightToBodyHeight: number;
  headWidthToShoulderWidth: number;
  headHeightToTorsoHeight: number;
  minConfidence: number;
};

export interface MeasuredMetrics {
  method: 'landmarks' | 'direct' | 'silhouette_probe';
  confidence: number;
  headHeightToBodyHeight?: number;
  headsTall?: number;
  headWidthToShoulderWidth?: number;
  shoulderToHeadWidth?: number;
  headHeightToTorsoHeight?: number;
  landmarks?: ProportionLandmarks;
}

export interface BaselineReference {
  id: string;
  framing: BaselineFraming;
  viewpoint: ProportionViewpoint;
  file: string;
  sha256: string;
  width: number;
  height: number;
  showsFaceAndBody: boolean;
  outfit?: string;
  measurements: MeasuredMetrics;
}

export interface ProportionBaseline {
  version: string;
  status: 'approved' | 'superseded';
  approvedAt: string;
  approvedBy: string;
  identitySha256: string;
  physicalFingerprint?: string;
  baselineFingerprint?: string;
  heightCm: number | null;
  declaredHeadsTall: number | null;
  tolerances: ProportionTolerances;
  note?: string;
  references: BaselineReference[];
}

export interface ProportionManifest {
  schemaVersion: 1;
  characterId: string;
  activeVersion: string | null;
  baselines: ProportionBaseline[];
}

export interface MetricComparison {
  metric: 'headHeightToBodyHeight' | 'headWidthToShoulderWidth' | 'headHeightToTorsoHeight';
  referenceId: string;
  referenceSha256: string;
  baselineValue: number;
  measuredValue: number;
  baselineHeadsTall?: number;
  measuredHeadsTall?: number;
  headScaleVsBaseline: number;
  correctionFactor: number;
  deviationRatio: number;
  deviationPercent: number;
  tolerance: number;
  withinTolerance: boolean;
  direction: 'within_spec' | 'oversized_head' | 'undersized_head';
}

export interface CharacterProportionEvaluation {
  characterId: string;
  status: 'pass' | 'fail' | 'manual_review' | 'not_applicable';
  baselineVersion: string | null;
  baselineIdentitySha256: string | null;
  baselineFingerprint: string | null;
  referenceId: string | null;
  referenceFile: string | null;
  referenceSha256: string | null;
  framing: ProportionFraming;
  viewpoint: ProportionViewpoint;
  posture: ProportionPosture;
  occlusions: ProportionOcclusion[];
  perspective: ProportionPerspective;
  outfit?: string;
  confidence: number;
  method: 'landmarks' | 'direct' | 'silhouette_probe' | 'none';
  comparisons: MetricComparison[];
  skippedMetrics: Array<{ metric: string; reason: string }>;
  reasons: string[];
  /** The clothing and visible build against the approved frame of this outfit. */
  outfitComparison?: OutfitComparison;
  recommendedCorrection?: {
    primaryMetric: MetricComparison['metric'];
    direction: 'oversized_head' | 'undersized_head';
    headScaleVsBaseline: number;
    correctionFactor: number;
    deviationPercent: number;
    adjustmentPercent: number;
    instruction: string;
  };
}

export interface ManualResolution {
  decision: 'approve' | 'reject';
  reviewer: string;
  rationale: string;
  reviewedAt: string;
  imageSha256: string;
}

export interface ProportionReviewHistoryEntry {
  reviewId: string;
  reviewedAt: string;
  source: 'shot_image' | 'outfit_preview' | 'google_flow' | 'external_import';
  verdict: 'pass' | 'fail' | 'manual_review';
  promotionAllowed: boolean;
  manualResolution?: ManualResolution;
}

export interface ProportionReviewReceipt {
  schemaVersion: 1;
  reviewId: string;
  reviewedAt: string;
  source: 'shot_image' | 'outfit_preview' | 'google_flow' | 'external_import';
  imagePath: string;
  imageSha256: string;
  width: number;
  height: number;
  target?: {
    episode?: string;
    shotId?: string;
    frame?: 'start' | 'end' | 'guide';
    guideFrame?: number;
    propId?: string;
    outfitName?: string;
  };
  /** Pictures the reviewer saw attached to an image made outside shot_image. */
  attachments?: ReviewedAttachment[];
  characters: CharacterProportionEvaluation[];
  verdict: 'pass' | 'fail' | 'manual_review';
  promotionAllowed: boolean;
  previousImageSha256?: string;
  improvement?: Array<{
    characterId: string;
    metric: string;
    previousHeadScale: number;
    currentHeadScale: number;
    relativeHeadScaleChange: number;
    previousDeviationPercent: number;
    currentDeviationPercent: number;
  }>;
  manualResolution?: ManualResolution;
  history?: ProportionReviewHistoryEntry[];
}

export interface ReviewedAttachment { file: string; sha256: string; role: string; characterId?: string }

export interface SilhouetteProbeResult {
  usable: boolean;
  confidence: number;
  fullBodyVisible: boolean;
  symmetryScore: number;
  backgroundStdDev: number;
  componentCount: number;
  clutterRatio: number;
  landmarks?: ProportionLandmarks;
  headHeightToBodyHeight?: number;
  headsTall?: number;
  headWidthToShoulderWidth?: number;
  shoulderToHeadWidth?: number;
  uncertaintyReasons: string[];
}

export interface ResolvedVideoPicture {
  path: string;
  role: string;
  shotId?: string;
  characterIds?: string[];
  bodied?: boolean;
  guideFrame?: number;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

function sha256File(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function safeLocalFile(folder: string, relativeOrName: string): string | null {
  if (typeof relativeOrName !== 'string' || !relativeOrName || path.isAbsolute(relativeOrName)) return null;
  const resolved = path.resolve(folder, relativeOrName);
  try {
    const realRoot = realpathSync.native(folder);
    const realTarget = realpathSync.native(resolved);
    if (!withinDirectory(realRoot, realTarget)) return null;
    if (!statSync(realTarget).isFile()) return null;
    return realTarget;
  } catch {
    return null;
  }
}

function withFolderLock<T>(folder: string, name: string, fn: () => T): T {
  mkdirSync(folder, { recursive: true });
  const lockDir = path.join(folder, `.${name}.lock`);
  const deadline = Date.now() + 5000;
  let acquired = false;
  while (!acquired) {
    try {
      mkdirSync(lockDir);
      acquired = true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      try {
        const st = statSync(lockDir);
        if (Date.now() - st.mtimeMs > 30_000) {
          rmSync(lockDir, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error(`proportion_lock_busy: concurrent update in progress for ${path.basename(folder)}`);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try {
    return fn();
  } finally {
    rmSync(lockDir, { recursive: true, force: true });
  }
}

function readCharacterIdentityFacts(folder: string): {
  identityPath: string;
  identitySha256: string;
  physicalFingerprint: string;
  heightCm: number | null;
  declaredHeadsTall: number | null;
  build: string | null;
  proportionsText: string | null;
  outfit: string | null;
} {
  const identityPath = path.join(folder, 'identity.md');
  if (!existsSync(identityPath)) {
    throw new Error(`character_identity_missing: ${identityPath}`);
  }
  const source = readFileSync(identityPath, 'utf8');
  const identitySha256 = createHash('sha256').update(source).digest('hex');
  const catalog = load('../../skills/_shared/character-identity.js') as {
    identityCharacter(src: string, opts?: { ready?: boolean }): Record<string, unknown>;
    headsTall(character: unknown): number | null;
  };
  let heightCm: number | null = null;
  let declaredHeadsTall: number | null = null;
  let build: string | null = null;
  let proportionsText: string | null = null;
  let outfit: string | null = null;
  try {
    const character = catalog.identityCharacter(source, { ready: false });
    const physical = (character.physical ?? {}) as Record<string, { status?: string; value?: unknown }>;
    if (physical.heightCm?.status === 'confirmed' && typeof physical.heightCm.value === 'number') {
      heightCm = physical.heightCm.value;
    }
    declaredHeadsTall = catalog.headsTall(character);
    if (physical.build?.status === 'confirmed' && typeof physical.build.value === 'string') {
      build = physical.build.value;
    }
    if (physical.proportions?.status === 'confirmed' && typeof physical.proportions.value === 'string') {
      proportionsText = physical.proportions.value;
    }
    if (physical.outfit?.status === 'confirmed' && typeof physical.outfit.value === 'string') {
      outfit = physical.outfit.value;
    }
  } catch {
    // Legacy prose-only identity.md remains readable without structured fields.
  }
  const physicalFingerprint = routingHash({ heightCm, declaredHeadsTall, proportionsText, build });
  return { identityPath, identitySha256, physicalFingerprint, heightCm, declaredHeadsTall, build, proportionsText, outfit };
}

function computeBaselineFingerprint(b: Pick<ProportionBaseline, 'version' | 'identitySha256' | 'physicalFingerprint' | 'heightCm' | 'declaredHeadsTall' | 'tolerances' | 'references'>): string {
  return routingHash({
    version: b.version,
    identitySha256: b.identitySha256,
    physicalFingerprint: b.physicalFingerprint ?? null,
    heightCm: b.heightCm,
    declaredHeadsTall: b.declaredHeadsTall,
    tolerances: b.tolerances,
    references: b.references.map(r => ({
      id: r.id,
      framing: r.framing,
      viewpoint: r.viewpoint,
      file: r.file,
      sha256: r.sha256,
      showsFaceAndBody: r.showsFaceAndBody,
      measurements: r.measurements,
    })),
  });
}

function assertCharacterIdentityPath(identityPath: string): { identityPath: string; folder: string; id: string; channelDir: string } {
  const resolved = path.resolve(identityPath);
  const folder = path.dirname(resolved);
  const id = path.basename(folder);
  if (
    path.basename(resolved) !== 'identity.md' ||
    path.basename(path.dirname(folder)) !== 'characters' ||
    path.basename(path.dirname(path.dirname(folder))) !== 'assets'
  ) {
    throw new Error('character_path_invalid: identityPath must be <channel>/assets/characters/<id>/identity.md');
  }
  if (!SLUG_RE.test(id)) {
    throw new Error('character_path_invalid: character folder must have a kebab-case id');
  }
  const channelDir = path.resolve(folder, '../../..');
  return { identityPath: resolved, folder, id, channelDir };
}

function resolveCharacterFolder(channelDir: string, characterId: string): string {
  if (!SLUG_RE.test(characterId)) {
    throw new Error(`character_id_invalid: ${characterId}`);
  }
  const folder = path.join(path.resolve(channelDir), 'assets', 'characters', characterId);
  const realChannel = realpathSync.native(path.resolve(channelDir));
  if (!existsSync(folder)) {
    throw new Error(`character_folder_missing: ${folder}`);
  }
  const realFolder = realpathSync.native(folder);
  if (!withinDirectory(realChannel, realFolder)) {
    throw new Error(`character_folder_outside_channel: ${characterId}`);
  }
  return realFolder;
}

function normalizedLandmarks(raw: ProportionLandmarks, width: number, height: number): ProportionLandmarks {
  let norm: ProportionLandmarks;
  if (raw.coordinateSpace === 'normalized') {
    for (const key of ['headBox', 'bodyBox', 'torsoBox'] as const) {
      const box = raw[key];
      if (!box) continue;
      if (box[0] + box[2] > 1.001 || box[1] + box[3] > 1.001) {
        throw new Error(`proportion_landmark_bounds: ${key} exceeds normalized [0..1] image bounds`);
      }
    }
    if (raw.shoulderSpan && (raw.shoulderSpan.rightX > 1.001 || raw.shoulderSpan.y > 1.001)) {
      throw new Error('proportion_landmark_bounds: shoulderSpan exceeds normalized [0..1] image bounds');
    }
    norm = raw;
  } else {
    const scaleBox = (box?: [number, number, number, number]): [number, number, number, number] | undefined => {
      if (!box) return undefined;
      if (box[0] + box[2] > width + 1 || box[1] + box[3] > height + 1) {
        throw new Error('proportion_landmark_bounds: pixel landmark exceeds image dimensions');
      }
      return [box[0] / width, box[1] / height, box[2] / width, box[3] / height];
    };
    const shoulderSpan = raw.shoulderSpan
      ? (() => {
          if (raw.shoulderSpan.rightX > width + 1 || raw.shoulderSpan.y > height + 1) {
            throw new Error('proportion_landmark_bounds: pixel shoulderSpan exceeds image dimensions');
          }
          return {
            leftX: raw.shoulderSpan.leftX / width,
            rightX: raw.shoulderSpan.rightX / width,
            y: raw.shoulderSpan.y / height,
          };
        })()
      : undefined;
    norm = {
      coordinateSpace: 'normalized',
      ...(raw.headBox ? { headBox: scaleBox(raw.headBox) } : {}),
      ...(raw.bodyBox ? { bodyBox: scaleBox(raw.bodyBox) } : {}),
      ...(shoulderSpan ? { shoulderSpan } : {}),
      ...(raw.torsoBox ? { torsoBox: scaleBox(raw.torsoBox) } : {}),
    };
  }

  // Validate anatomical containment/overlap so disjoint boxes cannot pass.
  if (norm.headBox && norm.bodyBox) {
    const [hx, hy, hw, hh] = norm.headBox;
    const [bx, by, bw, bh] = norm.bodyBox;
    if (hh >= bh) {
      throw new Error('proportion_landmark_invalid: headBox height must be smaller than bodyBox height');
    }
    const horizOverlap = Math.min(hx + hw, bx + bw) - Math.max(hx, bx);
    if (horizOverlap <= 0) {
      throw new Error('proportion_landmark_invalid: headBox must horizontally overlap bodyBox');
    }
    if (hy < by - 0.02 || hy + hh > by + bh + 0.02) {
      throw new Error('proportion_landmark_invalid: headBox must lie vertically within bodyBox');
    }
    if (hy - by > bh * 0.35) {
      throw new Error('proportion_landmark_invalid: headBox crown is implausibly far below top of bodyBox');
    }
  }
  if (norm.headBox && norm.shoulderSpan) {
    const [hx, hy, hw, hh] = norm.headBox;
    const { leftX, rightX, y } = norm.shoulderSpan;
    const horizOverlap = Math.min(hx + hw, rightX) - Math.max(hx, leftX);
    if (horizOverlap <= 0) {
      throw new Error('proportion_landmark_invalid: headBox must horizontally overlap shoulderSpan');
    }
    if (y < hy + hh * 0.5) {
      throw new Error('proportion_landmark_invalid: shoulderSpan.y must lie below the upper half of headBox');
    }
  }
  if (norm.headBox && norm.torsoBox) {
    const [hx, hy, hw, hh] = norm.headBox;
    const [tx, ty, tw] = norm.torsoBox;
    const horizOverlap = Math.min(hx + hw, tx + tw) - Math.max(hx, tx);
    if (horizOverlap <= 0 || ty < hy + hh * 0.4) {
      throw new Error('proportion_landmark_invalid: torsoBox must align beneath headBox');
    }
  }

  return norm;
}

function metricsFromInputs(
  imagePath: string,
  width: number,
  height: number,
  opts: {
    landmarks?: ProportionLandmarks;
    measurements?: DirectProportionMetrics;
    autoProbe?: boolean;
    confidence?: number;
  },
): { metrics: MeasuredMetrics | null; probe?: SilhouetteProbeResult; extraReasons: string[] } {
  const extraReasons: string[] = [];
  if (opts.landmarks) {
    const norm = normalizedLandmarks(opts.landmarks, width, height);
    const out: MeasuredMetrics = {
      method: 'landmarks',
      confidence: opts.confidence ?? 0.9,
      landmarks: {
        coordinateSpace: 'normalized',
        ...(norm.headBox ? { headBox: norm.headBox.map(r4) as [number, number, number, number] } : {}),
        ...(norm.bodyBox ? { bodyBox: norm.bodyBox.map(r4) as [number, number, number, number] } : {}),
        ...(norm.shoulderSpan ? { shoulderSpan: { leftX: r4(norm.shoulderSpan.leftX), rightX: r4(norm.shoulderSpan.rightX), y: r4(norm.shoulderSpan.y) } } : {}),
        ...(norm.torsoBox ? { torsoBox: norm.torsoBox.map(r4) as [number, number, number, number] } : {}),
      },
    };
    if (norm.headBox && norm.bodyBox) {
      const ratio = norm.headBox[3] / norm.bodyBox[3];
      out.headHeightToBodyHeight = ratio;
      out.headsTall = 1 / ratio;
    }
    if (norm.headBox && norm.shoulderSpan) {
      const shoulderW = norm.shoulderSpan.rightX - norm.shoulderSpan.leftX;
      if (shoulderW <= 0) throw new Error('proportion_landmark_invalid: shoulderSpan width must be positive');
      const ratio = norm.headBox[2] / shoulderW;
      out.headWidthToShoulderWidth = ratio;
      out.shoulderToHeadWidth = 1 / ratio;
    }
    if (norm.headBox && norm.torsoBox) {
      out.headHeightToTorsoHeight = norm.headBox[3] / norm.torsoBox[3];
    }
    return { metrics: out, extraReasons };
  }
  if (opts.measurements) {
    const m = opts.measurements;
    if (m.headHeightToBodyHeight !== undefined && m.headsTall !== undefined) {
      const expected = 1 / m.headsTall;
      if (Math.abs(expected - m.headHeightToBodyHeight) / expected > 0.02) {
        throw new Error(`proportion_measurement_contradiction: headsTall (${m.headsTall}) contradicts headHeightToBodyHeight (${m.headHeightToBodyHeight})`);
      }
    }
    if (m.headWidthToShoulderWidth !== undefined && m.shoulderToHeadWidth !== undefined) {
      const expected = 1 / m.shoulderToHeadWidth;
      if (Math.abs(expected - m.headWidthToShoulderWidth) / expected > 0.02) {
        throw new Error(`proportion_measurement_contradiction: shoulderToHeadWidth (${m.shoulderToHeadWidth}) contradicts headWidthToShoulderWidth (${m.headWidthToShoulderWidth})`);
      }
    }
    const headHeightToBodyHeight = m.headHeightToBodyHeight ?? (m.headsTall ? 1 / m.headsTall : undefined);
    const headsTall = m.headsTall ?? (m.headHeightToBodyHeight ? 1 / m.headHeightToBodyHeight : undefined);
    const headWidthToShoulderWidth = m.headWidthToShoulderWidth ?? (m.shoulderToHeadWidth ? 1 / m.shoulderToHeadWidth : undefined);
    const shoulderToHeadWidth = m.shoulderToHeadWidth ?? (m.headWidthToShoulderWidth ? 1 / m.headWidthToShoulderWidth : undefined);
    return {
      metrics: {
        method: 'direct',
        confidence: opts.confidence ?? 0.85,
        ...(headHeightToBodyHeight !== undefined ? { headHeightToBodyHeight } : {}),
        ...(headsTall !== undefined ? { headsTall } : {}),
        ...(headWidthToShoulderWidth !== undefined ? { headWidthToShoulderWidth } : {}),
        ...(shoulderToHeadWidth !== undefined ? { shoulderToHeadWidth } : {}),
        ...(m.headHeightToTorsoHeight !== undefined ? { headHeightToTorsoHeight: m.headHeightToTorsoHeight } : {}),
      },
      extraReasons,
    };
  }
  if (opts.autoProbe) {
    const probe = probeSilhouetteProportion(imagePath);
    extraReasons.push(...probe.uncertaintyReasons);
    if (!probe.usable) {
      return { metrics: null, probe, extraReasons };
    }
    return {
      metrics: {
        method: 'silhouette_probe',
        confidence: opts.confidence !== undefined ? Math.min(opts.confidence, probe.confidence) : probe.confidence,
        ...(probe.headHeightToBodyHeight !== undefined ? { headHeightToBodyHeight: probe.headHeightToBodyHeight } : {}),
        ...(probe.headsTall !== undefined ? { headsTall: probe.headsTall } : {}),
        ...(probe.headWidthToShoulderWidth !== undefined ? { headWidthToShoulderWidth: probe.headWidthToShoulderWidth } : {}),
        ...(probe.shoulderToHeadWidth !== undefined ? { shoulderToHeadWidth: probe.shoulderToHeadWidth } : {}),
        ...(probe.landmarks ? { landmarks: probe.landmarks } : {}),
      },
      probe,
      extraReasons,
    };
  }
  return { metrics: null, extraReasons: ['no_measurement_supplied'] };
}

/**
 * Deterministic offline silhouette probe for clean studio figures on uniform backgrounds
 * (e.g. character baselines and outfit previews). Uses 4-connected component labeling and
 * interior clutter checks so disconnected objects, cluttered scenes, edge clipping, or
 * asymmetric/profile poses immediately trigger uncertainty reasons and never produce
 * false pass/fail verdicts.
 */
export function probeSilhouetteProportion(imagePath: string): SilhouetteProbeResult {
  const meta = verifyImageFile(imagePath);
  const scale = 320 / Math.max(meta.width, meta.height);
  const w = Math.max(32, Math.round(meta.width * scale));
  const h = Math.max(32, Math.round(meta.height * scale));
  const raw = execFileSync(
    FFMPEG(),
    ['-v', 'error', '-i', imagePath, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=area,format=rgb24`, '-f', 'rawvideo', '-'],
    { maxBuffer: w * h * 3 + 4096, timeout: 15_000 },
  );
  if (raw.length !== w * h * 3) {
    return { usable: false, confidence: 0, fullBodyVisible: false, symmetryScore: 0, backgroundStdDev: 255, componentCount: 0, clutterRatio: 1, uncertaintyReasons: ['image_decode_failed'] };
  }

  // Estimate studio background from the outer 2-pixel border.
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  const borderPixels: Array<[number, number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= 2 && x < w - 2 && y >= 2 && y < h - 2) continue;
      const i = (y * w + x) * 3;
      const r = raw[i], g = raw[i + 1], b = raw[i + 2];
      borderPixels.push([r, g, b]);
      sumR += r; sumG += g; sumB += b; count++;
    }
  }
  const bgR = sumR / count, bgG = sumG / count, bgB = sumB / count;
  let varianceSum = 0;
  for (const [r, g, b] of borderPixels) {
    varianceSum += (r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2;
  }
  const bgStdDev = Math.sqrt(varianceSum / (count * 3));
  const uncertaintyReasons: string[] = [];
  if (bgStdDev > 18) {
    return {
      usable: false,
      confidence: 0.15,
      fullBodyVisible: false,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: 0,
      clutterRatio: 1,
      uncertaintyReasons: ['cluttered_background'],
    };
  }

  const threshold = Math.max(24, bgStdDev * 3.5);
  const fg = new Uint8Array(w * h);
  let fgCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const dist = Math.hypot(raw[i] - bgR, raw[i + 1] - bgG, raw[i + 2] - bgB);
      if (dist > threshold) {
        fg[y * w + x] = 1;
        fgCount++;
      }
    }
  }
  if (fgCount < w * h * 0.015 || fgCount > w * h * 0.85) {
    return {
      usable: false,
      confidence: 0.1,
      fullBodyVisible: false,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: 0,
      clutterRatio: 1,
      uncertaintyReasons: ['foreground_segmentation_uncertain'],
    };
  }

  // 4-connected component labeling to isolate the primary figure and detect interior clutter.
  const labels = new Int32Array(w * h);
  const compAreas: number[] = [0]; // 1-indexed
  const compBounds: Array<{ minX: number; maxX: number; minY: number; maxY: number }> = [{ minX: 0, maxX: 0, minY: 0, maxY: 0 }];
  const queue = new Int32Array(w * h);
  let nextLabel = 0;
  for (let idx = 0; idx < w * h; idx++) {
    if (!fg[idx] || labels[idx]) continue;
    nextLabel++;
    let head = 0, tail = 0;
    queue[tail++] = idx;
    labels[idx] = nextLabel;
    let area = 0, cMinX = w, cMaxX = -1, cMinY = h, cMaxY = -1;
    while (head < tail) {
      const cur = queue[head++];
      area++;
      const cx = cur % w, cy = (cur - cx) / w;
      if (cx < cMinX) cMinX = cx;
      if (cx > cMaxX) cMaxX = cx;
      if (cy < cMinY) cMinY = cy;
      if (cy > cMaxY) cMaxY = cy;
      if (cx > 0 && fg[cur - 1] && !labels[cur - 1]) { labels[cur - 1] = nextLabel; queue[tail++] = cur - 1; }
      if (cx + 1 < w && fg[cur + 1] && !labels[cur + 1]) { labels[cur + 1] = nextLabel; queue[tail++] = cur + 1; }
      if (cy > 0 && fg[cur - w] && !labels[cur - w]) { labels[cur - w] = nextLabel; queue[tail++] = cur - w; }
      if (cy + 1 < h && fg[cur + w] && !labels[cur + w]) { labels[cur + w] = nextLabel; queue[tail++] = cur + w; }
    }
    compAreas.push(area);
    compBounds.push({ minX: cMinX, maxX: cMaxX, minY: cMinY, maxY: cMaxY });
  }

  // Ignore tiny <= 6px anti-aliasing speckles; find largest component.
  let mainLabel = 0, mainArea = 0, significantCount = 0, extraArea = 0;
  for (let lbl = 1; lbl <= nextLabel; lbl++) {
    if (compAreas[lbl] <= 6) continue;
    significantCount++;
    if (compAreas[lbl] > mainArea) {
      mainArea = compAreas[lbl];
      mainLabel = lbl;
    }
  }
  for (let lbl = 1; lbl <= nextLabel; lbl++) {
    if (lbl === mainLabel || compAreas[lbl] <= 6) continue;
    extraArea += compAreas[lbl];
  }
  const clutterRatio = mainArea > 0 ? extraArea / mainArea : 1;
  if (!mainLabel || mainArea < w * h * 0.015) {
    return {
      usable: false,
      confidence: 0.1,
      fullBodyVisible: false,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons: ['foreground_segmentation_uncertain'],
    };
  }
  // Any non-trivial disconnected interior objects (background props, extra people, floating clutter) flag uncertainty.
  if (significantCount > 1 && (clutterRatio > 0.03 || compAreas.some((a, lbl) => lbl !== mainLabel && a >= 25))) {
    uncertaintyReasons.push('interior_clutter');
    return {
      usable: false,
      confidence: 0.25,
      fullBodyVisible: false,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons,
    };
  }

  // Per-row span ONLY on the main connected component.
  const rowLeft = new Int32Array(h).fill(-1);
  const rowRight = new Int32Array(h).fill(-1);
  const rowWidth = new Int32Array(h);
  const rowFill = new Float32Array(h);
  let topY = -1, bottomY = -1, minX = w, maxX = -1;
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1, cnt = 0;
    for (let x = 0; x < w; x++) {
      if (labels[y * w + x] !== mainLabel) continue;
      if (l < 0) l = x;
      r = x;
      cnt++;
    }
    if (cnt >= 2) {
      rowLeft[y] = l;
      rowRight[y] = r;
      rowWidth[y] = r - l + 1;
      rowFill[y] = cnt / (r - l + 1);
      if (topY < 0) topY = y;
      bottomY = y;
      if (l < minX) minX = l;
      if (r > maxX) maxX = r;
    }
  }
  if (topY < 0 || bottomY - topY < 24) {
    return {
      usable: false,
      confidence: 0.1,
      fullBodyVisible: false,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons: ['subject_too_small'],
    };
  }

  const figH = bottomY - topY + 1;
  const fullBodyVisible = topY >= 2 && bottomY <= h - 3;
  if (!fullBodyVisible) uncertaintyReasons.push('clipped_at_edge');

  const smoothW = new Float32Array(h);
  for (let y = topY; y <= bottomY; y++) {
    const a = rowWidth[Math.max(topY, y - 1)];
    const b = rowWidth[y];
    const c = rowWidth[Math.min(bottomY, y + 1)];
    smoothW[y] = (a + 2 * b + c) / 4;
  }

  const maxNeckLimit = Math.min(bottomY, topY + Math.round(figH * 0.55));
  let headPeakY = topY;
  let maxHeadW = 0;
  let neckEntryY = -1;
  for (let y = topY; y <= maxNeckLimit; y++) {
    const wRow = smoothW[y];
    if (wRow >= maxHeadW) {
      maxHeadW = wRow;
      headPeakY = y;
    } else if (y - topY >= 4 && maxHeadW >= 4 && wRow <= maxHeadW * 0.82) {
      neckEntryY = y;
      break;
    }
  }
  if (neckEntryY < 0) {
    uncertaintyReasons.push('neck_not_distinct');
    return {
      usable: false,
      confidence: 0.25,
      fullBodyVisible,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons,
    };
  }

  let neckY = neckEntryY;
  let minNeckW = smoothW[neckEntryY];
  const neckStop = Math.min(bottomY, neckEntryY + Math.max(8, Math.round(figH * 0.18)));
  for (let y = neckEntryY; y <= neckStop; y++) {
    const wRow = smoothW[y];
    if (wRow < minNeckW) {
      minNeckW = wRow;
      neckY = y;
    } else if (wRow >= minNeckW * 1.25 && y > neckY) {
      break;
    }
  }
  if (minNeckW >= maxHeadW * 0.85) {
    uncertaintyReasons.push('neck_not_distinct');
    return {
      usable: false,
      confidence: 0.25,
      fullBodyVisible,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons,
    };
  }

  const shoulderSearchStart = neckY + 1;
  const shoulderSearchEnd = Math.min(bottomY, neckY + Math.max(6, Math.round(figH * 0.25)));
  let shoulderY = -1;
  let maxShoulderW = 0;
  for (let y = shoulderSearchStart; y <= shoulderSearchEnd; y++) {
    if (smoothW[y] > maxShoulderW) {
      maxShoulderW = smoothW[y];
      shoulderY = y;
    }
  }
  if (shoulderY < 0 || maxShoulderW <= minNeckW * 1.25) {
    uncertaintyReasons.push('shoulders_not_distinct');
    return {
      usable: false,
      confidence: 0.3,
      fullBodyVisible,
      symmetryScore: 0,
      backgroundStdDev: r2(bgStdDev),
      componentCount: significantCount,
      clutterRatio: r3(clutterRatio),
      uncertaintyReasons,
    };
  }

  // Check upper-body continuity: large hollow gaps at head or shoulder row indicate raised arms, props, or clutter.
  if (rowFill[headPeakY] < 0.75 || rowFill[shoulderY] < 0.75) {
    uncertaintyReasons.push('silhouette_discontinuous');
  }

  let chinY = neckY;
  const chinThresh = minNeckW + (maxHeadW - minNeckW) * 0.25;
  for (let y = headPeakY + 1; y <= neckY; y++) {
    if (smoothW[y] <= chinThresh) {
      chinY = y;
      break;
    }
  }
  const headH = Math.max(1, chinY - topY);
  const rawHeadW = rowWidth[headPeakY] || Math.round(maxHeadW);
  const rawShoulderW = rowWidth[shoulderY] || Math.round(maxShoulderW);

  const centerX = (rowLeft[shoulderY] + rowRight[shoulderY]) / 2;
  const headCenterX = (rowLeft[headPeakY] + rowRight[headPeakY]) / 2;
  const centerShift = Math.abs(headCenterX - centerX) / Math.max(1, maxShoulderW);
  let symMatches = 0, symTotal = 0;
  for (let y = topY; y <= Math.min(bottomY, shoulderY + Math.round(figH * 0.2)); y++) {
    for (let x = minX; x <= maxX; x++) {
      const mirror = Math.round(2 * centerX - x);
      if (mirror < 0 || mirror >= w) continue;
      const a = labels[y * w + x] === mainLabel ? 1 : 0;
      const b = labels[y * w + mirror] === mainLabel ? 1 : 0;
      if (a || b) {
        symTotal++;
        if (a === b) symMatches++;
      }
    }
  }
  const symmetryScore = symTotal > 0 ? symMatches / symTotal : 0;
  if (symmetryScore < 0.72 || centerShift > 0.15) {
    uncertaintyReasons.push('asymmetric_or_profile_pose');
  }

  let confidence = 0.92;
  confidence -= Math.min(0.25, (bgStdDev / 18) * 0.2);
  if (symmetryScore < 0.85) confidence -= (0.85 - symmetryScore) * 0.8;
  if (centerShift > 0.08) confidence -= Math.min(0.3, centerShift);
  if (uncertaintyReasons.length > 0) confidence = Math.min(confidence, 0.45);
  confidence = r3(Math.max(0.1, Math.min(0.98, confidence)));

  const headHeightToBodyHeight = fullBodyVisible ? headH / figH : undefined;
  const headsTall = headHeightToBodyHeight ? 1 / headHeightToBodyHeight : undefined;
  const headWidthToShoulderWidth = rawHeadW / rawShoulderW;
  const shoulderToHeadWidth = rawShoulderW / rawHeadW;
  const headBox: [number, number, number, number] = [
    r4(rowLeft[headPeakY] / w),
    r4(topY / h),
    r4(rawHeadW / w),
    r4(headH / h),
  ];
  const bodyBox: [number, number, number, number] | undefined = fullBodyVisible
    ? [r4(minX / w), r4(topY / h), r4((maxX - minX + 1) / w), r4(figH / h)]
    : undefined;
  const shoulderSpan = {
    leftX: r4(rowLeft[shoulderY] / w),
    rightX: r4(rowRight[shoulderY] / w),
    y: r4(shoulderY / h),
  };

  return {
    usable: true,
    confidence,
    fullBodyVisible,
    symmetryScore: r3(symmetryScore),
    backgroundStdDev: r2(bgStdDev),
    componentCount: significantCount,
    clutterRatio: r3(clutterRatio),
    landmarks: {
      coordinateSpace: 'normalized',
      headBox,
      ...(bodyBox ? { bodyBox } : {}),
      shoulderSpan,
    },
    ...(headHeightToBodyHeight !== undefined ? { headHeightToBodyHeight, headsTall } : {}),
    headWidthToShoulderWidth,
    shoulderToHeadWidth,
    uncertaintyReasons,
  };
}

// ── Manifest Reading & Inspection ────────────────────────────────

export function readProportionManifest(characterFolder: string): ProportionManifest | null {
  const file = path.join(characterFolder, PROPORTION_MANIFEST_FILE);
  if (!existsSync(file)) return null;
  const safe = safeLocalFile(characterFolder, PROPORTION_MANIFEST_FILE);
  if (!safe) throw new Error('proportion_manifest_unsafe: manifest path escapes character folder');
  const parsed = JSON.parse(readFileSync(safe, 'utf8')) as ProportionManifest;
  if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.baselines)) {
    throw new Error('proportion_manifest_invalid: expected schemaVersion:1 and baselines[]');
  }
  return parsed;
}

export interface BaselineInspection {
  characterId: string;
  folder: string;
  status: 'missing' | 'ready' | 'stale';
  activeVersion: string | null;
  activeBaseline: ProportionBaseline | null;
  baselineFingerprint: string | null;
  identityDrift: boolean;
  driftReasons: string[];
  staleReferences: Array<{ id: string; file: string; reason: string }>;
  warnings: string[];
  versions: Array<{ version: string; status: string; approvedAt: string; referenceCount: number }>;
}

export function inspectCharacterProportionBaseline(characterFolder: string): BaselineInspection {
  const id = path.basename(characterFolder);
  const manifest = readProportionManifest(characterFolder);
  if (!manifest || !manifest.activeVersion) {
    return {
      characterId: id,
      folder: characterFolder,
      status: 'missing',
      activeVersion: null,
      activeBaseline: null,
      baselineFingerprint: null,
      identityDrift: false,
      driftReasons: [],
      staleReferences: [],
      warnings: [],
      versions: [],
    };
  }
  const active = manifest.baselines.find(b => b.version === manifest.activeVersion) ?? null;
  if (!active || active.status !== 'approved') {
    return {
      characterId: id,
      folder: characterFolder,
      status: 'stale',
      activeVersion: manifest.activeVersion,
      activeBaseline: active,
      baselineFingerprint: null,
      identityDrift: false,
      driftReasons: ['active_baseline_not_approved'],
      staleReferences: [],
      warnings: [`proportion_baseline_invalid: ${id} activeVersion ${manifest.activeVersion} is not an approved baseline`],
      versions: manifest.baselines.map(b => ({ version: b.version, status: b.status, approvedAt: b.approvedAt, referenceCount: b.references.length })),
    };
  }

  const minConf = active.tolerances?.minConfidence ?? DEFAULT_TOLERANCES.minConfidence;
  const staleReferences: Array<{ id: string; file: string; reason: string }> = [];
  for (const ref of active.references) {
    const local = safeLocalFile(characterFolder, ref.file);
    if (!local) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: 'file_missing_or_unsafe' });
      continue;
    }
    const actualSha = sha256File(local);
    if (actualSha !== ref.sha256) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: 'sha256_changed' });
    }
    if (typeof ref.measurements?.confidence !== 'number' || ref.measurements.confidence < minConf) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: 'baseline_low_confidence' });
    }
  }
  const hasFullBodyFaceAnchor = active.references.some(
    ref => ref.framing === 'full_body' && ref.showsFaceAndBody && !staleReferences.some(s => s.id === ref.id),
  );
  if (!hasFullBodyFaceAnchor) {
    staleReferences.push({ id: 'full_body', file: '', reason: 'full_body_face_anchor_missing_or_stale' });
  }

  const driftReasons: string[] = [];
  let identityDrift = false;
  try {
    const facts = readCharacterIdentityFacts(characterFolder);
    if (active.heightCm !== null && facts.heightCm === null) {
      identityDrift = true;
      driftReasons.push(`heightCm_removed:${active.heightCm}->null`);
    } else if (active.heightCm !== null && facts.heightCm !== null && Math.abs(active.heightCm - facts.heightCm) > 0.01) {
      identityDrift = true;
      driftReasons.push(`heightCm_changed:${active.heightCm}->${facts.heightCm}`);
    } else if (active.heightCm === null && facts.heightCm !== null) {
      identityDrift = true;
      driftReasons.push(`heightCm_added:null->${facts.heightCm}`);
    }

    if (active.declaredHeadsTall !== null && facts.declaredHeadsTall === null) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_removed:${active.declaredHeadsTall}->null`);
    } else if (
      active.declaredHeadsTall !== null &&
      facts.declaredHeadsTall !== null &&
      Math.abs(active.declaredHeadsTall - facts.declaredHeadsTall) > 0.01
    ) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_changed:${active.declaredHeadsTall}->${facts.declaredHeadsTall}`);
    } else if (active.declaredHeadsTall === null && facts.declaredHeadsTall !== null) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_added:null->${facts.declaredHeadsTall}`);
    }

    if (active.physicalFingerprint && active.physicalFingerprint !== facts.physicalFingerprint && !driftReasons.length) {
      identityDrift = true;
      driftReasons.push('physical_fields_changed');
    }
  } catch {
    identityDrift = true;
    driftReasons.push('identity_unreadable');
  }

  const warnings: string[] = [];
  if (staleReferences.length) {
    warnings.push(`proportion_reference_stale: ${id} ${active.version} has stale reference(s): ${staleReferences.map(s => `${s.id}(${s.reason})`).join(', ')}`);
  }
  if (identityDrift) {
    warnings.push(`proportion_baseline_drift: ${id} identity.md changed since ${active.version} (${driftReasons.join(', ')})`);
  }

  const baselineFingerprint = active.baselineFingerprint ?? computeBaselineFingerprint(active);

  return {
    characterId: id,
    folder: characterFolder,
    status: staleReferences.length || identityDrift ? 'stale' : 'ready',
    activeVersion: active.version,
    activeBaseline: active,
    baselineFingerprint,
    identityDrift,
    driftReasons,
    staleReferences,
    warnings,
    versions: manifest.baselines.map(b => ({ version: b.version, status: b.status, approvedAt: b.approvedAt, referenceCount: b.references.length })),
  };
}

function rankBaselineReferences(
  refs: BaselineReference[],
  targetFraming: ProportionFraming,
  targetViewpoint: ProportionViewpoint,
  outfit?: string,
): BaselineReference[] {
  const score = (ref: BaselineReference): number => {
    let s = 0;
    if (ref.framing === targetFraming) s += 100;
    else if (
      (targetFraming === 'medium_close_up' && ref.framing === 'upper_body') ||
      (targetFraming === 'upper_body' && ref.framing === 'medium_close_up') ||
      (targetFraming === 'outfit_preview' && ref.framing === 'full_body')
    ) s += 70;
    else if (ref.framing === 'full_body') s += 40;
    if (ref.viewpoint === targetViewpoint) s += 50;
    else if (ref.viewpoint === 'front' && targetViewpoint === 'three_quarter_front') s += 15;
    if (outfit && ref.outfit && ref.outfit.toLowerCase() === outfit.toLowerCase()) s += 20;
    if (ref.measurements.headHeightToBodyHeight !== undefined) s += 5;
    if (ref.measurements.headWidthToShoulderWidth !== undefined) s += 5;
    return s;
  };
  return [...refs].sort((a, b) => score(b) - score(a));
}

function pickMetricReference(
  baseline: ProportionBaseline,
  framing: ProportionFraming,
  viewpoint: ProportionViewpoint,
  outfit: string | undefined,
  metric: MetricComparison['metric'],
): BaselineReference | null {
  const eligible = baseline.references.filter(
    r => r.showsFaceAndBody && r.viewpoint === viewpoint && r.measurements[metric] !== undefined,
  );
  if (!eligible.length) return null;
  return rankBaselineReferences(eligible, framing, viewpoint, outfit)[0] ?? null;
}

/**
 * Select the best matching approved proportion reference for a character given a target framing,
 * viewpoint, and optional outfit. Falls back to the full-body face+body anchor so proportion
 * is always visually grounded.
 */
export function selectProportionReference(
  characterFolder: string,
  options: { framing?: ProportionFraming; viewpoint?: ProportionViewpoint; outfit?: string } = {},
): {
  status: 'missing' | 'ready' | 'stale';
  characterId: string;
  version: string | null;
  baselineFingerprint: string | null;
  reference: BaselineReference | null;
  absolutePath: string | null;
  exactFramingMatch: boolean;
  comparableViewpoint: boolean;
  warnings: string[];
  promptGuidance: string;
} {
  const inspection = inspectCharacterProportionBaseline(characterFolder);
  if (inspection.status !== 'ready' || !inspection.activeBaseline) {
    return {
      status: inspection.status,
      characterId: inspection.characterId,
      version: inspection.activeVersion,
      baselineFingerprint: inspection.baselineFingerprint,
      reference: null,
      absolutePath: null,
      exactFramingMatch: false,
      comparableViewpoint: false,
      warnings: inspection.warnings,
      promptGuidance: '',
    };
  }
  const refs = inspection.activeBaseline.references.filter(r => r.showsFaceAndBody);
  const targetFraming = options.framing ?? 'full_body';
  const targetViewpoint = options.viewpoint ?? 'front';

  const best = rankBaselineReferences(refs, targetFraming, targetViewpoint, options.outfit)[0] ?? null;
  if (!best) {
    return {
      status: 'stale',
      characterId: inspection.characterId,
      version: inspection.activeVersion,
      baselineFingerprint: inspection.baselineFingerprint,
      reference: null,
      absolutePath: null,
      exactFramingMatch: false,
      comparableViewpoint: false,
      warnings: ['proportion_reference_stale: no reference shows face and body together'],
      promptGuidance: '',
    };
  }

  const absolutePath = safeLocalFile(characterFolder, best.file);
  const fullAnchor = refs.find(r => r.framing === 'full_body' && r.measurements.headsTall !== undefined);
  const headsTall = best.measurements.headsTall ?? fullAnchor?.measurements.headsTall ?? inspection.activeBaseline.declaredHeadsTall;
  const shoulderRatio = best.measurements.headWidthToShoulderWidth;
  const ratioBits = [
    headsTall !== null && headsTall !== undefined ? `${r2(headsTall)} heads tall (head height ${r1(100 / headsTall)}% of standing height)` : '',
    shoulderRatio !== undefined ? `head width ${r1(shoulderRatio * 100)}% of shoulder width (shoulders ${r2(1 / shoulderRatio)} head-widths wide)` : '',
    inspection.activeBaseline.heightCm ? `${inspection.activeBaseline.heightCm} cm tall` : '',
  ].filter(Boolean).join(', ');

  const promptGuidance = `${inspection.characterId}'s approved proportion baseline (${inspection.activeVersion}, ${best.framing}/${best.viewpoint}${ratioBits ? ': ' + ratioBits : ''}): match this exact head-to-body and head-to-shoulder scale; never enlarge the head toward the close-up face panel.`;

  return {
    status: 'ready',
    characterId: inspection.characterId,
    version: inspection.activeVersion,
    baselineFingerprint: inspection.baselineFingerprint,
    reference: best,
    absolutePath,
    exactFramingMatch: best.framing === targetFraming,
    comparableViewpoint: best.viewpoint === targetViewpoint,
    warnings: inspection.warnings,
    promptGuidance,
  };
}

/** Map storyboard shot size + camera view (or guide framing) to proportion framing & viewpoint. */
export function inferShotFramingAndViewpoint(
  shot: {
    shot?: { size?: string; angle?: string };
    visual?: { camera?: { view?: { mode?: string; subjectType?: string; crop?: string } } };
  },
  guide?: { framing?: { size?: string; crop?: string }; visibleRegions?: Array<{ part?: string }> },
): { framing: ProportionFraming; viewpoint: ProportionViewpoint } {
  const size = String(guide?.framing?.size ?? shot.shot?.size ?? '').toLowerCase();
  const angle = String(shot.shot?.angle ?? '').toLowerCase();
  const view = shot.visual?.camera?.view;
  const subjectType = String(view?.subjectType ?? '').toLowerCase();
  const crop = String(guide?.framing?.crop ?? view?.crop ?? '').toLowerCase();
  const mode = String(view?.mode ?? '').toLowerCase();

  let framing: ProportionFraming = 'full_body';
  if (!guide?.framing?.size && (['object', 'detail'].includes(subjectType) || ['insert', 'detail'].includes(size))) {
    framing = 'detail';
  } else if (['cu', 'ecu', 'choker', 'reaction', 'close-up', 'extreme-close-up'].includes(size)) {
    framing = 'close_up';
  } else if (['mcu', 'medium-close-up'].includes(size) || /\b(chest[- ]?up|shoulders?[- ]?up)\b/.test(crop)) {
    framing = 'medium_close_up';
  } else if (['ms', 'medium', 'medium-shot'].includes(size) || /\b(waist[- ]?up|upper[- ]?body)\b/.test(crop)) {
    framing = 'upper_body';
  } else if (['mfs', 'cowboy', 'knee', 'three-quarter'].includes(size) || /\b(knee[- ]?up|thigh[- ]?up|mid[- ]?thigh)\b/.test(crop)) {
    framing = 'three_quarter_body';
  } else if (['fs', 'ws', 'ls', 'ews', 'els', 'full', 'wide', 'long'].includes(size) || /\b(head[- ]?to[- ]?(?:toe|feet|sole)|full[- ]?body|full[- ]?figure)\b/.test(crop)) {
    framing = 'full_body';
  } else {
    framing = 'upper_body';
  }

  let viewpoint: ProportionViewpoint = 'front';
  if (angle === 'overhead' || angle === 'bird') viewpoint = 'top_down';
  else if (angle === 'worm') viewpoint = 'worms_eye';
  else if (mode === 'front') viewpoint = 'front';
  else if (mode === 'three-quarter-left' || mode === 'three-quarter-right') viewpoint = 'three_quarter_front';
  else if (mode === 'profile-left') viewpoint = 'profile_left';
  else if (mode === 'profile-right') viewpoint = 'profile_right';
  else if (mode === 'rear' || mode === 'back' || mode === 'ots') viewpoint = 'rear';
  else if (mode === 'high' || mode === 'top-down') viewpoint = 'top_down';
  else if (mode === 'low') viewpoint = 'worms_eye';

  return { framing, viewpoint };
}

// ── Action 1: Register Versioned Approved Baseline ───────────────

const baselineReferenceInputSchema = z.object({
  id: z.string().regex(SLUG_RE).describe('Unique reference slot id within this version, e.g. full-front, upper-front, outfit-vest'),
  framing: z.enum(BASELINE_FRAMINGS),
  viewpoint: z.enum(VIEWPOINTS).default('front'),
  file: z.string().min(1).describe('Path to the approved reference image (inside the character folder or channel directory; external channel files are copied into proportion-refs/)'),
  showsFaceAndBody: z.boolean().default(true).describe('Must be true for proportion baseline anchors where both face and body are visible together'),
  outfit: z.string().trim().min(1).max(200).optional(),
  landmarks: landmarksSchema.optional(),
  measurements: directMetricsSchema.optional(),
  autoProbe: z.boolean().optional().describe('Measure clean uniform-background studio figure automatically with ffmpeg'),
  confidence: z.number().finite().min(0).max(1).optional(),
}).strict();

export const registerBaselineSchema = z.object({
  action: z.literal('register_baseline'),
  identityPath: z.string().min(1).describe('<channel>/assets/characters/<id>/identity.md'),
  approvedBy: z.string().trim().min(1).max(200),
  version: z.string().regex(VERSION_RE).optional().describe('Explicit version tag like v1, v2; defaults to next sequential version'),
  tolerances: tolerancesSchema.optional(),
  note: z.string().trim().min(1).max(1000).optional(),
  references: z.array(baselineReferenceInputSchema).min(1).max(12),
}).strict();

export function registerProportionBaseline(raw: z.infer<typeof registerBaselineSchema>) {
  const args = registerBaselineSchema.parse(raw);
  const { folder, id, channelDir } = assertCharacterIdentityPath(args.identityPath);
  const realChannel = realpathSync.native(channelDir);
  const realFolder = realpathSync.native(folder);

  return withFolderLock(realFolder, 'proportion-manifest', () => {
    const facts = readCharacterIdentityFacts(realFolder);
    const existing = readProportionManifest(realFolder) ?? {
      schemaVersion: 1 as const,
      characterId: id,
      activeVersion: null,
      baselines: [],
    };

    const nextNum = existing.baselines.reduce((max, b) => Math.max(max, Number(b.version.slice(1)) || 0), 0) + 1;
    const version = args.version ?? `v${nextNum}`;
    if (existing.baselines.some(b => b.version === version)) {
      throw new Error(`proportion_version_exists: ${id} already has baseline ${version}; register a new version instead of overwriting`);
    }

    const seenIds = new Set<string>();
    for (const ref of args.references) {
      if (seenIds.has(ref.id)) throw new Error(`proportion_reference_duplicate: duplicate reference id ${ref.id}`);
      seenIds.add(ref.id);
    }
    if (!args.references.some(r => r.framing === 'full_body' && r.showsFaceAndBody)) {
      throw new Error('proportion_full_body_required: an approved baseline must include at least one full_body reference with showsFaceAndBody:true');
    }

    const tolerances: ProportionTolerances = {
      headHeightToBodyHeight: args.tolerances?.headHeightToBodyHeight ?? DEFAULT_TOLERANCES.headHeightToBodyHeight,
      headWidthToShoulderWidth: args.tolerances?.headWidthToShoulderWidth ?? DEFAULT_TOLERANCES.headWidthToShoulderWidth,
      headHeightToTorsoHeight: args.tolerances?.headHeightToTorsoHeight ?? DEFAULT_TOLERANCES.headHeightToTorsoHeight,
      minConfidence: args.tolerances?.minConfidence ?? DEFAULT_TOLERANCES.minConfidence,
    };

    const refsDir = path.join(realFolder, 'proportion-refs');
    const warnings: string[] = [];

    // Phase 1: Validate every reference and compute every measurement BEFORE copying any file.
    const prepared: Array<{
      ref: z.infer<typeof baselineReferenceInputSchema>;
      realCandidate: string;
      needsCopy: boolean;
      destPath: string;
      localRelative: string;
      meta: ReturnType<typeof verifyImageFile>;
      metrics: MeasuredMetrics;
    }> = [];

    for (const ref of args.references) {
      const candidatePath = path.isAbsolute(ref.file) ? path.resolve(ref.file) : path.resolve(realFolder, ref.file);
      if (!existsSync(candidatePath)) {
        throw new Error(`proportion_reference_missing: ${ref.file}`);
      }
      const realCandidate = realpathSync.native(candidatePath);
      if (!withinDirectory(realChannel, realCandidate)) {
        throw new Error(`proportion_reference_outside_channel: ${ref.file}`);
      }
      const meta = verifyImageFile(realCandidate);

      const { metrics, extraReasons } = metricsFromInputs(realCandidate, meta.width, meta.height, {
        landmarks: ref.landmarks,
        measurements: ref.measurements,
        autoProbe: ref.autoProbe,
        confidence: ref.confidence,
      });
      if (!metrics) {
        throw new Error(`proportion_baseline_unmeasured: ${ref.id} requires landmarks, direct measurements, or a clean autoProbe (${extraReasons.join(', ')})`);
      }
      if (metrics.confidence < tolerances.minConfidence) {
        throw new Error(`proportion_baseline_low_confidence: ${ref.id} confidence ${r2(metrics.confidence)} is below minimum ${tolerances.minConfidence}`);
      }
      if (ref.autoProbe && extraReasons.length) {
        throw new Error(`proportion_baseline_uncertain: ${ref.id} autoProbe reported uncertainty (${extraReasons.join(', ')}); supply verified landmarks or a clean studio image`);
      }
      if (ref.framing === 'full_body' && metrics.headHeightToBodyHeight === undefined) {
        throw new Error(`proportion_full_body_metric_required: ${ref.id} full_body reference must establish headHeightToBodyHeight / headsTall`);
      }
      if ((ref.framing === 'upper_body' || ref.framing === 'medium_close_up') && metrics.headWidthToShoulderWidth === undefined && metrics.headHeightToTorsoHeight === undefined) {
        throw new Error(`proportion_upper_body_metric_required: ${ref.id} ${ref.framing} reference must establish headWidthToShoulderWidth or headHeightToTorsoHeight`);
      }
      if (
        ref.framing === 'full_body' &&
        facts.declaredHeadsTall !== null &&
        metrics.headsTall !== undefined &&
        Math.abs(metrics.headsTall - facts.declaredHeadsTall) / facts.declaredHeadsTall > 0.08
      ) {
        warnings.push(
          `proportion_declared_mismatch: ${ref.id} measured ${r2(metrics.headsTall)} heads tall vs identity.md physical.proportions ${facts.declaredHeadsTall} heads tall`,
        );
      }

      const needsCopy = !withinDirectory(realFolder, realCandidate);
      const ext = path.extname(realCandidate).toLowerCase() || '.png';
      const destPath = needsCopy ? path.join(refsDir, `${version}-${ref.id}${ext}`) : realCandidate;
      if (needsCopy && existsSync(destPath)) {
        throw new Error(`proportion_reference_conflict: destination already exists: ${destPath}`);
      }
      const localRelative = path.relative(realFolder, destPath).split(path.sep).join('/');

      prepared.push({ ref, realCandidate, needsCopy, destPath, localRelative, meta, metrics });
    }

    // Phase 2: Copy external files transactionally; roll back newly created copies on any failure.
    const copiedFiles: string[] = [];
    const registeredRefs: BaselineReference[] = [];
    try {
      for (const item of prepared) {
        if (item.needsCopy) {
          mkdirSync(refsDir, { recursive: true });
          copyFileSync(item.realCandidate, item.destPath);
          copiedFiles.push(item.destPath);
        }
        registeredRefs.push({
          id: item.ref.id,
          framing: item.ref.framing,
          viewpoint: item.ref.viewpoint,
          file: item.localRelative,
          sha256: item.meta.sha256,
          width: item.meta.width,
          height: item.meta.height,
          showsFaceAndBody: item.ref.showsFaceAndBody,
          ...(item.ref.outfit ? { outfit: item.ref.outfit } : {}),
          measurements: {
            ...item.metrics,
            ...(item.metrics.headHeightToBodyHeight !== undefined ? { headHeightToBodyHeight: r4(item.metrics.headHeightToBodyHeight) } : {}),
            ...(item.metrics.headsTall !== undefined ? { headsTall: r2(item.metrics.headsTall) } : {}),
            ...(item.metrics.headWidthToShoulderWidth !== undefined ? { headWidthToShoulderWidth: r4(item.metrics.headWidthToShoulderWidth) } : {}),
            ...(item.metrics.shoulderToHeadWidth !== undefined ? { shoulderToHeadWidth: r3(item.metrics.shoulderToHeadWidth) } : {}),
            ...(item.metrics.headHeightToTorsoHeight !== undefined ? { headHeightToTorsoHeight: r4(item.metrics.headHeightToTorsoHeight) } : {}),
          },
        });
      }

      for (const prior of existing.baselines) {
        if (prior.status === 'approved') prior.status = 'superseded';
      }
      const baselineBody = {
        version,
        status: 'approved' as const,
        approvedAt: new Date().toISOString(),
        approvedBy: args.approvedBy,
        identitySha256: facts.identitySha256,
        physicalFingerprint: facts.physicalFingerprint,
        heightCm: facts.heightCm,
        declaredHeadsTall: facts.declaredHeadsTall,
        tolerances,
        ...(args.note ? { note: args.note } : {}),
        references: registeredRefs,
      };
      const baseline: ProportionBaseline = {
        ...baselineBody,
        baselineFingerprint: computeBaselineFingerprint(baselineBody),
      };
      existing.baselines.push(baseline);
      existing.activeVersion = version;

      const manifestPath = path.join(realFolder, PROPORTION_MANIFEST_FILE);
      atomicJson(manifestPath, existing);

      try {
        (load('../../skills/channel/references/review-library.js') as { exportChannel(dir: string): unknown }).exportChannel(channelDir);
      } catch (error) {
        warnings.push(`sheet_refresh_failed: ${(error as Error).message}`);
      }

      return {
        characterId: id,
        manifestPath,
        activeVersion: version,
        baseline,
        warnings,
      };
    } catch (error) {
      for (const f of copiedFiles) rmSync(f, { force: true });
      throw error;
    }
  });
}

// ── Action 2: Inspect Baseline ───────────────────────────────────

export const inspectBaselineSchema = z.object({
  action: z.literal('inspect_baseline'),
  identityPath: z.string().min(1),
  framing: z.enum(FRAMINGS).optional(),
  viewpoint: z.enum(VIEWPOINTS).optional(),
  outfit: z.string().trim().min(1).optional(),
}).strict();

export function inspectProportionBaselineAction(raw: z.infer<typeof inspectBaselineSchema>) {
  const args = inspectBaselineSchema.parse(raw);
  const { folder } = assertCharacterIdentityPath(args.identityPath);
  const inspection = inspectCharacterProportionBaseline(folder);
  const selected = args.framing || args.viewpoint || args.outfit
    ? selectProportionReference(folder, { framing: args.framing, viewpoint: args.viewpoint, outfit: args.outfit })
    : undefined;
  return {
    ...inspection,
    ...(selected ? { selected } : {}),
  };
}

// ── Action 3: Plan Outfit Preview ────────────────────────────────

export const planOutfitPreviewSchema = z.object({
  action: z.literal('plan_outfit_preview'),
  identityPath: z.string().min(1),
  outfitName: z.string().trim().min(1).max(200),
  outfitDescription: z.string().trim().min(1).max(2000),
  framing: z.enum(['full_body', 'three_quarter_body', 'upper_body']).default('full_body'),
  viewpoint: z.enum(['front', 'three_quarter_front']).default('front'),
  garmentReferences: z.array(z.string().min(1)).max(4).default([]),
  outputPath: z.string().min(1).optional(),
}).strict();

export function planOutfitPreview(raw: z.infer<typeof planOutfitPreviewSchema>) {
  const args = planOutfitPreviewSchema.parse(raw);
  const { folder, id, channelDir } = assertCharacterIdentityPath(args.identityPath);
  const facts = readCharacterIdentityFacts(folder);
  const selected = selectProportionReference(folder, {
    framing: args.framing,
    viewpoint: args.viewpoint,
    outfit: args.outfitName,
  });

  const panelsFile = path.join(folder, 'panels.json');
  const panels = existsSync(panelsFile)
    ? (JSON.parse(readFileSync(panelsFile, 'utf8')).panels as Record<string, { file?: string; wardrobe?: string }> | undefined) ?? {}
    : {};
  const facePath = panels.face?.file ? safeLocalFile(folder, panels.face.file) : null;
  const frontPath = panels.front?.file ? safeLocalFile(folder, panels.front.file) : null;
  if (!facePath) throw new Error(`character_panel_missing: ${id} needs a registered face panel before planning an outfit preview`);

  const realChannel = realpathSync.native(channelDir);
  const garments = args.garmentReferences.map(file => {
    const abs = path.isAbsolute(file) ? path.resolve(file) : path.resolve(channelDir, file);
    if (!existsSync(abs)) throw new Error(`garment_reference_missing: ${file}`);
    const real = realpathSync.native(abs);
    if (!withinDirectory(realChannel, real)) throw new Error(`garment_reference_outside_channel: ${file}`);
    verifyImageFile(real);
    return real;
  });

  const orderedInputs: Array<{ index: number; role: string; path: string; purpose: string }> = [];
  const pushInput = (role: string, file: string, purpose: string) => {
    orderedInputs.push({ index: orderedInputs.length + 1, role, path: file, purpose });
  };

  if (selected.status === 'ready' && selected.absolutePath) {
    pushInput('proportion_baseline', selected.absolutePath, selected.promptGuidance);
  }
  pushInput('face', facePath, `${id}'s facial identity and hair only; this close-up sets no head-to-body size.`);
  if (frontPath) {
    pushInput(
      'body_build',
      frontPath,
      `${id}'s body silhouette, shoulder breadth, waist, hips and limb build. Fit the garment to this build rather than altering anatomy.`,
    );
  }
  for (const [i, g] of garments.entries()) {
    pushInput('garment', g, `Garment reference ${i + 1} for ${args.outfitName}: follow its cut, fabric, drape and hardware while fitting ${id}'s real body proportions.`);
  }

  const warnings: string[] = [...selected.warnings];
  if (selected.status === 'missing') {
    warnings.push(`proportion_baseline_missing: ${id} has no approved full-body proportion reference yet; register one with character_proportion action:"register_baseline" so outfit previews anchor head-to-body scale visually.`);
  }

  const bodyWords = [
    facts.heightCm ? `${facts.heightCm} cm tall` : '',
    facts.declaredHeadsTall ? `${facts.declaredHeadsTall} heads tall` : '',
    facts.build ?? '',
    facts.proportionsText ?? '',
  ].filter(Boolean).join('; ');

  const framingText = args.framing === 'full_body'
    ? 'Full-body standing outfit preview, crown to shoes completely visible with slight studio margin, upright neutral stance.'
    : args.framing === 'three_quarter_body'
      ? 'Three-quarter-body standing outfit preview, crown to knees visible, upright neutral stance.'
      : 'Upper-body standing outfit preview, crown to waist visible with both shoulders clearly visible, upright neutral stance.';

  const prompt = [
    framingText,
    `Viewpoint: ${args.viewpoint.replace(/_/g, ' ')}.`,
    ...orderedInputs.map(item => `Image ${item.index}: ${item.purpose}`),
    bodyWords ? `Confirmed character build: ${id} — ${bodyWords}.` : '',
    `Outfit (${args.outfitName}): ${args.outfitDescription}.`,
    'Fit the clothing to the character\'s shoulders, torso, waist and hips with natural fabric ease; preserve exact facial identity and true head-to-body proportion. Soft even studio lighting, plain neutral background, single figure, no text or watermark.',
  ].filter(Boolean).join('\n');

  const outDir = path.join(folder, 'outfits');
  const slug = args.outfitName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'outfit';
  let version = 1;
  while (existsSync(path.join(outDir, `${slug}-v${version}.png`))) version++;
  const suggestedOutputPath = args.outputPath ? path.resolve(channelDir, args.outputPath) : path.join(outDir, `${slug}-v${version}.png`);

  return {
    characterId: id,
    outfitName: args.outfitName,
    framing: args.framing,
    viewpoint: args.viewpoint,
    baselineVersion: selected.version,
    baselineStatus: selected.status,
    inputs: orderedInputs.map(i => i.path),
    inputRoles: orderedInputs,
    prompt,
    suggestedOutputPath,
    warnings,
    nextStep: `Generate the outfit preview using the saved image route (or Google Flow via Ego Lite) with inputs in order, save to ${suggestedOutputPath}, then run character_proportion action:"review" with source:"outfit_preview" before approving or using it in shots.`,
  };
}

// ── Action 4: Measure & Review Image Proportions ─────────────────

const characterObservationSchema = z.object({
  characterId: z.string().regex(SLUG_RE),
  framing: z.enum(FRAMINGS),
  viewpoint: z.enum(VIEWPOINTS).default('front'),
  posture: z.enum(POSTURES).default('standing_upright'),
  occlusions: z.array(z.enum(OCCLUSIONS)).default([]),
  perspective: z.enum(PERSPECTIVES).default('normal'),
  outfit: z.string().trim().min(1).max(200).optional(),
  confidence: z.number().finite().min(0).max(1).optional(),
  landmarks: landmarksSchema.optional(),
  measurements: directMetricsSchema.optional(),
  autoProbe: z.boolean().optional().describe('Only for single-subject plain-background studio images'),
  outfitObservations: z.array(outfitObservationSchema).min(1).max(OUTFIT_ASPECTS.length).optional(),
}).strict();

const ATTACHMENT_ROLES = ['staging', 'identity', 'build', 'wardrobe', 'prop', 'place', 'style'] as const;
const attachmentSchema = z.object({
  file: z.string().min(1),
  role: z.enum(ATTACHMENT_ROLES),
  characterId: z.string().regex(SLUG_RE).optional(),
}).strict().refine(row => row.characterId || !['identity', 'build', 'wardrobe'].includes(row.role),
  'attachment_owner_required: name the character an identity, build or wardrobe picture belongs to');

export const reviewProportionSchema = z.object({
  action: z.literal('review'),
  channelDir: z.string().min(1).describe('Channel directory containing assets/characters/<id>/'),
  episodeDir: z.string().min(1).optional().describe('Episode directory when reviewing a storyboard shot or episode costume image'),
  imagePath: z.string().min(1).describe('Path to the generated, outfit-preview, or externally registered (e.g. Google Flow) image'),
  source: z.enum(['shot_image', 'outfit_preview', 'google_flow', 'external_import']).default('shot_image'),
  target: z.object({
    shotId: z.string().trim().min(1).optional(),
    frame: z.enum(['start', 'end', 'guide']).optional(),
    guideFrame: z.number().int().positive().optional(),
    propId: z.string().trim().min(1).optional(),
    outfitName: z.string().trim().min(1).optional(),
  }).strict().optional(),
  previousImageSha256: z.string().regex(SHA256_RE).optional().describe('SHA-256 of the prior rejected/failed candidate when re-reviewing after proportion correction'),
  supersedePriorReview: z.boolean().optional().describe('Explicitly supersede an existing failed/rejected review on the exact same imageSha256 (e.g. after updating the baseline); cannot downgrade a prior failure to not_applicable'),
  attachments: z.array(attachmentSchema).max(20).optional().describe('Pictures seen attached to the actual request, for google_flow and external_import'),
  characters: z.array(characterObservationSchema).min(1).max(8),
}).strict();

function boardOf(episode: string): OutfitBoard {
  const file = path.join(episode, 'storyboard', 'scenes.js');
  if (!existsSync(file)) throw new Error(`storyboard_missing: ${file}`);
  return evaluateWindowScript(readFileSync(file, 'utf8'), { filename: file }) as OutfitBoard;
}
function shotOutfits(episode: string, shotId: string, ids: string[], view?: OutfitView): CharacterOutfit[] {
  if (!existsSync(path.join(episode, 'storyboard', OUTFIT_FRAMES_FILE))) return [];
  return outfitsForShot(episode, boardOf(episode), shotId, ids, view);
}
/** The frame a saved review was made against. A frame that went stale since cannot steer a correction. */
export function comparedOutfit(episode: string, receipt: ProportionReviewReceipt, characterId: string) {
  const comparison = receipt.characters.find(row => row.characterId === characterId)?.outfitComparison;
  const row = receipt.target?.shotId ? shotOutfits(episode, receipt.target.shotId, [characterId])[0] : undefined;
  const frame = row?.frames.find(item => item.sha256 === comparison?.frameSha256);
  if (!comparison || !frame) throw new Error(row?.stale.length ? staleOutfitMessage(row)
    : `outfit_review_required: review ${characterId} against a current outfit frame before correcting the clothing`);
  if (!comparison.mismatches.length) throw new Error('outfit_review_required: no confirmed clothing mismatch for ' + characterId);
  return { frame, comparison };
}

function compareMetric(
  metric: MetricComparison['metric'],
  ref: BaselineReference,
  baselineValue: number,
  measuredValue: number,
  tolerance: number,
): MetricComparison {
  const headScaleVsBaseline = measuredValue / baselineValue;
  const correctionFactor = baselineValue / measuredValue;
  const deviationRatio = (measuredValue - baselineValue) / baselineValue;
  const withinTolerance = Math.abs(deviationRatio) <= tolerance + FLOAT_EPS;
  const direction: MetricComparison['direction'] = withinTolerance
    ? 'within_spec'
    : deviationRatio > 0
      ? 'oversized_head'
      : 'undersized_head';
  return {
    metric,
    referenceId: ref.id,
    referenceSha256: ref.sha256,
    baselineValue: r4(baselineValue),
    measuredValue: r4(measuredValue),
    ...(metric === 'headHeightToBodyHeight'
      ? { baselineHeadsTall: r2(1 / baselineValue), measuredHeadsTall: r2(1 / measuredValue) }
      : {}),
    headScaleVsBaseline: r3(headScaleVsBaseline),
    correctionFactor: r3(correctionFactor),
    deviationRatio: r4(deviationRatio),
    deviationPercent: r1(deviationRatio * 100),
    tolerance,
    withinTolerance,
    direction,
  };
}

function buildCorrectionInstruction(characterId: string, primary: MetricComparison): string {
  const adjustmentPct = r1(Math.abs(1 - primary.correctionFactor) * 100);
  const verb = primary.direction === 'oversized_head' ? 'reduce' : 'increase';
  const metricLabel = primary.metric === 'headHeightToBodyHeight'
    ? `full-body head-to-height ratio (${primary.measuredHeadsTall} heads tall vs baseline ${primary.baselineHeadsTall} heads tall)`
    : primary.metric === 'headWidthToShoulderWidth'
      ? `head-to-shoulder width ratio (${r1(primary.measuredValue * 100)}% vs baseline ${r1(primary.baselineValue * 100)}%)`
      : `head-to-torso height ratio (${r1(primary.measuredValue * 100)}% vs baseline ${r1(primary.baselineValue * 100)}%)`;
  return `For ${characterId}: ${metricLabel} deviates by ${primary.deviationPercent > 0 ? '+' : ''}${primary.deviationPercent}% (${primary.direction.replace('_', ' ')}). ${verb[0].toUpperCase() + verb.slice(1)} only the head size by factor ${primary.correctionFactor}x (~${adjustmentPct}% ${verb}) to match the approved proportion baseline while preserving facial identity, hair, outfit, pose and shot composition.`;
}

export function evaluateCharacterProportion(
  channelDir: string,
  imagePath: string,
  meta: { width: number; height: number },
  obs: z.infer<typeof characterObservationSchema>,
): CharacterProportionEvaluation {
  const occlusions = obs.occlusions.filter(o => o !== 'none');
  const baseResult = {
    characterId: obs.characterId,
    framing: obs.framing,
    viewpoint: obs.viewpoint,
    posture: obs.posture,
    occlusions,
    perspective: obs.perspective,
    ...(obs.outfit ? { outfit: obs.outfit } : {}),
  };

  if (obs.framing === 'close_up' || obs.framing === 'detail') {
    return {
      ...baseResult,
      status: 'not_applicable',
      baselineVersion: null,
      baselineIdentitySha256: null,
      baselineFingerprint: null,
      referenceId: null,
      referenceFile: null,
      referenceSha256: null,
      confidence: obs.confidence ?? 1,
      method: 'none',
      comparisons: [],
      skippedMetrics: [{ metric: 'all', reason: 'framing_body_not_visible' }],
      reasons: ['framing_body_not_visible'],
    };
  }

  let folder: string;
  try {
    folder = resolveCharacterFolder(channelDir, obs.characterId);
  } catch {
    return {
      ...baseResult,
      status: 'manual_review',
      baselineVersion: null,
      baselineIdentitySha256: null,
      baselineFingerprint: null,
      referenceId: null,
      referenceFile: null,
      referenceSha256: null,
      confidence: obs.confidence ?? 0,
      method: 'none',
      comparisons: [],
      skippedMetrics: [],
      reasons: ['character_folder_missing'],
    };
  }

  const inspection = inspectCharacterProportionBaseline(folder);
  if (inspection.status !== 'ready' || !inspection.activeBaseline) {
    return {
      ...baseResult,
      status: 'manual_review',
      baselineVersion: inspection.activeVersion,
      baselineIdentitySha256: inspection.activeBaseline?.identitySha256 ?? null,
      baselineFingerprint: inspection.baselineFingerprint,
      referenceId: null,
      referenceFile: null,
      referenceSha256: null,
      confidence: obs.confidence ?? 0,
      method: 'none',
      comparisons: [],
      skippedMetrics: [],
      reasons: [inspection.status === 'missing' ? 'baseline_missing' : 'baseline_stale', ...inspection.driftReasons],
    };
  }

  const baseline = inspection.activeBaseline;
  const tolerances = baseline.tolerances;
  const selected = selectProportionReference(folder, {
    framing: obs.framing,
    viewpoint: obs.viewpoint,
    outfit: obs.outfit,
  });

  const { metrics, extraReasons } = metricsFromInputs(imagePath, meta.width, meta.height, {
    landmarks: obs.landmarks,
    measurements: obs.measurements,
    autoProbe: obs.autoProbe,
    confidence: obs.confidence,
  });

  const reasons: string[] = [...extraReasons];
  const skippedMetrics: Array<{ metric: string; reason: string }> = [];
  const confidence = metrics?.confidence ?? obs.confidence ?? 0;
  const method = metrics?.method ?? 'none';

  const makeEval = (
    status: CharacterProportionEvaluation['status'],
    comparisons: MetricComparison[],
    finalReasons: string[],
  ): CharacterProportionEvaluation => {
    const failed = comparisons.filter(c => !c.withinTolerance);
    const primary = failed.find(c => c.metric === 'headHeightToBodyHeight')
      ?? [...failed].sort((a, b) => Math.abs(b.deviationRatio) - Math.abs(a.deviationRatio))[0];
    const usedRefId = primary?.referenceId ?? comparisons[0]?.referenceId ?? selected.reference?.id ?? null;
    const usedRefObj = baseline.references.find(r => r.id === usedRefId) ?? selected.reference;
    return {
      ...baseResult,
      status,
      baselineVersion: baseline.version,
      baselineIdentitySha256: baseline.identitySha256,
      baselineFingerprint: inspection.baselineFingerprint,
      referenceId: usedRefObj?.id ?? null,
      referenceFile: usedRefObj?.file ?? null,
      referenceSha256: usedRefObj?.sha256 ?? null,
      confidence: r3(confidence),
      method,
      comparisons,
      skippedMetrics,
      reasons: [...new Set(finalReasons)],
      ...(primary && status === 'fail'
        ? {
            recommendedCorrection: {
              primaryMetric: primary.metric,
              direction: primary.direction as 'oversized_head' | 'undersized_head',
              headScaleVsBaseline: primary.headScaleVsBaseline,
              correctionFactor: primary.correctionFactor,
              deviationPercent: primary.deviationPercent,
              adjustmentPercent: r1(Math.abs(1 - primary.correctionFactor) * 100),
              instruction: buildCorrectionInstruction(obs.characterId, primary),
            },
          }
        : {}),
    };
  };

  // Character-level disqualifying uncertainty checks BEFORE metric comparison -> never issue false pass/fail!
  if (['profile_left', 'profile_right', 'rear', 'top_down', 'worms_eye', 'unknown'].includes(obs.viewpoint)) {
    reasons.push(`uncertain_viewpoint:${obs.viewpoint}`);
    return makeEval('manual_review', [], reasons);
  }
  if (obs.perspective !== 'normal') {
    reasons.push(`perspective_distortion:${obs.perspective}`);
    return makeEval('manual_review', [], reasons);
  }
  if (obs.posture !== 'standing_upright') {
    skippedMetrics.push({ metric: 'headHeightToBodyHeight', reason: `posture_not_upright:${obs.posture}` });
    reasons.push(`posture_not_upright:${obs.posture}`);
    return makeEval('manual_review', [], reasons);
  }
  if (occlusions.some(o => ['head', 'crown_or_chin', 'foreground_object', 'other_character'].includes(o))) {
    reasons.push(`occluded:${occlusions.join(',')}`);
    return makeEval('manual_review', [], reasons);
  }
  if (obs.autoProbe && extraReasons.length > 0) {
    return makeEval('manual_review', [], reasons);
  }
  if (!metrics) {
    reasons.push('no_reliable_measurement');
    return makeEval('manual_review', [], reasons);
  }
  if (confidence < tolerances.minConfidence) {
    reasons.push(`low_confidence:${r2(confidence)}<${tolerances.minConfidence}`);
    return makeEval('manual_review', [], reasons);
  }

  const comparisons: MetricComparison[] = [];
  const fullBodyEligibleFraming = obs.framing === 'full_body' || obs.framing === 'outfit_preview';

  // Full-body / outfit_preview: primary metric headHeightToBodyHeight is REQUIRED at a comparable viewpoint.
  if (fullBodyEligibleFraming) {
    if (occlusions.includes('feet_or_legs') || occlusions.includes('torso')) {
      skippedMetrics.push({ metric: 'headHeightToBodyHeight', reason: 'full_body_occluded' });
      reasons.push('full_body_occluded');
      return makeEval('manual_review', [], reasons);
    }
    const fullRef = pickMetricReference(baseline, obs.framing, obs.viewpoint, obs.outfit, 'headHeightToBodyHeight');
    if (metrics.headHeightToBodyHeight === undefined) {
      skippedMetrics.push({ metric: 'headHeightToBodyHeight', reason: 'metric_not_measured' });
      reasons.push('full_body_primary_metric_missing');
      return makeEval('manual_review', [], reasons);
    }
    if (!fullRef || fullRef.measurements.headHeightToBodyHeight === undefined) {
      skippedMetrics.push({ metric: 'headHeightToBodyHeight', reason: `viewpoint_mismatch_no_${obs.viewpoint}_full_body_baseline` });
      reasons.push(`viewpoint_mismatch_no_${obs.viewpoint}_full_body_baseline`);
      return makeEval('manual_review', [], reasons);
    }
    comparisons.push(
      compareMetric(
        'headHeightToBodyHeight',
        fullRef,
        fullRef.measurements.headHeightToBodyHeight,
        metrics.headHeightToBodyHeight,
        tolerances.headHeightToBodyHeight,
      ),
    );
  } else {
    skippedMetrics.push({ metric: 'headHeightToBodyHeight', reason: `framing_${obs.framing}_not_full_body` });
  }

  // Head-width to shoulder-width ratio (exact matching viewpoint + ranked framing-specific reference).
  const shoulderRef = pickMetricReference(baseline, obs.framing, obs.viewpoint, obs.outfit, 'headWidthToShoulderWidth');
  if (occlusions.some(o => ['shoulders', 'bulky_garment', 'hair_covering_shoulders'].includes(o))) {
    skippedMetrics.push({ metric: 'headWidthToShoulderWidth', reason: 'shoulders_occluded_or_bulky' });
  } else if (metrics.headWidthToShoulderWidth === undefined) {
    skippedMetrics.push({ metric: 'headWidthToShoulderWidth', reason: 'metric_not_measured' });
  } else if (!shoulderRef || shoulderRef.measurements.headWidthToShoulderWidth === undefined) {
    skippedMetrics.push({ metric: 'headWidthToShoulderWidth', reason: `viewpoint_mismatch_no_${obs.viewpoint}_shoulder_baseline` });
  } else {
    comparisons.push(
      compareMetric(
        'headWidthToShoulderWidth',
        shoulderRef,
        shoulderRef.measurements.headWidthToShoulderWidth,
        metrics.headWidthToShoulderWidth,
        tolerances.headWidthToShoulderWidth,
      ),
    );
  }

  // Optional torso ratio (exact matching viewpoint + ranked framing-specific reference).
  const torsoRef = pickMetricReference(baseline, obs.framing, obs.viewpoint, obs.outfit, 'headHeightToTorsoHeight');
  if (metrics.headHeightToTorsoHeight !== undefined) {
    if (occlusions.includes('torso')) {
      skippedMetrics.push({ metric: 'headHeightToTorsoHeight', reason: 'torso_occluded' });
    } else if (!torsoRef || torsoRef.measurements.headHeightToTorsoHeight === undefined) {
      skippedMetrics.push({ metric: 'headHeightToTorsoHeight', reason: `viewpoint_mismatch_no_${obs.viewpoint}_torso_baseline` });
    } else {
      comparisons.push(
        compareMetric(
          'headHeightToTorsoHeight',
          torsoRef,
          torsoRef.measurements.headHeightToTorsoHeight,
          metrics.headHeightToTorsoHeight,
          tolerances.headHeightToTorsoHeight,
        ),
      );
    }
  }

  if (!comparisons.length) {
    reasons.push('no_comparable_visible_metric');
    for (const skip of skippedMetrics) reasons.push(`${skip.metric}:${skip.reason}`);
    return makeEval('manual_review', [], reasons);
  }

  const failed = comparisons.filter(c => !c.withinTolerance);
  if (failed.length) {
    reasons.push(...failed.map(c => `${c.metric}:${c.direction}(${c.deviationPercent > 0 ? '+' : ''}${c.deviationPercent}%)`));
    return makeEval('fail', comparisons, reasons);
  }

  return makeEval('pass', comparisons, []);
}

// ── Strict Receipt Persistence & Validation ──────────────────────

const storedReceiptSchema = z.object({
  schemaVersion: z.literal(1),
  reviewId: z.string().regex(SHA256_RE),
  reviewedAt: z.string().min(1),
  source: z.enum(['shot_image', 'outfit_preview', 'google_flow', 'external_import']),
  imagePath: z.string().min(1),
  imageSha256: z.string().regex(SHA256_RE),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  target: z.record(z.unknown()).optional(),
  characters: z.array(z.object({
    characterId: z.string().regex(SLUG_RE),
    status: z.enum(['pass', 'fail', 'manual_review', 'not_applicable']),
    baselineVersion: z.string().nullable(),
    baselineIdentitySha256: z.string().nullable(),
    baselineFingerprint: z.string().nullable().optional(),
    referenceId: z.string().nullable(),
    referenceFile: z.string().nullable(),
    referenceSha256: z.string().nullable(),
    framing: z.enum(FRAMINGS),
    viewpoint: z.enum(VIEWPOINTS),
    posture: z.enum(POSTURES),
    occlusions: z.array(z.enum(OCCLUSIONS)),
    perspective: z.enum(PERSPECTIVES),
    outfit: z.string().optional(),
    confidence: z.number().finite().min(0).max(1),
    method: z.enum(['landmarks', 'direct', 'silhouette_probe', 'none']),
    comparisons: z.array(z.record(z.unknown())),
    skippedMetrics: z.array(z.object({ metric: z.string(), reason: z.string() })),
    reasons: z.array(z.string()),
    recommendedCorrection: z.record(z.unknown()).optional(),
    outfitComparison: z.object({
      frameId: z.string(), frameSha256: z.string().regex(SHA256_RE), frameFile: z.string(),
      observations: z.array(outfitObservationSchema), mismatches: z.array(z.enum(OUTFIT_ASPECTS)), manual: z.array(z.string()),
    }).strict().optional(),
  })).min(1),
  attachments: z.array(z.record(z.unknown())).optional(),
  verdict: z.enum(['pass', 'fail', 'manual_review']),
  promotionAllowed: z.boolean(),
  previousImageSha256: z.string().regex(SHA256_RE).optional(),
  improvement: z.array(z.record(z.unknown())).optional(),
  manualResolution: z.object({
    decision: z.enum(['approve', 'reject']),
    reviewer: z.string().min(1),
    rationale: z.string().min(5),
    reviewedAt: z.string().min(1),
    imageSha256: z.string().regex(SHA256_RE),
  }).optional(),
  history: z.array(z.record(z.unknown())).optional(),
});

export function reviewReceiptPath(scopeRoot: string, imageSha256: string): string {
  return path.join(path.resolve(scopeRoot), PROPORTION_REVIEWS_DIR, `${imageSha256}.json`);
}

function validateReceiptIntegrity(parsed: unknown, expectedSha256: string): ProportionReviewReceipt | null {
  const checked = storedReceiptSchema.safeParse(parsed);
  if (!checked.success) return null;
  const receipt = checked.data as unknown as ProportionReviewReceipt;
  if (receipt.imageSha256 !== expectedSha256) return null;
  const expectedReviewId = routingHash({ imageSha256: receipt.imageSha256, verdict: receipt.verdict, characters: receipt.characters });
  if (receipt.reviewId !== expectedReviewId) return null;
  // Verify verdict matches character statuses.
  const expectedVerdict = receipt.characters.some(c => c.status === 'fail')
    ? 'fail'
    : receipt.characters.some(c => c.status === 'manual_review')
      ? 'manual_review'
      : 'pass';
  if (receipt.verdict !== expectedVerdict) return null;
  // Verify promotionAllowed is consistent with verdict and manualResolution.
  const expectedAllowed =
    receipt.verdict === 'pass'
      ? receipt.manualResolution?.decision !== 'reject'
      : receipt.verdict === 'manual_review'
        ? receipt.manualResolution?.decision === 'approve' && receipt.manualResolution.imageSha256 === expectedSha256
        : false;
  if (receipt.promotionAllowed !== expectedAllowed) return null;
  return receipt;
}

export function readProportionReview(scopeRoot: string, imageSha256: string): ProportionReviewReceipt | null {
  const file = reviewReceiptPath(scopeRoot, imageSha256);
  if (!existsSync(file)) return null;
  try {
    return validateReceiptIntegrity(JSON.parse(readFileSync(file, 'utf8')), imageSha256);
  } catch {
    return null;
  }
}

function readReceiptStatus(scopeRoot: string, imageSha256: string): { path: string; exists: boolean; valid: boolean; receipt: ProportionReviewReceipt | null } {
  const file = reviewReceiptPath(scopeRoot, imageSha256);
  if (!existsSync(file)) return { path: file, exists: false, valid: true, receipt: null };
  try {
    const receipt = validateReceiptIntegrity(JSON.parse(readFileSync(file, 'utf8')), imageSha256);
    return { path: file, exists: true, valid: receipt !== null, receipt };
  } catch {
    return { path: file, exists: true, valid: false, receipt: null };
  }
}

export function reviewImageProportions(raw: z.infer<typeof reviewProportionSchema>) {
  const args = reviewProportionSchema.parse(raw);
  const channelDir = realpathSync.native(path.resolve(args.channelDir));
  const scopeRoot = args.episodeDir ? realpathSync.native(path.resolve(args.episodeDir)) : channelDir;
  if (!withinDirectory(channelDir, scopeRoot) && scopeRoot !== channelDir) {
    throw new Error('proportion_scope_outside_channel: episodeDir must be inside channelDir');
  }

  const resolvedImage = path.isAbsolute(args.imagePath) ? path.resolve(args.imagePath) : path.resolve(scopeRoot, args.imagePath);
  if (!existsSync(resolvedImage)) {
    throw new Error(`proportion_image_missing: ${args.imagePath}`);
  }
  const realImage = realpathSync.native(resolvedImage);
  if (!withinDirectory(channelDir, realImage)) {
    throw new Error(`proportion_image_outside_channel: ${args.imagePath}`);
  }
  const meta = verifyImageFile(realImage);

  const seenChars = new Set<string>();
  for (const c of args.characters) {
    if (seenChars.has(c.characterId)) {
      throw new Error(`proportion_duplicate_character: ${c.characterId} listed more than once`);
    }
    seenChars.add(c.characterId);
  }
  if (args.characters.length > 1 && args.characters.some(c => c.autoProbe)) {
    throw new Error('proportion_autoprobe_single_subject: autoProbe is only valid for single-subject studio images; supply per-character landmarks for multi-character images');
  }

  const outfits = args.episodeDir && args.target?.shotId ? shotOutfits(scopeRoot, args.target.shotId, args.characters.map(c => c.characterId)) : [];
  const external = args.source === 'google_flow' || args.source === 'external_import';
  const attachments = args.attachments?.map(row => {
    const file = path.resolve(scopeRoot, row.file);
    if (!existsSync(file) || !withinDirectory(channelDir, realpathSync.native(file))) throw new Error('proportion_attachment_missing: ' + row.file);
    return { ...row, file: path.relative(channelDir, realpathSync.native(file)).split(path.sep).join('/'), sha256: sha256File(file) };
  });
  const evaluations = args.characters.map(obs => {
    const base = evaluateCharacterProportion(channelDir, realImage, meta, obs);
    const outfit = outfits.find(row => row.characterId === obs.characterId);
    if (!outfit) {
      // Without a frame nothing can be confirmed, but a garment the shot does not call for is still visible.
      if (obs.outfitObservations?.some(row => row.state !== 'mismatch')) throw new Error(`outfit_frame_missing: ${obs.characterId} has no approved frame for this shot. Give episodeDir and target.shotId, approve one first, or list only mismatches with the planned outfit`);
      return obs.outfitObservations ? { ...base, status: 'fail' as const,
        reasons: [...new Set([...base.reasons, ...obs.outfitObservations.map(row => `outfit_mismatch:${row.aspect}`)])] } : base;
    }
    if (base.status === 'not_applicable' && !obs.outfitObservations) return base;
    if (!outfit.frames.length) throw new Error(staleOutfitMessage(outfit));
    // Compare with the frame nearest to the view in the picture, not the one the shot plan asked for.
    const [frame] = shotOutfits(scopeRoot, args.target!.shotId!, [obs.characterId], obs)[0].frames;
    const comparison = compareOutfit(frame, obs.outfitObservations ?? [], obs);
    const sent = !external ? undefined : !attachments ? 'outfit_attachments_unreported'
      : attachments.some(row => row.role === 'wardrobe' && row.characterId === obs.characterId && outfit.frames.some(item => item.sha256 === row.sha256))
        ? undefined : 'outfit_frame_not_attached';
    const manual = [...comparison.manual, ...(sent ? [sent] : [])];
    return { ...base, outfitComparison: comparison,
      status: base.status === 'fail' || comparison.mismatches.length ? 'fail' as const : manual.length ? 'manual_review' as const
        : base.status === 'not_applicable' ? 'pass' as const : base.status,
      reasons: [...new Set([...base.reasons, ...comparison.mismatches.map(aspect => 'outfit_mismatch:' + aspect), ...manual])] };
  });
  const verdict: ProportionReviewReceipt['verdict'] = evaluations.some(e => e.status === 'fail')
    ? 'fail'
    : evaluations.some(e => e.status === 'manual_review')
      ? 'manual_review'
      : 'pass';
  const promotionAllowed = verdict === 'pass';

  // Preserve prior review history and block downgrading a prior failure to measurement-free not_applicable.
  const existingSameScope = readProportionReview(scopeRoot, meta.sha256);
  const existingChannel = scopeRoot !== channelDir ? readProportionReview(channelDir, meta.sha256) : null;
  const existingPrior = existingSameScope ?? existingChannel;
  const priorFailed = existingPrior && (existingPrior.verdict === 'fail' || existingPrior.manualResolution?.decision === 'reject');
  if (priorFailed) {
    const failedChars = new Set(existingPrior.characters.filter(c => c.status === 'fail').map(c => c.characterId));
    const downgradedToNA = evaluations.some(e => failedChars.has(e.characterId) && e.status === 'not_applicable');
    if (downgradedToNA) {
      throw new Error('proportion_review_downgrade_refused: cannot clear a prior failed proportion review using close_up or detail framing; correct the image or provide valid body measurements');
    }
    if (verdict === 'pass' && !args.supersedePriorReview) {
      throw new Error('proportion_review_supersede_required: this exact imageSha256 already has a failed/rejected proportion review; correct the image or pass supersedePriorReview:true after updating the baseline');
    }
  }

  let improvement: ProportionReviewReceipt['improvement'];
  if (args.previousImageSha256) {
    const prior = readProportionReview(scopeRoot, args.previousImageSha256)
      ?? (scopeRoot !== channelDir ? readProportionReview(channelDir, args.previousImageSha256) : null);
    if (prior) {
      const rows: NonNullable<ProportionReviewReceipt['improvement']> = [];
      for (const curr of evaluations) {
        const prev = prior.characters.find(c => c.characterId === curr.characterId);
        if (!prev) continue;
        for (const comp of curr.comparisons) {
          const prevComp = prev.comparisons.find(p => p.metric === comp.metric);
          if (!prevComp) continue;
          rows.push({
            characterId: curr.characterId,
            metric: comp.metric,
            previousHeadScale: prevComp.headScaleVsBaseline,
            currentHeadScale: comp.headScaleVsBaseline,
            relativeHeadScaleChange: r3(comp.measuredValue / prevComp.measuredValue),
            previousDeviationPercent: prevComp.deviationPercent,
            currentDeviationPercent: comp.deviationPercent,
          });
        }
      }
      if (rows.length) improvement = rows;
    }
  }

  const history: ProportionReviewHistoryEntry[] = [
    ...(existingSameScope?.history ?? []),
    ...(existingSameScope
      ? [{
          reviewId: existingSameScope.reviewId,
          reviewedAt: existingSameScope.reviewedAt,
          source: existingSameScope.source,
          verdict: existingSameScope.verdict,
          promotionAllowed: existingSameScope.promotionAllowed,
          ...(existingSameScope.manualResolution ? { manualResolution: existingSameScope.manualResolution } : {}),
        }]
      : []),
  ];

  const reviewedAt = new Date().toISOString();
  const relImagePath = path.relative(channelDir, realImage).split(path.sep).join('/');
  const receiptBody = {
    schemaVersion: 1 as const,
    reviewedAt,
    source: args.source,
    imagePath: relImagePath,
    imageSha256: meta.sha256,
    width: meta.width,
    height: meta.height,
    ...(attachments ? { attachments } : {}),
    ...(args.target ? { target: { ...args.target, ...(args.episodeDir ? { episode: path.relative(channelDir, scopeRoot).split(path.sep).join('/') } : {}) } } : {}),
    characters: evaluations,
    verdict,
    promotionAllowed,
    ...(args.previousImageSha256 ? { previousImageSha256: args.previousImageSha256 } : {}),
    ...(improvement ? { improvement } : {}),
    ...(history.length ? { history } : {}),
  };
  const reviewId = routingHash({ imageSha256: meta.sha256, verdict, characters: evaluations });
  const receipt: ProportionReviewReceipt = { ...receiptBody, reviewId };

  const file = reviewReceiptPath(scopeRoot, meta.sha256);
  atomicJson(file, receipt);

  return {
    receiptPath: file,
    receipt,
    ...(evaluations.some(e => e.outfitComparison) ? { compare: evaluations.flatMap(e => e.outfitComparison
      ? [{ characterId: e.characterId, image: realImage, frame: path.join(scopeRoot, 'storyboard', e.outfitComparison.frameFile) }] : []) } : {}),
    nextAction: evaluations.some(e => e.outfitComparison?.mismatches.length)
      ? 'The clothing or visible build differs from the approved frame. Run character_proportion action:"plan_correction" (or shot_image with editExisting:true, fixOutfit:true), then review the new file with previousImageSha256.'
      : verdict === 'fail'
      ? 'Image is out of spec and blocked from video promotion. Run character_proportion action:"plan_correction" (or shot_image with editExisting:true, fixProportion:true) to adjust head/body scale while preserving facial identity, outfit and composition, then re-review the new file.'
      : verdict === 'manual_review'
        ? 'Measurement is uncertain (e.g. profile, occlusion, posture, perspective, or missing baseline) and blocked from automatic video promotion. Inspect the actual image and record character_proportion action:"resolve_manual" (approve or reject with rationale), or revise the image.'
        : 'All visible characters match their approved proportion baselines; image is eligible for video promotion.',
  };
}

// ── Action 5: Resolve Manual Review ──────────────────────────────

export const resolveManualReviewSchema = z.object({
  action: z.literal('resolve_manual'),
  channelDir: z.string().min(1),
  episodeDir: z.string().min(1).optional(),
  imagePath: z.string().min(1),
  imageSha256: z.string().regex(SHA256_RE),
  decision: z.enum(['approve', 'reject']),
  reviewer: z.string().trim().min(1).max(200),
  rationale: z.string().trim().min(5).max(2000),
}).strict();

export function resolveManualProportionReview(raw: z.infer<typeof resolveManualReviewSchema>) {
  const args = resolveManualReviewSchema.parse(raw);
  const channelDir = realpathSync.native(path.resolve(args.channelDir));
  const scopeRoot = args.episodeDir ? realpathSync.native(path.resolve(args.episodeDir)) : channelDir;
  const resolvedImage = path.isAbsolute(args.imagePath) ? path.resolve(args.imagePath) : path.resolve(scopeRoot, args.imagePath);
  if (!existsSync(resolvedImage)) throw new Error(`proportion_image_missing: ${args.imagePath}`);
  const realImage = realpathSync.native(resolvedImage);
  if (!withinDirectory(channelDir, realImage)) throw new Error(`proportion_image_outside_channel: ${args.imagePath}`);
  const actualSha = sha256File(realImage);
  if (actualSha !== args.imageSha256) {
    throw new Error('proportion_review_stale: image bytes changed since the proportion review; re-run character_proportion action:"review"');
  }

  const file = reviewReceiptPath(scopeRoot, args.imageSha256);
  const receipt = readProportionReview(scopeRoot, args.imageSha256);
  if (!receipt) {
    throw new Error('proportion_review_missing: run character_proportion action:"review" before resolving manual review');
  }
  if (receipt.verdict === 'fail') {
    throw new Error('proportion_out_of_spec_requires_correction: cannot approve an out-of-spec image via resolve_manual; run plan_correction and re-review the corrected image');
  }
  if (receipt.verdict !== 'manual_review') {
    throw new Error(`proportion_manual_resolution_unneeded: review verdict is already ${receipt.verdict}`);
  }

  receipt.manualResolution = {
    decision: args.decision,
    reviewer: args.reviewer,
    rationale: args.rationale,
    reviewedAt: new Date().toISOString(),
    imageSha256: actualSha,
  };
  receipt.promotionAllowed = args.decision === 'approve';
  atomicJson(file, receipt);
  return { receiptPath: file, receipt };
}

// ── Action 6: Plan Proportion Correction ─────────────────────────

export const planCorrectionSchema = z.object({
  action: z.literal('plan_correction'),
  channelDir: z.string().min(1),
  episodeDir: z.string().min(1).optional(),
  imagePath: z.string().min(1),
  characterIds: z.array(z.string().regex(SLUG_RE)).min(1).optional()
    .describe('Optional subset of characters to adjust; defaults to all failed or rejected characters from the saved review'),
  preserveDetails: z.string().trim().min(1).max(1000).optional(),
}).strict();

const outfitOnly = (receipt: ProportionReviewReceipt | null, id: string) =>
  !!receipt?.characters.some(c => c.characterId === id && c.outfitComparison?.mismatches.length && !c.recommendedCorrection);

function registeredFacePath(folder: string): string | null {
  const file = path.join(folder, 'panels.json');
  const face = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).panels as Record<string, { file?: string }> | undefined)?.face?.file : undefined;
  return face ? safeLocalFile(folder, face) : null;
}

export function planProportionCorrection(raw: z.infer<typeof planCorrectionSchema>) {
  const args = planCorrectionSchema.parse(raw);
  const channelDir = realpathSync.native(path.resolve(args.channelDir));
  const scopeRoot = args.episodeDir ? realpathSync.native(path.resolve(args.episodeDir)) : channelDir;
  const resolvedImage = path.isAbsolute(args.imagePath) ? path.resolve(args.imagePath) : path.resolve(scopeRoot, args.imagePath);
  if (!existsSync(resolvedImage)) throw new Error(`proportion_image_missing: ${args.imagePath}`);
  const realImage = realpathSync.native(resolvedImage);
  if (!withinDirectory(channelDir, realImage)) throw new Error(`proportion_image_outside_channel: ${args.imagePath}`);
  const meta = verifyImageFile(realImage);

  const receipt = readProportionReview(scopeRoot, meta.sha256)
    ?? (scopeRoot !== channelDir ? readProportionReview(channelDir, meta.sha256) : null);

  const targetIds = args.characterIds ?? (receipt
    ? receipt.characters.filter(c => c.status === 'fail' || (c.status === 'manual_review' && receipt.manualResolution?.decision === 'reject')).map(c => c.characterId)
    : []);

  if (!targetIds.length) {
    throw new Error('proportion_correction_no_targets: no out-of-spec or rejected character found in the saved review; pass characterIds explicitly or run character_proportion action:"review" first');
  }

  const inputs: Array<{ index: number; role: string; characterId?: string; path: string; purpose: string }> = [
    {
      index: 1,
      role: 'candidate_source',
      path: realImage,
      purpose: 'The current image to edit. Preserve its exact composition, camera framing, pose, expression, outfit, lighting, background and all unaffected people, except for the corrections below.',
    },
  ];
  const adjustments: string[] = [];

  let headFixes = 0, outfitFixes = 0;
  for (const characterId of targetIds) {
    const folder = resolveCharacterFolder(channelDir, characterId);
    const evalRow = receipt?.characters.find(c => c.characterId === characterId);
    if (evalRow?.outfitComparison?.mismatches.length) {
      outfitFixes++;
      const { frame, comparison } = comparedOutfit(scopeRoot, receipt!, characterId);
      const frameIdx = inputs.length + 1;
      inputs.push({ index: frameIdx, role: 'outfit_frame', characterId, path: frame.path, purpose: outfitPurpose(frame) + '.' });
      const face = !evalRow.recommendedCorrection && registeredFacePath(folder);
      if (face) inputs.push({ index: frameIdx + 1, role: 'face_identity', characterId, path: face, purpose: `Registered face of ${characterId}. Keep this face and hair.` });
      adjustments.push(outfitCorrection(frame, comparison, 'Image ' + frameIdx, face ? 'Image ' + (frameIdx + 1) : undefined));
      if (!evalRow.recommendedCorrection) continue;
    }
    if (evalRow && !evalRow.recommendedCorrection && !evalRow.outfitComparison && evalRow.reasons.some(reason => reason.startsWith('outfit_mismatch:')))
      throw new Error(`outfit_frame_missing: ${characterId} has no approved frame to correct from. Approve one, or use shot_image editExisting with a prompt that names the garment to change`);
    headFixes++;
    const selected = selectProportionReference(folder, {
      framing: evalRow?.framing ?? 'full_body',
      viewpoint: evalRow?.viewpoint ?? 'front',
      outfit: evalRow?.outfit,
    });
    if (selected.status !== 'ready' || !selected.absolutePath || !selected.version) {
      throw new Error(`proportion_baseline_required: ${characterId} needs a current approved proportion baseline before planning correction`);
    }
    if (
      evalRow &&
      (evalRow.baselineVersion !== selected.version ||
        (evalRow.baselineFingerprint && selected.baselineFingerprint && evalRow.baselineFingerprint !== selected.baselineFingerprint))
    ) {
      throw new Error(`proportion_review_stale: ${characterId} baseline changed since the saved review (${evalRow.baselineVersion}->${selected.version}); re-run character_proportion action:"review" before planning correction`);
    }

    const propIdx = inputs.length + 1;
    inputs.push({
      index: propIdx,
      role: 'proportion_baseline',
      characterId,
      path: selected.absolutePath,
      purpose: `Approved proportion baseline (${selected.version}) for ${characterId}: match this exact head-to-body and head-to-shoulder scale.`,
    });

    const facePath = registeredFacePath(folder);
    let faceIdx: number | undefined;
    if (facePath) {
      faceIdx = inputs.length + 1;
      inputs.push({
        index: faceIdx,
        role: 'face_identity',
        characterId,
        path: facePath,
        purpose: `Registered face panel for ${characterId}: preserve exact facial likeness, features and hair while rescaling the head to Image ${propIdx}.`,
      });
    }

    const directive = evalRow?.recommendedCorrection?.instruction
      ?? `For ${characterId}: adjust only the head-to-body and head-to-shoulder scale to match Image ${propIdx} (${selected.promptGuidance}).`;
    adjustments.push(
      `${directive} Reference Image ${propIdx} for exact head-to-body proportion${faceIdx ? ` and Image ${faceIdx} to keep ${characterId}'s exact facial identity and hair` : ''}.`,
    );
  }

  const prompt = [
    outfitFixes ? 'Edit Image 1. Change only the parts listed below.' : 'Edit Image 1 to correct character head-to-body proportion ONLY.',
    ...inputs.map(item => `Image ${item.index}: ${item.purpose}`),
    outfitFixes ? 'Required corrections:' : 'Required proportion corrections:',
    ...adjustments.map(line => `- ${line}`),
    outfitFixes ? keepOthers((receipt?.characters ?? []).map(c => c.characterId).filter(id => !targetIds.includes(id))) :
    'Strict invariants (DO NOT CHANGE): preserve exact facial likeness and hair, exact outfit/garment cut/fabric/collar/layers/colors, exact body pose, expression, camera angle, framing, horizon, lighting, background and every other person.',
    args.preserveDetails ? `Additional invariants: ${args.preserveDetails}` : '',
    'Keep the image clean with no text, labels or watermarks.',
  ].filter(Boolean).join('\n');

  const dir = path.dirname(realImage);
  const ext = path.extname(realImage) || '.png';
  const base = path.basename(realImage, ext).replace(/-propfix-v\d+$/, '');
  let v = 1;
  while (existsSync(path.join(dir, `${base}-propfix-v${v}${ext}`))) v++;
  const suggestedOutputPath = path.join(dir, `${base}-propfix-v${v}${ext}`);

  // Only emit shot_image editExisting hint for start/end frames (never mislead guide frames into editing start).
  const shotImageEditHint = receipt?.target?.shotId && receipt.target.frame !== 'guide' && receipt.target.guideFrame === undefined
    ? {
        tool: 'shot_image',
        args: {
          id: receipt.target.shotId,
          editExisting: true,
          ...(headFixes ? { fixProportion: true, proportionCharacters: targetIds.filter(id => !outfitOnly(receipt, id)) } : {}),
          ...(outfitFixes ? { fixOutfit: true, outfitCharacters: targetIds.filter(id => receipt?.characters.some(c => c.characterId === id && c.outfitComparison?.mismatches.length)) } : {}),
          frame: receipt.target.frame === 'end' ? 'end' : 'start',
        },
      }
    : undefined;

  return {
    sourceImagePath: realImage,
    sourceImageSha256: meta.sha256,
    targetCharacters: targetIds,
    inputs: inputs.map(i => i.path),
    inputRoles: inputs,
    prompt,
    suggestedOutputPath,
    ...(shotImageEditHint ? { shotImageEditHint } : {}),
    nextStep: `Generate the corrected image using the ordered inputs (${shotImageEditHint ? 'via the shot_image edit in shotImageEditHint, ' : ''}or Google Flow / saved image route), save as a new versioned file (${suggestedOutputPath}), and re-run character_proportion action:"review" with previousImageSha256:"${meta.sha256}" before promoting to video.`,
  };
}

// ── Video Promotion Gate (Shared by video-routing.ts, flow-session.ts, flow-inputs.ts) ──

export interface ProportionGateIssue {
  code:
    | 'proportion_out_of_spec'
    | 'proportion_manual_review_required'
    | 'proportion_review_required'
    | 'proportion_review_stale';
  shotId?: string;
  role: string;
  imagePath: string;
  imageSha256: string;
  characters: string[];
  message: string;
}

export interface ProportionGateResult {
  status: 'ready' | 'blocked';
  issues: ProportionGateIssue[];
  evidenceFiles: Record<string, string | null>;
}

const HEAD_ONLY_SHOT_SIZES = new Set(['cu', 'choker', 'ecu', 'reaction', 'insert', 'close-up', 'extreme-close-up']);
const TINY_DISTANT_SHOT_SIZES = new Set(['els', 'ews']);

function isBodiedFraming(card: Record<string, unknown>, guide?: Record<string, unknown>): boolean {
  const guideFraming = (guide?.framing ?? {}) as { size?: string };
  const shot = (card.shot ?? {}) as { size?: string };
  const visual = (card.visual ?? {}) as { camera?: { view?: { subjectType?: string } } };
  if (guideFraming.size) {
    const s = String(guideFraming.size).toLowerCase();
    return !HEAD_ONLY_SHOT_SIZES.has(s) && !TINY_DISTANT_SHOT_SIZES.has(s);
  }
  if (['object', 'detail'].includes(String(visual.camera?.view?.subjectType ?? '').toLowerCase())) return false;
  const shotSize = String(shot.size ?? '').toLowerCase();
  if (HEAD_ONLY_SHOT_SIZES.has(shotSize) || TINY_DISTANT_SHOT_SIZES.has(shotSize)) return false;
  return true;
}

function knownBoardCharacters(board: Record<string, unknown>): { all: Set<string>; voiceOnly: Set<string> } {
  const doc = (board.SB_DOC ?? {}) as { characters?: unknown };
  const chars = Array.isArray(doc.characters)
    ? doc.characters
    : Object.entries((doc.characters ?? {}) as Record<string, unknown>).map(([id, c]) => ({ ...(c as object), id }));
  const all = new Set<string>();
  const voiceOnly = new Set<string>();
  for (const c of chars) {
    const id = String((c as { id?: unknown })?.id ?? '');
    if (!SLUG_RE.test(id)) continue;
    all.add(id);
    if ((c as { voiceOnly?: boolean })?.voiceOnly) voiceOnly.add(id);
  }
  return { all, voiceOnly };
}

function visibleShotCharacters(
  board: Record<string, unknown>,
  card: Record<string, unknown>,
  guide?: Record<string, unknown>,
): string[] {
  const { all: knownCast, voiceOnly } = knownBoardCharacters(board);
  const visual = (card.visual ?? {}) as Record<string, unknown>;
  const rawList = (v: unknown): string[] =>
    (Array.isArray(v) ? v : v ? [v] : [])
      .map(entry => (typeof entry === 'string' ? entry : String((entry as { id?: unknown })?.id ?? '')))
      .filter(Boolean);

  // Respect an explicitly specified guide.visibleSubjects list (including empty [] for an empty guide).
  if (guide && Array.isArray(guide.visibleSubjects)) {
    const regionActors = Array.isArray(guide.visibleRegions)
      ? (guide.visibleRegions as Array<{ actor?: string }>).map(r => String(r?.actor ?? '')).filter(Boolean)
      : [];
    const guidePeople = new Set<string>();
    for (const id of [...rawList(guide.visibleSubjects), ...regionActors]) {
      if (!SLUG_RE.test(id) || voiceOnly.has(id)) continue;
      if (knownCast.size === 0 || knownCast.has(id)) guidePeople.add(id);
    }
    return [...guidePeople];
  }

  const narration = Array.isArray(card.narration) ? (card.narration as Array<{ delivery?: string; speaker?: string }>) : [];
  const locationFrame = (visual.locationFrame ?? {}) as { headed?: unknown };
  const ids = new Set<string>([
    ...rawList(visual.character),
    ...rawList(visual.characters),
    ...rawList(visual.bystanders),
    ...rawList(card.characters),
    ...rawList(locationFrame.headed),
    ...narration.filter(l => l?.delivery === 'on_screen').map(l => String(l.speaker ?? '')),
    ...(Array.isArray(visual.characterInputs)
      ? (visual.characterInputs as Array<{ character?: string; visibility?: string }>)
          .filter(c => c.visibility !== 'hands_only')
          .map(c => String(c.character ?? ''))
      : []),
  ]);
  for (const id of [...ids]) {
    if (!SLUG_RE.test(id) || voiceOnly.has(id)) ids.delete(id);
  }
  return [...ids];
}

/**
 * Walk upward from an episode directory (or a nested production copy like
 * `<channel>/episodes/<topic>/.work/retake`) to find the channel directory,
 * the owning episode directory, and all ordered receipt scopes.
 */
export function resolveEpisodeScopes(episodeDir: string): {
  channelDir: string | null;
  owningEpisodeDir: string | null;
  scopeRoots: string[];
} {
  let cursor = realpathSync.native(path.resolve(episodeDir));
  const original = cursor;
  let channelDir: string | null = null;
  let owningEpisodeDir: string | null = null;

  for (let depth = 0; depth < 12; depth++) {
    const parent = path.dirname(cursor);
    if (path.basename(parent) === 'episodes') {
      owningEpisodeDir = cursor;
      channelDir = path.dirname(parent);
      break;
    }
    if (parent === cursor) break;
    cursor = parent;
  }

  if (!channelDir) {
    // Fallback: look for an ancestor containing assets/characters/ so standalone layouts cannot bypass the gate.
    cursor = original;
    for (let depth = 0; depth < 8; depth++) {
      if (existsSync(path.join(cursor, 'assets', 'characters'))) {
        channelDir = cursor;
        break;
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }

  const scopeRoots = [...new Set([original, owningEpisodeDir, channelDir].filter((x): x is string => Boolean(x)))];
  return { channelDir, owningEpisodeDir, scopeRoots };
}

function isCanonicalExemptSheet(channelDir: string, realImage: string): boolean {
  const charsRoot = path.join(channelDir, 'assets', 'characters');
  if (!withinDirectory(charsRoot, realImage)) return false;
  const rel = path.relative(charsRoot, realImage).split(path.sep);
  const charId = rel[0];
  if (!charId || !SLUG_RE.test(charId)) return false;
  const folder = path.join(charsRoot, charId);

  // Registered canonical panels (face, front, side, back, msr) and flow-turnaround.png are character sheet inputs.
  const panelsFile = path.join(folder, 'panels.json');
  if (existsSync(panelsFile)) {
    try {
      const panels = (JSON.parse(readFileSync(panelsFile, 'utf8')).panels ?? {}) as Record<string, { file?: string; purpose?: string }>;
      for (const [slot, entry] of Object.entries(panels)) {
        if (!['face', 'front', 'side', 'back', 'msr'].includes(slot)) continue;
        if (entry?.purpose && entry.purpose !== 'character_reference') continue;
        const f = entry?.file ? safeLocalFile(folder, entry.file) : null;
        if (f && f === realImage) return true;
      }
    } catch { /* ignore */ }
  }
  const turnaround = safeLocalFile(folder, 'flow-turnaround.png');
  if (turnaround && turnaround === realImage) return true;
  if (path.basename(realImage).startsWith('sheet-') && path.dirname(realImage) === realpathSync.native(folder)) return true;

  // Active approved proportion baseline references are anchors themselves, not candidates.
  const inspection = inspectCharacterProportionBaseline(folder);
  if (inspection.status === 'ready' && inspection.activeBaseline) {
    for (const ref of inspection.activeBaseline.references) {
      const f = safeLocalFile(folder, ref.file);
      if (f && f === realImage) return true;
    }
  }
  return false;
}

/**
 * Evaluate a single candidate image across all applicable receipt scopes.
 * Follows symlinks (checking channel containment), validates receipt integrity,
 * resolves cross-scope conflicts conservatively (rejections/newer failures win),
 * and preserves legacy compatibility for characters without proportion-references.json.
 */
export function checkOneImageAgainstGate(params: {
  channelDir: string;
  scopeRoots: string[];
  imageFile: string;
  role: string;
  shotId?: string;
  characterIds: string[];
  bodied: boolean;
  evidenceFiles: Record<string, string | null>;
  outfits?: CharacterOutfit[];
}): ProportionGateIssue | null {
  const outfits = params.bodied && !params.role.startsWith('costume:') ? params.outfits ?? [] : [];
  const { channelDir, scopeRoots, imageFile, role, shotId, characterIds, bodied, evidenceFiles } = params;
  const realChannel = realpathSync.native(path.resolve(channelDir));

  // Track character baselines, identity files, and reference files for evidence guard & freshness.
  const baselinedChars: Array<{ id: string; inspection: BaselineInspection }> = [];
  for (const id of characterIds) {
    if (!SLUG_RE.test(id)) continue;
    const folder = path.join(realChannel, 'assets', 'characters', id);
    const manifestPath = path.join(folder, PROPORTION_MANIFEST_FILE);
    const identityPath = path.join(folder, 'identity.md');
    if (existsSync(manifestPath)) {
      evidenceFiles[manifestPath] = sha256File(manifestPath);
      if (existsSync(identityPath)) evidenceFiles[identityPath] = sha256File(identityPath);
      const inspection = inspectCharacterProportionBaseline(folder);
      if (inspection.activeBaseline) {
        for (const ref of inspection.activeBaseline.references) {
          const refFile = safeLocalFile(folder, ref.file);
          evidenceFiles[refFile ?? path.join(folder, ref.file)] = refFile ? sha256File(refFile) : null;
        }
      }
      baselinedChars.push({ id, inspection });
    } else {
      evidenceFiles[manifestPath] = null;
    }
  }

  // Follow symlinks just like downstream video resolvers, enforcing channel containment.
  let realImage: string;
  try {
    realImage = realpathSync.native(imageFile);
    if (!withinDirectory(realChannel, realImage) || !statSync(realImage).isFile()) {
      if (bodied && baselinedChars.length) {
        return {
          code: 'proportion_review_required',
          shotId,
          role,
          imagePath: imageFile,
          imageSha256: '',
          characters: baselinedChars.map(b => b.id),
          message: `proportion_review_required: ${shotId ?? role} (${imageFile}) is unreadable or outside the channel directory`,
        };
      }
      return null;
    }
  } catch {
    if (bodied && baselinedChars.length) {
      return {
        code: 'proportion_review_required',
        shotId,
        role,
        imagePath: imageFile,
        imageSha256: '',
        characters: baselinedChars.map(b => b.id),
        message: `proportion_review_required: ${shotId ?? role} (${imageFile}) is missing or unreadable`,
      };
    }
    return null;
  }

  // Canonical character sheets and approved baseline anchors are not candidate images.
  if (isCanonicalExemptSheet(realChannel, realImage)) return null;

  const imageSha256 = sha256File(realImage);
  // An approved wardrobe attachment never exempts a start, end or group picture.
  if (role === 'wardrobe' && characterIds.length === 1 && params.outfits?.some(row =>
    row.characterId === characterIds[0] && row.frames.some(frame => frame.path === realImage && frame.sha256 === imageSha256))) return null;
  const relPath = path.relative(realChannel, realImage).split(path.sep).join('/');

  // Inspect ALL scope receipt paths (recording absent higher-priority paths in evidenceFiles too!).
  const statuses = scopeRoots.map(root => readReceiptStatus(root, imageSha256));
  for (const st of statuses) {
    evidenceFiles[st.path] = st.exists ? sha256File(st.path) : null;
  }

  const invalid = statuses.find(st => st.exists && !st.valid);
  if (invalid) {
    return {
      code: 'proportion_review_stale',
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: characterIds,
      message: `proportion_review_stale: ${shotId ?? role} (${relPath}) has a corrupted or inconsistent proportion review receipt at ${invalid.path}; re-run character_proportion action:"review"`,
    };
  }

  const validReceipts = statuses.map(st => st.receipt).filter((r): r is ProportionReviewReceipt => r !== null);

  // Resolve conflicting receipts across scopes deterministically:
  // Any hard fail or manual rejection across ANY scope blocks unless a newer receipt in a scope superseded it AFTER its timestamp;
  // more strictly, if ANY scope has a newer rejection/fail than the newest pass, OR any scope holds an active fail/reject, block!
  if (validReceipts.length) {
    const byTimeDesc = [...validReceipts].sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt));
    const failing = byTimeDesc.find(r => r.verdict === 'fail' || r.manualResolution?.decision === 'reject');
    const passing = byTimeDesc.find(r => r.promotionAllowed);
    const chosen = failing && (!passing || Date.parse(failing.reviewedAt) >= Date.parse(passing.reviewedAt))
      ? failing
      : byTimeDesc[0];

    // Legacy compatibility (P2-5): if NO visible character has opted into proportion-references.json
    // AND the receipt is only a `baseline_missing` advisory manual_review (not a hard fail or explicit rejection),
    // do not block the legacy channel merely for running an advisory review.
    const isLegacyAdvisoryOnly =
      baselinedChars.length === 0 &&
      chosen.verdict === 'manual_review' &&
      !chosen.manualResolution &&
      chosen.characters.every(c => c.status === 'not_applicable' || (c.status === 'manual_review' && c.reasons.includes('baseline_missing') && !c.reasons.some(reason => reason.startsWith('outfit_'))));

    if (isLegacyAdvisoryOnly && !outfits.length) return null;

    if (chosen.verdict === 'fail' || chosen.manualResolution?.decision === 'reject') {
      const flagged = chosen.characters.filter(c => c.status === 'fail').map(c => c.characterId);
      return {
        code: 'proportion_out_of_spec',
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: flagged.length ? flagged : characterIds,
        message: `proportion_out_of_spec: ${shotId ?? role} (${relPath}) failed character proportion review (${flagged.join(', ') || characterIds.join(', ')}); correct with character_proportion plan_correction / shot_image ${['fixProportion', 'fixOutfit'].filter((_, i) => chosen.characters.some(c => i ? c.outfitComparison?.mismatches.length : c.status === 'fail' && (c.recommendedCorrection || !c.reasons.some(reason => reason.startsWith('outfit_mismatch:'))))).join(' and ') || 'editExisting with a prompt naming the change'} and re-review before promoting to video`,
      };
    }

    if (!isLegacyAdvisoryOnly && chosen.verdict === 'manual_review' && (!chosen.promotionAllowed || chosen.manualResolution?.decision !== 'approve' || chosen.manualResolution.imageSha256 !== imageSha256)) {
      const pending = chosen.characters.filter(c => c.status === 'manual_review').map(c => c.characterId);
      return {
        code: 'proportion_manual_review_required',
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: pending.length ? pending : characterIds,
        message: `proportion_manual_review_required: ${shotId ?? role} (${relPath}) has uncertain proportion measurements (${pending.join(', ') || characterIds.join(', ')}); inspect and resolve with character_proportion action:"resolve_manual" before promoting to video`,
      };
    }

    // Verify receipt covers every baselined visible character, matches their current active baseline fingerprint,
    // and does NOT exempt a bodied picture with a measurement-free detail/close_up not_applicable row (P0-3)!
    if (bodied && baselinedChars.length) {
      const staleChars: string[] = [];
      for (const { id, inspection } of baselinedChars) {
        const evalRow = chosen.characters.find(c => c.characterId === id);
        if (!evalRow) {
          staleChars.push(`${id}(not_in_review)`);
          continue;
        }
        if (evalRow.status === 'not_applicable') {
          staleChars.push(`${id}(bodied_picture_cannot_use_${evalRow.framing}_exemption)`);
          continue;
        }
        if (inspection.status !== 'ready' || !inspection.activeBaseline) {
          staleChars.push(`${id}(baseline_stale)`);
          continue;
        }
        if (
          evalRow.baselineVersion !== inspection.activeBaseline.version ||
          evalRow.baselineIdentitySha256 !== inspection.activeBaseline.identitySha256 ||
          (inspection.baselineFingerprint && evalRow.baselineFingerprint && evalRow.baselineFingerprint !== inspection.baselineFingerprint)
        ) {
          staleChars.push(`${id}(baseline_updated:${evalRow.baselineVersion}->${inspection.activeBaseline.version})`);
        }
      }
      if (staleChars.length) {
        return {
          code: 'proportion_review_stale',
          shotId,
          role,
          imagePath: relPath,
          imageSha256,
          characters: baselinedChars.map(b => b.id),
          message: `proportion_review_stale: ${shotId ?? role} (${relPath}) review does not satisfy current approved proportion baselines (${staleChars.join(', ')}); re-run character_proportion action:"review"`,
        };
      }
    }
    const unproven = outfits.filter(row => !row.frames.some(frame =>
      frame.sha256 === chosen.characters.find(c => c.characterId === row.characterId)?.outfitComparison?.frameSha256));
    if (unproven.length) {
      return {
        code: 'proportion_review_stale',
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: unproven.map(row => row.characterId),
        message: `proportion_review_stale: ${shotId ?? role} (${relPath}) was not compared with the current outfit frame of ${unproven.map(row => row.characterId).join(', ')}. ` +
          (unproven.find(row => !row.frames.length) ? staleOutfitMessage(unproven.find(row => !row.frames.length)!) : 'Re-run character_proportion action:"review" with target.shotId and outfitObservations'),
      };
    }
    return null;
  }

  // No review receipt yet: gate whenever this is a bodied picture AND at least one visible character
  // has registered proportion-references.json (preserving 100% backward compatibility for legacy channels).
  if (bodied && baselinedChars.length) {
    return {
      code: 'proportion_review_required',
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: baselinedChars.map(b => b.id),
      message: `proportion_review_required: ${shotId ?? role} (${relPath}) shows character(s) with approved proportion baselines (${baselinedChars.map(b => b.id).join(', ')}) and has no proportion review for sha256 ${imageSha256.slice(0, 12)}; run character_proportion action:"review" before promoting to video`,
    };
  }

  if (outfits.length) {
    const ids = outfits.map(row => row.characterId);
    return {
      code: 'proportion_review_required',
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: ids,
      message: `proportion_review_required: ${shotId ?? role} (${relPath}) shows ${ids.join(', ')}, whose clothing has an approved frame, and has no review for sha256 ${imageSha256.slice(0, 12)}; run character_proportion action:"review" with target.shotId and outfitObservations`,
    };
  }

  return null;
}

/** Check a single costume prop sheet image during Flow sheet inventory / sync. */
export function checkCostumePictureForSync(
  channelDir: string,
  episodeDir: string,
  imageFile: string,
  wearerId: string,
  propId: string,
): ProportionGateIssue | null {
  const { scopeRoots } = resolveEpisodeScopes(episodeDir);
  const evidenceFiles: Record<string, string | null> = {};
  return checkOneImageAgainstGate({
    channelDir,
    scopeRoots,
    imageFile,
    role: `costume:${propId}`,
    characterIds: [wearerId],
    bodied: true,
    evidenceFiles,
  });
}

function boardPropsList(board: Record<string, unknown>): Array<Record<string, unknown>> {
  const raw = (board.SB_DOC as { props?: unknown } | undefined)?.props;
  if (Array.isArray(raw)) return raw.filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'));
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>).map(([id, entry]) => ({
      ...(entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}),
      id,
    }));
  }
  return [];
}

/**
 * Evaluate video-promotion proportion readiness for storyboard shots and ALL resolved provider inputs:
 * - Shot openings (`referenceImage`, `visual.frames.start`, `visual.bg`, `scene.frames.start`, `part.frames.start`),
 * - Endings (`visual.frames.end`, `scene.frames.end`, `part.frames.end`),
 * - Guide frames (using per-guide `visibleSubjects` and `framing.size`),
 * - Timeline / keyframe images and `visual.references` (`video`/`both`),
 * - Versioned costume prop sheets via `currentPropPicture()` (including `endProps`, `propUsage`, `worn`, `shotIds`),
 * - Any resolved provider inputs passed from `video_plan`, `video_approve`, `video_execute`, or `flow_session`.
 */
export function evaluateBoardProportionGate(
  episodeDir: string,
  board: Record<string, unknown>,
  shotIds?: string[],
  resolvedInputs: ResolvedVideoPicture[] = [],
): ProportionGateResult {
  const { channelDir, scopeRoots } = resolveEpisodeScopes(episodeDir);
  if (!channelDir) return { status: 'ready', issues: [], evidenceFiles: {} };

  const boardDir = path.join(path.resolve(episodeDir), 'storyboard');
  const cards = (Array.isArray(board.SCENES) ? board.SCENES : []) as Array<Record<string, unknown>>;
  const selectedCards = shotIds?.length
    ? cards.filter(c => typeof c.id === 'string' && shotIds.includes(c.id))
    : cards;

  const structureScenes = (Array.isArray((board.STRUCTURE as { scenes?: unknown } | undefined)?.scenes)
    ? (board.STRUCTURE as { scenes: Array<Record<string, unknown>> }).scenes
    : []);
  const props = boardPropsList(board);
  const issues: ProportionGateIssue[] = [];
  const evidenceFiles: Record<string, string | null> = {};
  const checked = new Set<string>();
  // A production copy reads the frames approved in the episode that owns it.
  const outfitRoot = scopeRoots.find(root => existsSync(path.join(root, 'storyboard', OUTFIT_FRAMES_FILE)));
  if (outfitRoot) {
    const file = path.join(outfitRoot, 'storyboard', OUTFIT_FRAMES_FILE);
    evidenceFiles[file] = sha256File(file);
  }
  const clipOf = outfitRoot ? clipResolver(outfitRoot, board as OutfitBoard) : undefined;
  const outfitCache = new Map<string, CharacterOutfit[]>();
  const outfitsFor = (shotId: string | undefined, ids: string[]) => {
    if (!outfitRoot || !shotId) return undefined;
    const key = shotId + ':' + [...ids].sort().join(',');
    if (!outfitCache.has(key)) outfitCache.set(key, outfitsForShot(outfitRoot, board as OutfitBoard, shotId, ids, {}, clipOf));
    return outfitCache.get(key);
  };

  // Providers repeat guide pictures as opening frames, keyframes and raw references.
  // Each selected guide gets its own visibility and framing check below, even if several share a path.
  const guideOwners = new Map<string, Set<string>>();
  for (const card of selectedCards) {
    if (!card.id || card.type === 'outro' || card.type === 'broll') continue;
    const guides = (card.visual as { guideFrames?: Array<{ path?: string }> } | undefined)?.guideFrames;
    if (!Array.isArray(guides)) continue;
    for (const guide of guides) {
      if (typeof guide?.path !== 'string' || !guide.path.trim()) continue;
      const file = path.resolve(boardDir, guide.path);
      const owners = guideOwners.get(file) ?? new Set<string>();
      owners.add(String(card.id));
      guideOwners.set(file, owners);
    }
  }

  const checkPic = (
    role: string,
    rawPath: unknown,
    shotId: string | undefined,
    characterIds: string[],
    bodied: boolean,
    aliases?: string[],
  ) => {
    if (typeof rawPath !== 'string' || !rawPath.trim()) return;
    const abs = path.resolve(boardDir, rawPath);
    const owners = guideOwners.get(abs);
    if (owners && aliases?.some(id => owners.has(id))) return;
    const key = `${shotId ?? ''}:${role}:${abs}:${bodied}:${[...characterIds].sort().join(',')}`;
    if (checked.has(key)) return;
    checked.add(key);
    if (!characterIds.length) return;
    const issue = checkOneImageAgainstGate({
      channelDir,
      scopeRoots,
      imageFile: abs,
      role,
      shotId,
      characterIds,
      bodied,
      evidenceFiles,
      outfits: outfitsFor(shotId, characterIds),
    });
    if (issue) issues.push(issue);
  };

  const sceneUnionCast = new Map<number, { cast: Set<string>; bodied: boolean }>();

  for (const card of selectedCards) {
    const shotId = String(card.id ?? '');
    if (!shotId || card.type === 'outro' || card.type === 'broll') continue;
    const cast = visibleShotCharacters(board, card);
    const bodied = isBodiedFraming(card);
    const visual = (card.visual ?? {}) as Record<string, unknown>;
    const frames = (visual.frames ?? {}) as {
      start?: string;
      end?: string;
      endProps?: unknown;
      keyframes?: Array<{ image?: string }>;
      storyboardKeyframes?: Array<{ file?: string }>;
    };
    const guides = (Array.isArray(visual.guideFrames) ? visual.guideFrames : []) as Array<Record<string, unknown>>;
    const timelineImages = Array.isArray((card.timeline as { images?: unknown } | undefined)?.images)
      ? ((card.timeline as { images: Array<{ path?: string; role?: string }> }).images)
      : [];
    const videoRefs = (Array.isArray(visual.references) ? visual.references : []) as Array<{
      id?: string;
      path?: string;
      role?: string;
      use?: string;
      character?: string;
    }>;

    const sceneNo = typeof card.scene === 'number' ? card.scene : undefined;
    if (sceneNo !== undefined) {
      const entry = sceneUnionCast.get(sceneNo) ?? { cast: new Set<string>(), bodied: false };
      for (const id of cast) entry.cast.add(id);
      if (bodied) entry.bodied = true;
      sceneUnionCast.set(sceneNo, entry);
    }

    // Opening / end / timeline / keyframe pictures on this card.
    checkPic('start', card.referenceImage, shotId, cast, bodied, [shotId]);
    checkPic('start', frames.start, shotId, cast, bodied, [shotId]);
    checkPic('start', visual.bg, shotId, cast, bodied, [shotId]);
    checkPic('end', frames.end, shotId, cast, bodied, [shotId]);
    for (const [i, kf] of (frames.keyframes ?? []).entries()) checkPic(`keyframe-${i + 1}`, kf?.image, shotId, cast, bodied, [shotId]);
    for (const [i, kf] of (frames.storyboardKeyframes ?? []).entries()) checkPic(`storyboard-keyframe-${i + 1}`, kf?.file, shotId, cast, bodied, [shotId]);
    for (const [i, ti] of timelineImages.entries()) checkPic(`timeline-${ti.role ?? i + 1}`, ti?.path, shotId, cast, bodied, [shotId]);

    // Guide frames use their own visibleSubjects and framing.size (P1-4).
    for (const [i, g] of guides.entries()) {
      const guideCast = visibleShotCharacters(board, card, g);
      const guideBodied = isBodiedFraming(card, g);
      checkPic(`guide-${i + 1}`, g.path, shotId, guideCast, guideBodied);
    }

    // Secondary video references (use: 'video' | 'both') that depict characters (excluding canonical panels inside checkOneImageAgainstGate).
    for (const ref of videoRefs) {
      if (!ref?.path || !['video', 'both'].includes(String(ref.use ?? ''))) continue;
      if (['background', 'location', 'style'].includes(String(ref.role ?? ''))) continue;
      const owners = ref.character && SLUG_RE.test(ref.character) ? [ref.character] : cast;
      checkPic(ref.character && ref.role === 'wardrobe' ? 'wardrobe' : `reference:${ref.id ?? ref.role ?? 'ref'}`, ref.path, shotId, owners, bodied, ref.character ? undefined : [shotId]);
    }

    // Scene-level and part-level frames owned by this card's scene (P0-1).
    if (sceneNo !== undefined) {
      const sceneObj = structureScenes.find(s => s.no === sceneNo);
      const sceneFrames = (sceneObj?.frames ?? {}) as { start?: string; end?: string };
      const sceneMembers = selectedCards.filter(c => c.scene === sceneNo);
      const sceneShots = sceneMembers.map(c => String(c.id));
      const sceneCast = [...new Set(sceneMembers.flatMap(c => visibleShotCharacters(board, c)))];
      const sceneBodied = sceneMembers.some(c => isBodiedFraming(c));
      checkPic('scene_start', sceneFrames.start, shotId, sceneCast, sceneBodied, sceneShots);
      checkPic('scene_end', sceneFrames.end, shotId, sceneCast, sceneBodied, sceneShots);
      const parts = Array.isArray(sceneObj?.parts) ? (sceneObj.parts as Array<{ from?: string; frames?: { start?: string; end?: string } }>) : [];
      for (const [pi, part] of parts.entries()) {
        if (part.from === shotId) {
          checkPic(`part-${pi + 1}-start`, part.frames?.start, shotId, sceneCast, sceneBodied, sceneShots);
          checkPic(`part-${pi + 1}-end`, part.frames?.end, shotId, sceneCast, sceneBodied, sceneShots);
        }
      }
    }

    // Versioned costume prop sheets via currentPropPicture() (P0-4).
    const propUsage = (Array.isArray(visual.propUsage) ? visual.propUsage : []) as Array<{ propId?: string; visible?: boolean }>;
    const hiddenProps = new Set(propUsage.filter(u => u.visible === false && u.propId).map(u => String(u.propId)));
    const propIds = new Set<string>([
      ...((Array.isArray(visual.props) ? visual.props : []) as string[]),
      ...((Array.isArray(frames.endProps) ? frames.endProps : []) as string[]),
      ...propUsage.filter(u => u.visible !== false && u.propId).map(u => String(u.propId)),
      ...Object.values((visual.worn ?? {}) as Record<string, string>).filter(v => v && v !== 'default'),
      ...props.filter(p => Array.isArray(p.shotIds) && (p.shotIds as string[]).includes(shotId)).map(p => String(p.id ?? '')),
    ]);
    for (const propId of propIds) {
      if (!propId || hiddenProps.has(propId)) continue;
      const prop = props.find(p => p.id === propId);
      if (!prop || prop.kind !== 'costume' || typeof prop.wearerId !== 'string' || !SLUG_RE.test(prop.wearerId)) continue;
      let resolvedPic: string | undefined;
      try {
        resolvedPic = currentPropPicture(board, card, prop);
      } catch {
        const refs = Array.isArray(prop.references) ? (prop.references as Array<{ path?: string; version?: string }>) : [];
        resolvedPic = refs.find(r => r.version === prop.appearanceVersion)?.path ?? (typeof prop.imageUrl === 'string' ? prop.imageUrl : undefined) ?? refs[0]?.path;
      }
      if (resolvedPic) checkPic(`costume:${propId}`, resolvedPic, shotId, [prop.wearerId], true);
    }
  }

  // Finally, check EVERY actual resolved provider input passed by video_plan / video_approve / video_execute / flow_session (P0-1).
  const selectedIds = selectedCards.map(c => String(c.id));
  const fallbackCast = [...new Set(selectedCards.flatMap(c => visibleShotCharacters(board, c)))];
  const fallbackBodied = selectedCards.length ? selectedCards.some(c => isBodiedFraming(c)) : true;
  for (const input of resolvedInputs) {
    if (!input?.path) continue;
    const ownerCard = input.shotId ? cards.find(c => c.id === input.shotId) : undefined;
    const guideObj = ownerCard && input.guideFrame ? ((ownerCard.visual as { guideFrames?: Array<Record<string, unknown>> } | undefined)?.guideFrames?.[input.guideFrame - 1]) : undefined;
    const chars = input.characterIds?.length
      ? input.characterIds
      : ownerCard
        ? visibleShotCharacters(board, ownerCard, guideObj)
        : fallbackCast;
    const bodied = input.bodied !== undefined
      ? input.bodied
      : ownerCard
        ? isBodiedFraming(ownerCard, guideObj)
        : fallbackBodied;
    const inferred = !input.characterIds?.length && input.bodied === undefined && !input.guideFrame;
    const aliases = input.shotId ? [input.shotId] : selectedIds;
    checkPic(input.role, input.path, input.shotId, chars, bodied, inferred ? aliases : undefined);
  }

  return { status: issues.length ? 'blocked' : 'ready', issues, evidenceFiles };
}

export function assertBoardProportionGate(
  episodeDir: string,
  board: Record<string, unknown>,
  shotIds?: string[],
  resolvedInputs: ResolvedVideoPicture[] = [],
): void {
  const result = evaluateBoardProportionGate(episodeDir, board, shotIds, resolvedInputs);
  if (result.status === 'blocked') {
    const first = result.issues[0];
    const summary = result.issues.map(i => i.message).join(' | ');
    throw Object.assign(new Error(summary), {
      report: {
        stage: 'proportion_review',
        code: first.code,
        videoSubmitted: false,
        executable: false,
        issues: result.issues,
        message: summary,
      },
    });
  }
}

// ── Action 7: Check Gate (Read-Only Preflight) ───────────────────

export const checkGateSchema = z.object({
  action: z.literal('check_gate'),
  channelDir: z.string().min(1),
  episodeDir: z.string().min(1).optional(),
  shotIds: z.array(z.string().trim().min(1)).optional(),
  imagePath: z.string().min(1).optional(),
  characterIds: z.array(z.string().regex(SLUG_RE)).optional(),
}).strict();

export function checkProportionGateAction(raw: z.infer<typeof checkGateSchema>) {
  const args = checkGateSchema.parse(raw);
  if (!args.episodeDir && !args.imagePath) {
    throw new Error('proportion_gate_scope_required: provide episodeDir or imagePath');
  }
  const channelDir = realpathSync.native(path.resolve(args.channelDir));
  if (args.imagePath) {
    const scopeRoots = args.episodeDir
      ? resolveEpisodeScopes(args.episodeDir).scopeRoots
      : [channelDir];
    const resolved = path.isAbsolute(args.imagePath) ? path.resolve(args.imagePath) : path.resolve(scopeRoots[0], args.imagePath);
    const evidenceFiles: Record<string, string | null> = {};
    const issue = checkOneImageAgainstGate({
      channelDir,
      scopeRoots,
      imageFile: resolved,
      role: 'image',
      characterIds: args.characterIds ?? [],
      bodied: true,
      evidenceFiles,
    });
    return {
      status: issue ? 'blocked' : 'ready',
      issues: issue ? [issue] : [],
    };
  }
  const episodeDir = realpathSync.native(path.resolve(args.episodeDir!));
  const scenesFile = path.join(episodeDir, 'storyboard', 'scenes.js');
  if (!existsSync(scenesFile)) throw new Error(`storyboard_missing: ${scenesFile}`);
  const win = evaluateWindowScript(readFileSync(scenesFile, 'utf8'), { filename: scenesFile }) as Record<string, unknown>;
  const result = evaluateBoardProportionGate(episodeDir, win, args.shotIds);
  return { status: result.status, issues: result.issues };
}

// ── Outfit frames from the selected clip ─────────────────────────

const frameId = z.string().min(1).max(200);
export const approveOutfitSchema = z.object({
  action: z.literal('approve_outfit_frame'),
  episodeDir: z.string().min(1),
  shotId: z.string().trim().min(1),
  characterId: z.string().regex(SLUG_RE),
  atSeconds: z.number().finite().nonnegative(),
  viewpoint: z.enum(VIEWPOINTS),
  framing: z.enum(FRAMINGS),
  posture: z.enum(POSTURES),
  shows: z.object(Object.fromEntries(OUTFIT_ASPECTS.map(aspect => [aspect, visibleWords.optional()]))).strict(),
  frameSha256: z.string().regex(SHA256_RE).optional(),
  approvedBy: z.string().trim().min(1).max(200).optional(),
  from: z.string().trim().min(1).optional(),
  through: z.string().trim().min(1).optional(),
}).strict();
export const outfitFramesSchema = z.object({
  action: z.literal('outfit_frames'), episodeDir: z.string().min(1), shotId: z.string().trim().min(1),
  framing: z.enum(FRAMINGS).optional(), viewpoint: z.enum(VIEWPOINTS).optional(),
}).strict();
export const retireOutfitSchema = z.object({
  action: z.literal('retire_outfit_frame'), episodeDir: z.string().min(1), frameId, rationale: z.string().trim().min(5).max(2000),
}).strict();

function shotCast(board: OutfitBoard, shotId: string): string[] {
  const card = board.SCENES?.find(item => item.id === shotId);
  if (!card) throw new Error('outfit_shot_missing: ' + shotId);
  return visibleShotCharacters(board as Record<string, unknown>, card as Record<string, unknown>);
}

/** What to attach for each person when the picture is made directly in an editor. */
function planOutfitAttachments(input: z.infer<typeof outfitFramesSchema>) {
  const episode = realpathSync.native(path.resolve(input.episodeDir)), board = boardOf(episode);
  const cast = shotCast(board, input.shotId), { channelDir } = resolveEpisodeScopes(episode);
  const card = board.SCENES!.find(item => item.id === input.shotId)!;
  const view = { ...inferShotFramingAndViewpoint(card as Parameters<typeof inferShotFramingAndViewpoint>[0]),
    ...(input.framing ? { framing: input.framing } : {}), ...(input.viewpoint ? { viewpoint: input.viewpoint } : {}) };
  const outfits = outfitsForShot(episode, board, input.shotId, cast, view);
  const attachments: Array<{ file: string; role: (typeof ATTACHMENT_ROLES)[number]; characterId: string; purpose: string }> = [];
  for (const characterId of cast) {
    const folder = channelDir ? path.join(channelDir, 'assets', 'characters', characterId) : undefined;
    const face = folder && registeredFacePath(folder);
    if (face) attachments.push({ file: face, role: 'identity', characterId, purpose: `${characterId}'s face and hair only` });
    const build = folder && existsSync(path.join(folder, 'identity.md')) ? selectProportionReference(folder, view).absolutePath : undefined;
    if (build) attachments.push({ file: build, role: 'build', characterId, purpose: `${characterId}'s build and head size only. Ignore its clothing` });
    const frame = outfits.find(row => row.characterId === characterId)?.frames[0];
    if (frame) attachments.push({ file: frame.path, role: 'wardrobe', characterId, purpose: outfitPurpose(frame) });
  }
  return { shotId: input.shotId, cast, attachments,
    priority: attachments.filter(row => row.role === 'wardrobe').map(row => outfitPriority(row.characterId, `The wardrobe picture of ${row.characterId}`)),
    missing: cast.filter(id => !outfits.some(row => row.characterId === id)),
    stale: outfits.filter(row => row.stale.length),
    nextAction: 'Attach these after the layout guide and name each role in the prompt. Read the attached pictures back in the editor, then pass them as attachments to character_proportion review.' };
}

// ── Unified MCP Tool Entrypoint ──────────────────────────────────

export const characterProportionSchema = z.discriminatedUnion('action', [
  registerBaselineSchema,
  inspectBaselineSchema,
  planOutfitPreviewSchema,
  reviewProportionSchema,
  resolveManualReviewSchema,
  planCorrectionSchema,
  checkGateSchema,
  approveOutfitSchema,
  outfitFramesSchema,
  retireOutfitSchema,
]);

const batchScope = {action:true,channelDir:true,episodeDir:true} as const;
export const proportionBatchSchema = z.discriminatedUnion('action',[
  reviewProportionSchema.pick(batchScope).extend({items:z.array(reviewProportionSchema.omit(batchScope)).min(1).max(100)}),
  resolveManualReviewSchema.pick(batchScope).extend({items:z.array(resolveManualReviewSchema.omit(batchScope)).min(1).max(100)}),
]);

function proportionBatch({channelDir,episodeDir,items}:z.infer<typeof proportionBatchSchema>) {
  const channel = realpathSync.native(path.resolve(channelDir));
  const root = episodeDir ? realpathSync.native(path.resolve(episodeDir)) : channel;
  if (root !== channel && !withinDirectory(channel,root)) throw Error('proportion_scope_outside_channel');
  const paths = new Set<string>(), hashes = new Set<string>();
  // Receipts are keyed by image bytes, even for two different paths.
  for (const item of items) {
    if ('characters' in item && new Set(item.characters.map(c=>c.characterId)).size !== item.characters.length)
      throw Error('proportion_duplicate_character');
    const absolute = path.resolve(root,item.imagePath);
    const file = existsSync(absolute) ? realpathSync.native(absolute) : absolute;
    const hash = 'imageSha256' in item ? item.imageSha256 :
      withinDirectory(channel,file) && statSync(file,{throwIfNoEntry:false})?.isFile() ? sha256File(file) : undefined;
    if (paths.has(file) || hash && hashes.has(hash)) throw Error('proportion_duplicate_image: review all visible characters together');
    paths.add(file);
    if (hash) hashes.add(hash);
  }
  return {results:items.map((item,index) => {
    const target = item.imagePath;
    try {
      const value = 'characters' in item
        ? reviewImageProportions({...item,channelDir,episodeDir,action:'review'})
        : resolveManualProportionReview({...item,channelDir,episodeDir,action:'resolve_manual'});
      return {index,target,ok:true,value};
    } catch (error) { return {index,target,ok:false,error:(error as Error).message}; }
  })};
}

export function manageCharacterProportion(raw: unknown) {
  if (raw && typeof raw === 'object' && Object.hasOwn(raw, 'items')) return proportionBatch(parseInput(proportionBatchSchema, raw));
  const input = parseInput(characterProportionSchema, raw);
  switch (input.action) {
    case 'register_baseline':
      return registerProportionBaseline(input);
    case 'inspect_baseline':
      return inspectProportionBaselineAction(input);
    case 'plan_outfit_preview':
      return planOutfitPreview(input);
    case 'review':
      return reviewImageProportions(input);
    case 'resolve_manual':
      return resolveManualProportionReview(input);
    case 'plan_correction':
      return planProportionCorrection(input);
    case 'check_gate':
      return checkProportionGateAction(input);
    case 'approve_outfit_frame': {
      const episode = realpathSync.native(path.resolve(input.episodeDir)), board = boardOf(episode);
      if (!shotCast(board, input.shotId).includes(input.characterId)) throw new Error(`outfit_character_not_visible: ${input.characterId} is not in the cast of ${input.shotId}`);
      return approveOutfitFrame(episode, board, input);
    }
    case 'outfit_frames':
      return planOutfitAttachments(input);
    case 'retire_outfit_frame':
      return retireOutfitFrame(realpathSync.native(path.resolve(input.episodeDir)), input.frameId, input.rationale);
  }
}
