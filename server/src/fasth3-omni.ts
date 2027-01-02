import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { bareFilenameSchema } from './media-utils.js';
import { readImageMetadata } from './image-media.js';

export interface LocalH3StepRange {
  default: number;
  min: number;
  max: number;
  fixed?: boolean;
}
export interface LocalH3PackSpec {
  kind: 'ref2va' | 'fl2va';
  schedule: 'pdd_8' | 'flash' | 'base';
  label: string;
  steps: LocalH3StepRange;
  turbo?: LocalH3StepRange;
  presets: number[];
}

const load = createRequire(import.meta.url);
const sharedLocalH3 = () => load('../../skills/_shared/local-h3.js') as {
  PACKS: Record<string, LocalH3PackSpec>;
  LOCAL_H3_REF2VA_MODELS: string[];
  LOCAL_H3_FL2VA_MODELS: string[];
  LOCAL_H3_ALL_MODELS: string[];
  LOCAL_H3_TOOLS: string[];
  packOf(id: unknown): LocalH3PackSpec | null;
  isLocalH3Ref2vaModel(id: unknown): boolean;
  isLocalH3Fl2vaModel(id: unknown): boolean;
  isAnyLocalH3Model(id: unknown): boolean;
  localH3Tool(tool: unknown): boolean;
  localH3Speaks(tool: string, model: unknown): boolean;
  acceptsLocalH3ToolModel(tool: string, id: unknown): boolean;
  checkSteps(model: string, steps: number | undefined, turbo: boolean | undefined, field?: string): number;
  renderSelection<T extends { engine: string; model?: string; resolution?: string; operation?: string }>(
    saved: T,
    route?: { operation?: string; speakers?: string[]; needsReferences?: boolean },
  ): T;
  localH3Options(): { packs: Array<{ id: string } & LocalH3PackSpec>; recommendedResolutions: Record<string, string[]> };
};

export const FASTH3_OMNI_MODEL = 'ddalcu/FastH3-Omni-MLX-Serve-8bit';
export const MLX_H3_REF2VA_MODEL = 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit';
export const DEFAULT_LOCAL_H3_FL2VA_MODEL = 'ddalcu/MiniMax-H3-FL2VA-MLX-Serve-8bit';

/** Canonical REF2VA packs (kept strictly REF2VA so R2V schemas and voice checks never admit FL2VA packs). */
export const LOCAL_H3_MODELS = [
  'ddalcu/FastH3-Omni-MLX-Serve-8bit',
  'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit',
  'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-4bit',
  'hancheng-ai/HyperFlow-H3-Flash-REF2VA-MLX-Serve-8bit',
  'hancheng-ai/HyperFlow-H3-Flash-REF2VA-MLX-Serve-4bit',
] as const;

/** Canonical FL2VA packs for text-to-video, first/last-frame image-to-video, and frame-pinned continuation. */
export const LOCAL_H3_FL2VA_MODELS = [
  'ddalcu/MiniMax-H3-FL2VA-MLX-Serve-8bit',
  'ddalcu/MiniMax-H3-FL2VA-MLX-Serve-4bit',
  'ddalcu/MiniMax-H3-MLX-Serve-4bit',
  'hancheng-ai/HyperFlow-H3-Flash-FL2VA-MLX-Serve-8bit',
  'hancheng-ai/HyperFlow-H3-Flash-FL2VA-MLX-Serve-4bit',
] as const;

export const LOCAL_H3_ALL_MODELS = [...LOCAL_H3_MODELS, ...LOCAL_H3_FL2VA_MODELS] as const;
export const LOCAL_H3_PACKS: Readonly<Record<string, LocalH3PackSpec>> = sharedLocalH3().PACKS;

export const isLocalH3Model = (id: unknown): id is typeof LOCAL_H3_MODELS[number] =>
  sharedLocalH3().isLocalH3Ref2vaModel(id);
export const isLocalH3Fl2vaModel = (id: unknown): id is typeof LOCAL_H3_FL2VA_MODELS[number] =>
  sharedLocalH3().isLocalH3Fl2vaModel(id);
export const isAnyLocalH3Model = (id: unknown): id is typeof LOCAL_H3_ALL_MODELS[number] =>
  sharedLocalH3().isAnyLocalH3Model(id);
