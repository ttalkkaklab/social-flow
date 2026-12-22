'use strict';

// One set of boundaries in playback order. The old readers consume a projection,
// never a second editable list of shots or a second copy of the dialogue.
const {storyEntries} = require('./story-pacing.js');
const {lost} = require('./observed-reads.js');
const {estimateSpeech} = require('../../_shared/scene-acting.js');
const {storyPerformance,shotEvents,orderedPerformance,performedMoments} = require('./story-performance.js');
const fields = ['goal','attempt','discovery','judgment','choice','consequence'];
const unified = board => board?.STRUCTURE?.version === 'structure-v2';
const text = value => typeof value === 'string' && value.trim();
const distinct = values => [...new Set(values)];
const fail = message => { throw Error('sequence_evidence: ' + message); };

function playback(board) {
  const cards = storyEntries(board,true);
  const ids = cards.map(({s})=>s.id);
  if (!ids.length || !ids.every(text) || distinct(ids).length !== ids.length ||
      require('./shot-direction.js').playbackEntries(board.SCENES).some(r=>r.unscheduled))
    fail('schedule each shot with a unique ID before assigning sequences');
  const sequences = board.STRUCTURE.sequences;
  const starts = sequences.map(q=>q.fromShot == null ?
    cards.findIndex(({s})=>s.type!=='broll' && q.scenes.includes(s.scene)) : ids.indexOf(q.fromShot));
  if (!starts.length || starts.some((n,i)=>i ? n <= starts[i-1] : n !== 0))
    fail('start at the first shot and advance in playback order');
  return sequences.map((q,i)=>({q,shotIds:ids.slice(starts[i],starts[i+1])}));
}

function missingRead(s,m) {
  const w=m.readWindow;
  return !w ? !!m.requiresRead : !Number.isFinite(w.start) || !Number.isFinite(w.end) ||
    w.start<0 || w.end<=w.start || lost(s,[w]).length>0;
}

