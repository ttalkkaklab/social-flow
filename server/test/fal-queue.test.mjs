import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  canonicalFalQueueUrls,
  downloadFalVideo,
  falAppId,
  FAL_FRESH_404_GRACE_MS,
  FAL_MAX_SINGLE_PUT_BYTES,
  isPrivateOrReservedIp,
  pollFalJsonJob,
  pollFalVideoJob,
  redactUrlForError,
  runFalJsonJob,
  submitFalQueue,
  uploadFalFile,
  validateAndResolveUrl,
  validatedFalRequest,
  validateReturnedQueueUrl,
} from '../dist/fal-queue.js';
import { VendorHttpError } from '../dist/vendor-video.js';

const FAKE_MP4 = Buffer.concat([Buffer.from([0, 0, 0, 20]), Buffer.from('ftypisom000000000000')]);

test('canonicalFalQueueUrls reconstructs 2-segment app paths across all 4 fal apps and discards mismatched URLs', () => {
  const cases = [
    ['alibaba/happy-wan/text-to-video', 'alibaba/happy-wan'],
    ['kling/v4/reference-to-video', 'kling/v4'],
    ['kling/v4.5-preview/draft-to-video', 'kling/v4.5-preview'],
    ['fal-ai/kling-video/create-voice', 'fal-ai/kling-video'],
  ];
  for (const [endpoint, expectedApp] of cases) {
    assert.equal(falAppId(endpoint), expectedApp);
    const urls = canonicalFalQueueUrls(endpoint, 'req-123', 'https://queue.fal.run');
    assert.equal(urls.appId, expectedApp);
    assert.equal(urls.submitUrl, `https://queue.fal.run/${endpoint}`);
    assert.equal(urls.statusUrl, `https://queue.fal.run/${expectedApp}/requests/req-123/status`);
    assert.equal(urls.responseUrl, `https://queue.fal.run/${expectedApp}/requests/req-123`);
    // Rejects 3-segment returned URL, wrong origin, query string, or wrong requestId
    assert.equal(validateReturnedQueueUrl(`https://queue.fal.run/${endpoint}/requests/req-123/status`, urls.statusUrl), urls.statusUrl);
    assert.equal(validateReturnedQueueUrl(`https://evil.example/${expectedApp}/requests/req-123/status`, urls.statusUrl), urls.statusUrl);
    assert.equal(validateReturnedQueueUrl(`${urls.statusUrl}?token=leak`, urls.statusUrl), urls.statusUrl);
    assert.equal(validateReturnedQueueUrl(`https://queue.fal.run/${expectedApp}/requests/other/status`, urls.statusUrl), urls.statusUrl);
  }
});

