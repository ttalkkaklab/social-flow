import { createHash } from 'node:crypto';
import * as zlib from 'node:zlib';
import { imageMetadata } from './image-media.js';
export const EPUB_GENERATOR_VERSION = '1.0.0';
const MAX_ZIP_UINT32 = 0xffffffff;
const MAX_ZIP_ENTRIES = 0xffff;
const UTF8_FLAG = 0x0800;
/** IEEE CRC-32 compatible with Node 20.0+ (zlib.crc32 arrived in Node 20.15). */
export function crc32(data) {
    const native = zlib.crc32;
    if (typeof native === 'function')
        return native(data) >>> 0;
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
        crc ^= data[i];
        for (let bit = 0; bit < 8; bit++) {
            crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}
// Reject XML 1.0 illegal control characters and lone UTF-16 surrogates so the
// output never breaks strict XML parsers such as EPUBCheck or Kindle Previewer.
export function assertValidXmlText(value, label) {
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ||
            code === 0xfffe ||
            code === 0xffff) {
            throw new Error(`epub_invalid_xml_char: illegal control code 0x${code.toString(16)} in ${label}`);
        }
        if (code >= 0xd800 && code <= 0xdbff) {
            const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
            if (next < 0xdc00 || next > 0xdfff) {
                throw new Error(`epub_invalid_unicode: lone high surrogate in ${label}`);
            }
            i++;
        }
        else if (code >= 0xdc00 && code <= 0xdfff) {
            throw new Error(`epub_invalid_unicode: lone low surrogate in ${label}`);
        }
    }
    return value;
}
export function escapeXml(value, label = 'text') {
    assertValidXmlText(value, label);
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function validateZipEntryName(name) {
    if (!name || name.startsWith('/') || name.includes('\\') || name.includes('\0')) {
        throw new Error(`epub_invalid_entry_path: ${name}`);
    }
    const segments = name.split('/');
    if (segments.some(seg => seg === '' || seg === '.' || seg === '..')) {
        throw new Error(`epub_invalid_entry_path: ${name}`);
    }
    return name;
}
function dosTimestamp(date) {
    const year = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const hours = date.getUTCHours();
    const minutes = date.getUTCMinutes();
    const seconds = Math.floor(date.getUTCSeconds() / 2);
    return {
        time: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
        date: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
    };
}
/**
 * Pure-Node ZIP archive builder tailored for EPUB OCF compliance.
 * - First entry (when `mimetype`) is stored uncompressed with zero extra fields.
 * - Remaining entries use raw DEFLATE (method 8) with UTF-8 flag bit 11 set consistently.
 * - Rejects duplicate paths after Unicode NFC normalization + case folding, and rejects ZIP64 sizes.
 */
export function buildZip(entries, mtime = new Date('2026-01-01T00:00:00Z')) {
    if (entries.length === 0)
        throw new Error('epub_empty_archive');
    if (entries.length > MAX_ZIP_ENTRIES)
        throw new Error('epub_zip64_unsupported: too many entries');
    const seenNormalized = new Set();
    const { time, date } = dosTimestamp(mtime);
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const entry of entries) {
        const cleanName = validateZipEntryName(entry.name);
        const foldKey = cleanName.normalize('NFC').toLowerCase();
        if (seenNormalized.has(foldKey)) {
            throw new Error(`epub_duplicate_entry: ${cleanName}`);
        }
        seenNormalized.add(foldKey);
        const nameBytes = Buffer.from(cleanName, 'utf8');
        const rawData = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
        if (rawData.length > MAX_ZIP_UINT32) {
            throw new Error(`epub_zip64_unsupported: entry ${cleanName} exceeds 4GiB`);
        }
        const store = Boolean(entry.store);
        const compressed = store ? rawData : zlib.deflateRawSync(rawData, { level: 9 });
        const method = store ? 0 : 8;
        const checksum = crc32(rawData);
        // Keep mimetype header completely bare per EPUB OCF 3.3 (no extra field; UTF-8 flag unnecessary for pure ASCII).
        const isAscii = /^[\x20-\x7e]+$/.test(cleanName);
        const flags = isAscii ? 0 : UTF8_FLAG;
        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4); // version needed: 2.0
        localHeader.writeUInt16LE(flags, 6);
        localHeader.writeUInt16LE(method, 8);
        localHeader.writeUInt16LE(time, 10);
        localHeader.writeUInt16LE(date, 12);
        localHeader.writeUInt32LE(checksum, 14);
        localHeader.writeUInt32LE(compressed.length, 18);
        localHeader.writeUInt32LE(rawData.length, 22);
        localHeader.writeUInt16LE(nameBytes.length, 26);
        localHeader.writeUInt16LE(0, 28); // extra length = 0
        if (offset > MAX_ZIP_UINT32)
            throw new Error('epub_zip64_unsupported: offset exceeds 4GiB');
        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(20, 4); // version made by
        centralHeader.writeUInt16LE(20, 6); // version needed
        centralHeader.writeUInt16LE(flags, 8);
        centralHeader.writeUInt16LE(method, 10);
        centralHeader.writeUInt16LE(time, 12);
        centralHeader.writeUInt16LE(date, 14);
        centralHeader.writeUInt32LE(checksum, 16);
        centralHeader.writeUInt32LE(compressed.length, 20);
        centralHeader.writeUInt32LE(rawData.length, 24);
        centralHeader.writeUInt16LE(nameBytes.length, 28);
        centralHeader.writeUInt16LE(0, 30); // extra length
        centralHeader.writeUInt16LE(0, 32); // comment length
        centralHeader.writeUInt16LE(0, 34); // disk number
        centralHeader.writeUInt16LE(0, 36); // internal attrs
        centralHeader.writeUInt32LE(0, 38); // external attrs
        centralHeader.writeUInt32LE(offset, 42);
        localParts.push(localHeader, nameBytes, compressed);
        centralParts.push(centralHeader, nameBytes);
        offset += localHeader.length + nameBytes.length + compressed.length;
    }
    const centralBuffer = Buffer.concat(centralParts);
    if (offset > MAX_ZIP_UINT32 || centralBuffer.length > MAX_ZIP_UINT32) {
        throw new Error('epub_zip64_unsupported: archive exceeds 4GiB');
    }
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralBuffer.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localParts, centralBuffer, eocd]);
}
function renderInlineMarkdown(raw, label) {
    // Escape all XML first so raw HTML tags, scripts, or event handlers can never survive.
    let escaped = escapeXml(raw, label);
    escaped = escaped.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    escaped = escaped.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    escaped = escaped.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    return escaped;
}
/**
 * Constrained Markdown-to-XHTML converter for novel prose.
 * Intentionally disallows raw HTML, scripts, remote images, and arbitrary links.
 */
