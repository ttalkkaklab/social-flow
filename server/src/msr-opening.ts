import { createRequire } from 'node:module';
import { z } from 'zod';
import { nonEnglishOutsideQuotes } from './prompt-language.js';

// The refusal is the one message every author reads, so it names the way to keep words the story needs verbatim.
const QUOTED_WORDS = '. Words the picture shows or a character says keep their own language inside quotation marks, e.g. a note reading "…"';
export const openingPositionsSchema = z.array(z.object({
  character: z.string().trim().min(1).describe('Cast ID, or an English character name for a standalone render.'),
  images: z.array(z.number().int().positive()).describe('1-based subject image numbers for this person, including clothing panels. Use [] for a bystander without a reference.'),
  position: z.string().trim().min(1).refine(value => !nonEnglishOutsideQuotes(value), 'Describe the opening position in English' + QUOTED_WORDS)
    .describe('Where the viewer sees this person at the start: side, depth, posture or orientation, and a visible landmark. Describe an off-screen start explicitly.'),
}).strict(), { required_error: 'openingPositions required: inspect the opening image and describe each character and its reference images' }).describe('Required with MSR references. Identify every character in the opening scene, including silent listeners. Use [] only for a character-free scene.');
export type OpeningPosition = z.infer<typeof openingPositionsSchema>[number];

export const sceneText = z.string().trim().min(1).refine(value => !nonEnglishOutsideQuotes(value), 'Write scene direction in English' + QUOTED_WORDS);
const load = createRequire(import.meta.url);
const lightingText = z.string().trim().min(1).superRefine((value, ctx) => {
  if (nonEnglishOutsideQuotes(value))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Write lighting direction in English' + QUOTED_WORDS });
  if (/[{}]/.test(value))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Do not place template placeholders ({...}) inside lighting fields' });
  const bg = load('../../skills/storyboard/references/assemble-bg-prompt.js') as {
    bannedHits(t: string): { match: string; why: string }[];
    negDirectiveHits(t: string): string[];
  };
  const banned = bg.bannedHits(value);
  if (banned.length)
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Banned camera-relative lighting wording "${banned[0].match}": ${banned[0].why}` });
  const negs = bg.negDirectiveHits(value);
  if (negs.length)
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Avoid negative directive "${negs[0]}" in lighting; describe the visible light and shadow positively` });
});
const finiteCoord = z.number().finite();
const motivatedSourceSchema = z.object({
  id: z.string().trim().min(1),
  kind: z.enum(['practical', 'window', 'neon', 'screen', 'sky', 'vehicle', 'fire', 'spill']),
  positionInSet: lightingText,
  worldPosition: z.tuple([finiteCoord, finiteCoord, finiteCoord]).optional().describe('Optional 3D set coordinate [x, y, z] in metres for Blender lighting geometry checks.'),
  colorTemp: lightingText,
  movable: z.boolean().optional(),
}).strict();
export const lightingSpecSchema = z.object({
  ambientBase: lightingText.describe('Baseline scene light and darkness distribution in English.'),
  baseExposure: z.enum(['high_key', 'balanced', 'low_key']).optional().default('balanced'),
  motivatedSources: z.array(motivatedSourceSchema).min(1).refine(
    rows => new Set(rows.map(r => r.id)).size === rows.length,
    'Each motivatedSources entry must have a unique id',
  ),
  arc: z.enum(['steady', 'deepening_contrast', 'closing_in', 'release_open', 'motivated_shift']),
  arcNote: z.string().trim().min(1).optional().describe('Editorial rationale for how lighting tracks the scene emotion curve. Never sent to models.'),
}).strict();
export type SceneLightingSpec = z.infer<typeof lightingSpecSchema>;

