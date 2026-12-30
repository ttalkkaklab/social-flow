import * as fs from 'node:fs';
import { z } from 'zod';
import { requireReadyProject } from './project.js';
import { imageContext, authorizationSchema } from './image-routing.js';
import { GPT_IMAGE_MODELS, assertImageModelAvailable } from './image-models.js';
import { boundedText, openaiHttp, OpenAIError, safeId } from './openai-transport.js';
import { raster } from './openai-media.js';
import { scope, checkPolicy, localRaster, registeredFile, savePrivate, privateFile } from './openai-input.js';
export const accessQuery = z.object({ model: z.enum(GPT_IMAGE_MODELS).optional() }).strict();
export async function imageAccess(raw) {
    const { model } = accessQuery.parse(raw);
    if (model)
        assertImageModelAvailable(model);
    try {
        const response = await openaiHttp('/models' + (model ? '/' + model : ''));
        const json = JSON.parse(await boundedText(response, 4 * 1024 * 1024));
        const models = (model ? [json] : json.data).map((item) => item.id);
        return { scope: scope(), visible: GPT_IMAGE_MODELS.filter(x => models.includes(x)), capabilities: 'unverified' };
    }
    catch (e) {
        if (e instanceof OpenAIError)
            return { status: e.status, error: e.message, requestId: e.id };
        throw new Error('openai_access_unavailable: check API configuration');
    }
}
export const fileQuery = z.object({ directory: z.string().min(1), assetId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/),
    action: z.enum(['register', 'upload', 'read', 'delete']), path: z.string().min(1).optional(),
    fileId: z.string().regex(/^file-[\w-]{1,128}$/).optional(), confirm: z.literal(true).optional() }).strict();
export async function upload(bytes, purpose, mime, filename) {
    const body = new FormData();
    body.set('purpose', purpose);
    body.set('expires_after[anchor]', 'created_at');
    body.set('expires_after[seconds]', '172800');
    body.set('file', new Blob([new Uint8Array(bytes)], { type: mime }), purpose === 'batch' ? filename : 'reference.' + mime.split('/')[1]);
    const value = JSON.parse(await boundedText(await openaiHttp('/files', body), 65536));
    if (!safeId(value.id) || !value.id.startsWith('file-') || value.purpose !== purpose)
        throw new Error('image_upload_unconfirmed');
    return value;
}
export async function imageFiles(raw) {
    const input = fileQuery.parse(raw), dir = fs.realpathSync(input.directory);
    const context = imageContext(dir, input.assetId);
    if (context.selection.engine !== 'gpt-image')
        throw new Error('image_selection_mismatch');
    checkPolicy(authorizationSchema.parse(context.authorization).openai);
    const id = input.fileId;
    if (input.action === 'delete' || input.action === 'read') {
        if (!id || input.path)
            throw new Error('image_file_id_required');
        const record = registeredFile(dir, id);
        if (input.action === 'read')
            return record;
        if (!record.owned || !input.confirm)
            throw new Error('image_file_delete_denied');
        const reply = JSON.parse(await boundedText(await openaiHttp('/files/' + id, undefined, 'DELETE'), 65536));
        if (reply.id !== id || reply.deleted !== true)
            throw new Error('image_delete_unconfirmed');
        savePrivate(dir, id + '.json', { ...record, deleted: true });
        fs.rmSync(privateFile(dir, id + '.bytes.json'), { force: true });
        return { id, deleted: true };
    }
    const owned = input.action === 'upload';
    if (!input.path || !!id === owned || !input.confirm)
        throw new Error('image_file_operation_requires_confirmation_and_source');
    const { bytes } = localRaster(dir, fs.realpathSync(requireReadyProject(dir).workspace), input.path);
    const info = raster(bytes);
    const remote = owned ? await upload(bytes, 'vision', info.mimeType) : JSON.parse(await boundedText(await openaiHttp('/files/' + id), 65536));
    if (!owned) {
        if (remote.id !== id || remote.purpose !== 'vision' || remote.bytes !== info.bytes)
            throw new Error('image_file_mismatch');
        const data = await openaiHttp('/files/' + id + '/content');
        if (!data.body)
            throw new Error('image_file_empty');
        const reader = data.body.getReader();
        let offset = 0;
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done)
                    break;
                if (!bytes.subarray(offset, offset + value.length).equals(value))
                    throw new Error('image_file_mismatch');
                offset += value.length;
            }
        }
        finally {
            await reader.cancel().catch(() => { });
        }
        if (offset !== info.bytes)
            throw new Error('image_file_mismatch');
    }
    const record = { id: remote.id, scope: scope(), owned, info, expires: Math.min(Date.now() + 172800000, (remote.expires_at ?? Infinity) * 1000) };
    if (fs.existsSync(privateFile(dir, record.id + '.json')))
        throw new Error('image_file_already_registered');
    savePrivate(dir, record.id + '.bytes.json', bytes.toString('base64'));
    savePrivate(dir, record.id + '.json', record);
    return record;
}
