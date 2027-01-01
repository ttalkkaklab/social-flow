'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const spatial = require('./spatial-continuity.js');
const structure = require('./structure-contract.js');
const { framePlan } = require('./render-routing.js');
const { decodePNG } = require('./object-sheet.js');
const { inspectBodies } = require('./body-check.js');

function reciprocal(a, b) {
  return a?.mode === 'ots' && b?.mode === 'ots' && !!a.viewerId && !!a.subjectId &&
    a.viewerId !== a.subjectId && a.viewerId === b.subjectId && a.subjectId === b.viewerId;
}

function assetReader(dir, dimensions) {
  const cache = new Map();
  return source => {
    if (!source || typeof source !== 'string') return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(source)) return {path: source, sha256: null};
    const file = path.resolve(dir, source);
    if (!cache.has(file)) {
      let hash = null;
      try {
        if (fs.statSync(file).isFile()) {
          const bytes=fs.readFileSync(file);
          hash=createHash('sha256').update(bytes).digest('hex');
          if (bytes.length>=33 && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' &&
            bytes.toString('ascii',12,16)==='IHDR')
            dimensions.set(hash,{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});
        }
      }
      catch (error) { if (!['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) throw error; }
      cache.set(file, hash);
    }
    return {path: source, sha256: cache.get(file)};
  };
}

function srgbToLinear(byte) {
  const c = Math.max(0, Math.min(1, byte / 255));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Advisory linearized sRGB luminance telemetry; never affects continuityDecision or selection. */
function measureLuminanceStats(png, faceBox, lightingSpec) {
  if (!png || !Number.isFinite(png.width) || !Number.isFinite(png.height) || png.width < 4 || png.height < 4) {
    return { status: 'insufficient_signal' };
  }
  const ch = png.channels || 3;
  const step = Math.max(1, Math.floor(Math.sqrt((png.width * png.height) / 16384)));
  const vals = [];
  let sum = 0;
  for (let y = 0; y < png.height; y += step) {
    for (let x = 0; x < png.width; x += step) {
      const i = (y * png.width + x) * ch;
      if (ch >= 4 && png.pixels[i + 3] < 128) continue;
      const lum = 0.2126 * srgbToLinear(png.pixels[i]) + 0.7152 * srgbToLinear(png.pixels[i + 1]) + 0.0722 * srgbToLinear(png.pixels[i + 2]);
      vals.push(lum);
      sum += lum;
    }
  }
  if (vals.length < 16) return { status: 'insufficient_signal' };
  vals.sort((a, b) => a - b);
  const frameMeanY = Number((sum / vals.length).toFixed(4));
  const frameP10Y = Number(vals[Math.floor(vals.length * 0.1)].toFixed(4));
  const frameP90Y = Number(vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.9))].toFixed(4));
  const dynamicRangeRatio = Number(((frameP90Y + 0.01) / (frameP10Y + 0.01)).toFixed(2));
  const out = { status: 'ok', frameMeanY, frameP10Y, frameP90Y, dynamicRangeRatio };
  if (faceBox && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(faceBox[k]) && faceBox[k] >= 0)) {
    const x0 = Math.max(0, Math.min(png.width - 1, Math.floor(faceBox.x * png.width)));
    const y0 = Math.max(0, Math.min(png.height - 1, Math.floor(faceBox.y * png.height)));
    const x1 = Math.max(x0, Math.min(png.width, Math.ceil((faceBox.x + faceBox.w) * png.width)));
    const y1 = Math.max(y0, Math.min(png.height, Math.ceil((faceBox.y + faceBox.h) * png.height)));
    const midX = Math.floor((x0 + x1) / 2);
    let lSum = 0, lN = 0, rSum = 0, rN = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * png.width + x) * ch;
        if (ch >= 4 && png.pixels[i + 3] < 128) continue;
        const lum = 0.2126 * srgbToLinear(png.pixels[i]) + 0.7152 * srgbToLinear(png.pixels[i + 1]) + 0.0722 * srgbToLinear(png.pixels[i + 2]);
        if (x < midX) { lSum += lum; lN++; } else { rSum += lum; rN++; }
      }
    }
    if (lN >= 16 && rN >= 16) {
      const lMean = lSum / lN, rMean = rSum / rN;
      const hi = Math.max(lMean, rMean), lo = Math.min(lMean, rMean);
      out.faceMeanY = Number(((lSum + rSum) / (lN + rN)).toFixed(4));
      out.faceLeftMeanY = Number(lMean.toFixed(4));
      out.faceRightMeanY = Number(rMean.toFixed(4));
      out.faceAsymmetryRatio = Number(((hi + 0.01) / (lo + 0.01)).toFixed(2));
      if (lightingSpec?.faceExposure === 'side_shadow_half' && out.faceAsymmetryRatio < 1.25) {
        out.advisoryNote = 'Low left/right facial luminance contrast despite faceExposure "side_shadow_half"; verify shadow side visually.';
      }
    }
  }
  if (!out.advisoryNote && lightingSpec?.backgroundFalloff === 'dark_suppressed' && frameP10Y > 0.25) {
    out.advisoryNote = 'High dark-tail luminance despite backgroundFalloff "dark_suppressed"; verify background darkness visually.';
  }
  return out;
}

