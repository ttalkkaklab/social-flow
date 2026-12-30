/** Official song APIs. A request is submitted once; uncertain failures are reconciled by music routing. */
import * as fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { requireGeminiKey, requireElevenLabsKey, elevenLabsBaseUrl } from './config.js';
import { uploadGeminiFile } from './gemini-media.js';
import { bareFilenameSchema, saveAudioFile } from './media-utils.js';

export const LYRIA_SONG_MODELS = ['lyria-3-clip-preview', 'lyria-3.5', 'lyria-4'] as const;
export type LyriaSongModel = typeof LYRIA_SONG_MODELS[number];
export const DEFAULT_LYRIA_SONG_MODEL: LyriaSongModel = 'lyria-4';
export const LYRIA_REF_MIN_SECONDS = 3;
export const LYRIA_REF_MAX_SECONDS = 307;
/**
 * Google's inline ceiling per request (file-input-methods, read 2026-12-24). A Files API reference expires after
 * 48 hours and ends previousInteractionId edits; an inline one lasts as long as the stored interaction (up to 55 days).
 */
const LYRIA_INLINE_LIMIT = 100_000_000;
export const LYRIA_ZERO_CHARGE_BLOCK_CODES = new Set([
  'prohibited_content', 'recitation', 'safety', 'blocklist', 'content_blocked',
]);
export const LYRIA_OFFICIAL_UNIT_USD: Readonly<Record<LyriaSongModel, number>> = {
  'lyria-3-clip-preview': 0.04,
  'lyria-3.5': 0.08,
  'lyria-4': 0.10,
};

const files = { outputPath: z.string().optional(), filename: bareFilenameSchema('audio').optional() };
const lyriaFilename = bareFilenameSchema('audio').refine(
  name => /\.(mp3|wav)$/i.test(name),
  'Lyria outputs only .mp3 or .wav files',
);
const lyriaFiles = { outputPath: z.string().optional(), filename: lyriaFilename.optional() };

function refineLyriaSong(v: {
  model: LyriaSongModel;
  lyrics?: string;
  instrumental?: boolean;
  responseFormat?: 'mp3' | 'wav';
  refAudioPath?: string;
  previousInteractionId?: string;
  filename?: string;
}, ctx: z.RefinementCtx) {
  const effectiveInstrumental = v.previousInteractionId ? v.instrumental : (v.instrumental ?? true);
  if (effectiveInstrumental === true && v.lyrics) {
    ctx.addIssue({ code: 'custom', message: 'Instrumental music cannot include lyrics' });
  }
  if (v.responseFormat === 'wav' && v.model === 'lyria-3-clip-preview') {
    ctx.addIssue({ code: 'custom', message: 'lyria-3-clip-preview only supports mp3 output' });
  }
  if (v.refAudioPath && v.model !== 'lyria-4') {
    ctx.addIssue({ code: 'custom', message: 'refAudioPath is only supported by lyria-4' });
  }
  if (v.refAudioPath && !/\.(wav|mp3)$/i.test(v.refAudioPath)) {
    ctx.addIssue({ code: 'custom', message: 'refAudioPath must be a .wav or .mp3 instrumental file' });
  }
  if (v.previousInteractionId && v.model !== 'lyria-4') {
    ctx.addIssue({ code: 'custom', message: 'previousInteractionId multi-turn editing is only supported by lyria-4' });
  }
  if (v.filename) {
    const expectedExt = (v.responseFormat ?? 'mp3') === 'wav' ? '.wav' : '.mp3';
    if (!v.filename.toLowerCase().endsWith(expectedExt)) {
      ctx.addIssue({ code: 'custom', message: `filename must end with ${expectedExt} for ${v.responseFormat ?? 'mp3'} output` });
    }
  }
}

const lyriaClipSongSchema = z.object({
  model: z.literal('lyria-3-clip-preview').default('lyria-3-clip-preview'),
  prompt: z.string().min(1), lyrics: z.string().min(1).optional(),
  instrumental: z.boolean().optional(), ...lyriaFiles,
}).strict().superRefine((v, ctx) => refineLyriaSong(v, ctx));

const lyria35SongSchema = z.object({
  model: z.literal('lyria-3.5').default('lyria-3.5'),
  prompt: z.string().min(1), lyrics: z.string().min(1).optional(),
  instrumental: z.boolean().optional(),
  responseFormat: z.enum(['mp3', 'wav']).optional(), ...lyriaFiles,
}).strict().superRefine((v, ctx) => refineLyriaSong(v, ctx));

