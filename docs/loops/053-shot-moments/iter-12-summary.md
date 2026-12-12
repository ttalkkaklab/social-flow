# Iteration 12

The production copy now reads the same shot projection as the model call.
The comparison covers the effective opening, action and closing state,
performance timing, camera, cast, shared direction, scoped story beats and
required picture roles. It ignores the review captions, image file versions
and the editable prompt.

A regression writes a new action through the public shot editor and then
tests a change to the ending alone. The new plan for the original contains
each change. The existing copy cannot plan, approve or dispatch either
older version. Changing a caption alone still permits a retake.

The action case failed before the change. It passed with the closing-state
case after the fix. All 1,766 tests in 90 suites passed without skips. The
39 skills, 17 additional checks, isolated installation, public round trip
and three browser states also passed.
