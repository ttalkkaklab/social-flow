import { parseInput } from './tool-define.js';
import { retentionPoint, cohort, compareRetention, cohortRate } from './return-metrics.js';
import { actionResolveSchema, resolveAction, actionResidual, verifyActionBoard } from './action-spec.js';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { basename, dirname, join, relative, sep } from 'node:path';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { cameraAssessment, cameraContext, cameraReadinessSnapshot, compactCameraPacket, compactCameraRecord, cameraStatusSummary, cameraReviewPacket, observation, recheckShots, recordObservation, recordSceneCameraReview, requireSceneCameraReviews } from './scene-camera-review.js';
import { actingDirectionIssue, checkDraftCamera, sceneTurnDirection } from './video-prompt.js';
import { withoutShotClocks } from './scene-prompt.js';
import { refreshAuthoringReview } from './video-review.js';
import { sceneVideoDirectionSchema } from './msr-opening.js';
import { authoringGuard, episodePerformance, readAuthoringStatus, requirePromptHandoff } from './production-workflow.js';
import { requireReadyProject } from './project.js';
import { replaceBoardFile } from './routing-files.js';
import { boardWriteReceipt, previewShotComposition, compositionPreviewSchema, bindAuthoredPrompt, boardCameraDirections, episodeCameraWording, patchImageDrafts, PLUGIN_ROOT, promptHolder, readBoard, REFERENCES_DIR, serializeBoard, storyboardApplySchema } from './storyboard.js';
import { bindShotDraft, checkActionDraft, actionDraftIssue, requireRevisedDirection, staleShotPrompt } from './shot-composition.js';
import { memoryRead, memoryPreview, memoryAccept, readMemory, previewMemory, stageMemory, acceptMemory } from './character-memory.js';
import { rehearsalSchema, rehearse } from './action-rehearsal.js';
const load = nodeModule.createRequire(import.meta.url);
function returnViewing() { return load('../../skills/_shared/episode-authoring/return-viewing.js'); }
export const returnPlanSchema = lstatSync(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/return-viewing.js'), { throwIfNoEntry: false })
    ? returnViewing().schema : { type: 'object' };
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const revision = z.string().regex(/^[a-f0-9]{64}$/);
const episodeSchema = z.object({ episode: z.string().min(1).describe("Episode directory under the configured project's episodes folder.") }).strict();
const document = z.union([
    z.object({ content: z.string().min(1), expectedSha256: revision.nullable() }).strict(),
    z.object({ expectedSha256: revision, edits: z.array(z.object({
            find: z.string().min(1), replace: z.string(),
        }).strict()).min(1).max(100).describe('Unique literal excerpts of the original in document order, without overlap.') }).strict(),
]);
const lineEdit = z.object({
    beat: z.number().int().positive(), event: z.number().int().positive(), text: z.string().trim().min(1),
    speaker: z.object({ character: z.string().min(1), label: z.string().min(1) }).strict().optional(),
}).strict();
const detailDocument = z.union([document, z.object({ expectedSha256: revision, lineEdit }).strict()]);
const answer = z.string().trim().min(1);
const storyStages = z.object({ lack: answer, goal: answer, obstacle: answer, choice: answer, change: answer }).strict();
const promptRead = episodeSchema.extend({
    sceneNos: z.array(z.number().int().positive()).min(1).max(100).refine(rows => new Set(rows).size === rows.length, 'Name each scene once').optional()
        .describe('Return only these scenes, by their board numbers: image drafts, camera plans, reviews, ranges, groups and video prompts. Omit for the whole episode.'),
}).strict();
const storyRead = episodeSchema.extend({
    previous: z.string().refine(name => /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(name), 'Name an episode folder beside this one, without a path.').optional()
        .describe('The episode this one follows, as its folder name. Use it before a synopsis records promises.previous, or for a standalone episode with a returning cast.'),
}).strict();
const storyWrite = episodeSchema.extend({
    expectedStoryboardSha256: revision.nullable(), expectedSynopsisSha256: revision.nullable().optional(),
    expectedStoryStagesSha256: revision.nullable().optional(), storyStages: storyStages.optional(),
    synopsis: document.optional(), detail: detailDocument.optional(), dryRun: z.boolean().optional(),
}).refine(input => input.storyStages || input.synopsis || input.detail, 'Supply storyStages, synopsis or detail');
const videoPrompt = z.object({ sceneNo: z.number().int().positive(),
    part: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/).optional().describe('Copy part from prompt_read.videoPrompts. For videoPromptScope=shot this is required for every shot, including the first. For scene_or_part omit it for the opening and use a letter for each later part.'),
    prompt: sceneVideoDirectionSchema.shape.prompt.unwrap() }).strict();