const lyria4SongSchema = z.object({
  model: z.literal('lyria-4').default('lyria-4'),
  prompt: z.string().min(1), lyrics: z.string().min(1).optional(),
  instrumental: z.boolean().optional(),
  responseFormat: z.enum(['mp3', 'wav']).optional(),
  refAudioPath: z.string().min(1).optional(),
  previousInteractionId: z.string().min(1).optional(), ...lyriaFiles,
}).strict().superRefine((v, ctx) => refineLyriaSong(v, ctx));

export const lyriaSongSchema = z.object({
  model: z.enum(LYRIA_SONG_MODELS).default(DEFAULT_LYRIA_SONG_MODEL),
  prompt: z.string().min(1), lyrics: z.string().min(1).optional(),
  instrumental: z.boolean().optional(),
  responseFormat: z.enum(['mp3', 'wav']).optional(),
  refAudioPath: z.string().min(1).optional(),
  previousInteractionId: z.string().min(1).optional(), ...lyriaFiles,
}).strict().superRefine((v, ctx) => refineLyriaSong(v, ctx));

export function lyriaSchemaForModel(model?: string): z.ZodTypeAny {
  if (model === 'lyria-3-clip-preview') return lyriaClipSongSchema;
  if (model === 'lyria-3.5') return lyria35SongSchema;
  if (model === 'lyria-4') return lyria4SongSchema;
  return lyriaSongSchema;
}

export function createLyriaClient(timeout = 600_000): GoogleGenAI {
  return new GoogleGenAI({ apiKey: requireGeminiKey(), httpOptions: { apiVersion: 'v1beta', timeout } });
}

export class LyriaSongError extends Error {
  readonly terminal: boolean;
  readonly providerId?: string;
  readonly code?: string;
  readonly phase: 'pre_dispatch' | 'provider' | 'post_response';
  constructor(message: string, opts: { terminal: boolean; providerId?: string; code?: string; phase: 'pre_dispatch' | 'provider' | 'post_response' }) {
    super(message);
    this.name = 'LyriaSongError';
    this.terminal = opts.terminal;
    this.providerId = opts.providerId;
    this.code = opts.code;
    this.phase = opts.phase;
  }
}

export function classifyLyriaError(error: unknown, phase: 'pre_dispatch' | 'provider' | 'post_response' = 'provider'): {
  terminal: boolean; code?: string; status?: number;
} {
  if (phase === 'pre_dispatch') return { terminal: true };
  if (phase === 'post_response') return { terminal: false };
  const record = error && typeof error === 'object' ? error as Record<string, unknown> : undefined;
  const status = typeof record?.status === 'number' ? record.status
    : typeof record?.statusCode === 'number' ? record.statusCode : undefined;
  const nested = record?.error && typeof record.error === 'object' ? record.error as Record<string, unknown> : undefined;
  const rawCode = typeof nested?.code === 'string' ? nested.code
    : typeof record?.code === 'string' ? record.code : undefined;
  const code = rawCode?.toLowerCase();
  const terminal = status === 400 && Boolean(code && LYRIA_ZERO_CHARGE_BLOCK_CODES.has(code));
  return { terminal, code, status };
}

export function inspectLyriaReferenceAudio(refAudioPath: string): { mimeType: 'audio/wav' | 'audio/mpeg'; durationSeconds: number; bytes: number } {
  if (!fs.existsSync(refAudioPath) || !fs.statSync(refAudioPath).isFile()) {
    throw new LyriaSongError('lyria_ref_audio_missing: reference audio file does not exist', { terminal: true, phase: 'pre_dispatch' });
  }
  const bytes = fs.statSync(refAudioPath).size;
  if (bytes <= 0) {
    throw new LyriaSongError('lyria_ref_audio_empty: reference audio file is empty', { terminal: true, phase: 'pre_dispatch' });
  }
  let probed: { streams?: Array<{ codec_type?: string }>; format?: { format_name?: string; duration?: string } };
  try {
    probed = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-show_entries', 'stream=codec_type:format=format_name,duration', '-of', 'json', refAudioPath,
    ], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (error) {
    throw new LyriaSongError('lyria_ref_audio_unreadable: ' + String(error).slice(0, 300), { terminal: true, phase: 'pre_dispatch' });
  }
  const audioStream = probed.streams?.find(s => s.codec_type === 'audio');
  const durationSeconds = Number(probed.format?.duration);
  const formats = String(probed.format?.format_name ?? '').split(',').map(s => s.trim().toLowerCase());
  const mimeType: 'audio/wav' | 'audio/mpeg' | undefined = formats.includes('wav') ? 'audio/wav'
    : formats.includes('mp3') ? 'audio/mpeg' : undefined;
  if (!audioStream || !mimeType) {
    throw new LyriaSongError('lyria_ref_audio_format: reference audio must be a valid WAV or MP3 audio file', { terminal: true, phase: 'pre_dispatch' });
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds < LYRIA_REF_MIN_SECONDS || durationSeconds > LYRIA_REF_MAX_SECONDS) {
    throw new LyriaSongError(
      `lyria_ref_audio_duration: reference audio must be between ${LYRIA_REF_MIN_SECONDS}s and ${LYRIA_REF_MAX_SECONDS}s (got ${Number.isFinite(durationSeconds) ? durationSeconds.toFixed(1) : 'unknown'}s)`,
      { terminal: true, phase: 'pre_dispatch' },
    );
  }
  return { mimeType, durationSeconds, bytes };
}

