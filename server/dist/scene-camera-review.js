import { requiredRead } from './frame-evidence.js';
import { shotCameraWorkSchema } from './msr-opening.js';
import { buildBoardDirectingContext, isPhotographicShot, readBoardCycleGroups, sceneShotKeys } from './directing-context.js';
import { resolveSequenceDirecting } from './directing-resolver.js';
import { readyIntent, compareShotDirection, compareShotLighting, effectiveShotDirection, effectiveShotLightingSnapshot, hasIntentionalHoldMotif, sameCameraSetup, sameIntentMeaning, validIntentMeaning } from './viewer-intent.js';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve, sep } from 'node:path';
import { z } from 'zod';
import { replaceBoardFile, routingHash } from './routing-files.js';
import { imageProjection } from './shot-image-direction.js';
import { pictureOpening, sceneImageDirection, startImageBasis } from './shot-image-basis.js';
import { placedJoinAudio } from './opening-review.js';
import { checkForBackgroundPeople } from './background-action.js';
import { actionQuotation, checkNativeTurns, onScreenInscription, quotedSegments } from './prompt-language.js';
import { composedWordsIssue, landingIssues, observedReadIssues, observedReadsSchema, playbackNotes, selectedSourceMatches } from './shot-composition.js';
import { withoutShotClocks } from './scene-prompt.js';
import { cameraDetailConflict, cameraDrift, cameraPromptSections, rackTiming, resolvedDirection, sceneCameraMoves, sceneTurnDirection } from './video-prompt.js';
const load = createRequire(import.meta.url);
const text = z.string().trim().min(1);
const conflictResolution = z.object({
    code: text.describe('Exact conflict code from packet.unresolvedConflicts on this shot.'),
    momentId: text.optional().describe('Copy the momentId for each moment conflict. Give each conflicting moment its own resolution.'),
    justification: text.describe('Specific visual reason this staging preserves readability and emotional intent without revising the board.'),
}).strict();
const assessment = z.object({ shotIds: z.array(text).min(1), observation: text, alternative: text, reason: text,
    lightingObservation: text.optional().describe('Optional observed lighting direction, face shadow side, rim separation, eye catchlight and background falloff.'),
    modelDiscretion: z.literal(true).optional().describe('For one legacy shot without a camera decision, explicitly leave its camera to the model and explain why.'),
    conflictResolutions: z.array(conflictResolution).min(1).optional().describe('Required per unresolved conflict on this shot before recording ready without revising the board.'),
    attention: z.object({
        first: text.describe('What drew your eye first in the frame, or in the planned crop before pictures exist. Write it before reading feel, info or why.'),
        change: text.describe('What looks different just before and just after the trigger, and on whom or what.'),
        rival: text.describe('The strongest competing face, object or action, with its size when measured, and why it loses. Record needs_changes when it wins.'),
        spaceRead: text.optional().describe('Optional emotional space check: how negative space, lead room, headroom or foreground framing shapes feeling vs a flat centered CCTV/passport frame.'),
        lightingObservation: text.optional().describe('Optional lighting check: directional key/backlight, facial shadow modeling, eye catchlight and background falloff vs flat front lighting.'),
    }).strict().optional().describe('Required on a shot-video v2 board for each photographic shot this review approves, in a row of its own.'),
}).strict();
export const cameraAssessment = z.object({
    reviewer: text, independent: z.literal(true), verdict: z.enum(['ready', 'needs_changes']), assessments: z.array(assessment).min(1),
    corrections: text.optional().describe('How the current scene resolves the previous open review.'),
    openShotIds: z.array(text).min(1).optional().describe('For needs_changes on a whole scene of a shot-video board, every shot that has to change. The other shots keep their own approval when their single-shot rows pass the ready checks. Omit it when the finding is about the scene as a whole.'),
}).strict();
const pictureEvidence = z.record(z.object({ path: text, sha256: z.string().nullable() }));
const shotDirectionSnapshotSchema = z.object({
    feel: z.string().optional(),
    info: z.string().optional(),
    size: z.string().optional(),
    angle: z.string(),
    rollDeg: z.number().optional(),
    cameraTechnique: z.string().optional(),
    cameraTarget: z.string().optional(),
    cameraPath: z.string().optional(),
    cameraEnd: z.string().optional(),
    depthMode: z.string().optional(),
    focusTarget: z.string().optional(),
    rackFocus: z.string().optional(),
    viewMode: z.string().optional(),
    viewPerspective: z.string().optional(),
    viewPerspectiveDetail: z.string().optional(),
    viewSubject: z.string().optional(),
    viewSubjectId: z.string().optional(),
    viewViewerId: z.string().optional(),
    viewTarget: z.string().optional(),
    azimuth: z.number().optional(),
    landing: z.string().optional(),
    closingSize: z.string().optional(),
    closingSubject: z.string().optional(),
    cutRole: z.string().optional(),
    framingBalance: z.string().optional(),
    framingHorizontal: z.string().optional(),
    framingLeadRoom: z.string().optional(),
    framingHeadroom: z.string().optional(),
    framingForeground: z.string().optional(),
    light: z.string().optional(),
    lightingMode: z.string().optional(),
    lightingKey: z.string().optional(),
    lightingContrast: z.string().optional(),
    lightingFaceExposure: z.string().optional(),
    lightingEyeLight: z.string().optional(),
    lightingBackgroundFalloff: z.string().optional(),
}).strict();
const receiptSchema = cameraAssessment.extend({
    directionRevision: z.string().optional(), pictures: pictureEvidence.optional(),
    shotDirections: z.record(shotDirectionSnapshotSchema).optional(),
    rejectedShots: z.record(z.string().regex(/^[a-f0-9]{64}$/)).optional(),
    approvedBaseline: z.record(shotDirectionSnapshotSchema).optional(),
    // Says where a later board differs. An unknown version is ignored, never an approval or a refusal.
    // Newer fields live here too: an installed build that does not know them still reads the receipt.
    diagnostics: z.object({ version: z.number().int(), shared: z.string(), shots: z.record(z.string()),
        // Evidence for each shot this reading approved, or rejected by name in openShotIds.
        scoped: z.record(z.object({ revision: z.string(), pictures: pictureEvidence })).optional(),
        openShotIds: z.array(z.string()).optional() }).passthrough().optional(),
    version: z.literal(1), sceneNo: z.number().int().positive(), revision: z.string().regex(/^[a-f0-9]{64}$/), reviewedAt: z.string(),
    correctedRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const MAX_EVIDENCE_BYTES = 64 * 1024 * 1024;
function readBoundedBytes(file, confineRoot) {
    if (confineRoot) {
        const root = realpathSync.native(confineRoot);
        let real;
        try {
            real = realpathSync.native(file);
        }
        catch (err) {
            if (err.code === 'ENOENT')
                return null;
            throw err;
        }
        if (!real.startsWith(root + sep))
            throw new Error('camera_review_evidence_outside_channel: ' + file);
        const fd = openSync(real, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
            const st = fstatSync(fd);
            if (!st.isFile() || st.size > MAX_EVIDENCE_BYTES)
                throw new Error('camera_review_evidence_invalid: ' + file);
            return readFileSync(fd);
        }
        finally {
            closeSync(fd);
        }
    }
    const st = statSync(file, { throwIfNoEntry: false });
    if (!st?.isFile())
        return null;
    return readFileSync(file);
}
const receiptFile = (episode, sceneNo, shotId) => join(episode, '.work', 'scene-camera-reviews', sceneNo + (shotId ? '-' + shotId : '') + '.json');
function receiptAt(episode, sceneNo, confineRoot, shotId) {
    if (shotId !== undefined && !/^s[0-9]{4,}$/.test(shotId))
        throw Error('camera_review_scope: invalid shot ID');
    const file = receiptFile(episode, sceneNo, shotId);
    const raw = readBoundedBytes(file, confineRoot);
    if (raw === null)
        return { file, hash: null, record: null };
    const record = receiptSchema.parse(JSON.parse(raw.toString('utf8')));
    if (record.sceneNo !== sceneNo)
        throw new Error('camera_review_invalid: unexpected scene in ' + file);
    return { file, hash: createHash('sha256').update(raw).digest('hex'), record };
}
/** Keep the director's setups and locked turns intact when a saved prompt is replaced. */
/** A scene whose camera the board directs: scene rows keyed to its picture beats, or on a shot-video board each shot's own camera work. */
const directsCamera = (scene, cards) => Array.isArray(scene.directionDefaults?.cameraMoves) || cards.some(card => card.shot?.cameraWork);
export function assertCameraPrompt(scene, cards, prompt, part = 'A', localized = false) {
    if (!directsCamera(scene, cards))
        return;
    const groups = load('../../skills/storyboard/references/scene-parts.js').sceneParts(scene, cards);
    const ids = groups.find(group => group.letter === part)?.shotIds;
    const members = ids ? cards.filter(card => card.id && ids.includes(card.id)) : cards;
    assertCameraParagraphs(scene, members, prompt, localized);
}
const actionSentences = (card) => {
    const { before, action, after } = (card.shot?.videoDesign ?? {});
    return [before, action, after, ...(card.moments ?? []).flatMap(moment => [moment.visible, moment.actionCue?.response, moment.actionCue?.consequence])]
        .filter((words) => typeof words === 'string' && !!words);
};
/** Words the viewer reads: named on their object, or declared in visibleText and quoted by a board sentence copied whole. */
function letteringIn(prompt, cards) {
    const copies = cards.flatMap(card => card.shot?.visibleText?.length ? actionSentences(card).flatMap(sentence => {
        const starts = [];
        for (let at = prompt.indexOf(sentence); at >= 0; at = prompt.indexOf(sentence, at + 1))
            starts.push(at);
        return starts.map(start => ({ start, end: start + sentence.length, shown: card.shot.visibleText }));
    }) : []);
    return (quote) => {
        const lead = prompt.slice(0, quote.index);
        return onScreenInscription(lead) || actionQuotation(lead) || copies.some(({ start, end, shown }) => quote.index >= start && quote.index + quote[0].length <= end && shown.includes(quote[0].slice(1, -1)));
    };
}
/** The shot as a check reads it that must not take the author's word for what is lettering. */
export function undeclared(card) {
    return card.shot?.visibleText ? { ...card, shot: { ...card.shot, visibleText: undefined } } : card;
}
/** Quotations that a later step would read as speech, reported while the shot is still being written. */
export function unplacedLettering(card) {
    const quotes = (words, placed = () => false) => typeof words === 'string'
        ? [...quotedSegments(words)].filter(quote => !placed(quote)).map(quote => quote[0].slice(1, -1)) : [];
    const { cue, target, path, end } = (card.shot?.cameraWork ?? {});
    const closing = card.shot?.videoDesign?.after;
    return {
        // video_plan reads a quotation here as speech, a cue taken from a line included.
        camera: [...new Set([cue, target, path, end, card.shot?.landing?.subject, card.shot?.landing?.crop].flatMap(words => quotes(words)))],
        action: [...new Set(actionSentences(card).map(sentence => sentence === closing ? 'End on ' + sentence : sentence)
                .flatMap(sentence => quotes(sentence, letteringIn(sentence, [card]))))],
    };
}
/** Compare the physical instructions that will reach each setup, before a provider assigns picture slots. */
export function cameraDirectionProblem(scene, card, words, incoming = false, shared = false) {
    const row = resolvedDirection(scene, [card]).shots[0].camera;
    if (!row?.planned || !words.trim())
        return;
    const stage = words.replace(/"[^"]*"|“[^”]*”|「[^」]*」/gu, ' ').trim();
    const directions = incoming ? stage.replace(/^(?:(?:hard |match )?cut (?:to|back to)|reverse (?:angle on|to))\s+/i, '') : stage;
    const { cutsWithinMove, cameraSetup } = load('../../skills/storyboard/references/scene-direction.js');
    if (cameraDetailConflict(directions, cameraSetup(card, row), shared))
        return 'scene_camera_conflict: ' + card.id + ' conflicts with the speed or subject at the landing.';
    if (cameraDrift(directions, row.value) === 'contradicted' || row.route &&
        (/(?:^|[.!?]\s*)(?:remain|stay) (?:fixed|locked|static)\b/i.test(directions) || cutsWithinMove(directions)))
        return 'scene_camera_conflict: ' + card.id + ' needs one setup following its scene camera plan. Put an edit at a shot boundary.';
}
export function takeCameraProblems(scene, members, direction) {
    if (!directsCamera(scene, members))
        return [];
    const issues = [];
    let start = 0;
    for (const group of direction?.referenceContinuity?.groups ?? []) {
        for (const card of members.slice(start, group.throughCard)) {
            const problem = cameraDirectionProblem(scene, card, group.action);
            if (problem)
                issues.push(problem);
        }
        start = group.throughCard;
    }
    for (const [index, card] of members.entries()) {
        const route = resolvedDirection(scene, [card]).shots[0].camera?.route;
        const design = card.shot?.videoDesign;
        const source = card.visual?.video?.promptSource;
        const continuity = direction?.referenceContinuity;
        const actions = Array.isArray(card.performance) ? card.performance.filter(beat => beat?.kind === 'action') : [];
        const cues = [route?.path, route?.end, direction?.camera, direction?.action, direction?.h3Pacing?.brief,
            continuity?.bridge, index === 0 && continuity?.opening, index === members.length - 1 && continuity?.closing,
            card.timeline?.action, design?.before, design?.action, design?.after, source?.action, source?.end, card.visual?.action,
            ...actions.map(beat => beat.videoDirection)];
        for (const cue of cues)
            if (typeof cue === 'string') {
                const problem = cameraDirectionProblem(scene, card, cue);
                if (problem)
                    issues.push(problem);
            }
    }
    return [...new Set(issues)];
}
export function assertCameraParagraphs(scene, members, prompt, localized = false) {
    if (!directsCamera(scene, members))
        return;
    const sections = cameraPromptSections(prompt, members.length, false, true);
    if (!sections)
        throw new Error('scene_camera_scope: write one numbered shot paragraph per setup in this part. Keep waypoints within that paragraph.');
    const { orderedSpeech } = load('../../skills/storyboard/references/scene-direction.js');
    const turns = members.map(card => orderedSpeech(card).filter(line => line.tts?.trim()));
    const lines = turns.map(group => group.map(line => line.tts.trim()));
    const script = lines.flat();
    if (members.some(card => card.moments?.length) && /\{[\w-]+\.voice\} guides speaker|in the voice of \{[\w-]+\.voice\}/i.test(prompt)) {
        checkNativeTurns(prompt, turns.flat().map(line => ({ ...line,
            actingCue: withoutShotClocks(sceneTurnDirection(line.acting, line.tts, localized), script).trim()
        })));
    }
    function spokenWords(words, cards) {
        const lettering = letteringIn(words, cards);
        return [...quotedSegments(words, script)].filter(quote => !lettering(quote)).map(quote => quote[0].slice(1, -1));
    }
    const read = spokenWords(prompt, members);
    if (JSON.stringify(read) !== JSON.stringify(script)) {
        const extra = [...new Set(read.filter(words => !script.includes(words)))];
        throw new Error('scene_camera_speech: quote only the approved spoken turns, once in order. Identify any quoted lettering on its visible object.' +
            (extra.length ? ' Read as speech: ' + extra.map(words => '"' + words + '"').join(', ') + '. If the viewer reads these words on an object, list them in shot_prompt.visibleText and save the promptTemplate of video_plan unchanged.' : ''));
    }
    for (const [i, words] of sections.entries()) {
        const card = members[i];
        const preamble = prompt.split(/^\s*(?:\[Shot \d+\]|Shot \d+:)/im)[0];
        const problem = cameraDirectionProblem(scene, card, words, true) || (preamble !== prompt && cameraDirectionProblem(scene, card, preamble, false, members.length > 1));
        if (problem)
            throw new Error(problem);
        for (const token of words.matchAll(/\{([^{}]+)\.image\}/gu)) {
            const source = members.find(other => other.id !== card.id &&
                other.visual?.guideFrames?.some((guide, index) => guide.cameraAnchor && token[1] === other.id + '-guide-' + (index + 1)));
            if (source)
                throw new Error('scene_camera_anchor_owner: ' + card.id + ' names a camera anchor belonging to ' + source.id + '. Use the guides for this setup.');
        }
        const occurrences = spokenWords(words, [card]);
        if (JSON.stringify(occurrences) !== JSON.stringify(lines[i]))
            throw new Error('scene_camera_speech: ' + members[i].id + ' must contain each original spoken turn once, in order and in quotes.');
    }
}
/** Why a saved draft reads as speech once nobody vouches for its lettering. Read it as saved: planning strips times and background lines. */
export function draftSpeechRefusal(scene, members, draft) {
    try {
        assertCameraParagraphs(scene, members.map(undeclared), draft);
    }
    catch (error) {
        if (error.message.startsWith('scene_camera_speech'))
            return error;
    }
}
function cameraCoverage(board, scene, cards) {
    const parts = new Map(scene?.parts?.map(part => [part.from, part]));
    // On a shot-video board a shot is decided once it states its own camera work; no scene rule decides for it.
    const shotOwned = load('../../skills/storyboard/references/shot-video.js').isShotVideo(board);
    const isV2 = load('../../skills/storyboard/references/shot-moments.js').composed(board);
    const hasMove = (value) => typeof value === 'string' &&
        (/^(?:hold|fixed|static|locked(?:[- ]off)?)[.!]?$/i.test(value.trim()) || sceneCameraMoves(value).length > 0);
    let partCamera = scene?.videoDirection?.camera;
    const unresolvedShotIds = cards.flatMap((card, index) => {
        const part = card.id && parts.get(card.id);
        if (part)
            partCamera = part.videoDirection?.camera ?? scene?.videoDirection?.camera;
        // On v2 boards the scene route owns the shot, as it does when saving viewer intent.
        if (isV2 && !isPhotographicShot(scene, card))
            return [];
        const mode = (isV2 ? scene?.render?.mode : undefined) ?? card.shot?.render?.mode;
        if (mode && mode !== 'generated_video' && mode !== 'still_camera')
            return [];
        const camera = resolvedDirection(scene, [card]).shots[0]?.camera;
        const still = card.shot?.render?.camera;
        // A scene that sets cameraRest "unset" has decided to leave its unlisted beats to the model.
        const decided = mode === 'still_camera' ? !!still?.effect : shotOwned ? !!load('../../skills/storyboard/references/scene-direction.js').statedCameraWork(card) :
            camera?.id || load('../../skills/storyboard/references/scene-direction.js').cameraState(scene, card) === 'unset' || hasMove(card.visual?.camera?.movement) || hasMove(partCamera) ||
                hasMove(scene?.directionDefaults?.cameraPolicy) || hasMove(card.visual?.camera?.path) || hasMove(card.timeline?.framing);
        return decided ? [] : [card.id ?? 'shot-' + (index + 1)];
    });
    const routeProblems = load('../../skills/storyboard/references/scene-direction.js').cameraPlanProblems(scene, cards, true, (board.STORY?.sceneCameraVersion ?? 0) >= 1);
    // Each shot of a shot-video board is its own take: its action is read against its own camera work.
    if (shotOwned && scene)
        for (const card of cards)
            routeProblems.push(...takeCameraProblems(scene, [load('../../skills/storyboard/references/shot-video.js').callCard(card)]));
    else if (scene?.directionDefaults?.cameraMoves) {
        const parts = load('../../skills/storyboard/references/scene-parts.js').sceneParts(scene, cards);
        for (const [index, take] of [scene, ...scene.parts ?? []].entries()) {
            const ids = parts[index]?.shotIds;
            const scoped = ids ? cards.filter(card => card.id && ids.includes(card.id)) : cards;
            routeProblems.push(...takeCameraProblems(scene, scoped, take.videoDirection));
        }
    }
    return { unresolvedShotIds, ...(routeProblems.length ? { routeProblems } : {}), ...(shotOwned ? { shotOwned } : {}),
        allowsModelDiscretion: !shotOwned && board.STORY?.shotBoundaryVersion === undefined };
}
function missingCameraDecisions(coverage, review) {
    const delegated = new Set(review.assessments.filter(row => coverage.allowsModelDiscretion &&
        row.modelDiscretion && row.shotIds.length === 1).map(row => row.shotIds[0]));
    return coverage.unresolvedShotIds.filter(id => !delegated.has(id));
}
const cameraDecisionRequired = (coverage, ids) => 'camera_review_direction_missing: ' + (coverage.shotOwned
    ? 'state the camera work of ' + ids.join(', ') + ' with shot_icons move. A held frame is camera.static with its reason.'
    : 'choose a camera move, a deliberate hold or an applicable scene or part camera policy for ' +
        ids.join(', ') + (coverage.allowsModelDiscretion ? '. To leave a legacy shot to the model, explain that decision in its own assessment with modelDiscretion:true.' : '.'));
/** What the board must fix before any reader could record ready. Conflicts a reader may justify stay out, and an empty list approves nothing. */
export function cameraBlockers({ cameraCoverage: coverage, unresolvedConflicts = [] }) {
    return [...new Set([...coverage.routeProblems ?? [],
            ...(!coverage.allowsModelDiscretion && coverage.unresolvedShotIds.length ? [cameraDecisionRequired(coverage, coverage.unresolvedShotIds)] : []),
            ...unresolvedConflicts.flatMap(conflict => {
                if (conflict.code === 'staged_ensemble_repeat')
                    return [`camera_review_conflict_unresolved: ${conflict.shotId} ${conflict.message} Revise the staging or document an intentional visual callback in the shot direction before approval.`];
                if (conflict.code === 'moment_coverage_conflict' && conflict.requiresRead)
                    return [`camera_review_conflict_unresolved: ${conflict.shotId}/${conflict.momentId ?? 'moment'} has requiresRead:true or a timed required picture while moment_coverage_conflict remains open (${conflict.message}). Revise size, cameraWork or landing on the board before recording ready.`];
                return [];
            })])];
}
// Bind the compositions a reviewer could inspect. Newly generated pictures can fill empty
// slots; replacing or removing an already reviewed picture requires another review.
function registeredPictures(episode, scene, cards, nextOpening, nextScene, confineRoot) {
    const pictures = {};
    const digests = new Map();
    function add(slot, path) {
        if (typeof path !== 'string' || !path)
            return;
        if (confineRoot && /^(?:[a-z]+:|\/\/)/i.test(path))
            throw new Error('camera_review_evidence_outside_channel: ' + path);
        const file = resolve(episode, 'storyboard', path);
        if (!digests.has(file)) {
            const bytes = readBoundedBytes(file, confineRoot);
            digests.set(file, bytes ? createHash('sha256').update(bytes).digest('hex') : null);
        }
        pictures[slot] = { path, sha256: digests.get(file) };
    }
    const { framePlan } = load('../../skills/storyboard/references/render-routing.js');
    function compositions(prefix, card) {
        const refs = card.visual?.references;
        if (Array.isArray(refs))
            for (const ref of refs) {
                if (ref?.role === 'composition' && ['both', 'video'].includes(ref.use))
                    add(prefix + '-composition-' + ref.id, ref.path);
            }
    }
    if (nextOpening) {
        add('next-scene-start', nextScene?.frames?.start);
        add('next-shot-reference', nextOpening.referenceImage);
        add('next-shot-start', framePlan(nextOpening).start);
        nextOpening.visual?.guideFrames?.forEach((guide, i) => add('next-shot-guide-' + i, guide.path));
        add('next-shot-start-pin', nextOpening.timeline?.images?.find(pin => pin.role === 'start')?.path);
        compositions('next-shot', nextOpening);
    }
    for (const [i, take] of (scene ? [scene, ...scene.parts ?? []] : []).entries()) {
        add('take-' + i + '-start', take.frames?.start);
        add('take-' + i + '-end', take.frames?.end);
    }
    for (const [i, card] of cards.entries()) {
        const id = card.id ?? 'shot-' + (i + 1);
        const frames = card.visual?.frames;
        add(id + '-start', frames?.start);
        add(id + '-end', frames?.end);
        add(id + '-reference', card.referenceImage);
        card.visual?.guideFrames?.forEach((guide, index) => add(id + '-guide-' + index, guide.path));
        card.timeline?.images?.forEach((image, index) => add(id + '-pin-' + index, image.path));
        compositions(id, card);
    }
    return pictures;
}
function sceneDirectionSnapshots(scene, cards) {
    const entries = {};
    cards.forEach((card, i) => {
        entries[card.id ?? 'shot-' + (i + 1)] = effectiveShotDirection(scene, card);
    });
    return entries;
}
// Every scene consults the same joins, geography, cycles and surrounding camera setups.
export function cameraContext(episode, board, confineRoot) {
    const contract = load('../../skills/storyboard/references/structure-contract.js');
    const geography = load('../../skills/storyboard/references/shot-geography.js');
    const spatial = load('../../skills/storyboard/references/spatial-continuity.js').sceneState(board);
    const turns = geography.turns(board.SCENES ?? [], spatial);
    const edits = contract.sceneEditReview(board, undefined, placedJoinAudio(board, join(episode, 'storyboard')));
    const cycleFile = join(episode, 'storyboard', 'story-cycles.json');
    const cycleBytes = readBoundedBytes(cycleFile, confineRoot);
    const cycleHash = cycleBytes ? createHash('sha256').update(cycleBytes).digest('hex') : null;
    const boardCtx = buildBoardDirectingContext(board, {
        storyboardDir: join(episode, 'storyboard'),
        cycleGroups: readBoardCycleGroups(board, undefined, cycleBytes),
    });
    const directingReport = resolveSequenceDirecting(boardCtx);
    const cameraRows = load('../../skills/storyboard/references/scene-direction.js').cameraAdvice(board);
    return { spatial, turns, edits, cycleHash, boardCtx, directingReport, cameraRows };
}
// A shot's normal revision covers the adjoining setups too. Keep the shot's own
// evidence on rejection so a sibling edit cannot stand in for its correction.
function shotEvidence(board, id, pictures) {
    const card = board.SCENES?.find(c => c.id === id);
    const { boardDirection } = load('../../skills/_shared/episode-authoring/storyboard.js');
    return routingHash([boardDirection({ SCENES: [card] }), card?.edit,
        Object.entries(pictures).filter(([slot]) => slot.startsWith(id + '-'))]);
}
// Where a stale receipt stopped matching the board. A reader starts there. It never keeps an approval.
const DIAGNOSTICS = 1;
function staleHint(record, now, pictures) {
    const seen = record.diagnostics;
    if (seen?.version !== DIAGNOSTICS || !record.pictures)
        return { changeScope: 'unknown' };
    const ids = Object.keys(now.shots);
    // A first picture in an empty slot is no change. A replaced one, or a new composition, is.
    const owners = [...Object.keys(record.pictures).filter(slot => pictures[slot]?.path !== record.pictures[slot].path ||
            pictures[slot]?.sha256 !== record.pictures[slot].sha256),
        ...Object.keys(pictures).filter(slot => slot.includes('-composition-') && !record.pictures[slot])]
        .map(slot => ids.find(id => slot.startsWith(id + '-')));
    const changedShotIds = ids.filter(id => seen.shots[id] !== now.shots[id] || owners.includes(id));
    const sharedChanged = seen.shared !== now.shared || owners.includes(undefined);
    return changedShotIds.length || sharedChanged ? { changedShotIds, sharedChanged } : { changeScope: 'unknown' };
}
// A reader can object to a whole scene or to a single shot. A narrower
// approval must resolve an open scene objection and vice versa.
function relatedReviews(episode, board, sceneNo, shotId, packet, root) {
    const previous = packet.lastReview;
    const guards = {};
    const newer = [];
    const scopes = shotId ? [undefined] :
        load('../../skills/storyboard/references/shot-video.js').isShotVideo(board)
            ? (board.SCENES ?? []).filter(c => c.scene === sceneNo && c.id && /^s[0-9]{4,}$/.test(c.id)).map(c => c.id) : [];
    let latest = previous?.reviewedAt ?? '';
    const open = scopes.flatMap(id => {
        const { file, hash, record } = receiptAt(episode, sceneNo, root, id);
        guards[file] = hash;
        if (!record)
            return [];
        if (record.reviewedAt > latest)
            latest = record.reviewedAt;
        if (record.verdict !== 'needs_changes') {
            if (id && previous?.verdict === 'ready' && record.reviewedAt > previous.reviewedAt)
                newer.push(id);
            return [];
        }
        const target = shotId ?? id;
        if (shotId && record.diagnostics?.openShotIds?.includes(shotId) === false)
            return [];
        const unchanged = record.rejectedShots?.[target] === shotEvidence(board, target, packet.pictures);
        if (previous?.verdict === 'ready' && previous.reviewedAt > record.reviewedAt && packet.status === 'ready')
            return [];
        const { revision, reviewer, assessments } = record;
        return [{ sceneNo, shotId: id, revision, reviewer, unchanged,
                assessments: shotId ? assessments.filter(row => row.shotIds.includes(shotId)) : assessments }];
    });
    return { guards, open, latest, newer };
}
// Reverting an approved correction can match an older full-scene receipt.
// Require every newer shot decision to remain current before reusing that scene.
function sceneDecision(episode, board, packet, peers, root, context) {
    if (packet.status !== 'ready' || packet.shotId)
        return packet.status;
    if (peers.open.length)
        return 'needs_changes';
    for (const id of peers.newer) {
        const shot = reviewPacket(episode, board, packet.sceneNo, root, id, context ??= cameraContext(episode, board, root));
        if (shot.status !== 'ready')
            return 'stale';
        for (const pic of Object.values(shot.lastReview?.pictures ?? {}))
            peers.guards[resolve(episode, 'storyboard', pic.path)] = pic.sha256;
    }
    return packet.status;
}
export function cameraReviewPacket(episode, board, sceneNo, confineRoot, shotId, context) {
    const packet = reviewPacket(episode, board, sceneNo, confineRoot, shotId, context);
    const peers = relatedReviews(episode, board, sceneNo, shotId, packet, confineRoot);
    const status = sceneDecision(episode, board, packet, peers, confineRoot, context);
    const { diagnostics, scoped, base, ...shown } = packet;
    return { ...shown, status, ...(status === 'stale' && packet.status !== 'stale' ? { changeScope: 'unknown' } : {}),
        ...(peers.open.length ? { openReviews: peers.open } : {}) };
}
/** The same evidence for a first look: each picture file once with every slot it fills, and earlier findings only as receipt paths. */
export function compactCameraPacket(episode, { lastReview, openReviews = [], pictures, shots, ...packet }) {
    const media = new Map();
    for (const [slot, { path, sha256 }] of Object.entries(pictures)) {
        const row = media.get(path) ?? { path, sha256, slots: [] };
        row.slots.push(slot);
        media.set(path, row);
    }
    const { sceneNo, shotId } = packet;
    const priorReviews = [...(lastReview ? [{ shotId, reviewedAt: lastReview.reviewedAt, receipt: receiptFile(episode, sceneNo, shotId) }] : []),
        ...openReviews.map(row => ({ shotId: row.shotId, unchanged: row.unchanged, receipt: receiptFile(episode, sceneNo, row.shotId) }))];
    return { ...packet, media: [...media.values()],
        // guideFrames[guideFrame-1] already holds each mark's picture and direction.
        shots: shots.map(shot => ({ ...shot, imageMarks: shot.imageMarks?.map(({ picture, direction, ...mark }) => mark) })),
        ...(priorReviews.length ? { priorReviews } : {}) };
}
export function compactCameraRecord(episode, record, shotId) {
    const { sceneNo, reviewer, verdict, revision, reviewedAt, diagnostics } = record;
    return { sceneNo, ...(shotId ? { shotId } : {}), reviewer, verdict, revision, reviewedAt, receipt: receiptFile(episode, sceneNo, shotId),
        ...(!shotId && diagnostics?.scoped ? { approvedShotIds: Object.keys(diagnostics.scoped).filter(id => !diagnostics.openShotIds?.includes(id)) } : {}) };
}
// A newly named composition changes the model's reference set. An ordinary
// first picture in an existing frame slot can still be completed after review.
const samePictures = (now, then) => !Object.keys(now).some(slot => slot.includes('-composition-') && !then[slot]) &&
    Object.entries(then).every(([slot, seen]) => now[slot]?.path === seen.path && now[slot]?.sha256 === seen.sha256);
const sameEvidence = (now, then) => !!now && !!then && now.revision === then.revision && samePictures(now.pictures, then.pictures);
/** The rejected scope still holds exactly what its reader saw. A receipt keeps `base` as its revision, which every installed build compares. */
const unrevised = ({ lastReview, base, shotId, scoped }) => !!lastReview &&
    (lastReview.revision === base || !!shotId && sameEvidence(scoped, lastReview.diagnostics?.scoped?.[shotId]));
/** A scene reader judged this shot in a row of its own. Read alone, that row is a shot approval while the shot's own evidence holds. */
function sceneCredit(record, shotId) {
    const rows = record?.assessments.filter(row => shotId && row.shotIds.includes(shotId)) ?? [];
    if (!record || !shotId || !record.diagnostics?.scoped?.[shotId] || record.diagnostics.openShotIds?.includes(shotId) || rows.length !== 1 || rows[0].shotIds.length !== 1)
        return undefined;
    return { ...record, verdict: 'ready', assessments: rows, directionRevision: undefined };
}
function reviewPacket(episode, board, sceneNo, confineRoot, shotId, context, credit) {
    const scene = board.STRUCTURE?.scenes?.find(s => s.no === sceneNo);
    const members = (board.SCENES ?? []).filter(s => s.scene === sceneNo);
    const cards = shotId === undefined ? members : members.filter(s => s.id === shotId);
    if (shotId !== undefined && (cards.length !== 1 || !load('../../skills/storyboard/references/shot-video.js').isShotVideo(board)))
        throw Error('camera_review_scope: select one shot in a shot-video scene');
    if (!cards.length)
        throw new Error('camera_review_scene_missing: no shots in scene ' + sceneNo);
    const { boardDirection } = load('../../skills/_shared/episode-authoring/storyboard.js');
    const contract = load('../../skills/storyboard/references/structure-contract.js');
    const { spatial, turns, edits, cycleHash, boardCtx, directingReport, cameraRows } = context ?? cameraContext(episode, board, confineRoot);
    const related = cards.map(card => turns[board.SCENES.indexOf(card)]);
    const spatialEvidence = cards.map(c => spatial.get(c.id)).filter(Boolean);
    const edit = edits.find((row) => row.scene === sceneNo);
    const nextOpening = edit?.incoming && board.SCENES?.find(shot => shot.scene === edit.nextScene && !['broll', 'outro'].includes(shot.type ?? ''));
    const nextScene = edit?.nextScene && board.STRUCTURE?.scenes.find(row => row.no === edit.nextScene);
    const notes = playbackNotes().receipt(join(episode, 'storyboard'), sceneNo);
    const joinEvidence = edit ? [edit] : [];
    const nextEvidence = nextOpening ? [boardDirection({ SCENES: [nextOpening] }),
        startImageBasis(nextOpening, board.FORMAT, sceneImageDirection(board, nextOpening))] : [];
    // A picture bound to the current planned opening fills an empty slot; only an opening
    // that differs from the plan, such as a picture of an earlier plan, changes the revision.
    const takeEvidence = cards.map(s => {
        const opening = s.pictureSources?.shot_reference?.opening;
        return [s.edit, s.visual?.camera, ...(s.shot?.coverage?.azimuth !== undefined ? [s.shot.coverage, s.videoDirection?.prompt] : []), opening === pictureOpening(s, scene) ? undefined : opening];
    });
    const closingEvidence = scene ? [scene, ...scene.parts ?? []].flatMap((part, i) => {
        const end = part.videoDirection?.referenceContinuity?.closingReference;
        return end ? [[i, end]] : [];
    }) : [];
    const localRevision = routingHash([boardDirection({ FORMAT: board.FORMAT, STRUCTURE: { scenes: scene ? [scene] : [] }, SCENES: cards }),
        ...joinEvidence,
        ...(related.some(t => t.lines.length || t.eyeline) ? [related] : []),
        ...(spatialEvidence.length ? [spatialEvidence] : []),
        ...nextEvidence, takeEvidence, ...closingEvidence]);
    const record = credit ?? receiptAt(episode, sceneNo, confineRoot, shotId).record;
    const coverage = cameraCoverage(board, scene, cards);
    const pictures = registeredPictures(episode, scene, cards, nextOpening, nextScene, confineRoot);
    // Questions for the reader. They stay out of every revision, so a new report cannot stale a receipt.
    // The directing report below already names a flat run.
    const advice = cameraRows.filter(row => row.code !== 'cycle_camera_flatline' && cards.some(card => row.shots.includes(card.id ?? ''))).map(row => row.code + ': ' + row.what);
    const unresolvedConflicts = [];
    const directionProblems = [];
    if (notes.invalid)
        advice.push('observed_read_stale: recover the unreadable scene playback notes before marking the clip.');
    const moments = load('../../skills/storyboard/references/shot-moments.js');
    const views = load('../../skills/storyboard/references/shot-view.js');
    const isV2 = moments.composed(board);
    const shotVideoRules = load('../../skills/storyboard/references/shot-video.js');
    const currentDirections = sceneDirectionSnapshots(scene, members);
    const { byCard, labels: sceneShotIds } = sceneShotKeys(boardCtx, cards);
    // The last approval of a shot may be a scene reading. Its own reader still answers for a flattened camera.
    const whole = shotId && !credit ? receiptAt(episode, sceneNo, confineRoot).record : null;
    const approvedWhole = whole && (!record || whole.reviewedAt > record.reviewedAt)
        ? whole.approvedBaseline ?? (whole.verdict === 'ready' ? whole.shotDirections : undefined) : undefined;
    const baseline = approvedWhole ?? record?.approvedBaseline ?? record?.shotDirections;
    const lightingMod = load('../../skills/storyboard/references/lighting-contract.js');
    const currentLightingSnapshots = Object.fromEntries(members.flatMap((card, idx) => {
        const id = card.id ?? 'shot-' + (idx + 1);
        const snap = effectiveShotLightingSnapshot(scene, members, card.id);
        return snap ? [[id, snap]] : [];
    }));
    const wholeLightDiag = whole?.diagnostics?.lighting;
    const recLightDiag = record?.diagnostics?.lighting;
    const baselineLighting = (whole && (!record || whole.reviewedAt > record.reviewedAt)
        ? wholeLightDiag?.approvedBaseline ?? (whole.verdict === 'ready' ? wholeLightDiag?.snapshots : undefined)
        : undefined) ?? recLightDiag?.approvedBaseline ?? recLightDiag?.snapshots;
    const directionChanges = {};
    for (const [idx, card] of cards.entries()) {
        const id = card.id ?? 'shot-' + (idx + 1);
        if (baselineLighting?.[id] && currentLightingSnapshots[id]) {
            const cmp = compareShotLighting(baselineLighting[id], currentLightingSnapshots[id]);
            for (const reg of cmp.regressions) {
                advice.push(`lighting_emotion_regression: ${id} ${reg}`);
            }
        }
        const depth = card.shot?.depth;
        const photographic = byCard.get(card)?.photographic === true;
        if (photographic)
            for (const issue of related[idx].conflicts) {
                advice.push(issue.code + ': ' + id + ' ' + issue.message);
                if (isV2)
                    unresolvedConflicts.push({ ...issue, shotId: id });
            }
        // Advice stays out of the revision hash, so approved scenes keep their receipts.
        const planned = card.shot?.composition;
        const points = spatial.get(id)?.frames?.[0]?.points;
        const placed = photographic && planned && planned.mode !== 'none' ? points?.find(point => point.id === planned.subject) : undefined;
        if (planned && placed) {
            const pos = planned.position;
            const badX = pos === 'far-left' ? placed.x > .34 : pos === 'left' ? placed.x > .42
                : pos === 'right' ? placed.x < .58 : pos === 'far-right' ? placed.x < .66
                    : pos === 'center' ? placed.x < .34 || placed.x > .66 : false;
            // y is the measured head centre, close to the eyes, so only a clear departure triggers advice.
            const off = [badX ? `x=${placed.x} instead of ${pos}` : '',
                planned.eyeHeight !== undefined && Math.abs(placed.y - planned.eyeHeight) > .15 ? `the head ${placed.y} from the top instead of eyeHeight ${planned.eyeHeight}` : ''].filter(Boolean);
            if (off.length)
                advice.push(`composition_position_unstaged: ${id} stages ${placed.id} at ${off.join(' and ')}. Move the camera target or correct the plan.`);
        }
        if (photographic && isV2) {
            for (const issue of spatial.get(id)?.issues ?? []) {
                // Existing footage can be reviewed without a recoverable set. A new
                // image still requires the map in the request builder.
                if (issue.startsWith('spatial_unmapped'))
                    advice.push(id + ' ' + issue + ' before requesting new images.');
                else
                    directionProblems.push(id + ' ' + issue);
            }
            const optics = card.visual?.camera;
            const lens = spatial.get(id)?.frames[0]?.camera?.lensMm;
            if (optics?.lensMm && lens && Math.abs(lens - optics.lensMm) > 1)
                directionProblems.push('camera_lens_mismatch: ' + id + ' set uses ' + lens + ' mm, shot asks for ' + optics.lensMm + ' mm.');
            const rack = card.shot?.techniques?.find(t => t.id === 'camera.rack-focus');
            if (rack) {
                if (!spatial.get(id)?.frames?.length)
                    directionProblems.push('camera_focus_map: ' + id + ' supply the camera and both measured focus planes before a rack.');
                const { cue, landing, guide } = rackTiming(card);
                if (cue < 0 || !landing || !guide)
                    directionProblems.push('camera_rack_anchor: ' + id + ' put the English on cue in an earlier moment, then name the receiving subject in a separate guided moment.');
                if (!rack.from || !rack.to || !rack.on || rack.from === rack.to || depth?.mode !== 'shallow' || depth.focus !== rack.from)
                    directionProblems.push('camera_rack_planes: ' + id + ' name different from/to planes, shallow opening focus and the exact on cue.');
                if (!landing || landing.readWindow.end <= landing.readWindow.start || landing.readWindow.end > (card.duration ?? 0))
                    directionProblems.push('camera_rack_settle: ' + id + ' mark the readable interval after the pull in a later moment.readWindow.');
            }
            const plan = card.shot;
            const generated = shotVideoRules.isGeneratedShot(scene, card);
            // The compiler meets this later. A receipt already on file is judged without it.
            const words = generated && scene && composedWordsIssue(scene, card);
            if (words)
                advice.push(words.replace(/^([a-z_]+): (?!s\d)/, '$1: ' + id + ' '));
            if (generated && !readyIntent(card, scene))
                directionProblems.push(`camera_intent_stale: ${id} needs direction based on its current saved feel and info.`);
            const missing = [
                !plan?.feel?.trim() && 'feel', !plan?.info?.trim() && 'info',
                !contract.VOCAB.SCALES.includes(plan?.size) && 'size',
                (!contract.VOCAB.ANGLES.includes(plan?.angle) || plan?.angle === 'over') && 'angle',
            ].filter(Boolean);
            if (missing.length)
                directionProblems.push(`camera_direction_incomplete: ${id} needs ${missing.join(', ')} before review.`);
            if (generated && plan?.cameraWork) {
                const work = shotCameraWorkSchema.safeParse(plan.cameraWork);
                if (!work.success)
                    for (const issue of work.error.issues)
                        directionProblems.push(`camera_work_invalid: ${id} ${issue.path.join('.')} ${issue.message}`);
            }
            for (const error of contract.shotDepthErrors(card)) {
                directionProblems.push(`camera_depth_invalid: ${id} ${error}`);
            }
        }
        if (photographic && depth && depth.mode !== 'none') {
            const measured = spatial.get(id)?.frames?.[0]?.metrics;
            if (!measured?.focusRange || (measured.focusTargets?.length ?? 0) < (Array.isArray(depth.planes) ? depth.planes.length : 1))
                advice.push('camera_focus_unverified: ' + id + ' check the named details in the picture. The opening has no measured range bound to those targets.');
            if (!isV2)
                for (const error of contract.shotDepthErrors(card))
                    advice.push('camera_depth_invalid: ' + id + ' ' + error);
        }
        if (photographic && (card.shot?.feel || card.shot?.info) && !card.shot?.angle) {
            advice.push('camera_angle_unset: ' + id + ' needs an authored camera angle (eye, shoulder, hip, knee, ground, low, worm, high, bird, overhead or dutch) that serves its viewer response and discovery order.');
        }
        const key = byCard.get(card)?.shotId;
        if (photographic && key) {
            const guide = directingReport.shots[key];
            for (const finding of guide?.findings ?? []) {
                advice.push(`${finding.code}: ${id} ${finding.message}`);
                if (finding.consequential) {
                    if (isV2 && (finding.code === 'shot_static_travel' || finding.code === 'moment_framing_mismatch'))
                        directionProblems.push(`${finding.code}: ${id} ${finding.message}`);
                    const moment = finding.code === 'moment_coverage_conflict' && finding.momentId
                        ? card.moments?.find(m => m.id === finding.momentId) : undefined;
                    // A required picture with a timed read is still a commitment if the
                    // separate flag was omitted. An optional cutaway can be justified.
                    const reqRead = requiredRead(moment);
                    unresolvedConflicts.push({
                        code: finding.code,
                        shotId: id,
                        ...(finding.momentId ? { momentId: finding.momentId } : {}),
                        ...(reqRead ? { requiresRead: true } : {}),
                        message: finding.message,
                    });
                }
            }
        }
        if (baseline?.[id]) {
            const diff = compareShotDirection(baseline[id], currentDirections[id]);
            if (diff.changes.length) {
                directionChanges[id] = diff;
                if (sameIntentMeaning(baseline[id], currentDirections[id]) && diff.regressions.length) {
                    const msg = `${id} changed direction while feel/info stayed unchanged (${diff.regressions.join('; ')}). Confirm emotional staging was not flattened.`;
                    advice.push(`camera_emotion_regression: ${msg}`);
                    unresolvedConflicts.push({ code: 'camera_emotion_regression', shotId: id, message: msg });
                }
            }
        }
        const position = shotId ? members.indexOf(card) : idx;
        if (position > 0 && photographic && !hasIntentionalHoldMotif(card, scene)) {
            const prevId = members[position - 1].id ?? 'shot-' + position;
            const prevSnap = currentDirections[prevId];
            const currSnap = currentDirections[id];
            if (prevSnap && currSnap && validIntentMeaning(prevSnap) && validIntentMeaning(currSnap) &&
                !sameIntentMeaning(prevSnap, currSnap) && sameCameraSetup(prevSnap, currSnap)) {
                const msg = `${prevId} and ${id} have distinct feel/info but share identical camera staging (${currSnap.size}, ${currSnap.angle}, ${currSnap.cameraTechnique ?? 'static'}). Verify continuity edits did not erase emotional contrast.`;
                advice.push(`camera_setup_repeated_review: ${msg}`);
                unresolvedConflicts.push({
                    code: 'camera_setup_repeated_review',
                    shotId: id,
                    relatedShotIds: [prevId, id],
                    message: msg,
                });
            }
        }
        if (scene && isV2 && card.moments?.length) {
            const planned = moments.attentionIssues(scene, card, board.STORY.language);
            const observed = observedReadIssues(join(episode, 'storyboard'), card, notes.shots[card.id ?? ''], planned, board);
            for (const issue of [...planned, ...landingIssues(card), ...observed]) {
                if (issue.level === 'bad')
                    (coverage.routeProblems ??= []).push(issue.what);
                else
                    advice.push(issue.what);
            }
        }
        if (card.shot?.size && card.visual?.camera?.view) {
            const conflicts = views.framingConflicts(card.shot.size, card.visual.camera.view, '', views.withoutPeople(card));
            if (conflicts.length) {
                const msg = conflicts.join('. ');
                advice.push('shot_framing_conflict: ' + id + ' ' + msg);
                unresolvedConflicts.push({ code: 'shot_framing_conflict', shotId: id, message: msg });
            }
        }
        let previous;
        (card.visual?.guideFrames ?? []).forEach((guide, index) => {
            if (!guide.cameraAnchor)
                return;
            const digest = pictures[card.id + '-guide-' + index]?.sha256;
            if (digest && digest === previous)
                (coverage.routeProblems ??= []).push('scene_camera_duplicate_picture: successive camera anchors use identical image bytes on ' + card.id + '.');
            previous = digest;
        });
        const cw = card.shot?.cameraWork;
        if (cw) {
            const moveText = [cw.cue, cw.path].filter(Boolean).join(' ');
            const verbs = new Set([...moveText.matchAll(/\b(push\w*|dolly\w*|lunge\w*|jolt\w*|arc\w*|orbit\w*|sweep\w*|drop\w*|tilt\w*|pan\w*|crane\w*|whip\w*|zoom\w*)\b/gi)].map(m => m[1].toLowerCase().slice(0, 4)));
            if (verbs.size >= 4)
                advice.push(`camera_move_overload: ${card.id} lists ${verbs.size} camera move verbs in cue/path; commit to one primary trajectory with a structured impact-shake accent.`);
        }
        if (cw?.end && /\b(?:tight|close-up|closer|mcu|cu|near the dirt)\b/i.test(cw.end) && /\b(?:wide|full shot|establishing|ws|els|fs|ls)\b/i.test(`${card.shot?.size ?? ''} ${card.visual?.camera?.view?.crop ?? ''}`)) {
            const hasEndAnchor = Boolean(card.visual?.frames?.end || card.visual?.guideFrames?.some(g => g.cameraAnchor === 'end' && g.path));
            if (isV2 && !card.visual?.guideFrames?.some(g => g.cameraAnchor === 'end') && !hasEndAnchor)
                directionProblems.push('camera_landing_missing: ' + id + ' plan an end guide for this change of scale before prompts.');
            if (!hasEndAnchor)
                advice.push(`camera_landing_unpinned: ${card.id} requests a tight landing in cameraWork.end without a bound End composition image.`);
        }
    }
    const seenAdvice = new Set(advice);
    const sequenceEvidence = [];
    for (const finding of directingReport.sequenceFindings) {
        const ownsShot = Boolean(finding.shotId && sceneShotIds.has(finding.shotId));
        const touchesScene = ownsShot || Boolean(finding.relatedShotIds?.some(id => sceneShotIds.has(id)));
        if (!touchesScene)
            continue;
        if (ownsShot && finding.consequential)
            sequenceEvidence.push(finding);
        const line = `${finding.code}: ${finding.shotId ? finding.shotId + ' ' : ''}${finding.message}`;
        if (!seenAdvice.has(line)) {
            seenAdvice.add(line);
            advice.push(line);
        }
        if (ownsShot && finding.consequential && finding.shotId) {
            unresolvedConflicts.push({
                code: finding.code,
                shotId: sceneShotIds.get(finding.shotId),
                ...(finding.relatedShotIds ? { relatedShotIds: finding.relatedShotIds } : {}),
                ...(finding.scenes ? { scenes: finding.scenes } : {}),
                ...(finding.cycleId ? { cycleId: finding.cycleId } : {}),
                message: finding.message,
            });
        }
    }
    // Expose surrounding cross-scene shots and cycle context so an independent scene reviewer sees neighboring setups.
    const photographicBoardShots = boardCtx.shots.filter(s => s.photographic);
    const firstSceneBoardIdx = photographicBoardShots.findIndex(s => sceneShotIds.has(s.shotId));
    let lastSceneBoardIdx = -1;
    for (let i = photographicBoardShots.length - 1; i >= 0; i--) {
        if (sceneShotIds.has(photographicBoardShots[i].shotId)) {
            lastSceneBoardIdx = i;
            break;
        }
    }
    const summarizeNeighbor = (s) => s ? {
        id: s.shotId,
        ...(s.sceneNo !== undefined ? { sceneNo: s.sceneNo } : {}),
        ...(s.cycleId ? { cycleId: s.cycleId } : {}),
        ...(s.cycleSteps?.length ? { cycleSteps: s.cycleSteps } : {}),
        ...(s.camera.size ? { size: s.camera.size } : {}),
        ...(s.closingSize ? { closingSize: s.closingSize } : {}),
        angle: s.camera.angle,
        ...(s.camera.rollDeg !== undefined ? { rollDeg: s.camera.rollDeg } : {}),
        ...(s.camera.cameraTechnique ? { cameraTechnique: s.camera.cameraTechnique } : {}),
        ...(s.camera.viewMode ? { viewMode: s.camera.viewMode } : {}),
        ...(s.camera.viewPerspective ? { viewPerspective: s.camera.viewPerspective } : {}),
        ...(s.camera.depthMode ? { depthMode: s.camera.depthMode } : {}),
        ...(s.camera.focusTarget ? { focusTarget: s.camera.focusTarget } : {}),
        ...(s.camera.rackFocus ? { rackFocus: s.camera.rackFocus } : {}),
        ...(s.feel ? { feel: s.feel } : {}),
        ...(s.info ? { info: s.info } : {}),
    } : undefined;
    const previousNeighbor = firstSceneBoardIdx > 0 ? summarizeNeighbor(photographicBoardShots[firstSceneBoardIdx - 1]) : undefined;
    const nextNeighbor = lastSceneBoardIdx >= 0 && lastSceneBoardIdx < photographicBoardShots.length - 1
        ? summarizeNeighbor(photographicBoardShots[lastSceneBoardIdx + 1])
        : undefined;
    const touchingCycles = boardCtx.cycleGroups
        .filter(g => g.shotIds.some(id => sceneShotIds.has(id)))
        .map(g => ({
        cycleId: g.cycleId,
        ...(g.title ? { title: g.title } : {}),
        shotIds: g.shotIds,
        sceneShotIds: g.shotIds.filter(id => sceneShotIds.has(id)),
        ...(g.stepShots ? {
            stepsOnScene: Object.fromEntries(Object.entries(g.stepShots)
                .map(([step, ids]) => [step, (ids ?? []).filter(id => sceneShotIds.has(id))])
                .filter(([, ids]) => ids.length > 0)),
        } : {}),
    }));
    const crossSceneContext = (previousNeighbor || nextNeighbor || touchingCycles.length)
        ? {
            ...(previousNeighbor ? { previousShot: previousNeighbor } : {}),
            ...(nextNeighbor ? { nextShot: nextNeighbor } : {}),
            ...(touchingCycles.length ? { cycles: touchingCycles } : {}),
        }
        : undefined;
    const hashNeighbor = (n) => {
        if (!n)
            return undefined;
        const { viewMode: _viewMode, ...rest } = n;
        return rest;
    };
    const crossSceneHashContext = (previousNeighbor || nextNeighbor || touchingCycles.length)
        ? {
            ...(previousNeighbor ? { previousShot: hashNeighbor(previousNeighbor) } : {}),
            ...(nextNeighbor ? { nextShot: hashNeighbor(nextNeighbor) } : {}),
            ...(touchingCycles.length ? { cycles: touchingCycles } : {}),
        }
        : undefined;
    // A change outside this scene can add or resolve a conflict. Exclude
    // receipt-dependent advice so recording an approval cannot stale itself.
    // Keep neighbor viewMode display-only so existing camera receipts stay current.
    const surroundings = [touchingCycles, sequenceEvidence,
        ...(board.STRUCTURE?.version === 'structure-v2' ? [board.STRUCTURE.sequences] : []),
        sequenceEvidence.length ? crossSceneHashContext : undefined];
    const surrounded = touchingCycles.length > 0 || sequenceEvidence.length > 0;
    const sceneRevision = surrounded ? routingHash([localRevision, ...surroundings]) : localRevision;
    // A shot approval sees both joins and cannot be replayed as a scene approval.
    const hashSnapshot = ({ viewTarget: _viewTarget, ...rest }) => rest;
    const hashDirections = Object.fromEntries(Object.entries(currentDirections).map(([k, v]) => [k, hashSnapshot(v)]));
    const directionRevision = shotId ? routingHash([sceneRevision, shotId, crossSceneHashContext, hashDirections]) : sceneRevision;
    const base = routingHash([directionRevision, pictures, ...(notes.hash ? [notes.hash] : [])]);
    const sequenceContext = (board.STRUCTURE?.sequences ?? []).filter(row => row.scenes?.includes(sceneNo));
    // Receipt-dependent advice stays out, so recording an approval cannot stale itself.
    const heldConflicts = unresolvedConflicts.filter(row => row.code !== 'camera_emotion_regression').map(({ message, ...row }) => row);
    const sceneActions = shotId ? members.map(s => {
        const { before, action, after } = (s.shot?.videoDesign ?? {});
        return { id: s.id, action: s.summary ?? s.title, opening: before, change: action, closing: after, moments: s.moments?.map(m => m.visible) };
    }) : undefined;
    // One reading here can approve single shots, so the reader's revision also covers what only a shot approval compares.
    // base alone says whether a rejected scope was revised.
    const revision = shotVideoRules.isShotVideo(board)
        ? routingHash([base, crossSceneHashContext ?? null, related, heldConflicts, sequenceContext, sceneActions ?? null]) : base;
    // The same evidence as the revision, sorted by the shot it belongs to. staleHint compares the pictures slot by slot.
    const shotIds = cards.map((card, i) => card.id ?? 'shot-' + (i + 1));
    const inScope = new Set(shotIds);
    const diagnostics = { version: DIAGNOSTICS,
        shots: Object.fromEntries(cards.map((card, i) => [shotIds[i], routingHash([boardDirection({ SCENES: [card] }), related[i],
                spatial.get(card.id), takeEvidence[i], notes.shots[card.id ?? '']])])),
        shared: routingHash([boardDirection({ FORMAT: board.FORMAT, STRUCTURE: { scenes: scene ? [scene] : [] }, SCENES: [] }), shotIds,
            joinEvidence, nextEvidence, closingEvidence, surrounded ? surroundings : [],
            Object.entries(notes.shots).filter(([id]) => !inScope.has(id)),
            ...(shotId ? [crossSceneHashContext, Object.entries(hashDirections).filter(([id]) => id !== shotId)] : [])]) };
    const ends = edit ? [edit.outgoing, ...edit.partJoins.flatMap((join) => [join.outgoing, join.incoming])]
        .map((end) => end?.shotId) : [];
    const joined = !edit || ends.includes(shotId) || ends.some(id => !id || !members.some(card => card.id === id));
    const scoped = shotId === undefined ? undefined : (() => {
        const { keys } = moments;
        const at = members.indexOf(cards[0]), own = keys(cards[0]);
        const planned = new Set(members.flatMap(card => keys(card)));
        const shared = scene && { ...scene, exitTransition: joined ? scene.exitTransition : undefined,
            pictureBeats: scene.pictureBeats?.filter(beat => own.includes(beat.key) || !planned.has(beat.key)) };
        // An explained conflict may lean on any setup in the scene, so those shots keep comparing all of them.
        const setups = heldConflicts.length ? hashDirections :
            [members[at - 1], members[at + 1]].map(card => card?.id && [card.id, hashDirections[card.id]]);
        return { revision: routingHash([shotId, boardDirection({ FORMAT: board.FORMAT, STRUCTURE: { scenes: shared ? [shared] : [] }, SCENES: cards }),
                related, spatialEvidence, takeEvidence, closingEvidence, joined ? [joinEvidence, nextEvidence] : [],
                setups, crossSceneHashContext ?? null, heldConflicts, sequenceContext]),
            pictures: joined ? pictures : Object.fromEntries(Object.entries(pictures).filter(([slot]) => !slot.startsWith('next-'))) };
    })();
    const current = !!record?.pictures && (record.directionRevision === directionRevision && samePictures(pictures, record.pictures) ||
        !!shotId && sameEvidence(scoped, record.diagnostics?.scoped?.[shotId]));
    // A matched paid image can still be collected when only new review checks fail.
    const reviewedInputs = !!current && record?.verdict === 'ready' && !coverage.routeProblems?.length &&
        !missingCameraDecisions(coverage, record).length;
    if (directionProblems.length)
        (coverage.routeProblems ??= []).push(...directionProblems);
    const shotCard = (card) => shotVideoRules.isShotVideo(board) ? shotVideoRules.callCard(card) : card;
    const shots = cards.map((s, i) => {
        const id = s.id ?? 'shot-' + (i + 1);
        const shotCtx = byCard.get(s);
        const guide = shotCtx && directingReport.shots[shotCtx.shotId];
        const hint = guide?.opening;
        const shotConflicts = unresolvedConflicts.filter(c => c.shotId === id);
        return {
            id, action: s.summary ?? s.title, camera: s.visual?.camera, framing: s.shot?.size,
            eyeline: related[i].eyeline, dialogueTurns: related[i].lines, spatial: spatial.get(id),
            optics: load('../../skills/storyboard/references/scene-direction.js').opticsWords(s.visual?.camera) || undefined,
            coverage: s.shot?.coverage, authoredPrompt: s.videoDirection?.prompt,
            feel: s.shot?.feel, info: s.shot?.info, why: s.shot?.why, angle: s.shot?.angle,
            ...(s.visual?.camera?.rollDeg !== undefined ? { rollDeg: (s.visual?.camera).rollDeg } : {}),
            light: s.shot?.light, ...(s.shot?.lighting ? { lighting: s.shot.lighting } : {}),
            ...(s.shot?.framing ? { framingPlan: s.shot.framing } : {}),
            ...(s.shot?.composition ? { composition: s.shot.composition } : {}),
            ...(s.shot?.space ? { space: s.shot.space } : {}),
            observedReads: notes.shots[s.id ?? ''],
            ...(() => {
                const resolved = lightingMod.resolveShotLighting(scene, members, s.id);
                const summary = lightingMod.summarizeLighting(resolved);
                return summary ? { lightingSummary: summary } : {};
            })(),
            ...(shotCtx?.cycleId ? { cycleId: shotCtx.cycleId } : {}),
            ...(shotCtx?.cycleSteps?.length ? { cycleSteps: shotCtx.cycleSteps } : {}),
            ...(guide?.basis ? { directingBasis: guide.basis } : {}),
            ...(hint ? { directingHint: hint } : {}),
            ...(guide?.moments.length ? { momentRequirements: guide.moments } : {}),
            ...(shotConflicts.length ? { conflicts: shotConflicts } : {}),
            arrangement: s.shot?.arrangement, cutRole: s.shot?.cutRole, landing: s.shot?.landing,
            cast: contract.castOf(s), props: s.visual?.props, endProps: s.visual?.frames?.endProps, bystanders: s.visual?.bystanders, expressions: s.visual?.expression,
            imageMarks: s.visual?.guideFrames?.map((row, i) => ({ guideFrame: i + 1, picture: row.picture,
                direction: row.imageDirection, ...imageProjection(s, row) })),
            ...(s.shot?.depth ? { depth: s.shot.depth } : {}),
            // A reader sees what the take will read: on a shot-video board a shot's call takes its action from its states.
            ...(s.moments ? { moments: s.moments, boundaryBefore: s.boundaryBefore, duration: s.duration, edit: s.edit } : {}),
            techniques: s.shot?.techniques, performance: shotCard(s).performance, dialogue: s.narration?.map(n => [n.speaker, n.tts]),
            ...(scene?.directionDefaults?.cameraMoves ? { pictureBeat: s.pictureBeat, plannedCamera: resolvedDirection(scene, [s]).shots[0].camera } : {}),
            ...(s.shot?.backgroundAction ? { backgroundAction: s.shot.backgroundAction }
                : checkForBackgroundPeople(s, scene?.place) ? { checkBackgroundPeople: true } : {}),
            ...(s.shot?.cameraWork ? { cameraWork: s.shot.cameraWork } : {}), ...(s.duration ? { seconds: s.duration } : {}),
            design: s.shot?.videoDesign, guideFrames: s.visual?.guideFrames, opening: s.visual?.frames?.start,
            transition: s.timeline?.transitionCue ?? s.transitionCue ?? s.timeline?.transition, edit: s.edit,
        };
    });
    let stale = !current;
    if (current && record?.verdict === 'ready') {
        try {
            validateReview({ shots, cameraCoverage: coverage, unresolvedConflicts }, record, isV2, true);
        }
        catch (error) {
            stale = true;
            advice.push(error.message);
        }
    }
    const status = !record ? 'missing' : stale ? 'stale' : record.verdict;
    return { sceneNo, ...(shotId && { shotId }), revision, base, directionRevision, cycleHash, pictures, status, cameraCoverage: coverage, diagnostics, scoped,
        blockedBy: cameraBlockers({ cameraCoverage: coverage, unresolvedConflicts }),
        ...(record && stale ? staleHint(record, diagnostics, pictures) : {}),
        scope: 'Camera plan only. Use composition_check for picture and continuity evidence.',
        continuityDecision: 'unverified',
        ...(reviewedInputs && stale ? { reviewedInputs: true } : {}),
        ...(advice.length ? { advice } : {}),
        ...(unresolvedConflicts.length ? { unresolvedConflicts } : {}),
        ...(crossSceneContext ? { crossSceneContext } : {}),
        ...(sequenceContext.length ? { sequenceContext } : {}),
        ...(Object.keys(directionChanges).length ? { directionChanges } : {}),
        ...(sceneActions ? { sceneActions } : {}),
        sceneEdit: shotId && !joined ? undefined : edit, sceneEditFindings: edit && (!shotId || joined) ? contract.sceneEditFindings([edit]) : [], scene: { place: scene?.place, event: scene?.event, turn: scene?.turn,
            emotion: scene?.videoDirection?.emotion,
            ...(scene?.directionDefaults?.lightingSpec?.arc
                ? { sceneLightingArc: scene.directionDefaults.lightingSpec.arc } : {}),
            direction: scene?.directionDefaults, exit: scene?.exitTransition, pictures: scene?.pictureBeats,
            parts: scene ? [scene, ...scene.parts ?? []].map(p => ({ from: 'from' in p ? p.from : shots[0].id,
                entryTransition: 'from' in p ? p.entryTransition ?? { transition: 'cut' } : undefined, camera: p.videoDirection?.camera, continuity: p.videoDirection?.referenceContinuity })) : [] },
        shots, lastReview: record };
}
export const observation = z.object({
    shotId: text, observedReads: observedReadsSchema.nullable().describe('Use null to clear the marks for this shot.'),
}).strict();
export function recordObservation(episode, board, sceneNo, expectedRevision, input, boardSha256) {
    const directory = join(episode, 'storyboard');
    const notes = playbackNotes().receipt(directory, sceneNo);
    if (notes.invalid)
        throw new Error('observed_read_stale: recover the unreadable playback notes before replacing them.');
    if (cameraReviewPacket(episode, board, sceneNo).revision !== expectedRevision)
        throw new Error('camera_review_stale: prepare the current scene before recording a viewing interval.');
    const card = board.SCENES?.find(c => c.scene === sceneNo && c.id === input.shotId);
    if (!card?.moments?.length)
        throw new Error('observed_read_moment: choose a shot with visible moments.');
    const { shotId, observedReads } = input;
    if (observedReads) {
        const note = { ...observedReads, basis: playbackNotes().basis(card, observedReads.windows),
            ...(observedReads.windows.some(w => w.observedFocus) ? { focusSet: playbackNotes().focusSet(board, card) } : {}) };
        if (!playbackNotes().intervals(card, note, observedReads.mediaSha256))
            throw new Error('observed_read_moment: choose a current moment on ' + shotId);
        if (!selectedSourceMatches(directory, card, observedReads.mediaSha256))
            throw new Error('observed_read_stale: verify the selected single-shot clip before marking it.');
        notes.shots[shotId] = note;
    }
    else
        delete notes.shots[shotId];
    mkdirSync(dirname(notes.file), { recursive: true });
    const temporary = notes.file + '.' + randomUUID() + '.tmp';
    try {
        writeFileSync(temporary, JSON.stringify(notes.shots, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        replaceBoardFile(directory, temporary, notes.file, { [notes.file]: notes.hash, [join(directory, 'scenes.js')]: boardSha256 });
    }
    finally {
        rmSync(temporary, { force: true });
    }
    return cameraReviewPacket(episode, board, sceneNo);
}
const SUPERFICIAL_RESOLUTION_RE = /^(?:ok|okay|fine|good|valid|pass|approved?|intentional(?:\s+hold)?|keep(?:\s+as\s+is|\s+static|\s+hold)?|no\s+change(?:\s+needed)?|acceptable|confirmed|looks?\s+(?:good|fine|ok))\.?$/iu;
function assertConsequentialConflictsReviewed(packet, review, recorded) {
    const conflicts = packet.unresolvedConflicts ?? [];
    if (!conflicts.length) {
        if (!recorded && review.assessments.some(row => row.conflictResolutions?.length))
            throw new Error('camera_review_conflict_invalid: no current conflicts to resolve.');
        return;
    }
    const byShot = new Map();
    for (const c of conflicts) {
        const list = byShot.get(c.shotId) ?? [];
        list.push(c);
        byShot.set(c.shotId, list);
    }
    const normText = (s) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
    const seenAcrossShots = new Map();
    for (const [shotId, shotConflicts] of byShot) {
        const key = (c) => c.momentId ? c.code + '/' + c.momentId : c.code;
        const uniqueCodes = [...new Set(shotConflicts.map(key))];
        const codeSet = new Set(uniqueCodes);
        const rows = review.assessments.filter(r => r.shotIds.includes(shotId));
        if (rows.length !== 1 || rows[0].shotIds.length !== 1) {
            throw new Error(`camera_review_conflict_unresolved: ${shotId} has unresolved directing conflicts (${uniqueCodes.join(', ')}); review ${shotId} in its own single-shot assessment or record verdict "needs_changes".`);
        }
        const row = rows[0];
        // A current receipt can predate the removal of a false positive.
        // Never carry an obsolete resolution over to a new code or moment.
        const resolutions = (row.conflictResolutions ?? []).filter(r => !recorded || codeSet.has(key(r)));
        const seenCodes = new Set();
        for (const res of resolutions) {
            if (!codeSet.has(key(res)) || seenCodes.has(key(res))) {
                throw new Error(`camera_review_conflict_invalid: ${shotId} conflictResolutions must list only active conflict codes on ${shotId} (${uniqueCodes.join(', ')}) once each.`);
            }
            seenCodes.add(key(res));
        }
        const missingCodes = uniqueCodes.filter(code => !seenCodes.has(code));
        if (missingCodes.length) {
            const details = shotConflicts.filter(c => missingCodes.includes(key(c))).map(c => `${c.code}: ${c.message}`).join(' | ');
            throw new Error(`camera_review_conflict_unresolved: ${shotId} leaves ${missingCodes.join(', ')} unaddressed (${details}). Record verdict "needs_changes" and revise size, angle, movement or depth to serve feel/info, or supply a shot-specific conflictResolutions justification explaining why an intentional hold keeps the cue legible.`);
        }
        const rowBase = new Set([normText(row.observation), normText(row.alternative), normText(row.reason)]);
        for (const res of resolutions) {
            const compact = res.justification.trim().replace(/\s+/g, ' ');
            const words = compact.split(/[\s,.;:!?()[\]{}"'“”‘’/]+/).filter(Boolean);
            const normalized = normText(compact);
            if (compact.length < 20 || words.length < 4 || SUPERFICIAL_RESOLUTION_RE.test(compact)) {
                throw new Error(`camera_review_conflict_superficial: ${shotId} (${res.code}) needs a concrete visual justification explaining how the cue remains legible without revising the board.`);
            }
            if (rowBase.has(normalized)) {
                throw new Error(`camera_review_conflict_superficial: ${shotId} (${res.code}) repeats generic assessment text instead of explaining the specific conflict trade-off.`);
            }
            const priorOwner = seenAcrossShots.get(normalized);
            if (priorOwner) {
                throw new Error(`camera_review_conflict_superficial: ${shotId} (${res.code}) copies the same conflict justification used on ${priorOwner}; evaluate each shot's visual evidence independently.`);
            }
            seenAcrossShots.set(normalized, shotId + '/' + key(res));
        }
    }
}
const plainWords = (s) => s.normalize('NFC').toLowerCase().replace(/[\p{P}\s]+/gu, ' ').trim();
const superficial = (fields) => new Set(fields).size !== fields.length ||
    fields.some(s => !s || SUPERFICIAL_RESOLUTION_RE.test(s) || /^(?:n a|none|tbd|todo|확인|좋음|통과|적절|이상 없음|문제 없음|오케이|승인)$/u.test(s));
/** A face can be readable and still lose the frame. Every shot a new approval covers answers for its own frame; saved receipts are never asked. */
function assertAttention(review, approved) {
    const seen = new Set();
    const missing = approved.filter(id => {
        const row = review.assessments.find(r => r.shotIds.includes(id));
        if (!row?.attention || row.shotIds.length !== 1)
            return true;
        const fields = [row.attention.first, row.attention.change, row.attention.rival].map(plainWords), key = JSON.stringify(fields);
        return superficial(fields) || seen.has(key) || !seen.add(key);
    });
    if (missing.length)
        throw new Error('camera_review_attention: ' + missing.join(', ') + ' each need a row of their own with attention: ' +
            'first (what drew your eye before you read the intent), change (what looks different before and after the trigger, and on whom) ' +
            'and rival (the strongest competing face or action and why it loses). Record needs_changes when the rival wins the frame.');
}
function validateReview(packet, review, isV2, recorded = false) {
    const ids = new Set(packet.shots.map(s => s.id));
    const assessed = new Set(review.assessments.flatMap(row => row.shotIds));
    if (assessed.size !== ids.size || [...ids].some(id => !assessed.has(id)))
        throw new Error('camera_review_coverage: cover exactly the shots in the prepared scene');
    // A single approval for several different discoveries hides which cue the reviewer saw.
    if (review.verdict === 'ready' && isV2) {
        const normalize = (value) => value?.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '') || '';
        const intentions = new Map(packet.shots.map(s => {
            const info = normalize(s.info);
            return [s.id, JSON.stringify([normalize(s.feel), info === normalize(s.camera?.view?.subject) ? '' : info,
                    normalize(s.landing?.subject), normalize(s.landing?.crop)])];
        }));
        for (const row of review.assessments) {
            if (new Set(row.shotIds.map(id => intentions.get(id))).size > 1)
                throw new Error('camera_review_intent: give separate observations and alternatives for different viewer intentions.');
        }
    }
    const { cameraCoverage: coverage } = packet;
    if (review.assessments.some(row => row.modelDiscretion && (!coverage.allowsModelDiscretion || row.shotIds.length !== 1 ||
        !coverage.unresolvedShotIds.includes(row.shotIds[0]))))
        throw new Error('camera_review_discretion_scope: reserve modelDiscretion for one legacy shot with no authored camera choice');
    if (review.verdict !== 'ready')
        return;
    const blocked = cameraBlockers(packet);
    if (blocked.length)
        throw new Error(blocked.join('\n'));
    const missing = missingCameraDecisions(coverage, review);
    if (missing.length)
        throw new Error(cameraDecisionRequired(coverage, missing));
    assertConsequentialConflictsReviewed(packet, review, recorded);
    const seenRows = new Set();
    const seenShots = new Set();
    for (const row of review.assessments) {
        const fields = [row.observation, row.alternative, row.reason].map(plainWords);
        if (superficial(fields) || (isV2 && seenRows.has(JSON.stringify(fields)))) {
            throw new Error('camera_review_superficial: ' + row.shotIds.join(', ') + ' needs a visible cue, a different framing or move, and a reason tied to the cue.');
        }
        seenRows.add(JSON.stringify(fields));
        for (const id of row.shotIds) {
            if (seenShots.has(id))
                throw new Error('camera_review_coverage: assess ' + id + ' once.');
            seenShots.add(id);
        }
    }
}
export function recordSceneCameraReview(episode, board, sceneNo, expectedRevision, input, expectedFileHash, shotId) {
    const { openShotIds, ...reading } = cameraAssessment.parse(input);
    // Installed builds read assessment rows strictly, so attention and lightingObservation are kept under diagnostics.
    const attention = Object.fromEntries(reading.assessments.flatMap(row => row.attention ? row.shotIds.map(id => [id, row.attention]) : []));
    const lightingObservations = Object.fromEntries(reading.assessments.flatMap(row => row.lightingObservation ? row.shotIds.map(id => [id, row.lightingObservation]) : []));
    const review = { ...reading, assessments: reading.assessments.map(({ attention: _attention, lightingObservation: _lo, ...row }) => row) };
    const previous = receiptAt(episode, sceneNo, undefined, shotId);
    const notes = playbackNotes().receipt(join(episode, 'storyboard'), sceneNo);
    const context = cameraContext(episode, board);
    const packet = reviewPacket(episode, board, sceneNo, undefined, shotId, context);
    const peers = relatedReviews(episode, board, sceneNo, shotId, packet);
    if (packet.revision !== expectedRevision)
        throw new Error('camera_review_stale: prepare the current scene before recording its review');
    const ownShots = load('../../skills/storyboard/references/shot-video.js').isShotVideo(board);
    if (openShotIds && (review.verdict !== 'needs_changes' || shotId || !ownShots || openShotIds.some(id => !packet.shots.some(s => s.id === id))))
        throw new Error('camera_review_open_shots: list shots of the reviewed scene that have to change, with verdict needs_changes on a shot-video board.');
    const isV2 = load('../../skills/storyboard/references/shot-moments.js').composed(board);
    validateReview(packet, review, isV2);
    const sceneObj = board.STRUCTURE?.scenes?.find(s => s.no === sceneNo);
    const sceneCards = (board.SCENES ?? []).filter(s => s.scene === sceneNo);
    // A partial objection approves every shot it does not name, under the same terms as ready.
    const approves = (id) => review.verdict === 'ready' || !!openShotIds && !openShotIds.includes(id);
    if (isV2)
        assertAttention(reading, (shotId ? sceneCards.filter(s => s.id === shotId) : sceneCards)
            .map((card, i) => ({ card, id: card.id ?? 'shot-' + (i + 1) })).filter(({ card, id }) => approves(id) && isPhotographicShot(sceneObj, card)).map(({ id }) => id));
    const rejected = previous.record?.verdict === 'needs_changes' ? previous.record : undefined;
    const named = rejected?.diagnostics?.openShotIds;
    const resolves = !!rejected && (named ?? packet.shots.map(s => s.id)).some(approves);
    const shotDirections = sceneDirectionSnapshots(sceneObj, sceneCards);
    const evidence = (id) => shotId === id ? packet.scoped : reviewPacket(episode, board, sceneNo, undefined, id, context).scoped;
    // An edit elsewhere in the scene does not answer an objection to a named shot.
    if (resolves && (unrevised(packet) || shotId && rejected.rejectedShots?.[shotId] === shotEvidence(board, shotId, packet.pictures) ||
        named?.some(id => approves(id) && sameEvidence(evidence(id), rejected.diagnostics?.scoped?.[id]))))
        throw new Error('camera_review_unresolved: revise the scene and recheck the outstanding findings' +
            (openShotIds ? ', or keep each unrevised shot in openShotIds' : ''));
    const answered = peers.open.filter(peer => approves(peer.shotId));
    for (const peer of answered) {
        if (shotId && peer.unchanged)
            throw Error('camera_review_unresolved: revise the rejected shot ' + shotId + ' before approval.');
        if (unrevised(reviewPacket(episode, board, sceneNo, undefined, peer.shotId, context)))
            throw Error('camera_review_unresolved: revise the rejected ' + (peer.shotId ?? 'scene') + ' before approving this scope.');
    }
    if ((resolves || answered.length) && !review.corrections)
        throw new Error('camera_review_resolution_required: describe the correction verified against the previous findings');
    const rejectedShots = review.verdict === 'needs_changes' && ownShots
        ? Object.fromEntries(packet.shots.filter(({ id }) => openShotIds?.includes(id) ?? true).map(({ id }) => [id, shotEvidence(board, id, packet.pictures)])) : undefined;
    const approvedBaseline = review.verdict === 'ready'
        ? shotDirections
        : previous.record?.approvedBaseline ?? (previous.record?.verdict === 'ready' ? previous.record.shotDirections : undefined);
    const lightingSnapshots = Object.fromEntries(sceneCards.flatMap((card, idx) => {
        const id = card.id ?? 'shot-' + (idx + 1);
        const snap = effectiveShotLightingSnapshot(sceneObj, sceneCards, card.id);
        return snap ? [[id, snap]] : [];
    }));
    const prevLighting = previous.record?.diagnostics?.lighting;
    const approvedLightingBaseline = review.verdict === 'ready'
        ? (Object.keys(lightingSnapshots).length ? lightingSnapshots : undefined)
        : prevLighting?.approvedBaseline ?? (previous.record?.verdict === 'ready' ? prevLighting?.snapshots : undefined);
    const lightingDiag = (Object.keys(lightingSnapshots).length || Object.keys(lightingObservations).length || approvedLightingBaseline)
        ? {
            ...(Object.keys(lightingSnapshots).length ? { snapshots: lightingSnapshots } : {}),
            ...(approvedLightingBaseline ? { approvedBaseline: approvedLightingBaseline } : {}),
            ...(Object.keys(lightingObservations).length ? { observations: lightingObservations } : {}),
        }
        : undefined;
    const receipt = (scoped, approvedBaseline) => receiptSchema.parse({
        version: 1, sceneNo, revision: packet.base, directionRevision: packet.directionRevision, pictures: packet.pictures,
        diagnostics: { ...packet.diagnostics, ...(ownShots ? { scoped } : {}), ...(openShotIds ? { openShotIds } : {}), ...(Object.keys(attention).length ? { attention } : {}), ...(lightingDiag ? { lighting: lightingDiag } : {}) }, shotDirections, ...(rejectedShots ? { rejectedShots } : {}), ...(approvedBaseline ? { approvedBaseline } : {}),
        reviewedAt: new Date(Math.max(Date.now(), (Date.parse(peers.latest) || 0) + 1)).toISOString(), ...review,
        ...(rejected && review.verdict === 'ready' ? { correctedRevision: rejected.revision } : {}),
    });
    // Each remaining shot of a scene reading passes the same check its gate will run. One that does not stays with the scene decision.
    const approved = !ownShots ? [] : shotId ? [[shotId, packet.scoped]] : review.verdict === 'needs_changes' && !openShotIds ? [] :
        packet.shots.filter(({ id }) => /^s[0-9]{4,}$/.test(id) && !openShotIds?.includes(id)).flatMap(({ id }) => {
            const { scoped } = reviewPacket(episode, board, sceneNo, undefined, id, context);
            const credit = sceneCredit(receipt({ [id]: scoped }, approvedBaseline), id);
            return credit && reviewPacket(episode, board, sceneNo, undefined, id, context, credit).status === 'ready' ? [[id, scoped]] : [];
        });
    const record = receipt(Object.fromEntries([...approved, ...(openShotIds ?? []).map(id => [id, evidence(id)])]), openShotIds && approved.length
        ? { ...approvedBaseline, ...Object.fromEntries(approved.map(([id]) => [id, shotDirections[id]])) } : approvedBaseline);
    const directory = join(episode, 'storyboard'), file = join(directory, 'scenes.js');
    const observed = Object.fromEntries(Object.values(packet.pictures).map(p => [resolve(directory, p.path), p.sha256]));
    mkdirSync(dirname(previous.file), { recursive: true });
    const temporary = previous.file + '.' + randomUUID() + '.tmp';
    try {
        writeFileSync(temporary, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        replaceBoardFile(directory, temporary, previous.file, { ...observed, ...peers.guards,
            [join(directory, 'story-cycles.json')]: packet.cycleHash, [previous.file]: previous.hash, [notes.file]: notes.hash,
            [file]: expectedFileHash ?? createHash('sha256').update(readFileSync(file)).digest('hex') });
    }
    finally {
        rmSync(temporary, { force: true });
    }
    // The caller gets back the revision it reviewed.
    return { ...record, revision: packet.revision };
}
/** Confined, bounded readiness check for production gates (never crashes recovery or escapes channel). */
function selectedReview(episode, board, sceneNo, root, id) {
    const full = receiptAt(episode, sceneNo, root);
    const candidate = id && /^s[0-9]{4,}$/.test(id) && board.SCENES?.some(s => s.id === id && s.scene === sceneNo) &&
        load('../../skills/storyboard/references/shot-video.js').isShotVideo(board) ? id : undefined;
    const local = candidate ? receiptAt(episode, sceneNo, root, candidate) : undefined;
    const evidence = { [full.file]: full.hash };
    if (local)
        evidence[local.file] = local.hash;
    const useLocal = local && (!full.record || local.record && (local.record.reviewedAt > full.record.reviewedAt ||
        local.record.reviewedAt === full.record.reviewedAt && local.record.verdict === 'needs_changes'));
    const before = useLocal ? local : full;
    return { before, evidence, candidate, scope: useLocal ? candidate : undefined };
}
/** Reuse work only within one synchronous inspection of one board. Never retain this across tool calls. */
export function cameraReadinessSnapshot(episode, board, confineRoot, boardSha256) {
    let context;
    const memo = new Map();
    const shared = { memo, boardSha256, context: () => context ??= cameraContext(episode, board, confineRoot) };
    return (sceneNo, shotId) => cameraReadiness(episode, board, sceneNo, confineRoot, shotId, shared);
}
/** What prepare already refuses for one shot, before a reader starts. One context serves the whole inspection. */
export function cameraInspection(episode, board) {
    const check = cameraReadinessSnapshot(episode, board);
    return (sceneNo, shotId) => {
        const { status, reason, blockedBy } = check(sceneNo, shotId);
        return { status, reason, problems: blockedBy };
    };
}
// A scene-level decision and a later shot correction can disagree. Report each in its own scope.
export function cameraStatusSummary(check, episode, sceneNo, shotIds, shotId) {
    const { evidenceFiles, ...summary } = check(sceneNo, shotId);
    const shotOverrides = shotId ? [] : shotIds.flatMap(id => {
        if (!id || !/^s[0-9]{4,}$/.test(id))
            return [];
        try {
            if (!lstatSync(join(episode, '.work', 'scene-camera-reviews', sceneNo + '-' + id + '.json'), { throwIfNoEntry: false }))
                return [];
        }
        catch { /* Let the bounded read report an inaccessible override. */ }
        const { evidenceFiles: _files, sceneNo: _scene, ...own } = check(sceneNo, id);
        if (own.status === summary.status && own.revision === summary.revision && own.reason === summary.reason)
            return [];
        return [{ shotId: id, ...own }];
    });
    const recheckShotIds = shotId ? undefined : recheckShots(check, sceneNo, shotIds, summary.status);
    return { ...summary, ...(shotId ? { shotId } : {}), ...(recheckShotIds ? { recheckShotIds } : {}), ...(shotOverrides.length ? { shotOverrides } : {}) };
}
/** The shots still to be read when others in the scene hold their own approval. Empty: no shot is left to read. Undefined: read the scene. */
export function recheckShots(check, sceneNo, shotIds, status) {
    if (status === 'ready' || shotIds.some(id => !id || !/^s[0-9]{4,}$/.test(id)))
        return undefined;
    const open = shotIds.filter(id => check(sceneNo, id).status !== 'ready');
    return open.length < shotIds.length ? open : undefined;
}
export function evaluateSceneCameraReadiness(episode, board, sceneNo, confineRoot, shotId) {
    return cameraReadiness(episode, board, sceneNo, confineRoot, shotId);
}
function cameraReadiness(episode, board, sceneNo, confineRoot, shotId, shared) {
    const evidenceFiles = {};
    let own;
    const context = shared?.context ?? (() => own ??= cameraContext(episode, board, confineRoot));
    try {
        const { before, evidence, candidate, scope } = selectedReview(episode, board, sceneNo, confineRoot, shotId);
        // A scene receipt can speak for a shot, yet only that shot's own defects stop a reader from reviewing it.
        const scoped = (row) => ({ ...row, evidenceFiles: { ...row.evidenceFiles, ...evidence },
            ...(candidate && !scope && row.blockedBy.length ? { blockedBy: reviewPacket(episode, board, sceneNo, confineRoot, candidate, context()).blockedBy } : {}) });
        const key = before.file + ':' + before.hash + (shotId ? '' : ':scene');
        const credited = (status) => {
            const credit = status === 'ready' || scope ? undefined : sceneCredit(before.record, candidate);
            const packet = credit && reviewPacket(episode, board, sceneNo, confineRoot, candidate, context(), credit);
            return packet?.status === 'ready' ? { credit: credit, packet } : undefined;
        };
        const settled = (row) => {
            const held = credited(row.status);
            if (!held)
                return scoped(row);
            const { status, revision, blockedBy } = held.packet;
            const files = { ...row.evidenceFiles, ...evidence };
            for (const pic of Object.values(before.record?.pictures ?? {}))
                delete files[resolve(episode, 'storyboard', pic.path)];
            for (const pic of Object.values(held.credit.diagnostics.scoped[candidate].pictures))
                files[resolve(episode, 'storyboard', pic.path)] = pic.sha256;
            return { sceneNo, status: status, revision, blockedBy, evidenceFiles: files };
        };
        const cached = shared?.memo.get(key);
        if (cached)
            return settled(cached);
        const packet = reviewPacket(episode, board, sceneNo, confineRoot, scope, context());
        const notes = playbackNotes().receipt(join(episode, 'storyboard'), sceneNo);
        evidenceFiles[join(episode, 'storyboard', 'story-cycles.json')] = packet.cycleHash;
        evidenceFiles[before.file] = before.hash;
        evidenceFiles[notes.file] = notes.hash;
        const scenesFile = join(episode, 'storyboard', 'scenes.js');
        if (shared?.boardSha256)
            evidenceFiles[scenesFile] = shared.boardSha256;
        else {
            const scenesBytes = readBoundedBytes(scenesFile, confineRoot);
            evidenceFiles[scenesFile] = scenesBytes ? createHash('sha256').update(scenesBytes).digest('hex') : null;
        }
        for (const picture of Object.values(before.record?.pictures ?? {})) {
            const picPath = resolve(episode, 'storyboard', picture.path);
            evidenceFiles[picPath] = picture.sha256;
        }
        let status = packet.status;
        if (!shotId && status === 'ready') {
            const peers = relatedReviews(episode, board, sceneNo, undefined, packet, confineRoot);
            status = sceneDecision(episode, board, packet, peers, confineRoot, context());
            Object.assign(evidenceFiles, peers.guards);
        }
        const { revision, blockedBy, changedShotIds, sharedChanged, changeScope = status === 'stale' && packet.status !== 'stale' ? 'unknown' : undefined } = packet;
        const result = { sceneNo, status: status, revision, blockedBy,
            ...(changedShotIds ? { changedShotIds, sharedChanged } : {}), ...(changeScope ? { changeScope } : {}), evidenceFiles };
        // The chosen scene receipt may be shared. Every shot still guards its own override.
        shared?.memo.set(key, result);
        return settled(result);
    }
    catch (error) {
        evidenceFiles[receiptFile(episode, sceneNo)] = null;
        const reason = error.message;
        return { sceneNo, status: 'invalid', revision: null, reason, blockedBy: [reason], evidenceFiles };
    }
}
/** Check the same receipt again under the board writer's compare-and-replace lock. */
export function requireSceneCameraReviews(episode, board, sceneNumbers, guards, collectingMatchedImage = false, shotId) {
    let context;
    for (const sceneNo of new Set(sceneNumbers)) {
        const { before, evidence, candidate, scope } = selectedReview(episode, board, sceneNo, undefined, shotId);
        let packet = reviewPacket(episode, board, sceneNo, undefined, scope, context ??= cameraContext(episode, board));
        let pictures = before.record?.pictures;
        const credit = packet.status === 'ready' || scope ? undefined : sceneCredit(before.record, candidate);
        const own = credit && reviewPacket(episode, board, sceneNo, undefined, candidate, context, credit);
        if (own && (own.status === 'ready' || collectingMatchedImage && own.reviewedInputs && !packet.reviewedInputs)) {
            packet = own;
            pictures = credit.diagnostics.scoped[candidate].pictures;
        }
        const notes = playbackNotes().receipt(join(episode, 'storyboard'), sceneNo);
        const { status, cycleHash, reviewedInputs } = packet;
        if (!shotId && before.record?.verdict === 'ready') {
            const peers = relatedReviews(episode, board, sceneNo, undefined, packet);
            if (peers.open.length || sceneDecision(episode, board, packet, peers, undefined, context) !== status)
                throw Error('camera_review_required: review the newer shot decisions in scene ' + sceneNo);
            Object.assign(evidence, peers.guards);
        }
        if (status !== 'ready' && !(collectingMatchedImage && reviewedInputs))
            throw new Error('camera_review_required: scene ' + sceneNo + ' is ' + status +
                '. Use scene_camera_review prepare, independently review the camera, resolve findings, and record the current scene before drafting prompts.');
        if (guards) {
            guards[join(episode, 'storyboard', 'story-cycles.json')] = cycleHash;
            Object.assign(guards, evidence);
            guards[notes.file] = notes.hash;
            for (const picture of Object.values(pictures ?? {}))
                guards[resolve(episode, 'storyboard', picture.path)] = picture.sha256;
        }
    }
}
