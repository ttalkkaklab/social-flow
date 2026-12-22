'use strict';

const catalog = require('./return-motives.json');
const ids = catalog.map(row => row.id);
const roles = ['recognition','change'];
const text = {type:'string', pattern:'\\S', maxLength:2000};
const index = {type:'integer', minimum:0};
const array = items => ({type:'array', items, minItems:2, maxItems:100});
const object = (properties, required = Object.keys(properties)) =>
  ({type:'object', properties, required, additionalProperties:false});
const anchor = object({beat:{type:'integer',minimum:1}, quote:text});
const motive = {type:'string', enum:ids};
const mapping = value => object(Object.fromEntries(ids.map(id=>[id,value])),[]);
const vote = object({options:array(text), counts:array(index), closedAt:text, rule:{enum:['unique_plurality']}, selected:index});
const schema = object({
  version:{enum:[1]}, primary:motive, secondary:motive, repeat:text, variation:text, reason:text,
  recognition:anchor, change:anchor, outgoingByMotive:mapping(text), evidenceScope:mapping({enum:['local','callback']}),
  callback:object({episode:{type:'string',pattern:'^[^/\\\\.][^/\\\\]*$'},anchor}),
  input:object({mode:{enum:['observed','fictional','proposed']}, suggestion:text, alternatives:array(text),
    claim:{enum:['poll','suggestion']}, platform:text, evidenceId:{type:'string',pattern:'^[A-Za-z0-9_-]{1,128}$'},
    observedAt:text,action:anchor,vote},['mode','suggestion'])
},['version','primary','repeat','variation','recognition','change','reason']);

// Keep the CLI and installed MCP server on the same small JSON Schema subset.
function check(node, value, path) {
  function invalid() { throw Error(path); }
  if (node.enum && !node.enum.includes(value)) invalid();
  if (node.type==='object') {
    if (!value || typeof value!=='object' || Array.isArray(value)) invalid();
    for (const key of node.required) if (!Object.hasOwn(value,key)) throw Error(path+'.'+key);
    for (const [key,child] of Object.entries(value)) {
      if (!Object.hasOwn(node.properties,key)) throw Error(path+'.'+key);
      check(node.properties[key],child,path+'.'+key);
    }
  }
  if (node.type==='array') {
    if (!Array.isArray(value) || value.length<node.minItems || value.length>node.maxItems) invalid();
    value.forEach((item,i)=>check(node.items,item,path+'['+i+']'));
  }
  if (node.type==='integer' && (!Number.isSafeInteger(value) || value<node.minimum)) invalid();
  if (node.type==='string' && (typeof value!=='string' || value.length>node.maxLength || !new RegExp(node.pattern,'u').test(value))) invalid();
}

function unique(text, quote) {
  return typeof text==='string' && text.indexOf(quote)>=0 && text.indexOf(quote)===text.lastIndexOf(quote) &&
    require('./synopsis-plan.js').cited(text,quote);
}

function validate(option) {
  const p = option.returnPlan;
  if (p===undefined) return;
  check(schema,p,'returnPlan');
  const need = (condition,key) => {if (!condition) throw Error('returnPlan.'+key);};
  const promises = option.promises;
  need(promises?.version===1 && ['serial','standalone'].includes(promises.continuity) &&
    promises.main?.question?.trim?.() && promises.main?.payoff && promises.main.setup,'promises.main');
  const cited = ref => unique(option.beats?.[ref.beat-1]?.quote,ref.quote);
  for (const role of roles) need(cited(p[role]),role);
  for (const role of ['setup','payoff']) {
    const ref = promises.main[role];
    check(anchor,ref,'promises.main.'+role);
    need(require('./synopsis-plan.js').cited(option.beats?.[ref.beat-1]?.quote || '',ref.quote),'promises.main.'+role);
  }
  const chosen = [p.primary,p.secondary].filter(Boolean);
  need(p.primary!==p.secondary,'secondary');
  if (p.callback) need(/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(p.callback.episode),'callback.episode');
  for (const [id,scope] of Object.entries(p.evidenceScope || {}))
    need(chosen.includes(id) && (scope==='local' || p.callback),'evidenceScope.'+id);
  if (chosen.includes('cliffhanger')) need(p.outgoingByMotive?.cliffhanger,'outgoingByMotive.cliffhanger');
  if (p.outgoingByMotive) need(promises.continuity==='serial','outgoingByMotive');
  for (const [id,key] of Object.entries(p.outgoingByMotive || {})) {
    const matches = Array.isArray(promises.outgoing) ? promises.outgoing.filter(row=>row?.id===key) : [];
    const cliff = id==='cliffhanger';
    need(chosen.includes(id) && matches.length===1 && matches[0].kind===(cliff?'cliffhanger':'arc') &&
      (!cliff || matches[0].cue?.beat===option.beats.length),'outgoingByMotive.'+id);
  }
  const input = p.input;
  need(chosen.includes('participation')===!!input,'input');
  if (!input) return;
  const observed = input.mode==='observed';
  const fields = ['mode','suggestion'];
  if (observed) fields.push('claim','platform','evidenceId','observedAt','action');
  if (input.claim==='poll') fields.push('vote');
  if (input.mode==='proposed') fields.push('alternatives');
  need(fields.length===Object.keys(input).length && fields.every(k=>Object.hasOwn(input,k)),'input');
  const distinct = a => new Set(a.map(v=>v.trim())).size===a.length;
  if (input.alternatives) need(distinct(input.alternatives),'input.alternatives');
  if (observed) need(cited(input.action) && Number.isFinite(Date.parse(input.observedAt)) && input.observedAt.endsWith('Z'),'input.action');
  if (input.vote) {
    const {options,counts,selected,closedAt} = input.vote;
    const max = Math.max(...counts);
    need(distinct(options) && options.length===counts.length && counts[selected]===max &&
      counts.indexOf(max)===counts.lastIndexOf(max) && closedAt.endsWith('Z') &&
      Date.parse(closedAt)<=Date.parse(input.observedAt),'input.vote');
  }
}

