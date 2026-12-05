# Iteration 3 summary

Score 93 (history 80 → 83 → 93), P0 1 (criterion 3, 13/20 under the user-approved amended measure). Gate: build 0,
tests 1530/1530.

Done
- User chose to amend criterion 3's measurement (loop.md "Amendment to criterion 3"): head centre within 1.5 guide
  head-circle radii, Vision detections, identities assigned from the picture, 2 pictures per arm, shot counts when both
  new pictures pass. Gated on the dev pair (swapped fail, in place pass).
- shotCamera: the lens widens so every shown head stays in frame (s0034's guide cut the teacher's head at 3%); test.
- `guide_cast_outside` test; CLAUDE.md and location-assets.md scoped to the pilot evidence; placement words use the
  proxy head height 0.91.
- Run 4: s0036 and s0044 count; s0034 fails (teacher drawn higher, Jin-su larger than the guide camera; new arm keeps
  both people on their sides where the old arm swaps them).

Carried forward (verify-3.md)
1. Placement words with head height and person scale; the bow.
2. Pre-register run 5 before generating.