// Repeat the reader's luminance measurement on the bound original. A
// contrast reading is not evidence of what a character can actually see.
function contrast(png,left,top) {
  const light=new Float32Array(41*41);
  for (let y=0;y<41;y++) for (let x=0;x<41;x++) {
    const i=((top+y)*png.width+left+x)*png.channels;
    light[y*41+x]=.2126*png.pixels[i]+.7152*png.pixels[i+1]+.0722*png.pixels[i+2];
  }
  let sum=0;
  for (let y=1;y<40;y++) for (let x=1;x<40;x++) {
    const i=y*41+x;
    sum+=(4*light[i]-light[i-1]-light[i+1]-light[i-41]-light[i+41])**2;
  }
  return Number(Math.sqrt(sum/(39*39)).toFixed(1));
}

function checkPixels(shot,basis,checks,dimensions,measurements,dir,observations) {
  const sizes=new Set(), findings=[];
  for (const check of checks) {
    const size=dimensions.get(check.sha256);
    if (size) {
      check.nativeSize=size;
      sizes.add(size.width+'x'+size.height);
    }
  }
  if (sizes.size>1) findings.push('native_size_differs '+[...sizes].join(' '));
  const seen=new Set();
  const inputs=(measurements || []).filter(m=>m.shotId===shot.id);
  // A missing export cannot turn a blank frame into a sharp subject.
  // Always measure the original at the observed point. A supplied patch is
  // an additional cross-check, never the source of the measured value.
  const active=observations?.find(o=>o.shotId===shot.id && o.basis===basis);
  for (const check of checks) {
    const frame=viewAt(shot,check.slot);
    const seenFrame=frame && active?.frames.find(f=>f.phase===frame.phase && f.guideFrame===frame.guideFrame);
    if (!seenFrame || !currentRead(check)) continue;
    if (!check.nativeSize) {findings.push('measurement_unsupported '+check.slot);continue;}
    if (!inputs.some(m=>m.phase===frame.phase && m.guideFrame===frame.guideFrame))
      inputs.push({shotId:shot.id,basis,phase:frame.phase,guideFrame:frame.guideFrame,
        sha256:check.sha256,...check.nativeSize,samples:[]});
  }
  for (const m of inputs) {
    if (m.shotId!==shot.id) continue;
    const frame=shot.spatial?.frames.find(f=>f.phase===m.phase && f.guideFrame===m.guideFrame);
    const index=m.guideFrame ?? frame?.matchedGuide;
    const image=m.phase==='start' ? shot.image : m.phase==='end' ? shot.end :
      index && shot.guides[index-1]?.image;
    const label=index ? 'guide-'+index : m.phase;
    const problem=reason=>findings.push('measurement_'+reason+' '+label);
    if (!frame || !image || m.basis!==basis || m.sha256!==image.sha256) {problem('stale');continue;}
    if (seen.has(label)) {problem('duplicate');continue;}
    seen.add(label);
    const size=dimensions.get(m.sha256);
    if (!size || size.width*size.height>24000000) {problem('unsupported');continue;}
    if (size.width!==m.width || size.height!==m.height) {problem('size');continue;}
    let png;
    try {
      const data=fs.readFileSync(path.resolve(dir,image.path));
      if (createHash('sha256').update(data).digest('hex')!==m.sha256) {problem('stale');continue;}
      png=decodePNG(data);
    } catch {problem('unsupported');continue;}
    const patches=[];
    const observed=observations?.find(o=>o.shotId===shot.id && o.basis===basis)?.frames
      .find(f=>f.phase===m.phase && f.guideFrame===m.guideFrame);
    const sampled=new Set();
    const missing=(observed?.points || []).filter(p=>!m.samples.some(s=>s.id===p.id)).map(p=>({
      id:p.id,left:Math.round(p.x*png.width)-20,top:Math.round(p.y*png.height)-20,size:41}));
    for (const s of [...m.samples,...missing]) {
      if (s.left<0 || s.top<0 || s.left+41>png.width || s.top+41>png.height) {
        if (!observed?.points.some(p=>p.id===s.id && p.partial) || s.rms!==undefined) problem('bounds');
        continue;
      }
      const point=observed?.points.find(p=>p.id===s.id);
      if (sampled.has(s.id)) problem('duplicate_point '+s.id);
      sampled.add(s.id);
      if (observations && (!point || Math.abs(point.x*png.width-s.left-20)>1 ||
          Math.abs(point.y*png.height-s.top-20)>1)) problem('point '+s.id);
      const rms=contrast(png,s.left,s.top);
      if (s.rms!==undefined && Math.abs(rms-s.rms)>.1) problem('contrast '+s.id);
      if (rms===0 && (point?.focus==='sharp' || frame.metrics?.focusTargets?.some(t=>t.id===s.id)))
        problem('no_detail '+s.id);
      if (point && !point.focus && frame.metrics?.focusTargets?.some(t=>t.id===s.id))
        problem('focus_unread '+s.id);
      patches.push({...s,rms});
    }
    const check=m.phase==='middle' ? checks.find(c=>c.slot==='guide-'+index) :
      m.phase==='start' ? checks[0] : checks.find(c=>{
        const guide=shot.guides[Number(c.slot.split('-')[1])-1];
        return c.slot==='end' || guide?.landing;
      });
    if (check) {
      check.measuredPatches=patches;
      const headPt = frame?.points?.find(p => p.kind === 'actor' && Number.isFinite(p.x) && Number.isFinite(p.y));
      const faceBox = headPt ? { x: Math.max(0, headPt.x - 0.08), y: Math.max(0, headPt.y - 0.08), w: 0.16, h: 0.16 } : undefined;
      check.luminanceStats = measureLuminanceStats(png, faceBox, shot.direction?.lightingSpec);
    }
  }
  return findings;
}

