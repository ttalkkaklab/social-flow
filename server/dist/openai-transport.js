/** Explicit encoders keep JSON edits separate from the SDK's multipart-only helper. */
import { requireOpenAiKey } from './config.js';
import { assertImageModelAvailable } from './image-models.js';
import { z } from 'zod';
const remoteId = z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/);
export const safeId = (x) => remoteId.safeParse(x).data;
const count = z.number().int().nonnegative().safe();
const units = z.object({ image_tokens: count.optional(), text_tokens: count.optional(), cached_tokens: count.optional(), reasoning_tokens: count.optional() });
const usage = z.object({ input_tokens: count.optional(), output_tokens: count.optional(), total_tokens: count.optional(),
    input_tokens_details: units.optional(), output_tokens_details: units.optional() });
const item = z.object({ b64_json: z.string().optional(), encrypted_edit_state: z.string().optional(), revised_prompt: z.string().nullish().transform(v => v ?? undefined) });
const imageResponse = z.object({ model: z.string().optional(), size: z.string().optional(), quality: z.string().optional(),
    output_format: z.string().optional(), usage: usage.optional(), svg_usage: usage.extend({ model: remoteId.optional() }).optional(), data: z.array(item).max(10) });
const response = z.object({ id: remoteId, status: z.string(), usage: usage.optional(), output: z.array(z.unknown()).optional() });
const call = z.object({ type: z.literal('image_generation_call'), status: z.string(), id: remoteId, result: z.string().nullish(),
    action: z.string().nullish(), revised_prompt: z.string().nullish(), output_format: z.string().nullish(), svg_usage: imageResponse.shape.svg_usage });
