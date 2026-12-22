# Keep the Blender location attached to each shot

## Incident and goal

A storyboard listed a detailed shared exterior. The site catalogue skipped it because the model predated the current site schema. The shot still used a doorway study. A rewrite cleared the staging previews and contact sheets, described a walk to the stairs and left the actor's feet in the same place. The image prompt invented an opening through the roof. The producer generated the two pictures under new asset IDs, linked the files as the shot's opening and landing and called the browser driver directly.

Keep the current set, blocking and camera attached to the finished picture at every supported production step. Preserve the ability to replan a shot and retrieve work that the provider has already accepted.

## Decisions after independent Antigravity review

Two independent design reviews found gaps in the original proposal. The table records the changes adopted before implementation.

| Failure in the draft | Final decision |
| --- | --- |
| Clearing the preview or deleting a shared row hides the obligation | Check the channel library, shot binding and on-disk staging records. Carry the requirement across board edits that remove the last staging fields. |
| A rewritten walk reuses a stationary render | Measure declared travel before reusing the render. A turn or a change of words cannot establish displacement. Accept a path that returns to its opening mark. |
| A sheet name, model override or copied file impersonates a shot | Reserve shot IDs, destinations and active files. Check provenance and the existing picture pin for the specific mark. |
| A guide-first check breaks masked edits | Validate the existing GPT edit target first and its Blender guide second. New pictures take the guide first. |
| An intermediate guide replaces an authored landing | Keep the picture's original mark and require the actual landing when authored. |
| A direct browser call bypasses readiness | Keep the launcher private. Consume a short-lived, single-use receipt for the prepared Flow payload and recheck file evidence before dispatch. |
| A changed board prevents retrieval of a paid result | Preserve historical recovery. Apply current checks when adopting an image or starting a new take. |

The implementation review identified four compatibility cases. A scene can change its opening shot before a new render exists. Preserve unchanged scene and part paths while editing, then verify the current owner at submission. Include v2 sites that have no legacy background sheet. In a continuous scene call, require the unit's opening and check every submitted picture, including later cards that supply only a landing. Recognize declared B-roll and slide artwork independently of shot images, and include receipts billed to individual shared assets when checking copied pictures.

## Choosing the location

`location_manage sites` with the channel location root lists shared legacy Blender models alongside reviewed sites. A legacy row exposes its source, revision, manifest digest, cameras and states. It remains outside the reviewed-site reservation system. Existing whole-set boards still require reviewed sites and zones.

On a legacy board, `sites` with `board` and `shotId` compares the bound study with shared candidates. Exact identifiers, aliases, site keys or a matching original research image warrant comparison. If a rewrite removed the binding, a shot-specific camera and opening state in the episode's own study can identify its research sources. Common names and unrelated sets do not suffice.

Inspect the actual views and prefer the compatible shared model. If the study deliberately shows a different space, `select_study` records the author's reason, the selected manifest digest and the comparison basis. A new binding, changed candidate or changed study requires another comparison. Ask the owner when identity or continuity remains ambiguous. The receipt records an author decision and makes no claim of user approval.

## Binding and submission

1. Set `blocking.actors[].travel` for a walk or climb. Check explicit travel, spatial movement and tracking against measured marks. Confirm the camera side, stairs, obstructions and reachable doorways in the Blender views. Render the scene again after a staging change.
2. Use `shot_image` with the real storyboard ID. Bind each mark to its own guide, staging fingerprint, direction basis and output bytes. Revalidate the scene and ordered inputs before dispatch and adoption. Recompile batch members after upload and before submitting the paid batch.
3. Reject a replacement through `storyboard_apply` that lacks a current pin for that mark, including a role swap between existing paths. A generic receipt for the same bytes survives copying or renaming. Keep genuine panels, covers and sheet work available outside shot destinations.
4. Check the actual selected inputs at video planning and execution. An auxiliary continuity image cannot replace a verified opening. Flow requires a reviewed opening and validates the editor handoff. Keep the Blender proxies out of the final picture slots.

## Limits and verification

An ordered host input report is an attestation. A local check cannot prove what someone uploaded in a separate application, detect an arbitrary rewrite of all local evidence or infer scene geometry from prose alone. Compare the finished picture and guide visually, including the reverse angle. A discovered model may need compatible staging before reuse.

The regression suite exercises discovery, stale decisions, held and moving poses, model aliases, reserved paths, copied outputs, changed measurements, edited targets, missing pins, endpoint substitution, direct driver calls and recovery. The Blender integration test renders three compositions for a pullback, records separate offline test images through the shot writer and checks the resulting H3 request without submitting it.
