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

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) out[key] = canonicalValue(value[key]);
  }
  return out;
}

function recipeIdentity(recipe) {
  const {version: _omit, ...content} = recipe || {};
  return JSON.stringify(canonicalValue(content));
}

function scanExistingVersions(parent, root, kind, id, targetIdentity) {
  let highest = 0, match = null;
  if (!fs.existsSync(parent)) return {highest, match};
  const versions = fs.readdirSync(parent)
    .filter(name => /^v[1-9]\d*$/.test(name))
    .map(name => Number(name.slice(1)))
    .filter(Number.isSafeInteger)
    .sort((a, b) => a - b);
  for (const ver of versions) {
    if (ver > highest) highest = ver;
    const file = manifestPath(root, kind, id, ver);
    if (!fs.existsSync(file)) continue;
    try {
      const valid = resolveAsset(file, kind, id, ver);
      if (!match && targetIdentity && recipeIdentity(valid.recipe) === targetIdentity) {
        const {source: _src, ...stored} = valid;
        match = {manifest: file, ...stored};
      }
    } catch {
      // Ignore damaged or partially written version folders while scanning.
    }
  }
  return {highest, match};
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withAssetLock(parent, work) {
  const lockDir = path.join(parent, '.register.lock');
  const deadline = Date.now() + 30000;
  let acquired = false;
  while (!acquired) {
    try {
      fs.mkdirSync(lockDir);
      fs.writeFileSync(path.join(lockDir, 'owner.json'), JSON.stringify({pid: process.pid, at: Date.now()}));
      acquired = true;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      try {
        const stat = fs.statSync(lockDir);
        if (Date.now() - stat.mtimeMs > 120000) fs.rmSync(lockDir, {recursive: true, force: true});
      } catch { /* Lock released concurrently. */ }
      if (Date.now() >= deadline) throw new Error('Timed out waiting for sheet registration lock: ' + parent);
      sleepSync(25);
    }
  }
  try {
    return work();
  } finally {
    fs.rmSync(lockDir, {recursive: true, force: true});
  }
}

async function register({assetRoot, asset, autoVersion}, buildProxy, blender) {
  if (!asset) throw new Error('sheet_asset requires asset');
  if (asset.parts && (asset.source || new Set(asset.parts.map(p=>p.name)).size!==asset.parts.length))
    throw new Error('Compound prop parts need unique names and cannot be combined with a source .blend');
  const manifest = manifestPath(assetRoot, asset.kind, asset.id, asset.version);
  const target = path.dirname(manifest), parent = path.dirname(target);
  fs.mkdirSync(parent, {recursive:true});
  const sourceSha = asset.source ? sha(asset.source.blend) : null;
  const recipe = {...asset, ...(asset.source ? {source:{object:asset.source.object, sha256:sourceSha}} : {})};
  const identity = recipeIdentity(recipe);
  function existing() {
    const old = read(manifest);
    if (JSON.stringify(old.recipe) !== JSON.stringify(recipe)) {
      const {highest, match} = scanExistingVersions(parent, assetRoot, asset.kind, asset.id, identity);
      const hint = [highest ? 'highest existing: v' + highest : '', match ? 'matching recipe at v' + match.version : '', 'or pass autoVersion: true'].filter(Boolean).join('; ');
      throw new Error('Sheet version exists with a different recipe; choose a new version' + (hint ? ' (' + hint + ').' : '.'));
    }
    resolveAsset(manifest, old.kind, old.id, old.version);
    return {manifest,...old};
  }
  if (autoVersion) {
    const precheck = scanExistingVersions(parent, assetRoot, asset.kind, asset.id, identity);
    if (precheck.match) return {...precheck.match, reused: true};
  } else if (fs.existsSync(manifest)) {
    return existing();
  }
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
    if (asset.source && sha(asset.source.blend) !== sourceSha) {
      throw new Error('Sheet source .blend changed during registration; retry with a stable file');
    }
    if (source && !asset.source) fs.unlinkSync(source);
    const bounds=read(path.join(tmp,'bounds.json'));
    fs.unlinkSync(path.join(tmp,'bounds.json'));
    const landmarksFile = path.join(tmp, 'landmarks.json');
    const landmarks = fs.existsSync(landmarksFile) ? read(landmarksFile) : undefined;
    if (landmarksFile && fs.existsSync(landmarksFile)) fs.unlinkSync(landmarksFile);
    if (asset.kind==='character' && asset.widthScale) {
      bounds.min[0]*=asset.widthScale;
      bounds.max[0]*=asset.widthScale;
    }
    const blendSha = sha(path.join(tmp,'source.blend'));
    if (autoVersion) {
      return withAssetLock(parent, () => {
        const current = scanExistingVersions(parent, assetRoot, asset.kind, asset.id, identity);
        if (current.match) return {...current.match, reused: true};
        let ver = Math.max(asset.version, current.highest + 1);
        while (ver < 100000 && fs.existsSync(path.join(parent, 'v' + ver))) ver++;
        if (ver >= 100000) throw new Error('Exceeded maximum sheet version allocation for ' + asset.id);
        const finalManifest = manifestPath(assetRoot, asset.kind, asset.id, ver);
        const finalTarget = path.dirname(finalManifest);
        const finalRecipe = {...recipe, version: ver};
        const model = {bounds, ...(landmarks ? {landmarks} : {}), kind:asset.kind, id:asset.id, version:ver, object, bones, recipe:finalRecipe, sha256:blendSha};
        fs.writeFileSync(path.join(tmp,'asset.json'), JSON.stringify(model,null,2)+'\n');
        fs.renameSync(tmp, finalTarget);
        return {manifest:finalManifest, ...model, reused: false};
      });
    }
    const model = {bounds, ...(landmarks ? {landmarks} : {}), kind:asset.kind, id:asset.id, version:asset.version, object, bones, recipe, sha256:blendSha};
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

function validateCameraKeys(keys) {
  validateKeys(keys,'camera',true);
  for(const key of keys) {
    if(key.fromShot && key.at!==0)throw Error('fromShot requires the opening camera key');
    if(key.rollDeg!==undefined && (!Number.isFinite(key.rollDeg) || Math.abs(key.rollDeg)>180))
      throw Error('camera rollDeg must be between -180 and 180');
  }
}

function bindStaging(staging, blocking, m, assetRoot, dir, win) {
  validateCameraKeys(staging.camera);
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
    const versions=new Set([actor.version]);
    validateKeys([{at:0},...(actor.poses||[])],actor.id+' pose changes');
    for(const pose of actor.poses||[]){
      if(versions.has(pose.version))continue;
      const file=manifestPath(assetRoot,'character',actor.id,pose.version);
      const model=resolveAsset(file,'character',actor.id,pose.version);
      if(Math.abs(model.recipe.height-sheet.height)>0.001)throw new Error('Preserve the sheet height across poses of '+actor.id);
      pins.push({kind:'character',id:actor.id,version:pose.version,manifest:path.relative(dir,file),sha256:sha(file)});
      versions.add(pose.version);
    }
    if (Math.abs(sheet.height-blocked.height)>0.001) throw new Error('Use the sheet height for '+actor.id);
    if (win.SB_DOC?.characters?.length && !win.SB_DOC.characters.some(c=>c.id===actor.id)) throw new Error('Unknown character sheet ID '+actor.id);
    const sides=new Set();
    for (const hand of actor.hands||[]) {
      if (sides.has(hand.side)) throw new Error('Duplicate hand path for '+actor.id);
      sides.add(hand.side); validateKeys(hand.keys,actor.id+' '+hand.side);
    }
    const boneNames=new Set();
    for (const track of actor.boneKeys||[]) {
      const name=typeof track?.bone==='string'?track.bone.trim():'';
      if (!name) throw new Error('Bone track on '+actor.id+' needs a bone name');
      if (boneNames.has(name)) throw new Error('Duplicate bone track '+name+' for '+actor.id);
      boneNames.add(name);
      track.bone=name;
      if (!Array.isArray(track.keys) || track.keys.some(k=>k.rotationDeg===undefined && k.location===undefined))
        throw new Error(actor.id+' bone '+name+': each key needs rotationDeg or location');
      validateKeys(track.keys,actor.id+' bone '+name);
    }
    validateKeys([{at:0},...(actor.via||[]),{at:1}],actor.id+' floor path');
  }
  for (const prop of staging.props) {
    if (m.objects.some(o=>o.id===prop.id)||blocking?.actors.some(a=>a.id===prop.id)) throw new Error('Sheet prop collides with a set object or actor: '+prop.id);
    if (win.SB_DOC?.props?.length && !win.SB_DOC.props.some(p=>p.id===prop.id)) throw new Error('Unknown prop sheet ID '+prop.id);
    pin('prop',prop); validateKeys(prop.keys,prop.id);
    if (prop.visibility) {
      validateKeys(prop.visibility,prop.id+' visibility');
      if (prop.visibility.some(k=>typeof k.visible!=='boolean'))
        throw new Error(prop.id+' visibility needs a boolean at each key');
    }
    for (const k of prop.keys) {
      if (k.space!=='hand' && k.grip!==undefined) throw new Error(prop.id+' grip override requires space:"hand"');
      if (k.grip!==undefined && (!Array.isArray(k.grip) || k.grip.length!==3 || k.grip.some(v=>!Number.isFinite(v))))
        throw new Error(prop.id+' grip override needs finite [x,y,z] metres');
      if (k.space==='hand' && !staging.actors.some(a=>a.id===k.actor))
        throw new Error(prop.id+' grip needs a staged character rig: '+k.actor);
    }
  }
  return {...staging,pins};
}

function sources(staging, dir) {
  const wanted=[...staging.actors.flatMap(a=>[...new Set([a.version,...(a.poses||[]).map(p=>p.version)])]
    .map(version=>['character',{id:a.id,version}])), ...staging.props.map(p=>['prop',p])];
  return wanted.map(([kind,item])=>{
    const pin=staging.pins?.find(p=>p.kind===kind && p.id===item.id && p.version===item.version);
    if(!pin || !/^[0-9a-f]{64}$/.test(pin.sha256) || path.isAbsolute(pin.manifest))
      throw new Error('Missing sheet version pin for '+item.id+'; rebind the shot');
    return resolveAsset(path.resolve(dir,pin.manifest),kind,item.id,item.version,pin.sha256);
  });
}

function cameraWaypoints(shot,keys,fail) {
  const guides=(shot.visual?.guideFrames||[]).flatMap((g,i)=>g.cameraAnchor==='via'?[i+1]:[]);
  const interior=keys.slice(1,-1);
  const named=keys.filter(k=>k.guideFrame!==undefined);
  if(!guides.length&&!named.length)return [];
  const marks=named.length ? named : interior;
  if(marks.length!==guides.length || marks.some((m,i)=>m.at<=0 || m.at>=1 || named.length&&m.guideFrame!==guides[i])){
    fail('[via] needs one ordered interior camera key for each via guide (expected='+JSON.stringify(guides)+', keys='+JSON.stringify(marks.map(k=>k.guideFrame??k.at))+'). Set guideFrame when there are additional marks.');
    return [];
  }
  return guides.map((guideFrame,i)=>({guideFrame,at:marks[i].at}));
}

// One test decides whether a camera travels, turns, zooms or rolls between its keys: the direction
// check and the choice to render a clip both read it.
function cameraMoving(keys){
  const aim=key=>{
    const [x,y,z]=key.target.map((value,i)=>value-key.position[i]);
    return [Math.atan2(x,y),Math.atan2(z,Math.hypot(x,y))];
  };
  return keys.slice(1).some((key,i)=>{
    const a=keys[i],[yaw,pitch]=aim(key),[yaw0,pitch0]=aim(a),turn=yaw-yaw0;
    return [Math.hypot(...key.position.map((value,j)=>value-a.position[j])),Math.atan2(Math.sin(turn),Math.cos(turn)),
      pitch-pitch0,key.lensMm-a.lensMm,(key.rollDeg||0)-(a.rollDeg||0)].some(change=>Math.abs(change)>1e-6);
  });
}

function stillMovement(camera){
  if(!camera?.effect)return;
  switch(camera.effect){
    case 'hold': return 'static';
    case 'approach': case 'focus-in': case 'push': return 'still push';
    case 'pull': return 'still pull';
    case 'pan': return camera.focusFrom?.[0]>camera.focusTo?.[0]?'pan left':'pan right';
    case 'tilt': return camera.focusFrom?.[1]<camera.focusTo?.[1]?'tilt down':'tilt up';
    case 'reveal': case 'parallax': return 'still lateral';
    case 'rack-focus': return 'optical focus';
  }
}

function checkCamera(scene, shot, keys, findings) {
  const direction = require('./scene-direction.js');
  const plan = direction.resolve(scene,[shot]).shots[0].camera;
  const still=(scene?.render?.mode||shot.shot?.render?.mode)==='still_camera'
    ?stillMovement(shot.shot?.render?.camera):undefined;
  const move = (still || direction.movement(plan?.id) || plan?.value || '').toLowerCase();
  const opening = keys[0], angle = shot.shot?.angle;
  const issues = findings ?? new Set();
  const fail = message => issues.add(message);
  const view = key => {
    const [x,y,z] = key.target.map((value,i)=>value-key.position[i]);
    return {yaw:Math.atan2(x,y), pitch:Math.atan2(z,Math.hypot(x,y))};
  };
  const {pitch} = view(opening);
  const rad=Math.PI/180;
  const expectedRoll = shot.visual?.camera?.rollDeg;
  const lowOk = pitch >= 3*rad || (pitch > 0.5*rad && opening.position[2] < opening.target[2] - 0.15);
  const wormOk = pitch >= 25*rad || (pitch > 1*rad && opening.position[2] < opening.target[2] - 0.15);
  if (angle==='eye' && Math.abs(pitch)>45*rad || angle==='high' && pitch>-3*rad || angle==='bird' && pitch>-35*rad ||
      angle==='low' && !lowOk || angle==='worm' && !wormOk ||
      angle==='overhead' && pitch > -80*rad || angle==='dutch' && Math.abs(opening.rollDeg||0)<.5)
    fail('[angle] needs an opening camera matching its '+angle+' angle. (pitch='+(pitch/rad)+'deg, roll='+(opening.rollDeg||0)+
      'deg, expected '+({eye:'pitch ±45',high:'pitch ≤-3',bird:'pitch ≤-35',low:'pitch ≥3',worm:'floor-level upward or pitch ≥25',overhead:'pitch ≤-80',dutch:'absolute roll ≥0.5'})[angle]+'deg)');
  if (typeof expectedRoll==='number' && Number.isFinite(expectedRoll) && Math.abs(expectedRoll)>=.5) {
    const actualRoll = opening.rollDeg || 0;
    if (Math.sign(actualRoll)!==Math.sign(expectedRoll) || Math.abs(actualRoll-expectedRoll)>Math.max(5,Math.abs(expectedRoll)*.35))
      fail('[roll] needs an opening camera matching its '+expectedRoll+'deg roll (actual roll='+actualRoll+'deg).');
  }
  const difference = (a,b) => a.map((v,i)=>v-b[i]);
  const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0);
  const range=(p,q)=>Math.hypot(...difference(p,q));
  const steps = keys.slice(1).map((key,i)=>{
    const a=keys[i], before=view(a), after=view(key), turn=after.yaw-before.yaw;
    const delta=difference(key.position,a.position), aim=difference(a.target,a.position);
    const horizontal=Math.hypot(aim[0],aim[1]);
    // Measure the camera's approach to each fixation point from both positions. A truck
    // crossing the target line does not become a push-in merely because it started off-axis.
    const approach=target=>range(a.position,target)-range(key.position,target);
    const logScale=target=>Math.log(Math.max(1e-6,range(a.position,target))/Math.max(1e-6,range(key.position,target)));
    const groundApproach=target=>Math.hypot(a.position[0]-target[0],a.position[1]-target[1])
      -Math.hypot(key.position[0]-target[0],key.position[1]-target[1]);
    return {travel:Math.hypot(...delta), rise:delta[2], forward:(approach(a.target)+approach(key.target))/2,
      groundForward:(groundApproach(a.target)+groundApproach(key.target))/2,
      lateral:horizontal ? (delta[0]*aim[1]-delta[1]*aim[0])/horizontal : 0,
      yaw:Math.atan2(Math.sin(turn),Math.cos(turn)), pitch:after.pitch-before.pitch,
      scale:Math.log(key.lensMm/a.lensMm)+(logScale(a.target)+logScale(key.target))/2,
      lens:key.lensMm-a.lensMm, roll:(key.rollDeg||0)-(a.rollDeg||0)};
  });
  const epsilon=1e-6;
  const total=field=>steps.reduce((sum,step)=>sum+step[field],0);
  const excursion=field=>steps.reduce((sum,step)=>sum+Math.abs(step[field]),0);
  const moving=cameraMoving(keys);
  if (/^(static|locked|fixed|hold)\b/.test(move)) {
    if (moving) fail('[hold] calls for a held camera. Keep its position, aim, roll and lens fixed.');
  } else if (move && move!=='optical focus' && !moving && (still || plan?.id || /^(pan|tilt|dolly|crane|pedestal|zoom|truck|tracking|arc|aerial|whip|handheld)\b/.test(move))) fail('[motion] needs camera keys for '+move+'.');

  // Signed moves are judged across the path to the landing. A brief anticipation can precede the move.
  const travel=total('travel'), forward=total('forward'), rise=total('rise');
  const landing=keys.at(-1);
  const reject=(code='motion')=>fail('['+code+'] needs camera keys that perform the planned '+move+'. (travel='+travel.toFixed(3)+'m, forward='+forward.toFixed(3)+'m, yaw='+(total('yaw')*180/Math.PI).toFixed(1)+'deg, lens='+opening.lensMm.toFixed(1)+'->'+landing.lensMm.toFixed(1)+'mm)');
  const angularPixel=2*Math.atan(18/opening.lensMm)/640;
  const depthPixel=range(opening.position,opening.target)/640;
  const axialTravel=Math.max(depthPixel,.05*travel);
  const opticalZoom=/^zoom (in|out)\b/.test(move);
  const rotatesOnHead=/^(pan (left|right)|tilt (up|down)|whip pan)$/.test(move);
  const pathText=plan?.route?.path||shot.visual?.camera?.path||'';
  const fixed=/\b(?:fixed|stationary|locked[ -]off) (?:camera|station|position|tripod)|\b(?:camera|station|position) (?:stays|remains|is) fixed\b/i.test(pathText);
  const translation=/\b(?:doll(?:y|ies|ying)|truck(?:s|ing)?|track(?:s|ing)?|pedestal(?:s|ing)?|cran(?:e|es|ing))\s+(?:in|out|left|right|up|down|back(?:wards?)?|forward|alongside|with)\b/i.test(pathText);
  const fixedStation=!still && (opticalZoom || fixed || (rotatesOnHead && !translation));
  if(fixedStation && keys.some(key=>range(key.position,opening.position)>depthPixel))reject('fixed_station');
  const fixedLens=/\b(?:unchanged|fixed|constant|same) (?:lens|focal length)|\b(?:lens|focal length) (?:stays|remains|is) (?:constant|fixed|unchanged)|\bwithout (?:a |any )?zoom(?:ing)?\b/i.test(pathText);
  if(fixedLens && excursion('lens')>epsilon)reject('fixed_lens');
  if(move==='still push' || move==='still pull'){
    const scale=key=>key.lensMm/range(key.position,key.target);
    if(Math.log(scale(landing)/scale(opening))*(move==='still push'?1:-1)<1/640)reject();
  }
  if(move==='still lateral' && excursion('lateral')<depthPixel && excursion('yaw')<angularPixel)reject();
  if (/^pan (left|right)$/.test(move) && total('yaw')*(move==='pan left'?-1:1)<angularPixel) reject();
  if (/^tilt (up|down)$/.test(move) && total('pitch')*(move==='tilt up'?1:-1)<angularPixel) reject();
  if (opticalZoom) {
    const sign=move.startsWith('zoom in')?1:-1;
    if(sign*Math.log(landing.lensMm/opening.lensMm)<1/640)reject();
  }
  if (move==='whip pan' && excursion('yaw')<Math.PI/36) reject();
  if (/^(dolly|tracking|truck|arc|aerial|crane)\b/.test(move) && travel<=epsilon) reject();
  if (/^dolly (in|out)\b/.test(move)){
    const sign=move.startsWith('dolly in')?1:-1;
    if(sign*forward<axialTravel || sign*total('scale')<1/640)reject();
  }
  if (/^(crane|pedestal) (up|down)$/.test(move) && rise*(move.endsWith('up')?1:-1)<axialTravel) reject();
  if (move==='aerial backward and upward' && (rise<axialTravel || total('groundForward')>-axialTravel)) reject();
  if (move==='aerial dive' && rise>=-epsilon) reject();
  if (move==='truck parallel to the subject' && excursion('lateral')<Math.max(epsilon,.25*travel)) reject();
  if (/^truck (left|right)$/.test(move) && total('lateral')*(move.endsWith('left')?-1:1)<=epsilon) reject();
  if (move==='tracking backward in front of the subject' && forward>=-epsilon) reject();
  if (move==='tracking from behind' && forward<=epsilon) reject();
  const offset=key=>difference(key.position,key.target);
  if (/^dolly zoom\b/.test(move)) {
    const rangeChange=Math.log(Math.hypot(...offset(landing))/Math.hypot(...offset(opening)));
    const zoom=Math.log(landing.lensMm/opening.lensMm);
    if (Math.abs(forward)<=epsilon || Math.abs(rangeChange)<=epsilon ||
        Math.abs(zoom-rangeChange)>Math.abs(rangeChange)*.5 ||
        move.endsWith(' in') && forward<=epsilon || move.endsWith(' out') && forward>=-epsilon) reject();
  }
  if (move==='arc shot') {
    // Measure both the change of viewing side and curvature in the moving subject's frame.
    const points=keys.map(offset),cosine=(a,b)=>dot(a,b)/(Math.hypot(...a)*Math.hypot(...b));
    const sweep=points.some((p,i)=>points.slice(i+1).some(q=>cosine(p,q)<Math.cos(3*Math.PI/180)));
    let baseline=0,origin,axis;
    for(const [i,p] of points.entries())for(const q of points.slice(i+1)){
      const chord=difference(q,p),length=Math.hypot(...chord);
      if(length>baseline){baseline=length;origin=p;axis=chord.map(x=>x/length);}
    }
    const bends=baseline>epsilon && points.some(p=>{
      const v=difference(p,origin),along=dot(v,axis);
      return Math.hypot(...v.map((x,i)=>x-along*axis[i]))>baseline*.005;
    });
    if(!sweep || !bends)reject();
  }
  const marks=cameraWaypoints(shot,keys,fail);
  if(!findings && issues.size)throw new Error('blender_camera_direction: '+shot.id+' '+[...issues].join('\n'));
  return marks;
}

