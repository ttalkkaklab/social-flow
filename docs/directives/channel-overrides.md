# Tracked Channel-Specific Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Ears Up Club images (user directive, 2026-12-21)](#ears-up-club-images-user-directive-2026-12-21)
- [Ears Up Club Google Flow video default (user directive, 2026-12-19)](#ears-up-club-google-flow-video-default-user-directive-2026-12-19)
- [Isekai Minimap channel branding (owner directive, 2026-12-06)](#isekai-minimap-channel-branding-owner-directive-2026-12-06)

## Ears Up Club images (user directive, 2026-12-21)

For 쫑긋클럽 (`/Volumes/data/story/ears-up-club`, slug `dancegirl`), generate and edit
all images with Codex's built-in `image_gen` at **2K**. This includes character
sheets, outfit previews, shot references, covers and channel art. The channel's
image choice takes precedence over the general Flow default and earlier model
choices. When resuming an older episode, preserve its snapshot and apply the
channel choice to new image requests with a scoped override if needed.
Verify the original pixel dimensions and keep the image at its native size.
If the tool is unavailable or the output does not match 2K, report the limitation
and ask before changing the tool or resolution.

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
