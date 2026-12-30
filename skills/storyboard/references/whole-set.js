'use strict';

// Physical sites own revisions. Shots only choose a zone, a camera and a state.
const fs = require('node:fs'), path = require('node:path');
const C = require('./location-contract.js');
const text = v => typeof v === 'string' && !!v.trim();
const id = s => text(s) && /^[a-z][a-z0-9_-]{0,47}$/.test(s) && !['constructor','prototype','key','fill'].includes(s);
const vector = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,'');
const need = (ok, reason) => { if (!ok) throw Error('whole_set_required: ' + reason); };
const roomTypes = {
  restaurant:['approach','parking','entrance','dining','kitchen','wash','storage','restroom','context'],
  home:['approach','entrance','living','kitchen','sleeping','bathroom','context'],
  workplace:['approach','entrance','work','restroom','context'],
  outdoor:['approach','grounds','context'],
  custom:['approach','entrance','interior','context']
};
const volumes = z => [z.bounds,...(z.extensions||[])];
const inside = (z,p) => !!z && vector(p) && volumes(z).some(b=>p.every((v,i)=>b[0][i]<=v && b[1][i]>=v));
const paired = (a,b) => (a.from === b[0] && a.to === b[1]) || (a.to === b[0] && a.from === b[1]);
const panel = (zone, side) => zone + '-' + side;
const views = m => Object.keys(m.cameras);
const qualities = ['scale','circulation','occlusion','depth','futureAngles'];

function validatePlan(m) {
  const s = m.site;
  need(m.schemaVersion === 2 && id(m.id) && s && Object.hasOwn(roomTypes,s.kind), 'choose a supported physical site kind and ID');
  need(text(s.key) && norm(s.key) && text(s.perimeter) && text(m.name) && text(m.provenance?.notes), 'identify the branch, surveyed perimeter and sources');
  if(['home','custom'].includes(s.kind))need(text(s.kindEvidence),'document the building use and inventory');
  need(Array.isArray(s.aliases) && s.aliases.every(a=>text(a) && norm(a)), 'give aliases as a list of site names or keys');
  need(Array.isArray(s.zones) && s.zones.length >= 3 && Array.isArray(s.links), 'plan the entire site and its passages');
  need(id(s.openState) && Object.hasOwn(m.states||{},s.openState), 'declare the open traversal state');
  const zones = new Map();
  for (const z of s.zones) {
    need(id(z?.id) && !zones.has(z.id) && id(z.kind) && text(z.name) && text(z.evidence), 'zones need unique IDs, kinds, names and evidence');
    need(volumes(z).every(b=>Array.isArray(b) && b.length===2 && b.every(vector) &&
      b[0].every((v,i)=>v<b[1][i])) && inside(z,z.anchor), 'invalid bounds or walk mark in '+z.id);
    if(z.openAirEvidence!==undefined)need(text(z.openAirEvidence),'document the open-air design');
    if(z.walkable===false) need(z.kind==='context' && text(z.reason),'only documented scenery can omit a walking route');
    need(z.id!=='site','site is reserved for shared architecture');
    for (const prior of zones.values()) {
      if([prior.kind,z.kind].includes('context'))continue;
      for(const a of volumes(z))for(const b of volumes(prior))
        need(a[0].some((v,i)=>v>=b[1][i] || a[1][i]<=b[0][i]), 'overlapping zones '+prior.id+' and '+z.id);
    }
    zones.set(z.id,z);
    const directions = ['front','back'].map(side=>{
      const c=m.cameras?.[panel(z.id,side)];
      need(c && !C.cameraErrors(c).length && inside(z,c.position) && inside(z,c.target), 'frame '+panel(z.id,side)+' inside its zone');
      const [x,y]=c.target.map((v,i)=>v-c.position[i]), len=Math.hypot(x,y);
      need(len>.1,'use a horizontal bearing in '+z.id);
      return [x/len,y/len];
    });
    need(directions[0].reduce((a,v,i)=>a+v*directions[1][i],0)<-.5, 'show the reverse side of '+z.id);
  }
  for(const [key,c] of Object.entries(m.cameras)){
    need(/^[a-z][a-z0-9_-]{0,54}$/.test(key) && key!=='plan' && !C.cameraErrors(c).length,'invalid survey camera '+key);
    if(!s.zones.some(z=>['front','back'].some(side=>key===panel(z.id,side)))) {
      need(zones.has(c.zoneId) && text(c.purpose),'describe the subject and zone of the additional camera '+key);
    }
  }
  need(Object.values(m.cameras).some(c=>c.purpose==='detail' && zones.has(c.zoneId)), 'add a close detail camera to inspect the most revealing surface');
  const kinds = new Set(s.zones.map(z=>z.kind));
  const restaurant = kinds.has('dining') && s.kind!=='home';
  need(!restaurant || s.kind==='restaurant','declare the restaurant inventory');
  if(s.inventory!==undefined)need(Array.isArray(s.inventory) && s.inventory.every(id),'list inventory as zone kinds');
  need(s.kind!=='custom' || s.inventory?.length, 'custom sites need a specific inventory');
  for (const kind of [...roomTypes[s.kind],...(s.inventory||[])]) {
    if (kinds.has(kind)) continue;
    const a=s.alternatives?.[kind];
    need(kind==='parking' && text(a?.evidence) && text(a?.reason) && zones.get(a.zoneId)?.kind==='approach',
      'missing '+kind+' zone for '+s.kind);
  }
  for (const l of s.links) {
    need(zones.has(l?.from) && zones.has(l?.to) && l.from!==l.to && (l.via===undefined ||
      (Array.isArray(l.via) && l.via.every(vector))), 'invalid passage endpoints');
    need(zones.get(l.from).walkable!==false && zones.get(l.to).walkable!==false,'cannot walk into scenery');
    if(l.doorId) need(text(l.doorId),'invalid door ID');
  }
  const reached=new Set([s.zones.find(z=>z.kind==='approach').id]);
  for (const key of reached) for (const l of s.links) {
    if(l.from===key) reached.add(l.to);
    if(l.to===key) reached.add(l.from);
  }
  const missing=s.zones.filter(z=>z.walkable!==false && !reached.has(z.id));
  need(!missing.length,'unreachable zones: '+missing.map(z=>z.id).join(', '));
}

