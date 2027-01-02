import { createRequire } from 'node:module';
import { LOCAL_VIDEO_MODELS } from './local-video-models.js';
import { HIGGSFIELD_MUSE } from './higgsfield-contract.js';
import { DESKTOP_SCHEMAS } from './astra-genai-desktop.js';
import { z } from 'zod';
import * as seedance from './seedance-client.js';
import * as astra from './astra-video-client.js';
import { GENAI_LTX_VIDEO_MODELS, GENAI_VIDEO_MODELS, genaiTextToVideoSchema, genaiImageToVideoSchema, genaiAudioToVideoSchema, genaiMsrSchema, genaiReferenceSchema } from './astra-genai-video.js';
import {
  FASTH3_EXTEND_OVERLAP_FRAMES,
  FASTH3_FRAME_LIMITS,
  LOCAL_H3_ALL_MODELS,
  LOCAL_H3_FL2VA_MODELS,
  LOCAL_H3_MODELS,
  LOCAL_H3_PACKS,
  isLocalH3Fl2vaModel,
  isLocalH3Model,
  localH3Speaks,
} from './fasth3-omni.js';
import * as mlx from './mlx-serve-client.js';
import { resolveVideoDuration } from './video-duration.js';
import { HOSTED_VIDEO_ROUTES } from './hosted-video-routes.js';
import { minimaxImg2VideoSchema, minimaxReferenceSchema, MINIMAX_MODELS } from './minimax-video.js';
import { formatReferenceLabel, promptGuidance, scenePromptProfile, sceneWritingGuide } from './scene-prompt-profile.js';
import { GENAI_SCENE_MODELS, genaiSceneSchema, H3_FRAMES, H3_SCENE_PICTURES, LTX_SCENE_LIMITS } from './genai-scene.js';
import { OMNI_IMAGES, OMNI_MODEL } from './gemini-omni.js';
import { VEO_CONSTRAINTS } from './veo-video.js';
import { MUSE_CONSTRAINTS, musePictureInputs } from './muse-video.js';
import { WAN_CONSTRAINTS, wanPictureInputs } from './wan-video.js';
import { KLING_CONSTRAINTS, klingPictureInputs } from './kling-video.js';
import sceneLimits from '../../skills/_shared/genai-scene-limits.json' with { type: 'json' };
export { referenceLabel } from './scene-prompt-profile.js';
import { heygenImg2VideoSchema, heygenReferenceSchema } from './heygen-video.js';
import { adapterContracts } from './adapter-parameters.js';

/**
 * How an adapter keeps a character's voice (owner directive 2026-10-31):
 * - reference: a pinned voice sample conditions the speaker's timbre (MSR, Seedance 2.x reference, FastH3)
 * - supplied: the pinned TTS track itself drives the clip (audio-to-video)
 * - none: no character voice input. Some scene operations explicitly allow synthesized dialogue.
 */
export type VoiceLane = 'reference' | 'supplied' | 'none';
export interface CharacterVideoInput {
  character: string;
  face?: { path: string; taskId?: never } | { taskId: string; reviewPath?: string; path?: never };
  bodyView?: 'front' | 'back' | 'sheet';
  bodyPath?: string;
  voiceRequired: boolean;
}

const load = createRequire(import.meta.url);
export function requiredCharacters(shot: Record<string, unknown>): CharacterVideoInput[] {
  return load('../../skills/_shared/scene-cast.js').requiredCharacters(shot);
}

export interface VideoAdapter {
  engine: string;
  deployment: string;
  operation: string;
  schema: z.ZodTypeAny;
  voice: VoiceLane;
  bindCharacterSources?: (args: Record<string, unknown>, cast: CharacterVideoInput[]) => Record<string, unknown>;
  /** The model limits the catalog prints for this adapter. */
  modelConstraints?: unknown;
  /** Takes images at frames between the opening and the ending. */
  timedImages?: true;
  /** The adapter that replaces this deprecated one. */
  replacement?: string;
  /** Pinned voice samples one native render binds: a count, or a count per model. Absent: the schema's referenceAudioPaths limit. */
  pinnedVoices?: number | Record<string, number>;
  /** A voice sample rides on a subject reference, so the adapter voices a line only with references. */
  voiceOnSubjects?: true;
  /** The deployed backend decides whether a voice sample is taken. */
  voiceByBackend?: true;
  /** Every storyboard scene on this engine is planned through this adapter, whatever operation its inputs select. */
  sceneRoute?: true;
}
/**
 * The pictures one request takes beside its prompt. `start` says what a shot's start image does there:
 * the clip opens on it (`first_frame`), it is one of the reference pictures and uses a slot (`guide`),
 * or it is not sent (`none`). `people` limits how many of the slots show a person.
 */
export interface PictureInputs {
  start: 'first_frame' | 'guide' | 'none';
  end?: 'last_frame';
  middleFrames?: number;
  slots: number;
  people?: number;
  elements?: number;
  videoElements?: number;
}
const guided = (slots: number, people?: number): PictureInputs => ({ start: 'guide', slots, ...(people ? { people } : {}) });
const OPENING_ONLY: Record<string, PictureInputs> = { '*': { start: 'first_frame', slots: 0 } };
const seedanceSlots = Object.entries(seedance.SEEDANCE_MODEL_SPECS).map(([model, spec]) => [model, spec.referenceImages[1]] as const);
/**
 * Picture inputs by adapter and model ('*': every model). The catalog and the storyboard review page read
 * this one table; each number is the limit its adapter's schema enforces (video-registry.test.mjs compares them).
 */
