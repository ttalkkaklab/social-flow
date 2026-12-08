# Independent director review, iteration 8

**90/100. One critical defect remains.**

| Criterion | Score | Evidence |
|---|---:|---|
| Director can choose all ten effects | 20/20 | The tool exposes all ten effects and distinguishes scene, part and shot ownership. Manual and automatic instructions use the outgoing action and incoming picture and sound. Each effect has a scene icon. |
| Chosen edit is executable | 20/25 | Final-scene validation, dip timing, legacy provenance and final assembly each earned five points. A J-cut with an explicitly late sound still passes handoff. |
| Fresh reader can challenge the join | 15/20 | The packet presents the outgoing action, incoming picture and sound, and explicit part joins. Changing an inherited opening camera policy can preserve the outgoing approval. |
| Regression evidence | 10/10 | Four independently rerun cases passed, covering public authoring, handoff, invalidation, legacy provenance and decoded assembly. |
| Objective gate | 25/25 | The supplied build log records 1,655 passing tests. Independent skill and format lints exited 0 across 39 skills and 137 mirrors. |

**P0 — late sound passes J-cut handoff.** On a 0.24-second J-cut with no incoming dialogue or effects, both `After a second of silence, the bicycle bell rings.` and `Bell at 2 seconds.` returned zero findings. The validator broke prose into fragments and accepted one as opening sound even when the sentence explicitly delayed it. Preserve temporal scope or require an explicit timed cue when onset is uncertain. Cover both scene and part joins.

**P1 — an inherited opening camera change preserves the outgoing approval.** Changing the incoming `directionDefaults.cameraPolicy` from a wheel-height view to an overhead opening left the outgoing revision identical. The production direction resolver applies those defaults to the shot. Include the resolved opening direction in the packet and revision, and retain the existing test that permits independent changes to later shots.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=8
