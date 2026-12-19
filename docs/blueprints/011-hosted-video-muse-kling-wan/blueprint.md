# Unified Hosted Video Adapters: Alibaba HappyWan (`wan`) & Kuaishou Kling 4.0 / 4.5 (`kling`) over fal.ai Queue API (v4)

Design specification · 19 December 2026 · Branch `feat/kling-wan-video` (base `dev` at `75cefd1c`, building on Phase 1 [010-muse-video-2](../010-muse-video-2/blueprint.md)) · Finalized against Codex ASTRA 6.3 Pass 1 (`01a28bed-c122-76a1-9b00-8c4fef7cb542`) and Pass 2 (`01a28bf7-af08-7113-89ce-461a1c186b45`) reviews

---

## 1. Goal, Scope, and Policy Boundaries

Add **Alibaba HappyWan** (`engine: "wan"`, model `happywan` only — `happywan-prime` is explicitly out of scope and rejected until its separate endpoint contracts and split pricing are verified) and **Kuaishou Kling 4.0 / 4.5 Preview** (`engine: "kling"`, models `kling-4.0`, `kling-4.5-preview`) to Social Flow's common hosted-video layer (`vendor-video.ts` + `hosted-video-routes.ts` + `video-registry.ts`), backed by one shared **fal.ai Queue API & Storage client** (`server/src/fal-queue.ts`) using a single credential **`FAL_KEY`** (plus optional `FAL_QUEUE_BASE_URL` default `https://queue.fal.run` and `FAL_REST_BASE_URL` default `https://rest.fal.ai`, matching official `@fal-ai/client` `config.ts`).

### Policy Invariants (`CLAUDE.md` & `AGENTS.md`)

- **No default takeover**: `wan` and `kling` run only when explicitly selected in `.social-flow/models.json` or an episode snapshot. Existing character sheets and ElevenLabs `eleven_v4` first-sample generation stay untouched.
- **Native episode speech (`docs/directives/storyboard-and-shot-video.md`)**:
  - `models.speech.engine` stays `"none"` for episode boards using native-speech `wan_reference` or `kling_reference` (`kling-4.0`). All deliveries (on-screen, off-screen, narration, inner thought) are rendered natively in the clip soundtrack and invalidated on any line edit (including `voiceoverKind` changes). *Verification note*: provider fidelity for all-delivery voice reproduction is experimentally unverified and requires human playback review (`review: 'not_reviewed'`).
  - `wan_extend` has no image/audio slots (`voice: 'none'`); spoken continuations are refused with `wan_extend_speech_unsupported`.
  - `wan_edit` is restricted to **non-speaking V2V edits or standalone/channel-asset use**; spoken episode boards refuse `wan_edit` (`wan_edit_speech_unsupported: episode speech must use wan_reference`).
  - `kling-4.5-preview` has `voiceReference: false` and no `reference` operation; spoken episode cuts are refused with `voice_lane_required`.
  - `kling-4.0` spoken episode cuts use `kling_reference` with up to **3** pre-registered `voice_id`s created explicitly via **`kling_voice_register`** (`$0.007`/creation, durably locked and cached — never silently created inside `video_plan` or `video_execute`).
- **Single credential & visibility gating**: `FAL_KEY` (`Authorization: Key <key>`) only. Added to `config.ts`, `capability-status.ts`, `tool-profiles.ts`, `server/test/isolate.mjs` (`PROVIDER.FAL`), `.mcp.json`, `codex.mcp.json`, and `manifest.json`.
  - In `tool-profiles.ts` `isAutoAvailable()`, gate `kling_voice_register` on `hasEnv(env, 'FAL_KEY')` **before** the `G1_core` early `return true`, and independently verify `config.falApiKey` inside the handler.
- **Safety & watermarks**: Never allow callers to disable safety checks (`enable_safety_checker` omitted); never enable watermarks.

### Tool Surface (`210 → 220` Tools; `G4a_video_adapters: 45 → 54`, `G1_core: 105 → 106`, `zeroCredFullCount: 193 → 203`)

| Tool | Engine | `operation` | `voice` | Submit Endpoint (`POST`) | Canonical Queue App Path (`appId`) |
|---|---|---|---|---|---|
| `wan_text2video` | `wan` | `text` | `none` | `alibaba/happy-wan/text-to-video` | `alibaba/happy-wan` |
| `wan_img2video` | `wan` | `image` | `none` | `alibaba/happy-wan/image-to-video` | `alibaba/happy-wan` |
| `wan_reference` | `wan` | `reference` | `reference` | `alibaba/happy-wan/reference-to-video` | `alibaba/happy-wan` |
| `wan_edit` | `wan` | `edit` | `reference` (standalone only) | `alibaba/happy-wan/edit-video` | `alibaba/happy-wan` |
| `wan_extend` | `wan` | `extend` | `none` | `alibaba/happy-wan/extend-video` | `alibaba/happy-wan` |
| `kling_text2video` | `kling` | `text` | `none` | `kling/v4/text-to-video` · `kling/v4.5-preview/text-to-video` | `kling/v4` · `kling/v4.5-preview` |
| `kling_img2video` | `kling` | `image` | `none` | `kling/v4/image-to-video` · `kling/v4.5-preview/image-to-video` | `kling/v4` · `kling/v4.5-preview` |
| `kling_reference` | `kling` | `reference` | `reference` | `kling/v4/reference-to-video` (`kling-4.0` only) | `kling/v4` |
| `kling_draft_upgrade` | `kling` | `draft_upgrade` | `none` | `kling/v4.5-preview/draft-to-video` (`kling-4.5-preview` only) | `kling/v4.5-preview` |
| `kling_voice_register` | *(utility)* | — | — | `fal-ai/kling-video/create-voice` | `fal-ai/kling-video` |

Extend `HostedRoute.operation` in `server/src/hosted-video-routes.ts` to `'text' | 'image' | 'audio' | 'reference' | 'extend' | 'edit' | 'draft_upgrade'`.