export const localH3PackOf = (id: unknown): LocalH3PackSpec | null => sharedLocalH3().packOf(id);
export const isLocalH3Tool = (tool: unknown): boolean => sharedLocalH3().localH3Tool(tool);
export const localH3Speaks = (tool: string, model: unknown): boolean => sharedLocalH3().localH3Speaks(tool, model);
export const acceptsLocalH3Model = (tool: string, id: unknown): boolean => sharedLocalH3().acceptsLocalH3ToolModel(tool, id);
export const resolveLocalH3RenderSelection = <T extends { engine: string; model?: string; resolution?: string; operation?: string }>(
  saved: T,
  route?: { operation?: string; speakers?: string[]; needsReferences?: boolean },
): T =>
  sharedLocalH3().renderSelection(saved, route);
export const localH3SetupOptions = () => sharedLocalH3().localH3Options();

export const FASTH3_FRAME_LIMITS = { min: 124, max: 362, step: 17, frameRate: 24, frameOffset: 5 };
export const FASTH3_EXTEND_OVERLAP_FRAMES = 1;

/** The raw take includes the shortest tail that covers the authored 24 fps edit. */
export function fasth3RenderFrames(editFrames: number): number {
  const { min, max, frameOffset, step } = FASTH3_FRAME_LIMITS;
  const frames = Math.max(min, frameOffset + step * Math.ceil((editFrames - frameOffset) / step));
  if (frames > max) throw new Error('Local H3 scene exceeds 362 frames; split the shot before planning');
  return frames;
}

/** Native 17k+5 frame count including the 1-frame leading anchor overlap on fasth3_extend. */
export function localH3NativeFrames(tool: string, netNewFrames: number): number {
  return fasth3RenderFrames(netNewFrames + (tool === 'fasth3_extend' ? FASTH3_EXTEND_OVERLAP_FRAMES : 0));
}

export const FASTH3_MAX_RGB_BYTES = 256 * 1024 * 1024;
const MAX_REQUEST_BYTES = 60 * 1024 * 1024;
const dimension = z.number().int().min(256).max(1536).refine(n => n % 32 === 0, 'Dimensions must be multiples of 32');
const paths = (max: number) => z.array(z.string().min(1)).max(max).default([]);

function defaultStepsFor(model: string, turbo?: boolean): number {
  const pack = localH3PackOf(model);
  if (!pack) return 30;
  return turbo && pack.turbo ? pack.turbo.default : pack.steps.default;
}

function refineH3ScheduleAndGrid(
  v: { model: string; steps?: number; turbo?: boolean; numFrames: number; width?: number; height?: number },
  ctx: z.RefinementCtx,
) {
  try {
    sharedLocalH3().checkSteps(v.model, v.steps, v.turbo, 'steps');
  } catch (error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['steps'], message: error instanceof Error ? error.message : String(error) });
  }
  if ((v.numFrames - 5) % 17) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Local H3 frame counts must be 17k+5' });
  if (v.width !== undefined && v.height !== undefined && v.width * v.height * v.numFrames * 3 > FASTH3_MAX_RGB_BYTES) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Decoded RGB exceeds the adapter 256 MiB compatibility limit; reduce dimensions or frames' });
  }
}

function applyResolvedSteps<T extends { model: string; steps?: number; turbo?: boolean }>(v: T): T & { steps: number } {
  const resolved = defaultStepsFor(v.model, v.turbo);
  const out = { ...v, steps: v.steps ?? resolved };
  if (v.turbo === undefined) delete (out as { turbo?: boolean }).turbo;
  return out;
}