function audienceEvents(board, byPosition) {
  const events = new Map();
  // Use the same synthetic action and speech as the blind cut export on old boards.
  const view={...board,STORY:{...board.STORY,authoring:'story-first'}};
  const performance = storyPerformance(view,{audienceOnly:true});
  let speech=0,card=0;
  const index = new Map(performance.map((row,position)=>[row.shot+'/'+row.event,{...row,position}]));
  for (const {s,i} of storyEntries(board,true)) {
    card++;
    const beats=board.STRUCTURE?.scenes?.find(sc=>sc.no===s.scene)?.pictureBeats ?? [];
    const placed=new Set(require('./shot-moments.js').keys(s));
    const origins=new Map();
    const raw=shotEvents(view,s,origins);
    // Use speech endpoints on the same shot clock when only the visual decision
    // has a window. An unmeasured action still has no defensible end.
    const timed=s.moments?.some(m=>m.readWindow) ? performedMoments(view,s,raw.map(e=>
      e.group && !e.character ? {...e,character:s.narration?.[e.group-1]?.speaker} : e)).flatMap(m=>m.events) : [];
    // A handwritten action can paraphrase its picture beat. Match by key
    // before deciding whether the clock can separate two events in this shot.
    const unmatched=new Set((s.moments ?? []).filter(m=>m.readWindow || m.requiresRead));
    const entries=orderedPerformance(raw).map(({j,e})=>{
      // Link a source key only when the actual performance contains its passage.
      // A guide image or a beat naming an action does not prove that it happened.
      const aliases=e.kind==='action' ? beats.filter(b=>placed.has(b.key)).flatMap(b=>
        (b.scenarioEvents ?? []).filter(key=>text(b.scenarioEvidence?.[key]) && e.text?.includes(b.scenarioEvidence[key])))
        : [s.narration?.[e.group-1]?.scenarioLine];
      const row = index.get((i+1)+'/'+(j+1));
      const keys=distinct([e.key,...aliases].filter(text));
      const moments=(s.moments ?? []).filter(m=>origins.get(j)===m || keys.includes(m.beatKey) ||
        (e.kind==='action' && text(m.visible) && e.text?.trim()===m.visible.trim()) ||
        beats.some(b=>b.key===m.beatKey && keys.some(key=>b.scenarioEvents?.includes(key))));
      for (const m of moments) unmatched.delete(m);
      return {j,e,keys,row,moments};
    });
    // A required view that cannot be placed or was cut cannot establish a
    // fact for a later shot, even if the writer used an unrelated event key.
    const missingView=[...unmatched].some(m=>missingRead(s,m));
    const spokenThrough=new Map();
    for (const [indexInShot,{j,e,keys,row,moments}] of entries.entries()) {
      if (['dialogue','narration'].includes(e.kind)) speech++;
      const windows=moments.map(m=>m.readWindow).filter(Boolean);
      const unreadable=missingView || moments.some(m=>missingRead(s,m));
      const window=windows.length ? {start:Math.min(...windows.map(w=>w.start)),end:Math.max(...windows.map(w=>w.end))} : undefined;
      const point=timed[indexInShot];
      const start=e.kind==='action' ? point?.startSeconds : point?.speechStartSeconds;
      const end=e.kind==='action' ? point?.endSeconds : point?.speechEndSeconds;
      const clock=Number.isFinite(start) && Number.isFinite(end) && end>start ? {start,end} : undefined;
      const line=s.narration?.[e.group-1];
      // A visual window can anchor a line after an untimed action. It cannot
      // shorten the speech or reset consecutive fragments of the same beat.
      if (window && line && e.kind!=='action') {
        const origin=origins.get(j) ?? (moments.length===1 ? moments[0] : undefined);
        const duration=Math.max(line.spokenSeconds || 0,estimateSpeech(line.tts,board.STORY?.language)?.seconds || 0);
        const finish=clock?.end ?? ((spokenThrough.get(origin) ?? window.start)+duration);
        if (origin) spokenThrough.set(origin,finish);
        window.start=Math.min(window.start,clock?.start ?? window.start);
        window.end=Math.max(window.end,finish);
      }
      const cue={...row,id:s.id,scene:s.scene,card,speech,speaker:line?.speaker ?? e.character,unreadable,window,clock,unmatched:unmatched.size>0};
      if (row && byPosition) byPosition.set(row.shot+'/'+row.event,cue);
      for (const key of keys) {
        const prior=events.get(key);
        const turn=line?.scenarioLine===key && ['dialogue','narration'].includes(e.kind);
        const part={...cue,key,turn};
        if (!prior) {
          events.set(key,{...part,ids:[s.id]});
          continue;
        }
        // Only consecutive fragments of one bound speech turn may share a key.
        // Do not join two performances by different speakers or across a lost cue.
        const tail=prior.end ?? prior;
        if (!turn || !tail.turn || tail.speech+1!==speech || card-tail.card>1 || !row?.quote || !prior.quote ||
            tail.position>=part.position || tail.scene!==part.scene || tail.kind!==part.kind ||
            tail.delivery!==part.delivery || tail.speaker!==part.speaker) {
          events.set(key,{ambiguous:true});
          continue;
        }
        events.set(key,{...prior,quote:prior.quote+' '+part.quote,end:part,ids:distinct([...prior.ids,s.id]),
          unreadable:prior.unreadable || unreliable(part)});
      }
    }
  }
  return events;
}

function unreliable(row) {
  return !text(row?.quote) || row.unreadable || row.unresolvedTiming || row.unresolvedVisual ||
    row.ambiguousSpeech || row.conflictingAction;
}

function before(start,b) {
  const a=start.end ?? start;
  if (a.position >= b.position) return false;
  if (a.id!==b.id) return true;
  if (a.unmatched || b.unmatched || (a.together && a.together===b.together)) return false;
  if (!a.window && !b.window) return true;
  const cue=a.window ?? a.clock, decision=b.window ?? b.clock;
  return !!cue && !!decision && cue.end<=decision.start;
}

// A blind prefix may never include a cue that is only written earlier. When
// timings disagree, withhold the packet until the ordering can be repaired.
function checkPrefix(byPosition,rows,target) {
  if (unreliable(target)) fail('cannot isolate the decision');
  for (const row of rows.filter(row=>row.shot===target.shot)) {
    const part=byPosition.get(row.shot+'/'+row.event);
    if (part ? unreliable(part) || !before(part,target) : target.window)
      fail('cannot verify a cue before this decision');
  }
}

