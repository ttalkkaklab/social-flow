'use strict';

// Director notes live beside the board. They never enter a blind read or a media request.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {storyEntries,cycleClocks,cyclePolicy,sequenceLimits} = require('./story-pacing.js');
const storyShots = board => storyEntries(board,true).map(entry => entry.s);
const {fields,unified,resolveSequences,sequenceFindings} = require('./story-sequences.js');
const text = value => typeof value === 'string' && !!value.trim();

function missingIntent(board) {
  // Use the physical shot anchor even when an insert plays before a lower-numbered shot.
  return (Array.isArray(board?.SCENES) ? board.SCENES : []).flatMap((s,i) =>
    s && s.type !== 'outro' && (!text(s.shot?.feel) || !text(s.shot?.info))
      ? [text(s.id) ? s.id : '#shot-' + (i+1)] : []);
}

// A shot can carry several turns. Match the performed event, not just its container.
function checkEvents(entry, shots, where) {
  if (entry.events === undefined) return;
  const keys = entry.events;
  const count = (id, key) => shots.get(id)?.performance?.filter(e => e?.key === key).length || 0;
  if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length ||
      !keys.every(key => text(key) && entry.shots.reduce((n,id) => n + count(id,key),0) === 1) ||
      !entry.shots.every(id => keys.some(key => count(id,key))))
    throw Error('cycle_evidence: ' + where + ' must cite distinct performance events covering its shots');
}

// Keep the declared scenario text separate from the delivered performance. A plan
// can locate evidence for a reader, but cannot certify audience comprehension.
function audienceLinks(directory, board, cycles) {
  const shots = new Map(storyShots(board).map(s => [s.id,s]));
  const {links,status} = require('./scenario-continuity.js').readScenarioContinuity(directory,board);
  const {lost} = require('./observed-reads.js');
  const retained = new Set(require('./story-performance.js').storyPerformance(board,{audienceOnly:true})
    .filter(row => row.quote).map(row => row.shot + '/' + row.event));
  const shotNumbers = new Map(board.SCENES.map((s,i) => [s.id,i+1]));
  function locate(end) {
    const picture = end.pictures[0];
    const id = picture?.shots[0]?.id, shot = shots.get(id);
    const moment = shot?.moments?.find(m => m.beatKey === picture.pictureBeat);
    const rows = picture?.shots[0]?.performance || [];
    const keyed = rows.some(row => row.key === end.key);
    const candidates = rows.filter(row => (keyed ? row.key === end.key : !row.key) &&
      !row.unreliable && row.kind === end.kind && row.text === end.text &&
      (!end.character || !row.character || row.character === end.character));
    const position = picture?.speechPosition ?? (candidates.length === 1 ? rows.indexOf(candidates[0]) : -1);
    const event = rows[position]?.event;
    const trimmed = event && !retained.has(shotNumbers.get(id) + '/' + event) ||
      picture?.editedSpeech?.some(row => !retained.has(row.shot + '/' + row.event));
    return {id, key:end.key, kind:end.kind, text:end.text, moment, shot, position, trimmed};
  }
  const attached = e => e.shot?.visual?.video?.clip || board.SB_DOC?.shotReviewClips?.[e.id] ||
    board.SB_DOC?.scenePlayback?.[e.shot?.scene] || cycles.some(c => c.phase === 'edit' && c.shotIds.includes(e.id));
  const summarize = ({id,key,kind,text}) => ({id,key,kind,text});
  const viewerLinks = links.map(link => {
    const a = locate(link.evidence), b = locate(link.response);
    let state = link.status;
    if (state === 'linked') {
      const w = a.moment?.readWindow, response = b.moment?.readWindow;
      if ([a,b].some(e => e.kind === 'action' && e.position < 0)) state = 'check_action';
      else if (a.id === b.id && a.position >= 0 && b.position >= 0 && a.position > b.position) state = 'out_of_order';
      else if (a.trimmed || b.trimmed || (response && lost(b.shot,[response]).length)) state = 'check_read_window';
      else if (a.kind === 'action' && (!Number.isFinite(w?.start) || !Number.isFinite(w?.end) ||
          w.start < 0 || w.end <= w.start || lost(a.shot,[w]).length ||
          (a.id === b.id && (!Number.isFinite(response?.start) || w.start >= response.start)))) state = 'check_read_window';
      else state = attached(a) || attached(b) ? 'verify_playback' : 'planned';
    }
    return {from:summarize(a), to:summarize(b), state};
  });
  // A director can omit the very dependency a viewer needs. Keep the absence
  // visible even when every declared link is intact or the list is empty.
  const active = unified(board) && require('./story-sequences.js').audienceEvents(board);
  const choiceGaps = cycles.flatMap(c => c.choice.shots.flatMap(id => {
    const events = c.choice.events?.filter(key => active ? active.get(key)?.ids?.includes(id) : shots.get(id).performance.some(e => e?.key === key));
    if (!events) return [{cycle:c.id,id,state:'unbound_choice'}];
    return events.filter(key => !viewerLinks.some(link => link.to.key === key && link.to.id === id))
      .map(key => ({cycle:c.id,id,key,state:'no_declared_cue'}));
  }));
  return {viewerLinks, choiceGaps, continuityStatus:status};
}

