> The verifier's report on the build as it stood at iteration 1 (2026-12-11), kept as written. Later iterations changed the code and the
> documents it quotes, so its line numbers and findings describe that build: [iter-1-summary.md](iter-1-summary.md) lists what followed.

## Target Verification Report - iteration 1 (loop 051 shot-video)

### Overall Score: 62/100  (gate for this loop: >=95 and p0==0 -> FAIL)

| # | Criterion | Max | Awarded | Evidence |
|---|-----------|----:|--------:|----------|
| 1 | Eight capabilities, no contradiction | 35 | 21 | 5 of 8 proven (1,3,4,6,8); 35*5/8=21.9 -> 21 |
| 2 | Documents match code | 15 | 9 | 2 doc statements contradict the build (-6); all 29 new snake_case codes in docs exist in src |
| 3 | Objective gate | 15 | 15 | `HOME=$(mktemp -d) npm test --silent` -> 1717 pass, 0 fail, exit=0 (I ran it) |
| 4 | Tests per capability | 10 | 10 | each capability has a test on the new path (table below) |
| 5 | Unmarked boards unchanged | 15 | 0 | not proven by me (see below); partial evidence is positive |
| 6 | Module structure and naming | 5 | 2 | -1 duplicated rule, -1 misleading/dead export, -1 name clash |
| 7 | No unrelated edits | 5 | 5 | every changed path is under server/src|dist|test, skills, CLAUDE.md, README.md, docs/loops/051 |

### Capabilities
| # | Capability | Proven | Enforcing | Test | My bypass and result |
|---|-----------|--------|-----------|------|----------------------|
| 1 | Ownership | yes | storyboard.ts:1846-1860, shot-video.js:41 | storyboard.test.mjs:1711-1731 | 20 dry `applyStoryboard` bypasses on a copy of the raised ep03: durationSeconds, h3Pacing, audio, camera, oneTake, sourceVideoPath, motionRef, frames.end, cameraRest, cameraHolds, cameraMoves via `structure`, marker dropped or set to 2 -> all `shot_video_owner`/`shot_video_version`. Camera work on the unmarked copy -> refused. Only gap: P2-1. |
| 2 | Camera work required | NO (unverified) | storyboard.ts:3722, :4083 (iconGaps), video-selection.js:174, production-workflow.ts:174, scene-camera-review.ts:287 | shot-video.test.mjs:37,45, storyboard.test.mjs:1718, production-workflow.test.mjs:145, scene-camera-review.test.mjs:48 | `video_plan` without camera work -> `shot_camera_required` (reproduced). I could not drive `shot_icons`/`shot_image` on my copy (`project_setup_required`, cause not found). No test asserts the `shot_image` refusal (grep "no camera work" in server/test: 0 hits). Counted 0 for lack of reproduction. |
| 3 | One shot, one call | yes | shot-video.js:110-136, scene-parts.js:177 | video-routing.test.mjs:1093, scene-takes.test.mjs:33 | no `part` -> `scene_shot_required`; part 'A' -> same; two speakers in one shot -> `shot_multiple_speakers`; hand-injected scene prompt/durationSeconds/parts/frames.end ignored by the plan (plan carried only that shot). Bystander shown in a shot goes into cast (see P1-3). |
| 4 | Readiness | yes | shot-video.js:64-71 | shot-video.test.mjs:45, video-routing.test.mjs:1101-1111 | duration 0, "3", blank action -> named codes. Number-typed action -> raw TypeError (P2-2). |
| 5 | Length | NO | video-routing.ts:862-864, shot-video.js:78 | video-routing.test.mjs:1125-1130 | Registry/plan grid agrees (catalog snapshot == `videoCatalog()`; 0 idempotence mismatches over 1..400 frames). But a shot card carrying `videoDirection.h3Pacing:{seconds:3}` plans a 5.17 s take for a 7 s shot while the `durationSeconds` twin is ignored: P1-1. |
| 6 | Pictures | yes | storyboard.ts:4083, video-registry.ts:257 | video-registry.test.mjs:6 | shot with no `referenceImage` -> `shot_image_required: s1`. page and `video_catalog` read `pictureInputs` from the same JSON (equal to registry). |
| 7 | Raise | NO | shot-video-raise.js:37-84 | shot-video-raise.test.mjs:22,47 | P1-2: `referenceContinuity` (opening/bridge/closing) and `oneTake` vanish silently. |
| 8 | Prompt per shot | yes | episode-authoring-tools.ts:167-182 | episode-authoring-tools.test.mjs:93 | scene-level prompt write refused (`scene_shot_required`); shot prompt saved after a `ready` review keeps the review current (test passes; my own save path did not reach staleness). |

### P0 defects
None. (No P0-flagged criterion failed in a way that submits a paid call for the wrong unit; gate exit 0; I found no unmarked-board difference.)

