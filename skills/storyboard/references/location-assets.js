#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const sites=require('./whole-set.js');
const siteIO={blender,load,write,assert,safe,fileHash};
const sheets=require('./sheet-previz.js');
const captions=require('./previz-captions.js');
const layout=require('./screen-layout.js');
const C=require('./location-contract.js'),G=require('./location-guide.js');
const digest=v=>crypto.createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
// A site may be hundreds of MB and be opened once per shot on the same board.
const largeFiles=new Map();
function fileHash(p){
  const stat=fs.statSync(p,{bigint:true});
  if(stat.size<4194304n)return digest(fs.readFileSync(p));
  const key=[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('/');
  if(largeFiles.has(key))return largeFiles.get(key);
  const fd=fs.openSync(p,'r'),buf=Buffer.allocUnsafe(1024*1024),hash=crypto.createHash('sha256');
  try{for(let n;(n=fs.readSync(fd,buf,0,buf.length,null));)hash.update(buf.subarray(0,n));}
  finally{fs.closeSync(fd);}
  const value=hash.digest('hex');
  if(largeFiles.size>=128)largeFiles.delete(largeFiles.keys().next().value);
  largeFiles.set(key,value);
  return value;
}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function write(p,v){fs.mkdirSync(path.dirname(p),{recursive:true});const t=p+'.'+process.pid+'.tmp';fs.writeFileSync(t,JSON.stringify(v,null,2)+'\n');fs.renameSync(t,p);}
function assert(e){if(e.length)throw new Error(e.join('; '));}
function safe(root,relative){if(typeof relative!=='string'||!relative||path.isAbsolute(relative))throw new Error('relative asset path required'); const p=path.resolve(root,relative);if(!p.startsWith(path.resolve(root)+path.sep))throw new Error('asset escapes root');let ancestor=p;while(!fs.existsSync(ancestor))ancestor=path.dirname(ancestor);const realRoot=fs.realpathSync(root),realAncestor=fs.realpathSync(ancestor);if(realAncestor!==realRoot&&!realAncestor.startsWith(realRoot+path.sep))throw new Error('asset symlink escapes root');return p;}
function load(manifestPath){
  const m=read(manifestPath);assert(C.validate(m));
  if(!m.assets)throw new Error('location has no built assets');
  // A set built without Blender has no source.blend: its three.js guide and glb stand in.
  for(const k of m.site?['master','render','blend','glb']:['blend','glb']){const a=m.assets[k];if(!a&&k==='blend')continue;if(!a||fileHash(safe(path.dirname(manifestPath),a.path))!==a.sha256)throw new Error('changed location '+k+'; build a new revision');}
  if(m.site){ sites.validateBuilt(m); sites.verify(m,manifestPath,siteIO); }
  return m;
}
const blenderBin=()=>process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender';
// Only an explicit staging refusal can supply a repair. A Python crash or an
// unrelated file in the job directory must keep the original error.
function cameraDiagnostic(job,ctx,out){
  const {token,shotId}=job.diagnostic;
  if(!out.includes('ValueError: blender_camera_direction: '+shotId+' '+token))return;
  const file=path.join(job.output,'camera-direction.json');
  let report;
  try{
    const stat=fs.lstatSync(file);
    if(!stat.isFile() || stat.size>128*1024)return;
    report=read(file);
  }catch{return;}
  if(report?.token!==token || report.shotId!==shotId || !Array.isArray(report.issues) ||
    !report.issues.length || !Number.isSafeInteger(report.total) || report.total<report.issues.length ||
    report.issues.length>80 || !report.issues.every(i=>typeof i?.code==='string' && /^[a-z_]+$/.test(i.code) &&
      typeof i.message==='string' && i.message.length && !/[\r\n]/.test(i.message)))return;
  const ref=ctx.openingBounds?.reference;
  const lines=report.issues.map(i=>'['+i.code+'] '+i.message);
  if(ref)lines.push(referenceText(ref));
  const proposal=report.proposal,keys=ctx.b.staging.camera;
  let suggestion;
  const invalid=report.issues.some(i=>i.code==='clip'||i.code==='mesh');
  if(proposal && !invalid && !ctx.derivedMove && Number.isFinite(proposal.scale) && proposal.scale>0 &&
    Array.isArray(proposal.targets) && proposal.targets.length===keys.length &&
    proposal.targets.every(t=>Array.isArray(t) && t.length===3 && t.every(Number.isFinite))){
    const adjusted=keys.map((key,i)=>({...key,target:proposal.targets[i],lensMm:key.lensMm*proposal.scale}));
    if(cameraPasses(ctx,adjusted,ref,openingActors(ctx.b,ctx.sheetModels)))suggestion=adjusted;
  }
  if(suggestion)lines.push('Bind and Blender checks passed. Replace staging.camera and rerun bind and animatic. suggestedCamera='+JSON.stringify(suggestion));
  else if(invalid)lines.push('Skipped camera search. Resolve clipping or missing geometry first.');
  else if(ctx.derivedMove)lines.push('Skipped camera search for a derived micro move. Recheck the opening and its derived landing together.');
  else lines.push('No verified repair in the bounded search. Check the listed blocking, sightlines and camera marks.');
  return 'blender_camera_direction: '+shotId+' [animatic, '+report.total+' findings] '+lines.join('\n');
}
function blender(job,ctx){
  if(ctx)job.diagnostic={shotId:ctx.s.id,token:crypto.randomBytes(16).toString('hex'),
    opening:ctx.openingBounds,derived:ctx.derivedMove};
  const jobFile=path.join(job.output,'job.json');write(jobFile,job);
  const bin=blenderBin();
  try{execFileSync(bin,['--background','--disable-autoexec','--python-exit-code','1','--python',path.join(__dirname,'location-blender.py'),'--',jobFile],{stdio:['ignore','pipe','pipe'],timeout:job.manifest?.site?0:600000,maxBuffer:16*1024*1024});}
  catch(e){
    // The job folder names the shot; a staging refusal is raised inside Blender, so put it first with that name.
    const out=String([e.stdout,e.stderr,e.message].filter(Boolean).join('\n')),where=path.basename(job.output);
    const diagnostic=ctx && e.status===1 && cameraDiagnostic(job,ctx,out);
    if(diagnostic)throw Error(diagnostic);
    const reason=out.match(/blender_camera_direction:[^\n]*/g)?.pop();
    throw new Error((reason?reason.replace('blender_camera_direction:','blender_camera_direction: '+where+':')+'\n':'')+'Blender location job failed ('+where+'): '+out.slice(-2500));}
  finally{fs.rmSync(jobFile,{force:true});}
}
// Blender writes source.blend and preview.glb; with renderer threejs, or no Blender installed, three.js writes the glb alone.
function build({spec,root,renderer,sourceBlend}){
  const m=typeof spec==='string'?read(spec):structuredClone(spec);delete m.assets;
  if(m.schemaVersion===2)return sites.build({root,renderer,sourceBlend},m,siteIO);
  assert(C.validate(m));
  const dir=path.join(path.resolve(root),m.id,'v'+m.revision);
  if(fs.existsSync(dir))throw new Error('immutable revision already exists: '+dir);
  const withBlender=renderer!=='threejs'&&fs.existsSync(blenderBin());
  if(renderer==='blender'&&!withBlender)throw new Error('location_blender_required: install Blender or set BLENDER to its executable before building the storyboard set');
  const tmp=dir+'.building-'+process.pid;fs.mkdirSync(tmp,{recursive:true});
  try{
    if(withBlender)blender({action:'build',manifest:m,output:tmp});else G.glb(m,Object.keys(m.states)[0],path.join(tmp,'preview.glb'));
    m.assets={...(withBlender?{blend:{path:'source.blend',sha256:fileHash(path.join(tmp,'source.blend'))}}:{}),glb:{path:'preview.glb',sha256:fileHash(path.join(tmp,'preview.glb'))}};
    write(path.join(tmp,'location.json'),m);fs.renameSync(tmp,dir);
  }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e;}
  return {manifest:path.join(dir,'location.json'),sha256:fileHash(path.join(dir,'location.json')),renderer:withBlender?'blender':'threejs'};
}
function physical(win,card){
  return win.STORY?.wholeSetVersion===1 && sheets.needsStaging(card) &&
    !(card.visual?.slide && !card.visual?.locationId && !card.locationId && !card.shot?.location &&
      win.SB_DOC?.assetSheetNotes?.locations);
}
function sitePin(win,card,dir,p,m,reviewed){
  const b=card.shot?.location;
  if(!m.site){
    if(physical(win,card))throw Error('whole_set_required: '+card.id+' needs a channel site, not a legacy set');
    return;
  }
  sites.assertPath(dir,p,m);
  sites.binding(m,b);
  const entries=win.SB_DOC?.locations?.filter(row=>row.id===m.id)||[];
  const entry=entries[0];
  if(entries.length!==1 || !entry.manifest || path.isAbsolute(entry.manifest) || path.resolve(dir,entry.manifest)!==p ||
      entry.manifestSha256!==b.manifestSha256 || entry.siteKey!==m.site.key)
    throw Error('whole_set_required: pin the channel manifest, manifestSha256 and siteKey on one sheet for '+m.id);
  for(const other of win.SCENES||[]){
    const pin=other.shot?.location;
    if(pin?.id===m.id && pin.manifestSha256!==b.manifestSha256)
      throw Error('whole_set_required: conflicting site revisions for '+m.id);
  }
  const conflict=require('./structure-contract.js').sceneGeography(win,card.scene).findings[0];
  if(conflict) throw Error(conflict.what);
  if(reviewed)sites.verify(m,p,siteIO,true);
}
// Legacy channel sheets register a particular Blender revision. A folder full of
// episode studies is not a registry. Keep these rows out of v2 reservations.
function legacyInventory(root,boardSheets=[],dir,inspect=true){
  if(!root || !fs.existsSync(root))return [];
  const rows=[];
  for(const entry of fs.readdirSync(root,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    if(!entry.isDirectory())continue;
    const id=entry.name,folder=path.join(root,id),file=path.join(folder,'background.json');
    const registered=boardSheets.find(row=>row.id===id && row.manifest && (row.sheetPath || row.panels || row.siteKey));
    let sheet={id};
    try{
      if(fs.existsSync(file))sheet=read(safe(folder,'background.json'));
      else if(registered)sheet={...registered,manifest:path.relative(folder,path.resolve(dir,registered.manifest))};
      else continue;
      if(!sheet.manifest)continue;
      const manifest=safe(folder,sheet.manifest),spec=read(manifest);
      if(spec.schemaVersion===2 || !spec.assets?.blend)continue;
      const m=inspect?load(manifest):spec,manifestSha256=fileHash(manifest);
      if(sheet.id!==id || m.id!==id || manifest!==path.join(folder,'v'+m.revision,'location.json') ||
        (sheet.manifestSha256 && sheet.manifestSha256!==manifestSha256))throw Error('inconsistent sheet or revision');
      const site={legacy:true,id,name:sheet.name||m.name,revision:m.revision,manifest,manifestSha256,
        sheetSha256:digest(sheet),sourceBlend:safe(path.dirname(manifest),m.assets.blend.path),sourceSha256:m.assets.blend.sha256,
        cameras:Object.keys(m.cameras),states:Object.keys(m.states)};
      rows.push({site,sheet});
    }catch(error){
      // A damaged related sheet needs attention. Other sets remain usable.
      rows.push({id,sheet:sheet||{id},error:error.message});
    }
  }
  return rows;
}
function legacySites(root){
  return legacyInventory(path.resolve(root)).flatMap(row=>row.site?[row.site]:[]);
}
// A v2 revision owns its own registration, even without a background sheet.
// Check the heavy Blender and survey files only after matching this shot.
function wholeInventory(root,rows){
  const matches=[];
  const catalogue=sites.catalogue(root,(manifest,error)=>{
    const id=path.basename(path.dirname(path.dirname(manifest)));
    matches.push({id,sheet:{id},error:error.message});
  });
  for(const row of catalogue){
    const {id,key,aliases,manifest}=row;
    const sheet={id,siteKey:key,aliases};
    try{
      const m=read(safe(root,path.relative(root,manifest)));
      const board=rows.find(entry=>entry.id===id);
      const background=path.join(root,id,'background.json');
      const disk=fs.existsSync(background)?read(safe(root,path.relative(root,background))):null;
      const sources=[m,m.site,board,disk].flatMap(item=>item?.research?.sources||[]);
      sheet.research={sources};
      const site={...row,legacy:false,manifestSha256:fileHash(manifest),sheetSha256:digest(sheet)};
      matches.push({site,sheet});
    }catch(error){matches.push({id,sheet,error:error.message});}
  }
  return matches;
}
function channelStudies(win,dir,marksOnly=false){
  const base=path.resolve(dir);
  if(path.basename(path.dirname(path.dirname(base)))!=='episodes')return {sites:[]};
  const root=path.resolve(base,'../../../assets/locations'),episode=path.basename(path.dirname(base));
  const rows=win.SB_DOC?.locations||[];
  const sites=marksOnly?[]:[...legacyInventory(root,rows,base,false),...wholeInventory(root,rows)];
  // Some old boards lost a binding during a rewrite. The episode's own
  // studies may still register both a camera and an opening state for it.
  let marks;
  function studiesForShot(shotId){
    if(!marks){
      marks=new Map();
      for(const row of rows){
        if(!row.id?.startsWith(episode+'-') || !row.manifest)continue;
        const manifest=path.resolve(base,row.manifest);
        try{
          const spec=read(safe(root,path.relative(root,manifest)));
          if(spec.id!==row.id || spec.schemaVersion!==1 || !spec.assets?.blend ||
            manifest!==path.join(root,row.id,'v'+spec.revision,'location.json'))continue;
          for(const key of Object.keys(spec.cameras)){
            if(Object.hasOwn(spec.states,key+'_start'))marks.set(key,[...(marks.get(key)||[]),row.id]);
          }
        }catch{continue;}
      }
    }
    return marks.get(shotId)||[];
  }
  return {sites,studiesForShot};
}
function studyOptions(win,index,dir,inventory=channelStudies(win,dir),inspect=true){
  const card=win.SCENES[index],b=card.shot?.location;
  const scene=win.STRUCTURE?.scenes?.find(row=>row.no===card.scene);
  const ids=[b?.id,card.visual?.locationId,card.locationId,scene?.locationId].filter(Boolean);
  if(!ids.length && inventory.sites.length)ids.push(...inventory.studiesForShot(card.id));
  const sheets=[...(win.SB_DOC?.locations||[]),...inventory.sites.map(row=>row.sheet)].filter(row=>ids.includes(row.id));
  const aliases=sheet=>Array.isArray(sheet.aliases)?sheet.aliases:[];
  const normalize=value=>typeof value==='string'?value.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,''):'';
  const keys=new Set([...ids,...sheets.flatMap(row=>[row.siteKey,...aliases(row)])].map(normalize).filter(Boolean));
  const originals=sheet=>Array.isArray(sheet.research?.sources)?sheet.research.sources.map(source=>source?.originalUrl).filter(Boolean):[];
  const images=new Set(sheets.flatMap(originals));
  const selected=b?.manifest?{id:b.id,revision:b.revision,manifest:path.resolve(dir,b.manifest),manifestSha256:b.manifestSha256}:null;
  const candidates=[];
  for(const item of inventory.sites){
    const {site,sheet,id,error}=item;
    const key=[site?.id||id,sheet.siteKey,...aliases(sheet)].find(value=>keys.has(normalize(value)));
    const originalUrl=originals(sheet).find(url=>images.has(url));
    // Shared research flags a possible conflict for human review. It never
    // establishes that two locations are the same, or authorizes a rebind.
    if(!key && (!originalUrl || (sheet.siteKey && sheets.some(row=>row.siteKey && row.siteKey!==sheet.siteKey))))continue;
    if(error)throw Error('legacy_site_required: inspect '+id+' for '+card.id+' ('+error+')');
    if(inspect && !item.checked){
      const m=load(site.manifest),source=m.assets.master||m.assets.blend;
      Object.assign(site,{sourceBlend:safe(path.dirname(site.manifest),source.path),sourceSha256:source.sha256,
        cameras:Object.keys(m.cameras),states:Object.keys(m.states)});
      item.checked=true;
    }
    if(site.manifest===selected?.manifest && site.manifestSha256===selected.manifestSha256)continue;
    candidates.push({...site,evidence:key?{key}:{originalUrl}});
  }
  const basis=digest({shotId:card.id,selected,candidates});
  return {selected,candidates,basis};
}
function legacyPhysical(card){
  const routing=require('./render-routing.js');
  return sheets.needsStaging(card) && !card.visual?.slide && card.visual?.source!=='stock' && routing.isDirectedCard(card);
}
function hasStudyCandidate(win,card,dir){
  if(card.shot?.location?.manifest || !legacyPhysical(card))return false;
  try{
    const scene=win.STRUCTURE?.scenes?.find(row=>row.no===card.scene);
    if(!(card.shot?.location?.id || card.visual?.locationId || card.locationId || scene?.locationId))
      return !!channelStudies(win,dir,true).studiesForShot?.(card.id).length;
    const inventory=channelStudies(win,dir);
    if(!inventory.sites.length)return false;
    return studyOptions({...win,SCENES:[card]},0,dir,inventory,false).candidates.length>0;
  }catch{return true;}
}
function studyEvidence({selected,candidates,basis}){
  return {basis,selected,candidates:candidates.map(({id,revision,manifest,manifestSha256,sheetSha256,sourceSha256,evidence})=>
    ({id,revision,manifest,manifestSha256,sheetSha256,sourceSha256,evidence}))};
}
function selectStudy(win,index,dir,{manifestSha256,basis,reason}){
  const options=studyOptions(win,index,dir),b=win.SCENES[index].shot?.location;
  if(!options.candidates.length || !options.selected || b.zoneId || physical(win,win.SCENES[index]) ||
     basis!==options.basis || manifestSha256!==b.manifestSha256 || !reason?.trim())
    throw Error('legacy_site_required: inspect current sites for this shot and give the author’s reason for keeping the bound study');
  const m=load(options.selected.manifest);
  assert(C.bindingErrors(b,m));
  if(m.site || fileHash(options.selected.manifest)!==manifestSha256)throw Error('legacy_site_required: rebind the changed study');
  b.studyChoice={...studyEvidence(options),reason:reason.trim()};
  return b.studyChoice;
}
function requireTravel(win,s,b,camera=b?.camera){
  if(!b)return;
  const scene=win.STRUCTURE?.scenes?.find(row=>row.no===s.scene);
  const plan=require('./scene-direction.js').plannedCamera(scene,s);
  const tracking=plan?.route?.amplitude!=='micro' && ['camera.follow','camera.reverse-tracking','camera.side-tracking'].includes(plan?.id);
  const view=s.visual?.camera?.view;
  const actors=b.blocking?.actors||[];
  const moving=new Set(actors.filter(a=>a.travel===true).map(a=>a.id));
  if(tracking && view?.subjectType==='person' && view.subjectId)moving.add(view.subjectId);
  const place=b.zoneId?b.id+'/'+b.zoneId:b.continuityGroup||b.id;
  for(const change of win.SB_DOC?.spatialContinuity?.places?.[place]?.changes?.[s.id]||[]){
    if(change.kind==='move' && ['middle','end'].includes(change.phase))moving.add(change.actor);
  }
  // Count intermediate excursions, including a return to the opening mark.
  const travels=points=>points.some(p=>p?.position?.some((v,i)=>Math.abs(v-points[0]?.position?.[i])>1e-6));
  for(const id of moving){
    const actor=actors.find(a=>a.id===id),via=b.staging?.actors?.find(a=>a.id===id)?.via||[];
    if(!travels([actor?.start,...via,actor?.end]))
      throw Error('stationary_travel: '+s.id+' needs a measured position change for '+id+' at an intermediate or closing mark');
  }
  const keys=b.staging?.camera||(camera && [camera,camera.end]);
  if(keys && (tracking || new Set(b.route).size>1) && !(keys.length>1 && keys[0].fromShot) && !travels(keys))
    throw Error('stationary_travel: '+s.id+' needs a measured camera path');
}
function requireSites(win,dir,ids){
  const cache=new Map();
  let inventory;
  for(const [index,s] of (win.SCENES||[]).entries()){
    if(ids && !ids.includes(s.id))continue;
    const b=s.shot?.location;
    if(!physical(win,s) && !b?.zoneId){
      if(!b?.manifest && !legacyPhysical(s))continue;
      inventory??=channelStudies(win,dir);
      if(inventory.sites.length || b?.studyChoice){
        const options=studyOptions(win,index,dir,inventory);
        const {reason,...saved}=b?.studyChoice||{};
        if((options.candidates.length || b?.studyChoice) && (!options.selected || !options.candidates.length ||
          !reason?.trim() || digest(saved)!==digest(studyEvidence(options))))
          throw Error('legacy_site_required: '+s.id+' inspect sites with board and shotId. Bind the shared location or select_study with a reason. Ask the owner if unclear.');
        if(b?.studyChoice){
          const p=options.selected.manifest;
          if(!cache.has(p))cache.set(p,load(p));
          assert(C.bindingErrors(b,cache.get(p)));
          if(fileHash(p)!==b.manifestSha256)throw Error('legacy_site_required: rebind the changed study');
        }
      }
      requireTravel(win,s,b);
      continue;
    }
    if(!b?.manifest || path.isAbsolute(b.manifest) || !b.zoneId)
      throw Error('whole_set_required: bind '+s.id+' to a reviewed site and zone');
    const p=path.resolve(dir,b.manifest);
    if(!cache.has(p))cache.set(p,load(p));
    const m=cache.get(p);
    if(!m.site || fileHash(p)!==b.manifestSha256)throw Error('whole_set_required: changed or legacy set for '+s.id);
    assert(C.bindingErrors(b,m));
    sitePin(win,s,dir,p,m,true);
    requireTravel(win,s,b,b.camera||m.cameras[b.cameraId]);
    if(!b.staging?.camera?.some(k=>k.fromShot))sites.checkCamera(m,b,b.camera||m.cameras[b.cameraId]);
  }
}
function context(win,index,dir,stage){
  const s=win.SCENES?.[index];let b=s?.shot?.location;if(!b)return null;
  const scene=win.STRUCTURE?.scenes?.find(scene=>scene.no===s.scene);
  // A board may reference the channel library outside storyboard/, but the path must be explicit.
  if(typeof b.manifest!=='string'||path.isAbsolute(b.manifest))throw new Error('location manifest must be relative to storyboard');
  const p=path.resolve(dir,b.manifest),m=load(p);assert(C.bindingErrors(b,m));
  if(fileHash(p)!==b.manifestSha256)throw new Error('location manifest changed; bind an explicit revision');
  sitePin(win,s,dir,p,m,false);
  let camera=b.camera||m.cameras[b.cameraId];
  if(m.site && !b.camera && win.FORMAT) {
    // Reproject the actual camera for this board instead of resizing a surveyed still.
    const wide=win.FORMAT==='youtube-long-16x9';
    camera={...camera,width:wide?640:360,height:wide?360:640};
  }
  const sheetModels=b.staging?sheets.sources(b.staging,dir):[];
  let waypoints=[],openingBounds,guideMarks,derivedMove=false;
  const guideIndices=[];
  if(b.staging){
    if(stage==='animatic')sheets.validateCameraKeys(b.staging.camera);
    const side=camera,cast=openingCast(s);
    const view=s.visual?.camera?.view;
    const actors=openingActors(b,sheetModels);
    let openingReference, openingAnchor = null;
    const opening=()=>openingReference??=shotCamera(m,{zoneId:b.zoneId,stateId:b.stateId,actors,cast,size:s.shot?.size,angle:s.shot?.angle,
      rollDeg:s.visual?.camera?.rollDeg, framing:s.shot?.framing,
      width:side.width,height:side.height,side,mustShow:b.mustShow,viewpoint:shotViewpoint(s),
      view,backgroundView:s.visual?.camera?.backgroundView,propSubject:openingProp(view,b.staging,sheetModels),
      lensMm:s.visual?.camera?.lensMm});
    let keys=b.staging.camera.map(key=>{
      if(!key.fromShot)return key;
      if(s.timeline?.framing&&!s.shot?.size&&!s.visual?.camera?.view)
        throw new Error('blender_camera_direction: '+s.id+' has text-only framing. Set its shot size and angle or supply a measured opening camera.');
      const {position,target,lensMm,rollDeg}=opening().camera;
      const resolvedRoll=key.rollDeg!==undefined?key.rollDeg:rollDeg;
      const shifted=applyFromShotComposition({s,side,actors,cast,view,position,target,lensMm,rollDeg:resolvedRoll});
      if(shifted){openingAnchor=shifted.anchor;return {at:0,position,target:shifted.target,lensMm,...(resolvedRoll!==undefined?{rollDeg:resolvedRoll}:{})};}
      return {at:0,position,target,lensMm,...(resolvedRoll!==undefined?{rollDeg:resolvedRoll}:{})};
    });
    // A micro dolly travels the distance its scale implies, eased at both ends: the subject is `scale` times its opening size at the landing.
    // A shot that states its own move keeps two or more authored keys, so a saved preview stays valid.
    const direction=require('./scene-direction.js'), own=!!direction.statedCameraWork(s);
    const micro=own?direction.plannedCamera(scene,s)?.route:scene?.directionDefaults?.cameraMoves?.find(r=>r.pictureBeat===s.pictureBeat);
    const microDolly=direction.microDolly(micro);
    const eased=micro?.amplitude==='micro'&&(keys.length===1||microDolly&&!own);
    if(eased){
      derivedMove=true;
      const {position,target}=keys[0], offset=position.map((v,i)=>v-target[i]);
      let end;
      if(microDolly && openingAnchor){
        const nextPos=openingAnchor.map((v,i)=>Math.round((v+(position[i]-v)/micro.scale)*1000)/1000);
        const shift=nextPos.map((v,i)=>v-position[i]);
        end={position:nextPos,target:target.map((v,i)=>Math.round((v+shift[i])*1000)/1000)};
      } else {
        end={position:target.map((v,i)=>v+offset[i]/micro.scale)};
      }
      if(!microDolly){
        // A micro truck with only its opening staged slides 4% of the subject distance sideways with its aim; a handheld frame drifts 1% around a fixed aim.
        const handheld=micro.technique==='camera.handheld', reach=Math.hypot(...offset)*(handheld?.01:.04), ground=Math.hypot(offset[0],offset[1]);
        const side=ground>1e-6?[-offset[1]/ground*reach,offset[0]/ground*reach,0]:[reach,0,0];
        end={position:position.map((v,i)=>v+side[i]),...(handheld?{}:{target:target.map((v,i)=>v+side[i])})};
      }
      keys=[{...keys[0],at:0},{...keys[0],at:1,...end}];
    }
    b={...b,staging:{...b.staging,camera:keys,...(eased?{cameraInterpolation:'smooth'}:{})}};
    const pose=({position,target,lensMm,rollDeg})=>({position,target,lensMm,rollDeg:rollDeg??0});
    for(const key of keys)assert(C.cameraErrors({...camera,...pose(key)}));
    const issues=new Set();
    camera={width:camera.width,height:camera.height,...pose(keys[0]),end:pose(keys.at(-1))};
    const fromShot=s.shot.location.staging.camera[0].fromShot;
    if((!fromShot || stage==='animatic') && (view || s.visual?.camera?.backgroundView || b.mustShow.length ||
      s.shot.angle==='ground' || cast.some(id=>actors.some(a=>a.id===id)))){
      openingBounds=checkMeasuredOpening(s,camera,opening().camera,actors,
        fromShot ? new Set() : issues, { strictBearing: stage === 'bind' });
    }
    waypoints=sheets.checkCamera(scene,s,keys,issues);
    if(require('./shot-moments.js').composed(win) && s.moments) {
      const moments = require('./shot-moments.js');
      const {frames} = moments.timing(s,scene,win.STORY.language);
      const samples = moments.samplePositions(s,frames);
      for (const [i,g] of (s.visual?.guideFrames||[]).entries()) {
        if(g.cameraAnchor || g.triggers?.includes('opening') || !g.momentIds?.length) continue;
        waypoints.push({guideFrame:i+1,at:samples.get(i+1)});
      }
    }
    // Only new staging needs to resolve implicit openings. Older signed previews
    // can still use the original mark list in signature().
    const guides=new Set();
    if(stage)guideMarks=guideSubjects({s,b,m,waypoints,scene},true,guides,guideIndices);
    if(issues.size || guides.size){
      const ref=openingReference?.camera;
      const advice=stage==='bind' && !guides.size && !derivedMove && openingBounds &&
        bindRepair({win,s,b,m,scene,camera},ref,actors,openingBounds);
      throw new Error('blender_camera_direction: '+s.id+' ['+(stage||'opening')+'] '+[...issues,...guides].join('\n')+
        (ref?' '+referenceText(ref):'')+
        (advice?'\nBind checks only. Blender pending. Replace staging.camera with bindCamera='+JSON.stringify(advice):''));
    }
  }
  requireTravel(win,s,b,camera);
  const ratio=win.FORMAT==='youtube-long-16x9'?16/9:9/16;
  if(win.FORMAT&&Math.abs(camera.width/camera.height-ratio)>.002)throw new Error('location camera aspect differs from episode FORMAT');
  const zones=m.site?sites.checkCamera(m,b,camera):[];
  const resolved=C.resolvedObjects(m,b.stateId);
  if(b.mustShow.some(id=>resolved.find(o=>o.id===id)?.visible===false))throw new Error('mustShow landmark hidden by location state');
  const spaces=win.SB_DOC?.spatialContinuity?.places;
  const room=spaces?.[b.zoneId ? b.id+'/'+b.zoneId : b.continuityGroup || b.id];
  const incoming=b.staging && room ? require('./spatial-continuity.js').incomingState(win,s) : undefined;
  return {s,b,m,p,camera,sheetModels,scene,waypoints,room,incoming,zones,openingBounds,guideMarks,guideIndices,derivedMove};
}
// What the set render holds, for the image prompt: inventory, state, invariants, landmarks and which proxy is whom.
// english keeps out any name in another script, which an image model may letter into the picture.
const foreign=v=>/(?!\p{Script=Latin})\p{L}/u.test(v);
function locationPrompt(m,b,phase,english=false,composition=true){
  const stateId=phase==='end'?(b.endStateId||b.stateId):b.stateId,keep=v=>!english||!foreign(v);
  const zone=phase==='end' ? b.route?.at(-1)||b.zoneId : b.zoneId;
  const inventory=[...new Set(C.resolvedObjects(m,stateId).filter(o=>o.visible!==false &&
    (!zone || (o.zoneId===zone && !['roof','floor','wall','detail'].includes(o.role)) || b.mustShow?.includes(o.id))).map(o=>o.label))].filter(keep),invariants=m.invariants.filter(keep),state=m.states[stateId].label;
  return [zone ? 'Use the Blender guide for framing, scale, depth and occlusion. Preserve the openings, clearances and visible silhouettes. Take colour, materials and lighting from the shot direction and photographic references.' :
    composition?'Keep exactly the supplied location composition and object inventory. Surface texture polish may not add plants, furniture, art, openings or props.'
    :'Preserve the location object inventory and world layout while following the planned closing camera. Surface texture polish may not add plants, furniture, art, openings or props.',
    zone?`Camera zone: ${zone}. Only show fixtures in view.`:'',inventory.length?`Visible set inventory: ${inventory.join(', ')}.`:'',`Location ${keep(m.name)?m.name:m.id}, revision ${m.revision}.`,keep(state)?`State: ${state}.`:'',
    zone?'':'The location reference controls architecture, fixed objects, materials and their spatial relationships.',invariants.length?`Preserve: ${invariants.join('; ')}.`:'',
    b.mustShow?.length?`Required landmarks: ${b.mustShow.join(', ')}.`:'',C.blockingPrompt(b.blocking,phase)].filter(Boolean).join(' ');
}
// A person who enters during a move belongs to the shot but does not widen its opening crop.
function openingCast(s){
  const cast=[...(require('./structure-contract.js').castOf(s)||[]),...(s.visual?.bystanders||[])];
  const {entersLater}=require('./shot-moments.js');
  return cast.filter(id=>!entersLater(s,id));
}
function openingSubjects(s){
  const view=s.visual?.camera?.view,size=s.shot?.size,frame=PERSON_SPAN[size]?size:COMPOSED[size]||'ms';
  const cast=openingCast(s);
  const observer=view?.viewerId,mode=view?.mode||shotViewpoint(s)||(s.shot?.angle==='over'?'ots':size);
  const detail=view?.target || ['object','detail'].includes(view?.subjectType) || s.shot?.cutRole==='insert' || size==='insert';
  const attention=view?.subjectId||(!detail&&cast.find(id=>id!==observer));
  const ids=detail || ['ots','pov'].includes(mode)?[attention]:[view?.subjectId,...cast];
  const landmarks=s.shot?.location?.mustShow||[];
  return [...new Set([...ids,...landmarks].filter(id=>id&&id!==observer))].map(id=>({
    id,bodySpan:PERSON_SPAN[frame],detail:id===attention?view?.target:undefined,
    fullBody:!detail&&['fs','ws','ls','els'].includes(frame)&&cast.includes(id)
  }));
}
// A portrait must contain the width of the people the opening promises.
// An observer's shoulder, an insert or a face detail can run out of frame.
function portraitFit(ctx){
  const {s,b,camera}=ctx;
  if(camera.width>=camera.height || ['cu','choker','ecu','reaction','insert'].includes(s.shot.size) ||
    s.shot.cutRole==='insert')return;
  if(require('./shot-view.js').detailOnly(s))return;
  const {guideShowsActor}=require('./shot-moments.js');
  const view=s.visual?.camera?.view;
  const span=COMPOSED[s.shot.size]||s.shot.size;
  const full=['fs','ws','ls','els'].includes(span);
  const opening=s.visual?.guideFrames?.find(g=>g.cameraAnchor==='start'||g.triggers?.includes('opening'));
  const actors=openingSubjects(s).filter(({id})=>b.blocking?.actors?.some(a=>a.id===id)
    && (!opening?.visibleSubjects || guideShowsActor(opening,id))
    && !s.visual?.characterInputs?.some(a=>a.character===id && (a.visibility==='hands_only' || view?.target && a.visibility==='body_only'))
    && !b.staging.actors.find(a=>a.id===id)?.sideCropReason?.trim())
    .map(({id,fullBody})=>({id,fullBody:fullBody || (full && id===view?.subjectId)}));
  if(actors.length){
    const fr=s.shot?.framing;
    const h=fr?.subjectPlacement?.horizontal;
    const edgePinned=fr?.balance==='short_sided' || h==='far-left' || h==='far-right';
    const leftMargin=edgePinned && (h==='far-left' || h==='left-third') ? 0 : .05;
    const rightMargin=edgePinned && (h==='far-right' || h==='right-third') ? 0 : .05;
    const topMargin=['tight','oppressive','cropped'].includes(fr?.headroom) ? 0 : .05;
    return {margin:.05, ...(leftMargin!==.05?{leftMargin}:{}), ...(rightMargin!==.05?{rightMargin}:{}), ...(topMargin!==.05?{topMargin}:{}), actors};
  }
}
// A shot may change scale mid-move. Its opening size cannot describe every marked composition.
function guideFraming(guide,ids,regions,focus,fail){
  if(!guide)return;
  if(guide.framing)return guide.framing;
  const picture=String(guide.picture||'').toLowerCase();
  const sizes=[
    ['ecu',/\bextreme close[ -]?up\b/],['mcu',/\bmedium close[ -]?up\b|\bchest[ -]up\b/],
    ['choker',/\b(?:tight close[ -]?up|choker)\b/],['cu',/\bclose[ -]?up\b|\bfills? (?:the )?frame\b/],
    ['els',/\bextreme (?:long|wide) shot\b/],['ws',/\b(?:wide|long) shot\b/],
    ['fs',/\b(?:full[ -](?:body|length)|full shot|head to toe)\b/],
    ['mfs',/\b(?:medium full shot|knees?[ -]up)\b/],['ms',/\b(?:medium shot|waist[ -]up)\b/],
  ];
  const size=sizes.find(([,pattern])=>pattern.test(picture))?.[0];
  if(!size)return;
  const subjects=[...new Set(regions.map(r=>r.actor))];
  const subjectId=subjects.length===1?subjects[0]:ids.includes(focus)?focus:ids.length===1?ids[0]:undefined;
  if(!subjectId)return fail('needs a subject for this guide framing.');
  const position=picture.match(/\b(?:screen[ -]|frame[ -])(left|right)\b/)?.[1] ||
    picture.match(/\b(left|right) third\b/)?.[1] || (/\bcent(?:er|re)(?:ed|d)\b/.test(picture)?'center':undefined);
  return {subjectId,size,...(position?{position}:{})};
}
function guideSubjects(ctx,implicitOpening=true,findings,indices){
  const {s,b,m,waypoints,scene}=ctx;
  const known=new Set([...(b.blocking?.actors||[]).map(a=>a.id),...b.staging.props.map(p=>p.id),...m.objects.map(o=>o.id)]);
  const route=scene?.directionDefaults?.cameraMoves?.find(r=>r.pictureBeat===s.pictureBeat);
  const guideMarks=[];
  function named(text){
    const clauses=String(text||'').toLowerCase().split(/[.;!?]|\b(?:while|but|as)\b/);
    return [...known].filter(id=>clauses.some(clause=>{
      const words=' '+clause.replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
      return words.includes(' '+id.toLowerCase().replace(/[-_]/g,' ')+' ') &&
        !/\b(?:off[ -]?screen|out of (?:the )?(?:frame|view)|leaves? (?:the )?frame|no longer visible)\b/.test(clause);
    }));
  }
  const rigs=new Map(b.staging.actors.map(actor=>[actor.id,actor]));
  function picturedRegions(guide,ids){
    if(!guide)return [];
    if(guide.visibleRegions)return guide.visibleRegions;
    const regions=[];
    for(const clause of String(guide.picture||'').toLowerCase().split(/[.;!?]|\b(?:while|but|as)\b/)){
      if(/\b(?:off[ -]?screen|out of (?:the )?(?:frame|view)|eye[ -]line|over[ -]the[ -]shoulder)\b/.test(clause))continue;
      const parts=[];
      if(/\bface(?:\s+(?:is|in|fills?|turns?|remains?|stays?|moves?|at|between)|[,.]|$)|(?:['’]s|his|her|their|the)\s+face\b/.test(clause))parts.push('face');
      if(/\bhead\b/.test(clause))parts.push('head');
      if(/\b(?:eyes?|eyebrows?)\b/.test(clause))parts.push('eyes');
      if(/\b(?:mouth|lips?|smiles?|grins?)\b/.test(clause))parts.push('mouth');
      if(/\b(?:chest|torso)\b/.test(clause))parts.push('chest');
      if(/\b(?:boots?|feet|foot)\b/.test(clause))parts.push('feet');
      if(!parts.length)continue;
      const people=ids.filter(id=>rigs.has(id));
      const owners=named(clause).filter(id=>people.includes(id));
      if(!owners.length){
        const focus=s.visual?.camera?.view?.subjectId;
        if(people.length===1)owners.push(people[0]);
        else if(people.includes(focus))owners.push(focus);
      }
      const center=/\b(?:centered|centred|(?:in|at) (?:the )?(?:center|centre))\b/.test(clause);
      for(const actor of owners)for(const part of parts)regions.push({actor,part,...(center?{center:true}:{})});
    }
    return regions;
  }
  function mark(at,guide,caption,fallback,index){
    const fail=message=>{
      if(!findings)throw Error('blender_camera_direction: '+s.id+' '+message);
      findings.add('[guide] guide '+index+' '+message);
    };
    if(guide?.visibleSubjects?.length===0 && !guide.visibleHands?.length && !guide.visibleRegions?.length && !guide.framing)return;
    let ids=guide?.visibleSubjects??named(caption);
    const contactHands=[],contactProps=[];
    for(const prop of b.staging.props){
      const i=prop.keys.findIndex(k=>k.at===at);
      if(i<1)continue;
      const before=prop.keys[i-1],after=prop.keys[i];
      if(before.space==='hand' && after.space==='hand' && before.actor!==after.actor){
        contactHands.push({actor:before.actor,side:before.side},{actor:after.actor,side:after.side});
        contactProps.push(prop.id);
      }
    }
    if(!ids.length && guide && contactProps.length)ids=[...contactHands.map(h=>h.actor),...contactProps];
    if(!ids.length)ids=named(fallback);
    if(!ids.length && guide){
      ids=guide.framing?[guide.framing.subjectId]:guide.visibleHands?.map(h=>h.actor) || guide.visibleRegions?.map(r=>r.actor) || openingSubjects(s).map(subject=>subject.id);
      if(!ids.length)fail('has no identifiable subject. Set visibleSubjects to the pictured IDs or [] for an empty frame.');
    }
    let hands=guide?.visibleHands;
    if(!hands && guide && /\b(hands?|wrists?|palms?|fingers?)\b/i.test(caption)){
      if(contactHands.length)hands=contactHands.filter(h=>ids.includes(h.actor) || contactProps.some(id=>ids.includes(id)));
      else {
        const owners=named(caption).filter(id=>rigs.has(id)&&ids.includes(id));
        const focus=s.visual?.camera?.view?.subjectId;
        if(!owners.length && ids.includes(focus) && rigs.has(focus))owners.push(focus);
        if(!owners.length && ids.filter(id=>rigs.has(id)).length===1)owners.push(ids.find(id=>rigs.has(id)));
        const side=caption.match(/\b(left|right)\s+(?:hand|wrist|palm|finger)\b/i)?.[1].toLowerCase();
        hands=owners.map(actor=>{
          const staged=rigs.get(actor).hands||[];
          return {actor,side:side||(staged.length===1?staged[0].side:'either')};
        });
      }
    }
    for(const id of ids)if(!known.has(id))fail('has an unstaged guide subject '+id+'. Bind its actor, prop or landmark.');
    for(const h of hands||[])if(!rigs.has(h.actor))fail('hand requires a staged character rig for '+h.actor+'.');
    const regions=picturedRegions(guide,ids);
    for(const r of regions)if(!rigs.has(r.actor))fail('requires a staged character for '+r.actor+' '+r.part+'.');
    const framing=guideFraming(guide,ids,regions,s.visual?.camera?.view?.subjectId,fail);
    if(framing && !known.has(framing.subjectId))fail('crop needs a staged subject '+framing.subjectId+'.');
    if(!ids.length && !hands?.length && !regions.length)return;
    // Guide indices are diagnostics only. Keep them out of signed render inputs.
    indices?.push(index);
    guideMarks.push({at,ids:[...new Set(ids)],...(hands?.length?{hands}:{}),...(regions.length?{regions}:{}),
      ...(framing?{framing:{...framing,bodySpan:PERSON_SPAN[framing.size]}}:{}),
      ...(hands?.length && contactProps.length?{contact:[...contactProps,...contactHands.map(h=>h.actor)]}:{})});
  }
  const guides=s.visual?.guideFrames||[];
  for(const [i,g] of guides.entries()){
    const isStart=g.cameraAnchor==='start'||(implicitOpening&&!g.cameraAnchor&&g.triggers?.includes('opening'));
    const at=isStart?0:g.cameraAnchor==='end'?1:waypoints.find(w=>w.guideFrame===i+1)?.at;
    if(at!==undefined || findings && g.cameraAnchor==='via')mark(at,g,g.picture,route?.target,i+1);
  }
  if(!guides.some(g=>g.cameraAnchor==='end') && (route || b.staging.camera.length>1))mark(1,null,route?.end||b.staging.landing,route?.target);
  return guideMarks;
}
// Another shot's marks in the same room cannot change this picture. Sign the place
// itself, this shot's entries and the state it inherits, which stands in for the first
// marks. Keep any other field whole, and the whole room when that state is unsettled.
function placeScope({s,room,incoming}){
  if(!incoming?.settled)return {...room,scope:'room',incoming};
  const own=rows=>rows && Object.hasOwn(rows,s.id) ? rows[s.id] : null;
  return {...room,scope:'shot',actors:null,incoming:incoming.roster,
    changes:own(room.changes),cameras:own(room.cameras),focusMarks:own(room.focusMarks)};
}
// Older renders signed the whole room, or an opening guide without an anchor as card
// text only. Keep those readings while the original fingerprint, layout (including
// hands, regions and framing) and frame evidence all match. A new render signs its own scope.
function savedReading(ctx){
  const preview=ctx.s.visual?.stagingPreview;
  if(!ctx.b.staging || !preview?.renderKey || preview.evidenceKey!==renderEvidence(preview) || preview.layoutKey!==layout.layoutKey(ctx.s,preview))return;
  const unanchored=ctx.s.visual.guideFrames?.some(g=>!g.cameraAnchor&&g.triggers?.includes('opening'));
  for(const measured of unanchored?[true,false]:[true]){
    let marks;
    // The current measurement can refuse a subject that an older render accepted.
    try{marks=guideSubjects(ctx,measured);}catch{continue;}
    for(const room of [placeScope,...(ctx.room?[whole=>whole.room]:[])])
      if(renderSignature(ctx,marks,room)===preview.fingerprint)return {measured,scoped:room===placeScope};
  }
}
function signature(ctx){
  return savedReading(ctx) ? ctx.s.visual.stagingPreview.fingerprint : renderSignature(ctx);
}
// An edit elsewhere in a room strands a preview that signed all of it. Carry that evidence to the
// shot's own scope only while the board before the edit still proves it: the exact old signature,
// the same scoped inputs, report, layout and files. Anything less stays stale and is staged again.
// `pinned(board,card,key)` tells whether a finished picture still answers for its guide.
function carryStaging(before,next,dir,pinned){
  const places=board=>JSON.stringify(board.SB_DOC?.spatialContinuity?.places ?? null), carried=new Map();
  if(places(before)===places(next))return [];
  for(const [index,card] of (next.SCENES??[]).entries()){
    const oldIndex=(before.SCENES??[]).findIndex(s=>s.id===card.id), was=before.SCENES?.[oldIndex], old=was?.visual?.stagingPreview;
    const {location}=card.visual ?? {};
    // A separate location render signs its own report with this fingerprint.
    if(!old?.renderKey || JSON.stringify(old)!==JSON.stringify(card.visual?.stagingPreview) ||
       location?.spatial || location?.receipt || location?.approval || location?.compositionReceipt || card.visual.video?.previz?.locationBinding)continue;
    try{
      const prior=context(before,oldIndex,dir), reading=savedReading(prior), clips=old.clip?'all':'none';
      if(!reading || reading.scoped || !currentPreview(prior,dir,old.fingerprint,old.frames,old.fps,clips))continue;
      const now=context(next,index,dir), scope=ctx=>renderSignature(ctx,guideSubjects(ctx,reading.measured)), fingerprint=scope(now);
      if(scope(prior)!==fingerprint)continue;
      const signed=record=>record?.fingerprint===old.fingerprint ? {...record,fingerprint} : record;
      const visual={...card.visual,stagingPreview:{...signed(old),carriedFrom:old.fingerprint}};
      for(const key of ['location','locationFrame'])if(visual[key])visual[key]=signed(visual[key]);
      const moved={...card,visual}, board={...next,SCENES:next.SCENES.with(index,moved)};
      if(!currentPreview({...now,s:moved},dir,fingerprint,old.frames,old.fps,clips))continue;
      if(visual.stagedPictures)visual.stagedPictures=Object.fromEntries(Object.entries(visual.stagedPictures).map(([key,pin])=>{
        if(!pinned(before,was,key))return [key,pin];
        const probe={...moved,visual:{...visual,stagedPictures:{[key]:signed(pin)}}};
        return [key,pinned({...board,SCENES:board.SCENES.with(index,probe)},probe,key) ? signed(pin) : pin];
      }));
      carried.set(card.id,{from:old.fingerprint,fingerprint,card:moved});
    }catch{ /* Without a readable set there is no proof. */ }
  }
  if(!carried.size)return [];
  next.SCENES=next.SCENES.map(card=>carried.get(card.id)?.card ?? card);
  const reels=next.SB_DOC.stagingAnimatics;
  if(reels)next.SB_DOC={...next.SB_DOC,stagingAnimatics:Object.fromEntries(Object.entries(reels).map(([scope,reel])=>[scope,
    reel?.shots ? {...reel,shots:reel.shots.map(row=>{
      const kept=carried.get(row.shotId);
      return kept && row.fingerprint===kept.from ? {...row,fingerprint:kept.fingerprint} : row;
    })} : reel]))};
  return [...carried.keys()];
}
function geometrySceneDirection(defaults){
  if(!defaults||typeof defaults!=='object'||!Object.hasOwn(defaults,'lightingSpec'))return defaults;
  const {lightingSpec:_ls,...rest}=defaults;
  return rest;
}
function resolvedLightingForShot(win,ctx){
  const lc=require('./lighting-contract.js');
  const sceneCards=(win.SCENES||[]).filter(c=>c.scene===ctx.s.scene);
  const resolved=lc.resolveShotLighting(ctx.scene,sceneCards.length?sceneCards:[ctx.s],ctx.s.id);
  if(!resolved||!resolved.structured)return null;
  const startRig=lc.compileBlenderLightingRig(resolved,{phase:'start'});
  const endRig=resolved.spec?.inShotChange?.afterState
    ? lc.compileBlenderLightingRig(resolved,{phase:'after'}) : startRig;
  const lightingFingerprint=digest({startRig,endRig,fingerprint:signature(ctx)});
  return {resolved,startRig,endRig,lightingFingerprint};
}
function readLightStudyAssets(output,relative,lit){
  const reportFile=path.join(output,'lighting-report.json');
  const startFile=path.join(output,'light-study-start.png');
  const endFile=path.join(output,'light-study-end.png');
  const hasReport=fs.existsSync(reportFile);
  const hasStart=fs.existsSync(startFile);
  const hasEnd=fs.existsSync(endFile);
  if(!hasReport && !hasStart && !hasEnd)return null;
  return {
    fingerprint:lit?.lightingFingerprint,
    ...(hasReport?{report:relative+'/lighting-report.json',reportSha256:fileHash(reportFile)}:{}) ,
    ...(hasStart?{start:{path:relative+'/light-study-start.png',sha256:fileHash(startFile)}}:{}),
    ...(hasEnd?{end:{path:relative+'/light-study-end.png',sha256:fileHash(endFile)}}:{}),
  };
}
function currentLightStudy(record,dir,lit){
  const ls=record?.lightStudy;
  if(!ls||!lit||ls.fingerprint!==lit.lightingFingerprint)return false;
  if(!ls.start?.sha256||!fs.existsSync(safe(dir,ls.start.path))||fileHash(safe(dir,ls.start.path))!==ls.start.sha256)return false;
  if(ls.end?.sha256&&(!fs.existsSync(safe(dir,ls.end.path))||fileHash(safe(dir,ls.end.path))!==ls.end.sha256))return false;
  return true;
}
function renderSignature(ctx,marks,room=placeScope){return digest({...(ctx.b.staging?{staging:ctx.b.staging,portraitFit:portraitFit(ctx),openingSubjects:openingSubjects(ctx.s),
  guideSubjects:marks??guideSubjects(ctx),...(ctx.room?{room:room(ctx)}:{}),
  action:[ctx.s.summary,ctx.s.timeline?.action,ctx.s.visual?.action,ctx.s.performance,
    ctx.s.shot?.videoDesign?.before,ctx.s.shot?.videoDesign?.action,ctx.s.shot?.videoDesign?.after,
    ctx.s.shot?.videoDesign?.motion,ctx.s.visual?.frames?.endState,ctx.s.visual?.video?.promptSource?.action,
    ctx.s.visual?.video?.promptSource?.end,ctx.s.narration?.map(line=>[line.speaker,line.to,line.acting?.visual])],
  props:[ctx.s.visual?.props||[],ctx.s.visual?.frames?.endProps||[]],
  framing:[ctx.s.shot?.size,ctx.s.shot?.angle,ctx.s.shot?.composition,ctx.s.shot?.eyeline,ctx.s.shot?.space,
    ctx.s.shot?.arrangement,ctx.s.shot?.depth,ctx.s.shot?.coverage,ctx.s.shot?.lineNeutral,ctx.s.shot?.lineCrossing,ctx.s.timeline?.framing],
  locationId:[ctx.s.locationId,ctx.scene?.locationId,ctx.s.visual?.locationId||ctx.s.locationId||ctx.scene?.locationId||ctx.b.id],
  renderMode:ctx.scene?.render?.mode||ctx.s.shot?.render?.mode,stillCamera:ctx.s.shot?.render?.camera,
  ...(ctx.s.moments?{moments:require('./shot-moments.js').performanceMoments(ctx.s),waypoints:ctx.waypoints}:{}),
  scene:ctx.s.scene,pictureBeat:ctx.s.pictureBeat,techniques:ctx.s.shot?.techniques,sceneDirection:geometrySceneDirection(ctx.scene?.directionDefaults),
  beat:ctx.scene?.pictureBeats?.find(beat=>beat.key===ctx.s.pictureBeat),
  cast:[ctx.s.visual?.character,ctx.s.visual?.characters,ctx.s.visual?.bystanders,ctx.s.visual?.extras,ctx.s.visual?.expression],
  guides:ctx.s.visual?.guideFrames?.map(g=>[g.triggers,g.cameraAnchor,g.picture,g.visibleSubjects])}:{}),manifest:ctx.b.manifestSha256,zone:ctx.b.zoneId,route:ctx.b.route,state:ctx.b.stateId,camera:ctx.camera,mustShow:ctx.b.mustShow,continuity:ctx.b.continuityGroup||null,cameraDirection:ctx.s.visual?.camera||null,
  ...(ctx.b.blocking!==undefined?{blocking:ctx.b.blocking}:{}),...(ctx.b.endStateId?{endState:ctx.b.endStateId}:{})});}
function plan(win,index,dir,{ready=false}={}){
  const ctx=context(win,index,dir);if(!ctx)return null;
  const fingerprint=signature(ctx), r=ctx.s.visual?.location;
  const fresh=!!r&&r.fingerprint===fingerprint;
  if(ready&&!fresh)throw new Error('location references missing or stale; render this shot');
  if(fresh){for(const a of Object.values(r.frames||{})){if(fileHash(safe(dir,a.path))!==a.sha256)throw new Error('location reference bytes changed');}}
  if(fresh&&r.receipt){if(r.receipt.fingerprint!==fingerprint||fileHash(safe(dir,r.receipt.output.path))!==r.receipt.output.sha256)throw new Error('generated location output is stale or changed');}
  if(ready&&(!r.frames?.start||!r.frames?.end))throw new Error('location start/end references required');
  const previz=ctx.s.visual?.video?.previz;
  if(ready&&previz?.locationBinding){
    if(previz.locationBinding.fingerprint!==fingerprint)throw new Error('location previz is stale; rebuild it from the current set/camera/blocking');
    if(fileHash(safe(dir,previz.firstFrame))!==previz.locationBinding.frameSha256||fileHash(safe(dir,previz.clip))!==previz.sha256)throw new Error('location previz bytes changed; rebuild it');
  }
  let spatial=null;
  if(fresh&&r.spatial){
    const reportPath=safe(dir,r.spatial.path);
    if(fileHash(reportPath)!==r.spatial.sha256)throw new Error('location spatial bytes changed');
    spatial=read(reportPath);
    if(spatial.fingerprint!==fingerprint)throw new Error('location spatial report is stale');
  }
  const {m,b,camera}=ctx;
  const promptFor=phase=>locationPrompt(m,b,phase);
  return {id:m.id,name:m.name,revision:m.revision,manifestSha256:b.manifestSha256,stateId:b.stateId,state:m.states[b.stateId],states:m.states,camera,
    spatial,spatialAsset:fresh?r.spatial||null:null,
    fingerprint,fresh,approved:fresh&&r.approval?.fingerprint===fingerprint&&r.approval?.evidenceSha256===digest({frames:r.frames,renderer:r.renderer||null}),
    invariants:m.invariants,mustShow:b.mustShow,objects:C.resolvedObjects(m,b.stateId),baseObjects:m.objects,blocking:b.blocking||null,
    startActors:C.actorsAt(b.blocking,'start'),endActors:C.actorsAt(b.blocking,'end'),endStateId:b.endStateId||b.stateId,
    resultReview:fresh?r?.receipt?.review||null:null,
    resultImage:fresh?ctx.s.visual?.location?.receipt?.output?.path || null:null,
    glb:path.relative(dir,safe(path.dirname(ctx.p),m.assets.glb.path)),frames:fresh?r.frames:{},
    prompt:promptFor('start'),endPrompt:promptFor('end')};
}
function bindingFor(win,dir,{manifest,stateId,endStateId,cameraId,zoneId,route,mustShow=[],continuityGroup,continuityBreak,blocking,assetRoot,staging}){
  if(!manifest)throw Error('bind requires a manifest');
  const p=path.resolve(manifest),m=load(p);
  const b={...(zoneId?{zoneId}:{}),...(route?{route}:{}),...(staging?{staging:sheets.bindStaging(staging,blocking,m,assetRoot,dir,win)}:{}),id:m.id,revision:m.revision,manifest:path.relative(dir,p),manifestSha256:fileHash(p),stateId,cameraId,mustShow,...(continuityGroup!==undefined?{continuityGroup}:{}),...(endStateId!==undefined?{endStateId}:{}),...(continuityBreak!==undefined?{continuityBreak}:{}),...(blocking!==undefined?{blocking}:{})};assert(C.bindingErrors(b,m));
  return b;
}
function validateBinding(candidate,index,dir,guards){
  const ctx=context(candidate,index,dir,'bind');
  const {b,m,p,sheetModels,s}=ctx;
  const conflict=require('./structure-contract.js').sceneGeography(candidate,s.scene).findings[0];
  if(conflict)throw Error(conflict.what);
  if(!guards)return ctx;
  function guard(file,sha){
    if(Object.hasOwn(guards,file)&&guards[file]!==sha)throw Error('head_moved: location dependency changed');
    guards[file]=sha;
  }
  guard(p,b.manifestSha256);
  for(const item of [...Object.values(m.assets),...Object.values(m.survey||{})])
    if(item?.path&&item.sha256)guard(safe(path.dirname(p),item.path),item.sha256);
  for(const pin of b.staging?.pins||[])guard(path.resolve(dir,pin.manifest),pin.sha256);
  for(const model of sheetModels)guard(model.source,model.sha256);
  return ctx;
}
function bind(win,index,dir,args,guards){
  const s=win.SCENES[index];if(!s)throw new Error('unknown shot');
  const b=bindingFor(win,dir,args);
  const candidate={...win,SCENES:win.SCENES.map((item,i)=>i===index?{...item,shot:{...item.shot,location:b}}:item)};
  validateBinding(candidate,index,dir,guards);
  s.shot={...s.shot,location:b};if(s.visual)delete s.visual.location;return b;
}
function continuityKey(b){
  return b?.continuityGroup && (b.zoneId?JSON.stringify([b.id,b.zoneId,b.continuityGroup]):b.continuityGroup);
}
function bindBatch(win,dir,{bindings,...shared},guards){
  const findings=[],bound=[],groups=new Set(),scenes=new Set();
  const bad=(shotId,error)=>findings.push({level:'bad',shotId,what:error.message});
  // Build every pin first. Checking against the previous pin of a peer would reject a coupled move.
  for(const row of bindings){
    const {shotId}=row;
    try{
      const matches=win.SCENES.filter(s=>s.id===shotId);
      if(matches.length!==1)throw Error('Expected one shot for '+shotId);
      const s=matches[0],b=bindingFor(win,dir,{...shared,...row});
      if(s.scene!==undefined)scenes.add(s.scene);
      groups.add(continuityKey(s.shot?.location));
      groups.add(continuityKey(b));
      s.shot={...s.shot,location:b};
      if(s.visual)delete s.visual.location;
      bound.push({shotId,stateId:b.stateId,cameraId:b.cameraId,zoneId:b.zoneId});
    }catch(e){bad(shotId,e);}
  }
  const previous=new Map(),targets=new Set(bound.map(row=>row.shotId));
  for(const [i,s] of win.SCENES.entries()){
    const b=s.shot?.location,key=continuityKey(b);
    if(!b||!targets.has(s.id)&&!scenes.has(s.scene)&&(!key||!groups.has(key)))continue;
    let ctx;
    try{ctx=validateBinding(win,i,dir,guards);}catch(e){bad(s.id,e);continue;}
    if(!key)continue;
    const prior=previous.get(key);
    if(prior)for(const what of C.continuityIssues(prior,ctx))
      findings.push({level:'warn',fromShotId:prior.s.id,shotId:s.id,what});
    previous.set(key,ctx);
  }
  return {bindings:findings.some(f=>f.level==='bad')?[]:bound,findings};
}
function render(win,index,dir,opts={}){
  const ctx=context(win,index,dir);if(!ctx)throw new Error('bind a location first');
  const fingerprint=signature(ctx),relative='locations/'+ctx.s.id+'-'+fingerprint.slice(0,16)+'-'+crypto.randomBytes(4).toString('hex'),output=safe(dir,relative);
  if(!ctx.s.id||!/^s\d{4,}$/.test(ctx.s.id))throw new Error('stable shot id required');
  const cameras={start:ctx.camera,end:{...ctx.camera,...(ctx.camera.end||{}),end:undefined}};
  // Auxiliary views keep endpoint poses and use the same immutable set.
  const points=ctx.m.objects.flatMap(o=>[o.position.map((v,i)=>v-o.size[i]/2),o.position.map((v,i)=>v+o.size[i]/2)]);
  for(const a of ctx.b.blocking?.actors||[])for(const p of [a.start,a.end||a.start])points.push(p.position,p.position.map((v,i)=>v+(i===2?a.height:0)));
  const lo=[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),hi=[0,1,2].map(i=>Math.max(...points.map(p=>p[i])));
  const target=lo.map((v,i)=>(v+hi[i])/2),distance=Math.hypot(...hi.map((v,i)=>v-lo[i]))*2+1;
  for(const phase of ['start','end']){
    const base={...cameras[phase],end:undefined,lensMm:35};
    cameras[phase+'-top']={...base,target,position:[target[0],target[1]-.001,target[2]+distance]};
    cameras[phase+'-side']={...base,target,position:[target[0]+distance,target[1],target[2]]};
  }
  const lit=resolvedLightingForShot(win,ctx);
  // Clean endpoints share one source set and use their authored actor and object states.
  try{blender({...renderJob(ctx),action:'render',cameras,output,fingerprint,
    ...(lit?{lightingRig:lit.startRig,endLightingRig:lit.endRig}:{}),
    ...(opts.lightPreview&&lit?{lightPreview:true}:{})});}catch(e){fs.rmSync(output,{recursive:true,force:true});throw e;}
  const frames=Object.fromEntries(Object.keys(cameras).map(k=>[k,{path:relative+'/'+k+'.png',sha256:fileHash(path.join(output,k+'.png'))}]));
  const lightStudy=lit?readLightStudyAssets(output,relative,lit):null;
  ctx.s.visual={...ctx.s.visual,location:{fingerprint,frames,spatial:{path:relative+'/spatial.json',sha256:fileHash(path.join(output,'spatial.json'))},
    ...(lightStudy?{lightStudy}:{}),renderer:'blender',renderedAt:new Date().toISOString()}};
  const blend=renderJob(ctx).blend, image=path.join(output,'start.png'), receiptPath=path.join(output,'composition.json');
  write(receiptPath,{renderer:'blender',shotId:ctx.s.id,fingerprint,
    blend:{path:blend,sha256:fileHash(blend)},image:{path:image,sha256:fileHash(image)}});
  ctx.s.visual.location.compositionReceipt=receiptPath;
  return ctx.s.visual.location;
}
function renderJob(ctx){
  if(!ctx.m.assets.blend)throw new Error('location_blender_required: '+ctx.m.id+' was built without Blender; render and previz need a Blender build, and shot images use its three.js guide');
  return {...(ctx.b.staging?{staging:ctx.b.staging,sheetModels:ctx.sheetModels}:{}),manifest:ctx.m,blend:safe(path.dirname(ctx.p),(ctx.m.assets.render||ctx.m.assets.blend).path),stateId:ctx.b.stateId,endStateId:ctx.b.endStateId||ctx.b.stateId,blocking:ctx.b.blocking||null};}
// Bump when the Blender scripts draw the same job differently.
const RENDER_VERSION=4;
const needsClip=(ctx,clips)=>clips==='all'||clips==='moves' && sheets.cameraMoving(ctx.b.staging.camera);
function previewFiles(ctx,dir,preview,clip){
  const files=[preview.start,preview.middle,preview.end,...(clip?[{path:preview.clip,sha256:preview.sha256}]:[]),
    ...ctx.waypoints.map(w=>preview.waypoints?.[w.guideFrame])];
  return files.every(f=>f?.sha256 && fs.existsSync(safe(dir,f.path)) && fileHash(safe(dir,f.path))===f.sha256);
}
function currentPreview(ctx,dir,fingerprint,frames,fps,clips){
  const preview=ctx.s.visual?.stagingPreview;
  if(!preview||preview.fingerprint!==fingerprint||preview.frames!==frames||preview.fps!==fps)return false;
  if(preview.renderKey && (!sameEvidence(dir,preview) || preview.layoutKey!==layout.layoutKey(ctx.s,preview)))return false;
  if(!preview.clip && needsClip(ctx,clips))return false;
  return previewFiles(ctx,dir,preview,needsClip(ctx,clips));
}
// Content changes may reuse the same render. Keep the frame roles bound to
// the report independently of the card text, even when all file hashes match.
function renderEvidence(p){
  return digest([p.renderKey,p.frames,p.blend,p.start,p.middle,p.end,p.waypoints,p.contact]);
}
function sameEvidence(dir,old){
  if(!old.contact || !old.start?.path || !old.evidenceKey || old.evidenceKey!==renderEvidence(old))return false;
  const report=safe(dir,path.join(path.dirname(old.start.path),'staging.json'));
  if(!fs.existsSync(report))return false;
  try{return digest(read(report))===digest(old.contact);}
  catch{return false;}
}
// A storyboard preview has its own playback clock. It never edits provider inputs or authored shot durations.
// Render a complete in-memory direction before publishing the board revision that owns it.
function stageAnimatic(win,dir,args,createdDirs){
  if(args.shotId!==undefined){
    const card=sheets.singleShot(win,args);
    args={...args,sceneNo:card.scene};
  }
  requireSites(win,dir,args.shotId?[args.shotId]:args.sceneNo==null?undefined:win.SCENES.filter(s=>s.scene===args.sceneNo).map(s=>s.id));
  return sheets.assemble(win,dir,args,(shot,frames,fps,clips)=>stagingClip(win,win.SCENES.indexOf(shot),dir,frames,fps,clips,createdDirs,{lightPreview:Boolean(args.lightPreview)}),createdDirs);
}
function attachLightStudyOnCache(ctx,dir,record,lit,camera,frames,fps,createdDirs,subjects){
  const relative='locations/'+ctx.s.id+'-light-'+crypto.randomBytes(6).toString('hex'), output=safe(dir,relative);
  createdDirs?.add(output);
  try{
    blender({...renderJob(ctx),action:'light_study',blend:safe(path.dirname(ctx.p),ctx.m.assets.blend.path),camera,output,fps,frameEnd:frames,
      fingerprint:record.fingerprint,waypoints:ctx.waypoints,...subjects,
      lightingRig:lit.startRig,endLightingRig:lit.endRig,lightPreview:true},ctx);
    const lightStudy=readLightStudyAssets(output,relative,lit);
    if(!lightStudy){fs.rmSync(output,{recursive:true,force:true});createdDirs?.delete(output);return record;}
    const updated={...record,lightStudy};
    ctx.s.visual.stagingPreview=updated;
    return updated;
  }catch(e){fs.rmSync(output,{recursive:true,force:true});createdDirs?.delete(output);throw e;}
}
function stagingClip(win,index,dir,frames,fps,clips,createdDirs,opts={}){
  const ctx=context(win,index,dir,'animatic');
  if(!/^s\d{4,}$/.test(ctx.s.id)) throw new Error('Stable shot id required');
  const scale=640/Math.max(ctx.camera.width,ctx.camera.height);
  const camera={...ctx.camera,width:2*Math.max(1,Math.round(ctx.camera.width*scale/2)),height:2*Math.max(1,Math.round(ctx.camera.height*scale/2))};
  // Size change, travel and turn of the staged camera, read by the review page and the route-shape report.
  const measured=require('./scene-direction.js').measureCameraKeys(ctx.b.staging.camera);
  const withMeasure=record=>measured?{...record,camera:measured}:record;
  // Only resolved keys include fromShot poses and scene-level micro moves.
  const clip=needsClip(ctx,clips);
  const forReport=record=>clip || !record.clip ? record : {...record,clip:undefined,sha256:undefined};
  const old=ctx.s.visual?.stagingPreview;
  if(old?.clip && !clip && !fs.existsSync(safe(dir,old.clip))){
    delete old.clip;
    delete old.sha256;
  }
  const subjects={portraitFit:portraitFit(ctx),openingSubjects:openingSubjects(ctx.s),guideSubjects:ctx.guideMarks,landmarks:layout.landmarks(ctx)};
  const fingerprint=renderSignature(ctx,subjects.guideSubjects);
  const lit=resolvedLightingForShot(win,ctx);
  const wantLightStudy=Boolean(opts.lightPreview && lit);
  // What Blender draws from, by content. The card's words, cue and landing are in the fingerprint and not here.
  const {camera:keys,cameraInterpolation,actors,props,pins}=ctx.b.staging;
  const keyFor=withClip=>digest({version:RENDER_VERSION,staging:{keys,cameraInterpolation,actors,props,pins:pins.map(({kind,id,version,sha256})=>[kind,id,version,sha256])},
    models:ctx.sheetModels.map(model=>model.sha256),manifest:ctx.b.manifestSha256,stateId:ctx.b.stateId,endStateId:ctx.b.endStateId||ctx.b.stateId,
    blocking:ctx.b.blocking||null,camera,waypoints:ctx.waypoints,...subjects,clip:withClip,frames,...(withClip?{fps}:{})});
  const renderKey=keyFor(clip);
  const reuseSame=old?.renderKey===renderKey || (!clip && old?.clip && old.fps===fps && old.renderKey===keyFor(true));
  const measuredLayout=old?.layoutKey && old.evidenceKey===renderEvidence(old) && old.layoutKey===layout.layoutKey(ctx.s,old);
  if(measuredLayout && reuseSame && currentPreview(ctx,dir,signature(ctx),frames,fps,clips)){
    if(measured&&JSON.stringify(ctx.s.visual.stagingPreview.camera)!==JSON.stringify(measured))ctx.s.visual.stagingPreview=withMeasure(ctx.s.visual.stagingPreview);
    let rec=ctx.s.visual.stagingPreview;
    if(wantLightStudy && !currentLightStudy(rec,dir,lit))
      rec=attachLightStudyOnCache(ctx,dir,rec,lit,camera,frames,fps,createdDirs,subjects);
    return forReport(rec);
  }
  const keep=location=>({...(location?.fingerprint===fingerprint?location:{}),fingerprint,renderer:'blender'});
  // Never sign a changed sample as a new reading of an old render.
  if(reuseSame && sameEvidence(dir,old) && previewFiles(ctx,dir,old,clip)){
    // The words changed and the staging did not: the same frames answer for the current card.
    let record=withMeasure({...old,fingerprint,fps,frames});
    record.layoutKey=layout.layoutKey(ctx.s,record);
    ctx.s.visual.stagingPreview=record;
    if(wantLightStudy && !currentLightStudy(record,dir,lit))
      record=attachLightStudyOnCache(ctx,dir,record,lit,camera,frames,fps,createdDirs,subjects);
    const location=keep(ctx.s.visual.location);
    ctx.s.visual.location={...location,frames:{...location.frames,start:record.start,end:record.end}};
    return forReport(record);
  }
  // Preserve verified staging stills when adding an optional preview movie so approved shot images stay valid.
  const kept=clip && old && !old.clip && old.renderKey===keyFor(false) && sameEvidence(dir,old) && previewFiles(ctx,dir,old,false) ? old : null;
  const relative='locations/'+ctx.s.id+'-stage-'+crypto.randomBytes(8).toString('hex'), output=safe(dir,relative);
  createdDirs?.add(output);
  try {
    blender({...renderJob(ctx),action:'previz',blend:safe(path.dirname(ctx.p),ctx.m.assets.blend.path),camera,output,fps,frameEnd:frames,clip,...(kept?{videoOnly:true}:{}),fingerprint,waypoints:ctx.waypoints,...subjects,
      ...(lit?{lightingRig:lit.startRig,endLightingRig:lit.endRig}:{}),...(wantLightStudy?{lightPreview:true}:{}),
      guideSubjects:subjects.guideSubjects.map((mark,i)=>({...mark,guideFrame:ctx.guideIndices[i]}))},ctx);
    if(kept){
      // A test stub may still emit staging.json beside previz.mp4; keep only the movie in this clip folder.
      fs.rmSync(path.join(output,'staging.json'),{force:true});
      let record=withMeasure({...kept,fingerprint,renderKey,clip:relative+'/previz.mp4',sha256:fileHash(path.join(output,'previz.mp4')),fps,frames});
      record.evidenceKey=renderEvidence(record);
      record.layoutKey=layout.layoutKey(ctx.s,record);
      ctx.s.visual??={};
      ctx.s.visual.stagingPreview=record;
      if(wantLightStudy && !currentLightStudy(record,dir,lit))
        record=attachLightStudyOnCache(ctx,dir,record,lit,camera,frames,fps,createdDirs,subjects);
      return record;
    }
    const frame=name=>({path:relative+'/'+name+'.png',sha256:fileHash(path.join(output,name+'.png'))});
    const lightStudy=lit?readLightStudyAssets(output,relative,lit):null;
    const record=withMeasure({fingerprint,renderKey,start:frame('start'),middle:frame('middle'),end:frame('end'),
      ...(clip?{clip:relative+'/previz.mp4',sha256:fileHash(path.join(output,'previz.mp4'))}:{}),
      ...(lightStudy?{lightStudy}:{}),
      waypoints:Object.fromEntries(ctx.waypoints.map(w=>[w.guideFrame,frame('guide-'+w.guideFrame)])),
      blend:relative+'/previz.blend',contact:read(path.join(output,'staging.json')),fps,frames});
    record.evidenceKey=renderEvidence(record);
    record.layoutKey=layout.layoutKey(ctx.s,record);
    ctx.s.visual??={};
    ctx.s.visual.stagingPreview=record;
    const location=keep(ctx.s.visual.location);
    ctx.s.visual.location={...location,frames:{...location.frames,start:record.start,end:record.end}};
    return record;
  } catch(e) {fs.rmSync(output,{recursive:true,force:true}); createdDirs?.delete(output); throw e;}
}
function previz(win,index,dir,{seconds,fps=24}){
  const ctx=context(win,index,dir);if(!ctx)throw new Error('bind a location first');
  if(win.PRODUCTION?.previz?.renderer&&win.PRODUCTION.previz.renderer!=='blender')throw new Error('location previz renders with Blender; with a three.js renderer use the previz template for motion, and shot images still get the set\'s three.js guide');
  if(!ctx.s.visual?.video||!ctx.s.visual?.camera?.movement)throw new Error('previz needs an existing video plan and camera movement');
  if(!Number.isInteger(fps)||fps<24||fps>60||!Number.isFinite(seconds)||seconds<=0||Math.abs(seconds*fps-Math.round(seconds*fps))>1e-6||seconds*fps>3000)throw new Error('previz needs 24..60 fps and a finite duration of 1..3000 whole frames');
  const prior=plan(win,index,dir);
  const video=ctx.s.visual.video,engine=video.engine||ctx.s.visual.engine||'seedance';
  if(engine==='astra'&&video.numFrames!==undefined){if(fps!==(video.frameRate??24)||Math.abs(seconds-video.numFrames/fps)>1e-6)throw new Error('ASTRA previz timing must match numFrames/frameRate');}
  else if(!Number.isInteger(seconds)||seconds<2)throw new Error('previz seconds must be whole and at least 2 on this video route');
  if(ctx.camera.width%2||ctx.camera.height%2)throw new Error('previz needs even H.264 dimensions');
  if(!ctx.s.id||!/^s\d{4,}$/.test(ctx.s.id))throw new Error('stable shot id required');
  const fingerprint=signature(ctx),relative='locations/'+ctx.s.id+'-'+fingerprint.slice(0,16)+'-previz-'+crypto.randomBytes(4).toString('hex'),output=safe(dir,relative);
  try{blender({...renderJob(ctx),action:'previz',blend:safe(path.dirname(ctx.p),ctx.m.assets.blend.path),clip:true,camera:ctx.camera,output,fps,frameEnd:Math.round(seconds*fps),fingerprint});}catch(e){fs.rmSync(output,{recursive:true,force:true});throw e;}
  const frames=Object.fromEntries(['start','end'].map(k=>[k,{path:relative+'/'+k+'.png',sha256:fileHash(path.join(output,k+'.png'))}]));
  const record={renderer:'blender',clip:relative+'/previz.mp4',blend:relative+'/previz.blend',firstFrame:frames.start.path,sha256:fileHash(path.join(output,'previz.mp4')),fps,seconds,
    camera:{movement:ctx.s.visual.camera.movement},locationBinding:{fingerprint,frameSha256:frames.start.sha256},
    actors:(ctx.b.blocking?.actors||[]).map(actor=>({color:actor.color,is:win.PRODUCTION?.cast?.[actor.id]?.name||actor.id})),
    handoff:'local'};
  ctx.s.visual.location={fingerprint,frames:{...(prior.fresh?prior.frames:{}),...frames},...(prior.spatialAsset?{spatial:prior.spatialAsset}:{}),renderer:'blender',renderedAt:new Date().toISOString()};
  ctx.s.visual.video.previz=record;
  return record;
}
// Compass views from eight directions plus a plan view, aimed at the set's standing objects.
function angleCameras(m){
  const {width=768,height=432}=Object.values(m.cameras)[0]||{};
  // ponytail: flat pieces (ground planes, rugs) stay out of the bounds so an 18x20 m ground does not push every camera 30 m out; add an explicit framing box if a set needs one.
  const standing=m.objects.filter(o=>o.size[2]>=0.3),points=(standing.length?standing:m.objects).flatMap(o=>[o.position.map((v,i)=>v-o.size[i]/2),o.position.map((v,i)=>v+o.size[i]/2)]);
  const lo=[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),hi=[0,1,2].map(i=>Math.max(...points.map(p=>p[i])));
  const target=lo.map((v,i)=>(v+hi[i])/2),d=Math.hypot(...hi.map((v,i)=>v-lo[i]))*1.3+1;
  const cameras={};
  for(const [k,x,y] of [['n',0,1],['ne',1,1],['e',1,0],['se',1,-1],['s',0,-1],['sw',-1,-1],['w',-1,0],['nw',-1,1]]){
    const n=Math.hypot(x,y);cameras['orbit-'+k]={position:[target[0]+x/n*d*.9,target[1]+y/n*d*.9,target[2]+d*.45],target,lensMm:24,width,height};
  }
  cameras.top={position:[target[0],target[1]-.001,target[2]+d*1.2],target,lensMm:24,width,height};
  return cameras;
}
// Without output the renders are the set's managed angle sheet: <revision>/angles/<stateId>/, replaced on each call.
// Added angles (e.g. exported from the 3D viewer) persist across calls; null removes one.
function sheet({manifest,stateId,output,cameras={}}){
  const p=path.resolve(manifest),m=load(p);if(!Object.hasOwn(m.states,stateId))throw new Error('unknown state');
  const managed=output===undefined,out=managed?path.join(path.dirname(p),'angles',stateId):path.resolve(output);
  if(!managed&&fs.existsSync(out))throw new Error('sheet output exists; use a new output directory');
  const standard=m.site?{}:angleCameras(m),added={...(managed&&fs.existsSync(path.join(out,'sheet.json'))?read(path.join(out,'sheet.json')).added:null)};
  for(const [k,c] of Object.entries(cameras||{})){
    if(!/^[a-z0-9][a-z0-9_-]{0,54}$/i.test(k)||Object.hasOwn(m.cameras,k)||Object.hasOwn(standard,k))throw new Error('camera id must be new and safe: '+k);
    if(c===null){delete added[k];continue;}
    assert(C.cameraErrors(c).map(e=>k+': '+e));added[k]={position:c.position,target:c.target,lensMm:c.lensMm,width:c.width,height:c.height};
  }
  const all={...m.cameras,...standard,...added},tmp=out+'.rendering-'+process.pid;
  fs.rmSync(tmp,{recursive:true,force:true});
  try{if(m.assets.blend)blender({action:'render',manifest:m,blend:safe(path.dirname(p),(m.assets.render||m.assets.blend).path),stateId,cameras:all,output:tmp});else G.render({manifest:m,stateId,cameras:all},tmp);}catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw e;}
  const result={manifestSha256:fileHash(p),stateId,added,frames:Object.fromEntries(Object.keys(all).map(k=>[k,{path:k+'.png',sha256:fileHash(path.join(tmp,k+'.png')),camera:all[k]}]))};
  write(path.join(tmp,'sheet.json'),result);fs.rmSync(out,{recursive:true,force:true});fs.renameSync(tmp,out);
  return {output:out,...result};
}
// Colour renders of the authored materials and lights, kept beside an immutable revision without changing it.
// A set uses its registered cameras; a sheet prop or character is shown from the front, side, back and three-quarter.
function look({manifest,stateId}){
  if(!manifest)throw new Error('look needs a location.json or asset.json manifest');
  const p=path.resolve(manifest),dir=path.dirname(p),asset=path.basename(p)==='asset.json'?read(p):undefined;
  const m=asset?sheets.resolveAsset(p,asset.kind,asset.id,asset.version):load(p);
  stateId=asset?'sheet':stateId??m.site?.openState??Object.keys(m.states)[0];
  if(!asset&&!Object.hasOwn(m.states,stateId))throw new Error('unknown state');
  if(!asset&&!m.assets.blend)throw new Error('location_blender_required: this set has no Blender master');
  // safe() refuses a look folder that links outside the revision.
  const out=safe(dir,'look/'+stateId),file=path.join(out,'look.json'),manifestSha256=fileHash(p),cameras=asset?assetCameras(m.bounds):m.cameras;
  const done=()=>{const r=read(file);return {output:out,...r,frames:Object.fromEntries(Object.entries(r.frames).map(([k,f])=>[k,{...f,path:path.join(out,f.path)}]))};};
  let r;try{r=read(file);}catch{/* No saved look, or a damaged one: render it. */}
  if(r?.frames){
    const whole=Object.keys(cameras).every(k=>{const f=r.frames?.[k],png=path.join(out,k+'.png');return f?.path===k+'.png'&&fs.existsSync(png)&&fileHash(png)===f.sha256;});
    if(whole&&Object.keys(r.frames).length===Object.keys(cameras).length&&r.version===LOOK_VERSION&&r.manifestSha256===manifestSha256)return {...done(),reused:true};
  }
  fs.mkdirSync(path.dirname(out),{recursive:true});
  const work=fs.mkdtempSync(path.join(path.dirname(out),'.rendering-')),tmp=path.join(work,'new');
  try{
    if(asset)blender({action:'asset_look',blend:m.source,cameras,output:tmp});
    else blender({action:'render',look:true,manifest:m,blend:safe(dir,(m.assets.render||m.assets.blend).path),stateId,cameras,output:tmp});
    const spatial=path.join(tmp,'spatial.json'),{reviewLight}=read(spatial);
    fs.rmSync(spatial,{force:true});
    write(path.join(tmp,'look.json'),{version:LOOK_VERSION,manifestSha256,stateId,reviewLight,
      frames:Object.fromEntries(Object.keys(cameras).map(k=>[k,{path:k+'.png',sha256:fileHash(path.join(tmp,k+'.png'))}]))});
    const old=path.join(work,'old');
    if(fs.existsSync(out))fs.renameSync(out,old);
    try{fs.renameSync(tmp,out);}catch(e){if(fs.existsSync(old))fs.renameSync(old,out);throw e;}
  }finally{fs.rmSync(work,{recursive:true,force:true});}
  return done();
}
const LOOK_VERSION=1;
function assetCameras({min,max}){
  const target=min.map((v,i)=>(v+max[i])/2),size=Math.max(.02,Math.hypot(...max.map((v,i)=>v-min[i]))),d=size*2.6;
  const from=(x,y,z)=>{const n=Math.hypot(x,y,z);return {position:[target[0]+x/n*d,target[1]+y/n*d,target[2]+z/n*d],target,lensMm:70,width:1024,height:1024};};
  return {front:from(0,-1,.12),side:from(1,0,.12),back:from(0,1,.12),'three-quarter':from(-.8,-1,.55)};
}
// Blender's XYZ Euler order, as sheet_staging.py applies it in the rig's own axes.
function rotated(p,rotationDeg){
  const v=[...p];
  for(const [axis,deg] of rotationDeg.entries()){
    const i=(axis+1)%3,j=(axis+2)%3,angle=deg*Math.PI/180,x=v[i],y=v[j];
    v[i]=x*Math.cos(angle)-y*Math.sin(angle);v[j]=x*Math.sin(angle)+y*Math.cos(angle);
  }
  return v;
}
function openingProp(view,staging,models){
  const prop=staging.props.find(p=>p.id===view?.subjectId);
  if(!prop)return;
  const {bounds}=models.find(m=>m.id===prop.id&&m.kind==='prop');
  const size=bounds.max.map((v,i)=>v-bounds.min[i]);
  const key=prop.keys[0];
  const wrist=staging.actors.find(a=>a.id===key.actor)?.hands?.find(h=>h.side===key.side)?.keys[0].position;
  if(key.space==='hand'){
    const position=view.target?.point||wrist;
    if(!position)throw new Error('shot_view_target_required: supply an opening wrist mark or a measured target for '+prop.id);
    return {id:prop.id,position,size};
  }
  const center=rotated(bounds.min.map((v,i)=>v+size[i]/2),key.rotationDeg||[0,0,0]);
  return {id:prop.id,size,position:center.map((v,i)=>v+key.position[i])};
}

const COMPOSITION_X = {'far-left':.22, left:.33, center:.5, right:.67, 'far-right':.78};

/**
 * Exact spherical inverse of cameraProjection: aims a fixed-station rolled camera so `point` projects
 * to normalized top-left screen coordinates `(wantX, wantY)` while preserving distance |target - position|.
 */
function aimLandmarkToScreen(cam, point, wantX, wantY) {
  const dx = point[0] - cam.position[0], dy = point[1] - cam.position[1], dz = point[2] - cam.position[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist <= .05) return null;
  const d = [dx / dist, dy / dist, dz / dist];
  const aspect = cam.width / cam.height;
  const a = 36 * (wantX - .5) / cam.lensMm;
  const b = 36 * (.5 - wantY) / (aspect * cam.lensMm);
  const rho = (cam.rollDeg || 0) * Math.PI / 180, cosR = Math.cos(rho), sinR = Math.sin(rho);
  const p = a * cosR - b * sinR, q = a * sinR + b * cosR;
  const N = Math.hypot(1, p, q), denom = Math.hypot(1, q);
  const k = N * d[2] / denom;
  if (Math.abs(k) > .9999) return null;
  const alpha = Math.atan(q), asinK = Math.asin(k);
  const oldF = cam.target.map((v, i) => v - cam.position[i]), oldLen = Math.hypot(...oldF);
  if (oldLen <= 1e-6) return null;
  const oldUnit = oldF.map(v => v / oldLen);
  const wrapPitch = theta => {
    let t = ((theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    if (t > Math.PI / 2) t = Math.PI - t;
    if (t < -Math.PI / 2) t = -Math.PI - t;
    return t;
  };
  const candidates = [wrapPitch(asinK - alpha), wrapPitch(Math.PI - asinK - alpha)]
    .filter(theta => Math.abs(theta) < 1.48);
  let best = null;
  for (const theta of candidates) {
    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    if (Math.hypot(cosT - q * sinT, p) < 1e-6) continue;
    const phi = Math.atan2(d[1], d[0]) + Math.atan2(p, cosT - q * sinT);
    const F = [cosT * Math.cos(phi), cosT * Math.sin(phi), sinT];
    const target = cam.position.map((v, i) => Math.round((v + oldLen * F[i]) * 1000) / 1000);
    const proj = cameraProjection({...cam, target})(point);
    if (!proj) continue;
    const px = (1 + proj[0]) / 2, py = (1 - proj[1]) / 2;
    const err = Math.hypot(px - wantX, py - wantY);
    const align = F[0] * oldUnit[0] + F[1] * oldUnit[1] + F[2] * oldUnit[2];
    if (err < .01 && (!best || align > best.align)) best = {target, align, err};
  }
  return best ? best.target : null;
}

/**
 * Shift a 16:9 single-subject `fromShot` opening target to match an authored `shot.composition`
 * without altering `shotCamera`'s physical reference point or portrait/multi-actor framing.
 */
function applyFromShotComposition({s, side, actors, cast, view, position, target, lensMm, rollDeg}) {
  const comp = s.shot?.composition;
  if (!comp || side.width <= side.height) return null;
  const contract = require('./structure-contract.js');
  if (comp.mode === 'none' || contract.validateComposition(comp).length) return null;
  const angle = s.shot?.angle || 'eye', size = s.shot?.size;
  if (angle === 'overhead' || size === 'insert' || size === 'ots' || size === 'pov' ||
      s.shot?.cutRole === 'insert' || view?.target || ['ots', 'pov'].includes(view?.mode)) return null;
  const visible = cast.map(id => actors.find(a => a.id === id)).filter(Boolean);
  if (visible.length !== 1) return null;
  const actor = visible[0];
  if (comp.subject && comp.subject !== actor.id) return null;
  const wantX = COMPOSITION_X[comp.position];
  if (wantX === undefined) return null;
  const ownsY = contract.ownsEyeLine(comp) && typeof comp.eyeHeight === 'number';
  if (wantX === .5 && !ownsY) return null;
  const cam = {position, target, lensMm, rollDeg: rollDeg ?? 0, width: side.width, height: side.height};
  const anchor = actorPointAt(actor, .91);
  const initial = cameraProjection(cam)(anchor);
  if (!initial) return null;
  const initialY = (1 - initial[1]) / 2;
  const wantY = ownsY ? Math.max(.15, Math.min(.85, comp.eyeHeight)) : initialY;
  const pitchOk = cand => {
    const d = cand.map((v, i) => v - position[i]);
    const pitch = Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180 / Math.PI;
    if (angle === 'eye') return Math.abs(pitch) <= 45;
    if (angle === 'high') return pitch <= -3;
    if (angle === 'bird') return pitch <= -35;
    if (angle === 'low') return pitch >= 3 || (pitch > .5 && position[2] < cand[2] - .15);
    if (angle === 'worm') return pitch >= 25 || (pitch > 1 && position[2] < cand[2] - .15);
    return true;
  };
  let solved = aimLandmarkToScreen(cam, anchor, wantX, wantY);
  if (solved && !pitchOk(solved) && ownsY) solved = aimLandmarkToScreen(cam, anchor, wantX, initialY);
  if (!solved || !pitchOk(solved)) return null;
  return {target: solved, anchor};
}

function cameraProjection(camera){
  const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const forward=camera.target.map((v,i)=>v-camera.position[i]),length=Math.hypot(...forward);
  const f=forward.map(v=>v/length),horizontal=Math.hypot(f[0],f[1]);
  const r=horizontal?[f[1]/horizontal,-f[0]/horizontal,0]:[1,0,0];
  const u=[r[1]*f[2],-r[0]*f[2],r[0]*f[1]-r[1]*f[0]];
  const roll=(camera.rollDeg||0)*Math.PI/180,cos=Math.cos(roll),sin=Math.sin(roll);
  return p=>{
    const offset=p.map((v,i)=>v-camera.position[i]),z=dot(offset,f);
    if(z<=.01)return null;
    const x=dot(offset,r),y=dot(offset,u),scale=camera.lensMm/(18*z);
    return [(x*cos+y*sin)*scale,(y*cos-x*sin)*scale*camera.width/camera.height,z];
  };
}

// Where each trunk bone hinges, as a share of standing height.
// ponytail: asset.json records no joints, so these are the proportions of the sheet rigs in use (within .08 of the height).
// Record the joints at sheet_asset if a rig with an unusual build drifts.
const TRUNK_PIVOTS=[[/^root\b/i,0],[/^(?:hips?|pelvis|torso)\b/i,.5],[/^spine\b/i,.55],[/^chest\b/i,.65],[/^neck\b/i,.84],[/^head\b/i,.87]];
const HEAD_PIVOT=.87;
function openingActors(b,sheetModels=[]){
  return C.actorsAt(b.blocking,'start').map(actor=>{
    const staged=b.staging?.actors?.find(a=>a.id===actor.id);
    if(!staged)return actor;
    const model=sheetModels.find(m=>m.kind==='character'&&m.id===actor.id&&m.version===staged.version);
    const restMax=model?.landmarks?.crownZ??model?.bounds?.max?.[2];
    let crown=typeof restMax==='number'&&restMax<.95*actor.height?restMax:actor.height;
    const rest=crown,trunk=[];
    for(const tr of staged.boneKeys||[]){
      const pivot=TRUNK_PIVOTS.find(([bone])=>bone.test(tr.bone))?.[1];
      const k0=tr.keys?.find(k=>k.at===0);
      if(pivot!==undefined&&k0)trunk.push({pivot,rotationDeg:k0.rotationDeg||[0,0,0],location:k0.location||[0,0,0]});
    }
    // A turned or shifted trunk carries the head away from the floor mark. Joints nearest the head turn first.
    if(trunk.some(j=>[...j.rotationDeg,j.location[0],j.location[1]].some(v=>Math.abs(v)>1e-4))){
      const posed={...actor,lean:{rest,joints:trunk.sort((a,b)=>b.pivot-a.pivot)}};
      return {...posed,crownHeight:Math.max(.25*actor.height,actorPointAt(posed,1)[2]-actor.position[2])};
    }
    crown=Math.max(.25*actor.height,crown+trunk.reduce((sum,j)=>sum+j.location[2],0));
    return Math.abs(crown-actor.height)>1e-4?{...actor,crownHeight:crown}:actor;
  });
}

// World point of a body height (0 floor mark, 1 crown) in the opening pose.
function actorPointAt(actor,fraction){
  const [x,y,z]=actor.position;
  if(!actor.lean)return [x,y,actorVerticalAt(actor,fraction)];
  const {rest,joints}=actor.lean,standing=f=>f>=.4?Math.max(0,rest-(1-f)*actor.height):f*(f<0?actor.height:rest);
  // The legs run from the floor mark to wherever the hips went.
  if(fraction<.5){
    const hips=actorPointAt(actor,.5),t=Math.max(0,fraction)/.5;
    return [x+(hips[0]-x)*t,y+(hips[1]-y)*t,z+(hips[2]-z)*t+Math.min(0,fraction)*actor.height];
  }
  let p=[0,0,standing(Math.min(fraction,HEAD_PIVOT))],above=[0,0,standing(fraction)-p[2]];
  for(const {pivot,rotationDeg,location} of joints){
    if(pivot>fraction)continue;
    // The rig aims the head in world axes, so the trunk moves the skull without tipping it.
    if(pivot===HEAD_PIVOT)above=rotated(above,rotationDeg);
    else{
      const hinge=standing(pivot);
      p=rotated([p[0],p[1],p[2]-hinge],rotationDeg);p[2]+=hinge;
    }
    p=p.map((v,i)=>v+location[i]);
  }
  const placed=rotated(p.map((v,i)=>v+above[i]),[0,0,actor.rotationZDeg]);
  return [x+placed[0],y+placed[1],z+placed[2]];
}

// Heights that size a crop. They follow the crown only, as _posed_z does in sheet_staging.py.
function actorVerticalAt(actor,fraction){
  if(actor.crownHeight===undefined)return actor.position[2]+fraction*actor.height;
  const base=actor.position[2],crown=base+actor.crownHeight;
  if(fraction>=.4)return Math.max(base,crown-(1-fraction)*actor.height);
  if(fraction<0)return base+fraction*actor.height;
  return base+fraction*actor.crownHeight;
}

const coordinates=v=>'['+v.map(n=>Number(n).toFixed(5)).join(',')+']';
function referenceText(ref){
  return 'reference position='+coordinates(ref.position)+', target='+coordinates(ref.target)+', lensMm='+ref.lensMm;
}

// Shared O(1) OTS foreground shoulder visibility check using the observer's real rotationZDeg shoulder axis.
function otsShoulderVisible(camera, observer, limit = 1) {
  const project = cameraProjection(camera);
  const rot = (observer.rotationZDeg || 0) * Math.PI / 180;
  const sx = Math.cos(rot), sy = Math.sin(rot);
  const shoulderHalf = observer.height * 0.16, headHalf = observer.height * 0.06;
  const samples = [
    [0.74, [0, shoulderHalf, -shoulderHalf]],
    [0.80, [0, shoulderHalf, -shoulderHalf]],
    [0.86, [0, shoulderHalf * 0.7, -shoulderHalf * 0.7]],
    [0.92, [0, headHalf, -headHalf]],
  ];
  return samples.some(([f, offsets]) => {
    const base = actorPointAt(observer, f);
    return offsets.some(s => {
      const p = project([base[0] + sx * s, base[1] + sy * s, base[2]]);
      return p && p[2] > 0.05 && Math.abs(p[0]) <= limit && Math.abs(p[1]) <= limit;
    });
  });
}

// Perspective offsets and magnification are linear in focal length for a fixed pose.
// Keep the world marks too, so Blender can reproject them when testing a different aim.
function checkMeasuredOpening(shot,actual,planned,actors,issues,{strictBearing=false}={}){
  const V=require('./shot-view.js'),view=shot.visual?.camera?.view,project=cameraProjection(actual);
  const depth=Math.hypot(...planned.position.map((v,i)=>v-planned.target[i]));
  const bounds={reference:planned,points:[],limit:1.02,min:10,max:300};
  const include=point=>{
    bounds.points.push(point);
    const p=project(point);
    if(!p)bounds.max=0;
    else bounds.max=Math.min(bounds.max,actual.lensMm*bounds.limit/Math.max(Math.abs(p[0]),Math.abs(p[1])));
    return p;
  };
  const inside=p=>p&&Math.abs(p[0])<=bounds.limit&&Math.abs(p[1])<=bounds.limit;
  const fmt=p=>p?coordinates(p.slice(0,2)):'behind-camera';
  const focus=include(planned.target);
  if(!inside(focus))issues.add('[focus] places its opening subject outside the frame (projected='+fmt(focus)+', limit=±1.02).');
  if(focus){
    const unitLens=planned.lensMm*focus[2]/depth;
    const magnification=(actual.lensMm/focus[2])/(planned.lensMm/depth);
    bounds.min=Math.max(bounds.min,.5*unitLens);
    bounds.max=Math.min(bounds.max,2*unitLens);
    if(magnification<.5 || magnification>2)
      issues.add('[magnification] needs a measured opening consistent with the authored crop (magnification='+magnification+', expected=0.50..2.00).');
  }else issues.add('[magnification] skipped because the reference has no usable optical depth.');
  for(const item of openingSubjects(shot)){
    const subject=actors.find(a=>a.id===item.id);
    if(!subject || item.detail)continue;
    const [lo,hi]=item.bodySpan;
    for(const h of item.fullBody?[.025,(lo+hi)/2,.98]:[(lo+hi)/2]){
      const p=include(actorPointAt(subject,h));
      if(!inside(p))issues.add('[opening_crop] places '+subject.id+' outside the opening crop (fraction='+h+', projected='+fmt(p)+', limit=±1.02).');
    }
  }
  if(view || shotViewpoint(shot) || shot.visual?.camera?.backgroundView){
    const explicitBearing=strictBearing && !!(view && Object.hasOwn(V.BEARINGS,view.mode));
    const maxRad=explicitBearing?Math.PI/8:Math.PI/4,maxDeg=explicitBearing?22.5:45;
    const axis=c=>c.position.slice(0,2).map((v,i)=>v-planned.target[i]);
    const a=axis(actual),b=axis(planned),length=Math.hypot(...a)*Math.hypot(...b);
    const cos=length>.001?(a[0]*b[0]+a[1]*b[1])/length:1;
    if(shot.shot.angle!=='overhead' && length>.001 && cos<Math.cos(maxRad)){
      const deg=Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
      issues.add('[bearing] faces the wrong side for its opening viewpoint (bearingErrorDeg='+deg+', max='+maxDeg+').');
    }
  }
  if(['ground','worm','knee','hip','shoulder'].includes(shot.shot.angle) && !['ots','pov'].includes(view?.mode) && Math.abs(actual.position[2]-planned.position[2])>.4)
    issues.add('['+shot.shot.angle+'] needs a camera near its '+shot.shot.angle+' height (cameraZ='+actual.position[2]+', expected='+planned.position[2]+'±0.4).');
  if(view?.viewerId){
    const observer=actors.find(a=>a.id===view.viewerId);
    const distance=Math.hypot(...actual.position.map((v,i)=>v-planned.position[i]));
    if(observer && distance>observer.height*.4)
      issues.add('[observer] needs its camera at '+observer.id+' for '+view.mode+' (distance='+distance+', max='+observer.height*.4+').');
    if(observer && view.mode==='ots' && otsShoulderVisible(planned,observer) && !otsShoulderVisible(actual,observer)){
      issues.add('[ots_foreground] places the camera past '+observer.id+"'s shoulder so the foreground observer is absent from the frame.");
    }
  }
  return bounds;
}

function cameraPasses({win,s,b,m,scene,camera},keys,ref,actors){
  if(keys.some(key=>C.cameraErrors({...camera,...key}).length))return false;
  const issues=new Set();
  if(ref)checkMeasuredOpening(s,{...camera,...keys[0]},ref,actors,issues,{strictBearing:true});
  sheets.checkCamera(scene,s,keys,issues);
  if(issues.size)return false;
  const candidate={...b,staging:{...b.staging,camera:keys}};
  try{
    // Bind can change the opening station. Blender trials keep the verified path.
    if(win)requireTravel(win,s,candidate,camera);
    if(m.site)sites.checkCamera(m,candidate,camera);
  }catch{return false;}
  return true;
}

function bindRepair(ctx,ref,actors,bounds){
  const keys=ctx.b.staging.camera,first=keys[0];
  const low=Math.max(bounds.min/first.lensMm,...keys.map(k=>10/k.lensMm));
  const high=Math.min(bounds.max/first.lensMm,...keys.map(k=>300/k.lensMm));
  if(low<=high){
    const pad=Math.min((high-low)/2,.02);
    const scale=Math.max(low+pad,Math.min(1,high-pad));
    const adjusted=keys.map(k=>({...k,lensMm:k.lensMm*scale}));
    if(cameraPasses(ctx,adjusted,ref,actors))return adjusted;
  }
  // A bad bearing or a target behind the lens cannot be fixed by zooming.
  if(keys.length!==1)return;
  const {position,target,lensMm}=ref;
  const opening=[{...first,position,target,lensMm}];
  if(cameraPasses(ctx,opening,ref,actors))return opening;
}

// Where each shown person stands in a camera's frame, in words: side, height on screen, depth order and body turn.
// Image models follow these words more than a grey guide (loop 044 pilot), so the set's own camera states them.
/**
 * Each staged person as the set camera sees them at one instant: where the head sits on screen, how the body is
 * turned to the lens, how much of the frame height the figure takes and how far it stands. `reach` lists extra
 * world points of a person (a keyed hand), so a figure whose head is outside the frame still reads as partly in it.
 */
function screenPeople(camera,actors=[],ids=[],reach={}){
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
  const deg=Math.PI/180;
  const at=cameraProjection(camera);
  const clip=v=>Math.max(-1,Math.min(1,v)),pct=v=>Math.round((clip(v)+1)/2*100);
  const inside=point=>!!point&&Math.abs(point[0])<=1&&Math.abs(point[1])<=1;
  return ids.map(id=>actors.find(a=>a.id===id)).filter(Boolean).map(a=>{
    const point=k=>actorPointAt(a,k),head=at(point(.91)),top=at(point(1)),feet=at(point(0));
    if(!head)return {id:a.id,behind:true};
    const [hx,hy,hz]=point(.91),face=[Math.sin(a.rotationZDeg*deg),-Math.cos(a.rotationZDeg*deg)],toward=norm([camera.position[0]-hx,camera.position[1]-hy]);
    const ahead=at([hx+.05*face[0],hy+.05*face[1],hz]);
    const turn=Math.acos(Math.max(-1,Math.min(1,dot(face,toward))))/deg,side=ahead?.[0]>head[0]?'screen-right':'screen-left';
    const body=turn<30?'facing the camera':turn<65?`turned three-quarters toward the camera, facing ${side}`:turn<115?`in profile, facing ${side}`
      :turn<150?`turned three-quarters away from the camera, facing ${side}`:'with the back to the camera';
    const where=head[0]<-.6?'at the left edge':head[0]<-.2?'left of centre':head[0]<=.2?'in the centre':head[0]<=.6?'right of centre':'at the right edge';
    const span=(clip(top?.[1]??1)-clip(feet?.[1]??-1))/2,outside=Math.abs(head[0])>1.05||Math.abs(head[1])>1.05;
    // The body between the feet and the chest, and any keyed hand: what a detail frame shows of a person.
    const partly=outside&&[0,.25,.5,.75].map(k=>at(point(k))).concat((reach[a.id]||[]).map(at)).some(inside);
    return {id:a.id,depth:head[2],outside,partly,across:pct(head[0]),down:100-pct(head[1]),where,body,turn,span};
  });
}
function screenPlacement(camera,actors=[],ids=[]){
  const people=screenPeople(camera,actors,ids).map(p=>p.behind?p:{...p,
    words:`${p.id} is ${p.where} of the frame (head ${p.across}% across from the left, ${p.down}% down from the top), ${p.body}, ${p.span>.97?'filling the full frame height':'about '+Math.round(p.span*100)+'% of the frame height'}`});
  const seen=people.filter(p=>!p.behind&&!p.outside).sort((a,b)=>a.depth-b.depth);
  if(!seen.length)return '';
  const order=seen.length>1?seen.map((p,i)=>p.words+(i===0?', nearest the camera':i===seen.length-1?', farthest from the camera':'')):seen.map(p=>p.words);
  return 'Where each person is in this frame, measured from the set: '+order.join('; ')+'.';
}
const PERSON_SPAN={els:[-4.5,5.5],ls:[-.7,1.7],ws:[-.7,1.7],fs:[-.06,1.08],mfs:[.4,1.07],ms:[.55,1.06],mcu:[.7,1.04],cu:[.8,1.01],choker:[.86,.99],ecu:[.905,.955]};
const SIZE_LENS={els:24,ls:24,ws:24,fs:28,mfs:35,ms:35,mcu:50,cu:65,choker:85,ecu:100};
// With nobody blocked the frame holds this much of the standing set (or of the required landmark).
const SET_SCALE={els:1.5,ls:1.15,ws:1.15,fs:1,mfs:.8,ms:.65,mcu:.5,cu:.4,choker:.3,ecu:.2};
// Composition sizes have no crop of their own (assemble-bg-prompt.js SIZE_WORDS); each borrows a distance.
const COMPOSED={two:'mfs',three:'fs',ots:'mcu',pov:'ms',back:'ms',reaction:'cu',cutaway:'ls',insert:'ecu'};
const PITCH={high:35,bird:58,low:-25,worm:-55};
const HEIGHT_FRACTION={shoulder:.82,hip:.55,knee:.28};
function boundsOf(objects){
  const points=objects.flatMap(o=>[o.position.map((v,i)=>v-o.size[i]/2),o.position.map((v,i)=>v+o.size[i]/2)]);
  return [0,1,2].map(i=>[Math.min(...points.map(p=>p[i])),Math.max(...points.map(p=>p[i]))]);
}
const inBox=(p,o)=>p.every((v,i)=>Math.abs(v-o.position[i])<o.size[i]/2);
// Where the segment p→q enters a box, as a fraction of its length (slab test, rotation ignored), or null when it misses.
function entersBox(p,q,o){
  let t0=0,t1=1;
  for(let i=0;i<3;i++){
    const lo=o.position[i]-o.size[i]/2,hi=o.position[i]+o.size[i]/2,dv=q[i]-p[i];
    if(Math.abs(dv)<1e-9){if(p[i]<lo||p[i]>hi)return null;continue;}
    let a=(lo-p[i])/dv,b=(hi-p[i])/dv;if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)return null;
  }
  return t0;
}
// Does the segment p→q pass through a person's upright 0.4 m cylinder (body and arms)?
function hitsBody(p,q,x){
  const dx=q[0]-p[0],dy=q[1]-p[1],len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((x.position[0]-p[0])*dx+(x.position[1]-p[1])*dy)/len)):0;
  const z=p[2]+(q[2]-p[2])*t;
  return Math.hypot(p[0]+dx*t-x.position[0],p[1]+dy*t-x.position[1])<.4&&z>=x.position[2]&&z<=x.position[2]+x.height;
}
/**
 * The camera a shot's size and angle ask for in this set: aimed at the shot's blocked cast (or the set when
 * nobody is blocked), from the side the reference camera stands on, distance fitted to the lens's field of view.
 */
function shotCamera(m,{zoneId,stateId,actors=[],cast=[],size,angle,rollDeg,framing,width,height,side,mustShow=[],viewpoint,view,backgroundView,propSubject,lensMm:authoredLens}){
  const V=require('./shot-view.js');V.checked(view);
  const framingConflicts=V.framingConflicts(size,view,'',!cast.length);
  if(framingConflicts.length)throw new Error('shot_framing_conflict: '+framingConflicts.join('; '));
  const warnings=[],deg=Math.PI/180,r3=v=>v.map(x=>Math.round(x*1000)/1000);
  const unit=v=>{const n=Math.hypot(...v);return n>1e-9?v.map(x=>x/n):null;},dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
  // Zero body rotation faces -Y; +90 degrees faces +X (location-assets.md).
  const facing=a=>[Math.sin(a.rotationZDeg*deg),-Math.cos(a.rotationZDeg*deg)];
  const frame=PERSON_SPAN[size]?size:COMPOSED[size]||'ms';
  if(!PERSON_SPAN[size]&&!COMPOSED[size])warnings.push(`size ${size||'(none)'} names no crop, so the set render frames a medium shot`);
  const sensorV=36*height/width,objects=C.resolvedObjects(m,stateId).filter(o=>o.visible!==false &&
    (!zoneId || o.zoneId===zoneId || mustShow.includes(o.id) || o.zoneId==='site' && (o.id===view?.subjectId || o.role==='wall')));
  const subject=view?.subjectId&&actors.find(x=>x.id===view.subjectId),objectSubject=propSubject||(view?.subjectId&&objects.find(x=>x.id===view.subjectId));
  if(view?.subjectId&&!subject&&!objectSubject)throw new Error('shot_view_subject_missing: '+view.subjectId+' is not blocked or visible in this set');
  // visual.character lists everyone the shot shows: a person view subject sets the bearing and attention, and the
  // other blocked cast stay in frame with it (pov and ots keep their own observer rules).
  const castPeople=cast.map(id=>actors.find(a=>a.id===id)).filter(Boolean),group=subject&&!['pov','ots'].includes(view.mode)&&!view.target&&!['insert','ecu'].includes(size);
  const people=subject?[subject,...(group?castPeople.filter(x=>x!==subject):[])]:objectSubject?[]:castPeople,unblocked=cast.filter(id=>!actors.some(a=>a.id===id));
  // A pov looks from its observer: with nobody else staged it aims where the observer looks.
  if(view&&view.mode!=='pov'&&!view.target&&!objectSubject&&!people.length)throw new Error('shot_view_subject_missing: bind the opening subject before rendering its view');
  if(view&&(['insert','ecu'].includes(size)||view.subjectType==='detail')&&!view.target&&!objectSubject)throw new Error('shot_view_target_required: name the set object or give the body detail point and span from the opening blocking');
  if(view?.subjectType==='object'&&!objectSubject&&!view.target)throw new Error('shot_view_target_required: an object crop needs its set object subjectId or an explicit target');
  if(view&&angle==='over'&&view.mode!=='ots')throw new Error('shot_view_conflict: angle over needs view.mode ots');
  // The floor is where the people stand, else the lowest top surface (a floor slab's top, not its underside).
  const floor=people.length?Math.min(...people.map(x=>x.position[2])):Math.min(...objects.map(o=>o.position[2]+o.size[2]/2));
  if(unblocked.length)warnings.push(`${unblocked.join(' and ')} ${unblocked.length>1?'are':'is'} not blocked in the ${m.id} set: the render is framed on the set and the prompt places them — bind the shot's blocking with location_manage for exact places`);
  const ref=side||Object.values(m.cameras)[0],a=angle||'eye';
  const effectiveRoll=typeof rollDeg==='number'&&Number.isFinite(rollDeg)&&Math.abs(rollDeg)>=.5?rollDeg:a==='dutch'?15:0;
  // The sheet's establishing camera defines world front, independently of actor facing or a shot camera.
  const front=m.cameras[zoneId?sites.panel(zoneId,'front'):'front']||Object.values(m.cameras)[0];
  const direction=backgroundView===undefined?null:unit([front.position[0]-front.target[0],front.position[1]-front.target[1]]);
  if(backgroundView!==undefined&&!['front','back'].includes(backgroundView))throw new Error('background_view_invalid: use front or back');
  if(backgroundView!==undefined&&!direction)throw new Error('background_camera_required: the set needs a non-overhead front camera');
  const background=direction?.map(v=>backgroundView==='back'?-v:v);
  // A crop centres on the head, as the Blender check does.
  const spot=x=>actorPointAt(x,.91);
  // The lowest and highest body points the size shows.
  const shown=x=>PERSON_SPAN[frame].map(k=>actorPointAt(x,Math.max(0,Math.min(1,k))));
  let lensMm=SIZE_LENS[frame],target,span,spread=0,deep=0,u,eye,position;
  const fit=(dist,height,width=0)=>Math.max(12,Math.min(135,(sensorV/2)*dist/(height/2),width?18*dist/(width/2):Infinity));
  const pov=view?view.mode==='pov':size==='pov'||viewpoint==='pov';
  const observer=view?.viewerId?actors.find(x=>x.id===view.viewerId):null;
  if(view?.viewerId&&!observer)throw new Error('shot_view_observer_missing: '+view.viewerId+' needs opening blocking');
  const viewer=pov?(observer||actors.find(x=>!cast.includes(x.id)&&x.gazeTarget&&(cast.includes(x.gazeTarget)||!cast.length))||people[1]):null;
  if(pov&&!viewer)warnings.push('pov needs a blocked viewer whose gaze names the seen character or object; the render frames the shot from the front');
  if(view?.perspective && ['reflection','inside-object','voyeuristic'].includes(view.perspective))
    warnings.push(`perspective ${view.perspective}: the 3D blockout frames the direct camera line; stage the ${view.perspective} element in the set or compose it in the painted picture`);
  if(viewer){
    // Point of view: the lens sits just in front of the viewer's eyes and looks where they look.
    const seen=subject||actors.find(x=>x.id===viewer.gazeTarget),object=objectSubject||objects.find(o=>o.id===viewer.gazeTarget);
    const from=actorPointAt(viewer,.93);
    target=view?.target?[...view.target.point]:seen?actorPointAt(seen,.93):object?object.position:[from[0]+facing(viewer)[0]*3,from[1]+facing(viewer)[1]*3,from[2]];
    const delta=target.map((v,i)=>v-from[i]),dist=Math.hypot(...delta);
    const dir=dist>1e-6?delta.map(v=>v/dist):[0,-1,0];
    const offset=dist>1e-6?Math.min(.3,dist*.5):.3;
    position=from.map((v,i)=>v+dir[i]*offset);
    const explicitLens=Number.isFinite(authoredLens)&&authoredLens>0?Math.max(12,Math.min(135,authoredLens)):null;
    lensMm=explicitLens??(view?.target?fit(Math.hypot(...position.map((v,i)=>v-target[i])),view.target.span):35);
    if(view && a==='ground' && (viewer.crownHeight??viewer.height)>.5)warnings.push('A ground-level POV needs a low observer pose. Check the opening blocking.');
    if(['shoulder','hip','knee','bird','worm','overhead'].includes(a))warnings.push(`pov keeps the lens at the observer's eye height, so angle ${a} cannot independently move the camera height`);
  } else if((view?view.mode==='ots':size==='ots'||a==='over')&&(observer?(people.length>=1||!!objectSubject||!!view?.target):people.length>=2)){
    // Over the shoulder: past the second listed person's shoulder onto the first (or a set object / detail target), on the reference camera's side of their line.
    const near=observer||people[1],far=people[0];
    const farPoint=view?.target?view.target.point:far?spot(far):objectSubject.position;
    const dir=unit([farPoint[0]-spot(near)[0],farPoint[1]-spot(near)[1]])||[0,1];
    let lateral=[-dir[1],dir[0]];
    if(dot(lateral,[ref.position[0]-near.position[0],ref.position[1]-near.position[1]])<0)lateral=lateral.map(v=>-v);
    const behind=actorPointAt(near,.95);
    position=[behind[0]-dir[0]*.55+lateral[0]*.32,behind[1]-dir[1]*.55+lateral[1]*.32,behind[2]];
    let fitHeight,fitWidth=0;
    if(view?.target){
      target=[...view.target.point];
      fitHeight=Math.max(.05,view.target.span);
    } else if(far){
      const [lo,hi]=PERSON_SPAN[frame],farLo=actorVerticalAt(far,lo),farHi=actorVerticalAt(far,hi);
      target=[...spot(far).slice(0,2),(farLo+farHi)/2];
      fitHeight=Math.max(.05*far.height,farHi-farLo)*1.25;
    } else {
      const objScale=size==='insert'?1.3:SET_SCALE[frame];
      target=[...objectSubject.position];
      fitHeight=Math.max(.05,objectSubject.size[2]*objScale);
      fitWidth=(Math.abs(lateral[0])*objectSubject.size[0]+Math.abs(lateral[1])*objectSubject.size[1])*objScale;
    }
    const fitSubject=p=>fit(Math.hypot(...p.map((v,i)=>v-target[i])),fitHeight,fitWidth);
    const wallClear=p=>!objects.some(o=>o.role==='wall'&&o.kind!=='mesh'&&entersBox(p,target,o)!==null);
    if(a==='low'||a==='high'){
      // Keep the same side of the line and aim above or below the far subject's framing point.
      const shoulder=position[2], clearance=Math.max(.08,Math.min(.18,near.height*.08));
      position[2]=a==='low'?Math.min(shoulder-clearance,target[2]-clearance):Math.max(shoulder+clearance,target[2]+clearance);
      const minimumHeight=Math.min(floor,near.position[2])+.15;
      if(position[2]<minimumHeight){
        position[2]=minimumHeight;
        warnings.push('The floor limits the low over-the-shoulder camera height.');
      }
      const shoulderAxis=[Math.cos(near.rotationZDeg*deg),Math.sin(near.rotationZDeg*deg)];
      const armSide=dot(shoulderAxis,lateral)<0?-1:1;
      const arm=[near.position[0]+shoulderAxis[0]*armSide*near.height*.2,
        near.position[1]+shoulderAxis[1]*armSide*near.height*.2,near.position[2]+near.height*.76];
      const keepsArm=p=>{
        const proj=cameraProjection({position:p,target,lensMm:fitSubject(p),rollDeg:effectiveRoll,width,height})(arm);
        return !!proj&&proj[2]>.05&&Math.abs(proj[0])<1&&Math.abs(proj[1])<1;
      };
      const adjusted=[0,.6,1.2,1.8].map(distance=>[
        position[0]-dir[0]*distance,position[1]-dir[1]*distance,position[2],
      ]).find(p=>keepsArm(p)&&wallClear(p));
      if(adjusted)position=adjusted;
      else warnings.push('The requested angle and crop may push the foreground shoulder out of frame; check the set render.');
    } else if(!['eye','over','dutch','shoulder'].includes(a))warnings.push(`angle ${a} cannot be rendered while holding this over-the-shoulder setup; the set camera stays at shoulder height`);
    lensMm=fitSubject(position);
    if((a==='eye'||a==='over')&&!otsShoulderVisible({position,target,lensMm,rollDeg:effectiveRoll,width,height},near)){
      const adjusted=[.6,1.2,1.8].map(distance=>[
        position[0]-dir[0]*distance,position[1]-dir[1]*distance,position[2],
      ]).find(p=>wallClear(p)&&otsShoulderVisible({position:p,target,lensMm:fitSubject(p),rollDeg:effectiveRoll,width,height},near));
      if(adjusted){
        position=adjusted;
        lensMm=fitSubject(position);
      }
    }
  } else {
    if(size==='ots'||a==='over')warnings.push('over the shoulder needs two blocked people; the render frames the first from the front');
    if(view?.mode==='ots')throw new Error('shot_view_subject_missing: ots needs a blocked subject and observer');
    if(view?.target){
      target=[...view.target.point];span=view.target.span;eye=target[2];
      // The detail itself is centred. Identity references do not force the face into this crop.
      u=people.length?facing(people[0]):[0,-1];
    } else if(people.length&&size!=='insert'&&size!=='cutaway'){
      const [rawLo,rawHi]=PERSON_SPAN[frame];
      const baseSpan=Math.max(.05,rawHi-rawLo);
      const hr=framing?.headroom;
      const lo=rawLo;
      const hi=hr==='vast'?rawHi+baseSpan*.35:hr==='generous'?rawHi+baseSpan*.12:hr==='tight'?Math.min(rawHi,1.015):hr==='oppressive'?Math.min(rawHi,1.002):hr==='cropped'?Math.min(rawHi,.965):rawHi;
      const bottom=Math.min(...people.map(x=>actorVerticalAt(x,lo))),top=Math.max(...people.map(x=>actorVerticalAt(x,hi)));
      // A leaning body runs through the crop at a slant: centre on the part shown, not on the head alone.
      const ends=people.map(shown),mid=i=>ends.reduce((s,[p,q])=>s+(p[i]+q[i])/2,0)/people.length;
      const centre=[mid(0),mid(1)];
      target=[...centre,people.some(x=>x.lean)?mid(2):(bottom+top)/2];span=Math.max(.05,top-bottom);eye=Math.max(...people.map(x=>actorPointAt(x,.93)[2]));
      if(people.length===1)u=!view&&side&&!viewpoint?unit([ref.position[0]-target[0],ref.position[1]-target[1]])||facing(people[0]):facing(people[0]);
      else{
        // Two or more: square to their line, on the side their faces turn to, or — facing each other — the reference camera's side (180° rule).
        const axis=[0,1].map(i=>spot(people[1])[i]-spot(people[0])[i]);
        const sum=people.reduce((s,x)=>{const f=facing(x);return [s[0]+f[0],s[1]+f[1]];},[0,0]);
        u=unit([-axis[1],axis[0]])||[0,-1];
        if(dot(u,Math.hypot(...sum)>.5?sum:[ref.position[0]-centre[0],ref.position[1]-centre[1]])<0)u=u.map(v=>-v);
        const lateral=[-u[1],u[0]],across=people.map(x=>dot(lateral,spot(x)));
        spread=Math.max(...across)-Math.min(...across)+1;   // half a metre beyond each centre holds the shoulders and arms
      }
      if(!view&&viewpoint==='side'&&people.length===1){
        u=[-u[1],u[0]];
        if(dot(u,[ref.position[0]-centre[0],ref.position[1]-centre[1]])<0)u=u.map(v=>-v);
      }
      if(!view&&(size==='back'||viewpoint==='rear'))u=u.map(v=>-v);
    } else {
      // Nobody blocked, an insert or a cutaway: frame the required landmarks, or the standing set without its walls.
      if(size==='insert'&&!mustShow.length)warnings.push('insert names no object: bind the shot with mustShow so the render closes on it');
      const named=objectSubject?[objectSubject]:objects.filter(o=>mustShow.includes(o.id)),standing=objects.filter(o=>o.size[2]>=.3&&o.role!=='wall');
      const box=boundsOf(named.length?named:standing.length?standing:objects),scale=size==='insert'&&named.length?1.3:SET_SCALE[frame];
      target=box.map(([lo,hi])=>(lo+hi)/2);
      u=unit([ref.position[0]-target[0],ref.position[1]-target[1]])||[0,-1];
      const lateral=[-u[1],u[0]],extent=box.map(([lo,hi])=>hi-lo);
      span=extent[2]*scale;spread=(Math.abs(lateral[0])*extent[0]+Math.abs(lateral[1])*extent[1])*scale;eye=floor+1.6;
    }
    if(view&&V.BEARINGS[view.mode]!==undefined){
      const f=people.length?facing(people[0]):[0,-1],r=V.BEARINGS[view.mode]*deg;
      u=[f[0]*Math.cos(r)-f[1]*Math.sin(r),f[0]*Math.sin(r)+f[1]*Math.cos(r)];
      if(people.length>1){const across=people.map(x=>dot([-u[1],u[0]],spot(x)));spread=Math.max(...across)-Math.min(...across)+1;}
      if(objectSubject&&!view.target){
        const scale=size==='insert'?1.3:SET_SCALE[frame],e=objectSubject.size;
        span=e[2]*scale;spread=(Math.abs(u[1])*e[0]+Math.abs(u[0])*e[1])*scale;eye=target[2];
      }
    }
    if(background&&!view&&!viewpoint&&size!=='back'){
      const authored=side&&unit([ref.position[0]-target[0],ref.position[1]-target[1]]);
      u=authored&&dot(authored,background)>0?authored:background;
      // Refit the horizontal span after changing the world bearing.
      if(people.length&&size!=='insert'&&size!=='cutaway'){
        const across=people.map(x=>dot([-u[1],u[0]],spot(x)));
        spread=people.length>1?Math.max(...across)-Math.min(...across)+1:0;
      } else {
        const named=objects.filter(o=>mustShow.includes(o.id)),standing=objects.filter(o=>o.size[2]>=.3&&o.role!=='wall');
        const box=boundsOf(named.length?named:standing.length?standing:objects),e=box.map(([lo,hi])=>hi-lo);
        spread=(Math.abs(u[1])*e[0]+Math.abs(u[0])*e[1])*(size==='insert'&&named.length?1.3:SET_SCALE[frame]);
      }
    }
    // It also reaches sideways and toward the lens.
    if(!view?.target&&size!=='insert'&&size!=='cutaway')for(const x of people.filter(x=>x.lean)){
      const [p,q]=shown(x),reach=[q[0]-p[0],q[1]-p[1]],along=Math.abs(dot(u,reach)),edge=PERSON_SPAN[frame][0]<0?.2*x.height:0;
      spread=Math.max(spread,Math.abs(dot([-u[1],u[0]],reach))+edge);
      if(a==='overhead')span=Math.max(span,along+edge);else deep=Math.max(deep,along/2);
    }
    const rollRad=Math.abs(effectiveRoll)*deg,cr=Math.cos(rollRad),sr=Math.sin(rollRad);
    const widthEst=Math.max(spread,people.length?.5:0);
    const effSpan=effectiveRoll?span*cr+widthEst*sr:span;
    const effSpread=effectiveRoll?spread*cr+span*sr:spread;
    const d=Math.max(effSpan/2/((sensorV/2)/lensMm),effSpread/2/(18/lensMm),.35)+deep;
    if(!['eye','shoulder','hip','knee','ground','low','worm','high','bird','overhead','dutch','over','pov'].includes(a))warnings.push(`angle ${a} has no camera height, so the set render stays at eye level`);
    const walls=objects.filter(o=>o.role==='wall' && o.kind!=='mesh');
    const levelHeight=HEIGHT_FRACTION[a]
      ? (people.length?Math.max(...people.map(x=>actorPointAt(x,HEIGHT_FRACTION[a])[2])):floor+1.6*HEIGHT_FRACTION[a])
      : undefined;
    // One camera on direction v: the angle's height and pitch. A wall between it and the subject brings it in,
    // at the same height, 0.25 m short of the wall, and the lens widens to keep the framing.
    const place=v=>{
      const at=(dist,z)=>[target[0]+v[0]*dist,target[1]+v[1]*dist,z];
      const floorClear=a==='worm'?floor+.15:floor+.3;
      let p=a==='overhead'?[target[0]+v[0]*.001,target[1]+v[1]*.001,target[2]+d]:PITCH[a]?at(d*Math.cos(PITCH[a]*deg),Math.max(floorClear,target[2]+d*Math.sin(PITCH[a]*deg))):a==='ground'?at(d,floor+.15):levelHeight!==undefined?at(d,Math.max(floor+.15,levelHeight)):at(d,eye),lens=lensMm;
      if(a==='worm'){
        const rise=target[2]-p[2],horiz=Math.hypot(p[0]-target[0],p[1]-target[1]);
        if(rise>.1 && Math.atan2(rise,horiz)/deg<35){
          const desiredHoriz=Math.max(.35,rise/Math.tan(45*deg));
          if(desiredHoriz<horiz){
            const closer=at(desiredHoriz,p[2]);
            const closerLens=fit(Math.hypot(desiredHoriz,rise),span,spread);
            if(closerLens>=14 && !walls.some(w=>!inBox(target,w)&&entersBox(target,closer,w)!==null)){
              p=closer;lens=Math.min(lens,closerLens);
            }
          }
        }
      }
      const hits=walls.map(w=>inBox(target,w)?null:entersBox(target,p,w)).filter(t=>t!==null);
      if(hits.length){
        const len=Math.hypot(...p.map((x,i)=>x-target[i])),t=Math.max(.35/len,Math.min(...hits)-.25/len);
        p=[target[0]+(p[0]-target[0])*t,target[1]+(p[1]-target[1])*t,p[2]];lens=Math.min(lens,fit(Math.hypot(...p.map((x,i)=>x-target[i])),span,spread));
      }
      return {p,lens,v};
    };
    let best=place(u);
    if(!view?.target&&people.length&&size!=='insert'&&size!=='cutaway'){
      // Someone off the shot or a standing object between the lens and a framed face: swing round the subject, the reference camera's side first.
      // Each framed person is checked at their face and two lower heights the size keeps in frame, across their width.
      const [lo]=PERSON_SPAN[frame],base=Math.max(lo,0),others=actors.filter(x=>!people.includes(x)),solids=objects.filter(o=>o.size[2]>=.3&&o.role!=='wall');
      const marks=p=>people.flatMap(x=>{const side=unit([-(p[1]-x.position[1]),p[0]-x.position[0]])||[1,0];
        return [.93,base+(.93-base)*.6,base+(.93-base)*.2].map(k=>actorPointAt(x,k)).flatMap(at=>[-.25,0,.25].map(w=>[at[0]+side[0]*w,at[1]+side[1]*w,at[2]]));});
      const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      // Someone off the shot who stands nearer than the subject and inside the frame fills its foreground.
      const fills=(p,lens)=>{
        const f=unit(sub(target,p)),r=unit([f[1],-f[0],0])||[1,0,0],up=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]],near=dot3(sub(target,p),f);
        return others.filter(x=>{const v=sub([x.position[0],x.position[1],x.position[2]+x.height*.6],p),z=dot3(v,f);
          // A sliver of a shoulder at the edge is fine; a body reaching a tenth into the frame is not.
          return z>0&&z<near&&Math.abs(dot3(v,r)/z/(18/lens))-.4/z/(18/lens)<.9&&Math.abs(dot3(v,up)/z/((sensorV/2)/lens))<1.3;}).length;
      };
      const hidden=p=>solids.some(o=>inBox(p,o))?Infinity:marks(p).filter(q=>others.some(x=>hitsBody(p,q,x))||solids.some(o=>!inBox(q,o)&&entersBox(p,q,o)!==null)).length;
      const toward=Math.sign(u[0]*(ref.position[1]-target[1])-u[1]*(ref.position[0]-target[0]))||1;
      // Turns stay within 80° so the framed faces still turn toward the lens.
      const tried=(view||background?[0]:[0,20,40,60,80]).flatMap(t=>t?[t*toward,-t*toward]:[0]).map(t=>{const c=Math.cos(t*deg),s=Math.sin(t*deg),x=place([u[0]*c-u[1]*s,u[0]*s+u[1]*c]);
        const n=hidden(x.p);return {t,...x,n,score:n*10+fills(x.p,x.lens)};});
      // The first clean side, else the least blocked one.
      const clear=tried.reduce((m,x)=>x.score<m.score?x:m);
      if(clear.n)warnings.push(`something stands between the camera and the subject from every side tried; the render keeps the least blocked view (${clear.n} of ${marks(clear.p).length} body points hidden)`);
      if(clear.t)warnings.push(`the camera turned ${Math.abs(clear.t)}° round the subject so ${others.length?others.map(x=>x.id).join(' or ')+' or ':''}the set does not block or crowd the view`);
      best=clear;
    }
    if(best.lens<lensMm-.05)warnings.push(`the walls hold the camera ${Math.hypot(...best.p.map((x,i)=>x-target[i])).toFixed(1)} m from the subject, so the lens widens from ${lensMm} to ${best.lens.toFixed(0)} mm`);
    position=best.p;lensMm=best.lens;
    // Everyone the shot shows keeps their whole head (and rolled silhouette) in frame: a person much nearer the lens
    // or rotated by a dutch roll projects wider than the unrolled fit assumes, so the lens widens to keep them inside.
    if((people.length>1 || (effectiveRoll && people.length>0)) && !view?.target){
      const basis=require('./world-projection.js').basisFromTarget(position,target,effectiveRoll);
      if(basis){
        const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
        const [lo]=PERSON_SPAN[frame];
        const heights=effectiveRoll?[Math.max(0,lo),.95]:[.91];
        const reach=Math.max(...people.flatMap(x=>heights.map(k=>{
          const v=actorPointAt(x,k).map((n,i)=>n-position[i]);
          const z=dot3(v,basis.forward);
          if(z<=.05)return 0;
          const pad=(k>.8?.09:.18)*x.height;
          const rx=(Math.abs(dot3(v,basis.right))+pad)/z/(18/lensMm);
          const ry=(Math.abs(dot3(v,basis.up))+pad)/z/((sensorV/2)/lensMm);
          return effectiveRoll?Math.max(rx,ry):rx;
        })));
        if(reach>.92){const wide=Math.max(12,lensMm*.92/reach);
          if(lensMm-wide>=.5)warnings.push(`a shown person stands near the lens${effectiveRoll?' under camera roll':''}, so it widens from ${lensMm.toFixed(0)} to ${wide.toFixed(0)} mm to keep every shown head in frame`);lensMm=wide;}
      }
    }
    // Apply authored horizontal framing offset (edge_isolated / short_sided / rule_of_thirds / prop_counterweight).
    if(framing?.subjectPlacement && !view?.target && !pov){
      const sp=framing.subjectPlacement, wideFrame=width>=height;
      const defaults={'far-left':wideFrame?.22:.28,'left-third':.33,center:.5,'right-third':.67,'far-right':wideFrame?.78:.72};
      const anchorX=typeof sp.anchorX==='number'&&Number.isFinite(sp.anchorX)?sp.anchorX:defaults[sp.horizontal];
      if(anchorX!==undefined && Math.abs(anchorX-.5)>=.02){
        const basis=require('./world-projection.js').basisFromTarget(position,target,effectiveRoll);
        if(basis){
          const dist=Math.hypot(...position.map((v,i)=>v-target[i]));
          const visW=2*dist*(18/lensMm);
          // Shifting the aim point right moves the subject left in screen space.
          const shift=(.5-anchorX)*visW;
          target=[target[0]+basis.right[0]*shift, target[1]+basis.right[1]*shift, target[2]+basis.right[2]*shift];
        }
      }
    }
  }
  if(a==='worm'){
    const pitchUp=Math.atan2(target[2]-position[2],Math.hypot(position[0]-target[0],position[1]-target[1]))/deg;
    if(pitchUp<25)warnings.push(`worm: floor clearance and crop limit upward pitch to ${pitchUp.toFixed(1)}°; move closer or widen the lens for a steeper worm's-eye angle`);
  }
  if(['hip','knee'].includes(a)){
    const pitchUp=Math.atan2(target[2]-position[2],Math.hypot(position[0]-target[0],position[1]-target[1]))/deg;
    if(pitchUp>20)warnings.push(`${a}: tight framing at ${a} height tilts ${pitchUp.toFixed(1)}° upward; use a wider size or low angle if an upward tilt is unintended`);
  }
  if(background&&dot([position[0]-target[0],position[1]-target[1]],background)<-1e-6)
    throw new Error('background_view_conflict: the opening subject view faces the opposite background direction; correct backgroundView, the subject view or actor blocking before generating');
  return {camera:{position:r3(position),target:r3(target),lensMm:Math.round(lensMm*10)/10,...(effectiveRoll?{rollDeg:Math.round(effectiveRoll*10)/10}:{}),width,height},warnings};
}
/**
 * The set seen from the shot's own camera (shotCamera), rendered once per input fingerprint into
 * locations/<shot>-frame-<fingerprint>/ with start and end poses: the start image's composition source.
 */
