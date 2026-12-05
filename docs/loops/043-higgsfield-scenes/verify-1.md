## Target verification report — iteration 1

**Score 85/100. One critical defect.** A completed Higgsfield take can be replaced on disk and still appear as the selected, attached output of the original paid job.

| Criterion | Awarded | Max | Evidence and refutation attempted |
|---|---:|---:|---|
| Functional completeness | 32 | 40 | The managed entry point quotes the ordered storyboard, and execution requires approval of the named plan. The tests exercise two speakers and recover a job after a lost acknowledgement. I checked the subsequent delivery and attachment paths and reproduced two mismatches. Social Flow `server/src/video-routing.ts:739`, `:1688`, `server/test/video-routing.test.mjs:3067`, `:3084`. |
| Objective verification | 25 | 25 | The supplied gate logs record 1,509 Social Flow tests passing and 1,583 gateway tests passing with 193 skipped. I reran skill lint successfully, with 17 rules passing across 36 skills. Gateway `tests/conftest.py:35` creates a distinct PostgreSQL schema for each test. |
| Regression coverage | 11 | 15 | The tests cover credit ceilings, a wrong gateway origin, stale voice inputs, concurrent submissions, another token and a lost downstream reply. The Social Flow happy path ends at cached execution. It never selects or plays the delivered take through the storyboard. Gateway `tests/test_higgsfield.py:158`, `:210`, Social Flow `server/test/video-routing.test.mjs:3077`, `:3091`. |
| Project conventions | 9 | 10 | The route is registered in the gateway, the installed Social Flow bundle contains the receipt checks, and `git diff --check` passed in both trees. The existing storyboard reader only recognizes the other GenAI receipt format. Gateway `gateway/main.py:244`, Social Flow `server/dist/bundle.js:136488`, `skills/storyboard/references/video-production.js:115`. |
| Scope and safety | 8 | 10 | The gateway checks token ownership and workspace selection and commits a single database claim before the paid call. These checks survived the mocked concurrency test. A failure before that claim can still strand the local reservation. Gateway `gateway/higgsfield.py:169`, `:316`, `:323`, Social Flow `server/src/video-routing.ts:1717`, `:1977`. |

### P0 defect

1. **Storyboard selection and playback lose the connection to the delivered bytes.** Higgsfield records the downloaded SHA-256 in `job.result.content[].text → meta.sha256`. The storyboard reader checks only a `.astra-genai.json` sidecar and otherwise trusts the current file. In a read-only, in-memory production ledger, I replaced the clip at its original path while retaining the original job receipt. The reader returned the replacement hash, `selected=true`, `attachedShots=1`, and `scenePlayback` returned the replacement path. `video_status select_take` also validates against the displayed hash of the replacement. Social Flow `server/src/higgsfield-video.ts:163`, `skills/storyboard/references/video-production.js:115`, `:137`, `:141`, `:224`, `server/src/video-routing.ts:1893`.

### P1 findings

1. **A lower-resolution delivery passes verification for a 4K quote.** The installed `verifyHiggsfieldOutput` accepted an existing 736×1312, 15-second clip for a `4k`, `9:16`, 15-second request. It checks duration, aspect ratio and audio presence and never compares the measured dimensions to the approved resolution. Social Flow `server/src/higgsfield-video.ts:118`, `:164`.
2. **A known unsubmitted quote can strand its request.** If the approved submit never reaches the gateway, refresh returns `quoted`. Social Flow records `submission_unknown`, and subsequent execution refuses the existing request. A session that expires between approval and submit has the same visible result. The gateway checks the session before claiming the quote, reuses the old quote on replanning, and renews sessions only for jobs already submitted. Gateway `gateway/higgsfield.py:247`, `:316`, `:358`, Social Flow `server/src/video-routing.ts:1717`, `:1977`.
3. **An explicit silent storyboard can be quoted with generated audio.** The normal board extractor reads `visual.video.generateAudio`, but the Higgsfield planner takes the call option or defaults to `true`. For a dialogue-free card with `generateAudio:false`, the saved choice changes unless the caller repeats it. Social Flow `skills/_shared/video-selection.js:34`, `skills/_shared/scene-cast.js:93`, `server/src/video-routing.ts:968`, `server/src/higgsfield-scene.ts:115`.

### Fix directives

1. Bind the storyboard candidate, take-selection transaction and playback fallback to the recorded Higgsfield output digest. Test replacing a completed file before selection and after attachment. Recovery should restore the output from the same job.
2. Check native dimensions against the quoted model, resolution and aspect ratio before accepting the download. Add a lower-resolution, same-ratio fixture.
3. Allow explicit execution to resume the same approved, still-valid quote when the gateway confirms it is unclaimed. Make an expired unclaimed quote replaceable with a freshly priced plan that requires approval. Keep uncertain downstream claims single-submit.
4. Resolve generated audio from the approved storyboard before quoting. Cover a dialogue-free silent card and conflicting sound choices across a multi-shot scene.

ASTRA_LOOP_RESULT: score=85 verdict=FAIL p0=1 iter=1
