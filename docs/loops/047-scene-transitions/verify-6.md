# Independent director review, iteration 6

Score: **90/100**.

| Criterion | Awarded | Evidence |
|---|---:|---|
| Director can choose all ten effects | 20/20 | The public enum and constraints cover ten families counting black and white dips separately, plus terminal `end` (`server/src/storyboard.ts:254–277`). The canonical tool explains the three owners (`server/src/episode-authoring-tools.ts:188`). Concrete editorial examples, direct cuts in succession, manual and unattended routes agree (`skills/storyboard/references/scenes-schema.md:1819–1848`, `skills/storyboard/SKILL.md:416–418`, `skills/autoproduce/SKILL.md:123`, `agents/episode-director.md:11`). |
| Chosen edit is executable | 20/25 | Final handoff rejects a final dissolve. Paired dip fades, zero inserted hold and legacy provenance are explicit. Both assembly routes pass a decoded direct-ending test. The J-cut evidence condition fails under normal performance timing. |
| Fresh reader can challenge the join | 15/20 | The packet presents outgoing action, incoming picture and sound, and each part entry. It detects a changed summary and replacement picture, but overlooks an ordinary opening camera-angle change. |
| Regression evidence | 10/10 | Existing checks exercise public authoring and handoff, revision changes, legacy provenance and decoded assembly. The reviewer reran four pertinent cases, exit 0. |
| Objective gates | 25/25 | Full server build and 1,655/1,655 tests passed. The reviewer independently reran skill lint (17 rules, 39 skills) and format lint (137 mirrors), both exit 0. |

**P0 — J-cut handoff accepts an explicitly late line.** In a two-scene board with a 0.24-second J-cut and no other incoming sound, set the first line's `acting.leadInSeconds` to 1. The production performance planner returned `speechStartSeconds:1` and the director packet returned `atSeconds:null` with no findings. Inserting a two-second silent ordered action moved the same line to three seconds and still produced no findings. The reviewer counted null as early (`skills/storyboard/references/structure-contract.js:533–536,586–593`), contradicting the production clock (`skills/_shared/scene-acting.js:145–159`). An incoming sound description of `No music.` or `Silence throughout.` also cleared this check with no line or effect.

**P1 — an incoming reframe can retain the outgoing approval.** With the same board and picture paths, changing the incoming shot from `shot.angle:'eye'` to `'overhead'` kept the outgoing review revision byte-for-byte identical. `shot_icons` writes this field. This changes an eyeline match or directional landing. The signature included a narrow projection of the incoming shot.

**Fix directives.** Reconcile explicit timeline cues with ordered performance and acting lead-in. Distinguish positive opening sound from silence, exclusion-only instructions and unknown timing. Cover leading and late cases on scene and part entries. Include the incoming camera angle, arrangement, composition and sound perspective in the packet and receipt. Prove that an incoming `shot_icons` change invalidates the approval while a later shot can still change independently.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=6
