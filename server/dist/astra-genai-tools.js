import { zodToJsonSchema } from 'zod-to-json-schema';
import { openingPositionsSchema } from './msr-opening.js';
import { NATIVE_GENAI_TOOLS } from './astra-genai-native-tools.js';
import { h3UpscaleSchema, GENAI_VIDEO_MODELS, genaiReferenceSchema, genaiSampling, genaiVisualSampling } from './astra-genai-video.js';
import { genaiSceneSchema } from './genai-scene.js';
// The default target writes exclusiveMinimum as a number. The openApi3 target writes a boolean, which the host API rejects and drops the whole tool.
export const openingPositionsProperty = zodToJsonSchema(openingPositionsSchema, { $refStrategy: 'none' });
const subjectVoice = {
    nonCharacter: { type: 'boolean', description: 'Set true for an object or prop reference with no character. Character panels belong in openingPositions.' },
    audioPath: { type: 'string', description: 'Local voice sample (wav, mp3, m4a, ogg) for this subject; subjects 1 and 2 only. Voice only, no background sound.' },
    audioUri: { type: 'string', description: 'HTTPS or audio data URI voice sample, instead of audioPath.' },
};
const output = {
    outputPath: { type: 'string', description: 'Local output directory; configured production keeps outputs inside its episode/workspace.' },
    filename: { type: 'string', description: 'Bare output filename (.mp4 for video, .png for image). Reuse its receipt after interruption; never overwrite existing media.' },
};
/** MSR's guidance knobs, shared by astra_genai_msr and the reference path of astra_genai_img2video. */
const msrGuidance = {
    guidanceScale: { type: 'number', minimum: 1, maximum: 10, description: 'Classifier-free guidance; omitted keeps gateway default 1. Values above 1 require backend negative conditioning support and change distilled sampling.' },
    nagScale: { type: 'number', minimum: 0, maximum: 100, description: 'Video-only normalized attention guidance. Omitted or 0 disables NAG; a positive value requires negativePrompt and live backend nag support. Example 11 is experimental, not a subtitle-free guarantee; works at CFG 1.' },
    nagAlpha: { type: 'number', minimum: 0, maximum: 1, description: 'NAG mixing coefficient; gateway default 0.25. Sent only when nagScale > 0.' },
    nagTau: { type: 'number', minimum: 0, maximum: 10, description: 'NAG clipping threshold; gateway default 2.5. Sent only when nagScale > 0.' },
};
const devNegative = 'Negative conditioning, e.g. has_subtitles, captions, text overlays. Omit it to keep the engine default negative, which starts with has_subtitles, has_blurbox and continues with quality terms (ltx_pipelines 1.6.0); a supplied value replaces that default, so repeat the terms still wanted. At most 2000 characters on ltx-2.5-22b-dev. Not a subtitle-free guarantee; inspect the clip.';
const keyframes = { type: 'array', minItems: 1, maxItems: 8,
    description: 'Timed image pins. Count the start and end frames toward the eight-image limit. Requires gateway keyframes support.',
    items: { type: 'object', required: ['frameIdx'], additionalProperties: false, properties: {
            imagePath: { type: 'string', description: 'Local PNG/JPEG, exclusive with imageUri.' }, imageUri: { type: 'string', description: 'HTTPS or data URI, exclusive with imagePath.' },
            frameIdx: { type: 'integer', minimum: 0, maximum: 360, description: 'Distinct zero-based index inside the delivered clip.' },
            strength: { type: 'number', minimum: 0, maximum: 1, description: 'Frame adherence, default 1.' },
            crf: { type: 'integer', minimum: 0, maximum: 51, description: 'Optional conditioning image compression on supporting backends.' },
        } } };
