'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {digest} = require('./revision.js');
const {readContract, scenarioPrerequisites} = require('../../storyboard/references/scenario-v2.js');
const {performanceRevision} = require('./storyboard.js');

const list = value => Array.isArray(value) ? value : [];
const text = value => typeof value === 'string' && /[\p{L}\p{N}]/u.test(value);
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(value);
const quoted = (line, quote) => text(line) && require('./synopsis-plan.js').cited(line,quote);
const normalize = value => text(value) ? value.trim().replace(/\s+/gu,' ') : '';
function reversed(option, earlier, later, draft, events) {
  if (!earlier || !later || earlier.beat !== later.beat) return later?.beat < earlier?.beat;
  const i = earlier.beat-1;
  const passages = [option.beats?.[i]?.quote,events.get(draft?.synopsisBeatEvents?.[i])?.text];
  return passages.filter(text).map(normalize).some(p => p.indexOf(normalize(later.quote)) < p.indexOf(normalize(earlier.quote)));
}
const empty = stage => ({stage, status:'not_recorded', interpretation:'not_reviewed', media:'not_viewed', subjects:[], findings:[]});

function file(dir, name) {
  const target = path.join(dir, name);
  try { return fs.lstatSync(target).isFile() ? fs.readFileSync(target,'utf8') : null; }
  catch { return null; }
}
function completed(dir) {
  const work = path.resolve(dir,'../.work');
  try {
    if (fs.lstatSync(work).isDirectory()) return JSON.parse(file(work,'production-workflow.json'))?.authoring ?? {};
  } catch { /* An old or unfinished episode has no usable receipt. */ }
  return {};
}

// Resolve only a named sibling in this channel. A checked revision is evidence
// of selection for this comparison. The author establishes series order and canon.
function selectedSibling(dir, source) {
  const slug = source?.episode;
  if (!dir || typeof slug !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(slug)) return;
  try {
    const here = fs.realpathSync(dir);
    const parent = path.dirname(here), episodes = path.dirname(parent);
    if (path.basename(here) !== 'storyboard' || path.basename(episodes) !== 'episodes') return;
    const prior = path.join(episodes,slug), board = path.join(prior,'storyboard');
    if (prior === parent || !fs.lstatSync(prior).isDirectory() || !fs.lstatSync(board).isDirectory() ||
        fs.realpathSync(prior) === parent) return;
    const synopsis = file(board,'synopsis.md'), scenario = file(board,'scenario.md'), saved = completed(board);
    if (!synopsis || !scenario || digest([synopsis,scenario]) !== saved.story) return;
    const plans = require('./synopsis-plan.js'), selected = plans.savedSynopsis(synopsis);
    if (!selected.presentation || !plans.sameStoryStages(selected.option.storyStages,JSON.parse(file(board,'story-stages.json')))) return;
    plans.scenarioBeatKeys(selected,scenario);
    return {selected,board,scenario,saved};
  } catch { return; }
}

function history(dir, source, known) {
  try {
    const sibling = selectedSibling(dir, source);
    if (!sibling || sibling.saved.story !== source.storyRevision) return;
    const {selected,board,scenario,saved} = sibling;
    const plan = selected.option.promises;
    if (plan?.version !== 1 || plan.continuity !== 'serial') return;
    const draft = readContract(scenario);
    // Recheck inherited arcs against their original question, even after several advances.
    const inputs = {option:selected.option, draft, dir, known};
    const reports = [coverage({...inputs,stage:'story',revision:saved.story,reading:saved.storyRead})];
    const script = file(board,'scenes.js');
    if (script !== null) {
      const win = require('../scenes-vm.js').evaluateWindowScript(script);
      const revision = performanceRevision(board,win,saved.story,scenario);
      if (saved.storyboard && saved.storyboard !== revision) return;
      reports.push(coverage({...inputs,stage:'storyboard',revision,
        reading:saved.storyboard === revision ? saved.storyboardRead : undefined,
        shots:(keys,events) => require('../../storyboard/references/scenario-continuity.js').promiseShots(win,keys,events)}));
    } else if (saved.storyboard || fs.existsSync(path.join(board,'scenes.js'))) return;
    if (reports.some(r => r.status !== 'linked')) return;
    return {plan, interpretation(name) {
      const reads = reports.map(r => r.subjects.find(s => s.id === name)?.interpretation);
      if (reads.includes('disputed') || reads.includes('stale')) return 'disputed';
      return reads.every(r => r === 'supported') ? 'supported' : 'not_reviewed';
    }};
  } catch { return; }
}

