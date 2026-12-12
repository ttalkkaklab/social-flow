> The verifier's report on the build as it stood at iteration 2 (2026-12-11), kept as written. Later iterations changed the code and the
> documents it quotes, so its line numbers and findings describe that build: [iter-2-summary.md](iter-2-summary.md) lists what followed.

## Target Verification Report - iteration 2 (loop 051 shot-video)
Score 88/100, gate for this loop >=95 and p0==0 -> FAIL (p0 = 0). Probes in scratchpad/v2: probe-vr.mjs, raise-probe.cjs, replay outputs old-*/new-*.json, gate.log.
| # | Criterion | Max | Got | Evidence |
| 1 | Eight capabilities | 35 | 30 | 7 of 8 proven, 35*7/8=30.6 -> 30. Capability 7 refuted (below). |
| 2 | Documents | 15 | 9 | CLAUDE.md:65 (refuses "an ending picture") contradicted by raise dropping a part's frames.end (-3); README:1350 tells the author to write scene videoDirection opening positions and one request per scene, which a marked board refuses (sceneCallFields) (-3). |
| 3 | Objective gate | 15 | 15 | HOME=$(mktemp -d) npm test --silent: exit 0, 1719 pass, 0 fail (gate.log, gate.exit). |
| 4 | Tests per capability | 10 | 10 | every capability has a test on its new path (shot-video.test.mjs:25,38,46,61; shot-video-raise.test.mjs:22,51; video-registry.test.mjs:6; storyboard.test.mjs:1711-1732; video-routing.test.mjs:1093; episode-authoring-tools and scene-camera-review additions). The raise tests do not cover the gaps in C7. |
| 5 | Unmarked boards unchanged | 15 | 15 | replay.mjs old (8a191247 build) vs worktree, run by me after the last edit: plans (5 boards, 7 plans; 1 second-workspace board), direction (85 boards), reviews, dry (85 boards): 0 diff lines in all five (byte-identical files). Unmarked H3 and LTX fixture plans (probe PROBE5): everything but `id` identical; `id` differs between two runs of the SAME build (temp path in the hash), so fixture ids prove nothing and the replay ids (real paths) carry the claim. |
| 6 | Structure/naming | 5 | 4 | -1: the hold-needs-reason rule lives in msr-opening.ts shotCameraWorkSchema and in scene-direction.js statedCameraWork; the shot-call key list in msr-opening.ts and shot-video.js SHOT_CALL_KEYS (guarded by a test, still two places). |
| 7 | No unrelated edits | 5 | 5 | git status --short: 58 paths, all under server/src|dist|test, skills, CLAUDE.md, README.md, docs/loops/051-shot-video. |
### Capabilities
| # | Proven | Probe and result |
| 1 Ownership | yes | story_scene raise on a raised board -> shot_video_version (handler). Gate tests storyboard.test.mjs:1711-1731. I did not re-run iteration 1's 20 bypasses. |
| 2 Camera work | yes (caveat) | Handler: shot_icons without move and move:null -> shot_camera_required; move {id:camera.static} -> shot_camera_work "reason: Required"; moving move without reason -> refused; camera.bogus -> shot_camera_work. video_plan on an undirected shot -> shot_camera_required. Fixture: bogus, reason-less, whitespace-reason, string and no-technique cameraWork -> camera_review_direction_missing on save and shot_camera_required on plan. shot_image on scenes 1 and 3 stops at blender_previz_required before the camera check; I could not reach story_order by handler (only iconGaps by test, storyboard.test.mjs:1720). Possible gap: iconGaps runs only for frame start, and the camera review gate only inside an episode, so frame end on a board outside an episode is unchecked (not exercised). |
| 3 One shot one call | yes | video_plan without part -> scene_shot_required (handler). Fixture: part s1 cast [hero], s2 cast [guest]; hand-typed h3Pacing, durationSeconds, oneTake, audio, keyframes, referenceContinuity, camera, action, sourceVideoPath, motionReferencePaths, stagedAction, fps on card.videoDirection -> prompt, frames (175) and take length (7.29 s) identical to baseline. Scene-level videoDirection.emotion never reaches the call (SCENEEMO absent from prompt). |
| 4 Readiness | yes | shot_duration_required / shot_action_required / shot_camera_required tested in the gate (video-routing.test.mjs:1101-1111); camera review does not mask them (save refuses first). Not re-probed by hand. |
| 5 Length | yes | 168 frames -> 175, 72 -> 124 on H3; sceneDurationSeconds 7.2917 = 175/24; no trim. |
| 6 Pictures | yes | referenceImage removed -> shot_image_required: s1 (PROBE6). Table equality by video-registry.test.mjs:6 only. |
| 7 Raise | NO | raise-probe.cjs, plain board, built skills module. Values a call states vanish with no placement, report or refusal: (a) parts[].frames.end ('e.png') on part B: raise OK, scene and cards carry none; (b) parts[].entryTransition {dissolve}: dropped; (c) part videoDirection fps 30 and dialogueVoice model_generated: dropped, the scene's fps 24 / reference voice stays (a paid call would use the other voice lane); (d) scene videoDirection action and camera keys: dropped; (e) call group action/opening/closing on a shot that already states its own: dropped, only statesPlaced counts what was placed; (f) a scene with continuity and no cards: TypeError 'Cannot set properties of undefined'; (g) a part whose from id is missing: slice(-1) garbage, no refusal. unplacedInputs checks scene.frames.end only, not parts[].frames.end. The schema allows (a), (b), (c): scenePartsSchema storyboard.ts:283-288. Refused correctly: oneTake over several shots, closingReference, prompt, audio, card h3Pacing. |
| 8 Prompt per shot | yes (test only) | prompt_write handler call needs expectedBoardRevision/expectedSha256; I did not complete it. Counted on episode-authoring-tools.test.mjs (gate green). |
### P0
None.
### P1/P2
P1-1 shot-video-raise.js:49-58 unplacedInputs and :63-120 raiseScene drop values (a)-(d). Capability 7 and CLAUDE.md:65 both say each value moves or the raise refuses.
P1-2 raise (e): own states win, the call's value is dropped unreported. Report the dropped values or refuse.
P2-1 raise (f), (g) crash or garbage on malformed boards.
P2-2 Scene emotional arc is kept on the scene (CLAUDE.md:18) but no call reads it; the raise folds each call's emotion into it, so the opening sentence a call used to send now comes from view.subject or the action.
P2-3 storyboard-template.md:79 "one request per scene or generation part" has no shot-video caveat.
P2-4 shot_image frame end skips iconGaps (see C2 caveat).
### Fix directives
1. shot-video-raise.js: refuse (shot_video_raise_unsupported) parts[].frames.end, parts[].entryTransition (or place it as the first shot's transitionCue), part fps/dialogueVoice that differ from the scene, and scene videoDirection action/camera; add the part-level keys to unplacedInputs; add tests with parts. Unlocks C7 (+4 criterion 1) and removes -3 on criterion 2 (CLAUDE.md:65).
2. Report or refuse call states dropped because a shot states its own; guard zero-card scenes and a part from id not in the scene. Hardens C7.
3. README.md:1350 and storyboard-template.md:79: state the per-shot form for a shot-video board (opening positions on the shot, one request per shot). +3.
4. Make shotCameraWorkSchema and statedCameraWork share one reason rule or add a test that ties them (+1).
### Not checked
shot_image story_order by handler; production_workflow complete by handler (needs begin); prompt_write handler; review page in Chrome; video_catalog tool output; iteration 1's ownership bypasses re-run; shot_image frame end on a non-episode board; dist built from current src (not rebuilt, read-only).
ASTRA_LOOP_RESULT: score=88 verdict=FAIL p0=0 iter=2
