# Iteration 15

Two failures reproduced on the previous build. An action copied into the
final H3 request could bring back a clock that named a guide. A speaker
quoting the words “Cut to the chase” could make the camera check reject
the whole line.

The shot contract now checks picture timing in actions and outcomes.
The last check also examines the prompt the adapter will send. Dialogue
and printed words remain separate from camera directions. The regression
test replans the authored prompt with nested dialogue, then proves that an
actual camera cut after that dialogue still fails.

The focused cases passed on the revised build. The 90 suites passed all
1,769 tests with no skips. The skill checks, the remaining CI checks, the
browser checks and an isolated installation of the staged tree also passed.
The local fixtures do not measure a video model's adherence to a direction.
