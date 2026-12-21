import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { createRequire } from 'node:module';
import { ttsSchema } from './character-tts.js';
import { actingSchema, compileActing } from './speech-acting.js';
import { prepareSpeech } from './tts-adapters.js';
import { disabledToolPatterns, disabledToolsFile } from './config.js';
import { resolveToolGate } from './tool-gate.js';
import { meteredPrice, priceOf, recordUsage } from './usage-ledger.js';
import { characterVoiceTarget, compareVoiceMetadata, voiceMetadataSchema, voiceProfileSchema, type VoiceTarget, type VoiceMatch } from './voice-target.js';

const candidate = z.object({ label: z.string().trim().min(1).max(100), reason: z.string().trim().min(1).max(500), tts: ttsSchema.refine(v => !!v.model, 'Choose an explicit model for audition'), metadata: voiceMetadataSchema.optional() }).strict().superRefine((value, ctx) => {
  if (value.metadata && value.metadata.voiceId !== value.tts.voiceId) ctx.addIssue({ code: 'custom', path: ['metadata', 'voiceId'], message: 'Metadata must describe this candidate voice ID' });
});
const sampleTurn = z.object({ text: z.string().trim().min(1).max(300), acting: actingSchema.optional() }).strict();
export const voiceAuditionSchema = z.object({
  action: z.enum(['plan', 'create', 'read', 'select', 'bind_registered']), identityPath: z.string().min(1).optional(),
  registeredVoiceId: z.string().trim().min(1).max(200).refine(value => value.toLowerCase() !== 'default', 'Use the operator-returned registered ID, not default').optional(),
  expectedIdentitySha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  auditionPath: z.string().min(1).optional(), sampleText: z.string().trim().min(5).max(300).optional(),
  candidates: z.array(candidate).min(1).max(3).optional(), acting: actingSchema.optional(),
  sampleTurns: z.array(sampleTurn).min(2).max(10).optional(),
  voiceProfile: voiceProfileSchema.optional(),
  candidateId: z.enum(['1', '2', '3']).optional(), userSelection: z.string().trim().min(1).max(1000).optional(),
}).strict().superRefine((args, ctx) => {
  if (args.action === 'create' && (!args.identityPath || !args.sampleText || !args.candidates))
    ctx.addIssue({ code: 'custom', message: 'create requires identityPath, sampleText and one candidate (a sample set at once) or three (an audition the user chooses from)' });
  if (args.action === 'plan' && !args.identityPath) ctx.addIssue({ code: 'custom', message: 'plan requires identityPath' });
  if (['read', 'select'].includes(args.action) && !args.auditionPath) ctx.addIssue({ code: 'custom', message: 'auditionPath is required' });
  if (args.action === 'select' && (!args.candidateId || !args.userSelection))
    ctx.addIssue({ code: 'custom', message: 'select requires candidateId and the actual user selection; never auto-select' });
  if (args.action === 'bind_registered' && (!args.identityPath || !args.registeredVoiceId || !args.expectedIdentitySha256 || !args.userSelection))
    ctx.addIssue({code:'custom', message:'bind_registered requires identityPath, expectedIdentitySha256, the operator-returned registeredVoiceId and actual registration confirmation in userSelection'});
  if (args.action !== 'bind_registered' && (args.registeredVoiceId || args.expectedIdentitySha256))
    ctx.addIssue({code:'custom', message:'Registration fields are only used by bind_registered'});
  if (args.candidates) {
    if (args.candidates.length === 2) ctx.addIssue({ code: 'custom', message: 'Pass one candidate for a sample or three for an audition' });
    if (args.candidates.length === 3 && new Set(args.candidates.map(c => c.tts.engine === 'mlx-audio' ? c.tts.voiceDirection : c.tts.voiceId)).size !== 3) ctx.addIssue({ code: 'custom', message: 'Use three distinct voices' });
    if (new Set(args.candidates.map(c => `${c.tts.engine}/${c.tts.model}/${c.tts.language}`)).size !== 1)
      ctx.addIssue({ code: 'custom', message: 'Compare voices with the same engine, model and language' });
  }
  if (args.sampleTurns) {
    const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
    if (!args.sampleText || normalize(args.sampleTurns.map(turn => turn.text).join(' ')) !== normalize(args.sampleText))
      ctx.addIssue({code:'custom',path:['sampleTurns'],message:'Turn texts must reproduce sampleText in order, without added or omitted words'});
    if (args.acting) ctx.addIssue({code:'custom',path:['acting'],message:'Use per-turn acting when sampleTurns is present; keep stable identity in voiceDirection'});
    if (args.candidates?.some(choice => choice.tts.engine !== 'gemini' || !choice.tts.model?.startsWith('gemini-3.8-')))
      ctx.addIssue({code:'custom',path:['sampleTurns'],message:'Per-turn sample acting requires Gemini 3.8 TTS'});
  }
});
type Args = z.infer<typeof voiceAuditionSchema>;
type Candidate = z.infer<typeof candidate> & { id: string; audioPath: string; audioSha256: string; generation: unknown; match?: VoiceMatch };
interface Audition { version: 1; status: 'generating' | 'ready' | 'selected' | 'failed'; identityPath: string; identitySha256: string; sampleText: string; candidates: Candidate[]; previewPath: string; target?: VoiceTarget; acting?: z.infer<typeof actingSchema>; sampleTurns?: z.infer<typeof sampleTurn>[]; selected?: { candidateId: string; userSelection: string; at: string; identitySha256: string } }
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function compileSample(text: string, acting: Args['acting'], voice: Record<string, unknown>, turns?: Args['sampleTurns']) {
  if (!turns) return compileActing(text, acting, voice);
  turns = z.array(sampleTurn).min(2).max(10).parse(turns);
  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  if (acting || normalize(turns.map(turn => turn.text).join(' ')) !== normalize(text)) throw new Error('Sample turns must reproduce sampleText with per-turn acting only');
  if (voice.engine !== 'gemini' || !String(voice.model).startsWith('gemini-3.8-')) throw new Error('Per-turn sample acting requires Gemini 3.8 TTS');
  const {directionSupport} = createRequire(import.meta.url)('../../skills/_shared/scene-acting.js') as {directionSupport(voice: Record<string, unknown>, acting: Args['acting']): {supported: boolean}};
  if (turns.some(turn => !directionSupport(voice, turn.acting).supported)) throw new Error('Per-turn resolved vocal style exceeds the Gemini 3.8 limit of 500 characters; shorten the controls');
  const compiled = turns.map(turn => compileActing(turn.text, turn.acting, voice));
  return {generator:'tts_gemini_38', generation:{...compiled[0].generation,turns:compiled.flatMap(turn => turn.generation.turns as unknown[])}};
}

