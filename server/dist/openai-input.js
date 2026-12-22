import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { atomicJson, canonicalPath, routingHash, withinDirectory } from './routing-files.js';
import { readImageState } from './image-state.js';
import { identity, sourceList, maskOf, encodeOpenAI } from './openai-transport.js';
import { bytesOf, raster } from './openai-media.js';
import { requireReadyProject } from './project.js';
export const policySchema = z.object({
    project: z.string().min(1), zdr: z.boolean().optional(), storage: z.boolean().optional(), files: z.boolean().optional(),
    batch: z.boolean().optional(), background: z.boolean().optional(), responses: z.array(z.string()).optional(),
    svg: z.boolean().optional(), svgAuthors: z.record(z.array(z.string())).optional(), gif: z.boolean().optional(),
    maxOutputs: z.number().int().min(1).max(10).optional(), maxBatchItems: z.number().int().min(1).max(16).optional(),
    reservePerOutputUsd: z.number().finite().positive().optional(), secondaryReserveUsd: z.number().finite().positive().optional(),
    maxOutputTokens: z.number().int().positive().optional(),
}).strict();
export const scope = () => routingHash(identity());
export function privateFile(dir, name) {
    if (!/^[\w.-]+$/.test(name) || name.startsWith('.'))
        throw new Error('image_private_name');
    const file = path.join(dir, '.work/image-routing/private', name);
    if (canonicalPath(file) !== file)
        throw new Error('image_private_path');
    fs.mkdirSync(path.dirname(file), { mode: 0o700, recursive: true });
    return file;
}
export function savePrivate(dir, name, value) {
    atomicJson(privateFile(dir, name), value);
    return routingHash(value);
}
export function readPrivate(dir, name, digest) {
    const value = JSON.parse(fs.readFileSync(privateFile(dir, name), 'utf8'));
    if (digest && routingHash(value) !== digest)
        throw new Error('image_private_digest');
    return value;
}
export function checkPolicy(policy, a) {
    const { project, organization } = identity();
    if (policy && project !== policy.project)
        throw new Error('openai_project_mismatch');
    if (!a) {
        if (!policy?.files || policy.zdr)
            throw new Error('openai_files_permission');
        return;
    }
    if (a.n > (policy?.maxOutputs ?? 1))
        throw new Error('openai_output_count_permission');
    if (a.responses && (!policy?.responses?.includes(a.responses.model) || a.responses.maxOutputTokens > (policy.maxOutputTokens ?? 0)))
        throw new Error('openai_responses_permission');
    if (a.mode === 'batch' && (!policy?.batch || policy.zdr))
        throw new Error('openai_batch_permission');
    if (a.mode === 'background' && (!policy?.background || !a.responses?.store))
        throw new Error('openai_background_permission');
    const kind = a.continuation?.kind;
    if (kind && (!organization || !policy))
        throw new Error('openai_continuation_scope_required');
    if ((a.responses?.store || ['save', 'stored', 'response', 'item'].includes(kind ?? '')) && (!policy?.storage || policy.zdr))
        throw new Error('openai_storage_permission');
    if (a.outputFormat === 'gif') {
        if (!policy?.gif)
            throw new Error('openai_gif_permission');
        const [w, h] = a.size.split('x').map(Number);
        if (w * h * (a.frameCount ?? 9) > 67108864)
            throw new Error('image_gif_pixel_limit');
    }
    if (a.outputFormat === 'svg') {
        const author = a.svg?.model, efforts = author && Object.hasOwn(policy?.svgAuthors ?? {}, author) ? policy?.svgAuthors?.[author] : undefined;
        if (!policy?.svg || (a.svg && (!efforts || (a.svg.reasoning && !efforts.includes(a.svg.reasoning.effort)))))
            throw new Error('openai_svg_permission');
    }
}
function ancestry(directory, assetId, a) {
    const turn = a.continuation;
    if (!turn || !('requestId' in turn))
        return {};
    const jobs = readImageState(directory)?.jobs, job = jobs && Object.hasOwn(jobs, turn.requestId) ? jobs[turn.requestId] : undefined;
    const remote = job?.openai, output = remote?.outputs?.[turn.index];
    if (!job || job.status !== 'completed' || job.assetId !== assetId || !output || remote?.scope !== scope() || remote.deleted)
        throw new Error('image_parent_unavailable');
    const original = readPrivate(directory, job.planId + '.input.json');
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, '.work/image-routing/plans', job.planId + '.json'), 'utf8'));
    const { id, ...body } = manifest;
    if (id !== job.planId || routingHash({ ...body, ...original }) !== id)
        throw new Error('image_parent_plan_invalid');
    if (original.args.model !== a.model || original.args.api !== a.api || original.args.responses?.model !== a.responses?.model)
        throw new Error('image_parent_model');
    if (canonicalPath(output.path) !== output.path || !withinDirectory(directory, output.path))
        throw new Error('image_parent_path');
    const bytes = fs.readFileSync(output.path);
    if (createHash('sha256').update(bytes).digest('hex') !== output.sha256)
        throw new Error('image_parent_changed');
    const info = raster(bytes);
    const prior = original.args.continuation?.kind;
    if (turn.kind === 'stored' && job.providerId && (prior === 'save' || prior === 'stored') && remote.firstSavedAt) {
        if (Date.now() >= remote.firstSavedAt + 30 * 86400000)
            throw new Error('image_parent_expired');
        return { previous: job.providerId, firstSavedAt: remote.firstSavedAt };
    }
    if (turn.kind === 'state' && remote.privateDigest && (prior === 'capture' || prior === 'state')) {
        const saved = readPrivate(directory, job.planId + '.turn.json', remote.privateDigest);
        if (saved.state)
            return { state: saved.state, source: { kind: 'dataUrl', value: 'data:' + info.mimeType + ';base64,' + bytes.toString('base64') } };
    }
    if (original.args.responses?.store) {
        if (turn.kind === 'response' && remote.responseId)
            return { response: remote.responseId };
        if (turn.kind === 'item' && remote.itemId)
            return { item: remote.itemId };
    }
    throw new Error('image_parent_protocol');
}
export function localRaster(dir, workspace, value) {
    const file = fs.realpathSync(path.resolve(dir, value));
    if (!withinDirectory(workspace, file) || !fs.statSync(file).isFile() || fs.statSync(file).size >= 50 * 1024 * 1024)
        throw new Error('image_input_outside_workspace_or_too_large');
    return { file, bytes: fs.readFileSync(file) };
}
export function registeredFile(dir, id) {
    if (!/^file-[A-Za-z0-9_-]{1,128}$/.test(id))
        throw new Error('image_file_id');
    const record = readPrivate(dir, id + '.json');
    if (record.id !== id || record.scope !== scope() || record.deleted || record.expires <= Date.now())
        throw new Error('image_file_unavailable');
    return record;
}
function resolveInputs(dir, a, inputs, policy) {
    const descriptors = [];
    let first, total = 0;
    const resolve = (l, role) => {
        let info, result = l;
        const overlay = role === 'mask' || role === 'markup' ? role : undefined;
        if (l.kind === 'fileId') {
            checkPolicy(policy);
            const record = registeredFile(dir, l.value);
            info = record.info;
            if (overlay) {
                const value = readPrivate(dir, l.value + '.bytes.json');
                if (raster(bytesOf(value), 'image/png', overlay).sha256 !== info.sha256)
                    throw new Error('image_file_changed');
            }
        }
        else {
            let bytes, mime, file;
            if (l.kind === 'path') {
                ({ bytes, file } = localRaster(dir, fs.realpathSync(requireReadyProject(dir).workspace), l.value));
            }
            else {
                const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(l.value);
                if (!match)
                    throw new Error('image_data_url');
                mime = match[1];
                bytes = bytesOf(match[2]);
            }
            if ((total += bytes.length) > 128 * 1024 * 1024)
                throw new Error('image_input_total_limit');
            info = raster(bytes, mime, overlay);
            if (file)
                inputs[file] = info.sha256;
            result = { kind: 'dataUrl', value: 'data:' + info.mimeType + ';base64,' + bytes.toString('base64') };
        }
        if (overlay) {
            if (!first || info?.mimeType !== 'image/png' || info.width !== first.width || info.height !== first.height ||
                (role === 'mask' && info.bytes >= 4 * 1024 * 1024) || (role === 'markup' && info.width * info.height > 16777216))
                throw new Error('image_overlay_invalid');
        }
        else if (!descriptors.length)
            first = info;
        descriptors.push({ role, kind: l.kind, info, digest: routingHash(l.value) });
        return result;
    };
    const sources = sourceList(a).map(s => ({ ...resolve(s, s.role), role: s.role }));
    const mask = maskOf(a);
    const normalized = { ...a, sources, sourceImagesBase64: undefined, maskBase64: undefined,
        mask: mask ? resolve(mask, 'mask') : undefined, markup: a.markup ? resolve(a.markup, 'markup') : undefined,
        encoding: a.encoding ?? (a.sourceImagesBase64 && !a.continuation && a.mode === 'sync' && a.api === 'images' ? 'multipart' : 'json') };
    return { normalized, descriptors };
}
export function prepareOpenAI(dir, assetId, a, edit, inputs, policy) {
    checkPolicy(policy, a);
    const parent = ancestry(dir, assetId, a);
    const { normalized, descriptors } = resolveInputs(dir, a, inputs, policy);
    const wire = encodeOpenAI(normalized, edit, parent);
    const identifier = routingHash({ workspace: dir, project: scope() });
    if (wire.body instanceof FormData)
        wire.body.set('safety_identifier', identifier);
    else
        wire.body.safety_identifier = identifier;
    const file = a.savePath, ext = path.extname(file);
    const paths = Array.from({ length: a.n }, (_, i) => a.n === 1 ? file : file.slice(0, -ext.length) + '-' + String(i + 1).padStart(2, '0') + ext);
    if (paths.some(p => canonicalPath(p) !== p || !withinDirectory(dir, p) || Object.hasOwn(inputs, p)))
        throw new Error('image_output_unsafe');
    const summary = { background: a.background, moderation: a.moderation, outputCompression: a.outputCompression, partialImages: a.partialImages,
        frameCount: a.frameCount, frameDurationMs: a.frameDurationMs, maxOutputTokens: a.responses?.maxOutputTokens,
        revision: '018.1', scope: scope(), api: a.api, mode: a.mode, route: wire.route, encoding: wire.body instanceof FormData ? 'multipart' : 'json',
        paths, descriptors, parentDigest: routingHash(parent), promptDigest: routingHash(a.prompt), model: a.model, quality: a.quality,
        size: a.size, format: a.outputFormat, complexity: a.complexity, continuation: a.continuation?.kind, store: a.responses?.store,
        mainline: a.responses?.model, author: a.svg?.model, stream: a.stream, action: a.responses?.action, n: a.n };
    return { summary, wire, parent };
}
// flock follows the shared open file description. Keep the descriptor in Node until
// the operation finishes. A crash releases it even when the OS reuses the PID.
// Never unlink the inode or evict a slow owner by time.
export async function exclusiveOpenAI(directory, key, run) {
    const file = privateFile(directory, key + '.lease');
    const fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_NOFOLLOW, 0o600);
    try {
        try {
            execFileSync('python3', ['-I', '-c', [
                    'import fcntl, sys',
                    'try: fcntl.flock(3, fcntl.LOCK_EX | fcntl.LOCK_NB)',
                    'except BlockingIOError: sys.exit(75)',
                ].join('\n')], { stdio: ['ignore', 'ignore', 'pipe', fd], timeout: 5000 });
        }
        catch (e) {
            throw new Error(e.status === 75 ? 'image_resource_busy' : 'image_resource_lock_unavailable');
        }
        return await run();
    }
    finally {
        fs.closeSync(fd);
    }
}
