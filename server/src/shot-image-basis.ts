import { createHash } from 'node:crypto';
import {imageMarkBasis, isOpening, openingMark} from './shot-image-direction.js';
import {routingHash} from './routing-files.js';
import { shotComposition } from './shot-composition.js';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { Board, Scene, Shot } from './storyboard.js';
import { attributeWords, resolvedDirection } from './video-prompt.js';

const load = createRequire(import.meta.url);
export const productionEvents = (events: unknown): unknown =>
  load('../../skills/_shared/scene-acting.js').productionPerformance(events);


/** Cast members a shot also shows without a line or a video reference (visual.bystanders, shot_characters). */
export function bystandersOf(shot: Shot): string[] {
  const listed = (shot.visual as { bystanders?: unknown } | undefined)?.bystanders;
  return (Array.isArray(listed) ? listed : []).filter((id): id is string => typeof id === 'string' && !!id);
}

export function imageDirections(win: Board, shot: Shot) {
  const owner = win.STRUCTURE?.scenes.find(scene => scene.no === shot.scene);
  if (!owner) return undefined;
  const sceneCards = (win.SCENES ?? []).filter(card => card.scene === shot.scene);
  // A writer holds the card it is about to save, which is not the object in the board's list: find that one by id.
  const at = sceneCards.indexOf(shot);
  return resolvedDirection(owner, sceneCards).shots[at >= 0 ? at : sceneCards.findIndex(card => card.id !== undefined && card.id === shot.id)];
}
/** The scene's shared rules a picture of this shot reads, in words: the named rows, each once. */
export function sceneRuleWords(win: Board, shot: Shot, keys: string[]): string[] {
  const spatial = imageDirections(win, shot);
  return keys.flatMap(key => spatial?.[key] ? [attributeWords(key, spatial[key])] : []);
}
// Evidence of the inputs used, not a claim that a model obeyed them. Exclude generated bindings.
export function sceneImageDirection(win: Board, shot: Shot, frame: 'start' | 'end' = 'start'): string {
  const words = sceneRuleWords(win, shot, ['axis','continuity','continuityChange','lighting','shotLight','attention','depthPolicy','lensPolicy']);
  const scene = win.STRUCTURE?.scenes.find(scene => scene.no === shot.scene);
  const opening = frame === 'start' && pictureOpening(shot,scene);
  if (opening) words.push('Visible in this opening picture: ' + opening);
  // An action card's picture is its phase of the exchange: the start, the contact itself or its result.
  // These words also enter the image basis, so a picture made before its phase reads as stale.
  const phase = frame === 'start' && actionPhase(shot,scene);
  if (phase) words.push(load('../../skills/storyboard/references/action-exchanges.js').phaseWords(scene,phase.phase,'image'));
  return words.join(' ');
}
export function actionPhase(shot:Shot, scene?:Scene) {
  const {phaseOf} = load('../../skills/storyboard/references/action-exchanges.js') as {
    phaseOf(scene:Scene | undefined,shot:Shot):{exchange:string; phase:'start'|'change'|'reaction'; beat:string; opening:string} | undefined;
  };
  return phaseOf(scene,shot);
}
export function pictureOpening(shot:Shot, scene?:Scene) {
  const {boundPictureBeat} = load('../../skills/storyboard/references/structure-contract.js') as {
    boundPictureBeat(shot:Shot,scene?:Scene):{opening:string} | undefined;
  };
  return shot.moments?.[0]?.visible ?? boundPictureBeat(shot,scene)?.opening ?? '';
}

type GuideFrame = NonNullable<NonNullable<Shot['visual']>['guideFrames']>[number];

/** A camera mark need not stand for an acting moment. It still belongs to one setup. */
export function guideImageBasis(card:Shot,guide:GuideFrame,board?:Board,previousDepth=false) {
  const id = guide.momentIds?.[0];
  if (id) return momentImageBasis(card,id,board,previousDepth);
  return pictureBasis(card,guide,{id:guide.id,visible:guide.picture},board,previousDepth);
}

