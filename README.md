# Social Flow

Make short videos and long-form YouTube episodes with Claude Code or Codex. Social Flow keeps a channel's cast, locations and storyboards in a local folder. You can stop at a synopsis, inspect a shot before spending credits, or produce a finished video and review each post before publishing.

[User manual](https://ttalkkaklab.github.io/social-flow/) · [Install](#install) · [Update](docs/getting-started.md#update-an-existing-installation) · [First episode](#quickstart) · [Skills](#skills) · [MCP tools](#mcp-tools) · [Contributing](CONTRIBUTING.md)

[<img src="https://i.ytimg.com/vi/cO9SNY7vQRs/mqdefault.jpg" width="320" height="180" alt="Watch Mochi &amp; Bơ, episode 12 on YouTube">](https://www.youtube.com/shorts/cO9SNY7vQRs)

[Watch Mochi & Bơ, episode 12](https://www.youtube.com/shorts/cO9SNY7vQRs) · A Vietnamese short made with Social Flow. At a café across from the exam hall, Mochi is about to introduce her sister when Bơ asks to break up.

## Install

Use **Node.js 20 or newer** and one of the following hosts. The marketplace package includes the built MCP server. Start a fresh session in a folder you choose for your content.

**Claude Code**

```sh
claude plugin marketplace add ttalkkaklab/social-flow
claude plugin install social-flow@social-flow
mkdir -p ~/Videos/field-notes
cd ~/Videos/field-notes
claude
```

**Codex CLI**

```sh
codex plugin marketplace add ttalkkaklab/social-flow
codex plugin add social-flow@social-flow
mkdir -p ~/Videos/field-notes
cd ~/Videos/field-notes
codex
```

In either host, ask **“Use Social Flow's `project_manage` with action `options` and show the output formats.”** Expect `shorts-9x16` and `youtube-long-16x9`. This checks the server without a provider key, media generation or a publishing account. If only the skills appear, see [Troubleshooting](docs/troubleshooting.md).

<details>
<summary>Local checkout, desktop packages, Grok CLI and Buzz</summary>

To try a checkout, run `claude --plugin-dir /absolute/path/to/social-flow` from your content folder. The checkout ships with `server/dist/bundle.js`. Rebuild it after changing the TypeScript sources. [Development setup](CONTRIBUTING.md#getting-set-up)

| Host | What to load |
| --- | --- |
| Claude Desktop | In Cowork, add the marketplace `ttalkkaklab/social-flow` and install the plugin. For tools only, run `npx -y @anthropic-ai/mcpb pack . social-flow.mcpb` in the repository root and open the extension. [Extension manifest](manifest.json) |
| Local OpenAI plugin hosts | The [portable manifest](plugin.json) and [Codex manifest](.codex-plugin/plugin.json) require a local executor. Verify the MCP connection in the host you use. |
| Grok CLI | Review the source before running `grok plugin install https://github.com/ttalkkaklab/social-flow.git --trust`. [Manifest](.grok-plugin/plugin.json) |
| Buzz | Run `buzz pack validate /absolute/path/to/social-flow` and point the nest at that checkout. [Persona pack](.plugin/plugin.json) |

Episode authoring needs a host that can start fresh writer, director and prompt author sessions. A tools-only connection can still inspect existing work. [Authoring handoffs](skills/_shared/production-workflow.md#episode-authoring-handoffs)

</details>

## Quickstart

**Plan the whole episode, then make one story cycle at a time.** A cycle follows a character from a goal to a decision and its result. It can span several shots. For example, a potter wants to show the pattern on a cup. Tilting it fails to clear the glare, so the potter moves it into softer light. Now we can see the pattern.

Try these requests one at a time in Claude Code or Codex. Replace the potter and cup with your own idea, or let Social Flow suggest the subject.

**Set up once** in the folder you opened during [installation](#install).

> Set up this folder as a Social Flow project for the channel field-notes. Make English portrait explainers. Leave publishing accounts disconnected. Use native video speech and no new music. Ask me for the remaining choices and show the project status.

Wait for `ready`. Setup saves workspace defaults in `.social-flow/models.json` and the channel profile in `data/field-notes/profile.md`. You can change the defaults later without rewriting existing episodes.

### Plan your first episode

**1. Ask for three story ideas.**

> For field-notes, pitch three different stories about a potter and a cup for episode 1, window-light. Give me a short synopsis of each, including the ending. Stop there. No images or video yet.

**2. Pick a story and prepare the cast.** Replace “2” with your choice. Character images and voice samples may cost credits. Check the [requirements](#requirements) before continuing.

> I choose synopsis 2. Complete the character sheets for this episode, reusing any existing characters. Write the full story with actions and exact dialogue. List the locations and props. Ask before uploading files or spending credits.

**3. Review the episode outline and the first cycle.**

> Storyboard the whole episode. Give me a one-line summary of each cycle, then show me cycle 1 shot by shot. Include the acting, dialogue, camera work and what viewers should feel and learn. Stop before generating shot images.

### Make one cycle at a time

**4. Revise the shots and check the images.** Give specific feedback, such as “Let us see the glare before the potter moves the cup.” Once the [storyboard](#local-storyboards) looks right, ask for the pictures.

> Prepare any missing background and prop sheets for the approved storyboard. Generate shot images for this cycle only and show them in order. Check that the potter, cup and room match across shots. Hold off on video.

**5. Make the video once the images look right.**

> For this cycle only, show me the video prompts, spoken lines and cost. Wait for my approval. Then generate the approved shots with native audio and play them in order with sound.

**6. Choose which take to keep for each shot.** If there's another cycle, ask to see it.

> Show me the next cycle. Does its opening match the footage we just chose? Check the action, dialogue and prop positions. Show me the plan before generating anything.

Repeat **4–6** for each remaining cycle. Reuse the sheets and [check each transition](docs/making-an-episode.md#review-one-cycle-at-a-time). After the last cycle, ask for the finished video.

> Assemble the selected takes, check the edits and sound, and show me the finished episode for review. Do not publish it.

<details>
<summary>Claude Code slash commands for individual tasks</summary>

| In Claude Code | What to expect |
| --- | --- |
| `/social-flow:project-init init ~/Videos/field-notes` | Set up the selected folder once. Use `status` in place of `init` to see missing choices. |
| `/social-flow:story field-notes window-light — Draft a synopsis about the potter and stop.` | Read the opening and ending before expanding the story. |
| `/social-flow:story field-notes window-light — Expand the selected synopsis.` | A detailed story with actions, speakers and exact lines. |
| `/social-flow:storyboard field-notes window-light` | A shot plan, local Blender preview and [review page](#local-storyboards). Missing cast images may need spending approval. |
| `/social-flow:prompt field-notes window-light — Draft the video prompt for the first shot only.` | Review the camera, ordered references and sound before a render. |
| `/social-flow:produce field-notes window-light` | Build from the approved board. Check the proposed shots and costs before authorizing generation. |
| `/social-flow:publish field-notes window-light youtube` | After [account setup](docs/publishing.md), review the destination, media, copy and visibility. YouTube uploads start private. |

</details>

**Stop wherever you like.** To run planning and production together, request [autoproduce](skills/autoproduce/SKILL.md) with a complete project and explicit spending limits. Publishing needs its own authorization or an approved standing plan.

## How production works

| Task | What to check |
| --- | --- |
| [Direct a story cycle](docs/making-an-episode.md#direct-the-shots) | Follow a goal through an attempt, discovery, decision and consequence. Each shot records what viewers should feel and learn. Use that to judge framing, movement and focus. |
| [Continue a series](docs/making-an-episode.md#continue-a-series) | Ask what a character actually witnessed before writing a reaction. Preview changes against the chosen cut. Only an explicitly approved revision becomes shared history. |
| [Render a shot](docs/shot-production.md) | New boards keep one continuous camera run together for up to 14 seconds. Review its opening, ordered changes and exact spoken lines. Provider limits still apply. |
| [Use Google Flow](docs/shot-production.md#google-flow) | Register the entire episode cast except voice-only roles before any Flow shot work, even for an empty view. Check the location, props and credit quote. Resume by request ID. |
| [Choose a model](docs/shot-production.md#configured-video-models) | For an explicitly selected adapter such as Meta Muse Video 2, check supported operations and reference limits. Review the plan before execution and select a take after playback. |
| [Score the edit](docs/making-an-episode.md#score-the-edit) | Let one musical passage continue across cuts. Compare the selected ACE Music recording with the dry cut and check the timing against the finished edit. |
| [Deliver the episode](docs/publishing.md) | Play the subtitle-free master with sound. Review the cover at the platform crop and check the account. Publish to YouTube, TikTok, Instagram, Facebook Pages or Threads. |

### Local storyboards

Open `data/field-notes/episodes/window-light/storyboard/storyboard.html` with its sibling files in place. Follow the story cycles to their shots. Cite a shot ID and a line when requesting a correction. For example, ask “Have the potter pause before saying ‘Look at the rim.’ Show the affected shot and cost before rendering.” A new or revised spoken line needs a new video take with native audio.

The episode keeps its model snapshot in `.work/model-settings.json`. Find the master at `output/video/video.mp4`, the build and cost reports beside it, and publishing receipts in `output/publish-log.md`. See [the file map](docs/making-an-episode.md#find-the-files) and [offline channel library](skills/channel/references/local-review-design.md).

<details>
<summary>Camera, sound and cover references</summary>

- Use the [camera techniques](skills/storyboard/references/film-techniques.md) and [shot boundaries](skills/storyboard/references/shot-boundaries.md) to decide whether a change needs a cut. [Prop continuity](skills/storyboard/references/prop-continuity.md) tracks who carries an item from one shot to the next.
- See [Muse prompt examples](skills/generate-cut-videos/references/prompt-muse.md) for binding speakers to reference slots. The [retired voice conversion workflow](skills/produce/references/voice-lock.md) explains how to handle older recordings.
- For a diagram or label, use a separate [motion graphic](skills/storyboard/references/motion-graphics.md). Keep marks and captions off moving video. The cover renderer uses a separate [HTML template](skills/generate-cover/references/cover-template.html) and [font data](skills/generate-cover/references/cover-font-data.js).

</details>

## Requirements

| Stage | What you need |
| --- | --- |
| Setup and planning | Node.js 20+, a local host and the bundled server. Use a host with fresh subagents for episode writing, direction and prompts. |
| Directed board and assembly | Blender for the storyboard animatic. FFmpeg with FFprobe, Python 3 and Chrome for the video build and headless capture. [3D staging](skills/compose-blender/SKILL.md) |
| Browser tasks | Ego Lite on macOS for Google Flow, browser-assisted account setup and TikTok cover verification. Sign in and check the daily image quota or video credit quote. [Nano Banana starts in Flow](skills/_shared/image-routing.md#gemini-images). A paid API fallback needs a separate quote and explicit consent. |
| Media and publishing | Access to the selected services and the intended channel. Use `capability_status` in the running session and verify the relevant model catalog or account before spending or uploading. |

### Environment variables & credentials

Keep keys outside the content folder. Set them in the server environment or the private file `~/.config/social-flow/.env` (under `SNS_TOKEN_DIR` if set). Reconnect after changes. The [configuration guide](docs/configuration.md) covers provider keys, local tools, tool visibility and budgets. Setup choices and spending ceilings confer no permission to spend.

## Skills

The plugin ships 42 skills. The links open the instructions and accepted arguments for each one.

| Task | Skills |
| --- | --- |
| Workspace and channel | [project-init](skills/project-init/SKILL.md) · [channel](skills/channel/SKILL.md) · [branding](skills/branding/SKILL.md) · [intro](skills/intro/SKILL.md) · [platform-guide](skills/platform-guide/SKILL.md) |
| Source material | [topic-scout](skills/topic-scout/SKILL.md) · [datago](skills/datago/SKILL.md) · [ingest](skills/ingest/SKILL.md) |
| Writing and direction | [story](skills/story/SKILL.md) · [story-intensity](skills/story-intensity/SKILL.md) · [story-catharsis](skills/story-catharsis/SKILL.md) · [story-emotion](skills/story-emotion/SKILL.md) · [storyboard](skills/storyboard/SKILL.md) · [compose-blender](skills/compose-blender/SKILL.md) · [prompt](skills/prompt/SKILL.md) · [glossary](skills/glossary/SKILL.md) · [novel](skills/novel/SKILL.md) |
| Production | [generate-cut-images](skills/generate-cut-images/SKILL.md) · [generate-cut-videos](skills/generate-cut-videos/SKILL.md) · [generate-cover](skills/generate-cover/SKILL.md) · [produce](skills/produce/SKILL.md) · [autoproduce](skills/autoproduce/SKILL.md) · [edit-speech](skills/edit-speech/SKILL.md) · [upscale-video](skills/upscale-video/SKILL.md) · [register-seedance-portrait](skills/register-seedance-portrait/SKILL.md) |
| Review | [inspect-content](skills/inspect-content/SKILL.md) · [review-context](skills/review-context/SKILL.md) · [review-camera](skills/review-camera/SKILL.md) · [review-composition](skills/review-composition/SKILL.md) · [review-cut-images](skills/review-cut-images/SKILL.md) · [review-cut-videos](skills/review-cut-videos/SKILL.md) |
| Accounts and delivery | [setup-youtube](skills/setup-youtube/SKILL.md) · [setup-tiktok](skills/setup-tiktok/SKILL.md) · [setup-instagram](skills/setup-instagram/SKILL.md) · [setup-threads](skills/setup-threads/SKILL.md) · [publish](skills/publish/SKILL.md) · [publish-novel](skills/publish-novel/SKILL.md) · [live-character](skills/live-character/SKILL.md) |
| Performance and growth | [review-recent](skills/review-recent/SKILL.md) · [grow-youtube](skills/grow-youtube/SKILL.md) · [grow-instagram](skills/grow-instagram/SKILL.md) · [grow-threads](skills/grow-threads/SKILL.md) |

<a id="mcp-tools"></a>

## MCP tool surface

On a new workspace, the setup skill calls `project_manage` with `select` before `init`. The bundled Model Context Protocol server defines **229 tools**. The host's `tools/list` response reflects available platform credentials, the tool profile and disabled tools. A listed adapter can still need credentials or refuse a request under the current production rules. Use `SOCIAL_FLOW_TOOL_PROFILE` to adjust discovery. See [tool contracts](docs/tool-contracts.md), [definitions](server/src/tools.ts) and [handlers](server/src/handlers.ts).

<details>
<summary>All tool names by task</summary>

| Task | MCP names |
| --- | --- |
| Project and availability | `project_manage` · `capability_status` · `production_workflow` · `host_review` · `astra_genai_catalog` · `astra_genai_jobs` |
| Topics and search | `youtube_topic_scout` · `sns_issue_scout` · `serp_web_search` · `serp_news_search` · `serp_naver_search` · `serp_image_search` · `stock_search` · `serp_trending_now` · `naver_search` |
| Public data | `datago_search` · `datago_detail` · `datago_file_download` · `datago_file_fetch` · `datago_api_call` |
| Cast and locations | `character_manage` · `character_panel` · `character_proportion` · `character_voice_audition` · `location_manage` |
| Series memory | `character_memory_read` · `character_memory_preview` · `character_memory_stage` · `character_memory_accept` |
| Story and opening | `story_read` · `story_write` · `story_intensity_plan` · `story_catharsis_plan` · `story_emotion_plan` · `story_cliche` · `scenario_check` · `story_opening_review` · `glossary_read` |
| Novel compilation and release | `novel_source_collect` · `novel_manage` · `novel_chapter_write` · `novel_check` · `novel_package` · `novel_release` |
| Storyboard | `storyboard_sequence` · `storyboard_scene` · `storyboard_shot` · `storyboard_read` · `storyboard_apply` · `storyboard_check` · `story_sequence` · `story_scene` · `story_shot` |
| Shot direction | `shot_composition_preview` · `shot_characters` · `shot_dialogue` · `shot_icons` · `shot_image` · `shot_prompt` · `composition_check` · `scene_camera_review` · `prompt_read` · `prompt_write` |
| Blender and 3D | `mlx_3d_generate` · `blender_scene_read` · `blender_scene_build` · `blender_camera_set` · `blender_object_animate` · `blender_pose_key` · `blender_motion_import` · `blender_render_previz` |
| Image requests | `episode_cover` · `image_catalog` · `image_plan` · `image_execute` · `image_status` · `gpt_image_text2img` · `gpt_image_img2img` · `image_local_generate` · `ideogram_local_generate` · `ideogram_local_edit` · `mlx_image_generate` · `mlx_image_edit` · `gemini_image_text2img` · `gemini_image_img2img` |
| Google Flow | `flow_prepare` · `flow_session` |
| Video planning and selection | `video_catalog` · `video_group_preview` · `video_group_apply` · `video_plan` · `video_approve` · `video_execute` · `video_status` · `video_upscale_catalog` · `video_upscale_start` · `video_upscale_job` |
| GenAI image and video | `astra_genai_image_generate` · `astra_genai_image_edit` · `astra_genai_text2video` · `astra_genai_img2video` · `astra_genai_audio2video` · `astra_genai_text2img` · `astra_genai_edit` · `astra_genai_msr` · `astra_genai_scene` · `astra_genai_h3_upscale` · `astra_genai_video_status` |
| Desktop and hosted LTX | `astra_genai_desktop_text2video` · `astra_genai_desktop_img2video` · `astra_genai_desktop_audio2video` · `astra_genai_desktop_extend` · `astra_genai_desktop_retake` · `astra_genai_desktop_keyframes` · `astra_genai_desktop_status` · `ltx_desktop_text2video` · `ltx_desktop_img2video` · `ltx_desktop_audio2video` · `ltx_api_img2video` · `ltx_api_audio2video` |
| Local video and Higgsfield | `ltx_video_generate` · `mlx_video_generate` · `fasth3_omni_reference` · `higgsfield_scene` |
| Gemini and Veo | `gemini_omni_text2video` · `gemini_omni_img2video` · `gemini_omni_reference` · `gemini_omni_extend` · `veo_text2video` · `veo_img2video` · `veo_reference` · `veo_extend` |
| Meta Muse | `muse_text2video` · `muse_img2video` · `muse_reference` · `muse_audio2video` · `muse_extend` |
| Alibaba HappyWan (fal.ai) | `wan_text2video` · `wan_img2video` · `wan_reference` · `wan_edit` · `wan_extend` |
| Kuaishou Kling 4.0 / 4.5 (fal.ai) | `kling_text2video` · `kling_img2video` · `kling_reference` · `kling_draft_upgrade` · `kling_voice_register` |
| Seedance, MiniMax and HeyGen | `modelark_portrait_register` · `seedance_text2video` · `seedance_img2video` · `seedance_reference` · `minimax_img2video` · `minimax_reference` · `heygen_img2video` · `heygen_reference` |
| Legacy ASTRA video | `astra_text2video` · `astra_img2video` · `astra_keyframe_video` · `astra_audio2video` · `astra_ic_lora` · `astra_video_upscale` · `astra_video_retake` · `astra_video_capabilities` · `astra_video_list_uploads` · `astra_video_delete_upload` |
| Speech, acting and transcription | `speech_manage` · `acting_review` · `tts_catalog` · `tts_plan` · `tts_execute` · `tts_status` · `tts_route` · `tts_review_acting` · `tts_review_final` · `stt_local_transcribe` |
| Voice and sound adapters | `tts_local_voxcpm2` · `tts_astra_genai` · `tts_elevenlabs_dictionary` · `tts_generate_checked` · `tts_generate` · `tts_gemini_38` · `tts_multi_speaker` · `tts_voice_design` · `tts_list_voices` · `tts_elevenlabs_generate` · `tts_elevenlabs_dialogue` · `tts_elevenlabs_voices` · `sfx_elevenlabs_generate` |
| Music direction and status | `story_music` · `music_catalog` · `music_plan` · `music_execute` · `music_status` · `music_list_options` |
| Historical music adapters and utilities | `music_generate_clip` · `music_generate` · `music_generate_advanced` · `mlx_music_generate` · `suno_generate` · `suno_generate_sound` · `suno_generate_lyrics` · `suno_credits` · `music_stable_audio_generate` · `music_generate_song` · `music_elevenlabs_generate` |
| Accounts, feedback and comments | `sns_account_check` · `content_feedback` · `sns_comment_inbox` · `sns_comment_reply` · `sns_comment_moderate` |
| YouTube and TikTok | `youtube_publish` · `youtube_update` · `youtube_insights` · `tiktok_auth` · `tiktok_creator_info` · `tiktok_upload` · `tiktok_publish` · `tiktok_status` · `tiktok_videos` |
| Instagram, Facebook and Threads | `instagram_publish` · `instagram_insights` · `facebook_captions` · `facebook_publish` · `facebook_comment` · `threads_draft_create` · `threads_review_submit` · `threads_publish` · `threads_insights` · `threads_search` |

</details>

## Repository layout

| Path | Contents |
| --- | --- |
| [skills/](skills) | Workflows, reference material, templates and local helpers |
| [agents/](agents) | Three episode authors and five reviewers |
| [server/](server) | MCP source, tests and the committed self-contained bundle |
| [docs/](docs/README.md) | User manual, [video call reference](docs/video-models.md), research and design guides |
| [data/](data/README.md) | Local channel layout. Keep your content and credentials out of Git. |

## Intended use

Operate accounts you control. Verify rights to references, factual claims, platform-specific copy and required disclosures before uploading. Keep episode identifiers internal. Check the published post and its visibility before retrying an interrupted upload. [Publishing guide](docs/publishing.md) · [Security policy](SECURITY.md)

## Contributors

Built by Zeans at [Ttalkkak Lab](https://github.com/ttalkkaklab). [Choose a first issue](https://github.com/ttalkkaklab/social-flow/contribute) or follow the [contributing guide](CONTRIBUTING.md) to run the checks and send a pull request to `dev`. [CI](https://github.com/ttalkkaklab/social-flow/actions/workflows/check.yml)

<a href="https://github.com/ttalkkaklab/social-flow/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ttalkkaklab/social-flow" alt="Contributors" />
</a>

## License

[Apache License 2.0](LICENSE). Copyright 2026 Zeans.
