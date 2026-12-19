# Meta Muse Video 2 (`muse-video-2.0`) Plugin Adapter Blueprint (v4)

Design specification · 19 December 2026 · Branch `feat/muse-video-2` (base `dev` at `e4edc97c`) · Finalized after Codex ASTRA 6.3 adversarial reviews (`01a28bb3-1b2e-7ca2-abc2-3780d3bd24aa`, `01a28bc0-c462-7643-817d-99e5b95b69bb`, `01a28bc8-f9cc-7c50-b68c-d533f142b2aa`)

## 1. Goal, Scope, and Policy Boundaries

Add Meta's hosted **Muse Video 2** (`muse-video-2.0`) to Social Flow's common hosted-video layer (`vendor-video.ts` + `hosted-video-routes.ts` + `video-registry.ts`), governed by an authoritative per-model capability table (`MUSE_CONSTRAINTS`) in `server/src/muse-video.ts`.

All calls go directly to the official **Meta Model API v1** (`https://api.meta.ai/v1`).

### Policy invariants (CLAUDE.md & AGENTS.md)

- **Native episode speech**: Under `docs/directives/storyboard-and-shot-video.md`, every spoken line on an episode board (on-screen, off-screen, narration, inner thought) is generated in the video model's native soundtrack with separate episode speech set to `none`.
  - **Enforced at every episode entry point** (including legacy/older boards, `video-routing.ts:827-834,1194-1199,1228-1230`, `speech.ts:418-425,444-460`, `skills/_shared/speech-contract.js:77,178-189,214-227`):
    1. Refuse `muse_audio2video` / `supplied_audio` on **every** episode plan, override, or execution path (both shot-video v2 and legacy scene/single-shot boards).
    2. Require a verified, approved native Muse receipt (`operation ∈ {'reference', 'extend'}`, `outputSha256`, `promptSha256`, `authoredTurns`, current `speechRevision`) at `speech_manage` attachment, take selection (`video-production.js`), and assembly (`scene-takes.js`, `check-tts-quality.js`). Reject imported clips or standalone `muse_audio2video` provenance from acquiring a native episode speech binding.
- **`muse_audio2video` scope**: Strictly standalone / channel-asset / explicitly authorized non-episode calls (`operation: "audio"` with explicit caller authorization, enforced inside `prepareMuseRequest()` on both managed and direct/asset dispatch).
- **No default takeover**: Muse runs only when explicitly selected in project/episode model settings. Existing pinned character voices and ElevenLabs `eleven_v4` first-sample generation stay untouched.
- **Single credential**: `META_MODEL_API_KEY` (`Authorization: Bearer <key>`), plus optional `META_MODEL_BASE_URL` (default `https://api.meta.ai/v1`). No generic `MODEL_API_KEY` fallback. Never enforce a rigid key prefix regex (`LLM_` and `LLM|` both appear in Meta docs).

### Operations (engine `muse`, deployment `meta-model-api-v1`)

| Tool | `operation` | `voice` | Purpose |
|---|---|---|---|
| `muse_text2video` | `text` | `none` | Text-to-video (channel assets and reference-free non-speaking clips). |
| `muse_img2video` | `image` | `none` | Non-speaking cut guided by one opening image (`sourceImagePath` → `@Image1`). |
| `muse_reference` | `reference` | `reference` | Primary episode production lane: ordered character sheets, location/opening guides (up to 20), reference videos (up to 5), and pinned voice samples (up to 5). Supports native speech across all deliveries. |
| `muse_audio2video` | `audio` | `supplied` | Standalone/non-episode supplied-soundtrack copy lane (`audioPath` → `@Audio1` + final-line copy directive + up to 20 ordered reference images). Blocked on episode boards. |
| `muse_extend` | `extend` | `reference` | Explicit continuation from `previous_video` (local video or verified Meta `video_id`), re-attaching recurring character sheets (up to 20) and speaker voice samples (up to 5). |

---

## 2. Verified Meta Model API Wire Contract & Failure-Phase Isolation

Verified against `dev.meta.ai/docs/api-reference/videos/schemas`, `/files/schemas`, `/muse-video`, `/file-handling`, `/error-handling`, `/pricing-rate-limits`, `/skills/muse-video-2-guide.md`, and `/cookbook/keep-characters-on-model` on 2026-12-19.

### 2.1 Endpoints, Upload Verification, and Byte Integrity

1. **Upload local files**: `POST /v1/files` (`multipart/form-data`)
   - Mandatory bracket-encoded multipart fields (per Meta File Handling docs):
     - `purpose=user_data`
     - `expires_after[anchor]=created_at`
     - `expires_after[seconds]=86400`
     - `file=<binary>`
   - **Exact-bytes upload integrity (P0-01)**: Read each approved local file into a `Buffer` once, verify its SHA-256 digest matches the approved plan's `manifest[].sha256` (and for videos, re-verify probed duration matches approved `measuredSeconds` if uncached), and upload **that exact `Buffer`** so a post-validation file swap (e.g. replacing a 4 s video with a 30 s video) is impossible.
   - Response verification: require `typeof id === 'string' && id.length > 0`, `bytes === buffer.length`, `purpose === 'user_data'`, and `typeof expires_at === 'number' && expires_at >= created_at + 86400 - 60`. **Fail closed** (`terminal: true`, zero video charge) if expiry cannot be established.
   - **Failure-phase isolation**: All uploads execute **before** `runVendorJob().submit()` (matching `heygen-video.ts`), so upload failures return `terminal: true` with zero charge. Track uploaded `file_id`s for cleanup only **after** terminal job completion.
