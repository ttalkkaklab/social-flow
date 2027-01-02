(function(root) {
'use strict';
const repairs = [
 {id:'trim', defect:'ending', label:['끝부분 자르기','Trim the ending'], action:'Edit the existing clip; preserve source bytes.', risk:'Check the last action and the next cut.'},
 {id:'mix', defect:'volume', label:['음량 조정','Adjust audio level'], action:'Adjust the existing soundtrack in assembly.', risk:'Check clipping and the neighbouring clips.'},
 {id:'upscale', defect:'resolution', label:['업스케일','Upscale'], action:'Use the selected supported upscaler; retain the original take.', risk:'Upscaling cannot repair wrong identity or action.'},
 {id:'speech', defect:'voice', label:['음성 수정','Repair speech'], action:'Use edit-speech; assess whether dubbing or a new speaking clip is needed.', risk:'Replacing native speech can break lip sync. Do not dub automatically.'},
 {id:'regenerate', defect:'staging', label:['계획 수정 후 재생성','Revise the plan and regenerate'], action:'Fix the earliest wrong layer, then plan a separate attempt under existing authorization.', risk:'A new take can change faces and motion. Retain the previous candidate.'}
];
const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safePath = x => typeof x === 'string' && x && !/^[\s/\\]|[\x00-\x1f]|^[a-z][a-z0-9+.-]*:/i.test(x) && !x.includes('\\');
function displayStatus(job) {
 if (!job.providerId || !job.observedAt || !['submitting','submitted','submission_unknown'].includes(job.status)) return job.status;
 if (['pending','queued'].includes(job.providerStatus)) return 'queued';
 if (['processing','running'].includes(job.providerStatus)) return 'running';
 return job.status;
}
function changes(before, after) {
 if (!before) return [];
 return ['prompt','selection','settings','inputs','performance'].filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key]));
}
// A saved adapter can override the storyboard operation. Voice samples and motion
// guides accompany the primary input; they do not turn a picture into an edit.
function generationMode(selection, tool, args = {}, adapters, speakers = []) {
 const adapter=tool && adapters?.find(row=>row.tool===tool);
 const engine=adapter?.engine || selection?.engine;
 const operation=adapter?.operation || selection?.operation;
 if(args.sourceVideoPath || ['edit','extend','retake'].includes(operation) ||
    ['edit','extend'].includes(args.omniReferenceTaskType))return 'V2V';
 if(operation==='audio')return 'A2V';
 if(operation==='control') {
  if(/\.mp4$/i.test(args.referencePath))return 'V2V';
  if(/\.(png|jpe?g)$/i.test(args.referencePath))return 'I2V';
  return null;
 }
 if(args.firstFrameImagePath || args.lastFrameImagePath || ['image','keyframe'].includes(operation))return 'I2V';
 if(operation==='text')return 'T2V';
 if(operation!=='reference')return null;
 // Higgsfield's scene planner requires at least one picture, including scenes with motion and sound guides.
 if(engine==='google-flow' || engine==='higgsfield' || args.referenceImagePaths?.length || args.referenceImageUrls?.length)return 'I2V';
 if(args.referenceVideoPaths?.length || args.referenceVideoUrls?.length || args.referenceVideoTaskIds?.length)return 'V2V';
 if(engine==='seedance') {
  const audio=args.referenceAudioPaths || [];
  const voices=new Set(speakers.filter(s=>s.audioIndex).flatMap(s=>[s.reference?.path,s.submittedReference?.path]));
  if(audio.length)return audio.some(file=>!voices.has(file)) ? 'A2V' : 'T2V';
  return null;
 }
 return 'I2V';
}
function usesMsr(plan) {
 const {tool,args,selection}=plan;
 const model=args?.model || selection?.model;
 if(tool==='astra_genai_msr')return true;
 if(model!=='ltx-2.5-22b-distilled')return false;
 return tool==='astra_genai_scene' || tool==='astra_genai_img2video' && args?.references?.some(ref=>!ref.background);
}
function settingsMode(selection, shot, direction, cards = [shot]) {
 const {videoSlot}=require('./production-mode.js');
 const {framePlan,imageReferences}=require('./render-routing.js');
 const media={...videoSlot(shot)};
 if(selection.engine==='mlx' && selection.operation==='text' && !require('../../_shared/local-h3.js').isAnyLocalH3Model(selection.model)) {
  const frames=framePlan(shot);
  media.firstFrameImagePath=frames.start || media.firstFrameImagePath;
  media.lastFrameImagePath=frames.end || media.lastFrameImagePath;
 }
 if(selection.engine==='astra-genai' && selection.model==='minimax-h3')media.sourceVideoPath=direction?.sourceVideoPath;
 if(selection.engine==='seedance')Object.assign(media,require('../../_shared/video-selection.js').seedanceMedia(shot,cards));
 if(selection.operation==='reference') {
  const pictures=cards.flatMap(card=>[card.referenceImage, framePlan(card).start,
   ...(card.timeline?.images || []).map(image=>image.path)]);
  const references=imageReferences(shot).filter(ref=>['video','both'].includes(ref.use));
  media.referenceImagePaths=[...(media.referenceImagePaths || []), ...pictures.filter(Boolean), ...references.map(ref=>ref.path)];
 }
 return generationMode(selection,null,media);
}
function currentPlan(candidates, sceneNo, ids) {
 const matches=(candidates || []).filter(c=>{
  if(!c.prompt || c.stale!==false && !(c.stale===null && c.boardMatches===true))return false;
  if(sceneNo===undefined)return c.sceneNo===undefined && c.shotId===ids[0];
  return c.sceneNo===sceneNo && Array.isArray(c.shotIds) && c.shotIds.length===ids.length && c.shotIds.every((id,i)=>id===ids[i]);
 });
 return matches.filter(c=>c.selected).pop() || matches.filter(c=>c.stale===false).pop() || matches.pop();
}
function higgsfieldDelivery(plan, job) {
 const quote=plan.higgsfieldQuote, text=job?.result?.content?.find(item=>item.type==='text')?.text;
 if(!quote || !text || !job.providerId)return null;
 try {
  const output=JSON.parse(text), meta=output.meta;
  return output.success===true && output.providerId===job.providerId && meta?.quoteId===quote.id &&
   meta.workspaceId===quote.workspace_id && meta.quoteRef===quote.quote_ref && meta.credits===quote.credits &&
   meta.gatewayOrigin===quote.gateway_origin && /^[a-f0-9]{64}$/.test(meta.sha256) ? meta : null;
 }catch{return null;}
}
// An approved edit can use several original generations. Keep their ordered IDs and receipts
// together; a review clip or a later candidate by itself is not a selection.
function selectedPartVideos(units, records, pins, candidates, sourceFor, editMatches, inputsMatch) {
 const result={};
 for(const {no,part,ids,paired} of units) {
  const key=part ? no+'-'+part : String(no), pin=pins[key];
  const row=result[key]={shotIds:ids,status:'unselected',sources:[]};
  // A camera pair has no planned edit point. Require the editor's observation on this file.
  if(paired && (!pin || !Number.isInteger(pin.cutFrame) || pin.cutFrame<=0 || !(pin.cutFrame<(pin.pairFrames ?? paired.frames))))continue;
  const sameShots=shots=>Array.isArray(shots)&&shots.length===ids.length&&shots.every((id,i)=>id===ids[i]);
  const edits=(records?.[String(no)+(part || '')] || []).filter(t=>pin?.selectionKind!=='user' && t.finalEdit && sameShots(t.shots) &&
    (!pin || t.finalEdit.basedOnPlanId===pin.planId));
  if(edits.length) {
   row.status='unverified';
   if(edits.length!==1)continue;
   const {clip,finalEdit}=edits[0];
   if(!editMatches(clip,finalEdit.sha256) || !Array.isArray(finalEdit.sources) || !finalEdit.sources.length)continue;
   const sources=finalEdit.sources.map(sourceFor);
   if(sources.some(source=>!source))continue;
   Object.assign(row,{status:'selected',clip,sha256:finalEdit.sha256,sources});
   row.selection='edit';
  } else {
   const eligible=candidates.filter(c=>!c.historicalScene && c.sceneNo===no && c.part===part && sameShots(c.shotIds) &&
     c.status==='completed' && c.clip && c.mediaSha256 && !c.dialogueChecks?.some(check=>check.insertions||check.deletions||check.substitutions));
   let take;
   if(pin) {
    row.status='unverified';
    take=eligible.find(c=>c.pinned && sameShots(pin.shotIds) && c.planId===pin.planId && c.requestId===pin.requestId &&
      (!pin.generationId || pin.generationId===c.providerId));
   } else {
    const finished=eligible.filter(c=>c.boardMatches===true && c.stale!==true && c.purpose!=='draft')
      .sort((a,b)=>(a.finishedAt || a.updatedAt || a.createdAt).localeCompare(b.finishedAt || b.updatedAt || b.createdAt));
    take=finished.findLast(c=>c.purpose==='final' && inputsMatch(c)) || finished.findLast(inputsMatch);
   }
   if(!take)continue;
   const source={clip:take.clip,sha256:take.mediaSha256,generationId:take.providerId || take.planId,planId:take.planId,requestId:take.requestId};
   const staged=sourceFor(source);
   Object.assign(row,{status:'selected',selection:pin?'user':'automatic',clip:take.clip,sha256:take.mediaSha256,planId:take.planId,sources:[staged || source]});
  }
 }
 return result;
}
// Scenes can outlive several shot lists. File history is for playback only; it never pins a take.
function sceneTakeCatalog(dir, board, units, report, local) {
 const fs=require('node:fs'),path=require('node:path');
 const doc=board.SB_DOC || {}, catalog={};
 const rejected=new Set(report.candidates.map(c=>c.rejectedClip).filter(Boolean));
 const outdated=new Set(report.candidates.filter(c=>c.stale===true).map(c=>c.clip));
 for(const c of report.candidates)if(c.boardMatches===true && c.stale!==true)outdated.delete(c.clip);
 const statCache=new Map(),upscaleCache=new Map();
 function upscales(clip) {
  if(upscaleCache.has(clip))return upscaleCache.get(clip);
  const variants=[];
  let next=clip;
  for(const level of [1,2]) {
   next=next.replace(/\.mp4$/i,'.level'+level+'.mp4');
   if(next===clip || !local(next))break;
   try {
    const {isFinishedTake}=require('../../produce/references/scene-takes.js');
    if(!isFinishedTake(fs.realpathSync(path.resolve(dir,clip)),fs.realpathSync(path.resolve(dir,next))))break;
    variants.push(next);
   } catch { break; } // A missing or incomplete receipt leaves the source available.
  }
  upscaleCache.set(clip,variants);
  return variants;
 }
 for(const unit of units) {
  const {no,part,ids}=unit, key=part ? no+'-'+part : String(no);
  const sceneUnits=units.filter(u=>u.no===no), first=sceneUnits[0]===unit;
  function previousUnit(letter,shots) {
   const original=sceneUnits.find(u=>u.part===letter);
   if(!Array.isArray(shots) || !shots.length)return original || sceneUnits[0];
   const overlaps=sceneUnits.filter(u=>u.ids.some(id=>shots.includes(id)));
   return overlaps.includes(original) ? original : overlaps[0] || sceneUnits[0];
  }
  const files=new Map();
  function add(file,{label,at,scope='take',selected=false,verified=false,previous=false}={}) {
   const clip=verified ? file : local(file);
   if(!clip || rejected.has(clip) || !/\.(?:mp4|mov|webm|m4v|ogv)$/i.test(clip))return;
   if(!selected && scope==='take' && outdated.has(clip))scope='previous';
   if(!statCache.has(clip)) {
    const stat=fs.statSync(path.resolve(dir,clip));
    statCache.set(clip,stat.isFile() && stat.size>0 ? stat.mtimeMs : 0);
   }
   if(!statCache.get(clip))return;
   const old=files.get(clip);
   if(old && (old.scope==='take' && scope!=='take' || ['source','native'].includes(scope)))return;
   files.set(clip,{clip,label:label || old?.label || '',scope,...(previous?{previous:true}:{}),
    at:Date.parse(at) || old?.at || statCache.get(clip),selected:selected || old?.selected || false});
  }
  for(const c of report.candidates) {
   if(!c.clip)continue;
   let scope='take';
   if(c.sceneNo===undefined) {
    if(!ids.includes(c.shotId))continue;
    if(ids.length>1)scope='shot';
   } else {
    if(c.sceneNo!==no)continue;
    if(c.historicalScene) {
     if(c.submittedPart ? previousUnit(c.submittedPart,c.shotIds)!==unit : !first)continue;
     scope=c.submittedPart ? 'previous' : 'scene';
    } else if(c.part!==part)continue;
   }
   const at=c.finishedAt || c.startedAt || c.createdAt;
   add(c.clip,{at,scope});
   if(c.nativeClip && c.nativeClip!==c.clip)add(c.nativeClip,{at,scope:'native'});
  }
  for(const [owner,entries] of Object.entries(doc.sceneTakeHistory || {})) {
   const [number,letter]=owner.split('-');
   if(number!==String(no) || !Array.isArray(entries))continue;
   for(const entry of entries) {
    if(letter ? previousUnit(letter,entry?.shots)!==unit : !first)continue;
    const scope=part && !letter?'scene':'previous';
    if(typeof entry==='string')add(entry,{scope});
    else if(entry)add(entry.clip,{label:entry.label,at:entry.createdAt,scope:entry.native && scope!=='scene'?'native':scope});
   }
  }
  if(first) {
   const stored=doc.scenePlayback?.[no];
   // A shot edit belongs to the scene gallery, never to its first shot's history.
   if(stored?.sourceSha256===undefined) {
    const members=sceneUnits.flatMap(u=>u.ids);
    const current=scenePlayback(report,stored,no,members);
    if(current)add(current,{scope:part?'scene':'take'});
    if(stored?.path && stored.path!==current)add(stored.path,{scope:part?'scene':'previous'});
   }
   for(const [label,file] of doc.sceneReviewClips?.[no] || [])add(file,{label,scope:part?'scene':'take'});
  }
  for(const [owner,records] of Object.entries(doc.partReviewTakes || {})) {
   if(!Array.isArray(records))continue;
   const match=/^(\d+)(.*)$/.exec(owner);
   if(!match || Number(match[1])!==no)continue;
   for(const rec of records) {
    if(!rec || (match[2] ? previousUnit(match[2],rec.shots)!==unit : !first))continue;
    const current=JSON.stringify(rec.shots)===JSON.stringify(ids);
    add(rec.clip,{label:rec.label,at:rec.createdAt,scope:part && !match[2]?'scene':current?'take':'previous'});
   }
  }
  for(const id of ids) {
   const review=doc.shotReviewClips?.[id];
   if(Array.isArray(review))add(review[1],{label:review[0],scope:'shot'});
   const shot=board.SCENES.find(s=>s.id===id);
   add(shot?.visual?.video?.clip || shot?.visual?.clip,{scope:ids.length===1?'take':'shot'});
   for(const cut of shot?.productionPlan?.cuts || [])add(cut?.path,{scope:'shot'});
  }
  const selection=report.selectedPartVideos[key];
  if(selection?.status==='selected') {
   for(const source of selection.sources)add(source.clip,{scope:'source'});
   add(selection.clip,{selected:true});
  }
  for(const take of [...files.values()]) {
   for(const variant of upscales(take.clip))add(variant,{
    scope:take.scope==='take' || take.scope==='previous'?'upscale':'sourceUpscale',previous:take.scope==='previous'});
  }
  if(selection?.status==='selected') {
   const {conformed,localFinishes}=require('./scene-delivery.js');
   const finishes=localFinishes(dir,path.resolve(dir,selection.clip),selection.sha256);
   for(const variant of upscales(selection.clip)) {
    const {finishedTakeReceipt}=require('../../produce/references/scene-takes.js');
    const receipt=finishedTakeReceipt(fs.realpathSync(path.resolve(dir,selection.clip)),fs.realpathSync(path.resolve(dir,variant)));
    if(receipt?.expected)finishes.push({clip:variant,level:receipt.h3Stage,sha256:receipt.sha256,width:receipt.expected.width,height:receipt.expected.height});
   }
   for(const level of [2,1]) {
    const delivery=conformed(dir,selection,level);
    if(delivery)finishes.push(delivery);
   }
   for(const delivery of finishes)add(delivery.clip,{scope:'upscale',verified:true});
   const best=finishes.sort((a,b)=>b.width*b.height-a.width*a.height || a.clip.localeCompare(b.clip))[0];
   if(best)selection.delivery=best;
   const chosen=best?.clip || selection.clip;
   for(const take of files.values()) {
    take.selected=take.clip===chosen;
    if(take.selected)take.selection=selection.selection;
   }
  }
  catalog[key]={shotIds:ids,takes:[...files.values()].sort((a,b)=>b.at-a.at || a.clip.localeCompare(b.clip))};
 }
 return catalog;
}
function read(directory, board, {verifyInputs=true} = {}) {
 const fs=require('node:fs'),path=require('node:path'),{fileDigest,sameLines}=require('../../produce/references/scene-takes.js'),{orderedSpeech}=require('./scene-direction.js');
 const dir=path.resolve(directory),episode=path.dirname(dir),store=path.join(episode,'.work/video-routing');
 const warnings=[];
 const json=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch(error){if(error.code!=='ENOENT')warnings.push('Unreadable production record: '+path.basename(file));return null;}};
 const state=json(path.join(store,'state.json')) || {jobs:{}};
 const jobs=obj(state.jobs);
 const sources=[{root:episode,store,jobs}];
 // A production copy can have a pending full scene or an older completed take.
 // Keep those records read-only. New jobs and recovery still belong to their original store.
 const archives=json(path.join(store,'archives.json'));
 for(const relative of Array.isArray(archives)?new Set(archives):[]) {
  if(typeof relative!=='string'||!relative.startsWith('.work/')||relative.split('/').some(part=>!part||part==='.'||part==='..')||relative.includes('\\'))continue;
  const root=path.join(episode,relative),archive=path.join(root,'.work/video-routing');
  if(!fs.existsSync(archive))continue;
  const within=path.relative(fs.realpathSync(episode),fs.realpathSync(archive));
  if(!within.startsWith('.work'+path.sep))continue;
  sources.push({root,store:archive,jobs:obj(json(path.join(archive,'state.json'))?.jobs)});
 }
 const win=board || (fs.existsSync(path.join(dir,'scenes.js'))?require('../../autoproduce/references/cost-preview.js').readScenes(path.join(dir,'scenes.js')):{});
 const shots=win.SCENES || [], contexts=new Map(), hashes=new Map();
 const grouped=new Map();
 for(const shot of shots) if(Number.isInteger(shot.scene) && shot.id) {
  if(!grouped.has(shot.scene))grouped.set(shot.scene,[]);
  grouped.get(shot.scene).push(shot.id);
 }
 // One take per generation unit: a part of a scene generated in parts, or a shot of a shot-video board. Its ordered shot IDs name the unit.
 const {sceneUnits,takeKey,movedPins}=require('./scene-parts.js');
 const takeUnits=[...grouped].flatMap(([no,ids])=>{
  let units=[];
  try{units=sceneUnits(win,win.STRUCTURE?.scenes?.find(scene=>scene.no===no),ids.map(id=>({id})),state.shotGroups?.[no]);}catch(error){
   if(state.shotGroups?.[no]) warnings.push(error.message);
  }
  return units.length?units.map(unit=>({no,part:unit.key,ids:unit.shotIds,...(unit.basis?{paired:unit}:{})})):[{no,ids}];
 });
 const sceneNumbers=new Map(takeUnits.map(({no,ids})=>[JSON.stringify(ids),no]));
 const sceneParts_=new Map(takeUnits.filter(unit=>unit.part).map(({part,ids})=>[JSON.stringify(ids),part]));
 const approvedPlans=obj(json(path.join(store,'approvals.json'))?.plans),sceneApprovals={};
 const realPath=p=>(fs.realpathSync.native||fs.realpathSync)(p);
 const local=(file,root=episode)=>{
  if(typeof file!=='string'||!file||/^[a-z][a-z0-9+.-]*:/i.test(file))return null;
  const absolute=path.resolve(dir,file);
  if(!fs.existsSync(absolute))return null;
  const realRoot=realPath(root), realDir=realPath(dir), realFile=realPath(absolute);
  const within=path.relative(realRoot,realFile), relative=path.relative(realDir,realFile).split(path.sep).join('/');
  // Only episode output files are published as playable candidates. Reference paths are display text.
  return within==='..'||within.startsWith('..'+path.sep)||path.isAbsolute(within)||!safePath(relative)?null:relative;
 };
 const adapters=require('../../_shared/video-catalog.json').adapters;
 const faceOf=id=>{
  try{return require('../../channel/references/character-panels.js').sheetPanels(dir,[id],new Map([[id,['face']]])).get(id).face;}catch{return undefined;}
 };
 const current=(shotId,sceneNo,part)=>{
  const id=JSON.stringify([shotId,sceneNo,part]);
  if(!contexts.has(id)) {
   try {
    const context=require('../../_shared/video-selection.js').readVideoContext(episode,shotId,sceneNo,false,part,undefined,true);
    contexts.set(id,{revision:context.revision,mode:settingsMode(context.selection,context.shot,context.sceneDirection,context.sceneMembers),
     // The card shows the face. The sheet belongs to the video call and may not be rendered yet.
     selection:context.selection,references:(context.sceneMembers||[]).flatMap(member=>member.visual?.references||[]).filter(ref=>ref.use!=='image' &&
       !(ref.scope==='scene' && ref.character && /-(sheet|back)$/.test(ref.id) &&
         context.sceneMembers.some(card=>card.visual?.references?.some(face=>face.character===ref.character && face.id?.endsWith('-face') && face.use!=='image'))))
      .map(({id,path,role,character})=>({id,path:/-sheet$/.test(id) && character ? faceOf(character) ?? path : path,role,...(character?{character}:{})}))});
   }catch(refusal){
    // The primary input can be known before the scene is ready for generation.
    const shot=shots.find(card=>card.id===shotId);
    try {
     const route=require('../../_shared/video-selection.js').speechRenderSelection(win,shot,episode);
     contexts.set(id,route ? {mode:settingsMode(route.selection,shot,route.owner?.videoDirection,route.cards),selection:route.selection,issue:refusal.message} : null);
    }catch{contexts.set(id,null);}
   }
  }
  return contexts.get(id);
 };
 const hash=file=>{
  if(!hashes.has(file)) {try{hashes.set(file,fileDigest(file));}catch{hashes.set(file,null);}}
  return hashes.get(file);
 };
 const submittedRequest=(receipt,output,root=episode)=>{
  const request=receipt?.requestPath && local(receipt.requestPath,root);
  if(!request || !request.endsWith('.generation.json') ||
     !path.basename(request).startsWith(path.basename(output)+'.') ||
     fs.realpathSync.native(path.dirname(path.resolve(dir,request)))!==fs.realpathSync.native(path.dirname(output)))return;
  return json(path.resolve(dir,request));
 };
 const submittedText=body=>{
  const prompt=['video2video','text2video','image2video','reference2video'].includes(body?.mode) ? body.input?.text : body?.input?.prompt;
  if(typeof prompt==='string')return prompt;
 };
 const blockedDir=path.join(store,'blocked');
 const blocked=fs.existsSync(blockedDir)?fs.readdirSync(blockedDir).filter(f=>f.endsWith('.json')).map(f=>json(path.join(blockedDir,f))).filter(Boolean):[];
 let picturesOf;
 /** A revised picture is a new file, so the submitted one still matches its own hash. Compare it with what the shots call for now. */
 const otherPictures=(plan,no,part)=>{
  try {
   // Inside the ESM server bundle, require is anchored at server/dist.
   const resolver=typeof __dirname==='string'?'../../../server/dist/flow-inputs.bundle.cjs':'./flow-inputs.bundle.cjs';
   picturesOf??=require(resolver).takePictures(episode,win);
   const all=picturesOf(no,part,plan.shotIds||[plan.shotId]), now=new Set(all.map(p=>p.sha256));
   // People and embedded sheets are sent outside imageBindings, so compare every file the request was made from except its voices.
   const voices=new Set((plan.voiceContinuity?.speakers||[]).map(s=>s.reference?.sha256));
   const made=new Set(Object.values(obj(plan.inputs)).filter(sha256=>!voices.has(sha256)));
   if(all.some(p=>!made.has(p.sha256)) || [...made].some(sha256=>!now.has(sha256)))return true;
   // The same files can trade places. A guide sent as the end frame is the one role a request changes.
   const sent=(plan.imageBindings||[]).map(b=>({role:b.role==='end'&&plan.flow?.endFrame===plan.inputs?.[b.path]&&!all.some(p=>p.role==='end')?'guide':b.role,sha256:plan.inputs?.[b.path]}));
   const has=(list,p)=>list.some(q=>q.role===p.role&&q.sha256===p.sha256), bound=new Set(sent.map(p=>p.sha256));
   const order=list=>[...new Set(list.filter(p=>bound.has(p.sha256)&&['start','guide','end'].includes(p.role)).map(p=>p.sha256))].join();
   return sent.some(p=>!has(all,p)) || all.some(p=>['start','end'].includes(p.role)&&!has(sent,p)) || order(all)!==order(sent);
  } catch(error) { warnings.push('Flow pictures unresolved for '+plan.requestId+': '+error.message); return true; }
 };
 const pinnedTakes=movedPins(obj(state.selectedTakes),takeUnits);
 const candidates=[],archivedJobs=new Map(),planStores=new Map(),plansById=new Map();
 const livePlanIds=new Set(Object.values(jobs).map(job=>job.planId));
 const records=sources.flatMap(source=>{
  const plans=path.join(source.store,'plans');
  return fs.existsSync(plans)?fs.readdirSync(plans).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).map(file=>({source,file,record:path.join(plans,file)})):[];
 });
 for(const {source,file,record} of records) {
  const plan=json(record);
  if(!plan)continue;
  if(plan.id!==file.slice(0,-5) || path.resolve(plan.episode || '.').normalize()!==source.root.normalize()) {warnings.push('Invalid production plan: '+file);continue;}
  const job=source.jobs[plan.requestId]?.planId===plan.id?source.jobs[plan.requestId]:null;
  if(source.root!==episode) {
   const sameScene=Array.isArray(plan.shotIds)&&sceneNumbers.get(JSON.stringify(plan.shotIds))===plan.sceneNo&&Number.isInteger(plan.sceneNo);
   if(!job||(!sameScene&&job.status!=='completed')||livePlanIds.has(plan.id)||archivedJobs.has(plan.id))continue;
   archivedJobs.set(plan.id,job);
  }
  planStores.set(plan.id,source.store);
  plansById.set(plan.id,plan);
  const args=obj(plan.args),shot=shots.find(s=>s.id===plan.shotId),video=obj(shot?.visual?.video);
  const output=typeof args.outputPath==='string' && typeof args.filename==='string'?path.resolve(args.outputPath,args.filename):null;
  const higgsfield=plan.tool==='higgsfield_scene', delivery=higgsfield && higgsfieldDelivery(plan,job);
  const candidateClip=(job?.status==='completed'||delivery)&&output?local(output):null;
  const flow=plan.tool==='google_flow_video';
  const localH3=require('../../_shared/local-h3.js');
  const isLocalH3=localH3.localH3Tool(plan.tool);
  const fasth3Receipt=isLocalH3 ? json(path.join(source.root,'.work/fasth3',plan.id,'delivery.json')) : null;
  const proof=flow && candidateClip && local(output+'.flow.json') ? json(output+'.flow.json') : null;
  const flowDirections=plan.flow?.voiceDirections;
  const badFlowSpeech=flow && plan.authoredTurns?.length && (!proof || !flowDirections?.length ||
    JSON.stringify(proof.voiceDirections)!==JSON.stringify(flowDirections) ||
    JSON.stringify(proof.voiceLinks)!==JSON.stringify(plan.flow?.voiceLinks) ||
    !flowDirections.every(d=>plan.voiceContinuity?.speakers?.some(s=>s.speaker===d.speaker &&
      s.reference?.sha256===d.sampleSha256 && plan.inputs?.[s.reference.path]===d.sampleSha256)) ||
    proof.promptSha256!==plan.flow.promptSha256 || typeof args.prompt!=='string' ||
    proof.promptSha256!==require('node:crypto').createHash('sha256').update(args.prompt).digest('hex'));
  const badFlow=flow && (badFlowSpeech || !proof || proof.origin!=='https://flow.google.com' || proof.origin!==plan.flow?.origin ||
   proof.project!==plan.flow.project || proof.resultId!==job?.providerId || proof.resultId!==plan.flow.resultId ||
   proof.planId!==plan.id || proof.requestId!==plan.requestId || proof.approval!==plan.flow.approval ||
   proof.readback!==plan.flow.readback || proof.credits!==plan.flow.credits || proof.sha256!==plan.flow.sha256 ||
   proof.sha256!==hash(output) || proof.sha256!==job?.result?.sha256);
  const rejectedClip=candidateClip && (badFlow || higgsfield && (!delivery || delivery.sha256!==hash(output))) ? candidateClip : null;
  const clip=job?.status==='completed' && !rejectedClip ? candidateClip : null;
  const receipt=flow ? (badFlow ? null : proof) : higgsfield ? delivery : isLocalH3 ? fasth3Receipt : output&&local(output+'.astra-genai.json')?json(output+'.astra-genai.json'):null;
  let endpoint=null;
  const baseUrl=flow ? receipt?.origin : higgsfield ? plan.higgsfieldQuote?.gateway_origin : isLocalH3 ? plan.mlxDeployment?.endpoint : receipt?.baseUrl;
  if(baseUrl) {try{const u=new URL(baseUrl);if(['http:','https:'].includes(u.protocol))endpoint=u.origin;}catch{/* Unusable endpoint is not evidence. */}}
  const settings=Object.fromEntries(['durationSeconds','duration','numFrames','frameRate','resolution','width','height','steps','turbo','generateAudio'].filter(k=>args[k]!==undefined).map(k=>[k,args[k]]));
  const inputs=Object.entries(obj(plan.inputs)).map(([file,sha256])=>({path:path.relative(dir,file).split(path.sep).join('/'),sha256,changed:verifyInputs||flow?hash(file)!==sha256:null}));
  // A scene number can move after a split. Its ordered shot IDs identify the same take.
  const bound=plan.sceneNo && sceneNumbers.size>0 && Array.isArray(plan.shotIds);
  const sceneNo=bound?sceneNumbers.get(JSON.stringify(plan.shotIds)):plan.sceneNo;
  const part=bound?sceneParts_.get(JSON.stringify(plan.shotIds)):plan.part;
  const key=sceneNo&&takeKey(sceneNo,part);
  const historicalScene=Boolean(bound && sceneNo===undefined);
  const approval=source.root===episode && approvedPlans[plan.id];
  if(sceneNo && approval && (!sceneApprovals[key] || approval.at>=sceneApprovals[key].at))
   sceneApprovals[key]={planId:plan.id,requestId:plan.requestId,at:approval.at};
  const revision=historicalScene?null:flow?hash(path.join(dir,'scenes.js')):current(plan.shotId,sceneNo,part)?.revision ?? null;
  const boardMatches=historicalScene?false:revision===null?null:revision===plan.contextRevision;
  const stale=boardMatches===false||inputs.some(i=>i.changed===true)?true:boardMatches===null||inputs.some(i=>i.changed===null)?null:false;
  const attached=typeof video.clip==='string'?video.clip:typeof shot?.visual?.clip==='string'?shot.visual.clip:null;
  const attachedToCards=Boolean(clip&&attached&&path.resolve(dir,attached)===path.resolve(dir,clip)&&
   (!plan.sceneNo || plan.shotIds.every(id=>{
    const member=shots.find(s=>s.id===id), file=member?.visual?.video?.clip || member?.visual?.clip;
    return typeof file==='string' && path.resolve(dir,file)===path.resolve(dir,clip);
   })));
  const pin=pinnedTakes[key];
  const mediaSha256=clip && hash(output);
  // Another shot's edit does not touch this take. A changed input or a changed line of its own shot does.
  const otherLines=flow && !historicalScene && (plan.shotIds||[plan.shotId]).some(id=>{
   const card=shots.find(s=>s.id===id), turns=(plan.authoredTurns||[]).filter(t=>t.shotId===id);
   return !card || !sameLines(turns,orderedSpeech(card).filter(line=>line.tts?.trim()));
  });
  const otherPicture=flow && !historicalScene && otherPictures(plan,sceneNo ?? shots.find(s=>s.id===plan.shotId)?.scene,part);
  const receiptMismatch=Boolean(badFlow || flow && (historicalScene || otherLines || otherPicture || inputs.some(i=>i.changed!==false)) || receipt?.sha256 && mediaSha256 && receipt.sha256!==mediaSha256 ||
    receipt?.jobId && job?.providerId && receipt.jobId!==job.providerId);
  const pinned=Boolean(!receiptMismatch && pin && !historicalScene && pin.sceneNo===sceneNo && (pin.part||undefined)===part && pin.planId===plan.id && pin.requestId===plan.requestId &&
    pin.clip===clip && mediaSha256 && pin.sha256===mediaSha256 && JSON.stringify(pin.shotIds)===JSON.stringify(plan.shotIds));
  // A reused output filename can have receipts from several takes. Read only the
  // adjacent request identified by this completed job and matching media.
  let submitted;
  if(clip && !receiptMismatch && receipt?.jobId && job?.providerId===receipt.jobId && receipt.sha256===mediaSha256)
   submitted=submittedRequest(receipt,output,source.root);
  // Omni's hosted job receipt binds the returned bytes to the interaction and the approved prompt.
  let omniSpeech=false;
  if (clip && job?.providerId && plan.selection?.engine==='gemini-omni' && args.generateAudio &&
      plan.voiceContinuity?.strategy==='model_generated' && plan.authoredTurns?.length && typeof args.prompt==='string') {
    let result;
    try { result=JSON.parse(job.result?.content?.[0]?.text); } catch { /* No verifiable hosted receipt. */ }
    omniSpeech=Boolean(result?.success && result.providerId===job.providerId && result.videoPath===output &&
      result.meta?.model===args.model && result.meta.sha256===mediaSha256 &&
      result.meta.promptSha256===require('node:crypto').createHash('sha256').update(args.prompt).digest('hex'));
  }
  let hostedNativeSpeech=false;
  const nativeHostedAllowed =
    (higgsfield && delivery?.model==='muse_video_2_0' && args.model===delivery.model && args.generateAudio) ||
    (plan.selection?.engine==='muse' && ['muse_reference','muse_extend'].includes(plan.tool)) ||
    (plan.selection?.engine==='wan' && plan.tool==='wan_reference') ||
    (plan.selection?.engine==='kling' && plan.tool==='kling_reference' && (plan.selection?.model ?? 'kling-4.0')==='kling-4.0');
  if (clip && job?.providerId && nativeHostedAllowed && plan.authoredTurns?.length) {
    let result;
    try { result=JSON.parse(job.result?.content?.[0]?.text); } catch { /* No verifiable hosted receipt. */ }
    const crypto=require('node:crypto');
    const metaSha=result?.meta?.outputSha256 ?? result?.meta?.sha256;
    const expectedPromptSha=typeof args.prompt==='string' ? crypto.createHash('sha256').update(args.prompt).digest('hex') : undefined;
    const expectedMultiSha=Array.isArray(args.multiPrompt) ? crypto.createHash('sha256').update(JSON.stringify(args.multiPrompt)).digest('hex') : undefined;
    const promptOk=(Boolean(expectedPromptSha) && result?.meta?.promptSha256===expectedPromptSha)
      || (Boolean(expectedMultiSha) && result?.meta?.multiPromptSha256===expectedMultiSha);
    hostedNativeSpeech=Boolean(result?.success && result.providerId===job.providerId && result.videoPath===output &&
      metaSha===mediaSha256 && promptOk);
  }
  const flowSpeech=flow && clip && !receiptMismatch && args.generateAudio && plan.authoredTurns?.length;
  const expectedLocalPromptSha=isLocalH3 && typeof args.prompt==='string' ? require('node:crypto').createHash('sha256').update(args.prompt).digest('hex') : undefined;
  const localNativeSpeech=Boolean(clip && !receiptMismatch && isLocalH3 && localH3.localH3Speaks(plan.tool, args.model) &&
    fasth3Receipt && fasth3Receipt.planId===plan.id && fasth3Receipt.requestId===plan.requestId &&
    fasth3Receipt.sha256===mediaSha256 && typeof fasth3Receipt.nativePath==='string' &&
    hash(fasth3Receipt.nativePath)===fasth3Receipt.nativeSha256 &&
    (!fasth3Receipt.promptSha256 || fasth3Receipt.promptSha256===expectedLocalPromptSha));
  const submittedPrompt=omniSpeech || hostedNativeSpeech || flowSpeech || localNativeSpeech ? (typeof args.prompt==='string' ? args.prompt : JSON.stringify(args.multiPrompt ?? '')) : submittedText(submitted);
  const selected=!receiptMismatch && (pin ? pinned : attachedToCards);
  const dialogue=require('../../_shared/voice-transcript.js').plannedDialogue(plan,boardMatches ? shot : undefined);
  // The selected file, provider job and submitted request must all agree before
  // assembly can use these lines in place of per-line recordings.
  const nativeSceneSpeech=omniSpeech || hostedNativeSpeech || flowSpeech || localNativeSpeech ||
    ['astra_genai_scene','astra_genai_reference'].includes(plan.tool) && args.model==='minimax-h3' &&
    receipt?.model===args.model && submitted?.model===args.model && submitted.mode===receipt.operation &&
    receipt.baseUrl==='https://genai.astravision.co.kr' && receipt.status==='completed' &&
    receipt.videoPath && local(receipt.videoPath,source.root)===clip && submittedPrompt &&
    (receipt.operation==='scene' && submittedPrompt===args.prompt ||
      receipt.operation==='extend' && submittedPrompt===args.prompt ||
      receipt.operation==='video2video' && submittedPrompt===plan.sceneRequest?.prompt ||
      receipt.operation==='reference2video' && submittedPrompt===args.prompt);
  const legacyVoices=args.model==='minimax-h3' && plan.tool==='astra_genai_scene' ? (args.cast||[]).filter(c=>c.voicePath).map((c,i)=>({speaker:c.id,audioIndex:i+1,
    reference:dialogue.find(l=>l.speaker===c.id)?.voice || {path:c.voicePath,sha256:plan.inputs?.[c.voicePath]}})) : [];
  const speakers=(plan.voiceContinuity?.speakers || legacyVoices).map(s=>{
    const ref=s.reference;
    const source=ref?.path && path.resolve(dir,ref.path);
    const preview=[s.submittedReference,ref,s.reviewReference].find(r=>r?.path && r.sha256 && hash(path.resolve(dir,r.path))===r.sha256);
    return {speaker:s.speaker,audioIndex:s.audioIndex,imageIndices:s.imageIndices,screenBinding:s.screenBinding,
      voiceRevision:s.voiceRevision || ref?.sha256,reference:source?{path:path.relative(dir,source).split(path.sep).join('/'),sha256:ref.sha256}:null,
      sample:preview ? path.relative(dir,path.resolve(dir,preview.path)).split(path.sep).join('/') : null};
  });
  const check=clip ? json(path.join(source.store,'voice-checks',plan.id+'.json')) : null;
  const voiceCheck=check && check.planId===plan.id && check.requestId===plan.requestId && check.delivered?.sha256===mediaSha256 ? check : null;
  const dialogueChecks=(job?.dialogueChecks||[]).filter(check=>check.mediaSha256===mediaSha256);
  const track=args.audioPath;
  const suppliedTrack=plan.voiceContinuity?.strategy==='supplied_audio' && typeof track==='string' &&
    plan.inputs?.[track] && hash(track)===plan.inputs[track] ? path.relative(dir,track).split(path.sep).join('/') : null;
  candidates.push({...(plan.sceneNo ? {sceneNo:sceneNo ?? plan.sceneNo,...(part?{part}:{}),shotIds:plan.shotIds,
    ...(sceneNo!==plan.sceneNo?{submittedSceneNo:plan.sceneNo}:{}),...(historicalScene?{historicalScene:true,submittedPart:plan.part}:{})} : {}),boardMatches,...(otherLines?{otherLines}:{}),...(otherPicture?{otherPicture}:{}),planId:plan.id,requestId:plan.requestId,shotId:plan.shotId,purpose:plan.purpose||'unspecified',basedOnRequestId:plan.basedOnRequestId||null,changeNote:plan.changeNote||'',
   ...(plan.sceneRequest?.frameCount ? {frameCount:plan.sceneRequest.frameCount} : {}),
   createdAt:fs.statSync(record).mtime.toISOString(),startedAt:job?.startedAt||null,updatedAt:job?.updatedAt||null,finishedAt:job?.finishedAt||null,
   status:job?.status||'planned',providerStatus:job?.providerStatus||null,observedAt:job?.observedAt||null,providerId:job?.providerId||receipt?.jobId||null,endpoint,
   selection:plan.selection,generationMode:generationMode(plan.selection,plan.tool,args,adapters,plan.voiceContinuity?.speakers),...(usesMsr(plan)?{msrConditioning:true}:{}),settings,...(submittedPrompt?{submittedPrompt}:{}),prompt:typeof args.prompt==='string'?args.prompt:'',sourcePrompt:plan.sourcePrompt||'',currentPrompt:video.prompt||'',
   inputs,imageBindings:(plan.imageBindings||[]).map(b=>({id:b.id,path:path.relative(dir,b.path).split(path.sep).join('/'),role:b.role,purpose:b.purpose,preserve:b.preserve,avoid:b.avoid,submitted:b.submitted})),
   characterBindings:job?.characterBindings||plan.characterBindings,
   directionBindings:plan.directionBindings||[],voiceContinuity:speakers.length ? {strategy:plan.voiceContinuity?.strategy||'reference_voice',speakers,warnings:plan.voiceContinuity?.warnings||[]} : null,
   ...(typeof plan.h3BackgroundMusic === 'boolean' ? {h3BackgroundMusic:plan.h3BackgroundMusic} : {}),
   ...(dialogueChecks.length?{dialogueChecks}:{}),
   dialogue:dialogue.map(({shotId,lineId,speaker,text})=>({shotId,lineId,speaker,text})),voiceCheck,suppliedTrack,mediaSha256:receiptMismatch?null:mediaSha256,pinned,
   ...(nativeSceneSpeech && dialogue.length ? {nativeSceneDialogue:dialogue.map(({shotId,lineId,speaker,delivery,voiceoverKind,text,speechRevision})=>
     ({shotId,lineId,speaker,delivery,voiceoverKind,text,speechRevision}))} : {}),
   nativeSpeechShotIds:[...new Set(dialogue.filter(l=>args.model==='minimax-h3' && plan.tool==='astra_genai_scene'
     ? legacyVoices.some(v=>v.speaker===l.speaker) : omniSpeech || hostedNativeSpeech || flowSpeech || (localNativeSpeech && (Boolean(plan.authoredTurns?.length) || l.delivery!=='voiceover')) || !flow && l.delivery!=='voiceover' && ['reference_voice','model_generated'].includes(plan.voiceContinuity?.strategy)).map(l=>l.shotId))],
   ...(plan.viewingIntent ? {viewingIntent:{...plan.viewingIntent,shots:plan.viewingIntent.shots.map(row=>{
     const shot=plan.sceneRequest?.shots?.find(shot=>shot.shotId===row.shotId);
     return {...row,...(shot?.transitionCue?{transitionCue:shot.transitionCue}:{}),
       ...(shot?.closingState?{closingState:shot.closingState}:{}),...(shot?.sound?{sound:shot.sound}:{})};
   })}} : {}),
   performance:plan.performance||null,warnings:plan.directionWarnings||[],stale,clip,selected,...(rejectedClip?{rejectedClip}:{}),nativeClip:local(receipt?.nativePath),
   cost:{reservedUsd:job?.reserveUsd??plan.quote?.reserveUsd,settledUsd:job?.settledUsd??null,basis:plan.quote?.basis||'unknown',
    ...(flow?{credits:plan.flow?.credits}:{}),...(plan.higgsfieldQuote?{workspaceId:plan.higgsfieldQuote.workspace_id,credits:plan.higgsfieldQuote.credits}:{})},
   review:selected&&!plan.sceneNo&&video.speechBinding?.quality?.review==='pass'?
    verifyInputs?(video.speechBinding.videoSha256===hash(output)?'pass':'not_reviewed'):'unverified':'not_reviewed',
   recovery:job&&(rejectedClip||!['completed','failed'].includes(job.status))?{tool:'video_status',episode:source.root,requestId:plan.requestId,action:higgsfield||/^astra_genai_/.test(plan.tool)||isLocalH3?'refresh':'read'}:null});
 }
 candidates.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.planId.localeCompare(b.planId));
 for(const candidate of candidates) {
  const plan=plansById.get(candidate.planId);
  const store=planStores.get(plan.id);
  const submitted=sources.find(source=>source.store===store)?.jobs?.[candidate.basedOnRequestId];
  const parentId=plan.basedOnPlanId || submitted?.planId;
  const parents=candidate.basedOnRequestId?candidates.filter(c=>{
    if(planStores.get(c.planId)!==store || c.requestId!==candidate.basedOnRequestId ||
      c.planId===candidate.planId || (parentId && c.planId!==parentId))return false;
    const before=plansById.get(c.planId);
    const members=before.shotIds ?? before.sceneRequest?.shotIds ?? [before.shotId];
    return (before.sceneNo===undefined || before.sceneNo===plan.sceneNo) && before.shotId===plan.shotId &&
      JSON.stringify(members)===JSON.stringify(plan.shotIds ?? [plan.shotId]);
  }):[];
  const previous=parents.length===1 ? parents[0] : null;
  candidate.changes=changes(previous,candidate);
  if(previous) {
    candidate.revisionComparison=require('./video-revision.js').compareVideoRevision(plansById.get(previous.planId),plan);
  }
 }
 const unique=status=>new Set(candidates.filter(status).flatMap(c=>c.shotIds||[c.shotId])).size;
 const jobList=[...Object.values(jobs),...archivedJobs.values()];
 const attachedIds=new Set(candidates.filter(c=>c.selected).flatMap(c=>c.shotIds||[c.shotId]));
 for(const shot of shots) {
  const cuts=shot.productionPlan?.cuts;
  const attached=local(shot.visual?.video?.clip);
  if(shot.id&&attached&&!candidates.some(c=>c.rejectedClip===attached)&&Array.isArray(cuts)&&cuts.some(c=>c?.kind==='generated_video'&&local(c.path)))attachedIds.add(shot.id);
 }
 const sceneModes={},shotModes={},shotPictures={};
 // An edit may reuse a source from a sibling episode of the same channel or an episode .work production copy.
 const episodes=path.dirname(episode), sourceRoot=path.basename(episodes)==='episodes' ? episodes : episode;
 const safeReal=p=>{try{return typeof p==='string' && fs.existsSync(p) ? fs.realpathSync.native(p) : null;}catch{return null;}};
 const realSourceRoot=safeReal(sourceRoot);
 const wanTools=new Set(['wan_text2video','wan_img2video','wan_reference','wan_edit','wan_extend']);
 const stableValue=v=>Array.isArray(v)?v.map(stableValue):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,val])=>[k,stableValue(val)])):v;
 const sha256Text=text=>require('node:crypto').createHash('sha256').update(text).digest('hex');
 const withinRoot=(rootPath,candidatePath)=>Boolean(rootPath && candidatePath && (candidatePath===rootPath||candidatePath.startsWith(rootPath+path.sep)));
 const storeJobsCache=new Map();
 for(const s of sources) {
  const realStore=safeReal(s.store);
  if(realStore && !storeJobsCache.has(realStore))storeJobsCache.set(realStore,{root:s.root,store:s.store,jobs:s.jobs});
 }
 const episodeWorkDir=path.join(episode,'.work'), realWork=safeReal(episodeWorkDir);
 if(realWork) {
  for(const entry of fs.readdirSync(episodeWorkDir,{withFileTypes:true})) {
   if(!entry.isDirectory())continue;
   const copyRoot=path.join(episodeWorkDir,entry.name), copyStore=path.join(copyRoot,'.work/video-routing');
   if(!fs.existsSync(path.join(copyStore,'state.json')))continue;
   const realCopyStore=safeReal(copyStore);
   if(!withinRoot(realWork,realCopyStore)||storeJobsCache.has(realCopyStore))continue;
   storeJobsCache.set(realCopyStore,{root:copyRoot,store:copyStore,jobs:obj(json(path.join(copyStore,'state.json'))?.jobs)});
  }
 }
 const wanStoresFor=realClip=>{
  const ordered=[...storeJobsCache.values()], seen=new Set(storeJobsCache.keys());
  if(!realSourceRoot || !realClip)return ordered;
  let cur=path.dirname(realClip);
  while(withinRoot(realSourceRoot,cur)) {
   const candidateStore=path.join(cur,'.work/video-routing');
   if(fs.existsSync(path.join(candidateStore,'state.json'))) {
    const realStore=safeReal(candidateStore);
    if(withinRoot(realSourceRoot,realStore)&&!seen.has(realStore)) {
     const item={root:cur,store:candidateStore,jobs:obj(json(path.join(candidateStore,'state.json'))?.jobs)};
     storeJobsCache.set(realStore,item);
     seen.add(realStore);
     ordered.push(item);
    }
   }
   if(cur===realSourceRoot||cur===path.dirname(cur))break;
   cur=path.dirname(cur);
  }
  return ordered;
 };
 const selectedVideos=selectedPartVideos(takeUnits,win.SB_DOC?.partReviewTakes,pinnedTakes,candidates,source=>{
  if(!source || !safePath(source.clip) || typeof source.generationId!=='string' || !source.generationId || !/^[a-f0-9]{64}$/.test(source.sha256))return null;
  const clip=local(source.clip,sourceRoot);
  if(!clip)return null;
  const resolvedClip=path.resolve(dir,clip);
  if(hash(resolvedClip)!==source.sha256)return null;
  const realClip=fs.realpathSync.native(resolvedClip);
  const receiptPath=local(clip+'.astra-genai.json',sourceRoot);
  if(receiptPath) {
   const receipt=json(path.resolve(dir,receiptPath));
   if(!receipt || receipt.baseUrl!=='https://genai.astravision.co.kr' || receipt.model!=='minimax-h3' ||
      !['scene','reference2video','extend'].includes(receipt.operation) || receipt.h3Stage!==0 || receipt.status!=='completed' || !receipt.expected || !receipt.native ||
      receipt.jobId!==source.generationId || receipt.sha256!==source.sha256 ||
      typeof receipt.videoPath!=='string' || !fs.existsSync(receipt.videoPath) ||
      fs.realpathSync.native(receipt.videoPath)!==realClip)return null;
   const submittedPrompt=submittedText(submittedRequest(receipt,resolvedClip,sourceRoot));
   return {clip,sha256:source.sha256,generationId:receipt.jobId,receiptPath,
     ...(source.requestId?{requestId:source.requestId}:{}),...(submittedPrompt?{submittedPrompt}:{})};
  }
  if(source.requestId!==undefined && (typeof source.requestId!=='string' || !source.requestId))return null;
  const verifiedWan=[];
  for(const {root:storeRoot,store:wanStore,jobs:storeJobs} of wanStoresFor(realClip)) {
   const realStoreRoot=safeReal(storeRoot);
   if(!realStoreRoot)continue;
   for(const [reqId,job] of Object.entries(storeJobs)) {
    if(!job || job.status!=='completed' || !wanTools.has(job.tool) || job.providerId!==source.generationId)continue;
    if(source.requestId!==undefined && reqId!==source.requestId)continue;
    if(typeof job.planId!=='string' || !/^[a-f0-9]{64}$/.test(job.planId))continue;
    let parsed;
    try { parsed=JSON.parse(job.result?.content?.[0]?.text); } catch { continue; }
    const metaSha=parsed?.meta?.outputSha256 ?? parsed?.meta?.sha256;
    if(!parsed?.success || parsed.providerId!==job.providerId || metaSha!==source.sha256 || typeof parsed.videoPath!=='string')continue;
    const planFile=path.join(wanStore,'plans',job.planId+'.json');
    const planReceiptPath=local(planFile,sourceRoot);
    if(!planReceiptPath)continue;
    const savedPlan=json(planFile);
    if(!savedPlan)continue;
    const {id:savedId,...savedBody}=savedPlan;
    if(savedId!==job.planId || sha256Text(JSON.stringify(stableValue(savedBody)))!==savedId)continue;
    const savedEpisode=safeReal(savedPlan.episode);
    if(savedEpisode!==realStoreRoot || savedPlan.selection?.engine!=='wan' || savedPlan.tool!==job.tool || savedPlan.requestId!==reqId)continue;
    const prepared=savedPlan.wanPrepared;
    if(!prepared || prepared.engine!=='wan' || typeof prepared.finalPrompt!=='string' || typeof prepared.promptSha256!=='string')continue;
    if(typeof savedPlan.args?.prompt!=='string' || sha256Text(savedPlan.args.prompt)!==prepared.promptSha256 ||
       sha256Text(prepared.finalPrompt)!==prepared.promptSha256 || parsed.meta?.promptSha256!==prepared.promptSha256)continue;
    const planTarget=typeof savedPlan.args?.outputPath==='string' && typeof savedPlan.args?.filename==='string'
      ? path.resolve(savedPlan.args.outputPath,savedPlan.args.filename) : null;
    if(!planTarget || path.resolve(parsed.videoPath)!==planTarget)continue;
    const realPlanTarget=safeReal(planTarget);
    if(!withinRoot(realStoreRoot,realPlanTarget) || hash(realPlanTarget)!==source.sha256)continue;
    verifiedWan.push({clip,sha256:source.sha256,generationId:job.providerId,receiptPath:planReceiptPath,
      planId:job.planId,requestId:reqId,submittedPrompt:prepared.finalPrompt});
   }
  }
  if(verifiedWan.length===1)return verifiedWan[0];
  const localH3Ref=require('../../_shared/local-h3.js');
  const verifiedLocalH3=[];
  for(const {root:storeRoot,store:localStore,jobs:storeJobs} of wanStoresFor(realClip)) {
   const realStoreRoot=safeReal(storeRoot);
   if(!realStoreRoot)continue;
   for(const [reqId,job] of Object.entries(storeJobs)) {
    if(!job || job.status!=='completed' || !localH3Ref.localH3Tool(job.tool))continue;
    if(source.requestId!==undefined && reqId!==source.requestId)continue;
    if(typeof job.planId!=='string' || !/^[a-f0-9]{64}$/.test(job.planId))continue;
    if(source.planId ? job.planId!==source.planId : source.generationId!==job.planId && source.generationId!==job.providerId)continue;
    const planFile=path.join(localStore,'plans',job.planId+'.json');
    const deliveryFile=path.join(storeRoot,'.work/fasth3',job.planId,'delivery.json');
    const deliveryRel=local(deliveryFile,sourceRoot);
    if(!deliveryRel)continue;
    const savedPlan=json(planFile), deliveryRec=json(deliveryFile);
    if(!savedPlan || !deliveryRec)continue;
    const {id:savedId,...savedBody}=savedPlan;
    if(savedId!==job.planId || sha256Text(JSON.stringify(stableValue(savedBody)))!==savedId)continue;
    if(deliveryRec.planId!==job.planId || deliveryRec.requestId!==reqId || deliveryRec.sha256!==source.sha256)continue;
    if(safeReal(deliveryRec.targetPath)!==realClip)continue;
    if(typeof deliveryRec.nativePath!=='string' || hash(deliveryRec.nativePath)!==deliveryRec.nativeSha256)continue;
    if(deliveryRec.promptSha256 && (typeof savedPlan.args?.prompt!=='string' || sha256Text(savedPlan.args.prompt)!==deliveryRec.promptSha256))continue;
    verifiedLocalH3.push({clip,sha256:source.sha256,generationId:job.planId,receiptPath:deliveryRel,
      planId:job.planId,requestId:reqId,...(typeof savedPlan.args?.prompt==='string'?{submittedPrompt:savedPlan.args.prompt}:{})});
   }
  }
  return verifiedLocalH3.length===1 ? verifiedLocalH3[0] : null;
 },(clip,sha)=>Boolean(local(clip) && /^[a-f0-9]{64}$/.test(sha) && hash(path.resolve(dir,clip))===sha),
 candidate=>candidate.inputs.every(input=>input.changed===false || input.changed===null && hash(path.resolve(dir,input.path))===input.sha256));
 for(const {no,part,ids} of takeUnits) {
  const owner=win.STRUCTURE?.scenes?.find(scene=>scene.no===no);
  if(!owner)continue;
  const members=ids.map(id=>shots.find(shot=>shot.id===id));
  const plan=currentPlan(candidates,no,ids);
  if(!plan && !members.some(shot=>(shot.shot?.render?.mode ?? owner.render?.mode)==='generated_video'))continue;
  const mode=plan?.generationMode || current(ids[0],no,part)?.mode;
  if(mode)sceneModes[takeKey(no,part)]=mode;
  // A shot planned as its own call shows the pictures that call would bind, or why it cannot be planned yet.
  if(part===ids[0] || state.shotGroups?.[no]?.groups.some(g=>g.key===part)) {
   const unit=current(ids[0],no,part);
   if(unit?.references || unit?.issue) {
    const {engine,model,operation}=unit.selection || {};
    const references=unit.references?.filter((ref,i,all)=>all.findIndex(other=>other.path===ref.path && other.character===ref.character)===i);
    for(const id of ids)shotPictures[id]={...(ids.length>1?{paired:true}:{}),...(engine?{selection:{engine,model,operation}}:{}),...(references ? {references} : {issue:unit.issue})};
   }
  }
 }
 for(const shot of shots) {
  if(!shot.id || shot.scene!=null || !(shot.shot?.render?.mode==='generated_video' || shot.visual?.video || shot.type==='broll' || shot.type==='quote' && shot.visual?.clip))continue;
  const mode=currentPlan(candidates,undefined,[shot.id])?.generationMode || current(shot.id)?.mode;
  if(mode)shotModes[shot.id]=mode;
 }
 // Keep the assembled file separate from its individual shot selections.
 const sceneEdits={};
 for(const [no,ids] of grouped) {
  const edit=win.SB_DOC?.scenePlayback?.[no];
  if(!Array.isArray(edit?.sourceSha256) || !Array.isArray(edit.shots) ||
     edit.sourceSha256.length!==ids.length || edit.shots.length!==ids.length)continue;
  const current=ids.every((id,i)=>{
   const shot=selectedVideos[takeKey(no,id)];
   return edit.shots[i]===id && shot?.status==='selected' && shot.sha256===edit.sourceSha256[i];
  });
  if(current && /^[a-f0-9]{64}$/.test(edit.sha256) && /\.(mp4|mov|webm|m4v|ogv)$/i.test(edit.path) &&
     local(edit.path) && hash(path.resolve(dir,edit.path))===edit.sha256)
   sceneEdits[no]={path:edit.path,sha256:edit.sha256,shots:[...ids],sourceSha256:[...edit.sourceSha256]};
 }
 const sceneTakes=sceneTakeCatalog(dir,win,takeUnits,{candidates,pinnedTakes,selectedPartVideos:selectedVideos},local);
 for(const candidate of candidates) {
  const plan=plansById.get(candidate.planId);
  const cont=plan?.continuation;
  if(!cont?.previousShotId)continue;
  const parentRow=Object.values(selectedVideos).find(row=>row?.status==='selected' && row.shotIds?.includes(cont.previousShotId));
  if(cont.parentJobId) {
   const currentParentId=parentRow?.sources?.[0]?.generationId;
   if(parentRow && currentParentId && currentParentId!==cont.parentJobId) {
    candidate.continuationParentChanged=true;
    warnings.push(`continuation_parent_changed: ${candidate.shotId} extended ${cont.previousShotId} job ${cont.parentJobId}, but ${cont.previousShotId} now selects ${currentParentId}`);
   }
  } else if(cont.parentPlanId) {
   const currentParentPlanId=parentRow?.planId || parentRow?.sources?.[0]?.planId || parentRow?.sources?.[0]?.generationId;
   let expectedFrameIndex=cont.parentFrameIndex;
   const prevCard=shots.find(s=>s.id===cont.previousShotId);
   const parentDelivery=json(path.join(episode,'.work/fasth3',cont.parentPlanId,'delivery.json'));
   if(parentDelivery && Number.isInteger(parentDelivery.frames)) {
    const overlap=Number(parentDelivery.overlapFrames ?? 0);
    const last=typeof prevCard?.edit?.out==='number' ? Math.min(Math.round(prevCard.edit.out*24),parentDelivery.frames) : parentDelivery.frames;
    expectedFrameIndex=overlap+last-1;
   }
   const attachedClip=typeof prevCard?.visual?.video?.clip==='string' ? prevCard.visual.video.clip.trim() : '';
   const clipChanged=Boolean(!parentRow && cont.sourceVideoPath && attachedClip && attachedClip!==cont.sourceVideoPath);
   if((parentRow && currentParentPlanId && currentParentPlanId!==cont.parentPlanId) || clipChanged || expectedFrameIndex!==cont.parentFrameIndex) {
    candidate.continuationParentChanged=true;
    candidate.stale=true;
    warnings.push(`continuation_parent_changed: ${candidate.shotId} extended ${cont.previousShotId} plan ${cont.parentPlanId} frame ${cont.parentFrameIndex}, which no longer matches the selected parent take or edit.out`);
   }
  }
 }
 const cameraGroups=takeUnits.filter(u=>u.part && u.ids.length>1).flatMap(u=>{
  const pair=state.shotGroups?.[u.no]?.groups.find(g=>g.key===u.part);
  if(!pair)return [];
  const pin=pinnedTakes[takeKey(u.no,u.part)],issue=current(u.ids[0],u.no,u.part)?.issue;
  return [{sceneNo:u.no,part:u.part,shotIds:u.ids,frames:pair.frames,cue:pair.cue,
   ...(issue?{issue}:{}),...(pair.mixedDelivery?{mixedDelivery:true}:{}),...(pin?.cutFrame?{cutFrame:pin.cutFrame}:{})}];
 });
 return {version:1,episode,storyboardPath:dir,...(cameraGroups.length?{cameraGroups}:{}),pinnedTakes,selectedPartVideos:selectedVideos,sceneTakes,
  ...(Object.keys(sceneEdits).length?{sceneEdits}:{}),sceneModes,shotModes,...(Object.keys(shotPictures).length?{shotPictures}:{}),sceneApprovals,asOf:[...candidates.flatMap(c=>[c.createdAt,c.updatedAt,c.observedAt]).filter(Boolean)].sort().at(-1)||null,
  summary:{plannedShots:unique(()=>true),completedShots:unique(c=>c.status==='completed'&&!!c.clip),attachedShots:attachedIds.size,reviewedShots:candidates.some(c=>c.review==='unverified')?null:unique(c=>c.selected&&c.review==='pass'),
   pendingRequests:jobList.filter(j=>!['completed','failed'].includes(j.status)).length,unknownRequests:jobList.filter(j=>displayStatus(j)==='submission_unknown').length,
   reservedOrSpentUsd:jobList.reduce((n,j)=>n+(j.settledUsd??j.reserveUsd??0),state.openingSpendUsd||0)},candidates,blocked,warnings,repairs};
}
function write(episode) {
 const fs=require('node:fs'),path=require('node:path');
 const dir=path.join(episode,'storyboard');
 if(!fs.existsSync(path.join(dir,'scenes.js')))return;
 // Existing exported boards keep their own copy of this generated playback helper.
 const helper=path.join(dir,'video-production.js');
 if(fs.existsSync(helper)) {
   const current=fs.readFileSync(__filename);
   if(!current.equals(fs.readFileSync(helper))) {
     const tmp=helper+'.'+require('node:crypto').randomUUID()+'.tmp';
     try {fs.writeFileSync(tmp,current);fs.renameSync(tmp,helper);} finally {fs.rmSync(tmp,{force:true});}
   }
 }
 const report=read(dir,undefined,{verifyInputs:false});
 for(const [name,content] of exportFiles(dir,report)) {
  const file=path.join(dir,name),tmp=file+'.'+require('node:crypto').randomUUID()+'.tmp';
  try {fs.writeFileSync(tmp,content,{mode:0o600});fs.renameSync(tmp,file);} finally {fs.rmSync(tmp,{force:true});}
 }
}
function exportFiles(dir,report) {
 const {sceneTakes,...production}=report;
 const script=(name,data)=>'window.'+name+' = '+JSON.stringify(data).replace(/</g,'\\u003c')+';\n';
 const files=[['video-production-data.js',script('VIDEO_PRODUCTION',production)],['scene-takes-data.js',script('REVIEW_SCENE_TAKES',sceneTakes)]];
 const name='selected-part-videos.json';
 if(Object.keys(report.selectedPartVideos).length || require('node:fs').existsSync(require('node:path').join(dir,name))) {
  files.push([name,JSON.stringify({storyboardPath:dir,parts:report.selectedPartVideos},null,2)+'\n']);
 }
 return files;
}