function resolveSequences(board, draftIssues) {
  const events = audienceEvents(board);
  const locate = key => {
    const row = events.get(key);
    if (row?.ambiguous) fail('ambiguous event '+key);
    if (unreliable(row))
      fail('missing, cut or ambiguous performance for '+key);
    return row;
  };
  const needs=board.STRUCTURE.sequences.flatMap(q=>q.mustUnderstand ?? []);
  function assemble({q,shotIds}) {
    const local = key=>{
      const row = locate(key);
      if (!row.ids.every(id=>shotIds.includes(id))) fail(q.id+' does not own '+key);
      return row;
    };
    const ordered = (a,b)=>{
      if (!before(locate(a),locate(b))) fail(a+' must be seen or heard before '+b);
    };
    const steps = {}, unavailable=[], missing=[];
    const roleRef = key=>{
      const row=events.get(key);
      if (q.legacySources && row?.ids?.every(id=>shotIds.includes(id)) && unreliable(row)) {
        unavailable.push(key);
        return row;
      }
      return local(key);
    };
    for (const role of fields) {
      const raw = q.steps?.[role];
      const step = raw?.notes ? {
        text:raw.notes.map(n=>n.text).join(' / '),shots:distinct(raw.notes.flatMap(n=>n.shots)),
        ...(raw.notes.every(n=>n.events) && {events:distinct(raw.notes.flatMap(n=>n.events))}),
        notes:raw.notes,
      } : Array.isArray(raw) ? {events:raw} : raw;
      for (const note of raw?.notes ?? []) {
        if (note.events && JSON.stringify(distinct(note.events.flatMap(key=>roleRef(key).ids)))!==JSON.stringify(note.shots))
          fail(q.id+'.'+role+' archived shots conflict with events');
      }
      if (!step && draftIssues) {
        missing.push(role);
        steps[role]={shots:[]};
        continue;
      }
      if (!step) fail(q.id+' needs '+role);
      if (step.events && (!step.events.length || distinct(step.events).length!==step.events.length)) fail(q.id+'.'+role+' needs distinct keys');
      const refs = step.events?.map(roleRef);
      if (refs?.some((r,i)=>i && (refs[i-1].end ?? refs[i-1]).position >= r.position)) fail(q.id+'.'+role+' event order');
      const derived = refs && distinct(refs.flatMap(r=>r.ids));
      if (step.shots && derived && JSON.stringify(derived)!==JSON.stringify(step.shots))
        fail(q.id+'.'+role+' shots conflict with events');
      steps[role] = {...step,shots:derived ?? step.shots ?? [],text:step.text ?? refs?.map(r=>r.quote).join(' / ')};
    }
    if (missing.length) draftIssues.push({where:q.id,missing,what:'Bind these roles to performance: '+missing.join(', ')});
    if (steps.choice.events && steps.consequence.events) {
      const first=roleRef(steps.choice.events[0]), last=roleRef(steps.consequence.events.at(-1));
      if (first.position>last.position && !(first.id===last.id && first.together && first.together===last.together))
        fail(q.id+' consequence precedes the choice');
    }
    const bound = q.answerEvent && local(q.answerEvent);
    const answer = bound?.end ?? bound;
    if (answer && q.payoff!=null && q.payoff!==answer.scene) fail(q.id+' payoff conflicts with answerEvent');
    if (q.payoff!=null && !board.SCENES.some(s=>shotIds.includes(s.id) && s.scene===q.payoff))
      fail(q.id+' payoff is outside this sequence');
    for (const need of q.mustUnderstand ?? []) {
      local(need.before);
      if (!text(need.fact) || !need.evidence?.length) fail(q.id+' missing decision evidence');
      for (const key of need.evidence) ordered(key,need.before);
    }
    for (const hold of q.withholdUntil ?? []) {
      local(hold.event);
      if (needs.some(need=>need.fact.normalize('NFKC').trim()===hold.fact.normalize('NFKC').trim() &&
          !before(local(hold.event),locate(need.before)))) fail(q.id+' needs a fact before its reveal');
    }
    for (const link of q.payoffLinks ?? []) {
      local(link.to);
      ordered(link.from,link.to);
    }
    // Compare the first cue of each step. A single action may serve several steps.
    let previous;
    for (const role of fields) {
      const key = steps[role].events?.[0];
      if (!key) continue;
      const row = roleRef(key);
      if (previous && previous.row.position > row.position &&
          !(previous.row.id===row.id && row.together && row.together===previous.row.together)) {
        const what = q.id+' '+role+' precedes '+previous.role;
        if (draftIssues) draftIssues.push({where:q.id,what,stepOrder:true});
        else fail(what);
      }
      previous = {role,row};
    }
    return {...q,shotIds,...steps,unavailable:distinct(unavailable),purpose:q.purpose ?? steps.goal.text,
      ...(answer && {payoff:answer.scene,answerShot:answer.id})};
  }
  return playback(board).map(range=>{
    if (!draftIssues) return assemble(range);
    try { return assemble(range); }
    catch (error) {
      const {q,shotIds}=range;
      draftIssues.push({where:q.id,what:error.message});
      // A stale citation must not hide the other sequences or redirect a camera.
      return {...q,shotIds,unavailable:[],...Object.fromEntries(fields.map(k=>[k,{shots:[]}]))};
    }
  });
}

