# Independent verification, round 21

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 and 8 passed source and revision checks in character-panels.js 132–206 and video-selection.js 251–253 and 354–358. 2 passed preview checks in video-production.js 317–325. 3 passed H3 and LTX including a mixed crop, medium, insert and rear at h3-scene.ts 229–236. 5–7 passed actor motion, speaker, capacity and opening checks in scene-cast.js 395–456, video-image-inputs.ts 315–319, shot-video.js 168–189 and video-routing.ts 1220–1239. Capability 4 failed the MAGI frame contract. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–100, video-routing.test.mjs 1218–1474 and video-voice.test.mjs 303–339. Independent 27-test selection, 51 offline bundled MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | Existing module tests, English documentation, regenerated distribution, routing constraints in video-routing.md 309–348. |
| Scope | 10/10 | All 39 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

The MAGI 2 test at video-routing.test.mjs 4743–4747 has no named cast. With a registered hero and empty position slots the baseline sent only start_image. Adding automatic sheets made the planner fail. Respect pinned first and first_last modes in scene-cast.js 88, 140–159 and 378–382 before adding automatic portraits or sheets. Preserve rejection of incompatible authored inputs. Extend the existing MAGI test with a registered actor in both modes.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=21
