import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../dist/config.js';
import { generateLyriaSong } from '../dist/music-song-client.js';

/** Silent 48 kHz 16-bit stereo WAV, the format Lyria 4 itself returns. */
function wav(seconds) {
  const bytes = seconds * 192_000, header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + bytes, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
  header.writeUInt32LE(48_000, 24); header.writeUInt32LE(192_000, 28);
  header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(bytes, 40);
  return Buffer.concat([header, Buffer.alloc(bytes)]);
}

// A Files API reference expires after 48 hours and takes every later edit of the song with it.
test('the longest reference Lyria accepts travels inline, so its edit chain outlives the 48-hour upload', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'lyria-song-')), key = config.geminiApiKey;
  config.geminiApiKey = 'fake-key';
  t.after(() => { config.geminiApiKey = key; rmSync(dir, { recursive: true, force: true }); });
  const refAudioPath = join(dir, 'reference.wav');
  writeFileSync(refAudioPath, wav(307));

  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    calls.push({ url: request.url, body: request.url.includes('/upload/') ? undefined : await request.json() });
    if (request.url.includes('/upload/')) return new Response('{}', { status: 400 });
    return Response.json({ id: 'song-1', status: 'completed', steps: [{ type: 'model_output', content: [
      { type: 'audio', mime_type: 'audio/mpeg', data: Buffer.from('mp3').toString('base64') }] }] });
  });

  const song = await generateLyriaSong({ prompt: 'Build a band around this piano.', refAudioPath, outputPath: dir });
  assert.equal(song.refTransport, 'inline');
  assert.equal(calls.length, 1);
  const audio = calls[0].body.input.find(part => part.type === 'audio');
  assert.equal(audio.uri, undefined);
  assert.equal(Buffer.byteLength(audio.data, 'base64'), 307 * 192_000 + 44);
});
