/**
 * Meta Model API — Muse Video 2 (`muse-video-2.0`).
 * Direct HTTP JSON adapter (`POST /v1/videos`, `GET /v1/videos/{id}`, `GET /v1/videos/{id}/content`,
 * `POST /v1/files` with mandatory 24 h retention expiry). All capabilities, bounds and defaults
 * derive from `MUSE_CONSTRAINTS[model]` and the selected operation.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { z } from 'zod';
import { config } from './config.js';
import { verifyImageFile } from './image-media.js';
import { bareFilenameSchema } from './media-utils.js';
import { completeVideo, inspectMedia, isExactFps, streamRotationDegrees, type MediaFacts } from './video-probe.js';
import { mediaType, runVendorJob, VendorHttpError, vendorJson, type VendorPoll, type VendorResult } from './vendor-video.js';
import { videoEvents } from './video-events.js';

export type MuseOperation = 'text' | 'image' | 'reference' | 'audio' | 'extend';
export const MUSE_RATIOS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9'] as const;
export type MuseRatio = (typeof MUSE_RATIOS)[number];
export const MUSE_DEFAULT_MODEL = 'muse-video-2.0';
export const MUSE_FILE_EXPIRY_SECONDS = 86_400;
export const MUSE_FRESH_404_GRACE_MS = 60_000;

export interface MuseModelSpec {
  resolutions: readonly string[];
  defaultResolution: string;
  sizesByResolution: Readonly<Record<string, Readonly<Record<MuseRatio, string>>>>;
  operations: readonly MuseOperation[];
  ratios: readonly MuseRatio[];
  defaultRatio: MuseRatio;
  durationRange: readonly [number, number];
  defaultDurationSeconds: number;
  fps: number;
  maxPromptChars: number;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxReferenceAudios: number;
  maxInputVideoSeconds: number;
  minInputVideoSeconds: number;
  maxPreviousVideoSecondsExclusive: number;
  maxImageBytes: number;
  maxAudioTotalBytes: number;
  maxVideoFileBytes: number;
  maxVideoTotalBytes: number;
  nativeAudio: boolean;
  audioToggle: boolean;
  voiceReference: boolean;
  soundtrackCopy: boolean;
  extend: boolean;
  firstFramePinned: boolean;
  nativeAllDeliveries: boolean;
  priceKeys: { output: string; inputVideo: string };
}

export const MUSE_CONSTRAINTS: Readonly<Record<string, MuseModelSpec>> = Object.freeze({
  'muse-video-2.0': {
    resolutions: ['720p'],
    defaultResolution: '720p',
    sizesByResolution: {
      '720p': {
        '16:9': '1280x720', '9:16': '720x1280', '4:3': '960x720',
        '3:4': '720x960', '1:1': '720x720', '21:9': '1680x720',
      },
    },
    operations: ['text', 'image', 'reference', 'audio', 'extend'],
    ratios: MUSE_RATIOS,
    defaultRatio: '16:9',
    durationRange: [4, 30],
    defaultDurationSeconds: 10,
    fps: 24,
    maxPromptChars: 32_000,
    maxReferenceImages: 20,
    maxReferenceVideos: 5,
    maxReferenceAudios: 5,
    maxInputVideoSeconds: 30,
    minInputVideoSeconds: 4,
    maxPreviousVideoSecondsExclusive: 65,
    maxImageBytes: 50_000_000,
    maxAudioTotalBytes: 128 * 1024 * 1024,
    maxVideoFileBytes: 192 * 1024 * 1024,
    maxVideoTotalBytes: 640 * 1024 * 1024,
    nativeAudio: true,
    audioToggle: false,
    voiceReference: true,
    soundtrackCopy: true,
    extend: true,
    firstFramePinned: false,
    nativeAllDeliveries: true,
    priceKeys: {
      output: 'muse.video-2.0.720p',
      inputVideo: 'muse.video-2.0.720p.input',
    },
  },
});

export const MUSE_MODELS = Object.keys(MUSE_CONSTRAINTS);
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp'] as const;
const AUDIO_EXT = ['.wav', '.mp3', '.ogg', '.flac', '.m4a'] as const;
const VIDEO_EXT = ['.mp4', '.mov'] as const;

export function museModelSpec(model: string = MUSE_DEFAULT_MODEL, catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS): MuseModelSpec {
  const spec = Object.hasOwn(catalog, model) ? catalog[model] : undefined;
  if (!spec) throw new Error('Unknown Meta Muse model: ' + model);
  return spec;
}

/** Discrete integer seconds accepted by a Muse model (never a [min, max] endpoint pair). */
export function museSeconds(model: string = MUSE_DEFAULT_MODEL, catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS): number[] {
  const [min, max] = museModelSpec(model, catalog).durationRange;
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

/** Model- and operation-specific pinned voice limit. */
export function museVoiceLimit(model: string, operation: MuseOperation, catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS): number {
  const spec = museModelSpec(model, catalog);
  return (operation === 'reference' || operation === 'extend') && spec.voiceReference && spec.operations.includes(operation)
    ? spec.maxReferenceAudios : 0;
}

/** Model- and operation-specific picture input contract. */
export function musePictureInputs(model: string, operation: MuseOperation, catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS) {
  const spec = museModelSpec(model, catalog);
  if (operation === 'text' || !spec.operations.includes(operation)) return { start: 'none' as const, slots: 0 };
  if (operation === 'image') return { start: 'guide' as const, slots: 1 };
  return { start: 'guide' as const, slots: spec.maxReferenceImages };
}

export function musePriceKeys(model: string = MUSE_DEFAULT_MODEL, catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS) {
  return museModelSpec(model, catalog).priceKeys;
}

export function museToolOperation(tool: string): MuseOperation {
  if (tool === 'muse_text2video') return 'text';
  if (tool === 'muse_img2video') return 'image';
  if (tool === 'muse_reference') return 'reference';
  if (tool === 'muse_audio2video') return 'audio';
  if (tool === 'muse_extend') return 'extend';
  throw new Error('Unsupported Muse tool: ' + tool);
}

export function museProjectFingerprint(): string {
  const raw = `${config.metaModelBaseUrl}|${createHash('sha256').update(config.metaModelApiKey || 'unconfigured').digest('hex').slice(0, 16)}`;
  return createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

function catalogBounds(catalog: Readonly<Record<string, MuseModelSpec>>) {
  const specs = Object.values(catalog);
  return {
    minDuration: Math.min(...specs.map(s => s.durationRange[0])),
    maxDuration: Math.max(...specs.map(s => s.durationRange[1])),
    maxPrompt: Math.max(...specs.map(s => s.maxPromptChars)),
    maxImages: Math.max(...specs.map(s => s.maxReferenceImages)),
    maxVideos: Math.max(...specs.map(s => s.maxReferenceVideos)),
    maxAudios: Math.max(...specs.map(s => s.maxReferenceAudios)),
  };
}

function checkModelConstraints(
  operation: MuseOperation,
  v: {
    model?: string; resolution?: string; ratio?: MuseRatio; durationSeconds?: number;
    generateAudio?: boolean; prompt?: string;
    referenceImagePaths?: string[]; referenceVideoPaths?: string[]; referenceAudioPaths?: string[];
  },
  ctx: z.RefinementCtx,
  catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS,
) {
  const model = v.model ?? MUSE_DEFAULT_MODEL;
  if (!Object.hasOwn(catalog, model)) {
    ctx.addIssue({ code: 'custom', path: ['model'], message: 'Unknown Meta Muse model: ' + model });
    return;
  }
  const spec = catalog[model];
  if (!spec.operations.includes(operation)) {
    ctx.addIssue({ code: 'custom', path: ['model'], message: `${model} does not support operation ${operation}` });
  }
  if (operation === 'audio' && !spec.soundtrackCopy) {
    ctx.addIssue({ code: 'custom', path: ['model'], message: `${model} does not support soundtrack copying` });
  }
  if (operation === 'extend' && !spec.extend) {
    ctx.addIssue({ code: 'custom', path: ['model'], message: `${model} does not support video continuation` });
  }
  const resolution = v.resolution ?? spec.defaultResolution;
  if (!spec.resolutions.includes(resolution)) {
    ctx.addIssue({ code: 'custom', path: ['resolution'], message: `${model} supports resolutions ${spec.resolutions.join(', ')}` });
  }
  const ratio = v.ratio ?? spec.defaultRatio;
  if (!spec.ratios.includes(ratio)) {
    ctx.addIssue({ code: 'custom', path: ['ratio'], message: `${model} supports ratios ${spec.ratios.join(', ')}` });
  }
  if (v.durationSeconds !== undefined && (v.durationSeconds < spec.durationRange[0] || v.durationSeconds > spec.durationRange[1])) {
    ctx.addIssue({ code: 'custom', path: ['durationSeconds'], message: `${model} duration must be ${spec.durationRange[0]}–${spec.durationRange[1]} seconds` });
  }
  if (v.generateAudio === false && !spec.audioToggle) {
    ctx.addIssue({ code: 'custom', path: ['generateAudio'], message: `${model} always generates native audio; describe silence in the prompt` });
  }
  if (v.prompt && v.prompt.length > spec.maxPromptChars) {
    ctx.addIssue({ code: 'custom', path: ['prompt'], message: `${model} prompt limit is ${spec.maxPromptChars} characters` });
  }
  if (v.referenceImagePaths && v.referenceImagePaths.length > spec.maxReferenceImages) {
    ctx.addIssue({ code: 'custom', path: ['referenceImagePaths'], message: `${model} accepts at most ${spec.maxReferenceImages} reference images` });
  }
  if (v.referenceVideoPaths && v.referenceVideoPaths.length > spec.maxReferenceVideos) {
    ctx.addIssue({ code: 'custom', path: ['referenceVideoPaths'], message: `${model} accepts at most ${spec.maxReferenceVideos} reference videos` });
  }
  if (v.referenceAudioPaths && v.referenceAudioPaths.length > spec.maxReferenceAudios) {
    ctx.addIssue({ code: 'custom', path: ['referenceAudioPaths'], message: `${model} accepts at most ${spec.maxReferenceAudios} reference audios` });
  }
  if ((operation === 'reference' || operation === 'extend') && (v.referenceAudioPaths?.length ?? 0) > 0 && !spec.voiceReference) {
    ctx.addIssue({ code: 'custom', path: ['referenceAudioPaths'], message: `${model} does not accept voice references` });
  }
}

export function buildMuseSchemas(catalog: Readonly<Record<string, MuseModelSpec>> = MUSE_CONSTRAINTS) {
  const bounds = catalogBounds(catalog);
  const shared = {
    model: z.string().min(1).default(MUSE_DEFAULT_MODEL).describe('Meta Muse video model ID.'),
    prompt: z.string().trim().min(1).max(bounds.maxPrompt).describe('English scene, action, camera and sound; quoted dialogue in the video language. Tags: @Image1, @Video1, @Audio1 (no space, case-sensitive).'),
    resolution: z.string().min(1).optional().describe('Output resolution; defaults to the selected model default (720p on muse-video-2.0).'),
    ratio: z.enum(MUSE_RATIOS).optional().describe('Output aspect ratio; defaults to the selected model default (16:9).'),
    generateAudio: z.boolean().optional().describe('Native audio is always generated on muse-video-2.0; omit or pass true.'),
    safetyIdentifier: z.string().trim().min(1).max(64).optional().describe('Optional privacy-preserving end-user identifier hash (1–64 chars).'),
    outputPath: z.string().optional().describe('Output directory.'),
    filename: bareFilenameSchema('video').refine(name => /\.mp4$/i.test(name), 'Use an MP4 filename').optional().describe('MP4 filename.'),
  };
  const durationField = z.number().int().min(bounds.minDuration).max(bounds.maxDuration).optional()
    .describe(`Whole seconds (${bounds.minDuration}–${bounds.maxDuration}); defaults to the selected model default.`);

  const text = z.object({ ...shared, durationSeconds: durationField }).strict()
    .superRefine((v, ctx) => checkModelConstraints('text', v, ctx, catalog));
  const image = z.object({ ...shared, durationSeconds: durationField,
    sourceImagePath: z.string().min(1).describe('Opening guide image (PNG/JPEG/WebP), sent as @Image1; prompt-guided, not pixel-locked.'),
  }).strict().superRefine((v, ctx) => checkModelConstraints('image', v, ctx, catalog));
  const reference = z.object({ ...shared, durationSeconds: durationField,
    referenceImagePaths: z.array(z.string().min(1)).min(1).max(bounds.maxImages).describe('Ordered reference images (@Image1..@ImageN), opening composition last when guided.'),
    referenceAudioPaths: z.array(z.string().min(1)).max(bounds.maxAudios).default([]).describe('Voice/audio references (@Audio1..@AudioN); 10–12 s clean solo speech works best.'),
    referenceVideoPaths: z.array(z.string().min(1)).max(bounds.maxVideos).default([]).describe('Reference videos (@Video1..@VideoN): MP4/MOV, exact 24 fps, zero rotation, 720p, 4–30 s each, 30 s total.'),
  }).strict().superRefine((v, ctx) => checkModelConstraints('reference', v, ctx, catalog));
  const audio = z.object({ ...shared,
    durationSeconds: z.number().int().min(bounds.minDuration).max(bounds.maxDuration).optional()
      .describe('Optional whole seconds; when omitted, derived from audioPath length clamped up to the model minimum.'),
    audioPath: z.string().min(1).describe('Finished soundtrack (WAV recommended, up to 30 s), copied as @Audio1. Standalone/non-episode only.'),
    referenceImagePaths: z.array(z.string().min(1)).max(bounds.maxImages).default([]).describe('Ordered reference images (@Image1..@ImageN), opening composition last when guided.'),
    standaloneAudioAuthorized: z.boolean().optional().describe('Explicit standalone authorization for soundtrack copying outside episode production.'),
  }).strict().superRefine((v, ctx) => checkModelConstraints('audio', v, ctx, catalog));
  const extend = z.object({ ...shared, durationSeconds: durationField,
    sourceVideoPath: z.string().min(1).optional().describe('Local video to continue (MP4/MOV, exact 24 fps, zero rotation, exact output size, 4–64 s, ≤30 s total with referenceVideoPaths). Mutually exclusive with previousVideoId.'),
    previousVideoId: z.string().trim().min(1).optional().describe('Completed Meta video_id of your project to continue. Mutually exclusive with sourceVideoPath.'),
    referenceImagePaths: z.array(z.string().min(1)).max(bounds.maxImages).default([]).describe('Recurring character sheets and references (@Image1..@ImageN).'),
    referenceAudioPaths: z.array(z.string().min(1)).max(bounds.maxAudios).default([]).describe('Voice references (@Audio1..@AudioN) for speakers in this continuation.'),
    referenceVideoPaths: z.array(z.string().min(1)).max(bounds.maxVideos).default([]).describe('Additional reference videos (@Video1..@VideoN), sharing the 30 s combined input video budget with previous_video.'),
  }).strict().superRefine((v, ctx) => {
    checkModelConstraints('extend', v, ctx, catalog);
    const hasPath = Boolean(v.sourceVideoPath), hasId = Boolean(v.previousVideoId);
    if (hasPath === hasId) {
      ctx.addIssue({ code: 'custom', path: ['sourceVideoPath'], message: 'Provide exactly one of sourceVideoPath or previousVideoId' });
    }
  });
  return { text, image, reference, audio, extend };
}

const defaultSchemas = buildMuseSchemas(MUSE_CONSTRAINTS);
export const museTextSchema = defaultSchemas.text;
export const museImageSchema = defaultSchemas.image;
export const museReferenceSchema = defaultSchemas.reference;
export const museAudioSchema = defaultSchemas.audio;
export const museExtendSchema = defaultSchemas.extend;

export type MuseRequest =
  | z.infer<typeof museTextSchema>
  | z.infer<typeof museImageSchema>
  | z.infer<typeof museReferenceSchema>
  | z.infer<typeof museAudioSchema>
  | z.infer<typeof museExtendSchema>;

/** Eight official Meta Muse Video 2 soundtrack-copy templates (audio or video source). */
export const MUSE_AUDIO_COPY_TEMPLATES = [
  /^Copy the audio from (@(?:Audio|Video)([1-9]\d*)) exactly without any changes\.$/,
  /^Copy the audio from (@(?:Audio|Video)([1-9]\d*)) as is\.$/,
  /^Keep the audio from (@(?:Audio|Video)([1-9]\d*)) unchanged\.$/,
  /^Preserve the audio from (@(?:Audio|Video)([1-9]\d*)) unchanged\.$/,
  /^Keep (@(?:Audio|Video)([1-9]\d*))'s original audio unchanged\.$/,
  /^Preserve (@(?:Audio|Video)([1-9]\d*))'s original audio unchanged\.$/,
  /^Use (@(?:Audio|Video)([1-9]\d*)) as the unaltered soundtrack\.$/,
  /^Use (@(?:Audio|Video)([1-9]\d*)) as the unchanged soundtrack\.$/,
] as const;

const COPY_INLINE_RE = new RegExp(
  '(?:Copy the audio from @(?:Audio|Video)[1-9]\\d* (?:exactly without any changes|as is)\\.|' +
  '(?:Keep|Preserve) the audio from @(?:Audio|Video)[1-9]\\d* unchanged\\.|' +
  '(?:Keep|Preserve) @(?:Audio|Video)[1-9]\\d*\'s original audio unchanged\\.|' +
  'Use @(?:Audio|Video)[1-9]\\d* as the (?:unaltered|unchanged) soundtrack\\.)',
  'g',
);

export interface MuseCopyDirectiveMatch {
  lineIndex: number;
  isFinalNonEmptyLine: boolean;
  isStandaloneLine: boolean;
  tag: string;
  text: string;
}

export function parseMuseAudioCopyDirectives(prompt: string): MuseCopyDirectiveMatch[] {
  const lines = prompt.split(/\r?\n/);
  let lastNonEmpty = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].trim()) { lastNonEmpty = i; break; }
  }
  const matches: MuseCopyDirectiveMatch[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    let matchedWhole = false;
    for (const pattern of MUSE_AUDIO_COPY_TEMPLATES) {
      const m = pattern.exec(trimmed);
      if (m) {
        matches.push({ lineIndex: i, isFinalNonEmptyLine: i === lastNonEmpty, isStandaloneLine: true, tag: m[1], text: trimmed });
        matchedWhole = true;
        break;
      }
    }
    if (matchedWhole) continue;
    for (const m of trimmed.matchAll(COPY_INLINE_RE)) {
      const tag = /@(?:Audio|Video)[1-9]\d*/.exec(m[0])?.[0] ?? '';
      matches.push({ lineIndex: i, isFinalNonEmptyLine: i === lastNonEmpty, isStandaloneLine: false, tag, text: m[0] });
    }
  }
  return matches;
}

