'use strict';

// Author-only analysis. No pacing notes belong in the performance, a cold read or a render.
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {readContract,scenarioPrerequisites} = require('./scenario-v2.js');
const {orderedPerformance,performedMoments,storyPerformance,evidenceEnd,matchesEventQuote} = require('./story-performance.js');
const {estimateSpeech} = require('../../_shared/scene-acting.js');
const {playbackEntries} = require('./shot-direction.js');
const {timing} = require('./shot-moments.js');

const limits = {short_comedy:10,short_drama:15,fast_serial_drama:30,fantasy:30,mystery:30,romance:40,emotional_drama:60};
const sequenceLimits = Object.freeze({minimum:30,maximum:80});
// The project path, including production copies under an episode, owns the
// policy. Neither a missing scenario nor an editable genre can switch it off.
function cyclePolicy(directory) {
  if (!directory) return;
  const dir = path.resolve(directory);
  const canonical = fs.existsSync(dir) ? fs.realpathSync.native(dir) : dir;
  const scoped = /(?:^|[/\\])data[/\\]isekai-minimap[/\\]episodes[/\\][^/\\]+(?:[/\\]|$)/i;
  if (scoped.test(canonical) || scoped.test(dir))
    return {profile:'fantasy',...sequenceLimits};
}
const levels = ['micro','cycle','major'];
const text = s => typeof s === 'string' && !!s.trim();
const normalized = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const explains = s => text(s) && (s.match(/[\p{L}\p{N}]/gu)?.length ?? 0)>=2 &&
  !/^(?:unknown|noidea|unclear|idk|tbd|todo|ok|(?:잘)?(?:모름|모르겠(?:다|어요|습니다|음)|모릅니다|몰라요?|알수없(?:음|다|습니다|어요))|불명|미확인|unsure|idontknow)$/u.test(normalized(s));
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const positive = v => Number.isFinite(v) && v > 0;
const round = n => Math.round(n * 1e6) / 1e6;

function collect(data, plan, issue) {
  const estimates = plan.estimates ?? {};
  if (!object(estimates)) issue('estimates','estimates','Supply rehearsal seconds by event key.');
  const groups = [], byKey = new Map();
  for (const [i,beat] of data.beats.entries()) {
    if (beat?.item === 'CTA' && i === data.beats.length - 1) continue;
    if (!Array.isArray(beat?.events) || !beat.events.length) {
      issue('event',i+1,'Include every performed action and line.');
      continue;
    }
    let previous;
    for (const {e,moment,unresolvedTiming} of orderedPerformance(beat.events)) {
      if (!text(e?.key) || !text(e.text) || byKey.has(e.key) || unresolvedTiming ||
          !['action','dialogue','narration'].includes(e.kind)) {
        issue('event',e?.key || i+1,'Give each action and line a distinct key and resolve simultaneous speech.');
        continue;
      }
      if (previous !== moment) groups.push({keys:[],seconds:0,beat:i+1});
      previous = moment;
      const group = groups.at(-1);
      group.keys.push(e.key);
      const supplied = Object.hasOwn(estimates,e.key) ? estimates[e.key] : undefined;
      if (supplied !== undefined && !positive(supplied)) issue('estimates',e.key,'Rehearsal seconds must be positive.');
      const speech = e.kind === 'action' ? 0 : estimateSpeech(e.text,data.language)?.seconds;
      group.seconds = Math.max(group.seconds, speech || 0, positive(supplied) ? supplied : 0);
      byKey.set(e.key,{...e,passage:e.text,group});
    }
  }
  for (const key of Object.keys(estimates)) if (!byKey.has(key)) issue('estimates',key,'Unknown event in rehearsal.');
  if (!groups.length) issue('event','beats','No keyed performance to time.');
  return {groups,byKey};
}

// Use the same action passages and multi-shot speech spans as the promise review.
// Between landmarks in a continuous shot, apportion its run by rehearsal weights.
// This is an estimate. A measured edit supplies explicit event endpoints instead.
function storyEntries(board,includeBranding=false) {
  const cards = playbackEntries(board.SCENES || []).filter(row=>!row.unscheduled);
  if (includeBranding) return cards.filter(row=>row.s.type!=='outro');
  const outside = ({s}) => ['outro','branding'].includes(s.type) || ['cta','branding'].includes(s.beat);
  while (cards.length && outside(cards.at(-1))) cards.pop();
  while (cards.length && cards[0].s.type === 'branding') cards.shift();
  return cards;
}

function shotClocks(board, cards, issue, measured) {
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const clocks = [];
  for (const {s} of cards) {
    let clock = {};
    if (!measured) {
      try { clock = timing(s,scenes.get(s.scene),board.STORY?.language); }
      catch {
        // Keep the authored range visible for repair, without certifying the performance.
        if (positive(s.duration)) clock.seconds = s.duration;
        issue('performance',s.id,'Repair the shot performance clock.');
      }
    }
    const seconds = clock.seconds;
    clocks.push({s,source:clock.source,seconds:positive(seconds) ? seconds : 0,groups:[]});
  }
  return clocks;
}