### P1/P2 findings
P1-1 (cap 5) Reader accepts what no writer allows. `shotCallDirection` spreads `...own` (card.videoDirection) unfiltered, shot-video.js:101, while the writer schema `shotVideoDirectionSchema` (msr-opening.ts:176) is strict to {prompt, emotion, sound, openingPositions}. Probe (test harness copy of video-routing fixture, marked board, s1 duration 7 s): `f.board.SCENES[0].videoDirection={h3Pacing:{seconds:3}}` -> `PLAN ... sec=5.1666` (shot is 7 s; a 7 s plan was `sec=7.29`). Same hand-edit with `durationSeconds:3` is ignored, `oneTake:true` ignored. `storyboard_apply` refuses all of them (`unrecognized_keys`), so only a hand-edited or raised-from-legacy file reaches it; but the raise (shot-video-raise.js:57 `...card.videoDirection`) copies the legacy card's keys across, so a legacy card with h3Pacing keeps it. Fix: build the call direction from `SHOT_DIRECTION` only.
P1-2 (cap 7) Raise drops call inputs silently. Probe (`node probe6.mjs`): scene with `referenceContinuity:{opening:'OPENING STATE',bridge:'BRIDGE',closing:'CLOSING STATE',groups:[...]}`, shots without `videoDesign` -> raised scene has no referenceContinuity, shots have no `videoDesign`, report lists nothing (`undecided:["s2"]` only). On the 104-shot bench board the 37 `referenceContinuity` values survive only because every shot already had `videoDesign`; that is not guaranteed. `oneTake` is dropped the same way (CALL_DIRECTION, shot-video.js:24, is stripped at shot-video-raise.js:74 without being placed or refused). Contract says "moves each value to exactly one shot or refuses". Fix: put `referenceContinuity` states into missing `shot.videoDesign` of the first/last shots or add it to `UNPLACED`.
P1-3 (docs, cap 3) CLAUDE.md "People in the frame" says "a GenAI scene's video call references only those with a voiced line ... the video call references neither [bystanders nor extras]"; "Scene production (2026-11-23)" says "the scene sends no picture of them". On a shot-video board the shot call carries "pictures of the people it shows" (CLAUDE.md shot-video section; scene-cast.js:132). Probe: marked shot with `visual.bystanders:['guest']` plans `cast=["hero","guest"]`. Neither paragraph says it applies to boards without the marker.
P2-1 `sceneCameraVersion: 0` beside the marker is accepted (probe `sceneCameraVersion0` -> `[]`; storyboard.ts:1848 uses truthiness). Value 1 or 2 is refused.
P2-2 Raw TypeErrors where a named refusal is expected: `cameraWork:{}`, `{reason:'x'}`, `{technique:'camera.bogus',...}` or a string saved on a card makes the camera-review/save path throw `Cannot read properties of undefined (reading 'trim')`; number-typed `videoDesign.action` makes `unstatedCall` throw `card.shot?.videoDesign?.[state]?.trim is not a function` (shot-video.js:69). `missingCameraWork` tests only truthiness (shot-video.js:57), so `{}` counts as stated.
P2-3 `shot_image` camera gate is board-wide (`iconGaps(win)`, storyboard.ts:4083): one shot with no camera work blocks every shot's image. Documented as "by shot_image (story_order)", not as board-wide.
P2-4 `video_plan` accepts `camera.static` with no reason (probe A staticNoReason -> PLAN); CLAUDE.md says that is "reported" (`camera_hold_unreasoned`), which is true, but the shot-video section also says "Nothing is left to the model", so the hold with no reason is weaker than the text suggests.
P2-5 (cap 7) Raise lengthens shots: bench board 428.5 s before, 433.75 s after (SHORTEST_SHOT_SECONDS=2). Reported in `secondsBefore/After`; fine, noted.

### Criterion 5 (what I did and did not establish)
- Dry `applyStoryboard {scenes:[]}` findings, old build (`old-build/server/dist`) vs new, on 9 unmarked episode copies (ep01-*, ep02-*, ep03-unmarked, 3 dot-prefixed): findings identical on all 9 (sets compared line by line).
- `readStoryboard` full JSON on ep03-unmarked: `diff` shows only `modulePath`, `loadedAt`, `loadedModuleSha256`, `diskModuleSha256` (build identity). The per-board hash differs on all 9 only for that reason.
- NOT established: plan-id equality. Two runs of the same build already differ (fixtures embed timestamps), so my fixture cannot show equality; I did not replay the 7 saved H3 plans; I did not compare signed direction or review revisions. All-or-nothing rule, so 0 until the replay is re-run by the parent and cited. I have no evidence of a difference.

### Fix directives (ordered by score impact)
1. shot-video.js `shotCallDirection`: replace `...own` with a pick over `SHOT_DIRECTION`, and drive `shotVideoDirectionSchema` (msr-opening.ts:176) from the same list (or assert equality in a test). Unlocks cap 5 (+4) and removes the duplicate rule (+1 on #6).
2. shot-video-raise.js: place or refuse `referenceContinuity` and `oneTake`; add a raise test with shots that lack `videoDesign` (cap 7, +4).
3. Add a `shot_image` test on a marked board with a camera-less shot and a story_order assertion, and make the gate per shot or say board-wide in CLAUDE.md/storyboard SKILL; reproduce `shot_icons` and `shot_image` in the loop evidence (cap 2, +4).
4. Fix the two CLAUDE.md paragraphs (People in the frame; Scene production) to say "on a board without the marker" (+6 on #2).
5. Re-run the plan-id/direction/review replay in the parent and record counts in loop.md (+15 on #5).
6. Rename `SHOT_DIRECTION` in shot-video.js (collides with `window.SHOT_DIRECTION`, the shot-direction.js global) and remove unused exports (SHARED_DIRECTION is read only inside the module) (+2 on #6).
7. Make `missingCameraWork`/`unstatedCall` validate the shape (technique string) and `sceneCameraVersion !== undefined` in storyboard.ts:1848; turn the TypeErrors into named refusals.

### Not checked
`shot_icons` and `shot_image` handlers on a marked board (setup error), review-page rendering in Chrome, `video_catalog` tool output, approval/attempt keys beyond reading scene-takes, `video_approve`, the 7 saved-plan replay, signed-direction and review-revision equality, README and tool-description sentences beyond the token scan.
Probes: `<scratch>/{probe1,probe3,probe5,probe6,probe7,probe8}.mjs`, `t/server/test/probe.test.mjs`.

ASTRA_LOOP_RESULT: score=62 verdict=FAIL p0=0 iter=1