function shotViewpoint(s){
  const cam=s.visual?.camera||{},picked=require('./film-techniques.js').selected(s);
  if(cam.view)return require('./shot-view.js').checked(cam.view).mode;
  const explicit=picked.find(t=>t.entry?.fields.viewpoint)?.entry.fields.viewpoint||(cam.rear?'rear':cam.pov?'pov':undefined);
  const move=String(cam.movement||picked.find(t=>t.entry?.fields.movement)?.entry.fields.movement||'');
  return explicit||(/tracking from behind/i.test(move)?'rear':/truck parallel/i.test(move)?'side':undefined);
}
function shotFrame(win,index,dir,{manifest,guideFrame,cast=[],size,angle,width,height}){
  if(typeof manifest!=='string'||path.isAbsolute(manifest))throw new Error('location manifest must be relative to storyboard');
  const p=path.resolve(dir,manifest),m=load(p),s=win.SCENES?.[index];
  if(!s?.id||!/^s\d{4,}$/.test(s.id))throw new Error('stable shot id required');
  requireSites(win,dir,[s.id]);
  const warnings=[],b=s.shot?.location,bound=b&&b.id===m.id&&b.revision===m.revision?b:null;
  if((m.site || b?.staging) && (!bound || path.resolve(dir,b.manifest)!==p))
    throw new Error('Staged shot and location sheet name different manifests; rebind this shot');
  if(b&&!bound)warnings.push(`the shot is bound to ${b.id} v${b.revision}, not the sheet's ${m.id} v${m.revision}, so its blocking stays out of the render`);
  const stateId=bound?.stateId||Object.keys(m.states)[0],endStateId=bound?.endStateId||stateId,blocking=bound?.blocking||null;
  if(!bound&&Object.keys(m.states).length>1)warnings.push(`the render shows the set's first state (${m.states[stateId].label}); bind the shot with location_manage to choose another`);
  // The render keeps the picture's aspect, at most 1280 px on the long side, in even pixels.
  const survey=m.site?Object.values(m.survey||{}).map(f=>f.sha256):[];
  const k=Math.min(1,1280/Math.max(width,height)),w=2*Math.round(width*k/2),h=2*Math.round(height*k/2);
  const ref=bound?(bound.camera||m.cameras[bound.cameraId]):undefined,cam=s.visual?.camera||{};
  if(bound?.staging){
    const ctx=context(win,index,dir), fingerprint=signature(ctx);
    const guide=s.visual?.stagingPreview;
    if(!guide || guide.fingerprint!==fingerprint || guide.evidenceKey && guide.evidenceKey!==renderEvidence(guide))throw new Error('blender_previz_required: render the current staging sheet for '+s.id+' with location_manage action animatic');
    const row=s.visual.guideFrames?.[guideFrame-1];
    const anchor=row?.cameraAnchor ?? (row?.triggers?.includes('opening') && row?.momentIds?.length ? 'start' : undefined);
    const pose=row?.momentIds?.length;
    const guideImage=anchor==='start'||anchor==='end'?guide[anchor]:anchor==='via'||pose?guide.waypoints?.[guideFrame]:undefined;
    if((anchor||pose)&&!guideImage)throw new Error('blender_previz_required: missing camera guide '+guideFrame+' for '+s.id);
    for(const frame of [guide.start,guide.end,...(guideImage?[guideImage]:[])])if(fileHash(safe(dir,frame.path))!==frame.sha256)throw new Error('Staged guide changed; render a fresh preview');
    // Read the lens Blender actually used, including the common portrait adjustment.
    const fit=guide.contact?.portraitFit;
    if(portraitFit(ctx)){
      if(!fit || !guide.evidenceKey || !(fit.scale>=.67 && fit.scale<=1))throw new Error('blender_previz_required: restage the portrait camera for '+s.id);
      ctx.camera.lensMm*=fit.scale;
      ctx.camera.end.lensMm*=fit.scale;
    }
    const screens=layout.projections(s);
    const conflicts=screens[guideFrame ?? 0]?.conflicts;
    if(conflicts?.length)warnings.push('guide_subject_mismatch: '+s.id+' '+(guideFrame?'guide '+guideFrame:'opening')+
      ' shows '+conflicts.join(', ')+' outside the selected subjects. Check the camera crop and visibleSubjects before generating.');
    const selected=screens[guideFrame ?? 0]?.selected;
    const chosen=(blocking?.actors||[]).filter(a=>guideFrame || !selected || selected.includes(a.id)),posed=openingActors(ctx.b,ctx.sheetModels);
    const instant=anchor==='end'?1:ctx.waypoints.find(mark=>mark.guideFrame===guideFrame)?.at??0;
    const zoneId=ctx.zones.findLast(mark=>mark.at<=instant)?.zoneId;
    const visibleBinding=blocking && !guideFrame && selected ? {...bound,blocking:chosen.length ? {...blocking,actors:chosen} : null} : bound;
    let guideCamera=ctx.camera;
    if(anchor==='end') guideCamera={...ctx.camera,...ctx.camera.end};
    else if(guideFrame && (anchor==='via'||pose)){
      const keys=ctx.b?.staging?.camera||[];
      if(keys.length){
        const at=Math.max(0,Math.min(1,instant));
        const hi=keys.findIndex(k=>k.at>=at);
        const aKey=hi<=0?keys[0]:keys[hi-1], bKey=hi<0?keys[keys.length-1]:keys[hi];
        const t=bKey.at>aKey.at?(at-aKey.at)/(bKey.at-aKey.at):0;
        const lerp=(u,v)=>u+(v-u)*t;
        guideCamera={...ctx.camera,
          position:aKey.position.map((v,i)=>lerp(v,bKey.position[i])),
          target:aKey.target.map((v,i)=>lerp(v,bKey.target[i])),
          lensMm:lerp(aKey.lensMm,bKey.lensMm),
          rollDeg:lerp(aKey.rollDeg??0,bKey.rollDeg??0)};
      }
    }
    return {id:m.id,name:foreign(m.name)?m.id:m.name,revision:m.revision,manifest,manifestSha256:bound.manifestSha256,stateId,endStateId,zoneId,...(survey.length?{survey}:{}),
      camera:ctx.camera,endCamera:{...ctx.camera,...ctx.camera.end},guideCamera,blocked:!!blocking,fingerprint,renderer:'blender',masks:{},
      // An imported .blend records its bounds, which a seated or bent pose makes shorter than the person.
      standIns:ctx.sheetModels.filter(m=>m.kind==='character'&&!m.recipe.source).map(m=>({id:m.id,height:m.recipe.height})),
      people:(blocking?.actors||[]).map(a=>({id:a.id,color:a.color})),placement:screenPlacement(ctx.camera,posed,cast.filter(id=>!selected||selected.includes(id))),
      // Every stand-in of the opening frame as the camera sees it, with where it looks: the words a picture painted over the frame needs.
      figures:screenPeople(ctx.camera,posed,chosen.map(a=>a.id),
        Object.fromEntries((bound.staging.actors||[]).map(a=>[a.id,(a.hands||[]).flatMap(hand=>(hand.keys||[]).filter(key=>key.at===0).map(key=>key.position))])))
        .map(figure=>({...layout.openingFigure(figure,screens[0]?.heads),gaze:(blocking?.actors||[]).find(a=>a.id===figure.id)?.start?.gazeTarget})),
      // Who is not in the opening frame and stands whole in the closing one: a person who enters, or whom the move reveals.
      entering:screenPeople({...ctx.camera,...ctx.camera.end},C.actorsAt(blocking,'end'),(blocking?.actors||[]).map(a=>a.id))
        .filter(figure=>!figure.behind&&!figure.outside).map(figure=>figure.id),
      screenLayout:screens[guideFrame ?? 0]?.text,selected,
      setLandmarks:screens[0]?.set,
      guideImage,start:guide.start,end:guide.end,prompt:locationPrompt(m,{...visibleBinding,zoneId},'start',true),endPrompt:locationPrompt(m,bound,'end',true),warnings};
  }
  const viewpoint=shotViewpoint(s);
  const shot=shotCamera(m,{zoneId:bound?.zoneId,stateId,actors:C.actorsAt(blocking,'start'),cast,size,angle,rollDeg:cam.rollDeg,framing:s.shot?.framing,width:w,height:h,side:ref,mustShow:bound?.mustShow||[],viewpoint,view:cam.view,backgroundView:cam.backgroundView??'front',lensMm:cam.lensMm});
  // Text cannot specify a Blender transform. Without an authored endpoint a moving shot uses text for its landing,
  // rather than locking its end image to a second render of the opening camera.
  const fixed=/^(static|fixed|locked)/i.test(String(cam.movement||'').trim());
  const moving=!fixed&&!!(cam.movement||cam.end||ref?.end);
  const endCamera=!moving?shot.camera:ref?.end?{...shot.camera,...ref.end,width:w,height:h}:null;
  if(m.site)sites.checkCamera(m,bound,{...shot.camera,end:endCamera});
  if(endCamera)assert(C.cameraErrors(endCamera));
  else warnings.push('the moving shot has no numeric camera endpoint; its end image follows camera.end and the move in text, without a locked set end composition — author shot.location.camera.end for an exact Blender landing');
  // The three.js guide is the default: flat greys and coloured people, composition only. Blender renders the set's own
  // colours when it is the saved previz renderer and the set has a Blender build.
  const wantBlender=!!m.site||win.PRODUCTION?.previz?.renderer==='blender',renderer=wantBlender&&m.assets.blend?'blender':'threejs';
  if(wantBlender&&!m.assets.blend)warnings.push(`the saved previz renderer is Blender, but the ${m.id} set was built without Blender, so its three.js guide frames the shot`);
  const manifestSha256=fileHash(p),fingerprint=digest({manifestSha256,stateId,endStateId,blocking,camera:shot.camera,endCamera,renderer});
  const relative='locations/'+s.id+'-frame-'+fingerprint.slice(0,16),output=safe(dir,relative);
  if(!['start','end'].every(n=>fs.existsSync(path.join(output,n+'.png')))){
    const tmp=output+'.rendering-'+process.pid;fs.rmSync(tmp,{recursive:true,force:true});
    const cameras={start:shot.camera,end:endCamera||shot.camera};
    try{
      if(renderer==='blender')blender({action:'render',manifest:m,blend:safe(path.dirname(p),(m.assets.render||m.assets.blend).path),stateId,endStateId,blocking,cameras,output:tmp,fingerprint});
      else G.render({manifest:m,stateId,endStateId,startActors:C.actorsAt(blocking,'start'),endActors:C.actorsAt(blocking,'end'),cameras},tmp);
    }
    catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw new Error('location_render_failed: '+e.message);}
    fs.rmSync(output,{recursive:true,force:true});fs.renameSync(tmp,output);
  }
  const frame=n=>({path:relative+'/'+n+'.png',sha256:fileHash(path.join(output,n+'.png'))}),scope={stateId,endStateId,zoneId:bound?.zoneId,route:bound?.route,mustShow:bound?.mustShow||[],blocking};
  // The three.js lane also keeps each person's silhouette (<frame>-mask.png) for the composition check after generation.
  const masks=renderer==='threejs'?Object.fromEntries(['start','end'].filter(n=>fs.existsSync(path.join(output,n+'-mask.png'))).map(n=>[n,relative+'/'+n+'-mask.png'])):{};
  const people=(blocking?.actors||[]).map(a=>({id:a.id,color:a.color}));
  // Someone the shot shows whom the guide camera leaves out would be drawn where the words put them, not where the set does.
  const boxes=path.join(output,'boxes.json'),framed=fs.existsSync(boxes)?new Set(read(boxes).start.map(b=>b.id)):null;
  const outside=framed?cast.filter(id=>people.some(x=>x.id===id)&&!framed.has(id)):[];
  if(outside.length)warnings.push(`guide_cast_outside: ${outside.join(' and ')} ${outside.length>1?'are':'is'} in the shot's cast but outside the ${m.id} guide camera; move the blocking or the view so the camera holds them, or take them off the shot's on-screen cast`);
  const unsaid=[[m.name,'name'],[m.states[stateId].label,'state label'],[m.states[endStateId].label,'end state label']].filter(([v])=>foreign(v)).map(([,k])=>k)
    .concat(C.resolvedObjects(m,stateId).some(o=>foreign(o.label))?['object labels']:[],m.invariants.some(foreign)?['invariants']:[]);
  if(unsaid.length)warnings.push(`the ${m.id} set's ${[...new Set(unsaid)].join(', ')} are not in English and stay out of the image prompt (the render still shows the set) — write them in English in the set spec`);
  const placement=blocking?screenPlacement(shot.camera,C.actorsAt(blocking,'start'),cast):'';
  return {id:m.id,name:foreign(m.name)?m.id:m.name,revision:m.revision,manifest:path.relative(dir,p),manifestSha256,stateId,endStateId,...(survey.length?{survey}:{}),camera:shot.camera,endCamera,blocked:!!blocking,fingerprint,renderer,masks,people,placement,
    start:frame('start'),end:frame('end'),prompt:locationPrompt(m,scope,'start',true),endPrompt:locationPrompt(m,scope,'end',true,!!endCamera),warnings:[...warnings,...shot.warnings]};
}
// The location sheet's front and back panels against the set seen from the sheet's two cameras (panelCameras): a
// guide for each view at the panel's size, and when the panel exists its alignment score and overlay. Cached by inputs
// under locations/<id>-<view>-<fingerprint>/; the board is not written. Paint a missing or misaligned panel from its guide.
function panelMatch(win,dir,locationId,views=['front','back'],zoneId){
  const entry=(win.SB_DOC?.locations||[]).find(l=>l?.id===locationId);
  if(!entry)throw new Error('unknown location id: '+locationId);
  if(typeof entry.manifest!=='string'||path.isAbsolute(entry.manifest))throw new Error(`location_set_missing: ${locationId} names no built set; build one with location_manage build and write its manifest, relative to the storyboard, on the sheet`);
  const p=path.resolve(dir,entry.manifest),m=load(p),manifestSha256=fileHash(p),stateId=m.site?.openState||Object.keys(m.states)[0],wide=win.FORMAT==='youtube-long-16x9';
  const slug=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,54}$/.test(locationId)?locationId:digest(locationId).slice(0,16),result={location:locationId,manifest:entry.manifest,stateId,views:{}};
  if(m.site && (!m.site.zones.some(z=>z.id===zoneId) || manifestSha256!==entry.manifestSha256 || locationId!==m.id))
    throw Error('whole_set_required: match the pinned zone and revision');
  const surveyHashes=m.site?new Set(Object.values(m.survey||{}).map(f=>f.sha256)):null;
  for(const side of views){
    const view=m.site?sites.panel(zoneId,side):side;
    const panel=typeof entry.panels?.[view]==='string'&&entry.panels[view]?entry.panels[view]:null,file=panel&&path.resolve(dir,panel);
    if(file&&!fs.existsSync(file))throw new Error(`location panel missing: ${panel}`);
    const dims=file?G.size(file):wide?{width:1280,height:720}:{width:720,height:1280},k=Math.min(1,1280/Math.max(dims.width,dims.height));
    const camera=m.site?m.cameras[view]:G.panelCameras(m,{width:2*Math.round(dims.width*k/2),height:2*Math.round(dims.height*k/2)})[view];
    const fingerprint=digest({manifestSha256,stateId,view,camera,panel:file?fileHash(file):null});
    const relative='locations/'+slug+'-'+view+'-'+fingerprint.slice(0,16),output=safe(dir,relative),record=path.join(output,'match.json');
    if(!fs.existsSync(record)){
      const tmp=output+'.rendering-'+process.pid;fs.rmSync(tmp,{recursive:true,force:true});
      try{
        fs.mkdirSync(tmp,{recursive:true});
        if(m.site)fs.copyFileSync(safe(path.dirname(p),m.survey[view].path),path.join(tmp,view+'.png'));
        else G.render({manifest:m,stateId,cameras:{[view]:camera}},tmp);
        const check=file?G.compare(file,path.join(tmp,view+'.png'),{overlay:path.join(tmp,'overlay.png')}):null;
        write(path.join(tmp,'match.json'),{view,fingerprint,manifestSha256,stateId,camera,guide:relative+'/'+view+'.png',panel,panelSha256:file?fileHash(file):null,
          ...(check?{score:check.score,recall:check.recall,chance:check.chance,metric:check.metric,aspect:check.aspect,overlay:relative+'/overlay.png'}:{})});
      }catch(e){fs.rmSync(tmp,{recursive:true,force:true});throw new Error('location_match_failed: '+e.message);}
      fs.rmSync(output,{recursive:true,force:true});fs.renameSync(tmp,output);
    }
    const r=read(record);
    if(m.site && (r.guide!==relative+'/'+view+'.png' || fileHash(safe(dir,r.guide))!==m.survey[view].sha256))
      throw Error('whole_set_required: changed survey guide for '+view+' in '+relative);
    const status=!panel?'panel_missing':surveyHashes?.has(r.panelSha256)?'survey':r.score<G.WARN_BELOW?'misaligned':'aligned';
    result.views[side]={...r,status};
  }
  result.next=Object.entries(result.views).filter(([,v])=>v.status!=='aligned').map(([view,v])=>`${view}: ${v.status==='panel_missing'?'no panel':v.status==='survey'?'grey survey image cannot stand in for a real place panel':'score '+v.score+' is under '+G.WARN_BELOW}; make the ${view} panel by editing ${v.guide} into the real place (keep its camera, horizon and every object where it stands; paint materials and light), save it as ${m.site?`panels["${sites.panel(zoneId,view)}"]`:`panels.${view}`} and run match again`);
  return result;
}
function approve(win,index,dir,{reviewer,notes}){
  const p=plan(win,index,dir,{ready:true});if(!p||!reviewer?.trim()||!notes?.trim())throw new Error('actual reviewer and observed notes required');
  win.SCENES[index].visual.location.approval={fingerprint:p.fingerprint,evidenceSha256:digest({frames:win.SCENES[index].visual.location.frames,renderer:win.SCENES[index].visual.location.renderer||null}),reviewer,notes,at:new Date().toISOString()};return win.SCENES[index].visual.location.approval;
}
function references(win,index,dir){
  requireSites(win,dir,[win.SCENES[index].id]);
  const p=plan(win,index,dir,{ready:true});if(!p)return null;
  return {...p,spatialPaths:p.spatial?Object.values(p.frames).map(f=>path.resolve(dir,f.path)):[],paths:[path.resolve(dir,p.frames.start.path)],endPaths:[path.resolve(dir,p.frames.end.path)],roles:['location geometry, camera and authored character blocking; excludes character appearance'],binding:{fingerprint:p.fingerprint,manifestSha256:p.manifestSha256,frameSha256:p.frames.start.sha256}};
}
function applyCamera(win,patch,dir){
  if(patch.version!==1||!['location-camera','location-state'].includes(patch.type))throw new Error('unknown location patch');
  const candidate=structuredClone(win);
  const i=win.SCENES.findIndex(s=>s.id===patch.shotId);if(i<0)throw new Error('unknown shot id');
  const p=plan(win,i,dir);if(!p||p.fingerprint!==patch.baseFingerprint)throw new Error('camera patch is stale');
  if(patch.type==='location-state'){if(!Object.hasOwn(p.states,patch.stateId))throw new Error('unknown state');candidate.SCENES[i].shot.location.stateId=patch.stateId;context(candidate,i,dir);win.SCENES[i]=candidate.SCENES[i];return {shotId:patch.shotId,status:'references-stale',regenerate:true};}
  assert(C.cameraErrors(patch.camera));
  candidate.SCENES[i].shot.location.camera=patch.camera;
  candidate.SCENES[i].visual.camera={...candidate.SCENES[i].visual.camera,framing:`Location camera ${patch.camera.lensMm}mm from ${patch.camera.position.join(',')} toward ${patch.camera.target.join(',')}`};
  context(candidate,i,dir);win.SCENES[i]=candidate.SCENES[i];
  // Keep prior evidence available, but plan() reports it stale and generation refuses it.
  return {shotId:patch.shotId,status:'references-stale',regenerate:true};
}

