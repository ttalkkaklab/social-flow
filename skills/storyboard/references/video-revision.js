'use strict';

const {createHash} = require('node:crypto');
const path = require('node:path');

function promptLines(plan) {
  const prompt = plan.tool === 'astra_genai_scene'
    ? plan.sceneRequest?.prompt ?? plan.args?.prompt : plan.args?.prompt;
  let section = 'Scene';
  return String(prompt ?? '').split(/\r?\n/).filter(line => line.trim()).map(text => {
    const heading = text.match(/^\s*(?:\[Shot (\d+)\]|Shot (\d+):)/i);
    if (heading) {
      const number = Number(heading[1] ?? heading[2]), id = plan.shotIds?.[number - 1];
      section = id ? `Shot ${number} (${id})` : `Shot ${number}`;
    } else if (/^(?:Final mix\b|Background music:|Soundtrack:|Include audible instrumental background music|No background music\.)/.test(text)) section = 'Scene sound';
    return {text, section};
  });
}

// Align complete lines so an unchanged beat between two edits stays out of the comparison.
function compareLines(before, after) {
  const changes = [];
  const same = (a, b) => a.text === b.text && a.section === b.section;
  let start = 0, oldEnd = before.length, newEnd = after.length;
  while (start < oldEnd && start < newEnd && same(before[start], after[start])) start++;
  while (oldEnd > start && newEnd > start && same(before[oldEnd - 1], after[newEnd - 1])) {oldEnd--; newEnd--;}
  const old = before.slice(start, oldEnd), next = after.slice(start, newEnd);
  let hunk;
  function add(side, line) {
    if (!hunk || hunk.section !== line.section) {
      hunk = {section:line.section, before:[], after:[]};
      changes.push(hunk);
    }
    hunk[side].push(line.text);
  }
  // A pasted, line-heavy legacy prompt still gets a complete comparison in bounded memory.
  if ((old.length + 1) * (next.length + 1) > 1_000_000) {
    old.forEach(line => add('before', line));
    next.forEach(line => add('after', line));
    return changes;
  }
  const lengths = Array.from({length:old.length + 1}, () => new Uint32Array(next.length + 1));
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      lengths[i][j] = same(old[i], next[j]) ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < old.length || j < next.length) {
    if (i < old.length && j < next.length && same(old[i], next[j])) {
      i++; j++; hunk = undefined;
    } else if (j === next.length || i < old.length && lengths[i + 1][j] >= lengths[i][j + 1]) {
      add('before', old[i++]);
    } else add('after', next[j++]);
  }
  return changes;
}

// Use the saved input digests. Current files may already contain a different take's references.
function referenceSlots(plan) {
  const slots = new Map();
  function add(slot, value) {
    if (typeof value !== 'string') return;
    const scheme = value.match(/^([a-z][a-z0-9+.-]*):/i);
    if (scheme) {
      let label = scheme[1].toLowerCase() + ' media';
      if (/^https?$/i.test(scheme[1])) {
        try { label = new URL(value).origin; } catch { label = 'remote media'; }
      }
      slots.set(slot, label + ' #' + createHash('sha256').update(value).digest('hex'));
      return;
    }
    const digest = plan.inputs?.[value];
    const label = path.isAbsolute(value) ? path.relative(plan.episode, value) : value;
    slots.set(slot, digest ? label + ' #' + digest : label);
  }
  function visit(value, key, slot) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        let description = '';
        if (item && typeof item === 'object') {
          const frame = item.frameIdx ?? item.frameIndex ?? item.frame;
          const role = item.role ?? (item.background ? 'background' : item.nonCharacter ? 'object' : undefined);
          description = [item.id, role, frame === undefined ? undefined : 'frame ' + frame].filter(Boolean).join('/');
        }
        visit(item, key, slot + '[' + (index + 1) + (description ? ' ' + description : '') + ']');
      });
    } else if (value && typeof value === 'object') {
      for (const [field, child] of Object.entries(value)) visit(child, field, slot ? slot + '.' + field : field);
    } else if (key !== 'outputPath' && /(?:Paths?|Uris?|Urls?|TaskIds?|AssetIds?)$/i.test(key)) add(slot, value);
  }
  visit(plan.args, '', '');
  if (plan.execution === 'host_handoff') {
    for (const binding of plan.imageBindings ?? []) add('host.' + binding.id, binding.path);
  }
  return slots;
}

function compareVideoRevision(beforePlan, afterPlan) {
  const before = referenceSlots(beforePlan), after = referenceSlots(afterPlan);
  const referenceChanges = [];
  for (const slot of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(slot) !== after.get(slot)) referenceChanges.push({slot, before:before.get(slot) ?? null, after:after.get(slot) ?? null});
  }
  return {basedOnPlanId:beforePlan.id, basedOnRequestId:beforePlan.requestId,
    promptChanges:compareLines(promptLines(beforePlan), promptLines(afterPlan)), referenceChanges};
}

module.exports = {compareVideoRevision};
