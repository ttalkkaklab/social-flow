import { requiredRead } from './frame-evidence.js';
import { isComposition } from './shot-size.js';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Board, Scene, Shot } from './storyboard.js';
import { effectiveShotDirection, hasIntentionalHoldMotif, holdReasonOf, type ShotDirectionSnapshot } from './viewer-intent.js';

const load = createRequire(import.meta.url);

export type Scale = NonNullable<NonNullable<NonNullable<Shot['visual']>['guideFrames']>[number]['framing']>['size'];
export type AuthoringStage = 'intent_only' | 'draft' | 'directed';
export type ActionEvidence = 'exchange' | 'interval' | 'unknown';
export type TargetFormat = 'shorts-9x16' | 'youtube-long-16x9' | 'unknown';
export type ActionPhase = 'start' | 'change' | 'reaction';
export type CycleStep = 'goal' | 'attempt' | 'discovery' | 'judgment' | 'choice' | 'consequence';

export const CYCLE_STEPS: readonly CycleStep[] = ['goal', 'attempt', 'discovery', 'judgment', 'choice', 'consequence'];
export const CYCLE_TURN_STEPS = new Set<CycleStep>(['discovery', 'judgment', 'choice', 'consequence']);

export interface CycleGroupRef {
  cycleId: string;
  title?: string;
  shotIds: readonly string[];
  stepShots?: Partial<Record<CycleStep, readonly string[]>>;
}

export interface MomentEvidence {
  momentId: string;
  beatKey?: string;
  exchange?: string;
  phase?: ActionPhase;
  visible: string;
  response?: string;
  consequence?: string;
  cameraSize?: Scale;
  /** Framing from a non-pose guide frame bound to this moment. Pose-only guides never constrain video framing. */
  compositionFraming?: { size?: Scale; subjectId?: string; picture?: string; evidence?: string };
  requiresRead: boolean;
  readWindow?: {start:number; end:number};
}

export interface ShotDirectingContext {
  shotId: string;
  index: number;
  sceneNo?: number;
  cycleId?: string;
  cycleSteps?: readonly CycleStep[];
  holdReason?: string;
  intentionalHoldMotif?: boolean;
  stage: AuthoringStage;
  photographic: boolean;
  actionEvidence: ActionEvidence;
  actionKind?: string;
  openingSize?: Scale;
  closingSize?: Scale;
  closingSubject?: string;
  camera: ShotDirectionSnapshot;
  cameraAmplitude?: 'full' | 'micro';
  lineCrossing?: boolean;
  lineNeutral?: boolean;
  feel?: string;
  info?: string;
  why?: string;
  cutRole?: string;
  sceneLightingArc?: string;
  sceneLightingText?: string;
  sceneEmotionalArchetype?: string;
  moments: readonly MomentEvidence[];
  seconds: number | null;
  /** Raw card and scene references kept out of serialized snapshots; exposed only to pure in-process evaluators. */
  card: Shot;
  scene?: Scene;
}

export interface SequenceDirectingContext {
  format: TargetFormat;
  isV2: boolean;
  /** Match an authored cue to a principal without assuming the speaker is in frame. */
  castNames?: ReadonlyMap<string, ReadonlySet<string>>;
  videoType?: string;
  sceneNo?: number;
  stagedAction?: boolean;
  actionKind?: string;
  cycleGroups: readonly CycleGroupRef[];
  shots: readonly ShotDirectingContext[];
}

const VALID_SCALES = new Set<string>(['els', 'ls', 'ws', 'fs', 'mfs', 'ms', 'mcu', 'cu', 'choker', 'ecu']);

const asScale = (value: unknown): Scale | undefined =>
  typeof value === 'string' && VALID_SCALES.has(value) ? (value as Scale) : undefined;

const trimText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

