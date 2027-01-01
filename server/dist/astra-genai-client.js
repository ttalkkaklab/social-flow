/** Transport shared by the GenAI provider adapters, separate from legacy ASTRA jobs. */
import { readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Agent } from 'undici';
import { z } from 'zod';
import { imageMetadata } from './image-media.js';
import { config } from './config.js';
export const GENERATIONS_ROUTE = '/v1/generations';
/** The gateway retains scene request IDs for 24 hours after the job ends. */
export const GENAI_SCENE_REPLAY_WINDOW_MS = 23 * 3600_000;
/** The common job envelope also covers jobs started through provider-specific routes. */
export const generationSchema = z.object({
    id: z.string().min(1),
    status: z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']),
    outputs: z.array(z.object({
        url: z.string().min(1),
        authentication: z.string().optional(),
        overlap_frames: z.number().int().nonnegative().optional(),
    }).passthrough()).default([]),
    error: z.object({ code: z.string().optional(), message: z.string().optional() }).passthrough().nullish(),
    result_expired: z.boolean().optional(),
}).passthrough();
export function desktopGatewayKey() {
    const url = process.env.ASTRA_GENAI_DESKTOP_URL?.replace(/\/+$/, '');
    if (!url)
        return config.astraGenaiApiKey;
    if (process.env.ASTRA_GENAI_DESKTOP_API_KEY)
        return process.env.ASTRA_GENAI_DESKTOP_API_KEY;
    // Share the local image gateway credential only when both configured roots match exactly.
    if (url === process.env.ASTRA_GENAI_IMAGE_URL?.replace(/\/+$/, ''))
        return process.env.ASTRA_GENAI_IMAGE_API_KEY;
    return undefined;
}
/** Model-bound images and speech may run on another gateway (e.g. a local Mac one); Desktop has its own optional gateway override. */
function override(route) {
    if (route === '/v1/chat/completions')
        return { url: process.env.ASTRA_GENAI_CHAT_URL, key: process.env.ASTRA_GENAI_CHAT_API_KEY };
    if (route.startsWith('/v1/ltx/desktop/'))
        return { url: process.env.ASTRA_GENAI_DESKTOP_URL, key: desktopGatewayKey() };
    if (route.startsWith('/v1/images/'))
        return { url: process.env.ASTRA_GENAI_IMAGE_URL, key: process.env.ASTRA_GENAI_IMAGE_API_KEY };
    if (route.startsWith('/v1/audio/'))
        return { url: process.env.ASTRA_GENAI_SPEECH_URL, key: process.env.ASTRA_GENAI_SPEECH_API_KEY };
    return {};
}
export function astraGenaiBaseUrl(route = '') {
    return (override(route).url || process.env.ASTRA_GENAI_URL || 'https://genai.astravision.co.kr').replace(/\/+$/, '');
}
export function requireAstraGenaiKey(route = '') {
    const { url, key } = override(route);
    if (url) {
        const lane = route === '/v1/chat/completions' ? 'CHAT' : route.startsWith('/v1/images/') ? 'IMAGE' : route.startsWith('/v1/audio/') ? 'SPEECH' : 'DESKTOP';
        if (!key)
            throw new Error(`ASTRA_GENAI_${lane}_API_KEY is required with its gateway URL override.`);
        return key;
    }
    if (!config.astraGenaiApiKey)
        throw new Error('ASTRA_GENAI_API_KEY is required: issue a gateway token in the GenAI console; ASTRA_VIDEO is a separate credential.');
    return config.astraGenaiApiKey;
}
/**
 * Synchronous image and speech calls answer only when the picture or audio is done, which can take
 * longer than fetch's built-in 300 s wait for response headers; each request waits as long as its own timeout.
 */
