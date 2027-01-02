import { acceptsLocalModel } from './duration-check.js';
import { buildLtxVideoBody, executeMlxVideo, mlxVideoGenerateSchema, type MlxFileResult,
  DEFAULT_MLX_VIDEO_FRAMES, MIN_MLX_VIDEO_FRAMES, MAX_MLX_VIDEO_FRAMES, MLX_VIDEO_FRAME_STEP, MLX_VIDEO_FPS } from './mlx-serve-client.js';
import {
  acceptsLocalH3Model,
  buildFasth3Body,
  buildFasth3ExtendBody,
  buildFasth3Img2VideoBody,
  buildFasth3Text2VideoBody,
  FASTH3_EXTEND_OVERLAP_FRAMES,
  FASTH3_FRAME_LIMITS,
  fasth3ExtendSchema,
  fasth3Img2VideoSchema,
  fasth3OmniSchema,
  fasth3Text2VideoSchema,
  isLocalH3Model,
} from './fasth3-omni.js';

/** Strategies describe model behavior; MLX-Serve remains a shared transport. */
export const LOCAL_VIDEO_MODELS = {
  ltx_video_generate: {
    family: 'ltx' as const,
    operation: 'text', schema: mlxVideoGenerateSchema, defaultFrames: DEFAULT_MLX_VIDEO_FRAMES,
    frames: { min: MIN_MLX_VIDEO_FRAMES, max: MAX_MLX_VIDEO_FRAMES, step: MLX_VIDEO_FRAME_STEP, frameRate: MLX_VIDEO_FPS },
    acceptsModel: (id: string) => acceptsLocalModel('ltx_video_generate', id),
    prepare: (raw: unknown) => buildLtxVideoBody(mlxVideoGenerateSchema.parse(raw)),
  },
  fasth3_text2video: {
    family: 'h3' as const,
    operation: 'text', schema: fasth3Text2VideoSchema, frames: FASTH3_FRAME_LIMITS, defaultFrames: 124,
    acceptsModel: (id: string) => acceptsLocalH3Model('fasth3_text2video', id),
    prepare: (raw: unknown) => buildFasth3Text2VideoBody(fasth3Text2VideoSchema.parse(raw)),
  },
  fasth3_img2video: {
    family: 'h3' as const,
    operation: 'image', schema: fasth3Img2VideoSchema, frames: FASTH3_FRAME_LIMITS, defaultFrames: 124,
    acceptsModel: (id: string) => acceptsLocalH3Model('fasth3_img2video', id),
    prepare: (raw: unknown) => buildFasth3Img2VideoBody(fasth3Img2VideoSchema.parse(raw)),
  },
  fasth3_omni_reference: {
    family: 'h3' as const,
    operation: 'reference', schema: fasth3OmniSchema, frames: FASTH3_FRAME_LIMITS, defaultFrames: 124,
    acceptsModel: isLocalH3Model,
    prepare: (raw: unknown) => buildFasth3Body(fasth3OmniSchema.parse(raw)),
  },
  fasth3_extend: {
    family: 'h3' as const,
    operation: 'extend', schema: fasth3ExtendSchema, frames: FASTH3_FRAME_LIMITS, defaultFrames: 124,
    acceptsModel: (id: string) => acceptsLocalH3Model('fasth3_extend', id),
    prepare: (raw: unknown) => buildFasth3ExtendBody(fasth3ExtendSchema.parse(raw)),
  },
} as const;
export type LocalVideoTool = keyof typeof LOCAL_VIDEO_MODELS;
export function localVideoStrategy(tool: string) {
  const name = tool === 'mlx_video_generate' ? 'ltx_video_generate' : tool;
  return Object.hasOwn(LOCAL_VIDEO_MODELS, name) ? LOCAL_VIDEO_MODELS[name as LocalVideoTool] : undefined;
}
export async function generateLocalVideo(tool: string, input: unknown): Promise<MlxFileResult> {
  const strategy = localVideoStrategy(tool);
  if (!strategy) throw new Error('Unknown local video adapter: ' + tool);
  const request = strategy.schema.parse(input) as Record<string, unknown> & {
    model?: string;
    outputPath?: string;
    filename?: string;
    generateAudio?: boolean;
    trimOverlap?: boolean;
  };
  const body = strategy.prepare(request);
  const trimLeadingFrames = tool === 'fasth3_extend' && request.trimOverlap !== false ? FASTH3_EXTEND_OVERLAP_FRAMES : 0;
  return executeMlxVideo(request, body, strategy.acceptsModel, {
    muteAudio: request.generateAudio === false,
    trimLeadingFrames,
  });
}
