import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {locationSchema} from '../dist/location.js';
import {shotImageRequest,recordShotImage,STRUCTURE_VERSION} from '../dist/storyboard.js';
import {setupProject,png} from './workflow-fixture.mjs';
const require=createRequire(import.meta.url);
const L=require('../../skills/storyboard/references/location-assets.js');
const C=require('../../skills/storyboard/references/location-contract.js');
const {spec,example}=require('../../skills/storyboard/references/location-example.js');
const {readScenes}=require('../../skills/autoproduce/references/cost-preview.js');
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
test('MCP location schema accepts shared blocking/previz and refuses malformed endpoint poses',()=>{
  assert.ok(locationSchema.safeParse({action:'bind',blocking:blocking(),endStateId:'open',continuityGroup:'conversation'}).success);
  assert.ok(locationSchema.safeParse({action:'previz',seconds:2,fps:24}).success);
  const b=blocking();b.actors[0].end.position=[0,1];
  assert.equal(locationSchema.safeParse({action:'bind',blocking:b}).success,false);
  assert.equal(locationSchema.safeParse({action:'previz',seconds:Infinity}).success,false);
});
test('blocking validates actor identity, floor poses, gaze targets and held object IDs',()=>{
  assert.deepEqual(C.blockingErrors(blocking(),spec),[]);
  for(const mutate of [b=>b.actors.push(b.actors[0]),b=>b.actors[0].start.position=[NaN,0,0],b=>b.actors[0].height=0,b=>b.actors[0].start.gazeTarget='missing',b=>b.actors[0].start.gazeTarget='A',b=>b.actors[0].start.holds=['missing'],b=>b.axis=['A','A'],b=>b.actors[0].id='door']){
    const b=blocking();mutate(b);assert.ok(C.blockingErrors(b,spec).length);
  }
});
const blenderBin=process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender';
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
test('angles set the camera height and pitch; dutch says the render stays level',()=>{
  const eye=frameOf('ms').camera,high=frameOf('ms','high').camera,low=frameOf('ms','low').camera,ground=frameOf('ms','ground').camera,top=frameOf('ms','overhead').camera;
  assert.ok(Math.abs(eye.position[2]-1.581)<.01);
  assert.ok(high.position[2]>eye.position[2]+.5&&high.target[2]<high.position[2]);
  assert.ok(low.position[2]<low.target[2]);
  assert.equal(ground.position[2],.15);
  assert.ok(Math.hypot(top.position[0]-top.target[0],top.position[1]-top.target[1])<.01&&top.position[2]>top.target[2]+.5);
  for(const camera of [high,low,ground])assert.ok(Math.abs(project(camera,[0,0,1.6])[1])<1,'the face stays in frame');
  assert.ok(frameOf('ms','dutch').warnings.some(w=>/no camera roll/.test(w)));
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
test('shotFrame renders the set once per camera and reuses the render',()=>{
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
  {skip:!chrome,timeout:120000},()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-guide-set-'));
  try{
    const built=L.build({spec:structuredClone(spec),root:path.join(dir,'sets'),renderer:'threejs'}),m=L.load(built.manifest);
    assert.equal(built.renderer,'threejs');assert.equal(m.assets.blend,undefined);
    assert.ok(fs.statSync(path.join(path.dirname(built.manifest),'preview.glb')).size>1000);
    setupProject(dir);
    const board=path.join(dir,'storyboard');fs.mkdirSync(board);
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=s=1280x720','-frames:v','1',path.join(board,'front.png')]);
    const win={FORMAT:'youtube-long-16x9',SCENES:[{id:'s0001',type:'points',scene:1,summary:'Mina waits in the workshop.',shot:{size:'ws',angle:'eye',render:{mode:'generated_video'}},visual:{character:[],locationId:'workshop',frames:{mode:'first_frame'}}}]};
    L.bind(win,0,board,{manifest:built.manifest,stateId:'day',cameraId:Object.keys(m.cameras)[0],blocking:{actors:[{id:'mina',height:1.6,color:'#d0342c',start:{position:[0.4,-0.9,0],rotationZDeg:0}}]}});
    assert.throws(()=>L.render(win,0,board),/location_blender_required/);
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

test('a place two shots share without a set gets a build recommendation at shot_image',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-no-set-'));
  try{
    setupProject(dir);
    const board=path.join(dir,'storyboard');fs.mkdirSync(board);fs.writeFileSync(path.join(board,'front.png'),png);
    const shot=id=>({id,shot:{size:'ws',angle:'eye',render:{mode:'generated_video'}},visual:{character:[],locationId:'cafe',frames:{mode:'first_frame'}}});
    const write=shots=>fs.writeFileSync(path.join(board,'scenes.js'),`window.SCENES=${JSON.stringify(shots)};window.FORMAT="youtube-long-16x9";window.SB_DOC=${JSON.stringify({locations:[{id:'cafe',panels:{front:'front.png'}}]})};`);
    const codes=()=>shotImageRequest({path:board,id:'s0001',frame:'start',prompt:'The empty cafe.'}).warnings.map(w=>w.code);
    write([shot('s0001')]);assert.ok(!codes().includes('location_set_recommended'));
    write([shot('s0001'),shot('s0002')]);assert.ok(codes().includes('location_set_recommended'));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('sheet rigs, a wrist handover and marked set cameras survive a two-shot storyboard animatic',
  {skip:!fs.existsSync(blenderBin),timeout:180000},async()=>{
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
      m.states={day:{label:'Day',light:1,objects:{}}};
      m.cameras={wide:{position:[0,-3,1.5],target:[0,0,1],lensMm:32,width:640,height:360}};
      const {manifest}=L.build({spec:m,root:path.join(dir,'locations')});
      // A camera marker in a reusable background sheet must never switch the shot camera.
      const location=JSON.parse(fs.readFileSync(manifest)),source=path.join(path.dirname(manifest),'source.blend');
      execFileSync(blenderBin,['-b',source,'--python-expr',"import bpy; s=bpy.context.scene; c=s.camera.copy(); s.collection.objects.link(c); c.location=(25,25,25); s.timeline_markers.new('sheet',frame=2).camera=c; bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)"]);
      location.assets.blend.sha256=L.fileHash(source);fs.writeFileSync(manifest,JSON.stringify(location));
      setupProject(dir);
      const makeShot=id=>({id,scene:1,type:'points',summary:'Two people exchange a case.',shot:{size:'ms',angle:'eye',render:{mode:'generated_video'}},
        visual:{camera:{movement:'static'},character:[],frames:{mode:'first_frame'}}});
      L.saveBoard(board,{FORMAT:'youtube-long-16x9',STRUCTURE:{version:STRUCTURE_VERSION,sequences:[{id:'q1',title:'Exchange',purpose:'Show the exchange',scenes:[1]}],scenes:[{no:1,place:'Workshop',locationId:m.id,time:'Noon',event:'They exchange a case',summary:'A handover.',charge:{open:'-',close:'+'},turn:'The receiver takes the case',videoDirection:{durationSeconds:3},parts:[{from:'s0002',videoDirection:{durationSeconds:1}}]}]},
        SB_DOC:{locations:[{id:m.id,name:'Workshop'}],characters:[{id:'giver'},{id:'receiver'}],props:[{id:'case'}]},SCENES:[makeShot('s0001'),makeShot('s0002')]});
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
      await bind('s0001',stage);
      const closing=structuredClone(stage);
      closing.camera=[key(0,[.05,-1.5,1.3],[.22,-.20,1.15],48)];
      for(const actor of closing.actors){const hand=actor.hands[0];hand.keys=[wrist(0,hand.keys.at(-1).position)];}
      closing.props[0].keys=[atHand(0,'receiver','left')];
      await bind('s0002',closing);
      const result=await manageLocation({action:'animatic',board,sceneNo:1});
      assert.deepEqual(result.shots.map(r=>[r.shotId,r.startFrame,r.frames]),[['s0001',0,72],['s0002',72,24]]);
      assert.ok(fs.existsSync(result.reviewPage),result.reviewWarning);
      assert.match(fs.readFileSync(path.join(path.dirname(board),'review-files.js'),'utf8'),/window\.STAGING_ANIMATICS = \[\{"scope":"1"/);
      const contact=result.shots[0].contact.contacts[0];
      assert.ok(contact.gapMetres<.035,JSON.stringify(contact));
      assert.equal(contact.frame,37);
      assert.ok(result.shots.every(r=>r.contact.samples.every(v=>v.subjects.case.inFrame)));
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',result.clip]));
      assert.equal(probe.streams.length,1);
      assert.equal(probe.streams[0].nb_read_frames,'96');
      const saved=readScenes(board),rec=saved.SCENES[0].visual.stagingPreview;
      assert.equal(saved.SCENES[0].duration,undefined);
      assert.equal(saved.SCENES[0].visual.video,undefined);
      const src=L.shotFrame(saved,0,path.dirname(board),{manifest:saved.SCENES[0].shot.location.manifest,cast:['giver','receiver'],width:1280,height:720});
      assert.deepEqual(src.start,rec.start);
      assert.deepEqual(src.end,rec.end);
      assert.equal(src.camera.lensMm,35);
      const request=shotImageRequest({path:path.dirname(board),id:'s0001',frame:'start',prompt:'Two figures exchange the case.'});
      assert.deepEqual(request.refs.find(r=>r.role==='composition').path,rec.start.path);
      assert.equal(L.reviewAnimatics(saved,path.dirname(board)).length,1);
      const stale=structuredClone(saved);
      stale.STRUCTURE.scenes[0].videoDirection.durationSeconds=4;
      assert.equal(L.reviewAnimatics(stale,path.dirname(board)).length,0);
      const py="import bpy; s=bpy.context.scene; s.frame_set(37); assert s.camera.name=='location-camera'; assert abs(s.camera.location.x+.6)<.03; assert not any(m.camera for m in s.timeline_markers)";
      execFileSync(blenderBin,['-b',path.resolve(path.dirname(board),rec.blend),'--python-exit-code','1','--python-expr',py]);
      const model=path.join(path.dirname(registered.manifest),'source.blend'),size=fs.statSync(model).size;
      fs.appendFileSync(model,'changed');
      assert.throws(()=>L.shotFrame(saved,0,path.dirname(board),{manifest:saved.SCENES[0].shot.location.manifest,cast:[],width:640,height:360}),/Changed sheet/);
      fs.truncateSync(model,size);
      if(process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT)console.log('Sheet animatic:',result.clip);
    } finally {if(!process.env.SOCIAL_FLOW_LOCATION_TEST_OUTPUT)fs.rmSync(dir,{recursive:true,force:true});}
  });