function carries(plan, dir, add, warn, known) {
  const incoming = list(plan.incoming);
  const get = source => {
    const key = JSON.stringify([source?.episode,source?.storyRevision]);
    if (!known.has(key)) {
      known.set(key,undefined);
      known.set(key,history(dir,source,known));
    }
    return known.get(key);
  };
  const prior = plan.previous && get(plan.previous);
  const address = src => 'in:' + src?.episode + ':' + src?.id;
  const expected = new Map();
  if (prior) {
    for (const row of list(prior.plan.outgoing)) {
      const src = {...plan.previous,id:row?.id};
      expected.set(address(src),src);
    }
    for (const row of list(prior.plan.incoming)) {
      if (row?.action === 'advance') expected.set(address(row.source),row.source);
    }
  } else if (plan.previous || incoming.length) {
    warn('carry_source_uncertain','previous','Confirm the preceding episode and its current completed story revision.');
  }
  for (const src of expected.values()) {
    if (!incoming.some(row => address(row?.source) === address(src))) {
      const name = address(src);
      add(name,'incoming',get(src)?.plan?.outgoing?.find(q => q?.id === src.id)?.question,[]);
      warn('carry_unanswered',name,'The previous ending has no cited answer or development in this episode.');
    }
  }
  for (const row of incoming) {
    const src = row?.source, name = address(src), origin = get(src);
    const matches = list(origin?.plan?.outgoing).filter(q => q?.id === src?.id);
    const item = matches[0];
    const subject = add(name,'incoming',item?.question,[['evidence',row?.evidence]]);
    subject.action = row?.action;
    if (!prior || matches.length !== 1 || !text(item?.question) || !id(src?.id) ||
        !['arc','cliffhanger'].includes(item?.kind) ||
        !expected.has(name) || expected.get(name)?.storyRevision !== src?.storyRevision) {
      warn('carry_source_uncertain',name,'Check the source question, its performed cue and the preceding episode’s open questions.');
      continue;
    }
    subject.source = src;
    subject.kind = item.kind === 'arc' ? 'incoming_arc' : 'incoming_cliffhanger';
    subject.sourceRead = prior.interpretation(src.episode === plan.previous.episode ? 'out:' + src.id : name);
    if (subject.sourceRead === 'disputed')
      warn('carry_source_uncertain',name,'The previous reading disputes this question. Review its cue before crediting the answer.');
    if (!['answer','advance'].includes(row.action) ||
        (item.kind === 'cliffhanger' && (row.action !== 'answer' || row.evidence?.beat !== 1)))
      warn('carry_unanswered',name,'Answer an immediate cliffhanger in the opening beat. Only a longer arc can advance without an answer.');
  }
}

// Reader observations are recorded before the subject IDs and intended answers
// are disclosed. Never turn a working link or an unchecked label into support.
function compare(subject, reading, revision, warn, speech) {
  const read = reading?.promiseRead;
  if (!read) return 'not_reviewed';
  if (!text(reading.readerId) || !revision || reading.revision !== revision) return 'stale';
  const rows = list(read.comparisons).filter(row => row?.subject === subject.id);
  if (!rows.length) return 'not_reviewed';
  const row = rows.find(row => row.assessment === 'disputed') ?? rows[0];
  const observed = list(row.observations).map(n => Number.isInteger(n) && n > 0 && list(read.observations)[n-1]);
  const accounts = observed.filter(item => text(item?.text));
  const binds = (item, endpoint) => item?.role === endpoint.role && quoted(endpoint.passage,item.quote) &&
    item.at === (speech.has(endpoint) ? speech.get(endpoint)(endpoint.passage,item.quote)[0] : endpoint.at);
  subject.observations = accounts;
  subject.reason = row.reason;
  const used = new Set();
  const missing = subject.endpoints.some(endpoint => {
    const match = accounts.find(item => !used.has(item) && binds(item,endpoint));
    used.add(match);
    return !match;
  });
  if (rows.length !== 1 || row.assessment !== 'supported' || !text(row.reason) || !observed.length ||
      accounts.length !== observed.length || !subject.endpoints.length ||
      missing || new Set(observed).size !== observed.length ||
      accounts.some(item => !subject.endpoints.some(endpoint => binds(item,endpoint)))) {
    warn('promise_mismatch',subject.id,'Compare the reader’s observation and exact citation for each role with this performance.');
    return 'disputed';
  }
  return 'supported';
}

