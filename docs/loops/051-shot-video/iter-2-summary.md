# Iteration 2 summary

Score 88, verdict FAIL, P0 0. Objective gate: exit 0 (1719 of 1719). Report: [verify-2.md](verify-2.md).

Capabilities 1 to 6 and 8 were proven. Capability 7 (the raise) failed, criterion 2 lost six points for two
statements, and criterion 6 lost one for a rule held in two places.

## Findings and what iteration 3 changed

| Finding | Change |
| --- | --- |
| P1-1. The raise dropped a later part's ending picture, a chosen edit into it, its own frame rate and voice lane, and a scene's older `action` and `camera` words. | `shot-video-raise.js` gives every value a call stated one of three ends: it moves to the shots it describes, it stays on the scene, or it refuses the raise. `unplacedInputs` names each refused value by its board path (`parts[s3].frames.end`, `parts[s3].entryTransition`, `parts[s3].videoDirection.fps unlike the scene`). A plain cut into a part and one requested take that is one shot are carried without a word. |
| P1-2. A call's continuity sentence was dropped where the shot states its own. | The report quotes it as `statesNotCarried` (`{shot, state, text}`) beside `undecided` and `unstated`. On the private copy of `ep03-sixth-red-dot` the raise reports 26 such sentences. |
| P2-1. A scene with no shot crashed and a part that starts at an unknown shot produced garbage. | `sceneCalls` refuses a part that starts at no later shot of its scene, and a call with no shot refuses what it states about one. |
| P2-2. The scene's emotional arc reaches no call. | Stated in `CLAUDE.md`: the arc is the director's record. A call opens on the card's own `videoDirection.emotion`, and without one on what the shot shows. |
| P2-3 and criterion 2. `README.md` and `storyboard-template.md` told the author to write scene opening positions and plan one request per scene. | Both state the per-shot form. The skill documents that describe a scene's or part's call carry a scope note that points at the Shot video section of `scenes-schema.md`. |
| P2-4. `shot_image` read camera work only for a start frame. | `requireShotPicture` is the first gate of `shot_image` on a marked board: a scene with a shot that states no camera work gets no picture, whichever shot, frame or guide frame is asked for (`shot_camera_required`). `iconGaps` is back in its base form. |
| Criterion 6. The rule that a held frame needs its reason lives in `shotCameraWorkSchema` and in `statedCameraWork`. | `shot-video.test.mjs` holds the two to the same answer on eight shapes of camera work. |
| Criterion 2. `CLAUDE.md` said the raise refuses an ending picture while it dropped a part's. | The raise refuses it, and the paragraph lists the three ends and every refusal. |

## Found while fixing

1. The raise report was a field of the result and the tool's text never printed it, so a host saw none of it.
   `renderApply` prints it scene by scene.
2. `shot_image` with no role wrote the picture of a generated shot as a frame of the older per-shot plan, while that
   shot's call reads `referenceImage`. On a marked board the picture of a generated shot is its start image whether or
   not `role:"shot_reference"` is named, a draft saved as `start` is read for it, and a picture or a draft for a scene
   frame or for the end of a generated shot is refused (`shot_video_owner`). `frameOwner` reads `referenceImage` for
   every generated shot of a marked board.
3. A shot's opening positions had two homes. The raise wrote a call's positions to the card's `videoDirection`, which
   only the shot call read, and `shot_prompt` records them in `visual.video.openingPositions`, which the review page
   shows. A later `shot_prompt` would have been shadowed by the raised copy. They have one home now, the one
   `shot_prompt` writes: the card's `videoDirection` takes three keys, the raise puts a call's positions on its first
   shot there and refuses a first shot that already places its people differently, and `shot_prompt` leaves a one-shot
   scene's empty list alone.
4. A transition written between two shots of one scene was refused in the scene contract's words ("Use
   transitionCue on the incoming generated shot"). On a marked board the refusal says the shots of a scene join on
   straight cuts. The refusal of an unlisted technique named `cameraHolds`; it names `camera.static` with its reason.
5. Gateway H3 prints no opening positions, on a scene-contract board either: it states the opening through the
   opening state. An LTX scene-mode call prints the shot's positions. Both were read from one planner fixture
   planned on each model.

6. `prompt_write` refused the prompt a plan returns for a held shot (`scene_camera_conflict: … calls for static`):
   the H3 composer told every call to "Follow the described camera movement", which the stored-prompt check reads
   as a move. A held shot's own call now says "Play the described actions in order." A stored shot prompt that
   opens with the camera sentence its plan returned is sent with that sentence once. Both change a shot's own call
   only.
7. Which pictures a marked board has no owner for (a scene frame, the end image of a generated shot) was written
   in `shot_image`'s gate and again in the image-draft writer. Both read `shot-video.js` `isUnownedPicture`.
8. Adding to a scene's archived `promptDrafts` is refused on every board (`video_prompt_deferred`). On a marked
   board the refusal no longer points at the scene's prompt; it names `prompt_write` with the shot id.

## Probe kit for iteration 3

- Handlers through the built MCP server on private copies: `story_scene` raise (the printed report), `shot_image` on
  an open scene for a start and an end frame, `shot_icons` `next` between two shots of a scene, `shot_icons` with an
  unlisted technique, `shot_prompt` with opening positions, and `prompt_write` for a held and a moving shot with
  the `sha256` and `boardRevision` that `prompt_read` returns (no `part`, a part letter and a shot id).
- A dry `storyboard_apply` per scene call key and camera row on a freshly raised copy.
- The exported review page of the freshly raised copy loaded in headless Chrome.
- `node docs/loops/051-shot-video/replay.mjs <build root> <direction|reviews|dry|plans> <boards.txt>` on the previous
  build and on this one, then `diff`.