// Keep the blind account distinct from the plan. Only an observation of the
// same bytes and the same cut can support a result, even on unstaged boards.
function inspectPictures(shot, basis, reads) {
  const checks = [];
  const opening = shot.guides.find(g=>g.cameraAnchor==='start'||g.triggers?.includes('opening'));
  const list = shot.guides.map((guide,i)=>({guide,slot:'guide-'+(i+1)}));
  if (!opening) list.unshift({guide:{image:shot.image},slot:'start'});
  if (shot.end && !shot.guides.some(g=>g.landing))
    list.push({guide:{image:shot.end},slot:'end'});
  for (const {guide,slot} of list) {
    const hash = guide.image?.sha256;
    const read = reads?.find(r=>r.shotId===shot.id && r.slot===slot);
    const findings = [];
    // The guide can stand in for a production frame only when both
    // paths resolve to the same bytes. A read of a different file does
    // not inspect the image used by the shot.
    const bound=guide===opening ? shot.image : guide.landing ? shot.end : null;
    if (hash && bound?.sha256 && hash!==bound.sha256)
      findings.push('guide_binding_conflict '+(guide===opening?'start':'end'));
    if (!read || !hash) findings.push('picture_unverified');
    else if (read.basis!==basis || read.sha256!==hash) findings.push('picture_read_stale');
    else {
      if (guide.momentIds?.length && !guide.momentIds.includes(read.momentId)) findings.push('picture_wrong_instant');
      for (const [key,value] of Object.entries(read.details || {}))
        if (value==='changed') findings.push('picture_detail_changed '+key);
      for (const expected of guide.visibleHands || []) {
        const hand = read.hands?.find(h=>h.actor===expected.actor && (expected.side==='either' || h.side===expected.side));
        if (!hand) findings.push('picture_hand_missing '+expected.actor+' '+expected.side);
        else if ((expected.holding && expected.holding!==hand.holding) || (expected.state && expected.state!==hand.state))
          findings.push('picture_hand_state '+expected.actor+' '+expected.side);
        if (hand) for (const field of ['forearmFrom','thumb','face','height','form']) {
          if (!expected[field] || hand[field]===expected[field]) continue;
          const code=hand[field] ? 'picture_grip_conflict' : 'picture_grip_unverified';
          findings.push([code,hand.actor,hand.side,field,expected[field],hand[field] || 'unseen'].join(' '));
        }
      }
      if (guide.visibleHands) for (const hand of read.hands || []) {
        if (!guide.visibleHands.some(h=>h.actor===hand.actor && (h.side==='either' || h.side===hand.side)))
          findings.push('picture_hand_unplanned '+hand.actor+' '+hand.side);
      }
      if (read.verdict!=='consistent') findings.push('picture_'+read.verdict);
    }
    checks.push({slot,sha256:hash,momentIds:guide.momentIds,hands:guide.visibleHands,findings,
      ...(read ? {reviewer:read.reviewer,observation:read.observation,observedHands:read.hands,propSpans:read.propSpans,
        details:read.details,departures:read.departures} : {})});
  }
  return checks;
}

function viewAt(shot,slot) {
  const index=Number(slot.split('-')[1]);
  const guide=shot.guides[index-1];
  const phase=slot==='end' || guide?.landing ? 'end' :
    !guide || guide.cameraAnchor==='start' || guide.triggers?.includes('opening') ? 'start' : 'middle';
  return shot.spatial?.frames.find(f=>f.phase===phase &&
    (phase!=='middle' || f.guideFrame===index || f.matchedGuide===index));
}

// Ignore float noise from the Blender transform, retaining the actual pose,
// lens, gate and subject mark. History is already scoped to this room.
function setupKey(cam,...extra) {
  if (!cam?.position || !cam.lensMm || !(cam.target || cam.rotationQuaternion)) return;
  return JSON.stringify([cam.position,cam.rotationQuaternion ?? cam.target,
    cam.rollDeg ?? 0,cam.lensMm,cam.width,cam.height,...extra],
    (_,value)=>typeof value==='number' ? Math.round(value*1e5)/1e5 : value);
}

