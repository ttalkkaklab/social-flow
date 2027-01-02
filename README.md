# Social Flow

Social Flow is a Claude Code and Codex plugin for making a channel's short videos and long-form YouTube episodes. It writes the story, directs it shot by shot, generates images, video and music with the models you choose, assembles a subtitle-free master and prepares the post for each platform. The channel's cast, locations, storyboards and selected takes stay in a local folder.

You make an episode by talking. Say what you want in your own words, watch a rough preview of the whole episode, change what bothers you, and only then pay for video.

![Three pictures of the same shot. Red and blue mannequins hold hands beside a grey cone tree, then a young couple stands in the same place in a finished image, then the couple walks and talks in the video.](docs/assets/readme/one-shot.jpg)

*One shot from a published episode. From left to right: the Blender preview, the shot image and a frame of the finished video.*

Paid generation waits for you to approve the plan and its cost. Publishing needs your approval for each post or an approved standing plan.

[User manual](https://ttalkkaklab.github.io/social-flow/) · [Install](#install) · [Update](#update) · [First episode](#first-episode) · [Skills](#skills) · [MCP tools](#mcp-tools) · [Contributing](CONTRIBUTING.md)

> **Story cycles and sequences are now one unit.** As of 0.136.12, use **sequence** for both story planning and storyboard review. Follow **Episode → Sequence → Scene → Shot**. On a new board, try “Show me sequence 1, shot by shot.” [Working with an older board?](docs/making-an-episode.md#from-story-cycles-to-sequences) You can open it without converting it.

## What it does

| Stage | What you get |
| --- | --- |
| Story | Synopses to choose from, then a detailed story with actions and exact dialogue. Character sheets, voices and series memory carry over to later episodes. |
| Storyboard | A sequence-by-sequence view of the episode, with scenes and shots in playback order. Each shot records its acting, dialogue, camera work and what viewers should feel and learn. You review it on a local HTML page. |
| Staging & preview | Blender staging contact sheets (`clips:"none"`) pin every shot's camera and blocking before paid images. Optional per-shot or full-board Blender previz movies (with subtitles) run concurrently on request. |
| Real look | Pictures of the outfits, props and places as they will appear in the episode. |
| Shot images & pre-video preview | Finished shot images (opening and key pose frames), followed by a zero-cost temporary preview video (`video_preview`) assembled from those shot images alone with subtitles in your language. Watching the image-only preview before paying for video generation catches framing, pacing and dialogue issues early and avoids wasted video takes. |
| Shots (video) | Video takes generated after you approve (or explicitly skip) the pre-video preview, using the video model saved in the project — such as Veo, Meta Muse Video 2, Kling, HappyWan or Seedance — with native audio where the model supports it. Google Flow runs as a separate browser workflow. A continuous camera run stays in one shot of up to 14 seconds. |
| Edit | The selected takes, assembled into a subtitle-free master with a Google Lyria score. Explanations go on separate HTML slides, never over moving video. |
| Delivery | Covers and copy for YouTube, TikTok, Instagram, Facebook Pages and Threads, then performance reports and comment replies. |

## Install

Use **Node.js 20 or newer** with Claude Code or Codex. The marketplace package includes the built MCP server. Start each session in a folder you choose for your content.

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

To check the connection, ask **“Use Social Flow's `project_manage` with action `options` and show the output formats.”** Expect `shorts-9x16` and `youtube-long-16x9`. The check needs no provider key or account. If only the skills appear, see [Troubleshooting](docs/troubleshooting.md).

<details>
<summary>Local checkout and other hosts</summary>

To try a checkout, run `claude --plugin-dir /absolute/path/to/social-flow` from your content folder. The checkout ships with `server/dist/bundle.js`. Rebuild it after changing the TypeScript sources. [Development setup](CONTRIBUTING.md#getting-set-up)

| Host | What to load |
| --- | --- |
| Claude Desktop | In Cowork, add the marketplace `ttalkkaklab/social-flow` and install the plugin. For tools only, run `npx -y @anthropic-ai/mcpb pack . social-flow.mcpb` in the repository root and open the extension. [Extension manifest](manifest.json) |
| Local OpenAI plugin hosts | The [portable manifest](plugin.json) and [Codex manifest](.codex-plugin/plugin.json) require a local executor. Verify the MCP connection in the host you use. |
| Grok CLI | Review the source before running `grok plugin install https://github.com/ttalkkaklab/social-flow.git --trust`. [Manifest](.grok-plugin/plugin.json) |
| Buzz | Run `buzz pack validate /absolute/path/to/social-flow` and point the nest at that checkout. [Persona pack](.plugin/plugin.json) |

Writing, directing and prompt drafting need a host that can start fresh subagents. A tools-only connection can still inspect existing work. [Authoring handoffs](skills/_shared/production-workflow.md#episode-authoring-handoffs)

</details>

## Update

Claude Code and Codex both use this GitHub repository as their marketplace. Releases come from `main`. Your channels and episodes stay in your content folder.

**Claude Code** · Open `/plugin` → **Marketplaces** → **social-flow** and enable **Auto-update**. Claude Code leaves it off by default for this marketplace. To update now, run both commands in your terminal.

```sh
claude plugin marketplace update social-flow
claude plugin update social-flow@social-flow
```

**Codex CLI** · Refresh the marketplace and install the current release.

```sh
codex plugin marketplace upgrade social-flow
codex plugin add social-flow@social-flow
```

Restart the CLI in your content folder and repeat the connection check above. [Check an existing installation](docs/getting-started.md#update-an-existing-installation)

## First episode

You don't need any commands. Open Claude Code or Codex in your content folder and send these messages one at a time. Mention Social Flow in the first one so the assistant picks this plugin. Swap in your own characters and story.

The pictures come from a published Vietnamese episode in which a young man secretly works as Santa. Its text is translated into English here. The messages are examples to adapt.

### Set up the channel

You do this once per channel.

1. **Start.**
   > Use Social Flow to set up this folder as a channel for short romantic comedies in English, in portrait format. Ask me about anything you need, one question at a time.
2. **Describe your characters.** You get a sheet for each one that keeps the face and build the same when the outfit changes. The pictures may cost credits, so ask for the price first.
   > The leads are Mochi and Bơ, a couple, both 19. She is quick and playful. He is shy and hides things badly. Tell me the cost before you make any pictures.

### Write the story

3. **Ask for ideas.**
   > Give me three short ideas for a Christmas episode. Don't write any of them out yet.
4. **Pick one and get the outline.**
   > I like the second one. Write the outline, including the ending. Stop there.
5. **Say what doesn't work.**
   > I don't see why she forgives him so fast. Keep the ending and fix that.
6. **Get the full story.**
   > Good. Now write the whole story with every action and line of dialogue. Stop at the story.

![The Story tab of the review page. Five short answers cover what the lead lacks, wants, runs into, chooses and how things change.](docs/assets/readme/story.jpg)

*The story on the local review page.*

### Watch a preview and change it

7. **Ask for the preview.** It uses no paid video.
   > Plan the shots and show me the whole episode as a Blender preview with English subtitles. Don't make any real video yet.
8. **Give notes by shot number.** The number is in the band under the picture.
   > In s0005 the joke goes by too fast. Hold on his face a little longer. In s0003 I can't tell it's the same earring he wore that afternoon.

![Four frames of the Blender preview with mannequins on a grey set. A band under each frame shows the shot number and either the speaker and line or what happens in the shot.](docs/assets/readme/preview-film.jpg)

*Four shots in the Blender preview. A shot without dialogue describes what happens in it.*

Repeat step 8 until the story works. Changes are cheapest here.

### Make the video

9. **See how it will really look.**
   > The preview works. Now show me the real outfits, props and places. Tell me the cost first.
10. **Generate shot images and watch the pre-video preview first.** Before paying for any video model calls, Social Flow generates the shot images and asks whether to assemble a temporary preview video from those shot images alone with subtitles in your language (`video_preview`). Because this step renders locally at zero video-generation cost, you can verify cut rhythm, framing, outfits and dialogue — and revise any image or line cheaply — before spending credits on video generation.
    > I like the look. Generate the shot images for sequence 1 and show me the temporary image-and-subtitle preview before making any video.
11. **Approve and generate video within a limit.** Once the temporary image preview looks right, approve it (or skip directly to video when you prefer) and set your spending cap.
    > The temporary preview works. Approve it and generate the video takes. Stop and ask me if the total would go over $20.

    For a longer episode, [make one sequence at a time](docs/making-an-episode.md#review-one-sequence-at-a-time) and check each before the next.
12. **Put it together.**
    > Join everything into the finished episode. Don't publish it.

![The same four shots in the finished episode. Santa gives two children presents, wipes his face beside the tree, is offered iced tea and hands over a gift bag.](docs/assets/readme/published-episode.jpg)

*The same four shots in the published episode.*

### Three habits that help

- **Say where to stop.** “Only the outline” or “stop at the preview” keeps the work in your hands. “Make a short end to end” asks for the whole production in one run.
- **Ask for the price first.** Do it before any pictures or video. In Google Flow, set your limit in credits.
- **Describe what you felt.** “This part drags” or “I don't know why she's crying” is enough. You don't have to know the fix.

To pick up the next day, say what you already approved. The files are saved, but your yes to the preview and the look is not.

> Let's continue the Christmas episode. I already approved the preview. Where are we, and what comes next?

[Making an episode](docs/making-an-episode.md) explains what to check at each step and [where the files go](docs/making-an-episode.md#find-the-files). If you prefer commands, each step also has one in Claude Code, such as `/social-flow:storyboard`. To plan and produce in one unattended run, give [autoproduce](skills/autoproduce/SKILL.md) a complete project and your spending authorization with its limits.

## Requirements

| Stage | What you need |
| --- | --- |
| Every session | Node.js 20+ and Claude Code or Codex. Writing, directing and prompt drafting need a host that can start fresh subagents. |
| Preview and assembly | Blender for the sets, props and preview film. FFmpeg with FFprobe, Python 3 and Google Chrome to build the video. [3D staging](skills/compose-blender/SKILL.md) |
| Browser tasks | Ego Lite on macOS for Google Flow, browser-assisted account setup and TikTok cover checks. [Nano Banana starts in Flow](skills/_shared/image-routing.md#gemini-images), and a paid API fallback needs its own quote and consent. |
| Media and publishing | Access to the services and accounts you select. Run `capability_status` in the session and check the model catalog or account before spending or uploading. |

Keep API keys outside the content folder. Set them in the server environment or in `~/.config/social-flow/.env` (under `SNS_TOKEN_DIR` if set), then reconnect. Saved settings and budget ceilings are never permission to spend. [Configuration and costs](docs/configuration.md)

## Skills

The plugin ships 46 skills. The links open the instructions and accepted arguments for each one.

| Task | Skills |
| --- | --- |
| Workspace and channel | [project-init](skills/project-init/SKILL.md) · [channel](skills/channel/SKILL.md) · [branding](skills/branding/SKILL.md) · [intro](skills/intro/SKILL.md) · [platform-guide](skills/platform-guide/SKILL.md) |
| Source material | [topic-scout](skills/topic-scout/SKILL.md) · [datago](skills/datago/SKILL.md) · [ingest](skills/ingest/SKILL.md) |
| Writing and direction | [story](skills/story/SKILL.md) · [story-intensity](skills/story-intensity/SKILL.md) · [story-catharsis](skills/story-catharsis/SKILL.md) · [story-emotion](skills/story-emotion/SKILL.md) · [story-humor](skills/story-humor/SKILL.md) · [story-commerce](skills/story-commerce/SKILL.md) · [storyboard](skills/storyboard/SKILL.md) · [compose-blender](skills/compose-blender/SKILL.md) · [prompt](skills/prompt/SKILL.md) · [glossary](skills/glossary/SKILL.md) · [novel](skills/novel/SKILL.md) |
| Production | [generate-cut-images](skills/generate-cut-images/SKILL.md) · [generate-cut-videos](skills/generate-cut-videos/SKILL.md) · [join-cut-videos](skills/join-cut-videos/SKILL.md) · [score-music](skills/score-music/SKILL.md) · [generate-cover](skills/generate-cover/SKILL.md) · [produce](skills/produce/SKILL.md) · [autoproduce](skills/autoproduce/SKILL.md) · [edit-speech](skills/edit-speech/SKILL.md) · [upscale-video](skills/upscale-video/SKILL.md) · [register-seedance-portrait](skills/register-seedance-portrait/SKILL.md) |
| Review | [inspect-content](skills/inspect-content/SKILL.md) · [review-context](skills/review-context/SKILL.md) · [review-camera](skills/review-camera/SKILL.md) · [review-composition](skills/review-composition/SKILL.md) · [review-cut-images](skills/review-cut-images/SKILL.md) · [review-cut-videos](skills/review-cut-videos/SKILL.md) |
| Accounts and delivery | [setup-youtube](skills/setup-youtube/SKILL.md) · [setup-tiktok](skills/setup-tiktok/SKILL.md) · [setup-instagram](skills/setup-instagram/SKILL.md) · [setup-threads](skills/setup-threads/SKILL.md) · [publish](skills/publish/SKILL.md) · [publish-novel](skills/publish-novel/SKILL.md) · [live-character](skills/live-character/SKILL.md) |
| Performance and growth | [review-recent](skills/review-recent/SKILL.md) · [grow-youtube](skills/grow-youtube/SKILL.md) · [grow-instagram](skills/grow-instagram/SKILL.md) · [grow-threads](skills/grow-threads/SKILL.md) |

<details>
<summary>Camera, sound and cover references</summary>

- [Camera techniques](skills/storyboard/references/film-techniques.md), [shot boundaries](skills/storyboard/references/shot-boundaries.md) and [prop continuity](skills/storyboard/references/prop-continuity.md) for deciding where a cut goes and who carries an item.
- [Muse Video 2](skills/generate-cut-videos/references/prompt-muse.md) supports the Meta API and Higgsfield. For [Higgsfield storyboard plans](skills/_shared/video-routing.md#higgsfield-storyboard-scenes), select `{"engine":"higgsfield","model":"muse_video_2_0","resolution":"720p"}`. Inspect the credit quote before approving a take.
- [Motion graphics](skills/storyboard/references/motion-graphics.md) for diagrams and labels, which stay off moving video. Covers use their own [HTML template](skills/generate-cover/references/cover-template.html) and [font data](skills/generate-cover/references/cover-font-data.js).

</details>

<a id="mcp-tools"></a>

## MCP tool surface

The bundled Model Context Protocol server defines **242 tools**. The host's `tools/list` response reflects available platform credentials, the tool profile and disabled tools. A listed adapter can still need credentials or refuse a request under the current production rules. Use `SOCIAL_FLOW_TOOL_PROFILE` to adjust discovery. See [tool contracts](docs/tool-contracts.md), [definitions](server/src/tools.ts) and [handlers](server/src/handlers.ts).

<details>
<summary>All tool names by task</summary>

| Task | MCP names |
| --- | --- |
| Project and availability | `project_manage` · `capability_status` · `production_workflow` · `host_review` · `astra_genai_catalog` · `astra_genai_jobs` |
| Topics and search | `youtube_topic_scout` · `sns_issue_scout` · `serp_web_search` · `serp_news_search` · `serp_naver_search` · `serp_image_search` · `stock_search` · `serp_trending_now` · `naver_search` |
| Public data | `datago_search` · `datago_detail` · `datago_file_download` · `datago_file_fetch` · `datago_api_call` |
| Cast and locations | `character_manage` · `character_panel` · `character_proportion` · `commerce_parity` · `character_voice_audition` · `location_manage` |
| Series memory | `character_memory_read` · `character_memory_preview` · `character_memory_stage` · `character_memory_accept` |
| Story and opening | `story_read` · `story_write` · `story_return_review` · `story_intensity_plan` · `story_catharsis_plan` · `story_emotion_plan` · `story_cliche` · `scenario_check` · `story_opening_review` · `glossary_read` |
| Novel compilation and release | `novel_source_collect` · `novel_manage` · `novel_chapter_write` · `novel_check` · `novel_package` · `novel_release` |
| Storyboard | `storyboard_sequence` · `storyboard_scene` · `storyboard_shot` · `storyboard_read` · `storyboard_apply` · `storyboard_check` · `story_sequence` · `story_scene` · `story_shot` |
| Shot direction | `action_resolve` · `action_rehearse` · `shot_composition_preview` · `shot_characters` · `shot_dialogue` · `shot_icons` · `shot_image` · `shot_prompt` · `composition_check` · `scene_camera_review` · `prompt_read` · `prompt_write` |
| Blender and 3D | `mlx_3d_generate` · `blender_scene_read` · `blender_scene_build` · `blender_camera_set` · `blender_object_animate` · `blender_pose_key` · `blender_motion_import` · `blender_render_previz` |
| Image requests | [`episode_packaging`](skills/generate-cover/references/title-pairs.md) · `episode_cover` · `image_catalog` · `image_plan` · `image_execute` · `image_status` · [`image_access` · `image_files` · `image_batch`](skills/_shared/openai-images.md) · `gpt_image_text2img` · `gpt_image_img2img` · `image_local_generate` · `ideogram_local_generate` · `ideogram_local_edit` · `mlx_image_generate` · `mlx_image_edit` · `gemini_image_text2img` · `gemini_image_img2img` |
| Google Flow | `flow_prepare` · `flow_session` |
| Video planning and selection | `video_catalog` · `video_preview` · `video_group_preview` · `video_group_apply` · `video_plan` · `video_approve` · `video_execute` · `video_status` · `video_upscale_catalog` · `video_upscale_start` · `video_upscale_job` |
| GenAI image and video | `astra_genai_image_generate` · `astra_genai_image_edit` · `astra_genai_text2video` · `astra_genai_img2video` · `astra_genai_audio2video` · `astra_genai_text2img` · `astra_genai_edit` · `astra_genai_msr` · `astra_genai_scene` · `astra_genai_h3_upscale` · `astra_genai_video_status` |
| Desktop and hosted LTX | `astra_genai_desktop_text2video` · `astra_genai_desktop_img2video` · `astra_genai_desktop_audio2video` · `astra_genai_desktop_extend` · `astra_genai_desktop_retake` · `astra_genai_desktop_keyframes` · `astra_genai_desktop_status` · `ltx_desktop_text2video` · `ltx_desktop_img2video` · `ltx_desktop_audio2video` · `ltx_api_img2video` · `ltx_api_audio2video` |
| Local video and Higgsfield | `ltx_video_generate` · `mlx_video_generate` · `fasth3_text2video` · `fasth3_img2video` · `fasth3_omni_reference` · `fasth3_extend` · `higgsfield_scene` |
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
| [agents/](agents) | Four authors (episode writer, director, prompt author and novel author) and five reviewers |
| [server/](server) | MCP source, tests and the committed self-contained bundle |
| [docs/](docs/README.md) | User manual, [video model reference](docs/video-models.md) and owner directives |
| [data/](data/README.md) | Local channel layout. Keep your content and credentials out of Git. |

## Intended use

Operate accounts you control. Before uploading, verify your rights to references, factual claims and required disclosures. Keep episode numbers out of public titles and copy. If an upload is interrupted, check the published post and its visibility before retrying. [Publishing guide](docs/publishing.md) · [Security policy](SECURITY.md)

## Contributors

Built by Zeans at [Ttalkkak Lab](https://github.com/ttalkkaklab). [Choose a first issue](https://github.com/ttalkkaklab/social-flow/contribute) or follow the [contributing guide](CONTRIBUTING.md) to run the checks and send a pull request to `dev`. [CI](https://github.com/ttalkkaklab/social-flow/actions/workflows/check.yml)

<a href="https://github.com/ttalkkaklab/social-flow/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ttalkkaklab/social-flow" alt="Contributors" />
</a>

## License

[Apache License 2.0](LICENSE). Copyright 2026 Zeans.
