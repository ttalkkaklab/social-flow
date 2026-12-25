/**
 * Approved clothing references taken from the clip selected for a shot.
 *
 * A frame belongs to one character in one outfit. It holds only while that clip stays selected and
 * the character still wears the outfit, so a retake or a wardrobe change retires it without an edit.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { verifyImageFile } from './image-media.js';
import { savedPaths } from './project.js';
import { atomicJson, withFileLock, withinDirectory } from './routing-files.js';
import { readVideoProduction } from './video-review.js';

export const OUTFIT_FRAMES_FILE = 'outfit-frames.json';
export const GARMENT_ASPECTS = ['neckline', 'straps_or_sleeves', 'layers', 'fit', 'length', 'color_and_fabric'] as const;
export const SILHOUETTE_ASPECTS = ['shoulders', 'chest', 'waist', 'hips', 'limbs'] as const;
export const OUTFIT_ASPECTS = [...GARMENT_ASPECTS, ...SILHOUETTE_ASPECTS] as const;
export type OutfitAspect = (typeof OUTFIT_ASPECTS)[number];
export const isSilhouette = (aspect: string) => (SILHOUETTE_ASPECTS as readonly string[]).includes(aspect);

// A picture shows shape and fit. It never yields a body size, so a number with a unit is a guess.
const MEASUREMENT = /\d\s*(?:cm|mm|kg|lbs?|inch(?:es)?|["″]|cups?\b|센티|인치|킬로|컵)|\b\d{2}[- ]?[A-H]\b/i;
export const visibleWords = z.string().trim().min(3).max(300)
  .refine(words => !MEASUREMENT.test(words), 'outfit_measurement_refused: describe what is visible, without body sizes or units');

export const outfitObservationSchema = z.object({
  aspect: z.enum(OUTFIT_ASPECTS),
  state: z.enum(['match', 'mismatch', 'not_visible']),
  observed: visibleWords,
}).strict();
export type OutfitObservation = z.infer<typeof outfitObservationSchema>;

export interface OutfitFrame {
  id: string;
  characterId: string;
  outfit: string;
  file: string;
  sha256: string;
  viewpoint: string;
  framing: string;
  posture: string;
  shows: Partial<Record<OutfitAspect, string>>;
  source: { shotId: string; clip: string; clipSha256: string; atSeconds: number };
  from: string;
  through?: string;
  approvedBy: string;
  approvedAt: string;
  retired?: { reason: string; at: string };
}
export interface OutfitView { framing?: string; viewpoint?: string }
export interface CharacterOutfit {
  characterId: string;
  /** Current frames that cover the shot, best view first. */
  frames: Array<OutfitFrame & { path: string }>;
  stale: Array<{ id: string; reasons: string[] }>;
}
interface Card {
  id?: string;
  visual?: { worn?: Record<string, string>; clip?: unknown; video?: { clip?: unknown } };
}
export interface OutfitBoard {
  SCENES?: Card[];
  SB_DOC?: { shotReviewClips?: Record<string, unknown> } | Record<string, unknown>;
}

const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
export const outfitRegistry = (episode: string) => path.join(episode, 'storyboard', OUTFIT_FRAMES_FILE);

/** A file inside the channel, followed through links. Production copies link to clips beside them. */
function localFile(episode: string, file: unknown): string | undefined {
  if (typeof file !== 'string' || !file) return;
  const target = path.resolve(episode, 'storyboard', file);
  if (!existsSync(target)) return;
  const root = path.basename(path.dirname(episode)) === 'episodes' ? path.dirname(path.dirname(episode)) : episode;
  // The boundary is checked on disk names. The caller compares the result with its own paths, so it keeps their spelling.
  return withinDirectory(realpathSync.native(root), realpathSync.native(target)) ? realpathSync(target) : undefined;
}

export function readOutfitFrames(episode: string): OutfitFrame[] {
  const file = outfitRegistry(episode);
  if (!existsSync(file)) return [];
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { version?: number; frames?: OutfitFrame[] };
  if (saved.version !== 1 || !Array.isArray(saved.frames)) throw new Error('outfit_frames_invalid: ' + file);
  return saved.frames;
}

function updateFrames(episode: string, change: (frames: OutfitFrame[]) => OutfitFrame[]) {
  const file = outfitRegistry(episode);
  withFileLock(file + '.lock', 'outfit_frames_busy', () => atomicJson(file, { version: 1, frames: change(readOutfitFrames(episode)) }));
}