function boardClock(data, board, groups, byKey, issue, measured = false, dir, views,flowTakes) {
  const {events} = scenarioPrerequisites(data.beats);
  const coverage = require('./scenario-continuity.js').promiseShots(board,[...byKey.keys()],events);
  const owners = new Map();
  const needsOffsets = measured && [...coverage.values()].some(row=>row.editedSpeech || row.editedAction);
  const clocks = shotClocks(board,storyEntries(board),measured ? ()=>{} : issue,measured && !needsOffsets);
  for (const [index,{s}] of clocks.entries()) {
    if (s.id && owners.has(s.id)) issue('placement',s.id,'Ambiguous shot ID in playback.');
    if (s.id) owners.set(s.id,index);
  }
  // A pacing estimate can allocate an untimed gesture within the remaining
  // shot. A blind read or a knowledge check needs proof the cue survived.
  const edits = [];
  let last = -1;
  for (const group of groups) {
    let end = -1;
    const shotIds = new Set();
    for (const key of group.keys) {
      const row = coverage.get(key);
      const ids = row?.shotIds ?? [row?.shotId];
      if (!row?.passages?.length || ids.some(id=>!owners.has(id))) {
        issue('placement',key,'Locate the actual action or spoken words in playback order.');
        continue;
      }
      if (row.editedSpeech || row.editedAction) edits.push({key,row});
      byKey.get(key).passage = row.passages.join(' ');
      ids.forEach(id=>shotIds.add(id));
      end = Math.max(end,owners.get(ids.at(-1)));
    }
    group.shots = [...shotIds];
    if (end < last) issue('order',group.keys[0],'Event ends before the previous change.');
    if (end >= 0) clocks[end].groups.push(group);
    last = end;
  }
  // Bind repeated quotes in playback order. The moment sets the next beat's
  // clock, but each action and line must survive the edit on its own.
  for (const {s,groups:placed} of clocks) {
    if (!s.performance?.length || (measured && !s.edit)) continue;
    const staged = performedMoments(board,s);
    let prior = -1;
    for (const group of placed) {
      const index = staged.findIndex((row,i)=>i>prior && row.events.some(e=>group.keys.some(k=>matchesEvent(e,byKey.get(k)))));
      if (index<0) continue;
      prior=index;
      const parts = staged[index].events;
      const ends = parts.map(evidenceEnd);
      // The next moment still starts after the tail, even when this line lands earlier.
      group.stageEnd = ends.every(positive) ? Math.max(...ends) : staged[index].end;
    }
  }
  // A measured endpoint supersedes rehearsal timing. Source offsets are still
  // needed to locate a staged cue inside the retained interval of a shared take.
  if (!measured || needsOffsets) resolvePlayback(board,clocks,dir,measured ? ()=>{} : issue,flowTakes);
  if (edits.length) {
    // The cut uses source time, while performed moments start at zero on each card.
    const local = {...board,SCENES:board.SCENES.map(s=>{
      const offset = clocks[owners.get(s.id)]?.sourceStart;
      return offset && s.edit?.out!=null ? {...s,edit:{...s.edit,in:Math.max(0,(s.edit.in??0)-offset),out:s.edit.out-offset}} : s;
    })};
    const retained = new Set(storyPerformance(local,{audienceOnly:true,estimateUntimedActions:true})
      .filter(row=>row.quote).map(row=>row.shot+':'+row.event));
    for (const {key,row} of edits) {
      if (row.editedSpeech?.some(ref=>!retained.has(ref.shot+':'+ref.event)))
        issue('trim',key,'Check the full line across the cut. The audience cannot hear every part of the cited sentence.');
      if (row.editedAction && !retained.has(row.editedAction.shot+':'+row.editedAction.event))
        issue('trim',key,'The edited shot omits the action that contains this passage.');
    }
  }
  if (measured) return clocks.map(c=>c.s.id);
  let time = 0;
  for (const clock of clocks) {
    const {s} = clock, start = s.edit?.out!=null ? (s.edit.in ?? 0)-(clock.sourceStart ?? 0) : s.edit?.in ?? 0;
    if (!positive(clock.edited)) continue;
    const weight = clock.groups.reduce((sum,g)=>sum+g.seconds,0);
    let used = 0;
    for (const group of clock.groups) {
      used += group.seconds;
      const end = group.stageEnd;
      if (positive(end)) {
        if (end <= start || end > start+clock.edited+1e-6)
          issue('trim',group.keys[0],'A performed change falls outside playback. Place it in the retained interval.');
        group.end = time + end-start;
      } else group.end = time + clock.edited*(weight ? used/weight : 1);
    }
    time += clock.edited;
    views?.push({view:s.id,end:time});
  }
  if (groups.some((g,i)=>g.end<=0 || (i && g.end<=groups[i-1].end)))
    issue('order','playback','Reconcile staged and estimated moments in playback order.');
  return time;
}

function resolvePlayback(board,clocks,dir,issue,flowTakes) {
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const sceneUnits = new Map();
  if (board.STORY?.shotVideoVersion) for (const c of clocks) {
    if (!positive(c.seconds) && c.groups.length && c.groups.every(g=>positive(g.seconds)))
      c.seconds = c.groups.reduce((total,g)=>total+g.seconds,0);
  }
  // A scene or generation part may own the only authored duration. Divide its
  // time among unstaged shots by rehearsal weight, and apply trims afterwards.
  if (!board.STORY?.shotVideoVersion) for (const scene of scenes.values()) {
    const rows = clocks.filter(c=>c.s.scene===scene.no && c.s.type!=='broll');
    if (!rows.length) continue;
    let units;
    try { units = require('./scene-parts.js').sceneParts(scene,rows.map(c=>c.s)); }
    catch { issue('placement',scene.no,'Repair invalid scene part boundaries.'); continue; }
    if (!units.length) units = [{shotIds:rows.map(c=>c.s.id)}];
    for (const [i,part] of units.entries()) {
      const dir = i ? scene.parts[i-1].videoDirection : scene.videoDirection;
      const total = dir?.h3Pacing?.seconds ?? dir?.durationSeconds;
      const members = rows.filter(c=>part.shotIds.includes(c.s.id));
      for (const member of members) sceneUnits.set(member,{members,dir});
      if (!positive(total)) continue;
      const free = members.filter(c=>!c.s.timeline && !positive(c.s.duration));
      if (!free.length) continue;
      const left = total - members.filter(c=>!free.includes(c)).reduce((n,c)=>n+c.seconds,0);
      const weights = free.map(c=>Math.max(c.seconds,c.groups.reduce((n,g)=>n+g.seconds,0)) || 1);
      const sum = weights.reduce((n,w)=>n+w,0);
      if (left <= 0) issue('unknown_time',scene.no,'The staged shots leave no time for the rest of this part.');
      else free.forEach((c,j)=>{ c.seconds = left*weights[j]/sum; });
    }
  }
  applyClipGrids(board,clocks,dir,issue,sceneUnits,flowTakes);
  const previousEnd = new Map();
  for (const clock of clocks) {
    const {s} = clock, start = s.edit?.in ?? 0;
    // Once a shared take is cut, every view needs an absolute source range.
    const shared = clock.sharedEdit;
    const end = shared ? s.edit?.out : s.edit?.out ?? clock.rendered ?? clock.seconds;
    const limit = shared ? clock.sourceSeconds : clock.rendered;
    if (!positive(clock.seconds) || !Number.isFinite(start) || start < 0 || !positive(end) || end <= start ||
        (limit!=null && end>limit+1e-6) || (shared && start<(previousEnd.get(clock.unit) ?? 0)-1e-6)) {
      issue('unknown_time',s.id,'Resolve this playback duration before verifying pacing.');
      continue;
    }
    if (shared) previousEnd.set(clock.unit,end);
    clock.edited = end-start;
  }
}

// A finished single-shot edit can be shorter than the estimated spoken line.
// Never apply a review clip to a new request, a pair or a shared source.
function reviewFile(dir,relative) {
  if (!dir || typeof relative !== 'string' || path.isAbsolute(relative) || !/\.(mp4|mov|m4v)$/i.test(relative)) return;
  try {
    const root=fs.realpathSync(dir);
    const file=fs.realpathSync(path.resolve(root,relative));
    if (!file.startsWith(root+path.sep)) return;
    const stat=fs.statSync(file,{bigint:true});
    if (stat.isFile()) return {file,key:stat.dev+'/'+stat.ino};
  } catch { /* A missing review file leaves the estimate in place. */ }
}

function reviewSeconds(file) {
  try {
    const seconds=Number(require('node:child_process').execFileSync('ffprobe',[
      '-v','error','-protocol_whitelist','file','-f','mov','-select_streams','v:0',
      '-show_entries','stream=duration','-of','csv=p=0',file
    ], {encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}));
    if (positive(seconds)) return seconds;
  } catch { /* Keep the performance estimate when no local video can be measured. */ }
}

