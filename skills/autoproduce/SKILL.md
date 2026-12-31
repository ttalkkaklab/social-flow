---
name: autoproduce
description: >
  Builds or improves an episode in the story-first production order. Use when the
  user asks to "이 주제로 영상 하나 만들어", "자동으로 쇼츠 만들어", "make a short end to end",
  "기존 스토리보드 개선", or an authorized growth loop refills its queue. Develops complete causal scenes,
  plans shots and content-led timing, then produces the media within saved choices and
  spending limits. Storyboard delivers the plan and its Blender preview; produce builds an existing approved board.
argument-hint: "[episode-or-storyboard-path | channel topic]"
allowed-tools: ["mcp__social-flow__story_return_review", "mcp__plugin_social-flow_social-flow__story_return_review", "mcp__social-flow__episode_packaging", "mcp__plugin_social-flow_social-flow__episode_packaging", "mcp__social-flow__character_memory_read", "mcp__plugin_social-flow_social-flow__character_memory_read", "mcp__social-flow__character_memory_preview", "mcp__plugin_social-flow_social-flow__character_memory_preview", "mcp__social-flow__character_memory_stage", "mcp__plugin_social-flow_social-flow__character_memory_stage", "mcp__social-flow__character_memory_accept", "mcp__plugin_social-flow_social-flow__character_memory_accept", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage", "mcp__social-flow__story_read", "mcp__plugin_social-flow_social-flow__story_read", "mcp__social-flow__story_write", "mcp__plugin_social-flow_social-flow__story_write", "mcp__social-flow__storyboard_sequence", "mcp__plugin_social-flow_social-flow__storyboard_sequence", "mcp__social-flow__storyboard_scene", "mcp__plugin_social-flow_social-flow__storyboard_scene", "mcp__social-flow__storyboard_shot", "mcp__plugin_social-flow_social-flow__storyboard_shot", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "mcp__social-flow__serp_image_search", "mcp__plugin_social-flow_social-flow__serp_image_search",
  "mcp__social-flow__episode_cover", "mcp__plugin_social-flow_social-flow__episode_cover", "mcp__social-flow__scenario_check", "mcp__plugin_social-flow_social-flow__scenario_check", "mcp__social-flow__story_opening_review", "mcp__plugin_social-flow_social-flow__story_opening_review",
  "mcp__social-flow__character_manage", "mcp__social-flow__character_panel", "mcp__plugin_social-flow_social-flow__character_manage", "mcp__plugin_social-flow_social-flow__character_panel", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__music_catalog", "mcp__plugin_social-flow_social-flow__music_catalog", "mcp__social-flow__music_plan", "mcp__plugin_social-flow_social-flow__music_plan", "mcp__social-flow__music_execute", "mcp__plugin_social-flow_social-flow__music_execute", "mcp__social-flow__music_status", "mcp__plugin_social-flow_social-flow__music_status", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__capability_status", "mcp__plugin_social-flow_social-flow__capability_status", "Read", "Write", "Edit", "Glob", "Bash", "AskUserQuestion", "Agent", "mcp__social-flow__astra_genai_catalog", "mcp__plugin_social-flow_social-flow__astra_genai_catalog", "mcp__social-flow__astra_genai_jobs", "mcp__plugin_social-flow_social-flow__astra_genai_jobs", "mcp__social-flow__tts_route", "mcp__social-flow__tts_catalog", "mcp__social-flow__tts_plan", "mcp__social-flow__tts_execute", "mcp__social-flow__tts_status", "mcp__plugin_social-flow_social-flow__tts_route", "mcp__plugin_social-flow_social-flow__tts_catalog", "mcp__plugin_social-flow_social-flow__tts_plan", "mcp__plugin_social-flow_social-flow__tts_execute", "mcp__plugin_social-flow_social-flow__tts_status", "mcp__social-flow__tts_astra_genai", "mcp__plugin_social-flow_social-flow__tts_astra_genai", "mcp__social-flow__story_intensity_plan", "mcp__plugin_social-flow_social-flow__story_intensity_plan", "mcp__social-flow__story_catharsis_plan", "mcp__plugin_social-flow_social-flow__story_catharsis_plan", "mcp__social-flow__story_emotion_plan", "mcp__plugin_social-flow_social-flow__story_emotion_plan",
  "WebSearch", "WebFetch",
  "mcp__social-flow__naver_search", "mcp__plugin_social-flow_social-flow__naver_search", "mcp__social-flow__serp_web_search", "mcp__plugin_social-flow_social-flow__serp_web_search",
  "mcp__social-flow__serp_news_search", "mcp__plugin_social-flow_social-flow__serp_news_search", "mcp__social-flow__serp_naver_search", "mcp__plugin_social-flow_social-flow__serp_naver_search",
  "mcp__social-flow__datago_search", "mcp__plugin_social-flow_social-flow__datago_search", "mcp__social-flow__datago_detail", "mcp__plugin_social-flow_social-flow__datago_detail",
  "mcp__social-flow__datago_file_download", "mcp__plugin_social-flow_social-flow__datago_file_download", "mcp__social-flow__datago_file_fetch", "mcp__plugin_social-flow_social-flow__datago_file_fetch",
  "mcp__social-flow__datago_api_call", "mcp__plugin_social-flow_social-flow__datago_api_call",
  "mcp__social-flow__image_local_generate", "mcp__plugin_social-flow_social-flow__image_local_generate", "mcp__social-flow__gpt_image_text2img", "mcp__plugin_social-flow_social-flow__gpt_image_text2img", "mcp__social-flow__gpt_image_img2img", "mcp__plugin_social-flow_social-flow__gpt_image_img2img",
  "mcp__social-flow__mlx_image_generate", "mcp__plugin_social-flow_social-flow__mlx_image_generate", "mcp__social-flow__mlx_image_edit", "mcp__plugin_social-flow_social-flow__mlx_image_edit",
  "mcp__social-flow__speech_manage", "mcp__plugin_social-flow_social-flow__speech_manage", "mcp__social-flow__tts_generate", "mcp__plugin_social-flow_social-flow__tts_generate", "mcp__social-flow__tts_gemini_38", "mcp__plugin_social-flow_social-flow__tts_gemini_38", "mcp__social-flow__tts_elevenlabs_generate", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_generate", "mcp__social-flow__tts_elevenlabs_dialogue", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_dialogue", "mcp__social-flow__sfx_elevenlabs_generate", "mcp__plugin_social-flow_social-flow__sfx_elevenlabs_generate",
  "mcp__social-flow__tts_list_voices", "mcp__plugin_social-flow_social-flow__tts_list_voices",
  "mcp__social-flow__shot_image", "mcp__plugin_social-flow_social-flow__shot_image", "mcp__social-flow__shot_prompt", "mcp__plugin_social-flow_social-flow__shot_prompt", "mcp__social-flow__video_approve", "mcp__plugin_social-flow_social-flow__video_approve",
  "mcp__social-flow__video_catalog", "mcp__plugin_social-flow_social-flow__video_catalog", "mcp__social-flow__video_preview", "mcp__plugin_social-flow_social-flow__video_preview", "mcp__social-flow__video_plan", "mcp__plugin_social-flow_social-flow__video_plan", "mcp__social-flow__video_execute", "mcp__plugin_social-flow_social-flow__video_execute", "mcp__social-flow__video_status", "mcp__plugin_social-flow_social-flow__video_status"]
