'use strict';

// Carry the occupants of each set in playback order, including cuts to another
// set and back. World coordinates survive reverses. Screen sides do not.
const {outline} = require('./structure-contract.js');
const {project,optics,tilt,bank} = require('./world-projection.js');
const {people,horizontal} = require('./shot-geography.js');
const {layoutKey} = require('./screen-layout.js');
const vector = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const phases = ['start','middle','end'];
const safe = id => typeof id === 'string' && /^[\p{L}\p{N}_-]+$/u.test(id);
const mark = a => ({position:a.start.position,height:a.height,target:a.start.gazeTarget});
const active = p => !p.exited;
const round = x => Math.round(x*1000)/1000;
const delta = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const lookup = (obj,key) => Object.hasOwn(obj ?? {},key) ? obj[key] : undefined;

// Blender interpolates floor positions between authored keys. A person
// walking to a new mark need not be at either endpoint halfway through.
function floorPosition(actor,via,t) {
  if (!vector(actor?.start?.position)) return;
  const keys=[{...actor.start,at:0},...via,{...(actor.end || actor.start),at:1}];
  const i=keys.findIndex(key=>key.at>=t);
  if (i<=0) return actor.start.position;
  const a=keys[i-1],b=keys[i];
  if (!vector(a.position) || !vector(b.position) || b.at<=a.at) return;
  return a.position.map((v,k)=>v+(b.position[k]-v)*(t-a.at)/(b.at-a.at));
}

// Only hide a single surveyed point. A blocked ray to a face, or to the
// centre of an extended object, cannot prove the entire subject is hidden.
function foregroundHead(camera,point,world,roster) {
  const ray=point.map((x,i)=>x-camera.position[i]);
  const length=Math.hypot(...ray);
  if (!length) return;
  let nearest=length, first;
  for (const [id,a] of roster) {
    const r=a.headRadiusM;
    if (!r || !world.has(id) || !active(a)) continue;
    const delta=world.get(id).map((x,i)=>x-camera.position[i]);
    const t=delta.reduce((sum,v,i)=>sum+v*ray[i],0)/length;
    if (t<=r || t>=nearest) continue;
    const miss=Math.hypot(...delta.map((x,i)=>x-t*ray[i]/length));
    if (miss<r) {nearest=t;first=id;}
  }
  return first;
}

// Measured samples always win. For an offline track, evaluate a missing
// midpoint between its actual neighbours, without retiming the artist's keys.
function cameraAt(keys,t) {
  if (keys.length===1) return keys[0];
  const index=keys.findIndex(k=>k.at>=t);
  const a=keys[index-1],b=keys[index];
  if (!b || b.at===t) return b;
  if (!a || a.fromShot || b.fromShot || !vector(a.position) || !vector(b.position) ||
      a.width!==b.width || a.height!==b.height) return;
  const u=(t-a.at)/(b.at-a.at);
  const mix=(x,y)=>x+u*(y-x);
  const lerp=(x,y)=>x.map((v,i)=>mix(v,y[i]));
  const camera={at:t,position:lerp(a.position,b.position),lensMm:mix(a.lensMm,b.lensMm),
    width:a.width,height:a.height,interpolated:true};
  if (a.rotationQuaternion || b.rotationQuaternion) {
    const unit=q=>Array.isArray(q) && q.length===4 && Math.hypot(...q)>0 ?
      q.map(v=>v/Math.hypot(...q)) : null;
    const x=unit(a.rotationQuaternion),y=unit(b.rotationQuaternion);
    if (!x || !y) return;
    const dot=x.reduce((s,v,i)=>s+v*y[i],0);
    const angle=Math.acos(Math.min(1,Math.abs(dot)));
    const weight=f=>angle<1e-6 ? f : Math.sin(angle*f)/Math.sin(angle);
    camera.rotationQuaternion=x.map((v,i)=>v*weight(1-u)+(dot<0?-1:1)*y[i]*weight(u));
  } else {
    if (!vector(a.target) || !vector(b.target)) return;
    camera.target=lerp(a.target,b.target);
    camera.rollDeg=mix(a.rollDeg || 0,b.rollDeg || 0);
  }
  return camera;
}

// Blender samples extra wrist, prop and pose keys. They are not equally spaced.
// Match its actual middle frame and the one-based guide indices it rendered.
function sampleTimes(card,keys,samples,warn) {
  const visual = card.visual || {}, guides = visual.guideFrames || [];
  const frames = visual.stagingPreview?.frames || samples.at(-1)?.frame;
  const middle = Math.floor((frames+1)/2);
  const opening = g => g.cameraAnchor==='start' || g.triggers?.includes('opening');
  const ending = g => g.cameraAnchor==='end' || (!opening(g) && g.triggers?.includes('result') &&
    g.momentIds?.includes(card.moments?.at(-1)?.id));
  const times = phases.map((phase,i) => {
    const frame = [1,middle,frames][i];
    const sample = i && (frame===1 || (i===1 && frame===frames)) ? undefined : samples.find(s=>s.frame===frame);
    const key = i===0 ? keys[0] : i===2 ? keys.at(-1) : cameraAt(keys,.5);
    const fallback = keys.length<=1 ? samples[0]?.camera : null;
    const camera = sample?.camera || (key?.fromShot ? fallback : key) || fallback;
    const guide = i===0 ? guides.find(opening) : i===2 ? guides.find(ending) : undefined;
    return {phase,i,sample,camera,guide,time:i/2};
  });
  for (const [index,guide] of guides.entries()) {
    if (opening(guide) || ending(guide)) continue;
    const guideFrame = index+1;
    const sample = samples.find(s=>s.guides?.includes(guideFrame));
    const key = keys.find(k=>k.guideFrame===guideFrame);
    if ((sample ? sample.frame===middle : key?.at===.5) && !times[1].guide) {
      times[1].guide = guide;
      times[1].matchedGuide = guideFrame;
      continue;
    }
    if (!sample && !key && (keys.length>1 || samples.length>1)) warn('spatial_waypoint_missing '+guideFrame);
    const cue=card.moments?.find(m=>guide.momentIds?.includes(m.id))?.readWindow;
    const inferred=cue && card.duration>0 ? (cue.start+cue.end)/(2*card.duration) : .5;
    const time = sample && frames>1 ? (sample.frame-1)/(frames-1) : key?.at ?? inferred;
    const camera=sample?.camera || key || (keys.length>1 ? cameraAt(keys,time) : times[1].camera);
    times.push({phase:'middle',i:1,sample,camera,guide,guideFrame,time});
  }
  return times.sort((a,b)=>a.time-b.time);
}

