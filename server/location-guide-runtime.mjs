import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createActors,updateActors} from './location-actors.mjs';

// The composition guide of a location set (location-assets.md): the set's primitives in flat greys, one
// coloured proxy per blocked person, seen through the shot camera on the 36 mm horizontal sensor that
// location-blender.py uses. Look comes from the location's real picture, so nothing here carries colour.
const SKY=0x3d434b, deg=Math.PI/180;
function tone(o,i){
  // Walls light, floors dark, furniture between, each a step apart from its neighbours so their edges read.
  const v=(o.role==='wall'?.9:o.size[2]<.3?.34:.62)+((i*37)%9-4)*.03;
  return new THREE.Color().setRGB(v,v,v,THREE.SRGBColorSpace);
}
function setGroup(manifest,stateId,look){
  const group=new THREE.Group(),changes=manifest.states?.[stateId]?.objects||{};
  manifest.objects.forEach((base,i)=>{
    const o={...base,...changes[base.id]};
    if(o.visible===false)return;
    // Blender's primitives: unit cube, a cylinder of radius .5 along Z, a sphere of radius .5, sized by scale.
    const geometry=o.kind==='box'?new THREE.BoxGeometry(1,1,1):o.kind==='cylinder'?new THREE.CylinderGeometry(.5,.5,1,32).rotateX(Math.PI/2):new THREE.SphereGeometry(.5,24,12);
    const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({color:look?new THREE.Color(o.color):tone(o,i)}));
    mesh.name=o.id;mesh.position.fromArray(o.position);mesh.scale.fromArray(o.size);
    // Blender's XYZ Euler applies X, then Y, then Z about world axes: three.js order ZYX.
    const r=o.rotation||[0,0,0];mesh.rotation.set(r[0]*deg,r[1]*deg,r[2]*deg,'ZYX');
    group.add(mesh);
  });
  return group;
}
function lens(c){
  const cam=new THREE.PerspectiveCamera(2*Math.atan(36*c.height/c.width/2/c.lensMm)/deg,c.width/c.height,.01,1000);
  cam.up.set(0,0,1);cam.position.fromArray(c.position);cam.lookAt(new THREE.Vector3(...c.target));
  if(c.rollDeg)cam.rotateZ(c.rollDeg*deg);
  cam.updateMatrixWorld(true);
  return cam;
}
function lights(scene,strength=1){
  const sky=new THREE.HemisphereLight(0xffffff,0x5a5550,1.6*strength);sky.position.set(0,0,1);
  const sun=new THREE.DirectionalLight(0xffffff,1.8*strength);sun.position.set(2,-4,6);
  scene.add(sky,sun);
}
// Each person's silhouette on screen, as a pixel box (top-left origin), from the proxy's own meshes.
function boxes(model,cam,c){
  const out=[];
  for(const [id,{root,spec}] of model.actors){
    const box=new THREE.Box3().setFromObject(root),xs=[],ys=[];
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
      const p=new THREE.Vector3(x,y,z).project(cam);if(p.z>1)continue;
      xs.push((p.x+1)/2*c.width);ys.push((1-p.y)/2*c.height);
    }
    if(!xs.length)continue;
    const clip=(v,n)=>Math.max(0,Math.min(n,Math.round(v)));
    const b=[clip(Math.min(...xs),c.width),clip(Math.min(...ys),c.height),clip(Math.max(...xs),c.width),clip(Math.max(...ys),c.height)];
    if(b[2]>b[0]&&b[3]>b[1])out.push({id,color:spec.color,box:b});
  }
  return out;
}
/**
 * job: {manifest, stateId, endStateId, startActors, endActors, cameras:{name:camera}}; a camera named end… uses the end
 * state and poses. Returns {name:{image, mask, boxes}}: PNG data URLs of the guide and of the people alone.
 */
export function render(job){
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
  const out={};
  for(const [name,c] of Object.entries(job.cameras)){
    const end=name.startsWith('end'),stateId=end?(job.endStateId||job.stateId):job.stateId;
    const set=setGroup(job.manifest,stateId,false),model=createActors(job.startActors||[]);
    const objects=job.manifest.objects.map(o=>({...o,...job.manifest.states?.[stateId]?.objects?.[o.id]}));
    updateActors(model,job.startActors||[],job.endActors||job.startActors||[],end?1:0,objects,false);
    const scene=new THREE.Scene();scene.background=new THREE.Color(SKY);lights(scene,job.manifest.states?.[stateId]?.light??1);
    scene.add(set,model.group);
    const cam=lens(c);renderer.setSize(c.width,c.height,false);renderer.render(scene,cam);
    const image=renderer.domElement.toDataURL('image/png');
    // The mask keeps the set as depth only, so furniture still hides the part of a person behind it.
    set.traverse(m=>{if(m.isMesh)m.material=new THREE.MeshBasicMaterial({colorWrite:false});});
    model.group.traverse(m=>{if(m.isMesh)m.material=new THREE.MeshBasicMaterial({color:m.material.color});});
    scene.background=new THREE.Color(0x000000);renderer.render(scene,cam);
    out[name]={image,mask:renderer.domElement.toDataURL('image/png'),boxes:boxes(model,cam,c)};
  }
  renderer.dispose();
  return out;
}
/** The set as a Y-up binary glTF in its authored colours, like Blender's preview.glb export; base64. */
export async function glb(manifest,stateId){
  const yUp=new THREE.Group();yUp.rotation.x=-Math.PI/2;yUp.add(setGroup(manifest,stateId,true));
  const scene=new THREE.Scene();scene.add(yUp);scene.updateMatrixWorld(true);
  const buffer=await new GLTFExporter().parseAsync(scene,{binary:true});
  let s='';const bytes=new Uint8Array(buffer);for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(s);
}
