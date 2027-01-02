#!/usr/bin/env node
'use strict';

/**
 * plan-shot-runs.js — planning-time dialogue timing, route-limit verification,
 * and co-staging review for both chat-only shot proposals and pre-board outlines.
 *
 * Usage (file-free chat proposal or pre-board check):
 *   node skills/storyboard/references/plan-shot-runs.js [--project <dir> | --episode <dir>] < proposal.json
 *
 * Never writes episode data or generates media.
 */

const fs = require('node:fs');
const path = require('node:path');
const acting = require('../../_shared/scene-acting.js');
const { hasVisualCutConstraint, visualBoundary } = require('./shot-moments.js');

const BOARD_LIMIT_SECONDS = 14;

const CONTINUOUS_TIME_RE = /^(?:continuous|immediately after(?:wards)?|same (?:moment|conversation)|바로 이어서|곧바로|직후|연속|같은 (?:순간|대화 중)|ngay (?:sau đó|lúc đó)|liên tục|continuación|en continu|続き|紧接着)$/iu;

const REACTION_LABEL_RE = /\b(?:startl\w*|shock\w*|react(?:s|ion|ing)?|expression|face|gasp\w*|flinch\w*|blink\w*|stare\w*|look(?:s|ing)? up|nod(?:s|ding)?)\b|놀라|당황|경악|충격|반응|표정|얼굴|움찔|시선/iu;
const BYSTANDER_LABEL_RE = /\b(?:bystanders?|onlookers?|witness(?:es)?|colleagues?|coworkers?|passers?by|background (?:people|person|staff)|neighboring desk)\b|주변|동료|옆자리|행인|목격자|구경꾼|배경\s*인물/iu;
const PROP_LABEL_RE = /\b(?:papers?|documents?|contracts?|sheets?|folders?|files?|envelopes?|notes?|letters?|cups?|trays?|phones?|bags?|pens?|keys?)\b|종이|서류|계약서|문서|봉투|메모|쪽지|컵|휴대폰|열쇠/iu;
const MICRO_TEXT_DETAIL_RE = /\b(?:printed date|effective date|expiration date|date on|fine print|small print|serial number|signature line|inscription|clasp|timestamp)\b|찍힌\s*날짜|계약\s*날짜|날짜\s*글자|작은\s*글씨|서명란|각인/iu;

const text = value => typeof value === 'string' && value.trim().length > 0;
const round3 = n => Math.round(n * 1000) / 1000;

function continuesTime(leftTime, rightTime) {
  if (!text(leftTime) || !text(rightTime)) return true;
  const a = leftTime.trim().toLowerCase(), b = rightTime.trim().toLowerCase();
  if (a === b) return true;
  return rightTime.split(/\s*[·,、/|]\s*|\s+[-–—]\s+/).some(part => CONTINUOUS_TIME_RE.test(part.replace(/[.!。]$/, '').trim()));
}

function samePlace(leftPlace, rightPlace) {
  if (!text(leftPlace) || !text(rightPlace)) return true;
  return leftPlace.trim().toLowerCase() === rightPlace.trim().toLowerCase();
}

