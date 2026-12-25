'use strict';

const { digest } = require('./revision.js');
const { readStory } = require('./story.js');
const { readContract, scenarioPrerequisites } = require('../../storyboard/references/scenario-v2.js');

const functions = require('./beat-functions.json');
const functionLabels = new Map(functions.map(([id,en,ko]) => [id,{en,ko}]));
const fields = require('./story-stage-fields.json');
const stages = fields.map(field => field.key);
const labels = Object.fromEntries(['en','ko'].map(lang => [lang, fields.map(field => field[lang][0])]));
const words = value => typeof value === 'string' && /[\p{L}\p{N}]/u.test(value);
const clean = value => value.trim().replace(/\s+/gu,' ');
const problem = (code, where, what) => ({level:'bad', code, where, what});
// Match complete words, including scripts without spaces, so a shared letter cannot prove a turn.
const segmenter = new Intl.Segmenter(undefined,{granularity:'word'});
function cited(text, quote) {
  if (!words(quote)) return false;
  const part = clean(quote), body = clean(text);
  const units = [...segmenter.segment(body)].filter(unit => unit.isWordLike);
  for (let at = body.indexOf(part); at >= 0; at = body.indexOf(part,at+1)) {
    const end = at + part.length;
    const covered = units.filter(u => u.index < end && u.index + u.segment.length > at);
    if (covered.length >= 2 && covered.some(u => u.index >= at && u.index + u.segment.length <= end)) return true;
    if (covered.length === 1 && covered[0].index >= at && covered[0].index + covered[0].segment.length <= end &&
        (body === part || [...covered[0].segment].length >= 3)) return true;
  }
  return false;
}

function storyStageFindings(plan) {
  const missing = stages.filter(key => !words(plan?.[key]) || /^(?:tbd|todo|미정|미작성)$/iu.test(plan[key].trim()));
  if (missing.length) return [problem('story_stages_required', 'storyStages', 'Fill in ' + missing.join(', ') + ' before writing the synopsis.')];
  if (Object.keys(plan).some(key => !stages.includes(key)))
    return [problem('story_stage_unknown', 'storyStages', 'Use the five named story properties.')];
  return [];
}

function readStoryStages(source) {
  if (source === null) return {storyStages:null};
  let plan;
  try { plan = JSON.parse(source); }
  catch { return {storyStages:null, storyStageFindings:[problem('story_stages_invalid','story-stages.json','Save the five properties as a JSON object.')]}; }
  const findings = storyStageFindings(plan);
  return findings.length ? {storyStages:null, storyStageFindings:findings} : {storyStages:plan};
}

function sameStoryStages(a, b) {
  return stages.every(key => typeof a?.[key] === 'string' && typeof b?.[key] === 'string' && a[key].trim() === b[key].trim());
}