const EMAIL_SPAN_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const QUOTED_SPAN_RE = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」/gu;
const COMPACT_TAG_RE = /(?<![\p{L}\p{N}_@])@(Image|Audio|Video)(\d+)(?![\p{L}\p{N}_]|\.\d)/gu;

/** Mask quoted dialogue and complete email addresses before scanning Muse tags. */
export function stripQuotedAndEmails(text: string): string {
  const mask = (s: string) => ' '.repeat(s.length);
  return text.replace(QUOTED_SPAN_RE, mask).replace(EMAIL_SPAN_RE, mask);
}

export interface MusePromptTag {
  raw: string;
  kind: 'image' | 'audio' | 'video';
  index: number;
}

export function scanMusePromptTags(prompt: string): MusePromptTag[] {
  const masked = stripQuotedAndEmails(prompt);
  const tags: MusePromptTag[] = [];
  for (const m of masked.matchAll(COMPACT_TAG_RE)) {
    tags.push({
      raw: m[0],
      kind: m[1].toLowerCase() as 'image' | 'audio' | 'video',
      index: Number(m[2]),
    });
  }
  return tags;
}

const ACOUSTIC_ADJECTIVE_RE = /\b(?:(?:deep|raspy|gravelly|husky|breathy|velvety|nasal|shrill|warm|bright|high[- ]pitched|low[- ]pitched|baritone|tenor|alto|soprano|bass|contralto)(?:\s+(?:and\s+)?(?:deep|raspy|gravelly|husky|breathy|velvety|nasal|shrill|warm|bright|high[- ]pitched|low[- ]pitched|baritone|tenor|alto|soprano|bass|contralto))*\s+voice|deep\s+baritone|bright\s+tenor|velvety\s+alto|raspy\s+soprano|gravelly\s+bass|husky\s+contralto|timbre\s*:|accent\s*:|baseline\s+pace\s*:)\b/gi;

