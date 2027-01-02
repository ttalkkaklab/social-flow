'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { orderedSpeech } = require('../storyboard/references/scene-direction.js');
const localH3 = require('./local-h3.js');

// Keep the cast registry order stable across cuts, including off-screen replies.
function sceneSpeech(scene, cards, planning = false) {
  const lines = cards.flatMap(card => orderedSpeech(card).filter(line => line.tts?.trim()).map(line => ({card, line})));
  const spoken = new Set(), physical = new Set();
  const declared = scene.speakers;
  if (declared !== undefined && (!Array.isArray(declared) ||
      declared.some(id => typeof id !== 'string' || !id.trim()) || new Set(declared).size !== declared.length))
    throw new Error('scene_speaker_mismatch: list each speaker once by cast ID in scene ' + scene.no);
  for (const {card, line} of lines) {
    if (!line.speaker) {
      if (planning || declared || line.delivery === 'on_screen' || line.delivery === 'off_screen')
        throw new Error('scene_speaker_missing: identify the speaker in ' + card.id + ' ' + (line.id || line.tts));
      continue;
    }
    if (planning && !['on_screen','off_screen','voiceover'].includes(line.delivery))
      throw new Error('scene_speaker_delivery: identify the delivery of ' + line.speaker + ' in ' + card.id);
    if (line.voiceoverKind === 'inner_thought' && line.delivery !== 'voiceover')
      throw new Error('scene_speaker_delivery: inner thought ' + (line.id || line.speaker) + ' requires voiceover delivery');
    spoken.add(line.speaker);
    if (declared && !declared.includes(line.speaker)) {
      throw new Error('scene_speaker_mismatch: scene ' + scene.no + ', shot ' + card.id + ', line ' +
        (line.id || line.tts) + ' names undeclared speaker ' + line.speaker);
    }
    if (line.delivery !== 'voiceover') physical.add(line.speaker);
  }
  if (scene.speakerReferences !== undefined && !Array.isArray(scene.speakerReferences))
    throw new Error('scene_reference_owner: list the scene references by cast ID');
  if (scene.speakerReferences?.length) {
    const staged = new Set([...spoken, ...(declared ?? []), ...(scene.croppedPrincipals ?? []),
      ...(scene.videoDirection?.openingPositions ?? []).map(row => row.character)]);
    for (const card of cards) {
      for (const id of [...castIds(card.visual?.character ?? card.visual?.characters), ...castIds(card.visual?.bystanders)]) staged.add(id);
      for (const item of [...(card.timeline?.images ?? []), ...(card.timeline?.openingPositions ?? []), ...(card.visual?.video?.openingPositions ?? []), ...(card.visual?.references ?? []), ...(card.visual?.characterInputs ?? [])])
        if (item.character) staged.add(item.character);
    }
    // Scene references can be declared before story_shot and shot_characters fill the cards.
    const castAssigned = cards.length > 0 && cards.every(card => card.visual?.character !== undefined || card.visual?.characters !== undefined);
    const owners = new Set();
    for (const ref of scene.speakerReferences) {
      if (!ref?.path || !ref.character || owners.has(ref.character))
        throw new Error('scene_reference_owner: each scene reference needs a path and a distinct cast ID');
      if ((planning || castAssigned) && !staged.has(ref.character))
        throw new Error('scene_reference_owner: ' + ref.character + ' does not appear or speak in scene ' + scene.no);
      owners.add(ref.character);
    }
  }
  if (planning && declared?.some(id => !spoken.has(id)))
    throw new Error('scene_speaker_mismatch: the declared speakers must match the lines of scene ' + scene.no);
  return {physical:(declared ?? [...spoken]).filter(id => physical.has(id)), visible:lines.some(({line}) => line.delivery === 'on_screen')};
}

function sceneCast(scene, cards) {
  return sceneSpeech(scene, cards).physical;
}