export const mimeFor = (f) => f === 'svg' ? 'image/svg+xml' : 'image/' + f;
export function sourceList(a) {
    return a.sources ?? (a.sourceImagesBase64 ?? []).map((bytes, i) => ({ role: i ? 'reference' : 'target', kind: 'dataUrl',
        value: 'data:' + (a.sourceMimeType ?? 'image/png') + ';base64,' + bytes }));
}
export function maskOf(a) {
    return a.mask ?? (a.maskBase64 ? { kind: 'dataUrl', value: 'data:image/png;base64,' + a.maskBase64 } : undefined);
}
function ref(l) {
    if (l.kind === 'path')
        throw new Error('image_unresolved_input');
    return l.kind === 'fileId' ? { file_id: l.value } : { image_url: l.value };
}
function putFile(fd, name, l) {
    const match = /^data:image\/(png|webp|jpeg);base64,(.+)$/.exec(l.value);
    if (l.kind !== 'dataUrl' || !match)
        throw new Error('image_multipart_input');
    fd.append(name, new Blob([Buffer.from(match[2], 'base64')], { type: 'image/' + match[1] }), 'input.' + match[1]);
}
export function encodeOpenAI(a, edit, parent = {}) {
    assertImageModelAvailable(a.model);
    const inputs = [...(parent.source ? [parent.source] : []), ...sourceList(a)];
    const mask = maskOf(a);
    const fields = { model: a.model, size: a.size, quality: a.quality, background: a.background, output_format: a.outputFormat };
    for (const [key, value] of Object.entries({ moderation: a.moderation, complexity: a.complexity, output_compression: a.outputCompression,
        partial_images: a.partialImages, frame_count: a.frameCount, frame_duration_ms: a.frameDurationMs, svg: a.svg }))
        if (value !== undefined)
            fields[key] = value;
    if (a.api === 'responses') {
        const r = a.responses;
        const tool = { type: 'image_generation', ...fields, action: r.action, ...(mask ? { input_image_mask: ref(mask) } : {}) };
        const input = [{ role: 'user', content: [{ type: 'input_text', text: a.prompt }, ...inputs.map(l => ({ type: 'input_image', ...ref(l) }))] }];
        if (parent.item)
            input.push({ type: 'item_reference', id: parent.item });
        return { route: '/responses', body: { model: r.model, tools: [tool], input, tool_choice: { type: 'image_generation' }, max_tool_calls: 1,
                max_output_tokens: r.maxOutputTokens, store: r.store, background: a.mode === 'background', stream: a.stream ?? false,
                ...(parent.response ? { previous_response_id: parent.response } : {}) } };
    }
    Object.assign(fields, { prompt: a.prompt, n: a.n, ...(a.stream ? { stream: true } : {}) });
    if (!edit)
        return { route: '/images/generations', body: fields };
    const route = '/images/edits';
    if (parent.state)
        fields.encrypted_edit_state = parent.state;
    if (a.encoding === 'json' || (!a.encoding && (a.sources || a.continuation || a.mode === 'batch'))) {
        return { route, body: { ...fields, store: a.continuation?.kind === 'save' || !!parent.previous,
                ...(parent.previous ? { previous_request_id: parent.previous } : { images: inputs.map(ref) }),
                ...(mask ? { mask: ref(mask) } : {}), ...(a.markup ? { markup: ref(a.markup) } : {}) } };
    }
    const body = new FormData();
    for (const [key, value] of Object.entries(fields))
        if (key !== 'svg')
            body.set(key, String(value));
    if (a.svg)
        body.set('svg[model]', a.svg.model);
    if (a.svg?.reasoning)
        body.set('svg[reasoning][effort]', a.svg.reasoning.effort);
    for (const l of inputs)
        putFile(body, inputs.length === 1 ? 'image' : 'image[]', l);
    if (mask)
        putFile(body, 'mask', mask);
    if (a.markup)
        putFile(body, 'markup', a.markup);
    return { route, body };
}
export class OpenAIError extends Error {
    status;
    id;
    constructor(status, id, code) {
        super('openai_http_' + status + (code ? '_' + code : ''));
        this.status = status;
        this.id = id;
    }
    get terminal() { return this.status >= 400 && this.status < 500 && ![408, 409, 425].includes(this.status); }
}
export function identity() {
    const project = process.env.OPENAI_PROJECT_ID, organization = process.env.OPENAI_ORG_ID;
    if ((project && !safeId(project)) || (organization && !safeId(organization)))
        throw new Error('openai_scope_invalid');
    return { project, organization, origin: 'https://api.openai.com/v1' };
}
/** Only fixed routes and validated resource IDs are supplied by callers. No redirect or implicit retry. */
export async function openaiHttp(route, body, method = body ? 'POST' : 'GET') {
    const { project, organization, origin } = identity();
    const form = body instanceof FormData;
    const res = await fetch(origin + route, { method, redirect: 'error', signal: AbortSignal.timeout(900000),
        headers: { Authorization: 'Bearer ' + requireOpenAiKey(), ...(project ? { 'OpenAI-Project': project } : {}),
            ...(organization ? { 'OpenAI-Organization': organization } : {}), ...(!form && body ? { 'Content-Type': 'application/json' } : {}) },
        body: form ? body : body ? JSON.stringify(body) : undefined });
    if (!res.ok) {
        const error = await boundedText(res, 65536).then(t => JSON.parse(t)).catch(() => null);
        throw new OpenAIError(res.status, safeId(res.headers.get('x-request-id')), safeId(error?.error?.code));
    }
    return res;
}
export async function boundedText(res, limit = 192 * 1024 * 1024) {
    if (!res.body)
        throw new Error('openai_empty_body');
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let length = 0, text = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            return text + decoder.decode();
        if ((length += value.length) > limit) {
            await reader.cancel();
            throw new Error('openai_body_limit');
        }
        text += decoder.decode(value, { stream: true });
    }
}
async function events(res, wire, progress) {
    if (!res.body)
        throw new Error('openai_empty_stream');
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = '', size = 0;
    const data = [], seen = new Set();
    let final, createdId;
    const prefix = wire.route === '/images/edits' ? 'image_edit' : 'image_generation';
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            if ((size += value.length) > 256 * 1024 * 1024)
                throw new Error('openai_stream_limit');
            buffer += decoder.decode(value, { stream: true });
            let split;
            while ((split = /\r?\n\r?\n/.exec(buffer))) {
                const frame = buffer.slice(0, split.index);
                buffer = buffer.slice(split.index + split[0].length);
                const payload = frame.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
                if (!payload || payload === '[DONE]')
                    continue;
                const x = JSON.parse(payload);
                if (wire.route === '/responses' && x.type === 'response.created' && safeId(x.response?.id)) {
                    if (createdId && createdId !== x.response.id)
                        throw new Error('openai_response_id_mismatch');
                    createdId = x.response.id;
                    progress?.({ responseId: createdId });
                }
                if (x.type === 'response.image_generation_call.partial_image' || x.type === prefix + '.partial_image') {
                    const index = x.partial_image_index, key = String(x.item_id ?? '') + ':' + index;
                    if (!Number.isInteger(index) || index < 0 || index > 2 || seen.has(key))
                        continue;
                    seen.add(key);
                    progress?.({ preview: x.partial_image_b64 ?? x.b64_json, index });
                }
                if (wire.route === '/responses' && ['response.completed', 'response.failed', 'response.incomplete'].includes(x.type)) {
                    if (createdId && createdId !== x.response?.id)
                        throw new Error('openai_response_id_mismatch');
                    final = x.response;
                }
                if (wire.route !== '/responses' && x.type === prefix + '.completed') {
                    if (x.event_id && seen.has('event:' + x.event_id))
                        continue;
                    if (x.event_id)
                        seen.add('event:' + x.event_id);
                    if (data.length >= 10)
                        throw new Error('openai_output_limit');
                    data.push({ b64_json: x.b64_json, encrypted_edit_state: x.encrypted_edit_state, revised_prompt: x.revised_prompt });
                    final = { ...x, data, ...(data.length > 1 ? { usage: undefined } : {}) };
                }
                if (x.type === 'error')
                    throw new Error('openai_stream_error');
            }
        }
    }
    finally {
        await reader.cancel().catch(() => { });
    }
    if (!final)
        throw new Error('openai_stream_interrupted');
    return final;
}
function base(a, requestId) {
    return { success: false, base64: '', mimeType: mimeFor(a.outputFormat), prompt: a.prompt, model: a.model, requestId };
}
export function decodeReply(a, raw, requestId) {
    const r = base(a, requestId);
    r.terminal = true;
    if (a.api === 'responses') {
        const v = response.parse(raw);
        r.responseId = v.id;
        r.usage = v.usage;
        if (['queued', 'in_progress'].includes(v.status))
            return { ...r, pending: true, terminal: false };
        const calls = (v.output ?? []).filter(x => x?.type === 'image_generation_call').map(x => call.parse(x));
        const c = calls[0];
        if (v.status !== 'completed' || calls.length !== 1 || c.status !== 'completed' || !c.result ||
            (c.action && a.responses?.action !== 'auto' && a.responses?.action !== c.action) ||
            (c.output_format && c.output_format !== a.outputFormat))
            return { ...r, error: 'image_response_not_completed' };
        r.itemId = c.id;
        r.svgUsage = c.svg_usage;
        r.images = [{ b64_json: c.result, revised_prompt: c.revised_prompt ?? undefined }];
    }
    else {
        const v = imageResponse.parse(raw);
        Object.assign(r, { usage: v.usage, reportedModel: v.model, images: v.data, svgUsage: v.svg_usage, size: v.size, quality: v.quality });
        if (v.output_format && v.output_format !== a.outputFormat)
            return { ...r, error: 'image_output_format_mismatch' };
    }
    r.base64 = r.images?.[0]?.b64_json ?? '';
    r.revisedPrompt = r.images?.[0]?.revised_prompt;
    r.success = r.images?.length === a.n && r.images.every(i => !!i.b64_json);
    if (!r.success)
        r.error = 'image_output_count_mismatch';
    return r;
}
export async function requestImage(a, wire, progress) {
    let requestId, responseId;
    const observe = event => {
        responseId ??= event.responseId;
        // A busy state writer must not stop us reading the paid result.
        try {
            progress?.(event);
        }
        catch { /* The final delivery also carries the response ID. */ }
    };
    try {
        const res = await openaiHttp(wire.route, wire.body);
        requestId = safeId(res.headers.get('x-request-id'));
        const raw = a.stream ? await events(res, wire, observe) : JSON.parse(await boundedText(res));
        return decodeReply(a, raw, requestId);
    }
    catch (e) {
        if (e instanceof OpenAIError)
            return { ...base(a, e.id), error: e.message, terminal: e.terminal };
        return { ...base(a, requestId), responseId, error: 'openai_response_unconfirmed', terminal: false };
    }
}
export function generateFromText(a) { return requestImage(a, encodeOpenAI(a, false)); }
export function generateFromImage(a) { return requestImage(a, encodeOpenAI(a, true)); }
