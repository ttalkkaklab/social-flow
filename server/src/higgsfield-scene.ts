/** Render the ordered board for the numbered media roles of the selected model. */
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { cuboidDirection, compileSceneTimeline, sceneCoverage, sceneTimelineWords } from './scene-video.js';
import { assertSceneDialogue, resolveScenePrompt, scenePromptTemplate } from './scene-prompt.js';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
import { microCameraWording, referenceLabel } from './scene-prompt-profile.js';
import { parseMuseAudioCopyDirectives } from './muse-video.js';
import { withOpeningSoundCues, referenceDescription, referenceUsesByShot, attributeWords, videoTextPolicy } from './video-prompt.js';
import { requiredCharacters } from './video-registry.js';
import {
  continuityRecord,
  resolveCharacterVoice,
  sampleOverlapWarnings,
  sampleSeconds,
  voiceDescription,
  type SpeakerVoice,
} from './video-voice.js';
import {
  HIGGSFIELD_MODELS,
  HIGGSFIELD_MUSE,
  type HiggsfieldAsset,
  type HiggsfieldRole,
  type HiggsfieldScene,
} from './higgsfield-contract.js';
import type { SceneVideoDirection } from './msr-opening.js';

const load = createRequire(import.meta.url);
type BoardImagePin = {role: string; frame: number};

function unsupportedPin(shot: unknown, role: string, frame: number) {
  return new Error('scene_image_scope: Higgsfield cannot pin ' + shot + ' ' + role + ' at frame ' + frame +
    '. Use a composition reference for this shot or pin a scene endpoint.');
}