/** Remove conflicting acoustic voice descriptors outside quoted dialogue when @AudioN carries the voice. */
export function stripMuseVoiceAdjectives(prompt: string): string {
  const parts: Array<{ text: string; quoted: boolean }> = [];
  let at = 0;
  for (const m of prompt.matchAll(QUOTED_SPAN_RE)) {
    if (m.index! > at) parts.push({ text: prompt.slice(at, m.index!), quoted: false });
    parts.push({ text: m[0], quoted: true });
    at = m.index! + m[0].length;
  }
  if (at < prompt.length) parts.push({ text: prompt.slice(at), quoted: false });
  return parts.map(part => part.quoted ? part.text : part.text.replace(ACOUSTIC_ADJECTIVE_RE, '').replace(/[ \t]{2,}/g, ' ')).join('');
}

export interface MuseManifestFile {
  slot: number;
  tag: string;
  path: string;
  sha256: string;
  bytes: number;
  mimeType: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  fps?: number;
}

export interface VerifiedMuseVideoReceipt {
  providerId: string;
  engine: 'muse';
  model: string;
  projectFingerprint: string;
  status: 'completed';
  durationSeconds: number;
  size: string;
  fps: number;
  receiptDigest: string;
}

export interface MuseMediaManifest {
  images: MuseManifestFile[];
  videos: MuseManifestFile[];
  audios: MuseManifestFile[];
  previousVideo?:
    | ({ kind: 'file' } & Omit<MuseManifestFile, 'slot' | 'tag'>)
    | { kind: 'video_id'; id: string; verifiedReceipt: VerifiedMuseVideoReceipt | null };
}