export function markdownToXhtmlBlocks(markdown, label = 'chapter') {
    assertValidXmlText(markdown, label);
    const normalized = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    const blocks = [];
    let paragraphLines = [];
    let quoteLines = [];
    const flushParagraph = () => {
        if (!paragraphLines.length)
            return;
        const html = paragraphLines.map(line => renderInlineMarkdown(line.trim(), label)).join('<br/>');
        blocks.push(`<p>${html}</p>`);
        paragraphLines = [];
    };
    const flushQuote = () => {
        if (!quoteLines.length)
            return;
        const html = quoteLines.map(line => `<p>${renderInlineMarkdown(line.trim(), label)}</p>`).join('');
        blocks.push(`<blockquote>${html}</blockquote>`);
        quoteLines = [];
    };
    for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
            flushParagraph();
            flushQuote();
            continue;
        }
        if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
            flushParagraph();
            flushQuote();
            blocks.push('<hr class="scene-break"/>');
            continue;
        }
        const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
        if (headingMatch) {
            flushParagraph();
            flushQuote();
            const level = Math.min(6, headingMatch[1].length + 1);
            blocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2].trim(), label)}</h${level}>`);
            continue;
        }
        if (trimmed.startsWith('>')) {
            flushParagraph();
            quoteLines.push(trimmed.replace(/^>\s?/, ''));
            continue;
        }
        flushQuote();
        paragraphLines.push(trimmed);
    }
    flushParagraph();
    flushQuote();
    return blocks.join('\n');
}
function normalizeModifiedIso(value) {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime()))
        throw new Error('epub_invalid_modified_timestamp');
    return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
const NOVEL_CSS = `body {
  font-family: "Pretendard", "Noto Serif KR", "Noto Serif", Georgia, serif;
  line-height: 1.8;
  margin: 1.2em;
  color: #18181b;
}
h1, h2, h3 {
  font-weight: 700;
  line-height: 1.35;
  margin-top: 1.6em;
  margin-bottom: 0.8em;
  page-break-after: avoid;
}
p {
  margin: 0 0 0.85em 0;
  text-indent: 0;
}
blockquote {
  margin: 1em 1.2em;
  padding-left: 0.9em;
  border-left: 2px solid #a1a1aa;
  color: #3f3f46;
}
hr.scene-break {
  border: 0;
  border-top: 1px solid #d4d4d8;
  width: 36%;
  margin: 1.8em auto;
}
.chapter-part {
  font-size: 0.85em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #71717a;
  margin-bottom: 0.3em;
}
.cover-page {
  margin: 0;
  padding: 0;
  text-align: center;
}
.cover-page img {
  max-width: 100%;
  max-height: 100vh;
  object-fit: contain;
}
`;
function coverExtension(mimeType) {
    if (mimeType === 'image/jpeg')
        return 'jpg';
    if (mimeType === 'image/png')
        return 'png';
    if (mimeType === 'image/webp')
        return 'webp';
    throw new Error(`epub_unsupported_cover_mime: ${mimeType}`);
}
export function buildEpub(input) {
    if (!input.title.trim())
        throw new Error('epub_missing_title');
    if (!input.author.trim())
        throw new Error('epub_missing_author');
    if (!input.language.trim())
        throw new Error('epub_missing_language');
    if (!input.identifier.trim())
        throw new Error('epub_missing_identifier');
    if (!input.chapters.length)
        throw new Error('epub_no_chapters');
    const modifiedIso = normalizeModifiedIso(input.modifiedIso);
    const lang = escapeXml(input.language.trim(), 'language');
    const bookTitle = escapeXml(input.title.trim(), 'title');
    const author = escapeXml(input.author.trim(), 'author');
    const identifier = escapeXml(input.identifier.trim(), 'identifier');
    const sortedChapters = [...input.chapters].sort((a, b) => a.order - b.order);
    const entries = [];
    // Entry #1 MUST be uncompressed exact 20-byte ASCII mimetype per EPUB 3.3 OCF.
    entries.push({
        name: 'mimetype',
        data: Buffer.from('application/epub+zip', 'ascii'),
        store: true,
    });
    entries.push({
        name: 'META-INF/container.xml',
        data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>\n` +
            `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n` +
            `  <rootfiles>\n` +
            `    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>\n` +
            `  </rootfiles>\n` +
            `</container>\n`, 'utf8'),
    });
    entries.push({
        name: 'OEBPS/styles/novel.css',
        data: Buffer.from(NOVEL_CSS, 'utf8'),
    });
    const manifestItems = [
        `    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
        `    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
        `    <item id="css" href="styles/novel.css" media-type="text/css"/>`,
    ];
    const spineItems = [];
    let coverInfo;
    let coverMetaXml = '';
    if (input.cover) {
        const meta = imageMetadata(input.cover.bytes);
        const ext = coverExtension(meta.mimeType);
        const coverHref = `images/cover.${ext}`;
        coverInfo = {
            mediaType: meta.mimeType,
            width: meta.width,
            height: meta.height,
            pixels: meta.width * meta.height,
            bytes: meta.bytes,
        };
        entries.push({ name: `OEBPS/${coverHref}`, data: input.cover.bytes });
        manifestItems.push(`    <item id="cover-image" href="${coverHref}" media-type="${meta.mimeType}" properties="cover-image"/>`);
        coverMetaXml = `    <meta name="cover" content="cover-image"/>\n`;
        if (!input.omitHtmlCoverPage) {
            const coverAlt = escapeXml(input.cover.alt || `${input.title.trim()} cover`, 'cover-alt');
            const coverXhtml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
                `<!DOCTYPE html>\n` +
                `<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${lang}" lang="${lang}">\n` +
                `<head><meta charset="utf-8"/><title>${bookTitle}</title><link rel="stylesheet" type="text/css" href="styles/novel.css"/></head>\n` +
                `<body class="cover-page"><img src="${coverHref}" alt="${coverAlt}"/></body>\n` +
                `</html>\n`;
            entries.push({ name: 'OEBPS/cover.xhtml', data: Buffer.from(coverXhtml, 'utf8') });
            manifestItems.push(`    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>`);
            spineItems.push(`    <itemref idref="cover-page"/>`);
        }
    }
    const navLis = [];
    const ncxPoints = [];
    for (let idx = 0; idx < sortedChapters.length; idx++) {
        const ch = sortedChapters[idx];
        const seq = String(idx + 1).padStart(4, '0');
        const itemId = `ch-${seq}`;
        const href = `text/ch-${seq}.xhtml`;
        const chLang = escapeXml((ch.language || input.language).trim(), `chapter-${seq}-language`);
        const chTitle = escapeXml(ch.title.trim() || `Chapter ${idx + 1}`, `chapter-${seq}-title`);
        const partHeader = ch.part?.trim()
            ? `<p class="chapter-part">${escapeXml(ch.part.trim(), `chapter-${seq}-part`)}</p>\n`
            : '';
        const bodyHtml = markdownToXhtmlBlocks(ch.markdown, `chapter-${seq}`);
        const xhtml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
            `<!DOCTYPE html>\n` +
            `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${chLang}" lang="${chLang}">\n` +
            `<head>\n` +
            `  <meta charset="utf-8"/>\n` +
            `  <title>${chTitle}</title>\n` +
            `  <link rel="stylesheet" type="text/css" href="../styles/novel.css"/>\n` +
            `</head>\n` +
            `<body>\n` +
            `  <section epub:type="chapter" id="${itemId}">\n` +
            `    ${partHeader}<h1>${chTitle}</h1>\n` +
            `${bodyHtml}\n` +
            `  </section>\n` +
            `</body>\n` +
            `</html>\n`;
        entries.push({ name: `OEBPS/${href}`, data: Buffer.from(xhtml, 'utf8') });
        manifestItems.push(`    <item id="${itemId}" href="${href}" media-type="application/xhtml+xml"/>`);
        spineItems.push(`    <itemref idref="${itemId}"/>`);
        navLis.push(`      <li><a href="${href}">${chTitle}</a></li>`);
        ncxPoints.push(`    <navPoint id="navPoint-${idx + 1}" playOrder="${idx + 1}">\n` +
            `      <navLabel><text>${chTitle}</text></navLabel>\n` +
            `      <content src="${href}"/>\n` +
            `    </navPoint>`);
    }
    const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<!DOCTYPE html>\n` +
        `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">\n` +
        `<head>\n` +
        `  <meta charset="utf-8"/>\n` +
        `  <title>${bookTitle}</title>\n` +
        `  <link rel="stylesheet" type="text/css" href="styles/novel.css"/>\n` +
        `</head>\n` +
        `<body>\n` +
        `  <nav epub:type="toc" id="toc">\n` +
        `    <h1>${bookTitle}</h1>\n` +
        `    <ol>\n` +
        `${navLis.join('\n')}\n` +
        `    </ol>\n` +
        `  </nav>\n` +
        `</body>\n` +
        `</html>\n`;
    entries.push({ name: 'OEBPS/nav.xhtml', data: Buffer.from(navXhtml, 'utf8') });
    const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">\n` +
        `  <head>\n` +
        `    <meta name="dtb:uid" content="${identifier}"/>\n` +
        `    <meta name="dtb:depth" content="1"/>\n` +
        `    <meta name="dtb:totalPageCount" content="0"/>\n` +
        `    <meta name="dtb:maxPageNumber" content="0"/>\n` +
        `  </head>\n` +
        `  <docTitle><text>${bookTitle}</text></docTitle>\n` +
        `  <navMap>\n` +
        `${ncxPoints.join('\n')}\n` +
        `  </navMap>\n` +
        `</ncx>\n`;
    entries.push({ name: 'OEBPS/toc.ncx', data: Buffer.from(tocNcx, 'utf8') });
    const optionalMeta = [
        input.subtitle?.trim() ? `    <meta property="title-type" refines="#pub-title">main</meta>\n` : '',
        input.publisher?.trim() ? `    <dc:publisher>${escapeXml(input.publisher.trim(), 'publisher')}</dc:publisher>\n` : '',
        input.rights?.trim() ? `    <dc:rights>${escapeXml(input.rights.trim(), 'rights')}</dc:rights>\n` : '',
        input.description?.trim() ? `    <dc:description>${escapeXml(input.description.trim(), 'description')}</dc:description>\n` : '',
    ].join('');
    const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="${lang}">\n` +
        `  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n` +
        `    <dc:identifier id="pub-id">${identifier}</dc:identifier>\n` +
        `    <dc:title id="pub-title">${bookTitle}</dc:title>\n` +
        `    <dc:language>${lang}</dc:language>\n` +
        `    <dc:creator>${author}</dc:creator>\n` +
        `    <meta property="dcterms:modified">${modifiedIso}</meta>\n` +
        optionalMeta +
        coverMetaXml +
        `  </metadata>\n` +
        `  <manifest>\n` +
        `${manifestItems.join('\n')}\n` +
        `  </manifest>\n` +
        `  <spine toc="ncx">\n` +
        `${spineItems.join('\n')}\n` +
        `  </spine>\n` +
        `</package>\n`;
    entries.push({ name: 'OEBPS/content.opf', data: Buffer.from(contentOpf, 'utf8') });
    const zipBytes = buildZip(entries, new Date(modifiedIso));
    return {
        bytes: zipBytes,
        sha256: createHash('sha256').update(zipBytes).digest('hex'),
        entryCount: entries.length,
        entries: entries.map(e => e.name),
        ...(coverInfo ? { coverInfo } : {}),
        generatorVersion: EPUB_GENERATOR_VERSION,
    };
}
/** Generate a single-file, script-free, sanitized offline HTML reader preview (`file://`). */
export function buildOfflineReaderHtml(input) {
    const lang = escapeXml(input.language.trim() || 'ko', 'language');
    const title = escapeXml(input.title.trim(), 'title');
    const subtitle = input.subtitle?.trim() ? `<p class="reader-subtitle">${escapeXml(input.subtitle.trim(), 'subtitle')}</p>` : '';
    const author = escapeXml(input.author.trim(), 'author');
    const description = input.description?.trim() ? `<p class="reader-blurb">${escapeXml(input.description.trim(), 'description')}</p>` : '';
    const sorted = [...input.chapters].sort((a, b) => a.order - b.order);
    const toc = sorted
        .map((ch, idx) => `<li><a href="#ch-${idx + 1}">${escapeXml(ch.title.trim() || `Chapter ${idx + 1}`, `toc-${idx + 1}`)}</a></li>`)
        .join('\n');
    const sections = sorted
        .map((ch, idx) => {
        const part = ch.part?.trim() ? `<p class="chapter-part">${escapeXml(ch.part.trim(), `part-${idx + 1}`)}</p>` : '';
        const heading = escapeXml(ch.title.trim() || `Chapter ${idx + 1}`, `heading-${idx + 1}`);
        return `<article class="reader-chapter" id="ch-${idx + 1}">\n${part}<h2>${heading}</h2>\n${markdownToXhtmlBlocks(ch.markdown, `reader-ch-${idx + 1}`)}\n</article>`;
    })
        .join('\n');
    return (`<!doctype html>\n<html lang="${lang}">\n<head>\n` +
        `<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n` +
        `<title>${title}</title>\n<style>\n` +
        `body{margin:0;background:#f8f9fb;color:#18181b;font:16px/1.85 system-ui,-apple-system,sans-serif;}\n` +
        `.reader-shell{max-width:740px;margin:0 auto;padding:40px 24px 96px;}\n` +
        `.reader-header{padding-bottom:28px;border-bottom:1px solid #e4e4e7;margin-bottom:28px;}\n` +
        `.reader-header h1{margin:0 0 8px;font-size:32px;line-height:1.25;}\n` +
        `.reader-subtitle,.reader-author,.reader-blurb{color:#52525b;margin:6px 0;}\n` +
        `.reader-toc{background:#fff;border:1px solid #e4e4e7;border-radius:14px;padding:18px 22px;margin-bottom:40px;}\n` +
        `.reader-toc ol{margin:10px 0 0;padding-left:20px;}\n` +
        `.reader-toc a{color:#2563eb;text-decoration:none;}\n` +
        `.reader-chapter{background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px 28px;margin-bottom:28px;}\n` +
        `.reader-chapter h2{margin:0 0 18px;font-size:22px;line-height:1.35;}\n` +
        `.chapter-part{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#71717a;margin:0 0 6px;}\n` +
        `blockquote{margin:16px 0;padding:8px 16px;border-left:3px solid #cbd5e1;color:#3f3f46;background:#f8fafc;}\n` +
        `hr.scene-break{border:0;border-top:1px solid #e4e4e7;width:36%;margin:26px auto;}\n` +
        `</style>\n</head>\n<body>\n<main class="reader-shell">\n` +
        `<header class="reader-header"><h1>${title}</h1>${subtitle}<p class="reader-author">${author}</p>${description}</header>\n` +
        `<nav class="reader-toc" aria-label="Table of contents"><strong>Contents</strong><ol>\n${toc}\n</ol></nav>\n` +
        `${sections}\n</main>\n</body>\n</html>\n`);
}