// A sheet under <channel>/assets/characters/<id>/ is re-exported so its page shows the candidates or the chosen voice.
function refreshSheet(identityPath: string): string | undefined {
  const folder = dirname(identityPath);
  if (basename(dirname(folder)) !== 'characters' || basename(dirname(dirname(folder))) !== 'assets') return undefined;
  try { (createRequire(import.meta.url)('../../skills/channel/references/review-library.js') as { exportChannel(dir: string): unknown }).exportChannel(resolve(folder, '../../..')); return join(folder, 'index.html'); }
  catch (error) { return `sheet refresh failed: ${error instanceof Error ? error.message : String(error)}`; }
}

function save(file: string, value: Audition) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temporary, JSON.stringify(value, null, 2)); renameSync(temporary, file);
}
function preview(audition: Audition) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Voice audition</title><style>body{font:18px system-ui;max-width:800px;margin:40px auto;padding:24px;color:#17212b;background:#f5f3ee}article{padding:24px;margin:20px 0;background:white;border:1px solid #d8d4cc;border-radius:12px}audio{width:100%}small{color:#52616b}</style><h1>${audition.candidates.length} voice candidates</h1><p>Listen to the same line and choose your preferred candidate number in chat. The character voice is not locked until you select one.</p><blockquote>${escape(audition.sampleText)}</blockquote>${audition.candidates.map(c => `<article><h2>${c.id}. ${escape(c.label)}</h2><p>${escape(c.reason)}</p><audio controls preload="metadata" src="candidate-${c.id}.wav"></audio><small>${escape(c.tts.engine)} · ${escape(c.tts.model || '')} · ${escape(c.tts.voiceId)}</small></article>`).join('')}</html>`;
}

