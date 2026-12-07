# Verification of scene camera direction

## Castle arrival and entry

The pilot covers Isekai Minimap EP02, scene 2, including both generation parts. The storyboard reviewer scored the revised scene 97/100. The rating covers the shot design, the seven existing compositions and the prompt plan.

| Part and shot | What the camera does | What motivated the decision |
|---|---|---|
| 2A, shot 15, s0275 | Truck right along the parapet. | The near tower clears the roofs. The distant keep remains visible. |
| 2A, shot 16, s0276 | Cut to the passing wheel and crane up to Jinsu’s face under the arch. | The wheel motivates the rise. His upturned profile stays in frame for his line. |
| 2A, shot 17, s0227 | Cut ahead of the three walkers and track backward through the gate. | Their leading feet have crossed the sill. The posts pass the lens and the cart recedes beyond the gate. |
| 2B, shot 18, s0204 | Cut on Rian’s turn. Dolly out from his close address until his listeners and the lodging lane share the frame. | His gesture directs attention to the lane. At the landing his hand is down and the next scene can follow the same street. |

The first editorial review requested changes to the reveal, the sound at the gate, the walkers’ footing and eyelines, and Rian’s final gesture. The final review inspected the seven registered pictures against the corrected action. The scene’s review receipt covers all four shot IDs and 20 bindings to those seven files. On the mounted episode the final revision was 50f7f7ccbc8192e4e6b7a5edf68fed1ff0b270d0a7efec3e3fc542dfd410366c.

## Adversarial checks

The first integration review scored 70/100 and found a blocker. A failed video preflight could return a diagnostic containing the compiled scene prompt before checking the camera review. The public planner now checks the same complete scene snapshot before compiling either the requested take or its diagnostic. Missing, stale and unresolved reviews were tested separately. A fresh review after the source correction restored the diagnostic.

Other findings included a scene-wide policy incorrectly applied to both parts, reversed routes passing on shared words, a changed camera subject passing when the original character still spoke, and replacements of reviewed composition images escaping the receipt. The fixes were exercised against invented examples and mutations of each actual castle shot. The checked-in probes can be rerun from the repository root.

- Run `node docs/loops/046-scene-camera/probe.mjs` to check 56 matching or contradictory camera phrases.
- Run `node docs/loops/046-scene-camera/path-probe.mjs` to check 20 independently authored path, subject, direction and landing cases.
- The actual H3 dry plans retained all five requested compositions in part A and both in part B. Both native Korean lines appear once in the appropriate part. Neither plan raised a camera warning. A browser loaded the exported scene link, displayed one route across both parts and resolved all four shot links.
- No new media was submitted or rendered for this review. The H3 checks inspect instructions and references. A new take would be required to measure camera motion on screen.

## Final result

The independent reviewer awarded 20/20 for each of the five areas in the frozen rubric, for a total of 100/100 with no critical finding. The editorial score for the castle scene remains 97/100. Both scores concern the storyboard and its implementation.

| Check | Result |
|---|---|
| Full server build and regression suite | 1,651 passed, 0 failed, 0 skipped |
| Skill lint | 17 rules passed across 39 skills |
| Camera family examples | 56/56 |
| Independent route and subject examples | 20/20 |
| Actual castle wording and deliberate errors | Four original paragraphs accepted, four alterations flagged |
| Historical 2A and 2B selections | File hashes match the prior selection manifest |

ASTRA_LOOP_RESULT: score=100 verdict=PASS p0=0 iter=2
