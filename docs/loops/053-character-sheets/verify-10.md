# Independent verification, round 10

**95/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | Capabilities 1–6 and 8 passed. Registered sources and caching in character-panels.js 114–188, preview in video-production.js 317–324, priority in scene-cast.js 385–452, hosted cap in video-image-inputs.ts 315–318, approval in seedance-bindings.ts 43–60 and revision in video-selection.js 354–358. H3 and LTX tests confirmed the selected third portrait and speaker. |
| Objective | 25/25 | Both commands exited 0. The suite passed 1,743 tests and 39 skills. Independent lint and the offline MCP probe exited 0. |
| Coverage | 15/15 | Eight areas in character-panels.test.mjs 85–108, video-routing.test.mjs 1094–1352 and 2746–2807, video-image-inputs.test.mjs 152–155. |
| Conventions | 10/10 | Clean diff, module test files, English docs and updated distribution. |
| Scope | 10/10 | All 39 files fit the target. Installed package verified. No unrelated regression found. |

## Fix directive

For capability 7, an explicit hands-only crop without locationFrame lost its visibility rule when a saved H3 prompt was used. A visible speaker with a second person's hand and headed set to the speaker failed input validation on H3 and LTX. Preserve original per-person crops through validation and projection in shot-video.js 171–180, character-panels.js 361–364 and video-routing.ts 1218–1221. Test both cases including serialized crop, owner, opening and speaker voice. The second five-round checkpoint continues until all blocking defects are resolved.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=10
