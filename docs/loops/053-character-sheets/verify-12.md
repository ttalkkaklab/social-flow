# Independent verification, round 12

**95/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | Capabilities 1–4 and 6–8 verified at character-panels.js 114–188 and 242–246, video-production.js 317–325, scene-cast.js 378–514, seedance-bindings.ts 43–62 and video-routing.ts 1212–1230 and 1289–1307. |
| Objective | 25/25 | Both commands exited 0, 1,743 passing tests. Independent skill lint and LTX mixed crop probe passed. |
| Coverage | 15/15 | Eight areas exercised at character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1390 and 2784–2846, video-image-inputs.test.mjs 152–155 and video-voice.test.mjs 316–325. |
| Conventions | 10/10 | Clean diff, module tests, documentation and installed bundle with 21 hosted requests validated. |
| Scope | 10/10 | All 39 files fit this change. The separate two-person maximum for MiniMax and HeyGen agrees with video-image-inputs.ts 315–318. |

## Fix directive

A rear shot with a 180-degree turn, or a slow turn followed by a direct look into the lens, got a fixed back and an instruction to keep the face out of view. Turning the head of a screw incorrectly triggered a sheet. Account for angles, intervening adverbs, object manipulation and the final orientation in character-panels.js 207–212 and 225–229. Test the serialized pictures and crop. Document native off-screen delivery constraints on LTX and hosted MiniMax and HeyGen.

The verifier used temporary offline fixtures only.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=12
