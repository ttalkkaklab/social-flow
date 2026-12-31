import { createHash } from 'node:crypto';
import { policySchema, prepareOpenAI, savePrivate, readPrivate, privateFile } from './openai-input.js';
import { cachedJob, runOpenAI, recoverOpenAI, savePlan, loadPlan } from './openai-job.js';
import { managedDispatch } from './episode-dispatch.js';
import { GENERATIONS_ROUTE, GenaiRequestError, astraGenaiBaseUrl } from './astra-genai-client.js';
import { checkedAssetResearch, researchDirection } from './asset-research.js';
import { requireReadyProject } from './project.js';
import { buildNativeImageBody, isNativeH3Image, nativeImageRoute, recoverNativeImage } from './astra-genai-native-image.js';
import { requirePromptHandoff, workflowEpisode } from './production-workflow.js';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { mlxImageFamily } from './image-models.js';
import { ideogramConfigured } from './ideogram-local.js';
import { assertSelection } from './adapter-parameters.js';
import { imageComposition } from './image-composition.js';
import { claimApiConsent, checkImageResolution, flowLimitSchema, apiApprovalSchema, quoteFallback, approvedFallback } from './flow-image.js';
import { IMAGE_ADAPTERS, imageTool, parseImageArgs } from './image-registry.js';
import { imageQuote, imageUsageUsd } from './image-pricing.js';
import { imageTransaction, readImageState } from './image-state.js';
import { canonicalPath, routingHash, withinDirectory } from './routing-files.js';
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
export const imageExecuteSchema = z.object({ directory: z.string().min(1), planId: z.string().regex(/^[a-f0-9]{64}$/),
    flowLimit: flowLimitSchema.optional(), apiApproval: apiApprovalSchema.optional() }).strict();
