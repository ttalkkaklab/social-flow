# Alibaba HappyWan (`wan_*`) prompt guide

Alibaba HappyWan runs over the fal.ai Queue API (`FAL_KEY`) across five operations: `wan_text2video`, `wan_img2video`, `wan_reference`, `wan_edit`, and `wan_extend`.

## Reference syntax

- **Images**: `Image 1` through `Image 50` (PNG, JPEG, or WebP, ≤ 90 MB single-PUT cap).
- **Videos**: `Video 1` through `Video 10` (MP4 or MOV, 24–60 fps, 2–45 s each, ≤ 45 s combined).
  - On `wan_edit` and `wan_extend`, `sourceVideoPath` is always **`Video 1`**, and extra `referenceVideoPaths` (up to 9) start at **`Video 2`..`Video 10`**.
- **Audio / Voices**: `Audio 1` through `Audio 10` (WAV or MP3 only, 2–45 s each, ≤ 15 MB per file, ≤ 45 s combined).

## Speech and audio rules

- For spoken episode cuts, use **`wan_reference`** with pinned WAV/MP3 character voice references. HappyWan renders all deliveries (on-screen, off-screen, narration, inner thought) into its native soundtrack. Keep `models.speech.engine` set to `"none"` and review playback before accepting.
- Set `generateAudio: false` (`audio: false` on wire) for silent b-roll or non-speaking shots where silence is wanted.
- **`wan_extend`** has no image or audio slots; never route spoken cuts through `wan_extend`.
- **`wan_edit`** follows the source video length (fractional duration supported) and is restricted to non-speaking V2V edits or standalone/channel-asset work.

## Resolution and billing

- Always pass explicit `resolution` (`480p`, `720p` default, or `1080p`) and `aspectRatio` (default `16:9` on text/image/reference).
- fal.ai bills both generated output seconds and input video seconds at the tier rate (`480p $0.05/s`, `720p $0.10/s`, `1080p $0.20/s`).