---

## 2. Shared fal.ai Queue, Storage, SSRF, and Approval-Integrity Contract (`server/src/fal-queue.ts`)

### 2.1 Canonical Queue Routing & Restart Recovery (P0-01)
- Per fal's official Queue API (`https://fal.ai/docs/documentation/model-apis/inference/queue`), submit uses the full 3-segment endpoint ID (`POST ${queueBase}/${endpointId}`), while status and result polling ALWAYS use the canonical 2-segment application path (`appId = endpointId.split('/').slice(0, 2).join('/')`):
  - Canonical status URL: `${queueBase}/${appId}/requests/${encodeURIComponent(requestId)}/status`
  - Canonical result URL: `${queueBase}/${appId}/requests/${encodeURIComponent(requestId)}`
- **Strict URL validation (never trust arbitrary same-origin paths)**: If the submit response returns `status_url` or `response_url`, accept it ONLY when it equals the exact canonical URL above (same origin, exact normalized pathname matching `appId` AND `requestId`, no query/hash/userinfo). Otherwise discard the returned URL and use the canonical reconstructed URL!
- Persist `{ providerId: requestId, appId, acceptedAt }` in BOTH `VideoJob` (`video-state.ts`) AND versioned `AssetRequestClaim` (`asset-state.json`) immediately upon acceptance via `recordVideoSubmission(id, { appId })`. Restart recovery reconstructs the canonical URLs deterministically from `(queueBase, appId, providerId)` without relying on any in-memory closure.

### 2.2 Mandatory Approved-Request Execution Integrity (P0-02)
- Generalize `HostedRoute.prepare` to return a `PreparedHostedRequest` (`{ tool, engine, model, normalizedArgs, finalPrompt, promptSha256, multiPromptSha256?, durationSeconds, accountFingerprint, manifest, billingInputs, wireSkeleton }`).
- **Signed approval binding**: `video_plan` (and durable channel-asset claim creation) freezes and hashes `approvedBundle = { tool, model, normalizedArgs, promptSha256, multiPromptSha256, accountFingerprint, manifest, billingInputs, wireSkeleton }` into `plan.id` / `claim.argsDigest`.
- **Mandatory execution verification**:
  - `executeVideo` and `dispatchDurableChannelAsset` pass `{ approvedExecution: { requireApproved: true, bundle: approvedBundle } }` into `videoEvents.run(...)` (exact same field name on both producer and consumer).
  - `generateWanVideo`, `generateKlingVideo`, and `generateMuseVideo` read `videoEvents.getStore()?.approvedExecution`:
    - When `approvedExecution?.requireApproved === true`: **refuse** if `!approvedExecution.bundle` (`approval_bundle_required`), refuse if `currentAccountFingerprint !== approvedExecution.bundle.accountFingerprint` (`account_scope_changed`), and **do NOT re-prepare or re-derive the prompt/manifest/billing**!
    - Instead, upload every local file in `approvedExecution.bundle.manifest` **in its approved ordered role/slot** (including nested Kling Element views/videos, frame images, reference images/videos/audios, source video), reading each file into a `Buffer` **once** and asserting `sha256(bytes) === entry.sha256` before uploading. Any mismatch aborts with `input_changed_after_approval` (`terminal: true`, zero spend).
    - Substitute uploaded URLs/IDs directly into `approvedExecution.bundle.wireSkeleton` so the wire payload is guaranteed byte-for-byte identical to the approved request.