const lightingKeyDirectionEnum = z.enum([
  'camera-left', 'camera-right', 'top-practical',
  'rear-left-rim', 'rear-right-rim', 'rear-backlight',
  'under-screen', 'window-side', 'ambient-diffused',
]);
const lightingContrastEnum = z.enum(['flat_neutral', 'natural_soft', 'sculpted_3to1', 'high_contrast_low_key', 'silhouette_rim']);
const lightingFaceEnum = z.enum(['even', 'side_shadow_half', 'front_in_shadow_rim_only', 'motivated_underlit', 'not_applicable']);
const lightingFalloffEnum = z.enum(['match_subject', 'soft_dim', 'dark_suppressed', 'void_isolation']);
const lightingBacklightSchema = z.object({
  sourceId: z.string().trim().min(1),
  target: z.enum(['hair_and_shoulders', 'silhouette_edge', 'rain_and_mist']),
  colorTint: lightingText.optional(),
}).strict();
const lightingEyeSchema = z.object({
  mode: z.enum(['natural', 'pinpoint_catchlight', 'screen_reflection', 'window_reflection', 'suppressed_threat', 'not_applicable']),
  detail: lightingText.optional(),
}).strict();
const lightingPropSchema = z.object({
  propId: z.string().trim().min(1),
  castOn: z.array(z.enum(['eyes', 'face', 'hands', 'table'])).min(1).refine(
    rows => new Set(rows).size === rows.length,
    'List each motivatedLightProp castOn target once',
  ),
  glow: lightingText,
}).strict();
const lightingDarknessEnum = z.enum(['none', 'look_direction', 'behind_subject', 'enclosing_edges']);
const lightingAfterStateSchema = z.object({
  keyDirection: lightingKeyDirectionEnum.optional(),
  contrastLevel: lightingContrastEnum.optional(),
  faceExposure: lightingFaceEnum.optional(),
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum.optional(),
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional(),
}).strict();
const lightingChangeSchema = z.object({
  before: lightingText,
  cue: lightingText.describe('Visible action or sound trigger; state what comes first.'),
  after: lightingText,
  onMomentId: z.string().trim().min(1).optional().describe('Stable moment ID in card.moments where the light shift begins, so guide frames resolve before/after accurately.'),
  afterState: lightingAfterStateSchema.optional().describe('Optional structured physical overrides active after the cue for guide frames, Blender rigs, and carryToNext.'),
}).strict();
const editorialNote = z.string().trim().min(1).optional().describe('Why this lighting serves shot.feel and shot.info. Editorial only; never sent to models.');
const inheritSceneLightingSchema = z.object({
  mode: z.literal('inherit_scene'),
  keyDirection: lightingKeyDirectionEnum.optional(),
  contrastLevel: lightingContrastEnum.optional(),
  faceExposure: lightingFaceEnum.optional(),
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum.optional(),
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional(),
  inShotChange: lightingChangeSchema.optional(),
  carryToNext: z.boolean().optional(),
  reason: editorialNote,
}).strict();
const sculptedShotLightingSchema = z.object({
  mode: z.enum(['angle_and_exposure', 'motivated_change']),
  keyDirection: lightingKeyDirectionEnum,
  contrastLevel: lightingContrastEnum,
  faceExposure: lightingFaceEnum,
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum,
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional(),
  inShotChange: lightingChangeSchema.optional(),
  carryToNext: z.boolean().optional().describe('When true, carries the terminal physical lighting state to the immediately following shot in the same scene unless that shot overrides or resets it.'),
  reason: editorialNote,
}).strict();
export const shotLightingSchema = z.discriminatedUnion('mode', [
  inheritSceneLightingSchema,
  sculptedShotLightingSchema,
]);
export type ShotLighting = z.infer<typeof shotLightingSchema>;
const movingTechniqueOr = (whereAHoldGoes: string) => sceneText.refine(id => {
  const move = load('../../skills/storyboard/references/scene-direction.js').movement(id);
  return !!move && move !== 'static';
}, 'Choose a moving camera technique. ' + whereAHoldGoes);
const movingTechnique = movingTechniqueOr('A beat that holds goes in cameraHolds or follows cameraRest.');
const MICRO_TECHNIQUES = ['camera.dolly-in','camera.dolly-out','camera.side-tracking','camera.handheld'];
const cameraMoveShape = {
  technique: movingTechnique, cue: sceneText, target: sceneText,
  path: sceneText.optional().describe('Route of a full move. A micro move has none.'),
  end: sceneText.optional().describe('Landing composition. Required on a full move; on a micro move it replaces the landing derived from scale.'),
  speed: z.enum(['slow','steady','fast']).optional(),
  amplitude: z.enum(['full','micro']).optional().describe('full (default) is a move the viewer notices and needs cue, target, path and end with drawn start and end guides. micro is a barely noticed push, pull, sideways truck or handheld breath with cue and target; it draws nothing more.'),
  scale: z.number().min(0.9).max(1.1).optional().describe('Subject size at the landing against the opening on a micro dolly: 1.06 pushes in 6%, 0.94 pulls back 6%. A push-in takes 1.01 to 1.10, a pull-back 0.90 to 0.99.'),
};
type CameraMove = {technique: string; path?: string; end?: string; speed?: string; amplitude?: string; scale?: number};
function checkCameraMove(row: CameraMove, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) => ctx.addIssue({code:z.ZodIssueCode.custom, path:[path], message});
  if (row.amplitude !== 'micro') {
    // The messages match zod's own for a missing string, so a full move without them reads as it always has.
    if (row.path === undefined) issue('path','Required');
    if (row.end === undefined) issue('end','Required');
    if (row.scale !== undefined) issue('scale','scale belongs to a micro dolly; set amplitude "micro"');
    return;
  }
  if (!MICRO_TECHNIQUES.includes(row.technique)) issue('technique','A micro move is ' + MICRO_TECHNIQUES.join(', '));
  if (row.path !== undefined) issue('path','A micro move has no route; remove path');
  if (row.speed !== undefined && row.speed !== 'slow') issue('speed','A micro move is slow');
  const dolly = row.technique === 'camera.dolly-in' ? 1 : row.technique === 'camera.dolly-out' ? -1 : 0;
  if (!dolly && row.scale !== undefined) issue('scale','scale applies to camera.dolly-in and camera.dolly-out');
  if (dolly && row.scale === undefined) issue('scale','A micro dolly needs scale between 0.90 and 1.10');
  if (dolly > 0 && row.scale !== undefined && row.scale < 1.01) issue('scale','A push-in grows the subject: use a scale from 1.01 to 1.10');
  if (dolly < 0 && row.scale !== undefined && row.scale > 0.99) issue('scale','A pull-back shrinks the subject: use a scale from 0.90 to 0.99');
}
const cameraMoveSchema = z.object({
  pictureBeat: z.string().trim().min(1).describe('Key of the scene picture beat containing this uninterrupted move'),
  ...cameraMoveShape,
}).strict().superRefine(checkCameraMove);
const whyOnBoard = sceneText.optional().describe('One English sentence: why. Kept on the board and not sent to the video model.');
const shotMoveSchema = z.object({...cameraMoveShape, technique: movingTechniqueOr('A held frame is camera.static with its reason.'), reason: whyOnBoard}).strict().superRefine(checkCameraMove);
const shotHoldSchema = z.object({technique: z.literal('camera.static'),
  reason: sceneText.describe('One English sentence: why the audience stays in this held frame. Kept on the board and not sent to the video model.')}).strict();