function receipt(win,index,dir,args){
  const p=references(win,index,dir);if(!p)throw new Error('bind location first');
  if(!['host','api','blender'].includes(args.provider)||!args.callId?.trim())throw new Error('provider and actual callId required');
  const sent=args.referencePaths;if(!Array.isArray(sent)||!p.paths.every(v=>sent.some(x=>path.resolve(x)===v)))throw new Error('receipt must include the actual sent location reference');
  const output=path.resolve(args.output);if(!output.startsWith(path.resolve(dir)+path.sep))throw new Error('copy output inside storyboard first');
  const result={provider:args.provider,callId:args.callId,fingerprint:p.fingerprint,referenceInputs:sent.map(v=>({path:path.relative(dir,path.resolve(v)),sha256:fileHash(path.resolve(v))})),output:{path:path.relative(dir,output),sha256:fileHash(output)},at:new Date().toISOString()};
  win.SCENES[index].visual.location.receipt=result;return result;
}

function reviewResult(win,index,dir,args){
  const p=plan(win,index,dir,{ready:true}),r=win.SCENES[index].visual.location.receipt;
  if(!r||!['pass','warning','fail'].includes(args.verdict)||!args.reviewer?.trim()||!args.notes?.trim())throw new Error('actual receipt, reviewer, verdict and observed notes required');
  r.review={verdict:args.verdict,reviewer:args.reviewer,notes:args.notes,outputSha256:r.output.sha256,fingerprint:p.fingerprint,at:new Date().toISOString()};return r.review;
}
function check(win,dir,{ready=false}={}){
  const findings=[],groups=new Map();
  if(ready)try{requireSites(win,dir);}catch(e){findings.push({level:'bad',where:'site',what:e.message});}
  for(let i=0;i<(win.SCENES||[]).length;i++){if(!win.SCENES[i].shot?.location)continue;try{const p=plan(win,i,dir,{ready});if(ready&&!p.approved)findings.push({level:'warn',where:'shot '+(i+1)+' location',what:'location reference review missing or stale'});
      const ctx=context(win,i,dir),group=continuityKey(ctx.b);
      if(group){const previous=groups.get(group);if(previous)for(const what of C.continuityIssues(previous,ctx))findings.push({level:'warn',where:'shot '+(i+1)+' location',what});groups.set(group,ctx);}
      const previz=ctx.s.visual?.video?.previz;
      if(previz?.locationBinding&&previz.locationBinding.fingerprint!==p.fingerprint)findings.push({level:'warn',where:'shot '+(i+1)+' location',what:'location previz is stale; rebuild it from the current set/camera/blocking'});
      if(previz&&!previz.locationBinding)findings.push({level:'warn',where:'shot '+(i+1)+' location',what:'standalone previz has no shared location binding; compare it with the location reference or rebuild with location previz'});
      const scene=win.SCENES[i],receipt=scene.visual?.location?.receipt;
      if(ready&&scene.visual?.bg){
        if(!receipt||path.resolve(dir,receipt.output.path)!==path.resolve(dir,scene.visual.bg))throw new Error('generated source needs a receipt for current location inputs');
        if(!receipt.review||receipt.review.outputSha256!==receipt.output.sha256||receipt.review.fingerprint!==p.fingerprint)findings.push({level:'warn',where:'shot '+(i+1)+' location',what:'generated source location review missing or stale'});
        else if(receipt.review.verdict!=='pass')findings.push({level:'warn',where:'shot '+(i+1)+' location',what:'generated source location review: '+receipt.review.verdict});
      }}catch(e){findings.push({level:'bad',where:'shot '+(i+1)+' location',what:e.message});}}
  return findings;
}
const MAIN_ROOM={restaurant:'dining',home:'living',workplace:'work',outdoor:'grounds',custom:'interior'};
function sheetCamera(m){
  const zone=m.site?.zones.find(z=>z.kind===MAIN_ROOM[m.site.kind]);
  const key=zone&&sites.panel(zone.id,'front');
  return key&&Object.hasOwn(m.cameras,key)?key:Object.keys(m.cameras)[0];
}
// Classify a shot's chosen place panel against the built set: missing, a grey survey/guide copy, a Blender look render, or a real picture.
// A byte copy of a look render is not detected; only its managed look/ path is.
function placePanel(win,dir,set,{file,zone,limit}){
  const p=typeof file==='string'&&file?path.resolve(dir,file):null;
  const look=path.join(path.dirname(path.resolve(dir,set.manifest)),'look')+path.sep;
  const proxies=[...(set.survey||[]),set.start?.sha256,set.end?.sha256,set.guideImage?.sha256].filter(Boolean);
  const status=!p||!fs.existsSync(p)||!fs.statSync(p).isFile()?'missing'
    :proxies.includes(fileHash(p))?'survey'
    :p.startsWith(look)?'look':'photo';
  return {status,refuse:['missing','survey'].includes(status)&&win.STORY?.wholeSetVersion===1&&!!zone&&limit>1};
}
// A sheet entry opens the whole Blender set without a shot binding: first state, primary room camera, no blocking.
function sheetView(manifestPath){
  const p=path.resolve(manifestPath);
  try{const m=load(p),stateId=m.site?.openState||Object.keys(m.states)[0],cameraId=sheetCamera(m);
    const source=m.site?m.assets.master:m.assets.blend;
    const blend=source?safe(path.dirname(p),source.path):null;
    return {sheet:true,shotId:'sheet-'+m.id,title:m.name,id:m.id,name:m.name,revision:m.revision,stateId,endStateId:stateId,state:m.states[stateId],states:m.states,
      site:m.site,cameraId,cameras:m.cameras,camera:{...m.cameras[cameraId],end:undefined},invariants:m.invariants,objects:C.resolvedObjects(m,stateId),baseObjects:m.objects,
      blocking:null,startActors:[],endActors:[],frames:angleFrames(p,m),spatial:null,spatialAsset:null,resultImage:null,resultReview:null,fresh:false,approved:false,
      glb:safe(path.dirname(p),m.assets.glb.path),blend};}
  catch(e){const id=path.basename(path.dirname(path.dirname(p)));return {sheet:true,shotId:'sheet-'+id,id,title:id,error:e.message};}
}
// The managed angle renders of this revision, keyed "<camera> · <state label>"; paths are absolute like glb.
function angleFrames(p,m){
  const frames={},sha=fileHash(p),survey=Object.entries(m.survey||{}),first=sheetCamera(m);
  survey.sort(([a],[b])=>(b===first)-(a===first));
  for(const [camera,f] of survey)frames[camera]={...f,camera,stateId:m.site.openState,path:safe(path.dirname(p),f.path)};
  for(const [stateId,state] of Object.entries(m.states)){
    const dir=path.join(path.dirname(p),'angles',stateId),file=path.join(dir,'sheet.json');
    if(!fs.existsSync(file))continue;const s=read(file);if(s.manifestSha256!==sha)continue;
    for(const [k,f] of Object.entries(s.frames||{}))frames[k+' · '+state.label]={path:safe(dir,f.path),sha256:f.sha256,camera:k,stateId};
  }
  return frames;
}
function preview(win,dir){return (win.SCENES||[]).flatMap((s,i)=>{if(!s.shot?.location)return [];try{return [{shotId:s.id,title:s.title||s.id,...plan(win,i,dir)}];}catch(e){return [{shotId:s.id,title:s.title||s.id,error:e.message}];}});}
function captioned(win,dir,reel){
  try{const saved=captions.current(win,dir,reel);return saved?{captioned:{clip:saved.clip,language:saved.language}}:{};}catch{return {};}
}
function currentRow(win,dir,{s,frames},old,fps,clips){
  if(s.id!==old?.shotId || frames!==old.frames)return false;
  const ctx=context(win,win.SCENES.indexOf(s),dir), fingerprint=signature(ctx);
  return fingerprint===old.fingerprint && currentPreview(ctx,dir,fingerprint,frames,fps,clips);
}
// A v2 shot has its own clock. Read its row and verify the containing sheet
// without opening the Blender assets of every other scene in the board reel.
function currentShotSheet(win,dir,sceneNo,shotId){
  const reels=win.SB_DOC?.stagingAnimatics;
  for(const scope of [shotId,String(sceneNo),'board']){
    const reel=reels?.[scope];
    if(!reel?.sheets?.length || reel.shotId!==(scope===shotId?shotId:undefined) ||
       reel.sceneNo!==(scope==='board'?undefined:sceneNo))continue;
    try{
      const order=reel.sheets.flatMap(sheet=>sheet.ids);
      const index=order.indexOf(shotId);
      if(index<0 || order.lastIndexOf(shotId)!==index || order.length!==reel.shots.length ||
         reel.shots.some((row,i)=>row.shotId!==order[i]))continue;
      const sheet=reel.sheets.find(sheet=>sheet.ids.includes(shotId));
      const ids=sheets.partIds(win,{...reel,sceneNo}).find(group=>group.includes(shotId));
      if(JSON.stringify(sheet.ids)!==JSON.stringify(ids))continue;
      const [row]=sheets.framePlan(win,{shotId,sceneNo,fps:reel.fps});
      if(row.s.visual?.stagingPreview?.renderKey && currentRow(win,dir,row,reel.shots[index],reel.fps,'none') &&
         fileHash(safe(dir,sheet.path))===sheet.sha256)return true;
    }catch{ /* An older shot entry may have a current replacement on the scene or board. */ }
  }
  return false;
}
// A change in one scene leaves the other sheets of a board reel readable. Count a scene
// only when its parts, rows, cut order and files all verify against the current board.
function sceneSheets(win,dir,reel,sceneNo){
  const order=reel.sheets.flatMap(sheet=>sheet.ids);
  if(order.length!==reel.shots.length || new Set(order).size!==order.length || reel.shots.some((row,i)=>row.shotId!==order[i]))return;
  const parts=sheets.partIds(win,{sceneNo}), first=reel.sheets.findIndex(sheet=>sheet.ids[0]===parts[0][0]);
  const own=first<0?[]:reel.sheets.slice(first,first+parts.length);
  if(JSON.stringify(own.map(sheet=>sheet.ids))!==JSON.stringify(parts))return;
  const rows=sheets.framePlan(win,{sceneNo,fps:reel.fps}), start=order.indexOf(parts[0][0]);
  if(!rows.every((row,i)=>currentRow(win,dir,row,reel.shots[start+i],reel.fps,'none')) ||
     !own.every(sheet=>fileHash(safe(dir,sheet.path))===sheet.sha256))return;
  return {scope:'board',sceneNo,sheets:own.map(({ids,path})=>({ids,path})),...playRanges(rows,reel.fps)};
}
function playRanges(rows,fps){
  let frame=0;
  const ranges=rows.map(({s,frames})=>{
    const start=frame/fps;frame+=frames;
    return {id:s.id,start,end:frame/fps};
  });
  return {opening:rows[0].s.id,ranges};
}
function reviewAnimatics(win,dir,sceneNo,stillsOnly=false,shotId){
  const items=[];
  for(const [scope,reel] of Object.entries(win?.SB_DOC?.stagingAnimatics||{})){
    if(reel?.shotId!==undefined){
      if(!shotId || shotId!==reel.shotId || sceneNo!==reel.sceneNo)continue;
    }else if(sceneNo!==undefined && scope!=='board' && scope!==String(sceneNo))continue;
    const before=items.length;
    try{
      if(scope!==(reel.shotId??(reel.sceneNo===undefined?'board':String(reel.sceneNo))))continue;
      if(reel.shotId && !reel.sheets?.length)continue;
      const shots=sheets.framePlan(win,reel);
      // A reel made before contact sheets has its clip alone.
      const files=[...((!stillsOnly || !reel.sheets?.length) && reel.clip?[{path:reel.clip,sha256:reel.sha256}]:[]),...(reel.sheets||[])];
      if(shots.length===reel.shots.length && shots.every((row,i)=>
          currentRow(win,dir,row,reel.shots[i],reel.fps,stillsOnly?'none':reel.clips ?? 'moves')) &&
         (!reel.sheets || JSON.stringify(reel.sheets.map(sheet=>sheet.ids))===JSON.stringify(sheets.partIds(win,reel))) &&
         files.length && files.every(f=>fileHash(safe(dir,f.path))===f.sha256))
        items.push({scope,...(reel.clip?{clip:reel.clip}:{}),...(!stillsOnly&&captioned(win,dir,reel)),...(reel.sheets?{sheets:reel.sheets.map(({ids,path})=>({ids,path}))}:{}),...playRanges(shots,reel.fps)});
    }catch{ /* A review export can still open older boards with missing or changed sheet assets. */ }
    if(items.length>before || scope!=='board' || !reel.sheets?.length)continue;
    for(const no of sceneNo===undefined?new Set(win.SCENES.filter(sheets.needsStaging).map(s=>s.scene)):[sceneNo]){
      try{const kept=sceneSheets(win,dir,reel,no);if(kept)items.push(kept);}catch{ /* This scene needs staging again. */ }
    }
  }
  return items;
}
const stagedScenes=(win,sceneNo)=>sceneNo===undefined ? new Set((win.SCENES||[]).filter(sheets.needsStaging).map(s=>s.scene)) : new Set([sceneNo]);
/** Scenes without a current staging sheet. One read of the reels answers for the whole board. */
function staleScenes(win,dir,sceneNo){
  const reels=reviewAnimatics(win,dir,sceneNo,true);
  if(reels.some(reel=>reel.scope==='board' && reel.sceneNo===undefined))return [];
  const covered=new Set(reels.map(reel=>reel.sceneNo ?? Number(reel.scope)));
  return [...stagedScenes(win,sceneNo)].filter(no=>!covered.has(no));
}
function requireStoryboardPreviz(win,dir,sceneNo,shotId){
  if(!win.SCENES?.length)throw new Error('blender_previz_required: direct the scene and its shots before staging them in Blender');
  const required = stagedScenes(win,sceneNo);
  // A shared call still needs the whole scene. A shot reel never covers a scene.
  const target=shotId && require('./shot-video.js').isShotVideo(win) ? shotId : undefined;
  if(target && (sceneNo===undefined || win.SCENES.filter(s=>s.id===target && s.scene===sceneNo).length!==1))
    throw Error('blender_previz_required: unknown shot '+target+' in scene '+sceneNo);
  try{requireSites(win,dir,target?[target]:win.SCENES.filter(s=>required.has(s.scene)).map(s=>s.id));}
  catch(e){throw Error('blender_previz_required: '+e.message);}
  if(target && require('./shot-moments.js').composed(win) && currentShotSheet(win,dir,sceneNo,target))return;
  if(target){
    if(reviewAnimatics(win,dir,sceneNo,true,target).some(reel=>reel.ranges.some(row=>row.id===target)))return;
    throw Error('blender_previz_required: render the current staging sheet with location_manage action animatic and shotId '+target);
  }
  const stale=staleScenes(win,dir,sceneNo);
  if(stale.length){
    const scenes=stale.map(no=>no===undefined?'unassigned shots':'scene '+no).join(', ');
    throw new Error('blender_previz_required: '+scenes+' needs a current Blender staging sheet. Bind the shot staging and render with location_manage action animatic.');
  }
}
function readBoardFile(p){
  const src=fs.readFileSync(p,'utf8');
  const header=[];
  for(const line of src.split('\n')){
    if(/^\s*\/\//.test(line))header.push(line.trim());
    else if(line.trim())break;
  }
  const win=require('../../_shared/scenes-vm.js').evaluateWindowScript(src,{filename:p});
  return {win,header,source:src,sha256:crypto.createHash('sha256').update(src).digest('hex')};
}
function readBoard(p){return readBoardFile(p).win;}
// Upgrade the full set atomically. Invalid shot marks leave the old board untouched.
function upgradeSite(win,dir,{manifest,manifestSha256,patch={}}){
  const p=path.resolve(manifest),m=load(p),sha=fileHash(p);
  if(!m.site || sha!==manifestSha256)throw Error('whole_set_required: read the new site revision first');
  sites.assertPath(dir,p,m);
  sites.verify(m,p,siteIO,true);
  const draft=structuredClone(win);
  const entry=draft.SB_DOC?.locations?.find(row=>row.id===m.id);
  if(!entry || (entry.siteKey && entry.siteKey!==m.site.key))throw Error('whole_set_required: no matching site sheet');
  const rel=path.relative(dir,p);
  const ids=[], errors=[];
  for(const shot of draft.SCENES){
    const prior=shot.shot?.location;
    if(prior?.id!==m.id)continue;
    if(prior.revision>=m.revision)throw Error('upgrade_site requires a newer revision');
    const edit=patch[shot.id]||{};
    if(Object.keys(edit).some(k=>!['cameraId','zoneId','route','stateId','endStateId','mustShow'].includes(k)))
      throw Error('edit only zone, route, state, camera ID and visible landmarks on '+shot.id);
    shot.shot.location={...prior,...edit,manifest:rel,manifestSha256:sha,revision:m.revision};
    delete shot.shot.location.camera;
    if(shot.visual){
      delete shot.visual.location;
      delete shot.visual.stagingPreview;
      delete shot.visual.locationFrame;
      delete shot.visual.assetReview;
      if(shot.visual.camera)delete shot.visual.camera.backgroundPlate;
    }
    ids.push(shot.id);
  }
  if(!ids.length || Object.keys(patch).some(k=>!ids.includes(k)))throw Error('upgrade_site requires existing shots on this site');
  Object.assign(entry,{siteKey:m.site.key,manifest:rel,manifestSha256:sha});
  delete entry.panels;
  delete entry.imageUrl;
  for(const id of ids){
    try{context(draft,draft.SCENES.findIndex(s=>s.id===id),dir);}
    catch(e){errors.push(id+': '+e.message);}
  }
  assert(errors);
  Object.assign(win,draft);
  return {site:m.id,revision:m.revision,shots:ids,next:'Review zone panels and restage the affected shots before images.'};
}
function boardText(win,header=[]){
  win={...win,SCENES:require('./render-routing.js').sceneRenderShots(win,true)};
  const lines=header.filter(h=>!/^\/\/\s*approved:/.test(h));
  const body=Object.entries(win).filter(([k])=>/^[A-Z][A-Z0-9_]*$/.test(k)).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v,null,2)+';');
  return [...(lines.length?[...lines,'']:[]),...body].join('\n')+'\n';
}
function saveBoard(p,win,header=[]){const tmp=p+'.'+process.pid+'.'+crypto.randomBytes(4).toString('hex')+'.tmp';fs.writeFileSync(tmp,boardText(win,header));fs.renameSync(tmp,p);}
async function boardRuntime(){
  const {pathToFileURL}=require('node:url');
  const runtime=path.resolve(__dirname,'../../../server/dist/astra-shot-runtime.bundle.js');
  return import(pathToFileURL(runtime).href);
}
async function commitBoard(p,dir,win,header,hash,graft,preCommit,dependencies){
  const {replaceBoardFile,serializeBoard,boardWriteReceipt}=await boardRuntime();
  for(let attempt=0;attempt<20;attempt++){
    if(preCommit)preCommit(win);
    const tmp=p+'.'+process.pid+'.'+crypto.randomBytes(6).toString('hex')+'.tmp';
    const source=serializeBoard(win,header),guards={...dependencies,[p]:hash};
    const receipt=boardWriteReceipt(p,source,guards);
    fs.writeFileSync(tmp,source);
    try{
      replaceBoardFile(dir,tmp,p,guards);
      return receipt;
    }catch(e){
      fs.rmSync(tmp,{force:true});
      if(!/^head_moved:/.test(String(e?.stderr||'')))throw e;
      if(!graft)break;
    }
    const latest=readBoardFile(p);
    hash=latest.sha256; header=latest.header;
    win=graft(latest.win);
  }
  throw new Error('head_moved: storyboard changed during rendering; reread before retrying');
}
// Write a subtitled review copy ONLY when subtitleLanguage is explicitly requested.
// Preserves the clean reel when translations are missing or captioning fails.
async function captionReel(win,dir,args,result,dependencies){
  const reels=win.SB_DOC.stagingAnimatics,scope=args.shotId??(args.sceneNo===undefined?'board':String(args.sceneNo));
  const localization=require('./review-localization.js');
  const language=localization.canonicalLanguageTag(args.subtitleLanguage);
  if(!language){
    result.captionWarning='The clean reel is ready; subtitleLanguage must be a valid BCP-47 tag such as ko or zh-Hans.';
    return null;
  }
  const locFile=path.join(dir,'review-localization.json');
  try{
    const locExists=fs.existsSync(locFile);
    const locSha=locExists?fileHash(locFile):null;
    const bundle=locExists?localization.validate(JSON.parse(fs.readFileSync(locFile,'utf8'))):null;
    const plan=captions.captionPlan(win,dir,reels[scope],language,bundle);
    if(plan.untranslated.length||plan.unresolved.length||plan.dropped.length){
      result.captionWarning=`The clean reel is ready; complete ${language} translations in ${locFile} and rerun with subtitleLanguage:"${language}" to write the subtitled copy.`;
      result.captionUntranslated=plan.untranslated;
      if(plan.unresolved.length)result.captionUnresolved=plan.unresolved;
      if(plan.dropped.length)result.captionDropped=plan.dropped;
      return null;
    }
    const {record,report}=await captions.write(win,dir,reels[scope],language,plan,{strict:true});
    // Record the caption hash in animatic.json BEFORE attaching it to the board so reviewMovies never misses a published file.
    const log=path.join(path.dirname(result.clip),'animatic.json'),kept=read(log);
    write(log,{...kept,captioned:[...new Set([...(kept.captioned||[]),record.sha256])]});
    reels[scope].captioned=record;
    dependencies[locFile]=locSha;
    result.captioned=report;
    return {scope,locFile,locSha};
  }catch(e){
    result.captionWarning='The clean reel is ready; its subtitled copy failed and can be retried with the same call: '+e.message;
    return null;
  }
}
async function run(args,buildProxy){
  const {action}=args;
  if(action==='sheet_asset')return sheets.register(args,buildProxy,blender);
  if(action==='sheet_assets')return sheets.catalog(args.assetRoot);
  if(action==='sites'&&!args.board)return [...sites.catalogue(path.resolve(args.root)),...legacySites(args.root)];
  if(action==='review_site')return sites.review(args,siteIO);
  if(action==='build'){
    const spec=typeof args.spec==='string'?read(args.spec):args.spec;
    if(spec?.schemaVersion!==2)throw Error('whole_set_required: build a v2 site with sourceBlend, or read an existing legacy revision');
    return build({...args,spec});
  }
  if(action==='look')return look(args);
  if(action==='sheet')return sheet(args);
  if(action==='read')return load(args.manifest);
  const p=path.resolve(args.board),dir=path.dirname(p),boardFile=readBoardFile(p),initialHash=boardFile.sha256,win=boardFile.win,header=boardFile.header,index=win.SCENES.findIndex(s=>s.id===args.shotId);
  if(args.expectedSha256!==undefined && args.expectedSha256!==initialHash)
    throw Error('head_moved: compare and rebase. boardSha256='+initialHash);
  if(!args.bindings&&['sites','select_study','bind','render','previz','approve','references','receipt','review'].includes(action)&&index<0)throw new Error('unknown shot id');
  const origShot=index>=0?win.SCENES[index]:null;
  const beforePreviewDigest=origShot?digest(origShot.visual?.stagingPreview??null):null;
  const beforeStartPath=origShot?.visual?.stagingPreview?.start?.path??null;
  const createdDirs=new Set();
  const dependencies={};
  let result;
  try{
    if(action==='sites')return studyOptions(win,index,dir);
    if(action==='select_study')result=selectStudy(win,index,dir,args);
    else if(action==='upgrade_site')result=upgradeSite(win,dir,args);
    else if(action==='animatic')result=stageAnimatic(win,dir,args,createdDirs);
    else if(action==='bind'&&args.bindings){
      result=bindBatch(win,dir,args,dependencies);
      if(result.findings.some(f=>f.level==='bad')){
        const {boardWriteReceipt}=await boardRuntime();
        return {...boardWriteReceipt(p,boardFile.source,{}),written:false,...result};
      }
    }
    else if(action==='bind')result=bind(win,index,dir,args,dependencies);
    else if(action==='render')result=render(win,index,dir,args);
    else if(action==='previz')result=previz(win,index,dir,args);
    else if(action==='approve')result=approve(win,index,dir,args);
    else if(action==='review')result=reviewResult(win,index,dir,args);
    else if(action==='receipt')result=receipt(win,index,dir,args);
    else if(action==='references')return references(win,index,dir);
    else if(action==='check')return check(win,dir,{ready:args.ready});
    else if(action==='match')return panelMatch(win,dir,args.locationId,args.view?[args.view]:undefined,args.zoneId);
    else if(action==='camera')result=applyCamera(win,typeof args.patch==='string'?read(args.patch):args.patch,dir);
    else throw new Error('unknown location action');
    const captionGuard=action==='animatic'&&result.clip&&args.subtitleLanguage
      ? await captionReel(win,dir,args,result,dependencies)
      : null;
    const shotScope=action==='animatic'&&args.shotId!==undefined&&result.clips!=='none'&&require('./shot-video.js').moments.composed(win)?args.shotId:null;
    const preCommit=action==='animatic'?latest=>requireSites(latest,dir,args.shotId?[args.shotId]:args.sceneNo==null?undefined:latest.SCENES.filter(s=>s.scene===args.sceneNo).map(s=>s.id)):null;
    const graft=shotScope?latest=>{
      const latestIdx=latest.SCENES.findIndex(s=>s.id===shotScope);
      if(latestIdx<0||latest.SCENES[latestIdx].scene!==origShot.scene)throw new Error('head_moved: shot changed during rendering; reread before retrying');
      const latestShot=latest.SCENES[latestIdx];
      if(digest(latestShot.visual?.stagingPreview??null)!==beforePreviewDigest)throw new Error('head_moved: shot preview changed during rendering; reread before retrying');
      requireSites(latest,dir,[shotScope]);
      const renderedShot=win.SCENES[index];
      const renderedPreview=renderedShot.visual.stagingPreview;
      latestShot.visual={...latestShot.visual,stagingPreview:renderedPreview};
      if(renderedPreview.start.path!==beforeStartPath && renderedShot.visual.location)
        latestShot.visual.location=renderedShot.visual.location;
      latest.SB_DOC={...latest.SB_DOC,stagingAnimatics:{...latest.SB_DOC?.stagingAnimatics,[shotScope]:win.SB_DOC.stagingAnimatics[shotScope]}};
      const [latestRow]=sheets.framePlan(latest,{...args,sceneNo:latestShot.scene});
      const latestCtx=context(latest,latestIdx,dir);
      if(!latestRow||latestRow.frames!==result.shots[0].frames||!currentPreview(latestCtx,dir,signature(latestCtx),latestRow.frames,result.fps,result.clips))
        throw new Error('head_moved: shot staging changed during rendering; reread before retrying');
      if(win.SB_DOC.stagingAnimatics[shotScope].captioned && !captions.current(latest,dir,latest.SB_DOC.stagingAnimatics[shotScope]))
        throw new Error('head_moved: shot dialogue or translations changed during rendering; reread before retrying');
      return latest;
    }:null;
    let receipt;
    try{
      receipt=await commitBoard(p,dir,win,header,initialHash,graft,preCommit,dependencies);
    }catch(commitErr){
      // If only review-localization.json moved during captioning, preserve the clean reel without publishing stale captions.
      const currentLocSha=captionGuard?(fs.existsSync(captionGuard.locFile)?fileHash(captionGuard.locFile):null):undefined;
      if(captionGuard&&/^head_moved:/.test(String(commitErr?.stderr||commitErr?.message||''))&&currentLocSha!==captionGuard.locSha){
        delete win.SB_DOC.stagingAnimatics[captionGuard.scope].captioned;
        delete dependencies[captionGuard.locFile];
        delete result.captioned;
        result.captionWarning='The clean reel is ready; review-localization.json changed while rendering subtitles — rerun with subtitleLanguage to refresh the subtitled copy.';
        receipt=await commitBoard(p,dir,win,header,initialHash,graft,preCommit,dependencies);
      }else{
        throw commitErr;
      }
    }
    result={...receipt,written:true,...result};
  }catch(e){
    for(const folder of createdDirs)fs.rmSync(folder,{recursive:true,force:true});
    throw e;
  }
  if(action==='animatic'&&!args.skipHtml){
    try{
      const htmlArgs=[path.join(__dirname,'storyboard-html.js'),dir,...(args.shotId!==undefined||args.sceneNo!==undefined?['--episode-only']:[])];
      execFileSync(process.execPath,htmlArgs,{stdio:['ignore','pipe','pipe']});
      result.reviewPage=path.join(dir,'storyboard.html');
    } catch(e){
      result.reviewWarning='Staging rendered; storyboard HTML export failed: '+e.message;
    }
  }
  return result;
}
function detailFilename(topic,id){return digest([topic,id]).slice(0,24)+'.html';}
module.exports={physical,hasStudyCandidate,legacySites,studyOptions,requireSites,portraitFit,renderEvidence,stageAnimatic,requireStoryboardPreviz,staleScenes,reviewAnimatics,detailFilename,panelMatch,screenPeople,screenPlacement,angleCameras,look,shotCamera,aimLandmarkToScreen,shotViewpoint,shotFrame,locationPrompt,digest,fileHash,load,build,sheet,sheetCamera,placePanel,sheetView,context,signature,carryStaging,plan,bind,render,previz,renderJob,approve,references,receipt,reviewResult,applyCamera,check,preview,run,saveBoard};
if(require.main===module)run(read(process.argv[2])).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
