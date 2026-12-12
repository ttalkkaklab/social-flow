> The verifier's report on the build as it stood at iteration 3 (2026-12-12, tree `7bcb111fb9f750f5`), kept as written. Later iterations changed the code and the
> documents it quotes, so its line numbers and findings describe that build: [iter-3-summary.md](iter-3-summary.md) lists what followed.

## Target Verification Report - iteration 3 (loop 051 shot-video)
Overall score: 94/100. Gate for this loop is >=95 and p0==0, so the loop does not exit. P0 = 0.

| # | Criterion | Max | Awarded | Evidence |
|---|---|---:|---:|---|
| 1 | Contradiction-free contract (8 capabilities) | 35 | 30 | 7 of 8 proven (35*7/8 rounded down). Capability 6 is not proven, see below. |
| 2 | Documents match code | 15 | 15 | Sampled CLAUDE.md, README.md, the five skill pages that name `videoDirection.prompt/h3Pacing/...` (each carries a shot-video scope note) and the loop dir against the build. No contradiction found. |
| 3 | Objective gate | 15 | 15 | `HOME=$(mktemp -d) npm test --silent` exit=0, 1719 tests, 1719 pass, 0 fail (`<scratch>/v3/gate.txt`). |
| 4 | Tests cover new behaviour | 10 | 10 | Each capability has a test: owner/camera in `storyboard.test.mjs:1722-1746`, `shot_duration_required`/`shot_action_required` in `video-routing.test.mjs:1107-1111`, `takeSeconds` in `shot-video.test.mjs:64`, `scene-takes.test.mjs` per-unit key, picture inputs in `video-registry.test.mjs:6`, raise in `storyboard.test.mjs:1711`, `prompt_write` shot id in `episode-authoring-tools.test.mjs:110`. |
| 5 | Unmarked boards unchanged | 15 | 15 | I re-ran `replay.mjs` on the base build and the worktree: direction 342 lines, reviews 45, dry 894, plans 20 and 16 lines. `diff` gives 0 lines in all five. New code in `h3-scene.ts:193,508,589,639` is gated by `owner.shotUnit === true`, which only `shotCallView` sets (`shot-video.js:149`, reached only when `isShotVideo`). |
| 6 | Structure and naming | 5 | 4 | -1: the three call keys are stated twice, `SHOT_CALL_KEYS` (`skills/storyboard/references/shot-video.js:28`) and `.pick({prompt:true, emotion:true, sound:true})` (`server/src/msr-opening.ts:183`). Nothing ties the two. |
| 7 | No unrelated edits | 5 | 5 | `git status --short` lists 76 paths, all under `server/src|dist|test`, `skills/`, `CLAUDE.md`, `README.md` and `docs/loops/051-shot-video/`. |

