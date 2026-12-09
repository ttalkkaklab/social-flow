# Iteration 1 summary

Working tree on `research-camera-micro-movement` at `origin/dev` f1e38cba. Nothing is committed. No video was rendered and no live episode was edited: every probe ran on synthetic episodes or private copies.

## What was built

| # | Capability | Where |
| --- | --- | --- |
| 1 | Four camera states on `directionDefaults`: `cameraMoves[].amplitude` (`full`, `micro`), `scale` on a micro dolly (push-in 1.01–1.10, pull-back 0.90–0.99), `cameraHolds[{pictureBeat, reason}]`, `cameraRest` (`locked`, `unset`) | `server/src/msr-opening.ts`, `skills/storyboard/references/scene-direction.js` |
| 2 | `STORY.sceneCameraVersion`: new story-first boards start at 2, `story_scene.sceneCameraVersion: 2` raises a version-1 board, a board keeps its version, lowering is refused | `server/src/storyboard.ts`, `server/src/tools.ts` |
| 3 | Prompt compilation on the attribute route, the scene routes (H3, GenAI scene, Seedance, Higgsfield), the stored-prompt route (`prompt_write` binding and `checkStoredCamera`) | `server/src/video-prompt.ts`, `scene-video.ts`, `h3-scene.ts`, `higgsfield-scene.ts`, `video-routing.ts`, `episode-authoring-tools.ts` |
| 4 | Model wording: H3 `with small amplitude at slow speed`, Seedance 2.5 `slightly`, others the plain verb plus the landing sentence | `server/src/scene-prompt-profile.ts` (`microCameraWording`), `video-prompt.ts` |
| 5 | Derived guide: an ffmpeg crop of the shot picture, content-addressed under `storyboard/images/camera-guides/`, injected in `routingContext` for plan, approval and execution, recorded on the board as `visual.cameraGuide` | `server/src/camera-guide.ts`, `video-routing.ts`, `storyboard.ts` |
| 6 | Blender staging: a micro dolly ends at `target + (start − target) / scale` with smooth interpolation; micro truck and handheld derive a small travel; `stagingPreview.camera = {sizePercent, travelM, rotationDeg}` on all three staging paths; the review page prints them | `skills/storyboard/references/location-assets.js`, `scene-direction.js`, `storyboard-html-template.html` |
| 7 | Six report-only findings in `cameraAdvice`: printed on board writes (one line per code), in `storyboard_read.cameraAdvice`, and in `plan.promptGuidance.advice`, which sits outside `planManifest` and the saved plan file | `scene-direction.js`, `storyboard.ts`, `video-routing.ts` |
| 8 | Guidance in the storyboard, camera-review, compose-blender and produce skills, the directing references, the director agent, the tool and field descriptions, README and CLAUDE.md; the review page shows each shot's state as a chip and a `camera-state` line | `skills/**`, `agents/episode-director.md`, `storyboard-html-template.html` |

## How each state reaches a request

- Reasoned hold and locked rest compile the same static sentence. Only the report differs (`camera_hold_unreasoned`).
- An unset beat compiles no camera sentence, and the scene camera review counts `cameraRest: "unset"` as a decision.
- A micro dolly on a first-and-last-frame adapter (Seedance image, Veo image, LTX API image) sends the opening and the crop as `sourceImagePath` and `lastImagePath`, swapped for a pull-back.
- H3 binds both pictures as references in `One uninterrupted camera move: start {…}, end {…}`.
- GenAI scene mode on LTX takes one picture per shot: the crop is reported `board_only` in `guideFrameInputs`, the move travels in words, and no `scene_picture_omitted` warning is raised for it.
- A scene's first shot with no picture of its own is cropped from the scene opening.

## Evidence

Gate (`(cd server && HOME=$(mktemp -d) npm run check)`) on the final build: exit 0, 1,695 tests, 1,695 pass. An earlier run in this iteration failed one case, `cover_chrome_failed` in `cover.test.mjs`, while other Chrome and ffmpeg work ran beside it; that file alone passed 16 of 16 and the next full run was clean. `node skills/platform-guide/references/skill-lint.js` holds 17 rules across 39 skills. `git diff --check` is clean.

Cases by capability, each in its module's own file:

| # | Test file | Case |
| --- | --- | --- |
| 1, 2 | `server/test/storyboard.test.mjs` | camera states need a version 2 board, which an older board reaches once and keeps |
| 1, 7 | `server/test/scene-direction.test.mjs` | four cases: states, plan problems, the six advice codes, measurements |
| 3, 4 | `server/test/video-prompt.test.mjs` | a micro move is worded for the model that reads it and a held or unset beat for its state |
| 3, 4, 5 | `server/test/video-routing.test.mjs` | a micro push-in binds its opening and a crop of it, with advice kept outside the approved plan; a scene with a hold, a micro move and an unset beat compiles each state for H3 and for LTX |
| 5 | `server/test/camera-guide.test.mjs` | two cases: the crop and its roles; the planner injection |
| 6 | `server/test/location.test.mjs` | a micro move is staged from its opening; the real-Blender case asserts `stagingPreview.camera` |
| 8 | `server/test/storyboard-html.test.mjs` | the scene camera tab case asserts the state lines, crop frames, Korean label and the H3 pacing line |

Probes run by hand on synthetic episodes (scripts in the session scratchpad, not in the repository):

- Plan then approve a micro push-in and pull-back on H3 and LTX scenes for a middle shot, the scene's first speaking shot and its last speaking shot: 8 of 8 approved with both lines in the prompt.
- Plan then approve a single silent micro push-in and pull-back on Veo, LTX API, GenAI LTX, H3, Seedance 2.0 Fast and Seedance 2.5 Flash: 12 of 12 approved on boards with `shotBoundaryVersion: 1`.
- `prompt_read` then `prompt_write` then `video_plan` then `video_approve` on the H3 four-state scene: the stored blocks carry H3 wording, no `scene_camera_stale`, no `h3_camera_missing`, no `h3_camera_contradicted`.
- Recording `visual.cameraGuide` leaves the scene camera review revision unchanged.
- The review page refreshed on a private copy of EP03 loads in headless Chrome with no script error: 83 `camera-state` lines (75 locked, 8 full moves).

## Compatibility proof

Plan ids hash absolute input paths, so both builds must plan the same directory.

1. A private copy of EP02 (39 scene parts): the committed build and the working build return the same result for every part, 8 plans with identical id, tool, prompt, warnings and pictures and the same 31 refusals.
2. EP02 and EP03 copies: `resolvedDirection`, camera sentences, `cameraPlanProblems`, `sceneCameraPlan`, `withCameraDefaults`, `sceneCoverage`, `boardCameraDirections`, a dry-run `storyboard_apply` and `storyboard_read` camera plans are byte-identical between builds (81 and 88 compared values, 0 different).
3. Six synthetic version-1 episodes built once and planned by both builds: Seedance, H3 and LTX scenes, each locked and with a full move. Ids, prompts, required pictures, warnings and dry-run write findings are identical; a second run of the committed build confirms ids are stable.

Recipe for the committed build: `git archive HEAD server/dist server/package.json skills | tar -x -C <tmp>`, link `<tmp>/server/node_modules` to the working tree's, copy `server/test/workflow-fixture.mjs` and `isolate.mjs` from `HEAD`, and run the same fixture script from `<tmp>/server` and from the working tree against one fixed episode root.

## Behavior on older boards

- A version-1 board, or one with no version, compiles as before. New fields on it are refused with `scene_camera_version` until the scene tool raises it.
- Camera advice prints on every board by design. EP03 reads 12 `camera_hold_unreasoned`, 8 `camera_turn_held`, 4 `camera_policy_motion_words`, 3 `camera_route_shape` and 2 `camera_move_repeat`; EP02 reads 5, 4 and 2 of the first three. None of these enters a plan's warnings or its id.

## Fixed during self-review in this iteration

- A scene's first shot that opens on the scene picture got no crop: `microGuide` now falls back to the take opening.
- H3 refused, and GenAI scene mode warned about, the injected frame pair's ending on that first shot: the pair is tagged `derived` and the scene timeline leaves its landing to the guide frames on those two routes.
- A scale within 1% of 1 produced a landing of "about 0%" and an identical crop: the schema now refuses it.
- Board writes printed one advice line per finding; they now print one line per code and name the other scenes.

## Known limits

- No take was rendered, so whether any model follows the micro wording or the cropped landing is not measured.
- The crop has no parallax. It tells the model how far the move goes and nothing more.
- A stored H3 prompt copied from `promptTemplate` must drop the planner's preamble sentence about camera movement when a shot holds, and must keep each anchor's name inside its own shot paragraph. Both rules predate this change.
- A Seedance plan with camera anchors on a hand-built board without `shotBoundaryVersion` cannot be approved, for full moves as well. Story-first boards carry the version.
- The social-flow MCP server was not connected in this session; tools were called through `server/dist` handlers.
