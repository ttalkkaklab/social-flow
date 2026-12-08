import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { replaceBoardFile, routingHash } from './routing-files.js';
import { placedJoinAudio } from './opening-review.js';
import { resolvedDirection, sceneCameraMoves } from './video-prompt.js';
const load = createRequire(import.meta.url);
const text = z.string().trim().min(1);
const assessment = z.object({ shotIds: z.array(text).min(1), observation: text, alternative: text, reason: text,
    modelDiscretion: z.literal(true).optional().describe('For one legacy shot without a camera decision, explicitly leave its camera to the model and explain why.') }).strict();
export const cameraAssessment = z.object({
    reviewer: text, independent: z.literal(true), verdict: z.enum(['ready', 'needs_changes']), assessments: z.array(assessment).min(1),
    corrections: text.optional().describe('How the current scene resolves the previous open review.'),
}).strict();
const pictureEvidence = z.record(z.object({ path: text, sha256: z.string().nullable() }));
const receiptSchema = cameraAssessment.extend({
    directionRevision: z.string().optional(), pictures: pictureEvidence.optional(),
    version: z.literal(1), sceneNo: z.number().int().positive(), revision: z.string().regex(/^[a-f0-9]{64}$/), reviewedAt: z.string(),
    correctedRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
function receiptAt(episode, sceneNo) {
    const file = join(episode, '.work', 'scene-camera-reviews', sceneNo + '.json');
    let raw;
    try {
        raw = readFileSync(file);
    }
    catch (err) {
        if (err.code === 'ENOENT')
            return { file, hash: null, record: null };
        throw err;
    }
    const record = receiptSchema.parse(JSON.parse(raw.toString('utf8')));
    if (record.sceneNo !== sceneNo)
        throw new Error('camera_review_invalid: unexpected scene in ' + file);
    return { file, hash: createHash('sha256').update(raw).digest('hex'), record };
}
function cameraCoverage(board, scene, cards) {
    const parts = new Map(scene?.parts?.map(part => [part.from, part]));
    const hasMove = (value) => typeof value === 'string' &&
        (/^(?:hold|fixed|static|locked(?:[- ]off)?)[.!]?$/i.test(value.trim()) || sceneCameraMoves(value).length > 0);
    let partCamera = scene?.videoDirection?.camera;
    const unresolvedShotIds = cards.flatMap((card, index) => {
        const part = card.id && parts.get(card.id);
        if (part)
            partCamera = part.videoDirection?.camera ?? scene?.videoDirection?.camera;
        const mode = card.shot?.render?.mode;
        if (mode && mode !== 'generated_video' && mode !== 'still_camera')
            return [];
        const camera = resolvedDirection(scene, [card]).shots[0]?.camera;
        const still = card.shot?.render?.camera;
        const decided = mode === 'still_camera' ? !!still?.effect :
            camera?.id || hasMove(card.visual?.camera?.movement) || hasMove(partCamera) ||
                hasMove(scene?.directionDefaults?.cameraPolicy) || hasMove(card.visual?.camera?.path) || hasMove(card.timeline?.framing);
        return decided ? [] : [card.id ?? 'shot-' + (index + 1)];
    });
    return { unresolvedShotIds, allowsModelDiscretion: board.STORY?.shotBoundaryVersion === undefined };
}
function missingCameraDecisions(coverage, review) {
    const delegated = new Set(review.assessments.filter(row => coverage.allowsModelDiscretion &&
        row.modelDiscretion && row.shotIds.length === 1).map(row => row.shotIds[0]));
    return coverage.unresolvedShotIds.filter(id => !delegated.has(id));
}
// Bind the compositions a reviewer could inspect. Newly generated pictures can fill empty
// slots; replacing or removing an already reviewed picture requires another review.
function registeredPictures(episode, scene, cards, nextOpening, nextScene) {
    const pictures = {};
    const digests = new Map();
    function add(slot, path) {
        if (typeof path !== 'string' || !path)
            return;
        const file = resolve(episode, 'storyboard', path);
        if (!digests.has(file)) {
            const stat = statSync(file, { throwIfNoEntry: false });
            digests.set(file, stat?.isFile() ? createHash('sha256').update(readFileSync(file)).digest('hex') : null);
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
export function cameraReviewPacket(episode, board, sceneNo) {
    const scene = board.STRUCTURE?.scenes?.find(s => s.no === sceneNo);
    const cards = (board.SCENES ?? []).filter(s => s.scene === sceneNo);
    if (!cards.length)
        throw new Error('camera_review_scene_missing: no shots in scene ' + sceneNo);
    const { boardDirection } = load('../../skills/_shared/episode-authoring/storyboard.js');
    const contract = load('../../skills/storyboard/references/structure-contract.js');
    const edits = contract.sceneEditReview(board, undefined, placedJoinAudio(board, join(episode, 'storyboard')));
    const edit = edits.find((row) => row.scene === sceneNo);
    const nextOpening = edit?.incoming && board.SCENES?.find(shot => shot.scene === edit.nextScene && !['broll', 'outro'].includes(shot.type ?? ''));
    const nextScene = edit?.nextScene && board.STRUCTURE?.scenes.find(row => row.no === edit.nextScene);
    const directionRevision = routingHash([boardDirection({ FORMAT: board.FORMAT, STRUCTURE: { scenes: scene ? [scene] : [] }, SCENES: cards }),
        ...(edit ? [edit] : []),
        ...(nextOpening ? [boardDirection({ SCENES: [nextOpening] })] : []),
        cards.map(s => [s.edit, s.visual?.camera, s.pictureSources?.shot_reference?.opening]),
        ...(scene ? [scene, ...scene.parts ?? []].flatMap((part, i) => {
            const end = part.videoDirection?.referenceContinuity?.closingReference;
            return end ? [[i, end]] : [];
        }) : [])]);
    const { record } = receiptAt(episode, sceneNo);
    const coverage = cameraCoverage(board, scene, cards);
    const pictures = registeredPictures(episode, scene, cards, nextOpening, nextScene);
    const revision = routingHash([directionRevision, pictures]);
    // A newly named composition changes the model's reference set. An ordinary
    // first picture in an existing frame slot can still be completed after review.
    const newComposition = Object.keys(pictures).some(slot => slot.includes('-composition-') && !record?.pictures?.[slot]);
    const current = record?.directionRevision === directionRevision && record.pictures && !newComposition &&
        Object.entries(record.pictures).every(([slot, seen]) => pictures[slot]?.path === seen.path && pictures[slot]?.sha256 === seen.sha256);
    const stale = !current || (record?.verdict === 'ready' && missingCameraDecisions(coverage, record).length > 0);
    const status = !record ? 'missing' : stale ? 'stale' : record.verdict;
    const shots = cards.map((s, i) => ({
        id: s.id ?? 'shot-' + (i + 1), action: s.summary ?? s.title, camera: s.visual?.camera, framing: s.shot?.size,
        techniques: s.shot?.techniques, performance: s.performance, dialogue: s.narration?.map(n => [n.speaker, n.tts]),
        design: s.shot?.videoDesign, guideFrames: s.visual?.guideFrames, opening: s.visual?.frames?.start,
        transition: s.timeline?.transitionCue ?? s.transitionCue ?? s.timeline?.transition, edit: s.edit,
    }));
    return { sceneNo, revision, directionRevision, pictures, status, cameraCoverage: coverage, sceneEdit: edit, sceneEditFindings: edit ? contract.sceneEditFindings([edit]) : [], scene: { place: scene?.place, event: scene?.event, turn: scene?.turn,
            direction: scene?.directionDefaults, exit: scene?.exitTransition, pictures: scene?.pictureBeats,
            parts: scene ? [scene, ...scene.parts ?? []].map(p => ({ from: 'from' in p ? p.from : shots[0].id,
                entryTransition: 'from' in p ? p.entryTransition ?? { transition: 'cut' } : undefined, camera: p.videoDirection?.camera, continuity: p.videoDirection?.referenceContinuity })) : [] },
        shots, lastReview: record };
}
export function recordSceneCameraReview(episode, board, sceneNo, expectedRevision, input, expectedFileHash) {
    const review = cameraAssessment.parse(input);
    const previous = receiptAt(episode, sceneNo);
    const packet = cameraReviewPacket(episode, board, sceneNo);
    if (packet.revision !== expectedRevision)
        throw new Error('camera_review_stale: prepare the current scene before recording its review');
    const ids = new Set(packet.shots.map(s => s.id));
    const assessed = new Set(review.assessments.flatMap(row => row.shotIds));
    if (assessed.size !== ids.size || [...ids].some(id => !assessed.has(id)))
        throw new Error('camera_review_coverage: cover exactly the shots in the prepared scene');
    const { cameraCoverage: coverage } = packet;
    if (review.assessments.some(row => row.modelDiscretion && (!coverage.allowsModelDiscretion || row.shotIds.length !== 1 ||
        !coverage.unresolvedShotIds.includes(row.shotIds[0]))))
        throw new Error('camera_review_discretion_scope: reserve modelDiscretion for one legacy shot with no authored camera choice');
    const missing = missingCameraDecisions(coverage, review);
    if (review.verdict === 'ready' && missing.length)
        throw new Error('camera_review_direction_missing: choose a camera move, a deliberate hold or an applicable scene or part camera policy for ' +
            missing.join(', ') + (coverage.allowsModelDiscretion ? '. To leave a legacy shot to the model, explain that decision in its own assessment with modelDiscretion:true.' : '.'));
    if (review.verdict === 'ready' && previous.record?.verdict === 'needs_changes' && previous.record.revision === packet.revision)
        throw new Error('camera_review_unresolved: revise the scene and recheck the outstanding findings');
    const resolves = review.verdict === 'ready' && previous.record?.verdict === 'needs_changes';
    if (resolves && !review.corrections)
        throw new Error('camera_review_resolution_required: describe the correction verified against the previous findings');
    const record = { version: 1, sceneNo, revision: packet.revision, directionRevision: packet.directionRevision, pictures: packet.pictures, reviewedAt: new Date().toISOString(), ...review,
        ...(resolves ? { correctedRevision: previous.record.revision } : {}) };
    const directory = join(episode, 'storyboard'), file = join(directory, 'scenes.js');
    const observed = Object.fromEntries(Object.values(packet.pictures).map(p => [resolve(directory, p.path), p.sha256]));
    mkdirSync(dirname(previous.file), { recursive: true });
    const temporary = previous.file + '.' + randomUUID() + '.tmp';
    try {
        writeFileSync(temporary, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        replaceBoardFile(directory, temporary, previous.file, { ...observed, [previous.file]: previous.hash,
            [file]: expectedFileHash ?? createHash('sha256').update(readFileSync(file)).digest('hex') });
    }
    finally {
        rmSync(temporary, { force: true });
    }
    return record;
}
/** Check the same receipt again under the board writer's compare-and-replace lock. */
export function requireSceneCameraReviews(episode, board, sceneNumbers, guards) {
    for (const sceneNo of new Set(sceneNumbers)) {
        const before = receiptAt(episode, sceneNo);
        const { status } = cameraReviewPacket(episode, board, sceneNo);
        if (status !== 'ready')
            throw new Error('camera_review_required: scene ' + sceneNo + ' is ' + status +
                '. Use scene_camera_review prepare, independently review the camera, resolve findings, and record the current scene before drafting prompts.');
        if (guards) {
            guards[before.file] = before.hash;
            for (const picture of Object.values(before.record?.pictures ?? {}))
                guards[resolve(episode, 'storyboard', picture.path)] = picture.sha256;
        }
    }
}