function validateCycles(plan, board) {
  if (plan?.version !== 1 || !Array.isArray(plan.cycles) || !plan.cycles.length)
    throw Error('cycle_plan: supply version 1 and the ordered legacy records');
  const shots = storyShots(board);
  if (require('./shot-direction.js').playbackEntries(board.SCENES || []).some(row=>row.unscheduled))
    throw Error('cycle_placement: schedule every insert before checking playback order');
  const byId = new Map(shots.map(s => [s.id,s]));
  const owners = new Set(), ids = new Set();
  let index = 0;
  for (const cycle of plan.cycles) {
    if (!text(cycle?.id) || (!unified(board) && !/^[a-zA-Z0-9_-]+$/.test(cycle.id)) || ids.has(cycle.id) ||
        !text(cycle.title) || !text(cycle.actor) || !Array.isArray(cycle.shotIds) || !cycle.shotIds.length)
      throw Error('cycle_identity: supply a unique ID, title, actor and shots for each sequence');
    if (cycle.phase !== undefined && !['plan','edit'].includes(cycle.phase))
      throw Error('cycle_phase: use plan or edit');
    ids.add(cycle.id);
    for (const id of cycle.shotIds) {
      if (!text(id) || owners.has(id) || shots[index]?.id !== id)
        throw Error('cycle_order: ' + cycle.id + ' expected ' + (shots[index]?.id ?? 'end') + ', got ' + id);
      owners.add(id);
      index++;
    }
    for (const key of fields) {
      const entry = cycle[key];
      if (!text(entry?.text) || !Array.isArray(entry.shots) || !entry.shots.length ||
          new Set(entry.shots).size !== entry.shots.length || !entry.shots.every(id => cycle.shotIds.includes(id)))
        throw Error('cycle_evidence: ' + cycle.id + '.' + key + ' needs text and distinct shots in this sequence');
      if (!unified(board)) checkEvents(entry,byId,cycle.id + '.' + key);
    }
  }
  if (index !== shots.length) throw Error('cycle_unassigned: ' + shots[index].id);
  return missingIntent(board);
}

