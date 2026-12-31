import * as fs from 'node:fs';
import * as os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { readImageMetadata } from './image-media.js';
import { atomicJson, canonicalPath, withFileLock, withinDirectory } from './routing-files.js';

const require = createRequire(import.meta.url);
const sharedPath = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const load = (rel: string) => require(sharedPath(rel));

const SHORT_SIDE = 720;
const DEFAULT_FPS = 24;
const DEFAULT_SILENT_SECONDS = 2.5;
const MIN_SHOT_SECONDS = 1;
const MAX_SHOT_SECONDS = 30;
const BATCH_CONCURRENCY = 4;
const SUBPROCESS_TIMEOUT_MS = 120_000;
const LOCK_RETRY_ATTEMPTS = 20;
const LOCK_RETRY_DELAY_MS = 25;
const STALE_RENDER_MS = 10 * 60_000;

const LANGUAGE_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const UUID_OR_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{3,79}$/;

export const videoPreviewSchema = z.object({
  episode: z.string().min(1).refine(p => path.isAbsolute(p), 'episode must be an absolute directory path.')
    .describe('Absolute episode directory containing storyboard/scenes.js.'),
  action: z.enum(['status', 'render', 'approve', 'skip']).default('status')
    .describe('status inspects the pre-video preview HITL state; render builds the temporary shot-image + subtitle preview MP4; approve records the user’s approval of the rendered preview; skip records the user’s decision to proceed directly to video generation without a preview.'),
  sceneNo: z.number().int().positive().optional()
    .describe('Optional scene number to scope the preview, status, approve verification, or skip decision. Omit for the whole episode.'),
  shotIds: z.array(z.string().min(1)).min(1).optional()
    .describe('Optional ordered shot IDs to scope the preview, status, approve verification, or skip decision. Mutually exclusive with sceneNo.'),
  subtitleLanguage: z.string().regex(LANGUAGE_RE).optional()
    .describe('BCP-47 language tag for the subtitle band (e.g. ko, en, vi). Defaults to the saved review language or story language.'),
  fps: z.number().int().min(12).max(30).optional()
    .describe('Frame rate for the temporary preview video (12–30, default 24). Valid with action:"render".'),
  includeGuideFrames: z.boolean().optional()
    .describe('When true (default), steps through each shot’s opening image and generated guide frame images in order. Valid with action:"render" or "status".'),
  reviewId: z.string().regex(UUID_OR_ID_RE).optional()
    .describe('Review ID returned by action:"render". Use with action:"approve" to bind approval to a specific rendered preview.'),
  previewSha256: z.string().regex(SHA256_RE).optional()
    .describe('SHA-256 of the temporary preview MP4 shown to the user, verified during action:"approve".'),
  request: z.string().trim().min(1).max(1000).optional()
    .describe('Required for approve and skip: the user’s own words approving the preview or choosing to proceed directly to video generation.'),
  unattended: z.boolean().optional()
    .describe('Set true only for an unattended standing-plan run (e.g. growth loop with growth-plan.md or standing approval) skipping interactive HITL preview.'),
}).strict()
  .refine(input => !(input.sceneNo !== undefined && input.shotIds !== undefined), 'Specify either sceneNo or shotIds, not both.')
  .refine(input => !input.shotIds || new Set(input.shotIds).size === input.shotIds.length, 'shotIds must not contain duplicates.')
  .refine(input => input.action !== 'approve' || Boolean(input.request), 'approve requires request with the user’s approval wording.')
  .refine(input => input.action !== 'approve' || Boolean(input.reviewId || input.previewSha256), 'approve requires reviewId or previewSha256 to bind approval to the exact preview shown to the user.')
  .refine(input => input.action !== 'skip' || Boolean(input.request), 'skip requires request with the user’s instruction to proceed without preview.')
  .refine(input => input.unattended === undefined || input.action === 'skip', 'unattended is only valid with action:"skip".')
  .refine(input => (input.reviewId === undefined && input.previewSha256 === undefined) || input.action === 'approve', 'reviewId and previewSha256 are only valid with action:"approve".')
  .refine(input => input.fps === undefined || input.action === 'render', 'fps is only valid with action:"render".')
  .refine(input => input.subtitleLanguage === undefined || input.action === 'render' || input.action === 'status', 'subtitleLanguage is only valid with action:"render" or "status".')
  .refine(input => input.includeGuideFrames === undefined || input.action === 'render' || input.action === 'status', 'includeGuideFrames is only valid with action:"render" or "status".')
  .refine(input => input.request === undefined || input.action === 'approve' || input.action === 'skip', 'request is only valid with action:"approve" or "skip".');

export type VideoPreviewInput = z.infer<typeof videoPreviewSchema>;
export type PreviewGateStatus = 'decision_required' | 'rendering' | 'awaiting_approval' | 'failed' | 'approved' | 'skipped';

export interface ShotImageItem {
  path: string;
  sha256: string;
  at?: number;
}

export interface ShotPreviewEntry {
  shotId: string;
  sceneNo: number | null;
  frames: number;
  seconds: number;
  images: ShotImageItem[];
}

export interface PreviewArtifact {
  reviewId: string;
  path: string;
  relativePath: string;
  sha256: string;
  fps: number;
  frames: number;
  durationSeconds: number;
  width: number;
  height: number;
  includeGuideFrames: boolean;
  scope: { sceneNo?: number; shotIds?: string[] };
  shots: ShotPreviewEntry[];
  subtitles: {
    language: string | null;
    lines: number;
    untranslated: Array<{ shotId: string; text: string }>;
    tight: string[];
  };
  inputDigest: string;
  createdAt: string;
}

export interface PreviewReviewRecord {
  id: string;
  seq: number;
  status: 'rendering' | 'awaiting_approval' | 'approved' | 'failed' | 'superseded';
  scope: { sceneNo?: number; shotIds?: string[] };
  shotIds: string[];
  shotDigests: Record<string, string>;
  inputDigest: string;
  fps: number;
  width: number;
  height: number;
  includeGuideFrames: boolean;
  language: string | null;
  ownerPid?: number;
  ownerHost?: string;
  createdAt: string;
  updatedAt: string;
  preview?: PreviewArtifact;
  approval?: {
    previewSha256: string;
    inputDigest: string;
    request: string;
    at: string;
  };
  error?: string;
}

export interface PreviewSkipRecord {
  id: string;
  seq: number;
  scope: { sceneNo?: number; shotIds?: string[] };
  all: boolean;
  shotIds: string[];
  request: string;
  at: string;
  unattended?: boolean;
}

export interface PreviewGateState {
  version: 2;
  nextSeq: number;
  updatedAt: string;
  reviews: Record<string, PreviewReviewRecord>;
  skips: PreviewSkipRecord[];
  renderedSha256s: string[];
}

export interface CaptionPlanResult {
  language?: string;
  cues: Array<{ shotId: string; scene: number | null; from: number; to: number; speaker?: string; text?: string; summary?: string }>;
  spoken: string[];
  lines: number;
  untranslated: Array<{ shotId: string; text: string }>;
  tight: string[];
}

export interface PreviewRenderDeps {
  renderSubtitled?: (params: {
    win: BoardWin;
    storyboardDir: string;
    shots: ShotPreviewEntry[];
    fps: number;
    width: number;
    height: number;
    language: string | undefined;
    captionPlan: CaptionPlanResult;
    destPath: string;
  }) => Promise<{
    width: number;
    height: number;
    language: string | null;
    lines: number;
    untranslated: Array<{ shotId: string; text: string }>;
    tight: string[];
  }>;
}

interface BoardShot {
  id: string;
  scene?: number;
  type?: string;
  duration?: number;
  summary?: string;
  referenceImage?: string;
  narration?: Array<{ id?: string; speaker?: string; tts?: string; sub?: string; spokenSeconds?: number; delivery?: string }>;
  performance?: unknown[];
  moments?: Array<{ id?: string; at?: number; fraction?: number; atFrame?: number; pictureNeed?: string }>;
  shot?: { render?: { mode?: string } };
  videoDirection?: { actionGuides?: string[] };
  timeline?: { images?: Array<{ role?: string; path?: string }> };
  visual?: {
    bg?: string;
    source?: string;
    picture?: string;
    clip?: string;
    reuse?: unknown;
    frames?: { mode?: string; start?: string; end?: string };
    guideFrames?: Array<{ id?: string; path?: string; required?: boolean; cameraAnchor?: string; at?: number; momentId?: string; momentIds?: string[] }>;
  };
}

interface BoardScene {
  no: number;
  frames?: { start?: string; end?: string };
  render?: { mode?: string };
  videoDirection?: { fps?: number };
}

interface BoardWin {
  FORMAT?: string;
  STORY?: { language?: string; shotVideoVersion?: number };
  STRUCTURE?: { scenes?: BoardScene[] };
  PRODUCTION?: { approval?: { kind?: string; reference?: string } } & Record<string, unknown>;
  SB_DOC?: Record<string, unknown>;
  SCENES?: BoardShot[];
}

const previewGateFile = (episode: string) => path.join(episode, '.work/video-routing/preview-gate.json');
const previewGateLock = (episode: string) => path.join(episode, '.work/video-routing/preview-gate.lock');
const previewDir = (episode: string) => path.join(episode, '.work/shot-preview');
const shaFile = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const shaJson = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function emptyGateState(): PreviewGateState {
  return {
    version: 2,
    nextSeq: 1,
    updatedAt: new Date(0).toISOString(),
    reviews: {},
    skips: [],
    renderedSha256s: [],
  };
}

