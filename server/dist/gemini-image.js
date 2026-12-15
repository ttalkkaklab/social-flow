import { randomUUID as imageNonce } from 'node:crypto';
import { existsSync, linkSync, rmSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { bareFilenameSchema, resolveOutputFile } from './media-utils.js';
import { imageMetadata, readImageMetadata, verifyImageFile } from './image-media.js';
import { geminiInputs, geminiJson, geminiOutput, geminiRequest, geminiInteraction } from './gemini-media.js';
import { VendorHttpError } from './vendor-video.js';
export const GEMINI_IMAGE_MODELS = ['gemini-nano-banana-3', 'gemini-nano-banana-2.1', 'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image', 'gemini-3-pro-image'];
const [banana3, banana21, flash, lite, pro] = GEMINI_IMAGE_MODELS;
const ratios = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const wide = [...ratios, '1:4', '4:1', '1:8', '8:1'];
const banana = { ratios: wide, referenceImages: 14, rates: { input: 1.5, text: 7.5, media: 30 }, outputTokens: { '1K': 1120, '2K': 1680, '4K': 3780 } };
export const GEMINI_IMAGE_SPECS = {
    [banana3]: { ...banana, outputTokens: { ...banana.outputTokens, '8K': 11340 }, background: true, upscale: true },
    [banana21]: banana,
    [flash]: { ratios: wide, referenceImages: 14, rates: { input: 0.5, text: 3, media: 60 }, outputTokens: { '512px': 747, '1K': 1120, '2K': 1680, '4K': 2520 } },
    // The Lite adapter limits edits to one source. Google recommends other models for fusion.
    [lite]: { ratios, referenceImages: 1, rates: { input: 0.25, text: 1.5, media: 30 }, outputTokens: { '1K': 1120 } },
    [pro]: { ratios, referenceImages: 14, rates: { input: 2, text: 12, media: 120 }, outputTokens: { '1K': 1120, '2K': 1120, '4K': 2000 } },
};
const geminiImageFields = {
    model: z.enum(GEMINI_IMAGE_MODELS).default(banana3),
    imageSize: z.enum(['512px', '1K', '2K', '4K', '8K']).default('1K'),
    aspectRatio: z.enum(wide).optional(), background: z.enum(['auto', 'transparent', 'opaque']).optional(),
    outputPath: z.string().optional(), filename: bareFilenameSchema('image').refine(name => /\.png$/i.test(name), 'Use a PNG filename').optional(),
};
const geminiPrompt = z.string().trim().min(1);
const geminiTextFields = z.object({ ...geminiImageFields, prompt: geminiPrompt }).strict();
const geminiEditFields = z.object({ ...geminiImageFields, prompt: geminiPrompt.optional(), imagePath: z.string().min(1),
    refImagePaths: z.array(z.string().min(1)).max(13).optional(),
    upscale: z.boolean().optional().describe('Nano Banana 3 only. One source, no prompt or aspect ratio, 2K/4K/8K.') }).strict();
function checkGeminiImage(args, ctx) {
    const spec = GEMINI_IMAGE_SPECS[args.model];
    const invalid = (key) => ctx.addIssue({ code: 'custom', path: [key], message: 'Unsupported ' + key + ' for ' + args.model });
    if (!spec.outputTokens[args.imageSize])
        invalid('imageSize');
    if (args.aspectRatio && !spec.ratios.includes(args.aspectRatio))
        invalid('aspectRatio');
    if (args.background && !spec.background)
        invalid('background');
    if ('imagePath' in args) {
        if ((args.refImagePaths?.length ?? 0) + 1 > spec.referenceImages)
            invalid('refImagePaths');
        if (args.upscale) {
            if (!spec.upscale || args.prompt || args.refImagePaths?.length || args.aspectRatio || args.background ||
                !['2K', '4K', '8K'].includes(args.imageSize))
                invalid('upscale');
        }
        else if (!args.prompt)
            invalid('prompt');
    }
}
export const geminiImageSchema = geminiTextFields.superRefine(checkGeminiImage);
export const geminiEditSchema = geminiEditFields.superRefine(checkGeminiImage);
export function geminiAspectRatio(width, height, model) {
    const distance = (ratio) => {
        const [w, h] = ratio.split(':').map(Number);
        return Math.abs(Math.log(width * h / (height * w)));
    };
    return GEMINI_IMAGE_SPECS[model].ratios.reduce((best, r) => distance(r) < distance(best) ? r : best);
}
export function buildGeminiImageBody(args) {
    const files = 'imagePath' in args ? [args.imagePath, ...(args.refImagePaths ?? [])] : [];
    const upscale = 'upscale' in args && args.upscale;
    if (upscale) {
        const { width: w, height: h } = readImageMetadata(files[0]);
        if (Math.min(w, h) < 16 || Math.max(w, h) > 16384 || w * h > 8192 ** 2 || Math.max(w / h, h / w) > 8 ||
            args.imageSize === '8K' && Math.max(w, h) < 4096 && Math.ceil(w / 32) * Math.ceil(h / 32) <= 2048)
            throw new Error('gemini_upscale_dimensions: unsupported input dimensions for ' + args.imageSize);
    }
    return { model: args.model, store: false, input: geminiInputs(files, args.prompt),
        ...(upscale ? { generation_config: { image_config: { task: 'upscale' } } } : {}),
        response_format: { type: 'image', mime_type: 'image/png', ...(args.model === lite ? {} : { image_size: args.imageSize }),
            ...(args.aspectRatio ? { aspect_ratio: args.aspectRatio } : {}), ...(args.background ? { background: args.background } : {}) } };
}
// Google can omit the interaction ID for inline images requested with store:false.
const imageInteraction = geminiInteraction.partial({ id: true });
export async function generateGeminiImage(args) {
    const file = resolveOutputFile(args.outputPath ?? process.cwd(), args.filename ?? 'gemini-' + Date.now() + '.png', 'image');
    if (existsSync(file))
        throw new Error('image_output_exists: choose a new path');
    const body = geminiJson(buildGeminiImageBody(args));
    let imageReceipt;
    try {
        const response = await geminiRequest('interactions', body);
        const result = imageInteraction.parse(await response.json());
        imageReceipt = { requestId: result.id, model: result.model ?? args.model, usage: result.usage };
        if (result.status !== 'completed' || result.model && result.model !== args.model)
            throw new Error('Unexpected Gemini image result: ' + result.status + ' (' + imageReceipt.model + ')');
        const part = geminiOutput(result, 'image');
        const bytes = Buffer.from(part.data ?? '', 'base64');
        if (imageMetadata(bytes).mimeType !== 'image/png')
            throw new Error('Gemini did not return the requested PNG');
        const temporary = file + '.' + imageNonce() + '.tmp';
        try {
            writeFileSync(temporary, bytes, { flag: 'wx' });
            const output = verifyImageFile(temporary);
            linkSync(temporary, file); // Publish only a decodable image and never replace a racing writer's file.
            return { imageReceipt, content: [{ type: 'text', text: JSON.stringify({ imagePath: file, ...imageReceipt, output }) }] };
        }
        finally {
            rmSync(temporary, { force: true });
        }
    }
    catch (error) {
        return { isError: true, imageReceipt, terminal: !!imageReceipt || error instanceof VendorHttpError && error.terminal,
            content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
    }
}
