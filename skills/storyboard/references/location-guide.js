#!/usr/bin/env node
'use strict';
// The three.js composition guide of a location set and the check of a picture against it (location-assets.md).
// render() and glb() run location-guide-runtime.js in headless Chrome through a child process, so callers stay
// synchronous like the Blender lane; compare() scores a picture's edges against the guide with ffmpeg and plain JS.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const RUNTIME=path.join(__dirname,'location-guide-runtime.js');
const CHROMES=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'];
const FFMPEG=()=>process.env.FFMPEG||'ffmpeg', FFPROBE=()=>process.env.FFPROBE||'ffprobe';
function chrome(){
  const found=[process.env.CHROME,...CHROMES].find(p=>p&&fs.existsSync(p));
  if(!found)throw new Error('location_guide_chrome_missing: the three.js guide needs Chrome or Chromium — set CHROME to the binary');
  return found;
}
/** Evaluate an expression after the runtime in a fresh headless Chrome; resolves its JSON value. */
async function inChrome(expression){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sf-guide-'));
  // --use-mock-keychain: a run on a fresh HOME has no login keychain, and macOS would show a dialog without it.
  const child=spawn(chrome(),['--headless=new','--use-mock-keychain','--disable-gpu','--enable-unsafe-swiftshader','--no-first-run',
    '--no-default-browser-check','--disable-extensions','--mute-audio','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
    {stdio:['ignore','ignore','ignore','pipe','pipe']});
  let serial=0,buffer='';const pending=new Map();
  const fail=e=>{for(const r of pending.values())r.reject(e);pending.clear();};
  child.on('error',fail);
  const closed=new Promise(r=>child.once('close',r));
  child.once('close',()=>fail(new Error('Chrome exited before the guide rendered')));
  child.stdio[4].setEncoding('utf8');child.stdio[3].on('error',fail);
  child.stdio[4].on('data',chunk=>{
    buffer+=chunk;let end;
    while((end=buffer.indexOf('\0'))!==-1){
      const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
      const r=pending.get(message.id);if(!r)continue;pending.delete(message.id);
      if(message.error)r.reject(new Error(message.error.message));else r.resolve(message.result);
    }
  });
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++serial;pending.set(id,{resolve,reject});
    child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
  });
  const timer=setTimeout(()=>{fail(new Error('location guide render timed out'));child.kill('SIGKILL');},90000);
  try{
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const run=async expr=>{
      const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true},sessionId);
      if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    await run(fs.readFileSync(RUNTIME,'utf8')+';0');
    return await run(expression);
  }finally{
    clearTimeout(timer);child.kill('SIGKILL');await closed;
    // Chrome's helper processes can still be writing the profile a moment after the browser exits; a temp folder
    // left behind is harmless, a render thrown away for it is not.
    try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}
  }
}
function child(task){
  const dataUrl=(file,url)=>fs.writeFileSync(file,Buffer.from(url.slice(url.indexOf(',')+1),'base64'));
  if(task.action==='glb')return inChrome(`LOCATION_GUIDE.glb(${JSON.stringify(task.manifest)},${JSON.stringify(task.stateId)})`)
    .then(b64=>fs.writeFileSync(task.output,Buffer.from(b64,'base64')));
  return inChrome(`LOCATION_GUIDE.render(${JSON.stringify(task.job)})`).then(views=>{
    const boxes={};
    for(const [name,v] of Object.entries(views)){dataUrl(path.join(task.output,name+'.png'),v.image);dataUrl(path.join(task.output,name+'-mask.png'),v.mask);boxes[name]=v.boxes;}
    fs.writeFileSync(path.join(task.output,'boxes.json'),JSON.stringify(boxes,null,2)+'\n');
  });
}
function runChild(task){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-guide-job-')),file=path.join(dir,'task.json');
  fs.writeFileSync(file,JSON.stringify(task));
  try{execFileSync(process.execPath,[__filename,'--child',file],{stdio:['ignore','pipe','pipe'],timeout:120000,maxBuffer:16*1024*1024});}
  catch(e){throw new Error('location_guide_failed: '+String(e.stderr||e.message).trim().slice(-1500));}
  finally{fs.rmSync(dir,{recursive:true,force:true});}
}
/**
 * Renders the guide of each named camera into output/<name>.png, its people-only mask into <name>-mask.png and
 * their screen boxes into boxes.json. job: {manifest, stateId, endStateId, startActors, endActors, cameras}.
 */
