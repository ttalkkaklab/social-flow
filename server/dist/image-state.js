import * as fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { atomicJson } from './routing-files.js';
import { apiApprovalSchema } from './flow-image.js';
import { IMAGE_ADAPTERS } from './image-registry.js';
const money = z.number().finite().nonnegative();
export const imageJobSchema = z.object({
    outputFile: z.string(), planId: z.string(), requestId: z.string(), assetId: z.string(), tool: z.string(),
    status: z.enum(['submitting', 'submission_unknown', 'completed', 'failed']),
    apiApproval: apiApprovalSchema.optional(),
    ownerPid: z.number().int().positive().optional(), ownerHost: z.string().optional(),
    reserveUsd: money, spentUsd: money.optional(), usage: z.unknown().optional(), providerId: z.string().optional(),
    result: z.record(z.unknown()).optional(), output: z.record(z.unknown()).optional(),
    evidence: z.string().optional(), updatedAt: z.string(),
}).strict();
const stateSchema = z.object({ version: z.literal(1), openingSpendUsd: money, jobs: z.record(imageJobSchema) }).strict();
export function readImageState(directory) {
    const file = path.join(directory, '.work/image-routing/state.json');
    return fs.existsSync(file) ? stateSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8'))) : undefined;
}
function hasHistory(directory) {
    const events = path.join(directory, '.work/events.jsonl');
    if (fs.existsSync(events))
        for (const line of fs.readFileSync(events, 'utf8').split('\n').filter(Boolean)) {
            // Current adapters come from the registry; the prefixes keep older tool names counted.
            const tool = String(JSON.parse(line).tool || '');
            if (Object.hasOwn(IMAGE_ADAPTERS, tool) || /^(gpt_image_|image_local_|mlx_image_)/.test(tool))
                return true;
        }
    const tally = path.join(directory, '.work/cost-tally.tsv');
    return fs.existsSync(tally) && /^image\./m.test(fs.readFileSync(tally, 'utf8'));
}
/** A short exclusive transaction, never a lock around an API call. */
export function imageTransaction(directory, openingSpendUsd, update) {
    const folder = path.join(directory, '.work/image-routing');
    fs.mkdirSync(folder, { recursive: true });
    const lock = path.join(folder, 'state.lock');
    let fd;
    try {
        fd = fs.openSync(lock, 'wx', 0o600);
    }
    catch {
        throw new Error('image_state_busy: retry local operation; never steal another process lock');
    }
    try {
        let state = readImageState(directory);
        if (!state) {
            if (openingSpendUsd === undefined && hasHistory(directory))
                throw new Error('image_history_unreconciled: record openingSpendUsd from existing image receipts');
            state = { version: 1, openingSpendUsd: openingSpendUsd ?? 0, jobs: {} };
        }
        const result = update(state);
        atomicJson(path.join(folder, 'state.json'), stateSchema.parse(state));
        return result;
    }
    finally {
        fs.closeSync(fd);
        fs.unlinkSync(lock);
    }
}
