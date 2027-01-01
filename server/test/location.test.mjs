import {offline, research} from './fixtures/asset-research.mjs';
import {intentKey} from '../dist/viewer-intent.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {locationSchema,manageLocation} from '../dist/location.js';
import {TOOLS} from '../dist/tools.js';
import {ROUTES} from '../dist/handlers.js';
import {applyStoryboard,shotImageRequest,recordShotImage,STRUCTURE_VERSION} from '../dist/storyboard.js';
import {matchesStagedPicture,stagedPictureBasis} from '../dist/shot-image-basis.js';
import {setupProject,png} from './workflow-fixture.mjs';
const require=createRequire(import.meta.url);
const L=require('../../skills/storyboard/references/location-assets.js');
const C=require('../../skills/storyboard/references/location-contract.js');
const {spec,example}=require('../../skills/storyboard/references/location-example.js');
const {readScenes}=require('../../skills/autoproduce/references/cost-preview.js');
test('world prop paths must clear fixed furniture between marks, with surface contact allowed',()=>{
  const m=structuredClone(spec);
  m.objects=[{id:'desk',kind:'box',position:[0,0,.62],size:[1.4,.62,.06]}];
  const keys=[[0,0,.68],[0,.51,.5]].map((position,at)=>({at,position,space:'world'}));
  const b={id:m.id,revision:1,manifestSha256:'a'.repeat(64),stateId:'day',cameraId:'wide',mustShow:[],
    staging:{props:[{id:'seat',keys}]}};
  assert.match(C.bindingErrors(b,m).join(),/prop_path_blocked: seat enters desk/);
  b.staging.props[0].visibility=[{at:0,visible:false},{at:1,visible:true}];
  assert.match(C.bindingErrors(b,m).join(),/prop_path_blocked: seat enters desk/);
  m.states.day.objects.desk={visible:false};
  assert.deepEqual(C.bindingErrors(b,m),[]);
  delete m.states.day.objects.desk;
  keys.splice(1,0,{at:.5,position:[0,.51,.65],space:'world'});
  assert.deepEqual(C.bindingErrors(b,m),[]);
});
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-location-'));try{const files=example(dir),win=readScenes(files.board);const asset=path.join(dir,'asset');fs.mkdirSync(asset);const m=structuredClone(spec);m.assets={};for(const [k,n]of [['blend','source.blend'],['glb','preview.glb']]){fs.writeFileSync(path.join(asset,n),k);m.assets[k]={path:n,sha256:L.fileHash(path.join(asset,n))};}const manifest=path.join(asset,'location.json');fs.writeFileSync(manifest,JSON.stringify(m));const boardDir=path.dirname(files.board);L.bind(win,0,boardDir,{manifest,stateId:'day',cameraId:'wide',mustShow:['door']});fn({dir,boardDir,win,manifest,m});}finally{fs.rmSync(dir,{recursive:true,force:true});}}
function ready(f){const fingerprint=L.signature(L.context(f.win,0,f.boardDir));fs.mkdirSync(path.join(f.boardDir,'locations'));const frames={};for(const k of ['start','end']){const name='locations/'+k+'.png';fs.writeFileSync(path.join(f.boardDir,name),'fixture '+k);frames[k]={path:name,sha256:L.fileHash(path.join(f.boardDir,name))};}f.win.SCENES[0].visual.location={fingerprint,frames};L.approve(f.win,0,f.boardDir,{reviewer:'test',notes:'Synthetic fixture, not visual evidence'});}
test('generation requires renders but permits honestly unreviewed references',()=>fixture(f=>{assert.throws(()=>L.references(f.win,0,f.boardDir),/stale/);ready(f);delete f.win.SCENES[0].visual.location.approval;assert.equal(L.references(f.win,0,f.boardDir).approved,false);assert.deepEqual(L.check(f.win,f.boardDir,{ready:true}).map(x=>x.level),['warn']);}));
test('changed mesh, manifest or reference bytes cannot keep approval',()=>fixture(f=>{ready(f);fs.appendFileSync(path.join(f.boardDir,'locations/start.png'),'tamper');assert.throws(()=>L.references(f.win,0,f.boardDir),/bytes changed/);fs.appendFileSync(path.join(f.dir,'asset/preview.glb'),'tamper');assert.throws(()=>L.plan(f.win,0,f.boardDir),/changed location/);}));
test('state and textual camera changes invalidate reference fingerprint',()=>fixture(f=>{ready(f);f.win.SCENES[0].shot.location.stateId='night';assert.throws(()=>L.references(f.win,0,f.boardDir),/stale/);f.win.SCENES[0].shot.location.stateId='day';f.win.SCENES[0].visual.camera.framing='different';assert.throws(()=>L.references(f.win,0,f.boardDir),/stale/);}));
test('manifest asset traversal is refused',()=>fixture(f=>{f.m.assets.glb.path='../outside';fs.writeFileSync(f.manifest,JSON.stringify(f.m));assert.throws(()=>L.load(f.manifest),/escapes/);}));
test('prototype keys and null transforms cannot pass the location contract',()=>{const m=structuredClone(spec);m.states.day.objects.door={position:null};assert.ok(C.validate(m).length);const b={id:m.id,revision:1,manifestSha256:'a'.repeat(64),stateId:'constructor',cameraId:'constructor',mustShow:[]};assert.equal(C.bindingErrors(b,m).length,2);});
function blocking(){return {axis:['A','B'],actors:[
  {id:'A',height:1.7,color:'#d0342c',start:{position:[-1,0,0],rotationZDeg:90,gazeTarget:'B'},end:{position:[-.5,0,0],rotationZDeg:90,gazeTarget:'B',holds:['toolbox']}},
  {id:'B',height:1.7,color:'#346cbe',start:{position:[1,0,0],rotationZDeg:-90,gazeTarget:'A'}}
]};}
test('explicit travel needs a displaced floor mark, while turns, lens changes and returning paths remain valid',()=>fixture(f=>{
  const card=f.win.SCENES[0],loc=card.shot.location;
  const check=()=>L.requireSites(f.win,f.boardDir,[card.id]);
  loc.blocking=blocking();
  const actor=loc.blocking.actors[1];
  actor.end={...actor.start,rotationZDeg:30};
  const mark={at:.5,position:actor.start.position,rotationZDeg:0};
  loc.staging={cue:'Walk past the stairs',landing:'Hold at the doorway',
    actors:[{id:'B',via:[mark]}],camera:[{at:0,position:[0,1,1],lensMm:35},{at:1,position:[0,1,1],lensMm:50}]};
  assert.doesNotThrow(check);
  actor.travel=true;
  assert.ok(locationSchema.safeParse({action:'bind',blocking:loc.blocking}).success);
  assert.throws(check,/stationary_travel.*B/);
  mark.position=[.5,0,0];
  assert.doesNotThrow(check);
  delete actor.travel;
  mark.position=actor.start.position;
  f.win.SB_DOC={spatialContinuity:{version:1,places:{workshop:{changes:{[card.id]:[{actor:'B',kind:'move',phase:'end'}]}}}}};
  assert.throws(check,/stationary_travel.*B/);
  delete f.win.SB_DOC;
  card.shot.render.mode='generated_video';
  card.shot.cameraWork={technique:'camera.follow'};
  card.visual.camera.view={subjectType:'person',subjectId:'B'};
  assert.throws(check,/stationary_travel.*B/);
  mark.position=[1,1,0];
  assert.throws(check,/stationary_travel.*camera/);
  loc.staging.camera.splice(1,0,{at:.5,position:[.5,1,1]});
  assert.doesNotThrow(check);
}));
test('MCP location schema accepts shared blocking/previz and refuses malformed endpoint poses',()=>{
  assert.ok(locationSchema.safeParse({action:'bind',blocking:blocking(),endStateId:'open',continuityGroup:'conversation'}).success);
  assert.ok(locationSchema.safeParse({action:'previz',seconds:2,fps:24}).success);
  const b=blocking();b.actors[0].end.position=[0,1];
  assert.equal(locationSchema.safeParse({action:'bind',blocking:b}).success,false);
  assert.equal(locationSchema.safeParse({action:'previz',seconds:Infinity}).success,false);
  // A tuple publishes `items` as a list, which JSON Schema 2020-12 clients refuse; they then drop the whole tool.
  const lists=[];
  (function walk(node,at){
    if(!node || typeof node!=='object')return;
    if(Array.isArray(node.items))lists.push(at);
    for(const [key,value] of Object.entries(node))walk(value,at+'/'+key);
  })(TOOLS.find(tool=>tool.name==='location_manage').inputSchema,'');
  assert.deepEqual(lists,[]);
  assert.equal(locationSchema.safeParse({action:'sheet_asset',asset:{kind:'prop',id:'cup',version:1,size:[.1,.1],color:'#aaaaaa',grip:[0,0,0]}}).success,false);
});
test('batch bind checks final scene geography and replaces a guarded ten-shot board once',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-binds-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {board}=example(dir), win=readScenes(board);
  const manifest=id=>{
    const m={...structuredClone(spec),id,assets:{}};
    for(const kind of ['blend','glb']){
      const name='set.'+kind,file=path.join(dir,name);
      fs.writeFileSync(file,kind);
      m.assets[kind]={path:name,sha256:L.fileHash(file)};
    }
    const file=path.join(dir,id+'.json');
    fs.writeFileSync(file,JSON.stringify(m));
    return file;
  };
  const a=manifest('studio'),b=manifest('workshop');
  win.STRUCTURE={version:STRUCTURE_VERSION,scenes:[{no:1,place:'Shop'}],sequences:[]};
  win.SCENES=Array.from({length:10},(_,i)=>({...structuredClone(win.SCENES[0]),scene:1,id:'s'+String(i+1).padStart(4,'0')}));
  L.saveBoard(board,win);
  const bindings=win.SCENES.map(({id})=>({shotId:id}));
  const base={action:'bind',board,manifest:a,stateId:'day',cameraId:'wide',bindings,expectedSha256:L.fileHash(board)};
  for(const bad of [{bindings:[]},{shotId:'s0001'},{expectedSha256:undefined},{bindings:[bindings[0],bindings[0]]},
    {bindings:[{...bindings[0],board}]},{bindings:[{...bindings[0],action:'bind'}]}])
    assert.equal(locationSchema.safeParse({...base,...bad}).success,false);
  const first=await manageLocation(base);
  assert.equal(first.written,true,JSON.stringify(first.findings));
  const original=fs.readFileSync(board),swap={...base,manifest:b,expectedSha256:first.boardSha256};
  const mixed=await manageLocation({...swap,bindings:bindings.slice(0,1)});
  assert.equal(mixed.written,false);
  assert.match(mixed.findings[0].what,/scene_location_conflict/);
  const bad=await manageLocation({...swap,bindings:bindings.map((row,i)=>i===1?{...row,cameraId:'missing'}:row)});
  assert.equal(bad.written,false);
  assert.equal(bad.boardSha256,first.boardSha256);
  assert.ok(bad.findings.some(f=>f.shotId==='s0002'&&/camera/.test(f.what)));
  assert.deepEqual(fs.readFileSync(board),original);
  const write=fs.writeFileSync;
  let stages=0;
  const spy=t.mock.method(fs,'writeFileSync',function(file,...args){
    if(String(file).startsWith(board+'.')&&file.endsWith('.tmp')) stages++;
    return write(file,...args);
  });
  const moved=await manageLocation(swap);
  spy.mock.restore();
  assert.equal(stages,1);
  assert.equal(moved.bindings.length,10);
  assert.equal(L.fileHash(board),moved.boardSha256);
  assert.ok(readScenes(board).SCENES.every(s=>s.shot.location.id==='workshop'));
  await assert.rejects(manageLocation(swap),/head_moved/);
  fs.writeFileSync(board,original);
  const reversed=await manageLocation({...swap,bindings:[...bindings].reverse()});
  assert.equal(reversed.boardSha256,moved.boardSha256);
});
test('blocking validates actor identity, floor poses, gaze targets and held object IDs',()=>{
  assert.deepEqual(C.blockingErrors(blocking(),spec),[]);
  for(const mutate of [b=>b.actors.push(b.actors[0]),b=>b.actors[0].start.position=[NaN,0,0],b=>b.actors[0].height=0,b=>b.actors[0].start.gazeTarget='missing',b=>b.actors[0].start.gazeTarget='A',b=>b.actors[0].start.holds=['missing'],b=>b.axis=['A','A'],b=>b.actors[0].id='door']){
    const b=blocking();mutate(b);assert.ok(C.blockingErrors(b,spec).length);
  }
});
const blenderBin=process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender';
test('Blender renders a multi-mesh prop only between its visibility keys',
  {skip:!fs.existsSync(blenderBin),timeout:60000}, t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-prop-visibility-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const refs=path.resolve('..','skills','storyboard','references');
    const script=path.join(dir,'test.py');
    fs.writeFileSync(script,`
import bpy, sys, os, ast, json
sys.path.insert(0, ${JSON.stringify(refs)})
from sheet_staging import SheetStage
from mathutils import Vector
out = ${JSON.stringify(dir)}
asset = os.path.join(out, 'ward.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
root = bpy.data.objects.new('subject', None)
bpy.context.scene.collection.objects.link(root)
for x in (-.35, .35):
    bpy.ops.mesh.primitive_cube_add(size=.5, location=(x,0,0))
    bpy.context.object.parent = root
bpy.ops.mesh.primitive_cube_add(size=.1, location=(0,0,0))
bpy.context.object.parent = root
bpy.context.object.hide_render = bpy.context.object.hide_viewport = True
# Blender renders visible children even when their Empty parent has hide_render.
root.hide_render = True
bpy.ops.wm.save_as_mainfile(filepath=asset)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, 9
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = scene.render.resolution_y = 64
scene.render.resolution_percentage = 100
camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
scene.collection.objects.link(camera)
camera.location = (0,-4,0)
camera.rotation_euler = (Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 2.5
scene.camera = camera
job = {'frameEnd':9,'blocking':{'actors':[]},'staging':{'actors':[],'props':[{'id':'ward','version':1,
    'keys':[{'at':0,'space':'world','position':[0,0,0]}],
    'visibility':[{'at':0,'visible':False},{'at':.5,'visible':True},{'at':.875,'visible':False}]},
    {'id':'legacy','version':1,'keys':[{'at':0,'space':'world','position':[5,0,0]}]}]},
    'sheetModels':[{'kind':'prop','id':name,'version':1,'source':asset,'object':'subject','recipe':{'grip':[0,0,0]}}
                   for name in ('ward','legacy')]}
stage = SheetStage(job,{})
for frame in range(1,10):
    scene.frame_set(frame)
    stage.apply({},(frame-1)/8,{},frame)
module = ast.parse(open(os.path.join(${JSON.stringify(refs)},'location-blender.py')).read())
fn = next(n for n in module.body if isinstance(n,ast.FunctionDef) and n.name=='linear_keys')
exec(compile(ast.Module(body=[fn],type_ignores=[]),'<location-blender>','exec'),globals())
linear_keys()
samples=[]
for frame in (1,4,5,7,8,9):
    scene.frame_set(frame)
    meshes=[o for o in stage.props['ward'][0].children_recursive if o.type=='MESH']
    before=stage.check.total
    stage.check_subject({'id':'ward'}, {}, job, 'guide')
    stage.observe({}, frame, [])
    observed=stage.samples[-1]['subjects']['ward']
    legacy=[o for o in stage.props['legacy'][0].children_recursive if o.type=='MESH']
    samples.append({'frame':frame,'hidden':[o.hide_render for o in meshes],
                    'legacyHidden':[o.hide_render for o in legacy], 'failed':stage.check.total>before,
                    'observedVisible':observed['visible'],'observedInFrame':observed['inFrame']})
    scene.render.filepath=os.path.join(out,str(frame)+'.png')
    bpy.ops.render.render(write_still=True)
open(os.path.join(out,'samples.json'),'w').write(json.dumps(samples))
`);
    execFileSync(blenderBin,['-b','--python-exit-code','1','--python',script],{stdio:'pipe',timeout:60000});
    const rows=JSON.parse(fs.readFileSync(path.join(dir,'samples.json'),'utf8'));
    assert.deepEqual(rows.map(r=>r.hidden.filter(Boolean).length),[3,3,1,1,3,3]);
    assert.deepEqual(rows.map(r=>r.legacyHidden.filter(Boolean).length),[1,1,1,1,1,1]);
    assert.deepEqual(rows.map(r=>r.failed),[true,true,false,false,true,true]);
    assert.deepEqual(rows.map(r=>r.observedVisible),[false,false,true,true,false,false]);
    assert.deepEqual(rows.map(r=>r.observedInFrame),[false,false,true,true,false,false]);
    const imageHash=n=>createHash('sha256').update(execFileSync('ffmpeg',[
      '-v','error','-i',path.join(dir,n+'.png'),'-f','rawvideo','-pix_fmt','rgb24','-'
    ])).digest('hex');
    assert.equal(imageHash(1),imageHash(4));
    assert.equal(imageHash(1),imageHash(8));
    assert.equal(imageHash(1),imageHash(9));
    assert.notEqual(imageHash(1),imageHash(5));
    assert.equal(imageHash(5),imageHash(7));
  });
test('real Blender renders one shared set, moving actors, gaze and matching previz endpoints',
  {skip:!fs.existsSync(blenderBin),timeout:120000},()=>{
    const kept=process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT;
    if(kept)fs.mkdirSync(kept,{recursive:true});
    const dir=fs.mkdtempSync(kept?path.join(kept,'run-'):path.join(os.tmpdir(),'sf-location-render-'));
    try{
      const m=structuredClone(spec);
      m.objects=m.objects.filter(o=>['floor','door','door-handle','desk-top','toolbox'].includes(o.id));
      m.objects.push({id:'gaze-wall',label:'Gaze occluder',kind:'box',position:[0,0,1],size:[.1,.5,2],color:'#aaaaaa'});
      m.states.open.objects['gaze-wall']={visible:false};
      m.states.day.objects.toolbox={position:[-4,1.15,1.12]};
      m.states.open.objects.toolbox={position:[4,1.15,1.12]};
      m.cameras={wide:{position:[3,-5,3],target:[0,.5,.9],lensMm:35,width:480,height:270,end:{position:[2.5,-4.5,2.8],target:[.2,.5,.9]}}};
      const built=L.build({spec:m,root:path.join(dir,'sets')}),boardDir=path.join(dir,'storyboard');fs.mkdirSync(boardDir);
      const win={FORMAT:'youtube-long-16x9',PRODUCTION:{previz:{renderer:'blender'}},SCENES:[{id:'s0001',visual:{video:{engine:'host'},camera:{movement:'dolly in'}}}]};
      const actors=blocking();actors.actors[0].end.holds=[];
      actors.actors[1].start.gazeTarget='toolbox';
      L.bind(win,0,boardDir,{manifest:built.manifest,stateId:'day',endStateId:'open',cameraId:'wide',blocking:actors,continuityGroup:'conversation'});
      const sourceHash=L.fileHash(path.join(path.dirname(built.manifest),'source.blend'));
      const stills=L.render(win,0,boardDir);
      for(const f of Object.values(stills.frames))assert.ok(fs.statSync(path.join(boardDir,f.path)).size>1000);
      const shotFrame=L.shotFrame(win,0,boardDir,{manifest:path.relative(boardDir,built.manifest),cast:['A','B'],size:'mfs',angle:'eye',width:480,height:270});
      const shotSpatial=JSON.parse(fs.readFileSync(path.join(boardDir,path.dirname(shotFrame.start.path),'spatial.json'),'utf8'));
      assert.deepEqual(shotSpatial.views.end.camera.position,m.cameras.wide.end.position);
      assert.deepEqual(shotSpatial.views.end.camera.target,m.cameras.wide.end.target);
      assert.notDeepEqual(shotSpatial.views.start.camera.position,shotSpatial.views.end.camera.position);
      const spatial=L.references(win,0,boardDir);
      assert.equal(spatial.spatialPaths.length,6);
      assert.equal(spatial.spatial.fingerprint,stills.fingerprint);
      assert.equal(spatial.spatial.views.start.actors.length,2);
      assert.equal(spatial.spatial.views.start.actors[0].cameraSamples.length,5);
      assert.equal(spatial.spatial.views.end.stateId,'open');
      assert.equal(spatial.spatial.views.start.actors[0].gaze.target,'B');
      assert.equal(spatial.spatial.views.start.actors[0].gaze.blockedBy,'gaze-wall');
      assert.equal(spatial.spatial.views.end.actors[0].gaze.blockedBy,null);
      assert.ok(spatial.spatial.views.start.actorDistances[0].floorOriginDistanceMetres>0);
      const record=L.previz(win,0,boardDir,{seconds:2,fps:24});
      assert.deepEqual(L.references(win,0,boardDir).spatial,spatial.spatial);
      assert.equal(record.firstFrame,win.SCENES[0].visual.location.frames.start.path);
      assert.equal(record.locationBinding.fingerprint,win.SCENES[0].visual.location.fingerprint);
      assert.equal(L.fileHash(path.join(path.dirname(built.manifest),'source.blend')),sourceHash);
      assert.equal(L.references(win,0,boardDir).paths[0],path.join(boardDir,record.firstFrame));
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',path.join(boardDir,record.clip)],{encoding:'utf8'}));
      assert.equal(probe.streams.length,1);assert.equal(probe.streams[0].codec_name,'h264');
      assert.equal(Number(probe.streams[0].nb_read_frames),48);assert.equal(Number(probe.streams[0].duration),2);
      assert.equal(probe.streams[0].width,480);assert.equal(probe.streams[0].height,270);
      const py="import bpy,json; from mathutils import Vector; rows=[]\nfor f in [1,13,48]:\n bpy.context.scene.frame_set(f); a=bpy.data.objects['actor-A']; h=bpy.data.objects['head-A']; b=bpy.data.objects['head-B']; prop=bpy.data.objects['toolbox']; direction=(b.matrix_world.translation-h.matrix_world.translation).normalized(); forward=h.matrix_world.to_quaternion()@Vector((0,-1,0)); prop_direction=(prop.matrix_world.translation-b.matrix_world.translation).normalized(); prop_forward=b.matrix_world.to_quaternion()@Vector((0,-1,0)); rows.append({'position':list(a.location),'yaw':a.rotation_euler.z,'gaze':forward.dot(direction),'propGaze':prop_forward.dot(prop_direction),'propX':prop.location.x,'door':bpy.data.objects['door'].hide_render})\nprint('SPATIAL_RESULT:'+json.dumps(rows))";
      const result=execFileSync(blenderBin,['--background',path.join(boardDir,record.blend),'--python-expr',py],{encoding:'utf8',timeout:30000});
      const rows=JSON.parse(result.match(/SPATIAL_RESULT:(.+)/)[1]);
      assert.equal(rows[0].position[0],-1);assert.equal(rows[2].position[0],-.5);
      assert.ok(rows.every(row=>row.gaze>.99));assert.ok(rows.every(row=>row.propGaze>.9999));
      assert.ok(Math.abs(rows[1].propX-(-4+8*12/47))<1e-5);
      assert.equal(rows[0].door,false);assert.equal(rows[2].door,true);
      L.saveBoard(path.join(boardDir,'scenes.js'),win);
      if(kept)console.log('Spatial render evidence: '+boardDir);
    }finally{if(!kept)fs.rmSync(dir,{recursive:true,force:true});}
  });

