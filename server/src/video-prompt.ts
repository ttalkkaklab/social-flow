import type { Shot } from './storyboard.js';
import type { ScenePromptProfile } from './scene-prompt-profile.js';
import type { SceneVideoDirection } from './msr-opening.js';
import { createRequire } from 'node:module';
import { actionQuotation, checkVoiceoverDirection, NON_LATIN_RUN, nonEnglishOutsideQuotes, quotedSegments } from './prompt-language.js';
import { withoutShotClocks } from './scene-prompt.js';
import { actingSchema } from './speech-acting.js';

const load = createRequire(import.meta.url);
export function referenceDescription(ref: {purpose:string; preserve?:string[]; avoid?:string[]}): string {
  return [ref.purpose, load('../../skills/storyboard/references/render-routing.js').referenceConstraints(ref)].filter(Boolean).join(' ');
}
/** A slot can span several shots even when the board gives that picture a different job after a cut. */
export function referenceUsesByShot(uses: {shotId:string; words:string}[], shotIds: readonly string[]): string {
  const groups = new Map<string, Set<number>>();
  for (const {shotId, words} of uses) {
    const shots = groups.get(words) ?? new Set<number>();
    shots.add(shotIds.indexOf(shotId) + 1);
    groups.set(words, shots);
  }
  if (groups.size === 1) return uses[0].words;
  return [...groups].map(([words, shots]) => (shots.size === 1 ? 'Shot ' : 'Shots ') + [...shots].join(', ') + ': ' + words).join(' ');
}
export const videoTextPolicy = (shownWords = false) => String(load('../../skills/_shared/scene-acting.js')[shownWords ? 'VIDEO_PROP_TEXT_POLICY' : 'VIDEO_TEXT_POLICY']);
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
export interface VideoPromptSource { action: string; end?: string; sound?: string }
export interface PerformancePlan {
  performance: Record<string, unknown>[]; durationSeconds: number | null; timing: string; warnings: string[];
}
export interface PromptOptions {
  mode?: string;
  measureAudio?: (line: Record<string, unknown>) => number | null;
  validateLanguage?: boolean;
  bindDialogueSeparately?: boolean;
  sceneAttributes?: ResolvedRows;
  /** The scene left this beat's camera to the model (cameraRest unset); the plan reports it outside its signed body. */
  cameraUnset?: boolean;
  /** The adapter's prompt limit. Past it the prompt drops its least needed sentences first; the camera, action, lines and text policy stay. */
  maxCharacters?: number;
}
export function planVideoPerformance(shot: Record<string, unknown>, options: PromptOptions = {}): PerformancePlan {
  const acting = load('../../skills/_shared/scene-acting.js') as {
    planScenePerformance(shot: unknown, measure?: PromptOptions['measureAudio']): PerformancePlan;
  };
  const timeline = acting.planScenePerformance(shot, options.measureAudio);
  return { ...timeline, timing: options.mode === 'native' && timeline.timing === 'needs_audio_duration' ? 'model_timed' : timeline.timing };
}
export interface DirectionBinding {
  attribute: string; value: unknown; via: 'prompt' | 'image' | 'adapter' | 'assembly' | 'guidance' | 'unmapped'; instruction?: string;
}
const sentence = (value: string) => {
  const s = value.trim(), capped = s.charAt(0).toUpperCase() + s.slice(1);
  return !s ? '' : /[.!?]["'”’)]+$/.test(capped) ? capped : capped.replace(/[.!?]*$/, '') + '.';
};

/** Each on-screen character's visible state (shot_characters expression): "id: cue; id: cue", or '' when none is set. */
export function expressionWords(shot: Record<string, unknown>, names: Record<string, string> = {}): string {
  return Object.entries(object(object(shot.visual).expression)).filter(([, cue]) => text(cue))
    .map(([id, cue]) => `${names[id] && !nonEnglishOutsideQuotes(names[id]) ? names[id] : id}: ${text(cue).replace(/[.\s]+$/, '')}`).join('; ');
}

const heldMove = /^(?:static|fixed|locked(?:[- ]off)?)(?: (?:camera|frame|shot))?[.!]?$/i;

const microMoves: Record<string, [string, string, string]> = {
  'dolly in': ['pushes in', 'toward', ''], 'dolly out': ['pulls back', 'from', ''],
  'truck parallel to the subject': ['trucks sideways', 'alongside', ''], handheld: ['moves handheld', 'with', ', with only subtle breathing'],
};
/** Where a move lands: the authored composition, or for a micro move the same framing at its scale. */
export function cameraLanding(camera: Record<string, unknown>): string {
  const end = [text(camera.end),text(camera.landing)].filter(Boolean).join(' ');
  if (text(camera.end) || text(camera.amplitude) !== 'micro') return end;
  const target = text(camera.target) || 'the subject', scale = Number(camera.scale);
  const percent = Number.isFinite(scale) ? Math.round(Math.abs(scale - 1) * 100) : 0;
  const framing = percent ? 'the same framing with ' + target + ' about ' + percent + '% ' + (scale > 1 ? 'larger' : 'smaller') : 'the same framing on ' + target;
  return [framing,end].filter(Boolean).join('. ');
}
/** Mark a scene's micro moves with the amplitude words of the model that will read them. */
export function withMicroWording<T extends {camera?: ResolvedAttribute}>(rows: T, wording?: string): T {
  return wording && rows.camera?.route?.amplitude === 'micro' ? {...rows, camera:{...rows.camera, wording}} : rows;
}

/** Only exact catalogue moves can be expanded without losing an authored path or action cue. */
export function cameraMoveWords(camera: Record<string, unknown>): string {
  const movement = text(camera.movement), speed = text(camera.speed), target = text(camera.target);
  if (!movement) return '';
  const cue = text(camera.cue);
  if (cue) return sentence('Camera cue: ' + cue) + ' ' + cameraMoveWords({...camera, cue:undefined});
  if (heldMove.test(movement)) return 'The camera holds a static frame.';
  const micro = text(camera.amplitude) === 'micro' && microMoves[movement.toLowerCase()];
  if (micro) {
    // Each vendor's guide has its own words for a small move; a model with none gets the plain verb and the landing.
    const wording = text(camera.wording);
    const size = wording === 'h3' ? ' with small amplitude at slow speed' : wording === 'seedance25' ? ' slightly' : '';
    return sentence('The camera ' + (wording === 'slow' ? 'slowly ' : '') + micro[0] + size + ' ' + micro[1] + ' ' + (target || 'the subject') + micro[2]);
  }
  const catalogue = load('../../skills/storyboard/references/film-techniques.js') as {
    entries: { fields: { movement?: string }; prompt?: string; pathPrompt?: string }[];
  };
  const name = movement.toLowerCase().replace(/-/g, ' ');
  const simpleMoves: Record<string, string> = { pan: 'pans', tilt: 'tilts', tracking: 'tracks' };
  const entry = catalogue.entries.find(entry => entry.fields.movement?.replace(/-/g, ' ') === name);
  const dollyZoom = name === 'dolly zoom in' ? 'moves forward while zooming out, keeping {target} the same size as the background recedes'
    : name === 'dolly zoom out' ? 'moves back while zooming in, keeping {target} the same size as the background draws closer' : '';
  const move = dollyZoom || (text(camera.path) && entry?.pathPrompt) || entry?.prompt;
  const pace = ({ slow: 'slowly', steady: 'steadily', fast: 'quickly' } as Record<string, string>)[speed];
  const extent = text(camera.amplitude);
  const range = ['small', 'medium', 'large'].includes(extent) ? ' with ' + extent + ' amplitude' : '';
  // Older boards sometimes put a literal follow instruction in the purpose of a plain pan or tracking shot.
  const purpose = text(camera.purpose);
  const legacyPath = !target && !camera.path && ['pan', 'tracking'].includes(name) && !nonEnglishOutsideQuotes(purpose)
    && /^follow [^.!?;]+? (?:across|along|past|through|to) [^.!?;]+[.!]?$/i.test(purpose) ? purpose : '';
  const targetIsAction = /[;.!?]\s|^(?:after|when|once|follow|track|pan|tilt|dolly|orbit|keep|start|end)\b/i.test(target);
  const subject = targetIsAction ? '' : target;
  const verb = move?.replace('{target}', () => subject || 'the subject') || simpleMoves[name];
  const direction = verb ? 'The camera ' + (pace ? pace + ' ' : '') + verb + (speed && !pace ? ' at a ' + speed + ' pace' : '') :
    'Camera: ' + [speed, movement].filter(Boolean).join(' ');
  const otherTarget = target && !targetIsAction && !move?.includes('{target}') ? 'Camera target: ' + target : '';
  return [...new Set([direction + range, targetIsAction ? target : otherTarget, text(camera.path) || legacyPath]
    .filter(Boolean).map(sentence))].join(' ');
}

/** Names cameraMoveWords expands. Any other movement becomes "Camera: <speed> <movement>", which leaves the move to the model. */
export function cameraMoveUnknown(movement: string): boolean {
  const value = movement.trim(), name = value.toLowerCase().replace(/-/g, ' ');
  if (!name || heldMove.test(value) || ['pan', 'tilt', 'tracking', 'dolly zoom in', 'dolly zoom out'].includes(name)) return false;
  const catalogue = load('../../skills/storyboard/references/film-techniques.js') as { entries: { fields: { movement?: string } }[] };
  return !catalogue.entries.some(entry => entry.fields.movement?.replace(/-/g, ' ') === name);
}
export function cameraMoveUnknownWarning(movement: string): string {
  return `camera_move_unknown: "${movement.trim()}" is not a camera catalogue move, so the prompt says "Camera: …" and the video model picks the move. Choose a catalogue move with shot_icons.`;
}
/** Warnings for shot cards whose stored camera move the prompt cannot express. */
export function cameraMoveUnknownWarnings(cards: Record<string, unknown>[]): string[] {
  return cards.flatMap(card => {
    const movement = text(object(object(card.visual).camera).movement);
    return movement && cameraMoveUnknown(movement) ? [cameraMoveUnknownWarning(movement)] : [];
  });
}

/** Shot cards are editorial beats. Scope a lone move to its beat and leave conflicting coverage to the scene author. */
export function sceneCameraDirection(members: Record<string, unknown>[], explicit?: string) {
  function mapped(instruction: string, value: unknown) {
    const binding: DirectionBinding = { attribute: 'move', value, via: 'prompt', instruction };
    return { instruction, warnings: [], bindings: [binding] };
  }
  if (explicit) return mapped(explicit, { source: 'videoDirection.camera' });
  let elapsed = 0;
  const moves = members.flatMap(shot => {
    const camera = object(object(shot.visual).camera), movement = text(camera.movement);
    const start = elapsed;
    elapsed += Number(shot.duration);
    if (!movement || (members.length > 1 && heldMove.test(movement))) return [];
    return [{ id: text(shot.id), movement, words: cameraMoveWords(camera), landing: text(camera.end), start, end: elapsed }];
  });
  if (!moves.length) return { instruction: '', warnings: [], bindings: [] };
  const first = moves[0];
  const wholeTake = moves.length === members.length && moves.every(m => m.words === first.words && m.landing === first.landing);
  if ((wholeTake || moves.length === 1) && !nonEnglishOutsideQuotes(first.words + ' ' + first.landing)) {
    const end = Number(first.end.toFixed(3));
    const cue = wholeTake ? '' : 'From ' + Number(first.start.toFixed(3)) + ' to ' + end + ' seconds: ';
    const landing = first.landing && sentence((wholeTake ? 'Closing frame: ' : 'By ' + end + ' seconds: ') + first.landing);
    return mapped([cue + first.words, landing].filter(Boolean).join(' '), { source: 'visual.camera', shotIds: moves.map(m => m.id) });
  }
  const cards = moves.map(m => m.id + ' (' + m.movement + ')').join(', ');
  return { instruction: '', bindings: [], warnings: ['scene_camera_unresolved: ' + cards +
    ' — write the intended camera cue and landing for this take in English in story_scene.videoDirection.camera'] };
}

// More specific physical moves come first. A drone pullback and a plain dolly out
// both retreat, but only the former also climbs. Values are the catalogue's movement fields.
const cameraMoves: [string, RegExp][] = [
  ['dolly zoom', /\bdolly[- ]zoom\b|\b(?:doll(?:y|ies|ying)|mov(?:e|es|ing)|track(?:s|ing)?) (?:in|out|forward|back)\w* while zooming\b|\bzoom(?:s|ing)? (?:in|out) while dollying\b/i],
  ['aerial backward and upward', /\bdrone pullback\b|\b(?:pull(?:s|ing)? back|retreat\w*|backward\w*)\b[^.!?;]*\b(?:ris(?:e|es|ing)|climb\w*|upward\w*|ascend\w*)\b|\b(?:ris(?:e|es|ing)|climb\w*|ascend\w*)\b[^.!?;]*\b(?:pull(?:s|ing)? back|retreat\w*|backward\w*)\b/i],
  ['aerial dive', /\b(?:drone|aerial|fpv) div(?:e|es|ing)\b|\b(?:dives?|diving|pitches? (?:straight )?down)\b/i],
  ['tracking mounted on the projectile', /\b(?:weapon|projectile)[- ]cam\b|\b(?:rid(?:e|es|ing) on|mounted (?:on|to)) (?:the |a |an |its )?(?:(?:paper|wooden|metal|blunt|foam|toy) )?(?:projectile|arrow|spear|bullet|dart)\b/i],
  ['handheld body-mounted facing the subject', /\bsnorricam\b|\bbody[- ]mounted\b|\b(?:mounted|rigged|fixed|strapped) (?:to|on) (?:the |her |his |their |its )?(?:torso|chest|body)\b/i],
  ['handheld relay', /\brelay\b|\b(?:swing|pass|hand|switch)(?:s|es|ing)?\b[^.!?;]*\b(?:next (?:fighter|person|subject|runner)|handoff|hand-off|from .+ to)\b/i],
  ['tracking through openings', /\bpass[- ]through\b|\b(?:fl(?:y|ies)|track\w*|pass(?:es)?|glid\w*|travels?|moves?) (?:straight )?through (?:(?:each|successive|multiple|a series of|the|an?|another) )?(?:(?:open|narrow|wide|first|second|stone|wooden) )?(?:opening|doorway|window|arch(?:way)?|gap)s?\b/i],
  ['dolly out blast', /\bblast pushback\b|\b(?:recoil\w*|(?:blast\w*|knock\w*|jolt\w*) (?:the camera )?(?:back|away))\b/i],
  ['dolly in past foreground', /\bpush(?:es|ing)?(?: in)? past\b|\b(?:doll(?:y|ies|ying)|glid\w*|mov\w*) (?:in |forward )?past\b/i],
  ['zoom in crash', /\b(?:crash|snap|whip)[- ]zoom\w*\b|\bzoom\w* in (?:sharply|rapidly|abruptly|in a snap)\b/i],
  ['whip pan', /\b(?:whip|swish)[- ]pan\w*\b/i],
  ['arc shot', /\b(?:arc(?:s|ing)?|orbit\w*|circl(?:e|es|ing))\b/i],
  ['truck parallel to the subject', /\b(?:truck\w*|track\w*|follow\w*|glid\w*|mov(?:e|es|ing)|travels?|slides?)\b[^.!?;]{0,65}?\b(?:sideways|alongside|parallel|laterally|abreast|beside)\b|\b(?:track\w*|truck\w*|slides?|moves?) (?:to the )?(?:left|right)\b/i],
  ['tracking backward in front of the subject', /\breverse[- ]tracking\b|\b(?:track\w* (?:backward\w*|back)|retreat\w* (?:ahead|in front)|back\w* (?:ahead|in front))\b/i],
  ['tracking from behind', /\brear[- ]tracking\b|\b(?:follow\w*|track\w*|trail\w*)\b[^.!?;]{0,55}?\bbehind\b|\btrails? (?:her|him|them|the)\b/i],
  ['zoom in', /\bzoom(?:s|ing)? (?:slowly )?in\b|\bnarrow\w* the (?:field of view|focal angle)\b/i],
  ['zoom out', /\bzoom(?:s|ing)? out\b|\bwiden\w* the (?:field of view|focal angle)\b/i],
  ['dolly in', /\b(?:doll(?:y|ies|ying)|push(?:es|ing)?) in\b|\b(?:mov(?:e|es|ing)|glid\w*|track\w*|travel\w*) (?:closer|forward\w*|toward\w*)\b|\bapproach(?:es|ing)?\b/i],
  ['dolly out', /\b(?:doll(?:y|ies|ying)|pull(?:s|ing)?) (?:back|out|away)\b|\b(?:mov(?:e|es|ing)|glid\w*|travel\w*) (?:back\w*|away)\b|\bretreat(?:s|ing)?\b/i],
  ['pan left', /\bpan(?:s|ning)? (?:to the )?left\b/i],
  ['pan right', /\bpan(?:s|ning)? (?:to the )?right\b/i],
  ['tilt up', /\btilt(?:s|ing)? up(?:ward[s]?)?\b/i],
  ['tilt down', /\btilt(?:s|ing)? down(?:ward[s]?)?\b/i],
  ['crane up', /\bcrane(?:s)? (?:up\w*|above)\b|\b(?:rises?|ascend\w*|climb\w*)\b/i],
  ['crane down', /\bcrane(?:s)? down\w*\b|\b(?:descend\w*|lowers?)\b/i],
  ['handheld', /\bhand[- ]?held\b|\boperated sway\b/i],
  ['tracking', /\b(?:track(?:s|ing)?|truck(?:s|ing)?|follow(?:s|ing)?)\b/i],
  ['pan', /\bpan(?:s|ning)?\b/i],
  ['tilt', /\btilt(?:s|ing)?\b/i],
];

const moveFamily = (words: string) => cameraMoves.find(([, evidence]) => evidence.test(words))?.[0];
const cameraNegated = /^(?:camera[: ]+)?(?:never|do(?:es)? not|doesn't|don't|must not)\b/i;
// "no pan, tilt, or zoom" denies its whole list. An item that goes on to a direction starts a new instruction.
const moveName = '(?:(?:camera|lens|further|extra|any) )?(?:pan(?:s|ning)?|tilt(?:s|ing)?|zoom(?:s|ing)?|doll(?:y|ies|ying)|push(?:es|ing)?(?:[- ]ins?)?|pull(?:s|ing)?(?:[- ](?:back|out)s?)?|' +
  'track(?:s|ing)?|truck(?:s|ing)?|cran(?:es?|ing)|orbit(?:s|ing)?|arc(?:s|ing)?|roll(?:s|ing)?|drift(?:s|ing)?|shake|sway|reframing|mov(?:es?|ing|ements?)|motion)(?: (?:camera|shot|movements?|moves?|motion))?';
const moveSides = '(?: (?:left|right|up|down|in|out)(?: (?:or|and|nor) (?:left|right|up|down|in|out))?)?';
const deniedMoves = new RegExp('\\b(?:no|zero|without)\\s+' + moveName + '\\b' + moveSides +
  '(?:(?:\\s*,\\s*(?:(?:and|or|nor)\\s+)?|\\s+(?:and|or|nor)\\s+|\\s*/\\s*)(?:(?:no|zero|without)\\s+)?' + moveName + '(?=\\s*(?:[,/]|$)|\\s+(?:and|or|nor|while|as|at|during|throughout|then)\\b))*','gi');
// The rest of a held or denied instruction can still start a move.
const nextMove = /^(?:(?:it|slowly|steadily|quickly|gently|smoothly|suddenly) )*(?:(?:whip[- ])?pan(?:s|ning)?|tilt(?:s|ing)?|zoom(?:s|ing)?|doll(?:y|ies|ying)|push(?:es|ing)?|pull(?:s|ing)?|track(?:s|ing)?|truck(?:s|ing)?|cran(?:es?|ing)|orbit(?:s|ing)?|arc(?:s|ing)?|follow(?:s|ing)?|glid(?:es?|ing)|mov(?:es?|ing)|ris(?:es?|ing)|descend(?:s|ing)?|retreat(?:s|ing)?|slid(?:es?|ing))\b/i;
const laterMoves = (s: string, after: RegExp) => s.split(after).slice(1).map(part => part.trim()).filter(part => nextMove.test(part) && moveFamily(part));
const cameraMoving = (said: string[]) => said.flatMap(s => cameraNegated.test(s) ? laterMoves(s,/\bthen\b/i)
  : holdsCamera(s) ? laterMoves(s,/\b(?:then|before)\b/i) : [s]);
const holdsCamera = (s: string) => !/\bzoom/i.test(s.split(/\b(?:then|before)\b/i)[0]) && /^(?:static|locked(?:[- ]off)?|fixed) (?:camera|frame|shot)\b|^(?:lock off|hold (?:the |a )?(?:static |fixed |locked )frame)\b|\bcamera[: ]+(?:(?:is|stays?|remains?) |holds? (?:a |the )?)?(?:\w+ly )?(?:steady|still|static|fixed|locked|put)\b|\bcamera (?:does not|doesn't|never) moves?\b/i.test(s);

// Only an instruction to the camera can establish its travel. Remove actor clauses and
// dialogue before looking for the movement, preserving simultaneous dolly and lens directions.
function cameraPredicates(prose: string): string[] {
  const imperative = /^(?:(?:then|do not|never|slowly|steadily|quickly|gently) )*(?:static frame|locked[- ]off (?:frame|shot)|lock off|hold (?:the |a )?(?:static |fixed |locked )frame|pan|dolly|push in|push past|pull back|crane|tilt|zoom|truck|orbit|arc|circle|track|follow|whip[- ]pan|crash[- ]zoom|glide|move (?:closer|back|forward|alongside|laterally|sideways)|retreat|rise|descend|dive|fly|ride|slide)\b/i;
  const predicates: string[] = [];
  for (const sentence of prose.replace(/"[^"]*"|“[^”]*”|「[^」]*」/g, ' ').split(/[.!?;\n]+/)) {
    const start = sentence.replace(deniedMoves,' ').trim().replace(/^(?:,\s*)+/,'').replace(/^\[Shot \d+\]\s*/i, '')
      .replace(/^move the camera (?:straight )?back(?:wards?)?\b(?: along (?:its|the) track)?/i, 'Dolly out')
      .replace(/^move the camera (?:straight )?forwards?\b(?: along (?:its|the) track)?/i, 'Dolly in');
    if (/^follow (?:the |these )?(?:subsequent |ordered |visible |following )*(?:states|guides|references|instructions|pictures)\b|^follow the changes? in order\b/i.test(start)) continue;
    // A continuation cue for a line split across two shots can also begin with "Follow".
    if (/^follow (?:directly )?from the (?:previous|preceding) (?:clause|line|sentence)\b/i.test(start) && !/\bcamera\b/i.test(start)) continue;
    // Someone who faces the camera acts. The camera itself can still move later in the sentence.
    const subject = [...start.matchAll(/\b(?:(?:static|locked(?:[- ]off)?|fixed|handheld|body-mounted|(?<=^(?:(?:use|with) )?(?:an? |the )?)(?:tracking|panning|orbiting)) )?camera\b|\bshot (?=tracking|panning|tilting|following|moving|zooming)/gi)]
      .find(found => !/\b(?:at|towards?|past|near|behind|to|from|of|for|with|into|fac(?:es?|ing)) (?:the |a )?$/i.test(start.slice(0, found.index)));
    const camera = subject ? start.slice(subject.index) : '';
    // A clause that names its subjects' movement toward each other ("circle each other") is theirs, never the camera's.
    // A gaze can have a second verb after a comma without changing the camera.
    const bodyMotion = /^(?:(?:her|his|their|the|[\w’'-]+['’]s) )?(?:eyes|gaze|head|shoulders|hands|fingers)\b/i.test(start);
    const instruction = start.split(/,\s*/).find(part => imperative.test(part) &&
      !/^\S+ (?:each other|one another)\b/i.test(part) && !(bodyMotion && /^(?:then |slowly |steadily |quickly |gently )*(?:rise|follow|track|descend|slide)\b/i.test(part)));
    const predicate = imperative.test(start) ? start : camera || instruction;
    if (predicate && /^camera (?:watches|observes|shows|frames|sees|records|captures)\b/i.test(predicate)) continue;
    if (predicate) predicates.push(predicate.split(/\s+(?:while|as|so that|and)\s+(?=(?:he|she|they|it|his|her|their|the (?!lens\b|camera\b)|a |an )\b)/i)[0]
      .split(/\s+(?:while|as|so that)\s+(?=\p{Lu})|\s+and\s+(?=\p{Lu}[\p{L}’'-]*\s+(?:tracks|follows|circles|rises|slides|moves|glides|tilts|retreats|approaches|pushes|pulls)\b)/u)[0]);
  }
  return predicates;
}

// Check the board line itself. Tags, a character's timbre and a visible reaction
// can all survive compilation even when the director never chose a delivery.
export const actingRequired = 'shot_acting_required';
function quotesWords(value:unknown) {
  if (typeof value !== 'string') return false;
  // Match the prompt's quote pairs even across lines or after a cue like
  // on'wait'. Keep apostrophes in contractions and possessives distinct.
  const cue = value.replace(/\s+/g,' ').replace(/＇/g,"'")
    .replace(/['’](?=[\p{L}\p{N}])/gu, (mark, at, words) => actionQuotation(words.slice(0,at)) ? ' ' + mark : mark)
    .replace(/(?<![\p{L}\p{N}])’(?=[\p{L}\p{N}])/gu,'‘');
  return /(?!['‘’])\p{Quotation_Mark}/u.test(cue) || !quotedSegments(cue).next().done;
}

// Native turns carry vocal and visual cues. Other acting notes can enter
// the action paragraph or a legacy beat through actingFields.
function actingTextIssue(acting:Record<string,unknown>) {
  for (const key of ['direction','vocal','visual','context','intent','emotion','tags']) {
    const value = acting[key];
    if ((Array.isArray(value) ? value : [value]).some(quotesWords))
      return actingRequired + ': remove quoted words from acting.' + key + ' with shot_dialogue. Refer to the opening or final words by position. Keep speech in tts.';
  }
  if (typeof acting.direction === 'string' && NON_LATIN_RUN.test(acting.direction))
    return actingRequired + ': write acting.direction in plain English with shot_dialogue. Keep speech in tts.';
}

export function actingDirectionIssue(line:{tts?:string; acting?:unknown}) {
  if (!line.tts?.trim()) return;
  const acting = object(line.acting);
  const parsed = actingSchema.shape.direction.unwrap().safeParse(acting.direction);
  if (!parsed.success || !/[a-z]/i.test(withoutShotClocks(parsed.data)) ||
      /[{}]/u.test(parsed.data) || /^(?:tbd|todo|none|null|n\/?a|placeholder|unknown)[.!]?$/i.test(parsed.data) ||
      parsed.data === line.tts.trim())
    return actingRequired + ': set acting.direction with shot_dialogue. Describe how to say this line in plain English. Keep the words in tts.';
  return actingTextIssue(acting);
}

export function actingFindings(cards:Shot[]) {
  return cards.flatMap(card => (card.narration ?? []).flatMap((line,index) => {
    const issue = actingDirectionIssue(line);
    if (!issue) return [];
    const where = [card.id, line.id ?? 'turn ' + (index+1), line.speaker].filter(Boolean).join(' / ');
    return [{level:'bad' as const, code:actingRequired, where, what:issue}];
  }));
}

export function requireActingDirections(cards:Shot[]) {
  const issues = actingFindings(cards);
  if (issues.length) throw new Error(issues[0].what + ' ' + issues.map(f=>f.where).join(', '));
}

export function sceneVoiceDirection(acting?: {vocal?: string; direction?: string; tags?: string[]}, spoken?:string, requireEnglish = false, localized = false) {
  // A short line such as "I" can also start an instruction like "Inhale".
  // Keep the validated direction verbatim. Redact script echoes in extra notes.
  const extras = [acting?.vocal, ...(acting?.tags || [])]
    .map(cue => spoken && typeof cue === 'string' ? cue.split(spoken).join('the authored line') : cue);
  const seen = new Set<string>();
  return [acting?.direction, ...extras].filter((v):v is string => typeof v === 'string' && !!v)
    .map(cue => cue.trim())
    .filter(cue => {
      const key = cue.toLowerCase().replace(/[.!?\s]+$/, '');
      if (!key || seen.has(key)) return false;
      if (!localized && nonEnglishOutsideQuotes(cue)) {
        if (requireEnglish) throw new Error('video_prompt_language: translate the delivery cue "' + cue + '" into English and preserve the spoken line.');
        return false;
      }
      seen.add(key);
      return true;
    }).join(' ');
}
// A speaker can return later in the same take. Put their gesture and pauses
// beside this occurrence of the line, including on a localized board.
export function sceneTurnDirection(acting?: {
  vocal?:string; direction?:string; tags?:string[]; visual?:string; leadInSeconds?:number; tailOutSeconds?:number
}, spoken?:string, localized=false) {
  const voice = sceneVoiceDirection(acting,spoken,true,localized);
  const visual = sceneVoiceDirection({vocal:acting?.visual},spoken,true,localized);
  return [acting?.leadInSeconds && 'Pause before speaking.',visual && visual !== voice && visual,voice,
    acting?.tailOutSeconds && 'Let the reaction play after the line.'].filter(Boolean).join(' ');
}
export function scenePromptText(scene: SceneVideoDirection, camera: string | undefined, timeline: string | undefined,
  lines: { speaker?: string; delivery?: string; tts?: string; acting?: {vocal?:string;direction?:string;tags?:string[]} }[], bindTurns: boolean, profile?: Readonly<ScenePromptProfile>) {
  const dialogue = bindTurns ? [] : lines.filter(l => l.delivery !== 'voiceover')
    .map(l => [sceneVoiceDirection(l.acting, l.tts), l.speaker + ' (' + l.delivery + '): "' + l.tts + '"'].filter(Boolean).join(' '));
  const oneTake = scene.oneTake && 'One continuous take. No cuts.';
  const beats = [timeline, ...dialogue];
  const ordered = () => {
    switch (profile?.writer) {
      case 'recorded':
        return [camera, scene.action, scene.emotion, oneTake, ...beats, scene.sound];
      case 'msr':
        return [scene.action, camera, scene.emotion, oneTake, ...beats, scene.sound];
      case 'hostedH3':
        return [camera, scene.action, scene.emotion, oneTake, ...beats, scene.sound && 'Environmental sound: ' + scene.sound];
      case 'fastH3':
      case 'seedance':
        return [scene.action, scene.emotion, camera, oneTake, ...beats, scene.sound];
      case 'omni':
      case 'veo':
      case 'heygen':
      case 'muse':
        return [camera, scene.action, scene.emotion, oneTake, ...beats, scene.sound && 'Sound: ' + scene.sound];
      case 'ltx':
        return [camera, scene.emotion, scene.action, oneTake, ...beats, scene.sound];
      default:
        return [scene.emotion, scene.action, scene.sound, camera, oneTake, ...beats];
    }
  };
  return [...ordered(), videoTextPolicy()].filter(Boolean).join('\n');
}

/** Split the numbered paragraphs of a saved take before comparing them with shot-level choices. */
export function cameraPromptSections(prompt: string, shotCount: number, includeShared = true, keepReferences = false): string[] | undefined {
  if (!keepReferences) prompt = prompt.replace(/\{[\w.-]+\}/g, ' ');
  const headings = [...prompt.matchAll(/^\s*(?:\[Shot (\d+)\]|Shot (\d+):)[ \t]*/gim)];
  if (!headings.length) return shotCount === 1 ? [prompt] : undefined;
  if (headings.length !== shotCount || headings.some((h, i) => Number(h[1] ?? h[2]) !== i + 1)) return undefined;
  const shared = prompt.slice(0, headings[0].index);
  return headings.map((h, i) => {
    const body = prompt.slice(h.index! + h[0].length, headings[i + 1]?.index);
    return includeShared ? shared + '\n' + body : body;
  });
}

export type ShotCameraSetup = {shotId?:string; movement:string|null; technique?:string; cue?:string; target?:string;
  path?:string; end?:string; landing?:string; speed?:string; speedRamp?:boolean; amplitude?:string; scale?:number; wording?:string};

// Only paired, standalone annotations belong to the storyboard writer.
const boundCameraLine = /^[ \t]*\[Storyboard camera\] [^\r\n]* \[\/Storyboard camera\][ \t]*\r?$/m;
export function hasBoundCamera(prompt:string) { return boundCameraLine.test(prompt); }
export function withoutOpeningCamera(section:string) {
  const body = section.trimStart();
  const match = boundCameraLine.exec(body);
  return match?.index === 0 ? body.slice(match[0].length).trimStart() : body;
}

// Compare camera clauses only. The actor can hurry during a slow push and the subject
// can change during a reveal. Only a stated exclusion at the landing contradicts it.
export function cameraDetailConflict(words:string, shot:ShotCameraSetup, shared=false) {
  const prose = words.replace(/"[^"]*"|“[^”]*”|「[^」]*」/gu,' ');
  const speed = shot.amplitude==='micro' ? 'slow' : shot.speed;
  if (!shot.speedRamp && (speed==='slow' || speed==='fast')) {
    for (const instruction of cameraPredicates(prose)) {
      if (cameraNegated.test(instruction) || !moveFamily(instruction)) continue;
      const pace = /^(?:the )?(?:camera[: ]+)?(?:then )?(slowly|quickly|rapidly|fast)\b/i.exec(instruction);
      if (pace && (pace[1].toLowerCase()==='slowly') !== (speed==='slow')) return 'speed';
    }
  }
  if (!shared) return landingExclusion(prose,cameraLanding(shot));
}

export function landingExclusion(prose:string, landing:string, finalOnly=false) {
  const wordsOf = (s:string) => ' '+s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
  if (!landing) return;
  const visible = landing.split(/[.,;!?]/).filter(s=>!/\b(?:out of (?:the )?frame|off[- ]?screen|not|no|without|exclude\w*|hidden|disappear\w*|exits?|leaves?|gone|(?:has|have|had) left|left (?:the )?(?:room|shot|frame|scene)|left behind)\b/i.test(s));
  for (const line of prose.split(/[.!?\n]/)) {
    if (!finalOnly && !/\b(?:end(?:s|ing)? (?:on|with|in)|final (?:composition|frame|view)|land(?:s|ing)? on|finish(?:es)? (?:on|with))\b/i.test(line)) continue;
    for (const clause of line.split(/\b(?:with|keeping|keep|and|while)\b|[,:;]/i)) {
      const match = /^\s*(?:the )?([a-z'-]+(?: [a-z'-]+){0,4}?)\s+(?:(?:is|stays?|remains?) )?(?:out of (?:the )?frame|off[- ]?screen)\b/i.exec(clause);
      if (!match) continue;
      const subject = wordsOf(match[1]);
      // A visible hand or reflection can belong to somebody outside the frame.
      if (visible.some(s=>wordsOf(s.replace(/\b[\w-]+['’]s\s+/gi,' ')).includes(subject))) return 'landing';
    }
  }
}

/** Bind the current board setup inside its local shot paragraph, keeping the author's action and dialogue. */
export function bindDraftCamera(prompt:string, shots:ShotCameraSetup[]) {
  if (!shots.some(shot => shot.movement) && !hasBoundCamera(prompt)) return prompt;
  const sections = cameraPromptSections(prompt,shots.length,false,true);
  if (!sections) throw new Error('scene_camera_scope: expected ' + shots.length +
    ' numbered shot paragraphs for this part. Match each paragraph to its storyboard shot.');
  const headings = [...prompt.matchAll(/^[ \t]*(?:\[Shot \d+\]|Shot \d+:)[ \t]*/gim)];
  const preamble = headings.length ? prompt.slice(0,headings[0].index) : '';
  const bodies = sections.map((section,index) => {
    const shot = shots[index];
    const body = withoutOpeningCamera(section);
    if (!shot.movement) return body;
    const movement = shot.technique && directions().movement(shot.technique) || shot.movement;
    const conflict = cameraDetailConflict(body,shot) ?? cameraDetailConflict(preamble,shot,shots.length>1);
    if (conflict) throw new Error('scene_camera_conflict: '+shot.shotId+' contradicts the planned '+conflict+'.');
    if (cameraDrift(body,movement) === 'contradicted' || cameraDrift(preamble,movement) === 'contradicted')
      throw new Error('scene_camera_conflict: shot ' + (index+1) + ' (' + shot.shotId + ') calls for ' + movement + '. Conflicting words: "' +
        (driftClause(body,movement) ?? driftClause(preamble,movement)) + '".');
    const block = (wording?:unknown) => '[Storyboard camera] ' + [cameraMoveWords({...shot,movement,wording}),cameraLanding(shot) && sentence('Final composition: ' + cameraLanding(shot))]
      .filter(Boolean).join(' ').replace(/\s+/g,' ').trim() + ' [/Storyboard camera]';
    const given = (shot as {wording?:unknown}).wording, earlier = block(given);
    // A micro move without vendor words used to lose its pace. A draft already bound that way keeps its exact text.
    const direction = given || section.includes(earlier) ? earlier : block('slow');
    return direction + (body ? '\n' + body : '');
  });
  if (!headings.length) return bodies[0];
  return preamble + headings.map((heading,index) => heading[0].trimEnd() + '\n' + bodies[index].trimEnd()).join('\n');
}

/** The first camera instruction that breaks the planned move, or the sentence it sits in. */
export function driftClause(prompt:string, movement:string) {
  const prose = prompt.replace(/"[^"]*"|“[^”]*”|「[^」]*」/g, ' '), said = cameraPredicates(prose);
  return [...cameraMoving(said),...said,...prose.split(/[.!?;\n]+/)].map(s => s.trim())
    .find(s => s && cameraDrift(/\bcamera\b/i.test(s) ? s : 'The camera ' + s,movement) === 'contradicted');
}

/** Report clear omissions, holds and reversals in uncompiled prompt text. */
export function cameraDrift(prompt: string, movement: string): 'missing' | 'contradicted' | null {
  if (!movement.trim()) return null;
  const prose = prompt.replace(/"[^"]*"|“[^”]*”|「[^」]*」/g, ' ');
  const clauses = prose.split(/[.!?;\n]+/);
  const said = cameraPredicates(prose);
  const dollyZoom = /^dolly[- ]zoom (in|out)$/i.exec(movement.trim());
  const moving = cameraMoving(said);
  const families = moving.map(moveFamily).filter((family): family is string => !!family);
  if (heldMove.test(movement.trim())) return families.length || moving.some(s => /\bcamera (?:moves?|travels?|drifts?)\b/i.test(s)) ? 'contradicted' : null;
  const fixedFrame = /\b(?:preserve|maintain|lock) the (?:opening |original |same )?(?:image )?(?:composition|framing|crop)\b/i;
  if (clauses.some(s => fixedFrame.test(s) && !/\b(?:at first|initially|until|then|first frame only)\b/i.test(s))) return 'contradicted';
  if (dollyZoom) {
    const inward = dollyZoom[1].toLowerCase() === 'in';
    const directions = moving.join(' ');
    const named = /\bdolly[- ]zoom (in|out)\b/i.exec(directions);
    if (named) return named[1].toLowerCase() === dollyZoom[1].toLowerCase() ? null : 'contradicted';
    const travel = /\b(?:dolly|dollies|dollying|push(?:es|ing)?|pull(?:s|ing)?|mov(?:e|es|ing)|track(?:s|ing)?) (in|out|forward[s]?|back(?:wards?)?)\b/i.exec(directions);
    const lens = /\bzoom(?:s|ing)? (in|out)\b/i.exec(directions);
    if (said.some(holdsCamera) || (travel && /^(in|forwards?)$/i.test(travel[1]) !== inward) ||
        (lens && (lens[1].toLowerCase() === 'out') !== inward)) return 'contradicted';
    return travel && lens ? null : 'missing';
  }
  const canonical = movement.trim().toLowerCase().replace(/-/g, ' ');
  const expected = cameraMoves.find(([name]) => name === canonical)?.[0] || moveFamily(canonical);
  const genericMatch = (broad: string | undefined, specific: string | undefined) =>
    broad === 'tracking' ? /^(?:tracking|truck parallel)/.test(specific || '') :
    (broad === 'pan' || broad === 'tilt') && specific?.startsWith(broad + ' ');
  const matches = (actual: string | undefined) => expected === actual || genericMatch(expected, actual);
  const axisMove = /^(pan|tilt|crane|zoom|dolly) (left|right|up|down|in|out)$/.exec(expected ?? '');
  if (axisMove && families.includes(axisMove[1] + ' ' + oppositeSides[axisMove[2]])) return 'contradicted';
  // Following a retreating subject around a curve still keeps the camera behind the subject.
  if (expected === 'tracking from behind' && moving.some(s => /^(?:the )?(?:camera )?follows?\b/i.test(s) &&
      /\bbehind\b/i.test(s) && !/\bin front of\b/i.test(s))) return null;
  if (expected && families.some(matches)) return null;
  if (expected && (families.some(family => !genericMatch(family, expected)) ||
      said.some(s => cameraNegated.test(s) && matches(moveFamily(s))))) return 'contradicted';
  if (said.some(holdsCamera)) return 'contradicted';
  return !expected && moving.some(s => s.toLowerCase().includes(canonical)) ? null : 'missing';
}

/** A whole-scene policy may name several moves. Compare only explicit camera instructions. */
export function sceneCameraMoves(policy: string): string[] {
  const moves = cameraPredicates(policy).filter(p => !cameraNegated.test(p)).map(p => holdsCamera(p) ? 'static' : moveFamily(p));
  return [...new Set(moves.filter((move): move is string => !!move))];
}

const routeFillers = new Set('the a an this that his her its their our and or all between both each same one camera subject left right forward backward alongside beside parallel slowly fast steady close low high angle frame final opening end position height level point side screen keeping once until stop stopping visible at eye named then steadily foreground background out of view'.split(' '));
function routeWords(phrase: string): string[] {
  const tokens = phrase.toLowerCase().replace(/[’']s\b/g, '').match(/[a-z]+/g) ?? [];
  return tokens.filter(word => !routeFillers.has(word)).map(word => word.replace(/(?:ies|s)$/u, suffix => suffix === 'ies' ? 'y' : ''));
}

// Keep the prepositions: the same two landmarks are present when a path is reversed.
function routeLandmarks(phrase: string) {
  const marks = /\b(with|beside|alongside|past|through|towards?|from|to|at|under|behind|along)\s+(?:the |a |an |her |his |their |its )?([^,.;:]+?)(?=\s+(?:with|beside|alongside|past|through|towards?|from|to|at|under|behind|along|and|then|before|when|until|while|as|on|in|into)\b|[,.;:]|$)/gi;
  return Array.from(phrase.matchAll(marks), match => ({relation:match[1].toLowerCase(), phrase:match[2], words:routeWords(match[2])}));
}

// Read names only where the route identifies an actual subject: "Mina", "her view of
// Mina" or "Mina’s cheek". A later line spoken by Mina cannot identify a different face.
function namedLandmarks(phrase: string): string[] {
  const names = /(?:\b([A-Z][a-z]+(?:-[A-Z][a-z]+)*)[’']s\b|(?:^|\b(?:of|on|at|to|toward|towards|beside|with) )([A-Z][a-z]+(?:-[A-Z][a-z]+)*)\b)/g;
  return Array.from(phrase.matchAll(names), match => match[1] || match[2]).filter(name =>
    !/^(?:The|An?|At|On|To|From|Open|Start|End|Hold|Stop|Settle|Finish|Reach|Remain|He|Her|His|She|Their|It|Its)$/.test(name));
}

const oppositeSides: Record<string, string> = {left:'right', right:'left', in:'out', out:'in', east:'west', west:'east', north:'south', south:'north',
  front:'rear', rear:'front', inner:'outer', outer:'inner', inside:'outside', outside:'inside', up:'down', down:'up', forward:'backward', backward:'forward'};
function travelDirections(prose: string) {
  const axis = /\b(?:(?:tracks?|trucks?|pans?|slides?|moves?|cranes?|tilts?|travels?|doll(?:y|ies)|heads?) (?:straight |directly )?|(?:towards?|to) (?:the )?)(?:(?:camera|screen)[- ])?(left|right|east|west|north|south|up|down|forward|backward)(?:ward)?s?\b/gi;
  return new Set(Array.from(prose.matchAll(axis), m => m[1].toLowerCase()));
}

function qualifiedLandmarkConflict(planned: string, actual: string) {
  const marks = /\b(left|right|east|west|north|south|front|rear|inner|outer|inside|outside)[- ](?:the |a |an )?([a-z]+)\b/gi;
  const placed = /\b([a-z]+) (?:(?:remains?|stays?|is|still|visible|open) )*(?:at|on) (?:the |frame[- ]|screen[- ])?(left|right)\b/gi;
  const landmarks = (line: string) => [
    ...Array.from(line.matchAll(marks), match => [match[1], match[2]]),
    ...Array.from(line.matchAll(placed), match => [match[2], match[1]]),
  ];
  const seen = landmarks(actual.toLowerCase());
  return landmarks(planned.toLowerCase()).some(([side, noun]) =>
    seen.some(([other, landmark]) => other === oppositeSides[side] && noun === landmark) &&
    !seen.some(([other, landmark]) => other === side && noun === landmark));
}

/** Report landmarks needing editorial confirmation, never a failed semantic match on a paraphrase. */
export function cameraPathUnconfirmed(paragraph: string, camera: Record<string, unknown>): boolean {
  const path = text(camera.path), target = text(camera.target), end = text(camera.end);
  if (!path && !target && !end) return false;
  const prose = paragraph.replace(/"[^"]*"|“[^”]*”|「[^」]*」/g, ' ');
  const route = cameraPredicates(prose).join('. ');
  const actualDirections = travelDirections(route);
  if ([...travelDirections(path)].some(side => actualDirections.has(oppositeSides[side]))) return true;

  const planned = routeLandmarks(path);
  const seen = routeLandmarks(route);
  const destination = (relation: string) => /^(?:to|towards?)$/.test(relation);
  const intendedSubject = namedLandmarks(target);
  const namedGoal = [...new Set(planned.filter(mark => destination(mark.relation)).flatMap(mark => namedLandmarks(mark.phrase)))];
  const goalNames = namedGoal.length ? namedGoal : intendedSubject;
  const wrongSubject = (phrase: string, expected: string[]) => {
    const names = namedLandmarks(phrase);
    return names.length > 0 && expected.length > 0 && !names.some(name => expected.includes(name));
  };
  if (seen.some(mark => destination(mark.relation) && wrongSubject(mark.phrase, goalNames))) return true;
  const from = planned.filter(m => m.relation === 'from').flatMap(m => m.words);
  const to = planned.filter(m => /^(?:to|towards?)$/.test(m.relation)).flatMap(m => m.words);
  if (from.length && to.length && seen.some(mark => {
    const starts = mark.relation === 'from';
    if (!starts && !/^(?:to|towards?)$/.test(mark.relation)) return false;
    const expected = starts ? from : to, opposite = starts ? to : from;
    return mark.words.some(word => opposite.includes(word) && !expected.includes(word)) && !mark.words.some(word => expected.includes(word) && !opposite.includes(word));
  })) return true;

  const states = prose.split(/[.;\n]/).filter(line => /^\s*(?:start|open|end|land|settle|stop|finish|hold|remain|reach|reveal)\b/i.test(line));
  const landings = prose.match(/\b(?:ends?|lands?|settles?|stops?|finishes?|holds?|remains?|reaches|reach|ending|landing|settling|(?:wider|closer|closing|final) (?:composition|frame|view))\b[^.;\n]*/gi) ?? [];
  const goal = seen.filter(mark => /^(?:to|towards?)$/.test(mark.relation)).map(mark => mark.phrase);
  const endsAt = (landings.length ? landings : goal).join('. ');
  if (qualifiedLandmarkConflict(end, endsAt)) return true;
  const landingSubject = (line: string) => line.split(/[.,;]|\b(?:while|as|with|beside|behind)\b/i)[0];
  const endNames = namedLandmarks(landingSubject(end));
  if (landings.some(landing => wrongSubject(landingSubject(landing), endNames.length ? endNames : goalNames))) return true;
  const endpoint = /^(?:end|land|stop|settle|finish|hold) (?:on|at|inside|outside|beside|behind|under|beneath|in|with) ([^.,;]+)/i.exec(end);
  if (endpoint) {
    const named = routeWords(endpoint[1]), reached = new Set(routeWords(endsAt || route));
    if (named.length && named.length <= 4 && !named.some(word => reached.has(word))) return true;
  }
  if (qualifiedLandmarkConflict(path, route) || qualifiedLandmarkConflict(target, route)) return true;

  const anchors = [routeWords(target), ...planned.map(mark => mark.words)].filter(words => words.length && words.length <= 5);
  // A subject can reveal a landmark by crossing the lens during the camera command.
  // A separate actor sentence naming the same prop does not establish camera travel.
  const parallax = prose.split(/[.;\n]/).filter(line => cameraPredicates(line).length)
    .flatMap(line => line.match(/\b(?:as|while)\b[^.;]*?\b(?:clears?|crosses?|passes?|leaves?|enters?|slides? (?:past|out of))\b[^.;]*?\b(?:frame|edge|lens)\b/gi) ?? []);
  const evidence = new Set(routeWords([route, ...states, ...parallax].join(' ')));
  return anchors.some(words => !words.some(word => evidence.has(word)));
}

export function bearingWords(value:unknown) {
  const view=object(value);
  const a=view.azimuth;
  if (typeof a!=='number') return '';
  if (!Number.isFinite(a) || a<0 || a>180) throw new Error('shot_azimuth_invalid: use 0 to 180 degrees');
  const description=text(view.viewDescription);
  const position=a===90?'broadside to the action axis':
    Math.abs(90-a)+' degrees off broadside toward the '+(a<90?'screen-right':'screen-left')+' end of the axis';
  return 'Horizontal camera bearing '+a+' degrees, '+position+'. '+(description ? sentence(description) : 'Stay on the established side.');
}

export function checkBearing(value:unknown, prose:string) {
  const view=object(value);
  const continuity=view.referenceUse==='continuity';
  if (continuity && (!text(view.viewDescription) || typeof view.azimuth!=='number' || !text(view.angleReason)))
    return 'shot_view_required';
  if (!continuity && typeof view.referenceAzimuth==='number' && view.azimuth!==view.referenceAzimuth)
    return 'shot_reference_angle_conflict';
  if (continuity && /\b(?:open on|continue (?:directly )?from|match (?:the )?(?:composition of )?|preserve (?:the )?framing of )\s*(?:image 1|start)\b/i.test(prose))
    return 'shot_reference_angle_conflict';
  const words=prose+' '+text(view.viewDescription);
  const nearer=String.raw`\b(?:nearer|closer to|towards?) (?:the |his |her |both |a )?`;
  if (new RegExp(nearer+'front','i').test(words) && new RegExp(nearer+'profile','i').test(words))
    return 'shot_azimuth_conflict';
  for (const match of words.matchAll(/\b(?:horizontal (?:camera )?bearing|azimuth)\s*(?:of |: *)?(\d+(?:\.\d+)?)/gi))
    if (typeof view.azimuth==='number' && Number(match[1])!==view.azimuth) return 'shot_azimuth_conflict';
}

// Resolve the same cued receiving instant for review, video and playback.
// The camera may keep moving after the focus has settled.
export function rackTiming(card:Shot) {
  const rack=card.shot?.techniques?.find(t=>t.id==='camera.rack-focus');
  const states=card.moments ?? [];
  const mentions=(state:string|undefined,phrase:string|undefined)=>
    !!phrase?.trim() && state?.toLowerCase().includes(phrase.trim().toLowerCase());
  const cue=states.findIndex(m=>mentions(m.visible,rack?.on));
  const index=states.findIndex((m,i)=>i>cue && i>0 && m.readWindow && m.readWindow.start>0 && mentions(m.visible,rack?.to));
  const landing=states[index];
  const guide=landing && card.visual?.guideFrames?.find(g=>g.momentIds?.includes(landing.id) &&
    !g.triggers?.includes('opening') && g.cameraAnchor!=='start');
  return {cue,index,landing,guide};
}

type ShotViewHelper = {
  instructions(view: unknown): string;
  viewpointLock(view: unknown, options?: { moving?: boolean }): string;
  detailOnly(card: unknown): boolean;
  withoutPeople(card: unknown): boolean;
  openingFraming(timeline: string): string;
  framingConflicts(size: string, view: unknown, scene: string, noPerson: boolean): string[];
};

/** Positive take-long viewpoint lock for static/micro OTS, POV, rear views, and compatible non-objective perspectives. */
export function viewpointLockWords(view: unknown, views?: Pick<ShotViewHelper, 'viewpointLock'>, options?: { moving?: boolean }): string {
  if (!view || typeof view !== 'object' || Array.isArray(view)) return '';
  const helper = views ?? (load('../../skills/storyboard/references/shot-view.js') as Pick<ShotViewHelper, 'viewpointLock'>);
  return sentence(text(helper.viewpointLock(view, options)));
}

export function shotVisualDirection(shot: Record<string, unknown>, concise = false, previousDepth = false) {
  const plan = object(shot.shot), camera = object(object(shot.visual).camera);
  const words = load('../../skills/storyboard/references/assemble-bg-prompt.js') as { frameSizeWords(size:string, camera:unknown, noPerson:boolean, cutRole:string, composition?:unknown):string; ANGLE_WORDS: Record<string, string> };
  const views = load('../../skills/storyboard/references/shot-view.js') as ShotViewHelper;
  const viewWords = camera.view === undefined ? '' : views.instructions(camera.view);
  const movement = text(camera.movement);
  const moving = Boolean(movement && !/^(static|fixed|locked)/i.test(movement) && text(camera.amplitude) !== 'micro');
  const lockWords = camera.view === undefined ? '' : viewpointLockWords(camera.view, views, { moving });
  if (viewWords && nonEnglishOutsideQuotes(viewWords))
    throw new Error(`video_prompt_language: ${shot.id || 'shot'} view.subject, view.crop and viewerId must be English`);
  if (lockWords && nonEnglishOutsideQuotes(lockWords))
    throw new Error(`video_prompt_language: ${shot.id || 'shot'} view.perspectiveDetail and viewerId must be English`);
  const catalogue = load('../../skills/storyboard/references/film-techniques.js') as { byId: Record<string, { category: string; fields: Record<string, string>; prompt?: string; instruction: string; label: { en: string } }> };
  const contract = load('../../skills/storyboard/references/structure-contract.js');
  const frame = directions().framing(shot);
  // A portrait can identify the owner of a hand without making a close-up
  // a face shot. Use the same crop rule as the video reference picker.
  const inputs = object(shot.visual).characterInputs;
  const detail = views.detailOnly(shot) ||
    Array.isArray(inputs) && inputs.length > 0 && inputs.every(person => ['hands_only','body_only'].includes(text(object(person).visibility)));
  const noPerson = detail || views.withoutPeople(shot);
  const framingCamera = detail ? {...camera, view:{...object(camera.view), subjectType:'detail'}} : camera;
  const timedFraming = text(object(shot.timeline).framing);
  if (timedFraming && frame.size) {
    const conflicts = views.framingConflicts(frame.size, {subjectType:object(framingCamera.view).subjectType}, views.openingFraming(timedFraming), noPerson);
    if (conflicts.length) throw new Error(`shot_framing_conflict: ${shot.id || 'shot'} timeline.framing conflicts with size ${frame.size}. Revise its opening crop and keep the remaining composition notes. ${conflicts.join('. ')}`);
  }
  const picked = (Array.isArray(plan.techniques) ? plan.techniques : []).map(object).map(t => ({
    id: text(t.id), from: text(t.from), to: text(t.to), on: text(t.on), entry: catalogue.byId[text(t.id)],
  }));
  const settle = cameraLanding(camera), moveWords = cameraMoveWords(camera);
  const rack = picked.find(t => t.entry?.fields.focus);
  if (!previousDepth) {
    const errors = contract.shotDepthErrors(shot);
    if (errors.length) throw new Error('shot_depth_invalid: '+shot.id+' '+errors.join('. '));
  }
  const guides = (shot as Shot).visual?.guideFrames ?? [];
  const opening = guides.find(g=>g.cameraAnchor==='start' || g.triggers?.includes('opening'))?.imageDirection?.focus;
  const receiving = rack && !previousDepth ? rackTiming(shot as Shot) : undefined;
  const landing = (receiving?.guide ?? guides.find(g=>g.cameraAnchor==='end'))?.imageDirection?.focus;
  const arrival = !previousDepth && rack && landing ? ' After the pull, keep ' +
    (Array.isArray(landing) ? landing.join(' and ') + ' sharp together' : landing + ' sharp') + '.' : '';
  const focusWords = !rack ? '' : sentence((rack.from && rack.to ? `Rack focus from ${rack.from} to ${rack.to}` : rack.entry.label.en) +
    (rack.on ? ', cued by ' + rack.on : '')) + arrival;
  const size = words.frameSizeWords(frame.size, framingCamera, noPerson, frame.cutRole, plan.framing || plan.composition) || (!viewWords && frame.crop) || '', angle = directions().anglePhrase(frame.angle, camera.rollDeg);
  const sizeWords = sentence(size || ''), angleWords = sentence(angle || '');
  const framing = sentence([concise ? size?.split(',')[0] : size, angle, ...directions().framingTerms(shot)].filter(Boolean).join(', '));
  const orientation = directions().resolveCameraOrientation(shot);
  const { angleText: angleMaintain, rollText: rollMaintain } = directions().orientationParts(orientation);
  const orientationMaintain = [angleMaintain, rollMaintain].filter(Boolean).join(' ');
  // A still may pick out a detail within a wider band of sustained action.
  const firstTarget = opening ?? rack?.from;
  const initial = !previousDepth && firstTarget && (rack || !plan.depth)
    ? contract.guideDepth(object(plan.depth).mode,firstTarget,rack) : plan.depth;
  const depth = contract.depthText(initial, previousDepth);
  const planned = object(plan.depth);
  const openingNote = !previousDepth && !rack && depth && plan.depth && opening &&
    JSON.stringify(opening)!==JSON.stringify(planned.planes ?? planned.focus)
    ? ' '+sentence('Opening focus detail: '+(Array.isArray(opening) ? opening.join(' and ') : opening)) : '';
  const depthWords = sentence(depth && rack ? 'Opening focus. ' + depth : depth) + openingNote;
  // Viewpoint and framing techniques were previously displayed as icons but omitted from shot_prompt.
  const other = picked.filter(t => t.entry && ['camera', 'framing'].includes(t.entry.category) &&
    !t.entry.fields.movement && !t.entry.fields.focus && !t.entry.fields.size && !t.entry.fields.angle && !(viewWords && t.entry.fields.viewpoint));
  const accentWords = other.map(t => sentence(t.entry.fields.accent && t.entry.prompt ? t.entry.prompt.replace('{cue}', t.on || t.entry.fields.cue) : t.entry.instruction));
  const framingLock = contract.antiRecenteringLock ? contract.antiRecenteringLock(plan.framing) : '';
  const lightingLock = contract.lightingLockText ? contract.lightingLockText(plan.lighting) : '';
  const openingView = [...new Set([bearingWords(plan.coverage), viewWords || (text(camera.framing) ? sentence(concise ? text(camera.framing) : `Opening composition: ${text(camera.framing)}`) : ''),
    lockWords && !viewWords.includes(lockWords) ? lockWords : '',
    framingLock,
    directions().opticsWords(camera), text(object(plan.space).layout), text(object(plan.space).facing),
    contract.framingText ? contract.framingText(plan.framing, { subject: text(object(camera.view).subjectId) }) : '',
    !plan.framing ? contract.compositionText(plan.composition) : '', contract.eyelineText(plan.eyeline),
    !viewWords && camera.rear && !other.some(t => t.entry.fields.viewpoint === 'rear') ? 'View the subject from behind.' : '',
    !viewWords && camera.pov && !other.some(t => t.entry.fields.viewpoint === 'pov') ? sentence(`Point of view: ${text(camera.pov) || 'the named character'}`) : '',
  ].filter(Boolean))];
  return { viewWords, lockWords, lightingLock, picked, movement, settle, moveWords, rack, focusWords, sizeWords, angleWords, framing, depthWords, other, accentWords, openingView, orientationMaintain, angleMaintain, rollMaintain };
}

type ResolvedAttribute = { value: string; source: 'scene' | 'shot' | 'carry'; id?: string; speed?:string; planned?:boolean; reason?:string; wording?:string;
  route?: {technique:string; cue:string; target:string; path?:string; end?:string; landing?:string; speed?:string; amplitude?:string; scale?:number} };
type ResolvedRows = Record<string, ResolvedAttribute>;
const directions = () => load('../../skills/storyboard/references/scene-direction.js') as {
  openingSoundWords(card:unknown):string;
  anglePhrase(angle:unknown, rollDeg?:unknown):string;
  rollWords(rollDeg:unknown, asDutch?:boolean):string;
  resolveCameraOrientation(card:unknown, scene?:unknown):Record<string,unknown>;
  orientationParts(orientation:unknown):{angleText:string; rollText:string};
  orientationWords(orientation:unknown, context?:{mode?:string}):string;
  framing(card:unknown): {size:string;angle:string;rollDeg?:number;crop:string;cutRole:string;viewpoint:string}; framingTerms(card:unknown): string[]; opticsWords(camera:unknown): string;
  cameraSetup(card:unknown, row:ResolvedAttribute|undefined):ShotCameraSetup;
  resolve(scene: unknown, cards: unknown[]): { defaults:ResolvedRows; common:ResolvedRows; shots:ResolvedRows[] };
  notes(card: unknown, accept:(cue:string)=>boolean, visualOnly:boolean, concise?:boolean, scenePrompt?:boolean, productionOnly?:boolean, untimed?:boolean): {actions:string[]; fallback:string[]; motion:string[]; blocking:string; sound:string; end:string; beats:string[]};
  withCameraDefaults(cards:Record<string,unknown>[], scenes:unknown): Record<string,unknown>[];
  labels:Record<string, [string,string]>; movement(id: string): string | undefined;
};
/** Bind timed native cues to the numbered shots in the actual adapter prompt. */
export function withOpeningSoundCues(prompt:string, cards:Record<string,unknown>[]) {
  // Prompt drafts can be saved from a previous request. Refresh the compiler's cue rows
  // when the director moves or clears one, keeping the author's own paragraphs.
  const base = prompt.split('\n').filter(line => !/^Opening sound for shot \d+\. (?:As this shot opens|[\d.]+ seconds after this shot opens): /.test(line)).join('\n');
  const required = cards.flatMap((card,index) => {
    const words = directions().openingSoundWords(card);
    const line = 'Opening sound for shot ' + (index + 1) + '. ' + words;
    return words ? [line] : [];
  });
  return [base,...required].join('\n');
}
export function resolvedDirection(scene: unknown, cards: unknown[]) { return directions().resolve(scene, cards); }
/** Fresh takes must use the shot order and camera lines the director last approved. */
export function checkStoredCamera(prompt:string, owner:unknown, cards:Record<string,unknown>[], h3AddsPlannedMoves = false, wording?:string) {
  const rows = resolvedDirection(owner,cards).shots;
  const setups = cards.map((card,i) => microSetup(directions().cameraSetup(card,rows[i].camera),wording));
  checkDraftCamera(prompt,setups,rows.map(row => h3AddsPlannedMoves && !!row.camera?.planned));
}

/** A stored prompt words its micro moves for the model the episode saved. */
export function microSetup<T extends ShotCameraSetup>(setup: T, wording?: string): T {
  return wording && setup.amplitude === 'micro' ? {...setup, wording} : setup;
}
export function checkDraftCamera(prompt:string, setups:ShotCameraSetup[], suppliedByAdapter:boolean[] = []) {
  const bound = bindDraftCamera(prompt,setups);
  if (hasBoundCamera(prompt)) {
    if (bound !== prompt) throw new Error('scene_camera_stale: save the prompt with the current shot camera directions before planning a new take.');
    return;
  }
  if (!setups.some(shot => shot.movement)) return;
  const sameMovement = setups.every(shot => shot.movement === setups[0].movement);
  const sections = cameraPromptSections(prompt,setups.length,sameMovement)!;
  for (const [i,shot] of setups.entries()) {
    if (!shot.movement || suppliedByAdapter[i]) continue;
    const movement = shot.technique && directions().movement(shot.technique) || shot.movement;
    const words = sections[i];
    const missing = heldMove.test(movement) ? !cameraPredicates(words).some(holdsCamera) : cameraDrift(words,movement) === 'missing';
    if (missing) throw new Error('scene_camera_missing: save the current camera direction for shot ' + (i+1) + ' (' + shot.shotId + ') before planning a new take.');
  }
}
export function framesSpeakingFace(card: Record<string,unknown>, speaker: string): boolean {
  const plan = object(card.shot), camera = object(object(card.visual).camera), view = object(camera.view);
  const frame = directions().framing(card), composition = object(plan.composition);
  const views = load('../../skills/storyboard/references/shot-view.js');
  if (frame.cutRole || plan.cutType === 'insert' || frame.viewpoint === 'rear' || view.viewerId === speaker ||
      (view.subjectId && view.subjectId !== speaker) || (composition.subject && composition.subject !== speaker)) return false;
  if (!camera.view) {
    if (!frame.size && frame.crop && !composition.subjectKind) return false;
    if (frame.viewpoint === 'ots' && composition.subject !== speaker) return false;
    const techniques = Array.isArray(plan.techniques) ? plan.techniques.map(item => object(item).id) : [];
    if (camera.rear || camera.pov || techniques.includes('camera.rear') || techniques.includes('camera.pov')) return false;
  }
  if (frame.viewpoint === 'pov' && view.subjectId !== speaker) return false;
  if (composition.subjectKind && composition.subjectKind !== 'face') return false;
  const noPerson = !composition.subjectKind && view.subjectId !== speaker && views.withoutPeople(card);
  return views.subjectKind(camera.view, frame.size, noPerson, frame.cutRole) === 'person';
}
export function withSceneCamera(shot:Record<string,unknown>, scenes:unknown, wording?:string) {
  const card = directions().withCameraDefaults([shot], scenes)[0], camera = object(object(card.visual).camera);
  const worded = wording && camera.amplitude === 'micro' ? {...card, visual:{...object(card.visual), camera:{...camera, wording}}} : card;
  return load('../../skills/_shared/scene-acting.js').withThoughtClock(worded, scenes);
}
export function attributeWords(key: string, row: ResolvedAttribute, camera: Record<string,unknown> = {}) {
  if (key === 'soundPerspective') return row.value === 'near' ? 'Sound perspective: close to the subject.' : 'Sound perspective: hear the whole room.';
  if (key === 'camera' && row.route) return cameraMoveWords({...row.route, movement:row.value, wording:row.wording}) + ' ' + sentence('Final composition: ' + cameraLanding(row.route));
  if (key === 'cameraPolicy') return sentence(row.value);
  if (key === 'camera') return row.id || row.source === 'shot'
    ? cameraMoveWords({...(row.source === 'shot' ? camera : {}), speed:row.speed, movement:row.source === 'shot' ? row.value : directions().movement(row.id!)}) : row.value;
  return nonEnglishOutsideQuotes(row.value) ? '' : sentence(directions().labels[key][1] + ': ' + row.value);
}
export function commonCameraWords(rows: ResolvedRows) {
  return [rows.cameraPolicy?.value, rows.camera && attributeWords('camera',rows.camera)].filter(Boolean).join(' ');
}
export function sceneShotNotes(card: Record<string,unknown>, concise = false, productionOnly = false, untimed = false) {
  const english = (s: string) => s && !nonEnglishOutsideQuotes(s) ? s : '';
  const notes = directions().notes(card, cue => Boolean(english(cue)), true, concise, true, productionOnly, untimed);
  const actions = notes.actions.map(english).filter(Boolean);
  // A continuous shot carries these states together. Repeating its final pose
  // ahead of the opening state can make the model replay the action.
  const states = card.moments as {visible:string}[] | undefined;
  const blocking = states?.[0]?.visible === notes.blocking ? '' : english(notes.blocking);
  const end = states?.at(-1)?.visible === notes.end ? '' : english(notes.end);
  return { action:actions.join(' ') || notes.fallback.map(english).find(Boolean) || '', sound:english(notes.sound), blocking,
    end, beats:[...notes.beats, ...notes.motion].map(english).filter(Boolean) };
}
/** What a sentence of a shot's picture direction is, so a scene over its model's prompt cap can let the optional ones go. */
export type VisualPartKind = 'framing' | 'view' | 'focus' | 'depth' | 'accent' | 'camera' | 'lighting_lock' | 'design' | 'space' | 'settle' | 'expression' | 'end';
export function shotVisualParts(shot: Record<string,unknown>, rows:ResolvedRows, common:ResolvedRows, end:string, framing?:string, concise = false, localized=false, previousDepth=false, lightingLock?:string) {
  const dir = shotVisualDirection(shot, concise, previousDepth), visual = object(shot.visual), camera = object(visual.camera);
  if (!localized && [dir.depthWords,dir.focusWords].some(words=>words && nonEnglishOutsideQuotes(words)))
    throw new Error('video_prompt_language: '+shot.id+' write optical targets in English for this video route.');
  const expression = expressionWords(shot);
  // Keep an authored opening once if the timeline and structured view describe the identical crop.
  const crop = text(object(camera.view).crop).replace(/[.\s]+$/, '');
  const repeatsCrop = (value: unknown) => !!crop && text(value).replace(/[.\s]+$/, '') === crop;
  // Attention is an optional design note; shot lighting and lighting_lock stay protected past Step 2.
  const rowKind = (key: string): VisualPartKind => key === 'camera' ? 'camera' : key === 'attention' ? 'design' : key === 'shotLight' ? 'lighting_lock' : 'space';
  const hasLock = Boolean(lightingLock && lightingLock.trim());
  const parts: {kind: VisualPartKind; text: unknown}[] = [{kind:'framing', text:repeatsCrop(framing) ? '' : framing}, {kind:'framing', text:dir.framing},
    ...dir.openingView.map(text => ({kind:'view' as const, text})),
    ...(dir.lightingLock ? [{kind:'lighting_lock' as const, text:dir.lightingLock}] : []),
    ...(previousDepth ? [{kind:'focus',text:dir.focusWords},{kind:'depth',text:dir.depthWords}] as const :
      [{kind:'depth',text:dir.depthWords},{kind:'focus',text:dir.focusWords}] as const),
    ...dir.accentWords.map(text => ({kind:'accent' as const, text})),
    ...Object.entries(rows).filter(([key, row]) => key !== 'soundPerspective' && !common[key] &&
      !(hasLock && (key === 'lighting' || key === 'shotLight')) &&
      !(key === 'continuityChange' && heldMove.test(text(camera.movement)) && repeatsCrop(row.value))).map(([key,row]) => ({kind:rowKind(key), text:attributeWords(key,row,camera)})),
    ...(hasLock ? [{kind:'lighting_lock' as const, text: lightingLock!.trim()}] : []),
    {kind:'settle', text:dir.settle && sentence('Closing frame: ' + dir.settle)}, {kind:'expression', text:expression && sentence('Expressions: ' + expression)},
    {kind:'end', text:end && sentence('End on ' + end)}];
  const seen = new Set<string>();
  return parts.filter((part): part is {kind: VisualPartKind; text: string} => typeof part.text === 'string' && Boolean(part.text) &&
    (localized || !nonEnglishOutsideQuotes(part.text)) && !seen.has(part.text) && Boolean(seen.add(part.text)));
}
export function shotVisualWords(shot: Record<string,unknown>, rows:ResolvedRows, common:ResolvedRows, end:string, framing?:string, concise = false, lightingLock?:string) {
  return shotVisualParts(shot, rows, common, end, framing, concise, false, false, lightingLock).map(part => part.text).join(' ');
}

/** Compile a legacy single-card request from current values. Never writes the board. */
export function compileVideoPrompt(shot: Record<string, unknown>, source: VideoPromptSource, names: Record<string, string> = {}, options: PromptOptions = {}) {
  const plan = object(shot.shot), visual = object(shot.visual), frames = object(visual.frames), camera = object(visual.camera);
  const msr = frames.mode === 'reference';
  const { viewWords, lockWords, picked, movement, settle, moveWords, rack, focusWords, sizeWords, angleWords, framing, depthWords, accentWords, openingView, orientationMaintain, angleMaintain, rollMaintain } = shotVisualDirection(shot);
  const lines = (Array.isArray(shot.narration) ? shot.narration : []).map(object);
  const mode = options.mode ?? (lines.some(line => line.delivery === 'on_screen' || line.delivery === 'off_screen') ? 'native' : 'voiceover');
  // Legacy previews can omit a delivery. Check the cues they do supply.
  if (mode === 'native') for (const line of lines) {
    if (!text(line.tts)) continue;
    const issue = actingTextIssue(object(line.acting));
    if (issue) throw new Error(issue);
  }
  const design = object(plan.videoDesign);
  const motion = object(design.motion);
  const states = [...new Set((Array.isArray(motion.beats) ? motion.beats : []).map(beat => text(object(beat).state)).filter(Boolean))];
  const performance = planVideoPerformance(shot, { ...options, mode });
  const acting = load('../../skills/_shared/scene-acting.js') as { performanceBeats(plan: unknown[], mode: string, dialogue: boolean, options?: { brief?: boolean }): string[]; VIDEO_TEXT_POLICY: string };
  const beats = acting.performanceBeats(performance.performance, mode, !msr && !options.bindDialogueSeparately);
  const worn = expressionWords(shot, names);
  // Cast seen without a line and unnamed extras (shot_characters): the opening picture carries them, the prompt keeps them.
  const called = (id: string) => names[id] && !nonEnglishOutsideQuotes(names[id]) ? names[id] : id;
  const seen = (Array.isArray(visual.bystanders) ? visual.bystanders : []).map(text).filter(Boolean), extras = text(visual.extras);
  // The action is said once: when an action beat carries the same words with its timing, the beat says it.
  const plain = (value: unknown) => text(value).replace(/[.\s]+$/, '').toLowerCase();
  const actionInBeat = performance.performance.some(event => event.kind === 'action' && plain(event.videoDirection || event.text) === plain(source.action));
  // Each sentence carries the step at which a prompt over the adapter's limit lets it go: 1 the design notes and
  // visible states, 2 optional acting fields (brief beats), 3 the expressions. 0 never goes — the camera move
  // and its closing frame stay, since a prompt rewritten by hand to fit lost exactly those (mochi_bo, 2026-11-20).
  const attributes = options.sceneAttributes ?? resolvedDirection({}, [shot]).shots[0];
  const shared = Object.entries(attributes).filter(([key]) => !['camera', 'soundPerspective', 'continuityChange'].includes(key)).map(([key, row]) => attributeWords(key, row));
  const listening = attributes.soundPerspective && attributeWords('soundPerspective', attributes.soundPerspective);
  const parts = (step: number): string[] => [
    ...shared,
    msr ? framing : 'Start from the given first frame.',
    !msr ? orientationMaintain : '',
    msr ? depthWords : '', moveWords, settle ? sentence(`Closing frame: ${settle}`) : '', focusWords,
    // A beat accent (speed ramp, impact shake) names the moment it fires on.
    ...accentWords, ...openingView,
    actionInBeat ? '' : sentence(source.action),
    seen.length ? sentence(`The opening picture also shows ${seen.map(called).join(' and ')}, who ${seen.length > 1 ? 'stay' : 'stays'} in the frame and never speaks`) : '',
    extras ? sentence(`Unnamed people in the frame: ${extras}`) : '',
    ...(step >= 1 ? [] : ['before', 'after', 'continuity'].map(key => text(design[key]) ? sentence(`${key}: ${text(design[key])}`) : '')),
    ...(step >= 1 ? [] : states.filter(state => ![source.action, design.before, design.after, design.continuity].includes(state)).map(state => sentence(`Visible state: ${state}`))),
    !lines.length && beats.length ? 'Perform the planned action without invented speech or voiceover.' : '',
    ...(step >= 2 ? acting.performanceBeats(performance.performance, mode, !msr && !options.bindDialogueSeparately, { brief: true }) : beats),
    // The model's default face is pleasant; the authored state has to be named and held (LTX guide: physical cues, state after the action).
    worn && step < 3 ? sentence(`Expressions, held to the last frame unless the action changes them: ${worn}`) : '',
    frames.mode === 'first_last' ? sentence(`End on the given last frame${source.end ? ': ' + source.end : ''}`) : source.end ? sentence(`End on ${source.end}`) : '',
    listening,
    sentence(`Audio: ${source.sound ? source.sound + (/\b(music|soundtrack|score|bgm|melody|orchestral|song)\b/i.test(source.sound) ? '' : ', no music') : 'no music'}`),
    acting.VIDEO_TEXT_POLICY,
  ].filter(Boolean);
  const limit = options.maxCharacters, dropped = ['design notes and visible states', 'optional acting fields of the beats', 'expressions'];
  let step = 0, prompt = parts(0).join(' ');
  while (limit && prompt.length > limit && step < dropped.length) prompt = parts(++step).join(' ');
  const fitWarnings = !limit || !step ? [] : [prompt.length > limit
    ? `prompt_over_limit: ${prompt.length} characters after leaving out the ${dropped.slice(0, step).join(', ')}; the adapter takes ${limit}. Shorten the action, end or sound in shot_prompt`
    : `prompt_fitted: left out the ${dropped.slice(0, step).join(', ')} to fit the adapter's ${limit} characters; the camera, action and lines are whole`];
  // The shot compiler can also preview several deliveries. The native line is allowed
  // to have the same words as a thought; inspect the authored direction before adding it.
  for (const value of [source.action, source.end, source.sound]) if (value) checkVoiceoverDirection(value, lines);
  if (mode === 'voiceover') checkVoiceoverDirection(prompt, lines, true);
  const foreign = nonEnglishOutsideQuotes(prompt);
  if (foreign && options.validateLanguage !== false) throw new Error(`video_prompt_language: "${foreign}" sits outside quotation marks; write action and direction in English`);
  const bindings: DirectionBinding[] = [
    { attribute: 'render', value: object(plan.render).mode, via: 'adapter' },
    { attribute: 'size', value: plan.size, via: !sizeWords ? 'unmapped' : msr ? 'prompt' : 'image', instruction: sizeWords },
    { attribute: 'angle', value: plan.angle, via: !angleWords ? 'unmapped' : (msr || !!angleMaintain || (plan.angle === 'dutch' && !!rollMaintain)) ? 'prompt' : 'image', instruction: msr ? angleWords : (angleMaintain || (plan.angle === 'dutch' ? rollMaintain : '') || angleWords) },
    { attribute: 'rollDeg', value: camera.rollDeg, via: (msr || !!rollMaintain) ? 'prompt' : 'image', instruction: msr ? (directions().rollWords(camera.rollDeg) || undefined) : (rollMaintain || directions().rollWords(camera.rollDeg) || undefined) },
    { attribute: 'arrangement', value: plan.arrangement, via: msr ? 'prompt' : 'image' },
    { attribute: 'cutRole', value: plan.cutRole, via: msr ? 'prompt' : 'image' },
    { attribute: 'optics', value: directions().opticsWords(camera) || undefined, via: 'prompt' },
    { attribute: 'soundPerspective', value: attributes.soundPerspective?.value, via: 'prompt', instruction: listening },
    { attribute: 'view', value: camera.view, via: 'prompt', instruction: [viewWords, lockWords && !viewWords.includes(lockWords) ? lockWords : ''].filter(Boolean).join(' ') },
    { attribute: 'move', value: camera, via: movement ? 'prompt' : 'unmapped', instruction: moveWords },
    { attribute: 'focus', value: rack ? { id: rack.id, from: rack.from, to: rack.to, ...(rack.on ? {on:rack.on} : {}) } : undefined, via: 'prompt', instruction: focusWords },
    { attribute: 'depth', value: plan.depth, via: msr ? 'prompt' : 'image', instruction: depthWords },
    { attribute: 'framePlan', value: frames.mode, via: 'adapter' },
    ...picked.map((t): DirectionBinding => ({ attribute: 'technique', value: t.id,
      via: !t.entry ? 'unmapped' : t.entry.category === 'character' ? 'image' : t.entry.category === 'timing' ? 'guidance' :
        t.entry.category === 'framing' || t.entry.fields.angle ? (msr ? 'prompt' : 'image') : 'prompt',
      instruction: t.entry?.instruction })),
    { attribute: 'transition', value: shot.transition, via: 'assembly' },
    ...(beats.length ? [{ attribute: 'performance', value: performance, via: 'prompt' as const, instruction: beats.join('\n') }] : []),
  ];
  return { prompt, performance, directionBindings: bindings.filter(b => b.value !== undefined), warnings: [
    ...performance.warnings, ...fitWarnings,
    ...(cameraDrift([source.action, source.end].filter(Boolean).join('\n'), movement) === 'contradicted'
      ? ['camera_move_contradicted: shot_prompt action or end conflicts with the camera direction. Reconcile the action cue and landing with visual.camera.'] : []),
    // An unchosen move leaves the camera to the model; on mochi_bo 29 of 33 shots of one episode went out so.
    ...(movement || options.cameraUnset ? [] : ['camera_move_unset: no camera move is chosen, so the video model decides the camera — set shot_icons move (camera.static for a deliberate hold)']),
    ...(movement && cameraMoveUnknown(movement) ? [cameraMoveUnknownWarning(movement)] : []),
    ...bindings.filter(b => b.value !== undefined && b.via === 'unmapped' && b.attribute !== 'move').map(b => `No prompt mapping for ${b.attribute}: ${JSON.stringify(b.value)}`),
    ...(rack && !(rack.from && rack.to) ? ['the rack focus names no subjects — give focus.from and focus.to in shot_icons'] : []),
  ] };
}

/** Rebuild only from the planned camera and typed residual, never a saved prefix. */
export function protectedCameraDraft(owner:unknown,card:Record<string,unknown>,residual:string,wording?:string){
  const rows=resolvedDirection(owner,[card]).shots;
  return bindDraftCamera(residual,[microSetup(directions().cameraSetup(card,rows[0].camera),wording)]);
}
