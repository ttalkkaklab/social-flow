# Unified Hosted Video Platform & Adapters: Muse Video 2, Kling 4.0/4.5, and Wan (HappyWan / Wan 2.7)

Design specification · 19 December 2026 · Companion to [010-muse-video-2](../010-muse-video-2/blueprint.md)

## 1. Architectural Strategy — One Shared Platform Layer, Three Model-Driven Adapters

Adding **Meta Muse Video 2**, **Kuaishou Kling (4.0 / 4.5 Preview)**, and **Alibaba Wan (HappyWan / Wan 2.7)** individually would duplicate six cross-cutting contracts across the planner, prompt compiler, recovery loop, and billing ledger. Instead, this blueprint defines:

1. **Shared Hosted-Video Layer Upgrades** (implemented once in `server/src/` + `skills/_shared/`).
2. **Three self-contained adapter modules** on top of `vendor-video.ts` + `hosted-video-routes.ts`, each owning an authoritative per-model capability table (`MUSE_CONSTRAINTS`, `KLING_CONSTRAINTS`, `WAN_CONSTRAINTS`):
   - `server/src/muse-video.ts` (`engine: "muse"`, detailed in [010-muse-video-2](../010-muse-video-2/blueprint.md))
   - `server/src/kling-video.ts` (`engine: "kling"`)
   - `server/src/wan-video.ts` (`engine: "wan"`)

---

## 2. Shared Platform Layer Upgrades (Serves Muse, Kling, and Wan Equally)

| Shared Capability | Modules Touched | What It Unlocks Across All 3 Engines |
|---|---|---|
| **1. Authoritative Per-Model Capability Tables** | `video-registry.ts`, `hosted-video-routes.ts`, `video-duration.ts`, `video-routing.ts`, `skills/_shared/model-settings.js`, `hosted-video-forecast.js` | Every schema bound, `PICTURE_INPUTS`, `pinnedVoices`, discrete `seconds` grid, `operations`, `resolutions`, `audioToggle`, `firstFramePinned`, `middleFrames`, `extend`, `edit`, and `draftUpgrade` reads from `<ENGINE>_CONSTRAINTS[model]`. Adding a new model version requires updating one table entry, never scattered allowlists. |
| **2. Shared `acceptsGuidedReferences` & `One Ordered Media Manifest`** | `video-registry.ts`, `video-image-inputs.ts`, `scene-video.ts`, `video-routing.ts`, `scene-cast.js`, `video-selection.js` | Replaces hardcoded `operation === 'reference'` and 9-picture caps. Builds ONE deterministic media manifest (`images[]`, `videos[]`, `audios[]`, `elements[]`, `continuation?`) before prompt compilation so upload order, prompt slots, placeholder expansion, bindings, and reverse templates can never diverge. |
| **3. Deterministic Pre-Approval Preparation (`prepare<Vendor>Request`)** | `hosted-video-routes.ts`, `video-routing.ts` | Replaces `preflight(): void` with a pure preparation step returning `{ normalizedArgs, finalPrompt, resolvedDurationSeconds, manifest, billingComponents }` **before** plan hashing and approval. Execution only uploads approved local files and substitutes upload IDs — zero post-approval prompt mutation. |
| **4. Shared Quote-Aware Reference Tokenizer & Dialects** | `scene-prompt-profile.ts`, `scene-prompt.ts`, `scene-edit-grammar.ts` | Adds `'at_compact'` (`@Image1`, `@Video1`, `@Audio1`, `@Element1` for Muse & Kling 4.0) alongside existing `'indexed'` (`Image 1`, `Video 1`, `Audio 1` for HappyWan/Wan & Seedance 2.0), `'at_indexed'`, `'picture_audio_tags'`, `'reference_indexed'`, and Kling's `<<<voice_1>>>` / element-bound voices. Enforces whole-number, non-email boundaries across forward and reverse passes. |
| **5. Native All-Deliveries Episode Speech Receipt** | `video-voice.ts`, `video-sound.ts`, `speech.ts`, `voice-transcript.js`, `video-production.js`, `scene-takes.js`, `prepare-video-sound.js` | Supports native episode speech across on-screen, off-screen, narration, and inner thought (obeying `docs/directives/storyboard-and-shot-video.md`). Persists `promptSha256`, `outputSha256`, `authoredTurns`, and `speechRevision` so edited lines invalidate takes and assembly accepts native soundtracks without external TTS. |
| **6. Durable Submission, Recovery & Output Verification** | `vendor-video.ts`, `video-routing.ts`, `video-state.ts`, `video-events.ts`, `video-probe.ts` | Extends `dispatchChannelAsset()` durable submission state + immutable `acceptedAt` timestamp + shared `HOSTED_VIDEO_ROUTES[tool].verify` callback across sync execution, `video_status refresh`, cached completions, and take selection. Separates pre-POST upload failure (`terminal: true`) from uncertain paid POST. |
| **7. Multi-Component Idempotent Settlement & Scoped Price Digests** | `video-pricing.ts`, `usage-ledger.ts`, `handlers.ts`, `prices.tsv`, `production-cost.js`, `cost-preview.js`, `events-to-tally.js`, `check-production.js` | Prices output seconds + input video seconds (+ HDR / Draft-upgrade modifiers) as explicit components of one generation, settled idempotently by `(requestId, providerId)` across sync, `refresh`, and `reconcile`. Filters new provider rows in **both** `video-pricing.ts` and `production-cost.js` so existing approvals never regress. |

