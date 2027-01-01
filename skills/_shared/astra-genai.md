# Unified ASTRA GenAI adapters

## Common generation API for video (user directive, 2026-11-25)

Every GenAI video request goes through the gateway's common generation API. The adapters keep
their own argument schemas and `astra-genai-video.ts` writes the common body:

| Tool | Request |
|---|---|
| `astra_genai_text2video` | `POST /v1/generations` `{kind:"video", mode:"text2video", input:{text}, parameters:{width?, height?, fps, duration_seconds or num_frames, generate_audio, …}}` (LTX-2.5 and `minimax-h3`) |
| `astra_genai_img2video` | `mode:"image2video"`: LTX `input.images:[{url}]`, `input.last_frame`, `input.keyframes:[{url, frame_idx}]`, `input.references:[{url, background, audio:{url}}]`; `minimax-h3` start frame and/or `last_frame` (at least one, 1:4–4:1 aspect ratio) |
| `astra_genai_reference` | `model:"minimax-h3"`, `mode:"reference2video"`: `input.text` + 1–12 ordered `input.references:[{type:"image"|"video"|"audio", url}]` (`<Picture N>`, `<Video N>`, `<Audio N>` in request order; sound-bearing videos consume `<Audio N>`), optional `workflow:"draft_544"` → `astra_genai_h3_upscale` |
| `astra_genai_audio2video` | `mode:"audio2video"` (LTX only): `input.audio:{url}` sets the length; no duration and no `generate_audio` |
| `astra_genai_msr` | `model:"ltx-msr"`, `mode:"msr"`: the references are `input.images` |
| `astra_genai_scene` | `mode:"scene"` (or `mode:"extend"` when `extendReceiptPath`/`extendGenerationId` is supplied on `minimax-h3`): one storyboard scene or H3 long-take continuation, `input.prompt` with `{cast.role}`, `{cast.voice}` and `{reference.image}` names, `input.cast`, `input.references`, `input.shots` |

Status is `GET /v1/generations/{id}` (`queued`, `running`, `succeeded`, `failed`, `cancelled`,
with `outputs[0].url`); it also reads jobs that older provider routes created, so older
receipts stay recoverable. `GET /v1/models` lists each model's modes, fields by mode, limits and
scene-mode numbers. A scene is compiled with `POST /v1/generations/validate` when it is planned
and again before it is submitted; it travels with an `X-Request-Id` derived from its body, and
a lost response is recovered by replaying the saved body within 23 hours, which returns the
first job. The scene renders on the next 8k+1 frame count and is cut back to the storyboard's
frames. See [video routing](video-routing.md) for what scene mode takes and refuses.

Use the saved `engine: "astra-genai"` selection. Legacy `astra` keeps its original
server and local `zimage` keeps mflux. Do not switch engines after an error.
Images that display or preserve readable text use **GPT Image 2**, including edits
of packaging, signs and lettered clothing; apply the scoped image-model override.

## Choose an operation from the shot or asset

| Need | Managed operation / tool | Preparation |
|---|---|---|
| New illustration or source frame | image `text` / `astra_genai_text2img` | Describe subject, setting, composition and lighting. |
| Change an existing image's style or overall appearance | image `edit` / `astra_genai_edit`, `mode:"img2img"` | Reuse one inspected source. Start near strength 0.6 and specify what to preserve. |
| Correct one region while keeping the surrounding image | image `edit` / `astra_genai_edit`, `mode:"inpaint"` | Source plus same-size mask: white (grayscale ≥128) changes, black stays. |
| Preserve a character, outfit, prop and setting in a moving shot | video `reference` / `astra_genai_msr` (LTX) or `astra_genai_reference` (`minimax-h3`) | Reuse inspected character, clothing, prop and location sheets; LTX takes up to four subjects plus one background, `minimax-h3` takes 1–12 ordered image/video/audio references (`<=9` images, `<=3` videos, `<=3` audio). |
| Animate a particular first frame or reach a final frame | video `image` / `astra_genai_img2video` | Start image and optional last frame (`minimax-h3` also accepts `lastFrame` alone); distilled LTX can also carry separate subject/background references with combined MSR conditioning. |
| Motion without identity references | video `text` / `astra_genai_text2video` | Explicit action, timing and camera intent (LTX-2.5 or `minimax-h3`). |
| A clip that follows a recorded speech or sound track | video `audio` / `astra_genai_audio2video` | One mono/stereo audio file (LTX only); optional first/last image. The clip length equals the audio. |

### MiniMax H3 common API (`text2video`, `image2video`, `reference2video`)

