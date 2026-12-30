import { createHash } from 'node:crypto';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
import { projectMusic, requireReadyProject } from './project.js';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { lyriaMusicRoute, MUSIC_ADAPTERS, MUSIC_MODELS, parseMusicArgs } from './music-registry.js';
import { inspectLyriaReferenceAudio, LYRIA_OFFICIAL_UNIT_USD, type LyriaSongModel } from './music-song-client.js';
import { assertSelection } from './adapter-parameters.js';

import { stableAudioRuntime } from './stable-audio-mlx.js';
import { musicTransaction, readMusicState } from './music-state.js';
import { atomicJson, canonicalPath, routingHash, withinDirectory } from './routing-files.js';
import { readMusicMetadata, normalizeMusicFile } from './music-media.js';
import { requireGeminiKey, requireSunoKey, requireElevenLabsKey, mlxServeConfigured, disabledToolPatterns, disabledToolsFile } from './config.js';
import { resolveToolGate } from './tool-gate.js';
import { priceOf, recordUsage } from './usage-ledger.js';
import { resumeMusic as resumeSunoTask } from './suno-client.js';
import type { ToolResult } from './handlers.js';
import { refreshAudienceReview } from './video-review.js';

const load = createRequire(import.meta.url);
interface Selection { engine: string; model?: string;  }
interface Context { directory: string; assetId: string; selection: Selection; source: string; revision: string; authorization?: unknown }
const selectionHelper = fileURLToPath(new URL('../../skills/_shared/music-selection.js', import.meta.url));
const spottingHelper = fileURLToPath(new URL('../../skills/_shared/music-spotting.js', import.meta.url));
const boardReader = fileURLToPath(new URL('../../skills/_shared/scenes-vm.js', import.meta.url));
function refreshAudienceOutput(directory: string, file: string): void {
  if (path.dirname(file) === path.join(directory, '.work/music/audience')) refreshAudienceReview(path.join(directory, 'storyboard'));
}
export const musicContext = (directory: string, assetId: string): Context =>
  (load(selectionHelper) as { readMusicContext(directory: string, assetId: string): Context }).readMusicContext(directory, assetId);
const idSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
export const musicPlanSchema = z.object({ directory: z.string().min(1), assetId: idSchema, requestId: idSchema,
  scope:z.enum(['storyboard','standalone','effect']).optional(),
  film:z.string().trim().min(1).optional(),
  confirm:z.object({promptSha256:z.string().regex(/^[a-f0-9]{64}$/),evidenceSha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict().optional(),
  turns:z.array(z.object({spanId:idSchema,shotId:idSchema,atSeconds:z.number().nonnegative().finite(),
    action:z.string().trim().min(1),use:z.enum(['statement','replay','variation']).optional()}).strict()).optional(),
  engine: z.string().min(1).optional(), model: z.string().min(1).optional(), tool: z.string().optional(),
  reserveUsd: z.number().finite().nonnegative().optional(), args: z.record(z.unknown()).default({}) }).strict();
export const musicExecuteSchema = z.object({ directory: z.string().min(1), planId: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const authorizationSchema = z.object({ reference: z.string().min(1), maxUsd: z.number().finite().nonnegative(),
  maxConcurrent: z.number().int().min(1).max(16).default(1), maxAttempts: z.number().int().min(1).max(20).default(3),
  openingSpendUsd: z.number().finite().nonnegative().optional() }).strict();
export interface MusicPlan {
  version: 1; id: string; directory: string; assetId: string; requestId: string; tool: string;
  cueRequest?: z.infer<typeof musicPlanSchema>;
  args: Record<string, unknown>; sourceArgs: Record<string, unknown>; selection: Selection; source: string;
  contextRevision: string; inputs: Record<string, string>; outputFile?: string;
  quote: { reserveUsd: number; basis: string; revision: string };
}
function gate(tool: string): void {
  const state = resolveToolGate(tool, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
  if (!state.enabled) throw new Error('music_tool_disabled: ' + state.reason);
}
function environment(tool: string, args: Record<string, unknown>): void {
  gate(tool);
  for (const binary of ['ffmpeg', 'ffprobe']) execFileSync(binary, ['-version'], { timeout: 10000, stdio: 'ignore' });
  const engine = MUSIC_ADAPTERS[tool].engine;
  if (engine === 'lyria') requireGeminiKey();
  if (engine === 'suno-api') requireSunoKey();
  if (engine === 'elevenlabs') requireElevenLabsKey();
  if (engine === 'stable-audio-mlx') stableAudioRuntime(typeof args.initAudioPath === 'string');
  if (engine === 'mlx' && !mlxServeConfigured()) throw new Error('music_provider_unconfigured: MLX Core');
}
function inputFiles(args: Record<string, unknown>, directory: string): Record<string, string> {
  const inputs: Record<string, string> = {};
  const resolve = (file: string) => {
    const resolved = fs.realpathSync(path.resolve(directory, file));
    if (!fs.statSync(resolved).isFile()) throw new Error('music_input_not_file');
    inputs[resolved] = readMusicMetadata(resolved).sha256;
    return resolved;
  };
  if (typeof args.refAudioPath === 'string') args.refAudioPath = resolve(args.refAudioPath);
  if (typeof args.initAudioPath === 'string') args.initAudioPath = resolve(args.initAudioPath);
  return inputs;
}
function bindSelection(tool: string, input: Record<string, unknown>, selection: Selection) {
  const adapter = MUSIC_ADAPTERS[tool];
  if (!adapter || adapter.engine !== selection.engine || (adapter.fixedModel && adapter.fixedModel !== selection.model))
    throw new Error('music_selection_mismatch');
  const args = { ...input };
  if (adapter.modelField) {
    if (args[adapter.modelField] !== undefined && args[adapter.modelField] !== selection.model) throw new Error('music_selection_mismatch: model');
    args[adapter.modelField] = selection.model;
  }
  return args;
}
// Build provider input from the reviewed brief. A preview or reuse never creates an executable plan.
export function planMusicCue(raw: unknown) {
  const input = musicPlanSchema.parse(raw);
  const directory = fs.realpathSync(input.directory);
  const { prompt: typed, lyrics, seconds } = input.args;
  const withDuration = (text: string) => typeof seconds === 'number' ? text + ' Target length: ' + seconds + ' seconds.' : text;
  function prepare(prompt: string, words?: string) {
    if (input.reserveUsd === undefined) return {
      instructions: 'Verify the current Google Lyria model and budget. Include reserveUsd from the first preview to prepare a plan.',
    };
    const { assetId, requestId, reserveUsd } = input;
    const plan = planMusic({ directory, assetId, requestId, reserveUsd, engine: lyriaMusicRoute.engine, model: lyriaMusicRoute.model,
      args: { prompt, responseFormat: 'wav', instrumental: !words, ...(words ? { lyrics: words } : {}),
        outputPath: input.scope === 'standalone' ? '.work/music' : 'storyboard/audio' } }, { ...input, directory });
    return { planId: plan.id, quote: plan.quote, outputFile: plan.outputFile,
      instructions: 'Use music_execute with directory and planId within the approved budget. Save the interaction ID, WAV and SHA-256. Let a human hear the generated audio before recording auditions.' };
  }
  // Only a standalone song or a separate audience effect may use the free-text path.
  const boardFile = path.join(directory, 'storyboard/scenes.js');
  type Brief = { roles?: string[]; prompt: string; recording?: { songId?: string }; effect?: { shotId: string; id: string; sfx: string } };
  const helper = load(spottingHelper) as { cueBrief(board: unknown, name: string): Brief | null; audienceBrief(board: unknown, name: string): Brief | null };
  const board = fs.existsSync(boardFile) ? (load(boardReader) as { evaluateWindowScript(source: string): { SCENES?: Array<{id:string;duration?:number}>; MUSIC?: Record<string,{identity?:{roles?:string[]};direction?:unknown;lyrics?:string;asset?:string;recording?:unknown}> } }).evaluateWindowScript(fs.readFileSync(boardFile, 'utf8')) : null;
  // A score cue by its name, else a planned audience effect by its sound name or effect id.
  const blocked = (reason:string, correction:string) => ({...lyriaMusicRoute,status:'blocked' as const,reason,correction});
  let episode = directory.split(path.sep).includes('episodes');
  for (let dir = directory; dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir,'storyboard/scenes.js'))) { episode = true; break; }
  }
  if (episode && input.scope === 'standalone') return blocked('episode_scope','Use storyboard scope inside an episode.');
  const score = board?.MUSIC?.[input.assetId];
  const effect = board ? helper.audienceBrief(board,input.assetId) : null;
  if (score && input.scope === 'effect') return blocked('score_scope','Use storyboard scope for a score.');
  if (score && effect) return blocked('ambiguous_asset','Give the effect and score different IDs.');
  if (score || input.scope === 'storyboard' || (episode && !effect)) {
    if (!score || !Object.hasOwn(board?.MUSIC ?? {},input.assetId) || !score.identity || score.asset)
      return blocked('unknown_score','Read story_music and select a defined cue.');
    if (Object.keys(input.args).some(key=>key !== 'seconds') || (seconds !== undefined &&
        (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0)))
      return blocked('edit_direction','Merge requested changes into story_music direction, and the words of a sung cue into its lyrics. Review again without a prompt suffix or lyrics.');
    const root = path.dirname(boardFile);
    const evidence = load(fileURLToPath(new URL('../../skills/_shared/music-evidence.js',import.meta.url)));
    // The joined film somebody names: its lengths time the brief, and an audition heard with another cut does not carry over.
    type Clock = { receipt:string; film:string; seconds:number; shots:Map<string,{durationSeconds:number;exactSeconds:number}> };
    let film: Clock | null = null;
    try { if (input.film) film = evidence.filmClock(root,input.film) as Clock; }
    catch (error) { return blocked('film_refused',(error as Error).message); }
    const {trace} = evidence.passageEvidence(board,root,projectMusic(root).direction,film?.film);
    type Use = { id:string; cue:string; selection?:string; timing?:string; film?:string; rows:Array<{shotId:string;from:number;to:number|'end'}> };
    const uses: Use[] = trace.passages.filter((p:Use)=>p.cue === input.assetId);
    if (!uses.length) return blocked('unplaced_score','Spot the passages before composing their music.');
    if (score.recording) {
      load(spottingHelper).selectedRecording(score,root);
      if (uses.some(p=>p.film === 'changed'))
        return blocked('audition_required',`These bars were auditioned against another cut than ${film?.receipt}. Listen to each passage with this film and record the audition in story_music with film.`);
      if (uses.some(p=>p.selection !== 'auditioned'))
        return blocked('audition_required','Recheck selected bars against each current passage in story_music.');
      if (uses.some(p=>p.timing !== 'rendered'))
        return blocked('render_required','Compare the selected edit against the rendered frame clock before reuse.');
      return {...lyriaMusicRoute,status:'reuse' as const,recording:score.recording,assetId:input.assetId};
    }
    const roles = score.identity.roles ?? [];
    if (!score.direction || (roles.includes('stinger') && roles.length !== 1))
      return blocked('incompatible_direction','Supply musical direction and isolate standalone stingers.');
    const direction = score.direction as { style?: unknown };
    if (!roles.includes('stinger') && (typeof direction.style !== 'string' || !direction.style.trim()))
      return blocked('music_style_missing','Set direction.style in story_music to a concrete genre, era or musical idiom for this episode before planning music.');
    for (const p of film ? uses : []) for (const row of p.rows) {
      const shot = film!.shots.get(row.shotId);
      // An anchor at the very end of its shot leaves nothing to play, so the start is held to less than the length.
      const past = shot === undefined ? undefined : row.from >= shot.exactSeconds ? row.from : typeof row.to === 'number' && row.to > shot.exactSeconds + 1e-9 ? row.to : undefined;
      if (past !== undefined) return blocked('anchor_outside_film',`${p.id}: the anchor at ${past} s in ${row.shotId} is past the ${shot!.durationSeconds} s that shot has in ${film!.receipt}. Move it with story_music.`);
    }
    // Only the brief reads the film's lengths. The evidence above keeps the board's, so no audition moves with a join.
    const timed = film ? {...board,SCENES:(board!.SCENES ?? []).map(s=>film!.shots.has(s.id) ? {...s,duration:film!.shots.get(s.id)!.exactSeconds} : s)} : board;
    const brief = load(spottingHelper).scorePrompt(timed,input.assetId,input.turns ?? []);
    if (!brief.prompt || nonEnglishOutsideQuotes(brief.prompt))
      return blocked(brief.problem ?? 'music_brief_language','Write only English musical actions, without dialogue, names or control markup. Check the turn anchors.');
    const prompt = withDuration(brief.prompt as string), lengths = brief.lengths as {passages:unknown[];minimumSeconds?:number};
    if (film && typeof seconds === 'number' && lengths.minimumSeconds !== undefined && seconds < lengths.minimumSeconds)
      return blocked('seconds_short',`No recording under ${lengths.minimumSeconds} s can play this cue's passages in ${film.receipt}. Ask for more than that floor: a replay needs its bars to run as long as the replay, and sections do not land on exact seconds.`);
    const receipts = film || !fs.existsSync(path.join(directory,'output')) ? [] : fs.readdirSync(path.join(directory,'output')).filter(name=>name.endsWith('.receipt.json')).map(name=>'output/'+name);
    const clock = film ? {source:'joined film',receipt:film.receipt,seconds:film.seconds}
      : {source:'board cards',note:'Planned lengths. Once the takes are joined, pass the receipt of the watched film as film.',...(receipts.length ? {receipts} : {})};
    const promptSha256 = createHash('sha256').update(prompt).digest('hex');
    const {confirm,...request} = input;
    const evidenceSha256 = routingHash({version:1,route:lyriaMusicRoute,request:{...request,directory},uses,promptSha256,lyrics:score.lyrics,film:film?.film ?? null,lengths});
    if (confirm && (confirm.evidenceSha256 !== evidenceSha256 || confirm.promptSha256 !== promptSha256))
      return blocked('stale_review','The request, shot evidence, joined film or musical brief changed. Review the new preview.');
    const review = {evidenceSha256,promptSha256};
    // A sung cue carries its words on the board. They go to Lyria as lyrics, never inside the brief.
    const voice = {instrumental:!score.lyrics,...(score.lyrics ? {lyrics:score.lyrics} : {})};
    if (!confirm) return {...lyriaMusicRoute,status:'preview' as const,assetId:input.assetId,requestId:input.requestId,
      review,preview:prompt,...voice,clock,lengths,instructions:'Review against story_music intentTrace. Repeat the same inputs with confirm equal to review before preparing an authorized Google Lyria plan.'};
    return {...lyriaMusicRoute,status:'ready' as const,assetId:input.assetId,requestId:input.requestId,
      ...review,prompt,...voice,clock,lengths,...(typeof seconds === 'number' ? {seconds} : {}),
      ...prepare(prompt, score.lyrics) };
  }
  if (!effect && input.scope !== 'standalone') return blocked('scope_required','Use standalone only outside an episode.');
  const cue = effect;
  const prompt = [cue?.prompt, typeof typed === 'string' ? typed.trim() : ''].filter(Boolean).join(' ');
  if (!prompt) throw new Error('music_prompt_required: describe the cue and its musical shape, or record its roles and direction with story_music');
  if (cue?.recording) return { ...lyriaMusicRoute, status: 'reuse' as const, recording: cue.recording, assetId: input.assetId };
  const words = typeof lyrics === 'string' ? lyrics : undefined;
  const finalPrompt = withDuration(prompt);
  return { ...lyriaMusicRoute, status: input.reserveUsd === undefined ? 'pending' : 'ready', directory,
    assetId: input.assetId, requestId: input.requestId, prompt: finalPrompt, ...(cue?.effect ? { audienceEffect: cue.effect } : {}),
    instrumental: !words, ...(words ? {lyrics: words} : {}), ...prepare(finalPrompt, words) };
}

export function planMusic(raw: unknown, cueRequest?: MusicPlan['cueRequest']): MusicPlan {
  gate('music_plan');
  const input = musicPlanSchema.parse(raw);
  requireReadyProject(input.directory);
  const context = musicContext(input.directory, input.assetId);
  const { selection } = context;
  assertSelection('music', selection, input);
  if (selection.engine === 'none') throw new Error('music_generation_disabled: this selection uses existing music or no score');
  if (selection.engine === 'lyria' && selection.model === 'models/lyria-realtime-exp') {
    throw new Error('music_model_retired: models/lyria-realtime-exp was shut down on 2026-12-15; select the current Google Lyria model');
  }
  const tool = input.tool ?? (selection.engine === 'mlx' ? 'mlx_music_generate' :
    MUSIC_MODELS.find(m => m.engine === selection.engine && m.model === selection.model)?.tool);
  if (!tool) throw new Error('music_model_unsupported');
  gate(tool);
  const args = parseMusicArgs(tool, bindSelection(tool, input.args, selection));
  const folder = canonicalPath(path.resolve(context.directory, typeof args.outputPath === 'string' ? args.outputPath : '.work/music'));
  const filename = typeof args.filename === 'string' ? args.filename : `${input.requestId}.wav`;
  if (!filename.endsWith('.wav')) throw new Error('music_output_requires_wav');
  const outputFile = canonicalPath(path.join(folder, filename));
  if (!withinDirectory(context.directory, outputFile)) throw new Error('music_output_outside_directory');
  // Keep raw provider tracks separate, including Suno's two variants. Never lie about an MP3's extension.
  args.outputPath = canonicalPath(path.join(context.directory, '.work/music-routing/raw', input.requestId));
  const rawMp3 = (tool === 'music_generate_song' && args.responseFormat !== 'wav') ||
    ['music_generate_clip', 'music_elevenlabs_generate', 'suno_generate'].includes(tool);
  args.filename = rawMp3 ? 'source.mp3' : 'source.wav';
  if (!withinDirectory(context.directory, String(args.outputPath))) throw new Error('music_raw_output_outside_directory');
  const inputs = inputFiles(args, context.directory);
  if (tool === 'music_generate_song' && typeof args.refAudioPath === 'string') {
    inspectLyriaReferenceAudio(args.refAudioPath);
  }
  if (Object.hasOwn(inputs, outputFile)) throw new Error('music_output_overwrites_input');
  const local = selection.engine === 'mlx' || selection.engine === 'stable-audio-mlx';
  if (local ? input.reserveUsd !== undefined && input.reserveUsd !== 0 : !Number.isFinite(input.reserveUsd) || (input.reserveUsd ?? 0) <= 0)
    throw new Error('music_quote_required: positive total provider estimate for API, zero for local; not an invoice cap');
  const officialUnitUsd = tool === 'music_generate_song' && typeof args.model === 'string'
    ? LYRIA_OFFICIAL_UNIT_USD[args.model as LyriaSongModel]
    : undefined;
  if (officialUnitUsd !== undefined && (input.reserveUsd ?? 0) + 1e-9 < officialUnitUsd) {
    throw new Error(`music_quote_underpriced: ${String(args.model)} requires at least $${officialUnitUsd.toFixed(2)} per request`);
  }
  const quote = { reserveUsd: input.reserveUsd ?? 0,
    basis: local ? 'Local compute; hardware excluded'
      : officialUnitUsd !== undefined ? `Official flat rate $${officialUnitUsd.toFixed(2)} per request`
      : 'Caller estimate including all returned tracks; not a provider invoice cap',
    revision: officialUnitUsd !== undefined ? '2026-12-20' : '2026-10-18' };
  const body = { version: 1 as const, directory: context.directory, assetId: input.assetId, requestId: input.requestId,
    tool, args, sourceArgs: input.args, selection, source: context.source, contextRevision: context.revision, inputs, outputFile, quote,
    ...(cueRequest ? { cueRequest } : {}) };
  const plan = { ...body, id: routingHash(body) };
  atomicJson(path.join(context.directory, '.work/music-routing/plans', plan.id + '.json'), plan);
  return plan;
}
export type MusicDispatch = (tool: string, args: Record<string, unknown>) => Promise<ToolResult>;
export async function executeMusic(raw: unknown, dispatch: MusicDispatch, lyriaOnly = false): Promise<ToolResult> {
  gate('music_execute');
  const input = musicExecuteSchema.parse(raw);
  requireReadyProject(input.directory);
  const directory = fs.realpathSync(input.directory);
  const plan: MusicPlan = JSON.parse(fs.readFileSync(path.join(directory, '.work/music-routing/plans', input.planId + '.json'), 'utf8'));
  const { id, ...body } = plan;
  if (id !== input.planId || routingHash(body) !== id || plan.directory !== directory) throw new Error('music_plan_invalid');
  const priorJobs = readMusicState(directory)?.jobs;
  const previous = priorJobs && Object.hasOwn(priorJobs, plan.requestId) ? priorJobs[plan.requestId] : undefined;
  if (previous) {
    if (previous.planId !== id) throw new Error('music_request_id_conflict');
    if (previous.status === 'completed') {
      if (!plan.outputFile || readMusicMetadata(plan.outputFile).sha256 !== previous.output?.sha256) throw new Error('music_cached_output_changed');
      return previous.result as ToolResult;
    }
    throw new Error('music_request_pending: inspect music_status; never resubmit this request ID');
  }
  gate(plan.tool);
  if (lyriaOnly && (plan.tool !== 'music_generate_song' || plan.selection.engine !== lyriaMusicRoute.engine ||
      plan.selection.model !== lyriaMusicRoute.model || plan.args.model !== lyriaMusicRoute.model))
    throw new Error('lyria_music_required: use music_plan with the latest Google Lyria model');
  const context = musicContext(directory, plan.assetId);
  if (context.revision !== plan.contextRevision) throw new Error('music_plan_stale: selection or authorization changed');
  // Recheck the reviewed cue before spending. A later edit may require silence or reuse.
  if (plan.cueRequest) {
    const fresh = planMusicCue({ ...plan.cueRequest, directory });
    if (!('planId' in fresh) || fresh.planId !== id) throw new Error('music_plan_stale: review the current cue');
  } else {
    if (lyriaOnly) throw new Error('music_plan_stale: prepare a reviewed cue with music_plan');
    const fresh = planMusic({ directory, assetId: plan.assetId, requestId: plan.requestId, tool: plan.tool, args: plan.sourceArgs, reserveUsd: plan.quote.reserveUsd });
    if (fresh.id !== id) throw new Error('music_plan_stale: inputs or contract changed');
  }
  environment(plan.tool, plan.args);
  const auth = context.authorization === undefined && plan.quote.reserveUsd === 0
    ? { reference: 'local execution', maxUsd: 0, maxConcurrent: 1, maxAttempts: 3, openingSpendUsd: undefined }
    : authorizationSchema.parse(context.authorization);
  musicTransaction(directory, auth.openingSpendUsd, state => {
    if (Object.hasOwn(state.jobs, plan.requestId)) throw new Error('music_request_pending');
    const jobs = Object.values(state.jobs);
    if (jobs.filter(job => ['submitting', 'submission_unknown'].includes(job.status)).length >= auth.maxConcurrent) throw new Error('music_concurrency_limit');
    if (jobs.reduce((sum, job) => sum + (job.spentUsd ?? job.reserveUsd), state.openingSpendUsd) + plan.quote.reserveUsd > auth.maxUsd + 1e-9) throw new Error('music_budget_exceeded');
    if (jobs.filter(job => job.assetId === plan.assetId).length >= auth.maxAttempts) throw new Error('music_attempt_limit');
    if (jobs.some(job => job.outputFile === plan.outputFile && ['submitting', 'submission_unknown', 'completed'].includes(job.status))) throw new Error('music_output_reserved');
    if (plan.outputFile && fs.existsSync(plan.outputFile)) throw new Error('music_output_exists: choose a new path; do not overwrite prior assets');
    state.jobs[plan.requestId] = { outputFile: plan.outputFile as string, planId: id, requestId: plan.requestId, assetId: plan.assetId, tool: plan.tool,
      status: 'submitting', ownerPid: process.pid, ownerHost: os.hostname(), reserveUsd: plan.quote.reserveUsd, updatedAt: new Date().toISOString() };
  });
  const started = Date.now();
  let ok = false, terminal = false;
  try {
    const result = await dispatch(plan.tool, plan.args);
    const receipt = result.musicReceipt as { usage?: unknown; requestId?: string; audioPath?: string } | undefined;
    // Persist provider evidence even if file verification fails after a billed response.
    musicTransaction(directory, undefined, state => {
      Object.assign(state.jobs[plan.requestId], { usage: receipt?.usage, providerId: receipt?.requestId || undefined,
         updatedAt: new Date().toISOString() });
    });
    if (result.isError) {
      // Only an adapter that saw a definite rejection before any provider task existed marks it terminal.
      terminal = result.terminal === true;
      throw new Error('music_adapter_failed: ' + JSON.stringify(result.content));
    }
    if (!plan.outputFile) throw new Error('music_output_missing');
    const sourceFile = receipt?.audioPath || path.join(String(plan.args.outputPath), String(plan.args.filename));
    if (!withinDirectory(canonicalPath(String(plan.args.outputPath)), canonicalPath(sourceFile))) throw new Error('music_source_outside_request');
    const output = normalizeMusicFile(sourceFile, plan.outputFile);
    const response: ToolResult = { ...result, content: [...result.content, { type: 'text', text: 'Music output: ' + JSON.stringify(output) }], musicReceipt: { ...receipt, output, review: 'not_reviewed' } };
    const officialUnitUsd = plan.tool === 'music_generate_song' && typeof plan.args.model === 'string'
      ? LYRIA_OFFICIAL_UNIT_USD[plan.args.model as LyriaSongModel]
      : undefined;
    musicTransaction(directory, undefined, state => {
      Object.assign(state.jobs[plan.requestId], { status: 'completed', output, result: response,
        ...(officialUnitUsd !== undefined ? { spentUsd: officialUnitUsd } : {}),
        updatedAt: new Date().toISOString() });
    });
    ok = true;
    refreshAudienceOutput(directory, plan.outputFile);
    return response;
  } catch (error) {
    musicTransaction(directory, undefined, state => Object.assign(state.jobs[plan.requestId], {
      status: terminal ? 'failed' : 'submission_unknown', evidence: String(error).slice(0, 1500), updatedAt: new Date().toISOString(),
      // A rejected submission created no provider task, so it releases its reservation too.
      ...(terminal ? { spentUsd: 0 } : {}) }));
    throw error;
  } finally {
    recordUsage(plan.outputFile, { ts: new Date().toISOString(), tool: plan.tool, ok, ms: Date.now() - started,
      ...priceOf(plan.tool, plan.args), note: 'Music routing receipt is authoritative; price key is a legacy estimate',
      detail: { requestId: plan.requestId, planId: plan.id, reserveUsd: plan.quote.reserveUsd } });
  }
}
/**
 * Finish an interrupted Suno request from its recorded task ID: re-query record-info, download
 * and normalize. It never submits a new generation, so it spends nothing beyond the original task.
 */
export async function resumeMusic(raw: unknown): Promise<ToolResult> {
  gate('music_status');
  const input = z.object({ directory: z.string().min(1), requestId: idSchema, action: z.literal('resume') }).strict().parse(raw);
  const directory = fs.realpathSync(input.directory);
  const jobs = readMusicState(directory)?.jobs;
  const job = jobs && Object.hasOwn(jobs, input.requestId) ? jobs[input.requestId] : undefined;
  if (!job || job.status !== 'submission_unknown' || job.tool !== 'suno_generate' || !job.providerId)
    throw new Error('music_resume_requires_unknown_suno_task: only a submission_unknown suno_generate request with a recorded task ID');
  const plan: MusicPlan = JSON.parse(fs.readFileSync(path.join(directory, '.work/music-routing/plans', job.planId + '.json'), 'utf8'));
  const { id, ...body } = plan;
  if (id !== job.planId || routingHash(body) !== id || !plan.outputFile) throw new Error('music_plan_invalid');
  gate(plan.tool); requireSunoKey();
  const result = await resumeSunoTask(job.providerId, { outputPath: String(plan.args.outputPath), filename: String(plan.args.filename), pickTrack: Number(plan.args.pickTrack ?? 0) });
  if (!result.success || !result.audioPath) {
    musicTransaction(directory, undefined, state => Object.assign(state.jobs[input.requestId], { evidence: String(result.error).slice(0, 1500), updatedAt: new Date().toISOString() }));
    throw new Error('music_resume_failed: ' + result.error);
  }
  if (!withinDirectory(canonicalPath(String(plan.args.outputPath)), canonicalPath(result.audioPath))) throw new Error('music_source_outside_request');
  const output = normalizeMusicFile(result.audioPath, plan.outputFile);
  const response: ToolResult = { content: [{ type: 'text', text: 'Music output: ' + JSON.stringify(output) }],
    musicReceipt: { requestId: job.providerId, audioPath: result.audioPath, output, review: 'not_reviewed' } };
  musicTransaction(directory, undefined, state => {
    if (state.jobs[input.requestId].status !== 'submission_unknown') throw new Error('music_resume_conflict: request changed during resume');
    Object.assign(state.jobs[input.requestId], { status: 'completed', output, result: response, updatedAt: new Date().toISOString() });
  });
  refreshAudienceOutput(directory, plan.outputFile);
  return response;
}
export function musicStatus(raw: unknown) {
  gate('music_status');
  const input = z.object({ directory: z.string().min(1), requestId: idSchema, action: z.enum(['read', 'reconcile']).default('read'),
    executorStopped: z.boolean().optional(), evidence: z.string().min(1).optional(), spentUsd: z.number().finite().nonnegative().optional() }).strict().parse(raw);
  const directory = fs.realpathSync(input.directory);
  if (input.action === 'reconcile') {
    if (!input.evidence || input.spentUsd === undefined) throw new Error('music_reconciliation_requires_billing_evidence');
    musicTransaction(directory, undefined, state => {
      const job = Object.hasOwn(state.jobs, input.requestId) ? state.jobs[input.requestId] : undefined;
      if (!job || !['submitting', 'submission_unknown'].includes(job.status)) throw new Error('music_reconciliation_requires_unknown_terminal_request');
      if (job.status === 'submitting') {
        if (input.executorStopped !== true) throw new Error('music_reconciliation_requires_executor_stopped');
        if (job.ownerHost === os.hostname() && job.ownerPid) {
          try { process.kill(job.ownerPid, 0); }
          catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') { job.ownerPid = undefined; } else throw error; }
          if (job.ownerPid) throw new Error('music_executor_still_running');
        }
      }
      job.status = 'failed'; job.spentUsd = input.spentUsd; job.evidence = input.evidence;
      job.updatedAt = new Date().toISOString();
    });
  }
  const jobs = readMusicState(directory)?.jobs;
  return jobs && Object.hasOwn(jobs, input.requestId) ? jobs[input.requestId] : { requestId: input.requestId, status: 'not_started' };
}