function coverage({option, draft, stage = 'synopsis', dir, reading, revision, shots, stale, pending, known = new Map()}) {
  const report = empty(stage), plan = option?.promises, pairs = list(draft?.setups);
  if (plan === undefined && !pairs.length && draft?.reveal !== 'held') return report;
  const {subjects,findings} = report;
  const warn = (code,where,what) => {
    if (!findings.some(f => f.code === code && f.where === where && f.what === what))
      findings.push({level:'warn',code,where,what});
  };
  const {events} = scenarioPrerequisites(list(draft?.beats));
  const add = (name,kind,question,refs) => {
    if (subjects.some(s => s.id === name)) warn('promise_anchor_missing',name,'Use a unique subject ID.');
    const subject = {id:name, kind, question:text(question) ? question : '', endpoints:[]};
    subjects.push(subject);
    if (!text(question)) warn('promise_anchor_missing',name,'State the specific question or planted detail.');
    for (const [role, ref] of refs) {
      const {beat, quote} = ref ?? {};
      const endpoint = {role, beat, quote};
      subject.endpoints.push(endpoint);
      const inBeat = Number.isInteger(beat) && beat > 0 && quoted(option?.beats?.[beat-1]?.quote,quote);
      if (!inBeat) warn('promise_anchor_missing',name,'Quote the visible ' + role + ' passage in synopsis beat ' + beat + '.');
      if (!draft) {
        if (inBeat) Object.assign(endpoint,{at:String(beat),passage:quote});
        continue;
      }
      const key = draft.synopsisBeatEvents?.[beat-1], event = events.get(key);
      if (!event || event.ambiguous || draft.beats[event.beat-1]?.item === 'CTA' || !quoted(event.text,quote))
        warn('promise_anchor_missing',name,'Restore the ' + role + ' passage in event ' + (key || '?') + '.');
      else Object.assign(endpoint,{event:key,at:key,passage:quote});
    }
    return subject;
  };
  if (plan !== undefined) {
    const main = plan?.main;
    const refs = [['setup',main?.setup],...list(main?.progress).map(ref => ['progress',ref]),['payoff',main?.payoff]];
    if (main?.response) refs.push(['response',main.response]);
    const local = add('main','main',main?.question,refs);
    if (plan?.version !== 1 || !['serial','standalone'].includes(plan?.continuity) ||
        [plan?.incoming,plan?.outgoing,main?.progress].some(value => value !== undefined && !Array.isArray(value)))
      warn('promise_anchor_missing','main','Use a version 1 story promise and ordered reference arrays.');
    report.continuity = plan?.continuity;
    for (const [i,[role,ref]] of refs.entries()) {
      if (!i) continue;
      const last = refs[i-1][1];
      const before = events.get(local.endpoints[i-1].event), after = events.get(local.endpoints[i].event);
      if (reversed(option,last,ref,draft,events) || (role !== 'response' && ref?.beat === last?.beat) ||
          (before && after && before !== after && before.beat === after.beat && before.moment >= after.moment))
        warn('promise_order','main','Keep the setup, changes, answer and response in viewing order.');
    }
    for (const item of list(plan?.outgoing)) {
      const name = 'out:' + item?.id;
      add(name,item?.kind,item?.question,[['cue',item?.cue]]);
      if (plan?.continuity !== 'serial' || !id(item?.id) || !['cliffhanger','arc'].includes(item?.kind) ||
          (item.kind === 'cliffhanger' && (item.cue?.beat !== option.beats?.length ||
            reversed(option,main?.payoff,item.cue,draft,events) || normalize(item.question) === normalize(main?.question))))
        warn('cliffhanger_unearned',name,'Only a serial can carry a question. Earn a new cliffhanger at the ending after resolving the local question.');
    }
    if (plan?.previous || list(plan?.incoming).length) {
      if (plan.continuity !== 'serial') warn('carry_source_uncertain','main','Confirm that this episode continues a serial.');
      carries(plan,dir,add,warn,known);
    }
  }
  if (draft?.reveal === 'held' && !pairs.length) warn('promise_anchor_missing','plants','A held reveal needs a local setup and payoff.');
  for (const [i,pair] of pairs.entries()) {
    const name = 'plant:' + (i+1);
    const subject = add(name,'plant',pair?.detail,[]);
    subject.reinterpretation = pair?.reinterpretation;
    if (!(pair?.open < pair?.pay) || !text(pair?.reinterpretation))
      warn('promise_order',name,'Name the reinterpretation and use distinct narrative beats in order.');
    for (const [role,field] of [['setup','open'],['payoff','pay']]) {
      const n = pair?.[field], beat = Number.isInteger(n) && draft.beats?.[n-1];
      const candidates = list(beat?.events);
      const key = pair?.[field+'Event'] ?? (candidates.length === 1 ? candidates[0]?.key : null);
      const event = events.get(key);
      const endpoint = {role,scenarioBeat:n};
      subject.endpoints.push(endpoint);
      if (!event || event.beat !== n || event.ambiguous || beat?.item === 'CTA')
        warn('promise_anchor_missing',name,'Bind ' + field + 'Event to one performed event in narrative beat ' + n + '.');
      else Object.assign(endpoint,{event:key,at:key,passage:event.text});
    }
  }
  const speech = new Map();
  if (shots && !pending) {
    const keys = new Set(subjects.flatMap(s => s.endpoints.map(e => e.event)).filter(Boolean));
    const ordered = [...events.keys()].filter(k => keys.has(k));
    const bindings = shots(ordered,events);
    for (const subject of subjects) for (const endpoint of subject.endpoints) {
      const row = bindings.get(endpoint.event);
      endpoint.source = endpoint.passage;
      delete endpoint.passage;
      delete endpoint.at;
      if (!row?.passages.length || !text(row.shotId)) {
        const location = row?.expectedShots?.length ? ' on ' + row.expectedShots.join(', ') : '';
        warn('promise_shot_missing',subject.id,'Check the action or speech of ' + (endpoint.event || endpoint.role) + location + ' in playback order.');
        continue;
      }
      if (endpoint.role === 'payoff' && subject.kind === 'main' &&
          row.sequence?.payoff && normalize(row.sequence.question) === normalize(subject.question) &&
          row.sequence.payoff !== row.scene)
        warn('promise_order',subject.id,'The question names scene ' + row.sequence.payoff + ' as its payoff, but the cited answer occurs in scene ' + row.scene + '.');
      if (row.shotsFor) speech.set(endpoint,row.shotsFor);
      endpoint.shotIds = row.shotsFor ? row.shotsFor(endpoint.source) : row.shotIds || [row.shotId];
      endpoint.at = endpoint.shotIds[0];
      if (!endpoint.at) {
        warn('promise_shot_missing',subject.id,'Locate the spoken excerpt for ' + endpoint.event + ' on its contributing shots.');
        continue;
      }
      endpoint.passage = endpoint.source;
      if (row.sourceAction) {
        endpoint.adapted = row.passages[0];
        // A punctuation change must not widen two distinct citations to the whole action.
        if (!quoted(endpoint.adapted,endpoint.source)) endpoint.passage = endpoint.adapted;
      }
    }
  }
  // A translation may replace both phrases. Locate the reader's actual words
  // in the adapted passage when the original excerpt no longer appears there.
  const adaptedOffset = (subject,ref) => {
    const quote = quoted(ref.adapted,ref.source) ? ref.source :
      subject.observations?.find(o => o.role === ref.role && o.at === ref.at)?.quote;
    return quoted(ref.adapted,quote) ? normalize(ref.adapted).indexOf(normalize(quote)) : null;
  };
  const local = subjects.find(s => s.kind === 'main');
  const answer = local?.endpoints.find(e => e.role === 'payoff');
  for (const subject of subjects) {
    subject.interpretation = pending ? 'not_reviewed' : compare(subject,reading,revision,warn,speech);
    if (answer?.adapted && (subject === local || subject.kind === 'cliffhanger')) {
      const after = subject.endpoints.find(e => ['response','cue'].includes(e.role));
      if (after?.event === answer.event && after.source !== answer.source) {
        const start = adaptedOffset(local,answer), end = adaptedOffset(subject,after);
        if (start !== null && end !== null && start >= end)
          warn('promise_order',subject.id,'Cite the answer before its distinct consequence in the adapted action on ' + answer.at + '.');
      }
    }
    if (subject.sourceRead === 'not_reviewed' && subject.interpretation === 'supported') {
      subject.interpretation = 'not_reviewed';
      warn('promise_unreviewed',subject.id,'The current reader found an answer. The preceding cue still needs an independent comparison.');
    }
    if (stale || (subject.interpretation === 'supported' && findings.some(f => f.where === subject.id && f.code !== 'promise_mismatch')))
      subject.interpretation = 'stale';
    if (subject.kind === 'plant' && subject.interpretation === 'not_reviewed')
      warn('promise_unreviewed',subject.id,'Compare the claimed plant and reinterpretation with both actual passages.');
  }
  if (stale) warn('promise_stale','story','Refresh the selected story and its evidence before relying on this comparison.');
  const reads = subjects.map(s => s.interpretation);
  report.status = findings.some(f => !['promise_unreviewed','promise_mismatch'].includes(f.code)) ? 'needs_attention' :
    pending ? 'pending' : 'linked';
  report.interpretation = stale ? 'stale' : reads.includes('disputed') ? 'disputed' : reads.includes('stale') ? 'stale' :
    report.status === 'linked' && plan && reads.length && reads.every(x => x === 'supported') ? 'supported' : 'not_reviewed';
  return report;
}

