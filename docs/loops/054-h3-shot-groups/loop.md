# Camera groups in Social Flow

2026-12-13 · A, feature implementation · frozen before implementation at cd09a3ad

Goal as approved before implementation — improve the plugin, apply it to the EP03 storyboard and reach at least 95/100 in independent adversarial review.

| Criterion | Points | Evidence |
|---|---:|---|
| Function and real EP03 | 40 | Safe adjacent H3 pairs within the model budget, usable planner, real references and native speech in correct order, retained editing identities, user-visible EP03 board and protected prior work |
| Full checks | 25 | Both commands below pass on this revision |
| Regression tests | 15 | Positive serialized request and negative safety cases, compatibility and review |
| Conventions | 10 | Shared contracts, English sources, Korean UI, built distribution and skill instructions |
| Scope | 10 | Focused plugin changes, no unrelated changes to the project or production |

TEST_CMD = (cd server && npm run check) && node skills/platform-guide/references/skill-lint.js

Five iterations per batch. Stop at 95/100 or more, both commands green and zero P0. Every scored iteration uses a fresh independent adversarial verifier. P0 includes unsafe spending or stale approvals, lost required pictures or speech, destroyed work, missing EP03 update and a failing gate. No live video submission. Distinguish observed request behavior from generated quality.

## Result

| Iteration | Full checks | Independent review | P0 | Result |
|---|---|---|---:|---|
| 1 | Failed on startup, reference grid and tool inventory | Skipped after gate failure | 1 | Fail |
| 2 | 1,804 tests, 17 rules across 39 skills | 90/100 | 1 | Fail |
| 3 | 1,805 tests, 17 rules across 39 skills | 96/100 | 0 | Pass |

The third iteration met the stop condition. See [the independent report](verify-3.md) and [the EP03 check](ep03-review.md).
