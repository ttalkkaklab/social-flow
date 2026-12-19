/**
 * Shared fal.ai Queue API & CDN Storage client (`FAL_KEY`).
 *
 * Enforces:
 * - Canonical 2-segment application polling URLs (`/${appId}/requests/${id}[/status]`)
 * - Race-free SSRF validation (DNS lookup + public-IP enforcement + pinned lookup callback,
 *   manual redirect following up to 3 hops, allowlisted storage/CDN hosts, stripped Authorization)
 * - Exact single-buffer SHA-256 verification before upload (`storage_type=fal-cdn-v3`, 90 MB single-PUT cap)
 * - Explicit failure-phase isolation (pre-POST terminal vs ambiguous POST vs completed error vs downloadable result)
 */
import { createHash } from 'node:crypto';
import dns from 'node:dns';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { basename } from 'node:path';
import { config } from './config.js';
import { runVendorJob, VendorHttpError, type VendorPoll, type VendorResult } from './vendor-video.js';

export const FAL_FRESH_404_GRACE_MS = 30_000;
export const FAL_MAX_SINGLE_PUT_BYTES = 90_000_000;
export const FAL_MAX_DOWNLOAD_BYTES = 512_000_000;
const FAL_MAX_REDIRECTS = 3;

const ALLOWED_CDN_SUFFIXES = [
  '.fal.media',
  '.fal.ai',
  '.googleapis.com',
  '.r2.cloudflarestorage.com',
  '.amazonaws.com',
];

export interface FalHttpResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

export type FalTransport = (req: {
  url: string;
  method: 'GET' | 'POST' | 'PUT';
  headers: Record<string, string>;
  body?: Buffer | string;
  timeoutMs: number;
  maxResponseBytes: number;
}) => Promise<FalHttpResponse>;

export interface FalRequestOptions {
  queueBaseUrl?: string;
  restBaseUrl?: string;
  apiKey?: string;
  now?: () => number;
  allowInsecureLocalhost?: boolean;
  transport?: FalTransport;
}

export interface FalUploadEntry {
  path: string;
  sha256: string;
  mimeType: string;
  bytes?: number;
}

export function falAppId(endpointId: string): string {
  const parts = endpointId.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid fal endpoint ID: ${endpointId}`);
  }
  return `${parts[0]}/${parts[1]}`;
}

export function falAccountFingerprint(opts: Pick<FalRequestOptions, 'queueBaseUrl' | 'apiKey'> = {}): string {
  const base = (opts.queueBaseUrl ?? config.falQueueBaseUrl).replace(/\/+$/, '');
  const key = opts.apiKey ?? config.falApiKey;
  const keyHash = createHash('sha256').update(key).digest('hex');
  return createHash('sha256').update(`${base}\0${keyHash}`).digest('hex').slice(0, 32);
}

export function redactUrlForError(raw: string): string {
  return raw.replace(/(https?:\/\/[^\s"'<>?#]+)[?#][^\s"'<>]*/gi, '$1?[redacted]');
}

export function canonicalFalQueueUrls(endpointId: string, requestId: string, queueBaseUrl = config.falQueueBaseUrl) {
  const base = queueBaseUrl.replace(/\/+$/, '');
  const appId = falAppId(endpointId);
  const encoded = encodeURIComponent(requestId);
  return {
    appId,
    submitUrl: `${base}/${endpointId.replace(/^\/+/, '')}`,
    statusUrl: `${base}/${appId}/requests/${encoded}/status`,
    responseUrl: `${base}/${appId}/requests/${encoded}`,
  };
}

export function validateReturnedQueueUrl(candidate: unknown, canonicalUrl: string): string {
  if (typeof candidate !== 'string' || !candidate) return canonicalUrl;
  try {
    const got = new URL(candidate);
    const exp = new URL(canonicalUrl);
    if (got.origin === exp.origin && got.pathname === exp.pathname && !got.search && !got.hash && !got.username && !got.password) {
      return canonicalUrl;
    }
  } catch { /* fall back to canonical */ }
  return canonicalUrl;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  const v4Mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
  const target = v4Mapped ? v4Mapped[1] : normalized;
  if (net.isIPv4(target)) {
    const [a, b] = target.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(target)) {
    if (target === '::' || target === '::1') return true;
    if (target.startsWith('fc') || target.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(target)) return true;
    if (target.startsWith('ff')) return true;
    return false;
  }
  return true;
}

function isAllowedCdnHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_CDN_SUFFIXES.some(suffix => lower.endsWith(suffix) && lower.length > suffix.length);
}

export async function validateAndResolveUrl(
  rawUrl: string,
  kind: 'fal_api' | 'fal_cdn',
  allowInsecureLocalhost = false,
): Promise<{ parsed: URL; pinnedAddress?: string; pinnedFamily?: number }> {
  let parsed: URL;
  try { parsed = new URL(rawUrl); }
  catch { throw new Error(`Invalid URL: ${redactUrlForError(rawUrl)}`); }
  if (parsed.username || parsed.password) {
    throw new Error(`URL must not contain credentials: ${redactUrlForError(rawUrl)}`);
  }
  const host = parsed.hostname.toLowerCase();
  const isLocalHost = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (allowInsecureLocalhost && isLocalHost && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
    return { parsed, pinnedAddress: host === '::1' ? '::1' : '127.0.0.1', pinnedFamily: host === '::1' ? 6 : 4 };
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Unsafe non-HTTPS URL blocked: ${redactUrlForError(rawUrl)}`);
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error(`Non-standard HTTPS port blocked: ${redactUrlForError(rawUrl)}`);
  }
  if (kind === 'fal_cdn' && !isAllowedCdnHost(host)) {
    throw new Error(`Untrusted fal storage/CDN host blocked: ${host}`);
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error(`Private or reserved IP blocked: ${host}`);
    return { parsed, pinnedAddress: host, pinnedFamily: net.isIPv6(host) ? 6 : 4 };
  }
  const addresses = await dns.promises.lookup(host, { all: true });
  if (!addresses.length) throw new Error(`DNS resolution returned no addresses for ${host}`);
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error(`Private or reserved resolved IP blocked for ${host}`);
    }
  }
  return { parsed, pinnedAddress: addresses[0].address, pinnedFamily: addresses[0].family };
}