// Where a world point lands in a shotCamera frame: [-1, 1] on both axes is inside, +y is up.
function project(camera,point){
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>v.map(x=>x/Math.hypot(...v)),forward=norm(sub(camera.target,camera.position)),right=norm(cross(forward,[0,0,1])),up=cross(right,forward),v=sub(point,camera.position);
  const tanH=18/camera.lensMm,tanV=tanH*camera.height/camera.width;
  return [dot(v,right)/dot(v,forward)/tanH,dot(v,up)/dot(v,forward)/tanV];
}
const mina=(extra={})=>({id:'mina',height:1.7,color:'#d0342c',position:[0,0,0],rotationZDeg:0,...extra});
const frameOf=(size,angle='eye',actors=[mina()],cast=['mina'],width=960,height=540)=>L.shotCamera(spec,{stateId:'day',actors,cast,size,angle,width,height});
test('a one-person view keeps the rest of the shot cast in frame, seen from the view subject\'s bearing',()=>{
  // Mina faces Jun across a table; the view names Mina, the cast names both (visual.character lists who the shot shows).
  const actors=[mina({position:[0,0,0],rotationZDeg:90}),mina({id:'jun',color:'#2c7bd0',position:[1.4,0,0],rotationZDeg:-90})];
  const view={mode:'three-quarter-left',subject:'Mina',subjectId:'mina',subjectType:'person',crop:'Waist up.',reason:'Her answer.'};
  const both=L.shotCamera(spec,{stateId:'day',actors,cast:['mina','jun'],size:'ms',angle:'eye',width:960,height:540,view}).camera;
  for(const a of actors){const [x,y]=project(both,[a.position[0],a.position[1],1.5]);assert.ok(Math.abs(x)<1&&Math.abs(y)<1,a.id+' at '+x+','+y);}
  const solo=L.shotCamera(spec,{stateId:'day',actors,cast:['mina'],size:'ms',angle:'eye',width:960,height:540,view}).camera;
  assert.ok(Math.abs(project(solo,[1.4,0,1.5])[0])>1,'with Mina alone in the cast Jun stays out');
});
test('a shown person standing near the lens keeps their whole head in frame',()=>{
  // Jun faces Mina from 2.65 m; the view stands in front of Mina, so Jun is near the lens and would be cut by the edge.
  const actors=[mina({position:[.4,-1.1,0],rotationZDeg:180}),mina({id:'jun',color:'#2c7bd0',position:[.6,1.55,0],rotationZDeg:0})];
  const view={mode:'three-quarter-left',subject:'Mina',subjectId:'mina',subjectType:'person',crop:'Waist up.',reason:'Her bow.'};
  const shot=L.shotCamera(spec,{stateId:'day',actors,cast:['mina','jun'],size:'ms',angle:'eye',width:960,height:540,view});
  for(const a of actors){
    const c=shot.camera,centre=[a.position[0],a.position[1],.91*a.height],[x]=project(c,centre);
    const z=Math.hypot(...centre.map((v,i)=>v-c.position[i])),half=.09*a.height/z/(18/c.lensMm);
    assert.ok(Math.abs(x)+half<=.95,`${a.id} head reaches ${(Math.abs(x)+half).toFixed(2)} of the half-frame at ${c.lensMm} mm`);
  }
  assert.ok(shot.warnings.some(w=>/keep every shown head in frame/.test(w)));
});
test('the set camera states each shown person\'s side, depth and body turn in words',()=>{
  // Looking north from the south: Mina left and near, facing the lens; Jun right and far, facing east (+90°, screen-right).
  const camera={position:[0,-4,1.6],target:[0,0,1.2],lensMm:35,width:1280,height:720};
  const actors=[mina({position:[-.8,-1.5,0],rotationZDeg:0}),mina({id:'jun',position:[.9,1,0],rotationZDeg:90})];
  const words=L.screenPlacement(camera,actors,['mina','jun']);
  assert.match(words,/mina is at the left edge[^;]*facing the camera[^;]*nearest the camera; jun is right of centre[^;]*in profile, facing screen-right[^;]*farthest/);
  assert.equal(L.screenPlacement(camera,actors,[]),'');
  // Someone who enters: outside the opening frame, inside the closing one once they have walked in. A staged shot
  // reads both, so its own call may show them though its start picture does not.
  const walks=at=>L.screenPeople(camera,[mina({position:[at,0,0],rotationZDeg:0})],['mina'])[0];
  assert.deepEqual([walks(6).outside,walks(.5).outside],[true,false]);
});
test('background direction controls the world camera and rejects an opposing subject view',()=>{
  const m=structuredClone(spec);
  m.cameras.front={position:[0,-6,2],target:[0,0,1],lensMm:35,width:960,height:540};
  const args={stateId:'day',actors:[mina({rotationZDeg:180})],cast:['mina'],size:'ms',angle:'eye',width:960,height:540};
  const front=L.shotCamera(m,{...args,backgroundView:'front'}).camera;
  const back=L.shotCamera(m,{...args,backgroundView:'back'}).camera;
  assert.ok(front.position[1]<front.target[1]);
  assert.ok(back.position[1]>back.target[1]);
  assert.deepEqual(front.target,back.target);
  const view={subject:'Mina',reason:'Reaction',crop:'Her upper body',mode:'front'};
  assert.throws(()=>L.shotCamera(m,{...args,backgroundView:'front',view}),/background_view_conflict/);
  assert.doesNotThrow(()=>L.shotCamera(m,{...args,backgroundView:'back',view}));
  const viewer=mina({id:'jun',position:[0,2,0],rotationZDeg:0});
  assert.throws(()=>L.shotCamera(m,{...args,actors:[mina(),viewer],backgroundView:'front',view:{...view,mode:'pov',subjectId:'mina',viewerId:'jun'}}),/background_view_conflict/);
  m.cameras.front.position=[0,0,6];
  assert.throws(()=>L.shotCamera(m,{...args,backgroundView:'front'}),/background_camera_required/);
});

test('over-the-shoulder camera heights change pitch without switching screen sides',()=>{
  const observer=mina({position:[-1,0,0],rotationZDeg:90});
  const far=mina({id:'jun',position:[1,0,.2],height:1.55,rotationZDeg:-90});
  const view={mode:'ots',viewerId:'mina',subjectId:'jun',subject:'Jun',reason:'Show the reply',crop:'Jun waist-up'};
  const args={stateId:'day', actors:[observer,far], cast:['jun'], size:'ms', width:960, height:540, view};
  const [lowResult,eyeResult,highResult]=['low','eye','high'].map(angle=>L.shotCamera(spec,{...args,angle}));
  const [low,eye,high]=[lowResult.camera,eyeResult.camera,highResult.camera];
  assert.ok(low.position[2]<eye.position[2]&&eye.position[2]<high.position[2]);
  assert.ok(low.position[2]<low.target[2]&&high.position[2]>high.target[2]);
  for(const camera of [low,high]){
    assert.equal(camera.position[1],eye.position[1]);
    assert.ok(camera.position[0]<observer.position[0]);
    assert.deepEqual(camera.target,eye.target);
    assert.ok(Math.abs(project(camera,[...far.position.slice(0,2),far.position[2]+far.height*.93])[1])<1);
  }
  const shoulder=[observer.position[0],-observer.height*.2,observer.height*.76];
  assert.ok(project(low,shoulder).slice(0,2).every(coordinate=>Math.abs(coordinate)<1));
  assert.match(highResult.warnings.join(' '),/foreground shoulder out of frame/);
  const openSet={...spec,objects:spec.objects.filter(object=>object.role==='floor')};
  const rotated={...observer,rotationZDeg:30};
  const portrait=L.shotCamera(openSet,{...args,actors:[rotated,{...far,position:[1,0,0]}],angle:'high',width:540,height:960});
  const rotatedShoulder=[rotated.position[0]-Math.cos(Math.PI/6)*rotated.height*.2,-Math.sin(Math.PI/6)*rotated.height*.2,rotated.height*.76];
  assert.deepEqual(portrait.warnings,[]);
  assert.ok(project(portrait.camera,rotatedShoulder).every(coordinate=>Math.abs(coordinate)<1));
  assert.match(L.shotCamera(spec,{...args,angle:'overhead'}).warnings.join(' '),/overhead.*shoulder/);
});
test('authored views retain their bearing, target body details and never substitute a face for a missing target',()=>{
  const m=structuredClone(spec);m.objects=m.objects.filter(o=>o.role!=='wall');
  const view={subject:'Mina deciding',crop:'Face and shoulder tops',reason:'Read the hesitation',mode:'profile-right',subjectId:'mina'};
  const args={stateId:'day',actors:[mina()],cast:['mina'],size:'cu',angle:'eye',width:960,height:540,side:{position:[0,-5,1.6],target:[0,0,1.5]},view};
  const profile=L.shotCamera(m,args).camera;
  assert.throws(()=>L.shotCamera(m,{...args,view:{...view,crop:'Full body, head to toe'}}),/shot_framing_conflict/);
  assert.throws(()=>L.shotCamera(m,{...args,view:{...view,subjectType:'detail',crop:'Only the hand'}}),/shot_view_target_required/);
  assert.ok(profile.position[0]<0&&Math.abs(profile.position[1])<.001);
  const three=L.shotCamera(m,{...args,view:{...view,mode:'three-quarter-left'}}).camera;
  assert.ok(three.position[0]>0&&three.position[1]<0);
  assert.ok(Math.abs(three.position[0]/three.position[1]+1)<.005);
  const side=L.shotCamera(m,{...args,view:undefined,side:{position:[5,0,1.6],target:[0,0,1.5]}}).camera;
  assert.ok(side.position[0]>0&&Math.abs(side.position[1])<.001,'an authored legacy side camera is not reset to the front');
  const point=[.3,-.1,.9],detail={...view,subject:'Mina’s right hand',crop:'Only the hand and key fill the frame',target:{point,span:.25}};
  for(const size of ['insert','ecu']){
    const c=L.shotCamera(m,{...args,size,view:detail}).camera;
    assert.deepEqual(c.target,point);
    assert.equal(c.position[2],.9);
    assert.ok(Math.abs(project(c,point)[1])<.001);
    assert.ok(Math.abs(project(c,[0,0,1.58])[1])>1,'face is outside the hand crop');
    assert.throws(()=>L.shotCamera(m,{...args,size}),/shot_view_target_required/);
  }
  assert.throws(()=>L.shotCamera(m,{...args,view:{...view,subjectId:'missing'}}),/shot_view_subject_missing/);
  const obj=m.objects.find(o=>o.id==='toolbox');
  assert.deepEqual(L.shotCamera(m,{...args,size:'insert',view:{...view,subjectId:'toolbox'}}).camera.target,obj.position);
  const observer=mina({id:'jun',position:[0,-2,0],gazeTarget:'mina'});
  const pov=L.shotCamera(m,{...args,actors:[mina(),observer],view:{...view,mode:'pov',viewerId:'jun'}}).camera;
  assert.ok(Math.abs(pov.position[1]+2)<.35&&Math.abs(pov.position[2]-1.581)<.01);
  assert.throws(()=>L.shotCamera(m,{...args,view:{...view,mode:'ots',viewerId:'jun'}}),/shot_view_observer_missing/);
  // A pov of the place itself: nobody is on screen and no id stands for what is seen, so the lens looks where the observer faces.
  const room=L.shotCamera(m,{...args,actors:[mina({id:'jun',position:[0,-2,0]})],cast:[],size:'ls',view:{subject:'the empty room',reason:'r',crop:'the whole room',mode:'pov',viewerId:'jun'}}).camera;
  assert.ok(Math.abs(room.position[2]-1.581)<.01&&room.target[1]<room.position[1]);
});
test('shot sizes frame the blocked person by their crop lines',()=>{
  const at=(size,z)=>project(frameOf(size).camera,[0,0,z])[1];
  const fs_=frameOf('fs').camera,ms=frameOf('ms').camera,cu=frameOf('cu').camera;
  assert.ok(at('fs',1.7)<1&&at('fs',1.7)>.7&&at('fs',0)>-1&&at('fs',0)<-.7,'full shot: crown and feet both in, near the edges');
  assert.ok(at('ms',1.7)<1&&at('ms',.95)>-1.05&&at('ms',.95)<-.8&&at('ms',.4)<-1,'medium shot: waist at the bottom edge, knees out');
  assert.ok(at('cu',1.58)<1&&at('cu',1.58)>-1&&at('cu',1.2)<-1,'close-up: eyes in, chest out');
  assert.ok(at('ecu',1.58)>-1&&at('ecu',1.58)<1&&at('ecu',1.45)<-1,'extreme close-up: the eyes alone');
  assert.ok(fs_.lensMm<ms.lensMm&&ms.lensMm<cu.lensMm);
  // The camera stands in front of her: zero rotation faces -Y, +90 faces +X.
  assert.ok(fs_.position[1]<-1);
  assert.ok(frameOf('ms','eye',[mina({rotationZDeg:90})]).camera.position[0]>1);
  assert.ok(frameOf('back').camera.position[1]>1,'back: from behind');
  // A vertical frame keeps the crop lines.
  const tall=frameOf('fs','eye',[mina()],['mina'],540,960).camera;
  assert.ok(project(tall,[0,0,1.7])[1]<1&&project(tall,[0,0,0])[1]>-1);
});
test('angles set the camera height, pitch and roll; new presets keep subjects framed',()=>{
  const eye=frameOf('ms').camera,shoulder=frameOf('ms','shoulder').camera,hip=frameOf('ms','hip').camera,knee=frameOf('ms','knee').camera;
  const high=frameOf('ms','high').camera,bird=frameOf('ms','bird').camera,low=frameOf('ms','low').camera,worm=frameOf('ms','worm').camera;
  const ground=frameOf('ms','ground').camera,top=frameOf('ms','overhead').camera,dutch=frameOf('ms','dutch');
  assert.ok(Math.abs(eye.position[2]-1.581)<.01);
  assert.ok(eye.position[2]>shoulder.position[2]&&shoulder.position[2]>hip.position[2]&&hip.position[2]>knee.position[2]&&knee.position[2]>ground.position[2]);
  assert.ok(high.position[2]>eye.position[2]+.5&&high.target[2]<high.position[2]);
  assert.ok(bird.position[2]>high.position[2]);
  assert.ok(low.position[2]<low.target[2]);
  assert.ok(worm.position[2]<=low.position[2]&&worm.position[2]>=.15);
  assert.equal(ground.position[2],.15);
  assert.ok(Math.hypot(top.position[0]-top.target[0],top.position[1]-top.target[1])<.01&&top.position[2]>top.target[2]+.5);
  for(const camera of [shoulder,hip,knee,high,bird,low,worm,ground])assert.ok(Math.abs(project(camera,[0,0,1.6])[1])<1,'the face stays in frame');
  assert.equal(dutch.camera.rollDeg,15);
  assert.ok(!dutch.warnings.some(w=>/no camera roll/.test(w)));
  const lowDutch=L.shotCamera(spec,{stateId:'day',actors:[mina()],cast:['mina'],size:'ms',angle:'low',rollDeg:-12,width:960,height:540}).camera;
  assert.ok(lowDutch.position[2]<lowDutch.target[2]);
  assert.equal(lowDutch.rollDeg,-12);

  // P0-2 matrix: every shotCamera angle across sizes and aspects passes sheet-previz checkCamera.
  const previz=require('../../skills/storyboard/references/sheet-previz.js');
  const openSet={...spec,objects:spec.objects.filter(o=>o.role!=='wall')};
  for(const [w,h] of [[960,540],[540,960]]){
    for(const size of ['els','ls','fs','ms','mcu','cu']){
      for(const angle of ['eye','shoulder','hip','knee','ground','low','worm','high','bird','overhead','dutch']){
        const cam=L.shotCamera(openSet,{stateId:'day',actors:[mina()],cast:['mina'],size,angle,width:w,height:h}).camera;
        const issues=new Set();
        previz.checkCamera(undefined,{shot:{size,angle},visual:{camera:{movement:'static'}}},[{at:0,...cam}],issues);
        assert.deepEqual([...issues],[],`${w}x${h} ${size} ${angle}`);
      }
    }
  }

  // P1-2: rolled framing widens distance/lens so actors stay in frame on both 9:16 single and 16:9 two-shot.
  const wp=require('../../skills/storyboard/references/world-projection.js');
  for(const rollDeg of [25,35]){
    const c=L.shotCamera(openSet,{stateId:'day',actors:[mina()],cast:['mina'],size:'fs',angle:'eye',rollDeg,width:540,height:960}).camera;
    for(const z of [0.05,1.65]){
      const p=wp.project(c,[0,0,z],540/960);
      assert.ok(p&&p.xy[0]>=-0.02&&p.xy[0]<=1.02&&p.xy[1]>=-0.02&&p.xy[1]<=1.02,`9:16 fs roll=${rollDeg} z=${z} xy=${p?.xy}`);
    }
  }
  const pair=[mina({id:'a',position:[-0.6,0,0]}),mina({id:'b',position:[0.6,0,0]})];
  const c2=L.shotCamera(openSet,{stateId:'day',actors:pair,cast:['a','b'],size:'fs',angle:'eye',rollDeg:15,width:960,height:540}).camera;
  for(const x of [-0.6,0.6]){
    const p=wp.project(c2,[x,0,1.65],960/540);
    assert.ok(p&&p.xy[0]>=-0.02&&p.xy[0]<=1.02&&p.xy[1]>=-0.02&&p.xy[1]<=1.02,`16:9 2-shot roll=15 x=${x} xy=${p?.xy}`);
  }
});
test('follow and side-tracking use the same opening viewpoint in the source prompt and set camera',()=>{
  const prompts=require('../../skills/storyboard/references/assemble-bg-prompt.js');
  const cameraFor=movement=>{
    const scene={shot:{size:'ms',angle:'eye'},visual:{camera:{movement}}};
    return {camera:L.shotCamera(spec,{stateId:'day',actors:[mina()],cast:['mina'],size:'ms',angle:'eye',width:960,height:540,viewpoint:L.shotViewpoint(scene)}).camera,
      prompt:prompts.assemble(prompts.frameOptions(scene)).prompt};
  };
  const follow=cameraFor('tracking from behind');
  assert.ok(follow.camera.position[1]>1);
  assert.match(follow.prompt,/subject from behind/);
  const side=cameraFor('truck parallel to the subject');
  assert.ok(Math.abs(side.camera.position[0])>1&&Math.abs(side.camera.position[1])<.01);
  assert.match(side.prompt,/subject from the side/);
  assert.equal(L.shotViewpoint({shot:{techniques:[{id:'camera.follow'}]}}),'rear');
  assert.equal(L.shotViewpoint({visual:{camera:{movement:'truck parallel to the subject',rear:true}}}),'rear');
});
test('two people keep the reference camera side; over the shoulder and pov stand at the named person',()=>{
  const a=mina({position:[-1,0,0],rotationZDeg:90,gazeTarget:'jun'}),b={id:'jun',height:1.8,color:'#346cbe',position:[1,0,0],rotationZDeg:-90,gazeTarget:'mina'};
  // Facing each other along X: square to their line on the side the wide camera (y -5.8) stands.
  const two=frameOf('mfs','eye',[a,b],['mina','jun']).camera;
  assert.ok(two.position[1]<0&&Math.abs(two.position[0])<.01);
  for(const p of [[-1,0,1.6],[1,0,1.7]])assert.ok(Math.abs(project(two,p)[0])<1,'both in frame');
  const ots=frameOf('ots','over',[a,b],['mina','jun']).camera;
  assert.ok(ots.position[0]>1.3&&Math.abs(project(ots,[-1,0,1.58])[0])<.5,'behind jun, onto mina');
  // A single of mina while jun stands in front of her: the camera swings round her until he is out of the line to her face.
  const single=frameOf('fs','eye',[a,b],['mina']);
  assert.ok(single.warnings.some(w=>/turned \d+° round the subject so jun/.test(w)));
  const p=single.camera.position,t=Math.max(0,Math.min(1,((1-p[0])*(-1-p[0])+(0-p[1])*(0-p[1]))/((-1-p[0])**2+p[1]**2)));
  assert.ok(Math.hypot(p[0]+(-1-p[0])*t-1,p[1]-p[1]*t)>.3,'jun is off the line to her face');
  const pov=frameOf('pov','eye',[a,b],['jun']).camera;
  assert.ok(Math.abs(pov.position[0]+1)<.35&&Math.abs(pov.position[2]-1.58)<.05&&pov.target[0]===1,'from mina\'s eyes onto jun');
});
test('nobody blocked frames the set from the first camera\'s side and says the prompt places the cast',()=>{
  const {camera,warnings}=frameOf('ls','eye',[],['mina']);
  assert.ok(warnings.some(w=>/mina is not blocked/.test(w)));
  assert.ok(camera.position[1]<camera.target[1],'on the wide camera\'s side');
  assert.ok(camera.position[1]<-2.5,'the open south side lets the camera stand back');
  // A wall behind the camera's place brings it in short of the wall and widens the lens to keep the framing.
  const walled=frameOf('fs','eye',[mina({position:[-1,-1.5,0],rotationZDeg:-90})]);
  assert.ok(walled.camera.position[0]>-2.92&&walled.camera.lensMm<28&&walled.warnings.some(w=>/walls hold the camera/.test(w)));
  assert.ok(Math.abs(walled.camera.position[2]-1.581)<.01,'at the same eye height');
  assert.ok(project(walled.camera,[-1,-1.5,1.7])[1]<1&&project(walled.camera,[-1,-1.5,0])[1]>-1,'still head to toe');
});
test('shotFrame renders the set once per camera and reuses the render',t=>{
  t.mock.method(L,'requireStoryboardPreviz',()=>{}); // Exercise the standalone set guide and image comparison.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-shot-frame-'));
  const blender=process.env.BLENDER;
  try{
    // A stand-in Blender writes one PNG per camera and counts its runs.
    const fake=path.join(dir,'blender');
    fs.writeFileSync(fake,`#!/usr/bin/env node\nconst fs=require('fs'),path=require('path');const job=JSON.parse(fs.readFileSync(process.argv.at(-1),'utf8'));\nfs.appendFileSync(${JSON.stringify(path.join(dir,'runs'))},'x');for(const k of Object.keys(job.cameras))fs.writeFileSync(path.join(job.output,k+'.png'),JSON.stringify(job.cameras[k]));\n`,{mode:0o755});
    process.env.BLENDER=fake;
    const asset=path.join(dir,'set');fs.mkdirSync(asset);const m=structuredClone(spec);m.assets={};
    for(const [k,n] of [['blend','source.blend'],['glb','preview.glb']]){fs.writeFileSync(path.join(asset,n),k);m.assets[k]={path:n,sha256:L.fileHash(path.join(asset,n))};}
    fs.writeFileSync(path.join(asset,'location.json'),JSON.stringify(m));
    const board=path.join(dir,'storyboard');fs.mkdirSync(board);
    // Blender renders when it is the saved previz renderer; the three.js default has its own case below.
    const win={FORMAT:'youtube-long-16x9',PRODUCTION:{previz:{renderer:'blender'}},SCENES:[{id:'s0001',shot:{size:'cu'}}]};
    const ask=()=>L.shotFrame(win,0,board,{manifest:'../set/location.json',cast:['mina'],size:'cu',angle:'eye',width:1536,height:864});
    const first=ask();
    assert.match(first.start.path,/^locations\/s0001-frame-[0-9a-f]{16}\/start\.png$/);
    assert.deepEqual([first.camera.width,first.camera.height],[1280,720]);   // the image and set camera share the delivery aspect
    assert.ok(first.warnings.some(w=>/not blocked/.test(w))&&first.warnings.some(w=>/first state/.test(w)));
    ask();
    assert.equal(fs.readFileSync(path.join(dir,'runs'),'utf8'),'x');
    win.SCENES[0].visual={camera:{backgroundView:'back'}};
    const reverse=ask();
    assert.notEqual(reverse.fingerprint,first.fingerprint);
    const direction=c=>c.position.map((v,i)=>v-c.target[i]);
    assert.ok(direction(first.camera).slice(0,2).reduce((sum,v,i)=>sum+v*direction(reverse.camera)[i],0)<0);
    ask();assert.equal(fs.readFileSync(path.join(dir,'runs'),'utf8'),'xx');
    win.SCENES[0].visual.camera.backgroundView='front';
    assert.equal(ask().fingerprint,first.fingerprint);
    // A numeric landing changes both the render and the cache; fixed shots retain the opening camera.
    L.bind(win,0,board,{manifest:path.join(asset,'location.json'),stateId:'day',cameraId:'wide'});
    win.SCENES[0].shot.render={mode:'generated_video'};
    win.SCENES[0].shot.location.camera={...m.cameras.wide,end:{position:[1,-2,2],target:[0,0,1],lensMm:70}};
    win.SCENES[0].visual={character:[],frames:{mode:'first_last',start:'opening.png'},camera:{movement:'dolly in',end:'a close-up at the desk'}};
    const landed=ask();
    assert.deepEqual(landed.endCamera.position,[1,-2,2]);
    assert.equal(landed.endCamera.lensMm,70);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(board,landed.end.path),'utf8')),landed.endCamera);
    const cached=fs.readFileSync(path.join(dir,'runs'),'utf8');
    ask();assert.equal(fs.readFileSync(path.join(dir,'runs'),'utf8'),cached);
    setupProject(dir);
    fs.writeFileSync(path.join(board,'opening.png'),png);
    const request=()=>{
      fs.writeFileSync(path.join(board,'scenes.js'),`window.SCENES=${JSON.stringify(win.SCENES)};window.FORMAT="youtube-long-16x9";window.PRODUCTION=${JSON.stringify(win.PRODUCTION)};window.SB_DOC=${JSON.stringify({locations:[{id:'set',manifest:'../set/location.json'}]})};`);
      offline(board);
      return shotImageRequest({path:board,id:'s0001',frame:'end',location:undefined,prompt:'Mina waits.'});
    };
    win.SCENES[0].visual.locationId='set';
    const ending=request();
    assert.match(ending.prompt,/Use Image 2's closing camera/);
    assert.doesNotMatch(ending.prompt,/keep Image 1's camera/);
    assert.equal(ending.refs.find(r=>r.role==='composition').path,landed.end.path);
    win.SCENES[0].shot.location.camera.end.position=[2,-3,2];
    assert.notEqual(ask().fingerprint,landed.fingerprint);
    delete win.SCENES[0].shot.location.camera.end;
    const textual=ask();
    assert.equal(textual.endCamera,null);
    assert.ok(textual.warnings.some(w=>/no numeric camera endpoint/.test(w)));
    const textEnding=request();
    assert.equal(textEnding.refs.some(r=>r.role==='composition'),false);
    assert.doesNotMatch(textEnding.prompt,/Keep exactly the supplied location composition|keep Image 1's camera/);
    win.SCENES[0].visual.camera.movement='static';
    const held=ask();assert.deepEqual(held.endCamera,held.camera);
    fs.writeFileSync(fake,'#!/bin/sh\nexit 3\n',{mode:0o755});
    assert.throws(()=>L.shotFrame(win,0,board,{manifest:'../set/location.json',cast:['mina'],size:'fs',angle:'eye',width:1536,height:1024}),/location_render_failed/);
  }finally{if(blender===undefined)delete process.env.BLENDER;else process.env.BLENDER=blender;fs.rmSync(dir,{recursive:true,force:true});}
});

