import { joinReview, type JoinContext } from './timing-check.js';
import {requiredRead} from './frame-evidence.js';
import { actionSlice } from './action-spec.js';
import {cropScale, isComposition} from './shot-size.js';
import {intentKey,intentMessage} from './viewer-intent.js';
import { buildBoardDirectingContext, buildSequenceDirectingContext, sceneShotKeys } from './directing-context.js';
import { resolveSequenceDirecting } from './directing-resolver.js';
import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import * as nodeModule from 'node:module';
import { z } from 'zod';
import { checkSpeechInstructions, nonEnglishOutsideQuotes } from './prompt-language.js';
import { attributeWords, cameraDrift, driftClause, landingExclusion, protectedCameraDraft, rackTiming, resolvedDirection, sceneShotNotes, shotVisualParts } from './video-prompt.js';
import { promptSpans } from './scene-prompt.js';
import { shotCameraWorkSchema } from './msr-opening.js';
import type { Board, Finding, Scene, Shot } from './storyboard.js';

type Guide = NonNullable<NonNullable<Shot['visual']>['guideFrames']>[number];
type Issue = Finding & {momentId?:string; mergePlan?:{
  sourceShotIds:string[]; provisional?:boolean; estimatedSeconds:number; maxSeconds:number;
  pictures:{shotId:string; momentId:string; beatKey:string; role:'opening'|'guide'}[];
}};
type Time = {seconds:number|null; frames:number|null; fps:number; source:string; edited:number|null};
type Phase = {exchange:string; phase:string; beat:string; momentId:string; opening:string; required:boolean; image:string|null};
type ResolvedActionGuides = {
  indices:number[]; indexSet:Set<number>; momentIds:Set<string>;
  entries:{token:string; index:number; row:Guide; path?:string}[];
};
// The installed bundle reports a missing skills tree at the tool boundary, not while booting.
const reference = nodeModule.createRequire(import.meta.url);
export const shotComposition = () => reference('../../skills/storyboard/references/shot-moments.js') as {
  LIMIT:number;
  composed(board:unknown):boolean;
  timing(card:Shot,scene?:Scene,language?:string):Time;
  reviewTiming(card:Shot,scene?:Scene,language?:string):Time & {error?:string};
  samplePositions(card:Shot,frames:number|null):Map<number,number>;
  sceneIssues(scene:Scene,cards:Shot[],language?:string,complete?:boolean,timings?:RouteTimings,joinContext?:JoinContext):Issue[];
  keys(card:Shot):string[];
  sourceIds(card:Shot):string[];
  phases(scene:Scene,card:Shot):Phase[];
  guides(card:Shot):Guide[];
  requiredGuideIndices(card:Shot):number[];
  resolveActionGuides(card:Shot,requested?:readonly string[] | null):ResolvedActionGuides | null;
  sameCamera(left:Shot,right:Shot,scene:Scene):boolean;
  entersLater(card:Shot,id:string):boolean;
  guideShowsActor(frame:Pick<Guide,'visibleSubjects'>,id:string):boolean;
  performanceMoments(card:Shot):Shot['moments'];
  protectsVisualJoin(left:Shot,right:Shot):boolean;
  joinAssessment(cards:Shot[],timings?:RouteTimings,joinContext?:JoinContext):{limit:number;provisional:boolean};
  supplied(card:Shot):boolean;
  pictureClock(words:string):boolean;
  timedPictureDirection(words:string):boolean;
};
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
export const momentIdsSchema = z.array(id).length(1);
const frameSize = z.enum(['els','ls','ws','fs','mfs','ms','mcu','cu','choker','ecu']);
const frameWords = {els:'extreme long shot',ls:'long shot',ws:'wide shot',fs:'full shot',mfs:'medium full shot',
  ms:'medium shot',mcu:'medium close-up',cu:'close-up',choker:'tight close-up',ecu:'extreme close-up'};

const pictureWords = z.string().trim().min(1).refine(words=>!nonEnglishOutsideQuotes(words),'Use English picture direction.');
export const landingSchema = z.object({
  subject:pictureWords.describe('The person, detail or space the audience sees at the end.'),
  crop:pictureWords.describe('Final shot size or visible bounds, including context that must stay in frame.'),
}).strict();

// Playback evidence belongs to one selected clip. Keep it off the performance and prompt clocks.
export const observedReadsSchema = z.object({
  mediaSha256:z.string().regex(/^[a-f0-9]{64}$/),
  windows:z.array(z.object({
    momentId:id, start:z.number().finite().nonnegative(), end:z.number().finite().positive(),
    observedFocus:z.array(z.object({
      subject:z.string().trim().min(1), sharpness:z.enum(['sharp','soft','unverified']),
    }).strict()).min(1).optional().describe('Inspect each required detail during playback. Use the exact target name from the guide or shot.'),
    observedSize:frameSize.optional().describe('Actual crop in the selected clip during this interval. Report drift from the planned camera size.'),
  }).strict().refine(w=>w.end>w.start,'Use a positive interval on the untrimmed source.')).min(1),
}).strict().describe('Observed readable intervals in seconds on the selected single-shot file, bound to its SHA-256. Recheck after replacing the take.');

export function selectedSourceMatches(directory:string, card:Shot, expected:string) {
  try {
    const root = realpathSync(directory);
    const manifest = realpathSync(join(root,'selected-part-videos.json'));
    if (!manifest.startsWith(root+sep)) return false;
    const part = JSON.parse(readFileSync(manifest,'utf8')).parts[card.scene+'-'+card.id];
    if (part.status !== 'selected' || part.shotIds?.length !== 1 || part.shotIds[0] !== card.id) return false;
    if (part.selection==='edit' || part.finalEdit) return false;
    const source = part;
    if (source.sha256 !== expected || !source.clip) return false;
    const file = realpathSync(join(root,source.clip));
    if (!file.startsWith(root+sep) || !statSync(file).isFile()) return false;
    const digest = createHash('sha256'), buffer = Buffer.allocUnsafe(256*1024);
    const fd = openSync(file,'r');
    try {
      let bytes;
      while ((bytes = readSync(fd,buffer,0,buffer.length,null))) digest.update(buffer.subarray(0,bytes));
      return digest.digest('hex') === expected;
    } finally { closeSync(fd); }
  } catch { return false; }
}

