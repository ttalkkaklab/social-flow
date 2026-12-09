## Target Verification Report — iteration 1

Target: implement section 6 of the EP03 camera analysis (four states, micro moves with a derived end guide, model wording, Blender staging and measurements, report-only findings, guidance).

I found no way to refute any of the eight capabilities. I found no compatibility counterexample and no target-blocking defect. Two lesser findings and three limits are listed below.

### Score: 100/100

| Criterion | Awarded | Max | Evidence |
|---|---|---|---|
| Functional completeness | 40 | 40 | All eight capabilities reachable through public handlers or tools (attempts 1–29 below). |
| Objective gate | 20 | 20 | `(cd server && HOME=$(mktemp -d) npm run check)` exit 0, 1695 tests, 1695 pass, 0 fail. |
| Tests cover the new behavior | 15 | 15 | 8 of 8 capabilities have a case in their module's own file. Against the committed (HEAD) build, `scene-direction.test.mjs` fails 4 of 4 and `camera-guide.test.mjs` and `video-prompt.test.mjs` fail to load. The new case in `storyboard-html.test.mjs` (camera tab) fails at HEAD, and so do the new `location.test.mjs` micro-staging case and the existing "sheet rigs…" animatic case. |
| Compatibility | 10 | 10 | 16 version-1 variants (8 unversioned boards, 8 with explicit `sceneCameraVersion: 1`): identical plan ids, prompts and errors on the committed and working builds. The committed build run twice gave identical ids, so the comparison is valid. |
| Conventions | 10 | 10 | skill-lint "17 rules hold across 39 skills". `git diff --check` clean. No banned Korean ending in any changed document outside the CLAUDE.md rule section. The Korean in the diff is bilingual review-page labels, one test assertion of them, and a Korean gloss in a directing-grammar table that already uses glosses. Each new test file matches a module. The check build ran inside the gate and added no new `server/dist` file. |
| Scope | 5 | 5 | Every changed file serves the feature or its verification. `reports/` and `research_notes/` are untracked and excluded. |

### Executed break attempts

All attempts ran on temporary copies or synthetic episodes. Nothing was committed, no generation was called, and no live episode was touched.

