'use strict';

// Event order is a necessary condition for knowledge. Access belongs to a
// particular character, and the reader must still judge what the cue proves.
const {readContract,scenarioPrerequisites} = require('./scenario-v2.js');
const {storyPerformance} = require('./story-performance.js');

const text = s => typeof s === 'string' && !!s.trim();
const explanation = s => text(s) && (s.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2 &&
  !/^(?:unknown|unclear|tbd|todo|none|ok|모름|미정|없음|모르겠어요|모르겠다)$/iu.test(s.trim());
const same = (a,b) => text(a) && text(b) && a.trim() === b.trim();
const list = a => Array.isArray(a) ? a : [];
const modes = ['ordinary','fact','hypothesis','probe','bluff','test'];
const marked = e => e?.knowledge!==undefined || e?.witnesses!==undefined || e?.privateDetails!==undefined || e?.independentObservation!==undefined || e?.environmental!==undefined;
// An ordinary line can establish the fact that it was said. The blind
// reader checks whether the next claim goes beyond what that proves.
const canConfirm = e => e?.kind==='action' && !e.knowledge ||
  ['fact','ordinary'].includes(e?.knowledge?.stance);
const reserved = ['self','audience','unidentified'];
const privateLine = e => reserved.includes(e.to) || e.voiceoverKind === 'inner_thought' ||
  e.delivery === 'voiceover' || e.kind === 'narration';

// Protect a code even before a grammatical suffix, without treating a
// longer number or unrelated alphanumeric identifier as that same code.
function containsDetail(line,value) {
  if (!text(line) || !text(value)) return false;
  const inside = (a,b) => /[a-z0-9]/i.test(a ?? '') && /[a-z0-9]/i.test(b ?? '');
  for (let i=line.indexOf(value);i>=0;i=line.indexOf(value,i+1)) {
    const end=i+value.length;
    if (!inside(line[i-1],line[i]) && !inside(line[end-1],line[end])) return true;
  }
  return false;
}

// Use the same ordered, speaker-checked placements and surviving edits as the
// blind export. An adapted action needs a fresh quote from this board.
function performed(board,events,needed,details,fail) {
  const keys = [...events.keys()].filter(k=>needed.has(k));
  const map = new Map();
  if (!board) {
    for (const key of keys) map.set(key,events.get(key).text);
    return map;
  }
  const placements = require('./scenario-continuity.js').promiseShots(board,keys,events);
  const visible = storyPerformance(board,{audienceOnly:true}).filter(row=>row.quote);
  const kept = new Set(visible.map(row=>row.shot+':'+row.event));
  const actions = new Map();
  for (const row of visible) {
    if (!details.size || row.kind!=='action') continue;
    const card=board.SCENES[row.shot-1];
    if (card?.beat==='cta') continue;
    const id=card?.id;
    actions.set(id,(actions.get(id) ?? '')+'\n'+row.quote);
  }
  for (const [key,row] of placements) {
    const cuts = [...(row.editedSpeech || []),...(row.editedAction ? [row.editedAction] : [])];
    if (!row.passages.length || cuts.some(ref=>!kept.has(ref.shot+':'+ref.event)))
      fail('placement',key,'Show the source and response in performed order. Verify speaker, listener and retained footage.');
    else {
      const passage=row.passages.join(' ');
      map.set(key,passage);
      const event=events.get(key);
      if (event.kind!=='action' || !details.size) continue;
      // Localization can change the wording. It cannot give a character
      // a protected value in a new action, or silently remove the source.
      for (const literal of details.keys()) {
        if (containsDetail(event.text,literal)!==containsDetail(passage,literal))
          fail('detail',key,'The adapted action changes a private detail. Reconcile this disclosure in the story and board.');
      }
      const action=actions.get(row.shotId);
      if (action) actions.set(row.shotId,action.replace(passage,'\n'));
    }
  }
  for (const [id,rest] of actions) if ([...details.keys()].some(value=>containsDetail(rest,value)))
    fail('detail',id,'An additional visible action exposes a private detail. Map it to the reviewed story.');
  return map;
}

// Say which field stands apart, so one trip back to the reader settles the whole row.
function rowDifferences(row,declared,refs,count) {
  const out=[], cited=list(row.evidence);
  if (row.verdict!=='supported') out.push('verdict '+row.verdict);
  if (row.actor!==declared.actor) out.push('actor '+row.actor+', declared '+declared.actor);
  if (row.stance!==declared.stance) out.push('stance '+row.stance+', declared '+declared.stance);
  // An event the board does not perform has its own finding. Do not call the reader's quote clipped.
  const whole=(quote,cite)=>!text(quote) ? 'not performed in full' : same(quote,cite) ||
    (text(cite) && quote.includes(cite.trim()) ? 'not quoted whole' : 'quoted differently');
  const own=whole(declared.quote,row.quote);
  if (own!==true) out.push('event '+own);
  if (!explanation(row.reason)) out.push('reason missing');
  if (declared.stance!=='ordinary' && !explanation(row.unknown)) out.push('unknown missing');
  for (const item of declared.evidence) {
    const found=cited.filter(r=>r?.source===item.source), alike=found.filter(r=>r.via===item.via);
    if (!found.length) { out.push('source '+item.source+' missing'); continue; }
    if (!alike.length) out.push('source '+item.source+' is '+JSON.stringify(item.via)+' in the declaration');
    const compared=alike.length ? alike : found;
    if (!compared.some(r=>same(r.quote,item.quote))) out.push('source '+item.source+' '+whole(item.quote,compared[0].quote));
  }
  // A source the writer declared wrongly has its own finding, so it still counts as declared here.
  const names=new Set([...declared.evidence,...refs].map(item=>item?.source));
  const extra=cited.map(r=>r?.source).filter(source=>!names.has(source));
  if (extra.length && (out.length || cited.length!==count)) out.push('source '+extra.join(', ')+' is not declared');
  else if (cited.length>count || !out.length && cited.length!==count) out.push(cited.length+' sources, declared '+count);
  return out;
}

function assessKnowledge(data,{directory,board,reading,required=false,authoring=false}={}) {
  if (!Array.isArray(data?.beats)) return;
  // Optional calls to action can disappear. Keep the beat numbers but do
  // not review those lines or let them establish a character's knowledge.
  const beats = data.beats.map(b=>b?.item==='CTA' ? null : b);
  const rows = beats.flatMap(b=>list(b?.events)).filter(e=>e && typeof e==='object');
  const motives = list(data.pacing?.motives);
  const named = rows.some(marked);
  const modern = !!data.memory || named || data.pacing?.version===2 || rows.some(e=>e.character && list(e.requires).length);
  // Unmarked archives stay readable. Rewriting them or completing a new
  // revision requires evidence, even without a clock or an explicit motive.
  const strict = modern || authoring || required || reading!==undefined;
  const fiction = data.kind!=='evidence';
  const decisions = new Set(motives.map(m=>m?.at));
  for (const link of list(data.pacing?.links)) if (link?.from!=null || link?.cueAt) decisions.add(link?.at);
  const literals = new Set(rows.flatMap(e=>list(e.privateDetails)).filter(text));
  // A witness to a secret being used does not explain how the actor got it.
  // Treat another display as a separate source only when explicitly identified.
  const observation = e => e?.kind==='action' && explanation(e.independentObservation) &&
    !e.knowledge && !list(e.requires).length && list(e.witnesses).length &&
    (!e.character || e.witnesses.includes(e.character));
  const usesDetail = e => e.kind==='action' && !observation(e) && text(e.text) &&
    [...literals].some(value=>containsDetail(e.text,value) && !list(e.privateDetails).includes(value));
  // Witnesses tell us who observed a change, not who made a choice.
  const environmental = e => e.environmental===true && e.kind==='action' && !e.character &&
    Array.isArray(e.witnesses) && e.knowledge===undefined;
  const targets = rows.filter(e=>e.knowledge!==undefined || decisions.has(e.key) && (fiction && data.kind || e.character) ||
    fiction && (e.kind==='dialogue' || e.voiceoverKind==='inner_thought' ||
      usesDetail(e) || e.kind==='action' && list(e.requires).length &&
        (e.character || ['fiction','adapted'].includes(data.kind) && !environmental(e))));
  if (!data.memory && !targets.length && !named && !reading?.length && !motives.length) return;
  const findings=[], checks=[];
  const fail=(code,key,what)=>findings.push({level:strict?'bad':'warn',code:'knowledge_'+code,
    where:'knowledge.'+(key || 'events'),what});
  let resolvePrior;
  if (data.memory) {
    try { resolvePrior = require('../../_shared/character-memory.js').priorResolver(directory,data.memory); }
    catch (error) { fail('history',null,error.message); }
  }
  const {events,issues}=scenarioPrerequisites(beats);
  for (const issue of issues) fail('order',null,issue);
  const raw = new Map(rows.map(e=>[e.key,e]));
  const cast = new Set(list(data.cast).map(c=>c?.id).filter(text));
  if (cast.size!==list(data.cast).length || reserved.some(id=>cast.has(id)))
    fail('actor',null,'Use distinct cast IDs. Reserve self, audience and unidentified for addressees.');
  const needed = new Set();
  const details = new Map();
  for (const e of rows) {
    if (e.witnesses!==undefined && (e.kind!=='action' || !Array.isArray(e.witnesses) ||
        new Set(e.witnesses).size!==e.witnesses.length || e.witnesses.some(id=>!cast.has(id))))
      fail('witnesses',e.key,'List the character IDs who actually perceive this action. Use an empty list for an audience-only cue.');
    if (e.environmental!==undefined && !environmental(e) && (e.character || !targets.includes(e)))
      fail('actor',e.key,'Use environmental:true only for a change without a deciding actor. Identify its witnesses.');
    if (e.independentObservation!==undefined && (!observation(e) || !events.has(e.key)))
      fail('discovery',e.key,'Show the independent source, who perceives it and why it does not depend on the original disclosure.');
    if (e.privateDetails!==undefined) {
      needed.add(e.key);
      if (!events.has(e.key) || (e.kind==='action' && !Array.isArray(e.witnesses)) ||
          !list(e.privateDetails).length || list(e.privateDetails).some(s=>!containsDetail(e.text,s)))
        fail('detail',e.key,'Anchor each private detail in the performed cue and identify who can perceive it.');
      else for (const literal of e.privateDetails) {
        if (details.has(literal)) fail('detail',e.key,'Declare the first appearance of each private detail just once.');
        else details.set(literal,e.key);
      }
    }
  }
  for (const e of targets) {
    needed.add(e.key);
    for (const ref of list(e.knowledge?.evidence)) needed.add(ref?.source);
  }
  for (const e of rows) if (observation(e) && [...details.keys()].some(value=>containsDetail(e.text,value)))
    needed.add(e.key);
  const passages = performed(board,events,needed,details,fail);
  const reviews = new Map();
  for (const row of list(reading)) {
    if (!text(row?.at) || reviews.has(row.at) || !targets.some(e=>e.key===row.at))
      fail('read',row?.at,'Use each reviewed event once. Reconcile extra objections with the writer.');
    else reviews.set(row.at,row);
  }
  if (required && reading===undefined && targets.length)
    fail('read',null,'Obtain a fresh decisionRead.knowledge account of each speaker and choice before completion.');
  if (reading!==undefined && !Array.isArray(reading)) fail('read',null,'Supply a list of independent observations.');
  for (const e of targets) {
    const use=events.get(e.key), actor=e.character, note=e.knowledge, key=e.key;
    const check={at:key,actor,quote:passages.get(key),stance:note?.stance,evidence:[]};
    checks.push(check);
    if (!use || !text(actor) || !cast.has(actor)) {
      fail('actor',key,'Name the acting character and give the event a unique key. For a change without an actor, use environmental:true and list the witnesses.');
      continue;
    }
    if (!modes.includes(note?.stance)) {
      fail('required',key,'Classify what '+actor+' can know here. Use ordinary only for a line or action with no acquired premise.');
      continue;
    }
    const refs=list(note.evidence), prior=list(note.prior);
    const ordinary=note.stance==='ordinary';
    if (ordinary ? note.prior!==undefined || note.evidence!==undefined || note.unknown!==undefined || decisions.has(key) ||
        list(e.requires).some(k=>raw.get(k)?.witnesses!==undefined) :
      (!refs.length && !prior.length) || !explanation(note.unknown))
      fail('basis',key,'For a knowledge-dependent event cite the earlier evidence and what the actor still cannot know.');
    // Each relay must contain the detail. An independently witnessed second
    // display also counts. The ordinary access and time checks apply to both.
    for (const [literal,origin] of details) {
      if (!containsDetail(use.text,literal) || origin===key) continue;
      const source=events.get(origin);
      const conveyed=refs.some(r=>{
        const cue=raw.get(r?.source);
        return (r?.source===origin || observation(cue) || cue?.knowledge) && (note.stance!=='fact' || canConfirm(cue)) &&
          containsDetail(cue?.text,literal) && containsDetail(passages.get(r?.source),literal);
      });
      if (source.beat>use.beat || source.beat===use.beat && source.moment>=use.moment || !conveyed)
        fail('detail',key,'Trace the private detail to '+origin+' through witnessed evidence and actual dialogue.');
    }
    const sources=new Set();
    let confirmed=false;
    for (const ref of prior) {
      try {
        if (!resolvePrior) throw Error('Pin an approved memory edition.');
        const claim=resolvePrior(actor,ref,e.causalAt);
        const source=[claim.revision,claim.slot,claim.event].join(':');
        if (sources.has(source)) throw Error('Duplicate prior claim.');
        sources.add(source);
        if (claim.kind==='seen' || claim.kind==='correction' && claim.via==='seen') confirmed=true;
        check.evidence.push({source,via:'prior',quote:claim.text});
      } catch (error) { fail('prior',key,error.message); }
    }
    for (const ref of refs) {
      const prev=events.get(ref?.source), cue=raw.get(ref?.source);
      if (!prev || !text(ref?.source) || sources.has(ref.source) || prev.ambiguous || !list(e.requires).includes(ref.source) ||
          prev.beat>use.beat || prev.beat===use.beat && prev.moment>=use.moment) {
        fail('source',key,'Cite a distinct, earlier, performed prerequisite in requires. A simultaneous or future cue cannot inform this action.');
        continue;
      }
      sources.add(ref.source);
      if (!same(ref.quote,cue.text)) fail('quote',key,'Quote the entire source event '+ref.source+' verbatim, including any uncertainty or negation.');
      const seen=ref.via==='seen' && cue.kind==='action' && list(cue.witnesses).includes(actor);
      const heard=ref.via==='heard' && cue.kind==='dialogue' && !privateLine(cue) &&
        cue.to===actor && cast.has(cue.character) && cue.character!==actor;
      if (!seen && !heard) fail('access',key,actor+' needs a witnessed action or an audible line addressed to them at '+ref.source+'.');
      if ((seen || heard) && canConfirm(cue)) confirmed=true;
      check.evidence.push({source:ref.source,via:ref.via,quote:passages.get(ref.source)});
    }
    if (note.stance==='fact' && !confirmed)
      fail('certainty',key,'A question, guess, test or bluff may prompt a response. Also cite an observation or a grounded report that establishes the fact.');
    for (const m of motives.filter(m=>m?.at===key)) {
      if (actor!==m.actor || !sources.has(m.source))
        fail('motive',key,'The motive must cite the acting character and one of their evidenced sources.');
    }
    const observed=reviews.get(key);
    if (reading!==undefined) {
      const differs=observed ? rowDifferences(observed,check,refs,refs.length+prior.length) : ['no row from the reader'];
      check.supported=!differs.length;
      if (differs.length) fail('read',key,'The reader and the declaration differ: '+differs.join('; ')+'.');
    }
  }
  for (const m of motives) if (!text(m?.at) || !raw.has(m.at)) fail('motive',m?.at,'Locate the motive in the performance.');
  return {status:findings.length ? (strict?'revise':'unverified') : reading ? 'reviewed':'provisional',checks,findings};
}

function knowledgeReport(source,options) {
  let data;
  try { data=readContract(source); } catch { return; } // Structural errors belong to the scenario reader.
  return assessKnowledge(data,options);
}

function hasKnowledge(source) {
  try { return list(readContract(source).beats).some(b=>b?.item!=='CTA' && list(b?.events).some(marked)); }
  catch { return false; }
}

module.exports={assessKnowledge,knowledgeReport,hasKnowledge,explanation};
