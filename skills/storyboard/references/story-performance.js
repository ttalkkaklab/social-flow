(function (root) {
'use strict';

const text = x => typeof x === 'string' && !!x.trim();
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const cueText = value => text(value) ? value.trim().replace(/\s+/g, ' ') : '';

function matchesEventQuote(quote, excerpt) {
  return text(quote) && text(excerpt) && quote.includes(excerpt) &&
    excerpt.trim().length >= Math.min(12, Math.ceil(quote.trim().length / 2));
}

// A linked action shares the speech moment even if its storage position comes earlier.
function orderedPerformance(raw) {
  const groups = new Map();
  raw.forEach((e, j) => {
    if (['dialogue', 'narration'].includes(e?.kind) && Number.isInteger(e.group) && e.group > 0)
      groups.set(e.group, groups.has(e.group) ? null : j);
  });
  const linked = new Set(raw.filter(e => e?.kind === 'action' && groups.get(e.withGroup) != null).map(e => groups.get(e.withGroup)));
  return raw.map((e, j) => {
    const anchor = e?.kind === 'action' ? groups.get(e.withGroup) : undefined;
    const moment = anchor ?? j;
    return { e, j, moment, ...(linked.has(moment) ? { together: moment + 1 } : {}),
      ...(e?.withGroup !== undefined && anchor == null ? { unresolvedTiming: true } : {}) };
  }).sort((a, b) => a.moment - b.moment || a.j - b.j);
}

// A story-first board writes each shot's action and lines once, where the video model reads them.
// With no authored performance, the shot's events are that action and then its lines in order.
function shotEvents(win, s, origins) {
  const authored = Array.isArray(s?.performance) ? s.performance : [];
  if (authored.length || win?.STORY?.authoring !== 'story-first' || !object(s)) return authored;
  const routing = typeof module === 'object' && module.exports ? require('./render-routing.js') : root.RENDER_ROUTING;
  const scene = win.STRUCTURE?.scenes?.find(row => row?.no === s.scene);
  const action = routing.performedShotAction(s,scene);
  const lines = Array.isArray(s.narration) ? s.narration : [];
  const spoken = lines.map((n,g)=>({kind:n?.delivery==='voiceover' ? 'narration':'dialogue',group:g+1,character:n?.speaker,
    ...(text(n?.to) ? {to:n.to} : {}), ...(object(n?.audience) ? {audience:n.audience} : {})}));
  // A continuous shot can reveal an object after a line. Preserve the picture
  // beat's place in the shot and never expose a later state in the first prefix.
  if (Array.isArray(s.moments) && s.moments.length && !routing.suppliedFootage(s)) {
    const rows = [], used = new Set();
    const beats = new Map(scene?.pictureBeats?.map(b=>[b.key,b]));
    const sentences = action.match(/[^.!?。！？]+[.!?。！？]*\s*/gu)?.map(cueText).filter(Boolean) || [];
    const compact = x=>cueText(x).replace(/\s+/gu,'');
    let next = 0, offset = 0;
    for (const [i,m] of s.moments.entries()) {
      const beat = beats.get(m?.beatKey);
      // A visible-state description can paraphrase the actual action. Prefer
      // the adapted passage or its corresponding sentence in the shot action.
      const excerpts = Object.values(beat?.scenarioEvidence || {}).filter(x=>text(x) && action.includes(x));
      const visible = cueText(m?.visible);
      const passage = excerpts.at(-1) || (sentences.length===s.moments.length ? sentences[i] : visible);
      const index = passage ? action.indexOf(passage,offset) : -1;
      if (index>=0) {
        // Keep the source window beside the private index, never in the audience packet.
        if (origins instanceof Map) origins.set(rows.length,m);
        rows.push({kind:'action',text:action.slice(offset,index+passage.length).trim()});
        offset = index+passage.length;
      } // A guide picture alone cannot add an action to the performed text.
      const source = beat?.sourceSpeech;
      if (!source || used.has(beat.key)) continue;
      used.add(beat.key);
      let actual = '', end = next;
      const expected = compact(source.text);
      while (end<lines.length && actual.length<expected.length) {
        const line = lines[end];
        if (line?.sentenceId && source.sentenceId && line.sentenceId!==source.sentenceId) break;
        actual += compact(line?.tts);
        end++;
      }
      if (actual===expected) {
        if (origins instanceof Map) {
          for (let k=next;k<end;k++) origins.set(rows.length+k-next,m);
        }
        rows.push(...spoken.slice(next,end));
        next = end;
      }
    }
    const rest = action.slice(offset).trim();
    if (rest && !rows.some(e=>e.text===rest)) rows.push({kind:'action',text:rest});
    if (rows.length && next===spoken.length) return rows;
    if (used.size) return rows.concat(spoken.slice(next).map(e=>({...e,unplaced:true})));
  }
  return (action ? [{kind:'action',text:action.trim()}] : []).concat(spoken);
}

// A recorded clip or graphic can supersede a handwritten performance. A
// conflicting copy cannot establish how the action interleaves with speech.
function actionConflict(win, card, raw) {
  if (!card?.performance?.length) return false;
  const routing = typeof module === 'object' && module.exports ? require('./render-routing.js') : root.RENDER_ROUTING;
  const scene = win.STRUCTURE?.scenes?.find(row => row?.no === card.scene);
  if (!routing.suppliedFootage(card) && (scene?.render?.mode || card.shot?.render?.mode) !== 'motion_html') return false;
  const action = cueText(routing.performedShotAction(card,scene));
  const scripted = orderedPerformance(raw).filter(({e}) => e?.kind === 'action').map(({e}) => e.text).join(' ');
  return !!action && action !== cueText(scripted);
}

// Use the existing shot clock. Unknown timings must never pull a later sound
// forward through a blind prefix or turn an estimate into an observed edit.
function performedMoments(win, card, raw = shotEvents(win,card)) {
  const acting = typeof module === 'object' && module.exports ? require('../../_shared/scene-acting.js') : root.SCENE_ACTING;
  if (!acting || !raw.length) return [];
  const language = win.STORY?.language;
  const fps = win.STRUCTURE?.scenes?.find(s=>s.no===card.scene)?.videoDirection?.fps ?? 24;
  let timed;
  try {
    timed = acting.planScenePerformance({...card,performance:raw,timelineFps:fps},
      n=>Math.max(n.spokenSeconds || 0,acting.estimateSpeech(n.tts,language)?.seconds || 0)).performance;
  } catch { return []; } // The contract checker reports malformed drafts separately.
  const moments = [];
  for (const {j,moment} of orderedPerformance(raw)) {
    if (moments.at(-1)?.moment!==moment) moments.push({moment,events:[],end:0});
    const row = moments.at(-1);
    row.events.push(timed[j]);
    const end = timed[j]?.endSeconds;
    row.end = end == null || row.end == null ? null : Math.max(row.end,end);
  }
  return moments;
}

// A visible change lands at its endpoint. A quote needs its whole spoken
// interval, excluding the actor's lead-in, tail and any longer linked action.
function evidenceEnd(event) {
  return event?.kind === 'action' ? event.endSeconds : event?.speechEndSeconds;
}

function retainedEvidence(event, edit, duration) {
  if (!edit) return true;
  const end = evidenceEnd(event);
  const start = edit.in ?? 0;
  if (end == null) {
    // With no timing, a partial cut cannot establish that the cue survived.
    // The following line may also lack an onset.
    return start === 0 && (edit.out == null || (duration > 0 && edit.out + 1e-6 >= duration));
  }
  return end > start && end <= (edit.out ?? Infinity) + 1e-6 &&
    (event.kind === 'action' || event.speechStartSeconds >= start - 1e-6);
}

// Performance is ordered observable evidence. Intent/subtext is deliberately excluded.
// Speech points at the production text instead of maintaining another script copy.
function storyPerformance(win, { audienceOnly = false, estimateUntimedActions = false } = {}) {
  const scenes = Array.isArray(win.SCENES) ? win.SCENES : [];
  const direction = typeof module === 'object' && module.exports ? require('./shot-direction.js') : root.SHOT_DIRECTION;
  const order = direction.playbackEntries(scenes).filter(row => !row.unscheduled && row.s.type !== 'outro');
  return order.flatMap(({i}) => {
    const raw = shotEvents(win, scenes[i]);
    const conflictingAction = actionConflict(win,scenes[i],raw);
    const transcriptGroups = (Array.isArray(win.STORY?.transcripts) ? win.STORY.transcripts : []).find(t => t?.shot === i + 1)?.groups;
    const expected = Math.max(scenes[i]?.narration?.length ?? 0,transcriptGroups?.length ?? 0);
    const groups = raw.filter(e => ['dialogue','narration'].includes(e?.kind)).map(e => e.group);
    const ambiguousSpeech = raw.some(e=>e?.unplaced) || groups.length !== expected || groups.some((group,index) =>
      group !== index+1 || (!text(scenes[i].narration?.[index]?.tts) && !text(transcriptGroups?.[index]?.text)));
    const all = orderedPerformance(raw);
    const at = scenes[i].openingSound?.atSeconds ?? 0;
    const edit = scenes[i].edit;
    const timed = audienceOnly && (at>0 || edit) ? performedMoments(win,scenes[i],raw) : [];
    const events = timed.flatMap(row=>row.events);
    let duration;
    if (audienceOnly && edit?.out != null && all.some((_,index)=>evidenceEnd(events[index])==null)) {
      // Include every line and its pauses, even when the card understates the run.
      const clock = typeof module === 'object' && module.exports ? require('./shot-moments.js') : root.SHOT_MOMENTS;
      const scene = win.STRUCTURE?.scenes?.find(s=>s.no===scenes[i].scene);
      try { duration = clock.timing(scenes[i],scene,win.STORY?.language).seconds; }
      catch { /* An unresolved draft cannot establish full playback. */ }
    }
    const kept = e => estimateUntimedActions && e?.kind==='action' && evidenceEnd(e)==null ||
      retainedEvidence(e,edit,duration);
    const ordered = all.filter(({e},index)=>!audienceOnly || kept(events[index] ?? e));
    const onset = at>0 ? timed.find(row=>row.events.some(e=>kept(e) && evidenceEnd(e)>at)) : null;
    const delayed = timed.length && timed.at(-1).end!=null && !onset;
    const soundMoment = at <= 0 ? ordered[0]?.moment : delayed ? undefined : onset?.moment ?? ordered.at(-1)?.moment;
    const audible = audienceOnly && at >= (edit?.in ?? 0) && at < (edit?.out ?? Infinity) &&
      cueText(scenes[i].openingSound?.description);
    const rows = ordered.map(({e, j, together, unresolvedTiming, moment}, position) => {
      const s = scenes[i], validGroup = Number.isInteger(e?.group) && e.group > 0;
      const n = validGroup && Array.isArray(s.narration) ? s.narration[e.group - 1] : undefined;
      const transcript = validGroup && Array.isArray(transcriptGroups) ? transcriptGroups[e.group - 1] : undefined;
      const speech = [n?.tts, transcript?.text];
      const quote = e?.kind === 'action' ? (text(e.text) ? e.text : '')
        : ['dialogue', 'narration'].includes(e?.kind) ? speech.find(text) || '' : '';
      const visual = ['dialogue','narration'].includes(e?.kind) && cueText(e.videoDirection || n?.acting?.visual);
      const alreadyShown = win.STORY?.authoring === 'story-first' && !s.performance?.length &&
        raw.some(action=>action.kind==='action' && cueText(action.text)===visual);
      const unresolvedVisual = visual && !alreadyShown && !raw.some(action => action?.kind === 'action' && action.withGroup === e.group &&
        text(action.text) && [cueText(action.text), cueText(action.videoDirection)].includes(visual));
      if (audienceOnly) {
        // Even a file or cast ID can identify a disguised caller. Public labels apply to this instant only.
        if (unresolvedTiming) return { shot:i + 1, event:j + 1, kind:e?.kind, quote:'', unresolvedTiming:true };
        // Give the reader only the sounds in this prefix. A shot-wide cue can
        // disclose the reveal, so hold it until the final event of the shot.
        const opening = moment === soundMoment && ordered[position-1]?.moment!==moment && audible;
        const heard = j===all.at(-1)?.j && (timed.at(-1)?.end ?? 0)<=(edit?.out ?? Infinity)+1e-6 &&
          cueText(s.sound?.diegetic);
        const sounds = [...new Set([opening,heard].filter(Boolean))];
        return { shot: i + 1, event: j + 1, kind: e?.kind, quote, ...(sounds.length ? {sounds} : {}), ...(together ? {together} : {}), ...(unresolvedVisual ? {unresolvedVisual:true} : {}),
          ...(ambiguousSpeech ? {ambiguousSpeech:true} : {}), ...(conflictingAction ? {conflictingAction:true} : {}),
          ...(text(e?.audience?.speaker) ? { character: e.audience.speaker } : {}),
          ...(text(e?.audience?.listener) ? { to: e.audience.listener } : {}),
          ...(['on_screen', 'off_screen', 'voiceover'].includes(n?.delivery) ? { delivery: n.delivery } : {}) };
      }
      return { shot: i + 1, ...(text(s.id) ? { shotId: s.id } : {}), event: j + 1, ...(together ? {together} : {}), ...(unresolvedTiming ? {unresolvedTiming:true} : {}),
        ...(unresolvedVisual ? {unresolvedVisual:true} : {}), ...(ambiguousSpeech ? {ambiguousSpeech:true} : {}),
        ...(conflictingAction ? {conflictingAction:true} : {}),
        ...(text(n?.sub) && n.sub !== quote ? {displayText:n.sub} : {}),
        ...(['dialogue', 'narration'].includes(e?.kind) && text(n?.id) ? { lineId: n.id } : {}),
        ...(['dialogue', 'narration'].includes(e?.kind) && text(n?.delivery) ? { delivery: n.delivery } : {}),
        kind: e?.kind, character: e?.character,
        to: e?.to, group: e?.group, quote, ...(!quote ? {unresolved: true} : {}) };
    });
    // When the edit ends between an audible onset and the next visible change,
    // the audience still hears that cue. Keep it out of the earlier prefix.
    if (audible && !ordered.some(row=>row.moment===soundMoment))
      rows.push({shot:i+1,event:raw.length+1,kind:'sound',quote:audible});
    return rows;
  });
}

function sameMoment(a, b) {
  return !!a && !!b && a.shot === b.shot && (a.together ?? a.event) === (b.together ?? b.event);
}

function beatRange(beat, events) {
  function position(ref) {
    if (!object(ref) || !Number.isInteger(ref.event) || ref.event < 1) return -1;
    if (text(ref.shotId) === Number.isInteger(ref.shot)) return -1;
    return events.findIndex(e => e.event === ref.event && (text(ref.shotId) ? e.shotId === ref.shotId : e.shot === ref.shot));
  }
  if (!object(beat)) return [-1, -1];
  if (beat.start !== undefined || beat.end !== undefined) return [position(beat.start), position(beat.end)];
  return [events.findIndex(e => e.shot === beat.shot), events.findLastIndex(e => e.shot === beat.shot)];
}

function checkBeatRanges(beats, events, publicEvents, fail) {
  if (!Array.isArray(beats) || !beats.length) {
    if (events.length) fail('STORY.beats has no authored change to review');
    return;
  }
  let previousEnd = -1, previousEvidence = '';
  const indexed = beats.map((beat, i) => ({i, beat, bounds:beatRange(beat, events)}));
  // Whole-shot notes historically had no ordering constraint, including appended b-roll.
  if (beats.every(b => b && b.start === undefined && b.end === undefined))
    indexed.sort((a,b) => a.bounds[0] - b.bounds[0]);
  for (const {i, beat, bounds} of indexed) {
    const where = 'STORY.beats[' + i + ']';
    if (!object(beat) || !text(beat.change) || !text(beat.necessity)) {
      fail(where + ' needs change and necessity'); continue;
    }
    const [start, end] = bounds;
    if (start < 0 || end < start || start <= previousEnd) {
      fail(where + ' needs existing event bounds in playback order without overlap'); continue;
    }
    if (sameMoment(events[start - 1], events[start]) || sameMoment(events[end], events[end + 1]))
      fail(where + ' splits simultaneous evidence. Put the beat boundary before or after the whole moment.');
    const evidence = JSON.stringify(publicEvents.slice(start, end + 1).map((e, i, rows) =>
      [e.kind, e.character, e.to, e.delivery, e.quote.trim().replace(/\s+/g, ' '), i > 0 && sameMoment(rows[i - 1], e)]));
    if (start === previousEnd + 1 && evidence === previousEvidence)
      fail(where + ' repeats the preceding performed evidence exactly; inspect the change from the viewer’s position');
    previousEnd = end; previousEvidence = evidence;
  }
}

function checkPerformanceStory(win, { requireReview = false, hash } = {}) {
  const errors = [], fail = s => errors.push(s), story = win.STORY;
  const scenes = Array.isArray(win.SCENES) ? win.SCENES : [];
  // The story tools write no performance record, and STORY.opening has another shape there.
  if (story.authoring === 'story-first' && !scenes.some(s => Array.isArray(s?.performance) && s.performance.length))
    return ['story-first board with no performance record: check-story.js --text reads each shot from its action and lines; STORY.kind, cast and event references are not checked'];
  if (!['evidence', 'fiction', 'adapted'].includes(story.kind)) fail('STORY.kind must be evidence, fiction or adapted');
  if (!['narration', 'dialogue', 'visual', 'mixed'].includes(story.expression)) fail('STORY.expression is required');
  for (const key of ['viewerNeed', 'thesis', 'basis', 'endingReason']) if (!text(story[key])) fail('STORY.' + key + ' is required');
  if (story.kind === 'adapted' && !text(story.adaptationBoundary)) fail('STORY.adaptationBoundary is required');
  const cast = Array.isArray(story.cast) ? story.cast : [], ids = new Set();
  for (const c of cast) {
    if (!object(c) || !text(c.id) || ids.has(c.id)) { fail('STORY.cast requires unique character IDs'); continue; }
    ids.add(c.id);
    for (const key of ['role', 'want', 'voice', 'source']) if (!text(c[key])) fail('STORY.cast ' + c.id + ' requires ' + key);
  }
  if (!cast.length) fail('STORY.cast is required');
  if (story.transcripts !== undefined && !Array.isArray(story.transcripts)) fail('STORY.transcripts must be an array');
  for (const t of Array.isArray(story.transcripts) ? story.transcripts : [])
    if (!Number.isInteger(t?.shot) || !scenes[t.shot - 1] || scenes[t.shot - 1].type === 'outro') fail('transcript references an invalid shot');
  const used = new Set();
  scenes.forEach((s, i) => {
    if (!object(s)) { fail('shot ' + (i + 1) + ' must be an object'); return; }
    if (s.type === 'outro') return;
    const events = Array.isArray(s.performance) ? s.performance : [];
    if (!events.length) fail('shot ' + (i + 1) + ' requires performance events');
    for (const row of orderedPerformance(events)) if (row.unresolvedTiming)
      fail('shot ' + (i + 1) + ' event ' + (row.j + 1) + ' withGroup must identify one performed speech group in this shot');
    const groups = Array.isArray(s.narration) ? s.narration : [];
    const live = (Array.isArray(story.transcripts) ? story.transcripts : []).filter(t => t?.shot === i + 1);
    if (live.length > 1) fail('duplicate transcript for shot ' + (i + 1));
    const transcript = live[0];
    if (transcript && (groups.length || !text(transcript.source) || transcript.source !== (s.visual?.reuse?.clip || s.visual?.clip) ||
        !(s.visual?.reuse || s.visual?.source === 'recording') || !Array.isArray(transcript.groups))) fail('transcript requires matching live recording and no generated speech');
    let end = 0;
    for (const g of Array.isArray(transcript?.groups) ? transcript.groups : []) {
      if (!text(g?.text) || !Number.isFinite(g.start) || !Number.isFinite(g.end) || g.start < end || g.end <= g.start ||
          (s.visual?.reuse && g.end > s.duration)) fail('transcript requires ordered timed speech within the reused clip');
      end = g?.end;
    }
    const spoken = groups.length ? groups : Array.isArray(transcript?.groups) ? transcript.groups : [], seen = new Set();
    let lastGroup = 0;
    events.forEach(e => {
      if (!object(e) || !['action', 'dialogue', 'narration'].includes(e.kind)) { fail('invalid performance event'); return; }
      // An action nobody performs is an event in the world: a door slams in the wind, the power goes out.
      const worldEvent = e.kind === 'action' && e.character === undefined;
      if (!worldEvent && !ids.has(e.character)) fail('performance character is not cast: ' + e.character);
      if (!worldEvent) used.add(e.character);
      if (e.kind === 'action') {
        if (!text(e.text) || e.group !== undefined) fail('action requires visible text and no speech group');
      } else {
        const n = spoken[e.group - 1];
        if (!Number.isInteger(e.group) || !n || seen.has(e.group) || e.group <= lastGroup) fail('speech events require ordered unique narration groups');
        seen.add(e.group); lastGroup = e.group;
        if (!text(n?.tts) && !text(n?.sub) && !text(n?.text)) fail('speech group is empty');
        if (n?.speaker !== e.character) fail('speech speaker must equal performance character');
        if (e.text !== undefined) fail('speech event must reference a group, not duplicate text');
        if (e.kind === 'dialogue' && !ids.has(e.to) && !['self', 'audience', 'unidentified'].includes(e.to)) fail('dialogue requires a known addressee or unidentified in-world listener');
      }
    });
    if (seen.size !== spoken.length) fail('performance must include every speech group exactly once');
  });
  for (const id of ids) if (!used.has(id)) fail('unused STORY.cast member: ' + id);
  const events = storyPerformance(win), publicEvents = storyPerformance(win, {audienceOnly:true});
  for (const e of events) if (e.unresolvedVisual)
    fail('shot ' + e.shot + ' event ' + e.event + ' describes a concurrent visual in its speech direction but has no matching audience action. Link it with withGroup or move an earlier action to its actual moment.');
  const speech = events.filter(e => e.kind !== 'action');
  if (story.expression === 'visual' && speech.length) fail('visual expression must not contain speech');
  if (story.expression === 'dialogue' && speech.some(e => e.kind === 'narration')) fail('dialogue expression cannot include narrator speech');
  if (story.expression === 'narration' && speech.some(e => e.kind === 'dialogue')) fail('narration expression cannot include dialogue');
  function ref(r, label) {
    const index = events.findIndex(e => e.shot === r?.shot && e.event === r?.event);
    const e = publicEvents[index];
    if (!object(r) || !Number.isInteger(r.shot) || !Number.isInteger(r.event) || !matchesEventQuote(e?.quote,r.quote)) {
      fail(label + ' requires an exact observable event quote with 1-based shot/event'); return -1;
    }
    return index;
  }
  const opening = ref(story.opening, 'STORY.opening'), payoff = ref(story.payoff, 'STORY.payoff'), ending = ref(story.ending, 'STORY.ending');
  if (!sameMoment(events[opening], events[0])) fail('STORY.opening must reference the first event');
  if (!sameMoment(events[ending], events.at(-1))) fail('STORY.ending must reference the last event');
  if (payoff >= 0 && ((payoff < opening && !sameMoment(events[payoff], events[opening])) ||
    (payoff > ending && !sameMoment(events[payoff], events[ending])))) fail('STORY.payoff must fall between opening and ending');
  if (sameMoment(events[payoff], events[opening]) && story.reveal !== 'upfront') fail('opening payoff requires reveal upfront');
  if (!['held', 'upfront', 'none'].includes(story.reveal)) fail('STORY.reveal is required');

  checkBeatRanges(story.beats, events, publicEvents, fail);
  if (!requireReview) return errors;
  const review = story.review;
  if (!object(review)) return [...errors, 'STORY.review is absent; no prior review evidence is available'];
  if (review.hash !== hash) fail('STORY.review is stale; reread the current performance');
  if (review.verdict !== 'pass' || !Array.isArray(review.unresolved) || review.unresolved.length) fail('STORY.review reports an unresolved or non-pass result');
  for (const key of ['meaning', 'progression', 'payoff', 'grounding', 'character']) {
    const item = review[key];
    if (!object(item) || !text(item.reason) || !Array.isArray(item.refs) || !item.refs.length) { fail('STORY.review.' + key + ' needs reasoning and event evidence'); continue; }
    item.refs.forEach((r, i) => ref(r, 'STORY.review.' + key + '.refs[' + i + ']'));
  }
  return errors;
}
const api = { orderedPerformance, performedMoments, evidenceEnd, retainedEvidence, shotEvents, storyPerformance, beatRange, sameMoment, matchesEventQuote, checkPerformanceStory };
if (typeof module === 'object' && module.exports) module.exports = api;
else root.StoryPerformance = api;
})(typeof window === 'object' ? window : globalThis);