const chrome=[process.env.CHROME,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));
test('without Blender a set builds, frames the shot with a three.js guide, sends the real place second and checks the picture against the guide',
  {skip:!chrome,timeout:120000},t=>{
  t.mock.method(L,'requireStoryboardPreviz',()=>{}); // Exercise the standalone set guide and image comparison.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-guide-set-'));
  try{
    const built=L.build({spec:structuredClone(spec),root:path.join(dir,'sets'),renderer:'threejs'}),m=L.load(built.manifest);
    assert.equal(built.renderer,'threejs');assert.equal(m.assets.blend,undefined);
    assert.ok(fs.statSync(path.join(path.dirname(built.manifest),'preview.glb')).size>1000);
    setupProject(dir);
    const board=path.join(dir,'storyboard');fs.mkdirSync(board);
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=s=1280x720','-frames:v','1',path.join(board,'front.png')]);
    const win={FORMAT:'youtube-long-16x9',SCENES:[{id:'s0001',type:'points',scene:1,summary:'Mina waits in the workshop.',shot:{size:'ws',angle:'eye',render:{mode:'generated_video'}},visual:{character:[],locationId:'workshop',frames:{mode:'first_frame'}}}]};
    const plan=win.SCENES[0].shot;
    plan.feel='Unease';
    plan.info='Mina is alone in the workshop.';
    plan.directedFor=plan.intentKey=intentKey(win.SCENES[0]);
    L.bind(win,0,board,{manifest:built.manifest,stateId:'day',cameraId:Object.keys(m.cameras)[0],blocking:{actors:[{id:'mina',height:1.6,color:'#d0342c',start:{position:[0.4,-0.9,0],rotationZDeg:0}}]}});
    assert.throws(()=>L.render(win,0,board),/location_blender_required/);
    offline(board);
    const sb={locations:[{id:'workshop',manifest:path.relative(board,built.manifest),panels:{front:'front.png'}}]};
    const structure={version:STRUCTURE_VERSION,scenes:[{no:1,place:'Workshop',locationId:'workshop',time:'Noon',event:'Mina waits',summary:'Mina waits alone in the workshop.',charge:{open:'-',close:'+'},turn:'She hears the door'}],sequences:[{id:'q1',title:'Wait',purpose:'Set the room',scenes:[1]}]};
    const save=()=>fs.writeFileSync(path.join(board,'scenes.js'),`window.STRUCTURE=${JSON.stringify(structure)};window.SCENES=${JSON.stringify(win.SCENES)};window.FORMAT="youtube-long-16x9";window.SB_DOC=${JSON.stringify(sb)};`);
    save();
    const ask=()=>shotImageRequest({path:board,id:'s0001',frame:'start',prompt:'Mina stands in the empty workshop at noon.'});
    const request=ask(),[guide,place]=request.refs;
    assert.equal(guide.role,'composition');assert.match(guide.purpose,/composition guide/);
    assert.deepEqual([place.role,place.path],['background','front.png']);   // the real place rides as Image 2
    assert.match(request.prompt,/Image 1 is a layout guide, not a look/);
    assert.deepEqual([request.locationFrame.renderer,request.locationFrame.people],['threejs',[{id:'mina',color:'#d0342c'}]]);
    for(const f of [request.locationFrame.start.path,request.locationFrame.masks.start])assert.ok(fs.existsSync(path.join(board,f)));
    assert.ok(request.warnings.some(w=>w.code==='location_panel_misaligned'));   // a test card is not the set seen from the sheet camera
    // The guide itself keeps its layout; a test card does not, and the check warns without refusing.
    fs.copyFileSync(path.join(board,request.locationFrame.start.path),request.file);
    const kept=recordShotImage({path:board,id:'s0001',frame:'start'},request);
    const check=readScenes(path.join(board,'scenes.js')).SCENES[0].visual.locationFrame.check;
    assert.ok(check.score>.8,JSON.stringify(check));
    assert.ok(fs.existsSync(path.join(board,check.overlay)));
    assert.ok(!kept.findings.some(f=>f.code==='composition_off_guide'));
    const again=ask();fs.copyFileSync(path.join(board,'front.png'),again.file);
    const off=recordShotImage({path:board,id:'s0001',frame:'start'},again);
    assert.ok(off.findings.some(f=>f.code==='composition_off_guide'));
    const match=L.panelMatch(readScenes(path.join(board,'scenes.js')),board,'workshop');
    assert.deepEqual([match.views.front.status,match.views.back.status],['misaligned','panel_missing']);
    assert.ok(fs.existsSync(path.join(board,match.views.back.guide))&&match.next.length===2);
    // An extreme close-up on Mina leaves Jun, also in the shot's cast, outside the guide camera: reported, not refused.
    L.bind(win,0,board,{manifest:built.manifest,stateId:'day',cameraId:Object.keys(m.cameras)[0],blocking:{actors:[
      {id:'mina',height:1.6,color:'#d0342c',start:{position:[0.4,-0.9,0],rotationZDeg:0}},{id:'jun',height:1.7,color:'#2c7bd0',start:{position:[-1.4,0.6,0],rotationZDeg:0}}]}});
    win.SCENES[0].visual.camera={view:{mode:'front',subject:'Mina\u2019s eyes',subjectId:'mina',subjectType:'detail',crop:'Only her eyes fill the frame.',reason:'Her doubt.',target:{point:[0.4,-0.9,1.5],span:.15}}};
    const close=L.shotFrame(win,0,board,{manifest:path.relative(board,built.manifest),cast:['mina','jun'],size:'ecu',angle:'eye',width:1280,height:720});
    assert.ok(close.warnings.some(w=>/^guide_cast_outside: jun is in the shot's cast/.test(w)),close.warnings.join('\n'));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('shot_image refuses even a single shot without a Blender animatic',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-no-set-'));
  try{
    setupProject(dir);
    const board=path.join(dir,'storyboard');fs.mkdirSync(board);fs.writeFileSync(path.join(board,'front.png'),png);
    const shot=id=>({id,shot:{size:'ws',angle:'eye',render:{mode:'generated_video'}},visual:{character:[],locationId:'cafe',frames:{mode:'first_frame'}}});
    const write=shots=>fs.writeFileSync(path.join(board,'scenes.js'),`window.SCENES=${JSON.stringify(shots)};window.FORMAT="youtube-long-16x9";window.SB_DOC=${JSON.stringify({locations:[{id:'cafe',panels:{front:'front.png'}}]})};`);
    offline(board);
    const codes=()=>shotImageRequest({path:board,id:'s0001',frame:'start',prompt:'The empty cafe.'}).warnings.map(w=>w.code);
    write([shot('s0001')]);assert.throws(codes,/blender_previz_required/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('a measured portrait protects the speaker while an observer, hand insert and horizontal shot keep their crops',()=>{
  const view={mode:'front',subjectType:'person',subjectId:'A',target:{point:[0,0,1.4],span:.8}};
  const s={shot:{size:'mcu'},visual:{camera:{view},character:['A','B'],characterInputs:[{character:'A',visibility:'face_visible'}]}};
  const ctx={s,b:{blocking:blocking(),staging:{actors:[]}},camera:{width:360,height:640}};
  assert.deepEqual(L.portraitFit(ctx).actors,[{id:'A',fullBody:false}]);
  s.visual.characterInputs[0].visibility='hands_only';
  assert.equal(L.portraitFit(ctx),undefined);
  delete s.visual.characterInputs;
  s.visual.guideFrames=[{cameraAnchor:'start',visibleSubjects:['A']}];
  s.shot.size='ms';
  assert.deepEqual(L.portraitFit(ctx).actors,[{id:'A',fullBody:false}]);
  s.visual.locationFrame={headed:['A']};
  s.shot.size='fs';
  assert.deepEqual(L.portraitFit(ctx).actors,[{id:'A',fullBody:true}]);
  delete s.visual.guideFrames;
  delete view.target;
  view.mode='ots';view.viewerId='B';
  s.visual.characterInputs=[{character:'A',visibility:'face_visible'}];
  assert.deepEqual(L.portraitFit(ctx).actors.map(a=>a.id),['A']);
  ctx.camera={width:640,height:360};
  assert.equal(L.portraitFit(ctx),undefined);
});

test('unchanged implicit openings keep their recorded layout and render evidence across a renderer update',()=>{
  const {layoutKey}=require('../../skills/storyboard/references/screen-layout.js');
  const guide={triggers:['opening'],picture:'The door opens.',visibleSubjects:['door']};
  const shot={id:'s0001',scene:1,visual:{guideFrames:[guide]}};
  const ctx={s:shot,b:{staging:{camera:[{}],actors:[],props:[]}},camera:{width:640,height:360},m:{objects:[{id:'door'}]},waypoints:[]};
  // Captured from the same inputs before the renderer measured unanchored opening guides.
  const fingerprint='409d01482de0b734874d428c2ef3716a22c48ae54518f0da89d04a9cc1462400';
  const fresh=L.signature(ctx);
  assert.notEqual(fresh,fingerprint);
  const preview=shot.visual.stagingPreview={fingerprint,renderKey:'r',frames:24,contact:{samples:[]}};
  preview.layoutKey=layoutKey(shot,preview);
  preview.evidenceKey=L.renderEvidence(preview);
  assert.equal(L.signature(ctx),fingerprint);
  guide.framing={subjectId:'door',size:'cu'};
  assert.notEqual(L.signature(ctx),fingerprint);
  delete guide.framing;
  guide.visibleSubjects=['unstaged'];
  assert.throws(()=>L.signature(ctx),/unstaged guide subject/);
  guide.visibleSubjects=['door'];
  preview.middle={path:'replaced.png'};
  assert.equal(L.signature(ctx),fresh);
});

test('a staging signature holds the shot and the state it inherits, never what other shots do with the room',()=>fixture(f=>{
  const {win,boardDir}=f;
  const staging={cue:'The door opens.',landing:'Hold on the doorway.',actors:[],props:[],camera:[{at:0,fromShot:true}]};
  win.STRUCTURE={scenes:[{no:1}]};
  win.SCENES=['s0001','s0002','s0003'].map(id=>({id,type:'points',scene:1,shot:{size:'ws',angle:'high'},visual:{character:[]}}));
  win.SCENES.forEach((_,i)=>L.bind(win,i,boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:['door'],staging}));
  const room={actors:{A:{position:[0,0,0],height:1.7,target:'door'}},landmarks:{door:[1,0,1]},changes:{},cameras:{},focusMarks:{}};
  win.SB_DOC={spatialContinuity:{version:1,places:{[spec.id]:room}}};
  const sign=()=>L.signature(L.context(win,1,boardDir));
  const resigned=edit=>{const before=sign();edit();return sign()!==before;};
  const focus={start:{distanceM:2,ids:['A']}};
  const move=(position,more)=>({actor:'A',kind:'move',phase:'end',position,reason:'She crosses.',...more});
  for (const [expected,name,edit] of [
    [false,'a focus mark on another shot',()=>{room.focusMarks.s0001=focus;}],
    [false,'a camera on another shot',()=>{room.cameras.s0003={position:[0,-3,1]};}],
    [false,'a move in a later shot',()=>{room.changes.s0003=[move([2,0,0])];}],
    [true,'a move in an earlier shot',()=>{room.changes.s0001=[move([1,1,0])];}],
    [false,'the same arrival by another route',()=>{room.changes.s0001=[move([2,2,0],{phase:'start'}),move([1,1,0])];}],
    [true,'a glance held from an earlier shot',()=>{room.changes.s0001.push({actor:'A',kind:'look',phase:'end',target:'desk',reason:'A noise.'});}],
    [true,'an earlier exit',()=>{room.changes.s0001.push({actor:'A',kind:'exit',phase:'end',reason:'She leaves.'});}],
    [true,'the height she returns with after that exit',()=>{room.changes.s0001.at(-2).height=1.9;room.changes.s0001[1].height=1.9;}],
    [true,'its own focus mark',()=>{room.focusMarks.s0002=focus;}],
    [true,'its own camera',()=>{room.cameras.s0002={position:[0,-3,1]};}],
    [true,'its own change',()=>{room.changes.s0002=[{actor:'A',kind:'enter',phase:'start',position:[0,0,0],reason:'She returns.'}];}],
    [true,'a shared landmark',()=>{room.landmarks.door=[1.2,0,1];}],
    [true,'a shared field this version does not know',()=>{room.floor='wet';}],
  ]) assert.equal(resigned(edit),expected,name);
  // An insert can move the first marks. A shot keeps its signature when an earlier one still sets the same state.
  room.changes={s0001:[move([1,1,0],{phase:'start',height:1.7,target:'door'})]};
  const card=win.SCENES[1];
  assert.equal(resigned(()=>{room.actors.A.position=[3,3,0];}),false);
  win.SCENES.unshift({id:'s0010',type:'points',scene:1,shot:{size:'ws',angle:'high'},visual:{character:[]}});
  L.bind(win,0,boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:['door'],staging});
  const signed=()=>L.signature(L.context(win,win.SCENES.indexOf(card),boardDir));
  const kept=signed();
  room.changes.s0010=[move([2,2,0],{phase:'start'})];
  assert.equal(signed(),kept);
  delete room.changes.s0001;
  assert.notEqual(signed(),kept,'the inserted move now reaches this shot');
  win.SCENES.shift();
  // An earlier change that cannot be placed proves nothing about this shot, so the whole room counts again.
  room.changes={s0001:[move([1,1,0],{phase:'middle',guideFrame:4})]};
  assert.equal(resigned(()=>{room.focusMarks.s0003=focus;}),true);
  room.changes={s0001:[move([1,1,0])]};
  const inherited=sign();
  win.SCENES.push(win.SCENES.shift());
  assert.notEqual(L.signature(L.context(win,0,boardDir)),inherited,'the earlier shot now plays last');
}));

test('a preview signed with the whole room stays current until its evidence or its room changes',()=>{
  const {layoutKey}=require('../../skills/storyboard/references/screen-layout.js');
  const guide={cameraAnchor:'start',triggers:['opening'],picture:'The door opens.',visibleSubjects:['door']};
  const shot={id:'s0001',scene:1,visual:{guideFrames:[guide]}};
  const room={version:1,actors:{A:{position:[0,0,0],height:1.7}},landmarks:{door:[1,0,1]},
    changes:{s0002:[{actor:'A',kind:'look',phase:'start',target:'door',reason:'It opens.'}]},focusMarks:{s0002:{start:{distanceM:2,ids:['A']}}}};
  const ctx={s:shot,b:{staging:{camera:[{}],actors:[],props:[]}},camera:{width:640,height:360},m:{objects:[{id:'door'}]},waypoints:[],room,
    incoming:{settled:true,roster:[['A',{position:[0,0,0],height:1.7}]]}};
  // Captured from these inputs before a signature left out other shots' marks.
  const fingerprint='7dd8bc537830d9f302f299aac78ee94303f276460ce41e600a528ccf328fabd5';
  const fresh=L.signature(ctx);
  assert.notEqual(fresh,fingerprint);
  const preview=shot.visual.stagingPreview={fingerprint,renderKey:'r',frames:24,contact:{samples:[]}};
  preview.layoutKey=layoutKey(shot,preview);
  assert.equal(L.signature(ctx),fresh,'no measured evidence yet');
  preview.evidenceKey=L.renderEvidence(preview);
  assert.equal(L.signature(ctx),fingerprint);
  preview.middle={path:'replaced.png'};
  assert.equal(L.signature(ctx),fresh);
  delete preview.middle;
  room.focusMarks.s0002.start.distanceM=3;
  assert.equal(L.signature(ctx),fresh);
  // An older opening guide may name a subject the current measurement refuses.
  Object.assign(guide,{cameraAnchor:undefined,visibleSubjects:['unstaged']});
  preview.fingerprint='a44f';
  assert.throws(()=>L.signature(ctx),/unstaged guide subject/);
  preview.fingerprint='b28b827df647eb31bf24615e364e4b369552cea7b2412aeb51a6d5311e824b59';
  preview.layoutKey=layoutKey(shot,preview);
  assert.equal(L.signature(ctx),preview.fingerprint);
});

test('a v2 shot can reuse its verified board row while a different scene needs restaging',()=>fixture(f=>{
  const {win,boardDir}=f,[card,other]=win.SCENES;
  win.SCENES=[card,other];
  win.STORY={shotVideoVersion:2};
  win.STRUCTURE={scenes:[{no:1},{no:2}]};
  card.scene=1;
  other.scene=2;
  card.shot={size:'ws',angle:'high'};
  card.visual={character:[]};
  const staging={cue:'The door opens.',landing:'Hold on the doorway.',actors:[],props:[],camera:[{at:0,fromShot:true}]};
  L.bind(win,0,boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:['door'],staging});
  const save=name=>{
    fs.writeFileSync(path.join(boardDir,name),name);
    return {path:name,sha256:L.digest(name)};
  };
  const fingerprint=L.signature(L.context(win,0,boardDir));
  const preview=card.visual.stagingPreview={fingerprint,fps:24,frames:96,renderKey:'r',contact:{samples:[]},
    start:save('start.png'),middle:save('middle.png'),end:save('end.png')};
  fs.writeFileSync(path.join(boardDir,'staging.json'),JSON.stringify(preview.contact));
  preview.layoutKey=require('../../skills/storyboard/references/screen-layout.js').layoutKey(card,preview);
  preview.evidenceKey=L.renderEvidence(preview);
  const sheet={ids:[card.id],...save('sheet.png')};
  const row={shotId:card.id,frames:96,fingerprint};
  win.SB_DOC={stagingAnimatics:{board:{fps:24,clips:'none',shots:[row,{shotId:other.id,frames:96}],
    sheets:[sheet,{ids:[other.id],path:'missing.png'}]}}};
  const check=()=>L.requireStoryboardPreviz(win,boardDir,1,card.id);
  assert.doesNotThrow(check);
  assert.throws(()=>L.requireStoryboardPreviz(win,boardDir),/blender_previz_required/);
  win.SB_DOC.stagingAnimatics.board.shots.reverse();
  assert.throws(check,/blender_previz_required/);
  win.SB_DOC.stagingAnimatics.board.shots.reverse();
  row.frames--;
  assert.throws(check,/blender_previz_required/);
  row.frames++;
  card.shot.size='cu';
  assert.throws(check,/blender_previz_required/);
  card.shot.size='ws';
  assert.doesNotThrow(check);
  fs.appendFileSync(path.join(boardDir,sheet.path),'tamper');
  assert.throws(check,/blender_previz_required/);
}));

// Sign synthetic staging files for each shot. No Blender run stands behind them.
function stagedShots(f,cards){
  const {win,boardDir}=f;
  const staging={cue:'The door opens.',landing:'Hold on the doorway.',actors:[],props:[],camera:[{at:0,fromShot:true}]};
  win.STORY={...win.STORY,shotVideoVersion:2};
  win.STRUCTURE={version:STRUCTURE_VERSION,sequences:[],scenes:[...new Set(cards.map(([,scene])=>scene))].map(no=>({no}))};
  win.SCENES=cards.map(([id,scene])=>({id,type:'points',scene,duration:4,shot:{size:'ws',angle:'high'},visual:{character:[]}}));
  const save=name=>{fs.writeFileSync(path.join(boardDir,name),name);return {path:name,sha256:L.digest(name)};};
  const stage=(index,sign=L.signature)=>{
    const card=win.SCENES[index];
    L.bind(win,index,boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:['door'],staging});
    const fingerprint=sign(L.context(win,index,boardDir));
    fs.mkdirSync(path.join(boardDir,card.id),{recursive:true});
    const preview=card.visual.stagingPreview={fingerprint,fps:24,frames:96,renderKey:'r',contact:{samples:[]},
      start:save(card.id+'/start.png'),middle:save(card.id+'/middle.png'),end:save(card.id+'/end.png')};
    fs.writeFileSync(path.join(boardDir,card.id,'staging.json'),JSON.stringify(preview.contact));
    preview.layoutKey=require('../../skills/storyboard/references/screen-layout.js').layoutKey(card,preview);
    preview.evidenceKey=L.renderEvidence(preview);
    return {shotId:card.id,frames:96,fingerprint};
  };
  return {save,stage};
}

test('a place edit carries old whole-room staging to shots it does not reach, and only on proof',()=>fixture(f=>{
  const {win,boardDir}=f, file=path.join(boardDir,'scenes.js');
  setupProject(f.dir);
  const {save,stage}=stagedShots(f,[['s0001',1],['s0002',1]]);
  const room={actors:{A:{position:[0,0,0],height:1.7}},landmarks:{door:[1,0,1]},changes:{}};
  win.SB_DOC={spatialContinuity:{version:1,places:{[spec.id]:room}}};
  // Before the scoped signature a preview signed the raw room. Rebuild that payload from today's.
  const wholeRoom=ctx=>{
    const crypto=require('node:crypto'), hash=crypto.createHash;
    let signed;
    crypto.createHash=(...args)=>{const h=hash(...args),update=h.update.bind(h);h.update=v=>{if(typeof v==='string'&&v.startsWith('{"staging"'))signed=v;return update(v);};return h;};
    try{L.signature(ctx);}finally{crypto.createHash=hash;}
    return L.digest(JSON.stringify({...JSON.parse(signed),room:ctx.room}));
  };
  const rows=win.SCENES.map((_,i)=>stage(i,wholeRoom)), [first,second]=win.SCENES, old=rows[0].fingerprint;
  win.SB_DOC.stagingAnimatics={board:{fps:24,clips:'none',shots:rows,sheets:[{ids:['s0001','s0002'],...save('one.png')}]}};
  first.referenceImage='shot.png';
  first.visual.locationFrame={fingerprint:old};
  first.visual.stagedPictures={start:{shotId:'s0001',guide:first.visual.stagingPreview.start.sha256,fingerprint:old,image:save('shot.png').sha256,
    basis:stagedPictureBasis(first,win,'start')}};
  const places=edit=>{const doc=structuredClone(win.SB_DOC);edit(doc.spatialContinuity.places[spec.id]);return doc;};
  const leave=place=>{place.changes.s0002=[{actor:'A',kind:'exit',phase:'end',reason:'She leaves.'}];};
  const apply=edit=>{
    L.saveBoard(file,win);
    const result=applyStoryboard({path:file,draft:true,expectedSha256:L.fileHash(file),globals:{SB_DOC:places(edit)}});
    assert.ok(result.written,JSON.stringify(result.findings));
    return readScenes(file);
  };
  const next=apply(leave), [card,other]=next.SCENES, fresh=card.visual.stagingPreview.fingerprint;
  assert.notEqual(fresh,old);
  assert.equal(L.signature(L.context(next,0,boardDir)),fresh);
  assert.equal(card.visual.stagingPreview.carriedFrom,old);
  assert.deepEqual([card.visual.stagedPictures.start.fingerprint,card.visual.locationFrame.fingerprint,next.SB_DOC.stagingAnimatics.board.shots[0].fingerprint],[fresh,fresh,fresh]);
  assert.ok(matchesStagedPicture(next,card,'start',card.visual.stagedPictures.start.image,p=>L.fileHash(path.join(boardDir,p))));
  // The shot whose own entry changed keeps its old signature and needs staging again.
  assert.equal(other.visual.stagingPreview.fingerprint,rows[1].fingerprint);
  assert.throws(()=>L.requireStoryboardPreviz(next,boardDir),/blender_previz_required/);

  const kept=(name,board,pin=old)=>assert.deepEqual([board.SCENES[0].visual.stagingPreview.fingerprint,board.SCENES[0].visual.stagedPictures.start.fingerprint],[old,pin],name);
  kept('its own change',apply(place=>{leave(place);place.changes.s0001=[{actor:'A',kind:'look',phase:'start',target:'door',reason:'A noise.'}];}));
  kept('a shared landmark',apply(place=>{leave(place);place.landmarks.door=[2,0,1];}));
  const edited={...structuredClone(win),SB_DOC:places(leave)};
  edited.SCENES[0].visual.camera={framing:'A lower view'};
  assert.deepEqual(L.carryStaging(win,edited,boardDir,()=>true),[]);
  const report=path.join(boardDir,'s0001/staging.json'), bytes=fs.readFileSync(report);
  fs.writeFileSync(report,'{"samples":[1]}');
  kept('a changed report',apply(leave));
  fs.writeFileSync(report,bytes);
  // The staging still proves itself when the finished picture does not. Its pin stays behind.
  fs.writeFileSync(path.join(boardDir,'shot.png'),'repainted');
  const repainted=apply(leave).SCENES[0].visual;
  assert.deepEqual([repainted.stagingPreview.fingerprint,repainted.stagedPictures.start.fingerprint],[fresh,old]);
}));

test('a complete scene sheet in a board reel still counts after another scene changes',()=>fixture(f=>{
  const {win,boardDir}=f;
  const {save,stage}=stagedShots(f,[['s0001',1],['s0002',1],['s0003',2]]);
  const rows=win.SCENES.map((_,i)=>stage(i));
  const reel={fps:24,clips:'none',shots:rows,sheets:[{ids:['s0001','s0002'],...save('one.png')},{ids:['s0003'],...save('two.png')}]};
  win.SB_DOC={stagingAnimatics:{board:reel}};
  const passes=(board=win,scene)=>{try{L.requireStoryboardPreviz(board,boardDir,scene);return true;}catch(e){assert.match(e.message,/blender_previz_required/);return e.message;}};
  assert.equal(passes(),true);
  win.SCENES[2].shot.size='cu';
  assert.equal(passes(win,1),true);
  assert.match(passes(),/: scene 2 needs/);
  assert.match(passes(win,2),/: scene 2 needs/);
  assert.deepEqual([L.staleScenes(win,boardDir),L.staleScenes(win,boardDir,1)],[[2],[]]);
  const listed=L.reviewAnimatics(win,boardDir);
  assert.deepEqual(listed.map(item=>[item.sceneNo,item.opening,item.sheets.map(sheet=>sheet.path),item.ranges.map(row=>row.id)]),
    [[1,'s0001',['one.png'],['s0001','s0002']]]);
  const [{parts}]=require('../../skills/storyboard/references/sheet-previz.js').reviewPartClips(win,boardDir,listed,true);
  assert.deepEqual(parts.map(part=>[part.ids,part.sheet]),[[['s0001','s0002'],'one.png']]);
  // Only the changed scene is staged again.
  const renewed=structuredClone(win);
  renewed.SB_DOC.stagingAnimatics['2']={fps:24,clips:'none',sceneNo:2,shots:[],sheets:[{ids:['s0003'],...save('two-b.png')}]};
  win.SCENES[2].visual={character:[]};
  renewed.SB_DOC.stagingAnimatics['2'].shots=[stage(2)];
  renewed.SCENES=win.SCENES;
  assert.equal(passes(renewed),true);
  for (const [name,edit] of [
    ['swapped rows',w=>w.SB_DOC.stagingAnimatics.board.shots.splice(0,2,rows[1],rows[0])],
    ['a duplicate row',w=>w.SB_DOC.stagingAnimatics.board.shots.splice(1,0,rows[0])],
    ['a missing row',w=>w.SB_DOC.stagingAnimatics.board.shots.splice(1,1)],
    ['another duration',w=>{w.SB_DOC.stagingAnimatics.board.shots[0]={...rows[0],frames:95};}],
    ['a changed cut order',w=>{w.SCENES=[w.SCENES[1],w.SCENES[0],w.SCENES[2]];}],
    ['a shot leaving the scene',w=>{w.SCENES[1].scene=2;}],
    ['a stale shot',w=>{w.SCENES[1].shot.angle='low';}],
    ['a split sheet',w=>{w.SB_DOC.stagingAnimatics.board.sheets.splice(0,1,{ids:['s0001'],...save('a.png')},{ids:['s0002'],...save('b.png')});}],
    ['another picture',w=>{w.SB_DOC.stagingAnimatics.board.sheets[0].sha256='0'.repeat(64);}],
    ['separate shot sheets',w=>{w.SB_DOC.stagingAnimatics={...Object.fromEntries(rows.slice(0,2).map(row=>[row.shotId,
      {fps:24,clips:'none',sceneNo:1,shotId:row.shotId,shots:[row],sheets:[{ids:[row.shotId],...save(row.shotId+'.png')}]}]))};}],
  ]) {
    const changed=structuredClone(win);
    edit(changed);
    assert.match(String(passes(changed,1)),/scene 1 needs/,name);
  }
}));

test('a staged opening follows the shot size and angle, and its keys must perform its scene move',()=>fixture(f=>{
  const shot=f.win.SCENES[0], scene={no:1,directionDefaults:{cameraMoves:[]}};
  f.win.STRUCTURE={scenes:[scene]};
  shot.scene=1;shot.pictureBeat='door';
  shot.shot={...shot.shot,size:'ws',angle:'high',render:{mode:'generated_video'}};
  shot.visual={character:[]};
  const staging={cue:'The door opens.',landing:'Hold on the doorway.',actors:[],props:[],camera:[{at:0,fromShot:true}]};
  L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:['door'],staging});
  const current=()=>L.context(f.win,0,f.boardDir);
  const high=current().camera;
  assert.ok(high.position[2]>high.target[2]);
  shot.shot.size='cu';shot.shot.angle='low';
  const low=current().camera;
  assert.ok(low.position[2]<low.target[2]);
  assert.notEqual(high.lensMm,low.lensMm);
  scene.directionDefaults.cameraMoves=[{pictureBeat:'door',technique:'camera.pan-left'}];
  assert.throws(current,/blender_camera_direction/);
  shot.shot.angle='eye';shot.shot.location.mustShow=[];
  const mark={at:0,position:[0,-2,1],target:[0,0,1],lensMm:40};
  shot.shot.location.staging.camera=[mark,{...mark,at:1,target:[1,0,1]}];
  assert.throws(current,/planned pan left/);
  shot.shot.location.staging.camera[1].target=[-1,0,1];
  assert.deepEqual(current().camera.end.target,[-1,0,1]);
  scene.directionDefaults.cameraMoves=[];
  assert.throws(current,/held camera/);
}));