export function landingIssues(card:Shot):Issue[] {
  const work = card.shot?.cameraWork;
  if (!work || !('end' in work) || !work.end) return [];
  const end = work.end;
  const pictures = [card.shot?.landing?.subject,
    ...(card.visual?.guideFrames ?? []).filter(g=>g.cameraAnchor==='end').map(g=>g.picture)];
  if (!pictures.some(picture=>picture && landingExclusion(end,picture,true))) return [];
  const where = card.id ?? 'new shot';
  return [{level:card.shot?.landing ? 'bad' : 'warn',code:'shot_landing_conflict',where,
    what:'shot_landing_conflict: '+where+' excludes a subject shown in the final composition. Reconcile cameraWork.end and the final picture.'}];
}

type ReadNote = z.infer<typeof observedReadsSchema> & {basis:string;focusSet?:string};
export const playbackNotes = () => reference('../../skills/storyboard/references/observed-reads.js') as {
  receipt(directory:string,sceneNo:number):{file:string;hash:string|null;shots:Record<string,ReadNote>;invalid?:boolean};
  focusSet(board:Board,card:Shot):string|undefined;
  basis(card:Shot,windows?:ReadNote['windows']):string;
  intervals(card:unknown,note:ReadNote|undefined,sha256:string):ReadNote['windows']|undefined;
  lost(card:Shot,windows:ReadNote['windows']):ReadNote['windows'];
};
export function observedReadIssues(directory:string|undefined, card:Shot, read:ReadNote|undefined, planned:Issue[],board:Board):Issue[] {
  if (!directory || !read) return [];
  const where = card.id ?? 'new shot';
  const windows = playbackNotes().intervals(card,read,read.mediaSha256);
  if (!windows || !selectedSourceMatches(directory,card,read.mediaSha256))
    return [{level:'warn',code:'observed_read_stale',where,what:'observed_read_stale: '+where+' recheck the selected clip, visible cue and current hash.'}];
  // A readable interval from this exact take supersedes its rehearsal timing for trim review.
  for (const issue of planned) {
    if (issue.where===where && issue.code==='moment_read_trim' && windows.some(w=>w.momentId===issue.momentId))
      issue.level='warn';
  }
  const drift:Issue[] = [];
  const staleSet = windows.some(w=>w.observedFocus) && read.focusSet!==playbackNotes().focusSet(board,card);
  if (staleSet) drift.push({level:'warn',code:'observed_focus_stale',where,
    what:'observed_focus_stale: '+where+' recheck the selected take against the new camera or focus marks.'});
  const rack = card.shot?.techniques?.find(t=>t.id==='camera.rack-focus');
  const timing = rack && rackTiming(card);
  for (const {momentId,observedSize,observedFocus} of windows) {
    const momentIndex = card.moments?.findIndex(m=>m.id===momentId) ?? -1;
    const moment = card.moments?.[momentIndex];
    const guide = card.visual?.guideFrames?.find(g=>isComposition(card,g) && g.momentIds?.includes(momentId));
    const depth = card.shot?.depth;
    const first = moment===card.moments?.[0], last = moment===card.moments?.at(-1);
    const anchor = card.visual?.guideFrames?.find(g=>isComposition(card,g) &&
      (first ? g.cameraAnchor==='start' || g.triggers?.includes('opening') : last && g.cameraAnchor==='end'));
    const specified = guide?.imageDirection?.focus ?? anchor?.imageDirection?.focus;
    const receiving = rack && timing && !first && (last || guide?.cameraAnchor==='end' ||
      timing.index>0 && momentIndex>=timing.index);
    const target = specified ?? (rack ? (receiving ? rack.to : rack.from) : depth?.planes ?? depth?.focus);
    const names = (Array.isArray(target) ? target : [target]).filter((name):name is string=>typeof name==='string');
    const ids = rack ? [receiving ? rack.toId : rack.fromId] :
      depth?.planes && Array.isArray(depth.planeIds) ? depth.planeIds : [depth?.focusId];
    const observations = staleSet ? undefined : observedFocus;
    for (const focus of observations ?? []) if (focus.sharpness!=='sharp') {
      const code='observed_focus_'+focus.sharpness;
      drift.push({level:'warn',code,where,momentId,
        what:code+': '+where+'/'+momentId+' '+focus.subject+' is '+focus.sharpness+' in the selected take.'});
    }
    const missing = names.filter((name,index)=>!observations?.some(f=>f.subject===name ||
      (specified===undefined && f.subject===ids[index])));
    if (missing.length) drift.push({level:'warn',code:'observed_focus_unverified',where,momentId,
      what:'observed_focus_unverified: '+where+'/'+momentId+' verify '+missing.join(', ')+' during playback.'});
    if (!observedSize) continue;
    const expected = moment?.cameraSize ?? guide?.framing?.size ??
      (moment===card.moments?.[0] ? card.shot?.size : moment===card.moments?.at(-1) ? cropScale(card.shot?.landing?.crop) : undefined);
    if (expected && expected!==observedSize && !(['ls','ws'].includes(expected) && ['ls','ws'].includes(observedSize)))
      drift.push({level:'warn',code:'observed_size_drift',where,momentId,
        what:`observed_size_drift: ${where}/${momentId} was planned as ${expected} and plays as ${observedSize}. Check the cue and both edited joins before keeping the take.`});
  }
  return [...drift,...playbackNotes().lost(card,windows).map(({momentId,start,end})=>({
    level:'bad' as const,code:'observed_read_trim',where,momentId,
    what:'observed_read_trim: '+where+' needs '+momentId+' from '+start+'s to '+end+'s in the selected clip. Check the cut and the next shot.'
  }))];
}
export const momentSchema = z.object({
  id, beatKey:z.string().trim().min(1),
  atFrame:z.number().int().nonnegative().nullable().optional().describe('Optional Blender preview sample. Omit it for ordered descriptions. Never a model time constraint.'),
  actionCue:z.object({
    response:z.string().trim().min(1).optional().describe('Visible response while this event unfolds, including who notices the change.'),
    consequence:z.string().trim().min(1).optional().describe('Observable change that persists into the next event or the closing view.'),
  }).strict().optional().describe('For directed action, keep the cause in visible and its response and lasting result here. Omit per-action timestamps; reflect speed in the shot duration.'),
  visible:z.string().trim().min(1).describe('The visible action or physical rebound chain at this beat in English, in the same continuous view (for physical action, write concrete limb, footwork, weapon-rebound and follow-through mechanics connecting straight into the next beat rather than a static frozen pose).'),
  pictureNeed:z.enum(['opening','required','optional','none']),
  cameraSize:frameSize.optional().describe('Planned crop at this moment in the continuous take, especially during travel when a picture only supplies a pose. Must agree with any composition guide, opening or landing.'),
  caption:z.string().trim().min(1).optional().describe('Short local-language description below this reference, in performance order.'),
  requiresRead:z.boolean().optional().describe('Mark a decisive number, reveal or reaction whose readable interval must survive editing. Supply readWindow with it.'),
  readWindow:z.object({
    start:z.number().finite().nonnegative(),end:z.number().finite().positive()
  }).strict().refine(w=>w.end>w.start,'End the visible interval after its start.')
    .optional().describe('Seconds in the untrimmed shot during which the audience must see this evidence. Editorial review only. Concurrent evidence may overlap.'),
  referenceUse:z.enum(['composition','pose']).optional().describe('Use pose for a body state from another angle. Only a composition can establish framing.'),
  sourceShotId:z.string().regex(/^s\d{4,}$/).optional(), sourceMomentId:id.optional(),
}).strict();
export const momentsSchema = z.array(momentSchema).min(1);
export const boundaryBeforeSchema = z.object({
  kind:z.enum(['scene_start','setup_cut','time_cut','editorial_cut','duration_cut']),
  keepCutReason:z.string().trim().min(1).optional().describe('For a short continuous exchange, name the change a shared view would hide, make illegible or leave smaller than a competing face or action, or the production limit that requires this cut.'),
  reason:z.string().trim().min(1),
}).strict();

