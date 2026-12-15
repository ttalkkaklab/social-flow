# Independent verification, round 19

**93/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 and 8 passed source, cache and revision checks in character-panels.js 132–206 and video-selection.js 251–253,354–358. 2 passed preview checks in video-production.js 317–325. 3 and 5–7 passed gateway, crop, voice, capacity and opening checks in h3-scene.ts 225–238, scene-cast.js 395–456, video-image-inputs.ts 71–74 and 318–319 and video-routing.ts 1212–1240. Capability 4 failed explicit overrides. |
| Objective | 25/25 | Both gate commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1447 and 2843–2904, video-image-inputs.test.mjs 142–155 and video-voice.test.mjs 305–327. Independent 57-test selection, 51 offline MCP cases and LTX probe passed. |
| Conventions | 8/10 | Existing module tests, English contributions, distribution and routing conform. scenes-schema.md 2179 still states that GenAI only references speakers. |
| Scope | 10/10 | All 39 tracked changes fit the request. Clean diff. No unrelated regression confirmed. |

## Fix directive

The Seedance face_visible case with back body for a visitor smiling over her shoulder forbade showing the face twice and matched body_only exactly. MiniMax applied a rear view targeting the guest to the explicitly front-facing hero. Respect each person's explicit visibility and scope the camera's rear view to its subject in character-panels.js 260–265 and 278–282 and video-routing.ts 1230–1238. Add both regressions to video-routing.test.mjs 1206–1210 and 1295 and update scenes-schema.md 2179 to describe silent leads.

ASTRA_LOOP_RESULT: score=93 verdict=FAIL p0=1 iter=19
