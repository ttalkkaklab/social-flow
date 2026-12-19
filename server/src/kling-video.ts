/**
 * Kuaishou Kling 4.0 (`kling-4.0`) & Kling 4.5 Preview (`kling-4.5-preview`) adapter
 * plus durable Kling Voice registration (`kling_voice_register`) over fal.ai Queue API (`FAL_KEY`).
 *
 * Verified live against fal.ai OpenAPI 3.1 on 2026-12-19 for all 7 endpoints:
 * - kling/v4/text-to-video
 * - kling/v4/image-to-video
 * - kling/v4/reference-to-video
 * - kling/v4.5-preview/text-to-video
 * - kling/v4.5-preview/image-to-video
 * - kling/v4.5-preview/draft-to-video
 * - fal-ai/kling-video/create-voice
 */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path, { basename, extname } from 'node:path';
import { z } from 'zod';
import { config } from './config.js';
import {
  falAccountFingerprint, FAL_MAX_SINGLE_PUT_BYTES, pollFalJsonJob, pollFalVideoJob,
  runFalVideoJob, submitFalQueue, uploadFalFile,
  type FalRequestOptions, type FalUploadEntry,
} from './fal-queue.js';
import { verifyImageFile } from './image-media.js';
import { bareFilenameSchema } from './media-utils.js';
import { appendJsonlIdempotent, atomicJson, canonicalPath, withFileLock } from './routing-files.js';
import { videoEvents } from './video-events.js';
import { completeVideo, inspectMedia, parseRationalFps, type MediaFacts } from './video-probe.js';
import { mediaType, VendorHttpError, type VendorPoll, type VendorResult } from './vendor-video.js';

