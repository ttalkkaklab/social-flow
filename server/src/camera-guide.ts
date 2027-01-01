import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readImageMetadata } from './image-media.js';

/**
 * The second composition of a micro dolly, cropped from the shot's own picture. No image model is called.
 * A push-in opens on the picture and lands on the crop. A pull-back opens on the crop and lands on the picture.
 * The crop has no parallax: it tells the video model how far the move goes, nothing more.
 */
const load = createRequire(import.meta.url);
type Card = Record<string, unknown> & {id?: unknown; scene?: number; referenceImage?: string;
  shot?: {composition?: {mode?: string; position?: string}};
  visual?: Record<string, unknown> & {guideFrames?: GuideFrame[]; stagingPreview?: {contact?: {samples?: {subjects?: Record<string, {xy?: number[]; inFrame?: boolean; visible?: boolean}>}[]}}}};
type GuideFrame = {momentIds?:string[]; visibleSubjects?:string[]; triggers: string[]; picture: string; cameraAnchor?: string; path?: string; derived?: boolean};
type Take = {from?: string; frames?: {start?: string; end?: string}};
type Scene = Take & {no: number; parts?: Take[]};
type Board = {SCENES?: Card[]; STRUCTURE?: {scenes?: Scene[]}};
type Move = {technique: string; target: string; scale: number; end?: string};
export interface CameraGuide {
  /** Which end of the move the cropped picture is. The shot's own picture is the other end. */
  role: 'start' | 'end'; path: string; sha256: string; source: string; sourceSha256: string; scale: number; center: [number, number];
}

const directions = () => load('../../skills/storyboard/references/scene-direction.js') as {
  plannedCamera(scene: unknown, card: unknown): {route?: Move} | undefined; microDolly(move: unknown): boolean;
};
const contract = () => load('../../skills/storyboard/references/structure-contract.js') as {shotImage(board: unknown, card: unknown): string | undefined};

export function microDollyMove(board: Board, card: Card): Move | undefined {
  const route = directions().plannedCamera(board.STRUCTURE?.scenes?.find(scene => scene.no === card.scene), card)?.route;
  return directions().microDolly(route) ? route : undefined;
}

/** Where the move's target sits in the picture, from the top-left corner. The staged opening knows each subject's place; without it the crop is centred. */
export function guideCenter(card: Card, move: Move): [number, number] {
  const subjects = card.visual?.stagingPreview?.contact?.samples?.[0]?.subjects ?? {};
  const words = ' ' + move.target.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const id = Object.keys(subjects).find(id => subjects[id]?.visible !== false && subjects[id]?.inFrame && words.includes(' ' + id.toLowerCase().replace(/[-_]/g, ' ') + ' '));
  const xy = id ? subjects[id].xy : undefined;
  const unit = (value: number) => Math.min(1, Math.max(0, value));
  // Blender's camera view counts y from the bottom edge.
  return Array.isArray(xy) && xy.every(Number.isFinite) ? [unit(xy[0]), unit(1 - xy[1])] : [0.5, 0.5];
}

/** Crop `picture` (relative to the storyboard) by the move's scale around its target and write it at the picture's own size. The same inputs give the same file. */
export function deriveCameraGuide(storyboard: string, card: Card, move: Move, picture: string): CameraGuide {
  const source = path.resolve(storyboard, picture), meta = readImageMetadata(source);
  const factor = move.scale > 1 ? move.scale : 1 / move.scale;
  const [cx, cy] = guideCenter(card, move);
  const shot = (card.shot ?? {}) as { framing?: { balance?: string }; composition?: { mode?: string; position?: string } };
  const preserveOffset = Boolean(
    (shot.framing && shot.framing.balance && shot.framing.balance !== 'centered_formal') ||
    (shot.composition && shot.composition.mode !== 'none' && ['far-left', 'left', 'right', 'far-right'].includes(String(shot.composition.position ?? ''))),
  );
  const even = (value: number, limit: number) => Math.min(limit, 2 * Math.max(1, Math.round(value / 2)));
  const width = even(meta.width / factor, meta.width), height = even(meta.height / factor, meta.height);
  const rawX = preserveOffset ? cx * (meta.width - width) : cx * meta.width - width / 2;
  const rawY = preserveOffset ? cy * (meta.height - height) : cy * meta.height - height / 2;
  const x = Math.round(Math.min(Math.max(rawX, 0), meta.width - width));
  const y = Math.round(Math.min(Math.max(rawY, 0), meta.height - height));
  const key = createHash('sha256').update(JSON.stringify([meta.sha256, width, height, x, y])).digest('hex').slice(0, 16);
  const relative = 'images/camera-guides/' + String(card.id) + '-' + key + '.png', file = path.resolve(storyboard, relative);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const temporary = file + '.' + process.pid + '.tmp.png';
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vf',
      `crop=${width}:${height}:${x}:${y}:exact=1,scale=${meta.width}:${meta.height}:flags=lanczos`, '-frames:v', '1', temporary], {timeout: 30_000, stdio: 'pipe'});
    fs.renameSync(temporary, file);
  }
  const round = (value: number) => Number(value.toFixed(3));
  return {role: move.scale > 1 ? 'end' : 'start', path: relative, sha256: readImageMetadata(file).sha256, source: picture, sourceSha256: meta.sha256,
    scale: move.scale, center: [round(cx), round(cy)]};
}

