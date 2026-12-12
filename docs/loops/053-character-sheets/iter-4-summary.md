## Fix directives

1. Timing inspection renders a sheet. In the fixture at `server/test/video-routing.test.mjs:1183–1210`, calling only `readShotVideoTiming(f.episode,'s1')` created a sheet and its checksum. Skip projection or force preview on selection-only reads in `skills/_shared/video-selection.js:251–253`. Assert the folder stays untouched.
2. A cropped shot loses an explicitly selected original. In the same fixture a visible hero keeps hero-alt.png, but a cropped hero falls back to hero/face.png. Preserve and validate selected portraits in `skills/storyboard/references/shot-video.js:185–188` without restoring blocking.
3. In `server/test/video-routing.test.mjs:1243–1250`, remove only hero/back.png. The silent H3 hand insert produces an empty cast. HeyGen fails with missing video references. Resolve and validate the face independently in `skills/_shared/scene-cast.js:405–410`, then check optional views. Add the partial-set regression.
4. Update the silent cast description in `server/src/video-registry.ts:172`.

All additional probes used isolated temporary fixtures with a mocked gateway. No live submissions.

ASTRA_LOOP_RESULT: iter=4 score=73 verdict=FAIL p0=3
