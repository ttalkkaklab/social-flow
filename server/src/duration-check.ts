import sceneLimits from '../../skills/_shared/genai-scene-limits.json' with { type: 'json' };
import { createRequire } from 'node:module';
import { minimumDuration, type DurationLimits } from '../../skills/_shared/video-duration.js';
import { H3_EXTEND_FRAMES } from './genai-frames.js';
import { ltxApiAudioMax, ltxApiSeconds } from './ltx-api-limits.js';

const H3_FRAMES = sceneLimits.h3Frames;
type ModelTiming = {voices:number; all:boolean; seconds?:number[]};
type AdapterTiming = ModelTiming & {
  engine:string; operation:string; sceneRoute?:boolean; models?:Record<string,ModelTiming>; ending?:number[]; supported?:string[];
};
interface TimingCatalog {
  adapters:Record<string,AdapterTiming>;
  LOCAL_H3_MODELS:string[]; LOCAL_H3_FL2VA_MODELS?:string[]; LOCAL_H3_ALL_MODELS?:string[];
  FASTH3_EXTEND_OVERLAP_FRAMES?:number; FASTH3_MAX_RGB_BYTES:number; LOCAL_DESKTOP_ENGINE:string;
  DESKTOP_SECONDS:number[]; localFrames:Record<string,DurationLimits>;
  GENAI_MSR_FRAMES:DurationLimits; seedance:Record<string,[number,number]>; DEFAULT_SEEDANCE_MODEL:string;
  minimax:Record<string,number>; MINIMAX_MAX_SECONDS:number; HEYGEN_SECONDS:DurationLimits;
  ASTRA_VIDEO_FRAME_LIMITS:Record<string,number>; ASTRA_VIDEO_FRAME_STEP:number; ASTRA_VIDEO_MIN_FRAMES:number;
}

// Generated alongside video-catalog.json. Keep the registry and its vendor
// transports out of the installed checker, including their import-time setup.
const load = createRequire(import.meta.url);
export const timingCatalog = () => load('./timing-catalog.json') as TimingCatalog;
export function modelTiming(tool:string, model?:string) {
  const adapter = timingCatalog().adapters[tool];
  return (model && adapter?.models?.[model]) || adapter;
}
export const astraDurationTools = ['astra_text2video', 'astra_img2video', 'astra_keyframe_video', 'astra_audio2video'] as const;