export const guideHeading = 'Keep one uninterrupted shot. Follow these states in order without cuts: ';

export function guideLayouts(card:Shot) {
  const {screenLayouts} = reference('../../skills/storyboard/references/screen-layout.js') as {screenLayouts(c:Shot):string[]};
  // An optional guide without a recorded picture has no verified sampling
  // time at submission. Its authored action still travels in orderedStates.
  return screenLayouts(card).slice(1).map((layout,i) => {
    const row = card.visual?.guideFrames?.[i];
    const moment = card.moments?.find(m => row?.momentIds?.includes(m.id));
    // Preserve blocking, but a prior camera cannot describe the new face orientation.
    if (card.shot?.coverage?.viewDescription && layout)
      layout=layout.replace(/, (?:turned toward camera|in profile|turned away from camera) facing (left|right)/g,', facing $1');
    return moment?.pictureNeed === 'optional' && !row?.path && !row?.cameraAnchor ? '' : layout;
  });
}

function momentLayouts(card:Shot) {
  const layouts = guideLayouts(card);
  return new Map((card.visual?.guideFrames ?? []).flatMap((g,i) =>
    layouts[i] && g.momentIds?.length ? [[g.momentIds[0], layouts[i]] as const] : []));
}

type Moment = NonNullable<Shot['moments']>[number];

function performanceText(moment:Moment, layout?:string) {
  const parts = [moment.visible];
  if (moment.cameraSize) parts.push('Keep the continuous view in ' + frameWords[moment.cameraSize] + ' framing at this instant.');
  if (layout) parts.push(layout);
  for (const cue of [moment.actionCue?.response,moment.actionCue?.consequence])
    if (cue && !parts.includes(cue)) parts.push(cue);
  return parts.join(' ');
}

// Only replay a timestamp when matching a previously submitted Flow request.
function onset(moment:Moment) {
  const at = (moment.actionCue as {atSeconds?:number}|undefined)?.atSeconds;
  return at == null ? '' : 'Action at about ' + at + 's.\n';
}

// An incomplete phrase inside another sentence does not establish the requested action.
function containsDirection(words:string, cue:string) {
  const target=cue.trim().replace(/\s+/g,' ');
  if (!target) return false;
  let at=words.indexOf(target);
  while (at>=0) {
    const before=words[at-1], after=words[at+target.length];
    if ((!before || !/[\p{L}\p{N}_]/u.test(before)) &&
        (!after || /[.!?。！？]$/u.test(target) || /^[.!?。！？]/u.test(after))) return true;
    at=words.indexOf(target,at+1);
  }
  return false;
}

// Only inspect author prose. A script line, sign or camera annotation is not another timeline.
export function actionDraftIssue(card:Shot, scene:Scene, draft:string) {
  const moments=card.moments;
  if (!moments?.length) return;
  const structured=moments.some(m=>m.actionCue);
  const d=scene.videoDirection;
  if (!structured && !d?.stagedAction && !d?.actionPace && d?.actionKind!=='directed') return;
  const script=(card.narration ?? []).map(line=>line.tts ?? '');
  const prose=promptSpans(draft,script).map(p=>p.quoted?' ':p.text).join('')
    .replace(/^\s*\[Storyboard camera\].*\[\/Storyboard camera\]\s*$/gm,'').split(guideHeading)[0];
  const ranges=prose.match(/(?:^|[.!?]\s+)[ \t]*(?:at )?[[(]?(?:\d+(?:\.\d+)?s?\s*[-–—]\s*\d+(?:\.\d+)?\s*(?:s|sec|seconds?)\b|\d+:\d\d\s*[-–—]\s*\d+:\d\d)(?:[\])]\s*|\s*[:,–—-])/gim);
  if (ranges && ranges.length>1)
    return 'action_timeline_conflict: ' + card.id + ' has a second timeline. Put action timing in moments[].actionCue and keep only camera, style, sound and dialogue in the draft.';
  if (!structured) return;
  const normalized=prose.replace(/\s+/g,' ').trim();
  for (const m of moments) {
    for (const cue of [m.visible,m.actionCue?.response,m.actionCue?.consequence]) {
      if (cue && containsDirection(normalized,cue))
        return 'action_repeated: ' + card.id + '/' + m.id + ' already supplies this direction. Remove the repeated sentence from the draft.';
    }
  }
}

/** A performance cue survives even when it uses no picture and the author supplies a separate action. */
export function orderedStates(card:Shot, labelFor?:(id:string)=>string|undefined, localPoses:boolean | ReadonlySet<string>=false, tempoHints=false,
    beforeMoment?:ReadonlyMap<string,string>) {
  const layouts = momentLayouts(card);
  return guideHeading + (card.moments ?? []).map((moment,i) => {
    const label = labelFor?.(moment.id);
    const mustBind = typeof localPoses !== 'boolean'
      ? moment.pictureNeed==='opening' || localPoses.has(moment.id)
      : moment.pictureNeed==='opening' || moment.pictureNeed==='required' && !localPoses;
    if (labelFor && !label && mustBind)
      throw new Error('moment_image_unbound: ' + card.id + '/' + moment.id);
    const role = label && moment.referenceUse === 'pose' ? ' (pose only, keep the opening camera and setting)' : '';
    const layout = layouts.get(moment.id);
    const speech=beforeMoment?.get(moment.id);
    const lead=speech ? '\n'+speech+'\n' : i ? ' ' : '';
    return lead + (tempoHints ? onset(moment) : '') + (i ? 'Then ' : 'Open on ') + (label ? label + role + ' ' : '') + performanceText(moment,layout);
  }).join('');
}