// All file consumers use the same projection. The inline synopsis path never reads disk.
function episodeCoverage(dir, {board, scenario = file(dir,'scenario.md'), synopsis = file(dir,'synopsis.md'),
  saved = completed(dir), shots} = {}) {
  const stage = board ? 'storyboard' : scenario ? 'story' : 'synopsis';
  const plans = require('./synopsis-plan.js');
  try {
    const selected = synopsis && plans.savedSynopsis(synopsis);
    const option = selected?.option;
    let draft;
    if (scenario && /^\x60{3}scenario-json\b/m.test(scenario)) draft = readContract(scenario);
    if (option?.promises === undefined && !list(draft?.setups).length && draft?.reveal !== 'held') return empty(stage);
    let stale = !selected?.presentation || Boolean((scenario || board) && !draft);
    if (option?.storyStages && !plans.sameStoryStages(option.storyStages,plans.readStoryStages(file(dir,'story-stages.json')).storyStages)) stale = true;
    if (scenario && option?.promises) {
      try { plans.scenarioBeatKeys(selected,scenario); } catch { stale = true; }
    }
    const storyRevision = digest([synopsis,scenario]);
    const revision = board ? performanceRevision(dir,board,storyRevision,scenario) :
      draft ? storyRevision : selected?.packet?.revision || option?.reading?.revision;
    const reading = board ? saved?.storyboardRead : scenario ? saved?.storyRead : option?.reading;
    if (reading?.promiseRead && reading.revision === revision && ((board && saved?.storyboard !== revision) ||
        ((scenario || board) && saved?.story !== storyRevision))) stale = true;
    if (board && !shots) shots = (keys,events) => require('../../storyboard/references/scenario-continuity.js').promiseShots(board,keys,events);
    return coverage({stage,dir,option,draft,shots,revision,reading,stale,pending:board && !board.SCENES?.length});
  } catch {
    return {...empty(stage),status:'needs_attention',findings:[{level:'warn',code:'promise_source_unreadable',
      where:'story',what:'Check the selected synopsis, scenario events and shot bindings before reviewing the episode.'}]};
  }
}