test('bind reports independent opening, move and guide failures and never divides by a missing depth',()=>fixture(f=>{
  const s=f.win.SCENES[0];
  s.scene=1;
  s.shot={size:'ms',angle:'eye',render:{mode:'generated_video'}};
  s.visual={character:['hero'],camera:{view:{mode:'front',subject:'Hero',subjectId:'hero',reason:'See the turn.',crop:'Waist up.'}}};
  const actor={id:'hero',height:1.7,color:'#112233',start:{position:[0,0,0],rotationZDeg:0}};
  const bind=camera=>L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',blocking:{actors:[actor]},
    staging:{camera,cue:'Turn.',landing:'Hold.',actors:[],props:[]}});
  bind([{at:0,fromShot:true}]);
  const {position,target,lensMm}=L.context(f.win,0,f.boardDir).camera;
  const opening={at:0,position,target,lensMm:lensMm*.49999};
  const before=structuredClone(s.shot.location);
  const failure=keys=>{
    let message;
    assert.throws(()=>bind(keys),e=>{message=e.message;return message.startsWith('blender_camera_direction: '+s.id);});
    assert.deepEqual(s.shot.location,before);
    return message;
  };
  const error=failure([opening]);
  assert.ok(Number(error.match(/magnification=([\d.]+)/)[1])<.5);
  const close=failure([{...opening,lensMm:lensMm*2.00001}]);
  assert.ok(Number(close.match(/magnification=([\d.]+)/)[1])>2);
  const angle=45.001*Math.PI/180,[x,y]=position.map((p,i)=>p-target[i]);
  const offAxis=[target[0]+x*Math.cos(angle)-y*Math.sin(angle),target[1]+x*Math.sin(angle)+y*Math.cos(angle),position[2]];
  const bearing=failure([{...opening,position:offAxis,lensMm}]);
  assert.ok(Number(bearing.match(/bearingErrorDeg=([\d.]+)/)[1])>45);
  const keys=JSON.parse(error.split('bindCamera=')[1]);
  assert.deepEqual(keys[0].position,position);
  assert.equal(failure([opening]),error);
  s.visual.camera.movement='dolly in';
  s.visual.guideFrames=[{cameraAnchor:'via',visibleSubjects:['missing'],visibleHands:[{actor:'hero',side:'left'}]},
    {cameraAnchor:'end',visibleRegions:[{actor:'hero',part:'eyes'}],framing:{subjectId:'prop',size:'cu'}}];
  const mixed=failure([{...opening,position:[0,2,1],target:[0,4,1]}]);
  for(const field of ['[focus]','[magnification]','[bearing]','dolly in','via guide','missing','hand','eyes','prop'])
    assert.ok(mixed.includes(field),mixed);
  assert.doesNotMatch(mixed,/NaN|Infinity|bindCamera=/);
  delete s.visual.camera.movement;
  delete s.visual.guideFrames;
  assert.doesNotThrow(()=>bind(keys));
}));

test('staging reports both guide frames, verifies a joint repair and refuses a blocked or contradictory composition',
  {skip:!fs.existsSync(blenderBin),timeout:90000},async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-camera-fit-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const m=structuredClone(spec);
    m.objects=m.objects.filter(o=>o.id==='floor');
    m.objects.push({id:'hidden',label:'Hidden box',kind:'box',position:[0,1,.7],size:[.1,.1,.1],color:'#aaaaaa'},
      {id:'panel',label:'Panel',kind:'box',position:[0,.55,.7],size:[1,.1,1],color:'#aaaaaa'});
    m.states={day:{label:'Day',light:1,objects:{}}};
    m.cameras={wide:{position:[0,-2,.86],target:[0,0,.86],lensMm:30,width:360,height:640}};
    const {manifest}=L.build({spec:m,root:path.join(dir,'sets')});
    const board=path.join(dir,'scenes.js'),shotId='s0001';
    const guides=['start','end'].map(cameraAnchor=>({cameraAnchor,visibleSubjects:['hero'],
      framing:{subjectId:'hero',size:'fs',position:'center'},picture:'Hero holds still.'}));
    const win={FORMAT:'shorts-9x16',STRUCTURE:{scenes:[{no:1,locationId:m.id}]},SCENES:[{id:shotId,scene:1,
      shot:{size:'fs',angle:'eye',render:{mode:'generated_video'}},visual:{character:['hero'],camera:{movement:'static'},guideFrames:guides}}]};
    L.saveBoard(board,win);
    const bind=camera=>manageLocation({action:'bind',board,shotId,manifest,stateId:'day',cameraId:'wide',
      blocking:{actors:[{id:'hero',height:1.7,color:'#112233',start:{position:[0,0,0],rotationZDeg:0}}]},
      staging:{camera,cue:'Turn.',landing:'Hold.',actors:[],props:[]}});
    const animate={action:'animatic',board,seconds:.25,clips:'none',skipHtml:true};
    const reject=async()=>{
      const before=fs.readFileSync(board);
      const result=await ROUTES.location_manage(animate);
      assert.equal(result.isError,true);
      assert.deepEqual(fs.readFileSync(board),before);
      assert.ok(!fs.readdirSync(dir).some(f=>f.startsWith('animatic-')));
      assert.deepEqual(fs.readdirSync(path.join(dir,'locations')),[]);
      return result.content[0].text;
    };
    const original=[{at:0,position:[0,-2,.86],target:[.55,0,.86],lensMm:30}];
    await bind(original);
    const error=await reject();
    for(const part of [shotId,'[crop]','[position]','guide frame 1 ','guide frame 6 ','guide=2','suggestedCamera='])
      assert.ok(error.includes(part),error);
    assert.equal(await reject(),error);
    const keys=JSON.parse(error.split('suggestedCamera=')[1]);
    assert.deepEqual(keys[0].position,original[0].position);
    assert.notDeepEqual(keys[0].target,original[0].target);
    const conflict=readScenes(board);
    conflict.SCENES[0].visual.guideFrames[1].framing.size='ecu';
    L.saveBoard(board,conflict);
    const incompatible=await reject();
    assert.match(incompatible,/scale_conflict/);
    assert.doesNotMatch(incompatible,/suggestedCamera=|suggestedLensMm/);
    conflict.SCENES[0].visual.guideFrames[1].framing.size='fs';
    conflict.SCENES[0].visual.guideFrames[0].visibleSubjects.push('hidden');
    L.saveBoard(board,conflict);
    const blocked=await reject();
    assert.match(blocked,/hidden is not visible.*panel/);
    assert.doesNotMatch(blocked,/suggestedCamera=|suggestedLensMm/);
    L.saveBoard(board,win);
    await bind(keys);
    const result=await manageLocation(animate);
    assert.equal(result.shots[0].contact.portraitFit.scale,1);
    assert.equal(result.shots[0].contact.portraitFit.frames,6);
    assert.ok(fs.existsSync(result.sheets[0].path));
  });

