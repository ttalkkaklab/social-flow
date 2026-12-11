# Iteration 2 summary

Iteration 1 was scored 100 with no blocking defect (`verify-1.md`). A probe run after that score found a defect the round had not exercised, so the tree changed and this iteration is scored again. `iter-1-summary.md` still describes the feature; this file lists what changed since.

## Defect found after the iteration 1 score

A micro move on the first shot of a multi-shot Seedance reference scene or Higgsfield scene was refused at planning:

- `seedance_reference`: `scene_inputs_unsupported … s1 end … No temporal image slot at this frame`
- `higgsfield_scene`: `scene_image_scope: Higgsfield cannot pin s1 end at frame 71`

Cause: `withMicroGuides` turned every non-reference frame plan into a first-and-last pair. A scene's first card carries `frames: {mode: "first"}`, so it got an ending pinned to its last frame, which only a first-and-last-frame adapter can send. Iteration 1 had patched this for H3 and GenAI scene mode alone.

## Changes in this iteration

1. `server/src/video-routing.ts` (`routingContext`): the frame pair is injected only for a one-shot take whose planned adapter has a last-frame input (`FRAME_FIELDS[tool][1]`). Every other route reads the two derived guide frames.
2. `server/src/camera-guide.ts` (`withMicroGuides(context, episode, framePair = false)`): without the pair, a pull-back still swaps the card's own `frames.start` to the crop. The `derived` tag on the frame plan is gone.
3. `server/src/scene-video.ts`: the iteration 1 special case for H3 and GenAI scene mode (`guideOnly`, `sceneMode` in the timeline options) is removed; the file's diff against `HEAD` is back to the wording parameter alone.
4. `skills/storyboard/references/scene-direction.js`: on a board below version 2, `camera_hold_unreasoned` and `camera_turn_held` end with how to reach the fields they name (`storyboard_scene` with `sceneCameraVersion 2`). This was finding 1 of `verify-1.md`.
5. `skills/storyboard/SKILL.md`: the micro dolly paragraph names which routes take the pair, which take references and which keep the crop on the board.
6. Tests: `server/test/video-routing.test.mjs` gains "a micro pull-back on the first speaking shot travels as reference pictures on Seedance and Higgsfield scenes"; `camera-guide.test.mjs` asserts the pair only with `framePair` and the pull-back start swap without it; `scene-direction.test.mjs` asserts the version note.

## Where the crop travels now

| Route | Opening and landing |
| --- | --- |
| One-shot take on Seedance image, Veo image, LTX API image | first frame and last frame (`sourceImagePath`, `lastImagePath`) |
| H3 scene | two references named in `One uninterrupted camera move: start {…}, end {…}` |
| Seedance reference scene, Higgsfield scene | two reference pictures (`referenceImagePaths`, `medias`), both `in_request` |
| GenAI scene mode on LTX | the opening is the shot picture; the landing is `board_only` and the move travels in words |

## Evidence

- Gate on the final build: `(cd server && HOME=$(mktemp -d) npm run check)` exit 0, 1,698 tests, 1,698 pass. skill-lint holds 17 rules across 39 skills. `git diff --check` is clean, and `git diff --no-index --check /dev/null <file>` is clean for the untracked source, test and loop files.
- Seedance 2.0 and 2.5 reference scenes and a Higgsfield `seedance_2_5` scene: a micro pull-back on the first speaking shot and a micro push-in on the second plan with both lines intact, and the Seedance plans are approved. Seedance 2.5 and Higgsfield `seedance_2_5` read `slightly`; Seedance 2.0 reads the plain verb.
- Re-run after the change: H3 and LTX scenes (middle, first speaking and last speaking shot, push and pull) 8 of 8 approved; one-shot Veo, LTX API, GenAI LTX and H3 push and pull approved; Seedance one-shot locked, full, micro push and micro pull approved on a board with `shotBoundaryVersion: 1`; the stored H3 prompt round trip is written, planned and approved.
- Compatibility on the final build: EP02 copy 39 of 39 parts identical; EP02 and EP03 camera dumps 81 and 88 values identical; six synthetic version-1 episodes 12 of 12 values identical.

## Settled from `verify-1.md`

- Finding 2 (a repeated camera sentence in an H3 shot paragraph) predates this change: the committed build writes a full move's sentence in the shot header and again in the shot body.
- The two stored-prompt rules named in the iteration 1 limits (the preamble sentence and anchor names per paragraph) have no added or removed line in `git diff HEAD` for `video-prompt.ts` or `h3-scene.ts`.

## Still not verified

- No take was rendered. Whether a model follows the micro wording, the cropped landing or the reference pair is not measured.
- A multi-shot scene does not plan on a first-and-last-frame image adapter, with or without a micro move; the `loop.md` result records the check.
- Higgsfield approval was not run: it needs a gateway quote, and only the plan preview was exercised.
