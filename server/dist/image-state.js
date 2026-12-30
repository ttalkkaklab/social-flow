import * as fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import { atomicJson } from './routing-files.js';
import { apiApprovalSchema } from './flow-image.js';
import { IMAGE_ADAPTERS } from './image-registry.js';
const money = z.number().finite().nonnegative();
export const imageJobSchema = z.object({
    outputFile: z.string(), planId: z.string(), requestId: z.string(), assetId: z.string(), tool: z.string(),
    status: z.enum(['submitting', 'submission_unknown', 'pending', 'completed', 'failed']),
    openai: z.object({
        scope: z.string(), paths: z.array(z.string()), responseId: z.string().optional(), itemId: z.string().optional(),
        firstSavedAt: z.number().optional(), privateDigest: z.string().optional(), batchKey: z.string().optional(),
        outputs: z.array(z.object({ path: z.string(), sha256: z.string(), index: z.number().int() }).passthrough()).optional(),
        preview: z.object({ index: z.number(), sha256: z.string() }).optional(), deleted: z.boolean().optional(),
        reportedModel: z.string().optional(), stageDigest: z.string().optional(), continuationUnavailable: z.boolean().optional(), selected: z.number().int().optional(),
    }).strict().optional(),
    apiApproval: apiApprovalSchema.optional(),
    ownerPid: z.number().int().positive().optional(), ownerHost: z.string().optional(),
    reserveUsd: money, spentUsd: money.optional(), usage: z.unknown().optional(), providerId: z.string().optional(),
    result: z.record(z.unknown()).optional(), output: z.record(z.unknown()).optional(),
    evidence: z.string().optional(), updatedAt: z.string(),
}).strict();
const stateSchema = z.object({ version: z.union([z.literal(1), z.literal(2)]), openingSpendUsd: money, jobs: z.record(imageJobSchema) }).strict();
export function readImageState(directory, guards) {
    const file = path.join(directory, '.work/image-routing/state.json');
    let bytes;
    try {
        bytes = fs.readFileSync(file);
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            throw error;
        if (guards)
            guards[file] = null;
        return undefined;
    }
    if (guards)
        guards[file] = createHash('sha256').update(bytes).digest('hex');
    return stateSchema.parse(JSON.parse(bytes.toString('utf8')));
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
        const legacyInFlight = state.version === 1 && Object.values(state.jobs).some(job => ['submitting', 'submission_unknown', 'pending'].includes(job.status));
        const result = update(state);
        if (state.version === 1 && Object.values(state.jobs).some(job => job.openai)) {
            if (legacyInFlight)
                throw new Error('image_state_busy: let active v1 submissions finish before upgrading');
            const old = path.join(folder, 'state.json'), backup = path.join(folder, 'state.v1.json');
            if (fs.existsSync(old) && !fs.existsSync(backup))
                fs.copyFileSync(old, backup, fs.constants.COPYFILE_EXCL);
            state.version = 2;
        }
        atomicJson(path.join(folder, 'state.json'), stateSchema.parse(state));
        return result;
    }
    finally {
        fs.closeSync(fd);
        fs.unlinkSync(lock);
    }
}