export type KlingOperation = 'text' | 'image' | 'reference' | 'draft_upgrade';
export const KLING_V4_TEXT_ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const;
export const KLING_ALL_ASPECT_RATIOS = ['auto', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const;
export type KlingAspectRatio = (typeof KLING_ALL_ASPECT_RATIOS)[number];
export const KLING_DEFAULT_MODEL = 'kling-4.0';
export const KLING_VOICE_CREATE_ENDPOINT = 'fal-ai/kling-video/create-voice';
export const KLING_VOICE_CREATE_APP_ID = 'fal-ai/kling-video';
export const KLING_VOICE_CREATE_PRICE_KEY = 'kling.voice.create';
export const KLING_VOICE_CREATE_USD = 0.007;
export const KLING_DRAFT_MAX_AGE_MS = 14 * 86_400_000;

export interface KlingPriceTier {
  base: string;
  r2v?: string;
  hdr?: string;
}

export interface KlingModelSpec {
  appId: string;
  endpoints: Readonly<Partial<Record<KlingOperation, string>>>;
  operations: readonly KlingOperation[];
  resolutions: readonly string[];
  defaultResolution: string;
  hdrResolutions: readonly string[];
  r2vResolutions: readonly string[];
  textAspectRatios: readonly KlingAspectRatio[];
  referenceAspectRatios: readonly KlingAspectRatio[];
  defaultAspectRatio: KlingAspectRatio;
  durationRange: readonly [number, number];
  defaultDurationSeconds: number;
  maxPromptChars: number;
  weightedPromptCap?: { englishLimit: number; otherLimit: number };
  supportsMultiPrompt: boolean;
  multiPrompt?: { maxShotPromptChars: number; shotDurationRange: readonly [number, number]; defaultShotDuration: number };
  maxMiddleFrames: number;
  maxTotalImages: number;
  maxElements: number;
  maxElementRefImages: number;
  maxVideoElements: number;
  elementVideoDurationRange: readonly [number, number];
  maxReferenceVideos: number;
  minReferenceVideoSeconds: number;
  maxCombinedVideoSeconds: number;
  maxVoices: number;
  voiceReference: boolean;
  nativeAllDeliveries: boolean;
  voiceLimits: Readonly<Record<KlingOperation, number>>;
  imageBounds: { minPx: number; maxBytes: number; ratioRange: readonly [number, number] };
  videoBounds: { minPx: number; maxPx: number; fpsRange: readonly [number, number]; maxBytes: number };
  priceKeys: Readonly<Record<string, KlingPriceTier>>;
  draftUpgradePriceKey?: string;
}

export const KLING_CONSTRAINTS: Readonly<Record<string, KlingModelSpec>> = Object.freeze({
  'kling-4.0': Object.freeze({
    appId: 'kling/v4',
    endpoints: Object.freeze({
      text: 'kling/v4/text-to-video',
      image: 'kling/v4/image-to-video',
      reference: 'kling/v4/reference-to-video',
    }),
    operations: ['text', 'image', 'reference'] as const,
    resolutions: ['720p', '1080p', '4k'] as const,
    defaultResolution: '720p',
    hdrResolutions: ['1080p', '4k'] as const,
    r2vResolutions: ['720p', '1080p', '4k'] as const,
    textAspectRatios: KLING_V4_TEXT_ASPECT_RATIOS,
    referenceAspectRatios: KLING_ALL_ASPECT_RATIOS,
    defaultAspectRatio: '16:9',
    durationRange: [3, 30] as const,
    defaultDurationSeconds: 5,
    maxPromptChars: 26_000,
    supportsMultiPrompt: true,
    multiPrompt: Object.freeze({ maxShotPromptChars: 512, shotDurationRange: [1, 30] as const, defaultShotDuration: 5 }),
    maxMiddleFrames: 8,
    maxTotalImages: 10,
    maxElements: 7,
    maxElementRefImages: 3,
    maxVideoElements: 3,
    elementVideoDurationRange: [3.0, 8.05] as const,
    maxReferenceVideos: 5,
    minReferenceVideoSeconds: 3.0,
    maxCombinedVideoSeconds: 30.0,
    maxVoices: 3,
    voiceReference: true,
    nativeAllDeliveries: true,
    voiceLimits: Object.freeze({ text: 0, image: 0, reference: 3, draft_upgrade: 0 }),
    imageBounds: Object.freeze({ minPx: 300, maxBytes: 30_000_000, ratioRange: [0.40, 2.50] as const }),
    videoBounds: Object.freeze({ minPx: 700, maxPx: 4553, fpsRange: [23.9, 60.05] as const, maxBytes: FAL_MAX_SINGLE_PUT_BYTES }),
    priceKeys: Object.freeze({
      '720p': Object.freeze({ base: 'kling.v4.720p', r2v: 'kling.v4.r2v.720p' }),
      '1080p': Object.freeze({ base: 'kling.v4.1080p', r2v: 'kling.v4.r2v.1080p', hdr: 'kling.v4.hdr.1080p' }),
      '4k': Object.freeze({ base: 'kling.v4.4k', r2v: 'kling.v4.r2v.4k', hdr: 'kling.v4.hdr.4k' }),
    }),
  }),
  'kling-4.5-preview': Object.freeze({
    appId: 'kling/v4.5-preview',
    endpoints: Object.freeze({
      text: 'kling/v4.5-preview/text-to-video',
      image: 'kling/v4.5-preview/image-to-video',
      draft_upgrade: 'kling/v4.5-preview/draft-to-video',
    }),
    operations: ['text', 'image', 'draft_upgrade'] as const,
    resolutions: ['480p', '1080p'] as const,
    defaultResolution: '1080p',
    hdrResolutions: [] as const,
    r2vResolutions: [] as const,
    textAspectRatios: KLING_ALL_ASPECT_RATIOS,
    referenceAspectRatios: [] as const,
    defaultAspectRatio: '16:9',
    durationRange: [3, 45] as const,
    defaultDurationSeconds: 10,
    maxPromptChars: 52_000,
    weightedPromptCap: Object.freeze({ englishLimit: 52_000, otherLimit: 22_000 }),
    supportsMultiPrompt: false,
    maxMiddleFrames: 0,
    maxTotalImages: 2,
    maxElements: 0,
    maxElementRefImages: 0,
    maxVideoElements: 0,
    elementVideoDurationRange: [3.0, 8.05] as const,
    maxReferenceVideos: 0,
    minReferenceVideoSeconds: 3.0,
    maxCombinedVideoSeconds: 0,
    maxVoices: 0,
    voiceReference: false,
    nativeAllDeliveries: false,
    voiceLimits: Object.freeze({ text: 0, image: 0, reference: 0, draft_upgrade: 0 }),
    imageBounds: Object.freeze({ minPx: 300, maxBytes: 30_000_000, ratioRange: [0.40, 2.50] as const }),
    videoBounds: Object.freeze({ minPx: 700, maxPx: 4553, fpsRange: [23.9, 60.05] as const, maxBytes: FAL_MAX_SINGLE_PUT_BYTES }),
    priceKeys: Object.freeze({
      '480p': Object.freeze({ base: 'kling.v45.480p' }),
      '1080p': Object.freeze({ base: 'kling.v45.1080p' }),
    }),
    draftUpgradePriceKey: 'kling.v45.draft_upgrade.1080p',
  }),
});

export const KLING_MODELS = Object.keys(KLING_CONSTRAINTS);

export function klingModelSpec(model: string = KLING_DEFAULT_MODEL, catalog: Readonly<Record<string, KlingModelSpec>> = KLING_CONSTRAINTS): KlingModelSpec {
  if (!Object.hasOwn(catalog, model)) {
    throw new Error(`video_engine_unsupported: unsupported Kling model "${model}" (available: ${Object.keys(catalog).join(', ')})`);
  }
  return catalog[model];
}

export function klingSeconds(model: string = KLING_DEFAULT_MODEL, catalog: Readonly<Record<string, KlingModelSpec>> = KLING_CONSTRAINTS): number[] {
  const [min, max] = klingModelSpec(model, catalog).durationRange;
  return Array.from({ length: max - min + 1 }, (_, i) => i + min);
}

export function klingVoiceLimit(model: string, operation: KlingOperation, catalog: Readonly<Record<string, KlingModelSpec>> = KLING_CONSTRAINTS): number {
  const spec = klingModelSpec(model, catalog);
  if (!spec.operations.includes(operation)) return 0;
  return spec.voiceLimits[operation] ?? 0;
}

export function klingPictureInputs(model: string, operation: KlingOperation, catalog: Readonly<Record<string, KlingModelSpec>> = KLING_CONSTRAINTS) {
  const spec = klingModelSpec(model, catalog);
  if (!spec.operations.includes(operation)) return undefined;
  if (operation === 'text' || operation === 'draft_upgrade') return undefined;
  if (operation === 'image') {
    return spec.maxMiddleFrames > 0
      ? { start: 'first_frame' as const, end: 'last_frame' as const, middleFrames: spec.maxMiddleFrames, slots: spec.maxTotalImages }
      : { start: 'first_frame' as const, end: 'last_frame' as const, slots: spec.maxTotalImages };
  }
  return {
    start: 'first_frame' as const,
    end: 'last_frame' as const,
    middleFrames: spec.maxMiddleFrames,
    slots: spec.maxTotalImages,
    elements: spec.maxElements,
    videoElements: spec.maxVideoElements,
  };
}

export function klingToolOperation(tool: string): KlingOperation {
  if (tool === 'kling_text2video') return 'text';
  if (tool === 'kling_img2video') return 'image';
  if (tool === 'kling_reference') return 'reference';
  if (tool === 'kling_draft_upgrade') return 'draft_upgrade';
  throw new Error('Unknown Kling video tool: ' + tool);
}

export function klingWeightedPromptRatio(prompt: string, cap = { englishLimit: 52_000, otherLimit: 22_000 }): number {
  let ascii = 0;
  let other = 0;
  for (const ch of prompt) {
    if (ch.codePointAt(0)! <= 0x7f) ascii += 1;
    else other += 1;
  }
  return ascii / cap.englishLimit + other / cap.otherLimit;
}

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'] as const;
const VIDEO_EXT = ['.mp4', '.mov'] as const;
const VOICE_MEDIA_EXT = ['.wav', '.mp3', '.mp4', '.mov'] as const;

export const klingMultiPromptShotSchema = z.object({
  prompt: z.string().trim().min(1).max(512).describe('Shot prompt (1–512 characters).'),
  duration: z.number().int().min(1).max(30).default(5).describe('Shot duration in whole seconds (1–30, default 5).'),
}).strict();

export const klingElementInputSchema = z.object({
  frontalImagePath: z.string().trim().min(1).optional().describe('Frontal portrait/subject image for image-based Element.'),
  referenceImagePaths: z.array(z.string().trim().min(1)).max(3).optional().describe('Up to 3 additional reference angles for image-based Element.'),
  videoPath: z.string().trim().min(1).optional().describe('3–8 s character/object reference video for video-based Element (mutually exclusive with images).'),
  voiceId: z.string().trim().min(1).optional().describe('Registered Kling voice_id bound to this Element.'),
  label: z.string().trim().min(1).optional().describe('Optional human-readable cast/element label for planning manifests.'),
}).strict();

export function buildKlingSchemas(catalog: Readonly<Record<string, KlingModelSpec>> = KLING_CONSTRAINTS) {
  const specs = Object.values(catalog);
  const models = Object.keys(catalog);
  const resolutions = [...new Set(specs.flatMap(s => s.resolutions))];
  const minDur = Math.min(...specs.map(s => s.durationRange[0]));
  const maxDur = Math.max(...specs.map(s => s.durationRange[1]));
  const maxPrompt = Math.max(...specs.map(s => s.maxPromptChars));

  const modelEnum = z.enum(models as [string, ...string[]]).optional().describe('Kling model ID (kling-4.0 or kling-4.5-preview; default: kling-4.0).');
  const resEnum = z.enum(resolutions as [string, ...string[]]).optional().describe('Output resolution (kling-4.0: 720p/1080p/4k, default 720p; kling-4.5-preview: 480p/1080p, default 1080p).');
  const durField = z.number().int().min(minDur).max(maxDur).optional().describe('Output duration in whole seconds (kling-4.0: 3–30; kling-4.5-preview: 3–45).');
  const hdrField = z.boolean().optional().describe('Enable HDR output (kling-4.0 at 1080p or 4k only; adds per-second surcharge).');
  const multiPromptField = z.array(klingMultiPromptShotSchema).min(1).optional().describe('Multi-shot prompt sequence (kling-4.0 only; mutually exclusive with prompt).');
  const commonOut = {
    outputPath: z.string().trim().min(1).optional(),
    filename: bareFilenameSchema('video').refine(name => /\.mp4$/i.test(name), 'Use an MP4 filename').optional(),
  };

  const checkModelOp = (op: KlingOperation) => (data: Record<string, unknown>, ctx: z.RefinementCtx) => {
    const defaultModel = op === 'draft_upgrade' ? 'kling-4.5-preview' : KLING_DEFAULT_MODEL;
    const model = String(data.model ?? defaultModel);
    if (!Object.hasOwn(catalog, model)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['model'], message: `Unsupported Kling model: ${model}` });
      return;
    }
    const spec = catalog[model];
    if (!spec.operations.includes(op)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['model'], message: `${model} does not support operation "${op}"` });
      return;
    }
    if (op === 'draft_upgrade') return;

    const resolution = String(data.resolution ?? spec.defaultResolution);
    if (!spec.resolutions.includes(resolution)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['resolution'], message: `${model} supports resolutions ${spec.resolutions.join(', ')}` });
    }
    if (data.hdr === true && !spec.hdrResolutions.includes(resolution)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['hdr'], message: `HDR is only supported on ${model} at ${spec.hdrResolutions.join(', ') || 'none'}` });
    }
    if (typeof data.aspectRatio === 'string') {
      const allowedRatios = op === 'text' ? spec.textAspectRatios : spec.referenceAspectRatios;
      if (!allowedRatios.includes(data.aspectRatio as KlingAspectRatio)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['aspectRatio'], message: `${model} ${op} supports aspect ratios ${allowedRatios.join(', ')}` });
      }
    }
    const hasPrompt = typeof data.prompt === 'string' && data.prompt.trim().length > 0;
    const hasMulti = Array.isArray(data.multiPrompt) && data.multiPrompt.length > 0;
    if (hasMulti && !spec.supportsMultiPrompt) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['multiPrompt'], message: `${model} does not support multiPrompt` });
    }
    if (hasPrompt && hasMulti) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['multiPrompt'], message: 'prompt and multiPrompt are mutually exclusive' });
    }
    if ((op === 'text' || op === 'reference') && !hasPrompt && !hasMulti) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['prompt'], message: `${op} requires either prompt or multiPrompt` });
    }
    if (hasPrompt) {
      const p = String(data.prompt);
      if (spec.weightedPromptCap) {
        if (klingWeightedPromptRatio(p, spec.weightedPromptCap) > 1.0 + 1e-9) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['prompt'], message: `${model} prompt exceeds weighted character budget (52,000 ASCII / 22,000 non-ASCII)` });
        }
      } else if (p.length > spec.maxPromptChars) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['prompt'], message: `Prompt exceeds ${spec.maxPromptChars} characters for ${model}` });
      }
    }
    if (typeof data.durationSeconds === 'number' && (data.durationSeconds < spec.durationRange[0] || data.durationSeconds > spec.durationRange[1])) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['durationSeconds'], message: `${model} duration must be ${spec.durationRange[0]}–${spec.durationRange[1]} seconds` });
    }
    if (hasMulti) {
      const shots = data.multiPrompt as Array<{ prompt: string; duration: number }>;
      const total = shots.reduce((sum, s) => sum + s.duration, 0);
      if (total < spec.durationRange[0] || total > spec.durationRange[1]) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['multiPrompt'], message: `multiPrompt shot durations total ${total} s; must be ${spec.durationRange[0]}–${spec.durationRange[1]} s` });
      }
      if (typeof data.durationSeconds === 'number' && data.durationSeconds !== total) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['durationSeconds'], message: `durationSeconds (${data.durationSeconds}) must equal multiPrompt sum (${total})` });
      }
    }
    if (op === 'image') {
      if (model === 'kling-4.0' && !data.sourceImagePath) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceImagePath'], message: 'kling-4.0 image-to-video requires sourceImagePath' });
      }
      if (model === 'kling-4.5-preview' && !data.sourceImagePath && !data.lastImagePath) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceImagePath'], message: 'kling-4.5-preview image-to-video requires sourceImagePath or lastImagePath' });
      }
      if (Array.isArray(data.middleImagePaths) && data.middleImagePaths.length > spec.maxMiddleFrames) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['middleImagePaths'], message: `${model} accepts at most ${spec.maxMiddleFrames} middle frames` });
      }
    }
    if (op === 'reference') {
      const framesCount = (data.sourceImagePath ? 1 : 0)
        + (Array.isArray(data.middleImagePaths) ? data.middleImagePaths.length : 0)
        + (data.lastImagePath ? 1 : 0)
        + (Array.isArray(data.referenceImagePaths) ? data.referenceImagePaths.length : 0);
      if (framesCount > spec.maxTotalImages) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['referenceImagePaths'], message: `Total frame + reference images (${framesCount}) exceeds ${spec.maxTotalImages}` });
      }
      if (Array.isArray(data.middleImagePaths) && data.middleImagePaths.length > spec.maxMiddleFrames) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['middleImagePaths'], message: `At most ${spec.maxMiddleFrames} middle frames allowed` });
      }
      if (Array.isArray(data.referenceVideoPaths) && data.referenceVideoPaths.length > spec.maxReferenceVideos) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['referenceVideoPaths'], message: `At most ${spec.maxReferenceVideos} reference videos allowed` });
      }
      const elements = Array.isArray(data.elements) ? data.elements as Array<{ frontalImagePath?: string; referenceImagePaths?: string[]; videoPath?: string; voiceId?: string }> : [];
      if (elements.length > spec.maxElements) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['elements'], message: `At most ${spec.maxElements} elements allowed` });
      }
      let videoElemCount = 0;
      let elemVoiceCount = 0;
      for (let i = 0; i < elements.length; i += 1) {
        const el = elements[i];
        const hasImg = Boolean(el.frontalImagePath || el.referenceImagePaths?.length);
        const hasVid = Boolean(el.videoPath);
        if (hasImg && hasVid) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['elements', i], message: 'Element cannot mix images and videoPath' });
        }
        if (!hasImg && !hasVid) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['elements', i], message: 'Element must provide frontalImagePath or videoPath' });
        }
        if (hasImg && !el.frontalImagePath) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['elements', i, 'frontalImagePath'], message: 'Image Element requires frontalImagePath' });
        }
        if (hasVid) videoElemCount += 1;
        if (el.voiceId) elemVoiceCount += 1;
      }
      if (videoElemCount > spec.maxVideoElements) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['elements'], message: `At most ${spec.maxVideoElements} video elements allowed` });
      }
      const directVoices = Array.isArray(data.voiceIds) ? data.voiceIds.length : 0;
      if (directVoices + elemVoiceCount > spec.maxVoices) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['voiceIds'], message: `Combined voiceIds (${directVoices}) and element voices (${elemVoiceCount}) exceeds ${spec.maxVoices}` });
      }
      if (data.keepAudio === true) {
        const hasRefVideos = Array.isArray(data.referenceVideoPaths) && data.referenceVideoPaths.length > 0;
        if (!hasRefVideos) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['keepAudio'], message: 'keepAudio requires at least one reference video' });
        }
        if (directVoices + elemVoiceCount > 0) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['keepAudio'], message: 'keepAudio cannot be combined with voiceIds or element voices' });
        }
      }
    }
  };

  return {
    text: z.object({
      model: modelEnum,
      prompt: z.string().trim().min(1).max(maxPrompt).optional().describe('Video prompt (mutually exclusive with multiPrompt on kling-4.0).'),
      multiPrompt: multiPromptField,
      durationSeconds: durField,
      resolution: resEnum,
      aspectRatio: z.enum(KLING_ALL_ASPECT_RATIOS).optional().describe('Aspect ratio (kling-4.0 forbids auto; default: 16:9).'),
      hdr: hdrField,
      ...commonOut,
    }).strict().superRefine(checkModelOp('text')),
    image: z.object({
      model: modelEnum,
      sourceImagePath: z.string().trim().min(1).optional().describe('Opening frame image (required on kling-4.0; optional on kling-4.5-preview when lastImagePath is provided).'),
      middleImagePaths: z.array(z.string().trim().min(1)).max(8).optional().describe('Up to 8 ordered intermediate keyframes (kling-4.0 only).'),
      lastImagePath: z.string().trim().min(1).optional().describe('Optional ending frame image.'),
      prompt: z.string().trim().min(1).max(maxPrompt).optional().describe('Optional motion/scene prompt (mutually exclusive with multiPrompt).'),
      multiPrompt: multiPromptField,
      durationSeconds: durField,
      resolution: resEnum,
      hdr: hdrField,
      ...commonOut,
    }).strict().superRefine(checkModelOp('image')),
    reference: z.object({
      model: modelEnum,
      prompt: z.string().trim().min(1).max(maxPrompt).optional().describe('Prompt referencing @Element1..7, @Image1..10, @Video1..5, @Voice1..3 (mutually exclusive with multiPrompt).'),
      multiPrompt: multiPromptField,
      sourceImagePath: z.string().trim().min(1).optional().describe('Optional opening frame image (counts toward 10-image total).'),
      middleImagePaths: z.array(z.string().trim().min(1)).max(8).optional().describe('Up to 8 ordered intermediate keyframes (counts toward 10-image total).'),
      lastImagePath: z.string().trim().min(1).optional().describe('Optional ending frame image (counts toward 10-image total).'),
      referenceImagePaths: z.array(z.string().trim().min(1)).max(10).optional().describe('Additional reference images (@Image1..10; combined with frame images ≤10).'),
      referenceVideoPaths: z.array(z.string().trim().min(1)).max(5).optional().describe('Up to 5 reference videos (@Video1..5; 3–30 s total combined with video elements).'),
      elements: z.array(klingElementInputSchema).max(7).optional().describe('Up to 7 consistent character/object Elements (@Element1..7; at most 3 video Elements).'),
      voiceIds: z.array(z.string().trim().min(1)).max(3).optional().describe('Up to 3 pre-registered Kling voice IDs (@Voice1..3; combined with element voices ≤3).'),
      keepAudio: z.boolean().optional().describe('Preserve audio from reference video (requires referenceVideoPaths and zero voices).'),
      durationSeconds: durField,
      resolution: resEnum,
      aspectRatio: z.enum(KLING_ALL_ASPECT_RATIOS).optional().describe('Aspect ratio (auto or explicit ratio; default: 16:9).'),
      hdr: hdrField,
      ...commonOut,
    }).strict().superRefine(checkModelOp('reference')),
    draft_upgrade: z.object({
      model: modelEnum,
      draftId: z.string().trim().min(1).describe('Verified 480p draft_id produced by a completed kling-4.5-preview text or image job.'),
      ...commonOut,
    }).strict().superRefine(checkModelOp('draft_upgrade')),
  };
}

