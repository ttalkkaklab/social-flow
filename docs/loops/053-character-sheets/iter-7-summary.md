## Fix directives

1. P0. Automatic references in scene-cast.js 151–158, 221–224 and 437–440 promote a stale board face to an explicit override. Changing the registration to current.png while keeping face.png sends the old face on H3, LTX and MiniMax. Resolve current registrations first. Preserve explicit selections. Test the new face, regenerated sheet, context and plan ID while the superseded file still exists.
2. P1. In character-panels.js 339–346, a Seedance close-up with an approved face and no camera view loses eligibility when back.png is absent. Add a separate test.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=7
