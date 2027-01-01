import {cropScale, isComposition} from './shot-size.js';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
import {routingHash} from './routing-files.js';
import type {Board, Scene, Shot} from './storyboard.js';

const loadIntentContract = createRequire(import.meta.url);
const lightingContract = () => loadIntentContract('../../skills/storyboard/references/lighting-contract.js') as {
  physicalShotLighting(lighting: unknown): unknown;
  resolveShotLighting(scene: unknown, cards: unknown[], shotId?: string): {
    structured: boolean; source: string; spec?: unknown; sceneSpec?: unknown;
  };
  lightingSnapshot(resolved: unknown): Record<string, unknown> | null;
  compareLightingSnapshots(before: unknown, after: unknown): { changes: string[]; regressions: string[] };
};
const generated = (scene:Scene|undefined, card:Shot):boolean =>
  loadIntentContract('../../skills/storyboard/references/shot-video.js').isGeneratedShot(scene,card) &&
  !loadIntentContract('../../skills/storyboard/references/render-routing.js').suppliedFootage(card);
const clean = (value:unknown) => typeof value==='string' ? value.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu,'') : '';
const trimText = (value:unknown):string|undefined => typeof value==='string' && value.trim() ? value.trim() : undefined;
const usable = (s:string) => !!s && !/^(?:tbd|todo|none|null|na|미정|없음|placeholder|unknown|test|\d+)$/.test(s);
export function intentKey(card:Shot,scene?:Scene) {
  const {feel,info}=card.shot ?? {};
  const emotion=clean(feel);
  if (!card.id || !usable(emotion) || !usable(clean(info)) ||
      [info,card.summary,scene?.turn,scene?.event,(card.visual?.camera?.view as {subject?:string}|undefined)?.subject].some(v=>clean(v)===emotion)) return;
  return createHash('sha256').update(JSON.stringify([card.id,feel,info])).digest('hex');
}
export const intentMessage='viewer_intent_required: first save only scene, summary, feel (viewer expectation) and info (visible evidence) with storyboard_shot. Then direct the saved shot ID.';
export function readyIntent(card:Shot,scene?:Scene) {
  const key=intentKey(card,scene);
  return !!key && card.shot?.intentKey===key && card.shot?.directedFor===key;
}
export function managed(board:Board) {
  const story=board.STORY as {authoring?:string;shotVideoVersion?:number}|undefined;
  return !!story?.shotVideoVersion || story?.authoring==='story-first';
}
export function missingDirections(board:Board,cards:Shot[]) {
  if (!managed(board)) return [];
  return cards.filter(card=>{
    const scene=board.STRUCTURE?.scenes.find(s=>s.no===card.scene);
    return generated(scene,card) && !readyIntent(card,scene);
  });
}
export function requireDirection(board:Board,cards:Shot[]) {
  const missing=missingDirections(board,cards);
  if (missing.length) throw new Error(intentMessage+' '+missing.map(c=>c.id).join(', '));
}
function direction(card?:Shot) {
  const {feel,info,intentKey,directedFor,render,...plan}=card?.shot ?? {};
  const v=card?.visual;
  return routingHash([plan,card?.moments,card?.boundaryBefore,card?.timeline,card?.performance,
    card?.narration?.map(l=>l.acting).filter(Boolean) ?? [],v?.camera,v?.guideFrames?.filter(g=>g.cameraAnchor || g.framing || g.momentIds) ?? [],v?.action,v?.expression,
    v?.characterInputs,v?.composition,v?.blocking,v?.frames,card?.sound,card?.openingSound,card?.transitionCue]);
}
function lightingPhysicalProjection(card?:Shot) {
  const p = card?.shot;
  const structured = p?.lighting ? lightingContract().physicalShotLighting(p.lighting) : undefined;
  return p?.light || structured ? [p?.light, structured] : undefined;
}
// A renewed framing rationale can preserve the setup. A sound edit alone cannot.
function visualDirection(card?:Shot) {
  const p=card?.shot, v=card?.visual;
  return [p?.size,p?.angle,p?.arrangement,p?.cutRole,p?.depth,p?.techniques,p?.cameraWork,p?.coverage,
    p?.landing,p?.eyeline,p?.composition,p?.framing,lightingPhysicalProjection(card),p?.space,p?.videoDesign,card?.moments,v?.camera,
    v?.guideFrames?.map(g=>[g.momentIds,g.cameraAnchor,g.framing,g.picture,g.imageDirection]),
    v?.action,v?.expression,v?.blocking,v?.composition];
}
function renewedFraming(card:Shot, old?:Shot) {
  const p=card.shot;
  return !!(p?.why && clean(p.why)!==clean(old?.shot?.why) && p.size && p.angle && p.cameraWork &&
    usable(clean(p.why)) && !/^(ok|okay|same|keep|유지|그대로)$/i.test(clean(p.why)));
}
const sceneFields=['directionDefaults','videoDirection.camera','videoDirection.action','videoDirection.sound','videoDirection.prompt','videoDirection.openingPositions'];
function sceneDirection(s?:Scene) {
  const v=s?.videoDirection;
  const defaults=Object.entries(s?.directionDefaults ?? {}).filter(([,value])=>Array.isArray(value)?value.length:!!value);
  return [defaults.length?defaults:undefined,v?.camera,v?.action,v?.sound,v?.prompt,v?.openingPositions?.length ? v.openingPositions : undefined];
}
// Compare against the previous file, never against an earlier row of this request.
export function saveIntents(before:Board,after:Board,adoptingShot?:string) {
  if (!managed(after)) return [];
  const errors:{level:'bad';code:string;where:string;what:string}[]=[];
  const changes=new Map<Shot,NonNullable<Shot['shot']>>();
  const priorCards=new Map(before.SCENES?.map(card=>[card.id,card]));
  const reject=(where:string,early='')=>errors.push({level:'bad',code:'viewer_intent_required',where,what:intentMessage+early});
  for (const scene of after.STRUCTURE?.scenes ?? []) {
    const oldScene=before.STRUCTURE?.scenes.find(s=>s.no===scene.no);
    const sceneChange=!isDeepStrictEqual(sceneDirection(scene),sceneDirection(oldScene)) && sceneDirection(scene).some(Boolean);
    const cards=(after.SCENES ?? []).filter(c=>c.scene===scene.no && generated(scene,c));
    if (sceneChange && !cards.length && (!scene.render || scene.render.mode==='generated_video'))
      reject('scene '+scene.no,' Until then leave out '+sceneDirection(scene).flatMap((value,i)=>value ? [sceneFields[i]] : []).join(', ')+'.');
    for (const card of cards) {
      const old=priorCards.get(card.id);
      const key=intentKey(card,scene);
      const prior=key && old && key===intentKey(old,before.STRUCTURE?.scenes.find(s=>s.no===old.scene)) && old.shot?.intentKey===key;
      const shotChange=direction(card)!==direction(old);
      const directed=shotChange || sceneChange;
      const visualChange=shotChange && ((after.STORY as {shotVideoVersion?:number})?.shotVideoVersion!==2 ||
        renewedFraming(card,old) || !isDeepStrictEqual(visualDirection(card),visualDirection(old)));
      const revised=visualChange || sceneChange && (
        !isDeepStrictEqual(scene.directionDefaults,oldScene?.directionDefaults) ||
        scene.videoDirection?.action!==oldScene?.videoDirection?.action);
      const prompt=card.videoDirection?.prompt!==old?.videoDirection?.prompt || card.referenceImage!==old?.referenceImage ||
        !isDeepStrictEqual(card.visual?.video,old?.visual?.video) || !isDeepStrictEqual(card.visual?.imagePromptDrafts,old?.visual?.imagePromptDrafts);
      if ((!prior && (directed || prompt)) || (!key && (card.shot?.feel!==old?.shot?.feel || card.shot?.info!==old?.shot?.info)))
        reject(String(card.id));
      if (!card.shot) continue;
      // An image receipt must not migrate legacy intent stamps on unrelated shots.
      if (adoptingShot && card.id !== adoptingShot && !directed && !prompt && isDeepStrictEqual(card.shot,old?.shot)) continue;
      const plan={...card.shot};
      changes.set(card,plan);
      delete plan.intentKey;
      delete plan.directedFor;
      if (key) {
        plan.intentKey=key;
        if (prior && (revised || old?.shot?.directedFor===key)) plan.directedFor=key;
      }
    }
  }
  if (!errors.length) for (const [card,plan] of changes) card.shot=plan;
  return errors;
}

