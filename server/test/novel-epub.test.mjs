import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as zlib from 'node:zlib';
import { buildEpub, buildOfflineReaderHtml, buildZip, crc32 } from '../dist/novel-epub.js';

// Minimal valid 1x1 PNG bytes for cover tests.
function tinyPng() {
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(Buffer.from([0, 255, 0, 0]));
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function parseZipEntries(buf) {
  const entries = [];
  let off = 0;
  while (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const flags = buf.readUInt16LE(off + 6);
    const method = buf.readUInt16LE(off + 8);
    const expectedCrc = buf.readUInt32LE(off + 14);
    const compSize = buf.readUInt32LE(off + 18);
    const uncompSize = buf.readUInt32LE(off + 22);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
    const dataStart = off + 30 + nameLen + extraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    const raw = method === 0 ? comp : zlib.inflateRawSync(comp);
    assert.equal(raw.length, uncompSize, `size mismatch for ${name}`);
    assert.equal(crc32(raw), expectedCrc, `crc32 mismatch for ${name}`);
    entries.push({ name, flags, method, extraLen, raw });
    off = dataStart + compSize;
  }
  return entries;
}

describe('novel-epub', () => {
  it('writes OCF-compliant EPUB 3.3 with uncompressed mimetype, valid XML escaping, nav + NCX, and cover options', () => {
    const built = buildEpub({
      identifier: 'urn:uuid:11111111-1111-4111-8111-111111111111',
      title: 'A & B <The Return>',
      author: 'Kim "Writer" & Co.',
      language: 'ko',
      description: '설명 <script>alert(1)</script>',
      modifiedIso: '2026-12-19T12:00:00.000Z',
      cover: { bytes: tinyPng(), alt: 'Cover <1>' },
      chapters: [
        { id: 'c1', order: 1, title: '1화 & 시작', part: '1부', markdown: '첫 문장 **강조**.\n\n---\n\n<script>bad()</script>\n\n> 인용문' },
        { id: 'c2', order: 2, title: '2화: 전환', markdown: '둘째 문장 *기울임*.' },
      ],
    });

    const entries = parseZipEntries(built.bytes);
    assert.equal(entries[0].name, 'mimetype');
    assert.equal(entries[0].method, 0);
    assert.equal(entries[0].extraLen, 0);
    assert.equal(entries[0].raw.toString('ascii'), 'application/epub+zip');
    assert.equal(entries[0].raw.length, 20);

    const byName = new Map(entries.map(e => [e.name, e.raw.toString('utf8')]));
    assert.ok(byName.get('META-INF/container.xml').includes('OEBPS/content.opf'));
    const opf = byName.get('OEBPS/content.opf');
    assert.ok(opf.includes('version="3.0"'));
    assert.ok(opf.includes('A &amp; B &lt;The Return&gt;'));
    assert.ok(opf.includes('properties="cover-image"'));
    assert.ok(opf.includes('<meta name="cover" content="cover-image"/>'));
    assert.ok(byName.has('OEBPS/cover.xhtml'));
    assert.ok(byName.get('OEBPS/nav.xhtml').includes('text/ch-0001.xhtml'));
    assert.ok(byName.get('OEBPS/toc.ncx').includes('text/ch-0002.xhtml'));

    const ch1 = byName.get('OEBPS/text/ch-0001.xhtml');
    assert.ok(ch1.includes('<strong>강조</strong>'));
    assert.ok(ch1.includes('&lt;script&gt;bad()&lt;/script&gt;'));
    assert.ok(!ch1.includes('<script>bad()'));
    assert.ok(ch1.includes('<hr class="scene-break"/>'));

    const kdpBuilt = buildEpub({
      identifier: 'urn:uuid:11111111-1111-4111-8111-111111111111',
      title: 'The Return',
      author: 'Kim',
      language: 'en',
      cover: { bytes: tinyPng() },
      omitHtmlCoverPage: true,
      chapters: [{ id: 'c1', order: 1, title: 'Ch 1', markdown: 'Hello world.' }],
    });
    assert.equal(kdpBuilt.entries.includes('OEBPS/cover.xhtml'), false);
    assert.equal(kdpBuilt.entries.includes('OEBPS/images/cover.png'), true);
  });

  it('rejects illegal XML control characters, lone surrogates, and duplicate normalized ZIP paths', () => {
    assert.throws(
      () =>
        buildEpub({
          identifier: 'urn:uuid:2',
          title: 'Bad\x07Title',
          author: 'A',
          language: 'en',
          chapters: [{ id: 'c1', order: 1, title: 'Ch 1', markdown: 'ok' }],
        }),
      /epub_invalid_xml_char/,
    );
    assert.throws(
      () =>
        buildEpub({
          identifier: 'urn:uuid:2',
          title: 'OK',
          author: 'A',
          language: 'en',
          chapters: [{ id: 'c1', order: 1, title: 'Ch 1', markdown: 'bad \uD800 surrogate' }],
        }),
      /epub_invalid_unicode/,
    );
    assert.throws(
      () =>
        buildZip([
          { name: 'OEBPS/a.txt', data: Buffer.from('1') },
          { name: 'OEBPS/A.txt', data: Buffer.from('2') },
        ]),
      /epub_duplicate_entry/,
    );
  });

  it('produces script-free sanitized offline reader HTML', () => {
    const html = buildOfflineReaderHtml({
      identifier: 'urn:uuid:3',
      title: '독자 <미리보기>',
      author: '작가',
      language: 'ko',
      chapters: [{ id: 'c1', order: 1, title: '1화', markdown: '<img src=x onerror=alert(1)>' }],
    });
    assert.ok(!html.includes('<script'));
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  });
});
