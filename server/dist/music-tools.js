import { toMcpJsonSchema } from './tool-define.js';
import { stableAudioSchema } from './stable-audio-mlx.js';
import { lyriaSongSchema } from './music-song-client.js';
const files = {
    outputPath: { type: 'string', description: 'Output directory, e.g. /work/episode/.work. Managed calls use it for the final WAV.' },
    filename: { type: 'string', description: 'Base filename, e.g. bgm.wav in managed calls, music.mp3 in standalone song calls.' },
};
const context = {
    directory: { type: 'string', description: 'Absolute episode or workspace directory, e.g. /work/data/demo/episodes/intro.' },
    assetId: { type: 'string', description: 'Stable cue or asset ID, e.g. base or tense.' },
    requestId: { type: 'string', description: 'Stable generation attempt ID, e.g. base-1; reuse after interruptions.' },
    reserveUsd: { type: 'number', exclusiveMinimum: 0, description: 'Estimated cost in USD for one Google Lyria request. Omit for a brief only.' },
};
export const MUSIC_TOOLS = [
    { name: 'music_catalog', title: 'Read music routes',
        description: 'Read the Google Lyria generation route and historical adapter contracts. Use music_plan for new work.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                engine: { type: 'string', enum: ['ace', 'lyria', 'suno-api', 'elevenlabs', 'mlx', 'stable-audio-mlx'], description: 'Music engine as saved in models.music.engine, e.g. lyria.' },
                model: { type: 'string', description: 'One exact model of that engine, e.g. lyria-4. Needs engine.' }
            } }, annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: 'music_plan', title: 'Plan a Google Lyria cue',
        description: 'Preview a storyboard score from story_music. Translate shot feel and discovery order into musical turns. Supply turns for every recurring passage and named section. Once the takes are joined, name the watched film\'s receipt as film: the seconds in the brief, lengths.minimumSeconds and the check of anchors then come from that cut. A sung cue returns its lyrics beside the brief. Repeat the reviewed request with confirm equal to review. Only ready contains a new score prompt. Blocked and reuse never submit. Standalone songs require standalone scope outside an episode. Include reserveUsd from the first preview to obtain a planId for music_execute. No provider call or spend.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { ...context,
                scope: { type: 'string', enum: ['storyboard', 'standalone', 'effect'] },
                film: { type: 'string', description: 'Storyboard scope: receipt of the joined film (join-cut-videos), relative to the episode, e.g. output/ep02-v2.receipt.json. Omit before the takes are joined.' },
                confirm: { type: 'object', additionalProperties: false, required: ['promptSha256', 'evidenceSha256'], properties: { promptSha256: { type: 'string' }, evidenceSha256: { type: 'string' } } },
                turns: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['spanId', 'shotId', 'atSeconds', 'action'], properties: {
                            spanId: { type: 'string' }, shotId: { type: 'string' }, atSeconds: { type: 'number', minimum: 0, description: 'Seconds within this shot.' },
                            action: { type: 'string', description: 'English musical change or hold, without story notes.' },
                            use: { type: 'string', enum: ['statement', 'replay', 'variation'], description: 'First turn of a passage only.' }
                        } } },
                args: { type: 'object', additionalProperties: false, properties: { prompt: { type: 'string', description: 'Standalone or audience effect only.' }, lyrics: { type: 'string' }, seconds: { type: 'number', exclusiveMinimum: 0 } } },
            }, required: ['directory', 'assetId', 'requestId'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
    { name: 'music_execute', title: 'Generate a Lyria recording or read its receipt',
        description: 'Submit a reviewed Google Lyria plan within the saved music authorization. Existing completed plans return their recording without another charge.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { directory: context.directory,
                planId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Plan ID recorded by an earlier managed music request.' } }, required: ['directory', 'planId'] },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } },
    { name: 'music_status', title: 'Inspect or reconcile a music request',
        description: 'Read a local music receipt, resume an interrupted Suno request from its recorded task ID, or update an ambiguous request after verified provider termination and billing evidence. Returns status, reservation, provider ID and output metadata. read and reconcile call no provider; resume only re-queries and downloads the existing task. Never certifies listening quality. Use music_plan and music_execute for new audio. Neither action resubmits; use a new attempt ID only after reconciliation.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { directory: context.directory, requestId: context.requestId,
                action: { type: 'string', enum: ['read', 'reconcile', 'resume'], default: 'read', description: 'Read status; resume a submission_unknown suno_generate request that has a provider ID; or reconcile only after provider termination and verified billing.' },
                executorStopped: { type: 'boolean', description: 'For interrupted submitting jobs: true only after confirming executor exit and provider termination.' },
                evidence: { type: 'string', description: 'Verified terminal/billing evidence, e.g. provider task abc failed; invoice shows $0.' },
                spentUsd: { type: 'number', minimum: 0, description: 'Verified charge for reconciliation, e.g. 0.05.' },
            }, required: ['directory', 'requestId'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
    { name: 'music_stable_audio_generate', title: 'Generate local Stable Audio music',
        description: 'Render a stereo 44.1 kHz WAV with the installed Medium model and SAME-L decoder. Describe the music in prompt, or edit a source clip with initAudioPath and inpaintRange. Returns the file path, measured duration and seed. Use MiniMax Music 3 for sung lyrics.',
        inputSchema: toMcpJsonSchema(stableAudioSchema, 'music_stable_audio_generate'),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
    { name: 'music_generate_song', title: 'Generate a Lyria song',
        description: 'Generate or edit music with Google Lyria 4, 3.5 or Clip. Korean lyrics belong in lyrics; musical directions belong in prompt. Lyria 4 (48 kHz, ~45s–5m, Paid Tier) supports WAV output (responseFormat:"wav"), one purely instrumental WAV/MP3 reference (refAudioPath, 3–307s) and multi-turn editing (previousInteractionId). Clip is fixed 30s MP3; 3.5 is up to ~3m. Returns local audio, model, provider ID and generated text.',
        inputSchema: toMcpJsonSchema(lyriaSongSchema, 'music_generate_song'),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
    { name: 'music_elevenlabs_generate', title: 'Generate Eleven Music',
        description: 'Generate music using the official ElevenLabs API from prompt OR compositionPlan. Returns local MP3 and song ID. Do NOT use for spoken dialogue — use tts_elevenlabs_generate. Length and forceInstrumental apply only to prompt; seed applies only to plan. Plan styles must be English; lyrics are in chunk text. Configured production uses music_plan. Audio-reference/inpainting chunks are not supported by this adapter.',
        inputSchema: { type: 'object', additionalProperties: false, properties: { ...files,
                modelId: { type: 'string', enum: ['music_v2', 'music_v2_5'], default: 'music_v2_5', description: 'Eleven Music model ID; managed execution inherits saved selection.' },
                prompt: { type: 'string', maxLength: 4100, description: 'Music description, e.g. 30 seconds of playful French pizzicato woodwinds and brushed snare at 112 BPM. Mutually exclusive with compositionPlan.' },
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