2. **Create job**: `POST /v1/videos` (`Content-Type: application/json`; strictly rejects multipart and unknown fields with HTTP 400).
   - `runVendorJob()` calls `recordVideoSubmission(id)` once immediately upon acceptance; `submit()` never calls it separately.
3. **Poll job**: `GET /v1/videos/{video_id}`
   - `status`: `"queued" | "in_progress" | "completed" | "failed"`. Track solely by `status`.
   - **Fresh-job 404 grace window**: Persist immutable `acceptedAt` (epoch ms) beside `providerId`. Pass `{ acceptedAt }` into `pollMuse(args, id, ctx)`:
     - HTTP 404 when `ctx?.acceptedAt` is present and `Date.now() - ctx.acceptedAt < 60_000` → `{ state: 'running' }`.
     - HTTP 404 after 60 s → throw recoverable non-terminal error preserving reservation; never auto-close an uncertain paid job.
     - Only confirmed terminal provider status (`completed` / `failed`) or evidence-based `video_status(action: "reconcile", spentUsd, ...)` closes an uncertain reservation.
4. **Download output**: `GET /v1/videos/{video_id}/content`
   - Returns raw binary MP4 (`video/mp4`, H.264 24 fps + AAC), retained 30 days.
   - A 404 or transport failure on `/content` is a download recovery failure (`terminal: false`), preserving `providerId` for `video_status refresh`.

### 2.2 `POST /v1/videos` Wire Constraints

- `model`: `"muse-video-2.0"`
- `prompt`: `1..32,000` chars, non-whitespace. Compact case-sensitive tags `@Image1..20`, `@Video1..5`, `@Audio1..5` (no space). Out-of-bounds tags → HTTP 400.
- `reference_images`: max 20, `Array<{ file_id: string }>`. Advertised/accepted formats: **PNG, JPEG, WebP** (matching `verifyImageFile()` and `vendor-video.ts` MIME table), ≤ 50,000,000 B each, `16..16,384` px per side. No `first_frame`/`last_frame` wire field. Meta's usable image budget shrinks dynamically as `duration` increases (20 is an upper bound, not a guarantee at 30 s).
- `reference_videos`: max 5, `Array<{ file_id: string }>`. Formats: MP4, MOV (`video/mp4`, `video/quicktime` added to `vendor-video.ts`), **exact rational 24 fps** (`n === 24 * d`), any model-supported 720p size (`1280x720`, `720x1280`, `960x720`, `720x960`, `720x720`, `1680x720`), zero rotation (`tags.rotate` absent/`0` and Display Matrix `rotation` absent/`0`), each `≥ 4 s` and `≤ 30 s` (`≤ 720` frames), combined total with `previous_video` `≤ 30 s`, ≤ 192 MiB each / ≤ 640 MiB total.
- `reference_audios`: max 5, `Array<{ file_id: string }>`. Formats: WAV, MP3, OGG, FLAC, M4A (`audio/flac` added to `vendor-video.ts`), combined total ≤ 128 MiB; model uses first 30 s per clip.
- `previous_video`: `{ file_id: string }` XOR `{ video_id: string }`. Exact rational 24 fps, zero rotation, `≥ 4 s`, `< 65 s`, **exact output size for target `ratio` + `resolution`**. Excluded from 5-clip count, **included** in 30 s combined input video budget. Named `"the previous video"` in prompts (never `@VideoN`). Mutually exclusive with all 8 soundtrack-copy directives.
- `duration`: explicit integer `4..30` (never `"auto"`).
- `ratio`: `"16:9" | "9:16" | "4:3" | "3:4" | "1:1" | "21:9"`.
- `resolution`: `"720p"`.
- `safety_identifier`: optional `1..64` chars (omitted when unset). `moderation`: omitted. No `generate_audio` field (native audio always on).

---

## 3. Authoritative Per-Model & Per-Operation Capability Table (`MUSE_CONSTRAINTS`)

All schema bounds, defaults, catalog fields, picture slots, voice limits, duration grids, model-settings checks, and forecasts derive from `MUSE_CONSTRAINTS[model]` **and** the selected `operation`:

```ts
export type MuseOperation = 'text' | 'image' | 'reference' | 'audio' | 'extend';
export const MUSE_RATIOS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9'] as const;
export type MuseRatio = (typeof MUSE_RATIOS)[number];

export interface MuseModelSpec {
  resolutions: readonly string[];
  defaultResolution: string;
  sizesByResolution: Readonly<Record<string, Readonly<Record<MuseRatio, string>>>>;
  operations: readonly MuseOperation[];
  ratios: readonly MuseRatio[];
  defaultRatio: MuseRatio;
  durationRange: readonly [number, number];
  defaultDurationSeconds: number;
  fps: number;
  maxPromptChars: number;
  maxReferenceImages: number;
  maxReferenceVideos: number;
  maxReferenceAudios: number;
  maxInputVideoSeconds: number;
  minInputVideoSeconds: number;
  maxPreviousVideoSecondsExclusive: number;
  maxImageBytes: number;
  maxAudioTotalBytes: number;
  maxVideoFileBytes: number;
  maxVideoTotalBytes: number;
  nativeAudio: boolean;
  audioToggle: boolean;
  voiceReference: boolean;
  soundtrackCopy: boolean;
  extend: boolean;
  firstFramePinned: boolean;
  nativeAllDeliveries: boolean;
  priceKeys: { output: string; inputVideo: string };
}
```

- **Operation-specific capability derivation**:
  - `museVoiceLimit(model, operation)`: `operation ∈ {'reference', 'extend'} && spec.voiceReference ? spec.maxReferenceAudios : 0` (so `text`, `image`, and `audio` always report `0` pinned voices, while `reference` and `extend` report `spec.maxReferenceAudios` = `5` for `muse-video-2.0`).
  - `musePictureInputs(model, operation)`:
    - `text` → `{ start: 'none', slots: 0 }`
    - `image` → `{ start: 'guide', slots: 1 }`
    - `reference`, `audio`, `extend` → `guided(spec.maxReferenceImages)` (`{ start: 'guide', slots: 20 }`)
  - **Base Zod schemas** use widened bounds computed across `Object.values(MUSE_CONSTRAINTS)` and leave `resolution` / `durationSeconds` / `ratio` defaults to be filled by `spec.defaultResolution` / `spec.defaultDurationSeconds` / `spec.defaultRatio` (for `muse_audio2video`, `durationSeconds` stays optional until audio-derived resolution). `.superRefine()` enforces the exact selected `MUSE_CONSTRAINTS[model]` entry.
  - `speechVideoCapabilities(provider, model, operation, ...)` checks `Object.hasOwn(MUSE_CONSTRAINTS, model)` and `spec.operations.includes(operation)` **before** any generic `generatedVoice` fallback.
  - `skills/_shared/model-settings.js` validates `model`, `resolution`, and `operation` directly from `VIDEO_ADAPTERS.find(a => a.engine === 'muse').modelConstraints` and allows `operation === 'extend'` when in `spec.operations`.
  - **Synthetic 2nd-model test fixture**: register/inject a restricted synthetic model in tests (e.g. `1080p`, `durationRange: [4, 15]`, `extend: false`, `soundtrackCopy: false`, `maxReferenceAudios: 2`, `maxReferenceImages: 8`) and verify it end-to-end across settings, catalog, forecast, planning, and execution.

---

## 4. Two-Phase Pipeline: Freeze Media Manifest First, Compile Prompt, Finalize Before Approval

Resolves the circular manifest dependency (`P1-04`), post-approval prompt mutation (`P1-06`), portrait ratio defaults (`video-routing.ts:2254-2257`), and standalone `muse_audio2video` execution boundary.

### Phase A — Freeze Ordered Media Manifest & Ratio (BEFORE any prompt, turn, or header compilation)
1. **Derive `ratio` before schema defaults & validation**:
   - On managed episode boards: if `args.ratio` is unset, derive from `board.FORMAT` (`shorts-9x16` → `'9:16'`, landscape → `'16:9'`, or `nearestRatio(opening.width, opening.height)` when an opening guide exists and board format is unspecified). This runs **before** schema defaults, input-video size validation (preventing portrait continuations from failing against `1280x720`), and plan hashing.
2. **Mandatory-first picture reservation (P1-05)**:
   - Update `skills/_shared/scene-cast.js` (`projectShotSheets`), `server/src/scene-video.ts` (`orderedGuides` union extended with `'muse'`), `server/src/video-image-inputs.ts`, and `server/src/video-routing.ts` to derive picture capacity from `pictureInputs(tool, model).slots` (no hardcoded 9-picture ceiling).
   - **Allocation priority order**:
     1. Mandatory inputs first: shot opening picture, required pose/camera-anchor guides, and owned faces of every **visible** speaking character (**explicitly excluding `voiceOnly` speakers** per `skills/_shared/scene-cast.js:212-213,435-449`, who retain their pinned audio slots and authored turns without visual face references). Fail cleanly (`image_plan_capacity`) **only** if mandatory inputs alone exceed `spec.maxReferenceImages`.
     2. Remaining cast sheets, visible lead faces, props, and location references fill remaining slots up to capacity.
     3. Discretionary guides drop cleanly with explicit omission reports (`shot_reference_omitted`).