/** A reference is valid for this camera and this instant, independent of the guide's array index. */
export function momentImageBasis(card:Shot, momentId:string, board?:Board,previousDepth=false) {
  const moment = card.moments?.find(m => m.id === momentId);
  if (!moment) throw new Error('moment_missing: no moment ' + momentId + ' on ' + card.id);
  const guide = card.visual?.guideFrames?.find(row => row.momentIds?.includes(momentId));
  const {id,beatKey,visible,atFrame,referenceUse} = moment;
  return pictureBasis(card,guide,{id,beatKey,visible,atFrame,referenceUse},board,previousDepth);
}

function pictureBasis(card:Shot,guide:GuideFrame|undefined,state:Record<string,unknown>,board?:Board,previousDepth=false) {
  const {shot,visual} = card;
  if (guide && card.moments?.length) {
    const scene = board?.STRUCTURE?.scenes.find(row => row.no === card.scene);
    const language = (board?.STORY as {language?:string} | undefined)?.language;
    const plan = shotComposition();
    const {frames} = plan.timing(card,scene,language);
    const index = visual?.guideFrames?.indexOf(guide) ?? -1;
    const sample = plan.samplePositions(card,frames).get(index + 1);
    // The opening and landing already bind to the two endpoints.
    if (sample != null && sample > 0 && sample < 1) state.sample = sample;
  }
  const rack=shot?.techniques?.find(t=>t.id==='camera.rack-focus');
  return createHash('sha256').update(JSON.stringify({...state,
    ...(!previousDepth && guide?.cameraAnchor==='end' && !guide.imageDirection && rack?.to ? {landingFocus:rack.to} : {}),
    ...(guide?.imageDirection ? {mark:imageMarkBasis(card,guide),extras:visual?.extras,
    ...(!previousDepth && !rack && !isOpening(guide) && guide.imageDirection.focus && shot?.depth?.mode==='moderate' ? {depthMode:'moderate'} : {}),
    ...(isOpening(guide) ? {expression:visual?.expression,depth:shot?.depth,optics:visual?.camera,techniques:shot?.techniques} :
      guide?.cameraAnchor==='end' ? {landing:shot?.landing,techniques:shot?.techniques} : {})} : {}),
    camera:shot?.cameraWork, location:shot?.location, angle:shot?.angle, size:shot?.size, azimuth:shot?.coverage?.azimuth, viewDescription:shot?.coverage?.viewDescription,
    cast:load('../../skills/storyboard/references/structure-contract.js').castOf(card),
    bystanders:bystandersOf(card), background:visual?.locationId, props:visual?.props,
    anchor:guide?.cameraAnchor, subjects:guide?.visibleSubjects, hands:guide?.visibleHands,
    regions:guide?.visibleRegions, framing:guide?.framing})).digest('hex');
}

type Guide = {path:string;sha256:string};
type Preview = {
  start:Guide; middle:Guide; end:Guide; waypoints?:Record<number,Guide>;
  fingerprint:string; evidenceKey:string; layoutKey:string; sha256?:string;
  contact?:{portraitFit?:{actors:{id:string}[]}};
};
export function stagedPreview(card:Shot) {
  return card.visual?.stagingPreview as Preview | undefined;
}

export function stagedPictureKey(card:Shot, frame:string, guideFrame?:number) {
  if (!guideFrame) return frame;
  const mark=card.visual?.guideFrames?.[guideFrame-1];
  return isOpening(mark) ? 'start' : mark?.cameraAnchor==='end' ? 'end' : 'guide-'+guideFrame;
}

export function stagedGuide(preview:Preview, key:string) {
  return key==='start' ? preview.start : key==='end' ? preview.end : preview.waypoints?.[Number(key.slice(6))] ?? preview.start;
}

// Keep guide bytes separate from generated pixels. The reviewer attests to
// visual quality later, against the digest of the actual video input.
export function stagedPictureBasis(card:Shot, win:Board, key:string,previousDepth=false) {
  const row = key==='end' ? card.visual?.guideFrames?.find(g=>g.cameraAnchor==='end') :
    key.startsWith('guide-') ? card.visual?.guideFrames?.[Number(key.slice(6))-1] : undefined;
  const scene=win.STRUCTURE?.scenes.find(s=>s.no===card.scene);
  // A scene-level move (including micro.scale) can change the opening lens
  // even when every authored shot key and the saved guide remain unchanged.
  const basis=row ? guideImageBasis(card,row,win,previousDepth) : startImageBasis(card,win.FORMAT,sceneImageDirection(win,card));
  return routingHash({basis,format:win.FORMAT,scene:card.scene,beat:card.pictureBeat,
    direction:scene?.directionDefaults,location:scene?.locationId,
    framing:card.timeline?.framing,characters:card.visual?.characterInputs,
    selection:card.visual?.guideFrames?.map(g=>g.visibleSubjects)});
}

