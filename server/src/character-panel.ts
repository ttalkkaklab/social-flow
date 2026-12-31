import {openaiFrameOptions} from './image-client.js';
/**
 * character_panel — makes one sheet panel (face close-up, headless front, side or back) of a shared
 * character from its identity.md: the sheet's body words (height, weight, scale, build,
 * proportions, outfit) or face words, the project style and the panel framing, so no panel
 * prompt is written by hand. Runs through the saved image model and records panels.json.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { z } from 'zod';
import { imageCall } from './image-routing.js';
import { IMAGE_TIERS } from './gemini-image.js';

const load = createRequire(import.meta.url);
const shared = (file: string) => load(`../../skills/${file}`);

export const characterPanelSchema = z.object({
  action:z.enum(['generate','plan','select']).default('generate'),openai:openaiFrameOptions.optional(),
  planId:z.string().regex(/^[a-f0-9]{64}$/).optional(),index:z.number().int().min(0).max(9).optional(),
  identityPath: z.string().min(1).describe('<channel>/assets/characters/<id>/identity.md'),
  view: z.enum(['face', 'front', 'side', 'back']),
  imageSize: z.enum(IMAGE_TIERS).optional(),
  size: z.string().regex(/^[1-9]\d{2,4}x[1-9]\d{2,4}$/).optional(),
  wardrobe: z.enum(['fitting', 'character']).optional().describe('Body panels only. Use character for an integral or explicitly requested costume. The side and back match their registered front by default.'),
  references: z.array(z.string().min(1)).max(4).optional()
    .describe('Pictures to edit from, in order; default: none for face, the face panel for front, the front panel for side and back'),
  negativePrompt: z.string().trim().min(1).max(1000).optional()
    .describe('Extra things to keep out, added to the view\'s default negative prompt, e.g. beard'),
  reserveUsd: z.number().finite().nonnegative().optional(),
}).strict();

// character-panels.md: 1:1 face with the head at 60-75 % of the height; 2:3 headless body panels at 80-90 %.
const FRAMING = {
  face: { size: [1024, 1024], text: 'Head-only identity portrait, front facing, neutral expression, complete hair, ears and chin visible, head filling 70 percent of image height with plain background around it. No shoulders, torso or clothing.' },
  front: { size: [1024, 1536], text: 'Headless front mannequin, neck to feet, square to camera. Neutral stance, arms slightly clear of the waist. Subject fills 85 percent of frame height.' },
  side: { size: [1024, 1536], text: 'Turn this headless mannequin 90 degrees. Exact side profile from neck to feet, chest and toes pointing to the left edge of the frame, same build, stance and scale as the front. Near arm slightly back so the chest, waist and hip outline stays visible. Subject fills 85 percent of frame height.' },
  back: { size: [1024, 1536], text: 'Turn this headless mannequin around 180 degrees. Direct rear view from neck to heels, same build, stance and scale as the front. Asymmetric details switch sides in the image. Subject fills 85 percent of frame height.' },
} as const;
// The body panels are edited from the face panel, which pulls a head back in unless the head is ruled out.
// The side and back are edited from the front alone with a turn-around instruction: a face reference brings the head back,
// and "keep this character" keeps the front's pose, so their negatives also rule out what only the front shows.
const BODY = 'head, face, hair, ears, tusks, helmet, text, watermark, collage, multiple views, border';
const NEGATIVE = { face: 'shoulders, torso, clothing, shirt, text, watermark, collage, multiple views, border', front: BODY,
  side: `front view, back view, three-quarter view, toes facing camera, ${BODY}`,
  back: `front view, chest, belt buckle, palms facing camera, toes facing camera, ${BODY}` } as const;
// ponytail: only the GenAI gateway's 800-character prompt cap is known here; add others when an adapter declares one.
const PROMPT_LIMIT: Record<string, number> = { 'astra-genai': 800 };

/** Plan inputs for one panel: the assembled prompt, the edit sources and the adapter call. */
export function characterPanelRequest(raw: unknown) {
  const args = characterPanelSchema.parse(raw);
  const identityPath = path.resolve(args.identityPath), folder = path.dirname(identityPath), id = path.basename(folder);
  if (path.basename(identityPath) !== 'identity.md' || path.basename(path.dirname(folder)) !== 'characters' || path.basename(path.dirname(path.dirname(folder))) !== 'assets')
    throw new Error('character_path_invalid: identityPath must be <channel>/assets/characters/<id>/identity.md');
  const { identityCharacter, sheetPanelPrompt, headsTall } = shared('_shared/character-identity.js') as {
    identityCharacter(source: string, o?: { ready?: boolean }): unknown;
    sheetPanelPrompt(character: unknown, view: string, wardrobe?: string, front?: { file?: string; wardrobe?: string }): { text: string; skipped: string[]; expression: string[]; wardrobe?: 'fitting' | 'character' }; headsTall(character: unknown): number | null };
  const character = identityCharacter(readFileSync(identityPath, 'utf8'), { ready: false });
  const panelsFile = path.join(folder, 'panels.json');
  const panels = (existsSync(panelsFile) ? JSON.parse(readFileSync(panelsFile, 'utf8')).panels : undefined) ?? {} as Record<string, { file?: string }>;
  const panelFile = (view: string) => {
    const file = panels[view]?.file;
    if (!file || !existsSync(path.join(folder, file))) throw new Error(`character_panel_missing: make ${id}'s ${view} panel first, or pass references`);
    return path.join(folder, file);
  };
  const references = (args.references ?? (args.view === 'face' ? [] : args.view === 'front' ? ['face'] : ['front']).map(panelFile))
    .map((file) => path.resolve(folder, file));
  for (const file of references) if (!existsSync(file)) throw new Error(`image_input_missing: ${file}`);

  const { findImageWorkspace, readImageContext } = shared('_shared/image-selection.js') as {
    findImageWorkspace(dir: string): string | null; readImageContext(dir: string, assetId: string): { selection: { engine: string } } };
  const workspace = findImageWorkspace(folder);
  if (!workspace) throw new Error('image_setup_required: no .social-flow/models.json above this character');
  const preset = (shared('_shared/model-settings.js') as { readSettings(dir: string): { config?: { style?: { preset?: string } } } }).readSettings(workspace).config?.style?.preset;
  const { STYLES } = shared('storyboard/references/production-mode.js') as { STYLES: Record<string, { prompt: string }> };
  const style = preset && STYLES[preset] ? STYLES[preset].prompt : '';
  // A rear view uses the registered front's wardrobe even when drawn from text or custom references.
  const words = sheetPanelPrompt(character, args.view, args.wardrobe, panels.front);
  const compose = () => [references.length && !['side', 'back'].includes(args.view) ? 'Keep this exact character from the reference images.' : '', FRAMING[args.view].text,
    `Character: ${words.text.replace(/[.]$/, '')}.`, style, 'Soft even studio lighting, plain neutral grey background. One view only. No text, watermark, collage or border.'].filter(Boolean).join(' ');
  // Never drop identity or style to fit a transport limit. Report it before submission.
  const {engine} = readImageContext(workspace, `${id}-${args.view}`).selection;
  if (args.imageSize && engine !== 'host' && engine !== 'gemini-image')
    throw new Error('character_panel_size_unsupported: imageSize requires a host or Gemini image selection');
  const limit = PROMPT_LIMIT[engine] ?? Infinity;
  const prompt = [compose(), args.negativePrompt ? `Exclude: ${args.negativePrompt}.` : ''].filter(Boolean).join(' ');
  if (prompt.length > limit) throw new Error(`image_prompt_too_long: ${prompt.length} characters exceeds ${limit}; shorten redundant sheet wording while preserving identity, outfit and style`);
  const [w,h] = FRAMING[args.view].size;
  const [width,height] = args.size ? args.size.split('x').map(Number) : [w,h];
  if (args.size && engine !== 'gemini-image' && width*h !== height*w)
    throw new Error('character_panel_aspect: use 1:1 for the face and 2:3 for body panels');
  const negativePrompt = [NEGATIVE[args.view], args.negativePrompt].filter(Boolean).join(', ');
  const call = imageCall({ directory: workspace, assetId: `${id}-${args.view}`, inputs: references, prompt, negativePrompt, width, height, size:args.size, imageSize:args.imageSize, outDir: folder, stem: `${id}-${args.view}`, what: 'this panel' });
  if (engine === 'gemini-image' && call.args.aspectRatio !== (args.view === 'face' ? '1:1' : '2:3'))
    throw new Error('character_panel_aspect: use imageSize to retain the panel framing');
  const warnings = [...(call.negativeSent ? [] : ['no tested negative-prompt setting for this model; exclusions must be expressed in the main prompt']),...words.skipped.map((field) => `${field} is not English and stays out of the prompt — write it in English on the sheet`),
    // The head stays out of the body panels, so its size against the body reaches a shot only as the sheet's head count.
    ...(headsTall(character) ? [] : ['head_count_missing: the sheet has no head count, so nothing sizes this character\'s head against its body when a shot joins the face panel to the headless panels — write it in physical.proportions with character_manage, e.g. "7.5 heads tall"']),
    ...(words.expression.length ? [`the sheet's appearance names an expression (${words.expression.join(' ')}) — it stays out of this neutral face panel; set expressions per shot with shot_characters`] : [])];
  const panel = { file: path.basename(call.file), purpose: 'character_reference', view: args.view, ...(words.wardrobe ? { wardrobe: words.wardrobe } : {}), framing: { status: 'not_reviewed' } };
  return { workspace, folder, id, view: args.view, panel, panelsFile, prompt, negativePrompt: call.negativeSent ? negativePrompt : undefined, warnings, ...call };
}

