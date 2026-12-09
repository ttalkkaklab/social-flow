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
2. Before drafting each synopsis, complete the five story properties. Save them with `story_write {storyStages}` for an episode or check them with `scenario_check {storyStages}` for an inline candidate. Then write the synopsis. Follow the [synopsis and beat handoff](synopsis-handoff.md) for every candidate. Show its returned presentation, including the five answers, their evidence, the cost and the ordered beat sheet. Follow the [story selection guidance](../storyboard/SKILL.md#2-choose-a-story-from-causes-and-consequences), [reality check](../storyboard/references/synopsis-reality-check.md) and [opening review](../storyboard/references/opening-review.md). Return the checked draft when the user requests only a synopsis or wants to select a candidate.
3. Expand the selected synopsis when detailed prose is requested. Preserve the draft and write the events in viewing order with observable actions, causes, speakers and exact dialogue. Check pivotal decisions against what each character has seen or heard.
4. For episode writes use `story_write` with `expectedStoryboardSha256` from `story_read.boardSha256`. On prose writes pass the plan hash from `story_read.storyStagesSha256` as `expectedStoryStagesSha256`. Supply the full content and current document hash as `expectedSha256` in `synopsis` or `detail`. For a detail write, also pass the selected synopsis hash as `expectedSynopsisSha256`. On a conflict, reread before revising. Read the saved prose back with `story_read`. End with the requested story and its outstanding findings.

For new detailed stories, keep each spoken line and speaker in its scenario event. Give the event a unique key and put `{{dialogue:key}}` at its place in the numbered prose scene. The story tab expands it to the audience-facing speaker and the exact line. For a single change, send `detail:{expectedSha256,lineEdit:{beat,event,text}}` to `story_write`; both positions count from one in the stored arrays. Include `speaker:{character,label}` in the edit when recasting a referenced line. Update any surrounding action that changes with the speaker. Legacy quoted manuscripts can keep their exact quotes. Check `story_read.dialogueFindings` for the scene, manuscript wording and event wording. Resolve uncertain matches in the full document.

Before handing off the detailed story, run the [independent decision read](../../agents/storyboard-reviewer.md#detailed-story-decision-read) on the final text. The coordinator gives one fresh reader the performed story without the synopsis, author notes or intended answers. Identify the evidence and remaining doubt for each decisive choice, repair unsupported choices with the writer, and verify the affected passages before marking the story revision complete.
