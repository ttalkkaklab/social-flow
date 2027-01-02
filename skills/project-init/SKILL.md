---
name: project-init
description: >
  Sets up multi-episode project defaults; stops before content generation. Use
  for "프로젝트 초기 설정", "초기 구성", "SNS 연결 환경설정", "장르 화풍 영상비중 설정",
  "set up a video project", or completing missing workspace preferences. Saves
  SNS targets and connection records, genre, media models, visual style, video ratio
  and format together. For only a channel profile or character edit use channel;
  storyboard plans an episode and autoproduce builds one.
argument-hint: "[init|status|update] [project-directory]"
allowed-tools: ["mcp__social-flow__image_catalog", "mcp__plugin_social-flow_social-flow__image_catalog", "mcp__social-flow__video_catalog", "mcp__plugin_social-flow_social-flow__video_catalog", "mcp__social-flow__music_catalog", "mcp__plugin_social-flow_social-flow__music_catalog", "Read", "Write", "Edit", "Glob", "Bash", "AskUserQuestion", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__capability_status", "mcp__plugin_social-flow_social-flow__capability_status", "mcp__social-flow__sns_account_check", "mcp__plugin_social-flow_social-flow__sns_account_check", "mcp__social-flow__character_manage", "mcp__social-flow__character_panel", "mcp__plugin_social-flow_social-flow__character_manage", "mcp__plugin_social-flow_social-flow__character_panel", "mcp__social-flow__character_voice_audition", "mcp__plugin_social-flow_social-flow__character_voice_audition", "mcp__social-flow__tts_list_voices", "mcp__plugin_social-flow_social-flow__tts_list_voices", "mcp__social-flow__tts_elevenlabs_voices", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_voices", "mcp__social-flow__astra_genai_catalog", "mcp__plugin_social-flow_social-flow__astra_genai_catalog"]
---

Follow [production order](../_shared/production-workflow.md). Project setup precedes
all episode work. Complete each artifact stage before the next; pending media cannot
complete a visual stage. Preserve actual spending authorization.


# Project setup

Set up the user-selected workspace for repeated episodes. The single settings file
is `.social-flow/models.json`: it now includes project identity, SNS, genre, models,
style and production defaults. Existing model-only files are valid legacy inputs;
complete only missing categories. Never initialize the plugin install directory as
a user's project unless they explicitly selected it.

Use `project_manage` for deterministic file operations. The equivalent CLI and a
complete input example are in [settings.md](references/settings.md). No media is
generated, billed, uploaded or published by this skill. If the user also requested
episode work, continue to that skill after setup without asking for the same choices.

## Read and collect

1. Establish the project directory first. Use the directory the user named in the request,
   selected earlier, or identified by asking to work on a specific existing episode.
   Otherwise ask the user (in their language) which folder this project should be stored in, and wait for the answer before
   creating files or collecting model choices. An arbitrary current directory is insufficient.
   Call `project_manage status` on the selected absolute path if it exists. If it is new,
   or `missing` includes `workspace`, use `project_manage select` with the path and the user's
   actual selection as `request`. It creates the directory if needed and saves its canonical
   path even if model setup is interrupted. A copied or moved settings file needs the user's
   selection for its new directory. Reuse all choices already present. Repair malformed files explicitly.
2. For new setup, settle project name and channel slug. If a channel profile already
   exists, read it and keep its identity, tone and pinned voices. With multiple
   channels ask which one this project's defaults should target; do not pick the first.
   `project.channel` selects one primary channel; other existing directories are preserved.