3. **Freeze `MuseMediaManifest` (immutable slot map)**:
   - `images[]`: exact canonical real paths in wire order (`@Image1..@ImageN`). For `muse_img2video`: `[sourceImagePath]`. For `muse_reference`, `muse_audio2video`, `muse_extend`: `[...referenceImagePaths]` (single canonical parameter — `muse_audio2video` has **no `sourceImagePath`**). Opening picture sits last when guided. Reject exact duplicate realpaths/symlinks inside one request.
   - `videos[]`: `[...referenceVideoPaths]` (`@Video1..@VideoM`).
   - `audios[]`: `muse_audio2video` → `[audioPath]` (`@Audio1`); `muse_reference` / `muse_extend` → `[...referenceAudioPaths]` (`@Audio1..@AudioK`).
   - `previousVideo`: `muse_extend` → `{ kind: 'file', path, sha256, measuredSeconds, width, height, fps }` XOR `{ kind: 'video_id', id, verifiedReceipt? }`.
   - **Single source of truth**: Prompt slots (`scenePromptSlots`), opening headers, speaker turn compilation (`video-voice.ts`), placeholder expansion (`resolveScenePrompt`), image bindings (`imageBindings`), reverse templates, approval preview, and file upload order **all read indices exclusively from this frozen manifest**. `[location, Alice, Bob, opening]` maps `Alice` → `@Image2` identically in opening positions, speaker turns, and wire upload!

### Phase B — Deterministic Final Preparation (`prepareMuseRequest`, shared by BOTH managed episode planning AND standalone/direct/asset dispatch!)
Runs **after** all scene, voice, sound, and character prompt passes, and **before** plan hashing, pricing, durable intent write, or file upload:

1. **Enforce standalone audio-copy authorization**:
   - `muse_audio2video` requires explicit standalone/non-episode context (refused whenever `videoContext` points to an episode or `episode` board is detected).
   - Audio duration rule (non-truncating, explicit short-audio policy): probe `audioPath` via `ffprobe`:
     - If `audioSeconds > spec.durationRange[1]` (30 s): refuse (`muse_audio_too_long`).
     - If `durationSeconds` is omitted: compute `resolvedDuration = Math.max(spec.durationRange[0], Math.ceil(audioSeconds))` (e.g. `2.2 s → 4 s` clamped to model minimum with an explicit warning `muse_audio_padded_to_min_duration`, never `3 s`!).
     - If `durationSeconds` is explicit and `durationSeconds < audioSeconds`: refuse (`muse_duration_shorter_than_audio`).
2. **Idempotent prompt finalization**:
   - `muse_img2video`: if prompt does not already reference `@Image1` (checked via shared tokenizer), prepend `"Open directly on @Image1. "`. Repeated calls are idempotent.
   - **All 8 Meta audio-copy templates** (matching `@(?:Audio|Video)[1-9]\d*`):
     - `Copy the audio from @(?:Audio|Video)[1-9]\d* exactly without any changes\.`
     - `Copy the audio from @(?:Audio|Video)[1-9]\d* as is\.`
     - `Keep the audio from @(?:Audio|Video)[1-9]\d* unchanged\.`
     - `Preserve the audio from @(?:Audio|Video)[1-9]\d* unchanged\.`
     - `Keep @(?:Audio|Video)[1-9]\d*'s original audio unchanged\.`
     - `Preserve @(?:Audio|Video)[1-9]\d*'s original audio unchanged\.`
     - `Use @(?:Audio|Video)[1-9]\d* as the unaltered soundtrack\.`
     - `Use @(?:Audio|Video)[1-9]\d* as the unchanged soundtrack\.`
   - Parse every occurrence across the prompt:
     - On `muse_text2video`, `muse_img2video`, `muse_reference`, `muse_extend`: **refuse** if any template appears anywhere.
     - On `muse_audio2video`: if more than 1 occurrence exists, or an occurrence targets anything other than `@Audio1`, or an occurrence is not on the final non-empty line → **refuse** (`muse_audio_copy_invalid`). If exactly 1 valid final line already exists → keep unchanged (idempotent!). If 0 exist → append `"\nCopy the audio from @Audio1 as is."` as the final line.
   - Verify final prompt length `<= spec.maxPromptChars`.
3. **Validate media, hashes, tags, and verified receipts**:
   - Hash every local image, audio, and video file (`sha256`) into `manifest` entries (pinned into the approved plan!).
   - Validate image headers (`verifyImageFile`: PNG/JPEG/WebP, `16..16,384` px, ≤ 50 MB), audio bytes (≤ 128 MiB combined), local video streams (`ffprobe`: MP4/MOV, exact rational `24/1` fps, zero rotation, supported 720p size — exact target `ratio` size for `sourceVideoPath`, `4..30 s` / `< 65 s`, combined ≤ 30 s, ≤ 192 MiB each / ≤ 640 MiB total).
   - **Trusted `previousVideoId` receipt contract (P0-01)**:
     - Look up `previousVideoId` across local verified receipts (episode receipts + channel-asset receipts).
     - A receipt is **verified** ONLY if it carries matching `providerId === previousVideoId`, `engine === 'muse'`, `model`, `projectFingerprint` (hash of API base URL + key identifier scope, never secret), `status === 'completed'`, verified `durationSeconds` (`>= 4` and `< 65`), `size === targetSize`, `fps === 24`, and receipt digest.
     - If receipt is absent or incomplete: treat as **unverified** → refuse if `referenceVideoPaths.length > 0` (combined 30 s legality unprovable), and lock `reservedInputVideoSeconds = spec.maxInputVideoSeconds` (30 s ceiling) with `measuredInputVideoSeconds = null`.
   - Validate all `@ImageN`, `@VideoN`, `@AudioN` tags outside quotes via the shared quote-aware tokenizer (`1 <= N <= manifestCount`; `@VideoN <= manifest.videos.length`).
