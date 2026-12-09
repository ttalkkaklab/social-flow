# Target Verification Report — iteration 2

**Target:** implement section 6 of the EP03 camera analysis (four camera states, micro moves with a derived end guide, model wording, Blender staging and measurements, report-only findings, guidance) in the social-flow plugin.

I found no way to refute any of the eight capabilities, and no compatibility counterexample. There is no blocking defect. I found four lesser findings, and one capability (5) is only partly reachable on one route, as set out below.

## Score: 100/100

| Criterion | Pts | Evidence |
|---|---:|---|
| Functional completeness | 40/40 | Capabilities 1 to 8 each ran through the public handlers (the matrices, probes p1 to p10, and `storyboard.js`). Capability 5 is partly reachable on one route. |
| Objective gate | 20/20 | `(cd server && HOME=$(mktemp -d) npm run check)` exit 0, 1698 tests, 1698 pass, 0 fail. skill-lint "17 rules hold across 39 skills". `git diff --check` clean. `git status --short server/dist` is identical before and after the gate. |
| Tests | 15/15 | See the test note below. |
| Compatibility | 10/10 | Real boards, a synthetic version-1 board through the story writers, and version-1 scenes on four routes all match the committed build (attempts 21 to 23). |
| Conventions | 10/10 | The Korean text in the diff is the bilingual review-page labels plus one test asserting them, and one Korean gloss in a directing-grammar table row. A scan of the changed documents for the banned endings found nothing outside `CLAUDE.md`'s own rule section. Each new test file matches a module. `dist` is in step because the gate's build step ran and left the tree unchanged. |
| Scope | 5/5 | Every changed file serves the feature or its verification. The untracked `reports/` and `research_notes/` are excluded as instructed. |

**Test note.** Each capability has a case in an existing or new test file that would fail on the committed build:

