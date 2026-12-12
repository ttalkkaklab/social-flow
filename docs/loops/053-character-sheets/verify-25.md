# Independent verification, round 25

**95/100 with one blocking defect**

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 failed in scene-cast.js 473–477. 2 passed preview and still separation in video-production.js 317–325. 3 passed H3 and LTX binding at h3-scene.ts 225–237. 4 passed model constraints in scene-cast.js 135–162 and seedance-bindings.ts 43–64. 5–7 passed view selection, speaker priority, crop and omission checks at character-panels.js 282–330, scene-cast.js 419–458 and video-routing.ts 1212–1240. 8 passed cache and revision checks at character-panels.js 181–208 and video-selection.js 251–253 and 354–358. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passing tests and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–121, video-routing.test.mjs 1094–1525, 2920–2982 and 4814–4852 and video-voice.test.mjs 303–337. Independent 50-test run, 66 bundled MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | Existing module tests, English contributions, regenerated distribution and model guidance in video-routing.md 319–348. |
| Scope | 10/10 | All 42 tracked changes fit the target. Clean diff. No unrelated regression confirmed. |

## Fix directive

After saving canonicalReferences for both media and switching the face to new.png, MiniMax, HeyGen and MLX included the old face, front and back with the new face and opening. The hero's appearance pointed to image 3. Distinguish these generated rows from explicit overrides at scene-cast.js 473–477. Refresh generated sources and keep explicit selections. Extend video-routing.test.mjs 1353–1372 to assert fresh face, matching sheet, opening and appearance slot. The fifth five-round checkpoint continues under the same threshold.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=25