// A readable face needs a positive angle towards each named viewer.
// A grazing angle can expose the paper edge without exposing its lettering.
function propFace(id,mark,camera,world,aspect,phase,warn) {
  if (!vector(mark?.position) || !vector(mark.normal) || !Math.hypot(...mark.normal) ||
    !Array.isArray(mark.readers) || (!mark.readers.length && !mark.edgeOn)) {
    warn('spatial_prop_invalid '+phase+' '+id);
    return;
  }
  const incidence={};
  if (mark.edgeOn && camera?.position) {
    const ray=camera.position.map((n,i)=>n-mark.position[i]);
    const cos=ray.reduce((s,n,i)=>s+n*mark.normal[i],0)/(Math.hypot(...ray)*Math.hypot(...mark.normal));
    if (!(Math.abs(cos)<=.25)) warn('spatial_prop_edge '+phase+' '+id);
  }
  for (const name of mark.readers) {
    const eye=name==='camera' ? camera?.position : world.get(name);
    if (!eye) {warn('spatial_reader_missing '+phase+' '+name);continue;}
    const ray=eye.map((n,i)=>n-mark.position[i]);
    const cos=ray.reduce((sum,n,i)=>sum+n*mark.normal[i],0)/(Math.hypot(...ray)*Math.hypot(...mark.normal));
    if (!(cos>.25)) warn('spatial_prop_facing '+phase+' '+id+' '+name);
    incidence[name]=Number.isFinite(cos) ? round(cos) : null;
  }
  const p=project(camera,mark.position,aspect);
  if (!p?.inFrame) {warn('spatial_prop_outside '+phase+' '+id);return;}
  return {id,x:round(p.xy[0]),y:round(1-p.xy[1]),depth:round(p.depth),incidence,
    ...(mark.edgeOn ? {edgeOn:true} : {})};
}

function placeOf(card,scenes) {
  const loc = card.shot?.location || {};
  return loc.zoneId ? loc.id+'/'+loc.zoneId : loc.continuityGroup || loc.id || card.visual?.locationId || card.locationId || scenes.get(card.scene)?.locationId || card.place;
}

function playbackCards(board) {
  const cards = board.SCENES || [];
  return board.STRUCTURE?.scenes?.length ? outline(board,'shots').playback.map(row=>cards[row.no-1]) : cards;
}

// One recorded change of an occupant. The review and the staging signature
// both carry the room forward with it.
function applyChange(roster,change,warn=()=>{}) {
  const old = roster.get(change.actor);
  if (change.kind !== 'enter' && (!old || old.exited)) { warn('spatial_actor_unknown '+change.actor); return; }
  if (change.kind === 'exit') roster.set(change.actor,{...old,exited:true});
  if (change.kind === 'enter' || change.kind === 'move') {
    if (change.kind === 'enter' && old && !old.exited) warn('spatial_duplicate_entry '+change.actor);
    roster.set(change.actor,{...old,position:change.position,height:change.height ?? old?.height,seat:change.seat,
      target:change.target ?? old?.target,exited:false});
  }
  if (change.kind === 'pose') {
    if (!vector(change.headOffsetM) || change.position || change.seat || change.height ||
      Math.hypot(...change.headOffsetM)>old.height*.5) warn('spatial_pose_invalid '+change.actor);
    else roster.set(change.actor,{...old,headOffsetM:change.headOffsetM});
  }
  if (change.kind === 'look') roster.set(change.actor,{...old,target:change.target,vertical:change.vertical,
    eyesClosed:change.eyesClosed});
}

const atMark=(c,t)=>c.phase===t.phase && (c.guideFrame===undefined ? !t.guideFrame : c.guideFrame===(t.guideFrame ?? t.matchedGuide));

function cameraTrack(card,spec) {
  const loc = card.shot?.location || {}, authoredCamera = lookup(spec?.cameras,card.id);
  return {authoredCamera,keys:loc.staging?.camera || (authoredCamera ? [].concat(authoredCamera) : []),
    samples:card.visual?.stagingPreview?.contact?.samples || []};
}

function checkChanges(changes,times,warn) {
  for (const change of changes) {
    if (change.guideFrame!==undefined && (change.phase!=='middle' || !Number.isInteger(change.guideFrame) ||
      !times.some(t=>t.guideFrame===change.guideFrame || t.matchedGuide===change.guideFrame)))
      warn('spatial_change_waypoint '+change.actor);
    if (!phases.includes(change.phase) || !safe(change.actor) || !change.reason?.trim() ||
      (!['enter','exit','move','look','pose'].includes(change.kind) ||
        change.kind!=='pose' && change.headOffsetM!==undefined)) warn('spatial_change_invalid');
  }
}

// Who stands where in a registered place when this shot opens, on the clock and records
// sceneState uses. Only the result counts: two routes to the same marks are the same room.
// An unresolved change on the way leaves the state unsettled.
function incomingState(board,card) {
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const place = placeOf(card,scenes), spec = lookup(board.SB_DOC?.spatialContinuity?.places,place);
  if (!spec) return;
  const roster = new Map(Object.entries(spec.actors || {}));
  const cards = playbackCards(board), at = cards.indexOf(card);
  let settled = at>=0;
  const warn = ()=>{ settled = false; };
  for (const prior of cards.slice(0,Math.max(at,0))) {
    const changes = lookup(spec.changes,prior.id) || [];
    if (!changes.length || placeOf(prior,scenes)!==place) continue;
    const {keys,samples} = cameraTrack(prior,spec), times = sampleTimes(prior,keys,samples,warn);
    checkChanges(changes,times,warn);
    for (const instant of times) for (const change of changes) if (atMark(change,instant)) applyChange(roster,change,warn);
  }
  return {settled,roster:[...roster].sort(([a],[b])=>a<b?-1:1).map(([id,{exited,...state}])=>[id,exited ? {...state,exited} : state])};
}

