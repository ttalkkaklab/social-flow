import { parseInput } from './tool-define.js';
import { actionSlice } from './action-spec.js';
import { checkOrderedStates } from './shot-composition.js';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { episodePin, syncFlowVoice, voiceRequest, voiceRoster } from './flow-voice.js';
import { assetCoverage } from './asset-coverage.js';
import { check as isHeld, lock } from 'proper-lockfile';
import { z } from 'zod';
import { createRequire } from 'node:module';
import { previousAttempts } from './video-routing.js';
import { previewReadinessSummary, requirePreVideoPreviewDecision } from './video-preview.js';
import { requireCycleHandoff, selectedFlowDurations } from './production-workflow.js';
import { actingRequired } from './video-prompt.js';
import { prepareFlow, sizeFlowFixture } from './flow-prepare.js';
import { productionMetrics } from './production-metrics.js';
import { cameraReadinessSnapshot, evaluateSceneCameraReadiness } from './scene-camera-review.js';
import { evaluateBoardProportionGate } from './character-proportion.js';
import { commerceGate } from './commerce-parity.js';
import { episodeCast, localSources, sheetInventory } from './flow-inputs.js';
import { executeImage } from './image-routing.js';
import { checkImageResolution } from './flow-image.js';
import { loadPlan } from './openai-job.js';
import { requireReadyProject } from './project.js';
import { verifyImageFile, readImageMetadata } from './image-media.js';
import { matchesStagedPicture, needsScenePreviz, pictureSlots, requiresStagedPicture, stagedPreview, stagedPictureKey } from './shot-image-basis.js';
import { readBoard, verifyShotImageInputs } from './storyboard.js';
import { atomicJson, canonicalPath, routingHash } from './routing-files.js';
import { videoTransaction } from './video-state.js';
import { completeVideo, inspectMedia } from './video-probe.js';
import { actionDirection, FLOW_EDITOR_MODEL, FLOW_EDITOR_MODELS, FLOW_VEO_LITE_LP_MODEL, isFlowEditorModel, isFlowVeoLiteModel } from './action-rehearsal.js';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid();
const base = { episode: z.string().refine(path.isAbsolute) };
const browser = { ...base, spaceId: z.number().int().positive() };
const bind = { ...browser, name: z.string().trim().min(1).max(90), profileId: z.string().min(1).max(80),
    confirmProject: z.literal(true) };