function sceneSpeechRoute(scene, cards, selection, planning = true) {
  let {physical, visible} = sceneSpeech(scene, cards, planning);
  // During outline writing the scene can already own an audio track while its dialogue is still unwritten.
  if (!planning && (scene.videoDirection?.audio || selection.operation === 'audio') && scene.speakers?.length && !cards.some(card => orderedSpeech(card).some(line => line.tts?.trim()))) {
    physical = scene.speakers;
    visible = true;
  }
  const speakers = visible ? physical : [];
  const direction = scene.videoDirection || {};
  const track = direction.audio && direction.audio.mode !== 'mix';
  const distilled = selection.engine === 'astra-genai' && selection.model === 'ltx-2.5-22b-distilled';
  const generated = direction.dialogueVoice === 'model_generated';
  if (selection.engine === 'gemini-omni') {
    const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
    if (direction.audio || cards.some(card => card.sound?.audioSource === 'speech'))
      throw new Error('scene_speech_audio: Gemini Omni only renders its native soundtrack');
    if (lines.length && !generated && planning)
      throw new Error('voice_lane_required: Gemini Omni has no pinned voice input. Set dialogueVoice to model_generated only when an unpinned voice is acceptable.');
    const first = cards[0], last = cards.at(-1);
    const opening = scene.frames?.start || first?.timeline?.images?.find(pin => pin.role === 'start')?.path ||
      first?.visual?.frames?.start || first?.visual?.bg;
    const ending = scene.frames?.end || last?.timeline?.images?.find(pin => pin.role === 'end')?.path || last?.visual?.frames?.end;
    // Interpolation only takes its two endpoints. Other required poses need ordered references.
    const references = scene.speakerReferences?.length || visible || cards.some(card =>
      card.referenceImage && card.referenceImage !== opening ||
      card.visual?.guideFrames?.some(frame => (frame.required || frame.cameraAnchor) && frame.path &&
        frame.path !== opening && frame.path !== ending) ||
      card.visual?.frames?.mode === 'reference' || card.visual?.characterInputs?.length ||
      card.visual?.references?.some(ref => ['both','video'].includes(ref.use)) ||
      card.timeline?.images?.some(pin => ['face','outfit','prop','location'].includes(pin.role)) ||
      (scene.shotUnit || direction.stagedAction) && castIds(card.visual?.character ?? card.visual?.characters).length);
    const operation = selection.operation ?? (references ? 'reference' : opening ? 'image' : 'text');
    return {speakers:[...new Set(lines.map(line => line.speaker))], operation, mode:lines.length ? 'generated' : 'picture', external:false};
  }
  if (selection.engine === 'higgsfield' && selection.model === 'muse_video_2_0') {
    if (direction.audio || cards.some(card => card.sound?.audioSource === 'speech'))
      throw new Error('scene_speech_audio: Higgsfield Muse renders its own episode soundtrack');
    const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
    return {speakers:[...new Set(lines.map(line => line.speaker))], operation:'reference',
      mode:lines.length ? (generated ? 'generated' : 'reference') : 'picture', external:false};
  }
  if (selection.engine === 'muse') {
    const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
    if (selection.operation === 'audio' || direction.audio || cards.some(card => card.sound?.audioSource === 'speech'))
      throw new Error('muse_audio2video_episode_forbidden: episode speech must use native muse_reference or muse_extend, never supplied audio copying');
    const first = cards[0];
    const opening = scene.frames?.start || first?.timeline?.images?.find(pin => pin.role === 'start')?.path ||
      first?.visual?.frames?.start || first?.visual?.bg;
    const hasContinuation = Boolean(direction.continuation || cards.some(card => card.visual?.video?.continuation));
    const hasMotionRefs = Boolean(direction.motionReferencePaths?.length || cards.some(card => card.visual?.video?.motionReferencePaths?.length));
    const references = hasMotionRefs || scene.speakerReferences?.length || lines.length > 0 || cards.some(card =>
      card.referenceImage && card.referenceImage !== opening ||
      card.visual?.guideFrames?.some(frame => (frame.required || frame.cameraAnchor) && frame.path && frame.path !== opening) ||
      card.visual?.frames?.mode === 'reference' || card.visual?.characterInputs?.length ||
      card.visual?.references?.some(ref => ['both','video'].includes(ref.use)) ||
      card.timeline?.images?.some(pin => ['face','outfit','prop','location'].includes(pin.role)) ||
      (scene.shotUnit || direction.stagedAction) && castIds(card.visual?.character ?? card.visual?.characters).length);
    // Precedence: continuation (extend) > spoken/motion/multi-image references (reference) > opening image > text.
    const operation = hasContinuation || selection.operation === 'extend' ? 'extend'
      : selection.operation === 'reference' || references ? 'reference'
      : selection.operation ?? (opening ? 'image' : 'text');
    const allSpeakers = [...new Set(lines.map(line => line.speaker).filter(Boolean))];
    return { speakers: allSpeakers, operation, mode: lines.length ? 'reference' : 'picture', external: false };
  }
  if (selection.engine === 'wan') {
    const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
    const hasContinuation = Boolean(direction.continuation || cards.some(card => card.visual?.video?.continuation));
    const hasSourceVideo = Boolean(direction.sourceVideoPath || cards.some(card => card.visual?.video?.sourceVideoPath));
    if (lines.length > 0 && (hasContinuation || selection.operation === 'extend'))
      throw new Error('wan_extend_speech_unsupported: HappyWan extend-video has no voice/audio inputs; use wan_reference for spoken cuts');
    if (lines.length > 0 && (hasSourceVideo || selection.operation === 'edit'))
      throw new Error('wan_edit_speech_unsupported: episode speech must use wan_reference; wan_edit is for non-speaking V2V edits or standalone use');
    if (lines.length > 0 && (selection.operation === 'image' || selection.operation === 'text'))
      throw new Error(`voice_lane_required: HappyWan ${selection.operation}-to-video has no character voice input; select wan_reference (or omit operation) for spoken cuts`);
    if (lines.length > 0 && cards.some(card => card.sound?.audioSource === 'speech'))
      throw new Error('wan_reference keeps its own spoken soundtrack; sound.audioSource speech is not allowed');
    const first = cards[0], last = cards.at(-1);
    const opening = scene.frames?.start || first?.timeline?.images?.find(pin => pin.role === 'start')?.path ||
      first?.visual?.frames?.start || first?.visual?.bg;
    const ending = scene.frames?.end || last?.timeline?.images?.find(pin => pin.role === 'end')?.path ||
      last?.visual?.frames?.end || last?.visual?.video?.lastImagePath || last?.visual?.lastImagePath;
    const hasMotionRefs = Boolean(direction.motionReferencePaths?.length || cards.some(card => card.visual?.video?.motionReferencePaths?.length));
    const explicitRefs = hasMotionRefs || Boolean(scene.speakerReferences?.length) || lines.length > 0 || cards.some(card =>
      card.referenceImage && card.referenceImage !== opening ||
      card.visual?.guideFrames?.some(frame => (frame.required || frame.cameraAnchor) && !frame.derived && frame.path &&
        frame.path !== opening && frame.path !== ending) ||
      card.visual?.frames?.mode === 'reference' || card.visual?.characterInputs?.length ||
      card.visual?.references?.some(ref => ['both','video'].includes(ref.use)) ||
      card.timeline?.images?.some(pin => ['face','outfit','prop','location'].includes(pin.role)));
    const references = explicitRefs || cards.some(card =>
      (scene.shotUnit || direction.stagedAction) && castIds(card.visual?.character ?? card.visual?.characters).length);
    // Respect explicit operation choices on non-speaking cuts; in a reference-default project,
    // a silent cut with pinned first+last endpoints and no extra references routes to wan_img2video.
    const operation = hasContinuation || selection.operation === 'extend' ? 'extend'
      : hasSourceVideo || selection.operation === 'edit' ? 'edit'
      : lines.length > 0 ? 'reference'
      : ending && opening && !explicitRefs && (selection.operation === undefined || selection.operation === 'reference') ? 'image'
      : selection.operation === 'reference' ? 'reference'
      : selection.operation !== undefined ? selection.operation
      : references ? 'reference'
      : opening ? 'image' : 'text';
    const allSpeakers = [...new Set(lines.map(line => line.speaker).filter(Boolean))];
    return { speakers: allSpeakers, operation, mode: lines.length ? 'reference' : 'picture', external: false };
  }
  if (selection.engine === 'kling') {
    const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
    const model = selection.model || 'kling-4.0';
    const is45 = model === 'kling-4.5-preview';
    if (lines.length > 0 && is45)
      throw new Error('voice_lane_required: kling-4.5-preview has no voice reference lane; select kling-4.0 reference-to-video for spoken cuts');
    if (lines.length > 0 && cards.some(card => card.sound?.audioSource === 'speech'))
      throw new Error('kling_reference keeps its own spoken soundtrack; sound.audioSource speech is not allowed');
    const first = cards[0];
    const opening = scene.frames?.start || first?.timeline?.images?.find(pin => pin.role === 'start')?.path ||
      first?.visual?.frames?.start || first?.visual?.bg;
    const hasMotionRefs = Boolean(direction.motionReferencePaths?.length || cards.some(card => card.visual?.video?.motionReferencePaths?.length));
    const references = !is45 && (hasMotionRefs || scene.speakerReferences?.length || lines.length > 0 || cards.some(card =>
      card.referenceImage && card.referenceImage !== opening ||
      card.visual?.guideFrames?.some(frame => (frame.required || frame.cameraAnchor) && frame.path && frame.path !== opening) ||
      card.visual?.frames?.mode === 'reference' || card.visual?.characterInputs?.length ||
      card.visual?.references?.some(ref => ['both','video'].includes(ref.use)) ||
      card.timeline?.images?.some(pin => ['face','outfit','prop','location'].includes(pin.role)) ||
      (scene.shotUnit || direction.stagedAction) && castIds(card.visual?.character ?? card.visual?.characters).length));
    const operation = selection.operation === 'draft_upgrade' ? 'draft_upgrade'
      : !is45 && (selection.operation === 'reference' || references) ? 'reference'
      : selection.operation ?? (opening ? 'image' : 'text');
    const allSpeakers = [...new Set(lines.map(line => line.speaker).filter(Boolean))];
    return { speakers: allSpeakers, operation, mode: lines.length ? 'reference' : 'picture', external: false };
  }
  if (selection.engine === 'mlx' && localH3.isAnyLocalH3Model(selection.model)) {
    if (track || selection.operation === 'audio')
      throw new Error('scene_mode_audio_unsupported: Local MiniMax H3 renders its own soundtrack and takes no supplied conditioning track; keep the recording for assembly or choose another engine');
    const hasContinuation = Boolean(direction.continuation || cards.some(card => card.visual?.video?.continuation));
    const hasSourceVideo = Boolean(direction.sourceVideoPath || cards.some(card => card.visual?.video?.sourceVideoPath));
    if (hasSourceVideo)
      throw new Error('scene_inputs_unsupported: Local MiniMax H3 has no source-video edit operation; use continuation for clip extension or motionReferencePaths on a REF2VA pack');
    const caps = localH3.packsOf(selection);
    const first = cards[0], last = cards.at(-1);
    const opening = scene.frames?.start || first?.timeline?.images?.find(pin => pin.role === 'start')?.path ||
      first?.visual?.frames?.start || first?.visual?.bg;
    const ending = scene.frames?.end || last?.timeline?.images?.find(pin => pin.role === 'end')?.path ||
      last?.visual?.frames?.end || last?.visual?.video?.lastImagePath || last?.visual?.lastImagePath;
    const hasMotionRefs = Boolean(direction.motionReferencePaths?.length || cards.some(card => card.visual?.video?.motionReferencePaths?.length));
    const explicitRefs = hasMotionRefs || Boolean(scene.speakerReferences?.length) || cards.some(card =>
      card.referenceImage && card.referenceImage !== opening ||
      card.visual?.guideFrames?.some(frame => (frame.required || frame.cameraAnchor) && !frame.derived && frame.path &&
        frame.path !== opening && frame.path !== ending) ||
      card.visual?.frames?.mode === 'reference' || card.visual?.characterInputs?.length ||
      card.visual?.references?.some(ref => ['both','video'].includes(ref.use)) ||
      card.timeline?.images?.some(pin => ['face','outfit','prop','location'].includes(pin.role)));
    const castRefs = cards.some(card =>
      (scene.shotUnit || direction.stagedAction) && castIds(card.visual?.character ?? card.visual?.characters).length);
    if (speakers.length > 0 && !generated) {
      if (!caps.ref2va && planning)
        throw new Error(`voice_lane_required: ${selection.model} is an FL2VA pack with no character voice reference input; select a REF2VA pack for spoken cuts`);
      if (selection.operation === 'image' || selection.operation === 'text')
        throw new Error(`voice_lane_required: Local MiniMax H3 ${selection.operation}-to-video has no character voice input; select a REF2VA pack (or omit operation) for spoken cuts`);
    }
    const mode = !speakers.length ? 'picture' : generated ? 'generated' : 'reference';
    let operation;
    if (hasContinuation || selection.operation === 'extend') {
      operation = 'extend';
    } else if (mode === 'reference') {
      operation = 'reference';
    } else if (selection.operation === 'text') {
      operation = 'text';
    } else if (selection.operation === 'image') {
      operation = 'image';
    } else if (selection.operation === 'reference') {
      operation = ending && opening && !explicitRefs && caps.fl2va ? 'image' : 'reference';
    } else if (explicitRefs) {
      operation = 'reference';
    } else if (ending) {
      operation = caps.fl2va ? 'image' : 'reference';
    } else if (opening) {
      operation = caps.fl2va ? 'image' : 'reference';
    } else if (caps.ref2va && castRefs) {
      operation = 'reference';
    } else {
      operation = caps.fl2va ? 'text' : 'reference';
    }
    return {
      speakers,
      operation,
      mode,
      needsReferences: Boolean(explicitRefs),
      external: !visible && physical.length > 0,
    };
  }
  if (track && !visible) throw new Error('scene_speech_route: an external voice or a non-speaking picture uses a mix track');
  if (track && generated) throw new Error('scene_speech_route: choose recorded audio or generated dialogue for this render');
  const mode = track ? 'conditioned' : !speakers.length ? 'picture' : generated ? 'generated'
    : selection.operation === 'audio' ? 'conditioned' : 'reference';
  let operation = 'image';
  if (mode === 'conditioned') operation = 'audio';
  else if (mode === 'reference') operation = distilled && selection.operation !== 'reference' ? 'image' : 'reference';
  else if (mode === 'picture' && selection.operation === 'reference' && ['seedance','mlx','minimax','heygen','veo'].includes(selection.engine)
    && !scene.frames?.end && cards.some(card => (castIds(card.visual?.character ?? card.visual?.characters).length ||
      scene.croppedPrincipals?.length || card.visual?.characterInputs?.some(person => person.character)) &&
      (card.visual.frames?.mode === 'reference' || scene.shotUnit && selection.engine !== 'veo'))) operation = 'reference';
  else if (mode === 'picture' && direction.stagedAction && (selection.engine === 'seedance' && !selection.operation ||
    selection.operation === 'reference' && ['seedance','mlx','minimax','heygen','veo'].includes(selection.engine))) operation = 'reference';
  else if (mode === 'generated' && selection.engine === 'veo' && selection.operation === 'reference') operation = 'reference';
  if (selection.engine === 'higgsfield' && mode !== 'conditioned') operation = 'reference';
  const cutVoiceover = cards.some(card => {
    const lines = orderedSpeech(card).filter(line => line.tts?.trim());
    return lines.length && lines.every(line => line.delivery === 'voiceover');
  });
  const mixedCuts = distilled && mode === 'reference' && !direction.oneTake && cutVoiceover;
  if (mixedCuts) operation = 'image';
  return {speakers, operation, mode, external:!visible && physical.length > 0};
}

