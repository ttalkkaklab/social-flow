'use strict';
// Shared by the MCP server and the stand-alone assembler. Episode files are
// evidence, never credentials. Only the independent host has a signing key.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {evaluateWindowScript} = require('../../_shared/scenes-vm.js');
const exchanges = require('./action-exchanges.js');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const canonical = value => JSON.stringify(value, (_, item) =>
  item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(k => [k,item[k]])) : item);
const digest = value => sha(canonical(value));
const fileHash = file => sha(fs.readFileSync(file));
const text = value => typeof value === 'string' && value.trim().length > 0;
const list = value => Array.isArray(value) && value.length > 0;
const distinct = items => Array.isArray(items) && new Set(items).size === items.length;
const hex = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const requireThat = (value, code, detail='') => {
  if (!value) throw new Error(code + (detail ? ': '+detail : ''));
};
const unique = rows => list(rows) && rows.every(text) && distinct(rows);
const dimensions = ['agency','response','rhythm','weight','composition','scale','camera','payoff'];
const {eventKinds,conflicts,prose}=exchanges;
function scopedBoard(episode) {
  const file = path.join(episode,'storyboard/scenes.js');
  if (!fs.existsSync(file)) return {};
  const bytes = fs.readFileSync(file);
  return {board:evaluateWindowScript(bytes.toString(),{filename:file}),boardHash:sha(bytes)};
}
function context(episode, sceneNo, extra='') {
  episode=fs.realpathSync(episode);
  const {board,boardHash}=scopedBoard(episode);
  const scenes=(board?.STRUCTURE?.scenes ?? []).filter(s=>sceneNo==null || s.no===sceneNo);
  const cards=(board?.SCENES ?? []).filter(s=>sceneNo==null || s.scene===sceneNo);
  const phrases=[extra,...cards.flatMap(c=>[c.videoDirection?.prompt,c.shot?.videoDesign?.action,...(c.moments??[]).map(m=>m.visible)]),
    ...scenes.flatMap(s=>[s.videoDirection?.prompt,...(s.pictureBeats??[]).map(b=>b.opening),...(s.parts??[]).map(p=>p.videoDirection?.prompt)])].filter(text).map(prose);
  const suspect=phrases.flatMap(s=>s.split(/(?<=[.!?])\s+|\n/)).find(s=>conflicts.test(s));
  const staged=scenes.some(s=>exchanges.staged(s) || s.videoDirection?.actionKind || s.pictureBeats?.some(b=>b.action) ||
    s.parts?.some(p=>p.videoDirection?.stagedAction)) || cards.some(c=>c.videoDirection?.stagedAction);
  const local=path.join(require('node:os').homedir(),'.local','state','social-flow-installed','action-authority');
  const root=process.env.SOCIAL_FLOW_ACTION_AUTHORITY || (fs.existsSync(path.join(local,'public.pem')) ? local : undefined);
  const key=digest({episode});
  const folder=root && path.join(root,'records',key);
  const enrolled=!!folder && fs.existsSync(folder);
  // Inspect every board. Quiet scenes outside an enrolled production need no signing host.
  const versioned=board?.STORY?.actionPolicyVersion || board?.STORY?.actionDecisionVersion;
  const directions=scenes.flatMap(s=>exchanges.directionTexts(s,cards.filter(c=>c.scene===s.no)));
  const paceConflict=scenes.some(s=>exchanges.paceConflict(s,[extra,...exchanges.directionTexts(s,cards.filter(c=>c.scene===s.no))]));
  const required=!!(paceConflict || enrolled || staged || suspect ||
    versioned && exchanges.actionWords([...phrases,...directions]).length);
  return {episode,sceneNo,board,boardHash,key,root,folder,required,staged,suspect,paceConflict};
}
function read(ctx,name,missing) {
  requireThat(ctx.folder && path.isAbsolute(ctx.root) && fs.existsSync(ctx.folder),missing);
  const root=fs.realpathSync(ctx.root);
  requireThat(!root.startsWith(ctx.episode+path.sep) && root!==ctx.episode,'review_unavailable');
  const file=path.join(ctx.folder,name+'.json');
  requireThat(fs.existsSync(file),missing,name);
  requireThat(fs.realpathSync(file).startsWith(root+path.sep) && !fs.lstatSync(file).isSymbolicLink(),'evidence_stale');
  const {body,signature}=JSON.parse(fs.readFileSync(file,'utf8'));
  const publicKey=crypto.createPublicKey(fs.readFileSync(path.join(root,'public.pem')));
  requireThat(publicKey.asymmetricKeyType==='ed25519' && crypto.verify(null,Buffer.from(canonical(body)),publicKey,Buffer.from(signature,'base64')),'review_unavailable');
  requireThat(body.version===1 && body.key===ctx.key && body.kind===name && body.boardHash===ctx.boardHash &&
    Number.isSafeInteger(body.expiresAt) && body.expiresAt>Date.now() && !fs.existsSync(path.join(root,'revoked',digest(body))),'evidence_stale',name);
  return body;
}

