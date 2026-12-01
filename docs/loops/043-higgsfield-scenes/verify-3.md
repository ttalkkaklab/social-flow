## Target verification report — iteration 3

**86/100. FAIL. Two P0 defects.** I reviewed Social Flow `91ebfbdc` and gateway `38d431f5` against their respective `origin/dev` branches. The normal route can quote, approve, submit and recover a scene. An authored two-speaker prompt can lose both voice assignments, and the committed distribution failed its freshness check.

| Frozen criterion | Award | Refutation attempted and evidence |
|---|---:|---|
| Functional completeness | 32/40 | Confirmed scene selection and shot order, model-specific media roles, exact quote approval, job polling and verified take selection. Two independent planner fixtures exposed limitations in authored voice assignments and exact speech timing. Social Flow `server/src/video-routing.ts:737`, `server/src/higgsfield-scene.ts:275`, `server/test/video-routing.test.mjs:3129`. |
| Objective verification | 25/25 | The three checks named in this criterion passed. Social Flow reported 1,510 passing tests. I reran the three focused route tests and skill lint, both exit 0. Gateway reported 1,586 passed and 193 skipped, with per-test PostgreSQL schemas in `tests/conftest.py:35`. The separate distribution check failed, as recorded under project conventions. |
| Regression coverage | 13/15 | Tests exercise changed inputs, denied approval, lost acknowledgements, corrupted downloads, cross-token access and three concurrent submissions. The authored-prompt and exact-onset cases below passed through the planner without detection. Social Flow `server/test/video-routing.test.mjs:3086`, gateway `tests/test_higgsfield.py:186` and `tests/test_higgsfield.py:227`. |
| Project conventions | 6/10 | The registered adapter, versioned catalogue and gateway-owned credentials follow the project lanes. The installed bundle contains a different budget calculation from the committed source. Social Flow `server/src/hosted-video-routes.ts:56`, `skills/autoproduce/references/cost-preview.js:712`, `server/dist/bundle.js:104178`. |
| Scope and safety | 10/10 | Explicit plan approval, receipt-origin checks, token and workspace ownership, and the committed SQL claim protect the spending path. Three concurrent submissions produced one provider call in the gateway test. Social Flow `server/src/video-routing.ts:1686`, `server/src/higgsfield-contract.ts:60`, gateway `gateway/higgsfield.py:173`, `gateway/higgsfield.py:351`, `tests/test_higgsfield.py:224`. |

### P0 defects

1. **An authored prompt can discard pinned speaker identities before quoting.** In a fixture from the frozen commit, the composed prompt gave `@Audio 1` to `hero` and `@Audio 2` to `guest`. An authored prompt containing both original lines in their correct shots passed with zero audio labels and no warning. The gateway receives two `audio_references` entries containing only role and media ID. It cannot recover the speaker association from those entries. Preserve the two bindings in the rendered prompt or reject an authored prompt that omits them. Cover the case through `video_plan`. Social Flow `server/src/higgsfield-scene.ts:195`, `server/src/higgsfield-scene.ts:276`, `server/src/scene-prompt.ts:283`, gateway `gateway/higgsfield.py:294`.
2. **The committed distribution failed the CI gate.** The source reads `videoAuthorization.maxUsd` before the legacy budget. The shipped bundle reads only the legacy budget when `PRODUCTION` exists. CI check `46585510556` rebuilt the distribution and exited 1. Rebuild and commit the bundle after the final source change, then verify the resulting commit. Social Flow `skills/autoproduce/references/cost-preview.js:712`, `server/dist/bundle.js:104178`, `/tmp/kokanee-hf3-ci-failure.log:41`.

### P1 finding

An exact dialogue cue at frame 15 of a 24 fps scene was accepted as the text `At 0.625 seconds` with no finding. The storyboard schema defines that field as an exact onset, and the Higgsfield catalogue declares `frameAddressedNativeDialogue: false`. Report the shot, line and frame before quoting when an authored scene requires this capability. The existing generic scene-input check already makes that distinction. Social Flow `server/src/msr-opening.ts:31`, `skills/_shared/video-catalog.json:1795`, `server/src/higgsfield-scene.ts:239`, `server/src/scene-video.ts:331`.

ASTRA_LOOP_RESULT: score=86 verdict=FAIL p0=2 iter=3