// Each native render binds its own speakers. A finished soundtrack uses one audio input.
function assertRenderVoiceCapacity({tool, model, scene, cards, route, generateAudio, limit, perCard = false}) {
  if (['reference','generated'].includes(route.mode) && (generateAudio === false || cards.some(card =>
      orderedSpeech(card).some(line => line.delivery !== 'voiceover' && line.tts?.trim()) &&
      require('../storyboard/references/production-mode.js').videoSlot(card)?.generateAudio === false)))
    throw new Error('scene_dialogue_audio_required: the selected native dialogue render requires its original soundtrack');
  if (route.mode !== 'reference') return;
  const entry = require('./video-catalog.json').adapters.find(adapter => adapter.tool === tool);
  if (limit === undefined) {
    const capacity = entry?.voice.maxPinnedVoicesPerRender;
    limit = typeof capacity === 'number' ? capacity : capacity?.[model];
  }
  const supportedGenaiVoice =
    (tool === 'astra_genai_reference' && model === 'minimax-h3') ||
    (tool === 'astra_genai_scene' && (model === 'minimax-h3' || model === 'ltx-2.5-22b-distilled')) ||
    ((tool === 'astra_genai_img2video' || tool === 'astra_genai_msr') && model === 'ltx-2.5-22b-distilled');
  if (!limit || ['astra_genai_img2video','astra_genai_msr','astra_genai_scene','astra_genai_reference'].includes(tool) && !supportedGenaiVoice)
    throw new Error('scene_speech_references: the selected model cannot bind the required character voice samples');
  // One render binds the whole scene's voices. A clip the retired per-shot route made rendered each card apart (perCard).
  const allDeliveries = Boolean(route?.nativeAllDeliveries) || entry?.voice?.nativeAllDeliveries === true || entry?.modelConstraints?.[model]?.nativeAllDeliveries === true;
  for (const group of perCard ? cards.map(card => [card]) : [cards]) {
    const voices = new Set(group.flatMap(orderedSpeech).filter(line => line.tts?.trim() && (allDeliveries || line.delivery !== 'voiceover')).map(line => line.speaker));
    if (voices.size <= limit) continue;
    const label = group.length === 1 || scene?.no === undefined ? group[0].id : 'scene ' + scene.no;
    throw new Error('scene_render_voice_limit: ' + label + ' needs ' + voices.size + ' pinned voices; ' + tool +
      ' accepts ' + limit + ' per render. ' + (scene?.videoDirection?.oneTake || cards.length === 1 ?
        'The authored one-take has no cut for a split.' : 'Split at an authored cut or revise this shot.'));
  }
}