// This is optional context for the director. It never overrides a shot's action phase.
export function episodeVideoType(storyboardDir?: string): string | undefined {
  if (!storyboardDir) return;
  try {
    const file = join(realpathSync(storyboardDir), '..', '.work', 'model-settings.json');
    if (realpathSync(file) !== file) return;
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 1024 * 1024) return;
    const id = JSON.parse(readFileSync(file, 'utf8'))?.config?.videoType?.id;
    if (typeof id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(id)) return id;
  } catch { /* A standalone board may have no episode snapshot. */ }
}

export function normalizeTargetFormat(board: Board): TargetFormat {
  const raw = trimText((board as { FORMAT?: unknown }).FORMAT)?.toLowerCase();
  if (!raw) return 'unknown';
  if (/9x16|9:16|shorts|reels|vertical|tiktok/.test(raw)) return 'shorts-9x16';
  if (/16x9|16:9|long|landscape|widescreen/.test(raw)) return 'youtube-long-16x9';
  return 'unknown';
}

export function isPhotographicShot(scene: Scene | undefined, card: Shot): boolean {
  if (['broll', 'outro'].includes(card.type ?? '')) return false;
  const renderRouting = load('../../skills/storyboard/references/render-routing.js') as {
    suppliedFootage(c: Shot): boolean;
  };
  if (renderRouting.suppliedFootage(card)) return false;
  const mode = scene?.render?.mode ?? card.shot?.render?.mode ?? 'generated_video';
  return mode === 'generated_video' || mode === 'still_camera';
}

function inferAuthoringStage(card: Shot, camera: ShotDirectionSnapshot): AuthoringStage {
  const hasDirection = Boolean(
    card.shot?.size ||
    (card.shot?.angle && card.shot.angle !== 'unset') ||
    card.shot?.cameraWork ||
    card.shot?.depth ||
    (camera.cameraTechnique && camera.cameraTechnique !== 'unset'),
  );
  if (hasDirection && (card.shot?.directedFor || card.shot?.size)) return 'directed';
  if (card.moments?.length || hasDirection || card.visual?.guideFrames?.length) return 'draft';
  return 'intent_only';
}

