# Independent verification, round 17

**95/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | All except 6 passed. See character-panels.js 114–188 and 238–280, video-production.js 317–325, h3-scene.ts 229–236, video-voice.ts 113–145, seedance-bindings.ts 43–60, video-routing.ts 1212–1239 and video-selection.js 251–253. |
| Objective | 25/25 | Both commands exited 0 with 1,743 passes and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1425 and 2824–2877, video-image-inputs.test.mjs 142–155 and video-voice.test.mjs 305–327. Independent 26-test selection and LTX mixed crop probe passed. |
| Conventions | 10/10 | English documentation, module tests, regenerated bundle and video-routing.md 319–348. Clean diff. |
| Scope | 10/10 | All 39 tracked changes fit the target. The 51 offline MCP cases passed. |

## Fix directive

MiniMax and HeyGen count two principals as four when each face is registered in heads/ and each composite lives in the character root. Resolve ownership by registration in video-image-inputs.ts 72–74 and 315–318. Preserve the fallback for unregistered legacy files. Extend video-routing.test.mjs 1227–1259 to verify two leads, an omitted third and the opening on both routes.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=17