const flowSheet=(file:string)=>createRequire(import.meta.url)('../../skills/_shared/flow-voice.js').boundSheet(file);
function requireLocalCasting(file:string) {
  if(flowSheet(file))throw new Error('flow_voice_required: use flow_session voice on the bound channel');
}

/** Create paid previews, or apply only the candidate explicitly selected by the user. */
export async function manageVoiceAudition(args: Args) {
  args = voiceAuditionSchema.parse(args);
  if (args.identityPath && ['bind_registered','create'].includes(args.action)) requireLocalCasting(args.identityPath);
  if (args.action === 'bind_registered') return bindRegisteredVoice(args);
  if (args.action === 'create' || args.action === 'plan') {
    const identityPath = resolve(args.identityPath!);
    const source = readFileSync(identityPath, 'utf8');
    const blocks = [...source.matchAll(/```json\s*\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]) as Record<string, unknown>);
    if (blocks.filter(b => b.character !== undefined).length !== 1) throw new Error('Create the character identity JSON before auditioning; tts may be absent until selection');
    const target = characterVoiceTarget(source, args.voiceProfile);
    // Gemini and the gateway both take a stable voice direction (style prompt or instructions).
    const directed = (engine: string) => ['gemini', 'astra-genai', 'mlx-audio'].includes(engine);
    // The gateway's default voice is shaped only by its instructions, so it also needs who speaks and how they come across.
    const derived = (tts: { engine: string; voiceId: string }) => ['astra-genai', 'mlx-audio'].includes(tts.engine) && tts.voiceId === 'default' ? target.designDirection : target.baselineDirection;
    const planned = (args.candidates || []).map(choice => {
      if (directed(choice.tts.engine) && !choice.tts.voiceDirection && derived(choice.tts).length > 400) {
        const generationError = 'Derived voice direction exceeds 400 characters; pass a compact voiceDirection or voiceProfile.baselineDirection before synthesis';
        if (args.action === 'create') throw new Error(generationError);
        return { ...choice, match: compareVoiceMetadata(target, choice.metadata), compiled: undefined, generationError };
      }
      const tts = ttsSchema.parse({ ...choice.tts, ...(directed(choice.tts.engine) && derived(choice.tts) && !choice.tts.voiceDirection ? { voiceDirection: derived(choice.tts) } : {}) });
      const compiled = args.sampleText ? compileSample(args.sampleText, args.acting, tts, args.sampleTurns) : undefined;
      return { ...choice, tts, match: compareVoiceMetadata(target, choice.metadata), ...(compiled ? { compiled } : {}) };
    });
    if (args.action==='plan' && flowSheet(identityPath)) return {
      identityPath,identitySha256:hash(source),target,review:'not_reviewed',sheetSampleModel:{engine:'google-flow'},
      instruction:'Use flow_session sheets and voice. Inspect or create a Flow custom voice, then pin the verified preview for this episode.'};
    const previousSelection = blocks.some(block => typeof (block.voiceSelection as {audioSha256?: string} | undefined)?.audioSha256 === 'string');
    const hasLegacySample = blocks.some(block => block.tts) && existsSync(join(dirname(identityPath), 'voice.wav'));
    const firstSample = !previousSelection && !hasLegacySample;
    const sheetSampleModel = { engine: 'elevenlabs', model: 'eleven_v4' } as const;
    if (args.action === 'plan') return {
      identityPath, identitySha256: hash(source), target, candidates: planned, review: 'not_reviewed',
      ...(firstSample ? { sheetSampleModel } : {}),
      instruction: firstSample
        ? 'Look up a matching voice with tts_elevenlabs_voices. Create the first sheet sample with ElevenLabs eleven_v4 in the character language.'
        : 'Use the saved voice for a retake, or compare provider metadata for a requested recast.',
    };
    // create with the auditionPath of a failed audition continues it: the voices it already made are kept
    // (bytes checked), and only the missing candidates are generated, with the same identity, sample and voices.
    const resumed = args.auditionPath ? JSON.parse(readFileSync(resolve(args.auditionPath), 'utf8')) as Audition : undefined;
    if (resumed && !(resumed.status === 'failed' && resumed.identityPath === identityPath && resumed.identitySha256 === hash(source)
      && resumed.sampleText === args.sampleText && isDeepStrictEqual(resumed.acting, args.acting) && isDeepStrictEqual(resumed.sampleTurns, args.sampleTurns)
      && resumed.candidates.every((c, i) => isDeepStrictEqual(c.tts, planned[i]?.tts) && existsSync(c.audioPath) && hash(readFileSync(c.audioPath)) === c.audioSha256)))
      throw new Error('audition_resume_mismatch: continue only a failed audition with the same identity, sample, acting and candidate voices; create a new audition otherwise');
    if (firstSample && !resumed && planned.some(({ tts }) => tts.engine !== sheetSampleModel.engine || tts.model !== sheetSampleModel.model))
      throw new Error('character_sheet_sample_provider: use tts_elevenlabs_voices and eleven_v4 for the first voice sample in every channel');
    const outputPath = resumed ? dirname(resolve(args.auditionPath!)) : join(dirname(identityPath), 'voice-auditions', randomUUID());
    mkdirSync(outputPath, { recursive: true });
    const auditionPath = join(outputPath, 'audition.json');
    const audition: Audition = resumed ? { ...resumed, status: 'generating' } : { version: 1, status: 'generating', identityPath, identitySha256: hash(source), sampleText: args.sampleText!, candidates: [], target, ...(args.acting ? {acting:args.acting} : {}), ...(args.sampleTurns ? {sampleTurns:args.sampleTurns} : {}), previewPath: join(outputPath, 'index.html') };
    save(auditionPath, audition);
    try {
      for (const [index, choice] of planned.entries()) {
        if (audition.candidates[index]) continue;
        const id = String(index + 1);
        const compiled = choice.compiled!;
        const gate = resolveToolGate(compiled.generator, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
        if (!gate.enabled) throw new Error('Audition generator is disabled: ' + compiled.generator + ': ' + gate.reason);
        const generation = { ...compiled.generation, outputPath, filename: `candidate-${id}.wav` };
        const started = Date.now();
        let result: { success: boolean; audioPath?: string; error?: string; characterCost?: number; requestId?: string } | undefined;
        try {
          result = await prepareSpeech(compiled.generator, generation).run();
        } finally {
          const price = meteredPrice(priceOf(compiled.generator, generation), result);
          const event = { ts: new Date().toISOString(), tool: compiled.generator, ok: result?.success === true, ms: Date.now() - started,
            key: price.key, quantity: price.quantity,
            note: 'Character audition candidate ' + id, detail: { model: choice.tts.model || '', voiceId: choice.tts.voiceId, ...(result?.requestId ? { requestId: result.requestId } : {}) } };
          // Character auditions normally live outside episodes; always keep a local spend ledger.
          appendFileSync(join(outputPath, 'events.jsonl'), JSON.stringify(event) + '\n');
          recordUsage(outputPath, event);
        }
        if (!result.success || !result.audioPath) throw new Error(result.error || 'Candidate generation returned no audio');
        const bytes = readFileSync(result.audioPath);
        if (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.length <= 44) throw new Error('Candidate must be a nonempty WAV');
        const { compiled: _compiled, ...record } = choice;
        audition.candidates.push({ ...record, id, audioPath: result.audioPath, audioSha256: hash(bytes), generation: { generator: compiled.generator, arguments: generation, result } });
        save(auditionPath, audition);
      }
      audition.status = 'ready'; writeFileSync(audition.previewPath, preview(audition)); save(auditionPath, audition);
      // One candidate is the character's sample: it is set at once, like a selection the request already made.
      if (audition.candidates.length === 1) return { ...selectCandidate(auditionPath, '1', 'single sample: set directly from the create request'), sample: audition.candidates[0] };
      return { auditionPath, ...audition, sheet: refreshSheet(identityPath), instruction: 'Present all three audio players (the character sheet plays them too). Wait for the user to choose a candidate, then call select with their actual response.' };
    } catch (error) {
      audition.status = 'failed'; save(auditionPath, audition);
      throw new Error(`Audition incomplete; existing candidates are preserved at ${auditionPath} — call create again with this auditionPath to generate only the missing ones. ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const auditionPath = resolve(args.auditionPath!);
  const audition = JSON.parse(readFileSync(auditionPath, 'utf8')) as Audition;
  if (audition.version !== 1) throw new Error('Unsupported audition manifest');
  if (args.action === 'read') return { auditionPath, ...audition };
  if (audition.candidates.length !== 3) throw new Error('Select only from a complete, unselected three-voice audition');
  return selectCandidate(auditionPath, args.candidateId!, args.userSelection!);
}

/** Record an operator-confirmed mapping; this does not upload, register or synthesize a voice. */
function bindRegisteredVoice(args: Args) {
  const identityPath = resolve(args.identityPath!), source = readFileSync(identityPath, 'utf8');
  if (hash(source) !== args.expectedIdentitySha256) throw new Error('voice_registration_stale: re-read the character identity before binding');
  const blocks = [...source.matchAll(/```json\s*\n([\s\S]*?)```/g)];
  const documents = blocks.map(block => ({block, value:JSON.parse(block[1]) as Record<string, unknown>})).filter(entry => entry.value.character);
  if (documents.length !== 1) throw new Error('Registration needs one structured character JSON block');
  const {block, value} = documents[0];
  const selection = value.voiceSelection as {auditionPath?: string; candidateId?: string; audioSha256?: string};
  if (!selection?.auditionPath) throw new Error('voice_registration_sample_required: select a recorded audition sample first');
  const audition = JSON.parse(readFileSync(selection.auditionPath, 'utf8')) as Audition;
  const chosen = audition.candidates.find(candidate => candidate.id === selection.candidateId);
  if (!chosen || audition.status !== 'selected' || chosen.tts.engine !== 'astra-genai' ||
      chosen.audioSha256 !== selection.audioSha256 || hash(readFileSync(chosen.audioPath)) !== chosen.audioSha256)
    throw new Error('voice_registration_sample_stale: the selected gateway sample or its bytes changed');
  const handoff = (createRequire(import.meta.url)('../../skills/channel/references/character-sheet.js') as {
    selectedVoiceReference(source: string, tts: unknown): {voiceReference?: {sha256:string}};
  }).selectedVoiceReference(source, ttsSchema.parse(value.tts));
  if (handoff.voiceReference?.sha256 !== chosen.audioSha256) throw new Error('voice_registration_sample_stale: restore the selected sample settings before binding');
  const tts = ttsSchema.parse({...chosen.tts, voiceId:args.registeredVoiceId});
  const registration = {engine:tts.engine, model:tts.model, voiceId:tts.voiceId, audioSha256:chosen.audioSha256,
    request:args.userSelection, at:new Date().toISOString()};
  const next = source.replace(block[0], '```json\n'+JSON.stringify({...value, tts, voiceSelection:{...selection, registration}}, null, 2)+'\n```');
  const backup = join(dirname(selection.auditionPath), 'identity-before-registration-'+randomUUID()+'.md');
  writeFileSync(backup, source, {flag:'wx'});
  if (hash(readFileSync(identityPath)) !== args.expectedIdentitySha256) throw new Error('voice_registration_stale: identity changed during registration binding');
  const temporary = identityPath+'.'+randomUUID()+'.tmp'; writeFileSync(temporary,next); renameSync(temporary,identityPath);
  return {identityPath, identitySha256:hash(next), tts, registration, voicePath:chosen.audioPath, sheet:refreshSheet(identityPath),
    instruction:'Registered ID binding recorded without generation or changing the audition. Explicitly refresh requested episode tts and voiceReference from the character handoff before plan_audio. This records operator confirmation; it does not verify remote registration or listening quality.'};
}

/** Pin one generated candidate: identity tts and voiceSelection, the sheet's voice.wav and sample.txt. */
function selectCandidate(auditionPath: string, candidateId: string, userSelection: string) {
  const audition = JSON.parse(readFileSync(auditionPath, 'utf8')) as Audition;
  requireLocalCasting(audition.identityPath);
  if (audition.status !== 'ready' || ![1, 3].includes(audition.candidates.length)) throw new Error('Select only from a complete, unselected audition or sample');
  const chosen = audition.candidates.find(c => c.id === candidateId);
  if (!chosen) throw new Error('Unknown candidate');
  const recorded = chosen.generation as { generator?: string; arguments?: Record<string, unknown> };
  const config = ttsSchema.parse(chosen.tts);
  const actual = recorded.arguments || {};
  if (audition.target || config.voiceDirection) {
    const expected = compileSample(audition.sampleText, audition.acting, config, audition.sampleTurns);
    const actualRequest = Object.fromEntries(Object.entries(actual).filter(([key]) => !['outputPath','filename'].includes(key)));
    if (expected.generator !== recorded.generator || !isDeepStrictEqual(actualRequest, expected.generation))
      throw new Error('Candidate voice settings or acting differ from recorded generation; create a new audition');
  }
  if ((actual.voiceId || actual.voice || actual.voiceName) !== config.voiceId || actual.model !== config.model ||
      (config.engine === 'elevenlabs' && (recorded.generator !== 'tts_elevenlabs_generate' || actual.languageCode !== config.language || actual.stability !== config.stability || actual.similarity !== config.similarity)) ||
      (config.engine === 'gemini' && !['tts_generate','tts_gemini_38'].includes(recorded.generator || '')))
    throw new Error('Candidate voice settings differ from the recorded generation; create a new audition');
  for (const c of audition.candidates) if (!existsSync(c.audioPath) || hash(readFileSync(c.audioPath)) !== c.audioSha256) throw new Error('Audition audio changed; regenerate or restore original audio before selection');
  const source = readFileSync(audition.identityPath, 'utf8');
  if (hash(source) !== audition.identitySha256) throw new Error('Character identity changed after audition; create a new audition for the current character');
  const selection = { candidateId: chosen.id, userSelection, at: new Date().toISOString(), auditionPath, audioSha256: chosen.audioSha256 };
  let replaced = false;
  const next = source.replace(/```json\s*\n([\s\S]*?)```/g, (block, json: string) => {
    const value = JSON.parse(json) as Record<string, unknown>;
    if (!Object.hasOwn(value, 'tts') && !Object.hasOwn(value, 'character')) return block;
    if (replaced) throw new Error('Identity must store character and tts in one JSON block for audition selection');
    replaced = true;
    return '```json\n' + JSON.stringify({ ...value, tts: ttsSchema.parse(chosen.tts), voiceSelection: selection }, null, 2) + '\n```';
  });
  if (!replaced) throw new Error('Missing identity JSON');
  writeFileSync(join(dirname(auditionPath), 'identity-before-selection.md'), source, { flag: 'wx' });
  const temporary = audition.identityPath + '.' + randomUUID() + '.tmp';
  writeFileSync(temporary, next); renameSync(temporary, audition.identityPath);
  audition.status = 'selected'; audition.selected = { ...selection, identitySha256: hash(next) }; save(auditionPath, audition);
  // The chosen take becomes the sheet's voice.wav and sample.txt; any previous pair is kept in this audition folder.
  const folder = dirname(audition.identityPath);
  for (const [name, saved] of [['voice.wav', 'voice-before-selection.wav'], ['sample.txt', 'sample-before-selection.txt']])
    if (existsSync(join(folder, name))) copyFileSync(join(folder, name), join(dirname(auditionPath), saved));
  copyFileSync(chosen.audioPath, join(folder, 'voice.wav'));
  writeFileSync(join(folder, 'sample.txt'), audition.sampleText + '\n');
  return { auditionPath, identityPath: audition.identityPath, tts: chosen.tts, selection, voicePath: join(folder, 'voice.wav'), sheet: refreshSheet(audition.identityPath),
    instruction: 'The sheet now plays the chosen voice; update the episode SB_DOC.characters tts snapshot where the board should use it.' };
}
