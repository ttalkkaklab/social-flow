'use strict';

// Only production readers pass a routing record. A storyboard cannot grant itself a wider call.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const video = require('./shot-video.js');
const {orderedSpeech} = require('./scene-direction.js');

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const keyOf = (no, ids) => 'g' + digest([1,no,ids]);
function readGroups(episode, no) {
  const file = path.join(episode,'.work/video-routing/state.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')).shotGroups?.[no] : undefined;
}

// Review and assembly can resolve historical members after an edit. Planning also checks the basis.
function units(board, no, record) {
  if (record.version !== 1 || !video.moments.composed(board) || !Array.isArray(record.groups))
    throw new Error('group_stale: incompatible camera groups for scene ' + no);
  const cards = board.SCENES.filter(c => c.scene === no);
  const ids = cards.map(c => c.id), byShot = new Map();
  for (const group of record.groups) {
    const pair = group.shotIds;
    if (pair.length !== 2 || pair[0] === pair[1] || pair.some(id => byShot.has(id) || !ids.includes(id)) ||
        ids.indexOf(pair[1]) !== ids.indexOf(pair[0])+1 || group.key !== keyOf(no,pair) || board.SCENES.some(c => c.id === group.key))
      throw new Error('group_stale: preview the new order of scene ' + no);
    for (const id of pair) byShot.set(id,group);
  }
  return ids.flatMap(id => {
    const group = byShot.get(id);
    return !group ? [{key:id,shotIds:[id]}] : group.shotIds[0] === id ? [group] : [];
  });
}

// Playback attachment and the observed edit do not restage a shot after a take is pinned.
function creativeShot(source) {
  const card = structuredClone(source);
  delete card.productionPlan;
  // Says how a draft is read, not what the pair films.
  if (card.shot) delete card.shot.visibleText;
  if (card.edit) {
    delete card.edit.in;
    delete card.edit.out;
    if (!Object.keys(card.edit).length) delete card.edit;
  }
  if (card.visual) {
    delete card.visual.clip;
    delete card.visual.renderedFile;
    if (card.visual.video) {
      delete card.visual.video.clip;
      if (!Object.keys(card.visual.video).length) delete card.visual.video;
    }
  }
  if (card.sound) {
    delete card.sound.audioSource;
    if (!Object.keys(card.sound).length) delete card.sound;
  }
  return card;
}