test('a micro move is staged from its opening: a dolly by its scale, eased at both ends, with the measurements the review shows',()=>fixture(f=>{
  const shot=f.win.SCENES[0], micro={pictureBeat:'door',technique:'camera.dolly-in',cue:'The door opens.',target:'the door',amplitude:'micro',scale:1.08};
  const scene={no:1,directionDefaults:{cameraMoves:[micro]}};
  f.win.STRUCTURE={scenes:[scene]};
  shot.scene=1;shot.pictureBeat='door';
  shot.shot={...shot.shot,size:'ws',angle:'eye',render:{mode:'generated_video'}};
  shot.visual={character:[]};
  const staging={cue:'The door opens.',landing:'Hold on the doorway.',actors:[],props:[],camera:[{at:0,fromShot:true}]};
  L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',mustShow:[],staging});
  const staged=()=>L.context(f.win,0,f.boardDir).b.staging;
  const range=key=>Math.hypot(...key.position.map((v,i)=>v-key.target[i]));
  const measure=keys=>require('../../skills/storyboard/references/scene-direction.js').measureCameraKeys(keys);
  const push=staged();
  assert.equal(push.cameraInterpolation,'smooth');
  assert.deepEqual(push.camera.map(key=>key.at),[0,1]);
  assert.ok(Math.abs(range(push.camera[0])/range(push.camera[1])-1.08)<1e-9);
  assert.deepEqual(push.camera[1].target,push.camera[0].target);
  const opening=range(push.camera[0]);
  assert.deepEqual(measure(push.camera),{sizePercent:108,travelM:Number((opening*(1-1/1.08)).toFixed(2)),rotationDeg:0});
  // Authored waypoints do not stretch a micro dolly past its scale.
  const mark=push.camera[0];
  shot.shot.location.staging.camera=[mark,{...mark,at:1,position:mark.target.map((v,i)=>v+(mark.position[i]-v)/3)}];
  assert.ok(Math.abs(range(staged().camera[1])-opening/1.08)<1e-9);
  shot.shot.location.staging.camera=[{at:0,fromShot:true}];
  Object.assign(micro,{technique:'camera.dolly-out',scale:.92});
  assert.ok(Math.abs(range(staged().camera[1])-opening/.92)<1e-9);
  // A micro truck or handheld frame with only its opening staged moves a few percent of the subject distance.
  delete micro.scale;micro.technique='camera.side-tracking';
  const truck=staged().camera;
  assert.equal(measure(truck).sizePercent,100);
  assert.ok(Math.abs(Math.hypot(...truck[1].position.map((v,i)=>v-truck[0].position[i]))-opening*.04)<1e-9);
  micro.technique='camera.handheld';
  assert.deepEqual(staged().camera[1].target,staged().camera[0].target);
  // A full move and a held beat keep the keys as authored.
  scene.directionDefaults.cameraMoves=[];
  assert.equal(staged().cameraInterpolation,undefined);
  assert.equal(staged().camera.length,1);
  // A shot-owned micro move is staged from its opening too. Two authored keys keep their saved preview.
  shot.shot.cameraWork={technique:'camera.dolly-in',cue:'The door opens.',target:'the door',amplitude:'micro',scale:1.08,speed:'slow',reason:'The room closes in.'};
  assert.ok(Math.abs(range(staged().camera[1])-opening/1.08)<1e-9);
  shot.shot.location.staging.camera=[mark,{...mark,at:1,position:mark.target.map((v,i)=>v+(mark.position[i]-v)/3)}];
  assert.ok(Math.abs(range(staged().camera[1])-opening/3)<1e-9);
  assert.equal(staged().cameraInterpolation,undefined);
}));

test('camera trajectories reject contradictory landings and accept combined moves around a moving subject',()=>{
  const {checkCamera}=require('../../skills/storyboard/references/sheet-previz.js');
  const mark=(at,x,y,z,lensMm=40,target=[0,0,1])=>({at,position:[x,y,z],target,lensMm});
  const a=mark(0,0,-4,1);
  const testMove=(technique,keys,path)=>checkCamera({directionDefaults:{cameraMoves:[{pictureBeat:'turn',technique,path}]}},
    {id:'s0001',pictureBeat:'turn',shot:{angle:'eye'}},keys);
  for(const [id,keys] of [
    ['pan-left',[a,{...a,at:.1,target:[-.001,0,1]},{...a,at:1,target:[2,0,1]}]],
    ['tilt-down',[a,{...a,at:.1,target:[0,0,.99]},{...a,at:1,target:[0,0,2]}]],
    ['dolly-in',[mark(0,-1.6,-3,1),mark(.18,-1.4,-3,1),mark(.5,-1.2,-3,1),mark(1,3,-3,1)]],
    ['dolly-out',[mark(0,3,-3,1),mark(.3,-1,-3,1),mark(1,-1.6,-3,1)]],
    ['arc',[a,mark(.5,0,-3,1),mark(1,0,-2,1)]],
    ['arc',[a,mark(.3,0,-3.8,1),mark(.6,.005,-3.3,1),mark(1,0,-2.5,1)]],
    ['whip-pan',[a,{...a,at:1,lensMm:75}]],
    ['drone-pullback',[a,mark(1,0,-2,.5)]],
    ['drone-pullback',[a,mark(1,0,-3,8)]],
    ['dolly-zoom',[a,mark(1,0,-2,1,80)]],
    ['dolly-in',[a,mark(1,0,-3,1,20)]],
    ['dolly-out',[a,mark(1,0,-5,1,72)]],
    ['slow-zoom-in',[a,mark(1,0,-6.8,1,45)]],
    ['pan-right',[a,mark(1,-.95,-4,1,40,[-.63,0,1])]],
    ['tilt-up',[a,mark(1,0,-4,.35,40,[0,0,.55])]],
    ['crash-zoom',[a,mark(.5,0,-7,1,50),mark(1,0,-4,1,85)]],
    ['side-tracking',[a,mark(1,0,-3,1)]],
  ])assert.throws(()=>testMove('camera.'+id,keys),/blender_camera_direction/,id);
  for(const [id,keys] of [
    ['pan-left',[a,{...a,at:.1,target:[.05,0,1]},{...a,at:1,target:[-2,0,1]}]],
    ['arc',[a,mark(.5,2,-3.5,1,40,[.5,0,1]),mark(1,4,-2,1,40,[1,0,1])]],
    ['dolly-zoom',[a,mark(1,.1,-2,1,20)]],
    ['slow-zoom-in',[a,mark(1,0,-4,1,65)]],
    ['crash-zoom',[a,mark(.08,0,-4,1,85),mark(1,0,-4,1,85)]],
    ['dolly-in',[a,mark(1,.4,-2,1,40,[.4,2,1])]],
    ['dolly-out',[a,mark(1,.4,-6,1,40,[.4,-2,1])]],
    ['whip-pan',[a,{...a,at:1,target:[3,0,1]}]],
    ['drone-pullback',[a,mark(1,.5,-5,2)]],
    ['side-tracking',[a,mark(1,1,-3.8,1,40,[1,0,1])]],
  ])assert.doesNotThrow(()=>testMove('camera.'+id,keys),id);
  const truckPan=[a,mark(1,-.95,-4,1,40,[-.63,0,1])];
  assert.doesNotThrow(()=>testMove('camera.pan-right',truckPan,'Truck left while panning right.'));
  assert.throws(()=>testMove('camera.pan-right',truckPan,'Pan right from a fixed camera station.'),/planned pan right/);
  assert.throws(()=>testMove('camera.dolly-in',[a,mark(1,0,-3,1,60)],'Push in at unchanged focal length.'),/planned dolly in/);
  for(const [angle,wrong,correct] of [['high',.901,2.4],['low',.899,.1]]){
    const check=z=>checkCamera({}, {id:'s0002',shot:{angle}},
      [mark(0,0,-3.25,z,35,[0,0,.9])]);
    assert.throws(()=>check(wrong),/opening camera/,angle);
    assert.doesNotThrow(()=>check(correct),angle);
  }
});

test('a shot-video shot previews at the take its call renders', () => {
  const {framePlan}=require('../../skills/storyboard/references/sheet-previz.js');
  const card=(id,more)=>({id,scene:1,type:'points',shot:{render:{mode:'generated_video'},location:{staging:{}}},...more});
  const board=model=>({STORY:{shotVideoVersion:1,language:'en'},PRODUCTION:model?{videoModel:model}:{},STRUCTURE:{scenes:[{no:1,render:{mode:'generated_video'}}]},
    SCENES:[card('s0001',{duration:7}),card('s0002',{narration:[{id:'l1',speaker:'a',delivery:'on_screen',tts:'Not yet.'}]}),card('s0003',{})]});
  const partial=board();
  delete partial.SCENES[1].shot.location;
  assert.throws(()=>framePlan(partial,{sceneNo:1}),/Bind staging/);
  assert.deepEqual(framePlan(partial,{shotId:'s0001'}).map(row=>row.frames),[168]);
  assert.throws(()=>framePlan(partial,{shotId:'s0002'}),/Bind staging/);
  assert.throws(()=>framePlan(partial,{shotId:'s0001',sceneNo:2}),/animatic_scope/);
  assert.throws(()=>framePlan(partial,{shotId:'s0001',seconds:3}),/animatic_scope/);
  delete partial.STORY.shotVideoVersion;
  assert.throws(()=>framePlan(partial,{shotId:'s0001'}),/animatic_scope/);
  const frames=(model,weight)=>{
    const win=board(model);
    if (weight) win.SCENES[2].shot.location.staging.weight=weight;
    return framePlan(win,{sceneNo:1}).map(row=>row.frames);
  };
  // Gateway H3 renders 17k+5 frames and never fewer than 124: seven typed seconds play as 175 frames, and a short
  // line and a shot that states nothing play as long as they render.
  assert.deepEqual(frames({engine:'astra-genai',model:'minimax-h3'}),[175,124,124]);
  // A weight stored when the shots shared one call does not move frames between calls.
  assert.deepEqual(frames({engine:'astra-genai',model:'minimax-h3'},5),[175,124,124]);
  // With no saved model the line plays at its own length and a shot that states nothing at two seconds.
  assert.ok(frames()[1]<frames()[2]&&frames()[2]<60);
});

test('the current request alone enables local review movies',()=>{
  const {clipMode}=require('../../skills/storyboard/references/sheet-previz.js');
  assert.equal(clipMode('.'),'none');
  for(const mode of ['none','moves','all'])assert.equal(clipMode('.',mode),mode);
  assert.throws(()=>clipMode('.','auto'),/clips must/);
});