export function openingImageStale(win: Board, card: Shot, image: string) {
  const scene = win.STRUCTURE?.scenes.find(row => row.no === card.scene);
  const source = Object.values(card.pictureSources ?? {}).find(pin => pin.image === image);
  if (source && (source.opening !== pictureOpening(card,scene) ||
      source.basis && source.basis !== startImageBasis(card,win.FORMAT,sceneImageDirection(win,card)))) return true;
  return (card.visual?.frames as {start?:string} | undefined)?.start === image && imageFramingStatus(card,win).status === 'stale';
}

export function startImageBasis(shot: Shot, format: unknown, imageContextWords: string): string {
  const plan = shot.shot ?? {}, visual = (shot.visual ?? {}) as Record<string, unknown>;
  const start=openingMark(shot);
  // Only a new mark opts into instant-specific hashing. Existing boards already have intent keys.
  const owned=!!start?.imageDirection && !!shot.moments?.length;
  return createHash('sha256').update(JSON.stringify({ format,
    ...(start?.imageDirection ? {mark:imageMarkBasis(shot),cameraWork:plan.cameraWork,feel:plan.feel,info:plan.info} : {}), ...(imageContextWords ? {sceneStaging:imageContextWords} : {}), size: plan.size, arrangement: plan.arrangement, cutRole: plan.cutRole, angle: plan.angle, azimuth:plan.coverage?.azimuth, viewDescription:plan.coverage?.viewDescription,
    space: plan.space, composition: plan.composition, eyeline: plan.eyeline, depth: plan.depth,
    techniques: plan.techniques, render: plan.render, camera: visual.camera,
    cast: load('../../skills/storyboard/references/structure-contract.js').castOf(shot), location: visual.locationId, locationBinding: plan.location, props: visual.props,
    // Joined only when set, so a basis recorded before they existed still matches.
    ...(bystandersOf(shot).length ? { bystanders: bystandersOf(shot) } : {}), ...(visual.extras ? { extras: visual.extras } : {}),
    ...(owned ? {instant:shot.moments?.[0]?.visible,before:(plan.videoDesign as {before?:string}|undefined)?.before} : {action: visual.action, videoDesign: plan.videoDesign}),
    ...(visual.expression ? { expression: visual.expression } : {}),
    ...(owned ? {} : {
      performance: productionEvents(shot.performance),
      acting: shot.narration?.map(line => (line.acting as { visual?: unknown } | undefined)?.visual),
    }),
  })).digest('hex');
}
export function imageFramingStatus(shot: Shot, win: Board, boardDir?: string) {
  const visual = shot.visual as { frames?: { start?: string; startBasis?: string; startPromptSha256?: string }; bgPrompt?: string } | undefined;
  const frames = visual?.frames;
  const availability = !boardDir ? undefined : frames?.start && existsSync(resolve(boardDir, frames.start)) ? 'present' : 'missing';
  const promptHash = typeof visual?.bgPrompt === 'string' ? createHash('sha256').update(visual.bgPrompt).digest('hex') : null;
  const changed = !!frames?.startBasis && frames.startBasis !== startImageBasis(shot, win.FORMAT, sceneImageDirection(win, shot))
    || !!frames?.startPromptSha256 && frames.startPromptSha256 !== promptHash;
  return { id: shot.id, image: frames?.start, ...(availability ? { availability } : {}), status: changed ? 'stale' : !frames?.startBasis || !frames.startPromptSha256 ? 'unknown' : 'current',
    visualReview: 'not_reviewed', note: 'Current means saved staging and prompt inputs match, not that the image obeys them. Inspect the pixels before reuse.' };
}
