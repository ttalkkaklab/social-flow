'use strict';

// Director notes live beside the board. They never enter a blind read or a media request.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const storyShots = board => require('./shot-direction.js').playbackEntries(Array.isArray(board?.SCENES) ? board.SCENES : [])
  .map(entry => entry.s).filter(s => s.type !== 'outro');
const fields = ['goal', 'attempt', 'discovery', 'judgment', 'choice', 'consequence'];
const text = value => typeof value === 'string' && !!value.trim();

function missingIntent(board) {
  // Use the physical shot anchor even when an insert plays before a lower-numbered shot.
  return (Array.isArray(board?.SCENES) ? board.SCENES : []).flatMap((s,i) =>
    s && s.type !== 'outro' && (!text(s.shot?.feel) || !text(s.shot?.info))
      ? [text(s.id) ? s.id : '#shot-' + (i+1)] : []);
}

function validateCycles(plan, board) {
  if (plan?.version !== 1 || !Array.isArray(plan.cycles) || !plan.cycles.length)
    throw Error('cycle_plan: supply version 1 and the ordered cycles');
  const shots = storyShots(board);
  const owners = new Set(), ids = new Set();
  let index = 0;
  for (const cycle of plan.cycles) {
    if (!text(cycle?.id) || !/^[a-zA-Z0-9_-]+$/.test(cycle.id) || ids.has(cycle.id) ||
        !text(cycle.title) || !text(cycle.actor) || !Array.isArray(cycle.shotIds) || !cycle.shotIds.length)
      throw Error('cycle_identity: supply a unique ID, title, actor and shots for each cycle');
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
        throw Error('cycle_evidence: ' + cycle.id + '.' + key + ' needs text and distinct shots in this cycle');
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

function readCycles(directory, board, pacing) {
  const file = path.join(directory, 'story-cycles.json');
  let sha256 = null;
  try {
    const stat = fs.lstatSync(file, {throwIfNoEntry:false});
    if (!stat) return {sha256, draft:true, cycles:draftCycles(board,pacing), missingIntent:missingIntent(board)};
    if (!stat.isFile()) throw Error('cycle_file: expected a regular story-cycles.json file');
    const source = fs.readFileSync(file);
    sha256 = createHash('sha256').update(source).digest('hex');
    const plan = JSON.parse(source);
    return {sha256, cycles:plan.cycles, missingIntent:validateCycles(plan, board)};
  } catch (error) {
    // An insert or move can temporarily invalidate the grouping. Keep the shots accessible.
    return {sha256, issue:error.message, missingIntent:missingIntent(board)};
  }
}

module.exports = {validateCycles, readCycles};
