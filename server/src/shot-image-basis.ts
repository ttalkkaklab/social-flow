import { createHash } from 'node:crypto';
import {imageMarkBasis, isOpening, openingMark} from './shot-image-direction.js';
import {canonicalPath,routingHash,withinDirectory} from './routing-files.js';
import { shotComposition } from './shot-composition.js';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { Board, Scene, Shot } from './storyboard.js';
import { attributeWords, resolvedDirection } from './video-prompt.js';

const load = createRequire(import.meta.url);
const lightingContract = () => load('../../skills/storyboard/references/lighting-contract.js') as {
  resolveShotLighting(scene: unknown, cards: unknown[], shotId?: string): {
    structured: boolean; source: string; spec?: unknown; sceneSpec?: unknown;
  };
  guideLightingPhase(card: unknown, guide: unknown): 'start' | 'before' | 'after';
  physicalShotLighting(lighting: unknown): unknown;
  physicalSceneLightingSpec(spec: unknown): unknown;
};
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

function resolvedStructuredLightingForBasis(card: Shot, guide: GuideFrame | undefined, board?: Board) {
  const scene = board?.STRUCTURE?.scenes.find(row => row.no === card.scene);
  const cards = (board?.SCENES ?? []).filter(row => row.scene === card.scene);
  const resolved = lightingContract().resolveShotLighting(scene, cards.length ? cards : [card], card.id);
  if (!resolved.structured) return undefined;
  const phase = lightingContract().guideLightingPhase(card, guide);
  return { source: resolved.source, phase, spec: resolved.spec, sceneSpec: resolved.sceneSpec };
}

function pictureBasis(card:Shot,guide:GuideFrame|undefined,state:Record<string,unknown>,board?:Board,previousDepth=false,omitLighting=false) {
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
  const structuredLight = omitLighting ? undefined : resolvedStructuredLightingForBasis(card, guide, board);
  return createHash('sha256').update(JSON.stringify({...state,
    ...(!previousDepth && guide?.cameraAnchor==='end' && !guide.imageDirection && rack?.to ? {landingFocus:rack.to} : {}),
    ...(guide?.imageDirection ? {mark:imageMarkBasis(card,guide),extras:visual?.extras,
    ...(!previousDepth && !rack && !isOpening(guide) && guide.imageDirection.focus && shot?.depth?.mode==='moderate' ? {depthMode:'moderate'} : {}),
    ...(isOpening(guide) ? {expression:visual?.expression,depth:shot?.depth,optics:visual?.camera,techniques:shot?.techniques} :
      guide?.cameraAnchor==='end' ? {landing:shot?.landing,techniques:shot?.techniques} : {})} : {}),
    ...(!omitLighting && shot?.light ? {light:shot.light} : {}),
    ...(structuredLight ? {structuredLighting: structuredLight} : {}),
    ...(shot?.framing ? {shotFraming:shot.framing} : {}),
    camera:shot?.cameraWork, location:shot?.location, angle:shot?.angle,
    ...(visual?.camera && (visual.camera as {rollDeg?:unknown}).rollDeg !== undefined ? {rollDeg:(visual.camera as {rollDeg?:unknown}).rollDeg} : {}),
    size:shot?.size, azimuth:shot?.coverage?.azimuth, viewDescription:shot?.coverage?.viewDescription,
    cast:load('../../skills/storyboard/references/structure-contract.js').castOf(card),
    bystanders:bystandersOf(card), background:visual?.locationId, props:visual?.props,
    anchor:guide?.cameraAnchor, subjects:guide?.visibleSubjects, hands:guide?.visibleHands,
    regions:guide?.visibleRegions, framing:guide?.framing})).digest('hex');
}

type Guide = {path:string;sha256:string};
type Preview = {
  start:Guide; middle:Guide; end:Guide; waypoints?:Record<number,Guide>;
  lightStudy?:{start?:Guide; end?:Guide; fingerprint?:string; report?:string};
  fingerprint:string; evidenceKey:string; layoutKey:string; sha256?:string;
  contact?:{portraitFit?:{actors:{id:string}[]}};
};
export function stagedPreview(card:Shot) {
  return card.visual?.stagingPreview as Preview | undefined;
}