// A local answer can share a camera run with the next action. Never split or replay
// that run. Only distinct, ordered shot boundaries make a usable provisional plan.
function draftCycles(board, pacing) {
  const shotIds = storyShots(board).map(s => s.id);
  const turns = pacing?.turns?.filter(t => t.level === 'cycle' || t.level === 'major') ?? [];
  if (!turns.length || !shotIds.every(text) || new Set(shotIds).size !== shotIds.length) return;
  const cycles = [];
  let start = 0;
  for (const [i,turn] of turns.entries()) {
    const link = pacing.links?.find(l => l.from === turn.at);
    const last = shotIds.indexOf(turn.shots?.at(-1));
    if (last < start || turn.supported === false || !text(turn.question)) return;
    const next = turns[i+1];
    const choice = shotIds.indexOf(link?.shots?.at(-1));
    const boundary = next && choice > last && choice < shotIds.indexOf(next.shots?.[0]) ? choice : last;
    const end = next ? boundary + 1 : shotIds.length;
    const ids = shotIds.slice(start,end);
    const evidence = (value,refs) => text(value) && refs?.length ? {text:value,shots:refs} : undefined;
    const cycle = {id:'draft-' + (i+1), title:turn.question, shotIds:ids,
      discovery:evidence(turn.change,turn.shots?.filter(id=>ids.includes(id))),
      choice:evidence(link?.choice,link?.shots?.filter(id=>ids.includes(id)))};
    cycles.push(cycle);
    start = end;
  }
  return cycles;
}

// A step offset locates its first evidence shot. Only the independent event
// reading can establish when the viewer actually understood it.
function cycleTiming(directory,board,cycles,flowTakes,targets) {
  const sequence = unified(board);
  const policy = cyclePolicy(directory) ?? (sequence ? sequenceLimits : undefined), findings = [];
  const issue = (code,where,what,level='bad') => findings.push({
    code:(sequence ? 'sequence_' : 'cycle_')+(code==='duration' ? 'take_duration' : code),where:String(where),what,level:policy ? level : 'warn',
  });
  const clocks = cycleClocks(board,directory,issue,flowTakes,cycles);
  const byId = new Map(clocks.map(c=>[c.s.id,c]));
  const round = n=>n===null ? null : Math.round(n*1000)/1000;
  const timing = cycles.map(cycle=>{
    const rows = cycle.shotIds.map(id=>byId.get(id));
    const sum = key=>rows.every(c=>Number.isFinite(c[key]) && c[key]>0) ? rows.reduce((n,c)=>n+c[key],0) : null;
    const offsets = new Map();
    let elapsed = 0;
    for (const c of rows) {
      offsets.set(c.s.id,elapsed);
      elapsed = elapsed===null || !c.edited ? null : elapsed+c.edited;
    }
    const steps = Object.fromEntries(fields.map(key=>{
      const first = rows.find(c=>cycle[key]?.shots.includes(c.s.id));
      return [key,first ? {shot:first.s.id,start:round(offsets.get(first.s.id))} : null];
    }));
    const planned = sum('seconds'), edited = sum('edited');
    const shared = rows.some(c=>c.unit?.some(member=>!offsets.has(member.s.id)));
    const raw = shared || rows.some(c=>c.gridKnown===false) ? null : sum('rendered');
    const id = cycle.id;
    if (raw===null)
      issue('render_estimate',id,shared ? 'A take crosses the sequence boundary. Check its tail at the cut.' :
        'Render length unverified. Compare the model request and the selected edit.','warn');
    if (policy && cycle.answerShot) {
      const {narrative} = require('./cut-review.js');
      const rest = rows.slice(rows.findIndex(c=>c.s.id===cycle.answerShot)+1).filter(c=>narrative(c.s));
      const after = rest.reduce((n,c)=>n+(c.edited ?? 0),0);
      if (after>10)
        issue('after_answer',id,id+' runs on for '+(rest.some(c=>c.edited==null) ? 'at least ' : '')+after.toFixed(1)+'s after its answer ('+rest.map(c=>c.s.id).join(', ')+
          '). If somebody sets out to do something new there, give it its own resistance in the next sequence or cut it.','warn');
    }
    if (policy && edited!==null) {
      if (edited>policy.maximum+1e-6)
        issue('overrun',id,id+' plays for '+round(edited)+'s (maximum '+policy.maximum+'s). Separate independent goals or rewrite repeated exchanges before generation.');
      else if (edited<policy.minimum-1e-6)
        issue('underrun',id,id+' plays for '+round(edited)+'s (minimum '+policy.minimum+'s). Have the writer develop a consequence it already has or revise the premise. Do not stretch shots or join a turn that answers a different question.');
      if (steps.goal?.start>10)
        issue('late_turn',id,id+' first shows goal evidence at '+steps.goal.start+'s and choice evidence at '+(steps.choice?.start ?? '?')+'s. Review the lead-in.','warn');
      if (raw!==null && raw>policy.maximum && edited<=policy.maximum)
        issue('handles',id,id+' renders '+round(raw)+'s. Verify the trims keep every spoken line and response.','warn');
    }
    return {id,plannedSeconds:round(planned),rawSeconds:round(raw),editedSeconds:round(edited),steps};
  });
  // A missing time names a shot. It leaves a scoped request only when one other
  // sequence owns that shot and no requested sequence shares its generated take.
  const elsewhere = f => {
    if (!targets || f.code!=='sequence_unknown_time') return false;
    const holders = cycles.filter(q=>q.shotIds.includes(f.where));
    if (holders.length!==1 || targets.has(holders[0].id)) return false;
    const take = byId.get(f.where)?.take ?? [];
    return !cycles.some(q=>targets.has(q.id) && take.some(c=>q.shotIds.includes(c.s.id)));
  };
  return {timing,findings:findings.filter(f=>!elsewhere(f)),...(policy && {policy})};
}