test('sheet rigs, a wrist handover and marked set cameras survive a two-shot storyboard animatic',
  {skip:!fs.existsSync(blenderBin),timeout:300000},async()=>{
    const {manageLocation}=await import('../dist/location.js');
    const parent=process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT||os.tmpdir();
    fs.mkdirSync(parent,{recursive:true});
    const dir=fs.mkdtempSync(path.join(parent,'sheet-stage-'));
    try {
      const assetRoot=path.join(dir,'assets'), board=path.join(dir,'storyboard','scenes.js');
      fs.mkdirSync(path.dirname(board));
      const register=asset=>manageLocation({action:'sheet_asset',assetRoot,asset});
      const character={kind:'character',id:'giver',version:1,height:1.7,color:'#dd8844'};
      const registered=await register(character);
      assert.equal((await register(character)).sha256,registered.sha256);
      await assert.rejects(register({...character,height:1.8}),/different recipe/);
      await register({...character,id:'receiver',color:'#4388cc'});
      const caseSheet=await register({kind:'prop',id:'case',version:1,size:[.19,.14,.12],color:'#f7d83e',grip:[0,0,.06],parts:[
        {name:'case-body',shape:'box',size:[.19,.14,.10],center:[0,0,.05]},
        {name:'case-lid',shape:'box',size:[.19,.14,.02],center:[0,0,.11],color:'#fff19f'}]});
      assert.deepEqual(caseSheet.bounds,{min:[-.095,-.07,0],max:[.095,.07,.12]});
      assert.equal((await manageLocation({action:'sheet_assets',assetRoot})).length,3);
      const m=structuredClone(spec);
      m.objects=m.objects.filter(o=>o.id==='floor');
      m.objects.push({id:'cabinet',label:'Wood cabinet',kind:'box',position:[0,1.3,.6],size:[.4,.4,1.2],color:'#9c7766'});
      m.states={day:{label:'Day',light:1,objects:{}}};
      m.cameras={wide:{position:[0,-3,1.5],target:[0,0,1],lensMm:32,width:640,height:360}};
      const {manifest}=L.build({spec:m,root:path.join(dir,'locations')});
      // A camera marker in a reusable background sheet must never switch the shot camera.
      const location=JSON.parse(fs.readFileSync(manifest)),source=path.join(path.dirname(manifest),'source.blend');
      execFileSync(blenderBin,['-b',source,'--python-exit-code','1','--python-expr',`
import bpy
s = bpy.context.scene
v = next(a.spaces.active for a in bpy.data.screens['Layout'].areas if a.type == 'VIEW_3D')
assert v.use_local_camera and v.camera != s.camera and v.camera.get('sfWalkCamera')
assert v.lock_camera and v.region_3d.view_perspective == 'CAMERA'
c = s.camera.copy()
s.collection.objects.link(c)
c.location = (25,25,25)
s.timeline_markers.new('sheet', frame=2).camera = c
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
`]);
      location.assets.blend.sha256=L.fileHash(source);fs.writeFileSync(manifest,JSON.stringify(location));
      setupProject(dir);
      for(const id of ['giver','receiver']){
        const folder=path.join(dir,'assets','characters',id),panels={};
        fs.mkdirSync(folder,{recursive:true});
        for(const name of ['face','front','back']){
          const file=name+'.png';
          fs.writeFileSync(path.join(folder,file),png);
          panels[name]={file};
        }
        fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({panels}));
      }
      const makeShot=id=>({id,scene:1,pictureBeat:id,type:'points',summary:'Two people exchange a case.',shot:{size:id==='s0001'?'mfs':'cu',angle:id==='s0001'?'eye':'dutch',render:{mode:'generated_video'}},
        visual:{camera:{movement:'static'},character:id==='s0001'?['giver','receiver']:[],props:['case'],frames:{mode:'first_frame'}}});
      L.saveBoard(board,{FORMAT:'youtube-long-16x9',STRUCTURE:{version:STRUCTURE_VERSION,sequences:[{id:'q1',title:'Exchange',purpose:'Show the exchange',scenes:[1]}],scenes:[{no:1,place:'Workshop',locationId:m.id,time:'Noon',event:'They exchange a case',summary:'A handover.',charge:{open:'-',close:'+'},turn:'The receiver takes the case',directionDefaults:{cameraMoves:[{pictureBeat:'s0001',technique:'camera.dolly-in',cue:'The case rises.',target:'The case',path:'Move closer.',end:'Both hands fill the frame.'}]},videoDirection:{durationSeconds:3},parts:[{from:'s0002',videoDirection:{durationSeconds:1}}]}]},
        SB_DOC:{locations:[{id:m.id,name:'Workshop'}],characters:[{id:'giver'},{id:'receiver'}],props:[{id:'case',imageUrl:'red-study.png'}]},SCENES:[makeShot('s0001'),makeShot('s0002')]});
      offline(path.dirname(board));
      research(path.dirname(board));
      const blocking={actors:[{id:'giver',height:1.7,color:'#dd8844',start:{position:[-.43,0,0],rotationZDeg:90,gazeTarget:'receiver'}},
        {id:'receiver',height:1.7,color:'#4388cc',start:{position:[.43,0,0],rotationZDeg:-90,gazeTarget:'giver'}}],axis:['giver','receiver']};
      const wrist=(at,position)=>({at,position}), meet=[0,-.21,1.13];
      const atHand=(at,actor,side)=>({at,space:'hand',actor,side});
      const key=(at,position,target,lensMm)=>({at,position,target,lensMm});
      const stage={cameraInterpolation:'smooth',cue:'The giver extends the yellow case.',landing:'The receiver draws it back.',
        camera:[key(0,[-1.1,-3.4,1.5],[0,0,1.1],35),key(.5,[-.6,-3,1.55],[0,-.1,1.1],37),key(1,[0,-2.7,1.45],[0,-.1,1.13],39)],
        actors:[{id:'giver',version:1,hands:[{side:'right',keys:[wrist(0,[-.32,-.22,1.00]),wrist(.5,meet),wrist(1,[-.32,-.24,1.03])]}]},
          {id:'receiver',version:1,hands:[{side:'left',keys:[wrist(0,[.40,-.20,.92]),wrist(.5,meet),wrist(1,[.30,-.24,1.16])]}]}],
        props:[{id:'case',version:1,keys:[atHand(0,'giver','right'),atHand(.5,'receiver','left')]}]};
      const bind=(shotId,staging)=>manageLocation({action:'bind',board,shotId,manifest,stateId:'day',cameraId:'wide',continuityGroup:'exchange',assetRoot,blocking,staging});
      await assert.rejects(bind('s0001',{...stage,camera:[stage.camera[1]]}),/start at 0/);
      await assert.rejects(bind('s0001',{...stage,camera:[stage.camera[0]]}),/blender_camera_direction/);
      const guided=readScenes(board);
      guided.SCENES[0].visual.guideFrames=['start','via','via','end'].map((cameraAnchor,i)=>({
        cameraAnchor,triggers:[['opening','angle','angle','result'][i]],picture:['The giver holds the case.','The giver extends a wrist.','Their hands meet.','The receiver holds the case.'][i]}));
      L.saveBoard(board,guided);
      stage.camera.splice(1,0,{...key(.18,[-1,-3.3,1.5],[0,0,1.1],35),guideFrame:2});
      stage.camera[2].guideFrame=3;
      await bind('s0001',stage);
      const badVisibility=structuredClone(stage);
      badVisibility.props[0].visibility=[{at:.2,visible:false}];
      await assert.rejects(bind('s0001',badVisibility),/visibility: keys must start at 0/);
      badVisibility.props[0].visibility=[{at:0,visible:false},{at:.5,visible:true},{at:.5,visible:false}];
      await assert.rejects(bind('s0001',badVisibility),/visibility: keys must start at 0/);
      const cached=readScenes(board), originalFingerprint=L.signature(L.context(cached,0,path.dirname(board)));
      cached.SCENES[0].shot.location.staging.props[0].visibility=[{at:0,visible:false},{at:.5,visible:true}];
      assert.notEqual(L.signature(L.context(cached,0,path.dirname(board))),originalFingerprint);
      const closing=structuredClone(stage);
      closing.camera=[{...key(0,[.05,-1.5,1.3],[.22,-.20,1.15],48),rollDeg:10}];
      for(const actor of closing.actors){const hand=actor.hands[0];hand.keys=[wrist(0,hand.keys.at(-1).position)];}
      closing.props[0].keys=[atHand(0,'receiver','left')];
      await bind('s0002',closing);
      const ask=()=>shotImageRequest({path:path.dirname(board),id:'s0001',frame:'start',prompt:'Two figures exchange the case.'});
      assert.throws(ask,/blender_previz_required/);
      // A moving camera renders its clip. The held shot is staged as stills, and each part gets a contact sheet.
      const stills=await manageLocation({action:'animatic',board,sceneNo:1,clips:'moves'});
      assert.equal(stills.clips,'moves');
      assert.equal(stills.clip,undefined);
      assert.deepEqual(stills.shots.map(r=>!!r.clip),[true,false]);
      assert.deepEqual(stills.sheets.map(sheet=>sheet.ids),[['s0001'],['s0002']]);
      assert.equal(fs.readFileSync(stills.sheets[0].path).readUInt32BE(16),972);
      assert.doesNotThrow(()=>L.requireStoryboardPreviz(readScenes(board),path.dirname(board)));
      const movingClip=path.join(path.dirname(board),stills.shots[0].clip);
      // The tool's reply points at the per-frame samples and keeps the findings beside them.
      const reply=JSON.parse((await ROUTES.location_manage({action:'animatic',board,sceneNo:1,clips:'moves'})).content[0].text);
      assert.ok(Object.keys(reply).indexOf('sheets')<Object.keys(reply).indexOf('shots'));
      assert.ok(Number.isFinite(reply.shots[0].contact.summary?.maxWristErrorMetres));
      assert.equal(readScenes(board).SCENES[0].visual.stagingPreview.contact.summary,undefined);
      assert.deepEqual(reply.shots[0].contact,{...stills.shots[0].contact,samples:reply.shots[0].contact.samples});
      assert.equal(typeof reply.shots[0].contact.samples,'string');
      // Omitting subtitleLanguage on animatic clips:'all' produces a clean reel without running subtitles.
      const cleanOnly=await manageLocation({action:'animatic',board,sceneNo:1,clips:'all'});
      assert.equal(cleanOnly.captioned,undefined);
      assert.equal(cleanOnly.captionWarning,undefined);

      // Explicit subtitleLanguage requires complete translations when it differs from STORY.language; missing translations keep the clean reel.
      const earlier=readScenes(board);
      earlier.STORY={...(earlier.STORY||{}),language:'en'};
      L.saveBoard(board,earlier);
      const missingLoc=await manageLocation({action:'animatic',board,sceneNo:1,clips:'all',subtitleLanguage:'ko'});
      assert.equal(missingLoc.captioned,undefined);
      assert.match(missingLoc.captionWarning||'',/complete ko translations/i);
      assert.ok(Array.isArray(missingLoc.captionUntranslated)&&missingLoc.captionUntranslated.length>0);

      // Supply complete Korean translations for the scene summaries and rerun with explicit subtitleLanguage:'ko'.
      const locEntries=[...new Set(missingLoc.captionUntranslated.map(row=>row.text))].map((source,idx)=>({
        source,
        translations:{ko:`장면 요약 ${idx+1}`},
      }));
      fs.writeFileSync(path.join(path.dirname(board),'review-localization.json'),JSON.stringify({
        version:1,sourceLanguage:'en',languages:['en','ko'],entries:locEntries,
      }));
      const result=await manageLocation({action:'animatic',board,sceneNo:1,clips:'all',subtitleLanguage:'ko'});
      assert.equal(result.shots[0].reused,true);
      assert.equal(result.shots[1].firstFrame,stills.shots[1].firstFrame);
      assert.equal(path.join(path.dirname(board),result.shots[0].clip),movingClip);
      assert.deepEqual(result.shots.map(r=>[r.shotId,r.startFrame,r.frames]),[['s0001',0,72],['s0002',72,24]]);
      assert.ok(fs.existsSync(result.reviewPage),result.reviewWarning);
      if(chrome){
        assert.equal(result.captionWarning,undefined);
        assert.ok(fs.existsSync(result.captioned.path));
        assert.equal(readScenes(board).SB_DOC.stagingAnimatics[1].captioned.clip,path.relative(path.dirname(board),result.captioned.path));
        assert.match(fs.readFileSync(path.join(path.dirname(board),'review-files.js'),'utf8'),/"captioned":\{"clip":"animatic-/);
        assert.equal(result.captioned.language,'ko');
      }
      // Colour renders sit beside the immutable sheet and leave its manifest as it was.
      const before=L.fileHash(caseSheet.manifest),colour=await manageLocation({action:'look',manifest:caseSheet.manifest});
      assert.deepEqual(Object.keys(colour.frames),['front','side','back','three-quarter']);
      assert.ok(Object.values(colour.frames).every(frame=>fs.existsSync(frame.path)));
      assert.equal(L.fileHash(caseSheet.manifest),before);
      assert.equal((await manageLocation({action:'look',manifest:caseSheet.manifest})).reused,true);
      assert.equal((await register({kind:'prop',id:'case',version:1,size:[.19,.14,.12],color:'#f7d83e',grip:[0,0,.06],parts:caseSheet.recipe.parts})).sha256,caseSheet.sha256);
      assert.match(fs.readFileSync(path.join(path.dirname(board),'review-files.js'),'utf8'),/window\.STAGING_ANIMATICS = \[\{"scope":"1"/);
      const contact=result.shots[0].contact.contacts[0];
      assert.ok(contact.gapMetres<.035,JSON.stringify(contact));
      assert.equal(contact.frame,37);
      assert.ok(result.shots.every(r=>r.contact.samples.every(v=>v.subjects.case.inFrame)));
      const cameras=result.shots.map(row=>row.contact.samples.map(sample=>sample.camera));
      assert.notDeepEqual(cameras[0][0].position,cameras[0].at(-1).position);
      assert.ok(cameras[1].every(camera=>JSON.stringify(camera)===JSON.stringify(cameras[1][0])));
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',result.clip]));
      assert.equal(probe.streams.length,1);
      assert.equal(probe.streams[0].nb_read_frames,'96');
      const saved=readScenes(board),rec=saved.SCENES[0].visual.stagingPreview;
      assert.equal(saved.SCENES[0].duration,undefined);
      assert.equal(saved.SCENES[0].visual.video,undefined);
      // Every staged shot records its size change, travel and turn; a held camera reads 100%, 0 m, 0°.
      assert.ok(rec.camera.travelM>0 && Number.isFinite(rec.camera.sizePercent) && Number.isFinite(rec.camera.rotationDeg));
      assert.deepEqual(saved.SCENES[1].visual.stagingPreview.camera,{sizePercent:100,travelM:0,rotationDeg:0});
      const src=L.shotFrame(saved,0,path.dirname(board),{manifest:saved.SCENES[0].shot.location.manifest,cast:['giver','receiver'],width:1280,height:720});
      assert.deepEqual(src.start,rec.start);
      assert.deepEqual(src.end,rec.end);
      assert.equal(src.camera.lensMm,35);
      const samples=rec.contact.samples;
      assert.deepEqual(samples.filter(s=>s.guides.length).map(s=>[s.frame,s.guides]),[[14,[2]],[37,[3]]]);
      assert.ok(samples.every(s=>s.subjects.giver.depth>0 && Number.isFinite(s.subjects.receiver.turn)));
      const directory=path.dirname(board);
      const otherRevision=structuredClone(saved);
      otherRevision.SB_DOC.locations[0].manifest='other-revision/location.json';
      L.saveBoard(board,otherRevision);
      assert.equal(ask().locationFrame.manifest,saved.SCENES[0].shot.location.manifest);
      // Both stand-ins are registered at 1.7 m, and only the receiver's sheet says otherwise.
      const sheets=structuredClone(saved);
      sheets.SB_DOC.characters=[['giver',170],['receiver',180]].map(([id,value])=>({id,character:{physical:{heightCm:{status:'confirmed',value}}}}));
      L.saveBoard(board,sheets);
      const height=ask().warnings.filter(w=>w.code==='stand_in_height_mismatch');
      assert.deepEqual(height.map(w=>[/receiver/.test(w.what),/giver/.test(w.what)]),[[true,false]]);
      L.saveBoard(board,saved);
      const guides=[rec.start,rec.waypoints[2],rec.waypoints[3],rec.end];
      for(const [i,expected] of guides.entries()){
        const request=shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:i+1});
        assert.equal(request.refs.find(r=>r.role==='composition').path,expected.path);
        assert.ok(request.inputs.some(p=>fs.realpathSync(p)===fs.realpathSync(path.resolve(directory,expected.path))));
        assert.equal(L.fileHash(path.join(directory,expected.path)),expected.sha256);
      }
      assert.equal(new Set(guides.map(g=>g.sha256)).size,4);
      // Correct hashes alone cannot prove a waypoint still belongs to its original instant.
      const swapped=structuredClone(saved),wrong=swapped.SCENES[0].visual.stagingPreview;
      [wrong.waypoints[2],wrong.waypoints[3]]=[wrong.waypoints[3],wrong.waypoints[2]];
      L.saveBoard(board,swapped);
      assert.throws(()=>shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:2}),/blender_previz_required/);
      await manageLocation({action:'animatic',board,sceneNo:1});
      const recovered=readScenes(board).SCENES[0].visual.stagingPreview;
      assert.match(recovered.waypoints[2].path,/guide-2.png$/);
      assert.notEqual(recovered.start.path,rec.start.path);
      L.saveBoard(board,saved);
      // Decode the assembled reel and match each outgoing guide to its authored instant.
      const rawFrame=(file,frame)=>execFileSync('ffmpeg',['-v','error','-i',file,'-vf',`select=eq(n\\,${frame}),scale=160:90`,
        '-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);
      const guidePixels=guides.map(g=>rawFrame(path.join(directory,g.path),0));
      for(const [i,frame] of [0,13,36,71].entries()){
        const rendered=rawFrame(result.clip,frame);
        const distances=guidePixels.map(pixels=>pixels.reduce((sum,v,j)=>sum+Math.abs(v-rendered[j]),0));
        assert.equal(distances.indexOf(Math.min(...distances)),i,`guide for video frame ${frame+1}`);
      }
      for(const [index,frame] of [[1,14],[2,37]]){
        const wrongWaypoint=structuredClone(saved);
        wrongWaypoint.SCENES[0].shot.location.staging.camera[index].target=[-4,-1.8,1.1];
        L.saveBoard(board,wrongWaypoint);
        await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),new RegExp('guide frame '+frame+' subject .* is not visible'));
        assert.throws(()=>shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:index+1}),/blender_previz_required/);
      }
      const negativeSpace=structuredClone(saved);
      negativeSpace.SCENES[0].visual.guideFrames[2].picture='Their hands meet in the empty space between them.';
      L.saveBoard(board,negativeSpace);
      await manageLocation({action:'animatic',board,sceneNo:1});
      negativeSpace.SCENES[0].shot.location.staging.camera[2].target=[-4,-1.8,1.1];
      L.saveBoard(board,negativeSpace);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/guide frame 37 subject .* is not visible/);
      const hiddenWrist=structuredClone(saved);
      hiddenWrist.SCENES[0].shot.location.staging.camera[1].target=[0,0,-.73];
      L.saveBoard(board,hiddenWrist);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/guide frame 14 subject giver right hand is not visible/);
      assert.throws(()=>shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:2}),/blender_previz_required/);
      const reaction=structuredClone(saved),reactionShot=reaction.SCENES[0];
      reactionShot.visual.guideFrames[1].picture="The giver's face is centered as he looks up.";
      reactionShot.shot.location.staging.camera[1].target=[-.43,0,1.61];
      L.saveBoard(board,reaction);
      await manageLocation({action:'animatic',board,sceneNo:1});
      const faceRequest=()=>shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:2});
      const faceGuide=readScenes(board).SCENES[0].visual.stagingPreview.waypoints[2];
      assert.equal(faceRequest().refs.find(r=>r.role==='composition').path,faceGuide.path);
      reactionShot.shot.location.staging.camera[1].target=[0,0,-.73];
      L.saveBoard(board,reaction);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/guide frame 14 subject giver face is not visible/);
      assert.throws(faceRequest,/blender_previz_required/);
      const tight=structuredClone(saved),tightShot=tight.SCENES[0],endKey=tightShot.shot.location.staging.camera.at(-1);
      const wording="The dolly lands on a tight close-up of the receiver’s face, centered and filling the frame.";
      const move=tight.STRUCTURE.scenes[0].directionDefaults.cameraMoves[0];
      tightShot.visual.guideFrames[3].picture=wording;
      tightShot.shot.location.staging.landing=wording;move.end=wording;move.target='The receiver';
      endKey.target=[.43,0,1.60];endKey.lensMm=39;
      L.saveBoard(board,tight);
      const closeGuide=()=>shotImageRequest({path:directory,id:'s0001',frame:'start',guideFrame:4});
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/guide frame 72 subject receiver does not match the choker crop/);
      assert.throws(closeGuide,/blender_previz_required/);
      for(const lens of [110,145]){
        endKey.lensMm=lens;L.saveBoard(board,tight);
        await manageLocation({action:'animatic',board,sceneNo:1});
        assert.equal(closeGuide().refs.find(r=>r.role==='composition').path,readScenes(board).SCENES[0].visual.stagingPreview.end.path);
      }
      const partsBoard=structuredClone(saved),extraShot=structuredClone(partsBoard.SCENES[0]);
      extraShot.id='s0099';partsBoard.SCENES.splice(1,0,extraShot);
      const {reviewPartClips}=require('../../skills/storyboard/references/sheet-previz.js');
      const review=(render=false)=>reviewPartClips(partsBoard,directory,[{scope:'1',clip:'combined.mp4'}],false,render)[0].parts;
      const heldPart=structuredClone(saved);
      delete heldPart.SCENES[1].visual.stagingPreview.clip;
      assert.deepEqual(reviewPartClips(heldPart,directory,[{scope:'1',sheets:[{ids:['s0001'],path:'a.png'},{ids:['s0002'],path:'b.png'}]}],false)[0].parts,
        [{ids:['s0001'],clip:rec.clip},{ids:['s0002'],sheet:'b.png',still:saved.SCENES[1].visual.stagingPreview.start.path,moves:[]}]);
      assert.equal(review()[0].clip,undefined);
      const [firstPart,secondPart]=review(true);
      assert.deepEqual(firstPart.ids,['s0001','s0099']);
      assert.deepEqual(secondPart.ids,['s0002']);
      const metadata=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
        '-show_entries','stream=start_time,duration,nb_frames','-of','json',path.resolve(directory,file)])).streams[0];
      assert.deepEqual([firstPart,secondPart].map(p=>{const v=metadata(p.clip);return [+v.start_time,+v.duration,+v.nb_frames];}),[[0,6,144],[0,1,24]]);
      assert.deepEqual(review(),[firstPart,secondPart]);
      const zoom=structuredClone(saved),zoomShot=zoom.SCENES[0],zoomRoute=zoom.STRUCTURE.scenes[0].directionDefaults.cameraMoves[0];
      Object.assign(zoomRoute,{technique:'camera.slow-zoom-in',path:'From a fixed position the lens narrows on the exchange.'});
      const zoomKeys=zoomShot.shot.location.staging.camera,origin=zoomKeys[0].position,focus=zoomKeys[0].target;
      for(const k of zoomKeys){k.position=origin;k.target=focus;k.lensMm=35+20*k.at;}
      L.saveBoard(board,zoom);
      await manageLocation({action:'animatic',board,sceneNo:1});
      assert.doesNotThrow(closeGuide);
      for(const k of zoomKeys){k.position=origin.map((p,i)=>p+.7*k.at*(p-focus[i]));k.lensMm=35+5*k.at;}
      L.saveBoard(board,zoom);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/planned zoom in/);
      assert.throws(closeGuide,/blender_previz_required/);
      for(const [technique,axis,turn,drift] of [['pan-right',0,.32,-.95],['tilt-up',2,.2,-.65]]){
        const rotation=structuredClone(saved),shot=rotation.SCENES[0],route=rotation.STRUCTURE.scenes[0].directionDefaults.cameraMoves[0];
        Object.assign(route,{technique:'camera.'+technique,path:'Turn from a fixed camera station.'});
        const keys=shot.shot.location.staging.camera;
        for(const k of keys){
          k.position=[...origin];k.target=[...focus];k.target[axis]+=turn*k.at;k.lensMm=35;
        }
        L.saveBoard(board,rotation);
        await manageLocation({action:'animatic',board,sceneNo:1});
        assert.doesNotThrow(closeGuide);
        for(const k of keys){k.position[axis]+=drift*k.at;k.target[axis]+=drift*k.at;}
        L.saveBoard(board,rotation);
        await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/planned (pan right|tilt up)/);
        assert.throws(closeGuide,/blender_previz_required/);
      }
      const offTarget=structuredClone(saved),drift=offTarget.SCENES[0];
      drift.shot.location.staging.camera.at(-1).target=[-4,-1.8,1.1];
      L.saveBoard(board,offTarget);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/guide frame 72 subject (case|receiver) is not visible/);
      const landing=()=>shotImageRequest({path:directory,id:drift.id,frame:'start',guideFrame:4});
      assert.throws(landing,/blender_previz_required/);
      const reveal='The lens leaves both people behind and lands on the empty wall.';
      drift.visual.guideFrames[3]={...drift.visual.guideFrames[3],picture:reveal,visibleSubjects:[]};
      drift.shot.location.staging.landing=reveal;
      offTarget.STRUCTURE.scenes[0].directionDefaults.cameraMoves[0].end=reveal;
      L.saveBoard(board,offTarget);
      await manageLocation({action:'animatic',board,sceneNo:1});
      const emptyGuide=landing();
      assert.doesNotMatch(emptyGuide.prompt,/Screen positions from left to right/);
      assert.ok(!emptyGuide.warnings.some(w=>w.what.includes('guide_subject_mismatch')));
      const emptySample=readScenes(board).SCENES[0].visual.stagingPreview.contact.samples.at(-1);
      assert.ok(!emptySample.subjects.giver.inFrame && !emptySample.subjects.receiver.inFrame);
      L.saveBoard(board,saved);
      const withOutro=structuredClone(saved);
      withOutro.SCENES.push({id:'s0003',type:'outro',visual:{video:{clip:'outro.mp4'}}});
      assert.doesNotThrow(()=>L.requireStoryboardPreviz(withOutro,directory));
      const pair=structuredClone(saved),twoShot=pair.SCENES[1];
      twoShot.shot.size='fs';twoShot.shot.angle='eye';twoShot.visual.character=['giver','receiver'];
      twoShot.shot.location.staging.camera=[{at:0,fromShot:true}];
      const centered=L.context(pair,1,directory).camera;
      const shift=(point,dx)=>[point[0]+dx,point[1],point[2]];
      twoShot.shot.location.staging.camera=[key(0,shift(centered.position,1.72),shift(centered.target,1.72),centered.lensMm)];
      L.saveBoard(board,pair);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/giver outside the opening crop/);
      assert.throws(ask,/blender_previz_required/);
      twoShot.shot.location.staging.camera=[key(0,centered.position,centered.target,centered.lensMm)];
      twoShot.shot.location.mustShow=['cabinet'];
      L.saveBoard(board,pair);
      const together=await manageLocation({action:'animatic',board,sceneNo:1});
      const pairOpening=together.shots[1].contact.samples[0].subjects;
      assert.ok(pairOpening.giver.inFrame&&pairOpening.receiver.inFrame);
      assert.equal(together.shots[1].contact.portraitFit,undefined);
      const withLandscape=readScenes(board),portrait=structuredClone(pair);
      portrait.FORMAT='shorts-9x16';
      const vertical=portrait.SCENES[1],scene=portrait.STRUCTURE.scenes[0];
      portrait.SCENES=[vertical];
      delete scene.parts;
      delete scene.directionDefaults;
      scene.videoDirection={durationSeconds:1,emotion:'Suspense.',openingPositions:[]};
      vertical.shot.feel='Apprehension';
      vertical.shot.info='Both hands are on the case.';
      vertical.shot.directedFor=vertical.shot.intentKey=intentKey(vertical);
      vertical.shot.location.camera={...m.cameras.wide,width:360,height:640};
      vertical.shot.location.mustShow=[];
      vertical.shot.location.staging.camera=[{at:0,fromShot:true}];
      const auto=L.context(portrait,0,directory).camera;
      const moveBoard=structuredClone(portrait), moving=moveBoard.SCENES[0];
      moveBoard.STRUCTURE.scenes[0].directionDefaults={cameraMoves:[{pictureBeat:moving.pictureBeat,
        technique:'camera.dolly-in',cue:'The handoff.',target:'the case',amplitude:'micro',scale:1.04}]};
      L.saveBoard(board,moveBoard);
      const moveResult=await manageLocation({action:'animatic',board,sceneNo:1,clips:'moves'});
      assert.ok(moveResult.clip && moveResult.shots[0].clip);
      const defaultResult=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.ok(defaultResult.shots[0].reused && !defaultResult.clip && !defaultResult.shots[0].clip);
      vertical.shot.location.staging.camera=[key(0,auto.position,auto.target,auto.lensMm*1.52)];
      L.saveBoard(board,portrait);
      const adjusted=await manageLocation({action:'animatic',board,sceneNo:1});
      const {portraitFit:fit,samples:measurements}=adjusted.shots[0].contact;
      assert.deepEqual(fit.actors.map(a=>a.id),['giver','receiver']);
      assert.ok(fit.scale<1 && fit.scale>=.67,JSON.stringify(fit));
      assert.ok(Math.abs(fit.scale*fit.limitingSample.extent-.9)<1e-5);
      assert.equal(fit.frames,24);
      const staged=readScenes(board),preview=staged.SCENES[0].visual.stagingPreview;
      const frame=L.shotFrame(staged,0,directory,{manifest:vertical.shot.location.manifest,cast:['giver','receiver'],width:360,height:640});
      assert.ok(measurements.every(s=>Math.abs(s.camera.lensMm-frame.camera.lensMm)<.001));
      vertical.shot.location.staging.camera=[{at:0,fromShot:true}];
      vertical.shot.location.staging.actors[0].sideCropReason='Foreground shoulder crosses the edge.';
      L.saveBoard(board,portrait);
      const cropped=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.deepEqual(cropped.shots[0].contact.portraitFit.actors.map(a=>a.id),['receiver']);
      assert.notEqual(cropped.shots[0].firstFrame,preview.start.path);
      L.saveBoard(board,staged);
      const shotArgs={path:directory,id:vertical.id,frame:'start',prompt:'Two people exchange the case.'};
      const planned=shotImageRequest(shotArgs);
      assert.equal(planned.inputs[0],path.resolve(directory,preview.start.path));
      assert.match(planned.prompt,/five percent/);
      fs.copyFileSync(planned.inputs[0],planned.file);
      assert.throws(()=>recordShotImage(shotArgs,planned),/shot_image_proxy/);
      execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc=s=360x640','-frames:v','1',planned.file]);
      const recorded=recordShotImage(shotArgs,planned);
      assert.ok(recorded.written,JSON.stringify(recorded.findings.filter(f=>f.level==='bad')));
      const pin=readScenes(board).SCENES[0].visual.stagedPictures.start;
      assert.deepEqual([pin.guide,pin.image],[preview.start.sha256,L.fileHash(planned.file)]);
      L.saveBoard(board,withLandscape);
      // A room plate, the staged frame and two pairs of portraits force reference packing.
      const withPlate=readScenes(board);
      fs.writeFileSync(path.join(directory,'room.png'),png);
      withPlate.SB_DOC.locations[0].panels={front:'room.png'};
      L.saveBoard(board,withPlate);
      const togetherPrompt=shotImageRequest({path:directory,id:twoShot.id,frame:'start',prompt:'Two people exchange the case.'}).prompt;
      assert.match(togetherPrompt,/Image 5 is a reference sheet/);
      assert.match(togetherPrompt,/Screen positions from left to right: giver .*facing right.*receiver .*facing left/);
      assert.doesNotMatch(togetherPrompt,/nearest|farthest/);
      assert.match(togetherPrompt,/Set landmarks: cabinet centre/);
      // Deliberate mismatch. Both people are still in frame on the same camera.
      const markedBoard=structuredClone(pair),marked=markedBoard.SCENES[1];
      marked.visual.character=['giver'];
      marked.visual.bystanders=['receiver'];
      marked.visual.guideFrames=[
        {cameraAnchor:'start',triggers:['opening'],visibleSubjects:['giver','case'],picture:'The giver faces right.'},
        {cameraAnchor:'end',triggers:['result'],visibleSubjects:['cabinet'],picture:'The cabinet stands behind the exchange.'}];
      L.saveBoard(board,markedBoard);
      await manageLocation({action:'animatic',board,sceneNo:1});
      const onMark=guideFrame=>shotImageRequest({path:directory,id:marked.id,frame:'start',guideFrame});
      // Both the bystander and the principals survive narrow cast selections.
      // A different camera or a real exit is needed to omit a visible person.
      assert.throws(()=>onMark(1),/spatial_guide_missing start receiver/);
      assert.throws(()=>onMark(2),/spatial_guide_missing end giver.*spatial_guide_missing end receiver/);
      L.saveBoard(board,withPlate);
      twoShot.shot.location.mustShow=[];
      assert.doesNotThrow(ask);
      twoShot.shot.size='cu';twoShot.shot.location.staging.camera=[{at:0,fromShot:true}];
      twoShot.visual.camera.view={mode:'pov',viewerId:'giver',subjectId:'receiver',subjectType:'person',subject:'The receiver',reason:'See the reaction.',crop:'Face and shoulders.'};
      L.saveBoard(board,pair);
      const pov=await manageLocation({action:'animatic',board,sceneNo:1});
      const eyes=pov.shots[1].contact.samples[0].subjects;
      assert.ok(eyes.receiver.inFrame&&!eyes.giver.inFrame);
      const solo=structuredClone(pair),observer=solo.SCENES[1];
      observer.visual.guideFrames=[{cameraAnchor:'start',triggers:['opening'],visibleRegions:[{actor:'receiver',part:'face'}],picture:'The receiver reacts.'}];
      L.saveBoard(board,solo);
      await manageLocation({action:'animatic',board,sceneNo:1});
      const soloRequest=shotImageRequest({path:directory,id:observer.id,frame:'start',guideFrame:1});
      assert.ok(!soloRequest.warnings.some(w=>w.what.includes('guide_subject_mismatch')));
      assert.ok(soloRequest.refs.some(r=>r.id.includes('receiver')) && !soloRequest.refs.some(r=>r.id.includes('giver')));
      const measured=structuredClone(saved),cu=measured.SCENES[1];
      cu.shot.angle='eye';cu.shot.size='cu';
      cu.visual.camera.view={mode:'front',subjectId:'giver',subjectType:'person',subject:'The giver',reason:'Read the reaction.',crop:'Face and shoulders.'};
      cu.shot.location.staging.camera=[{at:0,fromShot:true}];
      const opening=L.context(measured,1,directory).camera;
      L.saveBoard(board,measured);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/opening subject giver is not visible.*receiver/);
      assert.throws(ask,/blender_previz_required/);
      const clear=structuredClone(measured);
      clear.SCENES[1].shot.location.blocking.actors[1].start.position[1]+=.4;
      L.saveBoard(board,clear);
      const clearReel=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.equal(clearReel.shots[1].contact.samples[0].subjects.giver.inFrame,true);
      assert.doesNotThrow(ask);
      L.saveBoard(board,saved);
      const measuredKey=(position,target,lensMm)=>{cu.shot.location.staging.camera=[key(0,position,target,lensMm)];};
      measuredKey([0,-3,1.5],[0,-5,1.5],30);
      assert.throws(()=>L.context(measured,1,directory),/outside the frame/);
      measuredKey(opening.position,opening.target.map((v,i)=>v+(i===1?.05:0)),opening.lensMm);
      assert.doesNotThrow(()=>L.context(measured,1,directory));
      measuredKey(opening.position,opening.target,12);
      assert.throws(()=>L.context(measured,1,directory),/authored crop.*reference position=.*lensMm=/);
      measuredKey(opening.position.map((v,i)=>i===0?2*opening.target[i]-v:v),opening.target,opening.lensMm);
      assert.throws(()=>L.context(measured,1,directory),/wrong side/);
      cu.shot.size='insert';cu.visual.camera.view={mode:'front',subjectId:'case',subjectType:'object',subject:'The case',reason:'Show the exchange.',crop:'The yellow case fills the frame.'};
      cu.shot.location.staging.camera=[{at:0,fromShot:true}];
      assert.deepEqual(L.context(measured,1,directory).camera.target,closing.actors[1].hands[0].keys[0].position);
      const request=ask();
      assert.deepEqual(request.refs.find(r=>r.role==='composition').path,rec.start.path);
      assert.equal(L.reviewAnimatics(saved,path.dirname(board)).length,1);
      for(const change of [
        s=>{s.timeline={...s.timeline,action:'The receiver takes a step back.'};},
        s=>{s.visual.action='The case falls to the floor.';},
        s=>{s.shot.videoDesign={action:'The case falls to the floor.'};},
        s=>{s.visual.props=[];},
        s=>{s.visual.extras='A crowd blocks the exchange.';},
        s=>{s.visual.video={promptSource:{action:'The giver leaves the room.'}};},
        s=>{s.visual.expression={giver:'Crouched with his face hidden.'};},
        s=>{s.visual.locationId='garden';},
        s=>{s.shot.lineCrossing={to:'the opposite side of the counter'};},

      ]){
        const edited=structuredClone(saved);change(edited.SCENES[1]);
        assert.throws(()=>L.requireStoryboardPreviz(edited,directory),/blender_previz_required/);
      }
      const heldBoard=structuredClone(saved);
      heldBoard.STRUCTURE.scenes[0].render={mode:'still_camera',purpose:'detail',reason:'Study the case.'};
      const still=heldBoard.SCENES[0],stillCamera={effect:'hold',target:'The case.',reason:'Read the handover.'};
      still.shot.render={mode:'still_camera',camera:stillCamera};
      const marks=still.shot.location.staging.camera;
      for(const mark of marks)Object.assign(mark,{position:marks[0].position,target:marks[0].target,lensMm:35});
      L.saveBoard(board,heldBoard);
      await manageLocation({action:'animatic',board,sceneNo:1});
      assert.doesNotThrow(ask);
      const changedEffect=readScenes(board);
      changedEffect.SCENES[0].shot.render.camera={...stillCamera,effect:'pull',target:'Both people.'};
      L.saveBoard(board,changedEffect);
      assert.throws(ask,/blender_previz_required/);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/still pull/);
      for(const mark of changedEffect.SCENES[0].shot.location.staging.camera)mark.lensMm=35-10*mark.at;
      L.saveBoard(board,changedEffect);
      const pull=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.equal(pull.shots[0].contact.samples.at(-1).camera.lensMm,25);
      assert.doesNotThrow(ask);
      L.saveBoard(board,saved);
      const missing=path.join(directory,saved.SCENES[1].visual.stagingPreview.start.path);
      const originalOpening=fs.readFileSync(missing);
      fs.unlinkSync(missing);
      assert.throws(ask,/blender_previz_required/);
      fs.copyFileSync(path.join(directory,rec.start.path),request.file);
      assert.throws(()=>recordShotImage({path:directory,id:'s0001',frame:'start'},request),/blender_previz_required/);
      const repaired=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.equal(repaired.shots[0].firstFrame,rec.start.path);
      assert.notEqual(repaired.shots[1].firstFrame,saved.SCENES[1].visual.stagingPreview.start.path);
      assert.doesNotThrow(ask);
      fs.writeFileSync(missing,originalOpening);
      L.saveBoard(board,saved);
      assert.doesNotThrow(ask);
      const stale=structuredClone(saved);
      stale.SCENES[1].shot.size='ws';
      assert.throws(()=>L.requireStoryboardPreviz(stale,path.dirname(board),1),/blender_previz_required/);
      stale.SCENES[1].shot.size=saved.SCENES[1].shot.size;
      stale.STRUCTURE.scenes[0].videoDirection.durationSeconds=4;
      assert.equal(L.reviewAnimatics(stale,path.dirname(board)).length,0);
      L.saveBoard(board,stale);
      assert.throws(ask,/blender_previz_required/);
      L.saveBoard(board,saved);
      const clipBytes=fs.readFileSync(result.clip);
      fs.appendFileSync(result.clip,'changed');
      assert.doesNotThrow(ask);
      assert.equal(L.reviewAnimatics(saved,directory).length,0);
      fs.writeFileSync(result.clip,clipBytes);
      assert.doesNotThrow(ask);
      // A reel and its shot previews written before contact sheets and render keys stay current.
      const legacy=structuredClone(saved);
      delete legacy.SB_DOC.stagingAnimatics[1].sheets;
      for(const shot of legacy.SCENES)delete shot.visual.stagingPreview.renderKey;
      assert.doesNotThrow(()=>L.requireStoryboardPreviz(legacy,directory));
      // Rewording a card asks for the staging again. The same set, camera and blocking keep their rendered frames.
      const reworded=structuredClone(saved);
      reworded.SCENES[1].visual.action='The receiver nods once.';
      L.saveBoard(board,reworded);
      assert.throws(ask,/blender_previz_required/);
      const restaged=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.equal(restaged.clips,'none');
      assert.equal(restaged.clip,undefined);
      assert.ok(restaged.shots.every(r=>!r.clip));
      assert.deepEqual(restaged.shots.map(r=>r.reused),[true,true]);
      assert.ok(Number.isFinite(restaged.shots[0].contact.summary?.maxContactGapMetres));
      assert.equal(restaged.shots[1].firstFrame,saved.SCENES[1].visual.stagingPreview.start.path);
      assert.doesNotThrow(ask);
      L.saveBoard(board,saved);
      const dutch="import bpy, math; from mathutils import Vector; s=bpy.context.scene; s.frame_set(24); c=s.camera; aim=(Vector((.22,-.20,1.15))-c.location).to_track_quat('-Z','Y'); assert abs(aim.rotation_difference(c.rotation_euler.to_quaternion()).angle-math.radians(10))<.001; assert c.data.lens==48";
      execFileSync(blenderBin,['-b',path.resolve(path.dirname(board),saved.SCENES[1].visual.stagingPreview.blend),'--python-exit-code','1','--python-expr',dutch]);
      const py="import bpy; s=bpy.context.scene; s.frame_set(37); assert s.camera.name=='location-camera'; assert abs(s.camera.location.x+.6)<.03; assert not any(m.camera for m in s.timeline_markers)";
      execFileSync(blenderBin,['-b',path.resolve(path.dirname(board),rec.blend),'--python-exit-code','1','--python-expr',py]);
      const model=path.join(path.dirname(registered.manifest),'source.blend'),size=fs.statSync(model).size;
      fs.appendFileSync(model,'changed');
      assert.throws(()=>L.shotFrame(saved,0,path.dirname(board),{manifest:saved.SCENES[0].shot.location.manifest,cast:[],width:640,height:360}),/Changed sheet/);
      fs.truncateSync(model,size);

      // autoVersion deduplicates identical recipes regardless of requested version and allocates the next free slot for distinct recipes.
      assert.ok(Number.isFinite(registered.landmarks?.crownZ));
      const reusedAuto=await manageLocation({action:'sheet_asset',assetRoot,autoVersion:true,asset:{...character,version:99}});
      assert.equal(reusedAuto.reused,true);
      assert.equal(reusedAuto.version,1);
      assert.equal(reusedAuto.sha256,registered.sha256);
      const allocatedAuto=await manageLocation({action:'sheet_asset',assetRoot,autoVersion:true,asset:{...character,version:1,widthScale:.92}});
      assert.equal(allocatedAuto.reused,false);
      assert.equal(allocatedAuto.version,2);

      // Kneeling boneKeys, IK-chain guard, opening guide without cameraAnchor and per-key grip handover work together in Blender.
      const crouchBoard=structuredClone(saved);
      delete crouchBoard.STRUCTURE.scenes[0].parts;
      delete crouchBoard.STRUCTURE.scenes[0].directionDefaults;
      crouchBoard.STRUCTURE.scenes[0].videoDirection={durationSeconds:1,emotion:'Focus.',openingPositions:[]};
      const crouchShot=crouchBoard.SCENES[1];
      crouchBoard.SCENES=[crouchShot];
      crouchShot.shot.size='mcu';
      crouchShot.shot.angle='eye';
      crouchShot.visual.character=['giver'];
      crouchShot.visual.props=['case'];
      crouchShot.visual.camera.view={mode:'front',subjectId:'giver',subjectType:'person',subject:'The giver',reason:'Kneeling.',crop:'Chest and face.'};
      crouchShot.visual.guideFrames=[{triggers:['opening'],visibleRegions:[{actor:'giver',part:'face'}],picture:'The crouched giver holds the case.'}];
      crouchShot.shot.location.blocking.actors[1].start.position=[2.2,1.2,0];
      crouchShot.shot.location.staging.camera=[{at:0,fromShot:true}];
      const standingCam=L.context(crouchBoard,0,directory).camera;
      const giverStaged=crouchShot.shot.location.staging.actors.find(a=>a.id==='giver');
      giverStaged.hands=[{side:'right',keys:[wrist(0,[-.34,-.18,.94]),wrist(.5,[-.28,-.18,.96]),wrist(1,[-.28,-.18,.96])]}];
      giverStaged.boneKeys=[{bone:'forearm.R',keys:[{at:0,rotationDeg:[15,0,0]}]}];
      L.saveBoard(board,crouchBoard);
      await assert.rejects(manageLocation({action:'animatic',board,sceneNo:1}),/IK chain bone 'forearm\.R'/);

      giverStaged.boneKeys=[
        {bone:'hips',keys:[{at:0,location:[0,0,-.45]},{at:1,location:[0,0,-.45]}]},
        {bone:'spine',keys:[{at:0,rotationDeg:[10,0,0]},{at:1,rotationDeg:[14,0,0]}]},
      ];
      crouchShot.shot.location.staging.props=[{id:'case',version:1,keys:[
        {at:0,space:'hand',actor:'giver',side:'right',grip:[0,0,.04]},
        {at:.5,space:'hand',actor:'giver',side:'right',grip:[0,0,.09],rotationDeg:[0,0,25]},
      ]}];
      const crouchedCam=L.context(crouchBoard,0,directory).camera;
      assert.ok(standingCam.target[2]-crouchedCam.target[2]>.35,`standing=${standingCam.target[2]} crouched=${crouchedCam.target[2]}`);
      L.saveBoard(board,crouchBoard);
      const crouched=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.equal(crouched.shots[0].contact.samples[0].subjects.giver.inFrame,true);
      assert.equal(crouched.shots[0].contact.contacts.length,1);
      assert.ok(crouched.shots[0].contact.contacts[0].rotationGapDeg>20,JSON.stringify(crouched.shots[0].contact.contacts[0]));

      // A trunk that leans back carries the head off the floor mark. The derived close-up and the words for the picture follow it.
      giverStaged.boneKeys=[{bone:'hips',keys:[0,1].map(at=>({at,location:[0,0,-.45],rotationDeg:[-50,0,0]}))}];
      giverStaged.hands=[];
      crouchShot.shot.location.staging.props=[];
      crouchShot.visual.props=[];
      crouchShot.shot.size='cu';
      L.saveBoard(board,crouchBoard);
      const reclined=await manageLocation({action:'animatic',board,sceneNo:1});
      const leaning=reclined.shots[0].contact.samples[0].subjects.giver;
      assert.equal(leaning.inFrame,true);
      const placed=L.shotFrame(readScenes(board),0,directory,{manifest:crouchShot.shot.location.manifest,cast:['giver'],size:'cu',angle:'eye',width:360,height:640}).placement;
      const [,across,down]=placed.match(/head (\d+)% across from the left, (\d+)% down/).map(Number);
      assert.ok(Math.hypot(across-100*leaning.xy[0],down-100*(1-leaning.xy[1]))<15,`${placed} measured=${leaning.xy}`);
      // The full figure keeps both the feet and the displaced head, so its own camera passes the opening check.
      crouchShot.shot.size='fs';
      const {position,target,lensMm}=L.context(crouchBoard,0,directory).camera;
      crouchShot.shot.location.staging.camera=[{at:0,position,target,lensMm}];
      assert.doesNotThrow(()=>L.context(crouchBoard,0,directory));
      L.saveBoard(board,saved);
      if(process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT)console.log('Sheet animatic:',result.clip);
    } finally {if(!process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT)fs.rmSync(dir,{recursive:true,force:true});}
  });