// Compare returns to the same camera, even through intervening inserts.
// A change in span calls for a check of prop depth and orientation before
// blaming a resized prop. Never compare unrelated lenses or stale reads.
function propScale(history,shot,checks) {
  const findings=new Set();
  const widths=new Map();
  for (const check of checks) {
    if (!currentRead(check) || !check.propSpans?.length) continue;
    const view=viewAt(shot,check.slot);
    const camera=view?.camera;
    for (const span of check.propSpans) {
      const key=setupKey(camera,span.id);
      if (!key) continue;
      // For a full, nearly frontal edge, remove the magnification due to
      // distance and focal length. A turn or a partial edge is inconclusive.
      const point=view.points.find(p=>p.kind==='prop' && p.id===span.id);
      if (point?.depth>0 && !point.edgeOn && point.incidence?.camera>=.94) {
        const width=36*point.depth*span.width/camera.lensMm;
        const previous=widths.get(span.id);
        for (const prior of previous ? [previous.first,previous.last] : []) {
          if (prior.key!==key && Math.max(prior.width,width)>1.15*Math.min(prior.width,width)+1e-12)
            findings.add('prop_track_scale '+span.id+' '+prior.slot+' '+check.slot);
        }
        const current={key,width,slot:check.slot};
        widths.set(span.id,{first:previous?.first ?? current,last:current});
      }
      // Compare both the initial scale and the cut itself. Two small
      // deviations on opposite sides of the baseline can make a large jump.
      const current={width:span.width,id:shot.id};
      const previous=history.get(key);
      for (const prior of previous ? [previous.first,previous.last] : []) {
        if (Math.max(prior.width,span.width)>1.15*Math.min(prior.width,span.width)+1e-12)
          findings.add('prop_scale_change '+span.id+' '+prior.id+' '+prior.width+' '+span.width);
      }
      history.set(key,{first:previous?.first ?? current,last:current});
    }
  }
  return [...findings];
}

// An unrelated acting or staging conflict does not invalidate observed
// hands. A stale file or an observation of a different instant does.
function currentRead(check) {
  return check && !check.findings.some(f=>['picture_unverified','picture_read_stale','picture_wrong_instant'].includes(f));
}

// Compare the last observed head on a return to the same lens and mark.
// A lean can explain a small jump. Request a check instead of inferring a move.
function returns(history,shot,basis,observations) {
  const findings=new Set();
  const read=observations?.find(o=>o.shotId===shot.id && o.basis===basis);
  if (!read || !shot.spatial) return [];
  for (const frame of shot.spatial.frames) {
    const cam=frame.camera;
    if (!cam?.position || !cam.lensMm || !(cam.target || cam.rotationQuaternion)) continue;
    const seen=read.frames.find(f=>f.phase===frame.phase && f.guideFrame===frame.guideFrame);
    if (!seen) continue;
    for (const p of frame.points) {
      if (p.kind!=='actor' || !p.visible || p.foreground || p.edge) continue;
      const actual=seen.points.find(a=>a.id===p.id && !a.partial);
      if (!actual) continue;
      const key=setupKey(cam,p.id,p.seat,p.x,p.y,p.depth);
      const old=history.get(key);
      if (old && old.id!==shot.id && Math.abs(actual.x-old.x)>.04)
        findings.add('actor_return_shift '+p.id+' '+old.id+' '+(actual.x-old.x).toFixed(3));
      history.set(key,{x:actual.x,id:shot.id});
    }
  }
  return [...findings];
}

// Advisory check: detects when an observed off-center subject drifted back toward center relative to the Blender guide.
function framingDrift(shot, basis, observations) {
  const read = observations?.find(o => o.shotId === shot.id && o.basis === basis);
  if (!read || !shot.spatial) return [];
  const advice = [];
  for (const frame of shot.spatial.frames) {
    const seen = read.frames.find(f => f.phase === frame.phase && f.guideFrame === frame.guideFrame);
    if (!seen) continue;
    for (const p of frame.points) {
      if (p.kind !== 'actor' || !p.visible || p.foreground || p.edge) continue;
      const actual = seen.points.find(a => a.id === p.id && !a.partial && Number.isFinite(a.x));
      if (!actual) continue;
      const guideOff = p.x - .5, actualOff = actual.x - .5;
      if (Math.abs(guideOff) >= .12 && (actualOff === 0 || Math.sign(guideOff) === Math.sign(actualOff)) &&
          Math.abs(guideOff) - Math.abs(actualOff) >= .10) {
        advice.push('framing_recentered_drift ' + p.id + ' ' + p.x.toFixed(3) + ' ' + actual.x.toFixed(3));
      }
    }
  }
  return [...new Set(advice)];
}

// A cut to a face or another room leaves the last observed hold intact.
// Compare every pair of sightings, including the guides inside one shot.
// A reverse changes the apparent thumb but not the surface it touches.
function contactFace(hand) {
  if (!hand.face || !hand.thumb || hand.face==='edge' || hand.thumb==='edge') return;
  return hand.thumb==='near' ? hand.face : hand.face==='front' ? 'back' : 'front';
}

// A new camera need not cross the plane of a card. Locate the camera
// relative to the last visible surface, independently of the dialogue axis.
function sideOfPlane(position,normal,camera) {
  if (!Array.isArray(position) || !Array.isArray(normal) || !camera?.position) return;
  const ray=camera.position.map((v,i)=>v-position[i]);
  const dot=ray.reduce((sum,v,i)=>sum+v*normal[i],0);
  const cosine=dot/(Math.hypot(...normal)*Math.hypot(...ray));
  if (Math.abs(cosine)>.25) return Math.sign(cosine);
}