export const fasth3Text2VideoSchema = z.object({
  prompt: z.string().min(1).max(32_000).describe('English video and diegetic audio prompt; quoted dialogue may use the spoken language.'),
  model: z.enum(LOCAL_H3_FL2VA_MODELS).default(DEFAULT_LOCAL_H3_FL2VA_MODEL).describe('Exact installed MLX-Serve MiniMax H3 FL2VA pack.'),
  width: dimension.default(768).describe('Output width in pixels (multiple of 32 in 256..1536), e.g. 768 or 448.'),
  height: dimension.default(448).describe('Output height in pixels (multiple of 32 in 256..1536), e.g. 448 or 768.'),
  numFrames: z.number().int().min(124).max(362).default(124).describe('Exact 17k+5 frame count at 24 fps in 124..362; RGB output must fit 256 MiB.'),
  steps: z.number().int().min(4).max(50).optional().describe('Sampling steps: 16–50 on base FL2VA (default 30), 4–8 with turbo:true (default 4), or 4–16 on HyperFlow Flash (default 8).'),
  turbo: z.boolean().optional().describe('Enable 4-step Turbo LoRA (requires turbo_lora.safetensors in a base FL2VA pack folder).'),
  generateAudio: z.boolean().optional().describe('Keep native 32 kHz stereo audio (default true); false mutes the delivered MP4 losslessly.'),
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().describe('Reproducible seed, e.g. 2026.'),
  outputPath: z.string().optional().describe('Output directory, e.g. /tmp/video-test.'),
  filename: bareFilenameSchema('video').optional().describe('MP4 filename, e.g. fasth3-t2v.mp4.'),
}).strict().transform(applyResolvedSteps).superRefine((v, ctx) => {
  refineH3ScheduleAndGrid(v, ctx);
});
export type Fasth3Text2VideoRequest = z.infer<typeof fasth3Text2VideoSchema>;

export const fasth3Img2VideoSchema = z.object({
  prompt: z.string().min(1).max(32_000).describe('English motion and sound prompt anchored to the provided first and/or last frame.'),
  model: z.enum(LOCAL_H3_FL2VA_MODELS).default(DEFAULT_LOCAL_H3_FL2VA_MODEL).describe('Exact installed MLX-Serve MiniMax H3 FL2VA pack.'),
  firstFrameImagePath: z.string().min(1).optional().describe('Local PNG/JPEG path pinned as the opening frame (1:4..4:1 aspect ratio).'),
  lastFrameImagePath: z.string().min(1).optional().describe('Local PNG/JPEG path pinned as the closing frame (1:4..4:1 aspect ratio; allowed alone or with firstFrameImagePath).'),
  width: dimension.default(768).describe('Output width in pixels (multiple of 32 in 256..1536), e.g. 768 or 448.'),
  height: dimension.default(448).describe('Output height in pixels (multiple of 32 in 256..1536), e.g. 448 or 768.'),
  numFrames: z.number().int().min(124).max(362).default(124).describe('Exact 17k+5 frame count at 24 fps in 124..362; RGB output must fit 256 MiB.'),
  steps: z.number().int().min(4).max(50).optional().describe('Sampling steps: 16–50 on base FL2VA (default 30), 4–8 with turbo:true (default 4), or 4–16 on HyperFlow Flash (default 8).'),
  turbo: z.boolean().optional().describe('Enable 4-step Turbo LoRA (requires turbo_lora.safetensors in a base FL2VA pack folder).'),
  generateAudio: z.boolean().optional().describe('Keep native 32 kHz stereo audio (default true); false mutes the delivered MP4 losslessly.'),
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().describe('Reproducible seed, e.g. 2026.'),
  outputPath: z.string().optional().describe('Output directory, e.g. /tmp/video-test.'),
  filename: bareFilenameSchema('video').optional().describe('MP4 filename, e.g. fasth3-i2v.mp4.'),
}).strict().transform(applyResolvedSteps).superRefine((v, ctx) => {
  refineH3ScheduleAndGrid(v, ctx);
  if (!v.firstFrameImagePath && !v.lastFrameImagePath) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Local H3 image-to-video requires firstFrameImagePath, lastFrameImagePath, or both' });
  }
});
export type Fasth3Img2VideoRequest = z.infer<typeof fasth3Img2VideoSchema>;