function render(job,output){fs.mkdirSync(output,{recursive:true});runChild({action:'render',job,output});return output;}
function glb(manifest,stateId,output){runChild({action:'glb',manifest,stateId,output});return output;}

// The two cameras of a set's location sheet: front is its first registered camera (location-assets.md), back the
// same camera turned 180° round its target and brought inside the first wall it would stand behind, both at the
// given picture size.
function panelCameras(m,{width,height}){
  const front=m.cameras.front||Object.values(m.cameras)[0],t=front.target;
  let back=[2*t[0]-front.position[0],2*t[1]-front.position[1],front.position[2]];
  const enters=o=>{let t0=0,t1=1;for(let i=0;i<3;i++){const lo=o.position[i]-o.size[i]/2,hi=o.position[i]+o.size[i]/2,d=back[i]-t[i];
    if(Math.abs(d)<1e-9){if(t[i]<lo||t[i]>hi)return null;continue;}let a=(lo-t[i])/d,b=(hi-t[i])/d;if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)return null;}return t0;};
  const hits=m.objects.filter(o=>o.role==='wall'&&o.visible!==false).map(enters).filter(h=>h!==null&&h>0);
  if(hits.length){const len=Math.hypot(...back.map((v,i)=>v-t[i])),k=Math.max(.35/len,Math.min(...hits)-.25/len);back=back.map((v,i)=>i===2?v:t[i]+(v-t[i])*k);}
  const r3=v=>v.map(x=>Math.round(x*1000)/1000);
  return {front:{position:front.position,target:t,lensMm:front.lensMm,width,height},back:{position:r3(back),target:t,lensMm:front.lensMm,width,height}};
}
function size(file){
  const out=execFileSync(FFPROBE(),['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',file],{encoding:'utf8'}).trim();
  const [width,height]=out.split(',').map(Number);
  if(!(width>0&&height>0))throw new Error('image size unreadable: '+file);
  return {width,height};
}
function pixels(file,w,h,format,flags='area'){
  const bytes=format==='gray'?1:3;
  const raw=execFileSync(FFMPEG(),['-v','error','-i',file,'-frames:v','1','-vf',`scale=${w}:${h}:flags=${flags},format=${format==='gray'?'gray':'rgb24'}`,'-f','rawvideo','-'],{maxBuffer:w*h*bytes+1024});
  if(raw.length!==w*h*bytes)throw new Error('image decode failed: '+file);
  return raw;
}
// Sobel magnitude and orientation in four bins (0°, 45°, 90°, 135°, modulo 180°).
function edges(px,w,h){
  const mag=new Float32Array(w*h),bin=new Uint8Array(w*h);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,p=(dx,dy)=>px[i+dy*w+dx];
    const gx=p(1,-1)+2*p(1,0)+p(1,1)-p(-1,-1)-2*p(-1,0)-p(-1,1),gy=p(-1,1)+2*p(0,1)+p(1,1)-p(-1,-1)-2*p(0,-1)-p(1,-1);
    mag[i]=Math.hypot(gx,gy);const a=(Math.atan2(gy,gx)+Math.PI)%Math.PI;bin[i]=Math.round(a/(Math.PI/4))%4;
  }
  return {mag,bin};
}
function strongest(mag,share,floor){
  const sorted=Float32Array.from(mag).sort();
  return Math.max(floor,sorted[Math.floor(sorted.length*(1-share))]||0);
}
// Does an image edge of a compatible orientation lie within RADIUS pixels of i?
const RADIUS=2;
function near(img,i,w,h,o){
  const x=i%w,y=(i-x)/w;
  for(let dy=-RADIUS;dy<=RADIUS;dy++)for(let dx=-RADIUS;dx<=RADIUS;dx++){
    const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
    const j=yy*w+xx;if(img.on[j]&&((img.bin[j]-o+4)%4!==2))return true;
  }
  return false;
}
// Edge recall beyond chance: the share of guide edges an image edge meets, less the share a random place would meet.
function recall(points,img,w,h,chanceByBin){
  if(!points.length)return null;
  let hit=0,chance=0;
  for(const [i,o] of points){if(near(img,i,w,h,o))hit++;chance+=chanceByBin[o];}
  const r=hit/points.length,c=chance/points.length;
  return {score:Math.round(Math.max(-1,Math.min(1,(r-c)/Math.max(1e-6,1-c)))*1000)/1000,recall:Math.round(r*1000)/1000,chance:Math.round(c*1000)/1000,points:points.length};
}
const WARN_BELOW=0.25;
/**
 * How well a picture keeps a guide's layout: oriented edge recall beyond chance over the whole guide, and an overlay —
 * the picture with the guide's edges drawn in yellow and each person's guide silhouette (from <guide>-mask.png when
 * given) outlined in their proxy colour — written to `overlay`. People are checked on the overlay, not scored: a
 * proxy's spheres and boxes share too few edges with a real body (loop 044 validity checks).
 */
