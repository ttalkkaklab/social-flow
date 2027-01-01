# Keeping a shared set across cuts

## Contents

- [Establish the room](#establish-the-room)
- [Test each camera](#test-each-camera)
- [Compare the return](#compare-the-return)
- [Portable camera plans and evidence](#portable-camera-plans-and-evidence)
- [Measure before drawing](#measure-before-drawing)
- [Check the edges and the join](#check-the-edges-and-the-join)
- [Check a focus change and an eyeline](#check-a-focus-change-and-an-eyeline)
- [Resolve a hidden mark and a repeated view](#resolve-a-hidden-mark-and-a-repeated-view)

## Establish the room

Before shot prompts, put the occupants, seat marks and fixed landmarks of a continuing set in
`SB_DOC.spatialContinuity`. Keep the same map through scene changes, cutaways and sequences.
Use `storyboard_read` to retrieve it. With `storyboard_apply`, merge the property into the complete
existing `globals.SB_DOC` and supply the current `expectedSha256`. Preserve cast, props and places.
For a whole site, key each place by `<site>/<zone>`, such as `market/dining`. Keep every
zone in the same Blender coordinate system. On legacy boards use the Blender location ID
or the stable `shot.location.continuityGroup` if set.
Use a different group for a different physical set. Cameras on opposite sides of a table share
one world. Converting two local origins requires measuring them against common set marks.

```json
{
  "version":1,
  "places":{
    "hall":{
      "actors":{
        "guest":{"position":[-1,0,0],"height":1.65,"seat":"aisle","target":"host"},
        "host":{"position":[1,0,0],"height":1.65,"seat":"window","target":"guest"}
      },
      "landmarks":{"lamp":[-1,1,2]},
      "changes":{
        "s0004":[
          {"phase":"middle","kind":"look","actor":"guest","target":"lamp","reason":"The bulb flashes."},
          {"phase":"end","kind":"exit","actor":"host","reason":"The host leaves through the door."}
        ]
      }
    }
  }
}
```

Identify a repeatable point on a large object, such as the near hinge of a door or the rear
right corner of a counter. Name that mark on the set. Do not compare the centre of the
visible portion with the origin of the entire mesh. If the reference point is cropped or
hidden, report the partial view and keep the exact position unverified.

Use metres in Blender XYZ, Z up. Position is the root of a person or the centre of a landmark mesh.
`height` is in metres. Match mesh names to landmark IDs. Record a change at `start`, `middle` or
`end` of the shot where the viewer sees the cause. A `move` supplies the new position and
seat if seated. An `enter` supplies position and height. An `exit` lasts until the next entrance.
A `look` changes only the target. Keep the actor who turns away on the roster.
For a deliberate blink or a nod with closed eyes, set `eyesClosed:true` and `target:null`
on that look, without a vertical direction. Restore the target on the next look. In the
original image, distinguish closed lids from a downward glance. Record `eyesClosed:true`
only for visible closed eyes. Leave all eye fields absent for an unseen face.
Carry each place's last `composition_check` → `spatial.carry` into the next separate board's
`places` entry, then add that board's changes. For one continuous board retain the original
starting marks. Without a map the tool can derive a first shared frame from staged actors
on the current board. A new board of solo shots has no such evidence. Recover the previous
sequence's map or stage the establishing pair before generating. A matching location name alone
cannot transfer a seat from a different file.

## Test each camera

If both camera sources exist, use `shot.location.staging.camera` for production.
The measured Blender sample at the current frame takes priority over a planned key.
Reserve `places[place].cameras` for offline planning and audits without a staging path.
Production image requests require the Blender preview first. A portable camera cannot
satisfy `blender_previz_required`.

Compare the opening, midpoint, every numbered guide and the end with the shared map.
For a fixed seat, keep every floor key in `shot.location.staging.actors[].via` on its mark.
For a walk, record the destination with a `move` change and set the matching blocking
endpoint. Match a turn or a stop along the way to its own guide. If two heads trade order
in the measured preview, inspect their projections in that camera before rewriting gaze
directions. A reverse camera changes the expected order too.

For a seated lean on an offline board, keep the seat and add a change such as
`{"actor":"guest","phase":"end","kind":"pose","headOffsetM":[0.18,0,-0.1],"reason":"Rest on the next shoulder."}`.
Use the absolute displacement from the upright eyes in world metres. Key a return
with `[0,0,0]`. Check the head and the stationary seat against different features.
A pose cannot move the feet. A Blender read still needs its measured pose keys.

A deep bow can move the head past the seat. Use measured pose keys for the bend
and keep the floor coordinates fixed unless the actor steps. A `poseOffsetM` on
the projected point estimates how far a lowered head moved from its upright mark.
Check that bend against the preview and the original. The foot position and the
left-to-right order of the pair are still checked independently.

Bind the shared marks with Blender. Keep off-camera actors in blocking when a move could reveal
them. Bind every projected witness in the shot cast or bystanders and include their ID in each
applicable `visibleSubjects`. Use the actual delivery aspect. Rebuild the preview after a change.
The tool projects per-camera left to right positions, depth and target direction. It uses measured
head rays when available and otherwise estimates head height from the root. A head outside the
crop or behind a column can still leave a hand or shoulder visible. Check the full frame and
record a partial observation for that edge. A missing rig cannot establish occlusion. Compare
the named blocker and the obscured body at all three instants.

For a speaker at x=.25 looking at a listener at x=.75 the expected look is right. Their reply
looks left. A camera reverse can change those projections while the seats remain fixed. A
shared look at an offscreen door can point both faces right. Leave a view of the doorway or
a distinct shoulder, height or distance cue if a third person could be the listener. A close
single can sit at frame centre. Preserve looking room and the established partner's height.
When crossing the line, show a crossing, neutral view or new master before resuming singles.
Write the reason for a withheld or intentionally wrong look in `shot.eyeline`.

## Compare the return

Open each picture before reading its prompt. Mark heads and landmark centres in normalized top-left
coordinates. A point at the centre has x=.5 and y=.5. Record eye direction separately from body yaw.
Pass `observations` to `composition_check` with the current shot ID and basis. For example, one
partial read has `frames:[{"phase":"start","points":[{"id":"guest","x":0.25,"y":0.49,"look":"right"}]}]`.
Include all visible actors and landmarks. Use one row per phase. For each extra middle sample marked with `guideFrame`, add a row with that one-based number and `phase:"middle"`. A guide exactly on the midpoint uses the ordinary middle row. Missing samples stay unverified.
Compare opening, action and landing against distinct native pictures or actual video frames.
For `guide_binding_conflict start` or `guide_binding_conflict end`, compare the production
frame with the matching guide. Select the intended original for both bindings and read it
again. Matching names alone are insufficient. Copies of the same bytes are acceptable.
Check each waypoint too. Open the incoming end and next opening after any repair. A stale basis
requires reading the new files. Tool findings depend on the observations supplied by the reviewer.
Inspect short-lived glances and occlusion transitions between the samples in playback.

A swap, false exit, impossible gaze or shifted landmark needs a correction before acceptance.
Restore the world mark first, then the camera, staged actors, character inputs and prompt. Regenerate
only the failing native framing. Compare hand, sleeve, contact point, prop size and state across
the cut. A hole must appear after contact, and an object must leave one hand before it changes owner.

## Portable camera plans and evidence

For an offline board without a Blender preview, add `cameras` to the place. One entry
`"s0001":{"position":[0,-4,1.5],"target":[0,0,1.5],"lensMm":36}` describes a locked
camera. Use width and height for a custom gate, and `rollDeg` for rotation. The Blender
renderer fixes its horizontal sensor at 36 mm even in portrait orientation.
At 9:16 this gives a virtual 36 × 64 mm gate. To reproduce the field on a rotated
full-frame sensor with a 36 mm long edge, multiply the virtual focal length by
36/64. A 50 mm preview corresponds to about 28 mm for that vertical angle.
Recompute depth for the real aperture and sensor. At vertical
incidence supply the planned roll to resolve the viewing side. Camera moves need measured
sampled poses. A plan cannot substitute for the Blender preview on a production route.
`spatial_unmapped` means recover the shot's place and camera before judging a group.
A single head point does not certify a hand insert. Inspect the actual fingertips and grips.

Bind exactly one ID in `momentIds` when present. Split the contact and release across
guides. In `visibleHands` you can plan either hand with `side:"either"`. A picture read
needs an observed `left` or `right` and may record body-relative `height` there. If the
owner or side is unclear, mark the read inconclusive and leave the uncertain hand out.
Before rendering, set `visibleHands` on the guide. For example
`{"actor":"guest","side":"left","holding":"slip","state":"intact"}`. Use a distinct ID per
physical copy. Keep an empty hand explicit. At a transfer name both hands while they share
contact. After release change custody in the prop ledger. A wide stance is poor evidence
for a fingertip. Use an insert for changes in perforation or a hidden edge.

For a hand insert, trace each sleeve back to its owner's shoulder in the master.
At approach, contact, rotation and release, set the visible grip in that guide's own view.
For example, add `"forearmFrom":"lower_left","thumb":"near","face":"front","height":"chest"`
to a `visibleHands` entry. Keep front tied to one feature, such as a stamp.
Trace from the pinch back toward the elbow. Choose `left`, `lower_left`, `below`,
`lower_right`, `right`, `upper_right`, `above` or `upper_left`. For flat props, the thumb
touches the `near` face, `far` face or `edge` as seen by the camera. A reverse can change
both readings while the same anatomical hand holds the object. A flip on a locked camera
needs a visible turn or release. If a wrist jumps across the grip, check the blocking first.
Keep the last good grip as a reference when regenerating the broken guide.

Have a second reader describe the sleeve and thumb before seeing the plan. Submit those
fields in `pictureReads[].hands[]`. An omitted planned cue gives `picture_grip_unverified`.
`picture_grip_conflict` blocks the still. The reader also compares successive
observed grips between guides, even when the plan omits a cue.
Use `face` for the side facing the camera and `thumb` for the side the thumb touches.
Front and near can become back and far without a change of grip only when
the camera crosses the plane of the prop or the prop turns. An over-the-shoulder
cut can stay on the same side of the paper even when the speaker changes.
Check the signed distance of both cameras from the paper at the outgoing mark.
On the same side, a face swap raises `prop_turn_unverified`. With a named world
face, a visible contradiction raises `picture_surface_conflict` and blocks selection.
For a held sheet set `form:"flat"` and supply both fields. Give a held tool
such as a punch `form:"solid"` instead. If neither the surface nor the shape is
known, `prop_form_unknown` keeps the join open. Mark the plane before a reverse.
When the old plane is missing or the angle is grazing, a side change stays
unverified. Identify the surface from the original or obtain a clearer setup.
Front and near followed by back and near requires evidence of a new contact. Record
`face:"edge"` during a turn. This alone cannot establish a release. If the crop
hides the contact, omit the hidden field and leave the join unverified. Matching
two planned wrists does not explain a jump across a locked shot. Show the
intervening turn or release and check the take.
For an on-screen reader, sight along the plane from the actor's eyes as well as the lens.
If the edge, print and reverse side dissolve into a pink streak, the direction is unknown.
Stop down and compensate with light, move the object closer to the face plane, or cut to a
separate view. Check the paper, then the reaction, at native size.
For an eye lift on a locked camera keep the opening gaze on the object and mark the later
`look` at the instant it reaches the partner. When the reaction is the payoff on a locked camera, bind a second guide with
`triggers:["result"]` and the final moment ID in `momentIds`. Reserve `cameraAnchor:"end"`
for a camera move. A close-up returning to the same line after a detail insert
still owes the audience the matching horizontal and vertical look.

Read each original with the planned action hidden. Then match that account to a moment.
Submit `pictureReads` to `composition_check`, one row for each `pictureChecks` slot. Supply
`shotId`, `slot`, current `basis`, the picture's `sha256`, `reviewer`, `observation`, observed
`momentId`, `hands` using the same actor, side, holding and state fields, and a `verdict` of
`consistent`, `conflict` or `inconclusive`. Require `pictureReview:consistent` before
selecting the image. A missing moment, stale hash, unseen hand or unresolved geography needs
a new read. Keep the returned evidence with the review. The read-only tool saves nothing.
Only submit a phase you have seen. Use `partial:true` and omit `look` when a shoulder or the back of a head hides the eyes. The position can be checked while the gaze stays unverified. A still cannot establish dwell or lens travel between guides.

## Measure before drawing

Use a portable camera for planning, an offline projection test or an audit. A production shot
still needs the Blender preview and the generator's normal reference bindings. A reconstruction
from existing artwork tests a hypothesis. It cannot independently validate that artwork.
A plan marked `ready` authorizes prompt work only. Record picture acceptance separately.

For a moving camera set `cameras[shotId]` to at least three complete poses in time order.
Begin at `at:0` and end at `at:1`. Give any intermediate guide its actual time
and one-based `guideFrame`. For example, a hold ending 1.6 seconds into a seven
second shot belongs at 0.229. A measured midpoint takes priority. Without one the
offline plan interpolates between adjacent poses at 0.5, linearly for position,
target and focal length, along the shortest arc for quaternions. Supply the
actual midpoint for an eased track. Compare projected positions against a stationary-camera control. If the geometry of
a known push cannot be distinguished from a hold, find a nearer mark or add a view.
The Blender sample at the exact frame takes precedence when available.

When a move follows a hold, take one more sample at the last stationary frame. For a
shot spanning frames 553 through 721, a departure after frame 591 gives
`at:(591-553)/(721-553)`. Match both poses against fixed landmarks. Inspect the first
moving sample for acceleration. A nod can change head height during a stationary hold.
Check perspective against the set and track focus distance to the eye at every mark.
Use the actual take to judge the duration of the hold and the focus pull.

Read `metrics.axes` as the signed side of a world line between two actors. A reply keeps
the same side. A sign flip calls for a visible bridge and a documented `shot.lineCrossing`.
Measure a reverse from that original line, with the lens perpendicular to it at 90 degrees.
Use 0 and 180 degrees for views along the line from opposite ends. Overhead has no reliable face azimuth. Compare the actor's body turn with the
eyes separately. Positive `downDeg` is pitch down from the horizontal. Aim at the actual
contact height. Framing a low object does not itself make a high angle on a face.
Use head-to-root `bodySpan` as an estimate for standing subjects, then inspect the crop.
If the chest and a handheld prop must both read, choose MCU or MS and keep the eyeline.
Use CU for the face and shoulders, then an insert for the object.

The 36 mm horizontal sensor model uses a 0.03 mm circle of confusion. Read `metrics.focusRange`
in metres. A null far limit means infinity. Compare the actual near and far subject depths with
the range before promising two sharp planes. At 75 mm, f/8 and 0.57 m only about 2.4 cm
reads sharply. Bring the two edges together in depth, stop down, back up or separate the views.
Never infer the actual aperture or focus timing from a still.

Lock the landmark definitions before drawing. Mark both sides of a wide structure as separate
named points. Verify which way the seats face relative to the screen, even if the curtain colour
matches. Record the grip of every visible hand including silent witnesses. For a palm facing
the lens, trace wrist to fingertips and identify the thumb side. For the opposite surface reverse
the test. Check the owning sleeve and any rotation through contact before naming the hand.
If two readers disagree, keep both observations and settle the reference point or request a new
view. Keep an uncertain hand or partially visible landmark unverified.

## Check the edges and the join

For a globe or sign centred just beyond the crop, put its measured radius in metres in
`places.hall.landmarkRadiiM`, keyed by the same ID as the landmark. A projected `edge`
means part of it can show. Mark the visible rim with `partial:true` and coordinates inside
the picture. Use multiple marks for a long or irregular structure. Confirm occlusion in
Blender. A spherical bound alone cannot establish the silhouette.

Use `vertical` on a `look` change to specify `up`, `level` or `down` when turning to an
object outside the cast. Record `observations[].frames[].points[].vertical` and `crop`
where readable. Accepted crop boundaries include `head`, `shoulders`, `chest`, `waist`,
`thigh`, `knees`, `full` and `detail`. Never assign a hidden eye to a target by guesswork.
A slight pitch down to the hands can still be at hand level. For portable cameras the
review flags high or low angles with less than eight degrees of tilt, bird's-eye below
thirty-five degrees, worm's-eye below twenty-five degrees (unless floor-level and angled
upward), overhead views below eighty degrees, and non-overhead cameras whose measured
roll contradicts `visual.camera.rollDeg` or `dutch`. These are review tolerances. Compare the visible surfaces and
emotional effect too. At a macro distance even f/8 may give a very thin sharp plane.
Check that each subject required in focus lies inside the estimated range.

Submit both adjacent shots' picture reads together. In each observed hand row, give
`height` when visible (`below_waist`, `waist`, `chest`, `face`, `above_head`). Compare
`joinChecks` against the blocking. A change of owner needs the shared hold and the release.
If a prop changes height, follow the lift across the cut and inspect both ends of the move.
For a staged movement in one shot, key each height on its own guide. A missing
height, unknown contact, departure or unresolved vertical shift keeps
`selection` unverified. Review the original wider view or take and record what
it shows separately. Do not infer a height from the next picture.
`stillContinuity` concerns supplied picture anchors only. `continuityDecision` still
requires the action and ending samples. Never fill those from a single held image.

## Check a focus change and an eyeline

For a rack, supply `focus.fromId` and `focus.toId` on `shot_icons` alongside
the descriptive `from`, `to` and `on`. Map those IDs to the sharp marks under
`focusMarks[shotId].start` and `.end`. Keep both planes measurable at both ends.
Give a held intermediate plane its own distance and IDs at the guide. Check
`metrics.rackSoft` and whether the intended subject actually comes into focus
in each original. A cue word alone cannot prove a pull.

Keep `shot.depth.focus` readable. Give the corresponding stable `shot.depth.focusId`
for a single target. For moderate or deep focus across several distances, map
`shot.depth.planes` to `shot.depth.planeIds` in the same order. Give each plane a
distinct staged subject, with all the opening IDs in the starting focus mark.
Check the near-to-far order and the sharp range. Later marks can change the targets.
Where a prop must also be sharp, register its measured world position. For a rack, put both settings under the same shot in the place map.

```json
{"focusMarks":{"s0004":{
  "start":{"distanceM":1.3,"ids":["pass"],"props":{"pass":[-0.1,-0.7,1.2]}},
  "end":{"distanceM":2,"ids":["guest"],"props":{"pass":[-0.1,-0.7,1.2]}}
}}}
```

Specify the camera f-stop. Include every subject meant to be sharp in each list.
Keep both planes on screen. At the opening look for the destination to be soft
and at the landing check the old target has gone soft. For a rack, mark the
observed focus of both targets at both ends. An overlap in the optical ranges
needs a change in subject spacing, lens or aperture. Check the actual take at
the cue and throughout the readable interval.
A guide-specific key such as `guide-2` takes precedence over its phase. A missing
phase inherits the opening mark. Add `middle` to measure an intermediate hold.
Compare `metrics.focusTargets` with `metrics.focusRange` at each stop. Name the
audible or visible cue and the hold before the shift. Match the arrival to its own
image. Recheck the move in the take. A diagram cannot certify that focus arrived on time.

`shot.eyeline` names the defining look of the shot. The carried target stays in force
until a timed `look` changes it. If that change introduces the defining target, the
tool checks the eyeline there. Otherwise it checks the opening. A `target:null` with
`vertical:"down"` can mark a glance at the hands. Write `shot_dialogue.shots[].lines[].to` once. The server stores it on the matching
`performance` dialogue turn, linked by group. Check `dialogueTurns` on the camera packet.
Keep the addressee unchanged until
the speaker actually addresses someone else. Reserve `self`, `audience` and
`unidentified` for self-address, direct address and a deliberately undisclosed
listener. None is a substitute for a named off-screen partner.

A simple XYZ prop mark records the projected centre and its distance. Include each visible centre in the observations. For lettering, replace its
coordinate array with an oriented surface. Here the printed side must face the lens.

```json
{"position":[0,-0.7,1.2],"normal":[0,-1,0],"readers":["camera"]}
```

Point the normal out of the printed side in Blender coordinates. If the opposite
side is the marked surface, set `face:"back"` on the prop and point its normal out
of that side. This field names the surface in the world. A hand read records
the surface the camera actually sees. Add every actor who
must actually read it to `readers`. A dot product of 0.25 or less flags a grazing or
hidden face. It does not certify contrast or print size. When the holder also has to
read, angle it toward both sightlines or give the holder and audience separate views.
For audience reading, include both `"camera"` in `readers` and the prop ID in the
sharp plane's `ids`. If focus leaves the paper for the actor, remove the audience
from the readers at that mark. A visible blur can convey colour and motion while
the text is unreadable. Confirm which side the normal describes at each turn.
Inspect the knuckles, wrist and print through the turn. Compare the prop centre
in `observations[].frames[].points` for each oriented mark. An edge-on insert needs
a separate focus mark and an account of the edge. A change of label or graphic with
no physical turn or replacement is a conflict. Recheck light, grain and background
separation after stopping down. A calculated range cannot authenticate a rendered f-stop.

## Resolve a hidden mark and a repeated view

For a portable camera without Blender samples, measure the radius of a head proxy in
metres and set `headRadiusM` on that actor before drawing. A straight ray to a point
landmark can hit this sphere at the head mark. Check `blockedBy` against the actual
Blender silhouette. A measured Blender ray takes precedence. Give a wide object several
marks so a hidden centre does not erase it. A proxy never hides a cast member.

For an over-the-shoulder frame set `visual.camera.view.mode` to `ots` and name the
`viewerId` and `subjectId`. Plan the near silhouette from the blocking render. Say
whether the crop cuts through hair, cheek, shoulder or back. When the near actor faces
away, report their visible portion as `partial:true` and leave their unseen eyes out.
The visible subject still needs a look. Never request a visible gaze from a back view.

Measure a rigid, square-on prop on the uncropped original. Divide its width by the full
image width. For example, record `"propSpans":[{"id":"pass","width":0.09}]` in the
corresponding `pictureReads` item. Omit a foreshortened or clipped view. Include the
earlier reads when selecting one shot. A return to the same camera more than 15 percent
away from the first measurement raises `prop_scale_change` even after a cutaway.
Check the measured distance to the lens and the object's orientation before redrawing.
The comparison signals a review, not a physical measurement. A missing measurement
does not certify scale.

A cut to a face does not erase an earlier handoff. Supply reads in the same
request for the full exchange. Inspect `gripSources` to find the last observed
holder of each item in that place. A shared hold can bridge two owners. A close
insert can establish the grip while leaving absolute height unknown. Compare
it with a wider contact view before asserting a match. For a hold on the same
axis, a third witness and a shared glance down need no new camera bank.


## A change between keys

On a numbered intermediate guide, add its one-based number to the change.
For instance, {"phase":"middle","guideFrame":2,"actor":"guest","kind":"look","target":"door","reason":"A bell rings."}
takes effect at the second picture and persists after it. Use a plain middle change
only for the actual midpoint. If both coincide, submit one middle observation.
For a pass-by, check the listener just before and after the turn. Watch for a visible
ear or sleeve even when the head has left the frame.

For a dolly, enter the opening distance in the shot optics. In the shared place set
`focusMarks` for the moving shot. For example, a pair on the same plane might need
`{"s0002":{"start":{"distanceM":2,"ids":["a","b"]},"middle":{"distanceM":2.7,"ids":["a","b"]},"end":{"distanceM":3.4,"ids":["a","b"]}}}`.
Use `guide-2` for a separate waypoint. Check the near and far limits at each pose,
then key the lens focus in the blocking file. Set `fStop` at each focus mark where
the aperture differs from the shot setting. A table alone cannot drive the camera.
Keep the scene policy consistent with the moving shot. Compare the spacing of two
stationary heads over the track. A change of scale without the expected perspective
or background reveal needs a new camera or take. A lean can also change the spacing.

Separate legibility from attention. A soft object goes in `props` but stays out
of `ids` if it need not be sharp. Keep a surface normal at every turn. For a thin edge
use `{"position":[0,0,1],"normal":[0,0,1],"readers":[],"edgeOn":true}` on the prop
when the lens is level with it. Mark its centre in the observed points and set
`edgeOn:true`. Keep the printed face towards the person reading it. Show the reverse
or edge to the audience when that follows from the angle. Once the audience has read
the insert, let the hands settle. Bind the last visible grip before a hand leaves frame.

Record observed `focus` as `sharp` or `soft` where detail is visible. If a design,
grille, graphic or background panel changes without a cause, describe it in
`changed` on the affected point. Set the picture verdict to `conflict` for any
such change or a lost focus target. Use `inconclusive` if the crop prevents a
decision. Never copy a projected mark into a missing observation. The checker has
no pixel classifier or knowledge of changes the reader omits.

## Check the hold and the cut

Inspect `spatial_landmark_drift` when a fixed set mark moves by more than two
percent of a frame between observed positions. Check the lens and crop against the
original before blaming an actor. A camera directly on the dialogue line keeps the
previous bank. A neutral bridge must show that same pair on the line. Give
`lineCrossing.bridgeShot` the ID of the measured neutral shot in this scene.
A one-based board number is also accepted. Prefer the ID across reorders.
Set `space.line` in `shot_icons`. A neutral view clears the label and the
previous crossing. A new `lineCrossing` writes its `to` label and clears
`lineNeutral`. Keep the previous and
next `space.line` exactly for an intentional break. Compare the measured pair
before accepting a change. A prop insert alone cannot reset the line.
For a solid object set `form:solid` in the planned hand and the independent
read. A solid claim from the read alone cannot waive a missing paper plane.
For a camera or subject crossing, show the change of side within the shot.

At each guide including the middle, compare full, face-on prop spans at the same
camera. On a dolly, `prop_track_scale` compares the estimated widths at the
first and previous marks using lens length, depth and a 36 mm gate. This check
needs a camera incidence cosine of at least 0.94 and a fully visible edge.
Omit spans for cropped, tilted or rotating edges. `prop_grip_change`
flags a change of thumb contact or sleeve direction across a cut at the same setup.
`prop_face_change` flags a turn over 120 degrees between world normals across setups.
A reverse alone cannot explain it. Locate a turn or regrip in the source action,
or leave the join unverified. For an intentional turn, capture the side-on paper
and the change of contact before the cut.