const PICTURE_INPUTS: Readonly<Record<string, Record<string, PictureInputs>>> = {
  // Inspection only. These names have no executable adapter or qualified account capacity.
  google_flow_frames: { '*': {start:'first_frame', slots:0, people:0} },
  google_flow_ingredients: { '*': {start:'guide', slots:0, people:0} },
  gemini_omni_img2video: OPENING_ONLY, gemini_omni_reference: { '*': guided(OMNI_IMAGES) },
  seedance_img2video: OPENING_ONLY, minimax_img2video: OPENING_ONLY, heygen_img2video: OPENING_ONLY, veo_img2video: OPENING_ONLY,
  seedance_reference: { '*': guided(Math.min(...seedanceSlots.map(([, slots]) => slots))), ...Object.fromEntries(seedanceSlots.map(([model, slots]) => [model, guided(slots)])) },
  astra_genai_scene: {
    'minimax-h3': guided(H3_SCENE_PICTURES, sceneLimits.maxCharacterImages),
    'ltx-2.5-22b-distilled': { start: 'first_frame', slots: LTX_SCENE_LIMITS.subjects + LTX_SCENE_LIMITS.backgrounds, people: sceneLimits.maxCharacterImages },
  },
  astra_genai_msr: { '*': guided(5, 4) },
  astra_genai_reference: { '*': guided(9), 'minimax-h3': guided(9) },
  // Subject and background references ride distilled LTX MSR conditioning; dev and minimax-h3 take first/last frames without extra references.
  astra_genai_img2video: {
    ...OPENING_ONLY,
    'ltx-2.5-22b-distilled': { start: 'first_frame', slots: 5 },
    'minimax-h3': { start: 'first_frame', end: 'last_frame', slots: 0 },
  },
  fasth3_img2video: { '*': { start: 'first_frame', end: 'last_frame', slots: 0 } },
  fasth3_omni_reference: { '*': guided(9) },
  fasth3_extend: {
    '*': { start: 'none', end: 'last_frame', slots: 0 },
    ...Object.fromEntries(LOCAL_H3_MODELS.map(model => [model, { start: 'none', slots: 9 } as PictureInputs])),
  },
  minimax_reference: { '*': guided(9) },
  heygen_reference: { '*': guided(9) },
  veo_reference: { '*': { start: 'none', slots: 0 }, ...Object.fromEntries(Object.entries(VEO_CONSTRAINTS).map(([model, spec]) => [model, { start: 'none', slots: spec.maxAssetImages } as PictureInputs])) },
  muse_img2video: { '*': { start: 'guide', slots: 1 }, ...Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, musePictureInputs(model, 'image')])) },
  muse_reference: { '*': guided(Math.min(...Object.values(MUSE_CONSTRAINTS).map(spec => spec.maxReferenceImages))), ...Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, musePictureInputs(model, 'reference')])) },
  muse_audio2video: { '*': guided(Math.min(...Object.values(MUSE_CONSTRAINTS).map(spec => spec.maxReferenceImages))), ...Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, musePictureInputs(model, 'audio')])) },
  muse_extend: { '*': guided(Math.min(...Object.values(MUSE_CONSTRAINTS).map(spec => spec.maxReferenceImages))), ...Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, musePictureInputs(model, 'extend')])) },
  wan_img2video: { '*': wanPictureInputs('happywan', 'image')!, ...Object.fromEntries(Object.keys(WAN_CONSTRAINTS).map(model => [model, wanPictureInputs(model, 'image')!])) },
  wan_reference: { '*': wanPictureInputs('happywan', 'reference')!, ...Object.fromEntries(Object.keys(WAN_CONSTRAINTS).map(model => [model, wanPictureInputs(model, 'reference')!])) },
  wan_edit: { '*': wanPictureInputs('happywan', 'edit')!, ...Object.fromEntries(Object.keys(WAN_CONSTRAINTS).map(model => [model, wanPictureInputs(model, 'edit')!])) },
  kling_img2video: {
    '*': klingPictureInputs('kling-4.0', 'image')!,
    ...Object.fromEntries(Object.keys(KLING_CONSTRAINTS).flatMap(model => {
      const pic = klingPictureInputs(model, 'image');
      return pic ? [[model, pic]] : [];
    })),
  },
  kling_reference: {
    '*': klingPictureInputs('kling-4.0', 'reference')!,
    ...Object.fromEntries(Object.keys(KLING_CONSTRAINTS).flatMap(model => {
      const pic = klingPictureInputs(model, 'reference');
      return pic ? [[model, pic]] : [];
    })),
  },
};
/**
 * The clip lengths one request renders, in frames: `offset + step·k`, never fewer than `min`. An adapter with no
 * entry delivers the storyboard's own frames. A shot shorter than the shortest clip is rendered at that length,
 * and what its take holds beyond the shot is cut in the edit (shot-video.js takeSeconds).
 */