// Treat a whole quote as one token. A spoken line cannot perform an action,
// but a direction such as 'The sign reads "Open".' still needs its exact text.
function directionText(card:Shot) {
  const lines = (card.narration ?? []).map(line => line.tts ?? '');
  const tokens = new Map<string,number>();
  return (words:string) => promptSpans(words,lines).map(({quoted,text}) => {
    if (!quoted) return text.replace(/\0/g,' ');
    if (!tokens.has(text)) tokens.set(text,tokens.size);
    return '\0' + tokens.get(text) + '\0';
  }).join('');
}

// A custom model prompt can add texture to the performance. The shot still
// owns the action and its outcome, even when neither needs another picture.
function missingShotDirections(card:Shot, prompt:string) {
  const design = card.shot?.videoDesign as {action?:string;after?:string} | undefined;
  const direction = directionText(card);
  const normalize = (text:string) => direction(text).trim().replace(/\s+/g,' ');
  const words = normalize(prompt);
  const structured=card.moments?.some(m=>m.actionCue);
  const missing = (cue?:string) => cue && !(structured ? containsDirection(words,normalize(cue)) : words.includes(normalize(cue)));
  const cues:string[] = [];
  if (design?.action && design.action !== 'Play the described actions in order.' && missing(design.action))
    cues.push('Action: ' + design.action);
  if (design?.after && design.after !== design.action && missing(design.after))
    cues.push('End on ' + design.after);
  const landing = card.shot?.landing;
  if (landing && (missing(landing.subject) || missing(landing.crop)))
    cues.push('Final composition: '+landing.subject+' — '+landing.crop);
  return cues;
}

export function completeShotDirection(card:Shot, prompt:string) {
  return [prompt,...missingShotDirections(card,prompt)].join('\n');
}

// On a revised structured shot, the adapter supplies the approved action and ending.
// Validate them against the combined text without asking the writer to repeat them.
export function checkActionDraft(card:Shot, scene:Scene, prompt:string) {
  const issue = actionDraftIssue(card,scene,prompt);
  if (issue) throw new Error(issue);
  if (card.moments?.some(m=>m.actionCue))
    requireRevisedDirection(card,prompt+'\n'+orderedStates(card));
}

export function requireRevisedDirection(card:Shot, prompt:string) {
  if (missingShotDirections(card,prompt).length)
    throw new Error('shot_prompt_stale: include the current action and closing state of ' + card.id + ' in the revised draft.');
}

// Validate the editable draft and both forms of the request with the same
// single-shot contract. A quoted line or sign is content, never an edit.
export function checkContinuousPrompt(prompt:string, script:readonly string[], compilerFrame?:string) {
  const director = reference('../../skills/storyboard/references/scene-direction.js');
  if (compilerFrame) prompt = director.continuityText(prompt,compilerFrame);
  const prose = promptSpans(prompt,script).map(part => part.quoted ? '\uFFFC' : part.text).join('');
  if (shotComposition().timedPictureDirection(prose))
    throw new Error('moment_clock: describe the reference pictures in order without time offsets.');
  if (director.cutsWithinMove(prose,true)) {
    const sentences = prose.split(/(?<=[.!?;])\s+|\n+/).filter(words => words.trim());
    const at = sentences.findIndex((_,i) => director.cutsWithinMove(sentences.slice(0,i+1).join('\n'),true));
    throw new Error('shot_setup_change: a single camera run cannot instruct the video model to cut to another shot.' +
      (at < 0 ? '' : ' Conflicting words: "' + sentences[at].trim() + '"'));
  }
  checkSpeechInstructions(prose,script);
}

/** The board's own words for a single-shot request, in compiler order. The camera binder owns a planned move. */
export function boardWords(card:Shot, scene:Scene, plannedMove:boolean, {residual=false,previousDepth=false,previousFraming=false,lightingLock=''} = {}) {
  const coverage = resolvedDirection(scene,[card]), notes = sceneShotNotes(card,false,true,true);
  const rows = {...coverage.common,...coverage.shots[0]};
  // The scene's camera rule is its cut plan: it can ask this shot to hold or cut. A shot that states its own move is
  // sent that move alone, as on gateway H3 (shot-video.js SCENE_ONLY_DEFAULTS). Axis, continuity and pictures stay.
  const own = card.shot?.cameraWork?.technique;
  if (own && own !== 'camera.static' && !previousFraming) delete rows.cameraPolicy;
  const parts = shotVisualParts(card,rows,{},residual ? '' : notes.end,card.timeline?.framing,false,true,previousDepth,lightingLock)
    .filter(part => part.kind !== 'camera' || !plannedMove);
  const compilerFrame = previousFraming ? undefined : parts.filter(part => part.kind === 'framing' && part.text !== card.timeline?.framing &&
    /^(?:Tight )?close-up of (?:one part of )?the subject[,.]/i.test(part.text)).at(-1)?.text;
  const performance = residual ? [] : [notes.blocking,...(!card.moments?.length ? [notes.action] : []),...notes.beats,notes.sound,card.sound?.diegetic];
  const extra = [...performance,rows.soundPerspective && attributeWords('soundPerspective',rows.soundPerspective)];
  return {parts, compilerFrame, performance:[...new Set(extra)].filter((words):words is string => typeof words === 'string' && !!words)};
}

/** Two valid fields can still conflict once a compiler joins them. Reads the board alone, before any draft or reviewer. */
export function composedWordsIssue(scene:Scene, card:Shot): string|undefined {
  try {
    const camera = resolvedDirection(scene,[card]).shots[0]?.camera, movement = camera?.planned ? camera.value : undefined;
    const {parts,performance,compilerFrame} = boardWords(card,scene,!!movement);
    let words = '';
    for (const text of [...parts.map(part => part.text),...performance]) if (!words.includes(text)) words += text + '\n';
    const states = card.moments?.length ? orderedStates(card) : '';
    const clause = movement && cameraDrift(states,movement) === 'contradicted' && driftClause(states,movement);
    if (clause) return 'scene_camera_conflict: ' + card.id + ' calls for ' + movement + '. Conflicting words: "' + clause + '"';
    const prompt = protectedCameraDraft(scene,card,words) + '\n' + states;
    checkContinuousPrompt(prompt,(card.narration ?? []).map(line => line.tts ?? ''),compilerFrame);
  } catch (error) { return (error as Error).message; }
}