function validateBuilt(m) {
  validatePlan(m);
  const zones=new Map(m.site.zones.map(z=>[z.id,z]));
  const fixtures=new Set();
  for (const o of m.objects) {
    if(o.zoneId==='site') {need(['floor','roof','wall','detail'].includes(o.role),'only shared architecture belongs to site');continue;}
    const z=zones.get(o.zoneId);
    need(z && inside(z,o.position),'missing or misplaced mesh '+o.id);
    if(o.role==='fixture' && (m.states[m.site.openState].objects?.[o.id]?.visible??o.visible)!==false)
      fixtures.add(z.id);
  }
  const byId=new Map(m.objects.map(o=>[o.id,o]));
  for (const z of zones.values()){
    need(fixtures.has(z.id),'no visible landmark or fixture in '+z.id);
    need(Array.isArray(z.landmarks) && z.landmarks.length && z.landmarks.every(k=>{
      const o=byId.get(k);
      return o?.zoneId===z.id && o.role==='fixture' && (m.states[m.site.openState].objects?.[k]?.visible??o.visible)!==false;
    }),'name the actual key furnishings for '+z.id);
  }
  for (const l of m.site.links) if(l.doorId) need(m.objects.some(o=>o.id===l.doorId && o.role==='door'),'unknown door '+l.doorId);
}

