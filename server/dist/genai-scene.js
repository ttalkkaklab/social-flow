/** A storyboard scene as one request of the GenAI gateway's common scene mode
 * (`POST /v1/generations` with `kind:"video"`, `mode:"scene"`).
 *
 * The planner composes a scene's one prompt with numbered references, the way LTX MSR reads them. This module
 * holds the scene adapter's arguments, turns a composed request into them and builds the common body: the cast
 * and references the numbers point at, the shots in order, and the prompt with every number written as a
 * placeholder. The gateway numbers the placeholders itself and adds no sentence. `resolveScenePrompt` predicts
 * its numbering, and `/v1/generations/validate` confirms it before approval and again before submission
 * (user directive 2026-11-25). */
import { z } from 'zod';
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import sceneLimits from '../../skills/_shared/genai-scene-limits.json' with { type: 'json' };
import path from 'node:path';
import { bareFilenameSchema } from './media-utils.js';
import { scenePromptTemplate } from './scene-prompt.js';
/** Models the gateway runs in scene mode that this plugin plans for. */
export const GENAI_SCENE_MODELS = ['ltx-2.5-22b-distilled', 'minimax-h3'];
/** LTX renders 8k+1 frames in 25..361. A scene renders the next count up and the extra frames belong to its last shot. */
export const GENAI_SCENE_FRAMES = { min: 25, max: 361, step: 8 };
export const H3_FRAMES = sceneLimits.h3Frames;
/** MiniMax H3 long-take extension (`extend_544`): 22-frame overlap trimmed at 544p, 102..323 net-new frames on 17k grid. */
export const H3_EXTEND_OVERLAP_FRAMES = 22;
export const H3_EXTEND_FRAMES = {
    min: H3_FRAMES.min - H3_EXTEND_OVERLAP_FRAMES,
    max: H3_FRAMES.max - H3_EXTEND_OVERLAP_FRAMES,
    step: H3_FRAMES.step,
    offset: 0,
    fps: H3_FRAMES.fps,
};
export const H3_GENERATION_ID_RE = /^[0-9a-f]{32}$/;
export function genaiExtendFrames(frames, holdToMinDuration = false) {
    const rounded = H3_EXTEND_FRAMES.step * Math.ceil(Math.max(1, frames) / H3_EXTEND_FRAMES.step);
    return holdToMinDuration ? Math.max(H3_EXTEND_FRAMES.min, rounded) : rounded;
}
export function genaiSceneFrames(frames, model, holdToMinDuration = false) {
    if (model === 'minimax-h3') {
        const rounded = H3_FRAMES.step * Math.ceil(Math.max(0, frames - H3_FRAMES.offset) / H3_FRAMES.step) + H3_FRAMES.offset;
        return holdToMinDuration ? Math.max(H3_FRAMES.min, rounded) : rounded;
    }
    return Math.max(GENAI_SCENE_FRAMES.min, GENAI_SCENE_FRAMES.step * Math.ceil((frames - 1) / GENAI_SCENE_FRAMES.step) + 1);
}
/** LTX MSR slots: four subjects, one background, and a voice on subjects 1 and 2. */
const LIMITS = { subjects: 4, backgrounds: 1, voices: 2 };
export { LIMITS as LTX_SCENE_LIMITS };
/** Pictures one H3 scene request takes: cast panels, references and every shot picture together. */
export const H3_SCENE_PICTURES = 9;
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use 1-64 characters of A-Z, a-z, 0-9, _ and -');
const role = id.refine(value => !['voice', 'image'].includes(value), 'voice and image name other inputs');
const file = z.string().min(1);
export const h3InferenceSteps = z.number().int().min(6).max(50).describe('H3 scene drafts use six steps. Source video edits take 8..50 steps and default to 16.');
export const h3ReferenceImageShortEdge = z.number().int().min(256).max(2048).describe('Reference image short edge for an H3 source video edit. A scene draft determines its own reference size.');
const resolution = z.string().regex(/^[1-9]\d*x[1-9]\d*$/);
export const genaiSceneSchema = z.object({
    model: z.enum(GENAI_SCENE_MODELS),
    prompt: z.string().min(1).max(16000).describe('The whole scene in one prompt. Name inputs with placeholders: {cast.role}, ' +
        '{cast.image} for a cast member with one picture, {cast.voice} and {reference.image}; write {{ and }} for literal braces. The gateway numbers them.'),
    cast: z.array(z.object({
        id, images: z.array(z.object({ role, imagePath: file }).strict()).min(1).max(sceneLimits.maxCharacterImages),
        voicePath: file.optional().describe('Pinned voice sample; it rides on the member\'s first picture.'),
    }).strict()).max(sceneLimits.maxReferencedCharacters, 'scene_cast_exceeded: the model supports at most two speaking people in the scene').default([]),
    references: z.array(z.object({ id, role: z.enum(['background', 'object']), imagePath: file }).strict()).max(9).default([]),
    sourceVideoPath: file.optional(),
    extendReceiptPath: file.optional().describe('Local .astra-genai.json receipt of a completed MiniMax H3 544p draft or extend take to continue without a cut (mode:"extend", extend_544).'),
    extendGenerationId: z.string().regex(H3_GENERATION_ID_RE, 'Use a 32-character lowercase hex H3 generation ID').optional().describe('Standalone MiniMax H3 544p parent generation ID for mode:"extend" when no local receipt exists; episodes require extendReceiptPath.'),
    motionReferencePaths: z.array(file).min(1).max(2).optional(),
    shots: z.array(z.object({
        id, frames: z.number().int().positive(),
        imagePath: file.optional().describe('The picture the shot opens on. The first is the opening frame; a later one guides the model.'),
        strength: z.number().min(0).max(1).optional(),
    }).strict()).min(1).max(8),
    resolution, fps: z.union([z.literal(24), z.literal(25), z.literal(48), z.literal(50)]).default(24),
    seed: z.number().int().min(0).max(2147483647).optional(),
    referenceImageShortEdge: h3ReferenceImageShortEdge.optional(),
    numInferenceSteps: h3InferenceSteps.optional(),
    holdToMinDuration: z.boolean().optional().describe('Render an extra final hold when the H3 scene is shorter than the model minimum. The delivered clip has the original storyboard frame count.'),
    generateAudio: z.boolean().default(true).describe('false removes the generated soundtrack from the delivered clip.'),
    reserveUsd: z.number().finite().nonnegative(),
    outputPath: z.string().optional(),
    filename: bareFilenameSchema('video').refine(name => name.endsWith('.mp4'), 'Use an .mp4 filename').optional(),
}).strict().superRefine((args, ctx) => {
    const issue = (message) => ctx.addIssue({ code: 'custom', message });
    if ((args.referenceImageShortEdge !== undefined || args.numInferenceSteps !== undefined || args.holdToMinDuration) && args.model !== 'minimax-h3')
        issue('H3 reference image and sampling settings require MiniMax H3');
    const ids = [...args.cast.map(m => m.id), ...args.references.map(r => r.id), ...args.shots.map(s => s.id)];
    if (new Set(ids).size !== ids.length)
        issue('Cast, reference and shot IDs share one namespace and must be distinct');
    for (const member of args.cast)
        if (new Set(member.images.map(i => i.role)).size !== member.images.length)
            issue(member.id + ': picture roles must be distinct');
    const characterImages = args.cast.reduce((n, m) => n + m.images.length, 0);
    if (characterImages > sceneLimits.maxCharacterImages)
        issue('scene_character_image_limit: select at most two character pictures across the scene; use one per person for a pair');
    const subjects = characterImages + args.references.filter(r => r.role === 'object').length;
    const [width, height] = args.resolution.split('x').map(Number);
    const extending = Boolean(args.extendReceiptPath || args.extendGenerationId);
    if (args.extendReceiptPath && args.extendGenerationId)
        issue('Supply at most one extendReceiptPath or extendGenerationId.');
    if (extending && args.model !== 'minimax-h3')
        issue('H3 video extension requires minimax-h3.');
    if (extending && (args.sourceVideoPath || args.motionReferencePaths))
        issue('H3 video extension cannot be combined with sourceVideoPath or motionReferencePaths.');
    if (extending && (args.numInferenceSteps !== undefined || args.referenceImageShortEdge !== undefined))
        issue('H3 extend_544 uses fixed 6 steps and inherits its reference sizing; omit numInferenceSteps and referenceImageShortEdge.');
    if (args.motionReferencePaths && !args.sourceVideoPath)
        issue('Motion clips on gateway H3 require an explicit source video edit.');
    if (args.sourceVideoPath && args.model !== 'minimax-h3')
        issue('The selected GenAI scene model does not support source video edits.');
    if (args.model === 'minimax-h3') {
        const pictures = characterImages + args.references.length + args.shots.filter(shot => shot.imagePath).length;
        if (pictures < 1 || pictures > H3_SCENE_PICTURES)
            issue(`H3 scene mode takes 1..${H3_SCENE_PICTURES} pictures including the opening picture of each shot. Keep the scene intact and reduce optional references.`);
        if (extending) {
            if (args.shots.length !== 1)
                issue('H3 extend mode takes exactly one continuous shot.');
            if (args.shots.some(shot => shot.imagePath !== undefined || shot.strength !== undefined))
                issue('H3 extend mode Phase 1 takes no shot image or strength; pass cast and reference pictures instead.');
            if (!args.prompt.trim())
                issue('H3 extend prompt must contain non-whitespace text.');
            if (args.cast.filter(member => member.voicePath).length > 2)
                issue('H3 extend mode takes at most two voices.');
            if (args.fps !== 24 || width === height)
                issue('H3 extend uses 24 fps and a landscape or portrait canvas.');
            const delivered = genaiExtendFrames(sceneFrames(args), args.holdToMinDuration);
            if (delivered < H3_EXTEND_FRAMES.min || delivered > H3_EXTEND_FRAMES.max)
                issue(`H3 extend renders ${H3_EXTEND_FRAMES.min}..${H3_EXTEND_FRAMES.max} delivered frames on its 17k grid (4.25..13.46 s). Shorten the shot or split at a completed action.`);
            return;
        }
        if (args.sourceVideoPath) {
            const clips = [args.sourceVideoPath, ...args.motionReferencePaths ?? []];
            if (new Set(clips).size !== clips.length)
                issue('Use distinct source and motion clips.');
            if (clips.length + pictures + args.cast.filter(member => member.voicePath).length > 12)
                issue('H3 edits take at most 12 inputs including the source clip.');
            if (args.numInferenceSteps !== undefined && args.numInferenceSteps < 8)
                issue('H3 edits take 8..50 inference steps.');
            if ([width, height].some(side => side < 256 || side > 2048 || side % 32) || width * height > 1032192)
                issue('H3 edits need sides in 256..2048 on a 32-pixel grid and at most 1032192 pixels.');
        }
        if (args.cast.filter(member => member.voicePath).length > 2)
            issue('H3 scene mode takes two voices. This scene exceeds the model voice limit.');
        if (args.fps !== 24 || width === height)
            issue('H3 drafts use 24 fps and a landscape or portrait canvas.');
        const frames = genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration);
        if (frames < H3_FRAMES.min || frames > H3_FRAMES.max)
            issue('H3 renders 124..345 frames on its 17k+5 grid. Adjust the scene length, or generate a longer scene in parts (story_scene parts).');
        if (args.shots.some(shot => shot.strength !== undefined && shot.strength !== 1))
            issue('H3 shot pictures are untimed references and take no strength.');
        return;
    }
    const roundedWidth = Math.ceil(width / 64) * 64, roundedHeight = Math.ceil(height / 64) * 64;
    if (Math.min(width, height) < 64 || width % 2 || height % 2 || Math.max(roundedWidth, roundedHeight) > 1920 || roundedWidth * roundedHeight > 2064384)
        issue('LTX needs even sides of at least 64, fitting 1920 and 2,064,384 pixels after rounding to multiples of 64.');
    if (subjects < 1 || subjects > LIMITS.subjects)
        issue(`LTX scene mode takes 1..${LIMITS.subjects} cast pictures and object references`);
    if (args.references.filter(r => r.role === 'background').length > LIMITS.backgrounds)
        issue('LTX scene mode takes one background');
    if (args.cast.filter(m => m.voicePath).length > LIMITS.voices)
        issue(`LTX scene mode takes ${LIMITS.voices} voices`);
    if (genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration) > GENAI_SCENE_FRAMES.max)
        issue(`The scene runs past ${GENAI_SCENE_FRAMES.max} frames`);
}).transform(args => args.model === 'minimax-h3' && (args.extendReceiptPath || args.extendGenerationId)
    ? { ...args, resolution: h3DraftResolution(args.resolution), numInferenceSteps: undefined, referenceImageShortEdge: undefined }
    : args.model === 'minimax-h3' && !args.sourceVideoPath
        ? { ...args, resolution: h3DraftResolution(args.resolution), numInferenceSteps: 6, referenceImageShortEdge: undefined }
        : args);
