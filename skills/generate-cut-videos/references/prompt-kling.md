# Kuaishou Kling 4.0 / 4.5 (`kling_*`) prompt guide

Kuaishou Kling runs over the fal.ai Queue API (`FAL_KEY`) with two model families:

- **`kling-4.0`**: `kling_text2video`, `kling_img2video`, and `kling_reference` (`720p` default, `1080p`, `4k`; 3–30 s; optional `hdr` at `1080p`/`4k`; `prompt` XOR `multiPrompt`).
- **`kling-4.5-preview`**: `kling_text2video`, `kling_img2video`, and `kling_draft_upgrade` (`480p` Draft or `1080p` default; 3–45 s; weighted character cap `ASCII/52000 + nonASCII/22000 <= 1`; no voice reference lane).

## Kling 4.0 reference syntax

- **Elements**: `@Element1` through `@Element7` (character or object identity). Each Element takes either a frontal image plus 0–3 additional angles OR a 3–8 s video (at most 3 video Elements).
- **Images**: `@Image1` through `@Image10` (`start_image_url` + up to 8 `middle_image_urls` + `end_image_url` + `image_urls` must sum to ≤ 10).
- **Videos**: `@Video1` through `@Video5` (3–30 s combined across `video_urls` and video Elements; 700–4553 px, 23.9–60.05 fps).
- **Voices**: `@Voice1` through `@Voice3` (for unseen/voiceover speakers via `voice_ids`), OR attach `voiceId` directly onto a visible speaker's `@ElementN`. Total distinct voices across `voice_ids` and Elements cannot exceed **3**.

## Pre-registering voices (`kling_voice_register`)

- Kling 4.0 requires pre-registered `voice_id` strings created explicitly via **`kling_voice_register`** (`$0.007` per creation, cached by audio SHA-256 and account scope; `$0` on cache hit).
- Voice samples must be 5–30 s solo speech (`.wav`, `.mp3`, `.mp4`, or `.mov`) and match the character's pinned voice sample (or pass `standaloneVoice: true` outside a cast member).
- `keepAudio: true` requires at least one reference video and zero voices (`voiceIds` and Element `voiceId`s must both be empty).

## Multi-shot prompts (`multiPrompt`)

- `prompt` and `multiPrompt` are strictly mutually exclusive on `kling-4.0`.
- Each `multiPrompt` shot takes `{ prompt (1–512 chars), duration (1–30 int, default 5) }`, and shot durations must sum to an integer in `3..30` matching `durationSeconds`.

## Kling 4.5 Draft workflow (`kling_draft_upgrade`)

- Render a `480p` preview with `kling_text2video` or `kling_img2video` on `kling-4.5-preview`.
- If the completed response returns a verified `draft_id`, upgrade to `1080p` within 14 days of `acceptedAt` using `kling_draft_upgrade` (sends `{ draft_id }` only; `$0.197/s` × verified draft duration).