export const fasth3OmniSchema = z.object({
  prompt: z.string().min(1).max(32_000).describe('Scene and sound, e.g. The person in <Picture 1> waves; birds chirp. References are numbered per type.'),
  model: z.enum(LOCAL_H3_MODELS).default(FASTH3_OMNI_MODEL).describe('Exact installed MLX-Serve reference pack. Omit only for FastH3 Omni.'),
  width: dimension.default(768).describe('Output width in pixels, e.g. 768.'),
  height: dimension.default(448).describe('Output height in pixels, e.g. 448.'),
  numFrames: z.number().int().min(124).max(362).default(124).describe('Exact 17k+5 frame count at 24 fps, e.g. 124, 243, 362; RGB output must fit 256 MiB.'),
  steps: z.number().int().min(4).max(50).optional().describe('FastH3 Omni uses 8. MiniMax H3 REF2VA uses 16–50 (default 30, or 4–8 with turbo:true). HyperFlow Flash REF2VA uses 4–16 (default 8).'),
  turbo: z.boolean().optional().describe('Enable 4-step Turbo LoRA on base MiniMax H3 REF2VA packs (requires turbo_lora.safetensors).'),
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().describe('Reproducible seed, e.g. 2026.'),
  referenceImagePaths: paths(9).describe('Ordered PNG/JPEG paths, e.g. ["/tmp/character.png"]; <Picture 1> etc.'),
  referenceVideoPaths: paths(3).describe('Ordered local video paths, e.g. ["/tmp/motion.mp4"]; 2–15 seconds each, 15 seconds total. Video sound is included.'),
  referenceAudioPaths: paths(3).describe('Ordered voice/music paths, e.g. ["/tmp/voice.wav"]; 2–15 seconds each and 15 seconds total. Voice imitation does not preserve exact speech timing.'),
  trimReferenceVideos: z.boolean().default(false).describe('Allow trimming reference video tails to output length and the 17k+5 ladder; false refuses any trim.'),
  referenceSize: z.enum(['match', 'max']).default('match').describe('match caps references to output area; max preserves more detail at higher memory/time cost.'),
  outputPath: z.string().optional().describe('Output directory, e.g. /tmp/video-test.'),
  filename: bareFilenameSchema('video').optional().describe('MP4 filename, e.g. fasth3.mp4.'),
}).strict().transform(applyResolvedSteps).superRefine((v, ctx) => {
  refineH3ScheduleAndGrid(v, ctx);
  const issue = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  if (!(v.referenceImagePaths.length + v.referenceVideoPaths.length)) issue('Local H3 needs at least one image or video reference');
  if (v.referenceImagePaths.length + v.referenceVideoPaths.length + v.referenceAudioPaths.length > 12) issue('At most twelve reference files are supported');
});
export type Fasth3OmniRequest = z.infer<typeof fasth3OmniSchema>;

export const fasth3ExtendSchema = z.object({
  prompt: z.string().min(1).max(32_000).describe('Continuation action, camera, and spoken dialogue starting immediately from the parent video tail frame.'),
  model: z.enum(LOCAL_H3_ALL_MODELS).default(DEFAULT_LOCAL_H3_FL2VA_MODEL).describe('Installed MLX-Serve MiniMax H3 FL2VA (silent/frame-pinned) or REF2VA (character/voice reference) pack.'),
  sourceVideoPath: z.string().min(1).describe('Local parent MP4/MOV video clip whose tail frame anchors this continuation.'),
  sourceVideoFrameIndex: z.number().int().nonnegative().optional().describe('Exact 0-based frame index of sourceVideoPath to continue from; defaults to the clip last frame.'),
  lastFrameImagePath: z.string().min(1).optional().describe('Optional closing frame PNG/JPEG anchor (FL2VA packs only).'),
  width: dimension.optional().describe('Output width in pixels; defaults to and must match sourceVideoPath width.'),
  height: dimension.optional().describe('Output height in pixels; defaults to and must match sourceVideoPath height.'),
  numFrames: z.number().int().min(124).max(362).default(124).describe('Exact 17k+5 native frame count at 24 fps (124..362), including the 1-frame leading seam overlap.'),
  steps: z.number().int().min(4).max(50).optional().describe('Sampling steps for the selected pack (8 for FastH3 Omni, 16–50 or 4–8 turbo for base H3, 4–16 for HyperFlow Flash).'),
  turbo: z.boolean().optional().describe('Enable 4-step Turbo LoRA on base MiniMax H3 packs.'),
  generateAudio: z.boolean().optional().describe('Keep native 32 kHz stereo audio (default true); false mutes non-speaking FL2VA continuations.'),
  trimOverlap: z.boolean().optional().describe('Trim the 1-frame leading overlap on standalone output so frame 0 is the first new frame (default true).'),
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().describe('Reproducible seed, e.g. 2026.'),
  referenceImagePaths: paths(9).describe('Ordered PNG/JPEG character/guide paths (<Picture 1>..) when extending on a REF2VA pack.'),
  referenceVideoPaths: paths(3).describe('Ordered motion reference clips (<Video 1>..) when extending on a REF2VA pack.'),
  referenceAudioPaths: paths(3).describe('Ordered speaker voice samples (<Audio 1>..) when extending on a REF2VA pack.'),
  trimReferenceVideos: z.boolean().default(false).describe('Allow trimming reference video tails to output length and the 17k+5 ladder.'),
  referenceSize: z.enum(['match', 'max']).default('match').describe('Reference detail policy on REF2VA packs.'),
  outputPath: z.string().optional().describe('Output directory, e.g. /tmp/video-test.'),
  filename: bareFilenameSchema('video').optional().describe('MP4 filename, e.g. fasth3-extend.mp4.'),
}).strict().transform(applyResolvedSteps).superRefine((v, ctx) => {
  if ((v.width === undefined) !== (v.height === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Send width and height together or omit both to inherit sourceVideoPath dimensions' });
  }
  refineH3ScheduleAndGrid(v, ctx);
  const pack = localH3PackOf(v.model);
  const hasRefs = v.referenceImagePaths.length + v.referenceVideoPaths.length + v.referenceAudioPaths.length > 0;
  if (pack?.kind === 'fl2va' && hasRefs) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${v.model} is an FL2VA pack and does not accept referenceImagePaths, referenceVideoPaths, or referenceAudioPaths` });
  }
  if (pack?.kind === 'ref2va' && v.lastFrameImagePath) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${v.model} is a REF2VA pack and does not support lastFrameImagePath; choose an FL2VA pack for pinned closing frames` });
  }
  if (v.referenceAudioPaths.length > 0 && v.generateAudio === false) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'generateAudio:false cannot be combined with referenceAudioPaths' });
  }
  if (v.referenceImagePaths.length + v.referenceVideoPaths.length + v.referenceAudioPaths.length > 12) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'At most twelve reference files are supported' });
  }
});
export type Fasth3ExtendRequest = z.infer<typeof fasth3ExtendSchema>;