### 2.3 Race-Free SSRF Protection, Redirect Policy, and Storage Bounds (P1-01, P2-01, NEW-P2-01)
- **Origin & IP pinning (zero DNS rebinding race)**:
  - Implement `validatedHttpRequest()` in `fal-queue.ts` using Node's `https.request` (and `http.request` ONLY when unit tests inject `allowInsecureLocalhost: true` via dependency injection — never via env vars in production!).
  - Perform `dns.lookup(hostname, { all: true })`, verify EVERY returned address is public (reject `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `0.0.0.0/8`, `100.64.0.0/10`, `::1`, `fc00::/7`, `fe80::/10`, IPv4-mapped private IPv6), and pass a custom `lookup` callback returning the **exact pre-validated IP address** directly to `https.request` so no second DNS resolution occurs!
  - Apply this policy to **every** outbound request: authenticated `falQueueBaseUrl` / `falRestBaseUrl` (strictly `https:`, port `443` only, empty `username`/`password`) AND untrusted presigned/CDN URLs (`upload_url`, `file_url`, `video.url`: strictly `https:`, port `443` only, empty `username`/`password`, allowlisted host suffixes `*.fal.media`, `*.fal.ai`, `*.googleapis.com`, `*.r2.cloudflarestorage.com`, `*.amazonaws.com`).
  - **Redirects**: `redirect: 'manual'` (up to 3 hops, matching `gemini-media.ts`), re-validating every `Location` hop with the exact same URL/host/IP policy and **never** forwarding `Authorization` headers to storage PUTs, redirects, or CDN downloads.
- **Storage upload & download bounds**:
  - Default `FAL_REST_BASE_URL` = **`https://rest.fal.ai`** (matching official `@fal-ai/client` `config.ts`).
  - Initiate storage upload: `POST ${falRestBaseUrl}/storage/upload/initiate?storage_type=fal-cdn-v3` with `{ file_name, content_type }`.
  - **Conservative verified single-PUT ceiling**: Enforce **`90_000_000` bytes (90 MB)** max per uploaded file for single-PUT uploads (matching `@fal-ai/client`'s multipart threshold; fails closed pre-POST with `fal_upload_size_exceeded` rather than sending unverified 300 MB single PUTs), `5 * 60_000` ms per-upload timeout, and sequential file uploads to bound peak memory.
  - **Download ceiling**: Cap CDN video downloads at `512_000_000` bytes (`512 MB`) via streaming byte counter and `10 * 60_000` ms timeout.
  - **Error redaction**: Strip query strings (`?...`), fragments, and `Authorization` values from all URLs in thrown error messages (`redactUrlForError`) before surfacing or persisting.

### 2.4 Complete Queue Failure State Machine & Typed Non-Video Runner (P1-02, P1-03)
- Provide BOTH `runFalVideoJob` (on `runVendorJob`) AND `runFalJsonJob<T>` (for `kling_voice_register`).
- Explicit failure dispositions for every phase:
  1. Pre-POST local validation, SHA-256 mismatch, or storage upload failure → `{ success: false, terminal: true }`, `settledUsd = 0`.
  2. Queue `POST` HTTP 400 / 401 / 403 / 422 with no `request_id` → `{ success: false, terminal: true }`, `settledUsd = 0`.
  3. Queue `POST` HTTP 2xx missing `request_id` or malformed JSON, OR timeout / network error / 5xx → `{ success: false, terminal: false }` (ambiguous submission — retain reservation, require reconciliation!).
  4. Poll HTTP 404 within `30_000` ms of `acceptedAt` → `{ state: 'running' }`; HTTP 404 after `30_000` ms, HTTP 401/403 (expired credential), HTTP 429/5xx, or network error → throw recoverable non-terminal error (`terminal: false`, preserving `providerId`!).
  5. Status `IN_QUEUE` or `IN_PROGRESS` (HTTP 200 or 202) → `{ state: 'running' }`.
  6. Status `FAILED`, OR status `COMPLETED` carrying non-empty `error` / `error_type`, OR Result `GET` HTTP 400/422 with provider validation/moderation error → `{ state: 'failed', error: formatFalError(...) }` (**terminal provider failure**: closes slot as `failed`, preserves `providerId`, and leaves `settledUsd` unset with `settlementStatus: 'reconciliation_required'` whenever `providerId` was accepted so uncertain provider charges are never zeroed silently!).
  7. Result `GET` HTTP 5xx / timeout / malformed envelope, CDN download failure, or output verification failure → throw non-terminal error (`terminal: false`), preserving `providerId` for `video_status refresh` without resubmitting.

---

## 3. All 12 Operation-Specific Wire & Schema Contracts (P1-06, NEW-P1-01)

Every adapter **always serializes the approved `resolution` and `aspect_ratio` explicitly** (never relying on fal's `1080p` / `adaptive` defaults, which would bill up to 2× the approved `720p` quote!).

| # | Tool (Model) | Required Inputs | Optional Inputs | Wire Fields Serialized (Exact) | Omitted / Forbidden |
|---|---|---|---|---|---|
| 1 | `wan_text2video` (`happywan`) | `prompt` (1..25k) | `durationSeconds` (2..45 int, def 5), `resolution` (480p/720p/1080p, def 720p), `aspectRatio` (def `16:9`), `generateAudio` (def `true`) | `prompt`, `duration`, `resolution`, `aspect_ratio`, `audio` | `enable_safety_checker` |
| 2 | `wan_img2video` (`happywan`) | `prompt`, `sourceImagePath` | `lastImagePath`, `durationSeconds`, `resolution`, `aspectRatio`, `generateAudio` | `prompt`, `start_image_url`, `end_image_url?`, `duration`, `resolution`, `aspect_ratio`, `audio` | `enable_safety_checker` |
| 3 | `wan_reference` (`happywan`) | `prompt` | `referenceImagePaths` (≤50), `referenceVideoPaths` (≤10), `referenceAudioPaths` (≤10, WAV/MP3), `durationSeconds`, `resolution`, `aspectRatio`, `generateAudio` | `prompt`, `reference_image_urls?`, `reference_video_urls?`, `reference_audio_urls?`, `duration`, `resolution`, `aspect_ratio`, `audio` | `enable_safety_checker` |
| 4 | `wan_edit` (`happywan`) | `prompt`, `sourceVideoPath` | `referenceImagePaths` (≤50), `referenceVideoPaths` (≤9, `Video 2..10`), `referenceAudioPaths` (≤10, standalone only), `resolution`, `generateAudio` | `prompt`, `video_url`, `reference_image_urls?`, `reference_video_urls?`, `reference_audio_urls?`, `resolution`, `audio` | NO `duration`, NO `aspect_ratio` |
| 5 | `wan_extend` (`happywan`) | `prompt`, `sourceVideoPath` | `referenceVideoPaths` (≤9, `Video 2..10`), `durationSeconds` (2..45), `resolution`, `generateAudio` | `prompt`, `video_url`, `reference_video_urls?`, `duration`, `resolution`, `audio` | NO `reference_image_urls`, NO `reference_audio_urls`, NO `aspect_ratio` |
| 6 | `kling_text2video` (`kling-4.0`) | `prompt` XOR `multiPrompt` | `durationSeconds` (3..30 int, def 5), `resolution` (720p/1080p/4k, def 720p), `aspectRatio` (`16:9\|9:16\|1:1\|4:3\|3:4\|21:9`, **NO `auto`**, def `16:9`), `hdr` (1080p/4k only) | `prompt?`, `multi_prompt?`, `duration`, `resolution`, `aspect_ratio`, `hdr?` | NO `auto` ratio, NO `hdr` at 720p |
| 7 | `kling_text2video` (`kling-4.5-preview`) | `prompt` (weighted cap) | `durationSeconds` (3..45 int, def 10), `resolution` (480p/1080p, def 1080p), `aspectRatio` (`auto` + 6 ratios, def `16:9`) | `prompt`, `duration`, `resolution`, `aspect_ratio` | NO `multi_prompt`, NO `hdr` |
| 8 | `kling_img2video` (`kling-4.0`) | `sourceImagePath` | `prompt` (**optional**), `multiPrompt` (XOR `prompt`), `middleImagePaths` (≤8), `lastImagePath`, `durationSeconds` (3..30), `resolution` (720p/1080p/4k, def 720p), `hdr` (1080p/4k) | `start_image_url`, `middle_image_urls?`, `end_image_url?`, `prompt?`, `multi_prompt?`, `duration`, `resolution`, `hdr?` | NO `aspect_ratio` |
| 9 | `kling_img2video` (`kling-4.5-preview`) | `sourceImagePath` (or `lastImagePath`) | `prompt` (**optional**, weighted cap), `lastImagePath`, `durationSeconds` (3..45, def 10), `resolution` (480p/1080p, def 1080p) | `start_image_url?`, `end_image_url?`, `prompt?`, `duration`, `resolution` | NO `middle_image_urls`, NO `aspect_ratio`, NO `hdr`, NO `multi_prompt` |
| 10 | `kling_reference` (`kling-4.0` only) | `prompt` XOR `multiPrompt` | `sourceImagePath`, `middleImagePaths` (≤8), `lastImagePath`, `referenceImagePaths` (sum w/ frames ≤10), `referenceVideoPaths` (≤5), `elements` (≤7), `voiceIds` (sum w/ elem voices ≤3), `keepAudio` (requires ref video, 0 voices), `durationSeconds` (3..30), `resolution` (720p/1080p/4k, def 720p), `aspectRatio` (`auto` + 6 ratios, def `16:9`), `hdr` (1080p/4k) | `prompt?`, `multi_prompt?`, `duration`, `start_image_url?`, `middle_image_urls?`, `end_image_url?`, `image_urls?`, `video_urls?`, `elements?`, `voice_ids?`, `keep_audio?`, `resolution`, `hdr?`, `aspect_ratio` | Refused on `kling-4.5-preview`; omit empty `reference_image_urls` on elements |
| 11 | `kling_draft_upgrade` (`kling-4.5-preview` only) | `draftId` | — | **`{ draft_id }` ONLY** | Refused on `kling-4.0`; `bindSelection` never injects `model`/`resolution` into wire body |
| 12 | `kling_voice_register` | `audioPath`, `storeDir` | `action` (`'register'` default \| `'reconcile'`), `characterId` (required for cast), `standaloneVoice`, `evidence` + `spentUsd` + `executorStopped: true` (for `reconcile`) | **`{ voice_url }`** | `enable_safety_checker` omitted |

- **`multiPrompt` validation (`kling-4.0`)**: Array of ≥ 1 shots `{ prompt: string (1..512), duration: integer (1..30, default 5) }`; sum of shot durations MUST be an integer in `3..30` and equal `durationSeconds` (when provided).
- **`prepareVideoSound()` (`video-sound.ts:44,98`)**: Accept EITHER non-empty `prompt` OR valid non-empty `multiPrompt` array on `kling_text2video`, `kling_img2video`, and `kling_reference`; when `args.multiPrompt` is set (and `args.prompt` is absent), append sound-effect wording to the final shot entry of `args.multiPrompt` rather than setting top-level `args.prompt` (preserving strict `prompt` XOR `multiPrompt`!); permit omitted `prompt` on `kling_img2video` and `kling_draft_upgrade`; allow `generateAudio: false` on `wan_*`; forbid `audioSource: 'speech'` on speaking `wan_reference` and `kling_reference`.

---

## 4. Phase 2 (`wan-video.ts`) & Phase 3 (`kling-video.ts`) Domain Contracts

### 4.1 HappyWan (`wan`) Specifics (P1-07, P1-08, NEW-P1-02)
- **Media caps**: Images PNG/JPEG/WebP ≤ 90 MB; Videos MP4/MOV, 2–45 s each, combined ≤ 45 s, 24–60 fps, ≤ 90 MB (conservative single-PUT cap, below OpenAPI 100 MB); Audios WAV/MP3 only, 2–45 s each, combined ≤ 45 s, ≤ 15_000_000 B (15 MB).
- **Duration & shot-video v2**:
  - `wan_text2video`, `wan_img2video`, `wan_reference`, and `wan_extend` are all in `DURATION_TOOLS` (`2..45 s` integer grid); only `wan_edit` sets `excludeRequiredSeconds: true`.
  - Add `sourceVideoPath` to `SHOT_CALL_KEYS` (`skills/storyboard/references/shot-video.js`) AND `shotVideoDirectionSchema` (`server/src/msr-opening.ts`) so shot-video v2 boards preserve `sourceVideoPath` for `wan_edit` alongside `continuation` for `wan_extend` and `motionReferencePaths` (max 10 on `sceneVideoDirectionSchema`, capped per adapter: 10 Wan ref / 9 Wan edit+extend / 5 Muse+Kling / 3 Seedance+FastH3).
  - Explicitly update `video-routing.ts:2001` (`sourceVideoPath` guard: permit `wan_edit` alongside gateway H3) AND `video-routing.ts:2045` (`continuation` guard: permit `wan_extend` alongside `muse_extend`, enforcing `sourceVideoPath` only on `wan_extend`).
  - **Storyboard evidence vs provider submission**: Editorial storyboard checks still inspect shot opening artwork as usual, while `video-routing.ts` exempts `wan_extend` and `wan_edit` from requiring `openingPath` to be submitted in `imageBindings` (their visual anchor is `sourceVideoPath` as `Video 1`).
  - **Motion numbering**: `wan_edit` / `wan_extend` reserve `Video 1` for `sourceVideoPath`; `referenceVideoPaths[i]` maps to `Video ${i + 2}` (`Video 2..10`) across prompt slots, motion labels, and manifest!
- **Exact Wan Pricing Formula**:
  - `outputSeconds = operation === 'edit' ? measuredSourceSeconds : durationSeconds`
  - `inputVideoSeconds = (operation === 'edit' || operation === 'extend' ? measuredSourceSeconds : 0) + sum(referenceVideoPaths.map(v => v.durationSeconds))`
  - `components = [{ key: priceKeys[res].output, quantity: outputSeconds, unitUsd: outRate }, ...(inputVideoSeconds > 0 ? [{ key: priceKeys[res].inputVideo, quantity: inputVideoSeconds, unitUsd: inRate }] : [])]`
  - `totalUsd = roundUp(sum(c.quantity * c.unitUsd))`
- **Output verification (`verifyWanVideo`)**: MP4 `ftyp` header + `inspectMedia` complete video stream + duration within ±1.0 s of expected (`measuredSourceSeconds` for `wan_edit`, `durationSeconds` otherwise) + decoded audio stream required when `audio !== false` (and audible signal checked by `requireNativeVideo` when attaching native episode speech).

### 4.2 Kling 4.0 / 4.5 (`kling`) Specifics (P1-03, P1-04, P1-05, P1-09, P1-10, P2-04, NEW-P1-07)
- **Exact Pricing Formula**:
  - `kling_text2video` / `kling_img2video`: `outputSeconds * baseRate` (+ `outputSeconds * hdrRate` when `hdr: true`).
  - `kling_reference` (`kling-4.0`, `r2vResolutions: ['720p', '1080p', '4k']`):
    - `hasVideoInput = referenceVideos.length > 0 || elements.some(e => e.kind === 'video')`
    - `generationComponent`: if `hasVideoInput`, `{ key: priceKeys[res].r2v, quantity: Math.max(outputSeconds + measuredInputVideoSeconds, 2 * outputSeconds), unitUsd: r2vRate }`; else `{ key: priceKeys[res].base, quantity: outputSeconds, unitUsd: baseRate }`.
    - Optional HDR component (`hdr: true`, `1080p`/`4k` only): `{ key: priceKeys[res].hdr, quantity: outputSeconds, unitUsd: hdrRate }`.
  - `kling_draft_upgrade`: `{ key: 'kling.v45.draft_upgrade.1080p', quantity: verifiedDraft.durationSeconds, unitUsd: 0.197 }`.
  - `kling_voice_register`: `{ key: 'kling.voice.create', quantity: 1, unitUsd: 0.007 }` (`$0` on cache hit).
- **Picture Namespaces & Registry Representation (P1-09)**:
  - Extend `PictureInputs` (`video-registry.ts`) with `{ end?: 'last_frame'; middleFrames?: number; elements?: number; videoElements?: number }`:
    - `kling_reference` (`kling-4.0`): `{ start: 'first_frame', end: 'last_frame', middleFrames: 8, slots: 10, elements: 7, videoElements: 3 }`
    - `kling_img2video` (`kling-4.0`): `{ start: 'first_frame', end: 'last_frame', middleFrames: 8, slots: 10 }`
    - `kling_img2video` (`kling-4.5-preview`): `{ start: 'first_frame', end: 'last_frame', slots: 2 }`
    - `wan_reference` (`happywan`): `{ start: 'guide', slots: 50 }`; `wan_img2video`: `{ start: 'first_frame', end: 'last_frame', slots: 2 }`
  - `scene-video.ts` (`mapSceneInputs`, `bindSceneAdapter`), `video-image-inputs.ts`, `render-routing.js` (allow up to 8 middle keyframes when adapter declares `middleFrames: 8`), `video-routing.ts:2232` (`guideLimit` derived strictly from `pictureInputs(tool, model)?.slots` for `wan_*` and `kling_*` — removing the 9-guide fallback!), and `scene-cast.js` (`projectShotSheets` derives slot budget strictly from `pictureInputs`) support `kling_reference` shot-v2 frame ownership (`sourceImagePath` = shot opening, `middleImagePaths` = ordered guide frames ≤ 8, `lastImagePath` = optional closing frame, remaining slots up to 10 = `referenceImagePaths`) alongside separate `elements` (≤ 7, each frontal + 0..3 ref views, omitting `reference_image_urls` when 0 extra views, XOR 3–8 s video ≤ 3 video elements; combined video ≤ 30.0 s).
- **Signed Kling Speaker & Turn Bindings (P1-10)**:
  - `klingVoiceBindings = { speakers: Array<{ speaker, sampleSha256, voiceId, credentialScope, bindingKind: 'element' | 'voice_id', elementIndex?, voiceIndex?, panelSha256s: string[] }>, orderedTurns: Array<{ shotId, lineId?, speaker, delivery, voiceoverKind?, text, speechRevision, promptTag: string }> }`.
  - Reject duplicate `voiceId` across distinct speakers; allow one visible speaker who also speaks off-screen later in the same take to reuse their single `@ElementN` (with bound `voice_id`), unseen/voiceover narrators to bind `@VoiceM` via `voice_ids` (no visual face required), and silent visible cast to bind `@ElementK` without `voice_id`.
  - Explicitly update BOTH `video-routing.ts:2421-2425` (per-cast `voiceRequired` check: validate `klingVoiceBindings.speakers` by `speaker` + `sampleSha256` + non-empty `voiceId` instead of requiring `audioIndex`) AND `video-routing.ts:2631-2643` (final voice gate) AND `video-routing.ts:2466-2485` / `scene-prompt.ts` (`promptSlots`: emit `{ key: speaker + '.element', label: '@ElementN' }` and `{ key: speaker + '.voice', label: '@VoiceM' }` under `'kling_compact'` dialect, validating whole-number non-email tags outside quotes).
- **Durable `kling_voice_register` Cache, Billing, & Reconciliation (P1-03, P2-04)**:
  - `storeDir` MUST resolve strictly to an existing episode directory (containing `storyboard/scenes.js` or `.work/model-settings.json`) OR a channel assets directory (`data/<channel>/assets`) — arbitrary descendants are rejected (`kling_voice_store_invalid`).
  - When `characterId` is given, verify `audioPath` bytes match that character's pinned voice reference SHA-256 (or require `standaloneVoice: true` when no cast member is named). Verify 5–30 s duration and audible signal (`audio-signal.js` — explicitly documented as audibility check, not single-speaker speech quality verification).
  - Serialize `<storeDir>/.work/kling-voices.json` under `<storeDir>/.work/kling-voices.lock` with a stable `attemptId` created at `claimed` phase (`claimed` → `submitting` → `pending` persisting `providerId`, `appId: 'fal-ai/kling-video'`, `acceptedAt` → `completed` with `voiceId: String(...)`, `ledgerRecorded: boolean` | `failed`):
    - `claimed` crash (pre-POST) cleans up cleanly on next attempt; `submitting` crash (POST ambiguous) fails closed (`kling_voice_registration_ambiguous`, never double-submits!) and supports explicit `action: 'reconcile'` (requiring `evidence`, `spentUsd`, `executorStopped: true`) to settle and clear the entry cleanly; `pending` polls under atomic check `entry.phase === 'pending'` so concurrent pollers never double-complete.
    - **Billing sink & deduplication for both episode and channel-asset `storeDir`**: Compute deterministic `ledgerKey = sha256(audioSha256 + ':' + credentialScope + ':' + (providerId ?? 'attempt:' + attemptId))` (works even for ambiguous `reconcile` with no `providerId`!). If `storeDir` is an episode, write idempotent `kling.voice.create` (`$0.007` or reconciled `spentUsd`) via serialized `recordUsageIdempotent()` to `<episode>/.work/events.jsonl`; if `storeDir` is `data/<channel>/assets`, write under `<storeDir>/.work/kling-voices.lock` to `<storeDir>/.work/video-requests.jsonl` (scanning for `ledgerKey` before appending). Persist `ledgerRecorded: false` until confirmed and flush idempotently on next read/call.
  - Episode planning checks `<episode>/.work/kling-voices.json` then `<channel>/assets/.work/kling-voices.json`; differing `voiceId`s for the same `(audioSha256, credentialScope)` fail closed (`kling_voice_cache_conflict`).
- **Verified `kling_draft_upgrade` Receipt (P1-05, NEW-P1-07)**:
  - Only a completed `kling-4.5-preview` `480p` `text` or `image` job whose result returned a non-empty string `draft_id` creates a `draftReceipt`:
    `{ draftId, engine: 'kling', model: 'kling-4.5-preview', originOperation: 'text' | 'image', resolution: '480p', providerId, outputSha256, durationSeconds, acceptedAt, draftExpiresAt, accountFingerprint }`.
  - **Immutable expiry baseline**: `acceptedAt` is the original job's immutable submission-acceptance timestamp (NEVER `finishedAt`!). Eligibility requires: (1) matching completed job + signed plan + verified `outputSha256` & `durationSeconds`, (2) `accountFingerprint` match, (3) `now() < draftExpiresAt` (when provider supplied Unix ms `draft_expires_at`) **AND** `now() - acceptedAt <= 14 * 86_400_000`. Delayed recovery can never extend expiry; null/missing `draft_id` creates no receipt. Rechecked immediately before submission!
- **Output Verification (`verifyKlingVideo`, P2-03)**:
  - Verify MP4 `ftyp` magic bytes + `inspectMedia` complete video stream + duration within ±1.0 s of expected. Require a decoded audio stream for all spoken outputs (`kling_reference` with turns); for non-speaking Kling outputs, verify video stream + duration and record `hasAudio` in receipt metadata.

---

## 5. Cross-Cutting Platform Integration (P1-11, P1-12, P1-13, P1-14, P2-05, NEW-P1-03..06)

1. **Rendered vs Delivered Duration Contract & Speech-Trim Guard (NEW-P1-04)**:
   - Generalize `scene-video.ts` (`bindSceneAdapter`) and `video-routing.ts` so `muse_*`, `wan_*` (except `wan_edit`), and `kling_*` (except `kling_draft_upgrade`) track `deliveredFrames = sceneRequest.frameCount` (`deliveredSeconds = deliveredFrames / fps`) separately from `renderedSeconds = Math.max(minSec, Math.ceil(sceneSeconds - 1e-9))` / `renderedFrames = renderedSeconds * fps`. Billing and output verification use `renderedSeconds`.
   - **Never auto-trim spoken clips by energy alone**: On non-speaking clips, edit assembly trims to `deliveredFrames`. On **spoken** clips where `renderedSeconds > deliveredSeconds` (e.g. `8 s` render for a `7.5 s` cut), NEVER apply an automatic `edit.out < renderedSeconds` based on `speech-span.js` energy (which can miss quiet trailing syllables); retain the full rendered clip untrimmed by default, surface `speechSpan` as advisory review metadata (`review: 'not_reviewed'`), and require explicit user-approved `edit.out` after listening before trimming below `renderedSeconds`.
2. **Unified Completion, Provenance, & Native All-Deliveries Routing (P1-11, P1-12, NEW-P1-05)**:
   - Export `nativeAllDeliveries(tool, model)` from `video-registry.ts` (projected into `video-catalog.json` as `voice.nativeAllDeliveries: boolean`: `true` for `muse_reference`, `muse_extend`, `wan_reference`, `kling_reference` on `kling-4.0`).
   - Wire ALL consumers to `nativeAllDeliveries`:
     - `skills/_shared/scene-cast.js`: add explicit `wan` and `kling` branches in `sceneSpeechRoute` (routing any spoken line — including lone voiceover/inner thought — to `wan_reference` / `kling_reference` with `mode: 'reference'`, `speakers: allSpeakers`, `external: false`; refusing spoken `wan_extend`, spoken `wan_edit`, and spoken `kling-4.5-preview`!), and make `assertRenderVoiceCapacity` read `voice.nativeAllDeliveries` from `video-catalog.json`.
     - `server/src/video-voice.ts`: add `wanVoice` and `klingVoice` native all-deliveries branches.
     - `skills/produce/references/prepare-video-sound.js`: default `wan` and `kling` spoken cuts to `audioSource: 'video'` and refuse `audioSource: 'speech'`.
     - `skills/_shared/scene-acting.js`: include `voiceoverKind` in `speechRevisionPayload(line, voice)` ONLY when `line.voiceoverKind !== undefined` (preserving existing hashes for lines without `voiceoverKind` while invalidating `voiceoverKind` toggles!).
     - `skills/_shared/video-selection.js`: pass each speaker's pinned character `voice` to `speechRevision(line, character)` when building `authoredTurns` for `muse`, `wan`, and `kling`.
     - `server/src/video-routing.ts`: exempt `nativeAllDeliveries(tool, model)` tools from `scene_video_mixed_delivery` (`:2125`), do not strip voiceover lines in `assertSceneDialogue` when `nativeAllDeliveries` is true, and use one shared `finalizeHostedCompletion(plan, observed, targetFile)` across sync execution, `video_status refresh`, AND corrupt-cache recovery that verifies `plan.id === hash(planBody)` and ALWAYS writes `{ providerId, model, operation, outputSha256, promptSha256, multiPromptSha256?, authoredTurns, durationSeconds, draftReceipt? }`.
     - `skills/_shared/speech-contract.js`, `skills/storyboard/references/video-production.js`, `server/src/speech.ts`, `skills/_shared/voice-transcript.js`, `skills/produce/references/scene-takes.js`, `skills/produce/references/prepare-source-audio.js`, `skills/produce/references/check-tts-quality.js`: verify stored plan digest (`savedPlan.id === sha256(stable(savedPlanBody))`), require verified `promptSha256` (or `multiPromptSha256`), `outputSha256`, `providerId`, and `authoredTurns` (fail closed if missing!), and invalidate video on any line edit for `gemini-omni`, `muse`, `wan`, and `kling`.
3. **Forecast, Immutable Multi-Component Settlement, & Crash-Safe Ledger Deduplication (P1-13, NEW-P1-03)**:
   - Register `'wan'` and `'kling'` in `skills/_shared/hosted-video-forecast.js` (`forecastHostedVideo` + `hostedSelection`, including BOTH output AND input-video components for Wan when `sourceVideoPath`/`motionReferencePaths` exist, and R2V + HDR components for Kling), `skills/produce/references/seedance-route.js` (`scenePlan`), `skills/storyboard/references/production-mode.js` (`engineForModel`), `skills/autoproduce/references/cost-preview.js` (`VIDEO_FAMILIES` adds `'wan'`, `'kling'`), `skills/autoproduce/references/production-cost.js` (`hostedEngines` + `vendorSource`), and `server/src/video-state.ts` (`wan_`, `kling_`, `wan.`, `kling.`).
   - **Single-clip multi-component forecast aggregation**: Each forecast unit produces **ONE** `slot` (`clips = 1`, `generatedSeconds = outputSeconds`) with optional `components: Array<{ key, qty }>`. `production-cost.js` (`pricedRows`) writes all component lines to `quote.tsv` for `cost-report.sh`, then aggregates `usd` back onto the single generation row (`clips` and `generatedSeconds` are NEVER inflated by HDR or input-video components!).
   - **Immutable approved settlement & serialized crash-safe ledger deduplication**: `plan.quote.components` freezes `{ key, quantity, unitUsd }` at plan time. Settlement computes totals from those frozen `unitUsd` rates (historical plans without `quote.components` retain legacy `reserveUsd`/rate fallback), accepts fractional durations (`wan_edit`, reading `meta.duration ?? meta.seconds`), and supports failed-attempt reconciliation via `video_status(action: 'reconcile', spentUsd, evidence, executorStopped: true)` setting `settledUsd` + `settlementStatus: 'reconciled'`. Both sync completion and `video_status refresh` call `recordUsageIdempotent(outputPath, { ...event, ledgerKey: sha256(requestId + ':' + (providerId ?? 'reconciled')) })`, which acquires an exclusive lock (`<work>/events.jsonl.lock`) around scanning existing `events.jsonl` for `ledgerKey` and appending so concurrent completion + refresh or crash-recovery can NEVER race or duplicate a ledger row!
4. **Transactional Channel-Asset Store & Ownership-Safe Publication (`assetTransaction`, P1-14)**:
   - Replace split `asset-requests/*.json` + `asset-targets/*.json` writes with ONE transactional store `<assets>/.work/asset-state.json` serialized under `<assets>/.work/asset-state.lock` (matching `videoTransaction` in `video-state.ts`!).
   - Both `state.requests[requestId]` and `state.targets[targetKey]` update in one atomic rename (`atomicJson`), eliminating half-claimed crash states and concurrent refresh/reconcile overwrites.
   - Explicit phases: `claimed` (pre-upload) → `submitting` (POST in flight) → `running` (accepted `providerId` + `appId` + `acceptedAt`) | `submission_unknown` → `completed` | `failed`.
   - **Ownership-safe publication (initial execution AND recovery)**: Download and verify output into a unique staging file (`targetFile + '.' + requestId + '.staging.mp4'`) — NEVER writing directly to `targetFile` before transaction! Then INSIDE `assetTransaction(assets, ...)`: verify `state.targets[targetKey] === requestId`, verify `targetFile` does not exist with foreign bytes (initial publish uses `fs.linkSync(staging, targetFile)` + `unlinkSync(staging)` so an existing foreign file can NEVER be overwritten; corrupt-cache recovery verifies current target differs from `outputSha256` and matches ownership before `renameSync`), and commit `state.json` atomically!
   - Terminal failure (pre-POST or provider `FAILED`) and reconciled stopped failure atomically release `state.targets[targetKey]` (only if owned by that `requestId`).
   - `argsDigest` includes `tool`, `model`, `promptSha256`, `multiPromptSha256`, `durationSeconds`, `ratio`/`aspectRatio`, `resolution`, `hdr`, `keepAudio`, `audio`, `draftId`, `voiceBindings`, `accountFingerprint`, `targetFile`, and `manifest`.
5. **Strict Approval Hash Invariance (P2-05, NEW-P1-06)**:
   - Append `wan.*` and `kling.*` rows at the end of `skills/autoproduce/references/prices.tsv` **with zero new comment lines** (each row carries its source/date in column 5).
   - Never strip existing comments (preserving line 43 for historical approvals!). Strip ONLY `^(?:wan|kling)\.` lines (handling optional trailing newline cleanly: `.replace(/(?:^|\n)(?:wan|kling)\.[^\n]*(?=\n|$)/g, '')` normalized so existing bytes are **byte-for-byte identical** to pre-change `prices.tsv`!) in BOTH `server/src/video-pricing.ts` AND `skills/autoproduce/references/production-cost.js` when the quote does not use that provider!

---

## 6. Executable Acceptance Criteria & Test Matrix (P3-02)

Following `CLAUDE.md`'s one-file-per-module rule (hermetic via `isolate.mjs`, zero real sleeps):

- **`server/test/fal-queue.test.mjs`** *(new)*:
  - Canonical 2-segment queue polling URL reconstruction across all 4 app paths (`alibaba/happy-wan`, `kling/v4`, `kling/v4.5-preview`, `fal-ai/kling-video`), discarding malformed/mismatched same-origin `status_url`/`response_url`, plus restart recovery against a mock server returning HTTP 405 on 3-segment status paths.
  - `storage_type=fal-cdn-v3` upload initiation, `90 MB` single-PUT cap, mandatory `approvedBundle` verification (fails closed on missing bundle, wrong account scope, or post-approval file swap!).
  - Race-free SSRF checks (blocks `http:`, non-443 ports, userinfo, private/loopback/link-local resolved IPs, non-allowlisted CDN hosts, unsafe 302 redirects), strips `Authorization` on storage/CDN/redirects, redacts signed query params from errors.
  - Complete failure state machine: pre-POST upload failure (`terminal: true`), 2xx missing `request_id` (`terminal: false`), poll 401/403 (`terminal: false`), fresh vs stale 404, `COMPLETED` with `error`/`error_type` (`terminal: true`, preserves `providerId`, `reconciliation_required`), HTTP 422 result (`terminal: true`), CDN download failure (`terminal: false`, preserves `providerId`).
- **`server/test/wan-video.test.mjs`** *(new)*:
  - All 5 serialized wire bodies (`text`, `image`, `reference`, `edit`, `extend`) + omitted-input fixtures proving explicit `resolution: "720p"` & `aspect_ratio: "16:9"` serialization + result envelopes.
  - Rejects `happywan-prime`; enforces `audio` toggle, WAV/MP3-only ≤15 MB / ≤45 s combined audio, ≤90 MB / 24–60 fps / ≤45 s combined video.
  - `wan_edit` fractional duration & two-component settlement; `wan_extend` `Video 1` = source and extra motion refs `Video 2..10` (1 extra and 9 extras); spoken `wan_extend` & spoken episode `wan_edit` refusals.
- **`server/test/kling-video.test.mjs`** *(new)*:
  - All 7 serialized wire bodies (`v4 text/image/reference`, `v4.5 text/image/draft`, `create-voice`) + omitted-input fixtures proving explicit `resolution` serialization + result envelopes.
  - Exact pricing matrix: 5 s 720p image-only Elements (`$0.785`), 5 s 1080p images+voices (`$1.175`), 5 s 1080p + 3 s video Element (`$1.410`), 5 s 1080p + 10 s video + HDR (`$2.350`), 4k R2V + HDR, 4.5 480p Draft (`$0.049/s`) & 1080p upgrade (`$0.197/s`), `create-voice` (`$0.007`).
  - `kling_voice_register`: canonical `storeDir` enforcement, durable lock, concurrent cache-miss deduplication, `submitting` ambiguous crash refusal, `pending` recovery + concurrent poller single-completion, crash-safe ledger flush, free cache hit, string `voice_id` > `MAX_SAFE_INTEGER`, episode/channel cache conflict refusal.
  - `kling_draft_upgrade`: verified 480p receipt anchored to immutable `acceptedAt` (delayed recovery cannot extend 14-day window; null `draft_id` creates no receipt; wrong account/expired/unverified refused; `{ draft_id }` ONLY on wire).
  - Kling 4.0 Elements (0–3 ref views omitting empty `reference_image_urls`, video Elements ≤3, combined video ≤30 s), `start + middle (≤8) + end + image_urls <= 10`, `multi_prompt` integer shot validation, `keep_audio` mutual exclusion with voices, `@ElementN`/`@ImageN`/`@VideoN`/`@VoiceN` quote/email masking.
- **Updated existing module tests**:
  - `tool-profiles.test.mjs`: `G1_core: 106`, `G4a_video_adapters: 54`, `zeroCredFullCount: 203`, `FAL_KEY` auto-profile gating for all 9 video tools AND `kling_voice_register`.
  - `video-pricing.test.mjs` & `production-mode.test.mjs`: golden before-and-after approval hash invariance for unrelated providers (both `quoteVideo().revision` and `production-cost.js` `quoteFingerprint`, including mixed boards, applicable rate edits, and newline edge cases), single-clip multi-component HDR/R2V/Wan forecast (`1 clip, 5 generatedSeconds, $2.350`), actual Wan & Kling spend in `cost-preview.js`.
  - `video-registry.test.mjs`, `video-duration.test.mjs`, `adapter-parameters.test.mjs`, `scene-prompt.test.mjs`, `model-settings.test.mjs`, `shot-video.test.mjs`: `WAN_CONSTRAINTS` / `KLING_CONSTRAINTS`, `sourceVideoPath` in `SHOT_CALL_KEYS`, `wan_extend` in `DURATION_TOOLS`, fractional `7.5 s → 8 s` rendered-vs-delivered frames, `voice.nativeAllDeliveries`, Kling 3-voice limit rejecting 4 voiceover speakers, `voiceoverKind` invalidating `speechRevision`.
  - `video-routing.test.mjs`: post-approval file swap rejection between plan validation and upload, unified completion + `video_status refresh` native speech provenance (Muse, Wan, Kling) through attachment & `check-tts-quality.js` assembly, transactional channel-asset crash recovery / concurrent refresh+reconcile / target lock release on failure+reconcile / APFS case-alias conflict, Kling speaker bindings (visible + off-screen + unseen narrator + silent cast).