const promptWrite = episodeSchema.extend({
    expectedBoardRevision: revision, expectedSha256: revision,
    imagePromptDrafts: storyboardApplySchema.shape.imagePromptDrafts,
    videoPrompts: z.array(videoPrompt).min(1).optional(),
}).refine(input => input.imagePromptDrafts || input.videoPrompts, 'Supply imagePromptDrafts or videoPrompts');
const cameraShot = z.string().regex(/^s[0-9]{4,}$/);
const cameraItem = z.object({
    sceneNo: z.number().int().positive(), shotId: cameraShot.optional().describe('One shot of a shot-video scene. Omit for the whole scene.'),
    expectedRevision: revision.optional().describe('For record, the revision this reader was given for this scope.'),
    review: cameraAssessment.optional().describe('For record, the findings the reader returned for this scope alone.'),
}).strict();
const cameraReview = episodeSchema.extend({
    items: z.array(cameraItem).min(1).max(100).optional().describe('Prepare or record several scopes in one call, instead of sceneNo. Each row succeeds or fails alone in results. Record rows need their own expectedRevision and review. Example: [{"sceneNo":1},{"sceneNo":2,"shotId":"s0004"}].'),
    compact: z.boolean().optional().describe('For prepare, list each picture file once in media and earlier reviews by receipt path in priorReviews. For record, return the verdict, revision and receipt path. Saved receipts stay complete.'),
    sceneNo: z.number().int().positive().optional(), action: z.enum(['status', 'prepare', 'record', 'observe']),
    sceneNos: z.array(z.number().int().positive()).min(1).max(100).optional().describe('For status, omit for all scenes or select scene numbers.'),
    shotId: cameraShot.optional().describe('Prepare or record one shot-video camera decision. Does not approve the scene.'),
    observation: observation.optional().describe('For observe, mark readable intervals in a selected shot without changing the approved board.'),
    expectedRevision: revision.optional().describe('For record or observe, use the revision returned by prepare.'),
    review: cameraAssessment.optional().describe('For record, supply the independent findings for every shot.'),
}).refine(input => {
    const inspect = !input.expectedRevision && !input.review && !input.observation;
    if (input.compact && !['prepare', 'record'].includes(input.action))
        return false;
    if (input.items)
        return inspect && !input.sceneNo && !input.sceneNos && !input.shotId &&
            (input.action === 'record' ? input.items.every(row => row.expectedRevision && row.review) :
                input.action === 'prepare' && input.items.every(row => !row.expectedRevision && !row.review));
    if (input.action === 'status')
        return inspect && !(input.sceneNo && input.sceneNos) && (!input.shotId || !!input.sceneNo);
    if (!input.sceneNo || input.sceneNos)
        return false;
    if (input.action === 'prepare')
        return inspect;
    return !!input.expectedRevision && (input.action === 'record' ? !!input.review && !input.observation : !!input.observation && !input.review);
}, 'Use status for sceneNos or prepare with sceneNo. Record and observe require sceneNo, expectedRevision and the matching review or observation. Prepare and record also take items alone, each record row with its own expectedRevision and review, and compact.')
    .refine(({ items = [] }) => items.every((row, i) => items.every((other, j) => i === j || row.sceneNo !== other.sceneNo ||
    !!row.shotId && !!other.shotId && row.shotId !== other.shotId)), 'camera_review_scope: name each scene or shot once. Send a scene and one of its shots in separate calls.');