const scope = { sceneNo: z.number().int().positive().optional(), part: z.string().min(1).optional() };
const unit = { sceneNo: z.number().int().positive(), part: scope.part };
const modes = { plainSpokenLine: z.literal(true).optional().describe('Render the single native spoken line without quotation marks to reduce unwanted subtitles.'), indexSpeechCues: z.literal(true).optional().describe('For a single Korean line, refer to unique spoken timing cues by position outside the dialogue to avoid stray captions.'), reviewedStart: hex.optional().describe('SHA-256 of the finished opening after comparing its crop, cast and blocking with the Blender guide. Repeat it for sync and draft.'),
    voiceWithImages: z.literal(true).optional().describe('The approved stills show the sole visible speaker. Verify the registered character and attach its pinned voice once without repeating its portraits. Use Ingredients. Spoken shots default to Omni.'),
    storyImages: z.array(hex).min(2).max(5).optional(), endFrame: hex.optional(), motionApproval: hex.optional(), noPreviz: z.literal(true).optional(), openingContains: z.array(hex).min(1).max(50).optional(), voiceDirections: z.array(z.object({
        speaker: z.string().regex(/^[a-z0-9-]+$/), sampleSha256: hex,
        direction: z.string().trim().min(4).max(360).regex(/^[^@"“”\r\n]+$/)
    }).strict()).min(1).max(12).optional(), mode: z.enum(['frames', 'ingredients']).default('frames'), aspect: z.enum(['16:9', '9:16']).optional(),
    seconds: z.number().int().min(3).max(15).default(4), resolution: z.enum(['360p', '720p']).default('720p'),
    model: z.enum(FLOW_EDITOR_MODELS).optional().describe('Google Flow editor model family. Defaults to the channel saved Flow preference (hybrid: Veo 3.1 - Lite [Lower Priority] for silent 720p 4/6/8s shots when saved, falling back to Omni 1.2 Flash for spoken shots, voice links, motion clips, 360p, or other durations) or Omni 1.2 Flash.') };
const requestId = z.string().regex(/^flow-[a-z0-9][a-z0-9_-]{0,58}$/);
const request = { ...browser, requestId };
const approvedAttemptLimit = z.literal(20).optional().describe('Only with explicit user approval for twenty attempts per shot. Repeat on preflight, draft and generate, or once for the batch. Credit caps still apply.');
const batchEditors = {
    parallelism: z.number().int().min(1).max(4).default(4)
        .describe('Use up to four dedicated Flow editors for independent work. Set 1 for serial execution.'),
    parallelSpaceIds: z.array(z.number().int().positive()).min(1).max(3).optional()
        .describe('Use only these additional dedicated spaces on the same profile instead of opening more.'),
};
const batchEntry = z.object({ ...unit, ...modes, requestId, manifest: hex, compositionGuide: z.boolean().optional(),
    maxCredits: z.number().int().nonnegative().max(100000) }).strict();
export const flowSessionSchema = z.discriminatedUnion('action', [
    z.object({ ...browser, action: z.literal('image_batch'), ...batchEditors,
        imageEntries: z.array(z.object({ planId: hex, directory: z.string().refine(path.isAbsolute).optional(),
            characters: z.array(z.string().min(1)).max(3).default([]) }).strict()).min(1).max(40)
            .describe('Independent Google Flow image plans with the registered character owners in prompt order. Use the episode directory unless the plan belongs to its channel or workspace.'),
        rights: z.literal(true), confirmDirect: z.literal(true), maxCredits: z.literal(0) }).strict(),
    z.object({ ...browser, action: z.literal('batch'), approvedAttemptLimit,
        continueIndependent: z.literal(true).optional()
            .describe('For action batch only. Keep free editors working on independent shots. Return completed, pending, failed and untouched entries. Never resend a submitted request.'),
        ...batchEditors,
        entries: z.array(batchEntry).min(1).max(40), rights: z.literal(true),
        maxTotalCredits: z.number().int().nonnegative().max(1000000), confirmCharge: z.literal(true), confirmDirect: z.literal(true),
        waitSeconds: z.number().int().nonnegative().max(1800).default(0) }).strict(),
    z.object({ ...bind, action: z.literal('create') }).strict(),
    z.object({ ...bind, action: z.literal('bind') }).strict(),
    z.object({ ...bind, action: z.literal('replace'), previousProject: uuid }).strict(),
    z.object({ ...base, action: z.literal('status'), requestId: requestId.optional() }).strict(),
    z.object({ ...base, action: z.literal('checkpoint') }).strict(),
    z.object({ ...base, action: z.literal('stop') }).strict(),
    z.object({ ...base, action: z.literal('resume'), confirmProject: z.literal(true) }).strict(),
    z.object({ ...browser, action: z.literal('inventory') }).strict(),
    z.object({ ...browser, action: z.literal('voice'), owner: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), voice: voiceRequest, revision: hex }).strict(),
    z.object({ ...browser, action: z.literal('character'), manifest: hex, rights: z.literal(true), owner: z.string().regex(/^[a-z0-9-]+$/),
        face: hex, turnaround: hex.optional(), name: z.string().regex(/^[\p{L}\p{N} _-]{1,64}$/u), existing: z.object({ id: uuid, key: uuid, bodyKey: uuid.optional() }).strict().optional() }).strict(),
    z.object({ ...browser, action: z.literal('balance') }).strict(),
    z.object({ ...base, action: z.literal('sheets') }).strict(),
    z.object({ ...base, action: z.literal('preflight'), approvedAttemptLimit, includeReview: z.literal(true).optional(),
        checks: z.array(z.object({ ...unit, ...modes }).strict()).min(1).max(40) }).strict(),
    z.object({ ...base, ...scope, ...modes, action: z.literal('diff') }).strict(),
    z.object({ ...browser, ...scope, ...modes, action: z.literal('sync'), manifest: hex, rights: z.literal(true), sheets: z.boolean().optional(),
        images: z.array(hex).min(1).max(100), pair: z.record(hex, uuid).optional() }).strict(),
    z.object({ ...request, ...unit, ...modes, action: z.literal('draft'), approvedAttemptLimit, manifest: hex, rights: z.literal(true),
        compositionGuide: z.boolean().optional(), resumeDraft: z.boolean().optional() }).strict(),
    z.object({ ...request, action: z.literal('generate'), approvedAttemptLimit, planId: hex, confirmCharge: z.literal(true), confirmDirect: z.literal(true),
        maxCredits: z.number().int().nonnegative().max(100000), maxTotalCredits: z.number().int().nonnegative().max(1000000) }).strict(),
    z.object({ ...request, action: z.literal('observe') }).strict(),
    z.object({ ...base, requestId, action: z.literal('close'), planId: hex, confirmFullCharge: z.literal(true) }).strict(),
    z.object({ ...request, action: z.literal('download'), resultId: uuid }).strict(),
]);
// MCP clients expect one top-level object. Runtime validation is stricter per action.
export const flowToolSchema = z.object(Object.assign({}, ...flowSessionSchema.options.map(o => o.shape)))
    .partial().extend({ ...base, action: z.enum(flowSessionSchema.options.map(o => o.shape.action.value)) }).strict();
const check = (ok, issue) => { if (!ok)
    throw new Error('flow_' + issue); };
const result = z.object({ state: z.enum(['processing', 'unknown', 'candidate', 'not_sent']), id: uuid.optional(),
    reason: z.string().regex(/^flow_[a-z_]+$/).optional(),
    progress: z.string().nullable().optional(), promptMatches: z.boolean().optional(), before: z.array(z.union([uuid, hex])).optional() }).strict();
const stage = new URL('../../skills/generate-cut-videos/references/flow-live.mjs', import.meta.url).href;
// No user-authored code, shell, URL or selector is executed. The plugin only
// attaches to the agent's dedicated page on the requested Ego Lite profile.
const runEgo = (spaceId, profileId, job) => new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify({ spaceId, profileId, job })).toString('base64url');
    const program = [
        'const {spaceId,profileId,job}=JSON.parse(Buffer.from("' + data + '","base64url"));',
        'const {drive}=await import(' + JSON.stringify(stage) + ');',
        'const entry=(await listTaskSpaces()).find(e=>e.id===spaceId);',
        'if(!entry||entry.ownership!=="agent"||entry.createdBy!=="agent"||entry.profileId!==profileId) throw new Error("flow_wrong_space");',
        'const session=await taskSpace(spaceId);',
        'if((await session.tabs()).length!==1||(await session.pages())[0]?.label!=="p1") throw new Error("flow_dedicated_tab_required");',
        'const value=job.action==="openEditor" ? {spaceId:(await createTaskSpace(job.name,{profileId})).spaceId} : await drive(session.page("p1"),job,()=>session.newPage());',
        'console.log("FLOW_RESPONSE "+Buffer.from(JSON.stringify(value)).toString("base64url"));',
    ].join('\n');
    const child = spawn('ego-browser', ['nodejs'], { stdio: ['pipe', 'pipe', 'pipe'], timeout: 180000 });
    let out = '', err = '';
    child.stdout.on('data', s => { out = (out + s).slice(-262144); });
    child.stderr.on('data', s => { err = (err + s).slice(-262144); });
    child.on('error', () => reject(new Error('flow_ego_unavailable')));
    child.stdin.on('error', () => reject(new Error('flow_ego_interrupted')));
    child.on('close', code => {
        const match = /^FLOW_RESPONSE ([\w-]+)$/m.exec(out + '\n' + err);
        if (code !== 0 || !match) {
            const reason = /\bflow_[a-z_]+\b/.exec(err + '\n' + out)?.[0];
            return reject(new Error(reason || 'flow_ego_unconfirmed'));
        }
        try {
            resolve(JSON.parse(Buffer.from(match[1], 'base64url').toString()));
        }
        catch {
            reject(new Error('flow_response_invalid'));
        }
    });
    child.stdin.end(program);
});
function directory(root, ...parts) {
    let dir = root;
    for (const part of parts) {
        dir = path.join(dir, part);
        try {
            fs.mkdirSync(dir, { mode: 0o700 });
        }
        catch (e) {
            if (e.code !== 'EEXIST')
                throw e;
        }
        check(fs.lstatSync(dir).isDirectory() && fs.realpathSync.native(dir) === dir, 'unsafe_directory');
    }
    return dir;
}
function castRequirements(files, state, board) {
    let win = board;
    if (!win) {
        const file = path.join(files.directory, 'scenes.js');
        if (!fs.existsSync(file))
            return [];
        win = readBoard(file, files.read(file)).win;
    }
    return episodeCast(files, win).map(entry => {
        const faceSynced = Boolean(entry.face && uuid.safeParse(state.assets[entry.face]).success);
        const turnaroundSynced = entry.turnaround ? Boolean(uuid.safeParse(state.assets[entry.turnaround]).success) : undefined;
        const character = !entry.problem && entry.face
            ? Object.values(state.characters ?? {}).find(c => c.owner === entry.owner && c.face === entry.face &&
                (!entry.turnaround || c.turnaround === entry.turnaround))
            : undefined;
        const registered = Boolean(character && uuid.safeParse(character.id).success);
        return {
            owner: entry.owner, slot: entry.slot,
            ...(entry.face ? { face: entry.face } : {}), faceSynced,
            ...(entry.turnaround ? { turnaround: entry.turnaround, turnaroundSynced } : {}),
            registered,
            ...(character ? { characterId: character.id, characterName: character.name } : {}),
            ...(entry.problem ? { problem: entry.problem } : {}),
        };
    });
}
function sheetPlan(files, state) {
    const file = path.join(files.directory, 'scenes.js');
    const { win, sha256: boardSha256 } = readBoard(file, files.read(file));
    const sheets = sheetInventory(files, win);
    const map = new Map();
    for (const { alias, source, slot, role, owner } of sheets.pictures) {
        if (!source || !alias)
            continue;
        const { sha256, path, kind } = source;
        const item = map.get(sha256) ?? { sha256, name: alias + '.' + kind, path, id: state.assets[sha256], uses: [] };
        item.uses.push({ slot, role, owner, path });
        map.set(sha256, item);
    }
    const items = [...map.values()];
    check(new Set(items.map(i => i.name)).size === items.length, 'alias_collision');
    const binding = state.binding;
    const requiredCharacters = castRequirements(files, state, win);
    const pendingCharacters = requiredCharacters.filter(c => !c.registered).map(c => c.owner);
    const voiceStatus = voiceRoster(files, win, requiredCharacters, binding);
    const speaking = new Set(win.SCENES?.flatMap(s => (s.narration ?? []).filter(l => l.tts?.trim()).map(l => l.speaker)));
    const pendingVoices = voiceStatus.filter(v => speaking.has(v.owner) && v.status !== 'pinned').map(v => v.owner);
    return { manifest: routingHash({ episode: files.base, binding, boardSha256, sheets }), items, characters: Object.values(state.characters ?? {}),
        requiredCharacters, pendingCharacters, voiceStatus, pendingVoices,
        voices: binding ? voiceStatus.map(v => v.status === 'pinned' ? { owner: v.owner, status: 'pinned', sha256: v.sha256, flowAudioId: v.flowAudioId, localOnly: false } :
            { owner: v.owner, status: 'pending', localOnly: true }) : sheets.voices,
        issues: sheets.issues, destination: binding ? { project: binding.project, name: binding.name } : null };
}
// A staged picture has two independent witnesses. shot_image records what
// it composed from, and the reviewer selects the exact finished pixels.
function checkStagedImages(card, board, files, items, input, aspect, failures, evidence) {
    const load = createRequire(import.meta.url);
    const locations = load('../../skills/storyboard/references/location-assets.js');
    if (!requiresStagedPicture(board, card, files.directory)) {
        // A legacy study can still name this shot's camera after a rewrite removed the binding.
        try {
            locations.requireSites(board, files.directory, [card.id]);
        }
        catch (error) {
            failures.add('staged_preview_stale: ' + error.message);
        }
        return;
    }
    const preview = stagedPreview(card);
    const location = card.shot?.location;
    const layout = load('../../skills/storyboard/references/screen-layout.js');
    if (!location?.staging || !preview?.start || !preview.evidenceKey || locations.renderEvidence(preview) !== preview.evidenceKey ||
        layout.layoutKey(card, preview) !== preview.layoutKey) {
        failures.add('staged_preview_stale');
        return;
    }
    const guides = [preview.start, preview.middle, preview.end, ...Object.values(preview.waypoints ?? {})];
    const raw = new Set(guides.map(g => g?.sha256));
    try {
        const real = needsScenePreviz(board, card, files.directory);
        if (real)
            locations.requireStoryboardPreviz(board, files.directory, card.scene, card.id);
        if (real || preview.contact) {
            const report = files.locate(path.join(path.dirname(preview.start.path), 'staging.json'));
            const contents = files.read(report);
            if (!preview.contact || locations.digest(JSON.parse(contents)) !== locations.digest(preview.contact))
                throw Error('staging_report_changed');
            evidence[report] = sha(contents);
        }
        if (location.manifest && location.manifestSha256) {
            const file = files.locate(location.manifest);
            evidence[file] = location.manifestSha256;
            const model = JSON.parse(files.read(file)).assets?.blend;
            if (model)
                evidence[files.locate(model.path, path.dirname(file))] = model.sha256;
        }
        for (const pin of location.staging.pins ?? []) {
            const file = files.locate(pin.manifest);
            evidence[file] = pin.sha256;
            evidence[files.locate('source.blend', path.dirname(file))] = JSON.parse(files.read(file)).sha256;
        }
        for (const guide of guides) {
            if (files.inspect(guide.path).sha256 !== guide.sha256)
                throw Error('guide_changed');
            evidence[files.locate(guide.path)] = guide.sha256;
        }
    }
    catch (error) {
        failures.add('staged_preview_stale');
        if (error instanceof Error && error.message.startsWith('blender_previz_required:'))
            failures.add(error.message);
        return;
    }
    const landing = card.visual?.guideFrames?.some(row => row.cameraAnchor === 'end' && row.required) ||
        pictureSlots(board, card).some(slot => slot.key === 'end');
    if (card.shot?.coverage?.referenceUse === 'continuity')
        failures.add('staged_opening_required');
    let hasLanding = false;
    let reviewed;
    for (const item of items) {
        if (raw.has(item.sha256) || item.sha256 === preview.sha256)
            failures.add('staged_proxy_input');
        for (const use of item.uses) {
            if (use.role !== 'start' && use.role !== 'end' && use.role !== 'guide')
                continue;
            const index = Number(use.slot.match(/-guide-([0-9]+)\.image$/)?.[1]);
            // Promotion to End changes the editor slot, not the origin of the still.
            const key = index ? stagedPictureKey(card, 'start', index) : use.role;
            if (key === 'end')
                hasLanding = true;
            if ((landing || card.shot?.landing) && use.role === 'end' && key !== 'end')
                failures.add('staged_end_required');
            try {
                if (!matchesStagedPicture(board, card, key, item.sha256, file => files.inspect(file).sha256))
                    failures.add('staged_picture_required');
                const file = files.locate(use.path, files.channel);
                const image = readImageMetadata(file);
                evidence[file] = item.sha256;
                if (image.sha256 !== item.sha256 || Math.abs(image.width / image.height / (aspect === '9:16' ? 9 / 16 : 16 / 9) - 1) > .01)
                    failures.add('staged_aspect_mismatch');
            }
            catch {
                failures.add('staged_picture_required');
            }
            if (use.role === 'end' && input.endFrame !== item.sha256)
                failures.add('staged_end_review_required');
            if (use.role === 'start') {
                if (input.reviewedStart !== item.sha256)
                    failures.add('staged_start_review_required');
                else
                    reviewed = item.sha256;
            }
        }
    }
    if (landing && !hasLanding)
        failures.add('staged_end_required');
    if (!reviewed || [...failures].some(code => code.startsWith('staged_')))
        return;
    return reviewed;
}
// Each single-shot Flow request chooses its own clip length. Count one candidate
// per shot, preferring the selected take until a new request replaces that shot.
function flowDurations(episode, state, requests) {
    const routing = localSources(episode).optional(path.join(episode, '.work/video-routing/state.json'));
    const selected = new Map(Object.values(routing?.selectedTakes ?? {}).flatMap(pin => pin.shotIds.map(id => [id, pin.requestId])));
    const durations = routing ? selectedFlowDurations(routing) : new Map();
    for (const job of Object.values(state.jobs)) {
        if (job.episode !== episode || !active(job) && job.phase !== 'completed')
            continue;
        const ids = job.attempt?.shotIds;
        if (ids?.length !== 1)
            continue;
        const id = ids[0];
        if (selected.has(id) && selected.get(id) !== job.requestId)
            continue;
        durations.set(id, job.output?.duration ?? job.source.seconds);
    }
    for (const [id, seconds] of requests)
        durations.set(id, seconds);
    return durations;
}
export function indexSpeechCues(text, line) {
    const words = line.match(/[\p{L}\p{N}]+/gu) ?? [];
    const end = words.at(-1);
    const chunks = text.split(line);
    if (!line || chunks.length !== 2 || !end)
        return text;
    return chunks.map(chunk => chunk.replace(/\bthe word ([가-힣]+)(?=[.,;!?\s]|$)/giu, (cue, word) => {
        const i = words.indexOf(word);
        return i >= 0 && words.lastIndexOf(word) === i ? 'spoken word number ' + (i + 1) + ' of the line' : cue;
    }).replace(/\bFinish gently on ([가-힣])(?=[.!?]|$)/gu, (cue, syllable) => end.endsWith(syllable) ? 'Finish gently on the final syllable' : cue)).join(line);
}
const VEO_LITE_SECONDS = new Set([4, 6, 8]);
function readSavedFlowModel(files) {
    const parse = (raw) => {
        const video = raw?.models?.video;
        return video?.engine === 'host' && video.host === 'google-flow' && isFlowEditorModel(video.model) ? video.model : undefined;
    };
    const dataDir = path.dirname(files.channel);
    const candidates = path.basename(dataDir) === 'data'
        ? [path.join(path.dirname(dataDir), '.social-flow', 'models.json')]
        : [path.join(files.channel, '.social-flow', 'models.json')];
    for (const file of candidates) {
        if (fs.existsSync(file)) {
            try {
                return parse(JSON.parse(fs.readFileSync(file, 'utf8')));
            }
            catch {
                return undefined;
            }
        }
    }
    const snap = files.optional(path.join(files.base, '.work/model-settings.json'));
    return parse(snap?.config);
}
function manifest(input, binding, state, replay, skipEligibility = !!replay, previousAssets = !!replay, previousDepth = previousAssets || !!replay, forcedDefaultModel, snapshot, previousFraming = false) {
    const legacy = replay === 'legacy';
    const { episode, sceneNo, part, mode, resolution, seconds } = input;
    const previous = !!replay && replay !== 'preI2v';
    const files = snapshot?.files ?? localSources(episode);
    const loaded = snapshot?.board ?? readBoard(path.join(files.directory, 'scenes.js'), files.read('scenes.js'));
    const win = loaded.win;
    // Recover current jobs with the same input filters used at dispatch, even after review receipts expire.
    // The admission check below already reads the effective shot or scene camera receipt.
    const report = prepareFlow({ action: 'inspect', episode, sceneNo, part }, input.noPreviz === true, legacy, replay === 'timed' || legacy, previous && replay !== 'previousPrompt' && replay !== 'registrationOnly', previous, !!replay, { ...loaded, recovering: skipEligibility, previousAssets, previousDepth, files, binding, previousFraming: skipEligibility && (previousFraming || previousDepth || previousAssets) }, true);
    const images = new Map();
    const failures = new Set();
    const visible = new Set();
    const references = new Map();
    const voices = [];
    for (const u of report.units) {
        for (const code of u.blockers)
            failures.add(code);
        for (const shot of 'shots' in u ? u.shots : [u])
            for (const a of shot.inputs) {
                if (a.role === 'face' && (!previous || replay === 'previousPrompt'))
                    visible.add(a.owner);
                if (a.role === 'voice') {
                    voices.push({ owner: a.owner, slot: a.slot, sha256: a.source?.sha256, path: a.source?.path, localOnly: true });
                    continue;
                }
                if (!a.source || !a.alias || a.problem)
                    continue;
                if (a.role === 'reference') {
                    const role = String(a.detail?.role);
                    if (['background', 'location', 'prop'].includes(role))
                        references.set(a.slot, role === 'location' ? 'background' : role);
                }
                const { sha256, path: source, kind } = a.source;
                const item = images.get(sha256) ?? { name: a.alias + '.' + kind, sha256, path: source, uses: [], id: state.assets[sha256] };
                item.uses.push({ path: source, owner: a.owner, shot: 'shotId' in shot ? shot.shotId : u.shotIds[0], slot: a.slot, role: a.role });
                images.set(sha256, item);
            }
    }
    const all = [...images.values()], first = report.units[0];
    // Registration applies across the whole episode cast, even when a shot shows no character
    // or Frames / story images omit the sheet from the prompt.
    const registrations = all.flatMap(asset => asset.uses
        .map(u => u.role === 'reference' ? { ...u, role: references.get(u.slot) ?? u.role } : u)
        .filter(u => ['face', 'outfit', 'background', 'prop'].includes(u.role))
        .map(({ owner, role, slot }) => ({ owner, role, slot, sha256: asset.sha256, id: asset.id })));
    if (report.units.length > 1 || first.shotIds.length > 1) {
        const ids = new Set(report.units.flatMap(u => u.shotIds));
        if (!skipEligibility && win.SCENES?.some(c => ids.has(c.id) && requiresStagedPicture(win, c, files.directory)))
            failures.add('staged_single_unit_required');
    }
    const episodeAspect = win.FORMAT ? (/16x9/.test(String(win.FORMAT)) ? '16:9' : '9:16') : undefined;
    const aspect = input.aspect ?? (replay ? '16:9' : episodeAspect ?? '16:9');
    if (!replay && episodeAspect && aspect !== episodeAspect)
        failures.add('staged_aspect_mismatch');
    const card = first.shotIds.length === 1 && win.SCENES?.find(s => s.id === first.shotIds[0]);
    const castEntries = episodeCast(files, win, voices.map(v => v.owner));
    const problemOwners = new Set(castEntries.filter(e => e.problem).map(e => e.owner));
    const turnaroundByOwner = new Map();
    for (const entry of castEntries) {
        if (entry.problem) {
            failures.add('character_required:' + entry.owner);
            continue;
        }
        if (entry.face && !registrations.some(r => r.owner === entry.owner && r.role === 'face'))
            registrations.push({ owner: entry.owner, role: 'face', slot: entry.slot, sha256: entry.face, id: state.assets[entry.face] });
        if (entry.turnaround) {
            turnaroundByOwner.set(entry.owner, entry.turnaround);
            if (!registrations.some(r => r.owner === entry.owner && r.slot === entry.owner + '.turnaround'))
                registrations.push({ owner: entry.owner, role: 'outfit', slot: entry.owner + '.turnaround', sha256: entry.turnaround, id: state.assets[entry.turnaround] });
        }
    }
    const required = registrations.map(r => {
        const turnaround = r.role === 'face' ? turnaroundByOwner.get(r.owner) : undefined;
        const character = r.role === 'face' && !problemOwners.has(r.owner) ? Object.values(state.characters ?? {}).find(c => c.owner === r.owner && c.face === r.sha256 &&
            (!turnaround || c.turnaround === turnaround)) : undefined;
        if (!uuid.safeParse(r.id).success)
            failures.add('registration_required:' + r.role + ':' + r.slot);
        if (r.role === 'face' && !uuid.safeParse(character?.id).success)
            failures.add('character_required:' + r.owner);
        return { ...r, characterId: character?.id, ...(character ? { characterName: character.name } : {}) };
    });
    const single = report.units.length === 1 && !('shots' in first) ? first : undefined;
    const spoken = single?.turns ?? [];
    // Bind shot identities before any deduplication or removal of embedded sheets.
    // The episode registration list also includes people absent from this shot.
    const visibleCharacters = [...visible].flatMap(owner => {
        const row = required.find(r => r.role === 'face' && r.owner === owner);
        if (!row?.characterId || !row.characterName) {
            failures.add('character_required:' + owner);
            return [];
        }
        return [{ owner, id: row.characterId, name: row.characterName, face: row.sha256 }];
    });
    if (new Set(visibleCharacters.map(c => c.id)).size !== visibleCharacters.length)
        failures.add('character_id_conflict');
    // Flow Ingredients supports at most three @character chips per prompt.
    // Shots with four or more visible cast members prioritize speakers, then principal cast,
    // and let Image 1 carry any remaining silent visible characters.
    const onScreenSpeakers = [...new Set(spoken.flatMap(t => t.delivery === 'on_screen' && typeof t.speaker === 'string' && visible.has(t.speaker) ? [t.speaker] : []))];
    const otherVisibleSpeakers = [...new Set(voices.filter(v => visible.has(v.owner) && !onScreenSpeakers.includes(v.owner)).map(v => v.owner))];
    const visibleSpeakers = [...onScreenSpeakers, ...otherVisibleSpeakers];
    if (visibleSpeakers.length > 3)
        failures.add('character_limit_exceeded');
    const rawBystanders = card ? card.visual?.bystanders : undefined;
    const bystanderIds = new Set(Array.isArray(rawBystanders)
        ? rawBystanders.filter((id) => typeof id === 'string') : []);
    const prioritizedVisible = visible.size <= 3 ? [...visible] : [
        ...new Set([
            ...visibleSpeakers,
            ...[...visible].filter(owner => !bystanderIds.has(owner)),
            ...visible,
        ]),
    ];
    const attachedOwners = new Set(prioritizedVisible.slice(0, 3));
    const characters = visibleCharacters.filter(c => attachedOwners.has(c.owner))
        .sort((a, b) => prioritizedVisible.indexOf(a.owner) - prioritizedVisible.indexOf(b.owner));
    const openingOnlyOwners = [...visible].filter(owner => !attachedOwners.has(owner));
    const characterRefs = visible.size && mode === 'ingredients'
        ? all.filter(a => a.uses.every(u => u.role === 'face')) : [];
    let items = all.filter(a => !characterRefs.includes(a));
    const embedded = [];
    if (input.openingContains) {
        const included = input.openingContains;
        const eligible = all.filter(a => a.uses.every(u => ['face', 'outfit', 'background', 'prop'].includes(u.role)));
        if (mode !== 'frames' || included.length !== eligible.length || !eligible.every(a => included.includes(a.sha256)))
            failures.add('opening_scope_mismatch');
        else {
            embedded.push(...eligible);
            items = all.filter(a => !included.includes(a.sha256));
        }
    }
    if (!single)
        failures.add('single_unit_required');
    if (report.savedSpeechEngine !== 'none')
        failures.add('native_speech_engine_required');
    const clock = single?.length;
    const editOut = card && card.edit?.out;
    if (!skipEligibility && typeof editOut === 'number' && editOut !== seconds)
        failures.add('pilot_edit_unsupported');
    if (!clock || clock.handleSeconds === null)
        failures.add('duration_unverified');
    else {
        const grid = { fps: 24, min: 72, max: 360, step: 24, offset: 0 };
        if (sizeFlowFixture(clock.requestedSeconds, clock.handleSeconds, grid, [seconds]).seconds) {
            failures.delete('shot_take_handle');
            failures.delete('pilot_moving_transition');
        }
        else
            failures.add('duration_too_short');
    }
    const prompt = single?.prompt;
    const continuity = prompt?.continuityOnly;
    if (continuity && (mode !== 'ingredients' || input.storyImages || input.endFrame))
        failures.add('shot_reference_angle_conflict');
    const clip = items.find(a => a.uses.some(u => u.role === 'motion'));
    const motion = clip && input.motionApproval === clip.sha256 && !input.noPreviz ? clip : undefined;
    if (input.motionApproval && !motion)
        failures.add('proxy_unapproved');
    if (items.some(a => a.uses.some(u => u.role === 'guide') && a.uses.some(u => u.role !== 'guide')))
        failures.add('proxy_role_conflict');
    // Flow history exposed only five stills alongside a clip in a live run.
    // Keep redundant pose stills in the inspection hash and the local review.
    if (input.noPreviz && input.motionApproval)
        failures.add('no_previz_conflict');
    const storyImages = input.storyImages;
    const endFrame = input.endFrame;
    if (storyImages) {
        const sequence = items.filter(a => a.uses.every(u => u.role === 'start' || u.role === 'guide'));
        if (mode !== 'ingredients' || !input.noPreviz || clip || input.openingContains || endFrame ||
            sequence.length !== storyImages.length || sequence.some((a, i) => a.sha256 !== storyImages[i] || a.uses.length !== 1) ||
            items.some(a => !sequence.includes(a) && !a.uses.every(u => ['face', 'outfit', 'background', 'prop'].includes(u.role))))
            failures.add('story_images_mismatch');
        embedded.push(...items.filter(a => !sequence.includes(a)));
        items = sequence;
    }
    let promotedEnd;
    if (endFrame) {
        const candidate = items.find(a => a.sha256 === endFrame && a.uses.length === 1 &&
            (a.uses[0].role === 'guide' || !replay && card && stagedPreview(card) && a.uses[0].role === 'end'));
        if (mode !== 'frames' || (!input.noPreviz && (replay || !card || !stagedPreview(card))) || clip || storyImages || !candidate)
            failures.add('end_frame_mismatch');
        else
            promotedEnd = { ...candidate, uses: candidate.uses.map(u => ({ ...u, role: 'end' })) };
    }
    const localGuides = items.filter(a => (!storyImages && a.uses.every(u => u.role === 'guide') && (!promotedEnd || a.sha256 !== endFrame)) || a === clip && !motion);
    const structured = card && !replay && actionSlice(win.STRUCTURE?.scenes.find(s => s.no === card.scene), card.id);
    // Local blocking is insufficient for structured outcomes. A signed image sequence
    // keeps the opening and every required reference in their actual attachment order.
    if (structured && card && card.moments?.some(m => m.pictureNeed === 'required') && !storyImages)
        failures.add('action_story_images_required');
    const promptWords = single?.prompt?.nodes.map(n => n.kind === 'text' ? n.text : '').join(' ') ?? '';
    const proxyPrompt = createRequire(import.meta.url)('../../skills/_shared/video-selection.js').proxyPrompt;
    if (replay ? clip && !motion && /\bVideo 1\b|\bproxies\b/i.test(promptWords)
        : proxyPrompt(promptWords) || !motion && /\bVideo\s*1\b/i.test(promptWords))
        failures.add('proxy_prompt');
    items = items.filter(a => !localGuides.includes(a)).map(a => promotedEnd && a.sha256 === endFrame ? promotedEnd : a);
    if (mode === 'ingredients' || (embedded.length || localGuides.length || promotedEnd && !replay) && items.every(a => a.uses.every(u => ['start', 'end'].includes(u.role))))
        failures.delete('exact_start_extra_inputs');
    if (motion && items.length > 6)
        failures.add('motion_history_limit');
    if (motion?.id && state.motionSeconds?.[motion.sha256] !== seconds)
        failures.add('motion_duration_unverified');
    if (motion && mode !== 'ingredients')
        failures.add('motion_ingredients_required');
    if (motion && items.at(-1) !== motion)
        failures.add('motion_order');
    const evidenceGuard = {};
    // An already submitted job has a signed opening. Recovery rebuilds its exact
    // payload without reauthorizing it against a possibly changed local render.
    const reviewedStart = replay ? undefined : skipEligibility ? input.reviewedStart :
        card ? checkStagedImages(card, win, files, items, input, aspect, failures, evidenceGuard) : undefined;
    if (!skipEligibility && input.reviewedStart && !reviewedStart)
        failures.add('staged_review_mismatch');
    if (!skipEligibility && card && stagedPreview(card) && !reviewedStart)
        failures.add('staged_start_review_required');
    // Omni's /animate invalidates entity mentions even when Start contains the whole cast.
    if (visible.size && mode === 'frames')
        failures.add('character_ingredients_required');
    const labels = items.map((a, i) => {
        if (a === motion)
            return replay
                ? 'Video 1 supplies only timing, camera path and body movement. Replace the proxies with the live-action subjects in the images.'
                : 'Video 1 supplies only timing, camera path and body movement. Keep the subjects from the finished pictures.';
        if (storyImages)
            return 'Image ' + (i + 1) + ' (' + (a.uses.some(u => u.role === 'start') ? 'opening' : 'continuity anchor') + ')';
        if (i === 0 && continuity)
            return 'Image 1 (continuity only)';
        return 'Image ' + (i + 1) + ' (' + a.uses.map(u => u.role + ' ' + u.slot).join(', ') + ')';
    });
    if (spoken.length)
        failures.add('pinned_voice_unsupported');
    if (!items.length || !items[0].uses.some(u => u.role === 'start'))
        failures.add('start_missing');
    if (mode === 'frames') {
        const end = items[1]?.uses.some(u => u.role === 'end');
        if (end && items.length === 2)
            failures.delete('pilot_end_unsupported');
        if (items.length !== (end ? 2 : 1))
            failures.add('frames_start_end_only');
    }
    if (items.some(a => a.uses.some(u => !/^[a-zA-Z0-9_.-]{1,160}$/.test(u.slot))))
        failures.add('unsafe_slot');
    // Old signed jobs keep their direction-only manifest for observation and download.
    // New drafts require an episode pin even if the caller supplies a description.
    const voiceLinks = voices.flatMap(v => {
        try {
            const pin = episodePin(files, v.owner, binding);
            const character = required.find(r => r.role === 'face' && r.owner === v.owner);
            if (pin && pin.audioSha256 === v.sha256 && pin.characterId === (character?.characterId ?? null) &&
                (!character || character.characterId)) {
                return [{ owner: v.owner, id: pin.flowAudioId, name: pin.voiceName, sha256: pin.audioSha256,
                        characterId: pin.characterId, standalone: !attachedOwners.has(v.owner) }];
            }
        }
        catch { /* The input resolver reports the invalid reference too. */ }
        if (!skipEligibility)
            failures.add('voice_sync_required:' + v.owner);
        return [];
    });
    if (spoken.length && !skipEligibility) {
        if (mode !== 'ingredients')
            failures.add('voice_ingredients_required');
        if (!voices.length || voiceLinks.length !== voices.length)
            failures.add('voice_sync_required');
        if (new Set(voiceLinks.map(v => v.id)).size !== voiceLinks.length ||
            new Set(voiceLinks.map(v => v.name)).size !== voiceLinks.length)
            failures.add('voice_conflict');
    }
    const directions = input.voiceDirections ?? (spoken.length && voiceLinks.length === voices.length && voices.length
        ? voiceLinks.map(v => ({ speaker: v.owner, sampleSha256: v.sha256, direction: 'Use the registered voice for ' + v.owner + '.' })) : undefined);
    // A visible character chip includes portraits and its own audio. When the
    // reviewed stills already show that person, keep the registered link for
    // verification and spend just one audio slot in the composer.
    const actor = characters[0], voice = voiceLinks[0];
    const directVoice = input.voiceWithImages && mode === 'ingredients' && !clip && !continuity &&
        items.length > 0 && items.length <= 3 && items.every(a => a.uses.some(u => u.role === 'start' || u.role === 'guide')) &&
        (items.length === 1 || !!storyImages) && visible.size === 1 && characters.length === 1 && voiceLinks.length === 1 &&
        voice.characterId === actor.id && voice.owner === actor.owner && !voice.standalone &&
        spoken.length > 0 && spoken.every(t => t.speaker === actor.owner && t.kind === 'on_screen');
    if (input.voiceWithImages && !directVoice)
        failures.add('single_visible_speaker_required');
    const voiceName = (node) => voices.find(v => v.slot === node.slot &&
        v.sha256 === node.sha256 && directions?.some(d => d.speaker === v.owner))?.owner;
    const renderText = (node) => node.kind === 'line' && directions
        ? '[Line ' + (spoken.findIndex(t => t.id === node.turnId) + 1) + '] ' + node.text : node.text;
    let text = prompt?.nodes.map(node => {
        if (node.kind !== 'mention')
            return renderText(node);
        const speaker = voiceName(node);
        if (speaker)
            return speaker;
        if (localGuides.some(a => a.sha256 === node.sha256))
            return '';
        if (promotedEnd && node.sha256 === promotedEnd.sha256)
            return 'End';
        if (reviewedStart && mode === 'frames') {
            const ref = embedded.find(a => a.sha256 === node.sha256)?.uses.find(u => u.slot === node.slot);
            if (ref)
                return ref.owner;
        }
        if (mode === 'frames' && node.label !== 'Start' && node.label !== 'End')
            failures.add('unmapped_reference');
        return node.label;
    }).join('').replace(/\[Storyboard camera\]\s*/g, '').replace(/\s*\[\/Storyboard camera\]/g, '').replace(/ {2,}/g, ' ') ?? '';
    const hasEnd = mode === 'frames' && items.length === 2 && items[1]?.uses.some(u => u.role === 'end');
    if (embedded.length)
        text = (hasEnd
            ? 'Animate directly from Start into End in one continuous real-time take. Only the existing subjects appear; keep their clothing, weapons, and environment unchanged.\n'
            : !previous || single?.authoredAction ? 'Begin on the supplied Start frame and follow the authored rhythm. Keep the existing subjects, clothing, props and environment unchanged.\n'
                : 'Begin on the supplied Start frame and immediately break into dynamic real-time motion. Only the existing subjects appear; keep their clothing, weapons, and environment unchanged.\n') + text;
    else if (hasEnd)
        text = 'Animate directly from Start into End in one continuous real-time take.\n' + text;
    if (mode === 'ingredients' && prompt) {
        const body = prompt.nodes.map(node => {
            if (node.kind !== 'mention')
                return renderText(node);
            const speaker = voiceName(node);
            if (speaker)
                return speaker;
            if (localGuides.some(a => a.sha256 === node.sha256))
                return motion ? 'Video 1' : '';
            const person = visibleCharacters.find(c => c.owner + '.face' === node.slot && c.face === node.sha256);
            if (person)
                return person.owner;
            const ref = items.findIndex(a => a.sha256 === node.sha256);
            if (ref < 0)
                failures.add('unmapped_reference');
            return items[ref] === motion ? 'Video 1' : 'Image ' + (ref + 1);
        }).join('').replace(/\[Storyboard camera\]\s*/g, '').replace(/\s*\[\/Storyboard camera\]/g, '').replace('Open on Start ', continuity ? 'Opening action: ' : 'Open on Image 1 ').replace(/ {2,}/g, ' ');
        const rhythm = legacy ? 'Drive fast, committed, overlapping momentum continuously through every beat.' :
            'Respect the authored rhythm and carry each visible change into the next beat.';
        text = [storyImages ? 'Use Images 1 through ' + storyImages.length + ' as visual continuity anchors in one continuous real-time action take. ' + rhythm : continuity ? 'Use Image 1 for identity, wardrobe and setting only. Establish the specified new camera position independently of the reference framing.' : 'Use Image 1 as the composition guide. Preserve the following references in attachment order.',
            ...labels, ...(openingOnlyOwners.length ? ['Preserve additional visible cast from Image 1: ' + openingOnlyOwners.join(', ') + '.'] : []), body].join('\n');
    }
    if (directions) {
        const people = new Set(spoken.map(turn => turn.speaker));
        const valid = single && spoken.every(t => Boolean(t.delivery)) && people.size && people.size === directions.length && voices.length === people.size &&
            [...people].every(speaker => {
                const refs = voices.filter(v => v.owner === speaker);
                return refs.length === 1 && refs[0].path && directions.some(d => d.speaker === speaker && d.sampleSha256 === refs[0].sha256);
            });
        if (!valid)
            failures.add('voice_direction_mismatch');
        else {
            failures.delete('pinned_voice_unsupported');
            // Native speaker templates already carry a cue above the attribution.
            // Move only that turn's own standalone cue into its numbered row.
            if (!skipEligibility)
                text = text.split('\n').filter((row, i, rows) => {
                    const line = rows[i + 1]?.match(/\[Line (\d+)\] /);
                    return !line || row.trim() !== spoken[Number(line[1]) - 1]?.deliveryCue?.replace(/ {2,}/g, ' ');
                }).join('\n');
            const lines = spoken.map((t, index) => {
                const acting = previous ? t.acting?.direction :
                    skipEligibility && t.deliveryCue && text.includes(t.deliveryCue + '\n') ? undefined : t.deliveryCue;
                if (!skipEligibility && !acting)
                    failures.add(actingRequired);
                return [String(index + 1), t.speaker, t.kind, acting].filter(Boolean).join(' / ');
            });
            text = ['Generate the entire soundtrack natively. Perform only numbered [Line N] dialogue once, in order, in its written language. Leave all other quoted text silent.',
                'Match spoken mouth shapes only to the visible speaker of each on-screen line. Never lip-sync thoughts, narration or off-screen lines. Allow natural breathing and wordless facial reactions without mouthing dialogue.',
                ...directions.map(d => d.speaker + ' voice: ' + d.direction), 'Delivery in order', ...lines, text].join('\n');
        }
    }
    if (input.indexSpeechCues) {
        check(spoken.length === 1 && !structured, 'single_speech_cue_required');
        text = indexSpeechCues(text, spoken[0].words);
    }
    if (input.plainSpokenLine) {
        check(spoken.length === 1 && !structured, 'single_speech_cue_required');
        const line = spoken[0].words;
        const curved = '[Line 1] “' + line + '”';
        const quoted = text.includes(curved) ? curved : '[Line 1] "' + line + '"';
        check(text.split(quoted).length === 2, 'single_speech_quote_required');
        text = text.replace(quoted, () => '[Line 1] ' + line);
    }
    if (directVoice) {
        Object.assign(voice, { standalone: true, linkedActor: actor });
        characters.splice(0, 1);
    }
    const audio = voiceLinks.filter(v => v.standalone);
    if (audio.length)
        text = audio.map(v => v.name + ' (voice of ' + v.owner + ')').join(' ') + ' ' + text;
    const cast = { ...(characters.length ? { characters } : {}), ...(voiceLinks.length ? { voiceLinks } : {}) };
    if (characters.length)
        text = characters.map(c => c.name + ' (' + c.owner + ')').join(' ') + ' ' + text;
    if (structured && card) {
        try {
            checkOrderedStates(card, text);
        }
        catch {
            failures.add('action_projection_drift');
        }
    }
    const savedFlowModel = forcedDefaultModel ?? (replay ? FLOW_EDITOR_MODEL : readSavedFlowModel(files));
    const veoLiteEligible = !spoken.length && !voiceLinks.length && !directions && !motion && resolution === '720p' && VEO_LITE_SECONDS.has(seconds);
    const model = input.model
        ?? (savedFlowModel && isFlowVeoLiteModel(savedFlowModel)
            ? (veoLiteEligible ? savedFlowModel : FLOW_EDITOR_MODEL)
            : (savedFlowModel ?? FLOW_EDITOR_MODEL));
    if (isFlowVeoLiteModel(model) && !skipEligibility) {
        if (!VEO_LITE_SECONDS.has(seconds))
            failures.add('veo_lite_duration_unsupported');
        if (resolution !== '720p')
            failures.add('veo_lite_resolution_unsupported');
        const explicitVoice = directVoice && input.model === FLOW_VEO_LITE_LP_MODEL && seconds === 8;
        if ((spoken.length || voiceLinks.length || directions) && !explicitVoice)
            failures.add('veo_lite_voice_unsupported');
        if (motion)
            failures.add('veo_lite_motion_unsupported');
    }
    const refs = items.map((a, i) => ({ index: i + 1, roles: a.uses.map(u => u.slot), id: a.id }));
    const settings = { mode, aspect, resolution, seconds, model, ...(reviewedStart ? { reviewedStart } : {}) };
    const revision = routingHash({ root: episode, binding, settings, ...cast, ...(input.noPreviz ? { noPreviz: true } : {}), ...(endFrame ? { endFrame } : {}), source: report.inspectionSha256, text, ...(directions ? { directions } : {}), ...(embedded.length ? { openingContains: input.openingContains } : {}) });
    // Evaluate current camera-review eligibility outside the hashed manifest payload so
    // historical paid-job recovery stays exact while every new shot sync/draft/generate/batch enforces ready reviews.
    const cameraReviews = [];
    const proportionIssues = [];
    const commerceIssues = [];
    let commerceState;
    if (!skipEligibility) {
        evidenceGuard[path.join(files.directory, 'scenes.js')] = loaded.sha256;
        if (voiceLinks.length) {
            const pins = path.join(files.directory, 'flow-voices.json');
            evidenceGuard[pins] = sha(fs.readFileSync(pins));
            for (const v of voices)
                if (v.path && v.sha256)
                    evidenceGuard[files.locate(v.path, files.channel)] = v.sha256;
        }
        try {
            Object.assign(evidenceGuard, requireCycleHandoff(episode, win, () => flowDurations(episode, state, new Map(first.shotIds.map(id => [id, seconds]))), first.shotIds));
        }
        catch (error) {
            failures.add('cycle_review: ' + error.message);
        }
        const assets = assetCoverage(win, files.directory, report.units.flatMap(unit => unit.shotIds), snapshot?.decoded);
        for (const row of assets.reports)
            for (const issue of row.issues)
                failures.add('asset_coverage_required: ' + row.id + ' ' + issue);
        Object.assign(evidenceGuard, assets.evidence);
        const costumeWearers = new Map();
        const rawProps = win.SB_DOC?.props;
        const propEntries = Array.isArray(rawProps) ? rawProps : Object.entries((rawProps ?? {})).map(([id, p]) => ({ ...p, id }));
        for (const p of propEntries) {
            const row = p;
            if (row?.id && row.kind === 'costume' && typeof row.wearerId === 'string')
                costumeWearers.set(row.id, row.wearerId);
        }
        const flowResolvedInputs = all.flatMap(asset => asset.uses
            .filter(u => {
            if (['voice', 'motion', 'background'].includes(u.role))
                return false;
            if (u.role === 'reference' && references.get(u.slot) === 'background')
                return false;
            if (u.role === 'prop' && !costumeWearers.has(u.owner))
                return false;
            return true;
        })
            .map(u => {
            const guideMatch = /-guide-([0-9]+)\.image$/.exec(u.slot);
            const wearer = u.role === 'prop' ? costumeWearers.get(u.owner) : undefined;
            return {
                path: path.resolve(files.channel, asset.path),
                role: u.role === 'prop' && wearer ? `costume:${u.owner}` : u.role,
                ...(u.shot ? { shotId: u.shot } : {}),
                ...(guideMatch ? { guideFrame: Number(guideMatch[1]) } : {}),
                ...(wearer ? { characterIds: [wearer], bodied: true } : u.role === 'reference' && u.owner && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(u.owner) ? { characterIds: [u.owner] } : {}),
            };
        }));
        const proportionGate = evaluateBoardProportionGate(files.base, win, report.units.flatMap(unit => unit.shotIds), flowResolvedInputs);
        Object.assign(evidenceGuard, proportionGate.evidenceFiles);
        if (proportionGate.status === 'blocked') {
            for (const issue of proportionGate.issues) {
                proportionIssues.push(issue);
                failures.add(issue.code + ': ' + (issue.shotId ?? issue.role));
            }
        }
        commerceState = commerceGate(files.base, win, report.units.flatMap(unit => unit.shotIds), items.map(i => i.sha256));
        if (commerceState.status === 'blocked') {
            for (const issue of commerceState.issues) {
                commerceIssues.push(issue);
                failures.add(issue.code + (issue.shotId ? ': ' + issue.shotId : ''));
            }
        }
        const scopes = new Map();
        const include = (no, id) => {
            if (!scopes.has(no))
                scopes.set(no, new Set());
            scopes.get(no).add(id);
        };
        for (const u of report.units) {
            if (!u.shotIds.length)
                include(u.sceneNo);
            for (const id of u.shotIds)
                include(u.sceneNo, id);
        }
        for (const asset of all) {
            for (const use of asset.uses) {
                const ownerCard = win.SCENES?.find(c => c.id === use.shot);
                if (ownerCard?.scene !== undefined)
                    include(ownerCard.scene, use.shot);
            }
        }
        for (const [no, ids] of scopes)
            for (const scope of ids) {
                const readiness = snapshot?.camera(no, scope) ?? evaluateSceneCameraReadiness(files.base, win, no, files.channel, scope);
                const { evidenceFiles, ...summary } = readiness;
                cameraReviews.push(summary);
                Object.assign(evidenceGuard, evidenceFiles);
                if (readiness.status !== 'ready')
                    failures.add('camera_review_required');
            }
    }
    const plan = { registrations: required, characters, characterRefs, visibleOwners: [...visible], ...(openingOnlyOwners.length ? { openingOnlyOwners } : {}), ...(storyImages ? { storyImages } : {}), ...(endFrame ? { endFrame } : {}), manifest: revision, boardSha256: report.boardSha256, items, embedded, localGuides, refs, voiceLinks,
        voices: voices.map(v => ({ ...v, localOnly: !voiceLinks.some(link => link.owner === v.owner) })), settings, prompt: text,
        ...(failures.has('character_ingredients_required') ? { modeAdvice: 'Flow /animate disables character references. With approval switch to /video. Run diff with mode: ingredients and omit openingContains and endFrame. Set compositionGuide: true only on draft or a batch entry. The first frame is not pinned.' } : {}),
        sourceShotIds: first.sourceIds, sourceBeatKeys: first.beatKeys,
        ...(single?.actionDraftIssue ? { actionDraftIssue: single.actionDraftIssue } : {}),
        ...(cameraReviews.length ? { cameraReviews } : {}),
        ...(proportionIssues.length ? { proportionIssues } : {}),
        ...(commerceIssues.length ? { commerceIssues } : {}),
        ...(Object.keys(evidenceGuard).length ? { evidenceGuard } : {}),
        shotIds: first.shotIds, sceneNo: first.sceneNo, part: first.part, blockers: [...failures], turns: spoken,
        directions, destination: { project: binding.project, name: binding.name }, consent: voiceLinks.length ?
            'Use verified Flow voices and the native video soundtrack. Review speaker identity and delivery.' : directions ?
            'Send the approved images, voice descriptions and exact script. Samples stay local. Native speech may differ from the pinned voice.' : 'Only selected images and the displayed prompt. Voice samples stay local.' };
    const advice = input.action === 'diff' && !replay && !skipEligibility ?
        actionDirection('google_flow_' + mode, settings.model, win.STRUCTURE?.scenes.find(s => s.no === first.sceneNo), (win.SCENES ?? []).filter(c => c.id && first.shotIds.includes(c.id))) : undefined;
    const commerceAdvice = [];
    if (input.action === 'diff' && !replay && !skipEligibility && commerceState?.reads.length) {
        if (mode === 'ingredients') {
            for (const r of commerceState.reads) {
                commerceAdvice.push({ code: 'commerce_read_recomposed', propId: r.propId, shotId: r.shotId, what: 'Flow recomposes the opening. Review the take before joining it.' });
            }
        }
        const embeddedProps = new Set(embedded.flatMap(a => a.uses.filter(u => u.role === 'prop').map(u => u.owner)));
        for (const propId of new Set(commerceState.reads.map(r => r.propId))) {
            if (embeddedProps.has(propId)) {
                commerceAdvice.push({ code: 'commerce_sheet_not_sent', propId, what: 'storyImages sends no product picture. Every submitted still has to show the product correctly.' });
            }
        }
    }
    const promptGuidance = advice || commerceAdvice.length
        ? { ...(advice ? { actionDirection: advice } : {}), ...(commerceAdvice.length ? { commerce: commerceAdvice } : {}) }
        : undefined;
    return { ...plan, ...(promptGuidance && { promptGuidance }), localMotion: clip && !motion ? clip.sha256 : undefined };
}
// Flow history identifies a result by its prompt and ordered references, not by episode or editor.
const resultKey = (plan) => routingHash({ prompt: plan.prompt, items: plan.items.map(i => i.id), characters: plan.characters.map(c => c.id), ...(plan.voiceLinks.length ? { voices: plan.voiceLinks } : {}) });
// A submitted request can predate registration checks or per-action timing removal.
// Only observation and download may reconstruct its exact signed revision.
function recoverPlan(source, binding, state, expected) {
    const current = manifest(source, binding, state, undefined, true);
    if (current.manifest === expected)
        return current;
    // Only recovery may compare the previous framing checks and their signed blockers.
    const oldFraming = manifest(source, binding, state, undefined, true, false, false, undefined, undefined, true);
    if (oldFraming.manifest === expected)
        return oldFraming;
    if (!source.model) {
        const omni = manifest(source, binding, state, undefined, true, false, false, FLOW_EDITOR_MODEL);
        if (omni.manifest === expected)
            return omni;
        const oldOmni = manifest(source, binding, state, undefined, true, false, false, FLOW_EDITOR_MODEL, undefined, true);
        if (oldOmni.manifest === expected)
            return oldOmni;
    }
    const previousDepth = manifest(source, binding, state, undefined, true, false, true);
    if (previousDepth.manifest === expected)
        return previousDepth;
    // Retain reviewed Start, aspect and footage filters for jobs predating asset binding.
    const previousAssets = manifest(source, binding, state, undefined, true, true);
    if (previousAssets.manifest === expected)
        return previousAssets;
    const preI2v = manifest(source, binding, state, 'preI2v', true);
    if (preI2v.manifest === expected)
        return preI2v;
    const oldPrompt = manifest(source, binding, state, 'previousPrompt', true);
    if (oldPrompt.manifest === expected)
        return oldPrompt;
    const registrationOnly = manifest(source, binding, state, 'registrationOnly', true);
    if (registrationOnly.manifest === expected)
        return registrationOnly;
    const previous = manifest(source, binding, state, 'previousCast', true);
    if (previous.manifest === expected)
        return previous;
    if (previous.blockers.includes('action_cue_timed')) {
        const timed = manifest(source, binding, state, 'timed', true);
        if (timed.manifest === expected)
            return timed;
    }
    return manifest(source, binding, state, 'legacy', true);
}
/** Every local file a request was made from, as the plan names it. */
const planFiles = (plan) => [...[...plan.items, ...plan.characterRefs, ...plan.embedded, ...plan.localGuides].flatMap(i => i.uses.map(use => ({ path: use.path, sha256: i.sha256 }))),
    ...plan.voices.flatMap(v => v.path && v.sha256 ? [{ path: v.path, sha256: v.sha256 }] : [])];
