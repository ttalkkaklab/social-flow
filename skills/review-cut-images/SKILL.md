---
name: review-cut-images
description: >
  Reviews cut images on request. Stops before video generation.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check", "mcp__social-flow__character_proportion", "mcp__plugin_social-flow_social-flow__character_proportion", "Read", "Write", "Edit", "Bash", "Agent", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__shot_image", "mcp__plugin_social-flow_social-flow__shot_image"]
---

# Review Cut Images

For final picture selection read the full location history with
[composition review](../review-composition/SKILL.md). A conflict blocks the
shot. Keep `selection:unverified` out of the approved set too. Recover earlier
reads, missing native detail or hidden contact before requesting a retake.
Camera planning may continue before images exist. Inspect the earliest failing
frame and repeat the incoming and outgoing joins after each repair.

Use the [waypoint and surface checks](../storyboard/references/spatial-continuity.md#a-change-between-keys).
Mark a changed graphic, missing set detail or soft focus target as a conflict even
when the hand and actor IDs match. Compare the original opening, every grip change
and the first view after release. Name the specific detail to repair.


Use [the shared set and observation example](../storyboard/references/spatial-continuity.md). Inspect the actual start, action and landing in order. Record missing images as unverified. Reject an unexplained seat swap, missing witness or changed window even when prompt and Blender agree. Compare the previous sequence before accepting the first reverse.

Inspect an object turn in three states. Track wrist rotation, the thumb and the opposite
fingers through the edge-on view. A changed label on an identical grip is a conflict.
Identify who can actually see the printed side. An actor may react to the gift or a
spoken invitation without reading the outward face. If the line depends on reading,
stage a credible reading angle. Log `propSpans` on returns to a fixed setup and check
`joinChecks` even when a different fault has already disqualified a frame.

The full report runs on request. Always check the selected picture against its intended instant before accepting it during generation.
Use `composition_check` for the current shot and its incoming cut. Follow [composition review](../review-composition/SKILL.md) for evidence and scope.
Follow [the production order](../_shared/production-workflow.md).

Read [image inspection](../produce/references/still-generation.md)
and [visual grounding](../storyboard/references/narration-visual-grounding.md).

An independent reviewer opens every actual image in cut order, compares with the camera
plan and the corresponding Blender compositions, then tests audience comprehension against the text. Check
visible evidence, opening state, each face against the scene's situation, prop hands/ownership,
actor placement, identity, readable text and style. Seeing an expressive face is not evidence of the narrated event. Future
motion cannot excuse an incorrect first frame. Cover every cut ID in the review JSON.
After a picture whose shot has its own `shot.light` or `shot.lighting`, open it and the next picture beside the one before: verify directional light continuity (`carryToNext` or return to scene baseline), and check four emotional-craft pixel criteria on tense/restrained cuts: (1) asymmetric placement, short-sided lead room, compressed headroom or foreground frame-in-frame survived without drifting back to center; (2) no flat frontal studio-sheet lighting bleed on emotional `cu`/`mcu` frames; (3) rim contour and pinpoint eye catchlight/reflection remain readable when viewed small and dimmed for mobile; and (4) background brightness falls off cleanly behind the subject. When composition, pose and expression are right and only the lighting came out flat, repair with `shot_image {editExisting:true, relight:true}` rather than discarding the composition.

The author repairs the earliest affected layer: story with the story tools, camera with
`shot_icons`, image pixels with `shot_image` (a new versioned file), and character
head-to-body or head-to-shoulder proportion mismatches with `character_proportion`
(`review` → `plan_correction` / `shot_image {editExisting:true, fixProportion:true}` →
re-review, or `resolve_manual` for uncertain poses). When a person has an approved outfit frame,
open it beside the picture and compare neckline, straps or sleeves, layers, fit and visible
silhouette through `outfitObservations`. A seated pose does not excuse a different neckline or an
added garment. Hidden parts — including garment seams intentionally darkened under `front_in_shadow_rim_only` lighting — are `not_visible`, never a match and never a reason to flatten dramatic face lighting. Repair drift with `shot_image
{editExisting:true, fixOutfit:true}`. Preserve old media and
failed reports, and reuse unaffected files. Never spend beyond existing authorization to
chase a pass. Stop after the review.

## Return to the incoming frame

For each original submit `pictureReads[].details` with `wardrobe`, `prop` and `set`.
Use `match`, `changed` or `hidden` for each. Compare the same visible span of
buttons, fastenings and seams. A button outside the new crop proves nothing.
Compare the paper edges, holes, printed side and silhouette at the same angle.
Inspect the set on both sides of a window. Use `changed` for an unexplained
difference, name it in the observation and inspect the retake again. Treat
`selection:blocked` as a failed image review. A missing check stays unverified.
Do not use the camera design receipt to accept a picture.

When the last visible grip leaves frame, record `departures` on the new picture
with the actor, side, held prop, exit edge and cue. For example
`[{"actor":"host","side":"left","holding":"slip","edge":"bottom","cue":"Both wrists fall below the counter."}]`.
The same grip at another height then needs a path review. A different owner still
needs evidence of the transfer. Leave any invisible interval unverified.
