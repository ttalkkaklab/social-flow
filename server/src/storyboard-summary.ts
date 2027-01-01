/**
 * The compact board read (storyboard_read level summary): who owns what, what is bound and pictured,
 * and the few fields a caller names. It reads the whole board for worn assets and never trims a value:
 * what does not fit is left out by name.
 */
import { dirname } from 'node:path';
import { assetCoverage } from './asset-coverage.js';
import type { Board, Shot } from './storyboard.js';

export type SummaryRequest = { shotId?: string; shotIds?: string[]; sceneNos?: number[]; fields?: string[]; limit?: number; offset?: number; expectedSha256?: string };
export type SummaryView = {
  head: Record<string, unknown>;
  /** What the shot at this board position resolves to once its scene's camera defaults apply. */
  direction(index: number): { size: string | null; angle: string | null; rollDeg?: number; move: string | null };
  cast(card: Shot): string[];
  speakers(card: Shot): string[];
  picture(card: Shot): { path: string; state: string } | null;
};

const PAGE_SHOTS = 50, PAGE_BYTES = 60000, FIELD_BYTES = 8000;
export const SHEET_FIELDS = ['characters', 'locations', 'props', 'propContinuity', 'spatialContinuity', 'stagingAnimatics'];
const ROOTS = ['shots', 'scenes', 'sequences', 'SB_DOC', 'assetCoverage'];
const UNSAFE = ['__proto__', 'constructor', 'prototype'];
const IDENTITY = ['id', 'no', 'key', 'shotId', 'propId'];
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value) ?? '');

/** Why a dotted field cannot be read, or undefined when it can. */
export function fieldIssue(field: string): string | undefined {
  const [root, ...rest] = field.split('.');
  if (!ROOTS.includes(root) || !rest.length || rest.length > 8) return 'Start with ' + ROOTS.join('., ') + '. and name one to eight keys below it.';
  if (rest.some(key => !/^[\p{L}\p{N}_-]+$/u.test(key) || UNSAFE.includes(key))) return 'Name plain keys joined with dots. An array takes the key of its rows, without an index.';
  if (root === 'SB_DOC' && !SHEET_FIELDS.includes(rest[0])) return 'SB_DOC reads ' + SHEET_FIELDS.join(', ') + '.';
  if (root === 'assetCoverage' && rest[0] !== 'reports') return 'Use assetCoverage.reports.';
}

/** Board positions of the selected cards, in board order. Without a selector every card is selected, unplaced ones too. */
export function selectShots(win: Board, { shotId, shotIds, sceneNos }: SummaryRequest): number[] {
  const cards = win.SCENES ?? [], ids = shotIds ?? (shotId ? [shotId] : undefined);
  for (const id of ids ?? []) {
    const found = cards.filter(card => card.id === id).length;
    if (found !== 1) throw new Error(`shotId ${id}: expected one match, found ${found}`);
  }
  for (const no of sceneNos ?? []) {
    const found = (win.STRUCTURE?.scenes ?? []).filter(scene => scene.no === no).length;
    if (found !== 1) throw new Error(`sceneNo ${no}: expected one match, found ${found}`);
    if (ids && !cards.some(card => card.scene === no && ids.includes(String(card.id)))) throw new Error(`selection_conflict: scene ${no} holds none of the selected shots`);
  }
  const outside = sceneNos && ids?.find(id => !sceneNos.includes(Number(cards.find(card => card.id === id)?.scene)));
  if (outside) throw new Error(`selection_conflict: ${outside} is outside scenes ${sceneNos.join(', ')}`);
  return cards.flatMap((card, i) => (!ids || ids.includes(String(card.id))) && (!sceneNos || sceneNos.includes(Number(card.scene))) ? [i] : []);
}

type Wanted = { whole: boolean; keys: Map<string, Wanted> };
const wanted = (): Wanted => ({ whole: false, keys: new Map() });

/** Reads named keys and reports the ones no row has, and the values too large to send. */
class Projection {
  readonly tree = wanted();
  private readonly matched = new Set<string>();
  private readonly missed = new Map<string, Set<string>>();
  private readonly large = new Map<string, { bytes: number; rows: Set<string>; keys: string[] }>();

