import { requireEpisodeDispatch } from './episode-dispatch.js';
/** The GenAI gateway's video adapters. Every request goes through the gateway's common generation API:
 * `POST /v1/generations` (one body per mode: text2video, image2video, audio2video, msr and scene),
 * `POST /v1/generations/validate` for a scene, `GET /v1/generations/{id}` for status and `GET /v1/models`
 * for what the deployment offers. The tools keep their own argument schemas; only this module knows the wire. */
import { openingPositionsSchema, openingPrompt, validateOpening } from './msr-opening.js';
import { z } from 'zod';
import { guidanceSchema, guidanceWireKey } from './astra-video-client.js';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { refreshUpscaledReview } from './video-review.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { bareFilenameSchema, resolveOutputFile } from './media-utils.js';
import { imageMetadata } from './image-media.js';
import { GENAI_SCENE_REPLAY_WINDOW_MS, GENERATIONS_ROUTE, GenaiRequestError, GenaiSubmissionCancelled, astraGenaiBaseUrl, downloadGenaiResult, generationSchema, pollGenaiJob, requestGenai, requireAstraGenaiKey, requestGenaiMedia, genaiImageUriSchema, genaiSourceUri, genaiAudioUri, GENAI_AUDIO_TYPES } from './astra-genai-client.js';
import { atomicJson, canonicalPath } from './routing-files.js';
import { lock } from 'proper-lockfile';
import { GENAI_MSR_INLINE_MAX_BYTES, GENAI_FILE_GONE, GENAI_FILE_SCHEME, UPLOAD_MAX_BYTES, UPLOAD_VIDEO_MAX_BYTES, forgetGenaiUploads, genaiUploadable, uploadGenaiFile } from './astra-genai-upload.js';
import { recordVideoSubmission } from './video-events.js';
import { checkSceneValidation, checkSceneVoices, genaiExtendFrames, genaiSceneBody, genaiSceneFrames, genaiSceneSchema, H3_EXTEND_OVERLAP_FRAMES, H3_FRAMES, H3_GENERATION_ID_RE, sceneFrames } from './genai-scene.js';
export { GENERATIONS_ROUTE };
const GENERATION_MODES = { 'text-to-video': 'text2video', 'image-to-video': 'image2video', 'audio-to-video': 'audio2video', msr: 'msr', scene: 'scene', reference: 'reference2video' };
const sides = (resolution) => { const [width, height] = resolution.split('x').map(Number); return { width, height }; };
const asset = (url) => ({ url });
export const GENAI_LTX_VIDEO_MODELS = ['ltx-2.5-22b-distilled', 'ltx-2.5-22b-dev'];
export const GENAI_VIDEO_MODELS = ['ltx-2.5-22b-distilled', 'ltx-2.5-22b-dev', 'minimax-h3'];
export const H3_VIDEO_MODEL = 'minimax-h3';
export const H3_COMMON_FRAMES = H3_FRAMES;
const H3_PROMPT_MAX = 8000;
const H3_MAX_PIXELS = 1_032_192;
const H3_MIN_ASPECT = 0.25;
const H3_MAX_ASPECT = 4.0;
const H3_VOICE_MAX_SECONDS = 15;
const H3_DRAFT_SIZES = ['960x544', '544x960'];
const H3_COMMON_MODES = new Set(['text2video', 'image2video', 'reference2video']);
export const genaiFileUriSchema = z.string().regex(/^genai-file:\/\/[A-Za-z0-9._-]{1,128}$/, 'Use a valid genai-file:// URI');
const h3ImageUriSchema = z.union([genaiImageUriSchema, genaiFileUriSchema]);
const h3MediaUriSchema = z.string().min(1).refine(value => /^(?:https:\/\/|data:|genai-file:\/\/)/i.test(value), 'Use an https://, data:, or genai-file:// URI');
export function h3CommonFrames(args) {
    const wanted = args.numFrames !== undefined
        ? args.numFrames
        : args.duration != null
            ? Math.floor(args.duration * H3_FRAMES.fps + 0.5)
            : H3_FRAMES.min;
    return H3_FRAMES.offset + H3_FRAMES.step * Math.ceil(Math.max(0, wanted - H3_FRAMES.offset) / H3_FRAMES.step);
}
function isValidLtxResolution(value) {
    if (!/^[1-9]\d*x[1-9]\d*$/.test(value))
        return false;
    const [w, h] = value.split('x').map(Number), width = Math.ceil(w / 64) * 64, height = Math.ceil(h / 64) * 64;
    return Number.isSafeInteger(w) && Number.isSafeInteger(h) && Math.min(w, h) >= 64 && w % 2 === 0 && h % 2 === 0 &&
        Math.max(width, height) <= 1920 && width * height <= 2064384;
}
function isValidH3Resolution(value) {
    if (!/^[1-9]\d*x[1-9]\d*$/.test(value))
        return false;
    const [w, h] = value.split('x').map(Number);
    return Number.isSafeInteger(w) && Number.isSafeInteger(h) &&
        w >= 256 && w <= 2048 && h >= 256 && h <= 2048 &&
        w % 32 === 0 && h % 32 === 0 && w * h <= H3_MAX_PIXELS;
}
function checkH3ImageAspectBytes(bytes, label) {
    const meta = imageMetadata(bytes);
    if (!['image/png', 'image/jpeg'].includes(meta.mimeType) || meta.bytes > UPLOAD_MAX_BYTES || meta.width > 4096 || meta.height > 4096) {
        throw new Error(`${label}: GenAI image must be PNG/JPEG, at most 32 MiB and 4096 pixels per side`);
    }
    const ratio = meta.width / meta.height;
    if (!(ratio >= H3_MIN_ASPECT && ratio <= H3_MAX_ASPECT)) {
        throw new Error(`image_aspect: ${label} is ${meta.width}x${meta.height} (ratio ${ratio.toFixed(2)}); minimax-h3 requires aspect ratio between 1:4 and 4:1`);
    }
}
function h3ImageSourceUri(uri, file, label = 'image') {
    if (uri !== undefined && uri.startsWith(GENAI_FILE_SCHEME)) {
        return genaiFileUriSchema.parse(uri);
    }
    const resolved = genaiSourceUri(uri, file);
    if (resolved.startsWith('data:')) {
        const comma = resolved.indexOf(',');
        checkH3ImageAspectBytes(Buffer.from(resolved.slice(comma + 1), 'base64'), label);
    }
    return resolved;
}
function probeLocalAudio(file, label) {
    const local = path.resolve(file);
    let streams = [];
    let duration = NaN;
    try {
        const probe = JSON.parse(execFileSync('ffprobe', [
            '-v', 'error', '-show_entries', 'stream=codec_type,channels:format=duration', '-of', 'json', 'file:' + local,
        ], { encoding: 'utf8', timeout: 15_000 }));
        streams = probe.streams ?? [];
        duration = Number(probe.format?.duration);
    }
    catch {
        return;
    }
    const audio = streams.find(s => s.codec_type === 'audio');
    if (!audio)
        throw new Error(`genai_h3_audio_invalid: ${label} has no audio stream`);
    if (audio.channels !== undefined && (audio.channels < 1 || audio.channels > 2)) {
        throw new Error(`genai_h3_audio_channels: ${label} has ${audio.channels} channels; minimax-h3 accepts mono or stereo audio`);
    }
    if (Number.isFinite(duration) && duration > H3_VOICE_MAX_SECONDS) {
        throw new Error(`genai_h3_audio_too_long: ${label} runs ${duration.toFixed(1)} s; minimax-h3 accepts at most ${H3_VOICE_MAX_SECONDS} s`);
    }
}
function probeLocalVideoHasAudio(file, label) {
    const local = path.resolve(file);
    let probe;
    try {
        probe = JSON.parse(execFileSync('ffprobe', [
            '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', 'file:' + local,
        ], { encoding: 'utf8', timeout: 30_000 }));
    }
    catch {
        throw new Error(`genai_h3_video_invalid: ${label} (${path.basename(file)}) is not a readable MP4 video`);
    }
    const streams = probe.streams ?? [];
    if (!streams.some(s => s.codec_type === 'video')) {
        throw new Error(`genai_h3_video_invalid: ${label} (${path.basename(file)}) has no video stream`);
    }
    return streams.some(s => s.codec_type === 'audio');
}
function checkLocalMp4File(file, label) {
    const stat = fs.statSync(file);
    if (!stat.isFile())
        throw new Error(`genai_h3_video_invalid: ${label} is not a regular file`);
    if (stat.size > UPLOAD_VIDEO_MAX_BYTES) {
        throw new Error(`genai_h3_video_too_large: ${label} exceeds the 100 MiB MiniMax H3 MP4 upload limit`);
    }
    const bytes = fs.readFileSync(file);
    if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp') {
        throw new Error(`genai_h3_video_invalid: ${label} (${path.basename(file)}) must be an MP4 file`);
    }
    return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}
