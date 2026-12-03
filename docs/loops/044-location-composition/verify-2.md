## Target Verification Report — iteration 2

### Overall Score: 83/100

| Criterion | Awarded | Max | Evidence |
|---|---|---|---|
| 1 Functional completeness C1–C5 | 35 | 35 | `screenPlacement` (location-assets.js:195), `guide_cast_outside` (:495), placement in the guide-lane prompt (storyboard.ts:3488); guide module and runtime present |
| 2 Objective gate | 20 | 20 | build exit 0; `npm test` exit 0, 1529/1529 |
| 3 Measured effect | 6 | 20 | scores.json, overlays/sheet-*.jpg |
| 4 Tests C1–C4 | 10 | 10 | location-guide.test.mjs; location.test.mjs (`screenPlacement`) |
| 5 Docs consistency | 7 | 10 | CLAUDE.md 2026-12-03 section claims a camera-and-people lock the pilot does not show (one overclaim) |
| 6 Surgical changes | 5 | 5 | diff inside the scope list |

Criterion 3 by shot (new score beats old AND overlay matches blocking):
- s0034: new 0.109 < old 0.170 — fails the score half although the overlay has the sides right (old arm swapped). 0.
- s0036: new −0.073 vs old −0.084, gap 0.011 inside the 0.148 resample noise; both arms draw the same layout and neither
  takes the guide's close foreground camera. At most 1 on a generous reading.
- s0044: gap 0.004 inside noise; the same picture in both arms, the teacher's head left of the outline. 0.
→ 20 × 1/3 = 6.

### P0
1. Criterion 3 at 6 of 20, below its P0 threshold: no shot where the new arm clearly beats the old on both measures.

### P1/P2
1. P1: `guide_cast_outside` has no test case.
2. P1: the pilot's score is near chance on people-filled frames; judging people by overlay alone is more subjective than
   the rubric intends.
3. P2: CLAUDE.md 2026-12-03 presents the guide lane as fixing composition and positions; the pilot shows the image model
   often ignores Image 1's camera. Scope the claim to the evidence.
4. P2: the pilot copies' boards carry `scene_location_conflict` errors, so `shot_image complete` was not exercised end
   to end on pilot data (only in the automated test).

### Fix Directives
1. Criterion 3: make the guide dominate generation (less competing text on the guide lane, or the guide as the sole
   framing authority with the place picture clearly secondary); rerun the same three shots with at least 2 samples per
   arm so gaps can be set against noise; record shots where new beats old by more than noise AND the overlay places
   both figures inside their outlines. Do not swap shots after seeing results.
2. location.test.mjs: one case that triggers `guide_cast_outside`.
3. CLAUDE.md 2026-12-03: scope the claim to what the pilot showed.

Recommendation: a per-figure measure tolerant of body-versus-proxy width (head centre inside the proxy's head circle)
would make criterion 3 decidable.

ASTRA_LOOP_RESULT: score=83 verdict=FAIL p0=1 iter=2
