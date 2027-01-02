import { playbackNotes } from './shot-composition.js';
import { usesGeneratedVoice } from './scene-prompt-profile.js';
import { HIGGSFIELD_MUSE } from './higgsfield-contract.js';
import { acceptsLocalH3Model, resolveLocalH3RenderSelection } from './fasth3-omni.js';
import { hasVideoSubjectReferences } from './video-image-inputs.js';
import { assertSpeechRenderCapacity, selectedVideoTool } from './video-routing.js';
import { resolveCharacterVoice } from './video-voice.js';
import { speechVideoCapabilities, VIDEO_ADAPTERS } from './video-registry.js';
/** Model-independent dialogue addressing, revision tracking and media dependencies. */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { replaceBoardFile } from './routing-files.js';
import { basename, dirname, resolve, join, relative } from 'node:path';
import { z } from 'zod';
import * as nodeModule from 'node:module';
import { execFileSync } from 'node:child_process';
const voiceContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/character-voice.js') as { generationVoiceErrors(voice: unknown, proof: unknown, line?: unknown): string[] };
const characterSpeechContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/character-speech.js') as {
  characterSpeech(character: unknown, context?: {boardDir: string; board: unknown}): Character;
  verifiedSpeechGeneration(audioPath: string, proof: unknown, voice: unknown, line: unknown, options?: {required: boolean; referenceSha256?: string}): NonNullable<z.infer<typeof speechManageSchema>['generation']>;
  conditioningAudioSha256(videoPath: string): string | undefined;
};
import { contract, readBoard, scenesPath, serializeBoard } from './storyboard.js';
import { actingSchema, compileActing } from './speech-acting.js';
import { resolveTtsModel } from './tts-models.js';
import { ASTRA_VIDEO_MAX_PROMPT_CHARS } from './astra-video-client.js';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
import { compileVideoPrompt, sceneShotNotes } from './video-prompt.js';
import { refreshVideoReview } from './video-review.js';

const speechSpanContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/speech-span.js') as {
  inspect(file: string): { status: string; peakDb?: number; span: { startSeconds: number; endSeconds: number; clipSeconds: number; leadSilenceSeconds: number; tailSilenceSeconds: number } | null };
  measure(file: string): { startSeconds: number; endSeconds: number; clipSeconds: number; leadSilenceSeconds: number; tailSilenceSeconds: number } | null;
  suggestTrim(span: unknown, scene: unknown): { edit: { in?: number; out?: number }; durationSeconds: number } | null;
};
type AudioSignalStatus = 'missing' | 'silent' | 'signal';
const audioSignalContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/audio-signal.js') as {
  inspect(file: string): { status: AudioSignalStatus };
};
function requireNativeVideo(file: string) {
  let signal: AudioSignalStatus;
  try {
    // Uppercase V excludes an album cover embedded in an audio file.
    const frame = execFileSync('ffmpeg', ['-v','error','-nostdin','-xerror','-i',file,'-map','0:V:0',
      '-frames:v','1','-vf','scale=1:1','-pix_fmt','gray','-f','rawvideo','-'], {timeout:30000,stdio:['ignore','pipe','pipe']});
    if (frame.length !== 1) throw new Error('No decoded frame');
    signal = audioSignalContract().inspect(file).status;
  } catch {
    throw new Error('native_speech_media_invalid: supply a decodable video with its original audible soundtrack');
  }
  if (signal === 'missing') throw new Error('native_speech_missing: the video has no audio stream; regenerate the missing dialogue before attaching this clip');
  if (signal === 'silent') throw new Error('native_speech_silent: the decoded soundtrack is below -60 dBFS throughout; regenerate the missing dialogue before attaching this clip');
}
const actingContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/scene-acting.js') as { withThoughtClock<T>(scene:T, owners:unknown):T; resolvedStyle(voice: unknown, acting: unknown): string | undefined; directionSupport(voice: unknown, acting: unknown): { stylePrompt?: string; supported: boolean; warnings: string[] }; speechRevisionPayload(line: unknown, voice: unknown): unknown; scenePerformancePayload(scene: unknown): unknown; VIDEO_TEXT_POLICY: string; sceneVideoPrompt(performance: unknown[], mode: string, scene?: unknown): string; planScenePerformance(scene: unknown, measureAudio: (line: Line) => number | null): {performance: Record<string, unknown>[]; durationSeconds: number | null; timing: string; warnings: string[]} };
export { actingSchema } from './speech-acting.js';
const delivery = z.enum(['voiceover', 'on_screen', 'off_screen']);
export const speechManageSchema = z.object({
  path: z.string().min(1),
  action: z.enum(['prepare', 'list', 'update', 'attach_audio', 'plan_audio', 'plan_video', 'attach_video', 'retime']),
  shotId: z.string().optional(), lineId: z.string().optional(), speaker: z.string().optional(), query: z.string().optional(),
  expectedRevision: z.string().optional(),
  patch: z.object({ tts: z.string().min(1).optional(), sub: z.string().optional(), speaker: z.string().min(1).optional(), delivery: delivery.optional(), voiceoverKind: z.literal('inner_thought').nullable().optional(), acting: actingSchema.nullable().optional() }).strict().optional(),
  audioPath: z.string().optional(), videoPath: z.string().optional(), tool: z.string().optional(),
  reuse: z.literal('tail_trim').optional(),
  timingPatch: z.object({ speechBoundActions: z.boolean().optional(), actions: z.array(z.tuple([z.number().int().nonnegative(), z.number().finite().positive()])).optional() }).strict().optional(),
  generation: z.object({ generator: z.string().min(1), voiceSettings: z.record(z.unknown()), text: z.string().min(1), language: z.string().min(1).optional(), receiptPath:z.string().min(1).optional() }).strict().optional(),
  capabilities: z.object({ provider: z.string().min(1), model: z.string().min(1), audioConditioning: z.boolean(), lipSync: z.boolean(), postLipSync: z.boolean(), nativeSpeech: z.boolean().optional(), nativeVoiceover: z.boolean().optional(), evidence: z.string().min(1) }).strict().optional(),
}).strict();
type Line = { id?: string; speaker?: string; tts: string; sub?: string; delivery?: z.infer<typeof delivery>; acting?: z.infer<typeof actingSchema> | null; audio?: { path: string; sha256: string; revision: string; status: string; generation: NonNullable<z.infer<typeof speechManageSchema>['generation']> }; [key: string]: unknown };
type Character = { voiceReference?: {path: string; sha256: string}; id: string; name?: string; tts?: Record<string, unknown> };
const hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const nativeAllBinding = (binding: Record<string, unknown>) =>
  ['gemini-omni', 'muse', 'wan', 'kling'].includes(String(binding.provider)) ||
  binding.provider === 'higgsfield' && binding.model === HIGGSFIELD_MUSE ||
  binding.provider === 'mlx' && Boolean(object(binding.capabilities).nativeVoiceover);
