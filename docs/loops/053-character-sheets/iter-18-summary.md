## Fix directive

Seedance dropped body_only. A silent medium shot with front body and no locationFrame produced the same prompt and images as face_visible. Both requested the hero's appearance and neither excluded the face. Preserve the per-person visibility through character-panels.js 410–445 and scene-cast.js 489–496. Adjust video-routing.ts 1220–1238 to suppress this person's appearance cue while retaining the portrait for identity. Compare the two prompts with an approved face and sheet in video-routing.test.mjs 1146–1194.

ASTRA_LOOP_RESULT: score=95 verdict=FAIL p0=1 iter=18