| # | Attempt | Observed | Verdict |
|---|---|---|---|
| 1 | 16 version-1 variants, both builds, plan and dry-run write: LTX and H3, plain, policy, full move, stored; Seedance image; explicit and unset version | Plans identical. Only dry-run difference is added report-only `camera_*` lines. | held |
| 2 | Committed build run twice as a control | Byte-identical output. | held |
| 3 | Plan then approve 5 states × 4 engines on a version-2 board (Seedance 2.5, Seedance 2.0, Veo, LTX API): locked, hold, unset, micro push, micro pull, micro truck | Locked and hold give the same static sentence. Unset gives no camera sentence. Seedance 2.5 reads "slightly". Seedance 2.0, Veo and LTX read the plain verb plus "Closing frame…". All 20 plans approved. | held |
| 4 | Pull-back wiring | The shot opens on the crop (`sourceImagePath`), lands on `opening.png`, and `requiredPictures` carries both guide roles. | held |
| 5 | Parts scene: part A micro push on s1, part B micro pull on s2, plan and approve | Part B opens on the s2 crop. Both approved. | held |
| 6 | Crop geometry on 63×35, 640×360 jpg and 2×2 images, scale 0.9, 1.01 and 1.1 | Output size equals input size in every case. | held |
| 7 | Picture replaced after the crop was recorded | The crop and its recorded source hash follow the new picture. The record is removed when the picture is removed. | held |
| 8 | Fresh story-first board write | `sceneCameraVersion` is 2. | held |
| 9 | Hold and move on a nonexistent beat | Refused with `scene_camera_beat`. | held |
| 10 | Micro handheld with a scale | Refused at the schema. | held |
| 11 | Micro truck with no scale; scales 1.01, 1.10 and 0.90 | Accepted. | held |
| 12 | Same beat as a move and as a hold | Refused with `scene_camera_conflict`. | held |
| 13 | `cameraRest` typo and a hold with no reason | Both refused at the schema (covered by the shipped test; one throw seen in a probe). | held |
| 14 | `sceneCameraVersion: 1` through `story_scene` | Refused. | held |
| 15 | Lower or delete the version through `storyboard_apply` | Refused with `scene_camera_version`. | held |
| 16 | Raise 1 to 2 through `storyboard_apply` globals | Allowed and kept (a public raise path). | held |
| 17 | Smuggle `cameraRest` or a micro move into a version-1 board through `storyboard_apply` | Refused (threw). | held |
| 18 | Raise through `story_scene` with `sceneCameraVersion: 2` plus states | Written, version 2. | held |
| 19 | `story_scene` with `sceneCameraVersion: 2` on a version-2 board | Written (a no-op raise). | held |
| 20 | `storyboard_read` on a version-2 board with hold, unset and micro beats | `sceneCameraPlans` gives `["hold","unset","micro"]` and `cameraAdvice` gives `camera_move_unset`. | held |
| 21 | H3 stored prompt: `prompt_read`, `prompt_write`, then plan | Stored blocks carry H3 wording. | held |
| 22 | H3 stored prompt, then edit the micro sentence out of the stored prompt | Plan refused with `scene_camera_stale`. | held |
| 23 | H3 stored prompt, then swap the micro sentence for a static sentence | `scene_camera_stale`. | held |
| 24 | H3 stored prompt, then append a static sentence to the unset shot | `scene_camera_stale`. | held |
| 25 | H3 stored prompt, then change the amplitude adjective | `scene_camera_stale`. | held |
| 26 | Advice versus plan id | The report-only advice stays out of `warnings` and `directionWarnings`, and out of the plan id. | held |
| 27 | Source check of `microCameraWording` and the staging branch in `location-assets.js` | LTX and Veo take no adjective. A micro dolly ends at `target + (start − target) / scale` with smooth interpolation. | held |
| 28 | Tool descriptions | `story_scene`, `storyboard_scene` and `storyboard_apply` name micro and `cameraRest`. | held |
| 29 | Skills, references, agent and README | All carry the four states. `compose-blender` and `produce` mention micro only. | held |

### P0 defects

None.

### P1/P2 findings

1. **Advice on a version-1 board names fields the board cannot take.** The `camera_hold_unreasoned` text says "Give the reason in directionDefaults.cameraHolds… `cameraRest` 'unset'", but a version-1 board refuses both until `story_scene.sceneCameraVersion: 2` is run. Reproduce with `probe_v1.mjs`, dry-run of `ltx_plain`. No rubric criterion covers this.
2. **H3 stored-prompt duplication (possibly older than this change).** After `prompt_write` on an H3 scene, a shot paragraph repeats its camera sentence: once in the `[Storyboard camera]` block, once in the planner's paragraph, and a third time on a micro shot after "Close-up, at eye level." I did not run the committed build to see whether a full move already did this, so I can't say whether it predates this change. No test or code path I ran fails because of it.

### Fix Directives

None are needed to meet the 95 bar. Optional, in order:
1. In the `camera_hold_unreasoned` advice text (`scene-direction.js`), name `sceneCameraVersion: 2` when the board is at version 1.
2. Check whether the stored-H3 camera duplication exists on the committed build for a full move. If it does, leave it.

### What I could not verify

- Higgsfield: my fixture refused with `scene_speech_route`, so I read the source and ran no plan. It passes `microCameraWording(undefined, model)`.
- The real Blender render: I did not run it. The gate's `location.test.mjs` run passed, including its real-Blender case.
- Whether a video model follows the wording or the crop. No take was rendered.
- The optimizer's claim that recording `visual.cameraGuide` leaves the camera review revision unchanged. I did not re-run it.
- LTX stored prompts: `prompt_write` on LTX fails with `scene_camera_scope` unless the draft has `[Shot N]` paragraphs. The optimizer's own test doesn't write an LTX stored prompt either, and I did not check whether a version-1 board fails the same way at HEAD.

Files (probes in the verifier's session scratchpad, not in the repository): `probe.mjs`, `probe_v1.mjs`, `probe3.mjs`, `probe4.mjs`, `probe5.mjs`, `probe6.mjs`.

ASTRA_LOOP_RESULT: score=100 verdict=PASS p0=0 iter=1
