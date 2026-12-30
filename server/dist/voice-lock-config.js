import { z } from 'zod';
export const VOICE_LOCK_MODEL = 'eleven_multilingual_sts_v2';
const REFERENCE_AUDIO_URL_MESSAGE = 'referenceAudioUrl must be an absolute http(s) URL, not a local or relative path';
function isAbsoluteHttpUrl(value) {
    let url;
    try {
        url = new URL(value);
    }
    catch {
        return false;
    }
    return url.protocol === 'http:' || url.protocol === 'https:';
}
export const voiceLockConfigSchema = z.object({
    enabled: z.boolean().default(true),
    model: z.literal(VOICE_LOCK_MODEL).default(VOICE_LOCK_MODEL),
    removeBackgroundNoise: z.boolean().default(true),
    referenceAudioUrl: z.string().trim().min(1).max(2000).refine(isAbsoluteHttpUrl, { message: REFERENCE_AUDIO_URL_MESSAGE }).optional(),
}).strict();
