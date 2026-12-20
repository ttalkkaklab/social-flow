import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
const exec = promisify(execFile);
const fraction = z.number().min(0).max(1);
const point = z.object({ x: fraction, y: fraction }).strict();
const index = z.number().int().min(0).max(1199);
export const actionFrames = z.array(index).min(1).max(12).refine(list => new Set(list).size === list.length, 'Use distinct frame indices');
export const actionTrace = z.object({
    label: z.string().trim().min(1).max(120), view: z.enum(['locked', 'translating']),
    clickTolerancePx: z.number().finite().positive().max(100),
    markSource: z.enum(['native_pixel_picker', 'manual_estimate']),
    marks: z.array(z.object({ frame: index, subject: point, a: point, b: point, breakBefore: z.boolean().optional() }).strict()).min(3).max(64),
}).strict();
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const mean = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const length = (p) => Math.hypot(p.x, p.y);
export function traceMotion(trace, pts, width, height) {
    const pixel = (p) => ({ x: p.x * width, y: p.y * height });
    const marks = trace.marks.map(m => ({ ...m, subject: pixel(m.subject), a: pixel(m.a), b: pixel(m.b) }));
    const e = trace.clickTolerancePx;
    const minimumSpan = Math.max(48, .08 * Math.min(width, height));
    const span = (m) => length(sub(m.a, m.b));
    const intervals = [];
    let start = marks[0];
    for (const [i, to] of marks.entries()) {
        if (!Number.isFinite(pts[to.frame]))
            throw new Error('Trace frame outside this take');
        if (!i)
            continue;
        const from = marks[i - 1];
        const elapsed = pts[to.frame] - pts[from.frame];
        if (!(elapsed > 0))
            throw new Error('Mark distinct frames in increasing presentation order');
        const bounds = { from: from.frame, to: to.frame, elapsed };
        if (to.breakBefore) {
            intervals.push({ ...bounds, inconclusive: 'declared break' });
            start = to;
            continue;
        }
        const reasons = new Set();
        for (const m of [start, from, to])
            if (span(m) < minimumSpan || span(m) <= 2 * e)
                reasons.add('short anchor span');
        for (const prior of [start, from]) {
            const a = sub(to.a, prior.a), b = sub(to.b, prior.b);
            if (length(sub(a, b)) > 4 * e)
                reasons.add('anchors disagree');
            if (trace.view === 'locked' && Math.max(length(a), length(b)) > 2 * e)
                reasons.add('lock drift');
        }
        const raw = sub(to.subject, from.subject);
        const a = sub(to.a, from.a), b = sub(to.b, from.b);
        const camera = mean(a, b);
        const drift = (length(sub(a, b)) + 4 * e) / (span(from) - 2 * e);
        if (drift >= 1)
            reasons.add('unbounded similarity drift');
        if (reasons.size) {
            intervals.push({ ...bounds, raw, camera, inconclusive: [...reasons].join(', ') });
            continue;
        }
        const residual = sub(raw, camera);
        const radius = length(sub(from.subject, mean(from.a, from.b)));
        const speed = length(residual) / elapsed, uncertainty = (4 * e + drift * (radius + 2 * e + length(residual))) / ((1 - drift) * elapsed);
        intervals.push({ ...bounds, raw, camera, residual, pixelsPerSecond: speed, heightsPerSecond: speed / height,
            clickOnlyPxPerSecond: 4 * e / elapsed, uncertaintyPxPerSecond: uncertainty, uncertaintyHeightsPerSecond: uncertainty / height });
    }
    return { label: trace.label, view: trace.view, markSource: trace.markSource, coarse: trace.markSource === 'manual_estimate',
        clickTolerancePx: e, minimumSpan, intervals, limits: 'Displacements in native pixels. Bounds assume the stated radial click error and same-depth similarity motion. Parallax, cuts, occlusion and incorrect anchors can defeat them. No contact, physics or quality verdict.' };
}
export async function actionEvidence(file, directory, origin, duration, frames = [], trace) {
    if (duration > 120)
        throw new Error('Use at most 120 seconds and at most 1200 decoded frames for action evidence');
    const { stdout } = await exec('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_streams', '-of', 'json', file], { timeout: 15000, maxBuffer: 1048576 });
    const stream = JSON.parse(stdout).streams[0];
    if (!stream || stream.disposition?.attached_pic || Number(stream.tags?.rotate) || stream.side_data_list?.some((r) => r.side_data_type === 'Display Matrix') ||
        stream.width * stream.height > 16777216)
        throw new Error('Use an untransformed video stream up to 16 megapixels');
    const ordered = [...new Set([...frames, ...trace?.marks.map(m => m.frame) ?? []])].sort((a, b) => a - b);
    if (ordered.length * stream.width * stream.height > 160000000)
        throw new Error('Split this trace into smaller overlapping runs below 160 megapixels');
    const pick = ordered.map(n => 'eq(n,' + n + ')').join('+') || '0';
    // Observe integer PTS before selecting. Both paths use the same demuxer, decoder and filter instance.
    // Decode one sentinel frame beyond the limit. Never report a partial derivation as the complete clip.
    const { stderr } = await exec('ffmpeg', ['-hide_banner', '-nostdin', '-nostats', '-xerror', '-copyts', '-noautorotate', '-i', file,
        '-map', '0:v:0', '-an', '-vf', "trim=end_frame=1201,showinfo=checksum=0,select='" + pick + "'",
        '-fps_mode', 'passthrough', ...(ordered.length ? ['-c:v', 'png', '-start_number', '0', join(directory, 'native-%d.png')] : ['-f', 'null', '-'])], { timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
    const configs = [...stderr.matchAll(/\[Parsed_showinfo_\d+ [^\]]+\] config in time_base: (\d+)\/(\d+)/g)];
    if (configs.length !== 1)
        throw new Error('Expected one stable video time base');
    const tick = Number(configs[0][1]) / Number(configs[0][2]);
    const pts = [];
    let unknownAspect = false;
    for (const line of stderr.split(/\r?\n/)) {
        if (!/\[Parsed_showinfo_\d+ [^\]]+\]\s+n:/.test(line))
            continue;
        const row = line.match(/\bn:\s*(\d+)\s+pts:\s*(-?\d+)\s+.*?\bsar:(\d+)\/(\d+)\s+s:(\d+)x(\d+)\s+i:P\b/);
        // Some native H3 files leave SAR unset. Frame order and timestamps remain
        // observable on the coded raster, but distances need confirmed square pixels.
        const missing = row?.[3] === '0' && row[4] === '1';
        if (!row || Number(row[1]) !== pts.length || !Number.isSafeInteger(Number(row[2])) ||
            (missing ? !!trace : row[3] !== row[4] || !Number(row[3])) || (pts.length && missing !== unknownAspect) ||
            Number(row[5]) !== stream.width || Number(row[6]) !== stream.height)
            throw new Error('Require indexed progressive frames with constant geometry and PTS. Motion traces require verified square pixels.');
        unknownAspect = missing;
        const seconds = Number(row[2]) * tick - origin;
        if (!Number.isFinite(seconds) || !(tick > 0) || pts.length && seconds <= pts.at(-1))
            throw new Error('Ambiguous video presentation times');
        pts.push(seconds);
    }
    if (!pts.length || pts.length > 1200)
        throw new Error('Action evidence requires 1–1200 decoded frames');
    const stills = ordered.map((frame, i) => {
        const path = join(directory, 'native-' + i + '.png');
        if (pts[frame] === undefined || !statSync(path, { throwIfNoEntry: false })?.size)
            throw new Error('Requested frame outside this take');
        return { frame, seconds: pts[frame], path };
    });
    if (statSync(join(directory, 'native-' + stills.length + '.png'), { throwIfNoEntry: false }))
        throw new Error('Unexpected extra frames');
    return { width: stream.width, height: stream.height, pts, stills,
        ...(unknownAspect && { pixelAspect: 'unknown', warning: 'Native raster only. Do not measure distance or speed without a verified pixel aspect ratio.' }),
        ...(trace && { trace: traceMotion(trace, pts, stream.width, stream.height) }) };
}
