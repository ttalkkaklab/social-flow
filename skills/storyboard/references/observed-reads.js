'use strict';
// Playback notes must leave scenes.js byte-identical to the approved Flow input.
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function receipt(directory, sceneNo) {
  if (!Number.isInteger(sceneNo) || sceneNo < 1) throw new Error('observed_read_scene: supply a scene number.');
  const file = resolve(directory,'../.work/scene-camera-reviews',sceneNo+'.reads.json');
  let raw;
  try { raw = readFileSync(file); }
  catch (error) {
    if (error.code === 'ENOENT') return {file,hash:null,shots:{}};
    throw error;
  }
  const hash=digest(raw);
  try {
    const shots=JSON.parse(raw.toString('utf8'));
    if (shots && typeof shots==='object' && !Array.isArray(shots)) return {file,hash,shots};
  } catch { /* Report unreadable notes separately from missing notes. */ }
  return {file,hash,shots:{},invalid:true};
}
// A change of set marks invalidates a focus judgement without discarding
// the source timing that assembly uses for trim protection.
function focusSet(board,card) {
  const loc=card.shot?.location;
  const place=loc?.continuityGroup || loc?.id || card.visual?.locationId || card.locationId ||
    board.STRUCTURE?.scenes?.find(s=>s.no===card.scene)?.locationId || card.place;
  const set=board.SB_DOC?.spatialContinuity?.places?.[place];
  if (set) return digest(JSON.stringify([place,set.focusMarks?.[card.id],set.cameras?.[card.id],set.actors]));
}
function basis(card, windows) {
  const data=[card.id,card.scene,card.moments?.map(m=>[m.id,m.beatKey,m.visible])];
  // Preserve the signed timing-only format. A focus judgement also depends
  // on the instant, camera and handoff at which the detail was seen.
  if (Array.isArray(windows) && windows.some(w=>w?.observedFocus)) {
    data.push(card.shot?.depth,card.visual?.camera,card.shot?.cameraWork,card.shot?.location,
      card.shot?.techniques?.filter(t=>t.id==='camera.rack-focus'),
      card.visual?.guideFrames?.map(g=>[g.cameraAnchor,g.triggers,g.momentIds,g.imageDirection?.focus]),
      card.moments?.map(m=>m.readWindow));
  }
  return digest(JSON.stringify(data));
}
function intervals(card, note, sha256) {
  if (!note || note.mediaSha256 !== sha256 || note.basis !== basis(card,note.windows) ||
      !Array.isArray(note.windows) || !note.windows.length) return;
  if (note.windows.every(w=>w && card.moments?.some(m=>m.id===w.momentId) &&
      (!('observedFocus' in w) || Array.isArray(w.observedFocus) && w.observedFocus.length &&
        w.observedFocus.every(f=>typeof f?.subject==='string' && f.subject.trim() && ['sharp','soft','unverified'].includes(f.sharpness))) &&
      Number.isFinite(w.start) && Number.isFinite(w.end) && w.start>=0 && w.end>w.start)) return note.windows;
}
function lost(card, windows) {
  const start = card.edit?.in ?? 0;
  const end = card.edit?.out ?? (Number.isFinite(card.duration) ? start+card.duration : undefined);
  return windows.filter(w=>w.start < start-1e-6 || (end!==undefined && w.end > end+1e-6));
}
module.exports = {receipt,basis,focusSet,intervals,lost};
