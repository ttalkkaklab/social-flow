# Iteration 26

The version 2 validator follows camera size and angle across sentences. A
medium shot and a high angle can describe one camera, as can different
framings reached by continuous travel. Time jumps, changes of scene and
splices belong at boundaries. The validator runs at prompt save and on both
the authored and resolved request. It ignores dialogue and visible text when
checking instructions that skip, repeat or replace an approved turn.

Two focused tests failed before the change. All eight focused checks passed
on the revision. The new route test rejects nine conflicting drafts before
saving, checks the original hash and confirms zero local dispatches after
direct file changes. A gesture after the final line remains valid.

The first full run rejected an adapter's opening size on the line after an
action. Distinguish a composition label from a new subject. The H3, LTX
and Seedance case then passed, with an added regression in the run tests.
All 1,780 tests in 90 suites passed without skips. The 17 skill rules,
17 additional checks, staged install and three review states passed.
