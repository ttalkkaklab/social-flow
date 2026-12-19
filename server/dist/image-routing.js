import { GENERATIONS_ROUTE, GenaiRequestError, astraGenaiBaseUrl } from './astra-genai-client.js';
import { checkedAssetResearch, researchDirection } from './asset-research.js';
import { requireReadyProject } from './project.js';
import { buildNativeImageBody, isNativeH3Image, nativeImageRoute, recoverNativeImage } from './astra-genai-native-image.js';
import { workflowEpisode } from './production-workflow.js';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { buildGeminiImageBody, geminiImageSchema, geminiEditSchema } from './gemini-image.js';
import { geminiJson } from './gemini-media.js';
import { mlxImageFamily } from './image-models.js';
import { ideogramConfigured } from './ideogram-local.js';
import { assertSelection } from './adapter-parameters.js';
import { IMAGE_ADAPTERS, parseImageArgs } from './image-registry.js';
import { imageQuote, imageUsageUsd } from './image-pricing.js';
import { imageTransaction, readImageState } from './image-state.js';
import { atomicJson, canonicalPath, routingHash, withinDirectory } from './routing-files.js';
import { readImageMetadata, verifyImageFile } from './image-media.js';
import { config, mfluxZImageBin, mlxServeConfigured, mlxServeUrl, disabledToolPatterns, disabledToolsFile } from './config.js';
import { resolveToolGate } from './tool-gate.js';
import { priceOf, recordUsage } from './usage-ledger.js';
import { GenaiImageOutputError, recoverGenaiImage, buildGenaiImageBody, genaiImageSchema, genaiImageEditSchema } from './astra-genai-image.js';
const load = createRequire(import.meta.url);
const selectionHelper = fileURLToPath(new URL('../../skills/_shared/image-selection.js', import.meta.url));
export const imageContext = (directory, assetId) => load(selectionHelper).readImageContext(directory, assetId);
const idSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
export const imagePlanSchema = z.object({ directory: z.string().min(1), assetId: idSchema, requestId: idSchema,
    engine: z.string().min(1).optional(), model: z.string().min(1).optional(),
    operation: z.enum(['text', 'edit', 'variation']).optional(), tool: z.string().optional(),
    reserveUsd: z.number().finite().nonnegative().optional(), args: z.record(z.unknown()).default({}) }).strict();