const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const speechContract = () => nodeModule.createRequire(import.meta.url)('../../skills/_shared/speech-contract.js') as {
  invalidateVoiceoverChange(shot: unknown, before: unknown[]): boolean;
  assertNoPostLipSync(value: unknown): void; hasPostLipSync(value: unknown): boolean;
  episodeVideoReceipts(shots:unknown[],board:string,input:string):{sceneRenders:Map<string,{fps:number;num_frames:number;shots:{shot_id:string;start_frame:number;end_frame:number}[]}>};
  assertVideoSpeechProvenance(file:string, sha256:string, plan:unknown, receipts:unknown):string|undefined;
  externalPictureSource(file:string):{version:2;picture:string;encodedPicture:string;audio?:string}|undefined;
  videoPerformanceSource(file:string, silentConditioned:boolean):{version:2;picture:string;encodedPicture:string;audio?:string};
  assertVideoPerformanceOwnership(shots:unknown[], boardDir:string, candidate:unknown,receipts:unknown):void;
};
const videoSeconds = (file: string) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'default=nw=1:nk=1', file],
  { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).trim());
/** Keep the storyboard player on the bound clip without replacing authored multi-cut edits. */
function syncProductionClip(scene: Record<string, unknown>, boardDir: string, videoPath: string, oldClip: unknown, warnings: string[]) {
  const production = object(scene.productionPlan), cuts = production.cuts;
  if (Array.isArray(cuts) && cuts.length) {
    const cut = object(cuts[0]);
    if (cuts.length !== 1 || cut.kind !== 'generated_video' || Number(cut.start ?? 0) !== 0
      || typeof oldClip !== 'string' || typeof cut.path !== 'string' || resolve(boardDir, cut.path) !== resolve(boardDir, oldClip)) {
      warnings.push('The bound video changed; the authored production cuts were preserved and need an explicit edit before playback uses this clip.');
      return;
    }
    try {
      if (Math.abs(Number(cut.seconds) - videoSeconds(resolve(boardDir, oldClip))) > 0.05) {
        warnings.push('The existing production cut has an authored duration; it was preserved for an explicit edit.');
        return;
      }
    } catch {
      warnings.push('Could not verify the existing production cut duration; it was preserved for an explicit edit.');
      return;
    }
  }
  try {
    const seconds = videoSeconds(videoPath);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Missing video duration');
    scene.productionPlan = { ...production, cuts: [{ kind: 'generated_video', path: relative(boardDir, videoPath), start: 0, seconds }] };
    return seconds;
  } catch {
    warnings.push('Could not measure the bound video stream; production cuts were not changed.');
  }
}

// A source soundtrack uses the existing sync edit lane. Keep authored moving
// joins, layered cuts and audio margins on their separate assembly audio.
function bindGeneratedSoundtrack(scene: Record<string, unknown>, transition: string, nextTransition: string,
  clipSeconds: number | undefined, videoSha256:string, warnings:string[], directory:string) {
  const { carry } = nodeModule.createRequire(import.meta.url)('../../skills/produce/references/edit-plan.js') as { carry: RegExp };
  const edit = object(scene.edit);
  const visual = object(scene.visual);
  if (!clipSeconds || edit.pre || edit.post || visual.slide || visual.reuse !== undefined || object(visual.video).groupPlan ||
      scene.type === 'broll' || scene.type === 'outro' || carry.test(transition) || carry.test(nextTransition) ||
      (transition.startsWith('dip') && edit.pre !== 0)) return false;
  const start = Number(edit.in ?? 0);
  const end = edit.out ?? (typeof scene.duration === 'number' ? start + scene.duration : clipSeconds);
  if (Array.isArray(scene.moments) && scene.moments.length && typeof end === 'number') {
    const read = typeof scene.scene === 'number' && typeof scene.id === 'string'
      ? playbackNotes().receipt(directory,scene.scene).shots[scene.id] : undefined;
    const windows = playbackNotes().intervals(scene,read,videoSha256) ?? [];
    for (const w of windows) {
      if (w.start < start-1e-6 || w.end > clipSeconds+0.001 || w.end > end+1e-6)
        throw new Error('observed_read_trim: keep the visible interval for '+w.momentId+' in this clip.');
    }
    if (!windows.length && scene.moments.some(m=>object(m).requiresRead || object(m).readWindow) &&
        edit.out === undefined && end < clipSeconds-0.001)
      warnings.push('observed_read_unverified: check that the automatic cut keeps the last visible cue in this clip.');
  }
  if (typeof end !== 'number' || !Number.isFinite(end) || end <= start || end > clipSeconds + 0.001) return false;
  if (edit.out === undefined && typeof scene.duration === 'number') scene.edit = { ...edit, out: end };
  scene.sound = { ...object(scene.sound), audioSource: 'video' };
  return true;
}
export function speechRevision(line: Line, character: Character | undefined): string {
  return hash(JSON.stringify(actingContract().speechRevisionPayload(line, character?.tts)));
}
function currentAudio(line: Line, character: Character | undefined): boolean {
  try {
    if (line.audio) characterSpeechContract().verifiedSpeechGeneration(line.audio.path, line.audio.generation, character?.tts, line,
      {required: character?.tts?.engine === 'mlx-audio', referenceSha256: character?.voiceReference?.sha256});
    return !!line.audio && line.audio.revision === speechRevision(line, character) && line.audio.generation?.text === line.tts &&
      voiceContract().generationVoiceErrors(character?.tts,line.audio.generation,line).length===0 &&
      existsSync(line.audio.path) && hash(readFileSync(line.audio.path))===line.audio.sha256;
  } catch { return false; }
}
export function speechAudioPlan(line: Line, character: Character | undefined, context?: {boardDir: string; board: unknown}) {
  if (character) character = characterSpeechContract().characterSpeech(character, context);
  const voice = character?.tts;
  if (!voice) throw new Error('Missing pinned character voice');
  // Validate the identity before building raw adapter arguments.
  const validator = nodeModule.createRequire(import.meta.url)('../../skills/_shared/character-voice.js');
  const invalid = validator.voiceErrors(voice) as string[];
  if (invalid.length) throw new Error(invalid.join('; '));
  const direction = actingContract().directionSupport(voice, line.acting);
  const language = validator.normalizeLanguage(voice.language) as string;
  const compiled = compileActing(line.tts, line.acting || undefined, {...voice,language});
  if (compiled.generator === 'tts_local_voxcpm2' && character?.voiceReference) {
    Object.assign(compiled.generation, {referenceAudio: character.voiceReference.path, referenceSha256: character.voiceReference.sha256});
  }
  const modelContract = resolveTtsModel(String(voice.engine), typeof voice.model === 'string' ? voice.model.trim() : undefined);
  return {...compiled, capabilities: modelContract, arguments:compiled.generation, expectedText:line.tts, speechRevision:speechRevision(line,character), language, direction, review:'not_reviewed'};
}

