# Independent adversarial review, iteration 3

**96/100 · PASS · 0 P0**

The target was to apply adjacent H3 camera grouping to the plugin and the actual EP03 storyboard, with an independent score of at least 95 and zero P0 defects.

| Criterion | Score | Refutation attempted and evidence |
|---|---:|---|
| Function and real EP03 | 39/40 | Checked for duplicate shots, missing guides, misplaced dialogue, stale approvals and changes to existing jobs. `server/src/camera-groups.ts:116–193`, `server/src/video-routing.ts:1126–1216,2712–2748,2929–2945` and `skills/storyboard/references/shot-groups.js:18–34,93–117` cover grouping, approval and measured selection. EP03 `index.html:59,1712–1717` resolves all 29 scripts. Its production data and the preview agree on six shots, four calls and 972 frames. All seven required image hashes in the request probes match live EP03 files. Each original Korean line occurs once in its assigned section, with the inner thought before the spoken answer. The scene and shot captures show Korean labels and the mixed-delivery warning. |
| Full checks | 25/25 | The combined gate exited 0. The log confirms the grouped dispatch test, 1,805 passes, zero failures and 17 lint rules across 39 skills. |
| Regression tests | 14/15 | `server/test/camera-groups.test.mjs:5–59`, `server/test/video-routing.test.mjs:2692–2770`, `server/test/storyboard-html.test.mjs:1039–1045` and `server/test/verify-build-plan.test.mjs:105–107` exercise optimization, rejection, budget, mock dispatch, revision, shared review and assembly. The paired selection path through `videoStatus` lacks a direct media-backed test. |
| Conventions | 8/10 | Shared resolver in `scene-parts.js:41–45`, Korean UI in `storyboard-html-template.html:3430–3471`, built routes in `server/dist/bundle.js:164144–164153,175086` and paired guidance in `skills/generate-cut-videos/SKILL.md:25–46`. Some older handoff instructions conflict with the new grouping contract. |
| Scope | 10/10 | `git diff --check cd09a3ad`, byte comparisons of `scenes.js` and `approvals.json`, and state comparison excluding only `shotGroups` all exited 0. All 12 existing jobs and opening spend match the backup. No live submission. |

## Non-blocking findings

1. `skills/storyboard/SKILL.md:88,296` and `skills/prompt/SKILL.md:13` still require per-shot prompts for every shot. Qualify those instructions for unpaired rows and direct authors to `prompt_read.cameraGroups` for applied pairs. The reader removes grouped members from `videoPrompts` at `server/src/episode-authoring-tools.ts:141–157`.
2. `skills/storyboard/references/shot-groups.js:62–65` accepts two missing local axes as equal in an in-memory probe. Document or enforce the fallback evidence for spatial continuity when both are absent. The actual EP03 pairs have matching explicit axes.
3. Exercise `videoStatus` with a real local 24 fps fixture and assert refusal on missing or out-of-range cuts and frame-count mismatches. See [the follow-up manual check](iter-3-summary.md).

The evidence establishes request composition and exported review behavior. Render quality and audible delivery remain untested.

ASTRA_LOOP_RESULT: score=96 verdict=PASS p0=0 iter=3