// ── Shared effective-direction projection & emotional regression detection ──

export interface ShotDirectionSnapshot {
  feel?: string;
  info?: string;
  size?: string;
  angle: string;
  rollDeg?: number;
  cameraTechnique?: string;
  cameraTarget?: string;
  cameraPath?: string;
  cameraEnd?: string;
  depthMode?: string;
  focusTarget?: string;
  rackFocus?: string;
  viewMode?: string;
  viewPerspective?: string;
  viewPerspectiveDetail?: string;
  viewSubject?: string;
  viewSubjectId?: string;
  viewViewerId?: string;
  viewTarget?: string;
  azimuth?: number;
  landing?: string;
  closingSize?: string;
  closingSubject?: string;
  cutRole?: string;
  framingBalance?: string;
  framingHorizontal?: string;
  framingLeadRoom?: string;
  framingHeadroom?: string;
  framingForeground?: string;
  light?: string;
  lightingMode?: string;
  lightingKey?: string;
  lightingContrast?: string;
  lightingFaceExposure?: string;
  lightingEyeLight?: string;
  lightingBackgroundFalloff?: string;
}

export type ScaleBand = 'wide' | 'medium' | 'close';

const SCALE_ORDER: Record<string, number> = {
  els: 0, ls: 1, ws: 1, fs: 2, mfs: 3, ms: 4, mcu: 5, cu: 6, choker: 7, ecu: 8,
};
const EXPRESSIVE_ANGLES = new Set(['high', 'bird', 'low', 'worm', 'dutch', 'overhead', 'ground']);
const EXPRESSIVE_VIEW_MODES = new Set(['ots', 'pov', 'rear', 'profile-left', 'profile-right']);
const NARRATIVE_VIEW_MODES = new Set(['ots', 'pov', 'rear']);
const normViewMode = (value?: string) => (trimText(value) ?? '').toLowerCase();
const normPerspective = (value?: string) => {
  const trimmed = trimText(value);
  return trimmed && clean(trimmed) !== 'objective' ? trimmed : undefined;
};
const INTENTIONAL_HOLD_MOTIF_RE = /\b(callback|recurring|parallel|match[- ]?frame|deadpan|time[- ]?lapse|returning\s+composition|fixed\s+tableau|bookend|mirror(?:ed)?\s+frame|formal\s+repetition|same\s+frame\s+across)\b|반복\s*구도|동일\s*(?:프레임|구도)|수미상관|대칭\s*구도|고정\s*대비|같은\s*자리에서\s*대비/iu;
const isStaticCamera = (technique?: string) => !technique ||
  technique === 'camera.static' || /^(?:static|fixed|locked(?:[- ]off)?|hold)$/i.test(technique.trim());