async function rawPinnedRequest(
  parsed: URL,
  pinnedAddress: string | undefined,
  pinnedFamily: number | undefined,
  req: { method: 'GET' | 'POST' | 'PUT'; headers: Record<string, string>; body?: Buffer | string; timeoutMs: number; maxResponseBytes: number },
): Promise<FalHttpResponse> {
  const client = parsed.protocol === 'http:' ? http : https;
  return new Promise((resolve, reject) => {
    const request = client.request(parsed, {
      method: req.method,
      headers: req.headers,
      timeout: req.timeoutMs,
      ...(pinnedAddress ? {
        lookup: (_hostname, _opts, cb) => cb(null, pinnedAddress, pinnedFamily ?? 4),
      } : {}),
    }, res => {
      const chunks: Buffer[] = [];
      let total = 0;
      res.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > req.maxResponseBytes) {
          res.destroy();
          reject(new Error(`Response exceeded ${req.maxResponseBytes} byte limit`));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({
        status: res.statusCode ?? 0,
        headers: res.headers as Record<string, string | string[] | undefined>,
        body: Buffer.concat(chunks),
      }));
      res.on('error', reject);
    });
    request.on('timeout', () => {
      request.destroy(new Error(`Request timed out after ${req.timeoutMs}ms`));
    });
    request.on('error', reject);
    if (req.body !== undefined) request.write(req.body);
    request.end();
  });
}