function compare(image,guide,{mask,people=[],overlay}={}){
  const g=size(guide),i=size(image),k=256/Math.max(g.width,g.height),w=Math.max(16,Math.round(g.width*k)),h=Math.max(16,Math.round(g.height*k));
  const ge=edges(pixels(guide,w,h,'gray'),w,h),ie=edges(pixels(image,w,h,'gray'),w,h);
  const gOn=strongest(ge.mag,.25,24),iOn=strongest(ie.mag,.25,24);
  const img={on:Uint8Array.from(ie.mag,v=>v>=iOn?1:0),bin:ie.bin};
  const chanceByBin=[0,1,2,3].map(o=>{let n=0,s=0;for(let j=0;j<w*h;j+=7){s++;if(near(img,j,w,h,o))n++;}return n/s;});
  const all=[];for(let j=0;j<w*h;j++)if(ge.mag[j]>=gOn)all.push([j,ge.bin[j]]);
  const result={metric:`oriented edge recall beyond chance at ${w}x${h}, ${RADIUS} px tolerance; 1 is every guide edge met, 0 is chance`,
    ...recall(all,img,w,h,chanceByBin),warnBelow:WARN_BELOW,
    aspect:{image:[i.width,i.height],guide:[g.width,g.height],mismatch:Math.abs(i.width/i.height-g.width/g.height)>.02}};
  const hex=c=>[1,3,5].map(n=>parseInt(c.slice(n,n+2),16));
  const owner=(px,j)=>{let best=null,dist=60;for(const p of people){const c=hex(p.color),d=Math.hypot(px[j*3]-c[0],px[j*3+1]-c[1],px[j*3+2]-c[2]);if(d<dist){dist=d;best=p;}}return best;};
  const outline=(px,W,H,cb)=>{for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const j=y*W+x,p=owner(px,j);if(!p)continue;
    if([j-1,j+1,j-W,j+W].some(n=>owner(px,n)!==p))cb(j,p);}};
  if(overlay){
    const s=Math.min(1,960/Math.max(g.width,g.height)),W=2*Math.round(g.width*s/2),H=2*Math.round(g.height*s/2);
    // The picture dimmed, the guide's edges in yellow over it, then each person's guide silhouette in their colour.
    const a=pixels(image,W,H,'rgb'),lines=edges(pixels(guide,W,H,'gray'),W,H).mag,on=strongest(lines,.25,24),out=Buffer.alloc(W*H*3);
    for(let j=0;j<W*H;j++)for(let t=0;t<3;t++)out[j*3+t]=lines[j]>=on?[255,214,0][t]:Math.round(a[j*3+t]*.8);
    if(mask&&people.length&&fs.existsSync(mask)){
      const m=pixels(mask,W,H,'rgb','neighbor');
      outline(m,W,H,(j,p)=>{const c=hex(p.color);for(const n of [j,j+1,j+W,j+1+W])if(n<W*H)for(let t=0;t<3;t++)out[n*3+t]=c[t];});
    }
    fs.mkdirSync(path.dirname(overlay),{recursive:true});
    execFileSync(FFMPEG(),['-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',`${W}x${H}`,'-i','-','-frames:v','1',overlay],{input:out});
    result.overlay=overlay;
  }
  return result;
}
module.exports={chrome,render,glb,panelCameras,compare,size,WARN_BELOW};
if(require.main===module&&process.argv[2]==='--child')
  child(JSON.parse(fs.readFileSync(process.argv[3],'utf8'))).then(()=>process.exit(0),e=>{console.error(e.stack||e.message);process.exit(1);});
