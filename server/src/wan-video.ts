/**
 * Alibaba HappyWan (`happywan`) adapter over fal.ai Queue API (`FAL_KEY`).
 *
 * Verified live against fal.ai OpenAPI 3.1 on 2026-12-19 for all 5 endpoints:
 * - alibaba/happy-wan/text-to-video
 * - alibaba/happy-wan/image-to-video
 * - alibaba/happy-wan/reference-to-video
 * - alibaba/happy-wan/edit-video
 * - alibaba/happy-wan/extend-video
 *
 * All limits, defaults, picture inputs, voice capacities, and pricing keys derive
 * from WAN_CONSTRAINTS[model] and the selected operation.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { z } from 'zod';
import { config } from './config.js';
import {
  falAccountFingerprint, falAppId, FAL_MAX_SINGLE_PUT_BYTES, pollFalVideoJob, runFalVideoJob, uploadFalFile,
  type FalRequestOptions, type FalUploadEntry,
} from './fal-queue.js';
import { verifyImageFile } from './image-media.js';
import { bareFilenameSchema } from './media-utils.js';
import { videoEvents } from './video-events.js';
import { completeVideo, inspectMedia, parseRationalFps, type MediaFacts } from './video-probe.js';
import { mediaType, type VendorPoll, type VendorResult } from './vendor-video.js';

export type WanOperation = 'text' | 'image' | 'reference' | 'edit' | 'extend';
export const WAN_ASPECT_RATIOS = ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const;
export type WanAspectRatio = (typeof WAN_ASPECT_RATIOS)[number];
export const WAN_DEFAULT_MODEL = 'happywan';

export interface WanModelSpec {
  appId: string;
  endpoints: Readonly<Record<WanOperation, string>>;
  operations: readonly WanOperation[];
  resolutions: readonly string[];
  defaultResolution: string;
  aspectRatios: readonly WanAspectRatio[];
  defaultAspectRatio: WanAspectRatio;
  durationRange: readonly [number, number];
  defaultDurationSeconds: number;
  maxPromptChars: number;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxEditExtendExtraVideos: number;
  maxReferenceAudios: number;
  maxInputVideoSecondsTotal: number;
  minInputVideoSeconds: number;
  maxInputVideoBytes: number;
  videoFpsRange: readonly [number, number];
  maxAudioSecondsTotal: number;
  minAudioSeconds: number;
  maxAudioBytes: number;
  allowedAudioExtensions: readonly string[];
  audioToggle: boolean;
  voiceLimits: Readonly<Record<WanOperation, number>>;
  nativeAllDeliveries: boolean;
  priceKeys: Readonly<Record<string, { output: string; inputVideo: string }>>;
}

export const WAN_CONSTRAINTS: Readonly<Record<string, WanModelSpec>> = Object.freeze({
  happywan: Object.freeze({
    appId: 'alibaba/happy-wan',
    endpoints: Object.freeze({
      text: 'alibaba/happy-wan/text-to-video',
      image: 'alibaba/happy-wan/image-to-video',
      reference: 'alibaba/happy-wan/reference-to-video',
      edit: 'alibaba/happy-wan/edit-video',
      extend: 'alibaba/happy-wan/extend-video',
    }),
    operations: ['text', 'image', 'reference', 'edit', 'extend'] as const,
    resolutions: ['480p', '720p', '1080p'] as const,
    defaultResolution: '720p',
    aspectRatios: WAN_ASPECT_RATIOS,
    defaultAspectRatio: '16:9',
    durationRange: [2, 45] as const,
    defaultDurationSeconds: 5,
    maxPromptChars: 25_000,
    maxReferenceImages: 50,
    maxReferenceVideos: 10,
    maxEditExtendExtraVideos: 9,
    maxReferenceAudios: 10,
    maxInputVideoSecondsTotal: 45,
    minInputVideoSeconds: 2,
    maxInputVideoBytes: FAL_MAX_SINGLE_PUT_BYTES, // conservative 90 MB single-PUT cap (OpenAPI lists 100 MB)
    videoFpsRange: [24, 60] as const,
    maxAudioSecondsTotal: 45,
    minAudioSeconds: 2,
    maxAudioBytes: 15_000_000,
    allowedAudioExtensions: ['.wav', '.mp3'] as const,
    audioToggle: true,
    voiceLimits: Object.freeze({ text: 0, image: 0, reference: 10, edit: 10, extend: 0 }),
    nativeAllDeliveries: true,
    priceKeys: Object.freeze({
      '480p': Object.freeze({ output: 'wan.happywan.480p', inputVideo: 'wan.happywan.480p.input' }),
      '720p': Object.freeze({ output: 'wan.happywan.720p', inputVideo: 'wan.happywan.720p.input' }),
      '1080p': Object.freeze({ output: 'wan.happywan.1080p', inputVideo: 'wan.happywan.1080p.input' }),
    }),
  }),
});

export const WAN_MODELS = Object.keys(WAN_CONSTRAINTS);

export function wanModelSpec(model: string = WAN_DEFAULT_MODEL, catalog: Readonly<Record<string, WanModelSpec>> = WAN_CONSTRAINTS): WanModelSpec {
  if (!Object.hasOwn(catalog, model)) {
    throw new Error(`video_engine_unsupported: unsupported Wan model "${model}" (available: ${Object.keys(catalog).join(', ')})`);
  }
  return catalog[model];
}

export function wanSeconds(model: string = WAN_DEFAULT_MODEL, catalog: Readonly<Record<string, WanModelSpec>> = WAN_CONSTRAINTS): number[] {
  const [min, max] = wanModelSpec(model, catalog).durationRange;
  return Array.from({ length: max - min + 1 }, (_, i) => i + min);
}

export function wanVoiceLimit(model: string, operation: WanOperation, catalog: Readonly<Record<string, WanModelSpec>> = WAN_CONSTRAINTS): number {
  const spec = wanModelSpec(model, catalog);
  if (!spec.operations.includes(operation)) return 0;
  return spec.voiceLimits[operation] ?? 0;
}

export function wanPictureInputs(model: string, operation: WanOperation, catalog: Readonly<Record<string, WanModelSpec>> = WAN_CONSTRAINTS) {
  const spec = wanModelSpec(model, catalog);
  if (!spec.operations.includes(operation)) return undefined;
  if (operation === 'text' || operation === 'extend') return undefined;
  if (operation === 'image') return { start: 'first_frame' as const, end: 'last_frame' as const, slots: 2 };
  return { start: 'guide' as const, slots: spec.maxReferenceImages };
}

export function wanToolOperation(tool: string): WanOperation {
  if (tool === 'wan_text2video') return 'text';
  if (tool === 'wan_img2video') return 'image';
  if (tool === 'wan_reference') return 'reference';
  if (tool === 'wan_edit') return 'edit';
  if (tool === 'wan_extend') return 'extend';
  throw new Error('Unknown Wan video tool: ' + tool);
}

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'] as const;
const VIDEO_EXT = ['.mp4', '.mov'] as const;
const AUDIO_EXT = ['.wav', '.mp3'] as const;

export function buildWanSchemas(catalog: Readonly<Record<string, WanModelSpec>> = WAN_CONSTRAINTS) {
  const specs = Object.values(catalog);
  const models = Object.keys(catalog);
  const resolutions = [...new Set(specs.flatMap(s => s.resolutions))];
  const minDur = Math.min(...specs.map(s => s.durationRange[0]));
  const maxDur = Math.max(...specs.map(s => s.durationRange[1]));
  const maxPrompt = Math.max(...specs.map(s => s.maxPromptChars));
  const maxImgs = Math.max(...specs.map(s => s.maxReferenceImages));
  const maxVids = Math.max(...specs.map(s => s.maxReferenceVideos));
  const maxExtraVids = Math.max(...specs.map(s => s.maxEditExtendExtraVideos));
  const maxAuds = Math.max(...specs.map(s => s.maxReferenceAudios));

  const modelEnum = z.enum(models as [string, ...string[]]).optional().describe('HappyWan model ID (default: happywan).');
  const resEnum = z.enum(resolutions as [string, ...string[]]).optional().describe('Output resolution tier (480p, 720p, 1080p; default: 720p).');
  const ratioEnum = z.enum(WAN_ASPECT_RATIOS).optional().describe('Output aspect ratio (default: 16:9).');
  const promptField = z.string().trim().min(1).max(maxPrompt).describe('English video prompt. Reference inputs as Image 1..50, Video 1..10, Audio 1..10.');
  const durField = z.number().int().min(minDur).max(maxDur).optional().describe('Output duration in whole seconds (2–45; default: 5).');
  const audioField = z.boolean().optional().describe('Generate synchronized audio track (default: true; set false for silent output).');
  const common = {
    model: modelEnum,
    prompt: promptField,
    resolution: resEnum,
    generateAudio: audioField,
    outputPath: z.string().trim().min(1).optional(),
    filename: bareFilenameSchema('video').refine(name => /\.mp4$/i.test(name), 'Use an MP4 filename').optional(),
  };

  const checkModelOp = (op: WanOperation) => (data: Record<string, unknown>, ctx: z.RefinementCtx) => {
    const model = String(data.model ?? WAN_DEFAULT_MODEL);
    if (!Object.hasOwn(catalog, model)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['model'], message: `Unsupported Wan model: ${model}` });
      return;
    }
    const spec = catalog[model];
    if (!spec.operations.includes(op)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['model'], message: `${model} does not support operation "${op}"` });
    }
    if (typeof data.resolution === 'string' && !spec.resolutions.includes(data.resolution)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['resolution'], message: `${model} supports resolutions ${spec.resolutions.join(', ')}` });
    }
    if (typeof data.durationSeconds === 'number' && (data.durationSeconds < spec.durationRange[0] || data.durationSeconds > spec.durationRange[1])) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['durationSeconds'], message: `${model} duration must be ${spec.durationRange[0]}–${spec.durationRange[1]} seconds` });
    }
    if (typeof data.prompt === 'string' && data.prompt.length > spec.maxPromptChars) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['prompt'], message: `Prompt exceeds ${spec.maxPromptChars} characters for ${model}` });
    }
    if (Array.isArray(data.referenceImagePaths) && data.referenceImagePaths.length > spec.maxReferenceImages) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['referenceImagePaths'], message: `At most ${spec.maxReferenceImages} reference images allowed` });
    }
    const maxV = op === 'edit' || op === 'extend' ? spec.maxEditExtendExtraVideos : spec.maxReferenceVideos;
    if (Array.isArray(data.referenceVideoPaths) && data.referenceVideoPaths.length > maxV) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['referenceVideoPaths'], message: `At most ${maxV} reference videos allowed for ${op}` });
    }
    if (Array.isArray(data.referenceAudioPaths) && data.referenceAudioPaths.length > spec.maxReferenceAudios) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['referenceAudioPaths'], message: `At most ${spec.maxReferenceAudios} reference audio clips allowed` });
    }
  };

  return {
    text: z.object({ ...common, durationSeconds: durField, aspectRatio: ratioEnum }).strict().superRefine(checkModelOp('text')),
    image: z.object({
      ...common,
      sourceImagePath: z.string().trim().min(1).describe('Local opening frame image (PNG/JPEG/WebP).'),
      lastImagePath: z.string().trim().min(1).optional().describe('Optional local ending frame image.'),
      durationSeconds: durField,
      aspectRatio: ratioEnum,
    }).strict().superRefine(checkModelOp('image')),
    reference: z.object({
      ...common,
      referenceImagePaths: z.array(z.string().trim().min(1)).max(maxImgs).optional().describe('Up to 50 ordered reference images (Image 1..50).'),
      referenceVideoPaths: z.array(z.string().trim().min(1)).max(maxVids).optional().describe('Up to 10 reference videos (Video 1..10, 2–45 s each, ≤45 s total).'),
      referenceAudioPaths: z.array(z.string().trim().min(1)).max(maxAuds).optional().describe('Up to 10 WAV/MP3 voice/audio clips (Audio 1..10, 2–45 s each, ≤15 MB, ≤45 s total).'),
      durationSeconds: durField,
      aspectRatio: ratioEnum,
    }).strict().superRefine(checkModelOp('reference')),
    edit: z.object({
      ...common,
      sourceVideoPath: z.string().trim().min(1).describe('Local source video to edit (Video 1). Output follows source length.'),
      referenceImagePaths: z.array(z.string().trim().min(1)).max(maxImgs).optional().describe('Up to 50 ordered reference images (Image 1..50).'),
      referenceVideoPaths: z.array(z.string().trim().min(1)).max(maxExtraVids).optional().describe('Up to 9 extra reference videos (Video 2..10; combined with source ≤45 s).'),
      referenceAudioPaths: z.array(z.string().trim().min(1)).max(maxAuds).optional().describe('Up to 10 WAV/MP3 audio clips (standalone/non-episode only).'),
    }).strict().superRefine(checkModelOp('edit')),
    extend: z.object({
      ...common,
      sourceVideoPath: z.string().trim().min(1).describe('Local source video to extend (Video 1).'),
      referenceVideoPaths: z.array(z.string().trim().min(1)).max(maxExtraVids).optional().describe('Up to 9 extra reference videos (Video 2..10; combined with source ≤45 s).'),
      durationSeconds: durField,
    }).strict().superRefine(checkModelOp('extend')),
  };
}

const defaultWanSchemas = buildWanSchemas();
export const wanTextSchema = defaultWanSchemas.text;
export const wanImageSchema = defaultWanSchemas.image;
export const wanReferenceSchema = defaultWanSchemas.reference;
export const wanEditSchema = defaultWanSchemas.edit;
export const wanExtendSchema = defaultWanSchemas.extend;

const EMAIL_SPAN_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const QUOTED_SPAN_RE = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」/gu;
const INDEXED_TAG_RE = /(?<![\p{L}\p{N}_])(Image|Video|Audio)\s+([1-9]\d*)(?![\p{L}\p{N}_]|\.\d)/gu;

export interface WanPromptTag {
  raw: string;
  kind: 'image' | 'video' | 'audio';
  index: number;
}

export function scanWanPromptTags(prompt: string): WanPromptTag[] {
  const mask = (s: string) => ' '.repeat(s.length);
  const masked = prompt.replace(QUOTED_SPAN_RE, mask).replace(EMAIL_SPAN_RE, mask);
  return Array.from(masked.matchAll(INDEXED_TAG_RE), m => ({
    raw: m[0],
    kind: m[1].toLowerCase() as 'image' | 'video' | 'audio',
    index: Number(m[2]),
  }));
}

export interface WanManifestFile extends FalUploadEntry {
  slot: number;
  label: string;
  role: 'start_frame' | 'end_frame' | 'reference_image' | 'source_video' | 'reference_video' | 'reference_audio';
  bytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  fps?: number;
}

export interface WanBillingInputs {
  outputSeconds: number;
  measuredInputVideoSeconds: number;
  outputPriceKey: string;
  inputPriceKey: string;
}

export interface PreparedWanRequest {
  tool: string;
  engine: 'wan';
  operation: WanOperation;
  model: string;
  endpointId: string;
  appId: string;
  resolution: string;
  aspectRatio?: WanAspectRatio;
  durationSeconds: number;
  generateAudio: boolean;
  finalPrompt: string;
  promptSha256: string;
  accountFingerprint: string;
  manifest: {
    images: WanManifestFile[];
    videos: WanManifestFile[];
    audios: WanManifestFile[];
    startImage?: WanManifestFile;
    endImage?: WanManifestFile;
    sourceVideo?: WanManifestFile;
  };
  billingInputs: WanBillingInputs;
  normalizedArgs: Record<string, unknown>;
  wireSkeleton: Record<string, unknown>;
}

export interface PrepareWanContext {
  catalog?: Readonly<Record<string, WanModelSpec>>;
  isEpisode?: boolean;
  probeMedia?: (file: string) => MediaFacts;
  falOpts?: Pick<FalRequestOptions, 'queueBaseUrl' | 'apiKey'>;
}

function sha256File(file: string): { sha256: string; bytes: number } {
  const buf = readFileSync(file);
  return { sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
}

function probeMediaSync(file: string): MediaFacts {
  const stdout = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration,nb_frames:format=format_name,duration',
    '-of', 'json', file,
  ], { encoding: 'utf8', timeout: 15_000 });
  const media = JSON.parse(stdout) as MediaFacts;
  if (!media.streams?.length || !media.format?.format_name) throw new Error('Unreadable media file: ' + basename(file));
  return media;
}

function probeDuration(media: MediaFacts, file: string): number {
  const raw = Number(media.format.duration ?? media.streams[0]?.duration);
  if (!Number.isFinite(raw) || raw <= 0) throw new Error('Cannot determine media duration: ' + basename(file));
  return raw;
}

function validateWanVideo(file: string, spec: WanModelSpec, probeFn: (f: string) => MediaFacts) {
  const media = probeFn(file);
  const formats = media.format.format_name.split(',');
  if (!formats.includes('mp4') && !formats.includes('mov')) {
    throw new Error(`${basename(file)} must be an MP4 or MOV video for HappyWan`);
  }
  const video = media.streams.find(s => s.codec_type === 'video');
  if (!video || !video.width || !video.height) throw new Error(`${basename(file)} has no valid video stream`);
  const fps = (parseRationalFps(video.avg_frame_rate) ?? parseRationalFps(video.r_frame_rate))?.fps ?? null;
  if (fps === null || fps < spec.videoFpsRange[0] - 0.05 || fps > spec.videoFpsRange[1] + 0.05) {
    throw new Error(`${basename(file)} frame rate ${fps ?? 'unknown'} outside HappyWan ${spec.videoFpsRange[0]}–${spec.videoFpsRange[1]} fps range`);
  }
  const durationSeconds = probeDuration(media, file);
  if (durationSeconds < spec.minInputVideoSeconds || durationSeconds > spec.maxInputVideoSecondsTotal) {
    throw new Error(`${basename(file)} runs ${durationSeconds.toFixed(2)} s; HappyWan requires ${spec.minInputVideoSeconds}–${spec.maxInputVideoSecondsTotal} s per clip`);
  }
  return { durationSeconds, width: video.width, height: video.height, fps };
}

function validateWanImage(file: string, slot: number, role: WanManifestFile['role']): WanManifestFile {
  const real = realpathSync(file);
  const mimeType = mediaType(real, IMAGE_EXT);
  const { sha256, bytes } = sha256File(real);
  if (bytes > FAL_MAX_SINGLE_PUT_BYTES) {
    throw new Error(`fal_upload_size_exceeded: ${basename(real)} exceeds ${FAL_MAX_SINGLE_PUT_BYTES} byte upload limit`);
  }
  const meta = verifyImageFile(real);
  return { slot, label: `Image ${slot}`, role, path: real, sha256, bytes, mimeType, width: meta.width, height: meta.height };
}

export function prepareWanRequest(tool: string, rawArgs: Record<string, unknown>, ctx: PrepareWanContext = {}): PreparedWanRequest {
  const catalog = ctx.catalog ?? WAN_CONSTRAINTS;
  const schemas = catalog === WAN_CONSTRAINTS ? defaultWanSchemas : buildWanSchemas(catalog);
  const operation = wanToolOperation(tool);
  const parsed = schemas[operation].parse(rawArgs) as Record<string, unknown>;
  const model = String(parsed.model ?? WAN_DEFAULT_MODEL);
  const spec = wanModelSpec(model, catalog);
  const resolution = String(parsed.resolution ?? spec.defaultResolution);
  const generateAudio = parsed.generateAudio !== false;
  const aspectRatio = (operation === 'edit' || operation === 'extend')
    ? undefined
    : (parsed.aspectRatio ?? spec.defaultAspectRatio) as WanAspectRatio;
  const probeFn = ctx.probeMedia ?? probeMediaSync;

  if (operation === 'edit' && ctx.isEpisode && Array.isArray(parsed.referenceAudioPaths) && parsed.referenceAudioPaths.length > 0) {
    throw new Error('wan_edit_speech_unsupported: episode speech must use wan_reference; wan_edit is for non-speaking V2V edits or standalone use');
  }

  let startImage: WanManifestFile | undefined;
  let endImage: WanManifestFile | undefined;
  const images: WanManifestFile[] = [];
  if (operation === 'image') {
    startImage = validateWanImage(String(parsed.sourceImagePath), 1, 'start_frame');
    if (typeof parsed.lastImagePath === 'string') {
      endImage = validateWanImage(parsed.lastImagePath, 2, 'end_frame');
    }
  } else if (Array.isArray(parsed.referenceImagePaths)) {
    const seen = new Set<string>();
    for (let i = 0; i < parsed.referenceImagePaths.length; i += 1) {
      const entry = validateWanImage(String(parsed.referenceImagePaths[i]), i + 1, 'reference_image');
      if (seen.has(entry.path)) throw new Error(`Duplicate HappyWan reference image path: ${basename(entry.path)}`);
      seen.add(entry.path);
      images.push(entry);
    }
  }

  let sourceVideo: WanManifestFile | undefined;
  const videos: WanManifestFile[] = [];
  let totalVideoSeconds = 0;
  if (operation === 'edit' || operation === 'extend') {
    const real = realpathSync(String(parsed.sourceVideoPath));
    const mimeType = mediaType(real, VIDEO_EXT);
    const { sha256, bytes } = sha256File(real);
    if (bytes > spec.maxInputVideoBytes) {
      throw new Error(`fal_upload_size_exceeded: ${basename(real)} exceeds ${spec.maxInputVideoBytes} byte HappyWan video limit`);
    }
    const vInfo = validateWanVideo(real, spec, probeFn);
    totalVideoSeconds += vInfo.durationSeconds;
    sourceVideo = { slot: 1, label: 'Video 1', role: 'source_video', path: real, sha256, bytes, mimeType, ...vInfo };
  }
  const extraVideos = Array.isArray(parsed.referenceVideoPaths) ? parsed.referenceVideoPaths as string[] : [];
  const videoSlotOffset = sourceVideo ? 1 : 0;
  for (let i = 0; i < extraVideos.length; i += 1) {
    const real = realpathSync(extraVideos[i]);
    const mimeType = mediaType(real, VIDEO_EXT);
    const { sha256, bytes } = sha256File(real);
    if (bytes > spec.maxInputVideoBytes) {
      throw new Error(`fal_upload_size_exceeded: ${basename(real)} exceeds ${spec.maxInputVideoBytes} byte HappyWan video limit`);
    }
    const vInfo = validateWanVideo(real, spec, probeFn);
    totalVideoSeconds += vInfo.durationSeconds;
    const slot = videoSlotOffset + i + 1;
    videos.push({ slot, label: `Video ${slot}`, role: 'reference_video', path: real, sha256, bytes, mimeType, ...vInfo });
  }
  if (totalVideoSeconds > spec.maxInputVideoSecondsTotal + 1e-6) {
    throw new Error(`Combined HappyWan input videos total ${totalVideoSeconds.toFixed(2)} s; maximum is ${spec.maxInputVideoSecondsTotal} s`);
  }

  const audios: WanManifestFile[] = [];
  let totalAudioSeconds = 0;
  const rawAudios = Array.isArray(parsed.referenceAudioPaths) ? parsed.referenceAudioPaths as string[] : [];
  for (let i = 0; i < rawAudios.length; i += 1) {
    const real = realpathSync(rawAudios[i]);
    const ext = extname(real).toLowerCase();
    if (!spec.allowedAudioExtensions.includes(ext)) {
      throw new Error(`HappyWan reference audio must be WAV or MP3 (${basename(real)})`);
    }
    const mimeType = mediaType(real, AUDIO_EXT);
    const { sha256, bytes } = sha256File(real);
    if (bytes > spec.maxAudioBytes) {
      throw new Error(`${basename(real)} is ${bytes} bytes; HappyWan audio limit is ${spec.maxAudioBytes} bytes (15 MB)`);
    }
    const media = probeFn(real);
    const durationSeconds = probeDuration(media, real);
    if (durationSeconds < spec.minAudioSeconds || durationSeconds > spec.maxAudioSecondsTotal) {
      throw new Error(`${basename(real)} runs ${durationSeconds.toFixed(2)} s; HappyWan requires ${spec.minAudioSeconds}–${spec.maxAudioSecondsTotal} s per audio clip`);
    }
    totalAudioSeconds += durationSeconds;
    audios.push({ slot: i + 1, label: `Audio ${i + 1}`, role: 'reference_audio', path: real, sha256, bytes, mimeType, durationSeconds });
  }
  if (totalAudioSeconds > spec.maxAudioSecondsTotal + 1e-6) {
    throw new Error(`Combined HappyWan reference audios total ${totalAudioSeconds.toFixed(2)} s; maximum is ${spec.maxAudioSecondsTotal} s`);
  }

  const finalPrompt = String(parsed.prompt).trim();
  const totalVideosCount = (sourceVideo ? 1 : 0) + videos.length;
  for (const tag of scanWanPromptTags(finalPrompt)) {
    if (tag.kind === 'image' && images.length > 0 && tag.index > images.length) {
      throw new Error(`Prompt references "${tag.raw}", but only ${images.length} reference image(s) are attached`);
    }
    if (tag.kind === 'video' && totalVideosCount > 0 && tag.index > totalVideosCount) {
      throw new Error(`Prompt references "${tag.raw}", but only ${totalVideosCount} video(s) are attached`);
    }
    if (tag.kind === 'audio' && audios.length > 0 && tag.index > audios.length) {
      throw new Error(`Prompt references "${tag.raw}", but only ${audios.length} audio clip(s) are attached`);
    }
  }

  const durationSeconds = operation === 'edit'
    ? sourceVideo!.durationSeconds!
    : Number(parsed.durationSeconds ?? spec.defaultDurationSeconds);
  const pricePair = spec.priceKeys[resolution];
  if (!pricePair) throw new Error(`No HappyWan pricing key for ${model} ${resolution}`);

  // Always serialize explicit resolution, aspect_ratio (where supported), duration (where supported), and audio.
  const wireSkeleton: Record<string, unknown> = {
    prompt: finalPrompt,
    resolution,
    audio: generateAudio,
  };
  if (operation !== 'edit') wireSkeleton.duration = durationSeconds;
  if (aspectRatio) wireSkeleton.aspect_ratio = aspectRatio;

  const normalizedArgs: Record<string, unknown> = {
    ...parsed,
    model,
    prompt: finalPrompt,
    resolution,
    generateAudio,
    ...(operation !== 'edit' ? { durationSeconds } : {}),
    ...(aspectRatio ? { aspectRatio } : {}),
  };

  return {
    tool,
    engine: 'wan',
    operation,
    model,
    endpointId: spec.endpoints[operation],
    appId: spec.appId,
    resolution,
    aspectRatio,
    durationSeconds,
    generateAudio,
    finalPrompt,
    promptSha256: createHash('sha256').update(finalPrompt).digest('hex'),
    accountFingerprint: falAccountFingerprint(ctx.falOpts),
    manifest: {
      images,
      videos,
      audios,
      ...(startImage ? { startImage } : {}),
      ...(endImage ? { endImage } : {}),
      ...(sourceVideo ? { sourceVideo } : {}),
    },
    billingInputs: {
      outputSeconds: durationSeconds,
      measuredInputVideoSeconds: totalVideoSeconds,
      outputPriceKey: pricePair.output,
      inputPriceKey: pricePair.inputVideo,
    },
    normalizedArgs,
    wireSkeleton,
  };
}

export function wanApprovedDigests(prepared: PreparedWanRequest): Map<string, string> {
  const map = new Map<string, string>();
  const all = [
    ...(prepared.manifest.startImage ? [prepared.manifest.startImage] : []),
    ...(prepared.manifest.endImage ? [prepared.manifest.endImage] : []),
    ...(prepared.manifest.sourceVideo ? [prepared.manifest.sourceVideo] : []),
    ...prepared.manifest.images,
    ...prepared.manifest.videos,
    ...prepared.manifest.audios,
  ];
  for (const item of all) map.set(item.path, item.sha256);
  return map;
}

export async function buildWanWireBody(
  prepared: PreparedWanRequest,
  upload: (entry: FalUploadEntry) => Promise<string>,
): Promise<Record<string, unknown>> {
  const body: Record<string, unknown> = { ...prepared.wireSkeleton };
  if (prepared.manifest.startImage) body.start_image_url = await upload(prepared.manifest.startImage);
  if (prepared.manifest.endImage) body.end_image_url = await upload(prepared.manifest.endImage);
  if (prepared.manifest.sourceVideo) body.video_url = await upload(prepared.manifest.sourceVideo);
  if (prepared.manifest.images.length) {
    const urls: string[] = [];
    for (const img of prepared.manifest.images) urls.push(await upload(img));
    body.reference_image_urls = urls;
  }
  if (prepared.manifest.videos.length) {
    const urls: string[] = [];
    for (const vid of prepared.manifest.videos) urls.push(await upload(vid));
    body.reference_video_urls = urls;
  }
  if (prepared.manifest.audios.length) {
    const urls: string[] = [];
    for (const aud of prepared.manifest.audios) urls.push(await upload(aud));
    body.reference_audio_urls = urls;
  }
  return body;
}

export async function verifyWanVideo(file: string, expected: { durationSeconds: number; requireAudio: boolean }): Promise<void> {
  const head = readFileSync(file).subarray(0, 12);
  if (head.length < 12 || head.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Invalid HappyWan MP4: missing ftyp header');
  }
  const media = await inspectMedia(file, 'HappyWan', true);
  completeVideo(media, 'HappyWan');
  const duration = Number(media.format.duration);
  if (!Number.isFinite(duration) || Math.abs(duration - expected.durationSeconds) > 1.0) {
    throw new Error(`Invalid HappyWan duration: expected ~${expected.durationSeconds} s, got ${duration}`);
  }
  if (expected.requireAudio && !media.streams.some(s => s.codec_type === 'audio')) {
    throw new Error('Invalid HappyWan output: missing expected audio stream');
  }
}

export async function pollWan(
  model: string,
  requestId: string,
  ctx: FalRequestOptions & { acceptedAt?: number; appId?: string } = {},
): Promise<VendorPoll> {
  const spec = wanModelSpec(model);
  return pollFalVideoJob(ctx.appId ?? spec.appId, requestId, { ...ctx, model });
}

export async function generateWanVideo(
  tool: string,
  rawArgs: Record<string, unknown>,
  ctx: PrepareWanContext & {
    upload?: (entry: FalUploadEntry) => Promise<string>;
    falOpts?: FalRequestOptions;
    pollIntervalMs?: number;
  } = {},
): Promise<VendorResult> {
  const apiKey = ctx.falOpts?.apiKey ?? config.falApiKey;
  if (!apiKey) return { success: false, error: 'FAL_KEY is not set', terminal: true };

  const store = videoEvents.getStore();
  const approval = store?.approvedExecution;
  let prepared: PreparedWanRequest;
  let approvedDigests: ReadonlyMap<string, string> | undefined;

  if (approval?.requireApproved) {
    if (!approval.bundle?.prepared) {
      return { success: false, error: 'approval_bundle_required: managed Wan execution requires a signed prepared bundle', terminal: true };
    }
    const bundle = approval.bundle;
    const currentFp = falAccountFingerprint(ctx.falOpts);
    if (bundle.accountFingerprint && bundle.accountFingerprint !== currentFp) {
      return { success: false, error: 'account_scope_changed: FAL_KEY or queue endpoint changed after plan approval', terminal: true };
    }
    prepared = bundle.prepared as PreparedWanRequest;
    approvedDigests = bundle.approvedDigests;
  } else {
    try { prepared = prepareWanRequest(tool, rawArgs, ctx); }
    catch (error) { return { success: false, error: error instanceof Error ? error.message : String(error), terminal: true }; }
  }

  const doUpload = ctx.upload ?? ((entry: FalUploadEntry) => uploadFalFile(entry, { ...(ctx.falOpts ?? {}), approvedDigests }));
  let wireBody: Record<string, unknown>;
  try {
    wireBody = await buildWanWireBody(prepared, async entry => {
      if (approvedDigests) {
        const actualSha = createHash('sha256').update(readFileSync(entry.path)).digest('hex');
        if (actualSha !== entry.sha256 || approvedDigests.get(entry.path) !== actualSha) {
          throw new Error(`input_changed_after_approval: ${basename(entry.path)} changed after plan approval`);
        }
      }
      return doUpload(entry);
    });
  } catch (error) {
    return { success: false, error: 'HappyWan upload failed: ' + (error instanceof Error ? error.message : String(error)), terminal: true };
  }

  const result = await runFalVideoJob({
    vendor: 'HappyWan',
    endpointId: prepared.endpointId,
    model: prepared.model,
    wireBody,
    outputPath: String(prepared.normalizedArgs.outputPath ?? process.cwd()),
    filename: String(prepared.normalizedArgs.filename ?? `wan-${Date.now()}.mp4`),
    pollIntervalMs: ctx.pollIntervalMs,
    opts: ctx.falOpts,
    verify: file => verifyWanVideo(file, { durationSeconds: prepared.durationSeconds, requireAudio: prepared.generateAudio }),
  });

  if (result.success) {
    return {
      ...result,
      meta: {
        ...result.meta,
        operation: prepared.operation,
        resolution: prepared.resolution,
        promptSha256: prepared.promptSha256,
        durationSeconds: prepared.durationSeconds,
        measuredInputVideoSeconds: prepared.billingInputs.measuredInputVideoSeconds,
        outputPriceKey: prepared.billingInputs.outputPriceKey,
        inputPriceKey: prepared.billingInputs.inputPriceKey,
      },
    };
  }
  return result;
}