export function composeHiggsfieldScene(
  episode: string,
  board: Record<string, unknown>,
  cards: Record<string, unknown>[],
  direction: SceneVideoDirection,
  options: Omit<HiggsfieldScene, 'medias' | 'prompt' | 'durationSeconds' | 'generateAudio' | 'mode'> & {generateAudio?: boolean},
) {
  const muse = options.model === HIGGSFIELD_MUSE;
  const pinnedOpenings = new Set<unknown>();
  for (const card of cards) {
    const pins = (card.timeline as {images?: BoardImagePin[]} | undefined)?.images ?? [];
    for (const pin of pins) if (pin.role === 'start') {
      if (pin.frame !== 0) throw unsupportedPin(card.id, pin.role, pin.frame);
      pinnedOpenings.add(card.id);
    }
  }
  const coverage = sceneCoverage(cards, direction, board, undefined, microCameraWording(undefined, options.model));
  const spec = HIGGSFIELD_MODELS[options.model];
  const timeline = compileSceneTimeline(
    cards,
    direction,
    episode,
    board,
    coverage,
    {guideMode:'composition',bindSingleShotDialogue:true,orderedGuides:{adapter:'higgsfield',limit:spec.imageLimit},referenceOnlyGuides:options.model==='magi_2',
      nativeAllDeliveries:muse, ...(direction.stagedAction ? {guideLimit:spec.imageLimit} : {})},
  );
  const durationSeconds = timeline.frameCount / timeline.fps;
  if (!Number.isInteger(durationSeconds) || durationSeconds < 4 || durationSeconds > 30)
    throw new Error('Higgsfield scenes require a whole duration of 4–30 seconds; revise the storyboard timing.');
  if (direction.audio && direction.audio.mode !== 'mix')
    throw new Error('Higgsfield takes voice references, not a synchronized dialogue track.');
  if (!spec.resolutions.includes(options.resolution))
    throw new Error('Unsupported Higgsfield resolution for ' + options.model + ': ' + options.resolution);
  const medias: HiggsfieldAsset[] = [];
  const labels = new Map<string, string>(),
    ambiguous = new Set<string>();
  const descriptions = new Set<string>();
  const imageUses = new Map<string, {shotId:string; words:string}[]>();
  const labelFor = (role: HiggsfieldRole, file: string) => {
    let index = medias.filter((m) => m.role === role).findIndex((m) => m.sourcePath === file);
    if (index < 0) {
      index = medias.filter((m) => m.role === role).length;
      medias.push({ role, sourcePath: file });
    }
    return role === 'start_image'
      ? 'the opening frame'
      : role === 'end_image'
        ? 'the closing frame'
        : referenceLabel('higgsfield_scene', ({
            image_references: 'image', audio_references: 'audio', video_references: 'video',
          } as const)[role], index + 1, options.model);
  };
  const name = (key: string, label: string) => {
    if (labels.has(key) && labels.get(key) !== label) ambiguous.add(key);
    else labels.set(key, label);
  };
  for (const image of timeline.images) {
    if (image.role === 'keyframe' || (image.strength !== undefined && image.strength !== 1))
      throw new Error('Higgsfield cannot pin a weighted or interior keyframe on shot ' + image.shotId + ' at frame ' + image.frame);
    const shotIndex = timeline.shotIds.indexOf(image.shotId);
    const card = cards[shotIndex];
    const frames = (card.visual as {frames?: {mode?: string; storyboardKeyframes?: unknown[]}} | undefined)?.frames;
    const explicitStart = image.role === 'start' && (pinnedOpenings.has(card.id) || Boolean(frames?.storyboardKeyframes?.length));
    const first = !image.reference && image.role === 'start' && image.frame === 0 && (explicitStart || frames?.mode !== 'reference');
    const last = !image.reference && image.role === 'end' && image.frame === timeline.frameCount - 1;
    if ((explicitStart && !first) || (image.role === 'end' && !last))
      throw unsupportedPin(image.shotId, image.role, image.frame);
    if (muse && (explicitStart || image.role === 'end' && (card.timeline as {images?:BoardImagePin[]} | undefined)?.images?.some(pin => pin.role === 'end')))
      throw new Error('scene_image_scope: Muse accepts composition guides only. Remove explicit frame pins before planning.');
    const role = muse ? 'image_references' : first ? 'start_image' : last ? 'end_image' : 'image_references';
    const label = labelFor(role, image.path);
    const owner = image.character ?? image.reference?.character;
    const id = image.reference?.id;
    if (owner) {
      const panel = image.role === 'character' ? (id?.split('-').at(-1) ?? 'face') : image.role;
      name(owner + '.' + panel, label);
    }
    if (id) name(id + '.image', label);
    if (image.role === 'start' || image.role === 'composition' && !id?.startsWith(image.shotId + '-guide-')) name(image.shotId + '.image', label);
    if (last) name(image.shotId + '.end', label);
    const shotNo = shotIndex + 1;
    if (!id && !owner && role === 'image_references' && image.role !== 'start' && image.role !== 'composition')
      name(image.shotId + '-' + image.role + '.image', label);
    const purpose = image.reference ? referenceDescription(image.reference) : image.role + ' composition for shot ' + shotNo;
    const uses = imageUses.get(label) ?? [];
    uses.push({shotId:image.shotId, words:(owner ? owner + ' ' : '') + purpose.replace(/\.$/, '') + '.'});
    imageUses.set(label, uses);
  }
  for (const [label, uses] of imageUses) descriptions.add(label + ' provides ' + referenceUsesByShot(uses, timeline.shotIds));
  const { seedanceMedia } = load('../../skills/_shared/video-selection.js') as {
    seedanceMedia(card: Record<string, unknown>): {
      referenceVideoPaths?: string[];
      referenceAudioPaths?: string[];
      referenceVideoUrls?: string[];
      referenceVideoTaskIds?: string[];
      omniReferenceTaskType?: string;
      generateAudio?: boolean;
    };
  };
  const cardMedia = cards.map((card) => seedanceMedia(card));
  const audioChoices = new Set<boolean>();
  for (const [index, media] of cardMedia.entries()) {
    if (media.generateAudio !== undefined) audioChoices.add(media.generateAudio);
    if ((cards[index].sound as {audioSource?: string} | undefined)?.audioSource === 'speech') audioChoices.add(false);
  }
  if (!muse && /^(?:Audio:\s*)?silent\b/i.test(direction.sound?.trim() ?? '')) audioChoices.add(false);
  if (options.generateAudio !== undefined) audioChoices.add(options.generateAudio);
  if (muse && audioChoices.has(false))
    throw new Error('Higgsfield Muse always renders a native audio track. Describe silence in the prompt.');
  if (audioChoices.size > 1)
    throw new Error('scene_audio_conflict: all shots and the requested Higgsfield take must agree on generated audio');
  const generateAudio = [...audioChoices][0] ?? true;
  if (
    cardMedia.some(
      (m) =>
        m.referenceVideoUrls?.length ||
        m.referenceVideoTaskIds?.length ||
        (m.omniReferenceTaskType && m.omniReferenceTaskType !== 'reference'),
    )
  )
    throw new Error(
      'Higgsfield storyboard scenes require local reference files. Remote task IDs and edit modes cannot identify the approved inputs.',
    );
  const motions = [
    ...new Set([
      ...(direction.motionReferencePaths ?? []),
      ...cardMedia.flatMap((m) => m.referenceVideoPaths ?? []),
    ]),
  ];
  let mode: HiggsfieldScene['mode'];
  if (muse) {
    const videos = cards.map(card => (card.visual as {video?:Pick<SceneVideoDirection, 'sourceVideoPath'|'continuation'>})?.video);
    const edits = new Set([direction.sourceVideoPath, ...videos.map(v => v?.sourceVideoPath)].filter(Boolean));
    const continuations = [direction.continuation, ...videos.map(v => v?.continuation)];
    if (continuations.some(c => c && 'previousShotId' in c))
      throw new Error('scene_inputs_unsupported: continuation.previousShotId is supported only on gateway MiniMax H3; use sourceVideoPath on Higgsfield Muse.');
    if (continuations.some(c => c && 'previousVideoId' in c))
      throw new Error('Higgsfield Muse needs a local continuation clip. A Meta video ID cannot identify a Higgsfield input.');
    const previous = new Set(continuations.flatMap(c => c && 'sourceVideoPath' in c ? [c.sourceVideoPath] : []));
    if (edits.size + previous.size > 1 || edits.size && motions.length)
      throw new Error('Higgsfield Muse edits need exactly one source video. Choose one edit or continuation input.');
    mode = edits.size ? 'video_edit' : previous.size ? 'video_extend' : 'generate';
    const source = [...edits, ...previous][0];
    if (source) {
      const label = labelFor('video_references', realpathSync(path.resolve(episode, 'storyboard', source)));
      name('source.video', label);
      descriptions.add(mode === 'video_edit' ? 'Edit ' + label + '.' : 'Continue from the last frame of ' + label + '.');
    }
  }
  for (const [i, file] of motions.entries()) {
    const label = labelFor('video_references', realpathSync(path.resolve(episode, 'storyboard', file)));
    name('motion' + (i + 1) + '.motion', label);
    name('motion' + (i + 1) + '.video', label);
    descriptions.add(file.endsWith('-cuboid.mp4') ? cuboidDirection(label) : label + ' guides motion.');
  }
  const cast = (
    board.SB_DOC as
      | { characters?: Record<string, unknown>[] | Record<string, Record<string, unknown>> }
      | undefined
  )?.characters;
  const actors: Record<string, unknown>[] = Array.isArray(cast) ? cast : Object.entries(cast ?? {}).map(([id, actor]) => ({ ...actor, id }));
  const speakers = new Map<string, SpeakerVoice>(),
    warnings: string[] = [];
  const voices = new Map<string, string>(),
    owners = new Map<string, string>();
  const turns = timeline.shots.flatMap(shot => (shot.dialogue ?? []).map(turn => ({...turn, shotId: shot.shotId})));
  for (const turn of turns) {
    if (turn.frame !== undefined)
      throw new Error('scene_dialogue_timing: Higgsfield cannot pin the exact onset of ' + turn.shotId + '/' + turn.lineId + ' at frame ' + turn.frame);
    if (!generateAudio) throw new Error('scene_dialogue_audio_required: the scene has native dialogue');
    if (!turn.speaker) throw new Error('Higgsfield needs a named speaker for each line');
    if (!speakers.has(turn.speaker)) {
      const card = cards[timeline.shotIds.indexOf(turn.shotId)];
      const actor = resolveCharacterVoice(
        actors.find((a) => a.id === turn.speaker) ?? { id: turn.speaker },
        { board, episode, shot: card },
        warnings,
      );
      speakers.set(turn.speaker, {
        speaker: turn.speaker,
        name: String(actor.name || turn.speaker),
        description: voiceDescription(actor),
        tts: (actor.tts ?? {}) as Record<string, unknown>,
      });
    }
    if (direction.dialogueVoice === 'model_generated') continue;
    if (!turn.voice) throw new Error('scene_speech_references: pin the approved voice for ' + turn.speaker);
    const { sha256, path: file } = turn.voice;
    if (
      (owners.has(sha256) && owners.get(sha256) !== turn.speaker) ||
      (voices.has(turn.speaker) && voices.get(turn.speaker) !== sha256)
    )
      throw new Error('scene_speech_references: keep one distinct pinned sample per speaker');
    owners.set(sha256, turn.speaker);
    voices.set(turn.speaker, sha256);
    const label = labelFor('audio_references', file);
    const speaker = speakers.get(turn.speaker)!;
    Object.assign(speaker, {
      reference: turn.voice,
      submittedReference: { path: file, sha256 },
      audioIndex: Number(label.match(/\d+$/)?.[0]),
      voiceRevision: sha256,
    });
    name(turn.speaker + '.voice', label);
    descriptions.add(label + ' supplies the speaking timbre for ' + turn.speaker + '.');
  }
  const soundRefs = [...new Set(cardMedia.flatMap((m) => m.referenceAudioPaths ?? []))];
  for (const [i, file] of soundRefs.entries()) {
    const label = labelFor('audio_references', realpathSync(path.resolve(episode, 'storyboard', file)));
    name('sound' + (i + 1) + '.soundtrack', label);
    name('sound' + (i + 1) + '.audio', label);
    descriptions.add(label + ' guides the scene sound.');
  }
  const count = (role: HiggsfieldRole) => medias.filter((m) => m.role === role).length;
  if (
    count('start_image') + count('end_image') + count('image_references') > spec.imageLimit ||
    count('audio_references') > spec.audioLimit ||
    count('video_references') > spec.videoLimit
  )
    throw new Error('Higgsfield reference count exceeds the ' + options.model + ' model limit.');
  if (!medias.some((m) => ['start_image', 'end_image', 'image_references'].includes(m.role)))
    throw new Error('shot_image_required: provide the approved scene pictures');
  if (options.model === 'magi_2') {
    if (
      (count('end_image') && !count('start_image')) ||
      (count('start_image') && medias.some((m) => m.role.endsWith('_references')))
    )
      throw new Error(
        'MAGI 2 accepts start/end frames or reference media separately; choose the frame mode on the board.',
      );
  }
  if (options.model === 'magi_2' || options.model === 'seedance_2_5') {
    for (const role of ['audio_references', 'video_references']) {
      const durations = medias.filter((m) => m.role === role).map((m) => sampleSeconds(m.sourcePath) ?? 0);
      if (durations.some(s => s <= 0 || options.model === 'magi_2' && s < 2) || durations.reduce((sum,s) => sum+s,0) > 30)
        throw new Error(options.model + ' needs readable ' + role + ' with at most 30 seconds total' +
          (options.model === 'magi_2' ? ' and at least 2 seconds per clip.' : '.'));
    }
  }
  if (muse) {
    const limits = HIGGSFIELD_MODELS[HIGGSFIELD_MUSE];
    const seconds = medias.filter(m => m.role === 'video_references').map(m => sampleSeconds(m.sourcePath) ?? 0);
    if (seconds.some(s => s < limits.minVideoSeconds) || seconds.reduce((sum, s) => sum + s, 0) > limits.maxVideoSecondsTotal)
      throw new Error('Higgsfield Muse needs videos of at least 4 seconds each and at most 30 seconds combined.');
  }
  const boundTurns = turns.map(turn => {
    if (muse) {
      const face = turn.speaker + '.face';
      const shot = cards[timeline.shotIds.indexOf(turn.shotId)];
      const lines = shot.narration as {id?:string; voiceoverKind?:string}[] | undefined;
      const inner = lines?.find(line => line.id === turn.lineId)?.voiceoverKind === 'inner_thought';
      const delivery = turn.delivery === 'voiceover'
        ? (inner ? 'private inner voice, lips still' : 'narration over the picture, lips still')
        : turn.delivery === 'off_screen' ? 'voice from outside the frame' : 'speaks';
      return [
        turn.direction, turn.speaker,
        turn.delivery === 'on_screen' && labels.has(face) && !ambiguous.has(face) && 'from ' + labels.get(face),
        delivery + (turn.voice ? ' in the voice of ' + labels.get(turn.speaker + '.voice') : '') + ':',
        '"' + turn.text + '"',
      ].filter(Boolean).join(' ');
    }
    return [turn.direction, turn.speaker, turn.delivery === 'off_screen' ? 'speaks off screen:' : 'says:',
      '"' + turn.text + '"'].filter(Boolean).join(' ');
  });
  const shots = sceneTimelineWords({ ...timeline, audio: undefined }, direction, {
    modelFacing: true,
    modelPacedCuts: true,
    cutTiming: 'action_beats',
    writer: 'seedance',
    describeDelivery: true,
    boundTurns,
  });
  const continuity = direction.referenceContinuity;
  const guidance = continuity
    ? [continuity.opening, continuity.bridge, continuity.closing, ...continuity.groups.map((g) => g.action)]
    : [];
  const composed = [
    direction.oneTake && 'One continuous take.',
    direction.action,
    direction.emotion,
    direction.camera,
    ...Object.entries(coverage.common).map(([k, v]) => attributeWords(k, v)),
    ...direction.openingPositions.map((row) => row.character + ' starts here: ' + row.position),
    ...descriptions,
    ...guidance,
    shots,
    direction.sound,
    videoTextPolicy(),
  ]
    .filter(Boolean)
    .join('\n');
  const binding = {
    slots: [...labels].filter(([k]) => !ambiguous.has(k)).map(([key, label]) => ({ key, label })),
    ambiguous: [...ambiguous],
    unlabeled: [],
  };
  const lines = turns.map((turn) => turn.text);
  const symbolic = (text: string) => scenePromptTemplate(text, binding, '', lines).promptTemplate;
  const composedTemplate = symbolic(composed);
  const sourceSound = load('../../skills/_shared/music-spotting.js').sourceMusicDirection(board,cards[0]?.scene);
  const template = [withOpeningSoundCues(direction.prompt ?? composedTemplate, cards), sourceSound].filter(Boolean).join('\n');
  const resolved = resolveScenePrompt(template, binding, {strictReferences: true, composed: lines.join('\n'), lines});
  const error = resolved.issues.find(issue => issue.level === 'error');
  if (error) throw new Error(error.code + ': ' + error.detail);
  let prompt = resolved.prompt;
  if (direction.prompt !== undefined) {
    const headings = [...prompt.matchAll(/^Shot (\d+):/gm)].map(match => Number(match[1]));
    if (cards.length > 1 && (headings.length !== cards.length || headings.some((n, i) => n !== i + 1)))
      throw new Error(
        'scene_split_required: keep each numbered shot of the approved scene in the Higgsfield prompt',
      );
    const castIds = new Set([...speakers.keys(), ...direction.openingPositions.map(row => row.character),
      ...cards.flatMap(card => requiredCharacters(card).map(person => person.character))]);
    const promptCast = [...castIds].map(speaker => ({
      speaker, name: speakers.get(speaker)?.name || String(actors.find(person => person.id === speaker)?.name || speaker),
    }));
    assertSceneDialogue(
      symbolic(prompt),
      timeline.shots.flatMap((shot, i) => (shot.dialogue ?? []).map(t => ({
        speaker: t.speaker, tts: t.text, delivery: t.delivery, inlineCue: t.direction, shotNumber: cards.length > 1 ? i + 1 : undefined,
        ...(muse && t.voice ? {voiceLabel:'{' + t.speaker + '.voice}'} : {}),
      }))),
      promptCast,
      composedTemplate,
      turns.length > 0,
      false,
      true,
    );
    // The provider receives generic media IDs. Keep the board's owner and purpose for every role.
    const authoredLines = new Set(resolved.prompt.split('\n').map(line => line.trim()));
    const requiredRoles = [...descriptions].filter(line => !authoredLines.has(line));
    prompt = [...requiredRoles, resolved.prompt].join('\n');
  }
  if (nonEnglishOutsideQuotes(prompt, lines))
    throw new Error('video_prompt_language: use English for direction and quote the original dialogue.');
  if (muse && parseMuseAudioCopyDirectives(prompt).length)
    throw new Error('muse_audio_copy_forbidden: episode voices are timbre references only');
  if ([...prompt].length > 20000) throw new Error('scene_prompt_too_long: shorten the complete Higgsfield scene');
  const castVoices = [...speakers.values()];
  warnings.push(
    ...sampleOverlapWarnings(
      castVoices,
      turns.map((t) => ({ speaker: t.speaker, tts: t.text })),
    ),
  );
  const voiceContinuity = castVoices.length
    ? continuityRecord(
        direction.dialogueVoice === 'model_generated' ? 'model_generated' : 'reference_voice',
        castVoices,
        warnings,
        { turns },
      )
    : undefined;
  return {
    args: { ...options, ...(mode ? {mode} : {}), generateAudio, durationSeconds, prompt, medias },
    timeline,
    voiceContinuity,
    slots: binding.slots,
    template,
  };
}
