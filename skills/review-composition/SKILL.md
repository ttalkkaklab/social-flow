---
name: review-composition
description: >
  Checks shot composition and continuity across cuts. Reports without editing.
  Use for a composition check, reverse-angle inspection, 구도 검증 or 화면 방향 비교.
argument-hint: "[storyboard path] [shot ID or scene number]"
allowed-tools: ["Read", "Bash", "Agent", "mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check"]
---

# Review composition

At a turn or handoff, [measure the extra guide](../storyboard/references/spatial-continuity.md#a-change-between-keys).
Record a changed landmark or soft target on the observed point. Compare head spacing
with the measured camera path and distinguish a lean from a change in magnification.


Call `composition_check` for the requested scope. The [packet reader](../storyboard/references/composition-check.js) binds each observation to local source files. Follow [host review](../_shared/host-review.md).

For a director marking the images by hand, save the returned object with its
`shots` array as local JSON. Open the [composition reader](references/reader.html)
in a browser and select the packet and original pictures. Only matching hashes
load. Mark the visible subjects, add any unexpected ID and leave hidden eyes
unset. Lock each observation before revealing the plan. Save the array and pass
it as `observations` to a fresh `composition_check` on the same board. Report
any stale basis and repeat the read on changed frames. The page runs locally,
keeps marks in memory and exports only locked frames. It cannot establish what
happened between those frames. The reader measures edge contrast in a 41 × 41
pixel square at each interior mark. Compare the same texture, exposure and scale
between retakes. Save measurements separately with the pixel dimensions, patch
coordinates and source hashes. A flat wall or an area of grain cannot establish
the focal plane. For a picture read, enter the account, wardrobe, prop and set
comparisons before locking. Add each visible hand, width or departure. After
locking, match the moment, enter the reviewer and verdict and choose **Save
picture reads**. Pass the export as `pictureReads` with the other two arrays.
A lock without an account supports positions only. Reopen the originals for a
new blind read if you locked before writing the account.

The interactive reader needs projected points. Without a projection, recover the
set and camera first. A manual account alone cannot verify placement.
Pass earlier reads and observations from the same place even when requesting one shot. The scope
filter changes the returned shots. It does not supply their history. Resolve
`history_unverified` on the named earlier shot first. A repeated mark with no
detail in its native patch cannot confirm sharp focus. Inspect a textured edge
on the same plane. The server measures visible marks even without an export.
A blank patch on a sharp subject raises `measurement_no_detail`. Compare the
originals for anatomy, a sleeve changing sides and an occluded grip.

Pass the saved array from `measurements.json` as `measurements` to `composition_check`.
For a bound, non-interlaced 8-bit RGB or RGBA PNG up to 24 megapixels the tool
recalculates the patch values. Read `pictureChecks[].nativeSize` and
`measuredPatches`. Reopen the original on a `measurement_` finding. Check colour
management and transparency before interpreting a contrast difference.
`native_size_differs` lists different PNG sizes within a shot. Check framing at
native scale and keep the source dimensions. Never enlarge one image to match another.

For `actor_return_shift`, compare the actor's head and shoulder against a fixed
detail in the previous setup. A shift beyond four percent of screen width asks for
a check of the actor's mark, camera and performance. A visible lean can explain it.
Check `framingAdvice` (`framing_recentered_drift`) when an off-center Blender guide
actor drifts back toward frame center in the generated still, and decide whether to
retake or keep the drift.
For `prop_contact_unverified`, find the first contact in the intervening action.
A joint grip establishes possession at that instant, not the earlier approach.

In inserts, trace back from the held edge to the sleeve. Record `forearmFrom`,
`height`, `form` and, for flat objects, `face` and `thumb` in the hand read before
revealing each guide. A hand can stay anatomically
left while its sleeve moves impossibly across the frame. Compare the contact side,
print direction and wrist turn. Keep a hidden cue unverified. Check the actor's
view of a page separately from the viewer's. A blurred edge cannot show who can
read it. Follow the [grip checks](../storyboard/references/spatial-continuity.md#portable-camera-plans-and-evidence).

For a full board cover every playback shot and incoming cut; report unscheduled cards separately.
Before generating, check where the camera stands relative to bodies and fixed landmarks, the
scene opening, selected location panel and any camera-matched set. A reciprocal over-the-shoulder
pair can keep actors on their original screen sides while the visible background changes.
When the fixed location views cannot supply the angle, set a camera-matched clean image with `shot_icons.backgroundPlate`.
Compare the actual ordered inputs in the generation handoff when available. Translate localized
staging into the provider prompt. Identify unavailable geometry and unconfirmed host inputs.

After generating, have an independent host reviewer open the images in playback order. First
describe the foreground shoulder, body direction, gaze, background landmarks, depth, hands and
prop position. Then compare those observations with the authored opening, preceding end, and
motivated changes. Report each relation as consistent, conflicting, or inconclusive with a specific
observation. A deliberate glance away, insert, time jump or neutral axis shot needs its own reading.
Open editorial slides as rendered; assess meaning, focus, readability and transition. Still pictures
can establish endpoints; determining how a movement bridges them requires the video.

Return each shot's ID, incoming ID, image paths and hashes, basis and evidence. For a scored
review, state the rubric and deductions. Attribute the review to the observer. Passing
`reviewed:[{shotId,basis}]` back to the tool checks freshness across both sides of a cut.
For an explicit repair request, fix the earliest affected layer, retain original media and
review the changed shot and both affected joins. On a diagnostic request stop at the findings.

## Body size and build

A shot staged in Blender returns `bodyChecks`: for each finished picture its guide, the
people in it and each person's body panel. Open the guide, the picture and the panels.
For each person read the crown and the lowest visible foot in the guide and again in the
picture, from 0 at the top edge to 1. Use the same two points in both, so a seated or
bent person compares as well as a standing one. Leave out anyone whose crown or feet are
cropped or covered in either file. Compare shoulder width, girth, limb length and head
size with the panel and record `build` as `match`, `changed` or `hidden`. Never estimate
centimetres. Pass the rows back as `bodyReads` with both hashes.

| Finding | Meaning | Correction |
|---|---|---|
| `redo:"picture"` | everyone grew or shrank together, so the framing moved | draw it again from the current guide; an edit inherits the wrong framing |
| `body_height_ratio a b` | `a` lost their height beside `b` | `editExisting` on `a` alone: name the size change, keep the contacts and the other people |
| `body_scale` on one person | that person no longer fills their stand-in | the same edit |
| `body_build` | the build differs from the panel | with `bodySent:false`, draw it again so the panel goes in; otherwise edit that person with their `faceCharacter` |

With an approved head-and-body baseline, use `fixProportion` for head size. When
`drawnFromThisGuide` is false, the guide changed after the picture was made, so settle
that first. The limits are trial values. These rows are advice: they change no verdict,
selection or gate, and a small figure or a one percent reading error can cause a finding.

## Seats, shoulders and returns

Follow [the shared set and observation example](../storyboard/references/spatial-continuity.md).
Read the earlier master in the same location even across sequence boundaries. Compare every
`guides[].image`, its expected hash, the incoming landing and the next opening. A shot with only
a still cannot establish a move or a timed focus pull. For a pan, track two fixed set points
and a head at the start, middle and end. A sliding actor against two stationary landmarks
does not show a pan. For a dolly, compare foreground displacement with distant set points.
Check `spatialReview` separately from `review`. The latter only tracks the version of the files.

Read `selection` for the inspected scope, then check each shot. A conflict
blocks selection. Without the wardrobe, prop and set comparisons the result
remains unverified. A reviewed still says nothing about unseen intervals.
Do not promote an unverified shot. Reopen the affected guide and its previous
visible grip. Add missing observations from the original, or repair the earliest
bad image if the evidence itself is missing. Repeat the check with both joins.
Use the same point and image for a patch and its observation. A mismatch
raises `measurement_point` even when the contrast value is correct.
Read `continuityDecision` on the shot for the joint finding. A camera plan cannot certify pixels. For picture selection check `pictureReview` and the corresponding phases in `spatialReview`.
Inspect `motionChecks` for hands leaving the crop and for changes in head height
relative to a fixed landmark. A visible nod may explain the latter. Any open
motion check keeps still selection unverified. For `prop_contact_change` trace the
thumb to the last identifiable face before the edge came into view. Check for
a visible release. `motionContinuity` stays unverified until playback
is checked outside this still reader. Record that review separately.
Reject a visible contradiction even when the moment and hand state match. For a still with no
footage, report the picture decision and the motion decision separately. Keep unobserved
movement open. At playback require evidence of the start, action, each waypoint and end.
If a physical mark cannot be identified, state which sign, hinge or corner would settle it.
Do not move a fixed mark to match a generated mistake.