export interface MuseBillingInputs {
  outputSeconds: number;
  measuredInputVideoSeconds: number | null;
  reservedInputVideoSeconds: number;
  outputPriceKey: string;
  inputPriceKey: string;
}

export interface PreparedMuseRequest {
  tool: string;
  operation: MuseOperation;
  model: string;
  resolution: string;
  ratio: MuseRatio;
  targetSize: string;
  durationSeconds: number;
  finalPrompt: string;
  promptSha256: string;
  safetyIdentifier?: string;
  manifest: MuseMediaManifest;
  billingInputs: MuseBillingInputs;
  warnings: string[];
  normalizedArgs: Record<string, unknown>;
}

export interface PrepareMuseContext {
  catalog?: Readonly<Record<string, MuseModelSpec>>;
  isEpisode?: boolean;
  resolveReceipt?: (videoId: string) => VerifiedMuseVideoReceipt | null;
  probeMedia?: (file: string) => MediaFacts;
}

function sha256File(file: string): { sha256: string; bytes: number } {
  const buf = readFileSync(file);
  return { sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length };
}

function probeMediaSync(file: string): MediaFacts {
  const stdout = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration,nb_frames:stream_tags=rotate:stream_side_data=rotation:format=format_name,duration',
    '-of', 'json', file,
  ], { encoding: 'utf8', timeout: 15_000 });
  const media = JSON.parse(stdout) as MediaFacts;
  if (!media.streams?.length || !media.format?.format_name) throw new Error('Unreadable media file: ' + basename(file));
  return media;
}

function probeDurationSeconds(media: MediaFacts, file: string): number {
  const raw = Number(media.format.duration ?? media.streams[0]?.duration);
  if (!Number.isFinite(raw) || raw <= 0) throw new Error('Cannot determine duration of ' + basename(file));
  return raw;
}

function validateInputVideo(
  file: string,
  spec: MuseModelSpec,
  targetSize: string,
  allowedSizes: readonly string[],
  isPrevious: boolean,
  probeFn: (f: string) => MediaFacts,
): { durationSeconds: number; width: number; height: number; fps: number } {
  const media = probeFn(file);
  const formats = media.format.format_name.split(',');
  if (!formats.includes('mp4') && !formats.includes('mov')) {
    throw new Error(`${basename(file)} must be an MP4 or MOV video`);
  }
  const video = media.streams.find(s => s.codec_type === 'video');
  if (!video || !video.width || !video.height) throw new Error(`${basename(file)} has no valid video stream`);
  if (!isExactFps(video, spec.fps)) {
    throw new Error(`${basename(file)} must run at exact ${spec.fps} fps (got avg=${video.avg_frame_rate ?? 'unknown'}, r=${video.r_frame_rate ?? 'unknown'})`);
  }
  if (streamRotationDegrees(video) !== 0) {
    throw new Error(`${basename(file)} has non-zero rotation metadata; apply rotation to pixels first`);
  }
  const actualSize = `${video.width}x${video.height}`;
  if (isPrevious) {
    if (actualSize !== targetSize) {
      throw new Error(`previous_video ${basename(file)} is ${actualSize}; must match output size ${targetSize}`);
    }
  } else if (!allowedSizes.includes(actualSize)) {
    throw new Error(`reference video ${basename(file)} is ${actualSize}; supported sizes are ${allowedSizes.join(', ')}`);
  }
  const durationSeconds = probeDurationSeconds(media, file);
  if (durationSeconds < spec.minInputVideoSeconds) {
    throw new Error(`${basename(file)} runs ${durationSeconds.toFixed(2)} s; minimum input video length is ${spec.minInputVideoSeconds} s`);
  }
  if (isPrevious && durationSeconds >= spec.maxPreviousVideoSecondsExclusive) {
    throw new Error(`previous_video ${basename(file)} runs ${durationSeconds.toFixed(2)} s; must be shorter than ${spec.maxPreviousVideoSecondsExclusive} s`);
  }
  if (!isPrevious && durationSeconds > spec.maxInputVideoSeconds) {
    throw new Error(`reference video ${basename(file)} runs ${durationSeconds.toFixed(2)} s; maximum single reference video is ${spec.maxInputVideoSeconds} s`);
  }
  const frames = Number(video.nb_frames);
  if (!isPrevious && Number.isFinite(frames) && frames > spec.maxInputVideoSeconds * spec.fps) {
    throw new Error(`reference video ${basename(file)} has ${frames} frames; maximum is ${spec.maxInputVideoSeconds * spec.fps}`);
  }
  return { durationSeconds, width: video.width, height: video.height, fps: spec.fps };
}

function isReceiptVerified(receipt: VerifiedMuseVideoReceipt | null | undefined, videoId: string, model: string, targetSize: string, spec: MuseModelSpec): receipt is VerifiedMuseVideoReceipt {
  if (!receipt) return false;
  return receipt.providerId === videoId &&
    receipt.engine === 'muse' &&
    receipt.model === model &&
    receipt.projectFingerprint === museProjectFingerprint() &&
    receipt.status === 'completed' &&
    receipt.size === targetSize &&
    receipt.fps === spec.fps &&
    Number.isFinite(receipt.durationSeconds) &&
    receipt.durationSeconds >= spec.minInputVideoSeconds &&
    receipt.durationSeconds < spec.maxPreviousVideoSecondsExclusive &&
    typeof receipt.receiptDigest === 'string' && receipt.receiptDigest.length >= 16;
}