function readCycles(directory, board, pacing, flowTakes, shotIds) {
  const report=readPlan(directory,board,pacing,flowTakes,shotIds);
  const {narrativeBoard,cutPacket}=require('./cut-review.js');
  if (!narrativeBoard(directory,board,true)) return report;
  const {units,findings}=cutPacket(board,report.draft ? undefined : report.cycles);
  if (report.unified && !report.draft) {
    // Branding can share a sequence. An all-branding group must never bypass
    // the omission test for a separately claimed narrative question.
    const reviewed=new Set(units.map(u=>u.group));
    for (const q of report.cycles ?? []) if (!reviewed.has(q.id))
      findings.push({level:'bad',where:q.id,code:'sequence_no_performance',
        what:'Attach branding or a call to action to the story it closes, or supply a performed narrative turn.'});
  }
  report.cutReview={groups:report.draft || !report.cycles ? [] : report.cycles.map(c=>({
    ...(report.unified ? {sequence:c.id} : {cycle:c.id}),shotIds:units.filter(u=>u.group===c.id).map(u=>u.id),
  })).filter(c=>c.shotIds.length)};
  if (!report.cycles || report.draft) findings.push({level:'warn',code:'cut_review_plan',
    where:report.unified ? 'sequences' : 'story-cycles.json',what:report.issue || 'Group performed shots before the independent cut review.'});
  report.findings.push(...findings);
  return report;
}