  constructor(private readonly fields: string[]) {
    for (const field of fields) {
      let node = this.tree;
      for (const key of field.split('.')) {
        if (!node.keys.has(key)) node.keys.set(key, wanted());
        node = node.keys.get(key)!;
      }
      node.whole = true;
    }
  }

  read(value: unknown, node: Wanted, path: string, row = ''): unknown {
    if (node.whole) {
      this.matched.add(path);
      return this.fits(value, path, row, FIELD_BYTES) ? value : undefined;
    }
    if (Array.isArray(value)) {
      if (!value.length) for (const key of node.keys.keys()) this.miss(path, key, []);
      return value.map(item => this.read(item, node, path, row || String(isRecord(item) ? item.id ?? item.no ?? '' : '')));
    }
    if (!isRecord(value)) {
      for (const key of node.keys.keys()) this.miss(path, key, []);
      return undefined;
    }
    const out: Record<string, unknown> = Object.fromEntries(IDENTITY.filter(key => ['string', 'number'].includes(typeof value[key]) && Object.hasOwn(value, key)).map(key => [key, value[key]]));
    for (const [key, next] of node.keys)
      if (Object.hasOwn(value, key)) out[key] = this.read(value[key], next, path + '.' + key, row);
      else this.miss(path, key, Object.keys(value));
    return out;
  }

  fits(value: unknown, path: string, row: string, limit: number): boolean {
    const size = bytes(value);
    if (size <= limit) return true;
    const entry = this.large.get(path) ?? { bytes: 0, rows: new Set<string>(), keys: [] };
    const sample = Array.isArray(value) ? value.find(isRecord) : value;
    this.large.set(path, { bytes: Math.max(entry.bytes, size), rows: row ? entry.rows.add(row) : entry.rows, keys: isRecord(sample) ? Object.keys(sample) : entry.keys });
    return false;
  }

  private miss(path: string, key: string, keys: string[]) {
    const at = path + '.' + key, seen = this.missed.get(at) ?? new Set<string>();
    for (const name of keys) if (!UNSAFE.includes(name)) seen.add(name);
    this.missed.set(at, seen);
  }

  report() {
    const unmatched = this.fields.filter(field => !this.matched.has(field)).map(field => {
      const at = [...this.missed.keys()].find(path => field === path || field.startsWith(path + '.'));
      return { field, ...(at ? { missing: at, available: [...this.missed.get(at)!] } : { missing: field, available: [] }) };
    });
    const oversized = [...this.large].map(([field, { rows, ...entry }]) => ({ field, ...(rows.size ? { rows: [...rows] } : {}), ...entry }));
    return { fields: this.fields, unmatched, ...(oversized.length ? { oversized, note: 'These were left out whole. Name fewer shots, fewer fields or one of the listed keys.' } : {}),
      omittedSections: ROOTS.filter(root => !this.tree.keys.has(root)) };
  }
}

