# Independent verification, round 18

**95/100 with one blocking defect**

| Criterion | Awarded | Evidence |
| --- | ---: | --- |
| Functionality | 35/40 | 1 and 8 passed source replacement, corrupt-cache and revision checks in character-panels.js 132–204 and video-selection.js 354–358. 2 passed preview checks in video-production.js 317–325. 3 passed gateway voice and opening checks in h3-scene.ts 229–236 and the offline LTX probe. 5–7 passed turn, rear, nested face paths, crowd omissions and mixed hand-crop checks in character-panels.js 258–291, scene-cast.js 395–456, video-image-inputs.ts 69–75 and 315–319 and video-routing.ts 1220–1239. 4 failed the explicit Seedance override. |
| Objective | 25/25 | Both commands exited 0 with 1,744 passes and 17 lint rules across 39 skills. Independent lint passed. |
| Coverage | 15/15 | Eight areas exercised in character-panels.test.mjs 85–112, video-routing.test.mjs 1094–1432 and 2826–2888, video-image-inputs.test.mjs 142–155 and video-voice.test.mjs 305–327. Independent 40-test selection, 51 offline MCP cases and LTX mixed crop probe passed. |
| Conventions | 10/10 | English documentation, existing module tests, updated distribution and video-routing.md 319–348. Clean diff. |
| Scope | 10/10 | All 39 tracked changes fit the target. No unrelated regression confirmed. |

## Fix directive

Seedance dropped body_only. A silent medium shot with front body and no locationFrame produced the same prompt and images as face_visible. Both requested the hero's appearance and neither excluded the face. Preserve the per-person visibility through character-panels.js 410–445 and scene-cast.js 489–496. Adjust video-routing.ts 1220–1238 to suppress this person's appearance cue while retaining the portrait for identity. Compare the two prompts with an approved face and sheet in video-routing.test.mjs 1146–1194.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=18