const defaultKlingSchemas = buildKlingSchemas();
export const klingTextSchema = defaultKlingSchemas.text;
export const klingImageSchema = defaultKlingSchemas.image;
export const klingReferenceSchema = defaultKlingSchemas.reference;
export const klingDraftUpgradeSchema = defaultKlingSchemas.draft_upgrade;

export const klingVoiceRegisterSchema = z.object({
  action: z.enum(['register', 'reconcile']).default('register').describe('register (default) creates or reuses a cached Kling voice_id; reconcile settles an ambiguous submission.'),
  audioPath: z.string().trim().min(1).describe('Local 5–30 s solo voice sample (.wav, .mp3, .mp4, or .mov).'),
  storeDir: z.string().trim().min(1).describe('Canonical episode root (with storyboard/scenes.js or .work/model-settings.json) or channel assets directory (data/<channel>/assets).'),
  characterId: z.string().trim().min(1).optional().describe('Character ID for cast voice binding verification.'),
  standaloneVoice: z.boolean().optional().describe('Explicit opt-in when registering a voice outside a cast member.'),
  evidence: z.string().trim().min(1).optional().describe('Reconciliation evidence (required when action is reconcile).'),
  spentUsd: z.number().min(0).optional().describe('Confirmed provider spend in USD (required when action is reconcile).'),
  executorStopped: z.boolean().optional().describe('Confirm no active registration executor is running (must be true when action is reconcile).'),
}).strict();

const EMAIL_SPAN_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const QUOTED_SPAN_RE = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」/gu;
const KLING_TAG_RE = /(?<![\p{L}\p{N}_])@(Element|Image|Video|Voice)([1-9]\d*)(?![\p{L}\p{N}_]|\.\d)|(?<![\p{L}\p{N}_])@image_([12])(?![\p{L}\p{N}_])/gu;

export interface KlingPromptTag {
  raw: string;
  kind: 'element' | 'image' | 'video' | 'voice' | 'frame_image';
  index: number;
}

export function scanKlingPromptTags(prompt: string): KlingPromptTag[] {
  const mask = (s: string) => ' '.repeat(s.length);
  const masked = prompt.replace(QUOTED_SPAN_RE, mask).replace(EMAIL_SPAN_RE, mask);
  return Array.from(masked.matchAll(KLING_TAG_RE), m => {
    if (m[3]) return { raw: m[0], kind: 'frame_image', index: Number(m[3]) };
    return {
      raw: m[0],
      kind: m[1].toLowerCase() as 'element' | 'image' | 'video' | 'voice',
      index: Number(m[2]),
    };
  });
}

export interface KlingManifestFile extends FalUploadEntry {
  slot: number;
  label: string;
  role: 'start_frame' | 'middle_frame' | 'end_frame' | 'reference_image' | 'reference_video' | 'element_frontal' | 'element_ref' | 'element_video';
  bytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  fps?: number;
}