function presentation(report, ko) {
  if (!report.subjects.length) return [];
  const literal = value => String(value).replace(/\s+/gu,' ').replace(/[\\`*_\[\]~]/g,'\\$&')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const labels = ko ? {setup:'셋업',progress:'전개',payoff:'페이오프',response:'결과',cue:'단서',evidence:'근거'} :
    {setup:'Setup',progress:'Development',payoff:'Payoff',response:'Consequence',cue:'Cue',evidence:'Evidence'};
  const rows = [ko ? '## 셋업과 페이오프' : '## Setup and payoff'];
  for (const subject of report.subjects) {
    const title = subject.id === 'main' ? (ko ? '이번 화의 질문' : 'Episode question') :
      subject.kind === 'cliffhanger' ? (ko ? '클리프행어' : 'Cliffhanger') :
      subject.kind === 'arc' ? (ko ? '장기 복선' : 'Series question') : (ko ? '이전 화' : 'Previous episode');
    rows.push(title + ' · ' + literal(subject.question || subject.id));
    for (const ref of subject.endpoints) rows.push(labels[ref.role] + (ko ? ' · 비트 ' : ' · beat ') + literal(ref.beat) +
      ' — ' + (ref.passage ? '“' + literal(ref.passage) + '”' : (ko ? '근거 미확인' : 'No matching evidence')));
  }
  if (!report.subjects.some(s => s.kind === 'cliffhanger')) rows.push(ko ? '클리프행어 없음' : 'No cliffhanger planned');
  return rows;
}
module.exports = {selectedSibling,coverage,episodeCoverage,presentation};
