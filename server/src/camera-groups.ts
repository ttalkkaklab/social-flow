import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {genaiSceneFrames} from './genai-scene.js';
import {inspectCameraGroup} from './video-routing.js';
import {videoTransaction, type VideoState} from './video-state.js';
import {requireReadyProject} from './project.js';
import type {Board} from './storyboard.js';

const load = createRequire(import.meta.url);
const sha = (value:unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const input = z.object({
  episode:z.string().min(1),sceneNo:z.number().int().positive(),
  boundaries:z.array(z.object({before:z.string().min(1),mode:z.enum(['separate','join']),cue:z.string().trim().min(1).max(500).optional()}).strict()).optional()
}).strict();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const commit = input.extend({expectedRevision:digest,proposalId:digest});
type Options = z.infer<typeof input>;
type Pair = {key:string; shotIds:string[]; seconds:number; frames:number; mixedDelivery?:boolean; cue:string; basis:string};
export type GroupRecord = {version:1; groups:Pair[]; boundaries:Options['boundaries']; epochs:Record<string,string>};
type Span = {part:string; shotIds:string[]; frames:number; status:string; cue?:string};
const frames = (seconds:number) => genaiSceneFrames(Math.ceil(seconds*24-1e-6),'minimax-h3',true);

function json(file:string) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : undefined;
}

// A submitted group stays indivisible. Previously approved singletons stay single.
function protectedShots(episode:string, state:VideoState, no:number, record?:GroupRecord) {
  const store = path.join(episode,'.work/video-routing');
  const locked = new Set<string>(), pending = new Set<string>(), requests = new Map<string,string>();
  const protect = (item:{status?:string;sceneNo?:number;part?:string;shotIds?:string[];shotId?:string;sourceShotIds?:string[];requestId?:string}) => {
    if (item.sceneNo !== undefined && item.sceneNo !== no) return;
    const pair = record?.groups.find(g => g.key === item.part || g.shotIds.includes(item.shotId ?? ''));
    for (const id of [...pair?.shotIds ?? [],...item.shotIds ?? [],...item.sourceShotIds ?? [],item.shotId,item.part]) if (id) {
      locked.add(id);
      if (item.status && item.status !== 'completed') pending.add(id);
      if (item.requestId) requests.set(id,item.requestId);
    }
  };
  for (const job of Object.values(state.jobs)) if (job.status !== 'failed') protect(job);
  for (const copy of Object.values(state.copyAttempts ?? {})) if (copy.status !== 'failed') protect(copy);
  for (const pin of Object.values(state.selectedTakes ?? {})) protect(pin);
  Object.values<{shotId:string}>(json(path.join(store,'approvals.json'))?.plans ?? {}).forEach(protect);
  return {locked,requests,pending};
}

// Minimum calls, then frames, then the duration at risk if a pair needs a retake.
export function partition(singles:Span[], pairs:Map<number,Span>, required:Set<number>) {
  type Choice = {units:Span[]; frames:number; risk:number};
  const best:Choice[] = [{units:[],frames:0,risk:0}];
  for (const [i,single] of singles.entries()) {
    const choices:Choice[] = [];
    const add = (prior:Choice, unit:Span) => choices.push({units:[...prior.units,unit],frames:prior.frames+unit.frames,
      risk:prior.risk + (unit.shotIds.length === 2 ? unit.frames**2 : 0)});
    if (!required.has(i)) add(best[i],single);
    if (pairs.has(i) && !required.has(i-1)) add(best[i-1],pairs.get(i)!);
    if (!choices.length) throw new Error('group_conflict: cannot join before ' + single.part);
    best.push(choices.sort((a,b) => a.units.length-b.units.length || a.frames-b.frames || a.risk-b.risk)[0]);
  }
  return best.at(-1)!;
}

function snapshot(episode:string, no:number, state:VideoState) {
  const record = state.shotGroups?.[no];
  const source = fs.readFileSync(path.join(episode,'storyboard/scenes.js'),'utf8');
  const {locked,requests,pending} = protectedShots(episode,state,no,record);
  const settings = load('../../skills/_shared/video-selection.js').readVideoSnapshot(episode);
  return {source,record,locked,requests,pending,settings,revision:sha([source,record,[...locked].sort(),[...requests],[...pending].sort(),settings?.revision])};
}

