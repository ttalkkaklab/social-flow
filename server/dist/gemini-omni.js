import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { completeVideo, inspectMedia } from './video-probe.js';
import { z } from 'zod';
import { bareFilenameSchema } from './media-utils.js';
import { imageMetadata } from './image-media.js';
import { GEMINI_INLINE_LIMIT, geminiInlineBytes, geminiInputs, geminiJson, geminiOutput, geminiRequest, geminiInteraction, geminiUsageUsd, uploadGeminiFile } from './gemini-media.js';
import { runVendorJob } from './vendor-video.js';
import { requireGeminiKey } from './config.js';
export const OMNI_MODEL = 'gemini-omni-1.2-flash';
const resolutions = ['360p', '720p', '1080p', '4k'];
const ratios = ['16:9', '9:16'];
export const OMNI_IMAGES = 6;
export const OMNI_VIDEOS = 3;
export const OMNI_VIDEO_UPLOAD_THRESHOLD = 4 * 1024 * 1024;
export const omniSeconds = (args) => Array.from({ length: args.lastImagePath ? 8 : 13 }, (_, i) => i + 3);
export const OMNI_RATES = { input: 1.5, text: 9, media: 12 };
export const OMNI_CONSTRAINTS = { [OMNI_MODEL]: {
        resolutions, operations: ['text', 'image', 'reference', 'extend'], aspectRatios: ratios, durationSeconds: omniSeconds({}),
        interpolationSeconds: omniSeconds({ lastImagePath: true }), extensionSeconds: omniSeconds({ lastImagePath: true }),
        fps: 24, maxReferenceImages: OMNI_IMAGES, maxReferenceVideos: OMNI_VIDEOS, maxReferenceVideoSeconds: 3,
        nativeAudio: true, voiceReference: false, rates: OMNI_RATES,
    } };
const omniFields = {
    model: z.literal(OMNI_MODEL).default(OMNI_MODEL), prompt: z.string().trim().min(1),
    resolution: z.enum(resolutions).default('720p'), aspectRatio: z.enum(ratios).default('16:9'),
    durationSeconds: z.number().int().min(3).max(15).default(10),
    generateAudio: z.literal(true).default(true).describe('Omni always generates native audio. Describe silence in the prompt.'),
    filename: bareFilenameSchema('video').refine(name => /\.mp4$/i.test(name), 'Use an MP4 filename').optional(), outputPath: z.string().optional(),
};
export const omniTextSchema = z.object(omniFields).strict();
export const omniImageSchema = z.object({ ...omniFields, sourceImagePath: z.string().min(1), lastImagePath: z.string().min(1).optional() })
    .strict().refine(args => !args.lastImagePath || args.durationSeconds <= 10, 'First and last frames support at most 10 seconds');
