# Iteration 2 summary

Score 83 (history 80 → 83), P0 1 (criterion 3, 6/20). Gate: build 0, tests 1529/1529.

Done this iteration
- Placement sentence measured from the set camera (`screenPlacement`, location-assets.js) on the guide lane
  (storyboard.ts); test in location.test.mjs. Tuned on dev shots s0040/s0045 first (pilot dev/NOTES.md): stripping
  framing words made it worse; the placement sentence put both people inside their outlines on both dev shots.
- Run 3 of the pilot (pilot.md): s0034 sides right in new, swapped in old, but new scored lower; s0036 and s0044 both
  arms draw the same picture (the story sentence fixes the sides); gaps inside the resample noise (0.02–0.15).
- A room-only score variant was tried and rejected (validity.md): it ranked the known-swapped dev pictures first.
- location-assets.md: Blender-only sentences fixed; the score's camera-drift limit documented.

Carried forward (verify-2.md Fix Directives)
1. Criterion 3: guide-dominant generation, ≥2 samples per arm, same three shots.
2. A `guide_cast_outside` test.
3. Scope the CLAUDE.md 2026-12-03 claim to the evidence.

Open structural problem: the whole-frame score is near chance on people-filled frames, and in two of the three frozen
pilot shots the story text already fixes the people's sides, so "new beats old" has little to measure there.
