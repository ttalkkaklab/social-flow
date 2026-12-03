# Iteration 1 summary

Score 80, P0 1 (criterion 3: measured effect 6 of 20). Objective gate: build 0, npm test 0 (1528/1528).

## Done in iteration 1

- C1 three.js guide (location-guide.js, location-guide-runtime), build without Blender, shotFrame three.js lane.
- C2 `location_manage match` (panel guides, score, overlay, next steps).
- C3 guide as Image 1, real place as Image 2, back panels give way first; guide lane prompt gives Image 1 the crop and
  screen placement; the guide camera frames the whole on-screen cast; `guide_cast_outside`.
- C4 composition check on record (score, overlay with figure outlines, `composition_off_guide`); per-person score
  dropped after the validity checks.
- C5 `location_set_recommended`, docs, CLAUDE.md directive (2026-12-03).
- Pilot run 1 (invalid) and run 2 recorded in pilot.md; validity.md.

## Fix directives carried forward (verifier order)

1. Criterion 3 (P0): the image model drew the words and the place picture, not Image 1, in s0036 and s0044. Strengthen
   the guide lane in server/src/storyboard.ts (lead with the guide instruction, stop competing framing words), then
   rerun the three-shot pilot once and rescore. Tune on other staff-room shots, not on the three measured ones.
2. location-assets.md: Blender-only sentences at ~120 (build makes source.blend, Blender renders are the appearance
   authority) and ~238 (fresh Blender start composition on the review page); check ~278.
3. Optional: the score passes a picture whose camera drifted (s0034 0.272); say so in the docs or strengthen the check.

## Pilot copy issue

`shot_image complete` in the pilot copies refuses on three unrelated cast members' unreadable panels.json, so the
composition check prints but is not written to the copies' boards. Fix the copies before run 3.
