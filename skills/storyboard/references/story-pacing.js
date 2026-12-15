'use strict';

// Author-only analysis. No pacing notes belong in the performance, a cold read or a render.
const {createHash} = require('node:crypto');
const {readContract,scenarioPrerequisites} = require('./scenario-v2.js');
const {orderedPerformance,performedMoments,storyPerformance,evidenceEnd,retainedEvidence,matchesEventQuote} = require('./story-performance.js');
const {estimateSpeech} = require('../../_shared/scene-acting.js');
const {playbackEntries} = require('./shot-direction.js');
const {timing} = require('./shot-moments.js');

const limits = {short_comedy:10,short_drama:15,fast_serial_drama:30,fantasy:30,mystery:30,romance:40,emotional_drama:60};
const levels = ['micro','cycle','major'];
const text = s => typeof s === 'string' && !!s.trim();
const normalized = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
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
function boardClock(data, board, groups, byKey, issue, measured = false, dir) {
  const {events} = scenarioPrerequisites(data.beats);
  const coverage = require('./scenario-continuity.js').promiseShots(board,[...byKey.keys()],events);
  const owners = new Map(), scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const cards = playbackEntries(board.SCENES || []).filter(row=>!row.unscheduled);
  const outside = ({s}) => ['outro','branding'].includes(s.type) || ['cta','branding'].includes(s.beat);
  while (cards.length && outside(cards.at(-1))) cards.pop();
  while (cards.length && cards[0].s.type === 'branding') cards.shift();
  const clocks = [];
  for (const {s} of cards) {
    let clock = {};
    if (!measured) {
      try { clock = timing(s,scenes.get(s.scene),board.STORY?.language); }
      catch { issue('unknown_time',s.id,'Repair the shot performance clock.'); }
    }
    const seconds = clock.seconds;
    if (s.id && owners.has(s.id)) issue('placement',s.id,'Ambiguous shot ID in playback.');
    if (s.id) owners.set(s.id,clocks.length);
    clocks.push({s,seconds:positive(seconds) ? seconds : 0,groups:[]});
  }
  const audible = new Set();
  if ([...coverage.values()].some(row=>row.editedSpeech))
    for (const row of storyPerformance(board,{audienceOnly:true}))
      if (row.quote) audible.add(row.shot+':'+row.event);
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
      if (row.editedSpeech?.some(ref=>!audible.has(ref.shot+':'+ref.event)))
        issue('trim',key,'Check the full line across the cut. The audience cannot hear every part of the cited sentence.');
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
      for (const event of parts) {
        if (event.kind!=='action' || retainedEvidence(event,s.edit)) continue;
        const key = group.keys.find(k=>matchesEvent(event,byKey.get(k)));
        if (key) issue('trim',key,'The edited shot omits part or all of this evidence. Check the cue against the source edit.');
      }
    }
  }
  if (measured) return;
  const sceneUnits = new Map();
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
  applyClipGrids(board,clocks,dir,issue,sceneUnits);
  let time = 0;
  for (const clock of clocks) {
    const {s} = clock, start = s.edit?.in ?? 0;
    clock.seconds = (s.edit?.out ?? clock.seconds) - start;
    if (!positive(clock.seconds) || !Number.isFinite(start) || start < 0 ||
        (s.edit?.out != null && !positive(s.edit.out))) {
      issue('unknown_time',s.id,'Resolve this playback duration before verifying pacing.');
      continue;
    }
    const weight = clock.groups.reduce((sum,g)=>sum+g.seconds,0);
    let used = 0;
    for (const group of clock.groups) {
      used += group.seconds;
      const end = group.stageEnd;
      if (positive(end)) {
        if (end <= start || end > start+clock.seconds+1e-6)
          issue('trim',group.keys[0],'A performed change falls outside playback. Place it in the retained interval.');
        group.end = time + end-start;
      } else group.end = time + clock.seconds*(weight ? used/weight : 1);
    }
    time += clock.seconds;
  }
  if (groups.some((g,i)=>g.end<=0 || (i && g.end<=groups[i-1].end)))
    issue('order','playback','Reconcile staged and estimated moments in playback order.');
  return time;
}

