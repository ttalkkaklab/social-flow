/** A Higgsfield scene from the storyboard to its verified file: one gateway quote, spent at most once. */
import { composeHiggsfieldScene } from './higgsfield-scene.js';
import { HIGGSFIELD_MUSE, higgsfieldOptions, model as higgsfieldModel } from './higgsfield-contract.js';
import { executeHiggsfield, higgsfieldReceipt, quoteHiggsfield, saveHiggsfieldOutput, verifyHiggsfieldOutput } from './higgsfield-video.js';
import { mediaHash, resolveOutputFile } from './media-utils.js';
import { quoteVideo } from './video-pricing.js';
import { higgsfieldDelivery } from './video-review.js';
const sceneArgs = (plan) => plan.args;
function evidence(plan) {
    if (!plan.higgsfieldQuote)
        throw new Error('higgsfield_quote_required: use video_plan for a live credit quote');
    return { higgsfieldQuote: plan.higgsfieldQuote };
}
export const higgsfieldLifecycle = {
    // Every plan of this tool, so one without a quote is refused instead of dispatched.
    owns: () => true,
    submit: async (plan) => executeHiggsfield(evidence(plan).higgsfieldQuote, sceneArgs(plan)),
    async verify(plan, job) {
        const args = sceneArgs(plan), target = resolveOutputFile(args.outputPath, args.filename, 'video');
        const digest = higgsfieldDelivery(plan, job)?.sha256;
        if (!digest || mediaHash(target) !== digest)
            throw new Error('Higgsfield delivery changed; refresh the original request');
        await verifyHiggsfieldOutput(target, args);
    },
    async observe(plan, job) {
        const quote = evidence(plan).higgsfieldQuote;
        const delivery = higgsfieldDelivery(plan, job);
        if (job.status === 'completed' && !delivery)
            throw new Error('Higgsfield delivery receipt is missing or does not match the approved quote');
        const receipt = await higgsfieldReceipt(quote);
        if (job.providerId && receipt.job_id !== job.providerId)
            throw new Error('Higgsfield recovery job ID mismatch');
        const view = { gatewayOrigin: receipt.gateway_origin, quoteId: receipt.id, credits: receipt.credits };
        const seen = { view, ...(receipt.job_id ? { providerId: receipt.job_id } : {}) };
        if (receipt.status === 'completed') {
            const output = await saveHiggsfieldOutput(receipt, sceneArgs(plan), delivery?.sha256);
            return output.success ? { ...seen, state: 'completed', result: { content: [{ type: 'text', text: JSON.stringify(output) }] } }
                : { ...seen, state: 'unknown', evidence: output.error };
        }
        if (receipt.status === 'failed')
            return { ...seen, state: 'failed', evidence: receipt.detail ?? undefined };
        if (receipt.status === 'submitted')
            return { ...seen, state: 'submitted' };
        // The gateway claims a quote in one conditional update before it calls the provider.
        if (receipt.status === 'quoted' && !job.providerId)
            return { view, state: 'unclaimed', evidence: 'The gateway has not claimed the quote. Execute this approved plan to submit it.' };
        return { ...seen, state: 'unknown', evidence: 'Gateway quote status: ' + receipt.status };
    },
    quoted: {
        promptLimit: 20000,
        evidence,
        quote: async (plan) => ({ higgsfieldQuote: await quoteHiggsfield(plan.id, sceneArgs(plan), plan.inputs) }),
        compile({ episode, board, members, direction, selection, args, requestId, maxCostUsd, output }) {
            const model = higgsfieldModel.parse(selection.model), options = higgsfieldOptions.parse(args);
            if (options.model && options.model !== model || options.resolution && selection.resolution && options.resolution !== selection.resolution)
                throw new Error('model_selection_mismatch: Higgsfield model or resolution');
            const quote = quoteVideo('higgsfield_scene', { reserveUsd: options.reserveUsd ?? maxCostUsd });
            if (maxCostUsd !== undefined && quote.reserveUsd > maxCostUsd)
                throw new Error('video_quote_exceeded');
            const outputPath = output(options.outputPath ?? 'storyboard/video'), filename = options.filename ?? requestId + '.mp4';
            resolveOutputFile(outputPath, filename, 'video');
            const { args: composed, ...scene } = composeHiggsfieldScene(episode, board, members, direction, {
                model, resolution: selection.resolution ?? options.resolution ?? (model === 'magi_2' ? '1080p' : '720p'),
                aspectRatio: options.aspectRatio ?? (board.FORMAT === 'shorts-9x16' ? '9:16' : '16:9'), generateAudio: options.generateAudio,
                outputPath, filename, reserveUsd: quote.reserveUsd, ...(options.maxCredits === undefined ? {} : { maxCredits: options.maxCredits })
            });
            return { ...scene, args: { ...composed }, quote };
        },
        pictureFiles: plan => sceneArgs(plan).medias.filter(media => ['start_image', 'end_image', 'image_references'].includes(media.role))
            .map(media => media.sourcePath),
        pictureField(plan, shotId, file, role) {
            const request = plan.sceneRequest;
            const pins = request && 'images' in request ? request.images.filter(pin => pin.shotId === shotId && pin.path === file) : [];
            const media = sceneArgs(plan).medias.findIndex(row => row.sourcePath === file && pins.some(pin => {
                if (pin.role === 'end')
                    return role !== 'opening' && (row.role === 'end_image' ||
                        sceneArgs(plan).model === HIGGSFIELD_MUSE && row.role === 'image_references');
                if (pin.role === 'start')
                    return row.role === 'start_image' || row.role === 'image_references';
                return pin.role === 'composition' && row.role === 'image_references';
            }));
            return media >= 0 ? 'medias[' + media + '].sourcePath' : undefined;
        },
    },
};
