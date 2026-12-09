import { Agent } from 'undici';
import { config } from './config.js';
// Node's fetch gives up waiting for response headers after 300 s, whatever the abort signal
// allows, so a longer wait needs its own agent. One agent per timeout value is kept.
const UNDICI_HEADERS_TIMEOUT_MS = 300_000;
const patientAgents = new Map();
export function dispatcherFor(timeoutMs, dispatcher) {
    if (dispatcher || timeoutMs <= UNDICI_HEADERS_TIMEOUT_MS)
        return dispatcher;
    let agent = patientAgents.get(timeoutMs);
    if (!agent)
        patientAgents.set(timeoutMs, agent = new Agent({ headersTimeout: timeoutMs, bodyTimeout: timeoutMs }));
    return agent;
}
/**
 * Shared fetch wrapper — turns timeouts and network errors into a structured result.
 * The response body is returned verbatim, unparsed (the LLM consumer reads it directly).
 */
export async function requestRaw(method, url, headers, body, timeoutMs, dispatcher) {
    const effectiveTimeoutMs = timeoutMs ?? config.requestTimeoutMs;
    const agent = dispatcherFor(effectiveTimeoutMs, dispatcher);
    try {
        const res = await fetch(url, {
            method: method.toUpperCase(),
            ...(agent ? { dispatcher: agent } : {}),
            headers: {
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...headers,
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(effectiveTimeoutMs),
        });
        const text = await res.text();
        return { ok: res.ok, status: res.status, body: text };
    }
    catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
            return { ok: false, status: 504, body: `Request timed out after ${effectiveTimeoutMs}ms: ${url}` };
        }
        const message = error instanceof Error ? error.message : String(error);
        return { ok: false, status: 502, body: `Upstream unreachable (${url}): ${message}` };
    }
}
/**
 * Same wrapper as requestRaw, but returns the body as bytes.
 *
 * TTS and music endpoints reply with raw audio/wav. Decoding that through
 * res.text() corrupts the RIFF header, so those callers use this instead.
 */
export async function requestBytes(method, url, headers, body, timeoutMs, dispatcher) {
    const effectiveTimeoutMs = timeoutMs ?? config.requestTimeoutMs;
    const agent = dispatcherFor(effectiveTimeoutMs, dispatcher);
    try {
        const res = await fetch(url, {
            method: method.toUpperCase(),
            ...(agent ? { dispatcher: agent } : {}),
            headers: {
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...headers,
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(effectiveTimeoutMs),
        });
        const bytes = Buffer.from(await res.arrayBuffer());
        return {
            ok: res.ok,
            status: res.status,
            bytes,
            contentType: res.headers.get('content-type') || '',
        };
    }
    catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
            return {
                ok: false,
                status: 504,
                bytes: Buffer.from(`Request timed out after ${effectiveTimeoutMs}ms: ${url}`),
                contentType: 'text/plain',
            };
        }
        const message = error instanceof Error ? error.message : String(error);
        return {
            ok: false,
            status: 502,
            bytes: Buffer.from(`Upstream unreachable (${url}): ${message}`),
            contentType: 'text/plain',
        };
    }
}
export function buildQuery(params) {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '')
            sp.set(key, String(value));
    }
    const qs = sp.toString();
    return qs ? `?${qs}` : '';
}
