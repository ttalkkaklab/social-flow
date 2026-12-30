import { recordUsageIdempotent } from './usage-ledger.js';
import * as fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { imageTransaction, readImageState } from './image-state.js';
import { canonicalPath, routingHash, withinDirectory, atomicJson } from './routing-files.js';
import { openaiHttp, requestImage, boundedText, decodeReply, safeId } from './openai-transport.js';
import { exclusiveOpenAI, privateFile, readPrivate, savePrivate, scope } from './openai-input.js';
import { bytesOf, verifyOpenAIOutput } from './openai-media.js';
import { gptImageFamily } from './image-models.js';
import { imageUsageUsd } from './image-pricing.js';
export function savePlan(plan) {
    const file = path.join(plan.directory, '.work/image-routing/plans', plan.id + '.json');
    if (canonicalPath(file) !== file)
        throw new Error('image_plan_path');
    if (!plan.openai)
        return atomicJson(file, plan);
    const { args, sourceArgs, ...summary } = plan;
    savePrivate(plan.directory, plan.id + '.input.json', { args, sourceArgs });
    atomicJson(file, summary);
}
export function loadPlan(directory, id) {
    if (!/^[a-f0-9]{64}$/.test(id))
        throw new Error('image_plan_invalid');
    const file = path.join(directory, '.work/image-routing/plans', id + '.json');
    if (canonicalPath(file) !== file)
        throw new Error('image_plan_path');
    const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (plan.openai) {
        const { args, sourceArgs } = readPrivate(directory, id + '.input.json');
        Object.assign(plan, { args, sourceArgs });
    }
    const { id: stored, ...body } = plan;
    if (stored !== id || plan.directory !== directory || routingHash(body) !== id)
        throw new Error('image_plan_invalid');
    return plan;
}
export function updateJob(plan, change) {
    return imageTransaction(plan.directory, undefined, state => {
        const job = state.jobs[plan.requestId];
        if (!job?.openai || job.planId !== plan.id || plan.openai?.scope !== job.openai.scope)
            throw new Error('image_recovery_plan_invalid');
        if (job.status !== 'completed' && job.status !== 'failed') {
            change(job);
            job.updatedAt = new Date().toISOString();
        }
        return job;
    });
}
export function cachedJob(plan, job) {
    const outputs = job.openai?.outputs;
    if (!outputs || outputs.length !== plan.openai.paths.length || outputs.some((o, i) => o.path !== plan.openai.paths[i] ||
        canonicalPath(o.path) !== o.path || !fs.existsSync(o.path) || createHash('sha256').update(fs.readFileSync(o.path)).digest('hex') !== o.sha256))
        throw new Error('image_cached_output_changed');
    return job.result;
}
function report(plan, job) {
    const remote = job.openai, outputs = remote.outputs ?? [], ok = job.status === 'completed';
    const chosen = outputs.length === 1 ? outputs[0] : remote.selected === undefined ? null : outputs[remote.selected];
    const receipt = { requestId: job.providerId, requestedModel: plan.args.model, reportedModel: remote.reportedModel, usage: job.usage, output: chosen, review: 'not_reviewed' };
    const metadata = (o) => ({
        mimeType: o.mimeType, bytes: o.bytes, sha256: o.sha256, width: o.width, height: o.height,
        ...(o.mimeType === 'image/svg+xml' ? { viewport: o.width + 'x' + o.height } : {}),
        ...(o.mimeType === 'image/gif' ? { delaysMs: o.delays } : {}),
    });
    const counters = job.usage;
    const usage = counters?.svg ? counters.image : counters;
    const result = { version: 2, status: job.status, requestId: plan.requestId, planId: plan.id, providerId: job.providerId ?? null,
        responseId: remote.responseId, itemId: remote.itemId, outputPath: chosen?.path ?? null,
        outputs: remote.paths.map((path, index) => outputs[index] ? { ...metadata(outputs[index]), path, index, state: 'verified' } :
            { path, index, state: job.status === 'failed' ? 'missing' : 'reserved', ...(job.status === 'failed' ? { reason: 'No verified output' } : {}) }),
        output: chosen ? metadata(chosen) : null, selectedIndex: chosen?.index,
        usage: usage && Object.keys(usage).length ? usage : null, svgUsage: counters?.svg,
        ...(job.evidence ? { error: { code: job.evidence.slice(0, 120), stage: remote.stageDigest ? 'publication' : 'provider', planId: plan.id } } : {}),
        billing: { reserveUsd: job.reserveUsd, spentUsd: job.spentUsd, basis: job.spentUsd === undefined ? 'reserved' : 'reported_tokens' },
        requestedModel: plan.args.model, reportedModel: remote.reportedModel, modelVerified: !!remote.reportedModel && job.evidence !== 'image_provider_model_mismatch',
        continuationUnavailable: remote.continuationUnavailable,
        readiness: { file: ok ? 'verified' : 'not_verified', decoding: ok ? 'verified' : 'not_verified', visualReview: 'not_reviewed' } };
    return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result, imageReceipt: receipt,
        ...(!ok && job.status !== 'pending' ? { isError: true, terminal: job.status === 'failed' } : {}) };
}
function publish(plan, stage) {
    const paths = plan.openai.paths, a = plan.args;
    if (stage.images.length !== paths.length || stage.metadata.length !== paths.length)
        throw new Error('image_stage_invalid');
    const outputs = paths.map((file, index) => {
        const bytes = bytesOf(stage.images[index]), meta = stage.metadata[index];
        if (!withinDirectory(plan.directory, file) || canonicalPath(file) !== file || verifyOpenAIOutput(bytes, a).sha256 !== meta.sha256)
            throw new Error('image_output_unsafe');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (fs.existsSync(file)) {
            if (verifyOpenAIOutput(fs.readFileSync(file), a).sha256 !== meta.sha256)
                throw new Error('image_output_conflict');
        }
        else {
            const tmp = file + '.' + randomUUID() + '.tmp';
            try {
                fs.writeFileSync(tmp, bytes, { flag: 'wx', mode: 0o600 });
                try {
                    fs.linkSync(tmp, file);
                }
                catch (e) {
                    if (e.code !== 'EEXIST' || canonicalPath(file) !== file ||
                        createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== meta.sha256)
                        throw e;
                }
            }
            finally {
                fs.rmSync(tmp, { force: true });
            }
        }
        return { ...meta, index, path: file };
    });
    const job = updateJob(plan, j => {
        j.openai.outputs = outputs;
        Object.assign(j, { status: 'completed', output: outputs.length === 1 ? outputs[0] : undefined, evidence: undefined });
        j.result = report(plan, j);
    });
    fs.rmSync(privateFile(plan.directory, plan.id + '.stage.json'), { force: true });
    return job.result;
}
function settle(plan, reply, firstSavedAt) {
    const a = plan.args, kind = a.continuation?.kind;
    const mismatch = !!reply.reportedModel && reply.reportedModel !== a.model &&
        (gptImageFamily(a.model) !== a.model || gptImageFamily(reply.reportedModel) !== a.model);
    const amount = a.api === 'images' && !mismatch && a.outputFormat !== 'svg' ? imageUsageUsd(a.model, reply.usage) : undefined;
    const saved = kind === 'save' || kind === 'stored', encrypted = kind === 'capture' || kind === 'state';
    const job = updateJob(plan, j => {
        const remote = j.openai;
        if (remote.responseId && reply.responseId && remote.responseId !== reply.responseId)
            throw new Error('image_response_id_mismatch');
        remote.responseId ??= reply.responseId;
        remote.itemId ??= reply.itemId;
        if (saved)
            remote.firstSavedAt ??= firstSavedAt ?? Date.now();
        j.providerId ??= reply.requestId;
        remote.reportedModel = reply.reportedModel && /^gpt-image-[a-z0-9.-]{1,100}$/.test(reply.reportedModel) ? reply.reportedModel : undefined;
        if (reply.usage || reply.svgUsage)
            j.usage = reply.svgUsage ? { image: reply.usage, svg: reply.svgUsage } : reply.usage;
        if (amount !== undefined && amount > 0 && reply.terminal)
            j.spentUsd = amount * (a.mode === 'batch' ? 0.5 : 1);
        j.status = reply.pending ? 'pending' : !reply.success || mismatch ? reply.terminal ? 'failed' : 'submission_unknown' : 'pending';
        j.evidence = mismatch ? 'image_provider_model_mismatch' : reply.error;
    });
    if (job.status === 'completed')
        return cachedJob(plan, job);
    if (job.status === 'failed' || !reply.success || mismatch)
        return report(plan, job);
    try {
        const images = reply.images.map(item => item.b64_json);
        if (images.length !== a.n)
            throw new Error('image_output_count_mismatch');
        const metadata = images.map(b64 => verifyOpenAIOutput(bytesOf(b64), a));
        const state = encrypted ? reply.images[0].encrypted_edit_state : undefined;
        const privateDigest = savePrivate(plan.directory, plan.id + '.turn.json', { state, revised: reply.images.map(i => i.revised_prompt ?? null) });
        const digest = savePrivate(plan.directory, plan.id + '.stage.json', { images, metadata });
        updateJob(plan, j => {
            j.openai.privateDigest = privateDigest;
            j.openai.stageDigest = digest;
            if ((encrypted && !state) || (saved && !j.providerId))
                j.openai.continuationUnavailable = true;
        });
        return publish(plan, { images, metadata });
    }
    catch (e) {
        if (e instanceof Error && e.message.startsWith('image_state_busy'))
            throw e;
        return report(plan, updateJob(plan, j => {
            j.status = j.openai.stageDigest ? 'pending' : 'failed';
            j.evidence = j.openai.stageDigest ? 'image_publication_pending' : 'image_output_verification_failed';
        }));
    }
}
export function recordOpenAIUsage(plan, job) {
    if (!['failed', 'completed', 'submission_unknown'].includes(job.status))
        return;
    recordUsageIdempotent(job.outputFile, { ts: job.updatedAt, tool: plan.tool, ok: job.status === 'completed', ms: 0,
        key: null, quantity: null, requestId: job.requestId, providerId: job.providerId, ledgerKey: 'image:' + job.planId,
        note: 'See the image routing receipt for token usage and unsettled reservations.',
        detail: { planId: job.planId, model: String(plan.args.model), reserveUsd: job.reserveUsd,
            ...(job.spentUsd !== undefined ? { spentUsd: job.spentUsd } : {}) } });
}
/** Write paid bytes before taking the shared state lock. A busy writer cannot discard the delivery. */
export function finishOpenAI(plan, reply, firstSavedAt) {
    const name = plan.id + '.delivery.json';
    const delivery = { planId: plan.id, firstSavedAt, reply: { ...reply, prompt: '', base64: '' } };
    savePrivate(plan.directory, name, { delivery, digest: routingHash(delivery) });
    const result = settle(plan, reply, firstSavedAt);
    const job = readImageState(plan.directory).jobs[plan.requestId];
    recordOpenAIUsage(plan, job);
    fs.rmSync(privateFile(plan.directory, name), { force: true });
    return result;
}
export function runOpenAI(plan, wire, firstSavedAt) {
    return exclusiveOpenAI(plan.directory, plan.id, () => submit(plan, wire, firstSavedAt));
}
async function submit(plan, wire, firstSavedAt) {
    const started = Date.now();
    const reply = await requestImage(plan.args, wire, event => {
        if (event.responseId)
            updateJob(plan, j => { j.openai.responseId = event.responseId; });
        if (event.preview && event.index !== undefined) {
            try {
                const sha256 = savePrivate(plan.directory, plan.id + '.preview.json', event.preview);
                updateJob(plan, j => { j.openai.preview = { index: event.index, sha256 }; });
            }
            catch { /* Preview loss cannot invalidate the final response. */ }
        }
    });
    return finishOpenAI(plan, reply, firstSavedAt ?? started);
}
export function recoverOpenAI(directory, job, action) {
    return exclusiveOpenAI(directory, job.planId, () => recover(directory, readImageState(directory).jobs[job.requestId], action));
}
async function recover(directory, job, action) {
    const plan = loadPlan(directory, job.planId), r = job.openai, a = plan.args;
    if (!plan.openai || plan.requestId !== job.requestId || plan.openai.scope !== r.scope)
        throw new Error('image_recovery_plan_invalid');
    if (action === 'refresh' && job.status === 'completed') {
        cachedJob(plan, job);
        return job;
    }
    const name = plan.id + '.delivery.json';
    if (action === 'refresh' && fs.existsSync(privateFile(directory, name)) && job.status !== 'failed') {
        const { delivery, digest } = readPrivate(directory, name);
        if (delivery.planId !== plan.id || digest !== routingHash(delivery))
            throw new Error('image_delivery_invalid');
        finishOpenAI(plan, delivery.reply, delivery.firstSavedAt);
    }
    else if (action === 'refresh' && r.stageDigest && ['pending', 'submission_unknown'].includes(job.status)) {
        publish(plan, readPrivate(directory, plan.id + '.stage.json', r.stageDigest));
    }
    else {
        if (r.batchKey)
            throw new Error('image_use_batch_status');
        if (!r.responseId || !safeId(r.responseId) || scope() !== r.scope || r.deleted || !a.responses?.store)
            throw new Error('image_refresh_unsupported');
        const route = '/responses/' + r.responseId;
        if (action === 'delete') {
            if (!['completed', 'failed'].includes(job.status))
                throw new Error('image_response_active');
            const res = await openaiHttp(route, undefined, 'DELETE');
            const body = JSON.parse(await boundedText(res, 65536));
            if (body.id !== r.responseId || body.deleted !== true)
                throw new Error('image_delete_unconfirmed');
            imageTransaction(directory, undefined, s => { s.jobs[job.requestId].openai.deleted = true; });
        }
        else {
            if (job.status === 'completed' || job.status === 'failed' || (action === 'cancel' && a.mode !== 'background'))
                throw new Error('image_response_inactive');
            const res = action === 'cancel' ? await openaiHttp(route + '/cancel', {}) : await openaiHttp(route);
            const raw = JSON.parse(await boundedText(res));
            if (raw.id !== r.responseId)
                throw new Error('image_response_id_mismatch');
            finishOpenAI(plan, decodeReply(a, raw, job.providerId ?? safeId(res.headers.get('x-request-id'))));
        }
    }
    const refreshed = readImageState(directory).jobs[job.requestId];
    recordOpenAIUsage(plan, refreshed);
    return refreshed;
}
export function selectOutput(plan, index) {
    imageTransaction(plan.directory, undefined, state => {
        const job = state.jobs[plan.requestId];
        if (job.status !== 'completed' || job.planId !== plan.id || !job.openai?.outputs?.[index])
            throw new Error('image_frame_mismatch');
        job.openai.selected = index;
        job.output = job.openai.outputs[index];
        job.result = report(plan, job);
    });
}
