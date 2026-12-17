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
function basis(card) {
  return digest(JSON.stringify([card.id,card.scene,card.moments?.map(m=>[m.id,m.beatKey,m.visible])]));
}
function intervals(card, note, sha256) {
  if (!note || note.mediaSha256 !== sha256 || note.basis !== basis(card) ||
      !Array.isArray(note.windows) || !note.windows.length) return;
  if (note.windows.every(w=>w && card.moments?.some(m=>m.id===w.momentId) &&
      Number.isFinite(w.start) && Number.isFinite(w.end) && w.start>=0 && w.end>w.start)) return note.windows;
}
function lost(card, windows) {
  const start = card.edit?.in ?? 0;
  const end = card.edit?.out ?? (Number.isFinite(card.duration) ? start+card.duration : undefined);
  return windows.filter(w=>w.start < start-1e-6 || (end!==undefined && w.end > end+1e-6));
}
module.exports = {receipt,basis,intervals,lost};
