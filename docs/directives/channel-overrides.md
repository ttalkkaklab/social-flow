# Tracked Channel-Specific Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Isekai Minimap Google Flow video default (user directive, 2026-12-25)](#isekai-minimap-google-flow-video-default-user-directive-2026-12-25)
- [Isekai Minimap voices (user directive, 2026-12-24)](#isekai-minimap-voices-user-directive-2026-12-24)
- [Isekai Minimap images (user directive, 2026-12-23)](#isekai-minimap-images-user-directive-2026-12-23)
- [Ears Up Club images (user directive, 2026-12-21)](#ears-up-club-images-user-directive-2026-12-21)
- [Ears Up Club Google Flow video default (user directive, 2026-12-19)](#ears-up-club-google-flow-video-default-user-directive-2026-12-19)
- [Isekai Minimap channel branding (owner directive, 2026-12-06)](#isekai-minimap-channel-branding-owner-directive-2026-12-06)

## Isekai Minimap Google Flow video default (user directive, 2026-12-25)

For `isekai-minimap` (`/Volumes/data/story/이세계 미니맵`), use a hybrid Google Flow
video default in the bound **이세계 미니맵** project (`Profile 3`, `상진(딸깍)`):

- **Silent shots at 720p (no `@음성` voice links, no motion reference clip):**
  default to **`Veo 3.1 - Lite [Lower Priority]`** (0 credits) in 4s / 6s / 8s clips.
  When a silent beat exceeds 8 seconds, split it into separate ≤8s clips (for example,
  8s + 8s) on `Veo 3.1 - Lite [Lower Priority]` and join them in editing instead of
  paying for Flow Extend (3 credits/s) or `Omni 1.2 Flash`.
- **Spoken shots requiring `@음성` voice links, 360p takes, or shots with a source
  motion video reference:** use **`Omni 1.2 Flash`**.

Verify the selected Flow model and quoted credit cost before generation. Keep GenAI
`minimax-h3` only where explicitly requested (including the `ep04-second-gift` exception).

## Isekai Minimap voices (user directive, 2026-12-24)

For `isekai-minimap`, characters keep their original voice samples. Do not replace
them with Flow voices at sheet registration. Characters without an original sample
use their Flow voice. Generate `ep04-second-gift` video with GenAI `minimax-h3`.

## Isekai Minimap images (user directive, 2026-12-23)

For `isekai-minimap`, generate and edit every image at native **2K** with the
latest Nano Banana in the existing Google Flow project through Ego Lite. This
includes drafts, character panels, wardrobe, backgrounds, props, shot references,
covers, thumbnails and branding. Verify the selected model and tier before
generation and inspect the downloaded original's dimensions and content. Use
the reviewed 2K original directly. Skip upscaling and preserve existing higher
resolution files. If the model or tier is unavailable, report why and ask before
changing either. Keep video resolution independent.

## Ears Up Club images (user directive, 2026-12-21)

For 쫑긋클럽 (`/Volumes/data/story/ears-up-club`, slug `dancegirl`), choose the image
model by purpose. These defaults take precedence over the general Flow default
and older episode settings.

- **Draft batches.** Generate candidates for comparison locally with Qwen-Image
  2.1 Turbo on MLX-Serve (`ddalcu/Qwen-Image-2.1-Turbo-MLX-Serve-8bit`).
  Use **864×1536** for portrait (9:16) and **1536×864** for landscape (16:9),
  about 1.33 megapixels each. Scope the `mlx` override to the draft assets.
- **All other images and edits.** Use Codex's built-in `image_gen` at **2K**.
  This includes character sheets, outfit previews, shot references, covers and
  channel art. Recreate a selected draft at native 2K before registering or
  using it in production. Never enlarge the draft for that purpose.

Preserve the saved channel settings and episode snapshots. Verify the model
and the original pixel dimensions for each output. If the requested model or
size is unavailable, explain why and ask before switching.

## Ears Up Club Google Flow video default (user directive, 2026-12-19)

For `ears-up-club` (쫑긋클럽 · `/Volumes/data/story/ears-up-club`), generate all future
videos through **Google Flow** in Ego Lite using the **상진(딸깍)** profile (`Profile 3`)
and the bound channel project **쫑긋클럽** (`https://flow.google.com/project/e4bfa9c6-e617-4261-bfba-9978ad8b7c5c`).
This supersedes earlier remote GenAI H3 and H3 V2V video defaults for this channel.
Follow the channel's `.work/google-flow/session.json`, `.work/google-flow/characters.json`,
`.social-flow/models.json`, and `AGENTS.md`, keep episode speech set to `none` so Flow
native audio and the registered Flow character voices drive dialogue, and keep ACE Music
as the sole music generator.

## Isekai Minimap channel branding (owner directive, 2026-12-06)

For `isekai-minimap`, use the illustrated Jinsu and Princess Elia wordmark
registered as `logo / master` in the channel asset catalog. Use the approved
`outro / default` clip once at the end of each episode. Elia taps for the
subscription request and makes a two-hand heart for the like request. The clip
already includes the wordmark in the upper left. Both assets live under the
channel's `assets/outro/` directory as `isekai-minimap-logo.png` and
`default.mp4`.
