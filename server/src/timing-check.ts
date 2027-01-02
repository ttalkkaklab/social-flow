import { createRequire } from 'node:module';
import type { Board, Scene, Finding, Shot } from './storyboard.js';
import { requireReadyProject } from './project.js';
import { GENAI_SCENE_MODELS, genaiExtendFrames, genaiSceneFrames, genaiV2Resolution } from './genai-frames.js';
import { assessVideoDuration, modelTiming, timingCatalog, acceptsLocalModel } from './duration-check.js';
import { unplacedLettering } from './shot-lettering.js';
export { assessVideoDuration } from './duration-check.js';

const load = createRequire(import.meta.url);
const shared = '../../skills/_shared/video-selection.js';
const structurePath = '../../skills/storyboard/references/structure-contract.js';
const partsPath = '../../skills/storyboard/references/scene-parts.js';
const shotVideo = () => load('../../skills/storyboard/references/shot-video.js');
const actionExchanges = () => load('../../skills/storyboard/references/action-exchanges.js');
const exitHandleSeconds = (owner:Scene):number =>
  load('../../skills/produce/references/edit-plan.js').exitHandleSeconds(owner.exitTransition);
const joinBudget = (maxSeconds:number, handle:number, fps:number) =>
  Math.max(0,maxSeconds - Math.ceil(handle*fps)/fps);
const sceneRouteTool = (engine:string) => Object.entries(timingCatalog().adapters)
  .find(([,a])=>a.engine===engine && a.sceneRoute)?.[0];

interface SceneParts {
  takeKey(sceneNo: number, part?: string): string;
  sceneParts(scene: unknown, cards: {id?: string}[]): {letter: string; shotIds: string[]}[];
  sceneUnits(board: unknown, scene: unknown, cards: {id?: string}[], grouping?:unknown): {key: string; shotIds: string[]}[];
  partView<T>(board: T, sceneNo: number, letter?: string, grouping?:unknown): T;
}
const sceneParts = () => load(partsPath) as SceneParts;
/** "3" for a scene generated in one call, "3-B" for a part. */
const takeKey = (sceneNo: number, part?: string) => sceneParts().takeKey(sceneNo, part);
interface Selection {
  engine: string; model?: string; resolution?: string; host?: string; operation?: string;
  steps?: number; turbo?: boolean; frameModel?: string; frameSteps?: number; frameTurbo?: boolean;
}
const localH3Shared = () => load('../../skills/_shared/local-h3.js') as {
  isAnyLocalH3Model(id: unknown): boolean;
  localH3Tool(tool: unknown): boolean;
  localH3Speaks(tool: string, model: unknown): boolean;
  renderSelection(saved: Selection, route?: { operation?: string; speakers?: string[]; needsReferences?: boolean }): Selection;
};
export const H3_DIRECT_OPERATIONS = new Set(['text', 'image', 'reference']);
export const H3_DIRECT_TOOLS = new Set(['astra_genai_text2video', 'astra_genai_img2video', 'astra_genai_reference']);

/** The adapter a storyboard scene is planned for. On the GenAI engine default storyboard scenes use astra_genai_scene (user directive 2026-11-25);
 * minimax-h3 routes to text2video/image2video/reference2video only when explicitly requested. */