export function scaleRank(size?: string): number | undefined {
  return size && Object.hasOwn(SCALE_ORDER, size) ? SCALE_ORDER[size] : undefined;
}

export function effectiveShotLightingSnapshot(scene: Scene | undefined, sceneCards: readonly Shot[], shotId?: string) {
  const resolved = lightingContract().resolveShotLighting(scene, sceneCards as Shot[], shotId);
  return lightingContract().lightingSnapshot(resolved);
}

export function compareShotLighting(before: unknown, after: unknown) {
  return lightingContract().compareLightingSnapshots(before, after);
}

export function scaleBand(size?: string): ScaleBand | undefined {
  const rank = scaleRank(size);
  if (rank === undefined) return undefined;
  if (rank <= 1) return 'wide';
  if (rank <= 4) return 'medium';
  return 'close';
}

export function holdReasonOf(scene: Scene | undefined, card: Shot): string | undefined {
  const shotReason = trimText((card.shot?.cameraWork as { reason?: string } | undefined)?.reason);
  if (shotReason) return shotReason;
  const beat = card.pictureBeat;
  const hold = beat ? scene?.directionDefaults?.cameraHolds?.find(h => h.pictureBeat === beat) : undefined;
  return trimText(hold?.reason);
}

export function hasIntentionalHoldMotif(card: Shot, scene?: Scene): boolean {
  const candidates = [holdReasonOf(scene, card), trimText(card.shot?.why)].filter((v): v is string => Boolean(v));
  return candidates.some(text => INTENTIONAL_HOLD_MOTIF_RE.test(text));
}

