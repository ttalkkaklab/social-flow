## Target Verification Report — iteration 1

### Target
Build a 3D set composition guide (three.js) for each shot camera and send it with the real place image to `shot_image`. The goal is shot images with exact composition and character positions, at an adversarial score of 95 or more.

### Overall Score: 80/100

### Score Breakdown
| Criterion | Awarded | Max | Evidence | Refutation attempted |
|---|---|---|---|---|
| 1. C1–C5 reachable end to end | 35 | 35 | C1: `location-assets.js:27-39` (three.js build without Blender) and `location-guide.js`. C2: `location.ts:22` and `tools.ts:1364` add `match`, and `location-assets.js:599` dispatches it to `panelMatch`. C3: `storyboard.ts:3355-3376`, `3396-3400` (guide is Image 1, real panel second, back panels dropped first). C4: `storyboard.ts:3591-3613` (`guideCheck`), called at `:3658-3661`, warns and never refuses. C5: `location_set_recommended` at `storyboard.ts:3313-3318`, plus CLAUDE.md, skills and `location-assets.md`. | I looked for placeholder bodies and unreachable paths and found none. The `match` action is in both the zod schema and the tool enum. |
| 2. Objective gate | 20 | 20 | `npm run build` exited 0 when I reran it. `location-guide.test.mjs` passed 2 of 2. The parent reports `npm test` exit 0 with 1528 of 1528 passing. | I did not rerun the full suite. I rely on the parent's exit code and my own build and single-file run. |
| 3. Measured effect | 6 | 20 | `pilot.md` run 2 and `scores.json`. The new arm scores higher than the old arm in 2 of 3 shots (s0034: 0.272 vs 0.193; s0044: -0.024 vs -0.063). The overlay confirms figure positions only for s0034 (`overlays/sheet-s0034.jpg`). 20 × 1/3 rounds down to 6. | s0044 beats the old arm only between two near-chance values, and the pilot itself says the teacher's head sits outside the outline. s0036 loses on score. The s0034 overlay shows a wide hallway view where the guide shows a corner camera, so the camera is not matched there either. |
| 4. Tests C1–C4 | 10 | 10 | C1 and C4: `location-guide.test.mjs:20` (`compare` plus overlay) and `:?` (back camera). C2: `location.test.mjs:366` (`panelMatch`). C3 and C4: `location.test.mjs:350-352`, the without-Blender test. The `location_set_recommended` case covers C5. | I found one case per capability. |
| 5. Docs and directive consistency | 4 | 10 | See the two contradictions below; each costs 3. The D8 scan flags nothing outside CLAUDE.md's own quoted ban section, which is expected. Prose is English. | I searched `location-assets.md` for Blender-only statements that survive the new flow. |
| 6. Surgical scope | 5 | 5 | `git status` lists only location and storyboard code, `build-mesh.mjs`, tests, the named docs and the loop folder. | None found. |

### P0 Defects
1. Criterion 3 is below 20, and the rubric flags it as P0 below 20. The pilot gives 1 of 3 shots (6 points). In s0036 and s0044 the new arm drew the old arm's picture and ignored the guide camera (`pilot.md`, run 2 reading). The target's core claim, "exact composition and character positions", is not met in practice.

### P1/P2 Findings
1. `skills/storyboard/references/location-assets.md:120` still says build creates `source.blend` and that "Blender renders are the appearance authority". This contradicts the three.js-without-Blender flow at line 3. (-3)
2. `skills/storyboard/references/location-assets.md:238` still says "The fresh Blender start composition is visible" for the review page. The guide is now three.js by default. (-3)
3. `location-assets.md:132` ("Direct Blender location renders are available…") is acceptable in context, but line 278 ("opens that whole Blender set first") should be checked in the same pass.
4. The s0034 overlay shows the picture does not take the guide's corner camera, only the people's sides. `composition_off_guide` scored 0.272, which sits above the 0.25 warning threshold. The check therefore gives a pass on a picture whose camera has drifted, because the score reads edge recall and not camera.

### Fix Directives
1. Raise the pilot's measured effect (criterion 3, up to +14, clears the P0). The cause is that the text and the place picture outweigh Image 1.
   - Strengthen the guide lane in `server/src/storyboard.ts` around lines 3484-3490, for example by sending the guide with a flatter look or heavier role wording, or by moving the lock sentence to the front of the prompt.
   - Rerun the 3-shot pilot with the Codex tool and write `scores.json` and the overlays again. Each shot needs a higher score than the old arm and figure outlines that match in the overlay.
   - Consider a pilot guide whose camera the model can follow: the s0036 and s0044 guides use close, odd cameras that the model did not take.
2. Fix the Blender-only statements in `location-assets.md` at lines 120 and 238. Say that `build` also works through three.js (`preview.glb` alone) and that the guide image is shown. Check line 278 too (criterion 5, +6).
3. Make `composition_off_guide` catch camera drift, not only low edge recall. For example, compare the horizon or wall edges, or raise `warnBelow`, so s0036 and s0044 would warn. This supports directive 1 and shows the check can fail a picture that ignores the guide (`location-guide.js`, plus one test case).

### Recommendations
1. Run the D8 scan again after the doc edits. The CLAUDE.md hits are only the quoted ban section.
2. If the second pilot shows the image model cannot follow a guide with this tool at all, state that limit in `pilot.md` and CLAUDE.md (as `validity.md` already does in part) rather than claiming exact placement.

ASTRA_LOOP_RESULT: score=80 verdict=FAIL p0=1 iter=1