export interface KlingManifestElement {
  slot: number;
  label: string;
  kind: 'image' | 'video';
  frontalImage?: KlingManifestFile;
  referenceImages?: KlingManifestFile[];
  video?: KlingManifestFile;
  voiceId?: string;
}

export interface VerifiedKlingDraftReceipt {
  draftId: string;
  engine: 'kling';
  model: 'kling-4.5-preview';
  originOperation: 'text' | 'image';
  resolution: '480p';
  providerId: string;
  outputSha256: string;
  durationSeconds: number;
  acceptedAt: number;
  draftExpiresAt?: number;
  accountFingerprint: string;
}

export interface KlingBillingComponent {
  key: string;
  quantity: number;
}

export interface KlingBillingInputs {
  outputSeconds: number;
  measuredInputVideoSeconds: number;
  hasVideoInput: boolean;
  hdr: boolean;
  components: KlingBillingComponent[];
}

export interface PreparedKlingRequest {
  tool: string;
  engine: 'kling';
  operation: KlingOperation;
  model: string;
  endpointId: string;
  appId: string;
  resolution: string;
  aspectRatio?: KlingAspectRatio;
  durationSeconds: number;
  hdr: boolean;
  finalPrompt?: string;
  promptSha256?: string;
  multiPrompt?: Array<{ prompt: string; duration: number }>;
  multiPromptSha256?: string;
  accountFingerprint: string;
  draftReceipt?: VerifiedKlingDraftReceipt;
  manifest: {
    startImage?: KlingManifestFile;
    middleImages: KlingManifestFile[];
    endImage?: KlingManifestFile;
    referenceImages: KlingManifestFile[];
    referenceVideos: KlingManifestFile[];
    elements: KlingManifestElement[];
    voiceIds: string[];
  };
  billingInputs: KlingBillingInputs;
  normalizedArgs: Record<string, unknown>;
  wireSkeleton: Record<string, unknown>;
}