function h3AudioSourceUri(uri, file, label = 'audio') {
    if (uri !== undefined && uri.startsWith(GENAI_FILE_SCHEME)) {
        return genaiFileUriSchema.parse(uri);
    }
    if (file !== undefined) {
        const ext = path.extname(file).toLowerCase();
        if (!GENAI_AUDIO_TYPES[ext])
            throw new Error('GenAI audioPath must be .wav, .mp3, .m4a, .ogg or .opus');
        const stat = fs.statSync(file);
        if (!stat.isFile())
            throw new Error(`${label} is not a regular audio file`);
        if (stat.size > UPLOAD_MAX_BYTES)
            throw new Error(`${label} exceeds the 32 MiB audio upload limit`);
        probeLocalAudio(file, label);
        return `data:${GENAI_AUDIO_TYPES[ext]};base64,${fs.readFileSync(file).toString('base64')}`;
    }
    return genaiAudioUri(uri, undefined);
}
/** Preserve selected geometry; the live gateway validates its current backend's supported sizes. */
export function genaiV2Resolution(saved) {
    return saved;
}
const localResolution = z.string().regex(/^[1-9]\d*x[1-9]\d*$/).refine(isValidLtxResolution, 'Use even WIDTHxHEIGHT sides of at least 64; rounded-up /64 sides must fit 1920 and 2,064,384 pixels');
/** MSR's guidance knobs: the only way distilled sampling gets a negative pass. */
const msrGuidanceFields = {
    guidanceScale: z.number().finite().min(1).max(10).optional(),
    nagScale: z.number().finite().min(0).max(100).optional(),
    nagAlpha: z.number().finite().min(0).max(1).optional(),
    nagTau: z.number().finite().min(0).max(10).optional(),
};
function msrNegativeRule(args, issue) {
    if ((args.nagAlpha !== undefined || args.nagTau !== undefined) && args.nagScale === undefined)
        issue('MSR nagAlpha and nagTau require an explicit nagScale');
    if ((args.nagScale ?? 0) > 0 && args.negativePrompt === undefined)
        issue('MSR nagScale > 0 requires negativePrompt');
    if (args.negativePrompt !== undefined && (args.guidanceScale ?? 1) <= 1 && (args.nagScale ?? 0) === 0)
        issue('MSR negativePrompt requires guidanceScale > 1 or nagScale > 0');
}
/** Wire fields are sent only when set, so an older gateway keeps taking ordinary requests. */
function negativeBody(args) {
    return {
        ...(args.negativePrompt === undefined ? {} : { negative_prompt: args.negativePrompt }),
        ...(args.guidanceScale === undefined ? {} : { guidance_scale: args.guidanceScale }),
        ...((args.nagScale ?? 0) > 0 ? { nag_scale: args.nagScale,
            ...(args.nagAlpha === undefined ? {} : { nag_alpha: args.nagAlpha }),
            ...(args.nagTau === undefined ? {} : { nag_tau: args.nagTau }) } : {}),
    };
}
/** The dev pipelines run guided, so their backend takes a negative prompt of at most 2000 characters; distilled has no negative pass. */
function devNegativeRule(args, ctx) {
    if (args.negativePrompt === undefined)
        return;
    const issue = (message) => ctx.addIssue({ code: 'custom', path: ['negativePrompt'], message });
    if (args.model !== 'ltx-2.5-22b-dev')
        issue('negativePrompt requires ltx-2.5-22b-dev, or image-to-video references with guidanceScale > 1 or nagScale > 0');
    if (args.negativePrompt.length > 2000)
        issue('The dev backend accepts a negativePrompt of at most 2000 characters');
}
const exactFrames = z.number().int().min(25).max(361).refine(n => (n - 1) % 8 === 0, 'Use 8k+1 frames');
const temporalImages = z.array(z.object({
    imageUri: genaiImageUriSchema.optional(), imagePath: z.string().min(1).optional(),
    frameIdx: z.number().int().min(0).max(360),
    strength: z.number().min(0).max(1).optional(), crf: z.number().int().min(0).max(51).optional(),
}).strict().refine(pin => !!pin.imageUri !== !!pin.imagePath, 'Supply exactly one imageUri or imagePath')).min(1).max(8);
function temporalInput(pins) {
    if (!pins)
        return {};
    return { keyframes: pins.map(pin => ({ url: genaiSourceUri(pin.imageUri, pin.imagePath), frame_idx: pin.frameIdx,
            ...(pin.strength === undefined ? {} : { strength: pin.strength }), ...(pin.crf === undefined ? {} : { crf: pin.crf }) })) };
}
function validatePins(pins, start, end, length, ctx) {
    if (!pins)
        return;
    const indices = pins.map(pin => pin.frameIdx);
    if (indices.length + Number(start) + Number(end) > 8 || new Set(indices).size !== indices.length ||
        indices.some(i => (start && i === 0) || (length !== undefined && i >= length - Number(end))))
        ctx.addIssue({ code: 'custom', path: ['keyframes'], message: 'Use up to eight distinct frame indices inside the delivered clip, including its pinned endpoints' });
}
export const genaiSampling = {
    seed: z.number().int().min(0).max(2147483647).optional(),
    numInferenceSteps: z.number().int().min(1).max(50).optional(),
    guidance: guidanceSchema,
};
const loraName = z.string().trim().min(1).max(128);
export const genaiVisualSampling = {
    numGeneratedKeyframes: z.number().int().min(0).max(16).optional(),
    lora: z.array(z.union([loraName, z.object({ name: loraName, strength: z.number().min(0).max(2).optional() }).strict()])).min(1).max(2).optional(),
};
function samplingBody(args) {
    return {
        ...(args.seed === undefined ? {} : { seed: args.seed }),
        ...(args.numInferenceSteps === undefined ? {} : { num_inference_steps: args.numInferenceSteps }),
        ...(args.numGeneratedKeyframes === undefined ? {} : { num_generated_keyframes: args.numGeneratedKeyframes }),
        ...(args.guidance === undefined ? {} : { guidance: Object.fromEntries(Object.entries(args.guidance).map(([k, v]) => [guidanceWireKey(k), v])) }),
        ...(args.lora === undefined ? {} : { lora: args.lora }),
    };
}
const textVideoFields = z.object({
    ...genaiSampling, ...genaiVisualSampling,
    prompt: z.string().min(1).max(H3_PROMPT_MAX),
    negativePrompt: z.string().trim().min(1).max(5000).optional(),
    model: z.enum(GENAI_VIDEO_MODELS),
    duration: z.number().finite().gt(0).max(60).nullable().optional(),
    numFrames: z.number().int().min(1).max(361).optional(),
    resolution: z.string().optional(),
    fps: z.union([z.literal(24), z.literal(25), z.literal(48), z.literal(50)]).default(24),
    generateAudio: z.boolean().default(true),
    reserveUsd: z.number().finite().nonnegative(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('video').refine(name => name.endsWith('.mp4'), 'Use an .mp4 filename').optional(),
}).strict();
function validateH3CommonTiming(args, ctx) {
    if (!args.prompt.trim())
        ctx.addIssue({ code: 'custom', path: ['prompt'], message: 'Prompt must contain non-whitespace text' });
    if (args.resolution !== undefined && !isValidH3Resolution(args.resolution))
        ctx.addIssue({ code: 'custom', path: ['resolution'], message: 'MiniMax H3 requires WIDTHxHEIGHT in 256..2048, multiples of 32, and at most 1,032,192 pixels' });
    if (args.fps !== H3_FRAMES.fps)
        ctx.addIssue({ code: 'custom', path: ['fps'], message: 'MiniMax H3 requires fps 24' });
    if (args.duration != null && args.numFrames !== undefined)
        ctx.addIssue({ code: 'custom', path: ['numFrames'], message: 'Omit duration when using numFrames' });
    if (args.numFrames !== undefined && args.numFrames > H3_FRAMES.max)
        ctx.addIssue({ code: 'custom', path: ['numFrames'], message: `MiniMax H3 renders at most ${H3_FRAMES.max} frames` });
    const frames = h3CommonFrames(args);
    if (frames < H3_FRAMES.min || frames > H3_FRAMES.max)
        ctx.addIssue({ code: 'custom', path: [args.numFrames !== undefined ? 'numFrames' : 'duration'],
            message: `MiniMax H3 snaps to ${frames} frames; supported range is ${H3_FRAMES.min}..${H3_FRAMES.max} frames on the 17n+5 grid` });
    if (args.numInferenceSteps !== undefined && (args.numInferenceSteps < 8 || args.numInferenceSteps > 50))
        ctx.addIssue({ code: 'custom', path: ['numInferenceSteps'], message: 'MiniMax H3 takes 8..50 inference steps' });
}
function localVideoTiming(args, ctx) {
    const refs = 'references' in args && !!args.references;
    if (!args.resolution || !isValidLtxResolution(args.resolution))
        ctx.addIssue({ code: 'custom', path: ['resolution'], message: 'Use even WIDTHxHEIGHT sides of at least 64; rounded-up /64 sides must fit 1920 and 2,064,384 pixels' });
    const promptLimit = refs ? 5000 : 2000;
    if ([...openingPrompt(args.prompt, args.openingPositions)].length > promptLimit)
        ctx.addIssue({ code: 'custom', path: ['prompt'], message: 'Prompt exceeds ' + promptLimit + ' characters' });
    if (args.model !== 'ltx-2.5-22b-dev' && (args.guidance || args.numInferenceSteps !== undefined))
        ctx.addIssue({ code: 'custom', message: 'guidance and numInferenceSteps require dev' });
    if (args.lora && (args.model !== 'ltx-2.5-22b-distilled' || refs))
        ctx.addIssue({ code: 'custom', message: 'LoRA selection requires plain distilled T2V or I2V' });
    if (refs && args.numGeneratedKeyframes !== undefined)
        ctx.addIssue({ code: 'custom', message: 'MSR does not accept numGeneratedKeyframes' });
    if (args.duration != null && args.numFrames !== undefined)
        ctx.addIssue({ code: 'custom', path: ['numFrames'], message: 'Omit duration when using numFrames' });
    if (args.duration != null && (!Number.isInteger(args.duration) || args.duration < 1))
        ctx.addIssue({ code: 'custom', path: ['duration'], message: 'LTX duration must be a whole integer of at least 1 second' });
    if (args.numFrames !== undefined && (args.numFrames < 25 || args.numFrames > 361 || (args.numFrames - 1) % 8 !== 0))
        ctx.addIssue({ code: 'custom', path: ['numFrames'], message: 'Use 8k+1 frames in 25..361' });
    if (args.duration != null && Number.isInteger(args.duration) && 8 * Math.ceil((args.duration * args.fps - 1) / 8) + 1 > 361)
        ctx.addIssue({ code: 'custom', path: ['duration'], message: 'Duration and fps exceed the local 361-frame limit' });
}
export const genaiTextToVideoSchema = textVideoFields.superRefine((args, ctx) => {
    if (args.model === H3_VIDEO_MODEL) {
        validateH3CommonTiming(args, ctx);
        if (args.negativePrompt !== undefined || args.guidance !== undefined || args.lora !== undefined || args.numGeneratedKeyframes !== undefined)
            ctx.addIssue({ code: 'custom', message: 'MiniMax H3 text2video does not accept negativePrompt, guidance, lora or numGeneratedKeyframes' });
        return;
    }
    localVideoTiming(args, ctx);
    devNegativeRule(args, ctx);
});
const msrReferences = z.array(z.object({
    imageUri: genaiImageUriSchema.optional(), imagePath: z.string().min(1).optional(),
    background: z.boolean().default(false), nonCharacter: z.boolean().optional(),
    // Voice sample for this subject; the gateway pairs it with the same picture slot.
    audioUri: z.string().min(1).optional(), audioPath: z.string().min(1).optional(),
}).strict().refine(ref => Number(!!ref.imageUri) + Number(!!ref.imagePath) === 1, 'Supply exactly one imageUri or imagePath')
    .refine(ref => oneOf(ref.audioUri, ref.audioPath) <= 1, 'Supply at most one audioUri or audioPath')).min(1).max(5);
function validateVoiceSlots(references, issue) {
    let subject = 0;
    for (const ref of references) {
        subject += Number(!ref.background);
        if (!oneOf(ref.audioUri, ref.audioPath))
            continue;
        if (ref.background)
            issue('MSR voice samples belong to subjects, not the background');
        else if (subject > 2)
            issue('MSR voice samples fit the first two subjects only');
    }
}
export const genaiImageToVideoSchema = textVideoFields.extend({
    prompt: z.string().min(1).max(H3_PROMPT_MAX),
    imageUri: h3ImageUriSchema.optional(), imagePath: z.string().min(1).optional(),
    lastFrameUri: h3ImageUriSchema.nullable().optional(), lastFramePath: z.string().min(1).optional(),
    keyframes: temporalImages.optional(),
    referenceStrength: z.number().finite().min(0).max(1).optional(),
    referenceFrames: z.union([z.literal(25), z.literal(33)]).optional(),
    skipStage2: z.boolean().optional(),
    references: msrReferences.optional(), openingPositions: openingPositionsSchema.optional(),
    ...msrGuidanceFields,
}).strict().superRefine((args, ctx) => {
    const issue = (message) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (args.model === H3_VIDEO_MODEL) {
        validateH3CommonTiming(args, ctx);
        if (args.imageUri !== undefined && args.imagePath !== undefined)
            issue('Supply at most one imageUri or imagePath');
        if (args.lastFrameUri != null && args.lastFramePath !== undefined)
            issue('Supply at most one lastFrameUri or lastFramePath');
        const hasFirst = args.imageUri !== undefined || args.imagePath !== undefined;
        const hasLast = args.lastFrameUri != null || args.lastFramePath !== undefined;
        if (!hasFirst && !hasLast)
            issue('MiniMax H3 image2video requires at least one start image or lastFrame');
        if (args.keyframes !== undefined || args.references !== undefined || args.openingPositions !== undefined ||
            args.referenceStrength !== undefined || args.referenceFrames !== undefined || args.skipStage2 !== undefined ||
            args.negativePrompt !== undefined || args.guidance !== undefined || args.lora !== undefined || args.numGeneratedKeyframes !== undefined ||
            Object.keys(msrGuidanceFields).some(key => args[key] !== undefined))
            issue('MiniMax H3 image2video does not accept LTX keyframes, MSR references, negativePrompt, guidance or LoRA options; use astra_genai_reference for H3 references');
        return;
    }
    if (args.imageUri !== undefined && !genaiImageUriSchema.safeParse(args.imageUri).success)
        issue('LTX imageUri must be a public HTTPS PNG/JPEG URL or PNG/JPEG data URI');
    if (args.lastFrameUri != null && !genaiImageUriSchema.safeParse(args.lastFrameUri).success)
        issue('LTX lastFrameUri must be a public HTTPS PNG/JPEG URL or PNG/JPEG data URI');
    localVideoTiming(args, ctx);
    const length = args.numFrames ?? (args.duration == null ? undefined : args.duration * args.fps);
    const end = args.lastFrameUri != null || args.lastFramePath !== undefined;
    if (length === undefined && (end || args.keyframes))
        issue('Temporal pins require duration or numFrames');
    validatePins(args.keyframes, true, end, length, ctx);
    if (Number(args.imageUri !== undefined) + Number(args.imagePath !== undefined) !== 1)
        issue('Supply exactly one imageUri or imagePath');
    if (args.lastFrameUri != null && args.lastFramePath !== undefined)
        issue('Supply at most one lastFrameUri or lastFramePath');
    if (args.skipStage2 && args.resolution && args.resolution.split('x').some(side => Number(side) % 4))
        issue('skipStage2 requires sides divisible by four for an even half-size output');
    if (!args.references) {
        if (args.referenceStrength !== undefined || args.referenceFrames !== undefined || args.skipStage2 !== undefined)
            issue('referenceStrength, referenceFrames and skipStage2 require references');
        if (args.openingPositions !== undefined)
            issue('openingPositions requires MSR references');
        if (Object.keys(msrGuidanceFields).some(key => args[key] !== undefined))
            issue('guidanceScale and NAG require references (MSR conditioning); ltx-2.5-22b-dev already runs guided');
        devNegativeRule(args, ctx);
    }
    else {
        validateOpening(args.prompt, args.openingPositions, args.references, issue, 5000);
        validateVoiceSlots(args.references, issue);
        msrNegativeRule(args, issue);
        if (args.model !== 'ltx-2.5-22b-distilled')
            issue('Additional references require ltx-2.5-22b-distilled (MSR conditioning)');
        if (length === undefined)
            issue('Additional references require duration or numFrames');
        const backgrounds = args.references.filter(ref => ref.background).length;
        if (backgrounds > 1 || args.references.length - backgrounds > 4 || backgrounds === args.references.length)
            issue('References require 1..4 subjects and at most one background');
    }
});
export const genaiReferenceEntrySchema = z.object({
    type: z.enum(['image', 'video', 'audio']),
    path: z.string().min(1).optional(),
    uri: h3MediaUriSchema.optional(),
}).strict().refine(ref => Number(ref.path !== undefined) + Number(ref.uri !== undefined) === 1, 'Supply exactly one path or uri per reference');
export const genaiReferenceSchema = z.object({
    model: z.literal(H3_VIDEO_MODEL).default(H3_VIDEO_MODEL),
    prompt: z.string().min(1).max(H3_PROMPT_MAX),
    references: z.array(genaiReferenceEntrySchema).min(1).max(12).optional(),
    referenceImagePaths: z.array(z.string().min(1)).max(9).optional(),
    referenceVideoPaths: z.array(z.string().min(1)).max(3).optional(),
    referenceAudioPaths: z.array(z.string().min(1)).max(3).optional(),
    resolution: z.string().optional(),
    fps: z.literal(24).default(24),
    duration: z.number().finite().gt(0).max(60).optional(),
    numFrames: z.number().int().min(1).max(H3_FRAMES.max).optional(),
    numInferenceSteps: z.number().int().min(8).max(50).optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
    referenceImageShortEdge: z.number().int().min(256).max(2048).optional(),
    workflow: z.enum(['direct', 'draft_544']).default('direct'),
    generateAudio: z.boolean().default(true),
    reserveUsd: z.number().finite().nonnegative(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('video').refine(name => name.endsWith('.mp4'), 'Use an .mp4 filename').optional(),
}).strict().superRefine((args, ctx) => {
    const issue = (message, field) => ctx.addIssue({ code: z.ZodIssueCode.custom, ...(field ? { path: field } : {}), message });
    validateH3CommonTiming(args, ctx);
    const hasSplit = Boolean(args.referenceImagePaths?.length || args.referenceVideoPaths?.length || args.referenceAudioPaths?.length);
    if (args.references !== undefined && hasSplit) {
        issue('Supply either ordered references or referenceImagePaths/referenceVideoPaths/referenceAudioPaths, not both');
        return;
    }
    const refs = normalizeH3References(args);
    if (refs.length < 1 || refs.length > 12)
        issue('MiniMax H3 reference2video requires 1..12 total references');
    const counts = { image: 0, video: 0, audio: 0 };
    for (const [index, ref] of refs.entries()) {
        counts[ref.type] += 1;
        if (ref.type === 'video' && ref.uri !== undefined && !genaiFileUriSchema.safeParse(ref.uri).success)
            issue(`references.${index}: video reference URI must be a genai-file:// upload`);
    }
    if (counts.image > 9)
        issue('MiniMax H3 reference2video accepts at most 9 image references');
    if (counts.video > 3)
        issue('MiniMax H3 reference2video accepts at most 3 video references');
    if (counts.audio > 3)
        issue('MiniMax H3 reference2video accepts at most 3 audio references');
    if (counts.image + counts.video < 1)
        issue('MiniMax H3 reference2video requires at least one image or video reference (audio alone is not accepted)');
    if (args.referenceImageShortEdge !== undefined && counts.image < 1)
        issue('referenceImageShortEdge requires at least one image reference', ['referenceImageShortEdge']);
    if (args.workflow === 'draft_544') {
        if (!args.resolution || !H3_DRAFT_SIZES.includes(args.resolution))
            issue('draft_544 requires exact 960x544 or 544x960 resolution', ['resolution']);
        if (counts.video > 0)
            issue('draft_544 supports image and audio references only (no video references)');
        if (args.numInferenceSteps !== undefined)
            issue('draft_544 uses fixed 6 inference steps; omit numInferenceSteps', ['numInferenceSteps']);
        if (args.referenceImageShortEdge !== undefined)
            issue('draft_544 controls reference sizing; omit referenceImageShortEdge', ['referenceImageShortEdge']);
    }
});
export function normalizeH3References(args) {
    if (args.references?.length)
        return args.references;
    return [
        ...(args.referenceImagePaths ?? []).map(p => ({ type: 'image', path: p })),
        ...(args.referenceVideoPaths ?? []).map(p => ({ type: 'video', path: p })),
        ...(args.referenceAudioPaths ?? []).map(p => ({ type: 'audio', path: p })),
    ];
}
/** Compute exact request-order labels for ordered H3 references (probing local MP4s for audio streams). */
export function buildH3ReferenceManifest(refs) {
    const counts = { image: 0, video: 0, audio: 0 };
    return refs.map((ref, index) => {
        if (ref.type === 'image') {
            counts.image += 1;
            return { index, type: 'image', label: `<Picture ${counts.image}>`, audioKnown: true, ...(ref.path ? { path: ref.path } : { uri: ref.uri }) };
        }
        if (ref.type === 'video') {
            counts.video += 1;
            const label = `<Video ${counts.video}>`;
            if (ref.path) {
                const hasAudio = probeLocalVideoHasAudio(ref.path, `references[${index}]`);
                const soundtrackLabel = hasAudio ? `<Audio ${++counts.audio}>` : undefined;
                return { index, type: 'video', label, ...(soundtrackLabel ? { soundtrackLabel } : {}), audioKnown: true, path: ref.path };
            }
            return { index, type: 'video', label, audioKnown: false, uri: ref.uri };
        }
        counts.audio += 1;
        return { index, type: 'audio', label: `<Audio ${counts.audio}>`, audioKnown: true, ...(ref.path ? { path: ref.path } : { uri: ref.uri }) };
    });
}
// Gateway contract (genai-gateway#13): four data URI MIME types, 15,000,000 base64 characters.
export { GENAI_AUDIO_TYPES, GENAI_AUDIO_DATA_URI_MAX, genaiAudioUri } from './astra-genai-client.js';
const oneOf = (a, b) => Number(a !== undefined) + Number(b !== undefined);
export const genaiAudioToVideoSchema = z.object({
    ...genaiSampling,
    prompt: z.string().trim().min(1).max(2000),
    negativePrompt: z.string().trim().min(1).max(2000).optional(),
    model: z.enum(['ltx-2.5-22b-dev', 'ltx-2.5-22b-distilled']),
    resolution: localResolution,
    keyframes: temporalImages.optional(),
    fps: z.union([z.literal(24), z.literal(25), z.literal(48), z.literal(50)]).default(24),
    audioPath: z.string().min(1).optional(), audioUri: z.string().min(1).optional(),
    imagePath: z.string().min(1).optional(), imageUri: genaiImageUriSchema.optional(),
    lastFramePath: z.string().min(1).optional(), lastFrameUri: genaiImageUriSchema.optional(),
    reserveUsd: z.number().finite().nonnegative(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('video').refine(name => name.endsWith('.mp4'), 'Use an .mp4 filename').optional(),
}).strict().superRefine((args, ctx) => {
    const issue = (message) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    validatePins(args.keyframes, !!(args.imagePath || args.imageUri), !!(args.lastFramePath || args.lastFrameUri), undefined, ctx);
    if (args.model === 'ltx-2.5-22b-distilled' && (args.negativePrompt || args.guidance || args.numInferenceSteps !== undefined))
        issue('The distilled ComfyUI A2V pipeline uses fixed unguided sampling');
    if (oneOf(args.audioPath, args.audioUri) !== 1)
        issue('Supply exactly one audioPath or audioUri');
    if (oneOf(args.imagePath, args.imageUri) > 1)
        issue('Supply at most one imagePath or imageUri');
    if (oneOf(args.lastFramePath, args.lastFrameUri) > 1)
        issue('Supply at most one lastFramePath or lastFrameUri');
    if (oneOf(args.lastFramePath, args.lastFrameUri) && !oneOf(args.imagePath, args.imageUri))
        issue('A last frame requires a first image');
});
/** Common `audio2video`: the track sets the length, so neither a duration nor generate_audio is sent. */
export function buildGenaiAudioBody(args) {
    const image = oneOf(args.imagePath, args.imageUri) ? genaiSourceUri(args.imageUri, args.imagePath) : undefined;
    const last = oneOf(args.lastFramePath, args.lastFrameUri) ? genaiSourceUri(args.lastFrameUri, args.lastFramePath) : undefined;
    return { kind: 'video', model: args.model, mode: GENERATION_MODES['audio-to-video'],
        input: { text: args.prompt, audio: asset(genaiAudioUri(args.audioUri, args.audioPath)),
            ...(image === undefined ? {} : { images: [asset(image)] }), ...(last === undefined ? {} : { last_frame: asset(last) }),
            ...temporalInput(args.keyframes) },
        parameters: { ...sides(args.resolution), fps: args.fps, ...samplingBody(args), ...negativeBody({ negativePrompt: args.negativePrompt }) } };
}
export const GENAI_MSR_FRAMES = { min: 25, max: 361, step: 8, frameRate: 24 };
export const genaiMsrSchema = z.object({
    prompt: z.string().trim().min(1).max(5000),
    negativePrompt: z.string().trim().min(1).max(5000).optional(),
    ...msrGuidanceFields,
    skipStage2: z.boolean().optional(),
    references: msrReferences, openingPositions: openingPositionsSchema,
    referenceStrength: z.number().finite().min(0).max(1).default(1),
    referenceFrames: z.union([z.literal(25), z.literal(33)]).default(33),
    width: z.number().int().min(64).max(1920).multipleOf(64).default(1536),
    height: z.number().int().min(64).max(1920).multipleOf(64).default(1024),
    numFrames: z.number().int().min(GENAI_MSR_FRAMES.min).max(GENAI_MSR_FRAMES.max).refine(n => (n - 1) % GENAI_MSR_FRAMES.step === 0).optional(),
    duration: z.number().finite().gt(0).max(360).optional(),
    frameRate: z.number().finite().min(1).max(60).default(24),
    seed: z.number().int().min(0).max(2147483647).default(42),
    reserveUsd: z.number().finite().nonnegative(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('video').refine(name => name.endsWith('.mp4'), 'Use a .mp4 filename').optional(),
}).strict().superRefine((args, ctx) => {
    const issue = (message) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    validateOpening(args.prompt, args.openingPositions, args.references, issue, 5000);
    msrNegativeRule(args, issue);
    const backgrounds = args.references.filter(ref => ref.background).length;
    if (backgrounds === args.references.length || backgrounds > 1 || args.references.length - backgrounds > 4)
        issue('MSR requires 1..4 subjects and at most one background');
    validateVoiceSlots(args.references, issue);
    if (args.width * args.height > 2064384)
        issue('MSR maximum is 2,064,384 pixels');
    if (args.duration !== undefined) {
        if (args.numFrames !== undefined)
            issue('Omit numFrames when using duration');
        const frames = 1 + 8 * Math.ceil((args.duration * args.frameRate - 1) / 8 - 0.5 - 1e-9);
        if (frames < GENAI_MSR_FRAMES.min || frames > GENAI_MSR_FRAMES.max)
            issue('MSR duration must round to 25..361 frames');
    }
});
/** A reference as the common schema writes it: `{url, background, audio:{url}}`. */
function referenceInput(ref) {
    return {
        url: genaiSourceUri(ref.imageUri, ref.imagePath),
        background: ref.background,
        ...(ref.audioUri || ref.audioPath ? { audio: asset(genaiAudioUri(ref.audioUri, ref.audioPath)) } : {}),
    };
}
/** Common `msr` on the gateway's `ltx-msr` model: the references are `input.images`. */
export function buildGenaiMsrBody(args) {
    return { kind: 'video', model: 'ltx-msr', mode: GENERATION_MODES.msr,
        input: { text: openingPrompt(args.prompt, args.openingPositions), images: args.references.map(referenceInput) },
        parameters: { width: args.width, height: args.height, fps: args.frameRate, seed: args.seed,
            ...(args.duration === undefined ? { num_frames: args.numFrames ?? 121 } : { duration_seconds: args.duration }),
            reference_strength: args.referenceStrength, reference_frames: args.referenceFrames,
            ...(args.skipStage2 === undefined ? {} : { skip_stage_2: args.skipStage2 }), ...negativeBody(args) } };
}
/** One video row of `GET /v1/models`: modes, fields by mode, limits and, where scene mode runs, its numbers. */
const deployedModel = z.object({
    id: z.string(), kind: z.string().optional(), modes: z.array(z.string()).default([]),
    parameters_by_mode: z.record(z.array(z.string())).optional(), limits: z.record(z.unknown()).optional(),
    scene: z.object({ prompt: z.object({ max_chars: z.number().int().positive() }).passthrough(),
        voices: z.object({ max: z.number().int().nonnegative() }).passthrough() }).passthrough().optional(),
}).passthrough();
let catalogCache;
/**
 * Read the deployment's video models from `GET /v1/models`. Cached, so a plan and its execute-time rebuild
 * read the same numbers. An unreachable gateway counts as offering nothing for a minute.
 */
export async function refreshGenaiVideoCatalog(force = false) {
    const origin = astraGenaiBaseUrl();
    if (!force && catalogCache?.origin === origin && Date.now() - catalogCache.at < catalogCache.ttl)
        return catalogCache.models;
    try {
        // Image and speech rows have other shapes; each video row is read on its own.
        const rows = z.object({ data: z.array(z.unknown()) }).parse(await requestGenai('GET', '/v1/models', undefined, 15_000)).data;
        const models = rows.flatMap(row => { const read = deployedModel.safeParse(row); return read.success && read.data.kind !== 'image' && read.data.kind !== 'speech' ? [read.data] : []; });
        catalogCache = { origin, models, at: Date.now(), ttl: 600_000 };
        return models;
    }
    catch {
        // Preserve an existing non-empty cache on transient failure rather than clobbering it.
        if (catalogCache?.origin === origin && catalogCache.models.length)
            return catalogCache.models;
        catalogCache = { origin, models: [], at: Date.now(), ttl: 60_000 };
        return [];
    }
}
/** Distinguish unreachable gateway (503) from a live gateway that does not advertise H3 extend (422). */
export async function assertH3ExtendAvailable() {
    const origin = astraGenaiBaseUrl();
    let rows;
    try {
        rows = z.object({ data: z.array(z.unknown()) }).parse(await requestGenai('GET', '/v1/models', undefined, 15_000)).data;
    }
    catch {
        throw new GenaiRequestError('genai_h3_capabilities_unavailable: cannot verify minimax-h3 extend support before submission', true, 503);
    }
    const models = rows.flatMap(row => { const read = deployedModel.safeParse(row); return read.success && read.data.kind !== 'image' && read.data.kind !== 'speech' ? [read.data] : []; });
    catalogCache = { origin, models, at: Date.now(), ttl: 600_000 };
    const h3 = models.find(entry => entry.id === H3_VIDEO_MODEL);
    if (!h3?.modes.includes('extend')) {
        throw new GenaiRequestError('genai_h3_extend_unavailable: this gateway does not advertise minimax-h3 extend mode (requires H3_EXTEND=true and backend ready_extend)', true, 422);
    }
}
const cachedModel = (id) => catalogCache?.origin === astraGenaiBaseUrl() ? catalogCache.models.find(model => model.id === id) : undefined;
/** Does scene mode take voice samples on this model? Unknown counts as no. */
export function genaiSceneVoices(model) { return (cachedModel(model)?.scene?.voices.max ?? 0) > 0; }
/** The scene prompt's cap after substitution; a backend with its own cap is enforced by validation. */
export function genaiScenePromptLimit(model) { return cachedModel(model)?.scene?.prompt.max_chars ?? (model === 'minimax-h3' ? 8000 : 2000); }
/** Common `text2video` or `image2video`. Only provider fields cross the wire; local output/budget controls never do. */
export function buildGenaiVideoBody(args, operation = 'image-to-video') {
    if (args.model === H3_VIDEO_MODEL) {
        const start = args.imageUri === undefined && args.imagePath === undefined ? undefined : h3ImageSourceUri(args.imageUri, args.imagePath, 'start image');
        const last = args.lastFramePath !== undefined ? h3ImageSourceUri(undefined, args.lastFramePath, 'last frame')
            : args.lastFrameUri == null ? undefined : h3ImageSourceUri(args.lastFrameUri, undefined, 'last frame');
        return {
            kind: 'video', model: H3_VIDEO_MODEL, mode: GENERATION_MODES[operation],
            input: {
                text: args.prompt,
                ...(start === undefined ? {} : { images: [asset(start)] }),
                ...(last === undefined ? {} : { last_frame: asset(last) }),
            },
            parameters: {
                ...(args.resolution ? sides(args.resolution) : {}),
                fps: H3_FRAMES.fps,
                // Gateway refuses generate_audio:false on H3; local post-download mute strips audio when generateAudio is false.
                generate_audio: true,
                ...(args.numFrames !== undefined ? { num_frames: args.numFrames } : args.duration != null ? { duration_seconds: args.duration } : {}),
                ...(args.numInferenceSteps === undefined ? {} : { num_inference_steps: args.numInferenceSteps }),
                ...(args.seed === undefined ? {} : { seed: args.seed }),
            },
        };
    }
    // Local frames travel as checked data URIs until the upload step swaps them for genai-file URIs.
    const start = args.imageUri === undefined && args.imagePath === undefined ? undefined : genaiSourceUri(args.imageUri, args.imagePath);
    const last = args.lastFramePath !== undefined ? genaiSourceUri(undefined, args.lastFramePath)
        : args.lastFrameUri == null ? undefined : genaiSourceUri(args.lastFrameUri);
    return {
        kind: 'video', model: args.model, mode: GENERATION_MODES[operation],
        input: { text: openingPrompt(args.prompt, args.openingPositions),
            ...(start === undefined ? {} : { images: [asset(start)] }), ...(last === undefined ? {} : { last_frame: asset(last) }),
            ...temporalInput(args.keyframes), ...(args.references === undefined ? {} : { references: args.references.map(referenceInput) }) },
        parameters: { ...sides(args.resolution), fps: args.fps, generate_audio: args.generateAudio,
            // Without either the gateway picks the length (automatic duration).
            ...(args.numFrames !== undefined ? { num_frames: args.numFrames } : args.duration != null ? { duration_seconds: args.duration } : {}),
            ...samplingBody(args),
            ...(args.referenceStrength === undefined ? {} : { reference_strength: args.referenceStrength }),
            ...(args.referenceFrames === undefined ? {} : { reference_frames: args.referenceFrames }),
            ...(args.skipStage2 === undefined ? {} : { skip_stage_2: args.skipStage2 }),
            ...negativeBody(args) },
    };
}
/** Build common `reference2video` wire body for MiniMax H3 (never sends `generate_audio` or `draft_544` steps). */
export function buildGenaiReferenceBody(args, resolveRef) {
    const refs = normalizeH3References(args);
    const draft = args.workflow === 'draft_544';
    const wireRefs = refs.map((ref, index) => {
        if (resolveRef)
            return { type: ref.type, url: resolveRef(ref, index) };
        if (ref.type === 'image')
            return { type: 'image', url: h3ImageSourceUri(ref.uri, ref.path, `references[${index}]`) };
        if (ref.type === 'audio')
            return { type: 'audio', url: h3AudioSourceUri(ref.uri, ref.path, `references[${index}]`) };
        if (ref.uri !== undefined)
            return { type: 'video', url: genaiFileUriSchema.parse(ref.uri) };
        const { bytes } = checkLocalMp4File(ref.path, `references[${index}]`);
        return { type: 'video', url: 'data:video/mp4;base64,' + bytes.toString('base64') };
    });
    const h3Options = {
        ...(draft ? { workflow: 'draft_544' } : {}),
        ...(!draft && args.referenceImageShortEdge !== undefined ? { reference_image_short_edge: args.referenceImageShortEdge } : {}),
    };
    return {
        kind: 'video',
        model: H3_VIDEO_MODEL,
        mode: GENERATION_MODES.reference,
        input: { text: args.prompt, references: wireRefs },
        parameters: {
            ...(args.resolution ? sides(args.resolution) : {}),
            fps: H3_FRAMES.fps,
            ...(args.numFrames !== undefined ? { num_frames: args.numFrames } : args.duration !== undefined ? { duration_seconds: args.duration } : {}),
            ...(!draft && args.numInferenceSteps !== undefined ? { num_inference_steps: args.numInferenceSteps } : {}),
            ...(args.seed === undefined ? {} : { seed: args.seed }),
            ...(Object.keys(h3Options).length ? { model_options: { h3: h3Options } } : {}),
        },
    };
}
const h3ReferenceValidationRow = z.object({
    index: z.number().int().nonnegative(),
    type: z.enum(['image', 'video', 'audio']),
    label: z.string().min(1),
    soundtrack_label: z.string().min(1).optional(),
}).passthrough();
const h3CommonValidationSchema = z.object({
    resolved: z.object({
        model: z.literal(H3_VIDEO_MODEL),
        mode: z.enum(['text2video', 'image2video', 'reference2video']),
        fps: z.literal(24),
        num_frames: z.number().int().positive(),
        width: z.number().int().positive().nullable().optional(),
        height: z.number().int().positive().nullable().optional(),
        workflow: z.enum(['direct', 'draft_544']).optional(),
        num_inference_steps: z.number().int().positive().optional(),
        references: z.array(h3ReferenceValidationRow).optional(),
    }).passthrough(),
    warnings: z.array(z.object({ code: z.string() }).passthrough()).default([]),
});
/** Confirm `/v1/generations/validate` agrees with the planned H3 frames, dimensions, workflow and request-order reference labels. */
export function checkH3CommonValidation(mode, args, result, manifest) {
    const parsed = h3CommonValidationSchema.parse(result);
    const { resolved } = parsed;
    if (resolved.mode !== mode)
        throw new Error(`genai_h3_validation: expected mode ${mode}, gateway resolved ${resolved.mode}`);
    const expectedFrames = h3CommonFrames(args);
    if (resolved.num_frames !== expectedFrames) {
        throw new Error(`genai_h3_frames: gateway renders ${resolved.num_frames} frames; request expects ${expectedFrames}`);
    }
    if (args.resolution) {
        const { width, height } = sides(args.resolution);
        if (resolved.width !== width || resolved.height !== height) {
            throw new Error(`genai_h3_resolution: gateway resolved ${resolved.width}x${resolved.height}; request expects ${args.resolution}`);
        }
    }
    if (mode === 'reference2video') {
        const expectedWorkflow = args.workflow ?? 'direct';
        if (resolved.workflow && resolved.workflow !== expectedWorkflow) {
            throw new Error(`genai_h3_workflow: gateway resolved ${resolved.workflow}; request expects ${expectedWorkflow}`);
        }
        if (expectedWorkflow === 'draft_544' && resolved.num_inference_steps !== 6) {
            throw new Error(`genai_h3_draft: gateway resolved ${resolved.num_inference_steps} steps for draft_544; expected 6`);
        }
        const refs = normalizeH3References(args);
        const rows = resolved.references ?? [];
        if (rows.length !== refs.length) {
            throw new Error(`genai_h3_reference_labels: gateway resolved ${rows.length} references; request sent ${refs.length}`);
        }
        const counts = { image: 0, video: 0, audio: 0 };
        const validLabels = new Set();
        for (let i = 0; i < refs.length; i++) {
            const row = rows[i];
            const expected = manifest?.[i];
            if (row.index !== i || row.type !== refs[i].type) {
                throw new Error(`genai_h3_reference_labels: reference ${i} mismatch (${row.index}/${row.type} vs ${i}/${refs[i].type})`);
            }
            if (row.type === 'image') {
                counts.image += 1;
                const want = `<Picture ${counts.image}>`;
                if (row.label !== want || row.soundtrack_label) {
                    throw new Error(`genai_h3_reference_labels: reference ${i} resolved ${row.label}; expected ${want}`);
                }
                validLabels.add(want);
            }
            else if (row.type === 'video') {
                counts.video += 1;
                const want = `<Video ${counts.video}>`;
                if (row.label !== want) {
                    throw new Error(`genai_h3_reference_labels: reference ${i} resolved ${row.label}; expected ${want}`);
                }
                validLabels.add(want);
                if (expected?.audioKnown && Boolean(row.soundtrack_label) !== Boolean(expected.soundtrackLabel)) {
                    throw new Error(`genai_h3_reference_labels: video reference ${i} audio track disagreed with local probe`);
                }
                if (row.soundtrack_label) {
                    counts.audio += 1;
                    const wantSound = `<Audio ${counts.audio}>`;
                    if (row.soundtrack_label !== wantSound) {
                        throw new Error(`genai_h3_reference_labels: video reference ${i} soundtrack resolved ${row.soundtrack_label}; expected ${wantSound}`);
                    }
                    validLabels.add(wantSound);
                }
            }
            else {
                counts.audio += 1;
                const want = `<Audio ${counts.audio}>`;
                if (row.label !== want || row.soundtrack_label) {
                    throw new Error(`genai_h3_reference_labels: reference ${i} resolved ${row.label}; expected ${want}`);
                }
                validLabels.add(want);
            }
        }
        const referencedTags = [...args.prompt.matchAll(/<(Picture|Video|Audio)\s+(\d+)>/g)].map(m => `<${m[1]} ${m[2]}>`);
        const unknown = referencedTags.filter(tag => !validLabels.has(tag));
        if (unknown.length) {
            throw new Error(`genai_h3_reference_labels: prompt mentions ${[...new Set(unknown)].join(', ')}, outside resolved labels [${[...validLabels].join(', ')}]`);
        }
    }
    return parsed;
}
const operationSchema = z.enum(['text-to-video', 'image-to-video', 'audio-to-video', 'msr', 'scene', 'reference']);
const mediaContract = z.object({
    width: z.number().positive().optional(), height: z.number().positive().optional(), fps: z.number().positive(),
    frames: z.number().int().positive().optional(), audio: z.boolean(),
    channels: z.number().int().positive().optional(),
}).refine(m => (m.width === undefined) === (m.height === undefined), 'width and height must be paired');
/** The clip a request delivers. A scene's clip has the storyboard's frames, cut back from what the gateway renders. */
export function msrOutputContract(operation, args) {
    if (operation === 'scene') {
        const scene = args;
        return mediaContract.parse({ ...sides(scene.resolution), fps: Number(scene.fps ?? 24), frames: sceneFrames(scene), audio: scene.generateAudio !== false });
    }
    if (operation === 'reference' || (['text-to-video', 'image-to-video'].includes(operation) && args.model === H3_VIDEO_MODEL)) {
        const frames = h3CommonFrames({
            numFrames: typeof args.numFrames === 'number' ? args.numFrames : undefined,
            duration: typeof args.duration === 'number' ? args.duration : null,
        });
        return mediaContract.parse({
            ...(typeof args.resolution === 'string' && args.resolution ? sides(args.resolution) : {}),
            fps: H3_FRAMES.fps,
            frames,
            audio: args.generateAudio !== false,
            ...(args.generateAudio !== false ? { channels: 2 } : {}),
        });
    }
    const direct = operation === 'msr';
    if (!direct && !(operation === 'image-to-video' && Array.isArray(args.references) && args.references.length))
        return;
    const size = direct ? [Number(args.width ?? 1536), Number(args.height ?? 1024)] : String(args.resolution).split('x').map(Number);
    const scale = args.skipStage2 ? 2 : 1;
    const fps = Number((direct ? args.frameRate : args.fps) ?? 24);
    const duration = Number(args.duration);
    const frames = args.numFrames != null ? Number(args.numFrames) : direct
        ? (duration ? 1 + 8 * Math.ceil((duration * fps - 1) / 8 - 0.5 - 1e-9) : 121)
        : duration ? Math.ceil(duration * fps - 1e-9) : undefined;
    return mediaContract.parse({ width: size[0] / scale, height: size[1] / scale, fps, frames, audio: args.generateAudio !== false });
}
/** What scene or extend mode renders at 544p: scene renders 17k+5 (or LTX 8k+1); extend returns trimmed 17k delivered frames. */
function sceneNativeContract(args) {
    if (args.extendReceiptPath || args.extendGenerationId) {
        return mediaContract.parse({ ...sides(args.resolution), fps: args.fps, frames: genaiExtendFrames(sceneFrames(args), args.holdToMinDuration), audio: true, channels: 2 });
    }
    return mediaContract.parse({ ...sides(args.resolution), fps: args.fps, frames: genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration), audio: true });
}
function checkOutput(file, expected, counted = false) {
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', ...(expected || counted ? ['-count_frames'] : []),
        '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,nb_read_frames,duration,channels:format=duration', '-of', 'json', file], { encoding: 'utf8', timeout: 120_000 }));
    const video = probe.streams?.find((s) => s.codec_type === 'video');
    const formatDuration = Number(probe.format?.duration);
    if (!video?.width || !video?.height || !(formatDuration > 0))
        throw new Error('GenAI result has no usable video stream');
    if (!expected && !counted)
        return;
    const audio = probe.streams.filter((s) => s.codec_type === 'audio');
    const frames = Number(video.nb_read_frames);
    const [n, d] = String(video.avg_frame_rate).split('/').map(Number);
    const fps = n / d;
    const videoDuration = video.duration !== undefined ? Number(video.duration) : formatDuration;
    const audioDuration = audio.length ? (audio[0].duration !== undefined ? Number(audio[0].duration) : formatDuration) : 0;
    if (!(frames > 1 && fps > 0) || audio.length !== Number(expected?.audio ?? true) ||
        expected && ((expected.width !== undefined && video.width !== expected.width) ||
            (expected.height !== undefined && video.height !== expected.height) ||
            Math.abs(fps - expected.fps) > 0.001 ||
            (expected.frames !== undefined && frames !== expected.frames) ||
            (expected.channels !== undefined && audio.length > 0 && Number(audio[0].channels) !== expected.channels)) ||
        !(Math.abs(videoDuration - frames / fps) <= 0.5 / fps) ||
        audio.length && !(Math.abs(audioDuration - frames / fps) <= Math.max(0.1, 1 / fps)))
        throw new Error('GenAI result does not match the requested video frames, rate, geometry or audio');
}
// Receipts written before 2026-11-25 name provider routes and carry other fields; they stay readable.
const receiptSchema = z.object({
    version: z.literal(1), baseUrl: z.string(), operation: z.string(), fingerprint: z.string().optional(),
    expected: mediaContract.optional(), native: mediaContract.optional(),
    h3Stage: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
    sourceJobId: z.string().optional(),
    extendSourceJobId: z.string().optional(),
    overlapFrames: z.number().int().nonnegative().optional(),
    untrimmedFrames: z.number().int().positive().optional(),
    trimStartFrames: z.number().int().nonnegative().optional(),
    requestId: z.string().optional(), requestPath: z.string().optional(),
    submittedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    submittedAt: z.string().optional(),
    videoPath: z.string(), jobId: z.string().min(1).optional(),
    status: z.enum(['submitting', 'submitted', 'completed']), sha256: z.string().optional(), nativeSha256: z.string().optional(), nativePath: z.string().optional(),
    conditioningAudioSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).passthrough().refine(r => r.fingerprint !== undefined ||
    (r.model === 'minimax-h3' && r.operation === 'scene' && r.h3Stage === 0 && r.status === 'completed' &&
        !!r.jobId && !!r.native && !!r.expected && /^[a-f0-9]{64}$/.test(r.sha256 ?? '')), 'A request fingerprint is required except for a completed legacy H3 draft.');
const STATUS = { queued: 'pending', running: 'processing', succeeded: 'completed', failed: 'failed', cancelled: 'cancelled' };
export const genaiVideoStatusSchema = z.object({ receiptPath: z.string().min(1), download: z.boolean().default(false) }).strict();
// A busy MSR backend acknowledged a submission after 480 s (2026-10-30); 60 s orphaned jobs.
const SUBMIT_TIMEOUT_MS = 15 * 60_000;
const accepted = (response) => z.object({ id: z.string().min(1) }).passthrough().parse(response).id;
// A recovery POST can create a job. Keep it out of a live submission's retry
// window so cancellation can only discard a receipt that no other caller used.
async function withSceneSubmission(file, submit) {
    const release = await lock(canonicalPath(file), { realpath: false, stale: 240_000, update: 10_000, retries: 0 });
    try {
        return await submit();
    }
    finally {
        await release();
    }
}
/** Find the job of a scene or H3 common request whose response was lost: the same X-Request-Id with the same body returns the job the first
 * request made, or makes it if that request never arrived. Either way one render exists. */
async function replayScene(receipt, receiptPath, signal) {
    if (!receipt.requestId || !receipt.requestPath || !fs.existsSync(receipt.requestPath))
        throw new Error('GenAI submission identity is unknown; inspect server usage before retrying.');
    if (!receipt.submittedAt || !(Date.now() - Date.parse(receipt.submittedAt) < GENAI_SCENE_REPLAY_WINDOW_MS))
        throw new Error('genai_replay_window_passed: the gateway may no longer tie request ' + receipt.requestId + ' to its job; check GET /v1/jobs before planning again');
    const raw = fs.readFileSync(receipt.requestPath, 'utf8');
    if (receipt.submittedSha256 && createHash('sha256').update(raw).digest('hex') !== receipt.submittedSha256)
        throw new Error('GenAI saved submission body changed before recovery; inspect before retrying.');
    const body = JSON.parse(raw);
    const jobId = accepted(await requestGenai('POST', GENERATIONS_ROUTE, body, SUBMIT_TIMEOUT_MS, undefined, signal, receipt.requestId));
    const linked = { ...receipt, jobId, status: 'submitted' };
    atomicJson(receiptPath, linked);
    recordVideoSubmission(jobId);
    return linked;
}
/** Cut a scene's rendered clip back to the storyboard's frames, optionally trimming leading overlap frames, and drop its soundtrack when the plan asks. */
function deliverScene(native, expected, cut, trimStartFrames = 0) {
    const seconds = expected.frames / expected.fps;
    if (trimStartFrames > 0) {
        const startSec = (trimStartFrames / expected.fps).toFixed(9);
        const durSec = seconds.toFixed(9);
        const vFilter = `[0:v:0]trim=start_frame=${trimStartFrames}:end_frame=${trimStartFrames + expected.frames},setpts=PTS-STARTPTS[v]`;
        const filter = expected.audio
            ? `${vFilter};[0:a:0]atrim=start=${startSec}:duration=${durSec},asetpts=PTS-STARTPTS[a]`
            : vFilter;
        execFileSync('ffmpeg', [
            '-nostdin', '-v', 'error', '-n', '-i', native,
            '-filter_complex', filter,
            '-map', '[v]', ...(expected.audio ? ['-map', '[a]'] : []),
            '-frames:v', String(expected.frames),
            '-c:v', 'libx264', '-crf', '16', '-preset', 'fast',
            ...(expected.audio ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']),
            '-movflags', '+faststart', cut,
        ], { timeout: 300_000 });
        return;
    }
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-n', '-i', native, '-map', '0:v:0', ...(expected.audio ? ['-map', '0:a:0'] : []),
        '-frames:v', String(expected.frames), '-t', String(seconds), '-c:v', 'libx264', '-crf', '16', '-preset', 'fast',
        ...(expected.audio ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']), '-movflags', '+faststart', cut], { timeout: 300_000 });
}
/** Strip the generated soundtrack losslessly when a caller requests a muted H3 clip of unchanged length. */
function muteVideo(native, cut) {
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-n', '-i', native, '-map', '0:v:0',
        '-c:v', 'copy', '-an', '-movflags', '+faststart', cut], { timeout: 120_000 });
}
const REPLAYABLE_OPERATIONS = new Set(['scene', 'extend', 'video2video', 'h3-upscale', 'text2video', 'image2video', 'reference2video']);
export async function getGenaiVideoStatus(input, planned, binding) {
    let receipt = receiptSchema.parse(JSON.parse(fs.readFileSync(input.receiptPath, 'utf8')));
    if (binding && (path.resolve(receipt.videoPath) !== path.resolve(binding.target) ||
        binding.jobId && receipt.jobId && receipt.jobId !== binding.jobId))
        throw new Error('GenAI receipt does not belong to the approved output or job');
    if (receipt.expected && planned && JSON.stringify(receipt.expected) !== JSON.stringify(planned))
        throw new Error('GenAI receipt conflicts with the approved media contract');
    if (receipt.baseUrl !== astraGenaiBaseUrl())
        throw new Error('GenAI receipt belongs to a different server; restore ASTRA_GENAI_URL before recovery.');
    if (!receipt.jobId) {
        if (binding?.jobId)
            throw new Error('GenAI receipt lacks job ID while managed state already recorded a provider job; inspect before replaying.');
        if (!REPLAYABLE_OPERATIONS.has(receipt.operation))
            throw new Error('GenAI submission identity is unknown; inspect server usage before retrying.');
        receipt = await withSceneSubmission(input.receiptPath, async () => {
            const current = receiptSchema.parse(JSON.parse(fs.readFileSync(input.receiptPath, 'utf8')));
            if (current.requestId !== receipt.requestId || current.requestPath !== receipt.requestPath ||
                current.baseUrl !== receipt.baseUrl || current.videoPath !== receipt.videoPath || current.fingerprint !== receipt.fingerprint ||
                current.submittedSha256 !== receipt.submittedSha256)
                throw new Error('GenAI receipt changed before recovery. Check the current submission.');
            return current.jobId ? current : replayScene(current, input.receiptPath, input.signal);
        });
        if (binding?.jobId && binding.jobId !== receipt.jobId)
            throw new Error('GenAI recovery job ID mismatch');
    }
    const jobId = receipt.jobId;
    const completed = async () => {
        const storyboardUpdate = input.download && receipt.operation === 'h3-upscale' && receipt.h3Stage
            ? await refreshUpscaledReview(receipt.videoPath.replace(receipt.h3Stage === 2 ? /\.level1\.level2\.mp4$/i : /\.level1\.mp4$/i, '.mp4')) : undefined;
        return { jobId, status: 'completed', videoPath: receipt.videoPath, ...(receipt.nativePath ? { nativePath: receipt.nativePath } : {}),
            downloaded: true, review: 'not_reviewed', ...(storyboardUpdate ? { storyboardUpdate } : {}) };
    };
    const counted = Boolean(receipt.native) || receipt.operation === 'msr';
    if (receipt.status === 'completed') {
        input.onJobCompleted?.();
        const bytes = fs.readFileSync(receipt.videoPath);
        if (createHash('sha256').update(bytes).digest('hex') !== receipt.sha256)
            throw new Error('GenAI cached output changed');
        if (receipt.nativePath && (receipt.nativePath !== receipt.videoPath + '.native.mp4' ||
            !fs.existsSync(receipt.nativePath) || createHash('sha256').update(fs.readFileSync(receipt.nativePath)).digest('hex') !== receipt.nativeSha256))
            throw new Error('GenAI cached native output changed');
        if (receipt.expected || planned || counted)
            checkOutput(receipt.videoPath, receipt.expected ?? planned, true);
        return completed();
    }
    const job = generationSchema.parse(await requestGenai('GET', GENERATIONS_ROUTE + '/' + encodeURIComponent(jobId)));
    if (job.id !== jobId)
        throw new Error('GenAI status job ID mismatch');
    if (H3_COMMON_MODES.has(receipt.operation) || receipt.operation === 'extend') {
        if (typeof job.model === 'string' && receipt.model && job.model !== receipt.model)
            throw new Error('GenAI status model mismatch');
        if (typeof job.mode === 'string' && job.mode !== receipt.operation)
            throw new Error('GenAI status mode mismatch');
    }
    const status = STATUS[job.status];
    // The gateway's own failed status is terminal job evidence (managed routing frees the slot).
    if (status === 'failed' || status === 'cancelled')
        throw new GenaiRequestError(`GenAI video ${jobId} ${status}: ${JSON.stringify(job.error ?? 'No details').slice(0, 1000)}`, true, 200);
    if (status === 'completed')
        input.onJobCompleted?.();
    if (status !== 'completed' || !input.download)
        return { jobId, status, downloaded: false, review: 'not_reviewed' };
    const output = job.outputs[0];
    if (!output)
        throw new Error(job.result_expired ? 'GenAI result expired after 24 hours; the gateway no longer holds the clip. Retain the receipt, do not resubmit.'
            : 'GenAI completed without an output URL; retain the receipt, do not resubmit.');
    if (receipt.operation === 'h3-upscale' && receipt.overlapFrames !== undefined && output.overlap_frames !== receipt.overlapFrames) {
        throw new Error(`GenAI H3 upscale overlap_frames mismatch: expected ${receipt.overlapFrames}, got ${String(output.overlap_frames)}`);
    }
    let bytes;
    if (output.authentication === 'gateway_token') {
        const url = new URL(output.url, astraGenaiBaseUrl() + '/');
        if (url.origin !== new URL(astraGenaiBaseUrl()).origin || url.username || url.password || url.search || url.hash ||
            !/^\/v1\/ltx\/desktop\/assets\/[A-Za-z0-9_-]+\/bytes$/.test(url.pathname))
            throw new Error('Invalid private GenAI video URL; retain receipt');
        bytes = await requestGenaiMedia(url.pathname, undefined, GENERATIONS_ROUTE);
    }
    else {
        if ((receipt.h3Stage !== undefined || receipt.operation === 'video2video' || H3_COMMON_MODES.has(receipt.operation)) && new URL(output.url, receipt.baseUrl).origin !== receipt.baseUrl)
            throw new Error('H3 result belongs to another gateway origin.');
        bytes = await downloadGenaiResult(output.url);
    }
    // Reject HTML/JSON and probe the actual container before recording completion.
    if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp')
        throw new Error('GenAI result is not MP4');
    const temp = `${receipt.videoPath}.${randomUUID()}.download.mp4`, cut = `${receipt.videoPath}.${randomUUID()}.delivery.mp4`;
    const expected = receipt.expected ?? planned;
    try {
        fs.writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 });
        let delivered = temp;
        if (receipt.native) {
            checkOutput(temp, receipt.native, true);
            if (!expected)
                throw new Error('GenAI scene receipt has no delivery contract; retain the receipt');
            const trimStart = receipt.trimStartFrames ?? 0;
            if (expected.frames !== receipt.native.frames || trimStart > 0) {
                deliverScene(temp, expected, cut, trimStart);
                checkOutput(cut, expected, true);
                delivered = cut;
            }
            else if (expected.audio !== receipt.native.audio) {
                if (!expected.audio) {
                    muteVideo(temp, cut);
                }
                else {
                    deliverScene(temp, expected, cut);
                }
                checkOutput(cut, expected, true);
                delivered = cut;
            }
        }
        else
            checkOutput(temp, expected, counted);
        const final = fs.readFileSync(delivered), sha256 = createHash('sha256').update(final).digest('hex');
        const nativePath = delivered !== temp ? receipt.videoPath + '.native.mp4' : undefined;
        const nativeSha256 = receipt.native ? createHash('sha256').update(bytes).digest('hex') : undefined;
        const publishPairs = [
            ...(nativePath ? [[temp, nativePath, nativeSha256]] : []),
            [delivered, receipt.videoPath, sha256],
        ];
        for (const [, target, digest] of publishPairs) {
            if (fs.existsSync(target) && createHash('sha256').update(fs.readFileSync(target)).digest('hex') !== digest)
                throw new Error('GenAI video output conflicts with download');
        }
        for (const [source, target, digest] of publishPairs) {
            try {
                fs.linkSync(source, target);
            }
            catch (error) {
                if (error.code !== 'EEXIST')
                    throw error;
                if (createHash('sha256').update(fs.readFileSync(target)).digest('hex') !== digest)
                    throw new Error('GenAI video output conflicts with download');
            }
        }
        receipt = { ...receipt, status: 'completed', sha256, ...(nativeSha256 ? { nativeSha256 } : {}), ...(nativePath ? { nativePath } : {}) };
        atomicJson(input.receiptPath, receipt);
    }
    finally {
        fs.rmSync(temp, { force: true });
        fs.rmSync(cut, { force: true });
    }
    return completed();
}
/** A fallback body above this is not sent: voice cannot be shrunk, and so large a body on a slow link meets the edge's 524 again. */
export { GENAI_MSR_INLINE_MAX_BYTES } from './astra-genai-upload.js';
/** Swap each local file a common body carries (`url` or `uri`, as data URIs) for an uploaded genai-file, unchanged.
 * A supplied A2V track stays inline as before. */