---

## 3. Kling Adapter Design (`engine: "kling"`, `server/src/kling-video.ts`)

### 3.1 Transport Choice (Needs Owner Confirmation Before Implementation)

| Transport | Auth | Local File Upload | Schema Verification Status (2026-12-19) |
|---|---|---|---|
| **Option A: Kling Global Direct API** (`https://api-singapore.klingai.com`) | `KLING_API_KEY` (Bearer) | **Gap**: `custom-voices` (`voice_url`) and `element_video_list` (`video_url`) require public HTTPS URLs (no native multipart upload endpoint documented for audio/video). Images accept URL or Base64. | Partially verified from secondary summaries (`POST /omni-video/kling-4.0`, `POST /v1/general/custom-voices`, `POST /v1/general/advanced-custom-elements`, `task_status: submitted\|processing\|succeed\|failed`). Needs live smoke check against official portal before shipping. |
| **Option B: fal.ai Queue API** (`https://queue.fal.run/kling/...`) | `FAL_KEY` (`Authorization: Key <key>`) | **Native**: Built-in presigned upload (`POST https://rest.alpha.fal.ai/storage/upload/initiate`) handles local images, videos, and audio with zero external hosting. | **100% live-verified** directly from fal.ai OpenAPI 3.1 JSON on 2026-12-19 (`kling/v4/{text,image,reference}-to-video`, `kling/v4.5-preview/{text,image,draft}-to-video`, `fal-ai/kling-video/create-voice`). |

> **Recommendation**: Decide explicitly whether Kling (and optionally Wan) uses **Option A (official direct API)** or **Option B (`fal.ai` unified gateway)**. Note that `AGENTS.md` allows `mcp__social-flow__*` calling any vendor HTTPS API directly (no external MCP server); `fal.ai` is an HTTP REST inference provider just like `sunoapi.org`, OR direct vendor APIs keep zero middleman markup.

### 3.2 Per-Model Capability Table (`KLING_CONSTRAINTS`)