function assessSynopsis(option, {archived = false} = {}) {
  const {text, beats, reading, displayLanguage} = option;
  const manuscript = readStory(typeof text === 'string' ? text : '');
  const findings = archived && option.storyStages === undefined ? [] : storyStageFindings(option.storyStages);
  const fail = (code, where, what) => findings.push(problem(code, where, what));
  try { require('./return-viewing.js').validate(option); }
  catch (error) { fail('invalid_return_plan',error.message,'Check the return motive, cited passage and episode promise.'); }
  if (!manuscript.prose || manuscript.synopsisPlans.length || manuscript.contracts.length)
    fail('synopsis_text','text','Supply the visible synopsis prose on its own.');
  if (!Array.isArray(beats) || !beats.length)
    fail('synopsis_beats','beats','Give the turns in viewing order with a name, a verbatim passage and a change in expectation.');
  if (displayLanguage !== undefined && !Object.hasOwn(labels,displayLanguage))
    fail('synopsis_language','displayLanguage','Choose ko or en for the presentation headings.');
  const model = option.beatModel ?? 'compact', roles = [];
  if (!['compact','snyder15'].includes(model)) fail('synopsis_beat_model','beatModel','Choose compact or snyder15.');
  let end = 0;
  for (const [i,beat] of (Array.isArray(beats) ? beats : []).entries()) {
    const where = 'beats[' + i + ']';
    if (!Array.isArray(beat?.functions) || !beat.functions.length || beat.functions.some(id => !functionLabels.has(id)) ||
        new Set(beat.functions).size !== beat.functions.length)
      fail('synopsis_beat_function',where,'Choose the dramatic functions performed by this passage.');
    else roles.push(...beat.functions);
    if (!words(beat?.name) || !words(beat?.turn) || !words(beat?.quote)) {
      fail('synopsis_beat',where,'Give the name, quote and turn of this beat.');
      continue;
    }
    const quote = clean(beat.quote), start = manuscript.visible.indexOf(quote,end);
    if (start < 0) fail('synopsis_beat_quote',where,'Quote a passage after the preceding beat in the visible prose. Combine beats that share a passage.');
    else end = start + quote.length;
  }
  if (Array.isArray(beats) && beats.every(b => words(b?.turn)) && new Set(beats.map(b => clean(b.turn))).size !== beats.length)
    fail('synopsis_beat_turn','beats','Describe what changes at each beat. Identify the difference when an action repeats.');
  if (model === 'compact' && Array.isArray(beats) && beats.length < 2)
    fail('synopsis_compact_beats','beats','Give the opening and the changed image distinct passages, even if both play in one shot.');
  if (model === 'snyder15' && (!Array.isArray(beats) || beats.length !== functions.length || beats.some(b => b?.functions?.length !== 1)))
    fail('synopsis_full_beats','beats','Give each of the fifteen functions its own observable turn and passage.');
  if (roles.length && !findings.length) {
    const required = model === 'snyder15' ? [...functionLabels.keys()] : ['opening_image','catalyst','finale','final_image'];
    const positions = required.map(id => roles.indexOf(id));
    if (positions.some((at,i) => at < 0 || (i > 0 && at <= positions[i-1])) ||
        (model === 'snyder15' && roles.length !== required.length) ||
        !beats[0]?.functions?.includes('opening_image') || !beats.at(-1)?.functions?.includes('final_image'))
      fail('synopsis_beat_sheet','beats','Place the opening, catalyst, finale and final image in order. A full Snyder sheet carries all fifteen functions in order. A passage can combine functions.');
  }
  // An unfinished comment, HTML block or fence can swallow everything the tool appends.
  const boundary = '\n\n```synopsis-json\n{}\n```\n';
  if (manuscript.prose && readStory(manuscript.prose + boundary).synopsisPlans.length !== 1)
    fail('synopsis_display','text','Close the manuscript markup so its following handoff can be displayed and saved.');
  if (findings.length) return {findings};
  const sources = [manuscript.prose,option.direction,option.primaryHookType,option.hookFactors ?? [],model,beats];
  if (option.storyStages) sources.push(option.storyStages);
  if (option.promises !== undefined) sources.push(option.promises);
  if (option.returnPlan !== undefined) sources.push(option.returnPlan);
  const revision = digest(sources);
  const promises = require('./story-promises.js');
  const promiseCoverage = promises.coverage({option,reading,revision});
  const packet = {revision, audienceText:manuscript.visible};
  if (!reading) {
    fail('synopsis_read_required','reading','Give only the audience text to a fresh reader. Return five answers, the price of the choice and the actor’s evidence in reading.knowledge.');
    return {findings, packet, promiseCoverage};
  }
  if (!words(reading.readerId) || reading.revision !== revision || !Array.isArray(reading.unresolved) || reading.unresolved.length)
    fail('synopsis_read_incomplete','reading','Use the current revision, actual reader identifier and resolved findings.');
  for (const stage of stages) {
    const row = reading.stages?.[stage];
    if (!Number.isInteger(row?.beat) || !words(row.answer) || !cited(clean(beats[row.beat - 1]?.quote ?? ''),row.quote))
      fail('synopsis_stage','reading.stages.' + stage,'Supply the reader’s answer, a 1-based beat and a matching excerpt of that beat.');
  }
  if (!findings.length && (new Set(stages.map(k => clean(reading.stages[k].answer))).size !== stages.length ||
      new Set(stages.map(k => clean(reading.stages[k].quote))).size < 2))
    fail('synopsis_stage_evidence','reading.stages','Identify distinct answers and the initial and changed circumstances in the prose.');
  if (reading.stages?.lack && reading.stages?.change && reading.stages.lack.beat === reading.stages.change.beat)
    fail('synopsis_stage_evidence','reading.stages.change','Locate the initial lack and the change in distinct turns, in their viewing order.');
  // Bind the reader's account to a cue available when the choice is made.
  // Author notes and the explanation after the reveal cannot supply the cue.
  const knowledge = reading.knowledge, decision = reading.stages?.choice;
  if (!archived || knowledge !== undefined) {
    const cue = beats[knowledge?.beat - 1]?.quote;
    const {explanation} = require('../../storyboard/references/story-knowledge.js');
    if (!Number.isInteger(knowledge?.beat) || !words(knowledge.actor) ||
        !['fact','hypothesis','probe','bluff','test'].includes(knowledge.stance) ||
        !explanation(knowledge.access) || !explanation(knowledge.unknown) || clean(knowledge.access) === clean(knowledge.unknown) ||
        !cue || !cited(cue,knowledge.quote) || !decision || knowledge.beat > decision.beat ||
        (knowledge.beat === decision.beat && (!words(decision.quote) ||
          clean(cue).indexOf(clean(knowledge.quote))+clean(knowledge.quote).length > clean(cue).indexOf(clean(decision.quote)))))
      fail('synopsis_knowledge','reading.knowledge','Identify the actor, certainty, an earlier visible cue, how it reached the actor and what is still unknown.');
  }
  if (!beats.some(beat => cited(beat.quote,reading.cost)))
    fail('synopsis_cost','reading.cost','Quote the action or words in a beat that establish what the choice costs.');
  if (findings.length) return {findings, packet, promiseCoverage:promises.coverage({option,reading,revision,stale:true})};
  const ko = (displayLanguage ?? (/[가-힣]/u.test(manuscript.visible) ? 'ko' : 'en')) === 'ko';
  const names = labels[ko ? 'ko' : 'en'];
  const rows = stages.map((stage,i) => {
    const {answer,beat,quote} = reading.stages[stage];
    return names[i] + ' · ' + answer + ' (' + (ko ? '비트 ' : 'beat ') + beat + ') — “' + quote + '”';
  });
  const list = beats.map((b,i) => (i+1) + '. ' + b.name + ' (' +
    b.functions.map(id => functionLabels.get(id)[ko ? 'ko' : 'en']).join(' · ') + ') — “' + b.quote + '” → ' + b.turn);
  // Keep the source document intact. An author's HTML layout or stylesheet must
  // never control the mandatory sections in a Markdown host.
  const displayedProse = manuscript.hasRawHtml ? manuscript.paragraphs.map(paragraph =>
    paragraph.replace(/[\\`*_{}[\]()#+.!|~>-]/g,'\\$&').replace(/&/g,'&amp;').replace(/</g,'&lt;')
  ).join('\n\n') : manuscript.prose;
  const throughBeats = [displayedProse, ko ? '## 서사 5단계' : '## Five story stages', ...rows,
    (ko ? '선택의 대가' : 'Cost of the choice') + ' — “' + reading.cost + '”', ko ? '## 비트 시트' : '## Beat sheet', ...list].join('\n\n');
  const presentation = [throughBeats, ...promises.presentation(promiseCoverage,ko)].join('\n\n');
  const {text:unused, ...metadata} = option;
  const document = manuscript.prose + '\n\n```synopsis-json\n' + JSON.stringify(metadata,null,2) + '\n```\n';
  const displayed = readStory(presentation);
  if (displayed.hasRawHtml) return {findings:[problem('synopsis_display','presentation','Use plain text in stage answers, cited passages and beat rows. Move HTML layout into the review page.')]};
  const rendered = displayed.visible;
  const expected = [...rows, reading.cost, ...list.map(row => row.slice(row.indexOf('. ') + 2))];
  let offset = 0;
  for (const part of expected) {
    const start = rendered.indexOf(clean(part),offset);
    if (start < 0) return {findings:[problem('synopsis_display','presentation','Use visible plain text in the five answers, cited passages and beat rows.')]};
    offset = start + clean(part).length;
  }
  return {findings, revision:digest([revision,reading]), presentation, throughBeats, document, promiseCoverage};
}

function savedSynopsis(source, {archived = true} = {}) {
  const {prose,synopsisPlans} = readStory(source);
  if (synopsisPlans.length !== 1) return {findings:[problem('synopsis_plan_required','synopsis.md','Save the reviewed document returned by scenario_check.')]};
  let metadata;
  try { metadata = JSON.parse(synopsisPlans[0]); }
  catch { return {findings:[problem('synopsis_plan_invalid','synopsis.md','Invalid synopsis-json.')]}; }
  const option = {...metadata, text:prose};
  const hook = require('../../storyboard/references/opening-hook.js').selectionFinding(option.primaryHookType);
  const factors = require('../../storyboard/references/hook-factors.js').finding(option.hookFactors,'hookFactors');
  if (hook || factors || !/^D[1-9]\d*$/.test(option.direction))
    return {findings:[hook || factors || problem('synopsis_direction','direction','Select a valid synopsis direction.')]};
  const result = assessSynopsis(option, {archived});
  return {...result, option};
}

// One performed event anchors each synopsis turn. Several stages can share a beat.
function scenarioBeatKeys(synopsis, scenario) {
  const {meta,body} = require('../../storyboard/references/check-scenario.js').parseScenario(scenario || '');
  if (meta.version !== 'scenario-v2' || meta.direction !== synopsis.option.direction)
    throw Error('synopsis_selection_changed: use the selected scenario-v2 direction.');
  const data = readContract(body), keys = data.synopsisBeatEvents;
  if (data.primaryHookType !== synopsis.option.primaryHookType || digest(data.hookFactors ?? []) !== digest(synopsis.option.hookFactors ?? []))
    throw Error('synopsis_hook_changed: carry the selected synopsis hook and factors into the detailed story.');
  if (data.synopsisRevision !== synopsis.revision || !Array.isArray(keys) || keys.length !== synopsis.option.beats.length)
    throw Error('synopsis_beats_changed: map every beat of the current reviewed synopsis to its performed event.');
  const {events,links,issues} = scenarioPrerequisites(Array.isArray(data.beats) ? data.beats : []);
  if (issues.length) throw Error('synopsis_event_link: ' + issues.join(' / '));
  if (new Set(keys).size !== keys.length) throw Error('synopsis_event_order: each beat needs a distinct performed event.');
  const anchors = data.synopsisBeatAnchors;
  if (anchors !== undefined && (!Array.isArray(anchors) || anchors.length !== keys.length))
    throw Error('synopsis_beat_anchor: supply one selected source excerpt for each beat.');
  let previous;
  for (const [i,key] of keys.entries()) {
    const event = events.get(key);
    if (!event || event.ambiguous || (previous && (previous.beat > event.beat ||
        (previous.beat === event.beat && previous.moment > event.moment))) || key === previous?.key)
      throw Error('synopsis_event_order: give each beat a distinct performed event in viewing order.');
    const source = clean(synopsis.option.beats[i].quote), performed = clean(event.text);
    const anchor = anchors?.[i] ?? (performed.includes(source) ? source : performed);
    if (!cited(source,anchor) || !cited(performed,anchor))
      throw Error('synopsis_beat_anchor: preserve a concrete phrase from selected beat ' + (i+1) + ' in performed event ' + key + '.');
    previous = event;
  }
  const reading = synopsis.option.reading.stages;
  const choice = keys[reading.choice.beat-1], obstacle = keys[reading.obstacle.beat-1];
  // A retrospective can disclose the obstacle after the choice. A forward account
  // must connect the actual obstacle (possibly through intermediate actions) to it.
  const causes = new Set([obstacle]);
  for (const key of events.keys()) {
    if (links.some(link => link.effect === key && causes.has(link.cause))) causes.add(key);
  }
  if (reading.obstacle.beat < reading.choice.beat && !causes.has(choice))
    throw Error('synopsis_choice_cause: link the decisive choice to the obstacle that motivated it, directly or through earlier events.');
  for (const stage of stages) {
    const row = reading[stage], key = keys[row.beat-1];
    if (!cited(events.get(key).text,row.quote))
      throw Error('synopsis_' + stage + '_changed: preserve the selected ' + stage + ' excerpt in performed event ' + key + '.');
  }
  const knowledge = synopsis.option.reading.knowledge;
  if (knowledge) {
    const source = keys[knowledge.beat-1];
    const raw = new Map(data.beats.flatMap(b=>Array.isArray(b?.events) ? b.events : []).filter(e=>e?.key).map(e=>[e.key,e]));
    if (!['evidence','fiction','adapted'].includes(data.kind) ||
        data.kind==='evidence' && [...raw.values()].some(e=>!['fact','interpretation'].includes(e.basis)))
      throw Error('synopsis_knowledge_kind: declare fiction, adapted or evidence. Only sourced factual events can use the evidence exemption.');
    const fiction = data.kind!=='evidence';
    const acted = raw.get(choice);
    if (fiction && (acted.character!==knowledge.actor || acted.knowledge?.stance!==knowledge.stance))
      throw Error('synopsis_knowledge_actor: keep the deciding character and the degree of certainty in the selected synopsis.');
    const needed = new Set();
    const pending = new Set([choice]);
    for (const key of pending) {
      const causes = fiction ? raw.get(key)?.knowledge?.evidence : raw.get(key)?.requires;
      if (!Array.isArray(causes)) continue;
      for (const ref of causes) {
        const cause = fiction ? ref?.source : ref;
        if (!links.some(link=>link.effect===key && link.cause===cause)) continue;
        pending.add(cause);
        needed.add(cause);
      }
    }
    // A compact beat can contain both the clue and the decision. Stage them
    // as two ordered events and anchor the beat at the decision.
    if (source===choice && !fiction) needed.add(source);
    if (![...needed].some(key=>(source===choice || key===source) && cited(events.get(key).text,knowledge.quote)))
      throw Error('synopsis_knowledge_changed: carry the cue for the choice into its performed prerequisites.');
  }
  const price = synopsis.option.reading.cost;
  const costKeys = keys.filter((key,i) => cited(synopsis.option.beats[i].quote,price) && cited(events.get(key).text,price));
  if (!costKeys.length) throw Error('synopsis_cost_changed: preserve the quoted price in its mapped performed event.');
  return keys.map(key => ({key,text:events.get(key).text,priceEvidence:costKeys.includes(key) || key === choice}));
}

function requireDecisionRead(reading, revision, beatEvidence, priceEvidence) {
  if (!words(reading?.readerId) || reading.revision !== revision || !words(reading.retelling) ||
      !Array.isArray(reading.unresolved) || reading.unresolved.length ||
      !Array.isArray(reading.beatQuotes) || reading.beatQuotes.length !== beatEvidence.length)
    throw Error('story_read_required: supply the independent retelling and evidence for each turn of this revision. Resolve its outstanding findings.');
  const missed = beatEvidence.flatMap((passages,i) =>
    passages.some(passage => cited(clean(passage),reading.beatQuotes[i])) ? [] : [i+1]);
  const problems = missed.length ? ['story_read_evidence: quote the performed action or speech of beat ' + missed.join(', ')] : [];
  if (!priceEvidence.some(passage => cited(clean(passage),reading.cost)))
    problems.push('story_read_cost: quote the performed price on the mapped choice or cost turn.');
  if (problems.length) throw Error(problems.join('\n'));
}

// Reveal both versions after the blind read. Only translations and changed actions
// need this comparison. The host reader judges meaning; the tool checks the exact pair.
function requireAdaptationRead(coverage, comparisons = []) {
  const adapted = coverage.filter(row => row.sourceAction);
  if (adapted.length !== comparisons.length || new Set(comparisons.map(item => item.key)).size !== adapted.length)
    throw Error('story_adaptation_read_required: compare each sourceAction and its performed passage in storyboard_read.scenarioContinuity.beatCoverage after the blind read.');
  const changed = adapted.filter(beat => {
    const comparison = comparisons.find(item => item.key === beat.key);
    return !comparison?.equivalent || comparison.sourceQuote !== beat.sourceAction ||
      comparison.shotQuote !== beat.passages[0] || !words(comparison.reason);
  });
  if (changed.length)
    throw Error('story_adaptation_mismatch: compare the same actor, action and price for ' + changed.map(beat => beat.key).join(', ') + ' against the shot. Repair a changed action.');
}

module.exports = {cited, stages, readStoryStages, storyStageFindings, sameStoryStages, assessSynopsis, savedSynopsis, scenarioBeatKeys, requireDecisionRead, requireAdaptationRead};