/**
 * Pure, deterministic, idempotent preparation step shared by managed planning and standalone/asset dispatch.
 * Runs BEFORE plan hashing, budget reservation, durable claim, or file upload.
 */
export function prepareMuseRequest(tool: string, rawArgs: Record<string, unknown>, ctx: PrepareMuseContext = {}): PreparedMuseRequest {
  const catalog = ctx.catalog ?? MUSE_CONSTRAINTS;
  const schemas = catalog === MUSE_CONSTRAINTS ? defaultSchemas : buildMuseSchemas(catalog);
  const operation = museToolOperation(tool);
  const parsed = schemas[operation].parse(rawArgs) as Record<string, unknown>;
  const model = String(parsed.model ?? MUSE_DEFAULT_MODEL);
  const spec = museModelSpec(model, catalog);
  const resolution = String(parsed.resolution ?? spec.defaultResolution);
  const ratio = (parsed.ratio ?? spec.defaultRatio) as MuseRatio;
  const sizeTable = spec.sizesByResolution[resolution];
  if (!sizeTable || !sizeTable[ratio]) throw new Error(`Unsupported ${model} size for ${resolution} ${ratio}`);
  const targetSize = sizeTable[ratio];
  const allowedSizes = Object.values(sizeTable);
  const probeFn = ctx.probeMedia ?? probeMediaSync;
  const warnings: string[] = [];

  if (operation === 'audio' && ctx.isEpisode) {
    throw new Error('muse_audio2video_episode_forbidden: episode speech must use native muse_reference or muse_extend, never supplied audio copying');
  }
  if (operation === 'audio' && parsed.standaloneAudioAuthorized === false) {
    throw new Error('muse_audio2video_unauthorized: standalone audio copying requires explicit authorization');
  }

  // 1. Freeze ordered media manifest (canonical real paths, duplicate detection, exact SHA-256)
  const rawImages: string[] = operation === 'image'
    ? [String(parsed.sourceImagePath)]
    : Array.isArray(parsed.referenceImagePaths) ? (parsed.referenceImagePaths as string[]) : [];
  const rawVideos: string[] = Array.isArray(parsed.referenceVideoPaths) ? (parsed.referenceVideoPaths as string[]) : [];
  const rawAudios: string[] = operation === 'audio'
    ? [String(parsed.audioPath)]
    : Array.isArray(parsed.referenceAudioPaths) ? (parsed.referenceAudioPaths as string[]) : [];

  const images: MuseManifestFile[] = [];
  const seenImages = new Set<string>();
  for (let i = 0; i < rawImages.length; i += 1) {
    const real = realpathSync(rawImages[i]);
    if (seenImages.has(real)) throw new Error(`Duplicate Muse reference image path: ${basename(real)}`);
    seenImages.add(real);
    const mimeType = mediaType(real, IMAGE_EXT);
    const { sha256, bytes } = sha256File(real);
    if (bytes > spec.maxImageBytes) throw new Error(`${basename(real)} exceeds Muse image limit of ${spec.maxImageBytes} bytes`);
    const meta = verifyImageFile(real);
    if (meta.width < 16 || meta.height < 16 || meta.width > 16_384 || meta.height > 16_384) {
      throw new Error(`${basename(real)} dimensions ${meta.width}x${meta.height} outside Muse 16–16384 px bounds`);
    }
    images.push({ slot: i + 1, tag: `@Image${i + 1}`, path: real, sha256, bytes, mimeType, width: meta.width, height: meta.height });
  }

  const audios: MuseManifestFile[] = [];
  let audioTotalBytes = 0;
  let audioCopyDuration: number | undefined;
  for (let i = 0; i < rawAudios.length; i += 1) {
    const real = realpathSync(rawAudios[i]);
    const mimeType = mediaType(real, AUDIO_EXT);
    const { sha256, bytes } = sha256File(real);
    audioTotalBytes += bytes;
    if (audioTotalBytes > spec.maxAudioTotalBytes) {
      throw new Error(`Combined Muse audio exceeds ${Math.round(spec.maxAudioTotalBytes / 1048576)} MiB`);
    }
    let durationSeconds: number | undefined;
    if (operation === 'audio') {
      const media = probeFn(real);
      durationSeconds = probeDurationSeconds(media, real);
      audioCopyDuration = durationSeconds;
      if (durationSeconds > spec.durationRange[1]) {
        throw new Error(`muse_audio_too_long: ${basename(real)} runs ${durationSeconds.toFixed(2)} s; maximum is ${spec.durationRange[1]} s`);
      }
      if (mimeType !== 'audio/wav') {
        warnings.push(`${basename(real)} is ${mimeType}; uncompressed 48 kHz WAV avoids MP3 start-of-file padding drift.`);
      }
    }
    audios.push({ slot: i + 1, tag: `@Audio${i + 1}`, path: real, sha256, bytes, mimeType, ...(durationSeconds !== undefined ? { durationSeconds } : {}) });
  }

  const videos: MuseManifestFile[] = [];
  let videoTotalBytes = 0;
  let measuredLocalVideoSeconds = 0;
  for (let i = 0; i < rawVideos.length; i += 1) {
    const real = realpathSync(rawVideos[i]);
    const mimeType = mediaType(real, VIDEO_EXT);
    const { sha256, bytes } = sha256File(real);
    if (bytes > spec.maxVideoFileBytes) throw new Error(`${basename(real)} exceeds Muse single video upload cap (${Math.round(spec.maxVideoFileBytes / 1048576)} MiB)`);
    videoTotalBytes += bytes;
    if (videoTotalBytes > spec.maxVideoTotalBytes) throw new Error(`Combined Muse videos exceed ${Math.round(spec.maxVideoTotalBytes / 1048576)} MiB`);
    const vInfo = validateInputVideo(real, spec, targetSize, allowedSizes, false, probeFn);
    measuredLocalVideoSeconds += vInfo.durationSeconds;
    videos.push({ slot: i + 1, tag: `@Video${i + 1}`, path: real, sha256, bytes, mimeType, ...vInfo });
  }

  let previousVideo: MuseMediaManifest['previousVideo'];
  let measuredInputVideoSeconds: number | null = measuredLocalVideoSeconds;
  let reservedInputVideoSeconds = measuredLocalVideoSeconds;
  if (operation === 'extend') {
    if (typeof parsed.sourceVideoPath === 'string') {
      const real = realpathSync(parsed.sourceVideoPath);
      const mimeType = mediaType(real, VIDEO_EXT);
      const { sha256, bytes } = sha256File(real);
      if (bytes > spec.maxVideoFileBytes) throw new Error(`${basename(real)} exceeds Muse single video upload cap`);
      videoTotalBytes += bytes;
      if (videoTotalBytes > spec.maxVideoTotalBytes) throw new Error(`Combined Muse videos exceed ${Math.round(spec.maxVideoTotalBytes / 1048576)} MiB`);
      const vInfo = validateInputVideo(real, spec, targetSize, allowedSizes, true, probeFn);
      measuredLocalVideoSeconds += vInfo.durationSeconds;
      measuredInputVideoSeconds = measuredLocalVideoSeconds;
      reservedInputVideoSeconds = measuredLocalVideoSeconds;
      previousVideo = { kind: 'file', path: real, sha256, bytes, mimeType, ...vInfo };
    } else if (typeof parsed.previousVideoId === 'string') {
      const candidate = ctx.resolveReceipt?.(parsed.previousVideoId) ?? null;
      const verified = isReceiptVerified(candidate, parsed.previousVideoId, model, targetSize, spec) ? candidate : null;
      if (verified) {
        measuredInputVideoSeconds = measuredLocalVideoSeconds + verified.durationSeconds;
        reservedInputVideoSeconds = measuredInputVideoSeconds;
      } else {
        if (videos.length > 0) {
          throw new Error('muse_unverified_mixed_video: cannot combine unverified remote previousVideoId with local referenceVideoPaths (combined 30 s budget unprovable)');
        }
        measuredInputVideoSeconds = null;
        reservedInputVideoSeconds = spec.maxInputVideoSeconds;
        warnings.push(`previousVideoId ${parsed.previousVideoId} has no verified local receipt; reserving full ${spec.maxInputVideoSeconds} s input video ceiling.`);
      }
      previousVideo = { kind: 'video_id', id: parsed.previousVideoId, verifiedReceipt: verified };
    }
  }
  if (measuredInputVideoSeconds !== null && measuredInputVideoSeconds > spec.maxInputVideoSeconds + 1e-6) {
    throw new Error(`Combined Muse input videos run ${measuredInputVideoSeconds.toFixed(2)} s; maximum is ${spec.maxInputVideoSeconds} s`);
  }

  // 2. Resolve duration deterministically before quoting or approval
  let durationSeconds: number;
  if (operation === 'audio') {
    const trackSeconds = audioCopyDuration!;
    if (parsed.durationSeconds !== undefined) {
      durationSeconds = Number(parsed.durationSeconds);
      if (durationSeconds + 1e-6 < trackSeconds) {
        throw new Error(`muse_duration_shorter_than_audio: durationSeconds (${durationSeconds} s) is shorter than audioPath (${trackSeconds.toFixed(2)} s)`);
      }
    } else {
      const ceiled = Math.ceil(trackSeconds);
      durationSeconds = Math.max(spec.durationRange[0], ceiled);
      if (ceiled < spec.durationRange[0]) {
        warnings.push(`muse_audio_padded_to_min_duration: audioPath runs ${trackSeconds.toFixed(2)} s; clamped to model minimum ${spec.durationRange[0]} s.`);
      }
    }
  } else {
    durationSeconds = parsed.durationSeconds !== undefined ? Number(parsed.durationSeconds) : spec.defaultDurationSeconds;
  }

  // 3. Finalize prompt idempotently (opening guide, audio copy directive, tag bounds)
  let finalPrompt = String(parsed.prompt).trim();
  if (operation === 'image') {
    const hasImage1 = scanMusePromptTags(finalPrompt).some(t => t.kind === 'image' && t.index === 1);
    if (!hasImage1) finalPrompt = `Open directly on @Image1. ${finalPrompt}`;
  }
  if ((operation === 'reference' || operation === 'extend') && audios.length > 0) {
    finalPrompt = stripMuseVoiceAdjectives(finalPrompt).trim();
  }

  const copyMatches = parseMuseAudioCopyDirectives(finalPrompt);
  if (operation === 'audio') {
    if (copyMatches.length > 1) {
      throw new Error('muse_audio_copy_invalid: prompt contains duplicate soundtrack-copy directives');
    }
    if (copyMatches.length === 1) {
      const only = copyMatches[0];
      if (!only.isStandaloneLine || !only.isFinalNonEmptyLine || only.tag !== '@Audio1') {
        throw new Error('muse_audio_copy_invalid: soundtrack-copy directive must appear once on the final standalone line targeting @Audio1');
      }
    } else {
      finalPrompt = `${finalPrompt}\nCopy the audio from @Audio1 as is.`;
    }
  } else if (copyMatches.length > 0) {
    throw new Error(`muse_audio_copy_forbidden: soundtrack-copy directives are forbidden on ${tool} (${copyMatches[0].text})`);
  }

  if (finalPrompt.length > spec.maxPromptChars) {
    throw new Error(`Final Muse prompt is ${finalPrompt.length} characters; ${model} allows at most ${spec.maxPromptChars}`);
  }

  // Validate all compact tags against frozen manifest counts
  for (const tag of scanMusePromptTags(finalPrompt)) {
    const limit = tag.kind === 'image' ? images.length : tag.kind === 'video' ? videos.length : audios.length;
    if (tag.index < 1 || tag.index > limit) {
      throw new Error(`muse_prompt_tag_out_of_range: ${tag.raw} exceeds attached ${tag.kind} count (${limit})`);
    }
  }

  const normalizedArgs: Record<string, unknown> = {
    ...parsed,
    model,
    resolution,
    ratio,
    durationSeconds,
    prompt: finalPrompt,
    ...(spec.audioToggle ? {} : { generateAudio: true }),
    ...(operation === 'image' ? { sourceImagePath: images[0].path } : {}),
    ...(operation === 'reference' || operation === 'extend' || operation === 'audio'
      ? { referenceImagePaths: images.map(f => f.path) } : {}),
    ...(operation === 'reference' || operation === 'extend'
      ? { referenceAudioPaths: audios.map(f => f.path), referenceVideoPaths: videos.map(f => f.path) } : {}),
    ...(operation === 'audio' ? { audioPath: audios[0].path } : {}),
    ...(operation === 'extend' && previousVideo?.kind === 'file' ? { sourceVideoPath: previousVideo.path } : {}),
  };

  return {
    tool,
    operation,
    model,
    resolution,
    ratio,
    targetSize,
    durationSeconds,
    finalPrompt,
    promptSha256: createHash('sha256').update(finalPrompt).digest('hex'),
    ...(typeof parsed.safetyIdentifier === 'string' ? { safetyIdentifier: parsed.safetyIdentifier } : {}),
    manifest: { images, videos, audios, ...(previousVideo ? { previousVideo } : {}) },
    billingInputs: {
      outputSeconds: durationSeconds,
      measuredInputVideoSeconds,
      reservedInputVideoSeconds,
      outputPriceKey: spec.priceKeys.output,
      inputPriceKey: spec.priceKeys.inputVideo,
    },
    warnings,
    normalizedArgs,
  };
}