function boundary(scene, pair, language, override) {
  const [a,b] = pair, left = a.shot?.location, right = b.shot?.location;
  const axis = left?.blocking?.axis;
  if (b.boundaryBefore?.kind !== 'setup_cut' || !left?.id || !left.continuityGroup || !left.stateId ||
      !left.revision || ['id','revision','manifestSha256','continuityGroup'].some(k => left[k] !== right?.[k]) ||
      (left.endStateId ?? left.stateId) !== right.stateId ||
      !Array.isArray(axis) || axis.length !== 2 || axis[0] === axis[1] || axis.some(id => typeof id !== 'string' || !id.trim()) ||
      JSON.stringify(axis) !== JSON.stringify(right.blocking?.axis))
    throw new Error('group_continuity: require a setup cut in one staged event with matching location, state and axis');
  for (const card of pair) {
    if (!video.isGeneratedShot(scene,card) || !card.moments?.length || card.visual?.reuse || card.timeline ||
        card.visual?.video?.groupPlan || card.visual?.video?.prompt || card.visual?.renderedFile || card.productionPlan?.cuts?.length ||
        card.transition && card.transition !== 'cut' || Object.keys(card.videoDirection ?? {}).length ||
        card.edit?.in != null || card.edit?.out != null || card.edit?.transition && card.edit.transition !== 'cut')
      throw new Error('group_solo: preserve the authored render, prompt or edit');
    const issue = video.unstatedCall(card);
    if (issue) throw new Error(issue);
  }
  // Keep shots with incompatible lighting sculptures (e.g. flat wide vs backlit dark-front CU) in separate calls.
  const lightSig = c => JSON.stringify([c.shot?.light || '', c.shot?.lighting?.mode || '', c.shot?.lighting?.contrastLevel || '', c.shot?.lighting?.faceExposure || '']);
  if (lightSig(a) !== lightSig(b))
    throw new Error('group_lighting: shots with different lighting designs stay in separate calls');
  const cue = (override ?? b.transitionCue ?? b.shot?.cameraWork?.cue ?? right.staging?.cue)?.trim();
  if (!cue || !/[a-z]/i.test(cue) || /[{}\[\]\r\n"\uAC00-\uD7AF]/.test(cue) || cue.length > 500)
    throw new Error('group_cue: supply one English cue for the incoming view');
  const holds = pair.map(c => video.heldSeconds(c,language,scene));
  const seconds = holds[0]+holds[1];
  if (!holds.every(s => s > 0) || seconds > video.moments.LIMIT + 1e-9)
    throw new Error('group_duration: both performances must fit within 14 seconds');
  const turns = pair.flatMap(orderedSpeech).filter(l => l.tts?.trim());
  const voices = new Set(turns.map(l => l.speaker));
  const mixedDelivery = turns.some(l => l.voiceoverKind === 'inner_thought') && turns.some(l => l.delivery === 'on_screen');
  if (voices.size > 2) throw new Error('group_voices: more than two distinct voices');
  const shotIds = pair.map(c => c.id);
  const shared = [scene.no,scene.place,scene.time,scene.event,scene.videoDirection,scene.directionDefaults,scene.exitTransition,scene.speakerReferences];
  return {key:keyOf(scene.no,shotIds),shotIds,seconds,cue,...(mixedDelivery ? {mixedDelivery} : {}),
    basis:digest([language,shared,pair.map(creativeShot),cue])};
}

function view(board, no, key, record) {
  const unit = units(board,no,record).find(u => u.key === key || u.shotIds.includes(key));
  if (!unit || unit.shotIds.length === 1) return video.shotCallView(board,no,key);
  if (unit.key !== key) throw new Error('group_member: ' + key + ' belongs to ' + unit.key + ' (' + unit.shotIds.join(', ') + '). Preview a separate cut to request it alone.');
  const sceneOf = w => w.STRUCTURE.scenes.find(s => s.no === no);
  const pair = unit.shotIds.map(id => board.SCENES.find(c => c.id === id));
  const current = boundary(sceneOf(board),pair.map(creativeShot),board.STORY.language,unit.cue);
  if (current.basis !== unit.basis || current.seconds !== unit.seconds)
    throw new Error('group_stale: preview the changed shots before planning ' + key);
  const calls = unit.shotIds.map(id => video.shotCallView(board,no,id));
  const [first,last] = calls.map(sceneOf);
  const cards = calls.map(w => w.SCENES.find(c => c.scene === no));
  cards[1].transitionCue = unit.cue;
  const union = field => [...new Set([first,last].flatMap(s => s[field] ?? []))];
  const refs = new Map(union('speakerReferences').map(r => [r.character,r]));
  const direction = first.videoDirection, end = last.videoDirection.referenceContinuity;
  const visible = new Set(cards.flatMap(c => [...(c.visual.character ?? []),...(c.visual.bystanders ?? [])]));
  const owner = {...last,part:key,frames:first.frames,speakers:union('speakers'),
    speakerReferences:[...refs.values()],croppedPrincipals:union('croppedPrincipals').filter(id => !visible.has(id)),
    videoDirection:{...direction,durationSeconds:unit.seconds,h3Pacing:{seconds:unit.seconds},
      referenceContinuity:{opening:direction.referenceContinuity.opening,bridge:unit.cue,closing:end.closing,
        groups:[direction.referenceContinuity.groups[0],{...end.groups[0],throughCard:2}]}}};
  const selected = new Map(cards.map(c => [c.id,c]));
  return {...board,STRUCTURE:{...board.STRUCTURE,scenes:board.STRUCTURE.scenes.map(s => s.no === no ? owner : s)},
    SCENES:calls[0].SCENES.map(c => selected.get(c.id) ?? c)};
}

// The timing reader already has each take's projected owner from shotCallView
// or view above. Reuse its cropped cast and endpoints without approving a group.
function candidateView(scene, takes) {
  const cards = takes.flatMap(t => t.cards);
  const first = takes[0].owner, last = takes.at(-1).owner;
  const spoken = new Set(cards.flatMap(orderedSpeech).filter(l => l.tts?.trim()).map(l => l.speaker));
  const visible = new Set(cards.flatMap(c => [...video.castIds(c.visual?.character ?? c.visual?.characters),
    ...video.castIds(c.visual?.bystanders)]));
  const cropped = new Set(takes.flatMap(t => t.owner.croppedPrincipals ?? []).filter(id => !visible.has(id)));
  const staged = new Set([...spoken,...visible,...cropped]);
  for (const card of cards) {
    for (const item of [...(card.timeline?.images ?? []),...(video.openingPositions(card) ?? []),
      ...(card.visual?.references ?? []),...(card.visual?.characterInputs ?? [])]) {
      if (item.character) staged.add(item.character);
    }
  }
  const direction = {...first.videoDirection};
  delete direction.durationSeconds;
  delete direction.h3Pacing;
  delete direction.referenceContinuity;
  const owner = {...last,frames:{...first.frames,...(last.frames?.end && {end:last.frames.end})},
    videoDirection:direction,croppedPrincipals:[...cropped],
    ...(scene.speakers && {speakers:scene.speakers.filter(id => spoken.has(id))}),
    ...(scene.speakerReferences && {speakerReferences:scene.speakerReferences.filter(r=>staged.has(r.character))})};
  return {owner,cards};
}

module.exports = {readGroups, units, boundary, creativeShot, view, candidateView};
