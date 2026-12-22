/** OpenAI image contracts. The model, route and input roles determine the wire format. */
import { z } from 'zod';
import { GPT_IMAGE_MODELS, GPT_IMAGE_FORMATS, GPT_IMAGE_QUALITIES, gptImageContract } from './image-models.js';
export { generateFromText, generateFromImage } from './openai-transport.js';
export const VALID_GPT_IMAGE_MODELS = GPT_IMAGE_MODELS;
export const VALID_GPT_IMAGE_QUALITIES = GPT_IMAGE_QUALITIES;
export const VALID_GPT_IMAGE_FORMATS = GPT_IMAGE_FORMATS;
export const VALID_GPT_IMAGE_BACKGROUNDS = ['opaque', 'transparent', 'auto'];
export const VALID_GPT_IMAGE_INPUT_MIME = ['image/png', 'image/jpeg', 'image/webp'];
export const VALID_GPT_IMAGE_INPUT_FIDELITY = ['high', 'low'];
export const GPT_IMAGE_SIZE_PRESETS = ['auto', '1024x1024', '1536x1024', '1024x1536'];
const locator = z.object({
    kind: z.enum(['path', 'dataUrl', 'fileId']),
    value: z.string().min(1),
}).strict();
const source = locator.extend({ role: z.enum(['target', 'guide', 'reference']) });
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
const turn = z.discriminatedUnion('kind', [
    z.object({ kind: z.enum(['save', 'capture']) }).strict(),
    z.object({ kind: z.enum(['stored', 'state', 'response', 'item']), requestId: id, index: z.number().int().min(0).max(9) }).strict(),
]);
const responseOptions = z.object({
    model: id.refine(m => !m.startsWith('gpt-image-'), 'Choose a mainline model for Responses'),
    action: z.enum(['auto', 'generate', 'edit']), store: z.boolean(), maxOutputTokens: z.number().int().positive(),
}).strict();
export const openaiFrameOptions = z.object({
    quality: z.enum(GPT_IMAGE_QUALITIES).optional(),
    complexity: z.enum(['low', 'medium', 'high']).optional(),
    moderation: z.enum(['auto', 'low']).optional(),
    n: z.number().int().min(1).max(10).optional(),
    mask: locator.optional(), markup: locator.optional(),
    api: z.enum(['images', 'responses']).optional(), responses: responseOptions.optional(),
    mode: z.enum(['sync', 'batch', 'background']).optional(),
    stream: z.boolean().optional(), partialImages: z.number().int().min(0).max(3).optional(),
}).strict();
const common = openaiFrameOptions.omit({ mask: true, markup: true }).extend({
    model: z.enum(GPT_IMAGE_MODELS).default('gpt-image-2'),
    prompt: z.string().regex(/\S/).refine(p => Array.from(p).length <= 32000, 'image_prompt_too_long'),
    api: z.enum(['images', 'responses']).default('images'),
    mode: z.enum(['sync', 'batch', 'background']).default('sync'),
    encoding: z.enum(['multipart', 'json']).optional(),
    size: z.string().regex(/^(auto|[1-9]\d{0,3}x[1-9]\d{0,3})$/).default('auto'),
    quality: z.enum(GPT_IMAGE_QUALITIES).default('auto'),
    background: z.enum(VALID_GPT_IMAGE_BACKGROUNDS).default('opaque'),
    outputFormat: z.enum(GPT_IMAGE_FORMATS).default('png'),
    outputCompression: z.number().int().min(0).max(100).optional(),
    n: z.number().int().min(1).max(10).default(1),
    frameCount: z.number().int().min(2).max(16).optional(),
    frameDurationMs: z.number().int().min(20).max(2000).optional(),
    svg: z.object({ model: id, reasoning: z.object({ effort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']) }).strict().optional() }).strict().optional(),
    continuation: turn.optional(), savePath: z.string().min(1).optional(),
});
const editing = common.extend({
    sources: z.array(source).min(1).max(16).optional(),
    sourceImagesBase64: z.array(z.string().min(1)).min(1).max(16).optional(),
    sourceMimeType: z.enum(VALID_GPT_IMAGE_INPUT_MIME).optional(),
    maskBase64: z.string().min(1).optional(), mask: locator.optional(), markup: locator.optional(),
    inputFidelity: z.enum(VALID_GPT_IMAGE_INPUT_FIDELITY).optional(),
});
function validate(a, edit, ctx) {
    const c = gptImageContract(a.model);
    const issue = (key, why) => ctx.addIssue({ code: 'custom', path: [key], message: why });
    const gif = a.outputFormat === 'gif', svg = a.outputFormat === 'svg', responses = a.api === 'responses';
    const kind = a.continuation?.kind;
    const mask = a.mask || a.maskBase64;
    const sources = a.sources ?? [];
    const count = sources.length + (a.sourceImagesBase64?.length ?? 0);
    const special = 'formats' in c;
    if (special && !c.qualities.includes(a.quality))
        issue('quality', 'Unsupported quality for the selected model');
    if (special && !c.formats.includes(a.outputFormat))
        issue('outputFormat', 'Unsupported format for the selected model');
    if (a.complexity && !(special && c.complexity))
        issue('complexity', 'Requires GPT Image 2.6');
    if (a.markup && !(special && c.markup))
        issue('markup', 'Requires GPT Image 2.5 or 2.6');
    if (a.inputFidelity && !c.fidelity.includes(a.inputFidelity))
        issue('inputFidelity', 'Omit inputFidelity on GPT Image 2 and later');
    if (a.size !== 'auto') {
        const [w, h] = a.size.split('x').map(Number);
        if ((!c.flexibleSize && !GPT_IMAGE_SIZE_PRESETS.some(size => size === a.size)) || w % 16 || h % 16 ||
            Math.max(w, h) > 3840 || (!gif && (w * h < 655360 || w * h > 8294400 || Math.max(w, h) > 3 * Math.min(w, h))))
            issue('size', 'Use multiples of 16, up to 3840 per edge. Stills need 655360–8294400 pixels and an aspect within 1:3–3:1.');
    }
    if (a.background === 'transparent' && !['png', 'webp'].includes(a.outputFormat))
        issue('background', 'Use PNG or WebP for transparency');
    if (a.outputCompression !== undefined && !['jpeg', 'webp'].includes(a.outputFormat))
        issue('outputCompression', 'Only JPEG and WebP support compression');
    if (a.partialImages && !a.stream)
        issue('partialImages', 'Streaming is required');
    if (a.svg && !svg)
        issue('svg', 'Choose SVG output');
    if (svg && (a.stream || a.partialImages || a.n !== 1))
        issue('svg', 'Request a single non-streamed SVG');
    if (!gif && (a.frameCount || a.frameDurationMs))
        issue('frameCount', 'Only GIF accepts timing and frame controls');
    if (gif && (mask || a.partialImages || (a.stream && !responses)))
        issue('outputFormat', 'GIF cannot use masks, partial images or direct streaming');
    if (a.sources && a.sourceImagesBase64 || a.sourceMimeType && !a.sourceImagesBase64)
        issue('sources', 'Choose one source representation');
    if (a.mask && a.maskBase64 || mask && a.markup)
        issue('mask', 'Choose one mask or markup');
    if (sources.slice(1).some(s => s.role === 'target') || ((mask || a.markup) && (sources[0]?.role !== 'target' && !a.sourceImagesBase64)))
        issue('sources', 'The first image must be the only edit target');
    if (edit && !count && !['stored', 'state', 'response', 'item'].includes(kind || ''))
        issue('sources', 'Supply images or a previous edit');
    if (responses !== !!a.responses || (responses && (a.markup || a.n !== 1 || a.mode === 'batch' || (edit ? a.responses?.action !== 'edit' : a.responses?.action === 'edit'))))
        issue('responses', 'Use one matching Responses tool call without markup or Batch');
    if (a.mode === 'background' && !responses)
        issue('mode', 'Background requires Responses');
    if (a.mode === 'batch' && (!(special && c.batch) || a.stream || kind))
        issue('mode', 'Batch needs an eligible independent non-streaming request');
    if (kind && (responses !== ['response', 'item'].includes(kind) || (!edit && kind !== 'capture')))
        issue('continuation', 'Wrong continuation protocol');
    if (kind === 'save' || kind === 'stored') {
        if (!(special && c.stored) || (kind === 'stored' && count) || a.n !== 1 || a.stream || svg || gif)
            issue('continuation', 'Use a single eligible JSON edit. Omit images on a stored follow-up.');
    }
    if (kind === 'capture' || kind === 'state') {
        if (!(special && c.encrypted) || svg || gif || a.n !== 1 || a.stream || mask || a.markup || count > 2 ||
            kind === 'state' && (count > 1 || (count && sources[0]?.role !== 'reference')))
            issue('continuation', 'Encrypted state requires one unchanged result and at most one added reference');
    }
    if (a.encoding === 'multipart' && (!edit || responses || a.mode === 'batch' || kind === 'stored' || kind === 'save' ||
        [...sources, a.mask, a.markup].some(l => l?.kind === 'fileId')))
        issue('encoding', 'This combination requires JSON');
}
export const text2ImageSchema = common.superRefine((a, ctx) => validate(a, false, ctx));
export const img2ImgSchema = editing.superRefine((a, ctx) => validate(a, true, ctx));
