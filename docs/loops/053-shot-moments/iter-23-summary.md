# Iteration 23

A measured performance of eight, three and three seconds took eight seconds in
the plan. The planner now uses the longer of the reading and the language
estimate for each turn. It counts lead-in, tail-out and concurrent action once.
The shot signature tracks each reading even when the total is unchanged.
Tests cover the 14-second boundary, an overrun, stale approval and copying a take.

All three focused probes failed before the change and passed afterwards.
All 1,776 tests in 90 suites passed without skips. The 17 skill rules,
17 additional CI checks, isolated install and review pages passed.