/**
 * A shot's own camera work on a shot-video board (shot-video.js): one uninterrupted move with its cue,
 * target, path and landing, or camera.static, a held frame with the reason the audience stays in it.
 */
// Use the concrete variants for MCP discovery. The board reader below gives field-specific errors.
export const shotCameraWorkInputSchema = z.union([shotHoldSchema,shotMoveSchema]);
export const shotCameraWorkSchema = z.unknown().transform((value, ctx) => {
  const held = (value as {technique?: unknown} | null)?.technique === 'camera.static';
  const parsed = (held ? shotHoldSchema : shotMoveSchema).safeParse(value);
  if (parsed.success) return parsed.data;
  for (const found of parsed.error.issues) ctx.addIssue(found);
  return z.NEVER;
});
export const sceneDefaultsSchema = z.object({
  cameraMoves: z.array(cameraMoveSchema).refine(rows => new Set(rows.map(row => row.pictureBeat)).size === rows.length,
    'Give each moving setup one camera route').optional().describe('Scene-owned camera moves in viewing order. Use [] when no beat moves. A full move needs guideFrames marked cameraAnchor start, optional via, and end on its shot. A beat listed nowhere follows cameraRest.'),
  cameraHolds: z.array(z.object({
    pictureBeat: z.string().trim().min(1).describe('Key of the picture beat that holds'),
    reason: sceneText.describe('One English sentence: why the audience stays in this held frame. It is kept on the board and is not sent to the video model.'),
  }).strict()).refine(rows => new Set(rows.map(row => row.pictureBeat)).size === rows.length,
    'Give each held beat one reason').optional().describe('Beats that hold for a stated reason: what staying still does for the viewer, words to read on screen, a composition that repeats. Needs sceneCameraVersion 2.'),
  cameraRest: z.enum(['locked','unset']).optional().describe('What a beat in neither list gets. locked (default) sends the static-frame sentence; unset sends no camera sentence and leaves the camera to the video model. Needs sceneCameraVersion 2.'),
  camera: sceneText.refine(id => !!load('../../skills/storyboard/references/scene-direction.js').movement(id), 'Choose a movement ID from the camera catalogue').optional(),
  cameraPolicy: sceneText.optional(), depthPolicy: sceneText.optional(), lensPolicy: sceneText.optional(),
  soundPerspective: z.enum(['near','full']).optional(),
  axis: sceneText.optional(), continuity: sceneText.optional().describe('Shared geography, wardrobe and props of the scene. A gateway H3 call for one unpaired shot is not sent it or axis: state what that shot needs in shot_prompt.'), lighting: sceneText.optional().describe('The one usual light of this scene. A shot that opens in another light takes shot_icons.light or structured shot_icons.lighting; a change inside a shot goes in that moment or inShotChange.'), lightingSpec: lightingSpecSchema.optional().describe('Structured scene lighting baseline, motivated light sources and emotional contrast arc. Optional; coexists with legacy lighting text.'), attention: sceneText.optional(),
}).strict().describe('Scene rules for camera, lenses, depth, lighting, geography and narrative disclosure. Write cameraMoves, cameraHolds and cameraRest for generated setups, axis for the initial screen side and soundPerspective for the default listening perspective. Older boards can have an inherited camera ID. Local focus, framing and state changes coexist with scene rules.');
export type SceneDefaults = z.infer<typeof sceneDefaultsSchema>;
const frame = z.number().int().nonnegative();
export const transitionCueSchema = sceneText.describe('Visible action or sound cue for the video model to enter this shot within the same take. Omit on scene and part openings.');
export const shotTimelineSchema = z.object({
  startFrame: frame, endFrame: frame.describe('Exclusive end, in zero-based scene frames.'),
  transition: z.enum(['open', 'hard_cut', 'dissolve', 'fade', 'whip_pan', 'foreground_wipe']),
  transitionCue: sceneText.optional().describe('For a whip pan, name the direction and what the camera lands on. For a foreground wipe, name what fills the frame and what it reveals. Required for both transitions.'),
  framing: sceneText, action: sceneText,
  openingPositions: openingPositionsSchema.optional().describe('Positions at this shot opening. Image numbers refer to this shot’s subject references.'),
  dialogueCues: z.array(z.object({
    lineId: z.string().trim().min(1), frame,
  }).strict()).optional().describe('Exact speech onsets in scene frames for authored narration lines. Omit for model-paced speech.'),
  images: z.array(z.object({
    path: z.string().trim().min(1), frame, role: z.enum(['start', 'keyframe', 'end', 'face', 'outfit']),
    character: z.string().trim().min(1).optional(), cue: sceneText.optional(),
    strength: z.number().min(0).max(1).optional(),
  }).strict()).optional(),
}).strict().superRefine((shot, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (shot.startFrame >= shot.endFrame) issue('Shot needs a positive frame interval');
  if (['whip_pan', 'foreground_wipe'].includes(shot.transition) && !shot.transitionCue)
    issue('Write a transitionCue for ' + shot.transition);
  if (shot.transition === 'open' && shot.transitionCue) issue('An opening shot has no incoming transition');
  const lines = new Set<string>();
  for (const cue of shot.dialogueCues ?? []) {
    if (cue.frame < shot.startFrame || cue.frame >= shot.endFrame) issue('Dialogue cue outside its shot: ' + cue.lineId);
    if (lines.has(cue.lineId)) issue('Repeated dialogue cue: ' + cue.lineId);
    lines.add(cue.lineId);
  }
  for (const image of shot.images ?? []) {
    if (image.frame < shot.startFrame || image.frame >= shot.endFrame) issue('Image frame outside its shot: ' + image.path);
    if (image.role === 'start' && image.frame !== shot.startFrame) issue('Start image must anchor the first frame of its shot');
    if (['face', 'outfit'].includes(image.role) && !image.character) issue('Identify the owner of a face or outfit reference');
  }
});
const scenePromptDrafts = z.array(z.object({
  engine: z.string().trim().min(1),
  model: z.string().trim().min(1).optional(),
  operation: z.string().trim().min(1),
  prompt: z.string().min(1).max(32000).refine(text => !!text.trim(), 'Enter a complete scene prompt'),
}).strict()).refine(drafts => new Set(drafts.map(d => JSON.stringify([d.engine,d.model,d.operation]))).size === drafts.length,
  'Keep one edited scene prompt per engine, model and operation');