function cycleClocks(board,dir,issue,flowTakes,cycles=[]) {
  const clocks = shotClocks(board,storyEntries(board,true),issue,false);
  const editShots = new Set(cycles.filter(q=>q.phase==='edit').flatMap(q=>q.shotIds));
  if (editShots.size) {
    const clips = board.SB_DOC?.shotReviewClips ?? {};
    const files = new Map(), counts = new Map();
    for (const [id,row] of Object.entries(clips)) {
      const ref = Array.isArray(row) && reviewFile(dir,row[1]);
      if (!ref) continue;
      files.set(id,ref);
      counts.set(ref.key,(counts.get(ref.key) ?? 0)+1);
    }
    flowTakes = new Map(flowTakes);
    for (const {s,source} of clocks) {
      if (!editShots.has(s.id) || source!=='speech_estimate' || s.edit?.out!=null || flowTakes.has(s.id)) continue;
      const ref = files.get(s.id);
      if (!ref || counts.get(ref.key)!==1) continue;
      const seconds = reviewSeconds(ref.file);
      if (seconds) flowTakes.set(s.id,seconds);
    }
  }
  resolvePlayback(board,clocks,dir,issue,flowTakes);
  return clocks;
}

function matchesEvent(e,event) {
  return e?.kind===event.kind && (e.key===event.key || normalized(e.text)===normalized(event.passage));
}

