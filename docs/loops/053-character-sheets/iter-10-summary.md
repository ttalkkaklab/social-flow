## Fix directive

For capability 7, an explicit hands-only crop without locationFrame lost its visibility rule when a saved H3 prompt was used. A visible speaker with a second person's hand and headed set to the speaker failed input validation on H3 and LTX. Preserve original per-person crops through validation and projection in shot-video.js 171–180, character-panels.js 361–364 and video-routing.ts 1218–1221. Test both cases including serialized crop, owner, opening and speaker voice. The second five-round checkpoint continues until all blocking defects are resolved.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=10