test('the apparent direction at each edge of a wide frame accounts for perspective',()=>{
  const camera={position:[0,0,1.55],target:[0,3,1.55],lensMm:24,width:1280,height:720};
  const actors=[-2,2].map((x,i)=>({id:'person'+i,height:1.7,position:[x,3,0],rotationZDeg:0}));
  const [left,right]=L.screenPeople(camera,actors,actors.map(a=>a.id));
  assert.match(left.body,/facing screen-left/);
  assert.match(right.body,/facing screen-right/);
});

test('schema, camera diagnostics, cut continuity and contact summaries cover boneKeys, per-key grip and autoVersion',()=>{
  const {checkCamera,summarizeContact}=require('../../skills/storyboard/references/sheet-previz.js');
  const asset={kind:'character',id:'hero',version:1,height:1.7,color:'#dd8844'};
  assert.equal(locationSchema.safeParse({action:'sheet_asset',assetRoot:'/tmp/assets',autoVersion:true,asset}).success,true);
  assert.equal(locationSchema.safeParse({action:'bind',autoVersion:true}).success,false);
  const baseStaging={cue:'Sit.',landing:'Seated.',camera:[{at:0,fromShot:true}],
    actors:[{id:'hero',version:1,boneKeys:[{bone:'hips',keys:[{at:0,location:[0,0,-.4]}]}]}],
    props:[{id:'cup',version:1,keys:[{at:0,space:'hand',actor:'hero',side:'right',grip:[0,0,.04]}]}]};
  assert.equal(locationSchema.safeParse({action:'bind',staging:baseStaging}).success,true);
  const visibleTrack=structuredClone(baseStaging);
  visibleTrack.props[0].visibility=[{at:0,visible:false},{at:.5,visible:true},{at:.75,visible:false}];
  assert.equal(locationSchema.safeParse({action:'bind',staging:visibleTrack}).success,true);
  visibleTrack.props[0].visibility[0].visible='false';
  assert.equal(locationSchema.safeParse({action:'bind',staging:visibleTrack}).success,false);
  const emptyBone=structuredClone(baseStaging);
  emptyBone.actors[0].boneKeys[0].keys=[{at:0}];
  assert.equal(locationSchema.safeParse({action:'bind',staging:emptyBone}).success,false);
  const worldGrip=structuredClone(baseStaging);
  worldGrip.props[0].keys=[{at:0,space:'world',position:[0,0,.8],grip:[0,0,.04]}];
  assert.equal(locationSchema.safeParse({action:'bind',staging:worldGrip}).success,false);

  // Camera direction diagnostics include measured travel/forward/yaw/lens values.
  assert.throws(
    ()=>checkCamera(
      {directionDefaults:{cameraMoves:[{pictureBeat:'b1',technique:'camera.dolly-in',cue:'In.',target:'hero',path:'Push in.',end:'Closer.'}]}},
      {id:'s0001',scene:1,pictureBeat:'b1',shot:{size:'ms',angle:'eye',render:{mode:'generated_video'}}},
      [{at:0,position:[0,-4,1.4],target:[0,0,1.4],lensMm:35},{at:1,position:[0,-5,1.4],target:[0,0,1.4],lensMm:35}],
    ),
    /travel=1\.000m.*forward=-1\.000m.*lens=35\.0->35\.0mm/,
  );

  // Cut continuity compares final poses version, boneKeys endpoints and effective per-key grip.
  const blk=blocking();
  delete blk.actors[0].end;
  const mkCtx=staging=>({
    s:{shot:{}},
    m:spec,
    sheetModels:[{kind:'prop',id:'cup',version:1,recipe:{grip:[0,0,.05]}}],
    b:{id:spec.id,stateId:'day',continuityGroup:'g1',blocking:blk,staging},
    camera:{position:[0,-4,1.5],target:[0,0,1.2],lensMm:35,width:1280,height:720},
  });
  const shotA=mkCtx({
    actors:[
      {id:'A',version:1,poses:[{at:.6,version:2}],boneKeys:[{bone:'hips',keys:[{at:0,location:[0,0,0]},{at:1,location:[0,0,-.4]}]}]},
      {id:'B',version:1},
    ],
    props:[{id:'cup',version:1,keys:[{at:0,space:'hand',actor:'A',side:'right',grip:[0,0,.08]}]}],
  });
  const shotBMatch=mkCtx({
    actors:[
      {id:'A',version:2,boneKeys:[{bone:'hips',keys:[{at:0,location:[0,0,-.4]}]}]},
      {id:'B',version:1},
    ],
    props:[{id:'cup',version:1,keys:[{at:0,space:'hand',actor:'A',side:'right',grip:[0,0,.08]}]}],
  });
  assert.deepEqual(C.continuityIssues(shotA,shotBMatch),[]);
  shotA.b.staging.props[0].visibility=[{at:0,visible:false},{at:.5,visible:true},{at:1,visible:false}];
  assert.ok(C.continuityIssues(shotA,shotBMatch).some(msg=>/cup: prop visibility changes at cut/.test(msg)));
  shotBMatch.b.staging.props[0].visibility=[{at:0,visible:false}];
  assert.deepEqual(C.continuityIssues(shotA,shotBMatch),[]);

  const shotBMismatch=mkCtx({
    actors:[
      {id:'A',version:1,boneKeys:[{bone:'hips',keys:[{at:0,location:[0,0,0]}]}]},
      {id:'B',version:1},
    ],
    props:[{id:'cup',version:1,keys:[{at:0,space:'hand',actor:'A',side:'right'}]}],
  });
  const issues=C.continuityIssues(shotA,shotBMismatch);
  assert.ok(issues.some(msg=>/A: staged character or sheet version changes at cut/.test(msg)),JSON.stringify(issues));
  assert.ok(issues.some(msg=>/A: bone pose hips jumps at cut/.test(msg)),JSON.stringify(issues));
  assert.ok(issues.some(msg=>/cup: prop placement or gripping hand changes at cut/.test(msg)),JSON.stringify(issues));

  // Contact summary rolls up wrist IK error, contact gaps and in-frame blockers.
  const summary=summarizeContact({
    contacts:[{prop:'cup',frame:12,gapMetres:.012},{prop:'cup',frame:24,gapMetres:.031}],
    samples:[
      {frame:1,wristErrorMetres:{'A:right':.004},subjects:{A:{inFrame:true,blockedBy:'desk'},B:{inFrame:false,blockedBy:'wall'},
        ward:{visible:false,inFrame:true,blockedBy:'desk'}}},
      {frame:12,wristErrorMetres:{'A:right':.019},subjects:{A:{inFrame:true,blockedBy:'desk'},B:{inFrame:true,blockedBy:null}}},
    ],
  });
  assert.deepEqual(summary,{
    maxWristErrorMetres:.019,
    wristMeasurementCount:2,
    maxContactGapMetres:.031,
    contactCount:2,
    blockedSubjects:[{subject:'A',blockedBy:'desk',count:2,firstFrame:1,lastFrame:12}],
  });
});