const waiters = new Map();
const waitFor = (ms) => waiters.get(ms) ?? waiters.set(ms, new Agent({ headersTimeout: ms, bodyTimeout: ms })).get(ms);
/** Only explicit rejection or terminal provider evidence releases a generation slot. */
export class GenaiRequestError extends Error {
    terminal;
    httpStatus;
    retryAfterSeconds;
    constructor(message, terminal, httpStatus, retryAfterSeconds) {
        super(message);
        this.terminal = terminal;
        this.httpStatus = httpStatus;
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
/**
 * The gateway refuses new GPU work with 503 `production_priority` + Retry-After while the
 * production services on its host (fect, apex, aicon-gilla) need it. Nothing was reserved,
 * so the same POST is safe to send again after the wait. Tests replace `sleep`.
 */
export const genaiProductionWait = {
    maxSeconds: 60 * 60,
    sleep: (ms, signal) => sleep(ms, undefined, { signal }),
};
// Reject any accompanying job ID or provider status. Only an explicit refusal is safe to replay.
const productionHoldSchema = z.object({
    error: z.object({ code: z.literal('service_unavailable'), message: z.string().startsWith('production_priority:') }).strict(),
}).strict();
class ProductionHold extends GenaiRequestError {
}
/** A fresh submission stopped before dispatch or after an explicit refusal. */
export class GenaiSubmissionCancelled extends Error {
    name = 'AbortError';
    constructor() { super('GenAI submission cancelled before acceptance'); }
}
/** No automatic POST retries (a disconnected request may already be generating), except a production-priority hold. */
export async function requestGenai(method, route, body, timeoutMs = 60_000, onResponse, signal, requestId, credentialRoute = route) {
    const submitting = method === 'POST' && route === GENERATIONS_ROUTE;
    let waited = 0;
    for (;;) {
        // Once sent, wait for the job ID even if the caller cancels during the POST.
        if (submitting && signal?.aborted)
            throw new GenaiSubmissionCancelled();
        try {
            return await requestGenaiOnce(method, route, body, timeoutMs, onResponse, submitting ? undefined : signal, requestId, credentialRoute);
        }
        catch (error) {
            if (!submitting || !(error instanceof ProductionHold))
                throw error;
            const seconds = Math.min(Math.max(error.retryAfterSeconds ?? 120, 30), 600);
            if (waited + seconds > genaiProductionWait.maxSeconds)
                throw new GenaiRequestError(`${error.message} (still held after ${waited} s of production-priority waits)`, false, 503, seconds);
            waited += seconds;
            try {
                await genaiProductionWait.sleep(seconds * 1000, signal);
            }
            catch (cause) {
                if (signal?.aborted)
                    throw new GenaiSubmissionCancelled();
                throw cause;
            }
        }
    }
}
async function requestGenaiOnce(method, route, body, timeoutMs, onResponse, signal, requestId, credentialRoute) {
    const key = requireAstraGenaiKey(credentialRoute);
    const response = await fetch(astraGenaiBaseUrl(credentialRoute) + route, {
        method, redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs), ...{ dispatcher: waitFor(timeoutMs) },
        headers: { Authorization: `Bearer ${key}`, ...(requestId ? { 'X-Request-ID': requestId } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) {
        const detail = text.replaceAll(key, '[redacted]').slice(0, 2000);
        let priorityHold = false;
        let terminal = response.status >= 400 && response.status < 500 && ![408, 409, 425].includes(response.status);
        try {
            const evidence = JSON.parse(text);
            priorityHold = response.status === 503 && productionHoldSchema.safeParse(evidence).success;
            terminal ||= typeof evidence.request_id === 'string' && ['failed', 'FAILED', 'error'].includes(evidence.status ?? evidence.output?.task_status);
        }
        catch { /* A gateway error page is not terminal provider evidence. */ }
        const retryAfter = response.headers.get('retry-after');
        const Failure = priorityHold ? ProductionHold : GenaiRequestError;
        throw new Failure(`ASTRA GenAI HTTP ${response.status}: ${detail}`, terminal, response.status, retryAfter !== null && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined);
    }
    onResponse?.(response.headers);
    try {
        return JSON.parse(text);
    }
    catch {
        throw new Error('ASTRA GenAI returned a non-JSON response; inspect the existing request before retrying.');
    }
}
/**
 * Poll a submitted job every 5 s for up to 30 minutes. Transient 5xx status reads are
 * retried, and an HTTP error on the GET never counts as terminal job evidence; only a job the
 * gateway reports failed (thrown as GenaiRequestError with HTTP 200) does. Never wraps a POST.
 */
export async function pollGenaiJob(check, pending, signal, statusRetries = 1) {
    const deadline = Date.now() + 30 * 60_000;
    let failures = 0;
    do {
        try {
            signal?.throwIfAborted();
            const result = await check();
            if (result.downloaded)
                return result;
            failures = 0;
        }
        catch (error) {
            if (!(error instanceof GenaiRequestError) || error.httpStatus === 200)
                throw error;
            if (error.httpStatus < 500 || ++failures > statusRetries)
                throw new Error(error.message);
        }
        if (signal)
            await sleep(5000, undefined, { signal });
        else
            await new Promise(resolve => setTimeout(resolve, 5000));
    } while (Date.now() < deadline);
    throw new Error(pending);
}
/** Signed result URLs carry their own authorization. Never send the gateway token. */
export async function downloadGenaiResult(uri) {
    const url = new URL(uri, astraGenaiBaseUrl() + '/');
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
        throw new Error('Invalid GenAI result URL');
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
    if (!response.ok)
        throw new Error(`ASTRA GenAI result download failed (HTTP ${response.status}); reuse the existing job, do not regenerate.`);
    return Buffer.from(await response.arrayBuffer());
}
/** Gateway fetches public HTTPS sources; local assets travel as PNG/JPEG data URIs. */
export const genaiImageUriSchema = z.string().min(1).refine(value => {
    if (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value))
        return true;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password;
    }
    catch {
        return false;
    }
}, 'Use a public HTTPS PNG/JPEG URL or PNG/JPEG data URI');
export function genaiSourceUri(uri, file) {
    if (uri !== undefined) {
        genaiImageUriSchema.parse(uri);
        if (uri.startsWith('https:'))
            return uri;
    }
    if (!uri && !file)
        throw new Error('GenAI source requires an image URI or local path');
    const bytes = uri ? Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64') : readFileSync(file), meta = imageMetadata(bytes);
    if (uri && !uri.startsWith(`data:${meta.mimeType};base64,`))
        throw new Error('GenAI data URI MIME does not match image');
    if (!['image/png', 'image/jpeg'].includes(meta.mimeType) || meta.bytes > 32 * 1024 * 1024 || meta.width > 4096 || meta.height > 4096)
        throw new Error('GenAI source must be PNG/JPEG, at most 32 MiB and 4096 pixels per side');
    return `data:${meta.mimeType};base64,${bytes.toString('base64')}`;
}
export const GENAI_AUDIO_TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.opus': 'audio/ogg' };
export const GENAI_AUDIO_DATA_URI_MAX = 15_000_000;
/** Local audio becomes a data URI; HTTPS sources are fetched by the gateway. */
export function genaiAudioUri(uri, file) {
    if (uri !== undefined) {
        if (/^https:/.test(uri)) {
            const url = new URL(uri);
            if (url.username || url.password)
                throw new Error('GenAI audio URL must not carry credentials');
            return uri;
        }
        const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]+=*)$/.exec(uri);
        if (!match || !Object.values(GENAI_AUDIO_TYPES).includes(match[1]))
            throw new Error('GenAI audio must be HTTPS or an audio/wav, audio/mpeg, audio/mp4 or audio/ogg data URI');
        if (match[2].length > GENAI_AUDIO_DATA_URI_MAX)
            throw new Error('GenAI audio data URI exceeds 15,000,000 base64 characters; use an HTTPS URL');
        return uri;
    }
    const type = GENAI_AUDIO_TYPES[extname(file).toLowerCase()];
    if (!type)
        throw new Error('GenAI audioPath must be .wav, .mp3, .m4a, .ogg or .opus');
    // base64 of n bytes is 4*ceil(n/3) characters; reject before reading a large file.
    if (4 * Math.ceil(statSync(file).size / 3) > GENAI_AUDIO_DATA_URI_MAX)
        throw new Error('GenAI audioPath exceeds the 15,000,000-character data URI limit (about 11.25 MB); use audioUri with HTTPS');
    return `data:${type};base64,${readFileSync(file).toString('base64')}`;
}
/** Authenticated private gateway media; never attach this token to result/CDN URLs. */
export async function requestGenaiMedia(route, body, credentialRoute = route, signal) {
    if (!/^\/v1\/(audio\/speech|ltx\/desktop\/assets(?:\/[A-Za-z0-9_-]+\/bytes)?)$/.test(route))
        throw new Error('Unsupported private gateway media route');
    const key = requireAstraGenaiKey(credentialRoute);
    const form = body instanceof FormData;
    const response = await fetch(astraGenaiBaseUrl(credentialRoute) + route, {
        method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30 * 60_000)]) : AbortSignal.timeout(30 * 60_000), ...{ dispatcher: waitFor(30 * 60_000) },
        headers: { Authorization: `Bearer ${key}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
        ...(body === undefined ? {} : { body: form ? body : JSON.stringify(body) }),
    });
    if (!response.ok) {
        // A 429 with Retry-After means the model is busy and nothing was generated; quota 429s carry none.
        const retryAfter = response.headers.get('retry-after');
        throw new GenaiRequestError(`ASTRA GenAI HTTP ${response.status}: ${(await response.text()).replaceAll(key, '[redacted]').slice(0, 2000)}`, response.status >= 400 && response.status < 500 && ![408, 409, 425].includes(response.status), response.status, response.status === 429 && retryAfter !== null && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined);
    }
    return Buffer.from(await response.arrayBuffer());
}
/** Read deployment configuration without performing inference. */
export const genaiCatalogKind = z.enum(['image', 'speech', 'common', 'video', 'desktop_video', 'loras', 'contracts']);
export async function genaiCatalog(kind) {
    const routes = { image: '/v1/images/models', speech: '/v1/audio/models', common: '/v1/models', video: '/v1/models',
        desktop_video: '/v1/ltx/desktop/models',
        loras: '/v1/ltx/desktop/loras', contracts: '/v1/ltx/desktop/contracts' };
    return requestGenai('GET', routes[kind]);
}
/** A gateway lists jobs per token, and images, speech and Desktop may each run on their own gateway and token. */
const JOB_GATEWAYS = { main: '', image: '/v1/images/', speech: '/v1/audio/', desktop: '/v1/ltx/desktop/' };
export const genaiJobsSchema = z.object({
    gateway: z.enum(['main', 'image', 'speech', 'desktop']).default('main'),
    limit: z.number().int().min(1).max(100).default(20),
}).strict();
/** Read the caller's jobs after a lost response; never submits, downloads or changes a receipt. */
export async function genaiJobs(input = {}) {
    const { gateway, limit } = genaiJobsSchema.parse(input);
    const read = (route) => requestGenai('GET', route, undefined, 60_000, undefined, undefined, undefined, JOB_GATEWAYS[gateway]);
    // The answering origin shows when a lane resolved to another gateway than the one the request went to.
    const baseUrl = astraGenaiBaseUrl(JOB_GATEWAYS[gateway]);
    try {
        return { gateway, baseUrl, history: true, jobs: (await read('/v1/jobs?limit=' + limit)).jobs };
    }
    catch (error) {
        // A gateway older than GET /v1/jobs answers 404. Its active list cannot show a finished or failed job.
        if (!(error instanceof GenaiRequestError) || error.httpStatus !== 404)
            throw error;
        // That list is oldest first and unbounded by limit.
        return { gateway, baseUrl, history: false, jobs: (await read('/v1/jobs/active')).jobs.reverse().slice(0, limit) };
    }
}