const {castIds, personRoles, referenceOwners, sceneReferenceGroups, referenceConflict, MAX_SCENE_CHARACTER_IMAGES} = require('./scene-references.js');
// These hosted adapters enforce msr_character_limit on distinct people, independently of image count.
const hostedPrincipalLimit = engine => ['minimax','heygen'].includes(engine) ? 2 : Infinity;

// Only boards without a manifest may use their thumbnail as a fallback.
// A separately pinned portrait does not depend on the broken default.
function hasPortraitFallback(error, explicit, canonical) {
  if (error.absentManifest) return true;
  return explicit?.path && /^character_(panel|sheet)_missing:/.test(error.message) &&
    (!error.invalidPanel || canonical(explicit.path) !== canonical(error.invalidPanel));
}

// MAGI 2 uses one adapter for two mutually exclusive media layouts. A start
// picture in reference mode guides composition unless the timeline pins it.
function pinnedMagiFrames(scene, cards) {
  if (scene.frames?.start || scene.frames?.end) return true;
  const {framePlan} = require('../storyboard/references/render-routing.js');
  return cards.some((card,index) => {
    const frames = framePlan(card);
    return card.timeline?.images?.some(pin => ['start','end'].includes(pin.role)) ||
      card.visual?.frames?.storyboardKeyframes?.length ||
      scene.frames === undefined && (frames.end || index === 0 && frames.start && frames.mode !== 'reference');
  });
}

