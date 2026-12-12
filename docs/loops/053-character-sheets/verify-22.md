# Independent verification, round 22

**90/100 with two blocking defects**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 30/40 | 1 and 8 passed ownership, source and revision checks in character-panels.js 132–206 and video-selection.js 354–358. 2 passed preview checks in video-production.js 317–323. 3 passed H3/LTX owner and voice checks at h3-scene.ts 225–237. 4 passed explicit override, Seedance and MAGI frame checks in scene-cast.js 129–152 and 449–465, seedance-bindings.ts 43–64 and video-routing.test.mjs 4763–4785. 6 passed speaker ordering and budget checks in scene-cast.js 410–446 and video-image-inputs.ts 315–319. 5 and 7 failed below. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 48–119, video-routing.test.mjs 1094–1474, 2869–2931 and 4763–4785, video-image-inputs.test.mjs 139–155 and video-voice.test.mjs 303–337. Independent 70-test selection, 51 offline bundled MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | Existing module tests, English documentation, regenerated bundle and routing guidance in video-routing.md 319–348. |
| Scope | 10/10 | All 39 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directives

1. The legacy back shot size from scenes-schema.md 1016–1019 selected a sheet and an appearance instruction for a fixed rear on MiniMax, HeyGen and MLX. Use it as a fallback in character-panels.js 281–295, preserve explicit camera views and test held and turning controls.
2. Named inserts specified by cutType per scenes-schema.md 851–865 requested the hero's appearance. A hands-only close-up requested both an unseen face and a visible face and shoulders. Use subject-relative framing for video details in character-panels.js 209–215 and the video prompt path. Assert the serialized prompt and original face attachment.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=2 iter=22
