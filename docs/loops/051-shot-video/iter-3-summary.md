# Iteration 3 summary

Score 94, verdict FAIL at this loop's gate of 95, P0 0. Objective gate: exit 0 (1719 of 1719). Report:
[verify-3.md](verify-3.md).

Capabilities 1 to 5, 7 and 8 were proven. Capability 6 (pictures) failed, and criterion 6 lost one point for a
rule held in two places. Criteria 2, 3, 4, 5 and 7 kept every point.

## Findings and what iteration 4 changed

| Finding | Change |
| --- | --- |
| Capability 6. A generated shot of a marked board whose `referenceImage` was deleted read as having its picture: `shotImage` fell back to an opening guide frame or to `visual.frames.start`, so `imageGaps` returned nothing. `video_plan` on gateway H3 already refused that shot (`shot_image_required`). | `shotImage` in `structure-contract.js` returns no picture for such a shot, so `imageGaps` names it, and the selection helper (`video-selection.js`) reads no scene frame, stored frame, timed pin or composition reference in place of a shot unit's start image. `storyboard.test.mjs` holds the reader on a shot that keeps a guide frame and a stored frame, and `video-routing.test.mjs` plans a phase shot whose start image is gone. `scenes-schema.md` states the rule. |
| Criterion 6. `SHOT_CALL_KEYS` in `shot-video.js` and the `.pick(...)` of `shotVideoDirectionSchema` in `msr-opening.ts` name the same three keys, and the equality was one line inside a larger case. | `shot-video.test.mjs` has a case of its own that holds the schema's keys to the constant. The schema is built when its module loads, and that module reads skills files only inside its checks, so it names the keys itself. |
| P2. The `video_plan` tool description told the author of a marked board to edit `story_scene.videoDirection.prompt` and `referenceContinuity`, both refused there. | The description states the per-shot form first (direction on the card, `prompt_write` with the shot id, five attempts per shot) and scopes the scene sentences to other boards. The `prompt` argument and the `prompt_read` and `prompt_write` descriptions carry the same sentence, and the server instructions say it in one line, inside the 4,096 characters a host loads at session start. |
| P2. `h3-scene.ts` read `owner.shotUnit` without the marker, so the flag typed into an unmarked board's file changed its plan. | `partView` in `scene-parts.js` drops a typed `shotUnit` before any reader sees it: only `shotCallView` marks a scene as one shot's call. On a private copy of an unmarked episode with the flag typed onto its scene, the saved plan replays to the same plan id and prompt; with the gate switched off for one run the same replay refused the plan (`shot_camera_required`). `shot-video.test.mjs` holds it. |
| P2. A moving shot's composed prompt worded its camera cue twice, at the opening and inside the shot paragraph. | A shot's own call opens on its camera work and words it once: the H3 composer compiles the shot paragraph without the camera row when the unit is one shot. A held shot loses the second hold sentence the same way. A prompt saved on the shot is still sent as written. `video-routing.test.mjs` counts the cue in a held and in a moving shot, and `prompt-h3.md` states the form. |

## Found while fixing

1. `scene_boundary_review` advised the author of a marked board to "merge the scenes and generate a long one in
   parts" and printed a shared model ceiling. A marked board has no parts and no scene call: there the finding says
   each shot stays its own call and carries no ceiling.
2. A speaking shot had not been planned through the build in any round. On a private raised copy, with placeholder
   pictures, holds and a placeholder review, three shots of scene 1 plan as one call each: the king's line with his
   face and voice and Jinsu's face, the princess's line with her face and voice and Jinsu's face, and a silent insert
   with Jinsu's face alone. Each prompt carries that shot's one line, and a bystander with no declared picture is not
   referenced.

3. The stricter start image would have cost a raised board its pictures. A scene-contract board reads a generated
   shot's picture from five places: `referenceImage`, a timed start pin, the call's opening, an opening guide frame
   and a stored start frame. The raise moved only the call's opening, so after it a shot whose picture sat in one of
   the other three would have read as having none. The raise now writes the picture the board read for each generated
   shot into its start image. Raised in memory, 17 of the 85 live boards take the raise and 128 of their shots,
   on 12 boards, get a start image this way. Each of the 128 is the shot's stored start frame
   (`visual.frames.start`) and is the picture `shotImage` read for that shot before the raise, and no board reads
   an image gap it did not have before.
   `shot-video-raise.test.mjs` holds it, and `CLAUDE.md` and `scenes-schema.md` state it.

4. A raised shot could keep a timeline its own call cannot read. Older boards give a shot a `timeline` in
   the frames of its scene call (`startFrame`, `endFrame`, the incoming `transition`, timed pins and cues). A
   shot's own call starts at that shot's first frame, so `video_plan` refused such a shot with
   `scene_video_timing` and named no cause. The raise now refuses a timeline counted from another shot's
   first frame and keeps one counted from its own. 44 of the 85 live boards carry shot timelines (232 counted
   from another shot's first frame, 1,895 from their own shot's) and each of the 44 already refuses the raise for a
   prompt, an ending picture or pacing notes, so no live board changes its answer. A first shot whose timeline
   pins another opening picture than its call's is refused as a second start image is; one that pins the same
   picture keeps its timeline and plans as one call. `shot-video-raise.test.mjs` holds these, and `CLAUDE.md`
   and `scenes-schema.md` state the rule.

## Left for after the loop

`agents/episode-director.md` and `agents/episode-implementer.md` still describe a scene camera route and a scene or
part prompt with no sentence for a marked board. `agents/` is outside this loop's declared scope, so the two files
change after the loop exits.
