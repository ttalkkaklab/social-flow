/** Local evidence for a requested acting or camera review; the host records the observations. */
import { z } from 'zod';
import { hostReview } from './host-review.js';

export const actingReviewSchema = z.object({
  mediaPath: z.string().min(1), expectedText: z.string().max(8000).default(''),
  direction: z.string().trim().min(20).max(12000),
  mode: z.enum(['audiovisual', 'audio', 'video']).default('audiovisual'),
  focus: z.enum(['performance', 'cinematography']).default('performance'),
  retryTransportFailure: z.boolean().default(false),
  requestedBy: z.string().trim().min(1).max(200), reason: z.string().trim().min(10).max(1000),
}).strict().refine(value => value.focus !== 'cinematography' || value.mode === 'video', {
  message: 'Cinematography focus requires mode video; audio and performance reviews remain separate', path: ['mode'],
});

export async function reviewActing(input: z.infer<typeof actingReviewSchema>) {
  const request = actingReviewSchema.parse(input);
  return hostReview({ mediaPath: request.mediaPath, mode: request.mode, brief: JSON.stringify(request) });
}
