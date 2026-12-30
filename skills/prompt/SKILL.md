---
name: prompt
description: >
  Writes shot image and video prompts from a directed board. Stops at text. Use for 프롬프트, image prompt drafts or video prompt revisions, including older scene and part drafts.
argument-hint: "[episode] [shot, scene or part] [image or video]"
allowed-tools: ["mcp__social-flow__action_resolve", "mcp__plugin_social-flow_social-flow__action_resolve", "mcp__social-flow__action_rehearse", "mcp__plugin_social-flow_social-flow__action_rehearse", "mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "Read", "Agent", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow"]
---

# Prompt

Match the preview's field of view and crop marks. Its 36 mm horizontal gate
becomes 36 × 64 mm at 9:16. A virtual 50 mm lens gives the vertical view of
about 28 mm on a 36 mm tall sensor. Describe subject size and visible edges
before the lens number. Recheck depth on the actual format.

**Choose the board version first.** On a new v2 board use shot moments and shot camera
work. Skip legacy scene or part fields, including scene-level H3 pacing. On an older board
without `shotVideoVersion`, use its saved scene workflow. A portable projection is a
planning aid. Render the required Blender preview before any production image request.

Read [the shared set and per-camera checks](../storyboard/references/spatial-continuity.md) before describing positions. Pin each visible person to their own side, target and height at this instant. Name the fixed detail behind them, the sharp plane and what stays hidden. Give a move one cue, trajectory and landing. Check that the selected character inputs and Blender guide show the same witnesses.