export interface ClipFrames { min: number; max: number; step: number; offset: number; fps: number }
const LOCAL_H3_CLIP_FRAMES: ClipFrames = {
  min: FASTH3_FRAME_LIMITS.min,
  max: FASTH3_FRAME_LIMITS.max,
  step: FASTH3_FRAME_LIMITS.step,
  offset: FASTH3_FRAME_LIMITS.frameOffset,
  fps: FASTH3_FRAME_LIMITS.frameRate,
};
const LOCAL_H3_EXTEND_CLIP_FRAMES: ClipFrames = {
  min: FASTH3_FRAME_LIMITS.min - FASTH3_EXTEND_OVERLAP_FRAMES,
  max: FASTH3_FRAME_LIMITS.max - FASTH3_EXTEND_OVERLAP_FRAMES,
  step: FASTH3_FRAME_LIMITS.step,
  offset: FASTH3_FRAME_LIMITS.frameOffset - FASTH3_EXTEND_OVERLAP_FRAMES,
  fps: FASTH3_FRAME_LIMITS.frameRate,
};
const CLIP_FRAMES: Readonly<Record<string, Record<string, ClipFrames>>> = {
  astra_genai_scene: { 'minimax-h3': H3_FRAMES },
  astra_genai_text2video: { 'minimax-h3': H3_FRAMES },
  astra_genai_img2video: { 'minimax-h3': H3_FRAMES },
  astra_genai_reference: { 'minimax-h3': H3_FRAMES },
  fasth3_text2video: Object.fromEntries(LOCAL_H3_FL2VA_MODELS.map(m => [m, LOCAL_H3_CLIP_FRAMES])),
  fasth3_img2video: Object.fromEntries(LOCAL_H3_FL2VA_MODELS.map(m => [m, LOCAL_H3_CLIP_FRAMES])),
  fasth3_omni_reference: Object.fromEntries(LOCAL_H3_MODELS.map(m => [m, LOCAL_H3_CLIP_FRAMES])),
  fasth3_extend: Object.fromEntries(LOCAL_H3_ALL_MODELS.map(m => [m, LOCAL_H3_EXTEND_CLIP_FRAMES])),
};
/** The clip grid of one adapter for a model, or undefined when its clip has the storyboard's length. */
export function clipFrames(tool: string, model?: string): ClipFrames | undefined {
  return model ? CLIP_FRAMES[tool]?.[model] : undefined;
}
/** The adapter every storyboard scene on an engine is planned through, when the engine has one. */
export function sceneRouteTool(engine: string): string | undefined {
  return Object.keys(VIDEO_ADAPTERS).find(tool => VIDEO_ADAPTERS[tool].engine === engine && VIDEO_ADAPTERS[tool].sceneRoute);
}
/** The picture inputs of one adapter for a model, or undefined when the adapter declares none. */
export function pictureInputs(tool: string, model?: string): PictureInputs | undefined {
  const byModel = PICTURE_INPUTS[tool];
  return byModel && (model && byModel[model] || byModel['*']);
}
/** What an adapter says about itself. The catalog and the capability functions below only read these. */
type Facts = Pick<VideoAdapter, 'modelConstraints' | 'timedImages' | 'replacement' | 'pinnedVoices' | 'voiceOnSubjects' | 'voiceByBackend' | 'sceneRoute'>;
const entry = (engine: string, deployment: string, operation: string, schema: z.ZodTypeAny, facts: Facts = {}): VideoAdapter =>
  ({ engine, deployment, operation, schema, voice: operation === 'audio' ? 'supplied' : 'none', ...facts });
const reference = (engine: string, deployment: string, schema: z.ZodTypeAny, facts: Facts = {}): VideoAdapter =>
  ({ ...entry(engine, deployment, 'reference', schema, facts), voice: 'reference' });
const SEEDANCE = { modelConstraints: seedance.SEEDANCE_MODEL_SPECS };
const SEEDANCE_VOICES = Object.fromEntries(Object.entries(seedance.SEEDANCE_MODEL_SPECS).map(([model, spec]) => [model, spec.referenceAudio.maxClips]));
const DESKTOP = { modelConstraints: { discovery: 'astra_genai_catalog', note: 'Gateway /models and /contracts specify installed matrices. I2V: start/end only; A2V: audio and optional start; keyframes: 1..10. LoRA only on text/keyframes; audio truncation defaults false.' } };
const MINIMAX = { modelConstraints: { models: Object.keys(MINIMAX_MODELS), note: 'MiniMax H3 open platform. 4-15 s (Max 5-15), 24 fps, native stereo audio on unless generateAudio is false. First/last frames and references never share a request: the reference lane sends the start image as its last picture, unpinned. Up to 9 pictures and 3 voice samples (2-15 s each, 15 s total); 5 pictures free (Max 2). No seed.' } };
const HEYGEN = { modelConstraints: { models: ['heygen-video-1'], note: 'HeyGen Video 1, a MiniMax H3 post-train. 480p/768p, 5-15 s with prompt enhancement disabled, native audio always on. Files upload to /v3/assets first. Reference mode accepts up to three independently numbered audio assets. Review the generated voice against its recording. The start picture rides last, unpinned.' } };
const LOCAL_NOTES: Record<string, string> = {
  ltx_video_generate: 'LTX 8k+1 frames; MLX-Serve backend.',
  fasth3_text2video: 'Local MiniMax H3 FL2VA text-to-video on MLX-Serve. 124–362 frames (17k+5 at 24 fps), 32px grid in 256..1536, 256 MiB RGB cap, native 32 kHz stereo audio (muted locally when generateAudio:false). Base packs take 16–50 steps (default 30) or 4–8 with turbo:true; HyperFlow Flash takes 4–16 (default 8).',
  fasth3_img2video: 'Local MiniMax H3 FL2VA image-to-video on MLX-Serve. First frame, last frame, or both (PNG/JPEG, 1:4..4:1 aspect ratio). 124–362 frames (17k+5 at 24 fps), 32px grid in 256..1536, 256 MiB RGB cap, native 32 kHz stereo audio (muted locally when generateAudio:false).',
  fasth3_omni_reference: 'FastH3 Omni uses 8 steps. MiniMax H3 REF2VA uses 16–50 steps (default 30, or 4–8 with turbo:true). HyperFlow Flash REF2VA uses 4–16 steps (default 8). 9 images, 3 videos, 3 audios, 12 total; visual reference required; 256 MiB RGB cap; no exact speech preservation.',
  fasth3_extend: 'Local MiniMax H3 clip continuation on MLX-Serve. Extracts the anchor tail frame of sourceVideoPath as first_frame_image and trims the 1-frame leading seam overlap on delivery. Runs on FL2VA packs (optional lastFrameImagePath, non-speaking) or REF2VA packs (up to 9 images, 3 videos, 3 voice samples, 12 total).',
};
const localModelsFor = (tool: keyof typeof LOCAL_VIDEO_MODELS) =>
  tool === 'fasth3_omni_reference' ? LOCAL_H3_MODELS
  : (tool === 'fasth3_text2video' || tool === 'fasth3_img2video') ? LOCAL_H3_FL2VA_MODELS
  : tool === 'fasth3_extend' ? LOCAL_H3_ALL_MODELS
  : undefined;