function inspectionAudioPlan(line: Line, character: Character | undefined, context?: {boardDir: string; board: unknown}) {
  if (!character?.tts) return {available:false, warnings:['Missing pinned character voice'],review:'not_reviewed'};
  try { return {available:true,...speechAudioPlan(line,character,context)}; }
  catch (error) { return {available:false,warnings:[error instanceof Error ? error.message : String(error)],review:'not_reviewed'}; }
}
function audioProvenanceStatus(line: Line, character: Character | undefined): string {
  if (!line.audio) return 'missing';
  if (currentAudio(line,character)) return 'current';
  const voice=character?.tts;
  const historical=['supertonic','mlx'].includes(String(voice?.engine)) || (voice?.engine==='elevenlabs' && ['eleven_v3','eleven_v3_conversational','eleven_multilingual_v2','eleven_flash_v2_5','eleven_turbo_v2_5'].includes(String(voice?.model)));
  try {
    if(historical && line.audio.revision===speechRevision(line,character) && line.audio.generation?.text===line.tts && hash(readFileSync(line.audio.path))===line.audio.sha256) return 'preserved_historical_recording_unverified';
  } catch { /* An unreadable recording remains listed with its original evidence. */ }
  return 'stale_or_missing';
}
function measuredDuration(line: Line): number | null {
  if (!line.audio || !existsSync(line.audio.path)) return null;
  try {
    const value = Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',line.audio.path],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim());
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}
export function speechVideoPlan(input: Line[] | {narration?: Line[]; [key: string]: unknown}, capabilities: z.infer<typeof speechManageSchema>['capabilities'], sceneNo?: number) {
  if (!capabilities) throw new Error('Supply the selected adapter capabilities and their evidence; never infer support from the model name');
  speechContract().assertNoPostLipSync(capabilities);
  const scene = Array.isArray(input) ? {narration:input} : input;
  const lines = scene.narration || [];
  const onScreen = lines.some(line => line.delivery === 'on_screen');
  const nativeVoiceover = capabilities.nativeVoiceover;
  if (nativeVoiceover && lines.length && !capabilities.nativeSpeech)
    throw new Error('voice_lane_required: Gemini Omni needs explicit model_generated delivery');
  // Keep the original performance revision even when Gemini voices a private thought.
  const physicalSpeech = lines.some(line => line.delivery === 'on_screen' || line.delivery === 'off_screen');
  if (!nativeVoiceover && physicalSpeech && lines.some(line => line.delivery === 'voiceover') && (capabilities.nativeSpeech || onScreen && capabilities.audioConditioning))
    throw new Error('msr_speech_route: split physical dialogue and inner thoughts into separate shots, and perform the thought on a route with a native soundtrack');
  const mode = capabilities.nativeSpeech && (physicalSpeech || nativeVoiceover && lines.length) ? 'native' : !onScreen ? 'voiceover' : capabilities.audioConditioning ? 'audio_conditioned' : null;
  if (!mode) throw new Error('Selected adapter cannot synchronize on-screen dialogue. Select a capable adapter; do not silently change the scene to silent acting');
  const notes = sceneShotNotes(scene);
  // The preview fits the ASTRA limit as video_plan does, so an over-limit flag means the authored text itself is too long.
  const astra = capabilities.provider.trim().toLowerCase() === 'astra';
  const nativeScene = nativeVoiceover ? {...scene, narration:lines.map<Line>(nodeModule.createRequire(import.meta.url)('../../skills/_shared/video-selection.js').omniSpeechLine)} : scene;
  const compiled = compileVideoPrompt(nativeScene, { action: notes.action, end: notes.end, sound: notes.sound }, {}, { mode, measureAudio: line => mode === 'native' ? null : measuredDuration(line as Line), validateLanguage: false,
    ...(astra ? { maxCharacters: ASTRA_VIDEO_MAX_PROMPT_CHARS } : {}) });
  const timeline = compiled.performance;
  const videoPrompt = compiled.prompt;
  const promptLength = astra
    ? {characters:videoPrompt.length,maxCharacters:ASTRA_VIDEO_MAX_PROMPT_CHARS,exceeded:videoPrompt.length > ASTRA_VIDEO_MAX_PROMPT_CHARS}
    : undefined;
  const warnings = [...compiled.warnings];
  const foreign = nonEnglishOutsideQuotes(videoPrompt);
  if (foreign) warnings.push(`videoPrompt carries authored text in another language ("${foreign}"); write the video prompt in English before video_plan, which refuses it. Only quoted dialogue keeps the video's language.`);
  if (promptLength?.exceeded) warnings.push(`ASTRA video prompt has ${promptLength.characters} characters; the adapter limit is ${promptLength.maxCharacters}. Shorten repeated descriptions or split at a natural action boundary while preserving necessary actions. The plan is unchanged.`);
  const performancePayload = actingContract().scenePerformancePayload(scene) as Record<string, unknown>;
  const { performance: _performance, narration: _narration, ...reuseContext } = performancePayload;
  return { ...timeline, ...(mode === 'native' && timeline.timing === 'needs_audio_duration' ? { timing: 'model_timed' } : {}), warnings, promptLength, reuseContextRevision:hash(JSON.stringify(reuseContext)), performanceRevision:hash(JSON.stringify(performancePayload)), videoPrompt, textPolicy:'no_visible_text', boundary:sceneNo === undefined ? 'one_shot_per_generation' : 'one_scene_per_generation',
    instructions:(sceneNo === undefined
      ? 'Generate only this shot. Preserve the ordered actions, addressees and reactions, including silent events. Concurrent actions share their speech interval. Match the source frame to the opening state; do not concatenate other shots sharing a reference image.'
      : 'Use video_plan with sceneNo ' + sceneNo + ' to generate the entire scene once. This card describes its own dialogue and actions within that scene.') + ' ' + actingContract().VIDEO_TEXT_POLICY, mode, provider: capabilities.provider, model: capabilities.model, capabilities, audioFirst: lines.length > 0 && mode !== 'native', lineIds: lines.map(line => line.id), review: 'not_reviewed' };
}

export function manageSpeech(args: z.infer<typeof speechManageSchema>, options: {registeredNativeAttachment?:boolean} = {}) {
  args = speechManageSchema.parse(args);
  const before = readFileSync(scenesPath(args.path), 'utf8');
  const { file, win, header, sha256: revision } = readBoard(args.path, before);
  const bound=nodeModule.createRequire(import.meta.url)('../../skills/_shared/flow-voice.js').boundBoard(file);
  if(bound && (args.action==='attach_audio' || args.action==='plan_audio'))
    throw new Error('flow_native_audio_required: use the video soundtrack');
  const mutates = ['prepare', 'update', 'attach_audio', 'attach_video', 'retime'].includes(args.action);
  if (mutates && args.expectedRevision !== revision) throw new Error('Read speech first and supply its current expectedRevision; the storyboard may have changed');
  function checkSpeakers(targets: typeof win.SCENES) {
    for (const shot of targets ?? []) {
      const issue = contract().shotSpeakerFinding(win, shot, win.SCENES!.indexOf(shot));
      if (issue) throw new Error(issue.what);
    }
  }
  if (!['list', 'update', 'prepare'].includes(args.action))
    checkSpeakers(win.SCENES?.filter(shot => !args.shotId || shot.id === args.shotId));
  const doc = object(win.SB_DOC);
  const rawCharacters = doc.characters;
  const voiceWarnings: string[] = [];
  const characters = (Array.isArray(rawCharacters) ? rawCharacters : Object.entries(object(rawCharacters)).map(([id, c]) => ({ ...object(c), id })))
    .map(c => bound ? object(c) : resolveCharacterVoice(object(c), { episode: dirname(dirname(file)), board: win, shot: {} }, voiceWarnings)) as Character[];
  const character = (id: string | undefined) => characters.find(c => c.id === id);
  const audioCharacter = (id: string | undefined) => characterSpeechContract().characterSpeech(character(id), {boardDir: dirname(file), board: win});
  const scenes = win.SCENES!;
  const timedShot = (scene: typeof scenes[number]) => actingContract().withThoughtClock(scene, object(win.STRUCTURE).scenes);
  let changed = false;
  let timing: Record<string, unknown> | undefined;
  let soundtrack: Record<string, unknown> | undefined;
  let clearedTrim: Record<string, unknown> | undefined;
  if (args.timingPatch && args.action !== 'retime') throw new Error('timingPatch is only used by retime');
  if (args.reuse && args.action !== 'attach_video') throw new Error('reuse is only used by attach_video');
  if (args.action === 'prepare') {
    const needsNarrator = object(win.STORY).version !== 'story-v2' || scenes.some(scene =>
      ((scene.narration || []) as Line[]).some(line => !line.speaker));
    if ((needsNarrator || doc.narratorCharacterId !== undefined) &&
        (typeof doc.narratorCharacterId !== 'string' || !character(doc.narratorCharacterId)))
      throw new Error('Set SB_DOC.characters and narratorCharacterId before preparing speech without explicit speakers; no voice is invented');
    let next = Math.max(0, ...scenes.map(s => Number(String(s.id || '').replace(/^s/, '')) || 0));
    for (const scene of scenes) {
      scene.id ||= 's' + String(++next).padStart(4, '0');
      for (const line of (scene.narration || []) as Line[]) {
        line.id ||= 'd-' + randomUUID();
        line.speaker ||= doc.narratorCharacterId;
        line.delivery ||= line.speaker === doc.narratorCharacterId ? 'voiceover' : 'on_screen';
      }
    }
    if (win.STRUCTURE) win.STRUCTURE.nextShotId = Math.max(win.STRUCTURE.nextShotId || 1, next + 1);
    doc.speechPlanVersion = 1; win.SB_DOC = doc; changed = true;
  }
  const all = scenes.flatMap((scene, index) => ((scene.narration || []) as Line[]).map(line => ({ scene, index, line })));
  const selected = all.filter(({ scene, line }) => (!args.shotId || scene.id === args.shotId) && (!args.lineId || line.id === args.lineId) && (!args.speaker || line.speaker === args.speaker || character(line.speaker)?.name === args.speaker) && (!args.query || (line.tts + ' ' + (line.sub || '')).includes(args.query)));
  let invalidated: Record<string, unknown> | undefined;
  let plan: (ReturnType<typeof speechVideoPlan> & { continuity?: unknown }) | undefined;
  if (args.action === 'update' || args.action === 'attach_audio') {
    if (!args.lineId || selected.length !== 1) throw new Error('Select exactly one stable lineId; list candidates for an ambiguous request');
    const { scene, line } = selected[0];
    if (args.action === 'update') {
      if (!args.patch || !Object.keys(args.patch).length) throw new Error('A non-empty dialogue patch is required');
      if (args.patch.speaker && !character(args.patch.speaker)) throw new Error('Unknown speaker id');
      const prior = speechRevision(line, character(line.speaker));
      const oldAudio = line.audio;
      const oldDelivery = line.delivery;
      const priorLines = (scene.narration || []).map(entry => ({...entry}));
      if (args.patch.voiceoverKind && args.patch.delivery && args.patch.delivery !== 'voiceover')
        throw new Error('An inner thought requires voiceover delivery');
      Object.assign(line, args.patch);
      if (args.patch.voiceoverKind) line.delivery = 'voiceover';
      if (line.voiceoverKind === null || line.delivery !== 'voiceover') delete line.voiceoverKind;
      if (args.patch.acting === null) delete line.acting;
      if (args.patch.speaker && object(win.STORY).version === 'story-v2') {
        const group = ((scene.narration || []) as Line[]).indexOf(line) + 1;
        for (const event of Array.isArray(scene.performance) ? scene.performance : []) {
          const performance = object(event);
          if (performance.group === group && ['dialogue', 'narration'].includes(String(performance.kind)))
            performance.character = line.speaker;
        }
      }
      if (speechRevision(line, character(line.speaker)) !== prior) {
        const video = object(object(scene.visual).video);
        const binding = object(video.speechBinding);
        const nativeAllTake = binding.mode === 'native' && nativeAllBinding(binding);
        const changedRoute = !nativeAllTake && speechContract().invalidateVoiceoverChange(scene, priorLines);
        invalidated = { audio: oldAudio || null, video: nativeAllTake || changedRoute || Object.keys(video).length && (line.delivery === 'on_screen' || oldDelivery === 'on_screen' || Object.hasOwn(args.patch, 'acting')) || ['audio_conditioned','post_lipsync'].includes(String(binding.mode)) ? video : null, edit: true };
        delete line.audio;
        // A native-speech clip voiced the old words itself: the stale video, not new audio, is the follow-up.
        if (!nativeAllTake && (binding.mode !== 'native' || line.delivery === 'voiceover')) line.mediaStatus = 'needs_audio';
        if (invalidated.video) video.speechStatus = 'stale';
        scene.speechRevision = (Number(scene.speechRevision) || 0) + 1;
      }
    } else {
      if (!args.audioPath) throw new Error('audioPath is required');
      const audioPath = resolve(dirname(file), args.audioPath);
      if (!args.generation || args.generation.text !== line.tts) throw new Error('Attach the actual generation arguments and exact line text');
      const actor = audioCharacter(line.speaker);
      const voice = actor?.tts;
      const voiceErrors = voiceContract().generationVoiceErrors(voice, args.generation, line);
      if (voiceErrors.length) throw new Error('Generation arguments do not match the pinned character voice: '+voiceErrors.join('; '));
      const bytes = readFileSync(audioPath);
      if (!bytes.length) throw new Error('Audio file is empty');
      const generation = characterSpeechContract().verifiedSpeechGeneration(audioPath, args.generation, voice, line,
        {required: ['astra-genai','mlx-audio'].includes(String(voice?.engine)), referenceSha256: actor?.voiceReference?.sha256});
      const priorAudio = line.audio;
      const audioHash = hash(bytes), lineRevision = speechRevision(line, character(line.speaker));
      const video = object(object(scene.visual).video), binding = object(video.speechBinding);
      const boundAudio = Array.isArray(binding.audio) ? binding.audio.map(object).find(a => a.lineId === line.id) : undefined;
      if (priorAudio?.sha256 !== audioHash || priorAudio?.revision !== lineRevision || (boundAudio && (boundAudio.sha256 !== audioHash || boundAudio.revision !== lineRevision))) {
        const dependsOnSpeech = binding.mode !== 'native' && (line.delivery === 'on_screen' || ['audio_conditioned', 'post_lipsync'].includes(String(binding.mode)));
        invalidated = { audio: priorAudio || null, video: dependsOnSpeech && Object.keys(video).length ? video : null, edit: true };
        if (invalidated.video) video.speechStatus = 'stale';
      }
      line.audio = { path: audioPath, sha256: audioHash, revision: lineRevision, status: 'not_reviewed', generation };
      line.mediaStatus = 'audio_ready';
    }
    const clock = actingContract().planScenePerformance(timedShot(scene), measuredDuration);
    timing = { shotId: scene.id, storedSeconds: scene.duration, measuredSeconds: clock.durationSeconds,
      warnings: clock.warnings, nextAction: 'retime', review: 'not_reviewed' };
    changed = true;
  }
  if (args.action === 'retime') {
    const scene = scenes.find(item => item.id === args.shotId);
    if (!scene || args.lineId || args.speaker || args.query) throw new Error('Retime one complete shot by shotId');
    for (const line of (scene.narration || []) as Line[]) {
      if (!currentAudio(line, character(line.speaker))) throw new Error('Attach current speech before retiming');
    }
    const contract = nodeModule.createRequire(import.meta.url)('../../skills/_shared/performance-retiming.js');
    const result = contract.retime(timedShot(scene), args.timingPatch || {}, measuredDuration);
    scene.performance = result.scene.performance;
    scene.duration = result.scene.duration;
    const video = object(object(scene.visual).video);
    if (Object.keys(video).length) video.speechStatus = 'stale';
    timing = { shotId: scene.id, previousSeconds: result.previousSeconds, durationSeconds: result.plan.durationSeconds,
      performance: result.plan.performance, warnings: result.plan.warnings,
      nextAction: 'compose_and_prepare_video', review: 'not_reviewed' };
    invalidated = { video, edit: true }; changed = true;
  }
  if (args.action === 'plan_video' || args.action === 'attach_video') {
    speechContract().assertNoPostLipSync({tool:args.tool, capabilities:args.capabilities});
    if (args.tool === 'muse_audio2video')
      throw new Error('muse_audio2video_episode_forbidden: episode speech must use native muse_reference or muse_extend, never supplied audio copying');
    if (args.tool === 'wan_extend')
      throw new Error('wan_extend_speech_unsupported: HappyWan extend-video has no voice/audio inputs; use wan_reference for spoken cuts');
    if (args.tool === 'wan_edit')
      throw new Error('wan_edit_speech_unsupported: episode speech must use wan_reference; wan_edit is for non-speaking V2V edits or standalone use');
    if (args.tool && !Object.hasOwn(VIDEO_ADAPTERS,args.tool)) throw new Error('video_tool_unknown: ' + args.tool);
    const scene = scenes.find(item => item.id === args.shotId);
    if (!args.shotId || !scene) throw new Error('Select one existing shot');
    if (selected.some(({line}) => !line.id || !line.speaker || !line.delivery)) throw new Error('Prepare explicit speech before planning video');
    if (args.lineId || args.speaker || args.query) throw new Error('Video planning uses all lines in the shot; remove line filters');
    for (const {line} of selected) actingSchema.nullable().optional().parse(line.acting);
    const episode = dirname(dirname(file));
    const owner = win.STRUCTURE?.scenes?.find(item => item.no === scene.scene);
    const selectedVideo = object(scene.visual?.video);
    speechContract().assertNoPostLipSync({direction:owner?.videoDirection, mode:selectedVideo.mode, operation:selectedVideo.operation,
      route:selectedVideo.route, tool:selectedVideo.tool, strategy:selectedVideo.strategy, capabilities:selectedVideo.capabilities,
      postLipSync:selectedVideo.postLipSync, post_lipsync:selectedVideo.post_lipsync});
    const episodeBoard = basename(dirname(file)) === 'storyboard' && basename(file) === 'scenes.js';
    const adapter = args.tool ? VIDEO_ADAPTERS[args.tool] : undefined;
    const requested = adapter && {engine:adapter.engine, operation:adapter.operation,
      model:args.capabilities?.model ?? (args.tool === 'astra_genai_msr' ? 'ltx-2.5-22b-distilled' : args.tool === 'astra_genai_reference' ? 'minimax-h3' : undefined)};
    const context = nodeModule.createRequire(import.meta.url)('../../skills/_shared/video-selection.js')
      .speechRenderSelection(win, scene, episodeBoard ? episode : undefined, requested) as {
        selection:Parameters<typeof selectedVideoTool>[0]; cards: typeof scenes; route?:Parameters<typeof assertSpeechRenderCapacity>[4]; nativeEpisodeSpeech?: boolean;
      } | undefined;
    let verified: ReturnType<typeof speechVideoCapabilities> | undefined;
    const physical = selected.some(({line}) => line.tts?.trim() && line.delivery !== 'voiceover');
    if (context && (context.selection.operation || context.route || physical || !args.capabilities || args.action === 'attach_video')) {
      const { selection: rawSelection, route } = context;
      const selection = rawSelection.engine === 'mlx' ? resolveLocalH3RenderSelection(rawSelection, route) : rawSelection;
      if (args.tool && adapter?.engine !== selection.engine) throw new Error('model_selection_mismatch: tool does not match selected engine');
      // Another adapter of the selected engine and operation names the same render when its model is eligible (e.g. astra_genai_msr beside astra_genai_scene, or astra_genai_reference on minimax-h3).
      const genaiModelEligible = (name: string, model?: string) =>
        name === 'astra_genai_reference' ? model === 'minimax-h3'
        : name === 'astra_genai_msr' ? model !== 'minimax-h3'
        : name === 'astra_genai_scene' ? (!model || ['ltx-2.5-22b-distilled', 'minimax-h3'].includes(model))
        : true;
      const sameRender = adapter && adapter.engine === selection.engine && adapter.operation === selection.operation &&
        (selection.engine !== 'astra-genai' || genaiModelEligible(args.tool!, selection.model)) &&
        (selection.engine !== 'mlx' || !selection.model || acceptsLocalH3Model(args.tool!, selection.model));
      const tool = sameRender ? args.tool : selection.engine === 'astra-genai' && selection.model === 'minimax-h3' && selection.operation === 'reference'
        ? 'astra_genai_scene' : selectedVideoTool(selection, selection.operation, route);
      if ((route || args.tool) && (!tool || args.tool && args.tool !== tool))
        throw new Error('scene_speech_route: the complete scene requires ' + selection.operation);
      const generatedVoice = usesGeneratedVoice(tool, owner?.videoDirection?.dialogueVoice);
      verified = speechVideoCapabilities(selection.engine, selection.model || selection.engine, selection.operation,
        route ? route.mode === 'reference' : hasVideoSubjectReferences(scene), generatedVoice);
      if (verified.nativeSpeech && selection.engine === 'mlx' && context.nativeEpisodeSpeech) {
        verified = { ...verified, nativeVoiceover: true };
      }
      if (tool && (route || verified.nativeSpeech && !generatedVoice)) {
        assertSpeechRenderCapacity(tool, selection.model, owner, context.cards, route ?? {mode:'reference'});
      }
    } else if (options.registeredNativeAttachment && args.action === 'attach_video' && physical && args.capabilities?.nativeSpeech) {
      throw new Error('video_operation_missing: select the registered video tool to verify its speech capabilities');
    }
    if (verified) {
      if (args.capabilities && (args.capabilities.provider !== verified.provider || args.capabilities.model !== verified.model ||
          args.capabilities.audioConditioning !== verified.audioConditioning || args.capabilities.lipSync !== verified.lipSync || args.capabilities.postLipSync !== verified.postLipSync ||
          args.capabilities.nativeVoiceover !== undefined && args.capabilities.nativeVoiceover !== Boolean(verified.nativeVoiceover) ||
          Boolean(args.capabilities.nativeSpeech) !== Boolean(verified.nativeSpeech)))
        throw new Error('Caller capabilities disagree with selected adapter registry; use the registered video operation');
      args = { ...args, capabilities: verified };
    }
    plan = speechVideoPlan({...timedShot(scene),narration:selected.map(({line}) => ({...line,audio:currentAudio(line,character(line.speaker))?line.audio:undefined}))}, args.capabilities, owner?.videoDirection ? owner.no : undefined);
    const continuityContract = nodeModule.createRequire(import.meta.url)('../../skills/storyboard/references/shot-continuity.js') as {
      plan(board: unknown, index: number, dir: string): unknown;
    };
    plan = { ...plan, continuity: continuityContract.plan(win, scenes.indexOf(scene), dirname(file)) };
    if (args.action === 'attach_video') {
      if (!args.videoPath) throw new Error('videoPath is required');
      const videoPath = resolve(dirname(file), args.videoPath);
      const bytes = readFileSync(videoPath);
      if (!bytes.length) throw new Error('Video file is empty');
      const videoSha256 = hash(bytes);
      const receipts = speechContract().episodeVideoReceipts(scenes,dirname(file),videoPath);
      const recordedDriver = speechContract().assertVideoSpeechProvenance(videoPath, videoSha256, {...plan,sourceShot:scene,boardDir:dirname(file),board:win}, receipts);
      const renderedScene = receipts.sceneRenders.get(videoPath);
      const renderedShot = renderedScene && renderedScene.shots.length > 1 && renderedScene.shots.find(shot=>shot.shot_id===scene.id);
      for (const card of scenes) {
        const video = object(card.visual?.video), binding = object(video.speechBinding);
        if (!binding.videoSha256 && !speechContract().hasPostLipSync(binding)) continue;
        const source = binding.videoPath ?? video.clip ?? video.src;
        const original = typeof source === 'string' ? resolve(dirname(file),source) : undefined;
        const matches = binding.videoSha256 ? binding.videoSha256 === videoSha256 :
          original && (original === videoPath || existsSync(original) && hash(readFileSync(original)) === videoSha256);
        if (!matches) continue;
        speechContract().assertNoPostLipSync(binding);
        const other = renderedShot && renderedScene?.shots.find(shot => shot.shot_id === card.id);
        const separateShot = other && renderedShot && (other.end_frame <= renderedShot.start_frame || renderedShot.end_frame <= other.start_frame);
        const separatePicture = separateShot && (binding.mode === 'voiceover' || plan.mode === 'voiceover');
        if (physical && binding.videoSha256 && (binding.provider && binding.provider !== plan.provider ||
            binding.model && binding.model !== plan.model || binding.mode && binding.mode !== plan.mode && !separatePicture))
          throw new Error('speech_video_source_mismatch: this video already belongs to a different speech operation or model');
      }
      const native = plan.mode === 'native';
      if (native) requireNativeVideo(videoPath);
      const nativeAudio = native ? speechSpanContract().inspect(videoPath) : undefined;
      const sound = object(scene.sound);
      if (native && sound.audioSource === 'speech') throw new Error('Native video speech lives in the clip soundtrack; sound.audioSource speech would drop it');
      let driverSha256: string | undefined;
      if (plan.mode === 'audio_conditioned') {
        const signal = audioSignalContract().inspect(videoPath).status;
        if (signal !== 'signal') {
          driverSha256 = recordedDriver ?? characterSpeechContract().conditioningAudioSha256(videoPath);
          if (!driverSha256) throw new Error('conditioning_audio_unverified: a silent A2V clip needs its completed generation receipt binding these video bytes to the original conditioning WAV');
        }
      }
      const audio = selected.map(({line}) => {
        // The clip spoke the line text, so the binding records the line revision; there is no line audio.
        if (native) return {lineId:line.id,revision:speechRevision(line, character(line.speaker))};
        if (!line.audio || line.audio.revision !== speechRevision(line, character(line.speaker)) || hash(readFileSync(line.audio.path)) !== line.audio.sha256) throw new Error('Generate and attach current speech before binding video');
        const errors=voiceContract().generationVoiceErrors(character(line.speaker)?.tts,line.audio.generation,line);
        if (line.audio.generation.text!==line.tts || errors.length) throw new Error('Speech generation evidence changed: '+errors.join('; '));
        return {lineId:line.id,sha256:line.audio.sha256,revision:line.audio.revision};
      });
      const generationDriver = plan.mode === 'audio_conditioned' ? recordedDriver ?? driverSha256 : undefined;
      const driverPath = generationDriver && nodeModule.createRequire(import.meta.url)('../../skills/produce/references/compose-speech.js')
        .currentConditioningAudio(scene, dirname(file), {index:scenes.indexOf(scene), timingVersion:doc.performanceTimingVersion,
          driverSha256:generationDriver, includeCardAudio:Boolean(driverSha256), sceneRender:receipts.sceneRenders.get(videoPath),
          sceneCards:scenes.filter(card=>card.scene === scene.scene),characters:doc.characters,audioPath:args.audioPath, sceneAudioPath:owner?.videoDirection?.audio?.path}) as string | undefined;
      const visual = object(scene.visual);
      const video = object(visual.video);
      if ((video.engine && video.engine !== plan.provider) || (video.model && video.model !== plan.model && video.frameModel !== plan.model)) throw new Error('Adapter does not match the selected shot model');
      const priorBinding = object(video.speechBinding);
      const replacement = Boolean(priorBinding.videoSha256 && priorBinding.videoSha256 !== videoSha256);
      const trim = object(scene.edit);
      let sourceEdit = native && replacement ? {} : trim;
      if (renderedShot && renderedScene) {
        const start = renderedShot.start_frame/renderedScene.fps, end = renderedShot.end_frame/renderedScene.fps;
        const kept = replacement ? {} : trim;
        const from = Number(kept.in ?? start), to = Number(kept.out ?? end);
        if (from < start-1e-6 || to > end+1e-6 || !(from < to))
          throw new Error('speech_video_source_mismatch: select a source interval inside the recorded shot');
        sourceEdit = {...trim,in:from,out:to};
      }
      const performanceSource = native || plan.mode === 'audio_conditioned'
        ? speechContract().videoPerformanceSource(videoPath,Boolean(driverSha256)) : speechContract().externalPictureSource(videoPath);
      if (performanceSource) {
        // Replacing a native clip clears trims measured on its predecessor.
        const candidate = {id:scene.id, narration:scene.narration, edit:sourceEdit,
          visual:{video:{speechBinding:{mode:plan.mode,videoPath,videoSha256,audio,performanceSource,conditioningAudioSha256:driverSha256}}}};
        speechContract().assertVideoPerformanceOwnership(scenes,dirname(file),candidate,receipts);
      }
      const performanceChanged = priorBinding.performanceRevision && priorBinding.performanceRevision !== plan.performanceRevision;
      const audioChanged = Array.isArray(priorBinding.audio) && JSON.stringify(priorBinding.audio) !== JSON.stringify(audio);
      const retiming = nodeModule.createRequire(import.meta.url)('../../skills/_shared/performance-retiming.js');
      const tailTrim = args.reuse === 'tail_trim' && priorBinding.videoSha256 === videoSha256 &&
        !audioChanged && Array.isArray(priorBinding.audio) && retiming.prefixCompatible(priorBinding, plan);
      if (args.reuse && !tailTrim) throw new Error('Tail trim requires identical bound audio, unchanged speech/action starts and semantics, and a shorter end. Regenerate changed speech or staging.');
      let quality: Record<string, unknown> = { review: 'not_reviewed', camera: 'not_reviewed', lipSync: 'not_reviewed' };
      try {
        const receipt = JSON.parse(readFileSync(videoPath + '.astra-job.json', 'utf8'));
        // Bind warnings to these exact bytes; a neighbour's receipt is not evidence.
        if (receipt.sha256 === videoSha256) quality = { ...quality, speechSync: receipt.speechSync || null, selection: receipt.selection || null };
        else if (!receipt.sha256 && receipt.videoPath === videoPath)
          quality = { ...quality, unverifiedSpeechSync: receipt.speechSync || null, receiptBinding: 'unverified' };
      } catch { /* Missing review evidence stays explicit, without blocking usable footage. */ }
      let boundSeconds: number | undefined;
      if (priorBinding.videoSha256 === videoSha256 && (performanceChanged || audioChanged) && !tailTrim) {
        plan.warnings.push('Unchanged video bytes retain their original performance and audio binding; the revised performance or speech has not been generated in this footage.');
        video.speechStatus = 'stale';
        invalidated = {video, edit:true};
      } else {
        if (!tailTrim) boundSeconds = syncProductionClip(scene, dirname(file), videoPath, video.clip, plan.warnings);
        // edit.in / edit.out were measured on the clip they trimmed; on other bytes they would cut somewhere else, perhaps into the line.
        const trim = object(scene.edit);
        if (native && replacement && (trim.in !== undefined || trim.out !== undefined)) {
          const { in: sourceIn, out: sourceOut, ...kept } = trim;
          scene.edit = kept;
          clearedTrim = { ...(sourceIn !== undefined ? { in: sourceIn } : {}), ...(sourceOut !== undefined ? { out: sourceOut } : {}),
            note: 'The previous clip\'s trim was removed: it was measured on other footage. Set the shot duration and a new trim from soundtrack.' };
        }
        if (renderedShot) scene.edit = sourceEdit;
        video.clip = args.videoPath;
        video.speechBinding = {...plan,audio,videoPath,videoSha256,quality,
          ...(plan.mode === 'voiceover' && scene.narration?.some(line => line.voiceoverKind === 'inner_thought') && {voiceoverKind:'inner_thought'}),
          ...(performanceSource && {performanceSource}),
          ...(generationDriver && {generationAudioSha256:generationDriver,generationAudioPath:driverPath}), ...(driverSha256 ? {conditioningAudioSha256:driverSha256, conditioningAudioPath:driverPath} : {}),
          ...(tailTrim ? {reuse:{kind:'tail_trim',sourcePerformanceRevision:priorBinding.performanceRevision,
            sourceDurationSeconds:priorBinding.durationSeconds, selectedDurationSeconds:plan.durationSeconds,
            review:'not_reviewed'}} : {})};
        video.speechStatus = 'current';
      }
      if (native) {
        // Where the line sits in the clip: MSR often opens and closes on silent acting. Reported with a trim to listen to, never applied.
        try {
          const span = nativeAudio?.span;
          if (span) {
            const trim = speechSpanContract().suggestTrim(span, scene);
            soundtrack = { ...span, method: 'audio_energy', review: 'not_reviewed', ...(trim ? { suggestedEdit: trim.edit, suggestedDurationSeconds: trim.durationSeconds,
              note: 'Silent acting surrounds the line. If the pause is not the story\'s, set these edit.in / edit.out source seconds and the shot duration with storyboard_apply; times inside the shot (sound.effects atSeconds, music starts) then count from the trimmed start. Listen first: loudness can miss a quiet first or last syllable.' } : {}) };
            if (span.tailSilenceSeconds < 0.1) plan.warnings.push('native_speech_end_at_boundary: audio activity reaches the clip end; inspect the final words for truncation before accepting or trimming. Energy does not verify complete dialogue.');
          } else {
            plan.warnings.push('native_speech_audio_unverified: no sustained speech span could be measured; inspect audio presence and dialogue before accepting this clip.');
          }
        } catch { /* advisory measurement; a clip that cannot be decoded is reported elsewhere */ }
        // The clip's soundtrack carries the dialogue, so it is the card's audio.
        scene.sound = {...sound, audioSource:'video'};
        for (const {line} of selected) if (line.mediaStatus === 'needs_audio') delete line.mediaStatus;
      } else if (plan.mode === 'audio_conditioned') {
        scene.sound = { ...sound, audioSource: driverSha256 ? 'speech' : 'video' };
      } else if (selected.length && plan.mode === 'voiceover') {
        scene.sound = { ...sound, audioSource: 'speech' };
      } else if (!selected.length && sound.audioSource !== 'speech') {
        let status: AudioSignalStatus | undefined;
        try {
          status = audioSignalContract().inspect(videoPath).status;
        } catch {
          plan.warnings.push('Could not decode the bound clip audio; inspect its sound source before assembly.');
        }
        if (status === 'signal' && sound.audioSource === 'video') {
          const end = object(scene.edit).out;
          if (typeof end === 'number' && !(end <= (boundSeconds ?? videoSeconds(videoPath)) + 0.001))
            throw new Error('The replacement cannot cover edit.out; keep the current source or revise the authored trim before attaching it.');
        } else if (status === 'signal') {
          const next = scenes.slice(scenes.indexOf(scene) + 1).find(shot => shot.type !== 'broll' && shot.type !== 'outro');
          const exits = contract().sceneExitPlan(win).incoming;
          const transition = (shot: typeof scene | undefined) => shot ? String(exits.get(scenes.indexOf(shot))?.transition ?? shot.transition ?? 'cut') : '';
          if (!bindGeneratedSoundtrack(scene, transition(scene), transition(next), boundSeconds, videoSha256, plan.warnings, dirname(file)))
            plan.warnings.push('This edit does not use the clip as sync footage. Carry its sound into the separate assembly audio or add post effects and ambience.');
        } else if (status === 'silent' || status === 'missing') {
          const reason = status === 'missing' ? 'has no audio stream' : 'has a silent audio stream';
          if (sound.audioSource === 'video' && (object(scene.edit).out !== undefined ||
              (Array.isArray(sound.effects) && sound.effects.some(effect => ['native', 'input'].includes(String(object(effect).delivery))))))
            throw new Error(`The replacement ${reason}; keep the current source or revise the authored soundtrack and trim before attaching it.`);
          const silentSound = {...sound};
          delete silentSound.audioSource;
          scene.sound = silentSound;
          plan.warnings.push(`The bound speechless clip ${reason}. Add post effects or ambience before completing the mix.`);
        }
      }
      visual.video=video; scene.visual=visual;
      changed = true;
    }
  }
  if (args.action === 'plan_audio' && (!selected.length || selected.some(({line})=>!line.id || !line.speaker || !line.delivery))) throw new Error('Prepare explicit speech before planning audio');
  if (changed && ['update','prepare'].includes(args.action)) checkSpeakers(scenes);
  if (changed) {
    const ids = new Set();
    for (const { scene, line } of all) {
      if (!line.id || ids.has(line.id)) throw new Error('Dialogue ids must be present and unique');
      ids.add(line.id);
      const actor = character(line.speaker);
      if (actor?.tts) continue;
      const owner = win.STRUCTURE?.scenes?.find(item => item.no === scene.scene);
      if (!actor || !['on_screen','off_screen'].includes(line.delivery ?? '') || owner?.videoDirection?.dialogueVoice !== 'model_generated')
        throw new Error(`Missing pinned voice for ${line.speaker}`);
    }
    const work = resolve(dirname(file), '../.work/speech-history');
    mkdirSync(work, { recursive: true });
    const backup = join(work, revision + '.js');
    if (!existsSync(backup)) writeFileSync(backup, before);
    const nextSource = serializeBoard(win, header);
    const tmp = file + '.' + randomUUID() + '.tmp';
    try { writeFileSync(tmp, nextSource); replaceBoardFile(dirname(file), tmp, file, {[file]: revision}); }
    finally { rmSync(tmp, { force: true }); }
    refreshVideoReview(dirname(dirname(file)));
  }
  const audioPlans = args.action === 'plan_audio' ? selected.map(({scene,line}) => {
    const result = speechAudioPlan(line, character(line.speaker), {boardDir: dirname(file), board: win});
    const speechContext = {path: file, lineId: line.id, expectedRevision: revision};
    const generation = {...result.generation, ...(['tts_astra_genai','tts_local_voxcpm2'].includes(result.generator) ? {
      speechContext,
    } : {})};
    return {shotId: scene.id, lineId: line.id, ...result, generation, arguments: generation,
      ttsPlan: {generator: result.generator, generation: result.generation, speechContext}};
  }) : undefined;
  return { revision: hash(readFileSync(file)), changed, invalidated, plan, timing, ...(soundtrack ? {soundtrack} : {}), ...(clearedTrim ? {clearedTrim} : {}), ...(voiceWarnings.length ? {voiceWarnings} : {}), ...(audioPlans ? {audioPlans} : {}), lines: selected.map(({ scene, index, line }) => ({ shot: index + 1, shotId: scene.id, ...line, characterName: character(line.speaker)?.name, voice: character(line.speaker)?.tts, generationPlan: inspectionAudioPlan(line,character(line.speaker),{boardDir: dirname(file), board: win}), audioProvenanceStatus:(line.delivery !== 'voiceover' || nativeAllBinding(object(object(object(scene.visual).video).speechBinding))) && object(object(scene.visual).video).speechStatus !== 'stale' && object(object(object(scene.visual).video).speechBinding).mode==='native'?'native_speech':audioProvenanceStatus(line,character(line.speaker)), speechRevision: speechRevision(line, character(line.speaker)), audioCurrent: currentAudio(line,character(line.speaker)) })) };
}