export function checkOrderedStates(card:Shot, prompt:string, tempoHints=false) {
  const direction = directionText(card);
  const parts = direction(prompt).split(guideHeading);
  if (parts.length !== 2)
    throw new Error('moment_prompt_stale: keep one ordered performance in the submitted prompt for ' + card.id);
  let rest = parts[1];
  const layouts = momentLayouts(card);
  for (const moment of card.moments ?? []) {
    const hint = tempoHints && onset(moment);
    if (hint) {
      const at = rest.indexOf(hint);
      if (at < 0) throw new Error('action_cue_stale: missing onset for ' + moment.id);
      rest = rest.slice(at + hint.length);
    }
    const visible = direction(performanceText(moment,layouts.get(moment.id)));
    const offset = rest.indexOf(visible);
    if (offset < 0)
      throw new Error('moment_order: the video adapter lost or reordered ' + card.id + '/' + moment.id);
    rest = rest.slice(offset + visible.length);
    if (/^\s*(?:Screen positions from left to right|Set landmarks):/.test(rest))
      throw new Error('moment_prompt_stale: refresh the screen positions for ' + card.id + '/' + moment.id);
  }
  requireRevisedDirection(card,prompt);
}

// Validate a locked line against all its picture beats before projecting a
// single shot. A stored board may have bypassed the canonical writer.
const nonEmpty = z.string().trim().min(1);
const sourceSpan = z.object({sentenceId:nonEmpty, source:nonEmpty, text:nonEmpty, start:z.number().int().nonnegative(), end:z.number().int().positive(),
    speaker:nonEmpty.optional().describe('Original speaker when the source identifies them. Keep this actor on every fragment of the line.')}).strict();
export const sourceSpeechSchema = sourceSpan
    .refine(span => span.end <= span.source.length && span.source.slice(span.start,span.end) === span.text, 'Use UTF-16 offsets into the exact source sentence');

/** Every place the words stand in the source, overlaps included, never starting or ending inside a surrogate pair. */
function spansOf(source:string, text:string) {
  const whole = (i:number) => !(/[\ud800-\udbff]/.test(source[i-1] ?? '') && /[\udc00-\udfff]/.test(source[i] ?? ''));
  const found:{start:number;end:number}[] = [];
  for (let start=source.indexOf(text); start>=0; start=source.indexOf(text,start+1))
    if (whole(start) && whole(start+text.length)) found.push({start,end:start+text.length});
  return found;
}
/** What an author may send: offsets are filled only when both are absent and the words stand in one place. Stored boards keep sourceSpeechSchema. */
export const authoredSourceSpeechSchema = sourceSpan.partial({start:true,end:true}).transform((span,ctx) => {
  const places = spansOf(span.source,span.text), {start,end} = span;
  if (start===undefined && end===undefined && places.length===1) return {...span,...places[0]};
  if (start!==undefined && end!==undefined && places.some(place=>place.start===start && place.end===end)) return {...span,start,end};
  const listed = places.slice(0,8).map(place=>place.start+' to '+place.end).join(', ') + (places.length>8 ? ' and '+(places.length-8)+' more' : '');
  // Fatal, so the coverage check beside it never reads a span without offsets.
  ctx.addIssue({code:'custom',fatal:true,message:!places.length ? 'text does not stand in source word for word. Copy it from source.'
    : (start===undefined) !== (end===undefined) ? 'Give both start and end, or leave both out. text stands at '+listed+'.'
    : start===undefined ? 'text stands in source more than once. Give start and end as UTF-16 offsets: '+listed+'.'
    : 'Use UTF-16 offsets into the exact source sentence. text stands at '+listed+'.'});
  return z.NEVER;
}).describe('The spoken words this picture carries. source is the whole line, text the part spoken here. Leave start and end out when text stands in source once. Otherwise give both as UTF-16 offsets.');

type SourceBeat = {sourceSpeech?:z.infer<typeof sourceSpeechSchema>};
export function checkSourceCoverage(beats:SourceBeat[],ctx:z.RefinementCtx) {
  const positions = new Map<string,{source:string;end:number;speaker?:string}>();
  for (const [i,beat] of beats.entries()) {
    const span = beat.sourceSpeech;
    if (!span) continue;
    const prior = positions.get(span.sentenceId);
    if (prior && (prior.source !== span.source || prior.speaker !== span.speaker) || span.start < (prior?.end ?? 0) ||
        span.source.slice(prior?.end ?? 0,span.start).trim()) {
      ctx.addIssue({code:'custom',path:[i,'sourceSpeech'],message:'Keep the spans of each locked line complete, in order and from the same source.'});
    }
    positions.set(span.sentenceId,{source:span.source,end:span.end,speaker:span.speaker});
  }
  for (const [id,last] of positions) if (last.source.slice(last.end).trim())
    ctx.addIssue({code:'custom',message:'Missing final words of locked sentence ' + id});
}

const storedSources = z.array(z.object({sourceSpeech:sourceSpeechSchema.optional()})).superRefine(checkSourceCoverage);

function runIssues(scene:Scene,cards:Shot[],story:Board["STORY"],timings?:RouteTimings,joinContext?:JoinContext) {
  const issues = shotComposition().sceneIssues(scene,cards,(story as {language?:string})?.language,true,timings,joinContext);
  const exchanges=reference('../../skills/storyboard/references/action-exchanges.js');
  const issue=exchanges.sceneIssue(scene,cards,story);
  if (issue) issues.push({level:'bad',code:issue.code,where:'scene '+scene.no,what:issue.what});
  if (exchanges.staged(scene)) {
    for (const card of cards) {
      if (!shotComposition().phases(scene,card).length || card.shot?.cameraWork?.technique!=='camera.static') continue;
      issues.push({level:'warn',code:'action_camera_review',where:card.id ?? 'scene '+scene.no,
        what:'Check the held view against a moving alternative. Verify both performances, relative size and the visible consequence without sound.'});
    }
  }
  const coverage = storedSources.safeParse(scene.pictureBeats ?? []);
  if (!coverage.success) for (const problem of coverage.error.issues)
    issues.push({level:'bad',code:'shot_source_speech_changed',where:'scene ' + scene.no,
      what:'shot_source_speech_changed: ' + problem.message});
  const director = reference('../../skills/storyboard/references/scene-direction.js');
  for (const what of director.cameraPlanProblems(scene,cards,true) as string[]) {
    issues.push({level:'bad',code:what.split(':')[0],where:'scene ' + scene.no,what});
  }
  return issues;
}