export function sceneVideoTool(selection: Selection, operation = selection.operation, explicit = false, route?: { operation?: string; speakers?: string[]; needsReferences?: boolean }): string | undefined {
  if (selection.engine === 'astra-genai' && selection.model === 'minimax-h3') {
    if (explicit && operation && H3_DIRECT_OPERATIONS.has(operation)) return selectedVideoTool(selection, operation);
    return sceneRouteTool(selection.engine);
  }
  const effective = selection.engine === 'mlx' ? localH3Shared().renderSelection(selection, { ...route, operation }) : selection;
  return sceneRouteTool(effective.engine) ?? selectedVideoTool(effective, operation);
}
export function selectedVideoTool(selection: Selection, operation = selection.operation, route?: { operation?: string; speakers?: string[]; needsReferences?: boolean }): string | undefined {
  const effective = selection.engine === 'mlx' ? localH3Shared().renderSelection(selection, { ...route, operation }) : selection;
  if (operation === 'image' && effective.engine === 'mlx' && effective.model && acceptsLocalModel('ltx_video_generate', effective.model))
    return 'ltx_video_generate';
  if (effective.engine === 'astra-genai') {
    if (operation === 'scene') return 'astra_genai_scene';
    if (operation === 'text') return 'astra_genai_text2video';
    if (operation === 'image') return 'astra_genai_img2video';
    if (operation === 'audio') return effective.model === 'minimax-h3' ? undefined : 'astra_genai_audio2video';
    if (operation === 'reference') {
      return effective.model === 'minimax-h3' ? 'astra_genai_reference' : 'astra_genai_msr';
    }
    return undefined;
  }
  return Object.entries(timingCatalog().adapters).find(([name, a]) => a.engine === effective.engine && a.operation === operation &&
    (a.engine !== 'mlx' || !effective.model || acceptsLocalModel(name, effective.model)))?.[0];
}

export function bindSelection(tool: string, input: Record<string, unknown>, selection: Selection, route?: { operation?: string; speakers?: string[]; needsReferences?: boolean }): Record<string, unknown> {
  const adapter = timingCatalog().adapters[tool];
  if (!adapter || adapter.engine !== selection.engine) throw new Error('model_selection_mismatch: tool does not match selected engine');
  const effective = selection.engine === 'mlx'
    ? localH3Shared().renderSelection(selection, { ...route, operation: adapter.operation })
    : selection;
  const local = timingCatalog().localFrames[tool] || tool === 'mlx_video_generate';
  if (local && effective.model && !acceptsLocalModel(tool, effective.model)) throw new Error('model_selection_mismatch: model does not match video adapter');
  const args = { ...input };
  if (tool === 'astra_audio2video') {
    if (args.maxAttempts !== undefined && args.maxAttempts !== 1)
      throw new Error('Managed ASTRA audio permits one submission per request; reconcile it before creating another attempt');
    args.maxAttempts = 1;
  }
  if (effective.model && tool !== 'astra_genai_msr') {
    if (args.model !== undefined && args.model !== effective.model) throw new Error('model_selection_mismatch: model differs from saved selection');
    args.model = effective.model;
  }
  if (effective.engine === 'mlx' && localH3Shared().localH3Tool(tool)) {
    if (effective.steps !== undefined && args.steps === undefined) args.steps = effective.steps;
    if (effective.turbo !== undefined && args.turbo === undefined) args.turbo = effective.turbo;
  }
  if (selection.resolution && selection.engine === 'astra-genai-desktop' && ['astra_genai_desktop_extend', 'astra_genai_desktop_retake'].includes(tool)) {
    const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
    if (match) {
    const target = { width: Number(match[1]), height: Number(match[2]) };
    if (args.targetResolution !== undefined && JSON.stringify(args.targetResolution) !== JSON.stringify(target)) throw new Error('model_selection_mismatch: targetResolution');
    args.targetResolution = target;
    }
  } else if (selection.resolution && tool !== 'astra_video_retake' && tool !== 'kling_draft_upgrade') {
    if (tool === 'astra_genai_msr' || ['astra','mlx'].includes(selection.engine)) {
      const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
      if (!match) throw new Error('Local selection resolution must be WIDTHxHEIGHT');
      for (const [key, n] of [['width', Number(match[1])], ['height', Number(match[2])]] as const) {
        if (args[key] !== undefined && args[key] !== n) throw new Error('model_selection_mismatch: dimensions');
        args[key] = n;
      }
    } else {
      // Preserve the selected size; historical v2 presets can be invalid on the live backend.
      const resolution = selection.engine === 'astra-genai' ? genaiV2Resolution(selection.resolution) : selection.resolution;
      if (args.resolution !== undefined && args.resolution !== resolution) throw new Error(`model_selection_mismatch: resolution (expected ${resolution})`);
      args.resolution = resolution;
    }
  }
  return args;
}