export function h3DraftResolution(resolution) {
    const [width, height] = resolution.split('x').map(Number);
    if (width === height)
        throw new Error('H3 drafts require a landscape or portrait canvas');
    return width > height ? '960x544' : '544x960';
}
/** LTX scene mode reads a voice sample after it reserves the job, so a sample it would refuse fails a reserved job. Check first. */
export const GENAI_SCENE_VOICE_SECONDS = 10;
export function checkSceneVoices(args) {
    const limit = args.model === 'minimax-h3' ? 15 : GENAI_SCENE_VOICE_SECONDS;
    for (const member of args.cast) {
        if (!member.voicePath)
            continue;
        let seconds = NaN;
        // Only a local regular file is probed, named with the file: protocol so ffprobe reads no other scheme.
        const local = path.resolve(member.voicePath);
        try {
            if (statSync(local).isFile())
                seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'file:' + local], { encoding: 'utf8', timeout: 15_000 }));
        }
        catch { /* An unreadable sample is refused below. */ }
        if (!(seconds > 0))
            throw new Error('scene_voice_unreadable: ' + member.id + '\'s voice sample cannot be read');
        if (seconds > limit)
            throw new Error(`scene_voice_too_long: ${member.id}'s voice sample runs ${seconds.toFixed(1)} s; GenAI scene mode takes at most ${limit} s`);
    }
}
/** The frames the storyboard asks for; the clip is cut back to this after rendering. */
export const sceneFrames = (args) => args.shots.reduce((sum, shot) => sum + shot.frames, 0);
/** How the gateway numbers a scene on LTX: voiced subjects first, then the other subjects in cast order, then the background. */
export function sceneLabels(args) {
    if (args.model === 'minimax-h3') {
        const labels = {};
        let pictures = 0, voices = 0;
        for (const member of args.cast) {
            for (const image of member.images)
                labels[member.id + '.' + image.role] = '<Picture ' + (++pictures) + '>';
            if (member.images.length === 1)
                labels[member.id + '.image'] = labels[member.id + '.' + member.images[0].role];
            if (member.voicePath)
                labels[member.id + '.voice'] = '<Audio ' + (++voices) + '>';
        }
        for (const ref of args.references)
            labels[ref.id + '.image'] = '<Picture ' + (++pictures) + '>';
        for (const shot of args.shots ?? [])
            if (shot.imagePath)
                labels[shot.id + '.image'] = '<Picture ' + (++pictures) + '>';
        return labels;
    }
    const subjects = [];
    for (const member of args.cast)
        member.images.forEach((image, index) => subjects.push({ key: member.id + '.' + image.role, ...(index === 0 && member.voicePath ? { voice: member.id + '.voice' } : {}) }));
    for (const ref of args.references)
        if (ref.role === 'object')
            subjects.push({ key: ref.id + '.image' });
    const ordered = [...subjects.filter(s => s.voice), ...subjects.filter(s => !s.voice),
        ...args.references.filter(r => r.role === 'background').map(r => ({ key: r.id + '.image' }))];
    const labels = {};
    ordered.forEach((slot, index) => {
        labels[slot.key] = 'Image ' + (index + 1);
        if (slot.voice)
            labels[slot.voice] = 'Audio ' + (index + 1);
    });
    for (const member of args.cast)
        if (member.images.length === 1)
            labels[member.id + '.image'] = labels[member.id + '.' + member.images[0].role];
    return labels;
}
/** The prompt as the model reads it: each placeholder replaced with the gateway's label, `{{`/`}}` read as braces. */
export function resolveScenePrompt(prompt, labels) {
    return prompt.replace(/\{\{|\}\}|\{([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\}|[{}]/g, (token, key) => {
        if (token === '{{' || token === '}}')
            return token[0];
        if (key && labels[key])
            return labels[key];
        throw new Error('placeholder_unresolved: ' + token + ' names no input of this scene');
    });
}
/** The common body. `uri` turns a local file into the URI the request carries. */
export function genaiSceneBody(args, uri, extendGenerationId) {
    const [width, height] = args.resolution.split('x').map(Number);
    if (args.extendReceiptPath || args.extendGenerationId) {
        const generationId = extendGenerationId ?? args.extendGenerationId;
        if (!generationId || !H3_GENERATION_ID_RE.test(generationId))
            throw new Error('genai_extend_source: a 32-character hex H3 parent generation_id is required.');
        const tail = args.holdToMinDuration ? Math.max(0, H3_EXTEND_FRAMES.min - sceneFrames(args)) : 0;
        const shot = args.shots[0];
        return {
            kind: 'video',
            model: 'minimax-h3',
            mode: 'extend',
            input: {
                generation_id: generationId,
                prompt: args.prompt,
                cast: args.cast.map(member => ({
                    id: member.id,
                    images: member.images.map(image => ({ role: image.role, uri: uri(image.imagePath, 'image') })),
                    ...(member.voicePath ? { voice: { uri: uri(member.voicePath, 'audio') } } : {}),
                })),
                references: args.references.map(ref => ({ id: ref.id, role: ref.role, uri: uri(ref.imagePath, 'image') })),
                shots: [{ id: shot.id, seconds: (shot.frames + tail) / args.fps }],
            },
            parameters: { fps: args.fps, ...(args.seed === undefined ? {} : { seed: args.seed }) },
        };
    }
    if (args.sourceVideoPath) {
        const asset = (file, type) => ({ type, url: uri(file, type) });
        const references = [
            ...args.cast.flatMap(member => [...member.images.map(image => asset(image.imagePath, 'image')),
                ...(member.voicePath ? [asset(member.voicePath, 'audio')] : [])]),
            ...args.references.map(ref => asset(ref.imagePath, 'image')),
            ...args.shots.flatMap(shot => shot.imagePath ? [asset(shot.imagePath, 'image')] : []),
            ...(args.motionReferencePaths ?? []).map(file => asset(file, 'video')),
        ];
        return { kind: 'video', model: args.model, mode: 'video2video', input: {
                text: resolveScenePrompt(args.prompt, sceneLabels(args)), source_video: { url: uri(args.sourceVideoPath, 'video') }, references,
            }, parameters: { width, height, fps: args.fps, num_frames: genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration),
                num_inference_steps: args.numInferenceSteps ?? 16, ...(args.seed === undefined ? {} : { seed: args.seed }),
                ...(args.referenceImageShortEdge === undefined ? {} : { model_options: { h3: { reference_image_short_edge: args.referenceImageShortEdge } } }) } };
    }
    const tail = args.model === 'minimax-h3' && args.holdToMinDuration ? Math.max(0, H3_FRAMES.min - sceneFrames(args)) : 0;
    return {
        kind: 'video', model: args.model, mode: 'scene',
        input: {
            prompt: args.prompt,
            cast: args.cast.map(member => ({ id: member.id, images: member.images.map(image => ({ role: image.role, uri: uri(image.imagePath, 'image') })),
                ...(member.voicePath ? { voice: { uri: uri(member.voicePath, 'audio') } } : {}) })),
            references: args.references.map(ref => ({ id: ref.id, role: ref.role, uri: uri(ref.imagePath, 'image') })),
            shots: args.shots.map((shot, index) => ({ id: shot.id, seconds: (shot.frames + (index === args.shots.length - 1 ? tail : 0)) / args.fps,
                ...(shot.imagePath ? { image: { uri: uri(shot.imagePath, 'image'), ...(shot.strength === undefined ? {} : { strength: shot.strength }) } } : {}) })),
        },
        parameters: { width, height, fps: args.fps, ...(args.seed === undefined ? {} : { seed: args.seed }),
            ...(args.model === 'minimax-h3' ? { model_options: { h3: { workflow: 'draft_544' } } } : {}) },
    };
}
/** `POST /v1/generations/validate`: what the gateway compiles the scene to. */
export const sceneValidationSchema = z.object({
    resolved: z.object({ num_frames: z.number().int(), prompt: z.string(), labels: z.record(z.string()),
        reference_image_short_edge: z.number().int().optional(),
        shots: z.array(z.object({ id: z.string(), start_frame: z.number().int() }).passthrough()) }).passthrough(),
    warnings: z.array(z.object({ code: z.string() }).passthrough()).default([]),
});
/** Refuse a compilation that differs from the plan: other labels, another clip length or other cut frames. */
export function checkSceneValidation(args, result, extendParent) {
    if (args.extendReceiptPath || args.extendGenerationId) {
        const { resolved, warnings } = z.object({
            resolved: z.object({
                workflow: z.literal('extend_544'),
                source_generation_id: z.string().regex(H3_GENERATION_ID_RE),
                num_frames: z.number().int().positive(),
                overlap_frames: z.number().int().nonnegative(),
                delivered_frames: z.number().int().positive(),
                prompt: z.string(),
                labels: z.record(z.string()),
                width: z.number().int().positive(),
                height: z.number().int().positive(),
                shots: z.array(z.object({ id: z.string(), start_frame: z.number().int() }).passthrough()),
            }).passthrough(),
            warnings: sceneValidationSchema.shape.warnings,
        }).parse(result);
        const expectedParentId = extendParent?.generationId ?? args.extendGenerationId;
        if (expectedParentId && resolved.source_generation_id !== expectedParentId)
            throw new Error('genai_extend_source: gateway resolved a different parent generation_id than the plan');
        if (resolved.overlap_frames !== H3_EXTEND_OVERLAP_FRAMES)
            throw new Error(`genai_extend_overlap: gateway resolved ${resolved.overlap_frames} overlap frames; expected ${H3_EXTEND_OVERLAP_FRAMES}`);
        const expectedDelivered = genaiExtendFrames(sceneFrames(args), args.holdToMinDuration);
        if (resolved.delivered_frames !== expectedDelivered || resolved.num_frames !== expectedDelivered + H3_EXTEND_OVERLAP_FRAMES)
            throw new Error(`genai_extend_frames: gateway renders ${resolved.delivered_frames} delivered (${resolved.num_frames} total) frames; expected ${expectedDelivered} delivered (${expectedDelivered + H3_EXTEND_OVERLAP_FRAMES} total)`);
        const expectedPrompt = resolveScenePrompt(args.prompt, sceneLabels(args));
        if (resolved.prompt !== expectedPrompt)
            throw new Error('genai_scene_labels: the gateway numbers this extend segment differently from the plan');
        if (resolved.shots.length !== 1 || resolved.shots[0].id !== args.shots[0].id || resolved.shots[0].start_frame !== 0)
            throw new Error('genai_scene_cuts: the gateway did not confirm the single extend shot at frame 0');
        const resolvedSize = resolved.width + 'x' + resolved.height;
        if (!['960x544', '544x960'].includes(resolvedSize) || resolvedSize !== args.resolution)
            throw new Error(`genai_extend_resolution: gateway inherited ${resolvedSize}; plan expects ${args.resolution}`);
        if (extendParent?.width && extendParent?.height && (resolved.width !== extendParent.width || resolved.height !== extendParent.height))
            throw new Error(`genai_extend_resolution: gateway inherited ${resolvedSize}; parent receipt recorded ${extendParent.width}x${extendParent.height}`);
        return {
            mode: 'extend',
            prompt: resolved.prompt,
            numFrames: resolved.num_frames,
            deliveredFrames: resolved.delivered_frames,
            overlapFrames: resolved.overlap_frames,
            sourceGenerationId: resolved.source_generation_id,
            width: resolved.width,
            height: resolved.height,
            labels: resolved.labels,
            warnings,
        };
    }
    if (args.sourceVideoPath) {
        const { resolved, warnings } = z.object({
            resolved: z.object({ model: z.literal('minimax-h3'), mode: z.literal('video2video'), fps: z.literal(24),
                num_frames: z.number().int(), width: z.number().int(), height: z.number().int(), num_inference_steps: z.number().int(), source_video: z.literal('<Video 1>') }),
            warnings: sceneValidationSchema.shape.warnings,
        }).parse(result);
        if (resolved.num_frames !== genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration) ||
            args.resolution !== resolved.width + 'x' + resolved.height || resolved.num_inference_steps !== (args.numInferenceSteps ?? 16))
            throw new Error('genai_edit_validation: the gateway changed the planned edit dimensions, duration or sampling.');
        return { mode: resolved.mode, numFrames: resolved.num_frames, sourceVideo: resolved.source_video, warnings };
    }
    const { resolved, warnings } = sceneValidationSchema.parse(result);
    const expected = resolveScenePrompt(args.prompt, sceneLabels(args));
    let start = 0;
    const starts = args.shots.map(shot => { const at = start; start += shot.frames; return { id: shot.id, start_frame: at }; });
    if (resolved.prompt !== expected)
        throw new Error('genai_scene_labels: the gateway numbers this scene differently from the plan');
    if (resolved.num_frames !== genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration))
        throw new Error('genai_scene_frames: the gateway renders ' + resolved.num_frames + ' frames; the plan expects ' + genaiSceneFrames(sceneFrames(args), args.model, args.holdToMinDuration));
    if (JSON.stringify(resolved.shots.map(s => ({ id: s.id, start_frame: s.start_frame }))) !== JSON.stringify(starts))
        throw new Error('genai_scene_cuts: the gateway places the shots at other frames than the plan');
    if (args.model === 'minimax-h3' && (resolved.workflow !== 'draft_544' ||
        resolved.num_inference_steps !== 6 || args.resolution !== resolved.width + 'x' + resolved.height))
        throw new Error('genai_scene_draft: the gateway did not confirm the planned H3 draft and dimensions');
    return { prompt: resolved.prompt, numFrames: resolved.num_frames, labels: resolved.labels, warnings };
}
/** Turn the planner's numbered request into scene arguments. The numbers become placeholders named after the
 * cast member and picture role they point at, so the request no longer depends on the order it was composed in. */