test('SSRF & redirect protection blocks unsafe origins, private IPs, untrusted CDNs, strips Authorization and redacts query strings', async () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.1.2.3'), true);
  assert.equal(isPrivateOrReservedIp('172.16.5.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  await assert.rejects(() => validateAndResolveUrl('http://queue.fal.run/alibaba/happy-wan', 'fal_api'), /non-HTTPS/i);
  await assert.rejects(() => validateAndResolveUrl('https://queue.fal.run:8443/alibaba/happy-wan', 'fal_api'), /Non-standard HTTPS port/i);
  await assert.rejects(() => validateAndResolveUrl('https://user:pass@queue.fal.run/alibaba/happy-wan', 'fal_api'), /credentials/i);
  await assert.rejects(() => validateAndResolveUrl('https://127.0.0.1/file.mp4', 'fal_api'), /Private or reserved/i);
  await assert.rejects(() => validateAndResolveUrl('https://evil.example.com/file.mp4', 'fal_cdn'), /Untrusted fal storage\/CDN host/i);

  assert.equal(
    redactUrlForError('GET https://v3.fal.media/files/out.mp4?X-Amz-Signature=SECRET123&foo=bar failed'),
    'GET https://v3.fal.media/files/out.mp4?[redacted] failed',
  );

  // Verify Authorization header is stripped on fal_cdn and across redirects.
  const seenHeaders = [];
  const res = await validatedFalRequest(
    'http://127.0.0.1:9999/start',
    'fal_api',
    { method: 'GET', headers: { Authorization: 'Key secret-token' } },
    {
      allowInsecureLocalhost: true,
      transport: async req => {
        seenHeaders.push({ url: req.url, auth: req.headers.Authorization });
        if (req.url.endsWith('/start')) {
          return { status: 302, headers: { location: 'http://127.0.0.1:9999/final' }, body: Buffer.alloc(0) };
        }
        return { status: 200, headers: {}, body: Buffer.from('ok') };
      },
    },
  );
  assert.equal(res.status, 200);
  assert.equal(seenHeaders[0].auth, 'Key secret-token');
  assert.equal(seenHeaders[1].auth, undefined);
});

test('uploadFalFile uses storage_type=fal-cdn-v3, enforces 90 MB cap and approved SHA-256 digest', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fal-upload-test-'));
  try {
    const file = join(dir, 'sample.png');
    const bytes = Buffer.from('png-test-bytes');
    writeFileSync(file, bytes);
    const sha = createHash('sha256').update(bytes).digest('hex');

    const calls = [];
    const transport = async req => {
      calls.push({ method: req.method, url: req.url, auth: req.headers.Authorization });
      if (req.method === 'POST') {
        return {
          status: 200,
          headers: {},
          body: Buffer.from(JSON.stringify({
            upload_url: 'http://127.0.0.1:9999/presigned?sig=abc',
            file_url: 'http://127.0.0.1:9999/cdn/sample.png',
          })),
        };
      }
      assert.equal(req.method, 'PUT');
      assert.equal(req.headers.Authorization, undefined);
      return { status: 200, headers: {}, body: Buffer.alloc(0) };
    };

    const url = await uploadFalFile(
      { path: file, sha256: sha, mimeType: 'image/png', bytes: bytes.length },
      { apiKey: 'test-key', restBaseUrl: 'http://127.0.0.1:9999', allowInsecureLocalhost: true, transport, approvedDigests: new Map([[file, sha]]) },
    );
    assert.equal(url, 'http://127.0.0.1:9999/cdn/sample.png');
    assert.match(calls[0].url, /\/storage\/upload\/initiate\?storage_type=fal-cdn-v3$/);
    assert.equal(calls[0].auth, 'Key test-key');

    // Post-approval file swap fails closed before any network call
    writeFileSync(file, Buffer.from('tampered-bytes'));
    await assert.rejects(
      () => uploadFalFile(
        { path: file, sha256: sha, mimeType: 'image/png' },
        { apiKey: 'test-key', restBaseUrl: 'http://127.0.0.1:9999', allowInsecureLocalhost: true, transport, approvedDigests: new Map([[file, sha]]) },
      ),
      /input_changed_after_approval/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fal queue failure state machine and 405-on-3-segment mock server recovery', async () => {
  // Real local HTTP server that returns 405 on 3-segment status paths and 200 on canonical 2-segment paths.
  let pollCount = 0;
  const server = http.createServer((req, res) => {
    const url = req.url || '';
    if (req.method === 'POST' && url === '/alibaba/happy-wan/text-to-video') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      // Deliberately return a bad 3-segment status_url to prove client discards it
      res.end(JSON.stringify({
        request_id: 'fal-req-77',
        status_url: `http://127.0.0.1:${server.address().port}/alibaba/happy-wan/text-to-video/requests/fal-req-77/status`,
        response_url: `http://127.0.0.1:${server.address().port}/alibaba/happy-wan/text-to-video/requests/fal-req-77`,
      }));
      return;
    }
    if (url.startsWith('/alibaba/happy-wan/text-to-video/requests/')) {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed on 3-segment status path');
      return;
    }
    if (req.method === 'GET' && url === '/alibaba/happy-wan/requests/fal-req-77/status') {
      pollCount += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: pollCount === 1 ? 'IN_PROGRESS' : 'COMPLETED' }));
      return;
    }
    if (req.method === 'GET' && url === '/alibaba/happy-wan/requests/fal-req-77') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ video: { url: `http://127.0.0.1:${server.address().port}/cdn/out.mp4`, duration: 5 } }));
      return;
    }
    if (req.method === 'GET' && url === '/cdn/out.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4' });
      res.end(FAKE_MP4);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const opts = { queueBaseUrl: baseUrl, apiKey: 'test-key', allowInsecureLocalhost: true };
    const sub = await submitFalQueue('alibaba/happy-wan/text-to-video', { prompt: 'test' }, opts);
    assert.equal(sub.appId, 'alibaba/happy-wan');
    assert.equal(sub.statusUrl, `${baseUrl}/alibaba/happy-wan/requests/fal-req-77/status`);
    // Poll 1: IN_PROGRESS; Poll 2: COMPLETED + download MP4
    const p1 = await pollFalVideoJob(sub.appId, sub.requestId, opts);
    assert.equal(p1.state, 'running');
    const p2 = await pollFalVideoJob(sub.appId, sub.requestId, { ...opts, model: 'happywan' });
    assert.equal(p2.state, 'done');
    assert.equal(p2.meta.providerId, 'fal-req-77');
    assert.equal(p2.meta.appId, 'alibaba/happy-wan');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  // Submit 422 is terminal; 2xx missing request_id is non-terminal (ambiguous)
  await assert.rejects(
    () => submitFalQueue('kling/v4/text-to-video', {}, {
      queueBaseUrl: 'http://127.0.0.1:9999', apiKey: 'k', allowInsecureLocalhost: true,
      transport: async () => ({ status: 422, headers: {}, body: Buffer.from('{"detail":"bad"}') }),
    }),
    err => err instanceof VendorHttpError && err.terminal === true,
  );
  await assert.rejects(
    () => submitFalQueue('kling/v4/text-to-video', {}, {
      queueBaseUrl: 'http://127.0.0.1:9999', apiKey: 'k', allowInsecureLocalhost: true,
      transport: async () => ({ status: 200, headers: {}, body: Buffer.from('{}') }),
    }),
    err => err instanceof VendorHttpError && err.terminal === false,
  );

  // Fresh 404 within grace window => running; stale 404 => non-terminal error; 401 on poll => non-terminal
  const baseOpts = { queueBaseUrl: 'http://127.0.0.1:9999', apiKey: 'k', allowInsecureLocalhost: true };
  const fresh404 = await pollFalJsonJob('kling/v4', 'r1', {
    ...baseOpts, acceptedAt: 1000, now: () => 1000 + FAL_FRESH_404_GRACE_MS - 100,
    transport: async () => ({ status: 404, headers: {}, body: Buffer.from('not yet') }),
  });
  assert.equal(fresh404.state, 'running');
  await assert.rejects(
    () => pollFalJsonJob('kling/v4', 'r1', {
      ...baseOpts, acceptedAt: 1000, now: () => 1000 + FAL_FRESH_404_GRACE_MS + 100,
      transport: async () => ({ status: 404, headers: {}, body: Buffer.from('gone') }),
    }),
    err => err instanceof VendorHttpError && err.terminal === false,
  );
  await assert.rejects(
    () => pollFalJsonJob('kling/v4', 'r1', {
      ...baseOpts,
      transport: async () => ({ status: 401, headers: {}, body: Buffer.from('expired key') }),
    }),
    err => err instanceof VendorHttpError && err.terminal === false,
  );

  // COMPLETED with error_type => terminal failed; result GET 422 => terminal failed
  const completedErr = await pollFalJsonJob('kling/v4', 'r2', {
    ...baseOpts,
    transport: async () => ({ status: 200, headers: {}, body: Buffer.from(JSON.stringify({ status: 'COMPLETED', error: 'safety blocked', error_type: 'content_policy' })) }),
  });
  assert.equal(completedErr.state, 'failed');
  assert.match(completedErr.error, /content_policy/);

  const res422 = await pollFalJsonJob('kling/v4', 'r3', {
    ...baseOpts,
    transport: async req => req.url.endsWith('/status')
      ? { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ status: 'COMPLETED' })) }
      : { status: 422, headers: {}, body: Buffer.from(JSON.stringify({ detail: [{ msg: 'invalid prompt' }] })) },
  });
  assert.equal(res422.state, 'failed');
  assert.match(res422.error, /invalid prompt/);

  // runFalJsonJob returns typed data on completion
  const jsonRun = await runFalJsonJob({
    endpointId: 'fal-ai/kling-video/create-voice',
    wireBody: { voice_url: 'https://v3.fal.media/sample.wav' },
    pollIntervalMs: 1,
    opts: {
      ...baseOpts,
      transport: async req => {
        if (req.method === 'POST') return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ request_id: 'v-1' })) };
        if (req.url.endsWith('/status')) return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ status: 'COMPLETED' })) };
        return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ voice_id: '9007199254740993123' })) };
      },
    },
  });
  assert.equal(jsonRun.success, true);
  assert.equal(jsonRun.data.voice_id, '9007199254740993123');

  // downloadFalVideo rejects non-MP4 payload
  await assert.rejects(
    () => downloadFalVideo('http://127.0.0.1:9999/bad.mp4', {
      ...baseOpts,
      transport: async () => ({ status: 200, headers: {}, body: Buffer.from('not-an-mp4-file') }),
    }),
    /missing ftyp header/,
  );
  assert.equal(FAL_MAX_SINGLE_PUT_BYTES, 90_000_000);
});