export function boardSummary(win: Board, file: string, sha256: string, args: SummaryRequest, view: SummaryView): Record<string, unknown> {
  if (args.expectedSha256 && args.expectedSha256 !== sha256) throw new Error(`head_moved: the board is now ${sha256}. Start again from offset 0`);
  const cards = win.SCENES ?? [], st = win.STRUCTURE, selected = selectShots(win, args);
  const offset = args.offset ?? 0;
  if (offset && offset >= selected.length) throw new Error(`offset ${offset}: ${selected.length} shots are selected`);
  const projection = args.fields && new Projection(args.fields), tree = projection?.tree.keys;
  const candidates = selected.slice(offset, offset + (args.limit ?? PAGE_SHOTS));
  const reports = !projection || tree?.has('assetCoverage')
    ? assetCoverage(win, dirname(file), candidates.flatMap(i => cards[i].id ? [String(cards[i].id)] : [])).reports : [];
  const shotRow = (i: number): Record<string, unknown> => {
    const card = cards[i], identity = { id: card.id ?? null, no: i + 1, scene: card.scene ?? null };
    if (projection) {
      const row = String(card.id ?? i + 1), read = tree?.has('shots') ? projection.read(card, tree.get('shots')!, 'shots', row) : undefined;
      return projection.fits(read, 'shots', row, PAGE_BYTES / 2) ? { ...identity, ...read as object } : identity;
    }
    const assets = reports.find(report => report.id === card.id);
    const place = card.shot?.location as { id?: string; stateId?: string; cameraId?: string } | undefined, guides = card.visual?.guideFrames ?? [];
    return { ...identity, ...(card.type && ['broll', 'outro'].includes(card.type) ? { type: card.type } : {}),
      ...view.direction(i), duration: card.duration ?? null, cast: view.cast(card), speakers: view.speakers(card),
      bound: place ? { place: place.id, state: place.stateId, camera: place.cameraId, preview: !!(card.visual as { stagingPreview?: unknown } | undefined)?.stagingPreview } : null,
      picture: view.picture(card), ...(guides.length ? { guides: `${guides.filter(guide => guide.path).length}/${guides.length}` } : {}),
      ...(assets ? { assetBasis: assets.basis, assetReviewed: (card.visual as { assetReview?: { basis?: string } } | undefined)?.assetReview?.basis === assets.basis, assetIssues: assets.issues.length } : {}) };
  };
  const shots: Record<string, unknown>[] = [];
  let size = 0, sent = 0;
  for (const i of candidates) {
    const row = shotRow(i);
    size += bytes(row);
    if (shots.length && size > PAGE_BYTES) break;
    shots.push(row);
    sent = size;
  }
  const next = offset + shots.length, shown = new Set(shots.map(row => row.scene));
  // A scene without shots has no row to ride on, so the first page carries it.
  const scenes = (st?.scenes ?? []).filter(scene => shown.has(scene.no) || !offset && (!args.shotId && !args.shotIds) && (!args.sceneNos || args.sceneNos.includes(scene.no)) &&
    !cards.some(card => card.scene === scene.no));
  const sequences = (st?.sequences ?? []).filter(sequence => scenes.some(scene => sequence.scenes.includes(scene.no)));
  const result: Record<string, unknown> = { file, sha256, ...view.head,
    boundShotIds: selected.filter(i => cards[i].shot?.location).map(i => cards[i].id),
    page: { offset, total: selected.length, nextOffset: next < selected.length ? next : null, omitted: selected.length - shots.length } };
  if (!projection || !tree) return { ...result, scenes: scenes.map(scene => {
    const members = cards.filter(card => card.scene === scene.no);
    return { no: scene.no, sequence: sequences.find(sequence => sequence.scenes.includes(scene.no))?.id ?? null, place: scene.place ?? null, locationId: scene.locationId ?? null,
      medium: scene.render?.mode ?? ([...new Set(members.flatMap(card => card.shot?.render?.mode ?? []))].join(' + ') || null), shotIds: members.map(card => card.id ?? null) };
  }), shots };
  const section = (root: string, value: unknown) => {
    const read = projection.read(value, tree.get(root)!, root);
    // The sections share what the rows left of the page.
    if (projection.fits(read, root, '', PAGE_BYTES - sent)) { result[root] = read; sent += bytes(read); }
  };
  result.partial = true;
  result.shots = shots;
  if (tree.has('scenes')) section('scenes', scenes);
  if (tree.has('sequences')) section('sequences', sequences);
  if (tree.has('SB_DOC')) section('SB_DOC', Object.fromEntries(Object.entries((win.SB_DOC ?? {}) as Record<string, unknown>).map(([key, held]) =>
    // Older boards key their sheets by id.
    [key, ['characters', 'locations', 'props'].includes(key) && isRecord(held) ? Object.entries(held).map(([id, row]) => ({ ...row as object, id })) : held])));
  if (tree.has('assetCoverage')) section('assetCoverage', { reports: reports.filter(report => shots.some(row => row.id === report.id)) });
  result.projection = projection.report();
  return result;
}