export function effectiveShotDirection(scene: Scene | undefined, card: Shot): ShotDirectionSnapshot {
  const dir = loadIntentContract('../../skills/storyboard/references/scene-direction.js') as {
    framing(c: Shot): { size: string; angle: string; rollDeg?: number; viewpoint: string; cutRole: string };
    plannedCamera(s: Scene | undefined, c: Shot): { id?: string; value?: string; route?: { target?: string; path?: string; end?: string } } | undefined;
  };
  const plan = card.shot;
  const frame = dir.framing(card);
  const stillCamera = (plan?.render?.mode === 'still_camera' ? plan.render.camera : undefined) as { effect?: string } | undefined;
  const planned = dir.plannedCamera(scene, card);
  const rawMove = stillCamera?.effect
    ?? planned?.id
    ?? (plan?.cameraWork as { technique?: string } | undefined)?.technique
    ?? trimText((card.visual?.camera as { movement?: string } | undefined)?.movement);
  const route = planned?.route ?? (plan?.cameraWork as { target?: string; path?: string; end?: string } | undefined);
  const depth = plan?.depth as { mode?: string; focus?: string; planes?: string[] } | undefined;
  const focusParts = [
    trimText(depth?.focus),
    ...(Array.isArray(depth?.planes) ? depth.planes.map(trimText).filter((p): p is string => Boolean(p)) : []),
  ].filter((v): v is string => Boolean(v));
  const rack = (plan?.techniques ?? []).find(t => t.id === 'camera.rack-focus') as { from?: string; to?: string } | undefined;
  const rackFocus = rack ? [trimText(rack.from), trimText(rack.to)].filter(Boolean).join(' -> ') || 'rack-focus' : undefined;
  const view = card.visual?.camera?.view as { mode?: string; perspective?: string; perspectiveDetail?: string; subject?: string; subjectId?: string; viewerId?: string; target?: { point?: number[]; span?: number } } | undefined;
  const viewPerspective = normPerspective(view?.perspective);
  const viewPerspectiveDetail = viewPerspective ? trimText(view?.perspectiveDetail) : undefined;
  const viewTarget = view?.target && Array.isArray(view.target.point) && Number.isFinite(view.target.span)
    ? `${view.target.point.map(n => Number(n).toFixed(2)).join(',')}@${Number(view.target.span).toFixed(2)}`
    : undefined;
  const landing = plan?.landing ? [trimText(plan.landing.subject), trimText(plan.landing.crop)].filter(Boolean).join(' / ') || undefined : undefined;
  const endGuide = (card.visual?.guideFrames ?? []).find(g => g.cameraAnchor === 'end' && isComposition(card,g));
  const closingSize = trimText(endGuide?.framing?.size)
    ?? cropScale(plan?.landing?.crop);
  const closingSubject = trimText(plan?.landing?.subject)
    ?? trimText((endGuide?.imageDirection as { evidence?: string } | undefined)?.evidence)
    ?? trimText(endGuide?.picture);
  const fr = plan?.framing as { balance?: string; subjectPlacement?: { horizontal?: string }; leadRoom?: { state?: string }; headroom?: string; foreground?: { kind?: string } } | undefined;
  const lt = plan?.lighting as { mode?: string; keyDirection?: string; contrastLevel?: string; faceExposure?: string; eyeLight?: { mode?: string }; backgroundFalloff?: string } | undefined;
  const snapshot: ShotDirectionSnapshot = {
    ...(trimText(plan?.feel) ? { feel: trimText(plan?.feel) } : {}),
    ...(trimText(plan?.info) ? { info: trimText(plan?.info) } : {}),
    ...(trimText(frame.size || plan?.size) ? { size: trimText(frame.size || plan?.size) } : {}),
    angle: trimText(frame.angle || plan?.angle) ?? 'unset',
    ...(typeof frame.rollDeg === 'number' && Number.isFinite(frame.rollDeg) ? { rollDeg: frame.rollDeg } : {}),
    ...(trimText(rawMove) ? { cameraTechnique: trimText(rawMove) } : {}),
    ...(trimText(route?.target) ? { cameraTarget: trimText(route?.target) } : {}),
    ...(trimText(route?.path) ? { cameraPath: trimText(route?.path) } : {}),
    ...(trimText(route?.end) ? { cameraEnd: trimText(route?.end) } : {}),
    ...(trimText(depth?.mode) ? { depthMode: trimText(depth?.mode) } : {}),
    ...(focusParts.length ? { focusTarget: focusParts.join(' | ') } : {}),
    ...(rackFocus ? { rackFocus } : {}),
    ...(trimText(view?.mode || frame.viewpoint) ? { viewMode: trimText(view?.mode || frame.viewpoint) } : {}),
    ...(viewPerspective ? { viewPerspective } : {}),
    ...(viewPerspectiveDetail ? { viewPerspectiveDetail } : {}),
    ...(trimText(view?.subject) ? { viewSubject: trimText(view?.subject) } : {}),
    ...(trimText(view?.subjectId) ? { viewSubjectId: trimText(view?.subjectId) } : {}),
    ...(trimText(view?.viewerId) ? { viewViewerId: trimText(view?.viewerId) } : {}),
    ...(viewTarget ? { viewTarget } : {}),
    ...(typeof plan?.coverage?.azimuth === 'number' ? { azimuth: plan.coverage.azimuth } : {}),
    ...(landing ? { landing } : {}),
    ...(closingSize ? { closingSize } : {}),
    ...(closingSubject ? { closingSubject } : {}),
    ...(trimText(frame.cutRole || plan?.cutRole) ? { cutRole: trimText(frame.cutRole || plan?.cutRole) } : {}),
    ...(trimText(fr?.balance) ? { framingBalance: trimText(fr?.balance) } : {}),
    ...(trimText(fr?.subjectPlacement?.horizontal) ? { framingHorizontal: trimText(fr?.subjectPlacement?.horizontal) } : {}),
    ...(trimText(fr?.leadRoom?.state) ? { framingLeadRoom: trimText(fr?.leadRoom?.state) } : {}),
    ...(trimText(fr?.headroom) ? { framingHeadroom: trimText(fr?.headroom) } : {}),
    ...(trimText(fr?.foreground?.kind) && fr?.foreground?.kind !== 'none' ? { framingForeground: trimText(fr?.foreground?.kind) } : {}),
    ...(trimText(plan?.light) ? { light: trimText(plan?.light) } : {}),
    ...(trimText(lt?.mode) ? { lightingMode: trimText(lt?.mode) } : {}),
    ...(trimText(lt?.keyDirection) ? { lightingKey: trimText(lt?.keyDirection) } : {}),
    ...(trimText(lt?.contrastLevel) ? { lightingContrast: trimText(lt?.contrastLevel) } : {}),
    ...(trimText(lt?.faceExposure) ? { lightingFaceExposure: trimText(lt?.faceExposure) } : {}),
    ...(trimText(lt?.eyeLight?.mode) ? { lightingEyeLight: trimText(lt?.eyeLight?.mode) } : {}),
    ...(trimText(lt?.backgroundFalloff) ? { lightingBackgroundFalloff: trimText(lt?.backgroundFalloff) } : {}),
  };
  return snapshot;
}