function binding(m,b) {
  if(!m.site) {need(!b.zoneId && !b.route,'legacy sets do not have zones');return;}
  const zone=m.site.zones.find(z=>z.id===b.zoneId);
  need(zone,'select a zone on '+m.id);
  need(inside(zone,m.cameras[b.cameraId]?.position),'camera is not in '+zone.id);
  const route=b.route??[b.zoneId];
  need(Array.isArray(route) && route[0]===b.zoneId,'start the route in '+b.zoneId);
  const state=m.states[b.stateId];
  const open=link=>{
    if(!link.doorId)return true;
    const door=state.objects?.[link.doorId]||{}, rest=m.states[m.site.openState].objects?.[link.doorId]||{};
    const base=m.objects.find(o=>o.id===link.doorId);
    const same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-5);
    return door.visible===false || (rest.visible!==false &&
      same(door.position??base.position,rest.position??base.position) &&
      same(door.rotation??[0,0,0],rest.rotation??[0,0,0]));
  };
  for(let i=1;i<route.length;i++){
    const link=m.site.links.find(l=>paired(l,[route[i-1],route[i]]));
    need(link,'no passage from '+route[i-1]+' to '+route[i]);
    need(open(link),
      'closed passage '+link.doorId);
  }
  for(const key of b.mustShow||[]) {
    const o=m.objects.find(x=>x.id===key);
    if(o) need(o.zoneId==='site' || o.zoneId===zone.id || m.site.links.some(l=>paired(l,[zone.id,o.zoneId]) &&
      open(l)),
      'landmark beyond an open adjacent zone: '+key);
  }
}

