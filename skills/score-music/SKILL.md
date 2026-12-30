---
name: score-music
description: >
  Scores an episode with fitting Google Lyria music; stops before final delivery. Use when the user asks to "배경음악 넣어줘", "BGM 넣어줘", "음악 바꿔줘", "배경음악 만들어줘", "add background music", "score this episode", or "change the BGM". Reads the board, joined film clock, saved music direction and earlier channel cues, contrasts distinct genre and instrumentation options, spots passages with story_music, prepares and runs Google Lyria with music_plan and music_execute, lets the user hear generated takes before binding auditions, and compares music on and off with build-reel.sh.
argument-hint: "[episode-path] [film-receipt]"
allowed-tools: ["Read", "Bash", "AskUserQuestion", "mcp__social-flow__story_music", "mcp__plugin_social-flow_social-flow__story_music", "mcp__social-flow__music_plan", "mcp__plugin_social-flow_social-flow__music_plan", "mcp__social-flow__music_execute", "mcp__plugin_social-flow_social-flow__music_execute", "mcp__social-flow__music_catalog", "mcp__plugin_social-flow_social-flow__music_catalog", "mcp__social-flow__music_status", "mcp__plugin_social-flow_social-flow__music_status", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__storyboard_apply", "mcp__plugin_social-flow_social-flow__storyboard_apply", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage"]
---

# Score Music

Add or replace episode background music with Google Lyria so each cue fits this specific cut instead of repeating the channel's usual bed. Follow [music routing](../_shared/music-routing.md) for the Lyria planning, execution and receipt contract, and [scoring and mix rules](../produce/references/bgm-scoring.md) for placement and levels.

## 1. Read the cut and earlier habits

1. Locate the episode storyboard (`data/[channel]/episodes/[topic]/storyboard/scenes.js`) and check `output/*.receipt.json` for a joined film from [join-cut-videos](../join-cut-videos/SKILL.md). When a joined film exists, pass its receipt as `film` to `story_music` and `music_plan`.
2. Call `story_music {path, film?}` and read:
   - `direction`: saved channel feedback (`production.musicDirection`) — follow these notes first.
   - `earlier`: what recent episodes in this channel used (genres, instruments, moods). If prior seasons live in another sibling workspace directory, inspect their latest boards too so the same instrument set does not silently repeat.
   - `withoutLines`: stretches of five seconds or more without dialogue where a `feature` cue or song can lead.
   - `intentTrace.rows`: each shot's `feel`, `info`, dialogue, location sound and effects.
3. Keep dry-first intact: leave a scene `none` when dialogue, performance or room sound already carries it.

## 2. Contrast musical directions before generating

Before spending music credits, design **2–3 genuinely contrasting musical directions** grounded in this episode's place, era, genre, pacing and humor or stakes. Vary at least the **idiom (`direction.style`)**, **instrument family (`direction.instruments`)** and **rhythmic stance** (for example: dry upright-bass jazz vs percussive acoustic folk vs tight retro synth; earnest support vs deadpan counterpoint; instrumental vs sung on a wordless passage). Do not default to the same piano/strings/guitar palette used in `earlier` unless a returning leitmotif calls for it.

- **Interactive sessions**: present the contrasting options concisely (idiom, instruments, tempo/feel, where each cue enters and exits) and ask the user to pick or adjust before generating.
- **Unattended runs** ([automation guidance](../_shared/automation-guidance.md)): choose the strongest episode-specific direction internally and record the choice in `.work/decisions.tsv`.

## 3. Spot cues, plan and execute with Google Lyria

1. Record every scene decision and cue in `story_music` (see [storyboard §3 Music spotting](../storyboard/SKILL.md)).
   - Always fill `direction.style` with a concrete genre, era or idiom (`music_plan` blocks non-stinger cues without `style`).
   - Write `dialogueSpace` only when this cue needs something particular; the planner adds one short speech-clearance note automatically when `dialogueSpace` is absent.
   - Place entrances and releases on motivated triggers or measured action rather than defaulting every scene to `0`..`end` with fixed fades.
   - If a `feature` passage contains one brief spoken shot, either split the span around the line or shape the single recording with a span-relative `gain` curve. For dialogue-heavy drama where default ducking (`ratio 8, mix 1`) buries musical detail, test `$mix.ducking: { ratio: 3, releaseMs: 600, lookaheadMs: 120, mix: 0.7 }` explicitly.
2. Call `music_plan` with `scope:"storyboard"`, `assetId`, `requestId`, `film` (when joined), verified `reserveUsd` and shot-relative `turns`, review the preview against `intentTrace`, then repeat with `confirm`.
3. Within authorized budget, run `music_execute` with `directory` and the returned `planId`. Keep the raw response under `.work/music-routing/raw` and use the interaction ID, WAV path and SHA-256 for attachment. If the latest Lyria model is unavailable, leave the cue pending and report why.

## 4. Let a human listen before binding auditions

- **Never fabricate `auditions[].heard` from loudness graphs or waveform statistics.** Signal measurements do not certify musical fit.
- Let the user listen to the generated audio — and compare `music-off.mov` vs `music-on.mov` from `build-reel.sh WORK BOARD --music compare --from-shot ID --to-shot ID` — before recording `auditions` with `story_music.replacePassages`.
- If nobody has listened yet, report the files honestly as `not_reviewed` instead of writing a synthetic `heard` note. Record channel-wide music preferences the user gives back in `production.musicDirection` via `project_manage update`.
