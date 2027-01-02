import { joinReview, sceneTimingContext, type JoinContext } from './timing-check.js';
import {openaiFrameOptions} from './image-client.js';
import { actingSchema } from './speech-acting.js';
import { actionResidual, scriptedDraft, actionReceipts, verifyActionReceipts, actionDigest, actionSpecSchema, actionSlice, checkProjection, verifyActionBoard } from './action-spec.js';
import {saveIntents,requireDirection,missingDirections,intentMessage,directionRegressionWarnings} from './viewer-intent.js';
import { readMusicMetadata } from './music-media.js';
import { applyIntentSize } from './shot-size.js';
import { landingSchema, checkContinuousPrompt, bindShotDraft, boundaryBeforeSchema, checkSourceCoverage, sourceSpeechSchema, authoredSourceSpeechSchema, checkShotRun, shotComposition, compositionPreview, momentIdsSchema, momentsSchema, withMomentGuides } from './shot-composition.js';
import { backgroundAction } from './background-action.js';
import { explained } from './shot-readiness.js';
import { stagedPreview, stagedGuide, stagedPictureBasis, stagedPictureBasisWithoutLighting, stagedPictureKey, pictureSlots, matchesStagedPicture, pinnedPicture, stagedPictureGap, previewProxyDigests, requiresStagedPicture, guideImageBasis, bystandersOf, imageDirections, sceneImageDirection, sceneRuleWords, pictureOpening, openingImageStale, startImageBasis, imageFramingStatus } from './shot-image-basis.js';
import { canonicalPath, replaceBoardFile, withinDirectory } from './routing-files.js';
import { sceneText, actionGuidesSchema, openingPositionsSchema, sceneDefaultsSchema, sceneVideoDirectionSchema, shotCameraWorkInputSchema, shotCameraWorkSchema, shotLightingSchema, shotVideoDirectionSchema, shotTimelineSchema, transitionCueSchema, type SceneDefaults } from './msr-opening.js';
import { readShotVideoTiming, sceneDurationFindings, sceneVideoTiming } from './video-routing.js';
import { episodeHandoff, manageProject, requireReadyProject, projectMusic } from './project.js';
import { readImageMetadata, verifyImageFile } from './image-media.js';
import { checkImageResolution } from './flow-image.js';
import { IMAGE_TIERS } from './gemini-image.js';
import { imageComposition } from './image-composition.js';
import { assertCameraPrompt, requireSceneCameraReviews } from './scene-camera-review.js';
import { authoringGuard, episodePerformance, pacingReadSchema, readAuthoringStatus, rememberApprovedShots, requireCycleEditHandoff, requireCycleEditValidation, requirePromptHandoff, workflowEpisode } from './production-workflow.js';
import { assetCoverage, requireAssets } from './asset-coverage.js';
import { assetSearchStatus, checkSheetChanges, saveSearchDecision, checkedAssetResearch, researchDirection } from './asset-research.js';
import { readImageState } from './image-state.js';
import { assertShotOutputOrigin, imageCall, imageContext } from './image-routing.js';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
import { speakerBindingSchema } from './video-voice.js';
import {imageActing, imageMarkBasis, imageDirectionSchema, imageProjection, isOpening, openingMark, placementWords} from './shot-image-direction.js';
import { actingFindings, bearingWords, bindDraftCamera, microSetup, requireActingDirections, resolvedDirection, expressionWords, type ShotCameraSetup } from './video-prompt.js';
import { microCameraWording } from './scene-prompt-profile.js';
import { microGuide } from './camera-guide.js';
import { hookFactorsContract, hookFactorsSchema, openingWitnessSchema, placedJoinAudio, readOpeningReviewSummary, type HookPractice } from './opening-review.js';
import { refreshAuthoringReview } from './video-review.js';
import { characterPanels } from './video-image-inputs.js';
import { keepOthers, outfitCorrection, outfitDifferences, outfitPriority, outfitPurpose, outfitsForShot, staleOutfitMessage, type OutfitBoard } from './outfit-frames.js';
import {
  comparedOutfit,
  inferShotFramingAndViewpoint,
  inspectCharacterProportionBaseline,
  readProportionReview,
  selectProportionReference,
} from './character-proportion.js';
/**
 * Storyboard module — the sequence → scene → shot data behind four tools
 * (storyboard_read · storyboard_apply · storyboard_check · scenario_check).
 *
 * ## One module, two doors
 *
 * The LLM edits a board through MCP today; a web client will edit the same board through
 * an HTTP API later. Both go through this file — zod schemas for the three units, a patch
 * that upserts any mix of them in one call, the structural rules, and the file adapter —
 * so the API is a second handler over the same functions, not a second implementation.
 *
 * ## Storage stays `scenes.js`
 *
 * produce reads `window.SCENES` flat and by index (`images/scene-N.png`, `frame.html?i=n`),
 * so the file keeps that shape. The hierarchy lives beside it in `window.STRUCTURE` and the
 * per-shot labels (`scene`, `sceneSlug`, `sequence`) are derived from it on every write.
 * The file is evaluated in a VM sandbox the way check-scenes.js and cost-preview.js read it;
 * writing serialises every `window.*` global back as JSON, keeping the leading `//` header
 * lines except `// approved:` — an edited board is no longer the approved one.
 *
 * The rules themselves live in skills/storyboard/references/structure-contract.js, shared
 * with check-scenes.js (node) and the approval page (browser); this module loads that file
 * at runtime from the plugin tree, the same way the bundle finds the skills it ships with.
 */

import { isDeepStrictEqual } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { evaluateWindowScript } from './scenes-vm.js';
import { inputShape } from './tool-define.js';
import { boardSummary, fieldIssue, selectShots, SHEET_FIELDS } from './storyboard-summary.js';
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { checkRehearsalKinds, matchesRehearsalUnit, rehearse, rehearsalSchema } from './action-rehearsal.js';

// ── Plugin tree ─────────────────────────────────────────────────

/** dist/bundle.js and dist/storyboard.js sit at the same depth — two up is the plugin root. */
export const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const REFERENCES_DIR = join(PLUGIN_ROOT, 'skills', 'storyboard', 'references');
export const CONTRACT_FILE = join(REFERENCES_DIR, 'structure-contract.js');
export const CHECK_SCENES_FILE = join(REFERENCES_DIR, 'check-scenes.js');
export const CHECK_SCENARIO_FILE = join(REFERENCES_DIR, 'check-scenario.js');

// Capture once at module load: replacing files does not upgrade an existing MCP process.
const runtimeFile = fileURLToPath(import.meta.url);
const runtimeModuleSha256 = createHash('sha256').update(readFileSync(runtimeFile)).digest('hex');
const runtimeLoadedAt = new Date().toISOString();

type SceneTimings = ReturnType<typeof sceneVideoTiming>;

export interface Finding {
  level: 'bad' | 'warn' | 'later';
  code?: string;
  where: string;
  what: string;
  maxSeconds?: number | null;
  /** How long the shot runs, on a finding about its length. */
  seconds?: number;
  /** The moment of the shot it is about. */
  momentId?: string;
}

interface Contract {
  VERSION: string;
  episodeTitle(win: Board): string | undefined;
  COMPOSITION_SCHEMA: Record<string, unknown>;
  validateComposition(value: unknown): string[];
  validateRollDeg(value: unknown): string | null;
  framingText?(value: unknown, opts?: Record<string, unknown>): string;
  lightingText?(value: unknown, opts?: Record<string, unknown>): string;
  EYELINE_SCHEMA: Record<string, unknown>;
  validateEyeline(value: unknown): string[];
  DEPTH_SCHEMA: Record<string, unknown>;
  validateDepth(value: unknown): string[];
  depthTargetErrors(value: unknown): string[];
  shotDepthErrors(card: Shot): string[];
  VOCAB: {
    SCALES: string[]; SIZES: string[]; ANGLES: string[]; TYPES: string[]; BEATS: string[]; INFO_TYPES: string[];
    SHARE_TYPES: string[]; HOOK_TYPES: string[]; HOOK_FORMS: string[]; ARCS: string[];
    RENDER_MODES: string[]; PRODUCTION_MODES: string[]; CHARGES_OPEN: string[]; CHARGES_CLOSE: string[]; TRANSITION_RE: RegExp;
  };
  check(win: Board, opts?: { draft?: boolean }): Finding[];
  sequenceRanges(win: Board): {ranges:Array<{id:string; sceneNumbers:number[]}>; findings:Finding[]};
  sceneGeography(win: Board, no: number | undefined, proposed?: {id: string; location?: string}): {locationId?: string; findings: Finding[]};
  joinOwner(scene: Scene | undefined, previous: Shot | undefined, shot: Shot, board?: Board): 'editor' | 'model' | 'part' | 'scene' | 'card' | 'opening';
  modelJoin(shot: Shot): {transition: string; transitionCue?: string};
  sceneExitPlan(win: Board): {exits: Map<number, z.infer<typeof sceneExitSchema>>; incoming: Map<number, z.infer<typeof sceneExitSchema>>; sources:Map<number,string>};
  sceneEditReview(win:Board, plan?:ReturnType<Contract['sceneExitPlan']>, placedAudience?:ReturnType<typeof placedJoinAudio>): Array<Record<string,unknown>>;
  sceneEditFindings(review:Array<Record<string,unknown>>): Finding[];
  sceneBoundaries(win: Board, sceneTimings?: SceneTimings): Array<Record<string, unknown>>;
  sceneBoundaryFindings(win: Board, sceneTimings?: SceneTimings, joinContext?:JoinContext): Finding[];
  timeMoves(win: Board): Array<{ from: number; to: number; time: string; cue: string | null; transition: string }>;
  timeDigest(win: Board): string[];
  shotBoundaryFinding(win: Board, shot: Shot, index: number): Finding | undefined;
  shotSentenceFinding(win: Board, shot: Shot, index: number): Finding | undefined;
  shotSpeakerFinding(win: Board, shot: Shot, index: number): Finding | undefined;
  executionCheck(win: Board, draftingCamera?: boolean, timings?:SceneTimings, joinContext?:JoinContext): Finding[];
  guidedCheck(win: Board, opts?: { draft?: boolean; sceneTimings?: SceneTimings; joinContext?:JoinContext }): Finding[];
  castOf(shot: unknown): string[] | undefined;
  outlineGaps(win: Board): string[];
  castGaps(win: Board): string[];
  iconGaps(win: Board): string[];
  depthText(depth: unknown): string;
  shotImage(win: Board, shot: Shot): string | undefined;
  imageGaps(win: Board, sceneNo?: number, available?: (file: string) => boolean): string[];
  promptBasis(shot: unknown, isFocus: (id: string) => boolean): Record<string, unknown>;
  promptDrift(shot: unknown, isFocus: (id: string) => boolean): string[];
  sync(win: Board): number;
  outline(win: Board, level: string): Record<string, unknown>;
  slugOf(scene: { place?: string; time?: string }): string;
}

// Namespace import: the esbuild banner already declares a top-level `createRequire`, and a named
// import of the same identifier makes the bundle a SyntaxError.
const loadFromHere = nodeModule.createRequire(import.meta.url);
let contractCache: Contract | undefined;
export function contract(): Contract {
  if (!contractCache) contractCache = loadFromHere(CONTRACT_FILE) as Contract;
  return contractCache;
}

/** Camera discovery and input validation use the same contract as the planner. */
interface CameraContract {
  CAMERA_INPUT_SCHEMA: Record<string, unknown>;
  ALL_LOOKS: string[];
  cameraInputErrors(value: unknown): string[];
  cameraDirectionWarnings(scenes: unknown, owners?: unknown): string[];
}
export function cameraContract(): CameraContract {
  return loadFromHere(join(REFERENCES_DIR, 'production-mode.js')) as CameraContract;
}
interface TechniqueContract {
  VERSION: string;
  entries: Array<Record<string, unknown>>;
  VALUES: Record<string, Record<string, Record<string, unknown>>>;
  byId: Record<string, Record<string, unknown>>;
  guide(attribute: string, value: string): Record<string, unknown> | null;
  validate(value: unknown): string[];
  findings(scene: unknown): string[];
}
export function techniqueContract(): TechniqueContract {
  return loadFromHere(join(REFERENCES_DIR, 'film-techniques.js')) as TechniqueContract;
}
interface CopiedReason { field: string; text: string; shots: string[] }
/** The direction plan as counts and the sentences that repeat as a reason (shot-direction.js). */
function shotDirection(): { facts(board: unknown): Record<string, unknown>; cameraOf(card: Shot, lang: string): { key: string; raw: string }; digest(board: unknown): string[]; playbackEntries(scenes: unknown[]): Array<{ s: Shot; i:number; unscheduled?:boolean }>; copiedReasons(scenes: unknown, least?: number): CopiedReason[]; held(scenes: unknown): { sizes: Record<string, number>; wideWithoutReason: string[] } } {
  return loadFromHere(join(REFERENCES_DIR, 'shot-direction.js')) as ReturnType<typeof shotDirection>;
}
export const techniqueSelectionSchema = z.array(z.object({
  id: nonEmptyTechniqueId(),
  reason: z.string().trim().min(1).optional().describe('Why this technique serves this shot’s information or action; camera.static may go without one'),
  fromId: z.string().trim().min(1).optional(), toId: z.string().trim().min(1).optional(),
  from: z.string().trim().min(1).optional().describe('Rack focus: the subject sharp first, in English'),
  to: z.string().trim().min(1).optional().describe('Rack focus: the subject sharp last, in English'),
  on: z.string().trim().min(1).optional().describe('Action, line or sound that cues a focus change or beat accent, in English'),
}).strict()).superRefine((value, ctx) => {
  for (const message of techniqueContract().validate(value))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message });
});
function nonEmptyTechniqueId() { return z.string().trim().min(1).describe('Stable id from storyboard_read techniqueCatalog'); }

interface MotionThemeContract {
  THEMES: Record<string, unknown>;
  resolveTheme(plan: unknown): unknown;
  applyTheme(scene: Shot, boardTheme?: unknown): Shot;
}
export function motionThemeContract(): MotionThemeContract {
  return loadFromHere(join(REFERENCES_DIR, 'motion-graphics.js')) as MotionThemeContract;
}
export function motionGraphicTypes(): string[] {
  const registry = loadFromHere(join(REFERENCES_DIR, 'motion-graphics.js')) as { TYPES: Record<string, unknown> };
  return Object.keys(registry.TYPES);
}
export function renderPurposes(): string[] {
  const routing = loadFromHere(join(REFERENCES_DIR, 'render-routing.js')) as { PURPOSES: Record<string, string> };
  return Object.keys(routing.PURPOSES);
}
export function stillCameraEffectList(): string[] {
  const routing = loadFromHere(join(REFERENCES_DIR, 'render-routing.js')) as { STILL_CAMERA_EFFECTS: string[] };
  return routing.STILL_CAMERA_EFFECTS;
}

// ── Schemas ─────────────────────────────────────────────────────

const tuple = (list: string[]) => z.enum(list as [string, ...string[]]);
// The schemas are built at module load, so a missing contract file must not take the whole
// server down with it — the three storyboard tools fail at call time (contract() throws) while
// the other tools keep working. The placeholder vocabulary accepts nothing real.
const MISSING = ['__contract-missing__'];
function vocabAtLoad(): Contract['VOCAB'] {
  try { return contract().VOCAB; }
  catch {
    return { SCALES: MISSING, SIZES: MISSING, ANGLES: MISSING, BEATS: MISSING, TYPES: MISSING, INFO_TYPES: MISSING, SHARE_TYPES: MISSING,
      HOOK_TYPES: MISSING, HOOK_FORMS: MISSING, ARCS: MISSING, RENDER_MODES: MISSING, PRODUCTION_MODES: MISSING, CHARGES_OPEN: MISSING, CHARGES_CLOSE: MISSING,
      TRANSITION_RE: /^$/ } as Contract['VOCAB'];
  }
}
interface HookChange {
  requested?: string;
  hookFactors?: string[];
  defaultFactors?: string[];
  previous?: string | null;
  expectedSha256?: string;
}
interface OpeningHookContract {
  catalog: Array<{ id: string; en: string; ko: string }>;
  ids: string[];
  resolveBoardHook(before: Board, after: Board, patch: StoryboardApplyArgs, options: HookChange & { directory: string; outline?: boolean }):
    { selectedHash?: string | null; story?: Record<string, unknown>; issue?: Finding };
  checkBoardHook(board: Board, directory: string): Finding[];
  checkSynopses(options: unknown, format?: string): ScenarioCheckResult;
}
function hookContract(): OpeningHookContract {
  return loadFromHere(join(REFERENCES_DIR, 'opening-hook.js')) as OpeningHookContract;
}
export const primaryHookTypeIds: string[] = (() => { try { return hookContract().ids; } catch { return MISSING; } })();
const primaryHookTypeSchema = tuple(primaryHookTypeIds);
const V = vocabAtLoad();
const shotFraming = () => loadFromHere(join(REFERENCES_DIR, 'scene-direction.js')) as { framing(card: unknown): { viewpoint: string; arrangement: string; cutRole: string } };
const nonEmpty = z.string().trim().min(1);
const arrangementSchema = z.enum(['single','two','three','group']);
const cutRoleSchema = z.enum(['insert','reaction','cutaway']);
const perspectiveSchema = z.enum(['near','full']);

export const STRUCTURE_VERSION = (() => { try { return contract().VERSION; } catch { return 'structure-v1'; } })();

export const audienceDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('undecided') }).strict(),
  z.object({
    decision: z.literal('use'),
    reason: nonEmpty,
    perspective: nonEmpty.optional().describe('Whose experience guides what the audience hears'),
    shift: nonEmpty.optional().describe("Which line or action reveals a change in the character's feeling or expectation, and how the cue follows it"),
    exit: nonEmpty.optional().describe('The line, action or cut where the sound ends or ordinary listening returns'),
  }).strict(),
  z.object({ decision: z.literal('none'), reason: nonEmpty }).strict(),
]).describe('Whether the scene uses an audience-only sound: use or none with the dramatic reason, or undecided.');

export const sceneFramesSchema = z.object({start:nonEmpty.optional(), end:nonEmpty.optional()}).strict()
  .describe('Temporal anchors for the complete scene, relative to the storyboard. An empty object selects no anchors.');
export const sceneSpeakerReferencesSchema = z.array(z.object({character:nonEmpty, path:nonEmpty}).strict())
  .describe('Optional scene-wide face images. Identify the registered cast member who owns each image. A GenAI scene sends faces only for its speakers and names any other as omitted; other engines also use the face of a silent character.');
export const sceneSpeakersSchema = z.array(nonEmpty).refine(ids => new Set(ids).size === ids.length, 'List each scene speaker once')
  .describe('Ordered episode cast IDs of everyone who speaks in this scene, including off-screen dialogue and voiceover. Use [] for a silent scene.');

const shotTransition = z.enum(['cut', 'dip', 'dip:white', 'jcut', 'dissolve', 'iris', 'blur', 'zoom',
    'push:l2r', 'push:r2l', 'push:u2d', 'push:d2u', 'whip:l2r', 'whip:r2l', 'whip:u2d', 'whip:d2u']);
const transitionFields = {
  transition: shotTransition,
  transitionSeconds: z.number().finite().min(.08).max(.8).optional(),
  reason: nonEmpty.optional().describe('Required for a chosen effect other than cut or end. Name what the viewer learns at this boundary.'),
  continuity: nonEmpty.optional().describe('What the outgoing picture or sound carries into the next opening. A dip uses paired fades (default up to 0.30s each) and inserts no black or white hold.'),
};
type TransitionChange = { transition: string; transitionSeconds?: number; reason?: string; continuity?: string };
// A reason belongs to a choice: a plain cut is the default join, any other join says why it is there.
const reasonOnChosenJoins = [(v: TransitionChange) => v.transition === 'cut' || !!v.reason, 'a join other than a plain cut carries its reason'] as const;
const STILL_JOINS = ['cut', 'dip', 'dip:white'];
const secondsOnMovingJoins = [(v: TransitionChange) => !STILL_JOINS.includes(v.transition) || v.transitionSeconds === undefined,
  'cut and dip do not accept transitionSeconds; dip fades each side for up to 0.30 seconds'] as const;
export const sceneExitSchema = z.object({
  ...transitionFields, transition: z.enum([...shotTransition.options, 'end']),
}).strict().refine(v => v.transition === 'end' || v.transition === 'cut' || !!v.reason,
  'Give the story reason for this scene exit').refine(v =>
  ![...STILL_JOINS, 'end'].includes(v.transition) || v.transitionSeconds === undefined,
  'Only moving scene exits take transitionSeconds').describe('Edit after the last shot of this scene. Choose the exit from the outgoing action and the next opening. For the final scene choose end, cut, dip or dip:white.');

export const partEntrySchema = z.object(transitionFields).strict()
  .refine(...reasonOnChosenJoins).refine(...secondsOnMovingJoins)
  .describe('Edit from the preceding generated part. Omit for a straight cut.');

// shotIdSchema is declared below; a part's first shot uses the same pattern.
export const scenePartsSchema = z.array(z.object({
  from: z.string().regex(/^s\d{4,}$/).describe("First shot of this part: one of the scene's shots after its first, later than the previous part's"),
  entryTransition: partEntrySchema.optional(),
  videoDirection: sceneVideoDirectionSchema.partial().optional().describe("This part's own model-call fields (prompt, audio, referenceContinuity, h3Pacing, motionReferencePaths) and any direction that differs from the scene's"),
  frames: sceneFramesSchema.optional().describe("This part's opening and closing pictures; the opening defaults to its first shot's start image"),
}).strict()).min(1).describe("Parts B, C… of a scene longer than one model call can take (scene-parts.js). The scene's own fields direct part A. Part boundaries never change the scene's number, place, time or event.");

// The scene names the visible moments first, before a provider or a shot count is chosen.
const pictureBeatRow = z.object({
  key: nonEmpty.describe('Stable key inside this scene'),
  summary: nonEmpty.describe('What the viewer sees here, in the story language'),
  opening: nonEmpty.refine(value => !nonEnglishOutsideQuotes(value), 'Write the visible opening in English')
    .describe('One visible instant in English. Include the evidence carried from the previous picture and keep any later reveal out.'),
  setupId: nonEmpty.optional().describe('Camera setup for this opening. A cut to a different setup begins a new picture beat.'),
  action: z.object({
    exchange: nonEmpty.describe('Stable key of one cause and effect in this scene: a strike, a throw, a shot at goal'),
    phase: z.enum(['start','change','reaction']).describe('Start with the cue, show the decisive change and its visible reaction. For a collision the change is contact. For noncontact it is closest approach.'),
  }).strict().optional().describe('On a staged action scene, the phase of an exchange this picture shows. Every exchange has one start, one change and at least one reaction, in that order, each on its own beat.'),
  boundaryReasons: z.array(z.enum(['speaker','sentence','setup','visual'])).nonempty().optional(),
  sourceSpeech: sourceSpeechSchema.optional(),
  scenarioEvidence: z.record(nonEmpty,nonEmpty).optional().describe('For a translated or adapted action, map its scenario event key to the exact visible action phrase on its owning shot.'),
  scenarioEvents: z.array(nonEmpty).optional().describe('Keys of actions or lines from the selected scenario first delivered in this shot, in performance order. Several events can share one shot.'),
}).strict();
const beatKeysOnce = (beats: {key:string}[]) => new Set(beats.map(beat => beat.key)).size === beats.length;
export const pictureBeatsSchema = z.array(pictureBeatRow).refine(beatKeysOnce, 'Use each picture beat key once').superRefine(checkSourceCoverage);
/** The same rows as an author sends them. */
export const authoredPictureBeatsSchema = z.array(pictureBeatRow.extend({sourceSpeech: authoredSourceSpeechSchema.optional()}))
  .refine(beatKeysOnce, 'Use each picture beat key once').superRefine(checkSourceCoverage);

const renderPurposeIds = (() => { try { return renderPurposes(); } catch { return MISSING; } })();
const sceneRenderSchema = z.object({
  mode: tuple(V.RENDER_MODES).describe('Required for production handoff. Every authored shot and part inherits this medium.'),
  purpose: tuple(renderPurposeIds).optional().describe('Viewer purpose. Use live_action for a performance or motion_explanation for an abstract diagram.'),
  reason: nonEmpty.optional().describe('Director’s explanation of what the chosen medium shows the viewer.'),
}).strict().describe('Choose the scene medium. Include the viewer purpose and a visible reason when explaining the choice. Content-only outlines may defer it.');

const renderRouting = () => loadFromHere(join(REFERENCES_DIR, 'render-routing.js'));
function sceneRenderShots(win: Board, forStorage = false): Shot[] {
  return renderRouting().sceneRenderShots(win, forStorage) ?? [];
}

export const sceneSchema = z
  .object({
    no: z.number().int().positive().describe('Scene number — the value shots point at with `scene`'),
    render: sceneRenderSchema.optional(),
    exitTransition: sceneExitSchema.optional(),
    referenceSplitFrom: z.number().int().positive().optional().describe('Original scene number of a GenAI character-reference split'),
    locationId: nonEmpty.optional(),
    place: z.string().optional().describe('One place — the slugline location'),
    time: z.string().optional().describe('One continuous stretch of time — day · night · dawn · 10 years later'),
    timeCue: nonEmpty.optional().describe('What the viewer sees or hears that tells them the time moved since the scene before'),
    event: z.string().optional().describe('The one thing that happens in this scene'),
    charge: z.record(z.unknown()).optional(),
    turn: z.string().optional().describe('What flipped between the open and the close'),
    summary: z.string().optional().describe("The scene's story in one sentence; the storyboard scene header shows it"),
    out: nonEmpty.optional().describe('The sentence the scene goes out on — the one that forces a "but" or "therefore" into the next scene'),
    music: z.object({ decision: z.enum(['score', 'native', 'none']), reason: nonEmpty, span: nonEmpty.optional(), spans: z.array(nonEmpty).optional() }).strict().optional()
      .describe('The music decision story_music records: score (with its $timeline span id), native H3 music or none, and why'),
    speakers: sceneSpeakersSchema.optional(),
    speakerReferences: sceneSpeakerReferencesSchema.optional(),
    frames: sceneFramesSchema.optional(),
    actionSpec:actionSpecSchema.optional(),
    pictureBeats: pictureBeatsSchema.optional(),
    emotionalGoal: z.object({
      archetype: z.enum(['accumulation', 'restrained_grief', 'void_isolation', 'suspense_pressure', 'catharsis_reversal', 'quiet_afterglow']).optional(),
      openingDistance: z.enum(['els', 'ws', 'fs', 'ms', 'mcu']).optional(),
      peakDistance: z.enum(['ms', 'mcu', 'cu', 'choker', 'ecu']).optional(),
      peakBeatKey: nonEmpty.optional(),
      restraintNote: nonEmpty.optional(),
    }).strict().optional().describe('Optional scene-level emotional distance arc and ECU restraint plan.'),
    directionDefaults: sceneDefaultsSchema.optional(),
    videoDirection: sceneVideoDirectionSchema.optional(),
    parts: scenePartsSchema.optional(),
    videoOpeningSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    audienceSound: audienceDecisionSchema.optional(),
  })
  .strict();
export type Scene = z.infer<typeof sceneSchema>;

const eventRefs = z.array(nonEmpty).min(1);
const noteSchema = z.object({origin:nonEmpty,text:nonEmpty,shots:eventRefs,events:eventRefs.optional()}).strict();
const stepSchema = z.union([eventRefs,z.object({
  text:nonEmpty.optional(), shots:eventRefs.optional(), events:eventRefs.optional(),
}).strict(),z.object({notes:z.array(noteSchema).min(1)}).strict()]);
const sequenceSteps = z.object({
  goal:stepSchema, attempt:stepSchema, discovery:stepSchema, judgment:stepSchema,
  choice:stepSchema, consequence:stepSchema,
}).partial().strict();

export const sequenceSchema = z
  .object({
    id: nonEmpty.describe('Stable id, e.g. "q1"'),
    title: z.string().optional().describe('The heading the approval page draws'),
    legacySources:z.array(z.object({id:nonEmpty,title:nonEmpty,actor:nonEmpty,phase:z.enum(['plan','edit']).optional(),
      first:nonEmpty,last:nonEmpty}).strict()).optional().describe('Read-only provenance of the archived originals.'),
    actor:nonEmpty.optional(),
    phase:z.enum(['plan','edit']).optional(),
    stakes:nonEmpty.optional(),
    answerEvent:nonEmpty.optional().describe('Key of the first performed answer. Keep the reaction that follows.'),
    steps:sequenceSteps.optional().describe('Cite performance keys for six functions. Several functions may share the same event.'),
    mustUnderstand:z.array(z.object({before:nonEmpty,fact:nonEmpty,evidence:eventRefs}).strict()).optional(),
    withholdUntil:z.array(z.object({event:nonEmpty,fact:nonEmpty}).strict()).optional(),
    payoffLinks:z.array(z.object({from:nonEmpty,to:nonEmpty}).strict()).optional(),
    fromShot: nonEmpty.nullable().optional().describe('First story shot of the editorial sequence. Omit or clear to use its first shooting scene.'),
    purpose: z.string().optional().describe('The one purpose that binds these scenes — two purposes are two sequences'),
    question: nonEmpty.optional().describe('The question this stretch opens: a dramatic one, or on a claim-led episode whether the promised result is real'),
    payoff: z.number().int().positive().optional().describe('The scene number that answers the question or shows the proof'),
    scenes: z.array(z.number().int().positive()).describe('Scene numbers in playback order'),
  })
  .strict();
export type Sequence = z.infer<typeof sequenceSchema>;
const clearStep=stepSchema.nullish();
export const sequencePatch = sequenceSchema.omit({legacySources:true}).partial({scenes:true}).extend({
  title:nonEmpty.optional(), purpose:nonEmpty.nullish(),question:nonEmpty.nullish(),
  actor:nonEmpty.nullish(),phase:sequenceSchema.shape.phase.nullable(),stakes:nonEmpty.nullish(),
  answerEvent:nonEmpty.nullish(),payoff:sequenceSchema.shape.payoff.nullable(),
  mustUnderstand:sequenceSchema.shape.mustUnderstand.nullable(),
  withholdUntil:sequenceSchema.shape.withholdUntil.nullable(),
  payoffLinks:sequenceSchema.shape.payoffLinks.nullable(),
  steps:z.object({goal:clearStep,attempt:clearStep,discovery:clearStep,judgment:clearStep,
    choice:clearStep,consequence:clearStep}).strict().nullish(),
});

function mergeSequences(saved:Sequence[], changes:z.infer<typeof sequencePatch>[]) {
  if (new Set(changes.map(q=>q.id)).size!==changes.length) throw Error('sequence_duplicate: use one patch per ID');
  function patchFields(base:object, patch:object) {
    const result:Record<string,unknown>={...base};
    for (const [key,value] of Object.entries(patch)) {
      if (value===null) delete result[key];
      else if (value!==undefined) result[key]=value;
    }
    return result;
  }
  return upsertBy(saved,changes.map(q=>{
    const old = saved.find(row=>row.id===q.id);
    const merged=patchFields(old ?? {},q);
    if (q.steps) merged.steps=patchFields(old?.steps ?? {},q.steps);
    // fromShot:null is a persisted instruction to resume production scene ownership.
    if (q.fromShot===null) merged.fromShot=null;
    return {...merged,id:q.id,scenes:q.scenes ?? old?.scenes ?? []} as Sequence;
  }),'id');
}
function hasSequencePlan(q:Sequence) {
  return !!(q.actor || q.phase || q.steps || q.stakes || q.answerEvent || q.mustUnderstand || q.withholdUntil || q.payoffLinks);
}

export const structureSchema = z
  .object({
    version: z.union([z.literal(STRUCTURE_VERSION),z.literal('structure-v2')]),
    nextShotId: z.number().int().positive().optional(),
    sequences: z.array(sequenceSchema),
    scenes: z.array(sceneSchema),
  })
  .strict();
export type Structure = z.infer<typeof structureSchema>;

export const coverageSchema = z.object({
  viewDescription: nonEmpty.optional().describe('English camera placement, foreground and readable faces for the intended viewer response'),
  angleReason: nonEmpty.optional().describe('Why this viewpoint serves shot.feel and reveals shot.info'),
  referenceUse: z.enum(['composition','continuity']).optional().describe('Use continuity for wardrobe and setting when the reference comes from a different setup'),
  referenceAzimuth: z.number().min(0).max(180).optional(),
  azimuth: z.number().min(0).max(180).optional().describe('Horizontal camera bearing, 0–180° inside the selected side of the axis'),
  action: z.string().trim().min(1).optional().describe('Visible action that carries this cut when no 30° or two-step change is used'),
}).passthrough();

export const lineCrossingSchema = z.object({
  method: z.enum(['camera_move', 'subject_move', 'neutral', 'intentional']),
  from: nonEmpty.describe('The previous space.line value'),
  to: nonEmpty.describe('The new space.line value'),
  reason: nonEmpty.describe('What the viewer sees that makes the new side legible'),
  bridgeShot: z.union([nonEmpty,z.number().int().positive()]).optional().describe('Stable neutral shot ID or its one-based board number, only for a neutral crossing'),
}).strict().refine(c=>c.from!==c.to && (c.method==='neutral')===(c.bridgeShot!==undefined),
  'Name different sides and supply a bridge only for a neutral crossing.');

/** The grammar half of a shot is exact; the visual plan and the machine layer pass through (scenes-schema.md owns them). */
export const compositionSchema = z.record(z.unknown());
export const eyelineSchema = z.object({ matchShot: z.number().int().positive().optional() }).passthrough();
export const depthSchema = z.record(z.unknown());

export const shotFramingSchema = z.object({
  balance: z.enum(['centered_formal', 'rule_of_thirds', 'short_sided', 'edge_isolated', 'prop_counterweight', 'filled_eliminate']).optional(),
  subjectPlacement: z.object({
    subjectId: nonEmpty.optional(),
    horizontal: z.enum(['far-left', 'left-third', 'center', 'right-third', 'far-right']),
    vertical: z.enum(['upper', 'mid', 'lower']).optional(),
    anchorX: z.number().min(0.05).max(0.95).optional(),
    anchorY: z.number().min(0.05).max(0.95).optional(),
  }).strict().optional(),
  leadRoom: z.object({
    state: z.enum(['open', 'balanced', 'short-sided', 'choked', 'na']),
    frontSpacePct: z.number().min(0).max(95).optional(),
    backSpacePct: z.number().min(0).max(95).optional(),
  }).strict().optional(),
  headroom: z.enum(['vast', 'generous', 'natural', 'tight', 'oppressive', 'cropped', 'na']).optional(),
  negativeSpace: z.object({
    side: z.enum(['left', 'right', 'top', 'bottom', 'surround', 'none']),
    weight: z.enum(['none', 'minimal', 'moderate', 'dominant']),
    filledWith: sceneText.optional(),
    role: z.enum(['loneliness', 'overwhelm', 'trapped_void', 'prop_clue', 'threat_watch', 'breathing', 'none']),
  }).strict().optional(),
  foreground: z.object({
    kind: z.enum(['none', 'frame-in-frame', 'partial-edge', 'prop-foreground', 'ots-shoulder']),
    element: sceneText.optional(),
    edges: z.array(z.enum(['left', 'right', 'top', 'bottom'])).optional(),
    blur: z.enum(['soft', 'sharp']).optional(),
    transparent: z.boolean().optional(),
    gazeProp: sceneText.optional(),
  }).strict().optional(),
  backgroundSeparation: z.object({
    treatment: z.enum(['deep-context', 'natural', 'soft-recede', 'dark-kill', 'eliminated']),
    note: sceneText.optional(),
  }).strict().optional(),
  reason: nonEmpty.optional(),
}).strict();

export { shotLightingSchema };

export const cameraSchema = z.record(z.unknown()).superRefine((value, ctx) => {
  if (typeof value.path === 'string' && nonEnglishOutsideQuotes(value.path))
    ctx.addIssue({code:z.ZodIssueCode.custom, message:'video_prompt_language: write visual.camera.path in English'});
  for (const message of cameraContract().cameraInputErrors(value))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message });
});
const imagePromptRole = z.enum(['start','end','shot_reference','scene_start','scene_end']);
/** 0 on a board whose shots own their camera, 1 once scenes own it, 2 once scenes can also hold for a reason, move by a micro amplitude or leave a beat unset. */
export const sceneCameraVersion = (board: object | undefined) => ((board as {STORY?: {sceneCameraVersion?:number}} | undefined)?.STORY)?.sceneCameraVersion ?? 0;
/** A shot-video board (STORY.shotVideoVersion 1 or 2): each shot is one camera run and one model call. */
const shotVideo = () => loadFromHere(join(REFERENCES_DIR, 'shot-video.js')) as {
  isShotVideo(board: unknown): boolean; isGeneratedShot(scene: unknown, card: unknown): boolean;
  isUnownedPicture(scene: unknown, card: unknown, name: string | undefined): boolean;
  sceneCallFields(scene: unknown): string[]; missingCameraWork(board: unknown, sceneNo?: number): string[];
  statedStates(card: unknown): { before?: string; action?: string; after?: string };
};
const usesCameraStates = (scene?: {directionDefaults?: SceneDefaults}) => {
  const defaults = scene?.directionDefaults;
  return !!defaults && (defaults.cameraHolds !== undefined || defaults.cameraRest !== undefined ||
    !!defaults.cameraMoves?.some(move => move.amplitude !== undefined || move.scale !== undefined));
};
const gripView = {
  form:z.enum(['flat','solid']).optional().describe('For a held object, distinguish a sheet with two faces from a solid object such as a tool.'),
  forearmFrom:z.enum(['left','lower_left','below','lower_right','right','upper_right','above','upper_left']).optional()
    .describe('Direction from the grip back toward the elbow in this picture. Omit if the wrist and sleeve are hidden.'),
  thumb:z.enum(['near','far','edge']).optional().describe('Where the thumb contacts a flat prop relative to the lens.'),
  face:z.enum(['front','back','edge']).optional().describe('Which physical face of a flat prop the camera sees. Keep front tied to the same identifying detail across reverses.'),
  height:z.enum(['below_waist','waist','chest','face','above_head']).optional().describe('Height relative to the holder. Omit if the crop hides the reference.'),
};
export const guideFramesSchema = z.array(z.object({
  imageDirection: imageDirectionSchema.optional(),
  id: nonEmpty.optional(), momentIds: momentIdsSchema.optional(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(), basis: nonEmpty.optional(),
  triggers: z.array(z.enum(['opening','speaker','angle','action_start','reaction','result','continuity'])).nonempty(),
  picture: nonEmpty.describe('Visible subject and framing at the shot opening or a marked camera waypoint or landing'),
  prompt: nonEmpty.optional().describe('Saved image prompt for this guide, authored through prompt_write'),
  cameraAnchor: z.enum(['start','via','end']).optional().describe('A composition along the scene move on this pictureBeat. Add a via only when the route needs it. These pictures stay in a single shot.'),
  visibleSubjects: z.array(nonEmpty).optional().describe('IDs of actors, props or set objects that must be visible at this camera mark. Use an empty list for a deliberately empty view.'),
  visibleHands: z.array(z.object({actor:nonEmpty,side:z.enum(['left','right','either']),holding:nonEmpty.optional(),state:nonEmpty.optional(),...gripView}).strict()).nonempty().optional().describe('The staged wrists that the camera must show for an acting cue or handover.'),
  visibleRegions: z.array(z.object({actor:nonEmpty,part:z.enum(['head','face','eyes','mouth','chest','feet']),center:z.boolean().optional()}).strict()).nonempty().optional().describe('An actor and body region required in the picture. Set center when the feature is framed in the middle.'),
  framing: z.object({
    subjectId:nonEmpty,
    size:z.enum(['els','ls','ws','fs','mfs','ms','mcu','cu','choker','ecu']),
    position:z.enum(['left','center','right']).optional(),
  }).strict().optional().describe('The subject, shot size and optional position required at this camera mark.'),
  lightingPhase: z.enum(['start', 'before', 'after']).optional().describe('Lighting phase when the shot defines lighting.inShotChange: before or after the shift.'),
  required: z.boolean().optional().describe('Require this composition in the video request, including a camera waypoint or landing'),
  path: nonEmpty.optional().describe('Inspected local composition image relative to the storyboard'),
}).strict());
const visualSchema = z.object({
  worn:z.record(nonEmpty).optional(),
  assetReview:z.object({basis:nonEmpty,excluded:z.record(nonEmpty).optional()}).strict().optional(),
  guideFrames: guideFramesSchema.optional(),
  imagePromptDrafts: z.record(imagePromptRole, nonEmpty).optional(),
  camera: cameraSchema.optional(),
  characterInputs: z.array(z.object({
    character: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    bodyView: z.enum(['front', 'back']).optional().describe('Body panel for this actor when the camera view is ambiguous'),
    visibility: z.enum(['face_visible', 'body_only', 'hands_only']).optional().describe('Seedance appearance for this character in this shot'),
    faceReviewPath: nonEmpty.optional().describe('Storyboard-relative cast continuity review of the selected original'),
    faceTaskId: z.string().regex(/^cgt-[A-Za-z0-9_-]{1,120}$/).optional().describe('Eligible same-account Seedance original selected for this actor’s face'),
  }).strict()).nonempty().optional(),
}).passthrough();

/** The stable shot id storyboard_apply assigns (R6): `s` + four or more digits. */
export const shotIdSchema = z.string().regex(/^s\d{4,}$/);

export const openingSoundSchema = z.object({
  description: nonEmpty.refine(value => !nonEnglishOutsideQuotes(value), 'Describe the audible cue in English for the video model'),
  atSeconds: z.number().finite().nonnegative().describe('Seconds from this shot opening to the first audible cue'),
}).strict().nullable().describe('Native opening sound for a J-cut, such as a bicycle bell at 0.08 seconds. Null clears the cue.');

const visibleTextSchema = z.array(z.string().trim().min(1).max(120)).min(1).max(20)
  .describe('Words the viewer reads on objects in this shot, exactly as its action or moments quote them. Never a line someone says.');
export const shotSchema = z
  .object({
    id: shotIdSchema.optional(),
    openingSound: openingSoundSchema.optional(),
    pictureBeat: nonEmpty.optional(),
    moments: momentsSchema.optional(), boundaryBefore: boundaryBeforeSchema.optional(),
    pictureSources: z.record(z.object({image:nonEmpty, opening:z.string(), basis:nonEmpty.optional()}).strict()).optional(),
    place: nonEmpty.optional(), locationId: nonEmpty.optional(),
    referenceImage: nonEmpty.optional().describe("Shot composition image for a scene-owned video. The first card may use the scene opening."),
    transitionCue: transitionCueSchema.optional(),
    timeline: shotTimelineSchema.optional(),
    type: tuple(V.TYPES),
    title: z.string().optional(),
    narration: z.array(z.object({ id: z.string().trim().min(1).optional(), delivery: z.enum(['voiceover', 'on_screen', 'off_screen']).optional(), voiceoverKind: z.literal('inner_thought').optional(), tts: z.string(), sub: z.string().optional(), speaker: z.string().trim().min(1).optional() }).passthrough().refine(line => !line.voiceoverKind || line.delivery === 'voiceover', 'An inner thought requires voiceover delivery')).optional(),
    visual: visualSchema.optional(),
    duration: z.number().positive().optional(),
    videoPromptBasis: z.string().regex(/^[a-f0-9]{64}$/).optional().describe('Managed signature of the direction behind the saved shot prompt.'),
    videoDirection: shotVideoDirectionSchema.optional().describe("On a shot-video board, what this shot states for its own call beside its card."),
    scene: z.number().int().positive().optional(),
    sceneSlug: z.string().optional(),
    sequence: z.string().optional(),
    transition: z.string().regex(V.TRANSITION_RE, 'not a join from scenes-schema §scene transition').optional(),
    beat: z.string().optional(),
    arc: z.string().optional(),
    hookType: z.string().optional(),
    hookForm: z.string().optional(),
    chapter: z.string().optional(),
    after: z.number().int().nonnegative().optional(),
    shot: z
      .object({
        techniques: techniqueSelectionSchema.optional(),
        backgroundAction: backgroundAction.optional(),
        visibleText: visibleTextSchema.optional(),
        cameraWork: shotCameraWorkSchema.optional().describe('On a shot-video board, the camera work of this one camera run, written with shot_icons move.'),
        intentKey:z.string().optional(),directedFor:z.string().optional(),
        feel: z.string().optional(),
        landing: landingSchema.optional(),
        size: z.string().optional(),
        autoSize: z.literal(true).optional(),
        angle: z.string().optional(), light: sceneText.optional(),
        framing: shotFramingSchema.optional(),
        lighting: shotLightingSchema.optional(),
        arrangement: arrangementSchema.optional(), cutRole: cutRoleSchema.optional(),
        why: z.string().optional(),
        info: z.string().optional(),
        infoType: z.string().optional(),
        share: z.string().optional(),
        shareType: z.string().optional(),
        space: z.record(z.unknown()).optional(),
        eyeline: eyelineSchema.optional(),
        composition: compositionSchema.optional(),
        depth: depthSchema.optional(),
        coverage: coverageSchema.optional(),
        lineNeutral: z.literal(true).optional(),
        lineCrossing: lineCrossingSchema.optional(),
        motionGraphic: z.object({
          version: z.literal(1),
          type: z.string().refine(value => motionGraphicTypes().includes(value), 'unknown motion graphic type'),
          intent: z.string().optional(), reason: z.string().optional(),
          evidence: z.enum(['data', 'recording', 'reenactment', 'metaphor']),
          style: z.object({ palette: z.string().optional(), reason: z.string().optional(),
            theme: z.object({
              id: z.string().refine(value => value === 'auto' || Object.hasOwn(motionThemeContract().THEMES, value), 'unknown motion theme'),
              context: z.enum(['research','software','education','campaign','storytelling','friendly']).optional(),
              reason: z.string().optional(),
            }).passthrough().optional(),
          }).passthrough(),
          beats: z.array(z.object({ at: z.number().min(0).max(1), action: z.string() }).passthrough()).optional(),
          content: z.record(z.unknown()).optional(),
        }).passthrough().optional(),
        render: z.object({ mode: tuple(V.RENDER_MODES).optional(), purpose: z.string().optional(), reason: z.string().optional() }).passthrough().optional(),
      })
      .passthrough()
      .optional(),
    sound: z.record(z.unknown()).transform((sound, ctx) => {
      if (sound.perspective !== undefined && !perspectiveSchema.safeParse(sound.perspective).success)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['perspective'], message: 'choose near or full' });
      if (sound.diegetic !== undefined && !nonEmpty.safeParse(sound.diegetic).success)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['diegetic'], message: 'name the audible room sound' });
      if (!Array.isArray(sound.effects) || !sound.effects.some(e => e?.audience)) return sound;
      return { ...sound, effects: sound.effects.map((e, i) => {
        if (!e?.audience) return e;
        if (e.delivery !== undefined && !['auto','post'].includes(e.delivery)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['effects', i, 'delivery'],
            message: 'audience_delivery_conflict: ' + e.id + ' belongs in post' });
        }
        return { ...e, delivery: 'post' };
      }) };
    }).optional(),
  })
  .passthrough();
export type Shot = z.infer<typeof shotSchema>;

export const readLevelSchema = z.enum(['summary', 'outline', 'scenes', 'shots', 'full', 'direction', 'assets']);

const audienceId = z.string().trim().min(1);
// Historical ACE selections have no provider field. Keep their exact shape for audition hashes.
const recordingFile = z.object({ songId: nonEmpty, file: nonEmpty, sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const musicRecordingSchema = z.union([recordingFile, recordingFile.extend({ provider: z.literal('lyria'), model: nonEmpty })]);
const cueId = audienceId.regex(/^[a-z0-9][a-z0-9-]*$/);
export const audienceEndForSchema = z.object({ shotId: shotIdSchema, id: audienceId, endShotId: shotIdSchema.nullable() }).strict();
const audienceKey = { shotId: shotIdSchema, id: audienceId };
const seconds = z.number().finite().nonnegative();
export const audienceEffectsSchema = z.array(z.discriminatedUnion('op', [
  z.object({ ...audienceKey, op: z.literal('plan'), sfx: cueId.optional(), intent: audienceId.optional(),
    trigger: audienceId.optional(), description: audienceId.optional(), release: audienceId.nullish(),
    source: z.enum(['ace','music','lyria']).nullish().describe('Use Google Lyria for this event, including on a legacy board. Omit to keep its choice or set null to restore the board default.'),
    caseId: z.string().regex(/^(00[1-9]|0[1-9]\d|1[01]\d|120)$/).nullish(),
    intensity: z.enum(['subtle','normal','strong']).nullish(), separationLu: seconds.max(30).nullish() }).strict(),
  z.object({ ...audienceKey, op: z.literal('place'), atSeconds: seconds, timingBasis: z.string().regex(/^[a-f0-9]{64}$/),
    sourceStartSeconds: seconds.nullish().describe('Start within the full source audio, in seconds. Omit to keep the current in-point or use null to play from zero.'),
    end: z.object({ shotId: shotIdSchema, atSeconds: z.union([seconds, z.literal('end')]) }).strict().nullish(),
    fadeInSeconds: seconds.nullish().describe('Fade up over this many seconds of the playable excerpt. Omit to keep it or use null to clear it.'),
    fadeOutSeconds: seconds.nullish() }).strict(),
  z.object({ ...audienceKey, op: z.literal('remove') }).strict(),
])).min(1);
export const sfxEntriesSchema = z.record(cueId, z.object({ asset: cueId.optional(), prompt: audienceId.optional(),
  recording: musicRecordingSchema.optional(), seconds: z.number().min(0.5).max(30).optional(), loop: z.boolean().optional() })
  .passthrough().refine(v => !v.recording || !v.asset, 'a recording and a catalog asset cannot own the same effect').refine(v => !!v.asset !== !!v.prompt, 'name either a channel asset or a generation prompt')
  .refine(v => !v.loop || v.seconds === undefined || v.seconds >= 5, 'a loop needs at least five seconds'));
function audienceSound() { return loadFromHere(join(REFERENCES_DIR, 'audience-effects.js')); }

const once = <T>(rows: T[]) => new Set(rows).size === rows.length;
export const storyboardReadSchema = z.object({
  path: z.string().min(1).describe('The storyboard directory (data/<channel>/episodes/<topic>/storyboard/) or its scenes.js'),
  level: readLevelSchema.default('shots').describe('summary = start here to inspect: file hash, revisions, stage, scene ownership and one short row per shot (size, move, cast, binding, picture, asset basis), or just the named fields. assets = per-shot inventory, basis, search status and missing evidence. outline = sequences with scene numbers · scenes = scene cards with shot numbers · shots (default) = every shot summarised under its scene · full = raw shot objects too · direction = camera choices and counts, with actions and dialogue for reviewing timing and impact'),
  shotId: z.string().min(1).optional().describe('Stable shot ID. summary and assets return that shot. The other levels keep the whole flow and add raw selectedShot with scene and neighboring IDs. Unknown or duplicate IDs fail.'),
  shotIds: z.array(z.string().min(1)).min(1).max(100).refine(once, 'Name each shot once').optional().describe('With level summary or assets: the shots to return, in place of shotId. assets then leaves out the bulk sheets.'),
  sceneNos: z.array(z.number().int().positive()).min(1).max(100).refine(once, 'Name each scene once').optional().describe('With level summary or assets: the scenes whose shots to return. With shotIds, every shot and scene must belong to each other.'),
  fields: z.array(z.string().superRefine((field, ctx) => {
    const issue = fieldIssue(field);
    if (issue) ctx.addIssue({ code: 'custom', message: issue });
  })).min(1).max(32).refine(once, 'Name each field once').optional().describe(`With level summary: return only these dotted fields, for example ["shots.shot.location.staging.actors.version","shots.visual.guideFrames.path","scenes.exitTransition","assetCoverage.reports.issues"]. Each starts with shots. (the raw card), scenes., sequences., SB_DOC. (${SHEET_FIELDS.join(', ')}) or assetCoverage.reports. and names up to eight keys. A key below an array applies to every row. projection.unmatched lists fields no row has, with the keys that exist there.`),
  limit: z.number().int().min(1).max(100).optional().describe('With level summary: shots per page, 50 by default.'),
  offset: z.number().int().nonnegative().optional().describe('With level summary: zero-based position among the selected shots. Copy page.nextOffset.'),
  expectedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional().describe('With level summary: the sha256 of the first page. Every later page needs it.'),
  audienceEndFor: audienceEndForSchema.optional(),
  includeTechniques: z.boolean().default(true).describe('Default true: return canonical techniqueCatalog with ids, purposes, unique icons, provider instructions, decision notes (avoid, pair, specify, vertical), guides for the shot_icons values without an entry, current selections and conflicting-plan advice. summary, direction and assets never carry it.'),
  includeContext: z.boolean().default(true).describe('Default true: return STORY, PRODUCTION and SB_DOC for character, background, prop and scenario inspection. Recorded evidence is not verified by this read. summary, direction and assets never carry it.'),
}).superRefine((args, ctx) => {
  const refuse = (key: string, message: string) => ctx.addIssue({ code: 'custom', path: [key], message });
  const summary = args.level === 'summary';
  if (args.shotId && args.shotIds) refuse('shotIds', 'Give shotId or shotIds, not both');
  for (const key of ['shotIds', 'sceneNos'] as const) if (args[key] && !summary && args.level !== 'assets')
    refuse(key, `level ${args.level} always reads the whole board. Use ${key} with level "summary" or "assets"`);
  for (const key of ['fields', 'limit', 'offset', 'expectedSha256'] as const) if (args[key] !== undefined && !summary)
    refuse(key, `level ${args.level} does not take ${key}. Use it with level "summary"`);
  if (summary && args.audienceEndFor) refuse('audienceEndFor', 'level summary does not take audienceEndFor. Use level "shots"');
  if (summary && args.offset && !args.expectedSha256) refuse('expectedSha256', 'Required on every page after the first. Copy sha256 from the first page');
});

/** Read-only diagnostics: generated bytes do not certify production or visual quality. */
function boardReadiness(win: Board, boardDir: string) {
  let root = boardDir, channel: string | undefined;
  for (;;) {
    if (basename(root) === 'episodes') channel = dirname(root);
    if (existsSync(join(root, '.social-flow/models.json')) || dirname(root) === root) break;
    root = dirname(root);
  }
  let configuration: Record<string, unknown>;
  try {
    const project = manageProject({ action: 'status', workspace: root });
    configuration = { status: project.status, missing: project.missing };
  } catch { configuration = { status: 'not_verified' }; }
  const panels = loadFromHere(join(PLUGIN_ROOT, 'skills/channel/references/character-panels.js')) as {
    boardPanelFindings(board: Board, dir: string, channel: string): Array<Record<string, unknown>>;
  };
  const findings = channel ? panels.boardPanelFindings(win, boardDir, channel) : [];
  const document = win.SB_DOC as { characters?: Array<{ id: string; panels?: Record<string, string> }> | Record<string, { panels?: Record<string, string> }> } | undefined;
  const entries = document?.characters ?? [];
  const characters = Array.isArray(entries) ? entries : Object.entries(entries).map(([id, c]) => ({ ...c, id }));
  const assets = characters.flatMap(c => Object.entries(c.panels ?? {}).map(([slot, name]) => {
    const file = typeof name === 'string' && name.trim() ? resolve(boardDir, name) : null;
    const present = !!file && existsSync(file) && statSync(file).isFile();
    let decoding = 'not_verified';
    if (present) { try { verifyImageFile(file!); decoding = 'verified'; } catch { decoding = 'failed'; } }
    return { characterId: c.id, slot, path: file, file: present ? 'present' : 'missing', decoding, visualReview: 'not_reviewed' };
  }));
  return { configuration, assets, references: { status: !channel ? 'not_checked' : findings.length ? 'needs_attention' : 'checked', findings },
    shotImageGaps: contract().imageGaps(win, undefined, file => existsSync(resolve(boardDir, file))),
    visualReview: 'not_reviewed', note: 'Diagnostics only; no overall production-ready or visual-quality claim.' };
}

/** Editorial evidence, not a cut classifier. Keep every playback join for the author's judgment. */
function boundaryReview(win: Board, playback: Array<{ no: number }>, videoTiming: unknown, sceneTimings: SceneTimings, directory:string, joinContext:JoinContext) {
  const record = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const text = (value: unknown) => typeof value === 'string' && value.trim() ? value : null;
  const source = win.SCENES || [];
  const sceneExits = contract().sceneExitPlan(win);
  const ids = source.map(shot => shot.id);
  const timings = Array.isArray(videoTiming) ? videoTiming : [];
  const acting = loadFromHere(join(PLUGIN_ROOT, 'skills', '_shared', 'scene-acting.js')) as {
    planScenePerformance(shot: Shot, duration: (line: { estimatedSeconds?: number; tts?: string }) => number | null): {
      performance: Array<Record<string, unknown>>; durationSeconds: number | null; warnings: string[];
    };
    estimateSpeech(text: unknown, language?: unknown): { seconds: number; calibrated: boolean } | null;
  };
  const language = (win.STORY as { language?: unknown } | undefined)?.language;
  const shots = playback.map(({ no }, index) => {
    const shot = source[no - 1];
    const visual = record(shot.visual), plan = record(shot.shot), camera = record(visual.camera);
    const edit = record(shot.edit), design = record(plan.videoDesign);
    const id = text(shot.id), uniqueId = id !== null && ids.filter(value => value === id).length === 1;
    const cast = contract().castOf(shot);
    let performanceTiming: Record<string, unknown>;
    let unmeasuredRate = false;
    try {
      const legacyAction = text(visual.action) ?? text(design.action);
      const explicit = Array.isArray(shot.performance) && shot.performance.length > 0;
      const clock = !explicit && (legacyAction || !shot.narration?.length)
        ? { performance: [
          ...(legacyAction ? [{ kind: 'action', text: legacyAction, order: 'unresolved' }] : []),
          ...(shot.narration ?? []).map(line => ({ kind: line.delivery === 'voiceover' ? 'narration' : 'dialogue', lineId: line.id, speaker: line.speaker, text: line.tts, delivery: line.delivery, acting: line.acting, order: 'unresolved' })),
        ], durationSeconds: null, warnings: ['No ordered performance: action order and timing remain unresolved.'], timing: 'unknown' }
        // A line nobody timed is estimated from its syllables, so a stored duration can be read against its lines.
        : acting.planScenePerformance(shot, line => {
          if (typeof line.estimatedSeconds === 'number') return line.estimatedSeconds;
          const estimate = acting.estimateSpeech(line.tts, language);
          if (estimate && !estimate.calibrated) unmeasuredRate = true;
          return estimate?.seconds ?? null;
        });
      const stored = typeof shot.duration === 'number' && clock.durationSeconds !== null ? shot.duration - clock.durationSeconds : null;
      // Only the Korean rate was fitted on measured clips; every other language's is a slow published average.
      performanceTiming = { ...clock, basis: 'authored_estimates', speechBasis: 'syllable_rate', ...(unmeasuredRate ? { speechRate: 'uncalibrated' } : {}), physicalFeasibility: 'not_reviewed',
        timing: clock.durationSeconds === null ? 'unknown' : 'estimated',
        differsFromStored: stored === null ? null : Math.abs(stored) > 0.05,
        // Positive: seconds the stored duration holds beyond the lines and timed actions. A native-speech clip plays them as silence.
        storedExcessSeconds: stored === null ? null : Math.round(stored * 100) / 100 };
    } catch (error) {
      performanceTiming = { status: 'unresolved', reason: (error as Error).message, physicalFeasibility: 'not_reviewed' };
    }
    return {
      no, id, playbackPosition: index + 1, identity: uniqueId ? 'stable' : 'missing_or_duplicate',
      scene: typeof shot.scene === 'number' ? shot.scene : null, type: shot.type,
      summary: text(shot.summary), principals: cast ?? null,
      location: text(visual.locationId), camera, size: plan.size ?? null, arrangement: plan.arrangement, cutRole: plan.cutRole, angle: plan.angle ?? null,
      depth: plan.depth ?? null, eyeline: plan.eyeline ?? null, composition: plan.composition ?? null,
      opening: design.before ?? null, action: visual.action ?? design.action ?? null,
      backgroundAction: plan.backgroundAction ?? null,
      ending: camera.end ?? design.after ?? null,
      // Preserve line ids, delivery, acting and performance group references, including silent actions.
      narration: shot.narration ?? null, performance: shot.performance ?? null,
      performanceTiming,
      estimatedSeconds: typeof shot.duration === 'number' && Number.isFinite(shot.duration) && shot.duration > 0 ? shot.duration : null,
      timing: uniqueId ? timings.find(row => record(row).shotId === id) ?? null : null,
      storedIncoming: { transition: shot.transition ?? null, reason: text(edit.reason), continuity: text(edit.continuity) },
    };
  });
  // Runs follow playback, including intercuts. Unknown scene ids never imply continuity.
  const sceneRuns: Array<{ scene: number | null; shotIds: Array<string | null>; events: Array<Record<string, unknown>> }> = [];
  for (const shot of shots) {
    let run = sceneRuns.at(-1);
    if (!run || shot.scene === null || run.scene !== shot.scene) {
      run = { scene: shot.scene, shotIds: [], events: [] }; sceneRuns.push(run);
    }
    run.shotIds.push(shot.id);
    const events = shot.performanceTiming.performance;
    if (Array.isArray(events)) run.events.push(...events.map(event => ({ ...record(event), shotId: shot.id })));
    else run.events.push({ shotId: shot.id, status: 'unresolved', reason: shot.performanceTiming.reason });
  }
  const reasons = shots.map(shot => shot.storedIncoming.reason).filter(reason => reason !== null);
  const boundaries = shots.slice(1).map((right, index) => {
    const left = shots[index];
    const spliced = [left, right].some(shot => shot.type === 'broll' || shot.type === 'outro');
    const sameScene = left.scene !== null && right.scene !== null ? left.scene === right.scene : null;
    const sameLocation = left.location !== null && right.location !== null ? left.location === right.location : null;
    const knownCast = left.principals !== null && right.principals !== null;
    const samePrincipals = knownCast ? left.principals!.length === right.principals!.length &&
      left.principals!.every(id => right.principals!.includes(id)) : null;
    const spoken = (lines: unknown) => (Array.isArray(lines) ? lines : []).map(record).filter(line => text(line.tts));
    const last = spoken(left.narration).at(-1), first = spoken(right.narration)[0];
    const lastSpeaker = text(last?.speaker), firstSpeaker = text(first?.speaker);
    const continuingSpeaker = lastSpeaker !== null && firstSpeaker !== null ? lastSpeaker === firstSpeaker : null;
    const signals: string[] = [];
    if (sameScene === true && !spliced) {
      if (continuingSpeaker === true) signals.push('continuing_speaker');
      if (samePrincipals === true && left.principals!.length > 0) signals.push('same_principals');
      const silentAction = (shot: typeof left) => Array.isArray(shot.narration) && shot.narration.length === 0 &&
        (shot.action !== null || (Array.isArray(shot.performance) && shot.performance.some(beat => record(beat).kind === 'action')));
      if (silentAction(left) && silentAction(right)) signals.push('consecutive_silent_actions');
      const leftPerfSec = typeof left.performanceTiming.durationSeconds === 'number' ? left.performanceTiming.durationSeconds : left.estimatedSeconds;
      const rightPerfSec = typeof right.performanceTiming.durationSeconds === 'number' ? right.performanceTiming.durationSeconds : right.estimatedSeconds;
      const rightCard = source[right.no - 1];
      const leftCard = source[left.no-1];
      const moments = shotComposition();
      if (typeof leftPerfSec === 'number' && typeof rightPerfSec === 'number' &&
          !moments.protectsVisualJoin(leftCard,rightCard) &&
          rightCard?.boundaryBefore?.kind !== 'time_cut' &&
          (silentAction(left) !== silentAction(right) || right.cutRole === 'reaction' || continuingSpeaker === false)) {
        const pair = [leftCard,rightCard];
        const assessment = moments.joinAssessment(pair,sceneTimings,joinContext);
        const owner = win.STRUCTURE?.scenes?.find(s=>s.no===right.scene);
        const seconds = moments.composed(win) ? pair.map(c=>moments.reviewTiming(c,owner,
          typeof language==='string' ? language : undefined).seconds) : [leftPerfSec,rightPerfSec];
        if (assessment.limit && seconds[0] && seconds[1] && seconds[0]+seconds[1] <= assessment.limit + 1e-9) {
          signals.push('co_stage_exchange');
          if (assessment.provisional) signals.push('co_stage_provisional');
        }
      }
    }
    const card = source[right.no - 1];
    const scene = Array.isArray(win.STRUCTURE?.scenes) ? win.STRUCTURE.scenes.find(row => row?.no === right.scene) : undefined;
    const owner = contract().joinOwner(scene, source[left.no - 1], card, win);
    const partEntry = owner === 'part' ? scene?.parts?.find(part => part.from === card.id)?.entryTransition : undefined;
    const incoming = owner === 'editor' ? {transition:'cut', reason:card.boundaryBefore?.reason ?? null}
      : owner === 'model' ? {...contract().modelJoin(card), reason:null}
      : owner === 'part' ? {transition:'cut', reason:null, ...partEntry}
      : sceneExits.incoming.get(right.no - 1) ?? right.storedIncoming;
    const reason = incoming.reason;
    if (!spliced && reason && reasons.filter(value => value === reason).length >= 3) signals.push('repeated_reason');
    return {
      from: { id: left.id, no: left.no }, to: { id: right.id, no: right.no },
      sameScene, sameLocation, samePrincipals, continuingSpeaker, signals,
      // Inserted footage has its own edit scheduling. A raw-array join is not proof of its playback join.
      incoming: spliced ? null : incoming,
      transitionOwner: spliced ? null : owner,
      joinEvidence: spliced ? 'inspect_splice_edit' : owner === 'scene' ? sceneExits.sources.get(left.scene!) ?? 'unrecorded' : owner === 'part' && !partEntry ? 'default' : 'authored_not_verified',
      question: sameScene === false ? 'What time, place or event change motivates this boundary?' :
        'What would a continuous held or motivated moving frame lose here? Preserve an earned reveal, reaction or viewpoint.',
      decision: 'needs_editorial_review',
    };
  });
  const exits = contract().sceneEditReview(win, sceneExits, placedJoinAudio(win,directory));
  return { version: 'shot-boundaries-v1', status: 'not_reviewed', sceneRuns, shots, boundaries, sceneExits:exits, sceneExitFindings:contract().sceneEditFindings(exits), sceneBoundaries: contract().sceneBoundaries(win, sceneTimings),
    note: 'Signals are review prompts, never merge instructions or quality failures. Compare the complete scene, including offscreen action. Recompute a proposed continuous performance and its selected video route before claiming it fits; separate-shot timing is not merged capacity. No files or approvals are changed.' };
}

type CameraPart = {part?:string; shots:ShotCameraSetup[]; issue?:string};
type CameraGroup = {items:{s:Shot; i:number}[]; letter?:string; scope?:Scene; issue?:string};
type CameraPlan = {parts:CameraPart[]; moves:{medium:string; movement:string|null; technique?:string;
  ranges:{part?:string; firstShot:number; lastShot:number}[]}[]};

/** Camera reports for a board write: one line per code, naming the other scenes it also found. storyboard_read.cameraAdvice lists every row. */
function cameraAdviceLines(board: Board) {
  const rows = loadFromHere(join(REFERENCES_DIR,'scene-direction.js')).cameraAdvice(board) as {code:string; sceneNo?:number; what:string}[];
  return [...new Set(rows.map(row => row.code))].map(code => {
    const [first, ...rest] = rows.filter(row => row.code === code);
    const scenes = rest.map(row => row.sceneNo).filter(no => no !== undefined);
    return code + ': ' + first.what + (rest.length ? ' (and ' + rest.length + ' more' + (scenes.length ? (scenes.length > 1 ? ' in scenes ' : ' in scene ') + scenes.join(', ') : '') + '; storyboard_read.cameraAdvice lists each)' : '');
  });
}
/** Keep each micro dolly's cropped guide beside its shot picture, so the review shows both ends of the move. */
function recordCameraGuides(board: Board, storyboard: string) {
  if (!board.STRUCTURE?.scenes?.some(scene => scene.directionDefaults?.cameraMoves?.some(move => move.amplitude === 'micro')) &&
      !board.SCENES?.some(card => (card.visual as {cameraGuide?: unknown} | undefined)?.cameraGuide)) return;
  board.SCENES = (board.SCENES ?? []).map(card => {
    const visual = card.visual as (Record<string, unknown> & {cameraGuide?: {path?: string; scale?: number}}) | undefined;
    let pair: ReturnType<typeof microGuide>;
    // An unreadable picture leaves the record as it was; the plan reports the picture itself.
    try { pair = microGuide(storyboard, board as never, card as never); } catch { return card; }
    if (pair) return {...card, visual:{...visual, cameraGuide:pair.guide}} as Shot;
    if (!visual?.cameraGuide) return card;
    const {cameraGuide: _removed, ...rest} = visual;
    return {...card, visual:rest} as Shot;
  });
}
/** The saved video model decides how a stored prompt words a micro move. */
export function episodeCameraWording(episode: string | undefined) {
  if (!episode) return undefined;
  try {
    const video = loadFromHere(join(PLUGIN_ROOT,'skills/_shared/video-selection.js')).readVideoSnapshot(episode)?.config.models.video;
    return microCameraWording(undefined, video?.model, video?.engine);
  } catch { return undefined; }
}
export function boardCameraDirections(board:Board, cameraWording?:string) {
  const shotOwned = shotVideo().isShotVideo(board);
  const cards = sceneRenderShots(board);
  const items = shotDirection().playbackEntries(cards).map(({s,i,unscheduled}) => {
    const host = s.type === 'broll' && !unscheduled && s.after !== undefined ? s.after : i;
    return {s, i, scene:cards[host].scene ?? host + 1};
  });
  const {reviewParts} = loadFromHere(join(REFERENCES_DIR,'scene-parts.js'));
  const {sceneCameraPlan} = loadFromHere(join(REFERENCES_DIR,'scene-direction.js'));
  const summaries = [];
  const cameraParts = [];
  for (const scene of board.STRUCTURE?.scenes ?? []) {
    const members = items.filter(item => item.scene === scene.no);
    let groups:CameraGroup[];
    try {
      // A camera part is one model call: a scene or its part, or each shot of a shot-video board.
      groups = shotOwned ? members.map(item => ({letter:item.s.id, items:[item]})) : reviewParts(scene,members);
    } catch (error) {
      // A draft may name a part boundary whose shot has not been written yet.
      const issue = (error as Error).message;
      groups = [scene, ...scene.parts ?? []].map((_,i) => ({letter:String.fromCharCode(65+i), items:[], issue}));
    }
    const plan:CameraPlan = sceneCameraPlan(scene, groups.length ? groups : [{items:members}]);
    const issues = [...new Set(plan.parts.flatMap(part => part.issue ? [part.issue] : []))];
    summaries.push({sceneNo:scene.no, moves:plan.moves, ...(issues.length ? {issues} : {})});
    // Empty scenes and inserts in playback order have no shot prompt to write.
    const calls = shotOwned ? plan.parts.filter(p => p.part && p.shots.length === 1 && p.shots[0].shotId === p.part) : plan.parts;
    cameraParts.push(...calls.map(part => ({sceneNo:scene.no, ...part, shots:part.shots.map(shot => microSetup(shot,cameraWording))})));
  }
  return {videoPromptScope:shotOwned ? 'shot' : 'scene_or_part', sceneCameraRanges:summaries, cameraParts};
}

/** What holds one call's authored prompt after a write, the same holder before it, and the shots that call covers. */
export function promptHolder(before:Board, after:Board, sceneNo:number, part?:string) {
  const scene = after.STRUCTURE!.scenes.find(row => row.no === sceneNo)!;
  const cards = (after.SCENES ?? []).filter(card => card.scene === sceneNo);
  if (shotVideo().isShotVideo(after)) {
    const card = cards.find(row => row.id === part);
    return {scene, cards:card ? [card] : [], holder:card, prior:before.SCENES?.find(row => row.id === part)};
  }
  const previous = before.STRUCTURE?.scenes?.find(row => row.no === sceneNo);
  const holder = part && part !== 'A' ? scene.parts?.[part.charCodeAt(0)-66] : scene;
  return {scene, cards, holder, prior:holder && 'from' in holder ? previous?.parts?.find(p => p.from === holder.from) : previous};
}

/** Validate only the requested call. A legacy scene can hold several independent parts. */
export function bindAuthoredPrompt(scene:Scene, cards:Shot[], plan:CameraPart, prompt:string) {
  requireActingDirections(scene.parts?.length ? cards.filter(c=>plan.shots.some(s=>s.shotId===c.id)) : cards);
  return bindScenePrompt(scene,cards,plan,prompt);
}

export function bindScenePrompt(scene:Scene, cards:Shot[], plan:CameraPart, prompt:string, legacyPace=false, localized=false, compilerFrame?:string) {
  if (plan.issue) throw new Error(plan.issue);
  const residual=cards.length===1?actionResidual(scene,cards[0].id):undefined;
  if(residual&&prompt===residual)prompt=scriptedDraft(residual,cards[0]);
  const authored = cards.some(c=>c.moments?.some(m=>m.actionCue));
  const draft=actionExchanges().bindActionLead(scene,prompt,legacyPace,authored,cards);
  const bound = sceneVideoDirectionSchema.shape.prompt.unwrap().parse(bindDraftCamera(draft,plan.shots));
  assertCameraPrompt(scene,cards,bound,plan.part,localized);
  if (cards.length === 1 && cards[0].moments?.length)
    checkContinuousPrompt(bound,(cards[0].narration ?? []).map(line => line.tts ?? ''),compilerFrame);
  return bound;
}

/** Read plans and recorded evidence without claiming to have inspected media or validated reviews. */
export function readStoryboard(args: z.infer<typeof storyboardReadSchema>): Record<string, unknown> {
  const { win, file, sha256 } = readBoard(args.path);
  if (args.level==='assets') {
    const scoped = !!(args.shotIds || args.sceneNos);
    const ids = scoped ? selectShots(win,args).flatMap(i => win.SCENES![i].id ?? []) : args.shotId ? [args.shotId] : undefined;
    return {file,sha256,assetSearch:assetSearchStatus(dirname(file)),...assetCoverage(win,dirname(file),ids),...(scoped ? {} : {sheets:win.SB_DOC})};
  }
  if (args.level==='summary') {
    const {boardRevision,storyRevision,validatedRevisions,stage,nextTask,nextRole} = readAuthoringStatus(timingEpisode(file),win);
    const director = loadFromHere(join(REFERENCES_DIR,'scene-direction.js')) as {orderedSpeech(card:Shot):Array<{speaker?:string}>;
      withCameraDefaults(cards:Shot[],scenes?:Scene[]):Shot[]; framing(card:Shot):{size?:string;crop?:string;angle?:string;rollDeg?:number}};
    const directed = director.withCameraDefaults(win.SCENES ?? [],win.STRUCTURE?.scenes);
    return boardSummary(win,file,sha256,args,{
      head:{boardRevision,storyRevision,validatedRevisions,stage,nextTask,nextRole},
      direction:i => {
        const {size,crop,angle,rollDeg} = director.framing(directed[i]), camera = shotDirection().cameraOf(directed[i],'en');
        return {size:size || crop || null, angle:angle || null, ...(rollDeg !== undefined ? {rollDeg} : {}), move:!camera.raw ? null : camera.key === 'other' ? camera.raw : camera.key.replace(/^camera\./,'')};
      },
      cast:card => contract().castOf(card) ?? [],
      speakers:card => [...new Set(director.orderedSpeech(card).flatMap(line => line.speaker ?? []))],
      picture:card => {
        const image = contract().shotImage(win,card) || card.referenceImage;
        if (!image) return null;
        const owner = win.STRUCTURE?.scenes?.find(scene => scene.no === card.scene);
        return {path:image, state:!existsSync(resolve(dirname(file),image)) ? 'missing' : beatImageStatus(card,owner,image === card.referenceImage ? 'shot_reference' : 'scene_start',image)};
      },
    });
  }
  const {sceneCameraRanges, videoPromptScope} = boardCameraDirections(win);
  const {pacing,knowledge} = episodePerformance(dirname(file),win);
  const storyCycles = loadFromHere(join(REFERENCES_DIR,'story-cycles.js')).readCycles(dirname(file),win,pacing);
  const {sequenceView} = loadFromHere(join(REFERENCES_DIR,'story-sequences.js'));
  const {cycles:_groups, ...sequenceReview} = storyCycles;
  const grouping = storyCycles.unified ? {sequenceReview} : {storyCycles};
  // The direction plan omits the production tree, catalogue and review context.
  if (args.level === 'direction') {
    const sceneExits = contract().sceneEditReview(win, undefined, placedJoinAudio(win,dirname(file)));
    return {file, sha256, ...grouping, ...(storyCycles.unified && {sequences:sequenceView(win.STRUCTURE!.sequences,storyCycles)}), format:String(win.FORMAT ?? 'shorts-9x16'), direction:shotDirection().facts(win), videoPromptScope, sceneCameraRanges, sceneExits, sceneExitFindings:contract().sceneEditFindings(sceneExits)};
  }
  const result = contract().outline(win, args.level);
  result.videoPromptScope = videoPromptScope;
  result.sceneCameraRanges = sceneCameraRanges;
  const story = win.STORY as { primaryHookType?: string; hookContractVersion?: number; hookFactors?: string[] } | undefined;
  const selected = hookContract().catalog.find(row => row.id === story?.primaryHookType);
  result.primaryHookType = selected?.id ?? null;
  result.primaryHookLabel = selected ? { en: selected.en, ko: selected.ko } : null;
  if (story?.hookFactors !== undefined) {
    result.hookFactors = story.hookFactors;
    if (!hookFactorsContract().finding(story.hookFactors, 'STORY.hookFactors'))
      result.hookPractices = hookFactorsContract().practices(story.hookFactors, String(win.FORMAT ?? 'shorts-9x16'));
  }
  if (story?.hookContractVersion !== undefined || existsSync(join(dirname(file), 'opening-review.json')))
    result.openingReview = readOpeningReviewSummary(file);
  if (args.level === 'shots' || args.level === 'full' || args.audienceEndFor)
    result.audienceEffects = audienceSound().read(win, dirname(file), args.audienceEndFor, args.shotId);
  result.audienceSpotting = audienceSound().spotting(win, result.audienceEffects);
  result.authoring = readAuthoringStatus(timingEpisode(file), win);
  result.file = file;
  result.mediaBaseDirectory = dirname(file);
  result.sha256 = sha256;
  result.runtime = {
    contract: 'storyboard-integrity-v1', modulePath: runtimeFile,
    loadedAt: runtimeLoadedAt, loadedModuleSha256: runtimeModuleSha256,
    diskModuleSha256: createHash('sha256').update(readFileSync(runtimeFile)).digest('hex'),
    features: ['sceneRenderFindings', 'boundaryReview', 'sceneCameraPlans', 'sceneCameraRanges', 'sceneVideoTiming', 'videoTiming', 'imageFraming', 'editImpact', 'scenarioContinuity', 'guideCoverage'],
    referenceModules: 'not_verified; module hashes exclude runtime-loaded skills and their require cache',
    note: 'Loaded-module identity, not an install/update action. Compare with the intended build; reconnect after updating.',
  };
  result.sceneRenderFindings = renderRouting().directorRenderFindings(win);
  result.readiness = boardReadiness(win, dirname(file));
  result.videoProduction = (loadFromHere(join(REFERENCES_DIR, 'video-production.js')) as { read(dir: string, board: unknown): unknown }).read(dirname(file), win);
  if ((win.STORY as { authoring?: unknown } | undefined)?.authoring === 'story-first') {
    const { undecided, mismatch, playbackFindings, finalCut, listening } = musicTimeline().spottingReport(win, dirname(file));
    result.musicSpotting = { undecided, mismatch, playbackFindings, finalCut, listening, note: 'Scenes with no music decision, and scenes whose decision the timeline contradicts. story_music records each decision; nothing waits for it.' };
    const platforms = episodePlatforms(dirname(file));
    result.opening = { plan: (win.STORY as { opening?: OpeningPlan }).opening ?? null, format: String(win.FORMAT ?? 'shorts-9x16'), platforms,
      reading: (() => { try { return openingReading(win, platforms); } catch { return []; } })(),
      note: 'A reading of STORY.opening against the format and enabled platforms (references/opening-by-format.md); it never refuses.' };
    try {
      result.cliches = { ...clicheReading(win, dirname(file)),
        note: 'The cliché record read against the episode type (references/cliche-use.md). story_cliche records uses, offers or none; nothing waits for it.' };
    } catch { /* a catalogue that cannot be read leaves the outline without this block */ }
  }
  const joinContext = sceneTimingContext(win, timingEpisode(file));
  const sceneTimings = joinContext.rows;
  result.sceneVideoTiming = sceneTimings;
  result.videoTiming = (win.SCENES || []).filter(shot => shot.shot?.render?.mode === 'generated_video').map(shot => {
    if (shot.visual?.reuse) return { shotId: shot.id, status: 'reused', note: 'Inspect the existing clip; no new generation limit applies.' };
    try {
      if (basename(file) !== 'scenes.js' || basename(dirname(file)) !== 'storyboard') throw new Error('Timing needs the episode storyboard/scenes.js');
      return readShotVideoTiming(dirname(dirname(file)), String(shot.id));
    } catch (error) {
      return { shotId: shot.id, status: 'not_verified', reason: (error as Error).message };
    }
  });
  if (shotComposition().composed(win)) result.shotCompositions = win.STRUCTURE?.scenes.map(scene => ({sceneNo:scene.no,...compositionPreview(win,sha256,scene.no,undefined,sceneTimings,dirname(file),joinContext)}));
  const boundaryPreview = {...win, STORY:{...(win.STORY as object),shotBoundaryVersion:1}};
  const cameraDirection = loadFromHere(join(REFERENCES_DIR,'scene-direction.js'));
  const cameraAdvice: {code:string; sceneNo?:number; shots:string[]; what:string}[] = cameraDirection.cameraAdvice(win);
  const shotOwned = shotVideo().isShotVideo(win);
  result.sceneCameraPlans = (win.STRUCTURE?.scenes ?? []).filter(scene => scene.directionDefaults?.cameraMoves || sceneCameraVersion(win) || shotOwned).map(scene => {
    const members = (win.SCENES ?? []).filter(shot => shot.scene === scene.no);
    const defaults = scene.directionDefaults;
    // A shot-video board lists each shot's own camera work and the shots that state none yet.
    if (shotOwned) return {scene:scene.no, undirected:shotVideo().missingCameraWork(win, scene.no),
      advice:cameraAdvice.filter(row => row.sceneNo === scene.no), shots:members.map(shot => ({
        shotId:shot.id, size:shot.shot?.size, feel:shot.shot?.feel, info:shot.shot?.info, why:shot.shot?.why, landing:shot.shot?.landing, ...(shot.shot?.cameraWork ? {cameraWork:shot.shot.cameraWork, state:cameraDirection.cameraState(scene,shot)} : {}),
        ...(cameraDirection.cameraMeasure(shot) ? {measured:cameraDirection.cameraMeasure(shot)} : {}), anchors:shot.visual?.guideFrames?.flatMap((frame,i) =>
          frame.cameraAnchor ? [{guideFrame:i+1,role:frame.cameraAnchor,picture:frame.picture,path:frame.path}] : []) ?? [],
      })), findings:cameraDirection.cameraPlanProblems(scene,members,true,false)};
    return {scene:scene.no, moves:defaults?.cameraMoves ?? null,
      ...(defaults?.cameraHolds ? {holds:defaults.cameraHolds} : {}), ...(defaults?.cameraMoves ? {rest:defaults.cameraRest ?? 'locked'} : {}),
      advice:cameraAdvice.filter(row => row.sceneNo === scene.no), shots:members.map(shot => ({
      shotId:shot.id, pictureBeat:shot.pictureBeat, ...(cameraDirection.cameraState(scene,shot) ? {state:cameraDirection.cameraState(scene,shot)} : {}),
      ...(cameraDirection.cameraMeasure(shot) ? {measured:cameraDirection.cameraMeasure(shot)} : {}), anchors:shot.visual?.guideFrames?.flatMap((frame,i) =>
        frame.cameraAnchor ? [{guideFrame:i+1,role:frame.cameraAnchor,picture:frame.picture,path:frame.path}] : []) ?? [],
    })), findings:cameraDirection.cameraPlanProblems(scene,members,true,sceneCameraVersion(win) >= 1)};
  });
  result.cameraAdvice = cameraAdvice;
  result.shotBoundaryFindings = (win.SCENES ?? []).flatMap((shot,i) =>
    [contract().shotSpeakerFinding(win,shot,i), contract().shotBoundaryFinding(boundaryPreview,shot,i),
      contract().shotSentenceFinding(boundaryPreview,shot,i)].filter(Boolean));
  const pictured = new Map<string, Array<{scene:number; key:string; shotId:string}>>();
  result.pictureCoverage = (win.STRUCTURE?.scenes ?? []).filter(scene => scene.pictureBeats ||
    (win.STORY as {pictureCoverageVersion?:number} | undefined)?.pictureCoverageVersion === 1).map(scene => {
    const coverage = pictureCoverage(scene, win.SCENES ?? []);
    const paths = new Map<string, string[]>();
    for (const beat of coverage.beats) {
      const card = beat.shotId && win.SCENES?.find(shot => shot.id === beat.shotId);
      const image = card && (contract().shotImage(win, card) || card.referenceImage);
      if (image && beat.shotId) {
        const key = resolve(dirname(file), image);
        paths.set(key, [...(paths.get(key) ?? []), beat.key]);
        pictured.set(key, [...(pictured.get(key) ?? []), {scene:scene.no, key:beat.key, shotId:beat.shotId}]);
      }
    }
    return {...coverage, planned:Boolean(scene.pictureBeats?.length),
      sharedPictures:[...paths].filter(([,keys]) => keys.length > 1).map(([image, keys]) => ({image, keys}))};
  });
  result.crossSceneSharedPictures = [...pictured].filter(([,cards]) => new Set(cards.map(card => card.scene)).size > 1)
    .map(([image, cards]) => ({image, cards}));
  // Each staged exchange with the shot and picture of its start, change and reaction, and what is still open.
  result.actionCoverage = (win.STRUCTURE?.scenes ?? []).flatMap(scene => {
    const members = (win.SCENES ?? []).filter(card => card.scene === scene.no);
    const exchanges = actionExchanges().coverage(scene, members), open = actionExchanges().advice(scene, members);
    return exchanges.length || open.length ? [{scene:scene.no, exchanges, open}] : [];
  });
  result.guideCoverage = (loadFromHere(join(REFERENCES_DIR, 'guide-frames.js')) as {
    guideCoverage(board: Board, directory: string): unknown;
  }).guideCoverage(win, dirname(file));
  result.scenarioContinuity = scenarioContinuity(file, win);
  Object.assign(result,grouping);
  if (storyCycles.unified) result.sequences = sequenceView(result.sequences ?? win.STRUCTURE!.sequences,storyCycles);
  if (pacing) result.pacing = pacing;
  if (knowledge) result.knowledge = knowledge;
  result.boundaryReview = boundaryReview(win, result.playback as Array<{ no: number }>, result.videoTiming, sceneTimings, dirname(file), joinContext);
  if (args.includeTechniques !== false) result.techniqueCatalog = {
    version: techniqueContract().VERSION, entries: techniqueContract().entries, guides: techniqueContract().VALUES,
    selections: (win.SCENES || []).map((scene, i) => ({ id: scene.id, no: i + 1,
      techniques: scene.shot?.techniques || [], findings: techniqueContract().findings(scene) })),
  };
  const doc = win.SB_DOC as Record<string, unknown> | undefined;
  if (doc?.spatialContinuity) result.spatialContinuity = doc.spatialContinuity;
  if (doc?.props || doc?.propContinuity) result.propSheet = { props: doc.props, continuity: doc.propContinuity };
  result.inspection = { mediaViewed: false, evidenceStatus: 'not_verified',
    note: 'This response reads plans and recorded reviews only. Open referenced assets and verify current evidence before reporting visual quality or review validity.' };
  const continuity = loadFromHere(join(REFERENCES_DIR, 'shot-continuity.js')) as {
    check(board: Board, dir: string): Finding[];
    plan(board: Board, index: number, dir: string): unknown;
  };
  result.continuityFindings = continuity.check(win, dirname(file));
  result.cameraDirectionFindings = cameraContract().cameraDirectionWarnings(win.SCENES, win.STRUCTURE?.scenes).map(what => ({ level: 'warn', where: 'camera direction', what }));
  const legacyFraming = (win.SCENES || []).filter(shot => (shot.visual as {frames?:{start?:string}} | undefined)?.frames?.start)
    .map(shot => imageFramingStatus(shot, win, dirname(file)));
  const sceneFraming = (win.STRUCTURE?.scenes ?? []).flatMap(scene => {
    const cards = (win.SCENES ?? []).filter(shot => shot.scene === scene.no);
    return cards.flatMap((shot,i) => {
      if (!shot.pictureBeat && !shot.moments && !shot.pictureSources) return [];
      const sources = [
        {role:'shot_reference', image:shot.referenceImage},
        {role:'scene_start', image:i === 0 ? scene.frames?.start : undefined},
      ];
      return sources.filter(source => source.image).map(({role,image}) => ({
        id:shot.id, image, role, scope:'picture_beat', status:beatImageStatus(shot,scene,role,image),
        availability:existsSync(resolve(dirname(file),image!)) ? 'present' : 'missing', visualReview:'not_reviewed',
      }));
    });
  });
  result.imageFraming = [...legacyFraming, ...sceneFraming];
  result.techniqueFindings = (win.SCENES || []).flatMap((scene, index) => techniqueContract().findings(scene).map(what => ({level:'warn', where:'shot '+(index+1), what})));
  if (args.includeContext) result.reviewContext = {
    story: win.STORY || null, production: win.PRODUCTION || null, document: doc || null,
    evidenceStatus: 'not_verified',
  };
  if (args.shotId) {
    const shots = win.SCENES || [];
    const matches = shots.map((shot, index) => ({ shot, index })).filter(item => item.shot.id === args.shotId);
    if (matches.length !== 1) throw new Error(`shotId ${args.shotId}: expected one match, found ${matches.length}`);
    const { shot, index } = matches[0];
    const playback = result.playback as Array<{ id: string | null; no: number }>;
    const position = playback.findIndex(row => row.no === index + 1);
    const neighbor = (i: number) => i >= 0 && playback[i] ? { id: playback[i].id, no: playback[i].no } : null;
    result.selectedShot = { no: index + 1, shot, continuity: continuity.plan(win, index, dirname(file)),
      scene: win.STRUCTURE?.scenes?.find(scene => scene.no === shot.scene) || null,
      playbackPosition: position < 0 ? null : position + 1,
      previous: position < 0 ? null : neighbor(position - 1), next: position < 0 ? null : neighbor(position + 1) };
  }
  return result;
}

const spatialContinuity = () => loadFromHere(join(REFERENCES_DIR,'spatial-continuity.js')) as {
  sceneState(board:Board):Map<string,unknown>;
  promptFor(plan:unknown,phase:string,cast:string[],text:string,guideFrame?:number):string;
};

const bodySpan = z.object({crown:z.number().min(0).max(1),feet:z.number().min(0).max(1)}).strict()
  .refine(row => row.feet > row.crown, 'feet must lie below the crown: measure both from the top edge');
export const compositionCheckSchema = z.object({
  bodyReads:z.array(z.object({
    shotId:nonEmpty,slot:nonEmpty,sha256:z.string().regex(/^[a-f0-9]{64}$/),guideSha256:z.string().regex(/^[a-f0-9]{64}$/),
    people:z.array(z.object({id:nonEmpty,guide:bodySpan.optional(),picture:bodySpan.optional(),
      build:z.enum(['match','changed','hidden']).optional()}).strict()).min(1),
  }).strict()).optional(),
  measurements:z.array(z.object({
    shotId:nonEmpty,basis:z.string().regex(/^[a-f0-9]{64}$/),sha256:z.string().regex(/^[a-f0-9]{64}$/),
    phase:z.enum(['start','middle','end']),guideFrame:z.number().int().positive().optional(),
    width:z.number().int().positive(),height:z.number().int().positive(),
    samples:z.array(z.object({id:nonEmpty,left:z.number().int().nonnegative(),top:z.number().int().nonnegative(),
      size:z.literal(41),rms:z.number().finite().nonnegative()}).strict()).max(128),
  }).strict()).optional(),
  pictureReads:z.array(z.object({
    shotId:nonEmpty,slot:nonEmpty,basis:z.string().regex(/^[a-f0-9]{64}$/),sha256:z.string().regex(/^[a-f0-9]{64}$/),
    reviewer:nonEmpty,observation:z.string().trim().min(12),momentId:nonEmpty.optional(),
    verdict:z.enum(['consistent','conflict','inconclusive']),
    details:z.object({wardrobe:z.enum(['match','changed','hidden']),prop:z.enum(['match','changed','hidden']),
      set:z.enum(['match','changed','hidden'])}).strict().optional(),
    departures:z.array(z.object({actor:nonEmpty,side:z.enum(['left','right']),holding:nonEmpty,
      edge:z.enum(['top','bottom','left','right']),cue:nonEmpty}).strict()).optional(),
    propSpans:z.array(z.object({id:nonEmpty,width:z.number().positive().max(1)}).strict()).optional(),
    hands:z.array(z.object({actor:nonEmpty,side:z.enum(['left','right']),holding:nonEmpty.optional(),state:nonEmpty.optional(),...gripView}).strict()).optional(),
  }).strict()).optional(),
  observations:z.array(z.object({
    shotId:nonEmpty,basis:z.string().regex(/^[a-f0-9]{64}$/),
    frames:z.array(z.object({phase:z.enum(['start','middle','end']),guideFrame:z.number().int().positive().optional(),points:z.array(z.object({
      id:nonEmpty,x:z.number().min(0).max(1),y:z.number().min(0).max(1),
      look:z.enum(['left','center','right']).optional(),vertical:z.enum(['up','level','down']).optional(),
      crop:z.enum(['head','shoulders','chest','waist','thigh','knees','full','detail']).optional(),
      edgeOn:z.boolean().optional(),focus:z.enum(['sharp','soft']).optional(),changed:nonEmpty.optional(),
      partial:z.boolean().optional(),eyesClosed:z.boolean().optional(),
    }).strict())}).strict()),
  }).strict()).optional(),
  path: z.string().min(1), shotId: z.string().min(1).optional(), sceneNo: z.number().int().positive().optional(),
  reviewed: z.array(z.object({shotId: z.string().min(1), basis: z.string().regex(/^[a-f0-9]{64}$/)}).strict()).optional(),
}).strict();

function compositionChecks() {
  return loadFromHere(join(REFERENCES_DIR, 'composition-check.js')) as {
    reciprocal(a: unknown, b: unknown): boolean;
    prepare(win: Board, dir: string, options: z.infer<typeof compositionCheckSchema>): Record<string, unknown>;
  };
}

export function checkComposition(args: z.infer<typeof compositionCheckSchema>) {
  const {file, win, sha256} = readBoard(args.path);
  return {file, sha256, ...compositionChecks().prepare(win, dirname(file), args)};
}

export const storyboardCheckSchema = z.object({
  path: z.string().min(1).describe('The storyboard directory, or its scenes.js'),
  draft: z.boolean().default(false).describe('The story pass (storyboard §4a) — machine-layer absences are deferred, not violations'),
});

export const scenarioCheckSchema = z.union([
  z.object({path:z.string().min(1), pacingTiming:z.object({
    scenarioSha256:z.string().regex(/^[0-9a-f]{64}$/),source:z.string().trim().min(1),
    durationSeconds:z.number().finite().positive(),ends:z.record(z.number().finite().positive()),
    editSha256:z.string().regex(/^[a-f0-9]{64}$/).optional(),
    spans:z.array(z.object({start:z.number().finite().nonnegative(),end:z.number().finite().positive()}).strict()).optional(),
    views:z.array(z.object({view:z.string().trim().min(1),end:z.number().finite().positive(),
      shot:z.string().trim().min(1).optional(),continuous:z.boolean().optional()}).strict()).min(1).optional(),
    pacingRead:pacingReadSchema.optional(),
  }).strict()}).strict(),
  z.object({storyStages:z.record(z.unknown())}).strict(),
  z.object({ path: z.string().min(1), authoring: z.boolean().optional() }).strict(),
  z.object({ path: z.string().min(1), throughEvent: z.number().int().positive() }).strict(),
  // Return a located finding for each incomplete option, as with the file-backed checker.
  z.object({ synopses: z.array(z.unknown()), format: z.enum(['shorts-9x16', 'youtube-long-16x9']).optional() }).strict(),
  z.object({ synopsesPath: z.string().min(1), format: z.enum(['shorts-9x16', 'youtube-long-16x9']).optional() }).strict(),
]);

export const productionSchema = z.object({ mode: tuple([...V.PRODUCTION_MODES, 'hook_only', 'stills_only', 'hybrid']).optional(), renderRatioVersion: z.literal(1).optional() }).passthrough();
const xyz = z.array(z.number().finite()).length(3);
const focusMarkSchema = z.object({
  distanceM:z.number().positive(),ids:z.array(nonEmpty).min(1),
  fStop:z.number().positive().optional().describe('Aperture at this mark. Otherwise use the shot aperture.'),
  props:z.record(z.union([xyz,z.object({
    position:xyz,normal:xyz,readers:z.array(nonEmpty).describe('Use camera and the IDs of any actors who must read this face.'),
    face:z.enum(['front','back']).optional().describe('Physical side the normal points out of, even when only the edge is visible.'),
    edgeOn:z.boolean().optional(),
  }).strict()])).optional(),
}).strict();
const cameraMarkSchema = z.object({
  position:xyz,target:xyz.optional(),rotationQuaternion:z.array(z.number().finite()).length(4).optional(),
  lensMm:z.number().positive(),at:z.number().min(0).max(1).optional(),guideFrame:z.number().int().positive().optional(),
  width:z.number().positive().optional(),height:z.number().positive().optional(),rollDeg:z.number().optional(),
}).strict().refine(c=>!!c.target || !!c.rotationQuaternion,'Supply the lens target or its rotation quaternion');
const verticalMark=z.enum(['up','level','down']);
const personMarkSchema=z.object({
  position:xyz,height:z.number().positive(),seat:nonEmpty.optional(),headRadiusM:z.number().positive().optional(),
  target:nonEmpty.nullable().optional(),vertical:verticalMark.optional(),eyesClosed:z.boolean().optional(),exited:z.boolean().optional(),
}).strict();
export const spatialContinuitySchema=z.object({
  version:z.literal(1),places:z.record(z.object({
    actors:z.record(personMarkSchema),landmarks:z.record(xyz).optional(),landmarkRadiiM:z.record(z.number().positive()).optional(),
    changes:z.record(z.array(personMarkSchema.partial().extend({
      actor:nonEmpty,phase:z.enum(['start','middle','end']),kind:z.enum(['enter','exit','move','look','pose']),reason:nonEmpty,
      headOffsetM:xyz.optional().describe('Pose only. Absolute eye displacement from the upright mark in world metres. Keep feet and seat fixed.'),
      guideFrame:z.number().int().positive().optional(),
    }))).optional(),
    cameras:z.record(z.union([cameraMarkSchema,z.array(cameraMarkSchema).min(3)])).optional(),
    focusMarks:z.record(z.record(focusMarkSchema)).optional(),
  }).strict()),
}).strict();

const globalsSchema = z.record(z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'a window.* global is UPPER_CASE'), z.unknown()).superRefine((value, ctx) => {
  const registry=(value.SB_DOC as {spatialContinuity?:unknown} | null)?.spatialContinuity;
  if (registry!==undefined) {
    const result=spatialContinuitySchema.safeParse(registry);
    if (!result.success) for (const issue of result.error.issues)
      ctx.addIssue({...issue,path:['SB_DOC','spatialContinuity',...issue.path]});
  }
  if (value.PRODUCTION === undefined) return;
  const parsed = productionSchema.safeParse(value.PRODUCTION);
  if (!parsed.success) for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, path: ['PRODUCTION', ...issue.path] });
});

export const transitionPatchSchema = z.object({
  no: z.number().int().positive().describe('Incoming shot number, 1-based, after removals and inserts'),
  ...transitionFields,
}).strict().refine(...secondsOnMovingJoins).refine(...reasonOnChosenJoins);
// shot_icons sets the join out of a shot; it is stored on the next shot's transition, which the builder reads.
const nextTransitionSchema = z.object(transitionFields).strict().refine(...secondsOnMovingJoins).refine(...reasonOnChosenJoins);

// Writes the join in front of shots[at] (storyboard_apply transitions, shot_icons next).
// Between the shots of one scene on a shot-video board the editor cuts straight; no take holds two shots.
const SHOT_VIDEO_INNER_JOIN = 'On a shot-video board the shots of one scene join on a straight cut. Write the cut cue as story_shot.transitionCue and the edit after the scene as its exitTransition';

function applyTransition(shots: Shot[], at: number, change: TransitionChange, scenes: Scene[], shotOwned = false): void {
  const source = shots[at];
  if (['broll', 'outro'].includes(source.type)) throw new Error('Spliced shots use their own assembly transition');
  const priorScene = shots[at - 1]?.scene;
  const owner = scenes.find(scene => scene.no === source.scene);
  const scope = contract().joinOwner(owner, shots[at - 1], source);
  if (scope === 'opening') throw new Error('The opening shot of a generated take has no incoming edit');
  if (scope === 'model') throw new Error(shotOwned ? SHOT_VIDEO_INNER_JOIN : 'Use story_shot.transitionCue for a cut within a generated take, or timeline.transitionCue on a timed shot');
  if (scope === 'part') throw new Error('Use entryTransition on the incoming scene part. Set exitTransition on the scene for the edit after its final part');
  if (scope === 'scene' && scenes.some(scene => scene.no === priorScene))
    throw new Error('Set exitTransition on outgoing scene ' + priorScene + ' with story_scene or storyboard_apply.sceneExits');
  const moving = !STILL_JOINS.includes(change.transition);
  if (moving && !shots.slice(0, at).some(s => !['broll', 'outro'].includes(s.type)))
    throw new Error('First shot cannot carry a previous picture');
  if (moving) {
    const previous = shots[at - 1];
    if (!previous || ['broll', 'outro'].includes(previous.type))
      throw new Error('A moving carry cannot bridge an inserted recording; choose cut or dip');
    if (previous.visual?.reuse !== undefined)
      throw new Error('Reused clips cannot supply outgoing live handles; choose cut or dip');
    if (previous.visual?.sync === true || source.visual?.sync === true)
      throw new Error('Sync footage requires cut or dip, not a moving carry');
  }
  const edit = { ...(source.edit as Record<string, unknown> ?? {}) } as Record<string, unknown>;
  // A reason explains one join: a cut given without one does not keep the old join's.
  if (change.reason) edit.reason = change.reason; else delete edit.reason;
  if (!moving || source.transition !== change.transition) delete edit.transitionSeconds;
  if (change.transitionSeconds !== undefined) edit.transitionSeconds = change.transitionSeconds;
  if (change.continuity !== undefined) edit.continuity = change.continuity;
  if (moving && Number(edit.pre ?? 0) !== 0) throw new Error('Moving transitions require edit.pre=0; update the shot timing first');
  shots[at] = { ...source, transition: change.transition, edit };
}

const reviewedBoardSchema = z.string().regex(/^[a-f0-9]{64}$/).optional()
  .describe('The validated storyboard revision the implementer read before writing this prompt');
export const scenePatchSchema = sceneSchema.extend({
  render: sceneRenderSchema.nullish().describe('Set the scene medium, or pass null to clear it when playing supplied footage.'),
  pictureBeats: authoredPictureBeatsSchema.optional(),
});
function checkPatchKeys(value:unknown) {
  if (!value || typeof value !== 'object') return;
  if (!Array.isArray(value) && ![Object.prototype,null].includes(Object.getPrototypeOf(value))) throw Error('unsafe_patch_object');
  for (const [key,child] of Object.entries(value)) {
    if (['__proto__','constructor','prototype'].includes(key)) throw Error('unsafe_patch_key: ' + key);
    checkPatchKeys(child);
  }
}
const fieldsPatch = z.preprocess(value => {
  checkPatchKeys(value);
  return value;
},z.record(z.unknown()).refine(row => Object.keys(row).length > 0,'Supply a nonempty patch'));
export const storyboardApplySchema = z.object({
  patchFile:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*\.draft\.json$/).optional(),
  patchFileSha256:z.string().regex(/^[a-f0-9]{64}$/).optional(),
  scenePatches:z.array(z.object({no:z.number().int().positive(),patch:fieldsPatch}).strict()).min(1).max(100).optional(),
  sheetPatches:z.array(z.object({collection:z.enum(['characters','locations','props']),id:nonEmpty,patch:fieldsPatch}).strict()).min(1).max(100).optional(),
  expectedBoardRevision: reviewedBoardSchema,
  splitReferenceScenes: z.boolean().optional().describe('Apply user-requested GenAI reference splits to an existing storyboard'),
  path: z.string().min(1).describe('The storyboard directory (scenes.js is created there when missing), or its scenes.js'),
  draft: z.boolean().default(false).describe('The story pass (storyboard §4a) — camera-continuity records (lineCrossing, coverage) are deferred, not violations'),
  set: z.object({ structure: structureSchema.optional(), shots: z.array(shotSchema).min(1) }).optional()
    .describe('Replace the whole board — the structure and every shot. The way a new board is written'),
  structure: structureSchema.optional().describe('Replace window.STRUCTURE only'),
  sequences: z.array(sequencePatch).optional().describe('Patch sequences by ID. Keep omitted roles and scenes.'),
  scenes: z.array(scenePatchSchema).optional().describe('Upsert scenes by no. Beyond render or audienceSound alone, send the whole scene with the current value of every field it keeps. Use {no, render:null} to clear a superseded medium on a supplied scene.'),
  sceneExits: z.array(z.object({no:z.number().int().positive(), exitTransition:sceneExitSchema}).strict()).min(1).optional()
    .describe('Replace only the outgoing edits on the named scenes.'),
  shots: z.array(z.object({ no: z.number().int().positive(), shot: shotSchema })).optional()
    .describe('Upsert shots by 1-based position; no = length + 1 appends'),
  shotsById: z.array(z.object({ id: shotIdSchema, shot: shotSchema })).optional()
    .describe('Replace shots by their stable id (R6); the shot keeps that id. An unknown id is an error, nothing is written'),
  shotPatches: z.array(z.object({ id: shotIdSchema, patch: fieldsPatch }).strict()).min(1)
    .describe('Change only the given fields of saved shots, inside patch: {id:"s0010", patch:{shot:{size:"cu"}}}. Objects merge, arrays replace, null removes a field. Needs expectedSha256').optional(),
  imagePromptDrafts: z.array(z.union([
    z.object({id:shotIdSchema, role:imagePromptRole, prompt:nonEmpty}).strict(),
    z.object({id:shotIdSchema, guideFrame:z.number().int().positive(), prompt:nonEmpty}).strict(),
  ])).min(1).optional()
    .describe('Supply the current expectedSha256. For each draft, select the shot ID and either a frame role or a one-based guideFrame.'),
  insertShots: z.array(z.object({
    after: z.number().int().min(0).optional(),
    afterId: shotIdSchema.optional(),
    shots: z.array(shotSchema).min(1),
  }).refine((e) => (e.after === undefined) !== (e.afterId === undefined), { message: 'give exactly one of after (position) or afterId (shot id)' })).optional()
    .describe('Insert shots after a 1-based position (0 = at the start) or after the shot with afterId: {afterId:"s0010", shots:[…]} with at least one whole shot. Later positions shift'),
  transitions: z.array(transitionPatchSchema).min(1).optional().describe('Patch joins between separately edited cards. Use sceneExits for scene edits and story_shot.transitionCue inside a generated take.'),
  removeShots: z.array(z.number().int().positive()).optional().describe('1-based positions to drop, resolved before the insert'),
  removeShotIds: z.array(shotIdSchema).min(1).optional().describe('Shot ids to drop, resolved before the insert'),
  removeScenes: z.array(z.number().int().positive()).optional(),
  removeSequences: z.array(z.string()).optional(),
  globals: globalsSchema.optional().describe('Set other window.* blocks — FORMAT, THEME, COMPREHENSION, STORY, PRODUCTION, MUSIC, SFX, VOICE, MOTION_POLICY. CLICHES belongs to story_cliche'),
  expectedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional().describe('Current scenes.js hash for field patches, prop sheets and file-backed drafts'),
  audienceEffects: audienceEffectsSchema.optional(),
  sfxEntries: sfxEntriesSchema.optional(),
  assetSearch: z.discriminatedUnion('action',[
    z.object({action:z.literal('restore')}).strict(),
    z.object({action:z.literal('skip'),hostSearchUnavailable:z.literal(true),confirmWithoutSearch:z.literal(true),
      reason:nonEmpty,userReply:nonEmpty}).strict()
  ]).optional(),
  propSheet: z.object({
    props: z.array(z.record(z.unknown())),
    continuity: z.record(z.unknown()).optional(),
  }).strict().optional().describe('Replace the prop registry and optional version:1 continuity ledger together. SB_DOC.characters must register every owner and holder. See prop-continuity.md'),
  dryRun: z.boolean().default(false).describe('Validate and report, write nothing'),
}).strict();
export type StoryboardApplyArgs = z.infer<typeof storyboardApplySchema>;

// ── File adapter ────────────────────────────────────────────────

export type Board = Record<string, unknown> & { SCENES?: Shot[]; STRUCTURE?: Structure; FORMAT?: string };

/** Accepts a storyboard directory or the scenes.js inside it. */
function timingEpisode(file: string): string {
  const directory = dirname(file);
  return basename(directory) === 'storyboard' ? dirname(directory) : directory;
}

export function scenesPath(target: string): string {
  const abs = resolve(target);
  if (basename(abs) === 'scenes.js') return abs;
  return join(abs, 'scenes.js');
}

/**
 * A read may name its episode by another read's key, or by the folder just above or below the one it takes.
 * The address changes only when one key names one existing target. Writers refuse instead and name the right key.
 */
export function readAddress(given: unknown, key: 'path' | 'episode'): { args: unknown; normalized: string[] } {
  const same = { args: given, normalized: [] as string[] };
  if (!given || typeof given !== 'object') return same;
  const args = given as Record<string, unknown>, named = ['path', 'episode', 'board'].filter(name => args[name] !== undefined);
  const value = args[named[0]];
  if (named.length !== 1 || typeof value !== 'string' || !value) return same;
  const is = (file: string, kind: 'isFile' | 'isDirectory') => {
    try { return lstatSync(file)[kind](); } catch { return false; }
  };
  const folder = basename(value) === 'scenes.js' && is(value, 'isFile') ? dirname(value) : value;
  const here = key === 'path' ? is(join(folder, 'scenes.js'), 'isFile') : basename(folder) === 'storyboard' && is(folder, 'isDirectory');
  const below = key === 'path' ? is(join(folder, 'storyboard', 'scenes.js'), 'isFile') : is(join(folder, 'storyboard'), 'isDirectory');
  if (here === below) return same;
  const target = key === 'path' ? here ? folder : join(folder, 'storyboard') : here ? dirname(folder) : folder;
  if (named[0] === key && (target === value || key === 'path' && here)) return same;
  const { [named[0]]: _given, ...rest } = args;
  return { args: { ...rest, [key]: target }, normalized: [`${named[0]} read as ${key}: ${target}`] };
}

export interface BoardFile {
  sha256: string;
  file: string;
  header: string[];
  win: Board;
}

/** Evaluate scenes.js in a sandbox and return its window.* globals plus the leading `//` lines. */
export function readBoard(target: string, source?: string): BoardFile {
  const file = scenesPath(target);
  if (!existsSync(file)) throw new Error(`no scenes.js at ${file}`);
  if (!statSync(file).isFile()) throw new Error(`${file} is not a file`);
  const src = source ?? readFileSync(file, 'utf8');
  const header: string[] = [];
  for (const line of src.split('\n')) {
    if (/^\s*\/\//.test(line)) header.push(line.trim());
    else if (line.trim()) break;
  }
  // The room holds nothing from the host — a pulled board is someone else's code (scenes-vm.ts).
  let win: Board;
  try {
    win = evaluateWindowScript(src, { filename: file }) as Board;
  } catch (e) {
    throw new Error(`failed to evaluate ${file}: ${(e as Error).message}`);
  }
  if (!Array.isArray(win.SCENES)) throw new Error(`${file} has no window.SCENES array`);
  return { file, header, win, sha256: createHash('sha256').update(src).digest('hex') };
}

/** The order the schema document lists the blocks in; anything else follows alphabetically. */
const GLOBAL_ORDER = ['FORMAT', 'VOICE', 'THEME', 'COMPREHENSION', 'STORY', 'PRODUCTION', 'MOTION_POLICY', 'MUSIC', 'SFX', 'STRUCTURE', 'SCENES'];

export function serializeBoard(win: Board, header: string[] = []): string {
  const keys = Object.keys(win).filter((k) => win[k] !== undefined);
  keys.sort((a, b) => {
    const ia = GLOBAL_ORDER.indexOf(a), ib = GLOBAL_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });
  const lines = header.filter((h) => !/^\/\/\s*approved:/.test(h));
  if (lines.length) lines.push('');
  for (const k of keys) {
    const value = k === 'SCENES' && Array.isArray(win[k])
      ? sceneRenderShots(win, true).map((shot) => shot.id === undefined ? shot : ({ id: shot.id, ...shot }))
      : win[k];
    lines.push(`window.${k} = ${JSON.stringify(value, null, 2)};`);
  }
  return lines.join('\n') + '\n';
}

// ── Patch ───────────────────────────────────────────────────────

export interface ApplyResult {
  boardSha256?: string | null;
  sha256?: string | null;
  boardRevision?: string | null;
  storyRevision?: string | null;
  insertedShotIds?: string[];
  reviewWarning?: string;
  /** shot_dialogue: the scenario's delivery notes whose written line has no acting. */
  deliveryNotes?: Array<{shot:string; line?:string; key?:string; speaker?:string; note:string}>;
  /** Scenario delivery notes on the whole board: how many there are and how many no line voices yet. */
  delivery?: {noted:number; open:number};
  /** What story_scene shotVideoVersion: 1 moved, scene by scene (shot-video-raise.js). */
  shotVideoRaise?: Array<{no: number; shots: number; calls: number; moves: number; holds: number; undecided: string[]; unlengthed: string[]; statesPlaced: number;
    statesNotCarried: {shot: string; state: string; text: string}[]; soundsNotCarried: {shots: string[]; text: string}[]; unstated: string[]; secondsBefore: number; secondsAfter: number}>;
  file: string;
  written: boolean;
  created: boolean;
  approvalDropped: boolean;
  shots: number;
  scenes: number;
  sequences: number;
  synced: number;
  findings: Finding[];
  /** The whole board as a few counted lines (shot-direction.js digest) and when its first line starts, printed before the findings. */
  board?: string[];
  changed?: Array<Record<string, unknown>>;
  needsPlacement?: Array<Record<string, unknown>>;
  /** Whose light each shot opens in, for the scenes where this write changed one. */
  lighting?: string[];
}

function upsertBy<T extends Record<string, unknown>>(list: T[], items: T[], key: keyof T): T[] {
  const out = list.slice();
  for (const item of items) {
    const i = out.findIndex((x) => x[key] === item[key]);
    if (i === -1) out.push(item); else out[i] = item;
  }
  return out;
}

/** Validate every shot against the shot schema; findings, not exceptions, so a board reports all of them at once. */
export function validateShots(shots: unknown[]): Finding[] {
  const out: Finding[] = [];
  const ids = new Map<string, number>();
  shots.forEach((s, i) => {
    const parsed = shotSchema.safeParse(s);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) out.push({ level: 'bad', where: `shot ${i + 1}`, what: issue.path.length === 1 && issue.path[0] === 'id'
        ? 'id: expected s followed by at least four digits (for example s0001)'
        : `${issue.path.join('.') || '(root)'}: ${issue.message}` });
    }
    const id = s && typeof s === 'object' ? (s as Record<string, unknown>).id : undefined;
    if (typeof id !== 'string') return;
    const first = ids.get(id);
    if (first !== undefined) out.push({ level: 'bad', where: `shot ${i + 1}`, what: `id: duplicate ${id} (already used by shot ${first})` });
    else ids.set(id, i + 1);
  });
  return out;
}

export function validateStructure(structure: unknown): Finding[] {
  const parsed = structureSchema.safeParse(structure);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => ({ level: 'bad' as const, where: 'structure', what: `${issue.path.join('.') || '(root)'}: ${issue.message}` }));
}

/** A value as JSON with its object keys sorted, so two copies of one block compare equal whatever order they were written in. */
const sameShape = (value: unknown): string | undefined => JSON.stringify(value, (_key, v) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v);

type StoryReference = Record<string, unknown>;
const isStoryReference = (value: unknown): value is StoryReference =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function matchPriorBeats(current: unknown[], previous: unknown[]) {
  if (sameShape(current) === sameShape(previous))
    return current.map((_, i) => ({original:isStoryReference(previous[i]) ? previous[i] : undefined, ambiguous:false}));
  const matches = current.map((): {original?: StoryReference; ambiguous:boolean} => ({ambiguous:false}));
  const available = new Set(previous.filter(isStoryReference));
  const bounds = (beat: StoryReference) => sameShape([beat.shot, beat.start, beat.end]);
  // Reserve exact carried rows before matching an edited note. New beats may use an old beat's coordinates for a new shot.
  const passes: ((a: StoryReference, b: StoryReference) => boolean)[] = [
    (a,b) => sameShape(a) === sameShape(b),
    (a,b) => (a.change !== undefined && a.change === b.change || a.necessity !== undefined && a.necessity === b.necessity)
      && ['shot','start','end'].some(key => a[key] !== undefined && sameShape(a[key]) === sameShape(b[key])),
    (a,b) => bounds(a) === bounds(b),
  ];
  for (const equal of passes) {
    const claims = new Map<StoryReference, number>();
    const candidates = current.map((beat, i) => {
      if (matches[i].original || !isStoryReference(beat)) return [];
      const rows = [...available].filter(old => equal(beat,old));
      for (const row of rows) claims.set(row, (claims.get(row) ?? 0) + 1);
      return rows;
    });
    candidates.forEach((rows, i) => {
      if (!rows.length) return;
      if (rows.length === 1 && claims.get(rows[0]) === 1) {
        matches[i] = {original:rows[0], ambiguous:false};
        available.delete(rows[0]);
      } else matches[i].ambiguous = true;
    });
  }
  return matches;
}

function speechGroupIdentities(shot: Shot, transcript?: StoryReference) {
  const recorded = !shot.narration?.length && Array.isArray(transcript?.groups);
  const lines = recorded ? transcript.groups as StoryReference[] : shot.narration ?? [];
  return lines.map(line => {
    const words = JSON.stringify([line?.speaker, line?.tts || line?.text || line?.sub, line?.voiceoverKind, ...(recorded ? [line?.start, line?.end] : [])]);
    const key = JSON.stringify(line?.id ? ['id', line.id] : [words, line?.delivery]);
    return {id:line?.id, words, delivery:line?.delivery, key};
  });
}

function matchingSpeechGroupKeys(old: Shot, current: Shot, oldTranscript?: StoryReference, newTranscript?: StoryReference) {
  const from = speechGroupIdentities(old, oldTranscript), to = speechGroupIdentities(current, newTranscript);
  // An archived line acquires its first id through shot_dialogue. Carry it only when its observed line is unique.
  const oldKeys = from.map(line => {
    if (line.id) return line.key;
    const matches = (other: typeof line) => other.words === line.words && (line.delivery === undefined || other.delivery === line.delivery);
    const candidates = to.filter(matches), candidate = candidates[0];
    return candidates.length === 1 && candidate.id && from.filter(matches).length === 1 && !from.some(entry => entry.id === candidate.id)
      ? candidate.key : line.key;
  });
  return {oldKeys, newKeys:to.map(line => line.key)};
}

/** Event ordinals address stored performance, including actions performed during a speech group. */
function beatEventKeys(shot: Shot, groups: string[]): string[] {
  const groupKey = (group: number) => groups[group - 1] ?? ['group', group];
  return (Array.isArray(shot.performance) ? shot.performance : []).map(event => {
    if (event?.id) return JSON.stringify([event.kind, 'id', event.id]);
    if (event?.kind === 'action') return JSON.stringify(['action', event.character, event.to, event.text,
      event.withGroup === undefined ? null : groupKey(event.withGroup)]);
    return JSON.stringify([event?.kind, event?.character, groupKey(event?.group)]);
  });
}

// Newly supplied references address the finished edit. Carried ones follow the shot, line or performed event.
function remapStoryReferences(next: Board, before: Board, shots: Shot[], positionOf: (index: number) => number, carriedTimelines?: Set<string>): Finding[] {
  const story = next.STORY, prior = before.STORY, previous = before.SCENES;
  if (!isStoryReference(story) || !isStoryReference(prior) || !previous?.length) return [];
  const updates: StoryReference = {}, findings: Finding[] = [];
  const missing = (where: string, ref: unknown) => {
    const code = where.startsWith('STORY.beats[') ? 'edit_beat_reference' : 'edit_story_reference';
    findings.push({level:'warn', code, where, what:`${code}: no unique match for the original ${JSON.stringify(ref)}. Choose the shot or event that supplies this evidence.`});
  };
  const remapCarried = (rows: unknown, old: unknown, map: (row: StoryReference, i: number) => StoryReference) => {
    if (!Array.isArray(rows) || !Array.isArray(old)) return rows;
    const supplied = rows === old ? null : new Set(old.map(sameShape));
    const revised = rows.map((row, i) => isStoryReference(row) && (!supplied || supplied.has(sameShape(row))) ? map(row, i) : row);
    return revised.some((row, i) => row !== rows[i]) ? revised : rows;
  };
  const shotNumber = (row: StoryReference, where: string) => {
    if (!Number.isInteger(row.shot)) return row;
    const at = positionOf(Number(row.shot) - 1);
    if (at < 0) missing(where, {shot:row.shot});
    return at + 1 === row.shot ? row : {...row, shot:at + 1};
  };
  const transcripts = remapCarried(story.transcripts, prior.transcripts,
    (row, i) => shotNumber(row, 'STORY.transcripts[' + i + ']'));
  if (transcripts !== story.transcripts) updates.transcripts = transcripts;
  const transcriptAt = (rows: unknown, index: number) => Array.isArray(rows) ? rows.find(row => row?.shot === index + 1) : undefined;

  const boundary = (ref: unknown, where: string): unknown => {
    if (!isStoryReference(ref) || (typeof ref.shotId === 'string') === Number.isInteger(ref.shot)) return ref;
    const field = Number.isInteger(ref.event) ? 'event' : Number.isInteger(ref.group) ? 'group' : undefined;
    if (!field) return ref;
    const index = typeof ref.shotId === 'string' ? previous.findIndex(shot => shot.id === ref.shotId) : Number(ref.shot) - 1;
    const old = previous[index], at = positionOf(index);
    if (!old || at < 0) {
      missing(where, ref);
      if (typeof ref.shotId === 'string') return shots.some(shot => shot.id === ref.shotId) ? {...ref, [field]:0} : ref;
      const {shot: _shot, ...rest} = ref;
      return old?.id ? {...rest, shotId:old.id, ...(shots.some(shot => shot.id === old.id) ? {[field]:0} : {})} : {...ref, shot:0};
    }
    const current = shots[at], n = Number(ref[field]) - 1;
    const oldTranscript = transcriptAt(prior.transcripts, index), newTranscript = transcriptAt(transcripts, at);
    const {oldKeys:oldLines,newKeys:newLines} = matchingSpeechGroupKeys(old, current, oldTranscript, newTranscript);
    const from = field === 'group' ? oldLines : beatEventKeys(old, oldLines);
    const to = field === 'group' ? newLines : beatEventKeys(current, newLines);
    let target = 0;
    const key = from[n];
    if (key !== undefined) {
      const candidate = to.indexOf(key);
      if (candidate >= 0 && from.indexOf(key) === from.lastIndexOf(key) && candidate === to.lastIndexOf(key)) target = candidate + 1;
      else {
        // A full JSON board edit can move an intact timeline without preserving array identity.
        const sameLines = sameShape(old.narration) === sameShape(current.narration) && sameShape(oldTranscript?.groups) === sameShape(newTranscript?.groups);
        const untouched = sameLines && (field === 'group' || sameShape(old.performance) === sameShape(current.performance))
          || (old.id && carriedTimelines?.has(old.id) && sameShape(oldTranscript?.groups) === sameShape(newTranscript?.groups));
        if (untouched && to[n] === key) target = n + 1;
      }
    }
    if (!target) missing(where, ref);
    return ref[field] === target && (ref.shotId !== undefined || ref.shot === at + 1) ? ref
      : {...ref, ...(ref.shotId === undefined ? {shot:at + 1} : {}), [field]:target};
  };

  if (Array.isArray(story.beats) && Array.isArray(prior.beats)) {
    const currentBeats = story.beats;
    const matches = matchPriorBeats(currentBeats, prior.beats);
    const beats = currentBeats.map((beat, i) => {
      if (!isStoryReference(beat)) return beat;
      const where = 'STORY.beats[' + i + ']';
      // Changing the prose keeps the old range. If an endpoint was edited, keep only the other endpoint attached.
      const {original, ambiguous} = matches[i];
      if (!original) {
        if (ambiguous) missing(where, beat);
        return beat;
      }
      if (beat.start === undefined && beat.end === undefined) return shotNumber(beat, where);
      const carry = (key: 'start' | 'end') => sameShape(beat[key]) === sameShape(original[key])
        ? boundary(beat[key], where + '.' + key) : beat[key];
      const start = carry('start'), end = carry('end');
      return start === beat.start && end === beat.end ? beat : {...beat, start, end};
    });
    if (beats.some((beat, i) => beat !== currentBeats[i])) updates.beats = beats;
  }
  for (const key of ['opening', 'payoff', 'ending', 'themeStated', 'ask']) {
    if (sameShape(story[key]) !== sameShape(prior[key])) continue;
    const ref = boundary(story[key], 'STORY.' + key);
    if (ref !== story[key]) updates[key] = ref;
  }
  if (isStoryReference(story.review) && isStoryReference(prior.review) && story.review.hash === prior.review.hash) {
    const review: StoryReference = {};
    for (const [key, value] of Object.entries(story.review)) {
      const old = prior.review[key];
      if (!isStoryReference(value) || !isStoryReference(old)) continue;
      const refs = remapCarried(value.refs, old.refs,
        (ref, i) => boundary(ref, 'STORY.review.' + key + '.refs[' + i + ']') as StoryReference);
      if (refs !== value.refs) review[key] = {...value, refs};
    }
    // A new hash records a new editorial review. Remapping old evidence never certifies an edit.
    if (Object.keys(review).length) updates.review = {...story.review, ...review};
  }
  if (Object.keys(updates).length) next.STORY = {...story, ...updates};
  return findings;
}

// Historical tools copied the same action into several slots. An edit to one copy should
// update its unchanged twins while separately authored performance and timed beats stay intact.
function syncCopiedShotAttributes(previous: Shot | undefined, shot: Shot): Shot {
  if (!previous) return shot;
  const lastFrame = (card:Shot) => card.visual?.frames as Record<string,unknown> | undefined;
  const endDesign = (card:Shot) => card.shot?.videoDesign as Record<string,unknown> | undefined;
  const beforeEnd = endDesign(previous)?.after, nextEnd = endDesign(shot)?.after, frameEnd = lastFrame(shot)?.endState;
  if (typeof beforeEnd === 'string' && beforeEnd === lastFrame(previous)?.endState) {
    if (typeof frameEnd === 'string' && frameEnd !== beforeEnd && nextEnd === beforeEnd)
      shot = {...shot,shot:{...shot.shot,videoDesign:{...endDesign(shot),after:frameEnd}}} as Shot;
    if (typeof nextEnd === 'string' && nextEnd !== beforeEnd && frameEnd === beforeEnd)
      shot = {...shot,visual:{...shot.visual,frames:{...lastFrame(shot),endState:nextEnd}}} as Shot;
  }
  const actionSlots = (card: Shot) => [card.timeline?.action, (card.shot?.videoDesign as Record<string,unknown> | undefined)?.action, card.visual?.action];
  const before = actionSlots(previous), after = actionSlots(shot);
  const edits = after.flatMap((value,i) => typeof value === 'string' && typeof before[i] === 'string' && value !== before[i] ? [i] : []);
  if (edits.length !== 1) return shot;
  const changed = edits[0], old = before[changed], action = after[changed] as string;
  const copy = (i: number) => i !== changed && before[i] === old && after[i] === old;
  const design = shot.shot?.videoDesign as Record<string,unknown> | undefined;
  return {...shot, ...(copy(0) && shot.timeline ? {timeline:{...shot.timeline,action}} : {}),
    ...(copy(1) ? {shot:{...shot.shot,videoDesign:{...design,action}}} : {}),
    ...(copy(2) ? {visual:{...shot.visual,action}} : {})} as Shot;
}

export function patchImageDrafts(shots: Shot[], scenes: Scene[], drafts: NonNullable<StoryboardApplyArgs['imagePromptDrafts']>, shotOwned = false) {
  const draftTargets = new Set<string>();
  for (const draft of drafts) {
    const {id,prompt} = draft;
    const at = shotIndex(shots, id, 'imagePromptDrafts');
    const shot = shots[at];
    const scene = scenes.find(scene=>scene.no===shot.scene);
    const opening = openingMark(shot);
    const shared = shotOwned && shotVideo().isGeneratedShot(scene,shot) &&
      ('role' in draft ? draft.role==='start' || draft.role==='shot_reference' :
        !!opening && opening===shot.visual?.guideFrames?.[draft.guideFrame-1]);
    const key = id + ':' + (shared ? 'shot_reference' : 'role' in draft ? draft.role : 'guide-' + draft.guideFrame);
    if (draftTargets.has(key)) throw new Error('imagePromptDrafts: duplicate frame ' + key);
    draftTargets.add(key);
    // Keep existing aliases in sync without creating extra drafts for a new frame.
    const visual = {...shot.visual};
    if (shared && visual.imagePromptDrafts) {
      visual.imagePromptDrafts = {...visual.imagePromptDrafts};
      for (const role of ['start','shot_reference'] as const)
        if (visual.imagePromptDrafts[role]!==undefined) visual.imagePromptDrafts[role]=prompt;
    }
    if ('guideFrame' in draft) {
      const guides = shot.visual?.guideFrames?.slice();
      const index = draft.guideFrame-1;
      if (!guides?.[index]) throw new Error('shot_image_guide_missing: ' + key);
      guides[index] = {...guides[index],prompt};
      shots[at] = {...shot, visual:{...visual,guideFrames:guides}};
      continue;
    }
    const {role} = draft;
    // A shot-video board plans no text for a picture it does not have.
    if (shotOwned && shotVideo().isUnownedPicture(scenes.find(scene => scene.no === shot.scene), shot, role)) throw new Error(sceneFrameRefusal(id));
    const members = shots.filter(member => member.scene === shot.scene);
    if ((role === 'scene_start' || role === 'scene_end' || role === 'shot_reference') &&
        (!scenes.some(scene => scene.no === shot.scene) ||
          (role === 'scene_start' && members[0] !== shot) || (role === 'scene_end' && members.at(-1) !== shot)))
      throw new Error('scene_image_scope: choose the shot that owns this scene frame');
    if (shared && opening?.prompt)
      visual.guideFrames=visual.guideFrames?.map(g=>g===opening ? {...g,prompt} : g);
    shots[at] = {...shot, visual:{...visual, imagePromptDrafts:{...visual.imagePromptDrafts, [role]:prompt}}};
  }
}

/** A shot-video board has no scene picture: each shot's start image opens its own call (shot-video.js). */
export const sceneFrameRefusal = (shotId: string) => 'shot_video_owner: on this board a scene has no opening or ending picture of its own and a generated shot has no end image. Draw the start image of ' + shotId +
  ' (role shot_reference), and a later composition of the same shot as one of its guide frames.';

type SceneRoute = NonNullable<Scene['render']>;

function acceptLegacyRoute(owner: Scene, input: SceneRoute, prior: Shot[], choices: Map<number, SceneRoute>) {
  const conflict = () => { throw new Error(`scene_render_conflict: change scene ${owner.no} with storyboard_scene or storyboard_apply.scenes[].render`); };
  const {mode, purpose, reason} = input;
  if (owner.render) {
    if (mode !== owner.render.mode || purpose !== undefined && purpose !== owner.render.purpose ||
        reason !== undefined && reason !== owner.render.reason) conflict();
    return;
  }
  let route: SceneRoute = {mode, ...(purpose && {purpose}), ...(reason && {reason})};
  const members = prior.filter(card => card.scene === owner.no && renderRouting().isDirectedCard(card));
  for (const existing of [choices.get(owner.no), ...members.map(card => card.shot?.render)]) {
    if (!existing?.mode) continue;
    if (existing.mode !== mode || existing.purpose && route.purpose && existing.purpose !== route.purpose ||
        existing.reason && route.reason && existing.reason !== route.reason) conflict();
    if (existing.purpose) route.purpose = existing.purpose;
    if (existing.reason) route.reason = existing.reason;
  }
  choices.set(owner.no, route);
}

/** Older patch clients carry the decision inside a shot. New decisions belong to
 * the scene. Untouched legacy scenes can keep their original mix of media. */
function resolveSceneRenderEdits(scenes: Scene[], shots: Shot[], previous: Shot[]): Scene[] {
  const byId = new Map(previous.map(card => [card.id, card]));
  const choices = new Map<number, NonNullable<Scene['render']>>();
  const owners = new Map(scenes.map(scene => [scene.no, scene]));
  shots.forEach((card, index) => {
    const input = card.shot?.render;
    const owner = card.scene && owners.get(card.scene);
    if (!owner || !input?.mode || !renderRouting().isDirectedCard(card)) return;
    const prior = (card.id ? byId.get(card.id) : previous[index])?.shot?.render;
    const {mode, purpose, reason} = input;
    if (prior && mode === prior.mode && purpose === prior.purpose && reason === prior.reason) return;
    acceptLegacyRoute(owner, {mode, purpose, reason}, previous, choices);
  });
  return choices.size ? scenes.map(scene => choices.has(scene.no) ? {...scene, render:choices.get(scene.no)} : scene) : scenes;
}

/** An edit of shots that were already directed. Everything that extends or replaces the direction keeps the story order. */
const editsSavedShots = (args: StoryboardApplyArgs, win: Board) => !!win.SCENES?.length && !!(args.shotsById?.length || args.shotPatches?.length) &&
  Object.entries(args).every(([key, value]) => value === undefined || ['path','draft','dryRun','expectedSha256','expectedBoardRevision','shotsById','shotPatches'].includes(key));

/** JSON merge patch (RFC 7396): objects merge, null deletes, anything else replaces. */
function mergePatch(base: unknown, patch: unknown): unknown {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out: Record<string, unknown> = base && typeof base === 'object' && !Array.isArray(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(patch)) if (value === null) delete out[key]; else out[key] = mergePatch(out[key], value);
  return out;
}

const draftEnvelope = {path:true,expectedSha256:true,expectedBoardRevision:true,draft:true,dryRun:true,
  patchFile:true,patchFileSha256:true} as const;
const fileChanges = storyboardApplySchema.omit({...draftEnvelope,assetSearch:true}).strict();

function expandDraft(args:StoryboardApplyArgs, file:string):StoryboardApplyArgs {
  const {patchFile,patchFileSha256,...outer} = args;
  if (!patchFile || !patchFileSha256 || !args.expectedSha256 ||
      Object.keys(args).some(key => !Object.hasOwn(draftEnvelope,key)))
    throw Error('patch_file_scope: supply patchFile, patchFileSha256 and expectedSha256 without inline edits');
  const target = join(dirname(file),storyboardApplySchema.shape.patchFile.unwrap().parse(patchFile));
  const limit = 2 * 1024 * 1024;
  const before = lstatSync(target);
  if (!before.isFile() || before.nlink !== 1 || before.size > limit) throw Error('patch_file_invalid');
  const fd = openSync(target,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let bytes:Buffer;
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.nlink !== 1 || info.dev !== before.dev || info.ino !== before.ino || info.size > limit)
      throw Error('patch_file_invalid');
    const buffer = Buffer.alloc(info.size+1);
    let offset = 0;
    while (offset < buffer.length) {
      const count = readSync(fd,buffer,offset,buffer.length-offset,null);
      if (!count) break;
      offset += count;
    }
    bytes = buffer.subarray(0,offset);
    if (offset !== info.size || createHash('sha256').update(bytes).digest('hex') !== patchFileSha256)
      throw Error('patch_file_changed: inspect the draft and supply its current digest');
  } finally { closeSync(fd); }
  const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  checkPatchKeys(data);
  const changes = fileChanges.parse(data);
  // Some legacy inline schemas strip unknown fields. Never silently lose a draft edit.
  function checkFields(input:unknown, parsed:unknown) {
    if (!input || typeof input !== 'object') return;
    for (const [field,value] of Object.entries(input)) {
      if (!parsed || typeof parsed !== 'object' || !Object.hasOwn(parsed,field))
        throw Error('patch_file_unknown_field: ' + field);
      checkFields(value,(parsed as Record<string,unknown>)[field]);
    }
  }
  checkFields(data,changes);
  if (!Object.keys(changes).length) throw Error('patch_file_empty');
  return {...outer,...changes};
}

function expandScenes(win:Board,patch:StoryboardApplyArgs) {
  const scenes = win.STRUCTURE?.scenes;
  if (!Array.isArray(scenes)) throw Error('scenePatches: expected saved scenes');
  const replacements = new Map<number,Scene>();
  if (patch.scenePatches) {
    if (patch.set || patch.structure) throw Error('scenePatches: omit set and structure');
    const used = new Set([...patch.scenes ?? [],...patch.sceneExits ?? []].map(scene => scene.no));
    for (const {no,patch:delta} of patch.scenePatches) {
      fieldsPatch.parse(delta);
      if (used.has(no) || patch.removeScenes?.includes(no) || scenes.filter(s => s.no === no).length !== 1)
        throw Error('scenePatches: expected one surviving scene and one edit for ' + no);
      used.add(no);
      const old = scenes.find(s => s.no === no)!;
      const allowed = ['place','time','timeCue','summary','event','charge','turn','out','locationId','directionDefaults',
        'pictureBeats','exitTransition','videoDirection','render'];
      if (Object.keys(delta).some(key => !allowed.includes(key)) || delta.exitTransition === null || delta.render === null)
        throw Error('scenePatches: edit authored fields only. Use scenes with render:null to clear a route');
      const merged = mergePatch(old,delta) as Scene;
      sceneSchema.parse(merged);
      for (const field of ['sourceVideoPath','motionReferencePaths','promptDrafts','keyframes','audio','continuation'] as const)
        if (!isDeepStrictEqual(old.videoDirection?.[field],merged.videoDirection?.[field]))
          throw Error('scenePatches: preserve videoDirection.' + field);
      replacements.set(no,merged);
    }
  }
  return replacements;
}

function expandSheets(win:Board,args:StoryboardApplyArgs) {
  if (args.globals && Object.hasOwn(args.globals,'SB_DOC') || args.propSheet)
    throw Error('sheetPatches: omit SB_DOC and propSheet replacements');
  const doc = {...win.SB_DOC as Record<string,unknown>};
  const seen = new Set<string>();
  for (const {collection,id,patch} of args.sheetPatches!) {
    fieldsPatch.parse(patch);
    const key = collection + '/' + id;
    if (seen.has(key)) throw Error('sheetPatches: duplicate ' + key);
    seen.add(key);
    // Keep identity, generated panels, review evidence, site pins and ledger records with their owners.
    const allowed = ['name','description','summary','layout','lighting','invariants','appearance','notes','tracking'];
    if (Object.keys(patch).some(k => !allowed.includes(k))) throw Error('sheetPatches: edit authored fields only on ' + key);
    const rows = doc[collection];
    if (!Array.isArray(rows) || rows.filter(row => row?.id === id).length !== 1)
      throw Error('sheetPatches: expected one existing array entry for ' + key);
    doc[collection] = rows.map(row => row?.id === id ? mergePatch(row,patch) : row);
  }
  return globalsSchema.parse({...args.globals,SB_DOC:doc});
}

/** A finding named by shot ID and scene number, so an insert does not turn an old finding into a new one. */
const findingKey = (board: Board, f: Finding) => {
  const shot = board.SCENES?.[Number(/^shot (\d+)$/.exec(f.where)?.[1]) - 1] ?? board.SCENES?.find(card => card.id === f.where);
  // A schema finding opens with its field path. It is the same finding only while the refused value is the same.
  const path = /^(?:\w+\.)*\w+(?=: )/.exec(f.what)?.[0];
  const value = path?.split('.').reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined | null)?.[key], shot ?? board.STRUCTURE);
  // A speech finding names the source sentence, not the words it refused.
  const sceneNo = Number(/^(?:scene |S#)(\d+)$/.exec(f.where)?.[1]);
  const spoken = /_speech_|_speakers$/.test(f.code ?? '') ? (shot ? [shot] : (board.SCENES ?? []).filter(card => card.scene === sceneNo))
    .flatMap(card => (card.narration ?? []).map(line => f.code!.endsWith('_speakers') ? line.speaker : [line.speaker, line.tts])) : [];
  const words = f.what.replace(/\bscenes\.(\d+)/g, (all, n) => 'S#' + (board.STRUCTURE?.scenes?.[Number(n)]?.no ?? n));
  return JSON.stringify([f.code ?? '', f.momentId ?? '', shot?.id ?? f.where, words, sameShape(value) ?? '', spoken]);
};

export function applyPatch(win: Board, patch: StoryboardApplyArgs, opts: { sceneEdits?:Map<number,Scene>; prior?: Map<string, number[]>; keptHosts?: Set<string>; imageEdit?: ImageEdit; adoptingShot?: string; outline?: boolean; requireSceneExits?: boolean; cliches?: boolean; creating?: boolean; referenceDirectory?: string; carriedTimelines?: Set<string> } = {}): { win: Board; findings: Finding[]; synced: number } {
/** Apply a patch in memory — the pure half of storyboard_apply, so a test or an API handler can run it without a file. */
  const next: Board = { ...win };
  if (patch.globals) for (const [k, v] of Object.entries(patch.globals)) {
    if (k === 'SCENES' || k === 'STRUCTURE') throw new Error(`set ${k} through the dedicated fields, not globals`);
    // story_cliche owns the cliché record: it checks the episode's type and the user's pick before an applied
    // use is written. A patch that carries the block unchanged (a board written back whole) passes.
    if (k === 'CLICHES' && !opts.cliches && sameShape(v) !== sameShape(win.CLICHES))
      throw new Error('cliche_record: window.CLICHES is written by story_cliche, which checks the episode type and the user\'s pick — storyboard_apply globals cannot change it');
    if (k === 'STORY' && v && typeof v === 'object' && 'titlePlan' in v) {
      const plan = titlePlanSchema.parse(v.titlePlan);
      const episodeSlug = basename(dirname(dirname(scenesPath(patch.path))));
      const numbered = /^ep(-l)?(\d+)(?:[-_]|$)/i.exec(episodeSlug);
      if (numbered?.[1]) plan.episodePrefix ??= 'EP-L';
      if (numbered && (Number(numbered[2]) !== plan.episodeNumber || (numbered[1] && plan.episodePrefix !== 'EP-L')))
        throw new Error(`episode_number_mismatch: ${episodeSlug} cannot use ${plan.episodePrefix ?? 'EP'}${plan.episodeNumber}`);
      next[k] = { ...v, titlePlan: plan };
    } else next[k] = v;
  }
  // Only an adopted edit adds to the image history. A document read before that edit cannot take it back.
  const edits = [...(win.SB_DOC as { imageEdits?: ImageEdit[] } | undefined)?.imageEdits ?? [], ...(opts.imageEdit ? [opts.imageEdit] : [])];
  if (opts.imageEdit || next.SB_DOC !== win.SB_DOC) {
    const { imageEdits: _sent, ...doc } = (next.SB_DOC ?? {}) as Record<string, unknown>;
    next.SB_DOC = edits.length ? { ...doc, imageEdits: edits } : doc;
  }
  // Carry the board's authoring version through a globals.STORY replacement. Earlier files remain opt-in.
  const previousStory = win.STORY as { audienceSoundVersion?: number } | undefined;
  if ((opts.creating ?? Object.keys(win).length === 0) || previousStory?.audienceSoundVersion === 1)
    next.STORY = { ...next.STORY as object, audienceSoundVersion: 1 };
  // PRODUCTION.clicheUse is the channel's saved choice as the board's episode snapshot took it. It decides whether
  // story_cliche applies without a pick, so a PRODUCTION patch keeps the value the board has and says so.
  let clicheChoiceKept: Finding | undefined;
  // A board being created takes the handoff it is given; there is no earlier value to keep.
  if (patch.globals && Object.hasOwn(patch.globals, 'PRODUCTION') && !opts.cliches && Object.keys(win).length) {
    const before = (win.PRODUCTION as { clicheUse?: unknown } | undefined)?.clicheUse;
    const production = next.PRODUCTION;
    if (production && typeof production === 'object' && !Array.isArray(production) && (production as { clicheUse?: unknown }).clicheUse !== before) {
      const { clicheUse: _dropped, ...rest } = production as Record<string, unknown>;
      next.PRODUCTION = before === undefined ? rest : { ...rest, clicheUse: before };
      clicheChoiceKept = { level: 'warn', code: 'cliche_choice_kept', where: 'PRODUCTION',
        what: `cliche_choice_kept: PRODUCTION.clicheUse stays ${before === undefined ? 'unset' : JSON.stringify(before)} — it is the channel's saved choice as this board's episode took it; when the user states a new one, save it with project_manage update (production.clicheUse)` };
    }
  }
  // A type change for one episode is the user's to ask for and stays possible (model-settings.md). When it changes
  // whether clichés apply without a pick, the write says so.
  let clicheModeChanged: Finding | undefined;
  if (patch.globals && Object.hasOwn(patch.globals, 'PRODUCTION') && !opts.cliches && Object.keys(win).length) {
    try {
      const was = cliches().mode(win.PRODUCTION), now = cliches().mode(next.PRODUCTION);
      const does = { apply: 'applies clichés by default', offer: 'only recommends clichés', off: 'applies no cliché unless the user asks' };
      if (was.mode !== now.mode) clicheModeChanged = { level: 'warn', code: 'cliche_mode_changed', where: 'PRODUCTION',
        what: `cliche_mode_changed: this episode now ${does[now.mode]} (${now.why}; before: ${was.why}) — a type change for one episode follows the user's request and is recorded under PRODUCTION.modelSettings.overrides` };
    } catch { /* a cliché module that cannot load leaves the patch without this note */ }
  }
  const boardMotionTheme = (next.THEME as Record<string, unknown> | undefined)?.motionGraphicTheme;
  if (boardMotionTheme) motionThemeContract().resolveTheme({ type: 'process', style: { theme: boardMotionTheme } });
  if (patch.propSheet) next.SB_DOC = { ...(next.SB_DOC as Record<string, unknown> ?? {}),
    props: patch.propSheet.props, propContinuity: patch.propSheet.continuity };
  if (patch.set) { if (patch.set.structure) next.STRUCTURE = patch.set.structure; next.SCENES = patch.set.shots.slice(); }
  if (patch.structure) next.STRUCTURE = patch.structure;

  const st: Structure = next.STRUCTURE ?? { version: STRUCTURE_VERSION, sequences: [], scenes: [] };
  if (!Array.isArray(st.sequences) || !Array.isArray(st.scenes) || st.scenes.some((sc) => !sc || typeof sc !== 'object')
      || st.sequences.some((q) => !q || typeof q !== 'object' || !Array.isArray(q.scenes)))
    return { win: next, findings: [{ level: 'bad', where: 'structure', what: 'STRUCTURE.sequences and STRUCTURE.scenes are arrays of objects — this board was hand-edited into a shape the tools cannot patch; rewrite it with `set`' }], synced: 0 };
  let sequences = st.sequences.slice();
  let scenes = st.scenes.slice();
  if (patch.scenePatches) {
    const replacements = opts.sceneEdits ?? expandScenes(win,patch);
    // Merge patches already carry every surviving field. Ordinary upsert would restore deleted fields.
    scenes = scenes.map(scene=>replacements.get(scene.no) ?? scene);
  }
  if (patch.sequences) sequences = mergeSequences(sequences,patch.sequences);
  // story_music owns a scene's music decision: a scene replaced here without one keeps the decision
  // it had, so editing a scene's text does not silently send it back to undecided.
  if (patch.scenes) scenes = upsertBy(scenes, patch.scenes.map((change) => {
    const old = scenes.find(existing => existing.no === change.no);
    const {render, ...fields} = change;
    if (render === null) {
      if (!old) throw new Error('Unknown scene ' + change.no);
      const {render: previousRender, ...kept} = old;
      return {...kept, ...fields};
    }
    let scene: Scene = render ? {...fields, render} : fields;
    // A patch that names only the scene's route or its audience-sound decision changes that field
    // on the directed scene; every other patch replaces the scene.
    if (old && (scene.render || scene.audienceSound) && Object.keys(scene).every(key => ['no', 'render', 'audienceSound'].includes(key)))
      return {...old, ...scene};
    if (!scene.render && old?.render) scene = {...scene, render:old.render};
    if (scene.referenceSplitFrom === undefined && old?.referenceSplitFrom) scene = {...scene, referenceSplitFrom:old.referenceSplitFrom};
    if (!scene.actionSpec && old?.actionSpec) scene = {...scene,actionSpec:old.actionSpec};
    if (scene.pictureBeats === undefined && old?.pictureBeats) scene = {...scene, pictureBeats:old.pictureBeats};
    if (scene.frames === undefined && old?.frames) scene = {...scene,frames:old.frames};
    if (scene.speakerReferences === undefined && old?.speakerReferences) scene = {...scene,speakerReferences:old.speakerReferences};
    if (scene.speakers === undefined && old?.speakers) scene = {...scene, speakers:old.speakers};
    const kept = old?.music;
    return kept && !('music' in scene) ? { ...scene, music: kept } : scene;
  }), 'no');
  const changedExits = new Set<number>();
  for (const {no, exitTransition} of patch.sceneExits ?? []) {
    const index = scenes.findIndex(scene => scene.no === no);
    if (index < 0 || patch.removeScenes?.includes(no)) throw new Error('sceneExits: no surviving scene ' + no);
    if (changedExits.has(no)) throw new Error('sceneExits: duplicate scene ' + no);
    changedExits.add(no);
    scenes[index] = {...scenes[index], exitTransition};
  }
  const tracked = (next.STORY as { audienceSoundVersion?: number } | undefined)?.audienceSoundVersion === 1;
  const oldScenes = Array.isArray(win.STRUCTURE?.scenes) ? win.STRUCTURE.scenes : [];
  const priorDecisions = new Map(oldScenes.filter(scene => scene?.audienceSound).map(scene => [scene.no, scene.audienceSound]));
  scenes = scenes.map(scene => {
    const previous = oldScenes.find(old => old.no === scene.no);
    if (!scene.exitTransition && !previous && opts.requireSceneExits)
      throw new Error('scene_exit_required: set exitTransition on new scene ' + scene.no);
    if (!scene.exitTransition && previous?.exitTransition && !opts.outline)
      scene = {...scene, exitTransition:previous.exitTransition};
    if (scene.audienceSound) return scene;
    const audienceSound = priorDecisions.get(scene.no) ?? (tracked ? { decision: 'undecided' as const } : undefined);
    return audienceSound ? { ...scene, audienceSound } : scene;
  });
  if (patch.removeScenes) {
    const drop = new Set(patch.removeScenes);
    scenes = scenes.filter((sc) => !drop.has(sc.no));
    sequences = sequences.map((q) => ({ ...q, scenes: q.scenes.filter((no) => !drop.has(no)) }));
  }
  if (patch.removeSequences) {
    const drop = new Set(patch.removeSequences);
    sequences = sequences.filter((q) => !drop.has(q.id));
  }
  if (patch.sequences || patch.scenes || patch.removeScenes || patch.removeSequences || next.STRUCTURE)
    next.STRUCTURE = { version: (next.STORY as {kind?:string})?.kind!=='evidence' && sequences.some(hasSequencePlan) ? 'structure-v2' : st.version ?? STRUCTURE_VERSION, ...(st.nextShotId === undefined ? {} : { nextShotId: st.nextShotId }), sequences, scenes };  // an older version is kept so check() reports it, never silently upgraded

  let shots: Shot[] = Array.isArray(next.SCENES) ? next.SCENES.slice() : [];
  // Shots are addressed either by position (shots · insertShots.after · removeShots) or by id
  // (shotsById · insertShots.afterId · removeShotIds, R7) — never both in one patch: a position
  // read before an id-resolved remove is a different shot after it.
  const byPosition = Boolean(patch.shots || patch.removeShots || patch.insertShots?.some((e) => e.after !== undefined));
  const byId = Boolean(patch.shotsById || patch.removeShotIds || patch.insertShots?.some((e) => e.afterId !== undefined));
  if (byPosition && byId) throw new Error('address shots by position (shots · after · removeShots) or by id (shotsById · afterId · removeShotIds) in one patch, not both');
  if (patch.shotsById) for (const { id, shot } of patch.shotsById) {
    const index = shotIndex(shots, id, 'shotsById');
    if (shot.id !== undefined && shot.id !== id) throw new Error(`shotsById ${id}: the shot carries a different id (${shot.id}) — an id is not renamed through an upsert`);
    shots[index] = { id, ...shot };
  }
  if (patch.shots) for (const { no, shot } of patch.shots.slice().sort((a, b) => a.no - b.no)) {
    if (no > shots.length + 1) throw new Error(`shot ${no}: the board has ${shots.length} shots — no = ${shots.length + 1} appends`);
    const current = shots[no - 1];
    if (shotComposition().composed(win) && current?.id && shot.id && current.id !== shot.id)
      throw new Error('shot_id_changed: keep the shot ID when updating a camera run by position.');
    shots[no - 1] = shot.id === undefined && current?.id !== undefined ? { id: current.id, ...shot } : shot;
  }
  const beforeReorder = shots.slice();
  if (patch.removeShots) {
    const drop = new Set(patch.removeShots);
    for (const no of drop) if (no > shots.length) throw new Error(`removeShots: there is no shot ${no}`);
    shots = shots.filter((_, i) => !drop.has(i + 1));
  }
  if (patch.removeShotIds) {
    const drop = new Set(patch.removeShotIds.map((id) => shotIndex(shots, id, 'removeShotIds')));
    shots = shots.filter((_, i) => !drop.has(i));
  }
  if (patch.insertShots) {
    // afterId resolves against the board after the removes, like a position does.
    const resolved = patch.insertShots.map((e) => ({
      after: e.after !== undefined ? e.after : shotIndex(shots, e.afterId as string, 'insertShots.afterId') + 1,
      shots: e.shots,
    }));
    // Highest position first, so earlier inserts don't shift later ones.
    const inserts = resolved.sort((a, b) => b.after - a.after);
    for (const { after, shots: add } of inserts) {
      if (after > shots.length) throw new Error(`insertShots: after ${after} is past the last shot (${shots.length})`);
      shots.splice(after, 0, ...add);
    }
  }
  // Existing references name pre-reorder shots. Inserted records use final positions.
  const finalOrder = shots.slice();
  // Any reorder — by position or by id (R7) — has to walk the references; a removeShotIds-only
  // patch used to skip this and leave matchShot pointing at the wrong position (review P2).
  const reordered = Boolean(patch.removeShots || patch.removeShotIds || patch.insertShots);
  for (const source of reordered ? finalOrder : []) {
    if (!beforeReorder.includes(source)) continue;
    const e = source.shot?.eyeline;
    if (e && typeof e.matchShot === 'number') {
      const target = beforeReorder[e.matchShot - 1];
      const index = finalOrder.indexOf(target);
      if (index < 0) throw new Error('eyeline.matchShot target was removed or missing; update the relation in the same patch');
      const position = finalOrder.indexOf(source);
      shots[position] = { ...source, shot: { ...source.shot, eyeline: { ...e, matchShot: index + 1 } } };
    }
  }
  const clearedRoutes = new Map((patch.scenes ?? []).filter(sc => sc.render === null)
    .map(sc => [sc.no, win.STRUCTURE?.scenes?.find(old => old.no === sc.no)?.render?.mode]));
  if (clearedRoutes.size) shots = shots.map(card => {
    const mode = card.scene && clearedRoutes.get(card.scene);
    return mode && card.shot?.render?.mode === mode ? renderRouting().withSceneRender(card, {}, true) : card;
  });
  scenes = resolveSceneRenderEdits(scenes, shots, win.SCENES ?? []);
  if (next.STRUCTURE) next.STRUCTURE = {...next.STRUCTURE, scenes};
  shots = sceneRenderShots({...next, SCENES:shots});
  const transitionTargets = new Set<number>();
  patchImageDrafts(shots, scenes, patch.imagePromptDrafts ?? [], shotVideo().isShotVideo(next));
  for (const change of patch.transitions ?? []) {
    const source = shots[change.no - 1];
    if (!source) throw new Error(`transitions: there is no shot ${change.no}`);
    if (transitionTargets.has(change.no)) throw new Error(`transitions: duplicate shot ${change.no}`);
    transitionTargets.add(change.no);
    applyTransition(shots, change.no - 1, change, scenes, shotVideo().isShotVideo(next));
  }
  const originalShots = Array.isArray(win.SCENES) ? win.SCENES : [];
  const numericId = (shot: Shot): number => typeof shot.id === 'string' && /^s\d{4,}$/.test(shot.id) ? Number(shot.id.slice(1)) : 0;
  const priorCounter = win.STRUCTURE && Number.isInteger(win.STRUCTURE.nextShotId) ? win.STRUCTURE.nextShotId : undefined;
  const requestedCounter = Number.isInteger(st.nextShotId) ? st.nextShotId : undefined;
  let nextShotId = Math.max(
    priorCounter ?? 0,
    requestedCounter ?? 0,
    ...shots.map(numericId).map((id) => id + 1),
    ...(priorCounter === undefined && requestedCounter === undefined
      ? [Math.max(originalShots.length, ...originalShots.map(numericId)) + 1]
      : []),
    1,
  );
  shots = shots.map((shot) => {
    if (shot.id !== undefined) return shot;
    const id = `s${String(nextShotId).padStart(4, '0')}`;
    nextShotId += 1;
    return { id, ...shot };
  });
  if (next.STRUCTURE) next.STRUCTURE = { ...next.STRUCTURE, nextShotId };
  const referenceNotes: Finding[] = [];
  if (patch.set || patch.shots || patch.shotsById || reordered) {
    const positionOfOriginal = (index: number) => {
      const old = originalShots[index];
      if (!old) return -1;
      if (old.id) {
        const matches = shots.flatMap((shot, i) => shot.id === old.id ? [i] : []);
        return matches.length === 1 && originalShots.filter(shot => shot.id === old.id).length === 1 ? matches[0] : -1;
      }
      if (!patch.set) return finalOrder.indexOf(beforeReorder[index]);
      // A full replacement can contain copies of legacy cards without ids. An exact unique copy is still identifiable.
      const retained = finalOrder.indexOf(old);
      if (retained >= 0 && finalOrder.lastIndexOf(old) === retained) return retained;
      const shape = sameShape(old), matches = finalOrder.flatMap((shot, i) => sameShape(shot) === shape ? [i] : []);
      return matches.length === 1 && originalShots.filter(shot => sameShape(shot) === shape).length === 1 ? matches[0] : -1;
    };
    const inserted = new Set(patch.insertShots?.flatMap(entry => entry.shots));
    const upserted = new Set([
      ...(patch.shots ?? []).map(({no}) => beforeReorder[no - 1]),
      ...(patch.shotsById ?? []).filter(({id}) => !opts.keptHosts?.has(id)).map(({id}) => beforeReorder.find(shot => shot.id === id)),
    ]);
    originalShots.forEach((old, index) => {
      if (old.type !== 'broll' || old.after === undefined) return;
      const at = positionOfOriginal(index), splice = shots[at];
      if (splice?.type !== 'broll' || inserted.has(finalOrder[at]) || splice.after !== old.after) return;
      // An existing splice names its original main card. A new or explicitly changed splice uses final positions.
      const host = positionOfOriginal(old.after);
      if (!shots[host] || ['broll','outro'].includes(shots[host].type)) {
        // After removing the old host, a shot upsert can explicitly select the new occupant of the same slot.
        const replacement = shots[old.after];
        if (upserted.has(finalOrder[at]) && replacement && !['broll','outro'].includes(replacement.type)) return;
        referenceNotes.push({level:'bad', code:'broll_host_missing', where:String(splice.id),
          what:'broll_host_missing: the main shot for this insert was removed or became ambiguous. Set its new after position or remove the insert in this edit.'});
        const {after: _after, ...unattached} = splice;
        shots[at] = unattached;
      } else if (splice.after !== host) shots[at] = {...splice, after:host};
    });
    referenceNotes.push(...remapStoryReferences(next, win, shots, positionOfOriginal, opts.carriedTimelines));
  }
  // A shot's transition is the join from the shot before it. When an insert, remove or move gives
  // it a different predecessor, the stored join describes a cut that no longer exists: clear it.
  const joinNotes: Finding[] = [];
  const previousOf = (list: Shot[]) => new Map(list.map((shot, i) => [shot.id, i ? list[i - 1].id : undefined]));
  const before = previousOf(originalShots), after = previousOf(shots);
  const priorById = new Map(originalShots.map((shot) => [shot.id, shot]));
  shots = shots.map((shot, i) => {
    const prior = priorById.get(shot.id);
    if (!prior || before.get(shot.id) === after.get(shot.id)) return shot;
    if (shot.transitionCue && shot.transitionCue === prior.transitionCue) {
      const {transitionCue: _oldCue, ...rest} = shot;
      shot = rest;
      joinNotes.push({level:'warn', where:String(shot.id), what:'The previous shot changed. Revisit this incoming model cue.'});
    }
    if (!shot.transition || transitionTargets.has(i + 1) || shot.transition !== prior.transition) return shot;
    const { transition, edit: oldEdit, ...rest } = shot;
    const { reason: _reason, continuity: _continuity, transitionSeconds: _seconds, ...edit } = (oldEdit as Record<string, unknown> | undefined) ?? {};
    joinNotes.push({ level: 'warn', where: String(shot.id), what: `the shot before it changed, so its join (${transition}) was cleared — set it again with shot_icons next on the shot that now precedes it` });
    return (Object.keys(edit).length ? { ...rest, edit } : rest) as Shot;
  });
  // A line sent back with its keys in another order is the saved line. Its speech revision hashes that order.
  shots = shots.map(shot => {
    const saved = priorById.get(shot.id)?.narration;
    return Array.isArray(shot.narration) && Array.isArray(saved) ? { ...shot, narration: shot.narration.map(line => saved.find(old => sameShape(old) === sameShape(line)) ?? line) } : shot;
  });
  shots = shots.map((shot, i) => syncCopiedShotAttributes(priorById.get(shot.id) ?? (!originalShots[i]?.id ? originalShots[i] : undefined), shot));
  next.SCENES = shots.map((shot) => shot.shot?.motionGraphic && (shot.shot.motionGraphic.style.theme || (next.THEME as Record<string, unknown> | undefined)?.motionGraphicTheme) ? motionThemeContract().applyTheme({ ...shot }, (next.THEME as Record<string, unknown> | undefined)?.motionGraphicTheme) : { ...shot });  // sync() writes sceneSlug/sequence — never into the caller's objects

  // Opening an old board or saving unrelated changes preserves its historical text.
  function archivedPrompts(shot?: Shot) {
    const vis = shot?.visual as {prompt?: unknown;slide?: {shots?: {group?:number; prompt?:unknown}[]};video?: {prompt?: unknown;speechBinding?: {videoPrompt?: unknown}};clip?: {prompt?: unknown}} | undefined;
    return [vis?.prompt, vis?.video?.prompt, vis?.clip?.prompt, vis?.video?.speechBinding?.videoPrompt,
      ...((Array.isArray(vis?.slide?.shots) ? vis.slide.shots : []).map(part => part?.prompt))];
  }
  for (const [index, shot] of next.SCENES.entries()) {
    const original = priorById.get(shot.id) ?? (!originalShots[index]?.id ? originalShots[index] : undefined);
    if (shot.transition && shot.transition !== original?.transition) {
      const previous = next.SCENES[index - 1];
      const scope = contract().joinOwner(scenes.find(scene => scene.no === shot.scene), previous, shot);
      if (scope === 'opening') throw new Error('The opening shot of a generated take has no incoming edit');
      if (scope === 'model') throw new Error(shotVideo().isShotVideo(next) ? SHOT_VIDEO_INNER_JOIN : 'Use transitionCue on the incoming generated shot');
      if (scope === 'part') throw new Error('Set entryTransition on the incoming scene part');
      if (scope === 'scene' && (original || scenes.find(row => row.no === previous.scene)?.exitTransition)) throw new Error('Use sceneExits to edit the outgoing scene');
    }
    const plan = shot.shot;
    const scene = scenes.find(row => row.no === shot.scene);
    const mode = scene?.render?.mode ?? plan?.render?.mode;
    if (scene && (!mode || mode === 'generated_video') && !['broll','outro'].includes(shot.type)) {
      const guides = shot.visual?.guideFrames ?? [];
      const previous = original?.visual?.guideFrames ?? [];
      const roles = (rows: typeof guides) => rows.map(row => [row.cameraAnchor, row.triggers]);
      if (!shotComposition().composed(next) && guides.length && JSON.stringify(roles(guides)) !== JSON.stringify(roles(previous))) {
        const [opening, ...rest] = guides;
        if (!opening.triggers.includes('opening') || rest.some(row => row.triggers.includes('opening') || !['via','end'].includes(row.cameraAnchor ?? '')))
          throw new Error('shot_opening_image: plan one opening per shot. Write continuous action and its result in shot_prompt. Put a cut on its own card. Reserve additional guides for a continuous camera move.');
        if (rest.length && opening.cameraAnchor !== 'start')
          throw new Error('shot_opening_image: mark the moving shot opening as its camera start.');
      }
    }
    if (plan?.size && plan.size !== original?.shot?.size && V.SIZES.includes(plan.size) && !V.SCALES.includes(plan.size))
      throw new Error('shot_size: use a physical scale for size and set viewpoint, arrangement and cutRole independently');
    if (plan?.angle === 'over' && original?.shot?.angle !== 'over')
      throw new Error('shot_angle: set an over-the-shoulder viewpoint with view.mode');
    // A dialogue or timing edit must not force a rewrite of historical framing labels.
    const targetKey = (card?: Shot) => JSON.stringify([card?.shot?.depth?.mode,card?.shot?.depth?.focus,card?.shot?.depth?.planes,
      card?.shot?.depth?.focusId,card?.shot?.depth?.planeIds,
      card?.visual?.guideFrames?.flatMap(g=>g.imageDirection?.focus === undefined ? [] : [g.imageDirection.focus]) ?? [],
      card?.shot?.techniques?.filter(t=>t.id==='camera.rack-focus').map(t=>[t.from,t.to]) ?? []]);
    if (targetKey(shot) !== targetKey(original)) {
      const errors = contract().shotDepthErrors(shot);
      if (errors.length) throw new Error('shot_depth_invalid: '+shot.id+' '+errors.join('. '));
    }
    if (plan?.depth?.sound && plan.depth.sound !== original?.shot?.depth?.sound) {
      const { sound, ...depth } = plan.depth;
      shot.sound = { ...shot.sound, perspective: shot.sound?.perspective ?? sound };
      shot.shot = { ...plan, depth };
    }
    const old = archivedPrompts(original);
    if (archivedPrompts(shot).some((value,index) => value && value !== old[index]))
      throw new Error('video_prompt_deferred: save shot attributes here; video_plan compiles the prompt when video is requested');
  }
  for (const scene of next.STRUCTURE?.scenes ?? []) {
    const previous = win.STRUCTURE?.scenes.find(old => old.no === scene.no);
    assertArchivedSceneDrafts(scene.videoDirection?.promptDrafts, previous?.videoDirection?.promptDrafts, win);

  }
  const findings: Finding[] = [...referenceNotes, ...joinNotes, ...editImpact(win, next), ...(clicheChoiceKept ? [clicheChoiceKept] : []), ...(clicheModeChanged ? [clicheModeChanged] : [])];
  // A shot-video board has no scene-owned camera: raising one drops sceneCameraVersion with the scene's camera rows.
  const shotOwned = shotVideo().isShotVideo(next);
  const nextVersion = (next.STORY as {shotVideoVersion?:number})?.shotVideoVersion;
  const oldVersion = (win.STORY as {shotVideoVersion?:number})?.shotVideoVersion;
  if (nextVersion === 2 && oldVersion !== 2 && (!opts.outline || originalShots.some(c => !['outro','broll'].includes(c.type))))
    findings.push({level:'bad',code:'shot_video_raise_unsupported',where:'STORY',
      what:'shot_video_raise_unsupported: use storyboard_scene with shotVideoVersion 2 and scenes [] before any shots or jobs.'});
  if (nextVersion !== undefined && !shotOwned || oldVersion !== undefined && ![1,2].includes(oldVersion) ||
      oldVersion === 2 && nextVersion !== 2 || !shotComposition().composed(next) && shots.some(c => c.moments || c.boundaryBefore))
    findings.push({level:'bad',code:'shot_video_version',where:'STORY',what:'Use shotVideoVersion 2 for camera runs with acting moments. Never lower or guess the version.'});
  if (!shotOwned && (sceneCameraVersion(next) < sceneCameraVersion(win) || sceneCameraVersion(next) !== sceneCameraVersion(win) && ![1,2].includes(sceneCameraVersion(next))))
    findings.push({level:'bad', code:'scene_camera_version', where:'STORY', what:'Keep sceneCameraVersion on a board with scene-owned camera moves.'});
  if (shotVideo().isShotVideo(win) && !shotOwned)
    findings.push({level:'bad', code:'shot_video_version', where:'STORY', what:'Keep shotVideoVersion on a board that generates one shot per call.'});
  if (shotOwned && (next.STORY as {sceneCameraVersion?:unknown} | undefined)?.sceneCameraVersion !== undefined)
    findings.push({level:'bad', code:'shot_video_version', where:'STORY', what:'A shot-video board has no sceneCameraVersion: each shot states its own camera work.'});
  if (shotOwned) for (const scene of next.STRUCTURE?.scenes ?? []) {
    const fields = shotVideo().sceneCallFields(scene);
    if (fields.length) findings.push({level:'bad', code:'shot_video_owner', where:'S#' + scene.no,
      what:'shot_video_owner: scene ' + scene.no + ' carries ' + fields.join(', ') + ' for one whole-scene call. On this board each shot is its own call: ' +
        'set its length with story_shot duration, its camera work with shot_icons move and its opening state, action and closing state with shot_prompt.'});
  } else {
    const before = new Map((win.SCENES ?? []).map(card => [card.id, card]));
    for (const shot of next.SCENES ?? []) if (shot.shot?.cameraWork && !before.get(shot.id)?.shot?.cameraWork)
      findings.push({level:'bad', code:'shot_camera_work', where:String(shot.id),
        what:'shot_camera_work: ' + shot.id + ' states its own camera work, which belongs to a shot-video board. Raise this board with story_scene shotVideoVersion: 1, or direct the move in the scene\'s cameraMoves.'});
  }
  if ((win.STORY as {actionPolicyVersion?:number})?.actionPolicyVersion === 1 && (next.STORY as {actionPolicyVersion?:number})?.actionPolicyVersion !== 1)
    findings.push({level:'bad', code:'action_policy_version', where:'STORY', what:'Keep the independent action policy on this board.'});
  if ((win.STORY as {actionDecisionVersion?:number})?.actionDecisionVersion === 1 && (next.STORY as {actionDecisionVersion?:number})?.actionDecisionVersion !== 1)
    findings.push({level:'bad', code:'action_decision_version', where:'STORY', what:'Keep actionDecisionVersion on a board whose scenes state their stagedAction decision.'});
  // Reasoned holds, micro moves and unset beats change what an unlisted beat means, so a board opts in once.
  if (sceneCameraVersion(next) < 2) for (const scene of next.STRUCTURE?.scenes ?? []) {
    const previous = win.STRUCTURE?.scenes.find(old => old.no === scene.no);
    if (usesCameraStates(scene) && JSON.stringify(scene.directionDefaults) !== JSON.stringify(previous?.directionDefaults))
      findings.push({level:'bad', code:'scene_camera_version', where:'S#' + scene.no,
        what:'cameraHolds, cameraRest and micro moves need sceneCameraVersion 2. Pass sceneCameraVersion: 2 to storyboard_scene with this scene to raise the board.'});
  }
  if ((win.STORY as {shotBoundaryVersion?:number})?.shotBoundaryVersion === 1 && (next.STORY as {shotBoundaryVersion?:number})?.shotBoundaryVersion !== 1)
    findings.push({level:'bad', code:'shot_boundary_version', where:'STORY', what:'Keep shotBoundaryVersion on a board with required shot openings.'});
  if ((win.STORY as {wholeSetVersion?:number})?.wholeSetVersion === 1 && (next.STORY as {wholeSetVersion?:number})?.wholeSetVersion !== 1)
    findings.push({level:'bad',code:'whole_set_required',where:'STORY',what:'Keep wholeSetVersion on boards that require complete physical sets.'});
  if ((win.STORY as {scenePlaceVersion?:number})?.scenePlaceVersion === 1 && (next.STORY as {scenePlaceVersion?:number})?.scenePlaceVersion !== 1)
    findings.push({level:'bad', code:'scene_place_version', where:'STORY', what:'Keep scenePlaceVersion on a board written with per-shot filming locations.'});
  // A write refuses what it introduces. A finding the saved board already had stays visible as a warning, unless this write made it larger.
  const held = new Map([...opts.prior ?? []].map(([key, sizes]) => [key, [...sizes]]));
  // Two cards under one ID stay refused: an edit by ID cannot tell which one it changes.
  const relax = () => { for (const f of findings) if (f.level === 'bad' && !f.what.startsWith('id: duplicate')) {
    const sizes = held.get(findingKey(next, f)) ?? [], at = sizes.findIndex(size => (f.seconds ?? 0) <= size);
    if (at >= 0) { sizes.splice(at, 1); f.level = 'warn'; }
  } };
  if (!shots.length && !opts.outline) findings.push({ level: 'bad', where: 'board', what: 'the board has no shots' });
  if ((win.STORY as { authoring?: unknown } | undefined)?.authoring === 'story-first' && (next.STORY as { authoring?: unknown } | undefined)?.authoring !== 'story-first')
    findings.push({ level: 'bad', where: 'STORY', what: 'story_order: STORY.authoring "story-first" stays on a board started with story_sequence' });
  findings.push(...validateShots(shots));
  // speech_manage addresses a line by its ID and refuses the whole board once two lines share one.
  const lineIds = new Set<string>();
  for (const shot of shots) for (const { id } of shot.narration ?? []) if (id) {
    if (lineIds.has(id)) findings.push({ level: 'bad', code: 'dialogue_id_duplicate', where: shot.id ?? 'new shot', what: 'dialogue_id_duplicate: line ' + id + ' already exists on this board. Give the new line its own ID or omit it.' });
    lineIds.add(id);
  }
  findings.push(...saveIntents(win,next,opts.adoptingShot));
  relax();
  if (!findings.some(f => f.level === 'bad')) findings.push(...directionRegressionWarnings(win,next));
  if (opts.referenceDirectory && !findings.some(f => f.level === 'bad')) {
    const {splitReferenceScenes} = loadFromHere(join(REFERENCES_DIR, 'split-reference-scenes.js')) as {
      splitReferenceScenes(board: Board, previous: Board, dir: string, includeExisting?: boolean): Finding[];
    };
    findings.push(...splitReferenceScenes(next, win, opts.referenceDirectory, patch.splitReferenceScenes));
  }
  if (next.STRUCTURE !== undefined) findings.push(...validateStructure(next.STRUCTURE));
  relax();
  const {joinContext,notice} = joinReview(opts.referenceDirectory ?
    sceneTimingContext(next, timingEpisode(join(opts.referenceDirectory, 'scenes.js'))) : undefined);
  const timings = joinContext.rows;
  let synced = 0;
  if (!findings.some((f) => f.level === 'bad')) {
    synced = contract().sync(next);
    findings.push(...contract().sceneBoundaryFindings(next, timings, joinContext));
    // A write refuses only an unreadable board and the story order (user directive 2026-10-31); storyboard_check
    // runs every other rule on request. A story outline may hold sequences and scenes before its first shot story.
    findings.push(...contract().executionCheck(next,opts.outline || patch.draft,timings,joinContext).filter((f) => shots.length || !opts.outline || f.where !== 'board'));
    // Preserve existing issues on older boards. A continuous shot can carry several complete lines, but only one camera run.
    const heldSplits = new Set((win.SCENES ?? []).flatMap((shot,i) => [contract().shotSentenceFinding(win,shot,i),
      contract().shotBoundaryFinding(win,shot,i)]).map(f => f && f.code + ' ' + f.where));
    for (const f of findings) {
      const before = heldSplits.has(f.code + ' ' + f.where);
      if (f.code === 'shot_sentence_split' && !before) f.level = 'bad';
      else if (!shotComposition().composed(next) && before && f.level === 'bad') f.level = 'warn';
    }
  }
  findings.push(...timings.flatMap(row => row.finding ? [row.finding] : []),...notice('board'));
  relax();
  return { win: next, findings, synced };
}

/** The blocking findings a saved board already has, by running the same checks on an unchanged copy, layer after layer. */
export function savedFindings(win: Board, args: StoryboardApplyArgs, opts: Parameters<typeof applyPatch>[2] = {}): Map<string, number[]> {
  const prior = new Map<string, number[]>();
  for (let layer = 0; layer < 3; layer++) {
    const bad = applyPatch(structuredClone(win), { path: args.path, draft: args.draft, dryRun: true }, { ...opts, prior }).findings.filter(f => f.level === 'bad');
    if (!bad.length) break;
    for (const f of bad) { const key = findingKey(win, f); prior.set(key, [...prior.get(key) ?? [], f.seconds ?? 0]); }
  }
  return prior;
}

/** Report factual edit effects without guessing intent, deleting assets or blocking creative edits. */
function editImpact(before: Board, after: Board): Finding[] {
  const findings: Finding[] = [];
  const oldShots = before.SCENES ?? [], newShots = after.SCENES ?? [];
  const warn = (code: string, where: string, what: string) => findings.push({ level: 'warn', code, where, what: `${code}: ${what}` });
  const lines = (board: Board) => {
    const shots = board.SCENES ?? [];
    const playback = contract().outline(board, 'shots').playback as Array<{ no: number }>;
    return playback.flatMap(({ no }) => {
      const shot = shots[no - 1], narration = shot.narration ?? [];
      const events = Array.isArray(shot.performance) ? shot.performance.filter(event => event.kind === 'dialogue' || event.kind === 'narration') : [];
      const groups = Array.isArray(shot.performance) ? events.map(event => event.group) : narration.map((_, i) => i + 1);
      const missing = narration.map((_, i) => i + 1).filter(group => !groups.includes(group));
      if (missing.length || groups.some(group => !Number.isInteger(group) || !narration[group - 1]))
        warn('edit_speech_order_unresolved', String(shot.id), 'performance does not resolve every speech group; inspect the ordered lines before changing boundaries.');
      return [...groups, ...missing].map(group => {
        const line = narration[group - 1];
        return line ? { id: line.id, tts: line.tts, speaker: line.speaker, delivery: line.delivery, acting: line.acting }
          : { unresolvedGroup: group };
      });
    });
  };
  const oldLines = lines(before), newLines = lines(after);
  if (oldShots.length && JSON.stringify(oldLines) !== JSON.stringify(newLines)) {
    const missing = oldLines.filter(line => line.id && !newLines.some(next => next.id === line.id)).map(line => line.id);
    warn('edit_speech_changed', 'board', `ordered speech/acting changed${missing.length ? `; removed line ids: ${missing.join(', ')}` : ''}. Check intended wording, order, speakers, delivery and acting; moving intact lines between shots does not trigger this note.`);
  }
  for (const old of oldShots) {
    const current = newShots.find(shot => shot.id === old.id);
    if (!current) {
      const design = old.shot?.videoDesign as { action?: unknown; before?: unknown; after?: unknown } | undefined;
      if (Array.isArray(old.performance) && old.performance.some(event => event.kind === 'action')
        || old.visual?.action || old.visual?.camera || design?.action || design?.before || design?.after)
        warn('edit_action_removed', String(old.id), 'shot removed with performance/visual.action/videoDesign evidence; verify its required actions and physical states survive elsewhere or were deliberately omitted.');
      continue;
    }
    const changed = startImageBasis(old, before.FORMAT, sceneImageDirection(before, old)) !== startImageBasis(current, after.FORMAT, sceneImageDirection(after, current))
      || old.visual?.bgPrompt !== current.visual?.bgPrompt;
    if (changed) {
      warn('edit_staging_changed', String(current.id), 'staging/performance changed; reconcile performance, visual.action, camera endpoints, videoDesign and acting, then re-estimate duration and inspect both joins.');
      const oldVisual = old.visual as Record<string, unknown> | undefined;
      const visual = current.visual as Record<string, unknown> | undefined;
      const oldFrames = oldVisual?.frames as { start?: string } | undefined;
      const frames = visual?.frames as { start?: string } | undefined;
      if (frames?.start && frames.start === oldFrames?.start)
        warn('edit_image_inherited', String(current.id), `retained ${frames.start} after staging changed; inspect opening pose, hands, cast and props before reuse. No media was regenerated.`);
    }
  }
  const doc = after.SB_DOC as { propContinuity?: { events?: Array<{ id?: string; shotIds?: string[] }> } } | undefined;
  for (const event of doc?.propContinuity?.events ?? []) {
    const dangling = event.shotIds?.filter(id => !newShots.some(shot => shot.id === id)) ?? [];
    if (dangling.length) warn('edit_prop_reference', String(event.id ?? 'prop event'), `unresolved shot ids: ${dangling.join(', ')}; retarget the event to the shot that now depicts it.`);
  }
  return findings;
}

/** storyboard_apply — read, patch, validate, write unless a violation or a dry run. */
/** Where the first spoken line starts: the playback index of its shot, the seconds before it and the spare
 *  length its shot holds beyond its performance. Null when no line is written or a length before it is unknown;
 *  throws on a performance it cannot order. */
function firstLineStart(win: Board): { shot: Shot; at: number; seconds: number; exact: boolean; excess: number } | null {
  const order = shotDirection().playbackEntries(win.SCENES ?? []).map(({ s }) => s);
  const at = order.findIndex((shot) => shot.narration?.length);
  if (at < 0) return null;
  const lengths = order.slice(0, at).map((shot) => shot.duration);
  if (!lengths.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0)) return null;
  const shot = order[at];
  const acting = loadFromHere(join(PLUGIN_ROOT, 'skills', '_shared', 'scene-acting.js')) as {
    planScenePerformance(shot: Shot, duration: (line: { estimatedSeconds?: number; tts?: string }) => number | null): {
      performance: Array<{ kind?: string; speechStartSeconds?: number | null }>; durationSeconds: number | null };
    estimateSpeechSeconds(text: unknown): number | null;
  };
  const plan = acting.planScenePerformance(shot, (line) => typeof line.estimatedSeconds === 'number' ? line.estimatedSeconds : acting.estimateSpeechSeconds(line.tts));
  const start = plan.performance.find((event) => event.kind !== 'action')?.speechStartSeconds;
  const excess = typeof shot.duration === 'number' && plan.durationSeconds !== null ? round1(shot.duration - plan.durationSeconds) : 0;
  return { shot, at, seconds: round1(lengths.reduce((sum, n) => sum + n, 0) + (start ?? 0)), exact: typeof start === 'number', excess };
}
const round1 = (n: number) => Math.round(n * 10) / 10;

/** When the first spoken line starts, from the stored shot lengths before it and its shot's planned performance.
 *  Nothing is drawn over video, so a promise reaches the viewer as speech (episode-anticipation.md, claim-led
 *  episodes). A reading of the plan: empty when no line is written or a length before it is unknown; throws on a
 *  performance it cannot order, which the caller reports as no line. */
export function firstLineReading(win: Board): string[] {
  const first = firstLineStart(win);
  if (!first) return [];
  const { shot, at, seconds, exact, excess } = first;
  return [`first spoken line: ${shot.id ?? `shot ${at + 1}`}, about ${seconds} s in`
    + (exact ? '' : ' or later (an action before it has no length)')
    // A voiceover line is placed by its composed TTS; only a line the video model voices is pushed back by the spare length.
    + (excess > 0.5 && shot.narration?.[0]?.delivery !== 'voiceover' ? ` — that shot's length holds ${excess} s beyond its performance; a natively voiced clip plays them as silence, mostly before the line` : '')];
}

/** Lines read against the length their shot stores, from the syllable rate of the board's language (scene-acting.js).
 *  A typed estimatedSeconds is not believed below that rate: a board whose line lengths were typed as "shot length
 *  minus a margin" reads as fitting everywhere, and the native clip then cuts the line or rushes it (learn_it
 *  bookshop-club, 2026-12-02: 16 of 16 lines typed that way, five longer than their shot). A reading of the plan,
 *  never a gate; empty when every line fits. */
export function lineFitReading(win: Board): string[] {
  const acting = loadFromHere(join(PLUGIN_ROOT, 'skills', '_shared', 'scene-acting.js')) as {
    estimateSpeech(text: unknown, language?: unknown): { seconds: number; calibrated: boolean } | null;
  };
  const language = (win.STORY as { language?: unknown } | undefined)?.language;
  const over: string[] = [], typedLow: string[] = [];
  let uncalibrated = false;
  for (const { s: shot } of shotDirection().playbackEntries(win.SCENES ?? [])) {
    if (!shot.narration?.length || typeof shot.duration !== 'number') continue;
    let spoken = 0;
    for (const line of shot.narration as Array<{ tts?: string; estimatedSeconds?: number }>) {
      const estimate = acting.estimateSpeech(line.tts, language);
      if (!estimate) continue;
      if (!estimate.calibrated) uncalibrated = true;
      const typed = typeof line.estimatedSeconds === 'number' ? line.estimatedSeconds : null;
      if (typed !== null && estimate.seconds - typed > 0.5) typedLow.push(`${shot.id} ${typed} → ${estimate.seconds} s`);
      spoken += Math.max(typed ?? 0, estimate.seconds);
    }
    if (spoken - shot.duration > 0.25) over.push(`${shot.id} ${round1(spoken)} s in ${shot.duration} s`);
  }
  const rate = uncalibrated ? ' (rate not measured for this language)' : '';
  return [
    ...(over.length ? [`lines longer than their shot${rate}: ${over.join(' · ')} — lengthen the shot or cut words; the clip plays exactly the stored length`] : []),
    ...(typedLow.length ? [`typed line lengths under the syllable estimate${rate}: ${typedLow.slice(0, 6).join(' · ')}${typedLow.length > 6 ? ` … +${typedLow.length - 6}` : ''} — leave estimatedSeconds out unless it was measured`] : []),
  ];
}

/** Each platform's published opening window (1eabc4fb:docs/research/2026-11-18-opening-hooks; opening-by-format.md §4).
 *  Short-form posts one opening everywhere, so the earliest window, Instagram's 3 s, sets the opening's span. */
const OPENING_WINDOWS: Record<'short' | 'long', Record<string, string>> = {
  short: {
    instagram: 'Reels: skip rate counts the first 3 s',
    tiktok: 'TikTok: the offer in 3 s, the hook in 6 s (ad guidance)',
    youtube: 'Shorts: "initial seconds", length unpublished',
    facebook: 'Facebook Reels: skip rate counts the first 3 s',
  },
  long: {
    youtube: 'YouTube: Intro = still watching at 30 s, 50% or more is above typical',
    facebook: 'Facebook: one-minute views',
  },
};
export type OpeningPlan = { promise?: string; firstFrame?: string; title?: string; thumbnail?: string; widen?: string;
  reviewWitness?: z.infer<typeof openingWitnessSchema> };

/** The opening plan read against the board's format and the episode's enabled platforms (opening-by-format.md).
 *  A reading, never a gate: it names a missing plan or packaging, the shots inside the window and a first line
 *  that starts after it. Story-first boards only; throws like firstLineReading. */
export function openingReading(win: Board, platforms: string[] = []): string[] {
  if ((win.STORY as { authoring?: unknown } | undefined)?.authoring !== 'story-first') return [];
  const long = /^youtube-long/.test(String(win.FORMAT ?? ''));
  const span = long ? 30 : 3;
  const table = OPENING_WINDOWS[long ? 'long' : 'short'];
  const windows = platforms.filter((p) => typeof p === 'string' && Object.hasOwn(table, p)).map((p) => table[p]);
  const flat = (text: unknown) => String(text).replace(/\s+/g, ' ').trim();
  const head = `opening (${long ? 'long-form' : 'short-form'}${windows.length ? ` · ${windows.join(' · ')}` : ''})`;
  const story = win.STORY as { opening?: OpeningPlan; titlePlan?: TitlePlan; hookFactors?: string[] };
  const plan = story.opening;
  const lines = [!plan?.promise || !flat(plan.promise)
    ? `${head}: no plan — story_sequence opening records the promise and the first frame${long ? ', the title and thumbnail it confirms and the bigger question' : ''} (references/opening-by-format.md)`
    : `${head}: promise "${flat(plan.promise)}" · first frame: ${plan.firstFrame ? flat(plan.firstFrame) : 'not written'}`];
  if (long && plan?.promise && flat(plan.promise)) {
    const missing = [!contract().episodeTitle(win) && !plan.title && 'title', !story.titlePlan?.thumbnailCue && !plan.thumbnail && 'thumbnail', !plan.widen && 'bigger question'].filter(Boolean);
    if (missing.length) lines.push(`opening: no ${missing.join(', ')} — the first 30 s confirms the title and thumbnail, then opens a bigger question`);
  }
  if (story.hookFactors?.length && !hookFactorsContract().finding(story.hookFactors, 'STORY.hookFactors'))
    for (const practice of hookFactorsContract().practices(story.hookFactors, String(win.FORMAT ?? 'shorts-9x16')))
      lines.push(practice.en + ': ' + practice.storyboard);
  // The shots that play inside the window, once every length up to its end is known.
  const inside: string[] = [];
  let t = 0;
  for (const { s } of shotDirection().playbackEntries(win.SCENES ?? [])) {
    if (t >= span) break;
    if (typeof s.duration !== 'number' || !Number.isFinite(s.duration) || !(s.duration > 0)) { inside.length = 0; break; }
    inside.push(`${s.id ?? `shot ${inside.length + 1}`} ${round1(t)}–${round1(t + s.duration)} s`);
    t += s.duration;
  }
  if (inside.length && t >= span) lines.push(`opening window 0–${span} s: ${inside.slice(0, 8).join(', ')}${inside.length > 8 ? `, +${inside.length - 8} more` : ''}`);
  let first: ReturnType<typeof firstLineStart> = null;
  try { first = firstLineStart(win); } catch { /* a performance it cannot order: the line is reported by firstLineReading's caller */ }
  if (first && first.seconds > span) lines.push(`opening: the first spoken line starts about ${first.seconds} s in, after the ${span} s window — until then the pictures carry the promise alone`);
  return lines;
}

/** The episode's enabled SNS platforms from its saved snapshot; empty outside an episode. */
function episodePlatforms(dir: string): string[] {
  const episode = workflowEpisode(dir);
  const sns = episode ? episodeHandoff(episode)?.sns : undefined;
  return Object.entries(sns ?? {}).filter(([, account]) => account?.enabled).map(([platform]) => platform);
}

function requireReviewedBoard(expected: string | undefined, current: string) {
  if (!expected) throw new Error('expected_revision_required: pass the validated expectedBoardRevision the implementer read');
  if (expected !== current) throw new Error('head_moved: reread the reviewed storyboard before implementing its prompts');
}

function headFields(sha256: string | null, {boardRevision,storyRevision}: ReturnType<typeof readAuthoringStatus>) {
  return {boardSha256:sha256, sha256, boardRevision, storyRevision};
}

/** Project the exact bytes prepared for rename. Guard every document used to compute the receipt. */
export function boardWriteReceipt(file:string, source:string, guards:Record<string,string|null>) {
  const win = evaluateWindowScript(source,{filename:file}) as Board;
  const {status,files} = authoringGuard(timingEpisode(file),win);
  for (const [name,hash] of Object.entries(status.documentHashes))
    files[join(timingEpisode(file),'storyboard',name)] = hash;
  for (const [path,hash] of Object.entries(files)) {
    if (Object.hasOwn(guards,path) && guards[path] !== hash) throw Error('head_moved: reread ' + basename(path));
    guards[path] = hash;
  }
  return headFields(createHash('sha256').update(source).digest('hex'),status);
}

export function applyStoryboard(args: StoryboardApplyArgs, opts: { actionScene?:number; imageGuards?:Record<string,string|null>; musicEdit?:boolean; musicEvidence?: {files:Record<string,string|null>;pending:Array<{file:string;data:unknown}>}; completingShotImage?: string; imageEdit?: ImageEdit; outline?: boolean; requireSceneExits?: boolean; cliches?: boolean; hookChange?: HookChange; carriedTimelines?: Set<string> } = {}): ApplyResult {
  const file = scenesPath(args.path);
  const project = args.dryRun ? undefined : requireReadyProject(dirname(file));
  const exists = statSync(file,{throwIfNoEntry:false}) !== undefined;
  let header: string[] = [];
  let win: Board = {};
  const original = exists ? new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(file)) : '';
  if (exists) ({ header, win } = readBoard(file, original));
  else if (!args.set && !opts.outline) throw new Error(`no scenes.js at ${file} — a new board is written with \`set\` (structure + shots)`);
  else if (!opts.outline && workflowEpisode(dirname(file))) throw new Error('story_order: a new episode board starts with story_sequence → story_scene → story_shot');
  else if (!existsSync(dirname(file))) throw new Error(`directory does not exist: ${dirname(file)}`);

  const originalHash = createHash('sha256').update(original).digest('hex');
  if (args.expectedSha256 !== undefined && args.expectedSha256 !== originalHash)
    throw new Error('head_moved: compare and rebase before retrying. boardSha256=' + (exists ? originalHash : null));
  if (args.patchFile !== undefined || args.patchFileSha256 !== undefined) args = expandDraft(args,file);
  const audienceEdit = !!(args.audienceEffects || args.sfxEntries);
  if ((args.sheetPatches || args.scenePatches || args.shotPatches) && (!exists || args.expectedSha256 !== originalHash))
    throw Error('head_moved: patches need expectedSha256. boardSha256=' + (exists ? originalHash : null));
  const sceneEdits = args.scenePatches && expandScenes(win,args);
  if (args.sheetPatches) args = {...args,globals:expandSheets(win,args)};
  if (args.assetSearch) {
    if (!exists || args.expectedSha256!==originalHash) throw Error('head_moved: reread assets before recording a search decision');
    if (Object.keys(args).some(key=>!['assetSearch','path','expectedSha256','draft','dryRun'].includes(key)))
      throw Error('asset_search_scope: record the user decision separately from sheet edits');
    if (!args.dryRun) saveSearchDecision(dirname(file),args.assetSearch);
    return {file,...headFields(originalHash,readAuthoringStatus(timingEpisode(file),win)),written:!args.dryRun,created:false,approvalDropped:false,shots:win.SCENES?.length??0,
      scenes:win.STRUCTURE?.scenes.length??0,sequences:win.STRUCTURE?.sequences.length??0,synced:0,findings:[],
      board:[assetSearchStatus(dirname(file)).next]};
  }
  if (audienceEdit && args.expectedSha256 !== originalHash) throw new Error('head_moved: audience edits require the current expectedSha256');
  if (args.imagePromptDrafts && args.expectedSha256 !== originalHash) throw new Error('head_moved: image prompt drafts require the current expectedSha256');
  const episode = timingEpisode(file);
  const editing = authoringGuard(episode, win);
  const episodeBoard = basename(dirname(file)) === 'storyboard' && workflowEpisode(dirname(file));
  if (!exists && episodeBoard) {
    if (editing.status.nextTask === 'story_stages')
      throw new Error('authoring_out_of_order: save the five story properties with story_write before starting an episode board');
    editing.files[join(dirname(file),'story-stages.json')] = editing.status.documentHashes['story-stages.json'];
  }
  const localAdoption=opts.completingShotImage && editing.status.tracked && editing.status.stage!=='prompts';
  if (localAdoption) requirePromptHandoff(episode,win,[opts.completingShotImage]);
  if (!localAdoption && (editing.status.tracked || (!exists && ((episodeBoard && !existsSync(join(episode,'.work/model-settings.json'))) || existsSync(join(dirname(file),'synopsis.md'))))) && editing.status.stage === 'story' && !editing.status.revising && !editsSavedShots(args, win))
    throw new Error('authoring_out_of_order: complete the current synopsis and detailed story before directing the board');
  const previousDoc = win.SB_DOC as Record<string, unknown> | undefined;
  const incomingDoc = args.globals?.SB_DOC as Record<string, unknown> | undefined;
  const changesProps = !!args.propSheet || (!!args.globals && Object.prototype.hasOwnProperty.call(args.globals, 'SB_DOC')
    && ['props', 'propContinuity'].some(key => JSON.stringify(previousDoc?.[key]) !== JSON.stringify(incomingDoc?.[key])));
  if (changesProps && exists && args.expectedSha256 !== originalHash)
    throw new Error('head_moved: propSheet requires the current expectedSha256 from storyboard_read');
  if (!opts.musicEdit && args.globals && Object.hasOwn(args.globals,'MUSIC')) {
    const scoreFields = (value:unknown) => Object.entries((value ?? {}) as Record<string,{recording?:unknown}>)
      .filter(([key,cue])=>key === '$timeline' || cue?.recording);
    const previous = scoreFields(win.MUSIC), proposed = scoreFields(args.globals.MUSIC);
    if ((previous.length || proposed.some(([key])=>key !== '$timeline')) && sameShape(previous) !== sameShape(proposed))
      throw new Error('story_music: edit existing passages and recordings through story_music');
  }
  // A partial edit that does not name `after` has not chosen a new main shot for its insert.
  const keptHosts = new Set(args.shotPatches?.filter(({patch}) => !('after' in patch)).map(({id}) => id));
  if (args.shotPatches) {
    if (args.set) throw new Error('shotPatches: send set and shotPatches in separate calls');
    const targets = [...args.shotsById ?? [], ...args.shotPatches].map(row => row.id);
    if (new Set(targets).size !== targets.length || args.removeShotIds?.some(id => targets.includes(id)))
      throw new Error('shotPatches: address each shot once in one call');
    args = {...args, shotPatches: undefined, shotsById: [...args.shotsById ?? [], ...args.shotPatches.map(({id, patch}) => {
      fieldsPatch.parse(patch);
      if (Object.hasOwn(patch,'id')) throw Error('shotPatches: keep the saved id');
      const cards = win.SCENES?.filter(card => card.id === id) ?? [], card = cards[0];
      if (cards.length !== 1) throw new Error('shotPatches.id: ' + cards.length + ' shots with id ' + id);
      const shot = mergePatch(card, patch) as Shot;
      // A merged card skips the schema's own trimming, and a padded ID would pass for a new one.
      if (patch.narration !== undefined && Array.isArray(shot.narration)) shot.narration = shot.narration.map(line => line && typeof line === 'object' ? { ...line,
        ...(typeof line.id === 'string' ? {id:line.id.trim()} : {}), ...(typeof line.speaker === 'string' ? {speaker:line.speaker.trim()} : {}) } : line);
      return {id, shot};
    })]};
  }
  const prior = exists && win.SCENES?.length ? savedFindings(win, args, {outline:opts.outline, referenceDirectory:dirname(file)}) : undefined;
  const { win: next, findings, synced } = applyPatch(win, args, { ...opts, sceneEdits, prior, keptHosts, adoptingShot: localAdoption ? opts.completingShotImage : undefined, creating: !exists, referenceDirectory:dirname(file) });
  if (win.STRUCTURE?.version==='structure-v2' && next.STRUCTURE?.version!=='structure-v2')
    throw Error('sequence_version: cannot downgrade a unified board');
  if (next.STRUCTURE?.version==='structure-v2') {
    if (existsSync(join(dirname(file),'story-cycles.json')) || (next.STORY as {cycles?:unknown})?.cycles)
      throw Error('sequence_conflict: migrate the old plan before directing sequences');
    if (exists && JSON.stringify(win.STRUCTURE?.sequences)!==JSON.stringify(next.STRUCTURE.sequences) && args.expectedSha256!==originalHash)
      throw Error('head_moved: reread sequences before editing');
    if (win.STRUCTURE?.version==='structure-v2' && (args.structure || args.set?.structure) && !opts.outline) {
      const direction=(sequences:Sequence[])=>sequences.map(({scenes,...plan})=>plan);
      if (sameShape(direction(win.STRUCTURE.sequences))!==sameShape(direction(next.STRUCTURE.sequences)))
        throw Error('sequence_loss: patch individual sequences or use removeSequences explicitly');
    }
  }
  if (changesProps || incomingDoc) checkSheetChanges(previousDoc,next.SB_DOC,dirname(file));
  const priorInventory=(win.STORY as {assetInventoryVersion?:number})?.assetInventoryVersion;
  const story=next.STORY as {assetInventoryVersion?:number;shotVideoVersion?:number}|undefined;
  if (priorInventory && story?.assetInventoryVersion!==priorInventory) throw Error('asset_inventory_required: preserve the inventory version');
  if (story?.shotVideoVersion===2 && (win.STORY as typeof story)?.shotVideoVersion!==2)
    story.assetInventoryVersion=1;
  if (!opts.completingShotImage && !args.dryRun) checkPictureAdoption(win,next,dirname(file));
  // After the adoption check: only this proof may move a pin to the shot's own signature.
  const carried = exists ? locationContract().carryStaging(win,next,dirname(file),(board,card,key) => pinnedPicture(board,card,key,dirname(file))) : [];
  const hook = hookContract().resolveBoardHook(win, next, args, { directory: dirname(file), outline: opts.outline, ...opts.hookChange });
  if (hook.issue) findings.push(hook.issue);
  if (hook.story) next.STORY = hook.story;
  const previousShots = new Map((win.SCENES ?? []).map(card => [card.id, card])), relitScenes = new Set<number>();
  const pictureWords = (card: Shot) => {
    const visual = card.visual as {imagePromptDrafts?: Record<string, string>; guideFrames?: {prompt?: string}[]} | undefined;
    return [...Object.values(visual?.imagePromptDrafts ?? {}), ...(visual?.guideFrames ?? []).flatMap(guide => guide.prompt ?? [])];
  };
  const speech = loadFromHere('../../skills/_shared/speech-contract.js');
  for (const card of next.SCENES ?? []) {
    const previous = previousShots.get(card.id);
    if (previous) speech.invalidateVoiceoverChange(card, previous.narration ?? []);
    const lightChanged = card.shot?.light !== previous?.shot?.light;
    const lightingChanged = sameShape(card.shot?.lighting) !== sameShape(previous?.shot?.lighting);
    if (!lightChanged && !lightingChanged) continue;
    // An older board's end picture takes its light by another path, so one shot would carry two.
    if (lightChanged && card.shot?.light && !shotVideo().isShotVideo(next))
      throw new Error(`shot_light_scope: ${card.id} is not on a shot-video board; write directionDefaults.lighting on its scene`);
    if (card.scene !== undefined) relitScenes.add(card.scene);
    if (previous && pictureWords(card).some(words => pictureWords(previous).includes(words))) findings.push({level:'warn', code:'draft_light_check', where:String(card.id),
      what:'draft_light_check: this shot\'s saved picture words were written for another light; they are kept, so reread them'});
  }
  // Only the director can supply these. Name them with the assigned ID while the insert is still at hand.
  if ((win.SCENES ?? []).some(card => card.duration !== undefined)) for (const card of next.SCENES ?? []) {
    if (previousShots.has(card.id) || ['broll','outro'].includes(card.type ?? '')) continue;
    const story = next.STORY as {assetInventoryVersion?:number} | undefined, moments = shotComposition().composed(next);
    const staged = win.SCENES!.some(old => (old.shot?.location as {staging?:unknown} | undefined)?.staging);
    const missing = Object.entries({duration:card.duration, 'shot.feel':card.shot?.feel, 'shot.info':card.shot?.info,
      ...(shotVideo().isShotVideo(next) && {'shot.cameraWork':card.shot?.cameraWork}), ...(moments && {moments:card.moments}),
      ...(staged && {'shot.location.staging':(card.shot?.location as {staging?:unknown} | undefined)?.staging}),
      ...(story?.assetInventoryVersion && {'visual.assetReview.basis':card.visual?.assetReview})}).flatMap(([field,value]) => value === undefined ? [field] : []);
    if (missing.length) findings.push({level:'warn', code:'insert_companions', where:String(card.id),
      what:`insert_companions: ${card.id} still needs ${missing.join(', ')}. Direct them on this ID, then read production_workflow status with shotIds:["${card.id}"].`});
  }
  const lighting = [...relitScenes].map(no => `scene ${no}: ` + (next.SCENES ?? []).filter(card => card.scene === no)
    .map(card => {
      const mode = card.shot?.lighting?.mode;
      const tag = mode ? (mode === 'inherit_scene' ? 'scene' : mode) : card.shot?.light ? 'shot' : 'scene';
      return `${card.id} ${tag}`;
    }).join(' · '));
  const sceneCasting = loadFromHere('../../skills/_shared/scene-cast.js') as {sceneCast(scene: Scene, cards: Shot[]): string[]};
  for (const scene of next.STRUCTURE?.scenes ?? []) {
    if (scene.speakers !== undefined) scene.frames ??= {};
    const previous = win.STRUCTURE?.scenes?.find(old => old.no === scene.no);
    const members = (next.SCENES ?? []).filter(card => card.scene === scene.no);
    const episode = timingEpisode(file);
    const production = next.PRODUCTION as {mode?:string; videoModel?:unknown; videoProvider?:string} | undefined;
    const partIssue = (loadFromHere(join(REFERENCES_DIR,'scene-parts.js')) as {partProblems(scene: Scene, cards: Shot[]): string[]}).partProblems(scene, members)[0];
    if (partIssue) throw new Error(partIssue);
    // An action scene plans its start, change and reaction shots. A write refuses what it introduces;
    // a scene that already read this way is reported, since its pictures and takes may exist.
    // A split or an inserted scene renumbers the scenes after it, so the earlier state is the one scene these shots came from.
    const actionIssue = actionExchanges().sceneIssue(scene, members, next.STORY);
    const cameFrom = new Set(members.map(card => (win.SCENES ?? []).find(old => old.id === card.id)?.scene).filter(no => no !== undefined));
    const earlier = cameFrom.size === 1 ? win.STRUCTURE?.scenes?.find(old => old.no === [...cameFrom][0]) : previous;
    if (actionIssue && actionExchanges().introduced(actionIssue, earlier && actionExchanges().sceneIssue(earlier, (win.SCENES ?? []).filter(card => card.scene === earlier.no), win.STORY)))
      throw new Error(actionIssue.what);
    const changed = !previous || scene.render?.mode !== previous.render?.mode || sameShape(scene.videoDirection) !== sameShape(previous.videoDirection) || sameShape(scene.parts) !== sameShape(previous.parts);
    const h3 = () => {
      if (scene.render && scene.render.mode !== 'generated_video') return false;
      if (!scene.render && !members.length && !scene.videoDirection && !scene.parts?.length) return false;
      const {readVideoSnapshot} = loadFromHere(join(PLUGIN_ROOT,'skills/_shared/video-selection.js'));
      const video = readVideoSnapshot(episode)?.config.models.video ?? project?.config?.models?.video;
      const {resolveVideoChoice} = loadFromHere(join(REFERENCES_DIR,'production-mode.js'));
      const generated = members.length ? members.filter(card => renderRouting().isDirectedCard(card) && !renderRouting().suppliedFootage(card) &&
        (!card.shot?.render?.mode || card.shot.render.mode === 'generated_video')) : [{}];
      return Boolean((video || production?.videoModel || production?.videoProvider) && generated.some(card => {
        const {selection} = resolveVideoChoice(production ?? {},card,video);
        return selection.engine === 'astra-genai' && selection.model === 'minimax-h3';
      }));
    };
    if (changed && !shotVideo().isShotVideo(next) && !['no_video','stills_only'].includes(production?.mode ?? '') &&
        (!scene.videoDirection?.referenceContinuity || scene.parts?.some(part => !part.videoDirection?.referenceContinuity)) && h3())
      throw new Error('scene_reference_continuity: write the opening composition, visible bridge, closing composition and story groups on videoDirection.referenceContinuity' +
        (scene.parts?.length ? ' for part A on the scene and for each later part on parts[].videoDirection.' : '.'));
    if (scene.frames !== undefined && !scene.frames.start && !members[0]?.timeline?.images?.some(image => image.role === 'start')) delete scene.videoOpeningSha256;
    else if (scene.frames?.start && scene.frames.start !== previous?.frames?.start && scene.videoDirection &&
        (!scene.referenceSplitFrom || existsSync(resolve(dirname(file), scene.frames.start))))
      scene.videoOpeningSha256 = createHash('sha256').update(readFileSync(resolve(dirname(file),scene.frames.start))).digest('hex');
    sceneCasting.sceneCast(scene, members);
    if (scene.speakers?.length || scene.speakerReferences?.length) {
      const {ids, voiceOnly} = castRegistry(file, next);
      for (const id of scene.speakers ?? []) if (!ids.has(id)) throw new Error('cast_unknown: scene ' + scene.no + ' speaker ' + id);
      for (const {character} of scene.speakerReferences ?? []) {
        if (!ids.has(character) || voiceOnly.has(character))
          throw new Error('scene_reference_owner: ' + character + ' needs a registered visual identity for scene ' + scene.no);
      }
    }
  }
  const audienceResult = audienceEdit ? audienceSound().patch(next, dirname(file), args) : undefined;
  // Keep the review's panel links and the executable MSR references on the same shared sheets.
  const panelIds = [...new Set([...(next.STRUCTURE?.scenes ?? []).flatMap(scene => [...(scene.speakers ?? []), ...(scene.speakerReferences ?? []).map(ref => ref.character)]), ...(next.SCENES ?? []).flatMap(shot => [...(contract().castOf(shot) ?? []), ...bystandersOf(shot)])])];
  if (panelIds.length && existsSync(join(dirname(file), 'cast.json'))) {
    const sheets = new Map<string, Record<string, string>>();
    for (const id of panelIds) {
      try { sheets.set(id, characterPanels().sheetPanels(dirname(file), [id]).get(id)!); }
      catch (error) { findings.push({ level: 'warn', where: id, what: String(error) }); }
    }
    const doc = (next.SB_DOC ?? {}) as Record<string, unknown>;
    const entries = Array.isArray(doc.characters) ? doc.characters as Array<Record<string, unknown>>
      : Object.entries(doc.characters ?? {}).map(([id, value]) => ({ ...(value as object), id })) as Array<Record<string, unknown>>;
    // The identity (name heading and character JSON) comes from the cast's identity.md, so shot_image and
    // shot_prompt read the sheet's height, appearance and name rather than an empty entry.
    const identities = new Map<string, Record<string, unknown>>();
    // An unreadable identity keeps the entry as it is; character_manage owns that file's shape.
    let cast: CastEntry[] = [];
    try { cast = readCast(dirname(file)); } catch { /* cast_unreadable is reported by the story tools */ }
    for (const { id, source } of cast) {
      if (!panelIds.includes(id) || typeof source !== 'string') continue;
      try {
        const text = readFileSync(resolve(dirname(file), source), 'utf8');
        const heading = /^#\s+(.+?)\s*$/m.exec(text)?.[1];
        identities.set(id, { ...(heading ? { name: heading } : {}), character: identityCatalog().identityCharacter(text, { ready: false }) });
      } catch { /* no JSON identity yet */ }
    }
    const withIdentity = (entry: Record<string, unknown>) => {
      const found = identities.get(String(entry.id));
      return found ? { ...entry, ...(entry.name ? {} : { name: found.name }), character: found.character } : entry;
    };
    next.SB_DOC = { ...doc, characters: [...entries.map(entry => withIdentity(sheets.has(String(entry.id))
      ? { ...entry, panels: { ...(entry.panels as object ?? {}), ...sheets.get(String(entry.id)) } } : entry)),
      ...panelIds.filter(id => sheets.has(id) && !entries.some(entry => entry.id === id)).map(id => withIdentity({ id, panels: sheets.get(id) }))] };
    for (const shot of next.SCENES ?? []) {
      const visual = shot.visual as Record<string, unknown> | undefined;
      if ((visual?.frames as { mode?: string } | undefined)?.mode !== 'reference'
        || !(contract().castOf(shot) ?? []).every(id => sheets.has(id))) continue;
      const authored = Array.isArray(visual!.references) ? visual!.references as Array<Record<string, unknown>> : [];
      const designated = authored.filter(ref => ref.role !== 'character' || ref.use === 'video' || ref.use === 'both');
      const stillPanels = characterPanels().canonicalReferences(dirname(file), String(shot.id), contract().castOf(shot) ?? [], 'image');
      visual!.references = [...stillPanels.filter(panel => !designated.some(ref => ref.id === panel.id)).map(ref => {
        const previous = authored.find(item => item.id === ref.id || item.path === ref.path);
        return { ...ref, ...(previous?.preserve ? { preserve: previous.preserve } : {}), ...(previous?.avoid ? { avoid: previous.avoid } : {}) };
      }), ...designated];
    }
  }
  const {changedPromptScenes,changedPromptShots} = loadFromHere(join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/prompt.js'));
  const promptScenes: (number|undefined)[] = changedPromptScenes(win, next);
  const priorShots = new Map((win.SCENES ?? []).map(card=>[card.id,card]));
  const clearedDrafts = (next.SCENES ?? []).filter(card=>{
    const before=priorShots.get(card.id)?.visual?.imagePromptDrafts ?? {};
    const after=card.visual?.imagePromptDrafts ?? {};
    return Object.keys(before).some(role=>!(role in after));
  }).map(card=>card.id);
  if (clearedDrafts.length && !promptScenes.length) requireCycleEditValidation(episode,win,next,clearedDrafts);
  if (promptScenes.length) {
    requireCycleEditHandoff(episode,win,next,changedPromptShots(win,next));
    const videoChanges: number[] = changedPromptScenes(win, next, true);
    for (const scene of next.STRUCTURE?.scenes ?? []) {
      if (!videoChanges.includes(scene.no)) continue;
      const cards = (next.SCENES ?? []).filter(card => card.scene === scene.no && !['broll','outro'].includes(card.type));
      const issue = renderRouting().sceneVideoIssue(scene, cards);
      if (issue) throw new Error('scene_video_mixed_media: scene ' + scene.no + ' ' + issue);
    }
  }
  if (editing.status.tracked) {
    const writingPrompts = promptScenes.length > 0;
    if (localAdoption) {
      requirePromptHandoff(episode,next,[opts.completingShotImage]);
      // The reviewed direction is unchanged. Keep old schema notices visible without
      // requiring an episode migration to store an image. New findings still block.
      const prior = [...validateShots(win.SCENES ?? []), ...validateStructure(win.STRUCTURE)];
      for (const issue of findings) {
        const index = prior.findIndex(old => old.level === 'bad' && old.where === issue.where &&
          old.code === issue.code && old.what === issue.what);
        if (index >= 0 && issue.level === 'bad') {
          issue.level = 'warn';
          prior.splice(index, 1);
        }
      }
    } else if (writingPrompts && (editing.status.stage !== 'prompts' || readAuthoringStatus(episode, next).stage !== 'prompts'))
      throw new Error('authoring_out_of_order: complete the directed storyboard before adding or revising its prompts');
    if (writingPrompts || args.expectedBoardRevision !== undefined)
      requireReviewedBoard(args.expectedBoardRevision, editing.status.boardRevision);
  }
  if (episodeBoard && promptScenes.length) {
    if (promptScenes.some(n=>typeof n !== 'number')) throw new Error('camera_review_scene_missing: place the prompt target in a scene');
    // Completing an already prepared image adopts its result and the exact earlier prompt.
    // For azimuth shots writing only prompt text on a reviewed directed board, validate the
    // pre-prompt directed state so saving the draft does not deadlock; the saved board then
    // becomes stale and requires re-review before generation.
    const priorById = new Map((win.SCENES ?? []).map(c => [c.id, c]));
    const reviewBoard = opts.completingShotImage ? win : {
      ...next,
      SCENES: (next.SCENES ?? []).map(card => {
        if (card.shot?.coverage?.azimuth === undefined || !promptScenes.includes(card.scene)) return card;
        const prevPrompt = priorById.get(card.id)?.videoDirection?.prompt;
        if (card.videoDirection?.prompt === prevPrompt) return card;
        const vd = { ...card.videoDirection };
        if (prevPrompt === undefined) delete vd.prompt;
        else vd.prompt = prevPrompt;
        return { ...card, videoDirection: vd };
      }),
    };
    requireSceneCameraReviews(episode,reviewBoard,promptScenes as number[],editing.files,false,opts.completingShotImage);
  }
  if (promptScenes.length) {
    const {cameraParts} = boardCameraDirections(next, episodeCameraWording(episode));
    for (const plan of cameraParts) {
      if (!promptScenes.includes(plan.sceneNo)) continue;
      const {scene, cards, holder, prior} = promptHolder(win, next, plan.sceneNo, plan.part);
      if (holder?.videoDirection?.prompt && holder.videoDirection.prompt !== prior?.videoDirection?.prompt)
        holder.videoDirection.prompt = bindAuthoredPrompt(scene,cards,plan,holder.videoDirection.prompt);
    }
  }
  if (shotComposition().composed(next)) {
    const previous = new Map((win.SCENES ?? []).map(card => [card.id,card]));
    for (const card of next.SCENES ?? []) {
      const prior = previous.get(card.id);
      const start = (card.shot?.videoDesign as {before?:string} | undefined)?.before;
      if (start && start !== (prior?.shot?.videoDesign as {before?:string} | undefined)?.before)
        checkShotOpening(card,start);
      bindShotDraft(next,card,prior,win);
    }
  }
  verifyActionReceipts(win);
  verifyActionBoard(next,win,opts.actionScene);
  if(opts.actionScene)next.STORY={...next.STORY as object,actionReceipts:actionReceipts(next)};
  verifyActionReceipts(next);
  const bad = findings.some((f) => f.level === 'bad');
  const st = next.STRUCTURE;
  // Reports only, each on its own: a board one of them cannot read still gets written and still prints the other.
  const digest = () => shotDirection().digest(next), firstLine = () => firstLineReading(next);
  const opening = () => openingReading(next, episodePlatforms(dirname(file)));
  const result: ApplyResult = {
    ...headFields(exists ? originalHash : null,editing.status),
    file, written: false, created: !exists, approvalDropped: header.some((h) => /^\/\/\s*approved:/.test(h)),
    shots: (next.SCENES ?? []).length, scenes: st?.scenes?.length ?? 0, sequences: st?.sequences?.length ?? 0,
    ...audienceResult, synced, findings, ...(lighting.length ? {lighting} : {}), board: [digest, () => carried.length ? ['staging_kept: the place edit leaves the current staging of ' + carried.join(', ') + ' in use'] : [], () => {
      const report = scenarioContinuity(file,next);
      return [...report.findings.map(f => f.what),...report.promiseCoverage.findings
        .filter(f => f.code !== 'promise_shot_missing' || next.SCENES?.length)
        .map(f => f.code + ' · ' + f.where + ' · ' + f.what)];
    }, () => (st?.scenes ?? []).flatMap(scene => picturePlanAdvice(scene, next)), () => cameraAdviceLines(next), () => contract().timeDigest(next), firstLine, () => lineFitReading(next), opening, () => cliches().digest(next), () => audienceSound().spottingDigest(next), () => assetSearchStatus(dirname(file)).waived ? [] : propContinuity().researchDigest(next, (path) => existsSync(resolve(dirname(file), path)))]
      .flatMap((read) => { try { return read(); } catch { return []; } }),
  };
  const audienceOnly = audienceEdit && Object.keys(args).every(k =>
    ['path','expectedSha256','draft','dryRun','audienceEffects','sfxEntries'].includes(k));
  if (bad || args.dryRun || (audienceOnly && !audienceResult.changed.length)) return result;
  // Same-directory temp file + rename: a crash mid-write never leaves a truncated scenes.js behind.
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    rememberApprovedShots(episode,win,editing.status.validatedRevisions.storyboard);
    const kept = new Set((next.SCENES ?? []).map(card => card.id));
    const removesShots = win.SCENES?.some(card => !kept.has(card.id));
    if (removesShots) {
      const history = join(dirname(file), '.shot-history'), backup = join(history, originalHash + '.js');
      mkdirSync(history, { recursive: true });
      if (!existsSync(backup)) writeFileSync(backup, original!, { flag: 'wx' });
    }
    if ((changesProps || audienceEdit || args.globals?.MUSIC) && exists) {
      if (createHash('sha256').update(readFileSync(file)).digest('hex') !== originalHash) throw new Error('head_moved');
      const history = join(dirname(file), changesProps ? '.prop-history' : audienceEdit ? '.audience-history' : '.music-history'); mkdirSync(history, { recursive: true });
      const backup = join(history, originalHash + '.js');
      if (!existsSync(backup)) writeFileSync(backup, original, { flag: 'wx' });
    }
    recordCameraGuides(next, dirname(file));
    const source = serializeBoard(next, header);
    writeFileSync(tmp, source, 'utf8');
    // Serialize the final compare + rename across CLI processes. flock on the persistent
    // directory is released by the OS even when a writer is interrupted.
    const sources = {...opts.musicEvidence?.files, ...editing.files, [file]:exists ? originalHash : null};
    if (next.STRUCTURE?.version==='structure-v2') sources[join(dirname(file),'story-cycles.json')]=null;
    if (hook.selectedHash !== undefined) {
      const scenarioFile = join(dirname(file), 'scenario.md');
      if (Object.hasOwn(sources, scenarioFile) && sources[scenarioFile] !== hook.selectedHash)
        throw new Error('head_moved: reread selected scenario');
      sources[scenarioFile] = hook.selectedHash;
    }
    for (const [name,hash] of Object.entries(opts.imageGuards ?? {})) {
      if (Object.hasOwn(sources,name) && sources[name] !== hash) throw Error('head_moved: reread ' + basename(name));
      sources[name] = hash;
    }
    const receipt = boardWriteReceipt(file,source,sources);
    replaceBoardFile(dirname(file), tmp, file, sources, opts.musicEvidence?.pending);
    const priorIds = new Set(win.SCENES?.map(card => card.id));
    Object.assign(result,receipt,{insertedShotIds:next.SCENES?.flatMap(card => card.id && !priorIds.has(card.id) ? [card.id] : [])});
  } catch (err) {
    try { unlinkSync(tmp); } catch { /* nothing to clean */ }
    throw err;
  }
  Object.assign(result, refreshAuthoringReview(dirname(dirname(file))));
  result.written = true;
  return result;
}

// ── Story outline: sequences → scenes → shot stories (user directive 2026-10-31) ──
// The first storyboard step writes only the story, one layer at a time, through three tools.
// Each layer needs the one above it; dialogue, pictures and prompts come after.

const outlinePath = z.string().min(1).describe('The storyboard directory (scenes.js is created there when missing) or its scenes.js');
export const titlePlanSchema = z.object({
  episodeNumber: z.number().int().positive().safe(),
  episodePrefix: z.enum(['EP', 'EP-L']).optional().describe('Internal series prefix. Defaults to EP-L for ep-lNN directories and EP elsewhere.'),
  type: z.enum(['scene', 'reason', 'choice', 'empathy']),
  headline: nonEmpty.regex(/^[^\r\n\u2028\u2029]+$/, 'Write a single-line headline').regex(/^(?!ep(?:isode)?(?:-l)?\.?\s*\d)/i, 'Write the headline without the episode prefix').describe('Public headline in the episode language, without the EP number'),
  thumbnailCue: nonEmpty.describe('Visible moment and complementary copy idea for this title type'),
  searchTerm: nonEmpty.optional().describe('Optional search phrase that fits the story'),
}).strict();
export type TitlePlan = z.infer<typeof titlePlanSchema>;

export const storySequenceSchema = z.object({
  path: outlinePath,
  titlePlan: titlePlanSchema.optional(),
  primaryHookType: primaryHookTypeSchema.optional(),
  hookFactors: hookFactorsSchema.optional(),
  previousPrimaryHookType: primaryHookTypeSchema.nullable().optional(),
  expectedSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  language: z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, 'a BCP-47 tag such as "en", "ja" or "zh-Hans"').optional()
    .describe('The language the story and its lines are written in'),
  sequences: z.array(sequencePatch.omit({scenes:true})).min(1),
  opening: z.object({
    promise: nonEmpty.describe("What the opening commits to, in the viewer's words: the event, doubt or result the episode then pays"),
    firstFrame: nonEmpty.describe('What the first picture shows at 0 s: the subject already in its changed state or mid-action'),
    title: nonEmpty.optional().describe('Long-form: the title the first 30 s confirms'),
    thumbnail: nonEmpty.optional().describe('Long-form: the thumbnail picture the first 30 s confirms'),
    widen: nonEmpty.optional().describe('Long-form: the question bigger than the packaging, opened before 30 s'),
    reviewWitness: openingWitnessSchema.optional(),
  }).strict().optional().describe('The opening plan, recorded as STORY.opening; a new value replaces the old one'),
}).strict();
export const storySceneSchema = z.object({
  expectedBoardRevision: reviewedBoardSchema,
  path: outlinePath,
  sceneCameraVersion: z.literal(2).optional().describe('Raise a sceneCameraVersion 1 board to 2 with this write, so its scenes can take cameraHolds, cameraRest and micro moves. Beats listed nowhere keep locking until a scene sets cameraRest. A board never goes back.'),
  shotVideoVersion: z.union([z.literal(1),z.literal(2)]).optional().describe('Choose 2 before adding shots to bind moments to continuous camera runs of up to 14 seconds. Version 1 keeps the old shot openings. Write scenes []. Each scene keeps what its shots share; lengths, camera rows, openings and sounds move to the shots their calls covered, and parts go. A shot no camera row named then asks for its camera work. A board never goes back.'),
  split: z.object({
    beforeShot: shotIdSchema.describe('First existing shot of the second scene. The first scene must retain at least one shot.'),
    newSceneNo: z.number().int().positive().optional().describe('Number of the second part in playback order. By default the two parts and all following scenes are numbered consecutively.'),
  }).strict().optional().describe('Move the suffix of a scene into its own storyboard scene in the same write as both complete prompts.'),
  scenes: z.array(z.object({
    sequence: nonEmpty.describe('The id of the sequence this scene belongs to — written first with story_sequence'),
    no: z.number().int().positive(),
    place: nonEmpty, time: nonEmpty, locationId: nonEmpty.optional(),
    render: sceneRenderSchema.optional(),
    exitTransition: sceneExitSchema,
    timeCue: nonEmpty.nullable().optional().describe('When the time differs from the scene before: what the viewer sees or hears that tells them — a changed prop, light, clothes with a prop picture of their own, a line. Never drawn text; the time field itself reaches no frame. null clears a cue the scene no longer needs.'),
    event: nonEmpty.describe('The one thing that happens in this scene'),
    summary: nonEmpty.describe("The scene's story in one sentence"),
    turn: nonEmpty.optional(), out: nonEmpty.optional(),
    speakers: sceneSpeakersSchema.optional(),
    speakerReferences: sceneSpeakerReferencesSchema.optional(),
    frames: sceneFramesSchema.optional(),
    pictureBeats: authoredPictureBeatsSchema.optional(),
    directionDefaults: sceneDefaultsSchema.optional(),
    videoDirection: sceneVideoDirectionSchema.optional(),
    parts: scenePartsSchema.nullable().optional().describe("Generate this scene in parts when it is longer than one model call or needs more voices than one call binds. List where parts B, C… start, each at a completed action, reaction or thought. The scene keeps its number, place, time, event and music. null generates it in one call again."),
    audienceSound: audienceDecisionSchema.optional(),
    // The same signs structure-contract.js reads: the value at the open and at the close.
    charge: z.object({ open: z.enum(['+', '-']), close: z.enum(['+', '-', '++', '--']) }).strict().optional(),
  }).strict()),
}).strict();
const viewerIntent = {
  size: tuple(V.SCALES).optional().describe('Choose the opening size from feel and info. Compare a wider context with a closer reaction. Preview may infer a missing size from the visible cue.'),
  why: nonEmpty.nullable().optional().describe('Why this size shows the cue better than the alternative.'),
  landing: landingSchema.nullable().optional(),
  feel: nonEmpty.nullable().optional().describe('What the viewer expects and how the visible cue changes that feeling.'),
  info: nonEmpty.nullable().optional().describe('What the viewer learns and who notices it first.'),
};
const storyCardSchema = z.object({
    ...viewerIntent,
    cameraWork: shotCameraWorkInputSchema.optional().describe('For continuous shots, state camera.static with a reason, or one move with its cue, target, path, end, speed and reason.'),
    moments: momentsSchema.optional(), boundaryBefore: boundaryBeforeSchema.optional(),
    pictureBeat: nonEmpty.nullable().optional().describe('Legacy single picture key. For version 2 use moments[].beatKey on the shot that covers the run.'),
    guideFrames: guideFramesSchema.optional(),
    motionReferencePaths: sceneVideoDirectionSchema.shape.motionReferencePaths.nullable().describe('Shot motion files relative to storyboard. For premium action use motion/<shot>-cuboid.mp4. Pass null to clear.'),
    actionGuides: actionGuidesSchema.nullable().optional().describe('Ordered production stills for one continuous gateway H3 shot (matching guideFrames[].id, momentIds[0], guide-N or path, starting with the opening). Pass null to restore the default picture selection.'),
    openingSound: openingSoundSchema.optional(),
    id: shotIdSchema.optional().describe('Revise this shot; without it a new shot is added at the end of its scene'),
    scene: z.number().int().positive().describe('The scene number — written first with story_scene'),
    place: nonEmpty.optional(), locationId: nonEmpty.optional(),
    summary: nonEmpty.describe('The story this shot tells, in one sentence'),
    referenceImage: nonEmpty.optional().describe("Shot composition image for a scene-owned video. The first card may use the scene opening. On a shot-video board, the start image this shot's call opens on."),
    duration: z.number().finite().positive().nullable().optional().describe("On a shot-video board, the seconds of a staged action that runs longer than the shot's lines: the shot's own call is sized from its lines, never shorter, on the model's clip grid. null removes a typed length. On other boards a legacy edit duration: set the total on the scene or part."),
    transitionCue: transitionCueSchema.nullable().optional(),
    timeline: shotTimelineSchema.optional(),
  }).strict().refine(card=>card.duration == null || !card.timeline, 'Choose duration or an exact timeline');
export const storyShotSchema = z.object({
  path: outlinePath,
  expectedSha256:reviewedBoardSchema, proposalId:reviewedBoardSchema, actionSpec:actionSpecSchema.nullable().optional(), preserveAction:z.boolean().optional(), actionRehearsal:z.record(z.unknown()).optional(),
  completeScene: z.number().int().positive().optional(),
  shots:z.array(storyCardSchema),
}).strict().refine(input => input.shots.length > 0 || input.completeScene !== undefined, 'Supply shot stories or complete a scene picture plan');

export const compositionPreviewSchema = z.object({
  path:outlinePath, sceneNo:z.number().int().positive(), expectedSha256:reviewedBoardSchema.unwrap(),
  draft:z.array(storyCardSchema).min(1).optional(), actionSpec:actionSpecSchema.nullable().optional(), preserveAction:z.boolean().optional(), actionRehearsal:z.record(z.unknown()).optional(),
}).strict();

// Preview and confirmation must hash exactly the same nested direction.
function shotDirectionPatch(old:Shot|undefined, changes:Record<string,unknown>, moments:Shot['moments'], guides:NonNullable<Shot['visual']>['guideFrames'], scene?:Scene) {
  const entries = Object.entries(changes).filter(([,value])=>value!==undefined);
  if (!entries.length && !(old?.shot?.feel && (moments || guides))) return {};
  const shot = {...old?.shot} as NonNullable<Shot['shot']>;
  for (const [key,value] of entries) {
    if (value === null) delete shot[key];
    else shot[key] = value;
  }
  const opening = (moments ?? old?.moments)?.[0]?.visible;
  const frames = guides ?? old?.visual?.guideFrames;
  const view = old?.visual?.camera?.view as ShotView|undefined;
  if (changes.size || changes.why !== undefined) delete shot.autoSize;
  if (changes.size && changes.size !== old?.shot?.size && !changes.why) delete shot.why;
  if (changes.size && view && shot.size) {
    const views = shotViewContract();
    const conflicts = views.framingConflicts(shot.size,view,'',views.withoutPeople(old));
    if (conflicts.length) throw new Error('shot_framing_conflict: '+old?.id+' '+conflicts.join('. '));
  }
  if (opening && !view && !changes.size && changes.why !== null && (moments || guides))
    applyIntentSize(shot,old,opening,frames,scene,moments);
  return {shot};
}

// This opt-in patch can fill missing cues without rewriting existing movement. Ordinary rewrites use a new review.
function checkActionMerge(before:Shot,after:Shot){
  // The cue text has no effect on picture identity. Require the same guides and inspection records.
  const rest=({moments,...card}:Shot)=>card;
  if(!isDeepStrictEqual(rest(before),rest(after)))throw new Error('action_changed: this change also affects non-action fields. Review it as a new draft.');
}
function checkPreservedAction(win:Board,input:z.infer<typeof compositionPreviewSchema>){
  const run=rehearsalSchema.parse(input.actionRehearsal);
  if(run.tool==='google_flow_frames'||run.tool==='google_flow_ingredients')
    throw new Error('action_changed: the Flow editor has no managed shot timing. Rehearse offline and review the editor diff.');
  if(run.shots?.some(shot=>shot.beats.some(beat=>beat.support)))
    throw new Error('action_changed: omit support for an additive edit. Keep the existing visible text verbatim.');
  if(run.boardRevision!==input.expectedSha256 || !!run.initialTracks?.length===!!run.resetReason || run.standalone)
    throw new Error('action_changed: supply current boardRevision and either initialTracks or resetReason');
  const result=rehearse(run);
  const selection=sceneVideoTiming(win,timingEpisode(scenesPath(input.path)),input.sceneNo);
  const owner=win.STRUCTURE?.scenes.find(s=>s.no===input.sceneNo);
  const cards=(win.SCENES??[]).filter(c=>c.scene===input.sceneNo && !['outro','broll'].includes(c.type));
  checkRehearsalKinds(run,owner?.videoDirection?.actionKind);
  const {shotCoverageSeconds}=loadFromHere(CONTRACT_FILE);
  if(run.pace!==owner?.videoDirection?.actionPace || cards.some((card,i)=>{
    const row=selection.find(r=>r.shotIds.includes(card.id));
    if(!row?.fps)return true;
    const seconds=shotCoverageSeconds(card,row.fps);
    return !seconds || run.shots?.[i]?.duration!==seconds || seconds>row.knownSeconds+1e-6;
  }))throw new Error('action_changed: repeat the stored pace and per-card duration before provider rounding');
  if(!selection.length || selection.some(row=>!row.tool || row.tool!==result.route.tool || row.model!==result.route.model ||
    row.status==='not_verified' || row.status==='split_required' || !matchesRehearsalUnit(run,row)) ||
    !isDeepStrictEqual(selection.flatMap(r=>r.shotIds),cards.map(c=>c.id))||
    result.actionPace && result.actionPace!==owner?.videoDirection?.actionPace)
    throw new Error('action_changed: rehearse the current route, grouping and pace');
  const patch=input.draft?.map(c=>({id:c.id,moments:c.moments?.map(({id,visible,actionCue})=>({id,visible,...(actionCue && {actionCue})}))}));
  if(!result.proposals.length || !isDeepStrictEqual(result.proposals,patch))
    throw new Error('action_changed: resolve conflicts and match the complete rehearsal');
  const invalid=()=>{throw new Error('action_changed: keep the ordered cards, summaries, moments, original visible text and populated cues');};
  if(!shotComposition().composed(win)||!cards.length||input.draft?.length!==cards.length) return invalid();
  for(const [i,card] of cards.entries()){
    const {id,scene,summary,moments,...extra}=input.draft[i];
    if(!id||card.id!==id||card.scene!==scene||card.summary!==summary||Object.keys(extra).length||
        !moments?.length||card.moments?.length!==moments.length)return invalid();
    for(const [j,{visible,actionCue,...rest}] of moments.entries()){
      const {visible:before,actionCue:prior,...original}=card.moments[j];
      if(!isDeepStrictEqual(rest,original)||visible!==before||
        prior?.response && prior.response!==actionCue?.response||
        prior?.consequence && prior.consequence!==actionCue?.consequence)return invalid();
    }
  }
}

function shotActionGuidesPatch(old:Shot|undefined, actionGuides:readonly string[]|null|undefined, motionReferencePaths:readonly string[]|null|undefined) {
  if (actionGuides === undefined && motionReferencePaths === undefined) return {};
  const next = {...old?.videoDirection};
  if (actionGuides === null) delete next.actionGuides;
  else if (actionGuides) next.actionGuides = [...actionGuides];
  if (motionReferencePaths === null) delete next.motionReferencePaths;
  else if (motionReferencePaths) next.motionReferencePaths = [...motionReferencePaths];
  if (next.actionGuides && next.motionReferencePaths) throw new Error('action_guides_scope: clear the previous shot reference selection before switching routes.');
  return {videoDirection:Object.keys(next).length ? next : undefined};
}

export function previewShotComposition(input:z.infer<typeof compositionPreviewSchema>) {
  const {win,sha256} = readBoard(input.path);
  if (sha256 !== input.expectedSha256) throw new Error('head_moved: reread storyboard');
  if(input.preserveAction!==true && input.actionRehearsal)throw new Error('Use preserveAction with actionRehearsal');
  if(input.preserveAction)checkPreservedAction(win,input);
  const draft = input.draft?.map(({guideFrames, actionGuides, motionReferencePaths, cameraWork, size, feel, info, why, landing, ...entry}) => {
    const key = entry.moments?.[0]?.beatKey;
    const old = win.SCENES?.find(c => entry.id ? c.id === entry.id :
      c.scene === entry.scene && !!key && shotComposition().keys(c).includes(key));
    if (entry.scene !== input.sceneNo || entry.id && old?.scene !== entry.scene)
      throw new Error('shot_composition_scope: preview the complete ordered shots of one scene');
    const card = {type:'points', ...old, ...entry, ...shotDirectionPatch(old, {cameraWork,size,feel,info,why,landing},entry.moments,guideFrames,win.STRUCTURE?.scenes.find(s=>s.no===entry.scene)),
      ...shotActionGuidesPatch(old, actionGuides, motionReferencePaths),
      ...(guideFrames ? {visual:{...old?.visual,guideFrames}} : {})} as Shot;
    if (card.videoDirection === undefined) delete card.videoDirection;
    if(input.preserveAction && old)checkActionMerge(old,withMomentGuides(card));
    if (entry.duration === null) delete card.duration;
    if (entry.timeline) {
      const fps = win.STRUCTURE?.scenes.find(s => s.no === entry.scene)?.videoDirection?.fps ?? 24;
      card.duration = (entry.timeline.endFrame - entry.timeline.startFrame) / fps;
      delete card.transitionCue;
    }
    return card;
  });
  if(input.actionSpec===null){
    const scene=win.STRUCTURE?.scenes.find(s=>s.no===input.sceneNo);
    const cards=win.SCENES?.filter(c=>c.scene===input.sceneNo);
    if(!scene?.actionSpec||input.preserveAction||!draft||!cards||draft.length!==cards.length||
       draft.some((c,i)=>c.id!==cards[i].id||actionDigest(c.moments)!==actionDigest(cards[i].moments)))
      throw Error('action_spec_conflict: exit with the complete original performance');
  }
  if(input.actionSpec){
    if(input.preserveAction||!draft)throw Error('action_spec_conflict: use a separate reviewed rewrite');
    checkProjection(win,input.sceneNo,input.actionSpec,draft);
  }
  const draftCards = draft?.map(withMomentGuides);
  const timingBoard: Board = draftCards
    ? {
        ...win,
        SCENES: (() => {
          const existing = win.SCENES ?? [];
          const out: Shot[] = [];
          let inserted = false;
          for (const c of existing) {
            if (c.scene === input.sceneNo && !['outro', 'broll'].includes(c.type)) {
              if (!inserted) { out.push(...draftCards); inserted = true; }
            } else {
              out.push(c);
            }
          }
          if (!inserted) out.push(...draftCards);
          return out;
        })(),
      }
    : win;
  const context=sceneTimingContext(timingBoard,timingEpisode(scenesPath(input.path)));
  const preview=compositionPreview(win,sha256,input.sceneNo,draftCards,context.rows,dirname(scenesPath(input.path)),context);
  if(input.actionSpec!==undefined && preview.proposalId)preview.proposalId=actionDigest(['actionSpec.v1',preview.proposalId,input.actionSpec]);
  if(input.preserveAction && preview.proposalId)preview.proposalId=createHash('sha256').update('preserveAction:'+preview.proposalId+JSON.stringify(rehearsalSchema.parse(input.actionRehearsal))).digest('hex');
  const projectedBoard={...win,SCENES:win.SCENES?.map(c=>draft?.find(d=>d.id===c.id)??c)};
  if(input.actionSpec!==undefined)return {...preview,actionChange:{mode:input.actionSpec?'adopt or revise':'exit',
    clearPromptIds:win.SCENES?.filter(c=>c.scene===input.sceneNo&&c.videoDirection?.prompt&&actionSlice(win.STRUCTURE?.scenes.find(s=>s.no===c.scene),c.id,win)!==
      actionSlice({no:input.sceneNo,actionSpec:input.actionSpec??undefined},c.id,projectedBoard)).map(c=>c.id)}};
  return preview;
}

const emptyStructure = (): Structure => ({ version: STRUCTURE_VERSION, sequences: [], scenes: [] });
function readOutline(path: string): { win: Board; st: Structure; sha256: string } {
  const file = scenesPath(path);
  requireReadyProject(dirname(file));
  const { win, sha256 } = existsSync(file) ? readBoard(file) : { win: {} as Board, sha256: createHash('sha256').digest('hex') };
  return { win, st: win.STRUCTURE ?? emptyStructure(), sha256 };
}
function writeOutline(path: string, sha256: string, win: Board, structure: Structure, shots?: Shot[], language?: string, opening?: OpeningPlan, hookChange?: HookChange, titlePlan?: TitlePlan, sceneGlobals?: Record<string, unknown>, expectedBoardRevision?: string, adoption: {id:string;guards:Record<string,string|null>;imageEdit?: ImageEdit} | false = false, actionScene?:number): ApplyResult {
  // A board the story tools start is story-first: every writer keeps its layer order (structure-contract.js).
  // Inside an episode it also starts on the episode's saved canvas and production choice, the handoff
  // project_manage gives a new board; without it the board reads as the 9:16 default.
  const savedStory = win.STORY as { language?: unknown; audienceSoundVersion?: number } | undefined;
  // A generic board can carry the scene-sound version before the story tools have started its story.
  const generic = !savedStory || (savedStory.audienceSoundVersion === 1 && Object.keys(savedStory).length === 1);
  const enrollingArchive = hookChange?.previous === null && !!win.SCENES?.length;
  const story = generic && !enrollingArchive ? undefined : savedStory ?? {};
  const file = scenesPath(path);
  const episode = story ? undefined : workflowEpisode(dirname(file));
  if (episode && !existsSync(file) && basename(dirname(episode)) === 'episodes') {
    const project = requireReadyProject(episode);
    if (dirname(episode) !== project.paths.episodes) throw new Error('project_setup_required: choose the project for this episode channel');
    manageProject({ action: 'episode', workspace: project.workspace, topic: basename(episode) });
  }
  const handoff = episode ? episodeHandoff(episode) : undefined;
  // The story's language is recorded once: the author's, else the saved languages.speech. A board keeps the one it has,
  // and one written before the record existed is in the language of its shots, not of today's request.
  const speech = language ?? handoff?.LANGUAGES?.speech;
  const written = !!win.SCENES?.length;
  const takesLanguage = !!language && story?.language === undefined && !written;
  const editorial = { ...(opening ? { opening } : {}), ...(titlePlan ? { titlePlan } : {}) };
  const globals = story ? (takesLanguage || opening || titlePlan ? { STORY: { ...story, ...(takesLanguage ? { language } : {}), ...editorial } } : undefined) : {
    STORY: { version: 'story-v2', authoring: 'story-first', ...(!written ? {sceneCameraVersion:2, shotBoundaryVersion:1, scenePlaceVersion:1, wholeSetVersion:1, pictureCoverageVersion:1, scenarioContinuityVersion:1, actionDecisionVersion:1, actionPolicyVersion:1} : {}), ...(speech ? { language: speech } : {}), ...editorial },
    ...(handoff?.FORMAT && win.FORMAT === undefined ? { FORMAT: handoff.FORMAT } : {}),
    ...(handoff?.PRODUCTION && win.PRODUCTION === undefined ? { PRODUCTION: handoff.PRODUCTION } : {}),
    // A type that applies clichés by default starts with an open record, so each write says it is undecided
    // (cliche-use.md). Boards written before this record, and other types, get one when a use is recorded.
    ...(win.CLICHES === undefined && !written ? clicheStamp(win.PRODUCTION ?? handoff?.PRODUCTION) : {}),
  };
  // The saved board will be read again for its guarded write. Preserve the identity of timelines this writer carried intact.
  const oldCards = new Map((win.SCENES ?? []).map(card => [card.id, card]));
  const carriedTimelines = new Set(shots?.flatMap(card => {
    const old = oldCards.get(card.id);
    return card.id && old && old.performance === card.performance && old.narration === card.narration ? [card.id] : [];
  }));
  const result = applyStoryboard({
    path, expectedSha256: sha256, expectedBoardRevision, draft: true, dryRun: false, structure,
    ...(shots?.length ? { set: { structure, shots } } : {}),
    ...(globals || sceneGlobals ? { globals: { ...globals, ...sceneGlobals } } : {}),
  }, { outline: true, cliches: true, ...(adoption && {completingShotImage:adoption.id,imageGuards:adoption.guards,imageEdit:adoption.imageEdit}), actionScene, hookChange: { ...hookChange, defaultFactors: handoff?.hookFactors }, carriedTimelines });
  const kept = !language || !story ? undefined
    : story.language !== undefined ? (story.language !== language ? `this board is written in "${String(story.language)}"` : undefined)
    : written ? 'this board has shots and no recorded language, so its language is the one they are written in' : undefined;
  return kept
    ? { ...result, findings: [...result.findings, { level: 'warn', where: 'STORY', what: `story_language: ${kept}; "${language}" was not applied — a board keeps its language` }] }
    : result;
}

export function writeStorySequences(args: z.infer<typeof storySequenceSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  requireEpisodeCast(args.path, win);
  const sequences = mergeSequences(st.sequences,args.sequences);
  if (!win.STRUCTURE) {
    const scenario=join(dirname(scenesPath(args.path)),'scenario.md');
    if (existsSync(scenario) && readFileSync(scenario,'utf8').includes('```scenario-json')) {
      const data=loadFromHere(join(REFERENCES_DIR,'scenario-v2.js')).readContract(readFileSync(scenario,'utf8'));
      if (['fiction','adapted'].includes(data?.kind)) st.version='structure-v2';
    }
  }
  for (const q of sequences) if (args.sequences.some(item=>item.id===q.id) &&
      (!q.title || (!q.purpose && !q.steps?.goal))) throw Error('sequence_outline: include title and purpose or goal');
  if (win.STRUCTURE && (st.version==='structure-v2' || sequences.some(hasSequencePlan)) && args.expectedSha256!==sha256)
    throw Error('head_moved: pass the current expectedSha256 for a sequence edit');
  // The payoff is one of the sequence's own scenes (storyboard_check); before its scenes exist there is nothing to compare.
  const ranges = sequences.some(q => q.fromShot) ? contract().sequenceRanges({...win, STRUCTURE:{...st, sequences}}).ranges : [];
  const notes: Finding[] = sequences.filter((q) => q.payoff !== undefined && q.scenes.length && !(ranges.find(r => r.id === q.id)?.sceneNumbers ?? q.scenes).includes(q.payoff))
    .map((q) => ({ level: 'warn', where: `sequence ${q.id}`, what: `payoff names scene ${q.payoff}, which is outside this sequence — fix it with story_sequence or story_scene` }));
  const boardDir = dirname(scenesPath(args.path));
  if (workflowEpisode(boardDir) && readCast(boardDir).length) {
    for (const row of characterPanels().incompleteSheets(boardDir)) {
      if (!row.accepted && !row.required.length && row.missing.includes('side')) {
        notes.push({
          level: 'warn',
          code: 'character_side_missing',
          where: row.character,
          what: `${row.character} has no side sheet panel. Make all four panels (face, front, side, back) for a new character with character_panel; for an existing sheet, confirm whether to complete it or continue before drawing.`,
        });
      }
    }
  }
  if (args.expectedSha256 !== undefined && args.expectedSha256 !== sha256) throw new Error('head_moved: reread storyboard');
  const hookChange = { requested: args.primaryHookType, hookFactors: args.hookFactors, expectedSha256: args.expectedSha256,
    ...(args.previousPrimaryHookType !== undefined ? { previous: args.previousPrimaryHookType } : {}) };
  const result = writeOutline(args.path, sha256, win, { ...st, sequences }, undefined, args.language, args.opening, hookChange, args.titlePlan);
  return { ...result, findings: [...result.findings, ...notes] };
}

/** Split at a stable shot ID and assign scene numbers in playback order across sequences. */
function splitStoryScene(args: z.infer<typeof storySceneSchema>, win: Board, st: Structure) {
  const {beforeShot, newSceneNo:requestedNo} = args.split!;
  const ordered = readAuthoringStatus(timingEpisode(scenesPath(args.path)), win).tracked;
  const shots = win.SCENES ?? [];
  const first = shots.find(shot => shot.id === beforeShot);
  const source = st.scenes.find(scene => scene.no === first?.scene);
  if (!first || !source) throw new Error('scene_split_boundary: name an existing shot in a storyboard scene');
  if (shots.find(shot => shot.scene === source.no)?.id === beforeShot) {
    const newSceneNo = source.no;
    const group = st.sequences.find(q => q.scenes.includes(newSceneNo));
    const previous = group?.scenes[group.scenes.indexOf(newSceneNo) - 1];
    const pair = [previous,newSceneNo].map(no => args.scenes.find(scene => scene.no === no));
    const same = pair.every(scene => scene && scene.sequence === group?.id &&
      (ordered || scene.videoDirection?.prompt) && scene.videoDirection?.prompt === st.scenes.find(saved => saved.no === scene.no)?.videoDirection?.prompt);
    if (same && (requestedNo === undefined || requestedNo === newSceneNo)) return {shots,baseScenes:st.scenes,globals:{},scenes:args.scenes.map(scene => ({...scene,videoDirection:scene.videoDirection && {
      ...st.scenes.find(saved => saved.no === scene.no)?.videoDirection,...scene.videoDirection}})),sequences:st.sequences};
    throw new Error('scene_split_boundary: split between two existing shots');
  }
  const order = st.sequences.flatMap(sequence => sequence.scenes);
  const index = order.indexOf(source.no);
  if (index < 0) throw new Error('scene_split_boundary: the shot must belong to a sequence');
  const leftNo = index + 1, newSceneNo = leftNo + 1;
  if (requestedNo !== undefined && requestedNo !== newSceneNo)
    throw new Error('scene_split_number: use ' + newSceneNo + ' for the second part; later scenes move forward in playback order');
  const numbers = new Map(order.map((no, i) => [no, i + (i > index ? 2 : 1)]));
  const members = shots.filter(shot => shot.scene === source.no), boundary = members.indexOf(first);
  if (first.timeline?.transitionCue || first.transitionCue)
    throw new Error('scene_split_transition: ' + first.id + ' needs its preceding shot for the authored transition cue. Choose another boundary.');
  const sequence = st.sequences.find(sequence => sequence.scenes.includes(source.no));
  const left = args.scenes.find(scene => scene.no === leftNo), right = args.scenes.find(scene => scene.no === newSceneNo);
  if (!sequence || !left || !right || left.sequence !== sequence.id || right.sequence !== sequence.id)
    throw new Error('scene_split_prompts: supply both scene records in the original sequence');
  if (!ordered && (!left.videoDirection?.prompt || !right.videoDirection?.prompt))
    throw new Error('scene_split_prompts: supply both complete prompts for this legacy board');
  if (source.videoDirection?.audio && (!left.videoDirection?.audio || !right.videoDirection?.audio ||
      left.videoDirection.audio.path === right.videoDirection.audio.path))
    throw new Error('scene_split_audio: supply the two edited scene tracks');
  const fps = source.videoDirection?.fps ?? 24;
  if ((left.videoDirection?.fps ?? fps) !== fps || (right.videoDirection?.fps ?? fps) !== fps)
    throw new Error('scene_split_timing: keep the frame rate of the existing shot timings');
  const {renumberSceneNotes, rebaseStoryboardKeyframes, splitOpening} = loadFromHere(join(REFERENCES_DIR, 'split-reference-scenes.js')) as {
    renumberSceneNotes(board: Board, numbers: Map<number, number>): Record<string, unknown>;
    rebaseStoryboardKeyframes(visual: Shot['visual'], shotStart: number, offset: number, fps: number): Shot['visual'];
    splitOpening(shot: Shot): string | undefined;
  };
  const moved = new Map<Shot, number>();
  let seconds = 0;
  for (const [position, shot] of members.entries()) {
    if (position >= boundary) moved.set(shot, shot.timeline?.startFrame ?? Math.round(seconds * fps));
    seconds += shot.duration ?? 0;
  }
  const offset = moved.get(first)!;
  const revised = shots.map(shot => {
    const start = moved.get(shot);
    if (start === undefined) return shot.scene === undefined ? shot : {...shot,scene:numbers.get(shot.scene) ?? shot.scene};
    const tl = shot.timeline;
    if (tl && tl.startFrame < offset) throw new Error('scene_split_timing: inconsistent shot timeline');
    const timeline = tl && {...tl,startFrame:tl.startFrame-offset,endFrame:tl.endFrame-offset,
      ...(shot === first ? {transition:'open' as const} : {}),
      ...(tl.images ? {images:tl.images.map(pin => ({...pin,frame:pin.frame-offset}))} : {}),
      ...(tl.dialogueCues ? {dialogueCues:tl.dialogueCues.map(cue => ({...cue,frame:cue.frame-offset}))} : {})};
    const visual = rebaseStoryboardKeyframes(shot.visual, start, offset, fps);
    return {...shot,scene:newSceneNo,...(shot === first ? {transition:undefined} : {}),
      ...(timeline ? {timeline} : {}),...(visual !== shot.visual ? {visual} : {})};
  });
  const keyframes = source.videoDirection?.keyframes ?? [];
  const opening = splitOpening(first);
  const leftFrames = left.frames ?? (source.frames ? {start:source.frames.start} : undefined);
  const rightFrames = right.frames ?? {start:opening,...(source.frames?.end ? {end:source.frames.end} : {})};
  const parts = args.scenes.map(scene => {
    if (scene !== left && scene !== right) return scene;
    if (source.pictureBeats?.length && scene.pictureBeats === undefined) {
      const group = scene.no === leftNo ? members.slice(0, boundary) : members.slice(boundary);
      if (source.pictureBeats.some(beat => !members.some(shot => shotComposition().keys(shot).includes(beat.key))))
        throw new Error('picture_plan_split: assign outstanding picture beats to the two scene plans in this split');
      scene = {...scene, pictureBeats:source.pictureBeats.filter(beat => group.some(shot => shotComposition().keys(shot).includes(beat.key)))};
    }
    const direction = scene.videoDirection;
    const pins = scene.no === leftNo ? keyframes.filter(pin => pin.frame < offset) :
      keyframes.filter(pin => pin.frame > offset).map(pin => ({...pin,frame:pin.frame-offset}));
    if (scene.no === newSceneNo && keyframes.some(pin => pin.frame === offset && pin.path !== rightFrames.start))
      throw new Error('scene_split_timing: use the former boundary keyframe as the new scene opening');
    if (!direction && pins.length) throw new Error('scene_split_timing: supply scene direction for the retained keyframes');
    return {...scene,...(source.render && !scene.render ? {render:source.render} : {}),frames:scene.no === leftNo ? leftFrames : rightFrames,
      videoDirection:direction && {...direction,fps,...(!direction.keyframes && pins.length ? {keyframes:pins} : {})}};
  });
  const sequences = st.sequences.map(q => ({...q,
    scenes:q.scenes.flatMap(no => no === source.no ? [leftNo, newSceneNo] : [numbers.get(no)!]),
    ...(q.payoff !== undefined ? {payoff:numbers.get(q.payoff) ?? q.payoff} : {})}));
  const baseScenes = st.scenes.map(scene => ({...scene, no:numbers.get(scene.no) ?? scene.no,
    ...(scene.referenceSplitFrom ? {referenceSplitFrom:numbers.get(scene.referenceSplitFrom) ?? scene.referenceSplitFrom} : {})}));
  return {shots:revised, scenes:parts, sequences, baseScenes, globals:renumberSceneNotes(win,numbers)};
}

function assertArchivedSceneDrafts(next: {prompt:string}[] | undefined, previous: {prompt:string}[] | undefined, win: Board) {
  if (!next?.length || sameShape(next) === sameShape(previous)) return;
  if (shotVideo().isShotVideo(win))
    throw new Error('video_prompt_deferred: archived promptDrafts are read-only. On this board a prompt belongs to one shot: save it with prompt_write and part set to the shot id.');
  if (new Set(next.map(draft => draft.prompt)).size > 1)
    throw new Error('scene_split_required: save one complete videoDirection.prompt covering every ordered shot in the scene. Archived promptDrafts are read-only.');
  throw new Error('video_prompt_deferred: archived promptDrafts are read-only. Save the production prompt in videoDirection.prompt.');
}

/** Use the same guarded write for an empty v2 plan and the legacy v1 conversion. */
function raiseShotVideo(args: z.infer<typeof storySceneSchema>): ApplyResult {
  if (args.scenes.length || args.split || args.sceneCameraVersion)
    throw new Error('shot_video_version: raise the board in a write of its own (scenes: []), then edit its scenes and shots');
  const { win, sha256 } = readOutline(args.path);
  const { raiseToShotVideo } = loadFromHere(join(REFERENCES_DIR, 'shot-video-raise.js')) as {
    raiseToShotVideo(board: Board): {board: Board; report: ApplyResult['shotVideoRaise']};
  };
  // Attempts, approvals and selected takes are counted per call, so a board with takes keeps the calls they were made for.
  const jobsFile = join(timingEpisode(scenesPath(args.path)), '.work/video-routing/state.json');
  const jobs = existsSync(jobsFile) ? Object.keys(JSON.parse(readFileSync(jobsFile, 'utf8')).jobs ?? {}).length : 0;
  if (jobs) throw new Error('shot_video_raise_unsupported: this episode already has ' + jobs + ' video job' + (jobs > 1 ? 's' : '') +
    ' planned per scene or part, and their attempts, approvals and selected takes are counted by those calls. Raise a board before its first take.');
  if (args.shotVideoVersion === 2 && win.SCENES?.some(c => !['outro','broll'].includes(c.type)))
    throw new Error('shot_video_raise_unsupported: preview existing shots and restage them before switching to version 2.');
  const { board, report } = raiseToShotVideo(win);
  if (args.shotVideoVersion === 2) board.STORY = {...board.STORY as object,shotVideoVersion:2,shotBoundaryVersion:1};
  const result = writeOutline(args.path, sha256, win, board.STRUCTURE as Structure, board.SCENES, undefined, undefined, undefined, undefined,
    {STORY:board.STORY}, args.expectedBoardRevision);
  return {...result, shotVideoRaise:report};
}

export function writeStoryScenes(args: z.infer<typeof storySceneSchema>, requireSceneCast = false): ApplyResult {
  if (args.shotVideoVersion) return raiseShotVideo(args);
  if (!args.scenes.length) throw new Error('story_scene: give at least one scene');
  const { win, st, sha256 } = readOutline(args.path);
  requireEpisodeCast(args.path, win);
  if (!st.sequences.length) throw new Error('story_order: write the sequences first with story_sequence');
  let { sequences, scenes } = st;
  const split = args.split && splitStoryScene(args, win, st);
  if (split) { sequences = split.sequences; scenes = split.baseScenes; }
  for (const { sequence, parts, ...scene } of split?.scenes ?? args.scenes) {
    if (!sequences.some((q) => q.id === sequence)) throw new Error(`story_order: sequence ${sequence} does not exist — write it with story_sequence`);
    const members = (split?.shots ?? win.SCENES)?.filter(shot => shot.scene === scene.no) ?? [];
    if (scene.videoDirection?.oneTake && members.length > 1) throw new Error('scene_one_take: this scene already has multiple shot cards');
    const existing = scenes.find(old => old.no === scene.no);
    assertArchivedSceneDrafts(scene.videoDirection?.promptDrafts, existing?.videoDirection?.promptDrafts, win);
    if (requireSceneCast && !existing && scene.speakers === undefined)
      throw new Error('scene_speakers_required: list the speakers when creating a scene, or use [] for a silent scene');
    const first = members[0];
    const anchors = scene.frames ?? existing?.frames ?? (scene.speakers !== undefined ? {} : undefined);
    const opening = anchors?.start ?? first?.timeline?.images?.find(image => image.role === 'start')?.path ??
      (anchors === undefined ? (first?.visual?.frames as { start?: string } | undefined)?.start : undefined);
    const frame = (scene.videoDirection || scene.frames !== undefined && existing?.videoDirection) && opening ? resolve(dirname(scenesPath(args.path)), opening) : undefined;
    const pin = frame ? { videoOpeningSha256: createHash('sha256').update(readFileSync(frame)).digest('hex') } : {};
    const revised = { ...existing, ...scene, timeCue: scene.timeCue === null ? undefined : scene.timeCue ?? existing?.timeCue, ...(scene.videoDirection && existing?.videoDirection?.promptDrafts ? { videoDirection: { ...scene.videoDirection, promptDrafts: existing.videoDirection.promptDrafts } } : {}), ...(scene.directionDefaults ? {directionDefaults:{...existing?.directionDefaults,...scene.directionDefaults}} : {}), ...(anchors ? {frames:anchors} : {}), ...pin };
    if (anchors !== undefined && !opening) delete revised.videoOpeningSha256;
    if (parts === null) delete revised.parts;
    else if (parts) revised.parts = parts;
    scenes = upsertBy(scenes, [revised], 'no');
    sequences = sequences.map((q) => q.id === sequence
      ? (q.scenes.includes(scene.no) ? q : { ...q, scenes: [...q.scenes, scene.no] })
      : { ...q, scenes: q.scenes.filter((no) => no !== scene.no) });
  }
  if (split) scenes.sort((a,b) => a.no - b.no);
  if (args.sceneCameraVersion && sceneCameraVersion(win) < 1)
    throw new Error('scene_camera_version: this board has no scene-owned camera to raise. sceneCameraVersion 2 follows version 1.');
  const raise = args.sceneCameraVersion && sceneCameraVersion(win) < 2 ? {STORY:{...win.STORY as object, sceneCameraVersion:2}} : undefined;
  return writeOutline(args.path, sha256, win, { ...st, sequences, scenes }, split?.shots, undefined, undefined, undefined, undefined,
    raise || split?.globals ? {...split?.globals, ...raise} : undefined, args.expectedBoardRevision);
}

function scenarioContinuity(file: string, win: Board) {
  const reader = loadFromHere(join(REFERENCES_DIR, 'scenario-continuity.js')) as {
    readScenarioContinuity(directory: string, board: Board): {source:string; status:string; links:unknown[]; promiseCoverage:{findings:Finding[]}; findings:Array<Finding & {scenes:number[]}>};
  };
  return reader.readScenarioContinuity(dirname(file), win);
}

const actionExchanges = () => loadFromHere(join(REFERENCES_DIR, 'action-exchanges.js')) as {
  bindActionLead(scene:unknown,prompt:string,legacy?:boolean,authored?:boolean,cards?:Shot[]):string;
  sceneIssue(scene: Scene, cards: Shot[], story?: unknown): {code: string; what: string; words?: string[]} | undefined;
  introduced(issue: {code: string} | undefined, before: {code: string} | undefined): boolean;
  advice(scene: Scene, cards: Shot[]): string[];
  missingShots(scene: Scene, cards: Shot[]): string[];
  phaseOf(scene: Scene | undefined, card: Shot): {exchange: string; phase: 'start'|'change'|'reaction'; beat: string; opening: string} | undefined;
  coverage(scene: Scene, cards: Shot[]): Array<{exchange: string; phases: Array<{phase: string; beat: string; shotId: string | null; image: string | null}>}>;
  phaseWords(scene:unknown,phase:string,medium:string):string;
};

function picturePlanAdvice(scene: Scene, win: Board): string[] {
  const action = actionExchanges().advice(scene, (win.SCENES ?? []).filter(card => card.scene === scene.no));
  if (!scene.pictureBeats?.length) {
    return [...action, ...((win.STORY as {pictureCoverageVersion?:number} | undefined)?.pictureCoverageVersion === 1
      ? [`Scene ${scene.no}: plan the visible moments in story_scene.pictureBeats before making its shot pictures.`] : [])];
  }
  const {missing, issues} = pictureCoverage(scene, win.SCENES ?? []);
  return [...action, ...issues, ...(missing.length ? [`Scene ${scene.no} needs pictures for ${missing.join(', ')}. Bind existing cards or use story_shot.completeScene.`] : [])];
}

function pictureCoverage(scene: Scene, shots: Shot[]) {
  const beats = scene.pictureBeats ?? [];
  const members = shots.filter(shot => shot.scene === scene.no && shot.type !== 'broll' && shot.type !== 'outro');
  const bound = members.flatMap(shot => shotComposition().keys(shot).map(pictureBeat => ({id:shot.id,pictureBeat})));
  const keys = beats.map(beat => beat.key);
  const issues: string[] = [];
  let last = -1;
  for (const shot of bound) {
    const rank = keys.indexOf(shot.pictureBeat!);
    if (rank < 0) issues.push(`Unknown picture beat ${shot.pictureBeat} on ${shot.id ?? 'new shot'}`);
    else if (rank <= last) issues.push(`Repeated or out-of-order picture beat ${shot.pictureBeat} on ${shot.id ?? 'new shot'}`);
    if (rank >= 0) last = rank;
  }
  const rows = beats.map(beat => ({...beat, shotId: bound.find(shot => shot.pictureBeat === beat.key)?.id ?? null}));
  const missing = beats.filter(beat => !bound.some(shot => shot.pictureBeat === beat.key)).map(beat => beat.key);
  return {scene: scene.no, beats: rows, missing, issues};
}

export function writeStoryShots(args: z.infer<typeof storyShotSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  requireEpisodeCast(args.path, win);
  if (!st.scenes.length) throw new Error('story_order: write the scenes first with story_scene');
  const composed = shotComposition().composed(win);
  if (args.expectedSha256 && args.expectedSha256 !== sha256) throw new Error('head_moved: reread storyboard');
  if(args.actionRehearsal && !args.preserveAction)throw new Error('action_changed: missing preserveAction');
  if(args.actionSpec!==undefined&&(!args.shots.length||!args.expectedSha256||!args.proposalId))throw Error('shot_plan_stale: preview a complete action scene');
  if(args.preserveAction && !args.proposalId)throw new Error('shot_plan_stale: preview with preserveAction before saving');
  if (args.proposalId) {
    const sceneNo = args.completeScene ?? args.shots[0]?.scene;
    if (!sceneNo || !args.expectedSha256 || !composed || previewShotComposition({path:args.path,
        sceneNo,actionSpec:args.actionSpec,preserveAction:args.preserveAction,actionRehearsal:args.actionRehearsal,expectedSha256:args.expectedSha256,draft:args.shots.length ? args.shots : undefined}).proposalId !== args.proposalId)
      throw new Error('shot_plan_stale: preview this composition again before saving');
  }
  const order = st.sequences.flatMap((q) => q.scenes);
  const shots: Shot[] = Array.isArray(win.SCENES) ? win.SCENES.slice() : [];
  // A new or moved shot plays after the last shot of its scene or of any earlier scene.
  const endOf = (scene: number) => {
    const rank = order.indexOf(scene);
    let at = 0;
    shots.forEach((shot, i) => { if (shot.scene !== undefined && order.indexOf(shot.scene) <= rank) at = i + 1; });
    return at;
  };
  const plannedOpening = (scene: Scene | undefined, key: string | null | undefined): Shot['visual'] => {
    if (scene?.render?.mode && scene.render.mode !== 'generated_video') return undefined;
    const picture = scene?.pictureBeats?.find(beat => beat.key === key)?.opening;
    return picture ? {guideFrames:[{triggers:['opening'], picture}]} : undefined;
  };
  const origin = new Map<Shot, Shot>();
  for (const { id, pictureBeat, guideFrames, actionGuides, motionReferencePaths, transitionCue, cameraWork, size, feel, info, why, landing, ...entry } of args.shots) {
    if (!composed && (cameraWork || entry.moments || entry.boundaryBefore || motionReferencePaths !== undefined || actionGuides !== undefined))
      throw new Error('shot_video_version: select shotVideoVersion 2 before writing camera runs with moments.');
    if (composed && pictureBeat) throw new Error('moment_invalid: use moments on a continuous shot.');
    const owner = st.scenes.find(scene => scene.no === entry.scene);
    if (pictureBeat && !owner?.pictureBeats?.some(beat => beat.key === pictureBeat))
      throw new Error(`picture_plan_key: scene ${entry.scene} has no picture beat ${pictureBeat}`);
    const fps = owner?.videoDirection?.fps ?? 24;
    const timeline = entry.timeline;
    if (timeline && transitionCue) throw new Error('Use timeline.transitionCue on a timed shot');
    const story = {...entry, ...(transitionCue !== undefined ? {transitionCue:transitionCue ?? undefined} : {}),
      ...(timeline ? {duration:(timeline.endFrame - timeline.startFrame) / fps, transitionCue:undefined} : {})};
    if (!order.includes(story.scene)) throw new Error(`story_order: scene ${story.scene} is not in a sequence — write it with story_scene`);
    const firstKey = composed ? entry.moments?.[0]?.beatKey : pictureBeat;
    const boundIndex = firstKey ? shots.findIndex(shot => shot.scene === entry.scene && shotComposition().keys(shot).includes(firstKey)) : -1;
    const index = id ? shots.findIndex(shot => shot.id === id) : boundIndex;
    if (id || index >= 0) {
      if (index < 0) throw new Error(`story_shot: no shot with id ${id} on this board`);
      const [old] = shots.splice(index, 1), revised = { ...old, ...story } as Shot;
      Object.assign(revised,shotDirectionPatch(old,{cameraWork,size,feel,info,why,landing},entry.moments,guideFrames,owner),shotActionGuidesPatch(old,actionGuides,motionReferencePaths));
      if (revised.videoDirection === undefined) delete revised.videoDirection;
      if (story.duration === null) delete revised.duration;
      if (guideFrames) revised.visual = {...old.visual, guideFrames};
      if (pictureBeat && ['broll','outro'].includes(old.type))
        throw new Error('picture_plan_key: bind a picture beat to a main shot in its scene');
      if (pictureBeat && boundIndex >= 0 && index !== boundIndex)
        throw new Error('picture_plan_key: this moment already belongs to another shot');
      if (pictureBeat) revised.pictureBeat = pictureBeat;
      else if (pictureBeat === null || old.scene !== story.scene) delete revised.pictureBeat;
      if (composed) Object.assign(revised,withMomentGuides(revised));
      origin.set(revised, origin.get(old) ?? old);
      shots.splice(old.scene === story.scene ? index : endOf(story.scene), 0, revised);
      continue;
    }
    const visual = guideFrames ? {guideFrames} : plannedOpening(owner, pictureBeat);
    const created = { type: 'points', ...story, ...shotDirectionPatch(undefined,{cameraWork,size,feel,info,why,landing},entry.moments,guideFrames,owner), ...shotActionGuidesPatch(undefined,actionGuides,motionReferencePaths), ...(pictureBeat ? {pictureBeat} : {}), ...(visual ? {visual} : {}) } as Shot;
    if (created.videoDirection === undefined) delete created.videoDirection;
    shots.splice(endOf(story.scene), 0, withMomentGuides(created));
  }
  if (args.completeScene !== undefined) {
    const scene = st.scenes.find(row => row.no === args.completeScene);
    if (!scene?.pictureBeats?.length) throw new Error('picture_plan_missing: write the scene pictureBeats first');
    const coverage = pictureCoverage(scene, shots);
    if (coverage.issues.length) throw new Error('picture_plan_order: ' + coverage.issues.join('. '));
    if (composed && coverage.missing.length)
      throw new Error('moment_missing: group ' + coverage.missing.join(', ') + ' into camera runs with moments. A beat alone never adds a shot.');
    if (!coverage.missing.length && !args.shots.length) {
      const result = applyStoryboard({path:args.path, expectedSha256:sha256, draft:true, dryRun:true});
      result.board?.push(`Scene ${scene.no} already has every planned picture. Stage its shots in Blender and render their staging sheet with location_manage action animatic before shot images.`);
      return result;
    }
    const members = shots.filter(shot => shot.scene === scene.no && !['broll', 'outro'].includes(shot.type));
    if (coverage.missing.length && members.length && !members.some(shot => shot.pictureBeat))
      throw new Error('picture_plan_unbound: bind the existing shots to the moments they already show before adding pictures');
    // Only legacy slots can be filled automatically. A continuous run already owns all its beats.
    let at = endOf(scene.no);
    for (const beat of coverage.missing.length ? [...scene.pictureBeats].reverse() : []) {
      const index = shots.findIndex(shot => shot.scene === scene.no && shot.pictureBeat === beat.key &&
        shot.type !== 'broll' && shot.type !== 'outro');
      if (index >= 0) at = index;
      else {
        const visual = plannedOpening(scene, beat.key);
        shots.splice(at, 0, {type:'points', scene:scene.no, pictureBeat:beat.key, summary:beat.summary,
          ...(visual ? {visual} : {}), ...(scene.locationId ? {locationId:scene.locationId} : {place:scene.place})});
      }
    }
  }
  for (const scene of st.scenes) {
    if (scene.pictureBeats?.length && scene.frames) {
      const before = (win.SCENES ?? []).filter(shot => shot.scene === scene.no);
      const after = shots.filter(shot => shot.scene === scene.no);
      if (scene.frames.start && before[0]?.id && before[0].id !== after[0]?.id) {
        const previous = shots.findIndex(shot => shot.id === before[0].id);
        if (previous >= 0 && !shots[previous].referenceImage) {
          const card = shots[previous], source = card.pictureSources?.scene_start;
          shots[previous] = {...card, referenceImage:scene.frames.start, ...(source?.image === scene.frames.start ?
            {pictureSources:{...card.pictureSources, shot_reference:source}} : {})};
          origin.set(shots[previous], origin.get(card) ?? card);
        }
        delete scene.frames.start;
        delete scene.videoOpeningSha256;
      }
      if (scene.frames.end && before.at(-1)?.id !== after.at(-1)?.id) delete scene.frames.end;
    }
    if (scene.videoDirection?.oneTake && shots.filter(shot => shot.scene === scene.no).length > 1)
      throw new Error('scene_one_take: scene ' + scene.no + ' must keep a single uninterrupted shot');
  }
  // eyeline.matchShot names a position, so it follows its shot through inserts and moves (applyPatch does the same).
  const before = Array.isArray(win.SCENES) ? win.SCENES : [];
  const position = new Map(shots.map((shot, i) => [origin.get(shot) ?? shot, i + 1]));
  const renumbered = shots.map((shot) => {
    const eyeline = shot.shot?.eyeline, target = typeof eyeline?.matchShot === 'number' ? before[eyeline.matchShot - 1] : undefined;
    const at = target ? position.get(target) : undefined;
    return eyeline && at && at !== eyeline.matchShot ? { ...shot, shot: { ...shot.shot, eyeline: { ...eyeline, matchShot: at } } } as Shot : shot;
  });
  if(args.preserveAction)renumbered.forEach((card,i)=>checkActionMerge(before[i],card));
  const actionScene=args.actionSpec!==undefined?args.completeScene??args.shots[0]?.scene:undefined;
  if(args.actionSpec!==undefined){
    const owner=st.scenes.find(s=>s.no===actionScene);
    if(!owner)throw Error('action_spec_conflict: unknown scene');
    const updated={...owner,actionSpec:args.actionSpec??undefined};
    for(const card of renumbered.filter(c=>c.scene===actionScene)){
      if(card.videoDirection?.prompt && actionSlice(owner,card.id,win)!==actionSlice(updated,card.id,{...win,SCENES:renumbered})){
        card.videoDirection={...card.videoDirection};
        delete card.videoDirection.prompt;
        delete card.videoPromptBasis;
      }
    }
    if(args.actionSpec)owner.actionSpec=args.actionSpec;
    else delete owner.actionSpec;
  }
  const result = writeOutline(args.path, sha256, win, st, renumbered,undefined,undefined,undefined,undefined,undefined,undefined,false,actionScene);
  result.board?.push('As each scene takes shape, bind its shot cameras and blocking with location_manage on a complete channel site (whole-location-sets.md) and render its Blender staging sheet (action animatic) before shot images.');
  return result;
}

// ── Music spotting (user directive 2026-11-14) ──────────────────
// Where music plays and where it stays out is decided scene by scene once the lines exist, and
// each decision carries its reason. A scene nobody decided reads `undecided`, so silence is a
// choice somebody made. Nothing waits for this step; the report says what is still open.

type SpottingReport = { scenes: Array<{ scene: number; payoff?: boolean; turn?: boolean }>; undecided: number[]; mismatch: number[]; planned: string[]; playbackFindings: string[]; finalCut: unknown; listening: unknown };
const musicTimeline = () => loadFromHere(join(PLUGIN_ROOT, 'skills/produce/references/music-timeline.js')) as {
  timelineFindings(music: unknown, shots: Shot[]): string[];
  spottingReport(board: Board, directory?:string): SpottingReport;
};
const musicSeconds = z.number().finite().nonnegative();
const cueRoles = z.array(z.enum(['underscore', 'leitmotif', 'ostinato', 'feature', 'stinger'])).nonempty();
const dramaticCue = z.object({
  roles: cueRoles.optional().describe('What the cue does for the audience; roles can coexist. feature is music in front, over a passage without lines. The music brief states what each role needs after the cue\'s own direction'),
  motifSubject: nonEmpty.optional().describe('The person, faction or event a leitmotif stands for, in English: aceBrief names it'),
  worldSource: nonEmpty.optional().describe('The prop or performer that plays this music in the scene, heard by the characters too'),
  sourceScenes: z.array(z.number().int().positive()).nonempty().optional(),
}).strict().refine(v => v.roles || v.worldSource, 'Name a musical role in roles or a source in the scene in worldSource')
  .refine(v => !v.sourceScenes || v.worldSource, {path:['worldSource'], message:'Name the source that will play in these scenes. sourceScenes needs worldSource beside it, for example {worldSource:"the kitchen radio", sourceScenes:[2]}'})
  .refine(v => !v.roles?.includes('leitmotif') || !!v.motifSubject, 'Name the person, threat or event represented by the motif');
const musicAnchorSchema = z.object({ shotId: shotIdSchema, atSeconds: z.union([musicSeconds, z.literal('end')]) }).strict();
const musicSpotSchema = z.object({
    scenes: z.array(z.number().int().positive()).min(1).describe('One scene, or scenes that follow each other and share one unbroken span'),
    decision: z.enum(['score', 'native', 'none']),
    coverage: z.literal('whole_scene').optional().describe('Explicitly sustain the cue through every selected scene'),
    perspective: nonEmpty.optional().describe('Whose experience the audience follows'),
    audienceChange: nonEmpty.optional().describe('What the viewer learns or feels, and when'),
    reason: nonEmpty.describe('Why music plays here, or why this scene stays without it'),
    cue: nonEmpty.optional(),
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/).optional().describe('Stable beat name within a single scene'),
    sync: z.object({ shotId:shotIdSchema, atSeconds:musicSeconds, leadSeconds:musicSeconds, releaseSeconds:musicSeconds }).strict().optional()
      .describe('Observed word or action in the edited shot, music lead before it, and fade duration from it'),
    trigger: nonEmpty.optional().describe('Visible action or exact spoken words used to measure the entrance and release'),
    gain: z.array(z.object({ atSeconds: musicSeconds, gainDb: z.number().finite().min(-60).max(12) }).strict()).optional(),
    start: musicAnchorSchema.optional(), end: musicAnchorSchema.optional(),
    section: nonEmpty.optional().describe('Which bars of the cue this entrance plays, in words, when it is not the opening: "the closing bars, where the figure resolves". The music brief orders the recording with these sections and the edit sets sourceStartSeconds from them once it exists'),
    sourceStartSeconds: musicSeconds.optional(), fadeInSeconds: musicSeconds.optional(), fadeOutSeconds: musicSeconds.optional(),
    gainDb: z.number().finite().min(-60).max(12).optional(),
  }).strict();
const passageSchema = z.object({
  expectedBoardSha256:z.string().regex(/^[a-f0-9]{64}$/),
  removeIds:z.array(nonEmpty).optional(),
  upserts:z.array(musicSpotSchema.extend({id:musicSpotSchema.shape.id.unwrap(), decision:z.literal('score')})).optional(),
  dryDecisions:z.array(z.object({scene:z.number().int().positive(), decision:z.enum(['none','native']), reason:nonEmpty}).strict()).optional(),
}).strict();
export const storyMusicSchema = z.object({
  path: outlinePath,
  cues: z.array(z.object({
    name: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/, 'a cue name starts with a letter and uses letters, digits, _ and -'),
    direction: z.object({
      style: nonEmpty.optional().describe('The idiom of this cue, in English, taken from this episode\'s place, period and genre. It opens the music brief'),
      mood: nonEmpty.optional(), instruments: nonEmpty.optional(), tempo: nonEmpty.optional(), shape: nonEmpty.optional(),
      dialogueSpace: nonEmpty.optional().describe('Only what is particular to this cue. The brief already asks for a clear vocal range where a span covers a spoken line'),
      vocal: nonEmpty.optional().describe('Who sings the lyrics and how, in English'),
    }).strict().refine(value => Object.keys(value).length > 0, 'name at least one musical choice').optional(),
    lyrics: nonEmpty.optional().describe('The words of a sung cue, in the language they are sung in. music_plan returns them beside the brief; they never enter it'),
    identity: dramaticCue.optional(),
    recording: musicRecordingSchema.optional()
      .describe('For a Lyria recording include provider lyria, model, interaction ID as songId, storyboard-relative WAV file and SHA-256'),
    prompt: nonEmpty.optional().describe('Historical cue text for earlier clients'),
    asset: nonEmpty.optional().describe('A channel bed id (assets/audio/bgm/<id>.wav) used as it is'),
    reason: nonEmpty.optional().describe('What this cue does for the story. Omit when attaching a recording to an existing brief.'),
  }).strict().refine(cue => {
    const sources = [cue.direction,cue.prompt,cue.asset].filter(Boolean).length;
    return (sources === 1 && !!cue.reason && !(cue.asset && cue.recording)) || (sources === 0 && !!cue.recording);
  }, { message: 'choose one cue source and reason, or attach a recording to an existing brief' })
    .refine(cue => !cue.lyrics || !!cue.direction, { message: 'lyrics belong to a cue with direction: a sung cue is recorded for this episode' })
    .refine(cue => !cue.direction?.vocal || !!cue.lyrics, { message: 'direction.vocal describes who sings the lyrics: give the cue its lyrics, or leave vocal out' })).optional(),
  spots: z.array(musicSpotSchema).optional(),
  auditions: z.array(z.object({
    spanId:nonEmpty, songId:nonEmpty, sha256:z.string().regex(/^[a-f0-9]{64}$/),
    observedOffset:musicSeconds, use:z.enum(['statement','replay','variation']),
    clock:z.array(z.object({shotId:shotIdSchema,durationSeconds:z.number().positive().finite()}).strict()).nonempty().optional(),
    heard:nonEmpty.describe('What you heard at the turn, including protected dialogue or effects'),
  }).strict()).optional().describe('Audition every selected excerpt, including zero. Give full edited shot lengths in playback order as clock, or name the joined film and omit it.'),
  film: nonEmpty.optional().describe('Receipt of the joined film (join-cut-videos), relative to the episode, e.g. output/ep02-v2.receipt.json. The report then gives each passage its seconds and clock in that cut, and an audition is checked against it and remembers it'),
  replacePassages: passageSchema.optional().describe('One atomic edit by stable span ID. Cover every owner, including scenes shared by two cues. Use dryDecisions for emptied owners.'),
}).strict();

/** Scene numbers with the marks that say which open decisions matter most. */
function sceneList(report: SpottingReport, numbers: number[]): string {
  return numbers.map((no) => {
    const scene = report.scenes.find((item) => item.scene === no);
    const marks = [scene?.payoff ? 'payoff' : '', scene?.turn ? 'turn' : ''].filter(Boolean);
    return marks.length ? `${no} (${marks.join(', ')})` : String(no);
  }).join(', ');
}

export function writeStoryMusic(args: z.infer<typeof storyMusicSchema>): ApplyResult & { spotting: Record<string, unknown> } {
  const { file, win, sha256 } = readBoard(args.path);
  const batch = args.replacePassages;
  if (batch && args.spots) throw new Error('story_music: choose spots or replacePassages');
  if (batch && batch.expectedBoardSha256 !== sha256) throw new Error('head_moved: reread music passages');
  const helper = loadFromHere(join(PLUGIN_ROOT,'skills/_shared/music-spotting.js'));
  const edit = helper.passageEdit(win,batch,args.spots);
  const evidence = loadFromHere(join(PLUGIN_ROOT,'skills/_shared/music-evidence.js'));
  const required = new Set<string>();
  // The joined film somebody names. Its lengths are the ones an anchor and an audition clock are held to.
  const film = args.film ? evidence.filmClock(dirname(file), args.film) as { receipt: string; film: string; seconds: number; shots: Map<string, { durationSeconds: number; ownSeconds: number; exactSeconds: number }> } : null;
  if (args.auditions?.length && !batch) throw new Error('music_selection: use replacePassages with the current board digest');
  const st = win.STRUCTURE ?? emptyStructure(), shots = win.SCENES ?? [];
  const patchable = Array.isArray(st.sequences) && Array.isArray(st.scenes) && st.scenes.every((scene) => scene && typeof scene === 'object')
    && st.sequences.every((q) => q && typeof q === 'object' && Array.isArray(q.scenes));
  if (!patchable && (args.cues?.length || args.spots?.length || batch))
    throw new Error('story_music: STRUCTURE.sequences and STRUCTURE.scenes are arrays of objects — this board was hand-edited into a shape the tools cannot patch; rewrite it with storyboard_apply `set`');
  const order = patchable ? st.sequences.flatMap((q) => q.scenes) : [];
  const music: Record<string, unknown> = { ...(win.MUSIC && typeof win.MUSIC === 'object' ? win.MUSIC as Record<string, unknown> : {}) };
  // One entry a cue: a second one could rewrite a brief or its words and attach an older recording in the same write.
  if (new Set((args.cues ?? []).map(cue => cue.name)).size !== (args.cues ?? []).length) throw new Error('story_music: name each cue once in a call');
  for (const { name, ...cue } of args.cues ?? []) {
    const prior = music[name] as Record<string,unknown> | undefined;
    if (prior?.recording) throw new Error('story_music: recorded cue is protected, reuse its name in a spot or define a new cue');
    if (cue.recording) {
      if (!batch || cue.identity || cue.direction || cue.prompt || cue.reason || cue.lyrics)
        throw new Error('music_selection: attach only name and recording to a pending brief with replacePassages');
      required.add(name);
      helper.selectedRecording(cue,dirname(file));
      if (!cue.direction && !cue.asset && !cue.prompt) {
        const existing = music[name] as Record<string,unknown> | undefined;
        if (!existing || existing.asset) throw new Error('Define the musical brief before binding its recording');
        music[name] = {...existing,...cue};
        continue;
      }
    }
    if (!cue.identity && !Object.hasOwn(music, name))
      throw new Error('music_identity_required: name the musical roles of the new cue');
    // A cue is generated or fetched, never both: the source it had before goes with the change.
    const { direction: _direction, prompt: _prompt, prompts: _prompts, asset: _asset, recording: _recording, lyrics: _lyrics, ...kept } = (music[name] ?? {}) as Record<string, unknown>;
    music[name] = { ...kept, ...cue };
  }
  let scenes = patchable ? st.scenes.slice() : [];
  let timeline = Array.isArray(music.$timeline) ? (music.$timeline as Array<Record<string, unknown>>).slice() : [];
  if (edit) timeline = edit.keep;
  for (const spot of batch?.upserts ?? args.spots ?? []) {
    const ranks = spot.scenes.map((no) => order.indexOf(no));
    const unknown = spot.scenes.find((no, i) => ranks[i] < 0 || !scenes.some((scene) => scene.no === no));
    if (unknown !== undefined) throw new Error(`story_order: scene ${unknown} does not exist in a sequence — write it with story_scene`);
    if (ranks.some((rank, i) => i > 0 && rank !== ranks[i - 1] + 1))
      throw new Error('story_music: one spot takes scenes that follow each other in playback order — give the others their own spots');
    const owned = (scene: typeof scenes[number]) => scene.music?.spans ?? (scene.music?.span ? [scene.music.span] : []);
    const named = !batch && spot.id !== undefined;
    let start = spot.start, end = spot.end, fadeOut = spot.fadeOutSeconds, fadeIn = spot.fadeInSeconds;
    if (spot.sync) {
      const {shotId, atSeconds, leadSeconds, releaseSeconds} = spot.sync;
      if (!spot.id || spot.scenes.length !== 1 || start || end || fadeOut !== undefined || atSeconds < leadSeconds || leadSeconds + releaseSeconds === 0)
        throw new Error('story_music: sync needs a named beat and a measured instant; use explicit anchors when the entrance crosses a cut');
      start = {shotId,atSeconds:Number((atSeconds - leadSeconds).toFixed(3))};
      end = {shotId,atSeconds:Number((atSeconds + releaseSeconds).toFixed(3))};
      fadeOut = releaseSeconds;
      fadeIn ??= Math.min(0.5,leadSeconds);
    }
    if (named && (spot.scenes.length !== 1 || spot.decision !== 'score' || !start || !end || !spot.trigger))
      throw new Error('story_music: a named beat needs one scored scene, a trigger and measured start/end anchors');
    if (spot.gain && spot.gainDb !== undefined) throw new Error('story_music: choose a gain curve or a constant gain');
    const stale = new Set(batch || named ? [] : scenes.filter(scene => spot.scenes.includes(scene.no)).flatMap(owned));
    timeline = timeline.filter(item => !stale.has(String(item.id)));
    scenes = scenes.map(scene => {
      if (!owned(scene).some(id => stale.has(id))) return scene;
      const remaining = owned(scene).filter(id => !stale.has(id));
      if (remaining.length) return { ...scene, music: { ...scene.music!, span: remaining[0], spans: remaining } };
      const { music: _music, ...rest } = scene;
      return rest;
    });
    let span: string | undefined;
    if (spot.decision === 'score') {
      const cue = spot.cue === undefined || spot.cue.startsWith('$') ? undefined : music[spot.cue];
      if (!cue || typeof cue !== 'object') throw new Error(`story_music: a scored spot names a cue defined in cues — ${spot.cue ?? 'none given'} is not one`);
      const cards = shots.filter((shot) => spot.scenes.includes(shot.scene as number) && !['broll', 'outro'].includes(shot.type));
      if (!cards.length || cards.some((shot) => typeof shot.id !== 'string'))
        throw new Error(`story_order: scenes ${spot.scenes.join(', ')} need their shots (with ids) first — write them with story_shot`);
      for (const anchor of [start, end])
        if (anchor && !cards.some((shot) => shot.id === anchor.shotId)) throw new Error(`story_music: ${anchor.shotId} is not a shot of scenes ${spot.scenes.join(', ')}`);
      if ((cue as {recording?:unknown}).recording) {
        if (!batch) throw new Error('music_selection: use replacePassages with the selected recording');
        required.add(spot.cue!);
      } else if (spot.sourceStartSeconds && !(cue as {asset?:string}).asset)
        throw new Error('music_selection: name the desired section until the recording exists');
      if (!spot.perspective || !spot.audienceChange)
        throw new Error('music_spotting_required: identify the perspective and audienceChange before placing music');
      if ((spot.coverage && (start || end || named)) || (!spot.coverage && (!start || !end || !spot.trigger)))
        throw new Error('music_spotting_required: choose explicit whole_scene coverage or a trigger with measured start and end');
      const stinger = (cue as { identity?: { roles?: string[] } }).identity?.roles?.includes('stinger');
      if (stinger && spot.coverage) throw new Error('music_spotting_required: place the stinger on its measured action or word');
      if (stinger) { fadeIn ??= 0; fadeOut ??= 0; }
      span = batch ? spot.id! : named ? `beat-${spot.scenes[0]}-${spot.id}` : `scene-${spot.scenes.join('-')}`;
      if (!batch && timeline.some(item=>item.id===span) &&
          !scenes.some(scene=>spot.scenes.includes(scene.no) && owned(scene).includes(span!)))
        throw new Error('story_music: span ID already belongs to another scene');
      timeline = timeline.filter((item) => item.id !== span);
      timeline.push({ id: span, cue: spot.cue, perspective: spot.perspective, audienceChange: spot.audienceChange,
        reason: spot.reason, ...(spot.coverage ? { coverage: spot.coverage } : {}), ...(spot.trigger ? { trigger: spot.trigger } : {}),
        start: start ?? { shotId: cards[0].id, atSeconds: 0 }, end: end ?? { shotId: cards[cards.length - 1].id, atSeconds: 'end' },
        ...(spot.sourceStartSeconds ? { sourceStartSeconds: spot.sourceStartSeconds } : {}),
        ...(spot.section ? { section: spot.section } : {}),
        fadeInSeconds: fadeIn ?? 0.5, fadeOutSeconds: fadeOut ?? 1,
        ...(spot.gain ? { gain: spot.gain } : spot.gainDb === undefined ? {} : { gain: [{ atSeconds: 0, gainDb: spot.gainDb }] }) });
    } else if (Object.keys(spot).some((key) => !['scenes', 'decision', 'reason'].includes(key))) {
      throw new Error(`story_music: a scene decided ${spot.decision} takes only its reason`);
    }
    if (!batch) scenes = scenes.map((scene) => spot.scenes.includes(scene.no)
      ? { ...scene, music: { decision: spot.decision, reason: spot.reason, ...(span ? { span, ...(named ? { spans: [...new Set([...owned(scene), span])] } : {}) } : {}) } } : scene);
  }
  const writing = Boolean(args.cues?.length || args.spots?.length || batch);
  let result: ApplyResult = { file, ...headFields(sha256,readAuthoringStatus(timingEpisode(file),win)), written: false, created: false, approvalDropped: false, shots: shots.length,
    scenes: scenes.length, sequences: patchable ? st.sequences.length : 0, synced: 0, findings: [] };
  if (writing) {
    music.$timeline = timeline;
    const refused = musicTimeline().timelineFindings(music, shots);
    if (refused.length) throw new Error('story_music: ' + refused.join('; '));
    if (edit) scenes = edit.rebuild(scenes,timeline);
    for (const audition of args.auditions ?? []) {
      const row = timeline.find(s=>s.id===audition.spanId);
      if (!row || !(music[String(row.cue)] as {recording?:unknown})?.recording) throw new Error('music_selection: unknown recorded span');
      required.add(String(row.cue));
    }
    for (const prior of (win.MUSIC as { $timeline?:{id:string;cue:string}[] })?.$timeline ?? []) {
      if ((music[prior.cue] as {recording?:unknown})?.recording && timeline.some(s=>s.cue===prior.cue) &&
          !timeline.some(s=>s.id===prior.id && s.cue===prior.cue)) required.add(prior.cue);
    }
    const candidate = {...win,STRUCTURE:{...st,scenes},MUSIC:music};
    // An audition's clock is the film's lengths of the shots under its passage: filled from the named film, and held to it when typed.
    const heard = (args.auditions ?? []).map(audition => {
      if (!film) {
        if (!audition.clock) throw new Error('music_selection: give the clock of '+audition.spanId+', or name the joined film');
        return audition;
      }
      const rows = (helper.intentTrace(candidate).passages as Array<{id:string;rows:Array<{shotId:string}>}>).find(p=>p.id===audition.spanId)?.rows ?? [];
      const clock = rows.map(({shotId}) => ({shotId,durationSeconds:film.shots.get(shotId)?.durationSeconds ?? NaN}));
      if (audition.clock && (audition.clock.length !== clock.length || audition.clock.some((row,i)=>row.shotId !== clock[i].shotId || Math.abs(row.durationSeconds-clock[i].durationSeconds)>0.001)))
        throw new Error('music_selection: the clock of '+audition.spanId+' differs from '+film.receipt+', which has '+clock.map(row=>row.shotId+' '+row.durationSeconds+' s').join(', '));
      return {...audition,clock,film:film.film};
    });
    const musicEvidence = required.size ? evidence.selections(candidate,dirname(file),projectMusic(dirname(file)).direction,
      required,heard,readMusicMetadata) : undefined;
    result = applyStoryboard({ path: args.path, expectedSha256:sha256, draft:true, dryRun:false, structure:{ ...st, scenes }, globals:{ MUSIC:music } },{musicEvidence,musicEdit:true});
  }
  const current = result.written ? readBoard(args.path) : {win,sha256};
  const board = current.win;
  const report = musicTimeline().spottingReport(board, dirname(file)), project = projectMusic(dirname(file));
  const cues = Object.entries((board.MUSIC ?? {}) as Record<string, Record<string, unknown>>).filter(([name]) => !name.startsWith('$'));
  const plays = (board.MUSIC as { $timeline?: Array<{ cue?: string }> } | undefined)?.$timeline ?? [];
  const used = new Set(plays.map((span) => span.cue));
  const notes: Finding[] = [];
  for (const what of report.playbackFindings) notes.push({ level: 'warn', where: 'playback score', what });
  if (report.undecided.length) notes.push({ level: 'warn', where: 'music', what: `${report.undecided.length} scene(s) have no music decision — ${sceneList(report, report.undecided)}: choose a music source or none for each` });
  if (report.mismatch.length) notes.push({ level: 'warn', where: 'music', what: `the timeline disagrees with the decision on scenes ${sceneList(report, report.mismatch)} — spot them again` });
  const spotting = loadFromHere(join(PLUGIN_ROOT, 'skills/_shared/music-spotting.js')) as { cueBrief(board: unknown, name: string): { prompt: string } | null;
    spanPlays(board: unknown): Array<{ span: string; cue: string; scenes: number[]; underLines: string[] }>; spanRanges(board: unknown): Array<{ first: number; last: number }> };
  const brief = (name: string) => spotting.cueBrief(board, name)?.prompt;
  for (const [name, cue] of cues) {
    if (!cue?.direction && !cue?.asset && !cue?.prompt && !cue?.prompts) notes.push({ level: 'warn', where: `cue ${name}`, what: 'no prompt and no asset — produce has nothing to generate or fetch' });
    if (!used.has(name)) notes.push({ level: 'warn', where: `cue ${name}`, what: 'no span plays this cue' });
    // A motif is recognized on its return. One entrance is a theme nobody hears again.
    const motif = (cue?.identity as { roles?: string[]; motifSubject?: string } | undefined);
    // The brief goes to Lyria as written, so its words are English like every other generation prompt.
    const foreign = cue?.identity && !cue.asset && !cue.recording ? nonEnglishOutsideQuotes(brief(name) ?? '') : null;
    if (foreign) notes.push({ level: 'warn', code: 'music_brief_language', where: `cue ${name}`, what: `"${foreign}" is not English — write motifSubject and direction in English, since they become the music brief` });
    if (motif?.roles?.includes('leitmotif') && plays.filter((span) => span.cue === name).length === 1)
      notes.push({ level: 'warn', code: 'leitmotif_once', where: `cue ${name}`, what: `the leitmotif for ${motif.motifSubject} plays once — spot its return from the same recording where ${motif.motifSubject} comes back` });
  }
  // Under each scored scene, what its spans play over, to read against the reason just written.
  const spanReadout = spotting.spanPlays(board);
  // Read when the cues are chosen: at the opening read of a spotting and with a write that defines one.
  const earlier = !writing || args.cues?.some(cue => cue.direction) ? earlierCues(dirname(dirname(file)), board.MUSIC as Record<string, unknown> | undefined) : [];
  const worded = (text: unknown) => typeof text === 'string' ? text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim() : '';
  for (const [name, cue] of cues) {
    const overLines = spanReadout.filter(play => play.cue === name && play.underLines.length), direction = (cue?.direction ?? {}) as Record<string, unknown>;
    const roles = ((cue?.identity as { roles?: string[] } | undefined)?.roles) ?? [];
    // The words of a song and the words of a line share one band: the mix cannot keep both.
    if (cue?.lyrics && overLines.length) notes.push({ level: 'warn', code: 'song_over_lines', where: `cue ${name}`,
      what: `sung, and ${overLines.map(play => play.span).join(', ')} cover shots with spoken lines (${[...new Set(overLines.flatMap(play => play.underLines.map(line => line.split(' ')[0])))].join(', ')}): where they overlap the words compete — listen, move the entrance, or use bars without singing there` });
    if (!cue?.identity || cue.asset || cue.recording) continue;   // a recorded cue is what it is; the rest reads briefs still to be sent
    // Without a concrete genre/era idiom in direction.style, generation falls back to generic background beds.
    if (cue.direction && !roles.includes('stinger') && !worded(direction.style))
      notes.push({ level: 'warn', code: 'music_style_missing', where: `cue ${name}`,
        what: 'direction.style is missing — name a concrete genre, era or musical idiom for this episode; music_plan blocks cues without style' });
    // The idiom and the instruments decide what a cue sounds like. One episode shares a palette on purpose; word for word from an
    // earlier episode, they were carried over, not chosen.
    const repeats = ['style', 'instruments'].flatMap(key => {
      const text = worded(direction[key]), others = text ? earlier.filter(c => worded(c[key]) === text).map(c => `${c.episode}/${c.cue}`) : [];
      return others.length ? [`${key} (${others.join(', ')})`] : [];
    });
    if (repeats.length) notes.push({ level: 'warn', code: 'music_direction_repeats', where: `cue ${name}`,
      what: `stands word for word on an earlier episode's cue: ${repeats.join('; ')} — choose it for this episode, unless that theme returns on purpose` });
  }
  const {trace:intentTrace} = evidence.passageEvidence(board,dirname(file),project.direction,film?.film);
  for (const passage of intentTrace.passages) {
    if (passage.film === 'changed') notes.push({level:'warn',code:'audition_other_cut',where:passage.id,
      what:`Auditioned against another cut than ${film!.receipt}. Listen to these bars with this film and record the audition again.`});
    else if (passage.selection === 'unverified') notes.push({level:'warn',where:passage.id,
      what:'Unverified selection. Recheck take timing, intent, source bars and mix before reuse.'});
  }
  // On the named film each passage gets its real length and the clock an audition takes.
  const seconds = (shotId: string) => film?.shots.get(shotId)?.exactSeconds ?? (board.SCENES ?? []).find(shot => shot.id === shotId)?.duration;
  for (const passage of film ? intentTrace.passages as Array<{ id: string; rows: Array<{ shotId: string; from: number; to: number | 'end' }>; clock?: unknown; filmSeconds?: number }> : []) {
    const rows = passage.rows.map(row => ({ ...row, ...film!.shots.get(row.shotId) }));
    if (rows.some(row => row.durationSeconds === undefined)) continue;
    passage.clock = rows.map(({ shotId, durationSeconds }) => ({ shotId, durationSeconds }));
    passage.filmSeconds = Number(rows.reduce((sum, row) => sum + (row.to === 'end' ? row.exactSeconds! : row.to) - row.from, 0).toFixed(3));
    for (const row of rows) for (const at of [row.from, row.to])
      if (typeof at === 'number' && at > row.exactSeconds! + 1e-9) notes.push({ level: 'warn', code: 'anchor_outside_film', where: passage.id,
        what: `the anchor at ${at} s in ${row.shotId} is past the ${row.durationSeconds} s that shot has in ${film!.receipt} — the build refuses it` });
    const last = rows[rows.length - 1], after = Number((last.durationSeconds! - last.ownSeconds!).toFixed(3));
    if (last.to === 'end' && after >= 0.5) notes.push({ level: 'warn', code: 'span_runs_past_shot', where: passage.id,
      what: `it ends with ${last.shotId}, whose ${last.durationSeconds} s in the film include ${after} s of a hold, a card, a cutaway or another stretch after its own picture — the music plays through them; end at ${last.ownSeconds} s to stop with the shot` });
  }
  // Stretches nobody speaks in, no span covers and no scene has decided: where music could lead, or stay out on purpose.
  const undecided = new Set(report.undecided);
  const shotList = (board.SCENES ?? []).filter((shot): shot is Shot & { id: string } => shot.type !== 'outro' && typeof shot.id === 'string');
  const covered = new Set(spotting.spanRanges(board).flatMap(({ first, last }) => (board.SCENES ?? []).slice(first, last + 1).map(shot => shot.id)));
  const quiet = (shot: Shot & { id: string }) => !covered.has(shot.id) && !(Array.isArray(shot.narration) && shot.narration.some(line => typeof line?.tts === 'string' && line.tts.trim()));
  const withoutLines: Array<{ from: string; to: string; seconds: number; scenes: number[] }> = [];
  for (let i = 0; i < shotList.length; i++) {
    if (!quiet(shotList[i])) continue;
    let j = i;
    while (j + 1 < shotList.length && quiet(shotList[j + 1])) j++;
    const run = shotList.slice(i, j + 1), length = run.reduce((sum, shot) => sum + (seconds(shot.id) ?? 0), 0);
    const sceneNos = [...new Set(run.map(shot => shot.scene).filter((no): no is number => Number.isInteger(no)))];
    if (length >= 5 && sceneNos.some(no => undecided.has(no))) withoutLines.push({ from: run[0].id, to: run[run.length - 1].id, seconds: Number(length.toFixed(3)), scenes: sceneNos });
    i = j;
  }

  return { ...result, findings: [...result.findings, ...notes],
    spotting: { ...report, boardSha256:current.sha256, intentTrace, scenes: report.scenes.map(scene => { const here = spanReadout.filter(play => play.scenes.includes(scene.scene)); return here.length ? { ...scene, plays: here } : scene; }), cues: cues.map(([name, cue]) => ({ name, source: cue?.asset ? 'asset' : cue?.recording ? ((cue.recording as {provider?: string}).provider ?? 'ace') : cue?.identity ? 'lyria_pending' : 'legacy_unknown', ...(cue?.identity ? {identity:cue.identity} : {}), ...(cue?.direction ? {direction:cue.direction} : {}), ...(cue?.recording ? {recording:cue.recording} : {}), ...(cue?.reason ? { reason: cue.reason } : {}),
      // Local working brief (keeps motifSubject and section notes). music_plan composes the reviewed provider prompt from direction and turns.
      ...(cue?.identity && !cue.asset && !cue.recording ? { aceBrief: brief(name) } : {}), ...(typeof cue?.lyrics === 'string' ? { lyrics: cue.lyrics } : {}) })), direction: project.direction,
      // Which lengths the report stands on. Planned card lengths drift from the takes; the joined film's do not.
      clock: film ? { source: 'joined film', receipt: film.receipt, seconds: film.seconds }
        : { source: 'board cards', note: 'Planned lengths. Once the takes are joined, pass the receipt of the watched film as film.' },
      ...(withoutLines.length ? { withoutLines } : {}), ...(earlier.length ? { earlier } : {}),
      route: 'Use the latest Google Lyria for new cues. Check the saved music selection before planning.' } };
}

/**
 * What the channel's latest episodes score with, for a director to choose against: the cues a span plays on the five
 * distinct scored sibling boards changed last, preferring recorded boards and skipping copied drafts. Data, not a verdict:
 * a theme may return on purpose.
 */
function cueFingerprint(music: Record<string, any> | undefined): string {
  const played = new Set((Array.isArray(music?.$timeline) ? music.$timeline : []).map((span: { cue?: string }) => span.cue));
  return JSON.stringify(Object.entries(music ?? {})
    .filter(([name, cue]) => !name.startsWith('$') && played.has(name) && cue?.identity && cue.direction)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, cue]) => [name, cue.identity.roles ?? [], ...['style', 'instruments', 'tempo', 'mood', 'shape', 'dialogueSpace'].map(key => cue.direction[key] ?? ''), Boolean(cue.lyrics)]));
}

function earlierCues(episode: string, currentMusic?: Record<string, unknown>): Array<Record<string, unknown>> {
  const root = dirname(episode);
  if (basename(root) !== 'episodes') return [];
  // Scan the 30 boards changed last by mtime so copied drafts do not crowd out five distinct earlier episodes.
  const boards = readdirSync(root).filter(name => name !== basename(episode)).map(name => join(root, name, 'storyboard/scenes.js'))
    .filter(file => existsSync(file)).map(file => ({ file, at: statSync(file).mtimeMs })).sort((a, b) => b.at - a.at).slice(0, 30);
  const currentFp = cueFingerprint(currentMusic as Record<string, any> | undefined);
  const candidates: Array<{ at: number; hasRecorded: boolean; fp: string; cues: Array<Record<string, unknown>> }> = [];
  for (const { file, at } of boards) {
    try {
      const music = (readBoard(file).win.MUSIC ?? {}) as Record<string, any>;
      const played = new Set((Array.isArray(music.$timeline) ? music.$timeline : []).map((span: { cue?: string }) => span.cue));
      const scored = Object.entries(music).filter(([name, cue]) => !name.startsWith('$') && played.has(name) && cue?.identity && cue.direction).map(([name, cue]) => ({
        episode: basename(dirname(dirname(file))), cue: name, roles: cue.identity.roles ?? [],
        ...Object.fromEntries(['style', 'instruments', 'tempo', 'mood', 'shape', 'dialogueSpace'].flatMap(key => typeof cue.direction[key] === 'string' ? [[key, cue.direction[key]]] : [])),
        ...(cue.lyrics ? { sung: true } : {}), recorded: !!cue.recording }));
      if (!scored.length) continue;
      const fp = cueFingerprint(music);
      if (currentFp !== '[]' && fp === currentFp) continue;
      candidates.push({ at, hasRecorded: scored.some(c => c.recorded), fp, cues: scored });
    } catch { /* a sibling board that does not read is not this episode's problem */ }
  }
  candidates.sort((a, b) => Number(b.hasRecorded) - Number(a.hasRecorded) || b.at - a.at);
  const seen = new Set<string>(), found: Array<Record<string, unknown>[]> = [];
  for (const item of candidates) {
    if (seen.has(item.fp)) continue;
    seen.add(item.fp);
    found.push(item.cues);
    if (found.length === 5) break;
  }
  return found.flat();
}

// ── Clichés as story material (user directive 2026-11-18) ───────
// Drama, comedy and romance episodes choose researched clichés for what the story needs while it
// is written; every other type gets a recommendation and applies what the user picks. The record
// lives in window.CLICHES so the review page can show it. Each of these reports; a call is refused
// only for input the tool cannot use and for an applied cliché the user did not pick on an episode
// whose type does not apply them (skills/storyboard/references/cliche-use.md).

type ClicheUse = { id?: number; name: string; layer?: string; need?: string; scenes?: number[]; character?: string; shift?: string;
  offered?: boolean; basis?: 'default' | 'user'; caution?: string; quote?: boolean };
type ClicheItem = { id: number; name: string; en: string; layer: string; needs: string[]; caution?: string; quote?: boolean; analysis?: boolean };
type ClicheReading = { mode: 'apply' | 'offer' | 'off'; basis?: 'default' | 'user'; why: string; tracked: boolean;
  decision: 'undecided' | 'use' | 'none' | 'offer'; none?: string; applied: ClicheUse[]; offered: ClicheUse[];
  dangling: Array<{ use: string; scene: number }>; repeats: Array<{ id: number; name?: string; episode: string }>; unpicked: string[]; skipped: number };
const cliches = () => loadFromHere(join(REFERENCES_DIR, 'cliches.js')) as {
  NEEDS: Record<string, string>;
  find(id: number): ClicheItem | undefined;
  findByName(name: string): ClicheItem | undefined;
  mode(production: unknown): { mode: 'apply' | 'offer' | 'off'; basis?: 'default' | 'user'; why: string };
  record(board: unknown): { tracked: boolean; uses: ClicheUse[]; none?: string; skipped: number };
  reading(board: unknown, options?: { earlier?: Array<{ id: number; name?: string; episode: string }> }): ClicheReading;
  digest(board: unknown): string[];
  earlierUses(episodesDir: string, except?: string): Array<{ id: number; name?: string; episode: string }>;
};
/** A new episode board whose type applies clichés by default starts with an open record, so every write says it is undecided. */
function clicheStamp(production: unknown): { CLICHES: { version: 1; uses: [] } } | undefined {
  try { return cliches().mode(production).mode === 'apply' ? { CLICHES: { version: 1, uses: [] } } : undefined; } catch { return undefined; }
}
/** The record read against the channel's other episodes; the board's directory tells where they are. */
function clicheReading(win: Board, boardDir: string): ClicheReading {
  const episodes = dirname(dirname(boardDir));
  return cliches().reading(win, { earlier: basename(episodes) === 'episodes' ? cliches().earlierUses(episodes, boardDir) : [] });
}

// What the review page prints for a use: short plain text. Characters that do not show would change how the
// line reads: controls, lone surrogates, line and paragraph separators, format characters (direction marks,
// zero-width space, soft hyphen, tag characters) and the fillers that render blank. The two joiners stay,
// since emoji sequences and some scripts need them.
const INVISIBLE = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0\u2800]|(?![\u200c\u200d])\p{Cf}/u;
const clicheText = (max: number) => nonEmpty.max(max)
  .refine((text) => !INVISIBLE.test(text) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(text), { message: 'plain text that shows: no control or invisible characters' });
export const storyClicheSchema = z.object({
  path: outlinePath,
  uses: z.array(z.object({
    id: z.number().int().positive().optional().describe('The catalogue number cliches.js pick printed'),
    name: clicheText(120).refine((name) => !/^#\s*\p{Nd}+$/u.test(name.normalize('NFKC')), { message: 'a catalogue number goes in id, not in name' }).optional()
      .describe('Its name in the story language; required for a cliché that is not in the catalogue'),
    need: nonEmpty.optional().describe('The job it does in this story, one of the needs cliches.js lists; the catalogue entry\'s first need when omitted'),
    scenes: z.array(z.number().int().positive()).min(1).optional().describe('The scenes it sits on, once they are written'),
    character: nonEmpty.optional().describe('The cast member a character-type cliché describes'),
    shift: clicheText(300).optional().describe('The one thing this episode changes about it; leave it out when it is played as the catalogue describes'),
    offered: z.boolean().optional().describe('true records a recommendation that is not in the story yet; stated on every write'),
  }).strict().refine((use) => use.id !== undefined || use.name !== undefined, { message: 'give the catalogue id, or a name for a cliché outside the catalogue' })).min(1).optional(),
  remove: z.array(z.union([z.number().int().positive(), nonEmpty])).min(1).optional().describe('Recorded uses to drop, by catalogue id or by name'),
  none: clicheText(300).optional().describe('Records that this episode uses no cliché, and why; it replaces the list'),
  basis: z.literal('user').optional().describe('The user picked these from a recommendation or asked for them'),
}).strict().refine((args) => args.none === undefined || (!args.uses && !args.remove), { message: 'none replaces the whole list — give it alone' });

export function writeStoryCliches(input: z.input<typeof storyClicheSchema>): ApplyResult & { cliches: Record<string, unknown> } {
  // Parsed here as well, so a direct caller gets the trimming and refusals the tool gives.
  const args = storyClicheSchema.parse(input);
  const { file, win, sha256 } = readBoard(args.path);
  const lib = cliches(), dir = dirname(file);
  const st = win.STRUCTURE, shots = win.SCENES ?? [];
  const now = lib.mode(win.PRODUCTION), before = lib.record(win);
  const writing = Boolean(args.uses?.length || args.remove?.length || args.none !== undefined);
  // A hand-edited board can hold anything here; only what reads as a scene counts.
  const sceneList = (Array.isArray(st?.scenes) ? st!.scenes : []).filter((scene) => scene && typeof scene === 'object');
  let result: ApplyResult = { file, ...headFields(sha256,readAuthoringStatus(timingEpisode(file),win)), written: false, created: false, approvalDropped: false, shots: shots.length,
    scenes: sceneList.length, sequences: Array.isArray(st?.sequences) ? st!.sequences.length : 0, synced: 0, findings: [] };
  const notes: Finding[] = [];
  const warn = (code: string, where: string, what: string) => notes.push({ level: 'warn', code, where, what: `${code}: ${what}` });
  if (writing) {
    const known = new Set(sceneList.map((scene) => scene.no));
    // The cast is checked when the episode has one; a draft outside an episode has none to check against.
    let cast: Set<string> | undefined;
    try { const entries = readCast(dir); if (entries.length) cast = new Set(entries.map((entry) => entry.id)); } catch { /* cast_unreadable is the story tools' report */ }
    const korean = /^ko\b/i.test(String((win.STORY as { language?: unknown } | undefined)?.language ?? 'ko'));
    const keyOf = (use: { id?: number; name?: string }) => use.id !== undefined ? `#${use.id}` : `name:${String(use.name).trim()}`;
    let uses = before.uses.slice();
    for (const given of args.uses ?? []) {
      // A name that spells a catalogue entry is that entry: recorded by name alone it would slip past its marks and the repeat check.
      const named = given.id === undefined && given.name !== undefined ? lib.findByName(given.name) : undefined;
      const use = named ? { ...given, id: named.id } : given;
      if (named) warn('cliche_matched', `"${given.name}"`, `this is catalogue entry #${named.id} — recorded by its id, so its cautions and repeats are read`);
      const item = use.id === undefined ? undefined : lib.find(use.id);
      if (use.id !== undefined && !item) throw new Error(`cliche_unknown: the catalogue has no entry #${use.id} — pick one with cliches.js, or record a cliché outside the catalogue by name without an id`);
      if (use.need !== undefined && !Object.hasOwn(lib.NEEDS, use.need)) throw new Error(`cliche_need: "${use.need}" is not a need — one of ${Object.keys(lib.NEEDS).join(', ')}`);
      const missing = use.scenes?.find((no) => !known.has(no));
      if (missing !== undefined) throw new Error(`story_order: scene ${missing} does not exist — write it with story_scene, or record the cliché without scenes for now`);
      if (use.character !== undefined && cast && !cast.has(use.character)) throw new Error(`cliche_character: ${use.character} is not in storyboard/cast.json`);
      const applied = use.offered !== true;
      const byKey = uses.find((entry) => keyOf(entry) === keyOf(use));
      // A use recorded by name alone, before that name was read as a catalogue entry, is the same use: its
      // fields are carried into the entry under the id and the name-only copy goes.
      const byName = use.id === undefined ? undefined
        : uses.find((entry) => entry !== byKey && entry.id === undefined && lib.findByName(entry.name)?.id === use.id);
      const old = byKey ?? byName;
      // A use the user already picked stays picked when its scenes or shift are revised.
      const picked = args.basis === 'user' || (old !== undefined && !old.offered && old.basis === 'user');
      if (applied && now.mode !== 'apply' && !picked)
        throw new Error(now.mode === 'off'
          ? `cliche_user_choice: ${now.why} — apply a cliché here only when the user asks for it in this episode, then record it with basis "user"`
          : `cliche_user_choice: this episode recommends clichés and applies only what the user picks (${now.why}) — record candidates with offered:true and present them; once the user picked, record those with basis "user"`);
      // offered is stated on every write; the other fields keep their earlier value when omitted.
      const { offered: _offered, basis: _basis, ...kept } = { ...(byName ?? {}), ...(byKey ?? {}) } as ClicheUse;
      const entry: ClicheUse = {
        ...kept, ...(use.id !== undefined ? { id: use.id } : {}),
        name: use.name ?? old?.name ?? (korean ? item!.name : item!.en),
        ...(item ? { layer: item.layer } : {}),
        ...(use.need ?? old?.need ?? item?.needs[0] ? { need: use.need ?? old?.need ?? item?.needs[0] } : {}),
        ...(use.scenes ? { scenes: [...new Set(use.scenes)].sort((a, b) => a - b) } : {}),
        ...(use.character !== undefined ? { character: use.character } : {}),
        ...(use.shift !== undefined ? { shift: use.shift } : {}),
        ...(applied ? { basis: args.basis ?? (old && !old.offered ? old.basis : undefined) ?? now.basis ?? 'default' } : { offered: true }),
        ...(item?.caution ? { caution: item.caution } : {}), ...(item?.quote ? { quote: true } : {}),
      };
      uses = (old ? uses.map((existing) => existing === old ? entry : existing) : [...uses, entry]).filter((existing) => existing !== byName);
    }
    for (const target of args.remove ?? []) {
      let key = typeof target === 'number' ? `#${target}` : `name:${target.trim()}`;
      // A name that spells a catalogue entry removes that entry when nothing is recorded under the name itself.
      if (typeof target === 'string' && !uses.some((entry) => keyOf(entry) === key)) {
        const match = lib.findByName(target);
        if (match) key = `#${match.id}`;
      }
      if (!uses.some((entry) => keyOf(entry) === key)) warn('cliche_not_recorded', 'clichés', `nothing is recorded as ${typeof target === 'number' ? `#${target}` : `"${target}"`} — nothing was removed`);
      uses = uses.filter((entry) => keyOf(entry) !== key);
    }
    if (before.skipped) warn('cliche_unreadable', 'clichés', `${before.skipped} entr${before.skipped === 1 ? 'y' : 'ies'} in window.CLICHES.uses could not be read (a hand edit) and ${before.skipped === 1 ? 'was' : 'were'} not kept by this write`);
    const none = args.none !== undefined ? args.none : args.uses?.length ? undefined : before.none;
    result = applyStoryboard({ path: args.path, draft: true, dryRun: false,
      globals: { CLICHES: { version: 1, ...(none !== undefined ? { none } : {}), uses: args.none !== undefined ? [] : uses } } }, { outline: true, cliches: true });
  }
  const board = result.written ? readBoard(args.path).win : win;
  const report = clicheReading(board, dir);
  const label = (use: ClicheUse) => use.id !== undefined ? `#${use.id} ${use.name}` : `"${use.name}"`;
  if (!writing && report.skipped)
    warn('cliche_unreadable', 'clichés', `${report.skipped} entr${report.skipped === 1 ? 'y' : 'ies'} in window.CLICHES.uses cannot be read (a hand edit) and will not be kept by the next story_cliche write — record ${report.skipped === 1 ? 'it' : 'them'} again by id or name`);
  if (report.decision === 'undecided' && report.mode === 'apply')
    warn('cliche_undecided', 'clichés', `no decision yet — this episode applies clichés by default (${report.why}): record what the story uses, or none with its reason`);
  // story_cliche never writes one of these: a hand edit, or the episode's type changed after the use was recorded.
  for (const use of report.unpicked)
    warn('cliche_unpicked', use, `in the story without the user's pick, and this episode only recommends (${report.why}) — record it as offered, or with basis "user" once the user picked`);
  for (const use of report.applied) {
    if (use.caution) warn('cliche_caution', label(use), `${use.caution === 'violence' ? 'graphic violence the broadcast regulator sanctioned' : 'contact or pursuit without consent staged as romance, which critics and the regulator objected to'} — keep it only when the story treats the act as wrong or the user asked for it`);
    if (use.id !== undefined && lib.find(use.id)?.analysis) warn('cliche_practice', label(use), 'this entry describes a production practice, not something a story can use');
  }
  for (const use of [...report.applied, ...report.offered])
    if (use.quote) warn('cliche_quote', label(use), 'a line from a specific drama — borrow the pattern of the line, not its words');
  for (const repeat of report.repeats)
    warn('cliche_repeat', `#${repeat.id}${repeat.name ? ` ${repeat.name}` : ''}`, `episode ${repeat.episode} of this channel already used it — a device repeated across episodes reads as the channel's formula; keep it when the series runs on it`);
  for (const { use, scene } of report.dangling)
    warn('cliche_scene_missing', use, `names scene ${scene}, which is not on the board — record the use again with its current scenes`);
  const note = report.mode === 'apply' ? 'This episode applies clichés by default. Choose for what the story needs; none with its reason is a valid decision. Nothing waits for it.'
    : report.mode === 'off' ? "The channel's saved choice is off. Apply a cliché only when the user asks for it in this episode, recorded with basis \"user\"."
    : 'This episode recommends clichés and applies only what the user picks. Record candidates with offered:true, present them with the scenario, and record the picked ones with basis "user". An unattended run applies none.';
  return { ...result, findings: [...result.findings, ...notes], cliches: { ...report, note } };
}

// Step 2: each shot's characters, then each character's lines (user directive 2026-10-31).
export const shotCharactersSchema = z.object({
  path: outlinePath,
  shots: z.array(z.object({
    id: shotIdSchema,
    characters: z.array(nonEmpty).refine((ids) => new Set(ids).size === ids.length, 'a character is listed once')
      .describe('Principal characters on screen, subject first; [] when nobody from the cast is on screen'),
    expression: z.record(nonEmpty, nonEmpty).optional()
      .describe('Each listed character\'s visible state as the shot opens, in English physical cues read from the scene\'s situation: brows, eyes, mouth, posture. Silent listeners and bystanders too. An earlier call\'s entry stays when omitted.'),
    bystanders: z.array(nonEmpty).refine((ids) => new Set(ids).size === ids.length, 'a character is listed once').optional()
      .describe('Additional cast members in the frame without on-screen dialogue. The start image draws them from their sheet panels. A separately designated video reference can identify a silent participant. Omit to keep the current list, or use [] to clear it.'),
    extras: z.string().optional()
      .describe('Unnamed people in the frame, in English: how many, what they look like and what they are doing ("six children in orange bibs chasing a ball across the pitch"). The image and video prompts draw them from these words, without a reference. An earlier call\'s text stays when omitted; "" clears it.'),
  }).strict()).min(1),
}).strict();
export const shotDialogueSchema = z.object({
  path: outlinePath,
  shots: z.array(z.object({
    id: shotIdSchema,
    lines: z.array(z.object({
      id: nonEmpty.optional().describe('Stable line id to revise; omitted ids are assigned'),
      scenarioLine: nonEmpty.nullable().optional().describe('Scenario event key for this line in the picture beat. Omit to keep it when id, speaker and words match. Null removes it.'),
      sentenceId: nonEmpty.optional().describe('Shared original sentence ID for consecutive fragments'),
      spokenSeconds: z.number().finite().positive().optional().describe('Measured or rehearsed delivery of these words, including internal pauses'),
      speaker: nonEmpty.describe('The character who speaks — a narrator is a character too'),
      to: nonEmpty.optional().describe('Actual listener ID, self, audience or unidentified'),
      audience: z.object({speaker:nonEmpty.optional(),listener:nonEmpty.optional()}).strict().nullable().optional()
        .describe('Only labels apparent to the viewer at this moment. Null removes the labels.'),
      tts: nonEmpty.describe('The spoken line, in the video\'s language'),
      sub: z.string().optional().describe('The written notation when it differs from tts'),
      voiceoverKind: z.literal('inner_thought').nullable().optional().describe('Private thought in this character’s voice; null clears the designation'),
      acting: actingSchema.optional().describe('Give each line an English direction. Omit acting only to reuse a valid direction by line ID.'),
      delivery: z.enum(['voiceover', 'on_screen', 'off_screen']).optional()
        .describe('Default: on_screen for one of the shot\'s characters, voiceover for anyone else'),
    }).strict()).describe('Every line of the shot in spoken order; [] makes it silent'),
  }).strict()).min(1),
}).strict();

// The episode cast (user directive 2026-11-01): storyboard/cast.json names each character's identity.md, and
// every character who can appear on screen has its three sheet panels before the story starts.
const SHEET_VIEWS = ['face', 'front', 'back'];
/** The sheet views a character folder's panels.json does not point at an existing file for. */
function missingPanels(folder: string): string[] {
  let panels: Record<string, { file?: unknown } | undefined> = {};
  try { panels = (JSON.parse(readFileSync(join(folder, 'panels.json'), 'utf8')) as { panels?: typeof panels }).panels ?? {}; } catch { return SHEET_VIEWS; }
  return SHEET_VIEWS.filter((view) => { const file = panels[view]?.file; return typeof file !== 'string' || !file || !existsSync(join(folder, file)); });
}
type CastEntry = { id: string; source?: unknown; voiceOnly?: unknown };
function readCast(storyboardDir: string): CastEntry[] {
  const file = join(storyboardDir, 'cast.json');
  if (!existsSync(file)) return [];
  let list: unknown;
  try { list = (JSON.parse(readFileSync(file, 'utf8')) as { characters?: unknown }).characters; } catch { list = undefined; }
  // An older snapshot keys its characters by id.
  if (list && typeof list === 'object' && !Array.isArray(list)) list = Object.entries(list).map(([id, value]) => ({ ...(value as object), id }));
  if (!Array.isArray(list) || list.some((entry) => typeof (entry as { id?: unknown })?.id !== 'string' || !(entry as { id: string }).id))
    throw new Error('cast_unreadable: storyboard/cast.json needs {"characters":[{"id","source"}]}');
  return list as CastEntry[];
}
/** Refuses a cast entry without its identity.md, or an on-screen character without its face, front and back panels. */
function checkCast(storyboardDir: string, cast: CastEntry[]): void {
  const problems: string[] = [];
  for (const { id, source, voiceOnly } of cast) {
    const identity = typeof source === 'string' && source ? resolve(storyboardDir, source) : '';
    const folder = dirname(identity);
    if (!identity || basename(identity) !== 'identity.md' || basename(folder) !== id || basename(dirname(folder)) !== 'characters'
      || basename(dirname(dirname(folder))) !== 'assets' || !existsSync(identity)) {
      problems.push(`cast_source_missing: ${id} needs source pointing at an existing assets/characters/${id}/identity.md (character_manage)`);
      continue;
    }
    const missing = voiceOnly === true ? [] : missingPanels(folder);
    if (missing.length) problems.push(`character_panel_missing: ${id} has no ${missing.join(', ')} sheet panel (character_panel)`);
  }
  if (problems.length) throw new Error(`${problems.join('; ')} — finish the character sheets before the episode story; a narrator who is never seen takes "voiceOnly": true in cast.json`);
}
/** Inside an episode the story tools wait for a ready cast on a board that is, or is about to become, story-first. */
function requireEpisodeCast(path: string, win: Board): void {
  const dir = dirname(scenesPath(path));
  const story = win.STORY as { authoring?: unknown } | undefined;
  if (!workflowEpisode(dir) || (story && story.authoring !== 'story-first')) return;
  const cast = readCast(dir);
  if (!cast.length) throw new Error('cast_required: an episode story starts after storyboard/cast.json names its characters (storyboard §1)');
  checkCast(dir, cast);
}
/** The episode cast: storyboard/cast.json, checked on a story-first board; an older board also accepts SB_DOC.characters ids. */
function castRegistry(path: string, win: Board): { ids: Set<string>; voiceOnly: Set<string> } {
  const dir = dirname(scenesPath(path));
  const cast = readCast(dir);
  const storyFirst = (win.STORY as { authoring?: unknown } | undefined)?.authoring === 'story-first';
  if (storyFirst) checkCast(dir, cast);
  const ids = new Set(cast.map((entry) => entry.id));
  const voiceOnly = new Set(cast.filter(entry => entry.voiceOnly === true).map(entry => entry.id));
  if (!storyFirst) {
    const list = (win.SB_DOC as { characters?: unknown } | undefined)?.characters;
    const entries = Array.isArray(list) ? list : Object.entries(list ?? {}).map(([id, value]) => ({ ...(value as object), id }));
    for (const entry of entries) if (typeof entry?.id === 'string') {
      if (!ids.has(entry.id) && entry.voiceOnly === true) voiceOnly.add(entry.id);
      ids.add(entry.id);
    }
  }
  if (!ids.size) throw new Error('cast_required: snapshot the episode cast in storyboard/cast.json first (storyboard §1)');
  return { ids, voiceOnly };
}
function shotIndex(shots: Shot[], id: string, tool: string): number {
  const index = shots.findIndex((shot) => shot.id === id);
  if (index < 0) throw new Error(`${tool}: no shot with id ${id} on this board`);
  return index;
}

export function writeShotCharacters(args: z.infer<typeof shotCharactersSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  const gaps = contract().outlineGaps(win);
  if (gaps.length) throw new Error('story_order: finish the story first (story_sequence → story_scene → story_shot) — ' + gaps.join('; '));
  const known = castRegistry(args.path, win);
  const shots = (win.SCENES ?? []).slice();
  const notes: Finding[] = [];
  for (const { id, characters, expression, bystanders: asked, extras: askedExtras } of args.shots) {
    const index = shotIndex(shots, id, 'shot_characters');
    // A bystander an earlier call placed stays until this call lists them as a character or names a new list.
    const bystanders = (asked ?? bystandersOf(shots[index])).filter((character) => asked || !characters.includes(character));
    const extras = (askedExtras ?? String((shots[index].visual as { extras?: unknown } | undefined)?.extras ?? '')).trim();
    if (bystanders.some((character) => characters.includes(character))) throw new Error(`shot_bystander_listed: a bystander of ${id} is also among its characters — list each person once`);
    if (nonEnglishOutsideQuotes(extras)) throw new Error(`image_prompt_language: ${id}'s extras must be English; they go into the image and video prompts`);
    for (const [character, cue] of Object.entries(expression ?? {})) {
      if (!characters.includes(character) && !bystanders.includes(character)) throw new Error(`shot_expression_unknown: ${character} is not among ${id}'s characters`);
      if (nonEnglishOutsideQuotes(cue)) throw new Error(`image_prompt_language: ${id}'s expression for ${character} must be English; it goes into the image and video prompts`);
    }
    for (const character of [...characters, ...bystanders]) {
      if (!known.ids.has(character)) throw new Error(`cast_unknown: ${character} is not in the episode cast`);
      if (known.voiceOnly.has(character)) throw new Error(`cast_voice_only: ${character} is voiceOnly in cast.json and is never on screen — give them sheet panels and drop voiceOnly first`);
    }
    const visual = (shots[index].visual ?? {}) as Record<string, unknown>;
    const before = contract().castOf(shots[index]);
    // A kept character keeps its { id, scope } entry.
    const scoped = ([] as unknown[]).concat(visual.character ?? []).filter((e): e is { id: string } => !!e && typeof e === 'object');
    const entries = characters.map((character) => scoped.find((e) => e.id === character) ?? character);
    // A character who leaves the frame keeps their lines, now heard off screen; the author revises them if needed.
    const lines = shots[index].narration ?? [];
    const speaking = bystanders.filter((character) => lines.some((line) => line.delivery === 'on_screen' && line.speaker === character));
    if (speaking.length) throw new Error(`shot_bystander_speaks: ${speaking.join(', ')} ${speaking.length > 1 ? 'have' : 'has'} an on-screen line in ${id} — the speaker belongs in characters, where the video call references them`);
    const left = [...new Set(lines.filter((line) => line.delivery === 'on_screen' && line.speaker && !characters.includes(line.speaker)).map((line) => line.speaker))];
    // The sheet panels of a character who left go with them — by their sheet folder or the id shot_image gives them
    // (<shot>-<character>-face|front|back); shot_image composes the new cast's.
    const gone = (before ?? []).filter((character) => !characters.includes(character));
    const theirs = (ref: Record<string, unknown>) => gone.some((character) => String(ref.path ?? '').match(/characters\/([^/]+)\//)?.[1] === character
      || ['face', 'front', 'back'].some((view) => ref.id === `${id}-${character}-${view}`));
    const references = Array.isArray(visual.references) && gone.length
      ? (visual.references as Array<Record<string, unknown>>).filter((ref) => ref?.role !== 'character' || !theirs(ref))
      : visual.references;
    // A character who stays keeps the state an earlier call gave them; one who leaves takes theirs along.
    const states = { ...(visual.expression as Record<string, string> | undefined), ...expression };
    const worn = Object.fromEntries([...characters, ...bystanders].filter((character) => states[character]).map((character) => [character, states[character]]));
    const { expression: _old, bystanders: _seen, extras: _crowd, ...rest } = visual;
    const others = JSON.stringify([bystandersOf(shots[index]), String(visual.extras ?? '').trim()]) !== JSON.stringify([bystanders, extras]);
    shots[index] = { ...shots[index], visual: { ...rest, character: entries.length ? entries : null, ...(bystanders.length ? { bystanders } : {}), ...(extras ? { extras } : {}), ...(Object.keys(worn).length ? { expression: worn } : {}), ...(references !== visual.references ? { references } : {}) },
      ...(left.length ? { narration: lines.map((line) => line.delivery === 'on_screen' && left.includes(line.speaker) ? { ...line, delivery: 'off_screen' as const } : line) } : {}) };
    if (left.length) notes.push({ level: 'warn', where: id, what: `${left.join(', ')} left the frame, so their on-screen lines are now off_screen — revise them with shot_dialogue if they should change` });
    const back = [...new Set(lines.filter((line) => line.delivery === 'off_screen' && line.speaker && characters.includes(line.speaker)).map((line) => line.speaker))];
    if (back.length) notes.push({ level: 'warn', where: id, what: `${back.join(', ')} ${back.length > 1 ? 'are' : 'is'} in the frame with off_screen lines — set their delivery with shot_dialogue if they speak on screen` });
    if ((visual.frames as { start?: unknown } | undefined)?.start && ((before && [...before].sort().join() !== [...characters].sort().join()) || others))
      notes.push({ level: 'warn', where: id, what: 'the start image shows the previous people — remake it with shot_image' });
    notes.push(...promptNotes(shots[index]));
  }
  const result = writeOutline(args.path, sha256, win, st, shots);
  return { ...result, findings: [...result.findings, ...notes] };
}

type DialogueLine = NonNullable<Shot['narration']>[number];

type RequestedLines = z.infer<typeof shotDialogueSchema>['shots'][number]['lines'];

// Authored events own their roles. On story-first shots without a separate
// performance, store the same roles on the source line used by shotEvents.
function assignRoles(target: StoryReference, request: RequestedLines[number]) {
  if (request.to !== undefined) {
    if (target.to !== request.to) delete target.audience;
    target.to = request.to;
  }
  if (request.audience === null) delete target.audience;
  else if (request.audience) target.audience = request.audience;
}

/** Keep direction and simultaneous actions with their lines while independent actions keep their slots. */
function dialoguePerformance(shot: Shot, lines: DialogueLine[], requests: RequestedLines, notes: Finding[]): unknown {
  const events = shot.performance;
  if (!Array.isArray(events) || !events.length) return events;
  const old = shot.narration ?? [];
  const {oldKeys, newKeys} = matchingSpeechGroupKeys(shot, {...shot,narration:lines});
  const groups = oldKeys.map(key => {
    const at = newKeys.indexOf(key);
    return oldKeys.indexOf(key) === oldKeys.lastIndexOf(key) && at === newKeys.lastIndexOf(key) ? at + 1 : 0;
  });
  const spoken = (event: StoryReference) => event?.kind === 'dialogue' || event?.kind === 'narration';
  const slots: number[] = [], directed = new Map<number, StoryReference>();
  for (const [i, event] of events.entries()) {
    const group = groups[event?.group - 1];
    if (spoken(event) && group && !directed.has(group)) {
      directed.set(group, event);
      slots.push(i);
    }
  }
  // A front insert belongs just before the next retained line. A trailing insert follows the last speech slot.
  const bySlot = new Map<number, StoryReference[]>();
  let pending: StoryReference[] = [], slot = 0;
  for (const [i, line] of lines.entries()) {
    const group = i + 1, prior = directed.get(group);
    const oldLine = prior && old[Number(prior.group) - 1];
    const kind = prior && (oldLine?.delivery === 'voiceover') === (line.delivery === 'voiceover') ? prior.kind
      : line.delivery === 'voiceover' ? 'narration' : 'dialogue';
    const cue: StoryReference = {...prior, kind, character:line.speaker, group};
    if (prior && oldLine && (oldLine.speaker !== line.speaker || oldLine.delivery !== line.delivery || oldLine.voiceoverKind !== line.voiceoverKind)) {
      // A stable line can pass to another person or become an inner thought. Its old public roles no longer identify this performance.
      delete cue.audience;
      delete cue.to;
      if (prior.audience || prior.to) notes.push({level:'warn', code:'edit_speech_roles', where:String(shot.id),
        what:`edit_speech_roles: speaker or delivery changed on line ${line.id}. Recheck the addressee and record only the roles the audience can now recognize.`});
    }
    assignRoles(cue,requests[i]);
    if (kind === 'dialogue' && !cue.to) cue.to = 'unidentified';
    pending.push(cue);
    if (prior) { bySlot.set(slots[slot++], pending); pending = []; }
  }
  const firstSpeech = events.findIndex(spoken);
  if (pending.length) {
    const at = slots.at(-1) ?? (firstSpeech >= 0 ? firstSpeech : events.length);
    bySlot.set(at, [...(bySlot.get(at) ?? []), ...pending]);
  }
  const updated = events.flatMap((event, i) => {
    if (spoken(event)) return bySlot.get(i) ?? [];
    if (event?.kind !== 'action' || event.withGroup === undefined) return [event];
    const group = groups[event.withGroup - 1] ?? 0;
    if (!group) notes.push({level:'warn', code:'edit_speech_group_reference', where:String(shot.id),
      what:`edit_speech_group_reference: action ${i + 1} lost speech group ${event.withGroup}. Choose the line it accompanies or make the action sequential.`});
    return [group === event.withGroup ? event : {...event, withGroup:group}];
  });
  return updated.concat(bySlot.get(events.length) ?? []);
}

export function writeShotDialogue(args: z.infer<typeof shotDialogueSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  const known = castRegistry(args.path, win);
  const shots = (win.SCENES ?? []).slice();
  const notes: Finding[] = [];
  const used = new Set(shots.flatMap((shot) => (shot.narration ?? []).map((line) => line.id).filter(Boolean)));
  for (const { id, lines } of args.shots) {
    const index = shotIndex(shots, id, 'shot_dialogue');
    const cast = contract().castOf(shots[index]);
    if (!cast) throw new Error(`story_order: set ${id}'s characters with shot_characters before its lines`);
    const old = shots[index].narration ?? [];
    const reserved = new Set([...old, ...lines].map(line => line.id).filter(Boolean));
    for (const line of old) if (line.id) used.delete(line.id);
    const next = lines.map((line, n): DialogueLine => {
      if (!known.ids.has(line.speaker)) throw new Error(`cast_unknown: speaker ${line.speaker} is not in the episode cast`);
      const previous = line.id ? old.find(entry => entry.id === line.id) : undefined;
      if (line.voiceoverKind && line.delivery && line.delivery !== 'voiceover')
        throw new Error('An inner thought requires voiceover delivery');
      const kind = line.voiceoverKind === undefined ? previous?.voiceoverKind : line.voiceoverKind;
      const delivery = line.delivery ?? (kind || previous?.voiceoverKind ? 'voiceover' : previous?.speaker === line.speaker && previous.delivery ? previous.delivery : cast.includes(line.speaker) ? 'on_screen' : 'voiceover');
      if (delivery === 'on_screen' && !cast.includes(line.speaker))
        throw new Error(`story_order: ${line.speaker} speaks on screen in ${id} but is not among its characters — add them with shot_characters`);
      let lineId = line.id;
      for (let k = n + 1; !lineId; k++) if (!used.has(`${id}-l${k}`) && !reserved.has(`${id}-l${k}`)) lineId = `${id}-l${k}`;
      if (used.has(lineId)) throw new Error(`shot_dialogue: line id ${lineId} is already used`);
      used.add(lineId);
      // A line revised by its id keeps its acting and audio binding; a changed text makes that audio stale.
      const updated: DialogueLine = { ...previous, id: lineId, speaker: line.speaker, delivery, tts: line.tts, sub: line.sub };
      if (line.acting !== undefined) updated.acting = line.acting;
      else if (previous?.acting && (previous.speaker !== line.speaker || previous.tts !== line.tts || (!!previous.delivery && previous.delivery !== delivery) ||
          (previous.voiceoverKind ?? null) !== (kind ?? null) ||
          // A shot with its own performance rows keeps the listener there, so a stored line may carry none.
          (line.to !== undefined && previous.to !== undefined && previous.to !== line.to)))
        notes.push({level:'warn',where:lineId,what:'This line changed and kept its earlier acting. Check that the delivery still fits the new line.'});
      if (line.to && !['self','audience','unidentified'].includes(line.to)) {
        if (!known.ids.has(line.to)) throw new Error('cast_unknown: listener ' + line.to + ' is not in the episode cast');
        if (delivery === 'voiceover') throw new Error('shot_dialogue: a voiceover cannot address an in-world listener');
      }
      const authored = Array.isArray(shots[index].performance) && shots[index].performance.length > 0;
      if (authored || previous?.speaker !== line.speaker || previous?.delivery !== delivery || previous?.voiceoverKind !== kind) {
        delete updated.to;
        delete updated.audience;
      }
      if (!authored) assignRoles(updated,line);
      const eventKey = line.scenarioLine;
      if (eventKey) {
        updated.scenarioLine = eventKey;
        const beats = st.scenes.find(scene => scene.no === shots[index].scene)?.pictureBeats;
        if (!beats?.some(beat => beat.scenarioEvents?.includes(eventKey)))
          notes.push({level:'warn',where:id,what:`No picture beat in this scene lists ${eventKey} in scenarioEvents. Check the event key before placing the line in an action.`});
      } else if (eventKey === null || previous?.tts !== line.tts || previous.speaker !== line.speaker) {
        delete updated.scenarioLine;
      }
      if (line.sentenceId) Object.assign(updated,{sentenceId:line.sentenceId});
      else if (previous?.tts !== line.tts) delete updated.sentenceId;
      if (line.spokenSeconds) Object.assign(updated,{spokenSeconds:line.spokenSeconds});
      else if (previous?.tts !== line.tts) delete updated.spokenSeconds;
      if (kind && delivery === 'voiceover') updated.voiceoverKind = kind;
      else delete updated.voiceoverKind;
      return updated;
    });
    const performance = dialoguePerformance(shots[index], next, lines, notes);
    shots[index] = { ...shots[index], narration: next, ...(performance !== undefined ? {performance} : {}) };
    notes.push(...promptNotes(shots[index]));
  }
  const written = new Set(args.shots.map(shot => shot.id));
  // Resolve stable IDs first, then reject the entire batch before any guarded write.
  const issues = actingFindings(shots.filter(shot => shot.id && written.has(shot.id)));
  const result:ApplyResult = issues.length ? {
    file:scenesPath(args.path), ...headFields(sha256,readAuthoringStatus(timingEpisode(scenesPath(args.path)),win)),
    written:false, created:false, approvalDropped:false,
    shots:shots.length, scenes:st.scenes.length, sequences:st.sequences.length, synced:0, findings:issues,
  } : writeOutline(args.path, sha256, win, st, shots);
  const delivery = scenarioDelivery(result.file, {...win, SCENES:shots});
  const deliveryNotes = delivery.open.filter(note => written.has(note.shot));
  return { ...result, findings: [...result.findings, ...notes], ...(delivery.noted ? {delivery:{noted:delivery.noted, open:delivery.open.length}} : {}),
    ...(deliveryNotes.length ? {deliveryNotes} : {}) };
}

/** The writer's delivery notes that no line of the board carries yet. An unreadable scenario has none. */
function scenarioDelivery(file: string, board: Board): {noted:number; open:NonNullable<ApplyResult['deliveryNotes']>} {
  try {
    const {readContract} = loadFromHere(join(REFERENCES_DIR, 'scenario-v2.js')) as {readContract(body:string):{beats?:unknown[]}};
    const {openDelivery} = loadFromHere(join(REFERENCES_DIR, 'scenario-speech.js')) as {openDelivery(beats:unknown, board:Board):{noted:number; open:NonNullable<ApplyResult['deliveryNotes']>}|null};
    return openDelivery(readContract(readFileSync(join(dirname(file), 'scenario.md'), 'utf8')).beats, board) ?? {noted:0, open:[]};
  } catch { return {noted:0, open:[]}; }
}

// A video prompt shot_prompt wrote goes stale when what it was written from changes (structure-contract.js promptDrift).
// The techniques a written video prompt quotes besides the move: focus and beat accents.
const isFocus = (id: string) => { const fields = techniqueContract().entries.find((entry) => entry.id === id)?.fields as Record<string, unknown> | undefined;
  return !!(fields?.focus || fields?.accent); };
const DRIFT_WORDS: Record<string, string> = { frames: 'frame plan', cast: 'characters', lines: 'on-screen lines', camera: 'camera move', focus: 'focus or beat accent', framing: 'size, angle or depth', people: 'bystanders or extras' };
function promptNotes(shot: Shot): Finding[] {
  const drift = contract().promptDrift(shot, isFocus);
  return drift.length ? [{ level: 'warn', where: String(shot.id), what: `the video prompt predates a change of ${drift.map((key) => DRIFT_WORDS[key] ?? key).join(', ')} — the next video request compiles the current attributes` }] : [];
}

// Step 3: the attributes the review's icon row shows (user directive 2026-10-31).
const choice = z.object({ id: nonEmpty, reason: nonEmpty }).strict();
// The two routes keep their own pace words (render-routing.md): a video move is seen, a still window crawls.
const VIDEO_SPEEDS = ['slow', 'steady', 'fast'], STILL_SPEEDS = ['very slow', 'slow', 'fast', 'very fast'];
export interface ShotView {
  subject: string; reason: string; crop: string; mode: string; subjectId?: string; viewerId?: string;
  subjectType?: 'person' | 'object' | 'detail';
  perspective?: 'objective' | 'direct' | 'voyeuristic' | 'reflection' | 'diegetic' | 'inside-object';
  perspectiveDetail?: string;
  target?: { point: [number, number, number]; span: number };
}
export const shotViewContract = () => loadFromHere(join(REFERENCES_DIR, 'shot-view.js')) as {
  SCHEMA: Record<string, unknown>; validate(view: unknown): string[]; instructions(view: unknown): string;
  framingConflicts(size:string,view:ShotView,scene:string,noPerson:boolean):string[];
  withoutPeople(card:unknown):boolean;
};
const shotViewSchema = z.custom<ShotView>().superRefine((view, ctx) => {
  const issues = shotViewContract().validate(view);
  for (const [i, message] of issues.entries()) ctx.addIssue({ code: z.ZodIssueCode.custom,
    message: i < issues.length - 1 ? message : message + '. Expected form: ' + inputShape(shotViewContract().SCHEMA) });
  if (issues.length) return;
  for (const field of ['subject', 'crop', 'viewerId', 'perspectiveDetail'] as const) {
    if (view[field] && nonEnglishOutsideQuotes(view[field]))
      ctx.addIssue({code:z.ZodIssueCode.custom,path:[field],message:`video_prompt_language: view.${field} must be English`});
  }
});
export const shotIconsSchema = z.object({
  path: outlinePath,
  shots: z.array(z.object({
    id: shotIdSchema,
    render: sceneRenderSchema.optional().describe('Compatibility input for the owning scene'),
    motionGraphic: shotSchema.shape.shot.unwrap().shape.motionGraphic.unwrap().nullable().optional(),
    ...viewerIntent,
    arrangement: arrangementSchema.nullable().optional(), cutRole: cutRoleSchema.nullable().optional(),
    space:z.object({line:nonEmpty.nullable().optional(), layout:sceneText.nullable().optional(), facing:sceneText.nullable().optional()}).strict().optional(),
    light:sceneText.nullable().optional(),
    composition: compositionSchema.superRefine((value, ctx) => { for (const message of contract().validateComposition(value)) ctx.addIssue({code:z.ZodIssueCode.custom, message}); }).nullable().optional(),
    framing: shotFramingSchema.nullable().optional().describe('Emotional space and framing plan (asymmetric placement, leadRoom, headroom, negativeSpace, foreground, backgroundSeparation). Pass null to clear.'),
    lighting: shotLightingSchema.nullable().optional().describe('Structured directional lighting sculpture (inherit_scene, angle_and_exposure, or motivated_change). Pass null to clear.'),
    lineNeutral:z.literal(true).nullable().optional(), lineCrossing:lineCrossingSchema.nullable().optional(),
    angle: tuple(V.ANGLES.filter(angle => angle !== 'over')).optional().describe('Camera height or pitch preset (eye, shoulder, hip, knee, ground, low, worm, high, bird, overhead, or legacy dutch). An over-the-shoulder viewpoint belongs in view.mode.'),
    rollDeg: z.number().superRefine((v, ctx) => { const err = contract().validateRollDeg(v); if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err }); }).nullable().optional().describe('Optional horizon roll in degrees (+ clockwise, - counterclockwise), 0.5 to 35 in magnitude. Composes orthogonally with angle. Pass null to clear.'),
    optics:z.object({lensMm:z.number().positive().optional(), fStop:z.number().positive().optional(), focusDistanceM:z.number().positive().optional()}).strict().nullable().optional().describe('Measured or intended shot optics, only when specified'),
    soundPerspective:perspectiveSchema.nullable().optional(),
    backgroundPlate: z.string().min(1).nullable().optional().describe('An existing local photograph or clean plate from this camera position. Its geometry overrides the generic sheet for this shot. Pass null to return to the sheet.'),
    backgroundView: z.enum(['front', 'back']).optional().describe('Opening camera direction relative to the location sheet: front is its establishing view; back is the opposite view, 180 degrees around the same space. Saved as visual.camera.backgroundView; omitted keeps the choice, initially front.'),
    view: shotViewSchema.optional().describe('Content-led opening subject, crop and viewpoint; saved as visual.camera.view'),
    move: z.object({
      id: nonEmpty, reason: nonEmpty.optional(), target: nonEmpty.optional(), path: nonEmpty.optional(), on: nonEmpty.optional(), end: nonEmpty.optional(),
      dollyDirection: z.enum(['in', 'out']).optional(),
      amplitude: z.enum(['small', 'medium', 'large', 'full', 'micro']).optional(),
      scale: z.number().min(0.9).max(1.1).optional(),
      speed: z.enum(['very slow', 'slow', 'steady', 'fast', 'very fast']).optional(),
    }).strict()
      .refine((v) => v.id === 'camera.static' || !!v.reason, 'a camera move carries its reason; only camera.static may go without one').nullable().optional()
      .describe('A camera technique with a movement; on a still_camera cut, the still effect (push, pan, focus-in, hold …). On a shot-video board this is the shot\'s camera work and every generated shot states one: a move gives on (its cue), target, path and end, with speed slow, steady or fast; amplitude "micro" is a barely noticed move with on and target, and a micro dolly adds scale; {id:"camera.static", reason} holds the frame. null is refused there.'),
    focus: choice.extend({ fromId: nonEmpty.optional(), toId: nonEmpty.optional(), from: nonEmpty.optional(), to: nonEmpty.optional(), on: nonEmpty.optional() }).strict().nullable().optional()
      .describe('A camera technique with a focus field (camera.rack-focus) and the subjects it hands focus between. Set on for the action, line or sound that cues the shift. null removes it'),
    accents: z.array(choice.extend({ on: nonEmpty.optional() }).strict()).optional()
      .describe('Beat accents laid over the move (camera.speed-ramp, camera.impact-shake), each with the moment it fires on in English; [] removes them'),
    depth: depthSchema.optional(),
    frames: z.object({ mode: z.enum(['first', 'first_last', 'reference']), reason: nonEmpty.optional(), endState: nonEmpty.optional() }).strict().optional()
      .describe('Frame plan: reference is MSR (subject images + start image)'),
    next: nextTransitionSchema.optional()
      .describe('Edit between separate cards. For generated takes use story_shot.transitionCue inside a take and story_scene.exitTransition between scenes.'),
  }).strict()).min(1),
}).strict();

/** shot_icons move as the shot's own camera work on a shot-video board: one move, or a held frame with its reason. */
function shotCameraWork(id: string, move: NonNullable<z.infer<typeof shotIconsSchema>['shots'][number]['move']>) {
  if (move.dollyDirection) throw new Error(`shot_icons ${id}: on a shot-video board describe a dolly zoom's travel in path`);
  const row = {technique:move.id, cue:move.on, target:move.target, path:move.path, end:move.end, speed:move.speed, amplitude:move.amplitude, scale:move.scale, reason:move.reason};
  const parsed = shotCameraWorkSchema.safeParse(JSON.parse(JSON.stringify(row)));
  // The author reads the names of the move input, where the technique is id and the cue is on.
  const input: Record<string,string> = {technique:'id', cue:'on'};
  if (!parsed.success) throw new Error(`shot_camera_work: shot_icons ${id} move: ` +
    parsed.error.issues.map(found => [input[String(found.path[0])] ?? found.path.join('.'), found.message].filter(Boolean).join(': ')).join('; '));
  return parsed.data;
}

export function writeShotIcons(args: z.infer<typeof shotIconsSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  const gaps = [...contract().outlineGaps(win), ...contract().castGaps(win)];
  if (gaps.length) throw new Error('story_order: write the story and every shot\'s characters first (story_shot → shot_characters) — ' + gaps.join('; '));
  const catalog = Object.fromEntries(techniqueContract().entries.map((entry) => [String(entry.id), entry as { category: string; fields: Record<string, string> }]));
  const field = (id: string, name: string) => catalog[id]?.category === 'camera' ? catalog[id].fields[name] : undefined;
  // Accept older clients that send the route alongside a shot. A scene gets one
  // decision, even when the same request also edits several of its camera moves.
  const choices = new Map<number, NonNullable<Scene['render']>>();
  for (const {id, render} of args.shots) {
    if (!render) continue;
    const card = (win.SCENES ?? [])[shotIndex(win.SCENES ?? [], id, 'shot_icons')];
    const owner = st.scenes.find(scene => scene.no === card.scene);
    if (owner && renderRouting().isDirectedCard(card)) acceptLegacyRoute(owner, render, win.SCENES ?? [], choices);
  }
  const structure = {...st, scenes:st.scenes.map(sc => choices.has(sc.no) ? {...sc, render:choices.get(sc.no)} : sc)};
  const shots = sceneRenderShots({...win, STRUCTURE:structure}).slice();
  const notes: Finding[] = [], unreasoned: string[] = [];
  // A 9:16 board gets each chosen value's vertical note back as a warning — advice for the choice, never a refusal.
  const vertical = !/16x9/.test(String(win.FORMAT ?? ''));
  for (const { id, render, motionGraphic, size, arrangement, cutRole, feel, info, why, landing, angle, rollDeg, light, composition, framing: shotFramingInput, lighting: shotLightingInput, space, lineNeutral, lineCrossing, view, backgroundView, backgroundPlate, optics, move: requestedMove, focus, accents, depth, soundPerspective, frames, next } of args.shots) {
    const index = shotIndex(shots, id, 'shot_icons');
    if (render && (shots[index].scene === undefined || !renderRouting().isDirectedCard(shots[index])))
      shots[index] = renderRouting().withSceneRender(shots[index], render);
    const plan = { ...(shots[index].shot ?? {}) } as Record<string, unknown>;
    const visual = { ...(shots[index].visual ?? {}) } as Record<string, unknown>;
    // The image prompt's composition, camera and focus inputs; changed rack endpoints matter even with the same technique id.
    const framing = () => JSON.stringify([plan.size, plan.arrangement, plan.angle, plan.lineNeutral, plan.lineCrossing, plan.depth, plan.space, plan.composition, plan.framing, plan.lighting, plan.light, plan.eyeline, visual.camera,
      (plan.render as { camera?: unknown } | undefined)?.camera, ((Array.isArray(plan.techniques) ? plan.techniques : []) as Array<{ id: string; from?: string; to?: string; fromId?: string; toId?: string }>)
      .filter((t) => { const entry = catalog[t.id] as { category?: string; fields?: Record<string, unknown> } | undefined;
        return !!entry && (entry.category === 'framing' || !!entry.fields?.focus || !!entry.fields?.viewpoint || !!entry.fields?.angle); }).map((t) => [t.id, t.from, t.to, t.fromId, t.toId])]);
    const framedBefore = framing();
    if (motionGraphic === null) delete plan.motionGraphic;
    else if (motionGraphic) plan.motionGraphic = motionGraphic;
    const routed = (plan.render ?? {}) as Record<string, unknown>;
    const sceneMoves = st.scenes.find(scene => scene.no === shots[index].scene)?.directionDefaults?.cameraMoves;
    if (requestedMove && routed.mode !== 'still_camera' && !sceneMoves && sceneCameraVersion(win) >= 1)
      throw new Error('scene_camera_plan_missing: choose directionDefaults.cameraMoves on the scene before setting shot framing. Use [] for a deliberate hold.');
    // On a shot-video board the generated shot states its own camera work; nothing is inherited from the scene.
    const ownsCamera = shotVideo().isShotVideo(win) &&
      shotVideo().isGeneratedShot(structure.scenes.find(scene => scene.no === shots[index].scene), {type:shots[index].type, shot:{render:routed}});
    if (!ownsCamera && (requestedMove?.scale !== undefined || ['full','micro'].includes(requestedMove?.amplitude ?? '')))
      throw new Error(`shot_icons ${id}: amplitude full or micro and scale belong to a shot's own camera work on a shot-video board. Here the scene directs them in directionDefaults.cameraMoves.`);
    // Older callers may explicitly select the default hold of a scene-owned setup.
    const sameHold = requestedMove?.id === 'camera.static' && sceneMoves &&
      !sceneMoves.some(row => row.pictureBeat === shots[index].pictureBeat);
    const move = sameHold && routed.mode !== 'still_camera' ? null : requestedMove;
    // why explains the size: a new size without its own why drops the old one.
    if (size && size !== plan.size && !why) delete plan.why;
    if (size) {
      const prior = shotFraming().framing(shots[index]);
      if (prior.arrangement) plan.arrangement = prior.arrangement;
      if (prior.cutRole) plan.cutRole = prior.cutRole;
      if (['pov','ots','back'].includes(String(plan.size)) && !view && !(visual.camera as {view?: unknown})?.view)
        throw new Error('shot_view_required: give the existing viewpoint its subject and crop in view when replacing a legacy viewpoint size');
      plan.size = size;
    }
    if (arrangement === null) delete plan.arrangement; else if (arrangement) plan.arrangement = arrangement;
    if (cutRole === null) delete plan.cutRole; else if (cutRole) plan.cutRole = cutRole;
    if (optics !== undefined) {
      const camera = { ...visual.camera as Record<string,unknown> };
      if (optics === null) { delete camera.lensMm; delete camera.fStop; delete camera.focusDistanceM; }
      visual.camera = { ...camera, ...optics };
    }
    const prevAngle = plan.angle;
    if (angle === 'dutch' && rollDeg === null)
      throw new Error(`shot_icons ${id}: angle "dutch" cannot clear rollDeg; set a non-dutch angle such as "eye" with rollDeg: null`);
    if (angle) {
      if (angle === 'dutch' && typeof rollDeg === 'number') {
        plan.angle = typeof prevAngle === 'string' && prevAngle && prevAngle !== 'dutch' && prevAngle !== 'over' ? prevAngle : 'eye';
      } else {
        plan.angle = angle;
      }
    }
    if (rollDeg !== undefined) {
      const camera = { ...(visual.camera as Record<string, unknown> | undefined) };
      if (rollDeg === null) {
        delete camera.rollDeg;
        if (plan.angle === 'dutch' && !angle) plan.angle = 'eye';
      } else {
        camera.rollDeg = rollDeg;
      }
      visual.camera = Object.keys(camera).length ? camera : undefined;
    }
    const effectiveMode = view?.mode ?? (visual.camera as { view?: { mode?: string } } | undefined)?.view?.mode;
    const effectiveAngle = typeof plan.angle === 'string' ? plan.angle : '';
    if (effectiveMode === 'ots' && ['hip', 'knee', 'ground', 'bird', 'worm', 'overhead'].includes(effectiveAngle))
      throw new Error(`shot_icons ${id}: angle "${effectiveAngle}" is incompatible with view.mode "ots"; use eye, shoulder, low or high (with optional rollDeg)`);
    if (effectiveMode === 'pov' && ['bird', 'worm', 'overhead'].includes(effectiveAngle))
      throw new Error(`shot_icons ${id}: angle "${effectiveAngle}" is incompatible with view.mode "pov"; keep POV tied to the observer's eye height`);
    if (light === null) delete plan.light; else if (light) plan.light = light;
    if (composition === null) delete plan.composition; else if (composition) plan.composition = composition;
    if (shotFramingInput === null) delete plan.framing; else if (shotFramingInput) plan.framing = shotFramingInput;
    if (shotLightingInput === null) delete plan.lighting;
    else if (shotLightingInput) {
      plan.lighting = shotLightingInput;
      if (shotLightingInput.mode === 'inherit_scene' && light === undefined) delete plan.light;
    }
    if (lineNeutral && (space?.line || lineCrossing) ||
        lineCrossing && space?.line && space.line !== lineCrossing.to)
      throw new Error('shot_axis_conflict: a neutral view has no side, and a crossing lands on its named destination');
    if (lineNeutral || lineCrossing || space) {
      const updated = {...plan.space as Record<string,unknown>};
      const line = lineNeutral ? undefined : (lineCrossing?.to ?? (space?.line !== undefined ? space.line : updated.line as string | undefined));
      if (line) updated.line = line;
      else delete updated.line;
      if (space?.layout === null) delete updated.layout; else if (space?.layout) updated.layout = space.layout;
      if (space?.facing === null) delete updated.facing; else if (space?.facing) updated.facing = space.facing;
      if (Object.keys(updated).length) plan.space = updated;
      else delete plan.space;
      if (line) delete plan.lineNeutral;
      if (lineNeutral || space?.line !== undefined && !lineCrossing && (plan.lineCrossing as {to?:string})?.to !== line) delete plan.lineCrossing;
    }
    if (lineNeutral === null) delete plan.lineNeutral;
    else if (lineNeutral) plan.lineNeutral = true;
    if (lineCrossing === null) delete plan.lineCrossing;
    else if (lineCrossing) plan.lineCrossing = lineCrossing;
    if (backgroundPlate !== undefined) {
      const camera = { ...(visual.camera as Record<string, unknown> | undefined) };
      if (backgroundPlate === null) delete camera.backgroundPlate;
      else {
        if (!existsSync(resolve(dirname(scenesPath(args.path)), backgroundPlate)))
          throw new Error('background_plate_missing: supply a local camera-matched image');
        camera.backgroundPlate = backgroundPlate;
      }
      visual.camera = camera;
    }
    if (backgroundView) visual.camera = { ...(visual.camera as Record<string, unknown> | undefined), backgroundView };
    if (view) {
      shotViewSchema.parse(view);
      // The structured view replaces old opening prose and flags, not the closing camera.
      const { framing: _framing, rear: _rear, pov: _pov, ...camera } = (visual.camera ?? {}) as Record<string, unknown>;
      visual.camera = { ...camera, view };
      const previousSubject = (camera.view as ShotView|undefined)?.subject;
      if (!plan.intentKey && (!plan.info || plan.info === previousSubject)) plan.info = view.subject;
    }
    for (const [key,value] of Object.entries({feel,info,why,landing})) {
      if (value === null) delete plan[key];
      else if (value !== undefined) plan[key] = value;
    }
    const opening = (visual.camera as {view?:ShotView})?.view;
    if (size || view || why !== undefined) delete plan.autoSize;
    if (!size && !opening && why !== null && feel === shots[index].shot?.feel && info === shots[index].shot?.info && feel && info)
      applyIntentSize(plan,shots[index],shots[index].moments?.[0]?.visible,shots[index].visual?.guideFrames,
        st.scenes.find(scene=>scene.no===shots[index].scene));
    if ((size || view) && typeof plan.size === 'string' && opening) {
      const views = shotViewContract();
      const conflicts = views.framingConflicts(plan.size,opening,'',views.withoutPeople(shots[index]));
      if (conflicts.length) throw new Error('shot_framing_conflict: ' + id + ' ' + conflicts.join('. '));
    }
    // why is the size's reason and view.reason the viewpoint's: neither is copied into the other.
    if ((size || view) && plan.size && !plan.why) unreasoned.push(id);
    const sound = {...shots[index].sound};
    if (depth || soundPerspective !== undefined) {
      const previousDepth = plan.depth as Record<string,unknown> | undefined;
      const perspective = soundPerspective !== undefined ? soundPerspective : depth?.sound ?? sound.perspective ?? previousDepth?.sound;
      if (perspective === null) delete sound.perspective; else if (perspective !== undefined) sound.perspective = perspective;
      if (previousDepth?.sound) {
        const {sound: legacy, ...optical} = previousDepth;
        plan.depth = optical;
      }
    }
    if (depth) {
      const errors = contract().validateDepth(depth);
      if (errors.length) throw new Error(`shot_icons ${id}: depth — ${errors.join('; ')}`);
      const {sound: legacy, ...optical} = depth;
      plan.depth = optical;
    }
    // The prompts quote these words, so another language is refused here rather than later at shot_prompt.
    for (const [name, value] of [['move.target', routed.mode === 'still_camera' ? undefined : move?.target], ['focus.from', focus?.from], ['focus.to', focus?.to], ['focus.on', focus?.on], ['move.path', move?.path], ['move.on', move?.on], ['move.end', move?.end],
      ...(accents ?? []).map((accent) => ['accents.on', accent.on])] as Array<[string, string | undefined]>) {
      const foreign = value ? nonEnglishOutsideQuotes(value) : '';
      if (foreign) throw new Error(`video_prompt_language: shot_icons ${id} ${name} has "${foreign}"; write it in English, the image and video prompts quote it`);
    }
    let techniques = (Array.isArray(plan.techniques) ? plan.techniques : []) as Array<{ id: string; reason?: string }>;
    let angleTechniquesCleaned = false;
    if ((angle || plan.angle !== prevAngle) && techniques.length) {
      const beforeLen = techniques.length;
      techniques = techniques.filter(t => {
        const entry = catalog[t.id];
        return !(entry?.category === 'camera' && entry.fields?.angle && entry.fields.angle !== plan.angle);
      });
      angleTechniquesCleaned = techniques.length !== beforeLen;
    }
    if (move && routed.mode !== 'still_camera' && sceneMoves)
      throw new Error('scene_camera_owner: write generated camera movement in storyboard_scene.directionDefaults.cameraMoves. Use this shot for framing and guideFrames.');
    if (move?.end && routed.mode === 'still_camera') throw new Error('shot_icons: move.end sets the landing of a generated video shot');
    if (move?.dollyDirection && move.id !== 'camera.dolly-zoom')
      throw new Error('shot_icons: dollyDirection sets the physical travel of a dolly zoom');
    if (move?.path && (routed.mode === 'still_camera' || move.id === 'camera.static'))
      throw new Error('shot_icons: move.path describes the travel of a moving video camera');
    if (move?.amplitude && (routed.mode === 'still_camera' || move.id === 'camera.static'))
      throw new Error('shot_icons: amplitude describes the range of a moving video camera');
    if (ownsCamera && move !== undefined) {
      if (move === null) throw new Error(`shot_camera_required: ${id} states its camera work on this board. Hold the frame with move {id:"camera.static", reason}.`);
      plan.cameraWork = shotCameraWork(id, move);
      // One owner: the earlier per-shot movement fields go in the same write.
      techniques = techniques.filter(t => !field(t.id,'movement'));
      const {movement, speed, amplitude, target, path, cue, end, ...view} = (visual.camera ?? {}) as Record<string,unknown>;
      visual.camera = Object.keys(view).length ? view : undefined;
    } else if (move === null) {
      if (routed.mode === 'still_camera') throw new Error('shot_icons: a still effect is authored on the shot');
      techniques = techniques.filter(t => !field(t.id,'movement'));
      const {movement, speed, amplitude, target, path, purpose, cue, end, ...view} = (visual.camera ?? {}) as Record<string,unknown>;
      visual.camera = Object.keys(view).length ? view : undefined;
    } else if (move && routed.mode === 'still_camera') {
      // A still cut moves the window over the picture (render-routing.js STILL_CAMERA_EFFECTS).
      if (!stillCameraEffectList().includes(move.id)) throw new Error(`shot_icons ${id}: a still_camera move is one of ${stillCameraEffectList().join(', ')}`);
      if (move.speed && !STILL_SPEEDS.includes(move.speed)) throw new Error(`shot_icons ${id}: a still effect's speed is ${STILL_SPEEDS.join(', ')}`);
      // A different effect brings its own target and pace; the same effect keeps what it had unless given.
      const { target: oldTarget, ...still } = (routed.camera ?? {}) as Record<string, unknown>;
      const target = move.target ?? (still.effect === move.id ? oldTarget : undefined);
      const { motionIntent, ...kept } = routed as { motionIntent?: { type?: string } };
      plan.render = { ...kept, camera: { ...still, effect: move.id, reason: move.reason, ...(target !== undefined ? { target } : {}) },
        // A hold is a deliberate still beat, not a missing move (motion-expectation.js intentional_still).
        ...(move.id === 'hold' ? { motionIntent: { type: 'intentional_still', reason: move.reason } } : motionIntent && motionIntent.type !== 'intentional_still' ? { motionIntent } : {}) };
      // The still lane reads its pace from visual.camera.speed (render-routing.md).
      const { speed: oldSpeed, ...lens } = (visual.camera ?? {}) as Record<string, unknown>;
      const speed = move.speed ?? (still.effect === move.id ? oldSpeed : undefined);
      if (speed !== undefined || visual.camera) visual.camera = speed !== undefined ? { ...lens, speed } : Object.keys(lens).length ? lens : undefined;
    } else if (move) {
      const movement = field(move.id, 'movement');
      if (!movement) throw new Error(`shot_icons ${id}: ${move.id} is not a camera move in the technique catalog`);
      if (move.speed && !VIDEO_SPEEDS.includes(move.speed)) throw new Error(`shot_icons ${id}: a camera move's speed is ${VIDEO_SPEEDS.join(', ')}`);
      // The same move: its technique, or — before any move technique was recorded — the authored visual.camera move.
      const prior = String((visual.camera as { movement?: unknown } | undefined)?.movement ?? '').toLowerCase();
      const priorId = techniques.find(t => field(t.id, 'movement'))?.id ?? Object.keys(catalog).find(id => field(id, 'movement') === prior);
      const priorDollyDirection = /^dolly zoom (in|out)$/.exec(prior)?.[1];
      const reversed = move.dollyDirection && priorDollyDirection && move.dollyDirection !== priorDollyDirection;
      const same = !reversed && (priorId ? priorId === move.id : prior.startsWith(movement + ' '));
      techniques = [...techniques.filter((t) => !field(t.id, 'movement')), { id: move.id, ...(move.reason ? { reason: move.reason } : {}) }];
      // Keep qualifiers on a repeated move. A new camera path has its own trigger and landing.
      const { speed: oldSpeed, target: oldTarget, path:oldPath, purpose:oldPurpose, cue:oldCue, amplitude:oldAmplitude, end:oldEnd, ...camera } = (visual.camera ?? {}) as Record<string, unknown>;
      const speed = move.speed ?? (same ? oldSpeed : undefined) ?? field(move.id, 'speed');
      const target = move.target ?? (same ? oldTarget : undefined);
      const path = move.path ?? (same ? oldPath : undefined);
      const end = move.end ?? (same ? oldEnd : undefined);
      const amplitude = move.amplitude ?? (same ? oldAmplitude : undefined);
      // film-techniques.js findings: visual.camera.movement starts with the technique's movement.
      let travel = same && prior.startsWith(movement) && (!move.path || priorDollyDirection) ? camera.movement : movement;
      if (move.dollyDirection) travel = movement + ' ' + move.dollyDirection;
      visual.camera = { ...camera, movement: travel,
        ...(path ? {path} : {}), ...(same && oldPurpose ? {purpose:oldPurpose} : {}),
        ...(end ? {end} : {}), ...(amplitude ? {amplitude} : {}), ...(speed !== undefined ? { speed } : {}), ...(target !== undefined ? { target } : {}), ...((move.on || same && oldCue) ? {cue:move.on || oldCue} : {}) };
    }
    if (focus !== undefined) {
      // A still cut moves its focus with the still effect itself; a focus technique there would reach no prompt.
      if (focus && routed.mode === 'still_camera') throw new Error(`shot_icons ${id}: a still_camera cut moves its focus with the still effect (move rack-focus or focus-in), not a focus technique`);
      if (focus && !field(focus.id, 'focus')) throw new Error(`shot_icons ${id}: ${focus.id} is not a focus technique`);
      if (focus && !(focus.from && focus.to)) notes.push({ level: 'warn', where: id, what: `${focus.id} names no subjects — give from and to, the subject sharp first and the one sharp last, so the video prompt can say what the focus moves between` });
      techniques = [...techniques.filter((t) => !field(t.id, 'focus')), ...(focus ? [focus] : [])];
    }
    if (accents !== undefined) {
      // An accent is a sentence of the video prompt; a still cut has none.
      if (accents.length && routed.mode === 'still_camera') throw new Error(`shot_icons ${id}: a still_camera cut takes no beat accent — it has no video prompt to carry one`);
      for (const accent of accents) {
        if (!field(accent.id, 'accent')) throw new Error(`shot_icons ${id}: ${accent.id} is not a beat accent`);
        if (!accent.on) notes.push({ level: 'warn', where: id, what: `${accent.id} names no moment — give on (the kick landing, each footfall); without it the video prompt says "${field(accent.id, 'cue')}"` });
      }
      techniques = [...techniques.filter((t) => !field(t.id, 'accent')), ...accents];
    }
    if (angleTechniquesCleaned || (move !== undefined && routed.mode !== 'still_camera') || focus !== undefined || accents !== undefined) {
      if (techniques.length || plan.techniques !== undefined) plan.techniques = techniques;
    }
    // A scene may own the endpoint asset while the shot owns the closing story state.
    if (frames?.mode === 'first_last' && frames.endState) {
      plan.videoDesign = {...plan.videoDesign as Record<string,unknown>,after:frames.endState};
    }
    if (frames && !(routed.mode === 'generated_video' && st.scenes.some(scene => scene.no === shots[index].scene && scene.frames !== undefined))) {
      const old = (visual.frames ?? {}) as Record<string, unknown>, next: Record<string, unknown> = { ...old, ...frames };
      // A reason explains one plan: a new mode given without its own reason does not inherit the old one.
      if (old.mode !== frames.mode && !frames.reason) delete next.reason;
      // Only a first_last plan carries an end image; any other plan takes it off (the file stays in images/).
      if (frames.mode !== 'first_last') {
        if (typeof old.end === 'string') notes.push({ level: 'warn', where: id, what: `the end image ${old.end} is off the shot — a ${frames.mode} plan has no end image` });
        delete next.end; delete next.endState; delete next.endProps; delete visual.endPrompt;
      }
      visual.frames = next;
    }
    if ((visual.frames as { start?: unknown } | undefined)?.start && framing() !== framedBefore)
      notes.push({ level: 'warn', where: id, what: 'the start image was made for the previous size, angle, depth, camera or focus — remake it and any end image with shot_image' });
    shots[index] = { ...shots[index], shot: plan, visual, ...(shots[index].sound || Object.keys(sound).length ? {sound} : {}) } as Shot;
    if (next) {
      if (index + 1 >= shots.length) throw new Error(`shot_icons ${id}: the last shot has no next shot to join`);
      try { applyTransition(shots, index + 1, next, st.scenes, shotVideo().isShotVideo(win)); } catch (error) { throw new Error(`shot_icons ${id} next: ${(error as Error).message}`); }
    }
    notes.push(...promptNotes(shots[index]));
    if (vertical) {
      const t = techniqueContract(), still = (plan.render as { mode?: string } | undefined)?.mode === 'still_camera';
      const mode = depth ? String((depth as { mode?: unknown }).mode ?? '') : undefined;
      const picks: Array<[string, string | undefined, Record<string, unknown> | null | undefined]> = [
        ['size', size, size ? t.guide('size', size) : null], ['angle', angle, angle ? t.guide('angle', angle) : null],
        ['move', move?.id, move ? (still ? t.guide('still', move.id) : t.byId[move.id]) : null], ['focus', focus?.id, focus ? t.byId[focus.id] : null],
        ['depth', mode, mode ? t.guide('depth', mode) : null]];
      for (const [attribute, value, card] of picks)
        if (value && typeof card?.vertical === 'string') notes.push({ level: 'warn', where: id, what: `9:16 note, ${attribute} ${value}: ${card.vertical}` });
    }
  }
  if (unreasoned.length) notes.push({ level: 'warn', where: 'shot_icons', what: `no why on ${unreasoned.join(', ')} — the size stands without a reason of its own` });
  const touched = new Set(args.shots.map((shot) => shot.id));
  const undirected = shotVideo().missingCameraWork({...win, STRUCTURE:structure, SCENES:shots}).filter(id => touched.has(id));
  if (undirected.length) throw new Error('shot_camera_required: state the camera work of ' + undirected.join(', ') +
    ' in this call with move. A held frame is {id:"camera.static", reason}.');
  // A wide shot this call left held with no reason is named, never refused: the board does not show a move was compared there.
  const heldWide = shotDirection().held(shots).wideWithoutReason.filter((id) => touched.has(id));
  if (heldWide.length) notes.push({ level: 'warn', where: 'shot_icons', what: `wide shots held with no reason: ${heldWide.join(', ')} — the board does not show whether a move was compared there (action-direction.md step 2)` });
  // mochi_bo (2026-11-20): 337 of 390 video shots held and 29 never chose, mostly set by one call over every shot.
  // Both are named here; nothing is refused and no share of moving shots is asked for.
  const cameraOf = (s: Shot) => String((s.visual as { camera?: { movement?: unknown } } | undefined)?.camera?.movement ?? '').trim();
  const videoSet = shots.filter((s) => touched.has(String(s.id)) && (s.shot as { render?: { mode?: string } } | undefined)?.render?.mode === 'generated_video');
  const sceneOwned = (s: Shot) => !!loadFromHere(join(REFERENCES_DIR,'scene-direction.js')).cameraState(st.scenes.find(sc => sc.no === s.scene), s);
  const unchosen = videoSet.filter((s) => !cameraOf(s) && !sceneOwned(s) && !resolvedDirection(st.scenes.find(sc => sc.no === s.scene), [s]).shots[0].camera).map((s) => s.id);
  if (unchosen.length) notes.push({ level: 'warn', where: 'shot_icons', what: `camera_move_unset on ${unchosen.join(', ')} — no move is chosen, so the video model decides the camera; set move (camera.static for a deliberate hold)` });
  if (videoSet.length >= 4 && videoSet.every((s) => /^(static|fixed|locked)/i.test(cameraOf(s))))
    notes.push({ level: 'warn', where: 'shot_icons', what: `all ${videoSet.length} video shots this call set are held — the board does not show a move compared on any; a move earns its place where the subject travels, something enters, or the beat turns while the shot runs (action-direction.md step 2)` });
  // A sentence this call left standing as the same reason on several shots is reported with its shots.
  for (const copy of shotDirection().copiedReasons(shots)) if (copy.shots.some((id) => touched.has(id)))
    notes.push({ level: 'warn', where: 'shot_icons', what: `the same ${copy.field} stands on ${copy.shots.length} shots (${copy.shots.join(', ')}): "${copy.text.slice(0, 80)}"` });
  const result = writeOutline(args.path, sha256, win, structure, shots);
  return { ...result, findings: [...result.findings, ...notes] };
}

// Step 4: each shot's start image — and an end image when its frame plan is first_last — composed
// from its characters' sheet panels, its place and props (user directive 2026-10-31).
export const shotImageSchema = z.object({
  path: outlinePath,
  id: shotIdSchema,
  openai:openaiFrameOptions.optional(),planId:z.string().regex(/^[a-f0-9]{64}$/).optional(),index:z.number().int().min(0).max(9).optional(),
  action: z.enum(['generate','complete','plan','select']).default('generate').describe('generate plans/runs a new image; complete adopts a saved host output without generating'),
  requestId: nonEmpty.optional().describe('The host handoff requestId to complete'),
  frame: z.enum(['start', 'end']).default('start').describe('start: the first image; end: the last image of a first_last shot'),
  momentId:nonEmpty.optional().describe('Select the required picture of one moment on a continuous shot.'),
  guideFrame: z.number().int().positive().optional().describe('One-based visual.guideFrames row to generate or complete'),
  prompt: nonEmpty.optional().describe('What the frame shows, in English: who is where, doing what, facing which way, expression and light'),
  usedReferenceImages: z.array(nonEmpty).optional().describe('On host completion, report the ordered file paths attached to the actual host image call'),
  matchShot: nonEmpty.optional().describe('For a new Codex v2 picture, match the cast and wardrobe in the last guide of this earlier shot ID. The current guide still sets framing and action.'),
  faceCharacter: nonEmpty.optional().describe('With editExisting, restore this visible character from their registered face panel while keeping the scene wardrobe'),
  fixOutfit: z.boolean().optional().describe('With editExisting, correct only the clothing or visible build that the saved review found different from the approved outfit frame. Other people and the framing stay'),
  outfitCharacters: z.array(nonEmpty).min(1).optional().describe('With fixOutfit, visible cast IDs to correct; defaults to everyone the saved review found different'),
  fixProportion: z.boolean().optional().describe('With editExisting, adjust out-of-spec character head-to-body or head-to-shoulder proportions against each target character\'s approved proportion baseline and face panel while preserving facial identity, outfit and shot composition'),
  proportionCharacters: z.array(nonEmpty).min(1).optional().describe('With fixProportion, visible cast IDs to rescale; defaults to all out-of-spec/rejected characters from the saved proportion review, or the visible cast'),
  editExisting: z.boolean().optional().describe('Edit the saved frame in place conceptually, saving a new version; prompt describes only the change'),
  relight: z.boolean().optional().describe('With editExisting, re-render lighting and tonal contrast of the saved frame from the current shot/scene lighting spec while preserving pose, camera, identities and wardrobe. Cannot be combined with reframe, sourceCrop, faceCharacter, fixProportion or fixOutfit.'),
  reframe: z.boolean().optional().describe('With editExisting, reapply the saved start-frame size, crop and viewpoint to correct a generated composition; prompt describes the opening action and correction'),
  sourceCrop: z.object({ x: z.number().int().nonnegative(), y: z.number().int().nonnegative(), width: z.number().int().positive(), height: z.number().int().positive() }).strict().optional()
    .describe('With reframe, an inspected rectangle in source-image pixels, e.g. {x:72,y:64,width:720,height:1280}; must fit the source and match output aspect. It becomes the GenAI composition reference, not the final output.'),
  preserve: nonEmpty.optional().describe('Details to preserve when editExisting is true'),
  location: nonEmpty.optional().describe('SB_DOC.locations id of the place, for the start image; an earlier call\'s choice stays when omitted, and an end image keeps the start\'s place'),
  role: z.enum(['shot_reference','scene_start','scene_end']).optional(),
  bystanders: z.array(nonEmpty).refine(ids => new Set(ids).size === ids.length, 'List each person once').optional()
    .describe('Additional visible cast IDs for this opening image only; each contributes their sheet to image composition.'),
  props: z.array(nonEmpty).optional().describe('SB_DOC.props ids seen in the frame; an earlier call\'s choice stays when omitted'),
  acceptIncompleteSheets: z.array(nonEmpty).min(1).optional().describe('Cast IDs whose sheet lacks the side view and which the user chose to draw as they are'),
  imageSize: z.enum(IMAGE_TIERS).optional(),
  size: z.string().regex(/^[1-9]\d{2,4}x[1-9]\d{2,4}$/).optional().describe('Output WIDTHxHEIGHT; default 1536x864 for 16:9, 864x1536 for 9:16. Fixed-size GPT models keep their supported preset with a framing warning.'),
  reserveUsd: z.number().finite().nonnegative().optional(),
}).strict();
const frameItem = shotImageSchema.omit({path:true,action:true,planId:true,index:true,acceptIncompleteSheets:true})
  .extend({frame:shotImageSchema.shape.frame.removeDefault().optional()});
const completionFields = frameItem.pick({id:true,frame:true,role:true,guideFrame:true,momentId:true,usedReferenceImages:true})
  .extend({requestId:nonEmpty});
const plannedFields = frameItem.omit({requestId:true,usedReferenceImages:true});
export const shotImageBatchSchema = z.discriminatedUnion('action',[
  z.object({path:outlinePath,action:z.literal('plan'),items:z.array(plannedFields).min(1).max(100)}).strict(),
  z.object({path:outlinePath,action:z.literal('handoff'),items:z.array(plannedFields.omit({openai:true,reserveUsd:true})).min(1).max(100)}).strict(),
  z.object({path:outlinePath,action:z.literal('complete'),items:z.array(completionFields).min(1).max(100)}).strict(),
]).superRefine(({items},ctx) => {
  const seen = new Set<string>();
  for (const [index,item] of items.entries()) {
    const path = ['items',index];
    if (seen.has(item.id)) ctx.addIssue({code:'custom',path,message:'Use one frame per distinct shot'});
    seen.add(item.id);
    if ([item.frame,item.role,item.guideFrame,item.momentId].filter(v => v!==undefined).length > 1)
      ctx.addIssue({code:'custom',path,message:'Choose only one frame, role, guideFrame or momentId'});
  }
});

/** An opening replacement changes the basis of later shots even if their own cards are untouched. */
export function shotImageWave({path,items}:z.infer<typeof shotImageBatchSchema>) {
  const {win,sha256,file} = readBoard(path);
  const cards = win.SCENES ?? [];
  const selected = new Set(items.map(row => row.id));
  const deferred = new Map<string,string>();
  for (const row of items) {
    const card = cards.find(card=>card.id===row.id);
    if (!card) continue; // The single-frame validator reports missing targets per row.
    const scene = win.STRUCTURE?.scenes.find(s => s.no === card.scene);
    const opener = scene && sceneImageOpening(win,scene);
    const first = opener?.shot?.id;
    const guide = row.guideFrame ?? (row.momentId ? (card.visual?.guideFrames?.findIndex(g=>g.momentIds?.includes(row.momentId!)) ?? -1)+1 : 0);
    if (first && first !== card.id && (shotVideo().isShotVideo(win) || scene?.frames || row.role) &&
        (selected.has(first) || !opener.image)) deferred.set(row.id,'finish the scene opener ' + first);
    else if ('matchShot' in row && row.matchShot && selected.has(row.matchShot)) deferred.set(row.id,'finish matchShot ' + row.matchShot);
    else if (guide > 1 && !contract().shotImage(win,card) && !card.referenceImage && !card.visual?.guideFrames?.[0]?.path)
      deferred.set(row.id,'finish the opening picture before its guides');
  }
  return {deferred,head:headFields(sha256,readAuthoringStatus(timingEpisode(file),win))};
}
type ImageRef = { id: string; path: string; role: string; use: string; purpose: string; wardrobe?: 'fitting'; defaultOutfit?: string };
function checkPictureAdoption(before:Board, next:Board, dir:string) {
  const prior=new Map(before.SCENES?.map(c=>[c.id,c]));
  const adopted:string[]=[];
  for (const card of next.SCENES??[]) {
    const old=prior.get(card.id);
    const choice=(c?:Shot)=>(c?.shot?.location as {studyChoice?:unknown}|undefined)?.studyChoice;
    if (choice(card) && sameShape(choice(card))!==sameShape(choice(old)))
      throw Error('legacy_site_required: compare locations and record the choice with location_manage select_study');
    const wasStaged=old && requiresStagedPicture(before,old,dir,false);
    const staged=requiresStagedPicture(next,card,dir,false);
    if(wasStaged && !staged)
      card.visual={...card.visual,requiresStaging:true};
    // Clearing stale pins is fine. Only the generation receipt can add one.
    const pins=(c?:Shot)=>c?.visual?.stagedPictures as Record<string,unknown>|undefined;
    for (const [key,value] of Object.entries(pins(card)??{})) {
      if (sameShape(value)!==sameShape(pins(old)?.[key]))
        throw Error('staged_picture_required: record '+card.id+' '+key+' with shot_image');
    }
    // A draft can name a scene opening before its first shot or set exists.
    const previous=old ? pictureSlots(before,old,wasStaged) : [];
    const added=pictureSlots(next,card,staged || !!wasStaged).filter(({key,file,sceneFrame})=>{
      if (!sceneFrame) return !previous.some(p=>!p.sceneFrame && p.key===key && p.file===file);
      // Moving a boundary changes which shot will need a fresh picture. Preserve
      // an untouched scene slot during planning and verify its new owner at use.
      const owner=before.STRUCTURE?.scenes.find(s=>s.no===(old?.scene??card.scene));
      return ![owner,...(owner?.parts??[])].some(take=>take?.frames?.[key as 'start'|'end']===file);
    });
    if (!added.length) continue;
    adopted.push(card.id!);
    if (!staged && !wasStaged) continue;
    locationContract().requireStoryboardPreviz(next,dir,card.scene,card.id);
    const digest=(file:string)=>createHash('sha256').update(readFileSync(resolve(dir,file))).digest('hex');
    for (const {key,file} of added) {
      if (!existsSync(resolve(dir,file)) || !matchesStagedPicture(next,card,key,digest(file),digest))
        throw Error('staged_picture_required: generate '+card.id+' '+key+' with its Blender guide using shot_image');
    }
  }
  if (adopted.length) requireAssets(next,dir,adopted);
}

export interface ShotImageRequest {
  stagedFrame?: 'start'|'end';
  editSource?: string;
  /** What the caller asked an edit to change, before scene wording was added. */
  edit?: { prompt: string; preserve?: string; from: string };
  /** Who a fixOutfit or fixProportion edit corrects and how. Its prompt alone does not say. */
  corrections?: string[];
  guideFrame?: number;
  continuity?: { shotId: string; index: number }[];
  boardRevision?: string;
  episode: string; assetId: string; requestId: string; tool?: string; operation: 'text' | 'edit';
  args: Record<string, unknown>; file: string; inputs: string[]; refs: ImageRef[]; location?: string; locationFrame?: Record<string, unknown>; props: string[]; prompt: string; warnings: Finding[];
  startBasis?: string;
  pictureOpening?: string;
  sourceBasis?: string;
  inputHashes?: Record<string, string>;
  originalInputs?: string[];
  sceneImageRole?: 'shot_reference'|'scene_start'|'scene_end';
  sceneNo?: number;
  stagingVersion?: 1 | 2 | 3 | 4;
  canonicalPanels?: boolean;
  relight?: boolean;
  faceCharacter?: string;
  proportionBaselines?: Array<{ id: string; version: string; referenceSha256: string; file: string }>;
  outfitFrames?: Array<{ characterId: string; id: string; sha256: string }>;
  bystanders?: string[];
}
interface ImageEdit { shotId: string; at: string; prompt: string; preserve?: string; from: { path: string; sha256: string }; to: { path: string; sha256: string } }
function beatImageStatus(shot:Shot, scene:Scene | undefined, role:string, image?:string) {
  const source = shot.pictureSources?.[role];
  if (!source || source.image !== image) return 'unknown';
  return source.opening === pictureOpening(shot,scene) ? 'current' : 'stale';
}
function sceneImageOpening(win: Board, scene: Scene) {
  const first = win.SCENES?.find(shot => shot.scene === scene.no);
  return { shot: first, image: scene.frames?.start ?? first?.referenceImage };
}

const CODEX_IMAGE_REFERENCE_LIMIT = 5;
const REFERENCE_TILE_SIZE = 512;
function packImageReferences(boardDir: string, files: string[], columns: number) {
  const stamp = createHash('sha256').update(JSON.stringify({
    columns, size: REFERENCE_TILE_SIZE, files: files.map(file => createHash('sha256').update(readFileSync(file)).digest('hex')),
  })).digest('hex');
  const packed = join(boardDir, 'images', 'inputs', `reference-sheet-${stamp}.png`);
  if (existsSync(packed)) return packed;
  mkdirSync(dirname(packed), {recursive:true});
  const temporary = packed + '.' + randomUUID() + '.png';
  const size = REFERENCE_TILE_SIZE;
  const tiles = files.map((_, i) =>
    `[${i}:v]scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2,setsar=1[t${i}]`);
  const stack = files.map((_, i) => `[t${i}]`).join('');
  const layout = files.map((_, i) => `${(i % columns) * size}_${Math.floor(i / columns) * size}`).join('|');
  const filter = [...tiles, `${stack}xstack=inputs=${files.length}:layout=${layout}:fill=black`].join(';');
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-filter_complex_threads', '1', ...files.flatMap(file => ['-i', file]),
      '-filter_complex', filter, '-frames:v', '1', temporary], {timeout:30_000, stdio:'pipe'});
    renameSync(temporary, packed);
  } catch {
    throw new Error('image_reference_pack_failed: ffmpeg could not arrange the Codex shot-image references');
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
  return packed;
}
type ShotFrame = { id: string; name: string; zoneId?: string; survey?: string[]; revision: number; manifest: string; manifestSha256: string; stateId: string; camera: { lensMm: number } & Record<string, unknown>; endCamera: ({ lensMm: number } & Record<string, unknown>) | null; guideCamera?: { lensMm: number } & Record<string, unknown>;
  blocked: boolean; fingerprint: string; guideImage?: { path: string; sha256: string }; start: { path: string; sha256: string }; end: { path: string; sha256: string }; prompt: string; endPrompt: string; warnings: string[];
  renderer: 'blender' | 'threejs'; masks: { start?: string; end?: string }; people: { id: string; color: string }[]; placement: string;
  screenLayout?: string; setLandmarks?: string; selected?: string[];
  /** Every stand-in of a staged opening frame as its camera sees it (location-assets.js screenPeople). */
  figures?: ({ id: string } & Record<string, unknown>)[];
  /** Registered height in metres of each default stand-in. */
  standIns?: { id: string; height: number }[];
  /** Stand-ins whose head stands inside the staged closing frame: with the opening's, the people the take shows. */
  entering?: string[] };
type PanelMatch = { views: Record<string, { status: 'aligned' | 'misaligned' | 'panel_missing' | 'survey'; score?: number; guide: string; overlay?: string }> };
const lightingContract = () => loadFromHere(join(REFERENCES_DIR, 'lighting-contract.js')) as {
  resolveSceneLighting(scene: unknown, cards: unknown[]): Array<{
    structured: boolean; source: string; spec?: unknown; sceneSpec?: unknown;
  }>;
  resolveShotLighting(scene: unknown, cards: unknown[], shotId?: string): {
    structured: boolean; source: string; spec?: unknown; sceneSpec?: unknown;
  };
  guideLightingPhase(card: unknown, guide: unknown): 'start' | 'before' | 'after';
  compileImageLighting(resolved: unknown, opts?: Record<string, unknown>): string;
  sheetDecouplingClause(resolved: unknown, panelKind?: 'face' | 'body'): string;
  placeExposureClause(resolved: unknown, placeLabel: string): string;
};
const locationContract = () => loadFromHere(join(REFERENCES_DIR, 'location-assets.js')) as {
  requireStoryboardPreviz(win: Board, dir: string, sceneNo?: number, shotId?: string): void;
  carryStaging(before: Board, next: Board, dir: string, pinned: (board: Board, card: Shot, key: string) => boolean): string[];
  shotFrame(win: Board, index: number, dir: string, o: { manifest: string; guideFrame?: number; cast: string[]; size: unknown; angle: unknown; width: number; height: number }): ShotFrame;
  panelMatch(win: Board, dir: string, locationId: string, views?: string[], zoneId?: string): PanelMatch;
  placePanel(win: Board, dir: string, set: ShotFrame, o: { file?: string; zone?: string; limit: number }): { status: 'missing' | 'survey' | 'look' | 'photo'; refuse: boolean };
};
type GuideCheck = { score: number | null; recall: number; chance: number; metric: string; warnBelow: number; overlay?: string;
  aspect: { mismatch: boolean } };
const locationGuide = () => loadFromHere(join(REFERENCES_DIR, 'location-guide.js')) as {
  compare(image: string, guide: string, o: { mask?: string; people?: { id: string; color: string }[]; overlay?: string }): GuideCheck;
};
const latin = (value: unknown) => typeof value === 'string' && value.trim() && !nonEnglishOutsideQuotes(value) ? value.trim() : '';
const identityCatalog = () => loadFromHere(join(PLUGIN_ROOT, 'skills', '_shared', 'character-identity.js')) as {
  panelPrompt(character: unknown, view: string, options?: { includeOutfit: boolean }): { text: string; skipped: string[] };
  headRatio(character: unknown, name: string): { headsTall: number | null; text: string };
  identityCharacter(source: string, options: { ready: boolean }): Record<string, unknown>;
};
// A crop that shows the head without the body below it: head-to-body size has nothing to hold on to there.
const HEAD_ONLY_SIZES = ['cu', 'choker', 'ecu', 'reaction', 'insert'];
/**
 * The face panel is an enlarged close-up and the body panels are headless, so no reference shows how large the head
 * is on the body. Each character's head count (the sheet's proportions) says it in words; a character without one is
 * returned in `missing`.
 */
function headRatioSentence(win: Board, ids: string[]): { text: string; missing: string[] } {
  const ratios = ids.map((id) => ({ id, ...identityCatalog().headRatio(castEntry(win, id)?.character, id) }));
  const said = ratios.filter((ratio) => ratio.text);
  return { missing: ratios.filter((ratio) => !ratio.text).map((ratio) => ratio.id),
    text: said.length ? `${said.map((ratio) => ratio.text).join(' ')} A face panel is an enlarged close-up and sets no head size: draw ${said.length > 1 ? 'each head' : 'the head'} at this size on its body; the crop still decides how much of the figure shows.` : '' };
}
// Two people in one frame: their sheet heights, so the picture keeps the difference the panels cannot show.
function sheetHeights(win: Board, ids: string[]): { id: string; cm: number }[] {
  return ids.map((id) => [id, ((castEntry(win, id)?.character as { physical?: { heightCm?: { status?: string; value?: unknown } } } | undefined)?.physical?.heightCm)] as const)
    .filter(([, field]) => field?.status === 'confirmed' && typeof field.value === 'number' && Number.isFinite(field.value) && field.value > 0)
    .map(([id, field]) => ({ id, cm: field!.value as number }));
}
function heightSentence(win: Board, ids: string[]): string {
  const heights = sheetHeights(win, ids);
  if (heights.length < 2) return '';
  const ordered = [...heights].sort((a, b) => b.cm - a.cm), tall = ordered[0], short = ordered.at(-1)!;
  return `Keep their real heights: ${heights.map(h => `${h.id} is ${h.cm} cm tall`).join(' and ')}. `
    + `${tall.id} is ${Number((tall.cm - short.cm).toFixed(2))} cm taller than ${short.id} (height ratio ${(tall.cm / short.cm).toFixed(3)}). `
    + 'For upright figures at equal camera distance on the same ground plane, preserve that relative scale. Follow the authored depth and pose; do not equalize head levels or compare seated and standing head heights. Independently framed sheet panels do not establish relative scale.';
}
function castEntry(win: Board, id: string): Record<string, unknown> | undefined {
  const list = (win.SB_DOC as { characters?: unknown } | undefined)?.characters;
  const entries = Array.isArray(list) ? list : Object.entries(list ?? {}).map(([key, value]) => ({ ...(value as object), id: key }));
  return entries.find((entry) => (entry as { id?: unknown })?.id === id) as Record<string, unknown> | undefined;
}
function characterFolderFromBoard(boardDir: string, id: string): string | null {
  try {
    const castFile = join(boardDir, 'cast.json');
    if (existsSync(castFile)) {
      const castDoc = JSON.parse(readFileSync(castFile, 'utf8')).characters;
      const list = Array.isArray(castDoc) ? castDoc : Object.entries(castDoc ?? {}).map(([k, v]) => ({ ...(v as object), id: k }));
      const entry = list.find((c: { id?: string; source?: string }) => c?.id === id);
      if (typeof entry?.source === 'string' && entry.source.endsWith('identity.md')) {
        const folder = dirname(resolve(boardDir, entry.source));
        if (existsSync(folder)) return folder;
      }
    }
  } catch { /* Fall back to panel registry lookup. */ }
  try {
    const face = characterPanels().sheetPanels(boardDir, [id], new Map([[id, ['face']]])).get(id)?.face;
    if (face) {
      const resolvedFace = resolve(boardDir, face);
      const reg = characterPanels().panelRegistration(resolvedFace);
      if (reg?.folder && existsSync(reg.folder)) return reg.folder;
      return dirname(resolvedFace);
    }
  } catch { /* Fall back to channel path lookup. */ }
  const episodeDir = dirname(boardDir);
  if (basename(dirname(episodeDir)) === 'episodes') {
    const candidate = join(dirname(dirname(episodeDir)), 'assets', 'characters', id);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function characterProportionAttachments(
  boardDir: string,
  shot: Shot,
  shotId: string,
  ids: string[],
  warnings: Finding[],
): {
  refs: ImageRef[];
  guidance: string[];
  baselines: Array<{ id: string; version: string; referenceSha256: string; file: string }>;
} {
  const { framing, viewpoint } = inferShotFramingAndViewpoint(shot);
  if (framing === 'close_up' || framing === 'detail') return { refs: [], guidance: [], baselines: [] };
  const refs: ImageRef[] = [];
  const guidance: string[] = [];
  const baselines: Array<{ id: string; version: string; referenceSha256: string; file: string }> = [];
  const missing: string[] = [];
  for (const id of ids) {
    const folder = characterFolderFromBoard(boardDir, id);
    if (!folder) continue;
    const selected = selectProportionReference(folder, { framing, viewpoint });
    if (selected.status === 'missing') { missing.push(id); continue; }
    for (const w of selected.warnings) warnings.push({ level: 'warn', code: 'proportion_reference_stale', where: shotId, what: w });
    if (selected.status !== 'ready' || !selected.reference || !selected.absolutePath || !selected.version) continue;
    const rel = relative(boardDir, selected.absolutePath).split('\\').join('/');
    refs.push({
      id: `${shotId}-${id}-proportion`,
      path: rel,
      role: 'character',
      use: 'image',
      purpose: selected.promptGuidance,
    });
    guidance.push(selected.promptGuidance);
    baselines.push({ id, version: selected.version, referenceSha256: selected.reference.sha256, file: selected.absolutePath });
  }
  if (missing.length) warnings.push({ level: 'warn', code: 'proportion_baseline_missing', where: shotId,
    what: `proportion_baseline_missing: ${missing.join(', ')} ${missing.length > 1 ? 'have' : 'has'} no approved picture of head and body together, so the request shows the head size in words at most — show the user a full-body picture of each and register the approved one with character_proportion action:"register_baseline"` });
  return { refs, guidance, baselines };
}

/** The sheet panels assets/characters/<id>/panels.json names — face, headless front and back — in MSR order. */
function characterRefs(boardDir: string, win: Board, shotId: string, ids: string[], use: string, warnings: Finding[], concise = false): ImageRef[] {
  return characterPanels().canonicalReferences(boardDir, shotId, ids, use, {groupBodies:true}).map(ref => {
    const view = ref.id.split('-').at(-1)!;
    const id = ids.find(id => ref.id === `${shotId}-${id}-${view}`)!;
    if (concise) return ref;
    const { text: detail, skipped } = identityCatalog().panelPrompt(castEntry(win, id)?.character, view, { includeOutfit: ref.wardrobe !== 'fitting' });
    for (const field of skipped) warnings.push({ level: 'warn', where: shotId, what: `${id}'s ${field} is not English and stays out of the image prompt — write it in English on the character sheet` });
    return { ...ref, purpose: ref.purpose + (detail ? `: ${detail}` : '') };
  });
}
type PropSnap = { propId: string; description: string; references: Array<{ path?: string }>; endReferences: Array<{ path?: string }>;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null; visible: boolean; position: string | null; errors: string[] };
const propContinuity = () => loadFromHere(join(REFERENCES_DIR, 'prop-continuity.js')) as {
  snapshot(win: Board, index: number, ids: string[], opts: { lenient: true }): PropSnap[];
  researchDigest(win: Board, saved?: (path: string) => boolean): string[];
};
/**
 * The props a frame shows, through the shared prop ledger: each visible prop's reference drawn in its condition at the
 * opening (start image) or closing (end image) story point, and its description and that state on its Image line.
 * Ledger errors are reported, never refused: a prop with errors in its own entry, history or usage here goes in without a state.
 */
function propRefs(win: Board, visible: PropSnap[], shotId: string, frame: 'start' | 'end' | 'guide', warnings: Finding[]): { refs: ImageRef[] } {
  const warn = (what: string) => warnings.push({ level: 'warn', where: shotId, what });
  const refs: ImageRef[] = [];
  for (const snap of visible) {
    const id = snap.propId, entry = docEntry(win, 'props', id);
    if (snap.errors.length)
      warn(`the prop ledger has errors for the ${id} prop (${snap.errors.join('; ')}), so it goes in without a story state — fix them with storyboard_apply propSheet`);
    const state = frame === 'guide' ? null : frame === 'end' ? snap.after : snap.before;
    const matched = frame === 'guide' ? [] : frame === 'end' ? snap.endReferences : snap.references;
    const all = (Array.isArray(entry.references) ? entry.references : []) as Array<{ path?: unknown; version?: unknown; condition?: unknown }>;
    const condition = typeof state?.condition === 'string' && state.condition !== 'unknown' ? state.condition : '';
    // No reference drawn in this condition: the plain imageUrl, else the current version's reference, stands in.
    const imageUrl = typeof entry.imageUrl === 'string' && entry.imageUrl ? entry.imageUrl : undefined;
    const spare = all.find((ref) => typeof ref?.path === 'string' && ref.version === entry.appearanceVersion) ?? all.find((ref) => typeof ref?.path === 'string');
    const file = typeof matched[0]?.path === 'string' ? matched[0].path : imageUrl ?? (spare?.path as string | undefined);
    if (file && !matched.length && condition && all.length)
      warn(`no ${id} reference is drawn as ${condition}, so ${file === imageUrl ? 'its imageUrl' : `its ${typeof spare?.condition === 'string' ? spare.condition + ' ' : ''}reference`} stands in — add one for that condition`);
    const skipped: string[] = [];
    const english = (field: string, value: unknown) => {
      if (typeof value !== 'string' || !value.trim() || value === 'unknown') return '';
      const kept = latin(value); if (!kept) skipped.push(field); return kept;
    };
    const holderId = english('holder', state?.holderId);
    const holder = holderId ? `held by ${holderId}` : state?.holderId === null ? 'not held' : '';
    const place = english('location', state?.location), cond = english('condition', state?.condition), pos = frame === 'guide' ? '' : english('position', snap.position);
    const detail = [english('description', snap.description), holder, place && `at ${place}`, cond && `condition ${cond}`, pos && `screen position ${pos}`].filter(Boolean).join('; ');
    if (skipped.length) warn(`the ${id} prop's ${skipped.join(', ')} is not English and stays out of the image prompt — write it in English on the prop sheet, with the words the prop displays inside quotation marks`);
    const purpose = `the ${id} prop` + (detail ? `: ${detail}` : '');
    if (!file) throw Error('asset_coverage_required: provide a sheet image for '+id);
    refs.push({ id: `${shotId}-prop-${id}`, path: file, role: 'prop', use: 'image', purpose });
  }
  return { refs };
}
function docEntry(win: Board, kind: 'locations' | 'props', id: string): Record<string, unknown> {
  const list = (win.SB_DOC as Record<string, unknown> | undefined)?.[kind];
  const entry = (Array.isArray(list) ? list : []).find((item) => (item as { id?: unknown })?.id === id);
  if (!entry) throw new Error(`${kind === 'locations' ? 'location' : 'prop'}_unknown: ${id} is not in SB_DOC.${kind}`);
  return entry as Record<string, unknown>;
}

/** Plan inputs for shot_image: the ordered pictures, the assembled prompt and the adapter arguments. */
function registeredFace(boardDir: string, character: string): string {
  return characterPanels().sheetPanels(boardDir, [character], new Map([[character, ['face']]])).get(character)!.face;
}

/** A prior picture supplies appearance. Only the target's staging determines who is in view. */
function continuityPictures(win: Board, shot: Shot, boardDir: string, guideFrame?: number, matchShot?: string) {
  const pictures: Array<{ shotId: string; index: number; ref: ImageRef }> = [];
  function add(card: Shot, index: number, label: string) {
    const row = card.visual?.guideFrames?.[index];
    if (!card.id || !row?.path || !row.sha256 || !row.basis || row.basis !== guideImageBasis(card,row,win)) return;
    if (index === 0 && (row.path !== card.referenceImage || openingImageStale(win,card,row.path))) return;
    const file = resolve(boardDir,row.path);
    if (!withinDirectory(canonicalPath(boardDir),canonicalPath(file)) || !statSync(file,{throwIfNoEntry:false})?.isFile()) return;
    try {
      if (readImageMetadata(file).sha256 !== row.sha256) return;
    } catch { return; }
    if (pictures.some(item => resolve(boardDir,item.ref.path) === file)) return;
    pictures.push({shotId:card.id,index,ref:{id:card.id+'-continuity-'+(index+1),role:'continuity',use:'image',path:row.path,
      purpose:label + '. Match the recurring faces, clothing and carried objects. Follow the current composition for the visible cast, crop, pose and action'}});
  }
  if (matchShot) {
    const earlier = win.SCENES?.slice(0,win.SCENES.indexOf(shot)).find(card => card.id === matchShot);
    if (earlier) add(earlier,(earlier.visual?.guideFrames?.length ?? 0)-1,'the last picture from the selected earlier shot');
    if (!pictures.length) throw new Error('shot_image_match_missing: choose an earlier shot with a current final guide in this storyboard');
  }
  if (guideFrame && guideFrame > 1) {
    add(shot,0,'the opening photograph of this shot');
    if (guideFrame > 2) add(shot,guideFrame-2,'the immediately preceding picture of this shot');
  }
  return pictures;
}

function shotImageSourceBasis(path: string, id: string, request: ShotImageRequest, win = readOutline(path).win): string {
  const shot = (win.SCENES ?? [])[shotIndex(win.SCENES ?? [], id, 'shot_image')];
  const doc = (win.SB_DOC ?? {}) as Record<string, unknown>;
  const rows = (value: unknown) => Array.isArray(value) ? value as Record<string, unknown>[] : [];
  const ledger = (doc.propContinuity ?? {}) as Record<string, unknown>;
  const cast = contract().castOf(shot) ?? [];
  const extras = request.sceneImageRole && request.sceneImageRole !== 'scene_start' && request.stagingVersion!==4 ? [] : request.bystanders ?? bystandersOf(shot);
  const assets = { spatial:spatialContinuity().sceneState(win).get(id), location: rows(doc.locations).find(entry => entry.id === request.location),
    props: rows(doc.props).filter(entry => request.props.includes(String(entry.id))),
    characters: [...cast,...extras].map(character => castEntry(win, character)),
    continuity: request.props.length ? { version: ledger.version, timelineId: ledger.timelineId,
      initial: rows(ledger.initial).filter(entry => request.props.includes(String(entry.propId))),
      events: rows(ledger.events).filter(entry => request.props.includes(String(entry.propId))) } : undefined };
  const style = (loadFromHere(join(REFERENCES_DIR, 'production-mode.js')) as { shotStyle(win: Board, index: number): unknown }).shotStyle(win, (win.SCENES ?? []).indexOf(shot));
  const boardDir = dirname(scenesPath(path));
  const refsFor = (cast: string[]) => characterPanels().canonicalReferences(boardDir, id, cast, 'image');
  const panels = request.canonicalPanels ? [...refsFor(cast),
    ...extras.flatMap(actor => refsFor([actor]).filter(ref => ref.wardrobe === 'fitting' && ref.id.endsWith('-front')))]
    .map(ref => ({ id: ref.id, path: resolve(boardDir, ref.path), wardrobe: ref.wardrobe, defaultOutfit: ref.defaultOutfit })) : undefined;
  const scene = win.STRUCTURE?.scenes.find(row => row.no === shot.scene);
  const resolvedLight = lightingContract().resolveShotLighting(scene, (win.SCENES ?? []).filter(c => c.scene === shot.scene), shot.id);
  const sceneBasis = request.sceneImageRole ? {
    scene: scene?.frames,
    members: (win.SCENES ?? []).filter(card=>card.scene===shot.scene).map(card=>card.id),
    ...(request.guideFrame ? {parts:scene?.parts?.map(part => [part.from,part.frames])} : {}),
    role:request.sceneImageRole, speakers:scene?.speakers,
  } : undefined;
  // Keep pending requests written by older builds valid under their original input contract.
  const opener = scene && request.sceneImageRole === 'shot_reference' ? sceneImageOpening(win, scene) : undefined;
  const staging = request.stagingVersion ? {
    ...(request.stagingVersion===4 ? {mark:imageMarkBasis(shot,request.guideFrame ? shot.visual?.guideFrames?.[request.guideFrame-1] : undefined)} : {}),
    direction: sceneImageDirection(win, shot),
    ...(resolvedLight.structured ? { structuredLighting: { source: resolvedLight.source, spec: resolvedLight.spec, sceneSpec: resolvedLight.sceneSpec } } : {}),
    continuity: request.continuity?.map(({shotId,index}) => {
      const card = win.SCENES?.find(c => c.id === shotId);
      const row = card?.visual?.guideFrames?.[index];
      return card && row && [shotId,index,row.path,row.sha256,row.basis,guideImageBasis(card,row,win),
        index === 0 && card.referenceImage, shotId !== id && card.visual?.guideFrames?.length];
    }),
    opening: opener && { id: opener.shot?.id, image: opener.image, location: opener.shot?.visual?.locationId,
      camera: opener.shot?.visual?.camera?.backgroundView,
      ...(request.stagingVersion >= 2 ? {plate: opener.shot?.visual?.camera?.backgroundPlate, view: opener.shot?.visual?.camera?.view} : {}),
      axis: opener.shot && imageDirections(win, opener.shot)?.axis?.value },
  } : undefined;
  let source = shot;
  let priorGuideImage: string | undefined;
  if ((request.stagingVersion === 3 || request.stagingVersion === 4) && shot.visual?.guideFrames) {
    const {guideFrames, ...visual} = shot.visual;
    const start = request.stagingVersion === 4 && openingMark(shot);
    source = {...shot, visual:start ? {...visual,guideFrames:[start]} : visual};
    if (request.guideFrame) {
      const target = guideFrames[request.guideFrame - 1];
      source = {...shot, visual:{...visual,guideFrames:target ? [target] : []}};
      const file = target?.path && resolve(boardDir,target.path);
      if (file && statSync(file,{throwIfNoEntry:false})?.isFile()) priorGuideImage = createHash('sha256').update(readFileSync(file)).digest('hex');
    }
  }
  if (source.moments) source = {...source,moments:shotComposition().performanceMoments(source)};
  return createHash('sha256').update(JSON.stringify({ shot:source, priorGuideImage, format: win.FORMAT, assets, style, panels, sceneBasis, staging, facePanel: request.faceCharacter ? registeredFace(boardDir, request.faceCharacter) : undefined, ...(request.proportionBaselines?.length ? { proportionBaselines: request.proportionBaselines.map(b => {
    const folder = characterFolderFromBoard(boardDir, b.id);
    const live = folder ? inspectCharacterProportionBaseline(folder) : null;
    return [b.id, b.version, b.referenceSha256, live?.activeVersion, live?.status];
  }) } : {}), ...(request.outfitFrames?.length ? { outfitFrames: outfitsForShot(request.episode, win as OutfitBoard, id, request.outfitFrames.map(row => row.characterId))
    .map(row => [row.characterId, request.outfitFrames!.filter(sent => sent.characterId === row.characterId).map(sent => [sent.id, row.frames.some(frame => frame.sha256 === sent.sha256)])]) } : {}) })).digest('hex');
}

/**
 * What a shot-video board asks before any picture is planned. A picture is composed against its scene's
 * camera work, so a scene with a shot that states none gets no picture. The scene has no opening or ending
 * picture, and a generated shot has a start image and guide frames and no end image.
 */
function requireShotPicture(win: Board, args: {id: string; frame?: string; role?: string; guideFrame?: number}) {
  if (!shotVideo().isShotVideo(win)) return;
  const card = (win.SCENES ?? []).find(row => row?.id === args.id);
  if (card?.scene === undefined) return;
  const undirected = shotVideo().missingCameraWork(win, card.scene);
  if (undirected.length) throw new Error('shot_camera_required: state the camera work of ' + undirected.join(', ') +
    ' with shot_icons move before drawing a picture of scene ' + card.scene + '. A held frame is camera.static with its reason.');
  const owner = win.STRUCTURE?.scenes.find(scene => scene.no === card.scene);
  const names = [args.role, ...(args.guideFrame ? [] : [args.frame])];
  if (names.some(name => shotVideo().isUnownedPicture(owner, card, name))) throw new Error(sceneFrameRefusal(args.id));
}

function resolveMomentImage(args:z.infer<typeof shotImageSchema>) {
  if (!args.momentId) return args;
  const {win} = readOutline(args.path);
  const card = win.SCENES?.find(s => s.id === args.id);
  const moment = card?.moments?.find(m => m.id === args.momentId);
  if (!shotComposition().composed(win) || !moment || !card || args.frame === 'end' || args.role)
    throw new Error('shot_image_guide_scope: choose a moment on a v2 shot without an endpoint or role');
  const guide = card.visual?.guideFrames?.findIndex(g => g.momentIds?.includes(moment.id)) ?? -1;
  if (guide < 0 || args.guideFrame && args.guideFrame !== guide + 1)
    throw new Error('shot_image_guide_missing: select the planned guide for ' + moment.id);
  return {...args,guideFrame:guide === 0 ? undefined : guide+1};
}

/** Ask the user before drawing from a sheet that lacks a view. An answer to continue holds for the episode. */
export function requireSheetDecision(args: z.infer<typeof shotImageSchema>) {
  if (args.editExisting) return;
  const {win} = readOutline(args.path);
  const card = win.SCENES?.find(shot => shot.id === args.id);
  if (!card) return;
  const boardDir = dirname(scenesPath(args.path)), panels = characterPanels();
  const drawn = new Set([...contract().castOf(card) ?? [], ...args.bystanders ?? bystandersOf(card)]);
  const wanted = args.acceptIncompleteSheets ?? [];
  const accepted = panels.incompleteSheets(boardDir, wanted).filter(row => !row.required.length);
  if (accepted.length) panels.acceptIncompleteSheets(boardDir, accepted);
  const open = (ids?: string[]) => panels.incompleteSheets(boardDir, ids).filter(row => !row.accepted);
  const blocking = open([...drawn]);
  if (!blocking.length) return;
  // One question covers the episode, so the next shot does not ask about the next person.
  const ask = [...blocking, ...open().filter(row => !drawn.has(row.character))];
  const optional = ask.filter(row => !row.required.length).map(row => row.character);
  const stuck = blocking.filter(row => row.required.length).map(row => row.character);
  throw new Error('character_sheet_incomplete: ' + ask.map(row => row.character + ' has no ' + row.missing.join(', ') + ' panel').join('; ') +
    '. Ask the user once whether to complete these sheets first with character_panel.' +
    (optional.length ? ' If the user chooses to continue without the side view, repeat this call with acceptIncompleteSheets: ' + JSON.stringify(optional) + '.' : '') +
    (stuck.length ? ' A picture of ' + stuck.join(', ') + ' cannot be drawn without the face, front and back.' : ''));
}

export function shotImageRequest(args: z.infer<typeof shotImageSchema>): ShotImageRequest {
  const file = scenesPath(args.path);
  return explained(dirname(file),()=>readOutline(args.path).win,args.id,()=>planShotImage(args),ids=>requirePromptHandoff(timingEpisode(file),undefined,ids));
}

function planShotImage(args: z.infer<typeof shotImageSchema>): ShotImageRequest {
  args = resolveMomentImage(args);
  if (args.action === 'complete') throw new Error('shot_image_action: use completeShotImage for a host completion');
  if (args.usedReferenceImages !== undefined) throw new Error('shot_image_completion_scope: usedReferenceImages belongs to host completion');
  const {win} = readOutline(args.path);
  requireShotPicture(win, args);
  const handoff = requirePromptHandoff(timingEpisode(scenesPath(args.path)), win, [args.id]);
  const cards = win.SCENES ?? [];
  const card = cards[shotIndex(cards,args.id,'shot_image')];
  const owner = win.STRUCTURE?.scenes.find(scene=>scene.no === card.scene);
  if (owner) {
    const context=sceneTimingContext(win,timingEpisode(scenesPath(args.path)));
    checkShotRun(win,owner.no,card.id,context.rows,false,context);
  }
  // Every phase needs an owner before drawing an exchange.
  const unshot = owner ? actionExchanges().missingShots(owner, cards.filter(member => member.scene === owner.no)) : [];
  if (unshot.length) throw new Error(`action_shot_missing: scene ${owner!.no} has no shot for ${unshot.join(', ')}. Add them with story_shot completeScene before drawing its pictures.`);
  locationContract().requireStoryboardPreviz(win,dirname(scenesPath(args.path)),card.scene,card.id);
  if (args.guideFrame && (args.role || args.frame === 'end' || args.reframe || args.sourceCrop || args.faceCharacter || args.fixProportion || args.proportionCharacters || args.fixOutfit || args.outfitCharacters || args.preserve && !args.editExisting))
    throw new Error('shot_image_guide_scope: select the guide by number. Use editExisting and a prompt for a local correction.');
  requireDirection(win,[card]);
  const guide = args.guideFrame ? card.visual?.guideFrames?.[args.guideFrame - 1] : undefined;
  if (args.guideFrame && !guide) throw new Error('shot_image_guide_missing: select a planned guideFrame on this shot');
  // A scene that plans one call names its own opening and ending. On a shot-video board the picture of a generated shot is its own start image.
  const sceneRole = owner?.frames !== undefined && card.shot?.render?.mode === 'generated_video' ? (args.frame === 'end' ? 'scene_end' : 'shot_reference') : undefined;
  const role = args.guideFrame ? undefined : args.role ?? (shotVideo().isShotVideo(win) && shotVideo().isGeneratedShot(owner, card) ? 'shot_reference' : sceneRole);
  if (role && !owner) throw new Error('scene_image_scope: select a shot in a storyboard scene');
  const members = cards.filter(member=>member.scene === card.scene);
  if (role === 'scene_start' && members[0] !== card || role === 'scene_end' && members.at(-1) !== card)
    throw new Error('scene_image_scope: use the first card for the opening or the last card for the ending');
  const frame = role ? (role === 'scene_end' ? 'end' : 'start') : args.frame;
  const drafts = card.visual?.imagePromptDrafts;
  // A generated shot of a shot-video board has one start image, so a draft saved as its `start` is that picture's.
  const sharedStart = frame==='start' && !args.editExisting && shotVideo().isShotVideo(win) &&
    (guide ? isOpening(guide) : role==='shot_reference');
  const draft = sharedStart ? drafts?.shot_reference ?? drafts?.start : drafts?.[role ?? frame];
  // A shot that is its own call states its opening state, which the request already carries, so its start image needs no words of the caller's.
  const fromCard = !args.editExisting && role === 'shot_reference' && shotVideo().isShotVideo(win) && latin(shotVideo().statedStates(card).before) ? '' : undefined;
  const state = guide && card.moments?.find(m => guide.momentIds?.includes(m.id))?.visible;
  const saved = sharedStart ? openingMark(card)?.prompt ?? draft ?? state ?? latin(shotVideo().statedStates(card).before)
    : guide && (guide.prompt ?? state ?? guide.picture);
  const defaultFixPrompt = args.fixProportion ? 'Adjust only the flagged character head-to-body proportion to match the approved baseline while preserving facial identity, outfit and shot composition.'
    : args.fixOutfit ? 'Correct only the clothing and visible build listed below.'
    : args.relight ? 'Relight this frame strictly to match the current shot and scene lighting direction while preserving exact pose, camera framing, identities, wardrobe and environment.' : undefined;
  const words = args.prompt ?? ((guide || sharedStart ? saved : !args.editExisting && draft) || fromCard || defaultFixPrompt);
  if (guide && (!words || !latin(words))) throw new Error('image_prompt_language: supply the selected guide composition in English');
  const prompt = state && latin(state) && words && !words.includes(state) ? state + ' ' + words : words;
  if (prompt && shotVideo().isShotVideo(win) && !latin(prompt))
    throw new Error('image_prompt_language: describe this instant in English');
  if (prompt === undefined || !prompt && fromCard === undefined)
    throw new Error('shot_image_prompt_required: supply a prompt or save an image prompt draft for this frame');
  const episode = workflowEpisode(dirname(scenesPath(args.path)));
  if (episode) {
    if (card.scene === undefined) throw new Error('camera_review_scene_missing: place shot ' + args.id + ' in a scene');
    requireSceneCameraReviews(episode,win,[card.scene],undefined,false,card.id);
  }
  const renderMode = owner?.render?.mode ?? card.shot?.render?.mode;
  const openingGuide = owner && (!renderMode || renderMode === 'generated_video') &&
    (guide?.cameraAnchor === 'start' || guide?.triggers.includes('opening'));
  const adoptRole = role ?? (openingGuide ? 'shot_reference' : undefined);
  const request: ShotImageRequest = {...buildShotImageRequest({...args, frame, role, prompt},win), stagingVersion: 4,
    ...(args.guideFrame ? {guideFrame:args.guideFrame} : {}),
    ...(adoptRole ? {sceneImageRole:adoptRole,sceneNo:card.scene} : {})};
  if (stagedPreview(card)) request.stagedFrame=frame;
  if (owner) for (const what of picturePlanAdvice(owner, win))
    request.warnings.push({level:'warn', code:'picture_coverage', where:`scene ${owner.no}`, what});
  const continuity = scenarioContinuity(scenesPath(args.path), win);
  request.warnings.push(...continuity.findings.filter(f => !f.scenes.length || owner && f.scenes.includes(owner.no)));
  const phase = actionExchanges().phaseOf(owner, card);
  if ((card.shot?.light || (card.shot?.lighting && card.shot.lighting.mode !== 'inherit_scene')) && args.prompt === undefined && (guide?.prompt || draft)) request.warnings.push({level:'warn', code:'draft_light_check', where:args.id,
    what:'draft_light_check: the saved picture words go out beside the shot light; check that they name no other light'});
  if (phase && frame === 'start') request.warnings.push({level:'warn', code:'action_phase_check', where:args.id,
    what:`action_phase_check: ${args.id} is the ${phase.phase} of the exchange "${phase.exchange}". Before completing, compare the picture with: ${actionExchanges().phaseWords(owner,phase.phase,'image')}`});
  if (adoptRole === 'scene_start' || adoptRole === 'shot_reference') {
    const opening = pictureOpening(card,owner);
    const source = card.pictureSources?.[adoptRole];
    const image = adoptRole === 'scene_start' ? owner?.frames?.start : card.referenceImage;
    if (args.editExisting && !args.reframe) {
      if (source && source.image === image) request.pictureOpening = source.opening;
      // An attached action picture has no record of its phase. This edit carries the phase words, so it starts one.
      else if (phase) request.pictureOpening = opening;
    } else if (openingGuide || card.pictureBeat || card.moments || source) request.pictureOpening = opening;
  }
  const evidence=requireAssets(win,dirname(scenesPath(args.path)),[args.id]);
  const sourceBasis = shotImageSourceBasis(args.path, args.id, request, win);
  const current = guide ? guide.path ?? (isOpening(guide) ? (card.visual?.frames as {start?:string} | undefined)?.start : undefined) : adoptRole === 'scene_start' ? owner?.frames?.start :
    adoptRole === 'scene_end' ? owner?.frames?.end : adoptRole ? card.referenceImage : (card.visual?.frames as {start?:string;end?:string} | undefined)?.[args.frame];
  const history = ((win.SB_DOC as { imageEdits?: ImageEdit[] } | undefined)?.imageEdits ?? []).filter(e => e.shotId === args.id);
  const chain: ImageEdit[] = [];
  // Follow file and bytes together: a file replaced under the same name did not go through the earlier edits,
  // and two frames can hold the same picture.
  const located = (file: string) => resolve(dirname(scenesPath(args.path)), file);
  const picture = current && located(current);
  for (let at = history.length && picture && existsSync(picture) ? { path: picture, sha256: createHash('sha256').update(readFileSync(picture)).digest('hex') } : undefined; at;) {
    const { path, sha256 } = at;
    const last = history.filter(e => e.to.sha256 === sha256 && located(e.to.path) === path && !chain.includes(e)).at(-1);
    if (!last) break;
    chain.unshift(last); at = { path: located(last.from.path), sha256: last.from.sha256 };
  }
  if (args.editExisting && words && request.originalInputs?.[0]) request.edit = { prompt: [words, ...request.corrections ?? []].join(' '), ...(args.preserve ? {preserve:args.preserve} : {}), from: request.originalInputs[0] };
  else if (!args.editExisting && chain.length) request.warnings.push({ level:'warn', code:'prior_image_edits', where:args.id,
    what:'prior_image_edits: the current picture was edited with: ' + chain.map(e => '"' + e.prompt + '"' + (e.preserve ? ' (preserve: "' + e.preserve + '")' : '')).join('; ') + '. A new picture does not carry these; add the ones that still apply to the prompt.' });
  const planned={ ...request, sourceBasis, ...(handoff.tracked ? {boardRevision:handoff.boardRevision} : {}), inputHashes: Object.fromEntries([...new Set([...Object.keys(evidence),...request.inputs, ...(request.originalInputs ?? [])])].map(file =>
    [file, createHash('sha256').update(readFileSync(file)).digest('hex')])) };
  verifyStagedInputs(win,card,dirname(scenesPath(args.path)),planned);
  return planned;
}

function buildShotImageRequest(args: z.infer<typeof shotImageSchema> & { prompt: string }, win: Board): ShotImageRequest {
  const shots = win.SCENES ?? [];
  const shot = shots[shotIndex(shots, args.id, 'shot_image')];
  const plan = (shot.shot ?? {}) as Record<string, unknown>, visual = (shot.visual ?? {}) as Record<string, unknown>;
  const owner = win.STRUCTURE?.scenes.find(scene => scene.no === shot.scene);
  const boardDir = dirname(scenesPath(args.path)), episode = dirname(boardDir);
  const opener = owner && args.role === 'shot_reference' ? sceneImageOpening(win, owner) : undefined;
  const otherShot = opener?.shot && opener.shot !== shot ? opener.shot : undefined;
  const durationConflict = sceneDurationFindings(win, timingEpisode(scenesPath(args.path)), shot.scene)[0];
  if (durationConflict) throw new Error(durationConflict.what);
  const priorLocation = otherShot?.visual?.locationId ?? otherShot?.locationId ?? owner?.locationId;
  const continuous = !(shot.shot?.location as { continuityBreak?: string } | undefined)?.continuityBreak;
  const closingSource = args.role === 'scene_end' && shot.referenceImage && existsSync(resolve(boardDir, shot.referenceImage)) ?
    shot.referenceImage : undefined;
  const frames = (args.role === 'shot_reference' ? {start:shot.referenceImage} : args.role ?
    {mode:'first_last', ...owner?.frames, ...(closingSource ? {start:closingSource} : {})} :
    visual.frames ?? {}) as { mode?: string; start?: string; end?: string; endProps?: unknown; startBasis?: string };
  const independentEnd = args.role === 'scene_end' && !frames.start;
  if (args.frame === 'start' || independentEnd) {
    const gaps = contract().iconGaps(win);
    if (gaps.length) throw new Error('story_order: set every shot\'s icon attributes with shot_icons first — ' + gaps.join('; '));
  } else if (frames.mode !== 'first_last') throw new Error(`story_order: ${args.id} plans ${frames.mode ?? 'no'} frames; an end image belongs to a first_last shot (shot_icons frames)`);
  else if (!frames.start) throw new Error(`story_order: make ${args.id}'s start image before its end image`);
  else if (args.location) throw new Error(`shot_image: ${args.id}'s end image is edited from its start image and keeps its place — remake the start image to change the location`);
  const route = (plan.render as { mode?: string } | undefined)?.mode;
  if (route !== 'still_camera' && route !== 'generated_video')
    throw new Error(`shot_image: ${args.id} is a ${route ?? 'unrouted'} cut; only still_camera and generated_video cuts take a start image`);
  const geography = contract().sceneGeography(win, shot.scene, {id: args.id, location: args.location});
  if (geography.findings.length) throw new Error(geography.findings[0].what);
  const binding = shot.shot?.location as { id?: string; manifest?: string; zoneId?:string; route?:string[]; staging?: unknown } | undefined;
  const staged = binding?.staging ? binding : undefined;
  const location = args.location ?? shot.locationId ?? owner?.locationId ?? (typeof visual.locationId === 'string' ? visual.locationId :
    staged?.id ?? (continuous && typeof priorLocation === 'string' ? priorLocation : undefined));
  // An end image keeps its own props (frames.endProps) — a prop handed over can appear only at the end.
  const recorded = args.frame === 'end' && Array.isArray(frames.endProps) ? frames.endProps : visual.props;
  const props = args.props ?? (Array.isArray(recorded) ? recorded.filter((id): id is string => typeof id === 'string') : []);
  if (args.props && args.frame==='start' && Array.isArray(recorded) && recorded.some(id=>!props.includes(id)))
    throw Error('asset_coverage_required: update visible props on the board before changing the request');
  const entry = location ? docEntry(win, 'locations', location) : undefined;
  const mark = args.guideFrame ? shot.visual?.guideFrames?.[args.guideFrame-1] : undefined;
  const first = args.frame==='start' && isOpening(mark);
  const shotOwned = shotVideo().isShotVideo(win);
  const visibleAtMark = shotOwned && args.frame==='start' ? (mark ?? openingMark(shot))?.visibleSubjects : undefined;
  const visibleProps = props.length ? propContinuity().snapshot(win, shots.indexOf(shot), props, {lenient: true})
    .filter(snap => snap.visible && (!visibleAtMark || visibleAtMark.includes(snap.propId))) : [];
  const subjects = visibleProps.map(snap => docEntry(win, 'props', snap.propId));
  if (entry) subjects.push(entry);
  const research = researchDirection(subjects.map(subject => checkedAssetResearch(subject, boardDir)).filter(item => item !== undefined));
  const cast = contract().castOf(shot) ?? [];
  // Cast members seen without a line (shot_characters bystanders) and unnamed extras: in the picture, not in the video references.
  // A later card of a scene call leaves them to the scene opening; a shot that is its own call draws its own.
  const opensItsCall = !args.role || args.role === 'scene_start' ||
    args.role === 'shot_reference' && shotVideo().isShotVideo(win) && shotVideo().isGeneratedShot(owner, shot);
  if (args.bystanders && (args.frame !== 'start' || args.editExisting || !opensItsCall))
    throw new Error('shot_image_scope: specify bystanders when composing a new opening image');
  if (args.bystanders?.length) {
    const known = castRegistry(args.path, win);
    for (const id of args.bystanders) {
      if (!known.ids.has(id) || known.voiceOnly.has(id)) throw new Error('shot_image_bystander: unknown or voice-only cast member ' + id);
      if (cast.includes(id)) throw new Error('shot_image_bystander: already listed in the visible cast: ' + id);
    }
  }
  const seen = (opensItsCall ? args.bystanders ?? bystandersOf(shot) : []).filter((id) => !cast.includes(id)), extras = String(visual.extras ?? '').trim();
  const selectedImage = imageContext(episode, args.id).selection;
  const codexShot = selectedImage.engine === 'host' && selectedImage.host?.toLowerCase() === 'codex' &&
    shotComposition().composed(win) && args.frame === 'start' && !args.editExisting;
  if (args.matchShot && !codexShot) throw new Error('shot_image_match_scope: matchShot needs a new Codex shot picture on a version 2 board');
  const wide = /16x9/.test(String(win.FORMAT ?? ''));
  const {fixedSize, conciseIdentity, max:limit} = imageComposition(selectedImage);
  const [width, height] = (args.size ?? (fixedSize ? (wide ? '1536x1024' : '1024x1536') : (wide ? '1536x864' : '864x1536'))).split('x').map(Number);
  if (args.faceCharacter && (!args.editExisting || args.reframe || ![...cast, ...bystandersOf(shot)].includes(args.faceCharacter)))
    throw new Error('image_face_scope: faceCharacter requires an existing-frame edit of a visible cast member without reframing');
  if (args.proportionCharacters && !args.fixProportion)
    throw new Error('image_proportion_scope: proportionCharacters requires fixProportion');
  if (args.fixProportion && (!args.editExisting || args.reframe))
    throw new Error('image_proportion_scope: fixProportion requires editExisting without reframing');
  if (args.outfitCharacters && !args.fixOutfit || args.fixOutfit && (!args.editExisting || args.reframe))
    throw new Error('image_outfit_scope: fixOutfit requires editExisting without reframing, and outfitCharacters requires fixOutfit');
  if (args.preserve && !args.editExisting) throw new Error('image_edit_required: preserve requires editExisting');
  if (args.relight && (!args.editExisting || args.reframe || args.sourceCrop || args.faceCharacter || args.fixProportion || args.fixOutfit))
    throw new Error('image_relight_scope: relight requires editExisting and cannot be combined with reframe, sourceCrop, faceCharacter, fixProportion or fixOutfit');
  if (args.reframe && (!args.editExisting || args.frame !== 'start')) throw new Error('image_edit_scope: reframe requires editExisting and frame:start');
  if (args.sourceCrop && !args.reframe) throw new Error('image_edit_scope: sourceCrop requires reframe');
  const sceneCardsForLight = owner ? shots.filter(member => member.scene === owner.no) : [shot];
  const resolvedLight = lightingContract().resolveShotLighting(owner, sceneCardsForLight, shot.id);
  const guideLightPhase = lightingContract().guideLightingPhase(shot, mark);
  const imageContextWords = sceneImageDirection(win, shot, args.frame);
  const continuityPlan = spatialContinuity().sceneState(win).get(args.id);
  const guideAnchor = args.guideFrame ? shot.visual?.guideFrames?.[args.guideFrame-1] : undefined;
  const finalMoment = shot.moments?.at(-1)?.id;
  const result = guideAnchor?.triggers?.includes('result') && finalMoment && guideAnchor.momentIds?.includes(finalMoment);
  const phase = guideAnchor && !isOpening(guideAnchor) ? guideAnchor.cameraAnchor==='end' || result ? 'end' : 'middle' : args.frame;
  const optics = loadFromHere(join(REFERENCES_DIR,'scene-direction.js')).opticsWords(visual.camera);
  const pose = guideAnchor ?? (phase==='start' ? openingMark(shot) : shot.visual?.guideFrames?.find(g=>g.cameraAnchor==='end') ??
    shot.visual?.guideFrames?.find(g=>!isOpening(g) && g.triggers.includes('result') && finalMoment && g.momentIds?.includes(finalMoment)));
  const wrists = (pose?.visibleHands ?? []).filter(h=>h.forearmFrom || h.thumb || h.face || h.height).map(h=>{
    const owner = h.actor + (h.side==='either' ? ' hand' : ' '+h.side+' hand');
    const direction = h.forearmFrom && 'forearm approaches the grip from '+h.forearmFrom.replace('_',' ')+' in this view';
    const thumb = h.thumb && 'thumb on the '+(h.thumb==='edge' ? 'edge' : h.thumb+' face')+' of the prop';
    const surface = h.face && 'camera sees the '+h.face+' of '+(h.holding || 'the prop');
    const level = h.height && 'hold at '+h.height.replace('_',' ')+' level';
    return owner+': '+[direction,thumb,surface,level].filter(Boolean).join(', ')+'.';
  });
  const spatialWords = (actors:string[]) => [spatialContinuity().promptFor(continuityPlan,phase,actors,args.prompt,args.guideFrame),
    ...wrists,optics && 'Photograph with '+optics+'.'].filter(Boolean).join(' ');
  if (args.editExisting) {
    if (args.location || args.props) throw new Error('image_edit_scope: update location and prop metadata before editing; omit location and props here');
    const source = mark ? mark.path ?? (isOpening(mark) ? frames.start : undefined) : frames[args.frame];
    if (!source) throw new Error(`image_edit_source_missing: ${args.id} has no saved ${args.frame} image`);
    let input = resolve(boardDir, source);
    if (!existsSync(input)) throw new Error(`image_input_missing: ${input}`);
    const metadata = readImageMetadata(input);
    const [editWidth, editHeight] = args.size || args.reframe ? [width, height] : [metadata.width, metadata.height];
    if (args.sourceCrop) {
      const crop = shotImageSchema.shape.sourceCrop.parse(args.sourceCrop)!;
      if (crop.x + crop.width > metadata.width || crop.y + crop.height > metadata.height)
        throw new Error('image_crop_bounds: sourceCrop must fit inside the saved image');
      if (crop.width * editHeight !== crop.height * editWidth)
        throw new Error('image_crop_aspect: sourceCrop must match the output aspect exactly; do not stretch anatomy');
      const stamp = createHash('sha256').update(JSON.stringify({ source: metadata.sha256, crop, width: editWidth, height: editHeight })).digest('hex');
      const prepared = join(boardDir, 'images', 'inputs', `crop-${stamp}.png`);
      mkdirSync(dirname(prepared), { recursive: true });
      const temporary = prepared + '.' + randomUUID() + '.png';
      try {
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-vf', `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}:exact=1,scale=${editWidth}:${editHeight}:flags=lanczos`, '-frames:v', '1', temporary], { timeout: 30_000, stdio: 'pipe' });
        renameSync(temporary, prepared);
      } finally { if (existsSync(temporary)) unlinkSync(temporary); }
      writeFileSync(prepared + '.source.json', JSON.stringify({ source: input, sourceSha256: metadata.sha256, crop, prepared: readImageMetadata(prepared) }, null, 2));
      input = prepared;
    }
    const framing = args.reframe ? (loadFromHere(join(REFERENCES_DIR, 'assemble-bg-prompt.js')) as {
      frameOptions(scene: Shot, frame: string): Record<string, unknown>; assemble(opts: Record<string, unknown>): { prompt: string };
    }) : undefined;
    const staleBeat = args.role && beatImageStatus(shot,owner,args.role,source) === 'stale';
    const opening = pictureOpening(shot,owner);
    const face = args.faceCharacter ? registeredFace(boardDir, args.faceCharacter) : undefined;
    const preview = stagedPreview(shot);
    const guide = preview && stagedGuide(preview,stagedPictureKey(shot,args.frame,args.guideFrame));
    const warnings: Finding[] = [];
    const assets=propRefs(win,visibleProps,args.id,args.frame,warnings).refs;
    const targetFirst=selectedImage.engine==='gpt-image';
    const sourceLabel = guide&&!targetFirst ? 'Image 2' : 'Image 1';
    const proportionEditInputs: string[] = [];
    const proportionEditLines: string[] = [], corrections: string[] = [];
    const proportionBaselines: Array<{ id: string; version: string; referenceSha256: string; file: string }> = [];
    if (args.fixProportion) {
      const visible = [...cast, ...bystandersOf(shot)];
      const channelRoot = basename(dirname(episode)) === 'episodes' ? dirname(dirname(episode)) : undefined;
      const priorReview = readProportionReview(episode, metadata.sha256)
        ?? (channelRoot ? readProportionReview(channelRoot, metadata.sha256) : null);
      const targets = args.proportionCharacters
        ?? (priorReview?.characters.filter(c => c.status === 'fail' || (c.status === 'manual_review' && priorReview.manualResolution?.decision === 'reject')).map(c => c.characterId).filter(id => visible.includes(id)))
        ?? [];
      const chosen = targets.length ? targets : visible;
      if (!chosen.length || chosen.some(id => !visible.includes(id))) {
        throw new Error('image_proportion_scope: fixProportion targets must be visible characters on this shot');
      }
      const { framing: shotFraming, viewpoint: shotViewpoint } = inferShotFramingAndViewpoint(shot);
      const baseIndex = 2 + Number(!!guide) + Number(!!face);
      for (const id of chosen) {
        const folder = characterFolderFromBoard(boardDir, id);
        const evalRow = priorReview?.characters.find(c => c.characterId === id);
        const selectedRef = folder ? selectProportionReference(folder, {
          framing: evalRow?.framing ?? shotFraming,
          viewpoint: evalRow?.viewpoint ?? shotViewpoint,
          outfit: evalRow?.outfit,
        }) : null;
        if (!selectedRef || selectedRef.status !== 'ready' || !selectedRef.absolutePath || !selectedRef.reference || !selectedRef.version) {
          throw new Error(`proportion_baseline_required: ${id} needs a current approved proportion baseline before running fixProportion`);
        }
        if (
          evalRow &&
          (evalRow.baselineVersion !== selectedRef.version ||
            (evalRow.baselineFingerprint && selectedRef.baselineFingerprint && evalRow.baselineFingerprint !== selectedRef.baselineFingerprint))
        ) {
          throw new Error(`proportion_review_stale: ${id} baseline changed since the saved review (${evalRow.baselineVersion}->${selectedRef.version}); re-run character_proportion action:"review" before running fixProportion`);
        }
        const propImgNum = baseIndex + proportionEditInputs.length;
        proportionEditInputs.push(selectedRef.absolutePath);
        corrections.push(`${id}: head-to-body proportion of baseline ${selectedRef.version}.`);
        proportionBaselines.push({ id, version: selectedRef.version, referenceSha256: selectedRef.reference.sha256, file: selectedRef.absolutePath });
        let faceImgNum: number | undefined;
        if (id !== args.faceCharacter) {
          try {
            const faceFile = resolve(boardDir, registeredFace(boardDir, id));
            faceImgNum = baseIndex + proportionEditInputs.length;
            proportionEditInputs.push(faceFile);
          } catch { /* Face panel optional if absent on legacy character. */ }
        }
        const directive = evalRow?.recommendedCorrection?.instruction
          ?? `For ${id}: rescale only the head-to-body and head-to-shoulder proportion to match Image ${propImgNum} (${selectedRef.promptGuidance}).`;
        proportionEditLines.push(
          `Image ${propImgNum} is ${id}'s approved proportion baseline (${selectedRef.version}). ${directive}` +
          (faceImgNum ? ` Image ${faceImgNum} is ${id}'s registered face panel: preserve exact facial likeness and hair.` : ''),
        );
      }
    }
    const outfitFrames: NonNullable<ShotImageRequest['outfitFrames']> = [];
    const visible = [...new Set([...cast, ...bystandersOf(shot)])];
    let corrected: string[] = [];
    if (args.fixOutfit) {
      const review = readProportionReview(episode, metadata.sha256);
      corrected = args.outfitCharacters ?? review?.characters.filter(c => c.outfitComparison?.mismatches.length).map(c => c.characterId) ?? [];
      if (!review || !corrected.length || corrected.some(id => !visible.includes(id)))
        throw new Error('image_outfit_scope: review this picture with outfitObservations first, then correct visible characters it found different');
      for (const id of corrected) {
        const { frame, comparison } = comparedOutfit(episode, review, id);
        const next = () => 'Image ' + (2 + Number(!!guide) + Number(!!face) + proportionEditInputs.length);
        const image = next();
        proportionEditInputs.push(frame.path);
        outfitFrames.push({ characterId: id, id: frame.id, sha256: frame.sha256 });
        const known = id === args.faceCharacter || proportionBaselines.some(row => row.id === id);
        const faceImage = known ? undefined : next();
        if (faceImage) proportionEditInputs.push(resolve(boardDir, registeredFace(boardDir, id)));
        proportionEditLines.push(outfitCorrection(frame, comparison, image, faceImage));
        corrections.push(`${id}: ${outfitDifferences(frame, comparison).join('; ') || 'the clothing in outfit frame ' + frame.id}.`);
      }
      proportionEditLines.push(keepOthers(visible.filter(id => !corrected.includes(id))));
    }
    const editStyle = args.relight
      ? (loadFromHere(join(REFERENCES_DIR, 'production-mode.js')) as { shotStyle(win: Board, index: number): { preset?: string } }).shotStyle(win, shots.indexOf(shot))
      : undefined;
    const editView = (visual.camera as { view?: ShotView } | undefined)?.view;
    const editHasFace = visible.length > 0 && !['object', 'detail'].includes(editView?.subjectType ?? '') && editView?.mode !== 'rear' && !['els', 'ls'].includes(String(plan.size ?? ''));
    const editEyeFocus = editHasFace && (['mcu', 'cu', 'choker', 'ecu'].includes(String(plan.size ?? '')) || Boolean(mark?.visibleRegions?.some(r => r.part === 'eyes' || r.part === 'face')));
    const relightClause = args.relight
      ? lightingContract().compileImageLighting(resolvedLight, {
          stylePreset: editStyle?.preset,
          visibleFace: editHasFace,
          visibleEyes: editEyeFocus,
          hasPeople: visible.length > 0,
          phase: guideLightPhase,
        })
      : '';
    const prompt = [spatialWords([...cast,...seen]),guide ? (targetFirst?'Image 2':'Image 1')+' sets the camera, frame edges and staged positions. Keep these boundaries in the edited picture.' : '',
      args.sourceCrop ? sourceLabel + ' is already cropped to the required opening composition. Keep its exact frame boundaries and subject scale. Refine image detail and apply the opening action below without widening the view.'
      : args.relight ? 'Relight ' + sourceLabel + ' ONLY. Discard flat front illumination and apply the shot directional light, shadow ratios, rim light, eye catchlight and background falloff below: ' + [contract().lightingText?.(shot.shot?.lighting), shot.shot?.light, args.prompt].filter(Boolean).join(' ')
      : args.reframe ? 'Reframe ' + sourceLabel + ' to the following opening composition. Zoom and crop the subject to these boundaries; the input image supplies identity, clothing, place and light, not the crop or expression.'
      : args.relight ? 'Relight ' + sourceLabel + '. Change ONLY the lighting direction, shadow placement, tonal contrast, specular highlights, eye catchlights and ambient falloff. ' + [relightClause, args.prompt].filter(Boolean).join(' ')
      : args.fixOutfit ? 'Edit ' + sourceLabel + '. ' + args.prompt
      : args.fixProportion ? 'Edit ' + sourceLabel + ' to correct character head-to-body proportions ONLY. ' + args.prompt : 'Edit ' + sourceLabel + '. Change only: ' + args.prompt,
      face ? `Image ${guide ? 3 : 2} is the registered face of ${args.faceCharacter}. Match that person's facial identity and hair. ${sourceLabel} sets the pose, expression, wardrobe, lighting, background and all other people.` : '',
      ...proportionEditLines,
      staleBeat && opening && !args.reframe ? 'Current story evidence for this opening: ' + opening : '',
      framing ? framing.assemble({ ...framing.frameOptions(shot, 'start'), scene: [imageContextWords,args.prompt].filter(Boolean).join(' '), noPerson: !cast.length }).prompt : '',
      args.relight ? 'Preserve exact facial identity, hair, pose, expression, gaze, wardrobe, framing, camera geometry, rendering style and every unaffected object; replace previous lighting and change ONLY lighting direction, contrast, shadows, rim highlights, eye catchlight and background exposure falloff.'
      : args.reframe ? 'Preserve the visible subject identity, clothing, environment and rendering style. Apply the authored opening state instead of copying a conflicting state from the input.'
      : args.fixOutfit ? 'Preserve every detail that is not listed for correction.'
      : args.fixProportion ? 'Preserve exact facial identity, hair, outfit/garment cut and layers, body pose, expression, camera framing, lighting, background and all unaffected people.' : 'Preserve all other visible details, identities, composition, lighting and rendering style unless the requested change requires otherwise.',
      ...assets.map((ref,i)=>'Image '+(2+Number(!!guide)+Number(!!face)+proportionEditInputs.length+i)+' shows '+ref.purpose+'.'),
      args.preserve ? 'Preserve explicitly: ' + args.preserve : '', research].filter(Boolean).join('\n');
    const call = imageCall({ directory: episode, assetId: args.id, inputs: [...(targetFirst?[input]:[]),...(guide ? [resolve(boardDir, guide.path)] : []), ...(targetFirst?[]:[input]), ...(face ? [resolve(boardDir, face)] : []), ...proportionEditInputs, ...assets.map(a=>resolve(boardDir,a.path))], prompt,
      size:args.size, imageSize:args.imageSize, width: editWidth, height: editHeight, outDir: join(boardDir, 'images'), stem: `${args.id}-${args.guideFrame ? 'guide-' + args.guideFrame : args.role ?? args.frame}`, what: 'this frame edit' });
    if (staleBeat || imageFramingStatus(shot, win).status === 'stale') warnings.push({ level: 'warn', where: args.id, what: 'image_framing_stale: this edit inherits an image made from older shot inputs; normal generation rebuilds all current references and framing' });
    if (Math.abs(editWidth / editHeight - (wide ? 16 / 9 : 9 / 16)) > 0.001)
      warnings.push({ level: 'warn', where: args.id, what: `image_aspect_mismatch: ${editWidth}x${editHeight} differs from the delivery aspect; inspect its final crop` });
    const relightStartBasis = args.relight && args.frame === 'start'
      ? startImageBasis({ ...shot, visual: { ...visual, ...(location ? { locationId: location } : {}), props } } as Shot, win.FORMAT, imageContextWords, win)
      : frames.startBasis;
    return { episode, assetId: args.id, ...call, ...(args.relight ? { relight: true } : {}), ...(corrections.length ? { corrections } : {}), ...(preview ? {editSource:resolve(boardDir,source)} : {}), ...(face ? { faceCharacter: args.faceCharacter } : {}), ...(proportionBaselines.length ? { proportionBaselines } : {}), ...(outfitFrames.length ? { outfitFrames } : {}), originalInputs: [resolve(boardDir, source), ...call.originalInputs], refs: (visual.references ?? []) as ImageRef[],
      ...(location ? { location } : {}), ...(visual.locationFrame ? { locationFrame: visual.locationFrame as Record<string, unknown> } : {}), props, prompt,
      startBasis: relightStartBasis,
      warnings };
  }
  const warnings: Finding[] = [];
  if (Math.abs(width / height - (wide ? 16 / 9 : 9 / 16)) > 0.001)
    warnings.push({ level: 'warn', where: args.id, what: `image_aspect_mismatch: ${width}x${height} differs from the ${wide ? '16:9' : '9:16'} delivery frame; inspect the final crop, including hands and feet, before video generation` });
  const backgroundView = (visual.camera as { backgroundView?: string } | undefined)?.backgroundView ?? 'front';
  const panels = entry?.panels as Record<string,string> | undefined;
  if (staged && staged.id !== location)
    throw new Error('Staged camera and requested location differ; rebind this shot before generating');
  const setManifest = staged?.manifest ?? entry?.manifest;
  const set = typeof setManifest === 'string' ? locationContract().shotFrame(win, shots.indexOf(shot), boardDir,
    { manifest: setManifest, guideFrame: args.guideFrame, cast, size: plan.size, angle: plan.angle, width, height }) : null;
  const zone = args.frame==='end' ? binding?.route?.at(-1) ?? binding?.zoneId : set?.zoneId ?? binding?.zoneId;
  const plate = zone && zone!==binding?.zoneId ? undefined : (visual.camera as { backgroundPlate?: string } | undefined)?.backgroundPlate;
  const selected = plate || panels?.[zone ? zone+'-'+backgroundView : backgroundView];
  if (entry && (args.frame === 'start' || independentEnd) && !entry.manifest && !selected && (backgroundView === 'back' || panels))
    throw new Error(`background_view_missing: ${location} needs its ${backgroundView} panel before generating the opening image; generate or register that direction instead of substituting imageUrl`);
  const place = typeof selected === 'string' && selected ? selected : zone ? undefined : entry?.imageUrl;
  if (entry && !selected && args.frame === 'start')
    warnings.push({ level: 'warn', where: args.id, what: `background_view_missing: ${location} has no ${backgroundView} panel; ${place ? 'its legacy imageUrl supplies the look' : 'no background image is available'} — generate front and back panels on the location sheet` });
  const view = (visual.camera as { view?: ShotView } | undefined)?.view;
  if (view !== undefined) {
    shotViewSchema.parse(view);
    if (nonEnglishOutsideQuotes(view.subject + ' ' + view.crop + (view.perspectiveDetail ? ' ' + view.perspectiveDetail : ''))) throw new Error('image_prompt_language: view.subject, view.crop and view.perspectiveDetail must be English');
    if (view.perspectiveDetail) {
      const banned = (loadFromHere(join(REFERENCES_DIR, 'assemble-bg-prompt.js')) as { bannedHits?(t:string):{match:string;why:string}[] }).bannedHits?.(view.perspectiveDetail) ?? [];
      for (const hit of banned) warnings.push({ level: 'warn', where: args.id, what: `view_perspective_detail_banned: "${hit.match}" (${hit.why}); rewrite view.perspectiveDetail in camera-relative terms` });
    }
  } else if (args.frame === 'start') warnings.push({ level: 'warn', where: args.id, what: 'no content-led opening view: choose the attention subject, crop and viewpoint with shot_icons view before making a new production image; legacy framing is used' });
  if (set) warnings.push(...set.warnings.map((what) => ({ level: 'warn' as const, where: args.id, what })));
  else if (location && args.frame === 'start') {
    // A legacy board can still have a painted background with no physical set.
    const uses = shots.filter(other => other === shot || (other.visual as { locationId?: unknown } | undefined)?.locationId === location).length;
    warnings.push(uses > 1
      ? { level: 'warn', code: 'location_set_recommended', where: args.id, what: `location_set_recommended: ${uses} shots use ${location} and its sheet names no built set, so each picture recomposes the room from its ${backgroundView} view and the prompt, and the camera and people's places drift between shots — build the set (location_manage build), write its manifest on the sheet, and each shot gets a composition guide from its own camera` }
      : { level: 'warn', where: args.id, what: `the ${location} sheet names no built set, so its ${backgroundView} view supplies the background; exact framing follows the shot prompt — build the set (location_manage build) and write its manifest on the sheet for a camera-matched start image` });
  }
  // The real place picture beside a set: missing, a grey survey/guide copy, or painted from another layout than the set's, it fights the guide.
  const panelNeeded = Boolean(set && location && (args.frame === 'start' || independentEnd || (args.frame === 'end' && zone && zone !== binding?.zoneId)));
  if (panelNeeded) {
    const panelState = locationContract().placePanel(win, boardDir, set!, { file: typeof selected === 'string' ? selected : undefined, zone, limit });
    const panelKey = zone ? `panels["${zone}-${backgroundView}"]` : `panels.${backgroundView}`;
    const legacyHint = zone && !selected && (panels?.front || panels?.back) ? ' (move legacy panels.front/panels.back under the zone key)' : '';
    const detail = panelState.status === 'survey'
      ? `location_panel_missing: ${location} uses a grey survey or staging image as its ${zone ? `${zone}-${backgroundView}` : backgroundView} panel — paint a real place picture from the set's guide (location_manage match) and save it as ${panelKey}`
      : `location_panel_missing: the ${location} set has no ${zone ? `${zone}-${backgroundView}` : backgroundView} panel, so its look comes from the style and prompt alone — make the panel from the set's guide (location_manage match) and save it as ${panelKey}${legacyHint}`;
    if (panelState.refuse) throw new Error(detail);
    if (panelState.status === 'missing' || panelState.status === 'survey') {
      warnings.push({ level: 'warn', code: 'location_panel_missing', where: args.id, what: detail });
    } else {
      if (panelState.status === 'look') warnings.push({ level: 'warn', code: 'location_panel_render', where: args.id,
        what: `location_panel_render: ${location} uses a Blender look render as its ${zone ? `${zone}-${backgroundView}` : backgroundView} panel — replace it with a real place picture from location_manage match` });
      if (!plate) {
        try {
          const matched = locationContract().panelMatch(win, boardDir, location!, [backgroundView], zone).views[backgroundView];
          if (matched?.status === 'misaligned') warnings.push({ level: 'warn', code: 'location_panel_misaligned', where: args.id,
            what: `location_panel_misaligned: the ${location} ${backgroundView} panel keeps ${matched.score} of the set's layout seen from the sheet camera (overlay ${matched.overlay}), so it may pull the picture away from the guide — repaint it from ${matched.guide} (location_manage match)` });
        } catch (error) {
          warnings.push({ level: 'warn', code: 'location_match_unavailable', where: args.id, what: `location_match_unavailable: ${(error as Error).message}` });
        }
      }
    }
  }
  const invariantList = Array.isArray(entry?.invariants) ? entry.invariants : [entry?.invariants];
  const ownLight = Boolean(shot.shot?.light || resolvedLight.structured);
  const layout = zone ? 'Camera in '+zone : latin(entry?.layout);
  const invariants = zone ? '' : invariantList.map(latin).filter(Boolean).join(' ');
  const authoredGeography = [entry?.layout, ...invariantList, ...['axis','continuity'].map(key => imageDirections(win, shot)?.[key]?.value)];
  if (authoredGeography.some(value => typeof value === 'string' && value.trim() && !latin(value))) {
    warnings.push({level:'warn', where:args.id, what:'spatial_translation_required: copy the staging and landmarks from the board into the English image prompt; localized geography is not sent verbatim'});
  }
  const layoutWords = [layout && 'Location layout: ' + layout, invariants && 'Fixed location details: ' + invariants].filter(Boolean).join(' ');
  if (args.role && owner && !layoutWords && !owner.directionDefaults?.axis && !owner.directionDefaults?.continuity && !set?.blocked &&
      shots.filter(member => member.scene === owner.no).length > 1) {
    warnings.push({ level: 'warn', where: args.id, what: 'scene_staging_missing: before composing a multi-shot scene, record where actors sit or stand, their facing, fixed landmarks and the camera side in story_scene.directionDefaults.axis or continuity' });
  }
  let anchor: ImageRef | undefined;
  const priorZone = (otherShot?.shot?.location as {zoneId?:string} | undefined)?.zoneId;
  if (continuous && otherShot && priorLocation === location && (!zone || zone===priorZone) && !set?.blocked) {
    if (opener?.image && existsSync(resolve(boardDir, opener.image))) {
      anchor = { id: `${args.id}-scene-geography`, path: opener.image, role: 'continuity', use: 'image',
        purpose: `the opening view of this scene (${otherShot.id}). Read it for world layout, seats or standing marks, actor separation and fixed landmarks. Use the current shot’s crop, camera side, visible cast, action phase and prop state` };
    } else if (['generated_video', 'still_camera'].includes(String(otherShot.shot?.render?.mode))) {
      warnings.push({ level: 'warn', where: args.id, what: `scene_composition_reference_missing: make and inspect the opening for ${otherShot.id} before composing its following shots; this request uses the authored staging and available location reference` });
    }
  }
  const openingLabel = staged && frames.start ? 'Image 2' : 'Image 1';
  const authoredRoll = (visual.camera as { rollDeg?: number } | undefined)?.rollDeg;
  const lens = set ? `${set.camera.lensMm} mm lens` : '', dutch = plan.angle === 'dutch' || (typeof authoredRoll === 'number' && Math.abs(authoredRoll) >= 0.5), guide = set?.renderer === 'threejs';
  const activeSetCamera = args.guideFrame && set?.guideCamera ? set.guideCamera : args.frame === 'end' && set?.endCamera ? set.endCamera : set?.camera;
  const guideHasRoll = typeof activeSetCamera?.rollDeg === 'number' && Math.abs(activeSetCamera.rollDeg) >= 0.5;
  const rollPhrase = (loadFromHere(join(REFERENCES_DIR, 'scene-direction.js')) as { rollWords(deg: unknown, asDutch?: boolean): string })
    .rollWords(typeof authoredRoll === 'number' && Math.abs(authoredRoll) >= 0.5 ? authoredRoll : plan.angle === 'dutch' ? 15 : undefined, false);
  const horizonMode: 'level' | 'tilted' | 'tilt_prompt' = !dutch ? 'level' : guideHasRoll ? 'tilted' : 'tilt_prompt';
  const horizonPhrase = horizonMode === 'tilted' ? ', tilted horizon' : horizonMode === 'tilt_prompt' ? '' : ', horizon';
  const composition: ImageRef[] = set && (args.frame === 'start' || set.endCamera) ? [{ id: `${args.id}-set`, path: (set.guideImage ?? set[args.frame]).path, role: 'composition', use: 'image',
    purpose: zone ? 'Composition only. Match the camera, scale, depth, occlusion and subject placements. Ignore proxy surfaces, colours and studio light.'
      : args.frame === 'end' ? `${guide ? 'a composition guide of ' : ''}the ${set.name} set from the closing camera (${set.endCamera!.lensMm} mm lens), where every object${set.blocked ? ' and figure' : ''} stands when it ends`
      : guide ? `a composition guide of the ${set.name} set seen from this shot's camera (${lens}): flat grey blocks stand for the architecture and furniture${set.blocked ? ' and each coloured figure for one person' : ''}; it fixes the viewpoint, framing${horizonPhrase} and where every object${set.blocked ? ' and person' : ''} stands, and none of its colours or surfaces`
      : `the ${set.name} set seen from this shot's camera (${lens}): its viewpoint, framing${horizonMode === 'tilted' ? ' and tilted horizon' : horizonMode === 'tilt_prompt' ? '' : ' and horizon'}, the architecture and where every object${set.blocked ? ' and coloured figure' : ''} stands; its plain unpainted surfaces are placeholders` }] : [];
  const propPictures = propRefs(win, visibleProps, args.id, args.guideFrame && !first ? 'guide' : args.frame, warnings);
  // A shot that is its own call opens on its staged frame, and its start picture is that first instant: a named person
  // outside it (one who enters during the shot, or whom its move reveals) sends this picture no panel and no words.
  // The shot's own video call still carries them (visual.locationFrame.headed).
  const endMeasured = args.frame === 'end' && set?.endCamera
    ? (loadFromHere(join(REFERENCES_DIR, 'scene-direction.js')) as { measureCameraOrientation(c: unknown): { pitchDeg?: number; rollDeg?: number } }).measureCameraOrientation(set.endCamera)
    : undefined;
  const measured:ReturnType<typeof imageProjection> = args.frame==='start' ? imageProjection(shot,mark) : endMeasured ? { pitchDeg: endMeasured.pitchDeg, rollDeg: endMeasured.rollDeg } : {};
  const conflicts = measured.conflicts?.filter(id=>cast.includes(id) || seen.includes(id));
  if (shotOwned && conflicts?.length)
    throw new Error('guide_subject_mismatch: '+args.id+' shows '+conflicts.join(', ')+' outside visibleSubjects. Correct the cast at this mark or restage the camera.');
  const viewerId = first && view?.mode === 'pov' ? view.viewerId : undefined;
  const stagedOpening = !!set?.figures && first && composition.length > 0 && shotOwned;
  const inOpeningFrame = (ids: string[]) => !stagedOpening ? ids : (loadFromHere(join(REFERENCES_DIR, 'staged-frame-prompt.js')) as {
    inOpening(figures: unknown[], ids: string[], viewer?: string): string[] }).inOpening(set!.figures!, ids, viewerId);
  // The cast belongs to the whole take. A marked picture can explicitly
  // show just one or two people, or a set without anyone in it.
  const subjectsAtMark = args.frame === 'start' && (first || set?.guideImage) ? measured.selected ?? set?.selected ?? visibleAtMark : undefined;
  const forPicture = (ids:string[]) => {
    const selected = subjectsAtMark ? ids.filter(id => subjectsAtMark.includes(id)) : ids;
    return inOpeningFrame(selected);
  };
  const drawn = forPicture(cast), drawnSeen = forPicture(seen);
  const proportionPlan = characterProportionAttachments(boardDir, shot, args.id, [...drawn, ...drawnSeen], warnings);
  // Approved clothing comes from the selected clip of an earlier or current shot. Sheets then give the face and build only.
  const people = [...drawn, ...drawnSeen];
  const standIns = new Map(set?.standIns?.map(row => [row.id, row.height * 100]));
  const wrongHeight = sheetHeights(win, people).filter(({ id, cm }) => standIns.has(id) && Math.abs(standIns.get(id)! / cm - 1) > 0.02);
  if (wrongHeight.length) warnings.push({ level: 'warn', code: 'stand_in_height_mismatch', where: args.id,
    what: `stand_in_height_mismatch: the guide stages ${wrongHeight.map(({ id, cm }) => `${id} at ${Number(standIns.get(id)!.toFixed(1))} cm against ${cm} cm on the sheet`).join(' and ')}, and the picture keeps the guide's sizes — register a stand-in at the sheet height with location_manage action:"sheet_asset" and stage the shot again` });
  const approved = outfitsForShot(episode, win as OutfitBoard, args.id, people, inferShotFramingAndViewpoint(shot as Parameters<typeof inferShotFramingAndViewpoint>[0], mark as Parameters<typeof inferShotFramingAndViewpoint>[1]));
  const stopped = approved.find(row => !row.frames.length);
  if (stopped) throw new Error(staleOutfitMessage(stopped));
  const dressed = new Map(approved.map(row => [row.characterId, row.frames[0]]));
  const undressed = people.filter(id => !dressed.has(id));
  if (dressed.size && undressed.length) warnings.push({ level: 'warn', code: 'outfit_frame_missing', where: args.id,
    what: `outfit_frame_missing: ${undressed.join(', ')} ${undressed.length > 1 ? 'have' : 'has'} no approved outfit frame here, so sheet clothing can enter the picture. Approve a frame for each person or state the outfit in the prompt` });
  const outfitRefs: ImageRef[] = [...dressed].map(([id, frame]) => ({ id: `${args.id}-${id}-outfit`, role: 'character', use: 'image',
    path: relative(boardDir, frame.path).split('\\').join('/'), purpose: outfitPurpose(frame) }));
  const withoutClothes = (list: ImageRef[], ids: string[]) => list.map(ref => {
    const view = ['front', 'back'].find(name => ids.some(id => dressed.has(id) && ref.id === `${args.id}-${id}-${name}`));
    if (!view) return ref;
    const { defaultOutfit: _outfit, ...kept } = ref, id = ref.id.slice(args.id.length + 1, -view.length - 1);
    return { ...kept, wardrobe: 'fitting' as const, purpose: characterPanels().panelPurpose(id, view, true) };
  });
  const charBaseRefs = withoutClothes(characterRefs(boardDir, win, args.id, drawn, 'image', warnings, conciseIdentity), drawn);
  const propRefList = proportionPlan.refs.map(ref => people.some(id => dressed.has(id) && ref.id === `${args.id}-${id}-proportion`)
    ? { ...ref, purpose: ref.purpose + ' Ignore its clothing.' } : ref);
  const charBackRefs = charBaseRefs.filter(r => r.id.endsWith('-back'));
  const charFrontFaceRefs = charBaseRefs.filter(r => !r.id.endsWith('-back'));
  const refs: ImageRef[] = [
    ...composition,
    ...outfitRefs,
    ...(anchor ? [anchor] : []),
    ...charFrontFaceRefs,
    ...propRefList,
    ...charBackRefs,
    // A bystander's face and front panels identify them in this picture only; the back panel stays out to leave room.
    ...drawnSeen.flatMap((id) => withoutClothes(characterRefs(boardDir, win, args.id, [id], 'image', warnings, conciseIdentity), [id]).filter((ref) => !ref.id.endsWith('-back')).map((ref) => ({ ...ref, role: 'bystander' }))),
    ...propPictures.refs,
    // MSR takes the start image in its background slot, so the place only conditions the picture.
    ...(typeof place === 'string' ? [{ id: `${args.id}-place`, path: place, role: 'background', use: 'image',
      purpose: set ? `the real ${location} location: its materials, colours${ownLight ? '' : ', light'} and fixed details, not its viewpoint or framing` : `the ${location ? location + ' ' : ''}location${selected ? ` with ${plate ? 'camera-matched' : backgroundView} directional geography` : ''}; use its appearance and the spatial relationships of visible landmarks, not its frame extent` }] : []),
  ];
  for (const ref of refs) {
    const previous = (visual.references as Array<Record<string, unknown>> | undefined)?.find(item => item.id === ref.id || item.path === ref.path);
    for (const key of ['preserve', 'avoid']) if (previous?.[key] !== undefined) (ref as unknown as Record<string, unknown>)[key] = previous[key];
  }
  // The edit starts from the set render, else the place (or, for an end image, the start image); the rest are references.
  // Beside a set render the place picture comes last and stays out when the saved model has no room for it.
  const look = refs.filter((ref) => ref.role === 'background');
  const others = refs.filter(ref => ref !== anchor && !outfitRefs.includes(ref) && ref.role !== 'background' && ref.role !== 'composition');
  const reverse = !!otherShot && compositionChecks().reciprocal(otherShot.visual?.camera?.view, view);
  const openingCamera = otherShot?.visual?.camera;
  const samePanel = plate || openingCamera?.backgroundPlate
    ? plate === openingCamera?.backgroundPlate : backgroundView === (openingCamera?.backgroundView ?? 'front');
  const ambiguousReverse = reverse && !composition.length && samePanel;
  if (ambiguousReverse)
    warnings.push({level:'warn', where:args.id, what:'reverse_same_background_panel: observers swap but the background panel stays the same; describe or supply the landmarks visible behind the new subject'});
  const sameSide = Boolean(anchor && otherShot && !reverse && !composition.length &&
    samePanel &&
    imageDirections(win, otherShot)?.axis?.value === imageDirections(win, shot)?.axis?.value);
  const mainAnchor = sameSide ? anchor : undefined;
  const head = args.frame === 'end' && frames.start
    ? [...(staged ? composition : []), {path:frames.start, purpose:args.role === 'scene_end' && !closingSource ? 'the opening picture of this scene' : 'the opening composition of this shot'}, ...(staged ? [] : composition)]
    : composition.length ? composition : mainAnchor ? [mainAnchor] : look;
  const anchorPath = anchor ? resolve(boardDir, anchor.path) : undefined;
  const supplementalAnchor = anchor && !mainAnchor && !head.some(ref => resolve(boardDir, ref.path) === anchorPath) ? [anchor] : [];
  const matches = codexShot ? continuityPictures(win,shot,boardDir,args.guideFrame,args.matchShot) : [];
  const matched = matches.map(item => item.ref);
  if (matched.length) refs.push(...matched);
  // Beside a set the real place picture comes right after the guide, so a model that packs late references into one sheet keeps it whole.
  let ordered = [...head, ...(composition.length && panelNeeded ? look : []), ...outfitRefs, ...matched, ...supplementalAnchor, ...others];
  // A group's body panels give way first, so a request that fitted with faces alone still fits.
  const groupBodies = drawn.length > 2 ? ordered.filter(ref => drawn.some(id => (ref as ImageRef).id === `${args.id}-${id}-front`)) as ImageRef[] : [];
  const bodyless: string[] = [];
  while (ordered.length > limit && groupBodies.length) {
    const dropped = groupBodies.pop()!;
    ordered = ordered.filter(ref => ref !== dropped);
    bodyless.unshift(dropped.id.slice(args.id.length + 1, -'-front'.length));
  }
  if (bodyless.length) warnings.push({ level: 'warn', code: 'body_panel_omitted', where: args.id,
    what: `body_panel_omitted: the saved image model has no room for the body panel of ${bodyless.join(', ')}, so the sheet's build is not shown — use a model that takes more references, or fewer prop pictures` });
  if (supplementalAnchor.length && ordered.length > limit) {
    ordered = ordered.filter(ref => ref !== anchor);
    warnings.push({ level: 'warn', where: args.id, what: 'scene_composition_reference_omitted: the saved model has no spare slot after the requested camera view, characters and props; follow the authored scene layout' });
  }
  // A bystander's panels give way first when the saved model has no room: the place and the two characters stay.
  for (const view of ['-front', '-face']) {
    const spare = ordered.filter((ref) => (ref as ImageRef).role === 'bystander' && (ref as ImageRef).id.endsWith(view));
    if (shotOwned || ordered.length <= limit || !spare.length) continue;
    ordered = ordered.filter((ref) => !spare.includes(ref));
    warnings.push({ level: 'warn', where: args.id, what: `the saved image model has no room for the bystander ${view.slice(1)} panel(s), so ${view === '-face' ? 'the prompt alone draws them — describe them in prompt' : 'their outfit comes from the prompt'}` });
  }
  // Beside a set or approved proportion baselines, characters' back panels give way before the place picture or proportion baseline, unless the crop shows a back.
  const rearFigure = (set?.figures ?? []).some(f => !f.outside && !f.behind && Number(f.turn) >= 115);
  const backs = ordered.filter((ref) => (ref as ImageRef).role === 'character' && (ref as ImageRef).id.endsWith('-back'));
  if ((outfitRefs.length || (set && look.some((ref) => ordered.includes(ref))) || (!shotOwned && propRefList.length > 0)) && ordered.length > limit && backs.length && view?.mode !== 'rear' && !rearFigure) {
    ordered = ordered.filter((ref) => !backs.includes(ref));
    warnings.push({ level: 'warn', where: args.id, what: 'the saved image model has no room for the characters\' back panels beside the set guide, proportion baseline and place picture, so their backs come from the front panels' });
  }
  if (set && look.length && ordered.length > limit) {
    if ((win.STORY as { wholeSetVersion?: number } | undefined)?.wholeSetVersion === 1 && limit > 1)
      throw new Error(`location_panel_omitted: the saved image model has no room for the ${location} sheet picture beside the set render (limit ${limit}); switch to a higher-capacity model or reduce references`);
    ordered = ordered.filter((ref) => !look.includes(ref as ImageRef));
    warnings.push({ level: 'warn', code: 'location_panel_omitted', where: args.id, what: `the saved image model has no room for the ${location} sheet picture beside the set render, so the look comes from the style and prompt alone` });
  }
  const sourcePaths = ordered.map(ref => resolve(boardDir, ref.path));
  for (const file of sourcePaths) if (!existsSync(file)) throw new Error(`image_input_missing: ${file}`);
  const packTail = selectedImage.engine === 'host' && selectedImage.host?.toLowerCase() === 'codex' &&
    sourcePaths.length > CODEX_IMAGE_REFERENCE_LIMIT;
  const packedIndex = CODEX_IMAGE_REFERENCE_LIMIT - 1;
  const tail = packTail ? sourcePaths.slice(packedIndex) : [];
  const columns = Math.ceil(Math.sqrt(tail.length));
  const inputs = packTail ? [...sourcePaths.slice(0, packedIndex), packImageReferences(boardDir, tail, columns)] : sourcePaths;
  const label = (index: number) => {
    if (!packTail || index < packedIndex) return `Image ${index + 1}`;
    const panel = index - packedIndex;
    return `Image ${CODEX_IMAGE_REFERENCE_LIMIT}, row ${Math.floor(panel / columns) + 1}, column ${panel % columns + 1}`;
  };
  const imagePrompts = loadFromHere(join(REFERENCES_DIR, 'assemble-bg-prompt.js')) as {
    frameOptions(scene: Shot, frame: string): Record<string, unknown>; assemble(opts: Record<string, unknown>): { prompt: string };
  };
  const style = (loadFromHere(join(REFERENCES_DIR, 'production-mode.js')) as { shotStyle(win: Board, index: number): { preset?: string; lighting?: string; useUnlitTreatment?: boolean } }).shotStyle(win, shots.indexOf(shot));
  const sceneOwner = win.STRUCTURE?.scenes.find(s => s.no === shot.scene);
  if (ownLight || sceneOwner?.directionDefaults?.lighting || sceneOwner?.directionDefaults?.lightingSpec) delete style.lighting;
  if (resolvedLight.structured) style.useUnlitTreatment = true;
  const authoredOpening = shotVideo().statedStates(shot).before;
  const opening = first ? latin(authoredOpening) : '';
  if (first && authoredOpening && !opening)
    warnings.push({ level: 'warn', code: 'opening_translation_required', where: args.id,
      what: 'opening_translation_required: videoDesign.before is not English; preserve its physical state in the English shot_image prompt.' });
  const hidden = [...measured.hidden ?? [], ...(first ? (set?.figures ?? []).filter(f=>f.outside || f.behind || f.obscured || Number(f.turn)>=115).map(f=>f.id) : [])];
  const {direction, expressions} = args.frame==='start' ? imageActing(shot,mark,[...cast,...seen],[...drawn,...drawnSeen],hidden,warnings)
    : {direction:{},expressions:{} as Record<string,string>};
  const instant = (loadFromHere(join(REFERENCES_DIR,'assemble-bg-prompt.js')) as {
    imageOptions(card:Shot,row:typeof mark,focus:unknown,lens?:number):Record<string,unknown>
  }).imageOptions(shot,mark,direction.focus,measured.lensMm ?? (first ? set?.camera.lensMm : undefined));
  const shotStart=shotOwned && first;
  const evidence=direction.evidence ? 'Make this visible now: '+direction.evidence : '';
  const figures = [...drawn, ...drawnSeen];
  const hasVisibleFace = figures.length > 0 && !['object', 'detail'].includes(view?.subjectType ?? '') && view?.mode !== 'rear' &&
    !['els', 'ls'].includes(String(plan.size ?? '')) &&
    !(mark?.visibleRegions?.length && !mark.visibleRegions.some(r => ['head', 'face', 'eyes', 'mouth'].includes(r.part)));
  const hasEyeFocus = hasVisibleFace && (['mcu', 'cu', 'choker', 'ecu'].includes(String(plan.size ?? '')) ||
    Boolean(mark?.visibleRegions?.some(r => r.part === 'eyes' || r.part === 'face')));
  const structuredLightClause = resolvedLight.structured
    ? lightingContract().compileImageLighting(resolvedLight, {
        stylePreset: style.preset,
        visibleFace: hasVisibleFace,
        visibleEyes: hasEyeFocus,
        hasPeople: figures.length > 0,
        phase: guideLightPhase,
      })
    : '';
  const momentWords=[opening && !args.prompt.includes(opening) ? opening : '',args.prompt,evidence].filter(Boolean).join(' ');
  const nonLightContextWords = resolvedLight.structured
    ? [
        ...sceneRuleWords(win, shot, ['axis','continuity','continuityChange','attention','depthPolicy','lensPolicy']),
        ...(args.frame === 'start' && pictureOpening(shot, owner) ? ['Visible in this opening picture: ' + pictureOpening(shot, owner)] : []),
        ...(args.frame === 'start' && actionExchanges().phaseOf(owner, shot) ? [actionExchanges().phaseWords(owner, actionExchanges().phaseOf(owner, shot)!.phase, 'image')] : []),
        structuredLightClause,
      ].filter(Boolean).join(' ')
    : imageContextWords;
  const sceneWords = resolvedLight.structured
    ? (shotStart ? structuredLightClause : nonLightContextWords)
    : (shotStart ? sceneRuleWords(win,shot,['lighting','shotLight']).join(' ') : imageContextWords);
  const body = imagePrompts.assemble({
    ...(args.frame==='start' && (shotOwned || args.guideFrame) ? instant : imagePrompts.frameOptions(shot,args.frame)),
    ...(args.frame === 'end' && set?.endCamera && JSON.stringify(set.camera) !== JSON.stringify(set.endCamera) ? { omitFraming: true } : {}),
    ownLight,
    style: style.preset ? style : null,
    scene: args.guideFrame && !first
      ? [structuredLightClause, momentWords].filter(Boolean).join(' ')
      : [sceneWords, opening && !args.prompt.includes(opening) && 'Authored opening state: '+opening,args.prompt,evidence].filter(Boolean).join(' '),
    noPerson: !drawn.length && !drawnSeen.length && !extras,
    ...(set && !shotOwned && !subjectsAtMark && !args.guideFrame ? { location: { prompt: args.frame === 'end' ? set.endPrompt : set.prompt, paths: [] } } : {}) }).prompt;
  const sheetDecoupleFace = resolvedLight.structured && ordered.some(ref => (ref as ImageRef).id?.endsWith('-face'))
    ? lightingContract().sheetDecouplingClause(resolvedLight, 'face') : '';
  const sheetDecoupleBody = resolvedLight.structured && ordered.some(ref => /-(front|back)$/.test((ref as ImageRef).id ?? ''))
    ? lightingContract().sheetDecouplingClause(resolvedLight, 'body') : '';
  const roles = ordered.map((ref, i) => {
    const character = refs.find(r => r.path === ref.path && (r.role === 'character' || r.role === 'bystander'));
    const relightClause = ownLight ? ' Discard its flat even studio lighting and grey backdrop, and relight under this shot\'s directional lighting.' : '';
    const role = !character || character.wardrobe === 'fitting' ? '' : character.id.endsWith('-face')
      ? ' Use only the head and hair above the collar; ignore clothing in this panel.' + (sheetDecoupleFace ? ' ' + sheetDecoupleFace : relightClause)
      : /-(front|back)$/.test(character.id) ? ' Match the build and costume details, including collar, tie and sleeve state, unless the scene changes the outfit.' + (sheetDecoupleBody ? ' ' + sheetDecoupleBody : relightClause) : '';
    const constraints = (loadFromHere(join(REFERENCES_DIR, 'render-routing.js')) as { referenceConstraints(ref: unknown): string }).referenceConstraints(ref);
    const purpose = args.guideFrame && composition.includes(ref as ImageRef) ? set?.guideImage ? 'the Blender camera, crop and staged positions at this guide frame' : 'the set layout and its fixed landmarks; use the viewpoint and action described for this guide'
      : ambiguousReverse && look.includes(ref as ImageRef) ? 'the materials and light of the location; the current camera determines visible landmarks' : ref.purpose;
    return `${label(i)} shows ${purpose}.${role} ${constraints}`;
  }).join(' ');
  const at = (ref: unknown) => label(ordered.indexOf(ref as ImageRef));
  const placeRefLabel = look.some(ref => ordered.includes(ref)) ? at(look[0]) : undefined;
  const placeClause = resolvedLight.structured && placeRefLabel ? lightingContract().placeExposureClause(resolvedLight, placeRefLabel) : '';
  // The shot's authored states, stated positively and late in the prompt; a hand or prop detail shows no face.
  const worn = expressionWords({visual:{expression:expressions}});
  const bodied = figures.length > 0 && !['object', 'detail'].includes(view?.subjectType ?? '') && !HEAD_ONLY_SIZES.includes(String(plan.size ?? ''));
  const heads = bodied ? headRatioSentence(win, figures) : { text: '', missing: [] };
  const fittingPanels = new Map(refs.filter(ref => ref.wardrobe === 'fitting').map(ref => [ref.id, ref]));
  const outfits = figures.flatMap(id => {
    const own = outfitRefs.find(ref => ref.id === `${args.id}-${id}-outfit`);
    if (own) return [outfitPriority(id, at(own))];
    const panel = fittingPanels.get(`${args.id}-${id}-front`) ?? fittingPanels.get(`${args.id}-${id}-back`);
    if (!panel) return [];
    const character = castEntry(win, id)?.character as { physical?: { outfit?: { status: string; value: string } } } | undefined;
    const outfit = character?.physical?.outfit;
    const clothing = outfit ? (outfit.status === 'confirmed' ? outfit.value : undefined) : panel.defaultOutfit;
    return clothing ? [`${id} normally wears ${clothing}. Follow any wardrobe change specified for this scene.`] : [];
  });
  if (heads.missing.length) warnings.push({ level: 'warn', code: 'head_count_missing', where: args.id,
    what: `head_count_missing: ${heads.missing.join(', ')} ${heads.missing.length > 1 ? 'have' : 'has'} no head count on the sheet, so nothing sizes the face panel's head against the headless body — write it in physical.proportions with character_manage, e.g. "7.5 heads tall"` });
  const lock = ambiguousReverse ? 'Reverse the camera to look past the new observer toward the named subject. The opening image and location sheet supply room materials and continuity only. Compose the background from the current camera and the landmarks in the shot direction.' : mainAnchor
    ? `Keep ${at(mainAnchor)}'s physical arrangement and the seating or standing positions that continue into this shot. Reframe them with the authored camera, crop and eyelines. Keep off-screen people out and use this shot’s own opening action and prop state.`
    : independentEnd ? (composition.length
    ? 'Follow the closing camera, framing and final positions in the set render.'
    : 'Compose the closing view from the final action, camera direction and scene lighting.') : !set ? (selected && args.frame === 'start'
    ? `Preserve the selected background's ${plate ? 'camera-matched' : backgroundView} directional geography and the spatial relationships of visible landmarks. The authored crop, camera height and subject viewpoint control the output; do not copy the background sheet's wide framing. Landmarks outside that crop stay outside the frame. The character sheets supply appearance and identity only; their panel poses do not constrain this shot.`
    : view ? `The location and character sheets supply appearance and identity only. Recompose them to the authored ${args.frame === 'end' ? 'closing' : 'opening'} crop and viewpoint; the sheet pose and camera do not constrain this shot.` : '') : args.frame === 'end'
    ? composition.length ? `Use ${at(composition[0])}'s closing camera, lens, framing and final object and figure positions. ${openingLabel} supplies the look and every identity. Its opening camera leaves this closing view free.`
      : `Image 1 supplies the opening appearance and identities. Follow the closing camera direction below while preserving the set's world layout.`
    : `Keep Image 1's camera position, ${lens}${horizonPhrase} and world layout, and keep every object${set.blocked ? ' and figure' : ''} at its world position in Image 1.${set.blocked ? ' Its coloured figures mark position, facing and height only; their head size, build and clothing are placeholders.' : ''} ${zone ? 'Use the Blender guide only for framing, proportions, depth and occlusion. Source appearance from the location references and shot direction. Ignore all proxy colours, materials and lighting.' : guide
      ? `Image 1 is already framed to the authored crop: keep its framing, headroom and each person's place on screen.${set.placement ? ` ${set.placement}` : ''} `
      : 'The authored composition below controls the final crop, headroom and subject screen placement. '}${zone ? '' : guide
      ? `Image 1 is a layout guide, not a look: paint its grey blocks as the real place and each figure as the person it marks, and continue the place into the dark area past the set's edge.`
      : `Paint its plain unpainted surfaces as the real place, and continue the place into any flat dark area past the set's edge.`}`
      + (horizonMode === 'tilted' ? ' Preserve the camera roll shown in Image 1.' : horizonMode === 'tilt_prompt' ? ` Image 1 is level; tilt the whole picture ${rollPhrase || 'to a dutch-angle canted horizon'}.` : '')
      + (look.some((ref) => ordered.includes(ref)) ? (placeClause ? ' ' + placeClause : (guide ? ` Take the place's materials, colours${ownLight ? '' : ', light'} and fixed details from ${at(look[0])}; its own camera and framing do not apply.` : ` Take only materials${ownLight ? ' and colours' : ', colours and light'} from ${at(look[0])}.`)) : '');
  // A shot that is its own call opens on its staged frame: the frame has decided the composition, so the request
  // names who each stand-in is and where each look comes from (staged-frame-prompt.js) and composes nothing again.
  const overStagedFrame = stagedOpening;
  const painted = !overStagedFrame ? undefined : (loadFromHere(join(REFERENCES_DIR, 'staged-frame-prompt.js')) as {
    stagedFramePrompt(input: Record<string, unknown>): { prompt: string; unnamed: string[]; missing: string[] } }).stagedFramePrompt({
    figures: set!.figures!.map(f=>f.gaze && !figures.includes(String(f.gaze)) ? {...f,gaze:undefined} : f),
    people: Object.fromEntries(figures.map(id => {
      const picture = (panel: string) => { const ref = ordered.find(item => (item as ImageRef).id === `${args.id}-${id}-${panel}`); return ref && at(ref); };
      return [id, { face: picture('face'), body: picture('front'), back: picture('back'), outfit: picture('outfit'), expression: expressions[id] }];
    })),
    viewer: viewerId,
    view,
    deepFocus: shot.shot?.depth?.mode === 'deep',
    extras: subjectsAtMark?.length === 0 ? '' : extras, opening: momentWords,
    objects: [...outfitRefs, ...matched, ...propPictures.refs.filter(ref => ordered.includes(ref))].map(ref => `${at(ref)} shows ${ref.purpose}.`).concat(research),
    rules: sceneWords,
    build: [heightSentence(win, figures), heads.text, ...proportionPlan.guidance, ...outfits].filter(Boolean).join(' '),
    place: placeRefLabel, ownLight,
    ...(placeClause ? { placeClause } : {}),
    ...(sheetDecoupleFace ? { sheetDecoupleFace } : {}),
    ...(sheetDecoupleBody ? { sheetDecoupleBody } : {}),
    transparentForeground: Boolean(shot.shot?.framing?.foreground?.transparent || shot.shot?.framing?.foreground?.kind === 'frame-in-frame'),
    facialDetailOnly: Boolean(view && /\b(?:eyes?|pupils?|eyelashes?|tears?|gaze|lips?|mouth|brows?)\b/i.test(`${view.subject ?? ''} ${view.crop ?? ''}`)),
    style: [imagePrompts.assemble({ omitFraming:true, ownLight, style: style.preset ? style : null, scene: '', tail: '' }).prompt],
    quoted: /"[^"]+"|“[^”]+”|‘[^’]+’/.test([opening, args.prompt].join(' ')),
    horizonMode, rollPhrase,
  });
  if (painted?.unnamed.length && !extras) warnings.push({ level: 'warn', code: 'staged_figure_unnamed', where: args.id,
    what: `staged_figure_unnamed: the staged frame of ${args.id} shows ${painted.unnamed.join(', ')}, whom the card does not name — add them with shot_characters (characters, bystanders or extras in words), or move them out of the frame` });
  // A named person who enters during the shot, or whom its move reveals, is in the closing frame and not in this picture.
  const absent = painted ? [...cast, ...seen].filter(id => !drawn.includes(id) && !drawnSeen.includes(id) && !set?.entering?.includes(id)) : [];
  if (absent.length) warnings.push({ level: 'warn', code: 'staged_cast_outside', where: args.id,
    what: `staged_cast_outside: the card of ${args.id} names ${absent.join(', ')}, whom its staged frame shows neither as it opens nor as it closes — rebind the shot or take them off the card` });
  const sheet = packTail ? `Image ${CODEX_IMAGE_REFERENCE_LIMIT} is a reference sheet. Read the individual panels by row and column. The final output is one unified shot image.` : '';
  const edgePinned = shot.shot?.framing?.balance === 'short_sided' || ['far-left', 'far-right'].includes(String(shot.shot?.framing?.subjectPlacement?.horizontal ?? ''));
  const protectedActors = edgePinned ? undefined : stagedPreview(shot)?.contact?.portraitFit?.actors.map(a=>a.id).filter(id=>figures.includes(id));
  const placement = [first ? bearingWords(shot.shot?.coverage) : '',sheet,
    first && protectedActors?.length ? 'Keep the visible outlines of '+protectedActors.join(' and ')+' at least five percent of the picture width inside both side edges, as in Image 1.' : '',
    args.frame==='start' && composition.length && (first || set?.guideImage) ? measured.imageText ?? set?.screenLayout : '',
    placementWords(measured,figures)].filter(Boolean).join(' ');
  const cameraWords = painted ? imagePrompts.assemble({...instant,...(view ? {composition:undefined} : {}),omitViewAnchor:true,tail:'',scene:'',noPerson:!figures.length && !extras}).prompt : '';
  const geographyWords = spatialWords([...drawn,...drawnSeen]);
  const prompt = painted ? [painted.prompt,cameraWords,placement,geographyWords].filter(Boolean).join(' ') : [args.guideFrame && !first ? 'Compose the selected storyboard guide. Use its described instant, viewpoint, crop and pose.'
    : args.frame === 'start' && view ? `Create one opening image with this required crop: ${view.crop}.` : ordered.length ? 'Compose one picture from these images.' : '', roles, args.guideFrame && !first ? '' : lock,
    placement, geographyWords, layoutWords, research, heightSentence(win, figures), heads.text, ...proportionPlan.guidance, ...outfits,
    drawnSeen.length ? `Also in this frame, without a line: ${drawnSeen.join(' and ')}, ${ordered.some((ref) => (ref as ImageRef).role === 'bystander') ? 'drawn from the reference images that name them' : 'drawn as described below'} and placed as the description below says.` : '',
    extras && subjectsAtMark?.length !== 0 ? `Unnamed people in the frame, drawn without a reference: ${extras.replace(/[.\s]+$/, '')}.` : '',
    view ? 'Character panels identify the subject; include only the body regions named by the crop. A face reference does not require a face in the output.' : '',
    figures.length ? `The face panels give identity only; each expression and gaze comes from the ${args.guideFrame ? 'guide' : args.frame === 'end' ? 'closing' : 'opening'} moment described below.` : '',
    independentEnd ? 'Show the final visible state of this scene, including the camera landing and final focus.' :
    args.role === 'scene_end' ? `${openingLabel} is the ${closingSource ? 'final shot’s opening composition' : 'scene opening'}. Keep continuity of place and light as the final shot reaches its closing state.` :
    args.frame === 'end' ? `This is the last frame of the shot that opens on ${openingLabel}. Keep its place, light and every identity, applying the planned action, camera landing and final focus.` : '',
    body.charAt(0).toUpperCase() + body.slice(1),
    worn ? `Expressions in this frame: ${worn}.` : '',
    first && view ? `Final frame boundaries: ${view.crop}.` : ''].filter(Boolean).join(' ');

  const target = args.guideFrame ? 'guide-' + args.guideFrame : args.role ?? args.frame;
  const call = imageCall({ directory: episode, assetId: args.id, inputs, prompt, size:args.size, imageSize:args.imageSize, width, height, outDir: join(boardDir, 'images'), stem: `${args.id}-${target}`, what: 'this frame' });
  const sent = refs.filter((ref) => ordered.includes(ref));
  const locationFrame = set && args.frame === 'start' ? { set: set.id, revision: set.revision, manifest: set.manifest, manifestSha256: set.manifestSha256, stateId: set.stateId,
    camera: set.camera, endCamera: set.endCamera, blocked: set.blocked, fingerprint: set.fingerprint, start: set.start, end: set.end,
    renderer: set.renderer, ...(set.masks.start ? { masks: set.masks, people: set.people } : {}),
    // Whose head stands inside the staged frame as the shot opens or as it closes: the people the shot's own call can
    // show. The picture itself is the opening frame, so it draws only those the opening holds.
    ...(set.figures ? { headed: [...new Set([...set.figures.filter(figure => !figure.behind && !figure.outside).map(figure => figure.id), ...set.entering ?? []])] } : {}) } : undefined;
  const startBasis = startImageBasis({ ...shot, visual: { ...visual, ...(location ? { locationId: location } : {}), ...(args.bystanders ? {bystanders:seen} : {}), props } } as Shot, win.FORMAT, imageContextWords, win);
  return { episode, assetId: args.id, ...call, ...(packTail ? {originalInputs: [...sourcePaths, ...call.originalInputs]} : {}),
    ...(matches.length ? {continuity:matches.map(({shotId,index}) => ({shotId,index}))} : {}),
    ...(proportionPlan.baselines.length ? {proportionBaselines:proportionPlan.baselines} : {}),
    ...(dressed.size ? {outfitFrames:[...dressed].map(([characterId,frame]) => ({characterId,id:frame.id,sha256:frame.sha256}))} : {}),
    canonicalPanels: true, ...(args.bystanders ? {bystanders:seen} : {}), refs: sent, ...(location ? { location } : {}), ...(locationFrame ? { locationFrame } : {}), props, prompt, warnings, startBasis };
}

export {imageCall};

/** Keep the immutable host request beside its reserved output, without touching active frames. */
export function deferShotImage(args: z.infer<typeof shotImageSchema>, request: ShotImageRequest): void {
  const file = join(dirname(request.file), `${request.requestId}.pending.json`);
  writeFileSync(file, JSON.stringify({ path: scenesPath(args.path), id: args.id, frame: args.frame, requireInputReport: request.inputs.length > 0, request }, null, 2) + '\n', { flag: 'wx' });
}

export function completeShotImage(args: z.infer<typeof shotImageSchema>, expectedSha256?:string): ApplyResult {
  args = resolveMomentImage(args);
  const target = args.guideFrame ? 'guide-' + args.guideFrame : `(?:${args.frame}|shot_reference|scene_start|scene_end)`;
  if (!args.requestId || !new RegExp(`^${args.id}-${target}-v[1-9][0-9]*$`).test(args.requestId))
    throw new Error('shot_image_request_required: complete needs the matching handoff requestId and frame');
  if (args.matchShot !== undefined || args.faceCharacter !== undefined || args.fixProportion !== undefined || args.proportionCharacters !== undefined || args.fixOutfit !== undefined || args.outfitCharacters !== undefined || args.prompt !== undefined || args.editExisting !== undefined || args.relight !== undefined || args.reframe !== undefined || args.sourceCrop !== undefined || args.preserve !== undefined || args.location !== undefined || args.props !== undefined || args.bystanders !== undefined || args.size !== undefined || args.imageSize !== undefined || args.reserveUsd !== undefined)
    throw new Error('shot_image_completion_scope: complete uses the saved request; omit generation options');
  const file = join(dirname(scenesPath(args.path)), 'images', `${args.requestId}.pending.json`);
  if (!existsSync(file)) throw new Error('shot_image_request_missing: no saved host handoff');
  const bytes = readFileSync(file);
  const guards:Record<string,string|null> = {[file]:createHash('sha256').update(bytes).digest('hex')};
  const pending = JSON.parse(bytes.toString('utf8')) as { path: string; id: string; frame: string; request: ShotImageRequest; requireInputReport?: boolean; completed?: boolean };
  if (pending.completed) throw new Error('shot_image_already_completed: this handoff was already adopted');
  if (pending.request.guideFrame !== args.guideFrame || args.role && pending.request.sceneImageRole !== args.role || pending.path !== scenesPath(args.path) || pending.id !== args.id || pending.frame !== args.frame || pending.request.requestId !== args.requestId || pending.request.file !== join(dirname(file), `${args.requestId}.png`))
    throw new Error('shot_image_request_mismatch: the handoff belongs to another frame');
  if (pending.requireInputReport || args.usedReferenceImages !== undefined) {
    const used = args.usedReferenceImages;
    if (!used || used.length !== pending.request.inputs.length || used.some((file, index) => file !== pending.request.inputs[index] && (!isAbsolute(file) || canonicalPath(file) !== canonicalPath(pending.request.inputs[index]))))
      throw new Error('shot_image_reference_mismatch: report the exact ordered paths attached to the host image call in usedReferenceImages');
  }
  const paid = readImageState(pending.request.episode,guards)?.jobs[args.requestId];
  if (paid?.apiApproval && (paid.status !== 'completed' || paid.output?.sha256 !== readImageMetadata(pending.request.file).sha256))
    throw new Error('shot_image_api_unverified: inspect the paid receipt before adoption');
  const result = recordShotImage(args,pending.request,expectedSha256,guards);
  if (!result.written) return result;
  writeFileSync(file, JSON.stringify({ ...pending, usedReferenceImages: args.usedReferenceImages, completed: true }, null, 2) + '\n');
  return result;
}

/**
 * The composition check after generation: the picture against the set guide it was made from, an overlay beside it
 * (images/<request>.composition.png), where each guide figure is outlined in its colour to check the people against, and
 * a warning below the guide module's threshold. It reports and never refuses.
 */
function guideCheck(boardDir: string, file: string, frame: Record<string, unknown>, id: string): { check?: Record<string, unknown>; findings: Finding[] } {
  const start = frame.start as { path?: string; sha256?: string } | undefined, mask = (frame.masks as { start?: string } | undefined)?.start;
  if (!start?.path) return { findings: [] };
  const overlay = relative(boardDir, file).replace(/\.[^./]+$/, '') + '.composition.png';
  try {
    const r = locationGuide().compare(file, resolve(boardDir, start.path), { ...(mask ? { mask: resolve(boardDir, mask) } : {}),
      people: (frame.people as { id: string; color: string }[] | undefined) ?? [], overlay: resolve(boardDir, overlay) });
    const check = { score: r.score, recall: r.recall, chance: r.chance, metric: r.metric, overlay, guideSha256: start.sha256,
      imageSha256: createHash('sha256').update(readFileSync(file)).digest('hex') };
    const findings: Finding[] = [];
    if (r.score !== null && r.score < r.warnBelow) findings.push({ level: 'warn', code: 'composition_off_guide', where: id,
      what: `composition_off_guide: the picture keeps ${r.score} of the set guide's layout (warning under ${r.warnBelow}); compare ${overlay} and remake it if the camera or the room moved` });
    if (r.aspect.mismatch) findings.push({ level: 'warn', where: id, what: 'the picture and the set guide differ in aspect, so the composition check stretched one onto the other' });
    return { check, findings };
  } catch (error) {
    return { findings: [{ level: 'warn', code: 'composition_check_unavailable', where: id, what: `composition_check_unavailable: ${(error as Error).message}` }] };
  }
}

function verifyStagedInputs(win:Board,card:Shot,dir:string,request:ShotImageRequest) {
  const preview=stagedPreview(card);
  if (!preview) return; // requireStoryboardPreviz checks scene eligibility, including cleared previews.
  const frame=request.stagedFrame ?? (/-end-v\d+$/.test(request.requestId) || request.sceneImageRole==='scene_end' ? 'end' : 'start');
  const key=stagedPictureKey(card,frame,request.guideFrame), guide=stagedGuide(preview,key);
  const sources=request.args.sources as {role:string;value:string}[]|undefined;
  const slot=request.editSource && sources?.[0]?.role==='target' ? 1 : 0;
  const file=request.inputs[slot];
  if (!guide || file!==resolve(dir,guide.path) || request.inputHashes?.[file]!==guide.sha256 ||
      sources && sources[slot]?.value!==file || request.args.imagePath && request.args.imagePath!==file ||
      Array.isArray(request.args.referenceImages) && request.args.referenceImages[0]!==file)
    throw Error('shot_image_guide_required: restore the current Blender guide for '+card.id+' '+key);
  if (request.editSource) {
    const hash=(file:string)=>request.inputHashes?.[resolve(dir,file)] ?? '';
    const gap = slot && (sources?.[0]?.value!==request.inputs[0] || !hash(request.inputs[0])) ? 'it is not the first input of this request' :
      stagedPictureGap(win,card,key,hash(request.editSource),hash,false,Boolean(request.relight));
    if (gap) throw Error('staged_picture_required: edit the current finished picture for '+card.id+' '+key+'. '+
      relative(dir,resolve(dir,request.editSource))+' cannot be the edit target because '+gap+'. Restore the adopted file, or draw this slot again from the current guide.');
  }
  return {guide,key};
}

/** Use the same asset selection check before charging and before adopting a shot. */
export function verifyShotImageInputs(path:string, id:string, request:ShotImageRequest, win = readOutline(path).win, collecting = false, guards?:Record<string,string|null>) {
  const file = scenesPath(path);
  return explained(dirname(file),()=>win,id,()=>checkShotImageInputs(path,id,request,win,collecting,guards),ids=>requirePromptHandoff(timingEpisode(file),win,ids));
}

function checkShotImageInputs(path:string, id:string, request:ShotImageRequest, win:Board, collecting:boolean, guards?:Record<string,string|null>) {
  if (request.sourceBasis && request.sourceBasis !== shotImageSourceBasis(path, id, request, win))
    throw new Error('shot_image_request_stale: the shot or asset plan changed after generation was requested; keep the output and plan a new request');
  for (const [file, hash] of Object.entries(request.inputHashes ?? {})) {
    if (!existsSync(file) || createHash('sha256').update(readFileSync(file)).digest('hex') !== hash)
      throw new Error('shot_image_input_changed: a reference changed after generation was requested');
  }
  const card = (win.SCENES ?? []).find(c => c.id === id);
  if (card) {
    locationContract().requireStoryboardPreviz(win,dirname(scenesPath(path)),card.scene,card.id);
    const staged=verifyStagedInputs(win,card,dirname(scenesPath(path)),request);
    requireAssets(win,dirname(scenesPath(path)),[id]);
    requireDirection(win, [card]);
    const episode = workflowEpisode(dirname(scenesPath(path)));
    if (episode) {
      if (card.scene === undefined) throw new Error('camera_review_scene_missing: place shot ' + id + ' in a scene');
      requireSceneCameraReviews(episode, win, [card.scene], guards, collecting && !!request.sourceBasis,card.id);
    }
    return staged;
  }
}

/** Record only a decoded output whose planned inputs still match the board. */
export function recordShotImage(args: z.infer<typeof shotImageSchema>, request: ShotImageRequest, expectedSha256?:string, guards:Record<string,string|null> = {}): ApplyResult {
  if (!existsSync(request.file)) throw new Error('shot_image_output_missing: generate and save the requested output before completing');
  const output = verifyImageFile(request.file);
  checkImageResolution(request.args,output);
  const { win, st, sha256 } = readOutline(args.path);
  if (expectedSha256 && expectedSha256 !== sha256) throw Error('head_moved: inspect the board before adopting pending pictures');
  const staged=verifyShotImageInputs(args.path,args.id,request,win,true,guards);
  Object.assign(guards,request.inputHashes,{[request.file]:output.sha256});
  const shots = (win.SCENES ?? []).slice();
  const index = shotIndex(shots, args.id, 'shot_image');
  const visual = { ...(shots[index].visual ?? {}) } as Record<string, unknown>;
  const rel = relative(dirname(scenesPath(args.path)), request.file);
  const frames: Record<string, unknown> = { ...(visual.frames as object | undefined), [args.frame]: rel };
  const notes: Finding[] = [...request.warnings];
  const edited: ImageEdit | undefined = request.edit && { shotId: args.id, at: new Date().toISOString(), ...request.edit,
    from: { path: relative(dirname(scenesPath(args.path)), request.edit.from), sha256: request.inputHashes?.[request.edit.from] ?? '' }, to: { path: rel, sha256: output.sha256 } };
  if (request.proportionBaselines?.length) {
    const channelRoot = basename(dirname(request.episode)) === 'episodes' ? dirname(dirname(request.episode)) : undefined;
    const existingReview = readProportionReview(request.episode, output.sha256)
      ?? (channelRoot ? readProportionReview(channelRoot, output.sha256) : null);
    if (!existingReview?.promotionAllowed) {
      notes.push({
        level: 'warn',
        code: 'proportion_review_pending',
        where: args.id,
        what: `proportion_review_pending: run character_proportion action:"review" on ${rel} (sha256 ${output.sha256.slice(0, 12)}) against approved baseline(s) ${request.proportionBaselines.map(b => `${b.id}@${b.version}`).join(', ')} before promoting to video`,
      });
    }
  }
  if (request.outfitFrames?.length && !readProportionReview(request.episode, output.sha256)?.promotionAllowed)
    notes.push({ level: 'warn', code: 'outfit_review_pending', where: args.id,
      what: `outfit_review_pending: compare ${rel} with the approved outfit of ${request.outfitFrames.map(row => row.characterId).join(', ')} and check every other visible person for added clothing: character_proportion action:"review" with target.shotId ${args.id} and outfitObservations` });
  // A staged shot already owns this location. Duplicating it changes the reviewed direction.
  const bound = shots[index].shot?.location as {id?:string; staging?:unknown} | undefined;
  const inherited = request.sceneImageRole && bound?.staging && bound.id === request.location && !shots[index].visual?.locationId;
  const staging = request.location && !inherited ? { locationId: request.location } : {};
  const preview = stagedPreview(shots[index]);
  if (preview) {
    assertShotOutputOrigin(request.episode,request.file);
    const key = stagedPictureKey(shots[index],request.sceneImageRole === 'scene_end' ? 'end' :
      request.sceneImageRole ? 'start' : args.frame, request.guideFrame);
    if (!staged || staged.key!==key)
      throw new Error('shot_image_guide_required: replan from the current Blender guide');
    const {guide}=staged;
    if ([preview.start,preview.middle,preview.end,...Object.values(preview.waypoints ?? {})].some(g=>g?.sha256===output.sha256))
      throw new Error('shot_image_proxy: save the finished image instead of the Blender reference');
    // A standalone waypoint writes only its guide row. Hash the visual fields
    // that survive that write, including any inherited location on the shot.
    const card = request.guideFrame && !request.sceneImageRole ? shots[index] :
      {...shots[index],visual:{...visual,...staging,
      ...(request.bystanders ? {bystanders:request.bystanders} : {}),
      ...(!request.sceneImageRole && !request.guideFrame && args.frame==='start' ? {props:request.props} : {})}} as Shot;
    if (previewProxyDigests(preview).includes(output.sha256))
      throw Error('staged_picture_required: output matches a Blender guide or lighting study proxy, not a finished picture');
    visual.stagedPictures = {...(visual.stagedPictures as object),[key]:{shotId:args.id,guide:guide.sha256,
      fingerprint:preview.fingerprint,image:output.sha256,basis:stagedPictureBasis(card,win,key),
      nonLightingBasis:stagedPictureBasisWithoutLighting(card,win,key)}};
    shots[index] = {...shots[index],visual};
  }
  if (request.guideFrame) {
    const guideFrames = shots[index].visual?.guideFrames?.slice();
    const target = request.guideFrame - 1;
    if (!guideFrames?.[target]) throw new Error('shot_image_guide_missing: guide row no longer exists');
    const row = guideFrames[target];
    guideFrames[target] = {...row, path:rel, ...(shots[index].moments || row.imageDirection ? {
      sha256:verifyImageFile(request.file).sha256, basis:guideImageBasis(shots[index],row,win)} : {})};
    visual.guideFrames = guideFrames;
    shots[index] = {...shots[index], visual:{...shots[index].visual, guideFrames}};
    if (!request.sceneImageRole) {
      const result = applyShotPromptEdits(args.path,sha256,win,st,shots,request.boardRevision,args.id,guards,edited);
      return {...result, findings:[...result.findings,...notes]};
    }
  }
  if (request.sceneImageRole) {
    const owner = st.scenes.find(scene => scene.no === request.sceneNo);
    if (!owner || shots[index].scene !== owner.no) throw new Error('scene_image_scope: image owner changed');
    const cardBefore = (win.SCENES ?? [])[index];
    const sceneOpeningBefore = owner.frames?.start;
    const guide = cardBefore.visual?.guideFrames?.find(row => row.triggers.includes('opening') || row.cameraAnchor === 'start');
    const first = shots.find(card => card.scene === owner.no && !['broll','outro'].includes(card.type));
    const take = first === shots[index] ? owner : owner.parts?.find(part => part.from === args.id);
    const sharedGuide = request.sceneImageRole === 'shot_reference' && guide &&
      (request.guideFrame || take?.frames?.start && take.frames.start === (cardBefore.referenceImage || guide.path));
    if (sharedGuide) {
      if (take && !shotVideo().isShotVideo(win)) take.frames = {...take.frames,start:rel};
      const timeline = shots[index].timeline;
      if (timeline?.images) shots[index] = {...shots[index], timeline:{...timeline,
        images:timeline.images.map(pin => pin.role === 'start' && pin.frame === timeline.startFrame ? {...pin,path:rel} : pin)}};
    }
    if (request.sceneImageRole === 'shot_reference') {
      // On a shot-video board this picture is the shot's one start image: keep the staged frame it was painted over
      // and how well it kept that frame, as a start image of any other card does.
      const painted = request.locationFrame && shotVideo().isShotVideo(win) ? guideCheck(dirname(scenesPath(args.path)), request.file, request.locationFrame, args.id) : undefined;
      if (painted) notes.push(...painted.findings);
      shots[index] = {...shots[index], referenceImage:rel, visual:{...visual, ...staging, ...(request.props.length ? {props:request.props} : {}), ...(request.bystanders ? {bystanders:request.bystanders} : {}),
        ...(painted ? {locationFrame:painted.check ? {...request.locationFrame, check:painted.check} : request.locationFrame} : {})}};
    } else {
      const opening = request.sceneImageRole === 'scene_start';
      const sharedOpening = opening && !!owner.frames?.start && shots[index].referenceImage === owner.frames.start;
      owner.frames = {...owner.frames, [opening ? 'start' : 'end']:rel};
      if (opening && owner.videoDirection) owner.videoOpeningSha256 = createHash('sha256').update(readFileSync(request.file)).digest('hex');
      if (opening && (sharedOpening || request.location || request.bystanders))
        shots[index] = {...shots[index], ...(sharedOpening ? {referenceImage:rel} : {}),
          visual:{...visual,...staging,...(request.bystanders ? {bystanders:request.bystanders} : {})}};
    }
    const card = shots[index];
    const guides = card.visual?.guideFrames;
    if (guides?.length && request.sceneImageRole !== 'scene_end' && (!card.referenceImage || card.referenceImage === rel)) {
      const opening = guides.findIndex(row => row.triggers.includes('opening') || row.cameraAnchor === 'start');
      if (opening >= 0) shots[index] = {...card, visual:{...card.visual,
        guideFrames:guides.map((row,i) => i === opening ? {...row,path:rel,...(card.moments?.length || row.imageDirection ? {
          sha256:verifyImageFile(request.file).sha256, basis:guideImageBasis(card,row,win)} : {})} : row)}};
    }
    if (request.pictureOpening !== undefined && request.sceneImageRole !== 'scene_end') {
      const card = shots[index];
      // An action card always records the basis its picture was made from, so a later phase change shows as stale.
      const phase = actionExchanges().phaseOf(owner, card), prior = card.pictureSources?.[request.sceneImageRole];
      const edited = request.sceneImageRole === 'scene_start' ? sceneOpeningBefore : cardBefore.referenceImage;
      const current = () => startImageBasis(card,win.FORMAT,sceneImageDirection(win,card),win);
      const basis = args.editExisting && !args.reframe && !request.relight ? (phase && prior?.image !== edited ? current() : prior?.basis) :
        (win.STORY as {shotBoundaryVersion?:number})?.shotBoundaryVersion === 1 || phase || request.relight ? current() : undefined;
      const pin = {image:rel,opening:request.pictureOpening,...(basis ? {basis} : {})};
      const pictureSources = {...card.pictureSources, [request.sceneImageRole]:pin};
      if (request.sceneImageRole === 'scene_start' && card.referenceImage === rel) pictureSources.shot_reference = pin;
      if (sharedGuide && take === owner) pictureSources.scene_start = pin;
      shots[index] = {...card, pictureSources};
    }
    const result = applyShotPromptEdits(args.path,sha256,win,st,shots,request.boardRevision,args.id,guards,edited);
    return { ...result, findings: [...result.findings, ...notes] };
  }
  if (args.frame === 'start') {
    // An edit inherits the source's basis, so a colour correction cannot certify an old crop.
    if (request.startBasis) frames.startBasis = request.startBasis; else delete frames.startBasis;
    frames.startPromptSha256 = createHash('sha256').update(request.prompt).digest('hex');
    const videoRefs = ((visual.references ?? []) as ImageRef[]).filter(ref => ref.use === 'video' || ref.use === 'both');
    const references = [...request.refs.filter(ref => !videoRefs.some(kept => kept.id === ref.id)), ...videoRefs];
    Object.assign(visual, { bg: rel, bgPrompt: request.prompt, references, props: request.props, ...(request.bystanders ? {bystanders:request.bystanders} : {}),
      ...(request.location ? { locationId: request.location } : {}) });
    // The set render the start image was composed from: its camera, inputs and fingerprint, and how well the picture kept it.
    if (request.locationFrame) {
      const checked = guideCheck(dirname(scenesPath(args.path)), request.file, request.locationFrame, args.id);
      visual.locationFrame = checked.check ? { ...request.locationFrame, check: checked.check } : request.locationFrame;
      notes.push(...checked.findings);
    } else delete visual.locationFrame;
    // An end image is edited from its start image, so a new start takes the old end off the shot; the file stays in images/.
    if (typeof frames.end === 'string') {
      notes.push({ level: 'warn', where: args.id, what: `the end image ${frames.end} was made from the previous start image and is off the shot — remake it with shot_image frame:"end"` });
      delete frames.end;
      delete frames.endProps;
      delete visual.endPrompt;
    }
  } else {
    visual.endPrompt = request.prompt;
    frames.endProps = request.props;
  }
  visual.frames = frames;
  shots[index] = { ...shots[index], visual } as Shot;
  const result = applyShotPromptEdits(args.path,sha256,win,st,shots,request.boardRevision,args.id,guards,edited);
  return { ...result, findings: [...result.findings, ...notes] };
}

// Explicit edits to shot action and inspected opening positions.
function applyShotPromptEdits(path: string, sha256: string, win: Board, structure: Structure, shots: Shot[], revision: string|undefined, id:string, guards:Record<string,string|null>, imageEdit?: ImageEdit) {
  const handoff = requirePromptHandoff(timingEpisode(scenesPath(path)), win, [id]);
  if (handoff.tracked) requireReviewedBoard(revision, handoff.boardRevision);
  return writeOutline(path, sha256, win, structure, shots, undefined, undefined, undefined, undefined, undefined, revision, {id,guards,imageEdit});
}

export const shotPromptSchema = z.object({
  expectedBoardRevision: reviewedBoardSchema,
  path: outlinePath,
  id: shotIdSchema,
  start: nonEmpty.optional().describe('The opening picture before the action, in English: where each person is, which way they face, their hands and what they hold'),
  backgroundAction: backgroundAction.nullable().optional(),
  visibleText: visibleTextSchema.nullable().optional(),
  action: nonEmpty.describe('What happens in the shot, in English: the subjects\' movement from the opening picture'),
  motion: z.object({
    subject: nonEmpty, visibleChange: nonEmpty,
    beats: z.array(z.object({state:nonEmpty, at:z.number().finite().nonnegative().optional()}).strict()).min(2),
  }).strict().nullable().optional().describe('Pass null to clear the old subject movement. Otherwise replace the subject action and its ordered visible states. On H3 omit seconds. The final state supplies the shot ending.'),
  end: nonEmpty.optional().describe('The closing picture, in English'),
  sound: nonEmpty.optional().describe('Ambient sound and effects, in English; the shot\'s lines come from shot_dialogue. "no music" is added unless it names music'),
  openingPositions: openingPositionsSchema.optional(),
  speakerBindings: z.array(speakerBindingSchema).max(2).optional()
    .describe('MSR speakers as seen in the start image, e.g. [{speaker:"hero",screenPosition:"left",description:"the man in black armor"}]; viewer coordinates, never reference order'),
}).strict();

/** Compatibility writer for action, closing state, sound and inspected cast positions. */
function checkShotOpening(card:Shot, start:string) {
  if (card.moments?.length && start.trim() !== card.moments[0].visible.trim())
    throw new Error('shot_opening_conflict: change the opening moment and its guide together on ' + card.id + ' before updating the opening picture.');
}

export function writeShotPrompt(args: z.infer<typeof shotPromptSchema>): ApplyResult {
  const { win, st, sha256 } = readOutline(args.path);
  const handoff = readAuthoringStatus(timingEpisode(scenesPath(args.path)), win);
  if (handoff.tracked && handoff.stage === 'story' && !handoff.revising)
    throw new Error('authoring_out_of_order: complete the story before directing shot actions');
  if (handoff.tracked && handoff.stage === 'prompts') requireReviewedBoard(args.expectedBoardRevision, handoff.boardRevision);
  const shots = (win.SCENES ?? []).slice();
  const index = shotIndex(shots, args.id, 'shot_prompt');
  const shot = shots[index], plan = (shot.shot ?? {}) as Record<string, unknown>, visual = (shot.visual ?? {}) as Record<string, unknown>;
  const mode = (plan.render as { mode?: string } | undefined)?.mode;
  if (mode !== 'generated_video') throw new Error(`shot_prompt: ${args.id} is a ${mode ?? 'unrouted'} cut; this writer takes the action of a generated_video shot`);
  if (shotComposition().composed(win) && args.start) checkShotOpening(shot,args.start);
  const frames = (visual.frames ?? {}) as { mode?: string; endState?:string }, msr = frames.mode === 'reference';
  if (args.openingPositions) {
    const ids = new Set(args.openingPositions.map(row => row.character));
    if (ids.size !== args.openingPositions.length) throw new Error('openingPositions: list each character once');
    const visible = [...(contract().castOf(shot) ?? []), ...bystandersOf(shot)];
    for (const id of visible) if (!ids.has(id)) throw new Error('openingPositions: missing opening position for ' + id);
    if (visible.length && args.openingPositions.some(row => !visible.includes(row.character)))
      throw new Error('openingPositions: use the character IDs assigned to this shot');
  }
  const speakerBindings = args.speakerBindings ?? [];
  if (new Set(speakerBindings.map(binding => binding.speaker)).size !== speakerBindings.length ||
      new Set(speakerBindings.map(binding => binding.screenPosition)).size !== speakerBindings.length)
    throw new Error('video_speaker_binding_invalid: use one distinct screen position per speaker');
  for (const binding of speakerBindings) {
    if (!castRegistry(args.path, win).ids.has(binding.speaker) || !contract().castOf(shot)?.includes(binding.speaker) || nonEnglishOutsideQuotes(binding.description))
      throw new Error('video_speaker_binding_invalid: bind visible cast members with English appearance descriptions');
  }
  const background = args.backgroundAction;
  const shotPlan = {...plan};
  if (background === null) delete shotPlan.backgroundAction;
  else if (background) shotPlan.backgroundAction = backgroundAction.parse(background);
  if (args.visibleText === null) delete shotPlan.visibleText;
  else if (args.visibleText) shotPlan.visibleText = args.visibleText;
  const motion = args.motion;
  const cuesToWrite = [args.start,args.action,args.end,args.sound,background && background.mode !== 'absent' ? background.cue : undefined,motion?.subject,motion?.visibleChange,...(motion?.beats.map(beat=>beat.state) ?? [])];
  if (msr && cuesToWrite.some(value => value && (shot.narration ?? []).some(line => line.tts && value.includes(line.tts))))
    throw new Error('video_dialogue_embedded: write only action and sound here; shot_dialogue owns the spoken words');
  const cues = shot.sound?.effects;
  if (Array.isArray(cues) && args.sound && cues.some(e => e?.audience && e.description &&
    args.sound!.toLowerCase().includes(String(e.description).toLowerCase())))
    throw new Error('audience_delivery_conflict: write this cue in post and keep shot_prompt.sound diegetic');
  for (const cue of cuesToWrite) if (cue && nonEnglishOutsideQuotes(cue))
    throw new Error('video_prompt_language: write the opening state, visible action, closing state and sound in English');
  const prior = (visual.video ?? {}) as Record<string,unknown>;
  const start = contract().shotImage(win, shot);
  if ((args.openingPositions || speakerBindings.length) && !start) throw new Error('video_speaker_binding_required: inspect the shot opening before binding speaker positions');
  const hash = (args.openingPositions || speakerBindings.length) && start
    ? createHash('sha256').update(readFileSync(resolve(dirname(scenesPath(args.path)), start))).digest('hex') : undefined;
  const video = {...prior};
  if (args.openingPositions) Object.assign(video,{openingPositions:args.openingPositions, openingImageSha256:hash});
  if (args.speakerBindings) Object.assign(video,{speakerBindings, speakerBindingImageSha256:hash});
  const end = args.end ?? motion?.beats.at(-1)?.state;
  const design: Record<string,unknown> = {...plan.videoDesign as Record<string,unknown>, ...(args.start ? {before:args.start} : {}), ...(end ? {after:end} : {})};
  const nextFrames = {...frames};
  if (motion === null) {
    const previous = design.motion as {kind?:string; beats?:{state:string}[]} | undefined;
    const last = previous?.kind === 'subject_action' ? previous.beats?.at(-1)?.state : undefined;
    delete design.motion;
    if (!end && last && design.after === last) delete design.after;
    if (!end && last && nextFrames.endState === last) delete nextFrames.endState;
  }
  if (end && frames.mode === 'first_last') nextFrames.endState = end;
  if (motion) {
    const { subjectBeatErrors } = loadFromHere(join(REFERENCES_DIR, 'production-mode.js'));
    const untimed = motion.beats.every(beat => beat.at === undefined);
    const errors = subjectBeatErrors(motion.beats, end, shot.duration, untimed);
    if (errors.length) throw new Error('shot_motion_invalid: ' + errors.join('. '));
    design.motion = { ...motion, kind: 'subject_action' };
  }
  // Timed boards own their action in the timeline. Retain existing aliases for older readers.
  if (!shot.timeline || design.action !== undefined) design.action = args.action;
  shots[index] = {...shot, ...(shot.timeline ? {timeline:{...shot.timeline,action:args.action,...(args.openingPositions ? {openingPositions:args.openingPositions} : {})}} : {}),
    shot:{...shotPlan,videoDesign:design}, visual:{...visual,...(visual.action !== undefined ? {action:args.action} : {}),
      ...(visual.frames && (motion === null || end && frames.mode === 'first_last') ? {frames:nextFrames} : {}),...(Object.keys(video).length ? {video} : {})},
    ...(args.sound ? {sound:{...shot.sound, diegetic:args.sound}} : {})} as Shot;
  // The scene opening and its first shot can describe the same inspected frame. Later
  // shot positions remain local; a scene's reference numbers belong to its own cast list.
  // A shot-video scene has no opening of its own: each shot's positions stay on its card.
  let structure = st;
  const members = (win.SCENES || []).filter(card => card.scene === shot.scene);
  const owner = st.scenes.find(scene => scene.no === shot.scene);
  const positions = args.openingPositions;
  if (positions && !shotVideo().isShotVideo(win) && members[0] === shot && owner?.videoDirection?.openingPositions && (!owner.frames?.start || owner.frames.start === start)) {
    const revised = members.length === 1 ? positions : owner.videoDirection.openingPositions.map(row => {
      const local = positions.find(person => person.character === row.character);
      return local ? {...row,position:local.position} : row;
    });
    structure = {...st,scenes:st.scenes.map(scene => scene === owner ? {...owner,videoDirection:{...owner.videoDirection!,openingPositions:revised}} : scene)};
  }
  return writeOutline(args.path,sha256,win,structure,shots,undefined,undefined,undefined,undefined,undefined,args.expectedBoardRevision);
}

// ── Check ───────────────────────────────────────────────────────

export interface CheckResult {
  file: string;
  format: string;
  shots: number;
  draft: boolean;
  structure: Finding[];
  contract: Finding[];
  violations: number;
  warnings: number;
  deferred: number;
}

export interface ScenarioCheckResult {
  knowledge?:Record<string,unknown>;
  pacing?:Record<string,unknown>;
  files: string[];
  violations: number;
  warnings: number;
  findings: Array<{ level: 'bad' | 'warn'; code?: string; where: string; what: string }>;
  synopses?: Array<{ direction: string; text: string; primaryHookType: string; hookFactors?: string[] }>;
  hookPractices?: Record<string, HookPractice[]>;
  reviewPackets?: Record<string, {revision:string; audienceText:string}>;
  returnCoverage?: Record<string,unknown>;
  promiseCoverage?: Record<string,unknown>;
  handoffs?: Record<string, {revision:string; presentation:string; document:string}>;
}

const scenarioCheckResultSchema = z.object({
  knowledge:z.record(z.unknown()).optional(),
  pacing:z.record(z.unknown()).optional(),
  returnCoverage: z.record(z.unknown()).optional(),
  promiseCoverage: z.record(z.unknown()).optional(),
  files: z.array(z.string()),
  violations: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative(),
  findings: z.array(z.object({
    level: z.enum(['bad', 'warn']),
    code: z.string().optional(),
    where: z.string(),
    what: z.string(),
  })),
});

/** scenario_check — run check-scenario.js and preserve its JSON contract. Exit 1 is a
 * valid result with P0 findings; exit 3 is an invalid target and becomes a tool error. */
export function checkScenario(
  args: z.infer<typeof scenarioCheckSchema>,
  checkFile = CHECK_SCENARIO_FILE,
): ScenarioCheckResult | {audienceText: string} {
  if ('storyStages' in args) {
    const {storyStageFindings} = loadFromHere(join(PLUGIN_ROOT,'skills/_shared/episode-authoring/synopsis-plan.js'));
    const findings = storyStageFindings(args.storyStages);
    return {files:[], violations:findings.length, warnings:0, findings};
  }
  if ('synopsesPath' in args) {
    const saved = JSON.parse(readFileSync(args.synopsesPath, 'utf8'));
    const request = Array.isArray(saved) ? {synopses: saved} : Object.hasOwn(Object(saved), 'synopses') ? saved : {synopses: [saved]};
    return checkScenario(scenarioCheckSchema.parse({...request, ...(args.format && {format: args.format})}));
  }
  if ('synopses' in args) return hookContract().checkSynopses(args.synopses, args.format);
  if ('pacingTiming' in args) {
    const scenes = join(dirname(args.path),'scenes.js');
    const board = existsSync(scenes) ? readBoard(scenes).win : undefined;
    const source = readFileSync(args.path,'utf8');
    const pacing = loadFromHere(join(REFERENCES_DIR,'story-pacing.js')).pacingReport(source,
      {dir:dirname(args.path),board:board?.SCENES?.length ? board : undefined,measurement:args.pacingTiming,reading:args.pacingTiming.pacingRead});
    if (!pacing) throw new Error('pacing_measurement: expected one scenario with a pacing plan');
    const knowledge = loadFromHere(join(REFERENCES_DIR,'story-knowledge.js')).knowledgeReport(source,
      {directory:dirname(args.path),board:board?.SCENES?.length ? board : undefined,authoring:true});
    const findings:ScenarioCheckResult['findings'] = [...pacing.findings,...(knowledge?.findings ?? [])];
    return {files:[args.path],pacing,...(knowledge && {knowledge}),findings,violations:findings.filter(f=>f.level==='bad').length,
      warnings:findings.filter(f=>f.level==='warn').length};
  }
  const prefix = 'throughEvent' in args;
  const flags = prefix ? ['--text', '--through=' + args.throughEvent] : ['--json', ...(args.authoring ? ['--authoring'] : [])];
  let raw = '';
  try {
    raw = execFileSync(process.execPath, [checkFile, args.path, ...flags], {
      encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string; message: string };
    raw = err.stdout || '';
    if (prefix || err.status !== 1 || !raw.trim()) {
      throw new Error(`check-scenario.js failed: ${(err.stderr || err.message).trim()}`);
    }
  }
  if (prefix) return {audienceText: raw.trimEnd()};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error(`check-scenario.js returned no JSON: ${raw.slice(0, 400)}`); }
  return scenarioCheckResultSchema.parse(parsed);
}

/** storyboard_check — the structure rules here plus the full scenes.js contract from check-scenes.js. */
export function checkStoryboard(args: z.infer<typeof storyboardCheckSchema>): CheckResult {
  const { file, win } = readBoard(args.path);
  const seen = new Set<string>();
  const {joinContext,notice}=joinReview(sceneTimingContext(win, timingEpisode(file)));
  const timings=joinContext.rows;
  const structure = contract().guidedCheck(win, { draft: args.draft, sceneTimings: timings, joinContext }).concat(notice('board'),timings.flatMap(row => row.finding ? [row.finding] : []), validateShots(win.SCENES ?? []), hookContract().checkBoardHook(win, dirname(file))).filter(f => {
    const key = f.level + '\0' + f.where + '\0' + f.what;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  for (const row of assetCoverage(win,dirname(file)).reports) for (const what of row.issues)
    structure.push({level:args.draft?'warn':'bad',code:'asset_coverage_required',where:row.id,what});
  for (const shot of missingDirections(win,win.SCENES ?? []))
    structure.push({level:args.draft?'warn':'bad',where:String(shot.id),code:'viewer_intent_required',what:intentMessage});
  // One sentence standing as the same reason on several shots is a copy, whatever field it sits in.
  for (const copy of shotDirection().copiedReasons(win.SCENES ?? []))
    structure.push({ level: 'warn', where: 'reasons', what: `the same ${copy.field} stands on ${copy.shots.length} shots (${copy.shots.join(', ')}): "${copy.text.slice(0, 80)}"` });
  const {pacing,knowledge} = episodePerformance(dirname(file),win);
  for (const f of [...(pacing?.findings ?? []),...(knowledge?.findings ?? [])]) structure.push(args.draft ? {...f,level:'warn'} : f);
  const edits = contract().sceneEditFindings(contract().sceneEditReview(win, undefined, placedJoinAudio(win,dirname(file))));
  structure.push(...edits.map(f => args.draft ? {...f, level:'warn' as const} : f));
  const argv = [CHECK_SCENES_FILE, file, '--json'];
  if (args.draft) argv.push('--draft');
  let raw = '';
  try {
    raw = execFileSync(process.execPath, argv, { encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; message: string };
    raw = err.stdout || '';
    if (!raw.trim()) throw new Error(`check-scenes.js failed: ${(err.stderr || err.message).trim()}`);
  }
  let parsed: { format?: string; findings?: Finding[] } = {};
  try { parsed = JSON.parse(raw) as typeof parsed; } catch { throw new Error(`check-scenes.js returned no JSON: ${raw.slice(0, 400)}`); }
  // check-scenes.js already runs the structure rules; keep them in their own list and drop the duplicates.
  const dup = new Set(structure.map((f) => f.level + '\0' + f.where + '\0' + f.what));
  const rest = (parsed.findings ?? []).filter((f) => !dup.has(f.level + '\0' + f.where + '\0' + f.what));
  const all = structure.concat(rest);
  return {
    file, format: parsed.format ?? String(win.FORMAT ?? 'shorts-9x16'), shots: (win.SCENES ?? []).length, draft: args.draft,
    structure, contract: rest,
    violations: all.filter((f) => f.level === 'bad').length,
    warnings: all.filter((f) => f.level === 'warn').length,
    deferred: all.filter((f) => f.level === 'later').length,
  };
}

// ── Rendering for the tool results ──────────────────────────────

/** "1–3, 7, 9–12": shot numbers as ranges. */
function shotRanges(numbers: number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b), parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i]}–${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return parts.join(', ');
}

export function renderFindings(findings: Finding[]): string {
  if (!findings.length) return '  (none)';
  const mark = { bad: '!', warn: '·', later: '…' } as const;
  // The same sentence on several shots is one finding about the board: it prints once with its shots.
  const rows: Array<Finding & { shots: number[]; ids: string[] }> = [], grouped = new Map<string, Finding & { shots: number[]; ids: string[] }>();
  for (const f of findings) {
    const shot = /^shot (\d+)$/.exec(f.where), id = /^s\d+$/.test(f.where), key = f.level + '\0' + f.what;
    const row = shot || id ? grouped.get(key) : undefined;
    if (row) { if (shot) row.shots.push(Number(shot[1])); else row.ids.push(f.where); continue; }
    const next = { ...f, shots: shot ? [Number(shot[1])] : [], ids: id ? [f.where] : [] };
    rows.push(next);
    if (shot || id) grouped.set(key, next);
  }
  const where = (r: (typeof rows)[number]) => r.shots.length + r.ids.length < 2 ? r.where
    : [r.shots.length ? `shots ${shotRanges(r.shots)}` : '', r.ids.length > 4 ? `${r.ids.slice(0, 3).join(', ')} +${r.ids.length - 3} more` : r.ids.join(', ')].filter(Boolean).join(', ');
  return rows.map(r => {
    // A shot-video board's finding carries no ceiling: a merged scene there is still one call per shot.
    const limit = r.code === 'scene_boundary_review' && 'maxSeconds' in r ? ' Shared model ceiling: ' + (r.maxSeconds == null ? 'unknown' : r.maxSeconds + 's') + '.' : '';
    return `  ${mark[r.level]} ${where(r).padEnd(12)} ${r.what}${limit}`;
  }).join('\n');
}

/** What a raise to shot video moved, scene by scene, and what it left for the author. */
function renderShotVideoRaise(report: NonNullable<ApplyResult['shotVideoRaise']>): string[] {
  const total = (pick: (row: typeof report[number]) => number) => report.reduce((sum, row) => sum + pick(row), 0);
  const seconds = (value: number) => Math.round(value * 10) / 10;
  return [`Raised to one model call per shot — ${total(row => row.shots)} shots from ${total(row => row.calls)} calls. The calls ran ${seconds(total(row => row.secondsBefore))} s; the shots' lines and stated lengths come to ${seconds(total(row => row.secondsAfter))} s, and each take is at least the model's shortest clip:`,
    ...report.flatMap(row => [
      `  scene ${row.no}: ${row.shots} shots from ${row.calls} calls · ${row.moves} moves and ${row.holds} holds moved to their shots · ${row.statesPlaced} states placed · ${seconds(row.secondsBefore)} s → ${seconds(row.secondsAfter)} s`,
      ...(row.undecided.length ? ['    no camera work yet (undecided): ' + row.undecided.join(', ')] : []),
      ...(row.unlengthed.length ? ['    shared a call\'s length, which is not divided: each call follows its shot (unlengthed): ' + row.unlengthed.join(', ')] : []),
      ...(row.unstated.length ? ['    missing a state (unstated): ' + row.unstated.join(', ')] : []),
      ...row.statesNotCarried.map(item => `    not carried, ${item.shot} states its own ${item.state} (statesNotCarried): ${item.text}`),
      ...row.soundsNotCarried.map(item => `    not carried, the sound of a call that ${item.shots.join(', ')} shared (soundsNotCarried): ${item.text}`),
    ])];
}

export function renderApply(r: ApplyResult): string {
  const bad = r.findings.filter((f) => f.level === 'bad');
  const head = r.written
    ? `${r.created ? 'Created' : 'Wrote'} ${r.file}`
    : bad.length ? `NOT written — ${bad.length} violation(s) in ${r.file}` : `Dry run — ${r.file} untouched`;
  // A refusal leads with its reasons. Counts and advice about a board that was not written come after them.
  const refused = !r.written && bad.length > 0;
  const lines = [head, ...(refused ? [renderFindings(bad)] : []), `  ${r.sequences} sequence(s) · ${r.scenes} scene(s) · ${r.shots} shot(s) · ${r.synced} shot label(s) synced from the structure`];
  if (r.boardSha256 !== undefined) {
    const {written,boardSha256,sha256,boardRevision,storyRevision,insertedShotIds} = r;
    lines[0] += ' ' + JSON.stringify({written,boardSha256,sha256,boardRevision,storyRevision,insertedShotIds});
  }
  if (r.approvalDropped && r.written) lines.push('  the stale `// approved:` line was dropped; existing task authorization is unchanged');
  if (r.shotVideoRaise) lines.push(...renderShotVideoRaise(r.shotVideoRaise));
  if (r.lighting?.length) lines.push('Lighting source by shot:', ...r.lighting.map(line => '  ' + line));
  if (r.board?.length && !refused) lines.push('Board as written — counts, not targets (storyboard_read level "direction" lists every shot):', ...r.board.map((line) => '  ' + line));
  if (r.delivery && r.written) lines.push('Scenario delivery notes carried on the board: ' + (r.delivery.noted - r.delivery.open) + ' of ' + r.delivery.noted + '.');
  if (r.deliveryNotes?.length) lines.push('Use these scenario notes for the English acting.direction on each line.',
    ...r.deliveryNotes.map(n => '  ' + n.shot + ' ' + (n.line ?? '') + ' · ' + (n.speaker ?? '') + ' · ' + n.note));
  const rest = refused ? r.findings.filter(f => f.level !== 'bad') : r.findings;
  if (rest.length || !refused) lines.push('Findings:', renderFindings(rest));
  return lines.join('\n');
}

export function renderCheck(r: CheckResult): string {
  const lines = [`scenes.js contract — ${r.format} · ${r.shots} shots${r.draft ? ' · story pass (--draft)' : ''}`,
                 `  ${r.violations} violation(s), ${r.warnings} to look at${r.draft ? `, ${r.deferred} deferred to §4b` : ''}`,
                 'Structure (sequences → scenes → shots):', renderFindings(r.structure),
                 'Shot contract (check-scenes.js):', renderFindings(r.contract)];
  return lines.join('\n');
}