function sceneState(board) {
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const registry = board.SB_DOC?.spatialContinuity;
  if (registry && (registry.version !== 1 || !registry.places)) throw Error('spatial_registry_invalid: supply version 1 and places');
  const rooms = new Map(), results = new Map();
  const cards = board.SCENES || [];
  for (const card of playbackCards(board)) {
    const loc = card.shot?.location || {}, visual = card.visual || {};
    const place = placeOf(card,scenes);
    const cast = people(card);
    const shared = cast.length>1 && board.STORY?.shotVideoVersion===2 && !visual.slide;
    if (!place) {
      if (shared || (registry && cast.length)) results.set(card.id,{frames:[],issues:['spatial_unmapped']});
      continue;
    }
    const spec = lookup(registry?.places,place);
    const actors = loc.blocking?.actors || [];
    const preview = visual.stagingPreview;
    const {authoredCamera,keys,samples} = cameraTrack(card,spec);
    if (!rooms.has(place) || (loc.continuityBreak && !spec)) {
      rooms.set(place,{roster:new Map(Object.entries(spec?.actors || {})),landmarks:spec?.landmarks || {}});
    }
    const room = rooms.get(place), roster = room.roster;
    const issues = new Set(), warn = msg => issues.add(msg);
    const previous = room.last;
    if (!loc.staging?.camera && Array.isArray(authoredCamera) && (keys.length<3 || keys[0]?.at!==0 || keys.at(-1)?.at!==1 ||
      !cameraAt(keys,.5) || keys.some((k,i)=>!Number.isFinite(k.at) || i && k.at<=keys[i-1].at)))
      warn('spatial_path_invalid');
    room.banks ??= new Map();
    const staged = new Set((loc.staging?.actors || []).map(a=>a.id));
    const explicitlyMapped = !!spec;
    const tracked = explicitlyMapped || roster.size >= 2;
    if (tracked && preview?.layoutKey && preview.layoutKey !== layoutKey(card,preview)) warn('spatial_preview_stale');
    // A series of single-subject local origins does not establish a room.
    // Bootstrap only from an actual shared frame. Never combine unrelated solos.
    if (!tracked && actors.length < 2) {
      if (shared || (registry && cast.length)) results.set(card.id,{place,frames:[],issues:['spatial_unmapped '+place]});
      continue;
    }
    for (const a of actors) {
      if (!vector(a.start?.position) || !Number.isFinite(a.height)) continue;
      if (!roster.has(a.id) && !spec) roster.set(a.id,mark(a));
    }
    if (!tracked && !samples.length && !keys.length) {
      if (shared || registry) results.set(card.id,{place,frames:[],issues:['spatial_camera_missing start']});
      continue;
    }
    const changes = lookup(spec?.changes,card.id) || [];
    const plan = {place,previous,changes,frames:[],issues:[]};
    const portable = !!spec && !loc.staging;
    const radii = spec?.landmarkRadiiM;
    if (spec && !roster.size && cast.length && !changes.some(c=>c.kind==='enter')) warn('spatial_roster_missing');
    if (spec && !actors.length && !keys.length && !samples.length) warn('spatial_camera_missing start');
    const shape = board.FORMAT?.aspect ?? board.FORMAT;
    const boardAspect = /16[x:]9/.test(shape) ? 16/9 : /1[x:]1/.test(shape) ? 1 : 9/16;
    const times = sampleTimes(card,keys,samples,warn);
    const scene=scenes.get(card.scene);
    const policy=scene?.directionDefaults?.cameraPolicy ?? scene?.cameraPolicy;
    const technique=card.shot?.cameraWork?.technique;
    const count=cards.filter(c=>c.scene===card.scene).length;
    const countWord=['zero','one','two','three','four','five','six','seven','eight','nine'][count];
    const lockedCount=new RegExp('\\b(?:'+(countWord ? countWord+'|' : '')+count+') locked (?:views|shots)\\b','i');
    if (typeof policy==='string' && technique && technique!=='camera.static' &&
      (/\b(?:all|every|only) (?:shots? |views? |cameras? )?(?:(?:are|is|stay|remain) )?(?:locked|static)\b/i.test(policy) || lockedCount.test(policy)) &&
      !/\b(?:except|unless|apart from)\b/i.test(policy))
      warn('spatial_camera_policy '+technique);
    checkChanges(changes,times,warn);
    const focusPlan=lookup(spec?.focusMarks,card.id);
    const rack=card.shot?.techniques?.find(t=>t.id==='camera.rack-focus');
    if (rack && focusPlan) {
      const ids=new Set(Object.values(focusPlan).flatMap(f=>f.ids || []));
      for (const [field,phase] of [['from','start'],['to','end']]) {
        const name=rack[field]?.trim().toLowerCase();
        const explicit=rack[field+'Id'];
        const known=[...ids].find(id=>id.toLowerCase()===name);
        const target=explicit || known;
        if (target && (!focusPlan[phase]?.ids?.includes(target) || known && known!==target))
          warn('spatial_rack_target '+phase+' '+target);
        if (!target && name) warn('spatial_rack_id_missing '+phase);
      }
    }
    if (rack &&
      (!focusPlan?.start || !focusPlan?.end || focusPlan.start.distanceM===focusPlan.end.distanceM ||
        !focusPlan.end.ids?.some(id=>!focusPlan.start.ids?.includes(id))))
      warn('spatial_rack_marks_missing');
    const faces=new Set(Object.values(focusPlan || {}).flatMap(f=>Object.entries(f.props || {})
      .filter(([,mark])=>mark?.normal).map(([id])=>id)));
    const floorMarks=new Map((loc.staging?.actors || []).map(a=>[a.id,a.via || []]));
    const frameCount=preview?.frames || samples.at(-1)?.frame;
    for (const [index,instant] of times.entries()) {
      const {phase,i,time,sample,camera,guide,guideFrame,matchedGuide}=instant;
      const aspect=camera?.width && camera?.height ? camera.width/camera.height : boardAspect;
      const applies=c=>atMark(c,instant);
      for (const change of changes.filter(applies)) applyChange(roster,change,warn);
      const seats = new Set();
      const points = [], world = new Map(), measured = [];
      function pin(id,pos,person,seat) {
        if (!safe(id) || !vector(pos) || world.has(id)) { warn('spatial_mark_invalid '+id); return; }
        const p = project(camera,pos,aspect);
        if (!p) { warn('spatial_camera_missing '+phase); return; }
        const ray = lookup(person ? sample?.subjects : sample?.landmarks,id);
        const hidden = sample?.subjects?.[id]?.visible === false || ray?.visible === false;
        let occluder = ray?.inFrame && ray.blockedBy;
        // A globe or sign can cross the frame edge with its origin outside.
        // Test the projected envelope before declaring it absent.
        const radius = !person && lookup(radii,id);
        if (!person && !radius && !ray && portable && p.inFrame)
          occluder=foregroundHead(camera,pos,world,roster);
        const rx = radius>0 && p.depth>radius ? radius*camera.lensMm/(36*p.depth) : 0;
        const ry = rx*aspect;
        const distance = v=>Math.max(-v,0,v-1);
        const rim = rx>0 && !p.inFrame && Math.hypot(distance(p.xy[0])/rx,distance(p.xy[1])/ry)<1;
        const visible = !hidden && !occluder && (rim || (ray ? ray.inFrame : p.inFrame));
        const xy = ray?.xy || p.xy;
        const point = {id,kind:person?'actor':'landmark',seat,x:round(xy[0]),y:round(1-xy[1]),
          depth:round(ray?.depth ?? p.depth),visible:!!visible,blockedBy:occluder || undefined};
        if (rim) Object.assign(point,{edge:true,radiusX:round(rx),radiusY:round(ry)});
        world.set(id,pos);
        if (ray?.inFrame && p.inFrame && !occluder) {
          if (Math.abs(xy[0]-p.xy[0])>.13) {
            // Blender measures the head, not the feet. A keyed bow can
            // carry the head sideways without changing the person's seat.
            const actorStage=person && loc.staging?.actors?.find(a=>a.id===id);
            const poses=[...(actorStage?.poses||[]), ...((actorStage?.boneKeys||[]).flatMap(tr=>tr.keys||[]))];
            const keyed=poses.length>0 && poses.some(k=>{
              const frame=1+Math.ceil(k.at*(frameCount-1)-1e-7);
              const pose=samples.find(r=>r.frame===frame)?.subjects?.[id];
              return frame<=sample.frame && pose?.inFrame && !pose.blockedBy &&
                Math.abs(pose.xy[0]-xy[0])<.03 && Math.abs(pose.xy[1]-xy[1])<.03;
            });
            const shift=36*p.depth/camera.lensMm;
            const dx=(xy[0]-p.xy[0])*shift,dy=(xy[1]-p.xy[1])*shift/aspect;
            const span=Math.hypot(dx,dy,(ray.depth ?? p.depth)-p.depth);
            if (keyed && dy<-.05 && span<roster.get(id).height*.35)
              point.poseOffsetM=round(span);
            else warn('spatial_projection_mismatch '+phase+' '+id);
          }
          // Two nearby seats can reverse even if both heads stay within
          // the individual allowance for a lean. Compare in this camera.
          if (person) {
            for (const other of measured) {
              const planned=p.xy[0]-other.expected, actual=xy[0]-other.x;
              if (Math.abs(planned)>.025 && Math.abs(actual)>.025 && planned*actual<0)
                warn('spatial_projection_reversed '+phase+' '+other.id+' '+id);
            }
            measured.push({id,expected:p.xy[0],x:xy[0]});
          }
        }
        if (visible && person) {
          const view=visual.camera?.view;
          if (view?.mode==='ots' && view.viewerId===id && view.subjectId!==id)
            point.foreground=true;
          if ((!actors.some(a=>a.id===id) && (!authoredCamera || loc.staging)) || (loc.staging && !staged.has(id))) warn('spatial_actor_unstaged '+phase+' '+id);
          if (!cast.includes(id)) warn('spatial_cast_missing '+phase+' '+id);
          if (guide?.framing?.subjectId===id && ((guide.framing.position==='left' && point.x>.56) ||
            (guide.framing.position==='right' && point.x<.44))) warn('spatial_framing_reversed '+phase+' '+id);
          if (guide?.visibleSubjects && !guide.visibleSubjects.includes(id) && !guide.visibleRegions?.some(r=>r.actor===id)) warn('spatial_guide_missing '+phase+' '+id);
        }
        if (visible && !person && samples.length && !ray) warn('spatial_landmark_unmeasured '+phase+' '+id);
        points.push(point);
      }
      for (const [id,a] of roster) {
        const item = actors.find(x=>x.id===id);
        const moved = changes.some(c=>c.actor===id && c.kind==='move' && phases.indexOf(c.phase)<=i);
        const route = floorMarks.get(id) || [];
        const via = route.find(k=>sample && frameCount>1
          ? 1+Math.ceil(k.at*(frameCount-1)-1e-7)===sample.frame : k.at===time);
        const pose = i===0 ? item?.start : i===2 ? item?.end || (!moved ? item?.start : undefined) : via;
        if (!active(a)) {
          if (sample?.subjects?.[id]?.inFrame || guide?.visibleSubjects?.includes(id)) warn('spatial_after_exit '+phase+' '+id);
          continue;
        }
        if (!vector(a.position) || !(a.height>0)) {warn('spatial_mark_invalid '+id);continue;}
        if (a.headRadiusM!==undefined && (!Number.isFinite(a.headRadiusM) || a.headRadiusM<=0 || a.headRadiusM>a.height/5))
          warn('spatial_head_invalid '+id);
        if (a.seat && seats.has(a.seat)) warn('spatial_seat_duplicate '+a.seat);
        if (a.seat) seats.add(a.seat);
        // A floor key on the way to an exit or move is a waypoint.
        // At the declared arrival itself the map still wins.
        const inTransit=i===1 && changes.some(c=>c.actor===id && ['move','exit'].includes(c.kind) &&
          times.findIndex(t=>atMark(c,t))>index) &&
          !changes.some(c=>c.actor===id && ['enter','move'].includes(c.kind) && applies(c));
        if (pose && (!vector(pose.position) || !inTransit && delta(pose.position,a.position)>.08) && (explicitlyMapped || i===0))
          warn('spatial_seat_changed '+phase+' '+id);
        const travelling=changes.some(c=>c.actor===id && c.kind==='move');
        if (i===1 && explicitlyMapped && !travelling && !changes.some(c=>c.actor===id && ['enter','exit'].includes(c.kind)) &&
          route.some(k=>!vector(k.position) || delta(k.position,a.position)>.08))
          warn('spatial_seat_changed middle '+id);
        const between=i===1 && (!explicitlyMapped || inTransit);
        const floor=between && (route.length || item?.end) && floorPosition(item,route,time);
        const [x,y,z] = floor || (!explicitlyMapped && i && vector(pose?.position) ? pose.position : a.position);
        const [dx,dy,dz]=a.headOffsetM || [0,0,0];
        pin(id,[x+dx,y+dy,(pose?.position?.[2] ?? z)+a.height*.92+dz],true,a.seat);
      }
      for (const [id,pos] of Object.entries(room.landmarks)) pin(id,pos,false);
      const eye = card.shot?.eyeline;
      for (const actor of points.filter(p=>p.kind==='actor' && p.visible)) {
        const a = roster.get(actor.id);
        const pose = actors.find(x=>x.id===actor.id);
        const gaze = (i===2 ? pose?.end?.gazeTarget : i===0 ? pose?.start?.gazeTarget : undefined);
        const eyeChange = changes.find(c=>c.kind==='look' && c.actor===actor.id && c.target===eye?.target);
        const authored = (eyeChange ? applies(eyeChange) : phase==='start') && eye?.subject===actor.id &&
          !['intentional','none','lens','withhold'].includes(eye.mode);
        if (a.eyesClosed) {
          if (a.target || a.vertical || gaze || authored) warn('spatial_closed_target '+phase+' '+actor.id);
          actor.eyesClosed=true;
          continue;
        }
        const target = a.target ?? gaze ?? (authored ? eye.target : null);
        if (a.target && gaze && gaze!==a.target) warn('spatial_target_changed '+phase+' '+actor.id);
        if (authored && target && target!==eye.target) warn('spatial_target_mismatch '+actor.id);
        if (a.vertical) actor.vertical=a.vertical;
        if (!target || !world.has(target)) continue;
        actor.target=target;
        // Project a point along the gaze ray, in front of the eyes. Dividing
        // a target behind the camera by its negative depth reverses the look.
        const origin=world.get(actor.id), aim=world.get(target);
        const here=project(camera,origin,aspect), dest=project(camera,aim,aspect);
        const t=dest.depth>0 ? 1 : .5*here.depth/(here.depth-dest.depth);
        const ahead=project(camera,origin.map((v,k)=>v+t*(aim[k]-v)),aspect);
        actor.look=horizontal(here.xy[0],ahead.xy[0]);
        const slope=ahead.xy[1]-here.xy[1];
        actor.vertical=a.vertical || (Math.abs(slope)<.065 ? 'level' : slope>0 ? 'up' : 'down');
        if (authored && eye.vertical && actor.vertical!=='level' && eye.vertical!==actor.vertical)
          warn('spatial_vertical_mismatch '+actor.id);
        if (authored && eye.horizontal && eye.horizontal!==actor.look) warn('spatial_gaze_reversed '+actor.id);
      }
      for (const item of actors) if (spec && !roster.has(item.id) && (i===2 || sample?.subjects?.[item.id]?.inFrame))
        warn('spatial_unregistered '+phase+' '+item.id);
      const focusKey=guideFrame || matchedGuide;
      const currentMark=(focusKey && lookup(focusPlan,'guide-'+focusKey)) || lookup(focusPlan,phase);
      const focus=currentMark || focusPlan?.start;
      const settings=focus?.distanceM===undefined ? visual.camera : {...visual.camera,focusDistanceM:focus.distanceM,
        fStop:focus.fStop ?? visual.camera?.fStop};
      const metrics = {downDeg:tilt(camera),focusRange:optics(camera,settings),axes:[]};
      const present=points.filter(p=>p.kind==='actor');
      const turningToProp=present.length>2 && present.some(p=>p.visible) &&
        !present.some(p=>p.visible && present.some(o=>o.id===p.target));
      for (const p of present) {
        const a=roster.get(p.id);
        const foot=project(camera,a.position,aspect);
        if (p.visible && foot?.depth>0) p.bodySpan=round(1-foot.xy[1]-p.y);
        if (camera?.position && p.visible) {
          const [dx,dy,dz]=camera.position.map((n,k)=>n-world.get(p.id)[k]);
          p.eyeElevationDeg=round(Math.atan2(dz,Math.hypot(dx,dy))*180/Math.PI);
        }
        // Two established partners still define a line when both look at
        // a prop. A cutaway showing neither head does not reset the bank.
        const established=turningToProp && p.visible ? present.filter(o=>o.id!==p.id &&
          room.banks.has([p.id,o.id].sort().join('/'))) : [];
        // A tight single can crop the listener. Recover a unique established
        // pair, but never choose between several off-camera partners by order.
        const partner=present.find(o=>o.id!==p.id && o.id===p.target) ??
          (present.length===2 && present.some(o=>o.visible) ? present.find(o=>o.id!==p.id) : undefined) ??
          established.find(o=>o.visible) ?? (established.length===1 ? established[0] : undefined);
        if (!partner) continue;
        const pair=[p.id,partner.id].sort(), key=pair.join('/');
        if (metrics.axes.some(x=>x.pair===key)) continue;
        const side=bank(camera,world.get(pair[0]),world.get(pair[1]));
        metrics.axes.push({pair:key,side});
        const old=room.banks.get(key);
        const crossing=card.shot?.lineCrossing;
        if (card.shot?.lineNeutral && side) warn('spatial_neutral_off_axis '+key+' '+phase);
        if (side===0 && card.shot?.lineNeutral && old)
          room.banks.set(key,{...old,bridge:card.id,bridgeScene:card.scene});
        if (side && old && old.side!==side) {
          const reference=Number.isInteger(crossing?.bridgeShot) ? cards[crossing.bridgeShot-1]?.id : crossing?.bridgeShot;
          const bridge=old.bridge && old.bridgeScene===card.scene &&
            (!crossing || crossing.method==='neutral' && reference===old.bridge && crossing.reason?.trim() &&
              crossing.from && crossing.to && crossing.from!==crossing.to);
          const continuous=old.shotId===card.id && (crossing?.method==='camera_move' &&
            old.position.some((v,i)=>Math.abs(v-camera.position[i])>.001) ||
            crossing?.method==='subject_move' && changes.some(c=>c.kind==='move' && pair.includes(c.actor)));
          const declared=crossing?.reason?.trim() && crossing.from && crossing.to && crossing.from!==crossing.to;
          const intentional=declared && crossing.method==='intentional' &&
            crossing.from===old.line && crossing.to===card.shot?.space?.line;
          if (!bridge && !(declared && continuous) && !intentional)
            warn('spatial_axis_crossed '+key+' '+old.shotId+' '+phase);
          else (plan.crossings ??=[]).push({pair:key,phase,method:crossing?.method || 'neutral'});
        }
        if (side) room.banks.set(key,{side,shotId:card.id,position:camera.position,line:card.shot?.space?.line});
      }
      if (spec) {
        const angle=card.shot?.angle, pitch=metrics.downDeg;
        const measuredOrient=require('./scene-direction.js').measureCameraOrientation(camera);
        const wormOk=pitch<=-25 || (pitch<-1 && Array.isArray(camera?.position) && Array.isArray(camera?.target) && camera.position[2]<camera.target[2]-.15);
        if ((angle==='high' && pitch<8) || (angle==='bird' && pitch<35) ||
          (angle==='low' && pitch>-8) || (angle==='worm' && !wormOk) ||
          (angle==='overhead' && pitch<80) || (angle==='eye' && Math.abs(pitch)>15))
          warn('spatial_angle_mismatch '+angle+' '+pitch);
        const authoredRoll=visual.camera?.rollDeg;
        if (measuredOrient.rollDeg!==undefined) {
          if (typeof authoredRoll==='number' && Number.isFinite(authoredRoll) && Math.abs(authoredRoll)>=.5) {
            if (Math.sign(measuredOrient.rollDeg)!==Math.sign(authoredRoll) || Math.abs(measuredOrient.rollDeg)<.5)
              warn('spatial_roll_mismatch '+authoredRoll+' '+measuredOrient.rollDeg);
          } else if (angle==='dutch' && Math.abs(measuredOrient.rollDeg)<.5) {
            warn('spatial_roll_mismatch dutch '+measuredOrient.rollDeg);
          }
        }
        const range=metrics.focusRange;
        const main=guide?.framing?.subjectId || visual.camera?.view?.subjectId || eye?.subject;
        const size=guide?.framing?.size || (i===2 && card.shot?.landing?.size) || card.shot?.size;
        const depth=card.shot?.depth;
        const intended=depth?.focusId ?? (depth?.mode==='shallow' ? main : undefined);
        const planes=phase==='start' && Array.isArray(depth?.planeIds) ? depth.planeIds : undefined;
        const measure=depth?.planeIds ? currentMark : focus;
        const mapped=planes ?? (depth?.focusId ? [depth.focusId] : undefined);
        const targets=new Set(measure?.ids ?? mapped ?? (intended ? [intended] : []));
        if (phase==='start' && mapped?.some(id=>!targets.has(id)))
          warn('spatial_focus_binding '+phase+' '+mapped.join(' '));
        if (depth?.planeIds && (planes || measure)) metrics.requireFocus=true;
        const inRange=(id,d)=>{
          if (range && (d<range.nearM || range.farM!==null && d>range.farM))
            warn('spatial_focus_miss '+id+' '+phase);
        };
        // A shallow portrait can include a soft prop. Keep its projected
        // position even when it is deliberately outside the focus range.
        const marks=Object.keys(focus?.props || {});
        for (const id of marks) if (faces.has(id) && vector(focus.props[id]))
          warn('spatial_prop_orientation_missing '+phase+' '+id);
        if (measure || mapped) {
          if (!range) warn('spatial_focus_optics_missing '+phase);
          metrics.focusTargets=[];
          for (const id of new Set([...targets,...marks])) {
            if (sample?.subjects?.[id]?.visible === false) {
              if (targets.has(id)) warn('spatial_focus_target_missing '+phase+' '+id);
              continue;
            }
            const point=points.find(p=>p.id===id);
            const mark=lookup(focus?.props,id);
            const face=mark && !vector(mark) && propFace(id,mark,camera,world,aspect,phase,warn);
            if (face && point) warn('spatial_mark_invalid '+id);
            if (face && !point) points.push({...face,visible:true,kind:'prop'});
            const projected=face ? {inFrame:true,depth:face.depth} : project(camera,mark,aspect);
            if (!face && !point && projected?.inFrame) points.push({id,kind:'prop',visible:true,
              x:round(projected.xy[0]),y:round(1-projected.xy[1]),depth:round(projected.depth)});
            if (!targets.has(id)) continue;
            const distance=point?.visible ? point.depth : !point && projected?.inFrame ? round(projected.depth) : null;
            if (!distance) {warn('spatial_focus_target_missing '+phase+' '+id);continue;}
            metrics.focusTargets.push({id,depth:distance});
            inRange(id,distance);
          }
          if (phase==='start' && planes) {
            const depths=planes.map(id=>metrics.focusTargets.find(t=>t.id===id)?.depth);
            if (depths.some(value=>!Number.isFinite(value))) warn('spatial_focus_binding '+phase+' '+planes.join(' '));
            else if (depths.some((value,index)=>index>0 && value<depths[index-1]))
              warn('spatial_focus_order '+phase+' '+planes.join(' '));
          }
          // A visible subject relinquishing focus must leave the sharp
          // plane. Checking only that the new mark is sharp misses a deep hold.
          // A guide on a completed intermediate plane is evidence too.
          // An unmarked transit has no required sharp subject.
          if (rack && (phase!=='middle' || focusKey && focusPlan?.['guide-'+focusKey] || focusPlan?.middle)) {
            const other=phase==='middle' ?
              {ids:new Set([...(focusPlan?.start?.ids || []),...(focusPlan?.end?.ids || [])])} :
              focusPlan?.[phase==='start'?'end':'start'];
            metrics.rackSoft=[];
            for (const id of other?.ids || []) {
              if (targets.has(id)) continue;
              const p=points.find(q=>q.id===id && q.visible);
              if (!p) {warn('spatial_rack_plane_missing '+phase+' '+id);continue;}
              metrics.rackSoft.push(id);
              if (range && p.depth>=range.nearM && (range.farM===null || p.depth<=range.farM))
                warn('spatial_rack_overlap '+phase+' '+id);
            }
            if (!metrics.rackSoft.length) warn('spatial_rack_no_exchange '+phase);
          }
        }
        const hero=present.find(p=>p.id===main && p.visible);
        const height=hero?.eyeElevationDeg;
        if ((angle==='eye' && Math.abs(height)>15) || (angle==='high' && height<3) || (angle==='low' && height>-3))
          warn('spatial_eye_height '+angle+' '+main);
        for (const p of points.filter(p=>p.visible && p.kind==='actor')) {
          const paired=hero && !p.foreground && !hero.foreground && present.length===2 &&
            Math.abs(p.depth-hero.depth)<=.08*hero.depth && ['ms','mfs','fs','ws'].includes(size);
          if ((p.id===main || paired) && size) {
            p.size=size;
            const limits={ecu:[3.2,Infinity],choker:[2.6,6],cu:[1.95,5],mcu:[1.6,3.5],ms:[1.2,2.3],mfs:[.98,1.65],fs:[0,1.1],ls:[0,1.1],ws:[0,1.1],els:[0,1.1]}[size];
            // The seated root is a virtual standing mark. Allow bent legs,
            // but still reject grossly incompatible magnification.
            const allowance=p.seat && !['ecu','choker','cu'].includes(size) ? .35 : 0;
            if (limits && (p.bodySpan<limits[0]-allowance || p.bodySpan>limits[1]+allowance))
              warn('spatial_size_mismatch '+size+' '+p.id);
          }
          if (!focus && !mapped && !depth?.planeIds && (depth?.mode==='deep' || depth?.focus===p.id || intended===p.id))
            inRange(p.id,p.depth);
        }
      }
      plan.frames.push({phase,camera,metrics,frame:sample?.frame,...(guideFrame ? {guideFrame} : matchedGuide ? {matchedGuide} : {}),points:points.sort((a,b)=>a.x-b.x)});
    }
    if (!spec) for (const a of actors) if (vector(a.end?.position) && roster.has(a.id))
      roster.set(a.id,{...roster.get(a.id),position:a.end.position,target:a.end.gazeTarget ?? roster.get(a.id).target});
    plan.issues=[...issues];
    plan.carry={actors:Object.fromEntries(roster),landmarks:room.landmarks,...(radii ? {landmarkRadiiM:radii} : {})};
    results.set(card.id,plan);
    room.last = card.id;
  }
  return results;
}