export const omniReferenceSchema = z.object({
    ...omniFields,
    referenceImagePaths: z.array(z.string().min(1)).max(OMNI_IMAGES).optional(),
    referenceVideoPaths: z.array(z.string().min(1)).max(OMNI_VIDEOS).optional(),
}).strict().superRefine((args, ctx) => {
    const images = args.referenceImagePaths?.length ?? 0;
    const videos = args.referenceVideoPaths?.length ?? 0;
    if (!images && !videos)
        ctx.addIssue({ code: 'custom', path: ['referenceImagePaths'], message: 'Provide at least one reference image or reference video' });
    if (videos > 1 && args.durationSeconds > 10)
        ctx.addIssue({ code: 'custom', path: ['referenceVideoPaths'], message: 'Durations above 10 seconds accept at most 1 reference video' });
});
export const omniExtendSchema = z.object({
    ...omniFields,
    durationSeconds: z.number().int().min(3).max(10).default(8),
    sourceVideoPath: z.string().min(1),
}).strict();
function probeOmniMp4(file, maxSeconds, label) {
    if (!/\.mp4$/i.test(file))
        throw new Error(label + ' requires an MP4 file');
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'format=duration,format_name', '-of', 'json', file], { encoding: 'utf8', timeout: 15000 }));
    const duration = Number(probe.format?.duration);
    if (!probe.format?.format_name?.split(',').includes('mp4') || !(duration > 0 && duration <= maxSeconds + 0.1))
        throw new Error(label + ' requires an MP4 up to ' + maxSeconds + ' seconds');
}
function videoPart(file, uploaded, allowOversized = false) {
    const uri = uploaded?.get(file);
    if (uri)
        return { type: 'video', mime_type: 'video/mp4', uri };
    if (allowOversized)
        return { type: 'video', mime_type: 'video/mp4', data: '' };
    return { type: 'video', mime_type: 'video/mp4', data: readFileSync(file).toString('base64') };
}
function imageParts(files, uploaded, allowOversized = false) {
    if (!allowOversized)
        return geminiInputs(files, undefined, uploaded);
    return files.map(file => {
        const uri = uploaded?.get(file);
        const mime_type = imageMetadata(readFileSync(file)).mimeType;
        return uri ? { type: 'image', mime_type, uri } : { type: 'image', mime_type, data: '' };
    });
}
export function buildOmniBody(args, uploaded, allowOversized = false) {
    let task;
    let input;
    if ('sourceVideoPath' in args) {
        probeOmniMp4(args.sourceVideoPath, 30, 'Gemini Omni video extension');
        task = 'extend';
        input = [videoPart(args.sourceVideoPath, uploaded, allowOversized), { type: 'text', text: args.prompt }];
    }
    else if ('referenceImagePaths' in args || 'referenceVideoPaths' in args) {
        const images = args.referenceImagePaths ?? [];
        const videos = args.referenceVideoPaths ?? [];
        for (const file of videos)
            probeOmniMp4(file, 3, 'Gemini Omni reference video');
        task = 'reference_to_video';
        input = [
            ...imageParts(images, uploaded, allowOversized),
            ...videos.map(file => videoPart(file, uploaded, allowOversized)),
            { type: 'text', text: args.prompt },
        ];
    }
    else if ('sourceImagePath' in args) {
        const files = [args.sourceImagePath, ...(args.lastImagePath ? [args.lastImagePath] : [])];
        // Two inputs can mean interpolation or two independent subjects. Preserve the approved operation explicitly.
        task = 'image_to_video';
        input = [...imageParts(files, uploaded, allowOversized), { type: 'text', text: args.prompt }];
    }
    else {
        task = 'text_to_video';
        input = [{ type: 'text', text: args.prompt }];
    }
    return { model: args.model, background: true, store: true, input,
        generation_config: { video_config: { task } },
        response_format: { type: 'video', delivery: 'uri', resolution: args.resolution, duration: args.durationSeconds + 's', aspect_ratio: args.aspectRatio } };
}
export function omniPreflight(args) {
    buildOmniBody(args, undefined, true);
}
async function resolveOmniUploads(args) {
    const uploaded = new Map();
    const images = 'referenceImagePaths' in args ? (args.referenceImagePaths ?? []) :
        'sourceImagePath' in args ? [args.sourceImagePath, ...(args.lastImagePath ? [args.lastImagePath] : [])] : [];
    const videos = 'sourceVideoPath' in args ? [args.sourceVideoPath] :
        'referenceVideoPaths' in args ? (args.referenceVideoPaths ?? []) : [];
    const all = [...images, ...videos];
    if (!all.length)
        return uploaded;
    const oversized = geminiInlineBytes(all, args.prompt) > GEMINI_INLINE_LIMIT;
    for (const file of videos) {
        if (oversized || statSync(file).size > OMNI_VIDEO_UPLOAD_THRESHOLD) {
            const res = await uploadGeminiFile(file, 'video/mp4');
            uploaded.set(file, res.uri);
        }
    }
    if (oversized) {
        for (const file of images) {
            const mimeType = imageMetadata(readFileSync(file)).mimeType;
            const res = await uploadGeminiFile(file, mimeType);
            uploaded.set(file, res.uri);
        }
    }
    return uploaded;
}
export async function verifyOmniVideo(file) {
    completeVideo(await inspectMedia(file, 'Gemini Omni', true), 'Gemini Omni');
}
async function readVideo(uri) {
    const match = /^(?:https:\/\/generativelanguage\.googleapis\.com\/v1beta\/)?files\/([a-zA-Z0-9_-]+)(?::download)?(?:\?alt=media)?$/.exec(uri);
    if (!match)
        throw new Error('Unexpected Gemini Files URI');
    const resource = 'files/' + match[1];
    const file = await (await geminiRequest(resource)).json();
    if (file.state === 'PROCESSING')
        return;
    if (file.state === 'FAILED')
        return 'failed';
    if (file.state !== 'ACTIVE')
        throw new Error('Gemini file unavailable: ' + file.state);
    return Buffer.from(await (await geminiRequest(resource + ':download?alt=media')).arrayBuffer());
}
export async function pollOmni(id, prompt) {
    const response = await geminiRequest('interactions/' + encodeURIComponent(id));
    const result = geminiInteraction.parse(await response.json());
    if (result.id !== id || result.model && result.model !== OMNI_MODEL)
        throw new Error('Gemini interaction mismatch');
    if (['queued', 'in_progress'].includes(result.status))
        return { state: 'running' };
    if (['failed', 'cancelled', 'canceled'].includes(result.status))
        return { state: 'failed', error: 'Gemini interaction ' + result.status };
    if (result.status !== 'completed')
        throw new Error('Unexpected Gemini status: ' + result.status);
    let part;
    try {
        part = geminiOutput(result, 'video');
    }
    catch {
        return { state: 'failed', error: 'Gemini completed without one video output' };
    }
    const bytes = part.data ? Buffer.from(part.data, 'base64') : await readVideo(part.uri ?? '');
    if (bytes === 'failed')
        return { state: 'failed', error: 'Gemini file processing failed' };
    if (!bytes)
        return { state: 'running' };
    if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp')
        throw new Error('Invalid Gemini MP4');
    return { state: 'done', bytes, meta: { model: OMNI_MODEL, sha256: createHash('sha256').update(bytes).digest('hex'),
            promptSha256: prompt && createHash('sha256').update(prompt).digest('hex'), usage: result.usage, usageUsd: geminiUsageUsd(result.usage, 'video', OMNI_RATES) } };
}
export async function generateOmni(args) {
    let body;
    try {
        requireGeminiKey();
        omniPreflight(args);
        const uploaded = await resolveOmniUploads(args);
        body = geminiJson(buildOmniBody(args, uploaded));
    }
    catch (error) {
        return { success: false, terminal: true, error: String(error) };
    }
    return runVendorJob({ vendor: 'Gemini Omni', verify: verifyOmniVideo, outputPath: args.outputPath ?? process.cwd(), filename: args.filename ?? 'omni-' + Date.now() + '.mp4',
        submit: async () => {
            const response = await geminiRequest('interactions', body);
            return z.object({ id: z.string().min(1) }).parse(await response.json()).id;
        }, poll: id => pollOmni(id, args.prompt) });
}