const chunk = z.object({
  text: z.string().max(6132), durationMs: z.number().int().min(3000).max(120000),
  positiveStyles: z.array(z.string().min(1)).max(50), negativeStyles: z.array(z.string().min(1)).max(50).optional(),
  contextAdherence: z.enum(['low', 'medium', 'high']).optional(),
}).strict().superRefine((v, ctx) => {
  const lines = v.text.split('\n');
  if (lines.length > 30 || lines.some(line => line.length > 200)) ctx.addIssue({ code: 'custom', message: 'Each chunk allows 30 lines of at most 200 characters' });
});
export const elevenMusicSchema = z.object({
  modelId: z.enum(['music_v2', 'music_v2_5']).default('music_v2_5'),
  prompt: z.string().min(1).max(4100).optional(),
  compositionPlan: z.object({ chunks: z.array(chunk).min(1).max(30) }).strict().optional(),
  musicLengthMs: z.number().int().min(3000).max(600000).optional(),
  forceInstrumental: z.boolean().optional(), seed: z.number().int().min(0).max(2147483647).optional(),
  storeForInpainting: z.boolean().default(false), ...files,
}).strict().superRefine((v, ctx) => {
  if (!!v.prompt === !!v.compositionPlan) ctx.addIssue({ code: 'custom', message: 'Use exactly one of prompt or compositionPlan' });
  if (v.prompt && v.seed !== undefined) ctx.addIssue({ code: 'custom', message: 'seed requires compositionPlan' });
  if (v.compositionPlan && (v.musicLengthMs !== undefined || v.forceInstrumental !== undefined)) ctx.addIssue({ code: 'custom', message: 'Length and forceInstrumental require prompt mode' });
  if (v.compositionPlan && v.compositionPlan.chunks.reduce((sum, c) => sum + c.durationMs, 0) > 600000) ctx.addIssue({ code: 'custom', message: 'Composition exceeds 10 minutes' });
});
export async function generateLyriaSong(raw: unknown) {
  const a = lyriaSongSchema.parse(raw);
  const effectiveInstrumental = a.previousInteractionId ? a.instrumental : (a.instrumental ?? true);
  const parts = [a.prompt];
  if (effectiveInstrumental === true) parts.push('Instrumental only, no vocals.');
  else if (effectiveInstrumental === false) parts.push('Generate sung vocals.');
  if (a.lyrics) parts.push('Lyrics:\n' + a.lyrics);
  const textPrompt = parts.join('\n');

  const requestBody: Record<string, unknown> = { model: a.model, input: textPrompt };
  if (a.model === 'lyria-4') requestBody.store = true;
  if (a.previousInteractionId) requestBody.previous_interaction_id = a.previousInteractionId;
  if (a.responseFormat === 'wav') requestBody.response_format = { type: 'audio', mime_type: 'audio/wav' };

  let refTransport: 'inline' | 'files_api' | undefined;
  let uploadedFileName: string | undefined;
  if (a.refAudioPath) {
    const info = inspectLyriaReferenceAudio(a.refAudioPath);
    const data = fs.readFileSync(a.refAudioPath);
    const inlineInput = [
      { type: 'text', text: textPrompt },
      { type: 'audio', mime_type: info.mimeType, data: data.toString('base64') },
    ];
    const inlinePayloadSize = Buffer.byteLength(JSON.stringify({ ...requestBody, input: inlineInput }));
    if (inlinePayloadSize <= LYRIA_INLINE_LIMIT) {
      requestBody.input = inlineInput;
      refTransport = 'inline';
    } else {
      try {
        const uploaded = await uploadGeminiFile(a.refAudioPath, info.mimeType);
        uploadedFileName = uploaded.name;
        requestBody.input = [
          { type: 'text', text: textPrompt },
          { type: 'audio', uri: uploaded.uri, mime_type: info.mimeType },
        ];
        refTransport = 'files_api';
      } catch (error) {
        throw new LyriaSongError(
          'Lyria reference upload failed before generation: ' + (error instanceof Error ? error.message : String(error)),
          { terminal: true, phase: 'pre_dispatch' },
        );
      }
    }
  }

  const client = createLyriaClient(600_000);
  type LyriaInteraction = {
    id?: string;
    status?: string;
    output_audio?: { data?: string; mime_type?: string };
    output_text?: string;
    steps?: Array<{ type?: string; content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }> }>;
  };
  let result: LyriaInteraction;
  try {
    result = await client.interactions.create(
      requestBody as Parameters<typeof client.interactions.create>[0],
      { maxRetries: 0, timeout: 600_000 },
    ) as unknown as LyriaInteraction;
  } catch (error) {
    const classified = classifyLyriaError(error, 'provider');
    throw new LyriaSongError(
      error instanceof Error ? error.message : String(error),
      { terminal: classified.terminal, code: classified.code, phase: 'provider' },
    );
  }

  const providerId = result.id;
  try {
    if (result.status === 'failed') {
      throw new Error('Lyria interaction failed');
    }
    const blocks = (result.steps ?? []).flatMap(step => step.type === 'model_output' ? step.content ?? [] : []);
    const stepAudio = blocks.find(b => b.type === 'audio' && b.data);
    const audio = (stepAudio && stepAudio.type === 'audio' ? stepAudio : undefined) ?? (result.output_audio?.data ? result.output_audio : undefined);
    if (!audio || !audio.data) throw new Error('Lyria returned no audio');

    const mime = (audio.mime_type ?? 'audio/mpeg').toLowerCase();
    const isWav = mime === 'audio/wav' || mime === 'audio/x-wav';
    const isMp3 = mime === 'audio/mp3' || mime === 'audio/mpeg';
    if (!isWav && !isMp3) throw new Error('Unexpected Lyria audio format: ' + audio.mime_type);
    if (a.responseFormat === 'wav' && !isWav) throw new Error('Requested audio/wav but Lyria returned: ' + mime);
    if (a.responseFormat === 'mp3' && !isMp3) throw new Error('Requested audio/mpeg but Lyria returned: ' + mime);

    const bytes = Buffer.from(audio.data, 'base64');
    if (!bytes.length) throw new Error('Lyria returned empty audio');

    const defaultFilename = isWav ? 'music.wav' : 'music.mp3';
    const stepLyrics = blocks
      .filter((b): b is { type: 'text'; text: string } => b.type === 'text' && typeof b.text === 'string' && b.text.length > 0)
      .map(b => b.text)
      .join('\n');
    const lyrics = stepLyrics || result.output_text || '';
    const audioPath = saveAudioFile(a.outputPath || process.cwd(), a.filename || defaultFilename, bytes);
    return {
      audioPath,
      providerId,
      model: a.model,
      mimeType: mime,
      lyrics,
      ...(refTransport ? { refTransport } : {}),
      ...(uploadedFileName ? { uploadedFileName } : {}),
    };
  } catch (error) {
    throw new LyriaSongError(
      error instanceof Error ? error.message : String(error),
      { terminal: false, providerId, phase: 'post_response' },
    );
  }
}
export async function generateElevenMusic(raw: unknown) {
  const { outputPath, filename, ...a } = elevenMusicSchema.parse(raw);
  const body = {
    model_id: a.modelId, prompt: a.prompt, music_length_ms: a.musicLengthMs,
    force_instrumental: a.forceInstrumental, seed: a.seed, store_for_inpainting: a.storeForInpainting,
    composition_plan: a.compositionPlan ? { chunks: a.compositionPlan.chunks.map(c => ({
      text: c.text, duration_ms: c.durationMs, positive_styles: c.positiveStyles,
      negative_styles: c.negativeStyles, context_adherence: c.contextAdherence,
    })) } : undefined,
  };
  const response = await fetch(`${elevenLabsBaseUrl()}/v1/music?output_format=mp3_48000_192`, {
    method: 'POST', headers: { 'xi-api-key': requireElevenLabsKey(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(600000),
  });
  if (!response.ok) throw new Error(`Eleven Music HTTP ${response.status}: ${(await response.text()).slice(0, 1200)}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error('Eleven Music returned empty audio');
  return { audioPath: saveAudioFile(outputPath || process.cwd(), filename || 'music.mp3', bytes),
    providerId: response.headers.get('song-id'), model: body.model_id };
}