function museHeaders(): Record<string, string> {
  if (!config.metaModelApiKey) throw new Error('META_MODEL_API_KEY is not set');
  return { Authorization: `Bearer ${config.metaModelApiKey}` };
}

/** Upload one local file with mandatory 24 h retention expiry and exact approved-bytes SHA-256 verification. */
export async function uploadMuseFile(entry: Pick<MuseManifestFile, 'path' | 'sha256' | 'mimeType'>): Promise<string> {
  const bytes = readFileSync(entry.path);
  const actualSha = createHash('sha256').update(bytes).digest('hex');
  if (actualSha !== entry.sha256) {
    throw new Error(`muse_input_changed_after_approval: ${basename(entry.path)} changed after validation (expected ${entry.sha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`);
  }
  const form = new FormData();
  form.append('purpose', 'user_data');
  form.append('expires_after[anchor]', 'created_at');
  form.append('expires_after[seconds]', String(MUSE_FILE_EXPIRY_SECONDS));
  form.append('file', new Blob([bytes], { type: entry.mimeType }), basename(entry.path));
  const json = await vendorJson(`${config.metaModelBaseUrl}/files`, {
    method: 'POST', headers: museHeaders(), body: form, timeoutMs: 5 * 60_000,
  });
  const id = json.id, returnedBytes = json.bytes, purpose = json.purpose, createdAt = json.created_at, expiresAt = json.expires_at;
  if (typeof id !== 'string' || !id) throw new Error('Meta Files API response missing id');
  if (typeof returnedBytes === 'number' && returnedBytes !== bytes.length) {
    throw new Error(`Meta Files API byte mismatch for ${basename(entry.path)}: expected ${bytes.length}, got ${returnedBytes}`);
  }
  if (purpose !== undefined && purpose !== 'user_data') {
    throw new Error(`Meta Files API returned unexpected purpose: ${String(purpose)}`);
  }
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || (typeof createdAt === 'number' && expiresAt < createdAt + 3600 - 60)) {
    throw new Error('Meta Files API did not confirm file expiration policy; failing closed to protect team storage');
  }
  return id;
}