function compareGrips(grips,shot,checks,findings,focus) {
  const sources=[];
  if (!grips) return sources;
  const id=shot.id;
  for (const picture of checks) {
    if (!currentRead(picture)) continue;
    const view=viewAt(shot,picture.slot);
    const setup=setupKey(view?.camera);
    const guide=view?.guideFrame || view?.matchedGuide;
    const marks=(guide && focus?.['guide-'+guide] || focus?.[view?.phase] || focus?.start)?.props;
    const held=(picture.observedHands || []).filter(h=>h.holding && h.holding!=='empty');
    for (const edge of picture.departures || []) {
      const source=grips.get(edge.holding);
      if (!source || !source.hands.some(h=>h.actor===edge.actor && h.side===edge.side) ||
        picture.observedHands?.some(h=>h.actor===edge.actor && h.side===edge.side)) {
        picture.findings.push('picture_departure_invalid '+edge.holding);
        continue;
      }
      source.offscreen={...edge,shotId:id,slot:picture.slot};
    }
    for (const prop of new Set(held.map(h=>h.holding))) {
      const hands=held.filter(h=>h.holding===prop);
      const prior=grips.get(prop);
      const mark=marks?.[prop];
      const normal=mark?.face==='back' ? mark.normal?.map(n=>-n) : mark?.normal;
      const surface=sideOfPlane(mark?.position,normal,view?.camera);
      const flat=!!normal || prior?.flat || hands.some(h=>h.face || h.thumb || h.form==='flat') ||
        picture.hands?.some(h=>h.holding===prop && h.form==='flat');
      const planned=picture.hands?.find(h=>h.holding===prop && h.form)?.form;
      const declared=hands.find(h=>h.form)?.form || planned;
      if (flat && (hands.some(h=>h.form==='solid') || prior?.form==='solid') ||
          prior?.form && declared && declared!==prior.form) picture.findings.push('picture_form_conflict '+prop);
      // A read cannot exempt itself from the plane test. A solid must be
      // identified in the shot plan and confirmed independently on screen.
      if (!flat && (planned!=='solid' || hands.some(h=>h.form!=='solid'))) {
        (picture.unknownForms ??=[]).push(prop);
      }
      const contacts=new Map();
      for (const hand of hands) {
        const key=JSON.stringify([hand.actor,hand.side]);
        const before=prior?.contacts.get(key);
        const after=contactFace(hand);
        if (before && after && before!==after)
          findings.push('prop_contact_change '+[prop,hand.actor,hand.side,before,after].join(' '));
        // An edge can hide the contact. It is not evidence of a release.
        if (before || after) contacts.set(key,after || before);
        if (flat && (!hand.thumb || !hand.face))
          findings.push('prop_contact_unknown '+prop+' '+hand.actor);
        if (mark?.face && surface && hand.face && hand.face!==(surface>0 ? 'front' : 'back'))
          picture.findings.push('picture_surface_conflict '+prop+' '+hand.face);
        if (!hand.height) findings.push('prop_height_unknown '+prop);
      }
      grips.set(prop,{hands,id,slot:picture.slot,setup,normal,contacts,flat,form:declared || prior?.form,surface,camera:view?.camera,position:mark?.position});
      if (!prior) continue;
      sources.push({prop,from:prior.id,slot:prior.slot,to:picture.slot});
      // A reverse changes screen directions but cannot rotate a physical
      // prop in world space. A hidden turn needs a separate visual check.
      if (Array.isArray(normal) && Array.isArray(prior.normal) &&
          normal.reduce((sum,v,i)=>sum+v*prior.normal[i],0)<-.5*Math.hypot(...normal)*Math.hypot(...prior.normal))
        findings.push('prop_face_change '+prop);
      let shared=false;
      for (const hand of hands) {
        const old=prior.hands.find(h=>h.actor===hand.actor && h.side===hand.side);
        if (!old) continue;
        shared=true;
        const expected=picture.hands?.find(h=>h.actor===hand.actor && (h.side===hand.side || h.side==='either') && h.holding===prop);
        const staged=field=>prior.id===id && expected?.[field]===hand[field];
        if (old.state && hand.state && old.state!==hand.state && !staged('state'))
          findings.push('prop_state_change '+prop+' '+old.state+' '+hand.state);
        if (prior.offscreen?.actor===hand.actor && prior.offscreen.side===hand.side) {
          sources.at(-1).offscreen=prior.offscreen;
          findings.push('prop_path_unverified '+prop+' '+prior.offscreen.edge);
          continue;
        }
        const locked=setup && setup===prior.setup;
        if (old.face && hand.face && old.face!=='edge' && hand.face!=='edge' && old.face!==hand.face) {
          const side=sideOfPlane(prior.position,prior.normal,view?.camera);
          if (locked || !prior.surface || !side || prior.surface===side)
            findings.push('prop_turn_unverified '+prop+' '+old.face+' '+hand.face);
        }
        // A tiny lens translation is not a change of side. Across a real
        // reverse compare physical contact, not a screen-relative arm.
        const a=prior.camera?.position,b=view?.camera?.position;
        const near=a && b && Math.hypot(...a.map((v,i)=>v-b[i]))<.01 &&
          Math.abs((prior.camera.rollDeg || 0)-(view.camera.rollDeg || 0))<1;
        const sameFace=old.face && old.face!=='edge' && old.face===hand.face;
        const sameSide=prior.surface && prior.surface===sideOfPlane(prior.position,prior.normal,view?.camera);
        for (const field of ['forearmFrom','thumb']) {
          if (!locked && !near) {
            if (!sameFace && !sameSide) continue;
            if (field==='forearmFrom') {
              const compass=['above','upper_right','right','lower_right','below','lower_left','left','upper_left'];
              if (!old[field] || !hand[field] || Math.abs(compass.indexOf(old[field])-compass.indexOf(hand[field]))!==4) continue;
            }
          }
          // A matching direction in the script cannot bridge a jump. For
          // the thumb, a visible edge may connect two sides of a turn.
          if (field==='thumb' && staged(field) && (old.face==='edge' || hand.face==='edge')) continue;
          if (old[field] && hand[field] && old[field]!==hand[field])
            findings.push('prop_grip_change '+[prop,hand.actor,field,old[field],hand[field]].join(' '));
        }
        if (!old.height && hand.height) findings.push('prop_height_unknown '+prop);
        if (old.height && hand.height && old.height!==hand.height && !staged('height'))
          findings.push('prop_height_change '+prop+' '+old.height+' '+hand.height);
      }
      if (!shared) findings.push('prop_transfer_unseen '+prop);
      else if (hands.some(h=>!prior.hands.some(p=>p.actor===h.actor && p.side===h.side)))
        findings.push('prop_contact_unverified '+prop);
    }
  }
  return sources;
}