export const imageExecuteSchema = z.object({ directory: z.string().min(1), planId: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const authorizationSchema = z.object({ reference: z.string().min(1), maxUsd: z.number().finite().nonnegative(),
    maxConcurrent: z.number().int().min(1).max(16).default(1), maxAttempts: z.number().int().min(1).max(20).default(3),
    openingSpendUsd: z.number().finite().nonnegative().optional() }).strict();
function gate(tool) {
    const state = resolveToolGate(tool, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
    if (!state.enabled)
        throw new Error('image_tool_disabled: ' + state.reason);
}
function environment(tool) {
    gate(tool);
    const engine = IMAGE_ADAPTERS[tool].engine;
    if (engine === 'gemini-image' && !config.geminiApiKey)
        throw new Error('image_provider_unconfigured: GEMINI_API_KEY or GOOGLE_API_KEY');
    if (engine === 'gpt-image' && !config.openaiApiKey)
        throw new Error('image_provider_unconfigured: OPENAI_API_KEY');
    if (['astra-genai', 'astra-genai-native'].includes(engine) && !config.astraGenaiApiKey)
        throw new Error('image_provider_unconfigured: ASTRA_GENAI_API_KEY');
    if (engine === 'mlx' && !mlxServeConfigured())
        throw new Error('image_provider_unconfigured: MLX Core');
    if (engine === 'ideogram-local' && !ideogramConfigured())
        throw new Error('image_provider_unconfigured: Ideogram 4.6 Dev (~/.config/social-flow/ideogram46.json)');
    if (engine === 'zimage') {
        const bin = mfluxZImageBin();
        const found = bin.includes(path.sep) ? fs.existsSync(bin) : (process.env.PATH || '').split(path.delimiter).some(dir => fs.existsSync(path.join(dir, bin)));
        if (!found)
            throw new Error('image_provider_unconfigured: mflux');
    }
}
function inputFiles(args, directory) {
    const inputs = {};
    const resolve = (file) => {
        const resolved = fs.realpathSync(path.resolve(directory, file));
        if (!fs.statSync(resolved).isFile())
            throw new Error('image_input_not_file');
        inputs[resolved] = readImageMetadata(resolved).sha256;
        return resolved;
    };
    if (typeof args.imagePath === 'string')
        args.imagePath = resolve(args.imagePath);
    if (typeof args.maskPath === 'string')
        args.maskPath = resolve(args.maskPath);
    if (Array.isArray(args.refImagePaths))
        args.refImagePaths = args.refImagePaths.map(v => resolve(String(v)));
    return inputs;
}
/** The H3 worker retains edit source size unless the longer side exceeds its 6272-pixel cap. */
function h3ImageSize(args) {
    if (typeof args.imagePath !== 'string')
        return { width: Number(args.width), height: Number(args.height) };
    const { width, height } = readImageMetadata(args.imagePath);
    const scale = 6272 / Math.max(width, height);
    if (scale >= 1)
        return { width, height };
    const fit = (side) => Math.max(16, Math.floor(Math.round(side * scale) / 16) * 16);
    return { width: fit(width), height: fit(height) };
}
function bindSelection(tool, input, selection) {
    if (IMAGE_ADAPTERS[tool]?.engine !== selection.engine)
        throw new Error('image_selection_mismatch: engine');
    const args = { ...input };
    for (const field of ['model', 'quality']) {
        const selected = selection[field];
        if (selected === undefined)
            continue;
        if (args[field] !== undefined && args[field] !== selected)
            throw new Error('image_selection_mismatch: ' + field);
        args[field] = selected;
    }
    return args;
}
export function planImage(raw, shot) {
    gate('image_plan');
    const input = imagePlanSchema.parse(raw);
    requireReadyProject(input.directory);
    const context = imageContext(input.directory, input.assetId);
    const names = [input.assetId, input.requestId, input.args.filename, input.args.savePath]
        .filter((s) => typeof s === 'string').map(s => path.basename(s).match(/^(s[0-9]{4,})(?:$|[-_.])/i)?.[1]?.toLowerCase());
    if (context.stagedShots?.some(id => names.includes(id)) &&
        (!shot || input.assetId !== shot.assetId || input.requestId !== shot.requestId ||
            context.directory !== fs.realpathSync(shot.episode) || routingHash(input.args) !== routingHash(shot.args)))
        throw new Error('shot_image_required: compose this staged shot with shot_image and its Blender guide');
    const { selection } = context;
    assertSelection('image', selection, input);
    let tool = input.tool;
    if (!tool)
        tool = Object.keys(IMAGE_ADAPTERS).find(name => IMAGE_ADAPTERS[name].engine === selection.engine &&
            IMAGE_ADAPTERS[name].operation === (input.operation === 'variation' ? 'text' : input.operation));
    let args = { ...input.args }, outputFile;
    const research = context.sheets.map(entry => checkedAssetResearch(entry, context.sheetDirectory)).filter(item => item !== undefined);
    if (research.length) {
        if (typeof args.prompt !== 'string' || !args.prompt.trim())
            throw new Error('image_prompt_required: describe the requested picture');
        args.prompt += ' ' + researchDirection(research);
    }
    const nativeH3 = selection.engine === 'astra-genai-native' && isNativeH3Image(selection.model);
    if (selection.engine === 'host') {
        if (input.tool)
            throw new Error('image_selection_mismatch: host has no MCP adapter');
        tool = 'host_external';
    }
    else {
        if (!tool)
            throw new Error('image_operation_unsupported');
        gate(tool);
        const expected = IMAGE_ADAPTERS[tool]?.operation;
        if (input.operation && expected !== (input.operation === 'variation' ? 'text' : input.operation))
            throw new Error('image_operation_mismatch');
        if (nativeH3) {
            if (args.requestId !== undefined && args.requestId !== input.requestId)
                throw new Error('image_request_id_conflict');
            args.requestId = input.requestId;
        }
        args = parseImageArgs(tool, bindSelection(tool, args, selection));
        if (input.operation === 'variation' && (selection.engine !== 'mlx' || !args.imagePath))
            throw new Error('image_variation_requires_source');
        const ext = args.outputFormat === 'jpeg' ? 'jpg' : String(args.outputFormat || 'png');
        if (selection.engine === 'gpt-image') {
            outputFile = canonicalPath(path.resolve(context.directory, typeof args.savePath === 'string' ? args.savePath : `.work/images/${input.requestId}.${ext}`));
            args.savePath = outputFile;
        }
        else {
            const folder = canonicalPath(path.resolve(context.directory, typeof args.outputPath === 'string' ? args.outputPath : '.work/images'));
            args.outputPath = folder;
            args.filename ??= `${input.requestId}.png`;
            outputFile = canonicalPath(path.join(folder, String(args.filename)));
        }
        const extension = path.extname(outputFile).toLowerCase();
        if (!(selection.engine === 'gpt-image' ? (ext === 'jpg' ? ['.jpg', '.jpeg'] : ['.' + ext]) : ['.png']).includes(extension))
            throw new Error('image_output_extension_mismatch');
        if (!withinDirectory(context.directory, outputFile))
            throw new Error('image_output_outside_directory');
    }
    const inputs = selection.engine === 'host' ? {} : inputFiles(args, context.directory);
    if (selection.engine === 'gemini-image')
        geminiJson(buildGeminiImageBody((tool === 'gemini_image_img2img' ? geminiEditSchema : geminiImageSchema).parse(args)));
    if (selection.engine === 'astra-genai-native')
        buildNativeImageBody(args, tool === 'astra_genai_image_edit');
    if (selection.engine === 'astra-genai')
        buildGenaiImageBody((tool === 'astra_genai_edit' ? genaiImageEditSchema : genaiImageSchema).parse(args));
    if (outputFile && Object.hasOwn(inputs, outputFile))
        throw new Error('image_output_overwrites_input');
    const quote = imageQuote(selection.engine, selection.model, input.reserveUsd, String(args.imageSize ?? '1K'));
    const route = nativeH3 ? nativeImageRoute(selection.model) : undefined;
    const body = { version: 1, directory: context.directory, assetId: input.assetId, requestId: input.requestId,
        tool: tool, args, sourceArgs: input.args, selection, source: context.source, contextRevision: context.revision,
        inputs, ...(research.length ? { research } : {}), ...(selection.engine === 'mlx' && mlxImageFamily(selection.model) === 'h3-image' ? { mlxEndpoint: mlxServeUrl(), mlxSize: h3ImageSize(args) } : {}),
        ...(route ? { gateway: astraGenaiBaseUrl(route) } : {}), ...(route === GENERATIONS_ROUTE ? { gatewayRoute: route } : {}),
        ...(outputFile ? { outputFile } : {}), quote, execution: selection.engine === 'host' ? 'host_handoff' : 'server' };
    const plan = { ...body, id: routingHash(body) };
    atomicJson(path.join(context.directory, '.work/image-routing/plans', plan.id + '.json'), plan);
    return plan;
}
/** Do not send base64 source images back into the agent context. */
export function imagePlanSummary(plan) {
    const { args, sourceArgs: _source, ...summary } = plan;
    const handoff = plan.execution === 'host_handoff' && plan.research?.length ? {
        prompt: args.prompt, researchImages: plan.research.flatMap(item => item.pictures.map(picture => picture.file)),
    } : undefined;
    const requestedSize = plan.selection.engine === 'gemini-image' ? args.imageSize
        : plan.execution === 'host_handoff' && typeof args.size === 'string' && /^\d{1,5}x\d{1,5}$/.test(args.size) ? args.size : undefined;
    return { ...summary, ...(handoff ? { handoff } : {}), ...(requestedSize ? { requestedSize } : {}),
        fields: Object.keys(args), review: 'not_reviewed' };
}
function imageExecutionResult(plan, status, receipt, output) {
    return { version: 1, status, outputPath: plan.outputFile ?? null, requestId: plan.requestId,
        providerId: receipt?.requestId ?? null, usage: receipt?.usage ?? null, output: output ?? null,
        readiness: { file: output ? 'verified' : 'not_verified', decoding: output ? 'verified' : 'not_verified',
            configuration: 'selection_validated', references: 'not_checked', visualReview: 'not_reviewed' } };
}
/** The private path identifies the exact approved request even if the MCP process loses its reply. */
function mlxRenderFile(plan) {
    return path.join(plan.directory, '.work/image-routing/renders', plan.id, 'native.png');
}
function deliverMlxImage(plan) {
    const native = mlxRenderFile(plan);
    const output = verifyImageFile(native);
    const target = plan.outputFile;
    if (output.mimeType !== 'image/png')
        throw new Error('image_recovery_format_mismatch');
    if (plan.mlxSize && (output.width !== plan.mlxSize.width || output.height !== plan.mlxSize.height))
        throw new Error(`image_output_size_mismatch: expected ${plan.mlxSize.width}x${plan.mlxSize.height}, received ${output.width}x${output.height}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    try {
        fs.linkSync(native, target);
    }
    catch (error) {
        if (error.code !== 'EEXIST' || verifyImageFile(target).sha256 !== output.sha256)
            throw error;
    }
    const receipt = { planId: plan.id, requestId: plan.requestId, model: plan.selection.model,
        mlxEndpoint: plan.mlxEndpoint, imagePath: target, inputs: plan.inputs, output, review: 'not_reviewed' };
    const result = { content: [{ type: 'text', text: JSON.stringify(receipt) }], imageReceipt: receipt,
        structuredContent: imageExecutionResult(plan, 'completed', undefined, output) };
    imageTransaction(plan.directory, undefined, state => {
        const job = state.jobs[plan.requestId];
        if (job?.planId !== plan.id)
            throw new Error('image_recovery_plan_invalid');
        if (job.output && job.output.sha256 !== output.sha256)
            throw new Error('image_cached_output_changed');
        Object.assign(job, { status: 'completed', result, output, spentUsd: 0, updatedAt: new Date().toISOString() });
    });
    return result;
}
export async function executeImage(raw, dispatch, shot) {
    gate('image_execute');
    const input = imageExecuteSchema.parse(raw);
    requireReadyProject(input.directory);
    const directory = fs.realpathSync(input.directory);
    const plan = JSON.parse(fs.readFileSync(path.join(directory, '.work/image-routing/plans', input.planId + '.json'), 'utf8'));
    const { id, ...body } = plan;
    if (id !== input.planId || routingHash(body) !== id || plan.directory !== directory)
        throw new Error('image_plan_invalid');
    if (plan.execution === 'host_handoff')
        throw new Error('host_handoff_required: call the selected host tool, never substitute an API');
    gate(plan.tool);
    const priorJobs = readImageState(directory)?.jobs;
    const previous = priorJobs && Object.hasOwn(priorJobs, plan.requestId) ? priorJobs[plan.requestId] : undefined;
    if (previous) {
        if (previous.planId !== id)
            throw new Error('image_request_id_conflict');
        if (previous.status === 'completed') {
            if (!plan.outputFile || readImageMetadata(plan.outputFile).sha256 !== previous.output?.sha256)
                throw new Error('image_cached_output_changed');
            const cached = previous.result;
            return { ...cached, structuredContent: imageExecutionResult(plan, 'completed', { usage: previous.usage, requestId: previous.providerId }, previous.output) };
        }
        throw new Error('image_request_pending: inspect image_status; never resubmit this request ID');
    }
    const context = imageContext(directory, plan.assetId);
    if (context.revision !== plan.contextRevision)
        throw new Error('image_plan_stale: selection or authorization changed');
    const fresh = planImage({ directory, assetId: plan.assetId, requestId: plan.requestId, tool: plan.tool, args: plan.sourceArgs, reserveUsd: plan.quote.reserveUsd }, shot);
    if (fresh.id !== id)
        throw new Error('image_plan_stale: inputs or contract changed');
    environment(plan.tool);
    if (context.authorization === undefined && plan.quote.reserveUsd > 0)
        throw new Error('image_authorization_required: this paid image request needs the episode or workspace image spending authorization before submission.');
    const auth = context.authorization === undefined && plan.quote.reserveUsd === 0
        ? { reference: 'local execution', maxUsd: 0, maxConcurrent: 1, maxAttempts: 3, openingSpendUsd: undefined }
        : authorizationSchema.parse(context.authorization);
    imageTransaction(directory, auth.openingSpendUsd, state => {
        if (Object.hasOwn(state.jobs, plan.requestId))
            throw new Error('image_request_pending');
        const jobs = Object.values(state.jobs);
        if (jobs.filter(job => ['submitting', 'submission_unknown'].includes(job.status)).length >= auth.maxConcurrent)
            throw new Error('image_concurrency_limit');
        if (jobs.reduce((sum, job) => sum + (job.spentUsd ?? job.reserveUsd), state.openingSpendUsd) + plan.quote.reserveUsd > auth.maxUsd + 1e-9)
            throw new Error('image_budget_exceeded');
        if (jobs.filter(job => job.assetId === plan.assetId).length >= auth.maxAttempts)
            throw new Error('image_attempt_limit');
        if (jobs.some(job => job.outputFile === plan.outputFile && ['submitting', 'submission_unknown', 'completed'].includes(job.status)))
            throw new Error('image_output_reserved');
        if (plan.outputFile && fs.existsSync(plan.outputFile))
            throw new Error('image_output_exists: choose a new path; do not overwrite prior assets');
        state.jobs[plan.requestId] = { outputFile: plan.outputFile, planId: id, requestId: plan.requestId, assetId: plan.assetId, tool: plan.tool,
            status: 'submitting', ownerPid: process.pid, ownerHost: os.hostname(), reserveUsd: plan.quote.reserveUsd, updatedAt: new Date().toISOString() };
    });
    const started = Date.now();
    let ok = false, providerCompleted = false;
    try {
        const native = plan.mlxEndpoint ? mlxRenderFile(plan) : undefined;
        const args = native ? { ...plan.args, outputPath: path.dirname(native), filename: path.basename(native) } : plan.args;
        const result = await dispatch(plan.tool, args);
        if (native && !result.isError) {
            const delivered = deliverMlxImage(plan);
            ok = true;
            return delivered;
        }
        const receipt = result.imageReceipt;
        // A completed, ID-bearing response can omit its model. Keep pricing those
        // requests at the selected rate, but never price an explicit mismatch.
        const identified = receipt?.model === plan.selection.model ||
            (receipt?.model === undefined && receipt?.requestId && receipt.modelOmitted);
        const keepReservation = plan.selection.engine === 'gemini-image' &&
            (!identified || (result.isError && !result.terminal));
        // Persist provider evidence even if file verification fails after a billed response.
        imageTransaction(directory, undefined, state => {
            Object.assign(state.jobs[plan.requestId], { usage: receipt?.usage, providerId: receipt?.requestId,
                spentUsd: keepReservation ? undefined : imageUsageUsd(plan.selection.model || '', receipt?.usage),
                updatedAt: new Date().toISOString() });
        });
        if (result.isError) {
            // An adapter that marks its failure terminal has nothing left running at the provider.
            providerCompleted = result.terminal === true;
            throw new Error('image_adapter_failed: ' + JSON.stringify(result.content));
        }
        providerCompleted = true;
        if (!plan.outputFile)
            throw new Error('image_output_missing');
        // A billed response whose local save failed still carries its bytes; keep the paid image.
        const returned = result.content.find(item => item.type === 'image');
        if (returned?.type === 'image' && !fs.existsSync(plan.outputFile)) {
            fs.mkdirSync(path.dirname(plan.outputFile), { recursive: true });
            fs.writeFileSync(plan.outputFile, Buffer.from(returned.data, 'base64'), { flag: 'wx' });
        }
        const output = verifyImageFile(plan.outputFile);
        const response = { ...result, structuredContent: imageExecutionResult(plan, 'completed', receipt, output), content: result.content.filter(item => item.type !== 'image'), imageReceipt: { ...receipt, output, review: 'not_reviewed' } };
        imageTransaction(directory, undefined, state => {
            Object.assign(state.jobs[plan.requestId], { status: 'completed', output, result: response, updatedAt: new Date().toISOString() });
        });
        ok = true;
        return response;
    }
    catch (error) {
        const status = providerCompleted || error instanceof GenaiImageOutputError || (error instanceof GenaiRequestError && error.terminal) ? 'failed' : 'submission_unknown';
        const message = error instanceof Error ? error.message : String(error);
        const recovered = imageTransaction(directory, undefined, state => {
            const job = state.jobs[plan.requestId];
            if (job.status === 'completed')
                return job.result;
            Object.assign(job, {
                status, evidence: message, updatedAt: new Date().toISOString(),
                ...(error instanceof GenaiImageOutputError ? { providerId: error.requestId, usage: error.usage } : {}),
            });
        });
        if (recovered)
            return recovered;
        const job = readImageState(directory)?.jobs[plan.requestId];
        return { isError: true, content: [{ type: 'text', text: message }],
            structuredContent: { ...imageExecutionResult(plan, status, { usage: job?.usage, requestId: job?.providerId }), error: message } };
    }
    finally {
        recordUsage(plan.outputFile, { ts: new Date().toISOString(), tool: plan.tool, ok, ms: Date.now() - started,
            ...priceOf(plan.tool, plan.args), note: 'Image routing receipt is authoritative; price key is a legacy estimate',
            detail: { requestId: plan.requestId, planId: plan.id, reserveUsd: plan.quote.reserveUsd } });
    }
}
export async function routeLegacyImage(tool, raw, dispatch) {
    gate(tool);
    const { imageContext: context, ...args } = z.record(z.unknown()).parse(raw);
    if (context !== undefined) {
        const input = imagePlanSchema.pick({ directory: true, assetId: true, requestId: true, reserveUsd: true }).strict().parse(context);
        const plan = planImage({ ...input, tool, args });
        return executeImage({ directory: plan.directory, planId: plan.id }, dispatch);
    }
    for (const location of [args.savePath, args.outputPath, process.cwd()].filter(v => typeof v === 'string')) {
        if (workflowEpisode(location))
            throw new Error('image_context_required: use the episode workflow');
        let dir = canonicalPath(path.resolve(location));
        for (;;) {
            if (fs.existsSync(path.join(dir, '.work/model-settings.json')) || fs.existsSync(path.join(dir, '.social-flow/models.json')) || fs.existsSync(path.join(dir, 'storyboard/scenes.js')))
                throw new Error('image_context_required: pass directory, assetId and requestId for configured production');
            const parent = path.dirname(dir);
            if (parent === dir)
                break;
            dir = parent;
        }
    }
    const parsed = parseImageArgs(tool, args);
    inputFiles(parsed, process.cwd());
    return dispatch(tool, parsed);
}
export function imageStatus(raw) {
    gate('image_status');
    const input = z.object({ directory: z.string().min(1), requestId: idSchema, action: z.enum(['read', 'reconcile', 'refresh']).default('read'),
        executorStopped: z.boolean().optional(), evidence: z.string().min(1).optional(), spentUsd: z.number().finite().nonnegative().optional() }).strict().parse(raw);
    const directory = fs.realpathSync(input.directory);
    if (input.action === 'refresh')
        return refreshGenaiImage(directory, input.requestId);
    if (input.action === 'reconcile') {
        if (!input.evidence || input.spentUsd === undefined)
            throw new Error('image_reconciliation_requires_billing_evidence');
        imageTransaction(directory, undefined, state => {
            const job = Object.hasOwn(state.jobs, input.requestId) ? state.jobs[input.requestId] : undefined;
            if (!job || !['submitting', 'submission_unknown', 'failed'].includes(job.status))
                throw new Error('image_reconciliation_requires_unknown_terminal_request');
            if (job.status === 'submitting') {
                if (input.executorStopped !== true)
                    throw new Error('image_reconciliation_requires_executor_stopped');
                if (job.ownerHost === os.hostname() && job.ownerPid) {
                    try {
                        process.kill(job.ownerPid, 0);
                    }
                    catch (error) {
                        if (error.code === 'ESRCH') {
                            job.ownerPid = undefined;
                        }
                        else
                            throw error;
                    }
                    if (job.ownerPid)
                        throw new Error('image_executor_still_running');
                }
            }
            job.status = 'failed';
            job.spentUsd = input.spentUsd;
            job.evidence = input.evidence;
            job.updatedAt = new Date().toISOString();
        });
    }
    const jobs = readImageState(directory)?.jobs;
    return jobs && Object.hasOwn(jobs, input.requestId) ? jobs[input.requestId] : { requestId: input.requestId, status: 'not_started' };
}
async function refreshGenaiImage(directory, requestId) {
    const state = readImageState(directory);
    const job = state?.jobs[requestId];
    if (!job || !['astra_genai_text2img', 'astra_genai_edit', 'astra_genai_image_generate', 'astra_genai_image_edit', 'mlx_image_generate', 'mlx_image_edit'].includes(job.tool))
        throw new Error('image_refresh_unsupported: requires an existing GenAI image request');
    const plan = JSON.parse(fs.readFileSync(path.join(directory, '.work/image-routing/plans', job.planId + '.json'), 'utf8'));
    const { id, ...body } = plan;
    if (id !== job.planId || routingHash(body) !== id || plan.directory !== directory || plan.outputFile !== job.outputFile || plan.tool !== job.tool)
        throw new Error('image_recovery_plan_invalid');
    gate(plan.tool);
    if (job.tool.startsWith('mlx_image_')) {
        if (!plan.mlxEndpoint)
            throw new Error('image_refresh_unsupported: this plan has no bound MLX render');
        if (job.status === 'completed') {
            if (verifyImageFile(job.outputFile).sha256 !== job.output?.sha256)
                throw new Error('image_cached_output_changed');
            return job;
        }
        if (!fs.existsSync(mlxRenderFile(plan)))
            return job;
        deliverMlxImage(plan);
        return readImageState(directory).jobs[requestId];
    }
    const receiptPath = job.outputFile + '.astra-genai.json';
    let receipt;
    try {
        receipt = job.tool.startsWith('astra_genai_image_')
            ? await recoverNativeImage(receiptPath, { imagePath: job.outputFile, requestId,
                replayUnknown: ['submitting', 'submission_unknown'].includes(job.status) })
            : await recoverGenaiImage(receiptPath);
    }
    catch (error) {
        // Only confirmed terminal job evidence settles the concurrency slot during a refresh.
        const deliveryFailure = error instanceof GenaiImageOutputError;
        if (!deliveryFailure && !(error instanceof GenaiRequestError && error.terminal && error.httpStatus === 200))
            throw error;
        imageTransaction(directory, undefined, current => {
            const pending = current.jobs[requestId];
            if (pending.status === 'completed')
                return;
            if (['submitting', 'submission_unknown'].includes(pending.status))
                Object.assign(pending, { status: 'failed', evidence: error.message, updatedAt: new Date().toISOString() });
            if (deliveryFailure)
                Object.assign(pending, { providerId: error.requestId, usage: error.usage });
        });
        return readImageState(directory).jobs[requestId];
    }
    if (receipt.imagePath !== job.outputFile)
        throw new Error('image_recovery_output_mismatch');
    const result = { content: [{ type: 'text', text: JSON.stringify(receipt) }], imageReceipt: receipt,
        structuredContent: imageExecutionResult(plan, 'completed', receipt, receipt.output) };
    imageTransaction(directory, undefined, current => Object.assign(current.jobs[requestId], {
        status: 'completed', result, output: receipt.output, providerId: receipt.requestId, usage: receipt.usage,
        updatedAt: new Date().toISOString(),
    }));
    return readImageState(directory).jobs[requestId];
}
