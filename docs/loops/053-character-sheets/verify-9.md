# Independent verification, round 9

**90/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 30/40 | Capabilities 1, 2, 3, 5, 7 and 8 passed. See character-panels.js 114–234, video-production.js 317–324, scene-cast.js 151–158, h3-scene.ts 229–236 and video-routing.ts 1212–1221. Independent H3 and LTX plans confirmed face, sheet, rear, hand and speaker bindings. The defect below blocks 4 and 6. |
| Objective | 25/25 | Both commands exited 0. The suite passed 1,743 tests and independent lint passed for 39 skills. |
| Coverage | 15/15 | Eight areas covered in character-panels.test.mjs 85–109, video-routing.test.mjs 1094–1337 and 2731–2793, video-voice.test.mjs 307–334. Regression tests for round 7 at video-routing.test.mjs 1176–1184 and 1279–1293. |
| Conventions | 10/10 | Clean diff, existing test modules, English documentation and rebuilt distribution. The bundled MCP passed 15 offline cases. |
| Scope | 10/10 | All 39 files fit the scope. No unrelated regression found. |

## Fix directive

In scene-cast.js 389–392, 423–442 and 476–478, automatic faces fill both slots before a selected third principal. With hero speaking and a third.png override, H3 and LTX reject three identities. MiniMax also enforces the two-person rule. Choosing the registered third face instead drops that person. Reserve speakers and explicit principals within the same budget before automatic leads. Check canonical and custom third portraits, the opening and the omitted guest.

The independent review assessed offline requests only.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=9
