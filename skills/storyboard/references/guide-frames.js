'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {sceneUnits, takeKey} = require('./scene-parts.js');
const {shotImage} = require('./structure-contract.js');
const {orderedSpeech} = require('./scene-direction.js');
const video = require('./shot-video.js');

const triggers = ['opening', 'speaker', 'angle', 'action_start', 'reaction', 'result', 'continuity'];
const localPath = value => typeof value === 'string' && value.trim() && !/^([A-Za-z][\w+.-]*:|\/\/)/.test(value);
function imageFile(directory, name) {
  if (!localPath(name)) return null;
  try {
    const real = fs.realpathSync(path.resolve(directory, name));
    return fs.statSync(real).isFile() && /\.(png|webp|jpe?g|avif)$/i.test(real) ? real : null;
  } catch { return null; }
}
function shotRows(win, card, directory, previous) {
  const turns = orderedSpeech(card).map(line => line.speaker).filter(Boolean);
  const speakers = [...new Set(turns)];
  const speakerChanges = turns.filter((id,i) => id !== (i ? turns[i-1] : previous?.lastSpeaker));
  const explicit = Array.isArray(card.visual?.guideFrames) && card.visual.guideFrames.length > 0;
  const beat = win.STRUCTURE?.scenes?.find(scene => scene.no === card.scene)?.pictureBeats?.find(beat => beat.key === card.pictureBeat);
  const openingPath = shotImage(win, card) || card.referenceImage;
  const rows = explicit ? card.visual.guideFrames : [{triggers:['opening'], picture:beat?.opening || card.shot?.videoDesign?.before || card.summary || ''}];
  const frames = rows.filter(row => row && typeof row.picture === 'string').map(row => ({
    ...(row.momentIds || row.sha256 ? {momentIds:row.momentIds, required:!!row.required, sha256:row.sha256} : {}),
    picture:row.picture.trim(), ...(row.cameraAnchor ? {cameraAnchor:row.cameraAnchor} : {}), triggers:triggers.filter(t => row.triggers?.includes(t)),
    path:localPath(row.path) ? row.path : null, file:imageFile(directory, row.path)
  }));
  const opening = frames.find(row => row.cameraAnchor === 'start' || row.triggers.includes('opening'));
  if (opening && localPath(openingPath)) {
    opening.path = openingPath;
    opening.file = imageFile(directory, openingPath);
  }
  for (const row of frames) if (row.file && row.sha256 &&
      createHash('sha256').update(fs.readFileSync(row.file)).digest('hex') !== row.sha256) {
    row.stale = true;
    row.file = null;
  }
  const reviewTriggers = opening ? [] : ['opening'];
  // An opening already frames the incoming speaker and camera setup.
  const speakerCues = frames.filter(row => row === opening || row.triggers.includes('speaker'));
  if (!video.moments.composed(win) && speakerCues.length < speakerChanges.length) reviewTriggers.push('speaker');
  return {shotId:card.id, speakers, lastSpeaker:turns.at(-1), speakerChanges, explicit, opening, frames, reviewTriggers};
}
// Count distinct planned compositions and local image files per take. An untimed reference
// set has no measurable longest interval. Only a model request receipt can prove submission.
function guideCoverage(win, directory) {
  const parts = [], sceneDurations = [], sustainedSpeakers = [], globalFiles = new Set();
  const owners = new Map((win.STRUCTURE?.scenes || []).map(scene => [scene.no, scene]));
  const cardsByScene = new Map();
  for (const card of win.SCENES || []) {
    if (!owners.has(card.scene) || ['broll','outro'].includes(card.type)) continue;
    if (!cardsByScene.has(card.scene)) cardsByScene.set(card.scene, []);
    cardsByScene.get(card.scene).push(card);
  }
  for (const [sceneNo, cards] of cardsByScene) {
    const scene = owners.get(sceneNo);
    let units;
    try { units = sceneUnits(win, scene, cards); } catch (error) {
      parts.push({key:String(scene.no), error:error.message});
      sceneDurations.push({scene:scene.no, parts:null, shots:cards.length, seconds:null});
      continue;
    }
    if (!units.length) units = [{shotIds:cards.map(card => card.id)}];
    let previous;
    const byId = new Map(cards.map(card => {
      const shot = shotRows(win, card, directory, previous);
      const mode = scene.render?.mode ?? card.shot?.render?.mode;
      shot.needsOpening = !mode || mode === 'generated_video';
      previous = shot;
      return [card.id, shot];
    }));
    let run = [];
    for (const shot of [...byId.values(), null]) {
      const speaker = shot?.speakers.length === 1 ? shot.speakers[0] : null;
      if (run.length && run[0].speakers[0] !== speaker) {
        if (run.length >= 4) sustainedSpeakers.push({scene:scene.no,speaker:run[0].speakers[0],
          shots:run.map(row => ({id:row.shotId, visibleStates:row.frames.map(frame => frame.picture)}))});
        run = [];
      }
      if (speaker) run.push(shot);
    }
    let sceneSeconds = 0;
    for (const [i, unit] of units.entries()) {
      // A part states its own length; a shot of a shot-video board is as long as its card.
      const direction = (unit.key === unit.shotIds[0] ? undefined : !i ? scene : scene.parts[i-1])?.videoDirection || {};
      const shots = unit.shotIds.map(id => byId.get(id));
      const frames = shots.flatMap(row => row.frames);
      const durations = cards.filter(card => unit.shotIds.includes(card.id)).map(card => card.duration);
      const composed = video.moments.composed(win);
      const card = composed && cards.find(c => c.id === unit.key);
      const seconds = card ? video.moments.reviewTiming(card,scene,win.STORY.language).seconds : direction.h3Pacing?.seconds ?? direction.durationSeconds ??
        (durations.every(n => Number.isFinite(n) && n > 0) ? durations.reduce((a,b) => a+b, 0) : null);
      sceneSeconds = sceneSeconds !== null && Number.isFinite(seconds) && seconds > 0 ? sceneSeconds + seconds : null;
      const generated = shots.filter(shot => shot.needsOpening);
      let explicitSet;
      if (card?.videoDirection?.actionGuides) {
        try { explicitSet = video.moments.resolveActionGuides(card)?.indexSet; } catch { explicitSet = undefined; }
      }
      // A camera anchor that also shows an acting moment occupies one input.
      const matched = card ? frames.filter((f, idx) => !f.triggers.includes('opening') &&
        (explicitSet ? explicitSet.has(idx) : f.required || f.cameraAnchor)) : [];
      const target = generated.length + matched.length;
      const openings = {total:generated.length, present:generated.filter(shot => shot.opening?.file).length};
      const planned = new Set(frames.map(f => f.picture).filter(Boolean)).size;
      const paths = new Set(frames.map(f => f.file).filter(Boolean));
      for (const file of paths) globalFiles.add(file);
      const present = frames.filter(f => f.file).length;
      parts.push({key:takeKey(scene.no,unit.key),seconds,target,openings,planned,uniqueFiles:paths.size,
        present,pending:frames.length-present,duplicateFileUses:present-paths.size,
        additionalPlans:generated.filter(shot => !shot.opening?.picture).length + matched.filter(f => !f?.picture).length,
        additionalImages:target-openings.present-matched.filter(f => f?.file).length,
        shots:shots.map(({shotId,explicit,reviewTriggers,speakerChanges,frames}) => ({shotId,explicit,reviewTriggers,speakerChanges,
          frames:frames.map(({file,...row}) => ({...row,available:!!file}))}))});
    }
    sceneDurations.push({scene:scene.no, parts:units.length, shots:cards.length,
      seconds:sceneSeconds === null ? null : Number(sceneSeconds.toFixed(3))});
  }
  // Use the selected take length. Interior shots of an untimed take can only be located
  // within a window, even if their individual actions have been described in detail.
  let cursor = 0;
  for (const part of parts) {
    part.startSeconds = cursor;
    part.endSeconds = cursor !== null && Number.isFinite(part.seconds) ? Number((cursor + part.seconds).toFixed(3)) : null;
    for (const [index,shot] of (part.shots || []).entries()) shot.openingWindow = {
      earliest:cursor, latest:index === 0 ? cursor : part.endSeconds, basis:index === 0 ? 'part_start' : 'within_part'
    };
    cursor = part.endSeconds;
  }
  const identity = pictureIdentities(globalFiles);
  for (const part of parts) if (part.shots) {
    const paths = part.shots.flatMap(s=>s.frames).filter(f=>f.available).map(f=>identity.get(fs.realpathSync(path.resolve(directory,f.path))));
    part.uniqueFiles = new Set(paths).size;
    part.duplicateFileUses = paths.length - part.uniqueFiles;
  }
  return {distinctFiles:new Set(identity.values()).size, sceneDurations, sustainedSpeakers, parts};
}
function pictureIdentities(files) {
  // Only equal-length files can be identical. Hash collisions in size lazily so a
  // renamed copy does not appear to provide a new pose in the board or a take.
  const sizes = new Map(), identity = new Map();
  for (const file of new Set(files)) {
    const size = fs.statSync(file).size;
    sizes.set(size,[...(sizes.get(size) || []),file]);
  }
  for (const group of sizes.values()) for (const file of group)
    identity.set(file,group.length === 1 ? file : createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
  return identity;
}
module.exports = {guideCoverage, triggers, pictureIdentities};
