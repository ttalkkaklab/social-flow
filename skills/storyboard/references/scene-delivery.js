'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {finishedTakeReceipt,fileDigest:digest} = require('../../produce/references/scene-takes.js');

const fingerprint = value => crypto.createHash('sha256').update(value).digest('hex');
function json(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
}
function atomic(file, value) {
  fs.mkdirSync(path.dirname(file), {recursive:true});
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  try { fs.writeFileSync(temp, JSON.stringify(value) + '\n'); fs.renameSync(temp,file); }
  finally { fs.rmSync(temp,{force:true}); }
}
function variant(source,level) {
  const output = source.replace(/\.mp4$/i,level === 2 ? '.level1.level2.mp4' : '.level1.mp4');
  if (output === source || !fs.existsSync(source) || !fs.existsSync(output)) return;
  try {
    const receipt = finishedTakeReceipt(fs.realpathSync(source),fs.realpathSync(output));
    if (receipt) return {file:output,sha256:receipt.sha256,jobId:receipt.jobId};
  }
  catch (error) { if (!(error instanceof SyntaxError) && error.code !== 'ENOENT') throw error; }
}

// A recipe contains only frame ranges and paths to prepared picture elements.
// Its edit hash and ordered generation IDs bind it to one approved cut.
function conformPlan(board, row, level) {
  const edit = path.resolve(board,row.clip);
  const recipe = json(edit + '.conform.json');
  if (!recipe || recipe.version !== 1 || recipe.editSha256 !== row.sha256 ||
      !Array.isArray(recipe.sources) || recipe.sources.length !== row.sources.length ||
      !recipe.sources.every((s,i)=>s?.generationId === row.sources[i].generationId)) return;
  const inputs = [];
  for (const [i,source] of row.sources.entries()) {
    const found = variant(path.resolve(board,source.clip),level);
    if (!found) return;
    let {file,sha256} = found;
    const prepared = recipe.sources[i].prepared;
    if (prepared) {
      const item = prepared[level];
      if (!item || item.inputSha256 !== sha256 || typeof item.clip !== 'string') return;
      const absolute = path.resolve(board,item.clip);
      if (!fs.existsSync(absolute)) return;
      file = fs.realpathSync(absolute);
      if (!file.startsWith(fs.realpathSync(board)+path.sep) || digest(file) !== item.sha256) return;
      sha256 = item.sha256;
    }
    inputs.push({file,sha256,delivery:{level,jobId:found.jobId,sha256:found.sha256}});
  }
  const id = fingerprint(JSON.stringify([recipe,level,inputs.map(s=>s.sha256)]));
  const name = path.parse(edit).name + '-' + id.slice(0,16) + '-h3-' + level + '.mp4';
  return {edit,editSha256:row.sha256,level,inputs,segments:recipe.segments,
    output:path.join(board,'video','deliveries',name),id};
}
function conformed(board,row,level,build=false) {
  const plan = conformPlan(board,row,level);
  if (!plan) return;
  const proofFile = plan.output + '.json';
  let proof = json(proofFile);
  if (build && !(proof?.id===plan.id && fs.existsSync(plan.output) && digest(plan.output)===proof.sha256)) {
    execFileSync('python3',[path.join(__dirname,'conform-scene.py')],{input:JSON.stringify(plan),stdio:['pipe','pipe','pipe']});
    proof=json(proofFile);
  }
  if (proof?.id===plan.id && fs.existsSync(plan.output) && digest(plan.output)===proof.sha256)
    return {clip:path.relative(board,plan.output),sha256:proof.sha256,width:proof.width,height:proof.height,level,h3Sources:plan.inputs.map(input=>input.delivery)};
}
// An offline export can discover a stage downloaded by an older version of the tool.
function buildAvailable(board, rows) {
  let changed = false;
  for (const row of rows) {
    if (row.status !== 'selected' || !row.sha256 || row.delivery?.level === 2 ||
        !fs.existsSync(path.resolve(board,row.clip) + '.conform.json')) continue;
    for (const level of [2,1]) {
      if (row.delivery?.level === level) break;
      try {
        const delivery = conformed(board,row,level,true);
        if (delivery) {
          changed ||= !row.delivery || delivery.width * delivery.height > row.delivery.width * row.delivery.height;
          break;
        }
      } catch (error) {
        process.stderr.write('Could not conform ' + row.clip + ' at level ' + level + ': ' + error.message + '\n');
      }
    }
  }
  return changed;
}
function indexFor(board,sha) {
  return path.join(path.dirname(board),'.work','video-routing','delivery-receipts',sha);
}
function localFinishes(board,source,sha) {
  const directory=indexFor(board,sha);
  if (!fs.existsSync(directory)) return [];
  const results=[];
  for (const name of fs.readdirSync(directory).filter(f=>/^[a-f0-9]{64}\.json$/.test(f))) {
    const r=json(path.join(directory,name));
    if (r?.source?.sha256!==sha || !r.source.path || !fs.existsSync(r.source.path) || !r.output?.path || !fs.existsSync(r.output.path) ||
        fs.realpathSync(r.source.path)!==fs.realpathSync(source) || digest(r.output.path)!==r.output.sha256) continue;
    results.push({clip:path.relative(board,r.output.path),sha256:r.output.sha256,width:r.output.width,height:r.output.height});
  }
  return results;
}
function relatedBoards(file) {
  let root = path.dirname(path.resolve(file));
  while (root !== path.dirname(root) && !fs.existsSync(path.join(root,'storyboard','scenes.js'))) root=path.dirname(root);
  if (root===path.dirname(root)) return [];
  const own=path.join(root,'storyboard'), parent=path.dirname(root);
  const boards=[own];
  if (path.basename(parent)==='episodes') {
    for (const e of fs.readdirSync(parent,{withFileTypes:true})) {
      const other=path.join(parent,e.name,'storyboard');
      if (e.isDirectory() && other!==own && fs.existsSync(path.join(other,'selected-part-videos.json'))) boards.push(other);
    }
  }
  return boards;
}
function refresh(file,receiptFile,output,sourceSha256) {
  const review=require('./video-production.js'), result=[];
  const original=fs.realpathSync(file);
  const boards=relatedBoards(original);
  if (!boards.length) return result;
  const worker=path.resolve(__dirname,'../../../server/dist/video-upscale-worker.py');
  const receipt=receiptFile==='--verify-delivery'
    ? JSON.parse(execFileSync('python3',[worker,receiptFile,original,output,sourceSha256],{encoding:'utf8'}))
    : receiptFile && json(receiptFile);
  for (const board of boards) {
    const manifest=json(path.join(board,'selected-part-videos.json'));
    const matches=row=>row?.status==='selected' && [row.clip,...(row.sources || []).map(s=>s.clip)].some(p=>
      typeof p==='string' && fs.existsSync(path.resolve(board,p)) && fs.realpathSync(path.resolve(board,p))===original);
    if (board!==boards[0] && !Object.values(manifest?.parts || {}).some(matches)) continue;
    const report=review.read(board,undefined,{verifyInputs:false});
    const rows=Object.values(report.selectedPartVideos).filter(matches);
    if (receipt) {
      const r=receipt, s=r.source,o=r.output;
      if (s && o && fs.realpathSync(s.path)===original && s.sha256===digest(original) && o.sha256===digest(o.path) &&
          o.width>=s.width && o.height>=s.height && (o.width>s.width || o.height>s.height) &&
          s.frames===o.frames && s.fps===o.fps && s.audioStreams===o.audioStreams && (!s.audioStreams || r.audioPacketsIdentical))
        atomic(path.join(indexFor(board,s.sha256),o.sha256+'.json'),r);
    }
    buildAvailable(board,rows);
    review.write(path.dirname(board));
    result.push(board);
  }
  return result;
}
module.exports={conformed,localFinishes,buildAvailable,refresh};
if (require.main===module) {
  console.log(JSON.stringify(refresh(...process.argv.slice(2))));
}
