import * as nodeModule from 'node:module';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Board } from './storyboard.js';

const load = nodeModule.createRequire(import.meta.url);
const cuts = () => load('../../skills/storyboard/references/cut-review.js');
const text = z.string().trim().min(1);
const unitId = z.string().regex(/\S/);
const finding = z.object({
  at: unitId, verdict: z.enum(['missing', 'unclear']), reason: text,
}).strict();
export const concernReadSchema = z.object({
  readerId: text, findings: z.array(finding).min(1),
}).strict();
export const transitionSchema = z.object({
  from: unitId, to: unitId, fromQuote: text.optional(), toQuote: text.optional(),
  bridgeQuote: text.optional(), prediction: text.optional(), reason: text,
  verdict: z.enum(['linked', 'ellipsis', 'missing', 'unclear']),
}).strict();
export const resolutionSchema = z.object({
  id: text, at: unitId, quote: text, reason: text, verdict: z.enum(['repaired', 'intentional', 'rebutted']),
}).strict();
const reviewStamp = { readerId: text, revision: z.string().regex(/^[a-f0-9]{64}$/) };
export const issueSchema = finding.extend({
  ...reviewStamp, id: text, stage: z.enum(['story', 'storyboard']),
  transition: transitionSchema.optional(),
  resolution: resolutionSchema.extend(reviewStamp).optional(),
}).strict();

type Issue = z.infer<typeof issueSchema>;
type Stage = Issue['stage'];
type Transition = z.infer<typeof transitionSchema>;
type Resolution = z.infer<typeof resolutionSchema>;
type Cue = { kind: string; quote?: string; unresolvedTiming?: boolean; unresolvedVisual?: boolean;
  ambiguousSpeech?: boolean; conflictingAction?: boolean };
type Unit = { id: string; cues: Cue[]; lostWindow?: boolean };
type Passage = { id: string; quotes: string[]; contextOnly?: {opening?: string; ending?: string} };
type Pair = { from: string; to: string; between: string[] };
export type TransitionPacket = {stage: Stage; revision: string; units: Passage[]; pairs: Pair[]};

// Build the post-read map from the same ordered evidence as the audience export.
// Keep intervening dialogue addressable even if no decision cites its speaker.
export function transitionPacket(source: string, revision: string, board?: Board): TransitionPacket | undefined {
  const script: Unit[] | undefined = cuts().scriptUnits(source);
  if (!script) return;
  const entries: Unit[] = board ? cuts().boardUnits(board) : script;
  const cards = new Map(board?.SCENES?.map(s => [s.id, s]));
  const units: Passage[] = [], pairs: Pair[] = [];
  const used = new Set<string>();
  let previous: string | undefined;
  let between: string[] = [];
  for (const row of entries) {
    if (!unitId.safeParse(row.id).success || used.has(row.id)) throw Error('transition_id: supply distinct event or shot IDs.');
    used.add(row.id);
    const card = cards.get(row.id);
    const quotes = row.lostWindow ? [] : row.cues.flatMap(c =>
      c.quote?.trim() && !c.unresolvedTiming && !c.unresolvedVisual && !c.ambiguousSpeech && !c.conflictingAction &&
      (c.kind !== 'visible state, order unspecified' ||
        card?.moments?.some(m => m.visible === c.quote && m.readWindow)) ? [c.quote.trim()] : []);
    const unit: Passage = {id: row.id, quotes};
    // Untimed directions can prompt an objection but cannot prove a change.
    if (card) {
      const design = card.shot?.videoDesign as {before?:unknown; after?:unknown} | undefined;
      const before = design?.before ?? card.moments?.[0]?.visible;
      const after = design?.after ?? (card.visual?.frames as {endState?:unknown} | undefined)?.endState;
      const edit = card.edit as {in?:number; out?:number} | undefined;
      const opening = !edit?.in && typeof before==='string' ? before : undefined;
      const ending = (edit?.out == null || edit.out >= (card.duration ?? Infinity)) && typeof after==='string' ? after : undefined;
      if (opening || ending) unit.contextOnly = {opening, ending};
    }
    units.push(unit);
    if (!board && !row.cues.some(c => c.kind === 'action')) {
      if (previous) between.push(row.id);
      continue;
    }
    if (previous) pairs.push({from: previous, to: row.id, between});
    previous = row.id;
    between = [];
  }
  return {stage: board ? 'storyboard' : 'story', revision, units, pairs};
}

function cites(unit: Passage | undefined, quote?: string) {
  // A surviving fragment can omit a negation or everything after a change of actor.
  return !!quote && unit?.quotes.includes(quote.trim());
}

function specific(reason: string) {
  return /[\p{L}\p{N}].*[\p{L}\p{N}]/su.test(reason) &&
    !/^(ok|none|unknown|tbd|todo|clear|linked|ellipsis|미정|없음|모름|통과)$/iu.test(reason);
}

