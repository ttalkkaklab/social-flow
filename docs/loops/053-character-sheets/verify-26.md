# Independent verification, round 26

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 passed stale registration and owner checks in character-panels.js 132–208 and 344–350. 2 passed preview separation at video-production.js 317–325. 3 failed the mixed-shot H3 probe below. 4 passed portrait approval, override and frame checks in seedance-bindings.ts 43–79 and scene-cast.js 135–162. 5–7 passed selection, priority, crop and speech probes in character-panels.js 282–332, scene-cast.js 419–455 and video-routing.ts 1212–1241. 8 passed revision and distribution checks in video-selection.js 251–253 and 354–358. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–121, video-routing.test.mjs 1094–1539, 2934–2996 and 4770–4853 and video-image-inputs.test.mjs 120–155. Independent 49-test run, 66 bundled MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | Existing module tests, English contributions, regenerated distribution and model guidance in video-routing.md 319–348. |
| Scope | 10/10 | All 42 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

In a two-shot H3 scene, adding hands_only to a silent insert after a medium shot of a speaker removed the sheet and contradicted the instruction to show the speaking face. At scene-cast.js 415–418 and 481, keep crop ownership per shot. Apply identity-only guidance only when all relevant appearances are cropped. Test face, sheet, voice, opening and a no-face instruction scoped to shot 2.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=26
