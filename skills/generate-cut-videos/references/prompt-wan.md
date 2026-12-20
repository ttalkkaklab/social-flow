# Alibaba HappyWan / Wan 3.0 (`wan_*`) prompt and action guide

Alibaba HappyWan (`engine: "wan"`, model `happywan` — explicit Wan 3.0 selection) runs over the fal.ai Queue API (`FAL_KEY`) across five operations: `wan_text2video`, `wan_img2video`, `wan_reference`, `wan_edit`, and `wan_extend`. Use this route only when the user or project settings explicitly select `wan`; keep non-Wan models and channel defaults unchanged.

## First/last frame (`wan_img2video`) vs general reference (`wan_reference`)

Choose the operation from its exact input constraints before drawing or prompting:

- **`wan_img2video` (`operation: "image"`, first/last frame)**:
  - Pixel-locks `sourceImagePath` (`start_image_url`, first frame) and optional `lastImagePath` (`end_image_url`, last frame) — **2 frame slots total**.
  - Accepts **no** separate character sheets (`referenceImagePaths`), reference videos (`referenceVideoPaths`), or voice samples (`referenceAudioPaths`). Cannot carry episode speech (`voice_lane_required` on spoken cuts).
  - Use for non-speaking cuts that need a pinned opening frame (and optional closing/landing frame). Paint both active combatants, exact outfits, front/back depth positions, already-downed figures, bystanders, screen axis, eyelines, and props directly into the endpoint frame(s).
- **`wan_reference` (`operation: "reference"`, general reference)**:
  - Accepts up to **50 untimed guide images** (`Image 1..50`), up to **10 reference videos** (`Video 1..10`), and up to **10 WAV/MP3 voice references** (`Audio 1..10`).
  - Has **no** pixel-locked `start_image_url` or `end_image_url` slot: the shot's opening picture rides as an untimed composition guide (`Image N`), and a pinned `end` frame is unsupported there.
  - Required whenever a cut includes spoken dialogue, off-screen replies, narration, inner thoughts, or multi-image character/prop/guide references.

## Reference syntax

- **Images**: `Image 1` through `Image 50` (PNG, JPEG, or WebP, ≤ 90 MB single-PUT cap).
- **Videos**: `Video 1` through `Video 10` (MP4 or MOV, 24–60 fps, 2–45 s each, ≤ 45 s combined).
  - On `wan_edit` and `wan_extend`, `sourceVideoPath` is always **`Video 1`**, and extra `referenceVideoPaths` (up to 9) start at **`Video 2`..`Video 10`**.
- **Audio / Voices**: `Audio 1` through `Audio 10` (WAV or MP3 only, 2–45 s each, ≤ 15 MB per file, ≤ 45 s combined).

## Action, throws, and multi-opponent staging

1. **Split per active attacker**: Generating multiple opponents engaging at once in one Wan take can drop figures from the frame or collapse grappling/throwing mechanics (such as shoulder throws and takedowns). Split multi-opponent combat into **one active attacker/exchange per generated shot or take**, then join the verified takes in the edit.
2. **Preserve full spatial and state continuity across split takes**: Carry forward front/back depth positions relative to fixed landmarks, exact outfits/wardrobe, already-downed figures remaining on the floor, bystanders/onlookers, the 180° screen axis, reciprocal eyelines/gaze, and prop/object state and custody from one attacker cut to the next.
3. **One separate reference image per camera setup**: Give every camera angle or setup change its own storyboard card and its own distinct composition reference image. Never ask Wan to cut or reverse angles inside a single shot without a dedicated card and reference picture.
4. **Stage attack, empty space of evasion, counterattack, and landing**:
   - Start with **one clear committed attack** (avoid mutual collisions or unfocused flurries).
   - Show **the empty space vacated by the dodge/evasion** as the attacker's strike or rush passes through where the defender's head or torso just stood.
   - Follow the **counterattack or throw entry** (grip, hip/shoulder fulcrum, clear lift/arc) all the way through a **grounded landing** and visible impact reaction before cutting.
5. **Contact and simultaneous diegetic sound**: Keep `generateAudio: true` (`audioSource: "video"`) on action cuts. Describe the physical contact sound (cloth grab, strike, body hitting floor/mat) tied to the exact instant of contact so visual impact and sound arrive together on the native soundtrack.
6. **Review actual cut playback & forbid post-production zoom**:
   - Watch every candidate at 1× muted first (confirming no participant, downed body, or bystander disappears, evasion leaves empty space, and the counterattack/landing reads cleanly), then replay with sound to verify simultaneous contact SFX, native dialogue fidelity, and cut joins.
   - **No post-production zoom (`post_zoom_forbidden`)**: Keep `cards.tsv` `zoom` at `none` with no Ken Burns options (`span=`, `focus=`, `pan=`, `drift=`) and no `zoom` transition. Direct closeness or camera travel in the shot itself.
   - When connecting separately generated Wan attacker takes into a confirmed composite cut, record `finalEdit: { sha256, sources }` on `SB_DOC.partReviewTakes` with each source's relative `clip`, fal `generationId`, and `sha256` (plus optional `requestId`). Every source is verified against its completed `wan_*` job and signed `video_plan` manifest.

## Speech and audio rules

- **Native original-language dialogue**: Keep `models.speech.engine` set to `"none"`. Write visual and camera directions in English, and place every spoken line, off-screen turn, narration, and inner thought verbatim in its **original language** inside quotation marks on **`wan_reference`**, bound to each speaker's pinned `Audio N` WAV/MP3 sample. Post-render dubbing or lip-sync is forbidden.
- Set `generateAudio: false` (`audio: false` on wire) only when intentional silence is wanted on a non-speaking cut.
- **`wan_img2video`**, **`wan_text2video`**, and **`wan_extend`** carry no character voice input and refuse spoken episode cuts.
- **`wan_edit`** follows the source video length (fractional duration supported) and is restricted to non-speaking V2V edits or standalone/channel-asset work.

## Resolution and billing

- Always pass explicit `resolution` (`480p`, `720p` default, or `1080p`) and `aspectRatio` (`9:16` on `shorts-9x16` episodes, `16:9` default otherwise on text/image/reference).
- fal.ai bills both generated output seconds and input video seconds at the tier rate (`480p $0.05/s`, `720p $0.10/s`, `1080p $0.20/s`).
