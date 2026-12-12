import { createHash } from 'node:crypto';
import * as nodeModule from 'node:module';
import { z } from 'zod';
import { shotCameraWorkSchema } from './msr-opening.js';
import type { Board, Finding, Scene, Shot } from './storyboard.js';

type Guide = NonNullable<NonNullable<Shot['visual']>['guideFrames']>[number];
type Issue = Finding & {momentId?:string};
type Time = {seconds:number|null; frames:number|null; fps:number; source:string; edited:number|null};
type Phase = {exchange:string; phase:string; beat:string; momentId:string; opening:string; required:boolean; image:string|null};
// The installed bundle reports a missing skills tree at the tool boundary, not while booting.
const reference = nodeModule.createRequire(import.meta.url);
export const shotComposition = () => reference('../../skills/storyboard/references/shot-moments.js') as {
  LIMIT:number;
  composed(board:unknown):boolean;
  timing(card:Shot,scene:Scene,language?:string):Time;
  sceneIssues(scene:Scene,cards:Shot[],language?:string,complete?:boolean):Issue[];
  keys(card:Shot):string[];
  sourceIds(card:Shot):string[];
  phases(scene:Scene,card:Shot):Phase[];
  guides(card:Shot):Guide[];
  sameCamera(left:Shot,right:Shot,scene:Scene):boolean;
  entersLater(card:Shot,id:string):boolean;
  performanceMoments(card:Shot):Shot['moments'];
  pictureClock(words:string):boolean;
};
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
export const momentIdsSchema = z.array(id).length(1);
export const momentSchema = z.object({
  id, beatKey:z.string().trim().min(1),
  atFrame:z.number().int().nonnegative().nullable().optional().describe('Optional Blender preview sample. Omit it for ordered descriptions. Never a model time constraint.'),
  visible:z.string().trim().min(1).describe('The visible state at this instant in English, in the same continuous view.'),
  pictureNeed:z.enum(['opening','required','optional','none']),
  caption:z.string().trim().min(1).optional().describe('Short local-language description below this reference, in performance order.'),
  referenceUse:z.enum(['composition','pose']).optional().describe('Use pose for a body state from another angle. Only a composition can establish framing.'),
  sourceShotId:z.string().regex(/^s\d{4,}$/).optional(), sourceMomentId:id.optional(),
}).strict();
export const momentsSchema = z.array(momentSchema).min(1);
export const boundaryBeforeSchema = z.object({
  kind:z.enum(['scene_start','setup_cut','time_cut','editorial_cut','duration_cut']),
  reason:z.string().trim().min(1),
}).strict();

export const guideHeading = 'Keep one uninterrupted shot. Follow these states in order without cuts: ';

/** A performance cue survives even when it uses no picture and the author supplies a separate action. */
export function orderedStates(card:Shot, labelFor?:(id:string)=>string|undefined) {
  return guideHeading + (card.moments ?? []).map((moment,i) => {
    const label = labelFor?.(moment.id);
    if (labelFor && !label && ['opening','required'].includes(moment.pictureNeed))
      throw new Error('moment_image_unbound: ' + card.id + '/' + moment.id);
    const role = label && moment.referenceUse === 'pose' ? ' (pose only, keep the opening camera and setting)' : '';
    return (i ? 'Then ' : 'Open on ') + (label ? label + role + ' ' : '') + moment.visible;
  }).join(' ');
}

export function checkOrderedStates(card:Shot, prompt:string) {
  const parts = prompt.split(guideHeading);
  if (parts.length !== 2)
    throw new Error('moment_prompt_stale: keep one ordered performance in the submitted prompt for ' + card.id);
  let rest = parts[1];
  for (const moment of card.moments ?? []) {
    const offset = rest.indexOf(moment.visible);
    if (offset < 0)
      throw new Error('moment_order: the video adapter lost or reordered ' + card.id + '/' + moment.id);
    rest = rest.slice(offset + moment.visible.length);
  }
}

function runIssues(scene:Scene,cards:Shot[],language?:string) {
  const issues = shotComposition().sceneIssues(scene,cards,language,true);
  const director = reference('../../skills/storyboard/references/scene-direction.js');
  for (const what of director.cameraPlanProblems(scene,cards,true) as string[]) {
    issues.push({level:'bad',code:what.split(':')[0],where:'scene ' + scene.no,what});
  }
  return issues;
}

export function checkShotRun(board: Board, sceneNo: number, shotId?:string) {
  const load = nodeModule.createRequire(import.meta.url);
  load('../../skills/storyboard/references/shot-video.js').assertVersion(board);
  if (!shotComposition().composed(board)) return;
  const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
  if (!scene) throw new Error('moment_missing: unknown scene ' + sceneNo);
  const cards = (board.SCENES ?? []).filter(c => c.scene === sceneNo);
  if (shotId && !cards.some(card=>card.id === shotId))
    throw new Error('scene_shot_required: choose a shot in scene ' + sceneNo);
  const issues = runIssues(scene,cards,(board.STORY as {language?:string}).language);
  const blocking = issues.find(row => row.level === 'bad' || row.code === 'shot_time_unknown' && (!shotId || row.where === shotId));
  if (blocking) throw new Error(blocking.what);
  const contract = load('../../skills/storyboard/references/structure-contract.js');
  for (const [index,card] of cards.entries()) {
    if (!card.moments || shotId && card.id !== shotId) continue;
    const problem = contract.shotBoundaryFinding(board,card,index) || contract.shotSpeakerFinding(board,card,index);
    if (problem) throw new Error(problem.what);
  }
}