function matchesEvent(e,event) {
  return e?.kind===event.kind && (e.key===event.key || normalized(e.text)===normalized(event.passage));
}

// A model can keep the camera running beyond a short line. A paired setup
// incurs one minimum. Explicit in/out points are applied after this step.
function playbackSettings(dir) {
  if (!dir) return {};
  const fs = require('node:fs'), path = require('node:path');
  const read = name => {
    const file = path.resolve(dir,'../.work',name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  };
  return {video:read('model-settings.json').config?.models?.video,groups:read('video-routing/state.json').shotGroups};
}

function applyClipGrids(board,clocks,dir,issue,sceneUnits) {
  const video = require('./shot-video.js');
  const {resolveVideoChoice} = require('./production-mode.js');
  const {adapters} = require('../../_shared/video-catalog.json');
  const {suppliedFootage} = require('./render-routing.js');
  const production = board.PRODUCTION || {}, settings = playbackSettings(dir);
  const snapshot = settings.video || board.REVIEW_VIDEO_SNAPSHOT || production.modelSettings?.models?.video;
  const seen = new Set();
  for (const row of clocks) {
    const card = row.s;
    const scene = board.STRUCTURE?.scenes?.find(s=>s.no===card.scene);
    if (seen.has(card) || !video.isGeneratedShot(scene,card) || suppliedFootage(card)) continue;
    const pair = settings.groups?.[card.scene]?.groups?.find(g=>g.shotIds.includes(card.id));
    const part = sceneUnits.get(row);
    const unit = part?.members ?? (pair ? clocks.filter(c=>pair.shotIds.includes(c.s.id)) : [row]);
    unit.forEach(c=>seen.add(c.s));
    let selection;
    try { selection = resolveVideoChoice(production,card,snapshot).selection; }
    catch {
      if (part?.dir?.h3Pacing) selection = {engine:'astra-genai',model:'minimax-h3'};
      else {
        if (board.STORY?.shotVideoVersion)
          issue('model',card.id,'Model grid unavailable. Check estimated timing against the selected take.','warn');
        continue;
      }
    }
    const grid = adapters.find(a=>a.sceneRoute && a.engine===selection.engine)?.clipFrames?.[selection.model];
    if (!grid || unit.some(c=>suppliedFootage(c.s) || !video.isGeneratedShot(scene,c.s))) continue;
    if (board.STORY?.shotVideoVersion) for (const c of unit) {
      if (!positive(c.seconds)) c.seconds = video.callSeconds(c.s,board.STORY?.language,scene);
    }
    if (unit.some(c=>!positive(c.seconds))) continue;
    const requested = unit.reduce((n,c)=>n+c.seconds,0);
    const budget = part?.dir?.h3Pacing?.seconds ?? part?.dir?.durationSeconds;
    const rendered = video.takeSeconds(positive(budget) ? Math.max(budget,requested) : requested,grid);
    if (rendered*grid.fps>grid.max+1e-6) issue('duration',card.id,'The generation unit exceeds the selected model limit.');
    unit.at(-1).seconds += rendered-requested;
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

function analysePacing(data,{board,measurement,scenarioSha256,reading,required=false,dir}={}) {
  const plan = data?.pacing;
  if (plan === undefined && !measurement) return;
  const findings = [];
  const issue = (code,key,what,level='bad') => findings.push({level,code:'pacing_'+code,where:'pacing.'+key,what});
  if (!object(plan) || !text(plan.profile) || !Object.hasOwn(limits,plan.profile) || !Array.isArray(data.beats)) {
    issue('profile','profile','Choose a pacing profile and supply scenario beats.');
    return {status:'revise',findings};
  }
  const max = limits[plan.profile];
  const policy = {micro:10,cycle:max,target:Math.round(22*max/30),major:90};
  const clock = measurement ? 'measured' : board ? 'board_estimate' : 'rehearsal';
  const report = {profile:plan.profile,policy,clock,scenarioSha256,findings,windows:[],turns:[],echoes:[]};
  const finish = () => ({...report,status:findings.some(f=>f.level==='bad') ? 'revise' : reading ? 'reviewed' : 'provisional'});
  const {groups,byKey} = collect(data,plan,issue);
  if (findings.length) return finish();
  let elapsed = 0;
  if (measurement) {
    if (board) boardClock(data,board,groups,byKey,issue,true,dir);
    elapsed = measuredClock(measurement,scenarioSha256,groups,byKey,issue);
    report.source = measurement.source;
  } else {
    for (const g of groups) {
      if (!positive(g.seconds)) issue('unknown_time',g.keys[0],'Rehearse this moment. Supply seconds in pacing.estimates.');
      g.end = elapsed += g.seconds;
    }
    if (board) elapsed = boardClock(data,board,groups,byKey,issue,false,dir);
  }
  if (findings.some(f=>f.level==='bad')) return finish();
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
    if (reading && (seen?.delivery !== 'landed' || !text(seen?.noticed) || ['unclear','repeat'].includes(seen?.level))) {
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
        !text(revised?.reread) || normalized(revised.reread) === normalized(first?.reading))) {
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
      seen.engagement === 'unclear' || (local && (!text(seen.interest) || seen.engagement !== 'invested')));
    const supported = !event.group.keys.some(k=>disputed.has(k)) && (!reading || !!seen) && !mismatch && (!repeated || text(seen?.difference));
    if (mismatch) issue('reader_disagrees',turn.at,'Reader saw a different effect. Rework the cue or reclassify the turn.');
    if (repeated && !text(seen?.difference)) issue('repeat',turn.at,'Repeated evidence needs a reader-cited difference in consequence.');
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
      report.unplanned.push({at:key,level:seen.level,reading:seen.reading,quote:seen.quote});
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
      if (over) {
        const hold = [...holds].find(h=>h?.level===level && h.from===from && h.to===to);
        const cue = byKey.get(hold?.at);
        const tail = partial && cue?.group === groups.at(-1) && cue.group.end === start;
        if (hold && cue && (cue.group.end > start || tail) && cue.group.end <= end &&
            matchesEventQuote(cue.passage,hold.quote) && text(hold.reason)) {
          holds.delete(hold);
          row.exception = hold.reason;
        } else {
          const advice = ['Compare a shorter version or show a change.','Rewrite this local cycle.','Restructure this stretch around a consequential payoff.'][i];
          issue(level,from || 'start', (from || 'Start')+' → '+to+' · '+seconds+'s > '+limit+'s. '+advice,i ? 'bad':'warn');
        }
      }
      if (end > start) report.windows.push(row);
      start = end; from = to;
    };
    for (const [group,turn] of accepted) if (levels.indexOf(turn.level)>=i) close(group.end,turn.at,false);
    if (elapsed > start) close(elapsed,groups.at(-1).keys.at(-1),true);
  }
  if (holds.size) issue('hold','holds','Match each held reaction to one overrun and quote evidence inside it.');
  report.longest = report.windows.filter(w=>w.level==='micro').sort((a,b)=>b.seconds-a.seconds).slice(0,3);
  return finish();
}

function pacingReport(source,options={}) {
  if (!source) return;
  let data;
  try { data = readContract(source); } catch { return; }
  return analysePacing(data,{...options,scenarioSha256:createHash('sha256').update(source).digest('hex')});
}

// The standalone checker shares the same revision-bound read as story_read.
function savedStoryReading(file,source) {
  const path = require('node:path'), fs = require('node:fs');
  if (path.basename(file)!=='scenario.md') return;
  const dir = path.dirname(file), state = path.join(dir,'../.work/production-workflow.json');
  if (!fs.existsSync(state) || !fs.existsSync(file) || fs.readFileSync(file,'utf8')!==source) return;
  const saved = JSON.parse(fs.readFileSync(state,'utf8')).authoring;
  if (!saved?.storyRead?.pacingRead) return;
  const status = require('../../_shared/episode-authoring/index.js').episodeAuthoring(dir,{},saved);
  if (status.validatedRevisions.story && saved.storyRead.revision===status.validatedRevisions.story)
    return saved.storyRead.pacingRead;
}

function hasPacing(source) {
  try { return readContract(source).pacing !== undefined; } catch { return false; }
}

module.exports = {analysePacing,pacingReport,hasPacing,savedStoryReading,playbackSettings};
