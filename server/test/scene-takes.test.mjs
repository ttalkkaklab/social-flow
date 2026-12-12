import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { selectedSceneTakes } = require('../../skills/produce/references/scene-takes.js');

test('a scene generated in parts plays one pinned take per part, in board order', t => {
  const episode = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-takes-')));
  t.after(() => fs.rmSync(episode, {recursive:true, force:true}));
  const board = path.join(episode, 'storyboard');
  fs.mkdirSync(board);
  fs.mkdirSync(path.join(episode, '.work/video-routing'), {recursive:true});
  const shots = ['s1', 's2', 's3'].map(id => ({id, scene:1}));
  const write = structure => fs.writeFileSync(path.join(board, 'scenes.js'),
    'window.STRUCTURE=' + JSON.stringify(structure) + ';window.SCENES=' + JSON.stringify(shots) + ';');
  const pin = (part, shotIds, clip) => {
    fs.writeFileSync(path.join(board, clip), clip);
    return {sceneNo:1, part, shotIds, requestId:clip, planId:'p', clip, sha256:createHash('sha256').update(clip).digest('hex')};
  };
  const state = takes => fs.writeFileSync(path.join(episode, '.work/video-routing/state.json'), JSON.stringify({version:1, jobs:{}, selectedTakes:takes}));
  write({scenes:[{no:1, parts:[{from:'s3'}]}]});
  state({'1-B':pin('B', ['s3'], 'b.mp4'), '1-A':pin('A', ['s1', 's2'], 'a.mp4')});
  assert.deepEqual(selectedSceneTakes(board, shots).map(take => take.clip), ['a.mp4', 'b.mp4']);
  // A take of the whole scene no longer matches once the scene is generated in parts.
  state({'1':pin(undefined, ['s1', 's2', 's3'], 'whole.mp4')});
  assert.throws(() => selectedSceneTakes(board, shots), /scene_take_stale/);
  write({scenes:[{no:1}]});
  assert.equal(selectedSceneTakes(board, shots).length, 1);
  // On a shot-video board each shot pins its own take, keyed by the shot, and a take of the whole scene matches nothing.
  const shotVideo = () => fs.appendFileSync(path.join(board, 'scenes.js'), 'window.STORY={shotVideoVersion:1};');
  shotVideo();
  assert.throws(() => selectedSceneTakes(board, shots), /scene_take_stale/);
  state({'1-s2':pin('s2', ['s2'], 's2.mp4'), '1-s1':pin('s1', ['s1'], 's1.mp4'), '1-s3':pin('s3', ['s3'], 's3.mp4')});
  assert.deepEqual(selectedSceneTakes(board, shots).map(take => [take.clip, take.shotIds]), [['s1.mp4', ['s1']], ['s2.mp4', ['s2']], ['s3.mp4', ['s3']]]);
});

test('a recovered 4K worker output must match its gateway reservation and its verified parent', t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-worker-take-')));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const {finishedTakeReceipt} = require('../../skills/produce/references/scene-takes.js');
  const make = (name,stage,sourceJobId) => {
    const file = path.join(dir,name + '.mp4');
    fs.writeFileSync(file,name);
    const row = {model:'minimax-h3',baseUrl:'https://genai.astravision.co.kr',jobId:name,sourceJobId,
      h3Stage:stage,operation:stage ? 'h3-upscale' : 'scene',status:'completed',videoPath:file,
      sha256:createHash('sha256').update(name).digest('hex'),fingerprint:name,expected:{frames:12,width:3840,height:2176}};
    fs.writeFileSync(file+'.astra-genai.json',JSON.stringify(row));
    return row;
  };
  const base=make('clip',0), mid=make('clip.level1',1,base.jobId), top=make('clip.level1.level2',2,mid.jobId);
  const gateway=top.videoPath+'.astra-genai.json', proof=top.videoPath+'.worker-recovery.json';
  fs.writeFileSync(gateway,JSON.stringify({...top,status:'submitted',sha256:undefined}));
  const recovered={...top,gatewayStatus:'failed',gatewayReceipt:gateway,workerResult:{workerStatus:'succeeded',
    workflow:'upscale_4k',upstreamId:'worker-2',parentUpstreamId:'worker-1',parentSha256:mid.sha256,sha256:top.sha256,frames:12}};
  const read=()=>finishedTakeReceipt(base.videoPath,top.videoPath)?.sha256;
  assert.equal(read(),undefined);
  fs.writeFileSync(proof,JSON.stringify(recovered));
  assert.equal(read(),top.sha256);
  fs.writeFileSync(proof,JSON.stringify({...recovered,sourceJobId:'other'}));
  assert.equal(read(),undefined);
  fs.writeFileSync(proof,JSON.stringify({...recovered,workerResult:{...recovered.workerResult,parentSha256:'wrong'}}));
  assert.equal(read(),undefined);
  fs.writeFileSync(proof,JSON.stringify(recovered));
  fs.appendFileSync(top.videoPath,'changed');
  assert.equal(read(),undefined);
});

test('receipts can name the same file using decomposed Hangul on a normalizing filesystem', t=>{
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-take-paths-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'장면.mp4');
  fs.writeFileSync(file,'source');
  if(!fs.existsSync(file.normalize('NFD'))) return t.skip('Filesystem distinguishes Unicode forms');
  const larger=file.replace('.mp4','.level1.mp4');
  fs.writeFileSync(larger,'finish');
  const receipt=(name,extra)=>fs.writeFileSync(name+'.astra-genai.json',JSON.stringify({
    model:'minimax-h3',baseUrl:'https://genai.astravision.co.kr',status:'completed',videoPath:name.normalize('NFD'),
    sha256:createHash('sha256').update(fs.readFileSync(name)).digest('hex'),...extra}));
  receipt(file,{jobId:'source',h3Stage:0});
  receipt(larger,{jobId:'finish',sourceJobId:'source',operation:'h3-upscale',h3Stage:1});
  assert.equal(require('../../skills/produce/references/scene-takes.js').finishedTakeReceipt(file,larger).jobId,'finish');
});
