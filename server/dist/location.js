/** Location tools use the same installed contract as CLI planning and review. */
import { parseInput } from './tool-define.js';
import * as nodeModule from 'node:module';
import { join } from 'node:path';
import { sheetAssetSchema, stagingSchema } from './sheet-previz.js';
import { blenderSceneBuildSchema, buildScene } from './blender-bridge.js';
import { z } from 'zod';
import { REFERENCES_DIR } from './storyboard.js';
const loader = nodeModule.createRequire(import.meta.url);
const localizationMod = loader(join(REFERENCES_DIR, 'review-localization.js'));
const canonicalSubtitleLanguage = (raw) => localizationMod.canonicalLanguageTag(raw);
const actorPoseSchema = z.object({
    position: z.array(z.number().finite()).length(3),
    rotationZDeg: z.number().finite(),
    gazeTarget: z.string().min(1).optional(),
    holds: z.array(z.string().min(1)).optional(),
}).strict();
const blockingSchema = z.object({
    actors: z.array(z.object({
        id: z.string().min(1), height: z.number().min(0.1).max(10),
        color: z.string().regex(/^#[a-f0-9]{6}$/i),
        start: actorPoseSchema, end: actorPoseSchema.optional(), travel: z.boolean().optional(),
    }).strict()).max(32),
    axis: z.array(z.string().min(1)).length(2).optional(),
}).strict();
const locationFields = z.object({
    action: z.enum(['sites', 'select_study', 'review_site', 'upgrade_site', 'sheet_asset', 'sheet_assets', 'animatic', 'build', 'read', 'sheet', 'look', 'bind', 'render', 'previz', 'approve', 'references', 'camera', 'check', 'receipt', 'review', 'match']),
    basis: z.string().regex(/^[a-f0-9]{64}$/).optional(), reason: z.string().trim().min(1).optional(),
    sourceBlend: z.string().min(1).optional(), zoneId: z.string().min(1).optional(),
    route: z.array(z.string().min(1)).min(1).optional(),
    observations: z.record(z.string().min(1)).optional(), manifestSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    assetRoot: z.string().min(1).optional(), asset: sheetAssetSchema.optional(), autoVersion: z.boolean().optional(), staging: stagingSchema.optional(),
    sceneNo: z.number().int().positive().optional(), clips: z.enum(['none', 'moves', 'all']).optional(),
    lightPreview: z.boolean().optional(),
    skipHtml: z.boolean().optional(),
    subtitleLanguage: z.string()
        .refine(v => Boolean(canonicalSubtitleLanguage(v)), 'subtitleLanguage must be a valid BCP-47 language tag (e.g. ko, en, vi, ja, zh-Hans)')
        .transform(v => canonicalSubtitleLanguage(v))
        .optional(),
    renderer: z.enum(['blender', 'threejs']).optional(), locationId: z.string().min(1).optional(), view: z.enum(['front', 'back']).optional(),
    verdict: z.enum(['pass', 'warning', 'fail']).optional(),
    provider: z.enum(['host', 'api', 'blender']).optional(), callId: z.string().optional(), referencePaths: z.array(z.string()).optional(),
    spec: z.union([z.string(), z.record(z.unknown())]).optional(),
    root: z.string().optional(), manifest: z.string().optional(), output: z.string().optional(),
    stateId: z.string().optional(), endStateId: z.string().optional(), cameraId: z.string().optional(),
    board: z.string().optional(), shotId: z.string().optional(),
    mustShow: z.array(z.string()).optional(), continuityGroup: z.string().optional(),
    blocking: blockingSchema.optional(), continuityBreak: z.string().trim().min(1).optional(),
    seconds: z.number().finite().positive().optional(), fps: z.number().int().min(24).max(60).optional(),
    reviewer: z.string().optional(), notes: z.string().optional(), ready: z.boolean().optional(),
    patch: z.union([z.string(), z.record(z.unknown())]).optional(),
    cameras: z.record(z.object({
        position: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
        target: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
        lensMm: z.number().min(10).max(300), width: z.number().int().min(64).max(4096), height: z.number().int().min(64).max(4096),
    }).passthrough().nullable()).optional(),
}).strict();
const bindDefaults = locationFields.pick({ manifest: true, stateId: true, endStateId: true, cameraId: true, zoneId: true,
    route: true, mustShow: true, continuityGroup: true, continuityBreak: true, blocking: true, assetRoot: true, staging: true });
const binding = bindDefaults.extend({ shotId: z.string().regex(/^s\d{4,}$/) });
export const locationSchema = locationFields.extend({
    bindings: z.array(binding).min(1).max(100).optional(),
    expectedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).superRefine((val, ctx) => {
    if (val.bindings || val.expectedSha256 !== undefined) {
        const { action, board, bindings, expectedSha256, ...shared } = val;
        if (action !== 'bind' || !board || !bindings || !expectedSha256 || !bindDefaults.safeParse(shared).success)
            ctx.addIssue({ code: 'custom', message: 'Use board, expectedSha256 and bindings for a batch bind with only shared binding defaults' });
        if (bindings && new Set(bindings.map(b => b.shotId)).size !== bindings.length)
            ctx.addIssue({ code: 'custom', path: ['bindings'], message: 'Bind each shot once' });
    }
    if (val.autoVersion !== undefined && val.action !== 'sheet_asset') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['autoVersion'], message: 'autoVersion is only supported for action sheet_asset' });
    }
    if (val.skipHtml !== undefined && val.action !== 'animatic') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['skipHtml'], message: 'skipHtml is only supported for action animatic' });
    }
    if (val.lightPreview !== undefined && val.action !== 'animatic' && val.action !== 'render') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['lightPreview'], message: 'lightPreview is only supported for action animatic or render' });
    }
    if (val.subtitleLanguage !== undefined && (val.action !== 'animatic' || val.clips === 'none')) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['subtitleLanguage'], message: 'subtitleLanguage is only supported for action animatic with movie clips (clips:"all" or "moves")' });
    }
});
async function buildSheetProxy(file, spec) {
    const proxy = spec.kind === 'character' ? { kind: 'person', height: spec.height } : { kind: 'box', size: spec.size };
    const result = await buildScene(blenderSceneBuildSchema.parse({ blendPath: file, proxies: [{ name: 'subject', color: spec.color, ...proxy }] }));
    if (!result.success)
        throw new Error(result.error);
}
export async function manageLocation(args) {
    const input = parseInput(locationSchema, args);
    const contract = loader(join(REFERENCES_DIR, 'location-assets.js'));
    return contract.run(input, buildSheetProxy);
}
