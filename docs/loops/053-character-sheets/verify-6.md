# Independent verification, round 6

**90/100 with two blocking defects**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 30/40 | Passed 1, 2, 3, 5, 7 and 8. Character panel checks at character-panels.js 114–148 and 161–234, video-production.js 317–323, h3-scene.ts 229–236 and shot-video.js 167–192. H3 and LTX probes matched face, rear and hands expectations. MiniMax, HeyGen and MLX passed 15 offline MCP cases. |
| Objective | 25/25 | Both commands exited 0, with 1,741 tests and 17 skill rules. |
| Coverage | 15/15 | All eight areas have coverage in character-panels.test.mjs 85–109, video-routing.test.mjs 1094–1268 and 2640–2697, and video-voice.test.mjs 303–334. |
| Conventions | 10/10 | Diff and lint clean. Existing test modules, English docs and distribution updated. |
| Scope | 10/10 | All 39 files fit the request. No unrelated regression found. |

## Fix directives

1. In video-voice.ts 129 a default standalone MSR voice lookup requires an unused rear panel. Removing only hero/back.png from video-voice.test.mjs 303–318 fails. Use the available registered paths while retaining strict checks on explicitly combined sources. Test two voices.
2. In scene-cast.js 396–454 the generated sheet precedes a selected guest original on MiniMax and Higgsfield. Prioritize all faces and preserve prop positions. Three leads on MiniMax lost a face to secondary views despite free slots. Eight distinct Seedance 2.0 openings lost the last picture to a sheet. Use the adapter's actual limits and reserve compositions before supplementary views.

The review covered offline selection and serialization. No live generation was used.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=2 iter=6
