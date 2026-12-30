import { GENAI_H3_IMAGE_MODEL, isNativeH3Image, nativeImageSchema, nativeImageEditSchema, validateNativeImageArgs } from './astra-genai-native-image.js';
import { GEMINI_IMAGE_SPECS, geminiImageSchema, geminiEditSchema } from './gemini-image.js';
import { z } from 'zod';
import { genaiImageSchema, genaiImageEditSchema } from './astra-genai-image.js';
import { text2ImageSchema, img2ImgSchema } from './image-client.js';
import { mlxImageGenerateSchema, mlxImageEditSchema } from './mlx-serve-client.js';
import { zimageGenerateSchema } from './zimage-client.js';
import { IDEOGRAM_COMPOSE_STEPS, IDEOGRAM_EDIT_STEPS, IDEOGRAM_MAX_INPUTS, IDEOGRAM_MODEL, IDEOGRAM_TEXT_STEPS, ideogramEditSchema, ideogramGenerateSchema } from './ideogram-local.js';
import { GPT_IMAGE_MODELS, GPT_IMAGE_CONTRACTS, gptImageFamily, assertImageModelAvailable, validateMlxImageOperation } from './image-models.js';
import { validateImageBase64 } from './image-media.js';
import { adapterContracts } from './adapter-parameters.js';
export const IMAGE_ADAPTERS = Object.freeze({
    astra_genai_image_generate: { engine: 'astra-genai-native', operation: 'text', schema: nativeImageSchema },
    astra_genai_image_edit: { engine: 'astra-genai-native', operation: 'edit', schema: nativeImageEditSchema },
    astra_genai_text2img: { engine: 'astra-genai', operation: 'text', schema: genaiImageSchema },
    astra_genai_edit: { engine: 'astra-genai', operation: 'edit', schema: genaiImageEditSchema },
    gemini_image_text2img: { engine: 'gemini-image', operation: 'text', schema: geminiImageSchema },
    gemini_image_img2img: { engine: 'gemini-image', operation: 'edit', schema: geminiEditSchema },
    gpt_image_text2img: { engine: 'gpt-image', operation: 'text', schema: text2ImageSchema },
    gpt_image_img2img: { engine: 'gpt-image', operation: 'edit', schema: img2ImgSchema },
    image_local_generate: { engine: 'zimage', operation: 'text', schema: zimageGenerateSchema },
    ideogram_local_generate: { engine: 'ideogram-local', operation: 'text', schema: ideogramGenerateSchema },
    ideogram_local_edit: { engine: 'ideogram-local', operation: 'edit', schema: ideogramEditSchema },
    mlx_image_generate: { engine: 'mlx', operation: 'text', schema: mlxImageGenerateSchema },
    mlx_image_edit: { engine: 'mlx', operation: 'edit', schema: mlxImageEditSchema },
});
export function imageTool(engine, operation) {
    return Object.keys(IMAGE_ADAPTERS).find(name => IMAGE_ADAPTERS[name].engine === engine &&
        IMAGE_ADAPTERS[name].operation === (operation === 'variation' ? 'text' : operation));
}
function fields(schema) {
    if (schema instanceof z.ZodEffects)
        return fields(schema.innerType());
    return schema instanceof z.ZodObject ? Object.keys(schema.shape) : [];
}
export function parseImageArgs(tool, input) {
    const adapter = IMAGE_ADAPTERS[tool];
    if (!adapter)
        throw new Error('image_adapter_unsupported');
    for (const key of Object.keys(input))
        if (!fields(adapter.schema).includes(key))
            throw new Error('image_argument_unsupported: ' + key);
    const args = adapter.schema.parse(input);
    if (adapter.engine === 'astra-genai-native') {
        const edit = adapter.operation === 'edit';
        validateNativeImageArgs(args, edit);
        if (!(edit && isNativeH3Image(args.model)))
            args.size ??= '1024x1024';
    }
    if (adapter.engine === 'gpt-image') {
        assertImageModelAvailable(String(args.model));
        const refs = (args.sourceImagesBase64 ?? []);
        for (const ref of refs)
            validateImageBase64(ref, String(args.sourceMimeType ?? 'image/png'));
        if (typeof args.maskBase64 === 'string' && refs.length) {
            const mask = validateImageBase64(args.maskBase64, 'image/png');
            const source = validateImageBase64(refs[0]);
            if (mask.width !== source.width || mask.height !== source.height || mask.bytes >= 4 * 1024 * 1024)
                throw new Error('image_mask_invalid: dimensions must match first source; use a PNG below 4MB');
            const bytes = Buffer.from(args.maskBase64, 'base64');
            if (![4, 6].includes(bytes[25]) && !bytes.includes(Buffer.from('tRNS')))
                throw new Error('image_mask_requires_alpha');
        }
    }
    if (adapter.engine === 'mlx' && args.model)
        validateMlxImageOperation(String(args.model), adapter.operation === 'edit' ? 'edit' : args.imagePath ? 'variation' : 'text', args);
    return args;
}
/** One engine's adapters, and one operation's when named, each with its parameters as JSON Schema: shared names apart from its own. */
export function imageAdapterContracts(engine, operation, model, api) {
    const catalog = adapterContracts('image', imageCatalog().adapters.filter(row => row.engine === engine && (!operation || row.operation === operation)), IMAGE_ADAPTERS, { engine, operation });
    if (engine === 'gpt-image') {
        const runnable = GPT_IMAGE_MODELS.filter(id => { try {
            assertImageModelAvailable(id);
            return true;
        }
        catch {
            return false;
        } });
        if (model)
            assertImageModelAvailable(model);
        const ids = runnable.filter(id => !model || model === id);
        for (const adapter of catalog.adapters) {
            const { common, options } = adapter.parameters;
            common.properties.model = { type: 'string', enum: ids };
            delete options.properties.inputFidelity;
            if (api)
                options.properties.api = { type: 'string', enum: [api] };
            if (api === 'responses') {
                delete options.properties.markup;
                options.properties.n = { const: 1 };
            }
        }
        return { ...catalog, api, model, revision: imageCatalog().revision, gptContracts: GPT_IMAGE_CONTRACTS,
            gptFamilies: Object.fromEntries(ids.map(id => [id, gptImageFamily(id)])), entitlement: 'unverified',
            restrictions: ['Ordered references. Put a mask or markup target first.', 'Use verified paths, data URLs or registered files.',
                'Use image_plan and image_execute with a funded selection. Batch plans require image_batch.'] };
    }
    return engine === 'gemini-image' ? { ...catalog, gemini: GEMINI_IMAGE_SPECS, routing: geminiRouting } : catalog;
}
const geminiRouting = { first: 'google-flow', browser: 'Ego Lite', fallback: 'Gemini Interactions API',
    approval: 'Use image_execute with flowLimit to quote, then apiApproval after explicit consent.',
    sizes: 'The Gemini tiers below apply to the API. In Flow check native generation and download options separately.' };