const sampleOptions = {
    seed: { type: 'integer', minimum: 0, maximum: 2147483647, description: 'Reproducibility seed on gateways advertising per-mode seed control.' },
    numInferenceSteps: { type: 'integer', minimum: 1, maximum: 50, description: 'Guided dev denoising steps.' },
    guidance: { ...zodToJsonSchema(genaiSampling.guidance.unwrap(), { target: 'openApi3' }), description: 'Per-modality dev guidance scales, blocks and skip steps.' },
};
const video = {
    ...sampleOptions,
    numGeneratedKeyframes: { type: 'integer', minimum: 0, maximum: 16, description: 'Internally generated keyframes on ordinary text/image pipelines.' },
    lora: { ...zodToJsonSchema(genaiVisualSampling.lora.unwrap(), { target: 'openApi3' }), description: 'Registered LoRA names or name/strength pairs on plain distilled generation.' },
    prompt: { type: 'string', minLength: 1, maxLength: 8000, description: 'The whole prompt (up to 2000 chars on LTX, 8000 non-blank chars on minimax-h3). Describe camera motion and every cut here. The gateway receives it as written; openingPositions, when given for LTX MSR, are written ahead of it by this tool.' },
    negativePrompt: { type: 'string', minLength: 1, maxLength: 5000, description: devNegative + ' Requires ltx-2.5-22b-dev: distilled sampling has no negative pass, except image-to-video references with guidanceScale > 1 or nagScale > 0. Not accepted on minimax-h3.' },
    model: { type: 'string', enum: [...GENAI_VIDEO_MODELS], description: 'Gateway model: ltx-2.5-22b-distilled, ltx-2.5-22b-dev or minimax-h3. Cloud ltx-2-5-fast/pro models are not supported.' },
    duration: { type: ['number', 'null'], exclusiveMinimum: 0, maximum: 60, description: 'Clip duration in seconds. LTX takes whole integers >= 1 (or null for automatic length) fitting 361 8k+1 frames. minimax-h3 takes >0..60s snapped up to 17n+5 in 124..345 frames at 24 fps (default 124 when omitted).' },
    numFrames: { type: 'integer', minimum: 1, maximum: 361, description: 'Exact frame count instead of duration: LTX uses 8k+1 in 25..361; minimax-h3 snaps up to 17n+5 in 124..345.' },
    resolution: { type: 'string', description: 'WIDTHxHEIGHT. Required for LTX (even sides >= 64; rounded /64 sides <= 1920 and <= 2,064,384 px). Optional for minimax-h3 (256..2048, multiples of 32, <= 1,032,192 px; omitted lets the backend pick).' },
    fps: { type: 'integer', enum: [24, 25, 48, 50], default: 24, description: 'Requested output frame rate (minimax-h3 requires 24).' },
    generateAudio: { type: 'boolean', default: true, description: 'Request generated audio. On minimax-h3, false strips the stereo soundtrack locally after download and retains .native.mp4. External speech conditioning is not supported by this gateway.' },
    reserveUsd: { type: 'number', minimum: 0, description: 'Explicit total budget reservation; gateway prices are unverified. Use zero only when the deployment has no per-call bill, e.g. 0. This is not a provider invoice cap.' },
    ...output,
};
const generation = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
export const GENAI_TOOLS = [
    ...NATIVE_GENAI_TOOLS,
    { name: 'astra_genai_text2video', title: 'Generate GenAI LTX or MiniMax H3 video from text',
        description: 'Generate and save an MP4 through the ASTRA GenAI common API (POST /v1/generations, mode text2video) on LTX-2.5 or minimax-h3. Use video_plan/video_execute for configured episodes. Requires ASTRA_GENAI_API_KEY, a separate gk_ token from ASTRA_VIDEO. minimax-h3 runs POST /v1/generations/validate before submitting with X-Request-Id for 23-hour replay recovery, always generates 24 fps stereo audio (generateAudio:false mutes locally after download), and accepts optional 32-aligned dimensions (256..2048, <=1,032,192 px), 124..345 frames on 17n+5 and 8..50 inference steps. Plain distilled LTX takes registered LoRAs where advertised. Legacy astra_text2video remains a separate server adapter.',
        inputSchema: { type: 'object', properties: video, required: ['prompt', 'model', 'reserveUsd'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_img2video', title: 'Generate GenAI LTX or MiniMax H3 video from keyframe images',
        description: 'Generate an MP4 from a start frame and/or end frame (plus optional LTX MSR subject references) on LTX-2.5 or minimax-h3.\nUse video_plan/video_execute for configured episodes. Requires ASTRA_GENAI_API_KEY. LTX requires exactly one imageUri or imagePath, optional lastFrame, optional distilled MSR references (1..4 subjects + 1 background, voice samples on subjects 1..2) or dev keyframes. minimax-h3 accepts start frame and/or lastFrame (at least one, so lastFrame alone is allowed), PNG/JPEG aspect ratio 1:4..4:1, validates via /v1/generations/validate, submits with X-Request-Id for 23-hour replay recovery, and mutes locally when generateAudio:false (for H3 multimodal references use astra_genai_reference). Do NOT use for supplied speech or recovery — use astra_genai_audio2video or astra_genai_video_status. Returns: jobId, status, videoPath, downloaded, review and receiptPath; resume that receipt without resubmitting.',
        inputSchema: { type: 'object', properties: { ...video, keyframes,
                prompt: { ...video.prompt, maxLength: 8000, description: 'Up to 2000 characters for plain LTX I2V, 5000 with LTX MSR references, or 8000 non-blank characters for minimax-h3.' },
                referenceStrength: { type: 'number', minimum: 0, maximum: 1, description: 'Reference adherence on distilled MSR I2V. The backend sets the supported range.' },
                referenceFrames: { type: 'integer', enum: [25, 33], description: 'MSR reference frame count.' },
                skipStage2: { type: 'boolean', description: 'Half-size preview for reference-conditioned I2V where supported.' },
                imageUri: { type: 'string', description: 'Public HTTPS PNG/JPEG URL, PNG/JPEG data URI, or (minimax-h3) genai-file:// URI. Mutually exclusive with imagePath.' },
                imagePath: { type: 'string', description: 'Local PNG/JPEG start image (at most 32 MiB, 4096 px per side; minimax-h3 aspect 1:4..4:1).' },
                lastFrameUri: { type: ['string', 'null'], description: 'Optional final-frame HTTPS URL, data URI, or (minimax-h3) genai-file:// URI; LTX requires duration or numFrames.' },
                lastFramePath: { type: 'string', description: 'Optional local PNG/JPEG final frame; minimax-h3 allows lastFrame alone without a start frame.' },
                openingPositions: openingPositionsProperty,
                references: { type: 'array', minItems: 1, maxItems: 5, description: 'Additional references (LTX distilled MSR only). Supply openingPositions with these references. Up to four subject images followed by one optional background.', items: {
                        type: 'object', properties: {
                            imageUri: { type: 'string', description: 'HTTPS/data PNG/JPEG reference, e.g. https://example.com/hero.png; exclusive with imagePath.' },
                            imagePath: { type: 'string', description: 'Local PNG/JPEG reference, e.g. /tmp/hero.png; exclusive with imageUri.' },
                            background: { type: 'boolean', default: false, description: 'True for the single background reference, e.g. true; false for subjects.' },
                            ...subjectVoice,
                        }, oneOf: [{ required: ['imageUri'] }, { required: ['imagePath'] }], additionalProperties: false,
                    } },
                // Only with references: they run on the MSR backend, which needs one of these to evaluate negativePrompt.
                ...msrGuidance,
            }, dependencies: { references: ['openingPositions'] }, required: ['prompt', 'model', 'reserveUsd'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_audio2video', title: 'Generate GenAI LTX video driven by an audio track',
        description: 'Render a clip whose length and motion follow a supplied speech or sound track through ASTRA GenAI audio-to-video (POST /v1/generations, mode audio2video), then save an MP4. Use video_plan/video_execute for configured episodes. Requires ASTRA_GENAI_API_KEY. The output length equals the audio length (local maximum 361 frames: 15.04 s at 24 fps, 14.44 s at 25, 7.52 s at 48, 7.22 s at 50; longer audio returns 422). Mono or stereo only; three or more channels return 422 instead of a downmix. The sample rate is kept, so only AAC standard rates 7350-96000 Hz (e.g. 48000, 44100) are accepted; others such as 192000 return 422. The gateway copies the backend soundtrack without a second encode, but the backend encodes it once, so the result is not bit-identical to the input. The native pipeline uses dev. A ComfyUI gateway can advertise distilled A2V. The audio sets the length. Timed image pins require gateway keyframes support. Lip-sync quality is unmeasured; inspect mouths before acceptance. Persists job identity before polling; recover with astra_genai_video_status.',
        inputSchema: { type: 'object', properties: {
                prompt: { ...video.prompt, maxLength: 2000, description: 'Speaker, setting and action. Required even with an image; the local backend accepts at most 2000 characters (longer returns 422).' },
                negativePrompt: { type: 'string', minLength: 1, maxLength: 2000, description: devNegative },
                model: { type: 'string', enum: ['ltx-2.5-22b-dev', 'ltx-2.5-22b-distilled'], description: 'Select the audio2video model advertised by this gateway.' },
                ...sampleOptions, resolution: video.resolution, fps: video.fps, keyframes,
                audioPath: { type: 'string', description: 'Local .wav/.mp3/.m4a/.ogg/.opus sent as a data URI; at most about 11.25 MB (15,000,000 base64 characters); sample rate 7350-96000 Hz standard values. Mutually exclusive with audioUri.' },
                audioUri: { type: 'string', description: 'Public HTTPS audio (gateway fetches up to 32 MiB) or an audio/wav, audio/mpeg, audio/mp4 or audio/ogg data URI with at most 15,000,000 base64 characters.' },
                imagePath: { type: 'string', description: 'Optional local PNG/JPEG first frame; mutually exclusive with imageUri.' },
                imageUri: { type: 'string', description: 'Optional public HTTPS PNG/JPEG or data URI first frame.' },
                lastFramePath: { type: 'string', description: 'Optional local PNG/JPEG final frame; requires a first image.' },
                lastFrameUri: { type: 'string', description: 'Optional HTTPS/data PNG/JPEG final frame; requires a first image. Placed on the last frame kept after trimming to the audio.' },
                reserveUsd: video.reserveUsd, ...output,
            }, required: ['prompt', 'model', 'resolution', 'reserveUsd'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_text2img', title: 'Generate a GenAI DashScope image',
        description: 'Generate one PNG through the ASTRA GenAI DashScope route. Use image_plan/image_execute with an explicit reserveUsd for configured production. Requires ASTRA_GENAI_API_KEY. Text-only, at most 800 characters. For a source image use astra_genai_edit (img2img or masked inpaint); no multi-image fusion. Images containing readable text require GPT Image 2. Distinct from local image_local_generate. Saves the provider response before download; never retries an ambiguous generation automatically.',
        inputSchema: { type: 'object', properties: {
                model: { type: 'string', description: 'Deployed DashScope image model ID; provider names do not prove availability on this gateway.' },
                prompt: { type: 'string', minLength: 1, maxLength: 800, description: 'Single text prompt, at most 800 characters; never silently truncated.' },
                size: { type: 'string', default: '1024*1536', description: 'Provider size in WIDTH*HEIGHT notation; deployment validates supported sizes.' },
                seed: { type: ['integer', 'null'], minimum: 0, maximum: 2147483647, description: 'Optional provider random seed; null delegates to the provider.' },
                promptExtend: { type: 'boolean', default: false, description: 'Expand a short descriptive prompt with the shared LLM; failure uses the original. Leave false for exact reference instructions. Returns usedPrompt.' },
                steps: { type: 'integer', minimum: 1, maximum: 12, description: 'Denoising steps (server default 9).' },
                ...output,
            }, required: ['model', 'prompt'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_edit', title: 'Edit a GenAI image or masked region',
        description: 'Transform one source PNG/JPEG with img2img or repaint its mask with inpaint. Use image_plan operation edit and image_execute for configured production. Requires ASTRA_GENAI_API_KEY. Supply exactly one imagePath or imageUri; inpaint also needs exactly one maskPath or maskUri. White mask pixels (grayscale >=128) change, black stays. Local files become data URIs; HTTPS sources are fetched by the gateway. No multi-reference fusion. Use GPT Image 2 when readable text must appear or survive. Recovery downloads the saved response without regenerating.',
        inputSchema: { type: 'object', properties: {
                model: { type: 'string', description: 'Deployed image model, normally z-image-turbo.' },
                prompt: { type: 'string', minLength: 1, maxLength: 800, description: 'Requested changes and features to retain.' },
                mode: { type: 'string', enum: ['img2img', 'inpaint'], description: 'img2img changes the source globally; inpaint changes the masked region.' },
                imagePath: { type: 'string', description: 'Local source PNG/JPEG; mutually exclusive with imageUri.' },
                imageUri: { type: 'string', description: 'Public HTTPS PNG/JPEG or data URI; mutually exclusive with imagePath.' },
                maskPath: { type: 'string', description: 'Inpaint-only local mask with the source dimensions; mutually exclusive with maskUri.' },
                maskUri: { type: 'string', description: 'Inpaint-only HTTPS/data mask with the source dimensions; mutually exclusive with maskPath.' },
                size: { type: 'string', description: 'Optional WIDTH*HEIGHT cover/center crop. Omit to retain source dimensions within server limits.' },
                strength: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'Change strength; server defaults img2img 0.6, inpaint 1.0.' },
                steps: { type: 'integer', minimum: 1, maximum: 12, description: 'Denoising steps; server default 9.' },
                seed: { type: ['integer', 'null'], minimum: 0, maximum: 2147483647, description: 'Optional reproducibility seed.' },
                promptExtend: { type: 'boolean', default: false, description: 'Optional rewrite with original-prompt fallback. Keep false for precise edits; usedPrompt reports the actual prompt.' },
                ...output,
            }, required: ['model', 'prompt', 'mode'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_msr', title: 'Generate an LTX video from subject and background references',
        description: 'Combine character, clothing, object and background references in one MSR video through ASTRA GenAI (POST /v1/generations, mode msr, model ltx-msr). Configured episodes plan a whole scene with video_plan, which uses astra_genai_scene. Requires ASTRA_GENAI_API_KEY. Up to four subject images and one background; place the background last and number prompt images in that order. Local PNG/JPEG files are shrunk to the render size and, with local voice samples, uploaded in chunks as gateway file ids (data URIs where the gateway has no upload API). MSR is a server-selected deployment with no model parameter, independent of saved LTX v2 weights. It cannot pin first/last frames; use img2video for frame control. Speech and effects are rendered natively. Subjects 1 and 2 may carry an optional voice sample of the character (audioPath or audioUri, at most 10 s, about 5 s used); write any dialogue in the prompt. The model imitates the timbre of the sample and does not preserve it; without a sample the voice follows the prompt. A sample sent to a backend that cannot take it is refused by the gateway at submission, before a job is reserved. Saves a job receipt and resumes via video_status without resubmission.',
        inputSchema: { type: 'object', properties: {
                prompt: { type: 'string', minLength: 1, maxLength: 5000, description: 'Positive action and reference roles. The assembled prompt must fit the deployed prompt_max_chars. No automatic subtitle instructions are appended. Put unwanted text terms in negativePrompt when negative conditioning is enabled.' },
                negativePrompt: { type: 'string', minLength: 1, maxLength: 5000, description: 'Separate negative conditioning, e.g. subtitles, captions, text overlays. Requires guidanceScale > 1 or nagScale > 0, plus live backend negative_prompt support; otherwise refused before submission.' },
                ...msrGuidance,
                openingPositions: openingPositionsProperty,
                references: { type: 'array', minItems: 1, maxItems: 5, description: 'At most four subjects and one background. Exactly one URI or path per reference.', items: {
                        type: 'object', properties: {
                            imageUri: { type: 'string', description: 'Public HTTPS PNG/JPEG or data URI.' },
                            imagePath: { type: 'string', description: 'Local PNG/JPEG path, instead of imageUri.' },
                            background: { type: 'boolean', default: false, description: 'Marks the single background reference; put it last.' },
                            ...subjectVoice,
                        }, additionalProperties: false,
                    } },
                skipStage2: { type: 'boolean', description: 'Request a half-resolution first-stage MSR preview on supporting backends.' },
                referenceStrength: { type: 'number', minimum: 0, maximum: 1, default: 1, description: 'Reference adherence strength.' },
                referenceFrames: { type: 'integer', enum: [25, 33], default: 33, description: 'MSR reference frame count.' },
                width: { type: 'integer', minimum: 64, maximum: 1920, multipleOf: 64, default: 1536, description: 'Output width; width times height must not exceed 2,064,384.' },
                height: { type: 'integer', minimum: 64, maximum: 1920, multipleOf: 64, default: 1024, description: 'Output height.' },
                numFrames: { type: 'integer', minimum: 25, maximum: 361, description: '8k+1 frames, default 121. Omit when duration is supplied.' },
                duration: { type: 'number', exclusiveMinimum: 0, maximum: 360, description: 'Seconds rounded to the nearest 8k+1 frames (ties shorter), which must fit 25..361. Mutually exclusive with numFrames.' },
                frameRate: { type: 'number', minimum: 1, maximum: 60, default: 24, description: 'Output frames per second.' },
                seed: { type: 'integer', minimum: 0, maximum: 2147483647, default: 42, description: 'Reproducibility seed.' },
                reserveUsd: video.reserveUsd,
                ...output,
            }, required: ['prompt', 'references', 'openingPositions', 'reserveUsd'], additionalProperties: false }, annotations: generation },
    { name: 'astra_genai_reference', title: 'Generate a MiniMax H3 video from ordered references',
        description: 'Generate a 24 fps MP4 with stereo audio through the ASTRA GenAI common API (POST /v1/generations, model minimax-h3, mode reference2video). ' +
            'Accepts 1..12 ordered references (at most 9 PNG/JPEG images with 1:4..4:1 aspect ratio, 3 MP4 videos up to 100 MiB uploaded via /v1/uploads, 3 audio clips up to 15 s; at least one image or video). ' +
            'Supply either exact request-order references[] ({type, path|uri}) or split referenceImagePaths/referenceVideoPaths/referenceAudioPaths. ' +
            'Labels (<Picture N>, <Video N>, <Audio N>) are numbered in request order, and every reference video carrying an audio track also consumes an <Audio N> slot (soundtrack_label). ' +
            'Validates via POST /v1/generations/validate and checks resolved.references labels before submitting with X-Request-Id for 23-hour replay recovery. ' +
            'Set workflow:"draft_544" with exact 960x544 or 544x960 resolution (no video references, no numInferenceSteps or referenceImageShortEdge) to produce an h3_stage=0 draft compatible with astra_genai_h3_upscale. ' +
            'generateAudio:false strips the soundtrack locally after download and retains .native.mp4. Requires ASTRA_GENAI_API_KEY.',
        inputSchema: { ...zodToJsonSchema(genaiReferenceSchema, { $refStrategy: 'none' }), type: 'object' }, annotations: generation },
    { name: 'astra_genai_scene', title: 'Generate one GenAI scene or H3 extension',
        description: 'Render a scene of 1..8 shots as one video through the GenAI gateway\'s scene mode (POST /v1/generations, mode scene), or continue an existing MiniMax H3 544p draft/extend clip without a cut via mode extend (extend_544) when extendReceiptPath (or standalone extendGenerationId) is given. Configured episodes reach it through video_plan/video_execute, which compose the scene or continuation from the storyboard. ' +
            'Write one prompt for the whole scene and name each input with a placeholder ({cast.role}, {cast.image}, {cast.voice}, {reference.image}); the gateway numbers them and adds no sentence. ' +
            'Each shot has its frame count and may open on a picture: the first is the opening frame, a later one guides the model, and the model paces the cuts. ' +
            'Production scenes take pictures of at most two speaking people and two character pictures total; H3 can bind a declared silent face in a free character picture slot. H3 renders a six-step 960×544 or 544×960 draft and takes two voices. H3 extend_544 continues a completed 544p draft or extend take over a 22-frame latent overlap (102..323 net-new frames on a 17k grid at 24 fps, single shot without shot images, inherited canvas). Use astra_genai_h3_upscale when the user requests an upscale or delivery. LTX takes 1..4 subject images including objects, one background and two voices (a voice rides on its cast member\'s first picture), 361 frames at most. ' +
            'The scene or extension is checked with POST /v1/generations/validate before it is submitted, rendered on the model’s native frame grid and cut back to the shots\' frames. Requires ASTRA_GENAI_API_KEY. Returns jobId, status, videoPath and receiptPath; recover with astra_genai_video_status.',
        inputSchema: { ...zodToJsonSchema(genaiSceneSchema, { $refStrategy: 'none' }), type: 'object' }, annotations: generation },
    { name: 'astra_genai_h3_upscale', title: 'Refine an H3 scene, extend, or draft_544 reference take',
        description: 'Upscale an approved H3 staged draft (scene, extend, or reference2video workflow:"draft_544", h3Stage=0) from its local gateway receipt. Level 1 returns 1088p; level 2 continues through level 1 to 4K. For extended takes, verifies the 22-frame overlap and trims leading overlap frames/audio from the delivered clip while retaining the untrimmed master at .native.mp4. Call only for an explicit upscale or upload request. Returns the verified video and receipt, and refreshes affected storyboard finals.',
        inputSchema: { ...zodToJsonSchema(h3UpscaleSchema, { $refStrategy: 'none' }), type: 'object' }, annotations: generation },
    { name: 'astra_genai_video_status', title: 'Recover an existing GenAI video job',
        description: 'Read a local GenAI receipt and query GET /v1/generations/{id}. Scene, H3 extend, H3 upscale, and MiniMax H3 text2video/image2video/reference2video receipts whose response was lost replay their saved request under the same X-Request-Id within 23 hours, returning the original job rather than a new one. Optionally download a completed MP4. Requires the same configured gateway and token. For managed requests prefer video_status action:refresh, which also updates the managed reservation receipt. Does not recover legacy ASTRA jobs.',
        inputSchema: { type: 'object', properties: {
                receiptPath: { type: 'string', description: 'Local .astra-genai.json receipt written beside the video output.' },
                download: { type: 'boolean', default: false, description: 'Download and verify completed output; never starts generation.' },
            }, required: ['receiptPath'], additionalProperties: false },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true } },
];
