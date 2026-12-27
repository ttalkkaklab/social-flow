import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createActors,updateActors} from './location-actors.mjs';
import {gallery, sheetToolbar, word, localize} from './location-sheet.mjs';
const entries=window.LOCATION_REVIEW||[];
function node(tag,text,parent,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;}
function button(text,parent,fn){const b=node('button',text,parent);b.type='button';b.onclick=fn;return b;}
function url(p){const u=new URL(p,document.baseURI);if(!['file:','http:','https:'].includes(u.protocol))throw Error('Unsupported asset URL');return u.href;}
function stills(e) {
  const labels = {start:word('촬영 · 시작','Shot · start'),end:word('촬영 · 끝','Shot · end'),
    'start-top':word('평면 · 시작','Top · start'),'end-top':word('평면 · 끝','Top · end'),
    'start-side':word('측면 · 시작','Side · start'),'end-side':word('측면 · 끝','Side · end')};
  const items = Object.entries(e.frames || {}).map(([key, frame]) => ({src:url(frame.path), label:labels[key] || key}));
  if(e.resultImage) items.push({src:url(e.resultImage),label:e.resultReview
    ? word('생성 검수 · ','Result review · ')+e.resultReview.verdict+' · '+e.resultReview.notes
    : word('생성 결과 · 별도 검수','Generated result · review separately')});
  return items;
}
function mountSheet(sheet) {
  const showFrames = gallery(sheet, (camera, state) => {
    if (!entries[select.selectedIndex].sheet) {
      select.selectedIndex = entries.findIndex(e => e.sheet);
      choose();
    }
    const picker = section.querySelector('.location-camera');
    if (picker) {
      picker.value = camera;
      picker.onchange();
      const states = section.querySelector('.location-state');
      if (state && states.value !== state) {
        states.value = state;
        states.onchange();
      }
    }
    section.scrollIntoView({block:'start'});
    (picker || select).focus({preventScroll:true});
  });
  document.querySelector('[data-language]')?.addEventListener('change', () => localize(sheet));
  const resources = sheet.querySelectorAll('.location-resources details');
  let opened;
  window.addEventListener('beforeprint', () => {
    opened = [...resources].filter(el => !el.open);
    resources.forEach(el => { el.open = true; });
  });
  window.addEventListener('afterprint', () => opened?.forEach(el => { el.open = false; }));
  if (!entries.length) return showFrames();
  const section = node('section', null, sheet.querySelector('#location-viewer-host'), 'location-review');
  section.id = 'locations';
  const select = node('select', null, section);
  select.className = 'location-shot';
  select.setAttribute('aria-label', word('장소 샷 선택','Location shot'));
  entries.forEach((e,i) => {
    const text = e.sheet ? word('세트 전체','Whole set') : [e.shotId, e.title === e.shotId ? '' : e.title].filter(Boolean).join(' · ');
    node('option', text, select).value = i;
  });
  const bar = sheetToolbar(section,select);
  const host = node('div', null, section);
  let dispose = () => {};
  function choose() {
    const e = entries[select.selectedIndex];
    dispose();
    host.replaceChildren();
    bar.clear(e.revision);
    showFrames(e.sheet ? [] : stills(e));
    dispose = view(e,host,bar);
  }
  select.onchange = choose;
  choose();
  if (location.hash === '#locations') section.scrollIntoView();
}
function mount(){
  const sheet = document.querySelector('.location-sheet');
  if (sheet) return mountSheet(sheet);
  // A storyboard gets its shot frames, and the viewer only where it reserves a host.
  if(document.getElementById('shots')){mountShotFrames();if(!document.getElementById('location-viewer-host'))return;}
  if(!entries.length)return;
  const section=node('section',null,null,'location-review');section.id='locations';
  const app=document.getElementById('location-viewer-host')||document.getElementById('app')||document.body;
  const anchor=document.getElementById('shots');if(anchor&&!document.getElementById('location-viewer-host'))anchor.before(section);else app.prepend(section);
  node('h2',word('장소 · 촬영 공간','Locations · filming space'),section);
  node('p',word('둘러보기는 촬영 구도를 바꾸지 않습니다. 변경안을 내보낸 뒤 적용하고 참조를 다시 렌더하세요.','Exploring does not change the shot. Export and apply a camera proposal, then render new references.'),section);
  const select=node('select',null,section);select.setAttribute('aria-label',word('장소 샷 선택','Location shot'));
  entries.forEach((e,i)=>{const o=node('option',e.sheet?word('세트 전체 · ','Whole set · ')+e.title+(e.revision?' · v'+e.revision:''):e.shotId+' · '+e.title+' · '+(e.name||''),select);o.value=i;});
  const host=node('div',null,section);let dispose=()=>{};
  // One WebGL viewer per page: it moves into the sheet card that reserves a slot for the chosen set or shot's set.
  function choose(){const e=entries[Number(select.value)],slot=document.querySelector('[data-location-slot="'+CSS.escape(e.shotId)+'"]')||document.querySelector('[data-location-slot="sheet-'+CSS.escape(e.id||'')+'"]');if(slot)slot.append(section);dispose();host.replaceChildren();dispose=view(e,host);}
  select.onchange=choose;choose();if(location.hash==='#locations')section.scrollIntoView();
  document.addEventListener('click',ev=>{const link=ev.target.closest('[data-location-shot]');if(!link)return;const i=entries.findIndex(e=>e.shotId===link.dataset.locationShot);if(i>=0){select.value=i;choose();section.scrollIntoView();}});
  const nav=document.querySelector('.review-sidebar nav');if(nav){const a=node('a',word('장소','Locations'),nav);a.href='#locations';}
}
function mountShotFrames(){
  (window.SCENES||[]).forEach((scene,index)=>{
    const e=entries.find(entry=>entry.shotId===scene.id)||{shotId:scene.id};
    const shot=document.getElementById('shot-'+(index+1));if(index<0||!shot)return;
    const host=document.getElementById('image-references-'+e.shotId)||shot;
    const section=node('section',null,host,'shot-references');
    section.id='location-shot-'+e.shotId;
    const background=node('div',null,section,'shot-background');
    const header=node('div',null,background,'shot-references__header');
    node('h3',word('사용 배경','Background'),header,'shot-references__title');
    const detail=(window.LOCATION_DETAIL_LINKS||{})[e.id];
    if(detail){const link=node('a',word('배경 시트','Background sheet'),header,'shot-references__link');link.href=url(detail);}
    if(e.error)node('p',e.error,background,'shot-references__note');
    function photo(frame,label,parent){
      const figure=node('figure',null,parent,'shot-references__item'),link=node('a',null,figure,'shot-references__photo');
      link.href=url(frame.path);link.target='_blank';link.rel='noopener';
      const img=node('img',null,link);img.src=link.href;img.loading='lazy';img.alt=e.shotId+' · '+label;
      node('figcaption',label,figure,'shot-references__caption');
    }
    if(e.fresh&&e.frames?.start){
      photo(e.frames.start,word('샷 구도','Shot composition'),background);
      if(e.frames.end){
        const end=node('details',null,background,'shot-background__end');
        node('summary',word('끝 구도 보기 · 선택 참조','End composition · optional'),end);
        photo(e.frames.end,word('끝 구도','End composition'),end);
      }
    }else node('p',e.id?word('이 샷의 구도 캡처가 필요합니다.','This shot needs a composition capture.'):word('연결된 배경이 없습니다.','No background linked.'),background,'shot-references__note');
    const people=node('div',null,section,'shot-characters');
    node('h3',word('등장 캐릭터','Characters'),people,'shot-references__title');
    const portraits=node('div',null,people,'shot-characters__portraits');
    const cast=(window.SB_DOC||{}).characters||[];
    const characters=Array.isArray(cast)?cast:Object.entries(cast).map(([id,c])=>({id,...c}));
    const used=scene.visual?.character||[];
    const seen=new Set();
    for(const ref of Array.isArray(used)?used:[used]){
      const id=typeof ref==='string'?ref:ref.id,c=characters.find(c=>c.id===id);if(!c||seen.has(id))continue;seen.add(id);
      const path=c.panels?.face||c.panels?.body||c.panels?.back;
      const card=node('div',null,portraits,'shot-character');
      let pinned=false;
      const trigger=button('',card,()=>{pinned=!pinned;setOpen(pinned);});trigger.className='shot-character__portrait';
      trigger.setAttribute('aria-label',(c.name||id)+word(' 상세',' details'));
      if(path){const img=node('img',null,trigger);img.src=url(path);img.loading='lazy';img.alt=c.name||id;}
      else node('span',c.name||id,trigger);
      const info=node('div',null,card,'shot-character__info');
      info.id='character-info-'+e.shotId+'-'+seen.size;
      trigger.setAttribute('aria-controls',info.id);
      function setOpen(open){info.hidden=!open;trigger.setAttribute('aria-expanded',String(open));}
      setOpen(false);
      card.addEventListener('pointerenter',ev=>{if(ev.pointerType==='mouse')setOpen(true);});
      card.addEventListener('pointerleave',ev=>{if(ev.pointerType==='mouse'&&!pinned&&!card.contains(document.activeElement))setOpen(false);});
      card.addEventListener('focusout',ev=>{if(!card.contains(ev.relatedTarget)){pinned=false;setOpen(false);}});
      card.addEventListener('keydown',ev=>{if(ev.key==='Escape'){pinned=false;setOpen(false);trigger.focus();}});
      document.addEventListener('click',ev=>{if(!card.contains(ev.target)){pinned=false;setOpen(false);}});
      node('strong',c.name||id,info);
      if(c.role)node('p',c.role,info);
      const identity=c.character?.identity?.summary?.value;
      const outfit=c.character?.physical?.outfit?.value;
      if(typeof identity==='string')node('p',identity,info);
      if(typeof outfit==='string')node('p',outfit,info);
      for(const key of ['face','body','back'])if(c.panels?.[key]){
        const link=node('a',({face:word('얼굴','Face'),body:word('전신','Body'),back:word('뒷모습','Back')})[key],info);
        link.href=url(c.panels[key]);link.target='_blank';link.rel='noopener';
      }
    }
    if(!seen.size)node('p',word('등장 캐릭터가 없습니다.','No characters in this shot.'),people,'shot-references__note');
  });
}
function view(e,host,bar){
  if(e.error){node('p',e.error,host,'location-error');return ()=>{};}
  // A sheet entry is the whole Blender set with no shot: shot-only controls stay out of the way.
  const shotOnly=[];
  const description = bar ? document.createDocumentFragment() : host;
  node('p',`${e.name} · v${e.revision} · ${e.state.label}`+(e.sheet?'':' · '+(e.approved?word('참조 승인','References approved'):e.fresh?word('참조 검토 대기','Reference review pending'):word('참조 재생성 필요','References stale'))),description);
  node('p',e.invariants.join(' · '),description);
  const layout=node('div',null,host,'location-layout');const stage=node('div',null,layout,'location-stage');
  const controls=node('div',null,layout,'location-controls');
  if (bar) controls.hidden = true;
  function unavailable(message) {
    stage.dataset.error='true';
    stage.replaceChildren();
    const frame = e.frames?.start || e.frames?.[e.cameraId] || Object.values(e.frames || {})[0];
    if (frame) {
      const img = node('img', null, stage);
      img.src = url(frame.path);
      img.alt = e.name;
    }
    node('p', message, stage, 'location-error');
  }
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch(err){
    if (bar) unavailable(word('WebGL을 쓸 수 없어 저장한 구도를 표시합니다.', 'WebGL unavailable. Showing the saved view.'));
    else node('p','WebGL: '+err.message,stage);
    return ()=>{};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor('#e6e4df');renderer.outputColorSpace=THREE.SRGBColorSpace;
  stage.append(renderer.domElement);renderer.domElement.setAttribute('aria-label',word('3D 장소: 드래그로 회전, 휠로 확대','3D location: drag to orbit, wheel to zoom'));renderer.domElement.tabIndex=0;
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0x77716a,2*e.state.light));
  const light=new THREE.DirectionalLight(0xffffff,3*e.state.light);light.position.set(1,-3,6);scene.add(light);
  if (bar) {
    // The packed preview uses a uniform clay material. Light it in Blender's Z-up space.
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.68;
    const sky=scene.children.find(obj=>obj.isHemisphereLight);
    sky.position.set(0,0,1);
    sky.color.set('#e2ebff');
    sky.groundColor.set('#978e86');
    light.color.set('#fff0d8');
    light.target.position.fromArray(e.camera.target);
    light.position.copy(light.target.position).add(new THREE.Vector3(4,-5,9));
    scene.add(light.target);
    light.castShadow=true;
    light.shadow.mapSize.set(1536,1536);
    light.shadow.normalBias=.025;
    light.shadow.bias=-.001;
    Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:30});
    light.shadow.camera.updateProjectionMatrix();
  }
  const cam=new THREE.PerspectiveCamera(50,1,0.01,1000);cam.up.set(0,0,1);
  const orbit=new OrbitControls(cam,renderer.domElement);orbit.enableDamping=false;
  const actorModel=createActors(e.blocking?.actors||[]);scene.add(actorModel.group);let actorTime=0,showGaze=true,scrubbing=false;
  function stateObject(o,stateId){
    const spec={...o,...e.states[stateId].objects?.[o.id]};
    if(o.pivot && spec.rotation){
      const arm=new THREE.Vector3(...o.pivot);
      const angles=new THREE.Euler(...spec.rotation.map(THREE.MathUtils.degToRad),'ZYX');
      spec.position=new THREE.Vector3(...spec.position).add(arm).sub(arm.applyEuler(angles)).toArray();
    }
    return spec;
  }
  function actorObjects(){return (e.baseObjects||e.objects).map(o=>{
    const a=stateObject(o,scrubbing?e.stateId:selectedState);
    if(!scrubbing)return a;
    const b=stateObject(o,e.endStateId||e.stateId);
    return {...(actorTime===1?b:a),position:a.position.map((v,i)=>v+(b.position[i]-v)*actorTime),rotation:(a.rotation||[0,0,0]).map((v,i)=>v+((b.rotation||[0,0,0])[i]-v)*actorTime)};
  });}
  function refreshActors(){updateActors(actorModel,e.startActors||[],e.endActors||[],actorTime,actorObjects(),showGaze);}
  let original=structuredClone(e.camera);let shotView=!(bar && e.sheet),disposed=false,model=null,raf=0,hidden=false;let selectedState=e.stateId;
  let walking=false;const eye=new THREE.Vector3(),keys=new Set(),clock=new THREE.Clock();
  refreshActors();
  const info=node('p','',controls);info.setAttribute('role','status');
  function setCamera(c){cam.position.fromArray(c.position);orbit.target.fromArray(c.target);cam.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*c.lensMm)))/(1);cam.aspect=c.width/c.height; // vertical FOV from horizontal sensor
    cam.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*c.lensMm)/cam.aspect));cam.updateProjectionMatrix();orbit.update();}
  function size(){bar?.mode(shotView);const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h);cam.aspect=shotView?original.width/original.height:w/h;cam.fov=THREE.MathUtils.radToDeg(2*Math.atan(36/(2*Number(lens.value))/cam.aspect));cam.updateProjectionMatrix();}
  function label(){info.textContent=walking?word('자유 이동','Free movement')+' · XYZ '+eye.toArray().map(n=>n.toFixed(2)).join(' / ')+' m':shotView?word('촬영 카메라 · 저장된 구도','Shot camera · saved composition'):word('자유 관찰 · 촬영 구도 유지','Explore · shot unchanged');}
  function showCamera(){stopWalk();if(bar && hidden){hidden=false;applyState(selectedState);}shotView=true;lens.value=original.lensMm;setCamera(original);size();label();}
  let camera;
  if(e.sheet){const camLabel=node('label',word('등록 카메라','Registered camera'),controls),camSelect=node('select',null,camLabel);
    if (bar) { camera=camSelect; camLabel.remove(); }
    Object.keys(e.cameras||{}).forEach(id=>{node('option',id,camSelect).value=id;});
    if(e.cameraId&&Object.hasOwn(e.cameras||{},e.cameraId))camSelect.value=e.cameraId;
    camSelect.onchange=()=>{original=structuredClone({...e.cameras[camSelect.value],end:undefined});showCamera();};
    if(e.site && e.frames?.plan){
      const map = bar ? node('details', null, controls, 'location-map') : controls;
      if (bar) node('summary',word('구역별 카메라','Zone cameras'), map);
      const plan=node('div',null,map);
      const zones=e.site.zones;
      const volumes=zones.flatMap(z=>[z.bounds,...(z.extensions||[])]);
      const axes=[0,1].map(i=>[Math.min(...volumes.map(b=>b[0][i])),Math.max(...volumes.map(b=>b[1][i]))]);
      const span=Math.max(...axes.map(([a,b])=>b-a))*1.05;
      const position=(z,i)=>50+100*(z.anchor[i]-(axes[i][0]+axes[i][1])/2)/span*(i===0?1:-1);
      Object.assign(plan.style,{position:'relative',aspectRatio:'1',width:'100%',backgroundSize:'contain',backgroundImage:'url("'+url(e.frames.plan.path)+'")'});
      zones.forEach((z,i)=>{
        const jump=side=>{hidden=false;applyState(selectedState);camSelect.value=z.id+'-'+side;camSelect.onchange();};
        const mark=button(String(i+1),plan,()=>jump('front'));
        mark.title=z.name;
        Object.assign(mark.style,{position:'absolute',left:position(z,0)+'%',top:position(z,1)+'%',transform:'translate(-50%,-50%)',padding:'2px 5px',minWidth:'0'});
        const row=node('div',null,map);
        button((i+1)+' · '+z.name,row,()=>jump('front'));
        const reverse=button(word('역방향','Reverse'),row,()=>jump('back'));
        reverse.setAttribute('aria-label',z.name+' · '+reverse.textContent);
      });
    }
  }
  else if(!bar)button(word('촬영 카메라','Shot camera'),controls,showCamera);
  // Keep the current view, including its floor and pitch. Allow passage through closed sets.
  if(e.sheet&&!bar)button(word('등록 구도로 복귀','Reset view'),controls,showCamera);
  const walkButton=button(word('키보드로 이동','Move with keyboard'),controls,()=>walking?stopWalk():startWalk());
  const idleHint=()=>word('화면을 클릭하고 WASD로 이동 · Q/E 하강·상승','Click the view, then WASD to move · Q/E down/up');
  const walkHint=node('p',idleHint(),controls);
  function startWalk(){
    walking=true;shotView=false;eye.copy(cam.position);
    orbit.target.copy(eye).addScaledVector(cam.getWorldDirection(new THREE.Vector3()),.5);
    orbit.enableZoom=false;orbit.enablePan=false;orbit.rotateSpeed=-.35;orbit.update();size();
    walkButton.textContent=word('이동 끝내기','Stop moving');
    walkHint.textContent=word('WASD 이동 · Q/E 하강·상승 · 드래그나 방향키로 시선 회전 · Shift 가속 · R 초기화 · Esc 종료','WASD move · Q/E down/up · drag or arrows to look · Shift faster · R reset · Esc stop');
    label();renderer.domElement.focus({preventScroll:true});
  }
  function stopWalk(){
    if(!walking)return;
    walking=false;keys.clear();orbit.enableZoom=true;orbit.enablePan=true;orbit.rotateSpeed=1;
    walkButton.textContent=word('키보드로 이동','Move with keyboard');walkHint.textContent=idleHint();label();
  }
  const direction=new THREE.Vector3(),delta=new THREE.Vector3();
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  function walk(dt){
    if(!walking)return;
    direction.subVectors(orbit.target,cam.position).normalize();
    const yaw=Math.atan2(direction.y,direction.x)+axis('ArrowLeft','ArrowRight')*dt*1.6;
    const pitch=THREE.MathUtils.clamp(Math.asin(direction.z)+axis('ArrowUp','ArrowDown')*dt*1.6,-1.569,1.569);
    const x=Math.cos(yaw),y=Math.sin(yaw),f=axis('KeyW','KeyS'),r=axis('KeyD','KeyA');
    delta.set(x*f+y*r,y*f-x*r,axis('KeyE','KeyQ'));
    if(delta.lengthSq()){
      eye.addScaledVector(delta.normalize(),dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?6:1.5));
      label();
    }
    direction.set(x*Math.cos(pitch),y*Math.cos(pitch),Math.sin(pitch));
    cam.position.copy(eye);orbit.target.copy(eye).addScaledVector(direction,.5);cam.lookAt(orbit.target);
  }
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}));
  canvas.addEventListener('keydown',ev=>{
    if(ev.metaKey||ev.altKey||ev.ctrlKey)return;
    const move=/^Key[WASDQE]$/.test(ev.code);
    if(!walking&&!move&&ev.code!=='KeyR')return;
    if(!move&&!/^(Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Escape|KeyR)$/.test(ev.code))return;
    ev.preventDefault();ev.stopPropagation();
    if(ev.code==='Escape'){stopWalk();return;}
    if(ev.code==='KeyR'){showCamera();return;}
    if(!walking)startWalk();
    keys.add(ev.code);
  });
  canvas.addEventListener('keyup',ev=>keys.delete(ev.code));
  const clearKeys=()=>keys.clear();
  canvas.addEventListener('blur',clearKeys);
  window.addEventListener('blur',clearKeys);
  function overview(top){
    stopWalk();
    shotView=false;
    const center=new THREE.Vector3(),radius=new THREE.Vector3();
    if(e.site){
      const box=new THREE.Box3();
      for(const z of e.site.zones)for(const bounds of [z.bounds,...(z.extensions||[])])
        for(const point of bounds)box.expandByPoint(new THREE.Vector3(...point));
      box.getCenter(center);
      box.getSize(radius);
    }
    const distance=Math.max(12,radius.length()*1.5);
    orbit.target.copy(center);
    cam.position.copy(center).add(top?new THREE.Vector3(0,-.001,distance):new THREE.Vector3(distance,0,2));
    if(e.site && top){hidden=true;applyState(selectedState);}
    orbit.update();size();label();
  }
  button(word('평면도','Top view'),controls,()=>overview(true));
  button(word('벽 숨기기 / 복원','Hide / show walls'),controls,()=>{hidden=!hidden;applyState(selectedState);});
  button(word('측면도','Side view'),controls,()=>overview(false));
  if(!bar || !e.sheet)button(word('시선 표시 / 숨기기','Show / hide gaze'),controls,()=>{showGaze=!showGaze;refreshActors();});
  const phaseLabel=node('label',word('인물 배치','Actor blocking'),controls),phase=node('select',null,phaseLabel);shotOnly.push(phaseLabel);phase.setAttribute('aria-label',word('인물 배치','Actor blocking'));
  node('option',word('시작','Start'),phase).value='start';node('option',word('끝','End'),phase).value='end';
  const between=node('option',word('이동 중','In motion'),phase);between.value='between';between.disabled=true;
  phase.onchange=()=>{actorTime=phase.value==='end'?1:0;selectedState=actorTime?e.endStateId:e.stateId;stateSelect.value=selectedState;time.value=actorTime*100;time.oninput();};
  shotOnly.push(node('p',(e.blocking?.actors||[]).map(a=>a.id+' · '+a.height+' m').join(' / ')||word('배치된 인물 없음','No actors placed'),controls));
  const lensLabel=node('label',word('렌즈 (mm)','Lens (mm)'),controls);const lens=node('input',null,lensLabel);lens.type='number';lens.min='10';lens.max='300';lens.value=original.lensMm;lens.onchange=()=>{lens.value=Math.max(10,Math.min(300,Number(lens.value)||35));shotView=false;size();label();};
  const stateLabel=node('label',word('장소 상태','Location state'),controls);const stateSelect=node('select',null,stateLabel);
  Object.entries(e.states).forEach(([id,s])=>{node('option',s.label,stateSelect).value=id;});stateSelect.value=e.stateId;
  stateSelect.onchange=()=>{scrubbing=false;stateExport.disabled=false;selectedState=stateSelect.value;applyState(selectedState);refreshActors();objectSelect.onchange();info.textContent=e.sheet?e.states[selectedState].label:word('상태 변경안 선택됨 · 적용 후 렌더 필요','State proposal selected · apply and render');};
  const stateExport=button(word('상태 변경안 내보내기','Export state proposal'),controls,()=>{const patch={version:1,type:'location-state',shotId:e.shotId,baseFingerprint:e.fingerprint,stateId:selectedState};const href=URL.createObjectURL(new Blob([JSON.stringify(patch,null,2)],{type:'application/json'}));const a=node('a');a.href=href;a.download=e.shotId+'-state.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);});
  const objLabel=node('label',word('물체','Object'),controls);const objectSelect=node('select',null,objLabel);node('option',word('물체 선택','Select object'),objectSelect).value='';
  e.objects.forEach(o=>{node('option',o.label+' · '+o.id,objectSelect).value=o.id;});
  const detail=node('p','',controls);objectSelect.onchange=()=>{const base=(e.baseObjects||e.objects).find(x=>x.id===objectSelect.value),o=base?{...base,...(e.states[selectedState].objects?.[base.id]||{})}:null;detail.textContent=o?o.id+' · '+o.position.map(n=>n.toFixed(2)).join(', ')+' m':'';};
  const timelineLabel=node('label',word('카메라 경로','Camera path'),controls);shotOnly.push(stateExport,timelineLabel);const time=node('input',null,timelineLabel);time.type='range';time.min=0;time.max=100;time.value=0;time.disabled=!original.end&&!e.blocking?.actors?.some(a=>a.end);
  time.oninput=()=>{if(typeof stopWalk==='function')stopWalk();shotView=true;const t=Number(time.value)/100;actorTime=t;scrubbing=true;selectedState=t===1?(e.endStateId||e.stateId):e.stateId;stateSelect.value=selectedState;phase.value=t===0?'start':t===1?'end':'between';stateExport.disabled=t>0&&t<1;applyState(selectedState);refreshActors();const end={...original,...original.end};lens.value=original.lensMm+(end.lensMm-original.lensMm)*t;setCamera({...original,lensMm:Number(lens.value),position:original.position.map((v,i)=>v+(end.position[i]-v)*t),target:original.target.map((v,i)=>v+(end.target[i]-v)*t)});size();info.textContent=word('경로 미리보기','Path preview')+' '+time.value+'%';};
  shotOnly.push(button(word('카메라 변경안 내보내기','Export camera proposal'),controls,()=>{
    const patch={version:1,type:'location-camera',shotId:e.shotId,baseFingerprint:e.fingerprint,camera:{position:cam.position.toArray(),target:orbit.target.toArray(),lensMm:Number(lens.value),width:original.width,height:original.height,...(original.end?{end:original.end}:{})}};
    const blob=new Blob([JSON.stringify(patch,null,2)],{type:'application/json'}),href=URL.createObjectURL(blob),a=node('a');a.href=href;a.download=e.shotId+'-camera.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);info.textContent=word('변경안을 내려받았습니다. 적용 후 참조를 다시 렌더하세요.','Proposal downloaded. Apply it and render new references.');
  }));
  // The viewed angle goes back as a camera for location_manage sheet, which renders it in Blender onto the angle sheet.
  if(e.sheet)button(word('이 각도 내보내기','Export this angle'),controls,()=>{
    const id='view-'+Date.now().toString(36),r=v=>Math.round(v*1000)/1000;
    const angle={location:e.id,revision:e.revision,stateId:selectedState,cameras:{[id]:{position:cam.position.toArray().map(r),target:orbit.target.toArray().map(r),lensMm:Number(lens.value),width:original.width,height:original.height}}};
    const href=URL.createObjectURL(new Blob([JSON.stringify(angle,null,2)],{type:'application/json'})),a=node('a');a.href=href;a.download=e.id+'-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
    info.textContent=word('각도 파일을 내려받았습니다. 대화창에 이 파일을 주면 같은 각도의 Blender 이미지를 각도 시트에 더합니다.','Angle downloaded. Hand the file over in the conversation to add a Blender render of it to the angle sheet.');
  });
  if(e.sheet)for(const el of shotOnly)el.hidden=true;
  if (bar) {
    controls.append(description);
    stateSelect.className='location-state';
    phaseLabel.dataset.ui='';
    bar.bind(stage,controls,camera,showCamera,()=>{shotView=false;size();label();});
    // Let the document keep the wheel until the viewer has focus.
    canvas.addEventListener('wheel', ev => {
      if (document.activeElement !== canvas && !document.fullscreenElement) ev.stopImmediatePropagation();
    }, {capture:true, passive:true});
  }
  orbit.addEventListener('start',()=>{if(walking)return;shotView=false;size();label();});
  setCamera(original);label();size();const observer=new ResizeObserver(size);observer.observe(stage);
  function applyState(stateId){
    if(bar)renderer.shadowMap.needsUpdate=true;
    const objects=new Map(actorObjects().map(obj=>[obj.id,obj]));
    model?.traverse(o=>{const id=o.userData.locationId||o.name,spec=objects.get(id);if(!spec)return;
      // Exported root transforms are glTF Y-up. Apply state coordinates at that boundary.
      o.position.set(spec.position[0],spec.position[2],-spec.position[1]);
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(...(spec.rotation||[0,0,0]).map(THREE.MathUtils.degToRad),'ZYX'));
      const basis=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
      o.quaternion.copy(basis.clone().multiply(q).multiply(basis.clone().invert()));
      o.visible=spec.visible!==false&&!(hidden&&(spec.role==='wall'||spec.role==='roof'));
    });
    for(const lamp of scene.children.filter(o=>o.isLight))lamp.intensity=(lamp.isHemisphereLight?2:3)*e.states[stateId].light;
  }
  const loading=node('p',word('3D 세트를 여는 중','Loading 3D set'),controls);
  // file:// pages cannot fetch the GLB; review pages carry its bytes in LOCATION_GLB.
  const inline=(window.LOCATION_GLB||{})[e.glb],loader=new GLTFLoader(),loaded=g=>{
    if(disposed){g.scene.traverse(o=>o.geometry?.dispose());return;}
    model=g.scene; // glTF is Y-up; return to the contract's Blender Z-up basis.
    if(bar) model.traverse(obj=>{
      if(!obj.isMesh)return;
      obj.receiveShadow=true;
      obj.castShadow=!['roof','wall'].includes(obj.userData.role);
    });
    model.rotation.x=Math.PI/2;scene.add(model);
    applyState(selectedState);refreshActors();loading.textContent=word('3D 세트 준비됨','3D set ready');stage.dataset.ready='true';
  },failed=err=>{
    if (bar) {
      if (disposed) return;
      dispose();
      bar.clear();
      controls.hidden = true;
      unavailable(word('3D 세트를 열지 못했습니다.', 'Could not load the 3D set.'));
      return;
    }
    loading.textContent=word('3D 파일을 열지 못했습니다. 로컬 HTTP 서버로 열어 주세요. ','Cannot load 3D file. Open via a local HTTP server. ')+err.message;stage.dataset.error='true';};
  try {
    if(inline)loader.parse(Uint8Array.from(atob(inline),c=>c.charCodeAt(0)).buffer,'',loaded,failed);
    else loader.load(url(e.glb),loaded,undefined,failed);
  } catch(err) { failed(err); }
  const ray=new THREE.Raycaster();renderer.domElement.addEventListener('dblclick',ev=>{const r=renderer.domElement.getBoundingClientRect();const rw=shotView?Math.min(r.width,r.height*original.width/original.height):r.width,rh=shotView?rw*original.height/original.width:r.height;ray.setFromCamera(new THREE.Vector2((ev.clientX-r.left-(r.width-rw)/2)/rw*2-1,-(ev.clientY-r.top-(r.height-rh)/2)/rh*2+1),cam);const hit=ray.intersectObjects(model?[model]:[],true).find(h=>h.object.visible);if(hit){objectSelect.value=hit.object.userData.locationId||hit.object.name;objectSelect.onchange();}});
  function draw(){if(disposed)return;walk(Math.min(clock.getDelta(),.1));const w=stage.clientWidth,h=stage.clientHeight;renderer.setScissorTest(false);renderer.clear();if(shotView){const ratio=original.width/original.height;const rw=Math.min(w,h*ratio),rh=rw/ratio;renderer.setViewport((w-rw)/2,(h-rh)/2,rw,rh);}else renderer.setViewport(0,0,w,h);renderer.render(scene,cam);raf=requestAnimationFrame(draw);}draw();
  const spatial=node('details',null,host);spatial.hidden=!!e.sheet;node('summary',word('LLM 공간 정보 · 저장된 촬영 구도','LLM spatial evidence · saved shot'),spatial);
  node('p',word('자유 관찰과 상태 변경안은 아래 근거를 갱신하지 않습니다. 변경안을 적용한 뒤 다시 렌더하세요.','Exploration and proposals do not update this evidence. Apply changes and render again.'),spatial);
  if(e.spatial){node('pre',JSON.stringify(e.spatial,null,2),spatial,'location-spatial');const a=node('a',word('공간 정보 JSON 내려받기','Download spatial JSON'),spatial);a.href=url(e.spatialAsset.path);a.download='spatial.json';}
  else node('p',word('공간 정보가 없습니다. 장소를 다시 렌더하면 생성됩니다.','No spatial evidence. Render this location to generate it.'),spatial);
  if (!bar) {
    const compare=node('div',null,host,'location-compare');
    for(const item of stills(e)){
      const fig=node('figure',null,compare);
      const image=node('img',null,fig);
      image.src=item.src;
      image.alt=e.name+' '+item.label;
      node('figcaption',item.label,fig);
    }
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    window.removeEventListener('blur',clearKeys);
    cancelAnimationFrame(raf);
    observer.disconnect();
    orbit.dispose();
    light.shadow.dispose();
    scene.traverse(o=>{
      o.geometry?.dispose();
      for(const mat of (Array.isArray(o.material)?o.material:[o.material])){
        if(!mat)continue;
        for(const v of Object.values(mat))if(v?.isTexture)v.dispose();
        mat.dispose();
      }
    });
    renderer.dispose();
  }
  return dispose;
}
mount();
