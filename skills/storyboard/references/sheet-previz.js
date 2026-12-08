'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const kinds = {character:'characters', prop:'props'};
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,54}$/;

function manifestPath(root, kind, id, version) {
  if (!root || !Object.hasOwn(kinds, kind) || !idPattern.test(id) || !Number.isSafeInteger(version) || version < 1)
    throw new Error('A sheet needs assetRoot, kind, a safe id and a positive integer version');
  return path.resolve(root, kinds[kind], id, 'previs', 'v' + version, 'asset.json');
}

async function register({assetRoot, asset}, buildProxy, blender) {
  if (!asset) throw new Error('sheet_asset requires asset');
  if (asset.parts && (asset.source || new Set(asset.parts.map(p=>p.name)).size!==asset.parts.length))
    throw new Error('Compound prop parts need unique names and cannot be combined with a source .blend');
  const manifest = manifestPath(assetRoot, asset.kind, asset.id, asset.version);
  const target = path.dirname(manifest), parent = path.dirname(target);
  fs.mkdirSync(parent, {recursive:true});
  const recipe = {...asset, ...(asset.source ? {source:{object:asset.source.object, sha256:sha(asset.source.blend)}} : {})};
  function existing() {
    const old = read(manifest);
    if (JSON.stringify(old.recipe) !== JSON.stringify(recipe)) throw new Error('Sheet version exists with a different recipe; choose a new version.');
    resolveAsset(manifest, old.kind, old.id, old.version);
    return {manifest,...old};
  }
  if (fs.existsSync(manifest)) return existing();
  const tmp = fs.mkdtempSync(path.join(parent,'.building-'));
  try {
    let source = asset.source?.blend;
    if (!source && !asset.parts) {
      source = path.join(tmp,'proxy.blend');
      if (!buildProxy) throw new Error('Use the location_manage MCP tool to build a sheet proxy');
      await buildProxy(source, asset);
    }
    const object = asset.source?.object || 'subject';
    const bones = asset.kind === 'character' ? asset.bones || {left:'hand.L',right:'hand.R',head:'head'} : undefined;
    blender({action:'sheet_asset', output:tmp, ...(source?{source:path.resolve(source)}:{parts:asset.parts,color:asset.color}), object, bones});
    if (source && !asset.source) fs.unlinkSync(source);
    const bounds=read(path.join(tmp,'bounds.json'));
    fs.unlinkSync(path.join(tmp,'bounds.json'));
    if (asset.kind==='character' && asset.widthScale) {
      bounds.min[0]*=asset.widthScale;
      bounds.max[0]*=asset.widthScale;
    }
    const model = {bounds,kind:asset.kind,id:asset.id,version:asset.version,object,bones,recipe,sha256:sha(path.join(tmp,'source.blend'))};
    fs.writeFileSync(path.join(tmp,'asset.json'),JSON.stringify(model,null,2)+'\n');
    try { fs.renameSync(tmp,target); }
    catch (err) { if (fs.existsSync(manifest)) return existing(); throw err; }
    return {manifest,...model};
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}

function resolveAsset(file, kind, id, version, pin) {
  const m=read(file), source=path.join(path.dirname(file),'source.blend');
  if (m.kind!==kind || m.id!==id || m.version!==version || (pin && sha(file)!==pin) || sha(source)!==m.sha256)
    throw new Error('Changed sheet asset for '+id+'; bind the intended version again');
  return {...m, source};
}

function catalog(root) {
  if (!root) throw new Error('sheet_assets requires assetRoot');
  const assets=[];
  for (const [kind,folder] of Object.entries(kinds)) {
    const base=path.resolve(root,folder);
    if (!fs.existsSync(base)) continue;
    for (const entry of fs.readdirSync(base,{withFileTypes:true}).filter(e=>e.isDirectory()&&idPattern.test(e.name))) {
      const parent=path.join(base,entry.name,'previs');
      if (!fs.existsSync(parent)) continue;
      for (const ver of fs.readdirSync(parent).filter(name=>/^v[1-9]\d*$/.test(name))) {
        const file=manifestPath(root,kind,entry.name,Number(ver.slice(1)));
        assets.push({...read(file), manifest:file});
      }
    }
  }
  return assets.sort((a,b)=>a.id.localeCompare(b.id)||a.version-b.version);
}

function validateKeys(keys, name, finish=false) {
  if (!keys.length || keys[0].at!==0 || (finish && keys.length>1 && keys.at(-1).at!==1) ||
      keys.some((k,i)=>!Number.isFinite(k.at)||k.at<0||k.at>1||(i && k.at<=keys[i-1].at)))
    throw new Error(name+': keys must start at 0 and increase through the shot'+(finish?' (a move ends at 1)':''));
}

function bindStaging(staging, blocking, m, assetRoot, dir, win) {
  validateKeys(staging.camera,'camera',true);
  const pins=[];
  const ids=new Set();
  function pin(kind, item) {
    if (ids.has(item.id)) throw new Error('Duplicate staged subject '+item.id);
    ids.add(item.id);
    const file=manifestPath(assetRoot,kind,item.id,item.version);
    const model=resolveAsset(file,kind,item.id,item.version);
    pins.push({kind,id:item.id,version:item.version,manifest:path.relative(dir,file),sha256:sha(file)});
    return model.recipe;
  }
  for (const actor of staging.actors) {
    const blocked=blocking?.actors.find(a=>a.id===actor.id);
    if (!blocked) throw new Error('Stage actor '+actor.id+' in blocking first');
    const sheet=pin('character',actor);
    if (Math.abs(sheet.height-blocked.height)>0.001) throw new Error('Use the sheet height for '+actor.id);
    if (win.SB_DOC?.characters?.length && !win.SB_DOC.characters.some(c=>c.id===actor.id)) throw new Error('Unknown character sheet ID '+actor.id);
    const sides=new Set();
    for (const hand of actor.hands||[]) {
      if (sides.has(hand.side)) throw new Error('Duplicate hand path for '+actor.id);
      sides.add(hand.side); validateKeys(hand.keys,actor.id+' '+hand.side);
    }
    validateKeys([{at:0},...(actor.via||[]),{at:1}],actor.id+' floor path');
  }
  for (const prop of staging.props) {
    if (m.objects.some(o=>o.id===prop.id)||blocking?.actors.some(a=>a.id===prop.id)) throw new Error('Sheet prop collides with a set object or actor: '+prop.id);
    if (win.SB_DOC?.props?.length && !win.SB_DOC.props.some(p=>p.id===prop.id)) throw new Error('Unknown prop sheet ID '+prop.id);
    pin('prop',prop); validateKeys(prop.keys,prop.id);
    for (const k of prop.keys) if (k.space==='hand' && !staging.actors.some(a=>a.id===k.actor))
      throw new Error(prop.id+' grip needs a staged character rig: '+k.actor);
  }
  return {...staging,pins};
}

function sources(staging, dir) {
  const wanted=[...staging.actors.map(a=>['character',a]), ...staging.props.map(p=>['prop',p])];
  return wanted.map(([kind,item])=>{
    const pin=staging.pins?.find(p=>p.kind===kind && p.id===item.id && p.version===item.version);
    if(!pin || !/^[0-9a-f]{64}$/.test(pin.sha256) || path.isAbsolute(pin.manifest))
      throw new Error('Missing sheet version pin for '+item.id+'; rebind the shot');
    return resolveAsset(path.resolve(dir,pin.manifest),kind,item.id,item.version,pin.sha256);
  });
}

function shotGroups(win, sceneNo, seconds) {
  const ordered=require('./shot-direction.js').playbackEntries(win.SCENES).map(item=>item.s);
  const shots=ordered.filter(s=>sceneNo===undefined || s.scene===sceneNo);
  if (!shots.length) throw new Error('No shots in the requested scene');
  const groups=[], boundaries=new Map();
  for (const shot of shots) {
    if (!shot.shot?.location?.staging) throw new Error('Bind staging before rendering '+shot.id);
    const scene=win.STRUCTURE?.scenes?.find(sc=>sc.no===shot.scene);
    if (!boundaries.has(shot.scene)) {
      const cards=shots.filter(card=>card.scene===shot.scene);
      boundaries.set(shot.scene,require('./scene-parts.js').sceneParts(scene,cards));
    }
    const partIndex=boundaries.get(shot.scene).findIndex(part=>part.shotIds.includes(shot.id));
    if (!groups.length || groups.at(-1).scene!==shot.scene || groups.at(-1).partIndex!==partIndex) {
      const direction=(partIndex>0?scene.parts[partIndex-1]:scene)?.videoDirection;
      groups.push({scene:shot.scene,partIndex,seconds:direction?.h3Pacing?.seconds??direction?.durationSeconds,shots:[]});
    }
    groups.at(-1).shots.push(shot);
  }
  if (seconds!==undefined) {
    if (groups.length!==1) throw new Error('seconds is a preview total for one scene or part only');
    groups[0].seconds=seconds;
  }
  return groups;
}

function framePlan(win, args) {
  const fps=args.fps??24, shots=[];
  for (const group of shotGroups(win,args.sceneNo,args.seconds)) {
    const total=Math.round(group.seconds*fps), list=group.shots;
    if (!Number.isSafeInteger(total)||total<list.length*2) throw new Error('Set the scene/part duration (or pass seconds for a single scene); allow two frames per shot.');
    const weights=list.map(s=>s.shot.location.staging.weight??1), sum=weights.reduce((a,b)=>a+b,0);
    let before=0,cumulative=0;
    for (const [i,s] of list.entries()) {
      cumulative+=weights[i];
      const end=2*(i+1)+Math.round((total-2*list.length)*cumulative/sum);
      const frames=end-before;
      if (frames>3000) throw new Error('Preview shot exceeds 3000 frames: '+s.id);
      shots.push({s,frames}); before=end;
    }
  }
  return shots;
}

function assemble(win, dir, args, render) {
  const fps=args.fps??24, shots=framePlan(win,args);
  const output=fs.mkdtempSync(path.join(dir,'animatic-'));
  try {
    let startFrame=0;
    const ranges=[];
    for (const {s,frames} of shots) {
      const preview=render(s,frames,fps);
      ranges.push({shotId:s.id,startFrame,frames,firstFrame:preview.start.path,middleFrame:preview.middle.path,lastFrame:preview.end.path,
        cue:s.shot.location.staging.cue,landing:s.shot.location.staging.landing,
        fingerprint:preview.fingerprint,clip:preview.clip,contact:preview.contact});
      startFrame+=frames;
    }
    // Each render uses the same review raster and frame rate. Feed ffmpeg only generated local filenames.
    const concat=path.join(output,'clips.txt');
    fs.writeFileSync(concat,ranges.map(r=>"file '../"+r.clip+"'").join('\n')+'\n');
    const clip=path.join(output,'animatic.mp4');
    execFileSync('ffmpeg',['-nostdin','-v','error','-f','concat','-safe','0','-i',concat,'-c','copy','-movflags','+faststart',clip]);
    fs.unlinkSync(concat);
    const report={clip,sha256:sha(clip),fps,frames:startFrame,seconds:startFrame/fps,shots:ranges};
    fs.writeFileSync(path.join(output,'animatic.json'),JSON.stringify(report,null,2)+'\n');
    const scope=args.sceneNo===undefined?'board':String(args.sceneNo);
    win.SB_DOC??={};
    win.SB_DOC.stagingAnimatics={...win.SB_DOC.stagingAnimatics,[scope]:{
      clip:path.relative(dir,clip),sha256:report.sha256,fps,sceneNo:args.sceneNo,seconds:args.seconds,
      shots:ranges.map(({shotId,frames,fingerprint})=>({shotId,frames,fingerprint}))}};
    return report;
  } catch(e) { fs.rmSync(output,{recursive:true,force:true}); throw e; }
}
module.exports={register,catalog,bindStaging,sources,assemble,framePlan};
