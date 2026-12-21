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
    const key = i===0 ? keys[0] : i===2 ? keys.at(-1) : keys.find(k=>k.at===.5) || (keys.length===1 ? keys[0] : null);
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
    const time = sample && frames>1 ? (sample.frame-1)/(frames-1) : key?.at ?? .5;
    times.push({phase:'middle',i:1,sample,camera:sample?.camera || key || times[1].camera,guide,guideFrame,time});
  }
  return times.sort((a,b)=>a.time-b.time);
}

function sceneState(board) {
  const scenes = new Map((board.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
  const registry = board.SB_DOC?.spatialContinuity;
  if (registry && (registry.version !== 1 || !registry.places)) throw Error('spatial_registry_invalid: supply version 1 and places');
  const rooms = new Map(), results = new Map();
  const cards = board.SCENES || [];
  const order = board.STRUCTURE?.scenes?.length ? outline(board,'shots').playback.map(row=>cards[row.no-1]) : cards;
  for (const card of order) {
    const loc = card.shot?.location || {}, visual = card.visual || {};
    const place = loc.continuityGroup || loc.id || visual.locationId || card.locationId || scenes.get(card.scene)?.locationId || card.place;
    const cast = people(card);
    const shared = cast.length>1 && board.STORY?.shotVideoVersion===2 && !visual.slide;
    if (!place) {
      if (shared || (registry && cast.length)) results.set(card.id,{frames:[],issues:['spatial_unmapped']});
      continue;
    }
    const spec = lookup(registry?.places,place);
    const actors = loc.blocking?.actors || [];
    const preview = visual.stagingPreview;
    const samples = preview?.contact?.samples || [];
    const authoredCamera = lookup(spec?.cameras,card.id);
    const keys = loc.staging?.camera || (authoredCamera ? [].concat(authoredCamera) : []);
    if (!rooms.has(place) || (loc.continuityBreak && !spec)) {
      rooms.set(place,{roster:new Map(Object.entries(spec?.actors || {})),landmarks:spec?.landmarks || {}});
    }
    const room = rooms.get(place), roster = room.roster;
    const issues = new Set(), warn = msg => issues.add(msg);
    const previous = room.last;
    if (Array.isArray(authoredCamera) && (keys.length<3 || keys[0]?.at!==0 || keys.at(-1)?.at!==1 ||
      !keys.some(k=>k.at===.5) || keys.some((k,i)=>!Number.isFinite(k.at) || i && k.at<=keys[i-1].at)))
      warn('spatial_path_invalid');
    if (card.shot?.lineCrossing || card.shot?.lineNeutral) room.banks?.clear();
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
    const lensTest = !!spec && !loc.staging;
    const radii = spec?.landmarkRadiiM;
    if (spec && !roster.size && cast.length && !changes.some(c=>c.kind==='enter')) warn('spatial_roster_missing');
    if (spec && !actors.length && !keys.length && !samples.length) warn('spatial_camera_missing start');
    const shape = board.FORMAT?.aspect ?? board.FORMAT;
    const aspect = /16[x:]9/.test(shape) ? 16/9 : /1[x:]1/.test(shape) ? 1 : 9/16;
    const times = sampleTimes(card,keys,samples,warn);
    for (const change of changes) {
      if (!phases.includes(change.phase) || !safe(change.actor) || !change.reason?.trim() ||
        !['enter','exit','move','look'].includes(change.kind)) warn('spatial_change_invalid');
    }
    for (const {phase,i,sample,camera,guide,guideFrame,matchedGuide} of times) {
      for (const change of changes.filter(c=>!guideFrame && c.phase===phase)) {
        const old = roster.get(change.actor);
        if (change.kind !== 'enter' && (!old || old.exited)) { warn('spatial_actor_unknown '+change.actor); continue; }
        if (change.kind === 'exit') roster.set(change.actor,{...old,exited:true});
        if (change.kind === 'enter' || change.kind === 'move') {
          if (change.kind === 'enter' && old && !old.exited) warn('spatial_duplicate_entry '+change.actor);
          roster.set(change.actor,{...old,position:change.position,height:change.height ?? old?.height,seat:change.seat,
            target:change.target ?? old?.target,exited:false});
        }
        if (change.kind === 'look') roster.set(change.actor,{...old,target:change.target,vertical:change.vertical});
      }
      const seats = new Set();
      const points = [], world = new Map();
      function pin(id,pos,person,seat) {
        if (!safe(id) || !vector(pos) || world.has(id)) { warn('spatial_mark_invalid '+id); return; }
        const p = project(camera,pos,camera?.width && camera?.height ? camera.width/camera.height : aspect);
        if (!p) { warn('spatial_camera_missing '+phase); return; }
        const ray = lookup(person ? sample?.subjects : sample?.landmarks,id);
        const occluder = ray?.inFrame && ray.blockedBy;
        // A globe or sign can cross the frame edge with its origin outside.
        // Test the projected envelope before declaring it absent.
        const radius = !person && lookup(radii,id);
        const rx = radius>0 && p.depth>radius ? radius*camera.lensMm/(36*p.depth) : 0;
        const ry = rx*(camera.width && camera.height ? camera.width/camera.height : aspect);
        const distance = v=>Math.max(-v,0,v-1);
        const rim = rx>0 && !p.inFrame && Math.hypot(distance(p.xy[0])/rx,distance(p.xy[1])/ry)<1;
        const visible = !occluder && (rim || (ray ? ray.inFrame : p.inFrame));
        const xy = ray?.xy || p.xy;
        const point = {id,kind:person?'actor':'landmark',seat,x:round(xy[0]),y:round(1-xy[1]),
          depth:round(ray?.depth ?? p.depth),visible:!!visible,blockedBy:occluder || undefined};
        if (rim) Object.assign(point,{edge:true,radiusX:round(rx),radiusY:round(ry)});
        world.set(id,pos);
        if (ray && p.inFrame && ray.inFrame && Math.abs(ray.xy[0]-p.xy[0])>.13 && (!person || i===0))
          warn('spatial_projection_mismatch '+phase+' '+id);
        if (visible && person) {
          if ((!actors.some(a=>a.id===id) && (!authoredCamera || loc.staging)) || (loc.staging && !staged.has(id))) warn('spatial_actor_unstaged '+phase+' '+id);
          if (!cast.includes(id)) warn('spatial_cast_missing '+phase+' '+id);
          if (guide?.framing?.subjectId===id && ((guide.framing.position==='left' && point.x>.56) ||
            (guide.framing.position==='right' && point.x<.44))) warn('spatial_framing_reversed '+phase+' '+id);
          if (guide?.visibleSubjects && !guide.visibleSubjects.includes(id)) warn('spatial_guide_missing '+phase+' '+id);
        }
        if (visible && !person && samples.length && !ray) warn('spatial_landmark_unmeasured '+phase+' '+id);
        points.push(point);
      }
      for (const [id,a] of roster) {
        const item = actors.find(x=>x.id===id);
        const moved = changes.some(c=>c.actor===id && c.kind==='move' && phases.indexOf(c.phase)<=i);
        const pose = i===0 ? item?.start : i===2 ? item?.end || (!moved ? item?.start : undefined) : undefined;
        if (!active(a)) {
          if (sample?.subjects?.[id]?.inFrame || guide?.visibleSubjects?.includes(id)) warn('spatial_after_exit '+phase+' '+id);
          continue;
        }
        if (!vector(a.position) || !(a.height>0)) {warn('spatial_mark_invalid '+id);continue;}
        if (a.seat && seats.has(a.seat)) warn('spatial_seat_duplicate '+a.seat);
        if (a.seat) seats.add(a.seat);
        if (pose && delta(pose.position,a.position)>.08 && (explicitlyMapped || i===0))
          warn('spatial_seat_changed '+phase+' '+id);
        const [x,y,z] = !explicitlyMapped && i && pose ? pose.position : a.position;
        pin(id,[x,y,(pose?.position[2] ?? z)+a.height*.92],true,a.seat);
      }
      for (const [id,pos] of Object.entries(room.landmarks)) pin(id,pos,false);
      const eye = card.shot?.eyeline;
      for (const actor of points.filter(p=>p.kind==='actor' && p.visible)) {
        const a = roster.get(actor.id);
        const pose = actors.find(x=>x.id===actor.id);
        const gaze = (i===2 ? pose?.end?.gazeTarget : i===0 ? pose?.start?.gazeTarget : undefined);
        const eyeChange = changes.find(c=>c.kind==='look' && c.actor===actor.id && c.target===eye?.target);
        const authored = phase===(eyeChange?.phase ?? 'start') && eye?.subject===actor.id &&
          !['intentional','none','lens','withhold'].includes(eye.mode);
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
      const metrics = {downDeg:tilt(camera),focusRange:optics(camera,visual.camera),axes:[]};
      for (const p of points.filter(p=>p.kind==='actor' && p.visible)) {
        const a=roster.get(p.id);
        const foot=project(camera,a.position,aspect);
        if (foot?.depth>0) p.bodySpan=round(1-foot.xy[1]-p.y);
        if (!p.target || !roster.has(p.target)) continue;
        const pair=[p.id,p.target].sort(), key=pair.join('/');
        if (metrics.axes.some(x=>x.pair===key)) continue;
        const side=bank(camera,world.get(pair[0]),world.get(pair[1]));
        metrics.axes.push({pair:key,side});
        const old=room.banks.get(key);
        if (side && old && old.side!==side && !card.shot?.lineCrossing && !card.shot?.lineNeutral)
          warn('spatial_axis_crossed '+key+' '+old.shotId+' '+phase);
        if (side!==undefined) room.banks.set(key,{side,shotId:card.id});
      }
      if (lensTest && !i) {
        const angle=card.shot?.angle, pitch=metrics.downDeg;
        if ((angle==='high' && pitch<8) || (angle==='low' && pitch>-8) ||
          (angle==='overhead' && pitch<80) || (angle==='eye' && Math.abs(pitch)>15))
          warn('spatial_angle_mismatch '+angle+' '+pitch);
        const range=metrics.focusRange;
        const main=guide?.framing?.subjectId || visual.camera?.view?.subjectId || eye?.subject;
        const size=card.shot?.size;
        for (const p of points.filter(p=>p.visible && p.kind==='actor')) {
          if (p.id===main && size) {
            p.size=size;
            if ((size==='cu' && p.bodySpan<1.95) || (['fs','ls','ws'].includes(size) && p.bodySpan>1.1))
              warn('spatial_size_mismatch '+size+' '+p.id);
          }
          const sharp=card.shot?.depth?.mode==='deep' || card.shot?.depth?.focus===p.id;
          if (range && sharp && (p.depth<range.nearM || range.farM!==null && p.depth>range.farM))
            warn('spatial_focus_miss '+p.id);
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
    labels.push(p.id+' at '+Math.round(p.x*100)+'% from left'+(p.look?', looking '+p.look+' toward '+p.target:''));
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
      if (p.look && !actual.look) problems.push('spatial_unverified gaze '+label+' '+p.id);
      else if (p.look && actual.look!==p.look) problems.push('spatial_gaze '+label+' '+p.id);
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
      if (Math.abs(p.x-actual.x)>.12 || Math.abs(p.y-actual.y)>.15)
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
          if (expected>.05 && advance<expected*expected*.25)
            problems.push('spatial_motion_missing '+label+' '+p.id);
        }
      }
      if (prior && p.x-prior.p.x>.035 && actual.x<=prior.actual.x)
        problems.push('spatial_reversed '+label+' '+prior.p.id+' '+p.id);
      prior={actual,p};
    }
  }
  return problems;
}
module.exports={sceneState,promptFor,compare};