// Check explicit directions in the author's text as well as the final binding.
// Never infer where eyes look from the orientation of the torso.
function promptFor(plan,phase,cast,text='',guideFrame) {
  if (!plan) return '';
  if (plan.issues.length) throw Error(plan.issues.join('; '));
  const row = plan.frames.find(f=>f.phase===phase && (phase!=='middle' || !guideFrame ? !f.guideFrame :
    f.guideFrame===guideFrame || f.matchedGuide===guideFrame));
  if (!row) throw Error('spatial_waypoint_missing '+guideFrame);
  const visible = row.points.filter(p=>p.visible);
  if (!visible.length) return '';
  const labels = [];
  // Scope each instruction to a single named subject. A hand side, a
  // negated correction or a second person's look is not a placement cue.
  const named = new RegExp('(?:^|[^a-z0-9_-])('+visible.map(p=>p.id).join('|')+')(?![a-z0-9_-])','ig');
  const mentions = [...text.matchAll(named)];
  for (const p of visible) {
    if (p.kind==='actor' && !cast.includes(p.id)) throw Error('spatial_binding_missing '+phase+' '+p.id);
    const side = p.x<.44?'left':p.x>.56?'right':'center';
    for (const [i,m] of mentions.entries()) {
      if (m[1].toLowerCase()!==p.id.toLowerCase()) continue;
      const clause = text.slice(m.index+m[0].length,mentions[i+1]?.index).split(/[.;\n]/,1)[0];
      const look = clause.match(/^(?:\s*(?:is |sits |stands )?(?:on |at |to )?(?:the )?(?:screen[ -])?(?:left|right|center)[, ]*)?\s*(?:is )?(?:looks?|looking|gazes?|gazing)\s+(?:to(?:wards?)?\s+)?(?:screen[ -])?(left|right)\b/i);
      const position = clause.match(/^\s*(?:is |sits |stands )?(?:on |at |to )?(?:the )?(?:screen[ -])?(left|right)\b(?![ -](?:hand|palm|fist|eye|shoulder|arm|leg|foot|wrist|sleeve|finger|thumb|of)\b)/i);
      if ((position && side!=='center' && position[1].toLowerCase()!==side) ||
        (look && p.look && p.look!=='center' && look[1].toLowerCase()!==p.look))
        throw Error('spatial_prompt_reversed '+phase+' '+p.id);
    }
    if (p.edge) {
      const edge=p.y<0 ? 'top' : p.y>1 ? 'bottom' : p.x<0 ? 'left' : 'right';
      labels.push('a partial view of '+p.id+' along the '+edge+' edge');
      continue;
    }
    const gaze=[p.look,p.vertical!=='level' && p.vertical].filter(Boolean).join(' and ');
    labels.push(p.id+' at '+Math.round(p.x*100)+'% from left'+(p.edgeOn?', only the thin edge visible':'')+
      (p.eyesClosed && !p.foreground?', eyes closed':'')+
      (p.poseOffsetM?', preserve the staged lean without shifting the feet':'')+
      (p.foreground?', near head and shoulder seen from behind':'')+
      (gaze && !p.foreground?', looking '+gaze+(p.target?' toward '+p.target:''):''));
  }
  return labels.length ? 'Keep the projected order and seats from this camera. From left to right, '+labels.join('; ')+'.' : '';
}

