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
  for (const [key,pin] of Object.entries(selectedTakes)) {
    const members=shots.filter(s=>s.scene===pin.sceneNo);
    if(String(pin.sceneNo)!==key || !members.length || JSON.stringify(members.map(s=>s.id))!==JSON.stringify(pin.shotIds))
      throw new Error('scene_take_stale: scene membership changed for '+key);
    const source=fs.realpathSync(path.resolve(board,pin.clip));
    if(!source.startsWith(episode+path.sep) || createHash('sha256').update(fs.readFileSync(source)).digest('hex')!==pin.sha256)
      throw new Error('scene_take_stale: selected file changed in scene '+key);
    results.push({...pin,source});
  }
  return results.sort((a,b)=>shots.findIndex(s=>s.id===a.shotIds[0])-shots.findIndex(s=>s.id===b.shotIds[0]));
}
module.exports={selectedSceneTakes};
if(require.main===module) {
  const board=path.resolve(process.argv[2]);
  const win=require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(path.join(board,'scenes.js'),'utf8'));
  console.log(JSON.stringify(selectedSceneTakes(board,win.SCENES),null,2));
}