// A scene owns the identity sources. Each adapter still receives its own wire grammar.
// `perShot` reads a clip the gateway's retired per-shot route made, where each card was its own render with its own cast.
function projectSceneCast(scene, cards, board, boardDir, engine, audioRoute = false, perShot = false, model, operation) {
  const registry = referenceOwners(board, boardDir);
  const {actors, voiceOnly, canonical, owners, registeredOwner} = registry;
  // Omni treats every picture as a visual subject. An off-screen line alone must not put its speaker in view.
  const onScreen = engine === 'gemini-omni' && new Set(cards.flatMap(orderedSpeech)
    .filter(line => line.delivery === 'on_screen' && line.tts?.trim()).map(line => line.speaker));
  const speakers = sceneCast(scene, cards).filter(id => !voiceOnly.has(id) && (!onScreen || onScreen.has(id)));
  const ltx = engine === 'astra-genai';
  const declaredAll = [...scene.speakerReferences ?? []];
  const sheets = new Map();
  const unavailableActionFaces = [];
  const facePanel = id => require('../channel/references/character-panels.js').sheetPanels(boardDir,[id],new Map([[id,['face']]])).get(id);
  const multiSubject = ['gemini-omni','seedance','mlx','minimax','heygen','wan','kling'].includes(engine) && operation === 'reference' ||
    engine === 'muse' && ['reference','extend'].includes(operation) ||
    engine === 'mlx' && operation === 'extend' && localH3.isLocalH3Ref2vaModel(model);
  const frameOnly = engine === 'higgsfield' && model === 'magi_2' && pinnedMagiFrames(scene, cards);
  // A shot planned as its own call (shot-video.js shotCallView) references the people that shot shows, as a staged action scene does.
  const namesVisibleCast = scene.videoDirection?.stagedAction || scene.shotUnit;
  if (namesVisibleCast && !audioRoute && !frameOnly &&
      (ltx || engine === 'higgsfield' || multiSubject)) {
    const leads = new Set([...cards.flatMap(card => castIds(card.visual?.character ?? card.visual?.characters)),
      ...scene.croppedPrincipals ?? []]);
    const reserved = new Set([...speakers,...declaredAll.map(ref => ref.character)]);
    for (const id of leads) {
      if (!reserved.has(id) && reserved.size >= (ltx ? MAX_SCENE_CHARACTER_IMAGES : hostedPrincipalLimit(engine))) continue;
      if (declaredAll.some(ref => ref.character === id) || voiceOnly.has(id) ||
          engine === 'seedance' && cards.some(card => card.visual?.characterInputs?.some(input => input.character === id && input.faceTaskId))) continue;
      const actor = actors.find(actor => actor.id === id);
      if (!actor) continue;
      // A board thumbnail can outlive a panel replacement. Only an authored
      // speaker reference above overrides the current registration.
      try { sheets.set(id,facePanel(id)); }
      catch (error) {
        if (!error.absentManifest) throw error;
      }
      const face = sheets.get(id)?.face ?? actor.panels?.face;
      if (face && fs.existsSync(canonical(face))) { declaredAll.push({character:id, path:face}); reserved.add(id); }
      else if (!speakers.includes(id)) unavailableActionFaces.push(id);
    }
  }
  if (declaredAll.some(ref => !actors.some(actor => actor.id === ref.character)))
    throw new Error('scene_reference_owner: register the owner of every scene identity reference');
  if (declaredAll.some(ref => voiceOnly.has(ref.character)))
    throw new Error('scene_reference_owner: a voice-only speaker has no visual identity in this scene');
  // Reserve pictures for visible dialogue first. An explicitly staged silent person can use a free slot.
  const offscreen = new Set(cards.flatMap(card => orderedSpeech(card).filter(line => line.tts?.trim() &&
    ['off_screen','voiceover'].includes(line.delivery)).map(line => line.speaker)));
  const includeSilent = model === 'minimax-h3' || namesVisibleCast;
  const silent = ltx && includeSilent && !audioRoute && (!scene.videoDirection?.audio || scene.videoDirection.audio.mode === 'mix')
    ? declaredAll.filter(ref => !speakers.includes(ref.character) && (model === 'minimax-h3' || !offscreen.has(ref.character)))
    .slice(0, Math.max(0, MAX_SCENE_CHARACTER_IMAGES - speakers.length)) : [];
  const declaredRefs = ltx && !perShot ? declaredAll.filter(ref => speakers.includes(ref.character) || silent.includes(ref)) : declaredAll;
  const identities = [...new Set([...speakers, ...declaredRefs.map(ref => ref.character)])];
  const ownerOf = (ref, card) => registry.ownerOf(ref, card, speakers);
  const conditioning = audioRoute || scene.videoDirection?.audio && scene.videoDirection.audio.mode !== 'mix';
  const groups = ltx && !perShot && !conditioning ? sceneReferenceGroups(scene, cards, registry) : [];
  const conflict = referenceConflict(scene, groups, cards);
  if (conflict) throw Object.assign(new Error(conflict.message), {report:conflict});
  if (ltx && !perShot && cards.some(card => card.visual?.characterInputs?.length)) {
    const {resolveShotCharacterInputs} = require('../channel/references/character-panels.js');
    cards = cards.map(card => card.visual?.characterInputs?.length
      ? resolveShotCharacterInputs(card, boardDir, false, board.SB_DOC?.characters, undefined, scene.croppedPrincipals) : card);
  }
  for (const character of identities) {
    // Resolve the same registered source used by the engine-specific character binder.
    try {
      const panels = sheets.get(character) ?? facePanel(character);
      sheets.set(character, panels);
      for (const file of Object.values(panels)) owners.set(canonical(file), character);
    } catch (error) {
      const explicit = scene.speakerReferences?.find(ref => ref.character === character);
      const original = engine === 'seedance' && cards.some(card =>
        card.visual?.characterInputs?.some(input => input.character === character && input.faceTaskId));
      if (!audioRoute && !frameOnly && !original && !hasPortraitFallback(error,explicit,canonical)) throw error;
      const stagedFace = namesVisibleCast && !speakers.includes(character) && declaredRefs.some(ref => ref.character === character);
      if (engine === 'astra-genai' && !scene.videoDirection?.audio && !stagedFace &&
          !scene.speakerReferences?.some(ref => ref.character === character) && fs.existsSync(path.join(boardDir,'cast.json'))) throw error;
    }
  }
  const originals = new Map();
  if (engine === 'seedance' && (scene.frames !== undefined || declaredRefs.length)) {
    for (const card of cards) for (const spec of card.visual?.characterInputs ?? []) {
      if (!spec.faceTaskId || !identities.includes(spec.character)) continue;
      if (originals.has(spec.character) && originals.get(spec.character).faceTaskId !== spec.faceTaskId)
        throw new Error('scene_reference_owner: conflicting originals for ' + spec.character);
      originals.set(spec.character, spec);
    }
  }
  const references = [];
  for (const character of identities) {
    const actor = actors.find(c => c.id === character);
    let face = sheets.get(character)?.face ?? actor?.panels?.face;
    const candidates = cards.flatMap(card => [
      ...(card.timeline?.images ?? []).filter(p => p.role === 'face' && p.character === character),
      ...(card.visual?.references ?? []).filter(r => r.role === 'character' && ownerOf(r,card) === character && !/-(?:front|back)$/.test(r.id)),
    ]);
    const custom = declaredRefs.find(ref => ref.character === character);
    if (ltx && conditioning && custom)
      throw new Error('scene_inputs_unsupported: the audio-conditioned operation cannot attach the requested face for ' + character);
    if (originals.has(character)) {
      if (custom) throw new Error('scene_reference_owner: select one facial original for ' + character);
      continue;
    }
    if (custom && face && engine === 'seedance' && canonical(custom.path) !== canonical(face))
      throw new Error('scene_reference_owner: Seedance requires the registered face for ' + character);
    face = custom?.path ?? face ?? candidates[0]?.path;

    if (face && !conditioning && (ltx || scene.frames !== undefined || custom)) {
      if (registeredOwner(face) && registeredOwner(face) !== character)
        throw new Error('scene_reference_owner: ' + character + ' does not own ' + face);
      if (references.some(ref => canonical(ref.path) === canonical(face))) throw new Error('scene_reference_owner: two speakers share one face path');
      references.push({id:'scene-'+scene.no+'-'+character+'-face', character, path:face, role:'character', scope:'scene', use:'video', purpose:character+' facial identity.'});
    } else if (ltx && scene.speakers && !conditioning)
      throw new Error('character_panel_missing: scene ' + scene.no + ' speaker ' + character + ' needs a registered face');
  }
  let sceneCastIds = [...(groups[0]?.characters ?? [])];
  // A second named face takes the free picture slot ahead of a speaker's body panel.
  if (silent.length) sceneCastIds = [];
  let panels;
  if (sceneCastIds.length) {
    const body = cards.flatMap(card => card.visual?.characterInputs ?? []).find(input => input.bodyView)?.bodyView;
    try {
      panels = require('../channel/references/character-panels.js').canonicalReferences(boardDir, 'scene-' + scene.no,
        sceneCastIds, 'video', {maxPictures:MAX_SCENE_CHARACTER_IMAGES, bodyView:body});
    } catch { /* Legacy boards can supply their own faces without shared sheets. */ }
  }
  if (panels) {
    const chosen = panels.flatMap(ref => {
      const character = sceneCastIds.find(id => ref.id === 'scene-' + scene.no + '-' + id + '-' + ref.id.split('-').at(-1));
      if (declaredRefs.some(entry => entry.character === character))
        return ref.id.endsWith('-face') ? references.filter(entry => entry.character === character) : [];
      return [{...ref, character, scope:'scene'}];
    });
    references.splice(0, references.length, ...chosen);
  } else sceneCastIds = [];
  if (scene.referenceSplitFrom && ltx && scene.videoDirection && cards[0]) {
    const first = cards[0], needed = new Set([...castIds(first.visual?.character ?? first.visual?.characters),
      ...orderedSpeech(first).filter(line => line.delivery === 'on_screen' && line.tts?.trim()).map(line => line.speaker)]);
    const missing = [...needed].filter(id => !scene.videoDirection.openingPositions?.some(row => row.character === id));
    if (missing.length) throw new Error('scene_split_opening_positions: inspect the opening of ' + first.id + ' and describe where ' + missing.join(', ') + ' starts with story_scene');
  }
  const entering = rows => !sceneCastIds.length || !rows ? rows : [...rows, ...sceneCastIds.filter(id => !rows.some(row => row.character === id))
    .map(character => ({character, images:[], position:'Not in the opening view; appears in a later shot.'}))];
  const positions = (rows, refs) => rows?.map(row => ({...row, images:ltx
    ? refs.flatMap((ref,i) => ref.character === row.character ? [i+1] : []) : row.images}));
  let openingRefs = [];
  const members = cards.map((card, index) => {
    const visual = card.visual || {};
    const castSpecified = visual.character !== undefined || visual.characters !== undefined;
    const original = castIds(visual.character ?? visual.characters);
    const active = [...new Set(orderedSpeech(card).filter(line => line.tts?.trim() && line.delivery !== 'voiceover').map(line => line.speaker))];
    const shotMarks = [...(card.timeline?.openingPositions ?? []), ...(visual.video?.openingPositions ?? [])];
    const hasShotBlocking = castSpecified && shotMarks.length > 0;
    const inheritedMarks = index === 0 ? (scene.videoDirection?.openingPositions ?? [])
      .filter(row => !shotMarks.some(mark => mark.character === row.character)) : [];
    // An empty slot list leaves a silent character in the composition without a separate face input.
    const visibleRefs = original.filter(id => !shotMarks.some(mark => mark.character === id && mark.images?.length === 0));
    const localIds = new Set([...active, ...visibleRefs, ...castIds(visual.bystanders),
      ...shotMarks.filter(row => row.images?.length || !hasShotBlocking && declaredRefs.some(ref => ref.character === row.character)).map(row => row.character),
      ...inheritedMarks.filter(row => row.images?.length || declaredRefs.some(ref => ref.character === row.character)).map(row => row.character),
      ...(visual.characterInputs ?? []).map(input => input.character),
      ...(card.timeline?.images ?? []).map(pin => pin.character),
      ...(visual.references ?? []).map(ref => ownerOf(ref,card))]);
    const localRefs = perShot && identities.length > 2 ? [
      ...active.flatMap(id => references.filter(ref => ref.character === id)),
      ...references.filter(ref => !active.includes(ref.character) && localIds.has(ref.character))
    ] : perShot && hasShotBlocking ? references.filter(ref => localIds.has(ref.character)) : references;
    const useSceneRefs = (ltx || scene.frames !== undefined || declaredRefs.length) && (!scene.videoDirection?.audio || scene.videoDirection.audio.mode === 'mix');
    const keep = ref => {
      const owner = registeredOwner(ref.path);
      if (owner && ref.character && owner !== ref.character) throw new Error('scene_reference_owner: conflicting owner for ' + ref.path);
      if (scene.frames !== undefined && ref.legacy) return false;
      if (ref.use === 'image') return true;
      if (localRefs.some(item => canonical(item.path) === canonical(ref.path))) return false;
      if (sceneCastIds.length && personRoles.has(ref.role) && sceneCastIds.includes(ownerOf(ref, card))) return false;
      // A silent person's own picture stays out of a GenAI scene; the planner reports it as omitted.
      if (ltx && !perShot && personRoles.has(ref.role) && !identities.includes(ownerOf(ref, card))) return false;
      if (!ref.legacy && personRoles.has(ref.role)) return true;
      const identity = ownerOf(ref,card);
      if (identity && !speakers.includes(identity) && !declaredRefs.some(item => item.character === identity)) return !ref.legacy;
      if (!personRoles.has(ref.role) && !owner) return true;
      if (ltx || scene.frames !== undefined) return false;
      return speakers.includes(ownerOf(ref,card));
    };
    const kept = (visual.references || []).filter(keep).map(ref => {
      const character = ownerOf(ref, card);
      return personRoles.has(ref.role) && character ? {...ref, character, role:ref.role === 'bystander' ? 'character' : ref.role} : ref;
    });
    const subjectRefs = useSceneRefs ? localRefs.map(ref => {
      const authored = visual.references?.find(item => ['both','video'].includes(item.use) && personRoles.has(item.role) &&
        ownerOf(item, card) === ref.character && canonical(item.path) === canonical(ref.path));
      return authored ? {...ref, purpose:authored.purpose, preserve:authored.preserve, avoid:authored.avoid} : ref;
    }) : [];
    const pins = card.timeline?.images?.filter(pin => !personRoles.has(pin.role) || keep(pin)) ?? [];
    const slots = [...pins.filter(pin => !['start','end','keyframe','location','background'].includes(pin.role)),
      ...[...subjectRefs,...kept].filter(ref => ref.use !== 'image' && !['location','background'].includes(ref.role) && !pins.some(pin => pin.path === ref.path))];
    if (!index) openingRefs = slots;
    const shotPositions = rows => {
      const inherited = index === 0 ? (scene.videoDirection?.openingPositions ?? []).filter(row =>
        declaredRefs.some(ref => ref.character === row.character) && !rows.some(local => local.character === row.character)) : [];
      return positions(index === 0 ? entering([...rows,...inherited]) : [...rows,...inherited], slots);
    };
    const timeline = card.timeline && {...card.timeline,
      ...(card.timeline.images ? {images:pins} : {}),
      ...(card.timeline.openingPositions ? {openingPositions:shotPositions(card.timeline.openingPositions)} : {})};
    const updated = {...visual, ...(ltx ? {sceneSpeakerReferences:true} : {}), ...(castSpecified ? {character:original} : {}),
      ...(visual.references || subjectRefs.length ? {references:[...subjectRefs,...kept]} : {}),
      ...(visual.characterInputs ? {characterInputs:visual.characterInputs} : {}),
      ...(visual.video?.openingPositions ? {video:{...visual.video,openingPositions:shotPositions(visual.video.openingPositions)}} : {})};
    if (originals.size && updated.character?.length) {
      updated.characterInputs = updated.character.map(character => {
        const local = updated.characterInputs?.find(spec => spec.character === character) ?? {character};
        const original = originals.get(character);
        return original && local.visibility !== 'hands_only' && local.visibility !== 'body_only' ?
          {...local,faceTaskId:original.faceTaskId,faceReviewPath:original.faceReviewPath} : local;
      });
    }
    if (updated.characterInputs?.length === 0) delete updated.characterInputs;
    if (scene.frames !== undefined) {
      const start = index === 0 ? scene.frames.start : undefined;
      const end = index === cards.length-1 ? scene.frames.end : undefined;
      const {keyframes, storyboardKeyframes} = visual.frames ?? {};
      const keepShotKeyframes = ltx || engine === 'higgsfield';
      updated.frames = {mode:end ? 'first_last' : start ? 'first' : 'reference', start, end,
        ...(keepShotKeyframes && keyframes !== undefined ? {keyframes} : {}),
        ...(keepShotKeyframes && storyboardKeyframes !== undefined ? {storyboardKeyframes} : {})};
      delete updated.bg;
      delete updated.src;
      delete updated.imagePair;
      delete updated.lastImagePath;
      if (updated.video) {
        updated.video = {...updated.video};
        delete updated.video.lastImagePath;
        delete updated.video.referenceImagePaths;
      }
      // GenAI scene mode opens each shot on its start picture and names any other picture it leaves out.
      const timed = perShot || engine === 'astra-genai' ? [] : ['start','end','keyframe'];
      if (timeline?.images?.some(pin => timed.includes(pin.role)))
        throw new Error('scene_image_scope: use a scene anchor or an authored shot composition image on ' + card.id);
    }
    return {...card, visual:updated, ...(timeline ? {timeline} : {})};
  });
  for (const ref of declaredRefs) {
    const used = members.some(member => member.visual.references?.some(item => item.use !== 'image' &&
      item.character === ref.character && canonical(item.path) === canonical(ref.path)));
    if (!used) throw new Error('scene_reference_owner: no render binds the requested visual reference for ' + ref.character);
  }
  const direction = scene.videoDirection && {...scene.videoDirection,openingPositions:positions(entering(scene.videoDirection.openingPositions), openingRefs)};
  return {members, direction, speakers, identities, unavailableActionFaces, frameOnly};
}