test('sheetCamera picks the primary room camera and placePanel enforces real panels on wholeSetVersion 1 boards',t=>{
  const home={site:{kind:'home',zones:[{id:'approach',kind:'approach'},{id:'living',kind:'living'}]},
    cameras:{'approach-front':{},'approach-back':{},'living-front':{},'living-back':{}}};
  assert.equal(L.sheetCamera(home),'living-front');
  const restaurant={site:{kind:'restaurant',zones:[{id:'approach',kind:'approach'},{id:'main-dining',kind:'dining'}]},
    cameras:{'approach-front':{},'main-dining-front':{},'main-dining-back':{}}};
  assert.equal(L.sheetCamera(restaurant),'main-dining-front');
  assert.equal(L.sheetCamera({cameras:{wide:{},close:{}}}),'wide');

  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-panel-gate-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const rev=path.join(dir,'site','v1'),lookDir=path.join(rev,'look'),board=path.join(dir,'board');
  fs.mkdirSync(lookDir,{recursive:true});fs.mkdirSync(board,{recursive:true});
  const surveyFile=path.join(board,'survey-copy.png'),guideFile=path.join(board,'stage-start.png'),photoFile=path.join(board,'real.png'),lookFile=path.join(lookDir,'open.png');
  fs.writeFileSync(surveyFile,'grey-survey');fs.writeFileSync(guideFile,'grey-guide');fs.writeFileSync(photoFile,'real-photo');fs.writeFileSync(lookFile,'blender-look');
  const set={manifest:path.relative(board,path.join(rev,'location.json')),survey:[L.fileHash(surveyFile)],start:{path:'stage-start.png',sha256:L.fileHash(guideFile)}};
  const v1={STORY:{wholeSetVersion:1}},legacy={STORY:{}};
  assert.deepEqual(L.placePanel(v1,board,set,{file:undefined,zone:'living',limit:4}),{status:'missing',refuse:true});
  assert.deepEqual(L.placePanel(v1,board,set,{file:'survey-copy.png',zone:'living',limit:4}),{status:'survey',refuse:true});
  assert.deepEqual(L.placePanel(v1,board,set,{file:'stage-start.png',zone:'living',limit:4}),{status:'survey',refuse:true});
  assert.deepEqual(L.placePanel(v1,board,set,{file:path.relative(board,lookFile),zone:'living',limit:4}),{status:'look',refuse:false});
  assert.deepEqual(L.placePanel(v1,board,set,{file:'real.png',zone:'living',limit:4}),{status:'photo',refuse:false});
  assert.deepEqual(L.placePanel(legacy,board,set,{file:undefined,zone:'living',limit:4}),{status:'missing',refuse:false});
  assert.deepEqual(L.placePanel(legacy,board,set,{file:'survey-copy.png',zone:'living',limit:4}),{status:'survey',refuse:false});
  assert.deepEqual(L.placePanel(v1,board,set,{file:undefined,zone:'kitchen',limit:4}),{status:'missing',refuse:true});
  assert.deepEqual(L.placePanel(v1,board,set,{file:undefined,zone:'living',limit:1}),{status:'missing',refuse:false});
});

test('per-shot v2 animatic merges disjoint board updates, preserves stills, and cleans up on same-shot head_moved',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-parallel-animatic-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const prevBlender=process.env.BLENDER;
  t.after(()=>{if(prevBlender===undefined)delete process.env.BLENDER;else process.env.BLENDER=prevBlender;});
  const asset=path.join(dir,'set');fs.mkdirSync(asset,{recursive:true});
  const m=structuredClone(spec);m.assets={};
  for(const [k,n] of [['blend','source.blend'],['glb','preview.glb']]){fs.writeFileSync(path.join(asset,n),k);m.assets[k]={path:n,sha256:L.fileHash(path.join(asset,n))};}
  const manifest=path.join(asset,'location.json');fs.writeFileSync(manifest,JSON.stringify(m));
  const boardDir=path.join(dir,'storyboard');fs.mkdirSync(boardDir,{recursive:true});
  const board=path.join(boardDir,'scenes.js');
  const tinyPng=png;
  const makeShot=(id,text)=>({id,scene:1,duration:2,summary:text,narration:[],
    moments:[{id:'m1',visible:text,pictureNeed:'opening',referenceUse:'composition'}],
    shot:{size:'ms',angle:'eye',render:{mode:'generated_video'},cameraWork:{id:'camera.static',reason:'Hold.'},
      location:{id:m.id,revision:m.revision,manifest:path.relative(boardDir,manifest),manifestSha256:L.fileHash(manifest),stateId:'day',cameraId:'wide',mustShow:[],
        staging:{cue:text,landing:text,camera:[{at:0,position:[0,-4,1.5],target:[0,0,1.1],lensMm:35}],actors:[],props:[],pins:[]}}},
    visual:{character:[],frames:{mode:'reference'},camera:{movement:'static'}}});
  const win={FORMAT:'youtube-long-16x9',STORY:{shotVideoVersion:2,language:'en'},
    STRUCTURE:{scenes:[{no:1,locationId:m.id,render:{mode:'generated_video'}}]},
    SCENES:[makeShot('s0001','First hold.'),makeShot('s0002','Second hold.')]};
  L.saveBoard(board,win);
  const modeFile=path.join(dir,'hook-mode');
  const fake=path.join(dir,'fake-blender');
  const ffmpegReal='ffmpeg';
  fs.writeFileSync(fake,`#!/usr/bin/env node
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const job=JSON.parse(fs.readFileSync(process.argv.at(-1),'utf8'));
fs.mkdirSync(job.output,{recursive:true});
const png=Buffer.from(${JSON.stringify(tinyPng.toString('base64'))},'base64');
if(!job.videoOnly){
  for(const n of ['start','middle','end'])fs.writeFileSync(path.join(job.output,n+'.png'),png);
  fs.writeFileSync(path.join(job.output,'previz.blend'),'blend');
  fs.writeFileSync(path.join(job.output,'staging.json'),JSON.stringify({version:1,frames:job.frameEnd,samples:[],contacts:[]}));
}
if(job.clip){
  execFileSync(${JSON.stringify(ffmpegReal)},['-nostdin','-v','error','-y','-f','lavfi','-i','color=c=gray:s=64x36:r=24:d=0.5','-c:v','libx264','-pix_fmt','yuv420p',path.join(job.output,'previz.mp4')]);
}
const mode=fs.existsSync(${JSON.stringify(modeFile)})?fs.readFileSync(${JSON.stringify(modeFile)},'utf8').trim():'';
if(mode==='disjoint'){
  const p=${JSON.stringify(board)};
  fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('Second hold.','Second edited concurrently.'));
}else if(mode==='same-shot'){
  const p=${JSON.stringify(board)};
  fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('First hold.','First mutated mid-render.'));
}
`,{mode:0o755});
  process.env.BLENDER=fake;
  // 1. Render stills first for s0001 (default clips:'none', skipHtml:true).
  const stills=await manageLocation({action:'animatic',board,shotId:'s0001',skipHtml:true});
  assert.equal(stills.reviewPage,undefined);
  assert.equal(stills.shots[0].clip,undefined);
  const originalStart=stills.shots[0].firstFrame;
  // 2. Render s0001 clip while another session edits s0002 concurrently: merges cleanly and preserves s0001 stills.
  fs.writeFileSync(modeFile,'disjoint');
  const movie=await manageLocation({action:'animatic',board,shotId:'s0001',clips:'all',skipHtml:true});
  assert.equal(movie.shots[0].firstFrame,originalStart);
  assert.ok(movie.shots[0].clip && fs.existsSync(path.join(boardDir,movie.shots[0].clip)));
  const merged=readScenes(board);
  assert.equal(merged.SCENES[1].summary,'Second edited concurrently.');
  assert.equal(merged.SCENES[0].visual.stagingPreview.start.path,originalStart);
  assert.equal(merged.SCENES[0].visual.stagingPreview.clip,movie.shots[0].clip);
  assert.ok(JSON.parse(fs.readFileSync(path.join(path.dirname(movie.clip),'animatic.json'),'utf8')).shots[0].clipSha256);
  // 3. Same-shot concurrent mutation fails closed with head_moved and leaves no orphan folders behind.
  fs.writeFileSync(modeFile,'same-shot');
  // Force a fresh render by changing fps from 24 to 30.
  const dirsBefore=new Set([...fs.readdirSync(boardDir),...fs.readdirSync(path.join(boardDir,'locations'))]);
  await assert.rejects(()=>manageLocation({action:'animatic',board,shotId:'s0001',clips:'all',fps:30,skipHtml:true}),/head_moved/);
  const dirsAfter=new Set([...fs.readdirSync(boardDir),...fs.readdirSync(path.join(boardDir,'locations'))]);
  assert.deepEqual([...dirsAfter].sort(),[...dirsBefore].sort());
  assert.equal(readScenes(board).SCENES[0].summary,'First mutated mid-render.');
});

test('explicit view bearings tighten tolerance to 22.5° and OTS cameras must keep the foreground observer behind the lens',()=>fixture(f=>{
  const s=f.win.SCENES[0];
  s.scene=1;
  s.shot={size:'ms',angle:'eye',render:{mode:'generated_video'}};
  const hero={id:'hero',height:1.7,color:'#112233',start:{position:[0,0,0],rotationZDeg:0}};
  const bind=(actors,camera)=>L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',blocking:{actors},
    staging:{camera,cue:'Turn.',landing:'Hold.',actors:[],props:[]}});

  // Explicit view.mode bearing: 15° passes, 30° fails with max=22.5.
  s.visual={character:['hero'],camera:{view:{mode:'front',subject:'Hero',subjectId:'hero',reason:'Read the reaction.',crop:'Waist up.'}}};
  bind([hero],[{at:0,fromShot:true}]);
  const ref=L.context(f.win,0,f.boardDir).camera;
  const rotate=deg=>{
    const rad=deg*Math.PI/180,[x,y]=ref.position.map((p,i)=>p-ref.target[i]);
    return [ref.target[0]+x*Math.cos(rad)-y*Math.sin(rad),ref.target[1]+x*Math.sin(rad)+y*Math.cos(rad),ref.position[2]];
  };
  assert.doesNotThrow(()=>bind([hero],[{at:0,position:rotate(15),target:ref.target,lensMm:ref.lensMm}]));
  assert.throws(()=>bind([hero],[{at:0,position:rotate(30),target:ref.target,lensMm:ref.lensMm}]),/\[bearing\].*max=22\.5/);

  // Legacy backgroundView without explicit view.mode keeps the 45° tolerance.
  s.visual={character:['hero'],camera:{backgroundView:'front'}};
  assert.doesNotThrow(()=>bind([hero],[{at:0,position:rotate(30),target:ref.target,lensMm:ref.lensMm}]));

  // OTS foreground check: behind-shoulder passes, past-observer triggers [ots_foreground].
  const observer={id:'mina',height:1.7,color:'#d0342c',start:{position:[-1,0,0],rotationZDeg:90,gazeTarget:'jun'}};
  const subject={id:'jun',height:1.7,color:'#2c7bd0',start:{position:[1,0,0],rotationZDeg:-90,gazeTarget:'mina'}};
  s.visual={character:['jun'],camera:{view:{mode:'ots',viewerId:'mina',subjectId:'jun',subject:'Jun',reason:'See the reply.',crop:'Waist up.'}}};
  bind([observer,subject],[{at:0,fromShot:true}]);
  const otsRef=L.context(f.win,0,f.boardDir).camera;
  assert.doesNotThrow(()=>bind([observer,subject],[{at:0,position:otsRef.position,target:otsRef.target,lensMm:otsRef.lensMm}]));
  assert.throws(
    ()=>bind([observer,subject],[{at:0,position:[-.8,otsRef.position[1],otsRef.position[2]],target:otsRef.target,lensMm:otsRef.lensMm}]),
    /\[ots_foreground\] places the camera past mina's shoulder/,
  );
}));

test('OTS targets set objects and detail points, and POV honors view.target and explicit visual.camera.lensMm',()=>fixture(f=>{
  const m=structuredClone(spec);
  m.objects=m.objects.filter(o=>o.role!=='wall');
  const observer=mina({position:[-1,0,0],rotationZDeg:90});
  const toolbox=m.objects.find(o=>o.id==='toolbox');

  // OTS targeting a set object subjectId places camera behind observer's shoulder aimed at the object.
  const objOts=L.shotCamera(m,{stateId:'day',actors:[observer],cast:[],size:'ms',angle:'eye',width:960,height:540,
    view:{mode:'ots',viewerId:'mina',subjectId:'toolbox',subjectType:'object',subject:'Toolbox',reason:'Inspect',crop:'Blue tool chest over Mina’s shoulder'}}).camera;
  assert.deepEqual(objOts.target,toolbox.position);
  assert.ok(objOts.position[0]<observer.position[0]&&objOts.position[1]<observer.position[1],'behind Mina along the toolbox sightline');
  assert.ok(Math.abs(objOts.position[2]-observer.height*.95)<.01);

  // POV targeting view.target aims at the explicit point and fits its span; explicit lensMm overrides the fit/default.
  const detailPoint=[.5,.4,1.15];
  const povTargetView={mode:'pov',viewerId:'mina',subject:'The latch',reason:'Check the seal',crop:'Latch in view',target:{point:detailPoint,span:.25}};
  const otsTargetView={mode:'ots',viewerId:'mina',subjectId:'toolbox',subject:'The latch',reason:'Check over shoulder',crop:'Latch over shoulder',target:{point:detailPoint,span:.25}};
  const povTarget=L.shotCamera(m,{stateId:'day',actors:[observer],cast:[],size:'ms',angle:'eye',width:960,height:540,view:povTargetView}).camera;
  assert.deepEqual(povTarget.target,detailPoint);
  assert.ok(Math.hypot(povTarget.position[0]-observer.position[0],povTarget.position[1]-observer.position[1])<.35);
  assert.notEqual(povTarget.lensMm,35);
  const otsTarget=L.shotCamera(m,{stateId:'day',actors:[observer],cast:[],size:'ms',angle:'eye',width:960,height:540,view:otsTargetView}).camera;
  assert.deepEqual(otsTarget.target,detailPoint);
  assert.ok(otsTarget.position[0]<observer.position[0]);

  // POV within 30cm of target stays between eye and target without flipping backward.
  const closePoint=[observer.position[0]+.18,observer.position[1],observer.height*.93];
  const closePov=L.shotCamera(m,{stateId:'day',actors:[observer],cast:[],size:'ecu',angle:'eye',width:960,height:540,
    view:{mode:'pov',viewerId:'mina',subject:'Close note',reason:'Read',crop:'Note fills frame',target:{point:closePoint,span:.15}}}).camera;
  assert.ok(closePov.position[0]>observer.position[0]&&closePov.position[0]<closePoint[0],'camera stays between observer eye and close target');

  // Object OTS respects shot.size scale (ws wider than cu) and non-geometric perspective emits a warning.
  const closeObs=mina({position:[.2,.5,0],rotationZDeg:90});
  const wsObj=L.shotCamera(m,{stateId:'day',actors:[closeObs],cast:[],size:'ws',angle:'eye',width:960,height:540,
    view:{mode:'ots',viewerId:'mina',subjectId:'toolbox',subjectType:'object',subject:'Toolbox',reason:'Context',crop:'Wide over shoulder'}}).camera;
  const cuObj=L.shotCamera(m,{stateId:'day',actors:[closeObs],cast:[],size:'cu',angle:'eye',width:960,height:540,
    view:{mode:'ots',viewerId:'mina',subjectId:'toolbox',subjectType:'object',subject:'Toolbox',reason:'Detail',crop:'Close over shoulder'}}).camera;
  assert.ok(cuObj.lensMm>wsObj.lensMm,`cu lens (${cuObj.lensMm}) should be tighter than ws (${wsObj.lensMm})`);
  const refl=L.shotCamera(m,{stateId:'day',actors:[observer],cast:['mina'],size:'ms',angle:'eye',width:960,height:540,
    view:{mode:'front',perspective:'reflection',perspectiveDetail:'bathroom mirror',subjectId:'mina',subject:'Mina',reason:'Self check',crop:'Waist up in mirror'}});
  assert.ok(refl.warnings.some(w=>/perspective reflection/.test(w)));

  // POV honors explicit visual.camera.lensMm (clamped to 12..135) and defaults to 35 when omitted.
  const s=f.win.SCENES[0];
  s.scene=1;
  s.shot={size:'ms',angle:'eye',render:{mode:'generated_video'}};
  const povView={mode:'pov',viewerId:'mina',subjectId:'jun',subject:'Jun',reason:'See Jun enter',crop:'Jun waist-up'};
  const actors=[{id:'mina',height:1.7,color:'#d0342c',start:{position:[-1,0,0],rotationZDeg:90,gazeTarget:'jun'}},
    {id:'jun',height:1.7,color:'#2c7bd0',start:{position:[1,0,0],rotationZDeg:-90,gazeTarget:'mina'}}];
  const stagePov=lensMm=>{
    s.visual={character:['jun'],camera:{view:povView,...(lensMm===undefined?{}:{lensMm})}};
    L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:'wide',blocking:{actors},
      staging:{camera:[{at:0,fromShot:true}],cue:'Look.',landing:'Hold.',actors:[],props:[]}});
    return L.context(f.win,0,f.boardDir).camera.lensMm;
  };
  assert.equal(stagePov(undefined),35);
  assert.equal(stagePov(24),24);
  assert.equal(stagePov(8),12);
  assert.equal(stagePov(200),135);

  // shotCamera offsets target horizontally for asymmetric framing and tightens headroom for oppressive/tight MCU.
  const actor=mina({position:[0,0,0],rotationZDeg:0});
  const centered=L.shotCamera(m,{stateId:'day',actors:[actor],cast:['mina'],size:'mcu',angle:'eye',width:960,height:540}).camera;
  const shortRight=L.shotCamera(m,{stateId:'day',actors:[actor],cast:['mina'],size:'mcu',angle:'eye',width:960,height:540,
    framing:{balance:'short_sided',subjectPlacement:{horizontal:'far-right'},leadRoom:{state:'short-sided'},headroom:'oppressive'}}).camera;
  const measCenter=L.screenPeople({...centered,width:960,height:540},[actor],['mina'])[0];
  const measRight=L.screenPeople({...shortRight,width:960,height:540},[actor],['mina'])[0];
  assert.ok(Math.abs(measCenter.across-50)<=5,`default centered camera places actor near 50% across (got ${measCenter.across})`);
  assert.ok(measRight.across>=70,`far-right framing places actor right of 70% across (got ${measRight.across})`);
  assert.ok(measRight.down<measCenter.down,`oppressive headroom places head closer to top edge (${measRight.down} < ${measCenter.down})`);
}));

test('aimLandmarkToScreen solves exact rolled projection and 16:9 fromShot honors shot.composition while 9:16 stays untouched',()=>fixture(f=>{
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
  function projectRolled(cam,pt){
    const f=norm(sub(cam.target,cam.position));
    const r0=norm(cross(f,[0,0,1])),u0=cross(r0,f);
    const phi=(cam.rollDeg||0)*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi);
    const r=r0.map((v,i)=>v*c+u0[i]*s),u=u0.map((v,i)=>v*c-r0[i]*s);
    const v=sub(pt,cam.position),z=dot(v,f);
    const tanH=18/cam.lensMm,tanV=tanH*cam.height/cam.width;
    return [0.5+dot(v,r)/(2*z*tanH),0.5-dot(v,u)/(2*z*tanV)];
  }
  const baseCam={position:[0,-4,2.2],target:[0,0,1.5],lensMm:35,width:960,height:540,rollDeg:14};
  const landmark=[0.3,0.2,1.5];
  for(const [wx,wy] of [[0.18,0.45],[0.82,0.30]]){
    const target=L.aimLandmarkToScreen(baseCam,landmark,wx,wy);
    assert.ok(Array.isArray(target));
    const [gx,gy]=projectRolled({...baseCam,target},landmark);
    assert.ok(Math.abs(gx-wx)<1e-3,`x mismatch ${gx} vs ${wx}`);
    assert.ok(Math.abs(gy-wy)<1e-3,`y mismatch ${gy} vs ${wy}`);
  }

  // 16:9 single-subject fromShot applies shot.composition and derived micro-dolly preserves the off-center screen ray.
  f.m.cameras.portrait={...f.m.cameras.wide,width:540,height:960};
  fs.writeFileSync(f.manifest,JSON.stringify(f.m));
  const s=f.win.SCENES[0];
  s.scene=1;
  const comp={mode:'intentional',subject:'mina',subjectKind:'face',position:'far-left',eyeHeight:0.42,headroom:'tight',lookRoom:'none',movement:'stationary',leadRoom:'none',reason:'Isolate her against the left edge'};
  const actor={id:'mina',height:1.7,color:'#d0342c',start:{position:[0,0,0],rotationZDeg:0}};
  const eyePt=[0,0,1.7*0.93];
  const stage=(format,composition,cameraWork)=>{
    f.win.FORMAT=format;
    s.shot={size:'mcu',angle:'eye',render:{mode:'generated_video'},...(composition?{composition}:{}),...(cameraWork?{cameraWork}:{})};
    s.visual={character:['mina'],camera:{view:{mode:'front',subjectId:'mina',subject:'Mina',reason:'Tension',crop:'Chest up'}}};
    L.bind(f.win,0,f.boardDir,{manifest:f.manifest,stateId:'day',cameraId:format.includes('9x16')?'portrait':'wide',blocking:{actors:[actor]},
      staging:{camera:[{at:0,fromShot:true}],cue:'Hold.',landing:'Hold.',actors:[],props:[]}});
    return L.context(f.win,0,f.boardDir).camera;
  };
  const cam16Plain=stage('youtube-long-16x9',null,null);
  const cam16Comp=stage('youtube-long-16x9',comp,null);
  assert.notDeepEqual(cam16Comp.target,cam16Plain.target);
  const [x16]=projectRolled(cam16Comp,eyePt);
  assert.ok(Math.abs(x16-0.22)<0.01,`expected far-left x~0.22, got ${x16}`);

  // Derived micro-dolly shifts both position and target to keep Mina on the far-left ray.
  const cam16Dolly=stage('youtube-long-16x9',comp,{technique:'camera.dolly-in',amplitude:'micro',scale:1.08,cue:'Breathe.',target:'mina'});
  assert.ok(cam16Dolly.end);
  const [x16End]=projectRolled({...cam16Dolly,position:cam16Dolly.end.position,target:cam16Dolly.end.target},eyePt);
  assert.ok(Math.abs(x16End-x16)<0.02,`micro-dolly drifted from ${x16} to ${x16End}`);

  // 9:16 portrait leaves fromShot camera target unchanged.
  const cam9Plain=stage('youtube-shorts-9x16',null,null);
  const cam9Comp=stage('youtube-shorts-9x16',comp,null);
  assert.deepEqual(cam9Comp.target,cam9Plain.target);
}));