function probe(file: string): { duration: number; hasAudio: boolean } {
  const data = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file], { encoding: 'utf8', timeout: 15_000 }));
  const duration = Number(data.format?.duration);
  if (!Number.isFinite(duration) || duration < 2 || duration > 15) throw new Error('Reference media must be 2–15 seconds: ' + file);
  return { duration, hasAudio: data.streams?.some((s: { codec_type: string }) => s.codec_type === 'audio') === true };
}

export function probeLocalVideoFrames(file: string): { width: number; height: number; frames: number; fps: number } {
  if (!existsSync(file)) throw new Error('extend_parent_missing: source video not found: ' + file);
  const data = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames,nb_frames,avg_frame_rate,r_frame_rate',
    '-of', 'json', file,
  ], { encoding: 'utf8', timeout: 30_000 }));
  const stream = data.streams?.[0];
  const width = Number(stream?.width), height = Number(stream?.height);
  const frames = Number(stream?.nb_read_frames ?? stream?.nb_frames);
  const rateParts = String(stream?.avg_frame_rate || stream?.r_frame_rate || '24/1').split('/').map(Number);
  const fps = rateParts.length === 2 && rateParts[1] > 0 ? rateParts[0] / rateParts[1] : 24;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || !Number.isInteger(frames) || frames < 1) {
    throw new Error('extend_parent_invalid: could not read video geometry and frame count from ' + file);
  }
  return { width, height, frames, fps };
}

/** Soundtracks occupy audio-reference indices before standalone voice samples. */
export function fasth3VideoAudioCount(files: string[]): number {
  return files.filter(file => probe(file).hasAudio).length;
}

function ffmpeg(args: string[]): void {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args], { timeout: 120_000, maxBuffer: 1024 * 1024 });
}

export { checkVoiceReplay as checkFasth3VoiceReplay } from './voice-replay.js';

function checkKeyframeImage(file: string, label: string): string {
  if (!existsSync(file)) throw new Error(`${label} not found: ${file}`);
  if (statSync(file).size * 4 / 3 > MAX_REQUEST_BYTES - 64_000) throw new Error(`${label} exceeds upload limit`);
  const meta = readImageMetadata(file);
  if (!['image/png', 'image/jpeg'].includes(meta.mimeType)) throw new Error(`Local H3 ${label} must be PNG or JPEG`);
  const ratio = meta.width / meta.height;
  if (!(ratio >= 0.25 && ratio <= 4)) throw new Error(`Local H3 ${label} aspect ratio must stay between 1:4 and 4:1`);
  return readFileSync(file).toString('base64');
}

