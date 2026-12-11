import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestRaw } from '../dist/http.js';

// Regression: MLX image edits with several reference pictures took over five minutes and every
// one failed at 302 s, because Node's fetch stops waiting for headers at 300 s without an agent.
test('a request allowed more than five minutes waits on its own agent', async () => {
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => { seen.push(init.dispatcher); return new Response('ok'); };
  try {
    await requestRaw('post', 'http://127.0.0.1:1/x', {}, {}, 15 * 60_000);
    await requestRaw('post', 'http://127.0.0.1:1/x', {}, {}, 10_000);
  } finally { globalThis.fetch = original; }
  assert.ok(seen[0], 'a 15-minute request carries an agent');
  assert.equal(seen[1], undefined);
});
