> The verifier's report on the build as it stood at iteration 4 (2026-12-12, tree `42e77b1279021009`), kept as written. The loop exited on this report.
> What was done about its three minor findings after the exit is in [loop.md](loop.md), "After the exit".

## Target Verification Report - iteration 4 (loop 051 shot-video)

### Overall Score: 99/100

My tree hash matches the author's. `42e77b1279021009` was taken before and after `npm run build` in `server/`, with 76 changed paths each time. The build exited 0 and changed nothing, so `server/dist` is what `server/src` builds.

### Criterion table

| # | Criterion | Max | Awarded | Evidence |
|---|---|---:|---:|---|
| 1 | No contradiction inside the contract | 35 | 35 | 8 of 8 capabilities proven (table below) |
| 2 | Documents say what the code does | 15 | 15 | 102 backticked codes near shot-video wording in `CLAUDE.md`, `README.md`, `skills/**/*.md` and the loop directory were checked against `server/src` and the skill `.js` files. Only `camera_move_missing` is absent from the code, and it is a prior-directive sentence outside shot-video. Spot checks: take key `3-s0112`, 124 frames at 3 s and 158 frames at 6 s (17k+5), `shot_take_handle` text, `scene_shot_required` and the camera-review refusal. All hold. |
| 3 | Objective gate | 15 | 15 | `cd server && HOME=$(mktemp -d) npm test --silent` exited 0 (1720 tests, 1720 pass, 0 fail; log in `<scratch>/r4/npmtest.txt`). |
| 4 | Tests cover the new behaviour | 10 | 10 | Each capability has a test on its new path. For example: `shot_video_owner` in `storyboard.test.mjs`; `scene_shot_required`, `shot_duration_required`, `shot_action_required` and `shot_take_handle` in `video-routing.test.mjs`; `clipFrames` and `pictureInputs` in `video-registry.test.mjs`; the raise in `shot-video-raise.test.mjs`; `prompt_write` per shot in `episode-authoring-tools.test.mjs`. |
| 5 | Boards without the marker behave as before | 15 | 15 | I reran `replay.mjs` on the base build and on the worktree. Diffs are 0 lines in every mode: direction 342, reviews 45, dry 894, plans 20 and 16 lines, and the `v4-typed` plan (a `shotUnit` typed onto an unmarked scene) keeps its plan id. The typed flag also stays unread on the paths I traced: `partView` drops it, and `h3-scene` and `scene-cast` get a board that has already been through `partView`. |
| 6 | Module structure and naming | 5 | 4 | -1: "a shot's own call reads its start image alone" is implemented twice under two different markers. `structure-contract.js` `shotImage` keys it on `isShotVideo(win)`. `video-selection.js` lines 204 and 298 key it on `scene.shotUnit`. They can drift apart. |
| 7 | No unrelated edits | 5 | 5 | `git status --short` lists 76 paths, all under `server/`, `skills/`, `CLAUDE.md`, `README.md` and `docs/loops/051-shot-video/` (the new files are the loop directory, three new tests and two new reference modules). |

### Capability table

I ran every probe on private copies. Most went through the built `sf-call` runner. Where noted, the probe was a Node script over the `server/dist` functions.

