/** Local evidence for a requested listening review of the assembled episode. */
import path from 'node:path';
import { z } from 'zod';
import { hostReview } from './host-review.js';
import { transcriptCheckSchema } from './tts-quality.js';

export const finalSpeechSchema = z.object({
  mediaPath: z.string().min(1), expectedText: z.string().trim().min(1).max(12000),
  language: z.string().trim().min(2).max(80), delivery: z.string().trim().min(1).max(2000),
  transcriptCheck: transcriptCheckSchema.optional(),
  segments: z.array(z.object({ startSeconds: z.number().finite().nonnegative(), expectedText: z.string().trim().min(1).max(1000) }).strict()).min(1).max(1000).optional(),
}).strict();
export async function reviewFinalSpeech(input: z.infer<typeof finalSpeechSchema>): Promise<Record<string, unknown>> {
  const { segments, mediaPath, ...brief } = finalSpeechSchema.parse(input);
  return { ...await hostReview({ mediaPath: path.resolve(mediaPath), mode: 'audio', brief: JSON.stringify(brief) }), segments: segments ?? [] };
}
