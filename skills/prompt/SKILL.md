---
name: prompt
description: >
  Writes shot image and scene or part video prompts from a directed board. Use for 프롬프트, image prompt drafts or video prompt revisions. Stops at prompt text.
argument-hint: "[episode] [shot, scene or part] [image or video]"
allowed-tools: ["mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "Read", "Agent", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow"]
---

# Prompt · 프롬프트

Read the requested drafts with `prompt_read`. Find the requested scene in `sceneCameraRanges`. Its movements and inclusive storyboard shot numbers match the Camera direction tab. Select the matching part in `videoCameraPlans` for the shot IDs, holds, cues, paths and landings. Write each setup in its own numbered paragraph, including consecutive shots that share one hold icon. Fix any `cameraPromptIssue` in the requested part. On save, `prompt_write` places a marked storyboard camera line in each directed paragraph using the current setup. Read it back with the action and dialogue. For new or revised wording, use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs) for an implementer assignment. Read the validated board with `storyboard_read`, identify the requested shots, scenes or parts and inspect the references used by the selected model.

Write each shot’s representative image prompt from its opening state. Describe the following gestures, reactions and final state in its video direction. A new camera setup gets its own shot and opening.

Use the approved scene medium from `storyboard_read`. Write scene or part video prompts for `generated_video`. A `motion_html` scene uses the director’s shot-level graphic plan.

Before drafting any image or video prompt, check the relevant scene with `scene_camera_review` (`action:"prepare"`). A fresh reviewer challenges the camera against the action, available holds or alternative moves, geography, cut points and intended landing. Follow [the pre-prompt review](../review-camera/SKILL.md#before-authoring-prompts) to repair and recheck an issue. Start drafting only with a ready receipt for the current scene revision. Compare the resulting shot paragraph with its assigned segment of the camera route. Save a guide-specific image prompt with `imagePromptDrafts:[{id,guideFrame,prompt}]` (one-based). Read it back with `prompt_read`. Keep start, via and landing guides inside one numbered shot. Give the cue, travel relative to a landmark and landing. Keep every spoken turn once. Use `referenceContinuity.groups[].action` for what the subjects do across the named setups. A cut belongs at the next shot boundary. Use each setup’s own camera guides for its opening and landing. Check the final video plan's `requiredPictures` for each camera anchor and its adapter field.

Write a shot image prompt for the specified frame role or a video prompt for the ordered shots in one scene or part. Use English direction and preserve each speaker's exact words in their original language. Give the video model the delivery for every spoken line, including off-camera speech, narration and inner thoughts, in its native soundtrack. Keep the separate episode speech engine at `none`.

Save the requested drafts with `prompt_write` using `expectedSha256` from `prompt_read.sha256` and `expectedBoardRevision` from `validatedRevisions.storyboard` (use `boardRevision` on an untracked legacy board). Send shot ID, frame role and text in `imagePromptDrafts`. Send scene number and text in `videoPrompts`, adding `part` for an existing later part. Omit `part` for the scene opening or part A. Refresh the file hash between writes. Read back the same targets with `prompt_read` and return their text and identifiers. Refer changes to story or direction to the owning role. End before generation.