export const h3PacingSchema = z.object({
  seconds:z.number().positive().max(345/24),
  brief:z.string().trim().min(1).optional().describe('English situation and mood when they differ from the scene direction.'),
  endpoints:z.object({
    openingSpeaker:z.string().min(1).optional(), closingSpeaker:z.string().min(1).optional(),
    speakerDescriptions:z.record(sceneText).optional().describe('Name the person speaking when the picture is shared, distant or shows the listener.'),
    beats:z.array(z.string().trim().min(1)).min(2).optional().describe('Older per-card notes. The compiler uses referenceContinuity.groups.'),
  }).strict().optional().describe('Use only the opening and final compositions. Identify a distinct speaking person in each and describe each storyboard beat in order.'),
}).strict();

export const referenceContinuitySchema = z.object({
  opening:sceneText.describe('What the opening picture establishes: identify the subjects and their screen positions or a fixed landmark.'),
  bridge:sceneText.describe('The visible change connecting the two compositions, including travel or gaze direction when it changes.'),
  closing:sceneText.describe('What the audience sees in the closing composition and where the subjects finish.'),
  closingReference:z.string().trim().min(1).optional().describe('For H3, the ID of a video composition reference on the final shot of this scene or part. Its picture guides the resulting pose after the action.'),
  groups:z.array(z.object({
    throughCard:z.number().int().positive().describe('Inclusive one-based position of the last story card in this dramatic beat.'),
    action:sceneText.describe('The story event shared by these cards. Keep replies together while the situation holds.'),
  }).strict()).min(1),
}).strict().refine(value => value.groups.every((group,i) => !i || group.throughCard > value.groups[i-1].throughCard),
  'Reference continuity groups must end at increasing card numbers.');