function validateIntent(intent,board) {
  const scenes=board.STRUCTURE.scenes;
  requireThat(text(intent.source) && text(intent.locale) && text(intent.revision) &&
    unique(intent.authors) && text(intent.intake) && !intent.authors.includes(intent.intake),'intent_missing');
  requireThat(Array.isArray(intent.units) && distinct(intent.units.map(u=>u.sceneNo)) &&
    scenes.every(s=>intent.units.some(u=>u.sceneNo===s.no)) && scenes.length===intent.units.length,'intent_coverage');
  const seen=new Set();
  for (const unit of intent.units) {
    const scene=scenes.find(s=>s.no===unit.sceneNo);
    const beats=scene.pictureBeats??[];
    const sourceKeys=beats.map(b=>b.key);
    requireThat(distinct(sourceKeys) && canonical(unit.beats)===canonical(sourceKeys),'intent_coverage');
    const protectedScene=exchanges.staged(scene) || beats.some(b=>b.action) || scene.videoDirection?.actionKind;
    requireThat(['ordinary','action'].includes(unit.classification) && Array.isArray(unit.events) &&
      (unit.classification==='action')===(unit.events.length>0) && (!protectedScene || unit.events.length),'action_changed');
    const covered=[];
    for (const e of unit.events) {
      const actors=e.actors;
      requireThat(text(e.id) && !seen.has(e.id) && eventKinds.includes(e.kind) && unique(e.beats) &&
        unique(actors) && actors.includes(e.initiator) && actors.every(a=>intent.actors?.includes(a)) &&
        (!['directed','collision','sustained'].includes(e.kind) || actors.length>1),'action_changed',e.id);
      requireThat(e.causedBy==null || seen.has(e.causedBy),'action_cause_order',e.id);
      seen.add(e.id);
      requireThat(Number.isInteger(e.from) && Number.isInteger(e.to) && e.from>=0 && e.from<e.to && e.to<=intent.source.length &&
        intent.source.slice(e.from,e.to)===e.original && text(e.original),'intent_missing',e.id);
      requireThat(['picture','sound'].includes(e.channel) && [e.before,e.action,e.after,e.emotion,e.camera].every(text) &&
        e.before!==e.after && actors.every(a=>Object.hasOwn(e.responses??{},a) && text(e.responses[a]) && text(e.goals?.[a])),'response_missing',e.id);
      requireThat(e.kind==='ensemble' || e.kind==='collision' || distinct(actors.map(a=>e.responses[a].trim().toLowerCase())),'response_missing',e.id);
      if (e.kind==='directed') requireThat(!conflicts.test([e.action,e.after].join(' ')),'action_changed',e.id);
      const keys=e.beats.map(k=>sourceKeys.indexOf(k));
      requireThat(keys.every((n,i)=>n>=0 && (!i || n>keys[i-1])),'intent_coverage',e.id);
      covered.push(...e.beats);
      for(const r of e.relations??[]) validateRelation(r,actors);
    }
    requireThat(distinct(covered) && beats.every(b=>!b.action || covered.includes(b.key)),'intent_coverage');
  }
}
function validateRelation(r,actors) {
  requireThat(actors.includes(r.a) && actors.includes(r.b) && r.a!==r.b &&
    ['before','after','during','overlaps','coincides'].includes(r.type),'action_timing');
  if(r.type==='coincides') requireThat(['start','end'].includes(r.left) && ['start','end'].includes(r.right) &&
    Number.isSafeInteger(r.toleranceUs??0) && (r.toleranceUs??0)>=0,'action_timing');
}
function intervals(event,ranges,duration) {
  for(const actor of event.actors) {
    const span=ranges?.[actor];
    requireThat(span && Number.isSafeInteger(span.start) && Number.isSafeInteger(span.end) &&
      0<=span.start && span.start<span.end && span.end<=duration,'action_timing',actor);
  }
  for(const r of event.relations??[]) {
    validateRelation(r,event.actors);
    const a=ranges[r.a],b=ranges[r.b];
    const ok={before:a.end<=b.start,after:b.end<=a.start,during:a.start>=b.start && a.end<=b.end,
      overlaps:Math.max(a.start,b.start)<Math.min(a.end,b.end),
      coincides:Math.abs(a[r.left]-b[r.right])<=(r.toleranceUs??0)};
    requireThat(ok[r.type],'action_timing',event.id);
  }
}
function source(ctx) {
  if (!ctx.required) return;
  if(ctx.paceConflict) throw new Error('action_pace_conflict: remove the unrequested delay');
  if(ctx.suspect && (!ctx.folder || !fs.existsSync(path.join(ctx.folder,'intent.json'))))
    throw new Error('action_changed: verify the cause or register intentional collision. '+ctx.suspect.slice(0,160));
  const intent=read(ctx,'intent','intent_missing');
  validateIntent(intent,ctx.board);
  return intent;
}
function eventsFor(intent,sceneNo,beats) {
  const events=intent.units.filter(u=>sceneNo==null || u.sceneNo===sceneNo).flatMap(u=>u.events);
  if(!beats?.length) return events;
  const selected=events.filter(e=>e.beats.some(k=>beats.includes(k)));
  requireThat(!events.length || selected.length,'intent_coverage');
  return selected;
}
function checkPrompt(events,prompt) {
  const words=prose(prompt).replace(/\s+/g,' ').trim();
  for(const e of events) {
    if(e.kind==='directed') requireThat(!conflicts.test(words),'action_changed',e.id);
    const action=words.indexOf(e.action);
    requireThat(!/\b(?:never|not|doesn't|does not|cannot)\s*$/i.test(words.slice(0,Math.max(0,action))),'prompt_conflict',e.id);
    requireThat(action>=0 && words.indexOf(e.after,action+e.action.length)>=0,'action_changed',e.id);
    for(const phrase of [e.camera,...Object.values(e.responses)])
      requireThat(words.includes(phrase),'action_unreadable',e.id+' / '+phrase);
  }
}

function assets(intent,hashes,grant) {
  const catalog=intent.assets??[];
  requireThat(distinct(catalog.map(a=>a.sha256)),'proxy_unapproved');
  const byHash=new Map(catalog.map(a=>[a.sha256,a]));
  const visiting=new Set(), memo=new Map();
  function proxy(id) {
    if(memo.has(id)) return memo.get(id);
    const a=byHash.get(id);
    requireThat(hex(id) && a && text(a.origin) && text(a.revision) && !visiting.has(id) &&
      ['appearance','start','end','setting','sound','proxy','pose','motion','production'].includes(a.role) &&
      Array.isArray(a.parents),'proxy_unapproved',String(id));
    visiting.add(id);
    const inherited=a.parents.map(proxy).some(Boolean);
    visiting.delete(id);
    const value=inherited || ['proxy','pose','motion'].includes(a.role);
    memo.set(id,value);
    return value;
  }
  for(const id of hashes) {
    if(proxy(id)) requireThat(grant && grant.sha256===id && byHash.get(id).role==='motion' &&
      grant.expiresAt>Date.now() && grant.independent===true && grant.approved===true &&
      ['purpose','timing','silhouette','weight','camera','improvement'].every(k=>text(grant[k])),'proxy_unapproved',id);
  }
}

function validateReading(record,intent,events,stage) {
  const {reader,lineage,comparison,observations}=record;
  requireThat(unique([reader,comparison,intent.intake,...intent.authors]) && unique(lineage) &&
    lineage.every(id=>![comparison,intent.intake,...intent.authors].includes(id)) &&
    record.blind===true && record.sealedAt<record.comparedAt && record.comparedAt<=Date.now() &&
    record.verdict==='pass' && Array.isArray(observations) && observations.length===events.length,'review_unavailable');
  for(const e of events) {
    const row=observations.find(o=>o.id===e.id);
    requireThat(row && row.initiator===e.initiator && canonical(row.actors)===canonical(e.actors) &&
      row.channel===e.channel && row.cause===e.causedBy && row.action===e.action && row.result===e.after,'action_changed',e.id);
    const notes=dimensions.map(d=>row[d]);
    requireThat(notes.every(s=>text(s) && s.trim().length>=8 && !/^(pass|yes|ok|n\/a)\b/i.test(s)) &&
      distinct(notes.map(s=>s.trim().toLowerCase())),'action_unreadable',e.id);
    if(stage==='prompt') requireThat(text(row.evidence) || (e.channel==='sound' && hex(row.audio) &&
      intent.assets?.some(a=>a.sha256===row.audio && a.role==='sound') && row.track>=0 &&
      row.startUs>=0 && row.endUs>row.startUs),'action_unreadable');
  }
}
function projection(episode,plan) {
  const flow=Array.isArray(plan.items);
  const prompt=flow?plan.prompt:[plan.args?.prompt,plan.sceneRequest?.prompt,
    ...(plan.args?.shots??[]).map(shot=>shot.prompt)].filter(text).join('\n');
  const ctx=context(episode,plan.sceneNo,prompt);
  if(plan.storyImages || flow && plan.items.some(a=>a.uses.some(u=>u.role==='motion')) || plan.args?.motionReferencePaths?.length)ctx.required=true;
  const hashes=flow?plan.items.map(a=>a.sha256):Object.values(plan.inputs??{});
  const target=flow?{manifest:plan.manifest,settings:plan.settings,prompt,refs:plan.refs,hashes,destination:plan.destination}:
    {id:plan.id,tool:plan.tool,args:plan.args,inputs:plan.inputs,selection:plan.selection,quote:plan.quote};
  const request=digest({key:ctx.key,board:ctx.boardHash,sceneNo:plan.sceneNo,part:plan.part,target});
  return {ctx,request,hashes,prompt,flow};
}
function checkRequest(episode,plan,stage='prompt') {
  const {ctx,request,hashes,prompt,flow}=projection(episode,plan);

  if(!flow && plan.guideFrameInputs?.some(g=>g.order>1 && g.status==='in_request' &&
    ctx.board?.SCENES?.find(c=>c.id===g.shotId)?.moments?.some(m=>m.referenceUse==='pose')))ctx.required=true;
  if(!ctx.required) return;
  const intent=source(ctx);
  if(!plan.args && !flow)return;
  const events=eventsFor(intent,plan.sceneNo,plan.sourceBeatKeys);
  if(ctx.suspect && !events.some(e=>e.kind==='collision')) throw new Error('action_changed: unintended collision or independent fall');
  if(flow) requireThat(plan.boardSha256===ctx.boardHash,'evidence_stale');
  const motion=flow && plan.items.find(a=>a.uses.some(u=>u.role==='motion'));
  const grant=intent.motion;
  if(motion) requireThat(grant && grant.sceneNo===plan.sceneNo && grant.part===plan.part &&
    grant.provider==='google-flow' && grant.sha256===motion.sha256 && !intent.noPreviz,'proxy_unapproved');
  if(!flow) {
    for(const [file,hash] of Object.entries(plan.inputs??{})) {
      requireThat(path.isAbsolute(file) && fs.existsSync(file) && fileHash(file)===hash,'evidence_stale',file);
    }
  }
  if(plan.storyImages) requireThat(flow && plan.storyImages.every((id,i)=>id===hashes[i] &&
    intent.assets.some(a=>a.sha256===id && a.role===(i?'production':'start'))),'proxy_unapproved');
  assets(intent,hashes,motion?grant:null);
  if(stage==='assets') return;
  checkPrompt(events,prompt);
  if(stage==='draft')return;
  if(!events.length) return;
  const proof=read(ctx,'prompt-'+request,'review_unavailable');
  requireThat(proof.source===digest(intent) && proof.request===request,'evidence_stale');
  validateReading(proof,intent,events,'prompt');
  for(const row of proof.observations) {
    if(row.evidence) requireThat(prompt.includes(row.evidence),'prompt_conflict',row.id);
    if(row.audio) requireThat(hashes.includes(row.audio),'action_unreadable',row.id);
  }
  return {ctx,request,proof,intent,events};
}
function inspect(episode,plan) {
  const {ctx,request}=projection(episode,plan);
  const result={version:1,key:ctx.key,boardHash:ctx.boardHash,required:ctx.required,request,issues:[]};
  try {
    const permit=checkRequest(episode,plan);
    if(permit) result.source=digest(permit.intent);
    result.required=ctx.required || !!permit;
  } catch(err) {
    result.required=true;
    const [code,...rest]=err.message.split(':');
    result.issues.push({code:/^[a-z_]+$/.test(code)?code:'review_unavailable',stage:'prompt',detail:rest.join(':').trim()});
  }
  return result;
}
// Create an immutable slot before entering provider code. Never reuse it on an
// ambiguous reply, even with a different episode, request ID or output path.
function consume(episode,plan,approval) {
  const permit=checkRequest(episode,plan);
  if(!permit) return;
  const {ctx,proof,request}=permit;
  const slot=proof.attempt;
  const flow=Array.isArray(plan.items);
  const charge=flow?approval?.credits:plan.quote.reserveUsd;
  if(flow) requireThat(Number.isSafeInteger(charge) && charge>=0 && hex(approval.readback) &&
    slot?.readback===approval.readback && approval.expiresAt>Date.now() &&
    slot?.project===plan.destination.project && slot?.credits===charge,'action_quote_changed');
  requireThat(slot && text(slot.grant) && Number.isSafeInteger(slot.ordinal) && slot.ordinal>0 &&
    slot.ordinal<=slot.count && Number.isSafeInteger(slot.count) && slot.expiresAt>Date.now() &&
    slot.currency===(flow?'FlowCredits':'USD') && Number.isFinite(slot.ceiling) && slot.ceiling>=charge,'action_attempt_missing');
  const ledger=path.join(ctx.root,'attempts');
  fs.mkdirSync(ledger,{recursive:true,mode:0o700});
  const name=path.join(ledger,digest([slot.grant,slot.ordinal]));
  let fd;
  try {
    fd=fs.openSync(name,'wx',0o600);
    fs.writeFileSync(fd,canonical({request,slot,requestId:plan.requestId,charge,phase:'dispatching'}));
    fs.fsyncSync(fd);
  } catch(error) {
    if(error.code==='EEXIST') throw new Error('action_attempt_used: reconcile the original reservation');
    throw error;
  } finally { if(fd!==undefined) fs.closeSync(fd); }
  return request;
}
function timeline(file) {
  const {frames}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames',
    '-show_entries','frame=best_effort_timestamp_time,duration_time','-of','json',file],{encoding:'utf8',timeout:90000,maxBuffer:64*1024*1024}));
  const pts=frames.map(f=>Math.round(Number(f.best_effort_timestamp_time)*1e6));
  const last=Math.round(Number(frames.at(-1)?.duration_time)*1e6);
  requireThat(pts.length && pts.every((t,i)=>Number.isSafeInteger(t)&&(!i||t>pts[i-1])) && last>0,'action_timing');
  return {count:pts.length,duration:pts.at(-1)-pts[0]+last,clock:digest([pts,last])};
}
function playback(episode,pin,file) {
  const ctx=context(episode,pin.sceneNo);
  if(!ctx.required) return;
  const intent=source(ctx);
  const events=eventsFor(intent,pin.sceneNo);
  if(!events.length) return;
  const hash=fileHash(file);
  const media=read(ctx,'playback-'+hash,'playback_unverified');
  requireThat(media.source===digest(intent) && media.media===hash && media.planId===pin.planId &&
    media.requestId===pin.requestId && media.cutFrame===pin.cutFrame && media.sceneNo===pin.sceneNo &&
    media.part===pin.part && media.media===pin.sha256 && hex(media.request),'evidence_stale');
  const proof=read(ctx,'prompt-'+media.request,'review_unavailable');
  requireThat(proof.source===digest(intent) && proof.request===media.request,'evidence_stale');
  const scope=events.filter(e=>proof.observations.some(o=>o.id===e.id));
  requireThat(scope.length && proof.reader!==media.reader && !media.lineage.some(id=>proof.lineage.includes(id) ||
    [proof.reader,proof.comparison].includes(id)) && media.reader!==proof.comparison,'review_unavailable');
  validateReading(proof,intent,scope,'prompt');
  validateReading(media,intent,scope,'playback');
  const {count,duration,clock}=timeline(file);
  requireThat(media.clock===clock && media.muted===true && media.audible===true &&
    media.rate===1 && media.fromUs===0 && media.toUs===duration && media.nativeLines===true,'playback_unverified');
  for(const e of scope) {
    const row=media.observations.find(o=>o.id===e.id);
    intervals(e,row.ranges,duration);
    if(['directed','collision'].includes(e.kind)) {
      const indexes=row.frames;
      requireThat(indexes?.length===3 && indexes.every((f,i)=>Number.isInteger(f) && f>=0 && f<count && (!i||f>indexes[i-1])),
        'action_playback_frames');
    }
  }
  requireThat(fileHash(file)===hash,'evidence_stale');
  return {review:digest(media),events:scope.map(e=>e.id)};
}
function assembly(episode,pins) {
  const ctx=context(episode);
  if(!ctx.required) return;
  const intent=source(ctx);
  const expected=eventsFor(intent).map(e=>e.id);
  const ids=pins.flatMap(pin=>playback(episode,pin,pin.source)?.events??[]);
  requireThat(canonical(ids)===canonical(expected),'cut_lost_event');
}
function release(file,tracks=[],expectedEpisode) {
  if(!file || !fs.existsSync(file)) return;
  let dir=path.dirname(fs.realpathSync(file));
  while(dir!==path.dirname(dir) && !fs.existsSync(path.join(dir,'storyboard/scenes.js')))dir=path.dirname(dir);
  if(expectedEpisode)requireThat(dir===expectedEpisode,'action_episode_mismatch');
  if(dir===path.dirname(dir))return;
  const ctx=context(dir);
  if(!ctx.required)return;
  const intent=source(ctx);
  if(!eventsFor(intent).length)return;
  const media=fileHash(file);
  const final=read(ctx,'release-'+media,'playback_unverified');
  requireThat(final.source===digest(intent) && final.media===media && final.verdict==='pass' &&
    canonical(final.events)===canonical(eventsFor(intent).map(e=>e.id)) &&
    canonical(final.tracks)===canonical(tracks.map(fileHash)) && final.revealOrder===true &&
    final.muted===true && final.audible===true,'cut_lost_event');
}
module.exports={fileHash,canonical,digest,context,read,inspect,source,validateIntent,assets,intervals,checkPrompt,
  validateReading,checkRequest,consume,playback,assembly,release,timeline,dimensions};