- Default storyboard scenes on `engine:"astra-genai"` keep using `astra_genai_scene` (`mode:"scene"`). Explicit `operation:"text"|"image"|"reference"` (or `tool:"astra_genai_text2video"|"astra_genai_img2video"|"astra_genai_reference"`, standalone, or channel assets) routes to the common `minimax-h3` modes.
- Common `minimax-h3` limits: non-blank `prompt` (1–8,000 chars), optional paired `resolution` (`256..2048`, multiple of 32, `<=1,032,192` pixels), `fps: 24`, `duration` or `numFrames` snapped up to `17n+5` in `124..345` frames (default `124`), `numInferenceSteps` `8..50` (default `16`), and `seed` `0..2147483647`.
- Every `minimax-h3` T2V, I2V and R2V submission runs `POST /v1/generations/validate` first, persists the exact submitted body and `submittedSha256`, and sends a deterministic `X-Request-Id` so `astra_genai_video_status` and `video_status action:refresh` safely recover lost acknowledgements within 23 hours.
- `minimax-h3` always generates stereo audio natively. Passing `generateAudio: false` sends `generate_audio: true` on T2V/I2V (omits it on R2V), then strips audio losslessly with `ffmpeg -c:v copy -an` after download while preserving the stereo original at `.native.mp4`.
- `astra_genai_reference` accepts either exact request-order `references[]` (`{type:"image"|"video"|"audio", path|uri}`) or split `referenceImagePaths` / `referenceVideoPaths` / `referenceAudioPaths`. Labels `<Picture N>`, `<Video N>` and `<Audio N>` follow request order, and every video reference carrying an audio track also consumes an `<Audio N>` slot (`soundtrack_label` from `/validate`). Local MP4 video references (up to 100 MiB) upload via `/v1/uploads` as `genai-file://`.
- Setting `workflow: "draft_544"` on `astra_genai_reference` requires exact `960x544` or `544x960` resolution, zero video references, and no custom `numInferenceSteps` or `referenceImageShortEdge`; its completed stage-0 receipt (`h3Stage: 0`) chains directly into `astra_genai_h3_upscale` (Level 1 1088p → Level 2 4K).
- **MiniMax H3 long-take extension (`mode: "extend"`, `extend_544`)**: pass `extendReceiptPath` (a completed `h3Stage: 0` `scene`, `extend`, or `draft_544` `reference2video` receipt with untrimmed tail) on `astra_genai_scene`, or declare `videoDirection.continuation: { previousShotId: "<prevShotId>" }` (or `{ sourceVideoPath }`) on a storyboard shot to chain seamlessly from the preceding shot's selected 544p take. Renders 102–323 net-new frames on the `17k` grid (4.25–13.46 s at 24 fps) over a 22-frame (~0.92 s) latent overlap. The 544p output is trimmed by the gateway; upscaling (`astra_genai_h3_upscale` Level 1/2) verifies `outputs[0].overlap_frames === 22`, trims the leading 22 frames and matching audio from the delivered file for exact 544p frame alignment, and keeps the untrimmed upscaled file at `.native.mp4`. Place opening dialogue after a brief beat (~1.8 s on the untrimmed clock). Requires gateway `H3_EXTEND=true` and backend `ready_extend`.

Actively consider these operations during asset and shot planning. Prefer a targeted
edit when the existing asset already fits most of the shot. Prefer MSR when continuity
requires separate identity/outfit/prop/background sheets. A single reference also
works; do not invent extra references to fill slots. Z-Image cannot fuse multiple
source images into one still. Never hide that limit by dropping references.

`astra_genai_img2video` accepts `imagePath`/`imageUri`, optional
`lastFramePath`/`lastFrameUri`, and an independent `references` array. Each
reference has exactly one `imagePath` or `imageUri` plus optional `background`.
The limit is four subjects and one background in addition to the two temporal
frames. With references, select `ltx-2.5-22b-distilled` and an explicit duration or `numFrames`;
a backend without combined image conditioning is refused by the gateway at
submission, before a job is reserved. This runs the distilled MSR IC-LoRA path; dev accepts temporal images. Direct Desktop I2V takes start/end only. Unsupported inputs are rejected, never
dropped. When the backend takes voice samples, subject 1 and
subject 2 can each carry an `audioPath` or `audioUri`. Put the spoken words in
the prompt. Each sample conditions the voice for its own subject. The opening
image stays in the top-level `imagePath` or `imageUri`. `generateAudio:false` strips the generated soundtrack.

T2V and I2V accept `numFrames` (25..361, 8k+1) or whole-second `duration`.
Omit both for automatic length without an end image or subject references.
The prompt is sent as written and fits 2,000 characters. Describe every cut in it.
The adapters take no `shots` text (user directive 2026-11-25).
Standalone MSR accepts `skipStage2` for a half-size preview where the backend supports it.

I2V and A2V accept timed `keyframes` on gateways advertising
`limits[mode].temporal_images_including_endpoints`. Send an image path or URI, zero-based
`frameIdx`, optional strength (0–1) and optional compression `crf` (0–51).
The two endpoint pins and all timed images share eight slots. On the storyboard use
`visual.frames.keyframes[].atSeconds`. A saved `storyboardKeyframes` timeline supplies
its intermediate pictures and the onset of a held ending when explicit keyframes are absent.
A2V takes the original track and uses its decoded length. Subject portraits are independent
of timed images and require reference-conditioned I2V or MSR.

`video_plan` and submission check the selected model and mode in `/v1/models` before
using version-dependent fields. A v2 endpoint on an older gateway can lack
`negative_prompt` even when the separate MSR endpoint advertises negative conditioning.

