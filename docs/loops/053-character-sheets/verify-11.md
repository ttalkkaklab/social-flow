# Independent verification, round 11

**90/100 with two blocking defects**

| Criterion | Points | Evidence |
| --- | ---: | --- |
| Functionality | 30/40 | Capabilities 1–4, 6 and 8 verified at character-panels.js 114–189, video-production.js 317–324, h3-scene.ts 229–235, seedance-bindings.ts 46–60, scene-cast.js 395–428 and 479–513, and video-selection.js 251–253 and 354–358. |
| Objective | 25/25 | Both commands exited 0, 1,743 tests passed. Independent skill lint exited 0. |
| Coverage | 15/15 | Eight areas covered in character-panels.test.mjs 48–60 and 85–108, video-routing.test.mjs 1094–1239, 1267–1374, 2769–2830 and an LTX mixed crop probe. |
| Conventions | 10/10 | Clean diff, module tests, updated catalog, bundle and English documentation. |
| Scope | 10/10 | All 39 files fit the request. No unrelated regression found. |

## Fix directives

1. A rear shot with a turn to face the camera received a back and a crop prohibition on MiniMax, HeyGen and MLX. Detect the transition in character-panels.js 204–206 before assigning a fixed rear. Test the serialized sheet and framing.
2. A silent characterInputs hand owner with empty character and headed lists was lost on MiniMax and HeyGen and failed planning on MLX. Include the owner in reference selection at scene-cast.js 81–83. Test both owner declarations and a pure object.

The verifier used temporary fixtures, disabled networking and submitted no jobs.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=2 iter=11
