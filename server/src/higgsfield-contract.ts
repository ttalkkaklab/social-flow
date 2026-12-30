/** Model inputs and the gateway receipt approved with a storyboard scene. */
import { z } from 'zod';

export const HIGGSFIELD_ORIGIN = 'https://genai.astravision.co.kr';
export const HIGGSFIELD_MUSE = 'muse_video_2_0';
export const HIGGSFIELD_MODELS = {
  seedance_2_5: { resolutions: ['480p', '720p', '1080p', '4k'], imageLimit: 30, audioLimit: 10, videoLimit: 10 },
  seedance_2_5_flash: { resolutions: ['480p', '720p'], imageLimit: 10, audioLimit: 5, videoLimit: 5 },
  magi_2: { resolutions: ['1080p'], imageLimit: 10, audioLimit: 5, videoLimit: 5 },
  [HIGGSFIELD_MUSE]: {
    resolutions: ['720p'], imageLimit: 20, audioLimit: 5, videoLimit: 5,
    modes: ['generate', 'video_edit', 'video_extend'] as const,
    durationRange: [4, 30], minVideoSeconds: 4, maxVideoSecondsTotal: 30,
    nativeAllDeliveries: true, audioToggle: false, nativeAudio: true,
    openingImage: false, endingImage: false, referenceLabels: 'at_compact',
    promptReference: 'skills/generate-cut-videos/references/prompt-muse.md',
  },
};
type HiggsfieldModel = keyof typeof HIGGSFIELD_MODELS;
export const model = z.enum(Object.keys(HIGGSFIELD_MODELS) as [HiggsfieldModel, ...HiggsfieldModel[]]);
const ratios = z.enum(['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
export const higgsfieldOptions = z
  .object({
    model: model.optional(),
    resolution: z.string().optional(),
    aspectRatio: ratios.optional(),
    generateAudio: z.boolean().optional(),
    maxCredits: z.number().finite().nonnegative().optional(),
    reserveUsd: z.number().finite().nonnegative().optional(),
    outputPath: z.string().optional(),
    filename: z.string().optional(),
  })
  .strict();
export const roleSchema = z.enum([
  'start_image',
  'end_image',
  'image_references',
  'audio_references',
  'video_references',
]);
export type HiggsfieldRole = z.infer<typeof roleSchema>;
export interface HiggsfieldAsset {
  role: HiggsfieldRole;
  sourcePath: string;
}
export interface HiggsfieldScene {
  model: z.infer<typeof model>;
  mode?: typeof HIGGSFIELD_MODELS[typeof HIGGSFIELD_MUSE]['modes'][number];
  prompt: string;
  resolution: string;
  aspectRatio: z.infer<typeof ratios>;
  durationSeconds: number;
  generateAudio: boolean;
  medias: HiggsfieldAsset[];
  outputPath: string;
  filename: string;
  reserveUsd: number;
  maxCredits?: number;
}
const confirmedMedia = z.object({
  role: roleSchema,
  value: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export const quoteSchema = z.object({
  id: z.string().uuid(),
  workspace_id: z.string().min(1),
  request_key: z.string().regex(/^[a-f0-9]{64}$/),
  quote_ref: z.string().min(1),
  credits: z.number().finite().nonnegative(),
  gateway_origin: z.literal(HIGGSFIELD_ORIGIN),
  medias: z.array(confirmedMedia),
});
export type HiggsfieldQuote = z.infer<typeof quoteSchema>;
export const receiptSchema = quoteSchema.extend({
  status: z.enum(['quoted', 'submitting', 'submitted', 'completed', 'failed']),
  adjustments: z.record(z.unknown()).default({}),
  job_id: z.string().min(1).nullable(),
  result_url: z.string().nullable(),
  detail: z.string().nullable(),
});
export type HiggsfieldReceipt = z.infer<typeof receiptSchema>;
