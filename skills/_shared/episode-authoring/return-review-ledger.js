'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const {digest} = require('./revision.js');

// One append-only journal per channel. A withdrawal applies to every use of an evidence ID.
function journal(dir, create) {
  const root = path.resolve(dir,'../../..');
  if (path.basename(path.dirname(path.dirname(dir)))!=='episodes' || path.basename(dir)!=='storyboard') {
    if (create) throw Error('Expected a channel episode');
    return;
  }
  let location = root;
  for (const part of ['.work','return-reviews']) {
    location = path.join(location,part);
    if (create) {
      try { fs.mkdirSync(location,{mode:0o700}); }
      catch (error) { if (error.code!=='EEXIST') throw error; }
    }
    const entry = fs.lstatSync(location,{throwIfNoEntry:false});
    if (!entry) return;
    if (!entry.isDirectory()) throw Error('Invalid return review directory');
  }
  return location;
}

function read(dir) {
  const location = journal(dir,false);
  const records = [];
  let head = null;
  if (location) {
    const files = fs.readdirSync(location).filter(f=>/^\d+\.json$/.test(f)).sort();
    for (const name of files) {
      const file = path.join(location,name);
      if (!fs.lstatSync(file).isFile()) throw Error('Invalid return review file');
      const {hash,...record} = JSON.parse(fs.readFileSync(file,'utf8'));
      if (record.previous!==head || digest(record)!==hash || name!==filename(records.length))
        throw Error('Return review journal mismatch');
      head = hash;
      records.push({...record,hash});
    }
  }
  const slug = path.basename(path.dirname(dir));
  const withdrawn = new Set(records.filter(r=>r.action==='withdrawInput').map(r=>r.evidenceId));
  const verification = records.findLast(r=>r.action==='setReviewState')?.state ?? 'informal';
  return {head,count:records.length,withdrawn,verification,records:records.filter(r=>r.episode===slug)};
}
const filename = n => String(n).padStart(12,'0')+'.json';

function append(dir, input, state) {
  if (input.expectedHead!==state.head) throw Error('head_moved: refresh return review status');
  const location = journal(dir,true);
  const {expectedHead,episode,...data} = input;
  const record = {...data,episode:path.basename(path.dirname(dir)),at:new Date().toISOString(),previous:state.head};
  const hash = digest(record);
  const temp = path.join(location,randomUUID()+'.tmp');
  try {
    fs.writeFileSync(temp,JSON.stringify({...record,hash}),{flag:'wx',mode:0o600,flush:true});
    // Publish only a fully written record. Exactly one writer can own the next sequence number.
    fs.linkSync(temp,path.join(location,filename(state.count)));
  } catch (error) {
    if (error.code==='EEXIST') throw Error('head_moved: refresh return review status');
    throw error;
  } finally { fs.rmSync(temp,{force:true}); }
  return hash;
}

const cutCache = new Map();
function cutHash(dir,relative,allowCache=false) {
  const root = fs.realpathSync(path.dirname(dir));
  if (!relative || path.isAbsolute(relative) || relative.split(/[\\/]/).some(v=>!v || v==='.' || v==='..') ||
      !/\.(mp4|mov|m4v|webm)$/i.test(relative)) throw Error('Expected episode-relative video');
  const file = path.join(root,relative);
  if (fs.realpathSync(file)!==file || !fs.lstatSync(file).isFile()) throw Error('Expected regular episode video');
  const signature = () => {
    const {dev,ino,size,mtimeNs,ctimeNs} = fs.statSync(file,{bigint:true});
    return [dev,ino,size,mtimeNs,ctimeNs].join(':');
  };
  const version = signature();
  const cached = cutCache.get(file);
  if (allowCache && cached?.version===version) return cached.hash;
  const fd = fs.openSync(file,'r');
  try {
    const hash = createHash('sha256'), chunk = Buffer.allocUnsafe(1024*1024);
    let bytes;
    while ((bytes=fs.readSync(fd,chunk,0,chunk.length,null))) hash.update(chunk.subarray(0,bytes));
    if (signature()!==version) throw Error('cut_changed: reread the file');
    if (cutCache.size>=32) cutCache.delete(cutCache.keys().next().value);
    const value = hash.digest('hex');
    cutCache.set(file,{version,hash:value});
    return value;
  } finally { fs.closeSync(fd); }
}

function selections(state) {
  const cuts = new Map();
  for (const r of state.records) {
    if (r.action==='selectCut') cuts.set(r.platform,{selection:r});
    if (r.action==='recordCutCheck' && cuts.get(r.platform)?.selection.hash===r.selectionDigest)
      cuts.get(r.platform).check = r;
  }
  return cuts;
}

function deliveries(dir,state,boardRevision,planDigest) {
  return Array.from(selections(state).values(),({selection,check})=>{
    const {platform,editionDigest} = selection;
    let current = false;
    try { current = cutHash(dir,selection.file,true)===editionDigest; } catch { /* Missing media invalidates evidence. */ }
    const row = {platform,selectionDigest:selection.hash,editionDigest,roles:[]};
    if (!current || check && (check.boardRevision!==boardRevision || check.planDigest!==planDigest))
      return {...row,status:'stale'};
    if (!check) return {...row,status:'unchecked'};
    return {...row,roles:check.roles,checkedAt:check.at,status:check.roles.some(r=>r.status==='removed')?'removed':'present'};
  });
}

function tier(status) {
  if (['suspended','recovering'].includes(status))
    return {tier:'verified',review:{status:'pending',observations:[]},findings:[{code:'verification_suspended',repair:'Reconcile the review records.'}]};
  return {tier:'informal',review:null,findings:[]};
}

function apply(dir,report,state,publicView) {
  const mode = tier(state.verification);
  report.tier = mode.tier;
  report.review = mode.review;
  report.findings.push(...mode.findings);
  if (!publicView) report.informalReads = state.records.filter(r=>r.action==='informalNote' && r.stage===report.stage)
    .map(r=>({...r.note,tier:'informal',revision:r.revision,stale:r.revision!==report.revision}));
  const id = report.plan.input?.evidenceId;
  if (id) {
    const withdrawn = state.withdrawn.has(id);
    report.findings.push({code:withdrawn?'participation_withdrawn':'participation_unverified',
      repair:withdrawn?'Remove the withdrawn attribution.':'Check the source before claiming a real audience selection.'});
  }
  if (report.stage==='storyboard') report.deliveries = deliveries(dir,state,report.revision,digest(report.plan));
}

module.exports = {read,append,cutHash,selections,deliveries,apply,tier};