/** A retake may change files, captions and prompt wording. It still owes the same performance. */
export function shotAssignment(board:Board, sceneNo:number, id?:string) {
  if (!shotComposition().composed(board)) return;
  // Use the same opening, action, ending, timing and cast projection as the
  // actual call. It already omits review captions and unrelated scene rows.
  const view:Board = reference('../../skills/storyboard/references/scene-parts.js').partView(board,sceneNo,id);
  const card = view.SCENES?.find(c => c.scene === sceneNo && c.id === id);
  const scene = view.STRUCTURE?.scenes.find(s => s.no === sceneNo);
  if (!card?.moments?.length || !scene) throw new Error('scene_split_required: missing original shot ' + id);
  const {prompt:_draft,...direction} = scene.videoDirection ?? {};
  const lines:NonNullable<Shot['narration']> = reference('../../skills/storyboard/references/scene-direction.js').orderedSpeech(card);
  const {digest} = reference('../../skills/_shared/episode-authoring/revision.js') as {digest(value:unknown):string};
  const layouts = guideLayouts(card);
  // Declaring visible words changes how the draft is read, never what the shot performs.
  const {visibleText:_words,...performed} = card.shot ?? {};
  const actionGuides = 'actionGuides' in direction ? direction.actionGuides : undefined;
  const selected = actionGuides ? shotComposition().resolveActionGuides(card,actionGuides)?.indexSet : undefined;
  return digest({
    ...(layouts.some(Boolean) ? {layouts} : {}),
    ...(actionSlice(scene,id)?{actionBasis:actionSlice(scene,id,board)}:{}),
    shot:card.shot && performed, performance:card.performance, sound:card.sound, direction,
    defaults:scene.directionDefaults, exit:scene.exitTransition, music:scene.music,
    camera:card.visual?.camera, characters:card.visual?.character ?? card.visual?.characters,
    bystanders:card.visual?.bystanders, speakers:scene.speakers, moments:card.moments,
    beats:scene.pictureBeats?.filter(beat => card.moments!.some(m => m.beatKey === beat.key)),
    pictures:card.visual?.guideFrames?.filter((g,i) => g.required || g.cameraAnchor || selected?.has(i))
      .map(({prompt:_words,path:_file,basis:_basis,sha256:_digest,...role}) => role),
    speech:lines.filter(line => line.tts?.trim()).map(line =>
      [line.sentenceId ?? line.id,line.speaker,line.tts,line.delivery,line.voiceoverKind,line.acting,
        ...(line.spokenSeconds == null ? [] : [line.spokenSeconds]),
        ...(line.scenarioLine == null ? [] : [{scenarioLine:line.scenarioLine}])])
  });
}

/** Keep a stale draft readable. A new approval must never revive it. */
export function staleShotPrompt(board:Board, sceneNo:number, id?:string) {
  if (!shotComposition().composed(board)) return false;
  const shot = board.SCENES?.find(card => card.scene === sceneNo && card.id === id);
  return !!(shot?.videoDirection?.prompt && shot.videoPromptBasis &&
    shot.videoPromptBasis !== shotAssignment(board,sceneNo,id));
}

const openingFraming = (card:Shot) => JSON.stringify([
  card.shot?.size, card.shot?.angle, card.shot?.arrangement, card.shot?.cutRole,
  card.shot?.depth, card.visual?.camera?.view, card.visual?.camera?.backgroundView,
  ...(card.visual?.camera && (card.visual.camera as {rollDeg?:unknown}).rollDeg !== undefined ? [(card.visual.camera as {rollDeg?:unknown}).rollDeg] : []),
]);

export function bindShotDraft(board:Board, card:Shot, prior?:Shot, before?:Board) {
  if (!shotComposition().composed(board)) return;
  // A complete card replacement can already contain the new picture words
  // alongside an inherited draft. Only keep wording written for this state.
  if (prior?.moments?.length && card.moments?.length && card.visual) {
    const first = card.moments[0], old = prior.moments[0];
    const framingChanged = openingFraming(card) !== openingFraming(prior);
    const drafts = card.visual.imagePromptDrafts;
    if (drafts && (first.id !== old.id || first.visible !== old.visible || framingChanged)) {
      const current = {...drafts};
      for (const role of ['start','shot_reference'] as const)
        if (current[role] === prior.visual?.imagePromptDrafts?.[role]) delete current[role];
      card.visual = {...card.visual,imagePromptDrafts:current};
    }
    if (card.visual.guideFrames?.some(row => row.prompt)) {
      const guideFrames = card.visual.guideFrames.map(row => {
        if (!row.prompt) return row;
        const id = row.momentIds?.[0];
        if (!id) {
          if (!framingChanged) return row;
          const previous = prior.visual?.guideFrames?.find(g =>
            row.id && g.id === row.id || row.cameraAnchor && g.cameraAnchor === row.cameraAnchor);
          if (!previous || previous.prompt !== row.prompt) return row;
          const updated = {...row};
          delete updated.prompt;
          return updated;
        }
        const moment = card.moments?.find(m => m.id === id);
        const previous = prior.visual?.guideFrames?.find(g => g.momentIds?.includes(id) || g.id && g.id === row.id);
        const unchangedVisible = !!moment && prior.moments?.some(m => m.id === id && m.visible === moment.visible);
        const unchangedFraming = !framingChanged || moment?.referenceUse === 'pose';
        if (!moment || !previous || previous.prompt !== row.prompt || (unchangedVisible && unchangedFraming)) return row;
        const updated = {...row,picture:moment.visible};
        delete updated.prompt;
        return updated;
      });
      card.visual = {...card.visual,guideFrames};
    }
  }
  const prompt = card.videoDirection?.prompt;
  if (!prompt || !card.scene || !card.id || !card.moments?.length) {
    delete card.videoPromptBasis;
    return;
  }
  // The general board writer may replace the entire card, including internal
  // fields. Only a changed draft gets the current performance signature.
  if (prior?.videoDirection?.prompt === prompt && prior.scene && before && shotComposition().composed(before)) {
    card.videoPromptBasis = prior.videoPromptBasis ?? shotAssignment(before,prior.scene,prior.id);
  } else {
    const basis = shotAssignment(board,card.scene,card.id);
    if (prior?.videoDirection?.prompt && prior.scene && before && shotComposition().composed(before) &&
        (prior.videoPromptBasis ?? shotAssignment(before,prior.scene,prior.id)) !== basis)
      requireRevisedDirection(card,card.moments.some(m=>m.actionCue) ? prompt+'\n'+orderedStates(card) : prompt);
    card.videoPromptBasis = basis;
  }
}

type RouteTimings = ReturnType<typeof import('./video-routing.js').sceneVideoTiming>;
export function requiredFrameIssue(board:Board, scene:Scene, card:Shot) {
  if (!card.moments?.some(requiredRead) || !shotComposition().composed(board)) return;
  const ctx = buildSequenceDirectingContext(board,scene,[card]);
  const guide = resolveSequenceDirecting(ctx).shots[ctx.shots[0].shotId];
  return guide.findings.find(f=>f.code==='moment_coverage_conflict' && f.level==='bad');
}