Both MSR routes require `openingPositions` with references. Number the subject
images starting at 1, with the background last. For each person supply their
`character`, all their `images` and a viewer-relative `position` showing their
depth, posture or landmark. The adapter prepends these positions to the prompt
and enforces the gateway's 2,000-character limit on the assembled text. A prop
reference takes `nonCharacter:true`; a scene with only props takes
`openingPositions:[]`. For existing shots, author positions with `shot_prompt`
before the next generation. Existing jobs can still be retrieved by receipt.
On a shot-video board (`STORY.shotVideoVersion`) one request renders one shot, and
the positions `shot_prompt` records on that shot are the request's opening positions.

For a structured `first`/`first_last` shot, `video_plan` binds every reference
whose `use` is `video` or `both`, orders the background last and records its
hash. `use:image` stays an input to the source image only. Legacy silent
reference-frame shots use their opening image as the first frame and preserve
their authored video references.

Write each reference's role and prompt index in the shot's generation plan. Put
non-background references first and the background last: the gateway moves the
background to the final slot. In an episode the background slot carries the shot's start
image, which `shot_image` composed from its characters, place and props (user directive
2026-10-31); `video_plan` sends it there and leaves the plain place picture out. Describe actions with those image numbers. Inspect
results for identity, clothing, object ownership, background and unintended text;
metadata or a completed response is not a visual review.

## Credentials and selection

`ASTRA_GENAI_API_KEY` is the `gk_` token issued by the approved GenAI console account.
`ASTRA_GENAI_URL` defaults to `https://genai.astravision.co.kr`. Company Google login
supports verified `astravision.co.kr` and `astratech.vn` accounts; pending accounts
need console approval. A Firebase ID token and `ASTRA_VIDEO` key are not substitutes.
Keep credentials in the environment or external SNS token directory, never the board.

LTX v2 uses saved `model` (`ltx-2.5-22b-distilled` or `ltx-2.5-22b-dev`) and
`resolution`. **MSR uses the server's dedicated deployment, not those v2 weights**;
it accepts no model parameter. Choosing reference/MSR explicitly chooses that
operation's deployment. The plan retains the saved selection for provenance and
its adapter deployment identifies MSR. Saved `WIDTHxHEIGHT` becomes width/height;
unsupported geometry fails rather than being silently resized. Image selection
uses the deployed model, currently `z-image-turbo`.

Use `image_catalog` → `image_plan` → `image_execute` and
`video_catalog` → `video_plan` → `video_execute`. Set the actual spending authorization
in `PRODUCTION.imageAuthorization` / `videoAuthorization`. Supply explicit
`reserveUsd` (image plan field, video args field); gateway pricing is unverified.
Zero is an explicit estimate, not an inferred price. Existing approval persists.
Use `videoProvider:"api"` for storyboard compatibility. Do not use legacy
`prepare-astra-shot.js` or `render-astra-shot.js` for this engine.

## Images and prompt expansion

Both image tools accept `model`, `prompt` (1–800 characters), optional `seed`,
`steps` (1–12; server default 9), and `promptExtend` (default false).
`steps` maps to API `parameters.num_inference_steps`.

Edits require explicit `mode` and exactly one `imagePath` or `imageUri`. Inpaint
also requires exactly one `maskPath` or `maskUri`; img2img takes no mask.
Local PNG/JPEG files become data URIs. URI inputs accept public HTTPS PNG/JPEG
or PNG/JPEG data URIs; the gateway rejects internal addresses and redirects.
Local source/mask files are hash-bound to managed plans so changed files need a
new plan. Sources are limited to 32 MiB and 4096 pixels per side.

`strength` is greater than 0 and at most 1 (server defaults: img2img 0.6, inpaint 1).
Omit `size` in edits to keep source dimensions within server limits; explicit
`WIDTH*HEIGHT` means cover plus center crop. Text generation defaults to `1024*1536`.
No negative prompt, nonzero CFG, quantization or multiple-source fusion is exposed.

Use `promptExtend:true` for short descriptive prompts that benefit from more scene
detail. Keep it false for precise masking instructions, reference numbering, exact
composition or already detailed prompts. The shared Ollama rewrites the prompt;
errors, timeouts and empty responses use the original and continue generation.
The result and saved receipt expose `promptExtension: applied|fallback` from the
response header and `usedPrompt` from the response text. Inspect that text when
available; do not claim a rewrite happened without evidence. First calls may be
slower. A fallback is not a reason to repeat generation automatically.

Example `image_plan` args for a local correction (operation `edit`):

```json
{"mode":"inpaint","prompt":"Replace only the sky with a violet sunset; retain the building and person.","imagePath":"assets/source.png","maskPath":"assets/sky-mask.png","strength":0.9,"steps":9,"promptExtend":false}
```

## MSR and v2 video

`astra_genai_msr` accepts `prompt` (1–2000 characters), `references` (1–5) and
`reserveUsd`. Each reference has exactly one `imagePath` or `imageUri`, plus optional
`background:true` (maximum one). Local paths are relative to the episode in managed
plans. At execution the original pictures and voice
samples go up to the gateway in chunks (`POST /v1/uploads`, each chunk resent on its
own) and travel as `genai-file://` ids. A gateway without the upload API, or one that
answers 429/507, gets PNG/JPEG data URIs instead; such an inline request above 8 MB is
not sent (`msr_body_too_large`), to preserve the original media. Local paths are
hash-bound to the plan. Backend upload IDs are not accepted.