export async function prepareGenaiSources(body) {
    let supported = true;
    const mode = body.mode;
    const edit = mode === 'video2video';
    const ref2v = mode === 'reference2video';
    const send = async (uri) => {
        const match = /^data:([^;,]+);base64,(.*)$/s.exec(uri);
        if (!match)
            return uri;
        const bytes = Buffer.from(match[2], 'base64');
        // Only a gateway answer (no upload API, a limit, a full disk) stops later uploads; a type it does not take goes inline alone.
        const uploadable = supported && genaiUploadable(bytes, match[1]);
        const id = uploadable ? await uploadGenaiFile(bytes, match[1]) : undefined;
        if (edit && !id && /^(audio|video)\//.test(match[1]))
            throw new Error('genai_edit_upload_required: the gateway must accept the video and audio files before the edit can render.');
        if (ref2v && !id && match[1] === 'video/mp4')
            throw new Error('genai_reference_upload_required: the gateway must accept MP4 uploads before MiniMax H3 reference2video can render.');
        if (uploadable && id === undefined)
            supported = false;
        return id ?? `data:${match[1]};base64,${bytes.toString('base64')}`;
    };
    const walk = async (value, at) => {
        if (Array.isArray(value)) {
            const out = [];
            for (const item of value)
                out.push(await walk(item, at));
            return out;
        }
        if (!value || typeof value !== 'object')
            return value;
        const out = {};
        for (const [key, item] of Object.entries(value))
            out[key] = (key === 'url' || key === 'uri') && typeof item === 'string' && at !== 'input.audio'
                ? await send(item) : await walk(item, at ? at + '.' + key : key);
        return out;
    };
    const prepared = await walk(body, '');
    const track = body.input?.audio?.url?.length ?? 0;
    const bytes = Buffer.byteLength(JSON.stringify(prepared));
    if (bytes - track > GENAI_MSR_INLINE_MAX_BYTES)
        throw new Error(`msr_body_too_large: the gateway did not take the chunked upload and the inline request is ${(bytes / 1e6).toFixed(1)} MB (limit 8 MB); nothing was submitted. Try again later, or use a shorter voice sample.`);
    return prepared;
}
const genaiModes = {
    astra_genai_text2video: 'text2video', astra_genai_img2video: 'image2video',
    astra_genai_audio2video: 'audio2video', astra_genai_msr: 'msr',
    astra_genai_reference: 'reference2video',
};
/** Both planning and submission check version-dependent inputs against what `GET /v1/models` lists for the mode. A scene or H3 common request is
 * checked whole by `/v1/generations/validate` instead. */
export async function checkGenaiVideoOptions(tool, args) {
    const mode = genaiModes[tool];
    if (!mode)
        return;
    if (tool === 'astra_genai_reference' || args.model === H3_VIDEO_MODEL)
        return;
    const wireFields = {
        seed: 'seed', numInferenceSteps: 'num_inference_steps', guidance: 'guidance', lora: 'lora', numGeneratedKeyframes: 'num_generated_keyframes',
        numFrames: 'num_frames', negativePrompt: 'negative_prompt', guidanceScale: 'guidance_scale',
        referenceStrength: 'reference_strength', referenceFrames: 'reference_frames',
        nagScale: 'nag_scale', nagAlpha: 'nag_alpha', nagTau: 'nag_tau', skipStage2: 'skip_stage_2',
    };
    // MSR's own defaults are written on every request, so only a changed value needs the deployment to list its field.
    const msrDefaults = { referenceStrength: 1, referenceFrames: 33, seed: 42 };
    const requested = Object.entries(wireFields).filter(([key]) => args[key] !== undefined &&
        !(mode === 'msr' && (key === 'numFrames' || args[key] === msrDefaults[key])));
    const needsAudioModel = mode === 'audio2video' && args.model === 'ltx-2.5-22b-distilled';
    if (!requested.length && !args.keyframes && !needsAudioModel)
        return;
    const models = await refreshGenaiVideoCatalog(true);
    if (!models.length)
        throw new GenaiRequestError('ltx_capabilities_unavailable: cannot verify the requested gateway fields before submission', true, 503);
    const model = models.find(entry => entry.id === (mode === 'msr' ? 'ltx-msr' : args.model));
    const fields = model?.parameters_by_mode?.[mode] ?? [];
    if (needsAudioModel && !model?.parameters_by_mode?.audio2video)
        throw new GenaiRequestError('ltx_fields_unsupported: this gateway does not advertise distilled audio2video', true, 422);
    const missing = requested.filter(([, wire]) => !fields.includes(wire)).map(([key]) => key);
    if (Array.isArray(args.keyframes)) {
        const limit = z.object({ temporal_images_including_endpoints: z.number().int() }).safeParse(model?.limits?.[mode]);
        const count = args.keyframes.length + Number(!!(args.imagePath || args.imageUri)) + Number(!!(args.lastFramePath || args.lastFrameUri));
        if (!limit.success || count > limit.data.temporal_images_including_endpoints)
            missing.push('keyframes');
    }
    if (missing.length)
        throw new GenaiRequestError(`ltx_fields_unsupported: ${mode} on ${model?.id ?? args.model} does not advertise ${missing.join(', ')}`, true, 422);
}
/** Publish a receipt atomically so another live session can follow it immediately. Returns false when one exists. */
function claimReceipt(receiptPath, receipt) {
    const claim = receiptPath + '.' + randomUUID() + '.tmp';
    try {
        fs.writeFileSync(claim, JSON.stringify(receipt), { flag: 'wx', mode: 0o600 });
        fs.linkSync(claim, receiptPath);
        return true;
    }
    catch (error) {
        if (error.code !== 'EEXIST')
            throw error;
        return false;
    }
    finally {
        fs.rmSync(claim, { force: true });
    }
}
// Allow a minute for the gateway to replace a pod while the remote GPU job keeps running.
const H3_STATUS_RETRIES = 12;
/** Prepare, upload and validate an H3 T2V, I2V or R2V request without concatenating large MP4s into a single base64 string. */
export async function prepareAndValidateGenaiH3(operation, args) {
    const mode = GENERATION_MODES[operation];
    const refArgs = operation === 'reference' ? args : undefined;
    const videoArgs = operation !== 'reference' ? args : undefined;
    const manifest = refArgs ? buildH3ReferenceManifest(normalizeH3References(refArgs)) : undefined;
    const hashFile = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const hashMediaEntry = (kind, uri, file, label = kind) => {
        if (file !== undefined) {
            if (kind === 'image') {
                const bytes = fs.readFileSync(file);
                checkH3ImageAspectBytes(bytes, label);
                return { kind, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length };
            }
            if (kind === 'video') {
                const { bytes, sha256 } = checkLocalMp4File(file, label);
                return { kind, sha256, size: bytes.length };
            }
            const ext = path.extname(file).toLowerCase();
            if (!GENAI_AUDIO_TYPES[ext])
                throw new Error('GenAI audioPath must be .wav, .mp3, .m4a, .ogg or .opus');
            const stat = fs.statSync(file);
            if (!stat.isFile() || stat.size > UPLOAD_MAX_BYTES)
                throw new Error(`${label} must be a regular audio file within 32 MiB`);
            probeLocalAudio(file, label);
            return { kind, sha256: hashFile(file), size: stat.size };
        }
        if (kind === 'image')
            return { kind, uri: h3ImageSourceUri(uri, undefined, label) };
        if (kind === 'audio')
            return { kind, uri: h3AudioSourceUri(uri, undefined, label) };
        return { kind, uri: genaiFileUriSchema.parse(uri) };
    };
    const intentDescriptor = refArgs
        ? {
            mode, model: H3_VIDEO_MODEL, prompt: refArgs.prompt,
            resolution: refArgs.resolution ?? null, fps: H3_FRAMES.fps,
            duration: refArgs.duration ?? null, numFrames: refArgs.numFrames ?? null,
            numInferenceSteps: refArgs.numInferenceSteps ?? null, seed: refArgs.seed ?? null,
            referenceImageShortEdge: refArgs.referenceImageShortEdge ?? null,
            workflow: refArgs.workflow, generateAudio: refArgs.generateAudio,
            references: normalizeH3References(refArgs).map((ref, idx) => hashMediaEntry(ref.type, ref.uri, ref.path, `references[${idx}]`)),
        }
        : {
            mode, model: H3_VIDEO_MODEL, prompt: videoArgs.prompt,
            resolution: videoArgs.resolution ?? null, fps: H3_FRAMES.fps,
            duration: videoArgs.duration ?? null, numFrames: videoArgs.numFrames ?? null,
            numInferenceSteps: videoArgs.numInferenceSteps ?? null, seed: videoArgs.seed ?? null,
            generateAudio: videoArgs.generateAudio,
            ...(videoArgs.imageUri !== undefined || videoArgs.imagePath !== undefined
                ? { start: hashMediaEntry('image', videoArgs.imageUri, videoArgs.imagePath, 'start image') } : {}),
            ...(videoArgs.lastFrameUri != null || videoArgs.lastFramePath !== undefined
                ? { last: hashMediaEntry('image', videoArgs.lastFrameUri ?? undefined, videoArgs.lastFramePath, 'last frame') } : {}),
        };
    const fingerprint = createHash('sha256').update(JSON.stringify(intentDescriptor)).digest('hex');
    const buildUploadedBody = async () => {
        let uploadSupported = true;
        let uploadedLocal = false;
        const uploadBytes = async (bytes, contentType, required, errorPrefix) => {
            const canUpload = uploadSupported && genaiUploadable(bytes, contentType);
            const id = canUpload ? await uploadGenaiFile(bytes, contentType) : undefined;
            if (id) {
                uploadedLocal = true;
                return id;
            }
            if (required)
                throw new Error(`${errorPrefix}: the gateway must accept ${contentType} uploads before submission.`);
            if (canUpload && id === undefined)
                uploadSupported = false;
            return `data:${contentType};base64,${bytes.toString('base64')}`;
        };
        const resolveImage = async (uri, file, label = 'image') => {
            if (file !== undefined) {
                const bytes = fs.readFileSync(file);
                checkH3ImageAspectBytes(bytes, label);
                const meta = imageMetadata(bytes);
                return uploadBytes(bytes, meta.mimeType, false, 'genai_h3_upload_required');
            }
            const checked = h3ImageSourceUri(uri, undefined, label);
            const match = /^data:([^;,]+);base64,(.*)$/s.exec(checked);
            if (!match)
                return checked;
            return uploadBytes(Buffer.from(match[2], 'base64'), match[1], false, 'genai_h3_upload_required');
        };
        const resolveAudio = async (uri, file, label = 'audio') => {
            if (file !== undefined) {
                const ext = path.extname(file).toLowerCase();
                const mime = GENAI_AUDIO_TYPES[ext];
                if (!mime)
                    throw new Error('GenAI audioPath must be .wav, .mp3, .m4a, .ogg or .opus');
                probeLocalAudio(file, label);
                return uploadBytes(fs.readFileSync(file), mime, false, 'genai_h3_upload_required');
            }
            const checked = h3AudioSourceUri(uri, undefined, label);
            const match = /^data:([^;,]+);base64,(.*)$/s.exec(checked);
            if (!match)
                return checked;
            return uploadBytes(Buffer.from(match[2], 'base64'), match[1], false, 'genai_h3_upload_required');
        };
        const resolveVideo = async (uri, file, label = 'video') => {
            if (file !== undefined) {
                const { bytes } = checkLocalMp4File(file, label);
                return uploadBytes(bytes, 'video/mp4', true, 'genai_reference_upload_required');
            }
            return genaiFileUriSchema.parse(uri);
        };
        let body;
        if (refArgs) {
            const refs = normalizeH3References(refArgs);
            const resolvedUrls = [];
            for (const [index, ref] of refs.entries()) {
                const label = `references[${index}]`;
                if (ref.type === 'image')
                    resolvedUrls.push(await resolveImage(ref.uri, ref.path, label));
                else if (ref.type === 'audio')
                    resolvedUrls.push(await resolveAudio(ref.uri, ref.path, label));
                else
                    resolvedUrls.push(await resolveVideo(ref.uri, ref.path, label));
            }
            body = buildGenaiReferenceBody(refArgs, (_ref, index) => resolvedUrls[index]);
        }
        else {
            const start = videoArgs.imageUri !== undefined || videoArgs.imagePath !== undefined
                ? await resolveImage(videoArgs.imageUri, videoArgs.imagePath, 'start image') : undefined;
            const last = videoArgs.lastFramePath !== undefined || videoArgs.lastFrameUri != null
                ? await resolveImage(videoArgs.lastFrameUri ?? undefined, videoArgs.lastFramePath, 'last frame') : undefined;
            body = {
                kind: 'video', model: H3_VIDEO_MODEL, mode,
                input: {
                    text: videoArgs.prompt,
                    ...(start === undefined ? {} : { images: [asset(start)] }),
                    ...(last === undefined ? {} : { last_frame: asset(last) }),
                },
                parameters: {
                    ...(videoArgs.resolution ? sides(videoArgs.resolution) : {}),
                    fps: H3_FRAMES.fps,
                    generate_audio: true,
                    ...(videoArgs.numFrames !== undefined ? { num_frames: videoArgs.numFrames } : videoArgs.duration != null ? { duration_seconds: videoArgs.duration } : {}),
                    ...(videoArgs.numInferenceSteps === undefined ? {} : { num_inference_steps: videoArgs.numInferenceSteps }),
                    ...(videoArgs.seed === undefined ? {} : { seed: videoArgs.seed }),
                },
            };
        }
        const serializedBytes = Buffer.byteLength(JSON.stringify(body));
        if (serializedBytes > GENAI_MSR_INLINE_MAX_BYTES) {
            throw new Error(`msr_body_too_large: the gateway did not take the chunked upload and the inline request is ${(serializedBytes / 1e6).toFixed(1)} MB (limit 8 MB); nothing was submitted.`);
        }
        return { body, uploadedLocal };
    };
    let built = await buildUploadedBody();
    let validated;
    try {
        validated = await requestGenai('POST', GENERATIONS_ROUTE + '/validate', built.body, 120_000);
    }
    catch (error) {
        // Only re-upload when we actually uploaded cached local bytes and the gateway reports a stale genai-file.
        if (built.uploadedLocal && error instanceof GenaiRequestError && [400, 422].includes(error.httpStatus) && GENAI_FILE_GONE.test(error.message)) {
            forgetGenaiUploads();
            built = await buildUploadedBody();
            validated = await requestGenai('POST', GENERATIONS_ROUTE + '/validate', built.body, 120_000);
        }
        else {
            throw error;
        }
    }
    const validation = checkH3CommonValidation(mode, refArgs ?? {
        prompt: videoArgs.prompt,
        resolution: videoArgs.resolution,
        numFrames: videoArgs.numFrames,
        duration: videoArgs.duration,
        numInferenceSteps: videoArgs.numInferenceSteps,
    }, validated, manifest);
    return { submitted: built.body, fingerprint, validation, manifest };
}
/** MiniMax H3 T2V, I2V and R2V through `/v1/generations/validate` + idempotent `X-Request-Id` submission. */
async function generateGenaiH3Common(operation, args, signal, polling = {}) {
    requireAstraGenaiKey();
    requireH3Origin();
    const mode = GENERATION_MODES[operation];
    const draft = operation === 'reference' && args.workflow === 'draft_544';
    const expected = msrOutputContract(operation, args);
    const native = mediaContract.parse({
        ...(args.resolution ? sides(args.resolution) : {}),
        fps: H3_FRAMES.fps,
        frames: h3CommonFrames(args),
        audio: true,
        channels: 2,
    });
    const videoPath = resolveOutputFile(args.outputPath || process.cwd(), args.filename || `genai-${Date.now()}.mp4`, 'video');
    const receiptPath = videoPath + '.astra-genai.json';
    const finish = async (warnings) => {
        const result = await pollGenaiJob(() => getGenaiVideoStatus({ receiptPath, download: true, signal, onJobCompleted: polling.onJobCompleted }, expected), `GenAI H3 video is still pending; recover using receiptPath ${receiptPath}, never resubmit.`, signal, polling.statusRetries ?? H3_STATUS_RETRIES);
        return { ...result, receiptPath, ...(warnings?.length ? { warnings } : {}) };
    };
    let prepared;
    try {
        prepared = await prepareAndValidateGenaiH3(operation, args);
    }
    catch (error) {
        throw new GenaiRequestError((error instanceof Error ? error.message : String(error)) + '; no generation was requested', true, error instanceof GenaiRequestError ? error.httpStatus : 422);
    }
    const { submitted, fingerprint, validation } = prepared;
    if (fs.existsSync(receiptPath)) {
        const previous = receiptSchema.parse(JSON.parse(fs.readFileSync(receiptPath, 'utf8')));
        if (previous.baseUrl !== astraGenaiBaseUrl() || previous.operation !== mode || previous.fingerprint !== fingerprint || previous.videoPath !== videoPath)
            throw new Error('GenAI output receipt conflicts with this request; use a distinct output path.');
        return finish(validation.warnings);
    }
    if (fs.existsSync(videoPath))
        throw new Error('GenAI output already exists');
    requireEpisodeDispatch('video', videoPath, args);
    await withSceneSubmission(receiptPath, async () => {
        signal?.throwIfAborted();
        const rawSubmitted = JSON.stringify(submitted);
        const submittedSha256 = createHash('sha256').update(rawSubmitted).digest('hex');
        const requestPath = `${videoPath}.${randomUUID()}.generation.json`;
        fs.writeFileSync(requestPath, rawSubmitted, { flag: 'wx', mode: 0o600 });
        const requestId = `h3-${mode}-` + createHash('sha256').update(fingerprint + '\n' + videoPath).digest('hex');
        const receipt = {
            version: 1, baseUrl: astraGenaiBaseUrl(), operation: mode, model: H3_VIDEO_MODEL,
            ...(draft ? { h3Stage: 0 } : {}),
            fingerprint, submittedSha256, videoPath, expected, native,
            requestId, requestPath, submittedAt: new Date().toISOString(), status: 'submitting',
        };
        if (!claimReceipt(receiptPath, receipt)) {
            fs.rmSync(requestPath, { force: true });
            throw new Error('GenAI receipt appeared during validation. Resume the existing submission.');
        }
        let jobId;
        try {
            jobId = accepted(await requestGenai('POST', GENERATIONS_ROUTE, submitted, SUBMIT_TIMEOUT_MS, undefined, signal, requestId));
        }
        catch (error) {
            if (error instanceof GenaiSubmissionCancelled || (error instanceof GenaiRequestError && error.terminal)) {
                fs.rmSync(receiptPath, { force: true });
                fs.rmSync(requestPath, { force: true });
            }
            throw error;
        }
        atomicJson(receiptPath, { ...receipt, jobId, status: 'submitted' });
        recordVideoSubmission(jobId);
    });
    return finish(validation.warnings);
}
export async function generateGenaiVideo(operation, input, signal, polling = {}) {
    signal?.throwIfAborted();
    if (operation === 'scene')
        return generateGenaiScene(genaiSceneSchema.parse(input), signal, polling);
    if (operation === 'reference')
        return generateGenaiH3Common('reference', genaiReferenceSchema.parse(input), signal, polling);
    const args = (operation === 'msr' ? genaiMsrSchema : operation === 'audio-to-video' ? genaiAudioToVideoSchema
        : operation === 'text-to-video' ? genaiTextToVideoSchema : genaiImageToVideoSchema).parse(input);
    if ((operation === 'text-to-video' || operation === 'image-to-video') && 'model' in args && args.model === H3_VIDEO_MODEL) {
        return generateGenaiH3Common(operation, args, signal, polling);
    }
    requireAstraGenaiKey();
    const body = operation === 'msr' ? buildGenaiMsrBody(args) : operation === 'audio-to-video'
        ? buildGenaiAudioBody(args) : buildGenaiVideoBody(args, operation);
    const fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const videoPath = resolveOutputFile(args.outputPath || process.cwd(), args.filename || `genai-${Date.now()}.mp4`, 'video');
    const receiptPath = videoPath + '.astra-genai.json';
    const finish = async () => {
        const result = await pollGenaiJob(() => getGenaiVideoStatus({ receiptPath, download: true, signal, onJobCompleted: polling.onJobCompleted }, msrOutputContract(operation, args)), `GenAI video is still pending; recover using receiptPath ${receiptPath}, never resubmit.`, signal, polling.statusRetries);
        return { ...result, receiptPath };
    };
    async function followSubmission() {
        const deadline = Date.now() + 120_000;
        for (;;) {
            signal?.throwIfAborted();
            const previous = receiptSchema.parse(JSON.parse(fs.readFileSync(receiptPath, 'utf8')));
            if (previous.baseUrl !== astraGenaiBaseUrl() || previous.operation !== operation || previous.fingerprint !== fingerprint || previous.videoPath !== videoPath)
                throw new Error('GenAI output receipt conflicts with this request; use a distinct output path.');
            if (previous.jobId) {
                recordVideoSubmission(previous.jobId);
                return finish();
            }
            if (!signal || Date.now() >= deadline)
                throw new Error('GenAI submission identity is unknown; inspect usage before retrying.');
            await sleep(250, undefined, { signal });
        }
    }
    if (fs.existsSync(receiptPath))
        return followSubmission();
    if (fs.existsSync(videoPath))
        throw new Error('GenAI output already exists');
    requireEpisodeDispatch('video', videoPath, args);
    const tools = { 'text-to-video': 'astra_genai_text2video', 'image-to-video': 'astra_genai_img2video', 'audio-to-video': 'astra_genai_audio2video', msr: 'astra_genai_msr' };
    await checkGenaiVideoOptions(tools[operation], args);
    // Upload before the receipt exists: a failed upload leaves nothing to recover and the call can simply run again.
    // The fingerprint stays on the request as written, so a resumed receipt still matches.
    const submitted = await prepareGenaiSources(body);
    const track = body.input?.audio?.url;
    const wav = track?.startsWith('data:audio/wav;base64,') ? Buffer.from(track.slice('data:audio/wav;base64,'.length), 'base64') : undefined;
    const receipt = { version: 1, baseUrl: astraGenaiBaseUrl(), operation, fingerprint, videoPath, expected: msrOutputContract(operation, args), status: 'submitting',
        ...(wav ? { conditioningAudioSha256: createHash('sha256').update(wav).digest('hex') } : {}) };
    signal?.throwIfAborted();
    if (!claimReceipt(receiptPath, receipt))
        return followSubmission();
    let response;
    try {
        try {
            response = await requestGenai('POST', GENERATIONS_ROUTE, submitted, SUBMIT_TIMEOUT_MS, undefined, signal);
        }
        catch (error) {
            // The gateway no longer knows an uploaded id (expired, restarted). That refusal created no job: upload again and resubmit once.
            if (!JSON.stringify(submitted).includes(GENAI_FILE_SCHEME) || !(error instanceof GenaiRequestError && [400, 422].includes(error.httpStatus) && GENAI_FILE_GONE.test(error.message)))
                throw error;
            forgetGenaiUploads();
            let again;
            try {
                again = await prepareGenaiSources(body);
            }
            catch (uploadError) {
                fs.rmSync(receiptPath, { force: true });
                throw uploadError;
            }
            response = await requestGenai('POST', GENERATIONS_ROUTE, again, SUBMIT_TIMEOUT_MS, undefined, signal);
        }
    }
    catch (error) {
        // An explicit rejection created no job; free the output name so a corrected request can retry it.
        if (error instanceof GenaiSubmissionCancelled || (error instanceof GenaiRequestError && error.terminal))
            fs.rmSync(receiptPath, { force: true });
        throw error;
    }
    const jobId = accepted(response);
    atomicJson(receiptPath, { ...receipt, jobId, status: 'submitted' });
    recordVideoSubmission(jobId);
    return finish();
}
/** Verify a local H3 544p draft/extend receipt before using it as an extend_544 parent. */
export function resolveH3ExtendParent(receiptPath) {
    const resolved = path.resolve(receiptPath);
    if (!fs.existsSync(resolved))
        throw new Error('extend_parent_missing: parent H3 receipt not found at ' + resolved);
    const parent = receiptSchema.parse(JSON.parse(fs.readFileSync(resolved, 'utf8')));
    if (parent.baseUrl !== astraGenaiBaseUrl() || parent.model !== H3_VIDEO_MODEL ||
        parent.h3Stage !== 0 || !['scene', 'reference2video', 'extend'].includes(parent.operation) ||
        parent.status !== 'completed' || !parent.jobId || !H3_GENERATION_ID_RE.test(parent.jobId) ||
        !parent.native?.width || !parent.native?.height || !parent.expected?.frames || !parent.native?.frames) {
        throw new Error('extend_parent_invalid: H3 extend requires a completed 544p H3 draft or extend receipt from this gateway.');
    }
    const size = parent.native.width + 'x' + parent.native.height;
    if (!H3_DRAFT_SIZES.includes(size)) {
        throw new Error('extend_parent_invalid: parent H3 draft canvas must be 960x544 or 544x960.');
    }
    if (!fs.existsSync(parent.videoPath) || !parent.sha256 ||
        createHash('sha256').update(fs.readFileSync(parent.videoPath)).digest('hex') !== parent.sha256) {
        throw new Error('extend_parent_changed: parent H3 clip is missing or its bytes differ from its receipt.');
    }
    if (parent.expected.frames !== parent.native.frames) {
        throw new Error(`extend_parent_tail_trimmed: parent clip was trimmed to ${parent.expected.frames} of ${parent.native.frames} native frames; extend_544 continues from the untrimmed checkpoint tail and would jump.`);
    }
    return {
        generationId: parent.jobId,
        width: parent.native.width,
        height: parent.native.height,
        videoPath: fs.realpathSync(parent.videoPath),
        sha256: parent.sha256,
        receiptPath: fs.realpathSync(resolved),
        receipt: parent,
    };
}
export function localGenaiSceneBody(args) {
    if (args.sourceVideoPath || args.extendReceiptPath || args.extendGenerationId)
        requireH3Origin();
    const extendParentId = args.extendReceiptPath ? resolveH3ExtendParent(args.extendReceiptPath).generationId : args.extendGenerationId;
    return genaiSceneBody(args, (file, kind) => {
        if (kind === 'image')
            return genaiSourceUri(undefined, file);
        if (kind === 'audio')
            return genaiAudioUri(undefined, file);
        if (fs.statSync(file).size > UPLOAD_MAX_BYTES)
            throw new Error('genai_edit_source: the uploaded MP4 must fit 32 MiB.');
        const bytes = fs.readFileSync(file);
        if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp')
            throw new Error('genai_edit_source: provide a local MP4 video for ' + path.basename(file));
        return 'data:video/mp4;base64,' + bytes.toString('base64');
    }, extendParentId);
}
/** One storyboard scene, H3 long-take extend, or explicit source edit per job. The exact body is kept beside the receipt and travels with an X-Request-Id
 * derived from it, so a lost response is recovered by replaying it (see `replayScene`). */
async function generateGenaiScene(args, signal, polling = {}) {
    requireAstraGenaiKey();
    if (args.model === 'minimax-h3')
        requireH3Origin();
    const isExtend = Boolean(args.extendReceiptPath || args.extendGenerationId);
    const extendParent = args.extendReceiptPath ? resolveH3ExtendParent(args.extendReceiptPath) : undefined;
    const extendParentId = extendParent?.generationId ?? args.extendGenerationId;
    if (extendParent && `${extendParent.width}x${extendParent.height}` !== args.resolution) {
        throw new Error(`genai_extend_resolution: parent receipt canvas is ${extendParent.width}x${extendParent.height}; request expects ${args.resolution}`);
    }
    checkSceneVoices(args);
    const local = localGenaiSceneBody(args);
    const fingerprint = createHash('sha256').update(JSON.stringify(local)).digest('hex');
    const videoPath = resolveOutputFile(args.outputPath || process.cwd(), args.filename || `genai-${Date.now()}.mp4`, 'video');
    const receiptPath = videoPath + '.astra-genai.json';
    const expected = msrOutputContract('scene', args);
    const finish = async () => {
        const result = await pollGenaiJob(() => getGenaiVideoStatus({ receiptPath, download: true, signal, onJobCompleted: polling.onJobCompleted }, expected), `GenAI scene is still pending; recover using receiptPath ${receiptPath}, never resubmit.`, signal, polling.statusRetries ?? (args.model === 'minimax-h3' ? H3_STATUS_RETRIES : undefined));
        return { ...result, receiptPath };
    };
    if (fs.existsSync(receiptPath)) {
        const previous = receiptSchema.parse(JSON.parse(fs.readFileSync(receiptPath, 'utf8')));
        if (previous.baseUrl !== astraGenaiBaseUrl() || previous.operation !== local.mode || previous.fingerprint !== fingerprint || previous.videoPath !== videoPath)
            throw new Error('GenAI output receipt conflicts with this request; use a distinct output path.');
        return finish();
    }
    if (fs.existsSync(videoPath))
        throw new Error('GenAI output already exists');
    requireEpisodeDispatch('video', videoPath, args);
    if (isExtend)
        await assertH3ExtendAvailable();
    // The gateway compiles the scene once more; a scene whose labels, length or cuts moved since planning is not submitted.
    // Nothing exists yet, so any failure here closes the request without a job.
    let submitted;
    try {
        submitted = await prepareGenaiSources(local);
        checkSceneValidation(args, await requestGenai('POST', GENERATIONS_ROUTE + '/validate', submitted, 120_000), isExtend && extendParentId ? { generationId: extendParentId, width: extendParent?.width, height: extendParent?.height } : undefined);
    }
    catch (error) {
        throw new GenaiRequestError((error instanceof Error ? error.message : String(error)) + '; no generation was requested', true, error instanceof GenaiRequestError ? error.httpStatus : 422);
    }
    await withSceneSubmission(receiptPath, async () => {
        signal?.throwIfAborted();
        const requestPath = `${videoPath}.${randomUUID()}.generation.json`;
        fs.writeFileSync(requestPath, JSON.stringify(submitted), { flag: 'wx', mode: 0o600 });
        // The ID names this output as well as the body. The gateway ties an ID to its first job even after that job fails, so a
        // new plan of the same scene (a retry, under a new request and filename) must not share it.
        const requestId = (isExtend ? 'extend-' : 'scene-') + createHash('sha256').update(fingerprint + '\n' + videoPath).digest('hex');
        const native = sceneNativeContract(args);
        const receipt = { version: 1, baseUrl: astraGenaiBaseUrl(), operation: local.mode, fingerprint, videoPath, expected,
            ...(args.model === 'minimax-h3' ? { model: args.model, ...(args.sourceVideoPath ? {} : { h3Stage: 0 }) } : {}),
            ...(isExtend && extendParentId ? { sourceJobId: extendParentId, overlapFrames: H3_EXTEND_OVERLAP_FRAMES, untrimmedFrames: native.frames + H3_EXTEND_OVERLAP_FRAMES } : {}),
            native, requestId, requestPath, submittedAt: new Date().toISOString(), status: 'submitting' };
        if (!claimReceipt(receiptPath, receipt)) {
            fs.rmSync(requestPath, { force: true });
            throw new Error('GenAI receipt appeared during validation. Resume the existing submission.');
        }
        let jobId;
        try {
            jobId = accepted(await requestGenai('POST', GENERATIONS_ROUTE, submitted, SUBMIT_TIMEOUT_MS, undefined, signal, requestId));
        }
        catch (error) {
            // An explicit refusal made no job. Anything else leaves the receipt, and video_status replays the same request.
            if (error instanceof GenaiSubmissionCancelled || (error instanceof GenaiRequestError && error.terminal)) {
                fs.rmSync(receiptPath, { force: true });
                fs.rmSync(requestPath, { force: true });
            }
            if (isExtend && error instanceof GenaiRequestError && error.httpStatus === 422 && /checkpoint expired/i.test(error.message)) {
                throw new GenaiRequestError('extend_parent_checkpoint_expired: the parent 544p H3 checkpoint expired on the gateway; regenerate and select a fresh 544p parent take before extending again.', true, 422);
            }
            throw error;
        }
        atomicJson(receiptPath, { ...receipt, jobId, status: 'submitted' });
        recordVideoSubmission(jobId);
    });
    return finish();
}
function requireH3Origin() {
    if (astraGenaiBaseUrl() !== 'https://genai.astravision.co.kr')
        throw new Error('H3 video requires the production GenAI gateway origin.');
}
export const h3UpscaleSchema = z.object({
    receiptPath: z.string().min(1),
    level: z.union([z.literal(1), z.literal(2)]).default(2),
}).strict();
/** Refine the selected take. Intermediate receipts survive a stopped client. */
export async function upscaleH3Video(input) {
    const { receiptPath, level } = h3UpscaleSchema.parse(input);
    requireH3Origin();
    let current = path.resolve(receiptPath);
    let parent = receiptSchema.parse(JSON.parse(fs.readFileSync(current, 'utf8')));
    if (parent.baseUrl !== astraGenaiBaseUrl() || parent.model !== 'minimax-h3' ||
        !['scene', 'reference2video', 'extend', 'h3-upscale'].includes(parent.operation) ||
        !parent.native?.width || !parent.native?.height || !parent.expected?.width || !parent.expected?.height || parent.h3Stage === undefined)
        throw new Error('Use the receipt of a staged H3 scene, extend, or draft_544 reference2video from this gateway.');
    const firstLevel = parent.h3Stage;
    if (firstLevel > level)
        throw new Error('The receipt is already above the requested level.');
    let result = await pollGenaiJob(() => getGenaiVideoStatus({ receiptPath: current, download: true }), 'H3 source is still rendering. Resume with the same source receipt.', undefined, H3_STATUS_RETRIES);
    parent = receiptSchema.parse(JSON.parse(fs.readFileSync(current, 'utf8')));
    for (let next = firstLevel + 1; next <= level; next++) {
        if (parent.status !== 'completed')
            throw new Error('Complete and download the source stage first.');
        const body = { kind: 'video', model: 'minimax-h3', mode: 'upscale',
            input: { generation_id: parent.jobId }, parameters: { level: next } };
        const fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
        const videoPath = parent.videoPath.replace(/\.mp4$/i, '') + '.level' + next + '.mp4';
        current = videoPath + '.astra-genai.json';
        const twice = (media) => ({ ...media, width: media.width * 2, height: media.height * 2 });
        const overlap = parent.overlapFrames ?? 0;
        const untrimmedFrames = parent.untrimmedFrames ?? parent.native.frames;
        const extendSourceJobId = parent.operation === 'extend' ? parent.sourceJobId : parent.extendSourceJobId;
        const expectedNext = twice(parent.expected);
        const nativeNext = { ...twice(parent.native), frames: overlap > 0 ? untrimmedFrames : parent.native.frames };
        const requestPath = current + '.' + fingerprint + '.request.json';
        if (!fs.existsSync(current)) {
            if (fs.existsSync(videoPath))
                throw new Error('H3 upscale output already exists without its receipt.');
            atomicJson(requestPath, body);
            claimReceipt(current, { version: 1, operation: 'h3-upscale', model: 'minimax-h3', h3Stage: next,
                sourceJobId: parent.jobId, baseUrl: parent.baseUrl, videoPath, fingerprint, requestPath,
                submittedSha256: createHash('sha256').update(fs.readFileSync(requestPath, 'utf8')).digest('hex'),
                submittedAt: new Date().toISOString(), requestId: 'h3-upscale-' + fingerprint, status: 'submitting',
                ...(overlap > 0 ? { overlapFrames: overlap, untrimmedFrames, trimStartFrames: overlap } : {}),
                ...(extendSourceJobId ? { extendSourceJobId } : {}),
                expected: expectedNext, native: nativeNext });
        }
        const saved = receiptSchema.parse(JSON.parse(fs.readFileSync(current, 'utf8')));
        if (saved.fingerprint !== fingerprint || saved.sourceJobId !== parent.jobId || saved.baseUrl !== parent.baseUrl ||
            saved.videoPath !== videoPath || saved.h3Stage !== next || saved.operation !== 'h3-upscale' ||
            (saved.overlapFrames ?? 0) !== overlap || (saved.trimStartFrames ?? 0) !== overlap ||
            JSON.stringify(saved.expected) !== JSON.stringify(expectedNext) ||
            JSON.stringify(saved.native) !== JSON.stringify(nativeNext))
            throw new Error('H3 upscale receipt belongs to a different source.');
        result = await pollGenaiJob(() => getGenaiVideoStatus({ receiptPath: current, download: true }), 'H3 upscale is pending. Resume with the same source receipt.', undefined, H3_STATUS_RETRIES);
        parent = receiptSchema.parse(JSON.parse(fs.readFileSync(current, 'utf8')));
    }
    return { status: parent.status, videoPath: parent.videoPath, jobId: parent.jobId, receiptPath: current,
        level: parent.h3Stage, width: parent.expected?.width, height: parent.expected?.height, baseUrl: parent.baseUrl,
        ...(result.storyboardUpdate ? { storyboardUpdate: result.storyboardUpdate } : {}) };
}
/** Resolve a selected standalone take before any platform begins its upload. */
export async function h3UploadPath(videoFilePath, level = 2) {
    const receiptPath = path.resolve(videoFilePath) + '.astra-genai.json';
    if (!fs.existsSync(receiptPath)) {
        const proofFile = path.join(path.dirname(videoFilePath), 'delivery-proof.json');
        if (path.basename(videoFilePath) === 'video.mp4' && fs.existsSync(proofFile)) {
            const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
            if (Array.isArray(proof.h3Sources) && proof.h3Sources.length) {
                if (proof.outputs?.['video.mp4'] !== createHash('sha256').update(fs.readFileSync(videoFilePath)).digest('hex'))
                    throw new Error('The upload master differs from its H3 assembly proof.');
                if (proof.h3Sources.some((s) => ![1, 2].includes(s.level) || s.level < level))
                    throw new Error('Rebuild the upload master with the finished H3 takes from scene-takes.js --for-upload before publishing.');
            }
        }
        return videoFilePath;
    }
    const receipt = receiptSchema.parse(JSON.parse(fs.readFileSync(receiptPath, 'utf8')));
    if (receipt.h3Stage === undefined)
        return videoFilePath;
    if (fs.realpathSync(receipt.videoPath) !== fs.realpathSync(videoFilePath))
        throw new Error('H3 receipt does not belong to the selected upload file.');
    return (await upscaleH3Video({ receiptPath, level: Math.max(level, receipt.h3Stage) })).videoPath;
}