export type PanelProgress = {
  missing: string[];
  requestedView: 'face' | 'front' | 'side' | 'back';
  registration: 'registered' | 'pending';
  remainingAfterRegistration: string[];
  complete: boolean;
};

/** Inspect four-view sheet progress without ffprobe or file hashing. Never claims complete while registration is pending. */
export function characterPanelProgress(
  folder: string,
  requestedView: 'face' | 'front' | 'side' | 'back',
  registration: 'registered' | 'pending',
): PanelProgress {
  const { missing } = (shared('channel/references/character-panels.js') as {
    sheetPanelStatus(dir: string): { missing: string[] };
  }).sheetPanelStatus(folder);
  const remainingAfterRegistration = registration === 'pending'
    ? missing.filter((view) => view !== requestedView)
    : missing;
  return {
    missing,
    requestedView,
    registration,
    remainingAfterRegistration,
    complete: missing.length === 0,
  };
}

/** Human-readable progress line for character_panel text responses. */
export function formatPanelProgress(progress: PanelProgress): string {
  if (progress.registration === 'registered') {
    return progress.missing.length
      ? `Remaining sheet panels: ${progress.missing.join(', ')}`
      : 'Sheet panels complete: face, front, side, back.';
  }
  const missingLabel = progress.missing.length ? progress.missing.join(', ') : 'none (retake)';
  return progress.remainingAfterRegistration.length
    ? `Sheet progress (registration pending for ${progress.requestedView}): missing [${missingLabel}]; remaining after registering ${progress.requestedView}: ${progress.remainingAfterRegistration.join(', ')}.`
    : `Sheet progress (registration pending for ${progress.requestedView}): register ${progress.requestedView} in panels.json to finish face, front, side, back.`;
}

/** Record a generated panel in panels.json; the other slots stay. */
export function recordCharacterPanel(request: ReturnType<typeof characterPanelRequest>) {
  const doc = existsSync(request.panelsFile) ? JSON.parse(readFileSync(request.panelsFile, 'utf8')) : { schemaVersion: 1, panels: {} };
  doc.panels = { ...doc.panels, [request.view]: request.panel };
  writeFileSync(request.panelsFile, JSON.stringify(doc, null, 2) + '\n');
  try { (shared('channel/references/review-library.js') as { exportChannel(dir: string): unknown }).exportChannel(path.resolve(request.folder, '../../..')); }
  catch (error) { request.warnings.push(`sheet refresh failed: ${(error as Error).message}`); }
}