function checkCamera(m,b,camera) {
  const zone=k=>m.site.zones.find(z=>z.id===k);
  const route=b.route??[b.zoneId];
  const keys=b.staging?.camera||[camera,...(camera.end?[camera.end]:[])];
  let current=0;
  const marks=[];
  for(const [i,key] of keys.entries()){
    if(i>0 && current+1<route.length && inside(zone(route[current+1]),key.position))current++;
    else need(inside(zone(route[current]),key.position),'camera outside declared zone '+route[current]);
    marks.push({at:key.at??i,zoneId:route[current]});
  }
  need(current===route.length-1,'supply a camera mark for each zone of the route');
  return marks;
}
function catalogue(root,onError){
  if(!fs.existsSync(root))return [];
  const rows=[];
  for(const item of fs.readdirSync(root,{withFileTypes:true})){
    if(!item.isDirectory() || !id(item.name)) continue;
    const folder=path.join(root,item.name);
    for(const rev of fs.readdirSync(folder,{withFileTypes:true})){
      if(!rev.isDirectory() || !/^v[1-9]\d*$/.test(rev.name))continue;
      const manifest=path.join(folder,rev.name,'location.json');
      if(!fs.existsSync(manifest))continue;
      let m;
      try {
        m=JSON.parse(fs.readFileSync(manifest,'utf8'));
        if(m.schemaVersion!==2)continue;
        validatePlan(m);
        need(m.survey?.plan?.path==='survey/plan.png','missing survey plan');
        need(m.id===item.name && rev.name==='v'+m.revision && m.site,'invalid shared revision '+manifest);
      } catch(e) { if(!onError)throw e; onError(manifest,e); continue; }
      rows.push({id:m.id,name:m.name,key:m.site.key,aliases:m.site.aliases,kind:m.site.kind,
        revision:m.revision,manifest,zones:m.site.zones.map(z=>({id:z.id,name:z.name,kind:z.kind}))});
    }
  }
  return rows.sort((a,b)=>a.id.localeCompare(b.id)||b.revision-a.revision);
}
function reserve(root,m){
  const names=new Set([m.id,m.site.key,...m.site.aliases].map(norm));
  for(const prior of catalogue(root)) {
    if(prior.id===m.id) {
      need(norm(prior.key)===norm(m.site.key) && prior.kind===m.site.kind,'site identity changed on '+m.id);
      need(m.revision>prior.revision,'use a newer immutable revision');
    } else need(![prior.id,prior.key,...prior.aliases].some(a=>names.has(norm(a))),'reuse '+prior.id+' for '+prior.key);
  }
}
function publish(root,m,tmp,dir){
  const lock=path.join(root,'.publish-site');
  try {fs.mkdirSync(lock);} catch(err) {
    if(err.code==='EEXIST')throw Error('site_catalog_busy: retry after another site publishes');
    throw err;
  }
  try {
    reserve(root,m);
    need(!fs.existsSync(dir),'immutable revision already exists');
    fs.renameSync(tmp,dir);
  } finally {fs.rmdirSync(lock);}
}
function assertPath(dir,p,m) {
  const channel=path.resolve(dir,'../../..');
  need(path.basename(path.dirname(path.dirname(dir)))==='episodes' &&
    path.resolve(p)===path.join(channel,'assets','locations',m.id,'v'+m.revision,'location.json'),
    'bind the canonical channel revision for '+m.id);
}
function verify(m,p,api,reviewed=false) {
  const folder=path.dirname(p), files=[...views(m),'plan'];
  need(m.assets?.master?.path==='source.blend' && m.assets?.render?.path==='render.blend' &&
    m.assets?.blend?.path==='staging.blend' && m.assets?.glb?.path==='preview.glb','missing site master or preview');
  for(const name of files) {
    const a=m.survey?.[name];
    need(a?.path==='survey/'+name+'.png' && api.fileHash(api.safe(folder,a.path))===a.sha256,'stale site survey '+name);
  }
  if(reviewed) {
    const file=path.join(folder,'site-review.json');
    need(fs.existsSync(file),'inspect the survey and record review_site for '+m.id);
    const r=JSON.parse(fs.readFileSync(file,'utf8'));
    need(r.manifestSha256===api.fileHash(p) && r.verdict==='pass' && text(r.reviewer) &&
      [...files,...qualities].every(k=>text(r.observations?.[k])),'stale or incomplete site review for '+m.id);
  }
}
function review(args,api){
  const p=path.resolve(args.manifest),m=api.load(p);
  need(m.site && args.manifestSha256===api.fileHash(p),'review the current site revision');
  need(text(args.reviewer) && ['pass','fail'].includes(args.verdict),'identify the reviewer and verdict');
  const keys=[...views(m),'plan',...qualities];
  for(const key of keys)need(text(args.observations?.[key]),'record an observation for '+key);
  need(new Set(keys.map(k=>args.observations[k].trim())).size===keys.length,'inspect each view and quality separately');
  if(args.verdict==='fail')need(text(args.observations.repair),'record the repair for the next revision');
  const result={manifestSha256:args.manifestSha256,reviewer:args.reviewer,verdict:args.verdict,observations:args.observations};
  api.write(path.join(path.dirname(p),'site-review.json'),result);
  return result;
}
function build(args,m,api) {
  validatePlan(m);
  // The legacy viewer reads this field. Guides use a fixed studio light in every state.
  for(const state of Object.values(m.states))state.light=1;
  const root=path.resolve(args.root);
  need(path.basename(root)==='locations' && path.basename(path.dirname(root))==='assets','use the channel assets/locations root');
  need(args.renderer!=='threejs' && text(args.sourceBlend) && fs.statSync(args.sourceBlend).isFile(),'supply the authored Blender master');
  need(Number.isSafeInteger(m.revision) && m.revision>0,'use a positive revision');
  reserve(root,m);
  const dir=path.join(root,m.id,'v'+m.revision);
  need(!fs.existsSync(dir),'immutable revision already exists');
  fs.mkdirSync(root,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(root,'.building-'));
  try {
    delete m.survey;
    delete m.objects;
    const master=path.join(tmp,'source.blend');
    fs.copyFileSync(path.resolve(args.sourceBlend),master);
    api.blender({action:'site',manifest:m,blend:master,output:tmp});
    m.objects=JSON.parse(fs.readFileSync(path.join(tmp,'objects.json'),'utf8'));
    api.assert(C.validate(m));
    validateBuilt(m);
    const asset=rel=>({path:rel,sha256:api.fileHash(path.join(tmp,rel))});
    m.assets={master:asset('source.blend'),render:asset('render.blend'),blend:asset('staging.blend'),glb:asset('preview.glb')};
    m.survey=Object.fromEntries([...views(m),'plan'].map(k=>[k,asset('survey/'+k+'.png')]));
    api.write(path.join(tmp,'location.json'),m);
    fs.mkdirSync(path.dirname(dir),{recursive:true});
    publish(root,m,tmp,dir);
    const manifest=path.join(dir,'location.json');
    return {manifest,sha256:api.fileHash(manifest),renderer:'blender',survey:m.survey,
      reviewKeys:[...views(m),'plan',...qualities],next:'Inspect the framing, dimensions, sight lines and depth in the survey. If any view fails, record repair, revise the master and rebuild. Pass only after reinspection with review_site and this hash.'};
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
module.exports={checkCamera,validatePlan,validateBuilt,build,catalogue,verify,review,binding,assertPath,panel,views};