function readJsonIfExists(file) {
  try {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { /* Caller reports unverified route when settings cannot be read. */ }
  return null;
}

function lookupAdapter(selection,input) {
  if (!selection?.engine) return;
  try {
    const adapter=require('../../../server/dist/timing-check.bundle.cjs');
    const fps=selection.fps ?? 24;
    const [row]=adapter.sceneVideoTiming({
      STORY:{shotVideoVersion:2,scenePlaceVersion:1,shotBoundaryVersion:input.shotBoundaryVersion},
      PRODUCTION:{videoModel:selection},
      STRUCTURE:{scenes:[{no:1,speakers:['a'],videoDirection:{fps}}]},
      SCENES:[{id:'s0001',scene:1,type:'points',duration:4,narration:[{speaker:'a',tts:'Test.',delivery:'on_screen'}]}],
    },path.resolve(input.episode ?? input.project ?? '.'));
    if (selection.tool && row?.tool!==selection.tool)
      return adapter.assessVideoDuration(selection.tool,{...selection,fps,frameRate:fps});
    return row;
  } catch { /* A standalone proposal can still declare its scenario without the installed plugin. */ }
}

function resolvePlanningRoute(input = {}) {
  const explicit = input.route && typeof input.route === 'object' ? input.route : null;
  let selection = explicit ? { ...explicit } : null;
  let source = explicit ? 'input.route' : null;

  if (!selection && text(input.episode)) {
    const epSnap = readJsonIfExists(path.resolve(input.episode, '.work/model-settings.json'));
    if (epSnap?.config?.models?.video) {
      selection = { ...epSnap.config.models.video };
      source = 'episode_snapshot';
    } else {
      let cursor=path.resolve(input.episode);
      while (cursor!==path.dirname(cursor)) {
        const proj=readJsonIfExists(path.join(cursor,'.social-flow/models.json'));
        if (proj) {
          if (proj.models?.video) { selection={...proj.models.video}; source='project_models'; }
          break;
        }
        cursor=path.dirname(cursor);
      }
    }
  }
  if (!selection && text(input.project)) {
    const proj = readJsonIfExists(path.resolve(input.project, '.social-flow/models.json'));
    if (proj?.models?.video) {
      selection = { ...proj.models.video };
      source = 'project_models';
    }
  }

  const adapter=lookupAdapter(selection,input);
  const maxSeconds=Number.isFinite(selection?.maxSeconds) && selection.maxSeconds>0 ? selection.maxSeconds : adapter?.maxSeconds ?? null;
  const tool=selection?.tool ?? adapter?.tool ?? null;
  const policy=selection?.joinVoice ?? adapter?.joinVoice;
  const voiceLimit=Number.isInteger(selection?.voiceLimit) && selection.voiceLimit>0 ? selection.voiceLimit : policy?.limit || null;
  const voiceMode=selection?.nativeAllDeliveries || input.nativeSpeech ? 'native_all' : selection?.voiceMode ?? policy?.mode;
  const verified = maxSeconds !== null;
  const effectiveMaxSeconds = verified ? Math.min(BOARD_LIMIT_SECONDS, maxSeconds) : BOARD_LIMIT_SECONDS;

  return {
    status: verified ? 'verified' : 'unverified',
    source,
    engine: selection?.engine ?? null,
    model: selection?.model ?? null,
    resolution: selection?.resolution ?? null,
    tool,
    maxSeconds,
    boardLimitSeconds: BOARD_LIMIT_SECONDS,
    effectiveMaxSeconds,
    provisionalCeiling: !verified,
    voiceLimit,voiceMode,
  };
}

function inferBeatRole(item) {
  if (text(item?.shot?.cutRole)) return item.shot.cutRole;
  if (text(item?.role)) return item.role.trim().toLowerCase();
  if (text(item?.cutRole)) return item.cutRole.trim().toLowerCase();
  if (item?.kind && ['dialogue', 'reaction', 'detail', 'insert', 'bystander', 'prop', 'action'].includes(item.kind)) {
    if (item.kind === 'action') {
      const label = [item.subject, item.text, item.summary].filter(Boolean).join(' ');
      if (BYSTANDER_LABEL_RE.test(label)) return 'bystander';
      if (PROP_LABEL_RE.test(label)) return 'prop';
      if (REACTION_LABEL_RE.test(label)) return 'reaction';
    }
    return item.kind;
  }
  const combined = [item?.subject, item?.summary, item?.text, item?.visible, item?.reason].filter(Boolean).join(' ');
  if (BYSTANDER_LABEL_RE.test(combined)) return 'bystander';
  if (MICRO_TEXT_DETAIL_RE.test(combined)) return 'detail';
  if (REACTION_LABEL_RE.test(combined) && !text(item?.speaker)) return 'reaction';
  if (PROP_LABEL_RE.test(combined) && !text(item?.speaker)) return 'prop';
  return text(item?.speaker) ? 'dialogue' : 'action';
}

function expandShot(shot,report) {
  const lines = shot.lines ?? shot.narration ?? (text(shot.dialogue ?? shot.speech)
    ? [{speaker:shot.speaker,text:shot.dialogue ?? shot.speech,spokenSeconds:shot.spokenSeconds,delivery:shot.delivery}] : []);
  const actions = shot.actions ?? shot.performance?.filter(e=>e.kind==='action') ?? [];
  const events = lines.map((line,i) => ({
    ...line, id:line.id || `${shot.id}-l${i+1}`, kind:'dialogue', speaker:line.speaker ?? shot.speaker,
  }));
  for (const [i,act] of actions.entries()) {
    // Only the shorthand action list defaults to the first line. On a
    // performance timeline an unbound action advances its own clock.
    const duringFirst = shot.actions && lines.length && act.concurrent !== false && act.durationSeconds == null && act.withGroup == null;
    const member = Number.isInteger(act.withGroup) && act.withGroup > 0 && act.withGroup <= lines.length
      ? events[act.withGroup-1]?.id : undefined;
    if (act.withGroup != null && (!member || act.concurrentWith && member!==act.concurrentWith)) {
      report('bad','cut_anchor_invalid',`${shot.id} action ${act.id ?? i+1} has an invalid or conflicting group ${act.withGroup}.`);
    }
    events.push({...act, id:act.id ?? act.key ?? `${shot.id}-a${i+1}`, kind:act.kind ?? 'action',
      concurrentWith:act.concurrentWith ?? member ?? (duringFirst ? events[0].id : undefined)});
  }
  // Preserve the actual performance order when a board supplied it.
  if (!shot.actions && shot.performance?.length) {
    const order = new Map();
    let action = 0;
    for (const [i,event] of shot.performance.entries()) {
      const index = event.kind === 'action' ? lines.length + action++ : event.group - 1;
      if (events[index]) order.set(events[index],i);
    }
    events.sort((a,b)=>(order.get(a) ?? Infinity) - (order.get(b) ?? Infinity));
  }
  if (!events.length) events.push({...shot,id:shot.id+'-e1',role:inferBeatRole(shot),
    durationSeconds:shot.actionSeconds ?? shot.durationSeconds ?? shot.duration});
  return events.map(e=>({...e,place:e.place ?? shot.place,time:e.time ?? shot.time}));
}

function normalizeEvent(ev, index, input) {
  const words = ev.text ?? ev.tts ?? ev.visible ?? ev.summary ?? '';
  const dialogue = ['dialogue','narration'].includes(ev.kind) || text(ev.speaker) && !['action','reaction','detail','insert'].includes(ev.kind);
  const speech = dialogue && text(words) ? acting.estimateSpeech(words,input.language)?.seconds : null;
  const lead = ev.leadInSeconds ?? ev.acting?.leadInSeconds ?? 0;
  const tail = ev.tailOutSeconds ?? ev.acting?.tailOutSeconds ?? 0;
  const concurrent = !!ev.concurrent || text(ev.concurrentWith);
  const duration = ev.durationSeconds ?? ev.seconds;
  const spoken = ev.spokenSeconds ?? ev.estimatedSeconds;
  const seconds = dialogue
    ? speech && Number.isFinite(lead) && lead >= 0 && Number.isFinite(tail) && tail >= 0
      ? Math.max(speech,Number.isFinite(spoken) ? spoken : 0) + lead + tail : null
    : Number.isFinite(duration) && duration > 0 ? duration : concurrent ? 0 : null;
  return {...ev,id:ev.id ?? 'e'+(index+1),text:words,role:inferBeatRole(ev),place:ev.place ?? input.place,time:ev.time ?? input.time,
    statedPlace:ev.place,statedTime:ev.time,
    kind:dialogue ? 'dialogue' : ev.kind ?? 'action',speaker:dialogue && text(ev.speaker) ? ev.speaker.trim() : null,
    delivery:ev.delivery ?? (dialogue ? 'on_screen' : null),lead:dialogue ? lead : 0,seconds,concurrent,
    cutKind:ev.boundaryBefore?.kind ?? ev.cutKind,keepCutReason:ev.boundaryBefore?.keepCutReason ?? ev.keepCutReason};
}

// Validate the partition before looking up a single proposed member. A silent
// timed owner still occupies its place between the preceding and following roots.
function normalizeProposal(input, report) {
  const shots = (input.proposedShots ?? input.shots ?? []).map((s,i)=>({...s,id:s.id || 's'+String(i+1).padStart(4,'0')}));
  const derived = !Array.isArray(input.events);
  const raw = derived ? shots.flatMap(shot=>{
    const rows=expandShot(shot,report);
    shot.eventIds=rows.map(e=>e.id);
    return rows;
  }) : input.events;
  let events = raw.map((ev,i)=>normalizeEvent(ev,i,input));
  const partition = shots.some(s=>s.eventIds !== undefined);
  const byId = new Map(), owners = new Map();
  const invalid = msg => report('bad','cut_event_mapping_invalid',msg);
  for (const event of events) {
    if (!text(event.id) || byId.has(event.id)) invalid(`Invalid or duplicate event id ${event.id}.`);
    byId.set(event.id,event);
  }
  if (shots.some(s=>!text(s.id)) || new Set(shots.map(s=>s.id)).size !== shots.length) invalid('Give every proposal a distinct id.');
  if (partition) {
    const roots = events.filter(e=>!e.concurrent);
    const ordered = [];
    let next = 0;
    for (const shot of shots) {
      if (shot.eventIds != null && !Array.isArray(shot.eventIds)) { invalid(`${shot.id} needs an eventIds list.`); continue; }
      if (!shot.eventIds?.length) {
        if (!(Number.isFinite(shot.duration) && shot.duration > 0) || shot.actions?.length || shot.lines?.length ||
            shot.narration?.length || shot.performance?.length || [shot.dialogue,shot.speech,shot.speaker].some(text)) {
          invalid(`${shot.id} has no events. Only a timed silent hold may omit them.`);
          continue;
        }
        let id = shot.id+'-e1';
        while (byId.has(id)) id+='_';
        const hold = normalizeEvent({id,kind:'action',durationSeconds:shot.duration},0,input);
        hold.synthetic = true;
        byId.set(id,hold);
        shot.eventIds=[id];
      }
      for (const id of shot.eventIds) {
        const e=byId.get(id);
        if (!e || owners.has(id)) { invalid(`${shot.id} references ${e?'duplicate':'unknown'} event ${id}.`); continue; }
        if (!e.concurrent && !e.synthetic && roots[next++] !== e) invalid(`${shot.id} moves ${id} out of performance order.`);
        owners.set(id,shot);
        ordered.push(e);
      }
    }
    for (const e of events) if (!owners.has(e.id)) invalid(`The proposal omits ${e.id}.`);
    events = ordered;
  } else if (shots.length) {
    report('warn','cut_restage_required','Map each proposal to its eventIds before comparing views. The raw timeline has no declared owners.',
      {shotIds:shots.map(s=>s.id),eventIds:events.map(e=>e.id)});
  }
  for (const e of events) {
    const anchor=byId.get(e.concurrentWith);
    if (e.concurrent && e.kind==='dialogue' || e.concurrentWith != null && (!text(e.concurrentWith) || !anchor || anchor.concurrent)) {
      report('bad','cut_anchor_invalid',`${e.id} must overlap an independent action or spoken line. Invalid anchor ${e.concurrentWith}.`);
    }
  }
  return {events,shots,partition,byId,owners,derived};
}

function voicedSpeakersOf(events,route) {
  const counted = e => route.voiceMode === 'native_all' || (route.voiceMode !== 'external' && e.delivery !== 'voiceover');
  return [...new Set(events.filter(e => e.kind==='dialogue' && e.speaker && counted(e)).map(e=>e.speaker))];
}

function incoming(view) {
  const boundary = view?.boundaryBefore;
  return {kind:boundary?.kind ?? view?.cutKind, reason:boundary?.reason ?? view?.reason ?? '',
    keep:boundary?.keepCutReason ?? view?.keepCutReason ?? ''};
}

function viewOf(shot,members) {
  const first = members.find(e=>!e.concurrent) ?? members[0];
  const roles = [...new Set(members.map(e=>e.role))];
  const role = shot.shot?.cutRole ?? shot.cutRole ?? shot.role ??
    (roles.includes('dialogue') ? 'dialogue' : roles[0] ?? inferBeatRole(shot));
  const required = shot.requiresRead || shot.moments?.some(m=>m.requiresRead) ||
    (['insert','detail'].includes(role) ? members.some(e=>e.requiresRead) : first?.requiresRead);
  return {...shot,role,requiresRead:!!required,place:shot.place ?? first?.place,time:shot.time ?? first?.time,
    ...visualBoundary({...shot,role,visible:shot.visible ?? first?.visible,requiresRead:!!required})};
}

// An attached action starts at speech onset. Its tail overlaps the spoken tail.
// Adjacent unbound actions can straddle two roots. Keep only the extrema for
// each duration carried to the next root, preserving the actions' order.
function elapsed(units,openEnd=false) {
  let states = new Map([[0,[0,0]]]);
  for (const [i,u] of units.entries()) {
    if (u.root.seconds == null) return null;
    const next = new Map();
    const flex = u.flex;
    const left = [u.fixed], right = [];
    for (const e of flex) left.push(Math.max(left.at(-1),e.seconds));
    right[flex.length]=0;
    for (let k=flex.length-1;k>=0;k--) right[k]=Math.max(right[k+1],flex[k].seconds);
    const start = units[i+1] === u.neighbor || openEnd && i===units.length-1 ? 0 : flex.length;
    for (const [carried,[low,high]] of states) {
      for (let split=start;split<=flex.length;split++) {
        const time = Math.max(u.root.seconds,u.root.lead + Math.max(carried,left[split]));
        const pending = right[split], prior = next.get(pending);
        next.set(pending,[Math.min(prior?.[0] ?? Infinity,low+time),Math.max(prior?.[1] ?? -Infinity,high+time)]);
      }
    }
    states=next;
  }
  return {min:Math.min(...Array.from(states.values(),s=>s[0])),max:states.get(0)[1]};
}

function coStageSuggestion(role) {
  if (role === 'reaction') {
    return 'If this reaction is the change the viewer must feel, compare a view of its own, an OTS where the listener dominates and a move that lands before the change, and keep the one where it wins the frame. Otherwise keep the listener in the shared view (`moments`).';
  }
  if (role === 'bystander') {
    return 'Stage the bystander in depth (`bystanders` / `backgroundAction`) inside the shared room framing instead of splitting a standalone bystander shot.';
  }
  if (role === 'prop' || role === 'detail' || role === 'insert') {
    return 'If this object settles the turn, compare an insert with a landing on it, and name in `keepCutReason` what the shared view hides, makes illegible or upstages. Otherwise keep the handling in the shared frame (`moments`).';
  }
  return 'Compare a hold, a move arriving before the cue and a separate view. Preserve the spoken delivery and give the strongest change priority.';
}

function performanceUnits(data, route, report) {
  const {events,owners,shots,byId,partition}=data;
  const units=[], roots=new Map(), byOwner=new Map(), views=new Map();
  const pending=new Set();
  const restage=(members,message,code='cut_restage_required')=>{
    const affected = [...new Set(members.filter(Boolean))];
    const shotIds = [...new Set(affected.map(e=>owners.get(e.id)?.id).filter(Boolean))];
    report('warn',code,message,{eventIds:affected.map(e=>e.id),...(shotIds.length ? {shotIds} : {})});
    for (const e of affected) pending.add(owners.get(e.id) ?? e);
  };
  for (const shot of shots) {
    byOwner.set(shot,[]);
    const members = partition ? shot.eventIds.map(id=>byId.get(id)) : [];
    views.set(shot,viewOf(shot,members));
  }
  // An overlap with a foreign anchor has a real picture owner, but no
  // independent clock. Retain that owner's slot while asking for staging.
  const add = (root,owner) => {
    const unit={root,owner,events:[root],fixed:0,flex:[],index:units.length};
    units.push(unit);
    roots.set(root.id,unit);
    if (owner) byOwner.get(owner).push(unit);
  };
  if (partition) {
    for (const shot of shots) {
      const rows=shot.eventIds.map(id=>byId.get(id));
      for (const e of rows) if (!e.concurrent) add(e,shot);
      if (!byOwner.get(shot).length) add(rows[0],shot);
    }
  } else {
    for (const e of events) if (!e.concurrent) add(e);
  }

  // Protect a view at its first root, independent of the displayed capacity
  // reason. Only an isolated object view owns an automatic return.
  for (const [i,u] of units.entries()) {
    const {root,owner}=u, previous=units[i-1];
    const view = views.get(owner);
    const first = view && byOwner.get(owner)[0]===u;
    u.place = root.statedPlace ?? owner?.place ?? root.place;
    u.time = root.statedTime ?? owner?.time ?? root.time;
    const eventBoundary = incoming(root), stated = first ? incoming(view) : {};
    const eventView=visualBoundary(root);
    const kind = stated.kind ?? eventBoundary.kind;
    const reason = stated.keep || eventBoundary.keep || stated.reason || eventBoundary.reason;
    const time = stated.kind==='time_cut' || eventBoundary.kind==='time_cut' ||
      !continuesTime(previous?.time,u.time);
    const place = !samePlace(previous?.place,u.place);
    const entrance = first && view.entrance || eventView.entrance && (!view || first);
    const returning = previous?.isolated && (!owner || previous.owner !== owner);
    u.isolated = view ? view.isolated : eventView.isolated;
    if (time || place || entrance || returning) {
      u.start = {kind:time ? 'time_cut' : kind ?? 'setup_cut',
        reason:reason || (time ? 'Time change.' : place ? 'Location change.' : returning ?
          'Return to the exchange after the isolated detail.' : 'Keep the decisive change legible.'),
        temporal:time || place,visual:!!(entrance || returning)};
    }
    if (owner && ((!first && (time || place || eventView.entrance)) ||
        !samePlace(owner.place,root.statedPlace) || !continuesTime(owner.time,root.statedTime))) {
      restage([root],`${owner.id} contains a separate time, place or protected view at ${root.id}. Mark its own boundary.`);
    }
    if (u.isolated && root.kind==='dialogue' && root.delivery==='on_screen') {
      restage([root],`An isolated detail cannot show the approved on-screen line ${root.id}. Rehearse the view without changing delivery.`);
    }
  }
  let before;
  const following=new Map();
  let after;
  for (let i=events.length-1;i>=0;i--) {
    const e=events[i];
    if (!e.concurrent) after=roots.get(e.id);
    else if (after?.owner===owners.get(e.id)) following.set(e,after);
  }
  for (const e of events) {
    if (!e.concurrent) { before=roots.get(e.id); continue; }
    const owner=owners.get(e.id), view=views.get(owner);
    const left=before?.owner===owner ? before : undefined, right=following.get(e);
    const anchor=e.concurrentWith ? roots.get(e.concurrentWith) : left ?? right;
    if (!anchor) {
      report('bad','cut_anchor_invalid',`${e.id} has no independent event to overlap.`);
      continue;
    }
    const requested=visualBoundary(e);
    const separate = e.cutKind==='time_cut' || !samePlace(anchor.place,e.statedPlace) || !continuesTime(anchor.time,e.statedTime) || requested.entrance &&
      (!view || requested.isolated && !view.isolated && (view.role!=='reaction' || text(e.keepCutReason) || !!e.cutKind) ||
        !requested.isolated && !view.entrance);
    if (owner !== anchor.owner || separate) {
      const back = requested.isolated ? units[(owner ? byOwner.get(owner).at(-1) : anchor).index+1]?.root.id : undefined;
      restage([anchor.root,e],`Rehearse ${e.cutKind==='time_cut'?'the time cut at':e.role} ${e.id} during ${anchor.root.id}${back?' and the return at '+back:''}. Keep the original line and delivery.`);
    }
    if (owner !== anchor.owner) {
      const slot=byOwner.get(owner)[0];
      if (slot.root!==e) slot.events.push(e);
      continue;
    }
    anchor.events.push(e);
    if (!e.concurrentWith && left && right && !separate) {
      if (right.start) {
        restage([left.root,e,right.root],`Place ${e.id} before or after the protected start at ${right.root.id}.`,'cut_overlap_review');
      } else {
        anchor.flex.push(e);
        anchor.neighbor=right;
        continue;
      }
    }
    anchor.fixed=Math.max(anchor.fixed,e.seconds);
  }
  const limit=route.effectiveMaxSeconds;
  for (const u of units) {
    const certain = Math.max(u.root.seconds ?? 0, u.root.lead + u.fixed, ...u.flex.map(e=>e.seconds));
    if (certain>limit+1e-9 && !u.root.concurrent) {
      report('bad','cut_unit_over_limit',`${u.root.id} and its simultaneous actions exceed ${limit}s. Restage the indivisible performance.`,
        {eventIds:u.events.map(e=>e.id)});
    }
  }
  for (const [shot,group] of byOwner) {
    if (!group.length || pending.has(shot)) continue;
    const clock=elapsed(group);
    if (!clock || clock.max<=limit+1e-9) continue;
    // A declared hold may intend one continuous gesture spanning two lines.
    // Compare that lower bound with the board's actual group clock.
    const rows=group.flatMap(u=>u.events);
    // A bound gesture cannot start earlier than its own line. In the
    // shorthand's unordered action list only, its onset may still be open.
    let base=0, lower=0;
    for (const u of group) {
      for (const e of u.events) if (e.concurrent) {
        const onset=data.derived && shot.actions && !e.concurrentWith ? group[0].root.lead : base+u.root.lead;
        lower=Math.max(lower,onset+e.seconds);
      }
      base+=u.root.seconds;
    }
    lower=Math.max(base,lower);
    if (clock.min<=limit+1e-9 || group.length>1 && lower<=limit+1e-9 && rows.some(e=>e.concurrent)) {
      restage(rows,`${shot.id} may take ${round3(lower)}–${round3(clock.max)}s. Time the gesture under each line before choosing a cut.`,'cut_overlap_review');
    }
  }
  for (const u of units) u.pending=pending.has(u.owner ?? u.root) || !partition && !!shots.length || u.root.seconds==null;
  return {units,byOwner,views};
}

function evaluateShots(data, performance, route, report) {
  const {shots,partition}=data, {byOwner,views}=performance;
  const limit=route.effectiveMaxSeconds;
  const evaluated=shots.map((shot,i)=>{
    const group=byOwner.get(shot), view=views.get(shot), members=group.flatMap(u=>u.events);
    const clock=partition && !group.some(u=>u.pending) ? elapsed(group) : null;
    const edge=incoming(view);
    if (clock && clock.min>limit+1e-9) {
      report('bad',limit<BOARD_LIMIT_SECONDS ? 'shot_over_route_limit' : 'shot_over_14s',
        `${shot.id} needs ${round3(clock.min)}s, exceeding the ${limit}s ceiling.`,{shotId:shot.id});
    }
    return {id:shot.id,eventIds:shot.eventIds ?? [],place:view.place ?? null,time:view.time ?? null,
      primaryRole:view.role,speakers:voicedSpeakersOf(members,route),performedSeconds:clock ? round3(clock.max) : null,
      typedDuration:shot.duration ?? null,effectiveSeconds:clock ? round3(clock.max) : null,
      cutKind:edge.kind ?? (i?'editorial_cut':'scene_start'),reason:edge.reason,keepCutReason:edge.keep,
      requiresRead:view.requiresRead,splitFromConcurrentAnchor:members.some(e=>e.concurrentWith && data.owners.get(e.concurrentWith)!==shot)};
  });
  const joins=[];
  let unnecessaryCuts=0, consecutive=0;
  for (let i=1;i<shots.length;i++) {
    const left=evaluated[i-1],right=evaluated[i];
    const l=byOwner.get(shots[i-1]),r=byOwner.get(shots[i]);
    const start=r[0]?.start;
    const clock=left.effectiveSeconds!=null && right.effectiveSeconds!=null ? elapsed([...l,...r]) : null;
    const voices=new Set([...left.speakers,...right.speakers]);
    let basis, suggestion;
    if (start?.temporal) basis='time_or_place_change';
    else if (route.voiceLimit && voices.size>route.voiceLimit) basis='route_voice_limit';
    else if (clock && clock.min>limit+1e-9) basis='route_duration_limit';
    else if (start?.visual) basis='visual_constraint';
    else if (!clock || clock.max>limit+1e-9) basis='timing_unresolved';
    else {
      basis='shared_staging_untested';
      suggestion=(text(right.keepCutReason) ?
        'Keep the proposed view for comparison. Which visible change would the shared frame hide or upstage? ' : '') +
        coStageSuggestion(right.primaryRole);
      unnecessaryCuts++;
      report('warn','co_stage_candidate',`${left.id} → ${right.id} (${round3(clock.max)}s, ${right.primaryRole}). ${suggestion}`,
        {fromShotId:left.id,toShotId:right.id,role:right.primaryRole});
    }
    consecutive=suggestion ? consecutive+1 : 0;
    if (consecutive===2) report('warn','fragmented_exchange_review',
      `Compare the consecutive cuts from ${evaluated[i-2].id} through ${right.id}. Keep each change that would lose the viewer's eye in one view.`);
    joins.push({from:left.id,to:right.id,verdict:suggestion?'co_stage_candidate':'keep',basis,
      combinedSeconds:clock ? round3(clock.max) : null,maxSeconds:limit,...(suggestion && {suggestion})});
  }
  return {shotCount:shots.length,unnecessaryCuts,shots:evaluated,joins};
}

function packRuns(units,route,report) {
  const runs=[], limit=route.effectiveMaxSeconds;
  let group=[], boundary;
  function flush(provisional=false) {
    if (!group.length) return;
    const clock=!provisional && !group.some(u=>u.pending) ? elapsed(group) : null;
    const members=group.flatMap(u=>u.events);
    const first=group[0];
    if (!clock && first.owner) {
      const order=new Map(first.owner.eventIds.map((id,i)=>[id,i]));
      members.sort((a,b)=>order.get(a.id)-order.get(b.id));
    }
    runs.push({runNo:runs.length+1,place:first.place ?? null,time:first.time ?? null,
      boundaryKind:boundary?.kind ?? (runs.length?'unresolved':'scene_start'),
      boundaryReason:boundary?.reason ?? (runs.length?'Resume after the unresolved performance.':'Open continuous camera run.'),
      eventIds:members.map(e=>e.id),speakers:voicedSpeakersOf(members,route),coStagedRoles:[...new Set(members.map(e=>e.role))],
      estimatedSeconds:clock ? round3(clock.max) : null,maxSeconds:limit,timingComplete:!!clock,
      ...(clock && clock.max-clock.min>1e-9 && {timingNote:`Allow ${round3(clock.min)}–${round3(clock.max)}s depending on the adjacent action's start.`})});
    group=[];
    boundary=undefined;
  }
  for (let i=0;i<units.length;i++) {
    const u=units[i];
    const previous=group.at(-1);
    if (u.start || previous && (previous.pending !== u.pending || u.pending && previous.owner !== u.owner)) flush();
    if (!group.length && i) boundary=u.start;
    if (u.pending) { group.push(u); continue; }

    let candidate=[...group,u];
    let clock=elapsed(candidate,true);
    const voice=route.voiceLimit && voicedSpeakersOf(candidate.flatMap(item=>item.events),route).length>route.voiceLimit;
    if (group.length && (voice || clock.min>limit+1e-9)) {
      flush();
      boundary={kind:'duration_cut',reason:voice ? `Route voice limit (${route.voiceLimit} speakers per call) reached.` :
        `The next complete performance would exceed ${limit}s.`};
      candidate=[u];
      clock=elapsed(candidate,true);
    }
    if (clock.max<=limit+1e-9) { group.push(u); continue; }

    // An action after this line may belong to the next one. Don't commit a
    // cut on the longer placement or certify the shorter one. Keep each
    // declared view visible while the author supplies the missing onset.
    if (u.flex.length && !u.neighbor.pending) {
      candidate.push(units[++i]);
    }
    const ids=candidate.flatMap(item=>item.events.map(e=>e.id));
    report('warn','cut_overlap_review',`${ids.join(', ')} may cross the ${limit}s limit. Place the action before choosing a cut.`,
      {eventIds:ids,shotIds:[...new Set(candidate.map(item=>item.owner?.id).filter(Boolean))]});
    group=[];
    for (const item of candidate) {
      if (group.length && group.at(-1).owner!==item.owner) flush(true);
      group.push(item);
    }
    flush(true);
  }
  flush();
  return runs;
}

function planShotRuns(input = {}) {
  const route=resolvePlanningRoute(input);
  const findings=[];
  const report=(level,code,message,extra={})=>findings.push({level,code,message,...extra});
  const data=normalizeProposal(input,report);
  const {events,shots}=data;
  const failed=()=>({status:'needs_timing',route,totalPerformedSeconds:null,recommendedRuns:[],findings});
  if (findings.some(f=>f.level==='bad')) return failed();
  if (route.status==='unverified') {
    report('warn','route_limit_unverified','Check the model duration and voice capacity before locking cuts. The provisional plan uses the 14s board ceiling.');
  } else if (events.some(e=>e.kind==='dialogue' && (!e.speaker || !['on_screen','off_screen','voiceover'].includes(e.delivery) ||
      !route.voiceMode && e.delivery==='voiceover')) || !route.voiceLimit && route.voiceMode!=='external' && voicedSpeakersOf(events,route).length>1) {
    report('warn','cut_capacity_unverified','Verify the speaker, delivery and voice capacity before relying on a combined request.');
  }
  const missing=events.filter(e=>e.kind==='dialogue' && e.seconds===null);
  const expectsSpeech=input.hasDialogue || shots.some(s=>/\b(?:dialogue|speaks?|says?|asks?|replies?|answers?|talks?)\b|대사|말한|묻는|답한|대화/iu.test(
    [s.summary,s.reason,s.text].filter(Boolean).join(' ')));
  if (missing.length || expectsSpeech && !events.some(e=>e.kind==='dialogue')) {
    report('bad','dialogue_timing_missing',`Supply exact words and valid timing for ${missing.map(e=>e.id).join(', ') || 'the dialogue'} before choosing cuts.`);
  }
  const untimed=events.filter(e=>e.kind!=='dialogue' && e.seconds===null);
  if (untimed.length || !events.length) report('warn','action_timing_unresolved',
    `Give ${untimed.map(e=>e.id).join(', ') || 'each independent action'} a duration or mark its overlap with a specific line.`);
  if (Number.isFinite(input.assumedAverageSeconds) || Number.isFinite(input.totalTargetSeconds) &&
      Number.isFinite(input.claimedShotCount) && !events.some(e=>e.seconds!==null)) {
    report('bad','average_split_guess','Time each line and overlapping action before choosing the shot count.');
  }
  const performance=performanceUnits(data,route,report);
  if (findings.some(f=>f.code==='cut_anchor_invalid')) return failed();
  const proposedEvaluation=shots.length ? evaluateShots(data,performance,route,report) : undefined;
  if (shots.length>=3 && shots.every(s=>s.duration>0 && s.duration===shots[0].duration) &&
      (!events.some(e=>e.kind==='dialogue') || proposedEvaluation.shots.some(s=>s.performedSeconds!==null &&
        Math.abs(s.typedDuration-s.performedSeconds)>1.2))) {
    report('warn','average_split_guess','The uniform durations disagree with the performance. Check the line and action timing.');
  }
  const invalid=findings.some(f=>f.code==='cut_unit_over_limit');
  const recommendedRuns=invalid ? [] : packRuns(performance.units,route,report);
  const complete=recommendedRuns.length && recommendedRuns.every(r=>r.timingComplete);
  const status=findings.some(f=>f.level==='bad') ? 'needs_timing' : findings.length || !complete ? 'review_cuts' : 'ready';
  return {status,route,totalPerformedSeconds:complete ? round3(elapsed(performance.units).max) : null,
    recommendedRuns,...(proposedEvaluation && {proposedEvaluation}),findings};
}

function parseCliArgs(argv) {
  const opts = {};
  let file = '-';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--project' && argv[i + 1]) opts.project = argv[++i];
    else if (arg === '--episode' && argv[i + 1]) opts.episode = argv[++i];
    else if (arg === '--language' && argv[i + 1]) opts.language = argv[++i];
    else if (!arg.startsWith('--')) file = arg;
  }
  return { opts, file };
}

if (require.main === module) {
  try {
    const { opts, file } = parseCliArgs(process.argv.slice(2));
    const raw = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
    const payload = JSON.parse(raw);
    const result = planShotRuns({ ...payload, ...opts });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (result.status === 'needs_timing') process.exitCode = 1;
  } catch (error) {
    process.stderr.write((error && error.message ? error.message : String(error)) + '\n');
    process.exitCode = 2;
  }
}

module.exports = {
  BOARD_LIMIT_SECONDS,
  hasVisualCutConstraint,
  resolvePlanningRoute,
  planShotRuns,
};