/** What was submitted. Requests drafted before plans were kept still rebuild theirs from the board. */
function submittedPlan(job, binding, state) {
    if (!job.signedPlan)
        return recoverPlan(job.source, binding, state, job.manifest);
    check(routingHash(job.signedPlan) === job.planSha256, 'plan_invalid');
    return job.signedPlan.plan;
}
function checkEvidenceGuard(guard) {
    if (!guard)
        return;
    for (const [file, expected] of Object.entries(guard)) {
        if (expected === null)
            check(!fs.existsSync(file), 'review_changed');
        else {
            check(fs.existsSync(file) && sha(fs.readFileSync(file)) === expected, 'review_changed');
        }
    }
}
function planBlockers(plan, recover) {
    return recover ? plan.blockers.filter(b => b !== 'character_ingredients_required' && !b.startsWith('registration_required:') && !b.startsWith('character_required:') && !b.startsWith('proportion_') && !b.startsWith('commerce_')) : plan.blockers;
}
function verifyPlan(plan, source, recover = false) {
    check(plan.manifest === source.manifest, 'manifest_changed');
    const blockers = planBlockers(plan, recover);
    check(!blockers.length && plan.prompt.trim(), 'blocked: ' + blockers.join(', '));
    check(source.mode === 'frames' || source.compositionGuide === true, 'composition_permission_required');
    check(plan.items.every(i => i.id && uuid.safeParse(i.id).success), 'sync_required');
}
const active = (job) => ['dispatching', 'processing', 'unknown', 'candidate'].includes(job.phase);
const publicJob = (job) => ({ requestId: job.requestId, phase: job.phase, planId: job.planId,
    credits: job.proof.credits, expiresAt: job.proof.expiresAt, resultId: job.resultId, output: job.output,
    reason: job.reason, resendAllowed: false });
