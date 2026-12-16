import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { localSources } from './flow-inputs.js';
import { routingHash } from './routing-files.js';
const policy = () => createRequire(import.meta.url)('../../skills/storyboard/references/action-policy.js');
export const actionInspectSchema = z.object({
    episode: z.string().refine(isAbsolute), sceneNo: z.number().int().positive().optional(),
    planId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict();
export const actionVerifySchema = actionInspectSchema.extend({
    stage: z.enum(['intent', 'prompt', 'playback', 'release']),
    clip: z.string().min(1).optional(), cutFrame: z.number().int().positive().optional(),
    tracks: z.array(z.string().min(1)).optional()
}).strict();
export function inspectAction(raw, verify = false) {
    const input = actionInspectSchema.parse(verify ? actionInspectSchema.strip().parse(raw) : raw);
    const files = localSources(input.episode);
    const plan = input.planId ? files.optional(join(files.base, '.work/video-routing/plans', input.planId + '.json')) : undefined;
    if (input.planId) {
        const { id, ...body } = plan ?? {};
        if (id !== input.planId || routingHash(body) !== id || body.episode !== files.base ||
            input.sceneNo !== undefined && body.sceneNo !== input.sceneNo)
            throw new Error('action_plan_mismatch');
    }
    const scope = plan ?? { sceneNo: input.sceneNo };
    const result = policy().inspect(files.base, scope);
    if (!verify)
        return { ...result, dimensions: policy().dimensions };
    const request = actionVerifySchema.parse(raw);
    const ctx = policy().context(files.base, scope.sceneNo);
    const intent = policy().source(ctx);
    if (request.stage === 'prompt' || request.stage === 'playback') {
        if (!plan)
            throw new Error('action_plan_required');
        if (request.stage === 'prompt')
            policy().checkRequest(files.base, plan);
        else {
            if (!request.clip)
                throw new Error('action_clip_required');
            const file = files.locate(request.clip);
            policy().playback(files.base, { ...plan, planId: plan.id, sha256: policy().fileHash(file), cutFrame: request.cutFrame }, file);
        }
    }
    else if (request.stage === 'release') {
        if (!request.clip)
            throw new Error('action_clip_required');
        policy().release(files.locate(request.clip), request.tracks?.map(p => files.locate(p)), files.base);
    }
    return { required: ctx.required, stage: request.stage, source: intent ? policy().digest(intent) : undefined,
        status: intent ? 'verified' : 'not_applicable' };
}
export function requireActionRelease(file, tracks = []) {
    policy().release(file, tracks);
    return file;
}
