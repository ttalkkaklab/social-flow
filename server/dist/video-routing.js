import { scriptedDraft, verifyActionReceipts, actionSlice, actionResidual, verifyActionBoard } from './action-spec.js';
import { protectedCameraDraft } from './video-prompt.js';
import { managedDispatch } from './episode-dispatch.js';
import { requireDirection } from './viewer-intent.js';
import { assertBoardProportionGate } from './character-proportion.js';
import { assertCommerceGate } from './commerce-parity.js';
import { backgroundAdvice } from './background-action.js';
import { checkContinuousPrompt, checkOrderedStates, checkShotRun, completeShotDirection, guideHeading, guideLayouts, orderedStates, shotAssignment, shotComposition, staleShotPrompt } from './shot-composition.js';
import { actionPhase, guideImageBasis, openingImageStale, matchesStagedPicture, needsScenePreviz, pictureSlots, requiresStagedPicture, stagedPreview } from './shot-image-basis.js';
import { assertUnscoredPrompt, composeH3Scene } from './h3-scene.js';
import { cuboidDirection, prepareSceneRequest, SCENE_FIT_STEPS, SceneInputError, bindSceneAdapter, checkSceneDeployment, compileSceneTimeline, sceneCoverage, mapSceneInputs, sceneImageBindings, sceneTimelineWords } from './scene-video.js';
import { checkSceneValidation, checkSceneVoices, GENAI_SCENE_FRAMES, GENAI_SCENE_MODELS, genaiExtendFrames, genaiSceneFrames, genaiSceneSchema, h3InferenceSteps, h3ReferenceImageShortEdge, resolveScenePrompt as resolveScenePlaceholders, sceneArgsFromComposed, sceneLabels } from './genai-scene.js';
import { desktopGatewayKey } from './astra-genai-client.js';
import { h3PacingSchema, openingPositionsSchema, openingPrompt, sceneCastProse, sceneVideoDirectionSchema } from './msr-opening.js';
import { buildFasth3Body, fasth3RenderFrames, fasth3OmniSchema, fasth3VideoAudioCount } from './fasth3-omni.js';
import { localVideoStrategy } from './local-video-models.js';
import { desktopAudioWindow, desktopVideoStatus } from './astra-genai-desktop.js';
import * as fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config, disabledToolPatterns, disabledToolsFile, mlxServeConfigured, mlxServeUrl } from './config.js';
import { resolveToolGate } from './tool-gate.js';
import { framesForSeconds } from './astra-video-client.js';
import { assessVideoDuration, DURATION_TOOLS, resolveVideoDuration } from './video-duration.js';
import { OMNI_MODEL, OMNI_IMAGES } from './gemini-omni.js';
import { takesOpeningGuide, acceptsGuidedReferences, nativeAllDeliveries, pictureInputs, voiceReferenceLimit, FRAME_FIELDS, VIDEO_ADAPTERS, VENDOR_REFERENCE_TOOLS, sceneRouteTool, requiredCharacters, parseVideoArgs, videoPromptLimit } from './video-registry.js';
import { ltxApiAudioSeconds } from './ltx-api-video.js';
import { HOSTED_VIDEO_ROUTES } from './hosted-video-routes.js';
import { MUSE_CONSTRAINTS, MUSE_DEFAULT_MODEL, museApprovedDigests, museModelSpec, museProjectFingerprint, pollMuse, prepareMuseRequest, verifyMuseVideo, } from './muse-video.js';
import { WAN_CONSTRAINTS, WAN_DEFAULT_MODEL, pollWan, prepareWanRequest, verifyWanVideo, wanApprovedDigests, wanModelSpec, } from './wan-video.js';
import { KLING_CONSTRAINTS, KLING_DEFAULT_MODEL, klingApprovedDigests, klingModelSpec, pollKling, prepareKlingRequest, verifyKlingVideo, } from './kling-video.js';
import { falAccountFingerprint } from './fal-queue.js';
import { withFileLock } from './routing-files.js';
import { buildMinimaxBody, minimaxImg2VideoSchema, minimaxReferenceSchema } from './minimax-video.js';
import { checkHeygenInputs, heygenImg2VideoSchema, heygenReferenceSchema } from './heygen-video.js';
import { checkSeedanceReferenceTasks, seedanceReferenceSchema, pollSeedanceTask, probeVideo, verifySeedanceVideo, SEEDANCE_MODEL_SPECS, DEFAULT_SEEDANCE_MODEL } from './seedance-client.js';
import { verifyOmniVideo } from './gemini-omni.js';
import { saveVendorOutput } from './vendor-video.js';
import { mediaHash, resolveOutputFile } from './media-utils.js';
import { priceRateUsd, quoteVideo } from './video-pricing.js';
import { atomicJson, videoTransaction } from './video-state.js';
import { previewReadinessSummary, requirePreVideoPreviewDecision } from './video-preview.js';
import { checkRegisteredBindings, seedanceBindings } from './seedance-bindings.js';
import { priceOf, recordUsageIdempotent } from './usage-ledger.js';
import { videoEvents } from './video-events.js';
import { assertH3ExtendAvailable, msrOutputContract, genaiScenePromptLimit, checkGenaiVideoOptions, getGenaiVideoStatus, genaiMsrSchema, buildGenaiMsrBody, buildGenaiAudioBody, genaiAudioToVideoSchema, genaiSceneVoices, refreshGenaiVideoCatalog, genaiV2Resolution, localGenaiSceneBody, prepareGenaiSources, resolveH3ExtendParent, GENERATIONS_ROUTE, genaiTextToVideoSchema, genaiImageToVideoSchema, genaiReferenceSchema, buildGenaiReferenceBody, h3CommonFrames, prepareAndValidateGenaiH3 } from './astra-genai-video.js';
import { GenaiRequestError, requestGenai } from './astra-genai-client.js';
import { characterPanels, hasSubjectInput, hasVideoSubjectReferences, prepareVideoImages, registeredVideoSubjects } from './video-image-inputs.js';
import { imageMetadata, readImageMetadata } from './image-media.js';
import { formatReferenceLabel, microCameraWording, promptGuidance, referenceAdvice, scenePromptProfile, usesGeneratedVoice } from './scene-prompt-profile.js';
import { prepareVideoVoice, sampleSeconds } from './video-voice.js';
import { checkNativeTurns, checkVoiceoverDirection, nonEnglishOutsideQuotes } from './prompt-language.js';
import { requireActingDirections, cameraPromptSections, checkStoredCamera, withMicroWording, withOpeningSoundCues, referenceDescription, attributeWords, commonCameraWords, resolvedDirection, sceneShotNotes, shotVisualWords, withSceneCamera, cameraDrift, cameraMoveWords, cameraMoveUnknownWarnings, compileVideoPrompt, sceneCameraDirection, scenePromptText, sceneTurnDirection, sceneVoiceDirection, videoTextPolicy } from './video-prompt.js';
import { withMicroGuides } from './camera-guide.js';
import { assertSelection } from './adapter-parameters.js';
import { assertSceneDialogue, hasVisualText, resolveScenePrompt, withoutShotClocks, scenePromptSlots, scenePromptTemplate, sceneTransitionWarnings } from './scene-prompt.js';
import { checkVoiceReplay, compareSuppliedTrack } from './voice-replay.js';
import { readVideoProduction, refreshVideoReview } from './video-review.js';
import { requireReadyProject } from './project.js';
import { requireAssets } from './asset-coverage.js';
import { draftSpeechRefusal, requireSceneCameraReviews, unplacedLettering } from './scene-camera-review.js';
import { requireCycleHandoff, requirePromptHandoff, selectedFlowDurations } from './production-workflow.js';
import { checkDesktopOffering, LOCAL_DESKTOP_ENGINE } from './ltx-desktop-local.js';
import { HIGGSFIELD_MUSE } from './higgsfield-contract.js';
import { fasth3Files } from './fasth3-lifecycle.js';
import { lifecycleFor, lifecycleOf } from './video-lifecycle.js';
import { imagePixelHash, verifyImageFile } from './image-media.js';
import { localSources } from './flow-inputs.js';
import { actionDirection, describesPose } from './action-rehearsal.js';
const load = createRequire(import.meta.url);
const shared = fileURLToPath(new URL('../../skills/_shared/video-selection.js', import.meta.url));
function sceneProductionPrompt(direction, selection, operation) {
    return load('../../skills/storyboard/references/production-mode.js').sceneProductionPrompt(direction, selection, operation);
}
function assertNoPostLipSync(value) {
    load('../../skills/_shared/speech-contract.js').assertNoPostLipSync(value);
}
const modelSettings = fileURLToPath(new URL('../../skills/_shared/model-settings.js', import.meta.url));
const structurePath = fileURLToPath(new URL('../../skills/storyboard/references/structure-contract.js', import.meta.url));
const partsPath = fileURLToPath(new URL('../../skills/storyboard/references/scene-parts.js', import.meta.url));
const sceneParts = () => load(partsPath);
/** "3" for a scene generated in one call, "3-B" for a part. */
const takeKey = (sceneNo, part) => sceneParts().takeKey(sceneNo, part);
const shotVideo = () => load('../../skills/storyboard/references/shot-video.js');
/** Channel assets (intro clips, logo motion, growth images) live here; they have no episode or shot. */
const CHANNEL_ASSET_RE = /^data\/[a-z0-9][a-z0-9-]*\/assets(\/|$)/;
export function routingContext(episode, shotId, sceneNo, selectionOnly, part, reviewBeforePrompt = false, proposal) {
    const reader = load(shared);
    try {
        const context = reader.readVideoContext(episode, shotId, sceneNo, selectionOnly, part, reviewBeforePrompt ? (board, no) => { requireSceneCameraReviews(episode, board, [no], undefined, false, shotId ?? part); requireWholeExchanges(board, no); } : undefined, !!proposal, proposal);
        // Planning, approval and execution read the same derived guides for a micro dolly. Only a one-shot take on an
        // adapter with a last-frame input sends the pair as its first and last frame; every other route reads the guides.
        if (selectionOnly)
            return context;
        const original = (context.storedBoard ?? context.board);
        const scene = original.STRUCTURE?.scenes.find(s => s.no === (context.sceneNo ?? sceneNo ?? context.shot.scene));
        if (scene?.actionSpec) {
            const slices = (context.sceneMembers ?? [context.shot]).map(c => actionSlice(scene, String(c.id), original));
            if (slices.some(Boolean))
                context.revision = hash({ revision: context.revision, action: slices });
        }
        if (!proposal && sceneNo !== undefined) {
            const ids = context.shotIds ?? (context.sceneMembers ?? [context.shot]).map(c => String(c.id));
            const evidence = requireAssets(context.storedBoard ?? context.board, path.join(episode, 'storyboard'), ids);
            if (Object.keys(evidence).length)
                context.revision = hash({ revision: context.revision, evidence });
        }
        const tool = sceneVideoTool(context.selection, context.speechRoute?.operation);
        const oneShot = (context.sceneMembers ?? [context.shot]).length === 1;
        return withMicroGuides(context, episode, oneShot && Boolean(tool && FRAME_FIELDS[tool]?.[1]));
    }
    catch (error) {
        if (!reviewBeforePrompt || sceneNo === undefined || !(error instanceof reader.MissingSceneDirection))
            throw error;
        if (error.selection.engine === 'astra-genai' && error.selection.model === 'minimax-h3' &&
            error.members.some(card => card.duration === undefined && !card.timeline))
            throw error;
        // Older storyboards still have ordered cards. Show their inputs in the refusal
        // without inventing scene direction, approving a plan or rewriting the board.
        const timeline = compileSceneTimeline(error.members, {}, episode, error.board);
        const request = { ...timeline, sceneNo, prompt: sceneTimelineWords(timeline, {}) };
        mapSceneInputs(request, sceneVideoTool(error.selection) ?? error.selection.engine, error.selection.model, [{ input: 'direction', role: 'scene_direction', shotId: timeline.shotIds[0], frame: 0, reason: error.message }]);
        throw error;
    }
}
const H3_DIRECT_OPERATIONS = new Set(['text', 'image', 'reference']);
const H3_DIRECT_TOOLS = new Set(['astra_genai_text2video', 'astra_genai_img2video', 'astra_genai_reference']);
/** The adapter a storyboard scene is planned for. On the GenAI engine default storyboard scenes use astra_genai_scene (user directive 2026-11-25);
 * minimax-h3 routes to text2video/image2video/reference2video only when explicitly requested. */
export function sceneVideoTool(selection, operation = selection.operation, explicit = false) {
    if (selection.engine === 'astra-genai' && selection.model === 'minimax-h3') {
        if (explicit && operation && H3_DIRECT_OPERATIONS.has(operation))
            return selectedVideoTool(selection, operation);
        return sceneRouteTool(selection.engine);
    }
    return sceneRouteTool(selection.engine) ?? selectedVideoTool(selection, operation);
}
export function selectedVideoTool(selection, operation = selection.operation) {
    if (operation === 'image' && selection.engine === 'mlx' && selection.model && localVideoStrategy('ltx_video_generate')?.acceptsModel(selection.model))
        return 'ltx_video_generate';
    if (selection.engine === 'astra-genai') {
        if (operation === 'scene')
            return 'astra_genai_scene';
        if (operation === 'text')
            return 'astra_genai_text2video';
        if (operation === 'image')
            return 'astra_genai_img2video';
        if (operation === 'audio')
            return selection.model === 'minimax-h3' ? undefined : 'astra_genai_audio2video';
        if (operation === 'reference') {
            return selection.model === 'minimax-h3' ? 'astra_genai_reference' : 'astra_genai_msr';
        }
        return undefined;
    }
    return Object.entries(VIDEO_ADAPTERS).find(([name, a]) => a.engine === selection.engine && a.operation === operation &&
        (a.engine !== 'mlx' || !selection.model || localVideoStrategy(name)?.acceptsModel(selection.model)))?.[0];
}
/** Inspect a proposed board in memory, before it has been saved or any media exists. */
export function sceneVideoTiming(board, episode, only) {
    const reader = load(shared);
    let snapshot, nativeSpeech = false;
    let selectionError;
    try {
        const frozen = reader.readVideoSnapshot(episode);
        snapshot = frozen?.config.models.video;
        nativeSpeech = reader.nativeSpeechSelected(episode, frozen);
        // A newly authored standalone board can live under project settings without an episode snapshot.
        if (!snapshot && (board.STORY?.scenePlaceVersion === 1 || shotVideo().isShotVideo(board))) {
            try {
                snapshot = requireReadyProject(episode).config?.models?.video;
            }
            catch { /* An unconfigured draft remains provisional. */ }
        }
    }
    catch (error) {
        selectionError = error.message;
    }
    const { resolveVideoChoice, videoSlot } = load('../../skills/storyboard/references/production-mode.js');
    const { sceneSpeechRoute } = load('../../skills/_shared/scene-cast.js');
    const { shotCoverageSeconds } = load(structurePath);
    const { suppliedFootage } = load('../../skills/storyboard/references/render-routing.js');
    const stillsOnly = ['no_video', 'stills_only'].includes(String(board.PRODUCTION?.mode));
    const owners = board.STRUCTURE?.scenes;
    if (!Array.isArray(owners) || !Array.isArray(board.SCENES))
        return [];
    // A scene generated in parts is timed one part, one model call, at a time.
    const takes = owners.filter(owner => owner && (only === undefined || owner.no === only)).flatMap(owner => {
        try {
            const grouping = load('../../skills/storyboard/references/shot-groups.js').readGroups(episode, owner.no);
            const units = sceneParts().sceneUnits(board, owner, (board.SCENES ?? []).filter(card => card?.scene === owner.no), grouping);
            if (units.length)
                return units.map(({ key }) => {
                    const view = sceneParts().partView(board, owner.no, key, grouping);
                    return { view, owner: view.STRUCTURE.scenes.find(row => row.no === owner.no), part: key };
                });
        }
        catch { /* Board writes name an invalid part boundary. */ }
        return [{ view: board, owner, part: undefined }];
    });
    return takes.flatMap(({ view: board, owner, part }) => {
        const members = (board.SCENES ?? []).filter(card => card?.scene === owner.no && (!owner.render || !['outro', 'broll'].includes(card.type)));
        const cards = members.filter(card => (!owner.render || !suppliedFootage(card)) && (card.shot?.render?.mode === 'generated_video' ||
            (!stillsOnly && !card.shot?.render?.mode)));
        if (!cards.length || cards.every(card => suppliedFootage(card)))
            return [];
        const shotIds = members.map(card => card.id);
        const fps = owner.videoDirection?.fps ?? 24;
        const durations = members.map(card => shotCoverageSeconds(card, fps));
        const sum = durations.reduce((total, n) => total + (n ?? 0), 0);
        const knownSeconds = Number(sum.toFixed(9));
        const base = { sceneNo: owner.no, ...(part ? { part } : {}), shotIds, knownSeconds };
        const where = 'scene ' + takeKey(owner.no, part);
        if (cards.length !== members.length)
            return [{ ...base, status: 'mixed_media', maxSeconds: null, reason: 'This scene includes footage on a separate edit route.' }];
        let finding;
        try {
            if (selectionError)
                throw new Error(selectionError);
            const choices = cards.map(card => resolveVideoChoice(board.PRODUCTION ?? {}, card, snapshot).selection);
            const selection = choices[0];
            if (choices.some(choice => JSON.stringify(stable(choice)) !== JSON.stringify(stable(selection)))) {
                throw new Error('scene_video_selection_conflict: scene members select different video models or operations');
            }
            const route = sceneSpeechRoute(owner, cards, selection, false);
            const tool = sceneVideoTool(selection, route.operation);
            if (tool === 'astra_genai_scene' && !GENAI_SCENE_MODELS.includes(String(selection.model)))
                throw new Error('scene_mode_model_unsupported: ' + selection.model);
            const video = videoSlot(cards[0]);
            const args = tool ? bindSelection(tool, { fps: owner.videoDirection?.fps ?? video?.fps ?? video?.frameRate ?? fps,
                frameRate: owner.videoDirection?.fps ?? video?.frameRate ?? fps }, selection) : {};
            // Frame-quantized input may add up a few ULPs above an exact legal endpoint.
            const pacing = tool === 'astra_genai_scene' && selection.model === 'minimax-h3' ? owner.videoDirection?.h3Pacing : undefined;
            // Pacing chooses the take's length. It never shortens what the board asks one request to hold.
            const h3 = tool === 'astra_genai_scene' && selection.model === 'minimax-h3';
            const h3Extend = h3 && Boolean(owner.videoDirection?.continuation || cards.some(card => card.visual?.video?.continuation));
            const handle = h3 ? load('../../skills/produce/references/edit-plan.js').exitHandleSeconds(owner.exitTransition) : 0;
            const body = Math.max(pacing?.seconds ?? owner.videoDirection?.durationSeconds ?? 0, sum);
            const requested = h3 && (pacing || handle)
                ? (h3Extend
                    ? genaiExtendFrames(Math.ceil(body * fps - 1e-6) + Math.ceil(handle * fps), true)
                    : genaiSceneFrames(Math.ceil(body * fps - 1e-6) + Math.ceil(handle * fps), selection.model, true)) / fps
                : body;
            const exact = Math.round(requested * fps) / fps;
            const need = Math.abs(requested - exact) <= Number.EPSILON * Math.max(1, requested) * cards.length ? exact : requested;
            const fit = assessVideoDuration(tool ?? '', h3Extend ? { ...args, h3Extend: true } : args, need > 0 ? need : undefined);
            if (fit.status === 'split_required') {
                // The story keeps its scene. Name where part B could start with part A inside one call; the author picks a completed action there.
                let run = 0;
                const starts = durations.flatMap((seconds, i) => {
                    const start = i && run <= fit.maxSeconds && !actionExchanges().exchangeAt(owner, cards, i) ? [shotIds[i] + ' (A ' + Number(run.toFixed(2)) + ' s)'] : [];
                    run += seconds ?? 0;
                    return start;
                });
                finding = { level: 'bad', code: 'scene_duration_exceeded', where,
                    what: 'scene_duration_exceeded: ' + where + ' (' + shotIds.join(', ') + ') needs at least ' + knownSeconds +
                        's' + (handle ? ' plus ' + handle + 's of outgoing picture' : '') + '; ' + (selection.model ?? selection.engine) + ' allows ' + fit.maxSeconds + 's for one request. ' +
                        (part && shotVideo().isShotVideo(board) ? 'One shot is one model call here: shorten it or cut it into two shots at a completed action.'
                            : part ? 'Move its part boundaries or add a part with story_scene parts.'
                                : 'Generate it in parts: give story_scene parts the shot where part B starts, at a completed action, reaction or thought' +
                                    (starts.length ? '. Part A fits one call when B starts at ' + starts.join(', ') + '.' : '.')) };
            }
            if (part && tool === 'astra_genai_scene' && shotVideo().isShotVideo(board)) {
                // A native episode voices every delivery. Any other leaves narration out and may play its speech over the picture.
                const native = h3 && (nativeSpeech || board.STORY?.shotBoundaryVersion === 1);
                const voices = !native && route.external ? [] : [...new Set(cards.flatMap(card => card.narration ?? [])
                        .filter(line => line.tts?.trim() && line.speaker && (native || line.delivery !== 'voiceover')).map(line => line.speaker))];
                const { maxReferencedCharacters } = load('../../skills/_shared/genai-scene-limits.json');
                if (voices.length > maxReferencedCharacters) {
                    const what = 'scene_cast_exceeded: ' + where + ' gives lines to ' + voices.join(', ') + '; ' + selection.model + ' voices at most ' +
                        maxReferencedCharacters + ' speakers in one call, so video_plan refuses it. Split the shot where the speaker changes.';
                    // A shot that is also too long is split once, so both reasons go in the finding that blocks.
                    finding = finding ? { ...finding, what: finding.what + ' ' + what } : { level: 'warn', code: 'scene_cast_exceeded', where, what };
                }
                const quoted = h3 && !finding ? cards.map(card => ({ id: card.id, ...unplacedLettering(card) })).find(row => row.camera.length || cards.length === 1 && row.action.length) : undefined;
                if (quoted) {
                    const words = (list) => list.map(text => '"' + text + '"').join(', ');
                    const notes = [
                        quoted.camera.length && 'camera_quotes_text: ' + quoted.id + ' quotes ' + words(quoted.camera) + ' in its camera direction or landing, and video_plan can read a quotation there as speech. Describe the line or the object without quotation marks. Quote visible words in the action.',
                        cards.length === 1 && quoted.action.length && 'visible_text_undeclared: ' + quoted.id + ' quotes ' + words(quoted.action) + ' in its action or moments, and prompt_write reads that as speech. List words the viewer reads in shot_prompt.visibleText.',
                    ].filter(note => typeof note === 'string');
                    finding = { level: 'warn', code: quoted.camera.length ? 'camera_quotes_text' : 'visible_text_undeclared', where, what: notes.join(' ') };
                }
            }
            let status = fit.status;
            if (fit.status === 'fits') {
                if (!pacing && !owner.videoDirection?.durationSeconds && durations.some(n => n === undefined))
                    status = 'timing_unknown';
                else if (cards.some(card => suppliedFootage(card)))
                    status = 'mixed_media';
                else if (['astra-genai-desktop', LOCAL_DESKTOP_ENGINE].includes(selection.engine))
                    status = 'limits_unknown';
            }
            return [{ ...base, knownSeconds: Number(need.toFixed(9)), engine: selection.engine, model: selection.model, resolution: selection.resolution, fps, tool, status, maxSeconds: fit.maxSeconds, finding }];
        }
        catch (error) {
            const reason = error.message;
            const code = reason.split(':')[0];
            if (['scene_video_selection_conflict', 'scene_video_fps'].includes(code))
                finding = { level: 'bad', code, where, what: reason };
            return [{ ...base, status: 'not_verified', maxSeconds: null, finding, reason }];
        }
    });
}
/** What stops a picture or a stage handoff. A warning on the same rows stays with the board check. */
export function sceneDurationFindings(board, episode, only) {
    return sceneVideoTiming(board, episode, only).flatMap(row => row.finding?.level === 'bad' ? [row.finding] : []);
}
/** The same source coverage and duration grid inform authoring and the executable plan. */
function shotVideoTiming(context, tool, args) {
    const { shot } = context;
    let coverage;
    if (context.sceneDirection) {
        coverage = { requiredSeconds: Number(shot.duration) };
    }
    else if (shot.duration !== undefined) {
        const edit = load(fileURLToPath(new URL('../../skills/produce/references/edit-plan.js', import.meta.url))).preview(context.board, { videoWarningsApproved: true });
        const cards = context.board.SCENES;
        const index = cards.findIndex(card => String(card.id ?? card.shot?.id) === context.shotId);
        const timing = load(fileURLToPath(new URL('../../skills/_shared/video-duration.js', import.meta.url)));
        const planned = edit.find((entry) => entry.card === index);
        // edit.in on a card that plays its clip soundtrack trims the clip it has; a new clip owes no extra head.
        const ownVoice = shot.sound?.audioSource === 'video';
        const owner = context.board.STRUCTURE?.scenes?.find(row => row.no === shot.scene);
        const outputFps = tool === 'astra_genai_scene' ? Number(owner?.videoDirection?.fps ?? args.fps ?? 24) : undefined;
        coverage = timing.shotTiming(shot, { outputFps, edit: ownVoice && planned ? { ...planned, in: 0 } : planned });
    }
    if (args.requiredSeconds !== undefined && (typeof args.requiredSeconds !== 'number' || !Number.isFinite(args.requiredSeconds) || args.requiredSeconds <= 0))
        throw new Error('requiredSeconds must be finite positive seconds');
    const hasNativeSpeech = VIDEO_ADAPTERS[tool]?.voice === 'reference' || usesGeneratedVoice(tool, context.sceneDirection?.dialogueVoice);
    const speech = hasNativeSpeech &&
        shot.narration?.some(line => line.delivery !== 'voiceover')
        ? nativeSpeechTiming(shot, context.board.STORY?.language) : undefined;
    const required = coverage || args.requiredSeconds !== undefined || speech
        ? Math.max(coverage?.requiredSeconds ?? 0, args.requiredSeconds ?? 0, speech?.estimatedSeconds ?? 0) : undefined;
    return { ...assessVideoDuration(tool, args, required), basis: 'planned', coverage,
        ...(speech ? { speech } : {}),
        note: 'Fit of authored source coverage, not measured performance or generated output. Recheck after speech/action timing or generation changes.' };
}
/**
 * Estimate the complete performance before selecting a native-speech duration.
 * Uncalibrated language rates remain estimates; generated dialogue still needs review.
 */
function nativeSpeechTiming(shot, language) {
    const acting = load(fileURLToPath(new URL('../../skills/_shared/scene-acting.js', import.meta.url)));
    let estimatedSeconds, unmeasuredRate = false;
    try {
        estimatedSeconds = acting.planScenePerformance(shot, line => {
            const estimate = acting.estimateSpeech(line.tts, language);
            if (estimate && !estimate.calibrated)
                unmeasuredRate = true;
            return estimate?.seconds ?? null;
        }).durationSeconds;
    }
    catch {
        return undefined;
    }
    // An untimed standalone action or a line with nothing to say leaves the clock open: nothing to compare.
    if (estimatedSeconds === null || !(estimatedSeconds > 0))
        return undefined;
    return { estimatedSeconds, ...(unmeasuredRate ? { speechRate: 'uncalibrated' } : {}) };
}
function nativeSpeechFit(shot, requestedSeconds, limits, language) {
    const timing = nativeSpeechTiming(shot, language);
    if (!timing)
        return undefined;
    const { estimatedSeconds, speechRate } = timing;
    const unmeasuredRate = speechRate === 'uncalibrated';
    let shortest;
    try {
        shortest = load(fileURLToPath(new URL('../../skills/_shared/video-duration.js', import.meta.url))).minimumDuration(estimatedSeconds, limits);
    }
    catch {
        return undefined;
    }
    const round = (n) => Math.round(n * 100) / 100;
    const excessSeconds = round(requestedSeconds - estimatedSeconds);
    const request = shortest.numFrames !== undefined ? `numFrames ${shortest.numFrames}` : `durationSeconds ${shortest.durationSeconds}`;
    // Only the Korean rate was fitted on measured clips: another language's shortest request is a guess to check against a made clip.
    return { estimatedSeconds, ...(unmeasuredRate ? { speechRate: 'uncalibrated' } : {}), requestedSeconds: round(requestedSeconds), excessSeconds,
        shortestRequest: { ...(shortest.numFrames !== undefined ? { numFrames: shortest.numFrames } : { durationSeconds: shortest.durationSeconds }), seconds: round(shortest.requestedSeconds) },
        ...(excessSeconds > SPEECH_SLACK_SECONDS && shortest.requestedSeconds < requestedSeconds - 1e-6 ? {
            warning: `The request runs ${round(requestedSeconds)}s; the lines and timed actions need about ${estimatedSeconds}s. The model plays the other ${excessSeconds}s as silent acting, usually before the line. ` +
                `${request} (${round(shortest.requestedSeconds)}s) covers them. A pause the story needs belongs in the performance as a timed action or the line's leadInSeconds/tailOutSeconds.` +
                (unmeasuredRate ? ' The speaking rate for this language is not measured on made clips: time the line on one clip before shortening the others.' : '')
        } : {}) };
}
/** Slack a line keeps: under this the measured clips opened on the line; from 2 s they opened on 1.4 s of silence. */
const SPEECH_SLACK_SECONDS = 0.5;
/** No generation, image preparation, prompt or credentials needed to inspect shot limits. */
export function readShotVideoTiming(episode, shotId) {
    const context = routingContext(episode, shotId, undefined, true);
    requireSupportedSelection(context.selection);
    const video = context.shot.visual?.video ?? {};
    // Timing reads the adapter the scene will be planned for, so a GenAI shot is measured on the scene-mode grid.
    const tool = sceneVideoTool(context.selection);
    const args = tool ? bindSelection(tool, video, context.selection) : video;
    return { shotId, selection: context.selection, source: context.source,
        ...shotVideoTiming(context, tool ?? 'unresolved', args) };
}
function stable(value) {
    if (Array.isArray(value))
        return value.map(stable);
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)]));
    return value;
}
const hash = (value) => createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
const idSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
export const videoPlanSchema = z.object({ episode: z.string().min(1), sceneNo: z.number().int().positive(), requestId: idSchema,
    part: idSchema.optional().describe('A scene part letter, an applied H3 pair key, or an unpaired shot ID.'),
    purpose: z.enum(['draft', 'final', 'revision']).optional(),
    basedOnRequestId: idSchema.optional(), basedOnPlanId: z.string().regex(/^[a-f0-9]{64}$/).optional(), changeNote: z.string().min(1).max(1000).optional(),
    maxCostUsd: z.number().nonnegative().finite().optional(),
    wholeScene: z.literal(true).optional(),
    prompt: z.string().optional(),
    engine: z.string().min(1).optional(), model: z.string().min(1).optional(),
    operation: z.string().optional(), tool: z.string().optional(), args: z.record(z.unknown()).default({}) }).strict();
export const videoExecuteSchema = z.object({ episode: z.string().min(1), planId: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
function within(root, file) {
    const relative = path.relative(root, file);
    return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}
function canonical(file) {
    if (fs.existsSync(file))
        return fs.realpathSync(file);
    const parent = path.dirname(file);
    if (parent === file)
        throw new Error('Cannot resolve path');
    return path.join(canonical(parent), path.basename(file));
}
function episodeOutputPath(episode, outputPath) {
    const output = canonical(path.resolve(episode, outputPath));
    if (!within(episode, output))
        throw new Error('Video output must stay inside the selected episode');
    return output;
}
function inputFiles(args, episode, pictures) {
    const files = {};
    const visit = (value, key, refType) => {
        if (Array.isArray(value))
            return value.map(v => visit(v, key.endsWith('Paths') ? key.slice(0, -1) : key));
        if (value && typeof value === 'object') {
            const obj = value;
            const typeTag = typeof obj.type === 'string' && ['image', 'video', 'audio'].includes(obj.type) ? obj.type : undefined;
            return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, visit(v, k, typeTag)]));
        }
        const isFileKey = (key.endsWith('Path') && key !== 'outputPath') || (key === 'path' && refType !== undefined);
        if (typeof value === 'string' && isFileKey) {
            const absolute = fs.realpathSync(path.resolve(episode, value));
            if (!fs.statSync(absolute).isFile())
                throw new Error('Input is not a regular file: ' + key);
            const bytes = fs.readFileSync(absolute);
            const isImg = key === 'imagePath' || (key === 'path' && refType === 'image');
            if (pictures && isImg) {
                // Use the same bytes for the advisory dimensions and the signed digest.
                // An unrecognized header must not change which files the adapter accepts.
                try {
                    pictures.set(absolute, imageMetadata(bytes));
                }
                catch (error) {
                    if (!(error instanceof Error && error.message.startsWith('image_invalid:')))
                        throw error;
                    pictures.delete(absolute);
                }
            }
            const image = isImg ? pictures?.get(absolute) : undefined;
            files[absolute] = image?.sha256 ?? createHash('sha256').update(bytes).digest('hex');
            return absolute;
        }
        return value;
    };
    Object.assign(args, visit(args, ''));
    return files;
}
/** Keep retired deployments out of new plans, including indirect selections through the host. */
function requireSupportedSelection(selection) {
    if ((selection.engine === 'gemini-omni' && selection.model !== OMNI_MODEL) ||
        (selection.engine === 'host' && selection.model?.startsWith('gemini-omni-')))
        throw new Error('video_engine_unsupported: select gemini-omni with ' + OMNI_MODEL);
    if (selection.engine === 'host' && selection.model?.startsWith('veo-'))
        throw new Error('model_selection_mismatch: Google Cloud Veo requires the veo engine');
    if (selection.engine === 'veo' && !Object.hasOwn(HOSTED_VIDEO_ROUTES.veo_img2video.modelConstraints, selection.model ?? ''))
        throw new Error('video_engine_unsupported: select a current Google Cloud Veo model from video_catalog. Gemini Developer API Veo previews are retired.');
    if (selection.engine === 'muse') {
        const model = selection.model ?? MUSE_DEFAULT_MODEL;
        if (!Object.hasOwn(MUSE_CONSTRAINTS, model))
            throw new Error(`video_engine_unsupported: unknown Meta Muse model "${model}"; choose a model from video_catalog`);
        const spec = MUSE_CONSTRAINTS[model];
        if (selection.resolution && !spec.resolutions.includes(selection.resolution))
            throw new Error(`video_engine_unsupported: ${model} supports resolutions ${spec.resolutions.join(', ')}, not ${selection.resolution}`);
    }
    if (selection.engine === 'wan') {
        const model = selection.model ?? WAN_DEFAULT_MODEL;
        if (!Object.hasOwn(WAN_CONSTRAINTS, model))
            throw new Error(`video_engine_unsupported: unknown Wan model "${model}"; choose a model from video_catalog`);
        const spec = WAN_CONSTRAINTS[model];
        if (selection.resolution && !spec.resolutions.includes(selection.resolution))
            throw new Error(`video_engine_unsupported: ${model} supports resolutions ${spec.resolutions.join(', ')}, not ${selection.resolution}`);
    }
    if (selection.engine === 'kling') {
        const model = selection.model ?? KLING_DEFAULT_MODEL;
        if (!Object.hasOwn(KLING_CONSTRAINTS, model))
            throw new Error(`video_engine_unsupported: unknown Kling model "${model}"; choose a model from video_catalog`);
        const spec = KLING_CONSTRAINTS[model];
        if (selection.resolution && !spec.resolutions.includes(selection.resolution))
            throw new Error(`video_engine_unsupported: ${model} supports resolutions ${spec.resolutions.join(', ')}, not ${selection.resolution}`);
    }
    const retired = selection.engine !== 'host' && !Object.values(VIDEO_ADAPTERS).some(a => a.engine === selection.engine) ||
        selection.engine === 'seedance' && Boolean(selection.model) && !Object.hasOwn(SEEDANCE_MODEL_SPECS, selection.model);
    if (retired)
        throw new Error(`video_engine_unsupported: ${selection.engine}${selection.model ? ' ' + selection.model : ''} cannot keep a character's voice ` +
            'and is no longer supported; choose a video model again with project_manage (existing clips stay reusable)');
}
function bindSelection(tool, input, selection) {
    const adapter = VIDEO_ADAPTERS[tool];
    if (!adapter || adapter.engine !== selection.engine)
        throw new Error('model_selection_mismatch: tool does not match selected engine');
    const local = localVideoStrategy(tool);
    if (local && selection.model && !local.acceptsModel(selection.model))
        throw new Error('model_selection_mismatch: model does not match video adapter');
    const args = { ...input };
    if (tool === 'astra_audio2video') {
        if (args.maxAttempts !== undefined && args.maxAttempts !== 1)
            throw new Error('Managed ASTRA audio permits one submission per request; reconcile it before creating another attempt');
        args.maxAttempts = 1;
    }
    if (selection.model && tool !== 'astra_genai_msr') {
        if (args.model !== undefined && args.model !== selection.model)
            throw new Error('model_selection_mismatch: model differs from saved selection');
        args.model = selection.model;
    }
    if (selection.resolution && selection.engine === 'astra-genai-desktop' && ['astra_genai_desktop_extend', 'astra_genai_desktop_retake'].includes(tool)) {
        const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
        if (match) {
            const target = { width: Number(match[1]), height: Number(match[2]) };
            if (args.targetResolution !== undefined && JSON.stringify(args.targetResolution) !== JSON.stringify(target))
                throw new Error('model_selection_mismatch: targetResolution');
            args.targetResolution = target;
        }
    }
    else if (selection.resolution && tool !== 'astra_video_retake' && tool !== 'kling_draft_upgrade') {
        if (tool === 'astra_genai_msr' || ['astra', 'mlx'].includes(selection.engine)) {
            const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
            if (!match)
                throw new Error('Local selection resolution must be WIDTHxHEIGHT');
            for (const [key, n] of [['width', Number(match[1])], ['height', Number(match[2])]]) {
                if (args[key] !== undefined && args[key] !== n)
                    throw new Error('model_selection_mismatch: dimensions');
                args[key] = n;
            }
        }
        else {
            // Preserve the selected size; historical v2 presets can be invalid on the live backend.
            const resolution = selection.engine === 'astra-genai' ? genaiV2Resolution(selection.resolution) : selection.resolution;
            if (args.resolution !== undefined && args.resolution !== resolution)
                throw new Error(`model_selection_mismatch: resolution (expected ${resolution})`);
            args.resolution = resolution;
        }
    }
    return args;
}
export function checkVideoEnvironment(tool) {
    const gate = resolveToolGate(tool, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
    if (!gate.enabled)
        throw new Error('video_tool_disabled: ' + gate.reason);
    const engine = VIDEO_ADAPTERS[tool]?.engine;
    const ready = HOSTED_VIDEO_ROUTES[tool] ? HOSTED_VIDEO_ROUTES[tool].configured() : engine === 'seedance' ? Boolean(config.arkApiKey) : engine === 'astra' ? Boolean(config.astraVideoApiKey) :
        engine === 'astra-genai-desktop' ? Boolean(desktopGatewayKey()) : engine === 'astra-genai' ? Boolean(config.astraGenaiApiKey) :
            engine === 'minimax' ? Boolean(config.minimaxApiKey) : engine === 'heygen' ? Boolean(config.heygenApiKey) : engine === 'mlx' && mlxServeConfigured();
    if (!ready)
        throw new Error('video_provider_unconfigured: ' + engine);
}
/** Two concurrent candidates for an unchanged scene must describe the same performance. */
function recordScenePrompt(plan) {
    if (!plan.sceneNo)
        return;
    const changedReferencePrompt = plan.voiceContinuity?.strategy === 'reference_voice' &&
        ['astra_genai_scene', 'astra_genai_img2video', 'astra_genai_msr', 'seedance_reference'].includes(plan.tool);
    // Keep archived locks intact. All candidates compiled with this version still share one lock.
    const h3Scene = plan.tool === 'astra_genai_scene' && plan.selection.model === 'minimax-h3';
    const promptVersion = plan.selection.model === 'minimax-h3' && plan.voiceContinuity ? '.voice-v2'
        : changedReferencePrompt ? '.reference-voice-v2' : '';
    const actionCutVersion = h3Scene && plan.authoredPrompt === undefined && plan.actionReferenceCoverage?.exchanges?.length ? '.action-cut-v1' : '';
    // Previous H3 prompts could omit the bound camera marks on the same board revision.
    const cameraBound = plan.requiredPictures?.some(row => row.role.startsWith('camera-'));
    const framingVersion = h3Scene ? (cameraBound ? '.h3-framing-v3' : '.h3-framing-v2') : '';
    const guideVersion = h3Scene && plan.requiredPictures?.some(row => row.role.startsWith('guide-')) ? '.change-stills-v1' : '';
    // A shot's own H3 call stopped sending the scene's axis and continuity on 2026-12-25.
    const shotRules = h3Scene && plan.authoredPrompt === undefined && plan.part && plan.shotIds?.length === 1 ? '.shot-rules-v1' : '';
    const extendVersion = h3Scene && (plan.args.extendReceiptPath || plan.args.extendGenerationId) ? '.extend-v1' : '';
    const revision = plan.contextRevision + guideVersion + promptVersion + (h3Scene ? (plan.h3BackgroundMusic ? '.h3-music-on-v5' : '.h3-music-off-v5') : '') + '.camera-path-v1.reference-roles-v1.cast-v1' + actionCutVersion + framingVersion + shotRules + extendVersion;
    const file = path.join(plan.episode, '.work/video-routing/scene-prompts', takeKey(plan.sceneNo, plan.part), revision);
    const digest = hash(plan.args.prompt);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.' + randomUUID();
    try {
        fs.writeFileSync(tmp, digest, { flag: 'wx', mode: 0o600 });
        try {
            fs.linkSync(tmp, file);
        }
        catch (err) {
            if (err.code !== 'EEXIST')
                throw err;
            if (fs.readFileSync(file, 'utf8') !== digest)
                throw new Error('scene_prompt_mismatch: this storyboard scene already has a different prompt. Save all shot directions in one production prompt.');
        }
    }
    finally {
        fs.rmSync(tmp, { force: true });
    }
}
function planManifest(plan) {
    const { revisionComparisonUnavailable: _unavailable, revisionComparison: _comparison, promptProfile: _profile, promptGuidance: _guidance, promptSlots: _slots, promptTemplate: _template, promptHeader: _header, sceneValidation: _validation, h3Validation: _h3Validation, ...manifest } = plan;
    return manifest;
}
/** Sign the provider's answer. Only the named key enters the manifest, whatever else an adapter returns. */
function withEvidence(plan, { higgsfieldQuote }) {
    const { id: _id, ...body } = planManifest(plan);
    return { ...plan, higgsfieldQuote, id: hash({ ...body, higgsfieldQuote }) };
}
function saveVideoPlan(plan) {
    lifecycleOf(plan)?.quoted?.evidence(plan);
    recordScenePrompt(plan);
    const file = path.join(plan.episode, '.work/video-routing/plans', plan.id + '.json');
    if (!fs.existsSync(file)) {
        // The profile describes the presentation. The signed manifest already covers the rendered wire prompt.
        atomicJson(file, planManifest(plan));
    }
    fs.rmSync(blockedPlanFile(plan.episode, plan.requestId), { force: true });
    refreshVideoReview(plan.episode);
    return plan;
}
function planOutputContract(plan) {
    const operation = plan.tool === 'astra_genai_scene' ? 'scene'
        : plan.tool === 'astra_genai_reference' ? 'reference'
            : plan.tool === 'astra_genai_msr' ? 'msr'
                : plan.tool === 'astra_genai_text2video' ? 'text-to-video'
                    : plan.tool === 'astra_genai_img2video' ? 'image-to-video' : '';
    return msrOutputContract(operation, plan.args);
}
/** Advisory audio evidence is local. Never reopen a completed job to retry a measurement. */
function recordVoiceCheck(plan) {
    const remoteH3 = ['astra_genai_scene', 'astra_genai_reference'].includes(plan.tool) && plan.selection.model === 'minimax-h3';
    const strategy = plan.voiceContinuity?.strategy ?? (VIDEO_ADAPTERS[plan.tool]?.voice === 'supplied' ? 'supplied_audio' : undefined);
    if (!remoteH3 && (!strategy || strategy === 'external_tts'))
        return { status: 'not_applicable' };
    try {
        const target = path.resolve(String(plan.args.outputPath), String(plan.args.filename));
        const evidenceFile = path.join(plan.episode, '.work/video-routing/voice-checks', plan.id + '.json');
        const deliveredSha256 = mediaHash(target);
        if (strategy === 'supplied_audio' || strategy === 'model_generated') {
            const source = typeof plan.args.audioPath === 'string' ? plan.args.audioPath : undefined;
            const sourceSha256 = source && plan.inputs[source];
            let measurement = { status: 'listening_required' };
            if (strategy === 'model_generated') {
                const signal = load('../../skills/_shared/audio-signal.js').inspect(target).status;
                if (signal !== 'signal')
                    measurement = { status: signal === 'missing' ? 'missing_soundtrack' : 'silent_soundtrack' };
            }
            else {
                measurement = { status: 'unmeasured', reason: 'Signed conditioning audio unavailable' };
                try {
                    if (source && sourceSha256 && mediaHash(source) === sourceSha256)
                        measurement = compareSuppliedTrack(target, source, Number(plan.args.audioStartTime ?? 0), typeof plan.args.audioMaxDuration === 'number' ? plan.args.audioMaxDuration : undefined);
                }
                catch {
                    measurement = { status: 'unmeasured', reason: 'Conditioning or delivered audio could not be read' };
                }
            }
            const evidence = { version: 1, planId: plan.id, requestId: plan.requestId, strategy, sourceSha256,
                delivered: { sha256: deliveredSha256, ...measurement }, review: 'not_reviewed' };
            atomicJson(evidenceFile, evidence);
            return evidence;
        }
        const references = remoteH3
            ? genaiSceneSchema.parse(plan.args).cast.filter(c => c.voicePath).map((c, i) => ({ speaker: c.id, audioIndex: i + 1, path: c.voicePath, sha256: plan.inputs[c.voicePath] || '' }))
            : (plan.voiceContinuity?.speakers ?? []).flatMap(s => s.audioIndex && s.reference ? [{ ...s.reference, speaker: s.speaker, audioIndex: s.audioIndex }] : []);
        if (!references.length)
            return { status: 'no_voice_references' };
        let nativePath;
        const receiptFile = remoteH3 ? target + '.astra-genai.json' : plan.mlxDeployment ? fasth3Files(plan).receipt : undefined;
        if (receiptFile) {
            const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
            if (receipt.sha256 !== deliveredSha256)
                throw new Error('Delivery changed');
            const native = remoteH3 ? target + '.native.mp4' : fasth3Files(plan).raw;
            if (receipt.nativePath && receipt.nativePath !== target) {
                if (receipt.nativePath !== native || mediaHash(native) !== receipt.nativeSha256)
                    throw new Error('Native file changed');
                nativePath = native;
            }
        }
        const referenceHashes = references.map(r => ({ speaker: r.speaker, sha256: r.sha256 }));
        const nativeHash = nativePath ? mediaHash(nativePath) : undefined;
        if (fs.existsSync(evidenceFile) && references.every(r => mediaHash(r.path) === r.sha256)) {
            try {
                const cached = JSON.parse(fs.readFileSync(evidenceFile, 'utf8'));
                if (cached.version === 1 && cached.planId === plan.id && cached.requestId === plan.requestId &&
                    JSON.stringify(cached.referenceHashes) === JSON.stringify(referenceHashes) && cached.delivered?.sha256 === deliveredSha256 &&
                    cached.native?.sha256 === nativeHash && [cached.delivered, cached.native].filter(Boolean).every(track => ['no_full_sample_match', 'possible_reference_replay'].includes(track.status) && !track.unresolved?.length))
                    return cached;
            }
            catch { /* Regenerate unreadable diagnostic metadata locally. */ }
        }
        const delivered = checkVoiceReplay(target, references);
        const native = nativePath ? { sha256: nativeHash, ...checkVoiceReplay(nativePath, references) } : undefined;
        const evidence = { version: 1, planId: plan.id, requestId: plan.requestId, referenceHashes,
            delivered: { sha256: deliveredSha256, ...delivered }, ...(native ? { native } : {}), review: 'not_reviewed' };
        atomicJson(evidenceFile, evidence);
        return evidence;
    }
    catch {
        return { status: 'unmeasured' };
    }
}
async function checkCompletedMedia(plan, jobId) {
    const lifecycle = lifecycleOf(plan);
    if (lifecycle) {
        // The stored job, as read back, is a VideoJob.
        const job = await videoStatus({ episode: plan.episode, requestId: plan.requestId });
        return lifecycle.verify(plan, job);
    }
    if (plan.selection.engine === 'gemini-omni' && jobId) {
        const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        const job = await videoStatus({ episode: plan.episode, requestId: plan.requestId });
        const result = job.result?.content[0];
        const receipt = result?.type === 'text' ? JSON.parse(result.text) : undefined;
        if (receipt?.providerId !== jobId || receipt?.meta?.sha256 !== mediaHash(target))
            throw new Error('video_output_unverified: refresh the existing Gemini Omni interaction');
        await verifyOmniVideo(target);
        return;
    }
    if (plan.selection.engine === 'seedance' && jobId) {
        const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        try {
            await verifySeedanceVideo(target);
        }
        catch {
            throw new Error('video_output_unverified: run video_status with action refresh to recover the existing Seedance job');
        }
        return;
    }
    if (plan.selection.engine === 'muse' && jobId) {
        const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        const job = await videoStatus({ episode: plan.episode, requestId: plan.requestId });
        const result = job.result?.content[0];
        const receipt = result?.type === 'text' ? JSON.parse(result.text) : undefined;
        const expectedSha = receipt?.meta?.outputSha256 ?? receipt?.meta?.sha256;
        if (receipt?.providerId !== jobId || !expectedSha || expectedSha !== mediaHash(target))
            throw new Error('video_output_unverified: run video_status with action refresh to recover the existing Meta Muse job');
        const spec = museModelSpec(String(plan.args.model ?? MUSE_DEFAULT_MODEL));
        const expectedSize = plan.musePrepared?.targetSize
            ?? spec.sizesByResolution[String(plan.args.resolution ?? spec.defaultResolution)]?.[String(plan.args.ratio ?? spec.defaultRatio)]
            ?? '1280x720';
        const expectedDuration = plan.musePrepared?.durationSeconds ?? Number(plan.args.durationSeconds ?? spec.defaultDurationSeconds);
        await verifyMuseVideo(target, { size: expectedSize, durationSeconds: expectedDuration, fps: spec.fps, nativeAudio: spec.nativeAudio });
        return;
    }
    if (plan.selection.engine === 'wan' && jobId) {
        const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        const job = await videoStatus({ episode: plan.episode, requestId: plan.requestId });
        const result = job.result?.content[0];
        const receipt = result?.type === 'text' ? JSON.parse(result.text) : undefined;
        const expectedSha = receipt?.meta?.outputSha256 ?? receipt?.meta?.sha256;
        if (receipt?.providerId !== jobId || !expectedSha || expectedSha !== mediaHash(target))
            throw new Error('video_output_unverified: run video_status with action refresh to recover the existing HappyWan job');
        const expectedDuration = plan.wanPrepared?.durationSeconds ?? Number(plan.args.durationSeconds ?? wanModelSpec(String(plan.args.model ?? WAN_DEFAULT_MODEL)).defaultDurationSeconds);
        await verifyWanVideo(target, { durationSeconds: expectedDuration, requireAudio: plan.args.generateAudio !== false });
        return;
    }
    if (plan.selection.engine === 'kling' && jobId) {
        const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        const job = await videoStatus({ episode: plan.episode, requestId: plan.requestId });
        const result = job.result?.content[0];
        const receipt = result?.type === 'text' ? JSON.parse(result.text) : undefined;
        const expectedSha = receipt?.meta?.outputSha256 ?? receipt?.meta?.sha256;
        if (receipt?.providerId !== jobId || !expectedSha || expectedSha !== mediaHash(target))
            throw new Error('video_output_unverified: run video_status with action refresh to recover the existing Kling job');
        const expectedDuration = plan.klingPrepared?.durationSeconds ?? Number(plan.args.durationSeconds ?? klingModelSpec(String(plan.args.model ?? KLING_DEFAULT_MODEL)).defaultDurationSeconds);
        const requireAudio = Boolean(plan.authoredTurns?.length);
        await verifyKlingVideo(target, { durationSeconds: expectedDuration, requireAudio });
        return;
    }
    const expected = planOutputContract(plan);
    if (!expected)
        return;
    const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
    const result = await getGenaiVideoStatus({ receiptPath: target + '.astra-genai.json', download: true }, expected, { target, jobId });
    if (!result.downloaded)
        throw new Error('Completed video has no verified local output');
}
/** Compile a planned GenAI scene (or H3 extend) with `POST /v1/generations/validate`. Its files are uploaded for the check; nothing renders
 * and nothing is metered. A scene the gateway numbers, times or cuts differently from the plan is refused here. */
async function validateGenaiScenePlan(plan) {
    const args = genaiSceneSchema.parse(plan.args);
    const isExtend = Boolean(args.extendReceiptPath || args.extendGenerationId);
    if (isExtend)
        await assertH3ExtendAvailable();
    const extendParent = args.extendReceiptPath ? resolveH3ExtendParent(args.extendReceiptPath) : undefined;
    const body = await prepareGenaiSources(localGenaiSceneBody(args));
    return checkSceneValidation(args, await requestGenai('POST', GENERATIONS_ROUTE + '/validate', body, 120_000), isExtend ? { generationId: extendParent?.generationId ?? args.extendGenerationId, width: extendParent?.width, height: extendParent?.height } : undefined);
}
async function validateGenaiH3Plan(plan) {
    const operation = plan.tool === 'astra_genai_reference' ? 'reference'
        : plan.tool === 'astra_genai_text2video' ? 'text-to-video' : 'image-to-video';
    const parsed = operation === 'reference' ? genaiReferenceSchema.parse(plan.args)
        : operation === 'text-to-video' ? genaiTextToVideoSchema.parse(plan.args)
            : genaiImageToVideoSchema.parse(plan.args);
    return (await prepareAndValidateGenaiH3(operation, parsed)).validation;
}
function requireSpeechSignal(file, code) {
    const signal = load('../../skills/_shared/audio-signal.js').inspect(file);
    if (signal.status !== 'signal')
        throw new Error(code + ': audible speech is required in ' + path.basename(file));
    return signal.duration;
}
function verifyDistinctSamples(samples) {
    const owners = new Map();
    const seen = new Map();
    for (const { path: file, speaker } of samples) {
        if (seen.has(file)) {
            if (seen.get(file) !== speaker)
                throw new Error('scene_speech_references: different characters need distinct decoded voice samples');
            continue;
        }
        seen.set(file, speaker);
        requireSpeechSignal(file, 'scene_speech_references');
        const digest = load('../../skills/_shared/audio-signal.js').decodedAudioHash(file);
        if (owners.has(digest) && owners.get(digest) !== speaker)
            throw new Error('scene_speech_references: different characters need distinct decoded voice samples');
        owners.set(digest, speaker);
    }
}
export function assertSpeechRenderCapacity(tool, model, scene, cards, route, generateAudio) {
    load('../../skills/_shared/scene-cast.js').assertRenderVoiceCapacity({ tool, model, scene, cards, route,
        generateAudio, limit: voiceReferenceLimit(tool, model) });
}
/** Select existing production pictures for this call without changing the authored board. */
function applyActionReferences(context, saved, sceneNo) {
    const direction = context.sceneDirection;
    const card = saved.SCENES?.find(c => c.id === context.shotIds?.[0]);
    const shotCont = card?.visual?.video?.continuation;
    if (!direction || direction.sourceVideoPath || direction.continuation || shotCont || direction.actionGuides ||
        !shotComposition().composed(saved) || context.shotIds?.length !== 1)
        return;
    const owner = saved.STRUCTURE?.scenes.find(s => s.no === sceneNo);
    if (!card || !owner || card.videoDirection?.actionGuides)
        return;
    const changes = new Set(shotComposition().phases(owner, card).filter(p => p.phase === 'change').map(p => p.momentId));
    const { engine, model } = context.selection;
    if (engine === 'astra-genai' && model === 'minimax-h3') {
        if (saved.STORY.actionPolicyVersion !== 1)
            return;
        if (!changes.size && !card.moments?.some(m => m.pictureNeed === 'required' && m.referenceUse !== 'pose'))
            return;
        const guides = (card.visual?.guideFrames ?? []).filter(g => !('derived' in g && g.derived && g.cameraAnchor === 'end'));
        const actionGuides = guides.flatMap((g, i) => {
            const use = g.triggers.includes('opening') || g.cameraAnchor || g.momentIds?.some(id => changes.has(id) || card.moments?.some(m => m.id === id && m.pictureNeed === 'required' && m.referenceUse !== 'pose'));
            if (!use)
                return [];
            // An author can also name a different guide or moment "guide-N".
            const slot = 'guide-' + (i + 1);
            const collision = guides.some((other, j) => j !== i &&
                (other.id === slot || other.momentIds?.includes(slot) || other.path === slot));
            const file = i === 0 ? card.referenceImage ?? g.path : g.path;
            return [collision && file ? file : slot];
        });
        if (actionGuides.length > 1)
            context.sceneDirection = { ...direction, actionGuides };
        return;
    }
    if (!changes.size || model === 'kling-4.5-preview' || !['higgsfield', 'wan', 'seedance', 'muse', 'kling'].includes(engine) ||
        direction.motionReferencePaths?.length)
        return;
    throw new Error('cuboid_motion_required: render the approved Blender cuboid track for ' + card.id +
        ' and attach motion/' + card.id + '-cuboid.mp4 in storyboard_shot shots[].motionReferencePaths before planning.');
}
function resolvePlanContext(input, proposal) {
    assertNoPostLipSync(input);
    if (['shots', 'shotIds', 'prompts'].some(key => Object.hasOwn(input.args, key)))
        throw new Error('scene_split_required: video_plan takes one complete authored scene with every shot in its original order.');
    requireReadyProject(input.episode, { allowVideoSnapshot: true });
    // A micro dolly's second composition is cropped from its shot picture here, so every adapter below binds it like a drawn anchor.
    const context = routingContext(input.episode, undefined, input.sceneNo, false, input.part, !proposal, proposal);
    const saved = context.storedBoard;
    if (!proposal)
        requirePromptHandoff(input.episode, saved, context.shotIds);
    applyActionReferences(context, saved, input.sceneNo);
    const guided = saved.SCENES?.some(card => context.shotIds?.includes(card.id) && card.videoDirection?.actionGuides);
    if ((guided || context.sceneDirection?.actionGuides) && (!shotComposition().composed(saved) ||
        context.shotIds?.length !== 1 || context.selection.engine !== 'astra-genai' ||
        context.selection.model !== 'minimax-h3' || !context.sceneDirection?.actionGuides))
        throw new Error('action_guides_scope: select one continuous gateway H3 shot or clear actionGuides before changing routes.');
    const selected = (saved.SCENES ?? []).filter(c => c.scene === input.sceneNo && (!context.shotIds?.length || context.shotIds.includes(c.id)));
    requireDirection(saved, selected);
    requireActingDirections(selected);
    if (shotComposition().composed(context.board)) {
        const board = context.storedBoard;
        const timings = sceneVideoTiming(board, input.episode);
        for (const id of context.shotIds ?? [])
            checkShotRun(board, input.sceneNo, id, timings);
        verifyMomentPictures(context, board, input.sceneNo);
    }
    const geography = load(structurePath).sceneGeography(context.board, input.sceneNo);
    if (geography.findings.length)
        throw new Error(geography.findings[0].what);
    assertSceneMembers(context, context);
    requireSupportedSelection(context.selection);
    assertSelection('video', context.selection, input);
    const structure = load(structurePath);
    const gaps = structure.imageGaps(context.board, input.sceneNo, file => {
        try {
            readImageMetadata(path.resolve(context.episode, 'storyboard', file));
            return true;
        }
        catch {
            return false;
        }
    });
    if (gaps.length)
        throw new Error('shot_image_required: attach every shot image before video_plan — ' + gaps.join('; '));
    const isH3 = context.selection.engine === 'astra-genai' && context.selection.model === 'minimax-h3';
    const explicitH3Operation = isH3 && input.tool !== 'astra_genai_scene' && input.operation !== 'scene'
        ? (input.operation && H3_DIRECT_OPERATIONS.has(input.operation) ? input.operation
            : input.tool && H3_DIRECT_TOOLS.has(input.tool) ? VIDEO_ADAPTERS[input.tool].operation
                : undefined)
        : undefined;
    if (input.tool && VIDEO_ADAPTERS[input.tool]?.engine !== context.selection.engine)
        throw new Error('model_selection_mismatch: tool does not match selected engine');
    if (input.tool && input.operation && input.tool !== sceneVideoTool(context.selection, input.operation, Boolean(explicitH3Operation)))
        throw new Error('Tool and operation disagree');
    if (input.tool === 'muse_audio2video' || context.selection.engine === 'muse' && (input.operation === 'audio' || context.speechRoute?.operation === 'audio'))
        throw new Error('muse_audio2video_episode_forbidden: episode speech must use native muse_reference or muse_extend, never supplied audio copying');
    if ((input.tool === 'wan_extend' || (context.selection.engine === 'wan' && input.operation === 'extend')) && (context.speechRoute?.speakers?.length ?? 0) > 0)
        throw new Error('wan_extend_speech_unsupported: HappyWan extend-video has no voice/audio inputs; use wan_reference for spoken cuts');
    if ((input.tool === 'wan_edit' || (context.selection.engine === 'wan' && input.operation === 'edit')) && (context.speechRoute?.speakers?.length ?? 0) > 0)
        throw new Error('wan_edit_speech_unsupported: episode speech must use wan_reference; wan_edit is for non-speaking V2V edits or standalone use');
    if ((input.tool === 'wan_img2video' || input.tool === 'wan_text2video' || (context.selection.engine === 'wan' && (input.operation === 'image' || input.operation === 'text'))) && (context.speechRoute?.speakers?.length ?? 0) > 0)
        throw new Error(`voice_lane_required: HappyWan ${input.tool === 'wan_text2video' || input.operation === 'text' ? 'text' : 'image'}-to-video has no character voice input; select wan_reference (or omit operation) for spoken cuts`);
    const route = context.speechRoute;
    if (explicitH3Operation) {
        if (route.mode === 'conditioned' || context.sceneDirection?.audio)
            throw new Error('scene_mode_audio_unsupported: MiniMax H3 renders its own soundtrack and takes no supplied track; keep the recording for assembly or choose another engine');
        if (route.speakers.length > 0 && explicitH3Operation !== 'reference')
            throw new Error(`voice_lane_required: MiniMax H3 ${explicitH3Operation}-to-video has no character voice input; select astra_genai_reference or astra_genai_scene for spoken cuts`);
    }
    // A scene on the GenAI engine is one scene-mode request (user directive 2026-11-25), unless minimax-h3 explicitly selects text/image/reference.
    const sceneTool = explicitH3Operation ? undefined : sceneRouteTool(context.selection.engine);
    if (sceneTool) {
        if (input.tool && input.tool !== sceneTool)
            throw new Error('scene_render_selection: GenAI scenes are planned for ' + sceneTool);
        if (input.operation && !['image', 'reference'].includes(input.operation))
            throw new Error('scene_speech_route: a GenAI scene is one scene-mode request from its opening image and cast; ' + input.operation + ' is not planned');
        if (!GENAI_SCENE_MODELS.includes(String(context.selection.model)))
            throw new Error('scene_mode_model_unsupported: GenAI scene mode runs ' + GENAI_SCENE_MODELS.join(', ') + '; ' + context.selection.model + ' scenes are not planned');
        if (route.mode === 'conditioned' || context.sceneDirection?.audio)
            throw new Error('scene_mode_audio_unsupported: GenAI scene mode renders its own soundtrack and takes no supplied track; keep the recording for assembly or choose another engine');
    }
    const tool = explicitH3Operation
        ? selectedVideoTool(context.selection, explicitH3Operation)
        : sceneTool ? (context.selection.model === 'minimax-h3' ? sceneTool : 'astra_genai_img2video')
            : selectedVideoTool(context.selection, route.operation);
    if (!tool || (!sceneTool && !explicitH3Operation) && (input.tool && input.tool !== tool || input.operation && input.operation !== route.operation))
        throw new Error('scene_speech_route: scene ' + input.sceneNo + ' requires ' + route.operation +
            ' for ' + route.speakers.length + ' speaking characters on ' + context.selection.engine);
    const adapter = VIDEO_ADAPTERS[tool];
    if (tool === 'astra_genai_msr' && context.selection.model !== 'ltx-2.5-22b-distilled')
        throw new Error('scene_speech_references: MSR requires the distilled LTX model');
    const track = context.sceneDirection?.audio;
    if (route.mode === 'conditioned') {
        if (adapter.voice !== 'supplied' || !track || track.mode === 'mix')
            throw new Error('scene_speech_audio: author the finished dialogue track in videoDirection.audio with conditioning mode');
        const seconds = requireSpeechSignal(path.resolve(context.episode, 'storyboard', track.path), 'scene_speech_audio');
        const duration = Number(context.shot.duration);
        const fps = context.sceneDirection?.fps ?? 24;
        if (Math.abs(seconds * fps - Math.round(duration * fps)) >= 0.5)
            throw new Error('scene_audio_timing: the dialogue track covers ' + seconds + 's of the ' + duration + 's scene');
    }
    assertSpeechRenderCapacity(tool, context.selection.model, { no: context.sceneNo, videoDirection: context.sceneDirection }, context.sceneMembers ?? [context.shot], route, input.args.generateAudio);
    return { context, tool, sceneTool, explicitH3Operation };
}
function blockedPlanFile(episode, requestId) {
    return path.join(episode, '.work/video-routing/blocked', requestId + '.json');
}
function recordBlockedPlan(input, report) {
    atomicJson(blockedPlanFile(input.episode, input.requestId), { requestId: input.requestId, shotId: input.shotId,
        sceneNo: input.sceneNo, ...(input.part ? { part: input.part } : {}), ...report });
    refreshVideoReview(input.episode);
}
export async function planManagedVideo(raw) {
    const input = videoPlanSchema.parse(raw);
    input.purpose ??= 'final';
    try {
        return await prepareManagedPlan(input);
    }
    catch (error) {
        const report = error?.report;
        if (report?.videoSubmitted === false)
            recordBlockedPlan(input, report);
        throw error;
    }
}
/** Explicit local export for a host's Higgsfield MCP. It has no gateway quote or executable plan ID. */
export function higgsfieldMuseHandoff(raw) {
    const input = videoPlanSchema.parse(raw);
    input.purpose ??= 'final';
    const resolved = resolvePlanContext(input);
    if (resolved.tool !== 'higgsfield_scene' || resolved.context.selection.model !== HIGGSFIELD_MUSE)
        throw new Error('model_selection_mismatch: the MCP export requires Higgsfield Muse Video 2');
    const plan = withBoardAdvice(storyboardPlan(input, resolved), resolved.context, input.sceneNo);
    const scene = plan.args;
    return {
        execution: 'higgsfield_mcp_handoff', executable: false, videoSubmitted: false,
        requestId: plan.requestId, sceneNo: plan.sceneNo, shotIds: plan.shotIds, storyboardDigest: plan.id,
        params: { model: scene.model, mode: scene.mode, prompt: scene.prompt, duration: scene.durationSeconds,
            aspect_ratio: scene.aspectRatio, count: 1 },
        mediaInputs: scene.medias.map(m => ({ ...m, sha256: plan.inputs[m.sourcePath] })),
        requiredPictures: plan.requiredPictures, authoredTurns: plan.authoredTurns, promptGuidance: plan.promptGuidance,
        maxCredits: scene.maxCredits, reserveUsd: scene.reserveUsd, liveQuoteRequired: true,
        preVideoPreview: { ...previewReadinessSummary(plan.episode, plan.shotIds, plan.sceneNo), externalSubmissionUnenforced: true },
    };
}
async function prepareManagedPlan(input) {
    const resolved = resolvePlanContext(input);
    const { context } = resolved;
    if (context.selection.engine === 'astra-genai')
        await refreshGenaiVideoCatalog();
    let plan = withBoardAdvice(storyboardPlan(input, resolved), context, input.sceneNo);
    const quoted = lifecycleOf(plan)?.quoted;
    if (quoted) {
        checkVideoEnvironment(plan.tool);
        return saveVideoPlan(withEvidence(plan, await quoted.quote(plan)));
    }
    if (plan.tool === 'astra_genai_scene')
        return saveVideoPlan({ ...plan, sceneValidation: await validateGenaiScenePlan(plan) });
    if (plan.tool === 'astra_genai_reference' || ((plan.tool === 'astra_genai_text2video' || plan.tool === 'astra_genai_img2video') && plan.selection.model === 'minimax-h3')) {
        return saveVideoPlan({ ...plan, h3Validation: await validateGenaiH3Plan(plan) });
    }
    if (plan.characterBindings)
        await checkRegisteredBindings(plan.characterBindings);
    if (plan.tool === 'seedance_reference' && plan.args.referenceVideoTaskIds)
        await checkSeedanceReferenceTasks(seedanceReferenceSchema.parse(plan.args));
    await checkGenaiVideoOptions(plan.tool, plan.args);
    if (context.selection.engine === LOCAL_DESKTOP_ENGINE) {
        const minimum = !plan.sceneRequest && input.args.durationSeconds === undefined && typeof plan.args.durationSeconds === 'number'
            ? plan.durationPlan?.requiredSeconds ?? plan.args.durationSeconds : undefined;
        const duration = await checkDesktopOffering(plan.args, minimum);
        if (minimum !== undefined && duration !== plan.args.durationSeconds) {
            const { requiredSeconds: _required, ...args } = input.args;
            plan = withBoardAdvice(storyboardPlan({ ...input, args: { ...args, durationSeconds: duration } }, resolved), context, input.sceneNo);
        }
    }
    await checkPlanDeployment(plan);
    return saveVideoPlan(plan);
}
/** Desktop offerings can change between approval and dispatch. Audio inherits its actual upload window. */
async function checkPlanDeployment(plan) {
    if (!plan.tool.startsWith('astra_genai_desktop_'))
        return;
    let seconds = plan.durationPlan?.requiredSeconds ?? 0;
    if (plan.tool === 'astra_genai_desktop_audio2video' && typeof plan.args.audioPath === 'string') {
        const source = ltxApiAudioSeconds(path.resolve(plan.episode, plan.args.audioPath));
        const window = desktopAudioWindow(plan.args, source);
        seconds = Math.max(seconds, window.playbackSeconds, window.uploadSeconds);
    }
    if (plan.sceneRequest && 'timing' in plan.sceneRequest)
        throw new Error('scene_video_timing: a Desktop request needs its storyboard timeline');
    await checkSceneDeployment(plan.sceneRequest, plan.tool, plan.args, seconds);
}
/** Compile the storyboard proposal locally. It cannot be saved, approved or submitted here. */
export function inspectCameraGroup(episode, sceneNo, part, proposal) {
    const input = videoPlanSchema.parse({ episode, sceneNo, part, requestId: 'group-preview', args: { reserveUsd: 0 } });
    const resolved = resolvePlanContext(input, proposal);
    input.args.resolution = resolved.context.selection.resolution ?? '960x544';
    const plan = buildFittedPlan(input, resolved, false);
    return { frames: plan.sceneRequest?.frameCount, shotIds: plan.shotIds, pictures: plan.requiredPictures,
        prompt: plan.sceneRequest?.prompt, inputs: plan.inputs, warnings: plan.directionWarnings };
}
export function planVideo(raw, persist = true) {
    const input = videoPlanSchema.parse(raw);
    input.purpose ??= 'final';
    const resolved = resolvePlanContext(input);
    const plan = withBoardAdvice(persist ? storyboardPlan(input, resolved) : buildFittedPlan(input, resolved, false), resolved.context, input.sceneNo);
    return persist ? saveVideoPlan(plan) : plan;
}
/** Reports that ride beside a plan. They are outside the body an approval signs, so they never move a plan id. */
function withBoardAdvice(plan, context, sceneNo) {
    // cameraAdvice inspects episode-wide runs and authored performance timing, so read the intact stored board when present.
    const advice = load('../../skills/storyboard/references/scene-direction.js').cameraAdvice(context.storedBoard ?? context.board)
        .filter(row => row.sceneNo === undefined || row.sceneNo === sceneNo).map(row => ({ code: row.code, detail: row.what }));
    const cards = (context.sceneMembers ?? [context.shot]);
    const paragraphs = typeof plan.args.prompt === 'string' ? cameraPromptSections(plan.args.prompt, cards.length, false) : undefined;
    advice.push(...backgroundAdvice(cards, contextScene(context)?.place, plan.tool === 'astra_genai_scene' && plan.selection.model === 'minimax-h3', paragraphs));
    // A model renders a shot on its own clip grid (video-registry.ts clipFrames). What the take holds beyond the shot is the edit's to cut.
    const shot = shotVideo().isShotVideo(context.board) ? context.sceneMembers?.[0] : undefined;
    const held = shot ? Math.round(100 * (shotComposition().composed(context.board)
        ? context.sceneDirection?.durationSeconds ?? 0
        : shotVideo().heldSeconds(shot, context.board.STORY?.language))) / 100 : 0;
    if (shot && plan.sceneDurationSeconds !== undefined && plan.sceneDurationSeconds - held >= 0.5)
        advice.push({ code: 'shot_take_handle', detail: (held ? `${shot.id} holds ${held} s of lines and stated action` : `${shot.id} states no line and no length`) +
                ` and its take renders ${Math.round(plan.sceneDurationSeconds * 100) / 100} s, the length the model renders for it. ` +
                'Direct what fills the take in the shot\'s action and closing state. The take is kept whole: choose the cut with the card\'s edit.in and edit.out after watching it.' });
    if (plan.tool === 'astra_genai_scene' && plan.selection.model === 'minimax-h3' && plan.authoredPrompt === undefined && shot && cards.length === 1) {
        const { common } = resolvedDirection(contextScene(context), cards);
        const rules = ['axis', 'continuity'].flatMap(key => common[key] ? [attributeWords(key, common[key]) || key + ': ' + common[key].value] : []);
        // A saved prompt is sent as its author left it, so read these lines there.
        const saved = context.sceneDirection?.prompt?.match(/^(?:Screen axis|Continuity): .+$/gm);
        if (saved)
            advice.push({ code: 'scene_rules_in_saved_prompt', detail: `The saved prompt of ${shot.id} goes out as written, and one call draws everyone it names. ` +
                    'Keep only the people, clothes and places this shot shows in: ' + saved.join(' ') });
        else if (rules.length && context.sceneDirection?.prompt === undefined)
            advice.push({ code: 'scene_rules_withheld', detail: 'Kept on the board and not sent, because one call draws everyone they name: ' + rules.join(' ') +
                    ` State what ${shot.id} itself needs, such as a worn item or a side of the frame, in shot_prompt start, action or end.` });
    }
    // A drawn start, via or end picture can miss the request without a refusal. A derived micro crop is optional by design.
    const unsent = cards.flatMap(card => (card.visual?.guideFrames ?? []).flatMap((frame, i) => frame.cameraAnchor && !('derived' in frame && frame.derived) &&
        plan.guideFrameInputs?.some(row => row.shotId === card.id && row.order === i + 1 && row.status === 'board_only')
        ? [`${card.id} guide-${i + 1} (${frame.cameraAnchor}, ${frame.path})`] : []));
    if (unsent.length)
        advice.push({ code: 'camera_anchor_unsent', detail: 'These drawn camera pictures stay on the board and are not in this request: ' + unsent.join(', ') +
                '. The model reads that part of the move as words only, so compare the take with the picture. ' +
                'Where the operation takes a motion reference, attaching the shot\'s cuboid clip in motionReferencePaths sends the camera pictures too.' });
    const actors = cards.flatMap(card => [card.visual?.character ?? []].flat());
    const incomplete = characterPanels().incompleteSheets(path.join(plan.episode, 'storyboard'), actors).filter(row => !row.accepted);
    if (incomplete.length)
        advice.push({ code: 'character_sheet_incomplete', detail: incomplete.map(row => row.character + ' has no ' + row.missing.join(', ') + ' panel').join('; ') +
                '. Ask the user before approval whether to complete the sheet with character_panel or continue with the current views.' });
    const owner = context.storedBoard?.STRUCTURE?.scenes.find(s => s.no === sceneNo) ?? contextScene(context);
    const direction = actionDirection(plan.tool, typeof plan.args.model === 'string' ? plan.args.model : plan.selection.model, owner, cards);
    return (advice.length || direction) && plan.promptGuidance ? { ...plan, promptGuidance: { ...plan.promptGuidance,
            ...(direction && { actionDirection: direction }), advice: [...plan.promptGuidance.advice, ...advice] } } : plan;
}
function resolvedProportionInputs(plan, board) {
    const out = [];
    const seen = new Set();
    const boardDir = path.join(plan.episode, 'storyboard');
    // Collect registered background and non-costume prop files so they are never misclassified as character shots.
    const nonCharacterFiles = new Set();
    const doc = (board.SB_DOC ?? {});
    const addKnown = (raw) => {
        if (typeof raw !== 'string' || !raw.trim())
            return;
        try {
            nonCharacterFiles.add(fs.realpathSync(path.resolve(boardDir, raw)));
        }
        catch { /* ignore */ }
    };
    const locs = Array.isArray(doc.locations) ? doc.locations : Object.values((doc.locations ?? {}));
    for (const loc of locs) {
        if (!loc || typeof loc !== 'object')
            continue;
        const row = loc;
        addKnown(row.imageUrl);
        addKnown(row.referenceImage);
        for (const p of Object.values(row.panels ?? {}))
            addKnown(p);
    }
    const propsList = Array.isArray(doc.props) ? doc.props : Object.values((doc.props ?? {}));
    for (const prop of propsList) {
        if (!prop || typeof prop !== 'object')
            continue;
        const row = prop;
        if (row.kind === 'costume')
            continue;
        addKnown(row.imageUrl);
        for (const r of row.references ?? [])
            addKnown(r?.path);
    }
    const add = (item) => {
        if (!item.path || /\.(wav|mp3|m4a|aac|flac|ogg|mp4|mov|webm|mkv|json|js|md)$/i.test(item.path))
            return;
        try {
            const real = fs.realpathSync(item.path);
            if (nonCharacterFiles.has(real))
                return;
        }
        catch { /* let gate report missing/unreadable */ }
        const key = `${item.shotId ?? ''}:${item.role}:${item.path}`;
        if (seen.has(key))
            return;
        seen.add(key);
        out.push(item);
    };
    for (const pic of plan.requiredPictures ?? []) {
        add({ path: pic.path, role: pic.role, shotId: pic.shotId });
    }
    for (const binding of plan.imageBindings ?? []) {
        if (!binding.submitted)
            continue;
        if (['background', 'location', 'style', 'prop'].includes(binding.role))
            continue;
        const bindingChar = binding.character;
        add({
            path: binding.path,
            role: binding.role,
            shotId: plan.shotId,
            ...(bindingChar ? { characterIds: [bindingChar] } : {}),
        });
    }
    if (plan.sceneRequest && 'images' in plan.sceneRequest) {
        for (const img of plan.sceneRequest.images ?? []) {
            if (['background', 'location', 'style', 'prop'].includes(img.role))
                continue;
            add({
                path: img.path,
                role: img.role,
                shotId: img.shotId,
                ...(img.character ? { characterIds: [img.character] } : {}),
            });
        }
    }
    // Also inspect explicit wire-level frame/image paths in plan.args so no provider-submitted image escapes.
    const args = (plan.args ?? {});
    for (const field of ['imagePath', 'sourceImagePath', 'firstFramePath', 'firstFrameImagePath', 'lastFramePath', 'lastFrameImagePath', 'lastImagePath']) {
        if (typeof args[field] === 'string')
            add({ path: path.resolve(plan.episode, args[field]), role: field, shotId: plan.shotId });
    }
    for (const listField of ['middleImagePaths', 'referenceImagePaths']) {
        if (Array.isArray(args[listField])) {
            for (const entry of args[listField]) {
                if (typeof entry === 'string')
                    add({ path: path.resolve(plan.episode, entry), role: listField, shotId: plan.shotId });
            }
        }
    }
    if (Array.isArray(args.keyframes)) {
        for (const kf of args.keyframes) {
            if (typeof kf?.imagePath === 'string')
                add({ path: path.resolve(plan.episode, kf.imagePath), role: 'keyframe', shotId: plan.shotId });
        }
    }
    if (Array.isArray(args.images)) {
        for (const im of args.images) {
            if (typeof im?.imagePath === 'string')
                add({ path: path.resolve(plan.episode, im.imagePath), role: 'image', shotId: plan.shotId });
        }
    }
    if (Array.isArray(args.references)) {
        for (const ref of args.references) {
            if (typeof ref?.imagePath === 'string' && !ref.nonCharacter) {
                add({ path: path.resolve(plan.episode, ref.imagePath), role: ref.background ? 'start' : 'reference', shotId: plan.shotId });
            }
        }
    }
    if (Array.isArray(args.shots)) {
        for (const s of args.shots) {
            if (typeof s?.imagePath === 'string')
                add({ path: path.resolve(plan.episode, s.imagePath), role: 'start', shotId: s.id ?? plan.shotId });
        }
    }
    return out;
}
function checkActionDelivery(context) {
    const board = (context.storedBoard ?? context.board);
    const scene = board.STRUCTURE?.scenes.find(s => s.no === (context.sceneNo ?? context.shot.scene));
    verifyActionReceipts(board);
    if (!scene?.actionSpec)
        return;
    verifyActionBoard(board);
    const cards = context.sceneMembers ?? [context.shot];
    for (const member of cards) {
        const id = String(member.id), residual = actionResidual(scene, id);
        if (!residual)
            continue;
        if (cards.length !== 1 || context.selection.model !== 'minimax-h3' || sceneVideoTool(context.selection, context.speechRoute?.operation) !== 'astra_genai_scene')
            throw Error('action_delivery_missing: use one gateway H3 shot here or flow_session for Google Flow.');
        const card = board.SCENES.find(c => c.id === id);
        const expected = protectedCameraDraft(scene, card, scriptedDraft(residual, card), microCameraWording(undefined, context.selection.model, context.selection.engine));
        if (!card.videoPromptBasis || card.videoPromptBasis !== shotAssignment(board, scene.no, id) ||
            card.videoDirection?.prompt !== expected || context.sceneDirection?.prompt !== card.videoDirection.prompt)
            throw Error('action_projection_drift: refresh the protected camera and sound draft');
    }
}
// Check the inputs the adapter actually kept. A character panel or a continuity
// reference cannot stand in for the shot's own finished opening.
function checkStagedMedia(plan, context) {
    const board = (context.storedBoard ?? context.board);
    const dir = path.join(plan.episode, 'storyboard');
    const files = planPictureFiles(plan);
    const hashes = new Map();
    const digest = (file) => {
        const full = path.resolve(dir, file);
        if (!hashes.has(full))
            hashes.set(full, mediaHash(full));
        return hashes.get(full);
    };
    for (const [index, member] of (context.sceneMembers ?? [context.shot]).entries()) {
        const card = board.SCENES?.find(c => c.id === member.id);
        if (!card || !requiresStagedPicture(board, card, dir))
            continue;
        if (needsScenePreviz(board, card, dir)) {
            load('../../skills/storyboard/references/location-assets.js').requireStoryboardPreviz(board, dir, card.scene, card.id);
        }
        const preview = stagedPreview(card);
        if (!preview?.start || !card.shot?.location?.staging)
            throw Error('blender_previz_required: render the current staging sheet for ' + card.id);
        const raw = new Set([preview.start, preview.middle, preview.end, ...Object.values(preview.waypoints ?? {})].map(g => g?.sha256));
        for (const file of files)
            if (raw.has(digest(file)))
                throw Error('staged_proxy_input: replace the Blender guide with a finished image for ' + card.id);
        const verified = new Map();
        for (const { key, file } of pictureSlots(board, card)) {
            const local = path.resolve(dir, file);
            if (!fs.existsSync(local))
                continue;
            const source = fs.realpathSync(local);
            if (!files.has(source))
                continue;
            const image = digest(source);
            if (plan.inputs[source] && plan.inputs[source] !== image || !matchesStagedPicture(board, card, key, image, digest))
                throw Error('staged_picture_required: remake ' + card.id + ' ' + key + ' with its current Blender guide');
            verified.set(source, key);
        }
        // A scene call can run continuously across later cards. Check each
        // submitted composition without inventing extra openings for those cards.
        if (!index && ![...verified.values()].includes('start'))
            throw Error('staged_picture_required: send the finished opening for ' + card.id);
        for (const pin of plan.requiredPictures ?? []) {
            if (pin.shotId === card.id && (!verified.has(pin.path) || digest(pin.path) !== pin.sha256))
                throw Error('staged_picture_required: check ' + card.id + ' ' + pin.role + ' against the approved mark');
        }
        for (const pin of plan.sceneRequest?.images ?? []) {
            if (pin.shotId !== card.id || !files.has(pin.path))
                continue;
            if (pin.role === 'start' && verified.get(pin.path) !== 'start' ||
                pin.role === 'end' && verified.get(pin.path) !== 'end' && card.visual?.guideFrames?.some(g => g.cameraAnchor === 'end'))
                throw Error('staged_picture_required: restore the authored ' + pin.role + ' for ' + card.id);
        }
    }
}
function checkGenerationMedia(plan, context) {
    checkActionDelivery(context);
    const board = (context.storedBoard ?? context.board);
    load(shared).assertGenerationMedia(board, path.join(plan.episode, 'storyboard'), plan.args, plan.inputs);
    checkStagedMedia(plan, context);
    const ids = (plan.shotIds?.length ? plan.shotIds : plan.shotId ? [plan.shotId] : undefined);
    assertBoardProportionGate(plan.episode, board, ids, resolvedProportionInputs(plan, board));
}
function checkCommerceParity(plan, context) {
    const board = (context.storedBoard ?? context.board);
    const ids = plan.shotIds?.length ? plan.shotIds : plan.shotId ? [plan.shotId] : [];
    const submitted = new Set([
        ...Object.values(plan.inputs ?? {}),
        ...(plan.requiredPictures ?? []).map(p => p.sha256).filter((s) => typeof s === 'string' && !!s),
    ]);
    assertCommerceGate(plan.episode, board, ids, submitted);
}
/** Only the complete request derived from this storyboard revision can enter production. */
function storyboardPlan(input, resolved, historical = false) {
    const { context } = resolved;
    const saved = context.sceneDirection?.prompt;
    if (!historical && saved && context.sceneMembers) {
        const owner = context.board.STRUCTURE?.scenes.find(scene => scene.no === context.sceneNo);
        checkStoredCamera(saved, owner, context.sceneMembers, context.selection.model === 'minimax-h3', microCameraWording(undefined, context.selection.model, context.selection.engine));
        // Only gateway H3 compares such a draft with the planner's own request.
        const refusal = owner && (context.selection.model !== 'minimax-h3' || sceneVideoTool(context.selection, context.speechRoute?.operation) !== 'astra_genai_scene') &&
            draftSpeechRefusal(owner, context.sceneMembers, saved);
        if (refusal)
            throw refusal;
    }
    const { prompt, ...fromBoard } = input;
    const plan = buildFittedPlan(fromBoard, resolved, false, historical);
    if (prompt !== undefined && prompt !== plan.promptTemplate && prompt !== plan.args.prompt && prompt !== plan.authoredPrompt)
        throw new Error('scene_prompt_mismatch: save the complete revised prompt on story_scene.videoDirection.prompt. Keep the direction for every shot in that scene prompt.');
    assertSceneMembers(resolved.context, plan);
    if (!historical)
        checkCommerceParity(plan, resolved.context);
    return plan;
}
function productionParents(episode) {
    const parents = [];
    for (let dir = fs.realpathSync(episode); dir !== path.dirname(dir); dir = path.dirname(dir)) {
        const root = path.dirname(dir);
        if (path.basename(dir) === '.work' && fs.existsSync(path.join(root, 'storyboard/scenes.js')))
            parents.push(root);
    }
    return parents;
}
function assertSceneMembers(context, plan) {
    if (JSON.stringify(context.shotIds) !== JSON.stringify(plan.shotIds))
        throw new Error('scene_split_required: one request must cover every shot in its storyboard scene, in order.');
    if ((plan.shotIds ?? [plan.part]).some(id => staleShotPrompt(context.storedBoard, plan.sceneNo, id)))
        throw new Error('shot_prompt_stale: the direction changed for ' + plan.part + '. Read the prior draft with prompt_read and revise it with prompt_write before planning or approval.');
    // Production copies inside an episode may change the take, but not the unit that was commissioned.
    for (const parent of productionParents(context.episode)) {
        const boardFile = path.join(parent, 'storyboard/scenes.js');
        const { evaluateWindowScript } = load('../../skills/_shared/scenes-vm.js');
        const original = evaluateWindowScript(fs.readFileSync(boardFile, 'utf8'), { filename: boardFile });
        requireCycleHandoff(parent, original, undefined, plan.shotIds);
        if (shotComposition().composed(original) || shotComposition().composed(context.board)) {
            for (const id of plan.shotIds ?? []) {
                checkShotRun(original, plan.sceneNo, id, sceneVideoTiming(original, parent));
                if (shotAssignment(original, plan.sceneNo, id) !== shotAssignment(context.storedBoard, plan.sceneNo, id))
                    throw new Error('scene_split_required: the production copy differs from the original performance of ' + id + '. Refresh its moments, pictures and spoken turns.');
            }
        }
        const grouping = load('../../skills/storyboard/references/shot-groups.js').readGroups(parent, plan.sceneNo);
        const owner = sceneParts().partView(original, plan.sceneNo, plan.part, grouping);
        const members = (owner.SCENES ?? []).filter((shot) => shot.scene === plan.sceneNo);
        const ids = members.map((shot) => shot.id);
        if (!ids.length || JSON.stringify(ids) !== JSON.stringify(plan.shotIds))
            throw new Error(`scene_split_required: original scene ${takeKey(plan.sceneNo, plan.part)} in ${boardFile} requires [${ids.join(', ')}] in one request; this production copy has [${plan.shotIds?.join(', ')}].`);
    }
}
/** Bind the revision to the actual submitted take, or a single unambiguous planned candidate. */
function bindRevision(plan, explicitId) {
    if (!explicitId && !plan.basedOnRequestId && plan.purpose !== 'revision')
        return plan;
    const store = path.join(plan.episode, '.work/video-routing'), directory = path.join(store, 'plans');
    const stateFile = path.join(store, 'state.json');
    const state = !explicitId && fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : undefined;
    const pinned = plan.sceneNo && state?.selectedTakes?.[takeKey(plan.sceneNo, plan.part)];
    const auto = !explicitId && !plan.basedOnRequestId;
    const unavailable = { ...plan, revisionComparisonUnavailable: 'No matching baseline in this production store. Supply basedOnRequestId or basedOnPlanId to compare this revision.' };
    const priorJob = state?.jobs[plan.requestId];
    let requestId = plan.basedOnRequestId, exactId = explicitId;
    if (auto && priorJob?.planId && /^[a-f0-9]{64}$/.test(priorJob.planId)) {
        const file = path.join(directory, priorJob.planId + '.json');
        if (!fs.existsSync(file))
            return unavailable;
        const existing = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!existing.basedOnPlanId)
            return unavailable;
        exactId = existing.basedOnPlanId;
        requestId = existing.basedOnRequestId;
    }
    else if (auto) {
        if (!pinned || pinned.sceneNo !== plan.sceneNo || JSON.stringify(pinned.shotIds) !== JSON.stringify(plan.shotIds))
            return unavailable;
        exactId = pinned.planId;
        requestId = pinned.requestId;
    }
    else if (!exactId && requestId)
        exactId = state?.jobs[requestId]?.planId;
    let files = [];
    if (exactId) {
        if (/^[a-f0-9]{64}$/.test(exactId))
            files = [exactId + '.json'];
    }
    else if (fs.existsSync(directory)) {
        files = fs.readdirSync(directory).filter(file => /^[a-f0-9]{64}\.json$/.test(file));
    }
    const parents = [];
    for (const file of files) {
        if (!fs.existsSync(path.join(directory, file)))
            continue;
        const parent = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
        if (file !== parent.id + '.json' || parent.requestId === plan.requestId ||
            (requestId && parent.requestId !== requestId) || parent.episode !== plan.episode ||
            (parent.sceneNo !== undefined && parent.sceneNo !== plan.sceneNo) || parent.shotId !== plan.shotId ||
            JSON.stringify(parent.shotIds ?? parent.sceneRequest?.shotIds ?? [parent.shotId]) !== JSON.stringify(plan.shotIds ?? [plan.shotId]))
            continue;
        const { id, ...body } = parent;
        if (hash(body) !== id)
            throw new Error('Invalid parent video plan: ' + id);
        parents.push(parent);
    }
    if (!parents.length) {
        if (auto)
            return unavailable;
        throw new Error('video_parent_missing: name a different existing plan for the same scene and shots');
    }
    if (parents.length > 1)
        throw new Error('video_parent_ambiguous: specify basedOnPlanId for one of ' + parents.map(p => p.id).join(', '));
    const parent = parents[0];
    const lineage = { basedOnPlanId: parent.id, basedOnRequestId: parent.requestId };
    const { id: _id, ...body } = planManifest(plan);
    const helper = load('../../skills/storyboard/references/video-revision.js');
    const revisionComparison = helper.compareVideoRevision(parent, plan);
    // A revision the author named a base for must differ from it; the same request again is a new take, not a revision.
    const settings = ({ outputPath: _path, filename: _file, ...rest }) => JSON.stringify(stable(rest));
    if (!auto && plan.purpose === 'revision' && !revisionComparison.promptChanges.length && !revisionComparison.referenceChanges.length &&
        settings(parent.args) === settings(plan.args)) {
        throw new Error('video_revision_unchanged: this revision sends the same prompt, references and settings as ' + parent.requestId +
            ', so the board edit did not reach the request. ' +
            'Change the fields the plan compiles, or plan a new take without basedOnRequestId to render the same request again.');
    }
    return { ...plan, ...lineage, id: hash({ ...body, ...lineage }), revisionComparison };
}
/** A GenAI scene over its model's prompt cap is composed again with fewer optional words, one step at a time. An authored prompt is the author's to fit. */
function buildFittedPlan(input, resolved, persist, historical = false) {
    const story = resolved.context.board.STORY;
    // Apply the current contract to fresh takes from older story-first boards.
    // Historical approvals rebuild against the contract recorded by their manifest.
    if (!historical && (story?.authoring === 'story-first' || story?.version === 'story-v2') && story.shotBoundaryVersion === undefined) {
        const board = { ...resolved.context.board, STORY: { ...story, shotBoundaryVersion: 1 } };
        resolved = { ...resolved, context: { ...resolved.context, board } };
        for (const [i, card] of (resolved.context.sceneMembers ?? [resolved.context.shot]).entries()) {
            const issue = load(structurePath).shotBoundaryFinding(board, card, i);
            if (issue)
                throw new Error(issue.what);
        }
    }
    if (!historical) {
        requireActionShots(resolved.context);
        checkActionDelivery(resolved.context);
        const board = resolved.context.storedBoard ?? resolved.context.board;
        const ids = (resolved.context.sceneMembers ?? [resolved.context.shot])
            .map(card => card?.id)
            .filter((id) => typeof id === 'string');
        assertBoardProportionGate(input.episode, board, ids.length ? ids : undefined);
    }
    for (let step = 0;; step++) {
        try {
            let plan = buildVideoPlan(input, resolved, persist, step);
            plan = bindShotCharacters(plan, resolved.context);
            plan = requiredPictureInputs(plan, resolved.context);
            plan = withGuideFrameInputs(plan, resolved.context);
            if (!historical)
                checkGenerationMedia(plan, resolved.context);
            const cueCards = resolved.context.sceneMembers ?? [resolved.context.shot];
            if (!historical && plan.args.generateAudio !== false && VIDEO_ADAPTERS[plan.tool]?.voice !== 'supplied') {
                const words = cueCards.flatMap(card => Array.isArray(card.narration)
                    ? card.narration.map(line => String(line?.tts ?? '')).filter(Boolean) : []);
                const prompts = new Set([plan.args.prompt, plan.sceneRequest?.prompt,
                    ...(Array.isArray(plan.args.shots) ? plan.args.shots.map(shot => shot?.prompt) : [])]);
                const sources = load('../../skills/_shared/music-spotting.js').sceneMusicSources(resolved.context.board, cueCards[0]?.scene);
                for (const prompt of prompts)
                    if (typeof prompt === 'string')
                        assertUnscoredPrompt(prompt, words, sources);
            }
            if (cueCards.some(card => card.openingSound)) {
                const cueRows = withOpeningSoundCues('', cueCards).trim().split('\n');
                const sent = plan.sceneRequest?.prompt ?? String(plan.args.prompt ?? '');
                if (plan.args.generateAudio === false || input.args.generateAudio === false ||
                    VIDEO_ADAPTERS[plan.tool]?.voice === 'supplied' || cueRows.some(cue => !sent.includes(cue)))
                    throw new Error('scene_opening_sound_required: the selected video request must carry the timed opening cue on its native soundtrack');
            }
            const currentScene = contextScene(resolved.context);
            const local = localPosePolicy(plan, resolved.context.board);
            if (resolved.context.sceneDirection?.stagedAction || cueCards.some(card => actionPhase(card, currentScene) ||
                local && card.moments?.some(m => m.pictureNeed === 'required' && m.referenceUse === 'pose' ||
                    currentScene?.pictureBeats?.some(b => b.key === m.beatKey && b.action))))
                plan = withActionReferenceCoverage(plan, resolved.context);
            if (!historical) {
                const stored = (resolved.context.storedBoard ?? resolved.context.board);
                const spec = stored.STRUCTURE?.scenes.find(s => s.no === (resolved.context.sceneNo ?? resolved.context.shot.scene))?.actionSpec;
                if (spec)
                    for (const e of spec.motions.flatMap(m => m.effects ?? [])) {
                        if (!cueCards.some(c => c.id === e.shot) || !['miss', 'block', 'contact', 'deflect', 'land', 'release'].includes(e.outcome))
                            continue;
                        if (!plan.requiredPictures?.some(p => p.shotId === e.shot && p.momentIds?.includes(e.moment)))
                            throw Error('action_delivery_missing: ' + e.shot + '/' + e.moment + ' must reach the model');
                    }
            }
            // Archived manifests predate exact parent IDs. Rebuild those approved requests byte-for-byte.
            return historical && !input.basedOnPlanId ? plan : bindRevision(plan, input.basedOnPlanId);
        }
        catch (error) {
            if (!resolved.sceneTool || input.prompt !== undefined || step >= SCENE_FIT_STEPS.length - (resolved.context.sceneDirection?.stagedAction ? 1 : 0) ||
                !(error instanceof Error) || !error.message.startsWith('scene_prompt_too_long'))
                throw error;
        }
    }
}
// Resolve the adapter argument itself. A board image or an identity-only binding
// cannot establish which composition the adapter will receive.
function matchesPicture(value, file, digest) {
    if (value === file)
        return true;
    if (typeof value !== 'string' || !value.startsWith('data:image/') || !value.includes(';base64,'))
        return false;
    return createHash('sha256').update(Buffer.from(value.slice(value.indexOf(',') + 1), 'base64')).digest('hex') === digest;
}
function adapterPictureField(plan, shotId, index, file, digest, opening) {
    const args = plan.args;
    if (index === 0 && opening) {
        const fields = [FRAME_FIELDS[plan.tool]?.[0]];
        if (plan.tool.startsWith('astra_genai_'))
            fields.push('imagePath', 'imageUri');
        const start = fields.find(field => field && matchesPicture(args[field], file, digest));
        if (start)
            return start;
    }
    const binding = plan.imageBindings?.find(ref => ref.submitted && ref.path === file &&
        (!('shotId' in ref) || ref.shotId === shotId) && (['start', 'keyframe', 'composition'].includes(ref.role) ||
        !opening && ref.role === 'end' || ref.id === shotId + '-composition' || ref.id === 'scene-opening-frame' && index === 0));
    if (!binding)
        return;
    if (!opening) {
        const end = FRAME_FIELDS[plan.tool]?.[1];
        if (end && matchesPicture(args[end], file, digest))
            return end;
    }
    const roleField = 'parameter' in binding && typeof binding.parameter === 'string' && binding.parameter;
    const fields = ['keyframes', 'images', 'referenceImagePaths', 'references'];
    for (const name of fields) {
        const list = args[name];
        if (!Array.isArray(list))
            continue;
        for (const [i, entry] of list.entries()) {
            const slot = name + '[' + i + ']';
            const field = typeof entry === 'string' ? slot : slot + '.imagePath';
            if (roleField && roleField.startsWith(name + '[') && roleField !== slot && roleField !== field)
                continue;
            if (matchesPicture(typeof entry === 'string' ? entry : entry?.imagePath, file, digest))
                return field;
        }
    }
}
/** Validate the source rather than the adapter projection, which may have dropped a required pose. */
function verifyMomentPictures(context, board, sceneNo) {
    const owner = board.STRUCTURE.scenes.find(s => s.no === sceneNo);
    const dir = path.join(context.episode, 'storyboard');
    const shots = (board.SCENES ?? []).filter(c => c.scene === sceneNo && !['broll', 'outro'].includes(c.type));
    const members = new Set(context.shotIds);
    if (!members.size || !shots.some(c => members.has(c.id)))
        throw new Error('scene_shot_required: name one continuous shot');
    const seen = new Map();
    const exchangeImages = new Map();
    const decoded = context.picturePixels = new Map();
    const { reviewStills } = load(shared);
    const isPrevizStill = reviewStills(board, dir);
    for (const source of shots) {
        const own = members.has(source.id);
        const selectedGuides = source.videoDirection?.actionGuides ?? (members.size === 1 ? context.sceneDirection?.actionGuides : undefined);
        const explicit = own && selectedGuides ? shotComposition().resolveActionGuides(source, selectedGuides) : null;
        for (const [rowIndex, row] of (source.visual?.guideFrames ?? []).entries()) {
            const id = row.momentIds?.[0];
            const moment = source.moments?.find(m => m.id === id);
            const selected = !!explicit?.indexSet.has(rowIndex);
            if (!moment && !row.cameraAnchor && !selected)
                continue;
            const phase = moment && owner.pictureBeats?.find(b => b.key === moment.beatKey)?.action;
            if (!own && !phase)
                continue;
            const image = moment?.pictureNeed === 'opening' ? source.referenceImage : row.path;
            const file = image && path.resolve(dir, image);
            const label = source.id + '/' + (id ?? row.id ?? row.cameraAnchor ?? 'guide-' + (rowIndex + 1));
            const submittedGuide = selected || (own && (row.required || row.cameraAnchor || row.triggers.includes('opening')) &&
                context.sceneDirection?.motionReferencePaths?.some(p => p.endsWith('-cuboid.mp4')));
            if (submittedGuide && file && isPrevizStill(file))
                throw new Error('previz_local_only: ' + label + ' uses a Blender previz or proxy still; supply an approved production image.');
            if (!file || !fs.existsSync(file)) {
                if (own && (row.required || row.cameraAnchor || selected))
                    throw new Error('moment_image_missing: draw ' + label + ' before planning this shot');
                continue;
            }
            // File hashes bind approvals. The same drawing saved with another encoder is still one picture.
            const digest = readImageMetadata(file).sha256;
            if (submittedGuide && isPrevizStill(file, digest))
                throw new Error('previz_local_only: ' + label + ' uses a Blender previz or proxy still; supply an approved production image.');
            const pixels = decoded.get(digest) ?? imagePixelHash(file);
            decoded.set(digest, pixels);
            if (own) {
                if (seen.has(pixels))
                    throw new Error('action_picture_duplicate: ' + label + ' repeats ' + seen.get(pixels));
                seen.set(pixels, label);
                if (row.sha256 && row.sha256 !== digest || row.basis && row.basis !== guideImageBasis(source, row, board))
                    throw new Error('moment_image_stale: the picture or staging changed for ' + label);
                if (!row.sha256 || !row.basis)
                    throw new Error('moment_image_unrecorded: inspect the picture for ' + label + ' before planning');
            }
            if (phase && row.required) {
                const key = phase.exchange + ':' + pixels;
                if (exchangeImages.has(key))
                    throw new Error('action_picture_duplicate: ' + label + ' repeats ' + exchangeImages.get(key));
                exchangeImages.set(key, label);
            }
        }
    }
}
// Some adapters allocate internal frame slots for cards with no explicit
// duration. Validate projections against the authored clock in the call view.
function guideCard(board, member) {
    const source = board.SCENES?.find(s => s.id === member.id && s.scene === member.scene);
    return source?.visual?.stagingPreview && source.duration !== member.duration
        ? { ...member, duration: source.duration } : member;
}
function requiredPictureInputs(plan, context) {
    const quoted = lifecycleOf(plan)?.quoted;
    const owner = context.board.STRUCTURE?.scenes?.find(scene => scene.no === context.sceneNo);
    const structured = owner?.directionDefaults?.cameraMoves !== undefined || (context.sceneMembers ?? []).some(card => card.shot?.cameraWork);
    const continuous = shotComposition().composed(context.board);
    const requireOpenings = continuous || context.board.STORY?.shotBoundaryVersion === 1;
    if (!requireOpenings && !structured)
        return plan;
    const cards = context.sceneMembers ?? [context.shot];
    const board = context.board;
    if (structured && owner) {
        const members = (board.SCENES ?? []).filter(card => card.scene === owner.no);
        const issues = load('../../skills/storyboard/references/scene-direction.js').cameraPlanProblems(owner, members, !plan.part);
        if (issues.length)
            throw new Error(issues.join('\n'));
    }
    const { orderedSpeech } = load('../../skills/storyboard/references/scene-direction.js');
    const spoken = cards.flatMap(card => orderedSpeech(card)).filter(line => line.tts?.trim());
    const script = spoken.map(line => line.tts);
    const authored = plan.tool === 'astra_genai_scene' && plan.args.model === 'minimax-h3' && plan.promptTemplate ? plan.promptTemplate : String(plan.args.prompt ?? '');
    if (continuous)
        for (const line of spoken)
            sceneVoiceDirection(line.acting, line.tts, true);
    if (continuous)
        for (const prompt of new Set([authored, plan.sceneRequest?.prompt])) {
            if (prompt === undefined)
                continue;
            if (plan.tool === 'astra_genai_scene' && plan.args.model === 'minimax-h3' && script.length) {
                const labels = prompt === plan.sceneRequest?.prompt ? sceneLabels(genaiSceneSchema.parse(plan.args)) : undefined;
                checkNativeTurns(prompt, spoken.map(line => ({ ...line,
                    actingCue: withoutShotClocks(sceneTurnDirection(line.acting, line.tts), script).trim()
                })), labels);
            }
            const sections = cards.length === 1 ? [prompt] : prompt.split(/^\[Shot \d+\]/gm).slice(1);
            if (sections.length !== cards.length)
                throw new Error('scene_camera_scope: require one paragraph per shot');
            for (const [index, section] of sections.entries()) {
                checkContinuousPrompt(section, script);
                checkOrderedStates(guideCard(board, cards[index]), section);
            }
        }
    if (spoken.length && (plan.voiceContinuity?.strategy === 'external_tts' || plan.voiceContinuity?.strategy === 'supplied_audio' ||
        context.speechRoute?.external || plan.args.generateAudio === false))
        throw new Error('scene_native_speech_required: this operation must carry each exact line on the generated soundtrack.');
    let cursor = 0;
    for (const line of spoken) {
        const words = line.tts.trim();
        const delivered = continuous ? plan.sceneRequest?.prompt ?? authored : String(plan.args.prompt ?? '');
        const at = delivered.indexOf(words, cursor);
        if (at < 0)
            throw new Error('scene_native_speech_required: the compiled video request is missing an ordered spoken line.');
        cursor = at + words.length;
    }
    const original = board.SCENES ?? [];
    const contract = load(structurePath);
    const inputs = [];
    const openings = new Map();
    for (const [index, card] of cards.entries()) {
        const shotId = String(card.id);
        const source = original.find(shot => shot.id === shotId);
        if (!source)
            throw new Error('shot_image_required: missing storyboard shot ' + shotId);
        const beat = board.STRUCTURE?.scenes?.find(scene => scene.no === source.scene)?.pictureBeats?.find(beat => beat.key === source.pictureBeat);
        if (beat?.sourceSpeech && source.narration?.map(line => line.tts).join(' ').trim() !== beat.sourceSpeech.text.trim())
            throw new Error('shot_source_speech_changed: restore the locked words on ' + shotId);
        const keptBoard = context.storedBoard ?? board;
        const keptSource = keptBoard.SCENES?.find(shot => shot.id === shotId) ?? source;
        const actionGuides = keptSource.videoDirection?.actionGuides ?? (cards.length === 1 ? context.sceneDirection?.actionGuides : undefined);
        const explicitGuides = actionGuides ? shotComposition().resolveActionGuides(keptSource, actionGuides) : null;
        const opening = source.referenceImage || contract.shotImage(board, source) || (!index && context.speechRoute?.opening);
        let authoredIndex = -1;
        const pictures = [...(requireOpenings ? [{ role: 'opening', path: opening }] : []),
            ...(source.visual?.guideFrames ?? []).flatMap((guide, i) => {
                const derived = !!guide.derived;
                if (!(derived && guide.cameraAnchor === 'end'))
                    authoredIndex++;
                if (continuous && guide.triggers.includes('opening'))
                    return [];
                if (explicitGuides) {
                    if (derived && guide.cameraAnchor === 'end')
                        return [];
                    if (!explicitGuides.indexSet.has(authoredIndex)) {
                        if (guide.required && !(localPosePolicy(plan, board) && source.moments?.some(m => m.id === guide.momentIds?.[0] && m.referenceUse === 'pose' && m.pictureNeed === 'required')))
                            throw new Error('moment_image_unbound: include required composition ' + shotId + '/guide-' + (i + 1) + ' in actionGuides.');
                        return [];
                    }
                    const role = (structured && guide.cameraAnchor ? 'camera-' + guide.cameraAnchor + '-' : 'guide-') + (i + 1);
                    return [{ role, path: guide.path }];
                }
                if (continuous && localPosePolicy(plan, board)) {
                    if (guide.cameraAnchor)
                        return [{ role: 'camera-' + guide.cameraAnchor + '-' + (i + 1), path: guide.path }];
                    if (guide.required && !source.moments?.some(m => m.id === guide.momentIds?.[0] && m.referenceUse === 'pose' && m.pictureNeed === 'required'))
                        throw new Error('moment_image_unbound: this camera or composition needs its own submitted picture on ' + shotId);
                    return [];
                }
                if (context.sceneDirection?.motionReferencePaths?.some(file => file.endsWith('-cuboid.mp4')))
                    return guide.required || guide.cameraAnchor ? [{ role: 'guide-' + (i + 1), path: guide.path }] : [];
                if (board.STORY?.actionPolicyVersion || owner?.videoDirection?.actionKind)
                    return [];
                if (structured && guide.cameraAnchor)
                    return [{ role: 'camera-' + guide.cameraAnchor + '-' + (i + 1), path: guide.path, derived }];
                return requireOpenings && guide.required ? [{ role: 'guide-' + (i + 1), path: guide.path }] : [];
            })];
        let previousCameraDigest;
        for (const picture of pictures) {
            const local = picture.path && path.resolve(context.episode, 'storyboard', picture.path);
            if (!local || !fs.existsSync(local))
                throw new Error('shot_image_required: draw ' + shotId + ' ' + picture.role + ' with shot_image.');
            const file = fs.realpathSync(local), digest = verifyImageFile(file).sha256;
            if (picture.role.startsWith('camera-')) {
                if (previousCameraDigest === digest)
                    throw new Error('scene_camera_duplicate_picture: draw a distinct composition for ' + shotId + ' ' + picture.role + '.');
                previousCameraDigest = digest;
            }
            if (picture.role === 'opening') {
                // shot_image recorded the picture against the stored card in its whole scene; the call's view of it leaves out
                // the scene's other shots and, on a shot-video board, the cue sentences the call does not read.
                const kept = context.storedBoard ?? board;
                if (openingImageStale(kept, kept.SCENES?.find(shot => shot.id === shotId) ?? source, picture.path))
                    throw new Error('shot_image_stale: regenerate the changed composition for ' + shotId);
                const previous = openings.get(digest);
                if (previous && previous !== shotId)
                    throw new Error('shot_image_duplicate: ' + shotId + ' and ' + previous + ' use identical openings. Draw the second starting state.');
                openings.set(digest, shotId);
            }
            let field, promptKey;
            if (plan.tool === 'astra_genai_scene') {
                const args = genaiSceneSchema.parse(plan.args);
                const shot = args.shots.findIndex(row => row.id === shotId && row.imagePath === file);
                if (shot >= 0)
                    field = 'shots[' + shot + '].imagePath';
                if (!field && args.model === 'minimax-h3') {
                    // H3 binds untimed guides by placeholder in each shot paragraph.
                    const paragraph = cards.length === 1 ? args.prompt : args.prompt.split(/\[Shot \d+\]/i)[index + 1] ?? '';
                    args.references.forEach((ref, i) => {
                        if (ref.imagePath === file && paragraph.includes('{' + ref.id + '.image}')) {
                            field = 'references[' + i + '].imagePath';
                            promptKey = ref.id + '.image';
                        }
                    });
                    args.cast.forEach((actor, i) => actor.images.forEach((image, j) => {
                        if (['opening', 'closing'].includes(image.role) && image.imagePath === file && paragraph.includes('{' + actor.id + '.' + image.role + '}')) {
                            field = 'cast[' + i + '].images[' + j + '].imagePath';
                            promptKey = actor.id + '.' + image.role;
                        }
                    }));
                }
            }
            else if (quoted) {
                field = quoted.pictureField(plan, shotId, file, picture.role);
            }
            else {
                const startingPicture = picture.role === 'opening' || picture.role.startsWith('camera-start-');
                field = adapterPictureField(plan, shotId, index, file, digest, startingPicture);
            }
            // A micro move's cropped guide is sent where the operation takes a second composition; elsewhere its landing sentence carries the move.
            if (!field && 'derived' in picture && picture.derived)
                continue;
            if (!field) {
                if (continuous)
                    throw new Error('moment_image_unbound: ' + shotId + ' ' + picture.role +
                        ' has no input on ' + plan.tool + '. Keep the shot intact and review its required inputs.');
                // Propose a seam that keeps every action exchange in one part.
                const seam = cards.length > 1 ? actionExchanges().safeStart(owner, cards, index || 1) ?? 0 : 0;
                const splitAt = seam ? String(cards[seam].id) : undefined;
                const message = 'shot_image_unbound: ' + shotId + ' ' + picture.role + ' has no composition input on ' + plan.tool +
                    (splitAt ? '. Split the same scene into parts at ' + splitAt + ' and replan each part.' :
                        '. This operation must accept the required picture on this shot.');
                throw Object.assign(new Error(message), { report: { code: 'shot_image_unbound', message, videoSubmitted: false,
                        sceneNo: plan.sceneNo, part: plan.part, shotId, role: picture.role, tool: plan.tool,
                        ...(splitAt ? { splitBefore: splitAt, shotGroups: [cards.slice(0, seam), cards.slice(seam)].map(group => group.map(card => card.id)) } : {}) } });
            }
            const guide = continuous ? source.visual?.guideFrames?.[picture.role === 'opening' ? 0 : Number(picture.role.split('-').at(-1)) - 1] : undefined;
            inputs.push({ shotId, role: picture.role, path: file, sha256: digest, field, ...(guide ? {
                    pictureId: guide.id ?? picture.role, momentIds: guide.momentIds,
                    roles: [picture.role, ...(guide.cameraAnchor ? ['camera-' + guide.cameraAnchor] : []), ...(guide.momentIds ? ['acting'] : [])],
                    ...(promptKey ? { promptKey } : {})
                } : {}) });
        }
    }
    const { id: _id, ...body } = planManifest(plan);
    return { ...plan, requiredPictures: inputs, id: hash({ ...body, requiredPictures: inputs }) };
}
function planPictureFiles(plan) {
    const files = new Set(), quoted = lifecycleOf(plan)?.quoted;
    if (plan.tool === 'astra_genai_scene') {
        const args = genaiSceneSchema.parse(plan.args);
        for (const member of args.cast)
            for (const image of member.images)
                files.add(image.imagePath);
        for (const ref of args.references)
            files.add(ref.imagePath);
        for (const shot of args.shots)
            if (shot.imagePath)
                files.add(shot.imagePath);
    }
    else if (quoted) {
        for (const file of quoted.pictureFiles(plan))
            files.add(file);
    }
    else
        for (const ref of plan.imageBindings ?? [])
            if (ref.submitted)
                files.add(ref.path);
    return files;
}
/** Verify the final adapter inputs after slot limits, scene projection and prompt fitting. */
function bindShotCharacters(plan, context) {
    const { castIds } = load('../../skills/_shared/scene-references.js');
    const { orderedSpeech } = load('../../skills/storyboard/references/scene-direction.js');
    const originals = context.board.SCENES;
    const files = planPictureFiles(plan);
    const registered = registeredVideoSubjects(context.board, context.episode, [...files]);
    const slots = plan.promptSlots ?? [];
    const gateway = plan.tool === 'astra_genai_scene';
    const gatewayArgs = gateway ? genaiSceneSchema.parse(plan.args) : undefined;
    const labels = gatewayArgs ? sceneLabels(gatewayArgs) : undefined;
    const wire = (slot) => {
        if (!labels)
            return slot.label;
        const key = Object.hasOwn(labels, slot.key) ? slot.key : Object.keys(labels).find(name => labels[name] === slot.label);
        if (!key)
            throw new Error('character_image_required: no gateway slot for ' + slot.key);
        return '{' + key + '}';
    };
    const notes = new Set();
    let cursor = 0;
    const prompt = String(plan.args.prompt ?? '');
    if ([...files].some(file => /^sheet-[a-f0-9]{64}\.png$/.test(path.basename(file))) && !prompt.includes('Never draw the panel layout'))
        notes.add('Each multi-view sheet shows one person: the face on the left, then the same body from each side. Follow the shot crop and wardrobe. Never draw the panel layout or duplicates.');
    for (const [index, member] of (context.sceneMembers ?? [context.shot]).entries()) {
        const card = originals?.find(row => row.id === member.id) ?? member;
        const visual = card.visual;
        const speech = orderedSpeech(card);
        // Read visibility before a provider replaces character inputs with file bindings.
        const hands = new Set(visual?.characterInputs?.filter(input => input.visibility === 'hands_only').map(input => input.character));
        const bodies = new Set(visual?.characterInputs?.filter(input => input.visibility === 'body_only').map(input => input.character));
        const panels = load('../../skills/channel/references/character-panels.js');
        const detail = panels.detailOnly(card) && !speech.some(line => line.delivery === 'on_screen');
        const faces = member.visual?.references
            ?.filter(ref => ref.use === 'video' && /-(face|sheet)$/.test(ref.id ?? '')) ?? [];
        const cropped = new Set([...hands, ...bodies]);
        if (detail && faces.length) {
            const reveal = guideLayouts(card).slice(1).some(words => words.startsWith('Screen positions'));
            notes.add('Shot ' + (index + 1) + ': use the portrait for identity only. ' + (reveal
                ? 'Keep faces outside the opening detail crop. Show each person in the later views that include them.'
                : 'Keep the authored detail crop with no face in view.'));
        }
        else
            for (const actor of new Set([...faces.map(ref => ref.character), ...bodies])) {
                if (!actor || !bodies.has(actor) && speech.some(line => line.speaker === actor && line.delivery === 'on_screen'))
                    continue;
                if (hands.has(actor))
                    notes.add('Shot ' + (index + 1) + ': show only the hands of ' + actor + '. Use the portrait for identity only and keep this person’s face outside the frame.');
                else if (panels.portraitHidden(card, actor)) {
                    cropped.add(actor);
                    const rear = panels.videoView(card, actor) === 'back';
                    const framing = rear ? 'Keep the rear view.' : bodies.has(actor) ? 'Keep the body-only crop.' : 'Keep the authored crop.';
                    notes.add('Shot ' + (index + 1) + ', ' + actor + ' only: ' + framing + ' Use the portrait for identity only. Keep the face outside the crop.');
                }
            }
        const turns = speech.filter(line => line.delivery === 'on_screen' && line.speaker && line.tts?.trim());
        const cast = [...castIds(visual?.character ?? visual?.characters), ...castIds(visual?.bystanders),
            ...requiredCharacters(card).map(person => person.character)];
        const marks = plan.sceneRequest?.shots[index]?.openingPositions ?? (index === 0 ? context.sceneDirection?.openingPositions : undefined);
        const staged = (marks ?? []).filter(mark => !/\b(off[- ]?(?:screen|camera)|out of (?:frame|view)|unseen|not (?:in|visible)|appears? (?:in a )?later)\b/i.test(mark.position) &&
            !speech.some(line => line.speaker === mark.character && line.delivery !== 'on_screen'));
        const compositionCast = new Set([...cast, ...staged.map(mark => mark.character)]);
        const visible = new Set([...compositionCast, ...turns.map(line => line.speaker)]);
        // Match each occurrence once in playback order, even when a speaker returns
        // or two different people say the same words.
        const introductions = new Map();
        for (const turn of speech) {
            const words = turn.tts?.trim();
            if (!words)
                continue;
            const at = prompt.indexOf(words, cursor);
            if (at < 0)
                continue;
            const headings = /^\s*(?:\[Shot (\d+)\]|Shot (\d+):)[ \t]*/gim;
            const heading = [...prompt.slice(0, at).matchAll(headings)].at(-1);
            if (turns.includes(turn) && heading && context.sceneDirection?.prompt &&
                prompt.match(headings)?.length === context.sceneMembers?.length && Number(heading[1] ?? heading[2]) !== index + 1)
                throw new Error('scene_dialogue_shot: keep ' + turn.speaker + '’s line in shot ' + (index + 1));
            const lead = prompt.slice(cursor, at).replace(/["“‘「']\s*$/u, '').trimEnd()
                .replace(/([:—–=,])\s*\n\s*/gu, '$1 ').split(/(?:[.!?]\s+|\n)/).at(-1) ?? '';
            introductions.set(turn, lead);
            cursor = at + words.length;
        }
        const solo = new Set(speech.filter(line => line.tts?.trim()).map(line => line.speaker)).size === 1;
        if (!visible.size)
            continue;
        const shot = String(card.id);
        const guides = Array.isArray(card.moments) ? card.visual?.guideFrames : undefined;
        const frames = [card.referenceImage, visual?.frames?.start,
            plan.sceneRequest?.images.find(pin => pin.shotId === shot && pin.role === 'start')?.path,
            index === 0 && context.speechRoute?.opening].filter((file) => typeof file === 'string')
            .map(file => canonical(path.resolve(context.episode, 'storyboard', file))).filter(file => files.has(file));
        for (const actor of visible) {
            const picture = slots.find(slot => slot.key === actor + '.face')
                ?? slots.find(slot => slot.key === actor + '.sheet')
                ?? slots.find(slot => slot.key.startsWith(actor + '.') && /\.(image|front|back|outfit|opening|closing|character)$/.test(slot.key));
            const portrait = plan.characterBindings?.find(row => row.character === actor && row.shotId === shot && row.media === 'Image');
            const owned = plan.sceneRequest?.images.find(pin => pin.character === actor && files.has(pin.path));
            // A character can enter during a tracking move. Name the first submitted composition
            // showing that person, or require a separate reference if the opening excludes them.
            const enters = guides && shotComposition().entersLater(card, actor);
            const arrival = enters && guides.slice(1).find(guide => guide.path && shotComposition().guideShowsActor(guide, actor) &&
                files.has(canonical(path.resolve(context.episode, 'storyboard', guide.path))));
            const arrivalPath = arrival && arrival.path && canonical(path.resolve(context.episode, 'storyboard', arrival.path));
            const arrivalId = arrivalPath && gatewayArgs?.references.find(ref => canonical(ref.imagePath) === arrivalPath)?.id;
            const composed = (arrivalPath ? [arrivalPath] : enters ? [] : frames)
                .some(file => registered.has(file) ? registered.get(file).has('character:' + actor) : compositionCast.has(actor));
            const panel = [...registered.values()].some(owners => owners.has('character:' + actor));
            if (!picture && !composed && !portrait && !owned && !panel)
                throw new Error('character_image_required: ' + shot + ' needs a submitted picture of ' + actor + ' on ' + plan.tool +
                    '. Bind a character reference or send this shot’s cast composition.');
            const key = enters ? (arrivalId && arrivalId + '.image') : shot + '.image';
            const slot = picture ?? (composed && key ? slots.find(row => row.key === key) : undefined);
            const reference = slot ? wire(slot) : portrait ? formatReferenceLabel('at_indexed', 'image', portrait.slot) : undefined;
            const identity = reference ? actor + ' (' + reference + ')' : actor + (composed ? ' in the shot composition' : ' in the character reference');
            const voice = slots.find(slot => slot.key === actor + '.voice');
            const onCamera = turns.filter(line => line.speaker === actor);
            if (onCamera.length && plan.voiceContinuity?.strategy === 'reference_voice' && !voice)
                throw new Error('scene_speech_references: ' + shot + ' has no submitted voice slot for ' + actor);
            const speaksNatively = ['reference_voice', 'model_generated'].includes(plan.voiceContinuity?.strategy ?? '');
            if (!detail && !cropped.has(actor) && (!onCamera.length || !speaksNatively) && !speech.some(line => line.speaker === actor && line.delivery !== 'on_screen')) {
                notes.add('Shot ' + (index + 1) + ' appearance: ' + identity + '.');
            }
            const leadHasRef = (text, ref) => {
                if (!ref)
                    return false;
                const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                return new RegExp(`(?<![\\p{L}\\p{N}_@])${escaped}(?![\\p{L}\\p{N}_]|\\.\\d)`, 'u').test(text);
            };
            for (const turn of onCamera) {
                if (!speaksNatively)
                    continue;
                const lead = introductions.get(turn) ?? '';
                const wrongVoice = slots.find(slot => slot.key.endsWith('.voice') && slot.key !== voice?.key &&
                    leadHasRef(lead, wire(slot)) && (!voice || wire(slot) !== wire(voice)));
                if (wrongVoice)
                    throw new Error('scene_dialogue_speaker: ' + shot + ' assigns ' + wrongVoice.key + ' to ' + actor + '’s line');
                const otherFace = slots.find(slot => slot.key.split('.')[0] !== actor &&
                    slots.some(face => /\.(face|sheet)$/.test(face.key) && face.label === slot.label) && leadHasRef(lead, wire(slot)));
                if (otherFace && (!picture || !slots.some(slot => slot.label === picture.label && leadHasRef(lead, wire(slot)))))
                    throw new Error('scene_dialogue_speaker: ' + shot + ' names ' + otherFace.key + ' beside ' + actor + '’s line. Identify the speaking face.');
                if (picture && leadHasRef(lead, wire(picture)) && (!voice || leadHasRef(lead, wire(voice))))
                    continue;
                notes.add('In shot ' + (index + 1) + (solo ? ', only ' : ', ') + identity +
                    (solo ? ' speaks' : ' speaks in their own turns') + (voice ? ' using ' + wire(voice) : '') + '.');
            }
        }
    }
    for (const line of prompt.split('\n'))
        notes.delete(line);
    const omissions = (context.omittedSheets ?? []).map(id => 'character_sheet_omitted: ' + id + ' exceeds the reference budget. Check the opening composition for this person.');
    // H3 labels each picture as it builds its ordered paragraph. Other adapters
    // need the same performance after fitting, including an author's saved prompt.
    const continuous = shotComposition().composed(context.board);
    const named = gateway && plan.args.model === 'minimax-h3';
    const single = guideCard(context.board, (context.sceneMembers ?? [context.shot])[0]);
    const pace = actionExchanges().actionLead(contextScene(context), context.sceneMembers ?? [context.shot]);
    if (pace && !prompt.includes(pace))
        notes.add(pace);
    const guide = continuous && !named ? orderedStates(single) : undefined;
    const lettering = guide && hasVisualText(guide, orderedSpeech(context.sceneMembers?.[0] ?? context.shot).flatMap(line => line.tts ? [line.tts] : []));
    const withGuide = (body) => {
        if (!guide)
            return body;
        if (lettering)
            body = body.replace(videoTextPolicy(), videoTextPolicy(true));
        if (body.includes(guide))
            return completeShotDirection(single, body);
        if (body.includes(guideHeading))
            throw new Error('moment_prompt_stale: refresh the saved descriptions after restaging this shot.');
        if (!body.trim())
            throw new Error('moment_prompt_unsupported: this adapter has no continuous prompt.');
        return completeShotDirection(single, body + '\n' + guide);
    };
    if (!notes.size && !guide && !omissions.length)
        return plan;
    // Preserve the adapter's opening-position header and the author's shot text.
    const boundary = prompt.startsWith('Opening frame,') ? prompt.indexOf('\n\n') : -1;
    const directions = [...notes].join('\n');
    const bound = withGuide(!notes.size ? prompt : boundary < 0 ? directions + '\n' + prompt
        : prompt.slice(0, boundary) + '\n' + directions + prompt.slice(boundary));
    // The Muse and Wan receipts must identify the prompt with its final cast, action-lead and continuous-shot directions.
    const muse = plan.musePrepared && bound !== prompt
        ? prepareMuseRequest(plan.tool, { ...plan.args, prompt: bound }, { isEpisode: true, resolveReceipt: resolveEpisodeMuseReceipt(context.episode) })
        : undefined;
    const wan = plan.wanPrepared && bound !== prompt
        ? prepareWanRequest(plan.tool, { ...plan.args, prompt: bound }, { isEpisode: true })
        : undefined;
    const finalPrompt = muse?.finalPrompt ?? wan?.finalPrompt ?? bound;
    const rendered = labels ? resolveScenePlaceholders(finalPrompt, labels) : finalPrompt;
    const limit = gateway ? genaiScenePromptLimit(String(plan.args.model))
        : lifecycleOf(plan)?.quoted?.promptLimit ?? videoPromptLimit(plan.tool);
    if (limit && [...rendered].length > limit)
        throw new Error('scene_prompt_too_long: shorten the scene directions to leave room for the shot speaker and picture bindings');
    const updated = { ...plan, args: { ...plan.args, prompt: finalPrompt },
        ...(muse && plan.musePrepared ? { musePrepared: { ...plan.musePrepared, finalPrompt, promptSha256: muse.promptSha256 } } : {}),
        ...(wan && plan.wanPrepared ? { wanPrepared: wan } : {}),
        ...(omissions.length ? { directionWarnings: [...plan.directionWarnings ?? [], ...omissions] } : {}),
        ...(plan.promptTemplate && guide ? { promptTemplate: withGuide(plan.promptTemplate) } : {}),
        ...(notes.size ? { promptHeader: boundary < 0 ? directions : bound.slice(0, bound.indexOf('\n\n')) } : {}),
        ...(plan.sceneRequest ? { sceneRequest: { ...plan.sceneRequest, prompt: rendered } } : {}) };
    const { id: _id, ...manifest } = planManifest(updated);
    return { ...updated, id: hash(manifest) };
}
function withGuideFrameInputs(plan, context) {
    const rows = (context.sceneMembers ?? [context.shot]).flatMap(card => {
        const frames = card.visual?.guideFrames ?? [];
        return frames.map((frame, i) => ({ shotId: String(card.id), order: i + 1, path: frame.path }));
    });
    if (!rows.length)
        return plan;
    const files = planPictureFiles(plan);
    const guideFrameInputs = rows.map(row => {
        const absolute = row.path && path.resolve(context.episode, 'storyboard', row.path);
        const status = !absolute || !fs.existsSync(absolute) ? 'pending' :
            files.has(fs.realpathSync(absolute)) ? 'in_request' : 'board_only';
        return { ...row, status };
    });
    const { id: _id, ...body } = planManifest(plan);
    return { ...plan, guideFrameInputs, id: hash({ ...body, guideFrameInputs }) };
}
const actionExchanges = () => load('../../skills/storyboard/references/action-exchanges.js');
const contextScene = (context) => context.board.STRUCTURE?.scenes?.find(scene => scene.no === context.sceneNo);
/** Every planned phase of the scene's exchanges has its shot before any part of the scene is planned. */
function requireActionShots(context) {
    const scene = contextScene(context);
    if (!scene)
        return;
    // A part view detaches the other parts' cards from the scene. They are still its shots.
    const cards = (context.board.SCENES ?? []).filter(card => card.scene === scene.no || context.part && card.scene === undefined);
    const missing = actionExchanges().missingShots(scene, cards);
    if (missing.length)
        throw new Error('action_shot_missing: scene ' + scene.no + ' has no shot for ' + missing.join(', ') +
            '. Add them with story_shot completeScene and draw their pictures before planning the video.');
}
/** A board write refuses a part that starts inside an exchange, a missing decision and phase shots out of order. A board edited by hand is stopped before it is planned. */
function requireWholeExchanges(board, sceneNo) {
    const scene = board.STRUCTURE?.scenes?.find(row => row.no === sceneNo);
    const seam = scene && actionExchanges().partProblem(scene, (board.SCENES ?? []).filter(card => card.scene === sceneNo));
    if (seam)
        throw new Error(seam);
    const open = actionExchanges().undecided(scene, board.STORY);
    if (open)
        throw new Error(open);
    const order = scene && actionExchanges().orderProblem(scene, (board.SCENES ?? []).filter(card => card.scene === sceneNo));
    if (order)
        throw new Error(`action_order: scene ${sceneNo} ${order}.`);
}
/**
 * A staged action reports which shot pictures the request carries. Each phase of an exchange (start, change,
 * reaction) must be there: drawn for that phase, distinct from its neighbours, in the request and named in the prompt.
 */
export function localPosePolicy(plan, board) {
    const story = board.STORY;
    return story?.shotVideoVersion === 2 && story.actionPolicyVersion === 1 &&
        plan.tool === 'astra_genai_scene' && plan.args.model === 'minimax-h3';
}
function withActionReferenceCoverage(plan, context) {
    const files = planPictureFiles(plan);
    const board = context.board, scene = contextScene(context);
    const cards = context.sceneMembers ?? [];
    const contract = load(structurePath);
    const phased = [];
    const phasePictures = new Map();
    if (shotComposition().composed(board) && scene) {
        // Required acting poses can also belong to a quiet beat outside a contact exchange.
        // Keep their disclosure in the shot list without inventing an exchange or phase.
        const evidenceFor = (card) => {
            const phases = shotComposition().phases(scene, card);
            if (!localPosePolicy(plan, board))
                return phases;
            return (card.moments ?? []).map(m => phases.find(p => p.momentId === m.id) ?? {
                required: m.referenceUse === 'pose' && m.pictureNeed === 'required',
                momentId: m.id, beat: m.beatKey, phase: undefined, exchange: undefined,
            });
        };
        const shots = cards.flatMap(card => evidenceFor(card).flatMap(phase => {
            if (!phase.required)
                return [];
            const input = plan.requiredPictures?.find(row => row.shotId === card.id && row.momentIds?.includes(phase.momentId));
            if (!input && localPosePolicy(plan, board)) {
                const source = (board.SCENES ?? []).find(s => s.id === card.id);
                const moment = source?.moments?.find(m => m.id === phase.momentId);
                const guide = source?.visual?.guideFrames?.find(g => g.momentIds?.length === 1 && g.momentIds[0] === phase.momentId);
                if (moment?.referenceUse === 'pose' && moment.pictureNeed === 'required' && guide?.required && !guide.cameraAnchor &&
                    !guide.triggers.includes('opening') && guide.path && guide.sha256 && guide.basis &&
                    context.picturePixels?.has(guide.sha256) && plan.promptTemplate && plan.sceneRequest?.prompt) {
                    const file = fs.realpathSync(path.resolve(context.episode, 'storyboard', guide.path));
                    const digest = readImageMetadata(file).sha256;
                    if (digest !== guide.sha256)
                        throw new Error('moment_image_stale: ' + phase.momentId);
                    if (!describesPose(moment.visible))
                        throw new Error('moment_image_unbound: describe the complete action in words for ' + phase.momentId);
                    const pixels = context.picturePixels.get(digest);
                    if ([...files].some(f => f === file || (context.picturePixels?.get(plan.inputs[f]) ?? imagePixelHash(f)) === pixels))
                        throw new Error('action_picture_duplicate: a local pose also occupies a submitted slot');
                    return [{ shotId: String(card.id), path: file, sha256: digest, fileInRequest: false, delivery: 'local_pose_only',
                            exchange: phase.exchange, phase: phase.phase, beat: phase.beat, momentId: phase.momentId }];
                }
            }
            if (!input)
                throw new Error('moment_image_unbound: ' + card.id + '/' + phase.momentId);
            return [{ shotId: String(card.id), path: input.path, fileInRequest: files.has(input.path), exchange: phase.exchange,
                    phase: phase.phase, beat: phase.beat, momentId: phase.momentId }];
        }));
        const exchanges = [...new Set(shots.flatMap(row => row.exchange ? [row.exchange] : []))].map(exchange => ({ exchange,
            shots: shots.flatMap(row => row.exchange === exchange && row.phase ?
                [{ shotId: row.shotId, phase: row.phase, beat: row.beat, momentId: row.momentId }] : []) }));
        const pixels = [...files].map(f => context.picturePixels?.get(plan.inputs[f]) ?? imagePixelHash(f));
        const actionReferenceCoverage = { distinctInputPictures: new Set(pixels).size,
            shots, exchanges, ...(context.unavailableActionFaces ? { unavailableFaces: context.unavailableActionFaces } : {}) };
        const { id: _id, ...body } = planManifest(plan);
        return { ...plan, actionReferenceCoverage, id: hash({ ...body, actionReferenceCoverage }) };
    }
    const shots = cards.map((card, index) => {
        const shotId = String(card.id);
        const source = (board.SCENES ?? []).find(shot => shot.id === shotId) ?? card;
        const phase = actionPhase(source, scene);
        const opening = phase ? source.referenceImage || contract.shotImage(board, source) || (!index && context.speechRoute?.opening) : card.referenceImage;
        if (phase && !opening)
            throw new Error('shot_image_required: draw ' + shotId + ' (' + phase.exchange + ' ' + phase.phase + ') with shot_image.');
        const file = fs.realpathSync(path.resolve(context.episode, 'storyboard', String(opening)));
        if (!phase) {
            verifyImageFile(file);
            return { shotId, path: file, fileInRequest: files.has(file) };
        }
        const label = shotId + ' shows the ' + phase.phase + ' of the exchange "' + phase.exchange + '"';
        // shot_image records what a picture was drawn from: on the card's picture source, or on its start frame.
        const record = Object.values(source.pictureSources ?? {}).find(pin => pin.image === opening);
        const frame = source.visual?.frames;
        if (!record?.basis && !(frame?.start === opening && frame?.startBasis))
            throw new Error('action_picture_unrecorded: ' + label + ' and its picture ' + opening +
                ' has no record of the phase it was drawn for. Make it with shot_image. An attached picture takes one shot_image editExisting pass.');
        if (record?.basis && record.opening !== phase.opening || openingImageStale(board, source, String(opening)))
            throw new Error('action_picture_stale: ' + label + ' and its picture was drawn before that phase or its opening was set. Draw it again with shot_image.');
        if (!files.has(file)) {
            const seam = cards.length > 1 ? actionExchanges().safeStart(scene, cards, index || 1) : undefined;
            throw new Error('action_image_unbound: ' + label + ' and ' + plan.tool + ' does not receive its picture.' +
                (seam ? ' Split the scene into parts at ' + String(cards[seam].id) + ', which keeps each exchange whole, and replan each part.' :
                    ' Free a picture slot or choose an operation that takes every shot picture.'));
        }
        const pictureKey = phase.exchange + '\n' + imagePixelHash(file);
        const previous = phasePictures.get(pictureKey);
        if (previous)
            throw new Error('action_picture_duplicate: ' + previous + ' and ' + shotId + ' of the exchange "' + phase.exchange +
                '" show the same pixels. Draw each phase as its own instant.');
        phasePictures.set(pictureKey, shotId);
        phased.push({ shotId, shotNo: index + 1, exchange: phase.exchange, phase: phase.phase, beat: phase.beat, file });
        return { shotId, path: file, fileInRequest: true, exchange: phase.exchange, phase: phase.phase };
    });
    if (phased.length) {
        // On a shot-video board the other phases of an exchange are other calls, and the call view keeps the scene's
        // other shots with no scene number. Their drawn pictures are compared all the same.
        if (shotVideo().isShotVideo(board)) {
            const storyOrder = new Map((board.SCENES ?? []).map((card, at) => [String(card.id), at]));
            for (const card of board.SCENES ?? []) {
                const phase = card.scene === undefined && !cards.some(own => own.id === card.id) ? actionPhase(card, scene) : undefined;
                const picture = phase && phased.some(row => row.exchange === phase.exchange) && (card.referenceImage || contract.shotImage(board, card));
                const file = picture && path.resolve(context.episode, 'storyboard', String(picture));
                if (!file || !fs.existsSync(file))
                    continue;
                const previous = phasePictures.get(phase.exchange + '\n' + imagePixelHash(fs.realpathSync(file)));
                if (!previous)
                    continue;
                const [first, second] = [previous, String(card.id)].sort((a, b) => storyOrder.get(a) - storyOrder.get(b));
                throw new Error('action_picture_duplicate: ' + first + ' and ' + second + ' of the exchange "' + phase.exchange +
                    '" show the same pixels. Draw each phase as its own instant.');
            }
        }
        // The model is told which instant each of these pictures shows, in the planner's prompt and in a stored one: inside
        // that shot's own passage where the prompt marks its shots, else in shot order.
        const sent = typeof plan.args.prompt === 'string' ? plan.args.prompt : plan.sceneRequest?.prompt ?? '';
        const marks = [...sent.matchAll(/\[Shot (\d+)\]|(?:^|\n)[ \t]*Shot (\d+):/g)].map(mark => ({ no: Number(mark[1] ?? mark[2]), at: mark.index }));
        const cuts = sent.split('Then cut directly.');
        const passage = (no) => {
            const at = marks.findIndex(mark => mark.no === no);
            if (at >= 0)
                return sent.slice(marks[at].at, marks[at + 1]?.at ?? sent.length);
            return !marks.length && cuts.length === cards.length ? cuts[no - 1] : undefined;
        };
        const namedReferences = (Array.isArray(plan.args.references) && /\{[\w.-]+\}/.test(sent) ? plan.args.references : [])
            .flatMap(ref => typeof ref.id === 'string' && typeof ref.imagePath === 'string' && fs.existsSync(ref.imagePath) ? [{ id: ref.id, file: fs.realpathSync(ref.imagePath) }] : []);
        let cursor = 0;
        for (const row of phased) {
            const words = actionExchanges().phaseWords(scene, row.phase, 'video'), own = passage(row.shotNo);
            const at = own === undefined ? sent.indexOf(words, cursor) : own.includes(words) ? cursor : -1;
            if (at < 0)
                throw new Error('action_phase_unstated: the video prompt does not say that ' + row.shotId + ' opens on the ' + row.phase +
                    ' of the exchange "' + row.exchange + '". Add this sentence to shot ' + row.shotNo + ': ' + words);
            if (own === undefined)
                cursor = at + words.length;
            // Where the request names its pictures, that shot also names the picture the sentence speaks of.
            const named = namedReferences.find(ref => ref.file === row.file);
            if (named && !(own ?? sent).includes('{' + named.id + '.'))
                throw new Error('action_picture_unnamed: ' + row.shotId + ' opens on the ' + row.phase + ' of the exchange "' + row.exchange +
                    '" and the video prompt never names its picture in shot ' + row.shotNo + '. Add: Use {' + named.id + '.image} as the composition guide for this shot.');
        }
    }
    const distinctInputPictures = new Set([...files].map(file => plan.inputs[file] ?? verifyImageFile(file).sha256)).size;
    if (!distinctInputPictures && plan.execution === 'server')
        throw new Error('action_image_input_required: this operation has no bound picture for the staged action. Plan a compatible image input on the selected model.');
    const exchanges = [...new Set(phased.map(row => row.exchange))].map(exchange => ({ exchange,
        shots: phased.filter(row => row.exchange === exchange).map(({ shotId, phase, beat }) => ({ shotId, phase, beat })) }));
    const actionReferenceCoverage = { distinctInputPictures, shots, ...(exchanges.length ? { exchanges } : {}),
        ...(context.unavailableActionFaces ? { unavailableFaces: context.unavailableActionFaces } : {}) };
    const { id: _id, ...body } = planManifest(plan);
    return { ...plan, actionReferenceCoverage, id: hash({ ...body, actionReferenceCoverage }) };
}
/** Hand a scene composed as one LTX MSR render to the GenAI scene adapter: the references become a cast and references
 * named after what they show, each shot opens on its own picture, and the numbered prompt names its inputs. Anything the
 * scene mode cannot carry is refused with its shot, role and frame. */
function genaiSceneArgs(sceneTool, args, scene, openingPath, storyboard, slots, script, selection) {
    // A timed scene's pictures were mapped with the scene (ending and timed pictures are refused there). A single untimed shot
    // reaches here with the image lane's own end-frame and keyframe fields, which scene mode cannot carry either.
    const request = 'shots' in scene ? scene : undefined;
    const options = ['referenceStrength', 'referenceFrames', 'skipStage2', 'negativePrompt', 'guidanceScale', 'nagScale', 'nagAlpha', 'nagTau',
        'lora', 'numGeneratedKeyframes', 'numInferenceSteps', 'guidance', ...(request ? [] : ['lastFramePath', 'lastFrameUri', 'keyframes'])]
        .filter(key => args[key] !== undefined && args[key] !== null);
    if (options.length)
        throw new Error('scene_inputs_unsupported: ' + sceneTool + ' takes no ' + options.join(', '));
    const shotImage = (shotId, index) => {
        if (index === 0)
            return openingPath;
        const start = request?.images.find(pin => pin.shotId === shotId && pin.role === 'start' && !pin.reference)?.path;
        const guide = request?.shotReferenceImages?.find(item => item.shotId === shotId)?.path;
        return start ?? (guide ? fs.realpathSync(path.resolve(storyboard, guide)) : undefined);
    };
    const shots = (request ? request.shots.map(shot => ({ shotId: shot.shotId, frames: shot.endFrame - shot.startFrame })) : [scene])
        .map((shot, index) => {
        const imagePath = shotImage(shot.shotId, index);
        return { id: shot.shotId, frames: shot.frames, ...(imagePath ? { imagePath } : {}) };
    });
    const composed = sceneArgsFromComposed({ prompt: String(args.prompt), slots, script, shots,
        references: args.references ?? [] });
    const { keys, ...projected } = composed;
    checkSceneVoices(projected);
    const parsed = genaiSceneSchema.parse({ model: selection.model, ...projected, resolution: args.resolution, fps: args.fps,
        ...(args.seed === undefined ? {} : { seed: args.seed }), generateAudio: args.generateAudio, reserveUsd: args.reserveUsd,
        outputPath: args.outputPath, filename: args.filename });
    // The gateway measures the prompt after it numbers the names; refuse here before any file is uploaded.
    const length = resolveScenePlaceholders(parsed.prompt, sceneLabels(parsed)).length, limit = genaiScenePromptLimit(String(selection.model));
    if (length > limit)
        throw new Error(`scene_prompt_too_long: scene prompt runs ${length} characters after numbering; ${selection.model} takes at most ${limit}. Shorten the wording while keeping all scene members`);
    return { keys, args: parsed };
}
/** The planner's names with the numbers the gateway gives the references they point at. */
function relabelSlots(slots, keys, labels) {
    return slots.map(slot => ({ key: slot.key, label: labels[keys.find(item => item.label === slot.label)?.key ?? ''] ?? slot.label }));
}
/** Where each submitted picture sits in the request's numbered reference list, and whose it is. */
function numberedImages(args, bindings = [], speakers = [], cast, episode, firstShot) {
    const list = Array.isArray(args.referenceImagePaths) ? args.referenceImagePaths
        : Array.isArray(args.references) ? args.references.map(ref => ref?.imagePath) : [];
    const positions = Array.isArray(args.openingPositions) ? args.openingPositions : [];
    const panel = (file) => file ? fs.realpathSync(path.resolve(episode, 'storyboard', file)) : undefined;
    const taken = new Set();
    return bindings.filter(binding => binding.submitted).map(binding => {
        const scene = binding;
        const at = list.findIndex((file, index) => !taken.has(index) && file === binding.path);
        if (at >= 0)
            taken.add(at);
        const number = at < 0 ? undefined : at + 1;
        const person = cast.find(person => [panel(person.face?.path), panel(person.bodyPath)].includes(binding.path));
        const owner = scene.character ?? speakers.find(speaker => number && speaker.imageIndices?.includes(number))?.speaker
            ?? positions.find(row => number && row.images.includes(number))?.character ?? person?.character;
        const guide = binding.id === 'start' || binding.id === 'end' || Boolean(scene.shotId && binding.id === scene.shotId + '-composition');
        // A legacy binding calls every panel "character"; its id ends in the panel name.
        const role = binding.role !== 'character' ? binding.role
            : owner && binding.id.includes(owner + '-') ? binding.id.slice(binding.id.lastIndexOf(owner + '-') + owner.length + 1)
                : person && panel(person.face?.path) === binding.path ? 'face' : 'image';
        return { number, owner: guide ? undefined : owner, role, id: binding.id, shotId: scene.shotId ?? (binding.id === 'start' ? firstShot : undefined), guide };
    });
}
/** Character pictures the scene's cards and scene record name that its GenAI request leaves out, each with the reason. */
function omittedCharacterPictures(context, members, sent, cast) {
    const board = context.board;
    const registry = board.SB_DOC?.characters;
    const actors = (Array.isArray(registry) ? registry : Object.entries(registry ?? {}).map(([id, actor]) => ({ ...actor, id })));
    const local = (file) => { const full = path.resolve(context.episode, 'storyboard', file); return fs.existsSync(full) ? fs.realpathSync(full) : undefined; };
    const owners = new Map();
    for (const actor of actors)
        for (const file of [actor.imageUrl, ...Object.values(actor.panels ?? {})])
            if (typeof file === 'string' && local(file))
                owners.set(local(file), actor.id);
    const named = [];
    for (const ref of board.STRUCTURE?.scenes?.find(scene => scene.no === context.sceneNo)?.speakerReferences ?? [])
        if (ref.path)
            named.push({ where: 'scene ' + context.sceneNo, file: ref.path, character: ref.character });
    for (const card of (board.SCENES ?? []).filter(card => card.scene === context.sceneNo)) {
        const member = members.find(shot => shot.id === card.id);
        for (const ref of card.visual?.references ?? [])
            if (['character', 'bystander', 'face', 'outfit'].includes(ref.role ?? '') && ref.use !== 'image' && ref.path)
                named.push({ where: String(card.id), file: ref.path, character: ref.character });
        for (const pin of card.timeline?.images ?? [])
            if (['face', 'outfit'].includes(pin.role ?? '') && pin.path)
                named.push({ where: String(card.id), file: pin.path, character: pin.character });
        for (const person of member ? requiredCharacters(member) : [])
            for (const file of [person.face?.path, person.bodyPath])
                if (file)
                    named.push({ where: String(card.id), file, character: person.character });
    }
    const seen = new Set();
    return named.flatMap(({ where, file, character }) => {
        const full = local(file), key = where + ' ' + file;
        if (!full || sent.has(full) || seen.has(key))
            return [];
        seen.add(key);
        const owner = character ?? owners.get(full);
        if (owner && members.some(card => (card.visual?.references ?? []).some(ref => ref.character === owner && ref.path && /sheet-[a-f0-9]{64}\.png$/.test(ref.path) && sent.has(local(ref.path) ?? '') &&
            path.dirname(local(ref.path)) === (characterPanels().panelRegistration(full)?.folder ?? path.dirname(full)))))
            return [];
        return [`scene_reference_omitted: ${where} ${file} is not sent; ` + (owner && !cast.has(owner)
                ? `this render voices no line of ${owner}'s, so the shot pictures carry their look`
                : 'the scene sends at most two character pictures')];
    });
}
function shotLineage(context) {
    if (!shotComposition().composed(context.board))
        return {};
    const cards = context.storedBoard.SCENES?.filter(s => context.shotIds?.includes(s.id)) ?? [];
    const sourceShotIds = [...new Set(cards.flatMap(card => [card.id, ...shotComposition().sourceIds(card)]).filter(id => id !== context.part))];
    const sourceBeatKeys = [...new Set(cards.flatMap(card => shotComposition().keys(card)))];
    return { ...(sourceShotIds.length ? { sourceShotIds } : {}), ...(sourceBeatKeys.length ? { sourceBeatKeys } : {}) };
}
function takeTransactions(plan, context, auth) {
    const episode = plan.episode;
    const root = shotComposition().composed(context.board) && productionParents(episode).at(-1);
    if (!root)
        return (update) => videoTransaction(episode, state => update(state, state, episode), auth.openingSpendUsd);
    const file = path.join(root, 'storyboard/scenes.js');
    const { evaluateWindowScript } = load('../../skills/_shared/scenes-vm.js');
    const board = evaluateWindowScript(fs.readFileSync(file, 'utf8'), { filename: file });
    const ownerAuth = authorization({ ...context, board, production: board.PRODUCTION ?? {} });
    auth.maxConcurrent = Math.min(auth.maxConcurrent, ownerAuth.maxConcurrent);
    auth.maxUsd = Math.min(auth.maxUsd, ownerAuth.maxUsd);
    return (update) => videoTransaction(root, owner => videoTransaction(episode, state => {
        const result = update(state, owner, root);
        const { sceneNo, part, sourceShotIds, sourceBeatKeys, requestId } = plan;
        const job = state.jobs[requestId];
        // An adapter can refuse its inputs before any provider submission.
        owner.copyAttempts ??= {};
        if (!job) {
            delete owner.copyAttempts[plan.id];
            return result;
        }
        owner.copyAttempts[plan.id] = { sceneNo, part, sourceShotIds, sourceBeatKeys, requestId,
            store: path.relative(root, episode), target: path.resolve(String(plan.args.outputPath), String(plan.args.filename)),
            reserveUsd: job.reserveUsd, status: job.status, settledUsd: job.settledUsd };
        return result;
    }, auth.openingSpendUsd), ownerAuth.openingSpendUsd);
}
// Flow publishes dispatching under the same episode lock. A downloaded take
// moves into the normal job list before its channel entry says completed.
function pendingFlowAttempts(root, owner, requestId) {
    if (path.basename(path.dirname(root)) !== 'episodes')
        return [];
    const files = localSources(root);
    const session = files.optional(path.join(files.channel, '.work/google-flow/session.json'));
    if (!session)
        return [];
    const attempts = [];
    const jobs = session.jobs;
    for (const [id, job] of Object.entries(jobs)) {
        if (job.episode !== files.base || ['draft', 'not_sent', 'completed'].includes(job.phase))
            continue;
        if (owner.jobs[id]?.tool === 'google_flow_video')
            continue;
        if (id === requestId)
            throw new Error('request_id_conflict: Flow already dispatched this request');
        attempts.push(job.attempt ?? job.source);
    }
    return attempts;
}
function takeHistory(episode, state, root, owner, requestId) {
    const jobs = new Map();
    const plans = new Map();
    const outputs = new Set();
    const stores = new Map([[episode, state], [root, owner]]);
    for (const [id, entry] of Object.entries(owner.copyAttempts ?? {})) {
        const folder = path.resolve(root, entry.store);
        const filename = path.join(folder, '.work/video-routing/state.json');
        if (!stores.has(folder) && fs.existsSync(filename)) {
            if (!within(path.join(root, '.work'), fs.realpathSync(filename)))
                throw new Error('video_state_invalid: retake store outside the original episode');
            stores.set(folder, JSON.parse(fs.readFileSync(filename, 'utf8')));
        }
        const latest = stores.get(folder)?.jobs[entry.requestId];
        if (latest?.planId === id) {
            entry.status = latest.status;
            entry.settledUsd = latest.settledUsd;
        }
        outputs.add(entry.target);
        jobs.set(id, entry);
        plans.set(id, entry);
    }
    for (const [folder, store] of stores)
        for (const job of Object.values(store.jobs)) {
            if (jobs.has(job.planId))
                continue;
            if (!/^[0-9a-f]{64}$/.test(job.planId))
                throw new Error('video_state_invalid: malformed retake plan ID');
            const file = path.join(folder, '.work/video-routing/plans', job.planId + '.json');
            jobs.set(job.planId, job);
            const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
            outputs.add(path.resolve(String(plan.args.outputPath), String(plan.args.filename)));
            plans.set(job.planId, plan);
        }
    return { outputs, jobs: [...jobs.values()], plans: [...plans.values(), ...pendingFlowAttempts(root, owner, requestId)] };
}
export function previousAttempts(plan, prior) {
    const parts = (p) => [p.part ?? 'A', ...p.sourceShotIds ?? []];
    const calls = prior.filter(p => p.sceneNo === plan.sceneNo);
    // V2 shot IDs are episode-wide. Beat keys are scene-local and survive regrouping or an ID change.
    const used = parts(plan).map(id => (plan.sourceBeatKeys?.length && /^s\d+$/.test(id) ? prior : calls)
        .filter(p => parts(p).includes(id)).length);
    for (const key of plan.sourceBeatKeys ?? [])
        used.push(calls.filter(p => p.sourceBeatKeys?.includes(key)).length);
    return Math.max(...used);
}
function resolveH3ContinuationParent(context, continuation) {
    const episodeRoot = fs.realpathSync(context.episode);
    const boardDir = path.join(context.episode, 'storyboard');
    const withinEpisode = (target) => target === episodeRoot || target.startsWith(episodeRoot + path.sep);
    if ('previousVideoId' in continuation && continuation.previousVideoId) {
        throw new Error('extend_receipt_required: episode H3 extend requires a local 544p parent receipt via continuation.previousShotId or continuation.sourceVideoPath');
    }
    if ('sourceVideoPath' in continuation && continuation.sourceVideoPath) {
        const clipPath = fs.realpathSync(path.resolve(boardDir, continuation.sourceVideoPath));
        if (!withinEpisode(clipPath))
            throw new Error('extend_parent_invalid: continuation.sourceVideoPath must stay inside the episode');
        const parent = resolveH3ExtendParent(clipPath + '.astra-genai.json');
        return { parent, previousShotId: undefined, parentCard: undefined };
    }
    const previousShotId = 'previousShotId' in continuation ? continuation.previousShotId : undefined;
    if (!previousShotId)
        throw new Error('extend_parent_invalid: specify previousShotId or sourceVideoPath in continuation');
    const storedBoard = (context.storedBoard ?? context.board);
    const shots = storedBoard.SCENES ?? [];
    const currId = context.shotIds?.[0] ?? context.shotId;
    const playback = load(structurePath).outline(storedBoard, 'outline').playback.map(row => row.no - 1);
    const currPos = playback.findIndex(idx => shots[idx]?.id === currId);
    if (currPos <= 0)
        throw new Error(`extend_parent_invalid: ${currId} has no immediately preceding shot to extend`);
    const prevCard = shots[playback[currPos - 1]];
    const currCard = shots[playback[currPos]];
    if (prevCard?.id !== previousShotId) {
        throw new Error(`extend_parent_invalid: continuation.previousShotId "${previousShotId}" must name the immediately preceding shot (${prevCard?.id ?? 'none'}) in playback order`);
    }
    if (prevCard.scene !== currCard.scene) {
        throw new Error(`extend_parent_invalid: ${previousShotId} belongs to scene ${prevCard.scene}; H3 extend continues a shot within the same scene (${currCard.scene})`);
    }
    if (currCard.shot?.location?.continuityBreak) {
        throw new Error(`extend_parent_invalid: ${currId} declares a continuityBreak and cannot extend ${previousShotId} without a cut`);
    }
    if (prevCard.shot?.location?.id && currCard.shot?.location?.id && prevCard.shot.location.id !== currCard.shot.location.id) {
        throw new Error(`extend_parent_invalid: ${currId} moves to location ${currCard.shot.location.id} from ${prevCard.shot.location.id}`);
    }
    if (['broll', 'outro'].includes(String(prevCard.type ?? '')) || prevCard.visual?.reuse) {
        throw new Error(`extend_parent_invalid: ${previousShotId} is not a generated video shot`);
    }
    const report = readVideoProduction(context.episode);
    const selectedRow = Object.values(report.selectedPartVideos ?? {}).find(row => row?.status === 'selected' && row.shotIds?.includes(previousShotId));
    let relClip;
    if (selectedRow) {
        if (selectedRow.selection === 'edit') {
            throw new Error(`extend_parent_invalid: ${previousShotId}'s selected take is a local edited composite; extend_544 requires an untrimmed raw 544p H3 gateway take`);
        }
        if (Array.isArray(selectedRow.shotIds) && selectedRow.shotIds.length > 1 && selectedRow.shotIds.at(-1) !== previousShotId) {
            throw new Error(`extend_parent_invalid: ${previousShotId} is not the last shot of its paired take (${selectedRow.shotIds.join('+')}); extend from the last shot only`);
        }
        relClip = selectedRow.clip;
    }
    else if (typeof prevCard.visual?.video?.clip === 'string' && prevCard.visual.video.clip.trim()) {
        relClip = prevCard.visual.video.clip.trim();
    }
    if (!relClip) {
        throw new Error(`extend_parent_required: render and select a completed 544p H3 take for ${previousShotId} before planning its continuation ${currId}`);
    }
    const clipPath = fs.realpathSync(path.resolve(boardDir, relClip));
    if (!withinEpisode(clipPath))
        throw new Error(`extend_parent_invalid: ${previousShotId}'s take path escapes the episode directory`);
    const parent = resolveH3ExtendParent(clipPath + '.astra-genai.json');
    const fps = parent.receipt.native.fps;
    if (typeof prevCard.edit?.out === 'number' && prevCard.edit.out * fps < parent.receipt.native.frames - 0.5) {
        throw new Error(`extend_parent_edit_trimmed: ${previousShotId} trims its tail at edit.out=${prevCard.edit.out}s (${Math.round(prevCard.edit.out * fps)}f < ${parent.receipt.native.frames}f); extend_544 continues from the untrimmed checkpoint tail and would jump`);
    }
    return { parent, previousShotId, parentCard: prevCard };
}
function suggestH3ExtendAdvice(context) {
    const storedBoard = (context.storedBoard ?? context.board);
    const shots = storedBoard.SCENES ?? [];
    const currId = context.shotIds?.[0] ?? context.shotId;
    if (!currId)
        return;
    let playback;
    try {
        playback = load(structurePath).outline(storedBoard, 'outline').playback.map(row => row.no - 1);
    }
    catch {
        return;
    }
    const currPos = playback.findIndex(idx => shots[idx]?.id === currId);
    if (currPos <= 0)
        return;
    const prevCard = shots[playback[currPos - 1]];
    const currCard = shots[playback[currPos]];
    if (!prevCard?.id || prevCard.scene !== currCard?.scene)
        return;
    if (currCard.shot?.location?.continuityBreak || ['broll', 'outro'].includes(String(prevCard.type ?? '')) || prevCard.visual?.reuse)
        return;
    const owner = storedBoard.STRUCTURE?.scenes?.find(s => s.no === currCard.scene);
    const shotMoments = load('../../skills/storyboard/references/shot-moments.js');
    if (!shotMoments.sameCamera?.(prevCard, currCard, owner))
        return;
    let readyParent = false;
    try {
        const report = readVideoProduction(context.episode);
        const row = Object.values(report.selectedPartVideos ?? {}).find(r => r?.status === 'selected' && r.selection !== 'edit' && r.shotIds?.at(-1) === prevCard.id && r.clip);
        if (row?.clip) {
            resolveH3ExtendParent(path.resolve(context.episode, 'storyboard', row.clip) + '.astra-genai.json');
            readyParent = true;
        }
    }
    catch { /* advisory only */ }
    return {
        code: 'h3_extend_available',
        detail: `Shot ${currId} continues the same camera setup from ${prevCard.id}. To chain seamlessly via H3 extend_544 (22-frame latent continuation, 102..323 frames), set videoDirection.continuation: { previousShotId: "${prevCard.id}" }` +
            (readyParent ? ' (a completed 544p parent take is ready).' : ` after rendering and selecting a 544p H3 take for ${prevCard.id}.`),
    };
}
function buildH3Plan(input, context, persist) {
    if (!context.sceneMembers?.length || !context.sceneDirection)
        throw new Error('scene_direction_required: author the storyboard scene before planning H3');
    if (context.speechRoute?.mode === 'generated')
        throw new Error('voice_lane_required: model-generated dialogue needs Gemini Omni, Veo or Seedance image-to-video with scene frames');
    const selection = context.selection;
    const { pacing: takePacing, h3BackgroundMusic: takeMusic, ...options } = z.object({ pacing: h3PacingSchema.optional(), h3BackgroundMusic: z.boolean().optional(), seed: z.number().int().optional(), generateAudio: z.boolean().optional(), reserveUsd: z.number().nonnegative().optional(),
        model: z.literal('minimax-h3').optional(), resolution: z.string().optional(), referenceImageShortEdge: h3ReferenceImageShortEdge.optional(),
        numInferenceSteps: h3InferenceSteps.optional(), holdToMinDuration: z.boolean().optional(), outputPath: z.string().optional(), filename: z.string().optional() }).strict().parse(input.args);
    if (options.resolution && selection.resolution && options.resolution !== selection.resolution)
        throw new Error('model_selection_mismatch: resolution');
    const { sound } = context.sceneDirection;
    const direction = sceneVideoDirectionSchema.parse({ ...context.sceneDirection,
        sound: typeof sound === 'string' && !sound.trim() ? undefined : sound });
    const shotContinuation = context.shot.visual?.video?.continuation;
    const continuation = direction.continuation ?? shotContinuation;
    if (continuation) {
        if (context.sceneMembers.length !== 1)
            throw new Error('scene_inputs_unsupported: H3 extend requires one continuous shot');
        if (direction.sourceVideoPath || direction.motionReferencePaths?.length || direction.actionGuides?.length)
            throw new Error('scene_inputs_unsupported: H3 extend cannot be combined with sourceVideoPath, motionReferencePaths, or actionGuides');
    }
    const extendResolved = continuation ? resolveH3ContinuationParent(context, continuation) : undefined;
    const extendOpts = extendResolved
        ? { receiptPath: extendResolved.parent.receiptPath, parentJobId: extendResolved.parent.generationId, previousShotId: extendResolved.previousShotId, parentCard: extendResolved.parentCard }
        : undefined;
    if (shotComposition().composed(context.board) && context.sceneMembers.length > 1 &&
        (takePacing && takePacing.seconds !== direction.durationSeconds || !context.nativeEpisodeSpeech || options.generateAudio === false))
        throw new Error('group_capacity: use the agreed duration and native H3 soundtrack');
    const pacing = takePacing ?? direction.h3Pacing;
    // Keep historical native-score receipts readable. New scene soundtracks carry
    // dialogue and diegetic sound; the selected recording is mixed in post.
    const h3BackgroundMusic = false;
    if (options.generateAudio !== false && (takeMusic === true || context.sceneMusicDecision === 'native'))
        throw new Error('scene_music_conflict: native score is for existing takes; use a Lyria recording or no score for a new take');
    const outputPath = episodeOutputPath(context.episode, options.outputPath ?? 'storyboard/video');
    const members = context.sceneMembers;
    const compose = (draft) => composeH3Scene(context.episode, context.board, members, direction, h3BackgroundMusic, {
        ...options, resolution: selection.resolution ?? options.resolution, reserveUsd: options.reserveUsd ?? input.maxCostUsd,
        outputPath, filename: options.filename ?? input.requestId + '.mp4'
    }, draft, context.speechRoute?.opening, pacing, context.nativeEpisodeSpeech, extendOpts);
    const draft = input.prompt ?? direction.prompt;
    const h3 = compose(draft);
    // A draft that needs shot.visibleText to be read may send the planner's own request and nothing else.
    const owner = context.board.STRUCTURE?.scenes.find(scene => scene.no === context.sceneNo);
    const refusal = h3.draftRefusal ?? (draft && owner && draftSpeechRefusal(owner, members, draft));
    if (refusal && h3.modelPrompt !== compose().modelPrompt)
        throw refusal;
    const { args, timeline, modelPrompt, labels } = h3;
    checkSceneVoices(args);
    verifyDistinctSamples(args.cast.flatMap(member => member.voicePath ? [{ speaker: member.id, path: member.voicePath }] : []));
    const limit = genaiScenePromptLimit('minimax-h3');
    if (Array.from(modelPrompt).length > limit)
        throw new Error('scene_prompt_too_long: H3 accepts ' + limit + ' characters. Keep all original shots in one prompt.');
    const pictures = new Map();
    const parentInputs = extendResolved ? {
        [extendResolved.parent.videoPath]: extendResolved.parent.sha256,
        [extendResolved.parent.receiptPath]: createHash('sha256').update(fs.readFileSync(extendResolved.parent.receiptPath)).digest('hex'),
    } : {};
    const inputs = { ...h3.inputs, ...parentInputs, ...inputFiles(args, context.episode, pictures) }, quote = quoteVideo('astra_genai_scene', args);
    const sent = new Set();
    const describePicture = (key, role, file) => {
        sent.add(file);
        const meta = pictures.get(file);
        return { key, label: labels[key], role, width: meta?.width ?? null, height: meta?.height ?? null,
            shortEdge: meta ? Math.min(meta.width, meta.height) : null };
    };
    const referenceImages = [
        ...args.cast.flatMap(member => member.images.map(image => describePicture(member.id + '.' + image.role, image.role, image.imagePath))),
        ...args.references.map(ref => describePicture(ref.id + '.image', ref.role, ref.imagePath)),
        ...args.shots.flatMap(shot => shot.imagePath ? [describePicture(shot.id + '.image', 'shot', shot.imagePath)] : []),
    ];
    const warnings = [...h3.warnings, ...cameraMoveUnknownWarnings(context.sceneMembers), 'scene_opening_untimed: H3 uses composition references. Inspect the opening, closing and spatial bridge in the take.',
        'scene_cut_timing_model_paced: H3 receives the ordered camera directions and one scene duration. It paces the action within each beat.',
        ...omittedCharacterPictures(context, context.sceneMembers, sent, new Set(args.cast.map(member => member.id)))];
    if (input.maxCostUsd !== undefined && quote.reserveUsd > input.maxCostUsd)
        throw new Error('video_quote_exceeded');
    const planContinuation = extendResolved ? {
        ...(extendResolved.previousShotId ? { previousShotId: extendResolved.previousShotId } : {}),
        sourceVideoPath: path.relative(path.join(context.episode, 'storyboard'), extendResolved.parent.videoPath).split(path.sep).join('/'),
        parentJobId: extendResolved.parent.generationId,
        parentSha256: extendResolved.parent.sha256,
    } : undefined;
    const body = { ...shotLineage(context), version: 1, episode: context.episode, sceneNo: input.sceneNo, ...(input.part ? { part: input.part } : {}), shotId: context.shotId, shotIds: timeline.shotIds,
        requestId: input.requestId, wholeScene: true, tool: 'astra_genai_scene', selection, source: context.source, contextRevision: context.revision,
        args, h3BackgroundMusic, viewingIntent: h3.viewingIntent, sourceArgs: input.args, inputs, quote, execution: 'server', speechRoute: context.speechRoute, ...(planContinuation ? { continuation: planContinuation } : {}), ...(h3.voiceContinuity ? { voiceContinuity: h3.voiceContinuity } : {}), sceneDurationSeconds: args.shots[0].frames / timeline.fps,
        sceneRequest: { ...timeline, sceneNo: input.sceneNo, prompt: modelPrompt, sceneMode: true, modelPacedCuts: true,
            ...(direction.sound ? { sceneDirection: { emotion: direction.emotion, sound: direction.sound } } : {}) },
        ...(warnings.length ? { directionWarnings: warnings } : {}),
        ...(input.maxCostUsd === undefined ? {} : { maxCostUsd: input.maxCostUsd }), ...(input.purpose ? { purpose: input.purpose } : {}),
        ...(input.basedOnRequestId ? { basedOnRequestId: input.basedOnRequestId } : {}), ...(input.changeNote ? { changeNote: input.changeNote } : {}) };
    // Advice sits beside the plan, outside the body an approval signs.
    const unsent = [];
    if (extendResolved) {
        unsent.push({ code: 'h3_extend_overlap_clock', detail: 'H3 extend_544 pins the parent clip\'s trailing 22 frames (~0.92 s). Place the first spoken line after a brief beat (~1.8 s on the untrimmed segment clock) so the pinned opening does not clip the opening syllable.' });
    }
    else if (members.length === 1 && !direction.sourceVideoPath && !direction.actionGuides) {
        const extendHint = suggestH3ExtendAdvice(context);
        if (extendHint)
            unsent.push(extendHint);
    }
    if (!args.sourceVideoPath && !extendResolved && (options.referenceImageShortEdge !== undefined || options.numInferenceSteps !== undefined && options.numInferenceSteps !== 6))
        unsent.push({ code: 'h3_draft_controls', detail: 'The H3 draft workflow chooses reference sizing and uses six steps. Only source video edits send custom values.' });
    if (args.sourceVideoPath)
        unsent.push({ code: 'edit_reference_order_local',
            detail: 'The edit gateway validates the source slot, frame count, dimensions and sampling. Picture, voice and motion labels in this preview follow the submitted file order. The gateway does not echo those labels or the prompt.' });
    if (direction.stagedAction) {
        for (const shot of h3.viewingIntent.shots) {
            // A cut at the opening sets up this card. A second setup needs its own picture
            // when its insert or reverse angle carries information the viewer must see.
            const laterSetup = /(?:\bthen\s+|[.;]\s+)(?:cut (?:back |closer )?to (?:an? |the )?(?:close[- ]?up|insert|wide|reverse|overhead|two[- ]shot)\b|reverse to\b)/i;
            if (laterSetup.test(shot.modelAction))
                unsent.push({ code: 'action_cut_within_shot',
                    detail: shot.shotId + ' describes another camera setup inside one shot. If that view carries the action or response, give it a storyboard card and its own composition picture.' });
        }
    }
    const plan = { ...body, id: hash(body), promptGuidance: { ...promptGuidance('astra_genai_scene', 'minimax-h3'), advice: unsent, referenceImages },
        promptTemplate: h3.template, promptSlots: Object.entries(labels).map(([key, label]) => ({ key, label })) };
    return persist ? saveVideoPlan(plan) : plan;
}
/** The service keeps the plan's identity and lineage; the engine compiles its own request. */
function buildQuotedPlan(input, context, tool, quoted) {
    if (!context.sceneMembers?.length || !context.sceneDirection)
        throw new Error('scene_direction_required: author the ' + VIDEO_ADAPTERS[tool].engine + ' scene before planning');
    const { selection } = context;
    const direction = sceneVideoDirectionSchema.parse({ ...context.sceneDirection, ...(input.prompt === undefined ? {} : { prompt: input.prompt }) });
    const composed = quoted.compile({ episode: context.episode, board: context.board, members: context.sceneMembers, direction, selection, args: input.args,
        requestId: input.requestId, maxCostUsd: input.maxCostUsd, output: folder => episodeOutputPath(context.episode, folder) });
    const { args, timeline, quote } = composed;
    const body = { ...shotLineage(context), version: 1, episode: context.episode, sceneNo: input.sceneNo, ...(input.part ? { part: input.part } : {}), shotId: context.shotId, shotIds: timeline.shotIds,
        requestId: input.requestId, wholeScene: true, tool, selection, source: context.source, contextRevision: context.revision,
        args, sourceArgs: input.args, inputs: inputFiles(args, context.episode), quote, execution: 'server', speechRoute: context.speechRoute,
        ...(context.authoredTurns?.length ? { authoredTurns: context.authoredTurns } : {}),
        ...(direction.prompt === undefined ? {} : { authoredPrompt: direction.prompt }),
        sceneDurationSeconds: args.durationSeconds, ...(composed.voiceContinuity ? { voiceContinuity: composed.voiceContinuity } : {}), sceneRequest: { ...timeline, sceneNo: input.sceneNo, prompt: args.prompt, modelPacedCuts: true },
        ...(input.maxCostUsd === undefined ? {} : { maxCostUsd: input.maxCostUsd }), ...(input.purpose ? { purpose: input.purpose } : {}),
        ...(input.basedOnRequestId ? { basedOnRequestId: input.basedOnRequestId } : {}), ...(input.changeNote ? { changeNote: input.changeNote } : {}) };
    return { ...body, id: hash(body), promptGuidance: { ...promptGuidance(tool, selection.model), advice: [] }, promptTemplate: composed.template, promptSlots: composed.slots };
}
function buildVideoPlan(input, { context, tool, sceneTool, explicitH3Operation }, persist, fitStep = 0) {
    const shotSourceVideo = context.shot.visual?.video?.sourceVideoPath;
    const boardSourceVideo = context.sceneDirection?.sourceVideoPath ?? shotSourceVideo;
    if (boardSourceVideo && tool !== 'wan_edit' && !(tool === 'higgsfield_scene' && context.selection.model === HIGGSFIELD_MUSE) && !(sceneTool && context.selection.model === 'minimax-h3'))
        throw new Error('scene_inputs_unsupported: the selected scene adapter cannot edit a source video. Use compatible motion references or compose the action in the shot pictures.');
    if (tool === 'wan_edit' && boardSourceVideo) {
        if (input.args.sourceVideoPath !== undefined)
            throw new Error('scene_image_scope: declare sourceVideoPath once on the storyboard');
        const resolved = fs.realpathSync(path.resolve(context.episode, 'storyboard', boardSourceVideo));
        input = { ...input, args: { ...input.args, sourceVideoPath: resolved } };
    }
    const quoted = tool ? lifecycleFor(tool)?.quoted : undefined;
    if (tool && quoted)
        return buildQuotedPlan(input, context, tool, quoted);
    if (sceneTool && context.selection.model === 'minimax-h3')
        return buildH3Plan(input, context, persist);
    const sourceArgs = input.args;
    const speakers = context.speechRoute.speakers;
    const opening = context.speechRoute.opening;
    if (!opening)
        throw new Error('scene_speech_opening: author the scene opening image before planning');
    const openingPath = fs.realpathSync(path.resolve(context.episode, 'storyboard', opening));
    if (context.sceneMembers?.some(member => {
        const video = member.visual?.video;
        return video?.omniReferenceTaskType && video.omniReferenceTaskType !== 'reference';
    }) || input.args.omniReferenceTaskType && input.args.omniReferenceTaskType !== 'reference')
        throw new Error('scene_speech_route: an edit task cannot replace scene generation');
    // Gateway pricing needs a declared reservation. Hosted adapters compute their quote
    // from the catalogue and must never receive this accounting field on the wire.
    if (context.selection.engine === 'astra-genai' && input.maxCostUsd !== undefined && input.args.reserveUsd === undefined)
        input = { ...input, args: { ...input.args, reserveUsd: input.maxCostUsd } };
    const quoteFor = (tool, args, museCtx) => {
        const quote = quoteVideo(tool, args, museCtx);
        if (input.maxCostUsd !== undefined && quote.reserveUsd > input.maxCostUsd)
            throw new Error('video_quote_exceeded: selected adapter requires $' + quote.reserveUsd + ', request maximum is $' + input.maxCostUsd);
        return quote;
    };
    const scene = context.sceneDirection && sceneVideoDirectionSchema.parse(context.sceneDirection);
    if (context.sceneOwnsFrames) {
        const media = ['references', 'images', 'keyframes', 'imagePath', 'imageUri', 'lastFramePath', 'lastFrameUri', 'sourceImagePath', 'lastImagePath', 'firstFramePath', 'firstFrameImagePath', 'lastFrameImagePath', 'referenceImagePaths', 'referenceImageUrls', 'referenceVideoTaskIds', 'referenceVideoUrls', 'referenceVideoPaths', 'referenceAudioPaths', 'previousVideoId'];
        const override = media.find(key => Object.hasOwn(input.args, key));
        if (override)
            throw new Error('scene_image_scope: author ' + override + ' on the storyboard before planning this scene');
    }
    const shotContinuation = context.shot.visual?.video?.continuation;
    const continuation = scene?.continuation ?? shotContinuation;
    if (continuation) {
        if ('previousShotId' in continuation && continuation.previousShotId)
            throw new Error('scene_inputs_unsupported: continuation.previousShotId is supported only on gateway MiniMax H3; use sourceVideoPath or previousVideoId here');
        if (tool !== 'muse_extend' && tool !== 'wan_extend')
            throw new Error('scene_inputs_unsupported: continuation requires muse_extend or wan_extend');
        if (tool === 'wan_extend' && 'previousVideoId' in continuation && continuation.previousVideoId)
            throw new Error('scene_inputs_unsupported: wan_extend requires a local sourceVideoPath, not previousVideoId');
        if (input.args.sourceVideoPath !== undefined || input.args.previousVideoId !== undefined)
            throw new Error('scene_image_scope: declare continuation once on the storyboard');
        if ('sourceVideoPath' in continuation && continuation.sourceVideoPath) {
            const resolved = fs.realpathSync(path.resolve(context.episode, 'storyboard', continuation.sourceVideoPath));
            input = { ...input, args: { ...input.args, sourceVideoPath: resolved } };
        }
        else if ('previousVideoId' in continuation && continuation.previousVideoId) {
            input = { ...input, args: { ...input.args, previousVideoId: continuation.previousVideoId } };
        }
    }
    const take = { ...shotLineage(context), speechRoute: context.speechRoute, ...(explicitH3Operation ? { explicitOperation: explicitH3Operation } : {}), ...(continuation ? { continuation } : {}), ...(input.maxCostUsd !== undefined ? { maxCostUsd: input.maxCostUsd } : {}), sceneNo: input.sceneNo, ...(input.part ? { part: input.part } : {}), shotIds: context.shotIds, ...(scene ? { sceneDurationSeconds: Number(context.shot.duration) } : {}), ...(input.purpose ? { purpose: input.purpose } : {}), ...(input.basedOnRequestId ? { basedOnRequestId: input.basedOnRequestId } : {}), ...(input.changeNote ? { changeNote: input.changeNote } : {}) };
    const { selection } = context;
    const maxMotionRefs = tool === 'wan_reference' ? wanModelSpec(selection.model).maxReferenceVideos
        : (tool === 'wan_edit' || tool === 'wan_extend') ? wanModelSpec(selection.model).maxEditExtendExtraVideos
            : tool.startsWith('muse_') ? museModelSpec(selection.model).maxReferenceVideos
                : tool === 'kling_reference' ? klingModelSpec(selection.model).maxReferenceVideos
                    : 3;
    if (scene?.motionReferencePaths && scene.motionReferencePaths.length > maxMotionRefs)
        throw new Error(`scene_inputs_unsupported: ${tool} accepts at most ${maxMotionRefs} motion reference videos`);
    const motionReferences = scene?.motionReferencePaths?.map(file => {
        if (!['fasth3_omni_reference', 'astra_genai_reference', 'seedance_reference', 'muse_reference', 'muse_extend', 'wan_reference', 'wan_edit', 'wan_extend', 'kling_reference'].includes(tool))
            throw new Error('scene_inputs_unsupported: this operation cannot submit a motion reference video');
        const resolved = fs.realpathSync(path.resolve(context.episode, 'storyboard', file));
        return { path: resolved, sha256: createHash('sha256').update(fs.readFileSync(resolved)).digest('hex') };
    });
    const cast = (context.sceneMembers ?? [context.shot]).flatMap(requiredCharacters);
    if (cast.length && (!tool || !VIDEO_ADAPTERS[tool]))
        throw new Error('character_inputs_unsupported: the selected route cannot verify the required character inputs');
    const sourceBinder = tool ? VIDEO_ADAPTERS[tool]?.bindCharacterSources : undefined;
    if (cast.some(person => person.face?.taskId) && !sourceBinder)
        throw new Error('character_face_source_unsupported: the selected adapter cannot use a Seedance original for facial identity');
    if (selection.engine === 'seedance') {
        const { seedanceMedia } = load(shared);
        const media = seedanceMedia(context.shot, context.sceneMembers, context.storedBoard ?? context.board, path.join(context.episode, 'storyboard'));
        if (input.args.realFaceInput === false && (media.realFaceInput === true || cast.some(person => person.face || person.bodyView === 'sheet') && media.realFaceInput !== false))
            throw new Error('character_inputs_mismatch: the request cannot disable the storyboard portrait declaration');
        for (const key of ['referenceVideoPaths', 'referenceAudioPaths']) {
            const paths = media[key];
            if (Array.isArray(paths))
                media[key] = paths.map(file => path.resolve(context.episode, 'storyboard', file));
        }
        input = { ...input, args: { ...media, ...input.args } };
    }
    if (motionReferences) {
        if (input.args.referenceVideoPaths !== undefined)
            throw new Error('scene_image_scope: declare motion reference videos once on the scene');
        input = { ...input, args: { ...input.args, referenceVideoPaths: motionReferences.map(ref => ref.path) } };
    }
    const lines = (context.shot.narration ?? [])
        .filter(line => line.tts?.trim());
    const promptProfile = scenePromptProfile(tool, selection.model);
    if (selection.engine === 'gemini-omni' && scene?.fps !== undefined && scene.fps !== 24)
        throw new Error('scene_video_timing: Gemini Omni requires a 24 fps timeline');
    const physicalSpeech = lines.some(line => line.delivery !== 'voiceover');
    const needsModelVoice = ['veo', 'gemini-omni'].includes(selection.engine) && physicalSpeech;
    const modelVoice = scene?.dialogueVoice === 'model_generated' && physicalSpeech;
    if (modelVoice && !promptProfile.allowsGeneratedVoice)
        throw new Error('voice_lane_required: model-generated dialogue needs Gemini Omni, Veo or Seedance image-to-video with scene frames');
    if (needsModelVoice && !modelVoice)
        throw new Error('voice_lane_required: Veo and Gemini Omni cannot condition dialogue on a character voice. If a generated voice is acceptable, set videoDirection.dialogueVoice to model_generated for this scene.');
    if (modelVoice && input.args.generateAudio === false)
        throw new Error('scene_dialogue_audio_required: the selected model needs audio enabled to speak the authored dialogue');
    const boardPrompt = sceneProductionPrompt(scene, selection, tool && VIDEO_ADAPTERS[tool]?.operation || selection.operation);
    if (input.prompt === undefined && boardPrompt !== undefined)
        input = { ...input, prompt: boardPrompt };
    if (input.prompt !== undefined) {
        if (!input.prompt.trim())
            throw new Error('scene_prompt_empty: write the prompt, or leave it out for the composed one');
        if (input.prompt.length > 32_000)
            throw new Error('prompt_too_long: a prompt takes at most 32000 characters');
    }
    if (tool === 'astra_genai_msr' && (!lines.length || lines.some(line => line.delivery === 'voiceover')))
        throw new Error('msr_speech_route: MSR performs dialogue only. Use image2video for a silent shot, and a route with a native soundtrack for narration or an inner thought');
    const allDeliveriesNative = Boolean(tool && nativeAllDeliveries(tool, selection.model));
    // One render carries either a native performance or an external voiceover track, so a cut that mixes them is split first.
    if (!allDeliveriesNative && (scene || sceneTool) && lines.some(l => l.delivery === 'voiceover') && lines.some(l => l.delivery !== 'voiceover'))
        throw new Error('scene_video_mixed_delivery: this route cannot perform narration or an inner thought next to spoken dialogue. Choose a route with a native soundtrack for every line, or split the shot');
    // A silent hosted reference call uses its subject pictures without any voice sample.
    if (tool && VENDOR_REFERENCE_TOOLS.includes(tool) && lines.some(line => line.delivery === 'voiceover'))
        throw new Error(`reference_speech_route: ${tool} cannot bind a voiceover to a visible speaker`);
    const visual = context.shot.visual;
    const silentPicture = allDeliveriesNative ? lines.length === 0 : !lines.some(line => line.delivery === 'on_screen' || line.delivery === 'off_screen');
    const supportsAudioToggle = tool === 'astra_genai_img2video' || tool === 'astra_genai_reference' || (tool === 'astra_genai_text2video' && selection.model === 'minimax-h3') || tool === 'minimax_img2video' || tool === 'seedance_img2video' && SEEDANCE_MODEL_SPECS[(selection.model ?? DEFAULT_SEEDANCE_MODEL)]?.audio || Boolean(tool && HOSTED_VIDEO_ROUTES[tool]?.soundtrack);
    // Voiceover pictures use their own timed speech track.
    const sound = context.shot.sound;
    const shotNotes = sceneShotNotes(context.shot);
    const owners = context.board.STRUCTURE?.scenes;
    const cards = context.board.SCENES?.filter(card => card.scene === context.shot.scene) ?? [];
    const index = cards.findIndex(card => card.id === context.shot.id);
    const cameraWording = microCameraWording(tool, selection.model);
    // A beat the scene leaves to the model is reported beside the plan, not inside the signed warnings.
    const cameraUnset = load('../../skills/storyboard/references/scene-direction.js').cameraState(owners?.find(owner => owner.no === context.shot.scene), context.shot) === 'unset';
    const sceneRows = !scene && resolvedDirection(owners?.find(owner => owner.no === context.shot.scene), index < 0 ? [context.shot] : cards.slice(0, index + 1)).shots.at(-1);
    const sceneAttributes = sceneRows && withMicroWording(sceneRows, cameraWording);
    const cardPlan = context.shot.shot;
    // Leaving a beat's camera to the model is a direction of its scene: the card compiles, without a camera sentence.
    const hasDirection = cameraUnset || shotNotes.action || shotNotes.end || shotNotes.sound || shotNotes.beats.length || lines.length ||
        (sceneAttributes && Object.keys(sceneAttributes).length) || cardPlan?.size || cardPlan?.angle || cardPlan?.depth ||
        cardPlan?.arrangement || cardPlan?.cutRole || cardPlan?.composition || cardPlan?.eyeline || cardPlan?.techniques ||
        context.shot.visual?.camera;
    const writtenAudio = scene?.sound || shotNotes.sound || input.args.prompt || (!scene && !hasDirection && visual?.video?.prompt);
    const requestsSilence = /(?:^|\bAudio:\s*)silent\b/i.test(String(writtenAudio ?? '').trim());
    const generateAudio = input.args.generateAudio ?? (sound?.audioSource !== 'speech' && !requestsSilence);
    const includeEffects = supportsAudioToggle && lines.length === 0 && generateAudio === true;
    // Apply the standing MSR-to-I2V rule to old reference-frame boards without rewriting their media. A GenAI scene always
    // opens on its opening picture, so a speaking reference-frame card is read the same way there.
    let shot = tool === 'astra_genai_img2video' && (silentPicture || sceneTool) && visual?.frames?.mode === 'reference'
        ? { ...context.shot, visual: { ...visual, frames: { mode: 'first', start: visual.frames.start },
                references: visual.references ?? [] } } : context.shot;
    const video = visual?.video;
    const rawCast = context.board.SB_DOC?.characters;
    const names = Object.fromEntries((Array.isArray(rawCast) ? rawCast : []).map(c => [c.id, String(c.name ?? '')]));
    const performanceInputs = {};
    const mode = silentPicture ? 'voiceover' : tool && VIDEO_ADAPTERS[tool]?.voice === 'supplied' ? 'audio_conditioned' : 'native';
    const measureAudio = (line) => {
        const audio = line.audio;
        if (mode === 'native' || !audio?.path || !audio.sha256)
            return null;
        const file = path.resolve(context.episode, 'storyboard', audio.path);
        if (!fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== audio.sha256)
            return null;
        const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8', timeout: 10000 }));
        if (!Number.isFinite(seconds) || seconds <= 0)
            return null;
        performanceInputs[file] = audio.sha256;
        return seconds;
    };
    const timedSubject = scene && context.sceneMembers?.some(member => member.timeline?.images?.some(p => ['face', 'outfit'].includes(p.role)));
    const subjectReferences = Boolean(timedSubject || hasVideoSubjectReferences(shot));
    const imageWithReferences = tool === 'astra_genai_img2video' && selection.model !== 'minimax-h3' && (subjectReferences || hasSubjectInput(input.args.references));
    const bindDialogueSeparately = (imageWithReferences || tool === 'astra_genai_reference' || tool === 'seedance_reference' || tool === 'fasth3_omni_reference' || tool === 'muse_reference' || tool === 'muse_extend' || tool === 'wan_reference' || tool === 'kling_reference') && !silentPicture && input.args.generateAudio !== false;
    const silentSuffix = silentPicture
        ? `No speech or vocalization. All visible mouths stay closed; ${includeEffects
            ? 'include natural ambience for the location and sound effects from the visible actions.'
            : 'perform the planned silent action.'}` : '';
    // The board prompt is compiled to the adapter's own limit, so it can go out as written: hand-shortened
    // prompts can discard a planned move, as in mochi_bo EP05 s0015.
    const promptLimit = sceneTool ? genaiScenePromptLimit(String(selection.model))
        : (tool === 'astra_genai_reference' || ((tool === 'astra_genai_img2video' || tool === 'astra_genai_text2video') && selection.model === 'minimax-h3')) ? 8000
            : tool === 'astra_genai_msr' || tool === 'astra_genai_img2video' ? 2000
                : tool ? videoPromptLimit(tool) : undefined;
    const source = { action: shotNotes.action, end: shotNotes.end, sound: shotNotes.sound };
    const compileFor = (budget) => compileVideoPrompt(withSceneCamera(shot, owners, cameraWording), source, names, { cameraUnset, mode, measureAudio, bindDialogueSeparately, sceneAttributes: sceneAttributes || undefined,
        ...(budget ? { maxCharacters: budget - (silentSuffix ? silentSuffix.length + 1 : 0) } : {}) });
    let compiled = !scene && (hasDirection || !video?.prompt) ? compileFor(promptLimit) : undefined;
    const withPrompt = (prompt) => {
        const args = typeof prompt === 'string' ? { ...input.args, prompt } : input.args;
        return silentSuffix ? { ...args, ...(supportsAudioToggle ? { generateAudio: includeEffects } : {}),
            prompt: [args.prompt, silentSuffix].filter(Boolean).join(' ') } : args;
    };
    let callArgs = withPrompt(compiled?.prompt ?? video?.prompt);
    if (input.args.prompt !== undefined && (scene || input.args.prompt !== video?.prompt))
        throw new Error('scene_video_prompt: edit story_scene.videoDirection and the authored dialogue to revise the scene');
    const members = context.sceneMembers ?? [];
    const bindTurns = Boolean(bindDialogueSeparately || tool === 'astra_genai_msr' || tool === 'astra_genai_reference' || tool === 'muse_reference' || tool === 'muse_extend' || tool === 'wan_reference' || tool === 'kling_reference' || tool && VENDOR_REFERENCE_TOOLS.includes(tool));
    const bindOpening = tool === 'astra_genai_msr' || tool === 'astra_genai_img2video' && selection.model !== 'minimax-h3' && subjectReferences;
    const guideMode = tool && (takesOpeningGuide(tool) || acceptsGuidedReferences(tool)) && tool !== 'astra_genai_msr' ? 'composition' :
        tool === 'astra_genai_img2video' && selection.model === 'ltx-2.5-22b-distilled' && members.length === 1 ? 'background' : undefined;
    const adapterPicSlots = tool ? pictureInputs(tool, selection.model)?.slots : undefined;
    const guideLimit = tool === 'seedance_reference'
        ? SEEDANCE_MODEL_SPECS[(selection.model ?? DEFAULT_SEEDANCE_MODEL)]?.referenceImages[1]
        : tool === 'gemini_omni_reference' ? OMNI_IMAGES
            : (tool?.startsWith('muse_') || tool?.startsWith('wan_') || tool?.startsWith('kling_')) ? adapterPicSlots
                : (guideMode === 'composition' ? 9 : undefined);
    const prepared = scene && context.timed ? prepareSceneRequest(context.sceneNo, members, scene, context.episode, lines, { bindDialogue: bindTurns, bindOpening, suffix: silentSuffix, guideMode, guideLimit,
        orderedGuides: tool === 'seedance_reference' && guideLimit ? { adapter: 'seedance', limit: guideLimit } :
            tool === 'gemini_omni_reference' ? { adapter: 'gemini-omni', limit: OMNI_IMAGES } :
                tool === 'astra_genai_reference' && adapterPicSlots ? { adapter: 'astra-genai', limit: adapterPicSlots } :
                    (tool === 'muse_reference' || tool === 'muse_extend') && adapterPicSlots ? { adapter: 'muse', limit: adapterPicSlots } :
                        (tool === 'wan_reference' || tool === 'wan_edit') && adapterPicSlots ? { adapter: 'wan', limit: adapterPicSlots } :
                            tool === 'kling_reference' && adapterPicSlots ? { adapter: 'kling', limit: adapterPicSlots } : undefined,
        sceneMode: Boolean(sceneTool), fitStep, nativeAllDeliveries: allDeliveriesNative,
        profile: promptProfile, cameraWording: microCameraWording(tool, selection.model),
        namedReferencesOnly: tool === 'seedance_reference' || tool === 'muse_reference' || tool === 'muse_extend' || tool === 'wan_reference' || tool === 'kling_reference' || Boolean(tool && HOSTED_VIDEO_ROUTES[tool]?.subjectAssets) }, request => {
        try {
            return bindSceneAdapter(request, tool ?? 'host_external', selection.model, shot, input.args, context.episode, selection.resolution);
        }
        catch (error) {
            // The scene is composed as one LTX MSR render; a refusal names the adapter the plan is for.
            if (sceneTool && error instanceof SceneInputError)
                throw new SceneInputError(sceneTool, error.sceneRequest, error.missing, error.model, error.resolution);
            throw error;
        }
    }, context.board) : undefined;
    const sceneRequest = prepared?.request;
    const legacyCoverage = scene && !prepared ? sceneCoverage(members, scene, context.board, context.sceneNo, microCameraWording(tool, selection.model)) : undefined;
    const sceneCamera = prepared?.camera ?? (legacyCoverage && sceneCameraDirection([], commonCameraWords(legacyCoverage.common)));
    const timedImages = prepared?.mapped.timedImages;
    if (scene) {
        if (prepared) {
            shot = prepared.mapped.shot;
            callArgs = { ...withPrompt(''), ...prepared.mapped.args, prompt: prepared.providerPrompt };
        }
        else {
            const coverage = legacyCoverage;
            const notes = sceneShotNotes(members[0]);
            const details = [...Object.entries(coverage.common).filter(([key]) => key !== 'camera' && key !== 'cameraPolicy').map(([key, row]) => attributeWords(key, row)),
                shotVisualWords(members[0], coverage.shots[0], coverage.common, notes.end), notes.blocking, notes.action, ...notes.beats,
                notes.sound && 'Sound: ' + notes.sound,
                !coverage.common.soundPerspective && coverage.shots[0].soundPerspective && attributeWords('soundPerspective', coverage.shots[0].soundPerspective)].filter(Boolean);
            const sourceSound = load('../../skills/_shared/music-spotting.js').sourceMusicDirection(context.board, context.sceneNo);
            const sceneText = [scenePromptText(scene, sceneCamera?.instruction, [...new Set(details)].join(' '), lines, bindTurns, promptProfile), sourceSound].filter(Boolean).join(' ');
            callArgs = withPrompt(bindOpening ? sceneText : openingPrompt(sceneText, scene.openingPositions, index => formatReferenceLabel(promptProfile.referenceLabels, 'image', index)));
        }
    }
    if (tool === 'seedance_reference' && !silentPicture) {
        if (input.args.generateAudio === false)
            throw new Error('scene_dialogue_audio_required: this shot has native spoken dialogue');
        callArgs = { ...callArgs, generateAudio: true };
    }
    if (silentPicture)
        checkVoiceoverDirection(String(callArgs.prompt ?? ''), lines, true);
    // The direction record describes the prompt the planner composes from the board. An authored prompt is sent in its place
    // and is not read for direction, so its record names the author's text, leaves out the settings the planner writes into
    // its own prompt and carries no reading or warning of a prompt this request does not send.
    const replaced = input.prompt !== undefined;
    const sourcePrompt = replaced ? input.prompt : scene ? String(callArgs.prompt) : compiled?.prompt ?? (typeof video?.prompt === 'string' ? video.prompt : '');
    const outsidePrompt = (bindings = []) => {
        const kept = bindings.filter(binding => binding.via !== 'prompt');
        return kept.length ? { directionBindings: kept } : {};
    };
    const boardCamera = shot.visual?.camera ?? {};
    const rawPrompt = input.args.prompt ?? video?.prompt;
    const drift = !scene && !compiled && !replaced && typeof rawPrompt === 'string' ? cameraDrift(rawPrompt, String(boardCamera.movement ?? '')) : null;
    const driftWarning = drift ? [`camera_move_${drift}: the ${input.args.prompt === undefined ? 'saved' : 'explicit'} prompt ${drift === 'missing' ? 'omits' : 'contradicts'} the planned move. Board direction: ${cameraMoveWords(boardCamera)}`] : [];
    const directionOf = (c) => replaced ? { sourcePrompt, directionWarnings: [], ...outsidePrompt(c?.directionBindings), ...(c ? { performance: c.performance } : {}) } :
        c ? { sourcePrompt, directionBindings: c.directionBindings, directionWarnings: c.warnings, performance: c.performance } :
            { sourcePrompt, directionWarnings: [input.args.prompt !== undefined ? 'Explicit args.prompt bypasses storyboard direction compilation; inspect the submitted prompt against the icons.' :
                        'Only an archived prompt is available for this card; add structured action to recompile from current attributes.', ...driftWarning] };
    const cutWarnings = sceneRequest?.modelPacedCuts
        ? ['scene_cut_timing_model_paced: The generator receives cut order without frame-accurate timing. Check the output against the recorded cut frames.']
        : [];
    if (sceneRequest)
        cutWarnings.push(...sceneTransitionWarnings(sceneRequest.cuts, input.prompt, lines.flatMap(line => line.tts ? [line.tts] : [])));
    // Scene mode opens each later shot on its composition image; the first opens on the scene opening.
    for (const guide of (sceneRequest?.shotReferenceImages ?? []).filter(item => !sceneTool || item.shotId === sceneRequest?.shotIds[0])) {
        if (!guide.submitted)
            cutWarnings.push('shot_reference_omitted: ' + guide.shotId + ' receives no composition image. ' + guide.reason);
    }
    // Scene mode takes one picture per shot: an ending or a timed picture inside a shot is not sent, and is named here.
    for (const pin of sceneTool ? sceneRequest?.images.filter(image => !image.reference && ['end', 'keyframe'].includes(image.role)) ?? [] : [])
        cutWarnings.push(`scene_picture_omitted: ${pin.shotId} ${pin.role} picture at frame ${pin.frame} is not sent; scene mode opens each shot on one picture and the model plays the rest of the shot`);
    if (sceneTool && fitStep)
        cutWarnings.push(`scene_prompt_fitted: to fit ${selection.model}'s ${genaiScenePromptLimit(String(selection.model))}-character prompt cap the scene leaves out ${SCENE_FIT_STEPS.slice(0, fitStep).join('; ')}`);
    if (prepared?.lightingLockDropped)
        cutWarnings.push('scene_lighting_dropped: prompt budget dropped structured lighting locks at the final fit step; shorten shot wording to restore lighting continuity');
    // The scene sends pictures of its speakers only, by the sheet rule for that many, so a panel a shot named can drop out.
    if (sceneTool && sceneRequest)
        cutWarnings.push(...omittedCharacterPictures(context, members, new Set(sceneRequest.images.map(image => image.path)), new Set(sceneRequest.images.flatMap(image => image.character ? [image.character] : []))));
    let direction = sceneCamera ? { sourcePrompt, directionWarnings: [...(replaced ? [] : sceneCamera.warnings), ...cutWarnings],
        ...(replaced ? outsidePrompt(sceneCamera.bindings) : sceneCamera.bindings.length ? { directionBindings: sceneCamera.bindings } : {}) } : directionOf(compiled);
    if (selection.engine === 'host') {
        if (input.tool)
            throw new Error('model_selection_mismatch: host has no server adapter');
        const images = prepareVideoImages('host_external', callArgs, context.shot, context.episode, context.sceneMembers);
        const body = { ...take, version: 1, episode: context.episode, shotId: context.shotId, requestId: input.requestId,
            tool: 'host_external', args: callArgs, ...(sceneRequest ? { sceneRequest } : {}), ...direction, ...(images.imageBindings ? { imageBindings: images.imageBindings, imageHandoff: images.imageHandoff } : {}), selection, source: context.source, contextRevision: context.revision,
            inputs: { ...Object.fromEntries((images.imageBindings ?? []).map(binding => [binding.path, binding.sha256])), ...performanceInputs }, quote: { reserveUsd: 0, estimatedUsd: 0, revision: 'host-allowance-v1', basis: 'External host allowance; limits and actual tool schema must be checked by host; not API enforcement' }, execution: 'host_handoff' };
        const plan = { ...body, id: hash(body), promptGuidance: { ...promptGuidance('host_external', selection.model), advice: [] }, ...(prepared ? { promptProfile } : {}) };
        return persist ? saveVideoPlan(plan) : plan;
    }
    if (!tool)
        throw new Error('Selected deployment has no adapter for this operation');
    let bound = bindSelection(tool, callArgs, selection);
    if (selection.engine === 'seedance' && bound.ratio === undefined && context.board.FORMAT === 'shorts-9x16' &&
        (tool === 'seedance_text2video' || tool === 'seedance_reference' && bound.omniReferenceTaskType === 'reference'))
        bound.ratio = '9:16';
    if (selection.engine === 'muse' && bound.ratio === undefined && context.board.FORMAT === 'shorts-9x16')
        bound.ratio = '9:16';
    if (['veo', 'gemini-omni', LOCAL_DESKTOP_ENGINE].includes(selection.engine) && bound.aspectRatio === undefined && context.board.FORMAT === 'shorts-9x16')
        bound.aspectRatio = '9:16';
    if (selection.engine === 'wan' && ['wan_text2video', 'wan_img2video', 'wan_reference'].includes(tool) && bound.aspectRatio === undefined && context.board.FORMAT === 'shorts-9x16')
        bound.aspectRatio = '9:16';
    const durationPlan = shotVideoTiming(context, tool, bound);
    if (tool === 'seedance_reference' && bound.omniReferenceTaskType === 'edit' && bound.durationSeconds === undefined) {
        bound.durationSeconds = -1;
        delete bound.requiredSeconds; // The finished edit must still cover the plan.
    }
    if (durationPlan.status === 'split_required')
        throw new Error(`video_duration_exceeded: ${context.shotId} needs ${durationPlan.requiredSeconds}s; ${tool} allows ${durationPlan.maxSeconds}s. Generate the scene in parts (story_scene parts) at a completed action, or report the limit for a single shot longer than one call; preserve its dialogue.`);
    // GenAI T2V/I2V: H3 uses 17n+5 frames (124..345 at 24 fps); LTX uses live-backend integer duration covering the shot.
    if ((tool === 'astra_genai_img2video' || tool === 'astra_genai_text2video') && durationPlan.requiredSeconds !== undefined) {
        if (bound.requiredSeconds !== undefined) {
            if (['duration', 'durationSeconds', 'numFrames', 'frames', 'autoDuration', 'audioMaxDuration'].some(key => bound[key] !== undefined))
                throw new Error('requiredSeconds is mutually exclusive with exact duration arguments; supply the shot need or an exact request, not both');
            delete bound.requiredSeconds;
        }
        if (selection.model === 'minimax-h3') {
            if (typeof bound.numFrames === 'number') {
                const snapped = h3CommonFrames({ numFrames: bound.numFrames });
                if (snapped / 24 + 1e-9 < durationPlan.requiredSeconds)
                    throw new Error('video_duration_short: numFrames does not cover the shot at 24 fps');
            }
            else if (typeof bound.duration === 'number') {
                const snapped = h3CommonFrames({ duration: bound.duration });
                if (snapped / 24 + 1e-9 < durationPlan.requiredSeconds)
                    throw new Error(`video_duration_short: ${context.shotId} needs ${durationPlan.requiredSeconds}s but the request covers ${(snapped / 24).toFixed(3)}s`);
            }
            else if (durationPlan.status === 'fits' && durationPlan.request?.numFrames !== undefined) {
                bound.numFrames = durationPlan.request.numFrames;
            }
        }
        else {
            if (typeof bound.duration === 'number' && bound.duration < durationPlan.requiredSeconds)
                throw new Error(`video_duration_short: ${context.shotId} needs ${durationPlan.requiredSeconds}s but the request covers ${bound.duration}s`);
            if (sceneRequest && bound.duration == null && bound.numFrames === undefined &&
                !Number.isInteger(sceneRequest.frameCount / sceneRequest.fps))
                bound.numFrames = sceneRequest.frameCount;
            if (typeof bound.numFrames === 'number') {
                if (bound.numFrames / Number(bound.fps ?? 24) + 1e-9 < durationPlan.requiredSeconds)
                    throw new Error('video_duration_short: numFrames does not cover the shot at the selected fps');
            }
            else
                bound.duration ??= Math.ceil(durationPlan.requiredSeconds);
        }
    }
    // Scene mode renders the next 8k+1 frames and the delivered clip is cut back to the storyboard's frames.
    // A timed scene has its frame count; a single untimed shot takes the length the duration plan just gave the request.
    const sceneFrameCount = !sceneTool ? undefined : sceneRequest?.frameCount ?? (typeof bound.numFrames === 'number' ? bound.numFrames
        : Math.round(Number(typeof bound.duration === 'number' ? bound.duration : context.shot.duration) * Number(bound.fps ?? 24)));
    if (sceneFrameCount !== undefined) {
        const render = genaiSceneFrames(sceneFrameCount);
        if (!(sceneFrameCount > 0))
            throw new Error('scene_duration_required: give scene ' + context.sceneNo + ' a duration before planning it in GenAI scene mode');
        if (render > GENAI_SCENE_FRAMES.max)
            throw new Error(`scene_frames_exceeded: scene ${context.sceneNo} runs ${sceneFrameCount} frames; GenAI scene mode renders at most ${GENAI_SCENE_FRAMES.max}. Revise its timing, or generate the scene in parts (story_scene parts) at a completed action.`);
        delete bound.duration;
        bound.numFrames = render;
    }
    // Legacy boards without a duration keep their exact request. Timed new shots cannot fall back to a short adapter default.
    if (durationPlan.status === 'fits' && VIDEO_ADAPTERS[tool].voice !== 'supplied' && DURATION_TOOLS.includes(tool)) {
        const exact = ['duration', 'durationSeconds', 'numFrames', 'frames', 'autoDuration', 'audioMaxDuration'].some(key => bound[key] !== undefined);
        if (!exact)
            bound = resolveVideoDuration(tool, { ...bound, requiredSeconds: durationPlan.requiredSeconds }).args;
    }
    const bindImages = (args) => {
        if (cast.length && sourceBinder)
            args = sourceBinder(args, cast);
        if (timedImages)
            return { args, imageBindings: timedImages.imageBindings };
        if (sceneRequest && !sceneRequest.images.length)
            return { args, imageBindings: undefined };
        const images = prepareVideoImages(tool, args, shot, context.episode, undefined, Boolean(sceneTool) && fitStep > 0);
        const extra = prepared?.mapped.gatewayKeyframes;
        if (!extra)
            return images;
        return { args: { ...images.args, ...extra.args }, imageBindings: [...(images.imageBindings ?? []), ...extra.imageBindings] };
    };
    if (modelVoice)
        bound.generateAudio = true;
    let images = bindImages(bound);
    const voiceContext = { ...context, shot, msrVoice: genaiSceneVoices(String(selection.model)), modelVoice, briefDelivery: Boolean(sceneTool) && fitStep >= 3,
        legacyVoiceMix: context.legacyVoiceMix, bindSceneTurns: bindTurns && sceneRequest?.modelPacedCuts ? prepared?.bindSceneTurns : undefined };
    // A GenAI scene voices a speaker through a picture of that speaker; the image lane it is composed on says so in its own terms.
    const voiceFor = (callArgs, voiceContext) => {
        try {
            return prepareVideoVoice(tool, callArgs, voiceContext);
        }
        catch (error) {
            if (!sceneTool || !(error instanceof Error) || !error.message.startsWith('voice_lane_required'))
                throw error;
            throw new Error('scene_speech_references: a GenAI scene voices each speaking character through a picture of that character; ' +
                'give every speaker a face panel (character_panel) or keep the lines as voiceover');
        }
    };
    let voice = voiceFor(images.args, voiceContext);
    // Reference descriptions and Audio lines (MSR) come after the compile; when they push the prompt over the limit,
    // the board prompt is compiled once more into the room they leave.
    const submittedLength = typeof voice.args.prompt === 'string' ? openingPrompt(voice.args.prompt, voice.args.openingPositions).length : 0;
    // Keep all authored lines and reference bindings when optional delivery and pacing cues exceed the live prompt budget.
    if (voiceContext.bindSceneTurns && promptLimit && submittedLength > promptLimit) {
        const bindTurns = voiceContext.bindSceneTurns;
        voice = voiceFor(images.args, { ...voiceContext, bindSceneTurns: (prompt, turns) => bindTurns(prompt, turns, false) });
    }
    if (compiled && promptLimit && typeof bound.prompt === 'string' && submittedLength > promptLimit) {
        compiled = compileFor(promptLimit - (submittedLength - bound.prompt.length));
        bound = { ...bound, prompt: withPrompt(compiled.prompt).prompt };
        direction = directionOf(compiled);
        images = bindImages(bound);
        voice = voiceFor(images.args, voiceContext);
    }
    for (const person of cast) {
        for (const panel of [person.face?.path, person.bodyPath]) {
            if (!panel)
                continue;
            const file = fs.realpathSync(path.resolve(context.episode, 'storyboard', panel));
            if (!images.imageBindings?.some(ref => ref.path === file && ref.submitted))
                throw new Error('character_inputs_unsupported: ' + tool + ' cannot carry the required panel for ' + person.character);
        }
        if (person.voiceRequired) {
            const hasKlingBinding = tool === 'kling_reference' && Boolean(voice.voiceContinuity?.klingVoiceBindings?.speakers.some(b => b.speaker === person.character && b.sampleSha256 && b.voiceId));
            const hasAudioBinding = Boolean(voice.voiceContinuity?.speakers.some(s => s.speaker === person.character && s.reference?.provenance === 'pinned_settings_and_bytes' && s.audioIndex));
            if (!hasKlingBinding && !hasAudioBinding) {
                throw new Error('character_voice_required: ' + tool + ' cannot bind the selected voice sample for ' + person.character);
            }
        }
    }
    const imageBindings = sceneRequest && images.imageBindings ? sceneImageBindings(sceneRequest, tool, images.imageBindings) : images.imageBindings;
    // The numbers in a prompt follow the request as it is finally submitted, so names resolve against these bindings.
    const mediaSlots = [];
    let videoAudioCount = 0;
    const wanVideoOffset = (tool === 'wan_edit' || tool === 'wan_extend') && typeof voice.args.sourceVideoPath === 'string' ? 1 : 0;
    if (wanVideoOffset) {
        mediaSlots.push({ name: path.parse(String(voice.args.sourceVideoPath)).name, role: 'motion', index: 1 });
    }
    if (Array.isArray(voice.args.referenceVideoPaths)) {
        for (const [index, file] of voice.args.referenceVideoPaths.entries()) {
            const name = path.parse(String(file)).name;
            mediaSlots.push({ name, role: 'motion', index: wanVideoOffset + index + 1 });
            if (tool === 'fasth3_omni_reference' && fasth3VideoAudioCount([path.resolve(context.episode, String(file))]))
                mediaSlots.push({ name, role: 'soundtrack', index: ++videoAudioCount });
        }
    }
    if (tool === 'seedance_reference') {
        let index = mediaSlots.filter(slot => slot.role === 'motion').length;
        for (const key of ['referenceVideoUrls', 'referenceVideoTaskIds']) {
            const files = voice.args[key];
            if (Array.isArray(files))
                for (const file of files) {
                    const name = key === 'referenceVideoTaskIds' ? String(file) : 'clip-' + createHash('sha256').update(String(file)).digest('hex').slice(0, 12);
                    mediaSlots.push({ name, role: 'motion', index: ++index });
                }
        }
    }
    if (Array.isArray(voice.args.referenceAudioPaths)) {
        for (const [index, file] of voice.args.referenceAudioPaths.entries()) {
            const slot = videoAudioCount + index + 1;
            if (!voice.voiceContinuity?.speakers.some(speaker => speaker.audioIndex === slot))
                mediaSlots.push({ name: path.parse(String(file)).name, role: 'soundtrack', index: slot });
        }
    }
    const numbered = numberedImages(voice.args, imageBindings, voice.voiceContinuity?.speakers, cast, context.episode, String(context.sceneMembers?.[0]?.id ?? shot.id ?? ''));
    const promptSlots = scenePromptSlots(promptProfile.referenceLabels, numbered, voice.voiceContinuity?.speakers, mediaSlots);
    const motionLabels = motionReferences?.map((_, i) => formatReferenceLabel(promptProfile.referenceLabels, 'video', wanVideoOffset + i + 1));
    const cuboidLabels = motionLabels?.filter((_, i) => motionReferences?.[i].path.endsWith('-cuboid.mp4')) ?? [];
    const otherLabels = motionLabels?.filter(label => !cuboidLabels.includes(label)) ?? [];
    const motionDirection = [...cuboidLabels.map(cuboidDirection), ...(otherLabels.length ? ['Use ' + otherLabels.join(', ') +
                ' for camera movement and motion timing. Keep the cast, setting and dialogue from the storyboard.'] : [])].join('\n');
    const cueCards = context.sceneMembers ?? [context.shot];
    if (typeof voice.args.prompt === 'string' && cueCards.some(card => card.openingSound))
        voice = { ...voice, args: { ...voice.args, prompt: withOpeningSoundCues(voice.args.prompt, cueCards) } };
    if (motionDirection)
        voice = { ...voice, args: { ...voice.args, prompt: String(voice.args.prompt) + '\n' + motionDirection } };
    const script = lines.flatMap(line => line.tts ? [line.tts] : []);
    const authored = input.prompt !== undefined;
    let promptIssues;
    if (authored) {
        const composed = String(voice.args.prompt ?? '');
        // The LTX lanes state the opening positions ahead of every prompt, with the names the composed prompt would use.
        const listed = openingPositionsSchema.safeParse(voice.args.openingPositions);
        const positions = !listed.success ? undefined : sceneRequest?.modelPacedCuts && voice.voiceContinuity?.speakers.length
            ? sceneCastProse('', listed.data, voice.voiceContinuity.speakers).positions : listed.data;
        // A line or sentence the planner's own prompt carries is one this model's prompt is expected to carry.
        const carried = (text) => Boolean(text && composed.includes(text));
        const continuous = shotComposition().composed(context.board);
        const sourceSound = load('../../skills/_shared/music-spotting.js').sourceMusicDirection(context.board, context.sceneNo);
        let template = withOpeningSoundCues(input.prompt, cueCards);
        if (continuous)
            template = template.replace(/\[Storyboard camera\]\s*/g, '').replace(/\s*\[\/Storyboard camera\]/g, '');
        if (sourceSound && !template.includes(sourceSound))
            template += '\n' + sourceSound;
        const resolved = resolveScenePrompt(template, promptSlots, { composed, strictReferences: Boolean(input.wholeScene || boardPrompt), header: openingPrompt('', positions),
            limit: promptLimit, schemaLimit: videoPromptLimit(tool),
            lines: lines.map(line => line.tts?.trim()).filter((text) => carried(text)),
            sentences: [{ code: 'text_policy_missing', text: videoTextPolicy() }, { code: 'silent_direction_missing', text: silentSuffix }].filter(sentence => carried(sentence.text)) });
        const refused = resolved.issues.filter(issue => issue.level === 'error');
        if (refused.length)
            throw new Error(refused.map(issue => issue.code + ': ' + issue.detail).join('; '));
        // FastH3 marks spoken text with a tagged language cue on the wire.
        // Use the same ordered-quote validator for both dialects without editing the submitted prompt.
        const validationText = (prompt) => tool === 'fasth3_omni_reference'
            ? prompt.replace(/<d>(?:\[[^\]<>\n]+\] )?([\s\S]*?)<\/d>/g, '“$1”') : prompt;
        const foreignEdit = nonEnglishOutsideQuotes(validationText(resolved.body), script);
        if (foreignEdit)
            throw new Error('video_prompt_language: write directions in English and keep spoken words in quotes');
        const sceneCast = new Map((voice.voiceContinuity?.speakers ?? []).map(person => [person.speaker, person.name]));
        for (const id of [...(scene?.openingPositions ?? []).map(row => row.character), ...cast.map(person => person.character)])
            if (!sceneCast.has(id))
                sceneCast.set(id, names[id] || id);
        assertSceneDialogue(scenePromptTemplate(validationText(resolved.body), promptSlots, '', script).promptTemplate, (allDeliveriesNative ? lines : lines.filter(line => line.delivery !== 'voiceover'))
            .map(line => ({ ...line, inlineCue: line.acting?.direction?.trim() })), Array.from(sceneCast, ([speaker, name]) => ({ speaker, name })), scenePromptTemplate(validationText(composed), promptSlots, '', script).promptTemplate, ['reference_voice', 'model_generated'].includes(voice.voiceContinuity?.strategy ?? ''), continuous, continuous);
        promptIssues = resolved.issues;
        // The adapter validates the author's text as it would its own, then the header is put ahead of it below.
        const roles = (imageBindings ?? []).filter(ref => ref.submitted).flatMap((ref, index) => {
            const number = numbered[index]?.number;
            if (!number || !(scene?.stagedAction || ref.preserve?.length || ref.avoid?.length))
                return [];
            return [formatReferenceLabel(promptProfile.referenceLabels, 'image', number) + ': ' + referenceDescription(ref)];
        });
        const required = [...roles, motionDirection].filter(line => line && !resolved.body.includes(line));
        voice = { ...voice, args: { ...voice.args, prompt: [...required, resolved.body].join('\n'), ...(positions ? { openingPositions: positions } : {}) } };
    }
    let args;
    // A scene with no speaker can carry only its background on the image lane; scene mode then sends the opening as its
    // subject (sceneArgsFromComposed), so the lane's own subject rule reads that opening here and drops it again.
    const lane = voice.args.references;
    const subjectless = Boolean(sceneTool && lane?.length && lane.every(ref => ref.background));
    try {
        args = parseVideoArgs(tool, subjectless ? { ...voice.args, references: [...lane, { imagePath: openingPath, nonCharacter: true }] } : voice.args);
        if (subjectless)
            args.references = args.references.slice(0, -1);
    }
    catch (error) {
        // An adapter's own rule for the author's text comes back as one coded line.
        const issue = authored && error instanceof z.ZodError ? error.issues.find(issue => issue.path[0] === 'prompt') : undefined;
        // A scene is composed on the image lane first; its 5,000-character schema reads as the scene's own, lower limit.
        if (sceneTool && !authored && error instanceof z.ZodError && error.issues.some(issue => issue.path[0] === 'prompt' || /exceeds \d+ characters/.test(issue.message)))
            throw new Error(`scene_prompt_too_long: scene prompt runs ${openingPrompt(String(voice.args.prompt), voice.args.openingPositions).length} characters; ${selection.model} takes at most ${genaiScenePromptLimit(String(selection.model))}. Shorten the wording while keeping all scene members`);
        if (!issue)
            throw error;
        throw new Error(/^[a-z_]+: /.test(issue.message) ? issue.message : 'prompt_refused: ' + issue.message);
    }
    if (authored && args.prompt !== voice.args.prompt)
        promptIssues.push({ level: 'warning', code: 'prompt_whitespace_normalized', detail: 'The preview uses the whitespace accepted by the selected adapter.' });
    if (silentPicture)
        checkVoiceoverDirection(args, lines, true);
    const adaptiveDuration = selection.engine === 'seedance' && args.durationSeconds === -1;
    if (sceneRequest && !sceneRequest.audio && !adaptiveDuration) {
        const frames = typeof args.numFrames === 'number' ? args.numFrames : typeof args.durationSeconds === 'number'
            ? Math.round(args.durationSeconds * sceneRequest.fps) : typeof args.duration === 'number' ? Math.round(args.duration * sceneRequest.fps) : undefined;
        const museSpec = tool.startsWith('muse_') ? museModelSpec(selection.model) : undefined;
        const wanSpec = tool.startsWith('wan_') && tool !== 'wan_edit' ? wanModelSpec(selection.model) : undefined;
        const klingSpec = tool.startsWith('kling_') && tool !== 'kling_draft_upgrade' ? klingModelSpec(selection.model) : undefined;
        const integerSpec = museSpec ?? wanSpec ?? klingSpec;
        const isH3CommonRender = tool === 'astra_genai_reference' || ((tool === 'astra_genai_text2video' || tool === 'astra_genai_img2video') && selection.model === 'minimax-h3');
        const renderFrames = tool === 'fasth3_omni_reference' ? fasth3RenderFrames(sceneRequest.frameCount)
            : isH3CommonRender ? genaiSceneFrames(sceneRequest.frameCount, 'minimax-h3', true)
                : sceneTool ? genaiSceneFrames(sceneRequest.frameCount)
                    : integerSpec ? Math.max(integerSpec.durationRange[0], Math.ceil(sceneRequest.frameCount / sceneRequest.fps - 1e-9)) * sceneRequest.fps
                        : sceneRequest.frameCount;
        if (frames !== undefined && frames !== renderFrames)
            throw new Error('scene_video_timing: adapter ends at frame ' + (frames - 1) + ', storyboard ends at ' + (sceneRequest.frameCount - 1));
    }
    if (Array.isArray(args.openingPositions)) {
        const positions = args.openingPositions;
        const opening = openingPrompt(String(args.prompt), positions);
        if (!authored && sceneRequest?.modelPacedCuts && voice.voiceContinuity?.speakers.length) {
            const prose = sceneCastProse(opening, positions, voice.voiceContinuity.speakers);
            args.openingPositions = prose.positions;
            args.prompt = prose.prompt;
        }
        else
            args.prompt = opening;
    }
    if (!authored && !Array.isArray(args.openingPositions) && sceneRequest?.modelPacedCuts && voice.voiceContinuity?.speakers.length)
        args.prompt = sceneCastProse(String(args.prompt), scene?.openingPositions ?? [], voice.voiceContinuity.speakers).prompt;
    if (VIDEO_ADAPTERS[tool].voice === 'supplied' && typeof args.audioPath === 'string' && durationPlan.requiredSeconds !== undefined) {
        const sourceSeconds = ltxApiAudioSeconds(path.resolve(context.episode, args.audioPath));
        const fps = Number(args.fps ?? args.frameRate ?? 24);
        let playable = sourceSeconds;
        if (tool === 'astra_audio2video') {
            const window = Math.min(sourceSeconds - Number(args.audioStartTime ?? 0), Number(args.audioMaxDuration ?? Infinity));
            playable = Math.min(window, args.numFrames === undefined ? (8 * Math.floor((window * fps - 1) / 8) + 1) / fps : Number(args.numFrames) / fps);
        }
        else if (tool === 'astra_genai_desktop_audio2video' || tool === 'ltx_desktop_audio2video') {
            playable = desktopAudioWindow(args, sourceSeconds).playbackSeconds;
        }
        if (playable + 0.001 < durationPlan.requiredSeconds)
            throw new Error(`video_duration_short: ${context.shotId} needs ${durationPlan.requiredSeconds}s but its supplied audio covers ${playable.toFixed(3)}s of video`);
    }
    const isH3Common = tool === 'astra_genai_reference' || ((tool === 'astra_genai_text2video' || tool === 'astra_genai_img2video') && selection.model === 'minimax-h3');
    if (!adaptiveDuration && durationPlan.status === 'fits') {
        const fps = durationPlan.limits?.frameRate ?? 1;
        const frames = isH3Common
            ? h3CommonFrames({ numFrames: typeof args.numFrames === 'number' ? args.numFrames : undefined, duration: typeof args.duration === 'number' ? args.duration : null })
            : typeof args.numFrames === 'number' ? args.numFrames : typeof args.duration === 'number' && durationPlan.limits?.frameRate
                ? framesForSeconds(args.duration, fps) : undefined;
        const requested = frames !== undefined ? frames / fps : args.durationSeconds;
        if (typeof requested === 'number' && requested + 1e-9 < durationPlan.requiredSeconds)
            throw new Error(`video_duration_short: ${context.shotId} needs ${durationPlan.requiredSeconds}s but the request covers ${requested}s. Use requiredSeconds or revise the shot timing.`);
    }
    // Seconds this request plays: an exact frame count, a duration, or the adapter's own default.
    const playFps = durationPlan.limits?.frameRate, playFrames = isH3Common
        ? h3CommonFrames({ numFrames: typeof args.numFrames === 'number' ? args.numFrames : undefined, duration: typeof args.duration === 'number' ? args.duration : null })
        : typeof args.numFrames === 'number' ? args.numFrames
            : typeof args.duration === 'number' && playFps ? framesForSeconds(args.duration, playFps) : tool === 'astra_genai_msr' ? 121 : undefined;
    const playSeconds = playFrames !== undefined && playFps ? playFrames / playFps : typeof args.durationSeconds === 'number' ? args.durationSeconds : undefined;
    const speechFit = durationPlan.speech && playSeconds !== undefined && playSeconds > 0 && durationPlan.limits && lines.some(line => line.delivery !== 'voiceover')
        ? nativeSpeechFit(shot, playSeconds, durationPlan.limits, context.board.STORY?.language) : undefined;
    const foreign = typeof args.prompt === 'string' ? nonEnglishOutsideQuotes(tool === 'fasth3_omni_reference' ? args.prompt.replace(/<d>[^<>]*<\/d>/g, '') : args.prompt, script) : null;
    if (foreign)
        throw new Error(`video_prompt_language: "${foreign}" sits outside quotation marks. Write the video prompt in English; only dialogue, inside quotes, uses the video's language.`);
    args.outputPath = episodeOutputPath(context.episode, typeof args.outputPath === 'string' ? args.outputPath : '.work/video');
    args.filename ??= `video-${input.requestId}.mp4`;
    let planTool = tool;
    // The author edits the planner's names; the scene request carries its own, keyed by the same reference numbers.
    const composed = { prompt: String(args.prompt), positions: args.openingPositions };
    let sceneKeys;
    if (sceneTool) {
        ({ args, keys: sceneKeys } = genaiSceneArgs(sceneTool, args, sceneRequest ?? { shotId: context.shotId, frames: sceneFrameCount }, openingPath, path.join(context.episode, 'storyboard'), promptSlots.slots, script, selection));
        planTool = sceneTool;
    }
    const inputs = { ...inputFiles(args, context.episode), ...performanceInputs };
    const assets = HOSTED_VIDEO_ROUTES[tool]?.subjectAssets;
    if (assets) {
        const paths = args[assets.parameter];
        const registry = registeredVideoSubjects(context.board, context.episode, paths);
        const refs = paths.map(file => {
            const pin = sceneRequest?.images.find(image => image.path === file);
            const binding = images.imageBindings?.find(image => image.path === file);
            return { path: file, role: pin?.role ?? binding?.role ?? 'continuity', character: pin?.character };
        });
        const positions = shot.visual?.video?.openingPositions;
        const issue = assets.validate(refs, selection.model, positions?.filter(p => p.images?.length).map(p => p.character), registry);
        if (issue)
            throw new Error('image_plan_unsupported: ' + issue);
    }
    for (const binding of images.imageBindings ?? [])
        inputs[binding.path] = binding.sha256;
    const museCtx = selection.engine === 'muse' ? { isEpisode: true, resolveReceipt: resolveEpisodeMuseReceipt(context.episode) } : undefined;
    const wanCtx = selection.engine === 'wan' ? { isEpisode: true } : undefined;
    const klingCtx = selection.engine === 'kling' ? { isEpisode: true, resolveDraftReceipt: resolveEpisodeKlingDraftReceipt(context.episode) } : undefined;
    let musePrepared;
    let wanPrepared;
    let klingPrepared;
    if (selection.engine === 'muse') {
        musePrepared = prepareMuseRequest(planTool, args, museCtx);
        args.prompt = musePrepared.finalPrompt;
        args.durationSeconds = musePrepared.durationSeconds;
        args.ratio = musePrepared.ratio;
        args.resolution = musePrepared.resolution;
        for (const entry of [...musePrepared.manifest.images, ...musePrepared.manifest.audios, ...musePrepared.manifest.videos]) {
            inputs[entry.path] = entry.sha256;
        }
        if (musePrepared.manifest.previousVideo?.kind === 'file') {
            inputs[musePrepared.manifest.previousVideo.path] = musePrepared.manifest.previousVideo.sha256;
        }
    }
    if (selection.engine === 'wan') {
        wanPrepared = prepareWanRequest(planTool, args, wanCtx);
        args.prompt = wanPrepared.finalPrompt;
        args.resolution = wanPrepared.resolution;
        args.generateAudio = wanPrepared.generateAudio;
        if (wanPrepared.operation !== 'edit')
            args.durationSeconds = wanPrepared.durationSeconds;
        if (wanPrepared.aspectRatio)
            args.aspectRatio = wanPrepared.aspectRatio;
        for (const [p, digest] of wanApprovedDigests(wanPrepared))
            inputs[p] = digest;
    }
    if (selection.engine === 'kling') {
        klingPrepared = prepareKlingRequest(planTool, args, klingCtx);
        args.model = klingPrepared.model;
        if (klingPrepared.operation !== 'draft_upgrade') {
            args.resolution = klingPrepared.resolution;
            args.durationSeconds = klingPrepared.durationSeconds;
            if (klingPrepared.aspectRatio)
                args.aspectRatio = klingPrepared.aspectRatio;
            if (klingPrepared.hdr)
                args.hdr = true;
            if (klingPrepared.finalPrompt)
                args.prompt = klingPrepared.finalPrompt;
            if (klingPrepared.multiPrompt)
                args.multiPrompt = klingPrepared.multiPrompt;
        }
        for (const [p, digest] of klingApprovedDigests(klingPrepared))
            inputs[p] = digest;
    }
    if (tool === 'fasth3_omni_reference')
        buildFasth3Body(fasth3OmniSchema.parse(args));
    if (tool === 'astra_genai_msr')
        buildGenaiMsrBody(genaiMsrSchema.parse(args));
    if (tool === 'astra_genai_reference')
        buildGenaiReferenceBody(genaiReferenceSchema.parse(args));
    if (tool === 'astra_genai_audio2video')
        buildGenaiAudioBody(genaiAudioToVideoSchema.parse(args));
    // Vendor bodies are built once here so file types, sizes and sample lengths fail before money is reserved.
    if (!['muse', 'wan', 'kling'].includes(selection.engine))
        HOSTED_VIDEO_ROUTES[tool]?.preflight(args);
    if (tool === 'minimax_img2video')
        buildMinimaxBody(minimaxImg2VideoSchema.parse(args));
    if (tool === 'minimax_reference')
        buildMinimaxBody(minimaxReferenceSchema.parse(args));
    if (tool === 'heygen_img2video')
        checkHeygenInputs(heygenImg2VideoSchema.parse(args));
    if (tool === 'heygen_reference')
        checkHeygenInputs(heygenReferenceSchema.parse(args));
    if (tool === 'astra_video_retake' && selection.resolution) {
        const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', String(args.sourceVideoPath)], { encoding: 'utf8', timeout: 15_000 }));
        const stream = probe.streams?.[0];
        if (!stream || `${stream.width}x${stream.height}` !== selection.resolution)
            throw new Error('model_selection_mismatch: retake inherits source dimensions; select the source resolution');
    }
    const characterBindings = tool === 'seedance_reference'
        ? seedanceBindings(context.episode, context.sceneMembers ?? [context.shot], args, inputs, imageBindings, voice.voiceContinuity, sceneRequest?.images.filter(pin => pin.role === 'face' && pin.reference?.scope === 'scene'))
        : undefined;
    const videoAnchored = tool === 'wan_edit' || tool === 'wan_extend';
    if (!videoAnchored && !imageBindings?.some(binding => binding.submitted && binding.path === openingPath && binding.id === 'start'))
        throw new Error('scene_speech_opening: the selected operation must submit the authored opening image');
    const submitted = Array.isArray(args.referenceAudioPaths) ? args.referenceAudioPaths
        : Array.isArray(args.cast) ? args.cast.flatMap(member => member.voicePath ?? [])
            : args.references?.flatMap(ref => ref.audioPath || ref.audioUri || []) ?? [];
    const klingSubmittedVoices = tool === 'kling_reference' ? (voice.voiceContinuity?.klingVoiceBindings?.speakers ?? []) : [];
    if (context.speechRoute.mode !== 'reference' && (submitted.length || klingSubmittedVoices.length))
        throw new Error('scene_speech_references: this route cannot carry reference voices');
    if (context.speechRoute.mode === 'reference') {
        if (tool === 'kling_reference') {
            const boundSpeakers = voice.voiceContinuity?.klingVoiceBindings?.speakers ?? [];
            if (boundSpeakers.length !== speakers.length ||
                voice.voiceContinuity?.strategy !== 'reference_voice' ||
                speakers.some(id => !boundSpeakers.some(b => b.speaker === id && b.voiceId && b.sampleSha256)) ||
                new Set(boundSpeakers.map(b => b.voiceId)).size !== speakers.length) {
                throw new Error('scene_speech_references: bind distinct registered Kling voice IDs to every speaker in the submitted request');
            }
        }
        else {
            const voices = speakers.map(id => voice.voiceContinuity?.speakers.find(entry => entry.speaker === id));
            if (submitted.length !== speakers.length || voices.some(v => !submitted.includes(v?.reference?.path)) ||
                voice.voiceContinuity?.strategy !== 'reference_voice' ||
                voices.some(v => !v?.audioIndex || v.reference?.provenance !== 'pinned_settings_and_bytes') ||
                new Set(voices.map(v => v?.audioIndex)).size !== speakers.length)
                throw new Error('scene_speech_references: bind distinct pinned character voice samples to their speakers in the submitted request');
            verifyDistinctSamples(voices.map(v => ({ speaker: v.speaker, path: v.reference.path })));
        }
    }
    const quote = quoteFor(planTool, args, museCtx ?? wanCtx ?? klingCtx);
    const fps = sceneRequest?.fps ?? 24;
    const renderedFrames = musePrepared ? musePrepared.durationSeconds * museModelSpec(musePrepared.model).fps
        : wanPrepared && wanPrepared.operation !== 'edit' ? Math.round(wanPrepared.durationSeconds * fps)
            : klingPrepared && klingPrepared.operation !== 'draft_upgrade' ? Math.round(klingPrepared.durationSeconds * fps)
                : undefined;
    const deliveredFrames = (musePrepared || wanPrepared || klingPrepared) && sceneRequest ? sceneRequest.frameCount : undefined;
    const body = { ...take, ...(context.authoredTurns?.length ? { authoredTurns: context.authoredTurns } : {}), ...(motionReferences ? { motionReferences } : {}), ...(input.wholeScene ? { wholeScene: true } : {}), ...(tool === 'fasth3_omni_reference' && sceneRequest ? { mlxDeployment: { endpoint: mlxServeUrl(), renderFrames: Number(args.numFrames), deliveryFrames: sceneRequest.frameCount } } : {}), ...(musePrepared ? { musePrepared: { finalPrompt: musePrepared.finalPrompt, promptSha256: musePrepared.promptSha256, targetSize: musePrepared.targetSize, durationSeconds: musePrepared.durationSeconds, billingInputs: musePrepared.billingInputs, manifest: musePrepared.manifest, prepared: musePrepared } } : {}), ...(wanPrepared ? { wanPrepared } : {}), ...(klingPrepared ? { klingPrepared } : {}), ...(renderedFrames ? { renderedFrames } : {}), ...(deliveredFrames ? { deliveredFrames } : {}), ...(characterBindings ? { characterBindings } : {}), ...(cast.length ? { characterInputs: cast } : {}), ...(sceneRequest ? { sceneRequest: { ...sceneRequest, prompt: sceneTool ? resolveScenePlaceholders(String(args.prompt), sceneLabels(genaiSceneSchema.parse(args))) : String(args.prompt) } } : {}),
        ...(authored ? { authoredPrompt: input.prompt, ...(promptIssues.length ? { promptIssues } : {}) } : {}),
        version: 1, episode: context.episode, shotId: context.shotId, requestId: input.requestId, tool: planTool, args,
        ...(imageBindings ? { imageBindings } : {}),
        sourceArgs: selection.engine === 'seedance' || motionReferences || continuation ? sourceArgs : input.args, durationPlan, ...(selection.engine === 'veo' ? { providerProject: config.googleCloudProject } : {}), ...(speechFit ? { speechFit } : {}), ...direction, ...(voice.voiceContinuity ? { voiceContinuity: voice.voiceContinuity } : {}),
        selection, source: context.source, contextRevision: context.revision, inputs, quote, execution: 'server' };
    // A recommended range is said beside the plan, outside the body an approval signs: it never refuses and never changes a plan id.
    const guidance = promptGuidance(planTool, selection.model);
    const sent = (field) => Array.isArray(args[field]) ? args[field].length : 0;
    const museDistinctSubjects = musePrepared
        ? new Set((imageBindings ?? []).filter(b => b.submitted && !['background', 'location', 'composition'].includes(String(b.role ?? '')) && b.id !== 'start')
            .map(b => b.character || b.id || b.path)).size
        : undefined;
    const advice = referenceAdvice(guidance.recommended, {
        // A person is a cast member the request shows in a picture or a video; a voice alone is not counted as one.
        ...(characterBindings ? { people: new Set(characterBindings.flatMap(binding => binding.media !== 'Audio' && binding.character ? [binding.character] : [])).size }
            : museDistinctSubjects !== undefined ? { people: museDistinctSubjects } : {}),
        assets: ['referenceImagePaths', 'referenceAudioPaths', 'referenceVideoPaths', 'referenceVideoTaskIds', 'referenceVideoUrls'].reduce((count, field) => count + sent(field), 0),
        voices: (voice.voiceContinuity?.speakers ?? []).filter(speaker => speaker.audioIndex).length,
        voiceSeconds: guidance.recommended?.voiceSeconds ? (voice.voiceContinuity?.speakers ?? []).flatMap(speaker => {
            const seconds = speaker.audioIndex && speaker.reference?.path ? sampleSeconds(speaker.reference.path) : undefined;
            return seconds === undefined ? [] : [{ speaker: speaker.speaker, seconds }];
        }) : [],
        ...(typeof args.numFrames === 'number' ? { frames: args.numFrames } : {}),
    });
    const ownerScene = contextScene(context);
    const wanStagedCards = context.sceneMembers ?? [context.shot];
    const wanStagedAction = selection.engine === 'wan' && Boolean(scene?.stagedAction || ownerScene?.videoDirection?.stagedAction ||
        wanStagedCards.some(card => Boolean(actionPhase(card, ownerScene)) ||
            (shotComposition().composed(context.board) && ownerScene && shotComposition().phases(ownerScene, card).length > 0)));
    if (wanStagedAction) {
        const { castIds: extractCastIds } = load('../../skills/_shared/scene-references.js');
        const activePrincipals = new Set(wanStagedCards.flatMap(card => {
            const vis = card.visual;
            return extractCastIds(vis?.character ?? vis?.characters);
        }));
        const exchangesInCall = new Set(wanStagedCards.flatMap(card => {
            const legacy = actionPhase(card, ownerScene)?.exchange;
            const v2 = shotComposition().composed(context.board) && ownerScene
                ? shotComposition().phases(ownerScene, card).map(p => p.exchange)
                : [];
            return [...(legacy ? [legacy] : []), ...v2];
        }));
        if (activePrincipals.size > 2 || exchangesInCall.size > 1) {
            advice.push({
                code: 'wan_multi_attacker_split',
                detail: `This HappyWan action call stages ${activePrincipals.size} active principals across ${Math.max(1, exchangesInCall.size)} exchange(s). Generating multiple opponents at once on Wan can drop characters or collapse throws; split per active attacker into separate shots/takes and connect them in the edit while preserving front/back depth positions, outfits, already-downed figures, bystanders, screen axis, eyelines and prop state.`,
            });
        }
        if (wanStagedCards.length === 1) {
            const laterSetup = /(?:\bthen\s+|[.;]\s+)(?:cut (?:back |closer )?to (?:an? |the )?(?:close[- ]?up|insert|wide|reverse|overhead|two[- ]shot)\b|reverse to\b)/i;
            if (laterSetup.test(String(args.prompt ?? ''))) {
                advice.push({
                    code: 'action_cut_within_shot',
                    detail: `${String(wanStagedCards[0].id)} describes another camera setup inside one Wan shot. Give each camera angle its own storyboard card and its own separate composition reference image.`,
                });
            }
        }
        if (planTool === 'wan_reference') {
            advice.push({
                code: 'wan_reference_untimed_guides',
                detail: 'HappyWan reference-to-video treats Image 1..N as untimed guides (no pixel-locked first/last frame) and voices native original-language speech via Audio 1..10. Give each camera setup a distinct reference image, stage one clear attack, the empty space left by evasion, the counterattack/throw and grounded landing, and describe diegetic contact sound at the instant of impact.',
            });
        }
        else if (planTool === 'wan_img2video') {
            advice.push({
                code: 'wan_first_last_constraints',
                detail: 'HappyWan image-to-video pixel-locks sourceImagePath (and optional lastImagePath) with 2 frame slots and no separate character-sheet or voice inputs. Paint both active fighters, outfits, front/back positions, downed/bystander figures, axis and props directly into the endpoint frame(s), and keep generateAudio enabled for simultaneous contact sound.',
            });
        }
    }
    const plan = { ...body, id: hash(body), promptGuidance: { ...guidance, advice }, promptSlots: promptSlots.slots, ...(prepared ? { promptProfile } : {}),
        // The author's template keeps the planner's names; `promptSlots` shows the numbers the gateway gives them.
        ...(sceneTool && sceneKeys ? { ...scenePromptTemplate(composed.prompt, promptSlots, openingPrompt('', composed.positions), script),
            promptSlots: relabelSlots(promptSlots.slots, sceneKeys, sceneLabels(genaiSceneSchema.parse(args))) }
            : typeof args.prompt === 'string' ? scenePromptTemplate(args.prompt, promptSlots, openingPrompt('', args.openingPositions), script) : {}) };
    return persist ? saveVideoPlan(plan) : plan;
}
function authorization(context) {
    const p = context.production;
    if (p.videoAuthorization !== undefined) {
        const auth = z.object({ reference: z.string().min(1), maxUsd: z.number().finite().nonnegative(),
            maxConcurrent: z.number().int().min(1).max(64).default(1),
            maxAttempts: z.unknown().optional(), // Accept the obsolete field on saved boards.
            // Reconciled spend before managed routing, for events whose cost the ledger cannot price.
            openingSpendUsd: z.number().finite().nonnegative().optional() }).strict().parse(p.videoAuthorization);
        return auth;
    }
    if (p.approval === undefined)
        throw new Error('video_authorization_required: record the user\'s spending instruction for this episode\'s video as ' +
            'PRODUCTION.videoAuthorization {reference, maxUsd, maxConcurrent} before executing a plan. A route that quotes nothing still needs the record, with maxUsd 0.');
    const approval = z.object({ kind: z.enum(['user', 'standing']), reference: z.string().min(1), at: z.string().min(1), quoteFingerprint: z.string().min(1) }).passthrough().parse(p.approval);
    if (!Number.isFinite(Date.parse(approval.at)))
        throw new Error('Invalid spending approval date');
    const helper = fileURLToPath(new URL('../../skills/autoproduce/references/production-cost.js', import.meta.url));
    const quote = load(helper).quote(context.board);
    if (quote.quoteFingerprint !== approval.quoteFingerprint)
        throw new Error('Existing quote changed; spending authorization does not cover this plan');
    return { maxUsd: z.number().finite().nonnegative().parse(p.videoBudgetUsd), maxConcurrent: 1 };
}
// Each shot's video waits for the user's yes to its plan, unless they approved every shot (user directive 2026-10-31).
export const videoApproveSchema = z.object({
    localPoseIds: z.array(z.string().min(1)).min(1).optional(),
    extraAttempt: z.union([z.literal(true), z.literal(7)]).optional(),
    attemptNumber: z.number().int().positive().optional(),
    episode: z.string().min(1),
    planIds: z.array(z.string().regex(/^[a-f0-9]{64}$/)).min(1).optional().describe('Video plans the user approved after seeing each shot\'s prompt, images and cost'),
    auto: z.boolean().optional().describe('true: the user approves every shot\'s video from now on; false: ask before each shot again'),
    request: z.string().trim().min(1).describe('The user\'s own words that gave this approval'),
}).strict().refine(input => input.planIds !== undefined || input.auto !== undefined, 'name planIds or auto')
    .refine(input => !input.extraAttempt || (input.planIds?.length === 1 && input.auto === undefined), 'An extra attempt requires explicit approval for one plan.')
    .refine(input => input.attemptNumber === undefined || input.extraAttempt === true, 'Use attemptNumber with extraAttempt:true for one named plan.');
const approvalsFile = (episode) => path.join(episode, '.work/video-routing/approvals.json');
function readApprovals(episode) {
    return fs.existsSync(approvalsFile(episode)) ? JSON.parse(fs.readFileSync(approvalsFile(episode), 'utf8')) : { plans: {} };
}
// The review page cannot read .work, so storyboard/video-approvals.js carries each shot's latest yes (storyboard-html-template.html).
function writeApprovalView(episode, approvals) {
    const dir = path.join(episode, 'storyboard');
    if (!fs.existsSync(path.join(dir, 'scenes.js')))
        return;
    const shots = {};
    const scenes = {};
    for (const [planId, entry] of Object.entries(approvals.plans)) {
        const group = entry.sceneNo === undefined ? shots : scenes;
        const key = entry.sceneNo === undefined ? entry.shotId : takeKey(entry.sceneNo, entry.part);
        if (!group[key] || entry.at >= group[key].at)
            group[key] = { planId, ...(entry.sceneNo !== undefined ? { requestId: entry.requestId } : {}), at: entry.at, ...(entry.shown ? { shown: entry.shown } : {}) };
    }
    const view = { auto: approvals.auto?.at ?? null, shots, scenes };
    fs.writeFileSync(path.join(dir, 'video-approvals.js'), 'window.VIDEO_APPROVALS = ' + JSON.stringify(view).replace(/</g, '\\u003c') + ';\n');
}
function localPoseIds(plan) {
    return (plan.actionReferenceCoverage?.shots ?? []).filter(s => s.delivery === 'local_pose_only').map(s => s.shotId + '/' + s.momentId).sort();
}
export function approveVideo(raw) {
    const input = videoApproveSchema.parse(raw), episode = fs.realpathSync(input.episode);
    requireReadyProject(episode, { allowVideoSnapshot: true });
    const approvals = readApprovals(episode), at = new Date().toISOString();
    if (input.localPoseIds && input.planIds?.length !== 1)
        throw new Error('local_pose_review: review one named plan at a time');
    if (input.auto)
        approvals.auto = { request: input.request, at };
    else if (input.auto === false)
        delete approvals.auto;
    for (const id of input.planIds ?? []) {
        const plan = JSON.parse(fs.readFileSync(path.join(episode, '.work/video-routing/plans', id + '.json'), 'utf8'));
        assertNoPostLipSync(plan);
        const { id: storedId, ...storedBody } = plan;
        if (storedId !== id || plan.episode !== episode || hash(storedBody) !== id)
            throw new Error('video_plan_stale: the stored scene plan differs from its approved inputs');
        const poses = localPoseIds(plan);
        if (JSON.stringify(poses) !== JSON.stringify(input.localPoseIds ?? []))
            throw new Error('local_pose_review: disclose the local-only guides and repeat the sorted shotId/momentId list with this approval');
        // A yes covers the plan the user saw; a plan whose shot changed since cannot run (video_execute), so it takes none.
        const context = approvedContext(plan);
        requireCycleHandoff(episode, context.storedBoard, undefined, context.shotIds);
        checkGenerationMedia(plan, context);
        checkCommerceParity(plan, context);
        const expectedTool = sceneVideoTool(context.selection, plan.explicitOperation ?? context.speechRoute.operation, Boolean(plan.explicitOperation));
        if (!plan.speechRoute || hash(plan.speechRoute) !== hash(context.speechRoute) || plan.tool !== expectedTool ||
            (plan.explicitOperation && context.speechRoute.speakers.length > 0 && plan.tool !== 'astra_genai_reference'))
            throw new Error('video_plan_stale: the stored operation conflicts with the scene speakers');
        const changedSceneInput = plan.sceneNo !== undefined && Object.entries(plan.inputs).some(([file, digest]) => !fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== digest);
        if (context.revision !== plan.contextRevision || changedSceneInput)
            throw new Error(`video_plan_stale: shot ${plan.shotId}'s frames, prompt, lines or settings changed after this plan — plan it again and show the user the new plan`);
        const visual = (context.shot.visual ?? {});
        const used = (plan.sourceArgs ?? plan.args).prompt, fromShot = used === undefined || used === visual.video?.prompt;
        const shown = Object.fromEntries(Object.entries({ prompt: fromShot ? visual.video?.prompt : undefined, start: visual.frames?.start, end: visual.frames?.end })
            .filter(([, value]) => typeof value === 'string'));
        if (plan.sceneNo !== undefined)
            shown.prompt = String(plan.args.prompt);
        if (!fromShot || plan.sceneNo !== undefined)
            shown.callPrompt = true;
        if (poses.length || context.selection.engine === 'seedance' || plan.explicitOperation !== undefined || plan.authoredPrompt !== undefined || context.sceneDirection?.prompt !== undefined || plan.continuation !== undefined) {
            const current = rebuildPlan(plan);
            if (current.id !== id)
                throw new Error('video_plan_stale: the approved inputs or cast bindings changed');
            if (plan.characterBindings)
                shown.characterBindings = plan.characterBindings;
        }
        shown.lines = context.lines;
        approvals.plans[id] = { ...(input.extraAttempt ? { extraAttempt: input.extraAttempt, attemptNumber: input.attemptNumber } : {}), ...(plan.sceneNo === undefined ? {} : { sceneNo: plan.sceneNo }), ...(plan.part ? { part: plan.part } : {}), shotId: plan.shotId, requestId: plan.requestId, request: input.request, at, shown };
    }
    atomicJson(approvalsFile(episode), approvals);
    writeApprovalView(episode, approvals);
    return approvals;
}
async function adaptiveSeedanceOutputError(plan) {
    const seconds = plan.durationPlan?.requiredSeconds;
    if (plan.selection.engine !== 'seedance' || plan.args.durationSeconds !== -1 || seconds === undefined)
        return;
    const output = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
    const media = await probeVideo(output);
    if (!media)
        throw new Error('video_output_unverified: could not measure the downloaded Seedance video');
    if (media.seconds + 0.001 < seconds)
        return `video_duration_short: ${plan.shotId} needs ${seconds}s but the downloaded edit covers ${media.seconds}s`;
    if (plan.sceneRequest && Math.round(media.seconds * plan.sceneRequest.fps) !== plan.sceneRequest.frameCount)
        return 'scene_video_timing: the adaptive output differs from the authored scene frame count';
}
function approvedContext(plan) {
    if (!plan.sceneNo)
        throw new Error('scene_video_scope: use video_status for a historical shot receipt; new generation requires a scene plan');
    // A plan saved with a sceneRendering mode had the gateway's retired per-shot route render it. Its job, if one was submitted, is still read by video_status.
    const retired = plan.sceneRendering;
    if (retired)
        throw new Error('video_plan_stale: this plan used the retired ' + retired + ' rendering. Plan the scene again; it is sent as one scene-mode request');
    try {
        const context = routingContext(plan.episode, plan.shotId, plan.sceneNo, false, plan.part);
        const saved = context.storedBoard;
        requireDirection(saved, (saved.SCENES ?? []).filter(c => c.scene === plan.sceneNo && (!context.shotIds?.length || context.shotIds.includes(c.id))));
        // A neighboring cut can change while this shot's own request stays identical.
        if (shotComposition().composed(context.board)) {
            const board = context.storedBoard;
            const timings = sceneVideoTiming(board, plan.episode);
            for (const id of context.shotIds ?? [])
                checkShotRun(board, plan.sceneNo, id, timings);
        }
        assertSceneMembers(context, plan);
        return context;
    }
    catch (error) {
        const report = error?.report;
        if (!report)
            throw error;
        throw Object.assign(new Error('video_plan_stale: ' + report.message), { report });
    }
}
function rebuildPlan(plan) {
    const input = videoPlanSchema.parse({ episode: plan.episode, sceneNo: plan.sceneNo, ...(plan.part ? { part: plan.part } : {}), requestId: plan.requestId, wholeScene: plan.wholeScene,
        maxCostUsd: plan.maxCostUsd, ...(plan.explicitOperation ? { operation: plan.explicitOperation } : {}), tool: plan.tool, args: plan.sourceArgs ?? plan.args, purpose: plan.purpose,
        basedOnRequestId: plan.basedOnRequestId, basedOnPlanId: plan.basedOnPlanId, changeNote: plan.changeNote });
    const resolved = resolvePlanContext(input);
    // Preserve the voice instructions of an already approved request when reproducing it.
    resolved.context.legacyVoiceMix = [plan.args.prompt, plan.promptTemplate].some(prompt => typeof prompt === 'string' && prompt.includes('Use the mapped audio references for speaker identity; keep music and effects separate from speech.'));
    if (plan.requiredPictures) {
        const board = resolved.context.board;
        resolved.context.board = { ...board, STORY: { ...board.STORY, shotBoundaryVersion: 1 } };
        for (const [i, card] of (resolved.context.sceneMembers ?? [resolved.context.shot]).entries()) {
            const issue = load(structurePath).shotBoundaryFinding(resolved.context.board, card, i);
            if (issue)
                throw new Error(issue.what);
        }
    }
    const refreshed = storyboardPlan(input, resolved, true);
    const quoted = lifecycleOf(plan)?.quoted;
    return quoted ? withEvidence(refreshed, quoted.evidence(plan)) : refreshed;
}
function requirePlanApproval(plan) {
    const approvals = readApprovals(plan.episode);
    if (localPoseIds(plan).length && !approvals.plans[plan.id])
        throw new Error('video_approval_required: disclose localPoseIds for this plan');
    if (lifecycleOf(plan)?.quoted && !approvals.plans[plan.id])
        throw new Error('video_approval_required: approve this workspace credit quote by planId');
    if (!approvals.auto && !approvals.plans[plan.id])
        throw new Error(`video_approval_required: show the user shot ${plan.shotId}'s prompt, images and cost, ` +
            `then record their yes with video_approve {planIds:["${plan.id}"]}, or auto:true once they approve every shot`);
    return approvals.plans[plan.id];
}
function resolveEpisodeMuseReceipt(episode) {
    return (videoId) => {
        const stateFile = path.join(episode, '.work/video-routing/state.json');
        if (!fs.existsSync(stateFile))
            return null;
        try {
            const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            for (const job of Object.values(state.jobs ?? {})) {
                if (job.status !== 'completed' || job.providerId !== videoId || !job.tool?.startsWith('muse_'))
                    continue;
                const textBlock = job.result?.content?.[0];
                const parsed = textBlock?.type === 'text' ? JSON.parse(textBlock.text) : undefined;
                const meta = parsed?.meta;
                const durationSeconds = Number(meta?.seconds ?? meta?.durationSeconds);
                const size = typeof meta?.size === 'string' ? meta.size : undefined;
                const model = typeof meta?.model === 'string' ? meta.model : undefined;
                const outputSha256 = typeof meta?.outputSha256 === 'string' ? meta.outputSha256 : undefined;
                const projectFingerprint = typeof meta?.projectFingerprint === 'string' ? meta.projectFingerprint : undefined;
                if (!size || !model || !outputSha256 || !projectFingerprint || !Number.isFinite(durationSeconds))
                    continue;
                return {
                    providerId: videoId,
                    engine: 'muse',
                    model,
                    projectFingerprint,
                    status: 'completed',
                    durationSeconds,
                    size,
                    fps: museModelSpec(model).fps,
                    receiptDigest: createHash('sha256').update(JSON.stringify({ providerId: videoId, model, size, durationSeconds, outputSha256, projectFingerprint })).digest('hex'),
                };
            }
        }
        catch { /* Unreadable state never fabricates a receipt. */ }
        return null;
    };
}
function resolveAssetMuseReceipt(assetsDir) {
    return (videoId) => {
        const candidates = [];
        const stateFile = path.join(assetsDir, '.work/asset-state.json');
        if (fs.existsSync(stateFile)) {
            try {
                const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
                candidates.push(...Object.values(state.requests ?? {}));
            }
            catch { /* ignore */ }
        }
        const legacyDir = path.join(assetsDir, '.work/asset-requests');
        if (fs.existsSync(legacyDir)) {
            try {
                for (const name of fs.readdirSync(legacyDir)) {
                    if (!name.endsWith('.json'))
                        continue;
                    candidates.push(JSON.parse(fs.readFileSync(path.join(legacyDir, name), 'utf8')));
                }
            }
            catch { /* ignore */ }
        }
        for (const claim of candidates) {
            if (claim.phase !== 'completed' || claim.providerId !== videoId || !String(claim.tool ?? '').startsWith('muse_'))
                continue;
            const expected = claim.expectedVerification;
            const model = typeof claim.model === 'string' ? claim.model : undefined;
            const outputSha256 = typeof claim.outputSha256 === 'string' ? claim.outputSha256 : undefined;
            const projectFingerprint = typeof claim.projectFingerprint === 'string' ? claim.projectFingerprint : undefined;
            if (!expected?.size || !expected.durationSeconds || !model || !outputSha256 || !projectFingerprint)
                continue;
            return {
                providerId: videoId,
                engine: 'muse',
                model,
                projectFingerprint,
                status: 'completed',
                durationSeconds: expected.durationSeconds,
                size: expected.size,
                fps: expected.fps ?? museModelSpec(model).fps,
                receiptDigest: createHash('sha256').update(JSON.stringify({ providerId: videoId, model, size: expected.size, durationSeconds: expected.durationSeconds, outputSha256, projectFingerprint })).digest('hex'),
            };
        }
        return null;
    };
}
function resolveEpisodeKlingDraftReceipt(episode) {
    return (draftId) => {
        const stateFile = path.join(episode, '.work/video-routing/state.json');
        if (!fs.existsSync(stateFile))
            return null;
        try {
            const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            for (const job of Object.values(state.jobs ?? {})) {
                if (job.status !== 'completed' || !job.draftReceipt)
                    continue;
                const r = job.draftReceipt;
                if (r.draftId === draftId && r.engine === 'kling' && r.model === 'kling-4.5-preview' && r.resolution === '480p') {
                    return r;
                }
            }
        }
        catch { /* Unreadable state never fabricates a draft receipt. */ }
        return null;
    };
}
function resolveAssetKlingDraftReceipt(assetsDir) {
    return (draftId) => {
        const stateFile = path.join(assetsDir, '.work/asset-state.json');
        if (!fs.existsSync(stateFile))
            return null;
        try {
            const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            for (const claim of Object.values(state.requests ?? {})) {
                if (claim.phase !== 'completed' || !claim.draftReceipt)
                    continue;
                const r = claim.draftReceipt;
                if (r.draftId === draftId && r.engine === 'kling' && r.model === 'kling-4.5-preview' && r.resolution === '480p') {
                    return r;
                }
            }
        }
        catch { /* ignore */ }
        return null;
    };
}
function buildKlingDraftReceipt(tool, model, resolution, providerId, outputSha256, durationSeconds, acceptedAt, meta) {
    if (model !== 'kling-4.5-preview' || resolution !== '480p')
        return undefined;
    const originOperation = tool === 'kling_text2video' ? 'text' : tool === 'kling_img2video' ? 'image' : undefined;
    if (!originOperation)
        return undefined;
    const draftId = typeof meta?.draftId === 'string' && meta.draftId.trim() ? meta.draftId.trim() : undefined;
    if (!draftId || !providerId || !outputSha256 || !Number.isFinite(durationSeconds) || !Number.isFinite(acceptedAt))
        return undefined;
    const draftExpiresAt = typeof meta?.draftExpiresAt === 'number' && Number.isFinite(meta.draftExpiresAt) ? meta.draftExpiresAt : undefined;
    const accountFingerprint = typeof meta?.accountFingerprint === 'string' ? meta.accountFingerprint : falAccountFingerprint();
    return {
        draftId,
        engine: 'kling',
        model: 'kling-4.5-preview',
        originOperation,
        resolution: '480p',
        providerId,
        outputSha256,
        durationSeconds: durationSeconds,
        acceptedAt: acceptedAt,
        ...(draftExpiresAt !== undefined ? { draftExpiresAt } : {}),
        accountFingerprint,
    };
}
function settleHostedJob(job, frozenComponents, museBilling, meta, tool) {
    if (museBilling && museBilling.measuredInputVideoSeconds === null) {
        job.settlementStatus = 'pending_input_reconciliation';
        return;
    }
    if (frozenComponents && frozenComponents.length > 0) {
        // Settle from frozen plan.quote.components unitUsd rates (accepting fractional duration for wan_edit).
        const observedDur = Number(meta?.duration ?? meta?.seconds ?? meta?.durationSeconds);
        const settled = frozenComponents.map((c, idx) => {
            if (idx === 0 && tool === 'wan_edit' && Number.isFinite(observedDur) && observedDur > 0) {
                return { key: c.key, quantity: +observedDur.toFixed(6), unitUsd: c.unitUsd };
            }
            return { key: c.key, quantity: c.quantity, unitUsd: c.unitUsd };
        });
        const totalUsd = Math.ceil(Math.round(settled.reduce((sum, c) => sum + c.quantity * c.unitUsd, 0) * 1e9) / 1e9 * 1e6) / 1e6;
        job.billingComponents = settled;
        job.settledUsd = totalUsd;
        job.settlementStatus = 'settled';
        return;
    }
    // Legacy fallback for historical Muse plans without frozen quote.components.
    if (!museBilling)
        return;
    const rawSeconds = meta?.seconds ?? meta?.durationSeconds ?? museBilling.outputSeconds;
    const outputSeconds = Number(rawSeconds);
    if (!Number.isFinite(outputSeconds) || outputSeconds <= 0)
        return;
    const outRate = priceRateUsd(museBilling.outputPriceKey);
    const inRate = priceRateUsd(museBilling.inputPriceKey);
    const measuredIn = museBilling.measuredInputVideoSeconds;
    const components = [
        { key: museBilling.outputPriceKey, quantity: outputSeconds, unitUsd: outRate },
    ];
    if (measuredIn !== null && measuredIn > 0) {
        components.push({ key: museBilling.inputPriceKey, quantity: measuredIn, unitUsd: inRate });
    }
    const totalUsd = Math.ceil(Math.round(components.reduce((sum, c) => sum + c.quantity * c.unitUsd, 0) * 1e9) / 1e9 * 1e6) / 1e6;
    job.billingComponents = components;
    job.settledUsd = totalUsd;
    job.settlementStatus = 'settled';
}
function enrichHostedResult(plan, rawResult, targetFile, providerId, acceptedAt) {
    let payload = {};
    try {
        const first = rawResult.content?.[0];
        if (first?.type === 'text')
            payload = JSON.parse(first.text);
    }
    catch { /* non-JSON test mock */ }
    const existingMeta = (payload.meta && typeof payload.meta === 'object' ? payload.meta : {});
    const outputSha256 = fs.existsSync(targetFile) ? mediaHash(targetFile) : (typeof existingMeta.outputSha256 === 'string' ? existingMeta.outputSha256 : undefined);
    const promptSha256 = plan.wanPrepared?.promptSha256 ?? plan.klingPrepared?.promptSha256 ?? plan.musePrepared?.promptSha256
        ?? (typeof existingMeta.promptSha256 === 'string' ? existingMeta.promptSha256 : undefined);
    const multiPromptSha256 = plan.klingPrepared?.multiPromptSha256
        ?? (typeof existingMeta.multiPromptSha256 === 'string' ? existingMeta.multiPromptSha256 : undefined);
    const operation = plan.wanPrepared?.operation ?? plan.klingPrepared?.operation
        ?? (plan.musePrepared ? VIDEO_ADAPTERS[plan.tool]?.operation : undefined);
    const model = plan.wanPrepared?.model ?? plan.klingPrepared?.model ?? String(plan.args.model ?? plan.selection.model ?? '');
    const resolution = plan.wanPrepared?.resolution ?? plan.klingPrepared?.resolution ?? String(plan.args.resolution ?? plan.selection.resolution ?? '');
    const durationSeconds = Number(existingMeta.duration ?? existingMeta.seconds ?? existingMeta.durationSeconds
        ?? plan.wanPrepared?.durationSeconds ?? plan.klingPrepared?.durationSeconds ?? plan.musePrepared?.durationSeconds);
    const draftReceipt = plan.selection.engine === 'kling'
        ? buildKlingDraftReceipt(plan.tool, model, resolution, providerId ?? (typeof payload.providerId === 'string' ? payload.providerId : undefined), outputSha256, durationSeconds, acceptedAt, existingMeta)
        : undefined;
    const enrichedMeta = {
        ...existingMeta,
        ...(providerId ? { providerId } : {}),
        ...(model ? { model } : {}),
        ...(operation ? { operation } : {}),
        ...(outputSha256 ? { outputSha256 } : {}),
        ...(promptSha256 ? { promptSha256 } : {}),
        ...(multiPromptSha256 ? { multiPromptSha256 } : {}),
        ...(Number.isFinite(durationSeconds) ? { durationSeconds } : {}),
        ...(plan.authoredTurns?.length ? { authoredTurns: plan.authoredTurns } : {}),
        ...(draftReceipt ? { draftReceipt } : {}),
    };
    if (Object.keys(payload).length > 0 && rawResult.content?.[0]?.type === 'text') {
        const nextPayload = { ...payload, ...(providerId ? { providerId } : {}), meta: enrichedMeta };
        return {
            result: { ...rawResult, content: [{ type: 'text', text: JSON.stringify(nextPayload) }, ...rawResult.content.slice(1)] },
            meta: enrichedMeta,
            draftReceipt,
        };
    }
    return { result: rawResult, meta: enrichedMeta, draftReceipt };
}
function buildApprovedExecutionForPlan(plan) {
    if (plan.selection.engine === 'wan' && plan.wanPrepared) {
        return {
            requireApproved: true,
            bundle: {
                tool: plan.tool,
                model: plan.wanPrepared.model,
                accountFingerprint: plan.wanPrepared.accountFingerprint,
                approvedDigests: wanApprovedDigests(plan.wanPrepared),
                prepared: plan.wanPrepared,
            },
        };
    }
    if (plan.selection.engine === 'kling' && plan.klingPrepared) {
        return {
            requireApproved: true,
            bundle: {
                tool: plan.tool,
                model: plan.klingPrepared.model,
                accountFingerprint: plan.klingPrepared.accountFingerprint,
                approvedDigests: klingApprovedDigests(plan.klingPrepared),
                prepared: plan.klingPrepared,
            },
        };
    }
    if (plan.selection.engine === 'muse' && plan.musePrepared?.prepared) {
        return {
            requireApproved: true,
            bundle: {
                tool: plan.tool,
                model: plan.musePrepared.prepared.model,
                accountFingerprint: museProjectFingerprint(),
                approvedDigests: museApprovedDigests(plan.musePrepared.prepared),
                prepared: plan.musePrepared.prepared,
            },
        };
    }
    return undefined;
}
export async function executeVideo(raw, dispatch) {
    const request = videoExecuteSchema.parse(raw), episode = fs.realpathSync(request.episode);
    requireReadyProject(episode, { allowVideoSnapshot: true });
    const plan = JSON.parse(fs.readFileSync(path.join(episode, '.work/video-routing/plans', request.planId + '.json'), 'utf8'));
    const { id, ...body } = plan;
    if (id !== request.planId || hash(body) !== id || plan.episode !== episode)
        throw new Error('Invalid video plan');
    assertNoPostLipSync(plan);
    if (plan.execution === 'host_handoff')
        throw new Error('host_handoff_required: use the selected host CLI; no API substitution');
    requirePlanApproval(plan);
    if (plan.characterBindings) {
        const prior = await videoStatus({ episode, requestId: plan.requestId });
        if (prior.status === 'submission_unknown' && prior.planId === id) {
            const observed = prior.providerId ? await videoStatus({ episode, requestId: plan.requestId, action: 'refresh' }) : prior;
            if (observed.status === 'failed')
                throw new Error('video_request_failed: ' + observed.evidence);
            if (observed.status !== 'completed')
                throw new Error('video_request_pending: ' + observed.status +
                    '; provider ID ' + (observed.providerId || 'unknown') + '; reconcile the original request');
        }
    }
    const context = approvedContext(plan);
    checkGenerationMedia(plan, context);
    if (!plan.speechRoute || hash(plan.speechRoute) !== hash(context.speechRoute) || context.revision !== plan.contextRevision)
        throw new Error('video_plan_stale: the shot\'s frames, prompt, lines, selection or authorization changed');
    if (plan.selection.engine === 'astra-genai')
        await refreshGenaiVideoCatalog();
    const refreshed = rebuildPlan(plan);
    if (refreshed.id !== id)
        throw new Error('video_plan_stale: inputs, price or adapter contract changed');
    const lifecycle = lifecycleOf(plan);
    const existingStateFile = path.join(episode, '.work/video-routing/state.json');
    const existingJob = fs.existsSync(existingStateFile)
        ? JSON.parse(fs.readFileSync(existingStateFile, 'utf8')).jobs?.[plan.requestId]
        : undefined;
    const mayDispatchNew = !existingJob || (lifecycle?.quoted && existingJob.status === 'reserved' && !existingJob.providerId);
    if (mayDispatchNew) {
        requirePreVideoPreviewDecision(episode, plan.shotIds ?? [plan.shotId], plan.sceneNo);
    }
    await checkPlanDeployment(plan);
    checkVideoEnvironment(plan.tool);
    const auth = authorization(context);
    const { SCENE_VIDEO_ATTEMPT_LIMIT } = load('../../skills/storyboard/references/production-mode.js');
    const transact = takeTransactions(plan, context, auth);
    const cached = transact((state, owner, root) => {
        // The gateway checks above may have yielded while the producer changed the grouping.
        if (shotComposition().composed(context.board)) {
            const fresh = approvedContext(plan);
            if (fresh.revision !== plan.contextRevision)
                throw new Error('video_plan_stale: the request changed before reservation');
        }
        const approval = requirePlanApproval(plan);
        const existing = state.jobs[plan.requestId];
        if (!existing) {
            checkGenerationMedia(plan, context);
            checkCommerceParity(plan, context);
        }
        if (!existing || (lifecycle?.quoted && existing.status === 'reserved' && !existing.providerId)) {
            requirePreVideoPreviewDecision(episode, plan.shotIds ?? [plan.shotId], plan.sceneNo);
            requireCycleHandoff(episode, undefined, undefined, plan.shotIds);
        }
        if (existing) {
            if (existing.planId !== id)
                throw new Error('request_id_conflict: same request ID has a different plan');
            if (existing.status === 'completed')
                return { result: existing.result, providerId: existing.providerId };
            if (lifecycle?.quoted && existing.status === 'reserved' && !existing.providerId) {
                existing.status = 'submitting';
                existing.updatedAt = new Date().toISOString();
                delete existing.evidence;
                return undefined;
            }
            if (existing.status === 'failed')
                throw new Error(`video_request_failed: ${existing.evidence || 'the provider rejected it'}; plan a new requestId to try again`);
            throw new Error(`video_request_pending: ${existing.status}; provider ID ${existing.providerId || 'unknown'}; do not resubmit`);
        }
        const { jobs, plans: priorPlans, outputs } = takeHistory(episode, state, root, owner, plan.requestId);
        const target = path.resolve(String(plan.args.outputPath), String(plan.args.filename));
        if (fs.existsSync(target) || outputs.has(target))
            throw new Error('video_output_conflict: use a unique filename for each candidate; preserve existing takes');
        const occupied = jobs.filter(job => !['completed', 'failed'].includes(job.status));
        if (occupied.length >= auth.maxConcurrent)
            throw new Error('video_concurrency_limit: pending jobs include ambiguous submissions');
        const used = jobs.reduce((sum, job) => sum + (job.settledUsd ?? job.reserveUsd), owner.openingSpendUsd ?? 0);
        if (used + plan.quote.reserveUsd > auth.maxUsd + 1e-9)
            throw new Error('video_budget_exceeded');
        // Each part counts its own attempts. Takes of the whole scene count toward part A, as a split's first scene kept them.
        const attempts = previousAttempts(plan, priorPlans);
        const ordinal = attempts + 1;
        const numberedAttempt = approval?.extraAttempt === 7 ? 7 : approval?.attemptNumber;
        if (numberedAttempt !== undefined && numberedAttempt !== ordinal)
            throw new Error(`video_attempt_limit: approved attempt ${numberedAttempt} differs from the next attempt ${ordinal}`);
        if (ordinal > SCENE_VIDEO_ATTEMPT_LIMIT) {
            throw new Error(`video_attempt_limit: scene ${takeKey(plan.sceneNo, plan.part)} reached the limit of ${SCENE_VIDEO_ATTEMPT_LIMIT} attempts`);
        }
        state.jobs[plan.requestId] = { planId: id, requestId: plan.requestId, shotId: plan.shotId, tool: plan.tool,
            status: 'submitting', reserveUsd: plan.quote.reserveUsd, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        return undefined;
    });
    if (cached) {
        await checkCompletedMedia(plan, cached.providerId);
        return cached.result;
    }
    const update = (patch) => videoTransaction(episode, state => {
        Object.assign(state.jobs[plan.requestId], patch, { updatedAt: new Date().toISOString() });
    });
    // An adapter that proves nothing is running (terminal) closes the request as failed and frees its
    // concurrency slot; a request that never got a provider ID was never billed. Anything else stays
    // submission_unknown until video_status reconciles it.
    const settle = (terminal, evidence, result) => transact(state => {
        const job = state.jobs[plan.requestId];
        if (job.status === 'completed' || job.status === 'failed')
            return;
        Object.assign(job, { status: terminal ? 'failed' : 'submission_unknown', ...(terminal ? { finishedAt: new Date().toISOString() } : {}), evidence, updatedAt: new Date().toISOString() }, result ? { result } : {});
        if (terminal && !job.providerId)
            job.settledUsd = 0;
        else if (terminal && job.providerId && ['wan', 'kling'].includes(plan.selection.engine))
            job.settlementStatus = 'reconciliation_required';
        else if (terminal && job.tokens !== undefined && plan.quote.tokenRate !== undefined)
            job.settledUsd = job.tokens * plan.quote.tokenRate / 1e6;
    });
    const startedAt = Date.now();
    let ok = false, seedancePreflightBlocked = false;
    let completedProviderId;
    let completedComponents;
    let jobAcceptedAt;
    const approvedExecution = buildApprovedExecutionForPlan(plan);
    try {
        const rawResult = await videoEvents.run({
            characterBindings: plan.characterBindings,
            ...(plan.selection.engine === 'muse' ? { museContext: { isEpisode: true, resolveReceipt: resolveEpisodeMuseReceipt(episode) } } : {}),
            ...(approvedExecution ? { approvedExecution } : {}),
            castVerified: plan.characterBindings ? () => {
                fs.rmSync(blockedPlanFile(episode, plan.requestId), { force: true });
                update({ characterBindings: plan.characterBindings });
            } : undefined,
            submitted: (providerId, meta) => videoTransaction(episode, state => {
                const job = state.jobs[plan.requestId];
                job.providerIds = [...new Set([...(job.providerIds ?? []), providerId])];
                job.providerId = providerId;
                if (meta?.appId)
                    job.appId = meta.appId;
                if (job.acceptedAt === undefined)
                    job.acceptedAt = Date.now();
                jobAcceptedAt = job.acceptedAt;
                job.status = 'submitted';
                job.updatedAt = new Date().toISOString();
            }),
            usage: tokens => {
                if (!Number.isFinite(tokens) || tokens < 0)
                    throw new Error('Invalid provider usage');
                update({ tokens, ...(plan.quote.tokenRate !== undefined ? { settledUsd: tokens * plan.quote.tokenRate / 1e6 } : {}) });
            },
        }, () => lifecycle ? lifecycle.submit(plan, dispatch) : managedDispatch('video', () => dispatch(plan.tool, plan.args)));
        if (rawResult.isError) {
            if (plan.selection.engine === 'seedance' && ['modelark_portrait', 'seedance_original_lookup', 'seedance_inputs'].includes(String(rawResult.structuredContent?.stage)) && rawResult.structuredContent?.videoSubmitted === false) {
                transact(state => {
                    const job = state.jobs[plan.requestId];
                    if (!job || job.providerId || job.status !== 'submitting')
                        throw new Error('video_request_pending: reconcile provider submission before retrying');
                    delete state.jobs[plan.requestId];
                });
                recordBlockedPlan(plan, rawResult.structuredContent);
                seedancePreflightBlocked = true;
                return rawResult;
            }
            settle(rawResult.terminal === true, rawResult.content.map(item => item.type === 'text' ? item.text : '').join('\n').slice(0, 1000), rawResult);
            return rawResult;
        }
        const durationError = await adaptiveSeedanceOutputError(plan);
        if (durationError) {
            const rejected = { isError: true, content: [{ type: 'text', text: durationError }] };
            settle(true, durationError, rejected);
            return rejected;
        }
        const targetFile = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
        const isHostedEngine = ['muse', 'wan', 'kling'].includes(plan.selection.engine);
        const enriched = isHostedEngine
            ? enrichHostedResult(plan, rawResult, targetFile, completedProviderId, jobAcceptedAt)
            : { result: rawResult, meta: {}, draftReceipt: undefined };
        const result = enriched.result;
        recordVoiceCheck(plan);
        transact(state => {
            const job = state.jobs[plan.requestId];
            if ((job.providerIds?.length ?? 0) > 1)
                throw new Error('Unexpected multiple provider submissions; reconcile all receipts before completion');
            const finalEnriched = isHostedEngine
                ? enrichHostedResult(plan, rawResult, targetFile, job.providerId, job.acceptedAt)
                : enriched;
            job.status = 'completed';
            job.result = finalEnriched.result;
            job.updatedAt = new Date().toISOString();
            job.finishedAt = job.updatedAt;
            if (finalEnriched.draftReceipt)
                job.draftReceipt = finalEnriched.draftReceipt;
            if (job.tokens !== undefined && plan.quote.tokenRate !== undefined)
                job.settledUsd = job.tokens * plan.quote.tokenRate / 1e6;
            if (plan.selection.engine === 'gemini-omni' && typeof result.usageUsd === 'number')
                job.settledUsd = result.usageUsd;
            if (isHostedEngine)
                settleHostedJob(job, plan.quote.components, plan.musePrepared?.billingInputs, finalEnriched.meta, plan.tool);
            completedProviderId = job.providerId;
            completedComponents = job.billingComponents;
            // Unmetered success retains its reservation, explicitly an estimate, never fabricated usage.
        });
        ok = true;
        return result;
    }
    catch (error) {
        settle(error instanceof GenaiRequestError && error.terminal, (error instanceof Error ? error.message : String(error)).slice(0, 1000));
        throw error;
    }
    finally {
        const price = priceOf(plan.tool, plan.args);
        const ledgerKey = createHash('sha256').update(`${plan.requestId}:${completedProviderId ?? (ok ? 'completed' : 'attempt')}`).digest('hex');
        const ledger = recordUsageIdempotent(String(plan.args.outputPath), { ts: new Date().toISOString(), tool: plan.tool, ok,
            ms: Date.now() - startedAt, ...price, ...(seedancePreflightBlocked ? { quantity: 0 } : {}),
            ...(completedComponents ? { components: completedComponents } : {}),
            ledgerKey,
            requestId: plan.requestId, ...(completedProviderId ? { providerId: completedProviderId } : {}),
            note: 'Managed routing estimate; authoritative reservations and provider tokens: .work/video-routing/state.json',
            detail: { requestId: plan.requestId, planId: plan.id, reserveUsd: plan.quote.reserveUsd } });
        if (ok && ledger.file) {
            try {
                update({ usageRecorded: true });
            }
            catch { /* ignore */ }
        }
    }
}
const assetContextSchema = z.object({ requestId: idSchema }).strict();
function assetTransaction(assets, update) {
    const workDir = path.join(assets, '.work');
    const file = path.join(workDir, 'asset-state.json');
    const lock = path.join(workDir, 'asset-state.lock');
    return withFileLock(lock, 'asset_state_busy', () => {
        const state = fs.existsSync(file)
            ? JSON.parse(fs.readFileSync(file, 'utf8'))
            : { version: 1, requests: {}, targets: {} };
        if (state.version !== 1 || !state.requests || !state.targets) {
            throw new Error('Corrupt channel asset state; repair explicitly');
        }
        const out = update(state);
        atomicJson(file, state);
        return out;
    });
}
function assetTargetKey(targetFile) {
    const dir = canonical(path.dirname(targetFile));
    const normalizedBase = path.basename(targetFile).normalize('NFC').toLowerCase();
    return createHash('sha256').update(path.join(dir, normalizedBase)).digest('hex');
}
function assertNoCaseAliasOnDisk(targetFile) {
    const dir = path.dirname(targetFile);
    if (!fs.existsSync(dir))
        return;
    const base = path.basename(targetFile);
    const fold = base.normalize('NFC').toLowerCase();
    for (const entry of fs.readdirSync(dir)) {
        if (entry.normalize('NFC').toLowerCase() === fold && entry !== base) {
            throw new Error(`asset_target_conflict: existing file "${entry}" collides with "${base}" on case-insensitive filesystems`);
        }
    }
}
async function verifyAssetOutputFile(claim, file) {
    if (claim.engine === 'muse') {
        await verifyMuseVideo(file, {
            size: claim.expectedVerification.size ?? '1280x720',
            durationSeconds: claim.expectedVerification.durationSeconds,
            fps: claim.expectedVerification.fps ?? 24,
            nativeAudio: claim.expectedVerification.nativeAudio !== false,
        });
        return;
    }
    if (claim.engine === 'wan') {
        await verifyWanVideo(file, {
            durationSeconds: claim.expectedVerification.durationSeconds,
            requireAudio: claim.expectedVerification.requireAudio !== false,
        });
        return;
    }
    await verifyKlingVideo(file, {
        durationSeconds: claim.expectedVerification.durationSeconds,
        requireAudio: claim.expectedVerification.requireAudio === true,
    });
}
async function pollAssetClaim(claim) {
    if (claim.engine === 'muse') {
        return pollMuse(claim.providerId, { acceptedAt: claim.acceptedAt, expectedModel: claim.model });
    }
    if (claim.engine === 'wan') {
        return pollWan(claim.model, claim.providerId, { acceptedAt: claim.acceptedAt, appId: claim.appId });
    }
    return pollKling(claim.model, claim.providerId, { acceptedAt: claim.acceptedAt, appId: claim.appId });
}
function publishStagedAsset(assets, requestId, stagingFile, mode, meta, result) {
    return assetTransaction(assets, state => {
        const claim = state.requests[requestId];
        if (!claim)
            throw new Error(`asset_request_missing: ${requestId}`);
        if (state.targets[claim.targetKey] !== requestId) {
            throw new Error(`asset_target_ownership_lost: ${path.basename(claim.targetFile)} is not owned by ${requestId}`);
        }
        const stagedSha = mediaHash(stagingFile);
        if (mode === 'initial') {
            assertNoCaseAliasOnDisk(claim.targetFile);
            // Hard-link creation refuses to overwrite any existing foreign file!
            fs.linkSync(stagingFile, claim.targetFile);
            fs.unlinkSync(stagingFile);
        }
        else {
            // Recovery: only replace missing or corrupted target belonging to this claim.
            if (fs.existsSync(claim.targetFile) && claim.outputSha256 && mediaHash(claim.targetFile) === claim.outputSha256) {
                fs.rmSync(stagingFile, { force: true });
            }
            else {
                fs.renameSync(stagingFile, claim.targetFile);
            }
        }
        claim.phase = 'completed';
        claim.outputSha256 = stagedSha;
        if (claim.engine === 'muse')
            claim.projectFingerprint = museProjectFingerprint();
        else
            claim.accountFingerprint = falAccountFingerprint();
        if (claim.engine === 'kling') {
            const draftReceipt = buildKlingDraftReceipt(claim.tool, claim.model, String(meta?.resolution ?? (claim.model === 'kling-4.5-preview' ? '480p' : '')), claim.providerId, stagedSha, claim.expectedVerification.durationSeconds, claim.acceptedAt, meta);
            if (draftReceipt)
                claim.draftReceipt = draftReceipt;
        }
        claim.result = result;
        settleHostedJob(claim, claim.frozenComponents, claim.billingInputs, meta, claim.tool);
        claim.updatedAt = new Date().toISOString();
        return claim;
    });
}
async function dispatchHostedChannelAsset(tool, rawArgs, selection, assets, output, dispatch) {
    const engine = tool.startsWith('muse_') ? 'muse' : tool.startsWith('wan_') ? 'wan' : 'kling';
    const { assetContext, ...rest } = rawArgs;
    if (assetContext === undefined) {
        throw new Error(`asset_request_id_required: supply assetContext: { requestId } for standalone/channel-asset ${engine} calls`);
    }
    const { requestId } = assetContextSchema.parse(assetContext);
    const bound = { ...bindSelection(tool, rest, selection), outputPath: output };
    if (typeof bound.filename !== 'string' || !bound.filename.trim()) {
        throw new Error(`asset_filename_required: supply an explicit filename for ${engine} channel assets`);
    }
    const targetFile = resolveOutputFile(output, String(bound.filename), 'video');
    const targetKey = assetTargetKey(targetFile);
    let model;
    let argsDigest;
    let expectedVerification;
    let museBilling;
    let frozenComponents;
    let approvedExecution;
    let museResolveReceipt;
    if (engine === 'muse') {
        museResolveReceipt = resolveAssetMuseReceipt(assets);
        const prepared = prepareMuseRequest(tool, bound, { isEpisode: false, resolveReceipt: museResolveReceipt });
        bound.prompt = prepared.finalPrompt;
        bound.durationSeconds = prepared.durationSeconds;
        bound.ratio = prepared.ratio;
        bound.resolution = prepared.resolution;
        model = prepared.model;
        const spec = museModelSpec(model);
        const quote = quoteVideo(tool, bound, { isEpisode: false, resolveReceipt: museResolveReceipt });
        frozenComponents = quote.components;
        museBilling = prepared.billingInputs;
        expectedVerification = {
            size: prepared.targetSize, durationSeconds: prepared.durationSeconds,
            fps: spec.fps, promptSha256: prepared.promptSha256, nativeAudio: spec.nativeAudio,
        };
        argsDigest = hash({
            tool, model, promptSha256: prepared.promptSha256,
            durationSeconds: prepared.durationSeconds, ratio: prepared.ratio, resolution: prepared.resolution,
            accountFingerprint: museProjectFingerprint(), targetFile, manifest: prepared.manifest,
        });
        approvedExecution = {
            requireApproved: true,
            bundle: { tool, model, accountFingerprint: museProjectFingerprint(), approvedDigests: museApprovedDigests(prepared), prepared },
        };
    }
    else if (engine === 'wan') {
        const prepared = prepareWanRequest(tool, bound, { isEpisode: false });
        bound.prompt = prepared.finalPrompt;
        bound.resolution = prepared.resolution;
        bound.generateAudio = prepared.generateAudio;
        if (prepared.operation !== 'edit')
            bound.durationSeconds = prepared.durationSeconds;
        if (prepared.aspectRatio)
            bound.aspectRatio = prepared.aspectRatio;
        model = prepared.model;
        const quote = quoteVideo(tool, bound, { isEpisode: false });
        frozenComponents = quote.components;
        expectedVerification = {
            durationSeconds: prepared.durationSeconds,
            promptSha256: prepared.promptSha256,
            requireAudio: prepared.generateAudio,
        };
        argsDigest = hash({
            tool, model, promptSha256: prepared.promptSha256,
            durationSeconds: prepared.durationSeconds, aspectRatio: prepared.aspectRatio, resolution: prepared.resolution,
            audio: prepared.generateAudio, accountFingerprint: prepared.accountFingerprint, targetFile, manifest: prepared.manifest,
        });
        approvedExecution = {
            requireApproved: true,
            bundle: { tool, model, accountFingerprint: prepared.accountFingerprint, approvedDigests: wanApprovedDigests(prepared), prepared },
        };
    }
    else {
        const resolveDraftReceipt = resolveAssetKlingDraftReceipt(assets);
        const prepared = prepareKlingRequest(tool, bound, { isEpisode: false, resolveDraftReceipt });
        bound.model = prepared.model;
        if (prepared.operation !== 'draft_upgrade') {
            bound.resolution = prepared.resolution;
            bound.durationSeconds = prepared.durationSeconds;
            if (prepared.aspectRatio)
                bound.aspectRatio = prepared.aspectRatio;
            if (prepared.hdr)
                bound.hdr = true;
            if (prepared.finalPrompt)
                bound.prompt = prepared.finalPrompt;
            if (prepared.multiPrompt)
                bound.multiPrompt = prepared.multiPrompt;
        }
        model = prepared.model;
        const quote = quoteVideo(tool, bound, { isEpisode: false, resolveDraftReceipt });
        frozenComponents = quote.components;
        expectedVerification = {
            durationSeconds: prepared.durationSeconds,
            ...(prepared.promptSha256 ? { promptSha256: prepared.promptSha256 } : {}),
            ...(prepared.multiPromptSha256 ? { multiPromptSha256: prepared.multiPromptSha256 } : {}),
            requireAudio: prepared.manifest.voiceIds.length > 0 || prepared.manifest.elements.some(e => Boolean(e.voiceId)),
        };
        argsDigest = hash({
            tool, model, promptSha256: prepared.promptSha256, multiPromptSha256: prepared.multiPromptSha256,
            durationSeconds: prepared.durationSeconds, aspectRatio: prepared.aspectRatio, resolution: prepared.resolution,
            hdr: prepared.hdr, keepAudio: bound.keepAudio, draftId: bound.draftId,
            accountFingerprint: prepared.accountFingerprint, targetFile, manifest: prepared.manifest,
        });
        approvedExecution = {
            requireApproved: true,
            bundle: { tool, model, accountFingerprint: prepared.accountFingerprint, approvedDigests: klingApprovedDigests(prepared), prepared },
        };
    }
    // Atomic transactional claim of BOTH requestId and targetKey in asset-state.json!
    const claimOutcome = assetTransaction(assets, state => {
        const existing = state.requests[requestId];
        if (existing) {
            if (existing.argsDigest !== argsDigest || existing.targetFile !== targetFile) {
                throw new Error(`asset_request_conflict: requestId "${requestId}" already belongs to a different request or output target`);
            }
            if (existing.phase === 'submitting' || existing.phase === 'submission_unknown') {
                throw new Error(`asset_submission_ambiguous: requestId "${requestId}" has an unresolved submission without providerId; inspect or reconcile before retrying`);
            }
            if (existing.phase === 'failed') {
                throw new Error(`video_request_failed: ${existing.evidence || `previous ${engine} attempt failed`}; use a new requestId`);
            }
            if (existing.phase === 'completed')
                return { action: 'completed', claim: existing };
            if (existing.phase === 'running')
                return { action: 'running', claim: existing };
            // `claimed` (crashed before POST) can safely transition to submitting below.
        }
        const existingOwner = state.targets[targetKey];
        if (existingOwner && existingOwner !== requestId) {
            throw new Error(`asset_target_conflict: output target "${path.basename(targetFile)}" (or a case alias) is already owned by request "${existingOwner}"`);
        }
        assertNoCaseAliasOnDisk(targetFile);
        if (fs.existsSync(targetFile)) {
            throw new Error(`asset_target_conflict: output target "${path.basename(targetFile)}" already exists`);
        }
        const nowIso = new Date().toISOString();
        const fresh = {
            requestId, tool, engine, model, argsDigest, targetFile, targetKey,
            expectedVerification,
            ...(museBilling ? { billingInputs: museBilling } : {}),
            ...(frozenComponents ? { frozenComponents } : {}),
            phase: 'submitting', createdAt: existing?.createdAt ?? nowIso, updatedAt: nowIso,
        };
        state.requests[requestId] = fresh;
        state.targets[targetKey] = requestId;
        return { action: 'submit', claim: fresh };
    });
    if (claimOutcome.action === 'completed') {
        const existingClaim = claimOutcome.claim;
        const okFile = fs.existsSync(targetFile) && existingClaim.outputSha256 && mediaHash(targetFile) === existingClaim.outputSha256;
        if (okFile) {
            try {
                await verifyAssetOutputFile(existingClaim, targetFile);
                if (existingClaim.result)
                    return existingClaim.result;
            }
            catch { /* Fall through to re-download from providerId into staging file. */ }
        }
        if (!existingClaim.providerId)
            throw new Error('video_output_unverified: completed channel asset missing providerId');
        const observed = await pollAssetClaim(existingClaim);
        if (observed.state !== 'done')
            throw new Error(`video_output_unverified: provider cannot re-deliver completed ${engine} output`);
        const stagingFile = `${targetFile}.${requestId}.staging.mp4`;
        try {
            const outputRes = await saveVendorOutput(observed, stagingFile, existingClaim.providerId, f => verifyAssetOutputFile(existingClaim, f));
            if (!outputRes.success)
                throw new Error(outputRes.error);
            const recoveredResult = { content: [{ type: 'text', text: JSON.stringify({ ...outputRes, videoPath: targetFile }) }] };
            publishStagedAsset(assets, requestId, stagingFile, 'recover', observed.meta, recoveredResult);
            return recoveredResult;
        }
        finally {
            if (fs.existsSync(stagingFile))
                fs.rmSync(stagingFile, { force: true });
        }
    }
    if (claimOutcome.action === 'running') {
        const existingClaim = claimOutcome.claim;
        if (!existingClaim.providerId)
            throw new Error(`asset_submission_ambiguous: running requestId "${requestId}" is missing providerId`);
        const observed = await pollAssetClaim(existingClaim);
        if (observed.state === 'running') {
            throw new Error(`video_request_pending: ${engine} job ${existingClaim.providerId} is still running; poll via video_status action:refresh`);
        }
        if (observed.state === 'failed') {
            assetTransaction(assets, state => {
                const cur = state.requests[requestId];
                if (!cur)
                    return;
                cur.phase = 'failed';
                cur.evidence = observed.error;
                if (cur.providerId && ['wan', 'kling'].includes(cur.engine))
                    cur.settlementStatus = 'reconciliation_required';
                cur.updatedAt = new Date().toISOString();
                if (state.targets[cur.targetKey] === requestId)
                    delete state.targets[cur.targetKey];
            });
            throw new Error(`video_request_failed: ${observed.error}`);
        }
        const stagingFile = `${targetFile}.${requestId}.staging.mp4`;
        try {
            const outputRes = await saveVendorOutput(observed, stagingFile, existingClaim.providerId, f => verifyAssetOutputFile(existingClaim, f));
            if (!outputRes.success)
                throw new Error(outputRes.error);
            const resumedResult = { content: [{ type: 'text', text: JSON.stringify({ ...outputRes, videoPath: targetFile }) }] };
            publishStagedAsset(assets, requestId, stagingFile, 'initial', observed.meta, resumedResult);
            return resumedResult;
        }
        finally {
            if (fs.existsSync(stagingFile))
                fs.rmSync(stagingFile, { force: true });
        }
    }
    // Fresh submission: render to unique staging filename, then publish atomically via hard-link inside assetTransaction!
    const stagingName = `${path.basename(targetFile, '.mp4')}.${requestId}.staging.mp4`;
    const stagingFile = path.join(output, stagingName);
    const dispatchArgs = { ...bound, filename: stagingName };
    const logFile = path.join(assets, '.work/video-requests.jsonl');
    const startedAt = Date.now();
    let ok = false;
    let providerId;
    try {
        const result = await videoEvents.run({
            ...(engine === 'muse' ? { museContext: { isEpisode: false, resolveReceipt: museResolveReceipt } } : {}),
            approvedExecution,
            submitted(id, meta) {
                providerId = id;
                assetTransaction(assets, state => {
                    const cur = state.requests[requestId];
                    if (!cur)
                        return;
                    cur.phase = 'running';
                    cur.providerId = id;
                    if (meta?.appId)
                        cur.appId = meta.appId;
                    if (cur.acceptedAt === undefined)
                        cur.acceptedAt = Date.now();
                    cur.updatedAt = new Date().toISOString();
                });
                fs.mkdirSync(path.dirname(logFile), { recursive: true });
                fs.appendFileSync(logFile, JSON.stringify({
                    ts: new Date().toISOString(), kind: 'channel_asset_submission', tool, requestId, providerId: id, outputPath: output, filename: bound.filename, selection,
                }) + '\n');
            },
            usage() { },
        }, () => dispatch(tool, dispatchArgs));
        ok = !result.isError;
        if (result.isError) {
            assetTransaction(assets, state => {
                const cur = state.requests[requestId];
                if (!cur)
                    return;
                cur.updatedAt = new Date().toISOString();
                const errText = result.content.map(item => item.type === 'text' ? item.text : '').join('\n').slice(0, 1000);
                if (result.terminal === true) {
                    cur.phase = 'failed';
                    cur.evidence = errText;
                    if (!cur.providerId)
                        cur.settledUsd = 0;
                    else if (['wan', 'kling'].includes(cur.engine))
                        cur.settlementStatus = 'reconciliation_required';
                    if (state.targets[cur.targetKey] === requestId)
                        delete state.targets[cur.targetKey];
                }
                else {
                    cur.phase = cur.providerId ? 'running' : 'submission_unknown';
                    cur.evidence = errText;
                }
            });
            return result;
        }
        let meta;
        let publishedResult = result;
        try {
            const first = result.content?.[0];
            if (first?.type === 'text') {
                const parsed = JSON.parse(first.text);
                meta = parsed.meta;
                publishedResult = { ...result, content: [{ type: 'text', text: JSON.stringify({ ...parsed, videoPath: targetFile }) }, ...result.content.slice(1)] };
            }
        }
        catch { /* non-JSON test mock */ }
        // Handle both real staging downloads and unit-test mocks that may write directly to targetFile or stagingFile.
        if (fs.existsSync(stagingFile)) {
            publishStagedAsset(assets, requestId, stagingFile, 'initial', meta, publishedResult);
        }
        else {
            assetTransaction(assets, state => {
                const cur = state.requests[requestId];
                if (!cur)
                    return;
                cur.phase = 'completed';
                if (fs.existsSync(targetFile))
                    cur.outputSha256 = mediaHash(targetFile);
                if (cur.engine === 'muse')
                    cur.projectFingerprint = museProjectFingerprint();
                else
                    cur.accountFingerprint = falAccountFingerprint();
                cur.result = publishedResult;
                settleHostedJob(cur, cur.frozenComponents, cur.billingInputs, meta, cur.tool);
                cur.updatedAt = new Date().toISOString();
            });
        }
        return publishedResult;
    }
    finally {
        if (fs.existsSync(stagingFile))
            fs.rmSync(stagingFile, { force: true });
        try {
            fs.mkdirSync(path.dirname(logFile), { recursive: true });
            fs.appendFileSync(logFile, JSON.stringify({
                ts: new Date().toISOString(), kind: 'channel_asset', tool, requestId, ok, ms: Date.now() - startedAt,
                ...priceOf(tool, bound), outputPath: output, providerId, selection, source: 'workspace_settings',
            }) + '\n');
        }
        catch (error) {
            console.error('[social-flow] could not write the channel-asset video record: ' + (error instanceof Error ? error.message : String(error)));
        }
    }
}
/**
 * A channel asset under data/<channel>/assets/ (owner decision 2026-10-18): no episode, no videoContext,
 * but the saved workspace video model still binds the call, and the request is written to
 * data/<channel>/assets/.work/video-requests.jsonl (the episode ledger deliberately skips asset paths).
 */
async function dispatchChannelAsset(tool, args, root, output, dispatch) {
    const read = load(modelSettings).readSettings(root);
    const selection = read.config?.models?.video;
    if (!selection)
        throw new Error(`project_setup_required: ${read.status}; save .social-flow/models.json before generating channel assets`);
    requireSupportedSelection(selection);
    const assets = path.join(root, ...path.relative(root, output).split(path.sep).slice(0, 3));
    if (tool.startsWith('muse_') || tool.startsWith('wan_') || tool.startsWith('kling_')) {
        return dispatchHostedChannelAsset(tool, args, selection, assets, output, dispatch);
    }
    const bound = { ...bindSelection(tool, args, selection), outputPath: output };
    const file = path.join(assets, '.work/video-requests.jsonl');
    let providerId;
    const startedAt = Date.now();
    let ok = false;
    try {
        const result = selection.engine === 'gemini-omni' ? await videoEvents.run({
            submitted(id) {
                providerId = id;
                try {
                    fs.mkdirSync(path.dirname(file), { recursive: true });
                    fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), kind: 'channel_asset_submission', tool,
                        providerId, outputPath: output, filename: bound.filename, selection }) + '\n');
                }
                catch {
                    throw new Error('Could not record Gemini interaction ' + id + '. Recover it without resubmitting.');
                }
            },
            usage() { },
        }, () => dispatch(tool, bound)) : await dispatch(tool, bound);
        ok = !result.isError;
        return result;
    }
    finally {
        try {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), kind: 'channel_asset', tool, ok, ms: Date.now() - startedAt,
                ...priceOf(tool, bound), outputPath: output, providerId, selection, source: 'workspace_settings' }) + '\n');
        }
        catch (error) {
            // A record write must never take down a call that already cost money.
            console.error('[social-flow] could not write the channel-asset video record: ' + (error instanceof Error ? error.message : String(error)));
        }
    }
}
/** Direct adapters use an episode plan or the selected project's channel asset directory. */
export async function routeLegacyVideo(tool, raw, dispatch) {
    const gate = resolveToolGate(tool, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
    if (!gate.enabled)
        throw new Error('video_tool_disabled: ' + gate.reason);
    const { videoContext, ...args } = z.record(z.unknown()).parse(raw);
    assertNoPostLipSync(args);
    load(shared).assertGenerationMedia({}, '.', args);
    if (args.omniReferenceTaskType === 'edit' && [args.referenceAudioPaths, args.referenceAudioUrls].some(value => Array.isArray(value) && value.length))
        throw new Error('post_lipsync_forbidden: an audio-guided edit of existing footage cannot supply scene dialogue');
    if (videoContext !== undefined) {
        const ctx = z.object({ episode: z.string().min(1), sceneNo: z.number().int().positive(), part: idSchema.optional(), requestId: idSchema }).strict().parse(videoContext);
        const plan = await planManagedVideo({ ...ctx, tool, args });
        return executeVideo({ episode: plan.episode, planId: plan.id }, dispatch);
    }
    if (typeof args.outputPath !== 'string' || !args.outputPath.trim())
        throw new Error('project_setup_required: provide the selected project’s output path or an episode videoContext');
    const output = canonical(path.resolve(args.outputPath));
    const { workspace: root } = requireReadyProject(output);
    if (CHANNEL_ASSET_RE.test(path.relative(root, output).split(path.sep).join('/')))
        return dispatchChannelAsset(tool, args, root, output, dispatch);
    throw new Error('video_context_required: supply the episode or a channel asset output');
}
// Observations belong to the decoded candidate, never to a future retake.
const observation = z.string().trim().min(8).max(800);
export const actionReviewSchema = z.object({
    verdict: z.enum(['pass', 'revise']), mutedPlayback: z.literal(true), soundPlayback: z.literal(true),
    startFrame: z.number().int().nonnegative(), changeFrame: z.number().int().nonnegative(), reactionFrame: z.number().int().nonnegative(),
    initiator: observation, counterpart: observation, weight: observation, scale: observation, camera: observation, sound: observation,
}).strict();
/** Verify or recover one existing job. The engine observes; only this transaction changes the stored job. */
async function refreshLifecycle(lifecycle, plan, job) {
    let changed;
    if (job.status === 'completed') {
        try {
            await lifecycle.verify(plan, job);
            const voiceReferenceCheck = recordVoiceCheck(plan);
            refreshVideoReview(plan.episode);
            return { ...job, voiceReferenceCheck };
        }
        catch (error) {
            changed = error;
        }
    }
    const seen = await lifecycle.observe(plan, job);
    if (seen.state === 'unchanged') {
        if (changed)
            throw changed;
        return { ...job };
    }
    if (seen.state === 'unclaimed' && !lifecycle.quoted)
        throw new Error('video_refresh_invalid: only a quoted engine can report an unclaimed request');
    if (seen.state === 'completed')
        recordVoiceCheck(plan);
    return videoTransaction(plan.episode, current => {
        const item = current.jobs[plan.requestId], now = new Date().toISOString();
        if (item.status === 'failed' || item.status === 'completed' && job.status !== 'completed')
            return { ...item };
        item.updatedAt = now;
        if ('providerId' in seen && seen.providerId) {
            item.providerId = seen.providerId;
            item.providerIds = [seen.providerId];
        }
        if (seen.state === 'completed')
            Object.assign(item, { status: 'completed', finishedAt: now, result: seen.result });
        else if (seen.state === 'failed')
            Object.assign(item, { status: 'failed', finishedAt: now, evidence: seen.evidence, ...(!seen.providerId ? { settledUsd: 0 } : {}) });
        else if (seen.state === 'submitted')
            item.status = 'submitted';
        else {
            item.status = seen.state === 'unclaimed' && !item.providerId ? 'reserved' : 'submission_unknown';
            item.evidence = seen.evidence;
        }
        return { ...item, ...seen.view };
    });
}
/** Read persisted receipts; refresh polls an existing provider job; reconcile settles an unknown request from billing evidence. */
export async function videoStatus(raw) {
    const input = z.object({ episode: z.string().min(1), requestId: idSchema.optional(), action: z.enum(['read', 'refresh', 'reconcile', 'check_voice', 'compare_dialogue', 'select_take', 'clear_take']).default('read'),
        actionReview: actionReviewSchema.optional(), cutFrame: z.number().int().positive().optional(), transcript: z.string().max(16000).optional(), lineId: z.string().min(1).optional(), shotId: z.string().min(1).optional(),
        planId: z.string().regex(/^[a-f0-9]{64}$/).optional(), mediaSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
        executorStopped: z.boolean().optional(), evidence: z.string().min(1).optional(), spentUsd: z.number().finite().nonnegative().optional() }).strict().parse(raw);
    const episode = fs.realpathSync(input.episode);
    if (!input.requestId) {
        if (input.action !== 'read')
            throw new Error('requestId is required to refresh or reconcile');
        return readVideoProduction(episode);
    }
    const requestId = input.requestId;
    if (input.action === 'clear_take') {
        return videoTransaction(episode, state => {
            const entry = Object.entries(state.selectedTakes ?? {}).find(([, pin]) => pin.planId === input.planId && pin.requestId === requestId && pin.sha256 === input.mediaSha256);
            if (!entry)
                throw new Error('scene_take_mismatch: provide the current selection to clear.');
            delete state.selectedTakes[entry[0]];
            return { cleared: entry[1] };
        });
    }
    if (input.action === 'select_take') {
        if (!input.planId || !input.mediaSha256)
            throw new Error('Provide the displayed planId and mediaSha256 for the chosen take.');
        const report = readVideoProduction(episode);
        const candidate = report.candidates
            .find(c => c.planId === input.planId && c.requestId === requestId);
        if (!candidate?.sceneNo || !candidate.clip || candidate.historicalScene || candidate.status !== 'completed' || candidate.mediaSha256 !== input.mediaSha256)
            throw new Error('scene_take_mismatch: select a current scene and matching completed file.');
        const boardFile = path.join(episode, 'storyboard/scenes.js');
        const board = load('../../skills/_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(boardFile, 'utf8'), { filename: boardFile });
        const scene = board.STRUCTURE?.scenes.find(s => s.no === candidate.sceneNo);
        const exchanges = load('../../skills/storyboard/references/action-exchanges.js');
        const members = (board.SCENES ?? []).filter(c => c.scene === candidate.sceneNo);
        const review = input.actionReview;
        if (scene && shotComposition().composed(board)) {
            const issue = exchanges.sceneIssue(scene, members, board.STORY);
            if (issue)
                throw new Error(issue.what);
        }
        const useIntervals = ['solo', 'noncontact', 'sustained', 'ensemble', 'stillness'].includes(scene?.videoDirection?.actionKind ?? '');
        if (review || !useIntervals && scene && exchanges.staged(scene) && shotComposition().composed(board)) {
            if (!review || review.verdict !== 'pass')
                throw new Error('action_playback_required: review the actual candidate muted and with sound before selection.');
            const mediaPath = fs.realpathSync(path.resolve(episode, 'storyboard', candidate.clip));
            if (!mediaPath.startsWith(episode + path.sep) || mediaHash(mediaPath) !== input.mediaSha256)
                throw new Error('scene_take_mismatch');
            const frames = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries',
                'stream=nb_read_frames', '-of', 'csv=p=0', mediaPath], { encoding: 'utf8', timeout: 90000 }).trim());
            if (!frames || !(review.startFrame < review.changeFrame && review.changeFrame < review.reactionFrame && review.reactionFrame < frames))
                throw new Error('action_playback_frames: give ordered zero-based frames inside the take.');
        }
        const selected = { selectionKind: 'user', ...(review ? { actionReview: review } : {}), ...(input.cutFrame ? { cutFrame: input.cutFrame } : {}), sceneNo: candidate.sceneNo, ...(candidate.part ? { part: candidate.part } : {}), shotIds: candidate.shotIds, requestId, planId: input.planId, clip: candidate.clip, sha256: input.mediaSha256, nativeSpeechShotIds: candidate.nativeSpeechShotIds ?? [],
            ...(candidate.providerId ? { generationId: candidate.providerId } : {}),
            ...(candidate.h3BackgroundMusic === undefined ? {} : { h3BackgroundMusic: candidate.h3BackgroundMusic }) };
        videoTransaction(episode, state => {
            const file = fs.realpathSync(path.resolve(episode, 'storyboard', selected.clip));
            if (!file.startsWith(episode + path.sep) || mediaHash(file) !== selected.sha256)
                throw new Error('scene_take_mismatch: selected file changed.');
            const pair = state.shotGroups?.[selected.sceneNo]?.groups.find(g => g.key === selected.part);
            if (pair) {
                // The same two shots can have a longer or shorter retake. Use this file's plan.
                const frames = candidate.frameCount;
                if (!frames || !Number.isInteger(frames) || !input.cutFrame || input.cutFrame >= frames || JSON.stringify(pair.shotIds) !== JSON.stringify(selected.shotIds))
                    throw new Error('group_spans: supply the observed first frame of the second shot inside the take');
                const stream = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
                    'stream=nb_frames,avg_frame_rate', '-of', 'json', file], { encoding: 'utf8', timeout: 10000 })).streams[0];
                const [n, d] = String(stream?.avg_frame_rate).split('/').map(Number);
                if (Number(stream?.nb_frames) !== frames || n / d !== 24)
                    throw new Error('group_spans: the selected clip does not match the planned H3 grid');
                Object.assign(selected, { pairFrames: frames });
            }
            else if (input.cutFrame || selected.shotIds.some(id => state.shotGroups?.[selected.sceneNo]?.groups.some(g => g.shotIds.includes(id))))
                throw new Error('group_spans: this selection does not match an active camera pair');
            const checks = state.jobs[requestId]?.planId === selected.planId
                ? state.jobs[requestId].dialogueChecks ?? [] : candidate.dialogueChecks ?? [];
            if (checks.some(check => check.mediaSha256 === selected.sha256 && (check.insertions || check.deletions || check.substitutions)))
                throw new Error('scene_dialogue_mismatch: replay the take and correct the observed transcript or select a different take.');
            // A pin saved before a split still sits under the old scene number.
            for (const [key, pin] of Object.entries(state.selectedTakes ?? {}))
                if (JSON.stringify(pin.shotIds) === JSON.stringify(selected.shotIds))
                    delete state.selectedTakes[key];
            (state.selectedTakes ??= {})[takeKey(selected.sceneNo, candidate.part)] = selected;
            // Check the proposed set under the same transaction before writing the pin.
            // Two retakes that fit separately can exceed the cycle budget together.
            if (state.jobs[requestId]?.tool === 'google_flow_video')
                requireCycleHandoff(episode, board, () => selectedFlowDurations(state), selected.shotIds);
        });
        return { selected };
    }
    const file = path.join(episode, '.work/video-routing/state.json');
    const assetStateFile = path.join(episode, '.work/asset-state.json');
    const legacyAssetReqFile = path.join(episode, '.work/asset-requests', requestId + '.json');
    const hasTransactionalAsset = !fs.existsSync(file) && fs.existsSync(assetStateFile) &&
        Boolean(JSON.parse(fs.readFileSync(assetStateFile, 'utf8')).requests?.[requestId]);
    if (hasTransactionalAsset) {
        if (input.action === 'reconcile') {
            if (!input.evidence || input.spentUsd === undefined)
                throw new Error('video_reconciliation_requires_billing_evidence');
            return assetTransaction(episode, state => {
                const claim = state.requests[requestId];
                if (!claim)
                    throw new Error('video_reconciliation_requires_unknown_terminal_request');
                if (claim.phase === 'completed' && claim.settlementStatus === 'pending_input_reconciliation') {
                    claim.settledUsd = input.spentUsd;
                    claim.settlementStatus = 'reconciled';
                    claim.evidence = input.evidence;
                    claim.updatedAt = new Date().toISOString();
                    return { ...claim, status: 'completed' };
                }
                if (claim.phase === 'failed' && claim.settlementStatus === 'reconciliation_required') {
                    claim.settledUsd = input.spentUsd;
                    claim.settlementStatus = 'reconciled';
                    claim.evidence = input.evidence;
                    claim.updatedAt = new Date().toISOString();
                    if (state.targets[claim.targetKey] === requestId)
                        delete state.targets[claim.targetKey];
                    return { ...claim, status: 'failed' };
                }
                if (claim.phase === 'completed')
                    throw new Error('video_reconciliation_requires_unknown_terminal_request');
                if (['claimed', 'submitting', 'running', 'submission_unknown'].includes(claim.phase) && input.executorStopped !== true)
                    throw new Error('video_reconciliation_requires_executor_stopped: confirm the executing process has exited and the provider job is terminal');
                claim.phase = 'failed';
                claim.settledUsd = input.spentUsd;
                claim.settlementStatus = 'reconciled';
                claim.evidence = input.evidence;
                claim.updatedAt = new Date().toISOString();
                if (state.targets[claim.targetKey] === requestId)
                    delete state.targets[claim.targetKey];
                return { ...claim, status: 'failed' };
            });
        }
        const snap = JSON.parse(fs.readFileSync(assetStateFile, 'utf8')).requests[requestId];
        if (input.action === 'refresh') {
            if (snap.phase === 'failed')
                throw new Error('video_request_failed: nothing to recover; plan a new requestId');
            if (!snap.providerId)
                return { ...snap, status: snap.phase, recovery: 'No provider job ID is recorded. Reconcile with the provider before retrying.' };
            if (snap.phase === 'completed') {
                const okFile = fs.existsSync(snap.targetFile) && snap.outputSha256 && mediaHash(snap.targetFile) === snap.outputSha256;
                if (okFile) {
                    try {
                        await verifyAssetOutputFile(snap, snap.targetFile);
                        return { ...snap, status: 'completed' };
                    }
                    catch { /* Recover from providerId into staging file below. */ }
                }
            }
            checkVideoEnvironment(snap.tool);
            const observed = await pollAssetClaim(snap);
            if (observed.state === 'running')
                return { ...snap, status: 'running', providerStatus: 'running' };
            if (observed.state === 'failed') {
                const updated = assetTransaction(episode, state => {
                    const cur = state.requests[requestId];
                    if (!cur || cur.phase === 'completed' || cur.phase === 'failed')
                        return cur;
                    cur.phase = 'failed';
                    cur.evidence = observed.error;
                    if (cur.providerId && ['wan', 'kling'].includes(cur.engine))
                        cur.settlementStatus = 'reconciliation_required';
                    cur.updatedAt = new Date().toISOString();
                    if (state.targets[cur.targetKey] === requestId)
                        delete state.targets[cur.targetKey];
                    return cur;
                });
                return { ...(updated ?? snap), status: 'failed' };
            }
            const stagingFile = `${snap.targetFile}.${requestId}.staging.mp4`;
            try {
                const outputRes = await saveVendorOutput(observed, stagingFile, snap.providerId, f => verifyAssetOutputFile(snap, f));
                if (!outputRes.success)
                    return { ...snap, status: snap.phase, recovery: outputRes.error };
                const result = { content: [{ type: 'text', text: JSON.stringify({ ...outputRes, videoPath: snap.targetFile }) }] };
                const updated = publishStagedAsset(episode, requestId, stagingFile, snap.phase === 'completed' ? 'recover' : 'initial', observed.meta, result);
                return { ...updated, status: 'completed' };
            }
            finally {
                if (fs.existsSync(stagingFile))
                    fs.rmSync(stagingFile, { force: true });
            }
        }
        return { ...snap, status: snap.phase };
    }
    if (!fs.existsSync(file) && fs.existsSync(legacyAssetReqFile)) {
        const claim = JSON.parse(fs.readFileSync(legacyAssetReqFile, 'utf8'));
        if (input.action === 'reconcile') {
            if (!input.evidence || input.spentUsd === undefined)
                throw new Error('video_reconciliation_requires_billing_evidence');
            if (claim.phase === 'completed' && claim.settlementStatus === 'pending_input_reconciliation') {
                claim.settledUsd = input.spentUsd;
                claim.settlementStatus = 'reconciled';
                claim.evidence = input.evidence;
                claim.updatedAt = new Date().toISOString();
                atomicJson(legacyAssetReqFile, claim);
                return { ...claim, status: 'completed' };
            }
            if (claim.phase === 'completed')
                throw new Error('video_reconciliation_requires_unknown_terminal_request');
            if (['submitting', 'running'].includes(claim.phase) && input.executorStopped !== true)
                throw new Error('video_reconciliation_requires_executor_stopped: confirm the executing process has exited and the provider job is terminal');
            claim.phase = 'failed';
            claim.settledUsd = input.spentUsd;
            claim.evidence = input.evidence;
            claim.updatedAt = new Date().toISOString();
            atomicJson(legacyAssetReqFile, claim);
            return { ...claim, status: 'failed' };
        }
        return { ...claim, status: claim.phase };
    }
    const blocked = blockedPlanFile(episode, requestId);
    const unsubmitted = () => fs.existsSync(blocked) ? { requestId, status: 'blocked', ...JSON.parse(fs.readFileSync(blocked, 'utf8')) }
        : { requestId, status: 'not_started' };
    if (!fs.existsSync(file))
        return unsubmitted();
    if (input.action === 'reconcile') {
        // Same contract as image_status: the caller brings the provider's terminal status and the actual charge.
        if (!input.evidence || input.spentUsd === undefined)
            throw new Error('video_reconciliation_requires_billing_evidence');
        videoTransaction(episode, current => {
            const job = Object.hasOwn(current.jobs, requestId) ? current.jobs[requestId] : undefined;
            if (job && job.status === 'completed' && job.settlementStatus === 'pending_input_reconciliation') {
                // Accounting-only reconciliation settles unverified remote input video spend without changing delivery status.
                Object.assign(job, { settledUsd: input.spentUsd, settlementStatus: 'reconciled', evidence: input.evidence, updatedAt: new Date().toISOString() });
                return;
            }
            if (job && job.status === 'failed' && job.settlementStatus === 'reconciliation_required') {
                Object.assign(job, { settledUsd: input.spentUsd, settlementStatus: 'reconciled', evidence: input.evidence, updatedAt: new Date().toISOString() });
                return;
            }
            if (!job || job.status === 'completed')
                throw new Error('video_reconciliation_requires_unknown_terminal_request');
            if (['reserved', 'submitting', 'submitted'].includes(job.status) && input.executorStopped !== true)
                throw new Error('video_reconciliation_requires_executor_stopped: confirm the executing process has exited and the provider job is terminal');
            Object.assign(job, { status: 'failed', settledUsd: input.spentUsd, settlementStatus: 'reconciled', evidence: input.evidence, updatedAt: new Date().toISOString() });
        });
    }
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    const job = state.jobs?.[input.requestId];
    if (input.action === 'check_voice' || input.action === 'compare_dialogue') {
        if (job?.status !== 'completed')
            throw new Error('A completed take is required for local replay analysis.');
        const plan = JSON.parse(fs.readFileSync(path.join(episode, '.work/video-routing/plans', job.planId + '.json'), 'utf8'));
        const { id, ...body } = plan;
        if (id !== job.planId || hash(body) !== id || plan.episode !== episode || plan.requestId !== requestId)
            throw new Error('Invalid voice review plan');
        if (input.action === 'compare_dialogue') {
            if (input.transcript === undefined)
                throw new Error('Provide the observed transcript, including extra words.');
            const file = path.resolve(String(plan.args.outputPath), String(plan.args.filename));
            const mediaSha256 = mediaHash(file);
            if (input.mediaSha256 !== mediaSha256)
                throw new Error('Transcript must name the observed file SHA256.');
            const { plannedDialogue, compareTranscript } = load('../../skills/_shared/voice-transcript.js');
            let matchingCard;
            if (input.lineId && plan.args.model === 'minimax-h3' && plan.sceneRequest?.shots.length === 1 && !plan.sceneRequest.shots[0].dialogue) {
                const context = routingContext(episode, plan.shotId, plan.sceneNo, undefined, plan.part);
                if (context.revision === plan.contextRevision)
                    matchingCard = context.sceneMembers?.[0] ?? context.shot;
            }
            const turns = plannedDialogue(plan, matchingCard);
            const lines = turns.filter(l => (!input.shotId || l.shotId === input.shotId) && (!input.lineId || l.lineId === input.lineId));
            if (!lines.length || input.lineId && lines.length !== 1)
                throw new Error('Choose an unambiguous authored line or scene.');
            const expected = lines.map(l => l.text).join(' ');
            // A Flow take can have a local voice reference and no separate speech engine.
            const lang = plan.voiceContinuity?.speakers.find(s => s.speaker === lines[0].speaker)?.tts?.language;
            const comparison = compareTranscript(expected, input.transcript, String(lang ?? ''));
            const covered = lines.map(line => turns.indexOf(line));
            videoTransaction(episode, state => {
                const current = state.jobs[requestId];
                if (current?.planId !== plan.id || current.status !== 'completed' || mediaHash(file) !== mediaSha256)
                    throw new Error('scene_take_mismatch: the reviewed take changed.');
                const previous = (current.dialogueChecks ?? []).filter(check => check.mediaSha256 === mediaSha256 &&
                    !check.turns.every(turn => covered.includes(turn)));
                current.dialogueChecks = [...previous, { mediaSha256, turns: covered, insertions: comparison.insertions,
                        deletions: comparison.deletions, substitutions: comparison.substitutions }];
            });
            return { requestId, mediaSha256, expected, observed: input.transcript, lines: lines.map(l => ({ speaker: l.speaker, lineId: l.lineId })),
                ...comparison, review: 'not_reviewed' };
        }
        const voiceReferenceCheck = recordVoiceCheck(plan);
        refreshVideoReview(episode);
        return { requestId, voiceReferenceCheck };
    }
    if (input.action === 'refresh' && job) {
        if (job.status === 'failed')
            throw new Error('video_request_failed: nothing to recover; plan a new requestId');
        const seedance = job.tool.startsWith('seedance_');
        const omni = job.tool.startsWith('gemini_omni_');
        const muse = job.tool.startsWith('muse_');
        const wan = job.tool.startsWith('wan_');
        const kling = job.tool.startsWith('kling_');
        const falHosted = wan || kling;
        const lifecycleTool = lifecycleFor(job.tool);
        if (job.status === 'completed' && !seedance && !omni && !muse && !falHosted && !lifecycleTool && !['astra_genai_msr', 'astra_genai_reference', 'astra_genai_text2video', 'astra_genai_img2video', 'astra_genai_audio2video', 'astra_genai_scene'].includes(job.tool))
            return job;
        const hosted = HOSTED_VIDEO_ROUTES[job.tool];
        if (!hosted && !seedance && !lifecycleTool && !job.tool.startsWith('astra_genai_desktop_') && !['astra_genai_text2video', 'astra_genai_img2video', 'astra_genai_audio2video', 'astra_genai_msr', 'astra_genai_reference', 'astra_genai_scene'].includes(job.tool))
            throw new Error('video_refresh_unsupported: use provider-specific recovery');
        const plan = JSON.parse(fs.readFileSync(path.join(episode, '.work/video-routing/plans', job.planId + '.json'), 'utf8'));
        const { id, ...body } = plan;
        if (id !== job.planId || hash(body) !== id || plan.episode !== episode || plan.tool !== job.tool)
            throw new Error('Invalid recovery plan');
        const lifecycle = lifecycleOf(plan);
        if (lifecycle)
            return refreshLifecycle(lifecycle, plan, job);
        // A plan saved before its engine kept a delivery record has nothing to recover.
        if (lifecycleTool && job.status !== 'completed')
            return job;
        if (job.status === 'completed') {
            if (!seedance && !omni && !muse && !falHosted) {
                await checkCompletedMedia(plan, job.providerId);
                const check = recordVoiceCheck(plan);
                refreshVideoReview(episode);
                return { ...job, voiceReferenceCheck: check };
            }
            try {
                await checkCompletedMedia(plan, job.providerId);
                const voiceReferenceCheck = recordVoiceCheck(plan);
                refreshVideoReview(episode);
                return { ...job, voiceReferenceCheck };
            }
            catch {
                videoTransaction(episode, current => {
                    const item = current.jobs[requestId];
                    if (item.status === 'completed') {
                        item.status = 'submission_unknown';
                        item.evidence = 'Saved ' + (omni ? 'Gemini Omni' : muse ? 'Meta Muse' : wan ? 'HappyWan' : kling ? 'Kling' : 'Seedance') + ' video is missing or unreadable; recover using its provider ID';
                        delete item.finishedAt;
                    }
                });
                return videoStatus(input);
            }
        }
        checkVideoEnvironment(plan.tool);
        if (hosted || seedance) {
            if (!job.providerId)
                return { ...job, recovery: 'No provider job ID is recorded. Reconcile with the provider before retrying.' };
            const observed = seedance ? await pollSeedanceTask(job.providerId) : await hosted.poll(plan.args, job.providerId, { acceptedAt: job.acceptedAt, appId: job.appId });
            if (observed.state === 'running')
                return { ...job, providerStatus: 'running' };
            const target = resolveOutputFile(String(plan.args.outputPath), String(plan.args.filename), 'video');
            if (seedance) {
                const tokens = observed.state === 'failed' ? 0 : observed.meta?.completionTokens;
                if (typeof tokens === 'number' && Number.isFinite(tokens) && tokens >= 0 && plan.quote.tokenRate !== undefined) {
                    const settledUsd = tokens * plan.quote.tokenRate / 1e6;
                    videoTransaction(episode, current => {
                        const item = current.jobs[requestId];
                        if (item.status !== 'failed' && item.status !== 'completed')
                            Object.assign(item, { tokens, settledUsd });
                    });
                }
            }
            const verifier = seedance ? verifySeedanceVideo
                : omni ? verifyOmniVideo
                    : hosted?.verify ? (file) => hosted.verify(file, plan.args)
                        : undefined;
            const output = observed.state === 'done' ? await saveVendorOutput(observed, target, job.providerId, verifier) : null;
            if (output && !output.success)
                return { ...await videoStatus({ episode, requestId }), recovery: output.error };
            if (output?.success && muse && plan.musePrepared)
                output.meta = { ...output.meta, promptSha256: plan.musePrepared.promptSha256 };
            const durationError = output && await adaptiveSeedanceOutputError(plan);
            if (output && !durationError)
                recordVoiceCheck(plan);
            const isHostedEngine = ['muse', 'wan', 'kling'].includes(plan.selection.engine);
            let refreshComponents;
            let shouldRecordUsage = false;
            videoTransaction(episode, current => {
                const item = current.jobs[requestId];
                if (item.status === 'completed' || item.status === 'failed')
                    return;
                const now = new Date().toISOString();
                if (observed.state === 'failed' || durationError) {
                    Object.assign(item, {
                        updatedAt: now, finishedAt: now, status: 'failed',
                        evidence: observed.state === 'failed' ? observed.error : durationError,
                        ...(item.providerId && ['wan', 'kling'].includes(plan.selection.engine) ? { settlementStatus: 'reconciliation_required' } : {}),
                    });
                    return;
                }
                const rawToolResult = { content: [{ type: 'text', text: JSON.stringify(output) }] };
                const enriched = isHostedEngine
                    ? enrichHostedResult(plan, rawToolResult, target, item.providerId, item.acceptedAt)
                    : { result: rawToolResult, meta: (observed.meta ?? {}), draftReceipt: undefined };
                if (plan.selection.engine === 'gemini-omni' && typeof observed.meta?.usageUsd === 'number')
                    item.settledUsd = observed.meta.usageUsd;
                if (isHostedEngine)
                    settleHostedJob(item, plan.quote.components, plan.musePrepared?.billingInputs, enriched.meta, plan.tool);
                if (enriched.draftReceipt)
                    item.draftReceipt = enriched.draftReceipt;
                Object.assign(item, { updatedAt: now, finishedAt: now, status: 'completed', result: enriched.result });
                refreshComponents = item.billingComponents;
                shouldRecordUsage = isHostedEngine && !item.usageRecorded;
            });
            if (shouldRecordUsage) {
                const price = priceOf(plan.tool, plan.args);
                const ledgerKey = createHash('sha256').update(`${plan.requestId}:${job.providerId ?? 'completed'}`).digest('hex');
                const ledger = recordUsageIdempotent(String(plan.args.outputPath), {
                    ts: new Date().toISOString(), tool: plan.tool, ok: true, ms: 0, ...price,
                    ...(refreshComponents ? { components: refreshComponents } : {}),
                    ledgerKey, requestId: plan.requestId, ...(job.providerId ? { providerId: job.providerId } : {}),
                    note: 'Recovered via video_status refresh; authoritative state in .work/video-routing/state.json',
                    detail: { requestId: plan.requestId, planId: plan.id, reserveUsd: plan.quote.reserveUsd },
                });
                if (ledger.file) {
                    videoTransaction(episode, current => { if (current.jobs[requestId])
                        current.jobs[requestId].usageRecorded = true; });
                }
            }
            return videoStatus({ episode, requestId });
        }
        const receiptPath = path.join(String(plan.args.outputPath), String(plan.args.filename)) + '.astra-genai.json';
        let result;
        try {
            result = job.tool.startsWith('astra_genai_desktop_') ? await desktopVideoStatus(receiptPath, true) : await getGenaiVideoStatus({ receiptPath, download: true }, planOutputContract(plan), { target: path.join(String(plan.args.outputPath), String(plan.args.filename)), jobId: job.providerId });
        }
        catch (error) {
            // The gateway's own failed or cancelled status closes the request and frees its slot.
            if (!(error instanceof GenaiRequestError && error.terminal && error.httpStatus === 200))
                throw error;
            const { jobId } = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
            if (!jobId || job.providerId && jobId !== job.providerId)
                throw new Error('GenAI recovery job ID mismatch');
            videoTransaction(episode, current => {
                const item = current.jobs[requestId];
                if (item.status === 'completed' || item.status === 'failed')
                    return;
                const now = new Date().toISOString();
                Object.assign(item, { providerId: jobId, status: 'failed', evidence: error.message, updatedAt: now, finishedAt: now });
            });
            return videoStatus({ episode, requestId });
        }
        if (job.providerId && result.jobId !== job.providerId)
            throw new Error('GenAI recovery job ID mismatch');
        videoTransaction(episode, current => Object.assign(current.jobs[requestId], { providerId: result.jobId, providerStatus: result.status, observedAt: new Date().toISOString() }));
        if (result.downloaded) {
            recordVoiceCheck(plan);
            const response = { content: [{ type: 'text', text: JSON.stringify({ ...result, receiptPath }) }] };
            videoTransaction(episode, current => Object.assign(current.jobs[requestId], { status: 'completed', providerId: result.jobId, result: response, updatedAt: new Date().toISOString(), finishedAt: new Date().toISOString() }));
            return videoStatus({ episode, requestId: input.requestId });
        }
        return { ...job, providerStatus: result.status, recovery: 'Poll this same request with action:refresh; do not resubmit.' };
    }
    return job ? { ...job, recovery: job.status === 'completed' ? 'Reuse result; no new generation.' :
            job.status === 'failed' ? 'Closed as failed; its concurrency slot is free. Plan a new requestId to try again.' :
                'Inspect providerId at the selected provider. Keep the reservation until billing and terminal status are reconciled with action:reconcile. Do not change requestId or delete state to retry.' } :
        unsubmitted();
}
