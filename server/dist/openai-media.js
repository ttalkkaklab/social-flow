import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { imageMetadata } from './image-media.js';
import { mimeFor } from './openai-transport.js';
export function bytesOf(value) {
    if (!value || value.length > 96 * 1024 * 1024 || value.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value))
        throw new Error('image_invalid_base64');
    const bytes = Buffer.from(value, 'base64');
    if (bytes.toString('base64') !== value)
        throw new Error('image_invalid_base64');
    return bytes;
}
function decode(input, alpha = false) {
    try {
        return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-abort_on', 'empty_output', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
            ...(alpha ? ['-frames:v', '1', '-vf', 'format=rgba,alphaextract', '-pix_fmt', 'gray', '-f', 'rawvideo'] : ['-f', 'null']), 'pipe:1'], { input, timeout: 30000, maxBuffer: 34 * 1024 * 1024, stdio: 'pipe' });
    }
    catch {
        throw new Error('image_decode_failed');
    }
}
export function raster(bytes, mime, role) {
    const info = imageMetadata(bytes);
    if (mime && info.mimeType !== mime)
        throw new Error('image_mime_mismatch');
    if (info.width * info.height > 33554432 || bytes.length >= 50 * 1024 * 1024)
        throw new Error('image_input_too_large');
    const alpha = decode(bytes, !!role);
    if (role && (alpha.length !== info.width * info.height || !alpha.includes(0) ||
        (role === 'markup' && !alpha.some(x => x > 0))))
        throw new Error('image_' + role + '_requires_alpha');
    return info;
}
// Parse a conservative static subset. Never render arbitrary provider XML in a browser.
const staticSvg = String.raw `
import sys, re, json, xml.etree.ElementTree as ET
s=sys.stdin.buffer.read().decode('utf-8-sig').strip()
s=re.sub(r'^<\?xml\s+[^?]*\?>','',s)
if '<!' in s or '<?' in s or '\x00' in s: raise ValueError()
root=ET.fromstring(s)
ns='{http://www.w3.org/2000/svg}'
if root.tag != ns+'svg': raise ValueError()
tags='svg g path rect circle ellipse line polyline polygon defs title desc text tspan clipPath mask linearGradient radialGradient stop pattern marker symbol use'.split()
for e in root.iter():
    if not e.tag.startswith(ns) or e.tag[len(ns):] not in tags: raise ValueError()
    for k,v in e.attrib.items():
        key=k.split('}')[-1].lower()
        if key.startswith('on') or key in ['style','src','base'] or re.search(r'[\\@]|/\*|javascript:|data:|https?:|//',v,re.I): raise ValueError()
        if key=='href' and not re.fullmatch('#[a-zA-Z0-9_.-]+',v): raise ValueError()
        if 'url' in v.lower() and not re.fullmatch(r'url\(#[a-zA-Z0-9_.-]+\)',v): raise ValueError()
b=root.get('viewBox','').replace(',',' ').split()
def side(key,i):
    raw=root.get(key)
    n=float(raw.removesuffix('px')) if raw else float(b[i])
    if not 0<n<=16384 or n!=int(n): raise ValueError()
    return int(n)
print(json.dumps([side('width',2),side('height',3)]))
`;
function special(bytes, a) {
    const meta = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), mimeType: mimeFor(a.outputFormat) };
    if (a.outputFormat === 'svg') {
        try {
            if (bytes.length > 8 * 1024 * 1024)
                throw new Error();
            const [width, height] = JSON.parse(execFileSync('python3', ['-I', '-c', staticSvg], { input: bytes, timeout: 5000, stdio: 'pipe' }).toString());
            return { ...meta, width, height };
        }
        catch {
            throw new Error('image_svg_unsafe_or_invalid');
        }
    }
    if (!/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6)) || bytes.at(-1) !== 59)
        throw new Error('image_gif_invalid');
    const width = bytes.readUInt16LE(6), height = bytes.readUInt16LE(8), frames = a.frameCount ?? 9;
    if (width * height * frames > 67108864)
        throw new Error('image_gif_pixel_limit');
    // Graphics Control Extensions record delays in hundredths of a second.
    let pos = 13 + ((bytes[10] & 128) ? 3 << (1 + (bytes[10] & 7)) : 0), delay = 0;
    const delays = [];
    const blocks = () => { while (pos < bytes.length && bytes[pos])
        pos += 1 + bytes[pos]; pos++; };
    while (pos < bytes.length - 1) {
        const tag = bytes[pos++];
        if (tag === 33) {
            if (bytes[pos++] === 249 && bytes[pos] === 4)
                delay = 10 * bytes.readUInt16LE(pos + 2);
            blocks();
        }
        else if (tag === 44) {
            const flags = bytes[pos + 8];
            if (bytes.readUInt16LE(pos + 4) * bytes.readUInt16LE(pos + 6) > width * height)
                throw new Error('image_gif_bounds');
            pos += 10 + ((flags & 128) ? 3 << (1 + (flags & 7)) : 0);
            blocks();
            delays.push(delay);
            delay = 0;
            if (delays.length > frames)
                throw new Error('image_gif_frames');
        }
        else
            throw new Error('image_gif_invalid');
    }
    if (pos !== bytes.length - 1 || delays.length !== frames || delays.some(d => d !== Math.round((a.frameDurationMs ?? 200) / 10) * 10))
        throw new Error('image_gif_timing');
    decode(bytes);
    return { ...meta, width, height, frames, delays };
}
export function verifyOpenAIOutput(bytes, a) {
    const info = ['svg', 'gif'].includes(a.outputFormat) ? special(bytes, a) : raster(bytes, mimeFor(a.outputFormat), a.background === 'transparent' ? 'transparent' : undefined);
    if (a.size !== 'auto' && info.width + 'x' + info.height !== a.size)
        throw new Error('image_output_size_mismatch');
    return info;
}