export function buildFasth3Text2VideoBody(raw: Fasth3Text2VideoRequest): Record<string, unknown> {
  const r = fasth3Text2VideoSchema.parse(raw);
  return {
    stream: true,
    model: r.model,
    prompt: r.prompt,
    width: r.width,
    height: r.height,
    num_frames: r.numFrames,
    steps: r.steps,
    ...(r.turbo ? { turbo: true } : {}),
    ...(r.seed === undefined ? {} : { seed: r.seed }),
  };
}

export function buildFasth3Img2VideoBody(raw: Fasth3Img2VideoRequest): Record<string, unknown> {
  const r = fasth3Img2VideoSchema.parse(raw);
  const first = r.firstFrameImagePath ? checkKeyframeImage(r.firstFrameImagePath, 'firstFrameImagePath') : undefined;
  const last = r.lastFrameImagePath ? checkKeyframeImage(r.lastFrameImagePath, 'lastFrameImagePath') : undefined;
  const encodedBytes = (first?.length ?? 0) + (last?.length ?? 0);
  if (encodedBytes > MAX_REQUEST_BYTES - 64_000) throw new Error('Keyframe payload exceeds the 60 MiB upload limit');
  return {
    stream: true,
    model: r.model,
    prompt: r.prompt,
    width: r.width,
    height: r.height,
    num_frames: r.numFrames,
    steps: r.steps,
    ...(r.turbo ? { turbo: true } : {}),
    ...(r.seed === undefined ? {} : { seed: r.seed }),
    ...(first ? { first_frame_image: first } : {}),
    ...(last ? { last_frame_image: last } : {}),
  };
}

function encodeReferences(
  temp: string,
  r: { numFrames: number; referenceImagePaths: string[]; referenceVideoPaths: string[]; referenceAudioPaths: string[]; trimReferenceVideos: boolean },
  initialEncodedBytes = 0,
) {
  let encodedBytes = initialEncodedBytes;
  const encode = (file: string) => {
    encodedBytes += 4 * Math.ceil(statSync(file).size / 3);
    if (encodedBytes > MAX_REQUEST_BYTES - 64_000) throw new Error('Reference payload exceeds the 60 MiB upload limit');
    return readFileSync(file).toString('base64');
  };
  const audio = (file: string, name: string, seconds?: number) => {
    const target = join(temp, name + '.wav');
    ffmpeg(['-i', file, '-vn', '-ar', '32000', '-ac', '2', '-c:a', 'pcm_s16le', ...(seconds === undefined ? [] : ['-t', String(seconds)]), target]);
    return encode(target);
  };
  const images = r.referenceImagePaths.map(file => {
    if (statSync(file).size * 4 / 3 > MAX_REQUEST_BYTES - 64_000) throw new Error('Reference image exceeds upload limit');
    const meta = readImageMetadata(file);
    if (!['image/png', 'image/jpeg'].includes(meta.mimeType)) throw new Error('Local H3 reference images must be PNG or JPEG');
    return encode(file);
  });
  let videoSeconds = 0;
  const videos = r.referenceVideoPaths.map((file, i) => {
    const meta = probe(file); videoSeconds += meta.duration;
    if (videoSeconds > 15) throw new Error('Reference videos exceed fifteen seconds total');
    const prefix = `video-${i}-`;
    ffmpeg(['-i', file, '-an', '-vf', 'fps=24,scale=768:768:force_original_aspect_ratio=decrease', '-frames:v', '362', join(temp, prefix + '%04d.jpg')]);
    const files = readdirSync(temp).filter(f => f.startsWith(prefix)).sort();
    const count = Math.min(files.length, r.numFrames);
    const accepted = count - ((count - 5) % 17);
    if (accepted < 5) throw new Error('Reference video has too few decoded frames');
    if (accepted < files.length && !r.trimReferenceVideos) throw new Error('Reference video must fit the requested output frame count and 17k+5 ladder; trim it explicitly before submitting');
    return { frames: files.slice(0, accepted).map(f => encode(join(temp, f))), ...(meta.hasAudio ? { audio: audio(file, `video-audio-${i}`, accepted / 24) } : {}) };
  });
  const audioSeconds = r.referenceAudioPaths.reduce((sum, file) => sum + probe(file).duration, 0);
  if (audioSeconds > 15) throw new Error('Reference audio clips exceed fifteen seconds total');
  const audios = r.referenceAudioPaths.map((file, i) => audio(file, `audio-${i}`));
  return { images, videos, audios };
}

