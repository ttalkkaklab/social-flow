import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as path from 'node:path';
const runProbe = promisify(execFile);
export function parseRationalFps(rate) {
    if (!rate || !/^\d+\/\d+$/.test(rate))
        return null;
    const [num, den] = rate.split('/').map(Number);
    if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den <= 0)
        return null;
    return { num, den, fps: num / den };
}
export function isExactFps(stream, targetFps) {
    const avg = parseRationalFps(stream.avg_frame_rate);
    const real = parseRationalFps(stream.r_frame_rate);
    const chosen = avg ?? real;
    if (!chosen || chosen.num !== targetFps * chosen.den)
        return false;
    if (avg && real && real.num !== targetFps * real.den)
        return false;
    return true;
}
export function streamRotationDegrees(stream) {
    const tag = stream.tags?.rotate;
    if (tag !== undefined && tag !== '') {
        const n = Number(tag);
        if (Number.isFinite(n) && n % 360 !== 0)
            return n;
    }
    for (const item of stream.side_data_list ?? []) {
        if (item.rotation !== undefined && item.rotation !== '') {
            const n = Number(item.rotation);
            if (Number.isFinite(n) && n % 360 !== 0)
                return n;
        }
    }
    return 0;
}
export async function inspectMedia(file, provider, decode = false) {
    try {
        const { stdout, stderr } = await runProbe('ffprobe', ['-v', 'error', ...(decode ? ['-count_frames'] : []),
            '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration,nb_frames,nb_read_frames:stream_tags=rotate:stream_side_data=rotation:format=format_name,duration:format_tags=major_brand',
            '-of', 'json', file], { timeout: decode ? 180_000 : 15_000 });
        const media = JSON.parse(stdout);
        if (stderr.trim() || !media.streams?.length || !media.format?.format_name)
            throw new Error('invalid media');
        return media;
    }
    catch (error) {
        if (error.code === 'ENOENT')
            throw new Error(provider + ' media validation requires ffprobe');
        throw new Error('Unreadable ' + provider + ' media: ' + path.basename(file));
    }
}
export function completeVideo(media, provider) {
    const video = media.streams.find(stream => stream.codec_type === 'video');
    const decoded = Number(video?.nb_read_frames), declared = Number(video?.nb_frames);
    if (!media.format.format_name.split(',').includes('mp4') || !video?.width || !video.height ||
        !Number.isSafeInteger(decoded) || decoded < 1 || Number.isFinite(declared) && decoded !== declared)
        throw new Error('Invalid ' + provider + ' video: expected a complete MP4 or MOV video stream');
    return video;
}
