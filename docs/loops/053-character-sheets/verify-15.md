# Independent verification, round 15

**95/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | All except 5 passed. See character-panels.js 114–188, video-production.js 317–324, scene-cast.js 385–455 and 476–514, video-image-inputs.ts 314–318, seedance-bindings.ts 45–57, shot-video.js 168–189 and video-routing.ts 1220–1239. The 42 baseline offline MCP checks and LTX probe passed. |
| Objective | 25/25 | Both commands exited 0 with 1,743 tests. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–113, video-routing.test.mjs 1094–1421 and 2816–2878, video-image-inputs.test.mjs 148–157 and video-voice.test.mjs 307–334. |
| Conventions | 10/10 | Clean diff, English contributions, module tests, distribution and routing docs. |
| Scope | 10/10 | No unrelated regression confirmed. |

## Fix directive

In character-panels.js 210–225, turning away from the wall to face the camera loses the intermediate reveal. A dial quarter turn and a knob half turn with a fixed rear pose both cause an unnecessary sheet. Scope the direction to its target and check what rotates before treating a fraction as a body turn. Assert pictures and crop in the serialized cases. The third five-round checkpoint continues under the same threshold.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=15