---

Use the [title and thumbnail workflow](../generate-cover/references/title-pairs.md) on the approved episode. Carry the selected draft title through produce and recheck the master before handoff.


# One topic to a finished local episode

For a new series direction or rewrite, use the [return viewing guide](../story/return-viewing.md) before drafting. Preserve a complete local answer. Keep one-offs independent.

For serialized fiction, [load character memory](../_shared/character-memory.md) before drafting or changing what a character knows. Check the approved prefix and each role separately. Preview changes after the cut. Only explicit editorial approval of the reviewed edition permits character_memory_accept.

Carry [story pacing](../storyboard/references/story-pacing.md) through the writer and director handoffs on fast serials. Include the blind observations at both revisions and repair disputed changes before locking speech. Keep the private answer out of the prompt.

For new multi-sequence episodes require the writer’s `pacing.links`, then the reader’s `pacingRead.links` from the performed material. Review the final edit with its actual `pacingTiming.views`, including inserts within shots. A timing pass alone cannot establish viewer comprehension.

Coordinate three fresh host subagents in order. Dispatch the writer for the synopsis and detailed story, the director for the shot board, and the implementer for image and video prompts. Pass `prompt_read.videoPromptScope` and the selected rows. On `shot` boards write one video prompt per generated shot, using its ID as `part`. Keep shared calls only for `scene_or_part` boards. Use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs) for the host calls, scoped packets, revision checks, and resume. Report a missing host capability against the affected role.

