import { requireEpisodeDispatch } from './episode-dispatch.js';
import { randomUUID as imageNonce } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import { existsSync, linkSync, rmSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { bareFilenameSchema, resolveOutputFile } from './media-utils.js';
import { imageMetadata, readImageMetadata } from './image-media.js';
import { geminiInputs, geminiJson, geminiOutput, geminiRequest, geminiInteraction } from './gemini-media.js';
import { VendorHttpError } from './vendor-video.js';
export const GEMINI_IMAGE_MODELS = ['gemini-nano-banana-3', 'gemini-nano-banana-2.1', 'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image', 'gemini-3-pro-image'];
const [banana3, banana21, flash, lite, pro] = GEMINI_IMAGE_MODELS;
const ratios = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const wide = [...ratios, '1:4', '4:1', '1:8', '8:1'];
const banana = { ratios: wide, referenceImages: 14, rates: { input: 1.5, text: 7.5, media: 30 }, outputTokens: { '1K': 1120, '2K': 1680, '4K': 3780 } };
export const GEMINI_IMAGE_SPECS = {
    [banana3]: { flowName: 'Nano Banana 3', flowDefault: '2K', ...banana, outputTokens: { ...banana.outputTokens, '8K': 11340 }, background: true, upscale: true },
    [banana21]: { ...banana, flowName: 'Nano Banana 2.1' },
    [flash]: { flowName: 'Nano Banana 2', ratios: wide, referenceImages: 14, rates: { input: 0.5, text: 3, media: 60 }, outputTokens: { '512px': 747, '1K': 1120, '2K': 1680, '4K': 2520 } },
    // The Lite adapter limits edits to one source. Google recommends other models for fusion.
    [lite]: { flowName: 'Nano Banana 2 Lite', ratios, referenceImages: 1, rates: { input: 0.25, text: 1.5, media: 30 }, outputTokens: { '1K': 1120 } },
    [pro]: { flowName: 'Nano Banana Pro', ratios, referenceImages: 14, rates: { input: 2, text: 12, media: 120 }, outputTokens: { '1K': 1120, '2K': 1120, '4K': 2000 } },
};
export function defaultImageTier(model) {
    return GEMINI_IMAGE_SPECS[model].flowDefault ?? '1K';
}
export const IMAGE_TIERS = ['512px', '1K', '2K', '4K', '8K'];
// Google defines tiers by area. Store portrait dimensions once and transpose for landscape.
// https://aistudio.google.com/docs/image-generation#aspect-ratios-and-image-size
const standard = {
    '1:1': '1024x1024', '1:4': '512x2048', '1:8': '384x3072', '2:3': '848x1264',
    '3:4': '896x1200', '4:5': '928x1152', '9:16': '768x1376', '9:21': '672x1584',
};
const bananaPixels = {
    '1:1': ['1024x1024', '2048x2048'], '1:4': ['512x2048', '1024x4096'], '1:8': ['352x2816', '704x5632'],
    '2:3': ['832x1248', '1664x2496'], '3:4': ['864x1152', '1752x2336'], '4:5': ['895x1120', '1817x2272'],
    '9:16': ['756x1344', '1530x2720'], '9:21': ['640x1493', '1312x3061'],
};
export function geminiPixels(model, ratio, tier) {
    const spec = GEMINI_IMAGE_SPECS[model];
    if (!spec?.ratios.includes(ratio) || !Object.hasOwn(spec.outputTokens, tier) || model === lite)
        return;
    // The published 512px 21:9 row conflicts with its aspect. Verify the actual tier and aspect instead.
    if (ratio === '21:9' && tier === '512px')
        return;
    const [w, h] = ratio.split(':').map(Number);
    const key = [Math.min(w, h), Math.max(w, h)].join(':');
    const scale = tier === '512px' ? 0.5 : parseInt(tier);
    const base = model === banana3 ? bananaPixels[key][scale === 1 ? 0 : 1] : standard[key];
    const sides = base.split('x').map(n => Number(n) * (model === banana3 && scale > 1 ? scale / 2 : scale));
    return (w > h ? sides.reverse() : sides).join('x');
}
const geminiImageFields = {
    model: z.enum(GEMINI_IMAGE_MODELS).default(banana3),
    imageSize: z.enum(IMAGE_TIERS).default('1K'),
    aspectRatio: z.enum(wide).optional(), background: z.enum(['auto', 'transparent', 'opaque']).optional(),
    outputPath: z.string().optional(), filename: bareFilenameSchema('image').refine(name => /\.png$/i.test(name), 'Use a PNG filename').optional(),
};
const geminiPrompt = z.string().trim().min(1);
const geminiTextFields = z.object({ ...geminiImageFields, prompt: geminiPrompt }).strict();
const geminiEditFields = z.object({ ...geminiImageFields, prompt: geminiPrompt.optional(), imagePath: z.string().min(1),
    refImagePaths: z.array(z.string().min(1)).max(13).optional(),
    upscale: z.boolean().optional().describe('Nano Banana 3 only. One source, no prompt or aspect ratio, 2K/4K/8K.') }).strict();
function checkGeminiImage(args, ctx) {
    const spec = GEMINI_IMAGE_SPECS[args.model];
    const invalid = (key) => ctx.addIssue({ code: 'custom', path: [key], message: 'Unsupported ' + key + ' for ' + args.model });
    if (!spec.outputTokens[args.imageSize])
        invalid('imageSize');
    if (args.aspectRatio && !spec.ratios.includes(args.aspectRatio))
        invalid('aspectRatio');
    if (args.background && !spec.background)
        invalid('background');
    if ('imagePath' in args) {
        if ((args.refImagePaths?.length ?? 0) + 1 > spec.referenceImages)
            invalid('refImagePaths');
        if (args.upscale) {
            if (!spec.upscale || args.prompt || args.refImagePaths?.length || args.aspectRatio || args.background ||
                !['2K', '4K', '8K'].includes(args.imageSize))
                invalid('upscale');
        }
        else if (!args.prompt)
            invalid('prompt');
    }
}
export const geminiImageSchema = geminiTextFields.superRefine(checkGeminiImage);
export const geminiEditSchema = geminiEditFields.superRefine(checkGeminiImage);
export function geminiAspectRatio(width, height, model) {
    const distance = (ratio) => {
        const [w, h] = ratio.split(':').map(Number);
        return Math.abs(Math.log(width * h / (height * w)));
    };
    return GEMINI_IMAGE_SPECS[model].ratios.reduce((best, r) => distance(r) < distance(best) ? r : best);
}
export function buildGeminiImageBody(args) {
    const files = 'imagePath' in args ? [args.imagePath, ...(args.refImagePaths ?? [])] : [];
    const upscale = 'upscale' in args && args.upscale;
    if (upscale) {
        const { width: w, height: h } = readImageMetadata(files[0]);
        if (Math.min(w, h) < 16 || Math.max(w, h) > 16384 || w * h > 8192 ** 2 || Math.max(w / h, h / w) > 8 ||
            args.imageSize === '8K' && Math.max(w, h) < 4096 && Math.ceil(w / 32) * Math.ceil(h / 32) <= 2048)
            throw new Error('gemini_upscale_dimensions: unsupported input dimensions for ' + args.imageSize);
    }
    return { model: args.model, store: false, input: geminiInputs(files, args.prompt),
        ...(upscale ? { generation_config: { image_config: { task: 'upscale' } } } : {}),
        response_format: { type: 'image', mime_type: 'image/png', ...(args.model === lite ? {} : { image_size: args.imageSize }),
            ...(args.aspectRatio ? { aspect_ratio: args.aspectRatio } : {}), ...(args.background ? { background: args.background } : {}) } };
}
// A synchronous store:false response can deliver a finished image without
// an interaction ID. Video polling still requires the ID.
const imageId = z.string().regex(/\S/).optional();
/** CRC for the PNG chunk type and payload. Node 20 before 20.15 lacks the native function. */
export function pngChecksum(data) {
    if (zlib.crc32)
        return zlib.crc32(data);
    let crc = 0xffffffff;
    for (const byte of data) {
        crc ^= byte;
        for (let k = 0; k < 8; k++)
            crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
}
// FFmpeg silently maps an out-of-range palette index to black. Undo the
// filter on the packed bytes before inspecting indices. Ignore row padding.
function indexedRow(data, previous, pixels, depth, palette) {
    const filter = data[0], row = data.subarray(1);
    for (let i = 0; filter && i < row.length; i++) {
        const a = row[i - 1] ?? 0, b = previous?.[i] ?? 0, c = previous?.[i - 1] ?? 0;
        let predictor = a;
        if (filter === 2)
            predictor = b;
        if (filter === 3)
            predictor = Math.floor((a + b) / 2);
        if (filter === 4) {
            const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
            predictor = da <= db && da <= dc ? a : db <= dc ? b : c;
        }
        row[i] = (row[i] + predictor) & 255;
    }
    const mask = (1 << depth) - 1;
    for (let bit = 0; bit < pixels * depth; bit += depth) {
        const index = (row[Math.floor(bit / 8)] >> (8 - depth - bit % 8)) & mask;
        if (index >= palette)
            throw new Error('PNG pixel refers to a missing palette entry');
    }
    return row;
}
// PNG stores a filter byte and a packed row for each nonempty scanline.
// Adam7 interlacing uses seven passes, each with its own origin and stride.
async function checkScanlines(header, blocks, palette) {
    const width = header.readUInt32BE(16), height = header.readUInt32BE(20);
    const depth = header[24], color = header[25], channels = [1, 0, 3, 1, 2, 0, 4][color];
    if (!channels || ![1, 2, 4, 8, 16].includes(depth) || (color === 3 ? depth === 16 : color !== 0 && depth < 8) ||
        header[26] || header[27] || header[28] > 1)
        throw new Error('Invalid PNG header');
    const passes = header[28] ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
    function* rows() {
        for (const [x, y, dx, dy] of passes) {
            if (width <= x)
                continue;
            const pixels = Math.ceil((width - x) / dx);
            const stride = 1 + Math.ceil(pixels * channels * depth / 8);
            for (let row = y; row < height; row += dy)
                yield { pixels, stride, first: row === y };
        }
    }
    const expected = rows();
    // Stream the inflated bytes so a large sheet does not require a full second raster.
    const inflater = zlib.createInflate();
    const compressed = blocks.length === 1 ? blocks[0] : Buffer.concat(blocks);
    inflater.end(compressed);
    const checkIndices = color === 3 && palette < 2 ** depth;
    let row = expected.next(), offset = 0, previous;
    const parts = [];
    for await (const data of inflater) {
        for (let pos = 0; pos < data.length;) {
            if (row.done || (offset === 0 && data[pos] > 4))
                throw new Error('Invalid PNG scanline');
            const { stride, pixels, first } = row.value;
            const count = Math.min(stride - offset, data.length - pos);
            if (checkIndices)
                parts.push(data.subarray(pos, pos + count));
            offset += count;
            pos += count;
            if (offset === stride) {
                if (checkIndices) {
                    previous = indexedRow(Buffer.concat(parts), first ? undefined : previous, pixels, depth, palette);
                    parts.length = 0;
                }
                row = expected.next();
                offset = 0;
            }
        }
    }
    if (offset || !row.done || inflater.bytesWritten !== compressed.length)
        throw new Error('PNG scanlines do not match the image header');
}
// Bound the variable-length fields used by common matrix and tone curve profiles.
function validIccTag(tag, signature) {
    const kind = tag.toString('latin1', 0, 4);
    if (tag.readUInt32BE(4) !== 0)
        return false;
    if (['rXYZ', 'gXYZ', 'bXYZ', 'wtpt', 'bkpt'].includes(signature) && kind !== 'XYZ ')
        return false;
    if (['rTRC', 'gTRC', 'bTRC', 'kTRC'].includes(signature) && kind !== 'curv' && kind !== 'para')
        return false;
    if (kind === 'XYZ ')
        return tag.length >= 20 && (tag.length - 8) % 12 === 0;
    if (kind === 'curv')
        return tag.length >= 12 && tag.readUInt32BE(8) * 2 <= tag.length - 12;
    if (kind === 'para') {
        if (tag.length < 12)
            return false;
        const count = [1, 3, 4, 5, 7][tag.readUInt16BE(8)];
        return !!count && 12 + count * 4 <= tag.length;
    }
    if (kind === 'desc')
        return tag.length >= 12 && tag.readUInt32BE(8) <= tag.length - 12;
    if (kind === 'mluc') {
        if (tag.length < 16 || tag.readUInt32BE(12) !== 12)
            return false;
        const end = 16 + tag.readUInt32BE(8) * 12;
        if (end > tag.length)
            return false;
        for (let i = 16; i < end; i += 12) {
            const size = tag.readUInt32BE(i + 4), pos = tag.readUInt32BE(i + 8);
            if (size % 2 || pos < end || pos + size > tag.length)
                return false;
        }
    }
    return true;
}
function validIccTable(bytes) {
    const tableEnd = 132 + bytes.readUInt32BE(128) * 12;
    if (tableEnd === 132 || tableEnd > bytes.length || bytes.readUInt32BE(64) > 3)
        return false;
    const tags = new Set(), ranges = new Map();
    for (let i = 132; i < tableEnd; i += 12) {
        const signature = bytes.toString('latin1', i, i + 4);
        const offset = bytes.readUInt32BE(i + 4), length = bytes.readUInt32BE(i + 8), end = offset + length;
        if (tags.has(signature) || offset < tableEnd || offset % 4 || length < 8 || end > bytes.length)
            return false;
        if (ranges.has(offset) && ranges.get(offset) !== end)
            return false;
        if (!validIccTag(bytes.subarray(offset, end), signature))
            return false;
        tags.add(signature);
        ranges.set(offset, end);
    }
    // Different tags can reference an identical payload but cannot partly overlap.
    let last = tableEnd;
    for (const [offset, end] of [...ranges].sort(([a], [b]) => a - b)) {
        if (offset < last)
            return false;
        last = end;
    }
    return true;
}
function validColorChunk(type, data, color, depth) {
    if (type === 'pHYs')
        return data.length === 9 && data[8] <= 1;
    if (type === 'iCCP') {
        const name = data.indexOf(0);
        if (name < 1 || name > 79 || data[name + 1] !== 0)
            return false;
        const keyword = data.toString('latin1', 0, name);
        if (/^ | $|  |[^\x20-\x7e\xa1-\xff]/.test(keyword))
            return false;
        const profile = zlib.inflateSync(data.subarray(name + 2), { maxOutputLength: 16 * 1024 * 1024, info: true });
        const bytes = profile.buffer;
        if (profile.engine.bytesWritten !== data.length - name - 2 || bytes.length < 132 ||
            bytes.readUInt32BE() !== bytes.length || bytes.toString('latin1', 36, 40) !== 'acsp' ||
            bytes.toString('latin1', 16, 20) !== (color === 0 || color === 4 ? 'GRAY' : 'RGB '))
            return false;
        return validIccTable(bytes);
    }
    if (type === 'sRGB')
        return data.length === 1 && data[0] < 4;
    if (type === 'sBIT')
        return data.length === [1, 0, 3, 3, 2, 0, 4][color] &&
            data.every(value => value > 0 && value <= (color === 3 ? 8 : depth));
    if (type === 'gAMA')
        return data.length === 4 && data.readInt32BE() > 0;
    if (data.length !== 32)
        return false;
    // cHRM encodes the white point and three primaries in units of 1/100000.
    for (let i = 0; i < 32; i += 8) {
        if (data.readUInt32BE(i) + data.readUInt32BE(i + 4) > 100000)
            return false;
    }
    return true;
}
// A first-frame decode can accept concatenated PNGs or animated content.
// Walk chunk boundaries so an IEND sequence inside compressed data is harmless.
async function singlePng(data) {
    if (!data)
        throw new Error('Missing Gemini image data');
    const bytes = Buffer.from(data, 'base64');
    const output = imageMetadata(bytes);
    if (output.mimeType !== 'image/png' || bytes.toString('base64') !== data)
        throw new Error('Gemini did not return the requested PNG');
    const blocks = [];
    const colors = new Set();
    const depth = bytes[24], color = bytes[25];
    let ended = false, palette = 0, transparency = false, background = false;
    for (let i = 8; i + 12 <= bytes.length;) {
        const length = bytes.readUInt32BE(i);
        const type = bytes.toString('latin1', i + 4, i + 8);
        const end = i + 8 + length;
        if (end + 4 > bytes.length || !/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type))
            break;
        if (pngChecksum(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end))
            break;
        if (type === 'IHDR' && (i !== 8 || length !== 13))
            break;
        if (/^[A-Z]/.test(type) && !['IHDR', 'PLTE', 'IDAT', 'IEND'].includes(type))
            break;
        if (type === 'acTL' || type === 'fcTL' || type === 'fdAT')
            break;
        if (['sRGB', 'sBIT', 'gAMA', 'cHRM', 'iCCP', 'pHYs'].includes(type)) {
            if ((palette && type !== 'pHYs') || blocks.length || colors.has(type) ||
                (type === 'iCCP' && colors.has('sRGB')) || (type === 'sRGB' && colors.has('iCCP')) ||
                !validColorChunk(type, bytes.subarray(i + 8, end), color, depth))
                break;
            colors.add(type);
        }
        if (type === 'PLTE') {
            if (palette || blocks.length || transparency || background || color === 0 || color === 4 ||
                !length || length % 3 || length > 768 || (color === 3 && length > 3 * 2 ** depth))
                break;
            palette = length / 3;
        }
        if (type === 'tRNS' || type === 'bKGD') {
            const alpha = type === 'tRNS';
            if (blocks.length || (alpha ? transparency || color >= 4 : background))
                break;
            if (color === 3) {
                if (alpha ? !length || length > palette : length !== 1 || bytes[i + 8] >= palette)
                    break;
            }
            else {
                // PNG stores each color sample in two bytes even at lower bit depths.
                if (length !== (color === 0 || color === 4 ? 2 : 6))
                    break;
                for (let p = i + 8; p < end; p += 2) {
                    if (bytes.readUInt16BE(p) >= 2 ** depth)
                        throw new Error('PNG color sample exceeds its bit depth');
                }
            }
            if (alpha)
                transparency = true;
            else
                background = true;
        }
        if (type === 'IDAT') {
            if (ended || (color === 3 && !palette))
                break;
            blocks.push(bytes.subarray(i + 8, end));
        }
        else if (blocks.length)
            ended = true;
        i = end + 4;
        if (type === 'IEND') {
            if (!blocks.length || length || i !== bytes.length)
                break;
            await checkScanlines(bytes, blocks, palette);
            return { bytes, output };
        }
    }
    throw new Error('Expected one complete still PNG from Gemini');
}
// PNG decoding can report incomplete rows on stderr with a zero exit status.
// Check the decoder diagnostics, CRCs and frame count before publishing the file.
function verifyStill(file) {
    const decoded = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-abort_on', 'empty_output', '-xerror',
        '-err_detect', 'crccheck+explode', '-f', 'png_pipe', '-i', file, '-frames:v', '2', '-f', 'framehash', '-'], { encoding: 'utf8', timeout: 30_000 });
    if (decoded.error)
        throw decoded.error;
    if (decoded.status !== 0 || decoded.stderr.trim() || decoded.stdout.match(/^\d+,/gm)?.length !== 1)
        throw new Error('Gemini PNG did not decode cleanly as one complete frame');
}
export async function generateGeminiImage(args) {
    const file = resolveOutputFile(args.outputPath ?? process.cwd(), args.filename ?? 'gemini-' + Date.now() + '.png', 'image');
    if (existsSync(file))
        throw new Error('image_output_exists: choose a new path');
    requireEpisodeDispatch('image', file, args);
    const body = geminiJson(buildGeminiImageBody(args));
    let imageReceipt;
    let terminal = false;
    try {
        const response = await geminiRequest('interactions', body);
        const raw = await response.json();
        // Keep each valid piece of billing evidence even when another field fails.
        const id = imageId.safeParse(raw?.id);
        const usage = geminiInteraction.shape.usage.safeParse(raw?.usage);
        const model = z.string().regex(/\S/).optional().safeParse(raw?.model);
        terminal = ['completed', 'failed', 'cancelled', 'canceled'].includes(raw?.status);
        imageReceipt = { requestId: id.data, model: model.data, usage: usage.data,
            ...(id.data && raw.model === undefined && raw.status === 'completed' ? { modelOmitted: true } : {}) };
        if (!id.success || !usage.success || !model.success || (!id.data && !model.data))
            throw new Error('Invalid Gemini image receipt');
        if (raw?.status !== 'completed' || (imageReceipt.model !== undefined && imageReceipt.model !== args.model))
            throw new Error('Unexpected Gemini image result: ' + String(raw?.status) + ' (' + imageReceipt.model + ')');
        const part = geminiOutput({ steps: geminiInteraction.shape.steps.parse(raw.steps) }, 'image');
        const { bytes, output } = await singlePng(part.data);
        const temporary = file + '.' + imageNonce() + '.tmp';
        try {
            writeFileSync(temporary, bytes, { flag: 'wx' });
            verifyStill(temporary);
            linkSync(temporary, file); // Publish only a decodable image and never replace a racing writer's file.
            return { imageReceipt, content: [{ type: 'text', text: JSON.stringify({ imagePath: file, ...imageReceipt, output }) }] };
        }
        finally {
            rmSync(temporary, { force: true });
        }
    }
    catch (error) {
        return { isError: true, imageReceipt, terminal: terminal || error instanceof VendorHttpError && error.terminal,
            content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
    }
}