export function checkShotRun(board: Board, sceneNo: number, shotId?:string, timings?:RouteTimings, historicalFlow=false, joinContext?:JoinContext) {
  const load = nodeModule.createRequire(import.meta.url);
  load('../../skills/storyboard/references/shot-video.js').assertVersion(board);
  if (!shotComposition().composed(board)) return;
  const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
  if (!scene) throw new Error('moment_missing: unknown scene ' + sceneNo);
  const cards = (board.SCENES ?? []).filter(c => c.scene === sceneNo);
  if (shotId && !cards.some(card=>card.id === shotId))
    throw new Error('scene_shot_required: choose a shot in scene ' + sceneNo);
  const issues = runIssues(scene,cards,board.STORY,timings,joinContext);
  const contract = load('../../skills/storyboard/references/structure-contract.js');
  issues.push(...contract.continuityReviews(board,sceneNo,timings,joinContext));
  const blocking = issues.find(row => row.level === 'bad' || row.code === 'shot_time_unknown' && (!shotId || row.where === shotId));
  if (blocking) throw new Error(blocking.what);
  for (const [index,card] of cards.entries()) {
    if (!card.moments || shotId && card.id !== shotId) continue;
    const frame = !historicalFlow && requiredFrameIssue(board,scene,card);
    if (frame) throw new Error(frame.code+': '+frame.shotId+'/'+frame.momentId+' '+frame.message);
    const problem = contract.shotBoundaryFinding(board,card,index,false,historicalFlow) || contract.shotSpeakerFinding(board,card,index);
    if (problem) throw new Error(problem.what);
  }
}

/** Resolve the visible card and guide list before checking the proposal hash or saving a draft. */
export function withMomentGuides(card:Shot):Shot {
  if (!card.moments) return card;
  const previous = card.visual?.guideFrames?.find(row => row.triggers.includes('opening'));
  const visual = {...card.visual,guideFrames:shotComposition().guides(card)};
  const first = card.moments[0];
  if (previous && first && visual.imagePromptDrafts && (previous.picture !== first.visible ||
      previous.momentIds && !previous.momentIds.includes(first.id))) {
    visual.imagePromptDrafts = {...visual.imagePromptDrafts};
    delete visual.imagePromptDrafts.start;
    delete visual.imagePromptDrafts.shot_reference;
  }
  return {...card,visual};
}