const local = (tool: keyof typeof LOCAL_VIDEO_MODELS) => {
  const models = localModelsFor(tool);
  return {
    modelConstraints: {
      ...(models ? { models, packProfiles: Object.fromEntries(models.map(id => [id, LOCAL_H3_PACKS[id]])) } : {}),
      frames: LOCAL_VIDEO_MODELS[tool].frames,
      note: LOCAL_NOTES[tool],
    },
  };
};
/** Schemas and model constraints remain owned by adapters, never copied into a second validator. */
export const VIDEO_ADAPTERS: Readonly<Record<string, VideoAdapter>> = Object.freeze({
  seedance_text2video: entry('seedance', 'byteplus', 'text', seedance.seedanceText2VideoSchema, SEEDANCE),
  seedance_img2video: entry('seedance', 'byteplus', 'image', seedance.seedanceImg2VideoSchema, SEEDANCE),
  seedance_reference: {
    ...reference('seedance', 'byteplus', seedance.seedanceReferenceSchema, { ...SEEDANCE, pinnedVoices: SEEDANCE_VOICES }),
    bindCharacterSources(args, cast) {
      const originals = new Map<string, string>();
      for (const person of cast) {
        const id = person.face?.taskId;
        if (!id) continue;
        if (originals.has(id) && originals.get(id) !== person.character)
          throw new Error('character_face_source_ambiguous: each facial reference needs one identifiable character');
        originals.set(id, person.character);
      }
      const taskIds = [...originals.keys()];
      if (args.realFaceInput === false && taskIds.length ||
          taskIds.length && args.referenceVideoTaskIds !== undefined && JSON.stringify(args.referenceVideoTaskIds) !== JSON.stringify(taskIds))
        throw new Error('character_inputs_mismatch: use the face sources declared on the storyboard');
      const videos = [args.referenceVideoPaths, args.referenceVideoUrls];
      const offset = videos.reduce<number>((count, files) => count + (Array.isArray(files) ? files.length : 0), 0);
      const label = (index: number) => formatReferenceLabel(scenePromptProfile('seedance_reference', args.model).referenceLabels, 'video', index);
      const notes = [...originals.values()].map((character, index) =>
        `Use ${label(offset + index + 1)} only for ${character} facial identity, hair and headwear. Follow the new shot framing, action and dialogue.`);
      return { ...args, realFaceInput: cast.some(person => person.face || person.bodyView === 'sheet') || args.realFaceInput === true,
        ...(taskIds.length ? { referenceVideoTaskIds: taskIds, prompt:[args.prompt, ...notes].join('\n') } : {}) };
    },
  },
  ...Object.fromEntries(Object.entries(DESKTOP_SCHEMAS).map(([feature, schema]) => [
    'astra_genai_desktop_' + ({ 'text-to-video': 'text2video', 'image-to-video': 'img2video', 'audio-to-video': 'audio2video' }[feature] || feature),
    entry('astra-genai-desktop', 'gateway-desktop-v1', ({ 'text-to-video': 'text', 'image-to-video': 'image', 'audio-to-video': 'audio', keyframes: 'keyframe' }[feature] || feature), schema,
      feature === 'keyframes' ? { ...DESKTOP, timedImages: true } : DESKTOP),
  ])),
  astra_genai_text2video: entry('astra-genai', 'genai-generations', 'text', genaiTextToVideoSchema, { modelConstraints: { models: GENAI_VIDEO_MODELS,
    note: 'Use duration, exact numFrames or automatic duration. LTX takes 2000-char prompts, 8k+1 frames (25..361), required /64-padded resolution and distilled LoRAs. minimax-h3 takes 8000-char prompts, optional 32-aligned resolution (256..2048, <=1,032,192 px), 24 fps 17n+5 frames (124..345), 8..50 steps, /validate + X-Request-Id replay, and local post-download mute when generateAudio:false.' } }),
  astra_genai_img2video: entry('astra-genai', 'genai-generations', 'image', genaiImageToVideoSchema, { timedImages: true, pinnedVoices: { 'ltx-2.5-22b-distilled': 2, 'ltx-2.5-22b-dev': 0, 'minimax-h3': 0 }, voiceOnSubjects: true,
    modelConstraints: { models: GENAI_VIDEO_MODELS, references: { subjects: 4, background: 1, model: 'ltx-2.5-22b-distilled', voiceSubjects: [1, 2], capability: 'the gateway refuses at submission references its backend does not take' },
      note: 'LTX: start image, optional end frame, dev timed keyframes, and distilled MSR references with duration or numFrames. minimax-h3: start frame and/or lastFrame (at least one, lastFrame alone allowed), 1:4..4:1 aspect ratio, 24 fps 17n+5 frames (124..345), optional 32-aligned resolution, no keyframes or MSR references (use astra_genai_reference for H3 references); generateAudio:false mutes locally after download.' } }),
  astra_genai_audio2video: entry('astra-genai', 'genai-generations', 'audio', genaiAudioToVideoSchema, { timedImages: true,
    modelConstraints: { models: GENAI_LTX_VIDEO_MODELS,
      note: 'Up to eight temporal images including endpoints on gateways with keyframes support. Length equals the audio, at most 361 frames per fps. Mono/stereo wav, mp3, m4a or ogg; 3+ channels 422. Sample rate kept: AAC standard 7350-96000 Hz only, others 422. Data URI at most 15,000,000 base64 characters.' } }),
  // A storyboard scene on the GenAI engine: one scene-mode request through the common API (user directive 2026-11-25).
  astra_genai_scene: reference('astra-genai', 'genai-generations', genaiSceneSchema, { sceneRoute: true, pinnedVoices: { 'ltx-2.5-22b-distilled': 2, 'minimax-h3': 2 }, voiceOnSubjects: true, modelConstraints: {
    models: GENAI_SCENE_MODELS,
    note: 'One POST /v1/generations mode:"scene" request per shot on shot-video boards or per legacy scene or part. The prompt names its inputs with placeholders and the gateway numbers them; /v1/generations/validate confirms the numbering, frames and cuts before approval and before submission. Two character pictures total. Reserve faces for speakers first, then silent leads. A spare slot can carry a sheet or rear view. The opening pictures carry any remaining people. LTX: 1..4 subject images including objects, one background, two voices on the first two subjects, at most 8 shots and 361 frames. Cuts are paced by the model; the opening picture is reproduced and a later shot picture only guides. The clip is rendered on the 8k+1 grid and cut back to the storyboard frames. H3 uses up to nine pictures including shot compositions, two voices, runs at 24 fps on the 17k+5 grid, and renders 124..345 frames.' } }),
  astra_genai_reference: reference('astra-genai', 'genai-generations', genaiReferenceSchema, { pinnedVoices: 3, modelConstraints: {
    models: ['minimax-h3'],
    references: { images: 9, videos: 3, audio: 3, total: 12, minVisual: 1, audioMaxSeconds: 15, labelOrder: 'request', videoSoundtrackConsumesAudioLabel: true },
    workflows: ['direct', 'draft_544'],
    note: 'MiniMax H3 reference-to-video (POST /v1/generations mode:"reference2video", backend ref2va). 1..12 ordered references (<=9 PNG/JPEG images with 1:4..4:1 aspect ratio, <=3 MP4 videos up to 100 MiB uploaded via /v1/uploads, <=3 audio clips up to 15 s; >=1 visual). Labels (<Picture N>, <Video N>, <Audio N>) follow request order and sound-bearing videos consume <Audio N> slots (soundtrack_label). Validated via /v1/generations/validate and submitted with X-Request-Id for 23-hour replay recovery. Optional workflow:"draft_544" (960x544 or 544x960, no video refs, fixed 6 steps) produces h3Stage=0 compatible with astra_genai_h3_upscale.' } }),
  astra_genai_msr: reference('astra-genai', 'genai-generations', genaiMsrSchema, { pinnedVoices: 2, voiceByBackend: true, modelConstraints: {
    note: 'Server-selected MSR deployment; no model parameter. 1..5 PNG/JPEG references: up to four subjects plus one background. Width/height multiples of 64; 8k+1 frames in 25..361. Speech and effects are rendered natively; an optional character voice sample on subject 1 or 2 sets the timbre of that speaker, and the dialogue goes in the prompt.' } }),
  astra_text2video: entry('astra', 'self-hosted-ltx', 'text', astra.astraText2VideoSchema),
  astra_img2video: entry('astra', 'self-hosted-ltx', 'image', astra.astraImg2VideoSchema),
  astra_keyframe_video: entry('astra', 'self-hosted-ltx', 'keyframe', astra.astraKeyframeVideoSchema, { timedImages: true }),
  astra_audio2video: entry('astra', 'self-hosted-ltx', 'audio', astra.astraAudio2VideoSchema),
  astra_ic_lora: entry('astra', 'self-hosted-ltx', 'control', astra.astraIcLoraSchema),
  astra_video_retake: entry('astra', 'self-hosted-ltx', 'retake', astra.astraVideoRetakeSchema),
  ...Object.fromEntries((Object.keys(LOCAL_VIDEO_MODELS) as (keyof typeof LOCAL_VIDEO_MODELS)[]).map(tool => {
    const model = LOCAL_VIDEO_MODELS[tool];
    const facts = tool === 'fasth3_extend'
      ? { ...local(tool), voiceOnSubjects: true as const, pinnedVoices: Object.fromEntries(LOCAL_H3_ALL_MODELS.map(id => [id, isLocalH3Model(id) ? 3 : 0])) }
      : local(tool);
    return [tool, (model.operation === 'reference' || tool === 'fasth3_extend')
      ? { ...entry('mlx', 'local-mlx', model.operation, model.schema, facts), voice: 'reference' as const }
      : entry('mlx', 'local-mlx', model.operation, model.schema, facts)];
  })),
  mlx_video_generate: entry('mlx', 'local-mlx', 'text', mlx.mlxVideoGenerateSchema, { ...local('ltx_video_generate'), replacement: 'ltx_video_generate' }),
  // Hosted vendors through the common layer (vendor-video.ts). Image lanes render silent cuts;
  // spoken cuts use the reference lanes (MiniMax, HeyGen) or LTX audio-to-video.
  ...HOSTED_VIDEO_ROUTES,
  minimax_img2video: entry('minimax', 'minimax-open-platform-v2', 'image', minimaxImg2VideoSchema, MINIMAX),
  minimax_reference: reference('minimax', 'minimax-open-platform-v2', minimaxReferenceSchema, MINIMAX),
  heygen_img2video: entry('heygen', 'heygen-v3', 'image', heygenImg2VideoSchema, HEYGEN),
  heygen_reference: reference('heygen', 'heygen-v3', heygenReferenceSchema, HEYGEN),
});
/**
 * Hosted reference lanes that take a spoken shot the way MSR does: the cast's sheet panels and the
 * shot's start image as pictures, the speaker's pinned sample as audio. Neither vendor can pin a first
 * frame in the same request, so the start image rides as the last picture.
 */