export function imageCatalog() {
    return { version: 1, revision: '2026-12-22', geminiRouting, gemini: GEMINI_IMAGE_SPECS,
        adapters: Object.entries(IMAGE_ADAPTERS).map(([tool, entry]) => ({ tool, engine: entry.engine, operation: entry.operation, fields: fields(entry.schema) })),
        genai: { edits: ['img2img', 'inpaint'], sourceImages: 1, steps: [1, 12], promptExtend: 'Optional shared-LLM rewrite; failures use the original prompt. Keep false for precise reference instructions.', note: 'Use GPT Image 2 for readable text. No multi-image fusion.' },
        nativeH3Image: { engine: 'astra-genai-native', model: GENAI_H3_IMAGE_MODEL, profile: GENAI_H3_IMAGE_MODEL, protocol: 'common-generation',
            operations: ['text', 'edit'], referenceImages: 7, fixedSteps: 6, editSize: 'source or explicit size on common generation',
            availability: 'Check astra_genai_catalog kind common for the image scene in the gateway catalog.' },
        gptModels: GPT_IMAGE_MODELS, gptFamilies: Object.fromEntries(GPT_IMAGE_MODELS.map(id => [id, gptImageFamily(id)])), gptContracts: GPT_IMAGE_CONTRACTS,
        mlx: { families: ['flux-klein', 'krea', 'mage', 'mage-edit', 'qwen-2.1', 'h3-image'],
            h3Image: { model: 'ddalcu/MiniMax-H3-Image-MLX-Serve-4bit', operations: ['text', 'edit'], referenceImages: 10, fixedSteps: 6, editSize: 'source' },
            note: 'Installed pack and backend determine availability. Unknown packs support basic text only until capabilities are registered; use image_plan.' },
        ideogramLocal: { engine: 'ideogram-local', model: IDEOGRAM_MODEL, operations: ['text', 'edit'], referenceImages: IDEOGRAM_MAX_INPUTS,
            steps: { text: IDEOGRAM_TEXT_STEPS, localEdit: IDEOGRAM_EDIT_STEPS, compose: IDEOGRAM_COMPOSE_STEPS }, sizes: '256-2048 a side, multiples of 16',
            note: 'Open weights on this Mac through the mflux MLX port; configure ~/.config/social-flow/ideogram46.json. One source edits at 4 steps with snapback; extra references at 12 without. Non-commercial licence below US$1M revenue. Use GPT Image 2 for readable text.' },
        host: { execution: 'host_handoff', model: 'host-managed', note: 'External tools/allowance are not enforced by MCP. No API fallback.' },
        unimplemented: ['bfl-api', 'krea-api', 'qwen-model-studio', 'xai-images-api'],
    };
}
export function isManagedImageCall(tool, args) {
    return Object.hasOwn(IMAGE_ADAPTERS, tool) && (IMAGE_ADAPTERS[tool].engine === 'gemini-image' ||
        (!!args && typeof args === 'object' && 'imageContext' in args));
}
