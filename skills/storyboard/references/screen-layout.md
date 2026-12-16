# Keep people and furniture in place as the camera moves

## Read the floor first

Use an overhead photograph or a plan to mark feet, furniture, sightlines and
the camera path. Identify people by stable cast ID and a distinguishing feature.
Record the total cast separately from the people visible at each instant. If
the map uses numbers, keep a key that maps each number to one cast ID. A
number says nothing about when someone enters the picture.

Place people relative to fixed objects, including which side of a table they
occupy and who stands between two landmarks. Check the empty background
against the plan. Resolve a mirrored doorway or a missing chair before
directing a shot. For stills, keep the map in planning by default. For a standalone gateway
video study see [the H3 overhead comparison](../../generate-cut-videos/references/prompt-h3.md#keep-the-room-and-the-reveal-separate).
Never substitute a map for
a required opening picture, portrait, camera guide or motion reference.

## Recompute the picture for every camera

For a staged set, use [sheet staging](sheet-staging.md) to bind the marks in
`shot.location.blocking` and the move in `staging.camera`. Put required
opening landmarks in `mustShow`. Name the actors and set object IDs that
need to be readable at each guide in `visibleSubjects`. Use an empty list
for a deliberately empty picture. Include everyone intended in that guide.
If `guide_subject_mismatch` flags an unlisted person in the render, reconcile
the crop and the list before using it. Use `visibleHands` or `visibleRegions`
for an insert. Run `location_manage` with `action:"animatic"` again after a
change, or to measure a board rendered before this feature.

Inspect each camera image. Check screen order, near and far subjects, which
way their bodies face, and a fixed landmark. Check which furniture is
nearest the camera when two pieces overlap. Check gaze separately. A rear
view can reverse the left and right positions. In a side view the near person
can obscure the far person. A turn of the camera does not move anyone's feet.

The image request can use the opening and each measured guide, including
when Codex packs several references together. Version 2 video requests use
the positions for each pictured moment. H3 also ties a camera-only waypoint
to its selected picture. These cues use the shot camera. A visible head or
object centre establishes a point, never a clear view of an entire body or
piece of furniture. The plugin skips blocked points, close depth ties,
unmeasured layouts and pose-only transfers. Check the actual crop, overlaps
and contact with the floor before accepting the picture.

If a projection is unavailable, write a short sentence for the intended
camera in the image direction and each relevant video state. For example,
“From the window, Inez is nearest with her back to us. Omar is at screen
left by the door. Rae faces Inez across the table. The bookcase is behind
Rae.” Verify those relations in the staged guide or matching background.
Leave out any landmark that the camera cannot see. Describe the planned
order once. Correct the marks when automatic and authored cues disagree.

## Reveal one person at a time

For a continuous pullback, describe the solo, pair and group as ordered
moments on one shot. Say whether anyone walks or the camera uncovers
stationary people. Give the pair a readable beat and check both edges
before the third reveal. Check the end positions against the furniture even
when the count is correct. Keep printed keys and the overhead camera out of
the finished shot. Review the actual take for unwanted numbers, an overhead
cut, duplicate people and a skipped pair. A guide cannot guarantee a hold.

## What the comparisons support

In one furnished room we generated 12 stills from individual portraits and
the empty room. Each of four cameras used three conditions, with no map,
an overhead photograph or its numbered version. All six front and reverse
views got the main positions right. All six side views missed at least one
essential relation. Repeating the two side views with explicit screen order,
depth, facing and landmarks recovered the main relations in all six images,
including the two without a map. Some feet and contact points remained
ambiguous. There was one image per cell and several wording changes together.
Use this result to check camera-relative instructions. It cannot establish
a provider ranking or guarantee accuracy.