// A model can keep the camera running beyond a short line. A paired setup
// incurs one minimum. Explicit in/out points are applied after this step.
function playbackSettings(dir) {
  if (!dir) return {};
  const read = name => {
    const file = path.resolve(dir,'../.work',name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  };
  return {video:read('model-settings.json').config?.models?.video,groups:read('video-routing/state.json').shotGroups};
}

function applyClipGrids(board,clocks,dir,issue,sceneUnits,flowTakes) {
  const video = require('./shot-video.js');
  const {resolveVideoChoice} = require('./production-mode.js');
  const {adapters} = require('../../_shared/video-catalog.json');
  const {suppliedFootage} = require('./render-routing.js');
  const production = board.PRODUCTION || {}, settings = playbackSettings(dir);
  const snapshot = settings.video || board.REVIEW_VIDEO_SNAPSHOT || production.modelSettings?.models?.video;
  const pairs = new Map();
  const grouping = require('./shot-groups.js');
  for (const scene of board.STRUCTURE?.scenes || []) {
    const record = settings.groups?.[scene.no];
    if (!record) continue;
    try {
      for (const group of grouping.units(board,scene.no,record)) {
        if (group.shotIds.length !== 2) continue;
        // Recheck the boundary and creative basis before charging one minimum.
        grouping.view(board,scene.no,group.key,record);
        for (const id of group.shotIds) pairs.set(id,group);
      }
    } catch {
      issue('group_stale',scene.no,'Refresh the camera groups before relying on their durations.','warn');
    }
  }
  const seen = new Set();
  for (const row of clocks) {
    const card = row.s;
    const scene = board.STRUCTURE?.scenes?.find(s=>s.no===card.scene);
    if (seen.has(card)) continue;
    if (!video.isGeneratedShot(scene,card) || suppliedFootage(card)) {
      if (positive(row.seconds)) row.rendered = row.seconds;
      continue;
    }
    const pair = pairs.get(card.id);
    const part = sceneUnits.get(row);
    const unit = part?.members ?? (pair ? clocks.filter(c=>pair.shotIds.includes(c.s.id)) : [row]);
    unit.forEach(c=>seen.add(c.s));
    const flowSeconds = unit.length===1 && flowTakes?.get(card.id);
    if (positive(flowSeconds)) {
      row.rendered = flowSeconds;
      row.gridKnown = true;
      continue;
    }
    let selection;
    try { selection = resolveVideoChoice(production,card,snapshot).selection; }
    catch {
      if (part?.dir?.h3Pacing) selection = {engine:'astra-genai',model:'minimax-h3'};
      else {
        if (board.STORY?.shotVideoVersion)
          issue('model',card.id,'Model grid unavailable. Check estimated timing against the selected take.','warn');
        selection = {};
      }
    }
    const grid = selection.engine==='google-flow' ? {fps:24,min:72,max:360,step:24,offset:0} :
      adapters.find(a=>a.sceneRoute && a.engine===selection.engine)?.clipFrames?.[selection.model];
    if (unit.some(c=>suppliedFootage(c.s) || !video.isGeneratedShot(scene,c.s))) continue;
    if (unit.some(c=>!positive(c.seconds))) continue;
    const requested = unit.reduce((n,c)=>n+c.seconds,0);
    const budget = part?.dir?.h3Pacing?.seconds ?? part?.dir?.durationSeconds;
    const total = positive(budget) ? Math.max(budget,requested) : requested;
    // Older edits may store several independent files in one unplanned scene.
    if (!grid && !positive(budget) && !pair) continue;
    const rendered = video.takeSeconds(total,grid);
    if (grid && rendered*grid.fps>grid.max+1e-6) issue('duration',card.id,'The generation unit exceeds the selected model limit.');
    // A shared take has one tail. Only its last view can retain that tail.
    const sharedEdit = unit.length>1 && unit.some(c=>c.s.edit?.in!=null || c.s.edit?.out!=null);
    let offset = 0;
    for (const c of unit) {
      c.unit = unit;
      c.sharedEdit = sharedEdit;
      c.sourceStart = offset;
      c.sourceSeconds = grid || positive(budget) ? rendered : undefined;
      offset += c.seconds;
      c.gridKnown = !!grid;
      if (grid || total>requested) c.rendered = c.seconds + (c===unit.at(-1) ? rendered-requested : 0);
    }
  }
}

function measuredClock(input, hash, groups, byKey, issue) {
  if (!text(input.source) || hash !== input.scenarioSha256 || !object(input.ends) || !positive(input.durationSeconds)) {
    issue('measurement','source','Name the cut, match the current scenario SHA and provide event end times and narrative duration.');
    return 0;
  }
  for (const key of Object.keys(input.ends)) if (!byKey.has(key)) issue('measurement',key,'Unknown measured event.');
  let time = 0;
  for (const group of groups) {
    const ends = group.keys.filter(k=>Object.hasOwn(input.ends,k)).map(k=>input.ends[k]);
    if (!positive(ends[0]) || ends[0] <= time || ends[0] > input.durationSeconds || ends.some(n=>n !== ends[0]))
      issue('measurement',group.keys[0],'Supply increasing end seconds for every performed moment. Concurrent events share one endpoint.');
    group.end = time = ends[0];
  }
  return input.durationSeconds;
}

// The cost of waiting for the next choice is independent of the shot count.
// Keep simultaneous responses in a single performance and allow a long take.
function connections(plan,groups,byKey,reading,report,issue,disputed) {
  const answers=report.turns.filter(t=>t.level!=='micro');
  report.connectionStatus='unverified';
  if (plan.version!==undefined && ![1,2].includes(plan.version))
    issue('version','version','Use version 2 for new causal plans.');
  if (plan.links === undefined && reading?.links === undefined) {
    if (plan.version===2) issue('link','links','Link the opening motive and each answer to the action it causes.');
    return;
  }
  if (plan.version!==2) issue('version','version','A causal link map requires version 2.');
  const links=plan.links, seen=reading?.links;
  if (!Array.isArray(links) || (reading && !Array.isArray(seen))) {
    issue('link','links','Give the opening motive and each consequence. Ask the reader to locate them independently.');
    return;
  }
  const indices=new Map(groups.map((g,i)=>[g,i]));
  // Order dependencies by performed moment. A simultaneous reaction is
  // possible, a circular explanation is not.
  const active=new Set(), checked=new Set();
  const verify=event=>{
    if (checked.has(event.key)) return;
    active.add(event.key);
    const needs=event.requires ?? [];
    if (!Array.isArray(needs)) issue('cause',event.key,'List prerequisites by event key.');
    else for (const key of needs) {
      const prior=byKey.get(key);
      if (!prior || indices.get(prior.group)>indices.get(event.group) || active.has(key))
        issue('cause',event.key,'Use performed prerequisites in causal order without cycles. Check '+key+'.');
      else verify(prior);
    }
    active.delete(event.key);
    checked.add(event.key);
  };
  for (const event of byKey.values()) verify(event);
  const dependencies=key=>{
    const causes=new Set([key]);
    for (const k of causes) {
      const needs=byKey.get(k)?.requires;
      if (Array.isArray(needs)) for (const cause of needs) causes.add(cause);
    }
    return causes;
  };
  const expected=[null,...answers.filter(t=>byKey.get(t.at).group!==groups.at(-1)).map(t=>t.at)];
  const anchors=new Set(expected);
  for (const items of [links,seen].filter(Boolean)) {
    if (items.length!==expected.length || new Set(items.map(item=>item?.from)).size!==items.length ||
        items.some(item=>!object(item)||!anchors.has(item.from)))
      issue('link','links','Use one opening (from null) and one response per nonterminal cycle or major answer.');
  }
  report.links=[];
  for (const [i,from] of expected.entries()) {
    const link=links.find(l=>l?.from===from);
    const event=byKey.get(link?.at);
    const first=from===null, origin=first ? null : byKey.get(from).group;
    const stop=byKey.get(answers[i]?.at)?.group ?? groups.at(-1);
    if (!event || !text(link.because) || !text(link.at) || link.at===from ||
        (origin && indices.get(event.group)<indices.get(origin)) || indices.get(event.group)>indices.get(stop)) {
      issue('link',from ?? 'opening','Locate a visible motive or a distinct response by the next answer. A reaction can share the same moment.');
      continue;
    }
    let reaction;
    const witness=seen?.find(l=>l?.from===from);
    const cueKey=first ? link.cueAt ?? link.at : from;
    const cueEvent=byKey.get(cueKey);
    const next=answers[i]?.at;
    if (next && !dependencies(next).has(link.at))
      issue(first?'opening':'cause',link.at,'Show how this action leads to '+next+'. Include intermediate evidence and connect the performed prerequisites.');
    if (first) {
      if (cueEvent?.group!==groups[0] || !dependencies(link.at).has(cueKey))
        issue('opening',link.at,'Show the motive in the first performed moment. Link a separate opening cue to the first action.');
    }
    if (cueEvent && cueKey!==link.at) {
      const causes=dependencies(link.at);
      if (!causes.has(cueKey)) issue('cause',link.at,'The next action needs a performed cause. Connect its prerequisites back to '+cueKey+' or revise the story.');
      // The voice heard with a cue may supply information in that very
      // moment. Do not force the viewer to call it someone's response.
      const path=[...byKey.values()].filter(e=>e.key!==cueKey && causes.has(e.key) &&
        indices.get(e.group)>=indices.get(cueEvent.group) && indices.get(e.group)<=indices.get(event.group) &&
        dependencies(e.key).has(cueKey));
      const identified=path.find(e=>e.key===witness?.reaction?.at);
      reaction=identified ?? path.find(e=>e.group!==cueEvent.group) ?? event;
    }
    // Each requires entry is necessary. Adding a shortcut cannot excuse
    // an unreadable prerequisite. Incidental actions stay outside this path.
    const disputedPath=disputed.size ? [...dependencies(next ?? link.at)].filter(k=>disputed.has(k)) : [];
    const inherited=[], contested=[], previous=origin && disputedPath.length ? dependencies(from) : null;
    for (const key of disputedPath) {
      const earlier=previous?.has(key) && indices.get(byKey.get(key)?.group)<indices.get(origin);
      (earlier ? inherited : contested).push(key);
    }
    const conflict=contested.length>0;
    const confirmed=!!witness && !conflict && witness.at===link.at && witness.clarity==='clear' &&
      explains(witness.reason) && text(witness.quote) && matchesEventQuote(event.passage,witness.quote) &&
      (!first || explains(witness.motive)) && (witness.cueAt ?? (first ? witness.at : from))===cueKey &&
      !!cueEvent && matchesEventQuote(cueEvent.passage,witness.cue) &&
      (witness.reaction===undefined ? !reaction || reaction===event :
        !!reaction && witness.reaction?.at===reaction.key && matchesEventQuote(reaction.passage,witness.reaction.quote));
    if (reading && !confirmed)
      issue('connection',link.at,'The reader could not recover this motive or consequence from the cited performance. Repair the evidence before adding another cut.');
    const gap=e=>round(Math.max(0,(groups[indices.get(e.group)-1]?.end ?? 0)-(cueEvent?.group.end ?? 0)));
    const wait=gap(reaction ?? event);
    if (gap(event)>report.policy.micro)
      issue('delay',link.at,'Response after '+wait+'s. Cited action after '+gap(event)+'s. Locate the actual decision before shortening the reaction.','warn');
    report.links.push({from,at:link.at,because:link.because,wait,shots:event.group.shots,
      reaction:reaction?.key,decisionWait:gap(event),sharedChoice:cueKey===link.at || link.at===next,
      cueAt:cueKey,cue:cueEvent?.passage,choice:event.passage,...(reading && {confirmed,conflict,contested,inherited,seen:witness?.reason})});
  }
  report.connectionStatus=report.findings.some(f=>['pacing_version','pacing_opening','pacing_cause','pacing_link','pacing_connection'].includes(f.code))
    ? 'revise' : reading ? 'reviewed':'planned';
}

// Read the actual edit boundaries when supplied. A title or a new line over
// the same composition is not a return to another point of attention.
function pictureChanges(views,report,reading,issue,measured,planned,spans=[]) {
  if (!Array.isArray(views) || !views.length) {
    issue('views','views','List the visible compositions in playback order, including inserts within shots.');
    return;
  }
  const runs=[];
  let start=0;
  for (const item of views) {
    if (!text(item?.view) || !positive(item.end) || item.end<=start || item.end>report.seconds+1e-6) {
      issue('views','views','Use a stable view name and increasing end seconds, within the narrative duration.');
      return;
    }
    const view=item.view.trim();
    if ((item.continuous!==undefined && typeof item.continuous!=='boolean') ||
        (item.continuous && (runs.at(-1)?.view!==view || runs.at(-1)?.shot!==item.shot))) {
      issue('views','views','A continuation must extend the immediately preceding view.');
      return;
    }
    if (item.continuous) runs.at(-1).end=item.end;
    else runs.push({view,start,end:item.end,shot:item.shot});
    start=item.end;
  }
  if (Math.abs(start-report.seconds)>1e-6) {
    issue('views','views','Cover the full narrative edit, excluding the channel outro.');
    return;
  }
  const bursts=[];
  report.pictures={source:measured?'edit':'board',runs:runs.length,bursts,
    switches:runs.slice(1).map((row,i)=>({cut:i+1,view:row.view,time:row.start,shot:row.shot})),
    scope:report.timeline.length?'density_and_performance':'density_only'};
  // Compare the edit with the board by event, without imposing planned
  // seconds on a recut. An empty planned range can be a held composition.
  if (planned) {
    const comparison={boardChanges:Math.max(0,planned.length-1),editChanges:runs.length-1,differences:[]};
    let shot=0, view=0, begin=0;
    const positions=new Map(planned.map((id,i)=>[id,i]));
    const identifiers=runs.map(row=>row.shot ?? (positions.has(row.view) ? row.view : null));
    const unmapped=[...new Set(identifiers.filter(id=>id && !positions.has(id)))];
    if (unmapped.length) comparison.unmapped=unmapped;
    comparison.scope=unmapped.length?'partial':identifiers.every(text)?'order':identifiers.some(text)?'partial':'counts';
    const compare=(end,at,limit)=>{
      const before=shot, initial=view;
      while (view<runs.length && runs[view].start<end-1e-6) view++;
      shot=Math.max(shot,limit);
      const ids=identifiers.slice(initial,view);
      const changed=ids.some((id,i)=>id && id!==planned[before+i]);
      if (view-initial!==shot-before || changed) comparison.differences.push({at,start:begin,end,
        ...(changed && {shotIds:ids}),
        planned:planned.slice(before,shot),entered:runs.slice(initial,view).map(r=>r.view)});
      begin=end;
    };
    for (const group of report.timeline)
      compare(group.end,group.keys[0],Math.max(0,...group.shots.map(id=>positions.get(id)+1)));
    compare(report.seconds,null,planned.length);
    report.pictures.comparison=comparison;
  }
  // Flag clusters, never individual short shots. A clear action sequence
  // can survive this comparison if the viewer followed the change.
  const ranges=[];
  for (let i=0;i+3<runs.length;i++) {
    if (runs[i+3].start-runs[i].end>2.4+1e-6) continue;
    ranges.push([i,i+3]);
  }
  // A burst can also stretch across the full span of an unevenly cut line.
  let cursor=0;
  for (const end of report.timeline.length ? [...report.timeline.map(t=>t.end),report.seconds] : []) {
    const first=cursor;
    while (cursor<runs.length && runs[cursor].start<end-1e-6) {
      const row=runs[cursor];
      if (row.end>end+1e-6) break;
      cursor++;
    }
    // Review every switch inside an interrupted utterance, including an
    // isolated last return after a longer hold. Boundaries between utterances
    // belong to neither one's interior.
    const last=cursor-(cursor===runs.length || runs[cursor].start>=end-1e-6 ? 1 : 0);
    if (last-first>=2) ranges.push([first,last]);
  }
  // A line or sustained exchange may span several keyed actions.
  if (!Array.isArray(spans)) issue('views','spans','Supply performance spans in seconds.');
  else for (const span of spans) {
    if (!Number.isFinite(span?.start) || !positive(span.end) || span.start<0 ||
        span.end<=span.start || span.end>report.seconds+1e-6) {
      issue('views','spans','Place the uninterrupted performance inside the cut.');
      continue;
    }
    const first=runs.findIndex(r=>r.end>span.start+1e-6),last=runs.findLastIndex(r=>r.start<span.end-1e-6);
    if (first>=0 && last-first>=2) ranges.push([first,last]);
  }
  for (const [first,last] of ranges.sort((a,b)=>a[0]-b[0])) {
    const previous=bursts.at(-1);
    if (previous && first<previous.last) previous.last=Math.max(last,previous.last);
    else bursts.push({first,last});
  }
  // A viewer can object to a single cut even where density found no cluster.
  for (const item of Array.isArray(reading?.pictures)?reading.pictures:[]) {
    if (item?.clarity!=='unclear' || !Number.isInteger(item.cut) || !runs[item.cut] || item.cut<1 ||
        bursts.some(b=>b.first+1===item.cut)) continue;
    bursts.push({first:item.cut-1,last:item.cut,reported:true});
  }
  const described=new Set(), patterns=new Set(), consequences=new Set(), differences=new Set();
  for (const b of report.pictures.bursts) {
    const slice=runs.slice(b.first,b.last+1);
    b.start=round(slice[0].end); b.end=round(slice.at(-1).start);
    b.views=slice.map(row=>row.view);
    b.at=report.timeline.find(g=>g.end>b.start+1e-6)?.keys[0];
    b.cut=b.first+1;
    const response=Array.isArray(reading?.pictures) && reading.pictures.find(item=>item?.cut===b.cut);
    const evidence=response?.switches;
    if (response && response.clarity==='clear' && explains(response.reason) && Array.isArray(evidence) &&
        evidence.length===slice.length-1 && slice.slice(1).every((row,i)=>{
          const entry=evidence[i];
          if (entry?.view!==row.view || (measured && !(Number.isFinite(entry.time) &&
              entry.time>=row.start && entry.time<row.end))) return false;
          if (![entry.cue,entry.change,entry.withoutCut].every(explains)) return false;
          const notes=[entry.cue,entry.change,entry.withoutCut].map(normalized);
          const pattern=JSON.stringify([entry.cue,entry.change,entry.withoutCut].map(s=>
            normalized(s.replace(/\s+[a-z]$/i,'')).replace(/\p{N}/gu,'')));
          const signature=JSON.stringify(notes);
          if (notes.some(n=>!n) || new Set(notes).size!==3 || described.has(signature)) return false;
          described.add(signature);
          const effect=JSON.stringify(notes.slice(1).map(value=>value.replace(/\p{N}/gu,'')));
          const difference=normalized(entry.difference).replace(/\p{N}/gu,'');
          if (patterns.has(pattern) || consequences.has(effect)) {
            if (!explains(difference) || differences.has(difference) || notes.includes(difference)) return false;
          }
          if (difference) differences.add(difference);
          patterns.add(pattern);
          consequences.add(effect);
          return true;
        })) {
      b.reason=response.reason;
      b.evidence=evidence;
    }
    else {
      if (response?.clarity==='unclear') b.objection=response.reason;
      issue('attention',b.at ?? 'end','Cuts from '+b.start+' to '+b.end+'s. Compare the unbroken action. Cite a distinct cue, change and loss for each '+(measured?'timed switch.':'board shot ID.'),
        response || (reading && (measured || report.version===2)) ? 'bad':'warn');
    }
  }
  if (reading?.pictures && (!Array.isArray(reading.pictures) ||
      new Set(reading.pictures.map(p=>p?.cut)).size!==reading.pictures.length ||
      reading.pictures.some(p=>!report.pictures.bursts.some(b=>b.first+1===p?.cut))))
    issue('attention','views','Match each reader judgment to one current cluster of cuts.');
}

function analysePacing(data,{board,measurement,scenarioSha256,reading,required=false,dir,flowTakes}={}) {
  const plan = data?.pacing;
  if (plan === undefined && !measurement) return;
  const findings = [];
  const issue = (code,key,what,level='bad') => findings.push({level,code:'pacing_'+code,where:'pacing.'+key,what});
  if (!object(plan) || !text(plan.profile) || !Object.hasOwn(limits,plan.profile) || !Array.isArray(data.beats)) {
    issue('profile','profile','Choose a pacing profile and supply scenario beats.');
    return {status:'revise',findings};
  }
  const channel = cyclePolicy(dir);
  const max = channel?.maximum ?? limits[plan.profile];
  const policy = {micro:10,cycle:max,major:90,...(channel ? {cycleMinimum:channel.minimum} : {target:Math.round(22*max/30)})};
  const clock = measurement ? 'measured' : board ? 'board_estimate' : 'rehearsal';
  const report = {profile:plan.profile,policy,clock,scenarioSha256,findings,windows:[],turns:[],echoes:[]};
  if (plan.version!==undefined) report.version=plan.version;
  const finish = () => ({...report,status:findings.some(f=>f.level==='bad') ? 'revise' : reading ? 'reviewed' : 'provisional'});
  const {groups,byKey} = collect(data,plan,issue);
  if (findings.length) return finish();
  let elapsed = 0;
  const views=[];
  let planned;
  if (measurement) {
    if (board) planned=boardClock(data,board,groups,byKey,issue,true,dir);
    elapsed = measuredClock(measurement,scenarioSha256,groups,byKey,issue);
    report.source = measurement.source;
  } else {
    for (const g of groups) {
      if (!positive(g.seconds)) issue('unknown_time',g.keys[0],'Rehearse this moment. Supply seconds in pacing.estimates.');
      g.end = elapsed += g.seconds;
    }
    if (board) elapsed = boardClock(data,board,groups,byKey,issue,false,dir,views,flowTakes);
  }
  if (findings.some(f=>f.level==='bad')) return finish();
  // Compare actual exposure with rehearsal even when the board has distributed
  // several events proportionally into a shorter take. Concurrent keys share time.
  if (measurement || board) {
    let previous = 0;
    for (const group of groups) {
      const available = group.end - previous;
      // Speech already has onset and tail checks. A shorter pause alone loses no evidence.
      const visual = Math.max(0,...group.keys.map(k=>byKey.get(k)?.kind === 'action' ? plan.estimates[k] : 0).filter(positive));
      if (available + 1e-6 < visual)
        issue('compression',group.keys[0],group.keys.join(' + ') + ' has ' + round(available) +
          's against ' + round(visual) + 's rehearsed. Check the visible clue and response at playback speed before accepting a shorter cut.','warn');
      previous = group.end;
    }
  }
  report.seconds = round(elapsed);
  report.timeline = groups.map(g=>({keys:g.keys,end:round(g.end),beat:g.beat,shots:g.shots}));
  const observations = new Map(), cited = new Set(), disputed = new Set();
  if (reading && (!Array.isArray(reading.observations) || (reading.holds != null && !Array.isArray(reading.holds)))) {
    issue('read','reader','Provide observations and any holds as lists.');
    return finish();
  }
  if (required && !reading) issue('read','reader','Compare the current performance with a fresh pacingRead before completion.');
  for (const item of reading?.observations ?? []) {
    if (!object(item)) { issue('evidence','reader','Missing observation.'); continue; }
    const event = byKey.get(item.at);
    if (!event || observations.has(item.at) || !matchesEventQuote(event.passage,item.quote) || !text(item.reading))
      issue('evidence',item.at,'Quote the current performed event once and give the viewer’s interpretation.');
    else {
      observations.set(item.at,item);
      if (!explains(item.reading)) {
        disputed.add(item.at);
        issue('evidence',item.at,'Keep the first response. An unanswered interpretation cannot establish a change.');
      }
      if (item.level==='unclear' || ['lost','unclear'].includes(item.engagement))
        disputed.add(item.at);
      // Negative evidence is actionable even where the writer planned no turn.
      if (item.impression && item.impression!=='open') {
        issue('exposed',item.at,'The reader reported an early or unclear reveal.');
        disputed.add(item.at);
      }
      if (item.delivery && item.delivery!=='landed') {
        issue('delivery',item.at,'Repair the observed acting or sound before crediting this turn.');
        disputed.add(item.at);
      }
      if (item.payoff && item.payoff!=='reinterpreted') {
        issue('reinterpretation',item.at,'The reader could not reinterpret the earlier cue.');
        disputed.add(item.at);
      }
    }
  }
  function observation(key) {
    cited.add(key);
    if (reading && !observations.has(key)) issue('missing_read',key,'The independent reader did not locate this change.');
    return observations.get(key);
  }
  // A prerequisite can explain the result without explaining the person's
  // decision. Keep the actor's evidence separate from audience knowledge.
  report.motives=[];
  const checkedChoices=new Set();
  if (plan.motives!==undefined && (!Array.isArray(plan.motives) || !plan.motives.length))
    issue('motive','motives','Locate the decision and the earlier evidence available to the person who acts.');
  const motives=Array.isArray(plan.motives) ? [...plan.motives] : [];
  const moment=row=>byKey.get(row?.at)?.group.end ?? Infinity;
  for (const row of motives.sort((a,b)=>moment(a)-moment(b))) {
    const action=byKey.get(row?.at), source=byKey.get(row?.source);
    if (!action || checkedChoices.has(row.at) || !source || source.group.end>=action.group.end ||
        !text(row.actor) || row.actor!==action.character || !Array.isArray(action.requires) || !action.requires.includes(row.source) ||
        ![row.goal,row.access,row.unknown,row.withoutSetup].every(explains) ||
        normalized(row.access)===normalized(row.unknown)) {
      issue('motive',row?.at ?? 'motives','Cite an earlier prerequisite the acting character could perceive. Separate the goal, access, uncertainty and the simpler action.');
      continue;
    }
    checkedChoices.add(row.at);
    const seen=observation(row.at)?.choice;
    const earned=seen?.verdict==='earned' && seen.source===row.source &&
      matchesEventQuote(source.passage,seen.quote) && !disputed.has(row.source) && !disputed.has(row.at) &&
      [seen.goal,seen.access,seen.unknown,seen.withoutSetup].every(explains) &&
      new Set([seen.goal,seen.access,seen.unknown,seen.withoutSetup].map(normalized)).size===4;
    if (reading && !earned) {
      issue('motive',row.at,'The viewer could not justify this action from the actor’s knowledge. Test the version without the setup before adding a cue.');
      disputed.add(row.at);
    }
    report.motives.push({at:row.at,actor:row.actor,source:row.source,evidence:source.passage,
      action:action.passage,goal:row.goal,access:row.access,unknown:row.unknown,withoutSetup:row.withoutSetup,
      shots:action.group.shots,seen,earned:reading ? earned : undefined});
  }
  for (const [key,item] of observations) {
    if (item.choice && !checkedChoices.has(key)) {
      issue('motive',key,'Reconcile this independent objection or extra decision with the plan.');
      disputed.add(key);
    }
  }
  report.motiveStatus=!report.motives.length ? 'unverified' : findings.some(f=>f.code==='pacing_motive')
    ? 'revise' : reading ? 'reviewed' : 'provisional';
  const directions = new Set();
  report.performances = [];
  if (plan.performances !== undefined && !Array.isArray(plan.performances))
    issue('performance','performances','Give one direction per pivotal exchange.');
  for (const p of Array.isArray(plan.performances) ? plan.performances : []) {
    const event = byKey.get(p?.at);
    if (!event || directions.has(p.at) || !['action','insert','reaction','sound','music','silence','dialogue'].includes(p.via) ||
        ![p.trigger,p.intent,p.cue,p.response,p.withoutLine].every(text)) {
      issue('performance',p?.at || 'performances','Anchor the trigger, intent, cue, response and line-removal test to a unique event.');
      continue;
    }
    directions.add(p.at);
    const seen = observation(p.at);
    if (reading && (seen?.delivery !== 'landed' || !explains(seen?.noticed) || ['unclear','repeat'].includes(seen?.level))) {
      issue('delivery',p.at,'Check what the viewer actually saw or heard. Repair a missing, explained or telegraphed cue.');
      disputed.add(p.at);
    }
    report.performances.push({at:p.at,via:p.via,trigger:p.trigger,intent:p.intent,cue:p.cue,response:p.response,
      withoutLine:p.withoutLine,shots:event.group.shots,noticed:seen?.noticed,delivery:seen?.delivery});
  }
  const plants = new Set(), payoffCounts = new Map();
  for (const e of Array.isArray(plan.echoes) ? plan.echoes : [])
    payoffCounts.set(e?.payoff,(payoffCounts.get(e?.payoff) ?? 0)+1);
  if (plan.echoes !== undefined && !Array.isArray(plan.echoes)) issue('echo','echoes','Supply an array of plants and payoffs.');
  for (const echo of Array.isArray(plan.echoes) ? plan.echoes : []) {
    const a = byKey.get(echo?.plant), b = byKey.get(echo?.payoff);
    if (!a || !b || a.group.end >= b.group.end || plants.has(echo.plant) ||
        ![echo.first,echo.truth,echo.performance].every(text) || normalized(echo.first) === normalized(echo.truth)) {
      issue('echo',echo?.plant || 'echoes','Link a unique plant to a later payoff with distinct readings and a playable cue.');
      continue;
    }
    plants.add(echo.plant);
    const first = observation(echo.plant), later = observation(echo.payoff);
    const truth = normalized(echo.truth);
    if (normalized(a.passage) === truth || (reading && (first?.impression !== 'open' ||
        ['unclear','repeat'].includes(first?.level) || normalized(first?.reading) === truth))) {
      issue('exposed',echo.plant,'The first impression must leave the intended mystery open. Check the line, acting and score.');
      disputed.add(echo.plant);
    }
    const shared = payoffCounts.get(echo.payoff) > 1;
    const entries = Array.isArray(later?.rereads) ? later.rereads : [];
    const unique = entries.filter(row=>row?.plant===echo.plant);
    const revised = shared ? unique[0] : later;
    if (reading && (revised?.payoff !== 'reinterpreted' || ['unclear','repeat'].includes(later?.level) ||
        (shared && (unique.length!==1 || entries.length!==payoffCounts.get(echo.payoff) ||
          entries.some(row=>row!==revised && normalized(row?.reread)===normalized(revised?.reread)))) ||
        !explains(revised?.reread) || normalized(revised.reread) === normalized(first?.reading))) {
      issue('reinterpretation',echo.payoff,'Check the first impression against what the payoff changes.');
      disputed.add(echo.payoff);
    }
    report.echoes.push({plant:echo.plant,payoff:echo.payoff,first:echo.first,truth:echo.truth,
      performance:echo.performance,seen:first?.reading,reread:revised?.reread});
  }
  if (!Array.isArray(plan.turns) || !plan.turns.length) issue('turns','turns','Give each local question an observable answer.');
  const accepted = new Map(), changes = new Set(), evidence = new Set(), readings = new Set(), answers = new Set();
  let previous = -1;
  for (const turn of Array.isArray(plan.turns) ? plan.turns : []) {
    const event = byKey.get(turn?.at);
    if (!event || !levels.includes(turn.level) || !text(turn.change) || event.group.end <= previous) {
      issue('turn',turn?.at || 'turns','Anchor one change per moment in increasing performance order.');
      continue;
    }
    previous = event.group.end;
    const local = turn.level !== 'micro';
    if (local && (![turn.question,turn.stakes,turn.answer].every(text) ||
        (event.group !== groups.at(-1) && !text(turn.next))))
      issue('interest',turn.at,'Name the live question, the stake, the answer and the next consequence.');
    const seen = observation(turn.at);
    const change = normalized(turn.change), cue = normalized(event.passage);
    const meaning = normalized(seen?.reading), answer = normalized(turn.answer);
    const repeated = changes.has(change) || evidence.has(cue) || (meaning && readings.has(meaning)) ||
      (local && answers.has(answer));
    const mismatch = seen && (seen.level !== turn.level || seen.engagement === 'lost' ||
      seen.engagement === 'unclear' || (local && (!explains(seen.interest) || seen.engagement !== 'invested')));
    const supported = !event.group.keys.some(k=>disputed.has(k)) && (!reading || !!seen) && !mismatch && (!repeated || explains(seen?.difference));
    if (mismatch) issue('reader_disagrees',turn.at,'Reader saw a different effect. Rework the cue or reclassify the turn.');
    if (repeated && !explains(seen?.difference)) issue('repeat',turn.at,'Repeated evidence needs a reader-cited difference in consequence.');
    if (supported) accepted.set(event.group,turn);
    changes.add(change); evidence.add(cue);
    if (meaning) readings.add(meaning);
    if (local) answers.add(answer);
    report.turns.push({at:turn.at,level:turn.level,seconds:round(event.group.end),shots:event.group.shots,
      change:turn.change,question:turn.question,stakes:turn.stakes,answer:turn.answer,next:turn.next,
      supported,seen:seen?.reading,interest:seen?.interest});
  }
  report.unplanned = [];
  for (const [key,seen] of observations) {
    if (!cited.has(key)) {
      report.unplanned.push({at:key,level:seen.level,reading:seen.reading,quote:seen.quote,shots:byKey.get(key)?.group.shots});
      issue('unplanned',key,'Reader observed '+seen.level+' outside the plan. Compare this passage with a shorter cut.','warn');
    }
    if (['lost','unclear'].includes(seen.engagement))
      issue('interest',key,'The reader lost the thread here. Revisit the stake or cut this delay.');
  }
  if (![...accepted.values()].some(t=>t.level!=='micro')) issue('unanswered','turns','No witnessed local or major answer.');
  const holds = new Set(reading?.holds ?? []);
  for (const [i,level] of levels.entries()) {
    let start = 0, from = null;
    const close = (end,to,partial) => {
      const seconds = round(end-start), limit = policy[level], over = seconds > limit;
      const row = {level,from,to,seconds,limit,partial,over};
      const scoped = channel && level==='cycle';
      // A closing reaction after the last answer does not start another complete cycle.
      if (scoped && !partial && seconds<channel.minimum) {
        row.under = true;
        issue('cycle_minimum',from || 'start',(from || 'Start')+' → '+to+' · '+seconds+
          's is under '+channel.minimum+'s. Develop the attempt or combine related turns.');
      }
      const tooLong = scoped && over;
      if (tooLong) issue('cycle_maximum',from || 'start',(from || 'Start')+' → '+to+' · '+seconds+
        's exceeds '+channel.maximum+'s. Show an earlier consequential choice.');
      if (over || scoped && holds.size) {
        const hold = [...holds].find(h=>h?.level===level && h.from===from && h.to===to);
        const cue = byKey.get(hold?.at);
        const tail = partial && cue?.group === groups.at(-1) && cue.group.end === start;
        if (hold && cue && (cue.group.end > start || tail) && cue.group.end <= end &&
            matchesEventQuote(cue.passage,hold.quote) && explains(hold.reason)) {
          holds.delete(hold);
          if (over && !tooLong) row.exception = hold.reason;
        } else if (over && !tooLong) {
          const advice = ['Compare a shorter version or show a change.','Rewrite this local cycle.','Restructure this stretch around a consequential payoff.'][i];
          issue(level,from || 'start', (from || 'Start')+' → '+to+' · '+seconds+'s > '+limit+'s. '+advice,i ? 'bad':'warn');
        }
      }
      if (end > start) report.windows.push(row);
      start = end; from = to;
    };
    const answers = [...accepted].filter(([,turn])=>levels.indexOf(turn.level)>=i);
    for (const [group,turn] of answers) {
      // The cycle map assigns the closing reaction to the last choice. Keep
      // the witnessed turn at its actual time and include the tail in its budget.
      const finalCycle = channel && level==='cycle' && group===answers.at(-1)[0];
      close(finalCycle ? elapsed : group.end,turn.at,false);
    }
    if (elapsed > start) close(elapsed,groups.at(-1).keys.at(-1),true);
  }
  if (holds.size) issue('hold','holds','Match each held reaction to one overrun and quote evidence inside it.');
  report.longest = report.windows.filter(w=>w.level==='micro').sort((a,b)=>b.seconds-a.seconds).slice(0,3);
  connections(plan,groups,byKey,reading,report,issue,disputed);
  if (measurement) {
    const {source,durationSeconds,editSha256,ends,views:edit}=measurement;
    report.editRevision=createHash('sha256').update(JSON.stringify([scenarioSha256,source,durationSeconds,
      editSha256,Object.entries(ends).sort(([a],[b])=>a.localeCompare(b)),
      Array.isArray(edit) ? edit.map(v=>[v?.view,v?.end,!!v?.continuous,v?.shot]) : null,
      planned,report.timeline.map(row=>row.shots),measurement.spans?.map?.(s=>[s?.start,s?.end]),
      [...byKey.values()].map(e=>e.passage)])).digest('hex');
    if (edit!==undefined && reading && (!text(reading.readerId) || reading.editRevision!==report.editRevision ||
        !/^[a-f0-9]{64}$/.test(editSha256 ?? '')))
      issue('revision','views','Supply the media SHA, reader ID and the edit revision from the measurement before attaching the blind account.');
  }
  if (measurement?.views!==undefined || views.length)
    pictureChanges(measurement?.views ?? views,report,reading,issue,!!measurement,planned,measurement?.spans);
  else if (measurement) {
    report.pictures={source:'unverified',bursts:[]};
    issue('views','views','Timing only. Include the actual views to check interruptions inside a storyboard shot.',
      reading?.pictures || plan.version===2 ? 'bad':'warn');
    if (reading && !findings.some(f=>f.level==='bad')) return {...report,status:'provisional'};
  } else if (reading?.pictures) issue('views','views','Provide the current view list before attaching picture observations.');
  return finish();
}

function pacingReport(source,options={}) {
  const policy = cyclePolicy(options.dir);
  let data;
  try { if (source) data = readContract(source); } catch { /* Report a missing plan on required channels. */ }
  if (policy && (data?.pacing?.version !== 2 || data.pacing.profile !== policy.profile))
    return {status:'revise',findings:[{level:'bad',code:'pacing_required',where:'scenario.md',
      what:'Supply scenario-json.pacing version 2 with the fantasy profile, rehearsal estimates, turns and links before locking the story.'}]};
  if (!data) return;
  return analysePacing(data,{...options,scenarioSha256:createHash('sha256').update(source).digest('hex')});
}

// The standalone checker shares the same revision-bound read as story_read.
function savedDecisionRead(file,source) {
  const path = require('node:path'), fs = require('node:fs');
  if (path.basename(file)!=='scenario.md') return;
  const dir = path.dirname(file), state = path.join(dir,'../.work/production-workflow.json');
  if (!fs.existsSync(state) || !fs.existsSync(file) || fs.readFileSync(file,'utf8')!==source) return;
  const saved = JSON.parse(fs.readFileSync(state,'utf8')).authoring;
  if (!saved?.storyRead) return;
  const status = require('../../_shared/episode-authoring/index.js').episodeAuthoring(dir,{},saved);
  if (status.validatedRevisions.story && saved.storyRead.revision===status.validatedRevisions.story)
    return saved.storyRead;
}

function savedStoryReading(file,source) {
  return savedDecisionRead(file,source)?.pacingRead;
}

function hasPacing(source) {
  try { return readContract(source).pacing !== undefined; } catch { return false; }
}

// Older edits have a picture list but no verified event endpoints. Inspect
// their interruptions without inventing an event clock or validating a story.
function reviewViews({views,durationSeconds,source}) {
  if (!positive(durationSeconds) || !text(source)) throw Error('Supply the narrative duration and edit name.');
  const report={source,seconds:durationSeconds,timeline:[],findings:[]};
  pictureChanges(views,report,null,(code,where,what,level='bad')=>
    report.findings.push({code:'pacing_'+code,where,what,level}),true);
  return {source,pictures:report.pictures,findings:report.findings};
}

module.exports = {analysePacing,pacingReport,hasPacing,savedStoryReading,savedDecisionRead,playbackSettings,reviewViews,
  sequenceLimits,cyclePolicy,cycleClocks,storyEntries};
