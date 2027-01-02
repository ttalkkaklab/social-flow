'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {orderedPerformance,storyPerformance,matchesEventQuote} = require('./story-performance.js');
const {storyEntries} = require('./story-pacing.js');
const {readContract} = require('./scenario-v2.js');

const text = value => typeof value === 'string' && value.trim();
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const fiction = kind => ['fiction','adapted'].includes(kind);
const spoken = row => ['dialogue','narration'].includes(row.kind);

// The editorial check is independent of a channel's runtime policy. Evidence
// stories can have a six-stage file too. An ungrouped archive stays readable.
function narrativeBoard(dir,board,tracked=false) {
  if (!board?.SCENES?.length) return false;
  const unified=require('./story-sequences.js').unified(board);
  const grouped=unified || fs.existsSync(path.join(dir,'story-cycles.json'));
  if (!tracked && !grouped) return false;
  const file=path.join(dir,'scenario.md');
  let data;
  if (fs.existsSync(file)) {
    const source=fs.readFileSync(file,'utf8');
    try { data=readContract(source); } catch { /* The story check reports invalid manuscripts. */ }
  }
  if (data?.kind==='evidence') return false;
  if (fiction(data?.kind)) return true;
  if (board.STORY?.kind==='evidence') return false;
  if (unified || fiction(board.STORY?.kind)) return true;
  const snapshot=path.join(dir,'../.work/model-settings.json');
  if (!fs.existsSync(snapshot)) return false;
  let config;
  try { ({config}=JSON.parse(fs.readFileSync(snapshot,'utf8'))); }
  catch { return false; } // Snapshot validation reports unreadable drafts.
  return ['drama','comedy'].includes(config?.videoType?.id) &&
    (grouped || fs.existsSync(path.join(dir,'../cycles.md')) || !data && board.SCENES.some(s=>s?.narration?.length));
}

function scriptUnits(source) {
  let data;
  try { data=readContract(source); } catch { return; }
  if (!fiction(data?.kind) || !Array.isArray(data.beats)) return;
  return data.beats.flatMap((beat,i)=>beat?.item==='CTA' && i===data.beats.length-1 ? [] :
    orderedPerformance(Array.isArray(beat?.events) ? beat.events : [])
    .map(({e,j})=>({id:e?.key || 'beat-'+(i+1)+'-'+(j+1),group:i+1,
      cues:[{kind:e?.kind,quote:e?.text}]})));
}

const narrative = s => !['branding','outro'].includes(s.type) && !['cta','branding'].includes(s.beat);
const windows = s => Array.isArray(s.moments) ? s.moments : [];
const retained = (s,w) => w.start >= (s.edit?.in ?? 0) && w.end > w.start && w.end <= (s.edit?.out ?? Infinity);
function retainedWindows(s) {
  return windows(s).filter(m=>m?.requiresRead && m.readWindow).map(m=>retained(s,m.readWindow));
}

// Older shot boards can store the entire performance on the video card.
// Resolve their action and speech with the same playback clock as story-first.
// An explicitly timed silent reveal can survive without a spoken line.
function cutPerformance(board) {
  const rows=storyPerformance({...board,STORY:{...board.STORY,authoring:'story-first'}},{audienceOnly:true});
  const events=new Map();
  for (const row of rows) {
    if (!events.has(row.shot)) events.set(row.shot,[]);
    events.get(row.shot).push(row);
  }
  return storyEntries(board).filter(({s})=>narrative(s)).flatMap(({s,i})=>{
    const cues=events.get(i+1) ?? [];
    if (require('./render-routing.js').suppliedFootage(s)) return cues;
    // A picture state has no asserted position relative to dialogue. Do not
    // infer its onset or restore a trimmed action from an untimed guide.
    const intact=!(s.edit?.in>0) && (s.edit?.out==null || s.edit.out>=s.duration);
    const hasAction=s.performance?.some(e=>e.kind==='action') || s.timeline?.action ||
      s.shot?.videoDesign?.action || s.visual?.action || cues.some(e=>e.kind==='action');
    const visible=windows(s).flatMap((m,j)=>text(m?.visible) && !cues.some(e=>e.quote?.includes(m.visible)) &&
      (m.readWindow ? retained(s,m.readWindow) : intact && !hasAction)
      ? [{shot:i+1,event:'v'+(j+1),kind:'visible state, order unspecified',quote:m.visible}] : []);
    return cues.concat(visible);
  });
}

// Padding on either side of a performance may change during assembly. Sign the
// surviving evidence, including whether a required visual interval is intact.
function cutEvidence(board) {
  return [cutPerformance(board),storyEntries(board).map(({s})=>retainedWindows(s))];
}