// Observations come from an independent reader. A source hash alone cannot
// distinguish a clean frame from a mirrored one.
function compare(plan,observations) {
  if (!plan) return [];
  const problems = [...plan.issues];
  const opening = observations?.find(o=>o.phase==='start');
  const start = plan.frames.find(f=>f.phase==='start');
  for (const frame of plan.frames) {
    const seen = observations?.find(o=>o.phase===frame.phase && o.guideFrame===frame.guideFrame);
    const label = frame.guideFrame ? 'guide-'+frame.guideFrame : frame.phase;
    if (!seen) {problems.push('spatial_unverified '+label);continue;}
    if (observations.filter(o=>o.phase===frame.phase && o.guideFrame===frame.guideFrame).length>1)
      problems.push('spatial_duplicate_sample '+label);
    if (!seen.points.length && !frame.points.some(p=>p.visible))
      problems.push('spatial_unverified empty '+label);
    // Check the distance between heads as well as each individual mark.
    // The whole frame may drift a little without changing magnification.
    if (frame!==start && opening && frame.camera && start.camera && !plan.changes?.some(c=>c.kind==='move')) {
      const pairs=frame.points.filter(p=>p.kind==='actor' && p.visible).map(p=>[p,
        start.points.find(a=>a.id===p.id && a.visible),seen.points.find(a=>a.id===p.id && !a.partial),
        opening.points.find(a=>a.id===p.id && !a.partial)]).filter(row=>row.every(Boolean));
      // Compare each complete head with fixed set points. A nod or lean
      // can explain a mismatch, so ask for a movement read, not a new seat.
      for (const p of frame.points.filter(p=>p.kind==='landmark' && p.visible && !p.edge)) {
        const marks=[p,start.points.find(a=>a.id===p.id && a.visible && !a.edge),
          seen.points.find(a=>a.id===p.id && !a.partial),opening.points.find(a=>a.id===p.id && !a.partial)];
        if (!marks.every(Boolean)) continue;
        for (const pair of pairs) {
          const [last,first,actual,initial]=pair.map((head,k)=>head.y-marks[k].y);
          const travel=last-first, measured=actual-initial;
          if (Math.abs(travel)>.02 && Math.abs(travel-measured)>.035 &&
            (measured*travel<0 || Math.abs(measured)<.4*Math.abs(travel)))
            problems.push('spatial_unverified vertical_travel '+label+' '+pair[0].id+' '+p.id);
        }
      }
      for (let i=0;i<pairs.length;i++) for (const other of pairs.slice(i+1)) {
        const [last,first,actual,initial]=pairs[i].map((p,k)=>p.x-other[k].x);
        if (Math.abs(first)<.15 || Math.abs(last)<.12 || Math.abs(last-first)<.04 || last*first<=0) continue;
        const expected=initial*last/first;
        if (Math.abs(actual-expected)>Math.max(.02,Math.abs(expected)*.07))
          problems.push('spatial_pair_scale '+label+' '+pairs[i][0].id+' '+other[0].id);
      }
    }
    const ids = new Set();
    for (const actual of seen.points) {
      if (ids.has(actual.id)) problems.push('spatial_duplicate '+label+' '+actual.id);
      if (!frame.points.some(p=>p.id===actual.id)) problems.push('spatial_unexpected '+label+' '+actual.id);
      ids.add(actual.id);
    }
    let prior;
    for (const p of frame.points) {
      const actual = seen.points.find(o=>o.id===p.id);
      if (!p.visible) {
        if (actual && !actual.partial) problems.push('spatial_unexpected '+label+' '+p.id);
        continue;
      }
      if (!actual) {problems.push('spatial_missing '+label+' '+p.id); continue;}
      if (p.edgeOn && !actual.edgeOn) problems.push('spatial_prop_edge '+label+' '+p.id);
      if (actual.edgeOn && p.incidence?.camera!==undefined) problems.push('spatial_prop_facing '+label+' '+p.id);
      const required=frame.metrics?.focusTargets?.some(t=>t.id===p.id);
      if (required && frame.metrics.requireFocus && !actual.focus)
        problems.push('spatial_unverified focus '+label+' '+p.id);
      if (actual.focus==='soft' && required)
        problems.push('spatial_focus_soft '+label+' '+p.id);
      if (frame.metrics?.rackSoft) {
        if (actual.focus==='sharp' && frame.metrics.rackSoft.includes(p.id))
          problems.push('spatial_rack_still_sharp '+label+' '+p.id);
        if (!actual.focus && (frame.metrics.rackSoft.includes(p.id) ||
            frame.metrics.focusTargets.some(t=>t.id===p.id)))
          problems.push('spatial_unverified rack_focus '+label+' '+p.id);
      }
      if (actual.changed) problems.push('spatial_appearance_changed '+label+' '+p.id+' '+actual.changed);
      const back=p.foreground && actual.partial;
      if (p.eyesClosed && !back && actual.eyesClosed===undefined && !actual.look && !actual.vertical)
        problems.push('spatial_unverified eyes '+label+' '+p.id);
      if (p.eyesClosed && (actual.look || actual.vertical || actual.eyesClosed===false) ||
          actual.eyesClosed && (actual.look || actual.vertical || p.look || p.vertical))
        problems.push('spatial_eye_state '+label+' '+p.id);
      if (p.look && !actual.look && !back) problems.push('spatial_unverified gaze '+label+' '+p.id);
      else if (p.look && actual.look && actual.look!==p.look) problems.push('spatial_gaze '+label+' '+p.id);
      if (p.vertical && p.vertical!=='level' && !actual.vertical && !back)
        problems.push('spatial_unverified vertical '+label+' '+p.id);
      if (p.vertical && actual.vertical && actual.vertical!==p.vertical)
        problems.push('spatial_vertical '+label+' '+p.id);
      const crops={cu:['head','shoulders'],mcu:['chest'],ms:['waist'],mfs:['thigh','knees'],fs:['full'],ws:['full']};
      if (actual.crop && crops[p.size] && !crops[p.size].includes(actual.crop))
        problems.push('spatial_crop '+label+' '+p.id);
      if (p.edge && !actual.partial) problems.push('spatial_edge '+label+' '+p.id);
      if (p.edge && actual.partial) {
        if (Math.abs(p.x-actual.x)>p.radiusX+.025 || Math.abs(p.y-actual.y)>p.radiusY+.025)
          problems.push('spatial_drift '+label+' '+p.id);
        continue;
      }
      if (actual.partial && p.kind==='landmark') {
        problems.push('spatial_unverified landmark '+label+' '+p.id);
        continue;
      }
      if (Math.abs(p.x-actual.x)>(p.kind==='prop' ? .065 : .12) || Math.abs(p.y-actual.y)>(p.kind==='prop' ? .08 : .15))
        problems.push('spatial_drift '+label+' '+p.id);
      // A small but essential move can stay inside absolute placement
      // tolerances. Check its displacement against the observed opening.
      if (frame!==start && opening && !actual.partial) {
        const anchor = start?.points.find(o=>o.id===p.id && o.visible);
        const first = opening.points.find(o=>o.id===p.id && !o.partial);
        if (anchor && first) {
          const dx=p.x-anchor.x, dy=p.y-anchor.y;
          const expected=Math.hypot(dx,dy);
          const advance=((actual.x-first.x)*dx+(actual.y-first.y)*dy);
          if (p.kind==='landmark' && expected<.001 && Math.hypot(actual.x-first.x,actual.y-first.y)>.02+1e-12)
            problems.push('spatial_landmark_drift '+label+' '+p.id);
          if (expected>.05 && advance<expected*expected*.25)
            problems.push('spatial_motion_missing '+label+' '+p.id);
        }
      }
      if (prior && p.kind!=='prop' && p.x-prior.p.x>.035 && actual.x<=prior.actual.x)
        problems.push('spatial_reversed '+label+' '+prior.p.id+' '+p.id);
      if (p.kind!=='prop') prior={actual,p};
    }
  }
  return problems;
}
module.exports={sceneState,incomingState,promptFor,compare};
