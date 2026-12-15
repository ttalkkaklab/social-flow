import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as path from 'node:path';

const runProbe = promisify(execFile);

export interface MediaStream {
  codec_type: string; codec_name: string; width?: number; height?: number; r_frame_rate?: string;
  duration?: string; nb_frames?: string; nb_read_frames?: string;
}
export interface MediaFacts { streams: MediaStream[]; format: {format_name: string; duration?: string; tags?: {major_brand?: string}} }

export async function inspectMedia(file: string, provider: string, decode = false): Promise<MediaFacts> {
  try {
    const { stdout, stderr } = await runProbe('ffprobe', ['-v', 'error', ...(decode ? ['-count_frames'] : []),
      '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,duration,nb_frames,nb_read_frames:format=format_name,duration:format_tags=major_brand',
      '-of', 'json', file], { timeout: decode ? 180_000 : 15_000 });
    const media = JSON.parse(stdout) as MediaFacts;
    if (stderr.trim() || !media.streams?.length || !media.format?.format_name) throw new Error('invalid media');
    return media;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(provider + ' media validation requires ffprobe');
    throw new Error('Unreadable ' + provider + ' media: ' + path.basename(file));
  }
}

export function completeVideo(media: MediaFacts, provider: string) {
  const video = media.streams.find(stream => stream.codec_type === 'video');
  const decoded = Number(video?.nb_read_frames), declared = Number(video?.nb_frames);
  if (!media.format.format_name.split(',').includes('mp4') || !video?.width || !video.height ||
      !Number.isSafeInteger(decoded) || decoded < 1 || Number.isFinite(declared) && decoded !== declared)
    throw new Error('Invalid ' + provider + ' video: expected a complete MP4 or MOV video stream');
  return video;
}
