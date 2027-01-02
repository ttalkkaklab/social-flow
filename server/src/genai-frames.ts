import sceneLimits from '../../skills/_shared/genai-scene-limits.json' with { type: 'json' };

/** Models the gateway runs in scene mode that this plugin plans for. */
export const GENAI_SCENE_MODELS = ['ltx-2.5-22b-distilled', 'minimax-h3'] as const;
/** LTX renders 8k+1 frames in 25..361. A scene renders the next count up and the extra frames belong to its last shot. */
export const GENAI_SCENE_FRAMES = { min: 25, max: 361, step: 8 } as const;
export const H3_FRAMES = sceneLimits.h3Frames;
/** MiniMax H3 long-take extension (`extend_544`): 22-frame overlap trimmed at 544p, 102..323 net-new frames on 17k grid. */
export const H3_EXTEND_OVERLAP_FRAMES = 22;
export const H3_EXTEND_FRAMES = {
  min: H3_FRAMES.min - H3_EXTEND_OVERLAP_FRAMES,
  max: H3_FRAMES.max - H3_EXTEND_OVERLAP_FRAMES,
  step: H3_FRAMES.step,
  offset: 0,
  fps: H3_FRAMES.fps,
} as const;
export const H3_GENERATION_ID_RE = /^[0-9a-f]{32}$/;
export function genaiExtendFrames(frames: number, holdToMinDuration = false) {
  const rounded = H3_EXTEND_FRAMES.step * Math.ceil(Math.max(1, frames) / H3_EXTEND_FRAMES.step);
  return holdToMinDuration ? Math.max(H3_EXTEND_FRAMES.min, rounded) : rounded;
}
export function genaiSceneFrames(frames: number, model?: string, holdToMinDuration = false) {
  if (model === 'minimax-h3') {
    const rounded = H3_FRAMES.step * Math.ceil(Math.max(0, frames - H3_FRAMES.offset) / H3_FRAMES.step) + H3_FRAMES.offset;
    return holdToMinDuration ? Math.max(H3_FRAMES.min, rounded) : rounded;
  }
  return Math.max(GENAI_SCENE_FRAMES.min, GENAI_SCENE_FRAMES.step * Math.ceil((frames - 1) / GENAI_SCENE_FRAMES.step) + 1);
}

/** Preserve selected geometry; the live gateway validates its current backend's supported sizes. */
export function genaiV2Resolution(saved: string): string {
  return saved;
}
