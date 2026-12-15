# Independent verification, round 14

**95/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | Capabilities 1–4, 6–8 verified in character-panels.js 114–188, video-production.js 317–325, h3-scene.ts 229–236, scene-cast.js 395–446, seedance-bindings.ts 43–57, shot-video.js 168–194 and video-routing.ts 1219–1239. The single-lead view still fails in the case below. |
| Objective | 25/25 | Both commands exited 0, 1,743 passing tests, 17 lint rules. Independent lint also passed. |
| Coverage | 15/15 | All eight capabilities covered at character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1140, 1199–1267, 1297–1419 and 2835–2856, with the LTX probe and 30 installed MCP cases. |
| Conventions | 10/10 | Clean diff, existing test files, distribution and video-routing.md 319–348. |
| Scope | 10/10 | All 39 files fit the target. No unrelated regression found. |

## Fix directive

At character-panels.js 209–220 and 231–232, an ending rear pose overrides a 180-degree turn to face the camera and a return to the wall. A chair turn with a visible face in the final state also gets a back and a crop prohibition. Prioritize explicit body turns and affirmative face reveals. Retain fixed rear prop controls. Verify the serialized face, sheet, opening and absence of a face-exclusion instruction for both cases.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=14