// The renderer keeps one directory per shot and revision. Its measurement survives
// a script that removes both the board's contact sheet and the shot's preview.
export function needsScenePreviz(win:Board, card:Shot, dir:string, includeUnbound=true):boolean {
  const location = card.shot?.location as {manifest?:string;id?:string} | undefined;
  if (location?.manifest || card.visual?.requiresStaging || (card.visual?.locationFrame as {manifest?:string})?.manifest) return true;
  if (!load('../../skills/storyboard/references/sheet-previz.js').needsStaging(card)) return false;
  const sites=load('../../skills/storyboard/references/location-assets.js');
  if ((includeUnbound && sites.physical(win,card)) || sites.hasStudyCandidate(win,card,dir)) return true;
  const doc=win.SB_DOC as {locations?:{id:string;manifest?:string}[]} | undefined;
  const id=location?.id ?? card.visual?.locationId ?? card.locationId ?? win.STRUCTURE?.scenes.find(s=>s.no===card.scene)?.locationId;
  if (id && doc?.locations?.some(row=>row.id===id && row.manifest)) return true;
  const folder=resolve(dir,'locations');
  return !!card.id && existsSync(folder) && readdirSync(folder).some(name=>
    name.startsWith(card.id+'-stage-') && existsSync(resolve(folder,name,'staging.json')));
}

export function requiresStagedPicture(win:Board,card:Shot,dir:string,includeUnbound=true):boolean {
  return !!((card.shot?.location as {staging?:unknown})?.staging || stagedPreview(card) ||
    card.visual?.stagedPictures || needsScenePreviz(win,card,dir,includeUnbound));
}

export function stagedPictureKey(card:Shot, frame:string, guideFrame?:number) {
  if (!guideFrame) return frame;
  const mark=card.visual?.guideFrames?.[guideFrame-1];
  if (!mark) throw Error('shot_image_guide_missing: select an authored mark on '+card.id);
  return isOpening(mark) ? 'start' : mark?.cameraAnchor==='end' ? 'end' : 'guide-'+guideFrame;
}

/** A path can move from an opening to a landing without changing its filename. */
export function pictureSlots(win:Board, card:Shot, includeScene=true) {
  const slots:{key:string;file:string;sceneFrame:boolean}[]=[];
  const add=(key:string,file:unknown,sceneFrame=false)=>{
    if(typeof file==='string' && file) slots.push({key,file,sceneFrame});
  };
  const frames=card.visual?.frames as {start?:string;end?:string}|undefined;
  add('start',card.referenceImage);
  add('start',card.visual?.bg);
  add('start',frames?.start);
  add('end',frames?.end);
  card.visual?.guideFrames?.forEach((g,i)=>add(stagedPictureKey(card,'start',i+1),g.path));
  const scene=win.STRUCTURE?.scenes.find(s=>s.no===card.scene);
  if (includeScene && scene) {
    const members=win.SCENES?.filter(s=>s.scene===card.scene && !['broll','outro'].includes(s.type)) ?? [];
    const index=members.indexOf(card);
    if(index>=0) {
      const part=scene.parts?.find(p=>p.from===card.id);
      if(!index) add('start',scene.frames?.start,true);
      add('start',part?.frames?.start,true);
      if(index===members.length-1 || scene.parts?.some(p=>p.from===members[index+1]?.id)) {
        const last=members.slice(0,index+1).reverse().find(s=>scene.parts?.some(p=>p.from===s.id));
        add('end',last ? scene.parts?.find(p=>p.from===last.id)?.frames?.end : scene.frames?.end,true);
      }
    }
  }
  return slots;
}

export function stagedGuide(preview:Preview, key:string) {
  return key==='start' ? preview.start : key==='end' ? preview.end : preview.waypoints?.[Number(key.slice(6))];
}

/** All preview/proxy SHA-256 digests that must never be adopted as finished production media. */
export function previewProxyDigests(preview?: Preview): string[] {
  if (!preview) return [];
  return [
    preview.start, preview.middle, preview.end,
    ...Object.values(preview.waypoints ?? {}),
    preview.lightStudy?.start, preview.lightStudy?.end,
  ].map(g => g?.sha256).filter((s): s is string => typeof s === 'string' && !!s);
}

