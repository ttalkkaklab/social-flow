import { readFileSync, statSync } from 'node:fs';
import { MIMEType } from 'node:util';
import { z } from 'zod';
import { requireGeminiKey } from './config.js';
import { imageMetadata } from './image-media.js';
import { VendorHttpError } from './vendor-video.js';
const geminiOrigin = 'https://generativelanguage.googleapis.com/v1beta';
const inlineLimit = 20_000_000; // Plugin ceiling for the complete inline JSON request.
export const geminiInteraction = z.object({
    id: z.string().min(1), model: z.string().optional(), status: z.string(),
    usage: z.record(z.unknown()).optional(),
    steps: z.array(z.object({ type: z.string(), content: z.unknown().optional() })).optional(),
});
export function geminiInputs(paths, prompt) {
    let bytes = Buffer.byteLength(prompt ?? '');
    const pictures = paths.map(file => {
        bytes += 4 * Math.ceil(statSync(file).size / 3);
        if (bytes > inlineLimit)
            throw new Error('gemini_input_too_large: reduce inline inputs to fit 20 MB');
        const data = readFileSync(file);
        return { type: 'image', mime_type: imageMetadata(data).mimeType, data: data.toString('base64') };
    });
    return prompt === undefined ? pictures : [...pictures, { type: 'text', text: prompt }];
}
export function geminiJson(body) {
    const json = JSON.stringify(body);
    if (Buffer.byteLength(json) > inlineLimit)
        throw new Error('gemini_input_too_large: reduce inline inputs to fit 20 MB');
    return json;
}
// Never forward the key to a URI supplied by a response, or retry a paid POST.
export async function geminiRequest(resource, body) {
    const key = requireGeminiKey();
    const download = resource.endsWith(':download?alt=media');
    let response = await fetch(geminiOrigin + '/' + resource, {
        method: body ? 'POST' : 'GET', body, redirect: download ? 'manual' : 'error', signal: AbortSignal.timeout(300_000),
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
    });
    // Files can redirect to signed storage. Only the first request carries the API key.
    if (download && [301, 302, 303, 307, 308].includes(response.status)) {
        const target = new URL(response.headers.get('location') ?? '', geminiOrigin);
        if (target.protocol !== 'https:' || target.username || target.password || target.port ||
            !/\.(googleapis|googleusercontent)\.com$/.test(target.hostname))
            throw new Error('Unexpected Gemini download redirect');
        response = await fetch(target, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(300_000) });
    }
    if (!response.ok) {
        const status = response.status;
        const details = await response.json().catch(() => null);
        const message = String(details?.error?.message ?? '').replaceAll(key, '[redacted]').slice(0, 350);
        throw new VendorHttpError('Gemini HTTP ' + status + ': ' + message, status, status >= 400 && status < 500 && ![408, 409, 425, 429].includes(status));
    }
    return response;
}
const geminiPart = z.object({ type: z.string(), mime_type: z.string().optional(), data: z.string().optional(), uri: z.string().optional() });
// Check media-bearing fields before the transport schema drops extra metadata.
function validImagePart(part) {
    if (part.type !== 'image' && part.type !== 'text')
        return false;
    const image = part.type === 'image';
    const mime = image ? 'image/png' : 'text/plain';
    for (const [key, value] of Object.entries(part)) {
        const name = key.replaceAll('_', '').toLowerCase();
        if (name === 'mimetype') {
            try {
                if (typeof value !== 'string' || new MIMEType(value).essence !== mime)
                    return false;
            }
            catch {
                return false;
            }
        }
        if (/^(inline|file|image|audio|video|media|binary|blob)(data|uri|url)?$/.test(name) ||
            name === 'url' || name === 'uri' || (name === 'data' && (!image || key !== 'data')))
            return false;
    }
    return image ? part.text === undefined : typeof part.text === 'string' && part.text.trim().length > 0;
}
const imageOutputPart = z.record(z.unknown()).refine(validImagePart, 'Unexpected Gemini image part').pipe(geminiPart);
export function geminiOutput(result, type) {
    // The request and intermediate thoughts can also contain media. Only model output is deliverable.
    const schema = type === 'image' ? imageOutputPart : geminiPart;
    const outputs = (result.steps ?? []).filter(step => step.type === 'model_output')
        .flatMap(step => z.array(schema).parse(step.content));
    const parts = outputs.filter(item => item.type === type);
    if (parts.length !== 1)
        throw new Error('Expected one Gemini ' + type + ' output, received ' + parts.length);
    return parts[0];
}
/** Standard USD per million tokens. Keep the reservation if the provider omits the modality split. */
export function geminiUsageUsd(usage, type, rates) {
    const count = z.number().int().nonnegative();
    const parsed = z.object({ total_input_tokens: count, total_output_tokens: count, total_thought_tokens: count.default(0),
        output_tokens_by_modality: z.array(z.object({ modality: z.string(), tokens: count })) }).safeParse(usage);
    if (!parsed.success)
        return;
    const u = parsed.data;
    let media = 0, text = 0;
    for (const row of u.output_tokens_by_modality) {
        if (row.modality.toLowerCase() === type)
            media += row.tokens;
        else if (row.modality.toLowerCase() === 'text')
            text += row.tokens;
        else
            return;
    }
    if (!media || media + text !== u.total_output_tokens)
        return;
    return (u.total_input_tokens * rates.input + media * rates.media + (text + u.total_thought_tokens) * rates.text) / 1e6;
}
