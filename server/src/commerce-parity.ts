/**
 * Commercial product parity contracts, side-by-side ROI evidence extraction,
 * SHA-256-bound invariant observation receipts, video-generation promotion gates,
 * and atomic master verification updates for storyboard/commerce.json.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { requiredRead } from './frame-evidence.js';
import { verifyImageFile } from './image-media.js';
import { clipResolver, type OutfitBoard } from './outfit-frames.js';
import { atomicJson, routingHash, withFileLock, withinDirectory } from './routing-files.js';
import { evaluateWindowScript } from './scenes-vm.js';
import { parseInput } from './tool-define.js';

const FFMPEG = () => process.env.FFMPEG || 'ffmpeg';
const FFPROBE = () => process.env.FFPROBE || 'ffprobe';

const sha = z.string().regex(/^[a-f0-9]{64}$/, 'Expected a 64-character lowercase hex SHA-256 digest');
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a lowercase kebab-case identifier');
const shotIdSchema = z.string().trim().min(1).max(80);
const momentIdSchema = z.string().trim().min(1).max(120);
const unit = z.number().finite().min(0).max(1);

export const COMMERCE_WORK_DIR = '.work/commerce-parity';

export const parityPhotoSchema = z.object({
  file: z.string().trim().min(1).max(300),
  sha256: sha,
  view: z.string().trim().min(1).max(40),
}).strict();

export const parityInvariantSchema = z.object({
  id: slug,
  expect: z.string().trim().min(3).max(300),
  required: z.literal(true).optional(),
  exactText: z.string().trim().min(1).max(200).optional(),
}).strict();

export const parityContractSchema = z.object({
  variant: z.string().trim().min(1).max(300),
  photos: z.array(parityPhotoSchema).min(1).max(8),
  invariants: z.array(parityInvariantSchema).min(1).max(24),
  unverifiedViews: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
}).strict().superRefine((val, ctx) => {
  const seen = new Set<string>();
  for (const [index, inv] of val.invariants.entries()) {
    if (seen.has(inv.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['invariants', index, 'id'],
        message: `duplicate invariant id "${inv.id}"`,
      });
    }
    seen.add(inv.id);
  }
  if (!val.invariants.some(inv => inv.required === true)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['invariants'],
      message: 'mark at least one invariant required:true',
    });
  }
});

export type ParityContract = z.infer<typeof parityContractSchema>;
export type ParityInvariant = z.infer<typeof parityInvariantSchema>;

export const commerceReadRefSchema = z.object({
  shotId: shotIdSchema,
  momentId: momentIdSchema,
}).strict();
export type CommerceReadRef = z.infer<typeof commerceReadRefSchema>;

export const commerceParityViewSchema = z.object({
  box: z.tuple([unit, unit, unit, unit]),
  atSeconds: z.number().finite().nonnegative().optional(),
  read: commerceReadRefSchema.optional(),
}).strict();
export type CommerceParityView = z.infer<typeof commerceParityViewSchema>;

export const commerceObservationSchema = z.object({
  id: slug,
  state: z.enum(['match', 'mismatch', 'not_visible']),
  seen: z.string().trim().min(3).max(500),
  read: z.string().max(200).optional(),
}).strict();
export type CommerceObservation = z.infer<typeof commerceObservationSchema>;

export const commerceParitySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('check'),
    episodeDir: z.string().trim().min(1),
  }).strict(),
  z.object({
    action: z.literal('prepare'),
    episodeDir: z.string().trim().min(1),
    propId: slug,
    target: z.enum(['still', 'take', 'master']),
    mediaPath: z.string().trim().min(1),
    views: z.array(commerceParityViewSchema).min(1).max(24),
  }).strict(),
  z.object({
    action: z.literal('review'),
    episodeDir: z.string().trim().min(1),
    evidenceId: sha,
    reviewer: z.string().trim().min(1).max(200),
    notShown: z.literal(true).optional(),
    observations: z.array(commerceObservationSchema).max(24).default([]),
    supersede: z.string().trim().min(10).max(500).optional(),
  }).strict(),
]);
export type CommerceParityInput = z.infer<typeof commerceParitySchema>;

export type ParityVerdict = 'pass' | 'fail' | 'unclear' | 'not_shown';

export interface ResolvedCommerceObservation {
  id: string;
  state: 'match' | 'mismatch' | 'not_visible';
  seen: string;
  read?: string;
}

export interface CommerceReceiptRecord {
  version: 1;
  propId: string;
  target: 'still' | 'take' | 'master';
  mediaSha256: string;
  contractSha256: string;
  evidenceId: string;
  verdict: ParityVerdict;
  notShown?: true;
  observations: ResolvedCommerceObservation[];
  reviewer: string;
  reviewedAt: string;
  supersede?: string;
  editPrompt?: string;
  history?: Array<Omit<CommerceReceiptRecord, 'history'>>;
}

interface EvidencePacket {
  version: 1;
  evidenceId: string;
  propId: string;
  target: 'still' | 'take' | 'master';
  mediaPath: string;
  mediaSha256: string;
  contractSha256: string;
  views: Array<{
    index: number;
    box: [number, number, number, number];
    atSeconds?: number;
    read?: CommerceReadRef;
    frameFile: string;
    cropFile: string;
    compareFile: string;
    nativeFrameSize: { width: number; height: number };
    nativeCropSize: { width: number; height: number };
  }>;
  evidenceFiles: Record<string, string>;
  preparedAt: string;
}

export interface CommerceIssue {
  code: string;
  what: string;
  propId?: string;
  shotId?: string;
}

export interface CommerceGate {
  status: 'off' | 'clear' | 'blocked';
  issues: CommerceIssue[];
  reads: Array<{ propId: string; shotId: string }>;
}

type BoardCard = {
  id?: string;
  scene?: number;
  type?: string;
  referenceImage?: unknown;
  moments?: Array<{
    id?: string;
    requiresRead?: boolean;
    pictureNeed?: string;
    readWindow?: { start: number; end: number };
  }>;
  visual?: {
    bg?: unknown;
    props?: unknown;
    worn?: Record<string, string>;
    propUsage?: Array<{ propId?: unknown; visible?: unknown }>;
    character?: unknown;
    characters?: unknown;
    bystanders?: unknown;
    frames?: { start?: unknown; end?: unknown; endProps?: unknown };
    guideFrames?: Array<{ path?: unknown; visibleSubjects?: unknown }>;
  };
};

type BoardShape = Omit<OutfitBoard, 'SCENES'> & {
  STRUCTURE?: {
    scenes?: Array<{
      no?: number;
      frames?: { start?: unknown; end?: unknown };
      parts?: Array<{ from?: string; frames?: { start?: unknown; end?: unknown } }>;
    }>;
  };
  SCENES?: BoardCard[];
  SB_DOC?: { props?: unknown; characters?: unknown } & Record<string, unknown>;
};

export function contractHash(contract: ParityContract): string {
  return routingHash({
    variant: contract.variant,
    photos: contract.photos.map(p => p.sha256),
    invariants: contract.invariants,
  });
}

function fileSha256(filePath: string): string {
  const fd = openSync(filePath, 'r');
  try {
    const hasher = createHash('sha256');
    const chunk = Buffer.allocUnsafe(64 * 1024);
    let bytesRead = 0;
    while ((bytesRead = readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      hasher.update(bytesRead === chunk.length ? chunk : chunk.subarray(0, bytesRead));
    }
    return hasher.digest('hex');
  } finally {
    closeSync(fd);
  }
}

function normalizeExactText(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function resolveRoots(episodeDir: string): { episodeReal: string; channelDir: string } {
  const episodeReal = realpathSync.native(path.resolve(episodeDir));
  let cursor = episodeReal;
  while (cursor !== path.dirname(cursor)) {
    const parent = path.dirname(cursor);
    if (path.basename(parent) === 'episodes') {
      return { episodeReal, channelDir: path.dirname(parent) };
    }
    cursor = parent;
  }
  return { episodeReal, channelDir: episodeReal };
}

function propRowsFromDoc(rawProps: unknown): Array<{ id: string } & Record<string, unknown>> {
  if (Array.isArray(rawProps)) {
    return rawProps
      .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
      .map(row => ({ ...row, id: typeof row.id === 'string' ? row.id.trim() : '' }))
      .filter(row => !!row.id);
  }
  if (rawProps && typeof rawProps === 'object') {
    return Object.entries(rawProps as Record<string, unknown>)
      .filter(([, row]) => !!row && typeof row === 'object')
      .map(([id, row]) => ({ ...(row as Record<string, unknown>), id: typeof (row as { id?: unknown }).id === 'string' ? String((row as { id: string }).id).trim() : id.trim() }))
      .filter(row => !!row.id);
  }
  return [];
}

function stringIds(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    if (typeof entry === 'string') return entry.trim() ? [entry.trim()] : [];
    if (entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string') {
      const id = (entry as { id: string }).id.trim();
      return id ? [id] : [];
    }
    return [];
  });
}

interface VerifiedContract {
  contract: ParityContract;
  contractSha256: string;
  propFolder: string;
  photoPaths: Array<{ file: string; path: string; sha256: string; view: string }>;
}

function loadVerifiedContract(channelDir: string, propId: string): { ok: true; value: VerifiedContract } | { ok: false; reason: string } {
  const propsRoot = path.join(channelDir, 'assets', 'props');
  const propFolder = path.join(propsRoot, propId);
  const productPath = path.join(propFolder, 'product.json');
  if (!existsSync(productPath)) {
    return { ok: false, reason: `Missing assets/props/${propId}/product.json with parity contract` };
  }
  let propFolderReal: string;
  let productReal: string;
  try {
    const propsRootReal = realpathSync.native(propsRoot);
    propFolderReal = realpathSync.native(propFolder);
    productReal = realpathSync.native(productPath);
    if (!withinDirectory(propsRootReal, propFolderReal) || !withinDirectory(propFolderReal, productReal) || !statSync(productReal).isFile()) {
      return { ok: false, reason: `assets/props/${propId}/product.json lies outside the prop folder` };
    }
  } catch {
    return { ok: false, reason: `Unreadable assets/props/${propId}/product.json` };
  }
  let parsedProduct: Record<string, unknown>;
  try {
    const raw = JSON.parse(readFileSync(productReal, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error();
    parsedProduct = raw as Record<string, unknown>;
  } catch {
    return { ok: false, reason: `Invalid JSON in assets/props/${propId}/product.json` };
  }
  if (parsedProduct.parity === undefined) {
    return { ok: false, reason: `Missing "parity" contract in assets/props/${propId}/product.json` };
  }
  const checked = parityContractSchema.safeParse(parsedProduct.parity);
  if (!checked.success) {
    const detail = checked.error.issues.map(i => `${i.path.join('.') || 'parity'}: ${i.message}`).join('; ');
    return { ok: false, reason: `Invalid parity contract in assets/props/${propId}/product.json (${detail})` };
  }
  const contract = checked.data;
  const photoPaths: VerifiedContract['photoPaths'] = [];
  for (const photo of contract.photos) {
    if (path.isAbsolute(photo.file)) {
      return { ok: false, reason: `Listing photo "${photo.file}" in assets/props/${propId}/product.json must be relative to the prop folder` };
    }
    const candidate = path.resolve(propFolderReal, photo.file);
    let realPhoto: string;
    try {
      if (!existsSync(candidate)) throw new Error();
      realPhoto = realpathSync.native(candidate);
      if (!withinDirectory(propFolderReal, realPhoto) || !statSync(realPhoto).isFile()) throw new Error();
      const meta = verifyImageFile(realPhoto);
      if (meta.sha256 !== photo.sha256) {
        return {
          ok: false,
          reason: `Listing photo assets/props/${propId}/${photo.file} SHA-256 changed (expected ${photo.sha256}, found ${meta.sha256})`,
        };
      }
    } catch {
      return { ok: false, reason: `Missing or undecodable listing photo assets/props/${propId}/${photo.file}` };
    }
    photoPaths.push({ file: photo.file, path: realPhoto, sha256: photo.sha256, view: photo.view });
  }
  return {
    ok: true,
    value: {
      contract,
      contractSha256: contractHash(contract),
      propFolder: propFolderReal,
      photoPaths,
    },
  };
}

function receiptPath(episodeReal: string, mediaSha256: string, propId: string): string {
  return path.join(episodeReal, COMMERCE_WORK_DIR, 'receipts', `${mediaSha256}-${propId}.json`);
}

function readReceipt(episodeReal: string, mediaSha256: string, propId: string): CommerceReceiptRecord | undefined {
  const file = receiptPath(episodeReal, mediaSha256, propId);
  if (!existsSync(file)) return undefined;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as CommerceReceiptRecord;
    if (parsed?.version !== 1 || parsed.mediaSha256 !== mediaSha256 || parsed.propId !== propId) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

function readCurrentReceipt(
  episodeReal: string,
  mediaSha256: string,
  propId: string,
  contractSha256: string,
  target?: 'still' | 'take' | 'master',
): CommerceReceiptRecord | undefined {
  const saved = readReceipt(episodeReal, mediaSha256, propId);
  if (!saved || saved.contractSha256 !== contractSha256) return undefined;
  if (target && saved.target !== target) return undefined;
  return saved;
}

interface ShotStill {
  relPath: string;
  absPath: string;
  sha256: string;
}

function collectShotStills(episodeReal: string, channelDir: string, board: BoardShape, card: BoardCard): ShotStill[] {
  const boardDir = path.join(episodeReal, 'storyboard');
  const rawFiles: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) rawFiles.push(v.trim());
  };
  push(card.referenceImage);
  push(card.visual?.bg);
  push(card.visual?.frames?.start);
  push(card.visual?.frames?.end);
  for (const guide of card.visual?.guideFrames ?? []) push(guide?.path);

  const scene = board.STRUCTURE?.scenes?.find(s => s.no === card.scene);
  if (scene) {
    const members = (board.SCENES ?? []).filter(s => s.scene === card.scene && !['broll', 'outro'].includes(String(s.type ?? '')));
    const idx = members.indexOf(card);
    if (idx >= 0) {
      const part = scene.parts?.find(p => p.from === card.id);
      if (idx === 0) push(scene.frames?.start);
      push(part?.frames?.start);
      if (idx === members.length - 1 || scene.parts?.some(p => p.from === members[idx + 1]?.id)) {
        const last = members.slice(0, idx + 1).reverse().find(s => scene.parts?.some(p => p.from === s.id));
        push(last ? scene.parts?.find(p => p.from === last.id)?.frames?.end : scene.frames?.end);
      }
    }
  }

  const seenDigests = new Set<string>();
  const out: ShotStill[] = [];
  const boundaryRoot = withinDirectory(channelDir, episodeReal) ? channelDir : episodeReal;
  for (const rel of rawFiles) {
    const target = path.resolve(boardDir, rel);
    if (!existsSync(target)) continue;
    try {
      const real = realpathSync.native(target);
      if (!withinDirectory(boundaryRoot, real) || !statSync(real).isFile()) continue;
      const sha256 = fileSha256(real);
      if (seenDigests.has(sha256)) continue;
      seenDigests.add(sha256);
      out.push({ relPath: rel, absPath: real, sha256 });
    } catch {
      continue;
    }
  }
  return out;
}

function buildWornMapByShot(cards: BoardCard[]): Map<string, Set<string>> {
  const active = new Map<string, string>();
  const byShot = new Map<string, Set<string>>();
  for (const card of cards) {
    for (const [actor, outfitId] of Object.entries(card.visual?.worn ?? {})) {
      if (outfitId === 'default' || !outfitId) active.delete(actor);
      else active.set(actor, outfitId);
    }
    if (!card.id) continue;
    const cast = new Set([
      ...stringIds(card.visual?.character),
      ...stringIds(card.visual?.characters),
      ...stringIds(card.visual?.bystanders),
      ...(card.visual?.guideFrames ?? []).flatMap(g => stringIds(g?.visibleSubjects)),
    ]);
    const wornProps = new Set<string>();
    for (const [actor, propId] of active.entries()) {
      if (!cast.size || cast.has(actor)) wornProps.add(propId);
    }
    for (const outfitId of Object.values(card.visual?.worn ?? {})) {
      if (outfitId && outfitId !== 'default') wornProps.add(outfitId);
    }
    byShot.set(card.id, wornProps);
  }
  return byShot;
}

function cardTouchesProp(card: BoardCard | undefined, propId: string, wornAtShot?: Set<string>): boolean {
  if (!card) return false;
  if (stringIds(card.visual?.props).includes(propId)) return true;
  if (stringIds(card.visual?.frames?.endProps).includes(propId)) return true;
  if ((card.visual?.propUsage ?? []).some(u => u?.propId === propId && u.visible !== false)) return true;
  if ((card.visual?.guideFrames ?? []).some(g => stringIds(g?.visibleSubjects).includes(propId))) return true;
  if (wornAtShot?.has(propId)) return true;
  return false;
}

function buildEditPrompt(propId: string, contract: ParityContract, observations: ResolvedCommerceObservation[]): string {
  const invMap = new Map(contract.invariants.map(inv => [inv.id, inv]));
  const mismatches = observations.filter(o => o.state === 'mismatch');
  const clauses = mismatches.map(obs => {
    const inv = invMap.get(obs.id);
    const expected = inv
      ? `"${inv.expect}"${inv.exactText ? ` (exact text "${inv.exactText}")` : ''}`
      : 'contract match';
    const observed = `"${obs.seen}"${obs.read !== undefined ? ` (read "${obs.read}")` : ''}`;
    return `${obs.id}: expected ${expected}, seen ${observed}`;
  });
  return `Correct only the product (${propId}); keep faces, bodies, poses, framing, background and lighting unchanged. ${clauses.join('; ')}.`;
}

function describeFailedReceipt(propId: string, stillPath: string, contract: ParityContract, receipt: CommerceReceiptRecord): string {
  const invMap = new Map(contract.invariants.map(inv => [inv.id, inv]));
  const parts = receipt.observations
    .filter(o => o.state === 'mismatch')
    .map(o => {
      const inv = invMap.get(o.id);
      return `${o.id} (expected "${inv?.expect ?? ''}"${inv?.exactText ? ` / "${inv.exactText}"` : ''}, seen "${o.seen}"${o.read !== undefined ? ` / read "${o.read}"` : ''})`;
    });
  return `Still ${stillPath} failed parity for ${propId}: ${parts.join('; ') || 'mismatch recorded'}. Repair with shot_image {editExisting:true} using editPrompt, then re-review.`;
}

type CommerceLoadResult =
  | { state: 'off'; commerceStatus: string }
  | { state: 'invalid'; what: string }
  | { state: 'active'; file: string; sha256: string; record: Record<string, unknown>; products: Array<Record<string, unknown>> };

function loadCommerceRecord(episodeReal: string): CommerceLoadResult {
  const file = path.join(episodeReal, 'storyboard', 'commerce.json');
  if (!existsSync(file)) return { state: 'off', commerceStatus: 'absent' };
  let bytes: Buffer;
  let parsed: unknown;
  try {
    bytes = readFileSync(file);
    parsed = JSON.parse(bytes.toString('utf8'));
  } catch {
    return { state: 'invalid', what: 'Fix malformed JSON in storyboard/commerce.json.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { state: 'invalid', what: 'storyboard/commerce.json must contain a JSON object.' };
  }
  const record = parsed as Record<string, unknown>;
  const status = typeof record.status === 'string' ? record.status : '';
  if (status !== 'confirmed') return { state: 'off', commerceStatus: status || 'unconfirmed' };
  const serial = record.serial;
  if (serial && typeof serial === 'object' && !Array.isArray(serial) && (serial as Record<string, unknown>).linkThisEpisode === false) {
    return { state: 'off', commerceStatus: 'confirmed_unlinked_serial' };
  }
  if (!Array.isArray(record.products) || record.products.length === 0 || record.products.some(p => !p || typeof p !== 'object' || Array.isArray(p))) {
    return { state: 'invalid', what: 'storyboard/commerce.json has status:"confirmed" without a valid non-empty products[] array.' };
  }
  return {
    state: 'active',
    file,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    record,
    products: record.products as Array<Record<string, unknown>>,
  };
}

export function commerceGate(
  episodeDir: string,
  board: OutfitBoard,
  shotIds: string[],
  submitted?: Iterable<string>,
): CommerceGate {
  const { episodeReal, channelDir } = resolveRoots(episodeDir);
  const loaded = loadCommerceRecord(episodeReal);
  if (loaded.state === 'off') return { status: 'off', issues: [], reads: [] };
  if (loaded.state === 'invalid') {
    return {
      status: 'blocked',
      issues: [{ code: 'commerce_record_invalid', what: loaded.what }],
      reads: [],
    };
  }

  const typedBoard = board as BoardShape;
  const cards = typedBoard.SCENES ?? [];
  const cardById = new Map<string, BoardCard>();
  for (const card of cards) if (card.id) cardById.set(card.id, card);
  const wornByShot = buildWornMapByShot(cards);
  const registeredProps = new Set(propRowsFromDoc(typedBoard.SB_DOC?.props).map(p => p.id));

  const requestedIds = [...new Set(shotIds.filter((id): id is string => typeof id === 'string' && !!id.trim()))];
  const submittedSet = submitted !== undefined ? new Set(submitted) : undefined;
  const issues: CommerceIssue[] = [];
  const readsInRequest: Array<{ propId: string; shotId: string }> = [];

  for (const [index, product] of loaded.products.entries()) {
    const rawPropId = typeof product.propId === 'string' ? product.propId.trim() : '';
    if (!rawPropId || !slug.safeParse(rawPropId).success || !registeredProps.has(rawPropId)) {
      const what = !rawPropId
        ? `Set storyboard/commerce.json products[${index}].propId to a registered SB_DOC.props id.`
        : `Register prop "${rawPropId}" in storyboard/scenes.js SB_DOC.props or fix storyboard/commerce.json products[${index}].propId.`;
      if (requestedIds.length) {
        for (const sid of requestedIds) {
          issues.push({ code: 'commerce_record_invalid', ...(rawPropId ? { propId: rawPropId } : {}), shotId: sid, what });
        }
      } else {
        issues.push({ code: 'commerce_record_invalid', ...(rawPropId ? { propId: rawPropId } : {}), what });
      }
      continue;
    }

    const propId = rawPropId;
    const rawReads = Array.isArray(product.reads) ? product.reads : undefined;
    const namedReadShots = new Set<string>(
      (rawReads ?? [])
        .map(r => (r && typeof r === 'object' && typeof (r as { shotId?: unknown }).shotId === 'string' ? (r as { shotId: string }).shotId.trim() : ''))
        .filter(Boolean),
    );

    const affectedShots = requestedIds.filter(sid => namedReadShots.has(sid) || cardTouchesProp(cardById.get(sid), propId, wornByShot.get(sid)));

    const contractCheck = loadVerifiedContract(channelDir, propId);
    const readProblems: string[] = [];
    const validReads: CommerceReadRef[] = [];
    if (!rawReads || rawReads.length === 0) {
      readProblems.push(`Add at least one {shotId, momentId} entry to storyboard/commerce.json products[].reads for "${propId}".`);
    } else {
      for (const [rIdx, entry] of rawReads.entries()) {
        const parsedRead = commerceReadRefSchema.safeParse(entry);
        if (!parsedRead.success) {
          readProblems.push(`Invalid products[].reads[${rIdx}] for "${propId}" in storyboard/commerce.json; expected {shotId, momentId}.`);
          continue;
        }
        const { shotId: rShotId, momentId: rMomentId } = parsedRead.data;
        const rCard = cardById.get(rShotId);
        if (!rCard) {
          readProblems.push(`Declared read shot "${rShotId}" for "${propId}" does not exist on the board.`);
          continue;
        }
        if (!cardTouchesProp(rCard, propId, wornByShot.get(rShotId)) || !stringIds(rCard.visual?.props).includes(propId)) {
          readProblems.push(`Declared read shot "${rShotId}" must list "${propId}" in visual.props.`);
          continue;
        }
        const moment = rCard.moments?.find(m => m.id === rMomentId);
        if (!moment) {
          readProblems.push(`Declared read moment "${rMomentId}" on shot "${rShotId}" does not exist.`);
          continue;
        }
        if (!requiredRead(moment as Parameters<typeof requiredRead>[0])) {
          readProblems.push(`Declared read moment "${rMomentId}" on shot "${rShotId}" must set requiresRead:true (or pictureNeed:"required" with readWindow).`);
          continue;
        }
        validReads.push({ shotId: rShotId, momentId: rMomentId });
      }
    }

    for (const r of validReads) {
      if (requestedIds.includes(r.shotId) && !readsInRequest.some(existing => existing.propId === propId && existing.shotId === r.shotId)) {
        readsInRequest.push({ propId, shotId: r.shotId });
      }
    }

    if (!contractCheck.ok || readProblems.length > 0) {
      const what = !contractCheck.ok ? contractCheck.reason : readProblems.join(' ');
      for (const sid of affectedShots) {
        issues.push({ code: 'commerce_record_invalid', propId, shotId: sid, what });
      }
      continue;
    }

    const { contract, contractSha256 } = contractCheck.value;
    const validReadShotIds = new Set(validReads.map(r => r.shotId));

    for (const sid of affectedShots) {
      const card = cardById.get(sid);
      if (!card) continue;
      const allStills = collectShotStills(episodeReal, channelDir, typedBoard, card);
      const stills = submittedSet ? allStills.filter(s => submittedSet.has(s.sha256)) : allStills;
      const isRead = validReadShotIds.has(sid);

      const receipts = new Map<string, CommerceReceiptRecord | undefined>();
      for (const still of stills) {
        receipts.set(still.sha256, readCurrentReceipt(episodeReal, still.sha256, propId, contractSha256, 'still'));
      }

      const failedStill = stills.find(s => receipts.get(s.sha256)?.verdict === 'fail');
      if (failedStill) {
        issues.push({
          code: 'commerce_parity_failed',
          propId,
          shotId: sid,
          what: describeFailedReceipt(propId, failedStill.relPath, contract, receipts.get(failedStill.sha256)!),
        });
        continue;
      }

      if (!isRead) continue;

      if (stills.length === 0) {
        issues.push({
          code: 'commerce_parity_required',
          propId,
          shotId: sid,
          what: `Shot ${sid} is a declared read for "${propId}" with no submitted board still. Generate its shot still and run commerce_parity prepare (target:"still").`,
        });
        continue;
      }

      const missingStills = stills.filter(s => !receipts.get(s.sha256));
      if (missingStills.length > 0) {
        issues.push({
          code: 'commerce_parity_required',
          propId,
          shotId: sid,
          what: `Review ${missingStills.map(s => s.relPath).join(', ')} on shot ${sid} for "${propId}" with commerce_parity prepare (target:"still") and commerce_parity review.`,
        });
        continue;
      }

      if (!stills.some(s => receipts.get(s.sha256)?.verdict === 'pass')) {
        issues.push({
          code: 'commerce_parity_required',
          propId,
          shotId: sid,
          what: `At least one submitted still on declared read shot ${sid} must pass commerce_parity review for "${propId}".`,
        });
      }
    }
  }

  return {
    status: issues.length > 0 ? 'blocked' : 'clear',
    issues,
    reads: readsInRequest,
  };
}

export function assertCommerceGate(...args: Parameters<typeof commerceGate>): void {
  const gate = commerceGate(...args);
  if (gate.status !== 'blocked') return;
  const first = gate.issues[0];
  const message = gate.issues
    .map(i => `${i.code}${i.shotId ? ` (${i.shotId})` : ''}${i.propId ? ` [${i.propId}]` : ''}: ${i.what}`)
    .join(' / ');
  throw Object.assign(new Error(message), {
    code: first?.code ?? 'commerce_parity_required',
    report: {
      code: first?.code ?? 'commerce_parity_required',
      message,
      videoSubmitted: false,
      commerceParity: gate,
    },
  });
}

function loadEpisodeBoard(episodeReal: string): BoardShape {
  const boardFile = path.join(episodeReal, 'storyboard', 'scenes.js');
  if (!existsSync(boardFile)) throw new Error(`storyboard_missing: ${boardFile} does not exist`);
  return evaluateWindowScript(readFileSync(boardFile, 'utf8'), { filename: boardFile }) as unknown as BoardShape;
}

function probeVideoDurationSeconds(mediaPath: string): number | undefined {
  try {
    const out = execFileSync(
      FFPROBE(),
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration:format=duration', '-of', 'json', mediaPath],
      { timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] },
    ).toString('utf8');
    const parsed = JSON.parse(out) as { streams?: Array<{ duration?: string }>; format?: { duration?: string } };
    const candidates = [parsed.streams?.[0]?.duration, parsed.format?.duration]
      .map(v => (v !== undefined ? Number(v) : NaN))
      .filter(n => Number.isFinite(n) && n > 0);
    return candidates[0];
  } catch {
    return undefined;
  }
}

function buildComparisonSheet(cropPath: string, listingPhotos: string[], outPath: string): void {
  const inputs = [cropPath, ...listingPhotos];
  const args: string[] = ['-nostdin', '-v', 'error', '-y'];
  for (const file of inputs) args.push('-i', file);
  if (inputs.length === 1) {
    args.push('-frames:v', '1', outPath);
  } else {
    const scaled = inputs.map((_, idx) => `[${idx}:v]scale=-2:512:flags=lanczos,setsar=1[v${idx}]`).join(';');
    const refs = inputs.map((_, idx) => `[v${idx}]`).join('');
    args.push('-filter_complex', `${scaled};${refs}hstack=inputs=${inputs.length}[out]`, '-map', '[out]', '-frames:v', '1', outPath);
  }
  execFileSync(FFMPEG(), args, { timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
}

export interface MasterCommerceWriteOutcome {
  verifiedMasterSha256: string | null;
  holds: string[];
  preservedHolds: string[];
  allProductsPassed: boolean;
}

export function applyMasterParityToCommerce(
  episodeDir: string,
  propId: string,
  masterSha256: string,
  verdict: ParityVerdict,
  mismatchedInvariantIds: string[],
  expectedCommerceSha256?: string,
): MasterCommerceWriteOutcome | undefined {
  const { episodeReal, channelDir } = resolveRoots(episodeDir);
  const commerceFile = path.join(episodeReal, 'storyboard', 'commerce.json');
  if (!existsSync(commerceFile)) return undefined;

  const initialSha = expectedCommerceSha256 ?? createHash('sha256').update(readFileSync(commerceFile)).digest('hex');

  return withFileLock(commerceFile + '.lock', 'commerce_record_busy', () => {
    if (!existsSync(commerceFile)) throw new Error('commerce_record_changed: storyboard/commerce.json was removed while writing');
    const currentBytes = readFileSync(commerceFile);
    const currentSha = createHash('sha256').update(currentBytes).digest('hex');
    if (currentSha !== initialSha) {
      throw new Error('commerce_record_changed: storyboard/commerce.json changed while writing master parity; re-run review');
    }

    let record: Record<string, unknown>;
    try {
      const parsed = JSON.parse(currentBytes.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      record = parsed as Record<string, unknown>;
    } catch {
      throw new Error('commerce_record_invalid: storyboard/commerce.json is not a valid JSON object');
    }

    if (record.status !== 'confirmed') return undefined;
    const serial = record.serial;
    if (serial && typeof serial === 'object' && !Array.isArray(serial) && (serial as Record<string, unknown>).linkThisEpisode === false) {
      return undefined;
    }

    const products = Array.isArray(record.products) ? (record.products as Array<Record<string, unknown>>) : [];
    const propPrefix = `visual_parity_mismatch:${propId}:`;
    const priorHolds = Array.isArray(record.holds) ? record.holds.filter((h): h is string => typeof h === 'string') : [];
    const retainedHolds = priorHolds.filter(h => !h.startsWith(propPrefix));

    const nextHolds = [...retainedHolds];
    if (verdict === 'fail') {
      for (const invId of mismatchedInvariantIds) {
        const tag = `${propPrefix}${invId}`;
        if (!nextHolds.includes(tag)) nextHolds.push(tag);
      }
    }

    let allProductsPassed = products.length > 0 && verdict === 'pass';
    if (allProductsPassed) {
      for (const entry of products) {
        const entryPropId = typeof entry?.propId === 'string' ? entry.propId.trim() : '';
        if (!entryPropId) {
          allProductsPassed = false;
          break;
        }
        const checkedContract = loadVerifiedContract(channelDir, entryPropId);
        if (!checkedContract.ok) {
          allProductsPassed = false;
          break;
        }
        const masterReceipt = readCurrentReceipt(episodeReal, masterSha256, entryPropId, checkedContract.value.contractSha256, 'master');
        if (!masterReceipt || masterReceipt.verdict !== 'pass') {
          allProductsPassed = false;
          break;
        }
      }
    }

    const nextVerified = allProductsPassed ? masterSha256 : null;
    const priorRevisions = record.revisions && typeof record.revisions === 'object' && !Array.isArray(record.revisions)
      ? (record.revisions as Record<string, unknown>)
      : {};
    const nextRecord: Record<string, unknown> = {
      ...record,
      revisions: {
        ...priorRevisions,
        verifiedMasterSha256: nextVerified,
      },
      holds: nextHolds,
    };

    atomicJson(commerceFile, nextRecord);
    return {
      verifiedMasterSha256: nextVerified,
      holds: nextHolds,
      preservedHolds: retainedHolds,
      allProductsPassed,
    };
  });
}

export function manageCommerceParity(raw: unknown): Record<string, unknown> {
  const input = parseInput(commerceParitySchema, raw);
  const { episodeReal, channelDir } = resolveRoots(input.episodeDir);

  if (input.action === 'check') {
    const board = loadEpisodeBoard(episodeReal);
    const allShotIds = (board.SCENES ?? []).map(c => c.id).filter((id): id is string => typeof id === 'string' && !!id);
    const gate = commerceGate(episodeReal, board, allShotIds);
    const loaded = loadCommerceRecord(episodeReal);
    if (loaded.state !== 'active') {
      return {
        action: 'check',
        episodeDir: episodeReal,
        commerceStatus: loaded.state === 'off' ? loaded.commerceStatus : 'invalid',
        gate,
      };
    }

    const clipOf = clipResolver(episodeReal, board);
    const productSummaries = loaded.products.map(product => {
      const propId = typeof product.propId === 'string' ? product.propId.trim() : '';
      const verified = propId && slug.safeParse(propId).success ? loadVerifiedContract(channelDir, propId) : undefined;
      const reads = Array.isArray(product.reads)
        ? product.reads.flatMap(r => {
            const p = commerceReadRefSchema.safeParse(r);
            return p.success ? [p.data] : [];
          })
        : [];
      const readTakes = [...new Set(reads.map(r => r.shotId))].map(shotId => {
        const clip = clipOf(shotId);
        if (!clip) return { shotId, takeStatus: 'no_selected_clip' as const };
        const receipt = verified?.ok
          ? readCurrentReceipt(episodeReal, clip.sha256, propId, verified.value.contractSha256, 'take')
          : undefined;
        return {
          shotId,
          clip: clip.clip,
          clipSha256: clip.sha256,
          takeStatus: receipt ? receipt.verdict : ('unreviewed' as const),
        };
      });
      return {
        propId,
        contractReady: !!verified?.ok,
        ...(verified && !verified.ok ? { contractIssue: verified.reason } : {}),
        reads,
        readTakes,
      };
    });

    const revisions = loaded.record.revisions && typeof loaded.record.revisions === 'object' && !Array.isArray(loaded.record.revisions)
      ? (loaded.record.revisions as Record<string, unknown>)
      : {};
    const holds = Array.isArray(loaded.record.holds) ? loaded.record.holds.filter((h): h is string => typeof h === 'string') : [];
    return {
      action: 'check',
      episodeDir: episodeReal,
      commerceStatus: 'confirmed',
      gate,
      products: productSummaries,
      verifiedMasterSha256: typeof revisions.verifiedMasterSha256 === 'string' ? revisions.verifiedMasterSha256 : null,
      holds,
    };
  }

  if (input.action === 'prepare') {
    const contractCheck = loadVerifiedContract(channelDir, input.propId);
    if (!contractCheck.ok) throw new Error(`commerce_record_invalid: ${contractCheck.reason}`);
    const { contract, contractSha256, photoPaths } = contractCheck.value;

    const boundaryRoot = withinDirectory(channelDir, episodeReal) ? channelDir : episodeReal;
    const candidateMedia = path.isAbsolute(input.mediaPath)
      ? input.mediaPath
      : existsSync(path.resolve(episodeReal, input.mediaPath))
        ? path.resolve(episodeReal, input.mediaPath)
        : path.resolve(episodeReal, 'storyboard', input.mediaPath);
    if (!existsSync(candidateMedia)) throw new Error(`commerce_view_invalid: media file does not exist at ${input.mediaPath}`);
    const mediaReal = realpathSync.native(candidateMedia);
    if (!withinDirectory(boundaryRoot, mediaReal) || !statSync(mediaReal).isFile()) {
      throw new Error('commerce_view_invalid: mediaPath must point to a file inside the channel or episode directory');
    }

    if (input.target === 'still') {
      if (input.views.length !== 1 || input.views[0].atSeconds !== undefined) {
        throw new Error('commerce_view_invalid: target "still" requires exactly one view without atSeconds');
      }
      verifyImageFile(mediaReal);
    } else {
      if (input.views.some(v => v.atSeconds === undefined)) {
        throw new Error(`commerce_view_invalid: target "${input.target}" requires atSeconds on every view`);
      }
      const duration = probeVideoDurationSeconds(mediaReal);
      if (duration !== undefined && input.views.some(v => (v.atSeconds ?? 0) > duration + 0.05)) {
        throw new Error(`commerce_view_invalid: view atSeconds exceeds video duration (${duration.toFixed(3)} s)`);
      }
    }

    for (const [idx, v] of input.views.entries()) {
      const [bx, by, bw, bh] = v.box;
      if (bw <= 0 || bh <= 0 || bx < 0 || by < 0 || bx + bw > 1.000001 || by + bh > 1.000001) {
        throw new Error(`commerce_view_invalid: views[${idx}].box must have positive width/height inside [0, 1]`);
      }
    }

    if (input.target === 'master') {
      const loaded = loadCommerceRecord(episodeReal);
      if (loaded.state !== 'active') {
        throw new Error('commerce_record_invalid: target "master" requires a confirmed, linked storyboard/commerce.json');
      }
      const productEntry = loaded.products.find(p => typeof p.propId === 'string' && p.propId.trim() === input.propId);
      if (!productEntry) {
        throw new Error(`commerce_record_invalid: "${input.propId}" is not listed in storyboard/commerce.json products[]`);
      }
      const declaredReads = Array.isArray(productEntry.reads)
        ? productEntry.reads.flatMap(r => {
            const p = commerceReadRefSchema.safeParse(r);
            return p.success ? [p.data] : [];
          })
        : [];
      if (!declaredReads.length) {
        throw new Error(`commerce_reads_pending: storyboard/commerce.json declares no reads for "${input.propId}"`);
      }
      for (const reqRead of declaredReads) {
        const matchingTimes = new Set(
          input.views
            .filter(v => v.read?.shotId === reqRead.shotId && v.read?.momentId === reqRead.momentId && v.atSeconds !== undefined)
            .map(v => Math.round((v.atSeconds as number) * 1000)),
        );
        if (matchingTimes.size < 3) {
          throw new Error(
            `commerce_reads_pending: master review for "${input.propId}" requires 3 distinct timestamps (start, middle, end) tagged with read {shotId:"${reqRead.shotId}", momentId:"${reqRead.momentId}"} (received ${matchingTimes.size}/3)`,
          );
        }
      }
    }

    const mediaSha256 = fileSha256(mediaReal);
    const evidenceId = routingHash({
      mediaSha256,
      propId: input.propId,
      contractSha256,
      target: input.target,
      views: input.views,
    });
    const evidenceDir = path.join(episodeReal, COMMERCE_WORK_DIR, 'evidence', evidenceId);
    mkdirSync(evidenceDir, { recursive: true });

    const evidenceFiles: Record<string, string> = {};
    for (const photo of photoPaths) evidenceFiles[photo.path] = photo.sha256;

    const preparedViews: EvidencePacket['views'] = [];
    const listingPaths = photoPaths.map(p => p.path);

    for (const [idx, v] of input.views.entries()) {
      const tag = String(idx + 1).padStart(2, '0');
      const frameFile = path.join(evidenceDir, `frame-${tag}.png`);
      const cropFile = path.join(evidenceDir, `crop-${tag}.png`);
      const compareFile = path.join(evidenceDir, `compare-${tag}.png`);

      const extractArgs = [
        '-nostdin',
        '-v',
        'error',
        '-y',
        ...(v.atSeconds !== undefined ? ['-ss', String(v.atSeconds)] : []),
        '-i',
        mediaReal,
        '-frames:v',
        '1',
        frameFile,
      ];
      try {
        execFileSync(FFMPEG(), extractArgs, { timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch {
        throw new Error(`commerce_view_invalid: failed to decode frame ${tag} from ${input.mediaPath}`);
      }
      if (!existsSync(frameFile)) {
        throw new Error(`commerce_view_invalid: timestamp ${v.atSeconds ?? 0}s produced no frame from ${input.mediaPath}`);
      }

      const frameMeta = verifyImageFile(frameFile);
      const [bx, by, bw, bh] = v.box;
      const cropX = Math.min(frameMeta.width - 1, Math.max(0, Math.floor(bx * frameMeta.width)));
      const cropY = Math.min(frameMeta.height - 1, Math.max(0, Math.floor(by * frameMeta.height)));
      const cropW = Math.max(1, Math.min(frameMeta.width - cropX, Math.round(bw * frameMeta.width)));
      const cropH = Math.max(1, Math.min(frameMeta.height - cropY, Math.round(bh * frameMeta.height)));

      execFileSync(
        FFMPEG(),
        ['-nostdin', '-v', 'error', '-y', '-i', frameFile, '-vf', `crop=${cropW}:${cropH}:${cropX}:${cropY}`, '-frames:v', '1', cropFile],
        { timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      const cropMeta = verifyImageFile(cropFile);

      buildComparisonSheet(cropFile, listingPaths, compareFile);
      const compareMeta = verifyImageFile(compareFile);

      evidenceFiles[frameFile] = frameMeta.sha256;
      evidenceFiles[cropFile] = cropMeta.sha256;
      evidenceFiles[compareFile] = compareMeta.sha256;

      preparedViews.push({
        index: idx + 1,
        box: [bx, by, bw, bh],
        ...(v.atSeconds !== undefined ? { atSeconds: v.atSeconds } : {}),
        ...(v.read ? { read: v.read } : {}),
        frameFile,
        cropFile,
        compareFile,
        nativeFrameSize: { width: frameMeta.width, height: frameMeta.height },
        nativeCropSize: { width: cropMeta.width, height: cropMeta.height },
      });
    }

    const packet: EvidencePacket = {
      version: 1,
      evidenceId,
      propId: input.propId,
      target: input.target,
      mediaPath: mediaReal,
      mediaSha256,
      contractSha256,
      views: preparedViews,
      evidenceFiles,
      preparedAt: new Date().toISOString(),
    };
    atomicJson(path.join(evidenceDir, 'packet.json'), packet);

    return {
      action: 'prepare',
      evidenceId,
      propId: input.propId,
      target: input.target,
      mediaPath: mediaReal,
      mediaSha256,
      variant: contract.variant,
      unverifiedViews: contract.unverifiedViews,
      views: preparedViews,
      invariants: contract.invariants.map(inv => ({
        id: inv.id,
        expect: inv.expect,
        ...(inv.required ? { required: true } : {}),
        ...(inv.exactText !== undefined ? { transcribeText: true } : {}),
      })),
      instructions:
        'Open each crop-NN.png first (and transcribe any visible lettering into observations[].read) before opening compare-NN.png and frame-NN.png. Then call commerce_parity with action:"review".',
    };
  }

  // action === 'review'
  const commercePath = path.join(episodeReal, 'storyboard', 'commerce.json');
  const initialCommerceSha = existsSync(commercePath)
    ? createHash('sha256').update(readFileSync(commercePath)).digest('hex')
    : undefined;

  const packetFile = path.join(episodeReal, COMMERCE_WORK_DIR, 'evidence', input.evidenceId, 'packet.json');
  if (!existsSync(packetFile)) {
    throw new Error(`commerce_media_changed: evidence packet ${input.evidenceId} was not found; run commerce_parity prepare first`);
  }
  const packet = JSON.parse(readFileSync(packetFile, 'utf8')) as EvidencePacket;

  if (!existsSync(packet.mediaPath) || fileSha256(packet.mediaPath) !== packet.mediaSha256) {
    throw new Error('commerce_media_changed: the source media file changed after prepare; run commerce_parity prepare again');
  }
  for (const [eFile, expectedSha] of Object.entries(packet.evidenceFiles)) {
    if (!existsSync(eFile) || fileSha256(eFile) !== expectedSha) {
      throw new Error(`commerce_media_changed: evidence picture ${path.basename(eFile)} changed after prepare; run commerce_parity prepare again`);
    }
  }

  const contractCheck = loadVerifiedContract(channelDir, packet.propId);
  if (!contractCheck.ok || contractCheck.value.contractSha256 !== packet.contractSha256) {
    throw new Error('commerce_media_changed: product parity contract or listing photos changed after prepare; run commerce_parity prepare again');
  }
  const { contract, contractSha256 } = contractCheck.value;

  let verdict: ParityVerdict;
  const resolvedObservations: ResolvedCommerceObservation[] = [];

  if (input.notShown) {
    if (packet.target !== 'still') {
      throw new Error('commerce_view_invalid: notShown:true is only permitted on target "still"');
    }
    if (input.observations.length > 0) {
      throw new Error('commerce_observations_incomplete: omit observations when notShown:true is set');
    }
    verdict = 'not_shown';
  } else {
    const byId = new Map<string, CommerceObservation>();
    for (const obs of input.observations) {
      if (byId.has(obs.id)) {
        throw new Error(`commerce_observations_incomplete: duplicate observation for invariant "${obs.id}"`);
      }
      byId.set(obs.id, obs);
    }
    const missing = contract.invariants.filter(inv => !byId.has(inv.id)).map(inv => inv.id);
    const extra = input.observations.filter(obs => !contract.invariants.some(inv => inv.id === obs.id)).map(obs => obs.id);
    if (missing.length > 0 || extra.length > 0) {
      const parts = [
        ...(missing.length ? [`missing: ${missing.join(', ')}`] : []),
        ...(extra.length ? [`unknown: ${extra.join(', ')}`] : []),
      ];
      throw new Error(`commerce_observations_incomplete: provide exactly one observation per invariant (${parts.join('; ')})`);
    }

    for (const inv of contract.invariants) {
      const given = byId.get(inv.id)!;
      let state = given.state;
      const trimmedRead = given.read !== undefined ? normalizeExactText(given.read) : '';
      if (inv.exactText !== undefined) {
        if (trimmedRead.length > 0) {
          state = trimmedRead === normalizeExactText(inv.exactText) ? 'match' : 'mismatch';
        } else {
          state = 'not_visible';
        }
      }
      resolvedObservations.push({
        id: inv.id,
        state,
        seen: given.seen,
        ...(given.read !== undefined ? { read: given.read } : {}),
      });
    }

    const hasMismatch = resolvedObservations.some(o => o.state === 'mismatch');
    const requiredIds = new Set(contract.invariants.filter(i => i.required).map(i => i.id));
    const allRequiredMatch = [...requiredIds].every(
      reqId => resolvedObservations.find(o => o.id === reqId)?.state === 'match',
    );
    verdict = hasMismatch ? 'fail' : allRequiredMatch ? 'pass' : 'unclear';
  }

  const outReceiptFile = receiptPath(episodeReal, packet.mediaSha256, packet.propId);
  mkdirSync(path.dirname(outReceiptFile), { recursive: true });

  const editPrompt = verdict === 'fail' ? buildEditPrompt(packet.propId, contract, resolvedObservations) : undefined;

  const receipt = withFileLock(outReceiptFile + '.lock', 'commerce_receipt_busy', () => {
    const existing = readReceipt(episodeReal, packet.mediaSha256, packet.propId);
    if (
      existing &&
      existing.contractSha256 === contractSha256 &&
      existing.verdict === 'fail' &&
      verdict !== 'fail' &&
      !input.supersede
    ) {
      throw new Error('commerce_fail_kept: a prior fail receipt for this media and contract cannot be replaced without supersede');
    }
    const history = existing
      ? [...(existing.history ?? []), (() => { const { history: _h, ...entry } = existing; return entry; })()]
      : undefined;
    const record: CommerceReceiptRecord = {
      version: 1,
      propId: packet.propId,
      target: packet.target,
      mediaSha256: packet.mediaSha256,
      contractSha256,
      evidenceId: packet.evidenceId,
      verdict,
      ...(input.notShown ? { notShown: true } : {}),
      observations: resolvedObservations,
      reviewer: input.reviewer,
      reviewedAt: new Date().toISOString(),
      ...(input.supersede ? { supersede: input.supersede } : {}),
      ...(editPrompt ? { editPrompt } : {}),
      ...(history?.length ? { history } : {}),
    };
    atomicJson(outReceiptFile, record);
    return record;
  });

  const mismatchedIds = resolvedObservations.filter(o => o.state === 'mismatch').map(o => o.id);
  const masterOutcome = packet.target === 'master'
    ? applyMasterParityToCommerce(episodeReal, packet.propId, packet.mediaSha256, verdict, mismatchedIds, initialCommerceSha)
    : undefined;

  return {
    action: 'review',
    propId: packet.propId,
    target: packet.target,
    mediaSha256: packet.mediaSha256,
    contractSha256,
    evidenceId: packet.evidenceId,
    verdict,
    observations: resolvedObservations,
    ...(editPrompt ? { editPrompt } : {}),
    receiptPath: outReceiptFile,
    ...(masterOutcome ? { masterCommerce: masterOutcome } : {}),
  };
}