/** The claims in one reading of the ledger. Read again inside the ledger lock before writing. */
function claims(state, episode, spaceId) {
    const jobs = Object.values(state.jobs), pending = jobs.filter(active);
    return { jobs, pending,
        // A remote render occupies its editor and the shots in its signed scope.
        occupied: pending.some(j => j.source.spaceId === spaceId) || Object.values(state.images ?? {}).some(j => j.spaceId === spaceId && j.phase !== 'completed'),
        overlaps: (plan) => pending.some(j => {
            // Older active jobs have no history key. Wait until their result is settled.
            if (!j.resultKey || j.resultKey === resultKey(plan))
                return true;
            if (j.episode !== episode)
                return false;
            const a = j.attempt;
            if (!a?.shotIds?.length)
                return !j.source.sceneNo || j.source.sceneNo === plan.sceneNo;
            if (a.sceneNo === plan.sceneNo && a.sourceBeatKeys?.some(key => plan.sourceBeatKeys.includes(key)))
                return true;
            const ids = new Set([...a.shotIds, ...a.sourceShotIds]);
            return [...plan.shotIds, ...plan.sourceShotIds].some(id => ids.has(id));
        }),
        spent: jobs.filter(j => j.phase !== 'draft' && j.phase !== 'not_sent').reduce((sum, j) => sum + j.proof.credits, 0) };
}
// Read one history per scan and again inside the dispatch lock. An interrupted
// import can already have a routing receipt while its Flow claim is still active.
function attemptHistory(files, jobs, routing) {
    const folder = path.join(files.base, '.work/video-routing');
    const state = routing ?? files.optional(path.join(folder, 'state.json'));
    const prior = Object.values(state?.jobs ?? {}).map(row => {
        check(hex.safeParse(row.planId).success, 'prior_plan_invalid');
        const record = files.optional(path.join(folder, 'plans', row.planId + '.json'));
        check(record && record.id === row.planId, 'prior_plan_invalid');
        return record;
    });
    const unimported = jobs.filter(j => j.episode === files.base && (active(j) || j.phase === 'closed' || j.phase === 'completed') &&
        state?.jobs[j.requestId]?.tool !== 'google_flow_video');
    const copies = Object.values(state?.copyAttempts ?? {});
    const { SCENE_VIDEO_ATTEMPT_LIMIT } = createRequire(import.meta.url)('../../skills/storyboard/references/production-mode.js');
    return (plan, limit = SCENE_VIDEO_ATTEMPT_LIMIT) => {
        const reserved = unimported.map(j => j.attempt ?? { sceneNo: j.source.sceneNo, part: j.source.part ?? plan.part });
        return previousAttempts(plan, [...prior, ...reserved, ...copies]) >= limit;
    };
}
// Three locks, none held for a render. `session` covers one ledger write and keeps the path older
// builds use, `space-N` one editor, `assets` one change to the project's shared pictures, characters or voices.
// The locked path differs per name because proper-lockfile keys its holders by it.
async function holding(root, name, work, wait = true) {
    const release = await lock(path.join(root, name), { realpath: false, lockfilePath: path.join(root, name + '.guard'), stale: 240000, update: 10000,
        retries: wait ? { retries: 600, factor: 1.3, minTimeout: 20, maxTimeout: 1000, randomize: true } : 0 }).catch(error => {
        throw error.code === 'ELOCKED' ? new Error('flow_busy: ' + name) : error;
    });
    try {
        return await work();
    }
    finally {
        await release();
    }
}
const jobScope = (job) => ({ requestId: job.requestId, sceneNo: job.source.sceneNo, part: job.source.part });
const pendingJob = (job) => ({ ...jobScope(job), spaceId: job.source.spaceId, phase: job.phase,
    credits: job.proof.credits, reason: job.reason, resendAllowed: false,
    ...(job.phase === 'candidate' ? { action: 'download', resultId: job.resultId } :
        job.phase === 'draft' ? { action: 'status', expiresAt: job.proof.expiresAt } : { action: 'observe' }) });
