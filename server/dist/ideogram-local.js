/**
 * Ideogram 4.6 Dev on this Mac: the open weights in MLX, run by the mflux port
 * (felix-ab/mflux@ideogram-4.6, not in an mflux release yet) in a one-shot Python
 * worker, the way local-voxcpm2 runs its model. No key, network or per-image bill.
 *
 * Configure the interpreter of the venv that has that mflux and the converted weights
 * directory in ~/.config/social-flow/ideogram46.json ({"python": ..., "model": ...}),
 * or IDEOGRAM46_PYTHON and IDEOGRAM46_MODEL_PATH. Both paths are absolute.
 *
 * Steps, from a sweep on an M4 Max at 1024x1024 (2026-12-16, three seeds for text):
 * Ideogram's only preset is 12. Text kept its words, face and fabric detail at 10;
 * 8 lost rain beads and a zipper on one seed of three, 6 moved the layout, 4 doubled
 * a word. A one-source local edit with snapback kept the rest of the picture at 4 as
 * well as at 12. Edits with more pictures (a staged frame plus character panels) and
 * whole-picture changes were not measured below 12, so they keep 12 without snapback.
 * The weights are under the Ideogram 4.6 Non-Commercial Model Agreement.
 */
import { execFile } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { readImageMetadata } from './image-media.js';
import { bareFilenameSchema, resolveOutputFile } from './media-utils.js';
export const IDEOGRAM_MODEL = 'ideogram-4.6-dev';
export const IDEOGRAM_TEXT_STEPS = 10;
export const IDEOGRAM_EDIT_STEPS = 4;
export const IDEOGRAM_COMPOSE_STEPS = 12;
// ponytail: the model's real limit is 20,480 reference tokens (about twenty 1024x1024 pictures); ten is our cap until a larger set is tried.
export const IDEOGRAM_MAX_INPUTS = 10;
// ponytail: the model renders up to 4096 a side; 2048 bounds a render to minutes on this hardware.
const side = z.number().int().min(256).max(2048).refine(v => v % 16 === 0, 'width/height must be a multiple of 16 (9:16 is 1088x1920)');
const steps = z.number().int().min(1).max(50);
const common = {
    prompt: z.string().min(1).max(32_000),
    seed: z.number().int().min(0).max(2 ** 31 - 1).optional(),
    model: z.literal(IDEOGRAM_MODEL).optional(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('image').optional(),
};
export const ideogramGenerateSchema = z.object({
    ...common, width: side.default(1024), height: side.default(1024), steps: steps.default(IDEOGRAM_TEXT_STEPS),
});
export const ideogramEditSchema = z.object({
    ...common, imagePath: z.string().min(1), refImagePaths: z.array(z.string().min(1)).max(IDEOGRAM_MAX_INPUTS - 1).optional(),
    width: side.optional(), height: side.optional(), steps: steps.optional(), snapback: z.boolean().optional(),
}).refine(args => (args.width === undefined) === (args.height === undefined), 'Pass width and height together, or neither to keep the first picture\'s size')
    .transform(args => {
    const local = !args.refImagePaths?.length;
    return { ...args, steps: args.steps ?? (local ? IDEOGRAM_EDIT_STEPS : IDEOGRAM_COMPOSE_STEPS), snapback: args.snapback ?? local };
});
const CONFIG = join(homedir(), '.config/social-flow/ideogram46.json');
function runtime() {
    const saved = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {};
    const python = process.env.IDEOGRAM46_PYTHON || saved.python;
    const model = process.env.IDEOGRAM46_MODEL_PATH || saved.model;
    if (![python, model].every(p => typeof p === 'string' && isAbsolute(p)))
        throw new Error(`Configure Ideogram 4.6 Dev: write {"python":"<venv>/bin/python","model":"<weights dir>"} to ${CONFIG}. ` +
            'Set up: uv venv --python 3.13; pip install "git+https://github.com/felix-ab/mflux@9bd12ded5edc438676453c09a48f152ed20a82b1"; ' +
            'hf download VisualInference/Ideogram-4.6-dev-MLX-8bit --local-dir <weights dir> (24 GB, peak memory about 35 GB).');
    accessSync(python, constants.X_OK);
    const index = join(model, 'model_index.json');
    if (!existsSync(index) || JSON.parse(readFileSync(index, 'utf8'))._class_name !== 'Ideogram46Pipeline')
        throw new Error(`${model} does not hold Ideogram 4.6 Dev weights (model_index.json names no Ideogram46Pipeline)`);
    return { python: String(python), model: String(model) };
}
export function ideogramConfigured() {
    try {
        runtime();
        return true;
    }
    catch {
        return false;
    }
}
/** Load allowance plus measured seconds per step and megapixel under heavy load; each picture sent lengthens a step. */
export function ideogramTimeoutMs(megapixels, steps, pictures) {
    // ponytail: linear in pictures; attention grows faster, so a large reference set may need more.
    return Math.min(60 * 60_000, 180_000 + Math.ceil(steps * megapixels * 45_000 * (1 + 0.7 * pictures)));
}
export async function generateIdeogramImage(request) {
    const pictures = 'imagePath' in request ? [request.imagePath, ...request.refImagePaths ?? []] : [];
    const outFile = resolveOutputFile(request.outputPath || process.cwd(), request.filename || `ideogram_${Date.now()}.png`, 'image');
    if (existsSync(outFile))
        return { success: false, error: `Output already exists; choose a new filename: ${outFile}` };
    const seed = request.seed ?? randomInt(2 ** 31);
    const size = request.width && request.height ? { width: request.width, height: request.height } : readImageMetadata(pictures[0]);
    const started = Date.now();
    try {
        const { python, model } = runtime();
        const worker = fileURLToPath(new URL('../../skills/_shared/ideogram46-worker.py', import.meta.url));
        const payload = { prompt: request.prompt, seed, steps: request.steps, width: request.width, height: request.height,
            references: pictures, snapback: 'snapback' in request ? request.snapback : false, output: outFile };
        const reply = await new Promise((resolve, reject) => {
            const child = execFile(python, [worker, model], {
                env: { ...process.env, HF_HUB_OFFLINE: '1' }, maxBuffer: 16 * 1024 * 1024,
                timeout: ideogramTimeoutMs(size.width * size.height / 1e6, request.steps, pictures.length),
            }, (error, stdout, stderr) => {
                const line = stdout.trim().split('\n').pop() || '';
                let parsed;
                try {
                    parsed = JSON.parse(line);
                }
                catch { /* the worker died before replying */ }
                if (parsed?.error)
                    return reject(new Error(String(parsed.error)));
                if (error || !parsed) {
                    const tail = stderr.split('\n').filter(l => l.trim() && !l.includes('it/s') && !l.includes('%|')).slice(-5).join('\n');
                    return reject(new Error(`${error?.message ?? 'The worker returned no reply'}${tail ? '\n' + tail : ''}`));
                }
                resolve(parsed);
            });
            child.stdin.on('error', reject);
            child.stdin.end(JSON.stringify(payload) + '\n');
        });
        if (!existsSync(outFile))
            throw new Error(`The worker exited without writing ${outFile}`);
        return { success: true, imagePath: outFile, seed, steps: request.steps, width: Number(reply.width), height: Number(reply.height),
            pictures: pictures.length, snapback: payload.snapback, elapsedSeconds: Math.round((Date.now() - started) / 100) / 10 };
    }
    catch (error) {
        return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
}