| # | Proven | Probe and result | Bypass tried |
|---|---|---|---|
| 1 Ownership | yes | `storyboard_apply` dry runs on the raised copy refuse scene `h3Pacing`, `durationSeconds`, `camera`, `cameraRest` and `frames.start` (`shot_video_owner`). `story_scene` with `shotVideoVersion:1` on a marked board gives `shot_video_version`. `applyStoryboard` on an unmarked copy: a card newly given `cameraWork` gives `shot_camera_work`, and the control without it gives none. | A scene `prompt` is refused by the stage order first (`authoring_out_of_order`), as the brief says. I put `shotVideoVersion:0` through `story_sequence` (the schema rejects the key) and `story` through `storyboard_apply` (also rejected). I found no path that drops the marker. |
| 2 Camera work required | yes | On the raised copy `shot_icons` gives `shot_camera_required` for a missing or `null` move and `shot_camera_work` for a hold with no reason or an unlisted technique. `shot_image` for a shot and for `frame:"end"` in scene 7 gives `shot_camera_required`. `video_plan` on `ep03-speak` with the camera work removed gives `shot_camera_required`, and the placeholder review refuses to record `ready` (`camera_review_direction_missing`). | I tried the hold without a reason, the unlisted technique, `null`, and the end frame of an undirected scene. |
| 3 One shot, one call | yes | `ep03-mine` scene 13: `video_plan` with no `part` and with `part:"A"` gives `scene_shot_required`. `ep03-speak`: `s0111` sends the king's face with his voice plus Jinsu's face, not the princess, who is a bystander. `s0116` sends the princess with her voice plus Jinsu. Each prompt carries only that shot's line. The take key is `3-<shot id>`. | I planned a silent insert (`s0114`, no voice) and both speakers, and asked `prompt_write` for a scene-level and a part-letter prompt. I did not reproduce the per-shot attempt cap or approval through `video_approve` (no paid path). |
| 4 Readiness | yes | After refreshing the stage record and review as the brief describes, removing `duration`, the action state and the start image each gave `shot_duration_required`, `shot_action_required` and `shot_image_required`. Removing the camera work gave `shot_camera_required`, and the review refused `ready` before the planner was reached. | I moved the start image into `visual.frames.start`, `guideFrames` and a timed pin on the copy. In all three the planner gave `shot_image_required` and `imageGaps` named the shot. |
| 5 Length | yes | The `s0114` card runs 2 s and its take renders 5.17 s (124 frames), reported as `shot_take_handle`. `s0111` runs 3.75 s and renders 5.17 s. `s0116` runs 6 s and renders 6.58 s (158 frames). The card duration stays 2 s; nothing trims the take. | I checked that the `sceneDurationSeconds` field and the registry `clipFrames` agree on the 124-frame floor. |
| 6 Pictures | yes | The `video_catalog` output for the GenAI engine lists `pictureInputs` and `clipFrames`. The review page template reads `adapter.pictureInputs` (the template's table only names a lane). | The three misplaced start-image variants above. I did not render the page in Chrome. |
| 7 Raise | yes | I raised a fresh copy of `ep03-unmarked` through `story_scene` (104 shots from 37 calls, 428.5 s before, 433.75 s after). `storyboard_read` then reported `findings: []`. The raise wrote a start image to 0 shots, since this board stored none. | A no-op dry `storyboard_apply` on the raised copy gave `scene_location_conflict` (see P2 finding 1). I attribute it to patch semantics, which drop the scene row's `locationId`, not to the raise. |
| 8 Prompt | yes | `prompt_write` with `part:"s0126"` saved the prompt on the card. Scene 13 has no `videoDirection.prompt`, and its camera review is still `ready`. A later plan words the camera once: "Hold the camera fixed" in the held shot, one "camera cue" in the crane shot. | Writes with no `part` or with a part letter gave `scene_shot_required`. |

### P0 Defects

None.

### P1/P2 Findings

1. P2, unresolved: a no-op dry `storyboard_apply` of `{no:1, summary}` on the freshly raised copy reports 21 `scene_location_conflict` violations. Caveat: the same patch on the unmarked source stops earlier (`scene_reference_continuity`), so I have no base-build baseline. The conflict is on a bare `no`-and-`summary` patch that replaces the scene row. Adding `place` still leaves 20, and scene 4 on the raised copy conflicts the same way, so I think the cause is the write, not the raise. It deserves one check by the author with a full-row write on the base build.
2. P2: `server/src/storyboard.ts` prints "carries videoDirection.h3Pacing, which describe one whole-scene call", which is a subject-verb mismatch for a single key.
3. P2: the one-shot prompt of a multi-reference scene opens with "Shot 1 appearance" lines. They are accurate but add noise to a prompt that has a single shot.

### Fix directives, most valuable first

1. Remove the second start-image rule (-1, criterion 6): make `video-selection.js` lines 204 and 298 call the same predicate as `structure-contract.js` `shotImage`, so the "no stand-in" rule has one owner.
2. Recheck finding 1 with a full-row write on both builds, and record the answer in `loop.md`.
3. Fix the "which describe" wording (finding 2). It recovers no points.

### Not checked

- Review page rendering in headless Chrome. I only read the template's use of `pictureInputs`.
- The per-shot attempt cap, approval and selected take through `video_approve` and `video_execute`. I read `takeKey`, but did not run any paid or recording path.
- The raise on the 85 live boards. I relied on the replay's 0 diffs and the author's table, and did not rerun the in-memory raise.
- A full document read. Criterion 2 is based on the 102-code check and spot checks, not on every sentence.
- Every typed-`shotUnit` entry point (`video_plan` with and without `part`, speech preparation, approval rebuild). I ran `video_plan` replay and read the call sites, and did not run the others.

ASTRA_LOOP_RESULT: score=99 verdict=PASS p0=0 iter=4
