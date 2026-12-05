## Target verification report — iteration 2

**81/100, FAIL.** Three critical defects remain. I reproduced the default routing failure and misplaced dialogue against the committed Social Flow code. I made no paid calls or deployments.

| Frozen criterion | Awarded | Evidence and refutation |
|---|---:|---|
| Functional completeness | 29/40 | An explicit episode override reaches the live quote, binds approval and can deliver a verified take. The default project handoff fails for two models, and an authored prompt can move dialogue between shots. `server/src/video-routing.ts:737`, `server/src/video-routing.ts:1686`, `server/src/higgsfield-video.ts:154`, `skills/storyboard/references/production-mode.js:32` |
| Objective verification | 25/25 | Both supplied gates exited 0. Social Flow passed 1,509 tests and the isolated gateway passed 1,584 with 193 skipped. I reran skill lint, which passed all 17 rules across 36 skills, and confirmed the committed distribution had no working-tree diff. `/tmp/kokanee-hf2-js.log:2023`, `/tmp/kokanee-hf2-py.log:26` |
| Regression coverage | 11/15 | Tests cover stale input bytes, approval, credit ceilings, a lost acknowledgement, concurrent submission, expired sessions and a replaced output. The primary fixture constructs its own production settings, omitting the project handoff. Tests also miss misplaced dialogue and remapped access to completed receipts. `server/test/video-routing.test.mjs:77`, `server/test/video-routing.test.mjs:3068`, `server/test/video-routing.test.mjs:3116`, `tests/test_higgsfield.py:185` |
| Project conventions | 9/10 | The registry and installed distribution expose the new adapter through the project's gateway lane. Discovery metadata incorrectly reports that both endpoint frame types are unsupported, and the `video_status` description excludes Higgsfield refresh. `server/src/hosted-video-routes.ts:56`, `skills/_shared/video-catalog.json:1796`, `server/src/tools.ts:5564` |
| Scope and safety | 7/10 | The gateway verifies input hashes and exact credits, then commits a single paid claim before contacting the provider. Concurrent calls submit once. Cached receipts can disclose an old workspace's result after its delegation changes. `gateway/higgsfield.py:120`, `gateway/higgsfield.py:294`, `gateway/higgsfield.py:346`, `tests/test_higgsfield.py:207` |

### Critical defects

1. **The documented default fails on a newly created storyboard.** The real `project_settings.handoff` omits `engine` from `PRODUCTION.videoModel`. `resolveVideoChoice` then treats both `seedance_2_5` and `seedance_2_5_flash` as direct Seedance. In a read-only call through `handoff → resolveVideoChoice → validateModels`, both failed with `Unknown Seedance model`. The production forecast also returned `dreamina-seedance-2-0-260128` and its USD price key for all three Higgsfield models. An explicit Higgsfield shot engine raised `unknown video engine: higgsfield`. Legacy spending authorization consumes this forecast. `skills/_shared/project-settings.js:165`, `skills/storyboard/references/production-mode.js:32`, `skills/_shared/hosted-video-forecast.js:51`, `skills/produce/references/seedance-route.js:52`, `server/src/video-routing.ts:1563`.
2. **An authored prompt can move dialogue into the wrong shot.** I passed `composeHiggsfieldScene` a two-shot board. Its compiled timeline assigned “You came.” to shot 1 and “I stayed.” to shot 2. A prompt placing both lines under `Shot 2` passed validation and became `args.prompt`. The headings, sentence order and speaker names all passed because validation flattens dialogue across the scene. `server/src/higgsfield-scene.ts:275`, `server/src/higgsfield-scene.ts:284`, `server/src/scene-prompt.ts:379`.
3. **A cached receipt can expose a previous workspace's video.** The gateway checks ownership by token ID. When the token's workspace delegation changes, completed-quote submission replay returns the stored receipt, including its result URL, before checking the current delegation. A repeated quote request also returns a completed receipt without comparing its stored workspace to the new mapping. `gateway/higgsfield.py:169`, `gateway/higgsfield.py:192`, `gateway/higgsfield.py:267`, `gateway/higgsfield.py:339`.

### Other findings

- **P1.** The provider distinguishes a definite `submission_failed` result with zero submitted jobs from a lost acknowledgement. The gateway treats either as an uncertain submission when there is no job ID. Even a proven rejection therefore remains `submitting`, permanently retaining the local reservation until manual reconciliation. `gateway/higgsfield.py:350`, `gateway/higgsfield.py:362`, `gateway/higgsfield.py:388`.
- **P2.** The catalogue reports `openingImage:false` and `endingImage:false` for the adapter that sends `start_image` and `end_image`. The tool description also says other providers cannot refresh. `skills/_shared/video-catalog.json:1796`, `server/src/higgsfield-scene.ts:84`, `server/src/tools.ts:5564`.

### Fix directives

1. Preserve the selected Higgsfield engine through the project handoff, including existing snapshots and model-only shot records. Route production forecasting to the same provider and expose its live-credit requirement. Test the real handoff and both implicit and explicit shot settings for all three models.
2. Validate speaker, wording and order inside each numbered shot. Add a rejected case that moves a line across a shot boundary and an accepted case with two authored turns in one shot.
3. Apply the token's current workspace mapping to every cached receipt before returning quote metadata, job IDs or media URLs. Test remapping and removal after completion.
4. Persist a proven zero-submission rejection as terminal, with its provider reason. Keep ambiguous acknowledgements claimed. Test both outcomes and verify only one paid call.
5. Correct the catalogue's endpoint capabilities and the installed refresh description.

ASTRA_LOOP_RESULT: score=81 verdict=FAIL p0=3 iter=2
