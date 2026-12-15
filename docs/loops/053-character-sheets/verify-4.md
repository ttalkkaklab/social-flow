# Independent verification, round 4

**73/100 · FAIL · 3 P0 defects**

| Criterion | Awarded | Evidence and attempted refutation |
|---|---:|---|
| Functional completeness | 25/40 | Passed 1, 3, 5, 6 and 8. `skills/channel/references/character-panels.js:114–181,195–228` binds owned sources, hashes and shot views. `server/src/h3-scene.ts:225–237` preserves roles. An offline LTX fixture yielded a face, sheet and correct voice. `skills/_shared/scene-cast.js:380–403,425–426,475` prioritizes speakers and reports omissions. `server/dist/bundle.js:99431,105651,141051` contains the projection and warnings. |
| Objective gate | 25/25 | Both commands exited 0 with 1,741 passes, zero failures and 17 lint rules across 39 skills. Independent lint rerun exited 0. |
| Regression tests | 15/15 | Eight capabilities exercised in `server/test/character-panels.test.mjs:85–109`, `server/test/video-routing.test.mjs:1094–1253,2644–2680`, `server/test/video-image-inputs.test.mjs:150–155` and `server/test/video-voice.test.mjs:317–322`. |
| Conventions | 8/10 | Test layout and shipped output conform. One adapter description still contradicts the policy. |
| Scope and regressions | 0/10 | The timing-only read gained file-writing side effects. |

## Fix directives

1. Timing inspection renders a sheet. In the fixture at `server/test/video-routing.test.mjs:1183–1210`, calling only `readShotVideoTiming(f.episode,'s1')` created a sheet and its checksum. Skip projection or force preview on selection-only reads in `skills/_shared/video-selection.js:251–253`. Assert the folder stays untouched.
2. A cropped shot loses an explicitly selected original. In the same fixture a visible hero keeps hero-alt.png, but a cropped hero falls back to hero/face.png. Preserve and validate selected portraits in `skills/storyboard/references/shot-video.js:185–188` without restoring blocking.
3. In `server/test/video-routing.test.mjs:1243–1250`, remove only hero/back.png. The silent H3 hand insert produces an empty cast. HeyGen fails with missing video references. Resolve and validate the face independently in `skills/_shared/scene-cast.js:405–410`, then check optional views. Add the partial-set regression.
4. Update the silent cast description in `server/src/video-registry.ts:172`.

All additional probes used isolated temporary fixtures with a mocked gateway. No live submissions.

ASTRA_LOOP_RESULT: iter=4 score=73 verdict=FAIL p0=3
