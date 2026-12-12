# Independent verification, round 3

The verifier awarded 75/100 with three blocking defects after the gate passed 1,737 tests and 17 skill checks.

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 25/40 | Capabilities 1, 2, 3, 5 and 8. See character-panels.js 154–231, video-production.js 317–325 and video-routing.test.mjs 1141–1183. |
| Objective gate | 25/25 | Both commands exited 0. The verifier also repeated diff and skill checks. |
| Coverage | 15/15 | Character panel, video routing, image input and voice tests cover all eight areas. The hosted matrix stopped before final planning. |
| Conventions | 10/10 | English documentation, module tests and generated distribution verified. |
| Regressions | 0/10 | Silent hosted scenes could fail during planning. |

## Fix directives

1. MiniMax and HeyGen chose a reference route but video-routing.ts 1725–1727 rejected silent shots. Exercise final planning.
2. H3 native off-screen speech with two other visible leads exceeded the two-person limit. Reserve the actual voice owner in scene-cast.js 380–389 before assigning the remaining slots. Verify the pinned voice and omission.
3. A shot with a cropped owner and no lines lost its portrait on Seedance and failed on FastH3. Include the owner in scene-cast.js route selection before applying the visible-cast filter. Test a named insert and a pure object.

ASTRA_LOOP_RESULT: iter=3 score=75 verdict=FAIL p0=3
