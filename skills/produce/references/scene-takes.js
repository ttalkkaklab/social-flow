'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

// Whole-scene assemblers consume this array once, in board order. Card-based
// assembly can use observed non-overlapping intervals from the same bound file.
function selectedSceneTakes(board, shots) {
  const episode=fs.realpathSync(path.dirname(path.resolve(board)));
  const file=path.join(episode,'.work/video-routing/state.json');
  if(!fs.existsSync(file)) return [];
  const {selectedTakes={}}=JSON.parse(fs.readFileSync(file,'utf8'));
  const results=[];
  // A scene generated in parts pins one take per part (scene-parts.js); its shots come from the part boundaries.
  const {sceneParts,takeKey}=require('../../storyboard/references/scene-parts.js');
  let structure;
  const partsOf=no=>{
    if(structure===undefined) {
      const scenes=path.join(path.resolve(board),'scenes.js');
      structure=fs.existsSync(scenes)?require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(scenes,'utf8')).STRUCTURE ?? null:null;
    }
    const all=shots.filter(s=>s.scene===no);
    try { return sceneParts(structure?.scenes?.find(scene=>scene.no===no),all); } catch { return null; }
  };
  for (const [key,pin] of Object.entries(selectedTakes)) {
    const parts=partsOf(pin.sceneNo);
    const ids=parts?.length ? parts.find(part=>part.letter===pin.part)?.shotIds ?? [] : pin.part || !parts ? [] : shots.filter(s=>s.scene===pin.sceneNo).map(s=>s.id);
    if(takeKey(pin.sceneNo,pin.part)!==key || !ids.length || JSON.stringify(ids)!==JSON.stringify(pin.shotIds))
      throw new Error('scene_take_stale: scene membership changed for '+key);
    const source=fs.realpathSync(path.resolve(board,pin.clip));
    if(!source.startsWith(episode+path.sep) || createHash('sha256').update(fs.readFileSync(source)).digest('hex')!==pin.sha256)
      throw new Error('scene_take_stale: selected file changed in scene '+key);
    results.push({...pin,source});
  }
  return results.sort((a,b)=>shots.findIndex(s=>s.id===a.shotIds[0])-shots.findIndex(s=>s.id===b.shotIds[0]));
}

// A finish must descend from the pinned take, including the level-1 hop to 4K.
function isFinishedTake(original, candidate) {
  const origin='https://genai.astravision.co.kr';
  const read=file=>{
    const json=file+'.astra-genai.json';
    if(!fs.existsSync(json)) return null;
    const r=JSON.parse(fs.readFileSync(json,'utf8'));
    if(r.model!=='minimax-h3' || r.baseUrl!==origin || r.status!=='completed' ||
       typeof r.videoPath!=='string' || !fs.existsSync(r.videoPath) || fs.realpathSync(r.videoPath)!==file || !r.jobId ||
       createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==r.sha256) return null;
    return r;
  };
  let r=read(original), file=original;
  if(!r || ![0,1].includes(r.h3Stage)) return false;
  while(r.h3Stage<2) {
    const level=r.h3Stage+1;
    file=file.replace(/\.mp4$/i,'')+'.level'+level+'.mp4';
    const child=read(file);
    if(!child || child.operation!=='h3-upscale' || child.h3Stage!==level || child.sourceJobId!==r.jobId) return false;
    if(file===candidate) return true;
    r=child;
  }
  return false;
}

async function deliverySources(board, shots, level) {
  const {h3UploadPath}=await import('../../../server/dist/astra-shot-runtime.bundle.js');
  const selected=selectedSceneTakes(board,shots);
  const pins=new Map(selected.flatMap(t=>t.shotIds.map(id=>[id,t.source])));
  const files=new Map();
  for(const shot of shots) {
    const clip=shot.visual?.reuse?.clip || shot.visual?.video?.clip || shot.visual?.renderedFile || shot.visual?.clip;
    const source=pins.get(shot.id) || (typeof clip==='string' && require('./check-production.js').assetPath(board,clip));
    if(!source || !fs.existsSync(source+'.astra-genai.json')) continue;
    if(!files.has(source)) files.set(source,await h3UploadPath(source,level));
  }
  return [...files].map(([selected,delivery])=>({selected,delivery,clip:path.relative(board,delivery)}));
}

module.exports={selectedSceneTakes,isFinishedTake,deliverySources};
if(require.main===module) {
  (async()=>{
    const board=path.resolve(process.argv[2]);
    const win=require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(path.join(board,'scenes.js'),'utf8'));
    const level=Number(process.argv[4] || 2);
    if(![1,2].includes(level)) throw new Error('Expected H3 delivery level 1 or 2.');
    const result=process.argv[3]==='--for-upload' ? await deliverySources(board,win.SCENES,level) : selectedSceneTakes(board,win.SCENES);
    console.log(JSON.stringify(result,null,2));
  })().catch(error=>{console.error(error.message);process.exitCode=1;});
}
