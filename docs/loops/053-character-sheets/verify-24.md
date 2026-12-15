# Independent verification, round 24

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | Capability 1 failed. 2 passed preview and still separation at video-production.js 317–325. 3 passed H3/LTX mixed ownership and voice checks at h3-scene.ts 229–237. 4 passed explicit originals, Seedance approvals and MAGI frames in scene-cast.js 124–152 and 440–465, seedance-bindings.ts 43–64 and video-routing.test.mjs 4792–4830. 5–7 passed rear, turn, insert, speaker priority, distinct-person limits, opening and omission checks in character-panels.js 280–330, video-image-inputs.ts 315–319 and video-routing.ts 1212–1240. 8 passed cache and revision checks in character-panels.js 179–206 and video-selection.js 251–253 and 354–358. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 48–121, video-routing.test.mjs 1094–1504, 2898–2960 and 4792–4830 and video-voice.test.mjs 303–339. Independent 32-test selection, 66 bundled MCP cases and LTX mixed-crop probe passed. |
| Conventions | 10/10 | Existing module tests, English documentation, regenerated bundle and provider constraints in video-routing.md 319–348. |
| Scope | 10/10 | All 42 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

In scene-cast.js 168–174, 206–210, 224 and 451–454, MiniMax, HeyGen and MLX silently submitted a stale board thumbnail in the offline request when the replacement face disappeared or its registration had an episode_scene purpose. Distinguish a missing legacy manifest from a broken registration. Keep optional body views and explicit approved overrides. Add missing replacement and wrong-purpose cases to the hosted test.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=24