export async function buildMuseWireBody(
  prepared: PreparedMuseRequest,
  upload: (entry: Pick<MuseManifestFile, 'path' | 'sha256' | 'mimeType'>) => Promise<string>,
): Promise<{ body: Record<string, unknown>; uploadedFileIds: string[] }> {
  const uploadedFileIds: string[] = [];
  const up = async (entry: Pick<MuseManifestFile, 'path' | 'sha256' | 'mimeType'>) => {
    const actualSha = createHash('sha256').update(readFileSync(entry.path)).digest('hex');
    if (actualSha !== entry.sha256) {
      throw new Error(`input_changed_after_approval: ${basename(entry.path)} changed after validation (expected ${entry.sha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`);
    }
    const id = await upload(entry);
    uploadedFileIds.push(id);
    return id;
  };
  const body: Record<string, unknown> = {
    model: prepared.model,
    prompt: prepared.finalPrompt,
    duration: prepared.durationSeconds,
    ratio: prepared.ratio,
    resolution: prepared.resolution,
    ...(prepared.safetyIdentifier ? { safety_identifier: prepared.safetyIdentifier } : {}),
  };
  if (prepared.manifest.images.length) {
    body.reference_images = [];
    for (const img of prepared.manifest.images) (body.reference_images as unknown[]).push({ file_id: await up(img) });
  }
  if (prepared.manifest.videos.length) {
    body.reference_videos = [];
    for (const vid of prepared.manifest.videos) (body.reference_videos as unknown[]).push({ file_id: await up(vid) });
  }
  if (prepared.manifest.audios.length) {
    body.reference_audios = [];
    for (const aud of prepared.manifest.audios) (body.reference_audios as unknown[]).push({ file_id: await up(aud) });
  }
  if (prepared.manifest.previousVideo) {
    body.previous_video = prepared.manifest.previousVideo.kind === 'file'
      ? { file_id: await up(prepared.manifest.previousVideo) }
      : { video_id: prepared.manifest.previousVideo.id };
  }
  return { body, uploadedFileIds };
}

function formatMuseError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Meta Muse job failed';
  const e = err as { code?: unknown; message?: unknown; retryable?: unknown; block_reasons?: Array<{ rule?: string; content_type?: string }> };
  const reasons = Array.isArray(e.block_reasons) && e.block_reasons.length
    ? ' [' + e.block_reasons.map(r => [r.rule, r.content_type].filter(Boolean).join('/')).join(', ') + ']' : '';
  const retry = typeof e.retryable === 'boolean' ? ` (retryable=${e.retryable})` : '';
  return [typeof e.code === 'string' && e.code, typeof e.message === 'string' && e.message].filter(Boolean).join(': ') + reasons + retry || 'Meta Muse job failed';
}

export interface MusePollContext {
  acceptedAt?: number;
  now?: () => number;
  expectedModel?: string;
}

export async function pollMuse(id: string, ctx: MusePollContext = {}): Promise<VendorPoll> {
  const now = ctx.now ?? Date.now;
  let json: Record<string, unknown>;
  try {
    json = await vendorJson(`${config.metaModelBaseUrl}/videos/${encodeURIComponent(id)}`, { headers: museHeaders() });
  } catch (error) {
    if (error instanceof VendorHttpError && error.status === 404 && typeof ctx.acceptedAt === 'number') {
      const elapsedMs = now() - ctx.acceptedAt;
      if (elapsedMs < MUSE_FRESH_404_GRACE_MS) return { state: 'running' };
      throw new VendorHttpError(`Meta Muse job ${id} returned HTTP 404 after ${Math.round(elapsedMs / 1000)}s grace window`, 404, false);
    }
    throw error;
  }
  if (typeof json.id === 'string' && json.id !== id) throw new Error(`Meta Muse job ID mismatch: expected ${id}, got ${json.id}`);
  if (ctx.expectedModel && typeof json.model === 'string' && json.model !== ctx.expectedModel) {
    throw new Error(`Meta Muse model mismatch: expected ${ctx.expectedModel}, got ${json.model}`);
  }
  const status = String(json.status ?? '');
  if (status === 'queued' || status === 'in_progress') return { state: 'running' };
  if (status === 'failed') return { state: 'failed', error: formatMuseError(json.error) };
  if (status !== 'completed') throw new Error(`Unexpected Meta Muse status: ${status || 'empty'}`);

  const secondsRaw = json.seconds;
  const seconds = typeof secondsRaw === 'string' && /^[1-9]\d*$/.test(secondsRaw)
    ? Number(secondsRaw)
    : typeof secondsRaw === 'number' && Number.isInteger(secondsRaw) && secondsRaw > 0 ? secondsRaw : undefined;
  const response = await fetch(`${config.metaModelBaseUrl}/videos/${encodeURIComponent(id)}/content`, {
    headers: museHeaders(), signal: AbortSignal.timeout(10 * 60_000),
  });
  if (!response.ok) {
    throw new VendorHttpError(`Meta Muse content download failed (HTTP ${response.status})`, response.status, false);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Invalid Meta Muse MP4 output (missing ftyp header)');
  }
  return {
    state: 'done',
    bytes,
    meta: {
      providerId: id,
      model: typeof json.model === 'string' ? json.model : ctx.expectedModel ?? MUSE_DEFAULT_MODEL,
      size: typeof json.size === 'string' ? json.size : undefined,
      seconds,
      outputSha256: createHash('sha256').update(bytes).digest('hex'),
      projectFingerprint: museProjectFingerprint(),
    },
  };
}