4. **Output**: `{ normalizedArgs, finalPrompt, resolvedDurationSeconds, manifest, billingInputs: { outputSeconds, measuredInputVideoSeconds, reservedInputVideoSeconds, outputPriceKey, inputPriceKey, unitRates }, wireSkeleton }`.
   - Managed planning stores this exact prepared bundle in the plan before approval. Standalone/channel-asset dispatch runs this exact same function before pricing, durable intent write, and upload. Execution never modifies `finalPrompt`.

---

## 5. Character Consistency, Prompt Tokenizer, Storyboard Routing, and Native Speech

### 5.1 Shared Quote-Aware Reference Tokenizer (`scene-prompt.ts`)
- Add `referenceLabels: 'at_compact'` (`@Image1`, `@Audio1`, `@Video1`) and writer `'muse'` (`cutTiming: 'action_beats'`, `allowsGeneratedVoice: false`, `page: 'prompt-muse.md'`) in `scene-prompt-profile.ts`.
- Implement one shared quote-aware tokenizer used by forward validation, reverse-template round-trip, opening detection, and speaker attribution (`video-routing.ts:1472-1480` replaced with token equality instead of substring `.includes()`):
  - First mask complete email spans (`[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}` — protects `a_@Image1.com` and `abc+@Image1.com`) and quoted dialogue spans.
  - Parse complete reference tokens (`@(?:Image|Audio|Video)[1-9]\d*` with negative lookbehind `(?<![\p{L}\p{N}_@])` and negative lookahead `(?![\p{L}\p{N}_]|\.\d)` so `@Image1abc` and `@Image1` inside `@Image10` never match).
  - Preserve existing spaced dialects (`@Image 1`, `Image 1`, `<Picture 1>`, `reference image 1`) for non-Muse providers.
- Update `scene-edit-grammar.ts` so bounded edits recognize Muse's attribution form (`Name from @ImageN speaks with the voice of @AudioM and says, "..."`).
- Subject-count advisory (`P3-01`): derive Muse's distinct submitted visual subject count directly from `manifest.images` (grouped by character/prop sheet identity, not Seedance-only bindings) and emit `reference_people_over_recommended` past 10 distinct subjects when fine detail matters, alongside `voice_sample_length` outside `10..12 s`.

### 5.2 Voice Consistency & Soundtrack Enforcement
- **Acoustic adjective suppression**: separate physical acting/blocking cues from acoustic timbre/pitch descriptors in `video-voice.ts`, `video-prompt.ts`, and final preparation (strictly outside quoted dialogue, preserving every spoken word verbatim). Enforce soundtrack compatibility (`audioSource: 'video'`, no `speech` replacement, explicit `"No speech."` / `"No music."` when dry/silent) inside `prepareMuseRequest()` on both managed and direct routes, and update `skills/produce/references/prepare-video-sound.js` to default `muse_*` to `audioSource: 'video'`.
- **Native all-deliveries episode speech (P1-11)**:
  - For `muse_reference` and `muse_extend` (`spec.nativeAllDeliveries === true`), project **every** authored spoken turn (on-screen, off-screen, narration, inner thought) into native performance **before** the existing `video-routing.ts:2084-2091,2140-2143,2414` and `video-voice.ts:189-208` voiceover rejection / silence-insertion / filter gates, while preserving original `{ delivery, voiceoverKind, speechRevision }` metadata on `authoredTurns`.
  - Include all speaking characters (including narration/off-screen/inner-thought speakers) in voice capacity checks (max `spec.maxReferenceAudios` = 5 distinct voices), preserve A/B/A turn order without duplicating audio uploads, and bind off-screen/voiceover lines without inventing visible faces (`"keep visible mouths closed"`).
  - Write verified Muse native receipts (`engine: 'muse'`, `operation`, `model`, `providerId`, `promptSha256`, `outputSha256`, `authoredTurns`, `speechRevision`) and consume them across `server/src/speech.ts`, `skills/_shared/voice-transcript.js`, `skills/storyboard/references/video-production.js`, `skills/produce/references/scene-takes.js`, and **`skills/produce/references/check-tts-quality.js:196-207,251-252`** (replacing the hardcoded operation allowlist with registry capability checks so speaking `muse_extend` passes assembly!).

