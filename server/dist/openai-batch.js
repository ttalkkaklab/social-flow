import { z } from 'zod';
import * as fs from 'node:fs';
import { routingHash, withFileLock } from './routing-files.js';
import { imageContext, planImage, authorizationSchema, claimOpenAI, loadFrame, preflightOpenAI } from './image-routing.js';
import { readImageState, imageTransaction } from './image-state.js';
import { loadPlan, finishOpenAI, updateJob, recoverOpenAI, recordOpenAIUsage } from './openai-job.js';
import { exclusiveOpenAI, scope, privateFile, savePrivate, readPrivate } from './openai-input.js';
import { openaiHttp, boundedText, decodeReply, safeId, OpenAIError } from './openai-transport.js';
import { upload } from './openai-resources.js';
import { requireCycleHandoff } from './production-workflow.js';
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const batchQuery = z.object({ action: z.enum(['plan', 'submit', 'read', 'refresh', 'cancel', 'abandonUpload']), directory: z.string().min(1),
    planIds: z.array(digest).min(1).max(16).optional(), batchKey: digest.optional() }).strict();
async function compile(directory, ids) {
    const plans = ids.map(id => loadPlan(directory, id)), head = plans[0], auth = authorizationSchema.parse(imageContext(directory, head.assetId).authorization);
    if (new Set(plans.map(p => p.assetId)).size !== plans.length || new Set(plans.map(p => p.requestId)).size !== plans.length ||
        new Set(plans.flatMap(p => p.openai?.paths ?? [])).size !== plans.reduce((n, p) => n + (p.openai?.paths.length ?? 0), 0) ||
        plans.length > (auth.openai?.maxBatchItems ?? auth.maxConcurrent))
        throw new Error('image_batch_members');
    const lines = [];
    for (const p of plans) {
        if (!p.openai || p.openai.mode !== 'batch' || p.tool !== head.tool || p.args.model !== head.args.model ||
            routingHash(imageContext(directory, p.assetId).authorization) !== routingHash(imageContext(directory, head.assetId).authorization))
            throw new Error('image_batch_incompatible');
        const frame = loadFrame(p);
        const shot = frame?.kind === 'shot' ? frame.request : undefined;
        if (shot) {
            requireCycleHandoff(directory, undefined, undefined, [p.assetId]);
            (await import('./storyboard.js')).verifyShotImageInputs(String(frame.input.path), p.assetId, shot);
        }
        const fresh = planImage({ directory, assetId: p.assetId, requestId: p.requestId, tool: p.tool, reserveUsd: p.quote.reserveUsd, args: p.sourceArgs }, shot, frame);
        if (fresh.id !== p.id)
            throw new Error('image_plan_stale');
        const { wire } = preflightOpenAI(p, auth);
        if (wire.body instanceof FormData)
            throw new Error('image_batch_json_required');
        lines.push(JSON.stringify({ custom_id: p.id, method: 'POST', url: '/v1' + wire.route, body: wire.body }));
    }
    const bytes = Buffer.from(lines.join('\n') + '\n');
    if (bytes.length > 200000000)
        throw new Error('image_batch_size');
    const reserveUsd = plans.reduce((sum, p) => sum + p.quote.reserveUsd, 0);
    if (reserveUsd > auth.maxUsd)
        throw new Error('image_budget_exceeded');
    const definition = { directory, ids, endpoint: '/v1' + head.openai.route, model: head.args.model, scope: scope(), reserveUsd, length: bytes.length };
    return { definition, plans, bytes, auth };
}
function settleRejection(dir, batch) {
    const { evidence, providerId } = batch.rejection;
    for (const id of batch.definition.ids) {
        const plan = loadPlan(dir, id);
        const job = updateJob(plan, j => {
            if (j.openai?.batchKey !== batch.batchKey)
                throw new Error('image_batch_receipt');
            Object.assign(j, { status: 'failed', spentUsd: 0, evidence, providerId });
        });
        recordOpenAIUsage(plan, job);
    }
    return batch;
}
async function collect(dir, batch, files) {
    const ids = batch.definition.ids;
    const rows = new Map();
    for (const file of files) {
        if (!file)
            continue;
        if (!safeId(file))
            throw new Error('image_batch_file');
        const body = await boundedText(await openaiHttp('/files/' + file + '/content'), 200000000);
        for (const line of body.split('\n')) {
            if (!line.trim())
                continue;
            const row = JSON.parse(line);
            if (!ids.includes(row.custom_id) || rows.has(row.custom_id))
                throw new Error('image_batch_invalid_custom_id');
            rows.set(row.custom_id, row);
        }
    }
    for (const id of ids) {
        const p = loadPlan(dir, id), job = readImageState(dir)?.jobs[p.requestId];
        if (!job || job.planId !== p.id || job.openai?.batchKey !== batch.batchKey)
            throw new Error('image_batch_receipt');
        if (['completed', 'failed'].includes(job.status))
            continue;
        if (job.openai?.stageDigest || fs.existsSync(privateFile(dir, id + '.delivery.json'))) {
            await recoverOpenAI(dir, job, 'refresh');
            continue;
        }
        const row = rows.get(id);
        const providerId = safeId(row?.response?.request_id);
        let evidence = row ? 'image_batch_line_failed' : 'image_batch_missing_line';
        if (row?.response?.status_code === 200 && !row.error) {
            let reply;
            try {
                reply = decodeReply(p.args, row.response.body, providerId);
            }
            catch (error) {
                if (!(error instanceof z.ZodError))
                    throw error;
                evidence = 'image_batch_invalid_response';
            }
            if (reply) {
                await exclusiveOpenAI(dir, id, async () => finishOpenAI(p, reply));
                continue;
            }
        }
        const failed = updateJob(p, j => {
            j.status = row || batch.status !== 'completed' ? 'failed' : 'submission_unknown';
            j.providerId = providerId;
            j.evidence = !row && batch.status !== 'completed' ? 'image_batch_unconfirmed_spend' : evidence;
        });
        recordOpenAIUsage(p, failed);
    }
}
async function listMatching(route, match) {
    const matches = [], seen = new Set();
    let cursor = '';
    for (let page = 0; page < 500; page++) {
        const list = JSON.parse(await boundedText(await openaiHttp(route + cursor), 4194304));
        if (!Array.isArray(list.data))
            throw new Error('image_batch_list_invalid');
        matches.push(...list.data.filter(match));
        if (!list.has_more)
            return matches;
        const id = safeId(list.last_id ?? list.data.at(-1)?.id);
        if (!id || seen.has(id))
            throw new Error('image_batch_cursor');
        seen.add(id);
        cursor = '&after=' + id;
    }
    throw new Error('image_batch_list_incomplete');
}
export async function imageBatch(raw) {
    const input = batchQuery.parse(raw), directory = fs.realpathSync(input.directory);
    if (input.action === 'plan' || input.action === 'read' || !input.batchKey)
        return handleBatch(input, directory);
    return exclusiveOpenAI(directory, 'batch-' + input.batchKey, () => handleBatch(input, directory));
}
async function handleBatch(input, directory) {
    if (input.action === 'plan') {
        if (!input.planIds || input.batchKey)
            throw new Error('image_batch_plan_ids');
        const { definition } = await compile(directory, input.planIds);
        const batchKey = routingHash(definition), name = batchKey + '.batch.json';
        return withFileLock(privateFile(directory, batchKey + '.lock'), 'image_batch_busy', () => {
            if (fs.existsSync(privateFile(directory, name)))
                return readPrivate(directory, name);
            const batch = { definition, batchKey, status: 'planned' };
            savePrivate(directory, name, batch);
            return batch;
        });
    }
    if (!input.batchKey || input.planIds)
        throw new Error('image_batch_key');
    const key = input.batchKey, name = key + '.batch.json', batch = readPrivate(directory, name);
    if (routingHash(batch.definition) !== key || batch.batchKey !== key || directory !== batch.definition.directory)
        throw new Error('image_batch_invalid');
    if (input.action === 'read')
        return batch;
    if (batch.definition.scope !== scope())
        throw new Error('image_batch_scope');
    const persist = () => savePrivate(directory, name, batch);
    if (input.action === 'refresh' && batch.status === 'rejected' && batch.rejection)
        return settleRejection(directory, batch);
    if (input.action === 'submit') {
        if (batch.status !== 'planned')
            throw new Error('image_batch_already_claimed');
        const { definition, plans, auth, bytes } = await compile(directory, batch.definition.ids);
        if (routingHash(definition) !== key)
            throw new Error('image_batch_stale');
        imageTransaction(directory, auth.openingSpendUsd, state => { for (const p of plans)
            claimOpenAI(state, p, auth, key); });
        try {
            batch.status = 'uploading';
            batch.uploadStarted = true;
            persist();
            batch.inputId = (await upload(bytes, 'batch', 'application/jsonl', key + '.jsonl')).id;
            // Uploading a large input can outlive a board edit. Recheck every shot
            // and destination before authorizing the paid operation.
            const current = await compile(directory, batch.definition.ids);
            if (!current.bytes.equals(bytes) || routingHash(current.definition) !== key)
                throw new Error('image_batch_stale');
            batch.status = 'submitting';
            batch.submissionStarted = true;
            persist();
            const res = await openaiHttp('/batches', { input_file_id: batch.inputId, endpoint: definition.endpoint, completion_window: '24h', metadata: { social_flow: key } });
            const remote = JSON.parse(await boundedText(res, 65536));
            if (!safeId(remote.id) || !remote.id.startsWith('batch_'))
                throw new Error();
            batch.batchId = remote.id;
            batch.status = 'pending';
            persist();
        }
        catch (error) {
            if (batch.inputId && !batch.submissionStarted || error instanceof OpenAIError && error.terminal) {
                // Journal the rejection first so refresh can finish releasing a busy group offline.
                batch.status = 'rejected';
                batch.rejection = error instanceof OpenAIError ? { evidence: error.message, providerId: error.id } : { evidence: 'image_batch_stale' };
                persist();
                settleRejection(directory, batch);
                throw error;
            }
            batch.status = 'submission_unknown';
            persist();
            for (const p of plans)
                updateJob(p, j => { j.status = 'submission_unknown'; });
            throw new Error('image_batch_submission_unknown');
        }
        for (const p of plans)
            updateJob(p, j => { if (j.status === 'submitting')
                j.status = 'pending'; });
        return batch;
    }
    if (input.action === 'abandonUpload' && (batch.status !== 'upload_recovered' || !batch.uploadStarted || batch.submissionStarted || batch.batchId))
        throw new Error('image_batch_not_orphaned');
    if (!batch.inputId && input.action === 'refresh' && batch.uploadStarted && !batch.submissionStarted) {
        const matched = await listMatching('/files?purpose=batch&limit=100', r => r.filename === key + '.jsonl' && r.bytes === batch.definition.length);
        if (matched.length !== 1 || !safeId(matched[0].id))
            throw new Error('image_batch_upload_unconfirmed');
        batch.inputId = safeId(matched[0].id);
        batch.status = 'upload_recovered';
        persist();
    }
    if (!batch.batchId && batch.inputId && ['refresh', 'abandonUpload'].includes(input.action)) {
        const matches = await listMatching('/batches?limit=100', r => r.input_file_id === batch.inputId && r.metadata?.social_flow === key);
        if (matches.length === 1) {
            batch.batchId = safeId(matches[0].id);
            if (!batch.batchId)
                throw new Error('image_batch_invalid_remote_id');
            persist();
        }
        if (!matches.length && batch.status === 'upload_recovered' && input.action === 'abandonUpload') {
            const deleted = JSON.parse(await boundedText(await openaiHttp('/files/' + batch.inputId, undefined, 'DELETE'), 65536));
            if (deleted.deleted !== true || deleted.id !== batch.inputId)
                throw new Error('image_delete_unconfirmed');
            batch.status = 'upload_abandoned';
            persist();
            for (const id of batch.definition.ids)
                updateJob(loadPlan(directory, id), j => { j.status = 'failed'; j.spentUsd = 0; });
            return batch;
        }
    }
    if (!batch.batchId && ['upload_recovered', 'upload_abandoned'].includes(batch.status))
        return batch;
    if (!batch.batchId || !safeId(batch.batchId))
        throw new Error('image_batch_no_id');
    const route = '/batches/' + batch.batchId;
    const res = input.action === 'cancel' ? await openaiHttp(route + '/cancel', {}) : await openaiHttp(route);
    const remote = JSON.parse(await boundedText(res, 65536));
    if (remote.id !== batch.batchId || remote.input_file_id !== batch.inputId || !safeId(remote.status))
        throw new Error('image_batch_mismatch');
    batch.status = remote.status;
    if (['completed', 'expired', 'cancelled', 'failed'].includes(remote.status))
        await collect(directory, batch, [remote.output_file_id, remote.error_file_id]);
    persist();
    return batch;
}
