## Fix directives

1. MiniMax and HeyGen chose a reference route but video-routing.ts 1725–1727 rejected silent shots. Exercise final planning.
2. H3 native off-screen speech with two other visible leads exceeded the two-person limit. Reserve the actual voice owner in scene-cast.js 380–389 before assigning the remaining slots. Verify the pinned voice and omission.
3. A shot with a cropped owner and no lines lost its portrait on Seedance and failed on FastH3. Include the owner in scene-cast.js route selection before applying the visible-cast filter. Test a named insert and a pure object.

ASTRA_LOOP_RESULT: iter=3 score=75 verdict=FAIL p0=3