function resolveEpisodeDir(rawPath: string): string {
  if (!path.isAbsolute(rawPath)) {
    throw new Error('video_preview_invalid_path: episode must be an absolute directory path');
  }
  const real = fs.realpathSync(rawPath);
  if (!fs.statSync(real).isDirectory()) {
    throw new Error('video_preview_invalid_path: episode must be an existing directory');
  }
  return real;
}

function assertContainedPath(root: string, candidate: string, label: string): string {
  const canon = canonicalPath(candidate);
  if (!withinDirectory(root, canon)) {
    throw new Error(`video_preview_path_escape: ${label} escapes episode directory`);
  }
  return canon;
}

function assertContainedRegularFile(root: string, candidate: string, label: string): string {
  const canon = assertContainedPath(root, candidate, label);
  const stat = fs.lstatSync(candidate);
  if (stat.isSymbolicLink()) {
    const target = fs.realpathSync(candidate);
    if (!withinDirectory(root, target)) {
      throw new Error(`video_preview_path_escape: ${label} symlink escapes episode directory`);
    }
  }
  if (!fs.statSync(canon).isFile()) {
    throw new Error(`video_preview_invalid_file: ${label} must be a regular file`);
  }
  return canon;
}

function productionParents(episode: string): string[] {
  const parents: string[] = [];
  for (let dir = fs.realpathSync(episode); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const root = path.dirname(dir);
    if (path.basename(dir) === '.work' && fs.existsSync(path.join(root, 'storyboard/scenes.js'))) {
      parents.push(root);
    }
  }
  try {
    const marker = path.join(episode, '.work/review-parent');
    if (fs.existsSync(marker)) {
      const name = fs.readFileSync(marker, 'utf8').trim();
      if (name && !/[\\/]/.test(name) && name !== '.' && name !== '..') {
        const sibling = path.resolve(episode, '..', name);
        if (fs.existsSync(path.join(sibling, 'storyboard/scenes.js'))) {
          const realSibling = fs.realpathSync(sibling);
          if (!parents.includes(realSibling)) parents.push(realSibling);
        }
      }
    }
  } catch { /* ignore unreadable marker */ }
  return parents;
}

function readGateRaw(episode: string): PreviewGateState | undefined {
  const file = previewGateFile(episode);
  if (!fs.existsSync(file)) return undefined;
  const canon = assertContainedRegularFile(episode, file, 'preview-gate.json');
  const parsed = JSON.parse(fs.readFileSync(canon, 'utf8')) as PreviewGateState & { status?: string; preview?: PreviewArtifact };
  if (parsed?.version === 2 && parsed.reviews && Array.isArray(parsed.skips)) {
    return {
      version: 2,
      nextSeq: Number.isInteger(parsed.nextSeq) && parsed.nextSeq > 0 ? parsed.nextSeq : 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      reviews: parsed.reviews,
      skips: parsed.skips,
      renderedSha256s: Array.isArray(parsed.renderedSha256s) ? parsed.renderedSha256s : [],
    };
  }
  throw new Error('video_preview_state_invalid: unreadable pre-video preview state file');
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isRenderingAbandoned(review: PreviewReviewRecord): boolean {
  if (review.status !== 'rendering') return false;
  const age = Date.now() - Date.parse(review.updatedAt || review.createdAt);
  if (Number.isFinite(age) && age > STALE_RENDER_MS) return true;
  if (review.ownerPid && review.ownerHost === os.hostname()) {
    try {
      process.kill(review.ownerPid, 0);
      return false;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'ESRCH';
    }
  }
  return false;
}

function withPreviewLock<T>(episode: string, fn: () => T): T {
  const lockPath = previewGateLock(episode);
  assertContainedPath(episode, lockPath, 'preview-gate.lock');
  for (let attempt = 0; attempt < LOCK_RETRY_ATTEMPTS; attempt++) {
    try {
      return withFileLock(lockPath, 'video_preview_busy', fn);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.startsWith('video_preview_busy:') || attempt === LOCK_RETRY_ATTEMPTS - 1) throw error;
      sleepSync(LOCK_RETRY_DELAY_MS);
    }
  }
  throw new Error('video_preview_busy: unable to acquire pre-video preview lock');
}

function saveGateState(episode: string, state: PreviewGateState): void {
  const file = previewGateFile(episode);
  assertContainedPath(episode, file, 'preview-gate.json');
  atomicJson(file, state);
}

function loadBoard(episode: string): { storyboardDir: string; win: BoardWin } {
  const storyboardDir = assertContainedPath(episode, path.join(episode, 'storyboard'), 'storyboard');
  const boardFile = path.join(storyboardDir, 'scenes.js');
  if (!fs.existsSync(boardFile)) {
    throw new Error('storyboard_missing: storyboard/scenes.js not found in ' + episode);
  }
  const canon = assertContainedRegularFile(episode, boardFile, 'storyboard/scenes.js');
  const { evaluateWindowScript } = load('../../skills/_shared/scenes-vm.js') as {
    evaluateWindowScript: (source: string, opts: { filename: string }) => BoardWin;
  };
  return { storyboardDir, win: evaluateWindowScript(fs.readFileSync(canon, 'utf8'), { filename: canon }) };
}

function loadLocalizationSnapshot(episode: string, storyboardDir: string): unknown | undefined {
  const file = path.join(storyboardDir, 'review-localization.json');
  if (!fs.existsSync(file)) return undefined;
  const canon = assertContainedRegularFile(episode, file, 'review-localization.json');
  try {
    const localization = load('../../skills/storyboard/references/review-localization.js') as {
      validate: (bundle: unknown) => unknown;
    };
    return localization.validate(JSON.parse(fs.readFileSync(canon, 'utf8')));
  } catch (error) {
    throw new Error('review_localization_invalid: ' + (error instanceof Error ? error.message : String(error)));
  }
}

