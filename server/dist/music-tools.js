import { zodToJsonSchema } from 'zod-to-json-schema';
import { stableAudioSchema } from './stable-audio-mlx.js';
const files = {
    outputPath: { type: 'string', description: 'Output directory, e.g. /work/episode/.work. Managed calls use it for the final WAV.' },
    filename: { type: 'string', description: 'Base filename, e.g. bgm.wav in managed calls, music.mp3 in standalone song calls.' },
};
const context = {
    directory: { type: 'string', description: 'Absolute episode or workspace directory, e.g. /work/data/demo/episodes/intro.' },
    assetId: { type: 'string', description: 'Stable cue or asset ID, e.g. base or tense.' },
    requestId: { type: 'string', description: 'Stable generation attempt ID, e.g. base-1; reuse after interruptions.' },
    reserveUsd: { type: 'number', minimum: 0, description: 'Total provider estimate including all variants, e.g. 0.5. Required and positive for API engines; omit or 0 for local MLX. Not an invoice cap.' },
};
export const MUSIC_TOOLS = [
    { name: 'music_catalog', title: 'Read music routes',
        description: 'Read the ACE Music generation route and historical adapter contracts. Use music_plan for new work.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                engine: { type: 'string', enum: ['ace', 'lyria', 'suno-api', 'elevenlabs', 'mlx', 'stable-audio-mlx'], description: 'Music engine as saved in models.music.engine, e.g. lyria.' },
                model: { type: 'string', description: 'One exact model of that engine, e.g. lyria-3.5. Needs engine.' }
            } }, annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: 'music_plan', title: 'Plan an ACE Music cue',
        description: 'Preview a storyboard score from story_music. Translate shot feel and discovery order into musical turns. Supply turns for every recurring passage and named section. Repeat the reviewed request with confirm equal to review. Only ready contains a new score prompt. Blocked and reuse never submit. Standalone songs require standalone scope outside an episode. No provider call or spend.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { ...context,
                scope: { type: 'string', enum: ['storyboard', 'standalone', 'effect'] },
                confirm: { type: 'object', additionalProperties: false, required: ['promptSha256', 'evidenceSha256'], properties: { promptSha256: { type: 'string' }, evidenceSha256: { type: 'string' } } },
                turns: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['spanId', 'shotId', 'atSeconds', 'action'], properties: {
                            spanId: { type: 'string' }, shotId: { type: 'string' }, atSeconds: { type: 'number', minimum: 0, description: 'Seconds within this shot.' },
                            action: { type: 'string', description: 'English musical change or hold, without story notes.' },
                            use: { type: 'string', enum: ['statement', 'replay', 'variation'], description: 'First turn of a passage only.' }
                        } } },
                args: { type: 'object', additionalProperties: false, properties: { prompt: { type: 'string', description: 'Standalone or audience effect only.' }, lyrics: { type: 'string' }, seconds: { type: 'number', exclusiveMinimum: 0 } } },
            }, required: ['directory', 'assetId', 'requestId'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
    { name: 'music_execute', title: 'Recover a historical music result',
        description: 'Read a previously completed managed recording by plan ID. New songs and instrumentals use the external ACE handoff returned by music_plan.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { directory: context.directory,
                planId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Plan ID recorded by an earlier managed music request.' } }, required: ['directory', 'planId'] },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } },
    { name: 'music_status', title: 'Inspect or reconcile a music request',
        description: 'Read a local music receipt, resume an interrupted Suno request from its recorded task ID, or update an ambiguous request after verified provider termination and billing evidence. Returns status, reservation, provider ID and output metadata. read and reconcile call no provider; resume only re-queries and downloads the existing task. Never certifies listening quality. Use music_plan and connected ACE Music for new audio. Neither action resubmits; use a new attempt ID only after reconciliation.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { directory: context.directory, requestId: context.requestId,
                action: { type: 'string', enum: ['read', 'reconcile', 'resume'], default: 'read', description: 'Read status; resume a submission_unknown suno_generate request that has a provider ID; or reconcile only after provider termination and verified billing.' },
                executorStopped: { type: 'boolean', description: 'For interrupted submitting jobs: true only after confirming executor exit and provider termination.' },
                evidence: { type: 'string', description: 'Verified terminal/billing evidence, e.g. provider task abc failed; invoice shows $0.' },
                spentUsd: { type: 'number', minimum: 0, description: 'Verified charge for reconciliation, e.g. 0.05.' },
            }, required: ['directory', 'requestId'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
    { name: 'music_stable_audio_generate', title: 'Generate local Stable Audio music',
        description: 'Render a stereo 44.1 kHz WAV with the installed Medium model and SAME-L decoder. Describe the music in prompt, or edit a source clip with initAudioPath and inpaintRange. Returns the file path, measured duration and seed. Use MiniMax Music 3 for sung lyrics.',
        inputSchema: zodToJsonSchema(stableAudioSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
    { name: 'music_generate_song', title: 'Generate a Lyria song',
        description: 'Generate music with Google Lyria Clip or 3.5. Korean lyrics belong in lyrics; musical directions belong in prompt. Clip is fixed 30s; 3.5 duration is prompted, not guaranteed. Returns local MP3, model, provider ID and generated text. Do NOT use for realtime weighted control — use music_generate_advanced. Configured production uses music_plan.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { ...files,
                model: { type: 'string', enum: ['lyria-3-clip-preview', 'lyria-3.5'], default: 'lyria-3.5', description: 'Google song model ID; managed execution inherits saved selection.' },
                prompt: { type: 'string', description: 'Music direction, e.g. warm acoustic piano, 90 BPM, a 60-second song.' },
                lyrics: { type: 'string', description: 'Optional exact lyrics, e.g. [Verse] followed by Korean text. Requires instrumental:false.' },
                instrumental: { type: 'boolean', default: true, description: 'Prompt for no vocals; incompatible with lyrics. Lyria has no native instrumental boolean.' },
            }, required: ['prompt'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
    { name: 'music_elevenlabs_generate', title: 'Generate Eleven Music',
        description: 'Generate music using the official ElevenLabs API from prompt OR compositionPlan. Returns local MP3 and song ID. Do NOT use for spoken dialogue — use tts_elevenlabs_generate. Length and forceInstrumental apply only to prompt; seed applies only to plan. Plan styles must be English; lyrics are in chunk text. Configured production uses music_plan. Audio-reference/inpainting chunks are not supported by this adapter.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { ...files,
                modelId: { type: 'string', enum: ['music_v2', 'music_v2_5'], default: 'music_v2_5', description: 'Eleven Music model ID; managed execution inherits saved selection.' },
                prompt: { type: 'string', maxLength: 4100, description: 'Music description, e.g. 30 seconds of soft piano under narration. Mutually exclusive with compositionPlan.' },
                musicLengthMs: { type: 'integer', minimum: 3000, maximum: 600000, description: 'Prompt-mode length in milliseconds, e.g. 30000.' },
                forceInstrumental: { type: 'boolean', description: 'Prompt-only native no-vocals control, e.g. true for BGM.' },
                seed: { type: 'integer', minimum: 0, maximum: 2147483647, description: 'Plan-only seed, e.g. 42. Does not guarantee exact reproducibility.' },
                storeForInpainting: { type: 'boolean', default: false, description: 'Store at provider for later editing, e.g. false. This adapter does not implement inpainting.' },
                compositionPlan: { type: 'object', description: 'Ordered generation chunks, e.g. one 15000ms verse. Mutually exclusive with prompt.', additionalProperties: false, required: ['chunks'], properties: {
                        chunks: { type: 'array', minItems: 1, maxItems: 30, description: 'Ordered sections, total at most 600000ms.', items: {
                                type: 'object', additionalProperties: false, required: ['text', 'durationMs', 'positiveStyles'], properties: {
                                    text: { type: 'string', maxLength: 6132, description: 'Lyrics/section cues, e.g. [Verse] followed by Korean lyrics; max 30 lines of 200 characters.' },
                                    durationMs: { type: 'integer', minimum: 3000, maximum: 120000, description: 'Section length, e.g. 15000.' },
                                    positiveStyles: { type: 'array', maxItems: 50, items: { type: 'string' }, description: 'English musical traits, e.g. ["warm piano", "Korean vocals"].' },
                                    negativeStyles: { type: 'array', maxItems: 50, items: { type: 'string' }, description: 'Optional traits to avoid, e.g. ["distortion"].' },
                                    contextAdherence: { type: 'string', enum: ['low', 'medium', 'high'], description: 'Optional consistency with surrounding chunks; high preserves surrounding musical context. Omit for the provider default.' },
                                },
                            } },
                    } },
            } }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
];