// Authored cards can reach scene preview before the sheet resolver supplies body paths.
function requiredCharacters(shot) {
  const inputs=shot?.visual?.characterInputs;
  return Array.isArray(inputs) ? inputs.filter(person => person && (typeof person.bodyPath === 'string' || typeof person.face?.path === 'string')) : [];
}

// Project the selected people once per model call, after legacy panel and speaker
// resolution. This also keeps the board preview and the renderer on the same files.
function projectShotSheets(cards, scene, board, boardDir, selection, preview, nativeSpeech) {
  const {engine, model, operation} = selection;
  const gateway = engine === 'astra-genai' && ['minimax-h3','ltx-2.5-22b-distilled'].includes(model);
  const guidedOp = operation === 'reference' || engine === 'muse' && operation === 'extend' ||
    engine === 'mlx' && operation === 'extend' && localH3.isLocalH3Ref2vaModel(model) || engine === 'wan' && operation === 'edit';
  if (operation === 'audio' || !gateway && !guidedOp ||
      !gateway && !['seedance','mlx','minimax','heygen','veo','gemini-omni','higgsfield','host','astra-genai','muse','wan','kling'].includes(engine)) return;
  const {videoPanels, canonicalReferences, generatedPanel, detailOnly} = require('../channel/references/character-panels.js');
  const {voiceOnly, canonical, ownerOf} = referenceOwners(board, boardDir);
  const lines = cards.flatMap(orderedSpeech).filter(line => line.tts?.trim());
  const speakers = lines.filter(line => nativeSpeech || line.delivery === 'on_screen').map(line => line.speaker);
  const outside = new Set(lines.filter(line => line.delivery !== 'on_screen').map(line => line.speaker));
  const named = new Set(cards.flatMap(card => castIds(card.visual?.character ?? card.visual?.characters)));
  const originals = cards.map(card => board.SCENES?.find(row => row.id === card.id) ?? card);
  const cropped = [...scene?.croppedPrincipals ?? [], ...originals.flatMap(card =>
    (card.visual?.characterInputs ?? []).filter(input => input.visibility === 'hands_only').map(input => input.character))];
  // A selected portrait uses the same person slot as an automatic one. Reserve
  // the owner even when the selected path equals the current registered face.
  const selected = (scene?.speakerReferences ?? []).map(ref => ref.character);
  const cast = [...new Set([...speakers, ...selected, ...named,
    ...cropped, ...cards.flatMap(card => (card.visual?.characterInputs ?? []).map(input => input.character)),
    ...cards.flatMap(card => (card.visual?.references ?? []).filter(ref => ref.scope === 'scene').map(ref => ref.character))])]
    .filter(id => id && !voiceOnly.has(id));
  const refs = [], replaced = new Set();
  const inputs = cards.flatMap(card => card.visual?.characterInputs ?? []);
  const seedance = engine === 'seedance';
  // Native H3 also consumes a cast slot for each unseen voice paired with the opening.
  const unseen = gateway && nativeSpeech ? new Set(speakers.filter(id => voiceOnly.has(id))).size : 0;
  const catalogAdapters = require('./video-catalog.json').adapters;
  const genaiRefTool = gateway && scene ? 'astra_genai_scene' : model === 'minimax-h3' ? 'astra_genai_reference' : 'astra_genai_msr';
  const adapter = catalogAdapters.find(row => row.engine === engine && row.operation === operation &&
    (engine !== 'astra-genai' || row.tool === genaiRefTool) &&
    (engine !== 'mlx' || !model || !localH3.isAnyLocalH3Model(model) || localH3.acceptsLocalH3ToolModel(row.tool, model)))
    ?? catalogAdapters.find(row => row.engine === engine && row.operation === 'reference' &&
      (engine !== 'astra-genai' || row.tool === genaiRefTool) &&
      (engine !== 'mlx' || !model || !localH3.isAnyLocalH3Model(model) || localH3.acceptsLocalH3ToolModel(row.tool, model)));
  const limits = adapter?.pictureInputs?.[model] ?? adapter?.pictureInputs?.['*'];
  const subjects = cards.flatMap(card => (card.visual?.references ?? []).filter(ref => ref.use !== 'image' && !personRoles.has(ref.role)));
  const otherSlots = new Set(subjects.map(ref => canonical(ref.path))).size;
  // Each cut can have its own composition. Seedance also counts repeated shot bindings.
  const opening = scene?.frames?.start ?? cards[0].visual?.frames?.start;
  const compositions = cards.flatMap((card,i) => {
    const file = card.referenceImage;
    return file && (i || !opening || canonical(file) !== canonical(opening)) ? [canonical(file)] : [];
  });
  if (opening) compositions.push(canonical(opening));
  if (scene?.frames?.end) compositions.push(canonical(scene.frames.end));
  const explicitActionGuides = gateway && model === 'minimax-h3' && cards.length === 1 ? (cards[0].videoDirection?.actionGuides ?? scene?.videoDirection?.actionGuides) : undefined;
  let selectedActionSet;
  if (explicitActionGuides) {
    try { selectedActionSet = require('../storyboard/references/shot-moments.js').resolveActionGuides(cards[0], explicitActionGuides)?.indexSet; }
    catch { selectedActionSet = undefined; }
  }
  const guides = cards.flatMap(card => (card.visual?.guideFrames ?? []).filter((frame, index) =>
    frame.path && (selectedActionSet ? selectedActionSet.has(index) : frame.required || frame.cameraAnchor)).map(frame => canonical(frame.path)));
  const reserved = seedance ? compositions.length : new Set(compositions).size;
  const slots = limits?.slots ?? adapter?.modelConstraints?.[model]?.maxReferenceImages ?? adapter?.modelConstraints?.[model]?.imageLimit ?? 9;
  const shared = slots - otherSlots - (engine === 'veo' ? 0 : reserved);
  const available = engine === 'astra-genai' && (!scene || model !== 'minimax-h3')
    ? 4 - new Set(subjects.filter(ref => !['location','background'].includes(ref.role)).map(ref => canonical(ref.path))).size
    : shared;
  const faces = Math.min((limits?.people ?? slots) - unseen, Math.max(1, available - unseen));
  const budget = engine === 'veo' ? 1 : Math.max(0, Math.min(hostedPrincipalLimit(engine), faces));
  const requiredGuides = new Set(guides.filter(file => !compositions.includes(file))).size;
  // A user-selected portrait replaces the sheet, so its body panel needs a slot of its own.
  let extra = Math.max(0, Math.min(limits?.people ?? slots, available - requiredGuides) - unseen - Math.min(budget,cast.length));
  for (const [index,id] of cast.entries()) {
    if (index >= budget) {
      replaced.add(id);
      continue;
    }
    if (inputs.some(input => input.character === id && (input.face?.taskId || input.faceTaskId))) continue;
    const explicit = scene?.speakerReferences?.find(ref => ref.character === id);
    let sheet;
    try { sheet = videoPanels(boardDir,[id]).get(id); }
    catch (error) {
      if (hasPortraitFallback(error,explicit,canonical)) continue;
      throw error;
    }
    const alternate = explicit && canonical(explicit.path) !== canonical(sheet.paths.face);
    const body = inputs.find(person => person.character === id && person.bodyPath);
    if (alternate && !body) continue;
    // Older contracts can pin a face and an individual body view without a full set.
    if (!alternate && (!sheet.paths.front || !sheet.paths.back) && inputs.some(person =>
      person.character === id && person.bodyPath && person.face?.path && canonical(person.face.path) === canonical(sheet.paths.face))) continue;
    const registered = new Set(Object.values(sheet.paths).map(canonical));
    const override = cards.some(card => [...card.visual?.references ?? [], ...card.timeline?.images ?? []].some(ref =>
      personRoles.has(ref.role) && ref.use !== 'image' && ref.path && ownerOf(ref,card,cast) === id &&
      !registered.has(canonical(ref.path)) && !(alternate && canonical(ref.path) === canonical(explicit.path)) &&
      !generatedPanel(ref,card.id,id) &&
      !/^sheet-[a-f0-9]{64}\.png$/.test(path.basename(ref.path))));
    if (override) continue;
    replaced.add(id);
    const key = scene ? 'scene-' + scene.no : cards[0].id;
    // The call shares pictures, but an insert constrains only its own shot.
    // An unrelated shot cannot add a body view or hide a speaking face.
    const appearances = cards.filter((_,i) => {
      const source = originals[i], visual = source.visual ?? {};
      if (orderedSpeech(source).some(line => line.speaker === id && line.delivery === 'on_screen' && line.tts?.trim())) return true;
      const person = visual.characterInputs?.find(input => input.character === id);
      // A measured landing can reveal this person after an empty or detail opening.
      if (require('../storyboard/references/screen-layout.js').laterAppearance(source,id)) return true;
      if (detailOnly(source) || person?.visibility === 'hands_only' ||
        Array.isArray(visual.locationFrame?.headed) && !visual.locationFrame.headed.includes(id)) return false;
      return person || castIds(visual.character ?? visual.characters).includes(id) || castIds(visual.bystanders).includes(id);
    });
    const identityOnly = !appearances.length && (cropped.includes(id) || outside.has(id) || named.has(id));
    const pictures = canonicalReferences(boardDir, key, [id], 'video', {shot:appearances.length ? appearances : cards,
      identityOnly, faceOnly:alternate, preview});
    if (alternate) {
      // A sheet would reintroduce the default portrait. Pair the user's
      // selection only with the requested body panel from the same owner.
      pictures[0].path = explicit.path;
      if (extra && !identityOnly && sheet.paths[body.bodyView] &&
          canonical(sheet.paths[body.bodyView]) === canonical(body.bodyPath)) {
        const fitting = sheet.entries[body.bodyView]?.wardrobe === 'fitting';
        pictures.push({character:id, role:'character', use:'video', id:key+'-'+id+'-'+body.bodyView, path:body.bodyPath,
          ...(fitting ? {wardrobe:'fitting'} : {}), purpose:id+' '+body.bodyView+' physique, same person. ' +
            (fitting ? 'Use the scene wardrobe.' : 'Match the outfit unless the scene changes it.')});
      }
    }
    extra -= pictures.length - 1;
    for (const picture of pictures) refs.push({...picture, scope:'scene', ...(seedance ? {resolvedPanel:true} : {})});
  }
  if (!replaced.size && !cards.some(card => card.visual?.references?.some(ref =>
    ref.use !== 'image' && selected.some(id => generatedPanel(ref,card.id,id))))) return;
  for (const card of cards) {
    const visual = card.visual ?? {};
    const keep = ref => {
      if (ref.use === 'image' || !personRoles.has(ref.role)) return true;
      const id = ownerOf(ref,card,cast);
      if (selected.includes(id) && generatedPanel(ref,card.id,id)) return false;
      return !replaced.has(id);
    };
    const authored = visual.references ?? [];
    const current = refs.map(ref => {
      const previous = authored.filter(item => !keep(item) && ownerOf(item,card,cast) === ref.character);
      const constraints = {};
      for (const key of ['preserve','avoid']) {
        const values = [...new Set(previous.flatMap(item => item[key] ?? []))];
        if (values.length) constraints[key] = values;
      }
      const custom = previous.filter(item => !item.resolvedPanel && item.scope !== 'scene' && item.purpose &&
        !/-(face|front|back|sheet)$/.test(item.id)).map(item => item.purpose);
      return {...ref, ...constraints, purpose:[ref.purpose,...custom].join(' ')};
    });
    // Keep selected originals in the same ordering as generated sheets. Fill existing
    // person slots first so authored prop numbers survive an extra view.
    const person = ref => ref.use !== 'image' && personRoles.has(ref.role);
    const rank = ref => {
      const index = cast.indexOf(ownerOf(ref,card,cast));
      const body = ref.role === 'outfit' || /-(front|back)$/.test(ref.id);
      return (body ? cast.length + 1 : 0) + (index < 0 ? cast.length : index);
    };
    const ordered = [...current, ...authored.filter(ref => person(ref) && keep(ref))].sort((a,b) => rank(a) - rank(b));
    const references = authored.flatMap(ref => person(ref) ? ordered.splice(0,1) : [ref]);
    references.push(...ordered);
    const contracts = (visual.characterInputs ?? []).filter(person => !replaced.has(person.character));
    for (const picture of current.filter(ref => /-(face|sheet)$/.test(ref.id))) {
      const person = (visual.characterInputs ?? []).find(input => input.character === picture.character);
      if (!person && !seedance) continue;
      const face = picture.id.endsWith('-face') ? picture : undefined;
      const body = face ? current.find(ref => ref.character === face.character && ref !== face) : picture;
      contracts.push({character:picture.character,...(face ? {face:{path:face.path}} : {}),
        ...(person?.visibility ? {visibility:person.visibility} : {}),
        ...(body ? {bodyPath:body.path,bodyView:body.id.split('-').at(-1)} : {}),
        voiceRequired:person?.voiceRequired ?? lines.some(line => line.speaker === picture.character && line.delivery !== 'voiceover')});
    }
    const positions = rows => rows?.map(row => ({...row,images:references.filter(ref => ref.use !== 'image')
      .flatMap((ref,i) => ref.character === row.character ? [i+1] : [])}));
    card.visual = {...visual, references, ...(visual.characterInputs || contracts.length ? {characterInputs:contracts} : {})};
    if (visual.video) {
      const video = card.visual.video = {...visual.video};
      if (video.openingPositions) video.openingPositions = positions(video.openingPositions);
      if (video.referenceImagePaths) video.referenceImagePaths = references.filter(ref => ref.use !== 'image').map(ref => ref.path);
    }
    if (card.timeline) {
      card.timeline = {...card.timeline};
      if (card.timeline.images) card.timeline.images = card.timeline.images.filter(keep);
      if (card.timeline.openingPositions) card.timeline.openingPositions = positions(card.timeline.openingPositions);
    }
    if (card === cards[0] && scene?.videoDirection?.openingPositions)
      scene.videoDirection = {...scene.videoDirection,openingPositions:positions(scene.videoDirection.openingPositions)};
  }
  return cast.slice(budget).filter(id => replaced.has(id));
}

module.exports = {sceneSpeech, projectShotSheets, requiredCharacters, sceneCast, sceneSpeechRoute, assertRenderVoiceCapacity, projectSceneCast};