3. Ask the user to choose each missing video, music, image and speech model. Use an explicit
   choice from this request or the selected directory when one exists. Call
   `project_manage action:options` and `capability_status`. Follow
   [model settings](../_shared/model-settings.md) in the following order. **Genre → video model and credentials
   → BGM model and credentials, or no new music → image model and credentials → native episode speech**.
   Check the latest Google Lyria model and save `models.music:{engine:"lyria",model:"lyria-4"}` for new music, or `{engine:"none"}` for existing music or intentionally unscored work. New musical effects also use Lyria. A historical provider in an episode snapshot does not select a provider for new generation.
   Recommend ASTRA GenAI (`astra-genai` / `z-image-turbo`) for initial image selection,
   not local mflux; readable-text images require GPT Image 2.
   Complete each credential step before the next model question; follow the shared
   credential procedure, including server reconnect and configuration recheck.
   For native episode speech save `models.speech:{engine:"none"}`. Leave existing episode snapshots intact.
   When the user chooses LTX on the machine running the plugin, call `video_catalog {engine:"ltx-desktop-local"}`.
   Offer its downloaded models and resolutions. Save `models.video.engine:"ltx-desktop-local"` and the selected model ID and resolution.
   When the user chooses local MiniMax H3 on MLX-Serve (`engine:"mlx"`), call `video_catalog {engine:"mlx"}` (and check `localH3` in `project_manage action:options`). Offer single-pack (`FastH3-Omni`, `MiniMax-H3-REF2VA`, `MiniMax-H3-FL2VA`, or `HyperFlow-H3-Flash`) or dual-pack (`model` REF2VA for spoken/reference shots plus companion `frameModel` FL2VA for silent text/keyframe shots and frame-pinned extensions). Then ask via `AskUserQuestion` (at most 4 options; custom free-text is automatic) for exact sampling `steps` (`8` fixed on `FastH3-Omni`; `30`, `16`, `50`, or `4` with `turbo:true` on base H3 packs; `8`, `4`, `12`, or `16` on HyperFlow Flash — plus `frameSteps`/`frameTurbo` when `frameModel` is chosen) and `resolution` (`448x768` or `384x672` for `shorts-9x16`; `768x448` or `672x384` for `youtube-long-16x9`). Save `models.speech:{engine:"none"}` when a REF2VA pack voices episode speech natively.
   Offer Nano Banana from `image_catalog {engine:"gemini-image"}` with a supported `imageSize`. [Use Google Flow first](../_shared/image-routing.md#gemini-images) via Ego Lite. A Gemini key is optional until the user approves a quoted API fallback.
   For direct Omni 1.2 Flash video check `video_catalog {engine:"gemini-omni"}` and `GEMINI_API_KEY` or `GOOGLE_API_KEY`. Omni needs native speech and cannot take pinned voice samples. Keep the speech engine at `none`.
   For hosted video, show the LTX API and Google Cloud Veo choices from `video_catalog`. For dialogue or narration, verify native soundtrack support for the chosen operation. List only the operations and resolutions the chosen model accepts. [Setup and model IDs](../_shared/video-routing.md#ltx-and-google-cloud-veo).

4. Ask for the missing **visual style**, **video ratio**, and **output format** — asked
   once here, then reused (the owner's exception to assistant-decided preferences).
   Show the rendering descriptions in [visual style](../storyboard/references/visual-style.md).
   The six ratio IDs come from options: `full_video`, `video_80`, `video_50`,
   `video_30`, `video_lt10`, `no_video`. Explain the actual ranges (100%, 80–<100%,
   50–<80%, 30–<50%, <10%, 0%) and that the ratio counts shots, not running time.
   The ratio is a planning target and cost ceiling: the band's upper bound and the
   budget are enforced, the lower bound is not. Integer rounding follows the
   production contract. Explain cost implications
   using the selected model; an exact quote needs an actual episode plan.
   Select `shorts-9x16` or `youtube-long-16x9`. Save optional palette/material/
   lighting directions when supplied. Save a previz renderer and per-episode USD
   ceiling (`episodeBudgetUsd`) if the user chooses them; the author carries that ceiling
   into `PRODUCTION.videoAuthorization.maxUsd` for routing. A ceiling is not permission to spend.
5. Ask which SNS platforms are targets and whether to connect now or later.
   Record Threads, Instagram, Facebook, YouTube and TikTok. For disabled targets use `enabled:false,status:disabled`.
   For selected but unverified targets use `enabled:true,status:pending`.
   Record the user's connect-now/later choice, then save the local project below
   BEFORE starting platform setup: those skills need the channel profile to exist.
   Never put token values, client secrets or refresh tokens in project JSON.

Ask missing preferences in small groups, with one sentence per option explaining
what changes. Do not infer an unchosen preference, copy example choices or re-ask
saved choices. An unattended caller with incomplete setup returns
`project_setup_required` and the missing fields; it does not create defaults.

## Save and verify

For a new channel, author `profileMarkdown` from the
[profile template](../channel/references/profile-template.md) using channel skill's
audience, tone, voice and theme procedure. Keep its platform table and voice engine
consistent with the selected settings. Setup generates no sample media. Bound channels use [Flow voice sync](../_shared/flow-voice.md) for every sample.
On other channels a new character sheet uses ElevenLabs `eleven_v4` even when separate episode speech is disabled.
Pass the completed profile to `project_manage init`; for an existing profile omit
it so the file stays untouched. The tool creates the catalog and episodes slot,
adds local data/settings ignore rules, and preserves all existing assets.

For platforms the user chose to connect now, continue with the platform setup
skill or [token setup](../publish/references/token-setup.md), then call
`sns_account_check` with this channel. Account creation uses setup-threads,
setup-instagram, setup-youtube or setup-tiktok. Facebook uses token setup. Complete any
login/consent step with the user. Save connected, accountId, public handle when
available and the actual checkedAt only after verification. If connection fails
or is deferred, keep pending and report the next concrete step. Production can
still start. Persist partial progress so an interrupted login can resume without
repeating the genre, model, style or ratio questions.

`init` can fill absent legacy fields but rejects conflicting existing values.
For an explicit default change, read status, send only the requested category with
`update`, its `expectedRevision` and the actual request. Categories replace in
full, so preserve unedited style/production/SNS values in that category. Model
updates replace only supplied model categories. Channel identity cannot be renamed
by changing settings. Re-read on a revision conflict; never remove another lock.

After a successful SNS setup or recheck, persist that platform's record with
`update`, preserving the other platforms. Do not silently synchronize a historical
episode snapshot. On publishing, recheck live account identity and resolve a
mismatch with the saved account before uploading.

Read status again and continue episode work only on `ready`. Show the settings path, genre/models, style, ratio, format,
channel and per-platform connection state. State pending connections honestly.
`ready` means local authoring is configured, not that every provider or SNS token
works. Link the channel profile and report any profile/default conflicts without
rewriting existing voices or an already-approved episode.

Project settings readiness does not mean character readiness. Before continuing to
an episode, follow [shared character preparation](../channel/references/character-identity.md#prepare-the-shared-sheet-before-episode-authoring).
Create/reuse the needed identity drafts with `character_manage` (it exports the bundled sheets) before
candidate writing. Do not generate media during project setup or substitute an
ad hoc page for the shared sheet. Report absent images as pending: new characters make all four
panels (`face`, `front`, `side`, `back`) with `character_panel`, and the episode story waits for
at least each non-`voiceOnly` cast member's face, front and back panels (`story_sequence` refuses
until they exist and warns when `side` is missing).

## Starting subsequent episodes

Call `project_manage episode` with the workspace and topic slug before authoring a
new board. It creates `storyboard/`, `.work/`, `output/` and the immutable settings
snapshot, returning the `FORMAT`/`PRODUCTION` handoff. Copy those values into a new
board and apply model adapter mapping from model-settings.md. For a retry, reuse
the original topic. If setup reports `episode_exists`, inspect the reported
episode before continuing there. Keep takes inside that episode. Existing episode
resumes use their snapshot/board and explicit overrides; never copy new defaults
over them. Episode-only changes belong to that episode, not workspace settings.

The plugin's `hooks/hooks.json` supplies read-only SessionStart context in Claude
Code. It never chooses preferences, starts setup or prevents unrelated work.
Other hosts use this skill and the same CLI/MCP status call; setup does not rely
on a hook being available.

Optional `settings.languages` stores BCP-47 `speech`, `subtitles` and `review` defaults
when the user specifies them, for example `{speech:"vi",subtitles:["ko","en","zh-Hans","ja"],review:["vi","ko","en","zh-Hans","ja"]}`.
Episode handoffs include `LANGUAGES`, and a new episode board records `speech` as
`STORY.language`; older projects remain valid without it. Setup does not ask for a
language: without a saved `speech`, each new story is written in the channel's own
language, and for a channel that has none yet in the language of the user's request. Follow [story language](../storyboard/references/review-localization.md)
for authoring.