/** The references a saved request sent for this picture, when its handoff is still beside it. */
function sentReferences(dir, image) {
  const file = image?.path && path.resolve(dir, image.path), saved = file?.replace(/\.png$/i, '.pending.json');
  if (!file || saved === file || !fs.existsSync(saved)) return;
  const { completed, request } = JSON.parse(fs.readFileSync(saved, 'utf8'));
  return completed && request?.file === file && Array.isArray(request.refs) ? request.refs : undefined;
}

function prepare(win, dir, options = {}) {
  const { playback, unscheduledShots } = structure.outline(win, 'shots');
  const scenes = new Map((win.STRUCTURE?.scenes || []).map(s => [s.no, s]));
  const places = new Map((win.SB_DOC?.locations || []).map(place => [place.id, place]));
  const dimensions=new Map(), asset = assetReader(dir,dimensions);
  const geography = spatial.sceneState(win);
  const provenanceFile = path.join(dir, 'assets', 'image-provenance.json');
  let recorded = [];
  if (fs.existsSync(provenanceFile)) {
    const document = JSON.parse(fs.readFileSync(provenanceFile, 'utf8'));
    if (Array.isArray(document.shots)) recorded = document.shots;
  }
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const withId = options.shotId !== undefined;
  const selected = row => (!withId || row.id === options.shotId) &&
    (options.sceneNo === undefined || row.scene === options.sceneNo);
  const snapshots = playback.map(({no, id}, index) => {
    const shot = win.SCENES[no - 1], visual = shot.visual || {}, plan = shot.shot || {};
    const owner = scenes.get(shot.scene), location = plan.location?.continuityGroup || plan.location?.id || visual.locationId || shot.locationId || owner?.locationId || shot.place;
    const place = places.get(location), camera = visual.camera || {};
    const frame = framePlan(shot);
    const opener = win.SCENES.find(s => s.scene === shot.scene);
    const productionOpening = opener === shot ? owner?.frames?.start : undefined;
    const guides = (visual.guideFrames || []).map(g => ({
      id:g.id, cameraAnchor:g.cameraAnchor, triggers:g.triggers, momentIds:g.momentIds, required:g.required,
      picture:g.picture, framing:g.framing, imageDirection:g.imageDirection, visibleSubjects:g.visibleSubjects,
      visibleHands:g.visibleHands, visibleRegions:g.visibleRegions, expectedSha256:g.sha256, image:asset(g.path),
    }));
    const opening = guides.find(g=>g.cameraAnchor==='start' || g.triggers?.includes('opening'));
    const lastMoment = shot.moments?.at(-1)?.id;
    const landing = guides.find(g=>g.cameraAnchor==='end') || guides.find(g=>
      g!==opening && g.triggers?.includes('result') && lastMoment && g.momentIds?.includes(lastMoment));
    if (landing) landing.landing = true;
    const image = asset(structure.shotImage(win, shot) || shot.referenceImage || productionOpening || frame.start) || opening?.image || null;
    if (opening && !opening.image) opening.image = image;
    const card = asset(visual.slide?.html);
    const last = !playback.slice(index + 1)
      .some(row => win.SCENES[row.no - 1]?.scene === shot.scene);
    const end = asset(last && owner?.frames?.end || frame.end) || landing?.image || null;
    if (landing && !landing.image) landing.image = end;
    const direction = {view: camera.view, panel: camera.backgroundView || 'front', framing: camera.framing,
      size: plan.size, angle: plan.angle, composition: plan.composition || plan.arrangement, space: plan.space, eyeline: plan.eyeline,
      feel:plan.feel, info:plan.info, why:plan.why, depth:plan.depth, cameraWork:plan.cameraWork,
      techniques:plan.techniques, landing:plan.landing, moments:shot.moments, cast:structure.castOf(shot),
      camera, framingDirection: shot.timeline?.framing, timedAction: shot.timeline?.action,
      axis: owner?.directionDefaults?.axis, continuity: owner?.directionDefaults?.continuity,
      blocking: plan.location?.blocking, lineCrossing: plan.lineCrossing, cut: shot.timeline?.transition || shot.transition,
      action: visual.action || shot.summary, opening: plan.videoDesign?.before, closing: plan.videoDesign?.after,
      props: visual.props, layout: place?.layout, landmarks: place?.invariants,
      slide: visual.slide, acting: shot.performance};
    const panelPath = camera.backgroundPlate || place?.panels?.[direction.panel] || (direction.panel === 'front' ? place?.imageUrl : null);
    const panel = asset(panelPath);
    const receipt = recorded.find(row => row.shotId === id && row.sha256 && row.sha256 === image?.sha256);
    let generationInputs = Array.isArray(receipt?.references) ? receipt.references
      .filter(ref => typeof ref === 'string').map(asset) : null;
    // Host handoffs retain the actual ordered (and sometimes packed) adapter inputs.
    if (image?.sha256 && /\.png$/i.test(image.path)) {
      const handoff = path.resolve(dir, image.path.replace(/\.png$/i, '.pending.json'));
      if (fs.existsSync(handoff)) {
        const saved = JSON.parse(fs.readFileSync(handoff, 'utf8'));
        if (saved.completed && saved.id === id && saved.request?.file === path.resolve(dir, image.path)
          && Array.isArray(saved.request.inputs)) {
          generationInputs = saved.request.inputs.map(file => ({
            ...asset(file), submittedSha256: saved.request.inputHashes?.[file] ?? null,
          }));
        }
      }
    }
    const references = {panel, generationInputs, opening: asset(owner?.frames?.start || opener?.referenceImage), builtSet: place?.manifest || null,
      matchedSet: visual.locationFrame || null, productionOpening: asset(productionOpening), shotStart: asset(frame.start)};
    return {no, id, scene: shot.scene, location, image, end, guides, card, direction, references, spatial:geography.get(id)};
  });
  if (withId && snapshots.filter(s => s.id === options.shotId).length !== 1)
    throw new Error('composition_shot_unknown: select a unique shot in playback');
  const shots = [];
  const rooms=new Map();
  for (const [index, shot] of snapshots.entries()) {
    const previous = snapshots[index - 1];
    const basis = hash([shot, previous || null]);
    const pictureChecks = inspectPictures(shot,basis,options.pictureReads);
    const place=shot.spatial?.place || shot.location;
    if (!rooms.has(place) || win.SCENES[shot.no-1]?.shot?.location?.continuityBreak)
      rooms.set(place,{spans:new Map(),heads:new Map(),grips:place ? new Map() : undefined});
    const room=rooms.get(place);
    const joins=propScale(room.spans,shot,pictureChecks);
    joins.push(...returns(room.heads,shot,basis,options.observations));
    const marks=win.SB_DOC?.spatialContinuity?.places?.[place]?.focusMarks?.[shot.id];
    const gripSources=compareGrips(room.grips,shot,pictureChecks,joins,marks);
    const priorGap=place && room.gap;
    const historyChecks=priorGap ? ['history_unverified '+priorGap] : [];
    const joinChecks=[...new Set(joins)];
    const samePlace = !!shot.location && previous?.location === shot.location;
    const reverse = samePlace && reciprocal(previous.direction.view, shot.direction.view);
    const findings = pictureChecks.flatMap(c=>c.findings.filter(f=>f.startsWith('guide_binding_conflict ')));
    const pixelChecks=checkPixels(shot,basis,pictureChecks,dimensions,options.measurements,dir,options.observations);
    const incomplete = s => s?.guides.some(g => ((g.required || g.image) && !g.image?.sha256) ||
      (g.expectedSha256 && g.expectedSha256!==g.image?.sha256)) || (s?.end && !s.end.sha256);
    if (incomplete(shot)) findings.push('guide_unavailable_or_changed');
    if (incomplete(previous)) findings.push('incoming_guide_unavailable_or_changed');
    const unavailable = (shot.card ? !shot.card.sha256 : !shot.image?.sha256) || findings.length>0;
    if (unavailable) findings.push('source_unavailable');
    findings.push(...pixelChecks,...historyChecks);
    const panel = shot.references.panel, priorPanel = previous?.references.panel;
    const samePanel = panel && priorPanel
      ? panel.path === priorPanel.path || !!panel.sha256 && panel.sha256 === priorPanel.sha256
      : previous?.direction.panel === shot.direction.panel;
    if (reverse && samePanel && !shot.references.matchedSet && !shot.references.builtSet &&
        (panel && priorPanel || !shot.spatial?.frames?.length))
      findings.push('reverse_same_background_panel');
    if (shot.references.productionOpening && shot.image?.sha256 !== shot.references.productionOpening.sha256)
      findings.push('different_production_opening');
    const opener = snapshots.find(s => s.scene === shot.scene);
    const reverseFromOpening = opener !== shot && opener?.location === shot.location &&
      reciprocal(opener.direction.view, shot.direction.view);
    const incoming = previous ? {id: previous.id, no: previous.no, location: previous.location,
      image: previous.image, end: previous.end, guides:previous.guides, eyeline:previous.direction.eyeline, card: previous.card, view: previous.direction.view,
      closing: previous.direction.closing, samePlace, reverse} : null;
    const prior = options.reviewed?.find(row => row.shotId === shot.id);
    const observation = options.observations?.find(o=>o.shotId===shot.id);
    const unmapped = !shot.spatial && !shot.card && (shot.direction.cast?.length>1 || previous?.spatial && !shot.location);
    const result = unmapped ? ['spatial_unmapped'] : observation && observation.basis!==basis ? ['spatial_observation_stale'] :
      spatial.compare(shot.spatial,observation?.frames);
    findings.push(...result);
    const decision = {
      pictureReview:pictureChecks.some(c=>c.findings.some(f=>!f.startsWith('picture_grip_unverified ') &&
        !['picture_unverified','picture_read_stale','picture_inconclusive'].includes(f)))
        ? 'conflict' : unavailable || pictureChecks.some(c=>c.findings.length) ? 'unverified' : 'consistent',
      ...(unmapped ? {spatialReview:'unverified'} : shot.spatial ? {spatialReview:result.some(f=>!f.startsWith('spatial_unverified') && !f.startsWith('spatial_observation_stale'))
        ? 'conflict' : result.length || unavailable ? 'unverified' : 'consistent'} : {}),
    };
    // A held frame has no compulsory middle still. Its observed anchors
    // can agree while the intervening performance remains unknown.
    const anchored = shot.spatial?.frames.filter(frame=>frame.phase==='start' ||
      frame.phase==='end' && shot.guides.some(g=>g.landing) || frame.guideFrame || frame.matchedGuide);
    const stillFindings = anchored?.length && observation?.basis===basis
      ? spatial.compare({...shot.spatial,frames:anchored},observation.frames) : [];
    const hiddenInterval=f=>/^prop_(?:path_unverified|height_unknown|contact_unverified|contact_unknown|contact_change|turn_unverified) /.test(f) ||
      f.startsWith('spatial_unverified vertical_travel ');
    const missingForms=pictureChecks.flatMap(c=>(c.unknownForms || []).map(id=>'prop_form_unknown '+id+' '+c.slot));
    const motionChecks=[...joinChecks,...result].filter(hiddenInterval).concat(missingForms);
    const motionContinuity=result.some(f=>f.startsWith('spatial_motion_missing ') || f.startsWith('spatial_pair_scale '))
      ? 'conflict' : 'unverified';
    const contradiction=joinChecks.some(f=>/^prop_(?:scale_change|track_scale|grip_change|contact_change|face_change) /.test(f));
    const continuityDecision = contradiction || decision.pictureReview==='conflict' || decision.spatialReview==='conflict' ||
      findings.some(f=>['different_production_opening','reverse_same_background_panel'].includes(f))
      ? 'conflict' : !historyChecks.length && !missingForms.length && !joinChecks.length && decision.pictureReview==='consistent' && decision.spatialReview==='consistent'
        ? 'consistent' : 'unverified';
    const stillContinuity = continuityDecision==='conflict' ? 'conflict' :
      !historyChecks.length && !joinChecks.length && !motionChecks.length && decision.pictureReview==='consistent' && anchored?.length &&
      !pixelChecks.some(f=>f.startsWith('measurement_')) &&
      observation?.basis===basis && !stillFindings.length ? 'consistent' : 'unverified';
    const detailCoverage=pictureChecks.length>0 && pictureChecks.every(c=>currentRead(c) && c.details);
    const selection=stillContinuity==='conflict' ? 'blocked' :
      stillContinuity==='consistent' && detailCoverage ? 'reviewed' : 'unverified';
    // A scoped result still depends on the full review of earlier frames
    // in this place. Never promote a cut with a missing or blocked source.
    if (place && !room.gap && selection!=='reviewed' && !shot.card) room.gap=shot.id;
    if (!selected(shot)) continue;
    const source = win.SCENES[shot.no-1], listed = win.SB_DOC?.characters || [];
    const sheet = id => Array.isArray(listed) ? listed.find(c=>c.id===id) : listed[id];
    const bodyChecks = inspectBodies({card:source, asset, sent:image=>sentReferences(dir,image),
      slots:pictureChecks.map(c=>({slot:c.slot, sha256:c.sha256,
        image:c.slot==='start' ? shot.image : c.slot==='end' ? shot.end : shot.guides[Number(c.slot.slice(6))-1]?.image})),
      people:[...new Set([...structure.castOf(source) || [], ...source.visual?.bystanders || []])],
      panels:id=>asset(sheet(id)?.panels?.front), reads:options.bodyReads?.filter(r=>r.shotId===shot.id)});
    const framingAdvice = framingDrift(shot, basis, options.observations);
    shots.push({...shot, ...(bodyChecks.length ? {bodyChecks} : {}), ...(framingAdvice.length ? {framingAdvice} : {}), incoming, reverseFromOpening, findings, basis,pictureChecks,...decision,continuityDecision,stillContinuity,joinChecks,historyChecks,gripSources,
      selection,detailCoverage,motionChecks,motionContinuity,
      review: unavailable ? 'unverified' : !prior ? 'not_reviewed' :
        prior.basis === basis ? 'evidence_current' : 'stale'});
  }
  if (options.sceneNo !== undefined && !shots.length) throw new Error('composition_scene_unknown: no matching playback shots');
  const selection=shots.some(s=>s.selection==='blocked') ? 'blocked' :
    shots.length && shots.every(s=>s.selection==='reviewed') ? 'reviewed' : 'unverified';
  return {version: 1, directory: dir, playbackCount: playback.length, shots,selection,
    unscheduled: unscheduledShots.map(s => ({no:s.no, id:s.id})),
    note: 'Signals compare the plan and file bindings. Inspect actual pixels to judge geography, gaze, gesture and occlusion. A matching basis certifies only the evidence version.'};
}

module.exports = { prepare, reciprocal, measureLuminanceStats };