export type JoinVoice = {mode:'native_all'|'physical'|'external'; limit:number};
export interface SceneTiming {
  joinVoice?: JoinVoice;
  /** Available performance time when this take ends a proposed join. */
  joinMaxSeconds?: number;
  sceneNo: number; part?: string; shotIds: (string | undefined)[]; knownSeconds: number;
  engine?: string; model?: string; resolution?: string; fps?: number; tool?: string; status: string; maxSeconds: number | null; finding?: Finding; reason?: string;
}

export function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)]));
  return value;
}

interface Take {owner:Scene;cards:Shot[]}
type JoinResult = {
  status:'verified'|'incompatible'|'unknown'; stale?:boolean; reason?:string; shotIds:(string|undefined)[];
  tool?:string; operation?:string; fps?:number; maxSeconds?:number|null; joinVoice?:JoinVoice;
};
export interface JoinContext {
  rows:SceneTiming[];
  resolveJoin?:(cards:Shot[])=>JoinResult;
  rowsFor?:(card:Shot)=>SceneTiming[];
  unverified?:(cards:Shot[])=>void;
}

function voicePolicy(tool:string|undefined, selection:Selection, route:{mode:string;external?:boolean}, board:Board,
  nativeSpeech:boolean):JoinVoice|undefined {
  if (!tool) return;
  const policy=modelTiming(tool,selection.model);
  const h3=tool==='astra_genai_scene' && selection.model==='minimax-h3';
  const localH3=localH3Shared().localH3Speaks(tool, selection.model);
  const all=policy?.all || (h3 || localH3) && (nativeSpeech || (board.STORY as {shotBoundaryVersion?:number})?.shotBoundaryVersion===1);
  if (!all && (route.external || route.mode==='conditioned')) return {mode:'external',limit:0};
  if (!all && route.mode!=='reference' && tool!=='astra_genai_scene') return;
  if (policy?.voices>0) return {mode:all?'native_all':'physical',limit:policy.voices};
}

function sameSelection(left:Selection,right:Selection) {
  return JSON.stringify(stable(left))===JSON.stringify(stable(right));
}

