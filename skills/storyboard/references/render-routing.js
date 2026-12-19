/* One semantic routing contract for planning, the approval page and production. */
(function(root){
 'use strict';
 const productionMode = () => typeof module === 'object' && module.exports ? require('./production-mode.js') : root.PRODUCTION_MODE;
 const PURPOSES={motion_explanation:'motion_html',portrait:'still_camera',atmosphere:'still_camera',place:'still_camera',detail:'still_camera',human_process:'character_html',mechanism:'object_html',physical_state:'object_html',comparison:'data_graph',trend:'data_graph',share:'data_graph',distribution:'data_graph',geographic:'data_graph',timeline:'data_graph',live_action:'generated_video',evidence_quote:'editorial_html',verdict:'editorial_html',archive:'stock_video'};
 // A purpose's default route comes first; free real footage may stand in where the actual place, era or action carries the cut (render-routing.md §Routes).
 const ALTERNATIVES={comparison:['motion_html'],trend:['motion_html'],share:['motion_html'],timeline:['motion_html'],live_action:['stock_video'],atmosphere:['stock_video'],place:['stock_video']};
 // The still lane's nine window moves (still-camera.js state()); tilt is the vertical pan — the scale-by-time move of L13.
 const STILL_CAMERA_EFFECTS=['focus-in','rack-focus','approach','pull','pan','tilt','push','reveal','parallax','hold'];
 const LABELS={motion_html:'모션그래픽 · HTML',still_camera:'정지 이미지 · 카메라 무빙',character_html:'3D 캐릭터 · HTML',object_html:'3D 사물 · HTML',data_graph:'수치·그래프 · HTML',generated_video:'영상 생성',editorial_html:'짧은 인용·결론 · HTML',stock_video:'외부 영상 · 무료 소재'};
 const CHARTS={comparison:['bar','dot'],trend:['line'],share:['stacked-bar','donut','pie'],distribution:['histogram'],geographic:['map'],timeline:['timeline']};
 const text=x=>typeof x==='string'&&!!x.trim();
 // Keep the authoring decision on the scene. Older renderers consume a flat list of
 // shots, with shot-specific action, camera and chart data alongside the effective route.
 function withSceneRender(card, route, forStorage = false) {
  const plan = {...card.shot};
  const {mode, purpose, reason, ...details} = plan.render || {};
  let visual = card.visual;
  if (!forStorage && mode && mode !== route.mode) {
   if (route.mode === 'still_camera') {
    const techniques = typeof module === 'object' && module.exports ? require('./film-techniques.js') : root.FILM_TECHNIQUES;
    if (Array.isArray(plan.techniques)) plan.techniques = plan.techniques.filter(pick => {
     const entry = techniques.byId[pick.id];
     return !(entry?.category === 'camera' && (entry.fields.movement || entry.fields.focus || entry.fields.accent));
    });
    if (visual?.camera) {
     const {movement, speed, amplitude, target, path, purpose, cue, end, ...camera} = visual.camera;
     visual = {...visual, camera:Object.keys(camera).length ? camera : undefined};
    }
   } else if (mode === 'still_camera') {
    delete details.camera;
    if (details.motionIntent?.type === 'intentional_still') delete details.motionIntent;
   }
  }
  const render = forStorage ? details : {...details, ...route};
  if (Object.keys(render).length) plan.render = render;
  else delete plan.render;
  return {...card, shot:plan, ...(visual ? {visual} : {})};
 }
 function sceneRenderShots(board, forStorage = false) {
  const cards = board.SCENES;
  if (!Array.isArray(cards) || !Array.isArray(board.STRUCTURE?.scenes)) return cards;
  const routes = new Map(board.STRUCTURE.scenes.filter(scene => scene?.render?.mode).map(scene => [scene.no, scene.render]));
  if (!routes.size) return cards;
  return cards.map(card => {
   const route = routes.get(card?.scene);
   return route && card && isDirectedCard(card) ? withSceneRender(card, route, forStorage) : card;
  });
 }
 function exempt(scene){return scene.type==='outro'||(scene.visual?.reuse===undefined&&!scene.visual?.video&&(['recording','screencast'].includes(scene.visual?.source)||scene.visual?.picture==='recording'))}
 function isDirectedCard(card) {
  return card.type !== 'broll' && !exempt(card) && card.visual?.reuse === undefined;
 }
 function suppliedFootage(card) {
  const visual = card.visual || {};
  return visual.reuse !== undefined || ['recording','screencast'].includes(visual.source) ||
   visual.picture === 'recording' || (visual.source === 'stock' && text(visual.clip));
 }
 // Match the blind read and the story handoff to what the chosen medium will show.
 function performedShotAction(card, scene) {
  if (suppliedFootage(card) && text(card.visual?.action)) return card.visual.action.trim();
  if ((scene?.render?.mode || card.shot?.render?.mode) === 'motion_html' && !suppliedFootage(card))
   return (card.shot?.motionGraphic?.beats || []).map(beat => beat?.action).filter(text).join(' ');
  return [card.timeline?.action, card.shot?.videoDesign?.action, card.visual?.action].find(text)?.trim() || '';
 }
 function sceneVideoIssue(scene, cards) {
  const mode = scene?.render?.mode;
  if (mode && mode !== 'generated_video') return 'the scene render route is ' + mode;
  const supplied = cards.filter(card => suppliedFootage(card));
  if (!supplied.length) {
   const other = !mode && cards.find(card => card.shot?.render?.mode && card.shot.render.mode !== 'generated_video');
   return other ? 'shot ' + other.id + ' uses ' + other.shot.render.mode + '. Select its authored edit route.' : null;
  }
  const ids = supplied.map(card => card.id).join(', ');
  if (supplied.length === cards.length)
   return 'supplied footage ' + ids + ' plays its existing clip. Clear an obsolete generated route with storyboard_apply.scenes [{no, render:null}].';
  return 'supplied footage ' + ids + ' shares a generated take with ' + cards.filter(card => !suppliedFootage(card)).map(card => card.id).join(', ') +
   '. Give the supplied insert its own scene and preserve its original clip.';
 }
 // Only editorial decisions belong to the director's handoff. Source assets, frame
 // timings, generated prompts and the finished slide belong to later stages.
 function directorRenderFindings(board, {allowLegacyShots = false} = {}) {
  const findings = [];
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(scene => [scene.no, scene]));
  const reported = new Set();
  const cardsByScene = new Map();
  for (const card of board.SCENES || []) {
   if (!['broll','outro'].includes(card.type)) {
    if (!cardsByScene.has(card.scene)) cardsByScene.set(card.scene, []);
    cardsByScene.get(card.scene).push(card);
   }
  }
  for (const [no, cards] of cardsByScene) {
   const owner = scenes.get(no);
   if (owner?.render?.mode !== 'generated_video') continue;
   const issue = sceneVideoIssue(owner, cards);
   if (issue) findings.push({code:'scene_render_direction',where:'scene ' + no,what:issue});
  }
  for (const card of board.SCENES || []) {
   const scene = scenes.get(card.scene);
   const route = scene?.render;
   const report = (what, onScene = false) => {
    const where = !scene ? 'shot ' + card.id : 'scene ' + scene.no + (onScene ? '' : ' shot ' + card.id);
    const key = where + ' ' + what;
    if (!reported.has(key)) findings.push({code:'scene_render_direction', where, what});
    reported.add(key);
   };
   if (allowLegacyShots && !route && Object.hasOwn(LABELS, card.shot?.render?.mode)) continue;
   const directed = isDirectedCard(card);
   const visual = card.visual || {};
   if ((card.narration || []).some(line => text(line?.tts)) &&
       (!directed || suppliedFootage(card) || route?.mode !== 'generated_video'))
    report('This spoken line needs a generated scene with its own native soundtrack. Keep the exact line on its video take. A supplied recording can play its original audio.');
   if (!scene || ['broll','outro'].includes(card.type)) continue;
   if (!directed) {
    if (visual.reuse !== undefined) {
     const issues = productionMode().reuseErrors(card);
     for (const issue of issues) report(issue);
    } else if (!text(card.visual?.clip) || !text(card.visual?.shot) || !text(card.visual?.action)) {
     report('For a supplied recording, name the clip, what is visible and the recorded action in visual.clip, visual.shot and visual.action.');
    }
    continue;
   }
   if (!route || !Object.hasOwn(LABELS, route.mode)) {
    report('Choose scenes[].render.mode with storyboard_scene before handing off this scene.', true);
    continue;
   }
   const fullVideo = board.PRODUCTION?.mode === 'full_video' && route.mode === 'generated_video';
   if (route.purpose !== undefined && !Object.hasOwn(PURPOSES, route.purpose))
    report('Choose a supported scenes[].render.purpose.', true);
   if (Object.hasOwn(PURPOSES, route.purpose) && !(fullVideo && route.purpose !== 'archive') &&
       !modesFor(route.purpose).includes(route.mode) &&
       !(route.purpose === 'place' && route.mode === 'generated_video' && productionMode()?.isDrone(card.visual?.camera)))
    report(route.purpose + ' calls for ' + modesFor(route.purpose).join(' or ') + '. Revise the purpose or mode with storyboard_scene.');
   if (['no_video','stills_only'].includes(board.PRODUCTION?.mode) && route.mode === 'generated_video')
    report('The saved production mode excludes generated video. Choose a compatible scene route.', true);
   const plan = card.shot || {}, detail = plan.render || {};
   if (route.mode === 'motion_html') {
    const graphic = plan.motionGraphic;
    const catalog = typeof module === 'object' && module.exports ? require('./motion-graphics.js') : root.MOTION_GRAPHICS;
    if (!graphic || graphic.version !== 1 || !Object.hasOwn(catalog.TYPES, graphic.type) ||
        !['data','recording','reenactment','metaphor'].includes(graphic.evidence) || !text(graphic.intent) ||
        !Array.isArray(graphic.beats) || !graphic.beats.length ||
        graphic.beats.some((beat, i) => !text(beat?.action) || !Number.isFinite(beat.at) ||
         beat.at < 0 || beat.at > 1 || (i > 0 && beat.at <= graphic.beats[i-1].at)))
     report('Set shot_icons.shots[].motionGraphic with the graphic type, viewer takeaway, evidence and ordered visible beats.');
    const familyRoute = catalog.TYPES[graphic?.type]?.route;
    if (['stock_video','object_html','character_html'].includes(familyRoute) || graphic?.evidence === 'recording')
     report('Use the source footage or physical subject route for this design. An authored diagram can represent a reenactment or metaphor.');
   } else if (route.mode === 'data_graph') {
    const data = detail.data;
    if (!CHARTS[route.purpose]?.includes(data?.chart) || !text(data?.source) ||
        !text(data?.unit) || !Array.isArray(data?.values) || data.values.length < (data.chart === 'map' ? 1 : 2) ||
        data.values.some(value => !text(value?.label) || (route.purpose === 'timeline' ? !text(value.date) :
         !Number.isFinite(value.value) && !(data.chart === 'map' && value.value === null))))
     report('Supply the chart, source, unit and labelled values in shot.render.data.');
   } else if (['character_html','object_html'].includes(route.mode)) {
    if (!text(detail.action)) report('Describe the visible change in shot.render.action.');
    if (route.mode === 'character_html' && !detail.actors?.some(text)) report('Name the performers in shot.render.actors.');
   } else if (route.mode === 'editorial_html' && route.purpose === 'evidence_quote') {
    if (!text(detail.evidence?.source) || !text(detail.evidence?.quote)) report('Supply the source and exact quotation in shot.render.evidence.');
   }
  }
  return findings;
 }
 function recommend(purpose){return PURPOSES[purpose]||null}
 function modesFor(purpose){const d=PURPOSES[purpose];return d?[d].concat(ALTERNATIVES[purpose]||[]):[]}
 const httpUrl=s=>typeof s==='string'&&/^https?:\/\/\S+$/.test(s);
 /* visual.license — the record every supplied stock file carries (scenes-schema §stock material). A monetized cut
    exercises commercial use and modification, so both must be true; share-alike is refused because the edited cut
    would inherit its terms. */
 function checkLicense(v){
  const l=v&&v.license,errors=[],bad=s=>errors.push('visual.license: '+s);
  if(!l||typeof l!=='object')return ['visual.license: a stock file records provider, url, license, licenseUrl, commercial, modify, attributionRequired and retrievedAt'];
  if(!text(l.provider))bad('provider is required (pexels, pixabay, nasa, commons, kogl, …)');
  if(!httpUrl(l.url))bad('url must be the item page where the license is shown');
  if(!text(l.license))bad('license must name the license (Pexels License, CC0, CC BY 4.0, 공공누리 제1유형, …)');
  if(!httpUrl(l.licenseUrl))bad('licenseUrl must link the license text');
  if(l.commercial!==true)bad('commercial must be true — a monetized short is commercial use');
  if(l.modify!==true)bad('modify must be true — trimming, grading and subtitles are modifications');
  if(l.shareAlike===true)bad('share-alike material spreads its terms to the edited cut; use public domain, CC0, CC BY or a platform license');
  if(typeof l.attributionRequired!=='boolean')bad('attributionRequired must be true or false');
  if(l.attributionRequired===true&&!text(l.attribution))bad('attribution text is required when the license asks for credit');
  if(!Number.isFinite(Date.parse(l.retrievedAt)))bad('retrievedAt must be the download date (ISO)');
  return errors;
 }
 function framePlan(scene){
  const v=scene.visual||{}, f=v.frames||{}, end=f.end||v.video?.lastImagePath||v.lastImagePath||v.imagePair?.end||'';
  return {mode:f.mode||(end?'first_last':'first'),start:f.start||v.bg||v.src||v.imagePair?.start||'',end,reason:f.reason||'',endState:f.endState||''};
 }
 function checkFrames(scene,{draft=false,advice=[]}={}){
  const v=scene.visual||{},f=v.frames,p=framePlan(scene),errors=[];
  const bad=s=>errors.push('visual.frames: '+s);
  if(f){
   if(!['first','first_last','reference'].includes(f.mode))bad('mode must be first, first_last or reference');
   // first follows from a silent shot and reference from an on-screen line; only a pinned end frame is a choice to explain.
   if(f.mode==='first_last'&&!text(f.reason))advice.push('visual.frames: record why this shot pins its end frame');
   if(f.mode==='first_last'&&!text(f.endState))advice.push('visual.frames: describe the visible final state');
  }
  const starts=[v.frames?.start,v.bg,v.imagePair?.start].filter(Boolean);
  if(v.frames?.start&&new Set(starts).size>1)bad('the displayed start frame and visual.bg disagree');
  const ends=[v.frames?.end,v.video?.lastImagePath,v.lastImagePath,v.imagePair?.end].filter(Boolean);
  if(new Set(ends).size>1)bad('the displayed end frame and generation lastImagePath disagree');
  if(['first','reference'].includes(p.mode)&&p.end)bad('first-only mode cannot carry an end frame');
  if(p.mode==='first_last'){
   if(!draft&&(!text(p.start)||!text(p.end)))bad('both start and end images are required before generation');
   if(p.start&&p.start===p.end)bad('start and end must be distinct images');
  }
  return errors.concat(checkImageReferences(scene,{draft}));
 }
 // References describe conditioning assets, never implicit temporal frames.
 const IMAGE_ROLES=['character','bystander','prop','background','style','composition','continuity'];
 const IMAGE_USES=['image','video','both'];
 function hasStructuredImages(scene){return scene.visual?.frames?.start!==undefined||scene.visual?.references!==undefined;}
 function imageReferences(scene){
  const v=scene.visual||{};
  if(Array.isArray(v.references))return v.references;
  const settings=v.video||(typeof v.clip==='object'?v.clip:v);
  return (Array.isArray(settings.referenceImagePaths)?settings.referenceImagePaths:[]).map((p,i)=>({id:'legacy-'+(i+1),path:p,role:'continuity',use:'video',purpose:'Legacy reference; role not authored',legacy:true}));
 }
 function referenceConstraints(ref) {
  return ['preserve','avoid'].map(key => Array.isArray(ref[key]) && ref[key].length
   ? (key === 'preserve' ? 'Preserve: ' : 'Do not take from this reference: ') + ref[key].join('; ') + '.' : '').filter(Boolean).join(' ');
 }
 function checkImageReferences(scene,{draft=false}={}){
  const v=scene.visual||{},errors=[],bad=s=>errors.push('visual.references: '+s);
  if(v.references===undefined)return errors;
  if(!Array.isArray(v.references)){bad('must be an array');return errors;}
  if(!v.frames||!['first','first_last','reference'].includes(v.frames.mode))bad('declare visual.frames.mode for explicit input planning');
  const ids=new Set();
  v.references.forEach((ref,i)=>{
   if(!ref||typeof ref!=='object'||Array.isArray(ref)){bad('entry '+i+' must be an object');return;}
   if(!text(ref.id)||['start','end'].includes(ref.id)||/^keyframe-/.test(ref.id)||ids.has(ref.id))bad('entry '+i+' needs a unique id');
   ids.add(ref.id);
   if(!IMAGE_ROLES.includes(ref.role))bad('entry '+i+' needs a supported role');
   if(!IMAGE_USES.includes(ref.use))bad('entry '+i+' needs use image, video or both');
   if(!text(ref.purpose))bad('entry '+i+' needs a concrete purpose');
   for(const key of ['preserve','avoid'])if(ref[key]!==undefined&&(!Array.isArray(ref[key])||ref[key].some(item=>!text(item))))bad('entry '+i+' '+key+' needs non-empty text entries');
   if(!draft&&!text(ref.path))bad('entry '+i+' needs an image path before generation');
   if(ref.path!==undefined&&(typeof ref.path!=='string'||/^[a-z][a-z0-9+.-]*:|^[/\\]{2}|[\x00-\x1f]/i.test(ref.path)))bad('entry '+i+' must use a local image path');
  });
  if(v.frames?.keyframes!==undefined){
   const settings=v.video||(typeof v.clip==='object'?v.clip:{});
   const klingMiddle=settings.engine==='kling' || settings.model==='kling-4.0';
   const maxKeyframes=klingMiddle?8:6;
   if(!Array.isArray(v.frames.keyframes)||!v.frames.keyframes.length||v.frames.keyframes.length>maxKeyframes||(!klingMiddle&&v.frames.mode!=='first_last'))bad(`keyframes need ${klingMiddle?'1..8':'first_last with 1..6'} intermediate states`);
   else v.frames.keyframes.forEach((key,i)=>{
    if(!key||typeof key!=='object'||!Number.isFinite(key.atSeconds)||key.atSeconds<=0||!text(key.state)||(!draft&&!text(key.image)))bad('keyframe '+i+' needs time, state and image');
   });
  }
  const settings=v.video||(typeof v.clip==='object'?v.clip:v);
  if(settings.referenceImagePaths!==undefined){
   const paths=v.references.filter(r=>r&&['video','both'].includes(r.use)).map(r=>r.path);
   if(JSON.stringify(paths)!==JSON.stringify(settings.referenceImagePaths))bad('legacy referenceImagePaths disagree with authored video references');
  }
  const videoOrAudio=[settings.referenceVideoPaths,settings.referenceVideoUrls,settings.referenceVideoTaskIds,settings.referenceAudioPaths,v.characterInputs].some(list=>Array.isArray(list)&&list.length);
  if(v.frames?.mode==='reference'&&!videoOrAudio&&!v.references.some(r=>r&&['video','both'].includes(r.use)))bad('reference mode needs video references');
  if(v.frames?.mode==='first'&&!draft&&!text(framePlan(scene).start))bad('first mode needs a start image');
  return errors;
 }
 /* The previz lane (blender-previz.md §6). Every generated_video cut pre-renders its camera and
    blocking in 3D first (user directive 2026-09-11): a Blender or three.js clip rendered at the cut
    length rides the Seedance reference route as Video 1 with the source still as Image 1, or — on a
    host video tool that takes no clip — shapes the still (edited from the previz's first frame) and
    the prompt. The clip's bytes are bound by hash so the approved camera and timing are what the
    vendor receives, and the clip and the camera slot must agree: a prompt that fights the clip drifts. */
 const PREVIZ_RENDERERS=['blender','threejs'];
 const PREVIZ_HANDOFFS=['reference_video','frame_and_prompt'];
 // A storyboard-relative file: no scheme, no absolute path, no .. segment — the clip is served to the vendor and hashed from here.
 const localFile=(s,ext)=>text(s)&&ext.test(s)&&!/^[a-z][a-z0-9+.-]*:/i.test(s)&&!/^[\/\\]/.test(s)&&!/(^|[\/\\])\.\.([\/\\]|$)/.test(s);
 function previzHandoff(scene){
  const v=scene.visual||{},video=v.video||{},p=video.previz||{};
  const engine=video.engine||v.engine||'seedance';
  return p.handoff||(engine==='host'?'frame_and_prompt':'reference_video');
 }
 function checkPreviz(scene,{draft=false,production=null,advice=[]}={}){
  const v=scene.visual||{},video=v.video,p=video&&video.previz,errors=[];
  if(p===undefined)return errors;
  const bad=s=>errors.push('visual.video.previz: '+s);
  if(!p||typeof p!=='object'||Array.isArray(p)){bad('must be the previz record { renderer, clip, firstFrame, sha256, fps, seconds, camera }');return errors;}
  if(scene.shot?.render?.mode!=='generated_video')bad('a previz only belongs to a generated_video cut');
  if(!PREVIZ_RENDERERS.includes(p.renderer))bad('renderer must be blender (the blender_* bridge) or threejs (previz-template.html)');
  else if(production?.previz?.renderer&&p.renderer!==production.previz.renderer)bad('renderer "'+p.renderer+'" is not the one the user chose for this episode (PRODUCTION.previz.renderer "'+production.previz.renderer+'")');
  if(!localFile(p.clip,/\.(mp4|mov)$/i))bad('clip must be a storyboard-relative mp4/mov path (no scheme, no absolute path, no ..) — the rendered previz');
  if(!localFile(p.firstFrame,/\.png$/i))bad('firstFrame must be the storyboard-relative png of frame 1 (no scheme, no absolute path, no ..) — the composition the source still is edited from');
  if(!draft&&!/^[a-f0-9]{64}$/.test(p.sha256||''))bad('sha256 must identify the rendered previz bytes');
  const astra=(video.engine||v.engine)==='astra';
  if(astra&&video.numFrames!==undefined){
   const frames=video.numFrames,rate=video.frameRate??24;
   if(!Number.isInteger(frames)||frames<25||frames>361||(frames-1)%8!==0)
    bad('ASTRA numFrames must be 8k+1, from 25 through 361');
   if(!Number.isInteger(rate)||rate<24||rate>60||p.fps!==rate||!Number.isFinite(p.seconds)||Math.abs(p.seconds-frames/rate)>1e-6)
    bad('ASTRA previz seconds and fps must match numFrames / frameRate exactly');
  }else if(!Number.isInteger(p.seconds)||p.seconds<2)bad('seconds must be a whole number — the cut length the clip was rendered at; ASTRA fractional seconds require numFrames');
  if(!Number.isFinite(p.fps)||p.fps<24||p.fps>60)bad('fps must be 24–60 (24 for frame-for-frame QA)');
  const move=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
  if(!text(p.camera?.movement))bad('camera.movement records the move the clip performs, in the vocabulary of visual.camera.movement');
  else if(text(v.camera?.movement)&&move(v.camera.movement)!==move(p.camera.movement))bad('camera.movement "'+p.camera.movement+'" contradicts visual.camera.movement "'+v.camera.movement+'" — the prompt is written from the slot and would fight the clip; change the clip or the slot');
  const engine=video.engine||v.engine||'seedance',handoff=previzHandoff(scene);
  if(!PREVIZ_HANDOFFS.includes(handoff))bad('handoff must be reference_video (Seedance 2.x, the clip as Video 1) or frame_and_prompt (a host video tool that takes no clip)');
  if(engine==='host'){
   if(handoff!=='frame_and_prompt')bad('the host video tool takes no reference clip — handoff:"frame_and_prompt": the still is edited from firstFrame and the prompt carries the previz camera');
   return errors;
  }
  if(handoff==='frame_and_prompt')return errors;
  if(engine!=='seedance')bad('the previz travels on the Seedance reference route — set engine:"seedance"');
  if(video.modelPurpose!=='previz')bad('set modelPurpose:"previz"');
  const refs=video.referenceImagePaths;
  if(!Array.isArray(refs)||!refs.length||refs[0]!==v.bg)bad('referenceImagePaths[0] must be the source still (visual.bg) — "Image 1 is the first frame"');
  if(framePlan(scene).end)bad('no end frame — the reference route cannot carry last_frame');
  if(!draft){
   const prompt=String(video.prompt||'');
   if(!/\bvideo\s*1\b/i.test(prompt))advice.push('the prompt binds the clip as "Video 1" (2.5: "@Video 1")');
   if(!/\bimage\s*1\b.{0,40}first frame|first frame.{0,40}\bimage\s*1\b/i.test(prompt))advice.push('the prompt says "Image 1 is the first frame"');
   if(!/camera (movement|path|motion)|blocking|trajectory/i.test(prompt))advice.push('the prompt says what Video 1 supplies — camera movement, shot rhythm, subject trajectory, blocking');
   if(!/(do not|don't|never) reference (its|the) visual content/i.test(prompt))advice.push('the prompt closes the clay read with "Do not reference its visual content"');
  }
  return errors;
 }
 function checkScene(scene,{draft=false,production=null,format=root.FORMAT,advice=[]}={}){
  if(exempt(scene))return [];
  const warn=s=>advice.push('shot.render: '+s);
  const r=scene.shot?.render,v=scene.visual||{},errors=checkFrames(scene,{draft,advice}).concat(checkPreviz(scene,{draft,production,advice})),bad=s=>errors.push('shot.render: '+s);
  if(v.source==='stock'){
   checkLicense(v).forEach(m=>errors.push(m));
   if(text(v.bgPrompt))errors.push('visual.bgPrompt: a stock photo is a supplied file, not a generated one; drop bgPrompt');
  }
  if(!r||typeof r!=='object')return errors.concat(['shot.render: choose a supported mode and record purpose and reason before assets']);
  const pm=productionMode(), drone=pm?.isDrone(v.camera);
  if (v.camera?.preset==='drone-flythrough' && !pm) bad('drone-flythrough requires production-mode.js');
  if (pm) pm.droneSceneErrors(scene,{draft,advice}).forEach(bad);
  const fullVideo=production?.mode==='full_video';
  const options=modesFor(r.purpose);
  if(!options.length)warn('unknown purpose; use '+Object.keys(PURPOSES).join(', '));

  if(!LABELS[r.mode])bad('unknown mode; use '+Object.keys(LABELS).join(', '));
  else if(fullVideo&&r.mode!=='stock_video'){if(r.mode!=='generated_video')warn(r.purpose+' requires generated_video, not '+r.mode)}
  else if(options.length&&!options.includes(r.mode)&&!(drone&&r.purpose==='place'&&r.mode==='generated_video'))warn(r.purpose+' requires '+options.join(' or ')+', not '+r.mode);
  // In a full_video episode video is the episode's choice, so a generated cut needs no sentence for its route.
  if(!text(r.reason)&&!(fullVideo&&r.mode==='generated_video'))warn('reason must explain why this treatment conveys the cut');
  if(scene.shot?.motionGraphic){
   const mg=typeof module==='object'&&module.exports?require('./motion-graphics.js'):root.MOTION_GRAPHICS;
   if(mg){const result=mg.inspect(scene);result.errors.forEach(bad);result.advice.forEach(warn);}
   else warn('motion-graphics.js is missing from this storyboard');
  }
  if(r.mode==='motion_html'&&!scene.shot?.motionGraphic)bad('motion_html needs shot.motionGraphic');
  const info=scene.shot?.infoType;
  if(info==='statistic'&&!['comparison','trend','share','distribution','geographic'].includes(r.purpose))warn('statistic needs a quantitative purpose');
  if(info==='timeline'&&r.purpose!=='timeline')warn('timeline needs a timeline purpose');
  if(info==='principle'&&!['human_process','mechanism','physical_state'].includes(r.purpose))warn('principle needs a human process or a physical mechanism/state');
  if(['human_process','mechanism','physical_state'].includes(r.purpose)&&info!=='principle')warn('explanation purposes require infoType principle');
  if(CHARTS[r.purpose]&&info!==(r.purpose==='timeline'?'timeline':'statistic'))warn('chart purpose and infoType disagree');
  if(r.mode==='still_camera'){
   const camera=r.camera,speed=scene.visual?.camera?.speed;
   if(speed!==undefined&&!['very slow','slow','fast','very fast'].includes(speed))bad('still camera speed must be very slow, slow, fast or very fast');
   if(speed==='fast'&&scene.duration>6)warn('fast still camera requires duration <= 6 seconds');
   if(speed==='very fast'&&scene.duration>5)warn('very fast still camera requires duration <= 5 seconds');
   const region=p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1&&p[2]>0&&p[2]<=1&&p[3]>0&&p[3]<=1;
   if(!camera||!STILL_CAMERA_EFFECTS.includes(camera.effect))bad('still camera needs a supported effect');
   if(!text(camera?.target)||!text(camera?.reason))warn('describe the camera target and content-based reason');
   // L13 — a pan or tilt is a sentence from A to B: both ends are regions of the actual picture, and they differ.
   // A `tilt` is new and always names its two regions; a `pan` approved before 0.81.0 keeps the runtime's diagonal default, so it is held to the regions only once it names either.
   if(!draft&&(camera?.effect==='tilt'||(camera?.effect==='pan'&&(camera.focusFrom!==undefined||camera.focusTo!==undefined)))&&(!region(camera.focusFrom)||!region(camera.focusTo)))bad(camera.effect+' needs focusFrom and focusTo — the picture it starts on and the picture it settles on, as normalized x,y,rx,ry from the actual image');
   if(['pan','tilt'].includes(camera?.effect)&&region(camera.focusFrom)&&region(camera.focusTo)&&camera.focusFrom[0]===camera.focusTo[0]&&camera.focusFrom[1]===camera.focusTo[1])bad(camera.effect+' starts and ends on the same region; write where the window settles');
   if(['reveal','parallax'].includes(camera?.effect)&&!text(camera.layersPlan))warn('layered camera needs a prepared foreground and clean-background plan');
   if(!draft&&['focus-in','rack-focus','approach'].includes(camera?.effect)&&!region(camera.focusTo))bad('focusTo needs normalized x,y,rx,ry from the actual image');
   if(!draft&&camera?.effect==='rack-focus'&&!region(camera.focusFrom))bad('rack-focus needs a source focus region');
   if(!draft&&['reveal','parallax'].includes(camera?.effect)&&(!Array.isArray(camera.layers)||!camera.layers.length))bad('layered camera needs actual layer assets before production');
  }
  if(['character_html','object_html'].includes(r.mode)&&!text(r.action))warn('explanation needs a visible subject action, including before and after');
  if(r.mode==='character_html'&&(!Array.isArray(r.actors)||!r.actors.length||r.actors.some(a=>!text(a))))warn('character explanation needs actors who perform the action');
  if(r.mode==='object_html'&&Array.isArray(r.actors)&&r.actors.length)warn('object explanation must not add decorative actors');
  if(r.mode==='generated_video'){
   if(fullVideo){if(!text(r.action)&&![scene.timeline?.action,scene.shot?.videoDesign?.action,v.action].some(text))warn('full video needs a visible action or a spatial camera reveal');}
   else if(r.motionEssential!==true||!text(r.whyNotStill)||!text(r.action))warn('generated video needs essential continuous motion, action and whyNotStill');
  }
  if(r.mode==='stock_video'){
   if(!text(r.action))warn('stock video needs action: what the viewer sees happen in the clip');
   if(v.source!=='stock')bad('stock video needs visual.source "stock" with its license record');
   if(v.in!==undefined&&!(Number.isFinite(v.in)&&v.in>=0))bad('visual.in must be the trim start in seconds');
   if(!draft){
    if(!/^footage\/[A-Za-z0-9._-]+\.(mp4|mov|m4v|webm)$/.test(String(v.clip||'')))bad('stock video needs visual.clip under footage/ (mp4, mov, m4v or webm) before production');
    if(v.video||v.slide||scene.type==='broll')bad('stock video is a supplied file; it cannot also be a generated or slide handoff');
   }
  }
  if(r.mode==='editorial_html'){
   if(info!=='other')warn('an editorial quote/verdict uses infoType other');
   if(!Number.isFinite(scene.duration)||scene.duration<=0)bad('editorial duration must be finite and positive');
   else if(scene.duration>8)warn('a text-led quote/verdict usually needs at most 8 seconds');
   if(r.purpose==='evidence_quote'&&(!text(r.evidence?.source)||!text(r.evidence?.quote)))bad('evidence_quote needs evidence.source and the exact evidence.quote');
  }
if(r.mode==='data_graph'||(fullVideo&&CHARTS[r.purpose])){

   const data=r.data;
   if(!text(data?.title)&&!text(scene.title))bad('data graph needs data.title (or scene.title) naming the quantity being compared');
   if(!data||!text(data.source)||!text(data.unit)||!CHARTS[r.purpose]?.includes(data.chart))bad('data needs a source, unit and chart suited to its purpose');
   const values=data?.values;
   if(!Array.isArray(values)||values.length<(data.chart==='map'?1:2)||values.some(p=>!p||!text(p.label)||(r.purpose==='timeline'?!text(p.date):!(Number.isFinite(p.value)||(data.chart==='map'&&p.value===null)))))bad('data needs labelled finite source values: at least two, or one for a map (dated events for timeline; explicit null is missing map data)');
   if(['bar','histogram','stacked-bar','donut','pie'].includes(data?.chart)&&data.baseline!==0)bad('length/area charts need baseline 0');
   if(r.purpose==='share'&&Array.isArray(values)&&(!Number.isFinite(data.total)||data.total<=0||values.some(p=>p?.value<0)||Math.abs(values.reduce((sum,p)=>sum+(p?.value||0),0)-data.total)>Math.abs(data.total)*1e-9))bad('part-to-whole values must sum to the stated total');
   if(r.purpose==='share'&&data?.unit==='%'&&data.total!==100)bad('percentage shares need total 100');
   checkData(data,(scene.narration||[]).length,{wide:format==='youtube-long-16x9',advice}).forEach(bad);
  }
  // Draft validates meaning; production also validates the selected renderer's handoff.
  if(!draft){
   const slide=v.slide,generated=v.reuse!==undefined||!!v.video||scene.type==='broll'||(scene.type==='quote'&&!!v.clip);
   if(r.mode==='still_camera'){
    if(!Number.isFinite(scene.duration)||scene.duration<=0)bad('still camera needs a finite positive duration');
    if(!text(v.bg))bad('still camera needs its source image');
    if(generated)bad('still camera cannot hand off to generated video');
    if(slide&&slide.kind!=='camera')bad('a still-camera HTML wrapper must use kind camera, not an explanation kind');
    if(!slide||slide.kind!=='camera'||slide.motion!==true)bad('still camera needs the shared camera HTML runtime for a verifiable image and camera handoff');
   }
   if(['character_html','object_html','data_graph','motion_html'].includes(r.mode)){
    if(generated)bad('an explanation cannot hand off to generated video');
    if(!slide||slide.kind!=='diagram'||slide.motion!==true||slide.treatment!=='editorial')bad('explanation needs an editorial motion diagram');
    if(r.mode==='data_graph'&&(slide?.subject?.kind!=='data'||slide?.object))bad('graph explanation needs a data subject without a physical 3D object');
    if(['character_html','object_html'].includes(r.mode)&&(slide?.subject?.kind!=='object'||slide?.object?.renderer!=='mesh'))bad('physical explanation needs a real mesh object subject');
   }
   if(r.mode==='generated_video'&&(!generated||slide))bad('generated video needs a video handoff without a slide');
   if(r.mode==='generated_video'&&!fullVideo&&!text(v.why))warn('visual.why can describe why video conveys the cut');
   if(r.mode==='generated_video'&&v.video&&v.reuse===undefined&&v.video.previz===undefined)warn('A Blender or three.js previz can guide camera and blocking; record visual.video.previz when supplying that reference to the model');
   if(r.mode==='editorial_html'&&(generated||!slide||slide.kind!=='diagram'||slide.motion!==true||slide.treatment!=='editorial'||slide.subject?.kind!=='type'||slide.object))bad('editorial quote/verdict needs a text subject on an editorial motion diagram');
   if(r.mode==='data_graph'&&slide?.chartRenderer!=='svg-v1')bad('data graphs require chartRenderer svg-v1 and the shared chart template');
  }
  return errors;
 }
 function checkData(data,segments,{wide=false,advice=[]}={}){
  // Label budgets, circular radius and separator-share geometry must match chart-runtime.js.

  if(!data)return [];
  const errors=[],values=Array.isArray(data.values)?data.values:[],labels=values.map(v=>v?.label);
  if(new Set(labels).size!==labels.length)errors.push('chart labels must be unique');
  if(labels.some(l=>!text(l)||Array.from(l).length>24))errors.push('chart labels must have 1..24 characters; use concise source-faithful names');
  const wrap=(value,limit)=>{
   const rows=[];let line='';
   for(const word of String(value).split(/\s+/).filter(Boolean)){
    const candidate=line?line+' '+word:word;
    if(Array.from(candidate).length<=limit){line=candidate;continue;}
    if(line){rows.push(line);line='';}let chars=Array.from(word);
    while(chars.length>limit){rows.push(chars.slice(0,limit).join(''));chars=chars.slice(limit);}
    line=chars.join('');
   }
   if(line)rows.push(line);return rows.length;
  };
  const max=data.chart==='map'?(data.map?.mode==='symbol'?12:250):['line','histogram'].includes(data.chart)?12:data.chart==='timeline'?4:data.chart==='stacked-bar'?6:['bar','dot'].includes(data.chart)?4:5;
  if(values.length>max)advice.push('chart exceeds '+max+' marks; split the comparison into readable cuts');
  if(['bar','dot'].includes(data.chart)&&values.reduce((sum,v)=>sum+wrap(v?.label||'',16)*44*1.15+60.2,0)>496)advice.push('chart labels need more vertical space; shorten source-faithful labels or split the cut');
  if(data.chart==='stacked-bar'&&values.some(v=>Array.from(String(v?.label||'')).length>12)&&values.length>4)advice.push('long share labels need at most four parts; shorten labels or split the cut');
  if(['donut','pie'].includes(data.chart)){
   if(values.reduce((sum,v)=>sum+wrap(v?.label||'',6)*44*1.15+50,0)>600)advice.push('circular chart labels exceed the phone-height budget; shorten source-faithful labels or split the composition');
   const minShare=wide?6/(2*Math.PI*Math.min(1158*.235,699*.32)):.0084;
   if(values.some(v=>Number.isFinite(v?.value)&&v.value/data.total<minShare))advice.push('circular share below '+(minShare*100).toFixed(2)+'%; separators cover it: combine only with source support or split the cut');
  }
  if(data.domain!=null){
   const d=data.domain,finite=values.filter(v=>Number.isFinite(v?.value)).map(v=>v.value);
   if(!Array.isArray(d)||d.length!==2||!d.every(Number.isFinite)||d[1]<=d[0]||d[0]>Math.min(0,...finite)||d[1]<Math.max(0,...finite))errors.push('data.domain needs finite [lo,hi], lo <= min(0,values), hi >= max(0,values), hi > lo');
  }
  if(data.surface!=null&&!['paper','ink'].includes(data.surface))errors.push('chart surface must be paper or ink');
  if(data.material!=null&&data.material!=='liquid-glass')errors.push('unsupported chart material');
  if(data.material==='liquid-glass'&&(data.chart!=='stacked-bar'||!data.reveal))errors.push('liquid-glass currently needs a staged stacked-bar');
  if(data.decimals!=null&&(!Number.isInteger(data.decimals)||data.decimals<0||data.decimals>3))errors.push('chart decimals must be 0..3');
  if(data.chart==='line'||data.chart==='timeline'){
   const dates=values.map(v=>{
    const s=v?.date;if(typeof s!=='string'||!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s))return NaN;
    const full=s.length===4?s+'-01-01':s.length===7?s+'-01':s,t=Date.parse(full);
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===full?t:NaN;
   });
   if(dates.some((d,i)=>!Number.isFinite(d)||(i>0&&d<=dates[i-1])))errors.push('time charts need strictly increasing ISO dates; spacing follows elapsed time');
   if(data.chart==='timeline'&&dates.some((d,i)=>i>0&&(d-dates[i-1])/(dates[dates.length-1]-dates[0])<.27))errors.push('timeline events overlap at phone size; split clustered events into a separate cut without changing their dates');
  }
  if(data.chart==='histogram'&&values.some((v,i)=>!Number.isFinite(v?.from)||!Number.isFinite(v?.to)||v.to<=v.from||v.value<0||(i>0&&v.from!==values[i-1].to)||(i>0&&Math.abs((v.to-v.from)-(values[0].to-values[0].from))>1e-9)))errors.push('histogram needs contiguous equal-width from/to bins and nonnegative frequencies');
  if(data.chart==='map')errors.push(...checkMap(data));
  const beats=data.beats;
  if(data.reveal!=null){
   const r=data.reveal,window=w=>w&&Number.isFinite(w.startMs)&&Number.isFinite(w.endMs)&&w.startMs>=0&&w.endMs>w.startMs;
   if(data.chart!=='stacked-bar'||!window(r.total)||!Array.isArray(r.parts)||r.parts.length!==values.length||new Set(r.parts.map(p=>p?.label)).size!==values.length||r.parts.some(p=>!labels.includes(p?.label)||!window(p)||p.startMs<r.total.endMs))errors.push('staged share reveal needs a total window and one finite ordered window per source label after the total');
   else if(r.parts.some((p,i)=>i>0&&p.startMs<r.parts[i-1].endMs))errors.push('staged share reveal part windows must not overlap');
  }
  if(!Array.isArray(beats)||!beats.length||beats.length!==segments)errors.push('chart beats need one group, focus and insight per narration segment');
  else beats.forEach((b,i)=>{
   if(b?.group!==i+1||!Array.isArray(b.focus)||!b.focus.length||new Set(b.focus).size!==b.focus.length||b.focus.some(l=>!labels.includes(l))||!text(b.insight))errors.push('chart beat '+(i+1)+' needs its group, unique existing focus labels and a concrete insight');
   if(data.chart==='map'&&b?.focus?.length>1)errors.push('map beats focus on one location at a time for unambiguous geographic labels');
   const focus=x=>JSON.stringify(Array.isArray(x)?[...x].sort():x);
   if(i>0&&focus(b?.focus)===focus(beats[i-1]?.focus))errors.push('chart beat '+(i+1)+' repeats the same focus; shorten the cut or reveal another comparison');
  });
  return errors;
 }
 // Inline WGS84 geometry keeps rendering offline and binds geography to the scene hash.
 function checkMap(data){
  const errors=[],m=data.map||{},values=Array.isArray(data.values)?data.values:[];
  if(!['choropleth','symbol'].includes(m.mode))errors.push('map.mode must be choropleth or symbol');
  if(!text(m.source)||!text(m.license))errors.push('map needs boundary source and license attribution');
  if(m.projection!=='equal-area')errors.push('map.projection must be equal-area');
  if(m.mode==='choropleth'&&!['rate','density'].includes(m.measure))errors.push('choropleth needs a normalized rate or density; use symbol for counts');
  if(data.unit==='%'&&values.some(v=>v?.value>100))errors.push('percentage map values cannot exceed 100');
  if(values.some(v=>v?.value!==null&&(!Number.isFinite(v?.value)||v.value<0))||!values.some(v=>Number.isFinite(v?.value)))errors.push('map needs nonnegative values and at least one measured value; null means no data');
  const features=m.geojson?.features;
  if(m.geojson?.type!=='FeatureCollection'||!Array.isArray(features)||!features.length||features.length>500)return [...errors,'map needs an inline GeoJSON FeatureCollection with 1..500 Polygon/MultiPolygon features'];
  const ids=new Set(),points=[];let count=0;
  const coordinate=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
  for(const f of features){
   if(f?.type!=='Feature'||!text(f.id)||ids.has(f.id))errors.push('map features need unique string ids');
   ids.add(f?.id);
   const g=f?.geometry,polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:null;
   if(!Array.isArray(polys)||!polys.length){errors.push('map geometry must be Polygon or MultiPolygon');continue}
   for(const polygon of polys){
    if(!Array.isArray(polygon)||!polygon.length){errors.push('map polygon needs rings');continue}
    for(const ring of polygon){
     if(!Array.isArray(ring)||ring.length<4||ring.some(p=>!coordinate(p))){errors.push('map rings need at least four valid WGS84 coordinates');continue}
     count+=ring.length;if(count>100000)return [...errors,'simplify map boundaries to at most 100000 coordinates while preserving topology'];for(const point of ring)points.push(point);
     if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])errors.push('map rings must close');
     if(ring.some((p,i)=>i>0&&Math.abs(p[0]-ring[i-1][0])>180))errors.push('split map geometry at the antimeridian before rendering');
     const area=ring.slice(1).reduce((a,p,i)=>a+ring[i][0]*p[1]-p[0]*ring[i][1],0);
     if(Math.abs(area)<1e-10)errors.push('map rings must enclose an area');
    }
   }
  }
  if(count>100000)errors.push('simplify map boundaries to at most 100000 coordinates while preserving topology');
  if(m.geojson.crs)errors.push('map coordinates must use WGS84 longitude/latitude without a custom CRS');
  if(m.mode==='choropleth'){
   const regions=values.map(v=>v?.regionId);
   if(regions.some(id=>!ids.has(id))||new Set(regions).size!==regions.length)errors.push('choropleth values need unique regionId matches in the boundary features');
  }
  if(m.mode==='symbol'){
   if(values.some(v=>!coordinate([v?.longitude,v?.latitude])))errors.push('map symbols need source-based longitude and latitude');
   if(points.length){
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    if(values.some(v=>v?.longitude<minX||v?.longitude>maxX||v?.latitude<minY||v?.latitude>maxY))errors.push('map symbol is outside the supplied geographic extent');
   }
  }
  return [...new Set(errors)];
 }
 const normalize=s=>String(s||'').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
 function checkEpisode(win,{advice=[]}={}){
  const scenes=win.SCENES||[],errors=[],reasons=new Map();
  const routedScenes=new Set((win.STRUCTURE?.scenes||[]).filter(sc=>sc?.render).map(sc=>sc.no)), counted=new Set();
  if(win.PRELUDE!=null)errors.push('PRELUDE is outside the checked timeline; put the opening in SCENES with its route, duration and assets');
  let textCount=0,textSeconds=0,total=0;
  scenes.forEach((s,i)=>{
   if(exempt(s))return;
   total+=Number.isFinite(s.duration)?s.duration:0;
   const r=s.shot?.render,slide=s.visual?.slide;
   const key=normalize(r?.reason);
   if(key && (!routedScenes.has(s.scene) || !counted.has(s.scene))){
    const shots=reasons.get(key)||[];shots.push(i+1);reasons.set(key,shots);counted.add(s.scene);
   }
   if(r?.mode==='editorial_html'||slide?.subject?.kind==='type'||slide?.kind==='kinetic'){
    textCount++;textSeconds+=Number.isFinite(s.duration)?s.duration:0;
    if(!r||!['editorial_html','motion_html'].includes(r.mode))errors.push('shot '+(i+1)+': text-led slides must use editorial_html; motionBeats cannot turn typography into subject motion');
    if(s.duration>8)errors.push('shot '+(i+1)+': text-led slide exceeds 8 seconds');
   }
  });
  for(const shots of reasons.values())if(shots.length>=3)errors.push('shots '+shots.join(', ')+': repeated render reason; choose each cut from its own subject and visible change');
  const long=win.FORMAT==='youtube-long-16x9';
  if((!long&&textCount>2)||(long&&total>0&&textSeconds/total>0.2))errors.push('text-led slides dominate: at most 2 per short, or 20% of generated duration in long-form; use source images, acted processes or actual charts where the content calls for them');
  advice.push(...errors); return [];
 }
 const api={withSceneRender,sceneRenderShots,isDirectedCard,suppliedFootage,performedShotAction,sceneVideoIssue,directorRenderFindings,PURPOSES,ALTERNATIVES,LABELS,STILL_CAMERA_EFFECTS,CHARTS,PREVIZ_RENDERERS,PREVIZ_HANDOFFS,IMAGE_ROLES,IMAGE_USES,referenceConstraints,hasStructuredImages,imageReferences,checkImageReferences,recommend,modesFor,checkLicense,exempt,framePlan,checkFrames,checkPreviz,previzHandoff,checkScene,checkData,checkMap,checkEpisode};

 if(typeof module==='object'&&module.exports)module.exports=api;else root.RENDER_ROUTING=api;
})(typeof window==='object'?window:globalThis);
