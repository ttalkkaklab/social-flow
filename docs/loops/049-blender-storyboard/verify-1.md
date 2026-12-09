# Independent evaluation, first pass

The working tree scored **56/100** with five blocking defects. The build and all 1,677 tests passed. Skill lint passed all 17 rules across 39 skills. The whitespace check passed.

| Criterion | Score | Observation |
| --- | ---: | --- |
| Workflow and rendering | 8/40 | Removing a scene reel after an image request blocked adoption. Restoring the bytes restored coverage. Four other capabilities failed. |
| Objective checks | 25/25 | All three checks passed. |
| Regression tests | 3/15 | Tests caught absent reels. They passed with the defects below. |
| Evidence and repeatability | 10/10 | The verifier called the bundled MCP server, decoded a 96-frame 640×360 Blender reel and inspected camera samples and outgoing input hashes. |
| Scope and compatibility | 10/10 | The test board, moving handover and fixed Dutch angle remained usable. |

1. A 0.019-degree left turn followed by a 34-degree right turn passed as a left pan. A straight dolly passed as an arc. A lens-only change passed as a whip pan. Forward descent passed as an upward drone pullback. Forward movement with a longer lens passed as a dolly zoom. Pure forward movement passed as side tracking.
2. The verifier rendered a frontal close-up of a named actor with the camera facing the opposite wall. All three samples placed the actor outside the frame. The director accepted the reel.
3. Replacing a handover with an escape in the performed action kept the old reel current. Edits to visible prop direction had the same result.
4. Removing the second shot's opening PNG allowed director handoff and an image request for the first shot.
5. Start, via and landing requests on a moving shot all sent the same opening PNG, with SHA-256 prefix `e0e04369`.

A further probe found that the automatic camera could frame a static set object but could not resolve a staged sheet prop by ID.

ASTRA_LOOP_RESULT: score=56 verdict=FAIL p0=5 iter=1
