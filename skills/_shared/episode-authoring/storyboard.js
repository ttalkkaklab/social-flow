'use strict';

const { notes } = require('../../storyboard/references/scene-direction.js');
const { suppliedFootage } = require('../../storyboard/references/render-routing.js');

function sceneDirection(direction = {}) {
  // Frame slots, uploaded clips and the inspected positions attached to those frames belong to the render.
  // Keep the director's scene and part decisions, including action, emotion, sound, camera and pacing.
  const { prompt, promptDrafts, sourceVideoPath, motionReferencePaths, openingPositions, keyframes,
    audio, referenceContinuity, ...editorial } = direction;
  if (referenceContinuity) {
    const { closingReference, ...compositions } = referenceContinuity;
    editorial.referenceContinuity = compositions;
  }
  if (audio?.cues) editorial.audioCues = audio.cues;
  return editorial;
}

function directorShot(shot) {
  if (!shot) return null;
  // visibleText says how to read words the action already quotes. It changes no picture or performance.
  const { videoDesign, visibleText, ...direction } = shot.shot || {};
  const visual = shot.visual || {}, timing = shot.timeline || {};
  const card = [shot.id, shot.type, shot.title, shot.scene, shot.sequence, shot.place, shot.locationId, shot.summary,
    shot.duration, shot.after, shot.transition, shot.transitionCue, shot.pictureBeat, direction,
    shot.performance, shot.narration?.map(line => [line.speaker, line.tts, line.text, line.delivery,
      line.voiceoverKind, line.acting, ...(line.to || line.audience ? [{to:line.to,audience:line.audience}] : []),
      ...(line.sentenceId || line.spokenSeconds ? [line.sentenceId,line.spokenSeconds] : [])]), visual.camera, visual.character, visual.characters, visual.bystanders,
    visual.extras, visual.expression, visual.locationId, visual.frames?.mode, videoDesign?.look,
    shot.sound?.perspective, timing.framing, timing.transition, timing.transitionCue,
    timing.startFrame, timing.endFrame, timing.dialogueCues];
  // Actions in a timed shot and their aliases on older cards all direct the performance.
  // Image files, observed reference bindings and generated prompt text stay outside the approval.
  const performance = {
    openingSound: shot.openingSound || undefined,
    ...(shot.moments ? {moments:require('../../storyboard/references/shot-moments.js').performanceMoments(shot), boundaryBefore:shot.boundaryBefore} : {}),
    guideFrames: visual.guideFrames?.map(({triggers, picture, required, cameraAnchor, imageDirection, visibleSubjects, visibleRegions, visibleHands, framing, momentIds}) =>
      ({triggers, picture, required, ...(cameraAnchor ? {cameraAnchor} : {}),
        ...(imageDirection !== undefined ? {imageDirection} : {}),
        ...(visibleSubjects !== undefined ? {visibleSubjects} : {}),
        ...(visibleRegions !== undefined ? {visibleRegions} : {}),
        ...(visibleHands !== undefined ? {visibleHands} : {}),
        ...(framing !== undefined ? {framing} : {}),
        ...(momentIds !== undefined ? {momentIds} : {})})),
    ...(Array.isArray(visual.props) && visual.props.length ? {props: visual.props} : {}),
    action: timing.action, visualAction: visual.action, opening: videoDesign?.before,
    designAction: videoDesign?.action, motion: videoDesign?.motion, closing: videoDesign?.after,
    endState: visual.frames?.endState, diegeticSound: shot.sound?.diegetic,
    // On a shot-video board the shot states its own call direction (shot-video.js). Its prompt is render text, as a scene's is.
    callDirection: Object.keys(sceneDirection(shot.videoDirection)).length ? sceneDirection(shot.videoDirection) : undefined,
    beat: shot.beat, arc: shot.arc, hookType: shot.hookType, hookForm: shot.hookForm, chapter: shot.chapter,
    subtitle: shot.narration?.some(line => line.sub !== undefined) ? shot.narration.map(line => line.sub) : undefined,
  };
  // The scene compiler also resolves closing states, sounds and older promptSource action
  // fields. Sign the same resolved notes, including its production-only fallback order.
  for (const productionOnly of [false, true]) {
    const { actions, fallback, motion, blocking, sound, end, beats } = notes(shot, Boolean, false, false, false, productionOnly);
    if (motion.length || blocking || sound || end || beats.length || actions.some(action => !fallback.includes(action)))
      performance[productionOnly ? 'productionNotes' : 'sceneNotes'] = {actions, motion, blocking, sound, end, beats};
  }
  if (videoDesign?.continuity) performance.continuity = videoDesign.continuity;
  if (Object.values(performance).some(value => value !== undefined)) card.push(performance);
  return card;
}

