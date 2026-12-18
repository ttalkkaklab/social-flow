'use strict';

// The CLI validator and the MCP server must resolve exactly the same edition.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const revision = /^[a-f0-9]{64}$/;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function store(channel, series) {
  if (typeof series !== 'string' || !slug.test(series)) throw Error('memory_series');
  const root = path.join(channel,'continuity',series);
  const headFile = path.join(root,'HEAD.json');
  for (const file of [path.dirname(root),root,headFile])
    if (fs.lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error('memory_path');
  const bytes = fs.existsSync(headFile) ? fs.readFileSync(headFile) : null;
  const manifest = bytes ? JSON.parse(bytes) : {head:null,editions:[]};
  const {head,editions} = manifest;
  if (bytes && (!revision.test(head) || !Array.isArray(editions) || editions.at(-1)?.head!==head)) throw Error('memory_head');
  function history(tip = head) {
    const chain = [], visited = new Set();
    while (tip !== null) {
      if (typeof tip !== 'string' || !revision.test(tip) || visited.has(tip)) throw Error('memory_revision');
      visited.add(tip);
      const file = path.join(root,tip+'.json');
      if (!fs.lstatSync(file).isFile()) throw Error('memory_path');
      const source = fs.readFileSync(file);
      if (digest(source)!==tip) throw Error('memory_corrupt');
      const record = JSON.parse(source);
      if (record.version!==1 || record.series!==series) throw Error('memory_version');
      chain.push({...record,revision:tip});
      tip = record.parent;
    }
    return chain.reverse();
  }
  return {root,headFile,head,editions,history,headHash:bytes ? digest(bytes) : null};
}

// Changes at the cutoff itself have not happened yet. Never consult a global
// resolution when computing a holder's outstanding commitments.
function view(chain, holder, before = Infinity) {
  const active = new Map();
  let identity, partial = false;
  for (const item of chain) {
    if (item.start >= before) break;
    if (item.baseline) partial = true;
    const sheet = item.sheets.find(s=>s.actor===holder);
    if (sheet) identity = sheet;
    for (const change of item.changes) {
      if (change.at >= before || change.holder!==holder) continue;
      if (change.kind==='forget') active.delete(change.slot);
      else active.set(change.slot,{...change,episode:item.episode,revision:item.revision});
    }
  }
  return {identity,partial,claims:[...active.values()]};
}

function priorResolver(directory, pin) {
  if (!directory || typeof pin?.head!=='string' || !revision.test(pin.head)) throw Error('memory_pin');
  const episode = path.dirname(path.resolve(directory));
  if (path.basename(path.dirname(episode))!=='episodes') throw Error('memory_directory');
  const ledger = store(path.resolve(episode,'../..'),pin.series);
  const staged = Object.hasOwn(pin,'base');
  const chain = ledger.history();
  if (staged && pin.base!==ledger.head && !chain.some(r=>r.episode===path.basename(episode) && r.parent===pin.head))
    throw Error('memory_stale');
  if (staged) {
    if (typeof pin.stage!=='string' || !revision.test(pin.stage)) throw Error('memory_stage');
    const file = path.join(ledger.root,'stage-'+pin.stage+'.json');
    if (!fs.lstatSync(file).isFile()) throw Error('memory_stage');
    const receipt = JSON.parse(fs.readFileSync(file,'utf8'));
    if (digest(JSON.stringify(receipt))!==pin.stage || receipt.head!==pin.head ||
        receipt.base!==pin.base || receipt.series!==pin.series) throw Error('memory_stage');
    if (pin.base===ledger.head && receipt.replaceFrom) {
      const next = chain[chain.findIndex(r=>r.episode===receipt.replaceFrom)+receipt.episodes.length];
      if (next && next.episode!==path.basename(episode)) throw Error('memory_incomplete_suffix');
    }
  }
  const index = chain.findIndex(item=>item.episode===path.basename(episode));
  const prefix = staged ? ledger.history(pin.head) : index<0 ? chain : chain.slice(0,index);
  if (prefix.some(r=>r.episode===path.basename(episode)) || prefix.at(-1)?.revision!==pin.head) throw Error('memory_stale');
  return (actor,ref,before) => {
    if (!Number.isSafeInteger(before) || before<1) throw Error('memory_cutoff');
    const claim = view(prefix,actor,before).claims.find(c=>c.revision===ref.revision &&
      c.slot===ref.slot && c.event===ref.event && c.persona===ref.persona && c.text===ref.quote);
    if (!claim) throw Error('memory_inaccessible');
    return claim;
  };
}
module.exports = {store,view,priorResolver};