export function compositionPreview(board: Board, boardSha256: string, sceneNo: number, draft?:Shot[], timings?:RouteTimings, directory?:string, context?:JoinContext) {
  const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
  if (!scene) throw new Error('moment_missing: unknown scene ' + sceneNo);
  const language = (board.STORY as {language?:string})?.language;
  const stored = (board.SCENES ?? []).filter(c => c.scene === sceneNo && !['outro','broll'].includes(c.type));
  // The episode caller has already built guide frames on the timing board.
  const cards = (context ? draft : draft?.map(withMomentGuides)) ?? stored;
  const {joinContext,notice}=joinReview(context,timings);
  const current = shotComposition().composed(board);
  const issues = current || draft ? runIssues(scene,cards,board.STORY,timings,joinContext) : [];
  const contract = reference('../../skills/storyboard/references/structure-contract.js');
  const video = reference('../../skills/storyboard/references/shot-video.js');
  video.assertVersion(board);
  const receipt = current && directory ? playbackNotes().receipt(directory,sceneNo) : undefined;
  if (receipt?.invalid) issues.push({level:'warn',where:'scene '+sceneNo,code:'observed_read_stale',
    what:'observed_read_stale: cannot read the scene playback notes. Recover the file before recording new observations.'});
  const notes = receipt?.shots ?? {};
  const ctx = current ? buildBoardDirectingContext(board, { storyboardDir: directory, draftScene: { sceneNo, cards } }) : undefined;
  const keys = ctx && sceneShotKeys(ctx, cards);
  const directingReport = ctx && resolveSequenceDirecting(ctx);
  if (current) for (const [index,card] of cards.entries()) {
    if (draft && (board.STORY as {authoring?:string})?.authoring==='story-first' && !contract.castOf(card) &&
        card.shot?.size && (!card.shot.feel?.trim() || !card.shot.info?.trim()))
      issues.push({level:'bad',code:'shot_size_intent',where:card.id ?? 'new shot '+(index+1),
        what:'Supply feel and info when choosing a size before casting.'});
    if (!video.isGeneratedShot(scene,card)) continue;
    if (draft) {
      const prior=stored.find(s=>s.id===card.id);
      const key=intentKey(card,scene);
      if (!key || !prior || prior.shot?.intentKey!==key || intentKey(prior,scene)!==key)
        issues.push({level:'bad',code:'viewer_intent_required',where:card.id ?? 'new shot',what:intentMessage});
    }
    for (const error of contract.shotDepthErrors(card))
      issues.push({level:draft?'bad':'warn',code:'shot_depth_invalid',where:card.id ?? 'new shot',what:error});
    const shotId = keys?.byCard.get(card)?.shotId ?? '';
    for (const finding of directingReport?.shots[shotId]?.findings ?? []) {
      issues.push({level:finding.level,code:finding.code,where:card.id ?? 'new shot '+(index+1),momentId:finding.momentId,what:finding.message});
    }
    issues.push(...landingIssues(card),...observedReadIssues(directory,card,notes[card.id ?? ''],issues,board));
    const boundary = contract.shotBoundaryFinding(board,card,index,!!draft);
    const speaker = contract.shotSpeakerFinding(board,card,index);
    if (boundary) issues.push(boundary);
    if (speaker) issues.push(speaker);
  }
  if (current && keys) {
    const sceneShotIds = keys.labels;
    const seenSeqWhat = new Set<string>();
    for (const finding of directingReport?.sequenceFindings ?? []) {
      const touchesScene = (finding.shotId && sceneShotIds.has(finding.shotId)) ||
        Boolean(finding.relatedShotIds?.some(id => sceneShotIds.has(id)));
      if (!touchesScene) continue;
      const where = (finding.shotId && sceneShotIds.get(finding.shotId)) || 'scene ' + sceneNo;
      const dedupeKey = `${finding.code}:${where}:${finding.message}`;
      if (seenSeqWhat.has(dedupeKey)) continue;
      seenSeqWhat.add(dedupeKey);
      issues.push({level:finding.level,code:finding.code,where,what:finding.message});
    }
    const reviewed = draft ? {...board,SCENES:(board.SCENES ?? []).filter(s=>s.scene!==sceneNo).concat(cards)} : board;
    issues.push(...contract.continuityReviews(reviewed,sceneNo,timings,joinContext));
  }
  const findings = issues.map(row => ({code:row.code, level:row.level, message:row.what,
    ...(row.mergePlan && {mergePlan:row.mergePlan}),
    scope:row.where === 'scene ' + sceneNo ? 'scene' : 'shot', shotId:row.where, momentId:row.momentId}));
  const groups = cards.map((card,index) => {
    const time = shotComposition().reviewTiming(card,scene,language);
    if (time.error && !findings.some(f=>f.shotId===card.id && f.code==='shot_performance_invalid'))
      findings.push({code:'shot_performance_invalid',level:'bad',shotId:card.id ?? 'new shot',momentId:undefined,
        message:time.error,scope:'shot'});
    const sources = shotComposition().sourceIds(card);
    const sourceShotIds = sources.length ? sources : card.id ? [card.id] : [];
    const sourceCards = sourceShotIds.map(id => stored.find(s => s.id === id)).filter((s):s is Shot => !!s);
    const change = sources.length > 1 ? 'restage' : !card.id && !sourceCards.length ? 'create' : 'keep';
    if (draft && sourceCards.length > 1 && sourceCards.slice(1).some((s,i) => !shotComposition().sameCamera(sourceCards[i],s,scene))) {
      findings.push({code:'shot_path_discontinuous',level:'warn',shotId:card.id ?? 'new shot',momentId:undefined,
        message:'Restage these camera positions as one run before merging the shots.',scope:'join'});
    }
    if (!current && !draft && index && shotComposition().sameCamera(cards[index-1],card,scene)) {
      const left = shotComposition().reviewTiming(cards[index-1],scene,language);
      if (left.seconds && time.seconds && left.seconds + time.seconds <= 14)
        findings.push({code:'shot_merge_candidate',level:'warn',shotId:card.id!,momentId:undefined,scope:'join',
          message:'Review this join with ' + cards[index-1].id + '. Keep any intentional cut.'});
    }
    const poses = shotComposition().requiredGuideIndices(card).length;
    return {sourceShotIds, momentIds:card.moments?.map(m => m.id) ?? ['opening'], seconds:time.seconds,
      size:card.shot?.size, angle:card.shot?.angle, endSize:card.visual?.guideFrames?.find(g=>g.cameraAnchor==='end')?.framing?.size,
      feel:card.shot?.feel, info:card.shot?.info, why:card.shot?.why, landing:card.shot?.landing, cameraWork:card.shot?.cameraWork,
      opening:card.moments?.[0]?.visible, closing:card.moments?.at(-1)?.visible,
      readWindows:card.moments?.filter(m=>m.readWindow || m.requiresRead).map(m=>({id:m.id,...m.readWindow})),
      timingSource:time.source, frames:time.frames, fps:time.fps, editSeconds:time.edited,
      requiredImages:1 + poses, change, boundaryBefore:card.boundaryBefore};
  });
  if (draft && current) {
    const kept = cards.map(c => c.id).filter(Boolean);
    if (stored.some((c,i) => c.id !== kept[i] || c.id !== cards[i]?.id) || new Set(kept).size !== kept.length)
      findings.push({code:'shot_composition_scope',level:'bad',scope:'scene',shotId:'scene ' + sceneNo,momentId:undefined,
        message:'A draft updates the existing shots in order. Use a reviewed restage for changed shot boundaries.'});
  }
  if (current || draft) for (const card of cards) {
    if (video.isGeneratedShot(scene,card) && !shotCameraWorkSchema.safeParse(card.shot?.cameraWork).success)
      findings.push({code:'shot_camera_required',level:'warn',scope:'shot',shotId:card.id ?? 'new shot',momentId:undefined,
        message:'Choose a held camera or a continuous move before confirming this run.'});
  }
  const sceneRouteRows = Array.isArray(timings) ? timings.filter(t => t.sceneNo === sceneNo) : [];
  let routeTiming: {status:'verified'|'unverified'; maxSeconds:number|null; effectiveMaxSeconds:number; boardLimitSeconds:number; engine?:string; model?:string; tool?:string} | undefined;
  if (sceneRouteRows.length) {
    const caps = sceneRouteRows.map(r => r.maxSeconds).filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
    const maxSeconds = caps.length ? Math.min(...caps) : null;
    const unverified = maxSeconds === null || sceneRouteRows.some(r => ['not_verified', 'limits_unknown'].includes(r.status));
    routeTiming = {
      status: unverified ? 'unverified' : 'verified',
      maxSeconds,
      effectiveMaxSeconds: maxSeconds === null ? shotComposition().LIMIT : Math.min(shotComposition().LIMIT, maxSeconds),
      boardLimitSeconds: shotComposition().LIMIT,
      ...(sceneRouteRows[0].engine ? {engine: sceneRouteRows[0].engine} : {}),
      ...(sceneRouteRows[0].model ? {model: sceneRouteRows[0].model} : {}),
      ...(sceneRouteRows[0].tool ? {tool: sceneRouteRows[0].tool} : {}),
    };
    if (unverified && (current || draft)) {
      findings.push({code:'route_limit_unverified',level:'warn',scope:'scene',shotId:'scene ' + sceneNo,momentId:undefined,
        message:'route_limit_unverified: video route ceiling is unverified for scene ' + sceneNo + '. Check project_manage status or video_catalog before finalizing cuts instead of assuming an average or default duration.'});
    }
  }
  if (!findings.some(f=>f.code==='route_limit_unverified')) {
    for (const row of notice('scene '+sceneNo))
      findings.push({code:row.code,level:row.level,message:row.what,scope:'scene',shotId:row.where,momentId:undefined});
  }
  const status = findings.some(f => f.level === 'bad') ? 'blocked' : !current || !groups.length ||
    findings.some(f => ['shot_time_unknown','shot_path_discontinuous','shot_camera_required'].includes(f.code ?? '')) ? 'needs_direction' : 'ready';
  const proposalId = status === 'ready' ? createHash('sha256').update(JSON.stringify(
    [2,boardSha256,sceneNo,groups,cards])).digest('hex') : null;
  const missingIntent=issues.some(issue=>issue.code==='viewer_intent_required');
  const scopedDirectingGuides = directingReport && keys
    ? Object.fromEntries([...keys.labels].map(([key,label]) => [label, directingReport.shots[key]]))
    : undefined;
  return {status,proposalId,boardSha256,groups:missingIntent?[]:groups,findings,
    ...(routeTiming ? {routeTiming} : {}),
    ...(scopedDirectingGuides && !missingIntent ? {directingGuides:scopedDirectingGuides} : {})};
}