function extractMoments(
  scene: Scene | undefined,
  card: Shot,
  beatMap: Map<string, { action?: { exchange?: string; phase?: ActionPhase } }>,
  legacyPhase?: { exchange?: string; phase?: ActionPhase },
): MomentEvidence[] {
  const marks = card.visual?.guideFrames ?? [];
  const nonPoseGuideFor = (momentId: string) =>
    marks.find(g => isComposition(card,g) && Array.isArray(g.momentIds) && g.momentIds.includes(momentId));

  if (Array.isArray(card.moments) && card.moments.length) {
    return card.moments.map((m, idx) => {
      const beat = m.beatKey ? beatMap.get(m.beatKey) : undefined;
      const guide = m.referenceUse==='pose' ? undefined : nonPoseGuideFor(m.id)
        ?? (idx === 0 ? marks.find(g => isComposition(card,g) && !g.momentIds?.length && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening')))) : undefined)
        ?? (idx === card.moments!.length - 1 ? marks.find(g => isComposition(card,g) && !g.momentIds?.length && g.cameraAnchor === 'end') : undefined);
      const framingSize = asScale(guide?.framing?.size);
      const subjectId = trimText((guide?.framing as { subjectId?: string } | undefined)?.subjectId);
      return {
        momentId: m.id || `m${idx}`,
        ...(m.beatKey ? { beatKey: m.beatKey } : {}),
        ...(beat?.action?.exchange ? { exchange: beat.action.exchange } : {}),
        ...(beat?.action?.phase ? { phase: beat.action.phase } : {}),
        visible: trimText(m.visible) ?? '',
        ...(asScale(m.cameraSize) ? {cameraSize: asScale(m.cameraSize)} : {}),
        ...(trimText(m.actionCue?.response) ? { response: trimText(m.actionCue?.response) } : {}),
        ...(trimText(m.actionCue?.consequence) ? { consequence: trimText(m.actionCue?.consequence) } : {}),
        ...(guide && (framingSize || subjectId || guide.picture || guide.imageDirection?.evidence)
          ? {
              compositionFraming: {
                ...(framingSize ? { size: framingSize } : {}),
                ...(guide.imageDirection?.evidence ? {evidence:guide.imageDirection.evidence} : {}),
                ...(subjectId ? { subjectId } : {}),
                ...(trimText(guide.picture) ? { picture: trimText(guide.picture) } : {}),
              },
            }
          : {}),
        requiresRead: requiredRead(m),
        ...(m.readWindow ? {readWindow:m.readWindow} : {}),
      };
    });
  }

  // Legacy single-moment fallback (boards without card.moments[])
  const visible = trimText(card.visual?.action) ?? trimText(card.summary) ?? trimText(card.title) ?? '';
  const openGuide = marks.find(g => isComposition(card,g) && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening'))));
  const framingSize = asScale(openGuide?.framing?.size) ?? asScale(card.shot?.size);
  return [{
    momentId: 'opening',
    ...(card.pictureBeat ? { beatKey: card.pictureBeat } : {}),
    ...(legacyPhase?.exchange ? { exchange: legacyPhase.exchange } : {}),
    ...(legacyPhase?.phase ? { phase: legacyPhase.phase } : {}),
    visible,
    ...(framingSize ? { compositionFraming: { size: framingSize, ...(trimText(openGuide?.picture) ? { picture: trimText(openGuide?.picture) } : {}) } } : {}),
    requiresRead: false,
  }];
}

export function readBoardCycleGroups(board: Board, storyboardDir?: string, snapshot?: Buffer | null): CycleGroupRef[] {
  const extractGroups = (rawCycles: unknown): CycleGroupRef[] => {
    if (!Array.isArray(rawCycles)) return [];
    const groups: CycleGroupRef[] = [];
    for (const entry of rawCycles) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const cycleId = trimText(rec.id);
      const shotIds = Array.isArray(rec.shotIds)
        ? rec.shotIds.map(trimText).filter((v): v is string => Boolean(v))
        : [];
      if (!cycleId || !shotIds.length) continue;
      const stepShots: Partial<Record<CycleStep, readonly string[]>> = {};
      for (const step of CYCLE_STEPS) {
        const stepObj = rec[step] as { shots?: unknown } | undefined;
        if (Array.isArray(stepObj?.shots)) {
          const ids = stepObj.shots.map(trimText).filter((v): v is string => Boolean(v));
          if (ids.length) stepShots[step] = ids;
        }
      }
      groups.push({
        cycleId,
        ...(trimText(rec.title) ? { title: trimText(rec.title) } : {}),
        shotIds,
        ...(Object.keys(stepShots).length ? { stepShots } : {}),
      });
    }
    return groups;
  };

  if (board.STRUCTURE?.version==='structure-v2') {
    try { return extractGroups(load('../../skills/storyboard/references/story-sequences.js').resolveSequences(board,[])); }
    catch { return []; } // Never substitute stale sidecar evidence for an incomplete draft.
  }
  // Review and the writer guard must use the same bytes, including an absent plan.
  try {
    const file = storyboardDir && join(storyboardDir, 'story-cycles.json');
    const bytes = snapshot !== undefined ? snapshot :
      file && statSync(file, { throwIfNoEntry: false })?.isFile() ? readFileSync(file) : null;
    if (bytes) {
      const groups = extractGroups(JSON.parse(bytes.toString('utf8'))?.cycles);
      if (groups.length) return groups;
    }
  } catch { /* An unfinished plan can still use the inline cycle list. */ }
  const inlineCycles = (board.STORY as { cycles?: unknown } | undefined)?.cycles;
  return extractGroups(inlineCycles);
}

function buildShotDirectingContext(
  board: Board,
  scene: Scene | undefined,
  card: Shot,
  index: number,
  resolvedEntry: { lineCrossing?: boolean; lineNeutral?: boolean } | undefined,
  cycleByShot: Map<string, string>,
  stepsByShot: Map<string, CycleStep[]>,
): ShotDirectingContext {
  const momentsMod = load('../../skills/storyboard/references/shot-moments.js') as {
    reviewTiming(c: Shot, s: Scene | undefined, lang?: string): { seconds?: number | null };
  };
  const exchangesMod = load('../../skills/storyboard/references/action-exchanges.js') as {
    phaseOf(s: Scene | undefined, c: Shot): { exchange?: string; phase?: ActionPhase } | undefined;
  };
  const language = (board.STORY as { language?: string } | undefined)?.language;
  const beatMap = new Map<string, { action?: { exchange?: string; phase?: ActionPhase } }>();
  for (const beat of scene?.pictureBeats ?? []) {
    if (beat?.key) beatMap.set(beat.key, beat as { action?: { exchange?: string; phase?: ActionPhase } });
  }
  const actionKind = trimText(scene?.videoDirection?.actionKind);
  const shotId = card.id ?? `shot-${index + 1}`;
  const camera = effectiveShotDirection(scene, card);
  const legacyPhase = !card.moments?.length ? exchangesMod.phaseOf(scene, card) : undefined;
  const moments = extractMoments(scene, card, beatMap, legacyPhase);
  const hasExchange = moments.some(m => Boolean(m.phase || m.exchange));
  const hasInterval = Boolean(
    !hasExchange &&
    actionKind &&
    ['solo', 'sustained', 'noncontact', 'ensemble'].includes(actionKind),
  );
  const actionEvidence: ActionEvidence = hasExchange ? 'exchange' : hasInterval ? 'interval' : 'unknown';

  const marks = card.visual?.guideFrames ?? [];
  const openGuide = marks.find(g => isComposition(card,g) && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening'))));
  const openingSize = asScale(openGuide?.framing?.size) ?? asScale(card.shot?.size) ?? asScale(camera.size);
  const closing = {size: asScale(camera.closingSize), subject: camera.closingSubject};
  const timing = momentsMod.reviewTiming(card, scene, language);
  const cw = card.shot?.cameraWork as { amplitude?: 'full' | 'micro' } | undefined;
  const holdReason = holdReasonOf(scene, card);
  const intentionalHoldMotif = hasIntentionalHoldMotif(card, scene);
  const cycleSteps = stepsByShot.get(shotId);

  return {
    shotId,
    index,
    sceneNo: card.scene ?? scene?.no,
    ...(cycleByShot.has(shotId) ? { cycleId: cycleByShot.get(shotId) } : {}),
    ...(cycleSteps?.length ? { cycleSteps } : {}),
    ...(holdReason ? { holdReason } : {}),
    ...(intentionalHoldMotif ? { intentionalHoldMotif: true } : {}),
    stage: inferAuthoringStage(card, camera),
    photographic: isPhotographicShot(scene, card),
    actionEvidence,
    ...(actionKind ? { actionKind } : {}),
    ...(openingSize ? { openingSize } : {}),
    ...(closing.size ? { closingSize: closing.size } : {}),
    ...(closing.subject ? { closingSubject: closing.subject } : {}),
    camera,
    ...(cw?.amplitude ? { cameraAmplitude: cw.amplitude } : {}),
    ...(resolvedEntry?.lineCrossing ? { lineCrossing: true } : {}),
    ...(resolvedEntry?.lineNeutral ? { lineNeutral: true } : {}),
    ...(trimText(card.shot?.feel) ? { feel: trimText(card.shot?.feel) } : {}),
    ...(trimText(card.shot?.info) ? { info: trimText(card.shot?.info) } : {}),
    ...(trimText(card.shot?.why) ? { why: trimText(card.shot?.why) } : {}),
    ...(trimText(card.shot?.cutRole) ? { cutRole: trimText(card.shot?.cutRole) } : {}),
    ...(scene?.directionDefaults?.lightingSpec?.arc ? { sceneLightingArc: scene.directionDefaults.lightingSpec.arc } : {}),
    ...(trimText(scene?.directionDefaults?.lighting) ? { sceneLightingText: trimText(scene?.directionDefaults?.lighting) } : {}),
    ...(scene?.emotionalGoal?.archetype ? { sceneEmotionalArchetype: scene.emotionalGoal.archetype } : {}),
    moments,
    seconds: typeof timing?.seconds === 'number' && Number.isFinite(timing.seconds) ? timing.seconds : null,
    card,
    ...(scene ? { scene } : {}),
  };
}

function indexCycleMaps(cycleGroups: readonly CycleGroupRef[]): {
  cycleByShot: Map<string, string>;
  stepsByShot: Map<string, CycleStep[]>;
} {
  const cycleByShot = new Map<string, string>();
  const stepsByShot = new Map<string, CycleStep[]>();
  for (const group of cycleGroups) {
    for (const id of group.shotIds) cycleByShot.set(id, group.cycleId);
    for (const step of CYCLE_STEPS) {
      for (const id of group.stepShots?.[step] ?? []) {
        const list = stepsByShot.get(id) ?? [];
        if (!list.includes(step)) list.push(step);
        stepsByShot.set(id, list);
      }
    }
  }
  return { cycleByShot, stepsByShot };
}

function castNames(board: Board) {
  const names = new Map<string, Set<string>>();
  for (const rows of [(board.STORY as {cast?: unknown})?.cast, (board.SB_DOC as {characters?: unknown})?.characters]) {
    if (!rows || typeof rows !== 'object') continue;
    for (const [key, row] of Object.entries(rows)) {
      const id = trimText(row?.id) ?? (!Array.isArray(rows) ? key : undefined);
      const name = trimText(row?.name);
      if (id && name) {
        if (!names.has(id)) names.set(id, new Set());
        names.get(id)!.add(name);
      }
    }
  }
  return names;
}

export function buildSequenceDirectingContext(
  board: Board,
  scene: Scene | undefined,
  cards: readonly Shot[],
  cycleGroups: readonly CycleGroupRef[] = [],
): SequenceDirectingContext {
  const momentsMod = load('../../skills/storyboard/references/shot-moments.js') as {
    composed(b: Board): boolean;
  };
  const sceneDirMod = load('../../skills/storyboard/references/scene-direction.js') as {
    resolve?(s: Scene | undefined, list: readonly Shot[]): { shots?: Array<{ lineCrossing?: boolean; lineNeutral?: boolean }> };
  };

  const isV2 = momentsMod.composed(board);
  const format = normalizeTargetFormat(board);
  const { cycleByShot, stepsByShot } = indexCycleMaps(cycleGroups);
  const resolvedScene = typeof sceneDirMod.resolve === 'function' ? sceneDirMod.resolve(scene, cards) : undefined;
  const actionKind = trimText(scene?.videoDirection?.actionKind);
  const stagedAction = scene?.videoDirection?.stagedAction;

  const shots: ShotDirectingContext[] = cards.map((card, index) =>
    buildShotDirectingContext(board, scene, card, index, resolvedScene?.shots?.[index], cycleByShot, stepsByShot),
  );

  return {
    format,
    isV2,
    castNames: castNames(board),
    ...(scene?.no !== undefined ? { sceneNo: scene.no } : {}),
    ...(stagedAction !== undefined ? { stagedAction } : {}),
    ...(actionKind ? { actionKind } : {}),
    cycleGroups,
    shots,
  };
}

// Drafts and legacy cards can lack IDs. Use the board key for lookup and keep
// the scene-local label for public assessments, even after scene reordering.
export function sceneShotKeys(ctx: SequenceDirectingContext, cards: readonly Shot[]) {
  const byCard = new Map(ctx.shots.map(s => [s.card, s]));
  const labels = new Map<string, string>();
  for (const [index, card] of cards.entries()) {
    const shot = byCard.get(card);
    if (shot) labels.set(shot.shotId, card.id ?? 'shot-' + (index + 1));
  }
  return { byCard, labels };
}

export function buildBoardDirectingContext(
  board: Board,
  options: {
    storyboardDir?: string;
    draftScene?: { sceneNo: number; cards: readonly Shot[] };
    cycleGroups?: readonly CycleGroupRef[];
  } = {},
): SequenceDirectingContext {
  const momentsMod = load('../../skills/storyboard/references/shot-moments.js') as {
    composed(b: Board): boolean;
  };
  const sceneDirMod = load('../../skills/storyboard/references/scene-direction.js') as {
    resolve?(s: Scene | undefined, list: readonly Shot[]): { shots?: Array<{ lineCrossing?: boolean; lineNeutral?: boolean }> };
  };

  const isV2 = momentsMod.composed(board);
  const format = normalizeTargetFormat(board);
  const cycleGroups = options.cycleGroups ?? readBoardCycleGroups(board, options.storyboardDir);
  const { cycleByShot, stepsByShot } = indexCycleMaps(cycleGroups);

  const scenesByNo = new Map((board.STRUCTURE?.scenes ?? []).map(s => [s.no, s]));
  const orderedSceneNos: number[] = [];
  const seenScenes = new Set<number>();
  const pushSceneNo = (no: unknown) => {
    if (typeof no === 'number' && !seenScenes.has(no)) {
      seenScenes.add(no);
      orderedSceneNos.push(no);
    }
  };
  for (const seq of board.STRUCTURE?.sequences ?? []) {
    for (const no of seq.scenes ?? []) pushSceneNo(no);
  }
  for (const scene of board.STRUCTURE?.scenes ?? []) pushSceneNo(scene.no);
  for (const card of board.SCENES ?? []) pushSceneNo(card?.scene);
  if (options.draftScene) pushSceneNo(options.draftScene.sceneNo);

  const allCards = (board.SCENES ?? []).filter(c => c && !['broll', 'outro'].includes(c.type ?? ''));
  const shots: ShotDirectingContext[] = [];
  let globalIndex = 0;
  const reserved = new Set([...allCards, ...options.draftScene?.cards ?? []].map(c => c.id));
  const append = (shot: ShotDirectingContext) => {
    if (!shot.card.id) {
      while (reserved.has(shot.shotId)) shot.shotId = '_' + shot.shotId;
      reserved.add(shot.shotId);
    }
    shots.push(shot);
  };

  for (const sceneNo of orderedSceneNos) {
    const scene = scenesByNo.get(sceneNo);
    const members = options.draftScene?.sceneNo === sceneNo
      ? options.draftScene.cards.filter(c => !['broll', 'outro'].includes(c.type ?? ''))
      : allCards.filter(c => c.scene === sceneNo);
    if (!members.length) continue;
    const resolvedScene = typeof sceneDirMod.resolve === 'function' ? sceneDirMod.resolve(scene, members) : undefined;
    members.forEach((card, localIdx) => {
      append(
        buildShotDirectingContext(
          board,
          scene,
          card,
          globalIndex++,
          resolvedScene?.shots?.[localIdx],
          cycleByShot,
          stepsByShot,
        ),
      );
    });
  }

  // Include any unplaced non-broll/outro cards so legacy/synthetic boards never lose coverage.
  for (const card of allCards) {
    if (card.scene !== undefined && seenScenes.has(card.scene)) continue;
    append(buildShotDirectingContext(board, undefined, card, globalIndex++, undefined, cycleByShot, stepsByShot));
  }

  return {
    format,
    isV2,
    castNames: castNames(board),
    videoType: episodeVideoType(options.storyboardDir),
    ...(options.draftScene ? { sceneNo: options.draftScene.sceneNo } : {}),
    cycleGroups,
    shots,
  };
}