export interface PrepareKlingContext {
  catalog?: Readonly<Record<string, KlingModelSpec>>;
  isEpisode?: boolean;
  probeMedia?: (file: string) => MediaFacts;
  resolveDraftReceipt?: (draftId: string) => VerifiedKlingDraftReceipt | null;
  falOpts?: Pick<FalRequestOptions, 'queueBaseUrl' | 'apiKey'>;
  now?: () => number;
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

function validateKlingImage(file: string, slot: number, role: KlingManifestFile['role'], spec: KlingModelSpec, label?: string): KlingManifestFile {
  const real = realpathSync(file);
  const mimeType = mediaType(real, IMAGE_EXT);
  const { sha256, bytes } = sha256File(real);
  if (bytes > spec.imageBounds.maxBytes) {
    throw new Error(`${basename(real)} is ${bytes} bytes; Kling image limit is ${spec.imageBounds.maxBytes} bytes (30 MB)`);
  }
  const meta = verifyImageFile(real);
  if (meta.width < spec.imageBounds.minPx || meta.height < spec.imageBounds.minPx) {
    throw new Error(`${basename(real)} is ${meta.width}x${meta.height}; Kling requires at least ${spec.imageBounds.minPx}px on each side`);
  }
  const ratio = meta.width / meta.height;
  if (ratio < spec.imageBounds.ratioRange[0] || ratio > spec.imageBounds.ratioRange[1]) {
    throw new Error(`${basename(real)} aspect ratio ${ratio.toFixed(2)} outside Kling ${spec.imageBounds.ratioRange[0]}–${spec.imageBounds.ratioRange[1]} range`);
  }
  return { slot, label: label ?? `@Image${slot}`, role, path: real, sha256, bytes, mimeType, width: meta.width, height: meta.height };
}

function validateKlingVideo(
  file: string,
  slot: number,
  role: 'reference_video' | 'element_video',
  spec: KlingModelSpec,
  probeFn: (f: string) => MediaFacts,
  label: string,
): KlingManifestFile {
  const real = realpathSync(file);
  const mimeType = mediaType(real, VIDEO_EXT);
  const { sha256, bytes } = sha256File(real);
  if (bytes > spec.videoBounds.maxBytes) {
    throw new Error(`fal_upload_size_exceeded: ${basename(real)} exceeds ${spec.videoBounds.maxBytes} byte Kling upload limit`);
  }
  const media = probeFn(real);
  const formats = media.format.format_name.split(',');
  if (!formats.includes('mp4') && !formats.includes('mov')) {
    throw new Error(`${basename(real)} must be an MP4 or MOV video for Kling`);
  }
  const video = media.streams.find(s => s.codec_type === 'video');
  if (!video || !video.width || !video.height) throw new Error(`${basename(real)} has no valid video stream`);
  if (video.width < spec.videoBounds.minPx || video.height < spec.videoBounds.minPx
    || video.width > spec.videoBounds.maxPx || video.height > spec.videoBounds.maxPx) {
    throw new Error(`${basename(real)} is ${video.width}x${video.height}; Kling requires ${spec.videoBounds.minPx}–${spec.videoBounds.maxPx}px`);
  }
  const fps = (parseRationalFps(video.avg_frame_rate) ?? parseRationalFps(video.r_frame_rate))?.fps ?? null;
  if (fps === null || fps < spec.videoBounds.fpsRange[0] || fps > spec.videoBounds.fpsRange[1]) {
    throw new Error(`${basename(real)} frame rate ${fps ?? 'unknown'} outside Kling ${spec.videoBounds.fpsRange[0]}–${spec.videoBounds.fpsRange[1]} fps range`);
  }
  const durationSeconds = probeDuration(media, real);
  if (role === 'element_video') {
    if (durationSeconds < spec.elementVideoDurationRange[0] - 0.01 || durationSeconds > spec.elementVideoDurationRange[1]) {
      throw new Error(`${basename(real)} runs ${durationSeconds.toFixed(2)} s; Kling video Element requires ${spec.elementVideoDurationRange[0]}–${spec.elementVideoDurationRange[1]} s`);
    }
  } else if (durationSeconds < spec.minReferenceVideoSeconds - 0.01 || durationSeconds > spec.maxCombinedVideoSeconds) {
    throw new Error(`${basename(real)} runs ${durationSeconds.toFixed(2)} s; Kling reference video requires ${spec.minReferenceVideoSeconds}–${spec.maxCombinedVideoSeconds} s`);
  }
  return { slot, label, role, path: real, sha256, bytes, mimeType, width: video.width, height: video.height, durationSeconds, fps };
}

export function assertVerifiedKlingDraftReceipt(
  receipt: VerifiedKlingDraftReceipt | null | undefined,
  draftId: string,
  accountFingerprint: string,
  nowMs: number,
): VerifiedKlingDraftReceipt {
  if (!receipt) {
    throw new Error(`kling_draft_unverified: draft "${draftId}" has no verified completed 480p kling-4.5-preview receipt`);
  }
  if (receipt.draftId !== draftId || receipt.engine !== 'kling' || receipt.model !== 'kling-4.5-preview'
    || receipt.resolution !== '480p' || !receipt.outputSha256 || !Number.isFinite(receipt.durationSeconds) || receipt.durationSeconds <= 0) {
    throw new Error(`kling_draft_unverified: draft "${draftId}" receipt is incomplete or not a 480p kling-4.5-preview draft`);
  }
  if (receipt.accountFingerprint !== accountFingerprint) {
    throw new Error(`kling_draft_account_mismatch: draft "${draftId}" belongs to a different FAL_KEY or queue endpoint`);
  }
  if (!Number.isFinite(receipt.acceptedAt) || nowMs - receipt.acceptedAt > KLING_DRAFT_MAX_AGE_MS) {
    throw new Error(`kling_draft_expired: draft "${draftId}" exceeded the 14-day draft retention window from acceptedAt`);
  }
  if (typeof receipt.draftExpiresAt === 'number' && nowMs >= receipt.draftExpiresAt) {
    throw new Error(`kling_draft_expired: draft "${draftId}" passed provider draft_expires_at`);
  }
  return receipt;
}

export function prepareKlingRequest(tool: string, rawArgs: Record<string, unknown>, ctx: PrepareKlingContext = {}): PreparedKlingRequest {
  const catalog = ctx.catalog ?? KLING_CONSTRAINTS;
  const schemas = catalog === KLING_CONSTRAINTS ? defaultKlingSchemas : buildKlingSchemas(catalog);
  const operation = klingToolOperation(tool);
  const parsed = schemas[operation].parse(rawArgs) as Record<string, unknown>;
  const defaultModel = operation === 'draft_upgrade' ? 'kling-4.5-preview' : KLING_DEFAULT_MODEL;
  const model = String(parsed.model ?? defaultModel);
  const spec = klingModelSpec(model, catalog);
  const endpointId = spec.endpoints[operation];
  if (!endpointId) throw new Error(`${model} does not support operation "${operation}"`);
  const accountFingerprint = falAccountFingerprint(ctx.falOpts);
  const nowMs = (ctx.now ?? Date.now)();

  if (operation === 'draft_upgrade') {
    const draftId = String(parsed.draftId).trim();
    const receipt = assertVerifiedKlingDraftReceipt(ctx.resolveDraftReceipt?.(draftId), draftId, accountFingerprint, nowMs);
    if (!spec.draftUpgradePriceKey) throw new Error(`No draft upgrade price key for ${model}`);
    const components: KlingBillingComponent[] = [{ key: spec.draftUpgradePriceKey, quantity: receipt.durationSeconds }];
    return {
      tool,
      engine: 'kling',
      operation,
      model,
      endpointId,
      appId: spec.appId,
      resolution: '1080p',
      durationSeconds: receipt.durationSeconds,
      hdr: false,
      accountFingerprint,
      draftReceipt: receipt,
      manifest: { middleImages: [], referenceImages: [], referenceVideos: [], elements: [], voiceIds: [] },
      billingInputs: {
        outputSeconds: receipt.durationSeconds,
        measuredInputVideoSeconds: 0,
        hasVideoInput: false,
        hdr: false,
        components,
      },
      normalizedArgs: { ...parsed, model, draftId },
      // Draft-to-video wire contract: ONLY { draft_id }!
      wireSkeleton: { draft_id: draftId },
    };
  }

  const probeFn = ctx.probeMedia ?? probeMediaSync;
  const resolution = String(parsed.resolution ?? spec.defaultResolution);
  const hdr = parsed.hdr === true;
  const aspectRatio = operation === 'image'
    ? undefined
    : (parsed.aspectRatio ?? spec.defaultAspectRatio) as KlingAspectRatio;
  const finalPrompt = typeof parsed.prompt === 'string' && parsed.prompt.trim() ? parsed.prompt.trim() : undefined;
  const multiPrompt = Array.isArray(parsed.multiPrompt) && parsed.multiPrompt.length
    ? (parsed.multiPrompt as Array<{ prompt: string; duration: number }>).map(s => ({ prompt: s.prompt.trim(), duration: s.duration }))
    : undefined;
  const durationSeconds = multiPrompt
    ? multiPrompt.reduce((sum, s) => sum + s.duration, 0)
    : Number(parsed.durationSeconds ?? spec.defaultDurationSeconds);

  let startImage: KlingManifestFile | undefined;
  const middleImages: KlingManifestFile[] = [];
  let endImage: KlingManifestFile | undefined;
  const referenceImages: KlingManifestFile[] = [];
  const referenceVideos: KlingManifestFile[] = [];
  const elements: KlingManifestElement[] = [];
  let totalVideoSeconds = 0;

  if (typeof parsed.sourceImagePath === 'string') {
    startImage = validateKlingImage(parsed.sourceImagePath, 1, 'start_frame', spec, '@image_1');
  }
  if (Array.isArray(parsed.middleImagePaths)) {
    for (let i = 0; i < parsed.middleImagePaths.length; i += 1) {
      middleImages.push(validateKlingImage(String(parsed.middleImagePaths[i]), i + 1, 'middle_frame', spec, `middle_${i + 1}`));
    }
  }
  if (typeof parsed.lastImagePath === 'string') {
    endImage = validateKlingImage(parsed.lastImagePath, 2, 'end_frame', spec, '@image_2');
  }
  if (Array.isArray(parsed.referenceImagePaths)) {
    for (let i = 0; i < parsed.referenceImagePaths.length; i += 1) {
      referenceImages.push(validateKlingImage(String(parsed.referenceImagePaths[i]), i + 1, 'reference_image', spec, `@Image${i + 1}`));
    }
  }
  if (Array.isArray(parsed.referenceVideoPaths)) {
    for (let i = 0; i < parsed.referenceVideoPaths.length; i += 1) {
      const vid = validateKlingVideo(String(parsed.referenceVideoPaths[i]), i + 1, 'reference_video', spec, probeFn, `@Video${i + 1}`);
      totalVideoSeconds += vid.durationSeconds!;
      referenceVideos.push(vid);
    }
  }
  if (Array.isArray(parsed.elements)) {
    const rawElements = parsed.elements as Array<{ frontalImagePath?: string; referenceImagePaths?: string[]; videoPath?: string; voiceId?: string; label?: string }>;
    for (let i = 0; i < rawElements.length; i += 1) {
      const raw = rawElements[i];
      const slot = i + 1;
      const elLabel = `@Element${slot}`;
      if (raw.videoPath) {
        const vid = validateKlingVideo(raw.videoPath, slot, 'element_video', spec, probeFn, elLabel);
        totalVideoSeconds += vid.durationSeconds!;
        elements.push({ slot, label: elLabel, kind: 'video', video: vid, ...(raw.voiceId ? { voiceId: raw.voiceId } : {}) });
      } else {
        const frontal = validateKlingImage(raw.frontalImagePath!, slot, 'element_frontal', spec, elLabel);
        const refs = (raw.referenceImagePaths ?? []).map((p, idx) => validateKlingImage(p, idx + 1, 'element_ref', spec, `${elLabel}.ref${idx + 1}`));
        elements.push({
          slot,
          label: elLabel,
          kind: 'image',
          frontalImage: frontal,
          ...(refs.length ? { referenceImages: refs } : {}),
          ...(raw.voiceId ? { voiceId: raw.voiceId } : {}),
        });
      }
    }
  }
  if (totalVideoSeconds > spec.maxCombinedVideoSeconds + 1e-6 && operation === 'reference') {
    throw new Error(`Combined Kling input videos total ${totalVideoSeconds.toFixed(2)} s; maximum is ${spec.maxCombinedVideoSeconds} s`);
  }

  const voiceIds = Array.isArray(parsed.voiceIds) ? (parsed.voiceIds as string[]).map(v => String(v)) : [];

  // Validate prompt tags against attached inputs.
  const textsToScan = multiPrompt ? multiPrompt.map(s => s.prompt) : (finalPrompt ? [finalPrompt] : []);
  for (const text of textsToScan) {
    for (const tag of scanKlingPromptTags(text)) {
      if (tag.kind === 'element' && tag.index > elements.length) {
        throw new Error(`Prompt references "${tag.raw}", but only ${elements.length} element(s) are attached`);
      }
      if (tag.kind === 'image' && tag.index > referenceImages.length) {
        throw new Error(`Prompt references "${tag.raw}", but only ${referenceImages.length} reference image(s) are attached`);
      }
      if (tag.kind === 'video' && tag.index > referenceVideos.length) {
        throw new Error(`Prompt references "${tag.raw}", but only ${referenceVideos.length} reference video(s) are attached`);
      }
      if (tag.kind === 'voice' && tag.index > voiceIds.length) {
        throw new Error(`Prompt references "${tag.raw}", but only ${voiceIds.length} voice_id(s) are attached`);
      }
    }
  }

  // Exact Kling billing formula:
  // - kling-4.0 image-only R2V uses BASE rate (NOT 2x R2V!).
  // - kling-4.0 video-input R2V uses Math.max(out + inVid, 2 * out) * r2vRate.
  // - HDR adds out * hdrRate (1080p/4k only).
  const tier = spec.priceKeys[resolution];
  if (!tier) throw new Error(`No Kling pricing tier for ${model} ${resolution}`);
  const hasVideoInput = referenceVideos.length > 0 || elements.some(e => e.kind === 'video');
  const components: KlingBillingComponent[] = [];
  if (operation === 'reference' && hasVideoInput) {
    if (!tier.r2v) throw new Error(`No Kling R2V pricing tier for ${model} ${resolution}`);
    const billedSeconds = Math.max(durationSeconds + totalVideoSeconds, 2 * durationSeconds);
    components.push({ key: tier.r2v, quantity: +billedSeconds.toFixed(6) });
  } else {
    components.push({ key: tier.base, quantity: durationSeconds });
  }
  if (hdr) {
    if (!tier.hdr) throw new Error(`No Kling HDR pricing tier for ${model} ${resolution}`);
    components.push({ key: tier.hdr, quantity: durationSeconds });
  }

  // Always serialize explicit resolution, duration, and aspect_ratio (where supported).
  const wireSkeleton: Record<string, unknown> = {
    duration: durationSeconds,
    resolution,
  };
  if (finalPrompt) wireSkeleton.prompt = finalPrompt;
  if (multiPrompt) wireSkeleton.multi_prompt = multiPrompt;
  if (aspectRatio) wireSkeleton.aspect_ratio = aspectRatio;
  if (hdr) wireSkeleton.hdr = true;
  if (voiceIds.length) wireSkeleton.voice_ids = voiceIds;
  if (parsed.keepAudio === true) wireSkeleton.keep_audio = true;

  const normalizedArgs: Record<string, unknown> = {
    ...parsed,
    model,
    resolution,
    durationSeconds,
    ...(aspectRatio ? { aspectRatio } : {}),
    ...(hdr ? { hdr: true } : {}),
    ...(finalPrompt ? { prompt: finalPrompt } : {}),
    ...(multiPrompt ? { multiPrompt } : {}),
  };

  return {
    tool,
    engine: 'kling',
    operation,
    model,
    endpointId,
    appId: spec.appId,
    resolution,
    aspectRatio,
    durationSeconds,
    hdr,
    ...(finalPrompt ? { finalPrompt, promptSha256: createHash('sha256').update(finalPrompt).digest('hex') } : {}),
    ...(multiPrompt ? { multiPrompt, multiPromptSha256: createHash('sha256').update(JSON.stringify(multiPrompt)).digest('hex') } : {}),
    accountFingerprint,
    manifest: {
      ...(startImage ? { startImage } : {}),
      middleImages,
      ...(endImage ? { endImage } : {}),
      referenceImages,
      referenceVideos,
      elements,
      voiceIds,
    },
    billingInputs: {
      outputSeconds: durationSeconds,
      measuredInputVideoSeconds: totalVideoSeconds,
      hasVideoInput,
      hdr,
      components,
    },
    normalizedArgs,
    wireSkeleton,
  };
}

export function klingApprovedDigests(prepared: PreparedKlingRequest): Map<string, string> {
  const map = new Map<string, string>();
  const add = (f?: KlingManifestFile) => { if (f) map.set(f.path, f.sha256); };
  add(prepared.manifest.startImage);
  prepared.manifest.middleImages.forEach(add);
  add(prepared.manifest.endImage);
  prepared.manifest.referenceImages.forEach(add);
  prepared.manifest.referenceVideos.forEach(add);
  for (const el of prepared.manifest.elements) {
    add(el.frontalImage);
    el.referenceImages?.forEach(add);
    add(el.video);
  }
  return map;
}

export async function buildKlingWireBody(
  prepared: PreparedKlingRequest,
  upload: (entry: FalUploadEntry) => Promise<string>,
): Promise<Record<string, unknown>> {
  if (prepared.operation === 'draft_upgrade') {
    return { draft_id: prepared.wireSkeleton.draft_id };
  }
  const body: Record<string, unknown> = { ...prepared.wireSkeleton };
  if (prepared.manifest.startImage) body.start_image_url = await upload(prepared.manifest.startImage);
  if (prepared.manifest.middleImages.length) {
    const urls: string[] = [];
    for (const img of prepared.manifest.middleImages) urls.push(await upload(img));
    body.middle_image_urls = urls;
  }
  if (prepared.manifest.endImage) body.end_image_url = await upload(prepared.manifest.endImage);
  if (prepared.manifest.referenceImages.length) {
    const urls: string[] = [];
    for (const img of prepared.manifest.referenceImages) urls.push(await upload(img));
    body.image_urls = urls;
  }
  if (prepared.manifest.referenceVideos.length) {
    const urls: string[] = [];
    for (const vid of prepared.manifest.referenceVideos) urls.push(await upload(vid));
    body.video_urls = urls;
  }
  if (prepared.manifest.elements.length) {
    const serialized: Array<Record<string, unknown>> = [];
    for (const el of prepared.manifest.elements) {
      if (el.kind === 'video') {
        serialized.push({
          video_url: await upload(el.video!),
          ...(el.voiceId ? { voice_id: el.voiceId } : {}),
        });
      } else {
        const item: Record<string, unknown> = {
          frontal_image_url: await upload(el.frontalImage!),
        };
        // Omit empty reference_image_urls rather than sending [].
        if (el.referenceImages?.length) {
          const refs: string[] = [];
          for (const r of el.referenceImages) refs.push(await upload(r));
          item.reference_image_urls = refs;
        }
        if (el.voiceId) item.voice_id = el.voiceId;
        serialized.push(item);
      }
    }
    body.elements = serialized;
  }
  return body;
}

export async function verifyKlingVideo(file: string, expected: { durationSeconds: number; requireAudio: boolean }): Promise<{ hasAudio: boolean }> {
  const head = readFileSync(file).subarray(0, 12);
  if (head.length < 12 || head.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Invalid Kling MP4: missing ftyp header');
  }
  const media = await inspectMedia(file, 'Kling', true);
  completeVideo(media, 'Kling');
  const duration = Number(media.format.duration);
  if (!Number.isFinite(duration) || Math.abs(duration - expected.durationSeconds) > 1.0) {
    throw new Error(`Invalid Kling duration: expected ~${expected.durationSeconds} s, got ${duration}`);
  }
  const hasAudio = media.streams.some(s => s.codec_type === 'audio');
  if (expected.requireAudio && !hasAudio) {
    throw new Error('Invalid Kling output: missing required audio stream for spoken clip');
  }
  return { hasAudio };
}

export async function pollKling(
  model: string,
  requestId: string,
  ctx: FalRequestOptions & { acceptedAt?: number; appId?: string } = {},
): Promise<VendorPoll> {
  const spec = klingModelSpec(model);
  return pollFalVideoJob(ctx.appId ?? spec.appId, requestId, { ...ctx, model });
}

export async function generateKlingVideo(
  tool: string,
  rawArgs: Record<string, unknown>,
  ctx: PrepareKlingContext & {
    upload?: (entry: FalUploadEntry) => Promise<string>;
    falOpts?: FalRequestOptions;
    pollIntervalMs?: number;
    requireAudio?: boolean;
  } = {},
): Promise<VendorResult> {
  const apiKey = ctx.falOpts?.apiKey ?? config.falApiKey;
  if (!apiKey) return { success: false, error: 'FAL_KEY is not set', terminal: true };

  const store = videoEvents.getStore();
  const approval = store?.approvedExecution;
  let prepared: PreparedKlingRequest;
  let approvedDigests: ReadonlyMap<string, string> | undefined;

  if (approval?.requireApproved) {
    if (!approval.bundle?.prepared) {
      return { success: false, error: 'approval_bundle_required: managed Kling execution requires a signed prepared bundle', terminal: true };
    }
    const currentFp = falAccountFingerprint(ctx.falOpts);
    if (approval.bundle.accountFingerprint && approval.bundle.accountFingerprint !== currentFp) {
      return { success: false, error: 'account_scope_changed: FAL_KEY or queue endpoint changed after plan approval', terminal: true };
    }
    prepared = approval.bundle.prepared as PreparedKlingRequest;
    approvedDigests = approval.bundle.approvedDigests;
    // Recheck draft receipt expiry immediately before submission!
    if (prepared.operation === 'draft_upgrade') {
      try {
        assertVerifiedKlingDraftReceipt(prepared.draftReceipt, String(prepared.wireSkeleton.draft_id), currentFp, (ctx.now ?? Date.now)());
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : String(error), terminal: true };
      }
    }
  } else {
    try { prepared = prepareKlingRequest(tool, rawArgs, ctx); }
    catch (error) { return { success: false, error: error instanceof Error ? error.message : String(error), terminal: true }; }
  }

