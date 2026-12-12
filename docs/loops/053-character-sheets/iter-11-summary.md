## Fix directives

1. A rear shot with a turn to face the camera received a back and a crop prohibition on MiniMax, HeyGen and MLX. Detect the transition in character-panels.js 204–206 before assigning a fixed rear. Test the serialized sheet and framing.
2. A silent characterInputs hand owner with empty character and headed lists was lost on MiniMax and HeyGen and failed planning on MLX. Include the owner in reference selection at scene-cast.js 81–83. Test both owner declarations and a pure object.

The verifier used temporary fixtures, disabled networking and submitted no jobs.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=2 iter=11