| Capability | `kling-4.0` | `kling-4.5-preview` |
|---|---|---|
| **Operations** | `text`, `image`, `reference` | `text`, `image`, `draft_upgrade` (`draft-to-video`) |
| **Resolutions** | `720p`, `1080p`, `4k` | `480p` (Draft Mode), `1080p` |
| **HDR (10-bit)** | `1080p`, `4k` only (`+$0.047/s` @1080p, `+$0.078/s` @4k) | `false` |
| **Duration** | `3..30` integer seconds (`multi_prompt` shot durations sum to total) | `3..45` integer seconds |
| **Aspect ratios** | `16:9`, `9:16`, `1:1`, `4:3`, `3:4`, `21:9` (+ `auto` on `reference`) | `auto`, `16:9`, `9:16`, `1:1`, `4:3`, `3:4`, `21:9` |
| **Frame pins** | `start_image_url` + `middle_image_urls` (≤8) + `end_image_url` (**supported on both `image` AND `reference`!**) | `start_image_url` + `end_image_url` (`@image_1`, `@image_2` on `image`) |
| **Character Elements** | Up to **7** `elements` (`@Element1..@Element7`): each has `frontal_image_url` + `reference_image_urls` (1..3 views) **OR** `video_url` (3..8 s, max 3 video elements) + optional `voice_id` (max 3 voiced elements) | `0` (not supported on 4.5 Preview yet) |
| **Extra References** | `image_urls` ≤ 10 (`@Image1..@Image10`; `start_image_url` counts toward limit), `video_urls` ≤ 5 (`@Video1..@Video5`, 3..30 s each, 30 s combined with element videos) | `0` |
| **Voice Consistency** | Up to **3** pre-registered `voice_id`s (`elements[].voice_id` 1:1 character binding OR top-level `voice_ids`). `keep_audio` (`@Video1` original audio) mutually exclusive with voices. | `voiceReference: false` (native audio on, no voice sample binding yet) |
| **Audio toggle** | `keep_audio` (ref video audio) / native audio on | Native audio always on |
| **Media caps** | Images: ≥ 300×300 px, ≤ 30 MB, ratio `0.40..2.50`. Videos: 700..4553 px, 23.9..60.05 fps, 3..30 s, ≤ 300 MB. | Same image limits. `draft_id` valid 14 days on same account. |
| **Pricing** | T2V/I2V: `720p $0.157/s`, `1080p $0.235/s`, `4k $0.549/s`. R2V/Video: `max(in+out, 2*out)` × (`720p $0.094/s`, `1080p $0.141/s`). | `480p Draft $0.049/s`, `1080p / draft-to-video $0.197/s`. |

### 3.3 Kling Tools & Character Voice Binding Contract

