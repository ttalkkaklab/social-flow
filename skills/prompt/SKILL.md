---
name: prompt
description: >
  Writes shot image and scene or part video prompts from a directed board. Use for 프롬프트, image prompt drafts or video prompt revisions. Stops at prompt text.
argument-hint: "[episode] [shot, scene or part] [image or video]"
allowed-tools: ["Read", "Agent", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow"]
---

# Prompt · 프롬프트

Read the requested drafts with `prompt_read`. For new or revised wording, use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs) for an implementer assignment. Read the validated board with `storyboard_read`, identify the requested shots, scenes or parts and inspect the references used by the selected model.

Write a shot image prompt for the specified frame role or a video prompt for the ordered shots in one scene or part. Use English direction and preserve each speaker's exact words in their original language. Give the video model the delivery for every spoken line, including off-camera speech, narration and inner thoughts, in its native soundtrack. Keep the separate episode speech engine at `none`.

Save the requested drafts with `prompt_write` using `expectedSha256` from `prompt_read.sha256` and `expectedBoardRevision` from `validatedRevisions.storyboard` (use `boardRevision` on an untracked legacy board). Send shot ID, frame role and text in `imagePromptDrafts`. Send scene number and text in `videoPrompts`, adding `part` for an existing later part. Omit `part` for the scene opening or part A. Refresh the file hash between writes. Read back the same targets with `prompt_read` and return their text and identifiers. Refer changes to story or direction to the owning role. End before generation.