// Local work may proceed past editorial notes on other sequences. Keep structural
// errors, ambiguous ownership and all episode-wide checks on the full board.
function readPlan(directory, board, pacing, flowTakes, shotIds) {
  const file = path.join(directory, 'story-cycles.json');
  const absent = (issue)=>({findings:cyclePolicy(directory) ? [{level:'bad',code:'cycle_plan',where:'story-cycles.json',
    what:issue || 'Save a complete story-cycles.json before handing off the board.'}] : []});
  let sha256 = null;
  try {
    const stat = fs.lstatSync(file, {throwIfNoEntry:false});
    if (unified(board)) {
      if (stat || board.STORY?.cycles) throw Error('sequence_conflict: two active sources for the same board');
      const planIssues=[];
      const cycles = resolveSequences(board,planIssues);
      const owners = new Map(cycles.flatMap(q=>q.shotIds.map(id=>[id,q.id])));
      const scoped = shotIds?.length && shotIds.every(id=>owners.has(id));
      const targets = scoped ? new Set(shotIds.map(id=>owners.get(id))) : null;
      const unrelated = id=>targets && !targets.has(id) && cycles.some(q=>q.id===id);
      const issues = planIssues.filter(f=>!f.stepOrder || !unrelated(f.where));
      let missing=missingIntent(board);
      if (!issues.length) {
        try { missing=validateCycles({version:1,cycles},board); }
        catch (error) { issues.push({where:'sequences',what:error.message}); }
      }
      const report = {sha256,unified:true,cycles,missingIntent:missing,...cycleTiming(directory,board,cycles,flowTakes,issues.length ? undefined : targets)};
      if (issues.length) {
        report.draft=true;
        report.issue=issues[0].what;
        report.findings.push(...issues.map(issue=>({...issue,level:'bad',code:'sequence_plan'})));
      }
      report.findings.push(...sequenceFindings(cycles,missing));
      if (targets) {
        const local = new Set(['sequence_overrun','sequence_underrun','sequence_incomplete']);
        report.findings = report.findings.filter(f=>!local.has(f.code) || !unrelated(f.where));
      }
      const links = audienceLinks(directory,board,cycles);
      const events = require('./story-sequences.js').audienceEvents(board);
      for (const q of cycles) for (const need of q.mustUnderstand ?? []) for (const key of need.evidence) {
        if (!events.get(need.before)?.quote || !events.get(key)?.quote ||
            links.viewerLinks.some(link=>link.to.key===need.before && link.from.key===key)) continue;
        const end = key=>{
          const {id,kind,quote} = events.get(key);
          return {id,kind,key,text:quote};
        };
        links.viewerLinks.push({from:end(key),to:end(need.before),state:q.phase==='edit' ? 'verify_playback' : 'planned'});
      }
      links.choiceGaps = links.choiceGaps.filter(g=>!g.key || !links.viewerLinks.some(link=>link.to.key===g.key));
      return Object.assign(report,links);
    }
    if (!stat) return {sha256, draft:true, cycles:draftCycles(board,pacing), missingIntent:missingIntent(board),...absent()};
    if (!stat.isFile()) throw Error('cycle_file: expected a regular story-cycles.json file');
    const source = fs.readFileSync(file);
    sha256 = createHash('sha256').update(source).digest('hex');
    const plan = JSON.parse(source);
    const report = {sha256, cycles:plan.cycles, missingIntent:validateCycles(plan, board)};
    Object.assign(report,cycleTiming(directory,board,plan.cycles,flowTakes));
    try {
      Object.assign(report,audienceLinks(directory,board,plan.cycles));
    } catch (error) {
      report.continuityStatus = 'unreadable';
      report.continuityIssue = error.message;
    }
    return report;
  } catch (error) {
    if (unified(board)) return {sha256,unified:true,issue:error.message,missingIntent:missingIntent(board),
      findings:[{level:'bad',where:'sequences',code:'sequence_plan',what:error.message}]};
    // An insert or move can temporarily invalidate the grouping. Keep the shots accessible.
    return {sha256, issue:error.message, missingIntent:missingIntent(board),...absent(error.message)};
  }
}

