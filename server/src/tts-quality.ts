import { authorizeSpeed } from '../../skills/produce/references/tts-speed-policy.js';
/** Scene-level speech generation with provenance: one take, returned as `not_reviewed`. */
import { z } from 'zod';
import { disabledToolPatterns, disabledToolsFile } from './config.js';
import { resolveToolGate } from './tool-gate.js';
import { bareFilenameSchema } from './media-utils.js';
import { prepareSpeech, SPEECH_GENERATORS } from './tts-adapters.js';
import { meteredPrice, priceOf, recordUsage } from './usage-ledger.js';

export const GENERATORS = SPEECH_GENERATORS;
/** A user's request for a blind transcription check. It is recorded for the host review; nothing transcribes automatically. */
export const transcriptCheckSchema = z.object({
  requestedBy: z.string().trim().min(1).max(200),
  reason: z.string().trim().min(10).max(1000),
}).strict();
export const checkedSpeechSchema = z.object({
  generator: z.enum(GENERATORS),
  generation: z.record(z.unknown()),
  expectedText: z.string().trim().min(1).max(4000),
  language: z.string().trim().min(2).max(80),
  delivery: z.string().trim().min(1).max(2000),
  outputPath: z.string().min(1),
  filename: bareFilenameSchema('audio').refine(s => s.endsWith('.wav'), 'Use a .wav filename'),
  maxAttempts: z.number().int().min(1).max(3).default(3),
  rejectTake: z.object({ audioSha256: z.string().regex(/^[a-f0-9]{64}$/), reason: z.string().trim().min(10).max(1000) }).strict().optional(),
  transcriptCheck: transcriptCheckSchema.optional(),
  /** The scene's narration[].tts sentences in order. */
  segments: z.array(z.string().trim().min(1).max(1000)).min(1).max(80).optional(),
  episode: z.object({
    texts: z.array(z.string().trim().min(1).max(4000)).min(1).max(80),
    index: z.number().int().nonnegative(), seed: z.number().int().min(0).max(4_294_967_295),
  }).strict().optional(),
  sentencePause: z.number().min(0.25).max(1.5).default(0.5),
  playbackSpeed: z.number().min(0.5).max(3).default(1),
}).strict().superRefine((value, ctx) => {
  if (value.episode && (value.episode.index >= value.episode.texts.length || normalizeSpeech(value.episode.texts[value.episode.index]) !== normalizeSpeech(value.expectedText))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['episode'], message: 'episode.index must select the complete expectedText' });
  }
  if (value.generator === 'tts_elevenlabs_generate' && value.playbackSpeed !== 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['playbackSpeed'], message: 'ElevenLabs v4 narration must ship at playbackSpeed 1; express delivery with audio tags' });
  }
  if (value.segments && normalizeSpeech(value.segments.join(' ')) !== normalizeSpeech(value.expectedText)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['segments'], message: 'segments joined must read exactly as expectedText' });
  }
});
export type CheckedSpeechRequest = z.infer<typeof checkedSpeechSchema>;
const normalizeSpeech = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '');

interface GenerationResult { success: boolean; audioPath?: string; path?: string; error?: string; characterCost?: number; requestId?: string }
interface PreparedGeneration {
  args: Record<string, unknown>;
  run: () => Promise<GenerationResult>;
}
/** Parse before spending anything; nested args cannot override the output or change the voice. */
export function prepareGeneration(request: CheckedSpeechRequest): PreparedGeneration {
  const args: Record<string, unknown> = { ...request.generation, outputPath: request.outputPath, filename: request.filename };
  if (request.generator === 'tts_elevenlabs_generate' && request.episode) {
    const { texts, index, seed } = request.episode;
    if (args.seed !== undefined && args.seed !== seed) throw new Error('generation.seed must match the episode seed');
    const previousText = texts.slice(0, index).join(' ').slice(-100), nextText = texts.slice(index + 1).join(' ').slice(0, 100);
    for (const [key, value] of Object.entries({ previousText, nextText })) {
      if (args[key] !== undefined && args[key] !== value) throw new Error(`${key} must match the episode text order`);
      if (value) args[key] = value; else delete args[key];
    }
    args.seed = seed;
  }
  const selected = prepareSpeech(request.generator, {
    ...args, ...(request.generator === 'tts_elevenlabs_generate' ? { timestamps: true } : {}),
  });
  const parsed = selected.args;
  if (normalizeSpeech(selected.spokenText) !== normalizeSpeech(request.expectedText)) throw new Error('expectedText must match the complete spoken generation text; only punctuation, spacing, speaker labels and ElevenLabs acting tags may differ');
  if ('outputFormat' in parsed && !String(parsed.outputFormat).startsWith('wav_')) throw new Error('Checked narration requires WAV output');
  return { args: parsed, run: () => prepareSpeech(request.generator, parsed).run() };
}

export async function generateCheckedSpeech(input: CheckedSpeechRequest): Promise<Record<string, unknown>> {
  const request = checkedSpeechSchema.parse(input);
  const prepared = prepareGeneration(request);
  const gate = resolveToolGate(request.generator, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
  if (!gate.enabled) throw new Error(`Selected generator is disabled: ${gate.reason}`);
  authorizeSpeed(request.outputPath, 'generation', Number(prepared.args.speed ?? 1));
  // tts_generate_checked is kept out of the index.ts ledger wrapper, so the take records itself
  // under the generator that billed it — the tool name has no price key.
  const started = Date.now(); let result: GenerationResult | undefined;
  try { result = await prepared.run(); }
  finally {
    const price = meteredPrice(priceOf(request.generator, prepared.args), result);
    recordUsage(request.outputPath, { ts: new Date().toISOString(), tool: request.generator, ok: result?.success === true, ms: Date.now() - started,
      ...price, note: price.note ?? 'Checked speech take', detail: { ...(result?.requestId ? { requestId: result.requestId } : {}) } });
  }
  return { ...result, status: 'not_reviewed', nextAction: 'Use host_review only if review was requested. No automatic scoring or retakes.' };
}