export const VENDOR_REFERENCE_TOOLS = ['minimax_reference', 'heygen_reference'];
/** Adapter accepts ordered reference pictures (character sheets + opening guide) regardless of operation name or voice lane. */
export function acceptsGuidedReferences(tool: string, model?: unknown): boolean {
  if (tool === 'fasth3_extend') return model === undefined ? true : isLocalH3Model(model);
  return Boolean(HOSTED_VIDEO_ROUTES[tool]?.guidedReferences) || tool === 'gemini_omni_reference' || VIDEO_ADAPTERS[tool]?.voice === 'reference';
}
/** A guide travels in the picture list independently of whether audio samples are supported. */
export function takesOpeningGuide(tool: string, model?: unknown): boolean {
  if (tool === 'fasth3_extend') return false;
  return acceptsGuidedReferences(tool, model);
}
function keys(schema: z.ZodTypeAny): string[] {
  if (schema instanceof z.ZodEffects) return keys(schema.innerType());
  if (schema instanceof z.ZodObject) return Object.keys(schema.shape);
  return [];
}
/** Number of independently owned samples accepted in one native render. */
export function voiceReferenceLimit(tool: string, model?:string): number {
  const own = VIDEO_ADAPTERS[tool]?.pinnedVoices;
  if (typeof own === 'number') return own;
  if (own) return own[model ?? seedance.DEFAULT_SEEDANCE_MODEL] ?? 0;
  let schema = VIDEO_ADAPTERS[tool]?.schema;
  while (schema instanceof z.ZodEffects) schema = schema.innerType();
  let field = schema instanceof z.ZodObject ? schema.shape.referenceAudioPaths : undefined;
  while (field instanceof z.ZodOptional || field instanceof z.ZodDefault) field = field._def.innerType;
  return field instanceof z.ZodArray ? field._def.maxLength?.value ?? 0 : 0;
}
/** The adapter's prompt length limit from its schema, or undefined when it states none. */
export function videoPromptLimit(tool: string): number | undefined {
  let schema: z.ZodTypeAny | undefined = VIDEO_ADAPTERS[tool]?.schema;
  while (schema instanceof z.ZodEffects) schema = schema.innerType();
  let prompt: z.ZodTypeAny | undefined = schema instanceof z.ZodObject ? schema.shape.prompt : undefined;
  while (prompt instanceof z.ZodOptional || prompt instanceof z.ZodDefault || prompt instanceof z.ZodEffects)
    prompt = prompt instanceof z.ZodEffects ? prompt.innerType() : prompt._def.innerType;
  return prompt instanceof z.ZodString ? prompt.maxLength ?? undefined : undefined;
}
export function parseVideoArgs(tool: string, input: Record<string, unknown>): Record<string, unknown> {
  const adapter = VIDEO_ADAPTERS[tool];
  if (!adapter) throw new Error('Unsupported video tool: ' + tool);
  const { args } = resolveVideoDuration(tool, input);
  const allowed = keys(adapter.schema);
  for (const key of Object.keys(args)) if (!allowed.includes(key)) throw new Error('Unsupported ' + tool + ' argument: ' + key);
  return adapter.schema.parse(args) as Record<string, unknown>;
}
export const FRAME_FIELDS: Record<string, [string, string?]> = {
  seedance_img2video: ['sourceImagePath', 'lastImagePath'], astra_img2video: ['firstFramePath', 'lastFramePath'],
  astra_audio2video: ['imagePath'], astra_genai_img2video: ['imageUri', 'lastFrameUri'],
  astra_genai_desktop_img2video: ['imagePath', 'lastFramePath'], astra_genai_desktop_audio2video: ['imagePath'],
  astra_genai_audio2video: ['imagePath', 'lastFramePath'],
  mlx_video_generate: ['firstFrameImagePath', 'lastFrameImagePath'],
  ltx_video_generate: ['firstFrameImagePath', 'lastFrameImagePath'],
  fasth3_img2video: ['firstFrameImagePath', 'lastFrameImagePath'],
  ...Object.fromEntries(Object.entries(HOSTED_VIDEO_ROUTES).flatMap(([tool, route]) => route.frames ? [[tool, route.frames]] : [])),
  minimax_img2video: ['sourceImagePath', 'lastImagePath'], heygen_img2video: ['sourceImagePath', 'lastImagePath'],
};
/** What a scene can hand this adapter. Every answer comes from the adapter's registry entry and its schema. */
export function sceneInputCapabilities(tool: string, model?: string) {
  const fields = FRAME_FIELDS[tool], adapter = VIDEO_ADAPTERS[tool];
  const schemaFields = adapter ? keys(adapter.schema) : [];
  const timedImages = tool === 'astra_genai_img2video' && model === 'minimax-h3' ? false : Boolean(adapter?.timedImages);
  const openingImage = tool === 'fasth3_extend' ? false : Boolean(fields) || tool === 'higgsfield_scene';
  const endingImage = tool === 'fasth3_extend'
    ? (model === undefined ? true : isLocalH3Fl2vaModel(model))
    : Boolean(fields?.[1]) || tool === 'higgsfield_scene';
  return {
    fpsField: schemaFields.includes('frameRate') ? 'frameRate' : schemaFields.includes('fps') ? 'fps' : null,
    frameAccurateCuts: false, timedImages,
    shotScopedReferences: false, frameAddressedNativeDialogue: false,
    openingImage, endingImage,
    sceneAudio: adapter?.operation === 'audio',
  };
}