export async function validatedFalRequest(
  rawUrl: string,
  kind: 'fal_api' | 'fal_cdn',
  req: { method: 'GET' | 'POST' | 'PUT'; headers?: Record<string, string>; body?: Buffer | string; timeoutMs?: number; maxResponseBytes?: number },
  opts: FalRequestOptions = {},
): Promise<FalHttpResponse> {
  const timeoutMs = req.timeoutMs ?? 60_000;
  const maxResponseBytes = req.maxResponseBytes ?? 8 * 1024 * 1024;
  let currentUrl = rawUrl;
  let currentKind = kind;
  let headers = { ...(req.headers ?? {}) };

  for (let hop = 0; hop <= FAL_MAX_REDIRECTS; hop += 1) {
    if (currentKind === 'fal_cdn') {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'authorization') delete headers[key];
      }
    }
    const { parsed, pinnedAddress, pinnedFamily } = await validateAndResolveUrl(currentUrl, currentKind, opts.allowInsecureLocalhost);
    const res = opts.transport
      ? await opts.transport({ url: parsed.toString(), method: req.method, headers, body: req.body, timeoutMs, maxResponseBytes })
      : await rawPinnedRequest(parsed, pinnedAddress, pinnedFamily, { method: req.method, headers, body: req.body, timeoutMs, maxResponseBytes });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      if (hop === FAL_MAX_REDIRECTS) throw new Error(`Too many redirects fetching ${redactUrlForError(rawUrl)}`);
      const loc = res.headers.location ?? res.headers.Location;
      const next = Array.isArray(loc) ? loc[0] : loc;
      if (!next) throw new Error(`Redirect missing Location header from ${redactUrlForError(currentUrl)}`);
      currentUrl = new URL(next, parsed).toString();
      // Never forward Authorization across redirects, and require CDN allowlist on cross-origin redirects.
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'authorization') delete headers[key];
      }
      currentKind = 'fal_cdn';
      continue;
    }
    return res;
  }
  throw new Error(`Failed to complete request to ${redactUrlForError(rawUrl)}`);
}

function falAuthHeaders(opts: FalRequestOptions, extra: Record<string, string> = {}): Record<string, string> {
  const apiKey = opts.apiKey ?? config.falApiKey;
  if (!apiKey) throw new Error('FAL_KEY is not set');
  return { Authorization: `Key ${apiKey}`, ...extra };
}

/** Upload exact approved bytes to fal CDN storage (`storage_type=fal-cdn-v3`). */
export async function uploadFalFile(
  entry: FalUploadEntry,
  opts: FalRequestOptions & { approvedDigests?: ReadonlyMap<string, string> } = {},
): Promise<string> {
  const bytes = readFileSync(entry.path);
  if (bytes.length > FAL_MAX_SINGLE_PUT_BYTES) {
    throw new Error(`fal_upload_size_exceeded: ${basename(entry.path)} is ${bytes.length} bytes; single-PUT limit is ${FAL_MAX_SINGLE_PUT_BYTES} bytes`);
  }
  const actualSha = createHash('sha256').update(bytes).digest('hex');
  if (actualSha !== entry.sha256) {
    throw new Error(`input_changed_after_approval: ${basename(entry.path)} changed after validation (expected ${entry.sha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`);
  }
  if (opts.approvedDigests) {
    const approved = opts.approvedDigests.get(entry.path);
    if (!approved || approved !== actualSha) {
      throw new Error(`input_changed_after_approval: ${basename(entry.path)} does not match approved manifest digest`);
    }
  }
  const restBase = (opts.restBaseUrl ?? config.falRestBaseUrl).replace(/\/+$/, '');
  const initUrl = `${restBase}/storage/upload/initiate?storage_type=fal-cdn-v3`;
  const initRes = await validatedFalRequest(initUrl, 'fal_api', {
    method: 'POST',
    headers: falAuthHeaders(opts, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ file_name: basename(entry.path), content_type: entry.mimeType }),
    timeoutMs: 60_000,
  }, opts);
  if (initRes.status < 200 || initRes.status >= 300) {
    throw new Error(`fal storage initiate failed (HTTP ${initRes.status}): ${redactUrlForError(initRes.body.toString('utf8').slice(0, 300))}`);
  }
  let initJson: Record<string, unknown>;
  try { initJson = JSON.parse(initRes.body.toString('utf8')); }
  catch { throw new Error('fal storage initiate returned invalid JSON'); }
  const uploadUrl = typeof initJson.upload_url === 'string' ? initJson.upload_url : '';
  const fileUrl = typeof initJson.file_url === 'string' ? initJson.file_url : '';
  if (!uploadUrl || !fileUrl) throw new Error('fal storage initiate response missing upload_url or file_url');
  // Pre-validate returned file_url so untrusted URLs fail before upload.
  await validateAndResolveUrl(fileUrl, 'fal_cdn', opts.allowInsecureLocalhost);

  const putRes = await validatedFalRequest(uploadUrl, 'fal_cdn', {
    method: 'PUT',
    headers: { 'Content-Type': entry.mimeType, 'Content-Length': String(bytes.length) },
    body: bytes,
    timeoutMs: 5 * 60_000,
  }, opts);
  if (putRes.status < 200 || putRes.status >= 300) {
    throw new Error(`fal storage upload failed (HTTP ${putRes.status}) for ${basename(entry.path)}`);
  }
  return fileUrl;
}