// Evaluate the exact proposed union, including off-screen lines that can
// change voice lanes when combined with an on-screen turn.
function joinResolver(board:Board, projected:Map<string,Take>, snapshot:Selection|undefined,
  nativeSpeech:boolean, selectionError?:string):NonNullable<JoinContext['resolveJoin']> {
  const {sceneSpeech,sceneSpeechRoute}=load('../../skills/_shared/scene-cast.js');
  const {candidateView}=load('../../skills/storyboard/references/shot-groups.js');
  const {resolveVideoChoice,videoSlot}=load('../../skills/storyboard/references/production-mode.js');
  const {suppliedFootage}=load('../../skills/storyboard/references/render-routing.js');
  const scenes=new Map(board.STRUCTURE?.scenes.map(scene=>[scene.no,scene]));
  const population=new Map<number,Shot[]>(), ordinal=new Map<Shot,number>();
  const choices=new Map<Shot,Selection>();
  const checked=new Set<number>();
  for (const card of board.SCENES ?? []) {
    if (!card?.scene || ['outro','broll'].includes(card.type ?? '')) continue;
    const members=population.get(card.scene) ?? [];
    ordinal.set(card,members.length);
    members.push(card);
    population.set(card.scene,members);
  }
  return cards=>{
    const shotIds=cards.map(c=>c.id);
    const unknown=(reason:string):JoinResult=>({status:'unknown',reason,shotIds});
    const conflict=(reason:string):JoinResult=>({status:'incompatible',reason,shotIds});
    const scene=scenes.get(cards[0]?.scene ?? -1);
    if (!scene || cards.length<2 || cards.some((c,i)=>c.scene!==scene.no || !ordinal.has(c) ||
        ordinal.get(c)!==ordinal.get(cards[0])!+i || !c.id)) return {...unknown('Current ordered members are unavailable.'),stale:true};
    if (cards.some(c=>suppliedFootage(c) || !shotVideo().isGeneratedShot(scene,c))) return conflict('Separate media routes.');
    if (selectionError) return unknown(selectionError);
    try {
      const selections=cards.map(card=>{
        if (!choices.has(card)) choices.set(card,resolveVideoChoice(board.PRODUCTION ?? {},card,snapshot).selection);
        return choices.get(card)!;
      });
      const selection=selections[0];
      if (selections.some(other=>!sameSelection(selection,other))) return conflict('Different model selections.');
      const slots=cards.map(c=>videoSlot(c) ?? {});
      const explicit=new Set(slots.map(v=>v.tool).filter(Boolean));
      const rates=new Set(slots.flatMap(v=>[v.fps,v.frameRate,scene.videoDirection?.fps ?? v.fps ?? v.frameRate ?? 24]
        .filter(value=>value!=null)));
      if (explicit.size>1 || rates.size>1) return conflict('Different tools or frame rates.');
      const takes=[...new Set(cards.map(c=>projected.get(c.id!)))].filter((t):t is Take=>!!t);
      const members=takes.flatMap(t=>t.cards);
      if (members.length!==cards.length || members.some((card,i)=>card.id!==shotIds[i]) ||
          takes.some(t=>!(t.owner as Scene & {shotUnit?:boolean}).shotUnit))
        return unknown('A proposed join must include every member of each take.');
      if (!checked.has(scene.no)) {
        sceneSpeech(scene,population.get(scene.no),true);
        checked.add(scene.no);
      }
      const candidate:Take=candidateView(scene,takes);
      const route=sceneSpeechRoute(candidate.owner,candidate.cards,selection,false);
      const effective=selection.engine==='mlx'?localH3Shared().renderSelection(selection,route):selection;
      const tool=sceneVideoTool(selection,route.operation,false,route);
      if (!tool) return unknown('No adapter for the combined operation.');
      if (tool==='astra_genai_scene' && !(GENAI_SCENE_MODELS as readonly string[]).includes(String(selection.model)))
        return unknown('Unsupported scene model.');
      if (explicit.size && !explicit.has(tool)) return conflict('The combined operation would change an explicit tool.');
      const joinVoice=voicePolicy(tool,effective,route,board,nativeSpeech);
      const fps=candidate.owner.videoDirection?.fps ?? slots[0].fps ?? slots[0].frameRate ?? 24;
      const args=bindSelection(tool,{fps,frameRate:fps},selection,route);
      const h3Extend=!!candidate.owner.videoDirection?.continuation || slots.some(v=>v.continuation);
      let {maxSeconds}=assessVideoDuration(tool,{...args,h3Extend});
      // H3 spends part of its source frame budget on the outgoing transition.
      // Reserve that handle once, on the last member, before the board ceiling.
      if (maxSeconds && tool==='astra_genai_scene' && selection.model==='minimax-h3') {
        maxSeconds=joinBudget(maxSeconds,exitHandleSeconds(candidate.owner),fps);
        if (maxSeconds<=0) return conflict('The outgoing transition consumes the available frames.');
      }
      const facts={shotIds,tool,operation:route.operation,fps,maxSeconds,joinVoice};
      if (!maxSeconds || takes.some(t=>t.owner.videoDirection?.continuation || t.owner.videoDirection?.audio ||
          t.owner.videoDirection?.sourceVideoPath || t.owner.videoDirection?.motionReferencePaths?.length) ||
          slots.some(v=>v.continuation || v.sourceVideoPath || v.motionReferencePaths?.length))
        return {...facts,status:'unknown',reason:'Confirm the combined operation and media inputs.'};
      const changed=takes.some(t=>{
        const r=sceneSpeechRoute(t.owner,t.cards,selection,false);
        return sceneVideoTool(selection,r.operation,false,r)!==tool;
      });
      if (changed && (selection.operation && selection.operation!==route.operation ||
          !compatibleReferences(tool,effective,candidate)))
        return {...facts,status:'unknown',reason:'Check the combined picture and reference inputs.'};
      return {...facts,status:'verified'};
    } catch (error) {
      return unknown((error as Error).message);
    }
  };
}

