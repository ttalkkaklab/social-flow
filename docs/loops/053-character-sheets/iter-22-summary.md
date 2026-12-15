## Fix directives

1. The legacy back shot size from scenes-schema.md 1016–1019 selected a sheet and an appearance instruction for a fixed rear on MiniMax, HeyGen and MLX. Use it as a fallback in character-panels.js 281–295, preserve explicit camera views and test held and turning controls.
2. Named inserts specified by cutType per scenes-schema.md 851–865 requested the hero's appearance. A hands-only close-up requested both an unseen face and a visible face and shoulders. Use subject-relative framing for video details in character-panels.js 209–215 and the video prompt path. Assert the serialized prompt and original face attachment.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=2 iter=22
