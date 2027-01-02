export const LTX_API_RESOLUTIONS = {
    '720p': ['1280x720', '720x1280', '720x720', '1080x720', '720x1080'],
    '1080p': ['1920x1080', '1080x1920', '1080x1080', '1620x1080', '1080x1620'],
    '1440p': ['2560x1440', '1440x2560', '1440x1440', '2160x1440', '1440x2160'],
    '4k': ['3840x2160', '2160x3840', '2160x2160', '3240x2160', '2160x3240'],
};
export const ltxApiTier = (resolution) => Object.entries(LTX_API_RESOLUTIONS).find(([, sizes]) => sizes.includes(resolution))?.[0];
/** Whole-second lengths the image endpoint takes for a model, resolution and frame rate. */
export function ltxApiSeconds(model, resolution, fps = 24) {
    const long = model === 'ltx-2-5-fast' && ['720p', '1080p'].includes(ltxApiTier(resolution) ?? '') && fps <= 25;
    return long ? [6, 8, 10, 12, 14, 16, 18, 20] : [6, 8, 10];
}
/** Longest supplied audio for audio-to-video. */
export const ltxApiAudioMax = (model, resolution) => model === 'ltx-2-5-fast' && ['720p', '1080p'].includes(ltxApiTier(resolution) ?? '') ? 20 : 10;
