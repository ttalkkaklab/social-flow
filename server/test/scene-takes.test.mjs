import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { selectedSceneTakes, selectedNativeSpeech } = require('../../skills/produce/references/scene-takes.js');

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

test('a join list decides the takes: an upscaled file keeps its record, a later board save is allowed, another chosen take is not', t => {
  const episode = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-joined-takes-'))), board = path.join(episode, 'storyboard'), store = path.join(episode, '.work/video-routing'), rows = path.join(episode, 'rows.json');
  t.after(() => { delete process.env.JOINED_ROWS; fs.rmSync(episode, {recursive:true, force:true}); });
  fs.mkdirSync(board); fs.mkdirSync(path.join(store, 'plans'), {recursive:true});
  fs.writeFileSync(path.join(board, 'scenes.js'), 'window.STRUCTURE={scenes:[{no:1}]};window.SCENES=[{"id":"s1","scene":1}];');
  const file = name => path.join(board, name), sha = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), json = (f, v) => fs.writeFileSync(f, JSON.stringify(v)), id = 'a'.repeat(64);
  for (const [name, h3Stage, jobId, extra] of [['a.mp4', 0, 'draft', {operation:'scene'}], ['a.level1.mp4', 1, 'big', {operation:'h3-upscale', sourceJobId:'draft'}], ['b.mp4', 0, 'other', {operation:'scene'}]]) {
    fs.writeFileSync(file(name), name);
    json(file(name) + '.astra-genai.json', {model:'minimax-h3', baseUrl:'https://genai.astravision.co.kr', status:'completed', videoPath:file(name), sha256:sha(file(name)), h3Stage, jobId, ...extra});
  }
  json(path.join(store, 'plans', id + '.json'), {id, episode, requestId:'r', sceneNo:1, shotId:'s1', shotIds:['s1'], selection:{engine:'astra-genai', model:'minimax-h3', operation:'reference'}, tool:'astra_genai_scene',
    args:{model:'minimax-h3', prompt:'x', outputPath:board, filename:'a.mp4'}, inputs:{}, contextRevision:'before the last save', h3BackgroundMusic:true});
  const state = selectedTakes => json(path.join(store, 'state.json'), {jobs:{r:{planId:id, requestId:'r', providerId:'draft', status:'completed'}}, selectedTakes});
  const played = (...names) => { json(rows, {fps:24, rows:[{shot:'s1', used:names.map(n => ({file:file(n), in:0, out:30}))}]}); process.env.JOINED_ROWS = rows; return selectedSceneTakes(board, [{id:'s1', scene:1}])[0]; };
  state({});
  assert.deepEqual([played('a.mp4').h3BackgroundMusic, played('a.level1.mp4').h3BackgroundMusic, played('b.mp4').h3BackgroundMusic], [true, true, undefined]);
  const pin = {selectionKind:'user', planId:id, requestId:'r', generationId:'draft', sceneNo:1, shotIds:['s1'], clip:'a.mp4', sha256:sha(file('a.mp4'))};
  state({1:pin});
  assert.equal(played('a.level1.mp4').source, file('a.level1.mp4'));
  assert.throws(() => played('b.mp4'), /scene_take_mismatch: s1 plays b\.mp4/);
  assert.throws(() => played('a.mp4', 'b.mp4'), /scene_take_mismatch: s1 plays b\.mp4/);   // nor can it hide behind the chosen one
  // One take with two shots: each plays its own side of the cut that was observed in it.
  state({1:{...pin, shotIds:['s1','s2'], cutFrame:48}});
  const pair = from => { json(rows, {fps:24, rows:[['s1',0,48],['s2',from,96]].map(([shot, a, b]) => ({shot, used:[{file:file('a.mp4'), in:a, out:b}]}))}); return selectedSceneTakes(board, []).length; };
  assert.equal(pair(48), 2);
  assert.throws(() => pair(24), /group_spans: s2 plays across the cut at frame 48/);
});

test('an upload asks for the files a joined film plays, cutaways included, and not for the takes of its board', t => {
  const episode = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-joined-upload-'))), board = path.join(episode, 'storyboard'), joined = path.join(episode, '.work/joined');
  t.after(() => fs.rmSync(episode, {recursive:true, force:true}));
  fs.mkdirSync(board); fs.mkdirSync(joined, {recursive:true});
  fs.writeFileSync(path.join(board, 'scenes.js'), 'window.STRUCTURE={scenes:[{no:1}]};window.SCENES=[{"id":"s1","scene":1,"visual":{"video":{"clip":"board.mp4"}}}];');
  const [ofBoard, played, cutaway] = ['board.mp4', 'played.mp4', 'cutaway.mp4'].map(name => {
    const file = path.join(board, name);
    fs.writeFileSync(file, name);
    fs.writeFileSync(file + '.astra-genai.json', JSON.stringify({version:1, baseUrl:'x', operation:'scene', fingerprint:'f', videoPath:file, status:'completed'}));
    return file;
  });
  const asked = () => JSON.parse(execFileSync(process.execPath, [require.resolve('../../skills/produce/references/scene-takes.js'), board, '--for-upload', '1'], {encoding:'utf8'})).map(row => row.selected);
  assert.deepEqual(asked(), [ofBoard]);
  fs.writeFileSync(path.join(joined, 'rows.json'), JSON.stringify({fps:24, rows:[{shot:'s1', used:[{file:played, in:0, out:24}]}], files:[played, cutaway]}));
  assert.deepEqual(asked(), [played, cutaway]);
});

test('a join list is held to the choice made for the shot itself and to who says which words in each take it plays', t => {
  const board = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-joined-words-'))), production = require('../../skills/storyboard/references/video-production.js'), {read} = production;
  t.after(() => { production.read = read; delete process.env.JOINED_ROWS; fs.rmSync(board, {recursive:true, force:true}); });
  for (const name of ['chosen.mp4', 'edit-of-b.mp4', 'one.mp4', 'two.mp4']) fs.writeFileSync(path.join(board, name), name);
  const made = (clip, text) => ({shotIds:['a'], clip, nativeSceneDialogue:[{shotId:'a', speaker:'hero', text}]});
  const report = {pinnedTakes:{a:{shotIds:['a'], clip:'chosen.mp4', sha256:createHash('sha256').update('chosen.mp4').digest('hex')}}, selectedPartVideos:{b:{selection:'edit', shotIds:['b'], clip:'edit-of-b.mp4', sources:[]}},
    candidates:[made('one.mp4', 'It took 1.5 days.'), made('two.mp4', 'It took a week.')]};
  production.read = () => report;
  const plays = (...names) => fs.writeFileSync(process.env.JOINED_ROWS = path.join(board, 'rows.json'), JSON.stringify({fps:24, rows:[{shot:'a', used:names.map(name => ({file:path.join(board, name), in:0, out:24}))}]}));
  plays('edit-of-b.mp4');
  assert.throws(() => selectedSceneTakes(board, []), /scene_take_mismatch: a plays edit-of-b\.mp4/);
  report.pinnedTakes = {}; plays('one.mp4');
  const heard = tts => selectedNativeSpeech(board, {SCENES:[{id:'a', narration:[{id:'l', speaker:'hero', tts}]}]}).has('a');
  assert.equal(heard('[softly] It took 1.5 days'), true);
  assert.throws(() => heard('It took 15 days.'), /the take of a in the join list says "hero: It took 1\.5 days\."/);
  plays('one.mp4', 'two.mp4');
  assert.throws(() => heard('It took 1.5 days.'), /says "hero: It took a week\."/);
});