const videoCatalogRow = (tool: string, a: VideoAdapter) => ({ tool, engine: a.engine, deployment: a.deployment, operation: a.operation,
  sceneInputs: sceneInputCapabilities(tool), sceneCutTiming: scenePromptProfile(tool).cutTiming, sceneWritingGuide: sceneWritingGuide(scenePromptProfile(tool)),
  ...(promptGuidance(tool).reference ? { promptReference: promptGuidance(tool).reference } : {}),
  voice: videoVoiceCapabilities(tool), ...(a.sceneRoute ? { sceneRoute: true } : {}), ...(PICTURE_INPUTS[tool] ? { pictureInputs: PICTURE_INPUTS[tool] } : {}), ...(CLIP_FRAMES[tool] ? { clipFrames: CLIP_FRAMES[tool] } : {}), ...(a.replacement ? { deprecated: true, replacement: a.replacement } : {}),
  fields: keys(a.schema), modelConstraints: a.modelConstraints ?? { note: 'Use video_plan; deployment-specific schema is authoritative' } });
export function videoCatalog() {
  return {
    version: 1,
    adapters: Object.entries(VIDEO_ADAPTERS).map(([tool, a]) => videoCatalogRow(tool, a)),
    host: { execution: 'external', note: 'Host tools are outside MCP enforcement; never claim an API gate protects their calls.' },
    unimplemented: [] as string[],
  };
}
/** One engine's adapters, and one operation's when named, each with its parameters as JSON Schema: shared names apart from its own. */
export function videoAdapterContracts(engine: string, operation?: string) {
  return adapterContracts('video', videoCatalog().adapters.filter(row => row.engine === engine && (!operation || row.operation === operation)),
    VIDEO_ADAPTERS, { engine, operation });
}
/** True when this adapter natively renders all dialogue deliveries (including off-screen/voiceover/thought) in its own soundtrack. */
export function nativeAllDeliveries(tool: string, model?: string): boolean {
  if (tool === 'higgsfield_scene') return model === HIGGSFIELD_MUSE;
  if (tool === 'muse_reference' || tool === 'muse_extend') {
    const m = model ?? 'muse-video-2.0';
    return Boolean(MUSE_CONSTRAINTS[m]?.nativeAllDeliveries);
  }
  if (tool === 'wan_reference') {
    const m = model ?? 'happywan';
    return Boolean(WAN_CONSTRAINTS[m]?.nativeAllDeliveries);
  }
  if (tool === 'kling_reference') {
    const m = model ?? 'kling-4.0';
    return Boolean(KLING_CONSTRAINTS[m]?.nativeAllDeliveries);
  }
  return false;
}