export const sceneContinuationSchema = z.union([
  z.object({ sourceVideoPath: z.string().trim().min(1) }).strict(),
  z.object({ previousVideoId: z.string().trim().min(1) }).strict(),
  z.object({ previousShotId: z.string().trim().min(1) }).strict(),
]).describe('Explicit continuation from a prior clip (local path, verified provider video ID, or immediately preceding shot ID on gateway or local MLX MiniMax H3). Strict XOR.');

export const actionGuidesSchema = z.array(z.string().trim().min(1)).min(1).max(9)
  .describe('Ordered production stills for one continuous gateway H3 shot (matching guideFrames[].id, momentIds[0], guide-N or storyboard-relative path, starting with the opening).');

export const sceneVideoDirectionSchema = z.object({
  actionPace:z.enum(['continuous','authored']).optional(),
  actionKind:z.enum(['directed','collision','solo','sustained','noncontact','ensemble','stillness']).optional(),
  actionGuides:actionGuidesSchema.optional(),
  stagedAction:z.boolean().optional().describe('Set true for a fight, chase, sports play or other staged contact, and plan each exchange in pictureBeats as start, change and reaction with action {exchange, phase}. Version 2 keeps the phases on one shot with distinct required moment pictures when the camera continues within 14 seconds. Legacy boards give each phase its own shot and picture. Every new scene requires a decision. Set false when no contact is staged.'),
  referenceContinuity:referenceContinuitySchema.optional().describe('For scene-based gateway H3 requests, plan the endpoint compositions, visible bridge and story beats before shot images. Shot video keeps these on each shot.'),
  durationSeconds: z.number().finite().positive().optional().describe("Total generation time for this scene or part, across its ordered shots."),
  h3Pacing:h3PacingSchema.optional().describe('Set seconds once for the H3 scene or part. Attach shot pictures and describe actions in order. H3 chooses when to change views.'),
  sourceVideoPath:z.string().trim().min(1).optional().describe('Explicit source MP4 to edit on gateway H3, HappyWan or Higgsfield Muse Video 2. A motion guide alone keeps the selected scene operation.'),
  continuation: sceneContinuationSchema.optional(),
  motionReferencePaths: z.array(z.string().trim().min(1)).min(1).max(10).optional().describe('Local clips for camera movement and timing on a compatible reference route (up to 3 on FastH3/Seedance, 5 on Muse/Kling, 9 on Wan edit/extend, 10 on Wan reference). Paths are relative to the storyboard. An embedded soundtrack can consume a FastH3 audio slot.'),
  prompt: z.string().min(1).max(32000).refine(text => !!text.trim(), 'Enter the complete scene prompt')
    .optional().describe('One production prompt covering every shot in this scene, in storyboard order.'),
  promptDrafts: scenePromptDrafts.optional().describe('Archived drafts on older boards. The video request is compiled from current attributes.'),
  openingPositions: openingPositionsSchema,
  dialogueVoice: z.literal('model_generated').optional().describe('Allow a synthesized speaking voice for this scene on Gemini Omni, Veo or Seedance first-frame video. Omit when the performance requires the selected voice sample.'),
  fps: z.number().int().positive().optional().describe('Frames per second on the scene timeline; defaults to 24.'),
  keyframes: z.array(z.object({
    frame: frame.positive(), path: z.string().trim().min(1), strength: z.number().gt(0).max(1).optional(),
  }).strict()).min(1).optional().describe('Images of specific action states at interior scene frames, numbered from zero. Use the scene endpoints for the first and last frames. Each image conditions the same scene request on a compatible adapter.'),
  oneTake: z.boolean().optional().describe('True only for an explicitly requested uninterrupted shot.'),
  audio: z.object({
    mode:z.enum(['conditioning','mix']).optional().describe('Condition generation by default, or mix this track once with native shot sound.'),
    path: z.string().trim().min(1).describe('Scene-length track from frame zero, including any lead-in silence.'),
    cues: z.array(z.object({ frame, action: sceneText }).strict()).optional(),
  }).strict().optional(),
  emotion: sceneText.describe('The emotional change, naming each participant. For a factual scene give its visible subject and purpose.'),
  action: sceneText.optional().describe('Only story-essential movement, tied to the same visible landmark as the opening position.'),
  sound: sceneText.optional().describe('Room tone or sound from an essential action.'),
  camera: sceneText.optional().describe('Scene camera rule on older boards. Use directionDefaults.cameraPolicy for new work.'),
}).strict();
export type SceneVideoDirection = z.infer<typeof sceneVideoDirectionSchema>;
/**
 * What a shot of a shot-video board may state for its own call beside its card. The planner sends these
 * keys and no other (shot-video.js SHOT_CALL_KEYS); shot-video.test.mjs holds the two lists equal. The
 * keys are named here because the server starts without the skills tree. Where the shot's people start
 * is not among them: shot_prompt records it against the start image (visual.video.openingPositions).
 */