/** Adapter-owned duration constraints; unknown deployments need discovery, never a guessed cap. */
export function videoDurationLimits(tool: string, input: Record<string, unknown> = {}): DurationLimits | null {
  const {adapters,DEFAULT_SEEDANCE_MODEL,seedance,DESKTOP_SECONDS,minimax,MINIMAX_MAX_SECONDS,HEYGEN_SECONDS,
    GENAI_MSR_FRAMES,ASTRA_VIDEO_MIN_FRAMES,ASTRA_VIDEO_FRAME_LIMITS,ASTRA_VIDEO_FRAME_STEP,localFrames,FASTH3_MAX_RGB_BYTES} = timingCatalog();
  let limits: DurationLimits;
  if (tool.startsWith('seedance_')) {
    const model = input.model ?? DEFAULT_SEEDANCE_MODEL;
    const spec = seedance[String(model)];
    if (!Array.isArray(spec)) throw new Error('Unknown Seedance model: ' + String(model));
    limits = { min: spec[0], max: spec[1] };
  } else if (['astra_genai_desktop_text2video','astra_genai_desktop_img2video','astra_genai_desktop_keyframes'].includes(tool)) {
    limits = { seconds: DESKTOP_SECONDS };
  } else if (tool === 'ltx_api_audio2video') {
    limits = { min: 2, max: ltxApiAudioMax(String(input.model), String(input.resolution ?? '1920x1080')) };
  } else if (tool === 'ltx_api_img2video') {
    limits = { seconds: ltxApiSeconds(String(input.model ?? 'ltx-2-5-pro'), String(input.resolution ?? '1920x1080'), Number(input.fps ?? 24)) };
  } else if (adapters[tool]?.seconds) {
    const adapter = adapters[tool];
    if (adapter.supported && input.model != null && !adapter.supported.includes(String(input.model))) {
      if (adapter.engine === 'muse') throw new Error('Unknown Meta Muse model: ' + String(input.model));
      const provider = adapter.engine[0].toUpperCase() + adapter.engine.slice(1);
      throw new Error(`video_engine_unsupported: unsupported ${provider} model "${input.model}" (available: ${adapter.supported.join(', ')})`);
    }
    limits = { seconds: input.lastImagePath && adapter.ending ? adapter.ending : modelTiming(tool, String(input.model ?? '')).seconds };
  } else if (tool.startsWith('minimax_')) {
    const spec = minimax[String(input.model ?? 'MiniMax-H3')];
    if (!Number.isFinite(spec)) throw new Error('Unknown MiniMax model: ' + String(input.model));
    limits = { min: spec, max: MINIMAX_MAX_SECONDS };
  } else if (tool.startsWith('heygen_')) {
    limits = { ...HEYGEN_SECONDS };
  } else if (tool === 'astra_genai_msr') {
    limits = { ...GENAI_MSR_FRAMES, frameRate: input.frameRate as number ?? GENAI_MSR_FRAMES.frameRate };
  } else if (tool === 'astra_genai_reference' || ((tool === 'astra_genai_text2video' || tool === 'astra_genai_img2video') && input.model === 'minimax-h3')) {
    if (input.fps !== undefined && input.fps !== H3_FRAMES.fps)
      throw new Error('scene_video_fps: GenAI MiniMax H3 renders at ' + H3_FRAMES.fps + ' fps');
    limits = { min: H3_FRAMES.min, max: H3_FRAMES.max, step: H3_FRAMES.step, frameOffset: H3_FRAMES.offset, frameRate: H3_FRAMES.fps };
  } else if (tool === 'astra_genai_scene') {
    if (input.model === 'minimax-h3' && input.fps !== undefined && input.fps !== H3_FRAMES.fps)
      throw new Error('scene_video_fps: GenAI MiniMax H3 renders at ' + H3_FRAMES.fps + ' fps');
    const h3Extend = input.model === 'minimax-h3' && Boolean(input.extendReceiptPath || input.extendGenerationId || input.h3Extend);
    limits = input.model === 'minimax-h3'
      ? (h3Extend
        ? { min: H3_EXTEND_FRAMES.min, max: H3_EXTEND_FRAMES.max, step: H3_EXTEND_FRAMES.step, frameOffset: H3_EXTEND_FRAMES.offset, frameRate: H3_EXTEND_FRAMES.fps }
        : { min: H3_FRAMES.min, max: H3_FRAMES.max, step: H3_FRAMES.step, frameOffset: H3_FRAMES.offset, frameRate: H3_FRAMES.fps })
      : { ...GENAI_MSR_FRAMES, frameRate: input.fps as number ?? GENAI_MSR_FRAMES.frameRate };
  } else if ((astraDurationTools as readonly string[]).includes(tool)) {
    const mode = tool === 'astra_audio2video' ? 'audio2video' : tool === 'astra_keyframe_video' ? 'keyframe'
      : input.tier === 'guided' ? 'guided' : input.tier === 'fast' ? 'guided_fast' : input.tier === 'hq' ? 'guided_hq' : 'generate';
    const frameRate = input.frameRate ?? 24;
    if (typeof frameRate !== 'number' || !Number.isFinite(frameRate) || frameRate < 1 || frameRate > 60)
      throw new Error('frameRate must be finite in 1..60');
    limits = { min: ASTRA_VIDEO_MIN_FRAMES, max: ASTRA_VIDEO_FRAME_LIMITS[mode], step: ASTRA_VIDEO_FRAME_STEP, frameRate };
  } else {
    const local = localFrames[tool === 'mlx_video_generate' ? 'ltx_video_generate' : tool];
    if (!local?.frameRate) return null;
    limits = { ...local };
    if (['fasth3_text2video', 'fasth3_img2video', 'fasth3_omni_reference', 'fasth3_extend'].includes(tool)) {
      const width = input.width ?? 768, height = input.height ?? 448;
      if (typeof width !== 'number' || typeof height !== 'number' || width <= 0 || height <= 0)
        throw new Error('Invalid FastH3 dimensions');
      const offset = limits.frameOffset ?? 1;
      const nativeMax = offset + limits.step! * Math.floor((Math.min(limits.max!, Math.floor(FASTH3_MAX_RGB_BYTES / (width * height * 3))) - offset) / limits.step!);
      const overlap = tool === 'fasth3_extend' ? (timingCatalog().FASTH3_EXTEND_OVERLAP_FRAMES ?? 1) : 0;
      limits.min = limits.min! - overlap;
      limits.max = nativeMax - overlap;
      limits.frameOffset = offset - overlap;
    }
  }
  if (limits.frameRate !== undefined && (typeof limits.frameRate !== 'number' || !Number.isFinite(limits.frameRate) || limits.frameRate < 1 || limits.frameRate > 60))
    throw new Error('frameRate must be finite in 1..60');
  return limits;
}

/** Read-only fit assessment, usable before images, prompts or generation exist. */
export function assessVideoDuration(tool: string, input: Record<string, unknown>, requiredSeconds?: number) {
  const limits = videoDurationLimits(tool, input);
  if (!limits) return { status: 'limits_unknown' as const, tool, requiredSeconds, limits: null, maxSeconds: null };
  const maxSeconds = limits.seconds ? Math.max(...limits.seconds) : limits.max! / (limits.frameRate ?? 1);
  const base = { tool, limits, maxSeconds, requiredSeconds };
  if (requiredSeconds === undefined) return { ...base, status: 'timing_unknown' as const };
  if (!Number.isFinite(requiredSeconds) || requiredSeconds <= 0) throw new Error('requiredSeconds must be finite positive seconds');
  if (requiredSeconds > maxSeconds) return { ...base, status: 'split_required' as const };
  return { ...base, status: 'fits' as const, request: minimumDuration(requiredSeconds, limits) };
}

export function acceptsLocalModel(tool:string, id:string) {
  if (tool==='ltx_video_generate' || tool==='mlx_video_generate') return /ltx/i.test(id);
  const catalog = timingCatalog();
  if (tool==='fasth3_omni_reference') return catalog.LOCAL_H3_MODELS.includes(id);
  if (tool==='fasth3_text2video' || tool==='fasth3_img2video') return (catalog.LOCAL_H3_FL2VA_MODELS ?? []).includes(id);
  if (tool==='fasth3_extend') return (catalog.LOCAL_H3_ALL_MODELS ?? catalog.LOCAL_H3_MODELS).includes(id);
  return false;
}