/** Operation-specific contracts, separate from exact supplied-speech synchronization. */
export function videoVoiceCapabilities(tool: string) {
  const adapter = VIDEO_ADAPTERS[tool];
  if (!adapter) throw new Error('Unsupported video tool: ' + tool);
  return {
    maxPinnedVoicesPerRender: typeof adapter.pinnedVoices === 'object' ? adapter.pinnedVoices : voiceReferenceLimit(tool),
    nativeAllDeliveries: nativeAllDeliveries(tool),
    postLipSync: false,
    lane: adapter.voiceOnSubjects ? 'conditional_reference' : adapter.voice,
    dialogue: tool === 'higgsfield_scene' ? 'allowed' : scenePromptProfile(tool).allowsGeneratedVoice ? 'requires_model_generated_scene_voice' : adapter.voiceOnSubjects ? 'requires_subject_references' : adapter.voice === 'none' ? 'refused' : 'allowed',
    voiceReference: adapter.voiceOnSubjects ? 'backend_dependent_with_subject_references' : adapter.voice !== 'reference' ? 'unsupported' : adapter.voiceByBackend ? 'backend_dependent' : 'supported',
    suppliedSpeech: adapter.voice === 'supplied' ? 'audio_conditioned_reencoded' : 'unsupported',
    exactAudioPreservation: false,
    review: 'not_reviewed',
  };
}
export function speechVideoCapabilities(provider: string, model: string, operation?: string, subjectReferences = false, generatedVoice = false) {
  if (provider === 'higgsfield' && nativeAllDeliveries('higgsfield_scene', model) && (!operation || operation === 'reference'))
    return {provider, model, audioConditioning:false, lipSync:false, postLipSync:false, nativeSpeech:true, nativeVoiceover:true,
      evidence:'Higgsfield Muse Video 2 speaks every authored line in its own soundtrack with optional speaker references.'};
  if (provider === 'wan') {
    const spec = Object.hasOwn(WAN_CONSTRAINTS, model) ? WAN_CONSTRAINTS[model] : undefined;
    if (!spec || (operation && !spec.operations.includes(operation as never)))
      throw new Error(`video_engine_unsupported: ${provider} ${model} (${operation ?? 'default'}) is unsupported; choose a video model again with project_manage`);
    if (operation === 'reference' && spec.voiceLimits.reference > 0)
      return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, nativeVoiceover: spec.nativeAllDeliveries,
        evidence: 'HappyWan reference-to-video speaks authored dialogue natively with pinned Audio N WAV/MP3 voice references across all deliveries; requires playback review' };
    if (operation === 'edit')
      return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: false, nativeVoiceover: false,
        evidence: 'HappyWan edit-video is restricted to non-speaking V2V edits or standalone use; episode speech must use wan_reference' };
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: false, nativeVoiceover: false,
      evidence: 'HappyWan text/image/extend operations carry no episode character voice input; select wan_reference for spoken shots' };
  }
  if (provider === 'kling') {
    const spec = Object.hasOwn(KLING_CONSTRAINTS, model) ? KLING_CONSTRAINTS[model] : undefined;
    if (!spec || (operation && !spec.operations.includes(operation as never)))
      throw new Error(`video_engine_unsupported: ${provider} ${model} (${operation ?? 'default'}) is unsupported; choose a video model again with project_manage`);
    if (operation === 'reference' && spec.voiceReference && spec.voiceLimits.reference > 0)
      return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, nativeVoiceover: spec.nativeAllDeliveries,
        evidence: 'Kling 4.0 reference-to-video speaks authored dialogue natively with up to 3 pre-registered Kling voice IDs across all deliveries; requires playback review' };
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: false, nativeVoiceover: false,
      evidence: `${model} ${operation ?? 'default'} carries no character voice reference; select kling-4.0 reference-to-video for spoken shots` };
  }
  if (provider === 'muse') {
    const spec = Object.hasOwn(MUSE_CONSTRAINTS, model) ? MUSE_CONSTRAINTS[model] : undefined;
    if (!spec || (operation && !spec.operations.includes(operation as never)))
      throw new Error(`video_engine_unsupported: ${provider} ${model} (${operation ?? 'default'}) is unsupported; choose a video model again with project_manage`);
    if ((operation === 'reference' || operation === 'extend') && spec.voiceReference)
      return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, nativeVoiceover: spec.nativeAllDeliveries,
        evidence: 'Muse Video 2 speaks the authored dialogue natively with pinned @AudioN voice references across all deliveries; voice identity is imitation, not preserved audio' };
    if (operation === 'audio' && spec.soundtrackCopy)
      return { provider, model, audioConditioning: true, lipSync: false, postLipSync: false, nativeSpeech: false,
        evidence: 'Standalone Muse soundtrack copy locks timing and mouth movement to @Audio1. Forbidden for episode speech production.' };
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: false,
      evidence: 'Muse text/image operations carry no character voice input; select muse_reference or muse_extend for spoken shots' };
  }
  if (provider === 'omni' || (provider === 'gemini-omni' && model !== OMNI_MODEL) || (provider === 'veo' && !Object.hasOwn(HOSTED_VIDEO_ROUTES.veo_img2video.modelConstraints, model)) || (provider === 'seedance' && !Object.hasOwn(seedance.SEEDANCE_MODEL_SPECS, model)))
    throw new Error(`video_engine_unsupported: ${provider} ${model} cannot keep a character's voice; choose a video model again with project_manage`);
  if (provider === 'gemini-omni') return {provider, model, audioConditioning:false, lipSync:false, postLipSync:false,
    nativeSpeech:generatedVoice, nativeVoiceover:true, evidence:'All speech requires a generated voice on the native soundtrack. No audio inputs.'};
  if (generatedVoice) return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true,
    evidence: 'The scene opts into dialogue synthesized in the clip soundtrack. Review the words and speaker assignment.' };
  // MSR voices the dialogue written in its prompt; no line audio goes in (2026-10-31).
  const localReference = provider === 'mlx' && isLocalH3Model(model);
  if ((operation === 'reference' || operation === 'extend') && localReference) {
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true,
      evidence: 'Native speech from the prompt dialogue with an optional voice sample; voice identity is imitation, not preserved audio' };
  }
  if (operation === 'reference' && ['minimax', 'heygen', 'higgsfield'].includes(provider)) return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, evidence: 'Native speech from the prompt dialogue with an optional voice sample; voice identity is imitation, not preserved audio' };
  if (provider === 'astra-genai' && operation === 'reference' && model === 'minimax-h3')
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true,
      evidence: 'MiniMax H3 reference-to-video speaks authored dialogue natively with up to three pinned <Audio N> voice samples; voice identity is imitation, not preserved audio' };
  if (provider === 'astra-genai' && (operation === 'reference' || (operation === 'image' && model === 'ltx-2.5-22b-distilled' && subjectReferences))) return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, evidence: 'MSR speaks the prompt dialogue with lip movement into its own soundtrack; it takes no line audio' };
  if (operation === 'audio' && (provider === 'astra' || provider === 'astra-genai-desktop' || provider === 'ltx-api' || provider === 'ltx-desktop-local' ||
    provider === 'astra-genai' && GENAI_LTX_VIDEO_MODELS.some(id => id === model)))
    return { provider, model, audioConditioning: true, lipSync: false, postLipSync: false, evidence: 'The supplied track conditions video generation. Mouth movement and phoneme alignment require output review.' };
  if (provider === 'seedance' && operation === 'reference')
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, nativeSpeech: true, evidence: 'Seedance speaks the authored dialogue with an optional voice reference. The sample guides timbre and does not fix phoneme timing.' };
  if (provider === 'seedance' && Object.hasOwn(seedance.SEEDANCE_MODEL_SPECS, model))
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, evidence: 'Reference audio does not promise exact recorded-speech timing; no post-lipsync adapter installed' };
  if (['host', 'veo', 'mlx', 'astra', 'astra-genai', 'astra-genai-desktop', 'ltx-desktop-local', 'ltx-api', 'minimax', 'heygen'].includes(provider))
    return { provider, model, audioConditioning: false, lipSync: false, postLipSync: false, evidence: 'No verified external-speech synchronization adapter; voiceover remains available' };
  throw new Error('No verified speech synchronization contract for selected deployment/model');
}

/** Only managed video dispatch owns its ledger event; unrelated tools retain normal accounting. */
export function isManagedVideoCall(tool: string, input: unknown): boolean {
  return Object.hasOwn(VIDEO_ADAPTERS, tool) && Boolean(input && typeof input === 'object' &&
    !Array.isArray(input) && (input as Record<string, unknown>).videoContext !== undefined);
}