Build check: `npm run build` in `server/` exited 0. Before and after, `git status --short | wc -l` was 76 and the tree hash was `7bcb111fb9f750f5` (matches the author's).

### Capabilities
| # | Proven | Probe and result | Bypass tried |
|---|---|---|---|
| 1 Ownership | yes | Dry `storyboard_apply` on scene 13 of a private raised copy: `oneTake`, `durationSeconds`, `sourceVideoPath`, `motionReferencePaths`, `action` and `audio` each gave "NOT written" with `shot_video_owner` or a violation. Schema refused `camera` and `shotUnit` on a scene. | `scene.parts` and `frames` via the schema are covered by the tests (`storyboard.test.mjs:1736-1746`). A scene `prompt` is stopped earlier by `authoring_out_of_order`, as the brief says. |
| 2 Camera work required | yes | `shot_icons` with no `move`: `shot_camera_required`. `shot_image` for a start frame, a guide frame, `role:scene_end` and a sibling shot with `frame:end` in an undirected scene 7: `shot_camera_required` in every case. `video_plan` for s0062: `shot_camera_required`. | I could not call `scene_camera_review` or `production_workflow` with valid arguments in my budget. Those two rest on `storyboard.test.mjs` and `video-routing.test.mjs:1101`. |
| 3 One shot, one call | yes, with a gap | `planVideo` with no `part`, with `A` and with an unknown id: `scene_shot_required`. With `part:'s0124'`: `shotIds:['s0124']`, one shot in `sceneRequest`, one start picture. `takeKey(3,'s0112')` returns `3-s0112`. | No fixture shot had a spoken line, so "the voice of the one speaker" was not reproduced. Attempts and approval per shot rest on the code and `scene-takes.test.mjs`. |
| 4 Readiness | yes | On a private copy with `duration` deleted from s0125, `videoDesign.after` from s0126 and `before` from s0127: `shot_duration_required`, `shot_action_required`, `shot_action_required`. s0124, untouched, gave `camera_review_required` (stale review). The statements are checked first (`video-selection.js:174`, before `verifyScene`), so the review does not mask them. | none found |
| 5 Length | yes | s0124 has `duration` 4.25. The plan has `sceneDurationSeconds` 5.1667, `frameCount` 124, `frames` 124 and the advice `shot_take_handle`. `video-catalog.json` equals the registry. Plan and wire frame counts agree on a 1..400 frame sweep (the 107 mismatches in `scratchpad/probe3.mjs` are the 124-frame minimum clamp and its seconds-to-frames rounding). | no trim function found |
| 6 Pictures | no | `server/src/video-registry.ts:75` and `storyboard-html-template.html:2959` read one table. But `imageGaps` (`structure-contract.js:1922-1935`) and `video-routing.ts:1087` fall back to an opening guide frame or `visual.frames.start` when `referenceImage` is missing. With s0127's `referenceImage` deleted, `imageGaps` returns `[]`. | I could not take that board to a plan: the camera review went stale as soon as the board was edited, so the gate that answered was `camera_review_required`. The fallback is a reproduced path, not a reproduced paid call, so I counted the capability 0. |
| 7 Raise | yes | `raiseToShotVideo` fixtures: part B `h3Pacing`, continuity and sound land on s3 and s4; a later part's `openingPositions` land on s3; the first part's positions land on s1; a second raise gives `shot_video_version`. Refused with `shot_video_raise_unsupported`: conflicting first-shot positions, part `promptDrafts`, part `fps`, part `frames.start` against a shot start, part `audio`. | I did not rerun the raise through a handler or the read-back after it. This rests on iteration 2/3 evidence and my module probes. |
| 8 Prompt | yes | `prompt_write` per shot id worked for s0128 (moving) and s0129 (held). A re-plan sent the stored prompt, and the review file for scene 13 was unchanged (first 200 characters only). Without a shot id, `scene_shot_required`. | none found |

### P0
None.

### P1/P2 findings
1. P2, capability 6: the start-image gate accepts a guide frame or `visual.frames.start` in place of `referenceImage` on a marked board (`structure-contract.js:1927-1934`, `video-routing.ts:1087`). `frameOwner`'s comment says every generated shot's picture is its `referenceImage` (`structure-contract.js:1911`). Reproduce with `<scratch>/v3/p8.mjs`.
2. P2: the camera cue and the camera sentence appear twice in a moving shot's one-shot prompt, even with no stored prompt (s0124, s0128, s0130, s0132: "Camera cue:" x2). A held shot says it once. Reproduce with `<scratch>/v3/pw3.mjs`. This is not scored by the rubric.
3. P2: the `video_plan` tool description (`server/src/tools.ts:5607-5610`) still says "A plan carries the whole scene... edit story_scene.videoDirection.prompt... edit shot directions and referenceContinuity". A scene-level prompt and `referenceContinuity` are refused on a marked board. The sentence before it covers the shot-video case, so the text conflicts with itself. It is not in the scope of criterion 2.
4. P2: a hand-written `STRUCTURE.scenes[].shotUnit:true` on a board without the marker would change `h3-scene.ts` prompts, since `h3-scene.ts:193` reads the flag without `isShotVideo`. The schema rejects the field on write, so it is reachable only by editing the file by hand.
5. P2: a plan on a speaking shot was not exercised, because scene 13 of the fixture has no lines (`<scratch>/v3/p3.mjs`).

### Fix directives (most valuable first)
1. Make the start-image gate on a marked board read `referenceImage` only: in `shotImage`, `imageGaps` and `video-routing.ts:1087`, drop the guide-frame and `frames.start` fallbacks when `isShotVideo`. Add one test with a guide frame and no `referenceImage` on a marked board (recovers capability 6, about 4 points).
2. Build the three-key list once. Export `SHOT_CALL_KEYS` from `shot-video.js` and have `msr-opening.ts` build `shotVideoDirectionSchema` from it, or add a test that the two lists are equal (recovers 1 point).
3. Reword the `video_plan` description in `tools.ts` for a marked board (non-scored, removes the self-conflict). Make `h3-scene.ts:193` read `isShotVideo(board) && owner.shotUnit`.
4. Optionally collapse the repeated camera sentences in a moving shot's prompt.

### Not checked
- No speaking-shot plan (voice sample binding and the one-speaker rule) was run.
- `scene_camera_review` `ready` and `production_workflow` completion were not called through handlers (arguments rejected in my budget). Capability 2's review and stage-completion gates rest on the author's tests.
- Per-shot attempt cap and `video_approve` per shot were not exercised (no video job created, by rule).
- The raised board's read-back after a raise through the built handlers was not re-run; I probed the raise module directly.
- The review page was not rendered in Chrome. The fixes in `storyboard-html-template.html` were read only.
- Doc sampling was a grep and read of key statements, not every line of every skill page.
- No unmarked fixtures of my own beyond the five replay lists and code reading of the new paths.

ASTRA_LOOP_RESULT: score=94 verdict=PASS p0=0 iter=3
