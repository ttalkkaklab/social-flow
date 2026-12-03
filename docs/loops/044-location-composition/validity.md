# Validity checks of the composition score (run before re-scoring the arms)

Pictures with a known answer, scored by location-guide.js compare() against the staff-room sheet guides
(locations/staff-room-front-0c60ce031f8e8a2b/front.png, locations/staff-room-back-4b8f3fc3cb36885a/back.png):

| view | picture | score | recall | chance |
|------|---------|-------|--------|--------|
| front | v2, painted from this guide | 0.318 | 0.604 | 0.419 |
| front | v1, drawn without a set | 0.109 | 0.524 | 0.466 |
| front | v2 shifted 20% sideways | 0.197 | 0.506 | 0.385 |
| front | v2 mirrored | 0.216 | 0.545 | 0.420 |
| front | v2 against the back guide | 0.169 | 0.518 | 0.420 |
| back | v2, painted from this guide | 0.413 | 0.691 | 0.474 |
| back | v1, drawn without a set | 0.241 | 0.621 | 0.501 |
| back | v2 shifted 20% sideways | 0.032 | 0.447 | 0.429 |
| back | v2 mirrored | 0.322 | 0.643 | 0.474 |
| back | v2 against the front guide | 0.056 | 0.501 | 0.471 |

The whole-frame score ranks the picture painted from the guide first in both views, above the free drawing, the
shifted and mirrored copies and the other view's guide. The margins are modest (front: 0.318 against 0.216 for the
mirror), so the score is a ranking aid read with the overlay, not a pass mark.

The per-person score (edge recall on each proxy silhouette) was dropped: in run 1 the teacher of s0044 sits behind the
desk where the proxy stands and scored −0.307, because a proxy of spheres and boxes shares few edges with a body.
People are checked on the overlay, where each guide figure is outlined in its colour.

## Tried and rejected in iteration 2: scoring the room only

Leaving the guide's people (mask widened by 4 px) out of the guide edges and the chance estimate kept the panel table
unchanged (no people there), but on the development pair where the people are known to be swapped (dev A) or inside
their outlines (dev C) it ranked the swapped picture first on both shots (s0040 A 0.227 / C 0.150; s0045 A 0.093 /
C 0.010, about 3,000 room edge points left each). A real body is wider than the proxy and hides more of the room when it
stands where the guide puts it, so a room-only score rewards a person standing elsewhere. Reverted; the shipped score
is the whole-frame one, and people are judged on the overlay.