/** The outfit recorded on the board, carried forward from the shot that put it on. */
export function outfitAt(board: OutfitBoard, shotId: string, characterId: string): string {
  let worn = 'default';
  for (const card of board.SCENES ?? []) {
    worn = card.visual?.worn?.[characterId] ?? worn;
    if (card.id === shotId) return worn;
  }
  throw new Error('outfit_shot_missing: ' + shotId);
}

type Clip = { clip: string; path: string; sha256: string };
/** The clip chosen for a shot: the user's selection, the one on the review page, then the automatic one. */
export function clipResolver(episode: string, board: OutfitBoard) {
  let rows: Array<{ shotIds: string[]; status: string; selection?: string; clip?: string }> | undefined;
  const found = new Map<string, Clip | undefined>();
  return (shotId: string): Clip | undefined => {
    if (found.has(shotId)) return found.get(shotId);
    rows ??= Object.values((readVideoProduction(savedPaths(realpathSync(episode))).selectedPartVideos ?? {}) as Record<string, NonNullable<typeof rows>[number]>);
    const owned = rows.filter(row => row.shotIds.includes(shotId));
    const chosen = owned.find(row => row.status === 'selected');
    const card = board.SCENES?.find(item => item.id === shotId);
    const reviewed = (board.SB_DOC as { shotReviewClips?: Record<string, unknown> } | undefined)?.shotReviewClips?.[shotId];
    // A selection whose file or receipt no longer checks out must not fall back to another clip.
    const clip = owned.some(row => row.status === 'unverified') ? undefined
      : chosen && chosen.selection !== 'automatic' ? chosen.clip
      : (Array.isArray(reviewed) ? reviewed[1] : undefined) ?? card?.visual?.video?.clip ?? card?.visual?.clip ?? chosen?.clip;
    const file = localFile(episode, clip);
    const result = file ? { clip: String(clip), path: file, sha256: digest(file) } : undefined;
    found.set(shotId, result);
    return result;
  };
}

function staleReasons(episode: string, board: OutfitBoard, frame: OutfitFrame, clipOf: ReturnType<typeof clipResolver>): string[] {
  const reasons: string[] = [];
  const file = localFile(episode, frame.file);
  if (!file || digest(file) !== frame.sha256) reasons.push('frame_changed');
  if (!board.SCENES?.some(card => card.id === frame.source.shotId)) return [...reasons, 'source_shot_missing'];
  if (outfitAt(board, frame.source.shotId, frame.characterId) !== frame.outfit) reasons.push('source_outfit_changed');
  if (clipOf(frame.source.shotId)?.sha256 !== frame.source.clipSha256) reasons.push('selected_clip_changed');
  return reasons;
}

function rank(frame: OutfitFrame, view: OutfitView, distance: number): number {
  const front = ['front', 'three_quarter_front'];
  return (frame.viewpoint === view.viewpoint ? 1000 : front.includes(frame.viewpoint) && front.includes(view.viewpoint ?? '') ? 500 : 0) +
    (frame.framing === view.framing ? 200 : 0) - Math.min(distance, 199);
}

/** The approved clothing of each listed character on one shot. A character without a frame is absent. */
export function outfitsForShot(episode: string, board: OutfitBoard, shotId: string, ids: string[], view: OutfitView = {},
  clipOf = clipResolver(episode, board)): CharacterOutfit[] {
  const saved = readOutfitFrames(episode).filter(frame => !frame.retired && ids.includes(frame.characterId));
  const order = new Map((board.SCENES ?? []).map((card, index) => [card.id, index]));
  const at = order.get(shotId);
  if (!saved.length || at === undefined) return [];
  return [...new Set(ids)].flatMap(characterId => {
    const worn = outfitAt(board, shotId, characterId);
    const covering = saved.filter(frame => {
      const from = order.get(frame.from), through = frame.through ? order.get(frame.through) : Infinity;
      return frame.characterId === characterId && frame.outfit === worn && from !== undefined && through !== undefined && at >= from && at <= through;
    });
    const checked = covering.map(frame => ({ frame, reasons: staleReasons(episode, board, frame, clipOf) }));
    const distance = (frame: OutfitFrame) => Math.abs((order.get(frame.source.shotId) ?? 0) - at);
    const frames = checked.filter(row => !row.reasons.length).map(({ frame }) => ({ ...frame, path: localFile(episode, frame.file)! }))
      .sort((a, b) => rank(b, view, distance(b)) - rank(a, view, distance(a)) || b.approvedAt.localeCompare(a.approvedAt));
    const stale = checked.filter(row => row.reasons.length).map(({ frame, reasons }) => ({ id: frame.id, reasons }));
    return covering.length ? [{ characterId, frames, stale }] : [];
  });
}