/** The scene or part opening covers its first shot when that shot has no picture of its own. */
function takeOpening(board: Board, card: Card): string | undefined {
  const scene = board.STRUCTURE?.scenes?.find(scene => scene.no === card.scene);
  const first = (board.SCENES ?? []).find(member => member.scene === card.scene);
  return first?.id === card.id ? scene?.frames?.start : scene?.parts?.find(part => part.from === card.id)?.frames?.start;
}

/** The micro dolly's two pictures in viewing order, or nothing when the shot has no such move or no picture yet. */
export function microGuide(storyboard: string, board: Board, card: Card): {start: string; end: string; guide: CameraGuide} | undefined {
  const ownGuides = (card as {videoDirection?: {actionGuides?: unknown}}).videoDirection?.actionGuides;
  const callGuides = (board.STRUCTURE?.scenes?.find(scene => scene.no === card.scene) as {videoDirection?: {actionGuides?: unknown}} | undefined)?.videoDirection?.actionGuides;
  if (ownGuides || callGuides) return;
  const move = microDollyMove(board, card), picture = move && (contract().shotImage(board, card) || card.referenceImage || takeOpening(board, card));
  if (!move || !picture || !fs.existsSync(path.resolve(storyboard, picture))) return;
  const guide = deriveCameraGuide(storyboard, card, move, picture);
  return guide.role === 'end' ? {start: picture, end: guide.path, guide} : {start: guide.path, end: picture, guide};
}

/**
 * What the planner reads: each micro dolly in the planned shots carries its start and end as camera anchors,
 * and a pull-back opens on its crop. `framePair` is set for a one-shot take on an adapter with a last-frame input.
 * Nothing is written to the board.
 */
export function withMicroGuides<T extends {board: Record<string, unknown>; sceneMembers?: Record<string, unknown>[]; shot?: Record<string, unknown>;
  speechRoute?: {opening?: string}}>(context: T, episode: string, framePair = false): T {
  const storyboard = path.join(episode, 'storyboard'), board = context.board as Board;
  const planned = new Set((context.sceneMembers ?? (context.shot ? [context.shot] : [])).map(card => String(card.id)));
  const pairs = new Map<string, NonNullable<ReturnType<typeof microGuide>>>();
  for (const card of board.SCENES ?? []) {
    const pair = planned.has(String(card.id)) ? microGuide(storyboard, board, card) : undefined;
    if (pair) pairs.set(String(card.id), pair);
  }
  if (!pairs.size) return context;
  const guided = <C extends Record<string, unknown>>(card: C): C => {
    const pair = pairs.get(String(card.id));
    if (!pair) return card;
    const visual = (card.visual ?? {}) as NonNullable<Card['visual']>;
    const frames: GuideFrame[] = [
      {triggers: ['opening'], picture: 'Opening framing of the micro move', cameraAnchor: 'start', path: pair.start, derived: true},
      {triggers: ['result'], picture: 'Landing framing of the micro move', cameraAnchor: 'end', path: pair.end, derived: true}];
    // The shot's own opening guide is the same picture as one of the two anchors.
    const first = visual.guideFrames?.find(frame => frame.triggers.includes('opening') && frame.momentIds);
    if (first) {
      // The derived pair illustrates framing. Keep the acting order and the opening cast.
      frames[0].momentIds = first.momentIds;
      frames[0].visibleSubjects = first.visibleSubjects;
    }
    const kept = (visual.guideFrames ?? []).filter(frame => frame !== first && !frame.cameraAnchor &&
      !(frame.triggers.includes('opening') && [pair.start, pair.end].includes(frame.path ?? '')));
    // An adapter that takes a first and a last frame reads the pair there. Every other route reads the guide frames,
    // and a pull-back still opens on its crop. A reference-mode shot keeps its own frame plan.
    const plan = visual.frames as {mode?: string; start?: string} | undefined;
    const pairFrames = plan?.mode === 'reference' ? plan
      : framePair ? {...plan, mode: 'first_last', start: pair.start, end: pair.end}
      : plan?.start === pair.end ? {...plan, start: pair.start} : plan;
    return {...card, ...(pair.guide.role === 'start' ? {referenceImage: pair.start} : {}),
      visual: {...visual, guideFrames: first ? [frames[0], ...kept, frames[1]] : [...kept, ...frames], ...(pairFrames ? {frames: pairFrames} : {})}};
  };
  // A pull-back opens on its crop, so a scene or part that opens on that shot's picture opens on the crop too.
  const opens = (take: Take, first?: Card) => {
    const pair = first && pairs.get(String(first.id));
    return pair?.guide.role === 'start' && take.frames?.start === pair.end ? {...take, frames: {...take.frames, start: pair.start}} : take;
  };
  const cards = (board.SCENES ?? []).map(guided);
  const scenes = board.STRUCTURE?.scenes?.map(scene => {
    const members = (board.SCENES ?? []).filter(card => card.scene === scene.no);
    const parts = scene.parts?.map(part => opens(part, members.find(card => card.id === part.from)));
    return {...opens(scene, members[0]), ...(parts ? {parts} : {})};
  });
  const first = pairs.get(String((context.sceneMembers?.[0] ?? context.shot)?.id));
  const route = context.speechRoute && first?.guide.role === 'start' && context.speechRoute.opening === first.end
    ? {speechRoute: {...context.speechRoute, opening: first.start}} : {};
  return {...context, ...route, board: {...board, SCENES: cards, ...(scenes ? {STRUCTURE: {...board.STRUCTURE, scenes}} : {})},
    ...(context.sceneMembers ? {sceneMembers: context.sceneMembers.map(guided)} : {}), ...(context.shot ? {shot: guided(context.shot)} : {})};
}
