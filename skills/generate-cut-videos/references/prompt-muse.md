# Meta Muse Video 2 (`muse-video-2.0`)

The direct `muse` engine submits `muse-video-2.0` to the official Meta Model API v1
(`https://api.meta.ai/v1`) using `META_MODEL_API_KEY`. On [Higgsfield](../../_shared/video-routing.md#higgsfield-muse-video-2)
use `higgsfield` / `muse_video_2_0`. Both use compact tags and native audio.
For Higgsfield edits and extensions, the source clip occupies `@Video1`.
Keep the named face and voice placeholders in the storyboard prompt.

Choose a whole number of seconds from 4 to 30 at 24 fps and `720p`. Supported ratios are
`16:9`, `9:16`, `4:3`, `3:4`, `1:1` and `21:9`.

Reference tags are compact and case-sensitive with no space: `@Image1`..`@Image20`,
`@Video1`..`@Video5`, `@Audio1`..`@Audio5`. Every tag referenced in the prompt must match an
attached input slot.

The following operations belong to the direct Meta adapter.

- `text` (`muse_text2video`) generates from prose alone for channel assets or reference-free cuts.
- `image` (`muse_img2video`) guides the opening with one picture (`@Image1`, prompt-guided rather than pixel-locked) for non-speaking cuts.
- `reference` (`muse_reference`) is the primary episode lane: up to 20 ordered character/location/opening images (`@ImageN`), up to 5 reference videos (`@VideoN`, 24 fps, 4–30 s each, ≤ 30 s combined), and up to 5 pinned voice samples (`@AudioN`).
- `extend` (`muse_extend`) continues an existing 24 fps clip (`previous_video`, exact output dimensions, 4–64.99 s, counted toward the 30 s combined input-video budget). Refer to it in prose as `the previous video`, never `@VideoN`, and re-attach recurring character sheets (`@ImageN`) and speaker voices (`@AudioN`).
- `audio` (`muse_audio2video`) copies a supplied soundtrack (`@Audio1` with a final audio-copy directive) for standalone and channel-asset clips only. It is forbidden on episode boards.

Describe framing, visible action, camera movement and sound in order. Muse always generates
native audio (`generate_audio` has no toggle); write `No speech.` or `No music.` explicitly
when a scene needs silence or no score.

For character speech, bind each speaker to both their visual reference and pinned voice sample:
`Mina from @Image1 speaks with the voice of @Audio1 and says, "Are you ready?"`.
Use 10–12 second clean speech samples when available, and do not add vocal timbre adjectives
(deep, raspy, warm, bright) beside `@AudioN` — let the reference clip set the voice quality.
Keep visible mouths closed for off-screen narration and inner thoughts.
Every spoken line on an episode board is rendered natively in the clip soundtrack; editing a
line requires a new video take.
