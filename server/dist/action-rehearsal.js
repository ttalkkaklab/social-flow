import { nonEnglishOutsideQuotes } from './prompt-language.js';
/** Offline choreography. Results are editorial suggestions and never provider arguments. */
import { createRequire } from 'node:module';
import { z } from 'zod';
import { VIDEO_ADAPTERS, pictureInputs } from './video-registry.js';
import { assessVideoDuration } from './video-duration.js';
import { scenePromptProfile, sceneWritingGuide } from './scene-prompt-profile.js';
import { checkContinuousPrompt, momentSchema } from './shot-composition.js';
import { sceneVideoDirectionSchema } from './msr-opening.js';
export const FLOW_EDITOR_MODEL = 'Omni 1.2 Flash';
export const FLOW_VEO_LITE_MODEL = 'Veo 3.1 - Lite';
export const FLOW_VEO_LITE_LP_MODEL = 'Veo 3.1 - Lite [Lower Priority]';
export const FLOW_EDITOR_MODELS = [
    FLOW_EDITOR_MODEL,
    FLOW_VEO_LITE_MODEL,
    FLOW_VEO_LITE_LP_MODEL,
];
export const isFlowEditorModel = (value) => typeof value === 'string' && FLOW_EDITOR_MODELS.includes(value);
export const isFlowVeoLiteModel = (model) => model === FLOW_VEO_LITE_MODEL || model === FLOW_VEO_LITE_LP_MODEL;
const load = createRequire(import.meta.url);
const word = z.string().trim().min(1).max(100);
const prose = z.string().trim().min(1).max(480);
const kind = sceneVideoDirectionSchema.shape.actionKind.unwrap();
const rhythm = z.enum(['load', 'drive', 'brake', 'carry', 'hold']);
const state = z.object({ key: word, value: word, observed: z.boolean().optional() }).strict();
const track = z.object({ key: word, before: word, after: word, observationGap: prose.optional() }).strict();
const beat = z.object({
    id: momentSchema.shape.id, kind: kind.optional(), incidental: z.boolean().optional(), rhythm, counterRhythm: rhythm.optional(),
    support: prose.optional(), motion: z.string().min(1).max(480).refine(s => !!s.trim(), 'Supply motion'), response: prose.optional(), consequence: prose.optional(),
    tracks: z.array(track).max(8).optional(),
}).strict();
const shot = z.object({
    id: momentSchema.shape.id, duration: z.number().positive().finite().max(120), beats: z.array(beat).min(1).max(32),
    speechFloorSeconds: z.number().nonnegative().finite().optional(), reservedSeconds: z.number().nonnegative().finite().optional(),
}).strict();
export const rehearsalSchema = z.object({
    tool: word, model: z.string().trim().min(1).max(160).optional(), kind, pace: sceneVideoDirectionSchema.shape.actionPace,
    aspect: word.optional(), width: z.number().int().positive().max(16384).optional(), height: z.number().int().positive().max(16384).optional(),
    standalone: z.boolean().optional(), grouped: z.boolean().optional(), sourceSeconds: z.number().positive().finite().optional(), conflict: prose.optional(),
    resetReason: prose.optional(), initialTracks: z.array(state).max(64).optional(), boardRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    shots: z.array(shot).min(1).max(8).optional(),
}).strict().refine(v => !!v.width === !!v.height, 'Supply width and height together');
const coaching = {
    directed: 'Show the supporting foot, accelerated path and target in one readable plane. Follow the deflection into braking, cloth lag and a changed stance.',
    collision: 'Keep both approaches visible. Preserve simultaneous contact and show each body absorbing its own momentum.',
    noncontact: 'Show clear air and overshoot past a fixed mark. Let the gap change without an impact, hit sound or recoil.',
    solo: 'Follow the push off support, unbroken arc and weight returning through bent joints into balance.',
    sustained: 'Keep the same grip under changing resistance. Track leverage, slippage and delayed motion of the load until release.',
    ensemble: 'Show who notices first. Preserve simultaneous moves, off-axis witnesses, prop custody and fallen bodies at every re-entry.',
    stillness: 'Hold the scripted pose. Mark the restraint and any release against the last syllable or visual cue. Keep a requested freeze intact.',
};
function technique(engine, model, op) {
    const image = op === 'image';
    switch (engine) {
        case 'google-flow': return image ? 'Check the reviewed Start and optional end. Visible cast needs registration and Ingredients.' : 'Register visible cast first. Verify character chips and the unpinned composition guide. Keep samples local.';
        case 'astra-genai': return model === 'minimax-h3'
            ? 'Use ordered production stills at changes of state and contact. State speed and distance separately. Land on a visible reaction against a fixed mark. Count compositions within nine untimed pictures. Check named voice and picture bindings and any grouped join.'
            : model?.endsWith('dev') ? 'Bridge the opening and landing through the torso. Dev cannot take MSR identity slots.' : 'Trace one path in present tense. Keep the opening separate from identity and pair each supporting MSR voice with its subject.';
        case 'minimax': return (image ? 'Move from the first frame toward the optional last without repeating preparation.' : 'Assign each reference a role. Opening comes last and is unpinned.') +
            (model?.endsWith('Lite') ? ' Verify a concrete reference ratio.' : model?.endsWith('Max') ? ' Budget a minimum of five seconds.' : ' Check native resolution and lead time.');
        case 'mlx': return 'Separate the motion arc from camera travel. Inspect actual picture, clip and sound slots and the RGB budget at the chosen dimensions.';
        case 'heygen': return 'Keep action around the speaker. Tie the silent listener’s physical choice to the line and verify the native voice.';
        case 'seedance': return 'Give each asset one role. Use the model’s reference labels. Number real shots only. Keep simultaneous reactions in the same unit.';
        case 'higgsfield': return model === 'magi_2' ? 'Use frames or references exclusively. Preserve simultaneous moves and the response.' : 'Separate motion from identity using the gateway labels.';
        case 'veo': return op === 'reference' ? 'Use eight seconds. Asset references cannot pin a start.' : 'Describe motion out of the pictured state and verify voice permission.';
        case 'gemini-omni': return 'Name the function of each guide and follow the visible path without replaying the opening.';
        case 'muse': return op === 'extend' ? 'Match the previous video and reattach recurring identities.' : image ? 'Follow one opening. Preserve custody.' : 'Pair @ImageN and @AudioN and check whose mouth moves.';
        case 'wan': return 'Preserve simultaneous attacks and waiting opponents. For edit or extend identify the source as Video 1.';
        case 'kling': return model === 'kling-4.0' ? 'Separate Elements, environment and voice IDs. Keep one prompt for one setup.' : 'Keep 4.5 free of 4.0 reference syntax and middle frames. Verify draft reuse before upgrade.';
        default: return 'Bridge endpoints with visible support and intermediate movement. Check the installed model, control source and retake seam.';
    }
}
function actionRoute(tool, selected) {
    if (tool === 'google_flow_frames' || tool === 'google_flow_ingredients') {
        const operation = tool.endsWith('frames') ? 'image' : 'reference';
        const model = selected ?? FLOW_EDITOR_MODEL;
        const supported = isFlowEditorModel(model);
        return { tool, model, operation, engine: 'google-flow', status: supported ? 'authorable' : 'unsupported',
            technique: technique('google-flow', model, operation) };
    }
    if (!Object.hasOwn(VIDEO_ADAPTERS, tool))
        return { tool, model: selected, status: tool === 'host_external' ? 'external' : 'unsupported' };
    const { engine, operation, modelConstraints } = VIDEO_ADAPTERS[tool];
    const specs = (modelConstraints ?? {});
    const choices = specs.models ?? Object.keys(specs).filter(key => !['note', 'discovery', 'frames'].includes(key));
    const model = selected ?? (choices.length === 1 ? choices[0] : undefined);
    const status = tool === 'mlx_video_generate' ? 'retired' : specs.discovery || tool === 'ltx_video_generate' ? 'discovery' :
        !model && choices.length ? 'ambiguous' :
            model && (!choices.includes(model) || specs[model]?.operations && !specs[model].operations.includes(operation)) ? 'unsupported' :
                ['text', 'audio', 'draft_upgrade'].includes(operation) ? 'inspection' :
                    ['edit', 'extend', 'retake', 'control'].includes(operation) ? 'continuation' : 'authorable';
    const base = { tool, engine, operation, model, choices, status };
    if (!['authorable', 'continuation'].includes(status))
        return base;
    const profile = scenePromptProfile(tool, model);
    const writing = engine === 'kling' && model !== 'kling-4.0' ? undefined : sceneWritingGuide(profile);
    return { ...base, pictures: pictureInputs(tool, model), labels: profile.referenceLabels, writing, technique: technique(engine, model, operation) };
}
export function actionDirection(tool, model, scene, cards) {
    const direction = scene?.videoDirection;
    if (!direction?.actionKind && !direction?.stagedAction && !scene?.pictureBeats?.some(b => b.action) &&
        !cards.some(c => c.moments?.some(m => m.actionCue)))
        return;
    const mode = direction?.actionKind;
    const pace = direction?.actionPace === 'authored' || mode === 'stillness';
    return { unsigned: true, ...(pace && { paceReview: 'Compare the compiled prompt with the prior take. Marked phased calls suppress the generic speed lead under authored restraint.' }), route: actionRoute(tool, model), kind: mode, coaching: mode ? coaching[mode] : 'Choose the mechanics for each change. Verify the support, path and lasting result.',
        shots: cards.map(c => ({ id: c.id, moments: c.moments?.map(m => ({ id: m.id,
                review: mode === 'stillness' ? ['Hold through the intended cue.'] : [
                    ...(!m.actionCue?.response ? ['Check the visible response or intentional miss.'] : []),
                    ...(!m.actionCue?.consequence ? ['Check the carry into the next beat.'] : [])
                ] })) })) };
}
const norm = (s) => s.trim().toLowerCase();
/** A picture omitted from the request cannot stand in for the written movement. */
export function describesPose(words) {
    const prose = norm(words).replace(/\s+/g, ' ');
    if (!/[a-z]+ [a-z]+/.test(prose) || /\b(?:as (?:shown|pictured)|see (?:the )?(?:guide|image|picture)|match (?:the )?(?:pose|guide|picture)|same as|this pose)\b/.test(prose))
        return false;
    // Generic travel needs an object, landmark or other concrete detail.
    return !/^(?:(?:the|a) )?(?:[a-z'-]+ ){1,3}(?:go(?:es)?|shifts?|moves?|acts?|does it|takes? action|changes? pose)(?: (?:to|the|now|quickly|slowly|forward|backward|backwards|back|ahead|away|again|fast|naturally|dynamically|left|right))*[.!?]?$/.test(prose);
}
const rhythmReview = {
    load: 'Find the loaded foot or support before the push.',
    drive: 'Check acceleration against a stationary landmark.',
    brake: 'Find the step or surface that absorbs the remaining speed.',
    carry: 'Check that direction and speed continue through the join.',
    hold: 'Check stillness against a fixed point until the release cue.',
};
function unique(seen, id) {
    if (seen.has(id))
        throw new Error('Duplicate action key: ' + id);
    seen.add(id);
}
function performance(b) {
    const seen = new Set();
    for (const text of [b.support, b.motion, b.response, b.consequence]) {
        if (!text)
            continue;
        if (/[{}@"“”「」『』«»‘’<>]|(?:^|\s)'[^']+'|\b(?:picture|image|element|voice|audio|video|frame)\s*#?\d|\b(?:says?|speaks?|dialogue)\s*:|\b\d+(?:\.\d+)?\s*(?:s|seconds?|ms|frames?)\b/i.test(text)
            || load('../../skills/storyboard/references/shot-moments.js').pictureClock(text))
            throw new Error('Keep reference labels, clocks and speech out of motion prose.');
        if (nonEnglishOutsideQuotes(text))
            throw new Error('Use English for motion. Keep native speech on the board.');
        checkContinuousPrompt(text, []);
        for (const part of text.split(/[.!?]+(?:\s+|$)/).filter(Boolean))
            unique(seen, norm(part));
    }
    const visible = [b.support, b.motion].filter(Boolean).join(' ');
    checkContinuousPrompt([visible, b.response, b.consequence].filter(Boolean).join(' '), []);
    const actionCue = { ...(b.response && { response: b.response }), ...(b.consequence && { consequence: b.consequence }) };
    return { id: b.id, visible, ...(b.response || b.consequence ? { actionCue } : {}) };
}
export function rehearse(input) {
    const { tool, shots = [], grouped } = input;
    const route = actionRoute(tool, input.model);
    const findings = [];
    const issue = (code, detail, blocking = false, shot, moment) => findings.push({ code, detail, blocking, shot, moment });
    const ready = ['authorable', 'continuation'].includes(route.status);
    if (!ready)
        issue('route', route.status + ': verify the exact selected operation and its framing, speech and model contract.', true);
    if (input.conflict)
        issue('story_conflict', input.conflict, true);
    if (input.standalone && (grouped || input.boardRevision))
        issue('standalone', 'Standalone excludes grouped calls and board revision.', true);
    if (grouped && (tool !== 'astra_genai_scene' || route.model !== 'minimax-h3' || shots.length !== 2))
        issue('group', 'Use an applied pair of gateway H3 shots.', true);
    const hold = input.kind === 'stillness' || shots.some(s => s.beats.some(b => b.kind === 'stillness' || b.rhythm === 'hold' || b.counterRhythm === 'hold'));
    const actionPace = hold ? 'authored' : input.pace;
    if (hold && input.pace !== 'authored')
        issue('pace', 'Return to the director for authored pace before preview.');
    const timing = [];
    const unchecked = ['Actual pictures and deployment', 'Speech attribution and placement', 'Camera axis and readable intervals', 'Grouping eligibility and handles'];
    if (!input.aspect)
        unchecked.push('Aspect');
    if (!input.width)
        unchecked.push('Canvas and memory');
    if (route.status === 'continuation')
        unchecked.push('Source timing and seam' + (input.sourceSeconds ? ' against ' + input.sourceSeconds + ' seconds' : ''));
    for (const duration of grouped ? [shots.reduce((n, s) => n + s.duration, 0)] : shots.map(s => s.duration)) {
        if (duration > 14 && !input.standalone)
            issue('duration', 'Split at a complete change of setup. Keep the response and landing.', true);
        if (!ready || !duration || tool === 'fasth3_omni_reference' && !input.width || route.status === 'continuation') {
            unchecked.push('Duration grid');
            continue;
        }
        const fit = assessVideoDuration(tool, { model: route.model, width: input.width, height: input.height }, duration);
        timing.push(fit);
        if (fit.status === 'limits_unknown')
            unchecked.push('Duration grid');
        if (fit.status === 'split_required')
            issue('duration', 'The adapter cannot cover this run. Review a seam.', true);
    }
    const states = new Map();
    for (const { key, value, observed } of input.initialTracks ?? []) {
        if (states.has(norm(key)))
            throw new Error('Duplicate initial track: ' + key);
        states.set(norm(key), { value, at: 'previous run', index: observed === true ? -1 : -2 });
    }
    const ids = new Set();
    const review = [];
    let index = 0;
    const proposals = shots.map(s => {
        unique(ids, s.id);
        if ((s.speechFloorSeconds ?? 0) > s.duration || (s.reservedSeconds ?? 0) > s.duration)
            issue('duration', 'Required speech or reserved time exceeds this shot.', true, s.id);
        if (s.speechFloorSeconds === undefined || s.reservedSeconds === undefined)
            unchecked.push(s.id + ' speech or reserved time');
        const drives = s.beats.filter(b => b.rhythm === 'drive' || b.counterRhythm === 'drive').length;
        if (actionPace === 'continuous' && drives) {
            const available = (s.duration - (s.reservedSeconds ?? 0)) / drives;
            if (available < 1)
                issue('density', available.toFixed(2) + ' seconds per drive. Rehearse at normal speed and preserve recovery.', false, s.id);
            if (drives === s.beats.length && drives > 1)
                issue('rhythm', 'Check load and braking within the continuous drive.', false, s.id);
        }
        const moments = new Set();
        return { id: s.id, moments: s.beats.map(b => {
                unique(moments, b.id);
                const keys = new Set(), at = s.id + '/' + b.id;
                const mode = b.kind ?? input.kind;
                for (const t of b.tracks ?? []) {
                    const key = norm(t.key);
                    unique(keys, key);
                    const last = states.get(key);
                    if (t.observationGap || last && last.index !== index - 1)
                        issue('track_gap', key + ' since ' + (last?.at ?? 'opening') + '. Check the unseen interval. ' + (t.observationGap ?? ''), false, s.id, b.id);
                    if (last && norm(last.value) !== norm(t.before))
                        issue('track_mismatch', key + ' ' + last.at + ' ended ' + last.value + ', ' + at + ' starts ' + t.before + '. Show the transition.', true, s.id, b.id);
                    states.set(key, { value: t.after, index, at });
                    if (states.size > 64)
                        throw new Error('Use at most 64 distinct tracks.');
                }
                if (mode !== 'stillness' && b.rhythm !== 'hold') {
                    if (!b.response)
                        issue('response', 'Check the reaction, gap or resistance in the existing motion.', false, s.id, b.id);
                    if (!b.consequence)
                        issue('carry', 'Check the outgoing position, balance and momentum.', false, s.id, b.id);
                }
                review.push({ at, kind: mode, coaching: b.incidental ? 'Follow the existing path, show the incidental brush and let its effect interrupt the original movement.' : coaching[mode], support: b.support, response: b.response, consequence: b.consequence,
                    check: [rhythmReview[b.rhythm], b.counterRhythm && 'Other participant: ' + rhythmReview[b.counterRhythm],
                        ...[...keys].map(key => 'Verify ' + key + ' reaches ' + states.get(key).value + '.'),
                        'Compare with the frozen event. Reject repeated preparation, extra contact or a changed outcome.'].filter(Boolean).join(' ') });
                index++;
                return performance(b);
            }) };
    });
    const finalTracks = Array.from(states, ([key, last]) => {
        if (last.index !== index - 1 || !index)
            issue('track_gap', key + ' last observed at ' + last.at + '. Verify the next opening.');
        return { key, value: last.value, observed: !!index && last.index === index - 1 };
    });
    return { advisoryOnly: true, unverifiedRevision: input.boardRevision, route, actionPace, coaching: shots.some(s => s.beats.some(b => b.incidental || b.kind !== undefined && b.kind !== input.kind)) ? 'Use the mechanics listed for each beat.' : coaching[input.kind], review, finalTracks,
        timing, unchecked: [...new Set(unchecked)], findings, proposals: findings.some(f => f.blocking) ? [] : proposals };
}
// Timing can fall back to the entire scene when saved groups are stale.
// Only a resolved unit can authorize a grouped edit, even in a two-shot scene.
export function matchesRehearsalUnit(run, row) {
    if (!run.grouped)
        return row.shotIds.length === 1;
    return !!row.part && row.shotIds.length === 2 && row.shotIds.every((id, i) => id === run.shots?.[i]?.id);
}
export function checkRehearsalKinds(run, stored) {
    if (stored === 'directed' && run.shots?.some(s => s.beats.some(b => b.incidental)))
        throw new Error('action_changed: review unintended contact separately from directed action');
    if (stored && (stored !== run.kind || (stored === 'collision' || stored === 'stillness') &&
        run.shots?.some(s => s.beats.some(b => b.kind && b.kind !== stored || b.incidental))))
        throw new Error('action_changed: preserve the current action kind and simultaneous collision');
}
