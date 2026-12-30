import { hostReview } from './host-review.js';
import { z } from 'zod';
import { characterTargetSchema } from './voice-target.js';

export const actingReviewSchema = z.object({
  audioPath: z.string().min(1), expectedText: z.string().trim().min(1).max(4000),
  direction: z.string().trim().min(1).max(2000), language: z.string().default('ko'),
  requestedBy: z.string().trim().min(1).max(1000), outputPath: z.string().min(1),
  characterTarget: characterTargetSchema.optional(),
}).strict();

/** Prepare local audio for the host LLM; never call an evaluator API. */
export async function reviewActing(input: z.infer<typeof actingReviewSchema>) {
  const request = actingReviewSchema.parse(input);
  return hostReview({ mediaPath: request.audioPath, mode: 'audio', brief: JSON.stringify(request) });
}