function safeBoardImageFile(episode: string, storyboardDir: string, relativePath: string): string | undefined {
  if (typeof relativePath !== 'string' || !relativePath.trim() || path.isAbsolute(relativePath)) return undefined;
  const cleaned = relativePath.split(/[?#]/)[0];
  const candidate = path.resolve(storyboardDir, cleaned);
  if (!withinDirectory(episode, candidate)) return undefined;
  if (!fs.existsSync(candidate)) return undefined;
  const realTarget = fs.realpathSync(candidate);
  if (!withinDirectory(episode, realTarget)) return undefined;
  if (!fs.statSync(realTarget).isFile()) return undefined;
  const meta = readImageMetadata(realTarget);
  if (!meta || meta.width <= 0 || meta.height <= 0) return undefined;
  return realTarget;
}

function orderedBoardShots(win: BoardWin): BoardShot[] {
  const raw = Array.isArray(win.SCENES) ? win.SCENES : [];
  try {
    const dir = load('../../skills/storyboard/references/shot-direction.js') as {
      playbackEntries: (scenes: BoardShot[]) => Array<{ s: BoardShot }>;
    };
    return dir.playbackEntries(raw).map(entry => entry.s);
  } catch {
    return raw;
  }
}

function exclusionReason(shot: BoardShot, scene: BoardScene | undefined, explicitShotIds: boolean): string | undefined {
  if (!explicitShotIds && ['outro', 'broll'].includes(shot.type ?? '')) return `non_generated_type:${shot.type}`;
  const renderRouting = load('../../skills/storyboard/references/render-routing.js') as {
    suppliedFootage: (card: BoardShot) => boolean;
  };
  if (shot.visual?.reuse !== undefined) return 'reused_footage';
  if (renderRouting.suppliedFootage(shot)) return 'supplied_footage';
  const mode = scene?.render?.mode ?? shot.shot?.render?.mode ?? 'generated_video';
  if (mode !== 'generated_video') return `render_mode:${mode}`;
  return undefined;
}

function classifyScopeShots(
  win: BoardWin,
  scope: { sceneNo?: number; shotIds?: string[] },
): { eligible: BoardShot[]; excluded: Array<{ shotId: string; reason: string }> } {
  const all = orderedBoardShots(win);
  const byId = new Map(all.map(s => [s.id, s]));
  const scenes = new Map((win.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
  const excluded: Array<{ shotId: string; reason: string }> = [];

  if (scope.shotIds?.length) {
    const unknown = scope.shotIds.filter(id => !byId.has(id));
    if (unknown.length) {
      throw new Error('shot_preview_unknown_shot: unknown shot ID(s): ' + unknown.join(', '));
    }
    const eligible: BoardShot[] = [];
    // Honor the caller's exact shot order.
    for (const id of scope.shotIds) {
      const shot = byId.get(id)!;
      const reason = exclusionReason(shot, shot.scene !== undefined ? scenes.get(shot.scene) : undefined, true);
      if (reason) excluded.push({ shotId: shot.id, reason });
      else eligible.push(shot);
    }
    return { eligible, excluded };
  }

  const eligible: BoardShot[] = [];
  for (const shot of all) {
    if (scope.sceneNo !== undefined && shot.scene !== scope.sceneNo) continue;
    const reason = exclusionReason(shot, shot.scene !== undefined ? scenes.get(shot.scene) : undefined, false);
    if (reason) excluded.push({ shotId: shot.id, reason });
    else eligible.push(shot);
  }
  return { eligible, excluded };
}

function guideSampleAnchors(shot: BoardShot, nativeFrames?: number): Map<number, number> {
  const anchors = new Map<number, number>();
  if (Array.isArray(shot.moments) && shot.moments.length) {
    try {
      const shotMoments = load('../../skills/storyboard/references/shot-moments.js') as {
        samplePositions: (card: BoardShot, totalFrames?: number) => Map<number, number>;
      };
      for (const [guideIndex, at] of shotMoments.samplePositions(shot, nativeFrames).entries()) {
        if (typeof at === 'number' && Number.isFinite(at) && at > 0 && at < 1) anchors.set(guideIndex, at);
      }
    } catch { /* fall back to explicit guide attributes when moment metadata is partial */ }
  }
  return anchors;
}

function resolveShotImages(
  episode: string,
  storyboardDir: string,
  win: BoardWin,
  shots: BoardShot[],
  includeGuideFrames: boolean,
): {
  resolved: Map<string, ShotImageItem[]>;
  requiredGuideDigests: Map<string, Array<{ guideIndex: number; sha256: string; at: number | null }>>;
  endFrameDigests: Map<string, string | null>;
  missingOpening: string[];
  missingGuides: Array<{ shotId: string; guideIndex: number; reason: string }>;
} {
  const { reviewStills } = load('../../skills/_shared/video-selection.js') as {
    reviewStills: (board: BoardWin, directory: string) => (file: string, sha256?: string) => boolean;
  };
  const shotVideo = load('../../skills/storyboard/references/shot-video.js') as {
    isShotVideo: (board: BoardWin) => boolean;
    startImage: (card: BoardShot) => string | undefined;
  };
  const isReviewStill = reviewStills(win, storyboardDir);
  const isShotVideoBoard = shotVideo.isShotVideo(win);
  const scenes = new Map((win.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
  const firstShotByScene = new Map<number, string>();
  const lastShotByScene = new Map<number, string>();
  for (const shot of orderedBoardShots(win)) {
    if (shot.scene !== undefined) {
      if (!firstShotByScene.has(shot.scene)) firstShotByScene.set(shot.scene, shot.id);
      lastShotByScene.set(shot.scene, shot.id);
    }
  }

  const resolved = new Map<string, ShotImageItem[]>();
  const requiredGuideDigests = new Map<string, Array<{ guideIndex: number; sha256: string; at: number | null }>>();
  const endFrameDigests = new Map<string, string | null>();
  const missingOpening: string[] = [];
  const missingGuides: Array<{ shotId: string; guideIndex: number; reason: string }> = [];

  for (const shot of shots) {
    const scene = shot.scene !== undefined ? scenes.get(shot.scene) : undefined;
    const isSceneFirst = shot.scene !== undefined && firstShotByScene.get(shot.scene) === shot.id;
    const isSceneLast = shot.scene !== undefined && lastShotByScene.get(shot.scene) === shot.id;
    // Shot-video boards strictly own their opening in referenceImage (never fall back to visual.bg).
    const openingCandidates = isShotVideoBoard
      ? [shotVideo.startImage(shot)]
      : [
          shot.referenceImage,
          shot.visual?.frames?.start,
          shot.timeline?.images?.find(pin => pin?.role === 'start')?.path,
          shot.visual?.bg,
          isSceneFirst ? scene?.frames?.start : undefined,
        ];

    const picked: ShotImageItem[] = [];
    const seen = new Set<string>();
    const inspectCandidate = (rel?: string): { status: 'ok'; abs: string; sha256: string } | { status: 'proxy' | 'missing' } => {
      if (!rel) return { status: 'missing' };
      const abs = safeBoardImageFile(episode, storyboardDir, rel);
      if (!abs) return { status: 'missing' };
      const digest = shaFile(abs);
      if (isReviewStill(abs, digest)) return { status: 'proxy' };
      return { status: 'ok', abs, sha256: digest };
    };
    const addCandidate = (rel?: string, at?: number): { outcome: 'added' | 'duplicate' | 'proxy' | 'missing'; sha256?: string } => {
      const checked = inspectCandidate(rel);
      if (checked.status !== 'ok') return { outcome: checked.status };
      if (seen.has(checked.abs)) return { outcome: 'duplicate', sha256: checked.sha256 };
      seen.add(checked.abs);
      picked.push({
        path: checked.abs,
        sha256: checked.sha256,
        ...(typeof at === 'number' && Number.isFinite(at) && at > 0 && at < 1 ? { at } : {}),
      });
      return { outcome: 'added', sha256: checked.sha256 };
    };

    for (const candidate of openingCandidates) {
      if (addCandidate(candidate).outcome === 'added') break;
    }
    if (!picked.length) {
      missingOpening.push(shot.id);
      continue;
    }

    const reqGuides: Array<{ guideIndex: number; sha256: string; at: number | null }> = [];
    const selectedActionGuideRows = new Set<unknown>();
    const selectedActionGuidePaths = new Set<string>();
    if (Array.isArray(shot.videoDirection?.actionGuides) && shot.videoDirection.actionGuides.length) {
      try {
        const shotMoments = load('../../skills/storyboard/references/shot-moments.js') as {
          resolveActionGuides?: (card: BoardShot) => { entries?: Array<{ row?: unknown; path?: string }> };
        };
        for (const entry of shotMoments.resolveActionGuides?.(shot)?.entries ?? []) {
          if (entry?.row) selectedActionGuideRows.add(entry.row);
          if (typeof entry?.path === 'string' && entry.path) selectedActionGuidePaths.add(entry.path);
        }
      } catch {
        // Fallback token matching if shot has partial/legacy guideFrames.
        const tokens = new Set(shot.videoDirection.actionGuides);
        for (const [idx, g] of (shot.visual?.guideFrames ?? []).entries()) {
          if (
            (g?.id && tokens.has(g.id)) ||
            (g?.momentIds?.some(id => tokens.has(id))) ||
            (g?.momentId && tokens.has(g.momentId)) ||
            (g?.path && tokens.has(g.path)) ||
            tokens.has(`guide-${idx + 1}`) ||
            (idx === 0 && tokens.has('opening'))
          ) {
            selectedActionGuideRows.add(g);
            if (g?.path) selectedActionGuidePaths.add(g.path);
          }
        }
      }
    }
    if (Array.isArray(shot.visual?.guideFrames)) {
      const nativeFps = scene?.videoDirection?.fps ?? DEFAULT_FPS;
      const nativeFrames = Math.max(2, Math.round(estimateShotSeconds(win, shot) * nativeFps));
      const sampleMap = guideSampleAnchors(shot, nativeFrames);
      const moments = Array.isArray(shot.moments) ? shot.moments : [];
      for (const [idx, guide] of shot.visual.guideFrames.entries()) {
        const guideIndex = idx + 1;
        const selectedByActionGuide =
          selectedActionGuideRows.has(guide) || (typeof guide?.path === 'string' && selectedActionGuidePaths.has(guide.path));
        const required = Boolean(guide?.required || guide?.cameraAnchor === 'via' || guide?.cameraAnchor === 'end' || selectedByActionGuide);
        let at = sampleMap.get(guideIndex) ?? (typeof guide?.at === 'number' ? guide.at : undefined);
        const momentKey = guide?.momentIds?.[0] ?? guide?.momentId;
        if (at === undefined && momentKey) {
          const matchedMoment = moments.find(m => m?.id === momentKey);
          if (typeof matchedMoment?.at === 'number') at = matchedMoment.at;
          else if (typeof matchedMoment?.fraction === 'number') at = matchedMoment.fraction;
        }
        const normalizedAt = typeof at === 'number' && Number.isFinite(at) && at > 0 && at < 1 ? Number(at.toFixed(6)) : null;
        if (includeGuideFrames) {
          const res = addCandidate(guide?.path, normalizedAt ?? undefined);
          if (required) {
            if (res.outcome === 'missing' || res.outcome === 'proxy') {
              missingGuides.push({
                shotId: shot.id,
                guideIndex,
                reason: res.outcome === 'proxy' ? 'guide_is_blender_proxy' : 'guide_image_missing',
              });
            } else if (res.sha256) {
              reqGuides.push({ guideIndex, sha256: res.sha256, at: normalizedAt });
            }
          }
        } else if (required) {
          // Even when includeGuideFrames is false, required & selected actionGuides remain bound to approval integrity.
          const checked = inspectCandidate(guide?.path);
          if (checked.status === 'ok') {
            reqGuides.push({ guideIndex, sha256: checked.sha256, at: normalizedAt });
          } else {
            missingGuides.push({
              shotId: shot.id,
              guideIndex,
              reason: checked.status === 'proxy' ? 'guide_is_blender_proxy' : 'guide_image_missing',
            });
          }
        }
      }
    }

    // Bind explicit end frames (e.g. first_last shots or scene closing endpoints) into approval integrity and optional preview.
    const endCandidates = [
      shot.visual?.frames?.end,
      shot.timeline?.images?.find(pin => pin?.role === 'end')?.path,
      isSceneLast ? scene?.frames?.end : undefined,
    ];
    let endDigest: string | null = null;
    for (const rel of endCandidates) {
      if (!rel) continue;
      const checked = inspectCandidate(rel);
      if (checked.status === 'ok') {
        endDigest = checked.sha256;
        if (includeGuideFrames) addCandidate(rel);
        break;
      }
    }
    endFrameDigests.set(shot.id, endDigest);
    resolved.set(shot.id, picked);
    requiredGuideDigests.set(shot.id, reqGuides);
  }
  return { resolved, requiredGuideDigests, endFrameDigests, missingOpening, missingGuides };
}

function estimateShotSeconds(win: BoardWin, shot: BoardShot): number {
  const shotVideo = load('../../skills/storyboard/references/shot-video.js') as {
    isShotVideo: (board: BoardWin) => boolean;
    heldSeconds: (card: BoardShot, language?: string, scene?: BoardScene) => number;
    spokenSeconds: (card: BoardShot, language?: string) => number;
    moments: { composed: (board: BoardWin) => boolean; timing: (card: BoardShot, scene?: BoardScene, language?: string) => { seconds?: number } };
  };
  const language = win.STORY?.language;
  const scene = win.STRUCTURE?.scenes?.find(row => row.no === shot.scene);
  let seconds = 0;
  try {
    if (shotVideo.moments.composed(win) && Array.isArray(shot.moments) && shot.moments.length) {
      seconds = shotVideo.moments.timing(shot, scene, language).seconds ?? 0;
    } else if (shotVideo.isShotVideo(win)) {
      seconds = shotVideo.heldSeconds(shot, language, scene);
    } else {
      const explicit = Number.isFinite(shot.duration) && (shot.duration ?? 0) > 0 ? shot.duration! : 0;
      seconds = Math.max(explicit, shotVideo.spokenSeconds(shot, language));
    }
  } catch {
    seconds = Number.isFinite(shot.duration) && (shot.duration ?? 0) > 0 ? shot.duration! : 0;
  }
  const hasLines = (shot.narration ?? []).some(line => typeof line?.tts === 'string' && line.tts.trim());
  if (hasLines) {
    const captions = load('../../skills/storyboard/references/previz-captions.js') as {
      lineTimes: (card: BoardShot, length: number, lang?: string, timelineFps?: number) => { rows: Array<{ start: number; end: number }> };
    };
    const probe = captions.lineTimes(shot, MAX_SHOT_SECONDS, language, scene?.videoDirection?.fps);
    const spokenEnd = probe.rows.length ? Math.max(...probe.rows.map(r => r.end)) : 0;
    seconds = Math.max(seconds, spokenEnd + 0.4);
  }
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = DEFAULT_SILENT_SECONDS;
  return Math.min(MAX_SHOT_SECONDS, Math.max(MIN_SHOT_SECONDS, Number(seconds.toFixed(3))));
}

function savedReviewLanguages(storyboardDir: string): string[] {
  try {
    const settings = load('../../skills/_shared/project-settings.js') as {
      requireReadyProject: (dir: string) => { config?: { languages?: { review?: string[] } } };
    };
    return settings.requireReadyProject(path.resolve(storyboardDir)).config?.languages?.review ?? [];
  } catch {
    return [];
  }
}

function resolveSubtitleLanguage(win: BoardWin, storyboardDir: string, requested?: string): string | undefined {
  if (requested) return requested;
  const captions = load('../../skills/storyboard/references/previz-captions.js') as {
    sameLanguage: (a?: string, b?: string) => boolean;
  };
  const saved = savedReviewLanguages(storyboardDir);
  return saved.find(lang => !captions.sameLanguage(lang, win.STORY?.language)) ?? saved[0] ?? win.STORY?.language;
}

function resolveCanvasSize(win: BoardWin, firstImagePath?: string): { width: number; height: number } {
  if (win.FORMAT === 'youtube-long-16x9') return { width: 1280, height: 720 };
  if (win.FORMAT === 'shorts-9x16') return { width: 720, height: 1280 };
  if (firstImagePath) {
    const meta = readImageMetadata(firstImagePath);
    if (meta && meta.width > 0 && meta.height > 0) {
      const scale = SHORT_SIDE / Math.min(meta.width, meta.height);
      const width = Math.max(2, 2 * Math.round((meta.width * scale) / 2));
      const height = Math.max(2, 2 * Math.round((meta.height * scale) / 2));
      return { width, height };
    }
  }
  return { width: 720, height: 1280 };
}

function buildCaptionPlan(
  win: BoardWin,
  storyboardDir: string,
  shots: ShotPreviewEntry[],
  fps: number,
  language: string | undefined,
  bundleSnapshot: unknown | undefined,
): CaptionPlanResult {
  const captions = load('../../skills/storyboard/references/previz-captions.js') as {
    captionPlan: (
      board: BoardWin,
      dir: string,
      reel: { fps: number; shots: Array<{ shotId: string; frames: number }> },
      lang?: string,
      bundleOverride?: unknown,
    ) => CaptionPlanResult;
  };
  return captions.captionPlan(
    win,
    storyboardDir,
    { fps, shots: shots.map(s => ({ shotId: s.shotId, frames: s.frames })) },
    language,
    bundleSnapshot,
  );
}

function computeShotDigests(
  win: BoardWin,
  shots: ShotPreviewEntry[],
  plan: CaptionPlanResult,
  opts: {
    fps: number;
    width: number;
    height: number;
    includeGuideFrames: boolean;
    requiredGuideDigests?: Map<string, Array<{ guideIndex: number; sha256: string; at: number | null }>>;
    endFrameDigests?: Map<string, string | null>;
  },
): { shotDigests: Record<string, string>; inputDigest: string } {
  const shotDigests: Record<string, string> = {};
  let offset = 0;
  for (const shot of shots) {
    const startFrame = offset;
    const endFrame = offset + shot.frames;
    offset = endFrame;
    const localCues = plan.cues
      .filter(c => c.shotId === shot.shotId && c.from >= startFrame && c.to <= endFrame)
      .map(c => ({
        from: c.from - startFrame,
        to: c.to - startFrame,
        speaker: c.speaker ?? null,
        text: c.text ?? null,
        summary: c.summary ?? null,
      }));
    const boardShot = (win.SCENES ?? []).find(s => s.id === shot.shotId);
    const spoken = (boardShot?.narration ?? []).filter(l => l?.tts?.trim()).map(l => l.tts);
    const momentTiming = (boardShot?.moments ?? []).map(m => ({
      id: m?.id ?? null,
      atFrame: m?.atFrame ?? null,
      at: m?.at ?? null,
      fraction: m?.fraction ?? null,
      pictureNeed: m?.pictureNeed ?? null,
    }));
    shotDigests[shot.shotId] = shaJson({
      version: 4,
      shotId: shot.shotId,
      sceneNo: shot.sceneNo,
      fps: opts.fps,
      width: opts.width,
      height: opts.height,
      format: win.FORMAT ?? null,
      includeGuideFrames: opts.includeGuideFrames,
      language: plan.language ?? null,
      frames: shot.frames,
      images: shot.images.map(i => ({ sha256: i.sha256, at: i.at ?? null })),
      requiredGuides: opts.requiredGuideDigests?.get(shot.shotId) ?? [],
      endFrameSha256: opts.endFrameDigests?.get(shot.shotId) ?? null,
      momentTiming,
      cues: localCues,
      spoken,
    });
  }
  const inputDigest = shaJson({
    version: 4,
    fps: opts.fps,
    width: opts.width,
    height: opts.height,
    format: win.FORMAT ?? null,
    includeGuideFrames: opts.includeGuideFrames,
    language: plan.language ?? null,
    orderedShots: shots.map(s => ({ shotId: s.shotId, digest: shotDigests[s.shotId] })),
  });
  return { shotDigests, inputDigest };
}

function allocateShotSegments(shot: ShotPreviewEntry): Array<{ imagePath: string; frames: number }> {
  const images = shot.images;
  if (images.length === 1) return [{ imagePath: images[0].path, frames: shot.frames }];
  const anchors = images.slice(1).map(img => img.at);
  const hasMonotonicAnchors =
    anchors.every((at): at is number => typeof at === 'number' && Number.isFinite(at) && at > 0 && at < 1) &&
    anchors.every((at, i) => i === 0 || at > anchors[i - 1]!);
  if (hasMonotonicAnchors) {
    const boundaries = [0, ...anchors.map(at => Math.round(at * shot.frames)), shot.frames];
    const out: Array<{ imagePath: string; frames: number }> = [];
    let cursor = 0;
    for (let i = 0; i < images.length; i++) {
      const remaining = images.length - 1 - i;
      const targetEnd = i === images.length - 1 ? shot.frames : Math.min(shot.frames - remaining, Math.max(cursor + 1, boundaries[i + 1]));
      const segFrames = targetEnd - cursor;
      if (segFrames > 0) out.push({ imagePath: images[i].path, frames: segFrames });
      cursor = targetEnd;
    }
    return out;
  }
  const baseFrames = Math.floor(shot.frames / images.length);
  let rem = shot.frames - baseFrames * images.length;
  return images
    .map(img => {
      const segFrames = baseFrames + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      return { imagePath: img.path, frames: segFrames };
    })
    .filter(seg => seg.frames > 0);
}

const runFfmpeg = (args: string[]) => new Promise<void>((resolve, reject) => {
  execFile('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { timeout: SUBPROCESS_TIMEOUT_MS }, error =>
    error ? reject(error) : resolve(),
  );
});

async function defaultRenderSubtitled(params: {
  win: BoardWin;
  storyboardDir: string;
  shots: ShotPreviewEntry[];
  fps: number;
  width: number;
  height: number;
  language: string | undefined;
  captionPlan: CaptionPlanResult;
  destPath: string;
}) {
  const { win, storyboardDir, shots, fps, width, height, language, captionPlan, destPath } = params;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-shot-preview-'));
  let stagedPath: string | undefined;
  try {
    const segments: Array<{ imagePath: string; frames: number; index: number }> = [];
    for (const shot of shots) {
      for (const seg of allocateShotSegments(shot)) {
        segments.push({ ...seg, index: segments.length });
      }
    }

    const segFiles: string[] = new Array(segments.length);
    const filter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p`;
    for (let i = 0; i < segments.length; i += BATCH_CONCURRENCY) {
      const batch = segments.slice(i, i + BATCH_CONCURRENCY);
      const settled = await Promise.allSettled(batch.map(async seg => {
        const out = path.join(tmp, `seg-${String(seg.index).padStart(4, '0')}.mp4`);
        await runFfmpeg([
          '-loop', '1',
          '-i', seg.imagePath,
          '-vf', filter,
          '-frames:v', String(seg.frames),
          '-r', String(fps),
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '23',
          '-an',
          out,
        ]);
        segFiles[seg.index] = out;
      }));
      const failed = settled.find(row => row.status === 'rejected') as PromiseRejectedResult | undefined;
      if (failed) throw failed.reason;
    }

    const listPath = path.join(tmp, 'segments.txt');
    const slideshowPath = path.join(tmp, 'slideshow.mp4');
    fs.writeFileSync(listPath, segFiles.map(file => `file '${path.basename(file)}'`).join('\n') + '\n');
    await runFfmpeg(['-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', '-movflags', '+faststart', slideshowPath]);

    const captions = load('../../skills/storyboard/references/previz-captions.js') as {
      write: (
        board: BoardWin,
        dir: string,
        reel: { fps: number; clip: string; sha256: string; shots: Array<{ shotId: string; frames: number }> },
        lang?: string,
        planOverride?: CaptionPlanResult,
      ) => Promise<{
        record: { clip: string; sha256: string; language?: string; key: string };
        report: { path: string; language?: string; lines: number; untranslated: Array<{ shotId: string; text: string }>; tight: string[] };
      }>;
    };
    const { report } = await captions.write(
      win,
      storyboardDir,
      {
        fps,
        clip: slideshowPath,
        sha256: shaFile(slideshowPath),
        shots: shots.map(s => ({ shotId: s.shotId, frames: s.frames })),
      },
      language,
      captionPlan,
    );

    // Probe the staged candidate BEFORE publishing it to destPath.
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    stagedPath = path.join(path.dirname(destPath), `.stage-${randomUUID()}.mp4`);
    fs.copyFileSync(report.path, stagedPath, fs.constants.COPYFILE_EXCL);
    const probed = JSON.parse(
      execFileSync(
        'ffprobe',
        ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', stagedPath],
        { encoding: 'utf8', timeout: SUBPROCESS_TIMEOUT_MS },
      ),
    ) as { streams?: Array<{ width?: number; height?: number }> };
    const stream = probed.streams?.[0];
    if (!stream?.width || !stream?.height) {
      throw new Error('video_preview_probe_failed: rendered preview MP4 has no readable video stream');
    }
    fs.renameSync(stagedPath, destPath);
    stagedPath = undefined;
    return {
      width: stream.width,
      height: stream.height,
      language: report.language ?? null,
      lines: report.lines,
      untranslated: report.untranslated,
      tight: report.tight,
    };
  } finally {
    if (stagedPath && fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function scopeLabel(scope: { sceneNo?: number; shotIds?: string[] }): string {
  if (scope.sceneNo !== undefined) return `scene-${scope.sceneNo}`;
  if (scope.shotIds?.length) {
    const safe = scope.shotIds.slice(0, 3).join('-').replace(/[^a-zA-Z0-9_-]/g, '');
    return scope.shotIds.length > 3 ? `shots-${safe}-plus${scope.shotIds.length - 3}` : `shots-${safe}`;
  }
  return 'episode';
}

function reviewAppliesToShot(review: PreviewReviewRecord, shotId: string): boolean {
  return review.shotIds.includes(shotId);
}

function skipAppliesToShot(skip: PreviewSkipRecord, shotId: string): boolean {
  return skip.all || skip.shotIds.includes(shotId);
}

function activeParentHold(episode: string, shotIds: string[]): { parent: string; status: PreviewGateStatus; review?: PreviewReviewRecord } | undefined {
  for (const parent of productionParents(episode)) {
    const parentState = readGateRaw(parent);
    if (!parentState) continue;
    try {
      const { storyboardDir, win } = loadBoard(parent);
      const bundleSnapshot = loadLocalizationSnapshot(parent, storyboardDir);
      const parentShotIds = new Set((win.SCENES ?? []).map(s => s.id));
      const relevant = shotIds.filter(id => parentShotIds.has(id));
      if (!relevant.length) continue;
      // Evaluate the parent's EFFECTIVE per-shot status so an explicit skip on A does not leave A blocked in a copy.
      const parentEval = evaluateScopeUnlocked(parent, storyboardDir, win, parentState, relevant, bundleSnapshot, false);
      if (['rendering', 'awaiting_approval', 'failed'].includes(parentEval.status)) {
        return { parent, status: parentEval.status, review: parentEval.blockingReview };
      }
    } catch {
      // Fallback: check raw active holds if parent board cannot be loaded.
      const blocking = Object.values(parentState.reviews)
        .filter(r => ['rendering', 'awaiting_approval', 'failed'].includes(r.status) && !isRenderingAbandoned(r) && shotIds.some(id => reviewAppliesToShot(r, id)))
        .sort((a, b) => b.seq - a.seq);
      if (blocking.length) return { parent, status: blocking[0].status as PreviewGateStatus, review: blocking[0] };
    }
  }
  return undefined;
}

function liveShotDigestForReview(
  episode: string,
  storyboardDir: string,
  win: BoardWin,
  bundleSnapshot: unknown | undefined,
  review: PreviewReviewRecord,
  shotId: string,
): string | null {
  const shot = (win.SCENES ?? []).find(s => s.id === shotId);
  if (!shot) return null;
  const seconds = estimateShotSeconds(win, shot);
  const frames = Math.max(2, Math.round(seconds * review.fps));
  const { resolved, requiredGuideDigests, endFrameDigests, missingOpening, missingGuides } = resolveShotImages(
    episode,
    storyboardDir,
    win,
    [shot],
    review.includeGuideFrames,
  );
  if (missingOpening.length || missingGuides.length) return null;
  const images = resolved.get(shotId);
  if (!images?.length) return null;
  const entry: ShotPreviewEntry = { shotId, sceneNo: shot.scene ?? null, frames, seconds: Number((frames / review.fps).toFixed(3)), images };
  const canvas = resolveCanvasSize(win, images[0].path);
  const plan = buildCaptionPlan(win, storyboardDir, [entry], review.fps, review.language ?? undefined, bundleSnapshot);
  return computeShotDigests(win, [entry], plan, {
    fps: review.fps,
    width: canvas.width,
    height: canvas.height,
    includeGuideFrames: review.includeGuideFrames,
    requiredGuideDigests,
    endFrameDigests,
  }).shotDigests[shotId] ?? null;
}

interface EvaluatedShot {
  shotId: string;
  status: PreviewGateStatus;
  ready: boolean;
  reason?: string;
  reviewId?: string;
  previewPath?: string;
}

interface EvaluatedScope {
  status: PreviewGateStatus;
  readyForVideo: boolean;
  promptHitl: boolean;
  shots: EvaluatedShot[];
  blockingReview?: PreviewReviewRecord;
  parentHold?: { parent: string; status: PreviewGateStatus; review?: PreviewReviewRecord };
}

function evaluateScopeUnlocked(
  episode: string,
  storyboardDir: string,
  win: BoardWin,
  state: PreviewGateState | undefined,
  targetShotIds: string[],
  bundleSnapshot: unknown | undefined,
  checkParents = true,
): EvaluatedScope {
  const parentHold = checkParents ? activeParentHold(episode, targetShotIds) : undefined;
  if (parentHold) {
    return {
      status: parentHold.status,
      readyForVideo: false,
      promptHitl: true,
      shots: targetShotIds.map(shotId => ({
        shotId,
        status: parentHold.status,
        ready: false,
        reason: `parent_episode_hold:${parentHold.status}`,
        reviewId: parentHold.review?.id,
        previewPath: parentHold.review?.preview?.path,
      })),
      blockingReview: parentHold.review,
      parentHold,
    };
  }

  const reviews = state ? Object.values(state.reviews).filter(r => r.status !== 'superseded') : [];
  const skips = state ? [...state.skips].sort((a, b) => b.seq - a.seq) : [];
  const shotResults: EvaluatedShot[] = [];
  let blockingReview: PreviewReviewRecord | undefined;

  for (const shotId of targetShotIds) {
    const shotReviews = reviews.filter(r => reviewAppliesToShot(r, shotId)).sort((a, b) => b.seq - a.seq);
    const latestReview = shotReviews[0];
    const latestSkip = skips.find(s => skipAppliesToShot(s, shotId));

    // A newer explicit skip that strictly postdates a review supersedes it for this shot.
    if (latestSkip && (!latestReview || latestSkip.seq > latestReview.seq)) {
      shotResults.push({ shotId, status: 'skipped', ready: true });
      continue;
    }

    if (!latestReview) {
      shotResults.push({ shotId, status: 'decision_required', ready: false, reason: 'no_decision' });
      continue;
    }

    const effectiveReviewStatus = isRenderingAbandoned(latestReview) ? 'failed' : latestReview.status;
    if (effectiveReviewStatus === 'rendering' || effectiveReviewStatus === 'awaiting_approval' || effectiveReviewStatus === 'failed') {
      if (!blockingReview || latestReview.seq > blockingReview.seq) blockingReview = latestReview;
      shotResults.push({
        shotId,
        status: effectiveReviewStatus,
        ready: false,
        reason: effectiveReviewStatus === 'failed' ? (latestReview.error ?? 'abandoned_render') : effectiveReviewStatus,
        reviewId: latestReview.id,
        previewPath: latestReview.preview?.path,
      });
      continue;
    }

    // latestReview.status === 'approved' -> revalidate live shot digest!
    const liveDigest = liveShotDigestForReview(episode, storyboardDir, win, bundleSnapshot, latestReview, shotId);
    if (liveDigest && liveDigest === latestReview.shotDigests[shotId]) {
      shotResults.push({
        shotId,
        status: 'approved',
        ready: true,
        reviewId: latestReview.id,
        previewPath: latestReview.preview?.path,
      });
    } else {
      shotResults.push({
        shotId,
        status: 'decision_required',
        ready: false,
        reason: 'approved_inputs_changed',
        reviewId: latestReview.id,
      });
    }
  }

  const statuses = new Set(shotResults.map(s => s.status));
  let aggregate: PreviewGateStatus;
  if (statuses.has('rendering')) aggregate = 'rendering';
  else if (statuses.has('awaiting_approval')) aggregate = 'awaiting_approval';
  else if (statuses.has('failed')) aggregate = 'failed';
  else if (statuses.has('decision_required') || !shotResults.length) aggregate = 'decision_required';
  else if (statuses.has('approved')) aggregate = 'approved';
  else aggregate = 'skipped';

  const readyForVideo = shotResults.length > 0 && shotResults.every(s => s.ready);
  return {
    status: aggregate,
    readyForVideo,
    promptHitl: !readyForVideo,
    shots: shotResults,
    ...(blockingReview ? { blockingReview } : {}),
  };
}

function stripYamlComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

function growthPlanAuthorizesAutoproduce(filePath: string): boolean {
  try {
    const text = fs.readFileSync(filePath, 'utf8');
    const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (!fmMatch) return false;
    const lines = fmMatch[1].split(/\r?\n/);
    let topStatusApproved = false;
    let autoproduceEnabled: boolean | undefined;
    let inAutoproduce = false;
    let directChildIndent: number | undefined;
    for (const raw of lines) {
      const line = stripYamlComment(raw);
      if (!line.trim()) continue;
      const indent = line.match(/^[ \t]*/)?.[0].length ?? 0;
      if (indent === 0) {
        inAutoproduce = false;
        directChildIndent = undefined;
        if (/^status:\s*['"]?approved['"]?\s*$/.test(line)) topStatusApproved = true;
        else if (/^autoproduce\.enabled:\s*true\s*$/.test(line)) autoproduceEnabled = true;
        else if (/^autoproduce\.enabled:\s*false\s*$/.test(line)) autoproduceEnabled = false;
        else if (/^autoproduce:\s*$/.test(line)) inAutoproduce = true;
      } else if (inAutoproduce) {
        if (directChildIndent === undefined) directChildIndent = indent;
        if (indent === directChildIndent) {
          const trimmed = line.slice(indent);
          if (/^enabled:\s*true\s*$/.test(trimmed)) autoproduceEnabled = true;
          else if (/^enabled:\s*false\s*$/.test(trimmed)) autoproduceEnabled = false;
        }
      }
    }
    return topStatusApproved && autoproduceEnabled === true;
  } catch {
    return false;
  }
}

function hasStandingUnattendedAuthority(episode: string, win: BoardWin): boolean {
  if (win.PRODUCTION?.approval?.kind === 'standing') return true;
  // Video autoproduce standing plans live under data/<channel>/growth/(youtube|instagram)/growth-plan.md.
  const channelDir = path.resolve(episode, '../..');
  for (const platform of ['youtube', 'instagram']) {
    const plan = path.join(channelDir, 'growth', platform, 'growth-plan.md');
    if (fs.existsSync(plan) && fs.statSync(plan).isFile() && growthPlanAuthorizesAutoproduce(plan)) return true;
  }
  return false;
}

export function previewReadinessSummary(episode: string, shotIds?: string[], sceneNo?: number) {
  const realEpisode = resolveEpisodeDir(episode);
  return withPreviewLock(realEpisode, () => {
    const { storyboardDir, win } = loadBoard(realEpisode);
    const bundleSnapshot = loadLocalizationSnapshot(realEpisode, storyboardDir);
    const state = readGateRaw(realEpisode);
    const scope = shotIds?.length ? { shotIds } : sceneNo !== undefined ? { sceneNo } : {};
    const { eligible } = classifyScopeShots(win, scope);
    const evaluated = evaluateScopeUnlocked(realEpisode, storyboardDir, win, state, eligible.map(s => s.id), bundleSnapshot);
    return {
      status: evaluated.status,
      readyForVideo: evaluated.readyForVideo,
      ...(evaluated.blockingReview ? { reviewId: evaluated.blockingReview.id, previewPath: evaluated.blockingReview.preview?.path } : {}),
    };
  });
}

export function requirePreVideoPreviewDecision(episode: string, shotIds?: string[], sceneNo?: number): void {
  const realEpisode = resolveEpisodeDir(episode);
  withPreviewLock(realEpisode, () => {
    const { storyboardDir, win } = loadBoard(realEpisode);
    const bundleSnapshot = loadLocalizationSnapshot(realEpisode, storyboardDir);
    const state = readGateRaw(realEpisode);
    const scope = shotIds?.length ? { shotIds } : sceneNo !== undefined ? { sceneNo } : {};
    const { eligible } = classifyScopeShots(win, scope);
    if (!eligible.length) return;
    const evaluated = evaluateScopeUnlocked(realEpisode, storyboardDir, win, state, eligible.map(s => s.id), bundleSnapshot);
    if (evaluated.readyForVideo) return;

    const parentNote = evaluated.parentHold ? ` (held by parent episode ${evaluated.parentHold.parent})` : '';
    if (evaluated.status === 'rendering') {
      throw new Error(
        `video_preview_rendering: a temporary shot-image + subtitle preview (${evaluated.blockingReview?.id ?? 'active'}) is currently rendering${parentNote}. Wait for rendering to finish, show the preview to the user, and obtain approval before generating video.`,
      );
    }
    if (evaluated.status === 'awaiting_approval') {
      throw new Error(
        `video_preview_approval_required: show the temporary shot-image + subtitle preview (${evaluated.blockingReview?.preview?.path ?? 'rendered preview'}, reviewId=${evaluated.blockingReview?.id ?? 'unknown'}) to the user and wait for their approval with video_preview {episode, action:"approve", reviewId, previewSha256, request:"..."}${parentNote}.`,
      );
    }
    if (evaluated.status === 'failed') {
      throw new Error(
        `video_preview_failed: the latest shot-image + subtitle preview render failed (${evaluated.blockingReview?.error ?? 'render error'})${parentNote}. Re-render with video_preview action:"render" and obtain approval, or ask the user to explicitly skip with video_preview action:"skip".`,
      );
    }
    const changed = evaluated.shots.filter(s => s.reason === 'approved_inputs_changed').map(s => s.shotId);
    if (changed.length) {
      throw new Error(
        `video_preview_decision_required: shot images or subtitles changed after preview approval for [${changed.join(', ')}]. Ask the user via HITL whether to render an updated shot-image + subtitle preview (video_preview action:"render") or skip (video_preview action:"skip").`,
      );
    }
    throw new Error(
      'video_preview_decision_required: before generating video, ask the user via HITL whether to generate a temporary shot-image + subtitle preview first (video_preview action:"render") or proceed directly to video generation (video_preview action:"skip").',
    );
  });
}

export function skipVideoPreview(raw: {
  episode: string;
  sceneNo?: number;
  shotIds?: string[];
  request: string;
  unattended?: boolean;
}) {
  const input = videoPreviewSchema.parse({ ...raw, action: 'skip' });
  const episode = resolveEpisodeDir(input.episode);
  const scope: { sceneNo?: number; shotIds?: string[] } = {
    ...(input.sceneNo !== undefined ? { sceneNo: input.sceneNo } : {}),
    ...(input.shotIds?.length ? { shotIds: input.shotIds } : {}),
  };

  return withPreviewLock(episode, () => {
    const { win } = loadBoard(episode);
    const { eligible } = classifyScopeShots(win, scope);
    if (scope.sceneNo !== undefined || scope.shotIds?.length) {
      if (!eligible.length) throw new Error('shot_preview_scope_empty: no eligible generated-video shots in the requested scope');
    }
    const targetIds = eligible.map(s => s.id);

    if (input.unattended) {
      if (!hasStandingUnattendedAuthority(episode, win)) {
        throw new Error('video_preview_unattended_unauthorized: unattended skip requires a standing growth-plan.md or standing episode approval');
      }
    }

    const state = readGateRaw(episode) ?? emptyGateState();
    const overlappingBlocking = Object.values(state.reviews).filter(
      r => ['rendering', 'awaiting_approval', 'failed'].includes(r.status) &&
        (scope.sceneNo === undefined && !scope.shotIds?.length ? true : targetIds.some(id => reviewAppliesToShot(r, id))),
    );
    if (input.unattended && overlappingBlocking.length) {
      throw new Error(
        `video_preview_approval_required: unattended skip cannot override an interactive preview hold (reviewId=${overlappingBlocking[0].id})`,
      );
    }
    const parentHold = activeParentHold(episode, targetIds);
    if (input.unattended && parentHold) {
      throw new Error(
        `video_preview_approval_required: unattended skip cannot override parent episode preview hold (${parentHold.parent})`,
      );
    }

    const now = new Date().toISOString();
    const seq = state.nextSeq++;
    const all = scope.sceneNo === undefined && !scope.shotIds?.length;
    const skipRecord: PreviewSkipRecord = {
      id: randomUUID(),
      seq,
      scope,
      all,
      shotIds: all ? [] : targetIds,
      request: input.request!,
      at: now,
      ...(input.unattended ? { unattended: true } : {}),
    };
    state.skips.push(skipRecord);
    // An explicit interactive skip supersedes ONLY overlapping active holds (never unrelated pending reviews!).
    for (const review of overlappingBlocking) {
      const coveredBySkip = all || review.shotIds.every(id => targetIds.includes(id));
      if (coveredBySkip) {
        review.status = 'superseded';
        review.updatedAt = now;
      }
    }
    state.updatedAt = now;
    saveGateState(episode, state);
    const { storyboardDir } = loadBoard(episode);
    const bundleSnapshot = loadLocalizationSnapshot(episode, storyboardDir);
    const evaluated = evaluateScopeUnlocked(episode, storyboardDir, win, state, targetIds, bundleSnapshot);
    return {
      episode,
      status: evaluated.status,
      readyForVideo: evaluated.readyForVideo,
      skip: skipRecord,
    };
  });
}

export async function manageVideoPreview(raw: unknown, deps: PreviewRenderDeps = {}) {
  const input = videoPreviewSchema.parse(raw);
  const episode = resolveEpisodeDir(input.episode);
  const scope: { sceneNo?: number; shotIds?: string[] } = {
    ...(input.sceneNo !== undefined ? { sceneNo: input.sceneNo } : {}),
    ...(input.shotIds?.length ? { shotIds: input.shotIds } : {}),
  };

  if (input.action === 'status') {
    return withPreviewLock(episode, () => {
      const state = readGateRaw(episode);
      const { storyboardDir, win } = loadBoard(episode);
      const bundleSnapshot = loadLocalizationSnapshot(episode, storyboardDir);
      const { eligible, excluded } = classifyScopeShots(win, scope);
      const images = resolveShotImages(episode, storyboardDir, win, eligible, input.includeGuideFrames !== false);
      const evaluated = evaluateScopeUnlocked(episode, storyboardDir, win, state, eligible.map(s => s.id), bundleSnapshot);
      const pendingReviews = Object.values(state?.reviews ?? {})
        .filter(r => ['rendering', 'awaiting_approval', 'failed'].includes(r.status))
        .map(r => ({ id: r.id, status: r.status, scope: r.scope, shotIds: r.shotIds, previewPath: r.preview?.path, previewSha256: r.preview?.sha256 }));
      return {
        episode,
        status: evaluated.status,
        readyForVideo: evaluated.readyForVideo,
        promptHitl: evaluated.promptHitl,
        scope,
        availableShots: [...images.resolved.keys()],
        missingShotImages: images.missingOpening,
        ...(images.missingGuides.length ? { missingGuideFrames: images.missingGuides } : {}),
        ...(excluded.length ? { excludedShots: excluded } : {}),
        shots: evaluated.shots,
        ...(evaluated.blockingReview?.preview ? { preview: evaluated.blockingReview.preview } : {}),
        ...(pendingReviews.length ? { pendingReviews } : {}),
      };
    });
  }

  if (input.action === 'skip') {
    return skipVideoPreview({
      episode,
      sceneNo: input.sceneNo,
      shotIds: input.shotIds,
      request: input.request!,
      unattended: input.unattended,
    });
  }

  if (input.action === 'approve') {
    return withPreviewLock(episode, () => {
      const state = readGateRaw(episode);
      if (!state) {
        throw new Error('video_preview_not_rendered: render the temporary shot-image + subtitle preview with video_preview action:"render" before approving.');
      }
      const candidates = Object.values(state.reviews).filter(r => r.status === 'awaiting_approval');
      let target: PreviewReviewRecord | undefined;
      if (input.reviewId) {
        target = state.reviews[input.reviewId];
        if (!target) throw new Error('video_preview_not_found: unknown reviewId ' + input.reviewId);
        if (target.status !== 'awaiting_approval') {
          throw new Error(`video_preview_stale: review ${input.reviewId} is in status "${target.status}", not awaiting_approval`);
        }
      } else if (input.previewSha256) {
        target = candidates.find(r => r.preview?.sha256 === input.previewSha256);
        if (!target) throw new Error('video_preview_stale: no awaiting_approval preview matches previewSha256');
      } else if (candidates.length === 1) {
        target = candidates[0];
      } else if (candidates.length > 1) {
        throw new Error('video_preview_ambiguous: multiple previews are awaiting approval; specify reviewId or previewSha256');
      } else {
        throw new Error('video_preview_not_rendered: no temporary shot-image + subtitle preview is awaiting approval; run video_preview action:"render" first.');
      }

      if (!target.preview) {
        throw new Error('video_preview_stale: preview artifact metadata missing; render again.');
      }
      if (input.previewSha256 && input.previewSha256 !== target.preview.sha256) {
        throw new Error('video_preview_stale: previewSha256 does not match review ' + target.id);
      }

      // Reject mismatched approval scope if caller passed sceneNo or shotIds.
      const { storyboardDir, win } = loadBoard(episode);
      if (scope.sceneNo !== undefined || scope.shotIds?.length) {
        const { eligible } = classifyScopeShots(win, scope);
        const requestedIds = eligible.map(s => s.id);
        if (JSON.stringify(requestedIds) !== JSON.stringify(target.shotIds)) {
          throw new Error(
            `video_preview_scope_mismatch: approval scope [${requestedIds.join(', ')}] differs from rendered preview scope [${target.shotIds.join(', ')}]`,
          );
        }
      }

      if (!fs.existsSync(target.preview.path)) {
        throw new Error('video_preview_stale: temporary preview file is missing on disk — run video_preview action:"render" again.');
      }
      const canonPreview = assertContainedRegularFile(episode, target.preview.path, 'preview video');
      if (shaFile(canonPreview) !== target.preview.sha256) {
        throw new Error('video_preview_stale: temporary preview file changed on disk — run video_preview action:"render" again.');
      }

      // Recompute live input digest against the exact scope membership and localization snapshot.
      const bundleSnapshot = loadLocalizationSnapshot(episode, storyboardDir);
      const { eligible: liveShots } = classifyScopeShots(win, target.scope);
      const liveIds = liveShots.map(s => s.id);
      if (JSON.stringify(liveIds) !== JSON.stringify(target.shotIds)) {
        throw new Error('video_preview_stale: shot membership changed since this preview was rendered — run video_preview action:"render" again before approving.');
      }
      const liveFramesByShot = new Map(liveShots.map(shot => [shot.id, Math.max(2, Math.round(estimateShotSeconds(win, shot) * target!.fps))]));
      const { resolved, requiredGuideDigests, endFrameDigests, missingOpening, missingGuides } = resolveShotImages(
        episode,
        storyboardDir,
        win,
        liveShots,
        target.includeGuideFrames,
      );
      if (missingOpening.length || missingGuides.length) {
        throw new Error('video_preview_stale: shot image(s) missing after preview render — render again.');
      }
      const liveEntries: ShotPreviewEntry[] = liveShots.map(shot => {
        const frames = liveFramesByShot.get(shot.id)!;
        return { shotId: shot.id, sceneNo: shot.scene ?? null, frames, seconds: Number((frames / target!.fps).toFixed(3)), images: resolved.get(shot.id)! };
      });
      const liveCanvas = resolveCanvasSize(win, liveEntries[0].images[0].path);
      const livePlan = buildCaptionPlan(win, storyboardDir, liveEntries, target.fps, target.language ?? undefined, bundleSnapshot);
      const { inputDigest: liveDigest } = computeShotDigests(win, liveEntries, livePlan, {
        fps: target.fps,
        width: liveCanvas.width,
        height: liveCanvas.height,
        includeGuideFrames: target.includeGuideFrames,
        requiredGuideDigests,
        endFrameDigests,
      });
      if (liveDigest !== target.inputDigest) {
        throw new Error('video_preview_stale: shot images, dialogue, translations, or canvas changed since this preview was rendered — run video_preview action:"render" again before approving.');
      }

      const now = new Date().toISOString();
      target.status = 'approved';
      target.updatedAt = now;
      target.approval = {
        previewSha256: target.preview.sha256,
        inputDigest: target.inputDigest,
        request: input.request!,
        at: now,
      };
      state.updatedAt = now;
      saveGateState(episode, state);
      const evaluated = evaluateScopeUnlocked(episode, storyboardDir, win, state, target.shotIds, bundleSnapshot);
      return {
        episode,
        reviewId: target.id,
        status: evaluated.status,
        readyForVideo: evaluated.readyForVideo,
        preview: target.preview,
        approval: target.approval,
      };
    });
  }

  // action === 'render' — Phase 1: snapshot & reserve immutable reviewId under cross-process lock.
  const includeGuideFrames = input.includeGuideFrames !== false;
  const fps = input.fps ?? DEFAULT_FPS;

  const reserved = withPreviewLock(episode, () => {
    const { storyboardDir, win } = loadBoard(episode);
    const bundleSnapshot = loadLocalizationSnapshot(episode, storyboardDir);
    const { eligible, excluded } = classifyScopeShots(win, scope);
    if (!eligible.length) {
      throw new Error('shot_preview_scope_empty: no eligible generated-video shots found for the requested scope');
    }
    const framesByShot = new Map(eligible.map(shot => [shot.id, Math.max(2, Math.round(estimateShotSeconds(win, shot) * fps))]));
    const { resolved, requiredGuideDigests, endFrameDigests, missingOpening, missingGuides } = resolveShotImages(
      episode,
      storyboardDir,
      win,
      eligible,
      includeGuideFrames,
    );
    const recordPreflightFailure = (message: string) => {
      const state = readGateRaw(episode) ?? emptyGateState();
      const now = new Date().toISOString();
      const seq = state.nextSeq++;
      const failId = randomUUID();
      state.reviews[failId] = {
        id: failId,
        seq,
        status: 'failed',
        scope,
        shotIds: eligible.map(s => s.id),
        shotDigests: {},
        inputDigest: '',
        fps,
        width: 0,
        height: 0,
        includeGuideFrames,
        language: input.subtitleLanguage ?? null,
        createdAt: now,
        updatedAt: now,
        error: message,
      };
      state.updatedAt = now;
      saveGateState(episode, state);
    };
    if (missingOpening.length) {
      const msg = 'shot_image_missing: generate shot images first before rendering the preview (missing: ' + missingOpening.join(', ') + ')';
      recordPreflightFailure(msg);
      throw new Error(msg);
    }
    if (missingGuides.length) {
      const msg =
        'shot_guide_image_missing: required guide frame image(s) missing or proxy (' +
        missingGuides.map(g => `${g.shotId}#${g.guideIndex}:${g.reason}`).join(', ') +
        ')';
      recordPreflightFailure(msg);
      throw new Error(msg);
    }

    const entries: ShotPreviewEntry[] = eligible.map(shot => {
      const frames = framesByShot.get(shot.id)!;
      return {
        shotId: shot.id,
        sceneNo: shot.scene ?? null,
        frames,
        seconds: Number((frames / fps).toFixed(3)),
        images: resolved.get(shot.id)!,
      };
    });

    const language = resolveSubtitleLanguage(win, storyboardDir, input.subtitleLanguage);
    if (language && !LANGUAGE_RE.test(language)) {
      throw new Error('subtitle_language_invalid: subtitle language must be a BCP-47 tag such as ko or en');
    }
    const { width, height } = resolveCanvasSize(win, entries[0].images[0].path);
    const captionPlan = buildCaptionPlan(win, storyboardDir, entries, fps, language, bundleSnapshot);
    const { shotDigests, inputDigest } = computeShotDigests(win, entries, captionPlan, {
      fps,
      width,
      height,
      includeGuideFrames,
      requiredGuideDigests,
      endFrameDigests,
    });

    const reviewId = randomUUID();
    const outName = `shot-preview-${scopeLabel(scope)}-${reviewId.slice(0, 8)}.${captionPlan.language || language || 'source'}.mp4`;
    const destPath = assertContainedPath(episode, path.join(previewDir(episode), outName), 'preview output');

    const state = readGateRaw(episode) ?? emptyGateState();
    const now = new Date().toISOString();
    const seq = state.nextSeq++;
    const shotIds = entries.map(e => e.shotId);

    // Supersede older identical-scope pending/failed reviews before inserting the new rendering hold.
    for (const prior of Object.values(state.reviews)) {
      if (['awaiting_approval', 'failed'].includes(prior.status) && JSON.stringify(prior.shotIds) === JSON.stringify(shotIds)) {
        prior.status = 'superseded';
        prior.updatedAt = now;
      }
    }

    const record: PreviewReviewRecord = {
      id: reviewId,
      seq,
      status: 'rendering',
      scope,
      shotIds,
      shotDigests,
      inputDigest,
      fps,
      width,
      height,
      includeGuideFrames,
      language: captionPlan.language ?? language ?? null,
      ownerPid: process.pid,
      ownerHost: os.hostname(),
      createdAt: now,
      updatedAt: now,
    };
    state.reviews[reviewId] = record;
    state.updatedAt = now;
    saveGateState(episode, state);

    // Snapshot every input image into a private immutable temp folder while holding the lock so FFmpeg cannot read mutated pixels.
    const snapshotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-shot-snap-'));
    const snapshottedEntries: ShotPreviewEntry[] = [];
    try {
      let imgSeq = 0;
      for (const entry of entries) {
        const snapImages: ShotImageItem[] = [];
        for (const img of entry.images) {
          const ext = path.extname(img.path) || '.png';
          const copy = path.join(snapshotDir, `img-${String(++imgSeq).padStart(4, '0')}${ext}`);
          fs.copyFileSync(img.path, copy);
          if (shaFile(copy) !== img.sha256) {
            throw new Error(`video_preview_input_changed: image ${img.path} changed during render snapshot`);
          }
          snapImages.push({ ...img, path: copy });
        }
        snapshottedEntries.push({ ...entry, images: snapImages });
      }
    } catch (error) {
      fs.rmSync(snapshotDir, { recursive: true, force: true });
      record.status = 'failed';
      record.error = error instanceof Error ? error.message : String(error);
      record.updatedAt = new Date().toISOString();
      state.updatedAt = record.updatedAt;
      saveGateState(episode, state);
      throw error;
    }

    return {
      reviewId,
      seq,
      win,
      storyboardDir,
      entries,
      snapshottedEntries,
      snapshotDir,
      excluded,
      language,
      width,
      height,
      captionPlan,
      shotDigests,
      inputDigest,
      destPath,
    };
  });

  // Phase 2: render outside the lock using the immutable image snapshot and immutable destPath.
  const renderer = deps.renderSubtitled ?? defaultRenderSubtitled;
  let rendered: Awaited<ReturnType<NonNullable<PreviewRenderDeps['renderSubtitled']>>>;
  try {
    rendered = await renderer({
      win: reserved.win,
      storyboardDir: reserved.storyboardDir,
      shots: reserved.snapshottedEntries,
      fps,
      width: reserved.width,
      height: reserved.height,
      language: reserved.language,
      captionPlan: reserved.captionPlan,
      destPath: reserved.destPath,
    });
  } catch (error) {
    // Preserve the hold on render failure so video generation cannot proceed silently.
    withPreviewLock(episode, () => {
      const state = readGateRaw(episode);
      const record = state?.reviews[reserved.reviewId];
      if (state && record && record.status === 'rendering') {
        record.status = 'failed';
        record.error = error instanceof Error ? error.message : String(error);
        record.updatedAt = new Date().toISOString();
        state.updatedAt = record.updatedAt;
        saveGateState(episode, state);
      }
    });
    throw error;
  } finally {
    fs.rmSync(reserved.snapshotDir, { recursive: true, force: true });
  }

  // Phase 3: verify published file and commit awaiting_approval under lock.
  const canonDest = assertContainedRegularFile(episode, reserved.destPath, 'rendered preview');
  const fileSha = shaFile(canonDest);
  const totalFrames = reserved.entries.reduce((sum, s) => sum + s.frames, 0);
  const now = new Date().toISOString();
  const preview: PreviewArtifact = {
    reviewId: reserved.reviewId,
    path: canonDest,
    relativePath: path.relative(episode, canonDest).split(path.sep).join('/'),
    sha256: fileSha,
    fps,
    frames: totalFrames,
    durationSeconds: Number((totalFrames / fps).toFixed(3)),
    width: rendered.width,
    height: rendered.height,
    includeGuideFrames,
    scope,
    shots: reserved.entries,
    subtitles: {
      language: rendered.language,
      lines: rendered.lines,
      untranslated: rendered.untranslated,
      tight: rendered.tight,
    },
    inputDigest: reserved.inputDigest,
    createdAt: now,
  };

  return withPreviewLock(episode, () => {
    const state = readGateRaw(episode) ?? emptyGateState();
    if (!state.renderedSha256s.includes(fileSha)) state.renderedSha256s.push(fileSha);
    const record = state.reviews[reserved.reviewId];
    // Mark superseded ONLY when newer non-superseded reviews cover EVERY shot of this review
    // (a partial overlap like [A] must never clear the hold on [B] in [A,B]!).
    const newerReviews = Object.values(state.reviews).filter(
      other => other.id !== reserved.reviewId && other.seq > reserved.seq && other.status !== 'superseded',
    );
    const fullySuperseded = reserved.entries.every(e => newerReviews.some(other => other.shotIds.includes(e.shotId)));
    if (record) {
      record.preview = preview;
      record.status = fullySuperseded ? 'superseded' : 'awaiting_approval';
      record.updatedAt = now;
    }
    state.updatedAt = now;
    saveGateState(episode, state);
    return {
      episode,
      reviewId: reserved.reviewId,
      status: fullySuperseded ? ('superseded' as const) : ('awaiting_approval' as const),
      readyForVideo: false,
      promptHitl: !fullySuperseded,
      preview,
      ...(reserved.excluded.length ? { excludedShots: reserved.excluded } : {}),
    };
  });
}
