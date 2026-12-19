import type { SeedanceBinding } from './seedance-bindings.js';
import type { PrepareMuseContext } from './muse-video.js';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface ApprovedExecutionContext {
  requireApproved: boolean;
  bundle?: {
    tool: string;
    model: string;
    accountFingerprint?: string;
    approvedDigests: ReadonlyMap<string, string>;
    prepared?: unknown;
  };
}

/** Provider receipts must be durable before polling; this also works across concurrent calls. */
export interface VideoEventSink {
  characterBindings?: SeedanceBinding[];
  museContext?: PrepareMuseContext;
  approvedExecution?: ApprovedExecutionContext;
  castVerified?(): void;
  submitted(id: string, meta?: { appId?: string }): void;
  usage(tokens: number): void;
}
export const videoEvents = new AsyncLocalStorage<VideoEventSink>();
export function recordVideoSubmission(id: string | undefined, meta?: { appId?: string }): void {
  if (id) videoEvents.getStore()?.submitted(id, meta);
}
export function recordVideoTokens(tokens: number | undefined): void {
  if (tokens !== undefined) videoEvents.getStore()?.usage(tokens);
}