- **Tools**:
  - `kling_text2video` (`operation: 'text'`, `voice: 'none'`)
  - `kling_img2video` (`operation: 'image'`, `voice: 'none'`, `timedImages: true` on `kling-4.0` for `middle_image_urls`!)
  - `kling_reference` (`operation: 'reference'`, `voice: 'reference'`, `pinnedVoices: { 'kling-4.0': 3, 'kling-4.5-preview': 0 }`, `timedImages: true` on `kling-4.0`)
  - `kling_draft_upgrade` (`operation: 'draft_upgrade'`, `voice: 'none'`, `kling-4.5-preview` only — takes verified local draft receipt `draftId` from same account within 14 days, billed at `$0.197/s` × verified draft duration)
  - `kling_voice_register` (explicit utility tool mirroring `modelark_portrait_register` — creates a Kling `voice_id` from a character's pinned voice sample, persisted in `.work/kling-voices.json` keyed by audio SHA-256 + account scope so a sample is registered once and never re-billed/re-created silently)
- **Why Kling 4.0 excels at character consistency in `social-flow`**:
  - Each character's `panels.json` (`face` → `frontal_image_url`, `front`/`back` → `reference_image_urls`) + registered `voice_id` pack into ONE `KlingV4Element` (`@Element1`), creating a **wire-level 1:1 binding between face, body, and voice** — eliminating the cross-speaker voice bleeding that prompt-only models suffer!
  - `kling_reference` ALSO accepts `start_image_url`, `middle_image_urls`, and `end_image_url`, so shots that need **both** pixel-pinned opening/ending frames **and** character+voice consistency work in one call (unlike Muse, Seedance, MiniMax, and HeyGen!).
- **Strict preflight guards**:
  - Refuse `kling_reference` on `kling-4.5-preview` (`model_operation_unsupported`).
  - Refuse `hdr: true` at `720p` or on `kling-4.5-preview`.
  - Refuse `keep_audio: true` when any `voice_id` / `voice_ids` is present.
  - Refuse `> 3` voiced elements or `> 3` video elements or combined video duration `> 30 s`.
  - Enforce image min `300×300` px, aspect `0.40..2.50`, size `≤ 30 MB`.
  - For `kling_reference` pricing: compute `Math.max(inputVideoSeconds + outputSeconds, 2 * outputSeconds) * r2vRate` (reflecting the verified 2× output floor on R2V!).

---

## 4. Wan Adapter Design (`engine: "wan"`, `server/src/wan-video.ts`)

### 4.1 Transport Choice (Official Alibaba Cloud Model Studio vs fal.ai)

| Transport | Auth | Local File Upload | Models Available |
|---|---|---|---|
| **Option A: Alibaba Cloud Model Studio / DashScope** (`https://{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com` or `dashscope-intl.aliyuncs.com`) | `DASHSCOPE_API_KEY` (Bearer) + `DASHSCOPE_WORKSPACE_ID` (or `DASHSCOPE_BASE_URL`) | **Native 2-step temporary OSS upload**: `GET /api/v1/uploads?action=getPolicy&model=<model>` → multipart POST to `upload_host` → `oss://...` URI + header `X-DashScope-OssResourceResolve: enable`. | `happywan`, `happywan-prime`, `wan2.7-r2v`, `wan2.7-i2v`, `wan2.7-t2v` |
| **Option B: fal.ai Queue API** (`https://queue.fal.run/alibaba/happy-wan/...`) | `FAL_KEY` (`Authorization: Key <key>`) | **Native** (`fal.storage` presigned upload). | `happywan` (exact OpenAPI 3.1 verified live on 2026-12-19 for all 5 ops: `text`, `image`, `reference`, `edit`, `extend`). |

> **Important schema note on DashScope direct `happywan`**: Public search results show two schema variants for DashScope `happywan` (`input.images[]/videos[]/audios[]` vs `input.media[]` like `wan2.7-r2v`). Before shipping a direct DashScope `happywan` wire client, verify the exact live DashScope request schema against the user's Alibaba Cloud Model Studio account; `wan2.7-r2v` (`input.media[]` with `reference_voice`) and fal.ai `alibaba/happy-wan/*` are already fully specified.

### 4.2 Per-Model Capability Table (`WAN_CONSTRAINTS`)

| Capability | `happywan` | `happywan-prime` | `wan2.7-r2v` / `wan2.7-i2v` / `wan2.7-t2v` |
|---|---|---|---|
| **Operations** | `text`, `image`, `reference`, `edit`, `extend` | `text`, `image`, `reference`, `edit`, `extend` | `reference` (`wan2.7-r2v`), `image` (`wan2.7-i2v`), `text` (`wan2.7-t2v`) |
| **Resolutions** | `480p`, `720p`, `1080p` | `480p`, `720p`, `1080p`, `4k` | `720p`, `1080p` |
| **Duration** | `2..45` integer seconds | `2..45` integer seconds | `2..15` s (`2..10` s when reference video present) |
| **Aspect ratios** | `adaptive`, `21:9`, `16:9`, `4:3`, `1:1`, `3:4`, `9:16` | Same | `16:9`, `9:16`, `1:1`, `4:3`, `3:4`, `21:9` |
| **Audio toggle** | **`audio: boolean` (default `true`)** — supports silent generation! | Same | Native audio on; `prompt_extend: false`, `watermark: false` forced |
| **Frame pins** | `image`: `start_image_url` + `end_image_url`. `reference`: guided only (`Image 1..50`). | Same | `wan2.7-i2v`: `first_frame` (+ optional `last_frame`). `wan2.7-r2v`: guided `media[]`. |
| **Image References** | Up to **50** (`Image 1..Image 50`, `indexed` dialect) | Up to **50** | Up to **10** (`Image 1..Image 10`) |
| **Video References** | Up to **10** (`Video 1..Video 10`, each 2–45 s, total ≤ 45 s, 24–60 fps, ≤ 100 MB) | Same | Reference video supported (reduces max output to 10 s) |
| **Voice / Audio References** | Up to **10** (`Audio 1..Audio 10`, WAV/MP3, each 2–45 s, ≤ 15 MB, **total ≤ 45 s**) | Same | Per-media `reference_voice` (WAV/MP3, 1–10 s, ≤ 15 MB; overrides embedded video audio) |
| **Extend limits** | `video_url` (`Video 1`) + up to 9 extra `reference_video_urls` (total ≤ 45 s). **NO `reference_image_urls` or `reference_audio_urls` on `extend`!** → `voice: 'none'` on `wan_extend`. | Same | Not supported (`extend: false`) |
| **Edit limits** | `video_url` (`Video 1`, output follows source length) + 50 images + 9 extra videos + 10 audios | Same | Not supported (`edit: false`) |
| **Pricing (output + input video)** | `480p $0.05/s`, `720p $0.10/s`, `1080p $0.20/s` | `480p $0.068/s`, `720p $0.14/s`, `1080p $0.28/s`, `4k $0.51/s` (verify HDR) | `720p ~$0.10/s`, `1080p ~$0.15/s` (verify invoice tier) |

### 4.3 Wan Tools & Character Consistency Contract

- **Tools**:
  - `wan_text2video` (`operation: 'text'`, `voice: 'none'`)
  - `wan_img2video` (`operation: 'image'`, `voice: 'none'`, `frames: ['sourceImagePath', 'lastImagePath']`)
  - `wan_reference` (`operation: 'reference'`, `voice: 'reference'`, `pinnedVoices: { 'happywan': 10, 'happywan-prime': 10, 'wan2.7-r2v': 3 }`)
  - `wan_edit` (`operation: 'edit'`, `voice: 'reference'`, `happywan`/`happywan-prime` only — `sourceVideoPath` = `Video 1`, output duration equals probed source length!)
  - `wan_extend` (`operation: 'extend'`, `voice: 'none'`, `happywan`/`happywan-prime` only — because HappyWan `extend-video` accepts no image/audio references, `voice` MUST stay `'none'` so spoken character extensions are refused cleanly rather than drifting!)
- **Prompt dialect**: `'indexed'` (`Image 1`, `Video 1`, `Audio 1`) — already supported by `scene-prompt-profile.ts` and `scene-prompt.ts`!
- **Silent vs Spoken**: Unlike Muse, HappyWan has an explicit `audio: boolean` switch (`soundtrack: true` in `HOSTED_VIDEO_ROUTES`), so silent b-roll/cuts can set `generateAudio: false` cleanly.
- **Strict preflight guards**:
  - For `happywan` / `happywan-prime`: validate each audio clip is WAV/MP3, `2..45 s`, `≤ 15 MB`, and combined audio duration `≤ 45 s`; validate each video clip is `2..45 s`, `24..60 fps`, `≤ 100 MB`, and combined video duration `≤ 45 s`.
  - For `wan2.7-r2v`: validate `reference_voice` is WAV/MP3, `1..10 s`, `≤ 15 MB`, enforce `duration <= 10` when any reference video is attached, and always send `prompt_extend: false` and `watermark: false` (obeying the global no-marks-over-video directive!).
  - For `wan_edit`: probe `sourceVideoPath` duration and bill `(sourceSeconds + sourceSeconds) * tierRate` (since output follows source length AND input video is billed).
  - For `wan_extend`: bill `(sourceSeconds + extraRefVideoSeconds + durationSeconds) * tierRate`.

---

## 5. Comparative Capability Matrix Across All 3 Engines in Social Flow

| Capability | `muse` (`muse-video-2.0`) | `kling` (`kling-4.0`) | `kling` (`kling-4.5-preview`) | `wan` (`happywan`) |
|---|---|---|---|---|
| **Episode spoken cuts** | `muse_reference` / `muse_extend` (≤5 voices, raw audio) | `kling_reference` (≤3 `voice_id`s, **1:1 bound on Element**) | Blocked (`voiceReference: false`) | `wan_reference` (≤10 voices, raw audio) |
| **Pinned Start/End + Cast Refs** | No (all guided) | **Yes** (`start` + `middle` ≤8 + `end` + 7 Elements) | I2V only (`start` + `end`) | I2V only (`start` + `end`); R2V guided |
| **Max Duration** | 30 s | 30 s | **45 s** | **45 s** |
| **Max Resolution** | 720p | **4K + 10-bit HDR** | 1080p (480p Draft) | **1080p** (`Prime`: 4K) |
| **Silent Audio Toggle** | No (always on) | `keep_audio` / native | No (always on) | **Yes (`audio: false`)** |
| **Extend with Character+Voice** | **Yes (`muse_extend`)** | No dedicated extend | No | No (`wan_extend` has no img/aud slots) |
| **Prompt Dialect** | `at_compact` (`@Image1`, `@Audio1`) | `at_compact` (`@Element1`, `@Image1`, `@Video1`) | `@image_1`, `@image_2` | `indexed` (`Image 1`, `Audio 1`, `Video 1`) |
| **720p / 1080p Base Rate** | **$0.08/s** / — | $0.157/s / $0.235/s (R2V ≥2×) | $0.049 Draft / $0.197 1080p | $0.10/s / **$0.20/s** |

---

## 6. Recommended Phased Delivery Order

1. **Phase 1 — Shared Platform Layer + `muse` (`010-muse-video-2`)**:
   - Land all 7 shared infrastructure upgrades (Section 2) + full `muse` adapter (`META_MODEL_API_KEY`, official Meta API direct) + all regression tests + green `npm run check` & `skill-lint.js`.
2. **Phase 2 — `wan` (`wan-video.ts`)**:
   - Slots straight into Phase 1's shared manifest, multi-component billing, durable recovery, and existing `'indexed'` dialect.
3. **Phase 3 — `kling` (`kling-video.ts` + `kling_voice_register`)**:
   - Adds structured `elements[]` (1:1 character+voice binding), `middle_image_urls` timed keyframes, R2V 2× floor billing, `kling_voice_register` SHA-256 cache, and 4.5 Draft→Master upgrade.

## 7. Open Decisions Required Before Phase 2–3 Implementation

1. **Kling & Wan transport lane**:
   - **Direct official APIs** (`KLING_API_KEY` @ `api-singapore.klingai.com`, `DASHSCOPE_API_KEY` @ Alibaba Cloud Model Studio) — note Kling direct requires public URLs for audio/video uploads unless paired with an upload bucket; DashScope has built-in temporary OSS `getPolicy`.
   - **OR `fal.ai` Queue API (`FAL_KEY`)** for Kling + HappyWan — 100% OpenAPI-verified today with built-in local file upload (`fal.storage`), single key for both, no external bucket needed.
   - **OR both** (e.g., DashScope direct for Wan + `fal.ai` for Kling).
2. **Delivery order**: Implement **Phase 1 (Shared Layer + Muse)** first after Codex ASTRA 6.3 pass-2 clears, then **Phase 2 (Wan)** and **Phase 3 (Kling)** in clean sequential PRs/commits?
