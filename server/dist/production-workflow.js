import { parseInput } from './tool-define.js';
import { checkTransitions, concernReadSchema, issueSchema, recordConcerns, resolutionSchema, resolveConcerns, transitionPacket, transitionSchema } from './transition-review.js';
import { intentMessage, missingDirections, requireDirection } from './viewer-intent.js';
import { caught, inspection, ordered, row, shotReadiness, clockRows } from './shot-readiness.js';
import { requireActingDirections } from './video-prompt.js';
import * as fs from 'node:fs';
import path from 'node:path';
// Namespace import: the bundle banner already declares a top-level `createRequire`.
import * as nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { atomicJson, canonicalPath, replaceBoardFile } from './routing-files.js';
import { sceneTimingContext } from './timing-check.js';
import { checkShotRun } from './shot-composition.js';
import { sceneDurationFindings } from './video-routing.js';
import { requireReadyProject } from './project.js';
import { placedJoinAudio, readOpeningReviewSummary } from './opening-review.js';
/** Production tracking is independent of the ordered editorial handoffs. */
export const STAGES = ['characters', 'text_storyboard', 'blender_composition', 'music_spotting', 'context_review', 'props', 'backgrounds',
    'camera_review', 'image_storyboard', 'image_review', 'video', 'video_review'];