function project(plan,stage,revision) {
  const motives = [plan.primary,plan.secondary].filter(Boolean).map(id=>{
    const {en,ko,question,questions,test} = catalog.find(row=>row.id===id);
    return {id,en,ko,question:question || questions[plan.input.mode],test};
  });
  return {version:1, stage, revision, plan, motives, tier:'preview', payoffRef:'main.payoff',
    anchors:roles.map(role=>({role, beat:plan[role].beat, sourcePassage:plan[role].quote,
      performedPassage:null, eventKeys:[], shotIds:[], status:stage==='synopsis'?'mapped':'pending'})),
    history:{status:plan.callback?'unverified':'absent'},review:null,reasonAlignment:{status:'pending'},
    motiveVerdicts:[], contextAssessments:[], informalReads:[], deliveries:[], findings:[]};
}

module.exports = {catalog,schema,validate,project,unique};

function episode(dir,board,{publicView=false,state}={}) {
  const fs = require('node:fs'), path = require('node:path');
  const {digest} = require('./revision.js');
  const read = name=>{
    const file = path.join(dir,name);
    return fs.lstatSync(file,{throwIfNoEntry:false})?.isFile() ? fs.readFileSync(file,'utf8') : null;
  };
  const synopsis = read('synopsis.md');
  if (!synopsis?.includes('"returnPlan"')) return {};
  const plans = require('./synopsis-plan.js');
  const selected = plans.savedSynopsis(synopsis);
  const p = selected.option?.returnPlan;
  if (!p || !selected.presentation) return {};
  const scenario = read('scenario.md');
  if (!board?.SCENES?.length) board = undefined;
  const stage = board?'storyboard':scenario?'story':'synopsis';
  const story = digest([synopsis,scenario]);
  const revision = board ? require('./storyboard.js').performanceRevision(dir,board,story,scenario) :
    scenario ? story : selected.option.reading.revision;
  const report = project(p,stage,revision);
  if (p.callback) {
    const sibling = require('./story-promises.js').selectedSibling(dir,p.callback);
    const {beat,quote} = p.callback.anchor;
    if (sibling && unique(sibling.selected.option.beats[beat-1]?.quote,quote))
      report.history = {status:'unverified',quoteMatched:true,observedRevision:sibling.saved.story,releaseVerified:false};
    else report.findings.push({code:'callback_unverified',repair:'Check the completed sibling and exact source quote.'});
  }
  if (scenario) {
    try {
      const rows = plans.scenarioBeatKeys(selected,scenario);
      const {readContract,scenarioPrerequisites} = require('../../storyboard/references/scenario-v2.js');
      const draft = readContract(scenario);
      const {events} = scenarioPrerequisites(draft.beats);
      const shots = board && require('../../storyboard/references/scenario-continuity.js').promiseShots(board,rows.map(r=>r.key),events);
      for (const anchor of report.anchors) {
        const event = rows[anchor.beat-1], cue = anchor.sourcePassage;
        anchor.eventKeys = [event.key];
        const binding = shots?.get(event.key);
        const passages = board ? binding?.passages || [] : [event.text];
        const matches = passages.filter(passage=>unique(passage,cue));
        if (!unique(event.text,cue) || matches.length!==1) continue;
        if (board) {
          const ids = binding.shotsFor ? binding.shotsFor(event.text,cue) : [binding.shotId];
          if (!ids.length || ids.some(id=>!id)) continue;
          anchor.shotIds = ids;
        }
        anchor.performedPassage = matches[0];
        anchor.status = 'mapped';
      }
    } catch {
      report.findings.push({code:'stale_return_read',repair:'Reconcile the scenario with the selected synopsis.'});
    }
  }
  for (const a of report.anchors) if (a.status!=='mapped')
    report.findings.push({code:'cue_unmapped',role:a.role,repair:'Check the action or line in viewing order.'});
  const ledger = require('./return-review-ledger.js');
  try { ledger.apply(dir,report,state ?? ledger.read(dir),publicView); }
  catch {
    const pending = ledger.tier('suspended');
    Object.assign(report,{...pending,findings:[...report.findings,...pending.findings]});
  }
  return {returnCoverage:report};
}
module.exports.episode = episode;
