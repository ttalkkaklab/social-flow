import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

export async function refreshUpscaledReview(source: string, verification: string[] = []): Promise<{boards?:string[];warning?:string}> {
  const helper=fileURLToPath(new URL('../../skills/storyboard/references/scene-delivery.js',import.meta.url));
  try {
    const {stdout}=await promisify(execFile)(process.execPath,[helper,source,...verification]);
    return {boards:JSON.parse(stdout)};
  } catch (error) {
    return {warning:'The upscale is saved. Storyboard delivery refresh failed: '+(error instanceof Error ? error.message : String(error))};
  }
}

const review = () => createRequire(import.meta.url)('../../skills/storyboard/references/video-production.js') as {
  read(directory: string): Record<string, unknown>;
  write(episode: string): void;
  higgsfieldDelivery(plan: unknown, job: unknown): {sha256: string} | null;
};
export function higgsfieldDelivery(plan: unknown, job: unknown) {
  return review().higgsfieldDelivery(plan,job);
}
export function readVideoProduction(episode: string): Record<string, unknown> {
  return review().read(path.join(episode, 'storyboard'));
}
/** A display export must never turn a paid completion into a retryable failure. */
export function refreshVideoReview(episode: string): void {
  try { review().write(episode); }
  catch { process.stderr.write('Video review export needs a refresh; request receipts remain authoritative.\n'); }
}

/** The board is already saved. Keep its existing review page and library link on the same template. */
export function refreshAuthoringReview(episode: string): {reviewWarning?:string} {
  const dir = path.join(episode, 'storyboard');
  // The audio preview stamp covers the whole board, including edited prompt text.
  refreshAudienceReview(dir);
  try {
    if (path.basename(path.dirname(episode)) === 'episodes' && existsSync(path.join(dir, 'storyboard.html')) &&
        existsSync(path.join(dir, 'review-files.js'))) {
      const library = createRequire(import.meta.url)('../../skills/channel/references/review-library.js');
      library.exportChannel(path.dirname(path.dirname(episode)), {onlyBoard:path.basename(episode), refreshShell:true});
    }
    review().write(episode);
    return {};
  } catch (error) {
    return {reviewWarning:'Saved. Refresh the episode with storyboard-html.js --episode-only. ' +
      (error instanceof Error ? error.message : String(error))};
  }
}

export function refreshAudienceReview(boardDirectory: string): void {
  try {
    const data = createRequire(import.meta.url)('../../skills/storyboard/references/audience-review-data.js') as { refresh(directory: string): void };
    data.refresh(boardDirectory);
  } catch { process.stderr.write('Audience audio preview needs a refresh.\n'); }
}
