import { z } from 'zod';
import { musicClipSchema, musicGenerateSchema, musicAdvancedSchema } from './music-client.js';
import { sunoGenerateSchema, sunoSoundSchema, assertGenerateArgs, SUNO_V6_MODELS, SUNO_SOUND_UNVERIFIED } from './suno-client.js';
import { MINIMAX_MUSIC3_MODEL, mlxMusicGenerateSchema, mlxMusicSchemaForModel } from './mlx-serve-client.js';
import { DEFAULT_LYRIA_SONG_MODEL, lyriaSongSchema, lyriaSchemaForModel, elevenMusicSchema } from './music-song-client.js';
import { STABLE_AUDIO_MEDIUM, stableAudioSchema } from './stable-audio-mlx.js';
import { adapterContracts } from './adapter-parameters.js';

export const lyriaMusicRoute = {
  engine: 'lyria', model: DEFAULT_LYRIA_SONG_MODEL, execution: 'music_execute', unavailable: 'pending',
} as const;

export const MUSIC_MODELS = [
  { engine: 'mlx', model: MINIMAX_MUSIC3_MODEL, tool: 'mlx_music_generate', vocals: true, duration: '1–360 seconds, upper bound', provider: 'Local MLX-Serve (8-bit)' },
  { engine: 'stable-audio-mlx', model: STABLE_AUDIO_MEDIUM, tool: 'music_stable_audio_generate', vocals: false, duration: 'Up to 380 seconds, sample-rounded', provider: 'Local Stability AI MLX CLI' },
  { engine: 'lyria', model: 'lyria-4', tool: 'music_generate_song', vocals: true, duration: '~45–300 seconds (up to 307 s); multi-turn editing and instrumental audio references', provider: 'Google official (Paid Tier)' },
  { engine: 'lyria', model: 'lyria-3-clip-preview', tool: 'music_generate_song', vocals: true, duration: '30 seconds; fixed', provider: 'Google official' },
  { engine: 'lyria', model: 'lyria-3.5', tool: 'music_generate_song', vocals: true, duration: 'Prompt-directed; measure output', provider: 'Google official' },
  { engine: 'lyria', model: 'models/lyria-realtime-exp', tool: 'music_generate_advanced', vocals: false, duration: 'Shut down 2026-12-15; historical reference only', provider: 'Google official (retired)' },
  ...SUNO_V6_MODELS.map(model => ({ engine: 'suno-api', model, tool: 'suno_generate', vocals: true, duration: '10–360 seconds in custom mode', provider: 'sunoapi.org third party, NOT Suno Platform' })),
  ...['music_v2', 'music_v2_5'].map(model => ({ engine: 'elevenlabs', model, tool: 'music_elevenlabs_generate', vocals: true, duration: '3–600 seconds', provider: 'ElevenLabs official' })),
];
interface Adapter { engine: string; purpose: string; schema: z.ZodTypeAny; fixedModel?: string; modelField?: string }
export const MUSIC_ADAPTERS: Record<string, Adapter> = {
  music_generate_clip: { engine: 'lyria', schema: musicClipSchema, fixedModel: 'lyria-3-clip-preview',
    purpose: 'Generate a fixed 30-second Google Lyria clip from a single prompt.' },
  music_generate_song: { engine: 'lyria', schema: lyriaSongSchema, modelField: 'model',
    purpose: 'Generate or edit an instrumental or vocal track with Google Lyria 4, 3.5 or Clip, with optional lyrics, WAV output, instrumental reference audio and multi-turn editing (Lyria 4).' },
  music_generate: { engine: 'lyria', schema: musicGenerateSchema, fixedModel: 'models/lyria-realtime-exp',
    purpose: 'Generate a Google Lyria RealTime instrumental from one prompt for a requested duration.' },
  music_generate_advanced: { engine: 'lyria', schema: musicAdvancedSchema, fixedModel: 'models/lyria-realtime-exp',
    purpose: 'Blend weighted prompts and adjust musical controls for a Google Lyria RealTime instrumental.' },
  suno_generate: { engine: 'suno-api', schema: sunoGenerateSchema, modelField: 'model',
    purpose: 'Generate two song variants through the third-party sunoapi.org V6 API.' },
  suno_generate_sound: { engine: 'suno-api', schema: sunoSoundSchema, modelField: 'model',
    purpose: 'Disabled. The sunoapi.org sounds API has no documented way to retrieve the finished audio.' },
  music_elevenlabs_generate: { engine: 'elevenlabs', schema: elevenMusicSchema, modelField: 'modelId',
    purpose: 'Generate an ElevenLabs music track from a prompt or a section-by-section composition plan.' },
  music_stable_audio_generate: { engine: 'stable-audio-mlx', schema: stableAudioSchema, modelField: 'model',
    purpose: 'Generate music with Stable Audio 3 Medium on Apple Silicon, optionally varying or inpainting a source recording.' },
  mlx_music_generate: { engine: 'mlx', schema: mlxMusicGenerateSchema, modelField: 'model',
    purpose: 'Generate music locally with the selected MLX Core music pack.' },
};
function shape(schema: z.ZodTypeAny): z.ZodRawShape {
  if (schema instanceof z.ZodEffects) return shape(schema.innerType());
  return schema instanceof z.ZodObject ? schema.shape : {};
}
export function parseMusicArgs(tool: string, input: Record<string, unknown>) {
  const adapter = MUSIC_ADAPTERS[tool];
  if (!adapter) throw new Error('music_adapter_unsupported');
  const schema = tool === 'mlx_music_generate' ? mlxMusicSchemaForModel(typeof input.model === 'string' ? input.model : undefined)
    : tool === 'music_generate_song' ? lyriaSchemaForModel(typeof input.model === 'string' ? input.model : undefined)
    : adapter.schema;
  for (const key of Object.keys(input)) if (!Object.hasOwn(shape(schema), key)) throw new Error('music_argument_unsupported: ' + key);
  const args = schema.parse(input) as Record<string, unknown>;
  if (tool === 'suno_generate') assertGenerateArgs(sunoGenerateSchema.parse(args));
  if (tool === 'suno_generate_sound') throw new Error(SUNO_SOUND_UNVERIFIED);
  return args;
}
/** One engine's adapters, and those serving one model when named, each with its parameters as JSON Schema: shared names apart from its own. */
export function musicAdapterContracts(engine: string, model?: string) {
  const known = model === undefined || engine === 'mlx' || MUSIC_MODELS.some(row => row.engine === engine && row.model === model);
  const matches = musicCatalog().adapters.filter(row => {
    if (!known || row.engine !== engine) return false;
    if (model === undefined) return true;
    if (row.fixedModel) return row.fixedModel === model;
    const { schema, modelField } = MUSIC_ADAPTERS[row.tool];
    return !!modelField && shape(schema)[modelField].safeParse(model).success;
  });
  if (engine === 'mlx' && model) {
    const schema = mlxMusicSchemaForModel(model);
    return adapterContracts('music', matches.map(row => ({ ...row, fields: Object.keys(shape(schema)) })),
      { mlx_music_generate: { schema } }, { engine, model });
  }
  if (engine === 'lyria' && model && matches.some(row => row.tool === 'music_generate_song')) {
    const schema = lyriaSchemaForModel(model);
    return adapterContracts('music', matches.map(row => row.tool === 'music_generate_song' ? { ...row, fields: Object.keys(shape(schema)) } : row),
      { ...MUSIC_ADAPTERS, music_generate_song: { ...MUSIC_ADAPTERS.music_generate_song, schema } }, { engine, model });
  }
  return adapterContracts('music', matches, MUSIC_ADAPTERS, { engine, model });
}
export function musicCatalog() {
  return { version: 1, revision: '2026-12-27', models: MUSIC_MODELS, generation: lyriaMusicRoute,
    noGeneration: { engine: 'none' },
    adapters: Object.entries(MUSIC_ADAPTERS).map(([tool, a]) => ({ tool, engine: a.engine, purpose: a.purpose, fixedModel: a.fixedModel, fields: Object.keys(shape(a.schema)) })),
    local: { engine: 'mlx', tool: 'mlx_music_generate', model: 'Exact installed MLX Core music pack ID; no automatic pack selection' },
    unimplemented: [{ engine: 'suno-official', reason: 'Official platform exists; authenticated request schema not verified', source: 'https://platform.suno.com/' },
      { engine: 'lyria-vertex', reason: 'Separate Cloud authentication and predict contract; not a Gemini adapter' }],
    sources: ['https://aistudio.google.com/docs/music-generation', 'https://aistudio.google.com/docs/realtime-music-generation',
      'https://elevenlabs.io/docs/api-reference/music/compose', 'https://docs.sunoapi.org/suno-api/generate-music',
      'https://github.com/ddalcu/mlx-serve/blob/v26.11.3/src/plugins/music3/plugin.zig',
      'https://github.com/Stability-AI/stable-audio-3/blob/790793b89ddceea612be9ce42ff6830d18f6fa57/optimized/mlx/scripts/sa3_mlx.py'],
  };
}
export function isManagedMusicCall(tool: string, args: unknown): boolean {
  return Object.hasOwn(MUSIC_ADAPTERS, tool) && !!args && typeof args === 'object' && 'musicContext' in args;
}