export const authorizationSchema = z.object({ openai: policySchema.optional(), reference: z.string().min(1), maxUsd: z.number().finite().nonnegative(),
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
export function imageCall(o) {
    const { directory, inputs, prompt } = o;
    const { selection } = imageContext(directory, o.assetId);
    const adapter = imageComposition(selection);
    if (inputs.length > adapter.max)
        throw new Error('image_references_unsupported: ' + selection.engine + ' ' + (selection.model ?? '') + ' takes ' + adapter.max + ' picture(s). ' + o.what + ' uses ' + inputs.length + '.');
    const edit = inputs.length > 0;
    const tool = edit ? imageTool(selection.engine, 'edit') : undefined;
    const imageSize = o.imageSize ?? (o.size ? undefined : selection.imageSize ?? adapter.defaultTier);
    if (imageSize && !adapter.acceptsTier)
        throw new Error('image_size_unsupported: use size in pixels for ' + selection.engine);
    if (selection.engine === 'host' && imageSize && (o.size || imageSize === '512px'))
        throw new Error('image_size_unsupported: use either size or a supported host tier');
    const sent = adapter.prepare?.(inputs, o.outDir) ?? inputs;
    const jobs = readImageState(directory)?.jobs ?? {};
    let k = 1;
    const stem = path.join(o.outDir, o.stem);
    while (fs.existsSync(stem + '-v' + k + '.png') || fs.existsSync(stem + '-v' + k + '.pending.json') || Object.hasOwn(jobs, o.stem + '-v' + k))
        k++;
    const requestId = o.stem + '-v' + k, file = path.join(o.outDir, requestId + '.png');
    const args = { prompt, ...adapter.render({ ...o, inputs: sent, file, imageSize }) };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    return { requestId, ...(tool ? { tool } : {}), operation: (edit ? 'edit' : 'text'),
        args, file, inputs: sent, originalInputs: inputs, negativeSent: !!args.negativePrompt };
}
// Include the board and shared panel metadata even when the prompt and
// reference files do not change. A different version needs a fresh quote.
export function targetRevision(directory, outputFile) {
    const folder = path.dirname(outputFile);
    const files = [path.join(directory, 'storyboard/scenes.js'), path.join(folder, 'identity.md'), path.join(folder, 'panels.json')];
    return routingHash(files.map(file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null));
}
function unresolved(directory, assetId) {
    return Object.values(readImageState(directory)?.jobs ?? {}).some(job => job.assetId === assetId &&
        ['submitting', 'submission_unknown', 'pending'].includes(job.status));
}
function enclosingBoard(file) {
    for (let dir = path.dirname(file);; dir = path.dirname(dir)) {
        if (fs.existsSync(path.join(dir, 'storyboard/scenes.js')))
            return dir;
        if (path.dirname(dir) === dir)
            return;
    }
}
function panelOutput(file, assetId) {
    const folder = path.dirname(file), id = path.basename(folder);
    return ['face', 'front', 'side', 'back'].some(view => assetId === id + '-' + view) &&
        path.basename(path.dirname(folder)) === 'characters' && path.basename(path.dirname(path.dirname(folder))) === 'assets' &&
        fs.existsSync(path.join(folder, 'identity.md'));
}
// Check both the caller's path and the final destination. The directory used
// for billing can be a channel or a subdirectory, not the owning episode.
function checkImageScope(input, context, shot, frame, slot) {
    const { assetId, requestId, args } = input;
    const fail = () => { throw new Error('shot_image_required: compose storyboard shot images through shot_image so intent, camera review and guides are verified'); };
    if (shot) {
        if (assetId !== shot.assetId || requestId !== shot.requestId ||
            context.directory !== fs.realpathSync(shot.episode) || routingHash(args) !== routingHash(shot.args))
            fail();
        return;
    }
    const folder = typeof args.outputPath === 'string' ? args.outputPath : '.work/images';
    const ext = args.outputFormat === 'jpeg' ? 'jpg' : String(args.outputFormat || 'png');
    const name = typeof args.filename === 'string' ? args.filename : requestId + '.' + ext;
    const output = slot ?? path.resolve(context.directory, typeof args.savePath === 'string' ? args.savePath : path.join(folder, name));
    const final = canonicalPath(output);
    for (const file of new Set([output, final])) {
        const owner = enclosingBoard(file);
        if (!owner || owner === context.directory)
            continue;
        const board = imageContext(owner, assetId);
        if (!board.managedShots?.length)
            continue;
        // A shared asset directory can live under a workspace with its own board.
        if (!context.sheets.length || !withinDirectory(path.join(owner, 'assets'), file))
            fail();
        context = { ...board, sheets: context.sheets };
    }
    const ids = new Set([...(context.managedShots ?? []), ...(context.stagedShots ?? [])]);
    if (!ids.size)
        return;
    for (const dir of ['storyboard/images', 'storyboard/frames']) {
        const reserved = path.join(context.directory, dir);
        if (withinDirectory(reserved, output) || withinDirectory(canonicalPath(reserved), final))
            fail();
    }
    if (context.shotOutputs?.some(p => p === output || canonicalPath(p) === final))
        fail();
    const cover = /^(?:s\d{4,}[-_.])?cover(?:$|[-_.])/i;
    const shotLabel = [assetId, requestId, path.basename(output), path.basename(final)].some(label => {
        const stem = path.parse(label).name.toLowerCase();
        if (ids.has(label.toLowerCase()) || ids.has(stem))
            return true;
        const id = label.match(/^(s\d{4,})[-_.]/i)?.[1]?.toLowerCase();
        return id && ids.has(id) && !cover.test(label);
    });
    if (shotLabel)
        fail();
    // A model override names an asset, it does not introduce a new shot.
    // Sheets, covers and channel art may have their own per-asset overrides.
    if (context.nonShotAsset || context.sheets.length || cover.test(assetId) || frame?.kind === 'panel' || panelOutput(final, assetId) ||
        /^(?:logo|avatar|banner|branding)(?:$|[-_.])/i.test(assetId))
        return;
    if (context.managedEpisode || context.source === 'shot_override' ||
        (args.outputPath || args.savePath) && withinDirectory(path.join(context.directory, '.work'), final))
        fail();
}
// A generic image receipt remains a generic image receipt after a copy,
// rename or hard link. Browser downloads may have no image service receipt.
export function assertShotOutputOrigin(episodeDir, file) {
    const directory = fs.realpathSync(episodeDir);
    const workspace = load(selectionHelper).findImageWorkspace(directory);
    const roots = new Set([directory]);
    if (workspace)
        roots.add(workspace);
    if (path.basename(path.dirname(directory)) === 'episodes')
        roots.add(path.resolve(directory, '../..'));
    // Sheet tools can bill a single registered asset instead of the channel.
    for (const root of [...roots]) {
        for (const [group, record] of Object.entries({ locations: 'background.json', props: 'prop.json', characters: 'identity.md' })) {
            const folder = path.join(root, 'assets', group);
            if (!fs.existsSync(folder))
                continue;
            for (const id of fs.readdirSync(folder)) {
                const asset = path.join(folder, id);
                if (fs.existsSync(path.join(asset, record)))
                    roots.add(asset);
            }
        }
    }
    const jobs = [...roots].flatMap(root => Object.values(readImageState(root)?.jobs ?? {}).map(job => ({ root, job })));
    if (!jobs.length)
        return;
    const digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const target = fs.realpathSync(file);
    let known = false;
    for (const { root, job } of jobs) {
        const outputs = job.openai?.outputs ?? [{ path: job.outputFile, sha256: job.output?.sha256 }];
        const matches = outputs.filter(o => o.sha256 === digest);
        if (!matches.length)
            continue;
        known = true;
        if (root !== directory || job.status !== 'completed' || !matches.some(o => o.path === target))
            continue;
        if (!/^[a-f0-9]{64}$/.test(job.planId) || !fs.existsSync(path.join(directory, '.work/image-routing/plans', job.planId + '.json')))
            continue;
        const plan = loadPlan(directory, job.planId);
        if (!(plan.openai?.paths ?? [plan.outputFile]).includes(target))
            continue;
        if (plan.compiledShot || plan.pendingShotHash ||
            plan.frameDigest && readPrivate(directory, plan.id + '.frame.json', plan.frameDigest).kind === 'shot')
            return;
    }
    if (known)
        throw new Error('shot_image_origin_mismatch: this output was not generated for the reserved shot. Use shot_image with the current guide.');
}
export function planImage(raw, shot, frame) {
    gate('image_plan');
    const input = imagePlanSchema.parse(raw);
    requireReadyProject(input.directory);
    const context = imageContext(input.directory, input.assetId);
    checkImageScope(input, context, shot, frame);
    const { selection } = context;
    assertSelection('image', selection, input);
    let tool = input.tool;
    if (!tool)
        tool = imageTool(selection.engine, input.operation);
    let args = { ...input.args }, outputFile;
    const adapter = imageComposition(selection);
    if (adapter.acceptsTier && !args.size && args.imageSize === undefined) {
        const tier = selection.imageSize ?? (args.upscale ? undefined : adapter.defaultTier);
        if (tier)
            args.imageSize = tier;
    }
    const research = context.sheets.map(entry => checkedAssetResearch(entry, context.sheetDirectory, context.decisionDirectory)).filter(item => item !== undefined);
    if (research.length) {
        if (typeof args.prompt !== 'string' || !args.prompt.trim())
            throw new Error('image_prompt_required: describe the requested picture');
        args.prompt += ' ' + researchDirection(research);
        if (selection.engine === 'gemini-image') {
            // Keep the composition source first. Bind the studies as actual Flow references on every replan.
            const paths = [args.imagePath, ...(Array.isArray(args.refImagePaths) ? args.refImagePaths : []),
                ...research.flatMap(item => item.pictures.slice(0, 3).map(p => p.file))];
            const [source, ...others] = new Set(paths.filter((p) => typeof p === 'string' && !!p)
                .map(p => canonicalPath(path.resolve(context.directory, p))));
            args.imagePath = source;
            args.refImagePaths = others;
            tool = imageTool(selection.engine, 'edit');
        }
    }
    const nativeH3 = selection.engine === 'astra-genai-native' && isNativeH3Image(selection.model);
    if (selection.engine === 'host') {
        if (args.imageSize !== undefined && !['1K', '2K', '4K', '8K'].includes(String(args.imageSize)))
            throw new Error('image_size_unsupported: select a host tier from 1K, 2K, 4K or 8K');
        if (input.tool)
            throw new Error('image_selection_mismatch: host has no MCP adapter');
        tool = 'host_external';
    }
    else {
        if (!tool)
            throw new Error('image_operation_unsupported');
        gate(tool);
        const expected = IMAGE_ADAPTERS[tool]?.operation;
        if (input.operation && !(selection.engine === 'gemini-image' && research.length && input.operation === 'text') && expected !== (input.operation === 'variation' ? 'text' : input.operation))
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
    for (const item of research)
        for (const picture of item.pictures)
            inputs[picture.file] = picture.sha256;
    const openai = selection.engine === 'gpt-image' ? prepareOpenAI(context.directory, input.assetId, args, tool === 'gpt_image_img2img', inputs, context.authorization ? authorizationSchema.parse(context.authorization).openai : undefined).summary : undefined;
    if (!shot && outputFile) {
        for (const file of openai?.paths ?? [outputFile])
            checkImageScope(input, context, undefined, frame, file);
    }
    if (openai && frame && (!outputFile || args.outputFormat !== 'png'))
        throw new Error('image_frame_requires_png');
    const flow = adapter.handoff?.(args);
    if (flow && unresolved(context.directory, input.assetId))
        throw new Error('image_asset_pending: reconcile the earlier submission first');
    if (selection.engine === 'astra-genai-native')
        buildNativeImageBody(args, tool === 'astra_genai_image_edit');
    if (selection.engine === 'astra-genai')
        buildGenaiImageBody((tool === 'astra_genai_edit' ? genaiImageEditSchema : genaiImageSchema).parse(args));
    if (outputFile && Object.hasOwn(inputs, outputFile))
        throw new Error('image_output_overwrites_input');
    const quote = flow ? { reserveUsd: 0, revision: '2026-12-19', basis: 'Google Flow browser handoff. Verify zero credits and remaining daily quota.' }
        : imageQuote(selection.engine, selection.model, input.reserveUsd);
    if (openai) {
        if (openai.mode === 'batch')
            Object.assign(quote, { rates: { text: 2.5, image: 4, output: 15 }, basis: 'Batch reservation for all images. USD per million tokens.' });
        const policy = context.authorization ? authorizationSchema.parse(context.authorization).openai : undefined;
        const extra = !!args.responses || !!args.svg || args.outputFormat === 'svg';
        const floor = openai.n * ((policy?.reservePerOutputUsd ?? 0) + Number(args.partialImages ?? 0) * 0.003) + (extra ? policy?.secondaryReserveUsd ?? Infinity : 0);
        if (((openai.n > 1 || extra) && !policy?.reservePerOutputUsd) || quote.reserveUsd + 1e-9 < floor)
            throw new Error('openai_reservation_floor');
    }
    const pendingShot = flow && shot && outputFile ? path.join(path.dirname(outputFile), input.requestId + '.pending.json') : undefined;
    const route = nativeH3 ? nativeImageRoute(selection.model) : undefined;
    const body = { version: 1, directory: context.directory, assetId: input.assetId, requestId: input.requestId,
        tool: tool, args, sourceArgs: input.args, selection, source: context.source, contextRevision: context.revision,
        inputs, ...(research.length ? { research } : {}), ...(selection.engine === 'mlx' && mlxImageFamily(selection.model) === 'h3-image' ? { mlxEndpoint: mlxServeUrl(), mlxSize: h3ImageSize(args) } : {}),
        ...(route ? { gateway: astraGenaiBaseUrl(route) } : {}), ...(route === GENERATIONS_ROUTE ? { gatewayRoute: route } : {}),
        ...(openai ? { openai, ...(frame ? { frameDigest: routingHash(frame), targetRevision: targetRevision(context.directory, outputFile) } : {}) } : {}),
        ...(shot && !openai && !flow ? { compiledShot: true } : {}),
        ...(flow ? { flow, targetRevision: targetRevision(context.directory, outputFile) } : {}), ...(pendingShot ? { pendingShot, pendingShotHash: routingHash(shot) } : {}),
        ...(outputFile ? { outputFile } : {}), quote, execution: flow || selection.engine === 'host' ? 'host_handoff' : 'server' };
    const plan = { ...body, id: routingHash(body) };
    if (openai && frame)
        savePrivate(context.directory, plan.id + '.frame.json', frame);
    savePlan(plan);
    return plan;
}
/** Do not send base64 source images back into the agent context. */
export function imagePlanSummary(plan) {
    const { args, sourceArgs: _source, flow: _flow, pendingShot: _pending, ...summary } = plan;
    const researchImages = plan.research?.flatMap(item => item.pictures.map(picture => picture.file));
    const handoff = plan.flow ? { prompt: args.prompt, ...(researchImages?.length ? { researchImages } : {}), referenceImages: [args.imagePath, ...(args.refImagePaths ?? [])].filter(Boolean),
        savePath: plan.outputFile, ...plan.flow,
        ...('download' in plan.flow && plan.flow.download === 'original' && plan.flow.aspectRatio && !plan.flow.limitation
            ? { batch: { tool: 'flow_session', action: 'image_batch', parallelism: 4, entry: { directory: plan.directory, planId: plan.id } } } : {}), } : plan.execution === 'host_handoff' && plan.research?.length ? {
        prompt: args.prompt, researchImages: plan.research.flatMap(item => item.pictures.map(picture => picture.file)),
    } : undefined;
    const requestedSize = args.imageSize ?? args.size ?? (args.width && args.height ? args.width + 'x' + args.height : undefined);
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
export async function executeImage(raw, dispatch, shot, verifyShot) {
    gate('image_execute');
    const input = imageExecuteSchema.parse(raw);
    const directory = fs.realpathSync(input.directory);
    const plan = loadPlan(directory, input.planId);
    const { id } = plan;
    if (plan.execution === 'host_handoff' && !plan.flow)
        throw new Error('host_handoff_required: call the selected host tool, never substitute an API');
    if ((input.flowLimit && input.apiApproval) || (!plan.flow && (input.flowLimit || input.apiApproval)))
        throw new Error('image_api_approval_scope: quote and approval are separate Google Flow steps');
    gate(plan.tool);
    const priorJobs = readImageState(directory)?.jobs;
    const previous = priorJobs && Object.hasOwn(priorJobs, plan.requestId) ? priorJobs[plan.requestId] : undefined;
    if (previous) {
        if (previous.planId !== id)
            throw new Error('image_request_id_conflict');
        if (previous.status === 'completed') {
            if (plan.openai && previous.openai?.outputs)
                return cachedJob(plan, previous);
            if (!plan.outputFile || readImageMetadata(plan.outputFile).sha256 !== previous.output?.sha256)
                throw new Error('image_cached_output_changed');
            const cached = previous.result;
            return { ...cached, structuredContent: imageExecutionResult(plan, 'completed', { usage: previous.usage, requestId: previous.providerId }, previous.output) };
        }
        throw new Error('image_request_pending: inspect image_status; never resubmit this request ID');
    }
    const { workspace } = requireReadyProject(directory);
    if (plan.openai && Object.entries(plan.inputs).some(([file, sha]) => !fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== sha))
        throw new Error('image_plan_stale: input bytes changed');
    if (plan.openai?.mode === 'batch')
        throw new Error('image_use_batch_submit');
    const frame = loadFrame(plan);
    if (frame?.kind === 'shot') {
        shot = frame.request;
        if (!verifyShot)
            throw new Error('shot_image_required');
        requirePromptHandoff(directory, undefined, [plan.assetId]);
        verifyShot(String(frame.input.path), plan.assetId, frame.request);
    }
    const context = imageContext(directory, plan.assetId);
    if (context.revision !== plan.contextRevision)
        throw new Error('image_plan_stale: selection or authorization changed');
    if (plan.selection.engine === 'gemini-image' && !plan.flow)
        throw new Error('image_plan_stale: replan for Google Flow');
    const currentShot = () => {
        const pending = JSON.parse(fs.readFileSync(plan.pendingShot, 'utf8'));
        if (!verifyShot || pending.completed || pending.id !== plan.assetId || routingHash(pending.request) !== plan.pendingShotHash ||
            canonicalPath(pending.path) !== path.resolve(path.dirname(plan.pendingShot), '../scenes.js') ||
            canonicalPath(pending.request.file) !== plan.outputFile)
            throw new Error('shot_image_request_mismatch');
        requirePromptHandoff(directory, undefined, [plan.assetId]);
        verifyShot(pending.path, plan.assetId, pending.request);
        return pending.request;
    };
    if (plan.pendingShot)
        shot = currentShot();
    const fresh = planImage({ directory, assetId: plan.assetId, requestId: plan.requestId, tool: plan.tool, args: plan.sourceArgs, reserveUsd: plan.quote.reserveUsd }, shot, frame);
    if (fresh.id !== id)
        throw new Error('image_plan_stale: inputs or contract changed');
    let charge = plan.quote, dispatchArgs = plan.args;
    if (plan.flow) {
        if (fs.existsSync(plan.outputFile))
            throw new Error('image_output_exists: inspect the downloaded file before a paid request');
        if (!input.flowLimit && !input.apiApproval) {
            const handoff = { status: 'flow_handoff', ...imagePlanSummary(plan) };
            return { content: [{ type: 'text', text: JSON.stringify(handoff) }], structuredContent: handoff };
        }
        if (input.flowLimit) {
            const quote = quoteFallback(plan, input.flowLimit);
            return { content: [{ type: 'text', text: JSON.stringify(quote) }], structuredContent: quote };
        }
        const approved = approvedFallback(plan, input.apiApproval);
        charge = approved.charge;
        dispatchArgs = approved.args;
    }
    const dispatchTool = plan.flow && dispatchArgs.upscale ? 'gemini_image_img2img' : plan.tool;
    environment(dispatchTool);
    // A confirmed quote authorizes exactly one plan when there is no standing
    // budget. Existing workspace and episode caps always have priority.
    const singleApproval = context.authorization === undefined && plan.flow ? input.apiApproval : undefined;
    if (context.authorization === undefined && charge.reserveUsd > 0 && !singleApproval)
        throw new Error('image_authorization_required: this paid image request needs the episode or workspace image spending authorization before submission.');
    const auth = context.authorization === undefined
        ? { reference: singleApproval?.reference ?? 'local execution', maxUsd: charge.reserveUsd, maxConcurrent: 1, maxAttempts: 3, openingSpendUsd: undefined }
        : authorizationSchema.parse(context.authorization);
    if (plan.selection.engine === 'gpt-image' && !plan.openai)
        throw new Error('image_plan_stale: replan the legacy request');
    const prepared = plan.openai ? preflightOpenAI(plan, authorizationSchema.parse(context.authorization)) : undefined;
    imageTransaction(directory, auth.openingSpendUsd, state => {
        if (prepared)
            return claimOpenAI(state, plan, auth);
        if (Object.hasOwn(state.jobs, plan.requestId))
            throw new Error('image_request_pending');
        const jobs = Object.values(state.jobs);
        if (plan.flow && input.apiApproval) {
            if (jobs.some(job => job.assetId === plan.assetId && ['submitting', 'submission_unknown', 'pending'].includes(job.status)))
                throw new Error('image_asset_pending');
            if (jobs.some(job => job.apiApproval?.reference === input.apiApproval.reference))
                throw new Error('image_api_consent_reused');
            if (targetRevision(directory, plan.outputFile) !== plan.targetRevision ||
                imageContext(directory, plan.assetId).revision !== plan.contextRevision ||
                Object.entries(plan.inputs).some(([file, sha]) => readImageMetadata(file).sha256 !== sha))
                throw new Error('image_plan_stale: target changed before dispatch');
            if (plan.pendingShot)
                currentShot();
        }
        if (jobs.filter(job => !job.openai?.batchKey && ['submitting', 'submission_unknown', 'pending'].includes(job.status)).length >= auth.maxConcurrent)
            throw new Error('image_concurrency_limit');
        const committed = singleApproval ? 0 : jobs.reduce((sum, job) => sum + (job.spentUsd ?? job.reserveUsd), state.openingSpendUsd);
        if (committed + charge.reserveUsd > auth.maxUsd + 1e-9)
            throw new Error('image_budget_exceeded');
        if (jobs.filter(job => job.assetId === plan.assetId).length >= auth.maxAttempts)
            throw new Error('image_attempt_limit');
        if (jobs.some(job => (job.openai?.paths ?? [job.outputFile]).includes(plan.outputFile) && job.status !== 'failed'))
            throw new Error('image_output_reserved');
        if (plan.outputFile && fs.existsSync(plan.outputFile))
            throw new Error('image_output_exists: choose a new path; do not overwrite prior assets');
        if (input.apiApproval)
            claimApiConsent(workspace, plan, input.apiApproval);
        state.jobs[plan.requestId] = { outputFile: plan.outputFile, planId: id, requestId: plan.requestId, assetId: plan.assetId, tool: dispatchTool,
            ...(input.apiApproval ? { apiApproval: input.apiApproval } : {}),
            status: 'submitting', ownerPid: process.pid, ownerHost: os.hostname(), reserveUsd: charge.reserveUsd, updatedAt: new Date().toISOString() };
    });
    const started = Date.now();
    let ok = false, providerCompleted = false;
    try {
        const native = plan.mlxEndpoint ? mlxRenderFile(plan) : undefined;
        const args = native ? { ...dispatchArgs, outputPath: path.dirname(native), filename: path.basename(native) } : dispatchArgs;
        const result = await managedDispatch('image', () => dispatch(dispatchTool, args, prepared ? () => runOpenAI(plan, prepared.wire, prepared.parent.firstSavedAt) : undefined));
        if (prepared && result.structuredContent?.version === 2) {
            ok = !result.isError;
            return result;
        }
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
        if (plan.flow)
            checkImageResolution(dispatchArgs, output, true);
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
        if (plan.openai && message.startsWith('image_state_busy'))
            throw new Error('image_state_busy: refresh the local receipt, never resubmit');
        const recovered = imageTransaction(directory, undefined, state => {
            const job = state.jobs[plan.requestId];
            if (job.status === 'completed')
                return job.result;
            if (job.openai && job.status !== 'submitting')
                return;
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
        if (!plan.openai)
            recordUsage(plan.outputFile, { ts: new Date().toISOString(), tool: dispatchTool, ok, ms: Date.now() - started,
                ...priceOf(dispatchTool, dispatchArgs), note: 'Image routing receipt is authoritative; price key is a legacy estimate',
                detail: { requestId: plan.requestId, planId: plan.id, reserveUsd: charge.reserveUsd } });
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
    if (IMAGE_ADAPTERS[tool].engine === 'gpt-image')
        throw new Error('image_context_required: paid OpenAI calls require imageContext');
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
    if (IMAGE_ADAPTERS[tool].engine === 'gemini-image')
        throw new Error('image_context_required: Nano Banana uses Google Flow first. Use image_plan with the saved selection.');
    const parsed = parseImageArgs(tool, args);
    inputFiles(parsed, process.cwd());
    return dispatch(tool, parsed);
}
export function imageStatus(raw) {
    gate('image_status');
    const input = z.object({ directory: z.string().min(1), requestId: idSchema, action: z.enum(['read', 'reconcile', 'refresh', 'cancel', 'delete']).default('read'),
        retainReservation: z.literal(true).optional(), executorStopped: z.boolean().optional(), evidence: z.string().trim().min(1).optional(), spentUsd: z.number().finite().nonnegative().optional() }).strict().parse(raw);
    const directory = fs.realpathSync(input.directory);
    if (input.action === 'refresh' || input.action === 'cancel' || input.action === 'delete') {
        const job = readImageState(directory)?.jobs[input.requestId];
        if (job?.openai)
            return recoverOpenAI(directory, job, input.action);
        if (input.action !== 'refresh')
            throw new Error('image_status_unsupported');
        return refreshGenaiImage(directory, input.requestId);
    }
    if (input.action === 'reconcile') {
        if (!input.evidence || (input.spentUsd === undefined) !== !!input.retainReservation)
            throw new Error('image_reconciliation_requires_billing_evidence');
        imageTransaction(directory, undefined, state => {
            const job = Object.hasOwn(state.jobs, input.requestId) ? state.jobs[input.requestId] : undefined;
            if (!job || !['submitting', 'submission_unknown', 'failed'].includes(job.status))
                throw new Error('image_reconciliation_requires_unknown_terminal_request');
            if (job.openai?.batchKey && job.status !== 'failed' && job.evidence !== 'image_batch_missing_line')
                throw new Error('image_use_batch_status');
            if (job.openai && job.status !== 'failed' && fs.existsSync(privateFile(directory, job.planId + '.delivery.json')))
                throw new Error('image_refresh_delivery_first');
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
            const canRefresh = input.retainReservation && job.openai?.responseId && loadPlan(directory, job.planId).openai?.store;
            if (input.retainReservation && ((!job.apiApproval && !job.openai) || (!job.openai && job.providerId) || canRefresh || job.spentUsd !== undefined ||
                job.status === 'failed' || !input.executorStopped))
                throw new Error('image_reconciliation_requires_stopped_stateless_attempt');
            job.status = 'failed';
            job.spentUsd = input.spentUsd;
            job.evidence = (input.retainReservation ? 'Unverified charge. Retained reservation. ' : '') + input.evidence;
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
                replayUnknown: ['submitting', 'submission_unknown', 'pending'].includes(job.status) })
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
export function loadFrame(plan) {
    if (!plan.frameDigest)
        return;
    const frame = readPrivate(plan.directory, plan.id + '.frame.json', plan.frameDigest);
    if (targetRevision(plan.directory, plan.outputFile) !== plan.targetRevision ||
        Object.entries(plan.inputs).some(([file, sha]) => readImageMetadata(file).sha256 !== sha))
        throw new Error('image_frame_stale');
    return frame;
}
export function preflightOpenAI(plan, auth) {
    gate('image_execute');
    environment(plan.tool);
    if (!plan.openai || plan.selection.engine !== 'gpt-image' || !plan.outputFile)
        throw new Error('image_openai_plan_required');
    const inputs = {};
    const prepared = prepareOpenAI(plan.directory, plan.assetId, plan.args, plan.tool === 'gpt_image_img2img', inputs, auth.openai);
    if (routingHash(prepared.summary) !== routingHash(plan.openai) || Object.entries(inputs).some(([file, digest]) => plan.inputs[file] !== digest))
        throw new Error('image_plan_stale');
    return prepared;
}
export function claimOpenAI(state, plan, auth, batchKey) {
    const jobs = Object.values(state.jobs), paths = plan.openai.paths;
    if (Object.hasOwn(state.jobs, plan.requestId))
        throw new Error('image_request_pending');
    if (imageContext(plan.directory, plan.assetId).revision !== plan.contextRevision)
        throw new Error('image_plan_stale');
    const pending = jobs.filter(j => ['submitting', 'pending', 'submission_unknown'].includes(j.status));
    const occupied = pending.filter(j => !!j.openai?.batchKey === !!batchKey);
    if (occupied.length >= (batchKey ? auth.openai?.maxBatchItems ?? auth.maxConcurrent : auth.maxConcurrent))
        throw new Error('image_concurrency_limit');
    if (jobs.reduce((sum, j) => sum + (j.spentUsd ?? j.reserveUsd), state.openingSpendUsd) + plan.quote.reserveUsd > auth.maxUsd + 1e-9)
        throw new Error('image_budget_exceeded');
    if (pending.some(j => j.assetId === plan.assetId))
        throw new Error('image_asset_pending');
    if (jobs.filter(j => j.assetId === plan.assetId).length >= auth.maxAttempts)
        throw new Error('image_attempt_limit');
    if (paths.some(file => jobs.some(j => j.status !== 'failed' && (j.openai?.paths ?? [j.outputFile]).includes(file))))
        throw new Error('image_output_reserved');
    if (paths.some(file => fs.existsSync(file) || canonicalPath(file) !== file))
        throw new Error('image_output_exists');
    state.jobs[plan.requestId] = { planId: plan.id, requestId: plan.requestId, assetId: plan.assetId, tool: plan.tool, outputFile: paths[0],
        openai: { scope: plan.openai.scope, paths, batchKey }, status: 'submitting', ownerPid: process.pid, ownerHost: os.hostname(),
        reserveUsd: plan.quote.reserveUsd, updatedAt: new Date().toISOString() };
}