### 5.3 Storyboard Continuation (`muse_extend`), Motion References, and Duration Contract
- **Storyboard schema**: Add optional `continuation: { sourceVideoPath } | { previousVideoId }` (strict XOR) to both `sceneVideoDirectionSchema` (`msr-opening.ts`) **and** the strict shot schema (`skills/storyboard/references/shot-video.js`, `scene-parts.js`), plus model-capped `motionReferencePaths` (up to `MUSE_CONSTRAINTS[model].maxReferenceVideos` = 5 for Muse; 3 preserved for FastH3/Seedance). Protect both fields from caller override in `video-routing.ts:2026-2060` and include them in storyboard signature, input hashing, and stale-plan checks.
- **Route selection precedence (`skills/_shared/scene-cast.js:98-117`, `video-selection.js`)**:
  1. **Continuation takes highest precedence**: when `continuation` is declared (or `selection.operation === 'extend'` with `spec.extend`), select `operation = 'extend'` regardless of speaker count or motion references (`muse_extend` carries both `previous_video` and `reference_videos`).
  2. **Silent motion/multi-image references (only when `continuation` is absent)**: whenever mandatory `motionReferencePaths` (or multi-image references) are present on a silent Muse scene with no `continuation`, select `operation = 'reference'` (never `image`, which has no `referenceVideoPaths`).
