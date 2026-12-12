# Independent verification, round 27

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 passed source and cache checks at character-panels.js 132–208. 2 passed preview separation at video-production.js 317–325. 3 passed H3 and LTX mixed-owner and voice probes in h3-scene.ts 229–237 and scene-cast.js 480–494. 4 failed explicit overrides. 5–7 passed view selection, speaker priority, cropping and omission checks in character-panels.js 282–332, scene-cast.js 411–455 and video-routing.ts 1212–1241. 8 passed revision and packaged request checks in video-selection.js 251–253 and 354–358. |
| Objective | 25/25 | Both commands exited 0 with 1,745 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 48–121, video-routing.test.mjs 1094–1575, 2970–3031 and 4864–4903 and video-voice.test.mjs 307–337. Independent 30-test selection, 66 offline MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | Existing module tests, English contributions, regenerated distribution and model guidance in video-routing.md 319–348. |
| Scope | 10/10 | All 42 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

With a distinct chosen.png for the guest and guest/back and hero/front in characterInputs, MiniMax and HeyGen counted three people. MLX included both guest portraits. At character-panels.js 473–528, scene-cast.js 468 and video-image-inputs.ts 317–319 preserve the selected guest portrait once, synchronize the character contract and opening positions and count verified same-owner views together. Retain the two-principal limit. Add this combination to the existing hosted test.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=27