// The editable board and the exported production snapshot can change independently.
function verifiedSceneEdit(report,stored,number,ids) {
 const edit=report?.sceneEdits?.[number];
 const matches=(values,expected)=>Array.isArray(values) && Array.isArray(expected) &&
   values.length===expected.length && expected.every((value,i)=>values[i]===value);
 if(edit && stored && safePath(stored.path) && edit.path===stored.path && edit.sha256===stored.sha256 &&
    matches(edit.shots,ids) && matches(stored.shots,ids) && edit.sourceSha256?.length===ids.length &&
    matches(stored.sourceSha256,edit.sourceSha256) &&
    !report.candidates?.some(c=>c.rejectedClip===stored.path))return stored;
}
function scenePlayback(report,stored,number,ids,part) {
 const matches=members=>Array.isArray(members)&&members.length===ids.length&&members.every((id,i)=>id===ids[i]);
 const selection=report?.selectedPartVideos?.[part ? number+'-'+part : number];
 if(selection?.status==='selected' && matches(selection.shotIds))
  return selection.delivery?.clip || selection.clip;
 const take=(report?.candidates||[]).findLast(c=>c.sceneNo===number&&!c.historicalScene&&c.selected&&c.status==='completed'&&matches(c.shotIds)&&safePath(c.clip));
 if(report?.pinnedTakes?.[part ? number+'-'+part : number]) return take?.pinned ? take.clip : undefined;
 if(stored?.sourceSha256!==undefined || (stored && report?.sceneEdits?.[number]?.path===stored.path)) {
  const edit=verifiedSceneEdit(report,stored,number,ids);
  if(edit)return edit.path;
  return take?.clip===stored.path ? undefined : take?.clip;
 }
 if(stored&&matches(stored.shots)&&safePath(stored.path)&&!report?.candidates?.some(c=>c.rejectedClip===stored.path)) {
  const sources=stored.requestIds;
  if(!take?.requestId||!Array.isArray(sources)||!sources.length||sources.includes(take.requestId))return stored.path;
 }
 return take?.clip;
}
function renderRevision(candidate,t) {
 const diff=candidate.revisionComparison;
 if(!diff)return candidate.basedOnRequestId || candidate.purpose==='revision' ? '<p>'+t('비교할 원본 계획을 특정할 수 없습니다.','Could not identify the exact source plan for comparison.')+'</p>' : '';
 const prompt=diff.promptChanges.map(change=>{
   const lines=[...change.before.map(text=>'− '+text),...change.after.map(text=>'+ '+text)];
   return '<li>'+esc(change.section)+'<pre>'+esc(lines.join('\n'))+'</pre></li>';
 }).join('');
 const refs=diff.referenceChanges.map(change=>'<li>'+esc(change.slot)+'<pre>'+
   esc([change.before && '− '+change.before,change.after && '+ '+change.after].filter(Boolean).join('\n'))+'</pre></li>').join('');
 const body=(prompt?'<h5>'+t('프롬프트 변경','Prompt changes')+'</h5><ul>'+prompt+'</ul>':'')+
   (refs?'<h5>'+t('참조 변경','Reference changes')+'</h5><ul>'+refs+'</ul>':'');
 return '<details><summary>'+t('원본과 수정안 비교','Compare revision with source')+' · '+esc(diff.basedOnRequestId)+
   '</summary><p>'+esc(diff.basedOnPlanId)+'</p>'+(body||'<p>'+t('프롬프트와 참조 자료가 같습니다.','The prompt and references match.')+'</p>')+'</details>';
}
function renderViewingIntent(intent,t) {
 if(!intent)return '';
 const entry=(label,value)=>value?'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>':'';
 const shots=intent.shots.map(shot=>'<li><b>'+esc(shot.shotId)+'</b><dl>'+
   entry(t('보드의 행동','Storyboard action'),shot.sourceAction)+
   entry(t('모델에 보내는 샷 행동','Shot action sent to model'),shot.modelAction)+
   entry(t('샷 그룹의 행동','Group action'),shot.groupAction)+
   entry(t('화면이 바뀌는 신호','Incoming cut cue'),shot.transitionCue)+
   entry(t('동작 후 상태','Closing state'),shot.closingState)+entry(t('화면 속 소리','Scene sound'),shot.sound)+'</dl>'+
   (shot.usesGroupAction && shot.sourceAction?'<p>'+t('이 샷에는 그룹 지시가 쓰입니다. 동작과 순서가 담겼는지 확인하세요.',
     'This shot uses the group direction. Check that it preserves the action and its timing.')+'</p>':'')+'</li>').join('');
 const question=intent.payoff?.reveal==='held' ? t('시작 구도에 단서가 보이나요? 영상을 재생해 처음 알아볼 수 있는 순간을 확인하세요.',
   'Does the opening give the reveal away? During playback, locate the first moment the viewer can tell.') : '';
 return '<details><summary>'+t('보드와 영상 연출 비교','Compare storyboard direction with the take')+'</summary><dl>'+
   entry(t('시작','Opening'),intent.opening)+entry(t('동작의 연결','Action between compositions'),intent.bridge)+
   entry(t('마지막 상태','Closing state'),intent.closing)+
   entry(t('마지막 자세 참고 이미지','Closing pose reference'),intent.closingReference &&
     [intent.closingReference.label,intent.closingReference.id].filter(Boolean).join(' · '))+
   entry(t('보드에서 정한 공개 장면','Authored payoff'),intent.payoff && intent.payoff.shotId+' · '+intent.payoff.quote)+'</dl>'+
   (intent.closingGuide==='text_only'?'<p>'+t('이 원테이크의 마지막 상태는 글로 전달됩니다. 실제 영상에서 마지막 구도를 확인하세요.',
     'This single shot describes its closing state in text. Check the final composition in playback.')+'</p>':'')+
   (question?'<p>'+question+'</p>':'')+'<ol>'+shots+'</ol></details>';
}
function candidatesFor(report,shotId,sceneNo,ids) {
 return (report?.candidates||[]).filter(c=>!c.historicalScene && (sceneNo === undefined ? !c.sceneNo && c.shotId===shotId : c.sceneNo===sceneNo) &&
  (!ids || JSON.stringify(c.shotIds)===JSON.stringify(ids)));
}
function renderPrompts(report,language,{shotId,sceneNo,ids}) {
 const t=(ko,en)=>language==='ko'?ko:en;
 const history=candidatesFor(report,shotId,sceneNo,ids).map(c=>{
  const texts=new Map();
  function add(label,text) {
   if(text)texts.set(text,[...(texts.get(text)||[]),label]);
  }
  add(t('작성 원문','Authored prompt'),c.sourcePrompt);
  add(t('모델 요청문','Adapter prompt'),c.prompt);
  add(t('전송 원문','Submitted prompt'),c.submittedPrompt);
  const revision=renderRevision(c,t);
  if(!texts.size && !revision)return '';
  const title=[c.requestId,c.selected && t('현재 연결됨','Attached'),c.stale===true && t('이전 구성','Earlier board')].filter(Boolean).join(' · ');
  return '<details><summary>'+esc(title)+'</summary>'+Array.from(texts,([text,labels])=>
    '<h4>'+labels.join(' · ')+'</h4><pre>'+esc(text)+'</pre>').join('')+revision+'</details>';
 }).filter(Boolean);
 return history.length ? '<details class="production-review"><summary>'+t('요청별 프롬프트 이력','Prompt history by request')+
   ' ('+history.length+')</summary>'+history.reverse().join('')+'</details>' : '';
}
function render(report,shotId,language,sceneNo,contentLanguage,scenePlayer,attachedRequestIds,part) {
 const ko=language==='ko',t=(a,b)=>ko?a:b,items=candidatesFor(report,shotId,sceneNo,part?.ids);
 const problems=(report?.blocked||[]).filter(p=>(sceneNo===undefined?p.shotId===shotId:p.sceneNo===sceneNo) && (!part || part.ids.includes(p.shotId)))
  .map(p=>'<p class="production-review">'+esc([p.shotId,p.character,p.role,p.code].filter(Boolean).join(' · '))+'<br>'+esc(p.message)+'</p>').join('');
 if(!items.length)return problems;
 const labels={planned:t('계획만 저장','Planned'),submitting:t('제출 중','Submitting'),submitted:t('제출됨','Submitted'),queued:t('서버 대기 중','Queued by provider'),running:t('서버에서 생성 중','Generating on provider'),submission_unknown:t('결과 확인 필요','Outcome unknown'),completed:t('생성 완료','Completed'),failed:t('실패','Failed')};
 const purpose={draft:t('초안','Draft'),final:t('최종본','Final'),revision:t('수정본','Revision'),unspecified:t('용도 미지정','Unspecified')};
 const row=(label,value)=>'<dt>'+esc(label)+'</dt><dd>'+esc(value ?? '—')+'</dd>';
 const cards=items.map(c=>{
  const elapsed=c.startedAt?Math.round(Math.max(0,(Date.parse(c.finishedAt||c.updatedAt)-Date.parse(c.startedAt))/1000)):null;
  const status=displayStatus(c);
  let h='<article class="production-take"><h4>'+esc(purpose[c.purpose]||c.purpose)+' · '+esc(labels[status]||status)+(c.selected?' · '+t('현재 연결됨','Attached'):'')+'</h4>';
  if(c.clip&&safePath(c.clip))h+=scenePlayer?'<a href="'+esc(c.clip)+'" target="_blank" rel="noopener">'+t('생성 원본 열기','Open original take')+'</a>':'<video controls preload="none" src="'+esc(c.clip)+'"></video>';
  if(c.nativeClip&&safePath(c.nativeClip))h+='<p><a href="'+esc(c.nativeClip)+'" target="_blank" rel="noopener">'+t('자르기 전 원본 열기','Open the untrimmed original')+'</a></p>';
  h+='<dl>'+row(t('요청','Request'),c.requestId)+row(t('모델','Model'),[c.selection?.engine,c.selection?.model,c.settings?.resolution||c.selection?.resolution].filter(Boolean).join(' / '))+
   row(t('연결 서버 기록','Recorded endpoint'),c.endpoint)+row(t('로컬 상태 갱신','Local state update'),c.updatedAt)+row(t('서버 상태 확인','Provider observation'),c.observedAt)+row(t('서버가 보고한 상태','Provider status'),c.providerStatus)+row(t('시작 시각','Started'),c.startedAt)+row(t('기록된 경과 시간(초)','Recorded elapsed seconds'),elapsed)+
   row(t('비용(USD)','Cost (USD)'),c.cost.settledUsd===null?t('예약·추정 ','Reserved/estimated ')+c.cost.reservedUsd:c.cost.settledUsd)+
   (c.cost.credits==null?'':row(t('힉스필드 견적(크레딧)','Higgsfield quote (credits)'),c.cost.credits)+row(t('힉스필드 워크스페이스','Higgsfield workspace'),c.cost.workspaceId))+
   row(t('변경 이유','Change note'),c.changeNote)+row(t('이전 후보와 다른 항목','Changed fields'),c.changes.map(key=>ko?({prompt:'프롬프트',selection:'모델 선택',settings:'생성 설정',inputs:'참조 자료',performance:'행동 시간표'}[key]||key):key).join(', '))+'</dl>';
  h+='<p>'+esc(c.stale===true?t('현재 보드와 입력이 달라졌습니다.','The board or inputs have changed.'):c.stale===null?t('현재 보드와의 일치 여부를 확인하지 못했습니다.','Current plan consistency is unknown.'):t('저장된 계획과 일치합니다.','Matches the saved plan.'))+' '+esc(t('생성 완료는 검수 통과를 뜻하지 않습니다.','Generation completion is not a review pass.'))+'</p>';
  h+=renderViewingIntent(c.viewingIntent,t);
  if(c.characterBindings?.length)h+='<ul>'+c.characterBindings.map(b=>'<li>'+esc([b.shotId,b.character,b.role,b.media+' '+b.slot,b.asset?.assetId||b.taskId||b.sha256].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>';
  const player=(file,label)=>safePath(file)?'<label>'+esc(label)+'<audio controls preload="none" src="'+esc(file)+'"></audio></label>':'';
  if(c.suppliedTrack) h+=player(c.suppliedTrack,t('모델에 보낸 대사 녹음','Submitted dialogue track'));
  for(const voice of c.voiceContinuity?.speakers||[]) {
    const previous=(report.candidates||[]).filter(p=>p.selected && !p.historicalScene && p.sceneNo<c.sceneNo && p.clip && voice.voiceRevision &&
      p.voiceContinuity?.speakers.some(v=>v.speaker===voice.speaker && v.voiceRevision===voice.voiceRevision)).sort((a,b)=>b.sceneNo-a.sceneNo)[0];
    const example=voice.audioIndex ? t('모델에 보낸 음색 샘플','Submitted timbre sample') : t('청취 비교용 녹음','Local listening example');
    h+='<details><summary>'+esc(voice.speaker)+' · '+t('목소리 비교','Compare voice')+'</summary>'+player(voice.sample,example)+
      player(previous?.clip,t('직전 선택 장면','Previous selected scene'))+player(c.clip,t('현재 후보','Current take'))+
      '<p>'+esc((c.dialogue||[]).filter(l=>l.speaker===voice.speaker).map(l=>l.text).join(' '))+'</p></details>';
  }
  if(c.dialogueChecks?.length) {
   const differs=c.dialogueChecks.some(check=>check.insertions||check.deletions||check.substitutions);
   h+='<p class="production-review">'+(differs?t('확인한 대사가 대본과 다릅니다.','The observed dialogue differs from the script.'):t('확인한 대사가 대본과 일치합니다.','The observed dialogue matches the script.'))+'</p>';
  }
  for(const [track,file] of [['delivered',c.clip],['native',c.nativeClip]]) {
    const check=c.voiceCheck?.[track];
    if(!check) continue;
    h+='<p>'+esc((track==='native'?t('원본','Native'):t('전달본','Delivered'))+' · '+check.status)+'</p>';
    for(const m of check.matches||[]) if(safePath(file)){
      const start=Number(m.startSeconds),end=start+Number(m.durationSeconds);
      if(Number.isFinite(start) && Number.isFinite(end)) h+='<a href="'+esc(file)+'#t='+start+','+end+'">'+esc(m.speaker+' · '+m.kind+' · '+start.toFixed(2)+'–'+end.toFixed(2)+' s')+'</a> ';
    }
  }
  if(c.sceneNo && c.clip && c.mediaSha256) {
    const pair=report.cameraGroups?.find(g=>g.sceneNo===c.sceneNo && g.part===c.part);
    const cut=pair && (c.pinned ? pair.cutFrame : undefined);
    h+='<details><summary>'+t('이 장면 테이크 선택','Select this scene take')+'</summary>'+
      (pair?'<p>'+t('이 영상에서 두 번째 구도가 시작하는 프레임을 cutFrame에 입력하세요. 첫 프레임은 0입니다.',
        'Enter the first frame of the second view in this take as cutFrame. Count from zero.')+'</p>':'')+
      '<pre>'+esc(JSON.stringify({tool:'video_status',action:'select_take',episode:report.episode,requestId:c.requestId,
        planId:c.planId,mediaSha256:c.mediaSha256,...(pair?{cutFrame:cut??null}:{})},null,2))+'</pre></details>';
  }
  if(c.recovery)h+='<p>'+esc(t('재제출하지 말고 같은 요청을 조회하세요.','Inspect the same request without resubmitting.'))+'</p><pre>'+esc(JSON.stringify(c.recovery,null,2))+'</pre>';
  h+='<details><summary>'+t('참조 자료와 행동·대사 시간표','References and performance timeline')+'</summary><h5>'+t('참조 자료','References')+'</h5><ul>'+c.imageBindings.map(b=>'<li><b>'+esc(b.id)+'</b> · '+esc(b.role)+' · '+esc(b.submitted?t('요청에 포함','Included'):t('직접 전송 안 함','Not sent directly'))+'<br>'+esc(b.purpose)+'<br>'+esc(t('유지: ','Preserve: ')+(b.preserve||[]).join('; '))+'<br>'+esc(t('제외: ','Exclude: ')+(b.avoid||[]).join('; '))+'</li>').join('')+'</ul>'+
   '<h5>'+t('행동·대사 시간표','Performance timeline')+'</h5><p>'+esc(c.performance?.timing||t('시간표 없음','No timeline'))+'</p><ol>'+(c.performance?.performance||[]).map(b=>'<li>'+esc((b.startSeconds??'?')+'–'+(b.endSeconds??'?')+'s · '+(b.character||b.speaker||'')+' · '+(b.videoDirection||b.text||''))+'</li>').join('')+'</ol>'+
   '<details><summary>'+t('설정 전달 경로·음성 연결','Direction and voice mappings')+'</summary><pre>'+esc(JSON.stringify({direction:c.directionBindings,voice:c.voiceContinuity,warnings:c.warnings},null,2))+'</pre></details></details>'+
   (c.clip&&!(c.shotIds?.length>1)?'<details><summary>'+t('에이전트에 전달할 연결 요청','Attachment request for the agent')+'</summary><pre>'+esc(JSON.stringify({tool:'speech_manage',path:report.storyboardPath,action:'attach_video',shotId:c.shotId,videoPath:c.clip},null,2))+'</pre></details>':'')+'</article>';
  return h;
 }).join('');
 const latest=items.at(-1);
 const showRevision=scenePlayer&&latest.purpose==='revision'&&!latest.selected&&!attachedRequestIds?.includes(latest.requestId);
 const revision=showRevision?(latest.status==='completed'?t('새 수정본 검수 대기','New take awaiting review'):t('수정본','Revision')+' · '+(labels[displayStatus(latest)]||latest.status))+' · ':'';
 return problems+'<details class="production-review"><summary>'+esc(revision)+t('생성 후보 · 실제 요청','Takes and actual requests')+' ('+items.length+')</summary><p>'+t('후보를 비교한 뒤 기존 영상 연결 도구로 채택합니다. 이 화면은 파일을 변경하지 않습니다.','Compare takes, then use the existing attachment tool to adopt one. This view does not modify files.')+'</p><div class="production-takes">'+cards+'</div><details><summary>'+t('문제별 수정 방법','Repair options')+'</summary><ul>'+repairs.map(r=>'<li><b>'+esc(r.label[ko?0:1])+'</b> — '+esc(ko?({trim:'기존 영상의 끝부분을 자릅니다. 마지막 동작과 다음 컷 연결을 확인합니다.',mix:'기존 음원을 조정합니다. 클리핑과 앞뒤 영상의 음량을 확인합니다.',upscale:'원본을 보존하고 지원하는 업스케일러를 사용합니다. 얼굴·행동 오류는 고칠 수 없습니다.',speech:'음성을 수정하고 더빙 또는 말하는 클립 재생성을 선택합니다. 더빙은 립싱크를 바꿀 수 있습니다.',regenerate:'처음 잘못된 이미지나 계획을 수정한 뒤 별도 후보를 생성합니다. 이전 후보와 얼굴·움직임을 비교합니다.'}[r.id]):r.action+' '+r.risk)+'</li>').join('')+'</ul></details></details>';
}
function renderSummary(report,language) {
 if(!report?.candidates?.length)return '';
 const ko=language==='ko',s=report.summary;
 const count=report.warnings.length;
 const messages=report.warnings.map(w=>'<p>'+esc(w)+'</p>').join('');
 const warnings=count>1?'<details><summary>'+(ko?'제작 기록 경고 '+count+'건':'Production warnings ('+count+')')+'</summary>'+messages+'</details>':messages;
 return '<section class="production-review"><h3>'+(ko?'영상 제작 현황':'Video production')+'</h3><p>'+
  (ko?'생성 완료 '+s.completedShots+'샷 · 연결 '+s.attachedShots+'샷 · 검수 통과 '+(s.reviewedShots===null?'미확인':s.reviewedShots+'샷')+' · 진행/확인 대기 '+s.pendingRequests+'건 · 결과 불명 '+s.unknownRequests+'건'
     :'Generated '+s.completedShots+' shots · Attached '+s.attachedShots+' · Reviewed '+(s.reviewedShots===null?'unverified':s.reviewedShots)+' · Pending '+s.pendingRequests+' requests · Unknown '+s.unknownRequests)+
  '</p><p>'+(ko?'저장된 상태 기준: ':'Snapshot: ')+esc(report.asOf||'—')+'</p>'+warnings+'</section>';
}
const api={read,write,exportFiles,render,renderPrompts,renderSummary,changes,repairs,generationMode,currentPlan,scenePlayback,verifiedSceneEdit,higgsfieldDelivery};
if(typeof module==='object'&&module.exports)module.exports=api;else root.VIDEO_PRODUCTION_REVIEW=api;
})(typeof window==='object'?window:globalThis);
