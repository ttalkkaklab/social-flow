---
name: story-intensity
description: >
  Shapes dramatic tension and stops at story prose. Use when drafting or
  revising a story that needs "자극적인 전개", "긴장감", "더 세게", "반전",
  "고구마", "raise the stakes", or stronger escalation. The storyboard skill
  uses this pass while authoring new or substantially revised story-led
  synopses and boards. Story-catharsis pays off frustration; story-emotion
  shapes moving bonds and loss.
argument-hint: "[premise, scene, or desired level]"
allowed-tools: ["Agent", "mcp__social-flow__story_intensity_plan", "mcp__plugin_social-flow_social-flow__story_intensity_plan"]
---

# Story intensity

For [paced fiction](../storyboard/references/story-pacing.md), connect pressure to a specific prediction and what the viewer stands to lose. Change an option or a cost before the next local answer. Increasing volume or shortening cuts leaves the same dilemma in place.

When this pass authors or revises an episode, the coordinator dispatches the [episode writer](../../agents/episode-writer.md) using the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). A dispatched writer applies this pass within its existing assignment.

1. Read the premise, relevant canon, current character motives, requested tone and format.
   Identify what the viewer wants to find out next and the consequence the principal
   already has reason to fear. In an existing story preserve the user's locked beats.
2. Call `mcp__social-flow__story_intensity_plan` with the actual situation, one principal
   source of pressure, the short or long format, and the warranted level. In Claude Code use
   `mcp__plugin_social-flow_social-flow__story_intensity_plan`. Use `restrained` for quiet
   or private consequences. Use `heightened` when the premise, audience and requested tone
   support a bigger loss, a harder choice or a wider audience for the same event. Compare a
   second pressure if the initial beat offers no consequential choice.
3. Adapt the beats into the story's language. Establish the leverage or what can be lost,
   change what the person can do or what they know, and let them choose. Show the person
   affected by that choice responding in a way that changes the next action. One meaningful
   change can carry a short. Across a longer arc vary what changes when pressure rises.
4. Test the scene by following only what can be seen or heard. A person would act differently
   after the new information, cost, alliance or deadline. Keep the earned change. When the
   best fit is a quiet discovery or someone using a result, write that. For factual work use
   only documented stakes, facts and reactions. Treat an explicitly requested fictional
   adaptation as fiction.

For a standalone request deliver the requested premise, synopsis or revised passage. If
writing or revising a synopsis, follow [storyboard](../storyboard/SKILL.md) for its required
[reality check](../storyboard/references/synopsis-reality-check.md). For each synopsis, deliver the complete [five-stage reading and beat sheet](../story/synopsis-handoff.md) from the writer.
During storyboard authoring carry the choice into acted beats and the scene turn. Apply
[story-catharsis](../story-catharsis/SKILL.md) when an obstacle has built an expectation of
release. Follow [story interest](../storyboard/references/story-interest.md) for withheld
information and [episode anticipation](../storyboard/references/episode-anticipation.md)
for the opening promise and its payoff.

[Case research and type distinctions](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-intensity/README.md) ·
[Evaluation examples](references/evals.md)