For structured v2 action start with `action_resolve` and follow the [attribute workflow](../storyboard/references/action-direction.md#resolve-action-attributes). Keep the generated motion and use the exact structuredPrompt from prompt_read.

For physical action use `action_rehearse` with the selected tool and model. Compare support, path, response and the next opening. Follow the [rehearsal and guarded edit procedure](../storyboard/references/action-direction.md#rehearse-a-physical-change). Keep its advice out of the submitted prompt.

For every channel and video model, [preserve the requested action](../storyboard/references/action-direction.md#preserve-the-requested-action). Before writing action prose, [plan the performance](../storyboard/references/action-direction.md#write-the-performance-before-the-prompt). Check each participant's goal, visible response, change in position and what carries into the next moment. Return missing events or a changed duration to the storyboard author before drafting. Keep review movies local. Follow [action references by model](../storyboard/references/action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes.

For a [paced board](../storyboard/references/story-pacing.md#direct-the-performance-and-sound), check each `performances` cue in the final provider text and the dialogue direction after compression. In the shot action, direct the speaker's immediate tactic and the listener's visible choice. For an emotionally driven shot, verify that the approved shot action and closing state preserve the decisive physical turn or restrained gesture rather than relying solely on `acting` or `expression`; return missing direction to the director, avoid repeating a cue already supplied by structured `moments`, and verify the compiled request when available or report that verification is pending. Keep the writer's private motive, clocks, reader notes and payoff out of the request. Check the compiled wording preserves the triggering line, who speaks it and when the listener moves.

Read `prompt_read` and the validated `storyboard_read`. Match `videoPromptScope` on both reads. For new or revised wording, use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs) for an implementer assignment. Inspect the references used by the selected model. Use only `generated_video` calls for video drafts. A `motion_html` scene follows the director’s graphic plan.

- `shot` (versions 1 and 2) lists each unpaired generated shot in `videoPrompts`. Applied [H3 camera pairs](../generate-cut-videos/SKILL.md#paired-camera-setups) appear in `prompt_read.cameraGroups` instead. The planner compiles both cards under one `part`. Keep their individual prompt fields empty. A request for a scene selects the shots in it. Copy each row’s `sceneNo` and `part` into `prompt_write`, including the first shot. For example, `videoPrompts:[{sceneNo:3,part:"s0012",prompt:"…"}]` updates only that shot. Keep the scene free of generation prompts and parts.
- `scene_or_part` applies to existing boards without `shotVideoVersion`. Keep one draft for each saved call. Omit `part` for the opening or part A and copy its letter for B onward. Keep each setup in its own numbered paragraph, including consecutive shots with the same hold.

Read `prompt_read.videoPrompts[].turns` in order. Return a `cueIssue` to the director for
a line edit with `shot_dialogue`. After acting changes, refresh the camera review and read
the board again. Put each `cue` unchanged on its own line immediately above the corresponding
`{id.voice}` speaker line, even when a speaker returns. Keep the cue outside the quoted words.
Flow compiles each delivery into its numbered row. Check the final prompt against the turns.

Use `sceneCameraRanges` to locate the scene and its inclusive storyboard shot numbers in Camera direction. Match the call to `videoCameraPlans` for the shot IDs, holds, cues, paths and landings. Fix any `cameraPromptIssue`. On save, `prompt_write` places a marked camera line in each directed paragraph. Read it back with the action and dialogue.

If `prompt_write` refuses a draft with `scene_camera_speech` and names words the viewer reads on an object, have the director list them in `shot_prompt.visibleText`. Then save the `promptTemplate` that `video_plan` returns, unchanged.

Inspect the actual opening, guide and closing pictures for background people, even if nobody listed them as extras. Check each shot's `backgroundAction` against those pictures. A held camera leaves people free to act. Have the director supply missing gestures, intentional holds or an empty-frame decision before the prompt handoff. Gateway H3 inserts the silent cue in its shot at planning time. Avoid repeating it or the camera sentence in the draft. For other models write the cue into the matching setup.

For [continuous shots](../storyboard/references/scenes-schema.md#continuous-shots) describe one opening and a single camera route. Write a distinct picture prompt for every required visible change. Show important held objects and their owners in the opening. State which references show only a pose. Use ordered descriptions without per-picture times, cut labels or text painted onto the images. Keep the closing state consistent with the following shot. Bind each line once, including replies within the same view. When editing a saved H3 prompt, keep each acting cue on its own line just before the speaker attribution. After a delivery change, refresh that turn from the board. If `prompt_read` returns `refreshRequired`, it keeps the old draft for comparison. Use `prompt_write` to save a revised version before requesting a new plan. Keep the current action and closing sentences verbatim in the ordered moments for structured action. For a legacy draft include them in the prompt. Keep the acting and camera in sync with this revision.

For an opening image on a generated shot with `videoPromptScope:"shot"`, use `prompt_write` with `imagePromptDrafts:[{id,role:"shot_reference",prompt}]`. An existing `start` draft names that same opening. For a later composition use `prompt_write` with `{id,guideFrame,prompt}` in that array and a one-based guide number. The tool refuses `scene_start`, `scene_end` and `end` for these shots (`shot_video_owner`).

Before drafting any image or video prompt, check the relevant scene with `scene_camera_review` (`action:"status"`). Draft for a `ready` scene, and on a shot-video board for each shot its `recheckShotIds` leaves out. Send the rest through [the pre-prompt review](../review-camera/SKILL.md#before-authoring-prompts), where a fresh reviewer challenges the camera against the action, available holds or alternative moves, geography, cut points and intended landing. Start drafting them once their approval is current. Compare the resulting shot paragraph with its assigned segment of the camera route. Keep start, via and landing guides inside one shot. Give the cue, travel relative to a landmark and landing. Keep every spoken turn once. On scene-based calls, use `referenceContinuity.groups[].action` for what the subjects do across the named setups. A cut belongs at the next shot boundary. Use each setup’s own camera guides for its opening and landing. Check the final video plan's `requiredPictures` for each camera anchor and its adapter field.

Use English direction and preserve each speaker's exact words in their original language. For structured action, inspect `prompt_read.videoPrompts[].actionCues` and any `actionDraftIssue`. Read the ordered moments first. Include an approved action summary or closing sentence in the draft only if the moments do not already supply it. Add the remaining camera texture, native sound and exact speaker lines. Keep the opening picture, shot action and ending in their existing roles. Do not add a second timeline or paste compiled directions back into the draft. For a first-image request read the motion already implied by Start. Show a visible change in both participants, vary the rhythm and preserve its consequence. Give the video model every spoken line and its delivery, including off-camera speech, narration and inner thoughts. Keep the separate episode speech engine at `none`.

Save the requested drafts with `prompt_write` using `expectedSha256` from `prompt_read.sha256` and `expectedBoardRevision` from `validatedRevisions.storyboard` (use `boardRevision` on an untracked legacy board). Refresh the file hash between writes. Read back the same targets with `prompt_read` and return their text and identifiers. If the save reports `reviewWarning`, tell the coordinator which page needs a refresh. The text is already saved. The Prompt tab holds image and video text, submitted requests and revisions. Storyboard shows direction, pictures, dialogue and playback. Refer changes to story or direction to the owning role. End before generation.
