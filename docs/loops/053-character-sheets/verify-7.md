# Independent verification, round 7

**90/100 with one blocking defect**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 30/40 | Capabilities 2–7 verified at video-production.js 317–324, scene-cast.js 389–446, character-panels.js 191–234, seedance-bindings.ts 43–59 and video-routing.ts 1212–1218 and 1283–1298. H3, LTX, MiniMax and Higgsfield probes confirmed normal shot handling. The stale registration affects 1 and 8. |
| Objective | 25/25 | Both commands exited 0. The suite passed 1,743 tests and independent lint passed for 39 skills. |
| Coverage | 15/15 | All eight areas covered in character-panels.test.mjs 85–108, video-routing.test.mjs 1094–1308 and 2727–2762, video-voice.test.mjs 307–331. The stale case only tested byte changes at the same path. |
| Conventions | 10/10 | Diff and lint clean. Existing module tests, English documentation and rebuilt distribution. |
| Scope | 10/10 | All 39 files cover the target. No unrelated regressions identified. |

## Fix directives

1. P0. Automatic references in scene-cast.js 151–158, 221–224 and 437–440 promote a stale board face to an explicit override. Changing the registration to current.png while keeping face.png sends the old face on H3, LTX and MiniMax. Resolve current registrations first. Preserve explicit selections. Test the new face, regenerated sheet, context and plan ID while the superseded file still exists.
2. P1. In character-panels.js 339–346, a Seedance close-up with an approved face and no camera view loses eligibility when back.png is absent. Add a separate test.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=7
