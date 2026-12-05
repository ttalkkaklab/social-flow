import { createRequire } from 'node:module';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
export async function refreshUpscaledReview(source, verification = []) {
    const helper = fileURLToPath(new URL('../../skills/storyboard/references/scene-delivery.js', import.meta.url));
    try {
        const { stdout } = await promisify(execFile)(process.execPath, [helper, source, ...verification]);
        return { boards: JSON.parse(stdout) };
    }
    catch (error) {
        return { warning: 'The upscale is saved. Storyboard delivery refresh failed: ' + (error instanceof Error ? error.message : String(error)) };
    }
}
const review = () => createRequire(import.meta.url)('../../skills/storyboard/references/video-production.js');
export function higgsfieldDelivery(plan, job) {
    return review().higgsfieldDelivery(plan, job);
}
export function readVideoProduction(episode) {
    return review().read(path.join(episode, 'storyboard'));
}
/** A display export must never turn a paid completion into a retryable failure. */
export function refreshVideoReview(episode) {
    try {
        review().write(episode);
    }
    catch {
        process.stderr.write('Video review export needs a refresh; request receipts remain authoritative.\n');
    }
}
export function refreshAudienceReview(boardDirectory) {
    try {
        const data = createRequire(import.meta.url)('../../skills/storyboard/references/audience-review-data.js');
        data.refresh(boardDirectory);
    }
    catch {
        process.stderr.write('Audience audio preview needs a refresh.\n');
    }
}