// Keep adjacency private. Transition receipts sign the original evidence.
const breakBefore = new WeakSet();
function boardUnits(board,cycles) {
  const groups=new Map(), cited=new Set();
  for (const c of cycles ?? []) {
    for (const id of c.shotIds) groups.set(id,c.id);
    for (const field of ['goal','attempt','discovery','judgment','choice','consequence'])
      for (const id of c[field]?.shots ?? []) cited.add(id);
  }
  const scenes=new Map((board.STRUCTURE?.scenes ?? []).map(scene=>[scene.no,scene]));
  const events=new Map();
  for (const row of cutPerformance(board)) {
    if (!events.has(row.shot)) events.set(row.shot,[]);
    events.get(row.shot).push(row);
  }
  const moments=require('./shot-moments.js');
  const language=board.STORY?.language;
  return storyEntries(board).filter(({s})=>narrative(s))
    .map(({s,i},index,entries)=>{
      const scene=scenes.get(s.scene);
      const protectedBeat=s.type==='broll' || windows(s).some(m=>m?.requiresRead) ||
        moments.hasVisualCutConstraint(s.boundaryBefore?.keepCutReason) || scene?.videoDirection?.stagedAction ||
        s.narration?.some(l=>l.voiceoverKind==='inner_thought');
      const inferredSeconds=Number.isFinite(s.duration) && s.duration>0
        ? s.duration
        : moments.reviewTiming(s,scene,language).seconds ?? undefined;
      const unit={id:s.id,group:groups.get(s.id),cues:events.get(i+1) ?? [],info:s.shot?.info,
        lostWindow:retainedWindows(s).includes(false),
        outside:!protectedBeat && groups.has(s.id) && !cited.has(s.id),
        scene:protectedBeat ? undefined : s.scene,seconds:inferredSeconds,protectedBeat};
      if (s.boundaryBefore?.kind==='time_cut' || moments.protectsVisualJoin(entries[index-1]?.s,s))
        breakBefore.add(unit);
      return unit;
    });
}

// These are questions for a human or an independent reader. A repeated line can
// be a threat, a comic callback or the first time another character hears it.
function inspectCuts(units) {
  const findings=[];
  const warn=(code,ids,what)=>findings.push({level:'warn',code,where:ids[0],ids,what});
  const echoes=[], uncited=[], missing=[];
  let run=[];
  function flush() {
    if (run.length>=4 && run.some(u=>u.cues.some(spoken))) warn('cut_dialogue_run',run.map(u=>u.id),
      'Which response changes the decision, and does it win the frame where it lands? Give that one the view it needs and keep the rest of the exchange together.');
    run=[];
  }
  const recent=new Map();
  for (const [i,u] of units.entries()) {
    const lines=u.cues.filter(spoken);
    const previous=run.at(-1);
    const pairExceedsLimit=previous && Number.isFinite(previous.seconds) && Number.isFinite(u.seconds) && previous.seconds+u.seconds>14;
    if (breakBefore.has(u) || lines.length>1 || u.scene==null || previous && (previous.scene!==u.scene ||
        previous.group!==u.group || pairExceedsLimit)) flush();
    if (lines.length<=1 && u.scene!=null) run.push(u);
    const info=normalize(u.info);
    if (u.lostWindow || !u.cues.some(c=>text(c.quote))) missing.push(u.id);
    if (info && lines.some(l=>normalize(l.quote)===info)) echoes.push(u.id);
    if (u.outside) uncited.push(u.id);
    for (const cue of u.cues) {
      const key=normalize(cue.quote);
      if (!key) continue;
      const prior=recent.get(key);
      if (prior && prior.i!==i && i-prior.i<=4)
        warn('cut_repeated_cue',[u.id,prior.id],'What changes for a listener or viewer on this repetition?');
      recent.set(key,{i,id:u.id});
    }
  }
  flush();
  if (missing.length) warn('cut_evidence_missing',missing,'The audience export lacks a retained action or line. Restore the performance before review.');
  if (echoes.length) warn('cut_info_echo',echoes,'State what the viewer learns beyond hearing the quoted line. Try omitting the explanation.');
  if (uncited.length) warn('cut_between_turns',uncited,
    'No causal stage cites these shots. Check what would be lost at the join, including silent reactions and later payoffs.');
  return findings;
}


// Measure the authored performance, not model minimums or untrimmed handles.
function delayedChanges(units,cycles) {
  const findings=[];
  const grouped=new Map();
  for (const u of units) {
    if (!grouped.has(u.group)) grouped.set(u.group,[]);
    grouped.get(u.group).push(u);
  }
  for (const c of cycles) {
    const rows=grouped.get(c.id) ?? [];
    const change=rows.findIndex(u=>c.discovery.shots.includes(u.id) || c.choice.shots.includes(u.id));
    if (change<2 || rows.slice(0,change).some(u=>u.protectedBeat) ||
        !rows.every(u=>Number.isFinite(u.seconds) && u.seconds>0)) continue;
    const seconds=items=>items.reduce((sum,u)=>sum+u.seconds,0);
    const setup=rows.slice(0,change);
    if (seconds(setup)*2<seconds(rows)) continue;
    findings.push({code:'cut_delayed_change',level:'warn',where:c.id,ids:setup.map(u=>u.id),
      what:'The first discovery or choice starts after half the planned performance. Try entering later and protect any necessary setup.'});
  }
  return findings;
}