function propose({episode,sceneNo:no,boundaries}:Options) {
  episode = fs.realpathSync(episode);
  requireReadyProject(episode,{allowVideoSnapshot:true});
  const state = json(path.join(episode,'.work/video-routing/state.json')) ?? {version:1,jobs:{}};
  const {source,record,locked,requests,pending,settings,revision} = snapshot(episode,no,state);
  const video = load('../../skills/storyboard/references/shot-video.js');
  const groups = load('../../skills/storyboard/references/shot-groups.js');
  const board:Board = load('../../skills/_shared/scenes-vm.js').evaluateWindowScript(source);
  const scene = board.STRUCTURE?.scenes.find(row => row.no === no);
  const cards = (board.SCENES ?? []).filter(c => c.scene === no);
  const language = (board.STORY as {language?:string})?.language;
  const {resolveVideoChoice} = load('../../skills/storyboard/references/production-mode.js');
  if (!scene || !cards.length || !video.moments.composed(board) || cards.some(c => !c.id || !video.isGeneratedShot(scene,c)))
    throw new Error('group_route: choose a generated version 2 scene');
  for (const card of cards) {
    const selection = resolveVideoChoice(board.PRODUCTION,card,settings?.config.models.video).selection;
    if (selection.engine !== 'astra-genai' || selection.model !== 'minimax-h3')
      throw new Error('group_route: only gateway H3 supports paired calls');
    const edit = card.edit as {in?:number;out?:number} | undefined;
    if (card.visual?.clip || (card.visual?.video as {clip?:string})?.clip || edit?.in != null || edit?.out != null) locked.add(card.id!);
  }
  const ids = cards.map(c => c.id!);
  if (new Set(ids).size !== ids.length) throw new Error('group_conflict: duplicate shot ID');
  const overrides = new Map<number,NonNullable<Options['boundaries']>[number]>();
  // Only a fresh, explicit join can recompile a protected pair. A saved join is not retake consent.
  const refresh = new Set(boundaries?.filter(b => b.mode === 'join').map(b => b.before));
  const revisions = new Map<number,Pair>();
  boundaries ??= record?.boundaries ?? [];
  for (const rule of boundaries) {
    const i = ids.indexOf(rule.before);
    if (i <= 0 || overrides.has(i) || rule.mode === 'separate' && rule.cue)
      throw new Error('group_conflict: invalid boundary before ' + rule.before);
    overrides.set(i,rule);
  }
  const pairs = new Map<number,Span>(), required = new Set<number>(), candidates = new Map<string,Pair>();
  const findings:{code:string;shotIds:string[];detail:string}[] = [];
  const files:Record<string,string> = {};
  const singles:Span[] = cards.map((c,i) => {
    const seconds = video.heldSeconds(c,language,scene);
    return {part:ids[i],shotIds:[ids[i]],frames:seconds ? frames(seconds) : 0,
      status:locked.has(ids[i]) ? 'protected' : seconds && video.startImage(c) ? 'single' : 'provisional'};
  });
  for (const saved of record?.groups ?? []) {
    if (!saved.shotIds.some(id => locked.has(id))) continue;
    const i = ids.indexOf(saved.shotIds[1]);
    if (i < 1 || ids[i-1] !== saved.shotIds[0] || overrides.get(i)?.mode === 'separate' ||
        overrides.get(i)?.cue && overrides.get(i)?.cue !== saved.cue)
      throw new Error('group_protected: keep the submitted unit ' + (requests.get(saved.key) ?? saved.key));
    saved.shotIds.forEach(id => locked.add(id));
    if (refresh.has(saved.shotIds[1])) {
      if (saved.shotIds.some(id => pending.has(id))) throw new Error('group_protected: wait for the pending take of ' + saved.key);
      revisions.set(i,saved);
      continue;
    }
    candidates.set(saved.key,saved);
    pairs.set(i,{part:saved.key,shotIds:saved.shotIds,frames:saved.frames,cue:saved.cue,status:'protected'});
    required.add(i);
  }
  for (let i=1; i<cards.length; i++) {
    const rule = overrides.get(i), shotIds = ids.slice(i-1,i+1);
    if (pairs.has(i)) continue;
    try {
      if (rule?.mode === 'separate') throw new Error('group_separate: keep the editorial cut');
      const protectedId = shotIds.find(id => locked.has(id));
      const prior = revisions.get(i);
      if (protectedId && !prior) throw new Error('group_protected: existing take, approval or edit for ' + (requests.get(protectedId) ?? protectedId));
      const members = cards.slice(i-1,i+1);
      const pair:Pair = groups.boundary(scene,prior ? members.map(groups.creativeShot) : members,language,prior?.cue ?? rule?.cue);
      if (prior && prior.key !== pair.key) throw new Error('group_protected: preserve the commissioned shots');
      if (board.SCENES?.some(c => c.id === pair.key)) throw new Error('group_conflict: key collision');
      const result = inspectCameraGroup(episode,no,pair.key,{version:1,groups:[pair]});
      if (!result.frames || result.frames < frames(pair.seconds) || sha(result.shotIds) !== sha(shotIds))
        throw new Error('group_capacity: invalid request coverage');
      pair.frames = result.frames;
      Object.assign(files,result.inputs);
      candidates.set(pair.key,pair);
      pairs.set(i,{part:pair.key,shotIds,frames:pair.frames,cue:pair.cue,status:'paired'});
      if (pair.mixedDelivery) findings.push({code:'group_delivery_review',shotIds,detail:'Check the silent lips during the private thought and the speaking face after the cut.'});
      if (rule?.mode === 'join') required.add(i);
    } catch (error) {
      if (rule?.mode === 'join') throw error;
      const detail = String((error as Error).message).slice(0,500);
      findings.push({code:detail.match(/^\w+(?=:)/)?.[0] ?? 'group_capacity',shotIds,detail});
    }
  }
  const best = partition(singles,pairs,required);
  const selected = best.units.flatMap(u => candidates.has(u.part) ? [candidates.get(u.part)!] : []);
  const proposalId = sha([revision,boundaries,best,selected,files]);
  const epochs = {...record?.epochs};
  for (const group of [...record?.groups ?? [],...selected]) {
    if (record?.groups.some(g => g.basis === group.basis) && selected.some(g => g.basis === group.basis)) continue;
    for (const id of [...group.shotIds,group.key]) epochs[id] = proposalId;
  }
  const next:GroupRecord = {version:1,groups:selected,epochs,boundaries};
  const ready = singles.every(unit => unit.frames > 0);
  const report = {sceneNo:no,revision,proposalId,units:best.units.map(unit => ({...unit,frames:unit.frames || null})),
    frames:ready ? best.frames : null,baselineFrames:ready ? singles.reduce((sum,u) => sum+u.frames,0) : null,findings};
  const production = board.PRODUCTION as {videoAuthorization?:{openingSpendUsd?:unknown}} | undefined;
  const openingSpend = z.number().finite().nonnegative().optional().parse(production?.videoAuthorization?.openingSpendUsd);
  return {episode,report,next,files,openingSpend};
}

export function previewVideoGroups(raw:unknown) {
  return propose(input.parse(raw)).report;
}

export function applyVideoGroups(raw:unknown) {
  const {expectedRevision,proposalId,...options} = commit.parse(raw);
  // Pixel decoding and local adapter compilation run outside the short spend lock.
  const {episode,report,next,files,openingSpend} = propose(options);
  if (report.revision !== expectedRevision || report.proposalId !== proposalId)
    throw new Error('group_stale: preview the current inputs again');
  return videoTransaction(episode,state => {
    const current = snapshot(episode,options.sceneNo,state);
    if (current.revision !== expectedRevision || Object.entries(files).some(([file,hash]) =>
      !fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== hash))
      throw new Error('group_stale: inputs changed during preview');
    (state.shotGroups ??= {})[options.sceneNo] = next;
    return {...report,revision:snapshot(episode,options.sceneNo,state).revision};
  },openingSpend ?? 'defer');
}