const stageSchema = z.enum(STAGES);
const entrySchema = z.object({ images: z.array(z.string().min(1)).optional(), id: z.string().min(1), text: z.string().min(1), image: z.string().min(1).optional(), blend: z.string().min(1).optional(), video: z.string().min(1).optional() }).strict();
const recordSchema = z.object({ stage: stageSchema, entries: z.array(entrySchema), notApplicable: z.string().optional(), hashes: z.record(z.string()).optional() }).passthrough();
const evidenceText = z.string().trim().min(1);
const subjectAnchor = z.object({ beat: z.number().int().positive(), quote: evidenceText }).strict();
const previousStory = z.object({ episode: evidenceText, storyRevision: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export const promisesSchema = z.object({
    version: z.literal(1), continuity: z.enum(['standalone', 'serial']),
    main: z.object({ question: evidenceText, setup: subjectAnchor, progress: z.array(subjectAnchor).optional(),
        payoff: subjectAnchor, response: subjectAnchor.optional() }).strict(),
    previous: previousStory.optional().describe('Confirmed previous episode slug and completed storyRevision. Omit for a premiere.'),
    incoming: z.array(z.object({ source: previousStory.extend({ id: evidenceText }), action: z.enum(['answer', 'advance']), evidence: subjectAnchor }).strict()).optional(),
    outgoing: z.array(z.object({ id: evidenceText, kind: z.enum(['arc', 'cliffhanger']), question: evidenceText, cue: subjectAnchor }).strict()).optional(),
}).strict().describe('Cite the episode question and its resolution in the visible synopsis beats. Only explicit serials carry new questions.');
export const promiseReadSchema = z.object({
    observations: z.array(z.object({ role: z.enum(['setup', 'progress', 'payoff', 'response', 'cue', 'evidence']),
        at: evidenceText.describe('Synopsis beat as a string, scenario event key or board shot ID.'), quote: evidenceText, text: evidenceText }).strict()),
    comparisons: z.array(z.object({ subject: evidenceText.describe('Copy the subject ID from promiseCoverage after the blind read.'),
        observations: z.array(z.number().int().positive()).describe('1-based indices into the original observations.'),
        assessment: z.enum(['disputed', 'supported']), reason: evidenceText }).strict()),
}).strict();
const clockLevel = z.enum(['micro', 'cycle', 'major']);
export const pacingReadSchema = z.object({
    readerId: evidenceText.optional(), editRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    links: z.array(z.object({ from: evidenceText.nullable(), at: evidenceText, quote: evidenceText,
        cue: evidenceText, cueAt: evidenceText.optional(), motive: evidenceText.optional(), reaction: z.object({ at: evidenceText, quote: evidenceText }).strict().optional(),
        clarity: z.enum(['clear', 'unclear', 'unrelated']), reason: evidenceText }).strict()).optional(),
    pictures: z.array(z.object({ cut: z.number().int().positive(), clarity: z.enum(['clear', 'unclear']),
        switches: z.array(z.object({ view: evidenceText, time: z.number().finite().nonnegative().optional(), cue: evidenceText,
            change: evidenceText, withoutCut: evidenceText, difference: evidenceText.optional() }).strict()).optional(),
        reason: evidenceText }).strict()).optional(),
    observations: z.array(z.object({ at: evidenceText, quote: evidenceText, reading: evidenceText,
        choice: z.object({ source: evidenceText, quote: evidenceText, goal: evidenceText, access: evidenceText,
            unknown: evidenceText, withoutSetup: evidenceText, verdict: z.enum(['earned', 'forced', 'unclear']) }).strict().optional(),
        level: z.enum(['micro', 'cycle', 'major', 'plant', 'repeat', 'unclear']), interest: evidenceText.optional(),
        engagement: z.enum(['invested', 'lost', 'unclear']).optional(),
        impression: z.enum(['open', 'exposed', 'unclear']).optional(),
        payoff: z.enum(['reinterpreted', 'unchanged', 'unclear']).optional(),
        delivery: z.enum(['landed', 'missing', 'telegraphed', 'explained']).optional(), noticed: evidenceText.optional(),
        reread: evidenceText.optional(), difference: evidenceText.optional(),
        rereads: z.array(z.object({ plant: evidenceText, reread: evidenceText,
            payoff: z.enum(['reinterpreted', 'unchanged', 'unclear']) }).strict()).optional() }).strict()),
    holds: z.array(z.object({ level: clockLevel, from: evidenceText.nullable(), to: evidenceText, at: evidenceText,
        quote: evidenceText, reason: evidenceText }).strict()).optional(),
}).strict();
const knowledgeReadSchema = z.array(z.object({
    at: evidenceText, actor: evidenceText, quote: evidenceText,
    stance: z.enum(['ordinary', 'fact', 'hypothesis', 'probe', 'bluff', 'test']),
    evidence: z.array(z.object({ source: evidenceText, via: z.enum(['seen', 'heard', 'prior']), quote: evidenceText }).strict()).optional(),
    unknown: evidenceText.optional(), reason: evidenceText, verdict: z.enum(['supported', 'unclear', 'unsupported']),
}).strict()).describe('After the blind read, account for each knowledge check. Quote the full performance of this stage, including each source.');
const cutReviewSchema = z.array(z.object({
    cycle: evidenceText.optional(), sequence: evidenceText.optional(),
    comparison: z.object({
        previous: evidenceText.optional(), before: evidenceText, after: evidenceText,
        axis: z.enum(['expectation', 'choice', 'relationship', 'agency', 'cost', 'setup', 'emotion']),
        firstChange: z.object({ id: evidenceText, quote: evidenceText }).strict(),
        verdict: z.enum(['keep', 'merge', 'cut', 'restore', 'unclear']),
    }).strict().optional(),
    understanding: z.array(z.object({
        before: evidenceText, inference: evidenceText, quotes: z.array(evidenceText).min(1),
        verdict: z.enum(['clear', 'missing', 'unclear']),
    }).strict()).optional(),
    reveals: z.array(z.object({ event: evidenceText, quote: evidenceText, verdict: z.enum(['held', 'leaked', 'unclear']) }).strict()).optional(),
    stakes: evidenceText, shorterVersion: evidenceText, earlierRevealCost: evidenceText,
    shots: z.array(z.object({
        id: evidenceText, quote: evidenceText, change: evidenceText, loss: evidenceText,
        verdict: z.enum(['keep', 'cut', 'merge', 'unclear']),
    }).strict()).min(1),
}).strict()).min(1).describe('Independent omission test per sequence in playback order. Quote a retained cue per shot and state what would be lost without it. Repair cuts and merges before resubmitting.');
export const legacyCutReadSchema = z.object({ readerId: evidenceText, cutReview: cutReviewSchema }).strict();
export const decisionReadSchema = z.object({
    transitions: z.array(transitionSchema).optional().describe('In packet order, copy one complete quote from each endpoint and explain each link or intentional ellipsis. Missing or unclear rows reopen the handoff and persist as concerns.'),
    resolutions: z.array(resolutionSchema).optional().describe('Address every open concern for this stage using current evidence, including a replacement shot after a merge.'),
    cutReview: cutReviewSchema.optional(),
    knowledge: knowledgeReadSchema.optional(),
    pacingRead: pacingReadSchema.optional(),
    promiseRead: promiseReadSchema.optional(),
    revision: z.string().regex(/^[a-f0-9]{64}$/), readerId: z.string().min(1), retelling: z.string().min(1),
    adaptations: z.array(z.object({ key: z.string().min(1), sourceQuote: z.string().min(1), shotQuote: z.string().min(1),
        equivalent: z.boolean(), reason: z.string().min(1) }).strict()).optional(),
    beatQuotes: z.array(z.string().min(1)).min(1), cost: z.string().min(1), unresolved: z.array(z.string()),
}).strict();
export const shotReadSchema = cutReviewSchema.element.shape.shots.element.extend({
    readerId: evidenceText,
    transitions: z.array(transitionSchema).min(1).max(2).optional().describe('For a cycle retake, renew only the adjacent links whose evidence changed. Cite full quotes from the current transition packet.'),
    resolutions: z.array(resolutionSchema).min(1).optional().describe('Resolve all open concerns from this retake against the current transition packet.'),
    previousBoard: evidenceText.optional().describe('For an older cycle approval without a snapshot, give the episode-relative .js backup containing the approved shot.'),
});
const stateSchema = z.object({ version: z.literal(2), completed: z.array(recordSchema), authoring: z.object({ story: z.string().optional(), storyboard: z.string().optional(), storyRead: decisionReadSchema.optional(), storyboardRead: decisionReadSchema.optional() }).optional(), active: recordSchema.optional(),
    transitionIssues: z.array(issueSchema).optional(),
    retakeHold: z.object({ id: evidenceText, baseRevision: z.string().regex(/^[a-f0-9]{64}$/) }).optional(),
    shotReads: z.record(shotReadSchema.extend({ revision: evidenceText, baseRevision: evidenceText.optional() })).optional(),
    legacyCutRead: legacyCutReadSchema.extend({ revision: evidenceText }).optional(),
}).passthrough();
export const workflowSchema = z.object({
    episode: z.string().min(1), action: z.enum(['status', 'begin', 'complete', 'rewind', 'review_cuts', 'review_shot', 'record_concerns']),
    compact: z.boolean().optional(),
    concernRead: concernReadSchema.optional(),
    shotRead: shotReadSchema.optional(),
    legacyCutRead: legacyCutReadSchema.optional(),
    expectedRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    decisionRead: decisionReadSchema.optional(),
    shotIds: z.array(z.string().min(1)).min(1).max(100).refine(ids => new Set(ids).size === ids.length, 'List each shot once').optional(),
    authoringStage: z.enum(['story', 'storyboard']).optional(), stage: stageSchema.optional(), entries: z.array(entrySchema).optional(), notApplicable: z.string().optional(),
}).strict();
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const stateFile = (episode) => path.join(episode, '.work/production-workflow.json');
/** The episode folder a path belongs to: the one with a workflow record or under data/<channel>/episodes/. */
export function workflowEpisode(directory) {
    let dir = canonicalPath(path.resolve(directory));
    for (;;) {
        if (fs.existsSync(stateFile(dir)) || /[/\\]data[/\\][^/\\]+[/\\]episodes[/\\][^/\\]+$/.test(dir))
            return dir;
        const parent = path.dirname(dir);
        if (parent === dir)
            return undefined;
        dir = parent;
    }
}
function readState(episode) {
    const file = stateFile(episode);
    const source = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    const raw = source === null ? {} : JSON.parse(source);
    if (!raw.authoring && shared('../../skills/_shared/episode-authoring/index.js').tracksAuthoring(episode, raw.authoring))
        raw.authoring = {};
    return { state: stateSchema.parse({ ...raw, version: 2, completed: raw.completed ?? [] }),
        hash: source === null ? null : createHash('sha256').update(source).digest('hex') };
}
const load = nodeModule.createRequire(import.meta.url);
const shared = (relative) => load(fileURLToPath(new URL(relative, import.meta.url)));
function boardSource(episode) {
    const file = path.join(episode, 'storyboard/scenes.js');
    if (!fs.existsSync(file))
        return { board: {}, hash: null };
    const source = fs.readFileSync(file, 'utf8');
    const board = shared('../../skills/_shared/scenes-vm.js').evaluateWindowScript(source, { filename: file });
    return { board, hash: createHash('sha256').update(source).digest('hex') };
}
function authoringStatus(episode, state, board) {
    const { tab, stage, nextTask, nextRole, validatedRevisions, storyRevision, boardRevision, documentHashes } = shared('../../skills/_shared/episode-authoring/index.js').episodeAuthoring(path.join(episode, 'storyboard'), board, state.authoring);
    const cutRead = state.authoring ? state.authoring.storyboardRead : state.legacyCutRead;
    const needsRead = cutChecks().narrativeBoard(path.join(episode, 'storyboard'), board, !!(state.authoring || state.legacyCutRead));
    const current = cutRead?.revision === boardRevision && !!cutRead?.cutReview &&
        (!state.authoring || validatedRevisions.storyboard === boardRevision);
    return { tab, stage, nextTask, nextRole, validatedRevisions, storyRevision, boardRevision,
        ...(needsRead && { cutReview: current ? 'recorded' : 'required' }),
        // A directed board whose approved story was edited since. The board may follow it; prompts and paid work wait for both reads.
        revising: stage === 'story' && !!(state.authoring?.story || state.authoring?.storyRead) && !!board.SCENES?.length,
        documentHashes: documentHashes, tracked: state.authoring !== undefined };
}
const cutChecks = () => shared('../../skills/storyboard/references/cut-review.js');
/** Use a reader's exceptions only on the exact script or board they reviewed. */
export function episodePerformance(dir, board, flowTakes) {
    const file = path.join(dir, 'scenario.md');
    const { state } = readState(path.dirname(dir));
    if (!fs.existsSync(file))
        return { archived: !state.authoring };
    const source = fs.readFileSync(file, 'utf8');
    const status = authoringStatus(path.dirname(dir), state, board || {});
    const saved = board ? state.authoring?.storyboardRead : state.authoring?.storyRead;
    const revision = board ? status.validatedRevisions.storyboard : status.validatedRevisions.story;
    const reading = revision && saved?.revision === revision ? saved : undefined;
    return {
        archived: !state.authoring || !!status.validatedRevisions.story,
        pacing: shared('../../skills/storyboard/references/story-pacing.js').pacingReport(source, {
            dir, board, reading: reading?.pacingRead, flowTakes,
        }),
        knowledge: shared('../../skills/storyboard/references/story-knowledge.js').knowledgeReport(source, {
            directory: dir, board, reading: reading?.knowledge,
        }),
    };
}
export function readAuthoringStatus(episode, board) {
    return authoringStatus(episode, readState(episode).state, board);
}
export function authoringGuard(episode, board) {
    const { state, hash } = readState(episode);
    const status = authoringStatus(episode, state, board);
    const files = { [stateFile(episode)]: hash };
    if (status.tracked || 'story-cycles.json' in status.documentHashes)
        for (const [name, value] of Object.entries(status.documentHashes))
            files[path.join(episode, 'storyboard', name)] = value;
    return { status, files };
}
export function selectedFlowDurations(state) {
    const durations = new Map();
    for (const pin of Object.values(state.selectedTakes ?? {})) {
        const job = state.jobs[pin.requestId];
        if (job?.tool !== 'google_flow_video' || job.planId !== pin.planId || pin.shotIds.length !== 1)
            continue;
        const duration = job.result?.duration;
        if (!duration || !Number.isFinite(duration) || duration < 0)
            throw Error('cycle_unknown_time: check the selected Flow clip for ' + pin.shotIds[0]);
        durations.set(pin.shotIds[0], duration);
    }
    return durations;
}
/** Every blocking finding, one line per code and message with all its places. A capped list hides the rest until the next submission. */
function timingErrors(findings) {
    const priority = (f) => Number(f.code === 'pacing_required' || f.code === 'cycle_overrun' || f.code === 'sequence_overrun');
    const rows = new Map();
    for (const f of findings.filter(f => f.level === 'bad').sort((a, b) => priority(b) - priority(a))) {
        const key = f.code + '\0' + f.what, row = rows.get(key);
        if (row)
            row.where.push(f.where);
        else
            rows.set(key, { code: f.code, what: f.what, where: [f.where] });
    }
    return [...rows.values()].map(r => r.code + ' ' + r.where.join(', ') + ' ' + r.what).join('\n');
}
function requireTiming(findings) {
    const errors = timingErrors(findings);
    if (errors)
        throw Error(errors);
}
/** How the reader's pacing and knowledge rows compare with the story, or with the board that performs it. */
function checkPerformanceRead(dir, scenario, board, read, flowTakes) {
    const pacing = shared('../../skills/storyboard/references/story-pacing.js').pacingReport(scenario, {
        dir, board, reading: read?.pacingRead, required: true, flowTakes,
    });
    const knowledge = shared('../../skills/storyboard/references/story-knowledge.js').knowledgeReport(scenario, {
        directory: dir, board, reading: read?.knowledge, required: true,
    });
    const findings = [...(pacing?.findings ?? []), ...(knowledge?.findings ?? [])];
    return { pacing, knowledge, findings };
}
// One copy per approved revision. Keep the cards out of the workflow response.
const retakeFile = (episode, revision) => path.join(episode, '.work', 'approved-shots', revision + '.json');
export function rememberApprovedShots(episode, board, revision) {
    if (!revision || board.STRUCTURE?.version !== 'structure-v2' ||
        !shared('../../skills/storyboard/references/story-pacing.js').cyclePolicy(path.join(episode, 'storyboard')))
        return;
    const file = retakeFile(episode, revision);
    if (!fs.existsSync(file))
        atomicJson(file, board.SCENES);
}
// Restoring only this card must reproduce the signed direction, playback settings
// and cut evidence of the whole approval. Even a genuine older backup may contain
// unrelated edits, so never import the rest of that board.
function verifyRetakeBase(episode, board, state, read) {
    const revision = state.authoring?.storyboard;
    if (!revision || !/^[a-f0-9]{64}$/.test(revision))
        throw Error('cut_review_scope: no approved storyboard.');
    let cards;
    if (read.previousBoard) {
        const file = canonicalPath(path.resolve(episode, read.previousBoard));
        if (path.isAbsolute(read.previousBoard) || !file.startsWith(episode + path.sep) ||
            path.extname(file) !== '.js' || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile())
            throw Error('cut_review_scope: previousBoard must name a .js backup inside this episode.');
        cards = shared('../../skills/_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(file, 'utf8'), { filename: file }).SCENES;
    }
    else {
        const file = retakeFile(episode, revision);
        if (!fs.existsSync(file))
            throw Error('cut_review_scope: supply shotRead.previousBoard with the episode-relative .js backup containing the approved shot.');
        cards = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    const matches = cards?.filter(c => c.id === read.id);
    const card = board.SCENES?.find(c => c.id === read.id);
    if (matches?.length !== 1 || !card || card.scene !== matches[0].scene || card.sequence !== matches[0].sequence || card.type !== matches[0].type)
        throw Error('cut_review_scope: restore the approved shot in its original scene and sequence.');
    const restored = { ...board, SCENES: board.SCENES?.map(c => c.id === read.id ? matches[0] : c) };
    if (authoringStatus(episode, state, restored).validatedRevisions.storyboard !== revision)
        throw Error('cut_review_scope: restoring ' + read.id + ' did not recover the approved revision. Check the backup and edits outside this shot.');
    return revision;
}
// A retake may renew one independent read on a previously approved board.
// It cannot establish the first handoff, waive pacing, or approve an episode.
function checkRetake(dir, board, state, read, cycles) {
    const sequence = cutChecks().requireShotRead(board, cycles, read);
    const prior = state.authoring;
    if (!prior?.story || prior.storyRead?.revision !== prior.story || !prior.storyboard ||
        prior.storyboardRead?.revision !== prior.storyboard || !prior.storyboardRead.cutReview ||
        !prior.storyboardRead.cutReview.some(group => group.sequence === sequence && group.shots.length > 0 && group.shots.every(s => s.verdict === 'keep')))
        throw Error('cut_review_scope: a local read requires a previously reviewed sequence.');
    const cards = board.SCENES?.filter(c => c.id === read.id) ?? [];
    const card = cards[0];
    if (cards.length !== 1 || !card.shot?.cameraWork || !card.shot.size || !card.shot.angle)
        throw Error('shot_camera_required: direct ' + read.id + ' before reviewing the retake.');
    requireDirection(board, cards);
    const ref = (name) => shared('../../skills/storyboard/references/' + name + '.js');
    const scenario = fs.readFileSync(path.join(dir, 'scenario.md'), 'utf8');
    const { beats } = ref('scenario-v2').readContract(scenario);
    const scene = board.STRUCTURE?.scenes.find(s => s.no === card.scene);
    const pictures = new Set(card.moments?.map(m => m.beatKey));
    const keys = new Set(scene?.pictureBeats?.filter(b => pictures.has(b.key)).flatMap(b => b.scenarioEvents ?? []));
    const events = beats.flatMap((b) => b.events ?? []).filter((e) => keys.has(e.key));
    if (!keys.size || events.length !== keys.size || new Set(events.map((e) => e.key)).size !== keys.size)
        throw Error('scenario_link_required: bind ' + read.id + ' to its current scenario events.');
    const speech = ref('scenario-speech').compareScenarioSpeech([{ events }], { ...board, SCENES: cards });
    if (speech?.status !== 'matched')
        throw Error('scenario_speech_changed: check the words, speaker and delivery of ' + read.id);
    return { card, scenario, approved: prior.storyboardRead };
}
function retakeTransitions(approved, read) {
    const transitions = [...approved?.storyboardRead?.transitions ?? []];
    const renewed = new Set();
    for (const link of read.transitions ?? []) {
        const i = transitions.findIndex(t => t.from === link.from && t.to === link.to);
        if (i < 0 || renewed.has(i) || (link.from !== read.id && link.to !== read.id))
            throw Error('transition_scope: renew each approved link touching ' + read.id + ' at most once.');
        transitions[i] = link;
        renewed.add(i);
    }
    return transitions;
}
function checkCycleRetake(dir, board, state, read, cycles, status, flowTakes) {
    if (!status.validatedRevisions.story || state.transitionIssues?.some(i => !i.resolution))
        throw Error('cycle_review_required: complete the story and resolve open concerns before reviewing a retake.');
    const { card, scenario, approved } = checkRetake(dir, board, state, read, cycles);
    const review = approved.cutReview.map(group => ({ ...group, shots: group.shots.map(s => s.id === read.id ? read : s) }));
    cutChecks().requireCutReview(board, cycles, review);
    const packet = currentTransitions(dir, board, 'storyboard', status);
    if (!packet)
        throw Error('transition_scope: review the current scenario and adjacent shots.');
    const transitions = retakeTransitions(state.authoring, read);
    try {
        checkTransitions(packet, transitions);
    }
    catch (error) {
        if (error instanceof Error && error.message.includes('transition_quote:'))
            throw Error(error.message + '\nRenew changed adjacent quotes in shotRead.transitions. For other changes complete the storyboard handoff.');
        throw error;
    }
    const { pacing, knowledge, findings } = checkPerformanceRead(dir, scenario, board, approved, flowTakes);
    requireTiming(findings);
    if (pacing?.status !== 'reviewed' || knowledge && knowledge.status !== 'reviewed')
        throw Error('cycle_review_required: renew the pacing and knowledge reads for this performance.');
    shared('../../skills/storyboard/references/location-assets.js').requireStoryboardPreviz(board, dir, card.scene, card.id);
}
/** Check the current episode, including untracked production copies, before new work.
 * Return the exact documents to guard during Flow's asynchronous editor operations. */
export function requireCycleHandoff(episode, board, requested, shotIds) {
    return checkCycleHandoff(episode, board, requested, shotIds);
}
/** Board edits may retain unchanged errors in a proven unrelated sequence. */
export function requireCycleEditHandoff(episode, before, board, shotIds) {
    return checkCycleHandoff(episode, board, undefined, shotIds, before);
}
/** Validate an edit that discards stale prompt drafts, without approving production. */
export function requireCycleEditValidation(episode, before, board, shotIds) {
    const dir = path.join(episode, 'storyboard');
    const reader = shared('../../skills/storyboard/references/story-cycles.js');
    if (!shared('../../skills/storyboard/references/story-sequences.js').unified(board))
        return;
    const { state } = readState(episode);
    const status = authoringStatus(episode, state, board);
    const cycles = reader.readCycles(dir, board);
    if (cycles.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
        throw Error('head_moved: reread the sequence plan');
    requireTiming(reader.editFindings(dir, before, board, shotIds, cycles));
    if (shared('../../skills/storyboard/references/story-pacing.js').cyclePolicy(dir)) {
        const { pacing } = episodePerformance(dir, board);
        if (!pacing)
            throw Error('pacing_required: supply a complete fantasy pacing plan in scenario.md');
        requireTiming(pacing.findings);
    }
}
function checkCycleHandoff(episode, board, requested, shotIds, beforeEdit) {
    const dir = path.join(episode, 'storyboard');
    const timing = shared('../../skills/storyboard/references/story-pacing.js');
    const policy = timing.cyclePolicy(dir);
    const current = board ?? boardSource(episode).board;
    const { state, hash } = readState(episode);
    const narrative = cutChecks().narrativeBoard(dir, current, !!(state.authoring || state.legacyCutRead));
    const unified = shared('../../skills/storyboard/references/story-sequences.js').unified(current);
    // A factual board has no cut review below, so its own check keeps paid work off a story that is being edited.
    if (!narrative && state.authoring && authoringStatus(episode, state, current).revising)
        throw Error('authoring_out_of_order: complete the story and storyboard reads before production');
    if (!policy && !narrative && !unified)
        return;
    const status = authoringStatus(episode, state, current);
    const files = { [stateFile(episode)]: hash };
    for (const [name, value] of Object.entries(status.documentHashes))
        files[path.join(dir, name)] = value;
    const flowTakes = policy || unified ? requested?.() : undefined;
    const cycleReader = shared('../../skills/storyboard/references/story-cycles.js');
    const cycles = cycleReader.readCycles(dir, current, undefined, flowTakes, beforeEdit || policy ? undefined : shotIds);
    if (cycles.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
        throw Error('head_moved: reread the sequence plan');
    const findings = beforeEdit ? cycleReader.editFindings(dir, beforeEdit, current, shotIds, cycles) : cycles.findings;
    if (unified)
        requireTiming(findings);
    if (narrative && unified && status.tracked && status.storyRevision && status.boardRevision &&
        shotIds?.length === 1 && shotIds[0] && status.cutReview !== 'recorded') {
        const read = state.shotReads?.[shotIds[0]];
        if (read && read.id === shotIds[0] && read.revision === status.boardRevision) {
            if (policy) {
                if (!read.baseRevision || read.baseRevision !== state.authoring?.storyboard)
                    throw Error('cut_review_scope: renew the retake against the last approved storyboard.');
                checkCycleRetake(dir, current, state, read, cycles, status, flowTakes);
            }
            else
                checkRetake(dir, current, state, read, cycles);
            return files;
        }
        if (policy && status.validatedRevisions.story && state.authoring?.storyboardRead?.cutReview?.some(group => group.shots.some(s => s.id === shotIds[0])))
            throw Error('cycle_review_required: if only ' + shotIds[0] + ' changed, use production_workflow review_shot with an independent shotRead and expectedRevision ' + status.boardRevision + '. Otherwise complete the storyboard handoff.');
    }
    if (policy) {
        const { pacing } = episodePerformance(dir, current, flowTakes);
        if (!pacing)
            throw Error('pacing_required: supply a complete fantasy pacing plan in scenario.md');
        requireTiming([...findings, ...pacing.findings]);
        if (status.stage !== 'prompts' || pacing.status !== 'reviewed')
            throw Error('cycle_review_required: complete the current story and storyboard pacing reads before production');
    }
    if (narrative) {
        if (status.tracked && status.stage !== 'prompts')
            throw Error('authoring_out_of_order: cut_review_required: complete the current story and directed storyboard with an independent cut review. For one shot in a previously approved sequence use production_workflow review_shot with shotRead and the current boardRevision.');
        if (status.cutReview !== 'recorded')
            throw Error('cut_review_required: ' + (status.tracked
                ? 'Complete the directed storyboard with decisionRead.cutReview for the current sequence plan.'
                : 'Record the independent review with production_workflow review_cuts for the current boardRevision.'));
        const read = state.authoring ? state.authoring.storyboardRead : state.legacyCutRead;
        cutChecks().requireCutReview(current, cycles, read?.cutReview);
    }
    return files;
}
export function requirePromptHandoff(episode, board, shotIds) {
    requireCycleHandoff(episode, board, undefined, shotIds);
    const { state } = readState(episode);
    const status = authoringStatus(episode, state, board ?? (state.authoring ? boardSource(episode).board : {}));
    const id = shotIds?.length === 1 ? shotIds[0] : undefined;
    const local = id && status.cutReview && status.boardRevision && state.shotReads?.[id]?.revision === status.boardRevision;
    if (status.tracked && status.stage !== 'prompts' && !local)
        throw new Error('authoring_out_of_order: complete the current story and directed storyboard before implementing prompts');
    return status;
}
function currentTransitions(dir, board, stage, status) {
    const revision = stage === 'story' ? status.storyRevision : status.boardRevision;
    const hash = status.documentHashes['scenario.md'];
    if (!revision || !hash)
        return;
    const source = fs.readFileSync(path.join(dir, 'scenario.md'), 'utf8');
    if (createHash('sha256').update(source).digest('hex') !== hash)
        throw Error('head_moved: reread scenario.md');
    return transitionPacket(source, revision, stage === 'storyboard' ? board : undefined);
}
function progress(episode, state, completedStage, inspect) {
    const done = new Set(state.completed.map(record => record.stage));
    const board = boardSource(episode).board;
    const { episodeCoverage } = shared('../../skills/_shared/episode-authoring/story-promises.js');
    const promiseCoverage = episodeCoverage(path.join(episode, 'storyboard'), {
        board: completedStage !== 'story' && state.authoring?.story && board.SCENES?.length ? board : undefined,
        saved: state.authoring,
    });
    const returns = shared('../../skills/_shared/episode-authoring/return-viewing.js').episode(path.join(episode, 'storyboard'), completedStage !== 'story' && board.SCENES?.length ? board : undefined);
    const status = authoringStatus(episode, state, board);
    const packet = inspect && currentTransitions(path.join(episode, 'storyboard'), board, inspect, status);
    const open = state.transitionIssues?.filter(i => !i.resolution);
    // The subtitled reel the owner is watching. A resumed session shows it and waits instead of directing again.
    // current:false means the board, a translation or the set changed since, so render it again first.
    const boardDir = path.join(episode, 'storyboard');
    const reel = status.tracked && status.stage !== 'prompts' &&
        board.SB_DOC?.stagingAnimatics?.board?.captioned;
    const previewReel = reel && reel.clip && fs.existsSync(path.join(boardDir, reel.clip)) && { path: path.join(boardDir, reel.clip), language: reel.language,
        current: !!shared('../../skills/storyboard/references/location-assets.js').reviewAnimatics(board, boardDir)
            .find((row) => row.scope === 'board')?.captioned };
    return { ...state, ...returns, promiseCoverage, authoringStatus: status, ...(previewReel && { previewReel }), ...(inspect && { transitionPacket: packet ?? null }),
        ...(open?.length && { openConcerns: open.map(({ id, stage, at }) => ({ id, stage, at })) }), next: state.active?.stage ?? STAGES.find(name => !done.has(name)) ?? 'done', episode };
}
/** Saved reads by reader and revision. Their full text stays in the state file. */
function compactProgress({ authoring, legacyCutRead, shotReads, ...rest }) {
    const brief = ({ readerId, revision }) => ({ readerId, revision });
    return { ...rest, stateFile: stateFile(rest.episode),
        ...(authoring && { authoring: { ...authoring, ...(authoring.storyRead && { storyRead: brief(authoring.storyRead) }),
                ...(authoring.storyboardRead && { storyboardRead: brief(authoring.storyboardRead) }) } }),
        ...(legacyCutRead && { legacyCutRead: brief(legacyCutRead) }),
        ...(shotReads && { shotReads: Object.fromEntries(Object.entries(shotReads).map(([id, read]) => [id, brief(read)])) }) };
}
export function manageWorkflow(raw) {
    const { compact, ...input } = parseInput(workflowSchema, raw);
    if (compact && !['status', 'complete', 'rewind'].includes(input.action))
        throw Error('workflow_compact: use compact with status, complete or rewind.');
    const result = runWorkflow(input);
    return compact ? compactProgress(result) : result;
}
function runWorkflow(input) {
    if (input.action !== 'status')
        requireReadyProject(input.episode);
    const episode = fs.realpathSync(input.episode);
    if (input.decisionRead && (!input.authoringStage || input.action !== 'complete'))
        throw Error('Use decisionRead with authoringStage completion.');
    if (input.decisionRead?.cutReview && input.authoringStage !== 'storyboard')
        throw Error('cut_review_input: submit cutReview with the directed storyboard.');
    const recording = input.action === 'record_concerns';
    if (recording !== !!input.concernRead || recording && (!input.authoringStage || !input.expectedRevision ||
        input.stage || input.entries || input.notApplicable))
        throw Error('transition_input: record_concerns needs authoringStage, expectedRevision and concernRead.');
    const retake = input.action === 'review_shot';
    if (retake !== !!input.shotRead || retake && (!input.expectedRevision || input.stage || input.authoringStage || input.entries || input.notApplicable))
        throw Error('cut_review_input: use review_shot with expectedRevision and shotRead.');
    const legacy = input.action === 'review_cuts';
    if (legacy !== !!input.legacyCutRead || legacy && (input.stage || input.authoringStage || !input.expectedRevision))
        throw Error('cut_review_input: use review_cuts with expectedRevision and legacyCutRead only for untracked legacy boards.');
    if (!legacy && !retake && !recording && input.expectedRevision && (input.action !== 'complete' || !input.authoringStage))
        throw new Error('Use expectedRevision with authoringStage completion.');
    if (input.shotIds && (input.action !== 'status' || input.stage || input.authoringStage === 'story'))
        throw Error('readiness_scope: use shotIds with action status, alone or with authoringStage storyboard.');
    if (input.action === 'status') {
        const { state } = readState(episode), result = progress(episode, state, undefined, input.authoringStage);
        return input.shotIds || input.authoringStage === 'storyboard' ? { ...result, readiness: readiness(episode, state, input) } : result;
    }
    if (input.authoringStage && !recording && (input.stage || !['complete', 'rewind'].includes(input.action)))
        throw new Error('Use authoringStage alone with complete or rewind.');
    if (!legacy && !retake && !input.stage && !input.authoringStage)
        throw new Error('workflow_stage_required');
    const folder = path.join(episode, '.work');
    fs.mkdirSync(folder, { recursive: true });
    const lock = path.join(folder, 'production-workflow.lock');
    let fd;
    try {
        fd = fs.openSync(lock, 'wx');
    }
    catch {
        throw new Error('workflow_busy: retry after the current transition');
    }
    try {
        const { state, hash: workflowHash } = readState(episode);
        if (input.authoringStage || legacy || retake) {
            const name = retake ? 'storyboard' : input.authoringStage;
            const saved = { ...state.authoring };
            const sources = { [stateFile(episode)]: workflowHash };
            const dir = path.join(episode, 'storyboard');
            const objections = (input.decisionRead ?? input.shotRead)?.transitions?.filter(t => t.verdict === 'missing' || t.verdict === 'unclear') ?? [];
            const hold = recording || objections.length > 0;
            let readFindings = '';
            if (hold) {
                const { board, hash } = boardSource(episode);
                const status = authoringStatus(episode, state, board);
                const packet = currentTransitions(dir, board, name, status);
                if (!packet || !status.tracked)
                    throw Error('transition_scope: use a tracked fiction or adapted draft.');
                if (packet.revision !== input.expectedRevision || (input.decisionRead && input.decisionRead.revision !== packet.revision))
                    throw Error('head_moved: reread the current ' + name + ' before reporting concerns.');
                for (const [file, value] of Object.entries(status.documentHashes))
                    sources[path.join(dir, file)] = value;
                if (name === 'storyboard')
                    sources[path.join(dir, 'scenes.js')] = hash;
                if (retake) {
                    const read = input.shotRead;
                    if (!shared('../../skills/storyboard/references/story-pacing.js').cyclePolicy(dir))
                        throw Error('transition_scope: only cycle retakes take replacement links.');
                    retakeTransitions(saved, read);
                    if (state.retakeHold?.id === read.id)
                        saved.storyboard = state.retakeHold.baseRevision;
                    const baseRevision = verifyRetakeBase(episode, board, { ...state, authoring: saved }, read);
                    state.retakeHold = { id: read.id, baseRevision };
                }
                recordConcerns(packet, state.transitionIssues ??= [], (input.concernRead ?? input.decisionRead ?? input.shotRead).readerId, input.concernRead?.findings ?? [], objections);
                // Name the other disagreements too, so the writer repairs them in the same pass. They never cost the reader the saved objection.
                if (input.decisionRead)
                    try {
                        const scenario = fs.readFileSync(path.join(dir, 'scenario.md'), 'utf8');
                        if (createHash('sha256').update(scenario).digest('hex') === status.documentHashes['scenario.md'])
                            readFindings = timingErrors(checkPerformanceRead(dir, scenario, name === 'storyboard' ? board : undefined, input.decisionRead).findings);
                    }
                    catch { /* The next full check reports a story it cannot read. */ }
                // Keep the original observations. A previous approval cannot clear a new objection.
                if (name === 'story')
                    delete saved.story;
                delete saved.storyboard;
            }
            else if (retake) {
                const { board, hash } = boardSource(episode);
                const status = authoringStatus(episode, state, board);
                const read = input.shotRead;
                const policy = shared('../../skills/storyboard/references/story-pacing.js').cyclePolicy(dir);
                if (!status.storyRevision || !status.cutReview || policy && board.STRUCTURE?.version !== 'structure-v2')
                    throw Error('cut_review_scope: use the full handoff for this board.');
                if (!status.boardRevision || status.boardRevision !== input.expectedRevision)
                    throw Error('head_moved: reread the board');
                const cycles = shared('../../skills/storyboard/references/story-cycles.js').readCycles(dir, board, undefined, undefined, policy ? undefined : [read.id]);
                if (cycles.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
                    throw Error('head_moved: reread the sequence plan');
                requireTiming(cycles.findings);
                let baseRevision;
                if (policy) {
                    if (state.retakeHold || read.resolutions) {
                        const packet = currentTransitions(dir, board, name, status);
                        if (!packet || state.retakeHold?.id !== read.id || !state.authoring)
                            throw Error('transition_scope: resolve concerns on the original retake or complete the full handoff.');
                        resolveConcerns(packet, state.transitionIssues ?? [], read.readerId, read.resolutions);
                        // Restore the base only inside this transaction. Reprove the one-shot change before saving.
                        state.authoring.storyboard = state.retakeHold.baseRevision;
                        delete state.retakeHold;
                    }
                    baseRevision = verifyRetakeBase(episode, board, state, read);
                    checkCycleRetake(dir, board, state, read, cycles, status);
                }
                else {
                    if (read.transitions || read.resolutions)
                        throw Error('transition_scope: only cycle retakes take replacement links.');
                    checkRetake(dir, board, state, read, cycles);
                }
                // The board takes new shots while its story is being edited. One of those waits for both reads. Reads already saved stay valid.
                if (status.revising && !state.authoring.storyboardRead.cutReview.some(group => group.shots.some(s => s.id === read.id)))
                    throw Error('cut_review_scope: ' + read.id + ' joined after the last storyboard read. Complete the story and storyboard reads first.');
                for (const [file, value] of Object.entries(status.documentHashes))
                    sources[path.join(dir, file)] = value;
                sources[path.join(dir, 'scenes.js')] = hash;
                state.shotReads = { ...state.shotReads, [read.id]: { ...read, revision: status.boardRevision, baseRevision } };
            }
            else if (legacy) {
                const { board, hash } = boardSource(episode);
                const status = authoringStatus(episode, state, board);
                if (status.tracked || !status.cutReview || !('story-cycles.json' in status.documentHashes))
                    throw Error('cut_review_scope: review_cuts is only for untracked legacy narrative boards.');
                if (!status.boardRevision || input.expectedRevision !== status.boardRevision)
                    throw Error('head_moved: reread the board');
                const cycles = shared('../../skills/storyboard/references/story-cycles.js').readCycles(dir, board);
                if (cycles.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
                    throw Error('head_moved: reread the sequence plan');
                cutChecks().requireCutReview(board, cycles, input.legacyCutRead.cutReview);
                for (const [file, value] of Object.entries(status.documentHashes))
                    sources[path.join(dir, file)] = value;
                sources[path.join(dir, 'scenes.js')] = hash;
                state.legacyCutRead = { ...input.legacyCutRead, revision: status.boardRevision };
            }
            else if (input.action === 'rewind') {
                if (name === 'story') {
                    delete saved.story;
                    delete saved.storyRead;
                }
                delete saved.storyboardRead;
                delete saved.storyboard;
            }
            else {
                const { board, hash } = boardSource(episode);
                const status = authoringStatus(episode, state, board);
                for (const [file, value] of Object.entries(status.documentHashes))
                    sources[path.join(dir, file)] = value;
                if (name === 'storyboard')
                    sources[path.join(dir, 'scenes.js')] = hash;
                const revision = name === 'story' ? status.storyRevision : status.boardRevision;
                if (!revision || (name === 'storyboard' && status.stage === 'story'))
                    throw new Error('authoring_out_of_order: complete synopsis.md and scenario.md, then the directed shot board, before prompts.');
                if (!input.expectedRevision)
                    throw new Error('expected_revision_required: pass the reviewed ' + name + ' revision from authoring status');
                if (revision !== input.expectedRevision)
                    throw new Error('head_moved: reread ' + name + ' before completing its handoff');
                const plans = shared('../../skills/_shared/episode-authoring/synopsis-plan.js');
                const readSource = (name) => {
                    const content = fs.readFileSync(path.join(dir, name), 'utf8');
                    if (createHash('sha256').update(content).digest('hex') !== status.documentHashes[name])
                        throw Error('head_moved: reread ' + name);
                    return content;
                };
                const synopsis = plans.savedSynopsis(readSource('synopsis.md'), { archived: name !== 'story' || saved.story === revision });
                // A read of another revision would turn every comparison below into noise.
                if (input.decisionRead && input.decisionRead.revision !== revision)
                    throw Error('story_read_required: decisionRead.revision names another ' + name + ' revision. Have the reader judge the current one.');
                // These checks stand apart, so one refusal lists what each of them found. Inside a block the later step needs the earlier one.
                const problems = [];
                const gather = (check) => {
                    try {
                        check();
                    }
                    catch (error) {
                        const { message } = error;
                        if (message.startsWith('head_moved'))
                            throw error;
                        problems.push(message);
                    }
                };
                const checkPerformance = (scenario) => requireTiming(checkPerformanceRead(dir, scenario, name === 'storyboard' ? board : undefined, input.decisionRead).findings);
                const channelPolicy = shared('../../skills/storyboard/references/story-pacing.js').cyclePolicy(dir);
                if (name === 'storyboard' && (channelPolicy || (saved[name] === revision && !input.decisionRead &&
                    shared('../../skills/storyboard/references/story-sequences.js').unified(board)))) {
                    const report = shared('../../skills/storyboard/references/story-cycles.js').readCycles(dir, board);
                    requireTiming(report.findings);
                    if (report.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
                        throw Error('head_moved: reread the sequence plan');
                }
                if (channelPolicy) {
                    // Reopening a previously accepted, unpaced episode must still check the policy.
                    if (saved[name] === revision && !input.decisionRead) {
                        const { pacing } = episodePerformance(dir, name === 'storyboard' ? board : undefined);
                        requireTiming(pacing?.findings ?? []);
                        if (pacing?.status !== 'reviewed')
                            throw Error('pacing_read: provide a fresh pacing read');
                    }
                }
                if (name === 'story' && (saved.story !== revision || input.decisionRead)) {
                    if (synopsis.findings.length)
                        throw Error(synopsis.findings.map((f) => f.code + ': ' + f.what).join(' / '));
                    if (!status.documentHashes['story-stages.json'])
                        throw Error('story_stages_required: save the five story properties before completing the story');
                    const stageIssues = plans.storyStageFindings(JSON.parse(readSource('story-stages.json')));
                    if (stageIssues.length)
                        throw Error(stageIssues[0].code + ': ' + stageIssues[0].what);
                    const scenario = readSource('scenario.md');
                    gather(() => checkPerformance(scenario));
                    gather(() => {
                        const beats = plans.scenarioBeatKeys(synopsis, scenario);
                        plans.requireDecisionRead(input.decisionRead, revision, beats.map((b) => [b.text]), beats.filter((b) => b.priceEvidence).map((b) => b.text));
                    });
                    saved.storyRead = input.decisionRead;
                    if (saved.story !== revision)
                        delete saved.storyboardRead;
                }
                if (name === 'storyboard') {
                    const continuity = scenarioLinks(dir, board);
                    refuse(directionChecks(episode, dir, board, continuity));
                    if (saved.storyboard !== revision || input.decisionRead) {
                        saved.storyboardRead = input.decisionRead;
                        gather(() => checkPerformance(readSource('scenario.md')));
                        gather(() => {
                            const { beats, coverage } = boundBeats(synopsis, readSource('scenario.md'), continuity());
                            const priceEvidence = coverage.flatMap((b, i) => beats[i].priceEvidence ? b.passages : []);
                            gather(() => plans.requireDecisionRead(input.decisionRead, revision, coverage.map((b) => b.passages), priceEvidence));
                            gather(() => plans.requireAdaptationRead(coverage, input.decisionRead?.adaptations));
                        });
                    }
                    gather(() => shared('../../skills/storyboard/references/location-assets.js').requireStoryboardPreviz(board, dir));
                    if (!status.cutReview && shared('../../skills/storyboard/references/story-sequences.js').unified(board))
                        gather(() => requireTiming(shared('../../skills/storyboard/references/story-cycles.js').readCycles(dir, board).findings));
                    if (status.cutReview)
                        gather(() => {
                            const cycles = shared('../../skills/storyboard/references/story-cycles.js').readCycles(dir, board);
                            if (cycles.sha256 !== (status.documentHashes['story-cycles.json'] ?? null))
                                throw Error('head_moved: reread the sequence plan');
                            cutChecks().requireCutReview(board, cycles, saved.storyboardRead?.cutReview);
                        });
                }
                if (name === 'story' && saved.story !== revision)
                    delete saved.storyboard;
                const read = input.decisionRead;
                const open = state.transitionIssues?.some(i => i.stage === name && !i.resolution);
                if (read || open) {
                    const packet = currentTransitions(dir, board, name, status);
                    if (packet) {
                        if (read)
                            gather(() => checkTransitions(packet, read.transitions));
                        gather(() => resolveConcerns(packet, state.transitionIssues ?? [], read?.readerId ?? '', read?.resolutions));
                    }
                    else if (open || read?.transitions?.length || read?.resolutions?.length) {
                        problems.push('transition_scope: resolve outstanding concerns on a current fiction or adapted handoff.');
                    }
                }
                if (problems.length)
                    throw Error(problems.join('\n'));
                saved[name] = revision;
                if (name === 'storyboard')
                    rememberApprovedShots(episode, board, revision);
            }
            if (!legacy && (!retake || hold)) {
                state.authoring = saved;
                delete state.shotReads;
                if (!retake)
                    delete state.retakeHold;
            }
            fs.mkdirSync(dir, { recursive: true });
            const temporary = path.join(folder, randomUUID() + '.tmp');
            try {
                fs.writeFileSync(temporary, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
                replaceBoardFile(dir, temporary, stateFile(episode), sources);
            }
            finally {
                fs.rmSync(temporary, { force: true });
            }
            if (retake && !hold && state.shotReads[input.shotRead.id].baseRevision)
                return { episode, shotRead: state.shotReads[input.shotRead.id] };
            if (hold)
                return { ...progress(episode, state), transitionStatus: 'needs_revision', ...(readFindings && { readFindings }) };
            return progress(episode, state, input.action === 'complete' ? name : undefined);
        }
        const stage = input.stage;
        let openingReview;
        if (input.action === 'begin') {
            state.active = { stage, entries: (input.entries ?? []).map(entry => ({ ...entry,
                    text: canonicalPath(path.resolve(episode, entry.text)), ...(entry.image ? { image: canonicalPath(path.resolve(episode, entry.image)) } : {}),
                    ...(entry.images ? { images: entry.images.map(file => canonicalPath(path.resolve(episode, file))) } : {}),
                    ...(entry.blend ? { blend: canonicalPath(path.resolve(episode, entry.blend)) } : {}),
                    ...(entry.video ? { video: canonicalPath(path.resolve(episode, entry.video)) } : {}),
                })), ...(input.notApplicable ? { notApplicable: input.notApplicable } : {}) };
        }
        else if (input.action === 'complete') {
            if (state.active?.stage !== stage)
                throw new Error('workflow_out_of_order: begin this stage first');
            if (stage === 'text_storyboard')
                openingReview = requireStoryOutline(episode);
            if (stage === 'blender_composition')
                shared('../../skills/storyboard/references/location-assets.js').requireStoryboardPreviz(boardSource(episode).board, path.join(episode, 'storyboard'));
            const hashes = {};
            for (const entry of state.active.entries)
                for (const file of [entry.text, entry.image, ...(entry.images ?? []), entry.blend, entry.video])
                    if (file && fs.existsSync(file))
                        hashes[file] = digest(file);
            state.completed = [...state.completed.filter(record => record.stage !== stage), { ...state.active, hashes }];
            delete state.active;
        }
        else if (input.action === 'rewind') {
            state.completed = state.completed.filter(record => record.stage !== stage);
            if (state.active?.stage === stage)
                delete state.active;
        }
        atomicJson(stateFile(episode), state);
        return { ...progress(episode, state), ...(openingReview && { openingReview }) };
    }
    finally {
        fs.closeSync(fd);
        fs.unlinkSync(lock);
    }
}
/**
 * A story-v2 text storyboard completes only once its story is written sequence → scene → shot story
 * and every shot has its characters (user directive 2026-10-31).
 */
function requireStoryOutline(episode, existing) {
    const file = path.join(episode, 'storyboard/scenes.js');
    if (!fs.existsSync(file))
        return;
    const board = existing ?? boardSource(episode).board;
    refuse(outlineChecks(episode, board));
    if (board.STORY?.hookContractVersion === 1)
        return readOpeningReviewSummary(file);
}
/** Completion stops at the first check that finds something. Status reports every one of them. */
function refuse(checks) {
    for (const { find, message } of checks) {
        const found = find();
        if (found.length)
            throw Error(message?.(found) ?? found[0].what);
    }
}
const storyReference = (name) => shared('../../skills/storyboard/references/' + name + '.js');
/** The shot or scene that a contract sentence names. */
function named(board, words) {
    const tokens = new Set(words.match(/[\w-]+/g)), card = board.SCENES?.find(c => c.id && tokens.has(c.id));
    const no = card ? card.scene : Number(/\bscene (\d+)\b/.exec(words)?.[1] ?? NaN);
    return { ...(card && { shotId: card.id }), ...(Number.isInteger(no) && { sceneNo: no }) };
}
function outlineChecks(episode, board) {
    const dir = path.join(episode, 'storyboard'), contract = storyReference('structure-contract');
    const located = (rows) => rows.map(({ what }) => ({ ...named(board, what), what }));
    const joined = (found) => found.map(f => f.what).join('; ');
    return [
        { stage: 'outline', message: joined, find: () => located(storyReference('opening-hook').checkBoardHook(board, dir)) },
        { stage: 'outline', message: found => found.map(f => f.what).join(' / '),
            find: () => contract.sceneEditFindings(contract.sceneEditReview(board, undefined, placedJoinAudio(board, dir)))
                .filter((issue) => issue.level === 'bad').map((issue) => ({ ...named(board, issue.where + ' ' + issue.what), code: issue.code, what: issue.code + ' (' + issue.where + '): ' + issue.what })) },
        ...(board.STORY?.version === 'story-v2' ? [
            { stage: 'outline', message: joined, find: () => located([...(board.STRUCTURE?.scenes ?? [])
                        .flatMap(scene => contract.sceneGeography(board, scene.no).findings), ...sceneDurationFindings(board, episode)]) },
            { stage: 'outline', message: (found) => 'story_outline_required: ' + joined(found),
                find: () => outlineRows(board, [...contract.outlineGaps(board), ...contract.castGaps(board)]) },
        ] : []),
    ];
}
const outlineRows = (board, gaps) => gaps.map(what => ({ ...named(board, what), code: 'story_outline_required', what }));
/** Every deterministic direction check, in the order complete refuses them. */
function directionChecks(episode, dir, board, continuity) {
    const shots = (board.SCENES ?? []).filter(shot => !['outro', 'broll'].includes(shot?.type ?? ''));
    const list = board.STRUCTURE?.scenes ?? [], scenes = new Set(list.map(scene => scene.no));
    const card = (shot) => ({ shotId: shot.id, sceneNo: shot.scene });
    const byId = (id) => card(shots.find(shot => shot.id === id) ?? { id });
    let timings;
    return [
        ...outlineChecks(episode, board),
        { stage: 'timing', find: () => list.flatMap(scene => caught(() => {
                const timing = timings ??= sceneTimingContext(board, episode);
                checkShotRun(board, scene.no, undefined, timing.rows, false, timing);
            }, { sceneNo: scene.no })) },
        // A shot-video board is directed once every generated shot states its camera work.
        { stage: 'direction', find: () => storyReference('shot-video').missingCameraWork(board).map(id => ({ ...byId(id), code: 'shot_camera_required', field: 'shot.cameraWork',
                what: 'shot_camera_required: state the camera work of ' + id + ' with shot_icons move. A held frame is camera.static with its reason.' })),
            message: found => 'shot_camera_required: state the camera work of ' + found.map(f => f.shotId).join(', ') +
                ' with shot_icons move before completing the storyboard. A held frame is camera.static with its reason.' },
        { stage: 'outline', message: found => 'story_outline_required: ' + found.map(f => f.what).join('; '), find: () => {
                const routing = storyReference('render-routing'), gaps = [...storyReference('structure-contract').outlineGaps(board)];
                for (const item of routing.directorRenderFindings(board))
                    gaps.push(item.where + ' ' + item.what);
                for (const shot of shots) {
                    if (!scenes.has(shot.scene))
                        gaps.push('shot ' + shot.id + ' needs a storyboard scene');
                    if (!routing.isDirectedCard(shot))
                        continue;
                    const directed = shot.shot?.size || shot.timeline?.framing || shot.visual?.camera?.view ||
                        shot.shot?.composition && Object.keys(shot.shot.composition).length ||
                        ['motion_html', 'data_graph', 'character_html', 'object_html', 'editorial_html', 'stock_video'].includes(shot.shot?.render?.mode ?? '') && String(shot.summary ?? '').trim();
                    if (!directed)
                        gaps.push('shot ' + shot.id + ' needs its framing or graphic direction');
                }
                const found = outlineRows(board, gaps);
                for (const scene of list)
                    for (const what of storyReference('scene-direction').cameraPlanProblems(scene, shots.filter(shot => shot.scene === scene.no), true, (board.STORY?.sceneCameraVersion ?? 0) >= 1))
                        found.push({ sceneNo: scene.no, ...named(board, what), code: 'story_outline_required', what });
                return shots.length || found.length ? found : [{ code: 'story_outline_required', what: 'direct at least one shot' }];
            } },
        { stage: 'direction', find: () => missingDirections(board, shots).map(shot => ({ ...card(shot), what: intentMessage })),
            message: found => intentMessage + ' ' + found.map(f => f.shotId).join(', ') },
        { stage: 'direction', find: () => shots.flatMap(shot => caught(() => requireActingDirections([shot]), card(shot))),
            message: () => caught(() => requireActingDirections(shots))[0].what },
        { stage: 'performance', find: () => continuity().status === 'unreadable' ? [{ code: 'scenario_speech_unreadable',
                    what: 'scenario_speech_unreadable: ' + continuity().findings.map(f => f.what).join(' / ') }] : [] },
        { stage: 'performance', find: () => continuity().dialogue?.status !== 'different' ? [] :
                storyReference('scenario-speech').speechFindings(continuity().dialogue).map((f) => ({ ...named(board, f.where), code: 'scenario_speech_changed', what: f.where + ' ' + f.what })),
            message: found => 'scenario_speech_changed: ' + found.slice(0, 4).map(f => f.what).join(' / ') +
                '. Read storyboard_read.scenarioContinuity.dialogue for the full comparison before completing this revision.' },
    ];
}
/** Read the scenario once, when a check first needs it. */
function scenarioLinks(dir, board) {
    let links;
    return () => links ??= storyReference('scenario-continuity').readScenarioContinuity(dir, board);
}
/** Bind each reviewed turn of the synopsis, and its cause, to the shots that perform it. */
function boundBeats(synopsis, scenario, continuity) {
    if (!synopsis.presentation)
        throw Error('synopsis_plan_required: recheck the historical synopsis and story before handing off a newly directed board.');
    const beats = shared('../../skills/_shared/episode-authoring/synopsis-plan.js').scenarioBeatKeys(synopsis, scenario);
    const coverage = continuity.beatCoverage;
    if (!coverage || beats.some((b, i) => coverage[i]?.key !== b.key || !coverage[i].passages.length) ||
        continuity.links.some(link => link.status !== 'linked'))
        throw Error('synopsis_beat_shot_required: bind the reviewed turns and their causes to performed actions or lines in shot order.');
    return { beats, coverage };
}
/** One read-only report. It neither records nor predicts an approval. */
function readiness(episode, state, { shotIds, authoringStage }) {
    const { board, hash } = boardSource(episode), status = authoringStatus(episode, state, board);
    const unknown = shotIds?.filter(id => board.SCENES?.filter(c => c.id === id).length !== 1);
    if (unknown?.length)
        throw Error('readiness_scope: choose shots on the current board. Unknown: ' + unknown.join(', '));
    const full = authoringStage === 'storyboard', rows = [];
    if (status.tracked && status.stage === 'story')
        rows.push(row('story', { code: 'authoring_out_of_order',
            what: 'authoring_out_of_order: the current story has no approval' + (status.revising ? '. It changed after the last read' : '') + '.' }));
    for (const issue of state.transitionIssues ?? [])
        if (!issue.resolution)
            rows.push(row(issue.stage === 'story' ? 'story' : 'handoff', {
                ...named(board, issue.at), kind: 'review', code: 'transition_unresolved', what: 'transition_unresolved: ' + issue.id + ' at ' + issue.at + ': ' + issue.reason,
                next: 'Repair or answer it, then have the reader settle it in decisionRead.resolutions.'
            }));
    if (full)
        rows.push(...storyboardRows(episode, board, status));
    if (shotIds) {
        const handoff = (ids) => requirePromptHandoff(episode, board, ids), context = inspection(episode, board, handoff);
        const local = shotIds.flatMap(id => shotReadiness(episode, board, id, context));
        // An exception covers one shot. Work that combines several needs the full handoff.
        if (shotIds.length > 1 && !local.some(r => r.stage === 'handoff'))
            rows.push(...caught(() => handoff(shotIds)).map(f => row('handoff', { ...f, kind: 'review' })));
        rows.push(...local, row('request', { kind: 'unknown', code: 'request_unchecked',
            what: 'request_unchecked: new prompt words, the reference order and an edit source are checked when that call is made.' }));
    }
    return { scope: shotIds ? full ? 'both' : 'shots' : 'storyboard', boardSha256: hash, boardRevision: status.boardRevision ?? null, rows: ordered(board, rows) };
}
function storyboardRows(episode, board, status) {
    const dir = path.join(episode, 'storyboard'), rows = [];
    const add = (stage, found) => rows.push(...found.map(f => row(stage, f)));
    const continuity = scenarioLinks(dir, board);
    for (const { stage, find } of directionChecks(episode, dir, board, continuity)) {
        let found = [];
        add(stage, [...caught(() => { found = find(); }), ...found]);
    }
    const plans = shared('../../skills/_shared/episode-authoring/synopsis-plan.js');
    const source = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
    // Completion compares the performance again only for a revision that nobody approved yet.
    // The rows that ask for a read belong to the reader, not to the repair list.
    let performance;
    if (status.tracked && status.documentHashes['scenario.md'] && status.validatedRevisions.storyboard !== status.boardRevision) {
        if (status.documentHashes['synopsis.md'])
            add('performance', caught(() => boundBeats(plans.savedSynopsis(source('synopsis.md'), { archived: true }), source('scenario.md'), continuity())));
        performance = checkPerformanceRead(dir, source('scenario.md'), board);
    }
    else if (storyReference('story-pacing').cyclePolicy(dir))
        performance = { pacing: episodePerformance(dir, board).pacing };
    for (const report of [performance?.pacing, performance?.knowledge])
        rows.push(...clockRows('performance', board, report?.findings.filter(f => !f.code.endsWith('_read'))));
    if (status.cutReview || storyReference('story-sequences').unified(board) || storyReference('story-pacing').cyclePolicy(dir)) {
        const cycles = storyReference('story-cycles').readCycles(dir, board);
        rows.push(...clockRows('timing', board, cycles.findings));
        if (status.cutReview && !cycles.unified && (cycles.draft || cycles.issue || !cycles.cycles))
            add('timing', [{ code: 'cut_review_plan', what: 'cut_review_plan: ' + (cycles.issue || 'Bind all six functions to the performance first.') }]);
    }
    const locations = storyReference('location-assets');
    add('staging', caught(() => locations.requireSites(board, dir)).map(f => ({ ...named(board, f.what), ...f })));
    if (!board.SCENES?.length)
        add('staging', caught(() => locations.requireStoryboardPreviz(board, dir)));
    else
        add('staging', locations.staleScenes(board, dir).map(no => ({ sceneNo: no, code: 'blender_previz_required',
            what: 'blender_previz_required: ' + (no === undefined ? 'unassigned shots need' : 'scene ' + no + ' needs') + ' a current Blender staging sheet.' })));
    if (status.boardRevision && (status.tracked ? status.validatedRevisions.storyboard !== status.boardRevision : status.cutReview === 'required'))
        add('handoff', [{ kind: 'review', code: status.cutReview === 'required' ? 'cut_review_required' : 'story_read_required',
                what: (status.cutReview === 'required' ? 'cut_review_required' : 'story_read_required') + ': no independent read covers boardRevision ' + status.boardRevision + '.',
                next: status.tracked ? 'Give a fresh reader transitionPacket and the board, then complete authoringStage:"storyboard" with their decisionRead: transitions, adaptations' +
                    (performance?.knowledge ? ', knowledge' : '') + (performance?.pacing ? ', pacingRead' : '') + (status.cutReview ? ', cutReview' : '') + '.' :
                    'Record the independent read with production_workflow review_cuts.' }]);
    return rows;
}
