import { createHash } from 'node:crypto';
import { completeVideo, inspectMedia } from './video-probe.js';
import { z } from 'zod';
import { bareFilenameSchema } from './media-utils.js';
import { geminiInputs, geminiJson, geminiOutput, geminiRequest, geminiInteraction, geminiUsageUsd } from './gemini-media.js';
import { runVendorJob } from './vendor-video.js';
import { requireGeminiKey } from './config.js';
export const OMNI_MODEL = 'gemini-omni-1.2-flash';
const resolutions = ['360p', '720p', '1080p', '4k'];
const ratios = ['16:9', '9:16'];
export const OMNI_IMAGES = 6;
export const omniSeconds = (args) => Array.from({ length: args.lastImagePath ? 8 : 13 }, (_, i) => i + 3);
export const OMNI_RATES = { input: 1.5, text: 9, media: 12 };
export const OMNI_CONSTRAINTS = { [OMNI_MODEL]: {
        resolutions, operations: ['text', 'image', 'reference'], aspectRatios: ratios, durationSeconds: omniSeconds({}),
        interpolationSeconds: omniSeconds({ lastImagePath: true }), fps: 24, maxReferenceImages: OMNI_IMAGES,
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
export const omniReferenceSchema = z.object({ ...omniFields, referenceImagePaths: z.array(z.string().min(1)).min(1).max(OMNI_IMAGES) }).strict();
export function buildOmniBody(args) {
    const files = 'referenceImagePaths' in args ? args.referenceImagePaths :
        'sourceImagePath' in args ? [args.sourceImagePath, ...(args.lastImagePath ? [args.lastImagePath] : [])] : [];
    // Two inputs can mean interpolation or two independent subjects. Preserve the approved operation explicitly.
    const task = 'referenceImagePaths' in args ? 'reference_to_video' : files.length ? 'image_to_video' : 'text_to_video';
    return { model: args.model, background: true, store: true, input: geminiInputs(files, args.prompt),
        generation_config: { video_config: { task } },
        response_format: { type: 'video', delivery: 'uri', resolution: args.resolution, duration: args.durationSeconds + 's', aspect_ratio: args.aspectRatio } };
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
        body = geminiJson(buildOmniBody(args));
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