/** The domain code a refusal starts with, and its whole text. A guarded write reports through its child process. */
function refusal(error) {
    const { message, stderr } = error;
    const text = String(stderr ?? '').trim() || message;
    return { code: /^[a-z]+(?:_[a-z0-9]+)+/.exec(text)?.[0] ?? 'camera_review_failed', message: text };
}
function reviewCamera(input) {
    const dir = directoryFor(input.episode, true);
    const { win, sha256 } = readBoard(dir);
    if (input.action === 'status') {
        const { shotId } = input;
        const cards = win.SCENES ?? [];
        if (shotId && (!shotVideo().isShotVideo(win) || cards.filter(c => c.scene === input.sceneNo && c.id === shotId).length !== 1))
            throw Error('camera_review_scope: select one shot in a shot-video scene');
        const numbers = input.sceneNos ?? (input.sceneNo ? [input.sceneNo] : cards.map(c => c.scene).filter((n) => typeof n === 'number'));
        const check = cameraReadinessSnapshot(input.episode, win, undefined, sha256);
        const scenes = [...new Set(numbers)].map(n => cameraStatusSummary(check, input.episode, n, cards.filter(card => card.scene === n).map(card => card.id), shotId));
        return { sha256, scenes };
    }
    let context;
    const prepare = (sceneNo, shotId) => {
        const packet = cameraReviewPacket(input.episode, win, sceneNo, undefined, shotId, context ??= cameraContext(input.episode, win));
        return input.compact ? compactCameraPacket(input.episode, packet) : packet;
    };
    const record = (sceneNo, expected, review, shotId) => {
        const receipt = recordSceneCameraReview(input.episode, win, sceneNo, expected, review, sha256, shotId);
        return input.compact ? compactCameraRecord(input.episode, receipt, shotId) : receipt;
    };
    if (input.items) {
        let moved = false;
        return { results: input.items.map(({ sceneNo, shotId, expectedRevision, review }, index) => {
                const target = { sceneNo, ...(shotId ? { shotId } : {}) };
                if (moved)
                    return { index, target, ok: false, error: { code: 'not_attempted',
                            message: 'not_attempted: scenes.js changed during this batch. Prepare this scope again and have it reviewed before recording.' } };
                try {
                    return { index, target, ok: true, value: input.action === 'prepare' ? prepare(sceneNo, shotId) : record(sceneNo, expectedRevision, review, shotId) };
                }
                catch (error) {
                    // Later rows were reviewed on the same board, so none of them can be saved once it moves.
                    moved = input.action === 'record' && hash(readFileSync(join(dir, 'scenes.js'))) !== sha256;
                    return { index, target, ok: false, error: refusal(error) };
                }
            }) };
    }
    const sceneNo = input.sceneNo;
    if (input.shotId && input.action === 'observe')
        throw Error('camera_review_scope: observations use the scene receipt');
    if (input.action === 'observe')
        return recordObservation(input.episode, win, sceneNo, input.expectedRevision, input.observation, sha256);
    return input.action === 'prepare' ? prepare(sceneNo, input.shotId) : record(sceneNo, input.expectedRevision, input.review, input.shotId);
}
function directoryFor(target, allowCameraReviewCopy = false) {
    const project = requireReadyProject(target);
    const episode = realpathSync(target);
    const [owner, work, ...copy] = relative(project.paths.episodes, episode).split(sep);
    const productionCopy = allowCameraReviewCopy && owner !== '..' && work === '.work' && copy.length > 0 &&
        lstatSync(join(project.paths.episodes, owner, 'storyboard', 'scenes.js'), { throwIfNoEntry: false })?.isFile();
    // Some workspaces mirror the same channel at the root via hard links.
    const shared = (name) => {
        const a = lstatSync(join(project.workspace, name), { throwIfNoEntry: false });
        const b = lstatSync(join(dirname(project.paths.episodes), name), { throwIfNoEntry: false });
        return a?.isFile() && b?.isFile() && a.dev === b.dev && a.ino === b.ino;
    };
    const mirror = dirname(episode) === join(project.workspace, 'episodes') && shared('profile.md') && shared('assets/catalog.md');
    if (!lstatSync(target).isDirectory() || dirname(episode) !== project.paths.episodes && !productionCopy && !mirror)
        throw new Error("Supply an episode in the configured project's episodes folder");
    const directory = join(episode, 'storyboard');
    if (!lstatSync(directory).isDirectory())
        throw new Error('Expected a storyboard directory in the episode');
    for (const name of ['scenes.js', 'story-stages.json', 'synopsis.md', 'scenario.md']) {
        const info = lstatSync(join(directory, name), { throwIfNoEntry: false });
        if (info && !info.isFile())
            throw new Error('Expected a regular file: ' + name);
    }
    return directory;
}
function bytesAt(file) {
    try {
        return readFileSync(file);
    }
    catch (error) {
        if (error.code === 'ENOENT')
            return null;
        throw error;
    }
}
function readDocument(file) {
    const bytes = bytesAt(file);
    return { content: bytes?.toString('utf8') ?? null, sha256: bytes === null ? null : hash(bytes) };
}
function readStory({ episode, previous }) {
    const dir = directoryFor(episode);
    if (previous === basename(dirname(dir)))
        throw new Error('previous_self: previous names this episode');
    const board = bytesAt(join(dir, 'scenes.js'));
    const detail = readDocument(join(dir, 'scenario.md'));
    const { prose, findings } = load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/story.js')).scenarioDocument(detail.content);
    const synopsis = readDocument(join(dir, 'synopsis.md'));
    const plans = load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/synopsis-plan.js'));
    const { pacing, knowledge, archived } = episodePerformance(dir);
    const cuts = load(join(REFERENCES_DIR, 'cut-review.js'));
    const units = cuts.scriptUnits(detail.content);
    const preview = synopsis.content && plans.savedSynopsis(synopsis.content, { archived });
    const stageFile = readDocument(join(dir, 'story-stages.json'));
    const { episodeCoverage } = load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/story-promises.js'));
    return { ...returnViewing().episode(dir), ...(units && { cutReview: { events: units.map((u) => u.id), findings: cuts.inspectCuts(units) } }), ...(knowledge && { knowledge }), ...(pacing && { pacing }), ...(synopsis.content || detail.content ? { promiseCoverage: episodeCoverage(dir, { synopsis: synopsis.content, scenario: detail.content }) } : {}),
        ...plans.readStoryStages(stageFile.content), storyStagesSha256: stageFile.sha256,
        synopsis, ...(preview ? (preview.presentation ? { synopsisPresentation: preview.presentation } : { synopsisFindings: preview.findings }) : {}),
        // The detailed story cites this in scenario-json.synopsisRevision; a writer who did not save the synopsis has no other source for it.
        ...(preview?.revision ? { synopsisRevision: preview.revision } : {}), detail, ...(detail.content?.includes('{{dialogue:') ? { renderedDetail: prose } : {}), ...(findings.length ? { dialogueFindings: findings } : {}),
        // Sheet speech notes and the previous episode's lines, for the writer and director only.
        ...load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/cast-context.js')).castContext(dir, { synopsis: synopsis.content, previous }),
        boardSha256: board === null ? null : hash(board) };
}
function storyDocument(dir, name, input) {
    if ('content' in input)
        return { name, ...input };
    const current = readDocument(join(dir, name));
    const { expectedSha256 } = input;
    if (current.content === null || current.sha256 !== expectedSha256)
        throw Error('head_moved: reread ' + name + ' before editing. sha256=' + current.sha256);
    const original = current.content;
    if ('lineEdit' in input) {
        const story = load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/story.js'));
        return { name, content: story.editScenarioLine(original, input.lineEdit), expectedSha256 };
    }
    let cursor = 0, content = '';
    for (const [i, { find, replace }] of input.edits.entries()) {
        const at = original.indexOf(find);
        if (at < cursor || original.indexOf(find, at + 1) >= 0)
            throw Error('story_edit_conflict: ' + name + ' edits[' + i + '] must match once in the original, after prior edits');
        content += original.slice(cursor, at) + replace;
        cursor = at + find.length;
    }
    return { name, content: content + original.slice(cursor), expectedSha256, requireOriginal: true };
}
function writeStory(input) {
    const { episode, dryRun, synopsis, detail, storyStages, ...guards } = input;
    const dir = directoryFor(episode);
    const documents = [...(storyStages ? [{ name: 'story-stages.json', content: JSON.stringify(storyStages, null, 2) + '\n', expectedSha256: guards.expectedStoryStagesSha256 }] : []),
        ...(synopsis ? [storyDocument(dir, 'synopsis.md', synopsis)] : []), ...(detail ? [storyDocument(dir, 'scenario.md', detail)] : [])];
    const command = join(REFERENCES_DIR, 'revise-story-documents.js');
    const result = spawnSync(process.execPath, [command, dir, '-', ...(dryRun ? ['--dry-run'] : [])], { input: JSON.stringify({ ...guards, documents }), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (result.error)
        throw result.error;
    if (result.status !== 0)
        throw new Error(result.stderr.trim() || 'Story document writer failed');
    return JSON.parse(result.stdout);
}
const shotVideo = () => load(join(REFERENCES_DIR, 'shot-video.js'));
function videoPromptIssue(board, scene) {
    const cards = (board.SCENES ?? []).filter(card => card.scene === scene.no && !['broll', 'outro'].includes(card.type));
    return load(join(PLUGIN_ROOT, 'skills/storyboard/references/render-routing.js')).sceneVideoIssue(scene, cards);
}
/** Every spoken turn of a call in performance order, with the delivery cue prompt_write expects above its speaker line. */
function deliveryTurns(cards) {
    const { orderedSpeech } = load(join(REFERENCES_DIR, 'scene-direction.js'));
    const lines = cards.flatMap(card => orderedSpeech(card)).filter(line => line.tts?.trim());
    if (!lines.length)
        return undefined;
    const script = lines.map(line => line.tts);
    const compile = (line, localized) => withoutShotClocks(sceneTurnDirection(line.acting, line.tts, localized), script).trim();
    return lines.map(line => {
        const turn = { ...(line.id ? { id: line.id } : {}), speaker: line.speaker, words: line.tts, ...(line.delivery ? { delivery: line.delivery } : {}),
            ...(line.voiceoverKind ? { voiceoverKind: line.voiceoverKind } : {}) };
        const cueIssue = actingDirectionIssue(line);
        if (cueIssue)
            return { ...turn, cueIssue };
        try {
            const cue = compile(line, false);
            if (!cue)
                return turn;
            // A quoted phrase above the speaker line is read as one more spoken turn.
            return /["“”„«»「」『』]/u.test(cue) ? { ...turn, cueIssue: 'The cue quotes words, which a prompt reads as one more spoken turn: ' + cue } : { ...turn, cue };
        }
        catch (error) {
            // A cue in the story language. Flow adds it itself; a {id.voice} speaker line cannot carry it.
            try {
                const localCue = compile(line, true);
                return localCue ? { ...turn, localCue } : turn;
            }
            catch {
                return { ...turn, cueIssue: error.message };
            }
        }
    });
}
function readPrompts({ episode, sceneNos }) {
    const dir = directoryFor(episode);
    const { win, sha256 } = readBoard(dir);
    const { validatedRevisions, boardRevision, tracked } = readAuthoringStatus(dirname(dir), win);
    const known = new Set([...(win.STRUCTURE?.scenes ?? []).map(scene => scene.no), ...(win.SCENES ?? []).map(card => card.scene)]);
    const absent = sceneNos?.filter(no => !known.has(no)) ?? [];
    if (absent.length)
        throw new Error('Unknown scene ' + absent.join(', '));
    const chosen = (no) => !sceneNos || no !== undefined && sceneNos.includes(no);
    const sceneNumbers = [...new Set((win.SCENES ?? []).map(s => s.scene).filter((n) => typeof n === 'number' && chosen(n)))];
    const check = cameraReadinessSnapshot(episode, win, undefined, sha256);
    const cameraReviews = sceneNumbers.map(n => {
        // The camera status names each defect. Repeating it on every prompt read adds nothing a prompt writer can fix.
        const { evidenceFiles, blockedBy, ...summary } = check(n);
        const recheckShotIds = recheckShots(check, n, (win.SCENES ?? []).filter(card => card.scene === n).map(card => card.id), summary.status);
        return { ...summary, ...(recheckShotIds ? { recheckShotIds } : {}) };
    });
    const videoScenes = (win.STRUCTURE?.scenes ?? []).filter(scene => chosen(scene.no) && !videoPromptIssue(win, scene));
    const eligible = new Set(videoScenes.map(scene => scene.no));
    const { videoPromptScope, sceneCameraRanges, cameraParts } = boardCameraDirections(win, episodeCameraWording(episode));
    const videoCameraPlans = cameraParts.filter(part => eligible.has(part.sceneNo)).map(plan => {
        const draft = promptHolder(win, win, plan.sceneNo, plan.part).holder?.videoDirection?.prompt;
        if (draft && !plan.issue) {
            try {
                checkDraftCamera(draft, plan.shots);
            }
            catch (error) {
                return { ...plan, cameraPromptIssue: error.message };
            }
        }
        return plan;
    });
    const videoGroups = load(join(REFERENCES_DIR, 'shot-groups.js'));
    const cameraGroups = videoScenes.flatMap(scene => {
        const record = videoGroups.readGroups(dirname(dir), scene.no);
        return (record?.groups ?? []).map((group) => ({ sceneNo: scene.no, part: group.key, shotIds: group.shotIds, frames: group.frames }));
    });
    const grouped = new Set(cameraGroups.flatMap(group => group.shotIds));
    const sceneByNo = new Map((win.STRUCTURE?.scenes ?? []).map(scene => [scene.no, scene]));
    return { sha256, boardRevision, validatedRevisions, tracked, ...(sceneNos && { sceneNos }), cameraReviews, videoPromptScope,
        ...(cameraGroups.length ? { cameraGroups } : {}),
        sceneCameraRanges: sceneCameraRanges.filter(scene => eligible.has(scene.sceneNo)),
        shotDirections: (win.SCENES ?? []).filter(shot => chosen(shot.scene)).map(shot => {
            const plan = shot.shot;
            const view = shot.visual?.camera?.view;
            const resolvedLighting = plan?.light ?? sceneByNo.get(shot.scene ?? -1)?.directionDefaults?.lighting ?? plan?.space?.light;
            return {
                id: shot.id, scene: shot.scene,
                ...(plan?.size ? { size: plan.size } : {}),
                ...(plan?.angle ? { angle: plan.angle } : {}),
                ...(view ? { view } : {}),
                ...(plan?.feel ? { feel: plan.feel } : {}),
                ...(plan?.info ? { info: plan.info } : {}),
                ...(plan?.why ? { why: plan.why } : {}),
                ...(plan?.framing ? { framing: plan.framing } : {}),
                ...(plan?.composition ? { composition: plan.composition } : {}),
                ...(plan?.eyeline ? { eyeline: plan.eyeline } : {}),
                ...(plan?.lighting ? { lighting: plan.lighting } : {}),
                ...(plan?.light ? { light: plan.light } : {}),
                ...(resolvedLighting ? { resolvedLighting } : {}),
                ...(plan?.depth ? { depth: plan.depth } : {}),
            };
        }),
        videoCameraPlans,
        imagePromptDrafts: (win.SCENES ?? []).filter(shot => chosen(shot.scene)).flatMap(shot => [
            ...Object.entries(shot.visual?.imagePromptDrafts ?? {}).map(([role, prompt]) => ({ id: shot.id, role, prompt })),
            ...(shot.visual?.guideFrames ?? []).flatMap((guide, i) => guide.prompt ? [{ id: shot.id, guideFrame: i + 1, prompt: guide.prompt }] : []),
        ]),
        // One prompt per model call: a scene and its parts, or each shot of a shot-video board.
        videoPrompts: videoPromptScope === 'shot' ? videoCameraPlans.filter(plan => !grouped.has(plan.part)).map(plan => {
            const { cards, scene, holder } = promptHolder(win, win, plan.sceneNo, plan.part);
            const prompt = holder?.videoDirection?.prompt ?? null;
            const issue = cards[0] && actionDraftIssue(cards[0], scene, prompt ?? '');
            const actionCues = cards[0]?.moments?.filter(m => m.actionCue).map(m => ({ id: m.id, visible: m.visible, ...m.actionCue }));
            const turns = deliveryTurns(cards);
            return { sceneNo: plan.sceneNo, part: plan.part,
                ...(actionResidual(scene, plan.part) ? { structuredPrompt: actionResidual(scene, plan.part), actionSpec: scene.actionSpec } : {}),
                ...(issue ? { actionDraftIssue: issue } : {}),
                ...(actionCues?.length ? { actionCues } : {}),
                ...(turns ? { turns } : {}),
                ...(staleShotPrompt(win, plan.sceneNo, plan.part) ? { refreshRequired: true } : {}),
                prompt };
        }) : videoScenes.flatMap(scene => [scene, ...scene.parts ?? []].map((holder, index) => {
            const part = index ? String.fromCharCode(65 + index) : undefined;
            const plan = videoCameraPlans.find(p => p.sceneNo === scene.no && (p.part ?? 'A') === (part ?? 'A'));
            const turns = deliveryTurns((win.SCENES ?? []).filter(c => c.scene === scene.no &&
                (!scene.parts?.length || plan?.shots.some(s => s.shotId === c.id))));
            return { sceneNo: scene.no, ...(part && { part }), ...(turns && { turns }), prompt: holder.videoDirection?.prompt ?? null };
        })),
    };
}
function writePrompts(input) {
    const dir = directoryFor(input.episode);
    const { win, file, sha256, header } = readBoard(dir);
    if (sha256 !== input.expectedSha256)
        throw new Error('head_moved: reread the prompt file. boardSha256=' + sha256);
    const snapshotFile = join(dirname(dir), '.work/model-settings.json');
    const snapshot = bytesAt(snapshotFile);
    const { status, files } = authoringGuard(dirname(dir), win);
    const requestedShots = [
        ...(input.imagePromptDrafts ?? []).map(draft => draft.id),
        ...(input.videoPrompts ?? []).flatMap(({ sceneNo, part }) => promptHolder(win, win, sceneNo, part).cards.map(card => card.id)),
    ];
    requirePromptHandoff(dirname(dir), win, [...new Set(requestedShots)]);
    if (input.expectedBoardRevision !== status.boardRevision)
        throw new Error('head_moved: reread the directed storyboard');
    const reviewBoard = {
        ...win,
        SCENES: (win.SCENES ?? []).map(c => ({ ...c, ...(c.videoDirection ? { videoDirection: { ...c.videoDirection } } : {}) })),
    };
    const scenes = win.STRUCTURE?.scenes ?? [];
    const shotOwned = shotVideo().isShotVideo(win);
    patchImageDrafts(win.SCENES ?? [], scenes, input.imagePromptDrafts ?? [], shotOwned);
    const targets = new Set();
    const cameraParts = input.videoPrompts ? boardCameraDirections(win, episodeCameraWording(input.episode)).cameraParts : [];
    for (const { sceneNo, part, prompt } of input.videoPrompts ?? []) {
        const scene = scenes.find(row => row.no === sceneNo);
        if (!scene)
            throw new Error('Unknown scene ' + sceneNo);
        const issue = videoPromptIssue(win, scene);
        if (issue)
            throw new Error('scene_video_mixed_media: scene ' + sceneNo + ' ' + issue);
        const key = sceneNo + '-' + (part ?? 'A');
        if (targets.has(key))
            throw new Error('Duplicate video prompt for ' + key);
        targets.add(key);
        const { cards, holder } = promptHolder(win, win, sceneNo, part);
        const plan = cameraParts.find(row => row.sceneNo === sceneNo && (row.part ?? 'A') === (part ?? 'A'));
        if (shotOwned && (!part || !holder || !plan))
            throw new Error('scene_shot_required: on this board a video prompt belongs to one shot. Set part to the id of a generated shot of scene ' +
                sceneNo + ' (' + cameraParts.filter(row => row.sceneNo === sceneNo).map(row => row.part).join(', ') + ').');
        if (!holder || !plan || !shotOwned && part && !scene.parts?.length)
            throw new Error('Unknown scene part ' + key);
        if (holder === scene && !scene.videoDirection)
            throw new Error('Set the scene video direction with storyboard_scene before its prompt');
        const residual = actionResidual(scene, part);
        if (residual && prompt !== residual)
            throw Error('action_projection_drift: copy structuredPrompt from prompt_read');
        if (shotOwned)
            checkActionDraft(cards[0], scene, prompt);
        const draft = bindAuthoredPrompt(scene, cards, plan, prompt);
        if (shotOwned && staleShotPrompt(win, sceneNo, part)) {
            if (!residual && draft === holder.videoDirection?.prompt)
                throw new Error('shot_prompt_stale: revise the draft to reflect the new direction for ' + part);
            if (!residual && !cards[0].moments?.some(m => m.actionCue))
                requireRevisedDirection(cards[0], draft);
        }
        holder.videoDirection = { ...holder.videoDirection, prompt: draft };
        if (shotOwned)
            bindShotDraft(win, cards[0]);
    }
    verifyActionBoard(win);
    const reviewedScenes = (input.videoPrompts ?? []).map(p => p.sceneNo);
    for (const draft of input.imagePromptDrafts ?? []) {
        const shot = win.SCENES?.find(card => card.id === draft.id);
        if (shot?.scene === undefined)
            throw new Error('camera_review_scene_missing: place shot ' + draft.id + ' in a scene');
        reviewedScenes.push(shot.scene);
    }
    // Check camera review against the persisted directed board before the newly written prompt text.
    // For azimuth shots, writing the prompt makes the newly saved board stale until re-reviewed.
    // A prompt on a shot-video board belongs to one shot, so each requested shot answers for itself on the board before this save.
    if (shotOwned)
        for (const id of new Set(requestedShots))
            requireSceneCameraReviews(input.episode, reviewBoard, [win.SCENES.find(card => card.id === id).scene], files, false, id);
    else
        requireSceneCameraReviews(input.episode, reviewBoard, reviewedScenes, files, false, new Set(requestedShots).size === 1 ? requestedShots[0] : undefined);
    const source = serializeBoard(win, header);
    const temporary = file + '.' + randomUUID() + '.tmp';
    // The editorial revision includes story text on legacy boards too. Compare every source under the document lock.
    for (const [name, value] of Object.entries(status.documentHashes))
        files[join(dir, name)] = value;
    const receipt = boardWriteReceipt(file, source, files);
    try {
        writeFileSync(temporary, source, { flag: 'wx' });
        replaceBoardFile(dir, temporary, file, { ...files, [snapshotFile]: snapshot === null ? null : hash(snapshot), [file]: sha256 });
    }
    finally {
        rmSync(temporary, { force: true });
    }
    return { written: true, ...receipt, ...refreshAuthoringReview(dirname(dir)) };
}
function authoringTool(name, title, description, schema, run) {
    const readOnly = name === 'action_resolve' || name === 'action_rehearse' || name === 'character_memory_preview' || name.endsWith('_read') || name === 'shot_composition_preview';
    const tool = { name, title, description,
        annotations: { readOnlyHint: readOnly, openWorldHint: false, ...(readOnly ? {} : { destructiveHint: false, idempotentHint: true }) },
        inputSchema: zodToJsonSchema(schema, { $refStrategy: 'none' }) };
    return { tool, call: (args) => run(parseInput(schema, args)) };
}
const platform = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const timestamp = z.number().int().nonnegative().safe();
const cutRole = z.object({
    role: z.enum(['recognition', 'change']), status: z.enum(['present', 'removed']),
    startMs: timestamp.nullable(), endMs: timestamp.nullable(),
}).strict();
const actions = {
    status: z.object({}).strict(),
    setReviewState: z.object({ state: z.enum(['suspended', 'recovering', 'informal']), expectedHead: revision.nullable(), reason: answer }).strict(),
    catalog: z.object({}).strict(),
    withdrawInput: z.object({ evidenceId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/), expectedHead: revision.nullable() }).strict(),
    selectCut: z.object({ platform, file: answer, expectedHead: revision.nullable() }).strict(),
    recordCutCheck: z.object({ platform, selectionDigest: revision, boardRevision: revision,
        expectedHead: revision.nullable(), editorId: answer, durationMs: timestamp.positive(),
        openingMs: timestamp.nullable(), payoffMs: timestamp.nullable(), roles: z.array(cutRole).length(2) }).strict(),
    informalNote: z.object({ expectedHead: revision.nullable(), stage: z.enum(['synopsis', 'story', 'storyboard']),
        revision, note: z.object({ readerLabel: answer, outcome: answer, missingContext: z.array(answer),
            reasonOrNull: answer.nullable(), observations: z.array(z.object({ quote: answer, text: answer }).strict()) }).strict() }).strict(),
    compareRetention: z.object({ left: retentionPoint, right: retentionPoint }).strict(),
    cohortRate: z.object({ cohort }).strict(),
};
const actionNames = Object.keys(actions);
const returnReview = z.object({
    episode: episodeSchema.shape.episode.optional(), action: z.enum(actionNames),
    data: z.union([actions.setReviewState, actions.withdrawInput, actions.selectCut, actions.recordCutCheck, actions.informalNote,
        actions.compareRetention, actions.cohortRate, actions.status]).optional(),
}).strict();
function reviewReturn({ action, episode, data = {} }) {
    const returns = returnViewing();
    if (action === 'catalog')
        return { version: 1, motives: returns.catalog };
    if (action === 'compareRetention') {
        const { left, right } = actions.compareRetention.parse(data);
        return compareRetention(left, right);
    }
    if (action === 'cohortRate')
        return cohortRate(actions.cohortRate.parse(data).cohort);
    if (!episode)
        throw Error('Supply the episode directory');
    const dir = directoryFor(episode);
    const ledger = load('../../skills/_shared/episode-authoring/return-review-ledger.js');
    let state;
    try {
        state = ledger.read(dir);
    }
    catch (error) {
        if (action !== 'status')
            throw error;
        return { verification: 'suspended', writable: false, ...ledger.tier('suspended'),
            ...returns.episode(dir, bytesAt(join(dir, 'scenes.js')) ? readBoard(dir).win : undefined) };
    }
    const save = (payload) => ({ head: ledger.append(dir, { action, ...payload }, state), action });
    if (action === 'setReviewState') {
        const request = actions.setReviewState.parse(data);
        if (request.state === 'recovering' && state.verification !== 'suspended' ||
            request.state === 'informal' && state.verification !== 'recovering')
            throw Error('Invalid review state transition');
        return { ...save(request), verification: request.state };
    }
    // Withdrawal remains available before comparison and after a plan is removed.
    if (action === 'withdrawInput') {
        const request = actions.withdrawInput.parse(data);
        if (state.withdrawn.has(request.evidenceId))
            return { head: state.head, action, alreadyWithdrawn: true };
        return save(request);
    }
    if (action === 'selectCut') {
        const request = actions.selectCut.parse(data);
        const editionDigest = ledger.cutHash(dir, request.file);
        return { ...save({ ...request, editionDigest }), editionDigest };
    }
    const board = bytesAt(join(dir, 'scenes.js')) ? readBoard(dir).win : undefined;
    const coverage = returns.episode(dir, board, { state }).returnCoverage;
    if (action === 'status')
        return { head: state.head, returnCoverage: coverage, verification: state.verification, ...ledger.tier(state.verification),
            deliveries: coverage?.stage === 'storyboard' ? coverage.deliveries : ledger.deliveries(dir, state, null, null) };
    if (!coverage)
        throw Error('Save a reviewed returnPlan first');
    if (action === 'informalNote') {
        const request = actions.informalNote.parse(data);
        if (request.stage !== coverage.stage || request.revision !== coverage.revision)
            throw Error('stale_return_read');
        return save(request);
    }
    const request = actions.recordCutCheck.parse(data);
    const selection = ledger.selections(state).get(request.platform)?.selection;
    if (!selection || selection.hash !== request.selectionDigest || ledger.cutHash(dir, selection.file) !== selection.editionDigest)
        throw Error('cut_changed: select the current file for this platform');
    if (coverage.stage !== 'storyboard' || request.boardRevision !== coverage.revision)
        throw Error('stale_return_read');
    if (new Set(request.roles.map(r => r.role)).size !== 2 ||
        [request.openingMs, request.payoffMs].some(ms => ms !== null && ms >= request.durationMs) ||
        request.roles.some(({ status, startMs, endMs }) => status === 'present'
            ? startMs === null || endMs === null || startMs >= endMs || endMs > request.durationMs
            : startMs !== null || endMs !== null))
        throw Error('Check both cut roles and timeline bounds');
    return save({ ...request, editionDigest: selection.editionDigest, planDigest: load('../../skills/_shared/episode-authoring/revision.js').digest(coverage.plan) });
}
export const episodeAuthoringTools = [
    authoringTool('story_return_review', 'Review reasons to return', 'Use catalog for motive selection. For an episode read status, then send action-specific data with expectedHead to save informalNote, setReviewState for the channel (suspended, recovering, informal), withdrawInput by evidenceId, selectCut by platform and episode-relative file, or recordCutCheck. Compare mature segment exports via compareRetention or matched counts via cohortRate. No publication or automatic verification.', returnReview, reviewReturn),
    authoringTool('action_resolve', 'Resolve action attributes', 'Read-only v2. Start with path, sceneNo and expectedSha256. Supply a draft with source, named entities and motions. Resolve the earliest missing slots, inspect the clauses and pass draft as actionSpec and shots as draft to shot_composition_preview. Route advice never selects a provider.', actionResolveSchema, input => {
        const { win, sha256 } = readBoard(input.path);
        return resolveAction(win, sha256, input);
    }),
    authoringTool('action_rehearse', 'Rehearse physical action', 'Read-only. Specify the exact video tool and model, or google_flow_frames or google_flow_ingredients. Compare ordered beats across cuts, declared duration and prop tracks. Copy current visible as motion. Review suggested additions, then preview and save existing v2 shots with preserveAction. No approval, model selection or generation.', rehearsalSchema, rehearse),
    authoringTool('character_memory_read', 'Read series memory', 'Read the approved head for an episode and series. Supply holder and roleOnly for actor-safe memories before an exclusive causal tick. Omit holder for world facts. Use edition for historical replay.', memoryRead, readMemory),
    authoringTool('character_memory_preview', 'Preview memory changes', 'Replay ordered episode entries without saving. Pin expectedHead, null initially. Use replaceFrom with the full corrected suffix. Review claims and reasons before acceptance.', memoryPreview, previewMemory),
    authoringTool('character_memory_stage', 'Stage draft history', 'Save an unpublished prefix for a dependent draft or historical correction. Copy the returned memory pin into the next scenario. Never advances the approved head.', memoryPreview, stageMemory),
    authoringTool('character_memory_accept', 'Accept reviewed series history', 'Only after explicit editorial approval. Repeat the preview input with expectedDigest and independent review. Publishes the complete edition atomically.', memoryAccept, acceptMemory),
    authoringTool('shot_composition_preview', 'Preview continuous shots', 'Preview one scene per board head. Recompute after a write. Before splitting shots, time the actual spoken lines (via pictureBeats[].sourceSpeech, narration or plan-shot-runs.js) and check routeTiming against the verified video route ceiling — never guess shot counts from average clip lengths. Save viewer feel and evidence info first with storyboard_shot, then preview the ordered draft with those saved IDs. Name whose change carries each turn, keep the rest of the exchange in one continuous shot up to min(14s, route maxSeconds), and give that change a view where it wins the frame. A cut needs a specific keepCutReason: what the shared view hides, makes illegible or upstages. Choose size, why, angle and cameraWork from feel and info. Omit depth unless the beat depends on focus, and inspect directingGuides and cross-scene/cycle findings before saving. Send a ready proposalId and the same draft to storyboard_shot.', compositionPreviewSchema, previewShotComposition),
    authoringTool('story_read', 'Read episode story', 'Check cutReview for the ordered fiction events and possible repetitions. Read the five storyStages, episode synopsis, detailed story and their revision hashes. Inspect knowledge for the evidence behind each character’s decisions. Read promiseCoverage for the question, performed evidence and open series questions. Show synopsisPresentation for a reviewed synopsis. Use synopsisFindings to repair a draft. Before writing lines read cast: each character’s sheet speech notes (sheet.missing lists what the sheet leaves open) and precedent, the first and last line they spoke to each listener in the previous episode with its delivery note. previous.state is same, changed or unpinned against the revision the synopsis pinned; changed and unpinned lines are reference, not confirmed canon. Pass previous when no saved synopsis names the earlier episode.', storyRead, readStory),
    authoringTool('story_write', 'Write episode story', 'Before writing prose, save storyStages alone with expectedStoryStagesSha256 (null for a new plan). Use the returned storyStagesSha256, synopsisSha256, detailSha256 and boardSha256 for the next applicable guards. To revise synopsis or detail send {expectedSha256,edits:[{find,replace}]} with unique literal matches in original document order. Retry only corrected edits. For fiction mark character access and uncertainty on performed events. Inspect story_read.knowledge. For fast fiction include scenario-json.pacing. Resolve story_read.pacing findings with the writer before handoff. Use detail.lineEdit with 1-based beat and event positions, the current hashes and the replacement text.', storyWrite, writeStory),
    authoringTool('scene_camera_review', 'Review scene camera direction', 'Use status once for all scenes or sceneNos. Check an individual override with sceneNo and shotId. Inspect shotOverrides and reuse ready receipts in their own scope. blockedBy lists board defects no reader can approve. Fix them before asking for a review. An empty list approves nothing. On a shot-video board one scene reading also approves each shot that has its own assessment row. After a later edit recheckShotIds lists the shots left to read. Prepare those as shot scopes. An empty list leaves no shot to read. A camera pair, a shared take and storyboard_apply prompt edits still need the scene receipt. Without that list read the whole scope: changedShotIds and sharedChanged say where to look first, and changeScope unknown means they cannot tell. When only some shots fail, record needs_changes with openShotIds so the others stay approved. Prepare and independently review each remaining scope, then record against its revision. Send several scopes as items, each with its own reader findings, and retry only the failed rows. Inspect crossSceneContext and unresolvedConflicts across scene boundaries and cycles. Give separate observations and alternatives for different viewer intentions. On a v2 board each photographic shot a review approves needs its own row with attention (first, change, rival). V2 photographic shots need viewer intent, size, angle and camera work. Validate depth when specified or required by a focus effect. Fix missing evidence and requiresRead conflicts before ready. For a deliberate exception give a separate visual justification per shot, code and momentId in conflictResolutions. Cover all parts before authoring prompts. Use observe to save measured playback intervals without rewriting the board.', cameraReview, reviewCamera),
    authoringTool('prompt_read', 'Read episode prompts', 'Read image drafts, video prompts and revisions. sceneNos narrows every list to those scenes. For videoPromptScope=shot (STORY.shotVideoVersion 1 or 2), videoPrompts lists one row per generated shot with its shot ID in part. Each call lists spoken turns in performance order. Resolve shot_acting_required on the board before writing. Where the prompt names speakers with {id.voice} lines, write the cue of a turn unchanged above its speaker line. A localCue is in the story language: Flow adds it itself and such a line cannot carry it. Return a cueIssue to the director. Only scene_or_part boards share a prompt across a scene or part. Match sceneNo and part to videoCameraPlans for holds, cues, paths and landings. sceneCameraRanges gives inclusive storyboard shot numbers. cameraPromptIssue identifies missing or conflicting directions.', promptRead, readPrompts),
    authoringTool('prompt_write', 'Write episode prompts', 'Save image and video drafts against the reviewed board and refresh its existing review page. Copy sceneNo and part from prompt_read.videoPrompts. Each spoken turn needs an English acting.direction on the board (shot_acting_required). For videoPromptScope=shot every video prompt requires a shot ID in part (scene_shot_required). Save its opening image under shot_reference and later images by guideFrame. The Prompt tab shows generation text and history. A reviewWarning means the save succeeded and the display needs a refresh.', promptWrite, writePrompts),
    authoringTool('glossary_read', 'Read the filmmaking glossary', 'Look up setup, payoff, cliffhanger, visual styles, filming techniques and their usage guides. Pass {section:"patterns"} for the compact cinematography comparison topic index, or add topic and optional format ("16:9"|"9:16") for up to 3 conditional framing comparisons.', z.object({
        section: z.enum(['patterns']).optional().describe('Pass "patterns" for on-demand cinematography comparisons; omit for the full legacy glossary.'),
        topic: z.enum([
            'void_isolation',
            'power_hierarchy',
            'suspense_pressure',
            'panic_breakdown',
            'intimate_confession',
            'relational_fracture',
            'catharsis_reversal',
            'action_kinetic',
            'deadpan_comedy',
            'pov_format_control',
        ]).optional().describe('Comparison topic filter (requires section:"patterns").'),
        format: z.enum(['16:9', '9:16']).optional().describe('Delivery aspect ratio for tailored adaptation notes (requires section:"patterns").'),
        limit: z.number().int().min(1).max(5).optional().describe('Maximum comparison records to return (default 3, max 5; requires section:"patterns").'),
    }).strict().superRefine((args, ctx) => {
        if ((args.topic !== undefined || args.format !== undefined || args.limit !== undefined) && args.section !== 'patterns') {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['section'],
                message: 'Set section: "patterns" when filtering by topic, format or limit.',
            });
        }
    }), (args) => load(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/glossary.js')).readGlossary(args)),
];
export const storyboardAliases = [
    { name: 'storyboard_sequence', source: 'story_sequence', description: 'Write one sequence per change. Include actor, question, stakes, answerEvent, mustUnderstand and six steps by performance key. Patch by ID with expectedSha256. Read sequences and sequenceReview. For a new generated board, next call storyboard_scene with shotVideoVersion: 2 and scenes: [] before adding shots. Keep the saved version on existing episodes.' },
    { name: 'storyboard_scene', source: 'story_scene', description: 'After storyboard_sequence on a new generated board, call with shotVideoVersion: 2 and scenes: [] before adding shots. Then group ready scenes and their outgoing edits in scenes[]. Put cameraWork on each shot. For staged action set videoDirection.stagedAction and plan each exchange as start, change and reaction pictureBeats with action {exchange, phase}. Only on boards without shotVideoVersion, give each picture beat a camera state in directionDefaults: a full move in cameraMoves with technique, cue, target, physical path and end; a micro move (amplitude "micro", scale on a dolly) for a wordless realization or decision; a reasoned hold in cameraHolds; cameraRest locked or unset for the rest. Pass sceneCameraVersion: 2 to raise a version 1 board. Set scenes[].render with mode, purpose and a visible reason. Read sceneRenderFindings. Read the last action into the next opening picture and sound. Set exitTransition on the scene, entryTransition on an incoming part, and transitionCue on an incoming shot within a take. A reaction can cut directly. For a J-cut place the incoming line or storyboard_shot openingSound inside the lead and leave a moving outgoing reaction. Use a dissolve for a visual link, a black or white dip for a motivated break, or a directional effect with a clear landing. Give every effect except cut or end a reason. The final scene takes cut, end or a dip. Inspect storyboard_read level=direction for sceneExits and sceneExitFindings before handoff.' },
    { name: 'storyboard_shot', source: 'story_shot', description: 'Group ready shots in shots[] per pass. Time actual dialogue lines and check verified route limits before allocating shot IDs — never map one beat/prop/reaction/bystander per shot or guess shot counts from average durations. First save each planned continuous run with scene, summary, place, feel and info alone. Then use its saved id and the same intent to choose opening size, why and cameraWork. On a v2 board group ordered moments (including speaker turns, listener reactions, prop handling, bystanders and action references) on one continuous shot up to min(14s, route maxSeconds) while the deciding change wins the frame. Otherwise give that change its own view and state boundaryBefore with a concrete keepCutReason. completeScene checks coverage. Legacy boards keep one opening per beat. Write guideFrames with cameraAnchor start, optional via, and end for its scene move. A guide card adds no cut, duration or repeated speech. Plan one opening image per shot. Write continuous action, reaction and outcome as video direction. Give a new camera setup its own shot and opening. For a native sound leading a J-cut, give openingSound its audible event and onset in seconds.' },
];
