/** Google Flow runs in the user's browser. A separate, quoted consent is
 * required to send the original request to the metered Interactions API. */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { GEMINI_IMAGE_SPECS, geminiPixels, buildGeminiImageBody, geminiEditSchema, geminiImageSchema } from './gemini-image.js';
import { imageQuote } from './image-pricing.js';
import { readImageMetadata } from './image-media.js';
import { geminiJson } from './gemini-media.js';
import { atomicJson, routingHash, withinDirectory } from './routing-files.js';
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const flowLimitSchema = z.object({
    reason: z.enum(['generation_limit', 'upscale_limit', 'unsupported_feature']),
    evidence: z.string().trim().min(1).max(1000).describe('Observed Flow quota message or confirmed missing feature. Never infer from a timeout, login or pending job.'),
    upscaleSource: z.string().min(1).optional().describe('When Flow generated an original but cannot upscale it, supply that downloaded file in the plan directory.'),
    reserveUsd: z.number().finite().positive().describe('Proposed reservation for one API request including input and thinking.'),
}).strict();
export const apiApprovalSchema = z.object({
    quoteId: hash, confirmCharge: z.literal(true),
    reference: z.string().trim().min(1).max(500).describe('Reference to explicit user consent after showing this quote.'),
}).strict();
// Flow downloads may use UHD dimensions. A native API tier uses Google's
// model-specific pixel area instead. Keep the paid file on a mismatch.
export function checkImageResolution(args, output, api = false) {
    if (typeof args.imageSize !== 'string')
        return;
    if (args.upscale) {
        const source = readImageMetadata(String(args.imagePath));
        const growth = output.width * output.height / (source.width * source.height);
        if (growth < 0.95 || Math.abs(output.width * source.height / (output.height * source.width) - 1) > 0.05)
            throw new Error('image_resolution_mismatch: the upscale shrank or changed aspect');
        // Google can pass through an input above the target and limits growth on tiny inputs.
        if (source.width * source.height < 900000 || source.width * source.height >= (parseInt(args.imageSize) * 1024) ** 2)
            return;
    }
    const tier = args.imageSize;
    const { width, height } = output;
    // Host tools can honor the exact canvas or return the corresponding Flow tier.
    const canvas = !api && typeof args.size === 'string' ? args.size : undefined;
    if (canvas === width + 'x' + height)
        return;
    const aspect = typeof args.aspectRatio === 'string' ? args.aspectRatio : canvas?.replace('x', ':');
    const exact = api && aspect ? geminiPixels(String(args.model), aspect, tier) : undefined;
    const side = tier === '512px' ? 512 : parseInt(tier) * 1024;
    const area = width * height / (side * side);
    const [w, h] = aspect?.split(':').map(Number) ?? [width, height];
    const matches = exact ? exact === width + 'x' + height :
        Math.abs((width * h) / (height * w) - 1) < 0.05 && (area >= 0.85 && area <= 1.25 ||
            !api && Math.max(width, height) === 1920 * (side / 2048) && Math.min(width, height) === 1080 * (side / 2048));
    if (!matches)
        throw new Error('image_resolution_mismatch: requested ' + tier + ' ' + (exact ?? aspect ?? '') +
            ', received ' + width + 'x' + height + '. Keep the file and inspect before retrying.');
}
export function flowImageHandoff(args) {
    const model = String(args.model), imageSize = String(args.imageSize);
    const spec = GEMINI_IMAGE_SPECS[model];
    const upscale = args.upscale === true;
    const native = imageSize === '1K' ? '1K' : spec.flowDefault ?? '1K';
    const download = imageSize === native ? 'original' : imageSize;
    const limitation = imageSize === '512px' ? 'Flow has no documented 512px download. Do not generate a different tier.'
        : upscale ? 'Only a Flow-generated original in the project can be upscaled in Flow. Verify its identity.'
            : args.background === 'transparent' ? 'Verify transparent output support before generation.' : undefined;
    const apiPixels = args.aspectRatio ? geminiPixels(model, String(args.aspectRatio), imageSize) : undefined;
    return {
        provider: 'google-flow', browser: 'Ego Lite', model: spec.flowName, imageSize, count: 1,
        ...(args.aspectRatio ? { aspectRatio: args.aspectRatio } : {}),
        ...(limitation ? { limitation } : {}),
        ...(imageSize === '512px' ? { operation: 'check_availability' } : upscale ? { operation: 'upscale', download: imageSize } : {
            operation: args.imagePath ? 'edit' : 'generate', native, download,
        }),
        ...(args.background ? { background: args.background } : {}),
        instructions: 'Before episode work register the entire non-voiceOnly cast with flow_session sheets, sync and character. Check backgrounds and props. Verify the exact model, references, aspect, resolution and zero credit quote in Flow. For a shot, attach what character_proportion outfit_frames lists. Read the attached pictures back, then review the download with source google_flow and attachments. Inspect the downloaded file. Stop on unavailable settings or ambiguous submission. Never substitute a model.',
        apiFallback: { model, imageSize, ...(apiPixels ? { apiPixels } : {}),
            operation: upscale ? 'upscale' : args.imagePath ? 'edit' : 'generate',
            outputUsd: spec.outputTokens[imageSize] * spec.rates.media / 1e6,
            notice: 'Separate Gemini API billing. Flow quotas do not apply. Input and thinking are extra. On a confirmed limit or unavailable feature use image_execute with flowLimit only. Show the quote and offer to wait. Require explicit consent before apiApproval.' },
    };
}
const quoteFile = (plan, id) => join(plan.directory, '.work/image-routing/quotes', id + '.json');
function fallbackRequest(plan, limit) {
    const handoff = plan.flow;
    const api = handoff.apiFallback;
    const charge = imageQuote('gemini-image', api.model, limit.reserveUsd, api.imageSize);
    let args = plan.args;
    let sourceHash;
    if (limit.reason === 'upscale_limit' && (!('download' in handoff) || handoff.download === 'original'))
        throw new Error('image_limit_mismatch: this Flow plan does not request an upscale');
    if (limit.upscaleSource || (limit.reason === 'upscale_limit' && !args.upscale)) {
        if (!limit.upscaleSource || args.upscale || limit.reason === 'generation_limit')
            throw new Error('image_upscale_source_required: preserve the Flow original. Never regenerate to work around an upscale limit.');
        if (!GEMINI_IMAGE_SPECS[api.model].upscale || !('native' in handoff) || handoff.download === 'original')
            throw new Error('image_upscale_unsupported: keep the original and wait or request another model explicitly');
        const imagePath = realpathSync(resolve(plan.directory, limit.upscaleSource));
        if (!withinDirectory(plan.directory, imagePath))
            throw new Error('image_upscale_source_outside_directory');
        const source = readImageMetadata(imagePath);
        checkImageResolution({ imageSize: handoff.native, aspectRatio: args.aspectRatio }, source);
        sourceHash = source.sha256;
        args = { model: api.model, imageSize: api.imageSize, upscale: true, imagePath, outputPath: args.outputPath, filename: args.filename };
    }
    // Apply the inline API envelope limit only after the browser route stops.
    const parsed = (args.imagePath ? geminiEditSchema : geminiImageSchema).parse(args);
    geminiJson(buildGeminiImageBody(parsed));
    // Local budgeting floor, not a provider token count or a spending ceiling.
    const inputAllowance = Buffer.byteLength(String(args.prompt ?? '')) +
        (args.imagePath ? 1 + (Array.isArray(args.refImagePaths) ? args.refImagePaths.length : 0) : 0) * 1120;
    const rates = GEMINI_IMAGE_SPECS[api.model].rates;
    const minimumUsd = Math.ceil(api.outputUsd * 1e6 + inputAllowance * rates.input + 512 * rates.text) / 1e6;
    if (limit.reserveUsd < minimumUsd)
        throw new Error('image_quote_required: allow at least $' + minimumUsd + ' for this request including input and thinking');
    return { args, charge, sourceHash, minimumUsd };
}
export function quoteFallback(plan, limit) {
    const { args, charge, sourceHash, minimumUsd } = fallbackRequest(plan, limit);
    const { model, imageSize, outputUsd, operation, apiPixels } = plan.flow.apiFallback;
    const task = args.upscale ? 'upscale' : operation;
    const body = { planId: plan.id, requestId: plan.requestId, limit, model, imageSize, outputUsd, operation: task, count: 1,
        ...(sourceHash ? { sourceHash } : {}), ...(!args.upscale && apiPixels ? { apiPixels } : {}),
        minimumUsd, expiresAt: Date.now() + 15 * 60_000, ratesUsdPerMillion: charge.rates, reserveUsd: charge.reserveUsd,
        message: 'Gemini API ' + model + ' ' + task + ' ' + imageSize + ' × 1. Standard output $' + outputUsd +
            ' plus input and thinking. Proposed reservation $' + charge.reserveUsd + ' is not a provider cap. Google Flow allowances do not apply. Ask whether to wait or pay for this one request.' };
    const quoteId = routingHash(body);
    atomicJson(quoteFile(plan, quoteId), body);
    return { status: 'awaiting_api_approval', quoteId, ...body };
}
export function approvedFallback(plan, approval) {
    const file = quoteFile(plan, approval.quoteId);
    if (!existsSync(file))
        throw new Error('image_api_quote_missing');
    const body = JSON.parse(readFileSync(file, 'utf8'));
    if (routingHash(body) !== approval.quoteId || body.planId !== plan.id)
        throw new Error('image_api_quote_mismatch');
    if (!(body.expiresAt > Date.now()))
        throw new Error('image_api_quote_expired: request a fresh quote and consent');
    const request = fallbackRequest(plan, flowLimitSchema.parse(body.limit));
    if (routingHash(body.ratesUsdPerMillion) !== routingHash(request.charge.rates) ||
        body.outputUsd !== request.charge.outputUsd || request.sourceHash !== body.sourceHash)
        throw new Error('image_api_quote_stale');
    return request;
}
/** Atomic across episode ledgers. A crash after claiming requires new consent. */
export function claimApiConsent(workspace, plan, approval) {
    const directory = join(workspace, '.work/image-routing/consents');
    mkdirSync(directory, { recursive: true });
    const file = join(directory, routingHash(approval.reference.normalize('NFC')) + '.json');
    try {
        writeFileSync(file, JSON.stringify({ quoteId: approval.quoteId, planId: plan.id, requestId: plan.requestId }), { flag: 'wx', mode: 0o600 });
    }
    catch (error) {
        if (error.code === 'EEXIST')
            throw new Error('image_api_consent_reused');
        throw error;
    }
}
