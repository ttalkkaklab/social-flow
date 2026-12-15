# Independent verification, round 28

**98/100, PASS. No P0 defects.** The assessment covers offline video requests. It does not measure likeness in rendered footage.

| Criterion | Awarded | Evidence and refutation |
| --- | ---: | --- |
| 1. Registration and ownership | 5/5 | character-panels.js 132–208 validates ownership, derives the file from source hashes and regenerates corrupt cache entries. |
| 2. Storyboard and stills | 5/5 | video-production.js 317–325, character-panels.js 352–356 and video-routing.test.mjs 1461–1469 verify face-only previews without writing sheets. |
| 3. Gateway H3 and LTX | 5/5 | h3-scene.ts 229–237, scene-cast.js 482–495 and video-routing.test.mjs 1425–1432 and 1504–1513. Mixed LTX crop and voice probe exited 0. |
| 4. Other routes and overrides | 5/5 | seedance-bindings.ts 43–79, scene-cast.js 135–162 and 468–509, video-image-inputs.ts 316–335. The explicit portrait and registered back are counted as one owner. video-routing.test.mjs 1336–1345, 2980–3042 and 4887–4912 covers the previous failure, approval and pinned frames. |
| 5. Face and framing | 5/5 | character-panels.js 282–332. All 66 offline bundled MCP cases passed across MiniMax, HeyGen and MLX, including turns, fixed rear views and inserts. |
| 6. Budget and priority | 5/5 | scene-cast.js 411–455 and 570, video-routing.ts 1301–1316 and video-routing.test.mjs 1315–1345 and 1516–1534 confirm speaker priority, distinct principal caps, preserved openings and omissions. |
| 7. Inserts and dialogue | 5/5 | shot-video.js 165–191, video-routing.ts 1214–1239 and video-routing.test.mjs 1170–1198 and 1529–1585 cover named hands, pure objects and retained voice. |
| 8. Review and distribution | 5/5 | video-selection.js 251–253 and 354–358, video-routing.test.mjs 1475–1493 and server/dist/bundle.js 98831–98833 and 99632. Verified the bundled MCP process offline. |
| Objective gate | 25/25 | Both commands exited 0 with 1,745 passes, zero failures and 17 lint rules. Independent lint exited 0. |
| Regression coverage | 15/15 | All eight capabilities exercised by the cited tests plus character-panels.test.mjs 48–121, video-image-inputs.test.mjs 120–155 and video-voice.test.mjs 307–337. |
| Conventions | 8/10 | CLAUDE.md 1337 and skills/_shared/video-routing.md 15 still instruct external narration, conflicting with the native soundtrack rule and video-routing.md 341–343. CLAUDE.md 467 requires replacing superseded text. |
| Scope and regressions | 10/10 | All 42 tracked changes fit the request. Clean diff against bc2520bf. |

Removing the registered face while requesting an explicit front body panel and an alternate portrait still requires both registered files. The baseline at bc2520bf had this same contract. With valid registration, the alternate portrait and body were each sent once.

## Nonblocking correction

Update the two older speech instructions to match the native soundtrack rule and describe unsupported routes as planning refusals.

ASTRA_LOOP_RESULT: score=98 verdict=PASS p0=0 iter=28