// A channel's already rendered, unassigned end card has no new shot direction.
function needsStaging(shot){
  return !(shot.type==='outro' && shot.scene==null && !shot.shot && shot.visual?.video?.clip);
}
function singleShot(win,{shotId,sceneNo,seconds}) {
  const cards=win.SCENES.filter(s=>s.id===shotId);
  const card=cards[0];
  if(!require('./shot-video.js').isShotVideo(win) || !/^s[0-9]{4,}$/.test(shotId) || cards.length!==1 ||
      !Number.isInteger(card.scene) || (sceneNo!==undefined && sceneNo!==card.scene) || seconds!==undefined)
    throw Error('animatic_scope: choose one shot-video shot with its authored duration.');
  return card;
}
function shotGroups(win, sceneNo, seconds, shotId) {
  if(shotId!==undefined){
    const card=singleShot(win,{shotId,sceneNo,seconds});
    if(!card.shot?.location?.staging)throw Error('Bind staging before rendering '+card.id);
    return [{scene:card.scene,partIndex:0,shots:[card]}];
  }
  const ordered=require('./shot-direction.js').playbackEntries(win.SCENES).map(item=>item.s);
  const shots=ordered.filter(s=>needsStaging(s) && (sceneNo===undefined || s.scene===sceneNo));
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
  for (const group of shotGroups(win,args.sceneNo,args.seconds,args.shotId)) {
    const list=group.shots;
    // A shot of a shot-video board is its own call: it previews at the take that call renders on the saved model's
    // clip grid, so a short line or a short typed length plays as long as it renders. With no such grid it previews
    // at what it holds, its lines or its stated action.
    const shotVideo=require('./shot-video.js'), ownLength=shotVideo.isShotVideo(win), language=win.STORY?.language;
    // A v2 sheet plays the performance clock. The model can return additional frames at either end.
    if(shotVideo.moments.composed(win)) {
      for (const s of list) {
        const scene=win.STRUCTURE?.scenes?.find(row=>row.no===s.scene);
        const {seconds}=shotVideo.moments.timing(s,scene,language);
        if(!seconds || seconds>shotVideo.moments.LIMIT) throw new Error('shot_time: stage '+s.id+' for up to 14 seconds before preview');
        shots.push({s,frames:Math.max(2,Math.ceil(seconds*fps-1e-6))});
      }
      continue;
    }
    const model=win.PRODUCTION?.videoModel;
    const grid=ownLength&&model?require('../../_shared/video-catalog.json').adapters.find(a=>a.sceneRoute&&a.engine===model.engine)?.clipFrames?.[model.model]:undefined;
    const lengthOf=shot=>(!ownLength?shot.duration:grid?shotVideo.takeSeconds(shotVideo.callSeconds(shot,language),grid)
      :shotVideo.heldSeconds(shot,language)||undefined)??2;
    // Preview timing belongs to the local reel before a scene has a production duration.
    const seconds=group.seconds??list.reduce((sum,shot)=>sum+lengthOf(shot),0);
    const total=Math.round(seconds*fps);
    if (!Number.isSafeInteger(total)||total<list.length*2) throw new Error('Set the scene/part duration (or pass seconds for a single scene); allow two frames per shot.');
    // A stored weight shared one call's seconds among its shots; a shot that is its own call keeps its own length.
    const weights=list.map(s=>ownLength?lengthOf(s):s.shot.location.staging.weight??1), sum=weights.reduce((a,b)=>a+b,0);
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

// The shots of one contact sheet and reel: a scene, or each of its parts. A shot-video board keeps one per scene.
function partIds(win, reel) {
  return shotGroups(win,reel.sceneNo,reel.seconds,reel.shotId).map(group=>group.shots.map(s=>s.id));
}

// A saved route or an earlier review never requests another movie.
function clipMode(_dir, requested='none') {
  if (!['none','moves','all'].includes(requested)) throw new Error('clips must be none, moves or all');
  return requested;
}

// One row per shot in cut order: opening, middle and closing frame.
function contactSheet(dir, rows, dest) {
  const first=fs.readFileSync(path.resolve(dir,rows[0][0]));
  const height=2*Math.round(320*first.readUInt32BE(20)/first.readUInt32BE(16)/2);
  const files=rows.flat(), columns=rows[0].length;
  const cells=files.map((_,i)=>'['+i+':v]scale=320:'+height+':force_original_aspect_ratio=decrease,pad=324:'+(height+4)+':-1:-1:color=black[c'+i+']');
  const lines=rows.map((_,r)=>Array.from({length:columns},(_,c)=>'[c'+(r*columns+c)+']').join('')+'hstack=inputs='+columns+'[r'+r+']');
  const stack=rows.length>1?rows.map((_,r)=>'[r'+r+']').join('')+'vstack=inputs='+rows.length+'[sheet]':'[r0]null[sheet]';
  execFileSync('ffmpeg',['-nostdin','-v','error','-y',...files.flatMap(file=>['-i',path.resolve(dir,file)]),
    '-filter_complex',[...cells,...lines,stack].join(';'),'-map','[sheet]','-frames:v','1',dest]);
}

function reviewPartClips(win,dir,reels,check,render=false) {
  return reels.map(reel=>{
    const record=win.SB_DOC.stagingAnimatics[reel.scope];
    const requested=record.clips==='moves' ? new Set(record.shots.filter(row=>row.clip).map(row=>row.shotId)) : null;
    const groups=shotGroups(win,reel.sceneNo ?? record.sceneNo,record.seconds);
    const folder=path.dirname(reel.clip||reel.sheets[0].path);
    const parts=groups.map(({scene,partIndex,shots})=>{
      const ids=shots.map(s=>s.id);
      const sources=shots.map(s=>{
        const preview=s.visual.stagingPreview;
        return record.clips==='none' || reel.sceneNo!==undefined || requested && !requested.has(s.id)
          ? {start:preview.start} : preview;
      });
      if(!sources.every(source=>source.clip)){
        // Held shots are read from their stills. A shot whose camera moves keeps its own clip.
        const sheet=reel.sheets?.find(item=>JSON.stringify(item.ids)===JSON.stringify(ids));
        return {ids,sheet:sheet?.path,still:sources[0].start.path,
          moves:shots.flatMap((s,i)=>sources[i].clip?[{id:s.id,clip:sources[i].clip}]:[])};
      }
      if(groups.length===1 && reel.clip)return {ids,clip:reel.clip};
      if(shots.length===1)return {ids,clip:sources[0].clip};
      const digest=crypto.createHash('sha256').update(JSON.stringify(sources.map(s=>s.sha256))).digest('hex').slice(0,16);
      const label=String(Number(scene)||0)+String.fromCharCode(65+partIndex);
      const clip=path.join(folder,'part-'+label+'-'+digest+'.mp4');
      const dest=path.resolve(dir,clip),sum=dest+'.sha256';
      const current=fs.existsSync(dest) && fs.existsSync(sum) && fs.readFileSync(sum,'utf8').trim()===sha(dest);
      if(!current){
        if(check && record.parts?.some(p=>p.clip===clip))throw new Error('Render the animatic again to rebuild '+clip);
        if(!render)return {ids,still:sources[0].start.path,moves:shots.map((s,i)=>({id:s.id,clip:sources[i].clip}))};
        const temp=fs.mkdtempSync(path.join(path.dirname(dest),'.part-'));
        try{
          const list=path.join(temp,'clips.txt'),output=path.join(temp,'preview.mp4');
          const lines=sources.map(source=>{
            const relative=path.relative(temp,path.resolve(dir,source.clip));
            if(/[\r\n]/.test(relative))throw new Error('Invalid shot clip path');
            return "file '"+relative.replaceAll("'","'\\''")+"'";
          });
          fs.writeFileSync(list,lines.join('\n')+'\n');
          execFileSync('ffmpeg',['-nostdin','-v','error','-f','concat','-safe','0','-i',list,'-c','copy','-movflags','+faststart',output]);
          fs.writeFileSync(path.join(temp,'sha256'),sha(output)+'\n');
          fs.renameSync(output,dest);
          fs.renameSync(path.join(temp,'sha256'),sum);
        }finally{fs.rmSync(temp,{recursive:true,force:true});}
      }
      return {ids,clip};
    });
    return {...reel,parts};
  });
}

function summarizeContact(contact) {
  const samples = Array.isArray(contact?.samples) ? contact.samples : [];
  const contacts = Array.isArray(contact?.contacts) ? contact.contacts : [];
  const wrists = samples.flatMap(s => Object.values(s?.wristErrorMetres || {})).filter(Number.isFinite);
  const gaps = contacts.map(c => c?.gapMetres).filter(Number.isFinite);
  const blockedMap = new Map();
  for (const sample of samples) {
    const frame = sample?.frame;
    if (!Number.isInteger(frame)) continue;
    for (const [subject, point] of Object.entries(sample?.subjects || {})) {
      if (point?.visible !== false && point?.inFrame === true && point.blockedBy != null) {
        const key = subject + '\0' + point.blockedBy;
        const entry = blockedMap.get(key);
        if (entry) {
          entry.count++;
          if (frame < entry.firstFrame) entry.firstFrame = frame;
          if (frame > entry.lastFrame) entry.lastFrame = frame;
        } else {
          blockedMap.set(key, {subject, blockedBy: point.blockedBy, count: 1, firstFrame: frame, lastFrame: frame});
        }
      }
    }
  }
  const blockedSubjects = [...blockedMap.values()].sort((a, b) =>
    a.firstFrame - b.firstFrame || a.subject.localeCompare(b.subject) || String(a.blockedBy).localeCompare(String(b.blockedBy)));
  return {
    maxWristErrorMetres: wrists.length ? Math.max(...wrists) : 0,
    wristMeasurementCount: wrists.length,
    maxContactGapMetres: gaps.length ? Math.max(...gaps) : 0,
    contactCount: gaps.length,
    blockedSubjects,
  };
}

function assemble(win, dir, args, render, createdDirs) {
  const fps=args.fps??24, shots=framePlan(win,args), scope=args.shotId??(args.sceneNo===undefined?'board':String(args.sceneNo));
  const clips=clipMode(dir,args.clips);
  const output=fs.mkdtempSync(path.join(dir,'animatic-'));
  createdDirs?.add(output);
  try {
    let startFrame=0;
    const ranges=[];
    for (const {s,frames} of shots) {
      const beforeStart=s.visual?.stagingPreview?.start?.path;
      const beforeClip=s.visual?.stagingPreview?.clip;
      const preview=render(s,frames,fps,clips);
      const contact=preview.contact ? {...preview.contact, summary: preview.contact.summary ?? summarizeContact(preview.contact)} : preview.contact;
      const reused=beforeStart===preview.start.path && (clips==='none' || !preview.clip || beforeClip===preview.clip);
      ranges.push({shotId:s.id,startFrame,frames,firstFrame:preview.start.path,middleFrame:preview.middle.path,lastFrame:preview.end.path,
        cue:s.shot.location.staging.cue,landing:s.shot.location.staging.landing,
        fingerprint:preview.fingerprint,...(clips!=='none' && preview.clip?{clip:preview.clip,clipSha256:preview.sha256}:{}),
        ...(preview.lightStudy?{lightStudy:preview.lightStudy}:{}),reused,contact});
      startFrame+=frames;
    }
    const row=id=>{const r=ranges.find(range=>range.shotId===id);return [r.firstFrame,r.middleFrame,r.lastFrame];};
    const sheets=shotGroups(win,args.sceneNo,args.seconds,args.shotId).map(({scene,partIndex,shots:list},i,groups)=>{
      const label=String(Number(scene)||0)+(groups.filter(group=>group.scene===scene).length===1?'':String.fromCharCode(65+partIndex));
      const file=path.join(output,'sheet-'+String(i+1).padStart(2,'0')+'-'+label+'.png');
      const ids=list.map(s=>s.id);
      contactSheet(dir,ids.map(row),file);
      return {ids,path:path.relative(dir,file),sha256:sha(file)};
    });
    const report={sheets:sheets.map(sheet=>({ids:sheet.ids,path:path.resolve(dir,sheet.path)})),clips,fps,frames:startFrame,seconds:startFrame/fps,shots:ranges};
    // A reel plays in cut order only when every shot has a clip. Feed ffmpeg only generated local filenames.
    if (ranges.every(r=>r.clip)) {
      const concat=path.join(output,'clips.txt');
      fs.writeFileSync(concat,ranges.map(r=>"file '../"+r.clip+"'").join('\n')+'\n');
      report.clip=path.join(output,'animatic.mp4');
      execFileSync('ffmpeg',['-nostdin','-v','error','-f','concat','-safe','0','-i',concat,'-c','copy','-movflags','+faststart',report.clip]);
      fs.unlinkSync(concat);
      report.sha256=sha(report.clip);
    }
    win.SB_DOC??={};
    win.SB_DOC.stagingAnimatics={...win.SB_DOC.stagingAnimatics,[scope]:{
      ...(report.clip?{clip:path.relative(dir,report.clip),sha256:report.sha256}:{}),sheets,
      fps,sceneNo:args.sceneNo,shotId:args.shotId,seconds:args.seconds,clips,
      shots:ranges.map(({shotId,frames,fingerprint,clip})=>({shotId,frames,fingerprint,...(clip?{clip}:{})}))}};
    if(clips!=='none' && !args.shotId){
      const record=win.SB_DOC.stagingAnimatics[scope];
      const [review]=reviewPartClips(win,dir,[{scope,...record}],false,true);
      record.parts=review.parts.filter(p=>p.clip).map(({clip})=>({clip,sha256:sha(path.resolve(dir,clip))}));
    }
    // The next render replaces the board record, so the folder keeps every movie digest.
    fs.writeFileSync(path.join(output,'animatic.json'),JSON.stringify({...report,parts:win.SB_DOC.stagingAnimatics[scope].parts},null,2)+'\n');
    return report;
  } catch(e) { fs.rmSync(output,{recursive:true,force:true}); throw e; }
}
module.exports={singleShot,resolveAsset,register,catalog,bindStaging,validateCameraKeys,sources,checkCamera,cameraMoving,clipMode,assemble,framePlan,partIds,needsStaging,reviewPartClips,summarizeContact,recipeIdentity};
