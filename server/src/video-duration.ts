import { HOSTED_VIDEO_ROUTES } from './hosted-video-routes.js';
import { minimumDuration } from '../../skills/_shared/video-duration.js';
import { astraDurationTools, videoDurationLimits } from './duration-check.js';
export { assessVideoDuration, videoDurationLimits } from './duration-check.js';

export const DURATION_TOOLS = [
  'seedance_text2video', 'seedance_img2video', 'seedance_reference',
  ...astraDurationTools,
  'astra_genai_msr', 'astra_genai_reference', 'mlx_video_generate', 'ltx_video_generate',
  'fasth3_text2video', 'fasth3_img2video', 'fasth3_omni_reference', 'fasth3_extend',
  ...Object.keys(HOSTED_VIDEO_ROUTES).filter(tool => HOSTED_VIDEO_ROUTES[tool].seconds && !HOSTED_VIDEO_ROUTES[tool].excludeRequiredSeconds), 'minimax_img2video', 'minimax_reference', 'heygen_img2video', 'heygen_reference',
] as const;

/** Resolve required playback coverage into the shortest supported request, without I/O. */
export function resolveVideoDuration(tool: string, input: Record<string, unknown>) {
  if (input.requiredSeconds === undefined) return { args: input, timing: null };
  if (!(DURATION_TOOLS as readonly string[]).includes(tool)) throw new Error('requiredSeconds is not supported for ' + tool);
  for (const key of ['duration', 'durationSeconds', 'numFrames', 'frames', 'autoDuration', 'audioMaxDuration']) {
    if (input[key] !== undefined) throw new Error('requiredSeconds is mutually exclusive with ' + key + '; supply the shot need or an exact legacy request, not both');
  }
  const timing = minimumDuration(input.requiredSeconds as number, videoDurationLimits(tool, input)!);
  const { requiredSeconds: _required, ...args } = input;
  if (timing.numFrames !== undefined) {
    args.numFrames = timing.numFrames + (tool === 'fasth3_extend' ? 1 : 0);
  } else {
    args.durationSeconds = timing.durationSeconds;
  }
  return { args, timing };
}