export function validIntentMeaning(snap: ShotDirectionSnapshot): boolean {
  return usable(clean(snap.feel)) && usable(clean(snap.info));
}

export function sameIntentMeaning(a: ShotDirectionSnapshot, b: ShotDirectionSnapshot): boolean {
  if (!validIntentMeaning(a) || !validIntentMeaning(b)) return false;
  return clean(a.feel) === clean(b.feel) && clean(a.info) === clean(b.info);
}

export function isReciprocalOts(a: ShotDirectionSnapshot, b: ShotDirectionSnapshot): boolean {
  if (clean(a.viewMode) !== 'ots' || clean(b.viewMode) !== 'ots') return false;
  if (!a.viewSubjectId || !b.viewSubjectId || a.viewSubjectId === b.viewSubjectId) return false;
  if (a.viewViewerId && b.viewViewerId) {
    return a.viewSubjectId === b.viewViewerId && b.viewSubjectId === a.viewViewerId;
  }
  return true;
}

export function sameCameraSetup(a: ShotDirectionSnapshot, b: ShotDirectionSnapshot): boolean {
  if (!a.size || !b.size || a.size !== b.size) return false;
  if (a.angle !== b.angle) return false;
  if ((a.rollDeg ?? 0) !== (b.rollDeg ?? 0)) return false;
  if (clean(a.cameraTechnique) !== clean(b.cameraTechnique)) return false;
  if (clean(a.depthMode) !== clean(b.depthMode) || clean(a.focusTarget) !== clean(b.focusTarget) ||
      clean(a.rackFocus) !== clean(b.rackFocus)) return false;
  // Symmetrical reverse OTS (different subjectId/viewerId) or distinct viewpoints are NOT copied setups.
  if (clean(a.viewMode) !== clean(b.viewMode)) return false;
  if (clean(normPerspective(a.viewPerspective)) !== clean(normPerspective(b.viewPerspective))) return false;
  if (clean(a.viewPerspectiveDetail) !== clean(b.viewPerspectiveDetail)) return false;
  if ((a.viewSubjectId || b.viewSubjectId) && a.viewSubjectId !== b.viewSubjectId) return false;
  if ((a.viewViewerId || b.viewViewerId) && a.viewViewerId !== b.viewViewerId) return false;
  if ((a.viewTarget || b.viewTarget) && a.viewTarget !== b.viewTarget) return false;
  if (a.azimuth !== undefined && b.azimuth !== undefined && a.azimuth !== b.azimuth) return false;
  return true;
}

export function similarCameraSetup(a: ShotDirectionSnapshot, b: ShotDirectionSnapshot): boolean {
  const rankA = scaleRank(a.size);
  const rankB = scaleRank(b.size);
  if (rankA === undefined || rankB === undefined) return false;
  const bandA = scaleBand(a.size);
  const bandB = scaleBand(b.size);
  if (Math.abs(rankA - rankB) > 1 && bandA !== bandB) return false;
  if (a.angle !== b.angle) return false;
  if (Math.abs((a.rollDeg ?? 0) - (b.rollDeg ?? 0)) >= 5) return false;
  if (clean(a.cameraTechnique) !== clean(b.cameraTechnique)) return false;
  if (a.closingSize && scaleBand(a.closingSize) && scaleBand(a.closingSize) !== bandA) return false;
  if (b.closingSize && scaleBand(b.closingSize) && scaleBand(b.closingSize) !== bandB) return false;
  if (a.rackFocus || b.rackFocus) return false;
  if (clean(normPerspective(a.viewPerspective)) !== clean(normPerspective(b.viewPerspective))) return false;
  const viewA = normViewMode(a.viewMode);
  const viewB = normViewMode(b.viewMode);
  if ((NARRATIVE_VIEW_MODES.has(viewA) || NARRATIVE_VIEW_MODES.has(viewB)) && viewA !== viewB) return false;
  if (isReciprocalOts(a, b)) return false;
  if (a.azimuth !== undefined && b.azimuth !== undefined && Math.abs(a.azimuth - b.azimuth) >= 30) return false;
  return true;
}

