---
name: story-catharsis
description: >
  Shapes cathartic story payoffs and stops at story prose. Use when the user
  asks for "사이다 전개", "통쾌한 결말", "참교육", "고구마를 풀어줘",
  "cathartic payoff", or a satisfying reversal. The storyboard skill uses
  this pass to pay off an earned frustration. Story-intensity builds pressure;
  story-emotion shapes moving bonds, loss and reinterpretation.
argument-hint: "[conflict, scene, or payoff pattern]"
allowed-tools: ["Agent", "mcp__social-flow__story_catharsis_plan", "mcp__plugin_social-flow_social-flow__story_catharsis_plan"]
---

# Story catharsis

For [paced fiction](../storyboard/references/story-pacing.md), test the payoff against the first reading of the planted words or action. Preserve the response that changes the relationship. Shorten repeated preparation before cutting that response.

For episode prose, the coordinator dispatches the [episode writer](../../agents/episode-writer.md) through the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). A dispatched writer applies this pass within its existing assignment.

1. Name the exact frustration in the viewer's words. Identify what it would mean to resolve
   it from the affected person's point of view. The change might be a correction, a return,
   a decision, an acknowledgment or a concrete limit on the next demand.
2. Call `mcp__social-flow__story_catharsis_plan` with the actual situation and format. In
   Claude Code use `mcp__plugin_social-flow_social-flow__story_catharsis_plan`. Filter by
   the desired outcome or request a named pattern. With no filter the tool returns the
   full 15-type catalogue. Compare the candidates against the authority, evidence,
   relationships and choices the story already has.
3. Use the mechanism that resolves the frustration. Plant whatever makes the result possible
   and give the relevant person a reason to act. In the scene, let the audience see the
   intervention and who responds. In the next beat, show what now stops, returns or becomes
   possible. A file can change a judge's decision. A boundary is legible the next time the
   demand arrives. A short can use one reaction to show the change. A longer story can pay off
   smaller obstructions along the way and still answer its central question.
4. Scale the result to the harm. A private acknowledgment, refund or exit can carry an ending.
   If the story earns an unresolved ending or has no obstruction to resolve, pay the promise
   with the appropriate discovery or consequence. In factual work preserve the actual outcome
   and what each source establishes.

For a standalone request deliver the requested story prose. In a synopsis put the payoff
and response in the storyline, then follow [storyboard](../storyboard/SKILL.md) for its required
[reality check](../storyboard/references/synopsis-reality-check.md). For each synopsis, deliver the complete [five-stage reading and beat sheet](../story/synopsis-handoff.md) from the writer.
On a storyboard point `sequence.payoff` at the scene that
delivers it and write visible evidence in the shots there. If the episode uses a catalogued
cliché, follow the existing [cliché selection rules](../storyboard/references/cliche-use.md).

[Case research and type distinctions](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-catharsis/README.md) ·
[Evaluation examples](references/evals.md)
