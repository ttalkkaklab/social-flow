---
name: story
description: >
  Writes a synopsis and expands the selected draft into detailed prose. Use for 스토리, 시놉시스, 시나리오 or detailed story requests. Stops at the requested prose.
argument-hint: "[episode or brief] [synopsis or detailed story]"
allowed-tools: ["Read", "Agent", "WebSearch", "WebFetch", "mcp__social-flow__story_read", "mcp__plugin_social-flow_social-flow__story_read", "mcp__social-flow__story_write", "mcp__plugin_social-flow_social-flow__story_write", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__scenario_check", "mcp__plugin_social-flow_social-flow__scenario_check", "mcp__social-flow__story_opening_review", "mcp__plugin_social-flow_social-flow__story_opening_review"]
---

# Story · 스토리

Use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs) for a writer assignment. For a request to read an existing story, return the requested prose from `story_read`.

1. For an episode, read its current synopsis and detailed story with `story_read`. For a chat-only request, work inline.
2. Write the synopsis first. Follow the [story selection guidance](../storyboard/SKILL.md#2-choose-a-story-from-causes-and-consequences), [reality check](../storyboard/references/synopsis-reality-check.md) and [opening review](../storyboard/references/opening-review.md). Return the checked draft when the user requests only a synopsis or wants to select a candidate.
3. Expand the selected synopsis when detailed prose is requested. Preserve the draft and write the events in viewing order with observable actions, causes, speakers and exact dialogue. Check pivotal decisions against what each character has seen or heard.
4. For episode writes use `story_write` with `expectedStoryboardSha256` from `story_read.boardSha256`. Supply the full content and current document hash as `expectedSha256` in `synopsis` or `detail`. For a detail write, also pass the selected synopsis hash as `expectedSynopsisSha256`. On a conflict, reread before revising. Read the saved prose back with `story_read`. End with the requested story and its outstanding findings.
