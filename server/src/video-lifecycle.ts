/** What the managed video service asks of an engine that submits, recovers and verifies its own scene. */
import type { ToolResult } from './handlers.js';
import type { SceneVideoDirection } from './msr-opening.js';
import type { SceneTimeline } from './scene-video.js';
import type { VideoQuote } from './video-pricing.js';
import type { VideoDispatch, VideoPlan } from './video-routing.js';
import type { VideoJob } from './video-state.js';
import type { VoiceContinuity } from './video-voice.js';
import { fasth3Lifecycle } from './fasth3-lifecycle.js';
import { higgsfieldLifecycle } from './higgsfield-lifecycle.js';

/** The provider's answer an approval signs. A new quoted engine adds its own key here and in withEvidence. */
export type PlanEvidence = Required<Pick<VideoPlan, 'higgsfieldQuote'>>;

/** What a refresh learned. The service decides what it means for the stored job. */
export type Observation = { view?: Record<string, unknown> } & (
  | { state: 'unchanged' }
  | { state: 'completed'; providerId?: string; result: ToolResult }
  | { state: 'failed'; providerId?: string; evidence?: string }
  | { state: 'submitted'; providerId?: string }
  | { state: 'unknown'; providerId?: string; evidence: string }
  /** Nothing was claimed, and the provider spends one quote once. Only a quoted engine may answer this. */
  | { state: 'unclaimed'; evidence: string }
);

export interface SceneCompile {
  episode: string;
  board: Record<string, unknown>;
  members: Record<string, unknown>[];
  direction: SceneVideoDirection;
  selection: VideoPlan['selection'];
  args: Record<string, unknown>;
  requestId: string;
  maxCostUsd?: number;
  /** Resolves a folder and refuses one outside the episode. */
  output(folder: string): string;
}
export interface CompiledScene {
  args: Record<string, unknown> & { durationSeconds: number; prompt: string };
  quote: VideoQuote;
  timeline: SceneTimeline;
  template: string;
  slots: { key: string; label: string }[];
  voiceContinuity?: VoiceContinuity;
}

/** Planning for an engine priced by a live quote. Its provider must spend one quote at most once. */
export interface QuotedScene {
  /** Local and free: the board becomes the provider's request. */
  compile(request: SceneCompile): CompiledScene;
  /** Network, free: price the compiled request. */
  quote(plan: VideoPlan): Promise<PlanEvidence>;
  /** The quote a stored plan was approved with; throws when it has none. */
  evidence(plan: VideoPlan): PlanEvidence;
  promptLimit: number;
  pictureFiles(plan: VideoPlan): string[];
  /** The request field that carries this shot picture, if any. */
  pictureField(plan: VideoPlan, shotId: string, file: string, role: string): string | undefined;
}

export interface VideoLifecycle {
  /** Whether the stored plan has the shape this lifecycle runs. */
  owns(plan: VideoPlan): boolean;
  submit(plan: VideoPlan, dispatch: VideoDispatch): Promise<ToolResult>;
  /** Asks about the existing job; never submits and never writes the job state. */
  observe(plan: VideoPlan, job: VideoJob): Promise<Observation>;
  /** Throws unless the file on disk is the delivery this job recorded. */
  verify(plan: VideoPlan, job: VideoJob): Promise<void>;
  quoted?: QuotedScene;
}

const LIFECYCLES: Record<string, VideoLifecycle> = {
  higgsfield_scene: higgsfieldLifecycle,
  fasth3_text2video: fasth3Lifecycle,
  fasth3_img2video: fasth3Lifecycle,
  fasth3_omni_reference: fasth3Lifecycle,
  fasth3_extend: fasth3Lifecycle,
};
export const lifecycleFor = (tool: string): VideoLifecycle | undefined =>
  Object.hasOwn(LIFECYCLES, tool) ? LIFECYCLES[tool] : undefined;
export function lifecycleOf(plan: VideoPlan): VideoLifecycle | undefined {
  const lifecycle = lifecycleFor(plan.tool);
  return lifecycle?.owns(plan) ? lifecycle : undefined;
}
