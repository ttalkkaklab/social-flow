import { parseInput } from './tool-define.js';
import { actionResidual, actionTurns, verifyActionBoard, verifyActionReceipts } from './action-spec.js';
import { assetCoverage } from './asset-coverage.js';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { basename, isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { episodeCast, flowInputs, localSources } from './flow-inputs.js';
import { cameraReadinessSnapshot, cameraStatusSummary, undeclared } from './scene-camera-review.js';
import { bindScenePrompt, boardCameraDirections, readBoard } from './storyboard.js';
import { actionDraftIssue, boardWords, checkContinuousPrompt, checkOrderedStates, checkShotRun, guideHeading, orderedStates, requiredFrameIssue, shotComposition, staleShotPrompt } from './shot-composition.js';
import { nativeVoiceLabel, quotedSegments } from './prompt-language.js';
import { promptSpans, withoutShotClocks } from './scene-prompt.js';
import { readyIntent } from './viewer-intent.js';
import { actingFindings, actingRequired, checkBearing, microSetup, withOpeningSoundCues, shotVisualDirection, sceneTurnDirection } from './video-prompt.js';
import { pictureInputs } from './video-registry.js';
const load = createRequire(import.meta.url);
const inspect = z.object({
    action: z.literal('inspect'), episode: z.string().min(1).refine(isAbsolute),
    detail: z.enum(['summary', 'full']).optional(),
    sceneNo: z.number().int().positive().optional(), part: z.string().trim().min(1).optional(),
}).strict().refine(input => !input.part || input.sceneNo !== undefined, 'part requires sceneNo');
const code = (error, fallback) => /^([a-z][a-z_]+)(?:[: ]|$)/.exec(error.message)?.[1] ?? fallback;
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
// This grid describes the test fixture. It conveys no account capabilities.
const pilot = { fps: 24, min: 96, max: 96, step: 24, offset: 0 };
export function sizeFlowFixture(seconds, handle, grid, allowed, fps = 30) {
    const { durationFrames } = load('../../skills/produce/references/frame-clock.js');
    const { takeSeconds } = load('../../skills/storyboard/references/shot-video.js');
    const body = Math.max(0, Math.ceil(seconds * grid.fps - 1e-6)), tail = Math.max(0, Math.ceil(handle * grid.fps - 1e-6));
    const editFrames = durationFrames(seconds, fps) + Math.floor(handle * fps + 0.999999);
    const rounded = takeSeconds((body + tail) / grid.fps, grid);
    const duration = [...allowed].sort((a, b) => a - b).find(s => s >= rounded && s * grid.fps <= grid.max &&
        takeSeconds(s, grid) === s && (s + 0.00001 >= editFrames / fps || s > (editFrames - 1) / fps + 0.00001));
    return { bodyFrames: body, tailFrames: tail, editFrames, seconds: duration ?? null };
}
function timing(card, scene, language, handle, shotBoard, blockers) {
    const video = load('../../skills/storyboard/references/shot-video.js');
    const clock = video.moments.timingEvidence(card, scene, language);
    const authored = shotBoard ? 0 : scene.videoDirection?.durationSeconds ?? 0;
    const minimum = Math.max(clock.minimum, authored, video.heldSeconds(card, language, scene));
    const unknown = clock.unknownAction || clock.unknownSpeech || !clock.empty && !minimum;
    const empty = clock.empty && !authored;
    if (unknown)
        blockers.add('shot_time_unknown');
    if (handle === undefined)
        blockers.add('edit_plan_unverified');
    if (handle)
        blockers.add('pilot_moving_transition');
    if (clock.timing.fps <= 0 || !Number.isFinite(minimum) || minimum < 0)
        throw new Error('shot_time_invalid');
    const edit = card.edit;
    // Older boards explicitly write both boundaries of an untrimmed shot.
    // Preserve them in the signed board. Never infer a full run from an edit alone.
    const whole = shotBoard && !unknown && !empty && edit?.continuousTake === undefined &&
        (edit?.in === undefined || edit.in === 0) && edit?.out !== undefined && Number.isFinite(edit.out) &&
        edit.out > 0 && edit.out === card.duration && edit.out === clock.timing.seconds;
    if (!whole && ((edit?.in !== undefined && edit.in !== 0) || edit?.out !== undefined))
        blockers.add('pilot_edit_unsupported');
    const requested = empty ? pilot.min / pilot.fps :
        Math.max(minimum, unknown ? 0 : video.callSeconds(card, language, scene));
    const fixture = handle === undefined ? null : sizeFlowFixture(requested, handle, pilot, [4]);
    if (fixture && !fixture.seconds)
        blockers.add('shot_take_handle');
    return { minimumSeconds: minimum, requestedSeconds: requested, source: empty ? 'empty' : clock.timing.source,
        unknownAction: clock.unknownAction, unknownSpeech: clock.unknownSpeech,
        sourceFps: clock.timing.fps, handleSeconds: handle ?? null,
        pilot: unknown || !fixture ? null : fixture };
}
function turnsFor(card, scene, blockers, previousPrompt = false) {
    const { orderedSpeech } = load('../../skills/storyboard/references/scene-direction.js');
    const lines = orderedSpeech(card);
    const script = lines.map(l => l.tts ?? '');
    const turns = lines.filter(line => line.tts?.trim()).map((line, i) => ({
        id: line.id || card.id + '-turn-' + (i + 1), ...(!line.id ? { syntheticId: true } : {}), speaker: line.speaker, words: line.tts,
        kind: line.voiceoverKind ?? line.delivery, delivery: line.delivery, acting: line.acting,
        ...(!previousPrompt && line.acting ? { deliveryCue: withoutShotClocks(sceneTurnDirection(line.acting, line.tts, true), script).trim() } : {}),
        speechRevision: load('../../skills/_shared/speech-contract.js').speechRevision(line),
    }));
    const locked = shotComposition().keys(card).map(key => scene.pictureBeats?.find(b => b.key === key)?.sourceSpeech?.text)
        .filter(Boolean);
    if (locked.length && locked.some(words => !turns.some(line => line.words === words)))
        blockers.add('source_speech_unresolved');
    if (turns.length || locked.length)
        blockers.add('pinned_voice_unsupported');
    if (turns.some(line => !line.speaker))
        blockers.add('speaker_unresolved');
    if (new Set(turns.map(line => line.id)).size !== turns.length)
        blockers.add('turn_id_ambiguous');
    return turns;
}
function checkVoiceInputs(inputs, blockers) {
    const voices = inputs.filter(i => i.role === 'voice');
    if (voices.length && voices.every(i => i.source && !i.problem && i.detail?.flowAudioId))
        blockers.delete('pinned_voice_unsupported');
}
function checkMedia(card, scene, blockers) {
    for (const d of [scene.videoDirection, card.videoDirection]) {
        if (d?.sourceVideoPath)
            blockers.add('motion_reference_unsupported');
        if (d?.audio)
            blockers.add('supplied_audio_unsupported');
    }
    if (card.sound?.audioSource !== 'video')
        blockers.add('native_sound_required');
    if (scene.videoDirection?.keyframes?.length)
        blockers.add('timed_pin_unsupported');
    if (card.visual?.motionReferencePaths || card.visual?.sourceVideoPath || card.visual?.dance)
        blockers.add('motion_reference_unsupported');
}
// Keep the same delivery immediately above its native speaker label. Other
// templates carry the cue in the numbered Flow delivery list.
function bindTurnCues(prompt, turns) {
    const quotes = [...quotedSegments(prompt, turns.map(t => t.words))].filter(q => nativeVoiceLabel(prompt.slice(0, q.index)));
    for (let i = quotes.length - 1; i >= 0; i--) {
        const cue = turns[i]?.deliveryCue;
        if (!cue)
            continue;
        const offset = prompt.lastIndexOf('\n', quotes[i].index) + 1;
        if (!prompt.slice(0, offset).trimEnd().endsWith(cue))
            prompt = prompt.slice(0, offset) + cue + '\n' + prompt.slice(offset);
    }
    return prompt;
}
// Match only compiler sentences, independent of the previous subject and mode.
// Retain surrounding action, dialogue, and quoted inscriptions verbatim.
// A period inside an honorific, an initial or a decimal belongs to the target.
// Stop at a sentence boundary so a partial instruction cannot eat the next action.
const depthField = String.raw `(?:[^\r\n.!?]|(?<=\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|[A-Z]))\.|(?<=\d)\.(?=\d))+?`;
const depthForms = [
    'Shallow depth of field: only ' + depthField + ' is sharp, everything nearer and farther falls softly out of focus',
    'Shallow depth of field: keep ' + depthField + ' crisp with natural texture and gentle separation from the surroundings',
    'Moderate depth of field: keep ' + depthField + ' crisp throughout the action, with gentle separation from the distant background',
    'Deep depth of field: sharp focus from ' + depthField + ' in the foreground (?:through ' + depthField +
        ' in the middle ground )?to ' + depthField + ' in the background, all at once',
];
const depthSentence = new RegExp(String.raw `(^|(?<=[.!?\n])\s*)(?:Opening focus\.\s+)?(?:` +
    depthForms.join('|') + ')(?:; depth intent: ' + depthField + String.raw `)?\.(?: Opening focus detail: ` +
    depthField + String.raw `\.)?(?=\s|$)`, 'gi');
function depthSlot(prompt, script, blockers) {
    return promptSpans(prompt, script).map(span => {
        if (span.quoted)
            return span.text;
        const prose = span.text.replace(depthSentence, '$1');
        if (/(?:^|[.!?]\s+|\n\s*)(?:shallow|moderate|deep)\s+depth of field\s*:/i.test(prose))
            blockers.add('shot_depth_conflict');
        return prose;
    }).join('').trimEnd();
}
const worded = (plan, wording) => ({ ...plan, shots: plan.shots.map(shot => microSetup(shot, wording)) });
// Keep authored words and quoted inscriptions separate from editor mentions.
// These are review nodes only. A text label never proves a remote selection.
function previewPrompt(card, scene, template, plan, inputs, turns, blockers, localBlocking = false, legacy = false, replayTiming = false, previousPrompt = false, replay = false, previousDepth = false, previousFraming = false, fullSceneCards) {
    const residual = previousPrompt || replay ? undefined : actionResidual(scene, card.id);
    // Only gateway H3 can compare declared words with the planner's own request.
    const reader = undeclared(card);
    let embedded;
    if (!template.trim()) {
        blockers.add('prompt_required');
        return null;
    }
    let prompt = template;
    let compilerFrame;
    const script = turns.map(t => t.words);
    try {
        if (!plan)
            throw new Error('camera_plan_unverified');
        // Recovery must reproduce the exact previously signed prompt. New optics
        // go through the same camera and spoken-turn checks as the authored text.
        if (!previousPrompt) {
            if (residual) {
                // The draft was bound for the episode's saved model, or before a micro move stated its pace.
                if (!card.videoPromptBasis || ![undefined, 'plain', 'h3', 'seedance25'].some(words => template === bindScenePrompt(scene, [reader], worded(plan, words), residual)))
                    throw Error('action_projection_drift: refresh the structured draft');
                const lines = load('../../skills/storyboard/references/scene-direction.js').orderedSpeech(card);
                const spoken = lines.filter(line => line.tts?.trim());
                const suffix = spoken.map(line => '\n"' + line.tts.trim() + '"').join('');
                if (!template.endsWith(suffix))
                    throw Error('action_projection_drift: native script changed');
                const cues = actionTurns(scene, card, spoken, line => '"' + line.tts.trim() + '"');
                embedded = cues.embedded;
                prompt = [template.slice(0, template.length - suffix.length), ...cues.lead].join('\n');
            }
            const views = load('../../skills/storyboard/references/shot-view.js');
            const prose = promptSpans(template, script).filter(span => !span.quoted).map(span => span.text).join(' ');
            if (views.framingConflicts(card.shot?.size, card.visual?.camera?.view, views.openingFraming(prose), views.withoutPeople(card)).length)
                blockers.add('shot_framing_conflict');
            prompt = bindTurnCues(withOpeningSoundCues(prompt, [card]), turns);
            // The camera binder below owns travel and arrival, even on a held shot.
            let lightingLock = '';
            if (!previousPrompt && !legacy) {
                const lc = load('../../skills/storyboard/references/lighting-contract.js');
                const resolvedLight = lc.resolveShotLighting(scene, fullSceneCards?.length ? fullSceneCards : [card], card.id);
                if (resolvedLight.structured) {
                    const hasCharacterSheets = inputs.some(row => row.role === 'face' ||
                        (typeof row.slot === 'string' && /(?:^|\.)(?:face|front|back|sheet)$/.test(row.slot)));
                    const view = card.visual?.camera?.view;
                    const visibleFace = !['object', 'detail'].includes(view?.subjectType ?? '') && view?.mode !== 'rear' && !['els', 'ls'].includes(String(card.shot?.size ?? ''));
                    lightingLock = lc.compileVideoLightingLock(resolvedLight, { hasCharacterSheets, visibleFace });
                }
            }
            const words = boardWords(card, scene, !!plan.shots[0]?.movement, { residual: !!residual, previousDepth, previousFraming, lightingLock });
            compilerFrame = words.compilerFrame;
            if (!previousDepth && (card.shot?.depth || words.parts.some(p => p.kind === 'depth')))
                prompt = depthSlot(prompt, script, blockers);
            for (const part of words.parts) {
                if (!previousDepth && part.kind === 'depth' && blockers.has('shot_depth_conflict'))
                    continue;
                if ((!previousDepth && part.kind === 'depth') || !prompt.includes(part.text)) {
                    prompt += '\n' + part.text;
                }
            }
            for (const cue of words.performance)
                if (!prompt.includes(cue))
                    prompt += '\n' + cue;
        }
        if (previousPrompt && !legacy && (card.shot?.depth || card.shot?.techniques?.some(technique => technique.id === 'camera.rack-focus'))) {
            const { depthWords, focusWords } = shotVisualDirection(card, false, true);
            const optics = [depthWords, focusWords].filter(words => words && !template.includes(words)).join(' ');
            if (optics)
                prompt += '\n' + optics;
        }
        prompt = bindScenePrompt(scene, [reader], previousDepth || previousFraming ? worded(plan, 'plain') : plan, prompt, legacy, !previousPrompt, compilerFrame);
    }
    catch (e) {
        blockers.add(code(e, 'prompt_camera_unverified'));
    }
    if (card.moments?.length) {
        try {
            if (!prompt.includes(guideHeading)) {
                const states = orderedStates(card, id => {
                    const moment = card.moments?.find(m => m.id === id);
                    if (moment?.pictureNeed === 'opening')
                        return 'Start';
                    const row = inputs.find(i => i.role === 'guide' && Array.isArray(i.detail?.momentIds) && i.detail.momentIds.includes(id));
                    return row && '{' + row.slot + '}';
                }, residual ? false : localBlocking, replayTiming, embedded);
                prompt += '\n' + states;
            }
            checkOrderedStates(card, prompt, replayTiming);
            checkContinuousPrompt(prompt, script, compilerFrame);
        }
        catch (e) {
            blockers.add(code(e, 'prompt_moments_unverified'));
        }
    }
    const nodes = [];
    const text = (value) => { if (value)
        nodes.push({ kind: 'text', text: value }); };
    let next = 0;
    for (const span of promptSpans(prompt, script)) {
        if (span.quoted) {
            const words = span.text.slice(1, -1);
            if (turns[next]?.words === words)
                nodes.push({ kind: 'line', turnId: turns[next++].id, text: span.text });
            else {
                if (script.includes(words))
                    blockers.add('turn_order_mismatch');
                text(span.text);
            }
            continue;
        }
        if (span.text.includes('@'))
            blockers.add('literal_mention');
        let offset = 0;
        for (const match of span.text.matchAll(/\{([^{}]+)\}/g)) {
            text(span.text.slice(offset, match.index));
            const rows = inputs.filter(row => row.slot === match[1]);
            if (rows.length !== 1 || rows[0].problem) {
                blockers.add(rows.length > 1 ? 'placeholder_ambiguous' : 'placeholder_unresolved');
                text(match[0]);
            }
            else {
                const row = rows[0];
                const label = row.role === 'start' ? 'Start' : row.role === 'end' ? 'End' : row.alias ? '@' + row.alias : match[0];
                nodes.push({ kind: 'mention', slot: row.slot, label, sha256: row.source?.sha256 });
            }
            offset = match.index + match[0].length;
        }
        text(span.text.slice(offset));
    }
    if (nodes.some(n => n.kind === 'text' && !/^["“「]/.test(n.text) && /[{}]/.test(n.text)))
        blockers.add('placeholder_unresolved');
    const startMentions = nodes.filter(n => n.kind === 'mention' && n.label === 'Start').length;
    if (!legacy && startMentions + Number(prompt.includes(guideHeading + 'Open on Start ') || prompt.includes('\nOpen on Start ')) > 1)
        blockers.add('start_duplicate');
    if (next !== turns.length)
        blockers.add('turn_missing');
    const rendered = nodes.map(n => n.kind === 'mention' ? n.label : n.text).join('');
    if (card.moments?.length) {
        try {
            checkContinuousPrompt(rendered, script, compilerFrame);
            checkOrderedStates(card, rendered, replayTiming);
        }
        catch (e) {
            blockers.add(code(e, 'prompt_moments_unverified'));
        }
    }
    if (!previousPrompt) {
        const issue = checkBearing(card.shot?.coverage, promptSpans(prompt.replace(guideHeading + 'Open on Start ', guideHeading), script).filter(s => !s.quoted).map(s => s.text).join(' '));
        if (issue)
            blockers.add(issue);
    }
    return { template, nodes, rendered, ...(!previousPrompt && card.shot?.coverage?.referenceUse === 'continuity' ? { continuityOnly: true } : {}) };
}
export function prepareFlow(args, localBlocking = false, legacy = false, replayTiming = false, previousCast = false, previousPrompt = legacy || replayTiming || previousCast, replay = false, preloaded, skipCameraReview = replay) {
    const query = inspect.parse(args);
    const files = preloaded?.files ?? localSources(query.episode);
    const file = join(files.directory, 'scenes.js');
    const { win: board, sha256: boardSha256 } = preloaded ?? readBoard(file, files.read(file));
    if (!previousPrompt && !replay) {
        verifyActionReceipts(board);
        verifyActionBoard(board);
    }
    const story = board.STORY;
    const cards = board.SCENES, scenes = board.STRUCTURE?.scenes ?? [];
    if (!scenes.length || !cards.length)
        throw new Error('flow_board_empty: provide a storyboard with scenes and shots');
    if (cards.some(c => !c.id) || new Set(cards.map(c => c.id)).size !== cards.length ||
        new Set(scenes.map(s => s.no)).size !== scenes.length)
        throw new Error('flow_unit_ambiguous');
    const state = files.optional(join(files.base, '.work/video-routing/state.json'));
    if (state && (state.version !== 1 || !state.jobs || Array.isArray(state.jobs) || typeof state.jobs !== 'object'))
        throw new Error('flow_state_unsupported: cannot infer legacy units from this routing store');
    const parts = load('../../skills/storyboard/references/scene-parts.js');
    const video = load('../../skills/storyboard/references/shot-video.js');
    const { suppliedFootage } = load('../../skills/storyboard/references/render-routing.js');
    const shotBoard = video.isShotVideo(board);
    const historical = legacy || replay || replayTiming || previousPrompt || !!preloaded?.previousFraming;
    const previousDepth = previousPrompt || replay || !!preloaded?.previousDepth;
    const inputsFor = flowInputs(files, board, localBlocking, previousCast, legacy, replay, preloaded?.previousAssets, previousDepth, preloaded?.binding);
    const snapshot = files.optional(join(files.base, '.work/model-settings.json'));
    const savedSpeechEngine = snapshot?.config?.models?.speech?.engine ?? null;
    let plans = [];
    try {
        plans = boardCameraDirections(board).cameraParts;
    }
    catch { /* Report per affected prompt. */ }
    let edit = [];
    try {
        edit = load('../../skills/produce/references/edit-plan.js').preview(board);
    }
    catch { /* Leave handles unknown. */ }
    // For an individual take, the outgoing handle depends on the next join.
    // Only use a local window with both neighbours present and the next join in this scene.
    if (!edit.length && shotBoard && query.part && query.sceneNo) {
        const i = cards.findIndex(c => c.id === query.part && c.scene === query.sceneNo);
        const window = cards.slice(i - 1, i + 2);
        if (i > 0 && window.length === 3 && window[2].scene === query.sceneNo && window.every(c => !['broll', 'outro'].includes(c.type))) {
            try {
                const rows = load('../../skills/produce/references/edit-plan.js').preview({ ...board, SCENES: window });
                if (rows[1]?.card === 1)
                    edit = [{ card: i, handle: rows[1].handle }];
            }
            catch { /* Keep the take blocked if either join is unresolved. */ }
        }
    }
    const units = [];
    for (const scene of scenes) {
        if (query.sceneNo !== undefined && query.sceneNo !== scene.no)
            continue;
        const members = cards.filter(c => c.scene === scene.no);
        const grouping = state?.shotGroups?.[scene.no];
        const groups = parts.sceneUnits(board, scene, members, grouping);
        if (!groups.length)
            groups.push({ shotIds: members.map(c => c.id) });
        for (const { key: part, shotIds } of groups) {
            if (query.part && part !== query.part && !shotIds.includes(query.part))
                continue;
            const blockers = new Set();
            const originals = members.filter(c => shotIds.includes(c.id));
            if (!previousPrompt && originals.some(c => video.isGeneratedShot(scene, c) && !readyIntent(c, scene)))
                blockers.add('viewer_intent_required');
            if (!historical && !preloaded?.recovering && actingFindings(originals).length)
                blockers.add(actingRequired);
            const base = { sceneNo: scene.no, part, takeKey: parts.takeKey(scene.no, part), shotIds,
                sourceIds: originals.flatMap(c => shotComposition().sourceIds(c)), beatKeys: originals.flatMap(c => shotComposition().keys(c)) };
            if (grouping?.groups.some(g => g.key === part))
                blockers.add('h3_group_unsupported');
            if (originals.length !== 1)
                blockers.add(originals.length ? 'multiple_cards_unsupported' : 'shot_required');
            const mode = board.PRODUCTION?.mode;
            if (['no_video', 'stills_only'].includes(mode ?? '') || originals.some(c => !video.isGeneratedShot(scene, c) ||
                suppliedFootage(c) || c.visual?.reuse))
                blockers.add('no_video');
            const card = originals[0];
            if (originals.length !== 1) {
                // Preserve the production unit. Inspect its member sources without
                // inventing a new prompt or changing any saved call boundaries.
                const shots = originals.map(c => {
                    const issues = new Set();
                    checkMedia(c, scene, issues);
                    if (!historical && requiredFrameIssue(board, scene, c))
                        issues.add('moment_coverage_conflict');
                    const turns = turnsFor(c, scene, issues, previousPrompt);
                    const sources = inputsFor(c, scene, shotBoard, turns.map(t => t.speaker ?? ''), issues);
                    checkVoiceInputs(sources.inputs, issues);
                    const camera = plans.find(p => p.sceneNo === scene.no && p.part === c.id);
                    if (!legacy && shotBoard && staleShotPrompt(board, scene.no, c.id))
                        issues.add('shot_prompt_stale');
                    const sceneCardsForLight = cards.filter(row => row.scene === scene.no);
                    const prompt = shotBoard ? previewPrompt(c, scene, c.videoDirection?.prompt ?? '', camera, sources.inputs, turns, issues, localBlocking, legacy, replayTiming, previousPrompt, replay, previousDepth, historical, sceneCardsForLight) : null;
                    let length = null;
                    try {
                        length = timing(c, scene, story?.language, edit.find(e => cards[e.card] === c)?.handle, true, issues);
                    }
                    catch (e) {
                        issues.add(code(e, 'performance_invalid'));
                    }
                    return { shotId: c.id, ...sources, turns, length, prompt, blockers: [...issues] };
                });
                units.push({ ...base, shots, blockers: [...blockers] });
                continue;
            }
            let owner = scene;
            if (part && !shotBoard) {
                const view = parts.partView(board, scene.no, part);
                owner = view.STRUCTURE.scenes.find(s => s.no === scene.no);
            }
            const direction = shotBoard ? card.videoDirection : owner.videoDirection;
            if (shotBoard) {
                const problem = video.unstatedCall(card);
                if (problem)
                    blockers.add(problem.split(':')[0]);
                if (!legacy && staleShotPrompt(board, scene.no, card.id))
                    blockers.add('shot_prompt_stale');
            }
            checkMedia(card, owner, blockers);
            const turns = turnsFor(card, owner, blockers, previousPrompt);
            const { inputs, linkedProps, heights } = inputsFor(card, owner, shotBoard, turns.map(t => t.speaker ?? ''), blockers);
            checkVoiceInputs(inputs, blockers);
            const extra = inputs.some(i => !['start', 'end', 'voice'].includes(i.role));
            if (extra)
                blockers.add('exact_start_extra_inputs');
            if (inputs.some(i => i.role === 'end'))
                blockers.add('pilot_end_unsupported');
            const handle = edit.find(e => cards[e.card] === card)?.handle;
            let length = null;
            try {
                length = timing(card, owner, story?.language, handle, shotBoard, blockers);
            }
            catch (e) {
                blockers.add(code(e, 'performance_invalid'));
            }
            if (story?.shotVideoVersion === 2) {
                try {
                    const validation = length?.source === 'empty' && length.pilot?.seconds ?
                        { ...board, SCENES: cards.map(c => c === card ? { ...c, duration: length.pilot.seconds } : c) } : board;
                    checkShotRun(validation, scene.no, card.id, undefined, historical);
                }
                catch (e) {
                    const issue = code(e, 'shot_run_invalid');
                    // The original inspection hash includes the entire unchanged board and every blocker.
                    if (!replayTiming || issue !== 'action_cue_timed')
                        blockers.add(issue);
                }
            }
            const plan = plans.find(p => p.sceneNo === scene.no && p.part === part);
            if (!previousPrompt && !replay && actionResidual(owner, card.id)) {
                if (card.moments?.some(m => m.pictureNeed === 'required') && inputs.filter(i => i.role === 'guide').length > 4)
                    blockers.add('action_story_images_capacity');
                for (const m of card.moments ?? [])
                    if (m.pictureNeed === 'required' &&
                        !inputs.some(i => i.role === 'guide' && i.source && !i.problem && Array.isArray(i.detail?.momentIds) && i.detail.momentIds.includes(m.id)))
                        blockers.add('action_delivery_missing');
            }
            const sceneCardsForLight = cards.filter(row => row.scene === scene.no);
            const prompt = previewPrompt(card, owner, direction?.prompt ?? '', plan, inputs, turns, blockers, localBlocking, legacy, replayTiming, previousPrompt, replay, previousDepth, historical, sceneCardsForLight);
            if (prompt && heights.length > 1) {
                const text = 'Scale reference: ' + heights.map(h => h.id + ' ' + h.cm + ' cm').join(', ') +
                    '. Let perspective shift naturally with lunges, closing distance and posture.';
                prompt.nodes.push({ kind: 'text', text: '\n' + text });
                prompt.rendered = prompt.rendered + '\n' + text;
            }
            const issue = !legacy && actionDraftIssue(card, owner, direction?.prompt ?? '');
            if (issue)
                blockers.add(issue.split(':')[0]);
            const authoredAction = !legacy &&
                !load('../../skills/storyboard/references/action-exchanges.js').actionLead(owner, [card]);
            const basis = replayTiming && card.moments?.[0]?.actionCue?.basisSeconds;
            const detail = { ...base, ...(authoredAction ? { authoredAction } : {}), ...(issue ? { actionDraftIssue: issue } : {}), ...(basis ? { actionBasis: basis } : {}), openingRequirement: 'exact_start', operation: 'frames',
                requiresIngredients: extra || !!turns.length, inputs, linkedProps, turns, length, prompt,
                sound: { audioSource: card.sound?.audioSource, diegetic: card.sound?.diegetic, opening: card.openingSound },
                blockers: [...blockers] };
            units.push({ ...detail, previewSha256: digest([boardSha256, detail]) });
        }
    }
    if (!units.length)
        throw new Error('flow_unit_unknown: choose a saved scene and part');
    const aliases = new Map();
    for (const unit of units)
        for (const item of 'shots' in unit ? unit.shots : [unit]) {
            for (const input of item.inputs) {
                if (!input.alias || !input.source)
                    continue;
                const { sha256 } = input.source;
                const entry = aliases.get(input.alias) ?? { alias: input.alias, sha256, uses: 0 };
                if (entry.sha256 !== sha256)
                    throw new Error('flow_alias_collision');
                entry.uses++;
                aliases.set(entry.alias, entry);
            }
        }
    const requiredCharacters = episodeCast(files, board);
    const cameraReviews = [];
    if (!skipCameraReview) {
        const mode = board.PRODUCTION?.mode;
        const reviewScenes = new Set();
        if (!['no_video', 'stills_only'].includes(mode ?? '')) {
            for (const unit of units) {
                const scene = scenes.find(s => s.no === unit.sceneNo);
                const members = cards.filter(c => unit.shotIds.includes(c.id));
                if (members.some(c => video.isGeneratedShot(scene, c) && !suppliedFootage(c) && !c.visual?.reuse))
                    reviewScenes.add(unit.sceneNo);
            }
        }
        const camera = cameraReadinessSnapshot(files.base, board, files.channel, boardSha256);
        for (const sceneNo of reviewScenes) {
            const ids = units.filter(unit => unit.sceneNo === sceneNo).flatMap(unit => unit.shotIds);
            const shotId = shotBoard && query.part && ids.length === 1 ? ids[0] : undefined;
            cameraReviews.push(cameraStatusSummary(camera, files.base, sceneNo, shotBoard ? ids : [], shotId));
        }
    }
    const assetIssues = skipCameraReview || preloaded ? [] :
        assetCoverage(board, files.directory, units.flatMap(unit => unit.shotIds)).reports.filter(row => row.issues.length);
    const cameraReviewRequired = cameraReviews.some(r => r.recheckShotIds ? r.recheckShotIds.length > 0 :
        r.status !== 'ready' || r.shotOverrides?.some(o => o.status !== 'ready'));
    return { engine: 'google-flow', action: 'inspect', channel: basename(files.channel), boardSha256,
        executable: false, videoSubmitted: false, quote: null, profile: null,
        savedSpeechEngine, images: [...aliases.values()], requiredCharacters, inspectionSha256: digest([boardSha256, savedSpeechEngine, units]),
        ...(assetIssues.length ? { assetIssues } : {}),
        ...(cameraReviews.length ? { cameraReviews } : {}),
        requiredSound: { audioSource: 'video', speechEngine: 'none' },
        blockers: ['policy_blocked', 'account_unqualified', 'rights_pending', 'editor_unverified', 'audio_instructions_unverified',
            ...(savedSpeechEngine === 'none' ? [] : ['speech_engine_unverified']),
            ...(requiredCharacters.length ? ['character_registration_required'] : []),
            ...(assetIssues.length ? ['asset_coverage_required'] : []),
            ...(cameraReviewRequired ? ['camera_review_required'] : [])],
        requires: ['owner_route_exception', 'private_project_binding',
            ...(requiredCharacters.length ? ['character_registration'] : []),
            ...(cameraReviewRequired ? ['camera_review'] : []),
            'transfer_consent', 'verified_price', 'generation_approval'],
        pictureInputs: { frames: pictureInputs('google_flow_frames'), ingredients: pictureInputs('google_flow_ingredients') },
        fixtureOnly: { operation: 'frames', fps: pilot.fps, seconds: 4, outputFps: 30 }, units };
}
/** Keep the in-process inspection intact. Only shorten the reply sent to the host. */
export function inspectFlow(args) {
    const query = parseInput(inspect, args);
    const report = prepareFlow(query);
    if (query.detail !== 'summary')
        return report;
    const { images, units, requiredCharacters, cameraReviews, assetIssues, ...rest } = report;
    return { ...rest, detail: 'summary', imageCount: images.length,
        assetIssues: assetIssues?.map(({ id, issues }) => ({ id, issues })),
        requiredCharacters: requiredCharacters.map(({ owner, problem }) => ({ owner, problem })),
        cameraReviews: cameraReviews?.map(({ sceneNo, status, shotId, recheckShotIds, shotOverrides }) => ({ sceneNo, status, shotId, recheckShotIds,
            shotOverrides: shotOverrides?.map(({ shotId, status }) => ({ shotId, status })) })),
        units: units.map(unit => {
            const rows = 'shots' in unit ? unit.shots : [unit];
            return { sceneNo: unit.sceneNo, part: unit.part, shotIds: unit.shotIds,
                seconds: 'length' in unit ? unit.length?.requestedSeconds : undefined,
                requiresIngredients: 'requiresIngredients' in unit ? unit.requiresIngredients : undefined,
                blockers: [...new Set([...unit.blockers, ...rows.flatMap(r => r.blockers)])],
                problems: rows.flatMap(r => r.inputs.filter(i => i.problem).map(({ role, owner, problem }) => ({ role, owner, problem }))) };
        }) };
}
