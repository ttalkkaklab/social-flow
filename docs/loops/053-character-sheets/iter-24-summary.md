## Fix directive

In scene-cast.js 168–174, 206–210, 224 and 451–454, MiniMax, HeyGen and MLX silently submitted a stale board thumbnail in the offline request when the replacement face disappeared or its registration had an episode_scene purpose. Distinguish a missing legacy manifest from a broken registration. Keep optional body views and explicit approved overrides. Add missing replacement and wrong-purpose cases to the hosted test.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=24