export const staleOutfitMessage = (row: CharacterOutfit) =>
  `outfit_frame_stale: ${row.stale.map(item => `${item.id} (${item.reasons.join(', ')})`).join('; ')}. ` +
  'Approve a frame from the clip selected now with character_proportion approve_outfit_frame, or retire the old one.';

export interface ApproveOutfit {
  shotId: string; characterId: string; atSeconds: number; viewpoint: string; framing: string; posture: string;
  shows: Partial<Record<OutfitAspect, string>>; frameSha256?: string; approvedBy?: string; from?: string; through?: string;
}
/** The first call extracts the frame to look at. The second names its hash and registers it. */
export function approveOutfitFrame(episode: string, board: OutfitBoard, input: ApproveOutfit) {
  const { shotId, characterId, atSeconds } = input;
  const order = (board.SCENES ?? []).map(card => card.id);
  const from = input.from ?? shotId, outfit = outfitAt(board, shotId, characterId);
  if (!order.includes(from) || input.through && !order.includes(input.through) || input.through && order.indexOf(from) > order.indexOf(input.through))
    throw new Error('outfit_scope_invalid: from and through must be shots on this board, in order');
  if (outfit === 'default' && !input.through)
    throw new Error(`outfit_scope_required: the board records no outfit for ${characterId} at ${shotId}. Give through, the last shot in these clothes, or record visual.worn`);
  if (!GARMENT_ASPECTS.some(aspect => input.shows[aspect])) throw new Error('outfit_garment_required: describe at least one visible part of the clothing in shows');
  const clip = clipResolver(episode, board)(shotId);
  if (!clip) throw new Error(`outfit_clip_required: select a verified clip for ${shotId} first (video_status select_take)`);
  const relative = path.posix.join('images', 'outfit-frames', `${characterId}-${shotId}-${clip.sha256.slice(0, 12)}-${Math.round(atSeconds * 1000)}ms.png`);
  const file = path.join(episode, 'storyboard', relative);
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = mkdtempSync(path.join(path.dirname(file), '.extract-'));
  try {
    const extracted = path.join(temp, 'frame.png');
    execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-n', '-ss', String(atSeconds), '-i', clip.path, '-frames:v', '1', extracted], { timeout: 60_000, stdio: 'pipe' });
    if (!existsSync(extracted)) throw new Error(`outfit_frame_outside_clip: ${shotId} has no frame at ${atSeconds} s`);
    const expected = verifyImageFile(extracted).sha256;
    if (input.frameSha256 && (!existsSync(file) || digest(file) !== expected || input.frameSha256 !== expected))
      throw new Error('outfit_frame_changed: inspect a fresh extraction before approval');
    renameSync(extracted, file);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const { sha256, width, height } = verifyImageFile(file);
  const candidate = { file, sha256, width, height, clip: clip.clip, clipSha256: clip.sha256, outfit };
  if (!input.frameSha256) return { status: 'needs_review' as const, candidate,
    nextAction: 'Open the frame. If the clothing and build are right, repeat the call with frameSha256 and approvedBy.' };
  if (input.frameSha256 !== sha256) throw new Error('outfit_frame_changed: inspect the current frame and repeat with its SHA-256');
  if (!input.approvedBy) throw new Error('outfit_approver_required: name who approved this frame');
  const frame: OutfitFrame = { id: `${characterId}-${shotId}-${sha256.slice(0, 12)}`, characterId, outfit, file: relative, sha256,
    viewpoint: input.viewpoint, framing: input.framing, posture: input.posture, shows: input.shows,
    source: { shotId, clip: clip.clip, clipSha256: clip.sha256, atSeconds }, from, ...(input.through ? { through: input.through } : {}),
    approvedBy: input.approvedBy, approvedAt: new Date().toISOString() };
  updateFrames(episode, frames => [...frames.filter(item => item.id !== frame.id), frame]);
  return { status: 'approved' as const, frame };
}

export function retireOutfitFrame(episode: string, frameId: string, reason: string) {
  updateFrames(episode, frames => {
    if (!frames.some(frame => frame.id === frameId && !frame.retired)) throw new Error('outfit_frame_missing: ' + frameId);
    return frames.map(frame => frame.id === frameId ? { ...frame, retired: { reason, at: new Date().toISOString() } } : frame);
  });
  return { status: 'retired' as const, frameId };
}

const aspectWords = (aspect: string) => aspect.replaceAll('_', ' ');
/** What the frame decides for its owner, and what it does not. */
export function outfitPurpose(frame: OutfitFrame): string {
  const shown = Object.entries(frame.shows).map(([aspect, words]) => `${aspectWords(aspect)}: ${words}`).join('; ');
  return `${frame.characterId}'s approved clothing and how it sits on ${frame.characterId}'s body (${shown}). ` +
    `Use it only for ${frame.characterId}. Its pose, crop, place, light and any other person do not apply`;
}
export const outfitPriority = (characterId: string, image: string) =>
  `${image} decides ${characterId}'s clothing over every sheet, earlier picture and layout figure. Add no garment it does not show.`;

// Hidden parts cannot confirm a match, whatever the reviewer wrote.
const HIDDEN_BY: Record<string, readonly OutfitAspect[]> = {
  shoulders: ['shoulders', 'straps_or_sleeves'],
  hair_covering_shoulders: ['shoulders', 'straps_or_sleeves'],
  torso: ['neckline', 'chest', 'waist', 'fit', 'layers'],
  feet_or_legs: ['limbs', 'length'],
  bulky_garment: SILHOUETTE_ASPECTS,
  foreground_object: OUTFIT_ASPECTS,
  other_character: OUTFIT_ASPECTS,
};
export interface OutfitComparison {
  frameId: string; frameSha256: string; frameFile: string;
  observations: OutfitObservation[]; mismatches: OutfitAspect[]; manual: string[];
}
export function compareOutfit(frame: OutfitFrame, observations: OutfitObservation[],
  view: { viewpoint: string; posture: string; perspective: string; occlusions: string[] }): OutfitComparison {
  const wanted = Object.keys(frame.shows) as OutfitAspect[];
  const seen = observations.map(row => row.aspect);
  const missing = [...new Set<OutfitAspect>([...wanted, 'layers'])].filter(aspect => !seen.includes(aspect));
  if (missing.length || new Set(seen).size !== seen.length)
    throw new Error(`outfit_comparison_required: compare ${frame.characterId} with ${frame.file} once for each of ${[...new Set([...wanted, 'layers'])].join(', ')}` +
      (missing.length ? `; missing ${missing.join(', ')}` : ''));
  const front = ['front', 'three_quarter_front'];
  const sameSide = view.viewpoint !== 'unknown' && (view.viewpoint === frame.viewpoint || front.includes(view.viewpoint) && front.includes(frame.viewpoint));
  const samePose = view.viewpoint === frame.viewpoint && sameSide && view.posture === frame.posture && view.posture !== 'unknown';
  const hidden = new Set(view.occlusions.flatMap(name => HIDDEN_BY[name] ?? []));
  const mismatches: OutfitAspect[] = [], manual: string[] = [];
  for (const { aspect, state } of observations) {
    const uncertain = state === 'not_visible' ? 'hidden' : state === 'match' && hidden.has(aspect) ? 'occluded'
      : !sameSide ? 'other_view' : view.perspective !== 'normal' ? 'perspective'
      : isSilhouette(aspect) && !samePose ? 'other_pose' : undefined;
    // An added or missing garment shows from any side.
    if (state === 'mismatch' && (!uncertain || aspect === 'layers')) mismatches.push(aspect);
    else if (uncertain) manual.push(`outfit_${uncertain}:${aspect}`);
  }
  return { frameId: frame.id, frameSha256: frame.sha256, frameFile: frame.file, observations, mismatches, manual };
}

/** What differs from the approved frame, and what it should be. */
export const outfitDifferences = (frame: OutfitFrame, comparison: OutfitComparison | undefined) =>
  (comparison?.observations.filter(row => comparison.mismatches.includes(row.aspect)) ?? [])
    .map(row => `${aspectWords(row.aspect)} (now: ${row.observed}${frame.shows[row.aspect] ? `; restore: ${frame.shows[row.aspect]}` : ''})`);
/** One edit line per person: the parts that differ, the frame that shows them, and what stays. */
export function outfitCorrection(frame: OutfitFrame, comparison: OutfitComparison | undefined, image: string, face?: string): string {
  const id = frame.characterId, fixes = outfitDifferences(frame, comparison);
  return `${image} is ${outfitPurpose(frame)}. For ${id}, change only ${fixes.length ? fixes.join('; ') : 'the clothing that differs from ' + image} to match ${image}.` +
    (face ? ` ${face} is ${id}'s registered face: keep that face and hair.` : '');
}
export const keepOthers = (ids: string[]) => (ids.length ? `Leave ${ids.join(' and ')} exactly as they are: face, body, clothing, pose and place. ` : '') +
  'Keep the camera, crop, every pose and expression, the objects, the light and the background unchanged.';