// For a board edit only: retain an unchanged error in an unrelated, uniquely
// owned sequence. Production requests still use the unfiltered report.
function editFindings(directory, before, after, shotIds, current) {
  const {isDeepStrictEqual:equal} = require('node:util');
  const fail = () => current.findings;
  if (!unified(before) || !unified(after) || !shotIds?.length ||
      shotIds.some(id => typeof id !== 'string') || new Set(shotIds).size !== shotIds.length) return fail();
  const {SCENES:oldShots,...oldGlobal} = before, {SCENES:newShots,...newGlobal} = after;
  if (!Array.isArray(oldShots) || !Array.isArray(newShots) || !equal(oldGlobal,newGlobal) || oldShots.length !== newShots.length) return fail();
  const edited = new Set(shotIds);
  for (let i=0;i<oldShots.length;i++) {
    const a=oldShots[i], b=newShots[i];
    if (!a.id || a.id!==b.id || a.scene!==b.scene || a.type!==b.type || !edited.has(a.id) && !equal(a,b)) return fail();
  }
  if (shotIds.some(id=>oldShots.filter(s=>s.id===id).length!==1)) return fail();
  const prior=readCycles(directory,before);
  const a=prior.cycles, b=current.cycles;
  if (!a || !b || a.length!==b.length || a.some((q,i)=>q.id!==b[i].id || !equal(q.shotIds,b[i].shotIds)) ||
      new Set(a.map(q=>q.id)).size!==a.length) return fail();
  const owner=id=>a.filter(q=>q.shotIds.includes(id));
  if (shotIds.some(id=>owner(id).length!==1)) return fail();
  const targets=new Set(shotIds.map(id=>owner(id)[0].id));
  // An unchanged error can still depend on an edited event. Compare all event
  // keys named by other sequences, and by episode-wide story metadata.
  const seq = require('./story-sequences.js');
  const oldEvents=seq.audienceEvents(before), newEvents=seq.audienceEvents(after);
  const strings=new Set();
  const collect=value=>{
    if (typeof value==='string') strings.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value==='object') Object.values(value).forEach(collect);
  };
  collect(before.STORY);
  const {sequences,scenes,...sharedStructure}=before.STRUCTURE;
  collect(sharedStructure);
  const externalRefs=new Set();
  const reference=value=>{ if (typeof value==='string' && value) externalRefs.add(value); };
  for (const q of sequences ?? []) if (!targets.has(q.id)) {
    collect(q);
    reference(q.answerEvent);
    for (const step of Object.values(q.steps ?? {})) {
      if (Array.isArray(step)) step.forEach(reference);
      else {
        (step?.events ?? []).forEach(reference);
        for (const note of step?.notes ?? []) (note.events ?? []).forEach(reference);
      }
    }
    for (const need of q.mustUnderstand ?? []) { reference(need.before); (need.evidence ?? []).forEach(reference); }
    for (const hold of q.withholdUntil ?? []) reference(hold.event);
    for (const link of q.payoffLinks ?? []) { reference(link.from); reference(link.to); }
  }
  const targetScenes=new Set(oldShots.filter(s=>edited.has(s.id)).map(s=>s.scene));
  for (const scene of scenes ?? []) {
    const shared=oldShots.some(s=>s.scene===scene.no && owner(s.id).some(q=>!targets.has(q.id)));
    if (!targetScenes.has(scene.no) || shared) collect(scene);
  }
  for (const key of strings) {
    const previous=oldEvents.get(key), next=newEvents.get(key);
    const owners=[...previous?.ids ?? [],previous?.id,...next?.ids ?? [],next?.id];
    if (previous?.ambiguous || next?.ambiguous || owners.some(id=>edited.has(id)) || !equal(previous,next)) return fail();
  }
  if ([...externalRefs].some(key=>!oldEvents.has(key) || !newEvents.has(key))) return fail();
  const local=new Set(['sequence_plan','sequence_underrun','sequence_overrun','sequence_incomplete']);
  const unused=prior.findings.filter(f=>f.level==='bad').slice();
  return current.findings.filter(f=>{
    if (f.level!=='bad' || !local.has(f.code) || targets.has(f.where) || !a.some(q=>q.id===f.where)) return true;
    const index=unused.findIndex(old=>equal(old,f));
    if (index<0) return true;
    unused.splice(index,1);
    return false;
  });
}

module.exports = {validateCycles, readCycles, cycleTiming, editFindings};