  const doUpload = ctx.upload ?? ((entry: FalUploadEntry) => uploadFalFile(entry, { ...(ctx.falOpts ?? {}), approvedDigests }));
  let wireBody: Record<string, unknown>;
  try {
    wireBody = await buildKlingWireBody(prepared, async entry => {
      if (approvedDigests) {
        const actualSha = createHash('sha256').update(readFileSync(entry.path)).digest('hex');
        if (actualSha !== entry.sha256 || approvedDigests.get(entry.path) !== actualSha) {
          throw new Error(`input_changed_after_approval: ${basename(entry.path)} changed after plan approval`);
        }
      }
      return doUpload(entry);
    });
  } catch (error) {
    return { success: false, error: 'Kling upload failed: ' + (error instanceof Error ? error.message : String(error)), terminal: true };
  }

  const requireAudio = ctx.requireAudio ?? (
    prepared.operation === 'reference' && (
      prepared.manifest.voiceIds.length > 0 || prepared.manifest.elements.some(e => Boolean(e.voiceId))
    )
  );
  let verifiedAudio = false;
  const result = await runFalVideoJob({
    vendor: 'Kling',
    endpointId: prepared.endpointId,
    model: prepared.model,
    wireBody,
    outputPath: String(prepared.normalizedArgs.outputPath ?? process.cwd()),
    filename: String(prepared.normalizedArgs.filename ?? `kling-${Date.now()}.mp4`),
    pollIntervalMs: ctx.pollIntervalMs,
    opts: ctx.falOpts,
    verify: async file => {
      const checked = await verifyKlingVideo(file, { durationSeconds: prepared.durationSeconds, requireAudio });
      verifiedAudio = checked.hasAudio;
    },
  });

  if (result.success) {
    return {
      ...result,
      meta: {
        ...result.meta,
        operation: prepared.operation,
        resolution: prepared.resolution,
        hdr: prepared.hdr,
        hasAudio: verifiedAudio,
        ...(prepared.promptSha256 ? { promptSha256: prepared.promptSha256 } : {}),
        ...(prepared.multiPromptSha256 ? { multiPromptSha256: prepared.multiPromptSha256 } : {}),
        durationSeconds: prepared.durationSeconds,
        measuredInputVideoSeconds: prepared.billingInputs.measuredInputVideoSeconds,
        billingComponents: prepared.billingInputs.components,
      },
    };
  }
  return result;
}

/* ── Durable Kling Voice Registration (`kling_voice_register`) ──────────────── */

export interface KlingVoiceCacheEntry {
  key: string;
  audioSha256: string;
  credentialScope: string;
  audioPath: string;
  characterId?: string;
  attemptId: string;
  phase: 'claimed' | 'submitting' | 'pending' | 'completed' | 'failed';
  providerId?: string;
  appId?: string;
  acceptedAt?: number;
  voiceId?: string;
  ledgerKey?: string;
  ledgerRecorded?: boolean;
  spentUsd?: number;
  evidence?: string;
  error?: string;
  updatedAt: string;
}

interface KlingVoiceStoreFile {
  version: 1;
  entries: Record<string, KlingVoiceCacheEntry>;
}