export function compareShotDirection(before: ShotDirectionSnapshot, after: ShotDirectionSnapshot): {
  changes: string[];
  regressions: string[];
} {
  const changes: string[] = [];
  const regressions: string[] = [];
  if (before.size !== after.size) {
    changes.push(`size: ${before.size ?? 'unset'} -> ${after.size ?? 'unset'}`);
    const prevRank = before.size ? SCALE_ORDER[before.size] : undefined;
    const nextRank = after.size ? SCALE_ORDER[after.size] : undefined;
    if (prevRank !== undefined && nextRank !== undefined && prevRank >= SCALE_ORDER.mcu && nextRank < prevRank) {
      regressions.push(`size widened (${before.size} -> ${after.size})`);
    }
  }
  const rollBefore = before.rollDeg ?? 0, rollAfter = after.rollDeg ?? 0;
  if (before.angle !== after.angle) {
    changes.push(`angle: ${before.angle} -> ${after.angle}`);
    const normalizedDutch = before.angle === 'dutch' && after.angle === 'eye' && Math.abs(rollAfter) >= 0.5;
    if (!normalizedDutch && EXPRESSIVE_ANGLES.has(before.angle) && (after.angle === 'eye' || after.angle === 'unset')) {
      regressions.push(`angle flattened (${before.angle} -> ${after.angle})`);
    }
  }
  if (rollBefore !== rollAfter) {
    changes.push(`rollDeg: ${before.rollDeg ?? 'level'} -> ${after.rollDeg ?? 'level'}`);
    if (Math.abs(rollBefore) >= 5 && Math.abs(rollAfter) < 0.5 && after.angle !== 'dutch') {
      regressions.push(`roll flattened (${rollBefore}deg -> level)`);
    }
  }
  if (clean(before.cameraTechnique) !== clean(after.cameraTechnique)) {
    changes.push(`camera: ${before.cameraTechnique ?? 'unset'} -> ${after.cameraTechnique ?? 'unset'}`);
    if (!isStaticCamera(before.cameraTechnique) && isStaticCamera(after.cameraTechnique)) {
      regressions.push(`movement flattened (${before.cameraTechnique} -> ${after.cameraTechnique ?? 'static'})`);
    }
  } else if (!isStaticCamera(before.cameraTechnique)) {
    if (clean(before.cameraTarget) !== clean(after.cameraTarget) && before.cameraTarget) {
      changes.push(`camera target: ${before.cameraTarget} -> ${after.cameraTarget ?? 'unset'}`);
      regressions.push(`camera target changed (${before.cameraTarget} -> ${after.cameraTarget ?? 'unset'})`);
    }
    if (clean(before.cameraPath) !== clean(after.cameraPath) && before.cameraPath) {
      changes.push(`camera path: ${before.cameraPath} -> ${after.cameraPath ?? 'unset'}`);
    }
    if (clean(before.cameraEnd) !== clean(after.cameraEnd) && before.cameraEnd) {
      changes.push(`camera end: ${before.cameraEnd} -> ${after.cameraEnd ?? 'unset'}`);
    }
  }
  if (clean(before.landing) !== clean(after.landing) && (before.landing || after.landing)) {
    changes.push(`landing: ${before.landing ?? 'unset'} -> ${after.landing ?? 'unset'}`);
  }
  if (before.closingSize !== after.closingSize && (before.closingSize || after.closingSize)) {
    changes.push(`closing size: ${before.closingSize ?? 'unset'} -> ${after.closingSize ?? 'unset'}`);
    const prevClose = before.closingSize ? SCALE_ORDER[before.closingSize] : undefined;
    const nextClose = after.closingSize ? SCALE_ORDER[after.closingSize] : undefined;
    if (prevClose !== undefined && prevClose >= SCALE_ORDER.mcu && (nextClose === undefined || nextClose < prevClose)) {
      regressions.push(`closing framing widened (${before.closingSize} -> ${after.closingSize ?? 'unset'})`);
    }
  }
  if (clean(before.closingSubject) !== clean(after.closingSubject) && before.closingSubject) {
    changes.push(`closing subject: ${before.closingSubject} -> ${after.closingSubject ?? 'unset'}`);
    if (!after.closingSubject) {
      regressions.push(`closing subject removed (${before.closingSubject})`);
    }
  }
  if (before.depthMode !== after.depthMode) {
    changes.push(`depth: ${before.depthMode ?? 'unset'} -> ${after.depthMode ?? 'unset'}`);
  }
  if (clean(before.focusTarget) !== clean(after.focusTarget) && before.focusTarget) {
    changes.push(`focus: ${before.focusTarget} -> ${after.focusTarget ?? 'unset'}`);
    regressions.push(`focus target changed (${before.focusTarget} -> ${after.focusTarget ?? 'unset'})`);
  }
  if (before.rackFocus && !after.rackFocus) {
    changes.push(`rack-focus removed (${before.rackFocus})`);
    regressions.push(`rack-focus removed (${before.rackFocus})`);
  }
  const beforeViewMode = normViewMode(before.viewMode);
  const afterViewMode = normViewMode(after.viewMode);
  const beforePerspective = normPerspective(before.viewPerspective);
  const afterPerspective = normPerspective(after.viewPerspective);
  const beforeExpressive = EXPRESSIVE_VIEW_MODES.has(beforeViewMode) || Boolean(beforePerspective);
  const afterExpressive = EXPRESSIVE_VIEW_MODES.has(afterViewMode) || Boolean(afterPerspective);
  if (clean(before.viewMode) !== clean(after.viewMode)) {
    changes.push(`view: ${before.viewMode ?? 'unset'} -> ${after.viewMode ?? 'unset'}`);
    if (EXPRESSIVE_VIEW_MODES.has(beforeViewMode) && !afterExpressive) {
      regressions.push(`view flattened (${before.viewMode} -> ${after.viewMode ?? 'unset'})`);
    }
  }
  if (clean(beforePerspective) !== clean(afterPerspective)) {
    changes.push(`perspective: ${beforePerspective ?? 'objective'} -> ${afterPerspective ?? 'objective'}`);
    if (beforePerspective && !afterExpressive) {
      regressions.push(`perspective flattened (${beforePerspective} -> objective)`);
    }
  } else if (beforeExpressive && !afterExpressive && !regressions.some(r => r.startsWith('view flattened') || r.startsWith('perspective flattened'))) {
    regressions.push(`view flattened (${before.viewMode ?? beforePerspective} -> ${after.viewMode ?? 'unset'})`);
  }
  if (clean(before.viewPerspectiveDetail) !== clean(after.viewPerspectiveDetail) && (before.viewPerspectiveDetail || after.viewPerspectiveDetail)) {
    changes.push(`perspective detail: ${before.viewPerspectiveDetail ?? 'unset'} -> ${after.viewPerspectiveDetail ?? 'unset'}`);
  }
  if (before.viewTarget !== after.viewTarget && (before.viewTarget || after.viewTarget)) {
    changes.push(`view target: ${before.viewTarget ?? 'unset'} -> ${after.viewTarget ?? 'unset'}`);
  }
  if (before.cutRole !== after.cutRole) {
    changes.push(`cutRole: ${before.cutRole ?? 'none'} -> ${after.cutRole ?? 'none'}`);
  }
  const expressiveBalance = new Set(['short_sided', 'edge_isolated', 'prop_counterweight']);
  if (before.framingBalance !== after.framingBalance && (before.framingBalance || after.framingBalance)) {
    changes.push(`framing balance: ${before.framingBalance ?? 'unset'} -> ${after.framingBalance ?? 'unset'}`);
    if (before.framingBalance && expressiveBalance.has(before.framingBalance) && (!after.framingBalance || !expressiveBalance.has(after.framingBalance))) {
      regressions.push(`framing flattened (${before.framingBalance} -> ${after.framingBalance ?? 'unset'})`);
    }
  }
  if (before.framingLeadRoom !== after.framingLeadRoom && (before.framingLeadRoom || after.framingLeadRoom)) {
    changes.push(`leadRoom: ${before.framingLeadRoom ?? 'unset'} -> ${after.framingLeadRoom ?? 'unset'}`);
    if (['short-sided', 'choked'].includes(before.framingLeadRoom ?? '') && !['short-sided', 'choked'].includes(after.framingLeadRoom ?? '')) {
      regressions.push(`leadRoom flattened (${before.framingLeadRoom} -> ${after.framingLeadRoom ?? 'unset'})`);
    }
  }
  if (before.framingHeadroom !== after.framingHeadroom && (before.framingHeadroom || after.framingHeadroom)) {
    changes.push(`headroom: ${before.framingHeadroom ?? 'unset'} -> ${after.framingHeadroom ?? 'unset'}`);
    if (['tight', 'oppressive', 'cropped'].includes(before.framingHeadroom ?? '') && ['natural', 'generous', 'vast', ''].includes(after.framingHeadroom ?? '')) {
      regressions.push(`headroom loosened (${before.framingHeadroom} -> ${after.framingHeadroom ?? 'unset'})`);
    }
  }
  if (before.framingForeground !== after.framingForeground && (before.framingForeground || after.framingForeground)) {
    changes.push(`foreground: ${before.framingForeground ?? 'none'} -> ${after.framingForeground ?? 'none'}`);
    if (before.framingForeground && !after.framingForeground) {
      regressions.push(`foreground framing removed (${before.framingForeground})`);
    }
  }
  const sculptedContrast = new Set(['sculpted_3to1', 'high_contrast_low_key', 'silhouette_rim']);
  const sculptedFace = new Set(['side_shadow_half', 'front_in_shadow_rim_only', 'motivated_underlit']);
  if (before.lightingContrast !== after.lightingContrast && (before.lightingContrast || after.lightingContrast)) {
    changes.push(`lighting contrast: ${before.lightingContrast ?? 'unset'} -> ${after.lightingContrast ?? 'unset'}`);
    if (before.lightingContrast && sculptedContrast.has(before.lightingContrast) && (!after.lightingContrast || !sculptedContrast.has(after.lightingContrast))) {
      regressions.push(`lighting flattened (${before.lightingContrast} -> ${after.lightingContrast ?? 'unset'})`);
    }
  }
  if (before.lightingFaceExposure !== after.lightingFaceExposure && (before.lightingFaceExposure || after.lightingFaceExposure)) {
    changes.push(`face exposure: ${before.lightingFaceExposure ?? 'unset'} -> ${after.lightingFaceExposure ?? 'unset'}`);
    if (before.lightingFaceExposure && sculptedFace.has(before.lightingFaceExposure) && (!after.lightingFaceExposure || after.lightingFaceExposure === 'even')) {
      regressions.push(`face lighting flattened (${before.lightingFaceExposure} -> ${after.lightingFaceExposure ?? 'unset'})`);
    }
  }
  if (before.lightingBackgroundFalloff !== after.lightingBackgroundFalloff && (before.lightingBackgroundFalloff || after.lightingBackgroundFalloff)) {
    changes.push(`background falloff: ${before.lightingBackgroundFalloff ?? 'unset'} -> ${after.lightingBackgroundFalloff ?? 'unset'}`);
    if (['dark_suppressed', 'void_isolation'].includes(before.lightingBackgroundFalloff ?? '') && !['dark_suppressed', 'void_isolation'].includes(after.lightingBackgroundFalloff ?? '')) {
      regressions.push(`background lighting flattened (${before.lightingBackgroundFalloff} -> ${after.lightingBackgroundFalloff ?? 'unset'})`);
    }
  }
  return { changes, regressions };
}