function cutPacket(board,cycles) {
  const units=boardUnits(board,cycles);
  const findings=[...inspectCuts(units),...delayedChanges(units,cycles ?? [])];
  return {units,findings};
}

const specific=value=>text(value) && /[\p{L}\p{N}].*[\p{L}\p{N}]/su.test(value) &&
  !/^(ok|none|unknown|tbd|todo|unchanged|미정|없음|모름)$/u.test(normalize(value));

// Evidence can establish which version and passage a reader challenged. Only
// the fresh reader can judge whether the shorter performance was stronger.
function requireShotRead(board,report,read) {
  const rows=boardUnits(board,report.cycles).filter(u=>u.id===read.id);
  if (rows.length!==1 || !rows[0].group || report.draft || !report.unified)
    throw Error('cut_review_scope: expected a retained shot in one directed sequence.');
  requireRetainedCue(rows[0],read,new Set());
  return rows[0].group;
}

function requireRetainedCue(u,read,losses) {
  if (read?.id!==u.id) throw Error('cut_review_coverage: expected '+u.id+' in playback order.');
  if (read.verdict!=='keep') throw Error('cut_review_unresolved: repair '+u.id+' ('+read.verdict+') and review the new revision.');
  if (u.lostWindow || u.cues.some(c=>c.unresolvedTiming || c.unresolvedVisual || c.ambiguousSpeech || c.conflictingAction) ||
      !u.cues.some(c=>matchesEventQuote(c.quote,read.quote)))
    throw Error('cut_review_quote: cite retained words or visible action in '+u.id);
  const loss=normalize(read.loss);
  if (![read.change,read.loss].every(specific) || losses.has(loss) ||
      new Set([read.quote,read.change,read.loss].map(normalize)).size!==3)
    throw Error('cut_review_loss: explain what changes and the specific cost of deleting '+u.id);
  losses.add(loss);
}

function requireCutReview(board,report,review) {
  if (!report.cycles || report.issue || report.draft)
    throw Error('cut_review_plan: '+(report.issue || 'Bind all six functions to the performance first.'));
  if (report.unified) {
    const issue = report.findings.find(f=>f.level==='bad');
    if (issue) throw Error(issue.code+': '+issue.where+' '+issue.what);
  }
  const units=boardUnits(board,report.cycles);
  const groups=new Map();
  for (const u of units) {
    if (!groups.has(u.group)) groups.set(u.group,[]);
    groups.get(u.group).push(u);
  }
  if (report.unified && report.cycles.some(q=>!groups.has(q.id)))
    throw Error('sequence_no_performance: a standalone sequence needs a narrative shot.');
  if (!Array.isArray(review) || review.length!==groups.size || !groups.size)
    throw Error('cut_review_required: supply the independent cutReview for each narrative cycle in playback order.');
  // A missing shot shifts every later answer, so settle the coverage before judging any of them.
  for (const [i,[id,rows]] of [...groups].entries()) {
    const entry=review[i];
    if ((report.unified ? entry?.sequence : entry?.cycle)!==id || entry?.shots?.length!==rows.length ||
        (report.unified ? entry.cycle : entry.sequence)!==undefined || rows.some((u,j)=>entry.shots[j]?.id!==u.id))
      throw Error('cut_review_coverage: cover every retained shot in '+id+' once, in playback order.');
  }
  const losses=new Set(), problems=[];
  const gather=check=>{ try { check(); } catch (error) { problems.push(error.message); } };
  for (const [i,[id,rows]] of [...groups].entries()) {
    const entry=review[i];
    if (report.unified) {
      const previous = units[units.indexOf(rows[0])-1];
      gather(()=>require('./compare-ending.js').requireComparison(board,report.cycles.find(q=>q.id===id),previous,rows,entry));
    }
    const tests=[entry.stakes,entry.shorterVersion,entry.earlierRevealCost];
    if (!tests.every(specific) || new Set(tests.map(normalize)).size!==tests.length)
      problems.push('cut_review_alternative: compare the shorter version and the cost of revealing the answer earlier in '+id);
    for (const [j,u] of rows.entries()) gather(()=>requireRetainedCue(u,entry.shots[j],losses));
  }
  if (problems.length) throw Error(problems.join('\n'));
}

module.exports={narrative,requireShotRead,scriptUnits,boardUnits,inspectCuts,cutPerformance,cutEvidence,cutPacket,narrativeBoard,requireCutReview};