export function validateKlingVoiceStoreDir(storeDir: string): { kind: 'episode' | 'channel_assets'; root: string } {
  if (!existsSync(storeDir) || !statSync(storeDir).isDirectory()) {
    throw new Error(`kling_voice_store_invalid: storeDir does not exist or is not a directory: ${storeDir}`);
  }
  const root = canonicalPath(storeDir);
  const isEpisode = existsSync(path.join(root, 'storyboard', 'scenes.js'))
    || existsSync(path.join(root, '.work', 'model-settings.json'));
  if (isEpisode) return { kind: 'episode', root };
  // Canonical channel assets directory: .../data/<channel>/assets
  const parts = root.split(path.sep);
  if (parts.length >= 3 && parts[parts.length - 1] === 'assets' && parts[parts.length - 3] === 'data' && parts[parts.length - 2]) {
    return { kind: 'channel_assets', root };
  }
  throw new Error('kling_voice_store_invalid: storeDir must be an episode root (containing storyboard/scenes.js or .work/model-settings.json) or a channel assets directory (data/<channel>/assets)');
}

function voiceStorePaths(root: string) {
  const workDir = path.join(root, '.work');
  return {
    workDir,
    file: path.join(workDir, 'kling-voices.json'),
    lock: path.join(workDir, 'kling-voices.lock'),
    episodeLedger: path.join(workDir, 'events.jsonl'),
    assetLedger: path.join(workDir, 'video-requests.jsonl'),
  };
}

function readVoiceStoreUnlocked(file: string): KlingVoiceStoreFile {
  if (!existsSync(file)) return { version: 1, entries: {} };
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as KlingVoiceStoreFile;
  if (!parsed || parsed.version !== 1 || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error(`Corrupt Kling voice cache: ${file}`);
  }
  return parsed;
}

function flushVoiceLedgerEntry(
  storeKind: 'episode' | 'channel_assets',
  root: string,
  entry: KlingVoiceCacheEntry,
): boolean {
  if (entry.ledgerRecorded) return true;
  const ledgerKey = entry.ledgerKey ?? createHash('sha256')
    .update(`${entry.audioSha256}:${entry.credentialScope}:${entry.providerId ?? 'attempt:' + entry.attemptId}`)
    .digest('hex');
  entry.ledgerKey = ledgerKey;
  const paths = voiceStorePaths(root);
  const target = storeKind === 'episode' ? paths.episodeLedger : paths.assetLedger;
  const record = {
    ts: new Date().toISOString(),
    tool: 'kling_voice_register',
    ok: entry.phase === 'completed',
    ms: 0,
    key: KLING_VOICE_CREATE_PRICE_KEY,
    quantity: entry.spentUsd !== undefined ? +(entry.spentUsd / KLING_VOICE_CREATE_USD).toFixed(6) : 1,
    spentUsd: entry.spentUsd ?? KLING_VOICE_CREATE_USD,
    providerId: entry.providerId,
    ledgerKey,
    ...(entry.characterId ? { characterId: entry.characterId } : {}),
    ...(entry.evidence ? { note: entry.evidence } : {}),
  };
  appendJsonlIdempotent(target, record);
  entry.ledgerRecorded = true;
  return true;
}

function defaultInspectAudioSignal(file: string): { status: string; duration?: number } {
  const audioSignal = createRequire(import.meta.url)('../../skills/_shared/audio-signal.js');
  return audioSignal.inspect(file);
}