Optional MSR controls: `referenceStrength` 0–1 (default 1), `referenceFrames` 25 or
33 (default 33), `width`/`height` multiples of 64, each 64–1920 and total at most
2,064,384 pixels; `frameRate` 1–60 (default 24), `seed` 0–2147483647 (default 42).
Use `numFrames` (25–361, `8k+1`, default 121) **or** `duration` in seconds.
Duration rounds to the nearest `8k+1` with ties shorter and must fit 25–361 frames.
Measure actual output duration before assembly; do not assume it covers an exact
speech duration. `requiredSeconds`, first/last frames, LoRA, retake and a supplied
speech track are not part of this MSR contract.

MSR preserves the positive prompt without appending text-suppression instructions.
Keep unwanted text terms in `negativePrompt` when negative conditioning is enabled;
write the positive prompt as the desired action and spoken dialogue. Existing authored
prompts are not rewritten automatically: remove old subtitle instructions before replanning.
The full prompt must fit 2,000 characters; shorten action prose when needed, never
silently truncate dialogue. Inspect the output before claiming that it contains no text.

`negativePrompt` maps to `negative_prompt`; `guidanceScale` maps to `guidance_scale`
(1–10). Separate negatives require `guidanceScale > 1` or `nagScale > 0`: ordinary
CFG=1 without NAG ignores them. A backend without negative conditioning is refused by the
gateway at submission, before a job is reserved. The plugin never silently drops
the requested conditioning or raises CFG. Ordinary requests retain distilled CFG=1.
On 2026-11-08 at 00:38 KST, the live remote gateway returned
`{"msr":true,"voice_references":true,"negative_prompt":true,"prompt_max_chars":2000}`.
Deployment support can change, and the gateway checks it on each submission. The always-included prompt instruction also applies when
negatives are supplied; inspect generated footage before claiming subtitle absence.

Optional video-only NAG uses `nagScale` (0–100), `nagAlpha` (0–1) and `nagTau`
(0–10), mapped to `nag_scale`, `nag_alpha` and `nag_tau`. Omitted or zero scale
keeps NAG off and omits all three wire fields for older gateways. A positive scale
requires a nonempty `negativePrompt`, and a backend without NAG is refused by the gateway
at submission. Alpha and tau default to 0.25 and 2.5 on
the gateway. For an explicit trial, pass `negativePrompt:"subtitles, captions, text
overlays", guidanceScale:1, nagScale:11, nagAlpha:0.25, nagTau:2.5` in `video_plan.args`.
Plans and request fingerprints preserve these controls for execution and recovery.
NAG does not target audio attention. The local LTX-2.5 trial rendered successfully,
but both baseline and NAG clips were subtitle-free, so it did not establish suppression
effectiveness. Do not silently enable NAG or promise subtitle absence.

MSR renders speech and diegetic effects into its own soundtrack. **Voice samples are
optional (2026-10-31, user directive).** `video_plan` lays the prompt out as the model
card does (2026-10-31): the reference block first (`Image N: <role>, <purpose>` per image,
then the panel sentence, then `Audio N: <name>'s voice, belongs only to Image M.`), a blank
line, the author's action text, then each authored line the prompt does not already quote,
as `Image M speaks with visible lip movement synchronized with Audio N. Only this speaker
articulates the line. Preserve authored silent actions without adding listeners.
Audio N (Image M): "…"`. This preserves silent roles, including unconscious characters,
without introducing a listening cast into a solo shot. Write each MSR
reference's `purpose` as a visible description (who or what, clothing, materials), since
it becomes that image's description. For on-screen dialogue `video_plan` attaches each
speaker's pinned `voiceReference` sample to the subject image listed in that character's
`voiceReference.imagePaths`, as `references[i].audioPath`. Only subjects 1 and 2
take a sample (the gateway pairs `audio_ref1`/`audio_ref2` with `pic1`/`pic2`). A speaker
without a pinned sample, a speaker shown as subject 3 or later, or a gateway without sample
support leaves that speaker voiced from the prompt, with a plan warning; a sample longer
than five seconds and Korean dialogue also get warnings. A cut without
dialogue is a valid MSR cut; a voiceover line is a planning error because MSR's soundtrack
is the cut's audio. References are never reordered. The sample is a timbre reference, at
most 10 seconds of voice with no background sound; the model imitates it and does not
preserve it. A sample mixed with a music bed spread that bed under the whole tested scene,
and a clean sample left the room silent apart from the authored effects.