- **Duration & fractional-frame contract (`P2-05` escalated)**:
  - Separate **internal duration coverage calculation** (`videoDurationLimits` / `assessVideoDuration`) from the **public `requiredSeconds` tool option** (`DURATION_TOOLS` in `video-duration.ts` & `tools.ts` explicitly excludes `muse_extend` via an `excludeRequiredSeconds` flag, while `muse_extend` still exposes its `4..30` integer `seconds` grid for internal validation!).
  - **Delivered vs rendered frames**: Track `deliveredFrames` (authored scene duration × 24, e.g. `4.25 s = 102 frames`) separately from `renderedSeconds` / `renderedFrames` (integer take length `5 s = 120 frames`) in `scene-video.ts:517-525` and `video-routing.ts:2449-2455` (matching H3's `takeSeconds` trim-at-edit contract), so a `4.25 s` Muse shot plans as a `5 s` take (`120` rendered frames, `102` delivered frames, trimmed in edit) without tripping exact-frame equality checks, while refusing shots that explicitly require frame-locked uncropped delivery.

---

## 6. Durable Recovery, Output Verification, Forecast Parity, and Ledger Settlement

### 6.1 Durable Channel-Asset Identity & Recovery (`P0-02`)
- Require a stable `assetContext: { requestId: string }` (mandatory, never optional; validated with the existing request ID grammar) on all standalone/channel-asset Muse dispatch paths (`tools.ts:5365-5378`, `video-routing.ts:2899-2955`):
  1. **Atomic claim on BOTH `requestId` and filesystem-equivalent output target before POST**: resolve the complete canonical output target file `targetFile = resolveOutputFile(outputPath, filename, 'video')` (requiring explicit or deterministic `filename`, never bare directory `outputPath` alone). Derive the target lock key from **filesystem-equivalent identity**: `targetKey = sha256(path.join(canonical(path.dirname(targetFile)), path.basename(targetFile).normalize('NFC').toLowerCase()))`, and reject any case-alias collision against existing directory entries or existing locks (`asset_target_conflict`) before submission. Atomically create both `.work/asset-requests/<requestId>.json` (`flag: 'wx'`) and `.work/asset-targets/<targetKey>.json` (`flag: 'wx'`) recording `{ requestId, tool, model, argsDigest, targetFile, targetKey, expectedVerification: { size, durationSeconds, fps, promptSha256 }, billingInputs, phase: 'submitting', createdAt }` **before** uploading or calling `POST /v1/videos`.
  2. **Concurrent, duplicate, and target-collision safety**:
     - If another `requestId` already owns `targetFile` → refuse immediately (`asset_target_conflict`) so job B can never overwrite job A's file.
     - If the same `requestId` already exists with a different `argsDigest` or `targetFile` → refuse immediately (`asset_request_conflict`).
     - If same `requestId` + `argsDigest` + `targetFile`, `phase === 'submitting'` (no `providerId` yet) → refuse automatic replacement (`asset_submission_ambiguous`, directing operator to inspect/reconcile).
     - If `phase === 'running'` with `providerId` → resume polling via `providerId` using the persisted `expectedVerification` and `billingInputs` (zero second POST!).
     - If `phase === 'completed'` → re-verify `targetFile` against stored `outputSha256` and `expectedVerification`; if missing/corrupt, re-download from `providerId` via `/content` without resubmitting.
  3. **Immediate provider ID persistence**: wrap dispatch in `videoEvents.run(...)` so `recordVideoSubmission(id)` atomically updates the request claim file to `{ phase: 'running', providerId: id, acceptedAt: Date.now() }` before the first poll.
  4. Expose `video_status` `refresh` and `reconcile` for channel-asset `requestId`s (not only episode requests).

### 6.2 Enforceable Output Verification (`P1-08`)
- `verifyMuseVideo(file, expected)` (`async (file: string): Promise<void>`):
  - Validate MP4 `ftyp` magic bytes.
  - Extend `server/src/video-probe.ts` (`inspectMedia`) to parse `avg_frame_rate`, `r_frame_rate`, `nb_frames` (or decoded frame count via `ffprobe -count_frames`), `tags.rotate`, `side_data_list` rotation, `width`, `height`, `duration`, and audio stream presence.
  - Enforce:
    - Exact dimensions matching `spec.sizesByResolution[resolution][ratio]`.
    - Exact rational 24 fps.
    - Native audio stream present.
    - Decoded frame count matches `expected.durationSeconds * 24` (within ±1 frame tolerance only if container rounding occurs; a 96-frame clip for a 120-frame/5 s request is **rejected**!).
    - Provider job metadata matches expected `providerId` and `model`.
  - Compute and persist `outputSha256` and `promptSha256` in the delivery receipt.
  - Wire `verify` onto `HOSTED_VIDEO_ROUTES` so initial execution, `video_status refresh`, and cached-completion reads in `video-routing.ts:3147-3160` all enforce the same verifier; corrupt cached outputs recover by re-downloading from `providerId`, never resubmitting.

### 6.3 Two-Component Idempotent Settlement, Spending Parity & Forecast (`P1-09`, `P2-06`)
- `skills/autoproduce/references/prices.tsv`:
  ```tsv
  muse.video-2.0.720p	second	0.08	official	Meta Model API muse-video-2.0 (dev.meta.ai/docs/pricing-rate-limits, 2026-12-19); output seconds
  muse.video-2.0.720p.input	second	0.08	official	Meta Model API muse-video-2.0 (dev.meta.ai/docs/pricing-rate-limits, 2026-12-19); input video seconds
  ```
- **Forecast & approval signature parity (`P2-06`)**:
  - Register `muse` in `skills/_shared/hosted-video-forecast.js`, `skills/storyboard/references/production-mode.js` (including `continuation` and `motionReferencePaths` in `mode.signature(win)` so changing continuation inputs invalidates approvals!), `skills/produce/references/seedance-route.js`, `skills/autoproduce/references/cost-preview.js` (register Muse spending family so actual Muse spend is recognized rather than `$0`!), `skills/autoproduce/references/production-cost.js`, and `skills/produce/references/check-production.js`.
  - Forecast per actual generation unit (shot/part/scene), serializing `output` and `inputVideo` as explicit cost components of one generation row (never double-counting `clips` or `generatedSeconds`).
  - Filter `^muse\.` lines from `prices.tsv` digests for non-Muse quotes in **both** `server/src/video-pricing.ts` AND `skills/autoproduce/references/production-cost.js` (keeping all legacy and Gemini Omni fingerprints byte-identical; real Muse price edits invalidate Muse approvals).
- **Idempotent two-component ledger settlement (`P1-09`)**:
  - Update `isBillableTool()` and `priceOf()` in `server/src/usage-ledger.ts`.
  - Add structured `components?: Array<{ key: string; quantity: number; unitUsd: number }>` on `UsageEvent` (and `events-to-tally.js` aggregation + `video-state.ts` historical spend migration) keyed idempotently by `(requestId, providerId)`.
  - On completion (synchronous or `video_status refresh`): validate `VideoResource.seconds` is a positive integer string (`outputSeconds`), settle `outputSeconds * acceptedOutputRate` + `measuredInputVideoSeconds * acceptedInputRate` when exact input duration is known; when `previousVideoId` was unverified (`measuredInputVideoSeconds === null`), **retain** the conservative 30 s input reservation and mark `settlementStatus: 'pending_input_reconciliation'` instead of falsely recording the reservation as confirmed spend.
  - Support **accounting-only reconciliation** in `video_status(action: "reconcile")` for `completed` jobs with `pending_input_reconciliation`, settling verified `spentUsd` without changing delivery status (`completed` stays `completed`).

---

## 7. Complete Implementation & Test Ownership Matrix

### Implementation files
- **New**: `server/src/muse-video.ts`, `skills/generate-cut-videos/references/prompt-muse.md`
- **Server**: `server/src/hosted-video-routes.ts`, `server/src/video-registry.ts`, `server/src/video-routing.ts`, `server/src/video-image-inputs.ts`, `server/src/video-voice.ts`, `server/src/video-sound.ts`, `server/src/video-duration.ts`, `server/src/video-pricing.ts`, `server/src/usage-ledger.ts`, `server/src/scene-video.ts`, `server/src/scene-prompt.ts`, `server/src/scene-prompt-profile.ts`, `server/src/scene-edit-grammar.ts`, `server/src/video-prompt.ts`, `server/src/msr-opening.ts`, `server/src/speech.ts`, `server/src/video-state.ts`, `server/src/video-events.ts`, `server/src/vendor-video.ts`, `server/src/video-probe.ts`, `server/src/tools.ts`, `server/src/handlers.ts`, `server/src/tool-profiles.ts`, `server/src/config.ts`, `server/src/capability-status.ts`, `server/src/index.ts`
- **Skills & scripts**: `skills/_shared/model-settings.js`, `skills/_shared/scene-cast.js`, `skills/_shared/video-selection.js`, `skills/_shared/hosted-video-forecast.js`, `skills/_shared/voice-transcript.js`, `skills/_shared/speech-contract.js`, `skills/storyboard/references/production-mode.js`, `skills/storyboard/references/shot-video.js`, `skills/storyboard/references/scene-parts.js`, `skills/storyboard/references/render-routing.js`, `skills/storyboard/references/video-production.js`, `skills/produce/references/prepare-video-sound.js`, `skills/produce/references/scene-takes.js`, `skills/produce/references/check-tts-quality.js`, `skills/produce/references/seedance-route.js`, `skills/produce/references/check-production.js`, `skills/autoproduce/references/prices.tsv`, `skills/autoproduce/references/cost-preview.js`, `skills/autoproduce/references/production-cost.js`, `skills/autoproduce/references/events-to-tally.js`
- **Manifests, docs & artifacts**: `.mcp.json`, `codex.mcp.json`, `manifest.json`, `README.md` (`205 → 210` tools), `docs/video-models.md`, `skills/_shared/video-catalog.json`, `server/dist/*`

### Test ownership (`CLAUDE.md` one-file-per-module rule, hermetic mocks, zero real sleeps)
- `server/test/isolate.mjs`: add `META_MODEL` to `PROVIDER`
- `server/test/muse-video.test.mjs` *(new)*: strict schemas, synthetic 2nd-model capability gating (settings/catalog/forecast/planning/execution), exact-bytes SHA-256 upload check, multipart `expires_after[anchor]`/`[seconds]` + fail-closed, upload vs POST failure phases, all 8 audio-copy templates (`@AudioN`/`@VideoN`, idempotent, duplicate/misplaced refusal), `2.2 s → 4 s` audio clamp + warning, 60 s 404 grace vs stale 404, 96-vs-120 frame rejection, byte-for-byte approved-vs-wire prompt identity
- `server/test/vendor-video.test.mjs`: lost POST, single submission recording, fresh vs stale 404, recovery without resubmission
- `server/test/video-routing.test.mjs`: full `plan → approve → execute → refresh` lifecycle, portrait `9:16` auto-ratio, `muse_extend` & 4+ `motionReferencePaths`, silent continuation+motion-ref precedence (`extend` over `reference`), silent motion-ref without continuation selecting `reference`, `voiceOnly` speaker without visual face reference, standalone `muse_audio2video` preparation + episode rejection, channel-asset required `requestId` / canonical target & case-alias (`intro.mp4` vs `Intro.mp4`) conflict / concurrent race / crash-before-poll recovery, corrupt cache re-download by `providerId`, accounting-only reconcile on completed job
- `server/test/video-registry.test.mjs`: per-model+operation `PICTURE_INPUTS`, `pinnedVoices`, `acceptsGuidedReferences`, `speechVideoCapabilities`, catalog parity
- `server/test/video-pricing.test.mjs` & `server/test/usage-ledger.test.mjs`: verified vs unverified `previousVideoId` (30 s ceiling + mixed-input refusal), post-validation swap detection, two-component idempotent settlement across sync/refresh/reconcile, legacy & Gemini Omni approval hash invariance
- `server/test/video-duration.test.mjs`: full `[4..30]` grid, `4.25 s → 5 s` delivered-vs-rendered frames, `muse_extend` excluded from public `requiredSeconds`
- `server/test/video-image-inputs.test.mjs` & `server/test/scene-video.test.mjs`: frozen manifest ordering (`[location, Alice, Bob, opening]`), mandatory-first slot reservation, 20-slot capacity, duplicate/symlink rejection, endpoint refusal
- `server/test/scene-prompt.test.mjs` & `server/test/video-prompt.test.mjs`: compact `@Image1`/`@Image10`/`@Image20`, `a_@Image1.com`, `abc+@Image1.com`, `@Image1abc`, token-equal speaker attribution, reverse-template round trips, acoustic adjective suppression preserving quoted dialogue
- `server/test/video-voice.test.mjs` & `server/test/video-sound.test.mjs`: A/B/A turns, 5 vs 6 speakers, native voiceover/narration/inner-thought projection, off-screen attribution, missing face refusal, native soundtrack enforcement across managed & direct routes
- `server/test/speech.test.mjs`, `server/test/video-production.test.mjs`, `server/test/scene-takes.test.mjs`, `server/test/voice-transcript.test.mjs`: native all-deliveries Muse receipt verification, rejection of standalone `muse_audio2video` provenance on episode attach, speaking `muse_extend` assembly via `check-tts-quality.js`, line-edit invalidation
- `server/test/model-settings.test.mjs`, `server/test/seedance-route.test.mjs`, `server/test/production-mode.test.mjs`: Muse settings validation, `extend` operation, forecast per unit, continuation signature invalidation, `$3.20` Muse spend recognition in `cost-preview.js`, two-component `production-cost.js`, legacy fingerprint invariance
- `server/test/tool-profiles.test.mjs`, `server/test/contract.test.mjs`, `server/test/installed-video-sound-smoke.mjs`: `G4a_video_adapters` count (`45`), missing `META_MODEL_API_KEY` visibility, Muse billing/duration descriptions, packaged runtime soundtrack check
