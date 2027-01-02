import { text2ImageSchema, img2ImgSchema, openaiFrameOptions } from './image-client.js';
import { batchQuery } from './openai-batch.js';
import { fileQuery, accessQuery } from './openai-resources.js';
import { OUTFIT_ASPECTS } from './outfit-frames.js';
import { packagingSchema } from './packaging.js';
import { toMcpJsonSchema } from './tool-define.js';
import { concernReadSchema } from './transition-review.js';
import { shotReadSchema, legacyCutReadSchema, decisionReadSchema, pacingReadSchema, promisesSchema, promiseReadSchema } from './production-workflow.js';
import { returnPlanSchema, episodeAuthoringTools, storyboardAliases } from './episode-authoring-tools.js';
import { RESEARCH_TOOLS } from './tools-research.js';
import { sceneDefaultsSchema, sceneVideoDirectionSchema, shotCameraWorkInputSchema, shotLightingSchema, shotTimelineSchema, transitionCueSchema } from './msr-opening.js';
import { TIKTOK_TOOLS } from './tiktok-tools.js';
import { NOVEL_TOOLS } from './novel.js';
import { UPSCALE_TOOLS } from './video-upscale.js';
import { localVoxSchema } from './local-voxcpm2.js';
import { actionReviewSchema } from './video-routing.js';
import { actionFrames, actionTrace } from './action-trace.js';
import { flowToolSchema } from './flow-session.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { locationSchema } from './location.js';
import { proportionBatchSchema } from './character-proportion.js';
import { fasth3ExtendSchema, fasth3Img2VideoSchema, fasth3OmniSchema, fasth3Text2VideoSchema } from './fasth3-omni.js';
import { MUSIC_ADAPTERS } from './music-registry.js';
import { MUSIC_TOOLS } from './music-tools.js';
import { GENAI_TOOLS, openingPositionsProperty } from './astra-genai-tools.js';
import { GPT_IMAGE_MODELS, assertImageModelAvailable } from './image-models.js';
import { IMAGE_TIERS } from './gemini-image.js';
import { apiApprovalSchema, flowLimitSchema } from './flow-image.js';
import { IMAGE_ADAPTERS } from './image-registry.js';
const imageTier = { type: 'string', enum: [...IMAGE_TIERS], description: 'Gemini or host output tier. Check the model in image_catalog. Nano Banana 3 defaults to 2K in Flow.' };
const imagePixels = { type: 'string', pattern: '^[1-9]\\d{2,4}x[1-9]\\d{2,4}$', description: 'WIDTHxHEIGHT for pixel adapters. For Gemini prefer imageSize. Unsupported pixel combinations fail.' };
import { VIDEO_ADAPTERS } from './video-registry.js';
import { DURATION_TOOLS } from './video-duration.js';
import { sheetAssetSchema, stagingSchema } from './sheet-previz.js';
import { characterFieldsProperty } from './character-manage.js';
import { landingSchema, momentsSchema, boundaryBeforeSchema } from './shot-composition.js';
import { actionGuidesSchema } from './msr-opening.js';
import { compositionCheckSchema, lineCrossingSchema, coverageSchema, storyboardApplySchema, shotIconsSchema, shotImageBatchSchema, spatialContinuitySchema, sequencePatch, storySequenceSchema, storyMusicSchema, guideFramesSchema, openingSoundSchema, authoredPictureBeatsSchema, titlePlanSchema, primaryHookTypeIds, audienceDecisionSchema, storyboardReadSchema, sceneFramesSchema, sceneSpeakerReferencesSchema, sceneSpeakersSchema, sceneSchema, scenePatchSchema, sceneExitSchema, partEntrySchema, audienceEffectsSchema, sfxEntriesSchema, techniqueContract, cameraContract, motionThemeContract, motionGraphicTypes, stillCameraEffectList, shotViewContract, contract as storyboardContract } from './storyboard.js';
import { MUSIC_GENERATION_MODES, MUSIC_SCALES } from './music-client.js';
import { storyCatharsisSchema, storyEmotionSchema, storyIntensitySchema } from './story-devices.js';
import { hookFactorIds, openingReviewSchema, openingWitnessSchema } from './opening-review.js';
import beatFunctions from '../../skills/_shared/episode-authoring/beat-functions.json' with { type: 'json' };
import stageFields from '../../skills/_shared/episode-authoring/story-stage-fields.json' with { type: 'json' };
const passageProperty = { type: 'string', minLength: 1 };
const stageEvidence = { type: 'object', additionalProperties: false, required: ['answer', 'beat', 'quote'], properties: {
        answer: passageProperty, beat: { type: 'integer', minimum: 1 }, quote: passageProperty,
    } };
const synopsisStages = stageFields.map(field => field.key);
const storyStagesProperty = { type: 'object', additionalProperties: false, required: synopsisStages,
    properties: Object.fromEntries(stageFields.map(field => [field.key, { ...passageProperty, description: field.en[1] }])) };
const synopsisReading = { type: 'object', additionalProperties: false, required: ['readerId', 'revision', 'stages', 'cost', 'knowledge', 'unresolved'], properties: {
        readerId: passageProperty, revision: { type: 'string', pattern: '^[a-f0-9]{64}$' },
        knowledge: { type: 'object', additionalProperties: false, required: ['actor', 'beat', 'quote', 'access', 'unknown', 'stance'], properties: {
                actor: passageProperty, beat: { type: 'integer', minimum: 1 }, quote: passageProperty, access: passageProperty, unknown: passageProperty,
                stance: { type: 'string', enum: ['fact', 'hypothesis', 'probe', 'bluff', 'test'] }
            } },
        stages: { type: 'object', additionalProperties: false, required: synopsisStages, properties: Object.fromEntries(synopsisStages.map(k => [k, stageEvidence])) },
        promiseRead: zodToJsonSchema(promiseReadSchema, { $refStrategy: 'none' }),
        cost: passageProperty, unresolved: { type: 'array', items: passageProperty },
    } };
const hookFactorsProperty = { type: 'array', uniqueItems: true, items: { type: 'string', enum: hookFactorIds },
    description: 'Selected creative factors in priority order for this story. An empty array clears them. Each has distinct short- and long-form synopsis and storyboard practices.' };
/** Advertise only models that have not reached their shutdown date; the schema still rejects retired ones by name. */
const AVAILABLE_GPT_IMAGE_MODELS = GPT_IMAGE_MODELS.filter(model => { try {
    assertImageModelAvailable(model);
    return true;
}
catch {
    return false;
} });
import { ASTRA_VIDEO_FAST_DIMENSION_STEP, ASTRA_VIDEO_GUIDANCE_RANGES, guidanceToolKey, ASTRA_VIDEO_IC_LORA_ADAPTERS, ASTRA_VIDEO_LORAS, ASTRA_VIDEO_MAX_LORA_STRENGTH, ASTRA_VIDEO_MAX_REFERENCE_PIXELS, ASTRA_VIDEO_MAX_STG_BLOCK, ASTRA_VIDEO_MAX_STG_BLOCKS, ASTRA_VIDEO_FRAME_LIMITS, ASTRA_VIDEO_MAX_PIXELS, ASTRA_VIDEO_MAX_SEED, ASTRA_VIDEO_MIN_FRAMES, } from './astra-video-client.js';
import { DEFAULT_SEEDANCE_DURATION, DEFAULT_SEEDANCE_MODEL, DEFAULT_SEEDANCE_RESOLUTION, SEEDANCE_FPS, VALID_SEEDANCE_MODELS, VALID_SEEDANCE_RATIOS, VALID_SEEDANCE_RESOLUTIONS, } from './seedance-client.js';
import { HOSTED_VIDEO_ROUTES } from './hosted-video-routes.js';
import { klingVoiceRegisterSchema } from './kling-video.js';
import { minimaxImg2VideoSchema, minimaxReferenceSchema } from './minimax-video.js';
import { heygenImg2VideoSchema, heygenReferenceSchema } from './heygen-video.js';
import { DEFAULT_GEMINI_38_TTS_MODEL, DEFAULT_TTS_MODEL, DEFAULT_TTS_TEMPERATURE, DEFAULT_VOICE, GEMINI_38_TTS_MODELS, MAX_GEMINI_38_TTS_INPUT_CHARS, TTS_VOICE_NAMES, VALID_TTS_MODELS, } from './tts-client.js';
import { GENERATORS } from './tts-quality.js';
import { DEFAULT_ELEVENLABS_MODEL, DEFAULT_ELEVENLABS_OUTPUT_FORMAT, ELEVENLABS_DIALOGUE_MAX_INPUTS, ELEVENLABS_MODELS, ELEVENLABS_LANGUAGE_CODE_PATTERN, ELEVENLABS_OUTPUT_FORMATS, ELEVENLABS_TEXT_NORMALIZATION, ELEVENLABS_VOICE_CATEGORIES, MAX_ELEVENLABS_INPUT_CHARS, DEFAULT_ELEVENLABS_SFX_OUTPUT_FORMAT, DEFAULT_ELEVENLABS_SFX_PROMPT_INFLUENCE, ELEVENLABS_SFX_MODEL, ELEVENLABS_SFX_OUTPUT_FORMATS, ELEVENLABS_SFX_SECONDS, ELEVENLABS_SFX_USD_PER_MINUTE, MAX_ELEVENLABS_SFX_TEXT_CHARS, } from './elevenlabs-client.js';
import { DEFAULT_ZIMAGE_QUANTIZE, DEFAULT_ZIMAGE_STEPS, MAX_ZIMAGE_DIMENSION, MIN_ZIMAGE_DIMENSION, ZIMAGE_DIMENSION_STEP, ZIMAGE_QUANTIZE_OPTIONS, } from './zimage-client.js';
import { IDEOGRAM_COMPOSE_STEPS, IDEOGRAM_EDIT_STEPS, IDEOGRAM_TEXT_STEPS, ideogramEditSchema, ideogramGenerateSchema } from './ideogram-local.js';
import { DEFAULT_QWEN3_ASR_LANGUAGE, DEFAULT_QWEN3_ASR_MODEL, QWEN3_ASR_LANGUAGES, QWEN3_ASR_MODELS, } from './qwen3-asr-client.js';
import { BLENDER_INTERPOLATIONS, BLENDER_PREVIZ_ENGINES, BLENDER_PROXY_KINDS, BLENDER_RIG_BONES, BLENDER_ROOT_MOTIONS, DEFAULT_FRAME_END, DEFAULT_FRAME_START, DEFAULT_PREVIZ_ENGINE, DEFAULT_PREVIZ_FILENAME, DEFAULT_PREVIZ_HEIGHT, DEFAULT_PREVIZ_WIDTH, DEFAULT_SCENE_FPS, MAX_PREVIZ_FRAMES, } from './blender-bridge.js';
import { DEFAULT_SUNO_MODEL, SUNO_V6_MODELS, SUNO_PERSONA_MODELS, SUNO_SOUND_KEYS, SUNO_VOCAL_GENDERS, } from './suno-client.js';
import { DEFAULT_MLX_IMAGE_SIZE, DEFAULT_MLX_MUSIC_SECONDS, DEFAULT_MLX_VIDEO_FRAMES, DEFAULT_MLX_VIDEO_HEIGHT, DEFAULT_MLX_VIDEO_WIDTH, MAX_MLX_IMAGE_DIMENSION, MAX_MLX_IMAGE_REFS, MAX_MLX_MUSIC_SECONDS, MAX_MLX_VIDEO_DIMENSION, MAX_MLX_VIDEO_FRAMES, MAX_VIDEO_RGB_BYTES, MIN_MLX_IMAGE_DIMENSION, MIN_MLX_MUSIC_SECONDS, MIN_MLX_VIDEO_DIMENSION, MIN_MLX_VIDEO_FRAMES, MLX_IMAGE_DIMENSION_STEP, MLX_VIDEO_DIMENSION_STEP, MLX_VIDEO_DIMENSION_STEP_ONE_STAGE, MLX_VIDEO_FRAME_STEP, MLX_VIDEO_FPS, } from './mlx-serve-client.js';
import { speechCatalogSchema, speechPlanSchema, speechExecuteSchema, speechStatusSchema } from './tts-routing.js';
/**
 * Tool surface definitions. README §MCP tools is the per-tool table. Tools of a platform without a
 * credential file stay hidden, and tool profiles or disable settings can hide more.
 *
 * Publish tool descriptions embed the HITL contract: this server has no review gate, so most
 * publish calls are public at once (YouTube and TikTok uploads start private), and the
 * descriptions say never to call without user approval.
 *
 * Generation tools use provider-specific credentials, validated at call time. New music goes
 * through music_plan and music_execute to Google Lyria. Sound effects use sfx_elevenlabs_generate. Descriptions carry the short-form
 * pipeline context (channel profile voice, pinned seeds).
 *
 * Video engines declare their voice support. Gemini Omni 1.2 and Cloud Veo
 * generate speech without a pinned voice. The source of truth for which to use when is
 * skills/produce/references/video-model-selection.md; each tool description carries
 * its own summary so a caller who sees only the tool list can still pick an engine.
 *
 * Voice, scale, and mode lists derive from the canonical constants in each
 * client module — copying a 30-entry list into the schema invites the
 * accident where adding a model updates only one side.
 *
 * Every tool carries a title (display name) and annotations (behavior hints).
 * destructiveHint in particular translates "a call is immediately public" —
 * the nature of this server — into a form **the client can read**: the
 * description prose reaches only the model, never the approval UI.
 * The verdict table in docs/tool-contracts.md is the source of truth.
 */
/**
 * Shared ASTRA video property definitions (self-hosted LTX-2.5).
 *
 * Length is frames rather than seconds and sizes sit on a pixel grid, so the same four
 * numeric levers appear on every generation tool but retake. astra_video_retake takes none of them —
 * a retake inherits the source exactly.
 */
const ASTRA_HDR_PROPERTY = {
    type: 'string', enum: ['SRGB_LINEAR', 'ACESCG', 'ACESCCT'],
    description: 'Optional HDR input color space for BT.2020/HLG 10-bit output. Only without visual inputs; audio2video cannot combine hdr with imagePath. Verify color preservation in downstream assembly.',
};
const ASTRA_FRAME_LIMITS_DESCRIPTION = `every mode: ${ASTRA_VIDEO_FRAME_LIMITS.generate} (the live server's published ceiling, about 15.0s at 24fps). Longest successful renders in the live job log (2026-10-17): generate 361 at 1280x704 and 193 at 1024x1920; audio2video and keyframe 185 at 1024x1920; ingredients 161 at 1536x1024; guided 193 at 1280x704 text-only; fast, hq and ic_lora never above 121. The server refuses only two known 1280-wide failure bands (see astra_img2video); every other pair outside those measurements is unmeasured — it may fail or run slowly and hold the one-at-a-time queue for up to 1800s.`;
const astraNumFramesProperty = (mode) => ({
    type: 'integer',
    description: `Clip length in FRAMES, not seconds: 8k+1, minimum ${ASTRA_VIDEO_MIN_FRAMES}. Mode ceilings: ${ASTRA_FRAME_LIMITS_DESCRIPTION} ${mode === 'audio2video' ? 'Client compatibility default: explicitly sends 121' : 'Server default: 121'} (~5.0s at 24fps). Off-grid and over-limit values are refused before the call.`,
    minimum: ASTRA_VIDEO_MIN_FRAMES,
    maximum: ASTRA_VIDEO_FRAME_LIMITS[mode],
});
const ASTRA_AUTO_DURATION_PROPERTY = {
    type: 'object',
    description: 'Let the server pick the length inside a range instead of naming frames. After seconds are rounded at frameRate, the range must start at frame 1 or later, end at frame 121 or earlier, and contain an 8k+1 value. Mutually exclusive with numFrames and duration.',
    properties: {
        minSeconds: { type: 'number', description: 'Shortest acceptable clip length in seconds.' },
        maxSeconds: { type: 'number', description: 'Longest acceptable clip length in seconds.' },
    },
    required: ['minSeconds', 'maxSeconds'],
};
const ASTRA_WIDTH_PROPERTY = {
    type: 'integer',
    description: `Frame width in pixels (default: 1536, or 768 on tier "fast"). Must be within 64-1920 and a multiple of 64 — or of ${ASTRA_VIDEO_FAST_DIMENSION_STEP} within 32-1920 on tier "fast". width * height must not exceed ${ASTRA_VIDEO_MAX_PIXELS}. FOR 9:16 ASK FOR 1024x1920 FIRST. 1088x1920 exceeds the area ceiling at every frame count. The plugin's usual 1080x1920 is REFUSED, because 1080 is not a multiple of 64 or of 32. To fit a 1080x1920 canvas, widen the 1024-pixel output to 1080 (about 5.5%) in the edit or add side padding.`,
};
const ASTRA_HEIGHT_PROPERTY = {
    type: 'integer',
    description: `Frame height in pixels (default: 1024, or 512 on tier "fast"). Same per-edge range and grid rule as width, and the same ${ASTRA_VIDEO_MAX_PIXELS}-pixel area ceiling. For 9:16, use 1024x1920 first. 1088x1920 exceeds the area ceiling at every frame count. Never use 1080x1920, whose width is off the grid. To fit a 1080x1920 canvas, widen the 1024-pixel output to 1080 (about 5.5%) in the edit or add side padding.`,
};
const ASTRA_FRAME_RATE_PROPERTY = {
    type: 'number',
    description: 'Frames per second, 1-60 (default: 24). This sets playback speed against numFrames — 121 frames at 24fps is about 5.0s, at 12fps about 10.1s.',
    minimum: 1,
    maximum: 60,
};
const ASTRA_SEED_PROPERTY = {
    type: 'integer',
    description: `Decoding seed for reproducibility, 0-${ASTRA_VIDEO_MAX_SEED} (default: 42). The same seed with the same request gives the same clip.`,
    minimum: 0,
    maximum: ASTRA_VIDEO_MAX_SEED,
};
const ASTRA_LORA_PROPERTY = {
    type: 'array',
    description: `Distinct look adapters to load, at most 2. "cinemagraph" freezes the frame except for one moving element; "slow-motion" stretches the action. Give a bare name for strength 1.0, or {name, strength} with strength 0-${ASTRA_VIDEO_MAX_LORA_STRENGTH}. Duplicate names are refused. Accepted ONLY on tier "default" (mode generate) — any other tier is refused before the call.`,
    maxItems: 2,
    items: {
        oneOf: [
            { type: 'string', description: 'Adapter name at strength 1.0.', enum: [...ASTRA_VIDEO_LORAS] },
            {
                type: 'object',
                description: 'Adapter name with an explicit strength.',
                properties: {
                    name: { type: 'string', enum: [...ASTRA_VIDEO_LORAS], description: 'Adapter name.' },
                    strength: { type: 'number', minimum: 0, maximum: ASTRA_VIDEO_MAX_LORA_STRENGTH, description: `Adapter strength, 0-${ASTRA_VIDEO_MAX_LORA_STRENGTH}.` },
                },
                required: ['name', 'strength'],
                additionalProperties: false,
            },
        ],
    },
};
/** What each engine knob does (engine `--help`), so an agent can choose without the manual. */
const ASTRA_GUIDANCE_MEANING = {
    video_cfg_guidance_scale: 'Prompt adherence for the picture (CFG). Higher follows the prompt more literally but reduces variety; 1.0 = off.',
    video_stg_guidance_scale: 'Spatio-temporal guidance strength for the picture. Higher sharpens structure and motion coherence but can cost quality; 0.0 = off.',
    video_rescale_scale: 'Rescales the picture after guidance. Raise it when colours look oversaturated or burnt; 0.0 = off.',
    video_skip_step: 'Skip diffusion steps for the picture: 0 = none, 1 = every other step, 2 = two of every three. Faster, rougher.',
    a2v_guidance_scale: 'How strongly the audio drives the picture (audio-to-video cross-attention). Higher may tighten lip-sync; 1.0 = off.',
    audio_cfg_guidance_scale: 'Prompt adherence for the generated sound. Higher follows the prompt more literally; 1.0 = off.',
    audio_stg_guidance_scale: 'Spatio-temporal guidance strength for the sound; 0.0 = off.',
    audio_rescale_scale: 'Rescales the sound after guidance (experimental); 0.0 = off.',
    audio_skip_step: 'Skip diffusion steps for the sound, same scale as videoSkipStep.',
    v2a_guidance_scale: 'How strongly the picture drives the sound (video-to-audio cross-attention). Higher may tighten lip-sync; 1.0 = off.',
};
const ASTRA_STG_BLOCKS_PROPERTY = {
    type: 'array',
    description: `Transformer blocks perturbed by spatio-temporal guidance: 1-${ASTRA_VIDEO_MAX_STG_BLOCKS} distinct integers 0-${ASTRA_VIDEO_MAX_STG_BLOCK}. Only matters while the matching stg scale is above 0 — and on tier "hq" the default list is empty, so turning stg on there also needs a block list (e.g. [28]).`,
    minItems: 1,
    maxItems: ASTRA_VIDEO_MAX_STG_BLOCKS,
    uniqueItems: true,
    items: { type: 'integer', minimum: 0, maximum: ASTRA_VIDEO_MAX_STG_BLOCK },
};
const ASTRA_DURATION_PROPERTY = {
    type: 'number', exclusiveMinimum: 0,
    description: 'Clip length in seconds — the easy way to set length. Converted to the nearest 8k+1 frame count at frameRate (the shorter on a tie): at 24fps 1s→25, 2s→49, 4s→97, 5s→121, 8s→193 frames. Give only one of duration, numFrames and autoDuration (or audioMaxDuration); a length outside the mode\'s frame range is refused with the seconds it accepts.',
};
const ASTRA_GENERATE_AUDIO_PROPERTY = {
    type: 'boolean',
    description: 'false = return a silent mp4 (the sound stream is stripped after generation; render time is the same). Default true. On audio2video false also removes the supplied sound.',
};
const ASTRA_GUIDANCE_PROPERTY = {
    type: 'object',
    description: 'Optional engine guidance knobs; leave it out unless a render needs correcting — every omitted key keeps the pipeline default, and the defaults are tuned. Typical fixes: ignores the prompt → raise videoCfgGuidanceScale (default 3.0) a little; oversaturated or burnt colours → raise videoRescaleScale or lower videoCfgGuidanceScale; lip-sync loose on audio2video → raise a2vGuidanceScale. Defaults for guided, fast, keyframe and audio2video: videoCfg 3.0 · videoStg 1.0 · videoRescale 0.7 · videoStgBlocks [28] · videoSkipStep 0 · a2v 3.0 · audioCfg 7.0 · audioStg 1.0 · audioRescale 0.7 · audioStgBlocks [28] · audioSkipStep 0 · v2a 3.0. tier "hq" differs: videoStg 0.0 · videoRescale 0.45 · videoStgBlocks [] · audioStg 0.0 · audioRescale 1.0 — so on hq a stg scale does nothing unless you also give its block list. Ranges are the server\'s conservative bounds, not measured quality guidance. Accepted on the step-based modes only (tiers "guided", "fast", "hq", and the keyframe and audio2video tools).',
    properties: {
        ...Object.fromEntries(Object.entries(ASTRA_VIDEO_GUIDANCE_RANGES).map(([key, [minimum, maximum]]) => [guidanceToolKey(key), {
                type: key.endsWith('_skip_step') ? 'integer' : 'number',
                minimum,
                maximum,
                description: `${ASTRA_GUIDANCE_MEANING[key]} Range ${minimum}-${maximum}. Engine flag --${key.replaceAll('_', '-')}.`,
            }])),
        videoStgBlocks: ASTRA_STG_BLOCKS_PROPERTY,
        audioStgBlocks: ASTRA_STG_BLOCKS_PROPERTY,
    },
    additionalProperties: false,
};
const ASTRA_NEGATIVE_PROMPT_PROPERTY = {
    type: 'string',
    description: 'What to keep out of the frame, at most 2000 characters. Include subtitles, captions, dialogue text, typography, letters, logos and watermarks. Accepted ONLY on tiers "guided" and "fast" and on the keyframe/audio2video tools — mode generate has no such field and it is refused before the call.',
};
const ASTRA_STEPS_PROPERTY = {
    type: 'integer',
    description: 'Denoising steps, 1-50. More steps means longer render, not always a better clip. Accepted on the same modes as negativePrompt — never on tier "default".',
    minimum: 1,
    maximum: 50,
};
const ASTRA_GENERATED_KEYFRAMES_PROPERTY = {
    type: 'integer',
    description: 'How many intermediate keyframes the pipeline generates for itself first, 0-16 (default: 0). Raises coherence over a long move at the cost of render time. Not available on the keyframe, audio2video or retake tools.',
    minimum: 0,
    maximum: 16,
};
const ASTRA_OUTPUT_PATH_PROPERTY = {
    type: 'string',
    description: 'Directory to save the generated video in (default: current working directory).',
};
const ASTRA_FILENAME_PROPERTY = {
    type: 'string',
    description: 'File name for the generated video (default: astra_<timestamp>.mp4). A bare name — put the directory in outputPath.',
};
const ASTRA_LIMITS_LINE = 'Uploads: 10/min per key. Job acceptance: 5/min and 60/hour per key. The waiting queue holds 20 jobs, and each /v1/jobs JSON body is limited to 1 MiB.';
/**
 * Shared Seedance property definitions (BytePlus ModelArk) — lists and
 * defaults derive from the capability table in seedance-client.ts. Per-model
 * constraints (resolution, duration, references) can't be expressed in a
 * single schema enum, so the client's superRefine rejects them before the call.
 */
const SEEDANCE_MODEL_PROPERTY = {
    type: 'string',
    description: `BytePlus ModelArk model ID (default: ${DEFAULT_SEEDANCE_MODEL}). Standard 2.5 supports 30s, 4k and 30 images. Flash supports 30s, 720p and 10 images. Enable the selected model in ModelArk.`,
    enum: [...VALID_SEEDANCE_MODELS],
    default: DEFAULT_SEEDANCE_MODEL,
};
const SEEDANCE_RESOLUTION_PROPERTY = {
    type: 'string',
    description: `Output resolution (default: "${DEFAULT_SEEDANCE_RESOLUTION}"). Support differs per model — standard 2.5 and 2.0 reach 4k; Flash, Fast and Mini reach 720p.`,
    enum: [...VALID_SEEDANCE_RESOLUTIONS],
    default: DEFAULT_SEEDANCE_RESOLUTION,
};
const SEEDANCE_DURATION_PROPERTY = {
    type: 'number',
    description: `Clip length in seconds (default: ${DEFAULT_SEEDANCE_DURATION}). Range differs per model — 2.5 and Flash accept 4-30, the 2.0 series 4-15; -1 lets the model decide. Frame rate is fixed at ${SEEDANCE_FPS} fps. Cost scales linearly with duration.`,
    default: DEFAULT_SEEDANCE_DURATION,
};
const SEEDANCE_AUDIO_PROPERTY = {
    type: 'boolean',
    description: 'Generate a soundtrack with the video (default: false). The vendor default is true. A character who speaks in the clip goes through seedance_reference with the speaker\'s voice sample; video_plan refuses spoken cuts on the text and image lanes.',
    default: false,
};
const SEEDANCE_WATERMARK_PROPERTY = {
    type: 'boolean',
    description: 'Burn a visible "AI Generated" mark into the bottom-right corner (default: false).',
    default: false,
};
const SEEDANCE_RATIO_VALUES = [...VALID_SEEDANCE_RATIOS];
/** Shared TTS property definitions (Gemini TTS) — lists derive from the tts-client.ts source of truth */
const TTS_VOICE_ENUM = [...TTS_VOICE_NAMES];
const TTS_VOICE_PROPERTY = {
    type: 'string',
    description: `Voice to use (default: "${DEFAULT_VOICE}"). Call tts_list_voices for the personality of each.`,
    enum: TTS_VOICE_ENUM,
    default: DEFAULT_VOICE,
};
const TTS_MODEL_PROPERTY = {
    type: 'string',
    description: 'TTS model (default: gemini-2.5-flash-preview-tts — cheapest, free tier). gemini-2.5-pro-preview-tts: higher quality, no free tier, and the fallback when flash keeps returning no audio for a script. gemini-3.1-flash-tts-preview: newest, streaming-capable; unit price unconfirmed in prices.tsv.',
    enum: [...VALID_TTS_MODELS],
    default: DEFAULT_TTS_MODEL,
};
const TTS_TEMPERATURE_PROPERTY = {
    type: 'number',
    description: `Sampling temperature 0–2 (default ${DEFAULT_TTS_TEMPERATURE} — recommended for take-to-take voice consistency in narration/briefing; use 0.6–0.7 for expressive storytelling; provider default is 1.0)`,
    minimum: 0,
    maximum: 2,
    default: DEFAULT_TTS_TEMPERATURE,
};
/** Shared ElevenLabs property definitions — lists derive from the elevenlabs-client.ts source of truth */
const ELEVENLABS_VOICE_ID_PROPERTY = {
    type: 'string',
    description: 'ElevenLabs voice_id (the 20-character ID, not the display name — e.g. "21m00Tcm4TlvDq8ikWAM"). No default: the premade set rotates (the legacy voices retire 2026-12-31), so pin one in data/<slug>/profile.md §2 and reuse it. Find IDs with tts_elevenlabs_voices or on the Voice Library page.',
    pattern: '^[A-Za-z0-9_-]{1,64}$',
};
const ELEVENLABS_OUTPUT_FORMAT_PROPERTY = {
    type: 'string',
    description: `Audio container and sample rate (default: "${DEFAULT_ELEVENLABS_OUTPUT_FORMAT}" — mono 16-bit WAV at 24kHz, the same spec as tts_generate, so the produce builder takes it as-is). wav_48000 is also on every plan; wav_44100 needs the Pro tier or above (403 below that, measured). mp3_* is for non-pipeline use only — build-reel.sh reads any non-RIFF narration file as raw PCM. The filename extension, if given, must match (.wav / .mp3).`,
    enum: [...ELEVENLABS_OUTPUT_FORMATS],
    default: DEFAULT_ELEVENLABS_OUTPUT_FORMAT,
};
const ELEVENLABS_TIMESTAMPS_PROPERTY = {
    type: 'boolean',
    description: 'Also fetch per-character timing (default: false). Uses the with-timestamps endpoint at the same price and writes <audio basename>.alignment.json next to the audio — the vendor\'s `alignment` (start/end seconds for every input character) and `normalized_alignment` verbatim. Read `alignment`: for Korean the normalized one is romanized and cannot index the source text.',
    default: false,
};
const ELEVENLABS_LANGUAGE_CODE_PROPERTY = {
    type: 'string',
    description: 'Text language, e.g. "ko", "en", "ja". v4 also accepts ast, yue, ceb and fil for languages without a two-letter code. Omit for automatic detection.',
    pattern: ELEVENLABS_LANGUAGE_CODE_PATTERN,
};
const ELEVENLABS_SEED_PROPERTY = {
    type: 'integer',
    description: 'Best-effort seed 0–4294967295, e.g. 42. Same inputs can still vary; preserve for comparison, never promise deterministic audio.',
    minimum: 0,
    maximum: 4294967295,
};
const ELEVENLABS_NORMALIZATION_PROPERTY = {
    type: 'string',
    description: 'Text normalization: "auto" (vendor default), "on" (normalize numbers and dates), "off" (skip). Example: "on" for a script containing dates.',
    enum: [...ELEVENLABS_TEXT_NORMALIZATION],
};
const ELEVENLABS_STABILITY_PROPERTY = {
    type: 'number',
    description: 'v4 delivery stability 0–1, e.g. 0.5 (vendor default). Lower permits more expressive variation; higher is steadier. Preserve a pinned value across retakes.',
    minimum: 0,
    maximum: 1,
};
/** Shared music property definitions (Lyria) — scale/mode lists derive from the music-client.ts source of truth */
const MUSIC_SCALE_ENUM = [...MUSIC_SCALES];
const MUSIC_MODE_ENUM = [...MUSIC_GENERATION_MODES];
const MUSIC_DURATION_PROPERTY = {
    type: 'number',
    description: 'Duration of the generated music in seconds (5-300, default: 30)',
    minimum: 5,
    maximum: 300,
    default: 30,
};
/** Shared tail for the per-platform publish tools — final-copy contract + post-publish report */
const SNS_HITL_LINE = 'Captions and titles are posted verbatim, with no rewriting — pass the final copy, hashtags included. Publishing needs the user\'s authorization for this post, or an approved standing growth plan (growth-plan.md status: approved) that covers it. After publishing, report the permalink from the response to the user.';
/**
 * Shared channel (brand) selector property — names the <SNS_TOKEN_DIR>/<slug>/
 * token directory paired with the data/<slug>/ channel.
 */
const SNS_CHANNEL_PROPERTY = {
    type: 'string',
    pattern: '^[a-z0-9][a-z0-9-]{0,63}$',
    description: 'Channel (brand) slug — the same kebab-case as data/<slug>/. When given, only the tokens in <SNS_TOKEN_DIR>/<slug>/ are used, and a missing directory returns an explicit error (no fallback to the default tokens — prevents posting to the wrong account). When omitted, the default (flat) tokens apply — always pass it if you operate channel directories.',
};
/**
 * MCP behavior-hint presets (readOnly/destructive/idempotent/openWorld).
 *
 * The only machine-readable basis a client has for deciding "does this call
 * need user confirmation". This server has no pre-publish review gate, so a
 * call is public the moment it happens — stating that only in description
 * prose reaches the model but never the client.
 *
 * The verdict table in docs/tool-contracts.md is the source of truth.
 */
const HINT = {
    /** External lookup — no side effects */
    read: { readOnlyHint: true, openWorldHint: true },
    /** Server-built-in constants — not even an API call */
    local: { readOnlyHint: true, openWorldHint: false },
    /** Creates local files — destroys no existing state, but output is non-deterministic, so not idempotent either */
    generate: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    /** On-device generation — same as generate, but never touches the network (local model) */
    generateLocal: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    /** Public the instant it is called · retry = duplicate post */
    publish: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    /** Sets external state — applies immediately, but repeating it gives the same result */
    moderate: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
};
const PERMALINK_PROPERTY = {
    type: 'string',
    description: 'Public post URL. null when the publish succeeded but only the permalink lookup failed (do not retry the publish — non-idempotent)',
};
const PLATFORM_PROPERTY = { type: 'string', description: 'Platform published to' };
const publishOutput = (idKey, idDescription) => ({
    type: 'object',
    properties: {
        platform: PLATFORM_PROPERTY,
        [idKey]: { type: 'string', description: idDescription },
        permalink: PERMALINK_PROPERTY,
    },
    required: ['platform', idKey],
});
const YOUTUBE_UPDATE_OUTPUT = {
    type: 'object',
    properties: {
        platform: PLATFORM_PROPERTY,
        videoId: { type: 'string', description: 'id of the updated video' },
        permalink: { type: 'string', description: 'https://www.youtube.com/watch?v=<videoId>' },
        privacyStatus: { type: 'string', description: 'Privacy status after the update (public | unlisted | private)' },
        title: { type: 'string', description: 'Title after the update' },
        changed: {
            type: 'object',
            description: 'What actually changed — all false means the call changed nothing',
            properties: {
                privacyStatus: { type: 'boolean' },
                title: { type: 'boolean' },
                description: { type: 'boolean' },
            },
        },
        dryRun: { type: 'boolean', description: 'dryRun calls only — true' },
        current: { type: 'object', description: 'dryRun calls only — the snippet/status currently on YouTube' },
        wouldSend: { type: 'object', description: 'dryRun calls only — the body that would actually be sent. This is where you eyeball the merge result' },
    },
    required: ['platform', 'videoId'],
};
const YOUTUBE_PUBLISH_OUTPUT = {
    type: 'object',
    properties: {
        platform: PLATFORM_PROPERTY,
        videoId: { type: 'string', description: 'id of the uploaded video' },
        permalink: { type: 'string', description: 'https://www.youtube.com/watch?v=<videoId>' },
        fileName: { type: 'string', description: 'Local file name that was uploaded' },
        thumbnailSet: { type: 'boolean', description: 'Only when thumbnailFilePath was given — whether setting the thumbnail succeeded' },
        thumbnailWarning: {
            type: 'string',
            description: 'Reason when only the thumbnail step failed. The video upload succeeded, so do not re-upload — set the thumbnail in YouTube Studio instead of calling this tool again',
        },
        processingNote: {
            type: 'string',
            description: 'Why the thumbnail was set without confirmed processing (status unreadable, still processing, or failed). On a Short, check the cover and set it in Studio if needed — do not re-upload',
        },
        captionSet: { type: 'boolean', description: 'Only when caption input was given — whether every caption track upload succeeded' },
        captionLanguages: {
            type: 'array',
            items: { type: 'string' },
            description: 'Languages of the caption tracks this call tried to upload (upload order)',
        },
        captionWarning: {
            type: 'string',
            description: 'Reason when only the caption upload failed, prefixed per language ("en: …; vi: …" — a missing scope is the most common: captions.insert needs youtube.force-ssl). The video upload succeeded, so do not re-upload — reissue the token or upload just the failed languages in YouTube Studio',
        },
    },
    required: ['platform', 'videoId', 'permalink'],
};
const FACEBOOK_PUBLISH_OUTPUT = {
    type: 'object',
    properties: {
        platform: PLATFORM_PROPERTY,
        postId: {
            type: 'string',
            description: 'Facebook post id — pass it straight to facebook_comment as postId. For regular video posts this value is also the video_id; for a Reel it is the post_id when finish returned one, otherwise the video_id',
        },
        videoId: { type: 'string', description: 'Video posts only — the video id (captions, facebook_captions and status checks use it)' },
        reel: { type: 'boolean', description: 'true when published through the Reels endpoint' },
        processingWarning: {
            type: 'string',
            description: 'Reel accepted but processing had not finished when polling stopped — check the Page; do not publish again',
        },
        permalink: PERMALINK_PROPERTY,
        captionSet: { type: 'boolean', description: 'Only when caption input was given — whether every caption file upload succeeded' },
        captionLocales: {
            type: 'array',
            items: { type: 'string' },
            description: 'Locales of the caption files this call tried to upload (upload order, first = default track)',
        },
        captionWarning: {
            type: 'string',
            description: 'Reason when only the caption upload failed, prefixed per locale ("en_US: …"). The post itself succeeded, so do not re-publish — the video may still have been processing, so retry just the failed locales shortly',
        },
        thumbnailSet: { type: 'boolean', description: 'Only when thumbnailFilePath was given — whether the cover was set' },
        thumbnailWarning: { type: 'string', description: 'Reason when only the cover step failed. The post succeeded, so do not re-publish — set the cover in Meta Business Suite' },
    },
    required: ['platform', 'postId'],
};
const ACCOUNT_CHECK_OUTPUT = {
    type: 'object',
    description: 'Shape is { channel, platforms } when channel is given, { channels, defaultTokens } when omitted',
    properties: {
        channel: { type: 'string', description: 'Checked channel slug (when channel was given)' },
        platforms: { type: 'object', description: 'Per platform: { ok, account } or { ok:false, reason }' },
        channels: { type: 'object', description: 'Channel slug → per-platform check results (when channel was omitted)' },
        defaultTokens: { description: 'Check result for the default (flat) tokens. A guidance string when there are none' },
    },
};
const COMMENT_INBOX_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        accounts: { type: 'object', description: 'Token-owning account info per platform' },
        summary: {
            type: 'object',
            description: 'postsScanned · commentsFetched · actionable · byPlatform · withinGoldenHour (unanswered within their first 60 minutes) · oldestActionableMinutes · filters',
        },
        posts: { type: 'array', description: 'Normalized comment list per post', items: { type: 'object' } },
        skipped: {
            type: 'array',
            description: 'Platforms that could not be queried, with reasons (no credentials, missing scope, …)',
            items: { type: 'object' },
        },
    },
    required: ['summary', 'posts', 'skipped'],
};
const COMMENT_REPLY_OUTPUT = {
    type: 'object',
    description: 'The reply id key differs per platform — THREADS=postId · FACEBOOK=commentId · INSTAGRAM/YOUTUBE=replyId',
    properties: {
        platform: PLATFORM_PROPERTY,
        postId: { type: 'string', description: 'THREADS — a reply is itself a post' },
        commentId: { type: 'string', description: 'FACEBOOK — id of the sub-comment added to the comment' },
        replyId: { type: 'string', description: 'INSTAGRAM/YOUTUBE — reply id' },
        parentCommentId: {
            type: 'string',
            description: 'YOUTUBE — the top-level comment id the reply actually attached to. If you passed a sub-comment id, this is its parent',
        },
        permalink: PERMALINK_PROPERTY,
    },
    required: ['platform'],
};
const COMMENT_MODERATE_OUTPUT = {
    type: 'object',
    properties: {
        platform: PLATFORM_PROPERTY,
        commentId: { type: 'string', description: 'Target comment id' },
        action: { type: 'string', description: 'Action applied' },
        done: { type: 'boolean', description: 'Applied on the platform' },
    },
    required: ['platform', 'commentId', 'action', 'done'],
};
const THREADS_INSIGHTS_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        account: { type: 'object', description: 'Token-owning account { id, username }' },
        period: { type: 'object', description: 'Aggregation window for account metrics { since, until, days }' },
        user: {
            type: 'object',
            description: 'Account metrics — views is a daily time series { total, daily[] }; likes/replies/reposts/quotes are window totals; followers_count is the current value (window-independent)',
        },
        posts: {
            type: 'array',
            description: 'Per recent root post: { postId, permalink, excerpt, timestamp, metrics: { views, likes, replies, reposts, quotes, shares } } — on individual lookup failure, metrics=null plus metricsError',
            items: { type: 'object' },
        },
    },
    required: ['account', 'period', 'user', 'posts'],
};
const INSTAGRAM_INSIGHTS_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        account: {
            type: 'object',
            description: '{ id, username, accountType, followersCount, followsCount, mediaCount } — follower count is a profile field, not an insight (the insights follower_count comes back empty for accounts with fewer than 100 followers)',
        },
        period: { type: 'object', description: 'Aggregation window for account metrics { since, until, days }' },
        user: {
            type: 'object',
            description: 'Account window totals — reach, views, profile_views, accounts_engaged, total_interactions, likes, comments, shares, saves, profile_links_taps',
        },
        media: {
            type: 'array',
            description: 'Per recent media item: { mediaId, mediaType, mediaProductType, permalink, excerpt, timestamp, metrics } — the shared metrics are views/reach/likes/comments/shares/saved/total_interactions, and surface-specific metrics attach by mediaProductType: REELS gets ig_reels_avg_watch_time (ms), ig_reels_video_view_total_time (ms), and reels_skip_rate; FEED gets follows and profile_visits. The two sets are exclusive — requesting one against the other surface fails with a 400 that empties that media item\'s metrics entirely, so never mix them. On individual lookup failure, metrics=null plus metricsError',
            items: { type: 'object' },
        },
    },
    required: ['account', 'period', 'user', 'media'],
};
const YOUTUBE_INSIGHTS_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        account: {
            type: 'object',
            description: '{ channelId, title, subscriberCount, viewCount, videoCount, subscriberCountHidden } — when subscriberCountHidden=true the subscriber count is rounded and useless for judging growth',
        },
        period: { type: 'object', description: 'Aggregation window { startDate, endDate, days } (YYYY-MM-DD)' },
        metrics: {
            type: 'object',
            description: 'Channel window metrics — views, engagedViews (views that got past the opening), estimatedMinutesWatched, averageViewDuration (seconds), averageViewPercentage, subscribersGained/Lost, likes, comments, shares. Analytics data runs 2-3 days behind, so an empty recent window arrives as {} (distinct from 0)',
        },
        revenue: { type: 'object', description: 'Only when includeRevenue=true and the revenue scope is present — estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue, cpm' },
        revenueError: { type: 'string', description: 'Reason when only the revenue lookup failed (other metrics are fine)' },
        videos: {
            type: 'array',
            description: 'Per recent upload: { videoId, permalink, title, publishedAt, duration, durationSeconds, lifetime: { views, likes, comments }, period: window metrics } — durationSeconds ≤180 marks a Shorts candidate (the API cannot tell whether it is portrait); period is null when no data exists. lifetime is the public Data API counter and updates without the Analytics lag; period, and the shares inside it, is the lagged Analytics window — a fresh upload only moves in lifetime',
            items: { type: 'object' },
        },
        videosError: {
            type: 'string',
            description: 'Reason when only the video lookup failed — when present, do not read the empty videos array or its zeros as "no uploads" (channel metrics are fine)',
        },
        note: { type: 'string', description: 'Guidance on metrics the API cannot provide' },
    },
    required: ['account', 'period', 'metrics', 'videos'],
};
const CONTENT_FEEDBACK_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        generatedAt: { type: 'string', description: 'Report generation time, ISO-8601' },
        limit: { type: 'number', description: 'Recent posts per platform' },
        days: { type: 'number', description: 'Days aggregated' },
        htmlPath: { description: 'Path of the HTML written. null when neither channel nor outputPath was given' },
        youtube: {
            type: 'object',
            description: '{ available, error?, account, cohort, items[], notes[] } — items carries, per recent video, hook (% getting past the opening), retain (average % watched), shareRate (shares against engagedViews, the views past the opening, since YouTube reports no reach), angle (views low while hook/retention held up), and problem/hypothesis/next-episode notes',
        },
        instagram: {
            type: 'object',
            description: '{ available, error?, account, cohort, items[], notes[] } — for reels: skip (3-second drop-off %), watch (seconds), shareRate (shares against reach); otherwise pending',
        },
    },
    required: ['generatedAt', 'limit', 'days', 'youtube', 'instagram'],
};
const YOUTUBE_TOPIC_SCOUT_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug passed on the call (null when omitted)' },
        queries: { type: 'array', description: 'Seed queries actually run', items: { type: 'string' } },
        method: {
            type: 'object',
            description: '{ baseline, minMultiplier, minViews, publishedAfterDays, duration, regionCode, language, via, note } — the channel-median multiplier contract. Default market is US/en',
        },
        scanned: {
            type: 'object',
            description: '{ channels, videos, outliers } — channels and videos scanned, and the count of 5x-plus videos',
        },
        quotaUnits: { type: 'number', description: 'Estimated YouTube Data API quota spent by this call (search=100, other list calls=1)' },
        keywords: {
            type: 'array',
            description: '{ phrase, score, outlierCount, bestMultiplier, evidence[] } — topic phrases pulled from outlier titles. Score = sum of multipliers',
            items: { type: 'object' },
        },
        outliers: {
            type: 'array',
            description: '{ videoId, permalink, title, channelTitle, views, baseline, multiplier, publishedAt, durationSeconds, commentCount, tags, gaps[] } — at least minMultiplier times the channel median',
            items: { type: 'object' },
        },
        channels: {
            type: 'array',
            description: '{ channelId, title, subscriberCount, videoCount, baseline, outlierCount, skipped? }',
            items: { type: 'object' },
        },
        errors: { type: 'array', description: 'Partial-failure reasons. Field omitted entirely when none', items: { type: 'string' } },
        excludedOwnChannelId: { description: 'Own channel id learned via OAuth. null when only the API key was used' },
    },
    required: ['queries', 'method', 'scanned', 'quotaUnits', 'keywords', 'outliers', 'channels'],
};
const SNS_ISSUE_SCOUT_OUTPUT = {
    type: 'object',
    properties: {
        queries: { type: 'array', description: 'Seed queries actually run', items: { type: 'string' } },
        platforms: { type: 'array', description: 'Platforms scanned (threads | x | instagram)', items: { type: 'string' } },
        method: {
            type: 'object',
            description: '{ via, recency, gl, hl, pagesPerQuery, sites, ranking, scoring, trending } — the Google site: search contract. ranking is relevance order (not engagement); scoring is mention count × platform weight',
        },
        scanned: {
            type: 'object',
            description: '{ searches, hits, posts, duplicates, returnedPosts } — searches run (retries included), results received, items judged to be posts (deduplicated), items folded as same-sentence reposts, and items included in the response',
        },
        credits: { type: 'number', description: 'Estimated SerpApi credits spent by this call (search count + 1 for trending)' },
        keywords: {
            type: 'array',
            description: '{ phrase, score, postCount, platformCount, platforms[], evidence[{platform,url,title}] } — topic phrases co-occurring across several posts and platforms. The score is mention-count based — a different yardstick from the YouTube multiplier',
            items: { type: 'object' },
        },
        posts: {
            type: 'array',
            description: '{ platform, url, author, title, snippet, date?, matchedQueries[] } — post-level items (profile/tag pages excluded; slugs and media paths normalized). There are no engagement fields',
            items: { type: 'object' },
        },
        trending: {
            type: 'object',
            description: '{ geo, hours, count, items[{query, searchVolume, increasePct, active, startedAt, categories[], breakdown[], matchesSeed}] } — Google Trends trending searches. Absent when includeTrending=false',
        },
        note: { type: 'string', description: 'Guidance when posts were truncated at the cap' },
        errors: { type: 'array', description: 'Partial-failure reasons. Field omitted entirely when none', items: { type: 'string' } },
    },
    required: ['queries', 'platforms', 'method', 'scanned', 'credits', 'keywords', 'posts'],
};
const THREADS_SEARCH_OUTPUT = {
    type: 'object',
    properties: {
        channel: { description: 'Channel slug queried (null when omitted)' },
        query: { type: 'string', description: 'Query executed' },
        searchType: { type: 'string', description: 'TOP (by popularity) or RECENT (newest first)' },
        count: { type: 'number', description: 'Number of posts returned' },
        results: {
            type: 'array',
            description: '{ postId, username, text, mediaType, permalink, timestamp, ageMinutes, isReply, isQuotePost, hasReplies } — pass postId as threads_publish replyToId to join with a reply',
            items: { type: 'object' },
        },
    },
    required: ['query', 'count', 'results'],
};
// Keep tool discovery available even when an install has lost its reference tree.
const eyelineInput = (() => {
    try {
        return { type: 'object', additionalProperties: true, description: 'Screen-relative eye target, independent of body yaw. Link reciprocal looks by one-based shot position.',
            properties: storyboardContract().EYELINE_SCHEMA.properties };
    }
    catch {
        return { type: 'object', description: 'Eyeline contract unavailable: restore skills/storyboard/references/structure-contract.js' };
    }
})();
const compositionInput = (() => {
    try {
        return { type: 'object', additionalProperties: true, description: 'Screen placement, eye height, headroom, look room and lead room. Use the cast ID for subject. For intentional short-siding, set mode:"intentional", position:"far-left"|"far-right", lookRoom:"none" and reason. Omit when view and crop already settle it.',
            properties: storyboardContract().COMPOSITION_SCHEMA.properties };
    }
    catch {
        return { type: 'object', description: 'Composition contract unavailable: restore skills/storyboard/references/structure-contract.js' };
    }
})();
const depthInput = (() => {
    try {
        return { type: 'object', additionalProperties: true, description: 'Omit by default. Specify only when focus controls what the viewer discovers. Choose shallow for one plane, moderate for shared action, deep for near and far clues.',
            properties: storyboardContract().DEPTH_SCHEMA.properties };
    }
    catch {
        return { type: 'object', description: 'Depth contract unavailable: restore skills/storyboard/references/structure-contract.js' };
    }
})();
const shotViewInput = (() => {
    try {
        return shotViewContract().SCHEMA;
    }
    catch {
        return { type: 'object', description: 'Opening view; restore the missing skills tree before calling storyboard tools.' };
    }
})();
const storyboardVocabulary = (() => {
    try {
        return storyboardContract().VOCAB;
    }
    catch {
        return null;
    }
})();
const shotCameraInput = (() => {
    try {
        return cameraContract().CAMERA_INPUT_SCHEMA;
    }
    catch {
        return { type: 'object', description: 'Camera contract unavailable: restore skills/storyboard/references/production-mode.js' };
    }
})();
const enumInput = (values, description) => ({ type: 'string', ...(values?.length ? { enum: values } : {}), description });
const techniqueIds = (() => { try {
    return techniqueContract().entries.map(entry => String(entry.id));
}
catch {
    return [];
} })();
const cameraMoves = (() => { try {
    return techniqueContract().entries.filter(entry => entry.fields?.movement).map(entry => String(entry.id));
}
catch {
    return [];
} })();
const beatAccents = (() => { try {
    return techniqueContract().entries.filter(entry => entry.fields?.accent).map(entry => String(entry.id));
}
catch {
    return [];
} })();
const motionThemes = (() => { try {
    return Object.keys(motionThemeContract().THEMES);
}
catch {
    return [];
} })();
const motionTypes = (() => { try {
    return motionGraphicTypes();
}
catch {
    return [];
} })();
const stillCameraEffects = (() => { try {
    return stillCameraEffectList();
}
catch {
    return [];
} })();
// The still lane's window move (render-routing.js, still-camera.js) — the camera a photograph gets.
const stillCameraInput = {
    type: 'object', additionalProperties: true, required: ['effect'],
    description: 'Required on still_camera. The eased window move the builder drives over the photograph: push (slow zoom-in, the default) · pull · approach · focus-in · rack-focus · pan · tilt (L13: a pan or tilt travels from focusFrom to focusTo, the vertical tilt being the scale-by-time move; with both regions the window centres each, zooming up to 1.2 within a 1.5× upscale of the source) · reveal · parallax (prepared layers) · hold (the frame stays put on focusTo or the centre, a deliberate still beat). The ease holds the opening and closing pictures on its own.',
    properties: {
        effect: enumInput(stillCameraEffects, 'The window move. Choose from the cut\'s meaning (directing-grammar §5 Still column), never repeat one on every cut.'),
        target: { type: 'string', description: 'What the move arrives on or travels over, in the picture.' },
        reason: { type: 'string', description: 'Why this move conveys the cut; content-based.' },
        focusTo: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' }, description: 'Normalized [x, y, rx, ry] region from the actual image: the arrival plane for focus-in, rack-focus and approach; the closing picture for pan and tilt.' },
        focusFrom: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' }, description: 'Normalized [x, y, rx, ry] region: the departure plane for rack-focus; the opening picture for pan and tilt (it must differ from focusTo).' },
        layersPlan: { type: 'string', description: 'reveal and parallax only: the prepared foreground and clean-background plan.' }
    }
};
const looks = (() => { try {
    return cameraContract().ALL_LOOKS;
}
catch {
    return [];
} })();
const storyboardShotInput = {
    type: 'object', additionalProperties: true, required: ['type'],
    description: 'Complete scenes-schema.md playback shot. On upsert, supply the complete shot; fields are not deep-merged. Extra visual and machine fields are preserved.',
    properties: {
        moments: zodToJsonSchema(momentsSchema, { $refStrategy: 'none' }),
        id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id. storyboard_apply assigns it; preserve it and do not edit it by hand.' },
        performance: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'Ordered performed actions with key, kind and text, or speech with key, kind and 1-based group. Keep visible and spoken evidence in the shot.' },
        type: enumInput(storyboardVocabulary?.TYPES, 'Playback role, distinct from the scene render route and the camera preset.'),
        scene: { type: 'integer', minimum: 1, description: 'Parent scene number in STRUCTURE.' },
        duration: { type: 'number', exclusiveMinimum: 0, description: 'On a shot-video board: only the seconds of a staged action that runs longer than the shot\'s lines; the shot\'s own call is sized from its lines. On other boards: shot duration for routes that time individual shots; on gateway H3 omit this field and set h3Pacing.seconds on the scene or part.' },
        title: { type: 'string', description: 'Visible title where the shot treatment permits it.' },
        narration: { type: 'array', description: 'Approved speech and optional subtitle text, in order.', items: { type: 'object', additionalProperties: true, required: ['tts'], properties: { tts: { type: 'string', description: 'Text to speak.' }, sub: { type: 'string', description: 'Subtitle text; omit to use the speech text.' } } } },
        beat: { type: 'string', description: 'Narrative beat in playback order. Recommended vocabulary is in the directing skill.' },
        shot: {
            type: 'object', additionalProperties: true,
            description: 'Shot framing, action and execution details. The director sets the production route on scenes[].render.',
            properties: {
                cameraWork: zodToJsonSchema(shotCameraWorkInputSchema, { $refStrategy: 'none' }),
                techniques: { type: 'array', description: 'Authored choices from storyboard_read techniqueCatalog. Persist each technique id and this shot’s reason. Match size/angle/camera fields to its fields; provider prompts consume its instructions. Icons do not verify actual footage.', items: { type: 'object', additionalProperties: false, required: ['id', 'reason'], properties: {
                            id: { type: 'string', ...(techniqueIds.length ? { enum: techniqueIds } : {}), description: 'Stable semantic technique id, including independent focus and viewpoint choices.' },
                            reason: { type: 'string', minLength: 1, description: 'The visible information or action that motivates this selection.' },
                            fromId: { type: 'string', minLength: 1, description: 'Stable ID in the opening focus marks.' },
                            toId: { type: 'string', minLength: 1, description: 'Stable ID in the receiving focus marks.' },
                            from: { type: 'string', minLength: 1, description: 'camera.rack-focus: the subject sharp first, in English' },
                            to: { type: 'string', minLength: 1, description: 'camera.rack-focus: the subject sharp last, in English' },
                            on: { type: 'string', minLength: 1, description: 'camera.rack-focus, camera.speed-ramp or camera.impact-shake cue in English. For a rack use the same words in a moment before the guided arrival.' },
                        } } },
                size: { type: 'string', description: 'Opening size from wide to tight: els, ls, ws, fs, mfs (mid-thigh), ms (waist), mcu, cu, choker, ecu. Use arrangement, cutRole and visual.camera.view for other framing choices.' },
                arrangement: enumInput(['single', 'two', 'three', 'group'], 'Participant arrangement in the frame'),
                cutRole: enumInput(['insert', 'reaction', 'cutaway'], 'Editorial function of the shot'),
                angle: { type: 'string', description: 'Camera angle. Recommended vocabulary is in the directing skill.' },
                lighting: zodToJsonSchema(shotLightingSchema, { $refStrategy: 'none' }),
                infoType: { type: 'string', description: 'Information carried by the shot; must agree with its purpose. Recommended vocabulary is in the directing skill.' },
                landing: zodToJsonSchema(landingSchema, { $refStrategy: 'none' }),
                lineNeutral: { const: true, description: 'A measured view on the axis.' },
                lineCrossing: zodToJsonSchema(lineCrossingSchema, { $refStrategy: 'none' }),
                coverage: zodToJsonSchema(coverageSchema, { $refStrategy: 'none' }),
                info: { type: 'string', description: 'What the viewer learns from this shot, whose face, body, object or empty place shows it, and who notices it first.' },
                feel: { type: 'string', description: 'What the viewer expects and how a visible cue changes that feeling. Set before choosing framing and movement.' },
                motionGraphic: {
                    type: 'object', additionalProperties: true, required: ['version', 'type', 'evidence', 'style'],
                    description: 'Motion design plan. Read motion-graphics.md, choose from intent and inputs, record why alternatives lose. Does not replace render mode or camera. Built-in SVG examples use motion_html; physical subjects retain mesh routes.',
                    properties: {
                        version: { type: 'integer', enum: [1], description: 'Motion plan schema version.' }, type: enumInput(motionTypes, 'Semantic motion family, independent of palette and transition effects.'),
                        intent: { type: 'string', description: 'One viewer takeaway.' }, reason: { type: 'string', description: 'Content-specific choice and rejected alternative.' },
                        evidence: enumInput(['data', 'recording', 'reenactment', 'metaphor'], 'Evidence provenance; never present a mock UI as an actual recording.'),
                        style: { type: 'object', description: 'Palette and subject-specific visual direction.', additionalProperties: true, properties: { theme: { type: 'object', additionalProperties: true, required: ['id'], description: 'Coherent motion design system. Use auto for contextual selection; an explicit id overrides automatic selection. storyboard_apply persists the resolved theme and reason.', properties: { id: enumInput(['auto', ...motionThemes], 'Theme selection, independent of semantic motion type.'), context: enumInput(['research', 'software', 'education', 'campaign', 'storytelling', 'friendly'], 'Communication context; overrides the type-based default in auto mode.'), reason: { type: 'string', description: 'Why an explicit theme suits the audience and subject.' } } }, palette: enumInput(['editorial', 'botanical', 'plum', 'midnight'], 'Built-in palette; retain channel identity.'), reason: { type: 'string', description: 'Why this visual direction suits the subject.' } } },
                        beats: { type: 'array', description: 'Editorial timing intentions; authored slides can implement custom timing.', items: { type: 'object', description: 'One meaningful change.', required: ['at', 'action'], properties: { at: { type: 'number', minimum: 0, maximum: 1, description: 'Normalized shot time, zero to one.' }, action: { type: 'string', description: 'Visible change or result-reading hold.' } } } },
                        content: { type: 'object', additionalProperties: true, description: 'Type-specific source data; see motion-graphics.md. Preserve exact source values.' }
                    }
                },
                space: { type: 'object', additionalProperties: true, description: 'Shot blocking and facing. Set continuity to establish a new layout for this and subsequent shots in the scene.' },
                eyeline: eyelineInput, composition: compositionInput, depth: depthInput,
                render: {
                    type: 'object', additionalProperties: true,
                    description: 'Shot-specific render inputs. Set the production route on the scene. Older boards may include the route here.',
                    properties: {
                        mode: enumInput(storyboardVocabulary?.RENDER_MODES, 'still_camera, generated_video, stock_video, or the supported HTML/data route. This is not the shot camera preset.'),
                        purpose: { type: 'string', description: 'Optional purpose for review. The skill guides route selection.' },
                        reason: { type: 'string', description: 'Why this route conveys the intended information.' },
                        action: { type: 'string', description: 'Visible action or spatial reveal.' },
                        motionEssential: { type: 'boolean', description: 'Optional note that continuous movement is essential.' },
                        whyNotStill: { type: 'string', description: 'Optional explanation of what travel reveals.' },
                        camera: stillCameraInput
                    }
                },
                videoDesign: {
                    type: 'object', additionalProperties: true,
                    description: 'Visual plan. Drone flights keep a volumetric episode look and use a justified spatial_reveal; flat arcade/paper-cutout/ink-wash are incompatible.',
                    properties: {
                        look: enumInput(looks, 'Shot look must match the approved episode style.'),
                        worldId: { type: 'string', description: 'Stable identifier for the environment shared by related shots.' }, before: { type: 'string', description: 'Visible opening state.' }, action: { type: 'string', description: 'Visible action or spatial reveal.' }, after: { type: 'string', description: 'Visible final state; may be supplied by the final subject-action beat instead.' }, continuity: { type: 'string', description: 'Identity and geometry that stay consistent across the shot.' }, reject: { type: 'string', description: 'Visible defects to look for during review.' },
                        motion: { type: 'object', additionalProperties: true, description: 'Motion design; spatial_reveal describes a camera-led change in visible space.', properties: {
                                kind: enumInput(['subject_action', 'spatial_reveal', 'archive_hold'], 'Drone flight uses spatial_reveal.'),
                                subject: { type: 'string', description: 'The actor, object or location whose change is shown.' }, visibleChange: { type: 'string', description: 'What changes visibly between the start and end.' }, reason: { type: 'string', description: 'Why this motion is needed.' }
                            } }
                    }
                }
            }
        },
        visual: {
            type: 'object', additionalProperties: true,
            description: 'Visual assets and shot camera. Preserve existing video, frames, reuse and other fields when replacing a shot.',
            properties: {
                camera: shotCameraInput,
                props: { type: 'array', items: { type: 'string' }, description: 'Registered visible object and wardrobe IDs. Include each in its guide visibleSubjects.' },
                worn: { type: 'object', additionalProperties: { type: 'string' }, description: 'Wearer ID to costume prop ID or default. Carries into subsequent appearances.' },
                assetReview: { type: 'object', required: ['basis'], properties: { basis: { type: 'string' }, excluded: { type: 'object', additionalProperties: { type: 'string' } } },
                    description: 'Review the visual inventory before generation. Copy the current basis from storyboard_read level=assets. Explain false positives by detected category in excluded.' },
                why: { type: 'string', description: 'Why the visual conveys the narration.' },
                bg: { type: 'string', description: 'Storyboard-relative source image path.' },
                video: { type: 'object', additionalProperties: true, description: 'Existing model, prompt, clip and local review metadata. Keep all fields; scenes-schema.md defines model and approval constraints.' }
            }
        }
    },
};
const ELEVENLABS_V4_PROPERTIES = {
    model: { type: 'string', enum: [...ELEVENLABS_MODELS], default: DEFAULT_ELEVENLABS_MODEL, description: 'Only eleven_v4 is accepted. Never fall back to a legacy model.' },
    languageCode: ELEVENLABS_LANGUAGE_CODE_PROPERTY,
    stability: ELEVENLABS_STABILITY_PROPERTY,
    similarity: { type: 'number', minimum: 0, maximum: 1, description: 'Adherence to the reference voice, e.g. 0.75 (vendor default); maps to settings.similarity. Higher may reduce naturalness.' },
    similarityBoost: { type: 'number', minimum: 0, maximum: 1, description: 'Deprecated alias for similarity, e.g. 0.75; do not supply both with different values.' },
    speed: { type: 'number', enum: [1], description: 'Compatibility no-op only. v4 does not accept a numerical speed setting.' },
    seed: ELEVENLABS_SEED_PROPERTY,
    previousText: { type: 'string', maxLength: 100, description: 'Prior speech context, e.g. "We arrived."; not synthesized. Provider support can vary.' },
    nextText: { type: 'string', maxLength: 100, description: 'Following context, e.g. "Then we left."; maps to future_text, not synthesized. Provider support can vary.' },
    previousRequestIds: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', minLength: 1 }, description: 'Real dialogue request IDs for continuity, e.g. ["prior-request-id"]. Last is closest to this take. Requires logging; provider support can vary.' },
    nextRequestIds: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', minLength: 1 }, description: 'Real following dialogue request IDs, e.g. ["next-request-id"], for a middle-clip retake. First is closest. Requires logging; provider support can vary.' },
    usePvcAsIvc: { type: 'boolean', description: 'Explicitly use the instant-clone version of a professional voice, e.g. true. Omitted uses provider default false. May change expressiveness, latency and voice character; never enable as an automatic fallback.' },
    enableLogging: { type: 'boolean', description: 'Provider request logging, e.g. true (provider default). false requests Enterprise-only zero retention and disables request stitching; local audio and sidecars are still saved.' },
    pronunciationDictionaryLocators: { type: 'array', minItems: 1, maxItems: 3, description: 'Pinned dictionary versions, e.g. [{"pronunciationDictionaryId":"dict-id","versionId":"version-id"}].', items: { type: 'object', additionalProperties: false, properties: { pronunciationDictionaryId: { type: 'string', minLength: 1, description: 'Dictionary id from tts_elevenlabs_dictionary.' }, versionId: { type: 'string', minLength: 1, description: 'Version id from tts_elevenlabs_dictionary.' } }, required: ['pronunciationDictionaryId', 'versionId'] } },
    applyTextNormalization: ELEVENLABS_NORMALIZATION_PROPERTY,
    outputFormat: ELEVENLABS_OUTPUT_FORMAT_PROPERTY, timestamps: ELEVENLABS_TIMESTAMPS_PROPERTY,
    outputPath: { type: 'string', description: 'Output directory, e.g. /tmp/speech. Defaults to the working directory.' }, filename: { type: 'string', description: 'Output basename with matching extension, e.g. shot-01.wav. Omit for a generated name.' }
};
const ACTING_PROPERTY = { type: 'object', additionalProperties: false, description: 'Per-line performance, separate from character identity. Empty object clears direction.', properties: {
        direction: { type: 'string', maxLength: 500, description: 'Short plain delivery direction; no bracket markup.' },
        tags: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 60 }, description: 'Bare English vocal events prepended to this line, e.g. sigh. Split the line for later changes.' }
    } };
const CHARACTER_PENDING = { type: 'object', additionalProperties: false, required: ['status', 'reason'], description: 'An undecided required basic', properties: {
        status: { type: 'string', enum: ['pending'], description: 'Always pending' }, reason: { type: 'string', minLength: 1, maxLength: 2000, description: 'What is still undecided, e.g. 나이를 아직 정하지 않았다.' }
    } };
const VOICE_PROFILE_PROPERTY = { type: 'object', additionalProperties: false, description: 'Explicit acoustic targets; never infer voice gender from names or roles.', properties: {
        vocalGender: { type: 'string', enum: ['female', 'male', 'neutral', 'unspecified'], description: 'Desired audible gender, e.g. female; unspecified preserves uncertainty.' },
        perceivedAge: { type: 'string', maxLength: 100, description: 'Desired age impression, e.g. adult in her fifties; defaults to confirmed character age.' },
        baselineDirection: { type: 'string', maxLength: 400, description: 'Short habitual delivery, e.g. dry measured phrasing. For Gemini3.8 use the base voice for age/gender/timbre; style cannot change immutable traits. No biography or changing scene emotion.' }
    } };
const CHARACTER_TARGET_PROPERTY = { type: 'object', additionalProperties: false, description: 'Acoustic target from character_voice_audition plan. Metadata is intent, never proof of the voice heard.', properties: {
        vocalGender: { type: 'string', enum: ['female', 'male', 'neutral', 'unspecified'], description: 'Requested audible gender, e.g. female; unspecified skips gender comparison.' },
        perceivedAge: { type: ['string', 'null'], maxLength: 100, description: 'Plausible perceived age, e.g. 52 years old; null means unknown.' },
        ...Object.fromEntries(['timbre', 'pace', 'register', 'habits', 'emotionalRange'].map(key => [key, { type: ['string', 'null'], maxLength: 2000, description: `Confirmed character ${key}, e.g. low clear voice or measured phrasing; null means unknown.` }])),
        traits: { type: 'array', maxItems: 20, description: 'Character tendencies as context, e.g. ["restrained and precise"]. Do not demand every trait in one short line.', items: { type: 'string', maxLength: 2000 } }
    }, required: ['vocalGender', 'perceivedAge', 'timbre', 'pace', 'register', 'habits', 'emotionalRange', 'traits'] };
/**
 * MCP server instructions (InitializeResult.instructions). With tool search on, Claude Code
 * loads only tool names and this text at session start, so this is how the model learns
 * which of ~100 names to search for and which route a job takes. Claude Code cuts it at
 * 4,096 characters, so the routing comes first. Every backticked tool name is checked
 * against TOOLS by the contract test.
 */
export const SERVER_INSTRUCTIONS = `social-flow plans, produces and publishes short- and long-form videos for SNS channels. When tool definitions are deferred, search by task using the words at the end.

Start: \`capability_status\` shows which providers are configured on this machine; \`project_manage\` holds the saved project settings (models, visual style, ratio, SNS targets). Reuse saved choices instead of asking again.

Episode video: \`video_catalog\` → \`video_preview\` (HITL preview/skip) → \`video_plan\` → \`video_approve\` → \`video_execute\`. Resume via \`video_status\`. Start new generated boards with storyboard_scene {shotVideoVersion:2, scenes:[]}. Check prompt_read.videoPromptScope. For shot, use the applied camera group part once per pair and the shot ID for each single. Only scene_or_part shares prompts. Preserve story boundaries, soundtrack, pinned or model voices and saved model inputs. GenAI numbers references in each scene-mode request. Catalogs take an engine. ltx-desktop-local reads its live catalog. Plans verify saved engine and model.

Story: read with \`story_read\`, save with \`story_write\`, and plan pressure (\`story_intensity_plan\`), payoff (\`story_catharsis_plan\`) or emotion (\`story_emotion_plan\`).

Storyboard: direct sequences, scenes and shots with \`storyboard_sequence\`, \`storyboard_scene\` and \`storyboard_shot\`. Use \`story_cliche\`, \`shot_characters\`, \`shot_dialogue\`, \`story_music\` and \`shot_icons\` for their named fields. Use \`shot_prompt\` for action, ending, sound and speaker bindings. Review and edit with \`storyboard_read\`, \`storyboard_apply\` and \`storyboard_check\`. Prompt: use \`prompt_read\` and \`prompt_write\` for generation text. Copy sceneNo and part from videoPrompts. Keep generation text in the Prompt tab. Glossary: look up visual styles and filming terms with \`glossary_read\` at any stage. Use \`shot_image\` for storyboard images, including Codex generation. When video is requested, use \`video_plan\` for the same call. Speech: \`speech_manage\` owns dialogue lines and audio bindings; \`tts_plan\` and \`tts_execute\` generate. Use \`tts_catalog\` for models and \`tts_status\` for receipts. Review: \`host_review\` prepares media evidence and records the host's own observations; it never scores.

Images: \`image_catalog\` → \`image_plan\` → \`image_execute\`, then \`image_status\` after interruption. Keep saved models. Legacy calls need imageContext. Nano Banana starts in Flow via Ego Lite. At quota, quote API costs with flowLimit and wait for consent before apiApproval. Music: verify the latest Google Lyria model, then use music_plan and music_execute. Attach the WAV and interaction ID to the storyboard. Leave unavailable cues pending. Sound effects: \`sfx_elevenlabs_generate\`. Free stock footage: \`stock_search\`. Research: serp_*, \`naver_search\`, datago_*, \`youtube_topic_scout\`.

TikTok: use \`tiktok_auth\` for OAuth, \`tiktok_upload\` for inbox drafts or \`tiktok_publish\` for approved Direct Post; each upload requires post-specific consent. Start private (SELF_ONLY), edit and verify the saved cover in ego lite, then make the same post public in the browser. If cover editing is blocked, keep it private. Direct Post completion is not public verification; never call tiktok_publish again to change visibility. Track the durable requestId with \`tiktok_status\`; never resubmit an uncertain request.

SNS: run \`sns_account_check\` first; publish tools appear only for platforms with a credential file. \`threads_publish\`, \`instagram_publish\`, \`facebook_publish\`, \`facebook_comment\` and \`sns_comment_reply\` are public the moment they run. \`youtube_publish\` uploads private and \`youtube_update\` makes it public. Call them only with the user's approval for that post or under a growth-plan.md authorization.

Spending: generation tools bill the provider and write the episode ledger. Saved defaults and budget caps are not approval to spend; stay inside the authorization the user gave.

Search words: 영상 video clip, 이미지 image, 음성 TTS narration voice, 음악 BGM music, 효과음 SFX, 스토리보드 storyboard, 업로드 게시 publish, 댓글 comment, 인사이트 insights, 트렌드 topic research.`;
const motionRegion = { type: 'object', additionalProperties: false, required: ['x', 'y', 'width', 'height'], properties: {
        x: { type: 'number', minimum: 0, maximum: 1 }, y: { type: 'number', minimum: 0, maximum: 1 },
        width: { type: 'number', minimum: .04, maximum: 1 }, height: { type: 'number', minimum: .04, maximum: 1 },
    } };
// Publish the same per-action row schemas that run before any batch side effects.
function batchVariant(schema) {
    const { $schema, ...fields } = zodToJsonSchema(schema, { $refStrategy: 'none', postProcess(node) {
            // Clients use 2020-12. Keep the individual landmark coordinate bounds on tuples.
            if (node && 'items' in node && Array.isArray(node.items)) {
                const { items, ...array } = node;
                return { ...array, prefixItems: items };
            }
            return node;
        } });
    return fields;
}
const batchItems = { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object' },
    description: 'One item per distinct target. See the action-specific fields in oneOf.' };
export const TOOLS = [
    {
        name: 'tts_local_voxcpm2', title: 'Local VoxCPM2 speech', annotations: HINT.generate,
        description: 'Generate one 48 kHz WAV on the configured Mac with mlx-audio VoxCPM2. Pass text and an output directory. Supply referenceAudio for timbre or continuationAudio and its transcript for continuation. Use instructions for voice design or acting. For episode lines copy speech_manage plan_audio arguments. Returns the audio path and receipt. Use tts_plan and tts_execute for restart-safe synthesis.',
        inputSchema: zodToJsonSchema(localVoxSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'tts_catalog', title: 'Inspect speech models', annotations: HINT.local,
        description: 'List installed speech models, generators and voice controls. Use for TTS model discovery. Returns model contracts and the gateway catalog lookup. Supply engine and optional model for the adapter parameter schemas. Use tts_plan to save a synthesis request.',
        inputSchema: zodToJsonSchema(speechCatalogSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'tts_plan', title: 'Save a speech plan', annotations: HINT.generateLocal,
        description: 'Create a local plan for a speech take. Pass a generator and its arguments or the ttsPlan fields from speech_manage plan_audio, plus directory and requestId. Returns planId, normalized generation and warnings. Use tts_execute to synthesize the saved take.',
        inputSchema: zodToJsonSchema(speechPlanSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'tts_execute', title: 'Generate a planned speech take', annotations: HINT.generate,
        description: 'Generate speech from a saved tts_plan. Rechecks character bindings and reference audio. Hosted synthesis can incur charges. Returns audioPath and receiptPath on success. Repeated execution reuses a matching completed take. Use tts_status to inspect an interrupted request.',
        inputSchema: zodToJsonSchema(speechExecuteSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'tts_status', title: 'Read a speech receipt', annotations: HINT.local,
        description: 'Read the local synthesis status by output directory and take ID, including historical tts_route receipts. Returns status, output path or recorded error. A missing receipt returns not_found. Use tts_execute to generate audio.',
        inputSchema: zodToJsonSchema(speechStatusSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'tts_route', title: 'Speech model routing', annotations: HINT.generate,
        description: 'Compatibility interface. New calls use tts_catalog, tts_plan, tts_execute and tts_status. Discover implemented speech models, plan a selected generator, or execute it with durable request identity. Use capabilities without credentials; plan validates generation without network or writes. execute needs generator, generation.outputPath and requestId, reuses matching completed audio, and refuses changed or uncertain prior requests. Returns capabilities or audioPath, receiptPath, attempts and not_reviewed; no listening, model fallback or automatic retries. Use speech_manage plan_audio for pinned character/acting arguments. Local mlx-audio VoxCPM2, Gemini, ElevenLabs v4 and model-bound ASTRA GenAI adapters are available; gateway model capabilities require astra_genai_catalog kind:speech. Raw tools remain compatible and share execution checks. Plans do not quote or authorize spending.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                action: { type: 'string', enum: ['capabilities', 'plan', 'execute'], description: 'Read capabilities, validate a pure plan, or submit one explicitly identified take.' },
                generator: { type: 'string', enum: [...GENERATORS], description: 'Exact implemented raw synthesis tool. Required for plan and execute.' },
                generation: { type: 'object', description: 'Exact arguments of the selected raw generator; unsupported controls fail validation.' },
                requestId: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,100}$', description: 'Unique logical take ID. Reuse only for the same request in the same output directory.' },
            }, required: ['action'] },
    },
    {
        "name": "host_review",
        "title": "Prepare and record host media evaluation",
        "annotations": {
            "readOnlyHint": false,
            "destructiveHint": false,
            "idempotentHint": false,
            "openWorldHint": false
        },
        "description": "Create local evidence handoffs or save host review observations.\n\nUse for requested adversarial video, camera or speech evaluation. prepare probes local media and extracts eight timestamped frames without judging; record saves an immutable receipt after native host inspection. No external model call, upload, or paid-evaluator fallback. Do NOT use for generation or voice provenance \u2014 use speech_manage. Returns status not_reviewed/observed/unverified, score=null (no aggregate certification), mediaSha256, duration in seconds, and on record receiptPath and per-axis observations. Scores and coverage are host self-reports, never proof of perception. Frames support composition only; motion requires playback and speech requires listening.",
        "inputSchema": {
            "type": "object",
            "additionalProperties": false,
            "required": [
                "mediaPath",
                "brief"
            ],
            "properties": {
                actionFrames: { ...zodToJsonSchema(actionFrames, { $refStrategy: 'none' }), description: 'On video prepare (at most 120 seconds AND 1200 decoded frames), request native PNGs by distinct zero-based decoded frame index. Use returned presentation times.' },
                actionTrace: { ...zodToJsonSchema(actionTrace, { $refStrategy: 'none' }), description: 'On video prepare repeat mediaSha256. Mark a point and two stationary same-depth landmarks as fractions of native width and height from top left. Declare cuts and occlusions. Diagnostic only.' },
                motionChecks: { type: 'array', minItems: 1, maxItems: 6, description: 'Optional on video prepare. Each check covers 0.75–12 seconds within one nearly fixed shot. Use three non-overlapping textured boxes: moving foreground, visible background people and a fixed landmark. Coordinates are fractions of the displayed picture from top left. The local 8 fps comparison can flag possible_freeze, change_observed or inconclusive. Inspect playback to judge motion.', items: {
                        type: 'object', additionalProperties: false, required: ['label', 'start', 'end', 'foreground', 'background', 'landmark'], properties: {
                            label: { type: 'string', minLength: 1, maxLength: 120 }, start: { type: 'number', minimum: 0 }, end: { type: 'number', exclusiveMinimum: 0 },
                            foreground: motionRegion, background: motionRegion, landmark: motionRegion,
                        }
                    } },
                "action": {
                    "type": "string",
                    "enum": [
                        "prepare",
                        "record"
                    ],
                    "default": "prepare", "description": "prepare reads media metadata; record writes a host observation receipt."
                },
                "mediaPath": {
                    "type": "string",
                    "description": "Local media path, e.g. /tmp/shot.mp4."
                },
                "brief": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 24000,
                    "description": "Requested scene and rubric, e.g. Held camera; woman bows without moving her feet."
                },
                "mode": {
                    "type": "string",
                    "enum": [
                        "video",
                        "audio",
                        "audiovisual"
                    ],
                    "default": "audiovisual", "description": "Requested tracks; choose video for a silent clip."
                },
                "mediaSha256": {
                    "type": "string",
                    "pattern": "^[a-f0-9]{64}$",
                    "description": "Exact SHA256 from prepare; required for record."
                },
                reference: { type: 'object', additionalProperties: false, required: ['path'], description: 'Local original for comparison. On record supply its SHA256 from prepare.', properties: {
                        path: { type: 'string', minLength: 1 }, sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' }
                    } },
                "reviewer": {
                    "type": "string",
                    "description": "Actual host model/session identifier, e.g. Codex current session; self-reported."
                },
                "coverage": {
                    "description": "Actual host perception, e.g. sampled_frames; never infer playback.",
                    "type": "string",
                    "enum": [
                        "sampled_frames",
                        "video_playback",
                        "audio_playback",
                        "audiovisual_playback",
                        "unavailable"
                    ]
                },
                "complete": {
                    "type": "boolean",
                    "default": false,
                    "description": "True only after full requested playback; samples cannot claim completion."
                },
                "limitations": {
                    "type": "string",
                    "maxLength": 4000,
                    "description": "Actual limits, e.g. Sampled frames only; audio unavailable."
                },
                "observations": {
                    "description": "Timestamped host observations; empty when unavailable.",
                    "type": "array",
                    "maxItems": 100,
                    "items": {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                            "axis",
                            "start",
                            "end",
                            "score",
                            "evidence",
                            "correction"
                        ],
                        "properties": {
                            "axis": {
                                "description": "Rubric axis, e.g. composition; motion axes require playback.",
                                "type": "string",
                                "enum": [
                                    "composition",
                                    "camera",
                                    "direction",
                                    "continuity",
                                    "physicalNaturalness",
                                    "facialNaturalness",
                                    "speechAccuracy",
                                    "voiceIdentity",
                                    "speakerAssignment",
                                    "vocalEmotion",
                                    "audioQuality",
                                    "lipSync", "soundSync"
                                ]
                            },
                            "start": {
                                "type": "number",
                                "minimum": 0,
                                "description": "Observed interval start in seconds, e.g. 1.0."
                            },
                            reference: { type: 'object', additionalProperties: false, required: ['start', 'end', 'evidence'], description: 'Corresponding observed interval in the original, in seconds from its own start.', properties: {
                                    start: { type: 'number', minimum: 0 }, end: { type: 'number', minimum: 0 }, evidence: { type: 'string', minLength: 10, maxLength: 4000 }
                                } },
                            "end": {
                                "type": "number",
                                "minimum": 0,
                                "description": "Observed interval end in seconds, e.g. 2.0."
                            },
                            "score": {
                                "type": [
                                    "number",
                                    "null"
                                ],
                                "minimum": 0,
                                "maximum": 100,
                                "description": "Subjective axis score, e.g. 85; null if unverified."
                            },
                            "evidence": {
                                "type": "string",
                                "minLength": 10,
                                "description": "Actual observation, e.g. Woman touches the right frame edge at 1.5s."
                            },
                            "correction": {
                                "type": "string",
                                "description": "Concrete change, e.g. Shift subject left while retaining the doorway."
                            }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'tts_review_acting', title: 'Explicitly requested adversarial audio review', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: "Legacy alias of host_review prepare for one speech take (audioPath, expectedText, direction, optional characterTarget): returns local evidence for the host LLM to listen to. Use only when an existing plan or script already calls tts_review_acting after the user asked for an acting review of a line; new reviews use host_review. Returns status=not_reviewed, score=null, mediaPath, SHA256, duration in seconds, rubric and nextAction; outputPath is ignored. It does not judge, upload or call an external evaluator. Do NOT use for synthesis — use speech_manage and the selected generator.",
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                audioPath: { type: 'string', description: 'Actual local audio path.' }, expectedText: { type: 'string', maxLength: 4000, description: 'Clean expected spoken words, without acting tags.' },
                direction: { type: 'string', maxLength: 2000, description: 'Requested scene intent and audible performance changes.' }, language: { type: 'string', default: 'ko', description: 'Spoken language.' },
                requestedBy: { type: 'string', maxLength: 1000, description: 'Actual user request for host audio evaluation.' }, outputPath: { type: 'string', description: 'Legacy output directory; host receipts use the host-review cache.' }, characterTarget: CHARACTER_TARGET_PROPERTY
            }, required: ['audioPath', 'expectedText', 'direction', 'requestedBy', 'outputPath'] }
    },
    {
        name: 'character_manage', title: 'Create or update a shared character identity',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Write a shared character's identity.md and refresh the channel's character sheets.

Use for a new character or a requested character edit. The sheet's basics are required on every call: name, gender, species, age, role, summary and heightCm; pass {status:"pending",reason} for a basic the user has not decided, never an invented value. Read the existing identity.md first and pass its current basics when only optional fields change. Every other catalog field (personality, speech, acting, story, continuity, other body fields) is optional: omit it to keep it, pass a value to confirm it, {status,reason} for pending or not_applicable, or null to remove it. The tts block, voice selection, voice profile and prose stay untouched; voices come from character_voice_audition, sheet panels from character_panel.
Write physical.proportions with one head count for the standing height ("7.5 heads tall", "3등신"): the face panel is a close-up and the body panels are headless, so shot_image sizes the head against the body from that count alone.
Returns {identityPath,id,version,created,missing:{basics,images,voice,headCount},sheet}: missing lists pending basics, absent face/front/side/back panels and an unselected voice, the production requirements still open; headCount is true while proportions holds no head count. No paid calls.
Do NOT use for voices, images or episode cast handoffs (character-sheet.js compiles those). Refuses a legacy identity.md without a structured JSON block.`,
        inputSchema: { type: 'object', additionalProperties: false, required: ['identityPath', 'name', 'gender', 'species', 'age', 'role', 'summary', 'heightCm'], properties: {
                identityPath: { type: 'string', description: 'Absolute <channel>/assets/characters/<kebab-id>/identity.md; created when missing.' },
                name: { type: 'string', minLength: 1, maxLength: 200, description: 'Display name written as the # heading, e.g. Doyun Lee.' },
                ...Object.fromEntries([['gender', 'Gender, e.g. male, female, or genderless robot'], ['species', 'Species or type, e.g. human'], ['age', 'Age or age band, e.g. late 20s'],
                    ['role', 'Role in the channel, e.g. protagonist'], ['summary', 'One-line summary']].map(([key, description]) => [key, { description: description + '; {status:"pending",reason} while undecided.', anyOf: [
                            { type: 'string', minLength: 1, maxLength: 2000, description: 'Confirmed value' }, CHARACTER_PENDING
                        ] }])),
                heightCm: { description: 'Height in cm, e.g. 178; {status:"pending",reason} while undecided.', anyOf: [{ type: 'number', exclusiveMinimum: 0, description: 'Confirmed height in cm' }, CHARACTER_PENDING] },
                fields: characterFieldsProperty(),
            } }
    },
    {
        name: 'character_panel', title: "Make a character sheet panel from the identity",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        description: `Make one panel of a shared character's sheet — the face close-up or the headless front, side or back — from its identity.md, with no hand-written prompt.

Use for a new character's four panels (face, front, side and back) or a requested redo. The face uses physical.appearance. The body views use the sheet's height, weight, build and proportions. Use a fitted T-shirt and short shorts for those views when practical. Pass wardrobe:"character" for a design with integral clothing or a user-requested costume. physical.outfit supplies the usual scene wardrobe. The project style and studio framing are added (1:1 face, 2:3 body at 85 % height). The front uses the face panel as its reference. The side turns the front panel 90 degrees, the back turns it 180 degrees, and both match its clothing. Video calls send face, front, side and back as one sheet per character. Pass references to edit from other pictures. Nano Banana returns a Google Flow handoff with a plan ID. Check the selected model and download tier in Ego Lite. Only use a paid API after quoting and obtaining explicit approval. Other server selections run image_plan → image_execute with the saved image model and spending authorization, saves <id>-<view>-vN.png next to identity.md, records the slot in panels.json and refreshes the sheets. A host handoff or generic API completion is not registered until panels.json is updated and the sheet is refreshed; on Flow-bound channels also rebuild and resync flow-turnaround.png after adding or changing side. The GenAI gateway reports a prompt above its 800-character cap before submission.
Returns the file, ordered inputs, prompt, warnings (including head_count_missing when physical.proportions holds no head count such as "7.5 heads tall"), and remaining sheet panel progress across face/front/side/back (pending until registered). A host selection returns the generation and registration instructions.
Do NOT use it for scene images (shot_image) or text-bearing art. Refused (character_panel_missing) when a default reference panel does not exist yet, and (image_references_unsupported) when the saved model cannot take that many pictures — ask the user before changing models. A story-first board picks the new files up on its next story or shot write, which syncs SB_DOC.characters panels from the character's panels.json; an older board updates its SB_DOC.characters panels by hand.`,
        inputSchema: { type: 'object', additionalProperties: false, required: ['identityPath', 'view'], properties: {
                action: { type: 'string', enum: ['generate', 'plan', 'select'] }, openai: zodToJsonSchema(openaiFrameOptions, { $refStrategy: 'none' }),
                planId: { type: 'string' }, index: { type: 'integer', minimum: 0, maximum: 9 },
                identityPath: { type: 'string', description: 'Absolute <channel>/assets/characters/<id>/identity.md' },
                view: { type: 'string', enum: ['face', 'front', 'side', 'back'], description: 'face: 1:1 head close-up · front / side / back: 2:3 headless body' },
                imageSize: imageTier, size: imagePixels,
                wardrobe: { type: 'string', enum: ['fitting', 'character'], description: 'Body views. fitting uses a fitted T-shirt and short shorts where practical. character uses the established design. A side or rear edit of the registered front inherits its choice.' },
                references: { type: 'array', maxItems: 4, items: { type: 'string' }, description: 'Pictures to edit from, in order (absolute or relative to the character folder); [] draws from text. Default: none for face, the face panel for front, the front panel for side and back' },
                negativePrompt: { type: 'string', minLength: 1, maxLength: 1000, description: 'Extra things to keep out, added to the default (front/side/back: head, face, hair, ears, tusks, helmet; every view: text, watermark, collage), e.g. beard. Sent only to models that take one (astra-genai-native).' },
                reserveUsd: { type: 'number', minimum: 0, description: 'API reservation estimate, as in image_plan' },
            } }
    },
    {
        name: 'character_proportion', title: 'Manage character proportion baselines and reviews',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Register character proportions and review visible bodies. Batch distinct images with {action:"review",channelDir,episodeDir,items:[{imagePath,characters}]} or action:"resolve_manual" with {imagePath,imageSha256,decision,reviewer,rationale} per item. Include every visible character together. Check results by index and retry only failed images after inspection.

Use register_baseline to store approved versioned references (full_body with showsFaceAndBody:true plus optional upper_body, three_quarter_body, medium_close_up or outfit_preview views) in assets/characters/<id>/proportion-references.json. Use inspect_baseline to check freshness and identity drift or select the best reference for a framing and viewpoint. Use plan_outfit_preview to assemble an outfit preview request combining the approved proportion baseline, face panel, body panel, garment references and confirmed build. Use review to evaluate visible per-character metrics (full-body headHeightToBodyHeight, comparable-viewpoint headWidthToShoulderWidth, optional headHeightToTorsoHeight) from landmarks, direct measurements, or autoProbe on clean studio figures, recording confidence, deviations, head scale and correction factor in a SHA-256-bound receipt. Profile, rear, occluded, foreshortened, low-confidence or viewpoint-mismatched cases route to manual_review instead of issuing false pass/fail verdicts. Use resolve_manual to approve or reject a manual_review receipt for its exact image SHA-256. Use plan_correction to build an edit plan that preserves facial identity, hair, outfit and shot composition while rescaling only head/body proportions. Use check_gate to verify readiness before video_plan or flow_session.

Use approve_outfit_frame to take a clothing reference from the clip selected for a shot: the first call extracts the frame at atSeconds, and after you look at it the second call registers it with frameSha256 and approvedBy. shot_image then attaches it ahead of sheets for every covered shot in the same outfit. It stops counting when the selected clip, the frame or the recorded outfit changes. Use outfit_frames to list what to attach per person, by role, for a picture made directly in an editor. Use retire_outfit_frame to withdraw one. A review with episodeDir and target.shotId must compare each such character through outfitObservations. A visible difference fails, and hidden or differently posed parts go to manual_review. Never state body sizes. For google_flow and external_import list the pictures actually attached in attachments. Local files only; no paid calls.`,
        inputSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['action'],
            oneOf: [{ not: { required: ['items'] } }, ...proportionBatchSchema.options.map(batchVariant)],
            properties: {
                items: batchItems,
                action: {
                    type: 'string',
                    enum: ['register_baseline', 'inspect_baseline', 'plan_outfit_preview', 'review', 'resolve_manual', 'plan_correction', 'check_gate', 'approve_outfit_frame', 'outfit_frames', 'retire_outfit_frame'],
                    description: 'Operation to perform: register_baseline, inspect_baseline, plan_outfit_preview, review, resolve_manual, plan_correction, check_gate, approve_outfit_frame, outfit_frames or retire_outfit_frame.',
                },
                identityPath: { type: 'string', description: 'Absolute <channel>/assets/characters/<id>/identity.md (register_baseline, inspect_baseline, plan_outfit_preview).' },
                approvedBy: { type: 'string', minLength: 1, maxLength: 200, description: 'Who approved this proportion baseline (register_baseline).' },
                version: { type: 'string', pattern: '^v[1-9]\\d*$', description: 'Optional explicit baseline version tag such as v1 or v2 (register_baseline).' },
                note: { type: 'string', minLength: 1, maxLength: 1000, description: 'Optional note recorded with the baseline version.' },
                tolerances: {
                    type: 'object',
                    additionalProperties: false,
                    description: 'Optional custom deviation and confidence thresholds for this baseline.',
                    properties: {
                        headHeightToBodyHeight: { type: 'number', minimum: 0.02, maximum: 0.35, description: 'Allowed relative deviation on full-body head-to-height ratio (default 0.08).' },
                        headWidthToShoulderWidth: { type: 'number', minimum: 0.02, maximum: 0.35, description: 'Allowed relative deviation on head-to-shoulder width ratio (default 0.10).' },
                        headHeightToTorsoHeight: { type: 'number', minimum: 0.02, maximum: 0.35, description: 'Allowed relative deviation on head-to-torso height ratio (default 0.10).' },
                        minConfidence: { type: 'number', minimum: 0.3, maximum: 0.99, description: 'Minimum measurement confidence required for pass/fail verdicts (default 0.70).' },
                    },
                },
                references: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 12,
                    description: 'Approved references for register_baseline; must include at least one full_body entry with showsFaceAndBody:true.',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['id', 'framing', 'file'],
                        properties: {
                            id: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', description: 'Unique reference id within this version, e.g. full-front.' },
                            framing: { type: 'string', enum: ['full_body', 'three_quarter_body', 'upper_body', 'medium_close_up', 'outfit_preview'], description: 'Visible body framing shown in the reference.' },
                            viewpoint: { type: 'string', enum: ['front', 'three_quarter_front', 'profile_left', 'profile_right', 'rear', 'top_down', 'worms_eye', 'unknown'], default: 'front', description: 'Camera viewpoint of the reference.' },
                            file: { type: 'string', description: 'Path to the approved reference image inside the channel.' },
                            showsFaceAndBody: { type: 'boolean', default: true, description: 'Whether both face and body are visible together.' },
                            outfit: { type: 'string', minLength: 1, maxLength: 200, description: 'Optional outfit label shown in the reference.' },
                            landmarks: { type: 'object', description: 'Optional normalized or pixel headBox, bodyBox, shoulderSpan and torsoBox.' },
                            measurements: { type: 'object', description: 'Optional direct visible ratio measurements.' },
                            autoProbe: { type: 'boolean', description: 'Measure a clean uniform-background studio figure automatically with ffmpeg.' },
                            confidence: { type: 'number', minimum: 0, maximum: 1, description: 'Measurement confidence in [0, 1].' },
                        },
                    },
                },
                framing: { type: 'string', enum: ['full_body', 'three_quarter_body', 'upper_body', 'medium_close_up', 'outfit_preview', 'close_up', 'detail'], description: 'Framing to query or plan.' },
                viewpoint: { type: 'string', enum: ['front', 'three_quarter_front', 'profile_left', 'profile_right', 'rear', 'top_down', 'worms_eye', 'unknown'], description: 'Viewpoint to query or plan.' },
                outfit: { type: 'string', minLength: 1, maxLength: 200, description: 'Optional outfit label to prefer when selecting a reference.' },
                outfitName: { type: 'string', minLength: 1, maxLength: 200, description: 'Name of the outfit preview (plan_outfit_preview).' },
                outfitDescription: { type: 'string', minLength: 1, maxLength: 2000, description: 'Detailed outfit description (plan_outfit_preview).' },
                garmentReferences: { type: 'array', maxItems: 4, items: { type: 'string' }, description: 'Garment reference image paths inside the channel (plan_outfit_preview).' },
                outputPath: { type: 'string', description: 'Optional output path for the planned outfit preview.' },
                channelDir: { type: 'string', description: 'Absolute channel directory containing assets/characters/<id>/ (review, resolve_manual, plan_correction, check_gate).' },
                episodeDir: { type: 'string', description: 'Optional absolute episode directory when scoping reviews or checking a storyboard gate.' },
                imagePath: { type: 'string', description: 'Path to the candidate image (shot image, outfit preview, Google Flow download or external import).' },
                imageSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Exact SHA-256 of the reviewed image (resolve_manual).' },
                previousImageSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Prior failed/rejected image SHA-256 when re-reviewing after correction.' },
                supersedePriorReview: { type: 'boolean', description: 'Explicitly supersede a prior failed/rejected review on the exact same imageSha256 (e.g. after updating the baseline); never downgrades a prior failure to not_applicable.' },
                source: { type: 'string', enum: ['shot_image', 'outfit_preview', 'google_flow', 'external_import'], default: 'shot_image', description: 'Origin of the candidate image being reviewed.' },
                target: {
                    type: 'object',
                    additionalProperties: false,
                    description: 'Optional storyboard or outfit target metadata for the review receipt.',
                    properties: {
                        shotId: { type: 'string', description: 'Storyboard shot id, e.g. s0001.' },
                        frame: { type: 'string', enum: ['start', 'end', 'guide'], description: 'Shot frame role.' },
                        guideFrame: { type: 'integer', minimum: 1, description: 'One-based guide frame index.' },
                        propId: { type: 'string', description: 'Costume prop id in SB_DOC.props.' },
                        outfitName: { type: 'string', description: 'Outfit preview name.' },
                    },
                },
                characters: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 8,
                    description: 'Per-character visibility, pose, occlusion and measurement inputs for review.',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['characterId', 'framing'],
                        properties: {
                            characterId: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', description: 'Character folder id.' },
                            framing: { type: 'string', enum: ['full_body', 'three_quarter_body', 'upper_body', 'medium_close_up', 'outfit_preview', 'close_up', 'detail'], description: 'Visible framing of this character in the image.' },
                            viewpoint: { type: 'string', enum: ['front', 'three_quarter_front', 'profile_left', 'profile_right', 'rear', 'top_down', 'worms_eye', 'unknown'], default: 'front', description: 'Observed viewpoint of this character.' },
                            posture: { type: 'string', enum: ['standing_upright', 'seated', 'crouched', 'bent', 'reclining', 'dynamic', 'unknown'], default: 'standing_upright', description: 'Observed posture.' },
                            occlusions: { type: 'array', items: { type: 'string', enum: ['none', 'head', 'crown_or_chin', 'shoulders', 'torso', 'feet_or_legs', 'foreground_object', 'other_character', 'bulky_garment', 'hair_covering_shoulders'] }, description: 'Any occluded body regions or bulky garments affecting measurement.' },
                            perspective: { type: 'string', enum: ['normal', 'foreshortened', 'extreme_angle', 'wide_distortion'], default: 'normal', description: 'Observed camera perspective condition.' },
                            outfit: { type: 'string', minLength: 1, maxLength: 200, description: 'Optional outfit label.' },
                            confidence: { type: 'number', minimum: 0, maximum: 1, description: 'Measurement confidence in [0, 1].' },
                            landmarks: { type: 'object', description: 'Optional normalized or pixel headBox, bodyBox, shoulderSpan and torsoBox.' },
                            measurements: { type: 'object', description: 'Optional direct visible ratio measurements.' },
                            autoProbe: { type: 'boolean', description: 'Measure a single-subject uniform-background studio image with ffmpeg.' },
                            outfitObservations: { type: 'array', minItems: 1, maxItems: 11, description: 'One row for each aspect the approved outfit frame shows, plus layers. Look at both pictures.', items: { type: 'object', additionalProperties: false, required: ['aspect', 'state', 'observed'], properties: {
                                        aspect: { type: 'string', enum: [...OUTFIT_ASPECTS], description: 'Part of the clothing or visible silhouette.' },
                                        state: { type: 'string', enum: ['match', 'mismatch', 'not_visible'], description: 'Against the frame. An added garment is a layers mismatch. Without a frame, only a mismatch with the planned outfit can be recorded.' },
                                        observed: { type: 'string', minLength: 3, maxLength: 300, description: 'What this picture shows, in English, without body sizes.' },
                                    } } },
                        },
                    },
                },
                attachments: { type: 'array', maxItems: 20, description: 'Pictures read back from the request that made a google_flow or external_import image (review). Without the approved outfit frame in the list the review goes to manual_review.', items: { type: 'object', additionalProperties: false, required: ['file', 'role'], properties: {
                            file: { type: 'string', description: 'Local file that was attached, absolute or relative to episodeDir.' },
                            role: { type: 'string', enum: ['staging', 'identity', 'build', 'wardrobe', 'prop', 'place', 'style'], description: 'The one thing this picture was attached for.' },
                            characterId: { type: 'string', description: 'Whose face, build or clothing it shows. Required for identity, build and wardrobe.' },
                        } } },
                shotId: { type: 'string', description: 'Shot whose selected clip supplies the frame (approve_outfit_frame), or the shot to draw (outfit_frames).' },
                characterId: { type: 'string', description: 'Visible character whose clothing the frame shows (approve_outfit_frame).' },
                atSeconds: { type: 'number', minimum: 0, description: 'Time of the frame inside the selected clip, e.g. 2.5 (approve_outfit_frame).' },
                posture: { type: 'string', enum: ['standing_upright', 'seated', 'crouched', 'bent', 'reclining', 'dynamic', 'unknown'], description: 'Posture in the frame (approve_outfit_frame).' },
                shows: { type: 'object', additionalProperties: false, description: 'What the frame clearly shows, in English words without sizes, e.g. {"neckline":"round collar","layers":"knitted top under an open cardigan"}. Leave out hidden parts (approve_outfit_frame).',
                    properties: Object.fromEntries(OUTFIT_ASPECTS.map(aspect => [aspect, { type: 'string', description: 'Visible ' + aspect.replaceAll('_', ' ') + '.' }])) },
                frameSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'SHA-256 of the extracted frame you looked at. Omit it on the first call (approve_outfit_frame).' },
                from: { type: 'string', description: 'First shot the frame covers. Default: shotId (approve_outfit_frame).' },
                through: { type: 'string', description: 'Last shot the frame covers. Required when the board records no visual.worn outfit for this character (approve_outfit_frame).' },
                frameId: { type: 'string', description: 'Frame to withdraw (retire_outfit_frame).' },
                decision: { type: 'string', enum: ['approve', 'reject'], description: 'Manual review resolution decision (resolve_manual).' },
                reviewer: { type: 'string', minLength: 1, maxLength: 200, description: 'Reviewer name or identifier (resolve_manual).' },
                rationale: { type: 'string', minLength: 5, maxLength: 2000, description: 'Reason for the manual review decision (resolve_manual) or for withdrawing a frame (retire_outfit_frame).' },
                characterIds: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'Target character IDs for plan_correction or single-image check_gate.' },
                preserveDetails: { type: 'string', minLength: 1, maxLength: 1000, description: 'Extra details to preserve during proportion correction (plan_correction).' },
                shotIds: { type: 'array', items: { type: 'string' }, description: 'Optional subset of shot IDs to check in check_gate.' },
            },
        },
    },
    {
        name: 'commerce_parity', title: 'Check a commercial product against its listing photos',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: 'Compare a commercial product in shot stills, takes and the finished master with the real listing photos. Use check to see what a confirmed storyboard/commerce.json still needs. Use prepare to crop the product and place it beside the listing photos, open every returned picture, then use review to record each invariant as match, mismatch or not_visible. A failed or missing review of a declared product read stops new video requests. A passing master review records verifiedMasterSha256. Episodes without a confirmed record are unaffected.',
        inputSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['action', 'episodeDir'],
            properties: {
                action: {
                    type: 'string',
                    enum: ['check', 'prepare', 'review'],
                    description: 'check inspects current parity status; prepare extracts full-frame, crop and side-by-side comparison pictures; review records a SHA-256-bound invariant receipt.',
                },
                episodeDir: {
                    type: 'string',
                    minLength: 1,
                    description: 'Absolute <channel>/episodes/<episode> directory containing storyboard/scenes.js and storyboard/commerce.json.',
                },
                propId: {
                    type: 'string',
                    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
                    description: 'Registered prop ID whose parity contract lives in assets/props/<propId>/product.json (prepare).',
                },
                target: {
                    type: 'string',
                    enum: ['still', 'take', 'master'],
                    description: 'Media stage under inspection: still (board picture), take (shot/scene clip) or master (assembled episode video) (prepare).',
                },
                mediaPath: {
                    type: 'string',
                    minLength: 1,
                    description: 'Path to the still, take or master video inside the channel or episode directory (prepare).',
                },
                views: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 24,
                    description: 'Regions to extract (1 view without atSeconds for still; timed views for take; 3 distinct timestamps per declared read for master) (prepare).',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['box'],
                        properties: {
                            box: {
                                type: 'array',
                                minItems: 4,
                                maxItems: 4,
                                items: { type: 'number', minimum: 0, maximum: 1 },
                                description: 'Normalized [x, y, width, height] rectangle inside [0, 1] enclosing the product.',
                            },
                            atSeconds: {
                                type: 'number',
                                minimum: 0,
                                description: 'Timestamp in seconds for take or master extraction; omit for still.',
                            },
                            read: {
                                type: 'object',
                                additionalProperties: false,
                                required: ['shotId', 'momentId'],
                                description: 'Declared product read {shotId, momentId} covered by this master view.',
                                properties: {
                                    shotId: { type: 'string', minLength: 1, maxLength: 80, description: 'Shot ID from products[].reads.' },
                                    momentId: { type: 'string', minLength: 1, maxLength: 120, description: 'Moment ID from products[].reads.' },
                                },
                            },
                        },
                    },
                },
                evidenceId: {
                    type: 'string',
                    pattern: '^[a-f0-9]{64}$',
                    description: '64-character SHA-256 evidence packet ID returned by prepare (review).',
                },
                reviewer: {
                    type: 'string',
                    minLength: 1,
                    maxLength: 200,
                    description: 'Identifier of the reviewer recording the visual inspection (review).',
                },
                notShown: {
                    type: 'boolean',
                    enum: [true],
                    description: 'Set true on a still review only when this secondary guide frame does not depict the product at all (review).',
                },
                observations: {
                    type: 'array',
                    maxItems: 24,
                    description: 'One observation per invariant in parity.invariants; omit when notShown is true (review).',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['id', 'state', 'seen'],
                        properties: {
                            id: { type: 'string', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', description: 'Invariant ID from parity.invariants.' },
                            state: { type: 'string', enum: ['match', 'mismatch', 'not_visible'], description: 'Visual match verdict (overridden deterministically when exactText is configured on the invariant).' },
                            seen: { type: 'string', minLength: 3, maxLength: 500, description: 'Concrete visual description of what appears in crop-NN.png and frame-NN.png.' },
                            read: { type: 'string', maxLength: 200, description: 'Verbatim lettering transcribed from crop-NN.png before opening compare-NN.png, for invariants with exactText.' },
                        },
                    },
                },
                supersede: {
                    type: 'string',
                    minLength: 10,
                    maxLength: 500,
                    description: 'Required explanation when replacing a prior fail receipt on the exact same media bytes and contract (review).',
                },
            },
        },
    },
    {
        name: 'character_voice_audition', title: 'Cast a character sheet voice or compare three voices',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        description: 'Create a character\'s voice sample, a voice audition, or plan acoustic targets.\n\nUse for a character\'s sample voice, casting or character voice matching. Bound channels require flow_session voice for every sample. Elsewhere use tts_elevenlabs_voices and ElevenLabs eleven_v4 for the first sample. Cast one voice from the plan\'s target and create with that single candidate: it generates the sample and sets it at once (identity tts, voiceSelection, the sheet\'s voice.wav and sample.txt). Pass three candidates only when the user asks to compare voices; then they choose and select pins it. plan reads confirmed age, timbre, body (species, height, weight, build), speech, personality and the impression (role, personality traits) without synthesis; compare real provider metadata and expose unknowns. A voice-design voice (gateway voiceId default) hears only its direction: write an English voiceDirection from target.designDirection, naming timbre explicitly. create pins a single paid sample immediately, or preserves the current identity while generating three previews for comparison. select requires the actual user choice and verifies hashes before saving its voice settings. bind_registered locally maps an operator-returned gateway ID to the chosen sample hash, retaining original audition settings; requires current expectedIdentitySha256, registeredVoiceId and actual confirmation in userSelection. It does not upload, remotely register or generate; refresh requested episode pins explicitly afterward. Returns target, candidate comparisons, auditionPath, previewPath and selection state. Do NOT use for ordinary dialogue — use speech_manage plan_audio and its raw TTS tool. Never auto-select or score without a requested audio review; inspect partial failures before retrying, then continue a failed audition with create plus its auditionPath so only the missing candidates are generated.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                action: { type: 'string', enum: ['plan', 'create', 'read', 'select', 'bind_registered'], description: 'plan reads identity; create generates a sample or three choices; read inspects; select saves a user choice; bind_registered records an operator-confirmed gateway ID for the already selected sample without generation or remote registration.' },
                identityPath: { type: 'string', description: 'Existing character identity.md, e.g. /work/channel/assets/characters/hero/identity.md, with one structured character JSON block. Draft tts may be absent before selection.' },
                registeredVoiceId: { type: 'string', minLength: 1, maxLength: 200, description: 'bind_registered only: exact gateway ID returned by the operator for the selected sample, e.g. hero-v1; never default or an invented character name. Does not perform remote registration.' },
                expectedIdentitySha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'bind_registered only: current identity SHA-256, e.g. the 64 lowercase hex characters from the character handoff. Prevents overwriting concurrent changes.' },
                auditionPath: { type: 'string', description: 'Manifest path returned by create; required for read/select. With create, a failed audition to continue with the same identity, sample and voices.' },
                sampleText: { type: 'string', minLength: 5, maxLength: 300, description: 'Natural spoken sample, the same for every candidate; no tag markup.' },
                sampleTurns: { type: 'array', minItems: 2, maxItems: 10, description: 'Optional Gemini 3.8 sample excerpts with separate acting. Texts joined with spaces must reproduce sampleText exactly; omit top-level acting. Each turn retains the same candidate voice and stable baseline.', items: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: 300, description: 'Exact spoken excerpt in sample order, e.g. I will help you.' }, acting: ACTING_PROPERTY } } },
                acting: ACTING_PROPERTY,
                voiceProfile: VOICE_PROFILE_PROPERTY,
                candidates: { type: 'array', minItems: 1, maxItems: 3, description: 'One voice for a sample set at once, or exactly three distinct voice IDs on one engine/model/language for an audition.', items: { type: 'object', additionalProperties: false, required: ['label', 'reason', 'tts'], properties: {
                            label: { type: 'string', maxLength: 100, description: 'Human-readable candidate label.' },
                            reason: { type: 'string', maxLength: 500, description: 'Why this voice suits the character.' },
                            metadata: { type: 'object', additionalProperties: false, description: 'Actual voice lookup evidence, e.g. Gemini library metadata; omitted fields stay unknown.', properties: {
                                    voiceId: { type: 'string', maxLength: 300, description: 'Exact candidate voice ID, e.g. ko-kr-theatrical-1.' },
                                    source: { type: 'string', enum: ['gemini-library', 'gemini-curated', 'elevenlabs'], description: 'Voice lookup source, e.g. gemini-library; never label inferred facts as provider metadata.' }, retrievedAt: { type: 'string', format: 'date-time', description: 'Actual lookup time, e.g. 2026-10-17T10:00:00Z.' },
                                    gender: { type: 'string', maxLength: 100, description: 'Provider-reported vocal gender, e.g. female; omit when absent.' }, age: { type: 'string', maxLength: 200, description: 'Provider age label, e.g. 35-year-old; omit when absent.' }, pitch: { type: 'string', maxLength: 100, description: 'Provider pitch label, e.g. low; omit when absent.' }, description: { type: 'string', maxLength: 2000, description: 'Exact provider voice description, e.g. warm low voice; no invented attributes.' }
                                }, required: ['voiceId', 'source', 'retrievedAt'] },
                            tts: { type: 'object', description: 'Candidate voice settings saved unchanged only after user selection.', additionalProperties: false, required: ['engine', 'model', 'voiceId', 'language', 'speed'], properties: {
                                    engine: { type: 'string', enum: ['gemini', 'elevenlabs', 'astra-genai', 'mlx-audio'], description: 'For an unbound new sheet use elevenlabs. Existing sheets can retake a previously selected provider.' },
                                    model: { type: 'string', description: 'Use eleven_v4 for the first unbound sheet sample.' },
                                    voiceId: { type: 'string', description: 'Voice ID obtained from lookup; never invent it.' },
                                    language: { type: 'string', description: 'Text language e.g. ko.' },
                                    speed: { type: 'number', enum: [1], description: 'Neutral speed only.' },
                                    stability: { type: 'number', minimum: 0, maximum: 1, description: 'Optional ElevenLabs v4 consistency.' },
                                    similarity: { type: 'number', minimum: 0, maximum: 1, description: 'Optional ElevenLabs v4 voice similarity.' },
                                    stylePrompt: { type: 'string', description: 'Only for pre-3.8 Gemini baseline style.' },
                                    voiceDirection: { type: 'string', maxLength: 400, description: 'Stable voice direction, saved and reused for every later line. Gemini: short habitual delivery; base voice selection carries age, gender and timbre. Gateway voiceId default (voice design, e.g. voxcpm2): who speaks and how they come across, in English, e.g. "A very deep bass male voice of a huge orc warrior". Omitted: plan/create derives target.baselineDirection (Gemini) or target.designDirection (voice design). Preserved alongside scene acting.' }
                                } }
                        } } },
                candidateId: { type: 'string', enum: ['1', '2', '3'], description: 'Candidate selected by the user.' },
                userSelection: { type: 'string', maxLength: 1000, description: 'Actual user selection, e.g. candidate 2, or operator registration confirmation, e.g. registered this chosen sample as hero-v1. Required for select/bind_registered; never fabricate.' }
            }, required: ['action'] }
    },
    {
        name: 'location_manage', title: 'Build, bind and review a persistent 3D location',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Build 3D locations and check staging in Blender. Bind a scene together with {action:"bind",board,expectedSha256,manifest,stateId,bindings:[{shotId:"s0001",cameraId:"wide"}]}. Rows replace shared values in full. Check per-shot errors. On success reuse boardSha256 and run one scene or board animatic with clips:"none".

Before shots, list sites with root set to the channel assets/locations. Inspect legacy Blender rows separately. For a legacy shot use sites with board and shotId to compare the bound study and shared candidates. Bind the shared set when it fits. Only to retain a competing study use select_study with board, shotId, selected manifestSha256, basis and the author's reason. Ask the owner if unclear. Reuse one site across episodes, scenes and rooms. To build, supply a packed sourceBlend and a schemaVersion 2 site spec per skills/storyboard/references/whole-location-sets.md. Inspect the survey, then review_site with manifest, manifestSha256, reviewer, verdict and observations per camera and plan. Bind and match with zoneId. upgrade_site takes board, manifest, manifestSha256 and optional patch by shot ID to advance every pin for that site atomically. Never register a table, room or angle as its own place.

build writes root/id/vN. Single bind takes shotId. render writes clean frames and spatial.json. sheet renders a plan and angle sheet. previz writes a silent clip and stills. No paid calls.
For one shot-video staging sheet use action animatic with shotId and omit seconds (cannot approve a whole scene/board). For staging: sheet_asset with assetRoot + asset (autoVersion:true reuses a matching recipe or allocates the next version atomically) builds an immutable character rig or prop; sheet_assets lists versions and bounds. bind with assetRoot + staging pins 3D sources, camera keys, actor boneKeys/wrist targets and prop handovers. Use {at:0,fromShot:true} for authored size/angle, then key moves. animatic stages sceneNo (omit for board) and returns contact sheets, storyboard HTML, frame ranges, endpoint guides and contact summaries. Default clips:"none" renders staging stills only (required before shot images). Optional previz movies (clips:"all"/"moves") run only on user request; on v2 shot-video boards separate sessions can render shots concurrently (shotId, clips:"all", skipHtml:true) without replacing verified stills, then join/caption once reusing cached clips. Translate review-localization.json first for captions. Never send a preview movie to video generation. Unchanged shots reuse frames.
look renders a set (manifest: location.json, optional stateId) or sheet asset (asset.json) in its own colours, materials and lights to compare with real photographs. It changes no revision and is never a generation reference. reviewLight:true: the source has no light.
match renders the set from the location sheet's front and back cameras (board + locationId, optional view) and scores panels against those guides, with overlays; paint a missing or misaligned panel from its guide.
Returns: build {manifest,sha256,renderer}; match {views:{front,back:{guide,panel,score,overlay,status}},next}; render {fingerprint,frames}; previz {clip,blend,firstFrame,sha256,fps,seconds,locationBinding}; references absolute image paths/roles/hashes plus spatial report and spatialPaths; check ordered findings with level/where/what. Whole sites require a current survey review before staging. Metres, Z up, actors face -Y at zero rotation.
Do NOT use for independent body posing or to read an arbitrary .blend — use blender_pose_key or blender_scene_read. Read an existing location with action read; see skills/storyboard/references/location-assets.md for camera proposals and generation receipts.`,
        inputSchema: { type: 'object', required: ['action'], additionalProperties: false, oneOf: [
                { not: { anyOf: [{ required: ['bindings'] }, { required: ['expectedSha256'] }] } },
                { required: ['board', 'expectedSha256', 'bindings'], additionalProperties: false, properties: {
                        action: { const: 'bind' }, board: { minLength: 1 }, expectedSha256: {}, bindings: {},
                        ...Object.fromEntries(Object.keys(locationSchema.innerType().shape.bindings.unwrap().element.shape)
                            .filter(key => key !== 'shotId').map(key => [key, {}])),
                    } },
            ], properties: {
                expectedSha256: batchVariant(locationSchema.innerType().shape.expectedSha256.unwrap()),
                bindings: batchVariant(locationSchema.innerType().shape.bindings.unwrap()),
                action: { type: 'string', description: 'Operation. build/sheet/render/previz/match write local assets, bind/select_study/camera/approve/receipt update the board, sites/read/references/check are read-only', enum: ['sites', 'select_study', 'review_site', 'upgrade_site', 'build', 'read', 'sheet', 'look', 'bind', 'render', 'previz', 'approve', 'references', 'camera', 'check', 'receipt', 'review', 'match', 'sheet_asset', 'sheet_assets', 'animatic'] },
                sourceBlend: { type: 'string', description: 'Packed Blender master of the whole physical site' },
                zoneId: { type: 'string', description: 'Zone within the shared site, used by bind and match' },
                route: { type: 'array', items: { type: 'string' }, description: 'Ordered zones for an unbroken move, starting at zoneId' },
                manifestSha256: { type: 'string', description: 'Exact manifest inspected for review_site or selected for select_study' },
                basis: { type: 'string', description: 'Current comparison hash returned by sites for this board and shotId' },
                reason: { type: 'string', minLength: 1, description: 'Author’s reason for keeping the selected study after inspecting the alternatives' },
                observations: { type: 'object', additionalProperties: { type: 'string' }, description: 'Observed site condition by zone-front, zone-back and plan' },
                assetRoot: { type: 'string', description: 'Channel assets directory containing characters/ and props/, e.g. /channel/assets. Required for sheet operations and binding sheet actors or props.' },
                asset: zodToJsonSchema(sheetAssetSchema, { $refStrategy: 'none' }),
                autoVersion: { type: 'boolean', description: 'sheet_asset: reuse an existing version with the same recipe or allocate the next free version atomically.' },
                staging: zodToJsonSchema(stagingSchema, { $refStrategy: 'none' }),
                sceneNo: { type: 'integer', minimum: 1, description: 'animatic: select a whole scene, e.g. 2. Omit to assemble the whole board. seconds may supply a preview total for one untimed scene.' },
                clips: { type: 'string', enum: ['none', 'moves', 'all'], description: 'Default none renders staging stills and contact sheets only (required before shot images). Optional previz movies run only on user request: all renders every shot and joins the clean reel; moves renders moving shots only. Pass subtitleLanguage to also write a subtitled review copy in the user’s language. On shot-video v2 boards, per-shot shotId + clips:"all" + skipHtml:true workers run cleanly without subtitles, then one final call with subtitleLanguage captions the joined reel.' },
                lightPreview: { type: 'boolean', description: 'animatic or render: also render fast directional Cycles lighting studies (light-study-start.png / light-study-end.png) and lighting-report.json from the shot/scene lighting spec without altering grey composition guides. Never adopt a light study as a finished shot image.' },
                skipHtml: { type: 'boolean', description: 'animatic: skip storyboard.html export (for concurrent per-shot previz workers before a single final HTML refresh or reel assembly).' },
                subtitleLanguage: { type: 'string', description: 'animatic (clips:"all" or "moves"): BCP-47 language tag of the language the user is writing in (e.g. ko, en, vi, ja, zh-Hans). Pass explicitly to generate a subtitled review copy; omit for a clean reel or concurrent per-shot workers. Requires complete translations in storyboard/review-localization.json when different from STORY.language; incomplete translations preserve the clean reel and return captionWarning + captionUntranslated.' },
                renderer: { type: 'string', enum: ['blender', 'threejs'], description: 'New sites require Blender. The threejs renderer is for legacy planning assets only.' },
                locationId: { type: 'string', description: 'match: the SB_DOC.locations id whose sheet names the set manifest, e.g. staff-room' },
                view: { type: 'string', enum: ['front', 'back'], description: 'match: one sheet view; omitted matches both' },
                verdict: { type: 'string', enum: ['pass', 'warning', 'fail'], description: 'Observed generation result verdict; review never certifies unseen images' },
                provider: { type: 'string', description: 'Actual output provider for receipt', enum: ['host', 'api', 'blender'] }, callId: { type: 'string', description: 'Actual tool call or render job identifier' }, referencePaths: { type: 'array', description: 'Absolute paths actually sent to generation', items: { type: 'string' } },
                spec: { oneOf: [{ type: 'string' }, { type: 'object', additionalProperties: true }], description: 'Location spec file or object for build' },
                root: { type: 'string', description: 'Channel assets/locations directory' }, manifest: { type: 'string', description: 'location.json path' },
                output: { type: 'string', description: 'New sheet output directory; omit to replace the set\'s managed angle sheet at <revision>/angles/<stateId>/, which review pages show' },
                cameras: { type: 'object', description: 'sheet: extra angles to keep on the managed angle sheet, keyed by a new id, e.g. {"view-1":{position:[3,-5,2],target:[0,1,1.4],lensMm:35,width:768,height:432}} from the 3D viewer\'s angle export; null removes one', additionalProperties: { oneOf: [{ type: 'null' }, { type: 'object', required: ['position', 'target', 'lensMm', 'width', 'height'], properties: { position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 }, target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 }, lensMm: { type: 'number' }, width: { type: 'integer' }, height: { type: 'integer' } } }] } }, board: { type: 'string', description: 'scenes.js path' },
                shotId: { type: 'string', description: 'Stable shot id' }, stateId: { description: 'Registered location state id', type: 'string' }, cameraId: { description: 'Registered numerical camera id', type: 'string' },
                mustShow: { description: 'Object IDs that must be visible; review actual images', type: 'array', items: { type: 'string' } }, continuityGroup: { description: 'Related shots sharing location continuity', type: 'string' },
                endStateId: { type: 'string', description: 'Optional registered end state for moving props or doors, e.g. open; omitted holds stateId' },
                continuityBreak: { type: 'string', minLength: 1, description: 'Reason for a deliberate discontinuity, e.g. time skip to next morning; warnings remain advisory' },
                seconds: { type: 'number', exclusiveMinimum: 0, description: 'Required previz duration in seconds, e.g. 4; use the billed video length, ASTRA numFrames/frameRate may be fractional' },
                fps: { type: 'integer', minimum: 24, maximum: 60, description: 'Previz frames per second, e.g. 24 (default); at most 3000 frames' },
                blocking: { type: 'object', additionalProperties: false, required: ['actors'], description: 'Shared world-space actor states; keep off-camera actors in the set. End omitted holds the complete start pose.', properties: {
                        axis: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' }, description: 'Ordered action-axis endpoints, e.g. [A,B]; actor or set-object IDs' },
                        actors: { type: 'array', maxItems: 32, description: 'Persistent actor IDs matching cast IDs, e.g. A; body proxies and head gaze, without limb acting', items: { type: 'object', additionalProperties: false, required: ['id', 'height', 'color', 'start'], properties: {
                                    travel: { type: 'boolean', description: 'Set true for movement across the set. Stage a distinct end or intermediate via position.' },
                                    id: { type: 'string', description: 'Stable cast ID distinct from set object IDs, e.g. A' }, height: { type: 'number', minimum: 0.1, maximum: 10, description: 'Height in metres, e.g. 1.7' }, color: { type: 'string', pattern: '^#[a-fA-F0-9]{6}$', description: 'Proxy colour, e.g. #d0342c; appearance comes from cast sheets' },
                                    start: { type: 'object', additionalProperties: false, required: ['position', 'rotationZDeg'], description: 'Opening world pose, e.g. position [0,0,0], rotationZDeg 90, gazeTarget B', properties: {
                                            position: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description: 'Floor point XYZ in metres, e.g. [0,0,0]' }, rotationZDeg: { type: 'number', description: 'Body yaw in degrees; 0 faces -Y, 90 faces +X' }, gazeTarget: { type: 'string', description: 'Actor or set-object ID, e.g. B; omitted follows body facing' }, holds: { type: 'array', items: { type: 'string' }, description: 'Held set-object IDs, e.g. [toolbox]; author their physical positions in location states' }
                                        } },
                                    end: { type: 'object', additionalProperties: false, required: ['position', 'rotationZDeg'], description: 'Complete closing pose with the same fields as start, e.g. position [1,0,0], rotationZDeg 90; omitted holds start', properties: {
                                            position: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description: 'Floor point XYZ in metres, e.g. [1,0,0]' }, rotationZDeg: { type: 'number', description: 'Body yaw in degrees, e.g. 90' }, gazeTarget: { type: 'string', description: 'Actor or set-object ID, e.g. B' }, holds: { type: 'array', items: { type: 'string' }, description: 'Held set-object IDs, e.g. [toolbox]' }
                                        } }
                                } } }
                    } },
                reviewer: { description: 'Identity of the actual visual reviewer', type: 'string' }, notes: { description: 'Observed visual findings, not an assumed pass', type: 'string' }, ready: { description: 'Require fresh image files; missing reviews produce warnings', type: 'boolean' },
                patch: { oneOf: [{ type: 'string' }, { type: 'object', additionalProperties: true }], description: 'Exported camera proposal file or object' }
            } }
    },
    // ── Research & fact-checking (co-located in tools-research.ts) ────────
    ...RESEARCH_TOOLS,
    // ── Image generation (OpenAI GPT Image) ──
    {
        name: 'gpt_image_text2img', title: 'Generate images with OpenAI', annotations: HINT.generate,
        description: 'Generate with an explicitly selected OpenAI model and a funded imageContext. Use image_plan for multiple outputs, SVG, GIF or asynchronous work. Use gpt_image_img2img for edits.',
        inputSchema: zodToJsonSchema(text2ImageSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'gpt_image_img2img', title: 'Edit images with OpenAI', annotations: HINT.generate,
        description: 'Edit up to 16 ordered references with a funded imageContext. Put the target first for a PNG mask or markup. See image_catalog for model support. Use image_plan to continue a saved result.',
        inputSchema: zodToJsonSchema(img2ImgSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'image_access', title: 'Check OpenAI image model visibility', annotations: { readOnlyHint: true, openWorldHint: true },
        description: 'Check model visibility with the configured OpenAI project. This diagnostic sends no image and cannot verify specific options.',
        inputSchema: zodToJsonSchema(accessQuery, { $refStrategy: 'none' }),
    },
    {
        name: 'image_files', title: 'Manage scoped OpenAI image references',
        annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: true, idempotentHint: false },
        description: 'Register a verified existing vision file or upload a local source. Read local metadata by fileId. ⚠️ HITL approval is required for upload, registration and deletion. Only owned files may be deleted.',
        inputSchema: zodToJsonSchema(fileQuery, { $refStrategy: 'none' }),
    },
    {
        name: 'image_batch', title: 'Manage an OpenAI image batch',
        annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: true, idempotentHint: false },
        description: 'Plan independent image_plan IDs, then submit one funded batch by batchKey. Read locally or refresh results without resubmitting. ⚠️ HITL approval is required to cancel work or abandon an orphaned upload.',
        inputSchema: zodToJsonSchema(batchQuery, { $refStrategy: 'none' }),
    },
    {
        name: 'image_local_generate',
        title: 'Image generation (local · Z-Image — explicit local choice)',
        annotations: HINT.generateLocal,
        description: 'Generate a text-only image locally with Z-Image Turbo via mflux. Requires the mflux executable and downloaded model weights; first use may download weights. No per-call API bill. This adapter does not expose upstream img2img or LoRA. Use the saved engine; never automatically substitute gpt_image_text2img after failure. Korean text quality requires inspection. Returns a local PNG path and requested generation settings. Use imageContext for configured production.',
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Image generation prompt (max 32,000 characters). English prompts recommended; do not ask for text in the image.',
                    maxLength: 32000,
                },
                width: {
                    type: 'number',
                    description: `Image width in pixels (default: 1024). ${MIN_ZIMAGE_DIMENSION}–${MAX_ZIMAGE_DIMENSION}, multiple of ${ZIMAGE_DIMENSION_STEP}. For 9:16 portrait use 1088×1920, not 1080×1920.`,
                    minimum: MIN_ZIMAGE_DIMENSION,
                    maximum: MAX_ZIMAGE_DIMENSION,
                    default: 1024,
                },
                height: {
                    type: 'number',
                    description: `Image height in pixels (default: 1024). Same constraints as width. Generation time scales with width×height — 9:16 full size takes ~4x a 1024² render.`,
                    minimum: MIN_ZIMAGE_DIMENSION,
                    maximum: MAX_ZIMAGE_DIMENSION,
                    default: 1024,
                },
                steps: {
                    type: 'number',
                    description: `Diffusion steps (default: ${DEFAULT_ZIMAGE_STEPS} — the model card's recommended setting; 9 steps = 8 DiT forwards). More steps rarely help this turbo-distilled model.`,
                    minimum: 1,
                    maximum: 50,
                    default: DEFAULT_ZIMAGE_STEPS,
                },
                seed: {
                    type: 'number',
                    description: 'Random seed for reproducible output. Omit for a random seed. Re-run the same prompt+seed+size to get the identical image.',
                    minimum: 0,
                },
                quantize: {
                    type: 'number',
                    description: `Weight quantization bits (default: ${DEFAULT_ZIMAGE_QUANTIZE}). 8 is the measured baseline; 4 halves memory with a small quality cost.`,
                    enum: [...ZIMAGE_QUANTIZE_OPTIONS],
                    default: DEFAULT_ZIMAGE_QUANTIZE,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the image file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the image file (default: zimage_<timestamp>.png)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'ideogram_local_generate',
        title: 'Image generation (local · Ideogram 4.6 Dev)',
        annotations: HINT.generateLocal,
        description: `Generate a PNG on this Mac with the Ideogram 4.6 Dev open weights (MLX through mflux). Defaults to ${IDEOGRAM_TEXT_STEPS} steps; Ideogram's preset is ${IDEOGRAM_COMPOSE_STEPS}, 8 suits prompt drafts. Prompts over 2,048 tokens are refused. Requires ~/.config/social-flow/ideogram46.json (python, model) and about 35 GB of free memory. No per-call bill; the weights are licensed for non-commercial use or businesses under US$1M revenue. Use GPT Image 2 for readable text. Use imageContext for configured production.`,
        inputSchema: zodToJsonSchema(ideogramGenerateSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'ideogram_local_edit',
        title: 'Image edit (local · Ideogram 4.6 Dev)',
        annotations: HINT.generateLocal,
        description: `Edit imagePath on this Mac with Ideogram 4.6 Dev, with optional ordered refImagePaths (up to 10 pictures in all). Without width and height the output keeps the first picture's size. One source defaults to ${IDEOGRAM_EDIT_STEPS} steps with snapback, which restores the pixels the edit did not change; extra references default to ${IDEOGRAM_COMPOSE_STEPS} steps without snapback. For a whole-picture change from one source pass steps ${IDEOGRAM_COMPOSE_STEPS} and snapback false. Same configuration, memory and licence as ideogram_local_generate.`,
        inputSchema: zodToJsonSchema(ideogramEditSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'mlx_image_generate',
        title: 'Image generation (local · MLX Core)',
        annotations: HINT.generateLocal,
        description: 'Generate a local image or a supported strength-based variation through a running MLX Core / mlx-serve. No vendor bill; this plugin never launches the app. Model IDs come from the installed server. Known family capabilities are checked; Mage uses mlx_image_edit instead of variation. transparent is available only for Qwen-Image-2.1 and compatible server versions. Saved engine choice wins; gpt_image_text2img is a separate paid adapter. Returns a path and measured output dimensions. Use imageContext for configured production.',
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Image generation prompt (max 32,000 characters). English recommended; do not ask for Korean text in the image.',
                    maxLength: 32000,
                },
                model: {
                    type: 'string',
                    description: 'mlx-serve model id from GET /v1/models. Omit to pick the first ready model that advertises capability "image". This plugin does not download weights.',
                },
                width: {
                    type: 'number',
                    description: `Width in pixels (default: ${DEFAULT_MLX_IMAGE_SIZE}). ${MIN_MLX_IMAGE_DIMENSION}–${MAX_MLX_IMAGE_DIMENSION}, multiple of ${MLX_IMAGE_DIMENSION_STEP}. FLUX.2-klein is fixed at 1024×1024 — pick a Krea/Mage-Flow model for other sizes. For 9:16 use 1088×1920, not 1080×1920.`,
                    minimum: MIN_MLX_IMAGE_DIMENSION,
                    maximum: MAX_MLX_IMAGE_DIMENSION,
                    default: DEFAULT_MLX_IMAGE_SIZE,
                },
                height: {
                    type: 'number',
                    description: `Height in pixels (default: ${DEFAULT_MLX_IMAGE_SIZE}). Same constraints as width.`,
                    minimum: MIN_MLX_IMAGE_DIMENSION,
                    maximum: MAX_MLX_IMAGE_DIMENSION,
                    default: DEFAULT_MLX_IMAGE_SIZE,
                },
                steps: {
                    type: 'number',
                    description: 'Diffusion steps 1–50. Omit to use the loaded model\'s default.',
                    minimum: 1,
                    maximum: 50,
                },
                seed: {
                    type: 'number',
                    description: 'Random seed. Omit for a random seed.',
                    minimum: 0,
                },
                imagePath: {
                    type: 'string',
                    description: 'Optional source image for img2img. Absolute path; sent as base64. Pair with strength.',
                },
                strength: {
                    type: 'number',
                    description: 'img2img denoise strength 0–1. Only used when imagePath is set.',
                    minimum: 0,
                    maximum: 1,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the image (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the image (default: mlx_image_<timestamp>.png)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'mlx_image_edit',
        title: 'Image edit (local · MLX Core)',
        annotations: HINT.generateLocal,
        description: 'Edit a local source image through MLX Core / mlx-serve, using JSON mode:edit. Select an identified FLUX.2-klein, Mage-Flow Edit or Qwen-Image-2.1 pack, or select MiniMax-H3-Image. Qwen and H3 Image accept 9 additional references, other known packs 3. Krea supports variations through mlx_image_generate, not this editing contract. No vendor bill; no automatic app launch or gpt_image_img2img fallback. Returns saved PNG and actual output dimensions; requested size may be a pixel budget. Use imageContext for configured production.',
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Edit instruction (max 32,000 characters)',
                    maxLength: 32000,
                },
                imagePath: {
                    type: 'string',
                    description: 'Absolute path to the source image to edit. Required.',
                },
                refImagePaths: {
                    type: 'array',
                    items: { type: 'string' },
                    description: `Optional extra reference images (max ${MAX_MLX_IMAGE_REFS}). Absolute paths.`,
                    maxItems: MAX_MLX_IMAGE_REFS,
                },
                model: {
                    type: 'string',
                    description: 'mlx-serve model id. Omit to pick a ready image model.',
                },
                width: {
                    type: 'number',
                    description: `Output width. ${MIN_MLX_IMAGE_DIMENSION}–${MAX_MLX_IMAGE_DIMENSION}, multiple of ${MLX_IMAGE_DIMENSION_STEP}. Omit to keep the source size.`,
                    minimum: MIN_MLX_IMAGE_DIMENSION,
                    maximum: MAX_MLX_IMAGE_DIMENSION,
                },
                height: {
                    type: 'number',
                    description: 'Output height. Same constraints as width. Send both width and height, or neither.',
                    minimum: MIN_MLX_IMAGE_DIMENSION,
                    maximum: MAX_MLX_IMAGE_DIMENSION,
                },
                steps: {
                    type: 'number',
                    description: 'Diffusion steps 1–50. Omit for the model default.',
                    minimum: 1,
                    maximum: 50,
                },
                seed: {
                    type: 'number',
                    description: 'Random seed. Omit for a random seed.',
                    minimum: 0,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the image (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the image (default: mlx_edit_<timestamp>.png)',
                },
            },
            required: ['prompt', 'imagePath'],
        },
    },
    // ── Video generation (ASTRA video API — self-hosted LTX-2.5) ──────────────
    // The only lane that is ours: no per-call bill, no vendor policy, weights on our box.
    // It renders one job at a time, so it is the batch lane, not the interactive one.
    // Which engine when: skills/produce/references/video-model-selection.md.
    {
        name: 'astra_text2video',
        title: 'ASTRA video generation (text → video)',
        annotations: HINT.generate,
        description: `Generate a video from a text prompt on the self-hosted ASTRA video API (LTX-2.5).

Use when the shot is not time-critical and you would rather not spend vendor money: this server is ours, so a call costs wall clock instead of dollars, and no vendor content policy applies. It is also the only lane with an adapter (lora) for cinemagraph and slow-motion looks.
Do NOT use when someone is waiting: the box renders ONE job at a time and yours queues behind whatever else is running. A measured 121-frame 1536x1024 render takes about 66s (tier "default"), 169s ("guided"), 121s ("fast") — plus the queue.
tier picks the pipeline and also which arguments exist: lora only on "default", negativePrompt, numInferenceSteps and guidance only on "guided"/"fast"/"hq". "hq" is the two-stage high-quality pipeline (quality unmeasured). "fast" means a draft that is faster than "guided"; it is not faster than the default pipeline. Passing one to the wrong tier is refused before the call.
Length is frames, not seconds: numFrames must be 8k+1, minimum 25. Mode ceilings: ${ASTRA_FRAME_LIMITS_DESCRIPTION} 121 = about 5.0s at 24fps, the server default. Give autoDuration instead to let the server choose at most 121 frames; the rounded range must contain an 8k+1 value. numFrames and autoDuration are mutually exclusive.
${ASTRA_LIMITS_LINE}
Every clip comes back with a generated AAC audio track (48kHz stereo, measured). Set generateAudio: false when the episode lays its own narration or BGM over the clip — the server strips the sound after generation (same render time).

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, and the request the server recorded.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What the clip shows — subject, movement, environment, camera. English recommended. 1-2000 characters.',
                },
                tier: {
                    type: 'string',
                    description: 'Pipeline — pick by what the shot needs. "default" (generate, ~66s for 121 frames): the fastest and the usual choice; the only tier taking lora. "guided" (~169s): slower, and the tier to use when the picture must follow a detailed prompt or avoid something (negativePrompt), or when you need numInferenceSteps or guidance. "fast" (guided_fast, ~121s): a 768x512 draft of guided on a 32-pixel grid — faster than guided but not faster than default; use it to preview a guided prompt. "hq" (guided_hq): the two-stage high-quality pipeline for a hero shot where render time does not matter; quality unmeasured.',
                    enum: ['default', 'guided', 'fast', 'hq'],
                    default: 'default',
                },
                numFrames: astraNumFramesProperty('generate'),
                autoDuration: ASTRA_AUTO_DURATION_PROPERTY,
                width: ASTRA_WIDTH_PROPERTY,
                height: ASTRA_HEIGHT_PROPERTY,
                frameRate: ASTRA_FRAME_RATE_PROPERTY,
                seed: ASTRA_SEED_PROPERTY,
                duration: ASTRA_DURATION_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                hdr: ASTRA_HDR_PROPERTY,
                lora: ASTRA_LORA_PROPERTY,
                negativePrompt: ASTRA_NEGATIVE_PROMPT_PROPERTY,
                numInferenceSteps: ASTRA_STEPS_PROPERTY,
                guidance: ASTRA_GUIDANCE_PROPERTY,
                numGeneratedKeyframes: ASTRA_GENERATED_KEYFRAMES_PROPERTY,
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt'],
        },
    },
    {
        name: 'astra_img2video',
        title: 'ASTRA video generation (image → video)',
        annotations: HINT.generate,
        description: `Animate a still, or interpolate between a first and a last still, on the self-hosted ASTRA video API.

Use when a generated background or photo has to move and nobody is waiting on it — same trade as astra_text2video: free, ours, one job at a time. Give firstFramePath alone to animate from that frame, or add lastFramePath and the clip lands on it. The tool uploads the files itself; pass local paths, not ids.
Do NOT use for more than two stills — that is astra_keyframe_video, which pins each image to a frame index.
tier accepts default, guided, fast and hq. Fast generates in one stage on a 32-pixel grid. Guided and hq use a 64-pixel grid and default to 1536x1024. Only default accepts lora. Guided, fast and hq accept negativePrompt, numInferenceSteps and guidance. Passing one to the wrong tier is refused before the call.
The last frame is pinned to numFrames-1, so a 121-frame clip ends on frame 120. autoDuration lets the server choose at most 121 frames from a first still alone; it is refused with lastFramePath or numFrames. png, jpg and jpeg are accepted, up to 32 MiB each.
Warning: image-conditioned generate (width 1280, measured at heights 704/768) failure frames: {121,129,137}; guided (width 1280, measured at height 704) failure frames: {121}. Guided 129/137 succeeded at 1280x704 in server probes (the only guided size probed). Guided and hq sizes follow the server grid and pixel ceiling; unmeasured sizes are not quality guarantees. Within current client limits use generate 113/145 (measured at 1280x704); generate 1536x704 and 1536x1024 at 121 frames also succeeded. Text-only 1280x704 at 121 frames succeeded. An upstream defect is a hypothesis, not a confirmed cause. The server owns the failure-band acceptance gate; this warning adds no client-side block.
${ASTRA_LIMITS_LINE}
Every clip comes back with a generated AAC audio track (48kHz stereo, measured). Set generateAudio: false when the episode lays its own narration or BGM over the clip — the server strips the sound after generation (same render time).

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, and the request the server recorded.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What happens between the frames — movement, camera, mood. English recommended. 1-2000 characters.',
                },
                tier: {
                    type: 'string', enum: ['default', 'guided', 'fast', 'hq'], default: 'default',
                    description: 'Use fast for native single-stage image conditioning on a 32-pixel grid. Default, guided and hq use a 64-pixel grid.',
                },
                firstFramePath: {
                    type: 'string',
                    description: 'Local path to the still the clip starts from (.png/.jpg/.jpeg, at most 32 MiB). Uploaded automatically.',
                },
                lastFramePath: {
                    type: 'string',
                    description: 'Optional local path to the still the clip ends on. Pinned to the last frame; omit to animate freely from the first.',
                },
                strength: {
                    type: 'number',
                    description: 'How strictly the generated frames must match the supplied stills, 0.0-1.0 (default: 1.0 — hold the image exactly).',
                },
                numFrames: astraNumFramesProperty('generate'),
                autoDuration: ASTRA_AUTO_DURATION_PROPERTY,
                width: ASTRA_WIDTH_PROPERTY,
                height: ASTRA_HEIGHT_PROPERTY,
                frameRate: ASTRA_FRAME_RATE_PROPERTY,
                seed: ASTRA_SEED_PROPERTY,
                duration: ASTRA_DURATION_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                lora: ASTRA_LORA_PROPERTY,
                negativePrompt: ASTRA_NEGATIVE_PROMPT_PROPERTY,
                numInferenceSteps: ASTRA_STEPS_PROPERTY,
                guidance: ASTRA_GUIDANCE_PROPERTY,
                numGeneratedKeyframes: ASTRA_GENERATED_KEYFRAMES_PROPERTY,
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt', 'firstFramePath'],
        },
    },
    {
        name: 'astra_keyframe_video',
        title: 'ASTRA video generation (keyframes → video)',
        annotations: HINT.generate,
        description: `Render a clip that passes through 2-8 supplied stills at frame indices you choose (ASTRA video API, mode keyframe).

Use when the shot has to hit specific compositions in a specific order — a storyboard row rendered as one continuous move rather than three cuts. Each image names its own frameIdx, so the pacing between beats is yours.
Do NOT use for one or two stills (astra_img2video is simpler) or when the clip is driven by sound (astra_audio2video).
frameIdx is 0-based and must be inside the clip: a 121-frame render accepts 0-120. This mode has no length-guessing and no adapters — autoDuration, numGeneratedKeyframes and lora do not exist here and are refused before the call. A measured 121-frame render took about 184s plus queue.
${ASTRA_LIMITS_LINE}
Every clip comes back with a generated AAC audio track (48kHz stereo, measured). Set generateAudio: false when the episode lays its own narration or BGM over the clip — the server strips the sound after generation (same render time).

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, and the request the server recorded.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What the move between the keyframes looks like. English recommended. 1-2000 characters.',
                },
                images: {
                    type: 'array',
                    description: 'The 2-8 stills the clip must pass through, each pinned to a frame index. Uploaded automatically.',
                    minItems: 2,
                    maxItems: 8,
                    items: {
                        type: 'object',
                        description: 'One keyframe: the local image and the frame it lands on.',
                        properties: {
                            imagePath: {
                                type: 'string',
                                description: 'Local path to the still (.png/.jpg/.jpeg, at most 32 MiB).',
                            },
                            frameIdx: {
                                type: 'integer',
                                description: 'Frame this still lands on, 0-based. Must be 0..numFrames-1 (0-120 for the default 121 frames).',
                            },
                            strength: {
                                type: 'number',
                                description: 'How strictly this frame must match the still, 0.0-1.0 (default: 1.0).',
                            },
                            crf: {
                                type: 'integer',
                                description: 'Per-image encode quality passed through to the pipeline, 0-51 (default: 18). Lower is higher quality.',
                            },
                        },
                        required: ['imagePath', 'frameIdx'],
                    },
                },
                numFrames: astraNumFramesProperty('keyframe'),
                width: ASTRA_WIDTH_PROPERTY,
                height: ASTRA_HEIGHT_PROPERTY,
                frameRate: ASTRA_FRAME_RATE_PROPERTY,
                seed: ASTRA_SEED_PROPERTY,
                duration: ASTRA_DURATION_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                negativePrompt: ASTRA_NEGATIVE_PROMPT_PROPERTY,
                numInferenceSteps: ASTRA_STEPS_PROPERTY,
                guidance: ASTRA_GUIDANCE_PROPERTY,
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt', 'images'],
        },
    },
    {
        name: 'astra_audio2video',
        title: 'ASTRA video generation (audio → video)',
        annotations: HINT.generate,
        description: `Render a clip driven by an existing audio track on the self-hosted ASTRA video API (mode audio2video).

Use when the picture has to follow a sound you already have — a narration take, a music bed, a recorded effect — instead of the picture being cut to it afterwards. Provide exactly one of audioPath (local .wav/.mp3) or audioUploadId (reuse an existing upload without uploading again). Reused ids have unknown expiry/duration locally, so the server checks them. Optionally give imagePath to pin one portrait to frame 0.
Do NOT use to add sound to a finished clip: this generates new picture from the audio, it does not mux. The rendered video carries the supplied WAV re-encoded as AAC (48kHz stereo): a measured upload-to-output 100ms RMS Pearson correlation was 0.99997 at zero lag. Input audio must have two channels: mono fails in the engine's audio encoder, so the server refuses it at upload (re-encode with ffmpeg -ac 2). The audio after audioStartTime must also cover the video: a WAV more than 0.08s shorter than numFrames/frameRate (121 frames when omitted) dies on a latent shape mismatch, so it is refused after upload and before the job with the length to fix — or pass audioMaxDuration to follow the audio.
Choose either numFrames or audioMaxDuration, never both. numFrames fixes the clip length. audioMaxDuration uses the shorter of that value and the audio remaining after audioStartTime, floors seconds × frameRate, then rounds down to 8k+1; more than ${ASTRA_VIDEO_FRAME_LIMITS.audio2video} frames is refused when upload duration is known. audioStartTime must be before the uploaded audio ends. With neither length field, the client explicitly sends 121 frames (about 5.04s at 24fps) for compatibility: an 8.000s WAV produced 5.041s of audio. Set numFrames or audioMaxDuration to request a longer span; audioMaxDuration=8.0 at 24fps rounds down to 185 frames (about 7.708s), so grid rounding can still trim the tail. A measured 121-frame render took about 170s plus queue.
Set expectLipSync:true when every spoken line in the audio belongs to a visible speaker (on_screen). LTX 2.5 sometimes ignores the voice, so after each render ffmpeg compares the picture's motion with the speech loudness; when no region moves with the speech, the same audio, image and prompt render again with a new seed, up to maxAttempts (default 2, each a full render). It never fails the call: the best clip is returned with its findings, and every attempt's seed and measurement are written into its .astra-job.json. It also reports speech cut off by the frame count and a clip audio track that differs from the supplied WAV; another seed fixes neither, so those are reported, not retried. It does not judge phoneme-level lip sync, which visible person spoke, or voice identity, and in medium or wide shots the mouth is too small to measure reliably. Calibrated 2026-10-17 on five real close-ups whose mouths stayed closed (margins −0.23 to −0.08, threshold 0.1); no real clip that followed the voice was available, and a new seed rarely fixed a refusal, so a second failure points at the opening image, prompt or strength. Leave it off for music, effects or off-screen voice.
${ASTRA_LIMITS_LINE}

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, the request the server recorded and, with expectLipSync, each attempt's speech sync result.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What the text-free picture shows while the supplied audio plays. Use speech_manage plan_video.videoPrompt; describe action without quoting the spoken dialogue. Explicitly exclude subtitles, captions and typography. English recommended. 1-2000 characters.',
                },
                audioPath: {
                    type: 'string',
                    description: 'Local path to the driving audio (.wav or .mp3, at most 32 MiB). Stereo (2-channel) input required. Mono is refused at upload (it fails in the engine audio encoder); an id uploaded before 2026-10-17 15:00Z can still be mono and fail during generation. Uploaded automatically.',
                },
                audioUploadId: {
                    type: 'string', minLength: 1,
                    description: 'Existing audio upload id, mutually exclusive with audioPath. Stereo (2-channel) input required. Mono is refused at upload (it fails in the engine audio encoder); an id uploaded before 2026-10-17 15:00Z can still be mono and fail during generation. No upload or local source-duration check. Server rejects expired ids.',
                },
                imagePath: {
                    type: 'string', minLength: 1,
                    description: 'Optional local portrait (.png/.jpg/.jpeg, at most 32 MiB), pinned to frame 0.',
                },
                strength: {
                    type: 'number', minimum: 0, maximum: 1, default: 0.9,
                    description: 'Portrait conditioning strength, 0.0-1.0 (default: 0.9); ignored without imagePath. Earlier dialogue probes: 0.9 accompanied mouth movement and 0.7 accompanied a changed person, but prompts also differed. A later fixed-prompt 19.2 pair is an observation, not proof of improved identity or lip-sync at 0.9. 1.0 is unmeasured on cuts with a clearly detailed, unobscured mouth close-up in the conditioning image; neither local dialogue source (19.2 or 25.3) meets that condition.',
                },
                audioStartTime: {
                    type: 'number',
                    description: 'Seconds into the track to start reading from (default: 0). Must be less than the uploaded audio duration.',
                },
                audioMaxDuration: {
                    type: 'number',
                    description: `Maximum seconds to use after audioStartTime. Mutually exclusive with numFrames. With a fresh upload, the shorter of this and remaining audio must produce at most ${ASTRA_VIDEO_FRAME_LIMITS.audio2video} frames on the 8k+1 grid. Reused ids defer duration checks to the server. At 24fps, 8 seconds selects 185 frames (about 7.71s). If duration, numFrames and audioMaxDuration are omitted, the client explicitly sends 121 frames (about 5.04s). Server metadata disagrees about omission; use an explicit length.`,
                },
                numFrames: astraNumFramesProperty('audio2video'),
                width: ASTRA_WIDTH_PROPERTY,
                height: ASTRA_HEIGHT_PROPERTY,
                frameRate: ASTRA_FRAME_RATE_PROPERTY,
                seed: ASTRA_SEED_PROPERTY,
                duration: ASTRA_DURATION_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                hdr: ASTRA_HDR_PROPERTY,
                negativePrompt: ASTRA_NEGATIVE_PROMPT_PROPERTY,
                numInferenceSteps: ASTRA_STEPS_PROPERTY,
                guidance: ASTRA_GUIDANCE_PROPERTY,
                expectLipSync: {
                    type: 'boolean', default: false,
                    description: 'true when every spoken line in the audio is said by a visible person. Checks that the picture moves with the speech after each render and re-renders with a new seed when it does not. Off for music, effects or off-screen voice.',
                },
                maxAttempts: {
                    type: 'integer', minimum: 1, maximum: 3, default: 2,
                    description: 'expectLipSync only: total renders including the first (default 2). Each one is a full render (~170s plus queue) on the one-at-a-time ASTRA box.',
                },
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt'],
            oneOf: [{ required: ['audioPath'] }, { required: ['audioUploadId'] }],
        },
    },
    {
        name: 'astra_ic_lora',
        title: 'ASTRA video generation (IC-LoRA reference → video)',
        annotations: HINT.generate,
        description: `Render a clip conditioned on one reference still or clip through an IC-LoRA adapter on the self-hosted ASTRA video API.

Use when an existing picture has to be transformed rather than invented: "ingredients" builds a new clip from the reference's subject; "clean-plate", "colorization", "day-to-night", "deblur", "decompression" and "water-simulation" rework the reference clip; "pixel-upscaler-x2" upscales it (request an output twice the reference size yourself). The server picks the adapter weights from its own catalog — there is no path argument. The tool uploads the reference and the optional mask itself; pass local paths.
Do NOT use to animate a still from frame 0 (astra_img2video) or to re-roll a span of a clip (astra_video_retake).
Status: adapter "ingredients" without conditioningMask and skipStage2 runs as the server's existing ingredients mode. Every other adapter runs as mode ic_lora; conditioningMask and skipStage2 are live since the 2026-10-17 server change. Recommended strengths per adapter are unmeasured.
A reference clip of 2 or more frames above ${ASTRA_VIDEO_MAX_REFERENCE_PIXELS} pixels is refused after upload and before the job, as the server does. skipStage2 skips the second stage, so the output is half resolution. Length: numFrames 8k+1, ${ASTRA_VIDEO_MIN_FRAMES}-${ASTRA_VIDEO_FRAME_LIMITS.ic_lora} (the server ceiling; long references are not generation-tested); there is no autoDuration.
${ASTRA_LIMITS_LINE}

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, and the request the server recorded.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What the output clip shows. English recommended. 1-2000 characters.',
                },
                adapter: {
                    type: 'string',
                    enum: [...ASTRA_VIDEO_IC_LORA_ADAPTERS],
                    description: 'What to do with the reference. "ingredients": generate a NEW clip conditioned on a reference sheet — one composite image laying out the characters, objects and look to use (runs today as the ingredients mode). "clean-plate": remove people, pedestrians and vehicles from a reference clip and rebuild the empty background (VFX plate). "colorization": restore natural colour to grayscale, monochrome or desaturated video. "day-to-night": re-render a daytime clip as the same shot at night. "deblur": remove blur from a reference clip. "decompression": remove compression artefacts from low-bit-rate or heavily compressed video. "water-simulation": add water to a clip — rivers, surf, rain, waterfalls, floods, splashes. "pixel-upscaler-x2": creatively upscale a low-resolution clip 2x — request width/height twice the reference size. Every adapter except ingredients runs as mode ic_lora; per-adapter quality and strengths are unmeasured.',
                },
                referencePath: {
                    type: 'string',
                    description: 'Local reference still or clip (.png/.jpg/.jpeg up to 32 MiB, .mp4 up to 100 MiB). Uploaded automatically.',
                },
                referenceStrength: {
                    type: 'number', minimum: 0, maximum: 1,
                    description: 'Reference conditioning strength, 0.0-1.0 (server default: 1.0).',
                },
                conditioningMaskPath: {
                    type: 'string',
                    description: 'Optional local black-and-white .mp4 attention mask over the reference. Uploaded automatically. It must feed as many frames as the reference (a still reference takes a 1-frame mask), and that count, after numFrames caps both, must be 1 or 8k+1 — otherwise it is refused before the job.',
                },
                conditioningMaskStrength: {
                    type: 'number', minimum: 0, maximum: 1,
                    description: 'Mask strength, 0.0-1.0. Requires conditioningMaskPath.',
                },
                skipStage2: {
                    type: 'boolean',
                    description: 'Skip the second (upscaling) stage: faster, half-resolution output. Default false.',
                },
                numFrames: astraNumFramesProperty('ic_lora'),
                width: ASTRA_WIDTH_PROPERTY,
                height: ASTRA_HEIGHT_PROPERTY,
                frameRate: ASTRA_FRAME_RATE_PROPERTY,
                seed: ASTRA_SEED_PROPERTY,
                duration: ASTRA_DURATION_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt', 'adapter', 'referencePath'],
        },
    },
    {
        name: 'astra_video_upscale',
        title: 'ASTRA video 2x upscale (pixel-upscaler-x2)',
        annotations: HINT.generate,
        description: `Double an existing clip's resolution with the LTX pixel-upscaler-x2 IC-LoRA on the self-hosted ASTRA video API. Use only when the user asks to upscale a clip; the final canvas scale stays the default for a 720p or smaller source.

The tool measures the clip and sends exactly twice its width and height, its frame rate and the largest 8k+1 frame count that fits (trailing frames beyond it are dropped and reported). The source sides must be multiples of 32 and the doubled frame at most ${ASTRA_VIDEO_MAX_REFERENCE_PIXELS} pixels: 512x896 or 896x512 fits, a 720p clip does not. The source soundtrack is copied back onto the result.
This is a generative re-render, not a scaler. Measured 2026-10-30: with the shot's own description the scene held, but the face, mouth shapes and a prop colour drifted; a bare "upscale" prompt invented content. Inspect identity, lip sync and props against the source before using the result. Not reviewed by the tool.
${ASTRA_LIMITS_LINE}

Returns: the saved .mp4 path, the job id, source size and frame count, dropped frames and the audio handling.`,
        inputSchema: {
            type: 'object',
            properties: {
                sourceVideoPath: { type: 'string', description: 'Local source clip (.mp4 up to 100 MiB). Uploaded automatically; never overwritten.' },
                prompt: { type: 'string', description: 'What the clip shows: subject, action, setting and light, as in the shot plan. Required; a one-word prompt invents content. 1-2000 characters.' },
                referenceStrength: { type: 'number', minimum: 0, maximum: 1, description: 'Reference conditioning strength, 0.0-1.0 (server default: 1.0).' },
                seed: ASTRA_SEED_PROPERTY,
                outputPath: { type: 'string', description: 'Output directory (default: the source clip\'s directory).' },
                filename: { type: 'string', description: 'Bare .mp4 filename (default: <source name>-x2.mp4).' },
            },
            required: ['sourceVideoPath', 'prompt'],
        },
    },
    {
        name: 'astra_video_retake',
        title: 'ASTRA video retake (re-roll a span)',
        annotations: HINT.generate,
        description: `Re-generate one time span of an existing clip and keep the rest (ASTRA video API, mode retake).

Use when a cut is right except for a stretch in the middle — a gesture that lands wrong, a background that wobbles for a second — and re-rolling the whole shot would lose the framing you already liked. Name the span in seconds with startTime and endTime; the tool uploads the source mp4 itself.
Do NOT use to make a clip longer or to change its size: the output inherits the source exactly, and this mode has no width, height, frameRate or numFrames argument at all.
The SOURCE has to be on the grid already — 8k+1 frames, both sides a multiple of 32 — or the server refuses at acceptance. A clip this API produced always qualifies. A measured retake took about 80s plus queue.
The tool checks the upload response before submission: endTime must not pass source frames/fps, so an invalid source or span does not consume a queue slot.
${ASTRA_LIMITS_LINE}
Every clip comes back with a generated AAC audio track (48kHz stereo, measured). Set generateAudio: false when the episode lays its own narration or BGM over the clip — the server strips the sound after generation (same render time).

Returns: a text block with the saved .mp4 path, the job id, elapsed seconds, and the request the server recorded.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'What should happen in the re-rolled span. English recommended. 1-2000 characters.',
                },
                sourceVideoPath: {
                    type: 'string',
                    description: 'Local path to the clip being retaken (.mp4, at most 100 MiB). Must be 8k+1 frames with both sides a multiple of 32.',
                },
                startTime: {
                    type: 'number',
                    description: 'Where the re-rolled span begins, in seconds from the start of the clip.',
                },
                endTime: {
                    type: 'number',
                    description: 'Where the re-rolled span ends, in seconds. Must be greater than startTime and no later than the uploaded source duration.',
                },
                seed: ASTRA_SEED_PROPERTY,
                generateAudio: ASTRA_GENERATE_AUDIO_PROPERTY,
                outputPath: ASTRA_OUTPUT_PATH_PROPERTY,
                filename: ASTRA_FILENAME_PROPERTY,
            },
            required: ['prompt', 'sourceVideoPath', 'startTime', 'endTime'],
        },
    },
    {
        name: 'astra_video_capabilities',
        title: 'ASTRA video capabilities (live limits)',
        annotations: HINT.read,
        description: `Read the live ASTRA video server's own capability report (GET /v1/models): for each mode the fields it accepts, frame and pixel ceilings, blocked width/frame combinations, the lora and IC-LoRA catalogs, and the rate limits — the values that process actually enforces right now.

Use before an unusual request (a new adapter, guidance, hq, a large size, a long clip) when you are unsure the server accepts it: the tool descriptions were written for the 2026-10-17 server, and a later server change can differ from them. A field missing from a mode in this report is refused with a 400.
Do NOT call it before every render — the ordinary arguments are already checked locally, and the server rate-limits queries per minute.

Returns: the server's JSON report verbatim. No arguments.`,
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
        name: 'astra_video_list_uploads',
        title: 'ASTRA video upload list',
        annotations: HINT.read,
        description: 'List uploads owned by the configured ASTRA_VIDEO key. No filters or pagination arguments. Uploads expire after 24 hours; the key has a 200-file storage ceiling (live 2026-10-18 contract). Not in the six official OpenAPI routes. Requires server GET /v1/uploads support; an unavailable endpoint or invalid response is an error, never an empty list. Server support and response contract still require live verification.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
        name: 'astra_video_delete_upload',
        title: 'Delete an ASTRA video upload',
        annotations: HINT.moderate,
        description: '⚠️ Destructive: never call without user approval for the selected upload (HITL). Permanently delete one upload owned by the configured ASTRA_VIDEO key. List uploads first and choose the exact uploadId; do not delete inputs still needed by queued/running jobs or planned reuse. Not in the six official OpenAPI routes. Requires server DELETE /v1/uploads/<id> support. An unavailable endpoint or unconfirmed response is an error, never a successful deletion. Server support and response contract still require live verification.',
        inputSchema: {
            type: 'object',
            properties: { uploadId: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$', description: 'Exact upload identifier from the list; not a URL or local path.' } },
            required: ['uploadId'],
            additionalProperties: false,
        },
    },
    // ── Video generation (ByteDance Seedance 2.x — BytePlus ModelArk) ─────────
    // The source of truth for which engine to use when is
    // skills/produce/references/video-model-selection.md.
    {
        name: 'modelark_portrait_register', title: 'Register a character portrait in ModelArk',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        description: 'Register or reuse a character sheet image in the BytePlus private portrait library before Seedance video generation. Supply the absolute identity.md path and sheet panel. On first registration choose AIGC for an original virtual character or LivenessFace with the consent-verified group ID for a real person. This tool hosts the image for ingestion, writes the receipt into the sheet, and returns an active asset ID and URI. A pending or failed review stops generation. Use video_plan for the subsequent video.',
        inputSchema: { type: 'object', additionalProperties: false, required: ['identityPath'], properties: {
                identityPath: { type: 'string', description: 'Absolute path to assets/characters/<id>/identity.md.' },
                panel: { type: 'string', description: 'Sheet panel key or image filename within the character folder. Defaults to face.' },
                groupType: { type: 'string', enum: ['AIGC', 'LivenessFace'], description: 'Original virtual portrait or a real person whose identity and consent have been verified.' },
                verifiedGroupId: { type: 'string', description: 'ModelArk group ID from the real person verification result. Used only for LivenessFace.' },
            } },
    },
    {
        name: 'seedance_text2video',
        title: 'Video generation (text → video, Seedance)',
        annotations: HINT.generate,
        description: `Generate a video from a text prompt using ByteDance Seedance (BytePlus ModelArk).

Use for a cut no character speaks in: any whole-second length from 4 to 30, a 21:9 or 4:3 frame, billed for the requested duration. Write the visual direction in English and quote dialogue in its original language.
Do NOT use for a cut where a character speaks — that needs the speaker's voice sample through seedance_reference (or astra_genai_msr). When a source visual already exists use seedance_img2video, and for subject consistency from photos use seedance_reference.
Model choice drives both price and limits; read the model parameter before overriding the default. Generation is asynchronous and typically takes 1-6 minutes.

Returns: a text block with the saved .mp4 file path, model, ratio, resolution, duration, and the billed completion token count.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Video description. Vendor formula: Subject + Movement + Environment + Camera movement + Aesthetic description + Sound. Write camera as a span, not a verb — "starting frame composition + movement + movement amplitude + ending frame composition" (combos the docs name: Hitchcock = dolly-in/out + zoom-out/in, bullet time = time slowdown + surround). Shot size follows the example word order, "Close-up of the man on the left". Do NOT write timecodes such as "0-3 seconds" — the vendor states precise-timing support is unstable and forcing it degrades the result; cut timing in the edit instead, and write an in-clip state change in words ("in under half a second"). Multi-cut in one call is supported via "Shot 1: ... Shot 2: ..." or "The shot cuts to ..." — open on the wide so the later cuts inherit one floor plan, time each cut by a dialogue or action beat, and give each its own shot size. There is no negativePrompt parameter on this engine: an unwanted element is designed out of the sentence, never forbidden in it, and what must hold goes into a closing positive-locks paragraph ("the lantern stays lit in every cut; only two people ever appear") — the one exception the vendor templates is the artifact classes (subtitles, on-frame text, logo, watermark, BGM), which may stay negative. Prompt body must be English on every model; only quoted dialogue uses the video\'s language.',
                },
                model: SEEDANCE_MODEL_PROPERTY,
                ratio: {
                    type: 'string',
                    description: 'Aspect ratio of the generated video (default: "16:9"). "adaptive" lets the model pick.',
                    enum: SEEDANCE_RATIO_VALUES,
                    default: '16:9',
                },
                resolution: SEEDANCE_RESOLUTION_PROPERTY,
                durationSeconds: SEEDANCE_DURATION_PROPERTY,
                generateAudio: SEEDANCE_AUDIO_PROPERTY,
                watermark: SEEDANCE_WATERMARK_PROPERTY,
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the generated video (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the generated video (default: video_<timestamp>.mp4)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'seedance_img2video',
        title: 'Video generation (image → video, Seedance)',
        annotations: HINT.generate,
        description: `Animate a still image into a video (first frame, or first+last frame interpolation) using ByteDance Seedance.

Use for a b-roll cut no character speaks in: animating an already-generated cover or point background PNG. The adaptive ratio follows the source image and is required on both 2.5 models. On 2.0 another ratio can crop the frame. Billing follows the requested duration, so ask for the length you will actually cut in.
For a human face, use the character sheet portrait linked to its active ModelArk asset and set realFaceInput:true.
Do NOT use for pure text-to-video (use seedance_text2video), for subject consistency across several photos, or for a cut where a character speaks (both use seedance_reference).

Returns: a text block with the saved .mp4 file path, source/last frame image paths, model, ratio, resolution, duration, and the billed completion token count.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Identity words stay, layout words go — the Seedance image lane is not motion-only. Reuse the source image prompt\'s identity words (who and what the subject is), drop the composition words (where things sit — the frame already holds that), add the motion, write camera as a span ("starting frame composition + movement + ending frame composition"), and CLOSE WITH A CONSISTENCY LOCK: "the subject stays exactly consistent with the input frame; appearance, proportions and materials hold; no unrelated elements appear". Re-describe the layout, facing or lighting and the model redesigns the scene. Do NOT write timecodes such as "0-3 seconds" (vendor: precise-timing support is unstable) — an in-clip state change goes in words ("in under half a second"), and the length lives in durationSeconds. English on every model; only quoted dialogue uses the video\'s language. There is no negativePrompt parameter on this engine: an unwanted element is designed out of the sentence and pinned by the lock, never forbidden in it — the one exception the vendor templates is the artifact classes (subtitles, on-frame text, logo, watermark, BGM), which may stay negative.',
                },
                realFaceInput: { type: 'boolean', description: 'Set true when the shot includes a portrait. Supply its character sheet image or a reviewed asset video URI. Ordinary props and headless fitting references keep their authored slots.' },
                sourceImagePath: {
                    type: 'string',
                    description: 'Absolute path to the first frame (starting) image file',
                },
                lastImagePath: {
                    type: 'string',
                    description: 'Optional: Absolute path to the last frame (ending) image file for a smooth interpolation.',
                },
                model: SEEDANCE_MODEL_PROPERTY,
                ratio: {
                    type: 'string',
                    description: 'Use adaptive to follow the source frame. Both 2.5 models require adaptive. On 2.0 another ratio can crop the image.',
                    enum: SEEDANCE_RATIO_VALUES,
                    default: 'adaptive',
                },
                resolution: SEEDANCE_RESOLUTION_PROPERTY,
                durationSeconds: SEEDANCE_DURATION_PROPERTY,
                generateAudio: SEEDANCE_AUDIO_PROPERTY,
                watermark: SEEDANCE_WATERMARK_PROPERTY,
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the generated video (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the generated video (default: video_<timestamp>.mp4)',
                },
            },
            required: ['prompt', 'sourceImagePath'],
        },
    },
    {
        name: 'seedance_reference',
        title: 'Video generation (reference images and voices, Seedance 2.x)',
        annotations: HINT.generate,
        description: `Generate a video that keeps subjects from reference images consistent, using Dreamina Seedance 2.x.

Use when a character, product, or garment must stay the same across the shot and you have several photos of it (캐릭터 일관성, 제품 영상), and for every Seedance cut where a character speaks: each speaker gets their image and voice sample, as MSR does on LTX. Standard 2.5 accepts up to 30 images, Flash 10, and both produce up to 30 seconds. The 2.0 series accepts up to 9 images and produces up to 15 seconds.
For a face-bearing reference, pass the matching character sheet panel. Its reviewed private ModelArk asset is used in the same image slot. Activation requires a qualifying balance, an AI Savings Plan or a resource pack with remaining quota.
References carry the artistic STYLE through along with the subject. That is the feature when you want a sketch or toon look transferred — this is the only style-transfer lane in the plugin — and a defect when you only wanted the layout: a storyboard frame passed here returns its drawing style, not its composition. For composition use seedance_img2video with sourceImagePath + lastImagePath.
Do NOT feed a three-view or multi-view character sheet. ByteDance's own docs advise against it twice: the model reads the separate angles as separate people, which worsens identity drift and produces duplicate characters in one frame. Send a headshot (face only, neutral expression, minimal shoulders and background) plus one full-body shot instead — the docs call those two sufficient. Order is weight: put the asset that must be matched most precisely first in the array.
Reference AUDIO gives a character a fixed voice. Pass the clip in referenceAudioPaths with generateAudio: true and bind it in the prompt the way the 2.5 guide does — "Images 1-2 are Character 1 and correspond to Audio 1; Image 3 is Character 2 and speaks with the voice of Audio 2" (@Image N and @Audio N are each list's own order). Both 2.5 models accept audio-only input. On 2.0 use up to three audio clips and include an image or video. A channel character's fixed voice sample lives at data/<channel>/assets/characters/<id>/voice.wav; video_plan binds it from the character's voiceReference.
Reference VIDEO uses explicitly supplied footage only. Name the first clip Video 1. Blender and storyboard preview movies stay local. ModelArk accepts public video URLs and asset:// library IDs. A local file is published for the life of the task — through MEDIA_UPLOAD_URL when set, else a cloudflared quick tunnel — and released afterwards. Input seconds are billed alongside output seconds at a lower per-token rate.

Returns: a text block with the saved .mp4 file path, reference image, video and audio lists, model, ratio, resolution, duration, and the billed completion token count.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Scene and subject interactions. The 2.x advanced formula: precise subject + action details + scene/environment + lighting & color tone + camera movement + visual style + image quality + constraints. For multi-cut, write a "Shot 1 / Shot 2 / Shot 3" storyboard and order each shot as camera movement -> subject action and expression -> position change -> audio; open on the wide so the later cuts inherit one floor plan, and time each cut by an action beat. Do NOT put timecodes on the shots — the vendor states precise-timing support is unstable (dreamina-seedance-2-5-260628 alone takes integer-second forms). Close with the constraints slot as a POSITIVE-LOCKS paragraph — what holds in every frame, said positively, with each reference given its scope ("@ocean_location controls water and sky only"; "the lantern stays lit in every cut") — because this engine has no negativePrompt parameter; the one exception the vendor templates is the artifact classes (subtitles, on-frame text, logo, watermark, BGM), which may stay negative. English on every model; only quoted dialogue uses the video\'s language (for audio-conditioned speech, use the supplied audio and omit literal dialogue quotes from the visual prompt). Unwanted subtitles cannot be fully blocked at 9:16: the vendor notes portrait output hallucinates burned-in text noticeably more often than landscape, so inspect the frames.',
                },
                realFaceInput: { type: 'boolean', description: 'Set true when the shot includes a portrait. Supply its character sheet image or a reviewed asset video URI. Ordinary props and headless fitting references keep their authored slots.' },
                referenceImagePaths: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 30,
                    description: 'Absolute paths to reference images guiding subject appearance — up to 30 for dreamina-seedance-2-5-260628, 10 on Flash and 9 on 2.0. Use a registered character-sheet portrait for a human face. Both 2.5 models accept audio alone; 2.0 needs an image or video with audio.',
                },
                referenceVideoPaths: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 10,
                    description: 'Absolute paths to supplied footage only. Never attach a previz or storyboard reel. Accepted formats are mp4 or mov (H.264/H.265), 200MB each at most, 24–60 fps, 407,696–8,847,360 pixels a frame on 2.5, up to 8,295,044 on 2.0 (720×1280 and 1080×1920 both pass). dreamina-seedance-2-5-260628 takes up to 10 clips, Flash takes 5, both 2–30s (4–30s for editing, 30s total); the 2.0 series up to 3 clips of 2–15s (15s total). Checked with ffprobe before anything is published or billed. Each file is served to the vendor through MEDIA_UPLOAD_URL (+ MEDIA_UPLOAD_API_KEY) when set, otherwise through a cloudflared quick tunnel for the life of the task. @Video N in the prompt is the Nth entry here (referenceVideoUrls continue the numbering after these). No real human faces — the same moderation as images.',
                },
                referenceVideoTaskIds: {
                    type: 'array', items: { type: 'string' },
                    description: 'Completed same-account Seedance 2.x task IDs. Original video URLs are resolved from ModelArk before submission. These video slots follow local videos and referenceVideoUrls.',
                },
                referenceVideoUrls: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 10,
                    description: 'Already-public https URLs of reference videos (or asset://<id> library assets), numbered after referenceVideoPaths. Same limits as referenceVideoPaths, but a URL clip is not probed here — its length and frame size are checked only by the vendor, and its seconds still count against the model total and the bill.',
                },
                referenceAudioPaths: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 10,
                    description: 'Absolute paths to reference audio clips — wav or mp3, 15MB each at most (prefer wav: the mp3 data-URI label is unverified against a live call). What the clip carries is what the model imitates: a voice (its timbre — the character then speaks in that voice), or dialogue and music content it lip-syncs to and follows. Limits: dreamina-seedance-2-5-260628 takes up to 10 clips of 2-30s (30s total) and may be audio-only; Flash takes 5 with the same duration limits. The 2.0 series takes up to 3 clips of 2-15s (15s total) alongside an image or video. The vendor recommends 5-10s per voice. Requires generateAudio: true. Numbering: @Audio N in the prompt is the Nth entry here and @Image N the Nth of referenceImagePaths — bind them in the prompt ("Images 1-2 are Character 1 and correspond to Audio 1; Image 3 is Character 2 and speaks with the voice of Audio 2"). This is imitation, not cloning: the vendor\'s own FAQ says the result can drift from the reference, and its fix is to also describe the voice in words (gender, age, texture, pace, mood) and keep the lines in the reference\'s tone.',
                },
                model: SEEDANCE_MODEL_PROPERTY,
                omniReferenceTaskType: {
                    type: 'string', enum: ['auto', 'reference', 'edit', 'extend'],
                    description: 'Seedance 2.5 series only. Edit and extend need a reference video and adaptive ratio. Edit keeps the source duration (-1).',
                },
                ratio: {
                    type: 'string',
                    description: 'Aspect ratio of the generated video (default: "adaptive").',
                    enum: SEEDANCE_RATIO_VALUES,
                    default: 'adaptive',
                },
                resolution: SEEDANCE_RESOLUTION_PROPERTY,
                durationSeconds: SEEDANCE_DURATION_PROPERTY,
                generateAudio: {
                    ...SEEDANCE_AUDIO_PROPERTY,
                    description: `${SEEDANCE_AUDIO_PROPERTY.description} Must be true when referenceAudioPaths is set — a voice reference into a silent clip is rejected before the call.`,
                },
                watermark: SEEDANCE_WATERMARK_PROPERTY,
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the generated video (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the generated video (default: video_ref_<timestamp>.mp4)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'mlx_video_generate',
        title: 'Video generation (local · MLX Core)',
        annotations: HINT.generateLocal,
        description: `Generate a video on this machine via MLX Core / mlx-serve. The server returns raw rgb8 frames (plus optional PCM), which this tool muxes to mp4 with ffmpeg (libx264 yuv420p). No vendor bill. This plugin never launches the app.

Use as an optional local clip when MLX Core is running with a video model (LTX 2.5 MLX pack — install runbook in docs/mlx-ltx-2.5.md). Default canvas is ${DEFAULT_MLX_VIDEO_WIDTH}×${DEFAULT_MLX_VIDEO_HEIGHT} at ${DEFAULT_MLX_VIDEO_FRAMES} frames / ${MLX_VIDEO_FPS} fps (~2s). Width/height must be a multiple of ${MLX_VIDEO_DIMENSION_STEP} (two-stage LTX grid), or of ${MLX_VIDEO_DIMENSION_STEP_ONE_STAGE} when you pass pipeline:"one_stage" — 1080 is on neither grid; use 1088×1920 or the default. numFrames is ${MLX_VIDEO_FRAME_STEP}k+1 (${MIN_MLX_VIDEO_FRAMES}, 17, … ${DEFAULT_MLX_VIDEO_FRAMES} …): any other count is answered 200 with the server's own default. Decoded RGB is capped at ${Math.round(MAX_VIDEO_RGB_BYTES / (1024 * 1024))}MB — 1088×1920 at 8s/24fps is ~1.2GB and is refused. lastFrameImagePath needs at least ${MIN_MLX_VIDEO_FRAMES} frames.
Do NOT use this as the default generated-video path — that follows the saved model per video-model-selection.md, and video_plan refuses spoken cuts here (no voice lane). Output is ${MLX_VIDEO_FPS} fps; produce's builder is 30 fps, so a splice re-encodes. ffmpeg must be on PATH. Shares the GPU with Z-Image and the chat model — LTX wants 24GB+ on its own.
Requires Apple Silicon, macOS 26.2+, MLX Core.app or mlx-serve (or MLX_SERVE_URL), and ffmpeg. brew install --cask mlx-core if :11234 is down.

Returns: a text block with the saved .mp4 path, model, size, frame count, fps, and whether audio was muxed.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Motion prompt (max 32,000 characters). English. Describe motion, not a still.',
                    maxLength: 32000,
                },
                model: {
                    type: 'string',
                    description: 'mlx-serve model id. Omit to pick a ready model that advertises capability "video".',
                },
                width: {
                    type: 'number',
                    description: `Width (default: ${DEFAULT_MLX_VIDEO_WIDTH}). ${MIN_MLX_VIDEO_DIMENSION}–${MAX_MLX_VIDEO_DIMENSION}, multiple of ${MLX_VIDEO_DIMENSION_STEP} (${MLX_VIDEO_DIMENSION_STEP_ONE_STAGE} with pipeline:"one_stage"). 1080 is on neither grid.`,
                    minimum: MIN_MLX_VIDEO_DIMENSION,
                    maximum: MAX_MLX_VIDEO_DIMENSION,
                    default: DEFAULT_MLX_VIDEO_WIDTH,
                },
                height: {
                    type: 'number',
                    description: `Height (default: ${DEFAULT_MLX_VIDEO_HEIGHT}). Same constraints as width.`,
                    minimum: MIN_MLX_VIDEO_DIMENSION,
                    maximum: MAX_MLX_VIDEO_DIMENSION,
                    default: DEFAULT_MLX_VIDEO_HEIGHT,
                },
                numFrames: {
                    type: 'number',
                    description: `Frame count (default: ${DEFAULT_MLX_VIDEO_FRAMES}). ${MIN_MLX_VIDEO_FRAMES}–${MAX_MLX_VIDEO_FRAMES} at ${MLX_VIDEO_FPS} fps, and ${MLX_VIDEO_FRAME_STEP}k+1 (${MIN_MLX_VIDEO_FRAMES}, 17, 25, … ${MAX_MLX_VIDEO_FRAMES}). last_frame interpolation needs at least ${MIN_MLX_VIDEO_FRAMES}.`,
                    minimum: MIN_MLX_VIDEO_FRAMES,
                    maximum: MAX_MLX_VIDEO_FRAMES,
                    default: DEFAULT_MLX_VIDEO_FRAMES,
                },
                steps: {
                    type: 'number',
                    description: 'Diffusion steps 1–50. Distilled packs (the 4-bit LTX 2.5 build) run a fixed 8 and ignore this; it only moves a non-distilled pack. Omit for the model default.',
                    minimum: 1,
                    maximum: 50,
                },
                seed: {
                    type: 'number',
                    description: 'Random seed. Omit for a random seed.',
                    minimum: 0,
                },
                firstFrameImagePath: {
                    type: 'string',
                    description: 'Optional first-frame still (absolute path, sent as base64).',
                },
                lastFrameImagePath: {
                    type: 'string',
                    description: `Optional last-frame still. Requires numFrames ≥ ${MIN_MLX_VIDEO_FRAMES}.`,
                },
                pipeline: {
                    type: 'string',
                    description: `LTX pipeline. two_stage is the usual quality setting; two_stage_hq costs more time again. one_stage is the only one that takes the ${MLX_VIDEO_DIMENSION_STEP_ONE_STAGE}px grid.`,
                    enum: ['one_stage', 'two_stage', 'two_stage_hq'],
                },
                decoder: {
                    type: 'string',
                    description: 'LTX decoder.',
                    enum: ['conv', 'diffusion'],
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the video (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the video (default: mlx_video_<timestamp>.mp4)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'mlx_3d_generate',
        title: '3D mesh generation (local · MLX Core)',
        annotations: HINT.generateLocal,
        description: `Generate a GLB mesh from an image on this machine via MLX Core / mlx-serve POST /v1/3d/generations. No vendor bill. This plugin never launches the app.

Use for a requested 3D mesh or an approved physical-object slide plan. The HTML mesh lane consumes embedded GLB models via slide.object renderer:"mesh" (mesh-objects.md). Inspect the model, materials and articulation before rendering; an image-to-mesh call does not guarantee a usable rig. Allowed extension is .glb only.
Do NOT use this as an image generator or to render cover text. If :11234 is down the call fails closed with brew install --cask mlx-core.

Returns: a text block with the saved .glb path and model.`,
        inputSchema: {
            type: 'object',
            properties: {
                imagePath: {
                    type: 'string',
                    description: 'Absolute path to the source image. Required.',
                },
                model: {
                    type: 'string',
                    description: 'mlx-serve model id. Omit to pick a ready model that advertises capability "3d".',
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the mesh (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the mesh (default: mlx_3d_<timestamp>.glb). Extension must be .glb.',
                },
            },
            required: ['imagePath'],
        },
    },
    // ── Blender bridge — previz camera and blocking on the local Blender (blender-previz.md) ──
    {
        name: 'blender_scene_read',
        title: 'Read a Blender scene (bridge)',
        annotations: HINT.local,
        description: `Read a .blend file **on this machine** and report what is in it — every object with world position, rotation, size, parent and keyframes, the active camera with lens, field of view and keyframes, the frame range and fps. Opens Blender headless for about a second; changes nothing.

Use as the first call of any previz session ("connect and read the scene, do not modify it yet"), and after any edit you did not make yourself, before blender_camera_set, blender_object_animate, blender_pose_key or blender_motion_import name an object. The other six blender_* tools return the same summary after they save, so a read right after one of them is redundant. A person proxy shows as its root, its <name>.rig armature (19 bones) and its <name>.body mannequin mesh.
Do NOT use to inspect a GLB or an image — it reads .blend files only. Do NOT guess object names from memory when this can list them.
Requires Blender 4.2+ (brew install --cask blender, or BLENDER=<executable>); capability_status lists it under 3d_generation.

Returns: a text block with the Blender version, frame range, resolution, the active camera and one line per object.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
            },
            required: ['blendPath'],
        },
    },
    {
        name: 'blender_scene_build',
        title: 'Build a Blender previz set (bridge)',
        // Overwrites only the previz .blend it owns (reset:true) — a local scratch file, so it is a
        // generate-class tool, not a HITL one like the publishers.
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Create (or extend) a .blend previz set **on this machine**: metric units, the cut's frame range and fps, the format's resolution, a floor, a sun, a jointed grey mannequin per person (a 19-bone armature — hips, spine, chest, neck, head, and shoulder, upper arm, forearm, hand, thigh, shin, foot per side — under a mesh that bends at those joints), grey proxies for animals, primitive stand-ins for objects, and GLB imports placed by location, rotation and scale. Saves the file and returns the scene summary.

Use once per cut before framing — the previz lane of skills/storyboard/references/blender-previz.md — with one proxy per subject that must be in frame: person and dog take a height, box a size, cylinder and sphere a radius, car an optional size. Proxies face -Y, a person's own left is +X; rotationZDeg turns them. A person's body is posed by blender_pose_key or driven by a motion-capture clip through blender_motion_import; its root moves with blender_object_animate. A GLB from mesh-objects.md or mlx_3d_generate goes through imports. reset:true (default) starts from an empty scene and **overwrites the file**; reset:false opens the existing file and adds to it, keeping the camera and its keys.
Do NOT model appearance here — proxies are grey blocking, and face, clothing and props belong to the image sheets. Do NOT use the .blend as a rendered asset — it is a camera, blocking and body-timing plan.
Requires Blender 4.2+; the glTF importer is built in.

Returns: the same summary as blender_scene_read plus the list of what was built.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path of the .blend to create or extend (ends in .blend, no "..").' },
                reset: {
                    type: 'boolean',
                    default: true,
                    description: 'true (default) starts from an empty scene and replaces blendPath — only a file this tool made; a .blend from anywhere else is refused unless force is true. false opens the existing file and adds proxies/imports to it, keeping the camera, keys, fps, frame range and resolution.',
                },
                force: {
                    type: 'boolean',
                    default: false,
                    description: 'With reset:true, also replace a .blend that blender_scene_build did not make (default false — a hand-authored file is never wiped by accident).',
                },
                fps: {
                    type: 'number',
                    description: `Frames per second of the cut (1–120). A fresh scene defaults to ${DEFAULT_SCENE_FPS}; with reset:false an omitted value keeps the file's.`,
                },
                frameStart: { type: 'number', description: `First frame. A fresh scene defaults to ${DEFAULT_FRAME_START}; with reset:false an omitted value keeps the file's.` },
                frameEnd: {
                    type: 'number',
                    description: `Last frame. A fresh scene defaults to ${DEFAULT_FRAME_END} (5 s at 30 fps); with reset:false an omitted value keeps the file's. Camera and object keys past it extend the range.`,
                },
                width: { type: 'number', description: `Render width in px (even). A fresh scene defaults to ${DEFAULT_PREVIZ_WIDTH}; with reset:false an omitted value keeps the file's.` },
                height: {
                    type: 'number',
                    description: `Render height in px (even). A fresh scene defaults to ${DEFAULT_PREVIZ_HEIGHT} (9:16; pass 1920×1080 for long-form); with reset:false an omitted value keeps the file's.`,
                },
                floor: { type: 'boolean', default: true, description: 'Add a grey ground plane at z = 0 (default true).' },
                floorSize: { type: 'number', default: 40, description: 'Side of the floor plane in metres (default 40).' },
                lighting: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['lights'],
                    description: 'Optional authored lighting rig (replaces default Sun and flat world when rendering with eevee or cycles).',
                    properties: {
                        ambientColor: { type: 'string', description: 'Hex world ambient color (default #1a1f28).' },
                        ambientStrength: { type: 'number', minimum: 0, maximum: 10, description: 'World ambient strength (default 0.15).' },
                        exposure: { type: 'number', minimum: -10, maximum: 10, description: 'View transform exposure EV (default 0).' },
                        lights: {
                            type: 'array', minItems: 1, maxItems: 16,
                            items: {
                                type: 'object', additionalProperties: false, required: ['name', 'type', 'location', 'energy'],
                                properties: {
                                    name: { type: 'string', description: 'Unique Blender light name.' },
                                    type: { type: 'string', enum: ['AREA', 'SPOT', 'POINT', 'SUN'] },
                                    location: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
                                    target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
                                    rotationDeg: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
                                    energy: { type: 'number', minimum: 0, maximum: 1000000 },
                                    color: { type: 'string', description: 'Hex RGB color (default #ffffff).' },
                                    size: { type: 'number', exclusiveMinimum: 0, maximum: 100 },
                                    spotSizeDeg: { type: 'number', minimum: 1, maximum: 179 },
                                    spotBlend: { type: 'number', minimum: 0, maximum: 1 },
                                },
                            },
                        },
                    },
                },
                proxies: {
                    type: 'array',
                    maxItems: 100,
                    description: 'Grey stand-ins, one per subject that must be in frame.',
                    items: {
                        type: 'object',
                        required: ['name', 'kind'],
                        properties: {
                            name: { type: 'string', description: 'Unique object name (≤63 chars) — the name blender_object_animate and the read-back use.' },
                            kind: {
                                type: 'string',
                                enum: [...BLENDER_PROXY_KINDS],
                                description: 'person (blocking figure with head, torso, limbs and a nose block marking the front), dog, car, box, cylinder, sphere. Every kind faces -Y.',
                            },
                            location: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: "[x, y, z] in metres of the proxy's base point (feet, wheels, bottom face) — default [0, 0, 0].",
                            },
                            rotationZDeg: { type: 'number', description: 'Turn about Z in degrees (default 0 = facing -Y).' },
                            height: {
                                type: 'number',
                                description: 'person / dog / cylinder: total height in metres (person default 1.75, dog 0.55, cylinder 1).',
                            },
                            radius: { type: 'number', description: 'cylinder / sphere: radius in metres (default 0.5).' },
                            size: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'box: [x, y, z] size in metres (required); car: optional size scaling the 1.8 × 4.4 × 1.45 m default.',
                            },
                            color: { type: 'string', description: 'Optional hex colour (#d0342c) to tell proxies apart — default grey.' },
                        },
                    },
                },
                imports: {
                    type: 'array',
                    maxItems: 50,
                    description: 'GLB/glTF files to place — a mesh-objects.md recipe export or an mlx_3d_generate result.',
                    items: {
                        type: 'object',
                        required: ['glbPath', 'name'],
                        properties: {
                            glbPath: { type: 'string', description: 'Absolute path to the .glb/.gltf (no "..").' },
                            name: { type: 'string', description: 'Unique name of the empty that parents the imported objects — move or animate this name.' },
                            location: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: '[x, y, z] in metres (default [0, 0, 0]).',
                            },
                            rotationDeg: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'Euler XYZ in degrees (default [0, 0, 0]).',
                            },
                            scale: { type: 'number', description: 'Uniform scale (default 1).' },
                        },
                    },
                },
            },
            required: ['blendPath'],
        },
    },
    {
        name: 'blender_camera_set',
        title: 'Set or animate the previz camera (bridge)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Place the camera of a .blend previz **on this machine** as numbers — a location in metres, a target point it looks at (or an explicit rotation), a lens in mm or a field of view — and key it over frames for a move. Creates the camera if it is missing, makes it the active camera, saves, and returns the scene summary with the camera's keyframes.

Use for every framing decision in a previz: one key with no frame is a locked-off shot; two or more keys with frames are a dolly, arc, crane or push, interpolated LINEAR by default (constant speed reads as intent; BEZIER eases; CONSTANT cuts). Iterate in numbers — "height 1.2 m", "start at (-3, -3, 1), end at (3, -3, 1)", "24 mm" — each round is one call and costs nothing. Keys past the scene's frame range extend it. clearExisting (default true) replaces the previous move; false layers new keys onto it.
Do NOT describe a camera in adverbs and hope — pass coordinates. Do NOT pass both lensMm and fovDeg, or both target and rotationDeg on one key. Do NOT use this for objects — that is blender_object_animate. A lensMm on any key turns the move into a zoom: every key then records its lens.
Coordinates are Blender's: metres, Z up, +Y away from the front view; proxies face -Y, so a camera at negative Y sees their front. Calls on the same .blend run one at a time inside the server (parallel calls on one file are queued, not lost); different files run side by side.

Returns: the scene summary — the camera line shows location, rotation, lens, fov and keyframes.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
                name: { type: 'string', default: 'Camera', description: 'Camera object name (default "Camera"); created if missing, made the active camera.' },
                lensMm: {
                    type: 'number',
                    description: 'Focal length in mm on a 36 mm sensor — 24 wide, 35 normal, 50–85 tight. Alternative to fovDeg.',
                },
                fovDeg: { type: 'number', description: "Field of view in degrees across the frame's longer side. Alternative to lensMm." },
                keys: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 500,
                    description: 'Camera poses. One key without a frame is a locked-off shot; several keys (each with a frame) are a move.',
                    items: {
                        type: 'object',
                        required: ['location'],
                        properties: {
                            frame: { type: 'number', description: 'Frame number of this pose. Omit only when this is the single key of a static shot.' },
                            location: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'Camera position [x, y, z] in metres.',
                            },
                            target: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'Point the camera looks at [x, y, z] in metres — the usual way to aim it. Exactly one of target or rotationDeg.',
                            },
                            rotationDeg: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'Explicit Blender Euler XYZ rotation in degrees ([90, 0, 0] looks along +Y). Exactly one of target or rotationDeg.',
                            },
                            rollDeg: { type: 'number', minimum: -35, maximum: 35, description: 'Local camera Z rotation in degrees after aiming; 0 keeps the horizon level. Used for FPV banking.' },
                            lensMm: { type: 'number', description: "Focal length at this key, for a zoom; omit to keep the camera's lens." },
                        },
                    },
                },
                interpolation: {
                    type: 'string',
                    enum: [...BLENDER_INTERPOLATIONS],
                    default: 'LINEAR',
                    description: 'Between keys: LINEAR (default, constant speed), BEZIER (ease in and out), CONSTANT (cut).',
                },
                clearExisting: {
                    type: 'boolean',
                    default: true,
                    description: "Replace the camera's previous keys (default true); false adds these keys on top.",
                },
            },
            required: ['blendPath', 'keys'],
        },
    },
    {
        name: 'blender_object_animate',
        title: 'Animate a previz object (bridge)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Key an object of a .blend previz **on this machine** — location in metres, rotation in degrees (Euler XYZ, spins past 360 allowed), scale — over frames: the thrown can, the paper plane's path, the car crossing the bridge. Saves and returns the scene summary with the object's keyframes.

Use for things that move through space — vehicles, props, projectiles — and for a person's path across the set (a walk, a formation change: key the person's root, the body keeps its pose or motion on top), so the previz clip carries their timing and path. Name the object exactly as blender_scene_read lists it (a proxy's root is its name, "can", not "can.mesh"; a person's root is "dancer", not "dancer.rig"). Interpolation is LINEAR by default; keys past the frame range extend it; clearExisting (default true) replaces the object's previous keys.
Do NOT bend a person's limbs with this — this moves the whole figure; joints are blender_pose_key (poses in plain channels) or blender_motion_import (a motion-capture clip). Do NOT move the camera with this — that is blender_camera_set. Calls on the same .blend run one at a time inside the server; different files run side by side.

Returns: the scene summary; the object's line shows its keyframes.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
                object: { type: 'string', description: 'Exact object name from blender_scene_read — a proxy\'s root ("can"), not its mesh ("can.mesh").' },
                keys: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 1000,
                    description: 'Poses over time; each needs a frame and at least one of location, rotationDeg, scale.',
                    items: {
                        type: 'object',
                        required: ['frame'],
                        properties: {
                            frame: { type: 'number', description: 'Frame number of this pose.' },
                            location: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: '[x, y, z] in metres.',
                            },
                            rotationDeg: {
                                type: 'array',
                                items: { type: 'number' },
                                minItems: 3,
                                maxItems: 3,
                                description: 'Euler XYZ in degrees; values past 360 spin the object.',
                            },
                            scale: {
                                description: 'Uniform scale as a number, or [x, y, z].',
                                anyOf: [{ type: 'number' }, { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 }],
                            },
                        },
                    },
                },
                interpolation: {
                    type: 'string',
                    enum: [...BLENDER_INTERPOLATIONS],
                    default: 'LINEAR',
                    description: 'Between keys: LINEAR (default, constant speed), BEZIER (ease in and out), CONSTANT (cut).',
                },
                clearExisting: {
                    type: 'boolean',
                    default: true,
                    description: "Replace the object's previous keys (default true); false adds these keys on top.",
                },
            },
            required: ['blendPath', 'object', 'keys'],
        },
    },
    {
        name: 'blender_pose_key',
        title: 'Pose a previz person (bridge)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Key the body of a person proxy in a .blend previz **on this machine** — poses over frames in plain channels, degrees in the figure's own frame: arms (raise, side, twist, elbow), legs (raise, side, knee, ankle), torso (bow, lean, turn), head (nod, tilt, turn) and hips (offset in metres, turn, bow, lean). The mannequin bends at its 19 joints; between keys the pose eases (BEZIER by default). Saves and returns the scene summary plus where the hands, feet and head ended up.

Use for acted beats the cut is about — a point, a wave, a bow, a crouch and jump, a dance count — when no motion-capture clip fits (blender_motion_import is the natural-motion path). A group that is present keys every bone it covers with omitted channels at 0 (the rest pose: arms hanging, standing straight); a group that is absent leaves those bones alone at that frame. With clearExisting:true, channels first keyed later get a rest key at the scene start, so future poses do not leak into the opening; pelvis translation is anchored separately from rotation. Layered accents (clearExisting:false) keep the existing clip. raise 90 puts a limb horizontal in front, side 90 horizontal out to the side, elbow/knee 0–150 bend the joint; bow/nod + lean forward, lean/tilt + go to the figure's left, turn + turns to the figure's left; hips.offset [0, 0, -0.2] drops the pelvis 20 cm (a crouch, with knees and thighs bent to match). The raw bones map takes any rig bone as [x, y, z] degrees about the figure's X (side), Y (front-back) and Z (up) axes. Keys more than about 120° apart need an intermediate key or the joint may swing the other way round.
Do NOT pose with this what a clip can carry — a full dance by hand is hundreds of keys and reads mechanical; import a clip and hand-key only the accents with clearExisting false (each accent takes over ±ease frames of the clip, default 6, so it is reached and left rather than spiked). Do NOT move the figure across the floor with this — that is blender_object_animate on the person's root. Do NOT name the rig or the body — name the person proxy.

Returns: the scene summary; the person's rig line shows its keyframes, and a landmark line gives hand.L, hand.R, foot.L, foot.R and head positions in world metres at the last keyed frame.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
                object: { type: 'string', description: 'The person proxy\'s name as blender_scene_build created it ("dancer" — not "dancer.rig").' },
                keys: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 1000,
                    description: 'Poses over time; each needs a frame and a pose with at least one group.',
                    items: {
                        type: 'object',
                        required: ['frame', 'pose'],
                        properties: {
                            frame: { type: 'number', description: 'Frame number of this pose.' },
                            pose: {
                                type: 'object',
                                description: 'Body channels in degrees in the figure\'s own frame; a present group keys all of its bones (omitted channels are 0).',
                                properties: {
                                    hips: {
                                        type: 'object',
                                        description: 'The pelvis — every other bone follows it.',
                                        properties: {
                                            offset: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: '[x, y, z] metres from the rest position: -z crouches, ±x sways.' },
                                            turn: { type: 'number', description: 'Degrees about the up axis, + turns the pelvis to the figure\'s left.' },
                                            bow: { type: 'number', description: 'Degrees about the side axis, + tips the pelvis forward.' },
                                            lean: { type: 'number', description: 'Degrees about the front-back axis, + tips it to the figure\'s left.' },
                                        },
                                    },
                                    torso: {
                                        type: 'object',
                                        description: 'Spine and chest together (the bend is split between them).',
                                        properties: {
                                            bow: { type: 'number', description: '+ bends forward, - arches back.' },
                                            lean: { type: 'number', description: '+ leans to the figure\'s left.' },
                                            turn: { type: 'number', description: '+ twists the torso to the figure\'s left.' },
                                        },
                                    },
                                    head: {
                                        type: 'object',
                                        description: 'Neck and head together.',
                                        properties: {
                                            nod: { type: 'number', description: '+ looks down, - looks up.' },
                                            tilt: { type: 'number', description: '+ tilts the head to the figure\'s left shoulder.' },
                                            turn: { type: 'number', description: '+ looks to the figure\'s left.' },
                                        },
                                    },
                                    armL: {
                                        type: 'object',
                                        description: 'The figure\'s left arm (at +X).',
                                        properties: {
                                            raise: { type: 'number', description: 'Forward and up: 90 horizontal in front, 180 straight up.' },
                                            side: { type: 'number', description: 'Out to the side: 90 horizontal (a T), 180 straight up.' },
                                            twist: { type: 'number', description: 'About the arm\'s own length, + turns the palm forward.' },
                                            elbow: { type: 'number', description: 'Bend 0–150; the forearm folds toward the front of the upper arm.' },
                                        },
                                    },
                                    armR: {
                                        type: 'object',
                                        description: 'The figure\'s right arm (at -X), same channels mirrored.',
                                        properties: {
                                            raise: { type: 'number', description: 'Forward and up: 90 horizontal in front, 180 straight up.' },
                                            side: { type: 'number', description: 'Out to the side: 90 horizontal (a T), 180 straight up.' },
                                            twist: { type: 'number', description: 'About the arm\'s own length, + turns the palm forward.' },
                                            elbow: { type: 'number', description: 'Bend 0–150; the forearm folds toward the front of the upper arm.' },
                                        },
                                    },
                                    legL: {
                                        type: 'object',
                                        description: 'The figure\'s left leg.',
                                        properties: {
                                            raise: { type: 'number', description: 'Thigh forward: 90 horizontal (a high kick or a seat).' },
                                            side: { type: 'number', description: 'Thigh out to the side.' },
                                            knee: { type: 'number', description: 'Bend 0–150; the shin folds back.' },
                                            ankle: { type: 'number', description: '+ points the toes, - flexes the foot up.' },
                                        },
                                    },
                                    legR: {
                                        type: 'object',
                                        description: 'The figure\'s right leg, same channels mirrored.',
                                        properties: {
                                            raise: { type: 'number', description: 'Thigh forward: 90 horizontal (a high kick or a seat).' },
                                            side: { type: 'number', description: 'Thigh out to the side.' },
                                            knee: { type: 'number', description: 'Bend 0–150; the shin folds back.' },
                                            ankle: { type: 'number', description: '+ points the toes, - flexes the foot up.' },
                                        },
                                    },
                                    bones: {
                                        type: 'object',
                                        description: `Raw override per rig bone — [x, y, z] degrees about the figure's side, front-back and up axes, applied after the groups. Bones: ${BLENDER_RIG_BONES.join(', ')}.`,
                                        additionalProperties: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: '[x, y, z] degrees.' },
                                    },
                                },
                            },
                        },
                    },
                },
                interpolation: {
                    type: 'string',
                    enum: [...BLENDER_INTERPOLATIONS],
                    default: 'BEZIER',
                    description: 'Between keys: BEZIER (default, eases in and out — how a body moves), LINEAR (constant speed), CONSTANT (snap).',
                },
                clearExisting: {
                    type: 'boolean',
                    default: true,
                    description: "Replace the person's previous body keys, including an imported motion, and put every bone back at rest (default true); false layers these keys on top of what is there — each keyed bone's older keys within ±ease frames of the new key are dropped, so the pose is eased into and out of instead of spiking for one frame, and the hips group becomes a delta on the clip's own pelvis (its turn and floor height stay).",
                },
                ease: {
                    type: 'number',
                    default: 6,
                    description: 'With clearExisting false: half-width in frames of the window a layered key takes over from the existing keys (default 6, 0 keeps every neighbour and changes that frame alone).',
                },
            },
            required: ['blendPath', 'object', 'keys'],
        },
    },
    {
        name: 'blender_motion_import',
        title: 'Retarget motion capture onto a previz person (bridge)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Drive a person proxy in a .blend previz **on this machine** with a motion-capture clip — a BVH or an FBX with animation — retargeted onto the mannequin's 19 bones: bones are matched by name across the usual vocabularies (Biovision/CMU/Mixamo LeftUpLeg·LeftLeg, Unreal thigh_l·calf_l, Bandai UpperLeg_L·LowerLeg_L, Rigify thigh.L, SMPL L_Hip·L_Knee), the clip is scaled to the figure's leg length, turned so the actor faces -Y at the first frame, and baked to one key per frame. Saves and returns the scene summary plus the bone match.

Use when the cut's content is the body — a dance, a fight, a fall, a walk cycle — and a clip of it exists: free BVH libraries (CMU, Bandai Namco Research dataset-1 under CC BY-NC 4.0, Mixamo FBX after a browser download) or a capture of your own. fromSeconds/toSeconds cut a slice, frameStart places it in the cut, speed retimes it, loop repeats it to the scene's last frame, rootMotion "inplace" (default) keeps the figure where its root stands (the formation is yours through blender_object_animate) while "full" keeps the actor's travel. A source bone the vocabulary misses is named in boneMap; unmatched bones hold their rest pose relative to the parent.
Do NOT expect appearance from this — it is timing and limb positions on a grey mannequin. Do NOT stack it with blender_pose_key on the same frames unless clearExisting is false on purpose. Do NOT pass files of other kinds — .bvh and .fbx only, and the file must hold an animated skeleton.
Requires Blender 4.2+; the BVH and FBX importers are built in. At most ${MAX_PREVIZ_FRAMES} frames per import.

Returns: the scene summary; the person's rig line shows the baked frame range, a motion line names the source, its length, the slice and speed, which canonical bone took which source bone and which found none, the scale ratio and the facing correction, and a landmark line gives hand, foot and head positions at the first baked frame.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
                object: { type: 'string', description: 'The person proxy\'s name as blender_scene_build created it ("dancer" — not "dancer.rig").' },
                motionPath: { type: 'string', description: 'Absolute path to the motion-capture file — .bvh or .fbx with an animated skeleton (no "..").' },
                frameStart: { type: 'number', description: "Scene frame where the slice's first frame lands (default: the scene's first frame)." },
                fromSeconds: { type: 'number', default: 0, description: 'Start of the slice inside the clip, seconds from its beginning (default 0).' },
                toSeconds: { type: 'number', description: 'End of the slice inside the clip, seconds (default: the whole clip).' },
                speed: { type: 'number', default: 1, description: 'Playback speed, 0.1–10 (default 1 = as captured; 1.2 plays it 20 % faster).' },
                loop: { type: 'boolean', default: false, description: 'Repeat the slice until the scene\'s last frame (default false: the slice plays once and the frame range grows to fit it).' },
                rootMotion: {
                    type: 'string',
                    enum: [...BLENDER_ROOT_MOTIONS],
                    default: 'inplace',
                    description: 'inplace (default): the pelvis keeps its floor position and only rises and falls — the figure\'s root decides where it stands. full: the actor\'s travel across the floor is kept.',
                },
                boneMap: {
                    type: 'object',
                    description: `Override or complete the name match: canonical rig bone → source bone name. Canonical bones: ${BLENDER_RIG_BONES.join(', ')}.`,
                    additionalProperties: { type: 'string', description: 'Exact source bone name in the clip.' },
                },
                clearExisting: {
                    type: 'boolean',
                    default: true,
                    description: "Replace the person's previous body keys (default true); false layers the clip on top of hand-made keys.",
                },
            },
            required: ['blendPath', 'object', 'motionPath'],
        },
    },
    {
        name: 'blender_render_previz',
        title: 'Render a previz clip (bridge)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Render a .blend previz **on this machine** to an H.264 mp4 plus first, middle and last frame PNGs (or the frames you list). Only run on explicit user request for local review. Never send the movie to a generator. The mp4 is clean and the stills carry the frame number, camera and lens stamped in the corner (stamp:false for clean stills). workbench (default) is flat studio light with cavity shading and outlines — grey figures read against a grey floor, well under a second a frame; eevee renders the scene's light and materials for a previz that also has to say something about mood, a few seconds a frame. Silent — no audio track.

Use after blender_camera_set to look at the move — open the stills, then iterate the camera in numbers — and at the end of a previz session to produce the clip the cut's camera and blocking are planned from. Resolution, fps and frame range default to the scene's (set by blender_scene_build); pass frameStart/frameEnd to render a slice. Output goes to outputPath or <blend dir>/previz/.
Do NOT treat the previz as a deliverable frame — nothing in it is final appearance; it is a camera and blocking plan. Do NOT pad or loop a failed render — the tool reports failure and writes no mp4.
Requires Blender 4.2+; the mp4 is written by Blender's own FFmpeg, so no ffmpeg on PATH is needed.

Returns: a text block with the mp4 path, still paths (and any requested still outside the range, which is skipped and named), engine, resolution, fps, frame range, seconds and render time.`,
        inputSchema: {
            type: 'object',
            properties: {
                blendPath: { type: 'string', description: 'Absolute path to the .blend file (must end in .blend, no "..").' },
                outputPath: { type: 'string', description: 'Directory for the mp4 and stills (default: <blend dir>/previz).' },
                filename: {
                    type: 'string',
                    default: DEFAULT_PREVIZ_FILENAME,
                    description: `Bare mp4 file name (default ${DEFAULT_PREVIZ_FILENAME}); stills are named <stem>-fNNNN.png beside it.`,
                },
                engine: {
                    type: 'string',
                    enum: [...BLENDER_PREVIZ_ENGINES],
                    default: DEFAULT_PREVIZ_ENGINE,
                    description: 'workbench (default): flat studio light, cavity, outlines, fastest. eevee: scene light and materials. cycles: path-traced lighting study with denoising (preserves authored lighting).',
                },
                width: { type: 'number', description: "Override render width in px, even (default: the scene's)." },
                height: { type: 'number', description: "Override render height in px, even (default: the scene's)." },
                fps: { type: 'number', description: "Override frames per second (default: the scene's)." },
                frameStart: { type: 'number', description: "First frame to render (default: the scene's)." },
                frameEnd: { type: 'number', description: `Last frame to render (default: the scene's). At most ${MAX_PREVIZ_FRAMES} frames per render.` },
                stills: {
                    type: 'array',
                    maxItems: 24,
                    items: { type: 'number' },
                    description: 'Frames to also save as PNG (default: first, middle, last).',
                },
                stamp: {
                    type: 'boolean',
                    default: true,
                    description: 'Burn frame number, camera name and lens into the corner of the PNG stills (default true) — what makes a still reviewable. Render the frame-1 still that becomes visual.video.previz.firstFrame with stamp:false (blender-previz.md §6.6): the image tool keeps whatever is in that frame as composition. The mp4 is never stamped, so it can go straight to seedance_reference.',
                },
                samples: { type: 'number', default: 16, description: 'eevee only: render samples (default 16).' },
                timeoutSeconds: {
                    type: 'number',
                    description: 'Override the render time limit in seconds (default grows with the frame count: 120 s + 1 s per frame on workbench, 4 s on eevee).',
                },
            },
            required: ['blendPath'],
        },
    },
    // ── Speech synthesis (Google Gemini TTS) ─────────
    {
        name: 'tts_review_final', title: 'Review assembled speech', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: "Legacy alias of host_review prepare for the assembled episode audio (mediaPath of the final media, the full expectedText, optional segments): returns local evidence for the host LLM to listen to end to end. Use only when the user asks for a final listening review and an existing plan already calls tts_review_final; new reviews use host_review. Returns status=not_reviewed, score=null, mediaPath, SHA256, duration in seconds, rubric, nextAction and the segments as sent. It does not judge, upload or call an external evaluator, and assembly never waits on it. Do NOT use for synthesis.",
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                mediaPath: { type: 'string', description: 'Absolute path of the final media that ships.' },
                segments: { type: 'array', minItems: 1, maxItems: 1000, description: 'Optional: complete spoken sentences in playback order on the final timeline. First starts at 0; each extends to the next start (last to audio EOF), at most 60 seconds each. Joined text must equal expectedText. Returned with the evidence so the host review can check chapter boundaries of a long episode.', items: { type: 'object', additionalProperties: false, required: ['startSeconds', 'expectedText'], properties: { startSeconds: { type: 'number', minimum: 0, description: 'Start of this complete sentence on the final audio timeline; the first is 0.' }, expectedText: { type: 'string', minLength: 1, maxLength: 1000, description: 'Complete spoken sentence, including intended phonetic number/name spelling.' } } } },
                expectedText: { description: 'Complete spoken text, including speech in clips and the outro.', type: 'string', minLength: 1, maxLength: 12000 },
                language: { description: 'Spoken language, for example Korean.', type: 'string', minLength: 2, maxLength: 80 },
                delivery: { description: 'Intended delivery and continuity across the whole episode.', type: 'string', minLength: 1, maxLength: 2000 },
                transcriptCheck: { type: 'object', additionalProperties: false, required: ['requestedBy', 'reason'], description: 'Present only when the user asked for a blind-transcription (STT) check; it is recorded in the evidence brief for the host review. No transcription runs automatically. Carries who asked and their actual words — there is no environment default.', properties: {
                        requestedBy: { type: 'string', minLength: 1, maxLength: 200, description: 'Who asked for the dictation check, e.g. "user".' }, reason: { type: 'string', minLength: 10, maxLength: 1000, description: 'The actual request that turned it on, quoted or referenced.' },
                    } },
            }, required: ['mediaPath', 'expectedText', 'language', 'delivery'] },
    },
    {
        name: 'tts_elevenlabs_dictionary', title: 'Create pronunciation dictionary', annotations: HINT.generate,
        description: 'Create a versioned ElevenLabs pronunciation dictionary. v4 supports versioned pronunciation dictionaries. Use for Korean proper names without inserting spaces or deleting the name from the script. Returns pronunciationDictionaryId and versionId to pin in generation.pronunciationDictionaryLocators. Keep aliases faithful to the approved pronunciation; verify actual audio. Requires ElevenLabs dictionary write permission; never changes the voice or existing dictionaries.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                name: { description: 'Descriptive name of the new dictionary.', type: 'string', minLength: 1, maxLength: 200 },
                rules: { description: 'Approved source spelling and intended spoken aliases.', type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', additionalProperties: false, properties: {
                            stringToReplace: { description: 'Source name as written in the narration.', type: 'string', minLength: 1, maxLength: 200 }, alias: { description: 'Intended pronunciation in Hangul for an alias rule.', type: 'string', minLength: 1, maxLength: 200 },
                            type: { description: 'Rule kind; alias by default.', type: 'string', enum: ['alias', 'phoneme'], default: 'alias' },
                            phoneme: { description: 'Phonetic notation for a phoneme rule.', type: 'string', minLength: 1, maxLength: 200 },
                            alphabet: { description: 'Alphabet of the phoneme rule.', type: 'string', enum: ['ipa', 'cmu-arpabet'] },
                        }, required: ['stringToReplace'] } },
            }, required: ['name', 'rules'] },
    },
    {
        name: 'tts_generate_checked',
        title: 'Generate narration (raw take, not_reviewed)',
        annotations: HINT.generate,
        description: "Generate one speech take with provenance and no automatic listening, scoring or retakes. Use for a legacy checked-TTS call; returns the generation result (file, speaker, voice settings, timing), status=not_reviewed and a host-review next action. Do NOT use for evaluation alone \u2014 use host_review. Paid synthesis uses the selected generator and existing authorization; no evaluation API is called.",
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                generator: { type: 'string', enum: [...GENERATORS], description: 'Existing synthesis tool matching profile §2.' },
                generation: { type: 'object', additionalProperties: true, description: 'Arguments accepted by generator, including its text/script/inputs and pinned voice settings. Outer outputPath and filename control the output.' },
                expectedText: { type: 'string', minLength: 1, maxLength: 4000, description: 'All spoken narration for this scene, matching narration[].tts. Write numbers as spoken words.' },
                language: { type: 'string', minLength: 2, maxLength: 80, description: 'Spoken language, e.g. Korean.' },
                delivery: { type: 'string', minLength: 1, maxLength: 2000, description: 'Intended natural delivery from profile §2, including tone and pacing.' },
                outputPath: { type: 'string', description: 'Episode PCM directory, normally .work/pcm.' },
                filename: { type: 'string', description: 'Scene WAV basename, e.g. c0.wav.' },
                maxAttempts: { type: 'integer', minimum: 1, maximum: 3, default: 3, description: 'Legacy allowance (at most 3). The tool generates once; no automatic retake follows.' },
                rejectTake: { type: 'object', additionalProperties: false, required: ['audioSha256', 'reason'], description: 'Legacy record of an earlier take the user rejected after listening: which WAV and why. It does not trigger a retake; request a new take explicitly.', properties: {
                        audioSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'SHA-256 of the rejected WAV, as recorded in its provenance file.' }, reason: { type: 'string', minLength: 10, maxLength: 1000, description: 'Actual time, word or sound defect the user observed.' },
                    } },
                episode: { type: 'object', additionalProperties: false, description: 'Required for ElevenLabs assembly. Ordered complete scene texts, current index and one fixed seed. Derives v4 previousText/nextText, bounded to 100 characters per side. A fixed seed is best effort; nothing listens automatically.', properties: {
                        texts: { description: 'Complete scene texts in playback order.', type: 'array', minItems: 1, maxItems: 80, items: { type: 'string', minLength: 1, maxLength: 4000 } },
                        index: { description: 'Index of this scene in texts, starting at zero.', type: 'integer', minimum: 0 }, seed: { description: 'One seed fixed across the episode and all retakes.', type: 'integer', minimum: 0, maximum: 4294967295 },
                    }, required: ['texts', 'index', 'seed'] },
                segments: { type: 'array', minItems: 1, maxItems: 80, items: { type: 'string', minLength: 1, maxLength: 1000 }, description: 'Legacy field; no pauses are inserted. The scene\'s narration[].tts sentences in order. Joined, they must read as expectedText.' },
                sentencePause: { type: 'number', minimum: 0.25, maximum: 1.5, default: 0.5, description: 'Legacy field; accepted and ignored. No pauses are inserted.' },
                playbackSpeed: { type: 'number', minimum: 0.5, maximum: 3, default: 1, description: 'Legacy field; the single-take path does not apply it. ElevenLabs requires 1 — eleven_v4 has no speed control, so pace goes in [audio tags]. Another engine needs an explicit user request in outputPath/speed-authorization.json for any non-1 factor.' },
                transcriptCheck: { type: 'object', additionalProperties: false, required: ['requestedBy', 'reason'], description: 'Present only when the user asked for a blind-transcription (STT) check; it is recorded for the host review. No transcription or listening runs automatically. Carries who asked and their actual words — there is no environment default.', properties: {
                        requestedBy: { type: 'string', minLength: 1, maxLength: 200, description: 'Who asked for the dictation check, e.g. "user".' }, reason: { type: 'string', minLength: 10, maxLength: 1000, description: 'The actual request that turned it on, quoted or referenced.' },
                    } },
            },
            required: ['generator', 'generation', 'expectedText', 'language', 'delivery', 'outputPath', 'filename'],
        },
    },
    {
        name: 'tts_generate',
        title: 'Speech synthesis (single speaker)',
        annotations: HINT.generate,
        description: `Convert text to single-voice speech audio using Google Gemini TTS.

Use when the user asks to read text aloud, narrate, voice-over, or convert text to speech/audio (음성 변환, TTS, 나레이션). 30 voices; 90+ languages are auto-detected from the input text itself (there is no language parameter) — Korean, English, Japanese, Vietnamese and both Simplified (zh-CN) and Traditional (zh-TW) Chinese are all supported. Control delivery with stylePrompt (e.g. "Say cheerfully", "In a spooky whisper").
Do NOT use for two-person dialogue scripts — use tts_multi_speaker. Unsure which voice fits? Call tts_list_voices first.
Keep the selected model, voiceName and pinned synthesis settings stable. Scene emotion and delivery belong in each line's stylePrompt, resolved by speech_manage plan_audio; do not force one cheerful baseline onto every scene. Reuse that planned direction across retakes unless revising the acting. After repeated failures, report them; do not silently switch the episode's selected model.

Returns: a text block with the saved .wav file path, voice name, and text length.`,
        inputSchema: {
            type: 'object',
            properties: {
                text: {
                    type: 'string',
                    description: 'The text to convert to speech (max 16,000 characters — split longer scripts)',
                    maxLength: 16000,
                },
                voiceName: TTS_VOICE_PROPERTY,
                model: TTS_MODEL_PROPERTY,
                stylePrompt: {
                    type: 'string',
                    description: 'Optional style instruction (e.g., "Say cheerfully", "In a whisper", "With excitement")',
                },
                temperature: TTS_TEMPERATURE_PROPERTY,
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file (default: tts_<timestamp>.wav)',
                },
            },
            required: ['text'],
        },
    },
    {
        name: 'tts_gemini_38',
        title: 'Acted speech synthesis (Gemini 3.8)',
        annotations: HINT.generate,
        description: `Generate acted single-voice or two-speaker speech with Gemini 3.8 TTS through the Interactions API.

Use for emotional acting, per-line delivery changes, vocal events, pauses, and two-person dialogue. Put lasting delivery in each turn's style field. Put point events directly in text with the documented English angle-bracket tags, such as <laugh>, <sigh>, <cough>, <breath>, <short pause>, or <long pause>. For listener backchannels and overlapping speech in two-speaker mode, put pipe segments such as |oh really?| inside the active speaker's text. The text is read verbatim, so never put stage directions in it unless they are a supported tag.
For a requested age or identity change, create/remix the voice with tts_voice_design first; changing turn style with the same ID is not an identity correction. Single voice accepts a curated name, an extended-library voice, or a voice_ / voicekey_ identifier. Two-speaker mode requires exactly two configured curated voices and every turn must name one configured speaker. Gemini 3.8 supports at most two speakers in one request.
This is a supporting engine for acted cuts and two-person scenes. The saved speech model stays authoritative; never replace an existing Gemini or ElevenLabs v4 selection automatically.

Returns: a text block with the saved 24kHz mono RIFF WAV path, model, voice or speaker assignments, turn count, and total text length.`,
        inputSchema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                turns: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 200,
                    description: `Spoken turns in playback order; combined text is capped at ${MAX_GEMINI_38_TTS_INPUT_CHARS} characters. Inline vocal tags and |backchannels| stay inside text.`,
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            text: { type: 'string', minLength: 1, maxLength: MAX_GEMINI_38_TTS_INPUT_CHARS, description: 'Verbatim spoken text, optionally including documented inline vocal tags or pipe backchannels.' },
                            speaker: { type: 'string', minLength: 1, maxLength: 100, description: 'Required on every turn in two-speaker mode; omit for single voice.' },
                            style: { type: 'string', minLength: 1, maxLength: 500, description: 'Optional turn-level emotion, pace, volume, or delivery, e.g. "whispered urgently". This is metadata and is not spoken.' },
                        },
                        required: ['text'],
                    },
                },
                model: {
                    type: 'string',
                    enum: [...GEMINI_38_TTS_MODELS],
                    default: DEFAULT_GEMINI_38_TTS_MODEL,
                    description: 'gemini-3.8-flash-tts for maximum fidelity and acting nuance; gemini-3.8-flash-lite-tts for lower cost and higher throughput.',
                },
                voice: {
                    type: 'string',
                    minLength: 1,
                    maxLength: 300,
                    default: DEFAULT_VOICE,
                    description: 'Single-voice selection: curated name, extended-library voice, designed voice_ ID, or replicated voice_ / voicekey_ ID. Omit it when speakers is present — a voice there is rejected.',
                },
                speakers: {
                    type: 'array',
                    minItems: 2,
                    maxItems: 2,
                    description: 'Exactly two curated speaker/voice assignments for conversational mode. Omit for single voice.',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            speaker: { type: 'string', minLength: 1, maxLength: 100, description: 'Speaker label used by matching turns.' },
                            voice: { type: 'string', enum: TTS_VOICE_ENUM, description: 'Curated prebuilt voice. Custom voice IDs cannot be combined in one multi-speaker request.' },
                        },
                        required: ['speaker', 'voice'],
                    },
                },
                outputPath: { type: 'string', description: 'Directory path to save the audio file (default: current working directory).' },
                filename: { type: 'string', description: 'WAV filename (default: tts_gemini_38_<timestamp>.wav).' },
            },
            required: ['turns'],
        },
    },
    {
        name: 'tts_multi_speaker',
        title: 'Speech synthesis (2-speaker dialogue)',
        annotations: HINT.generate,
        description: `Convert a dialogue script into multi-speaker audio (max 2 voices) using Google Gemini TTS.

Use when the user wants a conversation, interview, or podcast-style dialogue voiced by distinct speakers (대화 음성, 팟캐스트 오디오). Script lines are prefixed with speaker names ("Joe: Hello!\\nJane: Hi!"), and each name must match an entry in the speakers array with its assigned voice.
Do NOT use for a single narrator — use tts_generate. Maximum 2 speakers; each needs a unique voice.

Returns: a text block with the saved .wav file path, speaker/voice assignments, and script length.`,
        inputSchema: {
            type: 'object',
            properties: {
                script: {
                    type: 'string',
                    description: 'Conversation script with speaker names (e.g., "Joe: Hello!\\nJane: Hi there!"). Every speaker name used here must match a speakerName in the speakers array. Max 16,000 characters — split longer scripts.',
                    maxLength: 16000,
                },
                speakers: {
                    type: 'array',
                    description: 'Array of speaker configurations (max 2 speakers)',
                    items: {
                        type: 'object',
                        properties: {
                            speakerName: {
                                type: 'string',
                                description: 'Name of the speaker (must match names used in the script)',
                            },
                            voiceName: {
                                type: 'string',
                                description: 'Voice to use for this speaker',
                                enum: TTS_VOICE_ENUM,
                            },
                        },
                        required: ['speakerName', 'voiceName'],
                    },
                    minItems: 1,
                    maxItems: 2,
                },
                model: TTS_MODEL_PROPERTY,
                stylePrompt: {
                    type: 'string',
                    description: 'Optional style instruction for the overall conversation (e.g., "Make Speaker1 sound tired, Speaker2 excited")',
                },
                temperature: TTS_TEMPERATURE_PROPERTY,
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file (default: tts_multi_<timestamp>.wav)',
                },
            },
            required: ['script', 'speakers'],
        },
    },
    {
        name: 'tts_voice_design', title: 'Design a persistent Gemini character voice', annotations: HINT.generate,
        description: 'Create a paid stored Gemini voice from character age, vocal gender, timbre and accent using POST /v1beta/voices. Use when casting a custom character or changing perceived age/identity; turn style only controls delivery. Optional baseVoice remixes an existing voice. Returns voiceId, local WAV preview, hash, usage and receipt; use that ID with tts_gemini_38. Does not edit character sheets or episodes and does not certify age by listening. Requires GEMINI_API_KEY and a new outputPath per creation; never blindly retry an uncertain call. For catalog discovery use tts_list_voices source:library with filters; for ordinary lines use speech_manage plan_audio.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                model: { type: 'string', enum: [...GEMINI_38_TTS_MODELS], description: 'Explicit voice creation model.' },
                displayName: { type: 'string', minLength: 1, maxLength: 100, description: 'Distinct name for later catalog reconciliation.' },
                prompt: { type: 'string', minLength: 1, maxLength: 4000, description: 'Stable voice identity: perceived age, timbre, accent and baseline delivery; relative changes if baseVoice is supplied.' },
                languageCode: { type: 'string', minLength: 1, description: 'BCP-47 primary language, e.g. ko-KR.' },
                gender: { type: 'string', enum: ['male', 'female', 'neutral'], description: 'Perceived vocal gender from character identity.' },
                baseVoice: { type: 'string', minLength: 1, maxLength: 300, description: 'Optional existing prebuilt voice name or accessible custom voice ID to remix.' },
                outputPath: { type: 'string', minLength: 1, description: 'New local directory for voice-design.json and voice-preview.wav. Existing receipt prevents duplicate creation.' }
            }, required: ['model', 'displayName', 'prompt', 'languageCode', 'gender', 'outputPath'] }
    },
    {
        name: 'tts_list_voices', title: 'Gemini voice catalog', annotations: HINT.read,
        description: 'List Gemini curated voices or query the live extended/custom voice library. source=curated returns the static 30-voice list without API usage. source=library queries GET /v1beta/voices with pageToken/limit and requires GEMINI_API_KEY. Supports languageCode, gender, pitch, persona and description search; preserve filters across pages. There is no numeric age filter: search description text or use tts_voice_design to create/remix an age-appropriate voice. Returns voice IDs and metadata; metadata age is not listening evidence. For ElevenLabs use tts_elevenlabs_voices. This tool does not synthesize audio.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                source: { type: 'string', enum: ['curated', 'library'], default: 'curated', description: 'Static basic catalog or live voice library.' },
                languageCode: { type: 'array', items: { type: 'string', minLength: 1 }, description: 'Library-only languageCode filter; multiple values match with OR.' },
                regionCode: { type: 'array', items: { type: 'string', minLength: 1 }, description: 'Library-only regionCode filter; multiple values match with OR.' },
                accent: { type: 'array', items: { type: 'string', minLength: 1 }, description: 'Library-only accent filter; multiple values match with OR.' },
                persona: { type: 'array', items: { type: 'string', minLength: 1 }, description: 'Library-only persona filter; multiple values match with OR.' },
                context: { type: 'array', items: { type: 'string', minLength: 1 }, description: 'Library-only context filter; multiple values match with OR.' },
                gender: { type: 'array', items: { type: 'string', enum: ['male', 'female', 'neutral'] }, description: 'Library-only gender filter.' },
                pitch: { type: 'array', items: { type: 'string', enum: ['low', 'medium', 'high'] }, description: 'Library-only pitch filter.' },
                type: { type: 'array', items: { type: 'string', enum: ['prebuilt', 'prompted', 'replicated'] }, description: 'Library-only type filter.' },
                search: { type: 'string', minLength: 1, description: 'Library-only case-insensitive substring search of name and description, at most 2048 UTF-8 bytes; not a numeric age range.' },
                pageToken: { type: 'string', description: 'Next page token from a prior library response.' },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 30, description: 'Maximum library voices per request.' }
            } }
    },
    {
        name: 'tts_elevenlabs_generate', title: 'ElevenLabs v4 single voice', annotations: HINT.generate,
        description: 'Create a paid single-voice take with eleven_v4 through Text to Dialogue. Use for narration, voiceover or a character line. Put delivery cues in [audio tags] and pronunciation in /IPA/. Returns a local audio path (RIFF WAV by default), available usage/request metadata, warnings and an optional alignment sidecar. Do NOT use to discover voices — use tts_elevenlabs_voices; use tts_elevenlabs_dialogue for multiple voices. Preserve the pinned voice. Free-tier output is non-commercial. No automatic review or model fallback.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                text: { type: 'string', minLength: 1, maxLength: MAX_ELEVENLABS_INPUT_CHARS, description: 'Spoken text, e.g. "[whispering] Hello."; /IPA/ is supported, SSML is not. Model cap 10000; Dialogue recommends <=2000 total characters to avoid truncation or validation failures. Longer accepted inputs return a warning.' },
                voiceId: ELEVENLABS_VOICE_ID_PROPERTY,
                ...ELEVENLABS_V4_PROPERTIES
            }, required: ['text', 'voiceId'] }
    },
    {
        name: 'tts_elevenlabs_dialogue', title: 'ElevenLabs v4 multi-voice dialogue', annotations: HINT.generate,
        description: 'Create paid multi-voice dialogue with eleven_v4 for conversations or character exchanges. Each turn has text and voiceId, with optional [audio tags] or /IPA/ in text. REST permits 10 distinct voices. Keep total text <=2000 characters for reliable generation; model cap 10000. Returns a local audio path, available usage/request metadata, warnings and optional timestamps with voice_segments. Do NOT use to discover voices — use tts_elevenlabs_voices. Use tts_elevenlabs_generate for one voice, or tts_multi_speaker for selected Gemini dialogue. Mixed-speaker output requires an explicit dialogue assembly route. No automatic review or model fallback.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                inputs: { type: 'array', minItems: 1, maxItems: ELEVENLABS_DIALOGUE_MAX_INPUTS, description: 'Ordered turns, e.g. [{"text":"Hello.","voiceId":"your-voice-id"}]. REST permits 10 voices; this plugin accepts up to 50 turns.', items: { type: 'object', additionalProperties: false, properties: {
                            text: { type: 'string', minLength: 1, description: 'Turn transcript, e.g. "[laughing] Hello."; optional v4 audio tags or /IPA/.' }, voiceId: ELEVENLABS_VOICE_ID_PROPERTY
                        }, required: ['text', 'voiceId'] } }, ...ELEVENLABS_V4_PROPERTIES
            }, required: ['inputs'] }
    },
    {
        name: 'tts_elevenlabs_voices', title: 'ElevenLabs voice search and previews', annotations: HINT.read,
        description: 'Read account voices from /v2/voices, with IDs, descriptions, labels, verified languages and preview URLs. Needs voices_read; optional usage information needs user_read. This is an API lookup; Gemini voices are in tts_list_voices. Follow nextPageToken until hasMore is false. Search by language and traits. Use character_voice_audition with one matching voice for a new sheet, or three when the user requests a comparison.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                search: { type: 'string', description: 'Search name, description and labels.' },
                category: { type: 'string', enum: [...ELEVENLABS_VOICE_CATEGORIES], description: 'Account voice category.' },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 30, description: 'Page size.' },
                nextPageToken: { type: 'string', description: 'Continuation token from the previous page.' },
                languages: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Language filters, e.g. ["ko"].' },
                gender: { type: 'string', description: 'Voice gender label filter.' },
                accent: { type: 'string', description: 'Voice accent label filter.' }
            } }
    },
    // ── Sound effects (ElevenLabs — text → SFX) ──────────────────────────────
    {
        name: 'sfx_elevenlabs_generate',
        title: 'Sound effect (ElevenLabs · text → SFX)',
        annotations: HINT.generate,
        description: `Generate one sound effect from a text description with ElevenLabs (${ELEVENLABS_SFX_MODEL}) and save it to the channel's sound catalog.

In an episode mix, use a separate sound effect only for a planned audience cue (\`sound.effects[].audience\`), such as a short hit that conveys surprise. Use the saved music model via music_plan and music_execute for original musical cues. Describe action sounds in the video prompt. Write the prompt as a description in the vendor's own vocabulary (whoosh · impact · braam · riser · click · texture · ambience), one sound per call, with its shape spelled out ("short soft whoosh, fabric through air, no tail"); set durationSeconds for one-shots (a whoosh 0.6–1.0 s, a hit 1–2 s, a riser 2–4 s) and loop: true with 10–30 s for a bed. promptInfluence above the ${DEFAULT_ELEVENLABS_SFX_PROMPT_INFLUENCE} default reads the prompt more literally; below it, more freely. Save straight into the channel catalog — outputPath data/<channel>/assets/audio/sfx, filename <id>.wav — then register the row with resolve-asset.py --ensure and point its note at the .json sidecar this tool writes next to the file (tool, model, prompt, seconds, request id, date, rights). Generated once, an effect is a channel asset reused at $0 in every later episode.
Do NOT use for music or a melodic bed — that is music_plan → music_execute with the saved music model. Keep sounds made within the scene in the clip's soundtrack. Do NOT request a loop under 5 s (it seams audibly under narration). Prefer the provider's WAV format, which preserves its channel metadata. Legacy PCM sound effects are wrapped as stereo WAV, separately from mono speech. A 403 output_format_not_allowed means the plan lacks that rate; pcm_24000 is the supported lower-rate alternative. API pricing is per minute of generated audio, $${ELEVENLABS_SFX_USD_PER_MINUTE.toFixed(2)} on every plan (pricing/api, read 2026-09-16), so a one-second effect is about $0.002; the ledger key is sfx.elevenlabs with the measured seconds as the quantity. Free-tier output is non-commercial and needs attribution — check the plan before publishing.

Returns: a text block with the saved WAV path, the provenance sidecar path, the model, format, the measured duration, the USD estimate at the per-minute rate, and the request id.`,
        inputSchema: {
            type: 'object',
            properties: {
                text: {
                    type: 'string',
                    description: `What the effect sounds like, as a description (max ${MAX_ELEVENLABS_SFX_TEXT_CHARS} characters) — the source, the surface, the shape and the tail: "short soft whoosh, fabric through air, no tail" · "low cinematic impact, single hit, short decay, no music" · "quiet office room tone, distant ventilation, no voices". One sound per call; the vendor's terms (whoosh, impact, braam, riser, click, ambience) land more reliably than metaphors.`,
                    maxLength: MAX_ELEVENLABS_SFX_TEXT_CHARS,
                },
                durationSeconds: {
                    type: 'number',
                    description: `Length in seconds, ${ELEVENLABS_SFX_SECONDS.min}–${ELEVENLABS_SFX_SECONDS.max}. Omit and the vendor picks a length for the description. Set it for cut effects — a whoosh 0.6–1.0, a hit 1–2, a riser 2–4 — and for beds (10–30 with loop).`,
                    minimum: ELEVENLABS_SFX_SECONDS.min,
                    maximum: ELEVENLABS_SFX_SECONDS.max,
                },
                promptInfluence: {
                    type: 'number',
                    description: `How literally to follow the text, 0–1 (vendor default ${DEFAULT_ELEVENLABS_SFX_PROMPT_INFLUENCE}). Raise it toward 0.7–0.9 when the effect must be exactly the named sound; lower it for a texture where variation is welcome.`,
                    minimum: 0,
                    maximum: 1,
                },
                loop: {
                    type: 'boolean',
                    description: 'Make the effect loop seamlessly (default false). For room tone and ambience beds only, with durationSeconds 10–30; never for a one-shot.',
                    default: false,
                },
                outputFormat: {
                    type: 'string',
                    description: `Vendor output format (default "${DEFAULT_ELEVENLABS_SFX_OUTPUT_FORMAT}" — the provider's self-describing WAV at 48 kHz). WAV preserves the supplied channel layout; legacy PCM is interleaved stereo wrapped as WAV. pcm_24000 is the lower-rate alternative when the plan refuses a higher rate (403 output_format_not_allowed). mp3_44100_128 is a preview only; it never enters the build.`,
                    enum: [...ELEVENLABS_SFX_OUTPUT_FORMATS],
                    default: DEFAULT_ELEVENLABS_SFX_OUTPUT_FORMAT,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory for the audio file (default: the current working directory). For a channel asset: data/<channel>/assets/audio/sfx.',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file (default: elevenlabs_sfx_<timestamp>.wav — .mp3 when outputFormat is mp3_*). For a channel asset use the catalog id: <id>.wav. The provenance sidecar is written as <name>.json next to it.',
                },
            },
            required: ['text'],
        },
    },
    {
        name: 'stt_local_transcribe',
        title: 'Local speech-to-text (Qwen3-ASR)',
        annotations: HINT.generateLocal,
        description: `Transcribe speech to text **on this machine** using Qwen3-ASR via mlx-qwen3-asr — no API key, no network, no per-minute cost.

Use when the user asks to transcribe, caption, or turn speech into text (받아쓰기, STT, 전사), especially Korean. This is the DEFAULT local STT path: Korean is a first-class language (published Common Voice CER 5.88% / FLEURS CER 2.57% on the 1.7B). ingest (녹화→타임라인) uses the same engine when the binary is installed, and falls back to whisper.cpp if it is not.
Do NOT use this as a substitute for a finished timeline.md — timestamps here are word/segment offsets, not scene boundaries. Do NOT send the audio to a cloud STT when this tool is available.
Requires Apple Silicon and mlx-qwen3-asr (\`uv tool install --python 3.12 "mlx-qwen3-asr[aligner]"\`); set QWEN3_ASR_BIN if the binary lives elsewhere. The first call downloads ~3.4GB of Qwen3-ASR-1.7B weights (plus ForcedAligner when timestamps are on) to ~/.cache/huggingface — a slow first call is the download, not a hang. Weights are Apache 2.0.

Returns: a text block with the saved .json path, detected language, segment count, elapsed time, and the full transcript.`,
        inputSchema: {
            type: 'object',
            properties: {
                audioPath: {
                    type: 'string',
                    description: 'Absolute path to the audio or video file to transcribe. Common containers work (wav/mp3/m4a/flac/mp4/mov) — ffmpeg extracts audio. Path must not contain "..".',
                },
                language: {
                    type: 'string',
                    description: `Spoken language (default: "${DEFAULT_QWEN3_ASR_LANGUAGE}"). Aliases such as ko/en/ja are folded to these names. Set it for short clips — auto-detect can miss a few seconds of Korean.`,
                    enum: [...QWEN3_ASR_LANGUAGES],
                    default: DEFAULT_QWEN3_ASR_LANGUAGE,
                },
                model: {
                    type: 'string',
                    description: `ASR model (default: "${DEFAULT_QWEN3_ASR_MODEL}" — best Korean). Qwen/Qwen3-ASR-0.6B is smaller and faster when the clip is clean and speed matters more than a few CER points.`,
                    enum: [...QWEN3_ASR_MODELS],
                    default: DEFAULT_QWEN3_ASR_MODEL,
                },
                context: {
                    type: 'string',
                    description: 'Optional domain glossary, space- or comma-separated (앱 이름, 고유명사). Biases the decoder toward those terms — same job WHISPER_PROMPT does for whisper.cpp. Example: "Claude Code ISA 딸깍연구소".',
                },
                timestamps: {
                    type: 'boolean',
                    description: 'Attach start/end seconds per segment (default: true). ingest and subtitle work need this; turn it off only for a plain text dump.',
                    default: true,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the transcript JSON (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the transcript JSON (default: stt_<timestamp>.json)',
                },
            },
            required: ['audioPath'],
        },
    },
    // ── Music generation (Google Lyria) ────────────
    {
        name: 'music_generate_clip',
        title: 'Generate a 30-second Google Lyria clip',
        annotations: HINT.generate,
        description: `Generate a fixed 30-second music clip from a text prompt using Google Lyria 3 (batch, single call).

Use as a standalone 30-second Lyria clip for short-form BGM, jingles, and post background music (배경음악, BGM) — cheaper ($0.04/clip) and simpler than the streaming tools. Not the configured default: music_plan sends a saved lyria-3-clip-preview selection to music_generate_song. Lyria 3 has no structured parameters: describe genre, instruments, BPM, key, mood, and structure in natural language inside the prompt, optionally with section tags ([Intro] [Verse] [Chorus] [Outro]) or timestamps ("[0:00 - 0:10] Intro: ..."). Can generate vocals and lyrics — add "instrumental only, no vocals" to the prompt if unwanted. Output carries a SynthID audio watermark.
If the request is blocked for "an unspecified policy reason", that is prompt filtering, not a bug — reword the prompt more plainly and retry once rather than repeating the same text.
Do NOT use when an exact non-30s duration is required, or when the same music must be reproducible — use music_generate / music_generate_advanced (seed) instead. Non-deterministic: the same prompt returns different music each call, so store signature BGM as a reusable asset.

Returns: a text block with the saved .mp3 file path (44.1kHz stereo, exactly 30 seconds).`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Natural-language description including genre, instruments, BPM, key, mood (e.g., "Dry upright-bass jazz trio, 108 BPM, D minor, brushed snare and electric organ, wry and brisk, instrumental")',
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file (default: music_clip_<timestamp>.mp3)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'music_generate',
        title: 'Generate a single-prompt Lyria RealTime instrumental',
        annotations: HINT.generate,
        description: `Generate instrumental music from a text prompt using Google Lyria RealTime (streaming).

Use when the requested duration must be controlled (5-300s) — e.g. matching a narration length. For a fixed 30-second bed, music_generate_clip is cheaper (single call); configured production uses music_plan with the saved model. Optionally constrain genre, mood, instruments, BPM (60-200). Genre/mood/instrument values are free text — music_list_options shows suggestions, not a closed list.
Lyria RealTime generates instrumentals. For a sung track, check vocal support in music_catalog. For weighted musical ideas or density, brightness and seed controls on this model, use music_generate_advanced.
For BGM under narration, say so in the prompt (e.g. "leaves space for a spoken voiceover, no melody in the vocal frequency range").

Returns: a text block with the saved .wav file path (48kHz stereo 16-bit PCM), duration, and applied settings.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Text description of the music to generate (e.g., "upbeat electronic dance music")',
                },
                genre: {
                    type: 'string',
                    description: 'Optional genre — free text (e.g., "Jazz", "Synthwave", "Bossa Nova"); see music_list_options for suggestions',
                },
                mood: {
                    type: 'string',
                    description: 'Optional mood/atmosphere — free text (e.g., "Energetic", "Calm", "Epic")',
                },
                instruments: {
                    type: 'array',
                    description: 'Optional array of instruments — free text (e.g., "Piano", "303 Acid Bass")',
                    items: { type: 'string' },
                },
                durationSeconds: MUSIC_DURATION_PROPERTY,
                bpm: {
                    type: 'number',
                    description: 'Beats per minute (60-200)',
                    minimum: 60,
                    maximum: 200,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file (default: music_<timestamp>.wav)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'music_generate_advanced',
        title: 'Generate a weighted-prompt Lyria RealTime instrumental',
        annotations: HINT.generate,
        description: `Generate instrumental music by blending multiple weighted prompts with fine-grained controls (Google Lyria RealTime).

Use when the request needs blended musical ideas — e.g. [{"text": "jazz piano", "weight": 1.0}, {"text": "electronic beats", "weight": 0.5}] — or fine tuning of guidance, density, brightness, temperature, scale (key), seed (reproducibility), or bass/drum controls. seed is the ONLY way to regenerate the same music (Lyria 3 Clip has no seed) — record the seed of a channel's signature BGM to keep later episodes consistent.
For one prompt and a duration on this model, music_generate takes both directly. For a sung track, check vocal support in music_catalog.

Returns: a text block with the saved .wav file path (48kHz stereo 16-bit PCM), duration, and the applied prompt weights/config.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompts: {
                    type: 'array',
                    description: 'Array of weighted prompts to blend',
                    items: {
                        type: 'object',
                        properties: {
                            text: {
                                type: 'string',
                                description: 'Musical description (e.g., "minimal techno", "jazz piano")',
                            },
                            weight: {
                                type: 'number',
                                description: 'Weight for this prompt — any non-zero value (0 is invalid; 1.0 is the typical starting point; larger = stronger influence)',
                                default: 1.0,
                            },
                        },
                        required: ['text'],
                    },
                    minItems: 1,
                },
                durationSeconds: MUSIC_DURATION_PROPERTY,
                config: {
                    type: 'object',
                    description: 'Optional generation configuration',
                    properties: {
                        guidance: {
                            type: 'number',
                            description: 'Prompt adherence (0.0-6.0, default: 4.0)',
                            minimum: 0,
                            maximum: 6,
                            default: 4.0,
                        },
                        bpm: {
                            type: 'number',
                            description: 'Beats per minute (60-200)',
                            minimum: 60,
                            maximum: 200,
                        },
                        scale: {
                            type: 'string',
                            description: 'Musical key/scale. Each value covers both the major key and its relative minor.',
                            enum: MUSIC_SCALE_ENUM,
                        },
                        density: {
                            type: 'number',
                            description: 'Note density (0.0-1.0)',
                            minimum: 0,
                            maximum: 1,
                        },
                        brightness: {
                            type: 'number',
                            description: 'Tonal brightness (0.0-1.0)',
                            minimum: 0,
                            maximum: 1,
                        },
                        temperature: {
                            type: 'number',
                            description: 'Creativity level (0.0-3.0; model default 1.1 when omitted)',
                            minimum: 0,
                            maximum: 3,
                        },
                        topK: {
                            type: 'number',
                            description: 'Sampling constraint (1-1000, model default 40)',
                            minimum: 1,
                            maximum: 1000,
                        },
                        seed: {
                            type: 'number',
                            description: 'Random seed (0-2147483647). The only way to reproduce the same music for a channel signature BGM.',
                            minimum: 0,
                            maximum: 2147483647,
                        },
                        muteBass: {
                            type: 'boolean',
                            description: 'Reduce bass elements',
                            default: false,
                        },
                        muteDrums: {
                            type: 'boolean',
                            description: 'Reduce drum elements',
                            default: false,
                        },
                        onlyBassAndDrums: {
                            type: 'boolean',
                            description: 'Generate only the rhythm section (bass and drums)',
                            default: false,
                        },
                        musicGenerationMode: {
                            type: 'string',
                            description: 'QUALITY (default) | DIVERSITY | VOCALIZATION (treats vocalizations as an instrument — still no lyrics)',
                            enum: MUSIC_MODE_ENUM,
                        },
                    },
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio file',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio file',
                },
            },
            required: ['prompts'],
        },
    },
    {
        name: 'mlx_music_generate',
        title: 'Music generation (local · MLX Core)',
        annotations: HINT.generateLocal,
        description: `Generate music on this machine via MLX Core / mlx-serve POST /v1/audio/music-generations. Returns raw WAV. No vendor bill. This plugin never launches the app.

Use as an optional local bed when MLX Core is running with a music model. Default is instrumental:true and durationSeconds ${DEFAULT_MLX_MUSIC_SECONDS} (MiniMax Music 3: 1–360 seconds, other packs: ${MIN_MLX_MUSIC_SECONDS}–${MAX_MLX_MUSIC_SECONDS}). instrumental:true cannot be sent beside lyrics — mlx-serve returns 400; set instrumental false to sing, or drop lyrics for a bed.
Use music_plan → music_execute with the saved music model for production. Keep instrumental true under narration.
Requires Apple Silicon, macOS 26.2+, and MLX Core.app or mlx-serve (or MLX_SERVE_URL). brew install --cask mlx-core if :11234 is down.

Returns: a text block with the saved .wav path, model, duration, and generation time.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Music prompt (max 4,000 characters). Describe genre, instruments, mood. For a bed under narration, ask for space in the vocal frequency range.',
                    maxLength: 4000,
                },
                model: {
                    type: 'string',
                    description: 'mlx-serve model id. Omit to pick a ready model that advertises capability "music".',
                },
                lyrics: {
                    type: 'string',
                    description: 'Optional lyrics. Do not send these when instrumental is true — that is a 400.',
                    maxLength: 8000,
                },
                instrumental: {
                    type: 'boolean',
                    description: 'Instrumental bed (default: true). Set false to sing lyrics.',
                    default: true,
                },
                durationSeconds: {
                    type: 'integer',
                    description: `Length in whole seconds. MiniMax Music 3 accepts an upper bound of 1–360; other packs accept ${MIN_MLX_MUSIC_SECONDS}–${MAX_MLX_MUSIC_SECONDS}.`,
                    minimum: 1,
                    maximum: MAX_MLX_MUSIC_SECONDS,
                    default: DEFAULT_MLX_MUSIC_SECONDS,
                },
                seed: {
                    type: 'number',
                    description: 'Sampling seed. MiniMax Music 3 defaults to 42.',
                    minimum: 0,
                },
                steps: { type: 'integer', minimum: 4, maximum: 100, description: 'MiniMax Music 3 diffusion steps, default 30.' },
                bpm: { type: 'integer', minimum: 30, maximum: 300, description: 'MiniMax tempo guidance appended to the caption.' },
                keyscale: { type: 'string', description: 'MiniMax key guidance for the caption, e.g. F minor.' },
                refAudioPath: {
                    type: 'string',
                    description: 'Reference clip for compatible packs. MiniMax Music 3 rejects reference audio.',
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory path to save the audio (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename for the audio (default: mlx_music_<timestamp>.wav)',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'production_workflow',
        title: 'Record production stage progress',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: 'Record an episode\'s progress through the stages characters, text_storyboard, blender_composition, music_spotting, context_review, props, backgrounds, camera_review, image_storyboard, image_review, video and video_review. Production stages may complete independently. complete stores the hashes of the registered files. begin registers a stage\'s files; complete records them; rewind drops a stage\'s record. The story-v2 text_storyboard stage needs each shot’s story and characters. The director handoff requires current Blender staging sheets covering all shots (blender_previz_required). Before touching an approved board call status with shotIds, authoringStage storyboard or both. readiness lists every blocker, review, advice and open question with its next step and records nothing. After a blind read use status with authoringStage for transitionPacket. Use record_concerns for missing context outside the planned choices. Submit decisionRead.transitions on new fiction handoffs and decisionRead.cutReview on narrative boards. needs_revision records objections without completing the stage. A refused complete changes nothing and lists every disagreement. Submit a saved decisionRead from its file with node <plugin>/server/dist/bundle.js --workflow request.json. For one revised shot in a previously approved sequence on a structured sequence or cycle board, use review_shot with expectedRevision (current boardRevision) and shotRead from an independent reader. For older cycle approvals without a snapshot include shotRead.previousBoard, an episode-relative JS backup with the approved shot. This does not complete any episode stage. Only untracked narrative cycle boards use review_cuts with expectedRevision and legacyCutRead. Use authoringStage with complete or rewind for the ordered story → storyboard → prompts handoff. Read authoringStatus.nextRole, nextTask and validatedRevisions before handing work to the next agent. Supply decisionRead.knowledge from the independent read for all knowledge checks on this stage. Complete each new authoring revision with its independent decisionRead (revision, readerId, retelling, one performed beatQuotes excerpt per synopsis turn, cost excerpt and unresolved findings). Translated shot actions also require independent adaptations comparisons against their sourceAction and shot passage from storyboard_read.scenarioContinuity.beatCoverage. A structured story with different spoken words, speakers or delivery on the board reports scenario_speech_changed. Local files only.',
        inputSchema: { type: 'object', additionalProperties: false, required: ['episode', 'action'], properties: {
                episode: { type: 'string', description: 'Absolute episode directory.' },
                action: { type: 'string', description: 'Inspect, register, finish or invalidate a stage.', enum: ['status', 'begin', 'complete', 'rewind', 'review_cuts', 'review_shot', 'record_concerns'] },
                compact: { type: 'boolean', description: 'For status, complete or rewind. Return saved reads as readerId and revision with stateFile, the path that holds their full text. Tasks, holds, concerns, findings and a requested transitionPacket stay whole.' },
                concernRead: zodToJsonSchema(concernReadSchema, { $refStrategy: 'none' }),
                shotRead: zodToJsonSchema(shotReadSchema, { $refStrategy: 'none' }),
                legacyCutRead: zodToJsonSchema(legacyCutReadSchema, { $refStrategy: 'none' }),
                expectedRevision: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Required for record_concerns and authoringStage completion. Pass the storyRevision or boardRevision read with the draft being handed off.' },
                decisionRead: zodToJsonSchema(decisionReadSchema, { $refStrategy: 'none' }),
                shotIds: { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1, maxItems: 100, uniqueItems: true, description: 'With status only. Report readiness of these stable shot IDs, e.g. ["s0008","s0010"]. Add authoringStage storyboard to include the full handoff.' },
                authoringStage: { type: 'string', enum: ['story', 'storyboard'], description: 'Complete a reviewed authoring draft or rewind it and its dependent handoff. With status, storyboard adds readiness for the full handoff. Omit stage. Story needs a synopsis.md draft and a detailed scenario.md; storyboard requires directed shots.' },
                stage: { type: 'string', description: 'Production stage for begin, complete and rewind. Omit when using authoringStage.', enum: ['characters', 'text_storyboard', 'blender_composition', 'music_spotting', 'context_review', 'props', 'backgrounds', 'camera_review', 'image_storyboard', 'image_review', 'video', 'video_review'] },
                entries: { type: 'array', description: 'The stage\'s files, registered on begin.', items: { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: {
                            id: { type: 'string', description: 'Use this exact assetId in image_plan.' },
                            text: { type: 'string', description: 'Text artifact or report path.' },
                            images: { type: 'array', items: { type: 'string' }, description: 'Additional image_storyboard files for this cut: ending, intermediate and appearance references.' },
                            image: { type: 'string', description: 'Image path for asset and image stages.' },
                            blend: { type: 'string', description: 'Actual .blend source file for blender_composition only.' },
                            video: { type: 'string', description: 'Actual or planned video file for video stage only; entry id is video_plan shotId.' },
                        } } },
                notApplicable: { type: 'string', description: 'Concrete reason this category has no subjects; entries must be empty.' },
            } },
    },
    {
        name: 'project_manage',
        title: 'Set up a multi-episode project',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Create or update local project settings and episode directories.

Use for initial setup (프로젝트 초기 설정), saved genre/style/video ratio, SNS connection records, or a new episode inheriting project defaults. Ask for the project directory if unclear. select records the user-selected absolute directory and can create it. init and update require that directory selection first. options and status are read-only. Require status ready before storyboard writes or production. init creates missing channel folders, profile, catalog and local .gitignore entries; it preserves existing files and rejects changed preferences. update requires the revision from status and an explicit user request. episode creates a snapshot and directories, returning a new-board handoff; an existing snapshot or legacy board is preserved. All mutations are local, locked and make no network calls.
Do NOT use to verify credentials — use sns_account_check. Do NOT use to discover live media engines — use capability_status. Never pass token values, generate media, or publish as part of setup. Record connected only after an actual account check; enabled platforms may stay pending.
Returns JSON: status, missing fields, canonical paths, config and revision; episode returns snapshot and handoff (FORMAT/PRODUCTION/SNS). options returns the model setup order, music catalog and supported type, style, ratio and format choices. Errors report invalid choices, path conflicts or stale revisions without changing existing settings. Settings live in WORKSPACE/.social-flow/models.json; snapshots in EPISODE/.work/model-settings.json.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['options', 'status', 'select', 'init', 'update', 'episode'], description: 'Operation; e.g. status before init or update.' },
                workspace: { type: 'string', description: 'User-selected absolute project directory, e.g. /workspace/videos. Required except for options. select can create it. Ask when unclear.' },
                request: { type: 'string', description: 'Actual directory selection for select or user preference request for init/update, e.g. Use webtoon for future episodes. Not an invented approval.' },
                expectedRevision: { type: 'string', description: 'Revision returned by status, required for update; e.g. the exact SHA-256 string from the previous result.' },
                topic: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$', description: 'Episode directory slug for episode, e.g. history-01.' },
                profileMarkdown: { type: 'string', description: 'Completed channel profile Markdown for a missing profile, e.g. ---\nslug: history\n... . Author from the channel template; an existing different profile is rejected.' },
                settings: {
                    type: 'object', additionalProperties: false, description: 'Explicit selected defaults. init needs all fields (existing legacy selections may be reused); update replaces each supplied category except models, which replaces only supplied engines. Example shape is documented in project-init.',
                    properties: {
                        project: { type: 'object', additionalProperties: false, description: 'Project identity; e.g. History with channel history.', properties: {
                                name: { type: 'string', description: 'Display name, e.g. History.' },
                                channel: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$', description: 'Primary channel slug, e.g. history; immutable after setup.' },
                            }, required: ['name', 'channel'] },
                        languages: { type: 'object', additionalProperties: false, description: 'Optional language defaults for NEW stories; display translations never change generated audio. Example: speech:vi, subtitles:[ko,en,zh-Hans,ja], review:[vi,ko,en,zh-Hans,ja].', properties: {
                                speech: { type: 'string', description: 'Original spoken language BCP-47 tag, e.g. vi. Author dialogue and character voice language accordingly.' },
                                subtitles: { type: 'array', uniqueItems: true, items: { type: 'string' }, description: 'Separate subtitle languages, e.g. [ko,en,zh-Hans,ja]; no burned-in subtitles.' },
                                review: { type: 'array', uniqueItems: true, items: { type: 'string' }, description: 'Storyboard review languages, e.g. [vi,ko,en,zh-Hans,ja]. Author translations in review-localization.json.' },
                            }, required: ['speech', 'subtitles', 'review'] },
                        videoType: { type: 'object', additionalProperties: false, description: 'Saved genre from options, e.g. {id:documentary}.', properties: {
                                id: { type: 'string', description: 'Type ID from options, e.g. drama or documentary.' },
                                detail: { type: 'string', description: 'Required for custom, e.g. Documentary with acted historical scenes.' },
                            }, required: ['id'] },
                        models: { type: 'object', additionalProperties: false, description: 'On first setup choose video and check credentials, then ask for the BGM and audience tonal-cue model from music_catalog or save music:{engine:"none"} for reuse or no score. Check the selected provider, then choose image and optional TTS (speech:{engine:"none"} to skip). Reuse saved choices.', properties: Object.fromEntries(['video', 'music', 'image', 'speech'].map(kind => [kind, {
                                    type: 'object', additionalProperties: false, description: `${kind} selection; fixed engines omit model, host uses host-managed.`,
                                    properties: {
                                        engine: { type: 'string', enum: kind === 'video' ? ['host', ...new Set(Object.values(VIDEO_ADAPTERS).map(adapter => adapter.engine))] : kind === 'speech' ? ['none', 'gemini', 'elevenlabs', 'astra-genai', 'mlx-audio'] : kind === 'music' ? ['ace', 'lyria', 'suno-api', 'elevenlabs', 'mlx', 'stable-audio-mlx', 'none'] : ['host', 'gemini-image', 'gpt-image', 'zimage', 'ideogram-local', 'mlx', 'astra-genai', 'astra-genai-native'], description: 'Selected engine, e.g. host for an exposed host media tool.' },
                                        model: { type: 'string', description: 'Supported model ID, e.g. host-managed or ideogram-4.6-dev. Omit for astra, zimage and engine none (speech or music).' },
                                        ...(!['speech', 'music'].includes(kind) ? { host: { type: 'string', description: 'Host CLI when engine is host, e.g. codex.' } } : {}),
                                        ...(kind === 'video' ? { resolution: { type: 'string', description: 'Supported source resolution, e.g. 720p; GenAI takes WIDTHxHEIGHT: 576x1024 or 1024x576 by default, 736x1280 or 1280x736 when the user asks for the larger canvas.' },
                                            operation: { type: 'string', enum: ['text', 'image', 'audio', 'reference', 'extend'], description: 'Default video_plan operation when a call names none. An LTX (astra-genai) project saves reference: MSR with character voice samples.' } } : {}),
                                        ...(kind === 'image' ? { imageSize: imageTier, quality: { type: 'string', description: 'Supported quality, e.g. high; a prompt preference on host tools without a quality parameter.' } } : {}),
                                    }, required: ['engine'],
                                }])) },
                        style: { type: 'object', additionalProperties: false, description: 'Visual style, separate from genre and video ratio; e.g. preset:webtoon.', properties: {
                                preset: { type: 'string', enum: ['cinematic-miniature', 'photoreal', 'webtoon', 'claymation', 'paper-cutout', 'ink-wash', 'toon-3d', 'arcade-2d'], description: 'Supported visual style from options, e.g. webtoon.' },
                                ...Object.fromEntries(['reference', 'world', 'materials', 'palette', 'lighting', 'camera'].map(key => [key, { type: 'string', description: `Optional standing ${key} direction, e.g. consistent illustrated window light for lighting.` }])),
                            }, required: ['preset'] },
                        production: { type: 'object', additionalProperties: false, description: 'Default video ratio and format. A budget is a ceiling, not authorization to spend.', properties: {
                                mode: { type: 'string', enum: ['full_video', 'video_80', 'video_50', 'video_30', 'video_lt10', 'no_video'], description: 'Six ratio bands: 100%, 80–<100%, 50–<80%, 30–<50%, <10%, 0%. Count shots, not seconds; use existing production rules for integer rounding.' },
                                renderRatioVersion: { type: 'integer', enum: [1], description: 'Ratio contract version, always 1 for new settings.' },
                                format: { type: 'string', enum: ['shorts-9x16', 'youtube-long-16x9'], description: 'Output format, e.g. shorts-9x16.' },
                                musicDirection: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 300 }, description: 'Saved music direction for the channel. Preserve these notes when updating production settings.' },
                                h3BackgroundMusic: { type: 'boolean', description: 'Historical H3 score preference. New H3 takes preserve dialogue and location sound and use Google Lyria for separate score.' },
                                hookFactors: hookFactorsProperty,
                                previzRenderer: { type: 'string', enum: ['blender', 'threejs'], description: 'Optional saved previz choice; e.g. blender. Ask only when needed and missing.' },
                                episodeBudgetUsd: { type: 'number', minimum: 0, description: 'Optional per-episode USD ceiling, e.g. 5. Does not replace an actual quote and spending authorization.' },
                                clicheUse: { type: 'string', enum: ['on', 'off'], description: 'Optional standing choice for researched clichés in stories, saved when the user states it: on applies them on every type, off on none. Omitted, drama, comedy and romance apply them and other types get a recommendation.' },
                            }, required: ['mode', 'renderRatioVersion', 'format'] },
                        sns: { type: 'object', additionalProperties: false, description: 'Four legacy platform records plus optional TikTok, including disabled ones. Replacement updates must preserve unchanged platforms. Never pass credentials.', properties: Object.fromEntries(['threads', 'instagram', 'facebook', 'youtube', 'tiktok'].map(platform => [platform, {
                                    type: 'object', additionalProperties: false, description: `${platform} publishing preference and historical account check.`,
                                    properties: {
                                        enabled: { type: 'boolean', description: 'Whether this project targets the platform, e.g. true.' },
                                        status: { type: 'string', enum: ['pending', 'connected', 'disabled'], description: 'pending until verified by sns_account_check; disabled requires enabled:false.' },
                                        accountId: { type: 'string', description: 'Verified platform account ID, e.g. UC... for YouTube; required for connected.' },
                                        handle: { type: 'string', description: 'Optional public handle, e.g. @history.' },
                                        checkedAt: { type: 'string', description: 'Actual account check ISO timestamp, e.g. 2026-10-16T03:00:00Z; required for connected.' },
                                        credentialRef: { type: 'string', description: 'External token reference, automatically filled when omitted; e.g. ${SNS_TOKEN_DIR}/history/threads_token. Never a token value.' },
                                    }, required: ['enabled', 'status'],
                                }])), required: ['threads', 'instagram', 'facebook', 'youtube'] },
                    },
                },
            }, required: ['action'],
        },
    },
    {
        name: 'capability_status',
        title: 'What this machine can do right now',
        annotations: HINT.local,
        description: `Report which generation and research capabilities are configured on this machine, grouped by capability with an "N of M configured" count per group, plus the env vars that would unlock the rest.

Use it BEFORE planning anything that spends money or depends on a provider — the top of a storyboard, produce, or autoproduce run. Without it, a missing key shows up only when the call fails, which is after the plan was built around a tool that was never going to run: planning two Seedance b-roll slots on a machine with no ARK_API_KEY costs the review rounds before anyone finds out. Also use it when the user asks what they can make, or why a tool is failing.
Do NOT use it to test whether a key still works. It reports CONFIGURATION, not reachability — a revoked key reads as configured here and fails at the call. Local engines report only whether their binary resolves (mflux, python3, mlx-qwen3-asr) or whether MLX Core.app / mlx-serve is installed — not whether :11234 is up. Read-only; makes no API call, so one call per session is enough.

Returns: a capability menu — video_generation, image_generation, tts, music_generation, 3d_generation, speech_to_text, stock_footage, research — each listing its providers with the env var or local install each one needs, then the publishing platforms, the env vars grouped by what each would turn on.`,
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    {
        name: 'music_list_options',
        title: 'List suggested genres, moods and instruments',
        annotations: HINT.local,
        description: `List suggested genres, moods, and instruments for music generation.

Use when the user asks what music styles are available (장르 목록) or wants inspiration. The lists are SUGGESTIONS, not a closed set — all music tools accept free-text descriptions beyond these. Read-only; makes no API call.
Use music_plan and music_execute with Google Lyria for new cues.

Returns: categorized text lists — 32 genres, 25 moods, 22 instruments (non-exhaustive).`,
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    // ── Music generation (Suno — sunoapi.org third-party REST, not an official API) ────
    {
        name: 'suno_generate',
        title: 'Suno full song',
        annotations: HINT.generate,
        description: 'Generate two song variants through sunoapi.org, a third-party API separate from Suno Platform. Use the saved V6 model via music_plan. Returns downloaded files and task ID; no automatic provider fallback.',
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Optional prompt; non-custom mode max 3000 characters and also needs style or lyrics. Explicit lyrics take precedence.',
                },
                customMode: {
                    type: 'boolean',
                    description: 'false: requires style or lyrics. true: custom controls; requires style, lyrics or negativeTags.',
                    default: false,
                },
                instrumental: {
                    type: 'boolean',
                    description: 'true = instrumental, e.g. a narration bed. Default false.',
                    default: false,
                },
                style: {
                    type: 'string',
                    description: 'Music style, usable in either mode, at most 1000 characters. Example: "1990s Korean acoustic folk guitar, 94 BPM, dry fingerpicked rhythm, crisp acoustic focus"',
                    maxLength: 1000,
                },
                title: {
                    type: 'string',
                    description: 'Optional custom-mode title, at most 80 characters.',
                },
                model: {
                    type: 'string',
                    description: 'sunoapi.org model ID; current generation supports the V6 family.',
                    enum: [...SUNO_V6_MODELS],
                    default: DEFAULT_SUNO_MODEL,
                },
                duration: {
                    type: 'number',
                    description: 'V6 custom-mode length in seconds (10–360). Integer.',
                    minimum: 10,
                    maximum: 360,
                },
                negativeTags: {
                    type: 'string',
                    description: 'Styles to exclude, comma-separated (e.g. "Heavy Metal, Upbeat Drums")',
                },
                vocalGender: {
                    type: 'string',
                    description: 'Preferred vocal gender when not instrumental.',
                    enum: [...SUNO_VOCAL_GENDERS],
                },
                styleWeight: { type: 'number', minimum: 0, maximum: 1, description: 'Custom mode: how closely to follow style, e.g. 0.65.' },
                weirdnessConstraint: { type: 'number', minimum: 0, maximum: 1, description: 'Custom mode: how far the result may stray from the expected, e.g. 0.3.' },
                audioWeight: { type: 'number', minimum: 0, maximum: 1, description: 'Custom mode: weight of the audio input, e.g. 0.5. Not supported without vocals.' },
                variety: { type: 'integer', minimum: 0, maximum: 4, description: 'Custom mode: 0 off, 1 normal (provider default), 2 high, 3 extra, 4 max.' },
                personaId: {
                    type: 'string',
                    description: 'Optional persona or Suno Voice id for custom mode.',
                },
                personaModel: {
                    type: 'string',
                    description: 'Custom-mode persona type: style_persona or voice_persona. Requires a valid provider persona ID.',
                    enum: [...SUNO_PERSONA_MODELS],
                },
                pickTrack: {
                    type: 'number',
                    description: 'Which of the two variants to treat as primary (0 or 1, default 0). Both files are still saved.',
                    minimum: 0,
                    maximum: 1,
                    default: 0,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory to save the audio files (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Primary filename (default: suno_<timestamp>.mp3). Use .wav to transcode the picked track to 48kHz stereo PCM for build-reel.sh (bgm.wav). The other variant is saved as <stem>_a.mp3 / <stem>_b.mp3.',
                },
            },
            required: [],
        },
    },
    {
        name: 'suno_generate_sound',
        title: 'Suno sound generation (unavailable)',
        annotations: HINT.generate,
        description: `Generate a loopable Suno sound/bed with optional BPM and musical key.

Use as the Suno path for short-form BGM under narration — looping ambient, beds, stings. soundLoop defaults to true. Prompt max 500 chars. Takes about 1–3 minutes. For a cheap 30s bed without SUNO_API_KEY, use music_generate_clip (Lyria).
Do NOT use for a sung song — that is suno_generate. Do NOT use when you need an exact second-accurate length other than what the model returns; trim with ffmpeg afterwards.

Returns: saved file path(s). Pass filename ending in .wav to transcode for .work/bgm.wav.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Sound description, max 500 chars (e.g. "tight 1980s analog synth pulse, 118 BPM, dry drum machine, restrained midrange under speech")',
                },
                soundLoop: {
                    type: 'boolean',
                    description: 'Make the result loop-friendly (default true).',
                    default: true,
                },
                soundTempo: {
                    type: 'number',
                    description: 'BPM 1–300. Omit for Auto.',
                    minimum: 1,
                    maximum: 300,
                },
                soundKey: {
                    type: 'string',
                    description: 'Musical key (default Any).',
                    enum: [...SUNO_SOUND_KEYS],
                },
                pickTrack: {
                    type: 'number',
                    description: 'Which variant to treat as primary (0 or 1, default 0).',
                    minimum: 0,
                    maximum: 1,
                    default: 0,
                },
                outputPath: {
                    type: 'string',
                    description: 'Directory to save the audio file (default: current working directory)',
                },
                filename: {
                    type: 'string',
                    description: 'Filename (default: suno_<timestamp>.mp3). Use .wav for 48kHz stereo PCM.',
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'suno_generate_lyrics',
        title: 'Suno lyrics',
        annotations: HINT.generate,
        description: `Generate lyrics only (no audio) via sunoapi.org. Several variants come back, typically with [Verse]/[Chorus] markers.

Use to draft lyrics before suno_generate in customMode (pass the chosen text as prompt). Prompt max 200 characters — describe theme, mood, structure; do not paste a full song here.
Do NOT use when you already have lyrics. Do NOT use for narration copy — that is TTS / scenes.js.

Returns: title + lyrics text for each variant, plus taskId.`,
        inputSchema: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: 'Theme/mood/structure for the lyrics, max 200 characters (e.g. "a hopeful song about starting over in a new city, verse-chorus, Korean")',
                    maxLength: 200,
                },
            },
            required: ['prompt'],
        },
    },
    {
        name: 'suno_credits',
        title: 'Suno remaining credits',
        annotations: HINT.read,
        description: `Read remaining sunoapi.org credits for SUNO_API_KEY.

Use before a batch of suno_generate calls. Generate consumes about 12 credits per request (≈ $0.06 at the $5/1000-credit pack). Insufficient credits fail with code 429.
Do NOT use to generate music.

Returns: integer credit balance.`,
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    // ── First-party SNS publishing (per-platform tools — local credentials, immediately public) ──────
    // Only tools for platforms with a credentials file are exposed in ListTools (index.ts + SNS_PLATFORM_BY_TOOL).
    // Multi-channel: with channel (brand slug) set, only <SNS_TOKEN_DIR>/<slug>/ tokens are used (no fallback).
    {
        name: 'threads_draft_create',
        title: 'Create Threads growth draft',
        description: 'Store a Threads growth draft. Returns draftId and bodyHash (SHA-256 of NFC, LF, trimmed body + selfReply); threads_publish checks the posted body against that hash. Changing the text means a new draft. Reviews are optional evidence. No public posting.',
        annotations: HINT.generate,
        inputSchema: { type: 'object', properties: {
                channel: SNS_CHANNEL_PROPERTY,
                body: { type: 'string', minLength: 1, description: 'Draft body.' }, selfReply: { type: 'string', minLength: 1, description: 'Optional information self-reply; part of bodyHash.' },
                surface: { type: 'string', enum: ['post', 'reply'], description: 'post by default; reply requires replyToId (reviews on a reply use the voice axis only).' },
                replyToId: { type: 'string', description: 'Required reply target for a reply draft; bound to publication.' },
                readerMessage: { type: 'string', minLength: 1, description: 'One-sentence summary of the post.' },
                purpose: { type: 'string', enum: ['fun', 'moved', 'info', 'empathy'], description: 'Exactly one intended reader outcome.' },
                purposeEvidence: { type: 'string', minLength: 1, description: 'Optional verbatim body excerpt demonstrating the chosen purpose; when supplied it must appear in the body (whitespace-only normalization).' },
                flow: { type: 'object', description: 'Optional reader progression: hook, turn, residue.', properties: {
                        hook: { type: 'string', minLength: 1, description: 'Why the opening holds attention.' },
                        turn: { type: 'string', minLength: 1, description: 'What the middle reveals.' },
                        residue: { type: 'string', minLength: 1, description: 'What the reader takes away.' },
                    }, required: ['hook', 'turn', 'residue'] },
                comicElements: { description: 'Optional concrete comic elements in the draft; a supplied list needs at least one entry.', type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
                submitter: { type: 'string', description: 'Submitting agent identifier (self-reported).' },
                submitterContext: { type: 'string', description: 'Submitting session/context identifier (self-reported).' },
            }, required: ['channel', 'body', 'readerMessage', 'purpose'] },
    },
    {
        name: 'threads_review_submit',
        title: 'Submit Threads draft review',
        description: 'Record a voice/purpose/flow review; score purpose only against the chosen draft purpose (fun, moved, info, empathy), never against another purpose. Bind the review to bodyHash. Findings and scores are recorded as evidence bound to bodyHash; they do not block publishing. Findings quote actual draft text; only whitespace differences are ignored. No LLM/API is called. Identifiers are self-reported: the server cannot distinguish subagents in the same session or enforce reviewer independence.',
        annotations: HINT.generate,
        inputSchema: { type: 'object', properties: {
                draftId: { description: 'Identifier returned by threads_draft_create.', type: 'string' }, bodyHash: { description: 'Exact reviewed draft hash.', type: 'string', pattern: '^[a-f0-9]{64}$' },
                axis: { description: 'Review axis.', type: 'string', enum: ['voice', 'purpose', 'flow'] }, score: { description: 'Score from 0 to 100.', type: 'number', minimum: 0, maximum: 100 },
                reasons: { description: 'Reasons supporting the score.', type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
                improvements: { description: 'Concrete improvements or next-post guidance.', type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
                reviewer: { description: 'Self-reported reviewer identifier.', type: 'string', minLength: 1 }, reviewerContext: { description: 'Self-reported session/context identifier.', type: 'string', minLength: 1 },
                findings: { description: 'Quoted evidence, including at least one pass finding for a clean review.', type: 'array', minItems: 1, items: { type: 'object', properties: {
                            quote: { description: 'Exact draft excerpt; whitespace differences allowed.', type: 'string', minLength: 1 }, issue: { description: 'Observation supported by the quote.', type: 'string', minLength: 1 },
                            severity: { description: 'pass for positive evidence; P0/P1/P2 grade a defect as evidence for the author.', type: 'string', enum: ['pass', 'P0', 'P1', 'P2'] },
                        }, required: ['quote', 'issue', 'severity'] } },
            }, required: ['draftId', 'bodyHash', 'axis', 'score', 'reasons', 'improvements', 'reviewer', 'reviewerContext', 'findings'] },
    },
    {
        name: 'threads_publish',
        title: '⚠️ Threads publish (immediately public)',
        annotations: HINT.publish,
        outputSchema: publishOutput('postId', 'Threads post id — pass as replyToId to chain a follow-up reply'),
        description: `⚠️ Direct Threads publishing — posts to the Threads API with local tokens, **immediately public** (the posting account is auto-resolved from the token's /me). Exactly one of draftId (growth: the published body must match the draft's bodyHash, channel and reply target; check-style.py findings come back as warnings) or episodeRef (existing episode and matching approval record) is required. dryRun checks without API calls. Call only right after the user has checked and approved the final copy and media (HITL — never call without the user's approval or an approved standing growth plan). A post carries one of four shapes: a video (videoUrl), a single image (imageUrl), a link preview card (linkUrl), or text alone. The three media fields are mutually exclusive — one media_type per post. **Video episodes put the video on the post itself via videoUrl**, so it plays inline in the timeline with nothing to click away to; do not attach the video as a reply or fall back to a bare link (user directive 2026-08-19). Carousels are not supported by this tool. Publish quota: 250 per 24 hours. ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                caption: {
                    type: 'string',
                    description: 'Final post body, ≤500 chars (≤1 hashtag recommended — ranking weight 0). Emoji count as their UTF-8 bytes on this platform, i.e. more than 1 char each',
                },
                imageUrl: { type: 'string', format: 'uri', description: 'One publicly reachable image URL (the platform crawls it — local paths won\'t work); mutually exclusive with videoUrl and linkUrl' },
                videoUrl: {
                    type: 'string',
                    format: 'uri',
                    description: 'One publicly reachable video URL (.mp4/.mov) carried by the post itself — mutually exclusive with imageUrl and linkUrl. **This is the default for video episodes.** Use the clean subtitle-free master, including speech videos. Do not select a burned-in copy; Threads has no separate subtitle input. Video containers transcode, and the tool waits up to 2 minutes for FINISHED',
                },
                linkUrl: {
                    type: 'string',
                    format: 'uri',
                    description: 'Link preview card URL attached to the post. Text posts only, so mutually exclusive with imageUrl and videoUrl; writing the same URL in the caption still counts as one link to the platform (cap 5). **Meta\'s own URLs (an IG reels permalink) come back 400** — put those in the body text instead',
                },
                replyToId: { type: 'string', description: 'Publish as a reply to this post id (own reply chain, or joining someone else\'s post)' },
                channel: SNS_CHANNEL_PROPERTY,
                draftId: { type: 'string', description: 'Growth draft identifier from threads_draft_create; exclusive with episodeRef.' },
                episodeRef: { type: 'string', description: 'Episode topic slug under data/<channel>/episodes; requires matching threads-publish-approval.json.' },
                selfReply: { type: 'string', description: 'Optional self-reply from the draft; posted after the root succeeds.' },
                dryRun: { type: 'boolean', description: 'Validate the draft binding (body hash, channel, reply target) without publishing; no token access or network call.' },
            },
            required: ['caption', 'channel'],
            oneOf: [{ required: ['draftId'], not: { required: ['episodeRef'] } }, { required: ['episodeRef'], not: { required: ['draftId'] } }],
        },
    },
    {
        name: 'instagram_publish',
        title: '⚠️ Instagram publish (immediately public)',
        annotations: HINT.publish,
        outputSchema: publishOutput('mediaId', 'Instagram media id'),
        description: `⚠️ Direct Instagram publishing — posts to the IG API with local tokens, **immediately public** (the posting account is auto-resolved from the token's /me). There is no separate review gate, so call only right after the user has checked and approved the final copy and media (HITL — never call without the user's approval or an approved standing growth plan). 1-10 images (2+ makes a carousel) **or** one Reels video (mutually exclusive with imageUrls). Images must be **JPEG only** (PNG/MPO/JPS rejected). Images cannot be replaced after publishing (only the caption can be edited). Publish quota: Meta's pages say 50 or 100 per rolling 24 hours (a carousel counts as 1) — the account's content_publishing_limit quota_total is the real number. ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                caption: { type: 'string', description: 'Final caption, ≤2,200 chars (the first 125 are the hook — links in captions are not clickable)' },
                imageUrls: {
                    type: 'array',
                    items: { type: 'string', format: 'uri' },
                    description: '1-10 publicly reachable image URLs (2+ makes a carousel — force-cropped to the first image\'s ratio). Cannot be used together with videoUrl',
                },
                videoUrl: {
                    type: 'string',
                    format: 'uri',
                    description: 'One public Reels video URL (.mp4/.mov) — cannot be used together with imageUrls. **Provide the clean subtitle-free master**, including speech videos. Do not burn captions into the picture or select a legacy video-sub file; Instagram has no separate subtitle input. Instagram-Login tokens have no local-file upload, so the URL must stay public until the call returns (Meta fetches it). Spec: MP4/MOV, H.264/HEVC, AAC, 23–60 fps, 3 s–15 min, ≤300MB, 9:16 recommended',
                },
                shareToFeed: { type: 'boolean', description: 'Reels only — false keeps the reel in the Reels tab only (off the profile grid/feed). Omit for the platform default' },
                thumbOffsetMs: { type: 'integer', minimum: 0, description: 'Reels only — cover frame position in ms (default first frame). Ignored when coverUrl is given' },
                coverUrl: { type: 'string', format: 'uri', description: 'Reels only — public JPEG cover (≤8MB, center 9:16 is used). Overrides thumbOffsetMs' },
                isAiGenerated: { type: 'boolean', description: 'Reels only — Meta AI-usage self-disclosure (is_ai_generated). Generated Mochi & Bơ episodes pass true. Sent only when given' },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['caption'],
        },
    },
    {
        name: 'facebook_captions',
        title: 'Facebook existing video subtitles',
        annotations: HINT.publish,
        description: 'List or add subtitle tracks on an existing Facebook Page video. ⚠️\n\nUse for multilingual captions, SRT upload, 기존 영상 자막 추가 after the user authorizes the caption publication. list is read-only; for add, never call without the user’s approval. add immediately attaches public tracks without republishing. Do not use for new posts: use facebook_publish. Checks expected Page and video ownership, skips existing locales without comparing or replacing their text, preserves the default language, and stops after an uncertain write. Example: action:list, channel:mochi-bo, videoId:123, expectedPageId:456; add also takes tracks:[{filePath:/tmp/en.srt,locale:en_US}]. Returns videoId, pageId and tracks; add returns per-locale verified/accepted/unconfirmed/already_exists results and file hashes. List again before retrying uncertain writes.',
        inputSchema: { type: 'object', additionalProperties: false, properties: {
                action: { type: 'string', enum: ['list', 'add'], description: 'list reads tracks; add attaches authorized SRT files.' },
                channel: { ...SNS_CHANNEL_PROPERTY, description: 'Required channel slug, e.g. mochi-bo. No fallback credentials.' },
                videoId: { type: 'string', pattern: '^[0-9]+$', description: 'Existing Facebook video/Reel ID, e.g. 123.' },
                expectedPageId: { type: 'string', pattern: '^[0-9]+$', description: 'Verified Page ID from sns_account_check, e.g. 456.' },
                tracks: { type: 'array', minItems: 1, description: 'Required only for add; one local UTF-8 SRT per locale, at most 200KB each.', items: { type: 'object', additionalProperties: false, properties: {
                            filePath: { type: 'string', description: 'Absolute SRT file path, e.g. /tmp/en.srt.' },
                            locale: { type: 'string', pattern: '^[a-z]{2}_[A-Z]{2}$', description: 'Facebook locale, e.g. en_US, ko_KR, zh_CN or ja_JP.' },
                        }, required: ['filePath', 'locale'] } },
            }, required: ['action', 'channel', 'videoId', 'expectedPageId'] },
    },
    {
        name: 'facebook_publish',
        title: '⚠️ Facebook Page publish (immediately public)',
        annotations: HINT.publish,
        outputSchema: FACEBOOK_PUBLISH_OUTPUT,
        description: `⚠️ Direct Facebook Page publishing — posts to the Graph API with the local Page token, **immediately public** (the posting Page is auto-resolved from the token's /me). There is no separate review gate, so call only right after the user has checked and approved the final copy and media (HITL — never call without the user's approval or an approved standing growth plan). Forms: text / up to 10 images / one video — a regular Page video by default, or a **Page Reel with reel: true** (\`/video_reels\` start → hosted upload → finish; 9:16, 3–90 s, 24–60 fps, ≤30 Reels per Page per 24 h). Reels are public on publish; there is no private Reel. Video posts may include a separate subtitle file (captionFilePath) only when requested — this pipeline uploads subtitles separately instead of burning them in, so give videoUrl the clean subtitle-free master, not a burned-in copy. The source link goes **without exception** in the first comment via facebook_comment right after a successful publish, not in the body (linkUrl). ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                caption: { type: 'string', description: 'Final post body, ≤5,000 chars' },
                imageUrls: {
                    type: 'array',
                    items: { type: 'string', format: 'uri' },
                    description: 'Up to 10 publicly reachable image URLs — cannot be used together with videoUrl',
                },
                videoUrl: { type: 'string', format: 'uri', description: 'One public video URL (.mp4/.mov) — cannot be used together with imageUrls. Give the **clean master**, not a burned-in copy (only separately requested subtitles use captionFilePath)' },
                captionFilePath: {
                    type: 'string',
                    description: '**Local** absolute path to the subtitle file (.srt, ≤200K) — valid only on videoUrl posts. Unlike the video URL it needs no hosting (direct file upload). It uploads automatically right after a successful publish; if only the subtitles fail, captionWarning is returned (the post stands — do not re-publish). Single-locale shorthand — for two or more languages use captionFiles instead (mutually exclusive)',
                },
                captionLocale: {
                    type: 'string',
                    description: 'Subtitle locale (default ko_KR). Must be of the `ko_KR`/`en_US`/`vi_VN` form — FB derives the locale from whether the uploaded file name is `<name>.<locale>.srt`, and rejects a malformed one with error 386',
                },
                captionFiles: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            filePath: { type: 'string', description: 'Local absolute path of the .srt for this locale (≤200K)' },
                            locale: { type: 'string', description: 'Locale of this file — `ko_KR`/`en_US`/`vi_VN` form, one entry per locale' },
                        },
                        required: ['filePath', 'locale'],
                    },
                    description: 'Multi-language subtitles — one caption upload per entry, valid only on videoUrl posts and mutually exclusive with captionFilePath. **Put the default-language track first** — only the first entry declares default_locale (per-call default_locale on every track is undocumented behavior, so this tool declares the default exactly once). A failed locale comes back in captionWarning with the post intact — retry just that locale',
                },
                linkUrl: { type: 'string', format: 'uri', description: '(Exception only) link attachment — text posts (no media) only. The default rule is to put the link in the first comment via facebook_comment' },
                reel: { type: 'boolean', description: 'With videoUrl: publish as a Facebook Page Reel instead of a regular Page video. Use for 9:16 shorts of 3–90 seconds only — Meta refuses a longer Reel (1363128), so a longer master goes without reel. The video URL must be public and fetchable by facebookexternalhit. If the result carries processingWarning the Reel was accepted — check the Page, never call again' },
                isAiGenerated: { type: 'boolean', description: 'Reels only (reel: true) — Meta AI-usage self-disclosure (is_ai_generated). Generated Mochi & Bơ episodes pass true' },
                thumbnailFilePath: { type: 'string', description: 'With videoUrl: **local** absolute path of the cover (.jpg/.png ≤10MB, same aspect ratio as the video — episode_cover read gives it). Checked before posting and set right after through POST /{video-id}/thumbnails with is_preferred. If only this step fails the post stands and thumbnailWarning says so — set the cover in Meta Business Suite, never publish again. Whether a Reel (reel: true) takes it is unverified' },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['caption'],
        },
    },
    {
        name: 'facebook_comment',
        title: '⚠️ Facebook comment (immediately public)',
        annotations: HINT.publish,
        outputSchema: publishOutput('commentId', 'Facebook comment id'),
        description: `⚠️ Direct Facebook Page commenting — adds an **immediately public** comment on the Page's own post with the Page token (the author is the Page itself). There is no separate review gate; never call without the user's authorization for this comment or a standing plan covering it. For story episodes, the opening comment briefly introduces the characters and relationship, then teases the opening incident without its payoff; combine any approved source/related link in the same comment. Use postId from the published post's receipt. Verify the posted author and text and retain the comment receipt. After a timeout, check the same post for an existing comment before retrying: this call is not idempotent. A definitively failed comment is retried alone, never by re-publishing the post. ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                postId: { type: 'string', description: 'postId from the facebook_publish response (<pageId>_<postId> form)' },
                message: { type: 'string', description: 'Final authorized comment, ≤8,000 chars — for story episodes, character relationship and opening hook without the payoff; include any approved source/related link in this same comment' },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['postId', 'message'],
        },
    },
    {
        name: 'youtube_publish',
        title: '⚠️ YouTube upload (starts private)',
        annotations: HINT.publish,
        outputSchema: YOUTUBE_PUBLISH_OUTPUT,
        description: `⚠️ Direct YouTube publishing — uploads a **local video file as a private video** with the local OAuth refresh token (the target channel is the token-owning account). privacyStatus defaults to private and a request for public is rejected: upload private (or unlisted), check the watch page, then flip it public with youtube_update. There is no separate review gate, so call only right after the user has checked and approved the final copy and video (HITL — never call without the user's approval or an approved standing growth plan). Portrait 9:16 videos of 3 minutes or less are auto-classified as Shorts (no separate flag). Needs no public URL hosting (direct file upload — subtitle files included). **Every video stays subtitle-free.** Give videoFilePath the clean master. Only when the user requests separate YouTube subtitles, pass an .srt via captionFilePath or requested captionTracks; otherwise omit caption inputs. Uploads draw from the videos.insert-only "Video Uploads" quota bucket — 1 unit per call, 100/day by default, so there is no reason to ration episode publishing (the old "1,600 units = 6/day" limit disappeared in the 2026 quota overhaul). ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                videoFilePath: { type: 'string', description: 'Absolute path of the local video file to upload (.mp4/.mov)' },
                h3DeliveryLevel: { type: 'integer', enum: [1, 2], description: 'For a standalone staged H3 take, finish to this level before upload. Defaults to level 2.' },
                title: { type: 'string', description: 'Video title, ≤100 chars (angle brackets <> forbidden) — keyword-style recommended (title search weighs heavily for Shorts)' },
                caption: { type: 'string', description: 'Final video description, **≤5,000 bytes** (not characters — Korean runs 3 bytes per character, about 1,666 chars) — first-line summary plus key points. **Hashtags differ per format** — for 9:16 Shorts attach 3-5 including #Shorts; 16:9 long-form gets no #Shorts (it would be misclassified onto the Shorts surface). Long-form carries **chapter timestamps** instead of hashtags — the documented requirements are a first line at 00:00, 3 or more chapters, each 10+ seconds. **What happens when you break them is not in the official docs** — we confirmed the 10 seconds is not actually enforced (21 two-second chapters rendered fine); the only certainties are that auto-chapters default on for new uploads and a manual list in the description overrides them. Break the requirements and your list may be ignored in favor of auto-chapters.' },
                thumbnailSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Pass the selected episode_packaging handoff digest to check the actual bytes before upload.' },
                thumbnailFilePath: {
                    type: 'string',
                    description: 'Absolute path of the cover still (.jpg/.png ≤50MB) — **required**. Without it YouTube picks an arbitrary frame as the thumbnail. Since 2026-11-03 thumbnails.set also covers Shorts (cropped to 9:16) **only after processing finishes**, so the tool waits for processingDetails.processingStatus = succeeded (up to 5 minutes, needs youtube.readonly; an upload-only token sets it without waiting and reports processingNote). Check the Shorts feed cover after publishing; if it is still a video frame, pick the frame in Studio or the app (publish skill §3). Channels without phone verification (intermediate features) get the thumbnail rejected — the publish still succeeds and reports via thumbnailWarning',
                },
                defaultLanguage: { type: 'string', description: 'BCP-47 language of the title and description (snippet.defaultLanguage), e.g. vi for mochi-bo' },
                defaultAudioLanguage: { type: 'string', description: 'BCP-47 spoken language of the audio (snippet.defaultAudioLanguage), e.g. vi for mochi-bo' },
                captionFilePath: {
                    type: 'string',
                    description: 'Absolute path of an optional separate subtitle file (.srt) — **pass only when the user requests YouTube subtitles; otherwise omit it**. Uploading subtitles separately instead of burning them in means they can be swapped after publishing, viewers can toggle them, and they seed YouTube auto-translation. Give videoFilePath the clean subtitle-free master, not a burned-in copy. The upload needs the **youtube.force-ssl scope** (rejected on the publish-only youtube.upload) and costs a **quota of 400 units** per track — heavy next to the 1-unit video upload, so once per language per episode. If only the subtitles fail, captionWarning is returned and the publish stands (do not re-upload). Single-track shorthand — for two or more languages use captionTracks instead (mutually exclusive)',
                },
                captionLanguage: {
                    type: 'string',
                    description: 'Subtitle language, BCP-47 (default ko) — e.g. ko, en, vi. Becomes the source language for auto-translation',
                },
                captionTracks: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            filePath: { type: 'string', description: 'Absolute path of the .srt for this language' },
                            language: { type: 'string', description: 'BCP-47 hyphen form (ko, en, vi, pt-BR) — the underscore form ko_KR is the Facebook contract and is rejected here' },
                        },
                        required: ['filePath', 'language'],
                    },
                    description: 'Optional requested multi-language subtitle tracks — one captions.insert per entry, so viewers pick their language in the player and each track seeds auto-translation. Mutually exclusive with captionFilePath. Every file is validated before the video upload starts; each track costs 400 quota units, and a failed language comes back in captionWarning with the publish intact (upload just that language in YouTube Studio instead of re-publishing)',
                },
                privacyStatus: {
                    type: 'string',
                    enum: ['public', 'unlisted', 'private'],
                    default: 'private',
                    description: 'Privacy (default private; public is rejected — flip with youtube_update)',
                },
                categoryId: {
                    type: 'string',
                    description: 'YouTube category id (default "22" = People & Blogs). Feeds recommendation/browse classification, so set it to match the channel — 24=Entertainment, 25=News & Politics, 26=Howto & Style, 27=Education, 28=Science & Technology.',
                },
                madeForKids: {
                    type: 'boolean',
                    description: 'Made-for-kids self-declaration (COPPA, default false). If the video targets children, set true — a false declaration is grounds for channel sanctions, and true disables comments and personalized ads.',
                    default: false,
                },
                containsSyntheticMedia: {
                    type: 'boolean',
                    description: 'Synthetic-media self-disclosure — **default true** (this pipeline uses generated video and music). YouTube requires disclosure for realistic-looking AI-generated or altered content (AI-generated music, realistic generated footage of real places or people) and warns that habitual non-disclosure brings forced labels, removal, and YPP suspension. It also states outright that disclosure "does not affect exposure or monetization eligibility", so when in doubt leaving it on costs nothing. It may be set false only for clearly exempt uses — script/title/thumbnail generation, subtitle generation, idea generation, cloning your own voice, non-realistic animation or fantasy footage, color grading and beauty filters.',
                    default: true,
                },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['videoFilePath', 'title', 'caption', 'thumbnailFilePath'],
        },
    },
    {
        name: 'youtube_update',
        title: '⚠️ YouTube video metadata & privacy update',
        annotations: HINT.moderate,
        outputSchema: YOUTUBE_UPDATE_OUTPUT,
        description: '⚠️ Edits the privacy, title, or description of an already-published YouTube video (videos.update). **Applies the instant it is called and cannot be undone — never call without human approval or an approved standing growth plan (growth-plan.md status: approved).** **This is the step that flips a private upload public** — every youtube_publish upload starts private; check encoding, thumbnail, metadata and any chapters on the watch page, then flip it public with this tool. Inside the growth loop the same sequence runs under the approved plan. **videos.update overwrites rather than patching**, so this tool first reads the current values via videos.list and merges — fields you did not pass are re-sent as they are now (title, description, tags, language, COPPA declaration, synthetic-media disclosure, all of it). The change is irreversible, so **on a video you have not touched before, call dryRun: true first and eyeball wouldSend.** publishAt (scheduled publish) only takes effect while privacyStatus is private — otherwise a 400 rejection. **Scope**: youtube (read-only youtube.readonly won\'t do, and neither will the publish-only youtube.upload). When missing, the error carries reissue guidance.',
        inputSchema: {
            type: 'object',
            properties: {
                videoId: { type: 'string', description: 'Target video id (the v= value in the permalink)' },
                privacyStatus: {
                    type: 'string',
                    enum: ['public', 'unlisted', 'private'],
                    description: 'Privacy. Omitted keeps the current value',
                },
                title: { type: 'string', description: 'Title, ≤100 chars. Omitted keeps the current title' },
                description: { type: 'string', description: 'Description, ≤5,000 bytes (about 1,666 Korean chars). For long-form the chapter timestamps live here. Omitted keeps the current description' },
                categoryId: { type: 'string', description: 'YouTube category id. Omitted keeps the current value' },
                madeForKids: { type: 'boolean', description: 'COPPA self-declaration. Omitted keeps the current value — this tool guards against the API trap where omitting the field resets it to the default' },
                containsSyntheticMedia: { type: 'boolean', description: 'Synthetic-media disclosure. Omitted keeps the current value' },
                publishAt: { type: 'string', description: 'Scheduled publish time (RFC3339, e.g. 2026-08-20T09:00:00Z). Takes effect only when passed together with privacyStatus "private"' },
                dryRun: { type: 'boolean', description: 'Returns the body that would be sent, without calling. A check before an irreversible change', default: false },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['videoId'],
        },
    },
    {
        name: 'youtube_insights',
        title: 'YouTube performance insights',
        annotations: HINT.read,
        outputSchema: YOUTUBE_INSIGHTS_OUTPUT,
        description: 'YouTube performance insights — returns channel stats (subscribers, total views), window metrics (views, engagedViews, average view duration, average view percentage, subscriber gain/loss), and per-recent-upload metrics in one call (read-only, no side effects). The grow-youtube loop snapshots this every tick to judge tick-over-tick change and which video types are landing — storing and comparing is the caller\'s job in data/<channel>/growth/youtube/. **Two scopes required**: youtube.readonly for channel/video lookups, yt-analytics.readonly for window metrics. Tokens issued with publish-only youtube.upload have neither, so a reissue is needed; when missing, the error carries reissue guidance. Revenue metrics (includeRevenue) additionally need yt-analytics-monetary.readonly, and even if that fails the other metrics still arrive. **Analytics data runs 2-3 days behind**, so empty-looking values for yesterday/today are normal — set days to 7+ to see a trend. Two blocks sit outside that lag: the per-video lifetime block (Data API video statistics) and the channel-level account block (Data API channels.list statistics) both move in near real time, while period — shares and averageViewPercentage included — follows the lag. The swipe-away rate used for Shorts hook verdicts (Studio\'s "How many chose to view") has no corresponding Analytics API metric and cannot be fetched here — substitute averageViewPercentage and check the swipe metric manually in Studio.',
        inputSchema: {
            type: 'object',
            properties: {
                days: { type: 'number', description: 'Days to aggregate (default 7, 1-365). Analytics lags 2-3 days, so under 7 can look empty' },
                videoLimit: { type: 'number', description: 'Recent uploads to attach metrics to (default 10, max 50; 0 = channel metrics only)' },
                includeRevenue: {
                    type: 'boolean',
                    description: 'Include revenue metrics (default false) — needs the extra yt-analytics-monetary.readonly scope',
                    default: false,
                },
                channel: SNS_CHANNEL_PROPERTY,
            },
        },
    },
    // ── Inbound comment management (inbox → reply → hide) ────────────────────────
    // Cross-platform tools, so no SNS_CHANNEL_BY_TOOL gate — unconfigured platforms
    // come back in skipped with a reason (same treatment as sns_account_check).
    {
        name: 'sns_comment_inbox',
        title: 'Inbound comment inbox',
        annotations: HINT.read,
        outputSchema: COMMENT_INBOX_OUTPUT,
        description: 'Inbound comment inbox — gathers comments and sub-comments on recent Threads/Instagram/Facebook/YouTube posts into one normalized list (read-only, no side effects). The default is **only other people\'s comments we have not yet answered** (includeOwn/includeAnswered=false) — "already answered" is decided by platform fields (Threads is_reply_owned_by_me · IG username match · FB from.id==pageId · YT authorChannelId match), not guesswork, so no duplicate replies go out. YouTube judges by the time of our last reply within the thread, so a new comment arriving **after** our reply counts as unanswered. Threads whose reply list could not be fetched in full (over 100 replies, or a failed lookup) leave no basis for a verdict, so they are **treated as answered and dropped from the list** — a missed comment gets caught on the next pass, while the opposite mistake sends a duplicate reply out in public. Each comment carries ageMinutes, and summary.withinGoldenHour is the count still unanswered within their first 60 minutes (reply speed drives distribution — treat a non-zero value as top priority). Pass the commentId from the response straight into sns_comment_reply/sns_comment_moderate. Without the comment scope (youtube.force-ssl), YouTube lands in skipped with reissue guidance.',
        inputSchema: {
            type: 'object',
            properties: {
                platforms: {
                    type: 'array',
                    items: { type: 'string', enum: ['THREADS', 'INSTAGRAM', 'FACEBOOK', 'YOUTUBE'] },
                    description: 'Platforms to query (omitted: all 4 platforms with credentials)',
                },
                channel: SNS_CHANNEL_PROPERTY,
                postLimit: { type: 'number', description: 'Recent posts to scan per platform (default 5, max 25)' },
                commentLimit: { type: 'number', description: 'Comments to fetch per post (default 50, max 100)' },
                sinceHours: { type: 'number', description: 'Only comments within this many hours (e.g. 24 — omitted: all)' },
                includeAnswered: { type: 'boolean', description: 'Also include comments we already answered (default false — true only when you need the full thread context)' },
                includeOwn: { type: 'boolean', description: 'Also include comments written by our own account (default false — for reviewing the conversation flow)' },
            },
        },
    },
    {
        name: 'sns_comment_reply',
        title: '⚠️ Reply to inbound comment (immediately public)',
        annotations: HINT.publish,
        outputSchema: COMMENT_REPLY_OUTPUT,
        description: `⚠️ Replies to an inbound comment — posts an **immediately public** reply with local tokens (the author is the brand account itself). THREADS requires a surface=reply draftId whose body and commentId match the draft, exactly as threads_publish (check-style.py findings come back as warnings); dryRun validates without posting. Publish only copy the user has approved (HITL — never call without the user's approval or an approved standing growth plan). Use commentId straight from the sns_comment_inbox response. Per-platform contracts: THREADS — a new post carrying reply_to_id is the reply, so chains extend freely down to replies-to-replies / INSTAGRAM — replies attach to **top-level comments only** (to answer a sub-comment, pass its parent commentId — for comments carrying parentCommentId, use that value) / FACEBOOK — a comment on a comment id is the sub-comment / YOUTUBE — also top-level only, but a sub-comment id is accepted: this tool looks up the parent, reattaches at the thread root, and reports where it landed via parentCommentId in the response (needs the youtube.force-ssl scope). On failure, never blindly retry the same call (non-idempotent — duplicate replies). ${SNS_HITL_LINE}`,
        inputSchema: {
            type: 'object',
            properties: {
                platform: { type: 'string', enum: ['THREADS', 'INSTAGRAM', 'FACEBOOK', 'YOUTUBE'], description: 'Target platform' },
                commentId: { type: 'string', description: 'commentId from sns_comment_inbox (IG must be a top-level comment id — YT also accepts a sub-comment id)' },
                message: { type: 'string', description: 'Final reply — THREADS ≤500 chars, IG ≤2,200, FB ≤8,000, YT ≤10,000' },
                channel: SNS_CHANNEL_PROPERTY,
                draftId: { type: 'string', description: 'Required for THREADS: reply draft bound to this commentId. Not accepted for other platforms.' },
                dryRun: { type: 'boolean', description: 'THREADS only: validate the reply draft binding (body hash, channel, commentId) without credential or API access.' },
            },
            required: ['platform', 'commentId', 'message'],
        },
    },
    {
        name: 'sns_comment_moderate',
        title: '⚠️ Comment hide/unhide · FB like',
        annotations: HINT.moderate,
        outputSchema: COMMENT_MODERATE_OUTPUT,
        description: '⚠️ Hides/unhides inbound comments and likes Facebook comments — applies the instant it is called (HITL — never call without user approval). **Deletion is not offered**: hiding is reversible and stays visible to the author, keeping friction low, while deletion is irreversible — for spam and abuse, hiding carries less brand risk. Never hide legitimate criticism or complaints — hiding is for spam, ads, hate, and exposed personal data only. like/unlike is FACEBOOK-only (Threads and IG have no comment-like API at all, so a reply is the only reaction available). **YouTube is not supported** — the API offers only hold-for-review/reject (setModerationStatus), which means something different and cannot map to a reversible hide. Handle YouTube comments in Studio.',
        inputSchema: {
            type: 'object',
            properties: {
                platform: { type: 'string', enum: ['THREADS', 'INSTAGRAM', 'FACEBOOK'], description: 'Target platform' },
                commentId: { type: 'string', description: 'commentId from sns_comment_inbox' },
                action: {
                    type: 'string',
                    enum: ['hide', 'unhide', 'like', 'unlike'],
                    description: 'hide/unhide works on all 3 platforms; like/unlike is FACEBOOK-only',
                },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['platform', 'commentId', 'action'],
        },
    },
    {
        name: 'sns_account_check',
        title: 'SNS credential check',
        annotations: HINT.read,
        outputSchema: ACCOUNT_CHECK_OUTPUT,
        description: 'Checks the local SNS publishing credentials in one pass — /me lookups for Threads/Instagram/Facebook Pages, refresh-token exchange plus channel lookup for YouTube, and rotated OAuth tokens plus user info for TikTok. With channel set, only that channel (brand) token set; omitted, it checks every channel directory under <SNS_TOKEN_DIR> plus the default (flat) tokens and returns them grouped per channel. Returns only account ids, names, and validity — token values are never exposed. Use as the pre-flight before each platform\'s *_publish (confirming which account will post) and for timing the 60-day Meta token renewal. Platforms without credentials show as ok:false with a reason.',
        inputSchema: { type: 'object', properties: { channel: SNS_CHANNEL_PROPERTY } },
    },
    // ── Instagram growth lookups (read-only tools for the grow-instagram skill — no side effects) ──
    {
        name: 'instagram_insights',
        title: 'Instagram performance insights',
        annotations: HINT.read,
        outputSchema: INSTAGRAM_INSIGHTS_OUTPUT,
        description: 'Instagram performance insights — returns account window metrics (reach, views, profile visits, accounts engaged, interactions, saves, profile link taps) and per-recent-media metrics in one call (read-only, no side effects). The grow-instagram loop snapshots this every tick to judge tick-over-tick change and which reel types are landing — storing and comparing is the caller\'s job in data/<channel>/growth/instagram/. **Only reels (mediaProductType=REELS)** carry ig_reels_avg_watch_time (average watch time, ms), ig_reels_video_view_total_time (total watch time, ms), and reels_skip_rate (share who skipped) — these three are the primary hook-verdict metrics, and the platform does not support them on images or carousels. **For follower count use the account.followersCount profile value, not insights** (the insights follower_count comes back empty for accounts with fewer than 100 followers, useless on a new channel). **Needs the instagram_business_manage_insights scope** — tokens issued for publishing may lack it; when missing, the error carries reissue guidance. Each media item costs one /insights round trip, so API calls grow with mediaLimit.',
        inputSchema: {
            type: 'object',
            properties: {
                days: { type: 'number', description: 'Days to aggregate account metrics (default 7, 1-90)' },
                mediaLimit: {
                    type: 'number',
                    description: 'Recent media items to attach metrics to (default 10, max 25; 0 = account metrics only)',
                },
                channel: SNS_CHANNEL_PROPERTY,
            },
        },
    },
    {
        name: 'content_feedback',
        title: 'Recent-content feedback report',
        annotations: HINT.generate,
        outputSchema: CONTENT_FEEDBACK_OUTPUT,
        description: 'Recent-content feedback — pulls the latest N posts (default 5) from YouTube and Instagram, scores them per platform, and writes a chart-heavy HTML report (tables, funnels, bars) locally (nothing goes public). YouTube looks at opening pass-through (engagedViews/views), average view percentage, and shares against engagedViews (the views past the opening); Instagram reels at 3-second drop-off (reels_skip_rate), average watch, and shares vs reach. YouTube reports no reach, so the two share rates sit on different denominators and are read within a platform, not across. Levers (hook, retention, share, angle) are picked against this batch\'s median, not absolute thresholds. On YouTube, views low while pass-through and retention sit at or above the median means angle — open the next episode\'s title with the felt problem, not the method or tool. Platforms without tokens just skip their section. **Default HTML path** data/<channel>/growth/review-recent.html — changeable via outputPath. Analytics lags 2-3 days, so days defaults to 28. The review-recent skill calls this tool and then opens the report.',
        inputSchema: {
            type: 'object',
            properties: {
                channel: SNS_CHANNEL_PROPERTY,
                limit: {
                    type: 'number',
                    description: 'Recent posts per platform (default 5, 1-10)',
                },
                days: {
                    type: 'number',
                    description: 'Days to aggregate (default 28, min 7 — allowing for the YouTube Analytics lag)',
                },
                outputPath: {
                    type: 'string',
                    description: 'Path to save the HTML. Relative resolves from cwd. Omitted: data/<channel>/growth/review-recent.html. .html only; .. forbidden',
                },
            },
        },
    },
    {
        name: 'youtube_topic_scout',
        title: 'YouTube market topic scout',
        annotations: HINT.read,
        outputSchema: YOUTUBE_TOPIC_SCOUT_OUTPUT,
        description: 'Finds YouTube topics that already blew up in your niche (read-only). Gathers related channels from seed queries, takes each channel\'s median views over recent uploads, and counts as outliers only videos at 5x (default) that median or more — absolute view counts vary with channel size and make a poor yardstick for picking topics. Topic phrases pulled from outlier titles come back as keywords. Take the topics only — never copy titles, thumbnails, or scripts. With includeComments=true, unresolved questions (unmet needs) mined from top-outlier comments land in gaps. Auth prefers YOUTUBE_API_KEY (spends no publish quota), else channel OAuth youtube.readonly. search.list costs 100 units per call, so at most 4 seeds.',
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Seed query — one line from the channel profile\'s topic area (e.g. "AI workflow automation"). Shared search-tool argument name',
                },
                extraQueries: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Extra seeds (max 3; 4 including query). Other phrasings of the same idea, or subtopics',
                },
                channel: SNS_CHANNEL_PROPERTY,
                excludeChannelId: {
                    type: 'string',
                    description: 'Channel id to drop from results (UC…). Pass your own channel if you know it. With OAuth, mine is dropped automatically',
                },
                regionCode: {
                    type: 'string',
                    description: 'Two-letter search region code (default US). KR for Korea-only. The topic-scout skill calls twice, US and CN, by default',
                },
                language: {
                    type: 'string',
                    description: 'Relevance language (default en). zh for the Chinese market, ko for Korea-only',
                },
                publishedAfterDays: {
                    type: 'number',
                    description: 'Only videos within this many days feed the search (default 90, 7-365). The window onto "the market right now"',
                },
                channelLimit: {
                    type: 'number',
                    description: 'Competitor channels to scan (default 20, 5-40). The practical cap on the 30-50 the source video suggests',
                },
                videosPerChannel: {
                    type: 'number',
                    description: 'Recent uploads per channel (default 15, 5-30). The median sample',
                },
                minMultiplier: {
                    type: 'number',
                    description: 'Outlier multiplier floor (default 5), against the channel median',
                },
                minViews: {
                    type: 'number',
                    description: 'Outlier minimum views (default 1000). Filters out a tiny channel\'s 5×20 views',
                },
                duration: {
                    type: 'string',
                    enum: ['short', 'any'],
                    default: 'short',
                    description: 'short=searches under 4 minutes, outliers 3 minutes or less (short-form default) | any=any length',
                },
                includeComments: {
                    type: 'boolean',
                    description: 'Whether to mine question-shaped unmet needs from the top 5 outliers\' comments (default false — +5 quota)',
                },
                limit: {
                    type: 'number',
                    description: 'Topic phrases to return (default 15, 3-30). Shared search-tool argument name',
                },
            },
            required: ['query'],
        },
    },
    {
        name: 'sns_issue_scout',
        title: 'SNS issue scout (Threads · X · Instagram, SerpApi)',
        annotations: HINT.read,
        outputSchema: SNS_ISSUE_SCOUT_OUTPUT,
        description: 'Collects what is being said right now about your topics on Threads, X, and Instagram, and tallies topic phrases (read-only). It runs SerpApi Google searches with site:threads.com / site:x.com / site:instagram.com over a recent window (recency, default week) per platform × seed, normalizes post URLs to shed duplicates, and returns as keywords the phrases co-occurring across several posts and platforms. **A different yardstick from youtube_topic_scout** — this lane has no engagement counts (likes, replies, views) and the order is Google relevance, so the result is a mention list of "what is being said about this now", not "what blew up". The score is mention count × platform weight, so never mix it into the same table as the YouTube multipliers. With includeTrending (default true), Google Trends trending searches (for the gl country) attach as trending, and entries overlapping the seeds or top phrases are flagged matchesSeed. Credits = platforms × seeds × pagesPerQuery + 1 for trending (default 3×1×1+1=4, free tier 250/month) — do not repeat the same seed on the same day. Snippets may not be verbatim post text (Threads sometimes returns an auto-generated topic summary as the snippet) — open the URL to verify before quoting.',
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Seed query — a short noun phrase from the channel profile\'s topic area (e.g. "AI automation"). Shared search-tool argument name',
                },
                extraQueries: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Extra seeds (max 3; 4 including query). Other phrasings or subtopics — each seed spends as many credits as there are platforms',
                },
                platforms: {
                    type: 'array',
                    items: { type: 'string', enum: ['threads', 'x', 'instagram'] },
                    description: 'Platforms to scan (default: all three). Narrowing saves that many credits',
                },
                recency: {
                    type: 'string',
                    enum: ['day', 'week', 'month'],
                    description: 'Recency window (default week). day-week for "issues right now", month for a material pool',
                },
                gl: { type: 'string', description: 'Two-letter country code (default kr) — the search region and the trending-searches country' },
                hl: { type: 'string', description: 'Language code (default ko)' },
                pagesPerQuery: {
                    type: 'number',
                    description: 'Google pages to turn per platform × seed (default 1, max 2 — 10 results per page). Setting 2 doubles the credits',
                },
                includeTrending: {
                    type: 'boolean',
                    description: 'Whether to include Google Trends trending searches (default true, +1 credit). Set false if you will call serp_trending_now separately',
                },
                trendingHours: {
                    type: 'number',
                    enum: [4, 24, 48, 168],
                    description: 'Trending window (default 24). 4 | 24 | 48 | 168',
                },
                limit: { type: 'number', description: 'Topic phrases to return (default 15, 3-30). Shared search-tool argument name' },
            },
            required: ['query'],
        },
    },
    // ── Threads growth lookups (read-only tools for the grow-threads skill — no side effects) ─────
    // The insights/keyword-search scopes may be missing from publish-issued tokens —
    // when they are, the server returns the error with reissue guidance (token-setup.md).
    {
        name: 'threads_insights',
        title: 'Threads performance insights',
        annotations: HINT.read,
        outputSchema: THREADS_INSIGHTS_OUTPUT,
        description: 'Threads performance insights — returns account metrics (follower count, profile-view time series, window totals of likes/replies/reposts/quotes) and per-recent-root-post metrics in one call (read-only, no side effects). The grow-threads loop snapshots this every tick to judge tick-over-tick change and which post types are landing — storing and comparing is the caller\'s job in data/<channel>/growth/threads/. The views/shares metrics are values the platform marks "in development" and may be off, and followers_count arrives as the current value only (window-independent). **Needs the threads_manage_insights scope** — tokens issued for publishing may lack it; when missing, the error carries reissue guidance. Each post costs one /insights round trip, so API calls grow with postLimit.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Days to aggregate account metrics (default 7, 1-90 — a platform constraint bars data before 2024-04-13)',
                },
                postLimit: {
                    type: 'number',
                    description: 'Recent root posts to attach metrics to (default 10, max 25; 0 = account metrics only)',
                },
                channel: SNS_CHANNEL_PROPERTY,
            },
        },
    },
    {
        name: 'threads_search',
        title: 'Threads keyword search',
        annotations: HINT.read,
        outputSchema: THREADS_SEARCH_OUTPUT,
        description: 'Threads public-post keyword search — finds other people\'s public conversations by the channel\'s interest keywords and picks engagement candidates (read-only, no side effects). Pass a result\'s postId as threads_publish replyToId to join that post with a reply (the reply publish itself follows the publish tool\'s approval policy). For conversation joining, pick fresh posts with searchType=RECENT + sinceHours — replies on stale posts get no reach. **Needs the threads_keyword_search scope** (when missing, the error carries reissue guidance). Quota: 2,200 per account per rolling 24 hours (queries with no results don\'t count) — 1-3 keywords per tick is plenty. Empty results on sensitive/harmful keywords are normal behavior, and before the app\'s advanced-access approval only your own account\'s posts are searchable.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search keyword (an interest keyword from the channel growth-plan)' },
                searchType: {
                    type: 'string',
                    enum: ['TOP', 'RECENT'],
                    description: 'TOP=by popularity (default) | RECENT=newest first — RECENT recommended for conversation joining',
                },
                searchMode: {
                    type: 'string',
                    enum: ['KEYWORD', 'TAG'],
                    description: 'KEYWORD=body search (default) | TAG=match the topic tag attached to posts',
                },
                sinceHours: { type: 'number', description: 'Only posts within this many hours (e.g. 24 — best combined with RECENT)' },
                limit: { type: 'number', description: 'Result count (default 25, max 100)' },
                channel: SNS_CHANNEL_PROPERTY,
            },
            required: ['query'],
        },
    },
    // ── Storyboard — sequence → scene → shot (skills/storyboard/references/structure-contract.js) ──
    {
        name: 'speech_manage',
        title: 'Find and revise shot dialogue and audio dependencies',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Update shot dialogue, line acting and local audio/video bindings.

Use for dialogue edits, expression or intonation corrections, stable speaker routing and generation planning. list finds lines; prepare assigns stable ids; update replaces requested line fields; attach_audio returns measured timing; retime updates the complete shot clock from current speech and explicit action edits. attach_video binds generated files; reuse:tail_trim accepts only unchanged audio and performance starts with a shorter tail. plan_audio returns ttsPlan fields for tts_plan. It resolves the pinned voice and each line's scene direction into raw generator arguments, refusing unregistered selected samples and stale shared voices; gateway arguments include a revision-bound speechContext and attach_audio requires its completed receiptPath; plan_video resolves the selected adapter's capabilities (tool names the shot's video tool when it differs from the saved default operation) and carries the same acting/timing context. A native-speech shot (MSR) needs no line audio: the clip speaks its prompt's lines, attach_video binds their revisions and sets sound.audioSource video, and a line edit marks the clip stale. For such a clip attach_video refuses a missing audio stream (native_speech_missing) or a decoded silent soundtrack (native_speech_silent). Audio at the clip end warns of possible truncation; signal does not verify dialogue or voice identity. It also returns soundtrack: where the line starts and ends in the clip (loudness, not_reviewed), the silent seconds around it, and suggestedEdit {in, out} with suggestedDurationSeconds when silent acting the performance did not ask for surrounds the line. Nothing is trimmed here; apply it with storyboard_apply after listening. Attaching different footage to a trimmed native shot removes that trim and returns it as clearedTrim. Scene direction overrides baseline style without changing voice identity. Local files only: plans do not generate, listen, score or approve. Read first and pass expectedRevision for writes; unknown speakers, ambiguous targets and stale revisions fail. Generate visible dialogue in a fresh native or audio-conditioned video. Applying TTS lip sync to existing footage is prohibited, including historical plans. Keeps source backups.

Do NOT use to generate media: use tts_plan and tts_execute or the selected video adapter, then attach the result. Do NOT use for read-only whole-story inspection: use storyboard_read instead. Never group different emotional beats or nonconsecutive shots by shared image and slice them into unrelated reactions.

Returns revision, ordered matching lines with generationPlan and voice/audio hashes, invalidated dependencies, audioPlans for plan_audio (generator, generation/arguments aliases, clean expectedText, language and speechRevision), or a video plan with videoPrompt and textPolicy:no_visible_text; performance.text preserves exact speech for verification, never copy it into the visual prompt. Direction warnings disclose unsupported engine controls; generated audio remains not_reviewed. Acting lead-in/tail-out use seconds. Plans and metadata cannot establish audible or visible quality.`,
        inputSchema: {
            type: 'object', properties: {
                path: { type: 'string', description: 'Storyboard directory or scenes.js' },
                action: { type: 'string', description: 'Local operation: list, prepare ids, update a line, attach generated audio/video, plan raw speech arguments, or plan the selected video adapter', enum: ['prepare', 'list', 'update', 'attach_audio', 'plan_audio', 'plan_video', 'attach_video', 'retime'] },
                shotId: { type: 'string', description: 'Stable shot id, not its display number' }, lineId: { type: 'string', description: 'Stable dialogue id; required for line writes' }, speaker: { type: 'string', description: 'Filter by character id or exact display name' }, query: { type: 'string', description: 'Exact substring of spoken or subtitle text to find' },
                expectedRevision: { type: 'string', description: 'Current revision from list; required for writes' },
                patch: { type: 'object', description: 'Only the requested line fields to replace; speaker uses its stable id', properties: {
                        tts: { type: 'string', description: 'Spoken text with intended pronunciation' }, sub: { type: 'string', description: 'Subtitle display text' }, speaker: { type: 'string', description: 'Stable character id' }, delivery: { type: 'string', description: 'Narration, visible speech, or speech outside frame', enum: ['voiceover', 'on_screen', 'off_screen'] },
                        voiceoverKind: { type: ['string', 'null'], enum: ['inner_thought', null], description: 'Private thought in the character voice. Implies voiceover delivery. Null clears the designation.' },
                        acting: { type: ['object', 'null'], description: 'Replace this line\'s entire acting object; null clears it. Does not change the character voice. Omitted fields use no scene override or zero reaction time.', additionalProperties: false, properties: {
                                ...ACTING_PROPERTY.properties,
                                context: { type: 'string', minLength: 1, maxLength: 1000, description: 'Immediate situation, e.g. The applicant mistook a sales result for a job offer.' },
                                intent: { type: 'string', minLength: 1, maxLength: 1000, description: 'What the speaker wants, e.g. Find out what he thinks he passed.' },
                                emotion: { type: 'string', minLength: 1, maxLength: 1000, description: 'Current emotion/change, e.g. Confusion after celebration.' },
                                vocal: { type: 'string', minLength: 1, maxLength: 1000, description: 'Audible delivery, e.g. Quiet question, stress passed, no cheering.' },
                                visual: { type: 'string', minLength: 1, maxLength: 1000, description: 'Visible action and state, e.g. Lower hands, smile fades, look at applicant.' },
                                leadInSeconds: { type: 'number', minimum: 0, maximum: 5, description: 'Reaction time before this line in seconds, e.g. 0.25; default zero.' },
                                tailOutSeconds: { type: 'number', minimum: 0, maximum: 5, description: 'Reaction time after this line in seconds, e.g. 0.4; default zero.' }
                            } }
                    }, additionalProperties: false },
                timingPatch: { type: 'object', description: 'Only for retime. Preserve standalone actions unless explicitly edited; provider padding never becomes an action.', additionalProperties: false, properties: {
                        speechBoundActions: { type: 'boolean', description: 'Explicitly remove inherited durations on withGroup actions so they follow measured speech' },
                        actions: { type: 'array', description: 'Explicit [zero-based performance index, positive seconds] edits for actions', items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } } }
                    } },
                reuse: { type: 'string', enum: ['tail_trim'], description: 'Only attach_video: preserve existing generated bytes for a verified temporal prefix; rejects changed audio, moved speech, changed action semantics or extension. Does not certify visual quality.' },
                audioPath: { type: 'string', description: 'Audio file, absolute or storyboard-relative. For silent audio-conditioned video, pass the original complete conditioning WAV when it is outside the card audio plan.' }, videoPath: { type: 'string', description: 'New video file to bind to the shot and current audio' }, tool: { type: 'string', description: 'plan_video/attach_video: the shot\'s video adapter tool from video_plan, e.g. astra_genai_msr; defaults to the saved operation' },
                generation: { type: 'object', description: 'Raw TTS request and declared text language; gateway attachments require the completed receiptPath, verified against actual bytes and recorded voice', properties: { receiptPath: { type: 'string', description: 'Completed TTS execution receipt, e.g. /work/speech/.speech-runs/line-v1.json; required for new ASTRA GenAI audio attachments. Preserve it for assembly verification.' }, generator: { type: 'string', description: 'Raw TTS tool that generated this file' }, voiceSettings: { type: 'object', description: 'Exact voice and language settings sent to the generator' }, text: { type: 'string', description: 'Exact clean line text; voiceSettings stores the actual tagged provider request from plan_audio' }, language: { type: 'string', description: 'Declared text language, e.g. ko; metadata for engines without a language argument, never an invented API parameter' } }, required: ['generator', 'voiceSettings', 'text'], additionalProperties: false },
                capabilities: { type: 'object', description: 'Selected adapter capabilities from verified schema/documentation, with evidence', properties: { provider: { type: 'string', description: 'Selected video adapter provider id, matching the shot engine' }, model: { type: 'string', description: 'Selected model id, matching the shot model when set' }, audioConditioning: { type: 'boolean', description: 'Whether the adapter accepts supplied speech as conditioning' }, lipSync: { type: 'boolean', description: 'Whether supplied speech drives visible mouth motion' }, postLipSync: { type: 'boolean', enum: [false], description: 'Compatibility field. Always false. Visible dialogue is performed during fresh video generation.' }, nativeSpeech: { type: 'boolean', description: 'Whether the video model voices the dialogue in its prompt without line audio' }, nativeVoiceover: { type: 'boolean', description: 'Whether the same soundtrack also carries narration and private thoughts' }, evidence: { type: 'string', description: 'Documentation or verified capability record supporting these settings' } }, required: ['provider', 'model', 'audioConditioning', 'lipSync', 'postLipSync', 'evidence'], additionalProperties: false }
            }, required: ['path', 'action'], additionalProperties: false
        }
    },
    {
        name: 'acting_review',
        title: 'Review performance or cinematography from actual media',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: "Legacy alias of host_review prepare for one clip or audio file: probes the media, extracts timestamped frames when visual and returns evidence for the host LLM to inspect. Use only when an existing plan or script already calls acting_review for a requested performance or cinematography review (mode audiovisual, audio or video; focus performance or cinematography); new reviews use host_review. Returns status=not_reviewed, score=null, mediaPath, SHA256, duration in seconds, rubric and nextAction. It does not judge or upload media. Unsupported modalities remain unverified. No external evaluation call. Do NOT use for synthesis — use the selected raw generator.",
        inputSchema: {
            type: 'object', additionalProperties: false, properties: {
                mediaPath: { type: 'string', minLength: 1, description: 'Local clip/audio file, e.g. /path/to/episode/clips/shot-21.mp4.' },
                expectedText: { type: 'string', maxLength: 8000, default: '', description: 'Exact intended spoken words, e.g. What did you pass? Empty for silent media.' },
                direction: { type: 'string', minLength: 20, maxLength: 12000, description: 'Scene situation, intent, emotion, audible delivery, visible actions and timing, e.g. Celebration ends; lower hands and quietly ask the applicant what he passed.' },
                mode: { type: 'string', enum: ['audiovisual', 'audio', 'video'], default: 'audiovisual', description: 'Tracks to inspect; audiovisual requests both sound and picture.' },
                focus: { type: 'string', enum: ['performance', 'cinematography'], default: 'performance', description: 'Optional assessment scope; cinematography requires mode=video and uses camera/direction/continuity/naturalness evidence rather than emotional acting.' },
                retryTransportFailure: { type: 'boolean', default: false, description: 'Legacy compatibility field, ignored. Host reviews never call an external evaluator.' },
                requestedBy: { type: 'string', minLength: 1, maxLength: 200, description: 'Source of explicit user review request, e.g. User request in this session.' },
                reason: { type: 'string', minLength: 10, maxLength: 1000, description: 'Requested evaluation purpose, e.g. Verify the confused reaction after revising the sales tone.' }
            }, required: ['mediaPath', 'direction', 'requestedBy', 'reason']
        }
    },
    {
        name: 'storyboard_read',
        title: 'Read storyboard sequences and shots',
        annotations: HINT.local,
        description: `Use it to inspect sequenceReview.cutReview.groups. Edit sequences with storyboard_sequence and expectedSha256.
Match shot.techniques:[{id,reason}] to camera, size and angle using techniqueCatalog.
Check videoPromptScope, authoring.nextTask, nextRole and validatedRevisions. Use prompt_read and prompt_write for generation text. Before scenes.js exists, read production_workflow status. Use level=outline for edits or level=full for raw shots. Use level=summary to look up short shot rows, or only named fields, of chosen shots or scenes.
Check character access in knowledge.checks. Trace the opening question, payoff and optional cliffhanger in scenarioContinuity.promiseCoverage. scenarioContinuity.delivery lists unvoiced delivery notes. Compare source speech in scenarioContinuity.dialogue, editorial ranges in sequenceGroups and shot bindings in pictureCoverage. Each dependency names its scenario evidence, picture, shot and written performance.
audienceSpotting lists scene decisions, reasons and missing or conflicting cues. A use plan may include perspective, shift and exit. Read level=shots for timing and music or catalog sources.
level=direction shows shot order, framing and lengths. sceneCameraRanges groups each move by part and shot range. Compare heldBeats (action, lines, framing, held.copiedReason) with movingBeats (move, cue, path, landing). sceneExits pairs departing and arriving pictures and sound with part joins, timing and source. Read sceneExitFindings before handoff.
accentReview pairs action and dialogue with speed ramps and impact shakes. Compare with normal motion. Record cues in shot_icons.shots[].accents.
Do NOT validate here. Run storyboard_check. Without window.STRUCTURE, inspect unplacedShots.

For inspection, the default includeContext:true adds reviewContext.story (STORY), production (PRODUCTION) and document (SB_DOC: characters, props, setting and recorded reviews). shotId adds selectedShot with the raw shot, scene and previous/next shot IDs while preserving the whole flow. Referenced asset paths are authored locators, not proof the files exist or have been viewed. inspection.mediaViewed is always false; evidenceStatus is not_verified. Read assets and run their contract checks before declaring continuity or a current review pass.

runtime identifies the loaded module and disk hash, excluding dynamic helpers. Reconnect after changes. imageFraming tracks staging/performance and generated-prompt provenance separately from pixel inspection.

sceneVideoTiming sums the ordered generated shots per scene and reports the selected API, model and single-request ceiling. A split_required result identifies the scene and its members.
boundaryReview (shot-boundaries-v1) records playback joins, full performance, camera and incoming transitions. sceneBoundaries pairs the outgoing and incoming actions with location IDs, continuous-time cues, combinedSeconds, the shared model ceiling (maxSeconds) and combined speakers. Review before making images. Signals are unreviewed. Inspect splice edits (incoming:null). After edits audit lines, acting, references and outer joins.

Includes videoTiming for generated shots: selected route, planned source coverage, frame grid, maximum seconds, and fits/split_required/timing_unknown/limits_unknown. This is not measured speech or output duration. boundaryReview.shots[].performanceTiming times a line nobody timed from its syllables in the board's language (STORY.language; speechRate "uncalibrated" outside Korean, whose rate alone was measured) and gives storedExcessSeconds: the seconds the stored duration holds beyond its lines and timed actions, which a native-speech clip (MSR) plays as silent acting around the line.

Returns: JSON — { file, mediaBaseDirectory, sha256, version, format, shots, sequenceReview or legacy storyCycles, sequences[…scenes[…shots]], unplacedShots, splicedShots (broll · outro), playback (insertion order), unscheduledShots, propSheet?, inspection, runtime, imageFraming, boundaryReview, sceneVideoTiming, videoTiming, videoPromptScope, reviewContext?, selectedShot? }.`,
        inputSchema: {
            type: 'object',
            properties: toMcpJsonSchema(storyboardReadSchema).properties,
            required: ['path'],
        },
    },
    {
        name: 'story_intensity_plan',
        title: 'Plan dramatic tension and escalation',
        annotations: { readOnlyHint: true, openWorldHint: false },
        description: `Plan how a story's existing conflict escalates and changes a choice.

Use while drafting or revising a synopsis or storyboard, including requests for "자극적인 전개", "긴장감", or higher stakes. Pick the principal pressure and the level the premise can carry. Use story_catharsis_plan to choose how the pressure pays off and story_sequence to write a settled sequence.

Returns JSON with the audience question, setup, escalation, choice, visible consequence, pacing and fit guidance. The author adapts the beats to the supplied situation.`,
        inputSchema: zodToJsonSchema(storyIntensitySchema, { $refStrategy: 'none' }),
    },
    {
        name: 'story_catharsis_plan',
        title: 'Plan a cathartic story payoff',
        annotations: { readOnlyHint: true, openWorldHint: false },
        description: `Plan a payoff for the specific frustration the story creates.

Use while drafting or revising a synopsis or storyboard, including "사이다 전개", "통쾌한 결말", "참교육", or catharsis. Filter by the desired change or choose a specific pattern. Use story_intensity_plan for escalating pressure, story_emotion_plan for moving bonds or loss, and story_sequence to write a settled sequence.

Returns JSON with matching patterns in catalog order (all 15 if no filter), each with an ID, goal tags, setup, turn, visible payoff and pitfall, plus pacing and fit guidance. The author adapts the selected pattern to the supplied situation.`,
        inputSchema: zodToJsonSchema(storyCatharsisSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'story_emotion_plan',
        title: 'Plan emotional resonance and moving turns',
        annotations: { readOnlyHint: true, openWorldHint: false },
        description: `Plan earned emotional resonance around a bond, loss, memory or quiet choice.

Use while drafting or revising a synopsis or storyboard for "감동적인 전개", "눈물", "여운", or moving turns without melodrama. Choose a specific archetype or omit it to compare all 10. Use story_intensity_plan for escalating pressure, story_catharsis_plan for satisfying redress, and story_sequence to write a settled sequence.

Returns JSON with matching archetypes in catalog order (all 10 if unfiltered), each with an ID, audience realization, nearest-neighbor distinction, setup, turn, response and pitfall, plus pacing, melodrama checks and fit guidance.`,
        inputSchema: zodToJsonSchema(storyEmotionSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'story_sequence',
        title: 'Write storyboard sequences (story step 1 of 3)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `The first storyboard step after the scenario is settled writes only the story, in three layers: story_sequence → story_scene → story_shot. Each new board inherits the chosen scenario's primaryHookType or requires one of the catalog IDs on this call. Later sequence updates keep the saved type. Use it first: it upserts sequences by id (title · purpose · question · payoff — a payoff outside the sequence's scenes warns), records the episode's opening plan as STORY.opening (skills/storyboard/references/opening-by-format.md) and creates scenes.js as a story-v2 board when it is missing, inside an episode on the FORMAT and PRODUCTION its saved snapshot hands off. A sequence's scene list is filled by story_scene. After the opening image exists, save videoDirection for one scene generation: openingPositions and emotion, plus any essential action, sound or camera. Dialogue stays on its ordered shot cards. Inside an episode the board starts only after the cast is ready, and story_scene and story_shot repeat this check on a story-first board: refused (cast_required) until storyboard/cast.json names at least one character, (cast_source_missing) for an entry whose source is not an existing assets/characters/<id>/identity.md, and (character_panel_missing) for an entry without "voiceOnly": true that lacks its face, front or back sheet panel — make all four panels (face, front, side, back) for new characters with character_manage and character_panel first; an existing sheet missing only side warns (character_side_missing) and waits for the user's decision at shot_image.

Do NOT write scenes, shots, dialogue or pictures here. Characters and lines come after the shot stories (shot_characters → shot_dialogue); camera and image plans after that, through storyboard_apply.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory (data/<channel>/episodes/<topic>/storyboard/) or its scenes.js' },
                primaryHookType: { type: 'string', enum: primaryHookTypeIds, description: 'One primary opening hook for the episode. Inherited from the selected scenario when present.' },
                hookFactors: hookFactorsProperty,
                expectedSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Current scenes.js hash from storyboard_read for sequence edits or a change to the saved hook.' },
                previousPrimaryHookType: { anyOf: [{ type: 'string', enum: primaryHookTypeIds }, { type: 'null' }], description: 'Expected old selection for a deliberate change. Use null to enroll an existing unclassified board.' },
                language: { type: 'string', description: 'The language the story and its lines are written in, as a BCP-47 tag ("en", "ja", "zh-Hans", "es", "fr", "de", "vi", "ko"): the one the user asked for, else the saved languages.speech, else the language the channel already works in (profile, cast voices, earlier episodes), else the language of the user\'s request. Recorded once as STORY.language; a new episode board without it takes the saved languages.speech, and a board that has one or already has shots keeps its language (a different value warns). Line timing reads it.' },
                titlePlan: zodToJsonSchema(titlePlanSchema, { $refStrategy: 'none' }),
                sequences: zodToJsonSchema(storySequenceSchema.shape.sequences, { $refStrategy: 'none' }),
                opening: { type: 'object', additionalProperties: false, required: ['promise', 'firstFrame'], description: 'The opening plan for the board FORMAT and the enabled platforms, recorded as STORY.opening (a new value replaces it). Short-form: one opening for every platform, built for the earliest window (Reels 3 s). Long-form: packaging first, then 0–30 s confirms it and opens a bigger question. Every board write prints a reading of it; nothing is refused.', properties: {
                        promise: { type: 'string', minLength: 1, description: "What the opening commits to, in the viewer's words: the event, doubt or result the episode then pays" },
                        firstFrame: { type: 'string', minLength: 1, description: 'What the first picture shows at 0 s: the subject already in its changed state or mid-action' },
                        title: { type: 'string', minLength: 1, description: 'Long-form: the title the first 30 s confirms' },
                        thumbnail: { type: 'string', minLength: 1, description: 'Long-form: the thumbnail picture the first 30 s confirms' },
                        widen: { type: 'string', minLength: 1, description: 'Long-form: the question bigger than the packaging, opened before 30 s' },
                        reviewWitness: zodToJsonSchema(openingWitnessSchema, { $refStrategy: 'none' }),
                    } },
            },
            required: ['path', 'sequences'],
        },
    },
    {
        name: 'story_scene',
        title: 'Write storyboard scenes (story step 2 of 3)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it after story_sequence to upsert scenes by number with place, time, event and summary. Before choosing pictures, read up to the decision with scenario_check throughEvent. Bind its cause and response using pictureBeats[].scenarioEvents. Read storyboard_read.scenarioContinuity across scenes.

For story-led scenes add turn, charge and out (skills/storyboard/references/story-interest.md). Moving a scene removes it from its old sequence. An unknown sequence raises story_order. Story-first boards share story_sequence's cast checks (cast_required, cast_source_missing, character_panel_missing). Local file only.

Write pictureBeats in viewing order before timing. Show the trigger, choice and result. Combine evidence that fits one picture. Keep an action with its immediate reaction and consequence across shot changes. A silent insert or a different camera setup can stay in the same scene. Before timing a new outline, read each last action into the next opening. Keep an immediate reply or completed gesture in the same scene across shot or lyric changes. A scene is one place, one continuous stretch of time and one event; a new view, speaker or model limit never starts one. Before images, read boundaryReview.sceneBoundaries for joins in the same place and continuous time and flag them on existing boards.

Declare every speaker in stable cast order, including off-screen voices and narration. Use [] for silence. Bind each designated face to its cast member, including a silent lead. For new generated boards choose shotVideoVersion 2 with scenes [] before writing shots. Plan the scene beats in order. Group them with shot_composition_preview. Keep one camera run up to 14 seconds on one shot with ordered descriptions and pictures. Both shot-video versions put cameraWork, opening, action, landing and the model request on each shot. The scene owns shared context.

Only boards without shotVideoVersion have scene camera rows, frames or generation parts. On those boards split a long scene at a completed action or thought. Give each part its own videoDirection and keep the scene number. Use parts:null to remove parts. MiniMax H3 reads referenceContinuity for the scene or part. Use directionDefaults.cameraMoves for travel, cameraHolds for a reasoned hold or cameraRest for the remainder. Read sceneCameraPlans and sceneCameraRanges before planning.

Set render on the scene to choose the production route for all of its shots and parts.

A new scene starts with audienceSound.decision undecided. Set use or none with the dramatic reason. For use, perspective identifies whose experience we hear. The shift names the line or action that reveals a change of feeling or expectation and how the cue follows it. The exit names the beat where it ends. All three notes are optional. Plan and time each chosen effect on its shot with storyboard_apply.audienceEffects.

Set exitTransition on each outgoing scene, including the last. The review shows its icon and reel assembly applies it after the scene’s last shot, across sequences too. For a portrait screen-recording edit, choose cut between scenes and end on the last. For a moving exit after native dialogue, reserve moving picture beyond the final spoken line. Read the final action into the next opening. Cut for an immediate answer or reaction, dissolve to carry an impression, and fade when the story closes or skips an interval. A generated part can enter with an explicit entryTransition, for example a jcut from a listener to a new speaker. Choose end for an ordinary ending.

Do NOT write shots or dialogue here — story_shot comes next.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                expectedBoardRevision: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'For ordered prompt writes, pass validatedRevisions.storyboard from the reviewed handoff.' },
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                sceneCameraVersion: { type: 'integer', enum: [2], description: 'Raise a sceneCameraVersion 1 board to 2 with this write so its scenes can take cameraHolds, cameraRest and micro moves. Unlisted beats keep locking until a scene sets cameraRest. A board never goes back.' },
                shotVideoVersion: { type: 'integer', enum: [1, 2], description: 'Use 2 before the first card for multiple moments per uninterrupted shot of at most 14 seconds. Version 1 raises the whole board to one model call per shot, in a write of its own with scenes []. Each scene keeps what its shots share. Lengths, camera rows, openings, sounds and continuity states move to the shots their calls covered, and parts go. The result lists per scene the shots with no camera work (undecided), those missing a state (unstated) and each continuity sentence a shot already states in other words (statesNotCarried); set them with shot_icons move and shot_prompt. Refused for an episode with video jobs and for a value no shot can take, such as a prompt, a soundtrack, the ending picture of a part or a chosen edit into a part (shot_video_raise_unsupported). A board never goes back.' },
                split: { type: 'object', additionalProperties: false, required: ['beforeShot'], properties: {
                        beforeShot: { type: 'string', pattern: '^s[0-9]{4,}$' }, newSceneNo: { type: 'integer', minimum: 1 }
                    }, description: 'When the user requests a new story boundary (a new place, time or event), split at an existing shot. Include both scene records in scenes. On an ordered episode the implementer writes their prompts after the revised director handoff. An archived board needs both complete prompts in the split. Use the two consecutive playback numbers for the scene records. All following scenes shift forward; shots retain their IDs. A model limit is not a story boundary: generate that scene in parts instead.' },
                scenes: { type: 'array', description: 'Scenes in playback order. Use [] only with shotVideoVersion.', items: { type: 'object', additionalProperties: false, required: ['sequence', 'no', 'place', 'time', 'event', 'summary', 'exitTransition'], properties: {
                            sequence: { type: 'string', description: 'The sequence id this scene belongs to' },
                            exitTransition: zodToJsonSchema(sceneExitSchema, { $refStrategy: 'none' }),
                            no: { type: 'integer', minimum: 1, description: 'Scene number, unique on the board' },
                            render: zodToJsonSchema(sceneSchema.shape.render.unwrap(), { $refStrategy: 'none' }),
                            pictureBeats: zodToJsonSchema(authoredPictureBeatsSchema, { $refStrategy: 'none' }),
                            place: { type: 'string', description: 'One physical filming location. A change of location starts a new scene.' },
                            locationId: { type: 'string', description: 'Location sheet ID shared by the scene’s picture shots.' },
                            time: { type: 'string', description: 'One continuous stretch of time — 낮 · 밤 · 새벽. A card field: it reaches no frame and no soundtrack.' },
                            timeCue: { type: ['string', 'null'], description: 'When the time differs from the scene before: what the viewer sees or hears that tells them — a changed prop, light, clothes with a prop picture of their own, a spoken line. Never drawn text. Show it in the scene’s first shot. Null clears a cue the scene no longer needs.' },
                            event: { type: 'string', description: 'The one thing that happens in this scene' },
                            summary: { type: 'string', description: "The scene's story in one sentence" },
                            turn: { type: 'string', description: 'What flipped between the open and the close' },
                            frames: zodToJsonSchema(sceneFramesSchema, { $refStrategy: 'none' }),
                            speakerReferences: zodToJsonSchema(sceneSpeakerReferencesSchema, { $refStrategy: 'none' }),
                            speakers: zodToJsonSchema(sceneSpeakersSchema, { $refStrategy: 'none' }),
                            directionDefaults: zodToJsonSchema(sceneDefaultsSchema, { $refStrategy: 'none' }),
                            videoDirection: zodToJsonSchema(sceneVideoDirectionSchema.omit({ promptDrafts: true }), { $refStrategy: 'none' }),
                            parts: { type: ['array', 'null'], minItems: 1, description: "Only on boards without shotVideoVersion, generate this scene in parts when it runs longer than one model call or needs more voices than one call binds (scene_duration_exceeded, scene_cast_exceeded name where part B can start). List where parts B, C… start, each at a completed action, reaction or thought. The scene keeps its number, place, time, event and music; the scene's own videoDirection and frames direct part A. Give a later part its own prompt, audio, referenceContinuity or h3Pacing on its videoDirection; it inherits the scene's other direction. null generates the scene in one call again.",
                                items: { type: 'object', additionalProperties: false, required: ['from'], properties: {
                                        from: { type: 'string', pattern: '^s[0-9]{4,}$', description: "First shot of this part: one of the scene's shots after its first, later than the previous part's" },
                                        entryTransition: zodToJsonSchema(partEntrySchema, { $refStrategy: 'none' }),
                                        videoDirection: zodToJsonSchema(sceneVideoDirectionSchema.omit({ promptDrafts: true }).partial(), { $refStrategy: 'none' }),
                                        frames: zodToJsonSchema(sceneFramesSchema, { $refStrategy: 'none' }),
                                    } } },
                            audienceSound: zodToJsonSchema(audienceDecisionSchema, { $refStrategy: 'none' }),
                            out: { type: 'string', description: 'The line or visible action the scene goes out on — it leaves the next thing wanted' },
                            charge: { type: 'object', additionalProperties: false, required: ['open', 'close'], description: 'The value at the open and at the close; ++ or -- deepens the direction the scene opened in', properties: {
                                    open: { type: 'string', enum: ['+', '-'] },
                                    close: { type: 'string', enum: ['+', '-', '++', '--'] },
                                } },
                        } } },
            },
            required: ['path', 'scenes'],
        },
    },
    {
        name: 'story_shot',
        title: 'Write shot stories (story step 3 of 3)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Use it after story_scene to describe the visible story of each shot. On shotVideoVersion 2, preview the scene with shot_composition_preview and save the same draft with expectedSha256 and proposalId. Compare a hold, a shift before the cue and a cut so the deciding change wins the frame. Check the route and 14 s ceiling before comparing calls. Use boundaryBefore for the actual cut reason and moments for changes of action, framing and dialogue. Give each shot an opening and distinct required pictures for decisive changes and results. Use ordered descriptions without per-picture timing. Supply cameraWork and the duration of a staged action when needed. completeScene checks coverage. Earlier formats use pictureBeat and may fill missing cards. Keep stable IDs on revisions. Inspect storyboard_read.pictureCoverage and boundaryReview again after shot_dialogue. Local writing only.

Only for a legacy multi-shot call, use transitionCue on an incoming untimed shot for a model-directed cut within one take. Keep the opening shot of each scene or part free of a cut cue. Use shot_icons for untimed framing and camera moves. On a frame-timed route, use timeline.framing. For an incoming whip_pan or foreground_wipe, write timeline.transitionCue with the direction and landing or the occluding object and reveal. The model gets the cue as prose. Do NOT pass top-level characters, dialogue, narration, camera, visual fields or a title — the input refuses them; a shot's title is on-screen text, which a full_video cut never carries. Once every shot has its story, shot_characters and shot_dialogue come next, then shot_icons; on a board these tools started (STORY.authoring "story-first") storyboard_apply refuses a shot without scene and summary.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                expectedSha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                actionSpec: { type: ["object", "null"], description: "Use null only for a reviewed exit. Repeat the exact resolved actionSpec from composition preview with its proposalId." },
                actionRehearsal: { type: 'object', description: 'Repeat the exact action_rehearse input with boardRevision and initialTracks or resetReason.' },
                preserveAction: { type: 'boolean', description: 'Repeat from preview for an additive edit of an existing continuous scene. Keep all card IDs, summaries and moments.' },
                proposalId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'The approved composition preview for the same ordered shots and board hash.' },
                completeScene: { type: 'integer', minimum: 1, description: 'Check grouped moments on v2. Earlier boards fill missing pictureBeats after binding existing shots.' },
                shots: { type: 'array', description: 'Shot stories in playback order', items: { type: 'object', additionalProperties: false, required: ['scene', 'summary'], properties: {
                            size: enumInput(storyboardVocabulary?.SCALES, 'Choose the opening crop from feel and info. Keep the cue visible and explain the tradeoff in why.'),
                            feel: { ...storyboardShotInput.properties.shot.properties.feel, type: ['string', 'null'] },
                            info: { ...storyboardShotInput.properties.shot.properties.info, type: ['string', 'null'] },
                            why: { type: ['string', 'null'], description: 'Why this crop shows the cue better than another size.' },
                            landing: zodToJsonSchema(landingSchema.nullable(), { $refStrategy: 'none' }),
                            cameraWork: zodToJsonSchema(shotCameraWorkInputSchema, { $refStrategy: 'none' }),
                            moments: zodToJsonSchema(momentsSchema, { $refStrategy: 'none' }),
                            boundaryBefore: zodToJsonSchema(boundaryBeforeSchema, { $refStrategy: 'none' }),
                            guideFrames: zodToJsonSchema(guideFramesSchema, { $refStrategy: 'none' }),
                            motionReferencePaths: { type: ['array', 'null'], items: { type: 'string', minLength: 1 }, minItems: 1, maxItems: 10, description: 'Shot motion files relative to storyboard. Use motion/<shot>-cuboid.mp4 for premium action. Pass null to clear.' },
                            actionGuides: zodToJsonSchema(actionGuidesSchema.nullable(), { $refStrategy: 'none' }),
                            pictureBeat: { type: ['string', 'null'], description: 'Legacy picture beat. On version 2 put beatKey on each moment instead.' },
                            id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id to revise; omit to add a shot' },
                            scene: { type: 'integer', minimum: 1, description: 'The scene number' },
                            place: { type: 'string', description: 'Where the action is filmed. On new boards give each shot its place or locationId. A different place starts a scene.' },
                            locationId: { type: 'string', description: 'Optional location sheet ID. Must agree with the scene and its other shots.' },
                            summary: { type: 'string', description: 'The story this shot tells, in one sentence' },
                            duration: { type: ['number', 'null'], exclusiveMinimum: 0, description: 'On a shot-video board: only the length of a staged action that runs longer than the shot\'s lines; a shot\'s call is sized from its lines, and a shot that states nothing renders the model\'s shortest clip. null removes a typed length. On other boards omit for gateway H3 and use h3Pacing.seconds on the scene or part; set a shot duration or timeline for routes with timed shots.' },
                            referenceImage: { type: 'string', description: 'Shot composition image, relative to the storyboard. On gateway H3, the scene opening can supply the first shot’s picture.' },
                            openingSound: zodToJsonSchema(openingSoundSchema, { $refStrategy: 'none' }),
                            transitionCue: zodToJsonSchema(transitionCueSchema.nullable(), { $refStrategy: 'none' }),
                            timeline: zodToJsonSchema(shotTimelineSchema, { $refStrategy: 'none' }),
                        } } },
            },
            required: ['path', 'shots'],
        },
    },
    {
        name: 'episode_packaging',
        title: 'Compare titles and thumbnails and interpret YouTube reach',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: 'brief(path) reads the episode, title control, restrictions and drafting directions. After episode_cover render, compare(path,plan) previews 1–3 titled tiles with shot evidence. select(path,revision,candidateId,reason,finalCutReviewed?) records a local editorial choice. read(path) checks for drift and returns draft and verified upload fields. diagnose(current,history) compares completed Studio observations by source and cohort in percent units. No uploads, external calls or predicted CTR.',
        inputSchema: zodToJsonSchema(packagingSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'episode_cover',
        title: 'Choose and render the episode cover and thumbnail',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it once the episode has pictures (shot start images or clips) and before publishing, to make the cover and thumbnail every platform shows in grids, search and channel pages. Choose the frame and a short, concrete line beside the title for the intended viewer. Use copy: null when the picture carries the promise. set records the moment, copy and reason in storyboard/cover.json: the source is a frame of an accepted clip or the finished video (kind "frame", the default once video exists), a shot's start image (kind "shot"), or an image this episode generated with image_execute (kind "image", by requestId). render makes the files locally at $0 — output/cover/cover-9x16.jpg (Shorts, Reels, TikTok Studio) or thumbnail-16x9.jpg (long-form, plus up to two variants for YouTube Test & Compare) — with the copy drawn by code in the episode language, crop previews and, for a lettered main cover, a phone-size comparison of the same frame without and with copy. render.json records the measurements. On a story-first board it also copies the main file to output/video/cover.jpg (and thumbnail.jpg on long-form). read reports missing, unreadable (a hand-edited cover.json, with the reason), unrendered, fresh or stale (naming what changed: decision, format, template, font, source, files) and the file each platform's publish call takes.

Do NOT ask an image model to draw the copy, and do NOT promise a moment the episode does not show: pick a shot that is in the cut. Do NOT treat warnings as refusals — they report crops, size and contrast for the author to weigh. A paid background goes through image_plan → image_execute first and is then named here by requestId.

Returns: set — the saved decision, its decisionSha256 and warnings; render — files, previews, measurements and warnings; read — status, changed, files, publish map (stale flagged), platform values still unverified, and the opening plan's title and thumbnail when the board has one. Refuses an unknown shot, a shot without a start image, a frame outside its video, a path outside the episode, an image without a completed receipt, copy no bundled font can draw (cover_font_missing) and variants on a vertical format at set; at render also a source that changed since set, a missing Chrome, a page that did not finish its layout, and a file over a platform limit.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                action: { type: 'string', enum: ['set', 'render', 'read'], description: 'set writes the decision, render makes the files, read reports the state' },
                decision: {
                    type: 'object', additionalProperties: false, required: ['reason', 'source'],
                    description: 'For set: the cover decision',
                    properties: {
                        reason: { type: 'string', description: 'Name the viewer and discovery surface, what in this frame earns a click beside the title, and where the episode delivers that promise' },
                        layout: { type: 'string', enum: ['wide-in-portrait'], description: 'On a portrait cover, preserve a landscape shot edge to edge with optional copy centered just above it. Use for group action or a relationship lost in a vertical crop. Omit for a focus crop.' },
                        source: {
                            type: 'object', description: 'The picture: {kind:"frame", video, seconds, shotId?} | {kind:"shot", shotId} | {kind:"image", requestId} | {kind:"art", file, sha256}. Paths are relative to the episode directory',
                            properties: {
                                kind: { type: 'string', enum: ['frame', 'shot', 'image', 'art'] },
                                file: { type: 'string', description: 'art: approved still filename in storyboard/cover-art/' },
                                sha256: { type: 'string', description: 'art: SHA-256 digest of the PNG or JPEG' },
                                video: { type: 'string', description: 'frame: an accepted clip or the finished video inside the episode' },
                                seconds: { type: 'number', minimum: 0, description: 'frame: the time of the frame' },
                                shotId: { type: 'string', pattern: '^s\\d{4,}$', description: 'shot: the shot whose start image is used; frame: the shot the frame belongs to' },
                                requestId: { type: 'string', description: 'image: the image_execute request' },
                            },
                            required: ['kind'],
                        },
                        focus: { type: 'object', additionalProperties: false, required: ['x', 'y'], description: 'The subject point in the source, 0–1 from the left and top; crops keep it and the copy goes to the other side. Default the centre',
                            properties: { x: { type: 'number', minimum: 0, maximum: 1 }, y: { type: 'number', minimum: 0, maximum: 1 } } },
                        copy: { type: ['object', 'null'], additionalProperties: false, required: ['text'], description: 'The cover copy, or null for none. Long-form 2–4 words, short-form 1–3 (Japanese and Chinese count characters: 12 and 8); it adds to the title instead of repeating it',
                            properties: { text: { type: 'string' }, emphasis: { type: 'string', description: 'One part of text drawn in the accent colour' }, caption: { type: 'string', description: 'Lower title for a channel using stacked-headline. Defaults to the unnumbered board headline.' }, placement: { type: 'string', enum: ['top-center', 'left', 'right', 'lower-left', 'bottom-band', 'foot-left'], description: 'Use top-center for a top headline. Other positions require a free landscape layout.' },
                                font: { type: 'string', enum: ['paperlogy', 'pretendard', 'blackhansans'] },
                                accent: { type: 'string', enum: ['gold', 'lime', 'ice'] },
                                shade: { type: 'boolean', description: 'Darken the background under a foot-left line with a gradient.' },
                                tileMaxPx: { type: 'integer', minimum: 10, maximum: 22, description: 'Cap the fitted font size at 160 pixels wide on a free landscape layout.' } } },
                        language: { type: 'string', description: 'The copy language; defaults to the episode language (STORY.language)' },
                        variants: { type: 'array', maxItems: 2, description: 'Long-form only: up to two more thumbnails for YouTube Test & Compare, each overriding source, focus or copy',
                            items: { type: 'object', additionalProperties: false, properties: { source: { type: 'object' }, focus: { type: 'object' }, copy: { type: ['object', 'null'] } } } },
                    },
                },
            },
            required: ['path', 'action'],
        },
    },
    {
        name: 'story_music',
        title: 'Decide each scene\'s music (music spotting)',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it once the lines are written (shot_dialogue) to decide, scene by scene, where music plays and where it stays out. Read intentTrace.rows for shot feel, discovery order and sounds. Keep one span across cuts when the same question continues. For shared or recorded edits use replacePassages with boardSha256 as expectedBoardSha256. Attach a pending recording with auditions for every use, including zero. Read the report's direction first: it is what the user already said about music on this channel. Then define the cues (musical direction for an episode cue, or a channel bed named as an asset). Choose each cue's sound for this episode: direction.style names the idiom of its place, period and genre and opens the music brief, and the report's earlier lists what the channel's latest scored episodes used. Where a passage needs words, give the cue lyrics and direction.vocal and keep its span off spoken lines. Name what each new cue does in identity.roles: underscore is a bed behind the scene, under dialogue or joining scenes; feature leads a stretch without lines from the front; leitmotif returns with a named person, faction or event; ostinato repeats one figure while tension, a chase or a countdown builds; stinger marks one reversal, discovery or shock on a measured action or word, so before a take exists plan it as an audience effect (storyboard_apply.audienceEffects). Give every scene one decision with its reason: native for an existing scored H3 take, score with a selected recording, or none. Scenes that follow each other can share one unbroken span. For a score name perspective and audienceChange. Supply trigger with start and end anchors (shot boundaries before a take exists, measured seconds after) or explicitly choose coverage whole_scene. An entrance that plays other bars than the cue's opening names them in section before the recording exists; sourceStartSeconds starts it there once it does. Called with path alone it reports and writes nothing.

Do NOT leave a scene without a decision because silence is the default — a scene nobody decided reads undecided, and the report marks payoff and turn scenes. Do NOT name another episode's file as a cue: an original cue is generated for this episode after the user authorizes the spend. For separate beats in one scene, give each an id, trigger and measured start/end; repeat its id to update only that beat. Use gain points for a release under a specific word. Compare the selected excerpt with the dry scene.

Returns: the file written or not, counts, findings (! violation · warning), and the spotting report — each scene's decision, cue and mismatch, what each span plays over (plays: whether it is planned on whole shots or measured, the shots it opens and closes on, the spoken lines under it, the bars it asks for and the fades written with it), the spans still planned, the undecided scenes, the cues with their local working brief (aceBrief; music_plan composes the reviewed provider prompt from direction and turns), the saved direction, which clock the lengths stand on (clock), earlier episodes' cues (earlier) and unspoken stretches no undecided scene has spotted (withoutLines). Once the takes are joined, pass the watched film's receipt as film: each passage then carries filmSeconds and its clock, and an audition needs no typed clock.`,
        inputSchema: zodToJsonSchema(storyMusicSchema, { $refStrategy: 'none' }),
    },
    {
        name: 'story_cliche',
        title: 'Record the clichés an episode uses',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it once the board exists (after story_sequence) to record which researched clichés the episode's story uses, and again once scenes are written to attach them to scenes. Read the report's mode first. apply (drama, comedy, romance, or a channel that saved production.clicheUse "on"): while casting, writing the synopsis and writing scenes, choose clichés for what the story needs — candidates come from \`node skills/storyboard/references/cliches.js pick --need …\`, never from reading the whole catalogue — and record each with its catalogue id, the scenes or character it sits on and shift, the one thing this episode changes about it. offer (every other type): record candidates with offered:true, present them with the scenario and apply only what the user picks, recording those with basis "user". Record none with its reason when the story is better without one. Called with path alone it reports and writes nothing.

Do NOT pass basis "user" for a choice the user did not make; on an offer or off episode an applied cliché without it is refused (cliche_user_choice). Do NOT write window.CLICHES through storyboard_apply — this tool owns the record (cliche_record). Do NOT copy the words of a quoted line, and do NOT keep a caution entry (coercive or graphic staging) unless the story treats the act as wrong or the user asked — the report warns. A use sent again keeps the fields you omit, except offered, which is stated on every write.

Returns: the file written or not, counts, findings (! violation · warning), and the cliché report — mode and why, the decision (undecided · use · none · offer), the applied and offered uses, entries an earlier episode of the channel already used, scene references that no longer exist, and uses that sit in the story without the user's pick on an episode that only recommends.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                uses: { type: 'array', minItems: 1, description: 'Clichés to add or revise, keyed by catalogue id (or by name outside the catalogue)', items: { type: 'object', additionalProperties: false, properties: {
                            id: { type: 'integer', minimum: 1, description: 'The catalogue number cliches.js pick printed, e.g. 45. Omit for a cliché outside the catalogue and give name' },
                            name: { type: 'string', maxLength: 120, description: 'Its name in the story language; the catalogue name when omitted. Required without id' },
                            need: { type: 'string', enum: ['meet', 'bind', 'obstacle', 'secret', 'reveal', 'parting', 'reunion', 'closeness', 'outburst', 'status', 'payback', 'danger', 'rule', 'setting', 'closing', 'relief'], description: "The job it does in this story; the catalogue entry's first need when omitted" },
                            scenes: { type: 'array', minItems: 1, items: { type: 'integer', minimum: 1 }, description: 'Scene numbers it sits on, once story_scene wrote them' },
                            character: { type: 'string', description: 'The cast id a character-type cliché describes, e.g. "mina"' },
                            shift: { type: 'string', maxLength: 300, description: 'The one thing this episode changes about it — who does it, what it costs, when, or who knows — in one sentence. Omit when it is played as the catalogue describes' },
                            offered: { type: 'boolean', description: 'true records a recommendation that is not in the story yet. Stated on every write: omitted means applied' },
                        } } },
                remove: { type: 'array', minItems: 1, items: { anyOf: [{ type: 'integer', minimum: 1 }, { type: 'string' }] }, description: 'Recorded uses to drop, by catalogue id or by name' },
                none: { type: 'string', maxLength: 300, description: 'Records that this episode uses no cliché, and why, in one sentence. Replaces the whole list; give it alone' },
                basis: { type: 'string', enum: ['user'], description: 'The user picked these from a recommendation or asked for clichés in this episode. Required to apply one on an offer or off episode' },
            },
            required: ['path'],
        },
    },
    {
        name: 'shot_characters',
        title: "Set each shot's characters (step 2: characters, then lines)",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it once every sequence, scene and shot story is written (story_sequence → story_scene → story_shot): set who from the episode cast is on screen in each shot, with the subject first, or [] when nobody is. It writes visual.character and keeps a kept character's scope. A character who leaves a shot keeps their lines, now off_screen, with a warning, and their sheet panels leave visual.references; a start image made for the old cast is flagged for shot_image. Refused (story_order) while the story has a gap — a sequence without scenes, a scene without a shot or summary, a shot without its story — and for an id outside the episode cast (cast_unknown) — storyboard/cast.json alone on a story-first board, which repeats story_sequence's cast check (cast_source_missing, character_panel_missing), plus SB_DOC.characters on an older board — or one marked voiceOnly there (cast_voice_only). Local file only; no image, speech or prompt.

Give each listed character an expression: what their face and body show in this shot, read from the scene's situation (what just happened and what is at stake), since the one-sentence shot story names an action and not a feeling. Write visible cues — brows, eyes, mouth, shoulders, hands — and no emotion label alone: "worried" leaves the face to the model, and a model with no cue draws a pleasant face. The silent listener gets one too. shot_image and video_plan read these words when the user requests images or video, and shot_image warns (expression_missing) for a face without one. English only (image_prompt_language); a character outside the shot is refused (shot_expression_unknown).

A shot may carry lines from several of its characters; the selected video model limits how many pinned voices one render takes, and video_plan reports a scene over it (scene_render_voice_limit). bystanders lists cast members also in view without an on-screen line — the listener's friend at the table, the child beside the coach. extras describes unnamed people in English (how many, what they look like, what they are doing). shot_image draws bystanders from their face and front panels and extras from the words; bystanders have no separate video input unless a reference explicitly names them. Refused: a bystander who is also a character (shot_bystander_listed), a bystander with an on-screen line (shot_bystander_speaks), non-English extras (image_prompt_language).

Every board write answers with the board first, as counts: people in frame, shots with and without a line, sizes, the widest shot of each scene. They are counts, not targets.

Do NOT list a narrator who is never seen in characters or bystanders — an off-screen narrator speaks through shot_dialogue. Lines come next, through shot_dialogue.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                shots: { type: 'array', minItems: 1, description: 'Shots to set', items: { type: 'object', additionalProperties: false, required: ['id', 'characters'], properties: {
                            id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id' },
                            characters: { type: 'array', uniqueItems: true, items: { type: 'string', description: 'Character id from the episode cast' }, description: 'On-screen principal characters, subject first; [] for nobody' },
                            expression: { type: 'object', additionalProperties: { type: 'string', minLength: 1 }, description: 'Visible state of each listed character as the shot opens, by character id, in English physical cues, e.g. {"na-ri":"brows drawn together, eyes wide and searching, lips pressed shut, shoulders raised"}. Read it from the scene\'s situation, not the one shot sentence; include silent listeners and bystanders. An earlier entry stays when omitted.' },
                            bystanders: { type: 'array', uniqueItems: true, items: { type: 'string', description: 'Character id from the episode cast' }, description: 'Cast members also in view without an on-screen line. The start image draws them from their sheet panels. A separately designated video reference can identify a silent participant. An earlier list stays when omitted; [] clears it.' },
                            extras: { type: 'string', description: 'Unnamed people in the frame, in English: how many, what they look like, what they are doing, e.g. "six children in orange bibs chasing a ball across the pitch". An earlier text stays when omitted; "" clears it.' },
                        } } },
            },
            required: ['path', 'shots'],
        },
    },
    {
        name: 'shot_dialogue',
        title: "Write each shot's lines by character",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Write attributed lines in performance order after shot_characters. On shotVideoVersion 2 preserve words, speaker and delivery. Keep a reply in the same view while its deciding change wins the frame and the route and 14 s ceiling allow it. Legacy cards retain their speaker and sentence boundaries.

Before writing, read the exchange in order from each speaker's current knowledge: who hears this, what earlier event triggers it, and what response does the speaker want now? A future proposal or scene outcome cannot motivate an earlier reply. Set the actual addressee in performance.to through storyboard_apply; do not assume every line addresses the audience. Use check-story.js --text/--map for review so listeners and event order survive export. See storyboard's causal-dialogue reference. This guidance is editorial, not an automated judgment of meaning.

Use it to write a shot's lines in spoken order, each attributed to a character from the episode cast. The given lines replace the shot's lines; [] makes it silent. Use an attributed entry for every turn, including off-screen dialogue, narration and private thoughts. Silent listeners may remain visible. The selected video model limits the pinned voices of one render, which video_plan reports (scene_render_voice_limit). Choose the picture's evidence independently of who speaks: a purposeful listener reaction, hand insert, POV or spatial view can carry off_screen physical speech with the same speaker and addressee. Retain visible body parts in the cast and set delivery explicitly; do not default a hand-only speaking character to on_screen or call physical speech voiceover. Set each resulting shot's size and angle with shot_icons. For a private thought set voiceoverKind to inner_thought and use the character's speaker id. Include the exact words and delivery in the native video soundtrack. After writing the complete scene, inspect every storyboard_read.boundaryReview join against an uninterrupted performance, merge only redundant boundaries and compare revised performance duration with videoTiming. Report unsupported voice combinations before generating and preserve all original words. Delivery defaults to on_screen for one of the shot's characters and voiceover for anyone else — a narrator is a character who speaks without being seen. A line with a known id keeps its acting and audio binding, and changed text makes that audio stale. Refused (story_order) before the shot's characters are set and for an on_screen speaker outside them; an unknown speaker is cast_unknown, and a story-first board repeats story_sequence's cast check (cast_source_missing, character_panel_missing). Local file only; no audio, image or prompt is generated.

Every spoken turn needs acting.direction, including off-screen lines, narration and thoughts (shot_acting_required). Translate the scenario note into a short English performance cue. Without a note, choose an audible change in pace, emphasis or breath from the speaker’s immediate intent. Keep the original words in tts. One missing cue blocks the whole write.

Do NOT write a line the approved scenario does not give: where it reports that someone speaks without the words, write no line for that moment — stage it so the words are not needed (the listener's face, the speaker's back, distance) or ask. Keep speech in the video model’s native soundtrack. Do NOT write icon attributes or visual plans; shot_icons comes next, then storyboard_apply.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                shots: { type: 'array', minItems: 1, description: 'Shots whose lines to write', items: { type: 'object', additionalProperties: false, required: ['id', 'lines'], properties: {
                            id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id' },
                            lines: { type: 'array', description: 'Every line in spoken order; [] for a silent shot', items: { type: 'object', additionalProperties: false, required: ['speaker', 'tts'], properties: {
                                        id: { type: 'string', description: 'Stable line id to revise; omit for a new line' },
                                        scenarioLine: { type: ['string', 'null'], minLength: 1, description: 'Event key of the spoken line in pictureBeats[].scenarioEvents. Omit to keep it when id, speaker and words match. Null clears it.' },
                                        sentenceId: { type: 'string', description: 'Source sentence shared by fragments' },
                                        spokenSeconds: { type: 'number', exclusiveMinimum: 0, description: 'Measured or rehearsed delivery including internal pauses' },
                                        speaker: { type: 'string', description: 'Character id of the speaker' },
                                        to: { type: 'string', description: 'Actual listener ID, self, audience or unidentified. Use an audible delivery for another character.' },
                                        audience: { type: ['object', 'null'], additionalProperties: false, properties: { speaker: passageProperty, listener: passageProperty },
                                            description: 'Speaker and listener labels recognizable now. Null clears both. Omit secret identities.' },
                                        tts: { type: 'string', description: "The spoken line, in the video's language" },
                                        sub: { type: 'string', description: 'Written notation when it differs from tts' },
                                        voiceoverKind: { type: ['string', 'null'], enum: ['inner_thought', null], description: 'Private thought in the character voice. Implies voiceover delivery. Null clears the designation.' },
                                        delivery: { type: 'string', enum: ['voiceover', 'on_screen', 'off_screen'], description: 'on_screen needs the speaker among the shot\'s characters' },
                                        acting: { type: 'object', required: ['direction'], additionalProperties: false, description: 'Describe how to say this line in English. Omit acting only to reuse a valid direction by line ID.', properties: {
                                                ...ACTING_PROPERTY.properties,
                                                context: { type: 'string', minLength: 1, maxLength: 1000 }, intent: { type: 'string', minLength: 1, maxLength: 1000 }, emotion: { type: 'string', minLength: 1, maxLength: 1000 },
                                                vocal: { type: 'string', minLength: 1, maxLength: 1000 }, visual: { type: 'string', minLength: 1, maxLength: 1000 },
                                                leadInSeconds: { type: 'number', minimum: 0, maximum: 5 }, tailOutSeconds: { type: 'number', minimum: 0, maximum: 5 },
                                            } },
                                    } } },
                        } } },
            },
            required: ['path', 'shots'],
        },
    },
    {
        name: 'shot_icons',
        title: "Set each shot's icon attributes (step 3)",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Group all ready shots in shots[] after assigning story and characters (story_shot → shot_characters), normally after shot_dialogue, to set its size, angle, opening view, move, optional focus and depth, frame plan and any edit between separate cards. Local file only; generates no media. Do NOT generate images or video here.

For motion_html, use shots[].motionGraphic for each shot’s design. Choose the medium with storyboard_scene. Read shot-view.md and storyboard_read.techniqueCatalog for the visible subject, crop, viewpoint and reason.

Set feel (viewer response) and info (discovery). Set view with subject, crop, mode and reason (optional perspective + perspectiveDetail when motivated). Give why for size and view.reason for viewpoint. Missing reasons are advisory. Use landing for the final subject and crop. Subject and crop are English provider text. This view supersedes old opening framing, rear/pov flags and viewpoint/framing techniques in image and video prompts. Left/right name the visible side of the subject; angle controls height. Set subjectId for a blocked actor or set object; ots needs a different viewerId plus subjectId or target, pov only viewerId. Built-set body inserts/ecu need target with the staged world point and vertical span; objects use subjectId. Use storyboard_apply for blocking and closing camera endpoints.

Omit depth by default, including on close-ups. Add it only when focus or simultaneous clarity across planes serves feel and info. For a rack focus, match depth.focus to focus.from and give focus.to and focus.on in English.

Size is distance (els … ecu). Record single/two/three/group in arrangement and insert/reaction/cutaway in cutRole. Set size and view.crop together when changing the crop. Person shots keep anatomical size boundaries even with a view; set view.subjectType to object or detail when the subject is a prop or body detail despite a character being in the cast. A whole face is a person, not a detail. Explicit contradictory crop declarations fail image planning with shot_framing_conflict. Composition labels two/three/ots/pov/back/cutaway/reaction carry no crop; new boards use a distance with view. The catalogue includes guidance for adjacent shots and vertical framing.

Set move per shot on shotVideoVersion 1 or 2. Only scene-owned cameras use directionDefaults.cameraMoves. On still_camera, move is a still effect. Legacy shot moves synchronize visual.camera.movement. Route changes drop the old route's movement. A different move replaces its speed, extent, target, cue and landing. Reapplying the same move keeps the supplied details. Video moves take slow/steady/fast and an English target; rack focus takes English from/to subjects. accents lays camera.speed-ramp or camera.impact-shake over the move, each with the English moment it fires on; they reach the video prompt as one sentence each, and a hero landing is camera.static + angle ground + an impact shake on the landing. A new size without why drops the old why. A still hold is deliberate, not an unset move.

Explain the size in why and viewpoint in view.reason. A shot-owned camera.static needs its own hold reason. A new route or frame mode without a reason drops the old one. Frame reference means MSR. Changing away from first_last removes the end-image binding; switching to/from reference updates panel use. Camera/view/size/depth/focus changes warn to remake existing images; video_plan compiles current attributes when video is requested. Use next only for separately assembled cards. Use story_scene.exitTransition for the outgoing scene edit and story_shot.transitionCue inside a generated take. Omitted attributes stay unchanged.

storyboard_read level:"direction" counts the plan.

Refused: missing story/characters (story_order), invalid attributes, incompatible move/focus for the route, non-English prompt targets, or an invalid transition. Returns: written file, counts and findings (! violation · warning).`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                shots: { type: 'array', minItems: 1, description: 'Shots to set; omit an attribute to keep it', items: { type: 'object', additionalProperties: false, required: ['id'], properties: {
                            id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id' },
                            render: { ...zodToJsonSchema(sceneSchema.shape.render.unwrap(), { $refStrategy: 'none' }), deprecated: true,
                                description: 'Legacy input. A conflicting scene decision is refused. Use storyboard_scene or storyboard_apply.scenes to change the route.' },
                            motionGraphic: { anyOf: [storyboardShotInput.properties.shot.properties.motionGraphic, { type: 'null' }], description: 'For a motion_html scene, direct this shot with a type, viewer intent, evidence and ordered visible beats. Null clears this plan.' },
                            size: enumInput(storyboardVocabulary?.SCALES, 'Choose the opening crop from feel and info. Keep the cue visible and explain the tradeoff in why.'),
                            feel: { ...storyboardShotInput.properties.shot.properties.feel, type: ['string', 'null'] },
                            info: { ...storyboardShotInput.properties.shot.properties.info, type: ['string', 'null'] },
                            why: { type: ['string', 'null'], description: 'Why this crop shows the cue better than another size.' },
                            landing: zodToJsonSchema(landingSchema.nullable(), { $refStrategy: 'none' }),
                            space: { type: 'object', additionalProperties: false, properties: { line: { type: ['string', 'null'], minLength: 1 }, layout: { type: ['string', 'null'], minLength: 1 }, facing: { type: ['string', 'null'], minLength: 1 } },
                                description: 'Update axis line and optional screen layout/facing notes. A neutral view clears the previous line.' },
                            light: { type: ['string', 'null'], minLength: 1, description: 'Light as this shot opens, in English, when it differs from the scene lighting. Replaces it for this shot only. Null returns to the scene.' },
                            composition: { anyOf: [compositionInput, { type: 'null' }] },
                            framing: zodToJsonSchema(shotIconsSchema.shape.shots.element.shape.framing.unwrap(), { $refStrategy: 'none' }),
                            lighting: { anyOf: [zodToJsonSchema(shotLightingSchema, { $refStrategy: 'none' }), { type: 'null' }], description: 'Structured physical lighting contract for this shot (inherit_scene, angle_and_exposure, or motivated_change). Pass null to clear.' },
                            lineNeutral: { enum: [true, null], description: 'A measured view on the axis. Clear with null.' },
                            lineCrossing: { anyOf: [storyboardShotInput.properties.shot.properties.lineCrossing, { type: 'null' }],
                                description: 'Name both sides and explain the change. For neutral use the bridge ID or board number.' },
                            arrangement: { type: ['string', 'null'], enum: ['single', 'two', 'three', 'group', null] },
                            cutRole: { type: ['string', 'null'], enum: ['insert', 'reaction', 'cutaway', null] },
                            soundPerspective: { type: ['string', 'null'], enum: ['near', 'full', null], description: 'Shot listening perspective, independent of optical depth. Null restores the scene default.' },
                            optics: { type: ['object', 'null'], additionalProperties: false, properties: { lensMm: { type: 'number', exclusiveMinimum: 0 }, fStop: { type: 'number', exclusiveMinimum: 0 }, focusDistanceM: { type: 'number', exclusiveMinimum: 0 } } },
                            angle: enumInput(storyboardVocabulary?.ANGLES.filter(angle => angle !== 'over'), 'Camera height or pitch preset (eye, shoulder, hip, knee, ground, low, worm, high, bird, overhead, or legacy dutch). Set over the shoulder in view.mode.'),
                            rollDeg: { type: ['number', 'null'], minimum: -35, maximum: 35, description: 'Optional horizon roll in degrees around the optical axis (+ clockwise, - counterclockwise), 0.5 to 35 in magnitude. Composes orthogonally with any angle (e.g. angle:"low" + rollDeg:15). Pass null to clear.' },
                            view: shotViewInput,
                            backgroundPlate: { type: ['string', 'null'], description: 'Local, camera-matched background image for this shot. Pass null to return to the location sheet.' },
                            backgroundView: { type: 'string', enum: ['front', 'back'], description: 'Opening direction relative to the location sheet: front is the establishing view, back is the opposite side. Saves visual.camera.backgroundView; omitted keeps the choice, initially front. Independent of the subject view.' },
                            move: { type: ['object', 'null'], additionalProperties: false, required: ['id'], description: 'For a reveal, compare a hold or straight pullback with a short arc past a shoulder or a rise over an obstruction. Name the cue, path and stopping view that leave the next shot its discovery. On a video shot null clears the override and restores the scene camera default. On a shot-video board (STORY.shotVideoVersion 1 or 2) this is the shot\'s own camera work and every generated shot states one: a full move with on, target, path and end, a micro move (amplitude micro with on and target, and scale on a dolly), or {id:"camera.static", reason} for a held frame. There null and a hold without its reason are refused (shot_camera_required, shot_camera_work).', properties: {
                                    id: { type: 'string', enum: [...cameraMoves, ...stillCameraEffects], description: 'A camera technique from the catalogue, or a still_camera effect. On a shot-video board this is the shot\'s camera work. On other boards a generated scene-owned move goes in storyboard_scene.directionDefaults.cameraMoves.' },
                                    reason: { type: 'string', description: 'Why the camera moves this way in this shot. Required for every move and still effect; camera.static may go without one, except on a shot-video board, where a held frame states why the audience stays in it' },
                                    on: { type: 'string', description: 'Action, sound or line that starts this camera move, in English' },
                                    dollyDirection: { type: 'string', enum: ['in', 'out'], description: 'Physical camera travel for camera.dolly-zoom. In pairs a dolly in with a zoom out. Out pairs a dolly out with a zoom in.' },
                                    end: { type: 'string', description: 'The landing of this video shot in English: what remains visible when its camera move ends.' },
                                    path: { type: 'string', description: 'English screen direction for this moving video shot. Describe camera travel relative to the subject, what stays framed and what slides past or comes into view. Use on for the initiating beat and end for the final composition.' },
                                    amplitude: { type: 'string', enum: ['small', 'medium', 'large', 'full', 'micro'], description: 'Extent of a moving video shot, independently of its speed. Omit when the target or landing already defines it. On a shot-video board: full (the default) or micro, a barely noticed move.' },
                                    scale: { type: 'number', minimum: 0.9, maximum: 1.1, description: 'On a shot-video board, the end scale of a micro dolly. Its second composition is cropped from the shot picture.' },
                                    target: { type: 'string', description: 'What the move is aimed at, in English on a video cut: what it pushes toward or pans and tilts to, or the person it follows, circles or rises above — the prompt reads "pushes in toward <target>", "follows behind <target>". A blast pushback names the source of the blast, a weapon cam what the projectile flies toward, a relay one-take the fighter it starts with' },
                                    speed: { type: 'string', enum: ['very slow', 'slow', 'steady', 'fast', 'very fast'], description: 'Pace: slow, steady or fast on a video cut; very slow (default), slow, fast or very fast on a still effect' },
                                } },
                            focus: { type: ['object', 'null'], additionalProperties: false, required: ['id', 'reason'], description: 'Focus technique (camera.rack-focus); null removes it', properties: {
                                    id: { type: 'string', description: 'camera.rack-focus' }, reason: { type: 'string', description: 'Which subject hands focus to which, and why' },
                                    fromId: { type: 'string', minLength: 1, description: 'Stable ID in the opening focus marks.' },
                                    toId: { type: 'string', minLength: 1, description: 'Stable ID in the receiving focus marks.' },
                                    on: { type: 'string', description: 'Action, sound or line that cues the focus change, in English' },
                                    from: { type: 'string', description: 'The subject sharp first, in English (the start image stages it in focus)' },
                                    to: { type: 'string', description: 'The subject sharp last, in English' },
                                } },
                            accents: { type: 'array', description: 'Beat accent icons laid over the move; [] removes them. An accent fires on one named moment — the model is asked, not guaranteed, to follow it', items: { type: 'object', additionalProperties: false, required: ['id', 'reason'], properties: {
                                        id: { type: 'string', enum: beatAccents, description: 'camera.speed-ramp (time slows at one moment) or camera.impact-shake (the frame jolts once per impact)' },
                                        reason: { type: 'string', description: 'What the accent does for this beat' },
                                        on: { type: 'string', description: 'The moment it fires on, in English: "the moment the kick lands", "each footfall of the golem"' },
                                    } } },
                            depth: depthInput,
                            frames: { type: 'object', additionalProperties: false, required: ['mode'], description: 'Plan how the model receives images. The review derives T2V, I2V, A2V or V2V from the primary generation input.', properties: {
                                    mode: { type: 'string', enum: ['first', 'first_last', 'reference'], description: 'first = start image · first_last = start and end images · reference = images supplied as references' },
                                    reason: { type: 'string', description: 'Optional. first follows from a silent shot and reference from an on-screen line, so neither needs a sentence; give the reason when the plan is a choice — first_last says what the pinned end frame controls' },
                                    endState: { type: 'string', description: 'first_last: the visible final state' },
                                } },
                            next: { type: 'object', additionalProperties: false, required: ['transition'], description: 'Edit between separately assembled cards. For a scene use story_scene.exitTransition. Within one generated take use story_shot.transitionCue.', properties: {
                                    transition: { type: 'string', enum: ['cut', 'dip', 'dip:white', 'jcut', 'dissolve', 'iris', 'blur', 'zoom', 'push:l2r', 'push:r2l', 'push:u2d', 'push:d2u', 'whip:l2r', 'whip:r2l', 'whip:u2d', 'whip:d2u'], description: 'scenes-schema §scene transition: what moved between the two shots picks the join' },
                                    transitionSeconds: { type: 'number', minimum: 0.08, maximum: 0.8, description: 'Moving joins only; omit for cut, dip and dip:white' },
                                    reason: { type: 'string', minLength: 1, description: 'Why this boundary uses this effect; a plain cut needs none, any other join carries one' },
                                    continuity: { type: 'string', minLength: 1, description: 'What connects the two pictures' },
                                } },
                        } } },
            },
            required: ['path', 'shots'],
        },
    },
    {
        name: 'shot_image',
        title: "Make a shot's start or end image (step 4)",
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        description: `Create a shot image after shot_icons. Finish the scene opener first. Group independent shots as {path,action:"handoff",items:[{id:"s0002",prompt:"Ari waits."}]}. Use one frame selector per ID. handoff prepares host requests only. plan returns plans only. After inspection use action:"complete" with {id,requestId,usedReferenceImages} per item. No batch execution or selection. Read results and retry only unresolved rows.

For a targeted edit use editExisting:true. On staged shots Image 1 is the Blender guide and Image 2 the saved picture; a gpt-image selection takes the saved picture first and the guide second. With faceCharacter the registered face follows both. preserve names details to keep. Size defaults to the saved frame. Omit location and props.
For frame:start, reframe:true with editExisting:true reapplies the saved composition at delivery aspect. Describe the correction in prompt. Inspect the result for stale framing.
If reframing fails, sourceCrop prepares an inspected rectangle as a reference. It must fit the source and match output aspect (image_crop_bounds/image_crop_aspect). Describe action rather than another zoom.

For normal generation, a built set supplies its Blender composition PNG as Image 1 and real place panel as Image 2 (required for every filmed zone on wholeSetVersion 1 when limit > 1; missing, grey survey/staging copies, or overflow refuse location_panel_missing / location_panel_omitted). visual.camera.backgroundView chooses front/back (default front); backgroundPlate selects a shot-specific photo. Without a set, its panel supplies directional geography; missing panels refuse background_view_missing (legacy front-only sheets warn with imageUrl). Conflicting direction refuses background_view_conflict; render failure refuses location_render_failed. Props use frame-specific ledger state; hidden props stay out.

frame:end edits the opening image using the closing composition, story state and final focus. A scene end uses the last shot's saved reference when available. A built set supplies its numeric end camera when available; a moving shot without one warns and follows the prompt's landing. An end image keeps the start's location (location is refused) and records endProps separately.

Nano Banana uses Google Flow in Ego Lite first. Quote any paid fallback with image_execute and wait for explicit approval. Other server routes use the saved budget. Saves a new version under storyboard/images and records visual.frames.start/bg or frames.end, prompt, references and asset bindings. On character_sheet_incomplete ask the user to complete the sheet or continue. Framing contradictions refuse shot_framing_conflict. Flexible-size models use delivery aspect; fixed-size GPT models warn with their supported preset. Revising a start invalidates its old end with a warning; files are preserved. storyboard_read.imageFraming compares the recorded start inputs with the current plan (current/stale/unknown), separately from visual review. Inspect the returned image against the saved size and crop; a matching prompt is not pixel evidence. GPT inputs of mixed PNG/JPEG types become PNG copies.

Inspect storyboard_read. still_camera and generated_video require current Blender and asset evidence. Keep every reference within the saved model’s limits. Never switch silently. For host handoffs save and inspect the output, then complete with the exact requestId, frame and paths actually attached in order. Completion checks saved inputs and output. On shot_image_request_stale or shot_image_input_changed inspect before retrying.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                items: batchItems,
                momentId: { type: 'string', description: 'Choose the picture of an acting moment on a shot-video v2 board.' },
                guideFrame: { type: 'integer', minimum: 1, description: 'One-based index in visual.guideFrames. Compose this row from its English picture or an explicit English prompt and adopt the versioned file into this row’s path. Include the same index on completion. Omit frame and role. To correct only this saved row, include editExisting and an English change prompt.' },
                path: { type: 'string', description: 'The storyboard directory or its scenes.js, e.g. data/channel/episodes/topic/storyboard' },
                id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id, e.g. s0001' },
                frame: { type: 'string', enum: ['start', 'end'], default: 'start', description: 'start: the first image · end: the last image of a first_last shot. On a shot-video board a generated shot has no end image (shot_video_owner): compose a later composition of the same shot as one of its guide frames with guideFrame.' },
                action: { type: 'string', enum: ['generate', 'complete', 'plan', 'select', 'handoff'], description: 'Plan a managed OpenAI frame or select one verified candidate by planId and zero-based index. Complete adopts a host output.' },
                openai: zodToJsonSchema(openaiFrameOptions, { $refStrategy: 'none' }), planId: { type: 'string' }, index: { type: 'integer', minimum: 0, maximum: 9 },
                requestId: { type: 'string', description: 'Exact host handoff requestId for action:complete, e.g. s0001-start-v2' },
                prompt: { type: 'string', description: 'What the frame shows, in English: position, action, gaze and light. A new generation can omit this when the shot has a saved draft for the same frame role. Supply the requested change for editExisting.' },
                usedReferenceImages: { type: 'array', items: { type: 'string' }, description: 'For completion, the ordered paths actually attached to the host image call. Required for new handoffs with reference images.' },
                matchShot: { type: 'string', pattern: '^s\\d{4,}$', description: 'For a new Codex v2 picture, take the cast and wardrobe from the last guide of this earlier shot ID. The current guide controls the framing and visible action.' },
                faceCharacter: { type: 'string', description: 'With editExisting, attach this visible character’s registered face after the saved picture (and after the guide on a staged shot). Keep the wardrobe and composition of the saved picture.' },
                fixOutfit: { type: 'boolean', description: 'With editExisting (without reframe), correct only the clothing or visible build that character_proportion review found different from the approved outfit frame. Attaches that frame and the face. Every other person, the pose and the framing stay.' },
                outfitCharacters: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'With fixOutfit, visible cast IDs to correct; defaults to everyone the saved review found different.' },
                fixProportion: { type: 'boolean', description: 'With editExisting (without reframe), attach each flagged visible character’s approved proportion baseline and face panel to rescale only head-to-body/shoulder proportions while preserving facial identity, outfit and shot composition.' },
                proportionCharacters: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'With fixProportion, visible cast IDs to adjust; defaults to failed/rejected characters from the saved proportion review, or the visible cast.' },
                editExisting: { type: 'boolean', description: 'Edit the saved frame using prompt as the change instruction; save a new version. Omit location and props.' },
                relight: { type: 'boolean', description: 'With editExisting, re-render ONLY the lighting, shadow placement, contrast, eye catchlights and ambient falloff of the saved frame to match the current shot/scene lighting spec while preserving pose, camera framing, identities and wardrobe. Cannot be combined with reframe, sourceCrop, faceCharacter, fixProportion or fixOutfit.' },
                reframe: { type: 'boolean', description: 'With editExisting and frame:start, recompile saved shot size, crop and viewpoint to correct the generated image; prompt gives opening action and correction.' },
                sourceCrop: { type: 'object', additionalProperties: false, description: 'Inspected rectangle in saved source-image pixels, e.g. {x:72,y:64,width:720,height:1280}; requires reframe, in bounds and matching output aspect. Prepared as a reference before GenAI generation.', properties: {
                        x: { type: 'integer', minimum: 0, description: 'Left pixel, e.g. 72' }, y: { type: 'integer', minimum: 0, description: 'Top pixel, e.g. 64' },
                        width: { type: 'integer', minimum: 1, description: 'Crop width in pixels, e.g. 720' }, height: { type: 'integer', minimum: 1, description: 'Crop height in pixels, e.g. 1280' },
                    }, required: ['x', 'y', 'width', 'height'] },
                preserve: { type: 'string', description: 'Details to preserve during editExisting, e.g. Keep the navy blazer.' },
                location: { type: 'string', description: 'SB_DOC.locations id of the place (e.g. studio), for the start image; an earlier choice stays when omitted, and an end image keeps the start\'s place (refused there)' },
                role: { type: 'string', enum: ['shot_reference', 'scene_start', 'scene_end'], description: 'Gateway H3 takes one opening composition. Use scene_start when it includes bystanders and shot_reference on later cards, including the last. Use scene_end for a route with a temporal ending. On a shot-video board every generated shot is its own call and its picture is its own start image: shot_reference is the default there, and scene_start and scene_end are refused, since a scene has no opening or ending picture (shot_video_owner).' },
                bystanders: { type: 'array', uniqueItems: true, items: { type: 'string' }, description: 'Additional cast IDs visible in the opening image. Their portraits condition only this still.' },
                props: { type: 'array', items: { type: 'string' }, description: 'SB_DOC.props ids seen in the frame (e.g. ["cup"]); an earlier choice stays when omitted' },
                acceptIncompleteSheets: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'After character_sheet_incomplete, the cast IDs the user chose to draw without a side view. The episode keeps the answer. Never fill this in without asking.' },
                imageSize: imageTier, size: imagePixels,
                reserveUsd: { type: 'number', minimum: 0, description: 'API reservation estimate in USD, as in image_plan; e.g. 0 for an authorized local run' },
            },
            required: ['path'],
            oneOf: [{ required: ['id'], not: { required: ['items'] }, properties: { action: { enum: ['generate', 'complete', 'plan', 'select'] } } },
                ...shotImageBatchSchema.innerType().options.map(batchVariant)],
        },
    },
    {
        name: 'shot_prompt',
        title: 'Set shot action and cast positions',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        description: `Use it to set structured action, opening and closing state, diegetic sound and inspected speaker positions. Action, states and sound can be set before images. Bind a speaker position to the owning shot’s opening picture. Do NOT pass dialogue or a model prompt. video_plan composes the prompt when video is requested. Returns: updated board and findings.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                expectedBoardRevision: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'For ordered prompt writes, pass validatedRevisions.storyboard from the reviewed handoff.' },
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                id: { type: 'string', pattern: '^s\\d{4,}$', description: 'Stable shot id' },
                start: { type: 'string', description: 'The opening picture before the action, in English: where each person is, which way they face, their hands and what they hold. The start image and the scene video read it' },
                backgroundAction: { description: 'For H3, direct only background people visible in this shot. Give a silent English motion cue with independent gestures, a hold cue saying who stays still and why, or absent when none are visible. Omit to retain, null to clear.', anyOf: [
                        { type: 'object', additionalProperties: false, required: ['mode', 'cue'], properties: { mode: { type: 'string', enum: ['motion', 'hold'] }, cue: { type: 'string', minLength: 1, maxLength: 400 } } },
                        { type: 'object', additionalProperties: false, required: ['mode'], properties: { mode: { type: 'string', enum: ['absent'] } } }, { type: 'null' }
                    ] },
                visibleText: { type: ['array', 'null'], minItems: 1, maxItems: 20, items: { type: 'string', minLength: 1, maxLength: 120 }, description: 'Words the viewer reads on objects in this shot, exactly as its action or moments quote them, e.g. ["레어 아이템"] for: the pane forms "레어 아이템". prompt_write then accepts those board sentences. Never list a line someone says. Describe the object without quotation marks in camera directions. Omit to retain, null to clear.' },
                action: { type: 'string', description: "What happens in the shot, in English: the subjects' movement from the opening picture" },
                motion: { type: ['object', 'null'], additionalProperties: false, required: ['subject', 'visibleChange', 'beats'], description: 'Pass null to clear prior motion. Otherwise replace the subject movement on this card. Name the moving actor, list the visible changes in order and finish with the result. Omit beat times for H3.', properties: {
                        subject: { type: 'string', minLength: 1 }, visibleChange: { type: 'string', minLength: 1 }, beats: { type: 'array', minItems: 2, items: {
                                type: 'object', additionalProperties: false, required: ['state'], properties: { state: { type: 'string', minLength: 1 }, at: { type: 'number', minimum: 0 } }
                            } }
                    } },
                end: { type: 'string', description: 'The closing picture, in English' },
                sound: { type: 'string', description: "Ambient sound and effects, in English; the shot's lines come from shot_dialogue. \"no music\" is added unless it names music — the episode bed is laid in assembly" },
                openingPositions: openingPositionsProperty,
                speakerBindings: { type: 'array', maxItems: 2, description: 'Inspected cast positions in the start image. Only the shot’s speaking character has dialogue.', items: {
                        type: 'object', additionalProperties: false, required: ['speaker', 'screenPosition', 'description'], properties: {
                            speaker: { type: 'string', minLength: 1, description: 'Visible cast id, e.g. hero.' },
                            screenPosition: { type: 'string', enum: ['left', 'center', 'right'], description: 'Position from the viewer perspective, e.g. left; never inferred from Image N.' },
                            description: { type: 'string', minLength: 1, description: 'Short English appearance cue, e.g. the orc in black armor.' },
                        },
                    } },
            },
            required: ['path', 'id', 'action'],
        },
    },
    {
        name: 'storyboard_apply',
        title: 'Write or patch a storyboard with validation',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Patch related fields together with expectedSha256 from storyboard_read or the last committed boardSha256. Send only scenePatches:[{no,patch}], shotPatches:[{id,patch}] or sheetPatches:[{collection,id,patch}] for existing records. Objects merge, arrays replace, null deletes. Keep identity, evidence and approvals intact. For a large change put operations alone in a local name.draft.json (2 MiB max), send patchFile and patchFileSha256 instead of inline changes. Keep path, guards, draft and dryRun outside. Edit the draft in place and rehash it on refusal. After head_moved compare and rebase the delta.

Start episode boards with story_sequence → story_scene → story_shot, then shot_characters, shot_dialogue and shot_icons. Group each stage in its array. Images and videos follow separately. Use sceneExits for outgoing edits and parts[].entryTransition for incoming takes. Address saved shots by ID. Keep positions separate, including insertShots.after:0 for prepending. dryRun:true validates without writing. storyboard_check runs production checks.
storyboard_apply assigns stable shot ids (s0001…) and advances STRUCTURE.nextShotId; preserve those ids and do not edit them by hand.
Set scenes[].render once for all member shots. Shot creation, upserts and inserts expose type, shot.videoDesign, visual.camera and the three plan records shot.eyeline · shot.composition · shot.depth in the input schema. Omit shot.depth unless the shot needs a particular sharp subject or planes. Set listening perspective in sound.perspective, participant arrangement and cutRole separately from size. For a drone shot choose preset:"drone-flythrough", variant:"cinematic" or "fpv", and the trajectory. The preset does not change the episode style or select a paid model.
Do NOT pass a shot's visual plan through a summary — pass the object scenes-schema.md defines (visual · shot.space · visual.camera · visual.video …); unknown keys on a shot pass through untouched. Nonblocking edit_* findings expose performed-speech changes, removed actions, inherited images and dangling prop-event shot ids. They require an editorial comparison, not regeneration or approval. Editing a board drops its stale \`// approved:\` line; existing task authorization is unchanged.

Scene: { no, place, time, event, summary, charge: { open: "+"|"-", close: "+"|"-"|"++"|"--" }, turn, out? } — on a story-first board a scene without its one-sentence summary is refused (story_order). Production GenAI boards keep their authored scene boundaries and report the voice limit when a third speaker enters. Preview a user-requested reference split with splitReferenceScenes and dryRun. A one-take or single shot over the limit reports its cast and shot ID. Sequence: { id, title, purpose, question?, payoff?, scenes: [no…] }. The reasons for each field are in scenes-schema.md §structure.

Returns: the file written or not, counts, and findings (! violation · warning).`,
        inputSchema: {
            type: 'object',
            additionalProperties: false,
            dependentRequired: { shotPatches: ['expectedSha256'], scenePatches: ['expectedSha256'], sheetPatches: ['expectedSha256'],
                patchFile: ['patchFileSha256', 'expectedSha256'], patchFileSha256: ['patchFile'] },
            if: { required: ['patchFile'] },
            then: { additionalProperties: false, properties: { path: {}, patchFile: {}, patchFileSha256: {}, expectedSha256: {}, expectedBoardRevision: {}, draft: {}, dryRun: {} } },
            properties: {
                expectedBoardRevision: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'For ordered prompt writes, pass validatedRevisions.storyboard from the reviewed handoff.' },
                path: { type: 'string', description: 'The storyboard directory (scenes.js is created there when missing) or its scenes.js' },
                set: {
                    type: 'object',
                    description: 'Replace the whole board — how a new board is written',
                    properties: {
                        structure: { type: 'object', description: '{ version: "structure-v2", sequences: [...], scenes: [...] }. Keep v1 on archives.' },
                        shots: { type: 'array', items: storyboardShotInput, description: 'Every shot in playback order — the scenes-schema.md shot object; each playback shot carries `scene`' },
                    },
                    required: ['shots'],
                },
                structure: { type: 'object', description: 'Replace window.STRUCTURE only' },
                sequences: { type: 'array', items: zodToJsonSchema(sequencePatch, { $refStrategy: 'none' }), description: 'Patch sequences by ID with expectedSha256.' },
                scenes: { type: 'array', items: zodToJsonSchema(scenePatchSchema, { $refStrategy: 'none' }), description: 'Upsert scenes by no. Supply just no and render to change an existing scene’s production route, or just no and audienceSound to record its audience-sound decision; either keeps the rest of the directed scene. With any other field, send the whole scene. Use render:null to clear it for supplied footage. Set exitTransition on each new scene. Omit music or audienceSound to keep its existing decision. Supplying audienceSound replaces the whole plan, including its optional perspective, shift and exit.' },
                sceneExits: { type: 'array', minItems: 1, description: 'Change just the outgoing scene edit by scene number, after its last generation part. Keeps its shots, parts and other scene settings.', items: {
                        type: 'object', additionalProperties: false, required: ['no', 'exitTransition'], properties: {
                            no: { type: 'integer', minimum: 1 }, exitTransition: zodToJsonSchema(sceneExitSchema, { $refStrategy: 'none' }),
                        },
                    } },
                shots: { type: 'array', items: { type: 'object', description: 'One positional upsert', properties: { no: { type: 'number', description: '1-based position' }, shot: storyboardShotInput }, required: ['no', 'shot'] }, description: 'Upsert shots by 1-based position; no = length + 1 appends. Not with the id fields in the same patch' },
                audienceEffects: zodToJsonSchema(audienceEffectsSchema, { $refStrategy: 'none' }),
                sfxEntries: zodToJsonSchema(sfxEntriesSchema, { $refStrategy: 'none' }),
                imagePromptDrafts: zodToJsonSchema(storyboardApplySchema.shape.imagePromptDrafts.unwrap(), { $refStrategy: 'none' }),
                patchFile: batchVariant(storyboardApplySchema.shape.patchFile.unwrap()),
                patchFileSha256: batchVariant(storyboardApplySchema.shape.patchFileSha256.unwrap()),
                scenePatches: batchVariant(storyboardApplySchema.shape.scenePatches.unwrap()),
                sheetPatches: { ...batchVariant(storyboardApplySchema.shape.sheetPatches.unwrap()),
                    description: 'Edit name, description, summary, layout, lighting, invariants, appearance, notes or tracking on an existing characters, locations or props entry.' },
                shotPatches: zodToJsonSchema(storyboardApplySchema.shape.shotPatches.unwrap(), { $refStrategy: 'none' }),
                shotsById: { type: 'array', items: { type: 'object', description: 'One upsert by id', properties: { id: { type: 'string', pattern: '^s\\d{4,}$', description: 'The stable shot id (s0007) to replace' }, shot: storyboardShotInput }, required: ['id', 'shot'] }, description: 'Replace shots by their stable id — the shot keeps that id, an unknown id writes nothing. Preferred over shots once the board has ids: positions shift with every insert, ids do not' },
                insertShots: { type: 'array', items: { type: 'object', description: 'One insert', properties: { after: { type: 'number', description: 'Position (0 prepends) to insert after; 0 = at the start' }, afterId: { type: 'string', pattern: '^s\\d{4,}$', description: 'The shot id to insert after — instead of after' }, shots: { type: 'array', items: storyboardShotInput, description: 'Shots to insert, in order' } }, required: ['shots'] }, description: 'Insert shots after a 1-based position (0 = at the start) or after the shot with afterId — exactly one of the two per entry' },
                transitions: {
                    type: 'array', minItems: 1,
                    description: 'Patch incoming edits between separately assembled cards by final shot position. Use sceneExits to change the outgoing scene edit. Use story_shot.transitionCue for the video model within a take.',
                    items: { type: 'object', additionalProperties: false, properties: {
                            no: { type: 'integer', minimum: 1, description: 'Incoming shot, 1-based' },
                            transition: { type: 'string', enum: ['cut', 'dip', 'dip:white', 'jcut', 'dissolve', 'iris', 'blur', 'zoom', 'push:l2r', 'push:r2l', 'push:u2d', 'push:d2u', 'whip:l2r', 'whip:r2l', 'whip:u2d', 'whip:d2u'], description: 'dip = previous picture fades to black, then this picture fades in (up to 0.30s each). dissolve blends pictures without black. jcut leads with sound, then cuts.' },
                            transitionSeconds: { type: 'number', minimum: 0.08, maximum: 0.8, description: 'Moving joins only; omit for cut, dip and dip:white' },
                            reason: { type: 'string', minLength: 1, description: 'Why this boundary uses this effect; a plain cut needs none, any other join carries one' },
                            continuity: { type: 'string', minLength: 1, description: 'What connects the two pictures' },
                        }, required: ['no', 'transition'] },
                },
                removeShots: { type: 'array', items: { type: 'number', description: '1-based position' }, description: '1-based positions to drop (resolved before inserts)' },
                removeShotIds: { type: 'array', items: { type: 'string', pattern: '^s\\d{4,}$', description: 'A stable shot id' }, description: 'Shot ids to drop (resolved before inserts). Not with the position fields in the same patch' },
                removeScenes: { type: 'array', items: { type: 'number', description: 'Scene number' }, description: 'Scene numbers to drop from STRUCTURE.scenes and from every sequence' },
                removeSequences: { type: 'array', items: { type: 'string', description: 'Sequence id' }, description: 'Sequence ids to drop' },
                globals: { type: 'object', properties: {
                        SB_DOC: { type: 'object', additionalProperties: true, properties: {
                                spatialContinuity: zodToJsonSchema(spatialContinuitySchema, { $refStrategy: 'none' }),
                            } },
                    }, additionalProperties: true, description: 'Other window.* blocks to set — FORMAT, THEME (motionGraphicTheme: {id: auto or theme id, context?, reason?} sets the common motion theme; explicit shot ids or contexts override it), COMPREHENSION, STORY, PRODUCTION, MUSIC, SFX, VOICE, MOTION_POLICY. CLICHES belongs to story_cliche and cannot be changed here (cliche_record); PRODUCTION.clicheUse keeps the value the board has (cliche_choice_kept), and a PRODUCTION patch that changes whether clichés apply by default is reported (cliche_mode_changed). MUSIC.$mix is optional sound-design metadata; SFX keeps logical asset ids only. PRODUCTION.mode: full_video, video_80, video_50, video_30, video_lt10, no_video (hook_only/stills_only/hybrid are legacy). New selections write renderRatioVersion:1.' },
                expectedSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Current boardSha256. Required for field patches, patchFile and existing prop sheets.' },
                assetSearch: { type: 'object', description: 'Standalone with expectedSha256. Only when all search tools including host are unavailable, ask once and record the explicit reply for subsequent props, outfits and backgrounds on this board. Never infer consent from too few results. Restore to require search again.', additionalProperties: false, required: ['action'], properties: {
                        action: { type: 'string', enum: ['skip', 'restore'] }, hostSearchUnavailable: { type: 'boolean' }, confirmWithoutSearch: { type: 'boolean' }, reason: { type: 'string' }, userReply: { type: 'string' }
                    } },
                propSheet: { type: 'object', additionalProperties: false, required: ['props'], description: 'Replace the complete prop sheet atomically. Before registering each prop, costume or location supply research {query,sources:[{url,image,observed}],observed} with at least three distinct inspected pictures. Link visual.props and matching guide visibleSubjects. Read level=assets. Keep other editorial metadata. Changes validate story-time custody and invalidate approval; original file is backed up.', properties: {
                        props: { type: 'array', description: 'Complete prop registry for this board', items: { type: 'object', additionalProperties: true, required: ['id'], properties: {
                                    id: { type: 'string', description: 'Stable prop identity' }, name: { type: 'string', description: 'Display name' }, description: { type: 'string', description: 'Stable appearance, material and identifying features' },
                                    kind: { type: 'string', description: 'Use money, costume, document or a descriptive category.' }, wearerId: { type: 'string', description: 'Registered costume wearer' }, quantity: { type: 'integer', minimum: 1, description: 'Number of pieces in the tracked payment.' },
                                    research: { type: 'object', description: 'Search query, three or more inspected real web images with URL, saved image and observed detail each, and overall observed direction in English.', additionalProperties: true },
                                    tracking: { type: 'string', description: 'Appearance alone or time-dependent continuity', enum: ['appearance', 'continuity'] }, appearanceVersion: { type: 'string', description: 'Pinned reference appearance revision' },
                                    references: { type: 'array', description: 'Versioned appearance images, optionally specific to a condition', items: { type: 'object', required: ['path', 'version'], properties: { path: { type: 'string', description: 'Storyboard-relative image path' }, version: { type: 'string', description: 'Reference image version' }, condition: { type: 'string', description: 'State condition this reference depicts' } } } },
                                } } },
                        continuity: { type: 'object', description: 'Initial states and ordered story events; omitted for appearance-only registries', required: ['version', 'timelineId', 'initial', 'events'], additionalProperties: true, properties: {
                                version: { type: 'integer', enum: [1], description: 'Contract version 1' }, timelineId: { type: 'string', description: 'Stable story timeline identity, independent of playback order' },
                                initial: { type: 'array', items: { type: 'object' }, description: 'Each: {propId,at:{day,order},state:{ownerId,holderId,location,condition}}. owner/holder is a registered character id, null (none) or unknown.' },
                                events: { type: 'array', items: { type: 'object' }, description: 'Each: {id,propId,kind,at:{day,order},from,to,reason,recordedAt,recordedBy,shotIds?}. Kinds transfer/lend/return/pick_up/put_down/lose/damage/repair/move/correct. from asserts every changed field. Story time is independent of shot order.' },
                            } },
                    } },
                splitReferenceScenes: { type: 'boolean', description: 'Apply a user-requested scene boundary edit to GenAI scenes with more than two pinned speakers. Use dryRun to preview the proposed groups.' },
                dryRun: { type: 'boolean', description: 'Validate and report, write nothing' },
                draft: { type: 'boolean', description: 'The story pass (storyboard §4a): camera-continuity records — shot.lineCrossing, shot.coverage — are deferred (later), not violations; leave it off in §4b' },
            },
            required: ['path'],
        },
    },
    {
        name: 'composition_check',
        title: 'Compare shot compositions across a cut',
        annotations: HINT.local,
        description: 'Read shot images and plan metadata as a review packet in playback order. Returns local image locators and byte hashes, incoming shot, camera, blocking, landmark and prop cues, and reverse angles sharing a background panel. Call before generation to inspect the reference choices, or after generation to open the original pictures and compare them. Check spatial.carry for the next sequence. Compare observed start, middle and end points against projected actors, gaze and landmarks with observations. Pass reviewed shot IDs and basis hashes to detect replaced sources and changed adjacent plans. An evidence match does not rate visual quality. No model call or file write.',
        inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: {
                path: { type: 'string', minLength: 1, description: 'Storyboard directory or scenes.js.' },
                shotId: { type: 'string', minLength: 1, description: 'One stable shot ID; includes its incoming cut.' },
                sceneNo: { type: 'integer', minimum: 1, description: 'Restrict displayed rows to this scene.' },
                pictureReads: { type: 'array', description: 'Blind original-image inspection. Record the observed moment, hand, prop ID and condition separately for each pictureChecks slot. The tool checks evidence and never infers acceptance from filenames.', items: {
                        type: 'object', additionalProperties: false, required: ['shotId', 'slot', 'basis', 'sha256', 'reviewer', 'observation', 'verdict'], properties: {
                            shotId: { type: 'string' }, slot: { type: 'string' }, basis: { type: 'string', pattern: '^[a-f0-9]{64}$' }, sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                            reviewer: { type: 'string' }, observation: { type: 'string', minLength: 12 }, momentId: { type: 'string' }, verdict: { type: 'string', enum: ['consistent', 'conflict', 'inconclusive'] },
                            details: { type: 'object', additionalProperties: false, required: ['wardrobe', 'prop', 'set'], description: 'Compare visible fastenings, edges, graphics and set details with the incoming picture. Mark hidden details separately.',
                                properties: Object.fromEntries(['wardrobe', 'prop', 'set'].map(key => [key, { type: 'string', enum: ['match', 'changed', 'hidden'] }])) },
                            departures: { type: 'array', description: 'Previously seen grips leaving this crop. Record the edge and visible cause. This never proves an unseen transfer.', items: {
                                    type: 'object', additionalProperties: false, required: ['actor', 'side', 'holding', 'edge', 'cue'], properties: {
                                        actor: { type: 'string' }, side: { type: 'string', enum: ['left', 'right'] }, holding: { type: 'string' },
                                        edge: { type: 'string', enum: ['top', 'bottom', 'left', 'right'] }, cue: { type: 'string', minLength: 1 },
                                    }
                                } },
                            propSpans: { type: 'array', description: 'Full width divided by original frame width for comparable props facing camera. Omit clipped or foreshortened edges.', items: {
                                    type: 'object', additionalProperties: false, required: ['id', 'width'], properties: { id: { type: 'string' }, width: { type: 'number', exclusiveMinimum: 0, maximum: 1 } },
                                } },
                            hands: zodToJsonSchema(compositionCheckSchema.shape.pictureReads.unwrap().element.shape.hands.unwrap(), { $refStrategy: 'none' }),
                        }
                    } },
                measurements: { type: 'array', description: 'Optional measurements.json from the local reader. Recompute 41-pixel contrast patches on the bound PNG.', items: {
                        type: 'object', additionalProperties: false, required: ['shotId', 'basis', 'sha256', 'phase', 'width', 'height', 'samples'], properties: {
                            shotId: { type: 'string' }, basis: { type: 'string', pattern: '^[a-f0-9]{64}$' }, sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                            phase: { type: 'string', enum: ['start', 'middle', 'end'] }, guideFrame: { type: 'integer', minimum: 1 },
                            width: { type: 'integer', minimum: 1 }, height: { type: 'integer', minimum: 1 },
                            samples: { type: 'array', maxItems: 128, items: { type: 'object', additionalProperties: false, required: ['id', 'left', 'top', 'size', 'rms'], properties: {
                                        id: { type: 'string' }, left: { type: 'integer', minimum: 0 }, top: { type: 'integer', minimum: 0 },
                                        size: { type: 'integer', enum: [41] }, rms: { type: 'number', minimum: 0 },
                                    } } },
                        }
                    } },
                observations: { type: 'array', description: 'Independent observations of original pictures or video frames for this basis. Coordinates range from 0 to 1 from top left. Leave unseen phases out.', items: {
                        type: 'object', additionalProperties: false, required: ['shotId', 'basis', 'frames'], properties: {
                            shotId: { type: 'string' }, basis: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                            frames: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['phase', 'points'], properties: {
                                        phase: { type: 'string', enum: ['start', 'middle', 'end'] },
                                        guideFrame: { type: 'integer', minimum: 1, description: 'Copy only for additional middle samples marked with guideFrame.' },
                                        points: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'x', 'y'], properties: {
                                                    id: { type: 'string' }, x: { type: 'number', minimum: 0, maximum: 1 }, y: { type: 'number', minimum: 0, maximum: 1 },
                                                    look: { type: 'string', enum: ['left', 'center', 'right'] }, vertical: { type: 'string', enum: ['up', 'level', 'down'] },
                                                    eyesClosed: { type: 'boolean', description: 'Observed eyelids. Omit if hidden. Closed eyes have no visible gaze direction.' },
                                                    crop: { type: 'string', enum: ['head', 'shoulders', 'chest', 'waist', 'thigh', 'knees', 'full', 'detail'] },
                                                    edgeOn: { type: 'boolean', description: 'Only a thin edge is visible.' }, focus: { type: 'string', enum: ['sharp', 'soft'] },
                                                    changed: { type: 'string', minLength: 1, description: 'Describe an unmotivated appearance change, such as reversed lettering or a different grille.' },
                                                    partial: { type: 'boolean' },
                                                } } },
                                    } } },
                        }
                    } },
                bodyReads: { ...zodToJsonSchema(compositionCheckSchema.shape.bodyReads.unwrap(), { $refStrategy: 'none' }),
                    description: 'Body sizes for a bodyChecks slot. Read the crown and the lowest visible foot of the same person in the Blender guide and in the finished picture, each 0 to 1 from the top edge. Omit both when either end is cropped or covered in one of them. Compare build with the panel file: shoulder width, girth, limb length and head size against the body. The result is advice and changes no verdict.' },
                reviewed: { type: 'array', description: 'Previously inspected incoming cuts.', items: { type: 'object', additionalProperties: false, required: ['shotId', 'basis'], properties: { shotId: { type: 'string', minLength: 1 }, basis: { type: 'string', pattern: '^[a-f0-9]{64}$' } } } },
            } },
    },
    {
        name: 'storyboard_check',
        title: 'Check a storyboard against its contract',
        annotations: HINT.local,
        description: `Run the sequence → scene → shot rules and the full scenes.js contract (check-scenes.js: vocabularies, beat order, camera slots, motion policy, production mode) on a board and return every finding. Reads the file and runs a local script; no API call.

Use it when the user asks for a check or a concrete doubt needs one — no write or generation waits for it (only the story order and the episode cast refuse a write) — the same command the storyboard skill runs by hand (\`node check-scenes.js storyboard/\`). draft:true is the story pass (§4a): machine-layer absences are deferred and counted; structure/address errors fail, creative findings are warnings.
Do NOT treat a pass as visual quality — frame overflow, hero-stat width and speech rate are measured on the rendered canvas in storyboard.html's check strip.

Returns: counts (violations · warnings · deferred) and two lists — structure findings, then shot-contract findings — each line "! where what" (violation) or "· where what" (warning).`,
        inputSchema: {
            type: 'object',
            properties: {
                path: { type: 'string', description: 'The storyboard directory or its scenes.js' },
                draft: { type: 'boolean', description: 'The story pass (storyboard §4a) — machine-layer absences deferred' },
            },
            required: ['path'],
        },
    },
    {
        name: 'scenario_check',
        title: 'Check synopsis options or a selected scenario',
        annotations: HINT.local,
        description: `Use it to read the selected scenario.md up to a pivotal choice before planning shots. With throughEvent and path, see only the actions and audible lines available to a first-time viewer. File checks without throughEvent validate scenario structure, cast, research and event prerequisites. Inspect knowledge.checks and findings for each character. Classify dialogue and dependent choices with event.knowledge and cite actual witnesses or addressed speech. Require independent decisionRead.knowledge at handoff. For fast fiction inspect pacing.turns, longest waits, nested windows and echoes. Use pacingTiming to compare a measured cut. Use authoring on new or rewritten files. For an inline candidate, check storyStages alone before drafting. Supply promises, the resulting prose, its hook ID and ordered beats (functions, name, quote, turn). Send only reviewPackets[direction].audienceText to a fresh reader, then resubmit reading with the revision, readerId, five stage answers with 1-based beat and quote, the quoted cost, knowledge (actor, stance, prior beat and quote, access and unknown), and unresolved findings. Compare promiseCoverage with the blind account and record reading.promiseRead. Show handoffs[direction].presentation and save its document. Do NOT use it to score the opening. Use story_opening_review for that. Returns: audienceText for a prefix, checked synopsis options, or file findings and violation counts.`,
        inputSchema: {
            type: 'object', additionalProperties: false,
            properties: {
                storyStages: { ...storyStagesProperty, description: 'Check the five properties before writing inline prose. Supply this alone.' },
                path: { type: 'string', minLength: 1, description: 'Local candidates directory or its selected scenario.md. Supply one of path, storyStages, synopses or synopsesPath.' },
                pacingTiming: { type: 'object', additionalProperties: false, required: ['scenarioSha256', 'source', 'durationSeconds', 'ends'],
                    description: 'With path alone, recheck a named edit against scenario-json.pacing using measured end seconds per event. Concurrent events share one end. Read pacing.scenarioSha256 first.',
                    properties: { pacingRead: zodToJsonSchema(pacingReadSchema, { $refStrategy: 'none' }),
                        editSha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                        spans: { type: 'array', description: 'Measured performances crossing several event boundaries, in seconds.',
                            items: { type: 'object', additionalProperties: false, required: ['start', 'end'], properties: { start: { type: 'number', minimum: 0 }, end: { type: 'number', exclusiveMinimum: 0 } } } },
                        views: { type: 'array', minItems: 1, description: 'Every actual edit in playback order, including inserts and same-angle jumps. Set continuous only for a split of an uninterrupted view. End is cumulative seconds.',
                            items: { type: 'object', additionalProperties: false, required: ['view', 'end'], properties: {
                                    view: { type: 'string', minLength: 1 }, end: { type: 'number', exclusiveMinimum: 0 }, shot: { type: 'string', minLength: 1 }, continuous: { type: 'boolean' }
                                } } },
                        scenarioSha256: { type: 'string', pattern: '^[a-f0-9]{64}$' }, source: { type: 'string', minLength: 1 },
                        durationSeconds: { type: 'number', exclusiveMinimum: 0 }, ends: { type: 'object', additionalProperties: { type: 'number', exclusiveMinimum: 0 } } } },
                throughEvent: { type: 'integer', minimum: 1, description: 'Audience-only read through this 1-based performance event in a single scenario.md, including simultaneous action. Use with path alone.' },
                authoring: { type: 'boolean', description: 'Check a new or rewritten scenario against its selected synopsis, performed beats and primary hook.' },
                format: { type: 'string', enum: ['shorts-9x16', 'youtube-long-16x9'], description: 'For inline synopses, return writing and shot practices for each selected hook factor in this format.' },
                synopsesPath: { type: 'string', minLength: 1, description: 'Absolute path of a JSON file holding {synopses}, the array alone or a single option. Use it instead of synopses when the draft is already saved.' },
                synopses: { type: 'array', minItems: 1, description: 'Synopsis-only options. Validation reads no files.', items: {
                        type: 'object', additionalProperties: false, required: ['direction', 'text', 'primaryHookType', 'beats', 'storyStages'], properties: {
                            direction: { type: 'string', pattern: '^D[1-9][0-9]*$' }, text: { type: 'string', minLength: 1 }, primaryHookType: { type: 'string', enum: primaryHookTypeIds },
                            hookFactors: hookFactorsProperty,
                            displayLanguage: { type: 'string', enum: ['ko', 'en'], description: 'Headings in the delivered synopsis. The prose stays in the story language.' },
                            beatModel: { type: 'string', enum: ['compact', 'snyder15'], description: 'Compact can combine functions and keeps the opening and change distinct. A full sheet has fifteen ordered turns.' },
                            beats: { type: 'array', minItems: 2, items: { type: 'object', additionalProperties: false, required: ['functions', 'name', 'quote', 'turn'],
                                    properties: { functions: { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string', enum: beatFunctions.map(row => row[0]) } }, name: passageProperty, quote: passageProperty, turn: passageProperty } } },
                            storyStages: storyStagesProperty,
                            returnPlan: returnPlanSchema,
                            promises: zodToJsonSchema(promisesSchema, { $refStrategy: 'none' }),
                            reading: synopsisReading,
                        },
                    } },
            },
        },
    },
    {
        name: 'story_opening_review',
        title: 'Review the first three seconds and reserve opening edits',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        description: `Use it to prepare blind packets from a completed synopsis or board, record independent reviewers' witnessed cues and scores, or reserve one edit for an above-ceiling batch. Do NOT pass writer intentions, results or receipts to a blind reader. Give each reviewer only the blind packet. Carry the returned receipt from synopsis to board. Five revision rounds are shared across stages. Use incomplete when the host cannot independently review the evidence. Returns: blind packets, the recorded verdict or a reserved edit slot, with shared budget and revision information.`,
        inputSchema: zodToJsonSchema(openingReviewSchema, { $refStrategy: 'none' }),
    },
];
/**
 * Per-platform publish tool → required credential platform — index.ts uses this
 * at ListTools time to expose only tools whose platform has a credentials file
 * (default tokens ∪ channel directories). All handlers stay registered — calling
 * an unconfigured platform directly returns an explicit missing-token error.
 */
TOOLS.push(...GENAI_TOOLS);
const legacyLtxTool = TOOLS.find(tool => tool.name === 'mlx_video_generate');
TOOLS.push({ ...legacyLtxTool, name: 'ltx_video_generate', title: 'Generate an LTX video',
    description: legacyLtxTool.description.replace('Generate a video on this machine via MLX Core / mlx-serve.', 'Create an LTX video on this machine using the MLX-Serve backend.') + '\nDo NOT use for FastH3 references — use fasth3_omni_reference. Inspect video_catalog for contracts without generating.',
    inputSchema: { ...legacyLtxTool.inputSchema } });
legacyLtxTool.description = 'Deprecated compatibility alias for ltx_video_generate. Use ltx_video_generate for new LTX requests. ' + legacyLtxTool.description;
TOOLS.push({ name: 'fasth3_text2video', title: 'Generate local MiniMax H3 text-to-video',
    description: 'Create a local MiniMax H3 FL2VA video with native 32 kHz stereo sound from text on Apple Silicon via MLX-Serve.\nUse for standalone or channel-asset text-to-video clips when an FL2VA pack (such as MiniMax-H3-FL2VA-MLX-Serve-4bit/8bit or HyperFlow-H3-Flash-FL2VA) is installed. Base packs run 16–50 steps (default 30) or 4–8 steps with turbo:true; Flash packs run 4–16 steps (default 8). Pass generateAudio:false to mute the delivered MP4 losslessly.\nDo NOT use for character voice samples or sheet references — use fasth3_omni_reference; for first/last frame conditioning use fasth3_img2video; for LTX use ltx_video_generate. Returns success, local path, model, width/height, frames, fps, durationSeconds, hasAudio and elapsedSeconds.',
    inputSchema: zodToJsonSchema(fasth3Text2VideoSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
TOOLS.push({ name: 'fasth3_img2video', title: 'Generate local MiniMax H3 image-to-video',
    description: 'Create a local MiniMax H3 FL2VA video with native 32 kHz stereo sound from a first frame, a last frame, or both on Apple Silicon via MLX-Serve.\nUse for non-speaking image-to-video cuts pinned to firstFrameImagePath and/or lastFrameImagePath (PNG/JPEG, 1:4..4:1 aspect ratio) on an installed FL2VA pack. Base packs run 16–50 steps (default 30) or 4–8 steps with turbo:true; Flash packs run 4–16 steps (default 8). Pass generateAudio:false to mute the delivered MP4 losslessly.\nDo NOT use for spoken character-reference cuts — use fasth3_omni_reference; for continuing an existing video clip use fasth3_extend. Returns success, local path, model, width/height, frames, fps, durationSeconds, hasAudio and elapsedSeconds.',
    inputSchema: zodToJsonSchema(fasth3Img2VideoSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
TOOLS.push({ name: 'fasth3_omni_reference', title: 'Generate local MiniMax H3 REF2VA or FastH3 Omni video',
    description: 'Create a local MiniMax H3 REF2VA or FastH3 Omni video with sound from references.\nUse for reference-to-video, character photos, motion clips and voice samples on Apple Silicon. Set model to the exact installed MLX-Serve ID. MiniMax H3 REF2VA uses 16–50 steps (default 30, or 4–8 with turbo:true); HyperFlow Flash REF2VA uses 4–16 steps (default 8). Omitting model selects FastH3 Omni (8 steps); writes MP4 via ffmpeg. Inputs: up to nine PNG/JPEG images, three videos and three audio files, twelve total, with at least one image or video. Videos are decoded at 24 fps; unsupported tail lengths require explicit trimReferenceVideos:true. Video soundtracks precede standalone audio in <Audio N> numbering. Voice samples guide timbre; exact words, lip-sync and original audio preservation are not guaranteed. No cloud request, download or app launch.\nDo NOT use to inspect availability — use video_catalog; for LTX generation use ltx_video_generate. Returns success, local path, model, width/height, frames, fps, durationSeconds, hasAudio and elapsedSeconds; failures include error. Production output still needs playback review.',
    inputSchema: zodToJsonSchema(fasth3OmniSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
TOOLS.push({ name: 'fasth3_extend', title: 'Extend a local MiniMax H3 video clip',
    description: 'Continue a local 24 fps video clip on Apple Silicon via MLX-Serve by anchoring on the source clip tail frame and trimming the 1-frame leading seam overlap.\nUse for shot-to-shot continuations from sourceVideoPath (at sourceVideoFrameIndex or the final frame) on either an FL2VA pack (non-speaking, optional lastFrameImagePath) or a REF2VA pack (with up to nine <Picture N> images, three <Video N> motion clips and three <Audio N> speaker voice samples, twelve total). Inherits and verifies matching sourceVideoPath width and height.\nDo NOT pass requiredSeconds; specify an exact 17k+5 native numFrames (124..362) or plan storyboard continuations with video_plan. Returns success, local path, model, width/height, net frames, fps, durationSeconds, hasAudio and elapsedSeconds.',
    inputSchema: zodToJsonSchema(fasth3ExtendSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
// Hosted vendors through the common layer (vendor-video.ts); episode calls go through video_plan.
const vendorTool = (name, title, description, schema) => ({ name, title,
    description: description + (name.startsWith('gemini_omni_') ? ' Gemini bills input and output tokens.' : name.startsWith('ltx_desktop_') ? ' Runs on the local GPU.' : name.startsWith('muse_') ? ' Billed by Meta per generated output second and per input video second ($0.08/s each; audio and reference images included).' : name.startsWith('wan_') ? ' Billed via fal.ai per generated output second and input video second (480p $0.05/s, 720p $0.10/s, 1080p $0.20/s).' : name.startsWith('kling_') ? ' Billed via fal.ai per Kling 4.0/4.5 output second (with R2V/HDR or 1080p draft-upgrade pricing as applicable).' : ' Billed by the vendor per output second (audio-to-video: per input audio second).') + ' Returns the local MP4 path and job ID; failures say whether a job may still be running. Do NOT resubmit a request whose job may still be running; inspect video_status first. Production output still needs playback review.',
    inputSchema: zodToJsonSchema(schema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: !name.startsWith('ltx_desktop_') } });
TOOLS.push(...Object.entries(HOSTED_VIDEO_ROUTES).map(([name, route]) => vendorTool(name, route.title, route.description, route.schema)), vendorTool('minimax_img2video', 'Generate a MiniMax H3 video from frames', 'Create a MiniMax H3 clip (MINIMAX_API_KEY) from a first frame and an optional last frame, 4–15 s, native audio on unless generateAudio is false. For cuts no character speaks in. Do NOT use for spoken cuts — use minimax_reference with the speaker\'s voice sample.', minimaxImg2VideoSchema), vendorTool('minimax_reference', 'Generate a MiniMax H3 video from references', 'Create a MiniMax H3 clip from reference pictures (character panels, the start image last) and voice samples; the prompt names them "reference image N" and "reference audio N". The first frame is not pinned. Do NOT use for silent cuts — use minimax_img2video.', minimaxReferenceSchema), vendorTool('heygen_img2video', 'Generate a HeyGen Video 1 clip from frames', 'Create a HeyGen Video 1 clip (HEYGEN_API_KEY) that opens exactly on the first frame, with an optional end image, 5–15 s, native audio always on. Files upload to HeyGen assets first. For cuts no character speaks in. Do NOT use for spoken cuts — use heygen_reference.', heygenImg2VideoSchema), vendorTool('heygen_reference', 'Generate a HeyGen Video 1 clip from references', 'Create a HeyGen Video 1 clip from reference pictures (<Picture N>, the start image last) and voice samples (<Audio N>). HeyGen numbers up to three reference audio assets separately from pictures. Review the generated voice against its sample. The opening picture is unpinned. Do NOT use for silent cuts — use heygen_img2video.', heygenReferenceSchema));
// New generations can state the coverage needed; exact legacy requests keep their schema.
for (const tool of TOOLS) {
    if (!DURATION_TOOLS.includes(tool.name))
        continue;
    tool.inputSchema.properties = { ...tool.inputSchema.properties, requiredSeconds: {
            type: 'number', exclusiveMinimum: 0,
            description: 'Required source coverage in seconds, e.g. 3.2. Include the measured shot body, source trim and outgoing transition handle. Selects the shortest supported duration without changing model/resolution. Mutually exclusive with duration, durationSeconds, numFrames, frames, autoDuration and audioMaxDuration. Use for new shots; exact legacy requests may retain their explicit length. Report the limit when the required coverage exceeds the supported duration.',
        } };
    tool.description += '\nFor shot-length optimization, pass requiredSeconds (e.g. 3.2) instead of a fixed duration/frame count. Returns the required/requested/excess seconds as a duration plan; these are not measured output seconds. Do NOT use this option for extending, editing or retaking existing footage.';
}
export const SNS_PLATFORM_BY_TOOL = {
    threads_publish: 'THREADS',
    threads_draft_create: 'THREADS',
    threads_review_submit: 'THREADS',
    threads_insights: 'THREADS',
    threads_search: 'THREADS',
    instagram_publish: 'INSTAGRAM',
    instagram_insights: 'INSTAGRAM',
    facebook_publish: 'FACEBOOK',
    facebook_captions: 'FACEBOOK',
    facebook_comment: 'FACEBOOK',
    youtube_publish: 'YOUTUBE',
    youtube_insights: 'YOUTUBE',
    tiktok_creator_info: 'TIKTOK',
    tiktok_upload: 'TIKTOK',
    tiktok_publish: 'TIKTOK',
    tiktok_status: 'TIKTOK',
    tiktok_videos: 'TIKTOK',
};
const groupProperties = {
    episode: { type: 'string', minLength: 1 }, sceneNo: { type: 'integer', minimum: 1 },
    boundaries: { type: 'array', description: 'Optional replacement list of explicit cuts. Name the incoming shot. An empty list restores automatic grouping.',
        items: { type: 'object', additionalProperties: false, required: ['before', 'mode'],
            properties: { before: { type: 'string', minLength: 1 }, mode: { type: 'string', enum: ['separate', 'join'] }, cue: { type: 'string', minLength: 1, maxLength: 500 } } } }
};
const groupDigest = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const videoContextSchema = {
    type: 'object', additionalProperties: false,
    properties: { episode: { type: 'string', description: 'Absolute episode directory.' },
        sceneNo: { type: 'integer', minimum: 1, description: 'Complete storyboard scene, including a one-shot scene.' },
        part: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$', description: 'For an applied pair use the part from video_group_apply. For a scene generated in parts (story_scene parts): the part this call renders, A for the first. On a shot-video board (STORY.shotVideoVersion 1 or 2) pass the shot ID for an unpaired shot only. Omit for a scene generated in one call.' },
        requestId: { type: 'string', description: 'Stable logical attempt ID; reuse after timeout, never invent a retry ID.' } },
    required: ['episode', 'sceneNo', 'requestId'],
};
for (const tool of TOOLS) {
    if (VIDEO_ADAPTERS[tool.name]) {
        // Legacy direct entrypoints: the routing contract comes first in every description.
        tool.description = `Video generation requires a selected, ready project. Episode video goes through video_plan → video_execute; direct calls need videoContext (episode, sceneNo, requestId), except channel assets under data/<channel>/assets/, which must still match the saved model. ${tool.description}`;
        tool.inputSchema.properties = { ...tool.inputSchema.properties,
            videoContext: { ...videoContextSchema, description: 'Production context. Required for configured episodes; applies saved selection, spending authorization, concurrency and duplicate-submission protection.' },
            ...((tool.name.startsWith('muse_') || tool.name.startsWith('wan_') || tool.name.startsWith('kling_')) ? {
                assetContext: {
                    type: 'object', additionalProperties: false, required: ['requestId'],
                    properties: { requestId: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$', description: 'Stable logical request ID for standalone/channel-asset durability and recovery.' } },
                    description: 'Required for standalone/channel-asset Muse, Wan, or Kling calls outside an episode. Claims the canonical output target atomically and prevents duplicate paid submissions.',
                },
            } : {}) };
    }
}
TOOLS.push({ name: 'kling_voice_register', title: 'Register a Kling voice ID',
    description: 'Explicitly register or reuse a cached Kling voice_id via fal.ai (FAL_KEY, $0.007 per creation; $0 on cache hit). Validates 5–30 s solo voice sample, binds characterId pin or standaloneVoice:true, stores durably under canonical episode or channel assets .work/kling-voices.json, and supports action:reconcile for ambiguous submissions.',
    inputSchema: zodToJsonSchema(klingVoiceRegisterSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } }, { name: 'video_catalog', title: 'Inspect installed video adapters', description: 'List installed video adapter contracts. Name an engine, and an operation to narrow it, for those adapters with their parameters as JSON Schema: parameters.common holds the names that mean the same across video adapters and parameters.options the adapter\'s own. A row whose model family has a prompt reference page names it as promptReference. Engine ltx-desktop-local alone queries downloaded offerings and supported settings directly from the local Desktop application. Every mode is read-only.',
    inputSchema: { type: 'object', properties: {
            engine: { type: 'string', enum: [...new Set(Object.values(VIDEO_ADAPTERS).map(adapter => adapter.engine))], description: 'Video engine as saved in models.video.engine, e.g. astra-genai.' },
            operation: { type: 'string', enum: [...new Set(Object.values(VIDEO_ADAPTERS).map(adapter => adapter.operation))], description: 'One operation of that engine, e.g. image. Needs engine.' }
        },
        additionalProperties: false }, annotations: { readOnlyHint: true, openWorldHint: false } }, { name: 'flow_session', title: 'Manage an explicitly approved Google Flow project and take',
    description: 'Use only for authorized Google Flow. Preflight blocks spoken lines without English acting.direction (shot_acting_required). Check each numbered delivery in diff after repair. Bind or create one project per channel on the selected Ego Lite profile. Before any Flow image, shot sync, draft, batch or editor work, check sheets and pendingCharacters, sync every non-voiceOnly face and current turnaround with sheets:true, then register each with character. For bound samples use voice with owner, spaceId, sheets.voiceStatus revision and voice.operation inspect, sync, attach or create. Reuse voiceName, flowAudioId and audioSha256. Never retry uncertain creation. Check pendingVoices and balance. Use preflight with up to 40 checks (same shot settings as diff) for compact local blockers and manifests. Inspect includeReview:true or diff for prompt, cast, active materials, voiceLinks and registrations before charging. Sync missing approved pictures. Reserve Frames and openingContains for empty, silent shots. Use Ingredients with compositionGuide:true approval for visible actors and verified voiceLinks for speech. Use reviewedStart and noPreviz:true for staged shots. Keep previz local. Only explicitly supplied footage with matching duration may use motionApproval. Draft then generate once with planId, confirmDirect, confirmCharge, maxCredits and maxTotalCredits. Batch approved videos with action batch, stable IDs, manifests and caps. For independent native Google Flow image plans use action image_batch with imageEntries (planId, directory, characters), rights, confirmDirect and maxCredits:0. Both actions open up to four editors by default. Set parallelism:1 for serial work or parallelSpaceIds to supply existing editors. continueIndependent:true isolates local failures. No purchases. Use checkpoint for progress and recovery, status for detail. Observe uncertain dispatches, never resend. Close only with user approval of full loss. Download, review and use video_status select_take with selectionPlanId.',
    inputSchema: zodToJsonSchema(flowToolSchema, { $refStrategy: 'none' }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } }, { name: 'flow_prepare', title: 'Inspect a storyboard for Google Flow',
    description: 'Preview Google Flow locally. Start with detail:summary for all units. Inspect a scene or shot in full for details. Reports ordered images, requiredCharacters that must be registered in Flow first, local voice pins, native lines, draft prompt, timing and blockers. No browser, upload, remote quote, approval, model change or generation. A preview cannot be executed.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['action', 'episode'], properties: {
            action: { type: 'string', enum: ['inspect'] },
            detail: { type: 'string', enum: ['summary', 'full'], default: 'full' },
            episode: { type: 'string', description: 'Absolute episode directory under the channel episodes folder.' },
            sceneNo: { type: 'integer', minimum: 1 },
            part: { type: 'string', minLength: 1, description: 'Saved shot ID, part letter or applied group key. Requires sceneNo.' },
        } }, annotations: { readOnlyHint: true, openWorldHint: false } }, { name: 'video_group_preview', title: 'Preview adjacent H3 camera setups',
    description: 'Compare paired and individual calls for a generated version 2 scene. Local adapter check, including any cached camera crops. No plan, upload or reservation. Check units, frames and findings. Only the returned parts apply after video_group_apply.',
    inputSchema: { type: 'object', additionalProperties: false, properties: groupProperties, required: ['episode', 'sceneNo'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, { name: 'video_group_apply', title: 'Save camera groups for one scene',
    description: 'Repeat the preview inputs with expectedRevision and proposalId from video_group_preview. Save the returned call boundaries. Protect submitted work and approvals. No generation or approval. Plan exactly once per returned part.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { ...groupProperties, expectedRevision: groupDigest, proposalId: groupDigest },
        required: ['episode', 'sceneNo', 'expectedRevision', 'proposalId'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } }, { name: 'video_plan', title: 'Plan a video with saved model settings', description: 'For an applied H3 camera pair use its group key as part once for both shots. Otherwise plan one generated scene with episode, sceneNo and requestId, or on a shot-video board (STORY.shotVideoVersion 1 or 2) one shot with part set to its shot id: that call carries the shot\'s own camera work, three states, start image and the cast it shows, and is refused until the shot states them (scene_shot_required, shot_camera_required, shot_action_required). Its length is planned from what the shot holds: its lines at the board language\'s rate, or a longer staged action the card states as duration, on the model\'s clip grid. Every generated shot needs a storyboard opening (shot_image_required). On version 2 keep the continuous run within 14 seconds. Inspect requiredPictures for ordered moment IDs, shot IDs, file hashes and adapter fields. Unsupported combinations report each unmapped shot, frame and input before a plan can be approved. The result contains member shotIds, image and voice bindings, a quote, the named promptTemplate of what the call renders and a plan ID for video_approve and video_execute. For a revision, compare changed prompt lines and reference slots in revisionComparison before generation. Name the previous request or exact plan, or use purpose revision to compare the selected take in this production store. For an unpaired shot the plan carries that one shot: revise its direction on the card (shot_icons, shot_prompt) and save an authored prompt with prompt_write and part set to the shot id; a scene there has no prompt, referenceContinuity or parts, and each shot has its own ten attempts. On other boards a plan carries the whole scene. It compiles all member shots in playback order, including framing, actions, timed image roles, cut boundaries and one continuous audio track, and the first shot can use the scene opening. On shot_image_unbound, use splitBefore and shotGroups to author parts of the same scene and replan them. Edit shot directions and referenceContinuity, or save the exact wording in story_scene.videoDirection.prompt; every route sends it, gateway H3 included. Keep all original shots in one request, including in a production copy. A scene generated in parts (story_scene parts) is planned once per part with part (A for the first); each part is one request over its own shots, with its own ten attempts, and keeps the scene number. On the GenAI engine the call is one scene-mode request (POST /v1/generations, mode scene): the prompt keeps its {name} placeholders, the gateway numbers them, and /v1/generations/validate confirms the numbering, frames and cuts before the plan is saved (sceneValidation). promptGuidance carries the writing sentence for the selected model, its reference page and an advice entry for each count outside the range the vendor guide recommends; advice never refuses a plan. The planner uses the authored speech delivery, scene soundtrack, pinned voices and model-generated voice choice to select a supported operation. Voice and image capacity apply to the selected render. No generation.',
    inputSchema: { ...videoContextSchema, properties: { ...videoContextSchema.properties,
            higgsfieldHandoff: { type: 'boolean', description: 'Explicit Higgsfield Muse Video 2 MCP export only. Returns local ordered references, hashes and generation parameters without upload, credit quote, approval or executable plan. Use the host MCP for a fresh quote and obtain consent before submission.' },
            wholeScene: { type: 'boolean', enum: [true], description: 'Storyboard authoring mode. Requires one native request for the complete scene. Refuses a route that would split it.' },
            prompt: { type: 'string', minLength: 1, maxLength: 32000, description: 'Optional assertion of the complete storyboard prompt. Save revisions with story_scene.videoDirection.prompt and combine the original scene’s shot directions in its one prompt. For an unpaired shot the prompt is one shot’s: save it with prompt_write and part set to the shot id.' },
            sceneNo: { type: 'integer', minimum: 1, description: 'Storyboard scene number. Plans one clip for all its ordered shots, with part for the shots of that part, or on a shot-video board for the saved pair or unpaired shot named by part.' },
            engine: { type: 'string', description: 'Optional assertion of the saved video engine. A different saved engine refuses the plan (model_selection_mismatch); a plan never switches the selection.' },
            model: { type: 'string', description: 'Optional assertion of the saved video model, checked the same way.' },
            maxCostUsd: { type: 'number', minimum: 0, description: 'Maximum planned USD reservation for this request. Used as the gateway reservation when it has no published rate. Hosted quotes above this amount fail before approval.' },
            purpose: { type: 'string', enum: ['draft', 'final', 'revision'], description: 'Defaults to final. The latest verified final for this scene or part becomes its playback and assembly choice unless the user selected a take or approved an edit.' },
            basedOnRequestId: { type: 'string', description: 'Earlier request for the same scene and ordered shots. Uses the submitted plan, or the unique saved plan for an unsubmitted request.' },
            basedOnPlanId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Exact baseline plan ID for comparison. Use when an earlier request has multiple unsubmitted plan versions.' },
            changeNote: { type: 'string', minLength: 1, maxLength: 1000, description: 'What changed for this candidate.' },
            operation: { type: 'string', enum: ['text', 'image', 'reference', 'audio', 'keyframe', 'control', 'extend', 'edit', 'retake'], description: 'Optional assertion of the operation selected for the scene’s media and voice direction.' },
            tool: { type: 'string', description: 'Optional exact installed adapter tool, checked against the saved selection.' },
            args: { type: 'object', additionalProperties: true, description: 'Adapter-specific fields. New H3 takes use no native score. Attach a Lyria cue for music. generateAudio controls the entire soundtrack. Omit model/resolution to inherit the saved selection.' } } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, { name: 'video_preview', title: 'Preview shot images and subtitles before video',
    description: `Pre-video HITL gate and temporary preview builder. Right before generating video (video_execute, flow_session generate/batch, or an external host/Higgsfield handoff), ask the user via HITL whether to preview the shot images with subtitles in the user's language first or proceed directly to video generation.
- action:"status" inspects the episode's per-shot preview gate state (decision_required, rendering, awaiting_approval, failed, approved, skipped, not_applicable), lists available/missing/excluded shots, and reports subtitle translation readiness for subtitleLanguage.
- action:"render" REQUIRES subtitleLanguage (the BCP-47 tag of the language the user is currently writing in, e.g. ko, en, vi, ja, zh-Hans). When subtitleLanguage differs from STORY.language, every spoken line, cast speaker name, and silent shot summary in scope must be translated in storyboard/review-localization.json first (otherwise render records a scoped failed hold and refuses with video_preview_translations_required listing the missing strings). Builds an immutable local temporary MP4 slideshow under .work/shot-preview/ from the shot images with a subtitle band under the picture (never sent to a video model) and holds those shots in rendering → awaiting_approval until the user approves.
- action:"approve" records the user's explicit approval after watching the temporary preview (binding reviewId/previewSha256 and verifying shot images, dialogue, complete translations, language and membership have not changed since render) and unblocks video generation for those unchanged shots.
- action:"skip" records the user's explicit choice to skip the preview and proceed straight to video generation for the requested scope (or an authorized standing-plan growth run with unattended:true, which cannot override an interactive hold).
Do NOT call approve or skip without the user's answer (except an authorized standing-plan unattended run). Preview approval is separate from spending authorization (video_approve). Local files only; zero provider cost.`,
    inputSchema: { type: 'object', additionalProperties: false, properties: {
            episode: { type: 'string', description: 'Absolute episode directory containing storyboard/scenes.js.' },
            action: { type: 'string', enum: ['status', 'render', 'approve', 'skip'], default: 'status', description: 'status checks the gate and subtitle readiness; render builds the temporary shot-image + subtitle preview MP4 in the user’s language; approve records user approval after viewing; skip records user instruction to proceed directly.' },
            sceneNo: { type: 'integer', minimum: 1, description: 'Optional scene number to scope the preview, status, approve verification, or skip decision. Omit for the whole episode.' },
            shotIds: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 }, description: 'Optional ordered unique shot IDs to scope the preview, status, approve verification, or skip decision. Mutually exclusive with sceneNo.' },
            subtitleLanguage: { type: 'string', pattern: '^[a-zA-Z]{2,3}(?:-[A-Za-z0-9]{2,8})*$', description: 'BCP-47 language tag of the language the user is currently writing in (e.g. ko, en, vi, ja, zh-Hans). REQUIRED for action:"render"; optional for action:"status" to inspect translation readiness and language mismatches.' },
            fps: { type: 'integer', minimum: 12, maximum: 30, description: 'Optional preview frame rate (default 24). Valid with action:"render".' },
            includeGuideFrames: { type: 'boolean', description: 'When true (default), steps through each shot’s opening image and generated guide frame images in order. Valid with render or status.' },
            reviewId: { type: 'string', pattern: '^[a-zA-Z0-9][a-zA-Z0-9_-]{3,79}$', description: 'Review ID returned by action:"render". Required (or supply previewSha256) with action:"approve" to bind approval to the exact preview shown.' },
            previewSha256: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'SHA-256 of the temporary preview MP4 shown to the user. Required (or supply reviewId) with action:"approve".' },
            request: { type: 'string', minLength: 1, maxLength: 1000, description: 'Required for approve and skip: the user’s own words approving the preview or instructing to proceed directly without preview.' },
            unattended: { type: 'boolean', description: 'Set true only for an unattended standing-plan run with action:"skip" (requires growth-plan.md or standing episode approval).' },
        }, required: ['episode'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } }, { name: 'video_execute', title: 'Execute an authorized video plan', description: 'Execute a saved video_plan under the episode spending authorization. Refused (video_approval_required) until the user approves this plan with video_approve, or approves every shot (auto), and refused (video_preview_decision_required / video_preview_approval_required) until the pre-video shot-image + subtitle preview HITL check is approved or skipped via video_preview. Revalidates selection, inputs, price and provider configuration, reserves budget atomically and records submission identity. Repeated completed requests reuse their result; pending or ambiguous submissions are never resubmitted. API work can incur charges; host-managed video requires an external host handoff.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { episode: { type: 'string', description: 'Absolute episode directory used by video_plan.' }, planId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Plan ID returned by video_plan.' } }, required: ['episode', 'planId'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } }, { name: 'video_approve', title: "Record approval for a scene or shot video",
    description: `Use it when the user approves a scene or shot video_plan after seeing its prompt, frames and cost, or approves all future videos (auto:true). video_execute runs a plan only after this. Record the user's own words in request.

Do NOT call it without the user's answer to that question: it is the record of their approval, not a step you take for them. auto:false asks before each shot again. A plan whose shot frames, prompt, lines or settings changed after it was made is refused (video_plan_stale): plan again and show the user the new one. It also writes storyboard/video-approvals.js, from which the review page shows each shot's approval and whether its prompt, frames or lines changed since. Local file only; no generation.

Returns: the approval record (auto and approved plans).`,
    inputSchema: { type: 'object', additionalProperties: false, properties: {
            episode: { type: 'string', description: 'Absolute episode directory used by video_plan.' },
            extraAttempt: { anyOf: [{ type: 'boolean', enum: [true] }, { type: 'integer', enum: [7] }], description: 'Bind one named plan to an attempt within the ten-take limit. Use true with attemptNumber. Legacy value 7 selects the seventh take.' },
            attemptNumber: { type: 'integer', minimum: 1, description: 'Use with extraAttempt:true only when the user explicitly approves this numbered take. It must match the next attempt for this part at dispatch.' },
            localPoseIds: { type: 'array', minItems: 1, items: { type: 'string' }, description: 'For one approved plan with local_pose_only guides, list every unsent shotId/momentId in sorted order after disclosure.' },
            planIds: { type: 'array', minItems: 1, items: { type: 'string', pattern: '^[a-f0-9]{64}$' }, description: 'Plans the user approved after seeing each shot\'s prompt, images and cost' },
            auto: { type: 'boolean', description: 'true: the user approves every shot\'s video from now on; false: ask before each shot again' },
            request: { type: 'string', description: 'The user\'s own words that gave this approval' }
        }, required: ['episode', 'request'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } });
TOOLS.push({ name: 'video_status', title: 'Read a saved video request receipt',
    description: 'Read a managed video receipt. Omit requestId with action:read for the episode candidate list, actual prompts, input changes, costs and local recovery instructions. Use compare_dialogue with mediaSha256 and an observed transcript (optional shotId and lineId) to record insertions, deletions and substitutions. A recorded mismatch prevents selecting those media bytes until a new observation covers the affected dialogue. Use check_voice to measure a completed reference-voice clip locally, including historical H3 takes. Use select_take with requestId, planId and mediaSha256 to keep a user-selected scene or part for playback and assembly across later generations. Verified upscales follow that choice. clear_take releases the selection and restores the default. Default action:read is local only. Use action:refresh after an interruption. For Higgsfield it checks the approved gateway quote, follows the original job and restores its verified output. ASTRA GenAI, Seedance, LTX, Veo and other supported adapters can also recover an existing delivery. action:reconcile closes a submission_unknown, interrupted or failed request as failed with the verified charge, freeing its concurrency slot, only after the caller supplies terminal/billing evidence and spentUsd. A request the provider rejected outright is already failed. Use after interruption; ambiguous requests keep their reservation until reconciled. Do not reconcile a request still running at the provider.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { episode: { type: 'string', description: 'Absolute episode directory.' }, requestId: { type: 'string', description: 'Original logical request ID from video_plan.' },
            actionReview: { ...zodToJsonSchema(actionReviewSchema, { $refStrategy: 'none' }), description: 'For staged action, record both playbacks, ordered zero-based frames and observations on this candidate before selection.' },
            cutFrame: { type: 'integer', minimum: 1, description: 'For a paired select_take, the observed zero-based first frame of the second view at 24 fps.' }, action: { type: 'string', enum: ['read', 'refresh', 'reconcile', 'check_voice', 'compare_dialogue', 'select_take', 'clear_take'], default: 'read', description: 'read is local only; refresh polls a supported provider job and can save its completed video; reconcile settles an unknown request from billing evidence.' }, transcript: { type: 'string', description: 'Observed transcript for compare_dialogue.' }, lineId: { type: 'string', description: 'Compare only this authored line.' }, shotId: { type: 'string', description: 'Compare dialogue on this shot.' }, planId: { type: 'string', description: 'For select_take and clear_take, the candidate plan ID.' }, mediaSha256: { type: 'string', description: 'For select_take, clear_take and compare_dialogue, the observed file SHA256.' }, executorStopped: { type: 'boolean', description: 'Required true to reconcile a submitting or submitted request: the executing process has exited and the provider job is terminal.' }, evidence: { type: 'string', description: 'For reconcile: the provider\'s terminal status and billing evidence reference.' }, spentUsd: { type: 'number', minimum: 0, description: 'For reconcile: verified total charge, including failed generation.' } }, required: ['episode'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } });
for (const [name, adapter] of Object.entries(IMAGE_ADAPTERS)) {
    if (adapter.engine !== 'gemini-image')
        continue;
    const edit = adapter.operation === 'edit';
    TOOLS.push({ name, title: edit ? 'Edit with Gemini Nano Banana' : 'Generate with Gemini Nano Banana',
        description: (edit ? 'Edit imagePath with optional ordered refImagePaths. Nano Banana 3 also upscales one source without a prompt.' :
            'Generate a PNG from a prompt. Use gemini_image_img2img for reference images.') +
            ' Requires imageContext. Returns a Google Flow handoff via Ego Lite. Only a separately quoted and approved fallback uses the paid Gemini API.',
        inputSchema: zodToJsonSchema(adapter.schema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } });
}
const imageContextSchema = { type: 'object', additionalProperties: false,
    properties: { directory: { type: 'string', description: 'Absolute episode or configured workspace directory.' },
        assetId: { type: 'string', description: 'Stable shot or asset ID.' }, requestId: { type: 'string', description: 'Stable logical attempt ID; reuse on retry.' },
        reserveUsd: { type: 'number', minimum: 0, description: 'Positive total input+output estimate for API calls; zero for local/host. Not a provider invoice cap.' } },
    required: ['directory', 'assetId', 'requestId'] };
for (const tool of TOOLS) {
    if (!IMAGE_ADAPTERS[tool.name])
        continue;
    tool.inputSchema.properties = { ...tool.inputSchema.properties, imageContext: { ...imageContextSchema, description: 'Managed image context: binds saved selection, spending limits and duplicate protection.' } };
    if (tool.name.startsWith('gpt_image_')) {
        Object.assign(tool.inputSchema.properties.model, { enum: AVAILABLE_GPT_IMAGE_MODELS });
        Object.assign(tool.inputSchema.properties.prompt, { maxLength: 32000 });
        tool.inputSchema.required = [...(tool.inputSchema.required ?? []), 'imageContext'];
    }
    if (tool.name.startsWith('mlx_image_')) {
        Object.assign(tool.inputSchema.properties, { transparent: { type: 'boolean', description: 'Qwen-Image-2.1 only; preserve native PNG alpha. Requires compatible installed backend.' } });
        const steps = tool.inputSchema.properties.steps;
        steps.maximum = 100;
        steps.description = 'Requested steps (1–100). Qwen 2.1 Turbo accepts only 8; actual backend schedule may differ.';
    }
}
TOOLS.push({ name: 'image_catalog', title: 'Inspect image adapters and models',
    description: 'Read installed image adapter contracts, model retirement dates and capability boundaries. Name an engine, and an operation to narrow it, for those adapters with their parameters as JSON Schema: parameters.common holds the names that mean the same across image adapters and parameters.options the adapter\'s own. No provider request or model loading. Research-only APIs are listed as unimplemented. Use image_plan to validate a concrete request.',
    inputSchema: { type: 'object', properties: {
            engine: { type: 'string', enum: [...new Set(Object.values(IMAGE_ADAPTERS).map(adapter => adapter.engine))], description: 'Image engine as saved in models.image.engine, e.g. astra-genai.' },
            model: { type: 'string', enum: AVAILABLE_GPT_IMAGE_MODELS }, api: { type: 'string', enum: ['images', 'responses'] },
            operation: { type: 'string', enum: ['text', 'edit'], description: 'One operation of that engine. Needs engine.' }
        },
        additionalProperties: false }, annotations: { readOnlyHint: true, openWorldHint: false } }, { name: 'image_plan', title: 'Plan an image with saved selection',
    description: 'Prepare an image request for an episode or workspace asset. Resolves saved selection and explicit overrides, checks adapter capabilities and image inputs, pins hashes and an API reservation estimate, then saves a local plan. For researched prop and location sheets, use their stable asset ID (also locationId-front or locationId-back). Missing visual evidence refuses asset_research_required. No generation. Returns plan ID and provenance without echoing base64 inputs. Host plans require external handoff. Nano Banana always returns a Google Flow handoff via Ego Lite. After an observed limit, request a separate API quote with image_execute. Use image_execute for server adapters.',
    inputSchema: { ...imageContextSchema, properties: { ...imageContextSchema.properties,
            operation: { type: 'string', enum: ['text', 'edit', 'variation'], description: 'Requested operation; selected model determines its adapter.' },
            engine: { type: 'string', description: 'Optional assertion of the saved image engine. A different saved engine refuses the plan (image_selection_mismatch); a plan never switches the selection.' },
            model: { type: 'string', description: 'Optional assertion of the saved image model, checked the same way.' },
            tool: { type: 'string', description: 'Optional exact adapter name; must match saved selection.' },
            args: { type: 'object', additionalProperties: true, description: 'Adapter fields. Saved model/quality are inherited; conflicting or unknown fields fail.' } } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, { name: 'image_execute', title: 'Execute an authorized image plan',
    description: 'Execute a saved image plan with atomic budget/concurrency reservations and duplicate protection. Revalidates selection, input hashes and adapter contract before dispatch. Returns structuredContent version, status, outputPath, requestId, providerId, usage, output and separate readiness checks alongside text. Completed means decoded output, not production-ready. Records provider usage, actual output dimensions/hash and not_reviewed quality. Completed requests reuse receipts; ambiguous submissions never auto-retry. Nano Banana starts in Google Flow. On confirmed exhaustion or an unsupported option, send flowLimit alone to quote one paid API request. Show the cost and wait for explicit consent. Only then send apiApproval alone with the returned quoteId. Never infer a limit from login, timeout, or uncertain dispatch.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { directory: { type: 'string', description: 'Absolute directory from image_plan.' }, planId: { type: 'string', pattern: '^[a-f0-9]{64}$', description: 'Saved plan ID.' },
            flowLimit: zodToJsonSchema(flowLimitSchema, { $refStrategy: 'none' }), apiApproval: zodToJsonSchema(apiApprovalSchema, { $refStrategy: 'none' }) }, required: ['directory', 'planId'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } }, { name: 'image_status', title: 'Inspect or reconcile an image receipt',
    description: '⚠️ HITL approval is required to cancel background work or delete a stored Responses result. Read, refresh or reconcile a managed image receipt. Read is local. Refresh recovers the existing provider result and updates the receipt. A lost H3 acknowledgement can be recovered within 23 hours with the exact body and idempotency key. The gateway returns the existing job or accepts the first submission if it never arrived. Reconcile requires terminal and billing evidence plus spentUsd. For a stopped stateless Gemini attempt with no ID, use retainReservation instead of spentUsd only with explicit operator authorization and evidence. Use image_plan and image_execute for a distinct attempt. Do not reconcile a request still running at the provider.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { directory: { type: 'string', description: 'Absolute directory.' }, requestId: { type: 'string', description: 'Original request ID.' }, action: { type: 'string', enum: ['read', 'reconcile', 'refresh', 'cancel', 'delete'], description: 'Defaults to local read. Refresh recovers an existing GenAI image request. An unacknowledged H3 request can replay the exact submission under the same key.' }, executorStopped: { type: 'boolean', description: 'Required true to reconcile submitting: verify the executor has exited and provider is terminal. A live local owner is rejected.' }, evidence: { type: 'string', description: 'For reconcile: actual terminal status and billing evidence reference.' }, retainReservation: { type: 'boolean', const: true, description: 'Close an uncertain Gemini call without a remote ID. Requires executorStopped and operator evidence. Keep the reservation until billing is verified.' }, spentUsd: { type: 'number', minimum: 0, description: 'For reconcile: verified total charge, including failed generation.' } }, required: ['directory', 'requestId'] },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true } });
TOOLS.push(...episodeAuthoringTools.map(entry => entry.tool));
for (const { name, source, description } of storyboardAliases) {
    const original = TOOLS.find(tool => tool.name === source);
    TOOLS.push({ ...original, name, description });
}
TOOLS.push(...MUSIC_TOOLS);
const musicContextSchema = { type: 'object', description: 'Managed music context; selection, authorization and stable request ID for an episode or workspace asset.', additionalProperties: false, properties: {
        directory: { type: 'string', description: 'Absolute episode or workspace directory, e.g. /work/data/demo/episodes/intro.' },
        assetId: { type: 'string', description: 'Stable cue/asset ID, e.g. base.' },
        requestId: { type: 'string', description: 'Stable attempt ID, e.g. base-1. Reuse after interruption.' },
        reserveUsd: { type: 'number', minimum: 0, description: 'Total provider cost estimate for all tracks, e.g. 0.5. Required and positive for API engines; omit or 0 for local MLX. Not an invoice cap.' },
    }, required: ['directory', 'assetId', 'requestId'] };
for (const tool of TOOLS) {
    const adapter = MUSIC_ADAPTERS[tool.name];
    if (!adapter)
        continue;
    tool.description = 'Historical endpoint for ' + tool.name + '. New songs, scores and musical effects use Google Lyria. Call music_plan and music_execute.';
    tool.inputSchema.properties = { ...tool.inputSchema.properties, musicContext: musicContextSchema };
}
TOOLS.push(...UPSCALE_TOOLS);
TOOLS.push(...TIKTOK_TOOLS);
TOOLS.push(...NOVEL_TOOLS);