function compatibleReferences(tool:string, selection:Selection, candidate:Take) {
  const {owner,cards}=candidate;
  const entry=load('../../skills/_shared/video-catalog.json').adapters.find((row:{tool:string})=>row.tool===tool);
  const inputs=entry?.pictureInputs?.[selection.model ?? '*'] ?? entry?.pictureInputs?.['*'];
  if (!inputs) return false;
  const images=new Set<string>();
  for (const [i,c] of cards.entries()) {
    const v=c.visual as {frames?:{start?:string;end?:string}; references?:unknown[];characterInputs?:unknown[]} | undefined;
    if (c.timeline || v?.references?.length || v?.characterInputs?.length || v?.frames?.start && i ||
        v?.frames?.end && (i!==cards.length-1 || !inputs.end)) return false;
    if (c.referenceImage) images.add(c.referenceImage);
    for (const frame of c.visual?.guideFrames ?? []) if (frame.path) images.add(frame.path);
  }
  if (images.size && inputs.start==='none') return false;
  return images.size+(owner.speakerReferences?.length ?? 0)<=inputs.slots;
}

/** Inspect a proposed board in memory, before it has been saved or any media exists. */
export function sceneTimingContext(board: Board, episode: string, only?: number): JoinContext {
  const {LOCAL_DESKTOP_ENGINE} = timingCatalog();
  const reader = load(shared);
  let snapshot: Selection | undefined, nativeSpeech = false;
  let selectionError: string | undefined;
  try {
    const frozen = reader.readVideoSnapshot(episode);
    snapshot = frozen?.config.models.video;
    nativeSpeech = reader.nativeSpeechSelected(episode, frozen);
    // A newly authored standalone board can live under project settings without an episode snapshot.
    if (!snapshot && ((board.STORY as {scenePlaceVersion?:number})?.scenePlaceVersion === 1 || shotVideo().isShotVideo(board))) {
      try { snapshot = requireReadyProject(episode).config?.models?.video; } catch { /* An unconfigured draft remains provisional. */ }
    }
  } catch (error) { selectionError = (error as Error).message; }
  const {resolveVideoChoice, videoSlot} = load('../../skills/storyboard/references/production-mode.js');
  const {sceneSpeechRoute} = load('../../skills/_shared/scene-cast.js');
  const {shotCoverageSeconds} = load(structurePath) as {shotCoverageSeconds(card: NonNullable<Board['SCENES']>[number], fps: number): number | undefined};
  const {suppliedFootage} = load('../../skills/storyboard/references/render-routing.js');
  const stillsOnly = ['no_video', 'stills_only'].includes(String((board.PRODUCTION as {mode?:string})?.mode));
  const owners = board.STRUCTURE?.scenes;
  if (!Array.isArray(owners) || !Array.isArray(board.SCENES)) return {rows:[]};
  // A scene generated in parts is timed one part, one model call, at a time.
  const takes = owners.filter(owner => owner && (only === undefined || owner.no === only)).flatMap(owner => {
    try {
      const grouping = load('../../skills/storyboard/references/shot-groups.js').readGroups(episode,owner.no);
      const units = sceneParts().sceneUnits(board, owner, (board.SCENES ?? []).filter(card => card?.scene === owner.no),grouping);
      if (units.length) return units.map(({key}) => {
        const view = sceneParts().partView(board, owner.no, key,grouping);
        return {view, owner:view.STRUCTURE!.scenes!.find(row => row.no === owner.no)!, part:key as string | undefined};
      });
    } catch { /* Board writes name an invalid part boundary. */ }
    return [{view:board, owner, part:undefined as string | undefined}];
  });
  const projected=new Map<string,Take>();
  const rows=takes.flatMap<SceneTiming>(({view:board, owner, part}) => {
    const members = (board.SCENES ?? []).filter(card => card?.scene === owner.no && (!owner.render || !['outro','broll'].includes(card.type)));
    const cards = members.filter(card => (!owner.render || !suppliedFootage(card)) && (card.shot?.render?.mode === 'generated_video' ||
      (!stillsOnly && !card.shot?.render?.mode)));
    if (!cards.length || cards.every(card => suppliedFootage(card))) return [];
    const shotIds = members.map(card => card.id);
    const take = {owner,cards};
    for (const card of cards) if (card.id) projected.set(card.id,take);
    const fps = owner.videoDirection?.fps ?? 24;
    const durations = members.map(card => shotCoverageSeconds(card, fps));
    const sum = durations.reduce<number>((total, n) => total + (n ?? 0), 0);
    const knownSeconds = Number(sum.toFixed(9));
    const base = {sceneNo: owner.no, ...(part ? {part} : {}), shotIds, knownSeconds};
    const where = 'scene ' + takeKey(owner.no, part);
    if (cards.length !== members.length)
      return [{...base, status:'mixed_media', maxSeconds:null, reason:'This scene includes footage on a separate edit route.'}];
    let finding: Finding | undefined;
    try {
      if (selectionError) throw new Error(selectionError);
      const choices: Selection[] = cards.map(card => resolveVideoChoice(board.PRODUCTION ?? {}, card, snapshot).selection);
      const selection = choices[0];
      if (choices.some(choice => !sameSelection(choice,selection))) {
        throw new Error('scene_video_selection_conflict: scene members select different video models or operations');
      }
      const route = sceneSpeechRoute(owner, cards, selection, false);
      const effective = selection.engine === 'mlx' ? localH3Shared().renderSelection(selection, route) : selection;
      const tool = sceneVideoTool(selection, route.operation, false, route);
      if (tool === 'astra_genai_scene' && !(GENAI_SCENE_MODELS as readonly string[]).includes(String(selection.model)))
        throw new Error('scene_mode_model_unsupported: ' + selection.model);
      const joinVoice = voicePolicy(tool,effective,route,board,nativeSpeech);
      const video = videoSlot(cards[0]);
      const args = tool ? bindSelection(tool, {fps:owner.videoDirection?.fps ?? video?.fps ?? video?.frameRate ?? fps,
        frameRate:owner.videoDirection?.fps ?? video?.frameRate ?? fps}, selection, route) : {};
      // Frame-quantized input may add up a few ULPs above an exact legal endpoint.
      const pacing = tool === 'astra_genai_scene' && selection.model === 'minimax-h3' ? owner.videoDirection?.h3Pacing : undefined;
      // Pacing chooses the take's length. It never shortens what the board asks one request to hold.
      const h3 = tool === 'astra_genai_scene' && selection.model === 'minimax-h3';
      const h3Extend = h3 && Boolean(owner.videoDirection?.continuation || cards.some(card => (card.visual as { video?: { continuation?: unknown } } | undefined)?.video?.continuation));
      const handle = h3 ? exitHandleSeconds(owner) : 0;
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
          const start = i && run <= fit.maxSeconds! && !actionExchanges().exchangeAt(owner, cards, i) ? [shotIds[i] + ' (A ' + Number(run.toFixed(2)) + ' s)'] : [];
          run += seconds ?? 0;
          return start;
        });
        finding = {level:'bad', code:'scene_duration_exceeded', where,
          what:'scene_duration_exceeded: ' + where + ' (' + shotIds.join(', ') + ') needs at least ' + knownSeconds +
            's' + (handle ? ' plus ' + handle + 's of outgoing picture' : '') + '; ' + (selection.model ?? selection.engine) + ' allows ' + fit.maxSeconds + 's for one request. ' +
            (part && shotVideo().isShotVideo(board) ? 'One shot is one model call here: shorten it or cut it into two shots at a completed action.'
              : part ? 'Move its part boundaries or add a part with story_scene parts.'
              : 'Generate it in parts: give story_scene parts the shot where part B starts, at a completed action, reaction or thought' +
                (starts.length ? '. Part A fits one call when B starts at ' + starts.join(', ') + '.' : '.'))};
      }
      if (part && tool === 'astra_genai_scene' && shotVideo().isShotVideo(board)) {
        // A native episode voices every delivery. Any other leaves narration out and may play its speech over the picture.
        const native = h3 && (nativeSpeech || (board.STORY as {shotBoundaryVersion?:number} | undefined)?.shotBoundaryVersion === 1);
        const voices = !native && route.external ? [] : [...new Set(cards.flatMap(card => card.narration ?? [])
          .filter(line => line.tts?.trim() && line.speaker && (native || line.delivery !== 'voiceover')).map(line => line.speaker))];
        const {maxReferencedCharacters} = load('../../skills/_shared/genai-scene-limits.json') as {maxReferencedCharacters:number};
        if (voices.length > maxReferencedCharacters) {
          const what = 'scene_cast_exceeded: ' + where + ' gives lines to ' + voices.join(', ') + '; ' + selection.model + ' voices at most ' +
            maxReferencedCharacters + ' speakers in one call, so video_plan refuses it. Split the shot where the speaker changes.';
          // A shot that is also too long is split once, so both reasons go in the finding that blocks.
          finding = finding ? {...finding, what:finding.what + ' ' + what} : {level:'warn', code:'scene_cast_exceeded', where, what};
        }
        const quoted = h3 && !finding ? cards.map(card => ({id:card.id, ...unplacedLettering(card as Shot)})).find(row => row.camera.length || cards.length === 1 && row.action.length) : undefined;
        if (quoted) {
          const words = (list:string[]) => list.map(text => '"' + text + '"').join(', ');
          const notes = [
            quoted.camera.length && 'camera_quotes_text: ' + quoted.id + ' quotes ' + words(quoted.camera) + ' in its camera direction or landing, and video_plan can read a quotation there as speech. Describe the line or the object without quotation marks. Quote visible words in the action.',
            cards.length === 1 && quoted.action.length && 'visible_text_undeclared: ' + quoted.id + ' quotes ' + words(quoted.action) + ' in its action or moments, and prompt_write reads that as speech. List words the viewer reads in shot_prompt.visibleText.',
          ].filter(note => typeof note === 'string');
          finding = {level:'warn', code:quoted.camera.length ? 'camera_quotes_text' : 'visible_text_undeclared', where, what:notes.join(' ')};
        }
      }
      let status: string = fit.status;
      if (fit.status === 'fits') {
        if (!pacing && !owner.videoDirection?.durationSeconds && durations.some(n => n === undefined)) status = 'timing_unknown';
        else if (cards.some(card => suppliedFootage(card))) status = 'mixed_media';
        else if (['astra-genai-desktop', LOCAL_DESKTOP_ENGINE].includes(selection.engine)) status = 'limits_unknown';
      }
      return [{...base, knownSeconds:Number(need.toFixed(9)), engine:selection.engine, model:selection.model,
        resolution:selection.resolution, fps, tool, status, maxSeconds:fit.maxSeconds,
        ...(handle && fit.maxSeconds && {joinMaxSeconds:joinBudget(fit.maxSeconds,handle,fps)}),
        ...(joinVoice && {joinVoice}), finding}];
    } catch (error) {
      const reason = (error as Error).message;
      const code = reason.split(':')[0];
      if (['scene_video_selection_conflict','scene_video_fps'].includes(code))
        finding = {level:'bad', code, where, what:reason};
      return [{...base, status:'not_verified', maxSeconds:null, finding, reason}];
    }
  });
  const index=new Map<string,SceneTiming[]>();
  for (const row of rows) for (const id of row.shotIds) {
    const key=JSON.stringify([row.sceneNo,id]);
    const list=index.get(key) ?? [];
    list.push(row);
    index.set(key,list);
  }
  return {rows,rowsFor:card=>card.id ? index.get(JSON.stringify([card.scene,card.id])) ?? [] : [],
    resolveJoin:joinResolver(board,projected,snapshot,nativeSpeech,selectionError)};
}

export function sceneVideoTiming(board: Board, episode:string, only?:number) {
  return sceneTimingContext(board,episode,only).rows;
}

// Collect once per planning surface. Execution and assembly sign their own
// findings and never receive these extra editorial questions.
export function joinReview(context?:JoinContext, rows:SceneTiming[]=[]) {
  const ids=new Set<string>();
  const joinContext:JoinContext={rows,...context,unverified:cards=>{
    for (const card of cards) ids.add(card.id ?? 'new shot');
  }};
  function notice(where:string):Finding[] {
    return !ids.size ? [] : [{level:'warn',code:'cut_capacity_unverified',where,
      what:'cut_capacity_unverified: verify duration, delivery and voice capacity for '+[...ids].join(', ')+
        ' before treating a proposed join as one model request.'}];
  }
  return {joinContext,notice};
}