/** Resolve the visible card and guide list before checking the proposal hash or saving a draft. */
export function withMomentGuides(card:Shot):Shot {
  if (!card.moments) return card;
  return {...card,visual:{...card.visual,guideFrames:shotComposition().guides(card)}};
}

export function compositionPreview(board: Board, boardSha256: string, sceneNo: number, draft?:Shot[]) {
  const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
  if (!scene) throw new Error('moment_missing: unknown scene ' + sceneNo);
  const language = (board.STORY as {language?:string})?.language;
  const stored = (board.SCENES ?? []).filter(c => c.scene === sceneNo && !['outro','broll'].includes(c.type));
  const cards = draft?.map(withMomentGuides) ?? stored;
  const current = shotComposition().composed(board);
  const issues = current || draft ? runIssues(scene,cards,language) : [];
  const contract = reference('../../skills/storyboard/references/structure-contract.js');
  const video = reference('../../skills/storyboard/references/shot-video.js');
  video.assertVersion(board);
  if (current) for (const [index,card] of cards.entries()) {
    if (!video.isGeneratedShot(scene,card)) continue;
    const boundary = contract.shotBoundaryFinding(board,card,index,!!draft);
    const speaker = contract.shotSpeakerFinding(board,card,index);
    if (boundary) issues.push(boundary);
    if (speaker) issues.push(speaker);
  }
  const findings = issues.map(row => ({code:row.code, message:row.what,
    scope:row.where === 'scene ' + sceneNo ? 'scene' : 'shot', shotId:row.where, momentId:row.momentId}));
  const groups = cards.map((card,index) => {
    const time = shotComposition().timing(card,scene,language);
    const sources = shotComposition().sourceIds(card);
    const sourceShotIds = sources.length ? sources : card.id ? [card.id] : [];
    const sourceCards = sourceShotIds.map(id => stored.find(s => s.id === id)).filter((s):s is Shot => !!s);
    const change = sources.length > 1 ? 'restage' : !card.id && !sourceCards.length ? 'create' : 'keep';
    if (draft && sourceCards.length > 1 && sourceCards.slice(1).some((s,i) => !shotComposition().sameCamera(sourceCards[i],s,scene))) {
      findings.push({code:'shot_path_discontinuous',shotId:card.id ?? 'new shot',momentId:undefined,
        message:'Restage these camera positions as one run before merging the shots.',scope:'join'});
    }
    if (!current && !draft && index && shotComposition().sameCamera(cards[index-1],card,scene)) {
      const left = shotComposition().timing(cards[index-1],scene,language);
      if (left.seconds && time.seconds && left.seconds + time.seconds <= 14)
        findings.push({code:'shot_merge_candidate',shotId:card.id!,momentId:undefined,scope:'join',
          message:'Review this join with ' + cards[index-1].id + '. Keep any intentional cut.'});
    }
    const poses = card.visual?.guideFrames?.filter(g => (g.required || g.cameraAnchor) && !g.triggers.includes('opening')).length ?? 0;
    return {sourceShotIds, momentIds:card.moments?.map(m => m.id) ?? ['opening'], seconds:time.seconds,
      timingSource:time.source, frames:time.frames, fps:time.fps, editSeconds:time.edited,
      requiredImages:1 + poses, change, boundaryBefore:card.boundaryBefore};
  });
  if (draft && current) {
    const kept = cards.map(c => c.id).filter(Boolean);
    if (stored.some((c,i) => c.id !== kept[i] || c.id !== cards[i]?.id) || new Set(kept).size !== kept.length)
      findings.push({code:'shot_composition_scope',scope:'scene',shotId:'scene ' + sceneNo,momentId:undefined,
        message:'A draft updates the existing shots in order. Use a reviewed restage for changed shot boundaries.'});
  }
  if (current || draft) for (const card of cards) {
    if (video.isGeneratedShot(scene,card) && !shotCameraWorkSchema.safeParse(card.shot?.cameraWork).success)
      findings.push({code:'shot_camera_required',scope:'shot',shotId:card.id ?? 'new shot',momentId:undefined,
        message:'Choose a held camera or a continuous move before confirming this run.'});
  }
  const status = issues.some(f => f.level === 'bad') || findings.some(f => f.code === 'shot_composition_scope') ? 'blocked' : !current || !groups.length ||
    findings.some(f => ['shot_time_unknown','shot_path_discontinuous','shot_camera_required'].includes(f.code ?? '')) ? 'needs_direction' : 'ready';
  const proposalId = status === 'ready' ? createHash('sha256').update(JSON.stringify(
    [2,boardSha256,sceneNo,groups,cards])).digest('hex') : null;
  return {status,proposalId,boardSha256,groups,findings};
}
