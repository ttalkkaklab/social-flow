---
name: story-emotion
description: >
  Shapes moving bonds and loss in prose; stops before shot direction. Use when
  the user asks for "감동적인 전개", "눈물 나는 이야기", "울게 만들어줘",
  "신파 빼고 감동", "먹먹한 여운", "tearjerker", "moving scene", or earned
  emotional resonance. Story-intensity builds pressure; story-catharsis
  resolves frustration with redress.
argument-hint: "[bond, loss, scene, or emotional archetype]"
allowed-tools: ["Agent", "mcp__social-flow__story_emotion_plan", "mcp__plugin_social-flow_social-flow__story_emotion_plan"]
---

# Story emotion

For [paced fiction](../storyboard/references/story-pacing.md) and [episode anticipation](../storyboard/references/episode-anticipation.md), ground every moving turn in an observable bond, routine or cost planted before the peak. Preserve the recipient's independent response. Direct emotional speech is valid when earned; do not treat concealment as a quota.

For episode prose or a chat-only synopsis, the coordinator dispatches the [episode writer](../../agents/episode-writer.md) through the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). A dispatched writer applies this pass within its existing assignment without spawning another reviewer.

1. Name the specific bond, routine, memory or value at stake in the viewer's words—not a generic tragedy label. Preserve any locked beats, canon and the episode's main question.
2. Call `mcp__social-flow__story_emotion_plan` with the actual situation and format (`short` or `long`). In Claude Code use `mcp__plugin_social-flow_social-flow__story_emotion_plan`. Omit `archetype` to compare all 10 mechanisms, or request a named archetype. Check the nearest-neighbor distinction before selecting one; if the viewer is waiting for accountability or redress rather than emotional reinterpretation, use [story-catharsis](../story-catharsis/SKILL.md).
3. Adapt the chosen mechanism into performed events. Plant a concrete private-world cue (an object, habit, phrase or small duty) early enough to feel ordinary. When contrast helps, place a brief warmth or false-hope beat before the turn. Give the principal an active choice, boundary or recognizable shift in response rather than passive weeping alone. Use `scenario-json.setups[]` or `pacing.echoes` only when their existing reinterpretation semantics fit; keep purely thematic repetition in performed prose and never overwrite the main episode question in `promises`.
4. Check the draft against melodrama: set aside music and explanatory labels and verify that the relationship, cost and response remain legible from observable actions and attributed speech. In factual or documentary work preserve the documented outcome and uncertainty; never invent a secret, miracle reunion or forced forgiveness.

For a standalone request deliver the requested prose or revised passage. For a synopsis, follow the required [pressure and payoff pass](../storyboard/SKILL.md#pressure-and-payoff) on qualifying story-led work, run the [reality check](../storyboard/references/synopsis-reality-check.md), and deliver the complete [five-stage reading and beat sheet](../story/synopsis-handoff.md) from the writer. When moving to a storyboard, keep existing sequence steps (`goal` through `consequence`) and pass any missing story evidence back to the writer rather than inventing it in shot direction.

[Case research and type distinctions](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/research/2026-12-20-story-emotion/README.md) ·
[Evaluation examples](references/evals.md)