**Default character references (2026-12-23).** Use the [shot selection rules](video-routing.md#shot-character-references).
Each person takes one slot with one sheet (face, front, side, back) and carries their own voice.
Props and clothing share the four subject slots. A cast member without a reference (`visual.bystanders`) and unnamed
extras (`visual.extras`) reach the clip through the start image and the prompt, never as a
reference (user directive 2026-11-17); how well a clip holds a bystander's look is not measured yet. The shot's start image goes last, in the background slot. A test on 2026-10-31
(Kardum, same prompt and seed) kept one complete orc with the sheet's outfit front and back
with all three panels; the face alone invented a different armour. The panels-only render
dropped the topknot, which the face-panel hair instruction addresses.

MSR stages framing words wherever they sit in the prompt. On 2026-10-31 (s0101, seed 42)
the words "face close-up" in the panel sentence opened every render on a close-up of
Image 1; the same prompt without them opened wide, and moving the block after the action
turned the ending into a close-up cut instead. Keep shot sizes out of reference
descriptions and keep the reference block first.

A shot reference image is possible as one more slot (`role:"composition"`) or as the
background, but in the same test neither pinned the opening layout, which the model
recomposed; the subject slot cost the second character's outfit panel and the background
slot replaced the location. Use image-to-video when the first frame must match. Two
similar-looking characters (two green orcs) briefly traded outfits at the start of a
render, the subject blending the paper reports.

Model facts (Licon MSR V2 model card, arXiv 2609.18393, ComfyUI-LTX2.5-MSR 1.2.2). The
model takes up to five images; the paper trained mostly on two to five and has not
established more. It takes voice for up to two speakers, on pic1 and pic2; the node keeps a
hidden third audio input that the card does not support. Each voice slot is a 5-second
window with a 0.04-second margin: the first five seconds are used, the rest is cut, and a
shorter clip is not padded. Training captions are English; cross-language voice and unseen
voices are not established, and the paper reports voice mixing and inherited reference noise.
The card says ambient sound needs background music in the voice sample; this plugin still
sends voice-only samples, because a music bed in a sample spread under the whole tested
scene (2026-10-30), so ambience comes from the effects written in the prompt. The ComfyUI
text encoder left-pads prompts to at least 1,024 tokens and sets no upper cap; the binding
limit here is the gateway's 2,000-character MSR prompt. The official two-speaker sample
splits about 3,700 characters through a PromptRelay node into a reference-description block
(about 940) and an action script (about 2,700); the gateway bridge encodes one string.

`video_plan` reads scene-mode voice support from `GET /v1/models` (`scene.voices`), and
`POST /v1/generations/validate` refuses a scene whose backend cannot take samples before
approval. A direct request that carries a sample to such a backend is refused by the gateway
at submission, before a job is reserved.
`visual.video.voice` is retired and `sound.audioSource:"speech"` is refused on MSR.
`prepare-video-sound.js` sets `sound.audioSource:"video"` and routes `auto` effects
into the MSR soundtrack. MSR lines get no per-line TTS: `speech_manage plan_video` plans
the shot as `native`, `attach_video` binds the clip to the line revisions and sets
`sound.audioSource:"video"`, and an edited line marks the clip stale instead of asking for
audio.

**LTX project default (2026-10-30, user directive).** Choosing LTX at project setup
saves `{engine:"astra-genai", model:"ltx-2.5-22b-distilled", operation:"reference",
resolution:"1024x576"}` (16:9; `576x1024` for 9:16). The larger `1280x736` / `736x1280` is an
explicit episode or shot override; see [model settings](model-settings.md) for the LTX grid. `video_plan` uses the saved
`operation` for physical dialogue when a call names none. Silent shots can use image-to-video. For a voiced thought, keep the exact words and private delivery on a native-soundtrack take. If the selected operation cannot perform that line, report the unsupported operation. A shot keeps the lines
spoken in its view and one MSR render binds up to two pinned voices; set each camera setup's size and angle. A direct "LTX로 만들어줘"
physical-dialogue request means `astra_genai_msr` with the character image, the dialogue in the prompt
and the character's voice sample when one is pinned. The v2 operations preserve the saved
resolution. Do not convert it to historical 720-pixel presets: the live gateway can reject
those dimensions (observed 2026-11-08). Its current catalog advertises dimensions in multiples
of 64 and a 2,064,384-pixel ceiling; actual backend restrictions still apply. If the selected
size is rejected, inspect the live contract instead of silently selecting a different size.
A first-frame shot in an MSR project plans image-to-video without changing the saved settings.
Text and image to video take integer `duration`; the current frame ceiling also limits it.

The gateway acknowledged an MSR submission after 480 seconds while busy (2026-10-30), so
GenAI video submissions wait up to 15 minutes for the job ID.

Example `video_plan` args for operation `reference` (dimensions inherit selection):

```json
{"prompt":"The person in image 1 wears the jacket in image 2 and walks along the street in image 3.","references":[{"imagePath":"assets/person.png"},{"imagePath":"assets/jacket.png"},{"imagePath":"assets/street.jpg","background":true}],"duration":5,"referenceStrength":1,"reserveUsd":0}
```

T2V and I2V accept `numFrames` (25–361, 8k+1) or `duration` (whole seconds or automatic), `resolution`, optional
`fps` 24/25/48/50, `generateAudio` and provider `cameraMotion`. Image-to-video adds
exactly one `imagePath` or `imageUri` (HTTPS or PNG/JPEG data URI; a local file travels
as a data URI) and an optional `lastFramePath` or `lastFrameUri`. The gateway
validates deployment limits. Distilled I2V can combine these frames with four subject references and a background when the MSR backend advertises image conditioning.

Audio-to-video takes exactly one `audioPath` (local `.wav`/`.mp3`/`.m4a`/`.ogg`/`.opus`,
sent as a data URI) or `audioUri` (HTTPS, or an `audio/wav`, `audio/mpeg`, `audio/mp4`
or `audio/ogg` data URI), plus `prompt`, the model advertised for `audio2video`,
`resolution` and `fps`. Optional first image `imagePath`/`imageUri` and last frame
`lastFramePath`/`lastFrameUri` (needs a first image). There is no `duration`,
`generateAudio` or `cameraMotion`: the output length equals the audio, up to 361
frames (15.04 s at 24 fps, 14.44 s at 25, 7.52 s at 48, 7.22 s at 50; longer is 422).
A data URI may carry at most 15,000,000 base64 characters (about 11.25 MB of audio);
use HTTPS for larger files. Three or more channels are 422, never downmixed. The sample rate is not
changed: only AAC standard rates 7350–96000 Hz (e.g. 48000, 44100) pass; others such
as 192000 are 422. The
soundtrack is the supplied audio after one backend encode, not a bit-identical copy.
The native A2V pipeline uses dev weights. A local ComfyUI gateway advertises distilled A2V. Check `astra_genai_catalog kind:ltx_video` for active sampling controls and timeline limits.
Lip-sync quality is not yet measured on this gateway; inspect mouths before acceptance.

### Negative prompt on the v2 tools

LTX has no subtitle switch; negative conditioning is the only control. Pass
`negativePrompt` in `video_plan.args` (it maps to `negative_prompt`). Nothing adds it
automatically, and it is sent only when set.

| Tool and model | What happens |
|---|---|
| `astra_genai_audio2video` (dev only) | Forwarded. The pipeline already runs guided, so it costs no extra GPU time. |
| `astra_genai_text2video` / `astra_genai_img2video` on `ltx-2.5-22b-dev` | Forwarded, same as above. |
| `astra_genai_img2video` on distilled with `references` | Forwarded on the MSR path. Needs `guidanceScale > 1` or `nagScale > 0` (optional `nagAlpha`, `nagTau`), and the gateway refuses it at submission when the backend lists no negative conditioning or NAG. |
| distilled without `references` | Refused before submission: distilled sampling has no negative pass. Switch the cut to dev, or add a reference. |

On the dev pipelines an omitted `negativePrompt` keeps the engine default, which
(in `ltx_pipelines` 1.6.0) begins `has_subtitles, has_blurbox` and continues with quality terms. A
supplied value replaces that default, it is not appended. So leave it out unless the
default failed on this cut, and when you do write one, start from the default terms
you still want, e.g. `has_subtitles, has_blurbox, captions, text overlays, blurry,
distorted proportions`. The dev backend takes at most 2000 characters.
`guidanceScale` and the NAG fields without `references` are refused.

Planning and generation check `/v1/models` before submitting a version-dependent option. Older deployments can omit v2 negative conditioning while offering it on MSR. Negative conditioning steers the model
and does not guarantee text-free frames: keep the OCR check on the clip.

## Recovery and evidence

Generation POSTs are never retried automatically. Each output has a private
`.astra-genai.json` sidecar; an unknown submission identity requires usage inspection.
`video_status action:refresh` recovers v2 and MSR jobs via their original endpoints.
Standalone `astra_genai_video_status` takes `receiptPath` and optional `download:true`.
Reusing the same standalone video output and unchanged request resumes its existing job.
`image_status action:refresh` recovers text or edit downloads from the saved synchronous
response. An interrupted image or speech POST returns no job ID; never guess a request ID.

When a response was lost, read `astra_genai_jobs` before deciding anything else. It lists
the token's recent jobs on one gateway, newest first, and never submits, downloads or
changes a receipt. Pass `gateway` for the lane that took the request: `main` for LTX v2
and MSR video and for `astra_genai_text2img` / `astra_genai_edit`, whose DashScope route
stays on `ASTRA_GENAI_URL`; `image` (`astra_genai_image_generate` / `_edit`), `speech` or
`desktop` where that lane has its own URL and key. Check the returned `baseUrl` against
the receipt before reading a missing row as "never submitted".
Rows carry no prompt, so match the lost request by `endpoint`, `model` and `created_at`
and treat the match as evidence, not identity.

- `queued` or `running`: the gateway is still working. Wait and read again; do not
  resubmit or switch model.
- `succeeded`: a receipt that already holds this job recovers through the receipt tools
  above. Otherwise the outputs stay on the gateway at `status_url`
  (`/v1/generations/{id}`); no tool adopts a listed job into a receipt, so give the user
  the job ID and ask before requesting again. A `null` `status_url` is a synchronous
  image or speech call whose result was not kept: once no matching row is still
  `queued` or `running`, it has to be requested again.
- `failed` or `cancelled`: `error.code` is `invalid_input`, `generation_failed` or
  `cancelled`. Report it; a new request is a new attempt, not a silent retry.
- `submission_status: "uncertain"`: a local video submission was cut while sending and
  needs operator recovery on the gateway. Do not resubmit.
- `history: false`: the gateway is older than `GET /v1/jobs` and listed active jobs
  only, without `model`, `completed_at` or `error`; match by `endpoint` and
  `created_at`. A missing job there is finished or failed, not known.

The gateway keeps finished jobs for 24 hours and chat calls are not jobs. The list is
evidence for the user and for `image_status` / `video_status action:reconcile`; managed
receipts and reservations still close only through those tools.
Result downloads carry no gateway token. Keep receipts private; they can contain
signed result URLs. Existing outputs are not overwritten and cached hashes must match.

Contract: [gateway docs](https://genai.astravision.co.kr/docs) and the gateway's
[common generation API](https://github.com/ASTRA-TECHNOLOGY-COMPANY-LIMITED/genai-gateway/blob/main/docs/COMMON_GENERATION_API.md).
Video and queued H3 images use the common job envelope `id/status/outputs[].url`.
DashScope images use `request_id/output.choices/usage`.
Contract tests use synthetic media and mocked transport, not live GPU generation.

## Model-bound gateway (2026-10-25)

Existing `astra-genai` image/video selections keep the DashScope/LTX v2 contract.
Choose these explicit engines for the newer gateway; never infer deployment from a
model name, OS or localhost. All use the same `ASTRA_GENAI_URL` (root, without `/v1`)
and `ASTRA_GENAI_API_KEY`, except that `/v1/images/*` and `/v1/audio/*` go to
`ASTRA_GENAI_IMAGE_URL` / `ASTRA_GENAI_SPEECH_URL` with `ASTRA_GENAI_IMAGE_API_KEY` /
`ASTRA_GENAI_SPEECH_API_KEY` when those URLs are set — e.g. Qwen images and VoxCPM2 speech
on the local Mac gateway (`http://127.0.0.1:18081`) while video stays remote. The
Desktop can use `ASTRA_GENAI_DESKTOP_URL` and `ASTRA_GENAI_DESKTOP_API_KEY`.
When the Desktop and image gateway URLs match exactly, Desktop can use the same image gateway key.
The DashScope `astra-genai` image route stays on `ASTRA_GENAI_URL`. Receipts record the
origin they used. Production may run without MLX.

```json
{
  "image": {"engine":"astra-genai-native","model":"qwen-image-fast"},
  "speech": {"engine":"astra-genai","model":"voxcpm2"},
  "video": {"engine":"astra-genai-desktop","model":"ltx-2.5-fast","resolution":"270p"}
}
```

This is a `models` fragment. Read model IDs from `astra_genai_catalog`.
`kind:common` reads `/v1/models`, including H3 image scenes and LTX/MSR.
`kind:video` also reads that catalog. For the Desktop engine, use `kind:desktop_video`
to read `/v1/ltx/desktop/models`; `loras` and `contracts` also require Desktop. Preserve project, SNS,
style and production fields when updating; existing episode snapshots stay fixed.
No example grants spending permission. `capability_status` checks credentials only.

- Image `text` selects `astra_genai_image_generate`; `edit` selects
  `astra_genai_image_edit`. `size` uses `WIDTHxHEIGHT`, not `WIDTH*HEIGHT`.
  Edits accept `imagePath` plus up to nine `refImagePaths` in order and explicit
  `mode:edit|variation`. Actual model/protocol support comes from the image catalog.
  `loras:[{id,scale}]` uses registered IDs, maximum eight, scale 0–2; zero is kept.
  No masks, prompt expansion, arbitrary LoRA paths or reference dropping.
  Do not reuse DashScope step defaults: omit steps for the model's saved schedule.
- For queued H3 images, select `{engine:"astra-genai-native",model:"minimax-h3-image"}`.
  This model submits to `POST /v1/generations` with `kind:"image"` and `mode:"scene"`
  on `ASTRA_GENAI_URL`. The receipt records the job ID for `GET /v1/generations/{id}`.
  Download the signed PNG from the job without sending the gateway token. Use
  `image_status action:refresh` to recover a managed request. If its acknowledgement
  was lost, an explicit refresh uses the original idempotency key and unchanged body
  within 23 hours. The gateway returns the existing job or accepts the first submission
  if the request never arrived. After that window, check `astra_genai_jobs gateway:main`.
  Edits keep the first source's dimensions by default. Specify a supported size
  if the source falls outside the 256–2048 grid in multiples of 16. The first source
  and ordered references must fit the seven-picture aspect-ratio budget. The prompt
  can name them `{picture1.image}`, `{picture2.image}`, and so on.
  Saved `h3-image` selections use this route when the image gateway is the main gateway.
  A separate synchronous image gateway can still serve that legacy alias.
- Plan speech with `tts_plan`, a stable `requestId` and generator `tts_astra_genai`. Pass the plan ID and directory to `tts_execute`. `text` becomes `input`, `maxTokens` becomes `max_tokens` and
  `outputFormat` becomes `response_format`. The plugin supports WAV/MP3; the model
  may support fewer. VoxCPM2 requires WAV and speed 1. `voice` is an operator's
  registered ID; `instructions` require voice-design support. No client reference
  audio upload or continuation. Character `tts.engine` is `astra-genai`, with an
  explicit model alias and registered `voiceId`; `voiceDirection` maps to instructions.
  The `default` voice of a voice-design model (VoxCPM2) is shaped only by those
  instructions, so its direction names who speaks — gender, age, body, timbre — and the
  character's impression before the delivery (`target.designDirection`). Write it in
  English and name the timbre ("very deep bass"); a local test kept Korean-only
  instructions near 219 Hz while English ones landed at 122–153 Hz.
  `speech_manage plan_audio`, auditions and provenance use the same adapter.
- Desktop video operations `text`, `image`, `audio`, `extend`, `retake`, `keyframe`
  select the corresponding `astra_genai_desktop_*` tool. Use `video_plan/execute`.
  The installed offering ID is `ltx-2.5-fast`, never a hosted or v2 checkpoint ID.
  Resolution/fps/duration combinations are device dependent; inspect the live catalog.
  I2V takes `imagePath` and optional `lastFramePath` (two temporal references).
  A2V takes a local `audioPath` and either a prompt or a starting `imagePath` (or both).
  The supplied audio conditions motion and becomes the encoded soundtrack. Review mouth timing on the output.
  Set `audioStartTime` in seconds to start within the track. Choose either `audioMaxDuration` in seconds
  or an exact `numFrames` on the 8k+1 grid. The plugin extracts that window before uploading it.
  Desktop derives the output length from the upload. With exact frames the plugin rounds the upload
  up to the nearest millisecond and checks the MP4 frame count. The minimum upload is two seconds.
  Desktop accepts `seed`, `negativePrompt` (up to 2000 characters), `nagScale` (0–100),
  `nagAlpha` (0–1), `nagTau` (0–10) and `passShape` (`auto`, `one_pass`, `parts`).
  NAG depends on local text encoding and compatible runtime settings. Desktop A2V accepts one opening image.
  The [upstream two-stage pipeline](https://github.com/Lightricks/LTX-2/blob/daa6b16fc7f0f1628f2c9e36a303e3312b333cc6/packages/ltx-pipelines/src/ltx_pipelines/a2vid_two_stage.py)
  also exposes multiple image conditions, model weights and sampler settings.
  Every Desktop operation accepts `promptProvenance:"typed"|"enhanced"`.
  The adapters send `enhanced` for a written prompt, so it reaches generation without
  another rewrite (user directive 2026-11-25). Name `typed` to let the app's enhancement
  settings rewrite it; that is the Desktop default the adapters no longer fall back on.
  Extend and retake follow the same rule: Desktop rewrites a `typed` prompt there from
  stills of the source video. This is the native
  contract's provenance label, not evidence of approval or visual quality; it does
  not guarantee that the generated action will follow the prompt.
  `allowAudioTruncation` defaults false: pad audio to the next 8k+1 frame boundary
  or explicitly opt into frame-grid loss when using a full track or a duration window.
  Extend/retake use `sourceVideoPath` and optional `targetResolution:{width,height}`.
  Their source dimensions/fps are inherited; a saved p-tier applies to new generation,
  while an explicit saved WIDTHxHEIGHT becomes the edit cap. The server never upscales.
  Text/keyframes accept `loras:[{ref,scale}]` from `kind:loras`, scale 0–4.
  Queued I2V/A2V/edit schemas do not accept LoRAs. Keyframes accept 1–10 ordered
  `{imagePath,frameIndex,strength}` entries, distinct indices and strengths 0–1;
  selected model must equal the active model because the direct pipeline uses it.
  Keyframes use `audio` (default false); other native queued operations do not expose
  a `generateAudio` switch. No silent audio stripping is added.

The client uploads files as gateway-owned assets and downloads private output with
that same gateway credential. It never sends the token to external result URLs.
Generation writes a durable receipt before submission; lost responses stay uncertain.
Use `image_status action:refresh`, `video_status action:refresh`, or the corresponding
receipt recovery tool; `astra_genai_jobs gateway:desktop` shows whether the gateway holds
the job. Do not delete receipts or change request IDs to retry an
ambiguous generation. The gateway token must retain access to those jobs/assets.
LoRA compatibility and perceptual voice/video quality still need actual renders.

For an explicitly selected combined character reference, set
`visual.video.referenceLayout:"combined"`. Each declared character must register
`panels.msr` in its shared `panels.json`: a single clothed person image with
`purpose:"character_reference"`, `view:"msr"`, its `sha256`, and
`sourceHashes.face` / `sourceHashes.front` matching the current canonical panels.
Planning rejects missing or stale combined references; it does not fall back.
Each person takes one subject slot and retains that person's pinned voice sample.
The start image still takes the background slot. The default panel layout is unchanged.
Review derived images against the original sheets before selecting this layout;
fewer references alone do not establish better model adherence.

### Local image-to-video input limits

The `astra-genai` adapter uses local LTX weights, not the Lightricks cloud API.
For text/image-to-video, prompts have at most 2,000 characters. Put camera movement
in the prompt; `cameraMotion` is unsupported. Request `WIDTHxHEIGHT` with even sides
of at least 64. The gateway rounds each side up to 64 for generation, within 1920
per side and 2,064,384 pixels, then crops to the requested size. For example,
1280x720 works; 1920x1080 exceeds the padded pixel cap. It verifies the output size.

Duration is a positive whole number of seconds or null for automatic duration.
The rounded-up 8k+1 frame count must fit 361: at 24 fps, 15 seconds works and 16 does
not. An end frame requires explicit seconds or `numFrames`. Additional subject references
still require distilled and an advertised MSR image-conditioning backend.

Desktop has its own `astra-genai-desktop` schemas and installed capability matrix.
Its common gateway facade takes duration in seconds, not `num_frames`, and cannot
suppress generated audio. Do not copy local-weight limits onto that native adapter.
Cancelled jobs are terminal; recover their receipts without another submission.
Private Desktop results require the same token, restricted to the same gateway's
asset-bytes route; signed external results are downloaded without credentials.