const completedJob = (job) => ({ ...jobScope(job), selectionPlanId: job.output?.selectionPlanId });
// Read receipts independently of the current board. A broken edit must not hide a paid request.
function checkpoint(files) {
    const root = path.join(files.channel, '.work/google-flow');
    const state = (files.optional(path.join(root, 'session.json')) ?? { version: 1, assets: {}, jobs: {} });
    check(state.version === 1 && state.jobs && state.assets, 'state_invalid');
    const jobs = Object.values(state.jobs).filter(job => job.episode === files.base);
    const pendingImages = Object.entries(state.images ?? {}).flatMap(([planId, j]) => j.episode === files.base && j.phase !== 'completed'
        ? [{ planId, requestId: j.requestId, spaceId: j.spaceId, phase: j.phase, resultId: j.id, resendAllowed: false }] : []);
    let pins = [];
    let selectionIssue;
    try {
        const routing = files.optional(path.join(files.base, '.work/video-routing/state.json'));
        if (routing && (routing.version !== 1 || !routing.jobs || typeof routing.jobs !== 'object' || Array.isArray(routing.jobs)))
            throw Error('flow_state_unsupported');
        const selected = routing?.selectedTakes;
        if (selected !== undefined && (!selected || typeof selected !== 'object' || Array.isArray(selected)))
            throw Error('flow_selection_invalid');
        pins = Object.values(selected ?? {});
        for (const pin of pins) {
            if (!pin || !Array.isArray(pin.shotIds) || !pin.shotIds.length || pin.shotIds.some(id => typeof id !== 'string' || !id.trim()) ||
                typeof pin.requestId !== 'string' || !pin.requestId || !hex.safeParse(pin.planId).success || !hex.safeParse(pin.sha256).success)
                throw Error('flow_selection_invalid');
            const job = state.jobs[pin.requestId];
            if (job?.episode === files.base && job.attempt?.shotIds?.length && !isDeepStrictEqual(job.attempt.shotIds, pin.shotIds))
                throw Error('flow_selection_invalid');
        }
    }
    catch {
        // Paid requests remain recoverable from the independent Flow journal.
        pins = [];
        selectionIssue = 'flow_selection_unavailable';
    }
    const pending = jobs.filter(job => active(job) || job.phase === 'draft' && job.proof.expiresAt > Date.now()).map(pendingJob);
    const completed = jobs.filter(job => job.phase === 'completed' && job.output &&
        !pins.some(pin => pin.requestId === job.requestId && pin.planId === job.output.selectionPlanId && pin.sha256 === job.output.sha256)).map(completedJob);
    let planned = [];
    let scopeIssue;
    try {
        const { win } = readBoard(path.join(files.directory, 'scenes.js'), files.read('scenes.js'));
        const load = createRequire(import.meta.url);
        const { isGeneratedShot } = load('../../skills/storyboard/references/shot-video.js');
        const { suppliedFootage } = load('../../skills/storyboard/references/render-routing.js');
        const mode = win.PRODUCTION?.mode;
        if (mode !== 'no_video' && mode !== 'stills_only')
            planned = (win.STRUCTURE?.scenes ?? []).flatMap(scene => {
                const shotIds = (win.SCENES ?? []).filter(card => card.scene === scene.no && card.id && isGeneratedShot(scene, card)
                    && !suppliedFootage(card) && !card.visual?.reuse).map(card => card.id);
                return shotIds.length ? [{ sceneNo: scene.no, shotIds }] : [];
            });
    }
    catch {
        scopeIssue = 'flow_board_unavailable';
    }
    const selected = new Set(pins.flatMap(pin => pin.shotIds));
    const shots = planned.flatMap(scene => scene.shotIds);
    return { action: 'checkpoint', runtime: productionMetrics(files.base), stopped: fs.existsSync(path.join(root, 'STOP')), planned, scopeIssue, selectionIssue, selectionVerified: false, pending, completed, pendingImages,
        counts: { planned: shots.length, selected: selectionIssue ? null : shots.filter(id => selected.has(id)).length, pending: pending.length, completed: completed.length } };
}
// A scan shares input reads. Sync, draft and generate reload evidence under their own locks.
function inspection(files, state) {
    const board = readBoard(path.join(files.directory, 'scenes.js'), files.read('scenes.js'));
    const { overlaps, spent } = claims(state, files.base);
    const snapshot = { files, board, decoded: new Map(),
        camera: cameraReadinessSnapshot(files.base, board.win, files.channel, board.sha256) };
    const inspect = (entry) => manifest({ ...entry, action: 'diff', episode: files.base }, state.binding, state, undefined, false, false, false, undefined, snapshot);
    const recheck = () => check(sha(files.read('scenes.js')) === board.sha256, 'board_changed');
    let history;
    const exhausted = (plan, limit) => (history ??= attemptHistory(files, Object.values(state.jobs)))(plan, limit);
    return { board, inspect, overlaps, spent, recheck, exhausted };
}
function editorCall(drive, spaceId, binding, root) {
    const stop = path.join(root, 'STOP');
    return async (action, body = {}, manifest) => {
        const job = { ...body, action, binding, stop };
        if (!['sync', 'draft', 'generate', 'image'].includes(action))
            return drive(spaceId, binding.profileId, job);
        check(hex.safeParse(manifest).success, 'manifest_required');
        // Bind the ordered inputs and guard. Image submissions keep this
        // permission revocable through preparation, up to the actual click.
        const prepared = { ...job, manifest, handoff: randomUUID(), handoffExpires: Date.now() + 180000 };
        const receipt = path.join(root, 'dispatch-' + prepared.handoff + '.sha256');
        try {
            fs.writeFileSync(receipt, sha(JSON.stringify(prepared)), { flag: 'wx', mode: 0o600 });
        }
        catch (error) {
            if (action === 'image')
                return { state: 'not_sent', reason: 'flow_image_receipt_failed' };
            throw error;
        }
        try {
            return await drive(spaceId, binding.profileId, prepared);
        }
        catch (error) {
            if (action !== 'image')
                throw error;
            // A lost reply after consumption may still represent a live request.
            // Only revoking an unused receipt proves there was no click.
            try {
                fs.unlinkSync(receipt);
            }
            catch {
                throw error;
            }
            const message = error.message;
            return { state: 'not_sent', reason: /^flow_[a-z_]+$/.test(message) ? message : 'flow_image_preflight_failed' };
        }
        finally {
            fs.rmSync(receipt, { force: true });
        }
    };
}
// The caller holds the project's assets lock for the upload and ID registration.
async function syncAsset(root, call, manifest, item, local, known, paired, motion = false, seconds, evidenceGuard) {
    const bytes = fs.readFileSync(local);
    check(sha(bytes) === item.sha256, 'image_changed');
    const target = path.join(directory(root, 'staging'), item.name);
    if (!fs.existsSync(target))
        fs.writeFileSync(target, bytes, { flag: 'wx', mode: 0o600 });
    check(fs.lstatSync(target).isFile() && sha(fs.readFileSync(target)) === item.sha256, 'staging_changed');
    try {
        const media = await inspectMedia(target, motion ? 'Flow motion' : 'Flow image', true);
        const [picture] = media.streams;
        if (motion) {
            const video = completeVideo(media, 'Flow motion');
            check(media.streams.length === 1 && video.codec_name === 'h264' && seconds !== undefined &&
                Math.abs(Number(video.duration) - seconds) < 0.05 && Math.abs(Number(media.format.duration) - seconds) < 0.05, 'motion_invalid');
        }
        else
            check(media.streams.length === 1 && picture?.codec_type === 'video' && picture.width && picture.height &&
                ['mjpeg', 'png', 'webp'].includes(picture.codec_name) && Number(picture.nb_read_frames) === 1, 'image_invalid');
        const { items } = z.object({ items: z.array(z.object({ id: uuid, sha256: z.literal(item.sha256), uploaded: z.boolean() })).length(1) })
            .parse(await call('sync', { rights: true, ...(evidenceGuard ? { evidenceGuard } : {}), items: [{ name: item.name, id: known, sha256: item.sha256, file: target, pair: paired }] }, manifest));
        check((!known || items[0].id === known) && (!paired || items[0].id === paired), 'remote_media_changed');
        return items[0];
    }
    finally {
        fs.rmSync(target, { force: true });
    }
}
function rememberAsset(state, { sha256, id }) {
    check(!Object.entries(state.assets).some(([digest, key]) => digest !== sha256 && key === id), 'remote_media_changed');
    state.assets[sha256] = id;
}
// A Flow click checks document focus. Give each concurrent request its own
// dedicated p1 and keep that editor through recovery, even across MCP restarts.
async function withEditors(input, drive, root, file, work) {
    const { spaceId, parallelSpaceIds, parallelism } = input;
    const files = localSources(input.episode);
    const read = () => files.optional(file);
    const binding = read()?.binding;
    check(binding, 'binding_required');
    const stop = path.join(root, 'STOP');
    const registry = path.join(root, 'editors-' + spaceId + '-' + routingHash(binding) + '.json');
    const reserve = (id, fn) => holding(root, 'batch-' + id, fn, false);
    return reserve(spaceId, async () => {
        const saved = parallelSpaceIds ?? (fs.existsSync(registry)
            ? z.array(z.number().int().positive()).max(3).parse(JSON.parse(files.read(registry))) : []);
        const spaces = [...new Set([spaceId, ...saved])].slice(0, parallelism);
        const expand = async (count, run) => {
            if (parallelSpaceIds || spaces.length >= Math.min(count, parallelism))
                return run();
            check(!fs.existsSync(stop), 'stopped');
            check(routingHash(read().binding) === routingHash(binding), 'project_changed');
            const name = 'Flow ' + spaceId + ' / ' + (spaces.length + 1) + ' / ' + randomUUID().slice(0, 8);
            const next = z.object({ spaceId: z.number().int().positive() }).parse(await drive(spaceId, binding.profileId, { action: 'openEditor', name, stop })).spaceId;
            check(!spaces.includes(next), 'duplicate_editor');
            spaces.push(next);
            atomicJson(registry, spaces.slice(1));
            return reserve(next, () => expand(count, run));
        };
        const enter = (i) => i < spaces.length
            ? reserve(spaces[i], () => enter(i + 1)) : work(spaces, expand);
        const result = await enter(1);
        return !parallelSpaceIds && spaces.length > 1 ? { ...result, editorSpaceIds: spaces } : result;
    });
}
// Image plans already bind the prompt, ordered files, camera review and output.
// A batch only schedules those plans. Adoption still goes through shot_image.
async function runImageBatch(input, drive, root, file) {
    const { episode, imageEntries } = input;
    const files = localSources(episode), stop = path.join(root, 'STOP');
    const read = () => files.optional(file);
    const initial = read(), binding = initial?.binding;
    check(binding, 'binding_required');
    const current = () => {
        check(!fs.existsSync(stop), 'stopped');
        const state = read();
        check(routingHash(state.binding) === routingHash(binding), 'project_changed');
        return state;
    };
    const update = (change) => holding(root, 'session', () => {
        const state = read();
        check(routingHash(state.binding) === routingHash(binding), 'project_changed');
        change(state);
        atomicJson(file, state);
    });
    const workspace = fs.realpathSync.native(requireReadyProject(episode).workspace);
    const plans = imageEntries.map(entry => {
        const dir = entry.directory ? fs.realpathSync.native(entry.directory) : episode;
        check([episode, files.channel, workspace].includes(dir), 'image_directory');
        const plan = loadPlan(dir, entry.planId);
        check(plan.flow && plan.outputFile && plan.flow.operation !== 'upscale' && plan.flow.operation !== 'check_availability'
            && 'download' in plan.flow && plan.flow.download === 'original' && !plan.flow.limitation, 'image_handoff_required');
        check(typeof plan.args.prompt === 'string' && !!plan.args.prompt.trim() && plan.flow.aspectRatio, 'image_settings_required');
        const refs = [plan.args.imagePath, ...(plan.args.refImagePaths ?? [])].filter((p) => typeof p === 'string');
        const items = refs.map(source => {
            const { sha256, kind } = files.inspect(source);
            check(['png', 'jpg', 'webp'].includes(kind) && sha256 === plan.inputs[source], 'image_changed');
            return { name: 'sf-' + sha256.slice(0, 24) + '.' + kind, sha256, source };
        });
        const promptHash = routingHash(plan.args.prompt.trim());
        const manifest = routingHash({ episode, binding, planId: entry.planId, characters: entry.characters });
        const prior = initial.images?.[entry.planId];
        if (prior)
            check(prior.manifest === manifest, 'request_conflict');
        return { entry, plan, manifest, promptHash, prior, items, refs, target: plan.outputFile, flow: plan.flow };
    });
    for (const keys of [plans.map(p => p.target), plans.map(p => p.plan.requestId), plans.map(p => p.plan.assetId)])
        check(new Set(keys).size === plans.length, 'duplicate_batch_entry');
    check(!plans.some(p => plans.some(q => q.refs.includes(p.target))), 'dependent_images');
    check(new Set(plans.map(p => p.promptHash)).size === plans.length, 'ambiguous_image_prompts');
    const validate = async ({ plan, target, entry }) => {
        const state = current();
        const cast = castRequirements(files, state);
        check(cast.every(c => c.registered), 'character_registration_required');
        const characters = entry.characters.map(owner => {
            const c = cast.find(c => c.owner === owner);
            check(c?.characterId && c.characterName, 'character_registration_required');
            return { owner, id: c.characterId, name: c.characterName };
        });
        check(new Set(entry.characters).size === characters.length, 'duplicate_character');
        check(canonicalPath(target) === target && !fs.existsSync(target), 'image_output_exists');
        const handoff = await executeImage({ directory: plan.directory, planId: plan.id }, async () => { throw Error('flow_browser_required'); }, undefined, verifyShotImageInputs);
        check(handoff.structuredContent?.status === 'flow_handoff', 'image_plan_changed');
        if (plan.pendingShot) {
            const req = JSON.parse(files.read(plan.pendingShot)).request;
            const visible = cast.filter(c => req.refs.some((r) => ['character', 'bystander'].includes(r.role) && (r.id === c.owner || r.id.startsWith(c.owner + '-'))));
            check(visible.every(c => entry.characters.includes(c.owner)), 'image_characters_required');
        }
        return characters;
    };
    for (const task of plans)
        if (!task.prior)
            await validate(task);
    return withEditors(input, drive, root, file, async (spaces, expand) => {
        const state = current(), queue = plans.filter(p => !p.prior || p.prior.phase === 'candidate');
        const idle = () => spaces.filter(space => !claims(state, episode, space).occupied &&
            !Object.values(state.jobs).some(j => j.source.spaceId === space && j.phase === 'draft' && j.proof.expiresAt > Date.now()));
        const busy = spaces.length - idle().length;
        let halted = false;
        const errors = new Map();
        const run = async (task, spaceId) => {
            const { plan, target, manifest, promptHash, flow, prior } = task;
            const call = editorCall(drive, spaceId, binding, root);
            let id = prior?.id;
            if (!prior) {
                const items = [];
                for (const { name, sha256, source } of task.items) {
                    const item = await holding(root, 'assets', async () => {
                        const synced = await syncAsset(root, call, manifest, { name, sha256 }, source, current().assets[sha256]);
                        await update(now => rememberAsset(now, synced));
                        return { name, id: synced.id, sha256 };
                    });
                    items.push(item);
                }
                const characters = await validate(task);
                const requiredCharacters = castRequirements(files, current()).map(c => c.characterName);
                if (halted)
                    return;
                await update(now => {
                    check(!halted && !fs.existsSync(stop), 'stopped');
                    check(!claims(now, episode, spaceId).occupied && !Object.values(now.jobs).some(j => j.source.spaceId === spaceId && j.phase === 'draft' && j.proof.expiresAt > Date.now()), 'pending_request');
                    const images = now.images ??= {};
                    check(!images[plan.id] && !Object.values(images).some(j => j.file === target ||
                        j.promptHash === promptHash && j.phase !== 'completed' || j.episode === episode && (j.requestId === plan.requestId || j.assetId === plan.assetId && j.phase !== 'completed')), 'image_pending');
                    images[plan.id] = { promptHash, episode, spaceId, requestId: plan.requestId, assetId: plan.assetId, file: target, manifest, phase: 'dispatching' };
                });
                const response = z.discriminatedUnion('state', [
                    z.object({ state: z.literal('candidate'), id: uuid }),
                    z.object({ state: z.literal('not_sent'), reason: z.string().regex(/^flow_[a-z_]+$/) }),
                ]).parse(await call('image', { mode: 'ingredients', items, characters, requiredCharacters, model: flow.model, aspect: flow.aspectRatio,
                    tier: flow.imageSize, prompt: plan.args.prompt, evidenceGuard: { ...plan.inputs, [target]: null } }, manifest));
                if (response.state === 'not_sent') {
                    await update(now => { delete now.images[plan.id]; });
                    throw Error(response.reason);
                }
                id = response.id;
                await update(now => {
                    check(!Object.values(now.images).some(j => j.id === response.id), 'duplicate_result');
                    Object.assign(now.images[plan.id], { phase: 'candidate', id: response.id });
                });
            }
            check(id && uuid.safeParse(id).success, 'image_unconfirmed');
            const folder = directory(root, 'originals'), incoming = path.join(folder, plan.id + '-' + randomUUID());
            try {
                check(!fs.existsSync(stop), 'stopped');
                z.object({ id: z.literal(id) }).parse(await call('imageDownload', { id, tier: flow.imageSize, file: incoming }));
                check(fs.lstatSync(incoming).isFile(), 'download_unconfirmed');
                const native = verifyImageFile(incoming);
                const original = path.join(folder, plan.id + '.' + native.mimeType.split('/')[1]);
                if (!fs.existsSync(original))
                    fs.linkSync(incoming, original);
                check(fs.lstatSync(original).isFile() && sha(fs.readFileSync(original)) === native.sha256, 'transfer_changed');
                checkImageResolution(plan.args, native);
                // A Flow original can be JPEG. Preserve its bytes and deliver the
                // plan's PNG at native dimensions without reframing the shot.
                const png = native.mimeType === 'image/png' ? incoming : incoming + '.png';
                if (png !== incoming)
                    execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', incoming, '-frames:v', '1', '-threads', '1', png], { timeout: 30000 });
                const media = png === incoming ? native : verifyImageFile(png);
                check(media.width === native.width && media.height === native.height && canonicalPath(target) === target && !fs.existsSync(stop), 'transfer_changed');
                fs.mkdirSync(path.dirname(target), { recursive: true });
                if (!fs.existsSync(target))
                    fs.linkSync(png, target);
                check(fs.lstatSync(target).isFile() && sha(fs.readFileSync(target)) === media.sha256, 'transfer_changed');
                await update(now => { Object.assign(now.images[plan.id], { phase: 'completed', sha256: media.sha256, original }); });
            }
            finally {
                fs.rmSync(incoming, { force: true });
                fs.rmSync(incoming + '.png', { force: true });
            }
        };
        return expand(busy + queue.filter(p => !p.prior).length, async () => {
            const available = idle();
            for (const p of queue)
                if (p.prior && spaces.includes(p.prior.spaceId))
                    available.push(p.prior.spaceId);
            const workers = [...new Set(available)];
            await Promise.all(workers.map(async (space) => {
                while (!halted) {
                    const occupied = claims(read(), episode, space).occupied;
                    const index = queue.findIndex(p => p.prior ? p.prior.spaceId === space : !occupied);
                    if (index < 0)
                        return;
                    const [task] = queue.splice(index, 1);
                    try {
                        await holding(root, 'space-' + space, () => run(task, space));
                    }
                    catch (error) {
                        halted = true;
                        errors.set(task.plan.id, error.message);
                    }
                }
            }));
            const latest = read();
            return { images: plans.map(({ plan, refs, manifest }) => {
                    const job = latest.images?.[plan.id];
                    check(!job || job.manifest === manifest, 'request_conflict');
                    if (job?.phase === 'completed')
                        check(fs.existsSync(job.file) && sha(fs.readFileSync(job.file)) === job.sha256, 'image_output_changed');
                    return { planId: plan.id, requestId: plan.requestId, phase: job?.phase ?? 'untouched', spaceId: job?.spaceId, resultId: job?.id,
                        error: errors.get(plan.id), resendAllowed: false, ...(job?.phase === 'completed' ? {
                            file: job.file, original: job.original, sha256: job.sha256, usedReferenceImages: refs, review: 'not_reviewed'
                        } : {}) };
                }) };
        });
    });
}
async function runBatch(input, drive, root, file) {
    const { episode, maxTotalCredits } = input;
    check(fs.existsSync(file), 'binding_required');
    check(!fs.existsSync(path.join(root, 'STOP')), 'stopped');
    return withEditors(input, drive, root, file, async (spaces, expand) => {
        const files = localSources(episode);
        let state = files.optional(file);
        check(state?.binding, 'binding_required');
        const seen = new Set();
        const requests = new Map();
        const images = new Map();
        const failed = new Map();
        const parked = new Set();
        let snapshot;
        let halted = false;
        const summary = () => {
            const latest = files.optional(file);
            const rows = input.entries.map(({ requestId, sceneNo, part }) => {
                const job = latest.jobs[requestId];
                check(!job || job.episode === episode, 'request_conflict');
                const reason = failed.get(requestId) ?? (job?.phase === 'draft' && job.proof.expiresAt <= Date.now() ? 'flow_approval_expired'
                    : job && ['closed', 'not_sent'].includes(job.phase) ? job.reason ?? job.phase : undefined);
                return { job, scope: job ? jobScope(job) : { requestId, sceneNo, part }, reason };
            });
            return {
                completed: rows.flatMap(({ job }) => job?.phase === 'completed' ? [completedJob(job)] : []),
                pending: rows.flatMap(({ job, reason }) => job && (active(job) || job.phase === 'draft' && !reason)
                    ? [{ ...pendingJob(job), ...(!spaces.includes(job.source.spaceId) && { requiresOriginalSpace: true }) }] : []),
                failed: rows.flatMap(({ job, scope, reason }) => reason && (!job || !active(job) && job.phase !== 'completed')
                    ? [{ ...scope, phase: job?.phase ?? 'blocked', reason }] : []),
                untouched: rows.flatMap(({ job, scope, reason }) => !job && !reason ? [scope] : []),
            };
        };
        // A split renumbers scenes, so a shot is one entry whatever scene it was submitted under. The oldest records name only the scene.
        const once = (entry, shotIds, sceneNo, part) => {
            const keys = [entry.requestId, JSON.stringify([sceneNo, part]), ...shotIds ?? []];
            check(!keys.some(key => seen.has(key)), 'duplicate_batch_entry');
            keys.forEach(key => seen.add(key));
        };
        // Before attempts named their shots, the finished take's plan did, and so did a part named by its shot ID.
        const takenShots = ({ output, source }) => {
            const taken = output && files.optional(path.join(episode, '.work/video-routing/plans', output.selectionPlanId + '.json'));
            return taken?.shotIds ?? (source.part && /^s\d{4,}$/.test(source.part) ? [source.part] : undefined);
        };
        const verify = (entry) => {
            const prior = state.jobs[entry.requestId];
            const recover = !!prior && (active(prior) || prior.phase === 'completed');
            check(!prior || prior.episode === episode && prior.manifest === entry.manifest, 'request_conflict');
            if (prior?.phase === 'draft' && prior.proof.expiresAt <= Date.now()) {
                check(input.continueIndependent, 'approval_expired');
                failed.set(entry.requestId, 'flow_approval_expired');
                return once(entry, prior.attempt?.shotIds ?? takenShots(prior), prior.source.sceneNo, prior.source.part);
            }
            // An unsent draft in an absent editor contributes no time to this batch.
            if (prior?.phase === 'draft' && !spaces.includes(prior.source.spaceId))
                return once(entry, prior.attempt?.shotIds ?? takenShots(prior), prior.source.sceneNo, prior.source.part);
            if (prior && (prior.phase === 'closed' || prior.phase === 'not_sent')) {
                // Validate the whole list before handing out any fresh work, even when the stopped entry is last.
                check(input.continueIndependent, 'batch_settled_request: ' + entry.requestId + ' ' + (prior.reason ?? prior.phase));
                failed.set(entry.requestId, prior.reason ?? prior.phase);
                // Preserve a project-wide stop on replay, including changed quotes and unverifiable identities.
                if (prior.phase === 'not_sent' ? prior.reason !== 'flow_prompt_changed'
                    : prior.reason && !['flow_submission_unconfirmed', 'flow_rejected_check_refund'].includes(prior.reason))
                    halted = true;
                return once(entry, prior.attempt?.shotIds ?? takenShots(prior), prior.source.sceneNo, prior.source.part);
            }
            // A finished request has its receipt and a signed one its own record. Neither depends on today's board.
            if (recover && (prior.phase === 'completed' || prior.signedPlan))
                return once(entry, prior.attempt?.shotIds ?? takenShots(prior), prior.attempt?.sceneNo ?? prior.source.sceneNo, prior.attempt?.part ?? prior.source.part);
            const plan = recover ? recoverPlan({ ...entry, episode, action: 'diff' }, state.binding, state, entry.manifest)
                : (snapshot ??= inspection(files, state)).inspect(entry);
            check(plan.manifest === entry.manifest, 'batch_manifest');
            const blockers = planBlockers(plan, recover);
            // Unknown blockers can affect the entire project. Only skip known shot-local review or input issues.
            if (input.continueIndependent && !recover && blockers.length && blockers.every(code => [
                actingRequired, 'camera_review_required', 'viewer_intent_required', 'shot_prompt_stale', 'prompt_required', 'duration_too_short',
                'staged_start_review_required', 'staged_end_review_required', 'staged_picture_required', 'start_missing',
                'pilot_edit_unsupported', 'shot_take_handle', 'shot_framing_conflict', 'moment_coverage_conflict', 'shot_depth_conflict',
            ].includes(code))) {
                check(entry.mode === 'frames' || entry.compositionGuide, 'batch_consent');
                failed.set(entry.requestId, blockers.join(', '));
                return once(entry, plan.shotIds, plan.sceneNo, plan.part);
            }
            check(!blockers.length && plan.prompt.trim(), 'batch_manifest');
            check(entry.mode === 'frames' || entry.compositionGuide, 'batch_consent');
            if (!recover) {
                try {
                    requirePreVideoPreviewDecision(episode, plan.shotIds, plan.sceneNo);
                }
                catch (error) {
                    if (!input.continueIndependent)
                        throw error;
                    const code = error instanceof Error ? error.message.split(':')[0] : 'video_preview_decision_required';
                    failed.set(entry.requestId, code);
                    if (prior?.phase === 'draft')
                        parked.add(prior.source.spaceId);
                    return once(entry, plan.shotIds, plan.sceneNo, plan.part);
                }
            }
            once(entry, plan.shotIds, plan.sceneNo, plan.part);
            if (input.continueIndependent && !recover && snapshot?.overlaps(plan)) {
                failed.set(entry.requestId, 'flow_pending_request');
                return;
            }
            if (!recover && snapshot?.exhausted(plan, input.approvedAttemptLimit)) {
                check(input.continueIndependent, 'attempt_limit');
                failed.set(entry.requestId, 'flow_attempt_limit');
                if (prior?.phase === 'draft')
                    parked.add(prior.source.spaceId);
                return;
            }
            if (!prior)
                images.set(entry.requestId, plan.items.map(i => i.sha256));
            if (!recover)
                for (const id of plan.shotIds)
                    requests.set(id, plan.settings.seconds);
        };
        const until = Date.now() + input.waitSeconds * 1000;
        const completed = [];
        const run = async (entry, spaceId) => {
            const step = (action, args) => flowSession({ action, episode, spaceId, ...args }, drive);
            const { requestId, compositionGuide, maxCredits, ...scope } = entry;
            const request = { requestId };
            const prior = state.jobs[requestId];
            let job = prior && publicJob(prior);
            if (!prior) {
                // Sync checks the manifest and hashes again inside the editor lock.
                await step('sync', { ...scope, images: images.get(requestId), rights: true });
                if (halted)
                    return;
                job = await step('draft', { ...scope, ...request, compositionGuide, approvedAttemptLimit: input.approvedAttemptLimit, rights: true });
            }
            if (halted && job.phase === 'draft')
                return;
            if (job.phase === 'draft')
                job = await step('generate', { ...request, planId: job.planId, maxCredits, maxTotalCredits, approvedAttemptLimit: input.approvedAttemptLimit,
                    confirmCharge: true, confirmDirect: true });
            else if (['processing', 'unknown', 'dispatching'].includes(job.phase))
                job = await step('observe', request);
            // A delayed gallery can hide a successful click. Allow one extra read within the polling window.
            let recheck = !!input.continueIndependent;
            while (Date.now() < until && (job.phase === 'processing' || recheck && job.phase === 'unknown' && job.reason === 'flow_submission_unconfirmed')) {
                if (job.phase === 'unknown')
                    recheck = false;
                await new Promise(resolve => setTimeout(resolve, Math.min(5000, Math.max(0, until - Date.now()))));
                job = await step('observe', request);
            }
            if (job.phase === 'candidate')
                job = await step('download', { ...request, resultId: job.resultId });
            if (job.phase !== 'completed')
                return job;
            completed.push(job);
        };
        // A submitted request stays with the editor that holds it. A new one takes the first free editor.
        // By default any unfinished entry stops hand-out. Opt-in batches park only its editor.
        const drain = async (entries) => {
            const queue = entries.filter(({ requestId }) => {
                if (failed.has(requestId))
                    return false;
                const job = state.jobs[requestId];
                if (job?.phase !== 'completed')
                    return true;
                completed.push(publicJob(job));
                return false;
            });
            const waiting = [], errors = [];
            // A completed receipt is local. Never move a live draft or submission to a different editor on replay.
            if (!input.continueIndependent)
                for (const entry of queue) {
                    const job = state.jobs[entry.requestId];
                    if (job && (active(job) || job.phase === 'draft') && !spaces.includes(job.source.spaceId)) {
                        const pending = { ...publicJob(job), ...pendingJob(job), requiresOriginalSpace: true };
                        waiting.push(pending);
                    }
                }
            if (waiting.length)
                return waiting;
            await Promise.all(spaces.map(async (space) => {
                while (!halted && !parked.has(space) && (input.continueIndependent || !waiting.length) && !errors.length) {
                    const next = queue.findIndex(({ requestId }) => {
                        const home = state.jobs[requestId]?.source.spaceId;
                        return home === undefined || home === space;
                    });
                    if (next < 0)
                        return;
                    const [entry] = queue.splice(next, 1);
                    try {
                        const left = await run(entry, space);
                        if (!left)
                            continue;
                        waiting.push(left);
                        if (input.continueIndependent) {
                            if (left.phase === 'not_sent' && left.reason === 'flow_prompt_changed')
                                continue;
                            parked.add(space);
                            if (left.phase === 'not_sent' || left.reason && !['flow_submission_unconfirmed', 'flow_rejected_check_refund'].includes(left.reason))
                                halted = true;
                        }
                    }
                    catch (error) {
                        const previewErr = error instanceof Error && /^video_preview_(?:decision_required|approval_required|rendering|failed):/.test(error.message);
                        if (input.continueIndependent && error instanceof Error && (['flow_attempt_limit', 'flow_approval_expired'].includes(error.message) || previewErr)) {
                            failed.set(entry.requestId, previewErr ? error.message.split(':')[0] : error.message);
                            parked.add(space);
                        }
                        else {
                            errors.push(error);
                            if (input.continueIndependent)
                                halted = true;
                        }
                    }
                }
            }));
            if (errors.length)
                throw errors[0];
            return waiting;
        };
        const paused = ([pending, ...alsoPending]) => ({ completed, pending, ...(alsoPending.length ? { alsoPending } : {}) });
        // Settle what was already submitted before today's board is asked about anything new.
        const submitted = (entry) => { const job = state.jobs[entry.requestId]; return !!job && (active(job) || job.phase === 'completed'); };
        const started = input.entries.filter(submitted), fresh = input.entries.filter(entry => !submitted(entry));
        started.forEach(verify);
        const unsettled = await drain(started);
        if (!input.continueIndependent && unsettled.length)
            return paused(unsettled);
        if (halted)
            return summary();
        if (started.length)
            state = files.optional(file);
        if (input.continueIndependent)
            for (const job of claims(state, episode).pending)
                parked.add(job.source.spaceId);
        fresh.forEach(verify);
        if (halted)
            return summary();
        if (requests.size)
            requireCycleHandoff(episode, snapshot?.board.win, () => flowDurations(episode, state, requests), [...requests.keys()]);
        snapshot?.recheck();
        const ready = fresh.filter(({ requestId }) => !failed.has(requestId) && !state.jobs[requestId]).length;
        const occupied = spaces.filter(id => parked.has(id) || fresh.some(({ requestId }) => {
            const prior = state.jobs[requestId];
            return prior?.phase === 'draft' && prior.source.spaceId === id;
        })).length;
        return expand(ready + occupied, async () => {
            const left = await drain(fresh);
            if (input.continueIndependent)
                return summary();
            return left.length ? paused(left) : { completed };
        });
    });
}
function preflight(input, files) {
    const started = performance.now();
    const folder = path.join(files.channel, '.work/google-flow');
    const state = files.optional(path.join(folder, 'session.json'));
    check(state?.binding, 'binding_required');
    check(state.version === 1 && state.jobs && state.assets, 'state_invalid');
    const { board, inspect, overlaps, spent, recheck, exhausted } = inspection(files, state);
    const requests = new Map();
    const seen = new Set();
    const issues = [];
    const issue = (message) => {
        const short = message.slice(0, 400);
        const index = issues.indexOf(short);
        return index < 0 ? issues.push(short) - 1 : index;
    };
    const checks = input.checks.map(entry => {
        const scope = { sceneNo: entry.sceneNo, part: entry.part };
        try {
            const plan = inspect(entry);
            const blockers = new Set(plan.blockers);
            if (!plan.prompt.trim())
                blockers.add('prompt_required');
            if (overlaps(plan))
                blockers.add('pending_request');
            const keys = [JSON.stringify([plan.sceneNo, plan.part]), ...plan.shotIds];
            if (keys.some(id => seen.has(id)))
                blockers.add('duplicate_shot');
            for (const id of keys)
                seen.add(id);
            if (exhausted(plan, input.approvedAttemptLimit))
                blockers.add('flow_attempt_limit');
            if (!blockers.size)
                for (const id of plan.shotIds)
                    requests.set(id, plan.settings.seconds);
            const { evidenceGuard, boardSha256, blockers: details, manifest, shotIds, ...review } = plan;
            const preVideoPreview = previewReadinessSummary(files.base, shotIds, plan.sceneNo);
            return { ...scope, shotIds, manifest, model: plan.settings.model, blockers: [...blockers].map(issue), preVideoPreview,
                ...(entry.mode === 'ingredients' && { requiresCompositionGuide: true }),
                ...(input.includeReview && { review }) };
        }
        catch (error) {
            return { ...scope, blockers: [issue(error instanceof Error ? error.message : 'inspection_failed')] };
        }
    });
    const batchBlockers = [];
    if (fs.existsSync(path.join(folder, 'STOP')))
        batchBlockers.push(issue('flow_stopped'));
    if (requests.size > 1)
        try {
            requireCycleHandoff(files.base, board.win, () => flowDurations(files.base, state, requests), [...requests.keys()]);
        }
        catch (error) {
            batchBlockers.push(issue('cycle_review: ' + error.message));
        }
    recheck();
    const blocked = checks.filter(c => c.blockers.length).length;
    return { action: 'preflight', executable: false, videoSubmitted: false, boardSha256: board.sha256,
        projectId: state.binding.project, creditsCommitted: spent, elapsedMs: Math.round(performance.now() - started),
        blocked, batchBlocked: !!(blocked || batchBlockers.length), batchBlockers, issues, checks };
}
export async function flowSession(raw, drive = runEgo) {
    const input = parseInput(flowSessionSchema, raw);
    const files = localSources(input.episode);
    const episode = files.base;
    input.episode = episode;
    if (input.action === 'preflight')
        return preflight(input, files);
    if (input.action === 'sheets') {
        const file = path.join(files.channel, '.work/google-flow/session.json');
        const state = (files.optional(file) ?? { version: 1, assets: {}, jobs: {} });
        return sheetPlan(files, state);
    }
    if (input.action === 'checkpoint')
        return checkpoint(files);
    const root = directory(files.channel, '.work', 'google-flow');
    const file = path.join(root, 'session.json'), stop = path.join(root, 'STOP');
    if (input.action === 'batch')
        return runBatch(input, drive, root, file);
    if (input.action === 'image_batch')
        return runImageBatch(input, drive, root, file);
    if (input.action === 'stop') {
        if (!fs.existsSync(stop))
            fs.writeFileSync(stop, 'stop\n', { mode: 0o600, flag: 'wx' });
        return { stopped: true, remoteCancel: false };
    }
    const read = () => {
        const state = (files.optional(file) ?? { version: 1, assets: {}, jobs: {} });
        check(state.version === 1 && state.jobs && state.assets, 'state_invalid');
        return state;
    };
    // Browser steps in other editors write to the same ledger. Each write starts from a fresh reading
    // and changes only its own rows. A reading taken before a browser step is never saved.
    const ledger = (change) => holding(root, 'session', () => {
        const state = read();
        return change(state, () => atomicJson(file, state));
    });
    const work = async () => {
        const state = read();
        const { jobs, pending, occupied, overlaps, spent } = claims(state, episode, 'spaceId' in input ? input.spaceId : undefined);
        const bound = (now) => check(routingHash(now.binding) === routingHash(state.binding), 'project_changed');
        if (input.action === 'status') {
            const pendingCharacters = castRequirements(files, state).filter(c => !c.registered).map(c => c.owner);
            return { project: state.binding?.name, projectId: state.binding?.project, stopped: fs.existsSync(stop),
                assets: Object.keys(state.assets).length, characters: Object.keys(state.characters ?? {}).length, pendingCharacters,
                creditsCommitted: spent, jobs: jobs.filter(j => j.episode === episode &&
                    (!input.requestId || input.requestId === j.requestId)).map(publicJob) };
        }
        if (input.action === 'resume') {
            if (fs.existsSync(stop))
                fs.unlinkSync(stop);
            return { stopped: false };
        }
        check(!fs.existsSync(stop), 'stopped');
        if (input.action === 'create' || input.action === 'bind' || input.action === 'replace') {
            const allowed = (now) => input.action === 'replace'
                ? check(now.binding?.project === input.previousProject && !Object.values(now.jobs).some(active) && !Object.values(now.images ?? {}).some(j => j.phase !== 'completed'), 'replacement_blocked')
                : check(!now.binding, 'already_bound');
            allowed(state);
            const { binding } = z.object({ binding: z.object({ name: z.literal(input.name), account: hex, project: uuid }).strict() }).strict()
                .parse(await drive(input.spaceId, input.profileId, { action: input.action === 'replace' ? 'bind' : input.action, name: input.name, stop }));
            const fresh = await ledger((now, save) => {
                allowed(now);
                now.binding = { ...binding, profileId: input.profileId };
                now.assets = {};
                now.characters = {};
                now.motionSeconds = {};
                save();
                return now;
            });
            const pendingCharacters = castRequirements(files, fresh).filter(c => !c.registered).map(c => c.owner);
            return { name: binding.name, project: binding.project, bound: true, pendingCharacters };
        }
        const binding = state.binding;
        check(binding, 'binding_required');
        if (input.action === 'diff')
            return manifest(input, binding, state);
        if (input.action === 'close') {
            return await ledger((now, save) => {
                const job = now.jobs[input.requestId];
                check(job && job.episode === episode && job.planId === input.planId && active(job), 'not_pending');
                // Discard the local claim only. Keep the full quote and attempt forever.
                settle(now, job, 'closed');
                save();
                return { ...publicJob(job), remoteCancel: false };
            });
        }
        const call = editorCall(drive, input.spaceId, binding, root);
        if (input.action === 'voice') {
            const win = readBoard(path.join(files.directory, 'scenes.js'), files.read('scenes.js')).win;
            const required = castRequirements(files, state, win);
            const target = voiceRoster(files, win, required, binding).find(v => v.owner === input.owner);
            check(target && target.revision === input.revision, 'voice_revision_changed');
            check(required.every(c => c.registered), 'character_registration_required');
            check(!occupied && !await isHeld(path.join(root, 'batch-' + input.spaceId), { realpath: false, stale: 240000, lockfilePath: path.join(root, 'batch-' + input.spaceId + '.guard') }) &&
                !jobs.some(j => j.phase === 'draft' && j.source.spaceId === input.spaceId && j.proof.expiresAt > Date.now()), 'voice_space_busy');
            const { voice, owner } = input;
            // A signed request keeps its own plan, so new local pins cannot strand its result. An older one is
            // rebuilt from this owner's files. Flow may read a character's voice until the render ends, so do not
            // swap the link under one that is still rendering.
            if (voice.operation !== 'inspect')
                check(!pending.some(j => j.signedPlan
                    ? voice.operation !== 'sync' && ['dispatching', 'processing'].includes(j.phase) && j.signedPlan.plan.voiceLinks.some(v => v.owner === owner &&
                        v.characterId === target.characterId && (voice.operation === 'create' || v.id !== voice.flowAudioId))
                    : j.speakers?.includes(owner) || j.source.voiceDirections?.some(v => v.speaker === owner)), 'voice_pending_request');
            return await syncFlowVoice(files, binding, target, input.voice, root, body => call('voice', body));
        }
        if (input.action === 'character') {
            check(!occupied && !pending.some(j => j.episode === episode && !j.signedPlan), 'pending_request');
            const sheets = sheetPlan(files, state);
            check(input.manifest === sheets.manifest, 'manifest_changed');
            const face = sheets.items.find(i => i.sha256 === input.face && i.uses.some(u => u.role === 'face' && u.owner === input.owner));
            check(face?.id && uuid.safeParse(face.id).success, 'character_face_required');
            const links = state.characters ?? {};
            // Keep the original portrait key for upgrades. A new body revision needs its own name.
            const portrait = routingHash({ owner: input.owner, face: input.face });
            const original = links[portrait];
            const revision = original?.turnaround && input.turnaround && original.turnaround !== input.turnaround;
            const linkKey = revision ? routingHash({ portrait, turnaround: input.turnaround }) : portrait;
            const saved = links[linkKey];
            check((!saved || saved.name === input.name) && !Object.entries(links).some(([k, c]) => k !== linkKey && c.name === input.name), 'character_name_conflict');
            const expected = saved ?? input.existing;
            const turnaround = input.turnaround ?? saved?.turnaround;
            check(!saved?.turnaround || saved.turnaround === turnaround, 'character_changed');
            const body = turnaround && sheets.items.find(i => i.sha256 === turnaround &&
                i.uses.some(u => u.owner === input.owner && u.role === 'outfit' && u.slot === input.owner + '.turnaround'));
            check(!turnaround || body && body.id !== face.id && uuid.safeParse(body.id).success, 'character_turnaround_required');
            check(!expected?.bodyKey || body, 'character_changed');
            const value = z.object({ id: uuid, key: uuid, bodyKey: uuid.optional() }).strict().parse(await call('character', { name: input.name,
                item: { name: face.name, id: face.id }, body: body && { name: body.name, id: body.id },
                expected: expected && { id: expected.id, key: expected.key, ...(expected.bodyKey ? { bodyKey: expected.bodyKey } : {}) } }));
            check(Boolean(value.bodyKey) === Boolean(body) && value.bodyKey !== value.key &&
                (!expected || expected.id === value.id && expected.key === value.key && (!expected.bodyKey || expected.bodyKey === value.bodyKey)), 'character_changed');
            return await ledger((now, save) => {
                bound(now);
                const links = now.characters ??= {};
                check(!Object.entries(links).some(([k, c]) => k !== linkKey && c.id === value.id), 'character_changed');
                links[linkKey] = { ...value, ...(turnaround ? { turnaround } : {}), face: input.face, owner: input.owner, name: input.name };
                save();
                return links[linkKey];
            });
        }
        if (input.action === 'balance')
            return z.object({ credits: z.number().int().safe().nonnegative() }).strict().parse(await call('balance'));
        if (input.action === 'inventory')
            return call('inventory');
        if (input.action === 'sync' || input.action === 'draft') {
            check(!occupied, 'pending_request');
            if (input.action === 'sync') {
                check(!input.sheets || (!input.sceneNo && !input.part), 'sheet_scope');
                const plan = input.sheets ? sheetPlan(files, state) : manifest(input, binding, state);
                check(plan.manifest === input.manifest, 'manifest_changed');
                if (!input.sheets) {
                    const missing = plan.blockers.filter(b => b === actingRequired || b === 'camera_review_required' || b === 'no_video' ||
                        b.startsWith('cycle_review:') || b.startsWith('asset_coverage_required:') || b.startsWith('character_') || b.startsWith('staged_') || b.startsWith('proportion_') || b.startsWith('commerce_'));
                    check(!missing.length, 'blocked: ' + missing.join(', '));
                    checkEvidenceGuard(plan.evidenceGuard);
                }
                else {
                    const sheetIssues = plan.issues;
                    const requestedSlots = new Set(plan.items.filter(i => input.images.includes(i.sha256)).flatMap(i => i.uses.map(u => u.slot)));
                    const propBlocks = sheetIssues.filter(issue => issue.problem.startsWith('proportion_') && requestedSlots.has(issue.slot));
                    check(!propBlocks.length, 'blocked: ' + propBlocks.map(b => `${b.problem}:${b.slot}`).join(', '));
                }
                check(new Set(input.images).size === input.images.length && input.images.every(id => plan.items.some(i => i.sha256 === id)), 'asset_scope');
                const outcomes = [];
                for (const item of plan.items.filter(i => input.images.includes(i.sha256)))
                    await holding(root, 'assets', async () => {
                        check(!fs.existsSync(stop), 'stopped');
                        const motion = item.uses.some(u => u.role === 'motion');
                        const synced = await syncAsset(root, call, plan.manifest, item, files.locate(item.path, files.channel), read().assets[item.sha256], input.pair?.[item.sha256], motion, input.sheets ? undefined : input.seconds, input.sheets ? undefined : plan.evidenceGuard);
                        await ledger((now, save) => {
                            bound(now);
                            rememberAsset(now, synced);
                            if (motion)
                                (now.motionSeconds ??= {})[item.sha256] = input.seconds;
                            save();
                        });
                        outcomes.push(synced);
                    });
                return { items: outcomes };
            }
            const plan = manifest(input, binding, state);
            check(!state.jobs[input.requestId], 'request_id_used');
            check(!overlaps(plan), 'pending_request');
            verifyPlan(plan, input);
            check(!attemptHistory(files, jobs)(plan, input.approvedAttemptLimit), 'attempt_limit');
            checkEvidenceGuard(plan.evidenceGuard);
            const requiredCharacters = [...new Set(plan.registrations.filter(r => r.role === 'face' && r.characterName).map(r => r.characterName))];
            const proof = z.object({ credits: z.number().int().nonnegative().safe(), before: z.array(z.union([uuid, hex])), readback: hex }).strict()
                .parse(await call('draft', { ...plan.settings, items: plan.items, characters: plan.characters, voiceLinks: plan.voiceLinks, prompt: plan.prompt, resume: input.resumeDraft,
                ...(requiredCharacters.length ? { requiredCharacters } : {}),
                ...(plan.evidenceGuard ? { evidenceGuard: plan.evidenceGuard } : {}) }, plan.manifest));
            const now = Date.now();
            // Use the board's resolved scope even when a single-shot scene needed no filter.
            const attempt = { sceneNo: plan.sceneNo, part: plan.part, shotIds: plan.shotIds, sourceShotIds: plan.sourceShotIds, sourceBeatKeys: plan.sourceBeatKeys };
            const signedPlan = JSON.parse(JSON.stringify({ plan, paths: Object.fromEntries([...planFiles(plan), ...plan.items].map(({ path: name }) => [name, files.locate(name, files.channel)])) }));
            const draft = { episode, requestId: input.requestId, manifest: plan.manifest, planSha256: routingHash(signedPlan), bindingHash: routingHash(binding), attempt, resultKey: resultKey(plan),
                ...(plan.voiceLinks.length ? { speakers: plan.voiceLinks.map(v => v.owner) } : {}),
                source: input, proof: { ...proof, expiresAt: now + 15 * 60000 }, createdAt: new Date(now).toISOString() };
            const job = { ...draft, signedPlan, phase: 'draft', planId: routingHash(draft) };
            await ledger((now, save) => {
                bound(now);
                check(!now.jobs[input.requestId], 'request_id_used');
                check(!claims(now, episode).overlaps(plan), 'pending_request');
                now.jobs[input.requestId] = job;
                save();
            });
            return { ...publicJob(job), settings: plan.settings, characters: plan.characters, prompt: plan.prompt, refs: plan.refs };
        }
        const job = state.jobs[input.requestId];
        check(job && job.episode === episode, 'request_not_found');
        if (['completed', 'closed', 'not_sent'].includes(job.phase)) {
            if (input.action === 'generate')
                check(input.planId === job.planId, 'plan_conflict');
            if (input.action === 'download')
                check(input.resultId === job.resultId, 'result_unconfirmed');
            return publicJob(job);
        }
        check(job.bindingHash === routingHash(binding), 'project_changed');
        const { phase, planId, resultId, reason, output, signedPlan: _kept, ...signed } = job;
        check(job.source.episode === episode && job.source.requestId === job.requestId &&
            routingHash(signed) === planId && hex.safeParse(planId).success, 'plan_invalid');
        const recover = input.action === 'observe' || input.action === 'download';
        const plan = recover ? submittedPlan(job, binding, state) : manifest(job.source, binding, state);
        if (recover)
            check(plan.manifest === job.manifest, 'manifest_changed');
        const requiredCharacters = input.action === 'generate'
            ? [...new Set(plan.registrations.filter(r => r.role === 'face' && r.characterName).map(r => r.characterName))]
            : [];
        const payload = { ...plan.settings, sharedGrid: true, items: plan.items, characters: plan.characters, voiceLinks: plan.voiceLinks, prompt: plan.prompt,
            approved: { ...job.proof, before: state.galleries?.[job.requestId] ?? job.proof.before }, resultId: job.resultId,
            ...(requiredCharacters.length ? { requiredCharacters } : {}),
            ...(input.action === 'generate' && plan.evidenceGuard ? { evidenceGuard: plan.evidenceGuard } : {}) };
        if (input.action === 'download') {
            check(job.phase === 'candidate' && job.resultId === input.resultId, 'result_unconfirmed');
            verifyPlan(plan, job.source, true);
            const folder = directory(episode, 'storyboard', 'videos', 'google-flow');
            const target = path.join(folder, job.planId + '.mp4');
            const incoming = path.join(folder, '.' + randomUUID() + '.mp4');
            try {
                if (!fs.existsSync(target)) {
                    const transfer = z.object({ id: z.literal(job.resultId) }).strict().parse(await call('download', { ...payload, file: incoming }));
                    check(transfer.id === job.resultId && fs.lstatSync(incoming).isFile(), 'download_unconfirmed');
                    const digest = sha(fs.readFileSync(incoming));
                    await verifyMedia(plan, incoming);
                    check(!fs.existsSync(stop) && sha(fs.readFileSync(incoming)) === digest, 'transfer_changed');
                    verifyPlan(submittedPlan(job, binding, state), job.source, true);
                    atomicJson(target + '.download.json', { id: job.resultId, planId: job.planId, sha256: digest });
                    fs.linkSync(incoming, target);
                }
                const output = await registerFlowTake(job, plan, files, target, root);
                return await ledger((now, save) => {
                    const done = now.jobs[job.requestId];
                    done.output = output;
                    settle(now, done, 'completed');
                    save();
                    return publicJob(done);
                });
            }
            finally {
                fs.rmSync(incoming, { force: true });
            }
        }
        if (input.action === 'generate') {
            check(job.source.spaceId === input.spaceId, 'original_space_required');
            check(job.phase === 'draft' && job.planId === input.planId && !occupied && !overlaps(plan), 'already_dispatched');
            verifyPlan(plan, job.source);
            requirePreVideoPreviewDecision(episode, plan.shotIds, plan.sceneNo);
            check(!job.resultKey || job.resultKey === resultKey(plan), 'manifest_changed');
            check(Date.now() < job.proof.expiresAt, 'approval_expired');
            check(job.proof.credits <= input.maxCredits, 'budget_exceeded');
            // Claim the shot, the editor and the credits in one reading of the ledger, before the browser can click.
            await ledger((now, save) => videoTransaction(episode, state => {
                const claim = claims(now, episode, input.spaceId), jobs = claim.jobs, job = now.jobs[input.requestId];
                bound(now);
                check(job.phase === 'draft' && job.planId === input.planId && !claim.occupied && !claim.overlaps(plan), 'already_dispatched');
                requirePreVideoPreviewDecision(episode, plan.shotIds, plan.sceneNo);
                // A zero-only approval cannot add to earlier paid channel commitments.
                // Keep the channel cap for every request that permits a positive quote.
                const freeOnly = plan.settings.model === FLOW_VEO_LITE_LP_MODEL && job.proof.credits === 0 &&
                    input.maxCredits === 0 && input.maxTotalCredits === 0;
                check(freeOnly || claim.spent + job.proof.credits <= input.maxTotalCredits, 'budget_exceeded');
                check(!state.jobs[job.requestId], 'request_conflict');
                check(!attemptHistory(files, jobs, state)(plan, input.approvedAttemptLimit), 'attempt_limit');
                checkEvidenceGuard(plan.evidenceGuard);
                // Publish the reservation before a gateway or retake can acquire the episode lock.
                job.phase = 'dispatching';
                save();
            }, 'defer'));
        }
        else
            check(active(job), 'no_submission');
        try {
            const response = result.parse(await call(input.action, { ...payload, ...(input.action === 'generate' ? { maxCredits: input.maxCredits } : {}) }, plan.manifest));
            return await ledger((now, save) => {
                const job = now.jobs[input.requestId];
                // Another call collected or closed it while this one was looking.
                if (!active(job))
                    return publicJob(job);
                if (input.action === 'generate' && response.before)
                    (now.galleries ??= {})[job.requestId] = response.before;
                if (response.state === 'not_sent' && input.action === 'generate') {
                    job.reason = response.reason;
                    settle(now, job, 'not_sent');
                }
                else if (response.state === 'candidate' && response.id && response.promptMatches && (!job.resultId || response.id === job.resultId)) {
                    check(!Object.values(now.jobs).some(other => other !== job && other.resultId === response.id), 'duplicate_result');
                    job.resultId = response.id;
                    job.phase = 'candidate';
                    delete job.reason;
                }
                else {
                    job.phase = response.state === 'processing' ? 'processing' : 'unknown';
                    job.reason = response.reason;
                }
                save();
                return { ...publicJob(job), progress: response.progress };
            });
        }
        catch (error) {
            await ledger((now, save) => {
                const job = now.jobs[input.requestId];
                if (active(job)) {
                    job.phase = 'unknown';
                    save();
                }
            });
            throw error;
        }
    };
    // Reading never waits for a browser. Changes to shared characters and voices go one at a time.
    if (['status', 'resume', 'diff'].includes(input.action))
        return work();
    const space = 'spaceId' in input ? input.spaceId : 'requestId' in input && input.requestId ? read().jobs[input.requestId]?.source.spaceId : undefined;
    const shared = ['create', 'bind', 'replace', 'character'].includes(input.action) || input.action === 'voice' && input.voice.operation !== 'inspect';
    return holding(root, 'space-' + (space ?? 0), () => shared ? holding(root, 'assets', work) : work());
}
function settle(state, job, phase) {
    job.phase = phase;
    delete job.signedPlan;
    delete state.galleries?.[job.requestId];
}
async function verifyMedia(plan, target) {
    const media = await inspectMedia(target, 'Google Flow', true);
    const stream = completeVideo(media, 'Google Flow');
    const audio = media.streams.find(s => s.codec_type === 'audio');
    const { width, height } = stream;
    const duration = Number(stream.duration ?? media.format.duration);
    check(width && height && Math.abs(width / height - (plan.settings.aspect === '16:9' ? 16 / 9 : 9 / 16)) < .02 &&
        Math.min(width, height) >= parseInt(plan.settings.resolution), 'wrong_rendition');
    check(Math.abs(duration - plan.settings.seconds) < .1 && audio && Number(audio.duration) >= duration - .15, 'incomplete_sound_or_picture');
    check(media.streams.filter(s => s.codec_type === 'video').length === 1 && media.streams.filter(s => s.codec_type === 'audio').length === 1 &&
        Number(audio.nb_read_frames) > 0 && Math.abs(Number(audio.duration) - duration) < .15, 'stream_invalid');
    return { duration, width, height };
}
async function registerFlowTake(job, plan, files, target, root) {
    const { episode, requestId, resultId } = job;
    check(resultId && fs.lstatSync(target).isFile(), 'media_missing');
    const checksum = sha(fs.readFileSync(target));
    const pending = files.optional(target + '.download.json');
    check(pending?.sha256 === checksum && pending.id === resultId && pending.planId === job.planId, 'download_identity');
    const { duration, width, height } = await verifyMedia(plan, target);
    check(sha(fs.readFileSync(target)) === checksum, 'download_identity');
    // One upload can represent different local files. Check each one on replay.
    const kept = job.signedPlan?.paths, at = (file) => kept?.[file] ?? files.locate(file, files.channel);
    const inputs = Object.fromEntries(planFiles(plan).map(i => [at(i.path), i.sha256]));
    const speakers = plan.voices.map(v => {
        check(v.path && v.sha256, 'voice_source_missing');
        const file = at(v.path);
        return { speaker: v.owner, reference: { path: file, sha256: v.sha256 }, voiceRevision: v.sha256 };
    });
    // A kept request is judged by the take reader. An older one was rebuilt from files that must still match.
    check(kept || Object.entries(inputs).every(([file, digest]) => sha(fs.readFileSync(file)) === digest) &&
        sha(fs.readFileSync(path.join(files.directory, 'scenes.js'))) === plan.boardSha256, 'source_changed');
    const args = { model: plan.settings.model, prompt: plan.prompt, outputPath: path.dirname(target), filename: path.basename(target),
        resolution: plan.settings.resolution, durationSeconds: plan.settings.seconds, generateAudio: true, width, height };
    const tool = 'google_flow_video';
    const body = JSON.parse(JSON.stringify({ episode, requestId, sceneNo: plan.sceneNo, part: plan.part,
        shotId: plan.shotIds[0], shotIds: plan.shotIds, sourceShotIds: plan.sourceShotIds, sourceBeatKeys: plan.sourceBeatKeys, selection: { engine: 'google-flow', model: args.model,
            operation: plan.settings.mode === 'frames' ? 'image' : 'reference' }, tool, args, inputs, purpose: 'draft',
        ...(plan.directions ? { authoredTurns: plan.turns.map(t => ({ shotId: plan.shotIds[0], lineId: t.syntheticId ? undefined : t.id, speaker: t.speaker,
                delivery: t.delivery, voiceoverKind: t.kind !== t.delivery ? t.kind : undefined, text: t.words, speechRevision: t.speechRevision })),
            voiceContinuity: { strategy: 'model_generated', speakers,
                warnings: [plan.voiceLinks.length ? 'Flow references verified. Review native performance and lip sync.' :
                        'Native voice directions do not guarantee a match to the local sample. Review the audio.'] } } : {}),
        contextRevision: plan.boardSha256, flow: { project: plan.destination.project, resultId, approval: job.planId,
            ...(plan.characters.length ? { characters: plan.characters } : {}),
            ...(plan.voiceLinks.length ? { voiceLinks: plan.voiceLinks } : {}),
            ...(plan.settings.reviewedStart ? { reviewedStart: plan.settings.reviewedStart } : {}),
            ...(plan.storyImages ? { storyImages: plan.storyImages } : {}),
            ...(plan.endFrame ? { endFrame: plan.endFrame } : {}),
            ...(plan.embedded.length && !plan.storyImages ? { openingContains: plan.embedded.map(a => a.sha256) } : {}),
            ...(plan.directions ? { voiceDirections: plan.directions, promptSha256: sha(plan.prompt) } : {}),
            credits: job.proof.credits, sha256: checksum, readback: job.proof.readback, origin: 'https://flow.google.com' },
        quote: { basis: 'flow_credits' }, imageBindings: plan.items.map(i => ({ id: i.id, path: at(i.path), role: i.uses[0].role })) }));
    const id = routingHash(body);
    const store = directory(episode, '.work', 'video-routing', 'plans');
    const receipt = { ...body.flow, planId: id, requestId, videoPath: target, duration, width, height };
    // The episode's own ledger refuses a second writer at once, so queue finished takes behind the channel ledger.
    await holding(root, 'session', () => videoTransaction(episode, state => {
        const earlier = state.jobs[requestId];
        check(!earlier || earlier.planId === id && earlier.status === 'completed', 'request_conflict');
        check(!Object.values(state.jobs).some(j => j.tool === tool && j.providerId === resultId && j.requestId !== requestId), 'duplicate_result');
        atomicJson(target + '.flow.json', receipt);
        atomicJson(path.join(store, id + '.json'), { id, ...body });
        const now = new Date().toISOString();
        state.jobs[requestId] = { tool, planId: id, requestId, providerId: resultId, shotId: plan.shotIds[0],
            status: 'completed', updatedAt: now, startedAt: job.createdAt, finishedAt: now, reserveUsd: 0, result: receipt };
    }));
    return { file: target, sha256: checksum, duration, width, height, selectionPlanId: id };
}
