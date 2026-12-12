# Iteration 1 summary

This page records iteration 2 as it was built on 2026-12-11. Iteration 3 replaced three things it describes
([iter-2-summary.md](iter-2-summary.md)): the scene-scoped `iconGaps(win, sceneNo)` of P2-3 (now `shot_image`'s own
`shot_camera_required` gate, with `iconGaps` back in its base form), the fourth call key of P1-1 (a card's `videoDirection`
takes three keys, and its opening positions are the ones `shot_prompt` records), and the gate order in item 4 of "Found while
fixing".

Score 62, verdict FAIL, P0 0. Objective gate: exit 0 (1717 of 1717). Report: [verify-1.md](verify-1.md).

Capabilities 1, 3, 4, 6 and 8 were proven. Capability 2 was not reproduced through the handlers,
capabilities 5 and 7 failed, criterion 5 scored 0 because the verifier could not establish plan-id
equality itself, and criterion 6 lost three points.

## Findings and what iteration 2 changed

| Finding | Change |
| --- | --- |
| P1-1. The call read every key of a card's `videoDirection`, so a hand-typed `h3Pacing` changed the take while the board schema takes four keys. | `shotCallDirection` reads `SHOT_CALL_KEYS` and nothing else. `shot-video.test.mjs` holds that list equal to the keys of `shotVideoDirectionSchema`. The schema names the keys itself because the server starts without the skills tree. |
| P1-2. The raise dropped `referenceContinuity` and `oneTake` without a word. | A call's continuity becomes the states of its shots that had none: each beat's action on the shots it covers, the opening on the first, the closing on the last, the bridge on a shot no beat covers. The report lists the states placed and the shots still missing one. One requested take over several shots, a closing pose reference and a call field on a card refuse the raise (`shot_video_raise_unsupported`). |
| P1-3. Two older paragraphs said a video call references no silent person. | "People in the frame" and "Scene production" in `CLAUDE.md`, the README line and `scenes-schema.md` now say what a shot's own call references. The shot-video section states the order: the speaker, then the cast in `visual.character`, a bystander only with a declared picture, extras never. |
| P2-1. `sceneCameraVersion: 0` beside the marker was accepted. | The check reads `!== undefined`. |
| P2-2. Malformed camera work raised a `TypeError`. | `scene-direction.js` `statedCameraWork` is the one reading of "this shot states camera work": a technique the catalogue lists, and on a held frame its reason. `missingCameraWork`, `unstatedCall`, the planner, the camera plan checks and the review read through it. Eight hand-written shapes were probed on a private copy against `storyboard_apply`, `storyboard_read`, the review packet, a `ready` review and `unstatedCall`: each answers with a finding or a named refusal. |
| P2-3. One undirected shot anywhere blocked every shot image. | `iconGaps(win, sceneNo)` reads camera work in the scene being drawn. `shot_image` passes the picture's scene. |
| P2-4. A held frame with no reason was only reported. | `camera.static` requires its reason in `shotCameraWorkSchema`. `shot_icons` refuses the hold (`shot_camera_work`), and a hand-edited one reads as no camera work. |
| P2-5. The raise can lengthen a board. | Stated in `CLAUDE.md`; the report already gave both totals. |
| Criterion 6. A duplicated key list, an export nothing read and a name shared with `window.SHOT_DIRECTION`. | `SCENE_CALL_KEYS`, `SHOT_CALL_KEYS` and a private `SCENE_SHARED_KEYS`; the unused export is gone. |
| Criterion 5. Plan-id equality was not established by the verifier. | [replay.mjs](replay.mjs) is the runnable replay. It was run on both builds after the last edit; the counts are in [loop.md](loop.md). |

## Found while fixing

1. On a staged action scene each phase is its own call on a shot-video board, so one plan never saw two
   phase pictures and `action_picture_duplicate` could not fire. The plan now compares a phase picture
   with the other phases of its exchange across the scene's shots.
2. The tool schema `shot_icons` advertises took `amplitude` small, medium or large and had no `scale`,
   while the server parsed `micro` and `scale`. A client that checks input against the advertised schema
   could not write a micro move. The advertised schema now lists both.
3. A one-shot H3 prompt printed the shot's opening state twice and began with a space. Both are fixed
   for a shot's own call only, so prompts of boards without the marker are unchanged.
4. `shot_image` checks a marked board in this order: the scene's staging sheet
   (`blender_previz_required`), its `ready` camera review (`camera_review_required`), then the icon
   check (`story_order`). A scene with a shot that has no camera work cannot pass the review, so the
   documents name both codes.

## Probe kit for iteration 2

- Handlers are driven through the built MCP server on a private copy of the raised episode.
  `shot_icons` without `move`, with `move: null` and with a hold that has no reason, `shot_image`, and
  `video_plan` with and without a shot id were reproduced that way.
- `node docs/loops/051-shot-video/replay.mjs <build root> <direction|reviews|dry|plans> <boards.txt>`
  on the previous build and on this one, then `diff`.