- Capabilities 1 and 7: `scene-direction.test.mjs` (new module) and `storyboard.test.mjs`.
- Capability 2: `storyboard.test.mjs` (a fresh board's version was 1 at HEAD and is 2 now).
- Capability 3: `video-prompt.test.mjs` and `video-routing.test.mjs`.
- Capability 5: `camera-guide.test.mjs` (new module) and the new "micro pull-back on the first speaking shot" case in `video-routing.test.mjs`.
- Capability 6: `location.test.mjs`.
- Capability 8: `storyboard-html.test.mjs`.
- Capability 4: `scene-prompt-profile.ts` has no test file of its own, so the wording is asserted in `video-prompt.test.mjs` and `video-routing.test.mjs`. I counted that as covered.

**Capability 5, plainly.** The derived landing picture is a real reference on Seedance reference scenes (2.0 and 2.5), Higgsfield scenes, H3 scenes, and one-shot Seedance, Veo, LTX API and MiniMax image takes.

On the GenAI LTX scene it is `board_only`. The plan's required pictures carry the opening and `camera-start-1`, but no `camera-end-2` for a push-in. For a pull-back the shot opens on the crop, but the landing travels in words only. The wording is kept and nothing is refused, and the docs say so. A reader could call this "partly reachable"; I awarded the full 5 because the adapter cannot send an ending.

## Executed break attempts (none appear in verify-1.md)

| # | Attempt | Observed | Verdict |
|---|---|---|---|
| 1 | Seedance 2.5 reference, push and pull, first, middle and last shot, 2-shot and 3-shot (silent insert in the middle) scenes, plan then approve | All 20 planned and approved. `slightly` is the wording. Both dialogue lines present. Opening, `camera-start-1` and `camera-end-2` agree with the guide inputs. | held |
| 2 | Same on Seedance 2.0 | 10 of 10 planned and approved. Plain verb, no adjective. | held |
| 3 | Same on Higgsfield `seedance_2_5` preview | 10 of 10 planned. `slightly`. Both references `in_request`. Approval not run (it needs a gateway quote). | held |
| 4 | Same on H3 scene | 10 of 10 planned once the picture was textured. "small amplitude at slow speed". Two references named in the "One uninterrupted camera move" sentence. | held (see finding 1) |
| 5 | Same on GenAI LTX scene | 10 of 10 planned. The pull-back opens on the crop. A push-in keeps `board_only` and the move travels in words. | held (capability 5 note) |
| 6 | Micro truck and micro handheld, with and without a scale-less first shot, on Seedance, Higgsfield, H3 and LTX | All planned. No crop. One camera sentence each. Truck reads `slightly`, `small amplitude at slow speed` or the plain verb, as expected. | held |
| 7 | Full move (drawn anchors) plus a micro pull-back in the same scene | Seedance, Higgsfield and H3 plan, and Seedance is approved. LTX refuses the full move with `shot_image_unbound`, which was already true for full moves. | held |
| 8 | A micro push beside a reasoned hold and an unset beat on Seedance and Higgsfield (round 1 ran this only on H3 and LTX) | The hold gives the static sentence. The unset beat gives no camera sentence. The micro move reads right. Seedance approved. | held |
| 9 | Two micro dollies in one scene, adjacent and non-adjacent | All planned on four routes, each with its own pair. | held |
| 10 | One-shot take with a saved selection having no `operation` (a scene with one speaker) on Seedance, Veo, LTX API and MiniMax; explicit `operation` of image, absent, and reference | Image and absent plan give `sourceImagePath` and `lastImagePath` (push: opening then crop; pull: crop then opening) and are approved. The reference operation is refused for a 0-speaker scene, which is existing behavior. | held |
| 11 | One-shot take with one speaker, push and pull, on Seedance 2.5 and 2.0, Higgsfield, H3 and LTX | All planned. On Seedance and Higgsfield the pictures travel as references (no pair), as intended. | held |
| 12 | Multi-shot take on a first-and-last-frame adapter | My fixture hit `scene_inputs_unsupported` (missing timeline text) before the crop mattered. | not exercised |
| 13 | Part B starting on a pull-back (H3 and LTX), and a mid-scene part A pull | Part B opens on the crop (`s2:opening(crop)`). Part A of Seedance planned and approved. Part B of Seedance failed on my fixture's 2.5 s shot (`scene_video_timing`), unrelated to camera. | held |
| 14 | Replace the shot picture after planning, then approve (Seedance reference) | `video_plan_stale` for push and pull. | held (see finding 2) |
| 15 | Change `scale` after planning, then approve | `video_plan_stale`. | held |
| 16 | Plan, approve, then run `executeVideo` with a stub dispatch (no provider) | The stub received reference paths identical to the plan's, crop included, and the same prompt. | held |
| 17 | Board side: push-in and pull-back set through the story tools, then pictures set through `applyStoryboard` | `visual.cameraGuide` was recorded for the first shot (role `start`) and the third (role `end`). `guideFrames` carried 0 camera anchors. | held |
| 18 | Camera review packet: revision with and without the `cameraGuide` record | Equal. Changing the scale changes the revision, as it should. | held |
| 19 | Remove the move, replace the picture, then check the record | The record is rewritten with the new source hash and removed when the move goes. The crop file is kept on disk. | held |
| 20 | `cameraRest:"unset"` in the camera review coverage | `unresolvedShotIds` is empty, so unset counts as decided. | held |
| 21 | Compatibility on the real EP02 and EP03 boards (committed build run twice as a control, then the working tree) | EP02: 8 of 39 parts plan on all builds with identical ids, prompts and warnings, and the 31 refusals are identical. EP03: all 31 refuse identically. Control identical. Advice rows were excluded from the comparison. | held |
| 22 | Version-1 story-first board through the real writers (empty, full move, policy, legacy `camera`, lens and depth, then rewrites at version 1 and unversioned, an apply edit with a picture) | `written` and bad finding codes match the committed build on every step. The only additions are the `cameraAdvice` key on read and a refusal on a version-1 board for the new fields. The old build refused them at the schema. | held |
| 23 | Version-1 scenes (full move with drawn anchors, policy only, no defaults) on Seedance, Higgsfield, H3 and LTX, both builds | Prompt, warning, required-picture and approval hashes identical on all 13 outputs. | held |
| 24 | `measureCameraKeys` and `cameraState` with real numbers | Scale 1.01 to 1.10 and 0.90 to 0.94 give size 101 to 110 and 90 to 94 percent, with travel 0.04 to 0.44 m. A truck gives size 100 percent and travel 0.16 m. All five states are returned as expected. | held |
| 25 | Corrupt picture, picture missing on disk, 2×2 picture, flat-colour 64×36 picture | Corrupt gives `image_invalid`. Missing gives `ENOENT`. 2×2 gives `scene_camera_duplicate_picture`. Flat colour plans fine. | held (finding 1) |

## P0 defects

None.

## Lesser findings

1. A micro dolly on a degenerate picture is refused with `scene_camera_duplicate_picture: draw a distinct composition for s2 camera-end-2`. Reproduce with a 2×2 shot picture, or a flat 32×32 colour on H3 (seen on Seedance, Higgsfield and H3 for the 2×2 case). The crop is byte-identical to its source, and "draw a distinct composition" cannot be done for a derived crop. Real pictures are unaffected.
2. A stale pull-back approval reads `video_plan_stale: the stored operation conflicts with the scene speakers`. This happens when the shot picture or `scale` changes after planning. The block is correct but the message is misleading. Cause: `speechRoute.opening` carries the crop path, so `hash(plan.speechRoute)` differs first (`video-routing.ts:2126`). Push-in gives the generic "frames, prompt, lines or settings changed" message.
3. Higgsfield plans have no `promptGuidance`, so the camera advice rows (for example `camera_hold_unreasoned`) never appear on a Higgsfield plan. The same rows appear on the Seedance, H3 and LTX plans. They are still on `storyboard_read.cameraAdvice`. This is report-only and breaks nothing.
4. H3 shot paragraphs write the camera sentence twice. That predates this change for full moves, per the iteration 2 summary, and I did not re-verify it against the committed build.

## Fix directives (optional, none needed for the bar)

1. `server/src/video-routing.ts` around line 2126: when the speech-route hash differs only because `opening` is a derived crop path, throw the standard "frames, prompt, lines or settings changed" stale message.
2. Where `scene_camera_duplicate_picture` is built, say "the micro move's crop equals its picture; use a larger picture or change the scale" when either of the two guide pictures has `derived: true`.
3. In `planVideo`, attach `camera_*` advice as `{promptGuidance:{advice}}` even when the plan has no `promptGuidance` (Higgsfield).

## What I could not verify

- No take was rendered, so whether a model follows the micro wording or the crop is unmeasured.
- Higgsfield approval and gateway quotes were not run.
- A multi-shot take on a first-and-last-frame adapter was not exercised (attempt 12).
- A part B on Seedance was not covered because of my fixture's shot length.
- The real Blender render was not run. I relied on the gate's `location.test.mjs` run plus the staging and measurement math in attempt 24.
- The review page's Korean and English chips were not run by me. I relied on the gate's `storyboard-html.test.mjs` case.

ASTRA_LOOP_RESULT: score=100 verdict=PASS p0=0 iter=2