/** Why a finished picture no longer answers for its slot, or nothing when it does. */
export function stagedPictureGap(win:Board,card:Shot,key:string,imageSha256:string,
                                 guideDigest:(path:string)=>string,previousDepth=false,relight=false):string|undefined {
  const pins=card.visual?.stagedPictures as Record<string,{shotId:string;guide:string;fingerprint:string;image:string;basis:string;nonLightingBasis?:string}>|undefined;
  const preview=stagedPreview(card), pin=pins?.[key], guide=preview && stagedGuide(preview,key);
  if (!preview || !guide) return 'the slot has no current Blender guide';
  if (!pin || pin.shotId!==card.id) return 'shot_image never adopted it into this slot';
  if (pin.fingerprint!==preview.fingerprint) return 'the staging changed after adoption';
  if (pin.guide!==guide.sha256) return 'its Blender guide changed after adoption';
  if (pin.image!==imageSha256) return 'the file is not the picture that was adopted';
  if (guideDigest(guide.path)!==pin.guide) return 'its Blender guide file changed after adoption';
  if (pin.basis!==stagedPictureBasis(card,win,key,previousDepth)) {
    const canRelight = relight && Boolean(pin.nonLightingBasis) &&
      pin.nonLightingBasis === stagedPictureBasisWithoutLighting(card, win, key, previousDepth);
    if (!canRelight) return 'the direction, cast or place it was drawn for changed';
  }
  if (previewProxyDigests(preview).includes(imageSha256))
    return 'it is a Blender guide, not a finished picture';
}
export const matchesStagedPicture = (...args:Parameters<typeof stagedPictureGap>) => !stagedPictureGap(...args);

/** Check the bytes now on disk for one picture slot. The board names the file, so read only a regular file inside its folder. */
export function savedPictureGap(win:Board,card:Shot,key:string,file:string,dir:string):string|undefined {
  const digest=(name:string)=>{
    const path=resolve(dir,name);
    if (!existsSync(path) || !withinDirectory(canonicalPath(dir),canonicalPath(path)) || !statSync(path).isFile()) return '';
    return createHash('sha256').update(readFileSync(path)).digest('hex');
  };
  const image=digest(file);
  return image ? stagedPictureGap(win,card,key,image,digest) : 'the file is missing or outside the storyboard folder';
}
export const pinnedPicture = (win:Board,card:Shot,key:string,dir:string) =>
  pictureSlots(win,card).some(slot=>slot.key===key && !savedPictureGap(win,card,key,slot.file,dir));

// Keep guide bytes separate from generated pixels. The reviewer attests to
// visual quality later, against the digest of the actual video input.
function stripLightingDirection(defaults: unknown) {
  if (!defaults || typeof defaults !== 'object') return defaults;
  const { lighting: _l, lightingSpec: _ls, ...rest } = defaults as Record<string, unknown>;
  return rest;
}

export function stagedPictureBasisWithoutLighting(card:Shot, win:Board, key:string, previousDepth=false) {
  const row = key==='end' ? card.visual?.guideFrames?.find(g=>g.cameraAnchor==='end') :
    key.startsWith('guide-') ? card.visual?.guideFrames?.[Number(key.slice(6))-1] : undefined;
  const scene=win.STRUCTURE?.scenes.find(s=>s.no===card.scene);
  const nonLightSceneWords = sceneRuleWords(win, card, ['axis','continuity','continuityChange','attention','depthPolicy','lensPolicy']).join(' ');
  const basis = row
    ? pictureBasis(card, row, row.momentIds?.[0]
        ? (() => { const m = card.moments?.find(x => x.id === row.momentIds![0]); return m ? { id: m.id, beatKey: m.beatKey, visible: m.visible, atFrame: m.atFrame, referenceUse: m.referenceUse } : { id: row.id, visible: row.picture }; })()
        : { id: row.id, visible: row.picture }, win, previousDepth, true)
    : startImageBasis(card, win.FORMAT, nonLightSceneWords, undefined, true);
  return routingHash({basis,format:win.FORMAT,scene:card.scene,beat:card.pictureBeat,
    direction:stripLightingDirection(scene?.directionDefaults),location:scene?.locationId,
    framing:card.timeline?.framing,characters:card.visual?.characterInputs,
    selection:card.visual?.guideFrames?.map(g=>g.visibleSubjects)});
}

