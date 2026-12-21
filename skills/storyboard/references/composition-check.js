'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const spatial = require('./spatial-continuity.js');
const structure = require('./structure-contract.js');
const { framePlan } = require('./render-routing.js');

function reciprocal(a, b) {
  return a?.mode === 'ots' && b?.mode === 'ots' && !!a.viewerId && !!a.subjectId &&
    a.viewerId !== a.subjectId && a.viewerId === b.subjectId && a.subjectId === b.viewerId;
}

function assetReader(dir) {
  const cache = new Map();
  return source => {
    if (!source || typeof source !== 'string') return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(source)) return {path: source, sha256: null};
    const file = path.resolve(dir, source);
    if (!cache.has(file)) {
      let hash = null;
      try { if (fs.statSync(file).isFile()) hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
      catch (error) { if (!['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) throw error; }
      cache.set(file, hash);
    }
    return {path: source, sha256: cache.get(file)};
  };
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
    if (!read || !hash) findings.push('picture_unverified');
    else if (read.basis!==basis || read.sha256!==hash) findings.push('picture_read_stale');
    else {
      if (guide.momentIds?.length && !guide.momentIds.includes(read.momentId)) findings.push('picture_wrong_instant');
      for (const expected of guide.visibleHands || []) {
        const hand = read.hands?.find(h=>h.actor===expected.actor && (expected.side==='either' || h.side===expected.side));
        if (!hand) findings.push('picture_hand_missing '+expected.actor+' '+expected.side);
        else if ((expected.holding && expected.holding!==hand.holding) || (expected.state && expected.state!==hand.state))
          findings.push('picture_hand_state '+expected.actor+' '+expected.side);
      }
      if (guide.visibleHands) for (const hand of read.hands || []) {
        if (!guide.visibleHands.some(h=>h.actor===hand.actor && (h.side==='either' || h.side===hand.side)))
          findings.push('picture_hand_unplanned '+hand.actor+' '+hand.side);
      }
      if (read.verdict!=='consistent') findings.push('picture_'+read.verdict);
    }
    checks.push({slot,sha256:hash,momentIds:guide.momentIds,hands:guide.visibleHands,findings,
      ...(read ? {reviewer:read.reviewer,observation:read.observation,observedHands:read.hands} : {})});
  }
  return checks;
}

function prepare(win, dir, options = {}) {
  const { playback, unscheduledShots } = structure.outline(win, 'shots');
  const scenes = new Map((win.STRUCTURE?.scenes || []).map(s => [s.no, s]));
  const places = new Map((win.SB_DOC?.locations || []).map(place => [place.id, place]));
  const asset = assetReader(dir);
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
  for (const [index, shot] of snapshots.entries()) {
    if (!selected(shot)) continue;
    const previous = snapshots[index - 1];
    const samePlace = !!shot.location && previous?.location === shot.location;
    const reverse = samePlace && reciprocal(previous.direction.view, shot.direction.view);
    const findings = [];
    const incomplete = s => s?.guides.some(g => ((g.required || g.image) && !g.image?.sha256) ||
      (g.expectedSha256 && g.expectedSha256!==g.image?.sha256)) || (s?.end && !s.end.sha256);
    if (incomplete(shot)) findings.push('guide_unavailable_or_changed');
    if (incomplete(previous)) findings.push('incoming_guide_unavailable_or_changed');
    const unavailable = (shot.card ? !shot.card.sha256 : !shot.image?.sha256) || findings.length>0;
    if (unavailable) findings.push('source_unavailable');
    const panel = shot.references.panel, priorPanel = previous?.references.panel;
    const samePanel = panel && priorPanel
      ? panel.path === priorPanel.path || !!panel.sha256 && panel.sha256 === priorPanel.sha256
      : previous?.direction.panel === shot.direction.panel;
    if (reverse && samePanel && !shot.references.matchedSet && !shot.references.builtSet && !shot.spatial)
      findings.push('reverse_same_background_panel');
    if (shot.references.productionOpening && shot.image?.sha256 !== shot.references.productionOpening.sha256)
      findings.push('different_production_opening');
    const opener = snapshots.find(s => s.scene === shot.scene);
    const reverseFromOpening = opener !== shot && opener?.location === shot.location &&
      reciprocal(opener.direction.view, shot.direction.view);
    const incoming = previous ? {id: previous.id, no: previous.no, location: previous.location,
      image: previous.image, end: previous.end, guides:previous.guides, eyeline:previous.direction.eyeline, card: previous.card, view: previous.direction.view,
      closing: previous.direction.closing, samePlace, reverse} : null;
    const basis = hash([shot, previous || null]);
    const prior = options.reviewed?.find(row => row.shotId === shot.id);
    const observation = options.observations?.find(o=>o.shotId===shot.id);
    const pictureChecks = inspectPictures(shot,basis,options.pictureReads);
    const unmapped = !shot.spatial && !shot.card && (shot.direction.cast?.length>1 || previous?.spatial && !shot.location);
    const result = unmapped ? ['spatial_unmapped'] : observation && observation.basis!==basis ? ['spatial_observation_stale'] :
      spatial.compare(shot.spatial,observation?.frames);
    findings.push(...result);
    const decision = {
      pictureReview:pictureChecks.some(c=>c.findings.some(f=>!['picture_unverified','picture_read_stale','picture_inconclusive'].includes(f)))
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
    const stillContinuity = decision.pictureReview==='conflict' || decision.spatialReview==='conflict'
      ? 'conflict' : decision.pictureReview==='consistent' && anchored?.length &&
        observation?.basis===basis && !stillFindings.length ? 'consistent' : 'unverified';
    const priorReads = previous && samePlace ? inspectPictures(previous,hash([previous,snapshots[index-2] || null]),options.pictureReads) : [];
    const last = priorReads.at(-1), first=pictureChecks[0];
    const joinChecks = [];
    if (last && !last.findings.length && !first?.findings.length) {
      for (const hand of first?.observedHands || []) {
        if (!hand.holding || hand.holding==='empty') continue;
        const owners = last.observedHands?.filter(h=>h.holding===hand.holding) ?? [];
        const old = owners.find(h=>h.actor===hand.actor && h.side===hand.side);
        const shared = first.observedHands.some(h=>owners.some(o=>o.actor===h.actor && o.side===h.side && o.holding===h.holding));
        if (owners.length && !old && !shared) joinChecks.push('prop_transfer_unseen '+hand.holding);
        if (old?.height && hand.height && old.height!==hand.height)
          joinChecks.push('prop_height_change '+hand.holding+' '+old.height+' '+hand.height);
      }
    }
    const continuityDecision = decision.pictureReview==='conflict' || decision.spatialReview==='conflict' ||
      findings.some(f=>['different_production_opening','reverse_same_background_panel'].includes(f))
      ? 'conflict' : !joinChecks.length && decision.pictureReview==='consistent' && decision.spatialReview==='consistent'
        ? 'consistent' : 'unverified';
    shots.push({...shot, incoming, reverseFromOpening, findings, basis,pictureChecks,...decision,continuityDecision,stillContinuity,joinChecks,
      review: unavailable ? 'unverified' : !prior ? 'not_reviewed' :
        prior.basis === basis ? 'evidence_current' : 'stale'});
  }
  if (options.sceneNo !== undefined && !shots.length) throw new Error('composition_scene_unknown: no matching playback shots');
  return {version: 1, directory: dir, playbackCount: playback.length, shots,
    unscheduled: unscheduledShots.map(s => ({no:s.no, id:s.id})),
    note: 'Signals compare the plan and file bindings. Inspect actual pixels to judge geography, gaze, gesture and occlusion. A matching basis certifies only the evidence version.'};
}

module.exports = { prepare, reciprocal };