export function formatFalError(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return 'fal job failed';
  const obj = payload as Record<string, unknown>;
  const detail = Array.isArray(obj.detail)
    ? obj.detail.map(d => (d && typeof d === 'object' ? String((d as Record<string, unknown>).msg ?? JSON.stringify(d)) : String(d))).join('; ')
    : typeof obj.detail === 'string' ? obj.detail : '';
  const parts = [
    typeof obj.error_type === 'string' && obj.error_type,
    typeof obj.error === 'string' && obj.error,
    typeof obj.message === 'string' && obj.message,
    detail,
  ].filter(Boolean);
  return redactUrlForError(parts.join(': ') || 'fal job failed');
}

export interface FalSubmitResult {
  requestId: string;
  appId: string;
  statusUrl: string;
  responseUrl: string;
}

export async function submitFalQueue(
  endpointId: string,
  body: Record<string, unknown>,
  opts: FalRequestOptions = {},
): Promise<FalSubmitResult> {
  const queueBase = (opts.queueBaseUrl ?? config.falQueueBaseUrl).replace(/\/+$/, '');
  const submitUrl = `${queueBase}/${endpointId.replace(/^\/+/, '')}`;
  const res = await validatedFalRequest(submitUrl, 'fal_api', {
    method: 'POST',
    headers: falAuthHeaders(opts, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
    timeoutMs: 2 * 60_000,
  }, opts);
  if ([400, 401, 403, 422].includes(res.status)) {
    throw new VendorHttpError(
      `fal submit refused (HTTP ${res.status}): ${redactUrlForError(res.body.toString('utf8').slice(0, 400))}`,
      res.status,
      true,
    );
  }
  if (res.status < 200 || res.status >= 300) {
    throw new VendorHttpError(
      `fal submit uncertain (HTTP ${res.status}): ${redactUrlForError(res.body.toString('utf8').slice(0, 400))}`,
      res.status,
      false,
    );
  }
  let json: Record<string, unknown>;
  try { json = JSON.parse(res.body.toString('utf8')); }
  catch {
    // 2xx with malformed JSON is ambiguous (provider may have accepted the job).
    throw new VendorHttpError('fal submit returned 2xx with malformed JSON; reconcile before retrying', res.status, false);
  }
  const requestId = typeof json.request_id === 'string' && json.request_id.trim() ? json.request_id.trim() : '';
  if (!requestId) {
    throw new VendorHttpError('fal submit returned 2xx without request_id; reconcile before retrying', res.status, false);
  }
  const canonical = canonicalFalQueueUrls(endpointId, requestId, queueBase);
  return {
    requestId,
    appId: canonical.appId,
    statusUrl: validateReturnedQueueUrl(json.status_url, canonical.statusUrl),
    responseUrl: validateReturnedQueueUrl(json.response_url, canonical.responseUrl),
  };
}

export type FalJsonPollResult<T> =
  | { state: 'running' }
  | { state: 'failed'; error: string }
  | { state: 'done'; data: T };

export async function pollFalJsonJob<T = Record<string, unknown>>(
  appId: string,
  requestId: string,
  opts: FalRequestOptions & { acceptedAt?: number } = {},
): Promise<FalJsonPollResult<T>> {
  const now = opts.now ?? Date.now;
  const queueBase = (opts.queueBaseUrl ?? config.falQueueBaseUrl).replace(/\/+$/, '');
  const encoded = encodeURIComponent(requestId);
  const statusUrl = `${queueBase}/${appId}/requests/${encoded}/status`;
  const responseUrl = `${queueBase}/${appId}/requests/${encoded}`;

  const statusRes = await validatedFalRequest(statusUrl, 'fal_api', {
    method: 'GET',
    headers: falAuthHeaders(opts),
    timeoutMs: 60_000,
  }, opts);
  if (statusRes.status === 404 && typeof opts.acceptedAt === 'number') {
    const elapsed = now() - opts.acceptedAt;
    if (elapsed < FAL_FRESH_404_GRACE_MS) return { state: 'running' };
    throw new VendorHttpError(`fal job ${requestId} returned HTTP 404 after ${Math.round(elapsed / 1000)}s grace window`, 404, false);
  }
  if (statusRes.status !== 200 && statusRes.status !== 202) {
    // Poll 401/403 (expired key) and 429/5xx are recoverable; preserve providerId!
    throw new VendorHttpError(
      `fal status poll failed (HTTP ${statusRes.status}): ${redactUrlForError(statusRes.body.toString('utf8').slice(0, 300))}`,
      statusRes.status,
      false,
    );
  }
  let statusJson: Record<string, unknown>;
  try { statusJson = JSON.parse(statusRes.body.toString('utf8')); }
  catch { throw new VendorHttpError('fal status poll returned malformed JSON', statusRes.status, false); }
  const status = String(statusJson.status ?? '').toUpperCase();
  if (status === 'IN_QUEUE' || status === 'IN_PROGRESS') return { state: 'running' };
  if (status === 'FAILED') return { state: 'failed', error: formatFalError(statusJson) };
  if (status === 'COMPLETED' && (statusJson.error || statusJson.error_type)) {
    return { state: 'failed', error: formatFalError(statusJson) };
  }
  if (status !== 'COMPLETED') {
    throw new VendorHttpError(`Unexpected fal queue status: ${status || 'empty'}`, statusRes.status, false);
  }

  const resultRes = await validatedFalRequest(responseUrl, 'fal_api', {
    method: 'GET',
    headers: falAuthHeaders(opts),
    timeoutMs: 60_000,
  }, opts);
  if (resultRes.status === 400 || resultRes.status === 422) {
    let errBody: unknown = resultRes.body.toString('utf8');
    try { errBody = JSON.parse(errBody as string); } catch { /* raw text */ }
    return { state: 'failed', error: formatFalError(errBody) };
  }
  if (resultRes.status < 200 || resultRes.status >= 300) {
    throw new VendorHttpError(
      `fal result fetch failed (HTTP ${resultRes.status}): ${redactUrlForError(resultRes.body.toString('utf8').slice(0, 300))}`,
      resultRes.status,
      false,
    );
  }
  let data: Record<string, unknown>;
  try { data = JSON.parse(resultRes.body.toString('utf8')); }
  catch { throw new VendorHttpError('fal result endpoint returned malformed JSON', resultRes.status, false); }
  if (data.error || data.error_type) {
    return { state: 'failed', error: formatFalError(data) };
  }
  return { state: 'done', data: data as T };
}

export async function downloadFalVideo(videoUrl: string, opts: FalRequestOptions = {}): Promise<Buffer> {
  const res = await validatedFalRequest(videoUrl, 'fal_cdn', {
    method: 'GET',
    timeoutMs: 10 * 60_000,
    maxResponseBytes: FAL_MAX_DOWNLOAD_BYTES,
  }, opts);
  if (res.status < 200 || res.status >= 300) {
    throw new VendorHttpError(`fal video download failed (HTTP ${res.status})`, res.status, false);
  }
  if (res.body.length < 12 || res.body.subarray(4, 8).toString('ascii') !== 'ftyp') {
    throw new Error('Invalid fal MP4 video output (missing ftyp header)');
  }
  return res.body;
}

export async function pollFalVideoJob(
  appId: string,
  requestId: string,
  opts: FalRequestOptions & { acceptedAt?: number; model?: string; endpointId?: string } = {},
): Promise<VendorPoll> {
  const polled = await pollFalJsonJob<Record<string, unknown>>(appId, requestId, opts);
  if (polled.state !== 'done') return polled;
  const data = polled.data;
  const video = data.video && typeof data.video === 'object' ? data.video as Record<string, unknown> : undefined;
  const videoUrl = typeof video?.url === 'string' ? video.url : '';
  if (!videoUrl) {
    throw new VendorHttpError('fal completed result missing video.url', 200, false);
  }
  const bytes = await downloadFalVideo(videoUrl, opts);
  const outputSha256 = createHash('sha256').update(bytes).digest('hex');
  const duration = typeof data.duration === 'number' ? data.duration
    : typeof video?.duration === 'number' ? video.duration : undefined;
  const draftId = typeof data.draft_id === 'string' && data.draft_id.trim() ? data.draft_id.trim() : undefined;
  const draftExpiresAt = typeof data.draft_expires_at === 'number' && Number.isFinite(data.draft_expires_at)
    ? data.draft_expires_at : undefined;
  return {
    state: 'done',
    bytes,
    meta: {
      providerId: requestId,
      appId,
      ...(opts.endpointId ? { endpointId: opts.endpointId } : {}),
      ...(opts.model ? { model: opts.model } : {}),
      outputSha256,
      ...(duration !== undefined ? { duration } : {}),
      ...(typeof video?.width === 'number' ? { width: video.width } : {}),
      ...(typeof video?.height === 'number' ? { height: video.height } : {}),
      ...(typeof video?.fps === 'number' ? { fps: video.fps } : {}),
      ...(draftId ? { draftId } : {}),
      ...(draftExpiresAt !== undefined ? { draftExpiresAt } : {}),
      accountFingerprint: falAccountFingerprint(opts),
    },
  };
}

export async function runFalVideoJob(params: {
  vendor: string;
  endpointId: string;
  model: string;
  wireBody: Record<string, unknown>;
  outputPath: string;
  filename: string;
  verify?: (file: string) => Promise<void>;
  pollIntervalMs?: number;
  maxPolls?: number;
  opts?: FalRequestOptions;
  onAccepted?: (submitted: FalSubmitResult & { acceptedAt: number }) => void;
}): Promise<VendorResult> {
  const opts = params.opts ?? {};
  const now = opts.now ?? Date.now;
  let acceptedAt: number | undefined;
  let appId = falAppId(params.endpointId);
  return runVendorJob({
    vendor: params.vendor,
    appId,
    outputPath: params.outputPath,
    filename: params.filename,
    intervalMs: params.pollIntervalMs ?? 10_000,
    maxPolls: params.maxPolls ?? 180,
    verify: params.verify,
    submit: async () => {
      const submitted = await submitFalQueue(params.endpointId, params.wireBody, opts);
      appId = submitted.appId;
      acceptedAt = now();
      params.onAccepted?.({ ...submitted, acceptedAt });
      return submitted.requestId;
    },
    poll: id => pollFalVideoJob(appId, id, { ...opts, acceptedAt, model: params.model, endpointId: params.endpointId }),
  });
}

export async function runFalJsonJob<T = Record<string, unknown>>(params: {
  endpointId: string;
  wireBody: Record<string, unknown>;
  pollIntervalMs?: number;
  maxPolls?: number;
  opts?: FalRequestOptions;
  onAccepted?: (submitted: FalSubmitResult & { acceptedAt: number }) => void;
}): Promise<{ success: true; providerId: string; appId: string; data: T } | { success: false; error: string; terminal: boolean; providerId?: string }> {
  const opts = params.opts ?? {};
  const now = opts.now ?? Date.now;
  let submitted: FalSubmitResult;
  try {
    submitted = await submitFalQueue(params.endpointId, params.wireBody, opts);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      terminal: error instanceof VendorHttpError ? error.terminal : false,
    };
  }
  const acceptedAt = now();
  params.onAccepted?.({ ...submitted, acceptedAt });
  const intervalMs = params.pollIntervalMs ?? 3_000;
  const maxPolls = params.maxPolls ?? 60;
  for (let i = 0; i < maxPolls; i += 1) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, intervalMs));
    try {
      const polled = await pollFalJsonJob<T>(submitted.appId, submitted.requestId, { ...opts, acceptedAt });
      if (polled.state === 'running') continue;
      if (polled.state === 'failed') {
        return { success: false, error: polled.error, terminal: true, providerId: submitted.requestId };
      }
      return { success: true, providerId: submitted.requestId, appId: submitted.appId, data: polled.data };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        terminal: false,
        providerId: submitted.requestId,
      };
    }
  }
  return {
    success: false,
    error: `Timed out polling fal job ${submitted.requestId}`,
    terminal: false,
    providerId: submitted.requestId,
  };
}