export interface MuseExpectedOutput {
  size: string;
  durationSeconds: number;
  fps?: number;
  nativeAudio?: boolean;
}

/** Shared output verifier invoked across initial execution, video_status refresh, and cached reads. */
export async function verifyMuseVideo(file: string, expected: MuseExpectedOutput): Promise<void> {
  const head = readFileSync(file).subarray(0, 12);
  if (head.length < 12 || head.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Invalid Meta Muse MP4: missing ftyp header');
  }
  const media = await inspectMedia(file, 'Meta Muse', true);
  const video = completeVideo(media, 'Meta Muse');
  const actualSize = `${video.width}x${video.height}`;
  if (actualSize !== expected.size) {
    throw new Error(`Invalid Meta Muse dimensions: expected ${expected.size}, got ${actualSize}`);
  }
  const targetFps = expected.fps ?? 24;
  if (!isExactFps(video, targetFps)) {
    throw new Error(`Invalid Meta Muse frame rate: expected exact ${targetFps} fps`);
  }
  if (expected.nativeAudio !== false && !media.streams.some(s => s.codec_type === 'audio')) {
    throw new Error('Invalid Meta Muse output: missing native audio stream');
  }
  const decoded = Number(video.nb_read_frames);
  const expectedFrames = expected.durationSeconds * targetFps;
  if (!Number.isSafeInteger(decoded) || Math.abs(decoded - expectedFrames) > 1) {
    throw new Error(`Invalid Meta Muse frame count: expected ${expectedFrames} frames (${expected.durationSeconds} s @ ${targetFps} fps), got ${decoded}`);
  }
}

async function cleanupUploadedFiles(fileIds: readonly string[]): Promise<void> {
  for (const id of fileIds) {
    try {
      await fetch(`${config.metaModelBaseUrl}/files/${encodeURIComponent(id)}`, {
        method: 'DELETE', headers: museHeaders(), signal: AbortSignal.timeout(15_000),
      });
    } catch { /* Best-effort cleanup; files also carry mandatory 24 h expires_after. */ }
  }
}

export function museApprovedDigests(prepared: PreparedMuseRequest): Map<string, string> {
  const map = new Map<string, string>();
  const all = [
    ...prepared.manifest.images,
    ...prepared.manifest.videos,
    ...prepared.manifest.audios,
    ...(prepared.manifest.previousVideo?.kind === 'file' ? [prepared.manifest.previousVideo] : []),
  ];
  for (const item of all) map.set(item.path, item.sha256);
  return map;
}

export async function generateMuseVideo(
  tool: string,
  rawArgs: Record<string, unknown>,
  ctx: PrepareMuseContext & { upload?: typeof uploadMuseFile; now?: () => number; pollIntervalMs?: number } = {},
): Promise<VendorResult> {
  const store = videoEvents.getStore();
  const effectiveCtx = { ...store?.museContext, ...ctx };
  if (!config.metaModelApiKey) return { success: false, error: 'META_MODEL_API_KEY is not set', terminal: true };
  const approval = store?.approvedExecution;
  let prepared: PreparedMuseRequest;
  if (approval?.requireApproved) {
    if (!approval.bundle?.prepared) {
      return { success: false, error: 'approval_bundle_required: managed Meta Muse execution requires a signed prepared bundle', terminal: true };
    }
    if (approval.bundle.accountFingerprint && approval.bundle.accountFingerprint !== museProjectFingerprint()) {
      return { success: false, error: 'account_scope_changed: META_MODEL_API_KEY or base URL changed after plan approval', terminal: true };
    }
    prepared = approval.bundle.prepared as PreparedMuseRequest;
  } else {
    try { prepared = prepareMuseRequest(tool, rawArgs, effectiveCtx); }
    catch (error) { return { success: false, error: error instanceof Error ? error.message : String(error), terminal: true }; }
  }

  // Uploads happen before runVendorJob().submit(): any upload failure closes without video spend.
  let wire: { body: Record<string, unknown>; uploadedFileIds: string[] };
  try { wire = await buildMuseWireBody(prepared, ctx.upload ?? uploadMuseFile); }
  catch (error) {
    return { success: false, error: 'Meta Muse upload failed: ' + (error instanceof Error ? error.message : String(error)), terminal: true };
  }

  let acceptedAt: number | undefined;
  const now = ctx.now ?? Date.now;
  const result = await runVendorJob({
    vendor: 'Meta Muse',
    outputPath: String(prepared.normalizedArgs.outputPath ?? process.cwd()),
    filename: String(prepared.normalizedArgs.filename ?? `muse-${Date.now()}.mp4`),
    intervalMs: ctx.pollIntervalMs ?? 10_000,
    maxPolls: 180,
    verify: file => verifyMuseVideo(file, {
      size: prepared.targetSize,
      durationSeconds: prepared.durationSeconds,
      fps: museModelSpec(prepared.model, effectiveCtx.catalog ?? MUSE_CONSTRAINTS).fps,
      nativeAudio: museModelSpec(prepared.model, effectiveCtx.catalog ?? MUSE_CONSTRAINTS).nativeAudio,
    }),
    submit: async () => {
      const json = await vendorJson(`${config.metaModelBaseUrl}/videos`, {
        method: 'POST',
        headers: { ...museHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(wire.body),
        timeoutMs: 2 * 60_000,
      });
      if (typeof json.id !== 'string' || !json.id) throw new Error('No id in Meta Muse video response');
      acceptedAt = now();
      return json.id;
    },
    poll: id => pollMuse(id, { acceptedAt, now, expectedModel: prepared.model }),
  });

  if (result.success) {
    await cleanupUploadedFiles(wire.uploadedFileIds);
    return {
      ...result,
      meta: {
        ...result.meta,
        promptSha256: prepared.promptSha256,
        durationSeconds: prepared.durationSeconds,
        measuredInputVideoSeconds: prepared.billingInputs.measuredInputVideoSeconds,
        reservedInputVideoSeconds: prepared.billingInputs.reservedInputVideoSeconds,
        outputPriceKey: prepared.billingInputs.outputPriceKey,
        inputPriceKey: prepared.billingInputs.inputPriceKey,
      },
    };
  }
  if (result.terminal) await cleanupUploadedFiles(wire.uploadedFileIds);
  return result;
}
