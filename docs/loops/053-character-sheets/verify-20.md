# Independent verification, round 20

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 and 8 passed source replacement, corrupt-cache and revision checks in character-panels.js 132–206 and video-selection.js 251–253 and 354–358. 2 passed the preview check in video-production.js 317–325. 3 and 5–7 passed single-lead, speaker, capacity, opening, crop and omission probes in h3-scene.ts 229–236, scene-cast.js 395–456, video-image-inputs.ts 71–74 and 315–319 and video-routing.ts 1220–1239 and 1300–1315. Capability 4 failed the mixed-motion case. |
| Objective | 25/25 | Both gate commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1473 and 2867–2929 and video-voice.test.mjs 303–339. Independent 47-test selection, 51 offline MCP cases and LTX probe passed. |
| Conventions | 10/10 | Existing module tests, English documentation, regenerated distribution and routing guidance in video-routing.md 319–349. |
| Scope | 10/10 | All 39 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

In character-panels.js 263–278, a turn anywhere in the shot applies to every actor. At video-routing.test.mjs 1308–1319 the hero turns around while the guest keeps her back to the camera. MiniMax, HeyGen and MLX all sent a sheet and requested the guest's appearance. Scope orientation changes to the named performer. Preserve the stationary guest's back panel and crop guidance. Add this mixed motion to the hosted test. The fourth five-round checkpoint continues under the same threshold.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=20
