import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { MIMEType } from 'node:util';
import { z } from 'zod';
import { requireGeminiKey } from './config.js';
import { imageMetadata } from './image-media.js';
import { VendorHttpError } from './vendor-video.js';
const geminiOrigin = 'https://generativelanguage.googleapis.com/v1beta';
const geminiUploadOrigin = 'https://generativelanguage.googleapis.com/upload/v1beta';
export const GEMINI_INLINE_LIMIT = 20_000_000; // Plugin ceiling for the complete inline JSON request.
export const geminiInteraction = z.object({
    id: z.string().min(1), model: z.string().optional(), status: z.string(),
    usage: z.record(z.unknown()).optional(),
    steps: z.array(z.object({ type: z.string(), content: z.unknown().optional() })).optional(),
});
export function geminiInlineBytes(paths, prompt) {
    let bytes = Buffer.byteLength(prompt ?? '');
    for (const file of paths)
        bytes += 4 * Math.ceil(statSync(file).size / 3);
    return bytes;
}
export function geminiInputs(paths, prompt, uploaded) {
    let bytes = Buffer.byteLength(prompt ?? '');
    const pictures = paths.map(file => {
        const uri = uploaded?.get(file);
        const data = readFileSync(file);
        const mime_type = imageMetadata(data).mimeType;
        if (uri)
            return { type: 'image', mime_type, uri };
        bytes += 4 * Math.ceil(data.length / 3);
        if (bytes > GEMINI_INLINE_LIMIT)
            throw new Error('gemini_input_too_large: reduce inline inputs to fit 20 MB');
        return { type: 'image', mime_type, data: data.toString('base64') };
    });
    return prompt === undefined ? pictures : [...pictures, { type: 'text', text: prompt }];
}
export function geminiJson(body) {
    const json = JSON.stringify(body);
    if (Buffer.byteLength(json) > GEMINI_INLINE_LIMIT)
        throw new Error('gemini_input_too_large: reduce inline inputs to fit 20 MB');
    return json;
}
/** Upload a media file via Gemini Files API resumable upload and wait until ACTIVE. */
export async function uploadGeminiFile(filePath, mimeType) {
    const key = requireGeminiKey();
    const data = readFileSync(filePath);
    const start = await fetch(geminiUploadOrigin + '/files', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120_000),
        headers: {
            'x-goog-api-key': key,
            'Content-Type': 'application/json',
            'X-Goog-Upload-Protocol': 'resumable',
            'X-Goog-Upload-Command': 'start',
            'X-Goog-Upload-Header-Content-Length': String(data.length),
            'X-Goog-Upload-Header-Content-Type': mimeType,
        },
        body: JSON.stringify({ file: { display_name: basename(filePath) } }),
    });
    if (!start.ok) {
        const details = await start.json().catch(() => null);
        const message = String(details?.error?.message ?? '').replaceAll(key, '[redacted]').slice(0, 350);
        throw new VendorHttpError('Gemini Files upload start HTTP ' + start.status + ': ' + message, start.status, start.status >= 400 && start.status < 500 && ![408, 409, 425, 429].includes(start.status));
    }
    const uploadUrl = start.headers.get('x-goog-upload-url') ?? '';
    let parsedUrl;
    try {
        parsedUrl = new URL(uploadUrl);
    }
    catch {
        throw new Error('Unexpected Gemini upload URL');
    }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password || parsedUrl.port ||
        !/\.googleapis\.com$/.test(parsedUrl.hostname))
        throw new Error('Unexpected Gemini upload URL');
    const finish = await fetch(parsedUrl, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(300_000),
        headers: {
            'Content-Length': String(data.length),
            'X-Goog-Upload-Offset': '0',
            'X-Goog-Upload-Command': 'upload, finalize',
        },
        body: data,
    });
    if (!finish.ok) {
        const details = await finish.json().catch(() => null);
        const message = String(details?.error?.message ?? '').replaceAll(key, '[redacted]').slice(0, 350);
        throw new VendorHttpError('Gemini Files upload HTTP ' + finish.status + ': ' + message, finish.status, finish.status >= 400 && finish.status < 500 && ![408, 409, 425, 429].includes(finish.status));
    }
    const uploaded = z.object({
        file: z.object({ name: z.string().min(1), uri: z.string().min(1), state: z.string().optional() }),
    }).parse(await finish.json()).file;
    const match = /^files\/([a-zA-Z0-9_-]+)$/.exec(uploaded.name);
    if (!match)
        throw new Error('Unexpected Gemini Files resource name');
    let state = uploaded.state;
    for (let i = 0; state === 'PROCESSING' && i < 60; i++) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const status = await (await geminiRequest('files/' + match[1])).json();
        state = status.state;
    }
    if (state && state !== 'ACTIVE')
        throw new Error('Gemini uploaded file unavailable: ' + state);
    return { name: uploaded.name, uri: uploaded.uri };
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
    let media = 0, audio = 0, text = 0;
    for (const row of u.output_tokens_by_modality) {
        const modality = row.modality.toLowerCase();
        if (modality === type)
            media += row.tokens;
        else if (type === 'video' && modality === 'audio')
            audio += row.tokens;
        else if (modality === 'text')
            text += row.tokens;
        else
            return;
    }
    if (!media || media + audio + text !== u.total_output_tokens)
        return;
    return (u.total_input_tokens * rates.input + media * rates.media + audio * (rates.audio ?? rates.media) + (text + u.total_thought_tokens) * rates.text) / 1e6;
}