// Keep incomplete drafts readable. Require the audience test only at review.
function sequenceFindings(groups,missingIntent) {
  const findings = [];
  const bad=(where,what,ko)=>findings.push({level:'bad',code:'sequence_incomplete',where,what,...(ko && {ko})});
  const labels={question:'시청자가 품을 질문을 적어 주세요.',stakes:'이 선택에 무엇이 걸려 있는지 적어 주세요.',purpose:'이 시퀀스에서 무엇이 달라지는지 적어 주세요.'};
  for (const q of groups) {
    for (const key of q.unavailable) bad(q.id,'Recheck missing or cut evidence for '+key,key+' 근거가 편집본에 남아 있는지 확인해 주세요.');
    for (const key of ['question','stakes','purpose']) if (!text(q[key])) bad(q.id,'Supply '+key,labels[key]);
    if (q.legacySources?.length>1 && (!q.phase || (distinct(q.legacySources.map(r=>r.actor)).length>1 && q.actor===distinct(q.legacySources.map(r=>r.actor)).join(' / '))))
      bad(q.id,'Resolve the combined actor and phase before approval.','합친 구간의 기준 인물과 기획·편집 상태를 확인해 주세요.');
    if (q.legacySources?.length>1 && Object.values(q.steps ?? {}).some(step=>step?.notes))
      bad(q.id,'Resolve the imported roles against this sequence before approval.','이전 기록을 바탕으로 여섯 역할의 근거를 확인해 주세요.');
    if (!q.answerEvent) bad(q.id,'Bind the first answer to retained performance.','답이 처음 드러나는 행동이나 대사를 연결해 주세요.');
    for (const role of fields) if (!q[role].events?.length)
      bad(q.id,'Bind '+role+' to a performed event.',role+' 단계의 근거가 되는 행동이나 대사를 연결해 주세요.');
    for (const key of q.choice.events ?? []) {
      if (!q.mustUnderstand?.some(need=>need.before===key))
        bad(q.id,'Identify the prior cue that makes '+key+' understandable.',key+' 선택을 이해하려면 앞서 어떤 단서가 필요한가요?');
    }
  }
  for (const id of missingIntent) bad(id,'Supply shot.feel and shot.info.','이 샷에서 시청자가 느끼고 알게 될 내용을 적어 주세요.');
  return findings;
}

function sequenceView(rows,report) {
  if (!report.unified) return rows;
  return rows.map(row=>{
    const group=report.cycles?.find(q=>q.id===row.id);
    if (!group) return row;
    return {...row,shotIds:group.shotIds,purpose:group.purpose,payoff:group.payoff,answerShot:group.answerShot,
      steps:Object.fromEntries(fields.filter(key=>group[key].shots?.length || row.steps?.[key])
        .map(key=>[key,group[key].shots?.length ? group[key] : row.steps[key]])),
      timing:report.timing?.find(t=>t.id===row.id),
      viewerLinks:report.viewerLinks?.filter(link=>group.shotIds.includes(link.to.id)),
      findings:report.findings.filter(f=>f.where===row.id || group.shotIds.includes(f.where) ||
        f.ids?.some(id=>group.shotIds.includes(id)))};
  });
}

module.exports={fields,unified,playback,audienceEvents,checkPrefix,resolveSequences,sequenceFindings,sequenceView};