// An objection can be filed before a complete read exists. The caller persists
// these findings under the workflow lock and reopens only the affected handoff.
export function recordConcerns(packet: TransitionPacket, issues: Issue[], readerId: string,
  findings: z.infer<typeof finding>[], transitions: Transition[] = []) {
  const {stage, revision, pairs, units} = packet;
  const anchors = new Set(units.map(u => u.id));
  const entries: (z.infer<typeof finding> & {transition?: Transition})[] = [...findings];
  for (const t of transitions) {
    if (t.verdict !== 'missing' && t.verdict !== 'unclear') continue;
    if (!pairs.some(p => p.from === t.from && p.to === t.to))
      throw Error('transition_order: report an adjacent pair or file a concern against one unit.');
    entries.push({at:t.to, reason:t.reason, verdict:t.verdict, transition:t});
  }
  for (const entry of entries) {
    if (!anchors.has(entry.at)) throw Error('transition_id: unknown event or shot ' + entry.at);
    if (!readerId.trim()) throw Error('transition_reader: identify the reader.');
    const existing = issues.find(i => !i.resolution && i.stage===stage && i.revision===revision && i.readerId===readerId.trim() &&
      i.at===entry.at && i.verdict===entry.verdict && i.reason===entry.reason);
    // Each destination has one predecessor per revision. Keep the first report's ID on a full read.
    if (existing) {
      if (entry.transition) existing.transition ??= entry.transition;
      continue;
    }
    issues.push({...entry, id: randomUUID(), readerId:readerId.trim(), stage, revision});
  }
}

// The reader judges the inference. Exact endpoints keep deleted cues, future
// dialogue and planning notes out of an otherwise plausible explanation.
export function checkTransitions(packet: TransitionPacket, reads: Transition[] = []) {
  const {pairs, units} = packet;
  if (reads.length !== pairs.length)
    throw Error('transition_coverage: expected '+pairs.length+' adjacent pairs. Read production_workflow status with authoringStage.');
  // One missing or extra row shifts every later one, so settle the order before judging the evidence.
  const shifted = pairs.find((p,i) => reads[i].from !== p.from || reads[i].to !== p.to);
  if (shifted) throw Error('transition_order: expected '+shifted.from+' -> '+shifted.to);
  const map = new Map(units.map(u => [u.id,u]));
  const problems = new Map<string,string[]>();
  const note = (what: string, where: string) => problems.set(what,[...(problems.get(what) ?? []),where]);
  for (const [i,{from,to,between}] of pairs.entries()) {
    const r = reads[i], pair = from+' -> '+to;
    if (!['linked','ellipsis'].includes(r.verdict)) { note('transition_unresolved: settle the objection on',pair); continue; }
    // The missing words can be the disagreement, so the reader settles a clipped quote too.
    const slip = (name: string, ids: string[], quote?: string) => ids.some(id => cites(map.get(id),quote)) ? [] :
      [name+(quote?.trim() && ids.some(id => map.get(id)?.quotes.some(q => q.includes(quote.trim()))) ? ' clipped' : ' not in the unit')];
    const uncited = [...slip('fromQuote',[from],r.fromQuote), ...slip('toQuote',[to],r.toQuote),
      ...(r.bridgeQuote ? slip('bridgeQuote',between,r.bridgeQuote) : [])];
    if (uncited.length) note('transition_quote: cite one whole quote of the unit, as transitionPacket lists it, for',pair+' ('+uncited.join(', ')+')');
    if (!specific(r.reason) || [r.fromQuote,r.toQuote,r.bridgeQuote].includes(r.reason))
      note('transition_reason: explain the link or intended omission for',pair);
  }
  if (problems.size) throw Error([...problems].map(([what,where]) => what+' '+where.join('; ')).join('\n'));
}

export function resolveConcerns(packet: TransitionPacket, issues: Issue[], readerId: string, resolutions: Resolution[] = []) {
  const {stage, revision, units} = packet;
  const open = issues.filter(i => i.stage===stage && !i.resolution);
  const byId = new Map(resolutions.map(r => [r.id,r]));
  if (open.length !== resolutions.length || byId.size !== open.length || open.some(i => !byId.has(i.id)))
    throw Error('transition_unresolved: address each open '+stage+' concern once. Check transitionIssues in status.');
  const unsettled: string[] = [];
  for (const issue of open) {
    const r = byId.get(issue.id)!;
    if (!readerId.trim() || !specific(r.reason) || r.reason===r.quote || r.reason===issue.reason ||
        !cites(units.find(u => u.id===r.at),r.quote) || (r.verdict==='repaired' && issue.revision===revision))
      unsettled.push(issue.id);
    else issue.resolution = {...r, revision, readerId:readerId.trim()};
  }
  if (unsettled.length) throw Error('transition_resolution: cite a current passage and explain the disposition of '+unsettled.join(', '));
}