export const shotVideoDirectionSchema = sceneVideoDirectionSchema.pick({prompt:true, emotion:true, sound:true, sourceVideoPath:true, motionReferencePaths:true, continuation:true, actionGuides:true}).partial().strict();

/** Use the cast's spoken names in provider prose. Authored dialogue and the board's IDs stay intact. */
export function sceneCastProse(prompt: string, positions: OpeningPosition[], speakers: {speaker:string;name:string}[]) {
  const aliases = new Map<string,string>();
  for (const {speaker,name} of speakers) {
    if (!/[-_]/.test(speaker) || !name || nonEnglishOutsideQuotes(name) || /["“”\r\n]/.test(name)) continue;
    if (speakers.some(s => s.speaker !== speaker && s.name.toLowerCase() === name.toLowerCase()) ||
        positions.some(p => p.character !== speaker && p.character.toLowerCase() === name.toLowerCase())) continue;
    aliases.set(speaker,name);
  }
  const display = (value:string) => value.replace(/"[^"]*"|“[^”]*”|「[^」]*」|[\p{L}\p{M}\d_-]+/gu, token => aliases.get(token) ?? token);
  return {prompt:display(prompt), positions:positions.map(p => ({...p,character:aliases.get(p.character) ?? p.character,position:display(p.position)}))};
}

export function openingPrompt(prompt: string, positions: OpeningPosition[] = [], imageLabel = (index:number) => 'Image ' + index): string {
  if (!positions.length) return prompt;
  const header = positions.map(({ character, images, position }) => {
    const refs = images.map(imageLabel).join(', ');
    return character + (refs ? ' (' + refs + ')' : '') + ': ' + position;
  });
  const prefix = 'Opening frame, from the viewer’s perspective:\n' + header.join('\n') + '\n\n';
  return prompt.startsWith(prefix) ? prompt : prefix + prompt;
}

export function validateOpening(prompt: string, positions: OpeningPosition[] | undefined,
  references: { background: boolean; nonCharacter?: boolean; audioUri?: string; audioPath?: string }[], issue: (message: string) => void, maxChars = 2000) {
  if (!positions) { issue('openingPositions required: match each character to the opening frame and their subject images'); return; }
  const subjects = references.filter(ref => !ref.background);
  const mapped = new Set<number>();
  const names = new Set<string>();
  for (const { character, images } of positions) {
    if (names.has(character)) issue('openingPositions: list each character once');
    names.add(character);
    for (const index of images) {
      if (!subjects[index - 1] || subjects[index - 1].nonCharacter || mapped.has(index))
        issue('openingPositions: invalid, non-character or repeated subject Image ' + index);
      mapped.add(index);
    }
  }
  subjects.forEach((ref, i) => {
    if (!mapped.has(i + 1) && (!ref.nonCharacter || ref.audioPath || ref.audioUri))
      issue('openingPositions: identify the character in Image ' + (i + 1) + ' or mark an object reference nonCharacter:true');
  });
  if ([...openingPrompt(prompt, positions)].length > maxChars)
    issue('The prompt including openingPositions exceeds ' + maxChars + ' characters; shorten the action or placement descriptions');
}