export function stagedPictureBasis(card:Shot, win:Board, key:string,previousDepth=false) {
  const row = key==='end' ? card.visual?.guideFrames?.find(g=>g.cameraAnchor==='end') :
    key.startsWith('guide-') ? card.visual?.guideFrames?.[Number(key.slice(6))-1] : undefined;
  const scene=win.STRUCTURE?.scenes.find(s=>s.no===card.scene);
  // A scene-level move (including micro.scale) can change the opening lens
  // even when every authored shot key and the saved guide remain unchanged.
  const basis=row ? guideImageBasis(card,row,win,previousDepth) : startImageBasis(card,win.FORMAT,sceneImageDirection(win,card),win);
  const dir = scene?.directionDefaults as Record<string, unknown> | undefined;
  const cleanedDefaults = dir?.lightingSpec
    ? { ...dir, lightingSpec: lightingContract().physicalSceneLightingSpec(dir.lightingSpec) }
    : dir;
  return routingHash({basis,format:win.FORMAT,scene:card.scene,beat:card.pictureBeat,
    direction:cleanedDefaults,location:scene?.locationId,
    framing:card.timeline?.framing,characters:card.visual?.characterInputs,
    selection:card.visual?.guideFrames?.map(g=>g.visibleSubjects)});
}

export function openingImageStale(win: Board, card: Shot, image: string) {
  const scene = win.STRUCTURE?.scenes.find(row => row.no === card.scene);
  const source = Object.values(card.pictureSources ?? {}).find(pin => pin.image === image);
  if (source && (source.opening !== pictureOpening(card,scene) ||
      source.basis && source.basis !== startImageBasis(card,win.FORMAT,sceneImageDirection(win,card),win))) return true;
  return (card.visual?.frames as {start?:string} | undefined)?.start === image && imageFramingStatus(card,win).status === 'stale';
}

export function startImageBasis(shot: Shot, format: unknown, imageContextWords: string, board?: Board, omitLighting = false): string {
  const plan = shot.shot ?? {}, visual = (shot.visual ?? {}) as Record<string, unknown>;
  const start=openingMark(shot);
  // Only a new mark opts into instant-specific hashing. Existing boards already have intent keys.
  const owned=!!start?.imageDirection && !!shot.moments?.length;
  const structuredLight = omitLighting ? undefined : (
    board ? resolvedStructuredLightingForBasis(shot, start, board)
      : plan.lighting ? { source: 'shot', phase: lightingContract().guideLightingPhase(shot, start), spec: lightingContract().physicalShotLighting(plan.lighting) }
      : undefined
  );
  return createHash('sha256').update(JSON.stringify({ format,
    ...(start?.imageDirection ? {mark:imageMarkBasis(shot),cameraWork:plan.cameraWork,feel:plan.feel,info:plan.info} : {}), ...(imageContextWords ? {sceneStaging:imageContextWords} : {}), size: plan.size, arrangement: plan.arrangement, cutRole: plan.cutRole, angle: plan.angle, azimuth:plan.coverage?.azimuth, viewDescription:plan.coverage?.viewDescription,
    ...(!omitLighting && plan.light ? {light:plan.light} : {}),
    ...(structuredLight ? {structuredLighting: structuredLight} : {}),
    ...(plan.framing ? {shotFraming:plan.framing} : {}),
    space: omitLighting && plan.space && typeof plan.space === 'object' ? (({ light: _l, ...s }) => s)(plan.space as Record<string, unknown>) : plan.space,
    composition: plan.composition, eyeline: plan.eyeline, depth: plan.depth,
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
  const changed = !!frames?.startBasis && frames.startBasis !== startImageBasis(shot, win.FORMAT, sceneImageDirection(win, shot), win)
    || !!frames?.startPromptSha256 && frames.startPromptSha256 !== promptHash;
  return { id: shot.id, image: frames?.start, ...(availability ? { availability } : {}), status: changed ? 'stale' : !frames?.startBasis || !frames.startPromptSha256 ? 'unknown' : 'current',
    visualReview: 'not_reviewed', note: 'Current means saved staging and prompt inputs match, not that the image obeys them. Inspect the pixels before reuse.' };
}