export function sceneArgsFromComposed(composed) {
    const keyOf = (label) => composed.slots.find(slot => slot.label === label)?.key;
    const shotIds = new Set(composed.shots.map(shot => shot.id));
    const cast = new Map();
    const references = [];
    const rename = [];
    // Cast, reference and shot IDs share one namespace, and a shot's composition guide is named after its shot.
    const taken = (name) => shotIds.has(name) || cast.has(name) || references.some(ref => ref.id === name);
    const free = (name) => {
        if (!taken(name))
            return name;
        for (let n = 1;; n++)
            if (!taken(name + '-ref' + n))
                return name + '-ref' + n;
    };
    composed.references.forEach((ref, index) => {
        const label = 'Image ' + (index + 1), key = keyOf(label);
        if (!ref.imagePath)
            throw new Error('genai_scene_reference: reference ' + (index + 1) + ' has no local picture');
        const [owner, part] = key ? key.split('.') : ['reference' + (index + 1), 'image'];
        if (ref.background || ref.nonCharacter || !key) {
            const refId = free(owner);
            references.push({ id: refId, role: ref.background ? 'background' : 'object', imagePath: ref.imagePath });
            rename.push({ label, key: refId + '.image' });
            return;
        }
        const member = cast.get(owner) ?? { id: owner, images: [] };
        // `image` names a single picture in scene mode, so a legacy picture without a role is called `picture`.
        const pictureRole = part === 'image' ? 'picture' : part;
        member.images.push({ role: pictureRole, imagePath: ref.imagePath, voiced: Boolean(ref.audioPath) });
        if (ref.audioPath) {
            if (member.voicePath && member.voicePath !== ref.audioPath)
                throw new Error('genai_scene_voice: ' + owner + ' carries two voice samples');
            member.voicePath = ref.audioPath;
            rename.push({ label: 'Audio ' + (index + 1), key: owner + '.voice' });
        }
        cast.set(owner, member);
        rename.push({ label, key: owner + '.' + pictureRole });
    });
    // The voice rides on a member's first picture.
    const members = [...cast.values()].map(member => ({ id: member.id,
        images: [...member.images.filter(i => i.voiced), ...member.images.filter(i => !i.voiced)].map(({ role, imagePath }) => ({ role, imagePath })),
        ...(member.voicePath ? { voicePath: member.voicePath } : {}) }));
    const escaped = composed.prompt.replace(/[{}]/g, brace => brace + brace);
    let prompt = scenePromptTemplate(escaped, { slots: rename }, '', composed.script).promptTemplate;
    const opening = composed.shots[0]?.imagePath;
    if (!members.length && !references.some(ref => ref.role === 'object')) {
        // LTX scene mode needs a subject. A scene without a cast gives its opening picture as one (user's choice, 2026-11-25).
        if (!opening)
            throw new Error('genai_scene_subject: a scene without a cast picture needs an opening image');
        const refId = free('opening');
        references.push({ id: refId, role: 'object', imagePath: opening });
        prompt = '{' + refId + '.image}: the place and objects of the opening view.\n' + prompt;
    }
    return { prompt, cast: members, references, shots: composed.shots.map(shot => ({ ...shot })), keys: rename };
}