export function directionRegressionWarnings(before: Board, after: Board): Array<{
  level: 'warn';
  code: string;
  where: string;
  what: string;
}> {
  const warnings: Array<{ level: 'warn'; code: string; where: string; what: string }> = [];
  const oldScenes = new Map((before.STRUCTURE?.scenes ?? []).map(s => [s.no, s]));
  const priorCards = new Map((before.SCENES ?? []).map(c => [c.id, c]));
  const changedShotIds = new Set<string>();
  const currentSnaps = new Map<string, ShotDirectionSnapshot>();

  const orderedGenerated: Shot[] = [];
  const seenScenes = new Set<number>();
  const sceneOrder = [
    ...(after.STRUCTURE?.sequences ?? []).flatMap(seq => seq.scenes ?? []),
    ...(after.STRUCTURE?.scenes ?? []).map(s => s.no),
  ];
  for (const sceneNo of sceneOrder) {
    if (seenScenes.has(sceneNo)) continue;
    seenScenes.add(sceneNo);
    const scene = after.STRUCTURE?.scenes?.find(s => s.no === sceneNo);
    if (!scene) continue;
    const oldScene = oldScenes.get(scene.no);
    const cards = (after.SCENES ?? []).filter(c => c.scene === scene.no && generated(scene, c));
    for (const card of cards) {
      if (!card.id) continue;
      orderedGenerated.push(card);
      const now = effectiveShotDirection(scene, card);
      currentSnaps.set(card.id, now);
      const old = priorCards.get(card.id);
      if (!old) continue;
      const prev = effectiveShotDirection(oldScene ?? oldScenes.get(old.scene ?? -1), old);
      const { changes, regressions } = compareShotDirection(prev, now);
      if (changes.length) changedShotIds.add(card.id);
      if (sameIntentMeaning(prev, now) && regressions.length) {
        warnings.push({
          level: 'warn',
          code: 'direction_emotion_regression',
          where: card.id,
          what: `direction_emotion_regression: ${card.id} changed direction while feel/info stayed unchanged (${regressions.join('; ')}). Verify emotional staging was not flattened while fixing continuity and re-run scene_camera_review.`,
        });
      }
    }
  }
  // Detect newly converged setups between adjacent shots (including across scene boundaries) with distinct viewer intent.
  for (let i = 1; i < orderedGenerated.length; i++) {
    const left = orderedGenerated[i - 1], right = orderedGenerated[i];
    if (!left.id || !right.id) continue;
    if (!changedShotIds.has(left.id) && !changedShotIds.has(right.id)) continue;
    const leftSnap = currentSnaps.get(left.id)!;
    const rightSnap = currentSnaps.get(right.id)!;
    if (!validIntentMeaning(leftSnap) || !validIntentMeaning(rightSnap)) continue;
    if (sameIntentMeaning(leftSnap, rightSnap)) continue;
    if (!sameCameraSetup(leftSnap, rightSnap)) continue;
    const rightScene = after.STRUCTURE?.scenes?.find(s => s.no === right.scene);
    if (hasIntentionalHoldMotif(right, rightScene)) continue;
    const oldLeft = priorCards.get(left.id), oldRight = priorCards.get(right.id);
    const wasSameBefore = Boolean(
      oldLeft && oldRight &&
      sameCameraSetup(
        effectiveShotDirection(oldScenes.get(oldLeft.scene ?? -1), oldLeft),
        effectiveShotDirection(oldScenes.get(oldRight.scene ?? -1), oldRight),
      ),
    );
    if (!wasSameBefore) {
      const crossScene = left.scene !== right.scene ? ` across scenes ${left.scene} -> ${right.scene}` : '';
      warnings.push({
        level: 'warn',
        code: 'camera_setup_copied',
        where: right.id,
        what: `camera_setup_copied: ${left.id} and ${right.id}${crossScene} have distinct feel/info but now share the exact same camera setup (${rightSnap.size}, ${rightSnap.angle}, ${rightSnap.cameraTechnique ?? 'static'}). Confirm continuity edits did not erase emotional staging.`,
      });
    }
  }
  return warnings;
}
