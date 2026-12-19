'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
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

function prepare(win, dir, options = {}) {
  const { playback, unscheduledShots } = structure.outline(win, 'shots');
  const scenes = new Map((win.STRUCTURE?.scenes || []).map(s => [s.no, s]));
  const places = new Map((win.SB_DOC?.locations || []).map(place => [place.id, place]));
  const asset = assetReader(dir);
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
    const owner = scenes.get(shot.scene), location = visual.locationId || owner?.locationId || shot.place;
    const place = places.get(location), camera = visual.camera || {};
    const frame = framePlan(shot);
    const opener = win.SCENES.find(s => s.scene === shot.scene);
    const productionOpening = opener === shot ? owner?.frames?.start : undefined;
    const image = asset(structure.shotImage(win, shot) || shot.referenceImage || productionOpening || frame.start);
    const card = asset(visual.slide?.html);
    const last = !playback.slice(index + 1)
      .some(row => win.SCENES[row.no - 1]?.scene === shot.scene);
    const end = asset(last && owner?.frames?.end || frame.end);
    const direction = {view: camera.view, panel: camera.backgroundView || 'front', framing: camera.framing,
      size: plan.size, angle: plan.angle, composition: plan.composition || plan.arrangement, space: plan.space, eyeline: plan.eyeline,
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
    return {no, id, scene: shot.scene, location, image, end, card, direction, references};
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
    const unavailable = shot.card ? !shot.card.sha256 : !shot.image?.sha256;
    if (unavailable) findings.push('source_unavailable');
    const panel = shot.references.panel, priorPanel = previous?.references.panel;
    const samePanel = panel && priorPanel
      ? panel.path === priorPanel.path || !!panel.sha256 && panel.sha256 === priorPanel.sha256
      : previous?.direction.panel === shot.direction.panel;
    if (reverse && samePanel && !shot.references.matchedSet)
      findings.push('reverse_same_background_panel');
    if (shot.references.productionOpening && shot.image?.sha256 !== shot.references.productionOpening.sha256)
      findings.push('different_production_opening');
    const opener = snapshots.find(s => s.scene === shot.scene);
    const reverseFromOpening = opener !== shot && opener?.location === shot.location &&
      reciprocal(opener.direction.view, shot.direction.view);
    const incoming = previous ? {id: previous.id, no: previous.no, location: previous.location,
      image: previous.image, end: previous.end, card: previous.card, view: previous.direction.view,
      closing: previous.direction.closing, samePlace, reverse} : null;
    const basis = hash([shot, previous || null]);
    const prior = options.reviewed?.find(row => row.shotId === shot.id);
    shots.push({...shot, incoming, reverseFromOpening, findings, basis,
      review: unavailable ? 'unverified' : !prior ? 'not_reviewed' :
        prior.basis === basis ? 'evidence_current' : 'stale'});
  }
  if (options.sceneNo !== undefined && !shots.length) throw new Error('composition_scene_unknown: no matching playback shots');
  return {version: 1, directory: dir, playbackCount: playback.length, shots,
    unscheduled: unscheduledShots.map(s => ({no:s.no, id:s.id})),
    note: 'Signals compare the plan and file bindings. Inspect actual pixels to judge geography, gaze, gesture and occlusion. A matching basis certifies only the evidence version.'};
}

module.exports = { prepare, reciprocal };