function verifyCharacterVoicePin(root: string, kind: 'episode' | 'channel_assets', characterId: string, actualSha: string): void {
  const assetsRoot = kind === 'channel_assets' ? root : path.resolve(root, '..', '..', 'assets');
  const candidateMetaPaths = [
    path.join(assetsRoot, 'characters', characterId, 'character.json'),
    path.join(assetsRoot, 'characters', `${characterId}.json`),
    path.join(root, 'storyboard', 'characters.json'),
  ];
  for (const metaPath of candidateMetaPaths) {
    if (!existsSync(metaPath)) continue;
    try {
      const data = JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
      const charObj = (data[characterId] && typeof data[characterId] === 'object' ? data[characterId] : data) as Record<string, unknown>;
      const pinnedSha = typeof charObj.voiceSampleSha256 === 'string' ? charObj.voiceSampleSha256
        : typeof charObj.voiceSha256 === 'string' ? charObj.voiceSha256 : undefined;
      if (pinnedSha && pinnedSha !== actualSha) {
        throw new Error(`kling_voice_character_mismatch: audioPath bytes do not match pinned voice reference for character "${characterId}"`);
      }
      const pinnedPath = typeof charObj.voiceSamplePath === 'string' ? charObj.voiceSamplePath
        : typeof charObj.voicePath === 'string' ? charObj.voicePath : undefined;
      if (pinnedPath && existsSync(pinnedPath)) {
        const expectedSha = sha256File(realpathSync(pinnedPath)).sha256;
        if (expectedSha !== actualSha) {
          throw new Error(`kling_voice_character_mismatch: audioPath bytes do not match pinned voice file for character "${characterId}"`);
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('kling_voice_character_mismatch')) throw error;
    }
  }
}

export interface RegisterKlingVoiceResult {
  cached: boolean;
  reconciled?: boolean;
  voiceId?: string;
  providerId?: string;
  audioSha256: string;
  credentialScope: string;
  spentUsd: number;
  storeFile: string;
}

export async function registerKlingVoice(
  rawArgs: Record<string, unknown>,
  ctx: {
    falOpts?: FalRequestOptions;
    upload?: (entry: FalUploadEntry) => Promise<string>;
    probeMedia?: (file: string) => MediaFacts;
    inspectAudio?: (file: string) => { status: string; duration?: number };
    pollIntervalMs?: number;
    maxPolls?: number;
  } = {},
): Promise<RegisterKlingVoiceResult> {
  const args = klingVoiceRegisterSchema.parse(rawArgs);
  const apiKey = ctx.falOpts?.apiKey ?? config.falApiKey;
  if (!apiKey) throw new Error('FAL_KEY is not set');

  const store = validateKlingVoiceStoreDir(args.storeDir);
  if (args.action === 'register' && !args.characterId && args.standaloneVoice !== true) {
    throw new Error('kling_voice_context_required: provide characterId for a cast member or set standaloneVoice: true');
  }
  const realAudio = realpathSync(args.audioPath);
  const mimeType = mediaType(realAudio, VOICE_MEDIA_EXT);
  const { sha256: audioSha256, bytes } = sha256File(realAudio);
  if (bytes > FAL_MAX_SINGLE_PUT_BYTES) {
    throw new Error(`fal_upload_size_exceeded: ${basename(realAudio)} exceeds ${FAL_MAX_SINGLE_PUT_BYTES} byte upload limit`);
  }
  if (args.characterId) {
    verifyCharacterVoicePin(store.root, store.kind, args.characterId, audioSha256);
  }
  const probeFn = ctx.probeMedia ?? probeMediaSync;
  const media = probeFn(realAudio);
  const duration = probeDuration(media, realAudio);
  if (duration < 5.0 - 0.01 || duration > 30.0 + 0.01) {
    throw new Error(`Kling voice sample ${basename(realAudio)} runs ${duration.toFixed(2)} s; required range is 5–30 s`);
  }
  const signal = (ctx.inspectAudio ?? defaultInspectAudioSignal)(realAudio);
  if (signal.status !== 'signal') {
    throw new Error(`Kling voice sample ${basename(realAudio)} is silent or missing audio (status: ${signal.status})`);
  }

  const credentialScope = falAccountFingerprint(ctx.falOpts);
  const cacheKey = `${audioSha256}:${credentialScope}`;
  const paths = voiceStorePaths(store.root);
  const now = ctx.falOpts?.now ?? Date.now;

  // Explicit reconciliation for ambiguous `submitting` entries.
  if (args.action === 'reconcile') {
    if (!args.evidence || args.spentUsd === undefined || args.executorStopped !== true) {
      throw new Error('kling_voice_reconcile_invalid: reconcile requires evidence, spentUsd, and executorStopped: true');
    }
    const spentUsd = args.spentUsd;
    const evidence = args.evidence;
    return withFileLock(paths.lock, 'kling_voice_store_busy', () => {
      const db = readVoiceStoreUnlocked(paths.file);
      const entry = db.entries[cacheKey];
      if (!entry || (entry.phase !== 'submitting' && entry.phase !== 'pending')) {
        throw new Error(`kling_voice_reconcile_not_needed: no ambiguous or pending registration found for ${basename(realAudio)}`);
      }
      entry.phase = 'failed';
      entry.spentUsd = spentUsd;
      entry.evidence = evidence;
      entry.updatedAt = new Date(now()).toISOString();
      if (spentUsd > 0) flushVoiceLedgerEntry(store.kind, store.root, entry);
      atomicJson(paths.file, db);
      return {
        cached: false,
        reconciled: true,
        providerId: entry.providerId,
        audioSha256,
        credentialScope,
        spentUsd,
        storeFile: paths.file,
      };
    });
  }

  // Phase 1: check cache / claim or recover under exclusive lock.
  type ActionPlan =
    | { mode: 'hit'; voiceId: string; providerId?: string }
    | { mode: 'poll'; providerId: string; appId: string; acceptedAt?: number; attemptId: string }
    | { mode: 'submit'; attemptId: string };

  const plan: ActionPlan = withFileLock(paths.lock, 'kling_voice_store_busy', () => {
    const db = readVoiceStoreUnlocked(paths.file);
    const existing = db.entries[cacheKey];
    if (existing) {
      if (existing.phase === 'completed' && existing.voiceId) {
        if (!existing.ledgerRecorded) {
          flushVoiceLedgerEntry(store.kind, store.root, existing);
          atomicJson(paths.file, db);
        }
        return { mode: 'hit', voiceId: existing.voiceId, providerId: existing.providerId };
      }
      if (existing.phase === 'submitting') {
        throw new Error('kling_voice_registration_ambiguous: previous submission outcome is unknown; verify at fal and run action:reconcile before retrying');
      }
      if (existing.phase === 'pending' && existing.providerId) {
        return {
          mode: 'poll',
          providerId: existing.providerId,
          appId: existing.appId ?? KLING_VOICE_CREATE_APP_ID,
          acceptedAt: existing.acceptedAt,
          attemptId: existing.attemptId,
        };
      }
      // `claimed` (pre-POST crash) or `failed`: safe to claim a fresh attempt.
    }
    const attemptId = randomUUID();
    db.entries[cacheKey] = {
      key: cacheKey,
      audioSha256,
      credentialScope,
      audioPath: realAudio,
      ...(args.characterId ? { characterId: args.characterId } : {}),
      attemptId,
      phase: 'claimed',
      ledgerRecorded: false,
      updatedAt: new Date(now()).toISOString(),
    };
    atomicJson(paths.file, db);
    return { mode: 'submit', attemptId };
  });

  if (plan.mode === 'hit') {
    return {
      cached: true,
      voiceId: plan.voiceId,
      providerId: plan.providerId,
      audioSha256,
      credentialScope,
      spentUsd: 0,
      storeFile: paths.file,
    };
  }

  let providerId: string;
  let appId = KLING_VOICE_CREATE_APP_ID;
  let acceptedAt: number | undefined;

  if (plan.mode === 'submit') {
    const entry: FalUploadEntry = { path: realAudio, sha256: audioSha256, mimeType, bytes };
    let voiceUrl: string;
    try {
      const doUpload = ctx.upload ?? ((e: FalUploadEntry) => uploadFalFile(e, ctx.falOpts));
      voiceUrl = await doUpload(entry);
    } catch (error) {
      // Pre-POST upload failure: mark failed so next call can retry cleanly at $0 spend.
      withFileLock(paths.lock, 'kling_voice_store_busy', () => {
        const db = readVoiceStoreUnlocked(paths.file);
        if (db.entries[cacheKey]?.attemptId === plan.attemptId && db.entries[cacheKey].phase === 'claimed') {
          db.entries[cacheKey].phase = 'failed';
          db.entries[cacheKey].error = error instanceof Error ? error.message : String(error);
          db.entries[cacheKey].updatedAt = new Date(now()).toISOString();
          atomicJson(paths.file, db);
        }
      });
      throw error;
    }

    // Mark `submitting` durably BEFORE sending paid POST.
    withFileLock(paths.lock, 'kling_voice_store_busy', () => {
      const db = readVoiceStoreUnlocked(paths.file);
      const cur = db.entries[cacheKey];
      if (!cur || cur.attemptId !== plan.attemptId || cur.phase !== 'claimed') {
        throw new Error('kling_voice_registration_race: cache entry changed before submission');
      }
      cur.phase = 'submitting';
      cur.updatedAt = new Date(now()).toISOString();
      atomicJson(paths.file, db);
    });

    try {
      const submitted = await submitFalQueue(KLING_VOICE_CREATE_ENDPOINT, { voice_url: voiceUrl }, ctx.falOpts);
      providerId = submitted.requestId;
      appId = submitted.appId;
      acceptedAt = now();
      withFileLock(paths.lock, 'kling_voice_store_busy', () => {
        const db = readVoiceStoreUnlocked(paths.file);
        const cur = db.entries[cacheKey];
        if (cur && cur.attemptId === plan.attemptId) {
          cur.phase = 'pending';
          cur.providerId = providerId;
          cur.appId = appId;
          cur.acceptedAt = acceptedAt;
          cur.updatedAt = new Date(now()).toISOString();
          atomicJson(paths.file, db);
        }
      });
    } catch (error) {
      const terminal = error instanceof VendorHttpError && error.terminal;
      if (terminal) {
        withFileLock(paths.lock, 'kling_voice_store_busy', () => {
          const db = readVoiceStoreUnlocked(paths.file);
          const cur = db.entries[cacheKey];
          if (cur && cur.attemptId === plan.attemptId && cur.phase === 'submitting') {
            cur.phase = 'failed';
            cur.error = error.message;
            cur.updatedAt = new Date(now()).toISOString();
            atomicJson(paths.file, db);
          }
        });
      }
      // Non-terminal POST errors leave phase === 'submitting' (fail closed, require reconcile).
      throw error;
    }
  } else {
    providerId = plan.providerId;
    appId = plan.appId;
    acceptedAt = plan.acceptedAt;
  }

  // Phase 2: poll using canonical 2-segment app path until completed or terminal failure.
  const intervalMs = ctx.pollIntervalMs ?? 3_000;
  const maxPolls = ctx.maxPolls ?? 60;
  for (let i = 0; i < maxPolls; i += 1) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, intervalMs));
    const polled = await pollFalJsonJob<Record<string, unknown>>(appId, providerId, { ...(ctx.falOpts ?? {}), acceptedAt });
    if (polled.state === 'running') continue;
    if (polled.state === 'failed') {
      withFileLock(paths.lock, 'kling_voice_store_busy', () => {
        const db = readVoiceStoreUnlocked(paths.file);
        const cur = db.entries[cacheKey];
        if (cur && cur.phase === 'pending' && cur.providerId === providerId) {
          cur.phase = 'failed';
          cur.error = polled.error;
          cur.updatedAt = new Date(now()).toISOString();
          atomicJson(paths.file, db);
        }
      });
      throw new Error(`Kling voice registration failed: ${polled.error}`);
    }
    // Preserve voice_id strictly as string (may exceed Number.MAX_SAFE_INTEGER!).
    const rawVoiceId = polled.data.voice_id;
    const voiceId = typeof rawVoiceId === 'string' && rawVoiceId.trim()
      ? rawVoiceId.trim()
      : (typeof rawVoiceId === 'bigint' ? rawVoiceId.toString() : '');
    if (!voiceId) {
      throw new Error('Kling create-voice completed without a valid string voice_id');
    }
    let spentUsd = KLING_VOICE_CREATE_USD;
    withFileLock(paths.lock, 'kling_voice_store_busy', () => {
      const db = readVoiceStoreUnlocked(paths.file);
      const cur = db.entries[cacheKey];
      if (cur && cur.phase === 'completed' && cur.voiceId) {
        // Concurrent poller already finalized this entry; flush ledger idempotently and return.
        if (!cur.ledgerRecorded) {
          flushVoiceLedgerEntry(store.kind, store.root, cur);
          atomicJson(paths.file, db);
        }
        spentUsd = 0;
        return;
      }
      if (cur && cur.phase === 'pending') {
        cur.phase = 'completed';
        cur.voiceId = voiceId;
        cur.spentUsd = KLING_VOICE_CREATE_USD;
        cur.updatedAt = new Date(now()).toISOString();
        // Save completed voiceId first (crash-safe even if ledger flush fails), then flush idempotently.
        atomicJson(paths.file, db);
        flushVoiceLedgerEntry(store.kind, store.root, cur);
        atomicJson(paths.file, db);
      }
    });
    return {
      cached: false,
      voiceId,
      providerId,
      audioSha256,
      credentialScope,
      spentUsd,
      storeFile: paths.file,
    };
  }
  throw new Error(`Kling voice registration ${providerId} is still running; retry kling_voice_register to resume polling`);
}

/**
 * Look up a registered Kling voice_id across episode and channel asset caches.
 * Fails closed with `kling_voice_cache_conflict` if both caches hold differing voiceIds for the same sample + credentialScope.
 */
export function lookupRegisteredKlingVoice(
  audioSha256: string,
  dirs: { episodeDir?: string; channelAssetsDir?: string },
  opts: Pick<FalRequestOptions, 'queueBaseUrl' | 'apiKey'> = {},
): { voiceId: string; source: 'episode' | 'channel_assets'; credentialScope: string } | null {
  const credentialScope = falAccountFingerprint(opts);
  const cacheKey = `${audioSha256}:${credentialScope}`;
  const readOne = (dir?: string): string | null => {
    if (!dir) return null;
    const file = voiceStorePaths(dir).file;
    if (!existsSync(file)) return null;
    const db = readVoiceStoreUnlocked(file);
    const entry = db.entries[cacheKey];
    return entry?.phase === 'completed' && entry.voiceId ? entry.voiceId : null;
  };
  const epVoice = readOne(dirs.episodeDir);
  const chVoice = readOne(dirs.channelAssetsDir);
  if (epVoice && chVoice && epVoice !== chVoice) {
    throw new Error(`kling_voice_cache_conflict: episode cache (${epVoice}) and channel asset cache (${chVoice}) disagree for voice sample ${audioSha256.slice(0, 12)}`);
  }
  if (epVoice) return { voiceId: epVoice, source: 'episode', credentialScope };
  if (chVoice) return { voiceId: chVoice, source: 'channel_assets', credentialScope };
  return null;
}
