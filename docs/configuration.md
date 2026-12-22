# Configuration and costs

The project settings file, `.social-flow/models.json`, records your channel, genre, languages, models, visual style, format, generated-video share and target accounts. Use `project-init` to set or change defaults. An episode keeps its own snapshot in `.work/model-settings.json`, so you can finish it after changing the defaults for future episodes. [Settings reference](../skills/project-init/references/settings.md)

## Choose the services you intend to use

Use `project_manage` with action `options` to see setup choices. Ask for `capability_status` in the running session to see the credentials and local installations the server detects. The available operations depend on the selected model, host, credentials and local software.

### Media choices

For the walkthrough, keep a supported video choice from setup, select the host image tool in Codex and set separate speech and music to `none`. For direct [Google Flow](shot-production.md#google-flow), request the browser workflow explicitly. The editor uses the chosen Google profile and credits. Google Cloud Veo uses a different connection.

| Task | Configuration |
| --- | --- |
| Episode speech | Set `models.speech` to `{"engine":"none"}`. Give the video model the exact words and delivery for dialogue, narration and inner thoughts. Keep location sound in the take. |
| Character sample | Supply `ELEVENLABS_API_KEY`. Use `tts_elevenlabs_voices` to cast and `character_voice_audition` to pin the first sample with `eleven_v4`. If unavailable, leave it pending. The sample guides timbre independently of episode speech. |
| Score | Use `models.music` with `{"engine":"ace"}` for new music or `{"engine":"none"}` to reuse music or leave a passage unscored. Connect ACE Music separately. Before writing lyrics, read its `get_skill` guide with `name` set to `lyrics`. [Cue selection](making-an-episode.md#score-the-edit) |
| Images | Codex can use the built-in image tool. Readable text requires verified GPT Image 2 (`gpt-image-2`). The [OpenAI adapter](blueprints/018-openai-images/implementation.md) uses `OPENAI_API_KEY` and a funded image context. Scoped features also use `OPENAI_PROJECT_ID` and edit chains use `OPENAI_ORG_ID`. For other available engines, check `image_catalog`. |
| Publishing | Keep credentials in the target channel's directory. Use `sns_account_check` before uploading. [Publishing](publishing.md) |

### Provider and runtime reference

Configure only the services you select. Recheck model availability with `video_catalog`, `image_catalog` or the selected gateway before a job. A detected key alone cannot confirm access, quota or balance.

| Service | Server settings |
| --- | --- |
| Meta Muse Video 2 | `META_MODEL_API_KEY` and optional `META_MODEL_BASE_URL` (default `https://api.meta.ai/v1`). [Supported operations](video-models.md#meta-muse-video-2) |
| Alibaba HappyWan & Kuaishou Kling 4.0 / 4.5 (fal.ai) | `FAL_KEY` and optional `FAL_QUEUE_BASE_URL` (`https://queue.fal.run`) / `FAL_REST_BASE_URL` (`https://rest.fal.ai`). [Blueprint](blueprints/011-hosted-video-muse-kling-wan/blueprint.md) |
| Gemini images and Omni video | `GEMINI_API_KEY` or `GOOGLE_API_KEY` |
| Vertex AI Veo | `GOOGLE_CLOUD_PROJECT` and Application Default Credentials. The server also reads `GOOGLE_APPLICATION_CREDENTIALS` or a short-lived `GOOGLE_OAUTH_ACCESS_TOKEN`. |
| Seedance, MiniMax and HeyGen | `ARK_API_KEY`, `MINIMAX_API_KEY` or `HEYGEN_API_KEY` for the respective provider. Check portrait rights before [Seedance registration](../skills/register-seedance-portrait/SKILL.md). |
| LTX | Hosted `LTX_API_KEY` or local `LTX_DESKTOP_API_KEY` and optional `LTX_DESKTOP_BASE_URL`. List downloaded models with `video_catalog` for `ltx-desktop-local`. |
| ASTRA GenAI | `ASTRA_GENAI_URL` and `ASTRA_GENAI_API_KEY`. Separate endpoints use matching `ASTRA_GENAI_IMAGE_*`, `ASTRA_GENAI_SPEECH_*` or `ASTRA_GENAI_DESKTOP_*` URL and API key pairs. Check the media type with `astra_genai_catalog`. |
| Local media | `MLX_SERVE_URL` and `MLX_SERVE_API_KEY` for MLX Serve. Check the [local LTX guide](mlx-ltx-2.5.md). Local image tools can use `MFLUX_ZIMAGE_BIN`, `IDEOGRAM46_PYTHON` and `IDEOGRAM46_MODEL_PATH`. |
| Recording and staging | `QWEN3_ASR_BIN` for local transcription and `BLENDER` for the Blender executable, such as `/Applications/Blender.app/Contents/MacOS/Blender`. [Recording workflow](../skills/ingest/SKILL.md) · [Camera staging](../skills/compose-blender/SKILL.md) |
| Research | `SERPAPI_API_KEY`, `NAVER_CLIENT_ID` with `NAVER_CLIENT_SECRET`, `DATA_GO_KR_API_KEY` or `YOUTUBE_API_KEY`, depending on the source |
| Stock and hosted files | `PEXELS_API_KEY` or `PIXABAY_API_KEY` for [stock searches](stock-media.md). Configure `MEDIA_UPLOAD_URL` and `MEDIA_UPLOAD_API_KEY` for your own media hosting endpoint when needed. |

See the [model selection guide](../skills/_shared/model-settings.md) and [video adapter reference](../skills/_shared/video-routing.md).

Higgsfield scenes require a linked workspace, `ASTRA_GENAI_API_KEY` and the remote gateway at `https://genai.astravision.co.kr`. Leave `ASTRA_GENAI_URL` unset to use that default or set it to that exact origin. For Seedance portrait registration, check `BYTEPLUS_ACCESS_KEY_ID`, `BYTEPLUS_SECRET_ACCESS_KEY` and `BYTEPLUS_PROJECT_NAME`. The legacy ASTRA video service uses `ASTRA_VIDEO` and `ASTRA_VIDEO_URL`. The chat gateway can use `ASTRA_GENAI_CHAT_URL` and `ASTRA_GENAI_CHAT_API_KEY`. For standalone local VoxCPM2 tools, see [interpreter and model settings](../server/src/local-voxcpm2.ts) for `VOXCPM2_PYTHON` and `VOXCPM2_MODEL_PATH`.

## Supply credentials to the server

A local server can inherit variables from its host. It also reads `~/.config/social-flow/.env`, or `.env` inside the directory named by `SNS_TOKEN_DIR`. A nonempty environment value takes precedence. Use a private editor to enter only the variables your selected providers require.

```sh
mkdir -p ~/.config/social-flow
chmod 700 ~/.config/social-flow
touch ~/.config/social-flow/.env
chmod 600 ~/.config/social-flow/.env
```

Use one `NAME=value` line per setting. For example, fill in only the services you use in the private file.

```text
ELEVENLABS_API_KEY=
META_MODEL_API_KEY=
FAL_KEY=
OPENAI_API_KEY=
```

Check which names your host forwards in [Codex](../codex.mcp.json) or [Claude Code](../.mcp.json). For keys outside that list, such as `MINIMAX_API_KEY` and `HEYGEN_API_KEY`, use the private file. Set `SNS_TOKEN_DIR` in the host environment if you move that file. The server needs the directory before reading its contents. The repository's older environment template includes retired providers. Use this chapter for current settings. New requests through legacy music adapters return `ace_music_required`.

Keep keys out of the project settings, storyboard, prompts and issue reports. After changing variables, reconnect the MCP server or start a fresh host session. Check the configuration from that session. For ASTRA, inspect the catalog for the media type you selected. A key in a terminal alone does not establish which endpoint a running host uses.

Platform credentials belong in `<SNS_TOKEN_DIR>/<channel>/`. The conventional file names are `threads_token`, `instagram_token`, `facebook_page_token`, `youtube-oauth-client.json` and `tiktok-oauth.json`. With a channel specified, the server reads only that directory. For legacy requests without a channel, the path overrides are `THREADS_TOKEN_FILE`, `INSTAGRAM_TOKEN_FILE`, `FACEBOOK_PAGE_TOKEN_FILE`, `YOUTUBE_OAUTH_FILE` and `TIKTOK_OAUTH_FILE`. [Account setup](../skills/publish/references/token-setup.md)

## Tool visibility

`SOCIAL_FLOW_TOOL_PROFILE` controls discovery. The default is `full`. Other profiles are `auto`, `managed_compat` and `managed`. Use `auto` to hide unavailable adapters and retired music generators. `managed` keeps the core, platform and video operations. `managed_compat` also advertises image adapters. Profiles only change discovery. An explicit enable can override a profile. Platform credential checks still apply. [Profile definitions](../server/src/tool-profiles.ts)

To disable calls, use `SOCIAL_FLOW_DISABLE_TOOLS` or put an array such as `["seedance_*"]` in `<SNS_TOKEN_DIR>/disabled-tools.json`. The server rereads this file for each request. For a restricted list, use `SOCIAL_FLOW_TOOLS`. Check `SOCIAL_FLOW_TOOL_FLAGS` and individual `SOCIAL_FLOW_TOOL_<NAME>` settings for explicit overrides. [Precedence rules](../server/src/tool-gate.ts)

## Budget an episode

The generated-video share counts **shots**. For example, `video_50` targets 50% to under 80% generated shots and `no_video` targets zero. The upper bound limits generation. The lower bound is a planning target. Still images, character auditions and music can each have their own provider costs. An episode with no generated video can still include these assets.

Set an optional `episodeBudgetUsd` at project setup. Review the estimate for the episode, including possible retries, before authorizing generation. For managed video, carry the approved ceiling into `PRODUCTION.videoAuthorization.maxUsd`. Direct Flow has separate per-request and total credit limits. After a run, inspect `output/video/cost-report.txt` and the saved generation receipts. The provider's billing record gives the final charge.

For assembly, install FFmpeg (including FFprobe), Python 3 and Google Chrome for headless capture. Install Blender for the directed storyboard preview. Local transcription and local image or video models have their own runtime requirements. [Requirements](../README.md#requirements) · [Local LTX runbook](mlx-ltx-2.5.md)