function boardDirection(board, {paced = false} = {}) {
  // A source edit can remove the only eligible native take, even in a board made
  // entirely of supplied recordings. Bind the source fields used at handoff.
  const supplied = (board.SCENES || []).filter(card => card && suppliedFootage(card)).map(({id,visual}) => [id, visual.source, visual.picture, visual.clip, visual.shot, visual.action, visual.reuse, Boolean(visual.video)]);
  return [board.FORMAT, board.STORY, board.STRUCTURE?.sequences,
    (board.STRUCTURE?.scenes || []).map(sc => sc && [sc.no, sc.title, sc.summary, sc.place, sc.time, sc.event,
      sc.turn, sc.out, sc.timeCue, sc.charge, sc.speakers, sc.locationId, sc.pictureBeats, sc.exitTransition,
      sc.audienceSound, sc.shots, sc.directionDefaults, sceneDirection(sc.videoDirection),
      sc.parts?.map(p => [p.from, p.entryTransition, sceneDirection(p.videoDirection)]),
      ...(sc.music === undefined ? [] : [sc.music]), ...(sc.render ? [sc.render] : [])]),
    (board.SCENES || []).map(directorShot),
    ...(paced ? [{snapshot:board.REVIEW_VIDEO_SNAPSHOT,video:board.PRODUCTION?.videoModel,models:board.PRODUCTION?.modelSettings,
      edits:board.SCENES?.map(card=>[card?.edit?.in,card?.edit?.out,card?.visual?.video?.model,card?.visual?.video?.engine])}] : []),
    ...((supplied.length || (board.STRUCTURE?.scenes || []).some(scene => scene?.render)) ?
      [{productionMode:board.PRODUCTION?.mode, supplied}] : [])];
}

function cycleDocuments(dir,board) {
  const fs = require('node:fs'), file = require('node:path').join(dir,'story-cycles.json');
  const stat = fs.lstatSync(file,{throwIfNoEntry:false});
  if (!stat && board?.STRUCTURE?.version!=='structure-v2' && !require('../../storyboard/references/story-pacing.js').cyclePolicy(dir)) return {};
  return {'story-cycles.json':stat?.isFile()
    ? require('./revision.js').hash(fs.readFileSync(file)) : null};
}

// A trim can remove a witnessed clue even without a pacing plan. All readers
// of the same board must check the same revision, including later episodes.
function performanceRevision(dir,board,storyRevision,scenario,cycleHashes=cycleDocuments(dir,board)) {
  const timing = require('../../storyboard/references/story-pacing.js');
  const paced = !!scenario && timing.hasPacing(scenario);
  const evidence = !!scenario && require('../../storyboard/references/story-knowledge.js').hasKnowledge(scenario);
  const playback = paced && board.SCENES?.length ? [timing.playbackSettings(dir)] : [];
  // A new cut or a changed group invalidates the reader's evidence even on a
  // channel without a time band. Leave ungrouped historical revisions intact.
  if (board.STRUCTURE?.version==='structure-v2') {
    playback.push('structure-v2',cycleHashes,require('../../storyboard/references/cut-review.js').cutEvidence(board));
  } else if (cycleHashes['story-cycles.json'] || paced && Object.hasOwn(cycleHashes,'story-cycles.json')) {
    playback.push(cycleHashes);
    if (!paced && !evidence) playback.push(require('../../storyboard/references/cut-review.js').cutEvidence(board));
  }
  const direction = boardDirection(board,{paced:paced || evidence || board.STRUCTURE?.version==='structure-v2'});
  return require('./revision.js').digest([storyRevision,direction,...playback]);
}

module.exports = { boardDirection, performanceRevision, cycleDocuments };