Identify the user's project directory before researching or authoring. If it is unclear,
ask for it and wait. For an unattended run, report `project_setup_required` and stop.
Complete [project setup](../project-init/SKILL.md) and require `ready` in that directory.

Read [automation guidance](../_shared/automation-guidance.md). This skill coordinates
[storyboard](../storyboard/SKILL.md) and [produce](../produce/SKILL.md); it does not contain
another writing recipe. Use their current contracts. For new episodes follow storyboard's
[material research](../storyboard/references/story-material-research.md) before selecting
new story material: reuse the case collection, verify missing decisions and consequences,
compare candidate conflicts and distinguish evidence from invention. In unattended work,
save the selected sources, adaptation limits and choice reason with the scenario; research
failures stay visible and never become fabricated evidence. After writing or revising the
synopsis, complete the required [reality check](../storyboard/references/synopsis-reality-check.md),
apply corrections and save the evidence with the scenario. If the central event still depends
on an unverified assumption, save the provisional draft and stop before scene authoring or
generation. Then use the
single `scenario-v2` → `story-v2` flow: causal alternatives, complete acted scenes, blind
comprehension, shot planning, then content-derived timing. Read
[character-led scenarios](../storyboard/references/character-scenarios.md).
For dramatic characters, read [character depth](../storyboard/references/character-depth.md)
before scenario selection. Carry the chosen conflict through performed choices, relationship
responses and shot framing; metadata alone does not deliver it. Narrators and incidental
roles need no compulsory inner-conflict subplot. For story-led episodes also read
[story interest](../storyboard/references/story-interest.md) once the causal skeleton holds:
the question each stretch keeps open, the order of telling, who knows more and how each scene
ends are chosen on purpose. An unattended run records those choices in `scenario.md`.
Apply [episode anticipation](../storyboard/references/episode-anticipation.md) during synopsis
and storyboard authoring on every run: a concrete promise, evolving expectations, an earned
payoff and a performed response. Apply the [episode question handoff](../story/synopsis-handoff.md#track-the-episode-question) on every run. Check the previous confirmed ending for a serial. Return the first unsupported excerpt to its writer or director, recheck the revision and report unresolved findings. Keep independent readings separate from editorial intent.
Follow the viewer's question through changes inside a scene as well as between scenes.
Use the performed event ranges and audience-only forward read in storyboard; keep
production identities for the later source check.
This author pass adds no automatic review or score gate and does not force a serial ending.

Run the storyboard's [pressure and payoff pass](../storyboard/SKILL.md#pressure-and-payoff)
whenever this workflow authors or substantially revises a story. Apply the result in the
actual synopsis and performed shots, following the channel's tone and any locked ending.

Use [legacy unattended notes](references/legacy-unattended.md) only to understand a resumed
unversioned or story-v1 episode's old files. Never load them as instructions for a new story.
No default runtime, shot count, engine mixture, fixed sentence length, mandatory narrator,
CTA or one-line-per-shot pattern guides new authoring. Preserve explicit user constraints,
real adapter limits and approved budget. Canvas and length are separate choices.

## Scope and setup

An invocation authorizes the requested local work; it does not authorize unbounded paid
media generation or publication. Reuse existing spending authorization. A storyboard-only
request stops with the directed board, its Blender contact sheets and review page (plus a previz movie only when explicitly requested). A planning-only benchmark stops with plans even if it tests this automatic route.

Read the channel profile and [project initialization](../project-init/SKILL.md). Reuse saved
genre, model, style, ratio, format, voice and SNS targets. Create/snapshot a new episode with
`project_manage` or its CLI. Existing episodes retain their snapshots and explicit choices.
An unattended run with incomplete settings
reports `project_setup_required` and the missing fields, then stops before the lock,
authoring or spending ([setup report](references/unattended-lifecycle.md#setup-report-before-lock));
it invents no choice. Pending SNS connections alone do not block local work.
Use [model settings](../_shared/model-settings.md) and `capability_status` to check the saved
adapters; do not silently switch provider or voice. Generated video goes through
`video_catalog` → `video_preview` (interactive HITL to preview shot images + subtitles in the user's language with `subtitleLanguage` and complete `review-localization.json` translations and wait for approval, or skip; unattended growth runs record `action:"skip"` with `unattended:true` under the standing plan) → `video_plan` → `video_approve` (the user's yes) → `video_execute` under
produce's routing contract, never a direct adapter call.

Prepare shared identities and export the [character sheets](../channel/references/character-identity.md#prepare-the-shared-sheet-before-episode-authoring)
before text authoring. Follow [production order](../_shared/production-workflow.md):
project setup and asset preparation, the story, characters and lines, icon attributes,
sets and props in Blender, Blender staging sheets and edits (plus optional previz video only when requested), the real looks of outfits, props
and backgrounds, shot images, video prompts, then each shot's approved video. In an interactive run
stop for the owner's yes after the staged sheets and after the looks. An unattended run checks both itself and
reports them as not yet seen by the owner. Missing authorization blocks generation.
`storyboard_sequence` waits for the episode cast in `storyboard/cast.json`, each non-`voiceOnly`
character with its identity and at least its face, front and back panels; new characters make all
four panels (`face`, `front`, `side`, `back`) with `character_panel`. Without authorization to make
a missing mandatory panel (`face`, `front`, `back`), report it and stop before the story. When an
existing sheet lacks only `side`, an unattended run with nobody to ask continues with the current
views (passing `acceptIncompleteSheets` on `shot_image`) and names the gap in its report.

For growth-loop calls, read the calling platform's `growth-plan.md` and follow
[unattended lifecycle](references/unattended-lifecycle.md) for channel locking, topic
selection, duplicate checks, counters and queue scope. Human-invoked local drafting does
not inherit a publishing schedule or automatic queue authorization.

## Coordinate the steps

Before drafting a new synopsis, apply Stage 0 of [story commerce](../story-commerce/SKILL.md) according to actual execution mode: an interactive human-invoked run checks `storyboard/commerce.json` or runs the one-time HITL prompt before `storyStages`; an unattended run (such as a growth loop) never pauses for HITL and never invents a product — it reuses an explicit episode or standing growth-plan commerce brief when present, continues ordinary non-commerce storytelling when absent, and records `status: "pending_evidence"` with a `holds` entry in `storyboard/commerce.json` if a commissioned placement lacks required product details. When `storyboard/commerce.json` has `status: "pending_evidence"`, `status: "pending_selection"` or any non-empty `holds`, do not mark the episode `queue: ready` for unattended publishing; carry the unresolved commerce checks and holds into the completion report.

Have the writer fill in the five story properties before drafting each candidate. Apply the [synopsis and beat handoff](../story/synopsis-handoff.md) to every candidate. Include its checked presentation in the user-facing handoff before the director expands the selection.

Read [the production order](../_shared/production-workflow.md) (user directive 2026-10-31).
The author reads the [selected hook factors](../storyboard/references/hook-factor-authoring.md) for the episode format before writing the synopsis. Carry them into the selected scenario and use the corresponding storyboard practices when writing the shots. The author validates each synopsis candidate with `scenario_check`, runs its reality
check and completes the [opening review](../storyboard/references/opening-review.md).
Set the combined policy before the first review. Hand the chosen type and current
receipt to the board author. With no selected file, choose the type on the first sequence.

For a new story, write the performed scene sequence before choosing a shot list or
starting an image batch. Read the selected scenario up to each consequential
choice with `scenario_check {path, throughEvent: N}`. Carry the earlier action or
line that makes it possible into the [scene picture plan](../storyboard/references/character-scenarios.md#complete-scenes-before-shots).

1. Storyboard: the story (`storyboard_sequence` → `storyboard_scene` → `storyboard_shot`), each shot's
   characters and lines (`shot_characters` → `shot_dialogue`), each scene's music decision
   (`story_music`), then its icon attributes (`shot_icons`). When writing each scene with
   `storyboard_scene`, choose its medium, viewer purpose and reason in `scenes[].render`. Direct a motion-graphic shot with `shot_icons.shots[].motionGraphic`. Resolve `storyboard_read.sceneRenderFindings` at handoff. Set its required `exitTransition` once after the final generation part. Within each take write any model cut cue on the incoming shot (`storyboard_shot.transitionCue`). Choose from the [ten scene exits](../storyboard/references/scenes-schema.md#scene-exits-and-cuts-within-a-take) by the outgoing action and the next opening picture and sound. Direct a part join on the incoming part. Read `storyboard_read(level:"direction").sceneExits` and resolve `sceneExitFindings` before marking the board complete. Then give its `audienceSound` decision (`use` or `none`) and reason. Revisit it
   after the lines and music. Read `storyboard_read.audienceSpotting` and plan the selected
   cues with `storyboard_apply.audienceEffects`. Register props and backgrounds and build them in Blender,
   after searching for and inspecting real pictures of each recognizable prop and background fixture, including signs and posted documents ([prop research](../storyboard/references/prop-research.md)).
   Record the cliché decision with `story_cliche` after the first `storyboard_sequence`. On a
   drama, comedy or romance episode make the pass yourself and record the uses or `none`.
   On any other type an unattended run has no user to pick: record the candidates with
   `offered: true`, apply none and list them in the run report
   ([cliché use](../storyboard/references/cliche-use.md#6-recommend-then-apply-what-the-user-picks)).
   Once the Blender staging sheets and the real looks are settled, run `story_opening_review` on the
   board, even if the synopsis passed. Reserve only the remaining shared revisions.
   Include an exhausted or incomplete review with the best available board and continue
   within the run's existing authorization.
2. Complete the new scene’s picture beats with `storyboard_shot.completeScene`. Before generating media, read `storyboard_read.scenarioContinuity` and `pictureCoverage`. For each missing link, place its action or words in the right scene and bind the shot that delivers it. Run [compose-blender](../compose-blender/SKILL.md) as soon as the scene has its directed shots to render the required staging contact sheets (`clips:"none"`). Inspect the sheets before any shot image (render optional previz movies only when explicitly requested). Invoke [generate-cut-images](../generate-cut-images/SKILL.md) to attach each picture shot's image and the chosen scene endpoints with `shot_image`.
3. Invoke [generate-cut-videos](../generate-cut-videos/SKILL.md): before the first new video generation call, run the `video_preview` HITL check in interactive runs (ask via `AskUserQuestion` whether to render a temporary shot-image + subtitle preview video in the user's language with `subtitleLanguage` and complete `review-localization.json` translations and wait for approval, or skip and proceed directly; in unattended growth runs call `video_preview {episode, action:"skip", unattended:true, request:"<standing plan>"}`). Then run one `video_plan` per generation call, with the `sceneNo` and `part` that `prompt_read` returns. On a shot-video board that is each generated shot, or an applied camera pair once; on a `scene_or_part` board it is each scene or part, with its `storyboard_scene.videoDirection`. Execute each approved plan once and reuse the original request ID to recover a pending job.

[review-context](../review-context/SKILL.md), [review-camera](../review-camera/SKILL.md),
[review-cut-images](../review-cut-images/SKILL.md)
and [review-cut-videos](../review-cut-videos/SKILL.md) run only when the user asks. The board's
`cutReview` and each scene's `scene_camera_review` are required after step 6. For a
supplied existing episode, continue in the order it was started in. Use this order when the user
asks for it, and preserve its story when they ask to. Enforce real spending/attempt limits. The coordinator never writes a reviewer's verdict.

After the videos, join the takes with [join-cut-videos](../join-cut-videos/SKILL.md), then use produce
for assembly, music, requested platform copy and final delivery verification. Place the planned cues on the actual reactions. [Audience cue placement](../produce/references/video-sound.md#audience-effects)
Keep speech provenance without automatic speech-scoring/STT gates.
Publishing remains a separate authorization. Preserve actual costs and failed reports.

## Reviews and explicit improvement loops

The three-second opening review runs on the synopsis and again on the settled board. The board's
`cutReview` and each scene's `scene_camera_review` run before the first prompt. Other independent
storyboard and media reviews run when the user asks. Do not manufacture
scores, freeze stamps or media reviews. Do not invent a passing result to fill a growth queue. Readability, usable files, supported payloads, finite execution timing, concurrency,
spending and publication authority remain real requirements.

When the user requests a convergence loop, run that loop to the stated criterion. Keep
writers and adversarial reviewers separate and preserve all results. Freeze the rubric
before the first read. A request for over 95 requires **score > 95 and no P0** for every
requested story, not an average across stories. Improve the reusable installed skill and
dispatch a fresh agent in the owning role with the updated skill and the saved draft for each new assignment.
Use fresh context for independent evaluation. Work sequentially when requested, carry a
resolved lesson into the next story and avoid repeating unchanged checks. Do not quietly
repair the evaluation artifacts from the coordinator.
A score for a plan describes the plan alone. Without generated video and actual playback,
rendered quality is `not_generated` / `not_reviewed` regardless of the story score.
[Evaluation cases](references/evals.md) cover automatic-route regressions.

## Finish and resume

Use produce's episode state and delivery proof for resumes. Do not regenerate an unchanged
approved asset merely because a creative score is absent. Track actual spending and failures,
release only this run's lock and update queues only within their standing authorization.
Present paths, estimated or measured duration, actual costs, review findings and unverified
media. For a local-only invocation stop with those artifacts; publishing belongs to the
publish skill or the authorized growth loop.