/** Convert bounded local references to the backend wire format before loading any weights. */
export function buildFasth3Body(raw: Fasth3OmniRequest): Record<string, unknown> {
  const r = fasth3OmniSchema.parse(raw);
  const temp = mkdtempSync(join(tmpdir(), 'fasth3-refs-'));
  try {
    const { images, videos, audios } = encodeReferences(temp, r);
    return {
      stream: true,
      model: r.model,
      prompt: r.prompt,
      width: r.width,
      height: r.height,
      num_frames: r.numFrames,
      steps: r.steps,
      ...(r.turbo ? { turbo: true } : {}),
      ...(r.seed === undefined ? {} : { seed: r.seed }),
      ref_image_size: r.referenceSize,
      ref_images: images,
      ref_videos: videos,
      ref_audios: audios,
    };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

/** Extract the exact anchor frame from sourceVideoPath and build the MLX-Serve continuation payload. */
export function buildFasth3ExtendBody(raw: Fasth3ExtendRequest): Record<string, unknown> {
  const r = fasth3ExtendSchema.parse(raw);
  const sourceMeta = probeLocalVideoFrames(r.sourceVideoPath);
  const width = r.width ?? sourceMeta.width;
  const height = r.height ?? sourceMeta.height;
  if (width !== sourceMeta.width || height !== sourceMeta.height) {
    throw new Error(`extend_parent_dimensions: source video is ${sourceMeta.width}x${sourceMeta.height}, request expects ${width}x${height}`);
  }
  if (width < 256 || width > 1536 || height < 256 || height > 1536 || width % 32 !== 0 || height % 32 !== 0) {
    throw new Error(`extend_parent_dimensions: source video ${width}x${height} must be multiples of 32 in 256..1536`);
  }
  if (width * height * r.numFrames * 3 > FASTH3_MAX_RGB_BYTES) {
    throw new Error('Decoded RGB exceeds the adapter 256 MiB compatibility limit; reduce dimensions or frames');
  }
  const frameIndex = r.sourceVideoFrameIndex ?? (sourceMeta.frames - 1);
  if (frameIndex < 0 || frameIndex >= sourceMeta.frames) {
    throw new Error(`extend_parent_invalid: sourceVideoFrameIndex ${frameIndex} is outside source video frames (0..${sourceMeta.frames - 1})`);
  }
  const temp = mkdtempSync(join(tmpdir(), 'fasth3-extend-'));
  try {
    const anchorPng = join(temp, 'anchor.png');
    ffmpeg(['-i', r.sourceVideoPath, '-vf', `select='eq(n\\,${frameIndex})'`, '-frames:v', '1', anchorPng]);
    if (!existsSync(anchorPng)) throw new Error('extend_parent_invalid: failed to extract anchor frame from ' + r.sourceVideoPath);
    const first = checkKeyframeImage(anchorPng, 'sourceVideoPath anchor frame');
    const last = r.lastFrameImagePath ? checkKeyframeImage(r.lastFrameImagePath, 'lastFrameImagePath') : undefined;
    const pack = localH3PackOf(r.model);
    if (pack?.kind === 'ref2va') {
      const { images, videos, audios } = encodeReferences(temp, r, first.length);
      // Satisfy REF2VA's >=1 visual reference requirement when no separate character/motion references are present,
      // without shifting <Picture N> indices or overflowing the 9-image limit when references are already supplied.
      const refImages = images.length + videos.length > 0 ? images : [first];
      return {
        stream: true,
        model: r.model,
        prompt: r.prompt,
        width,
        height,
        num_frames: r.numFrames,
        steps: r.steps,
        ...(r.turbo ? { turbo: true } : {}),
        ...(r.seed === undefined ? {} : { seed: r.seed }),
        first_frame_image: first,
        ref_image_size: r.referenceSize,
        ref_images: refImages,
        ref_videos: videos,
        ref_audios: audios,
      };
    }
    return {
      stream: true,
      model: r.model,
      prompt: r.prompt,
      width,
      height,
      num_frames: r.numFrames,
      steps: r.steps,
      ...(r.turbo ? { turbo: true } : {}),
      ...(r.seed === undefined ? {} : { seed: r.seed }),
      first_frame_image: first,
      ...(last ? { last_frame_image: last } : {}),
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
