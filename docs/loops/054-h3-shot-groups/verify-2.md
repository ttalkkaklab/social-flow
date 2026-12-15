# Independent adversarial review, iteration 2

**90/100 · FAIL · 1 P0** on the iteration 2 snapshot.

| Criterion | Score | Evidence |
|---|---:|---|
| Function and real EP03 | 33/40 | `shot-groups.js:60–117`, `video-routing.ts:1172–1216,1256–1294`, EP03 `state.json:294–331`. Verified four requests totaling 972 frames, all seven required picture hashes, ordered native dialogue and linked cards in the exported page. |
| Full checks | 25/25 | Combined gate exit 0. The log records 1,804 tests passing and 17 lint rules across 39 skills. |
| Regression tests | 13/15 | `camera-groups.test.mjs:5–44`, `video-routing.test.mjs:2692–2748`, `verify-build-plan.test.mjs:105–108` and `storyboard-html.test.mjs:1039–1045`. Missing coverage for the two defects below. |
| Conventions | 9/10 | `bundle.js:164135–164156`, `generate-cut-videos/SKILL.md:23–48`. Confirmed 197 distinct tools. `tools.ts:5621` contradicts the paired-call exception. |
| Scope | 10/10 | The diff check passed. Backup comparison verified unchanged creative source, approvals, plan files and all 12 jobs. |

**P0 — Reconciled spending can be lost.** `camera-groups.ts:172–179` creates the ledger without the opening amount. A memory-only reproduction of the built transaction showed that grouping first changed the initial balance from $4 to $0, allowing a $2 reservation against a $5 cap. See `video-state.ts:96–113` and `video-routing.ts:2738–2739`. Preserve the reconciled balance and test rejection before dispatch.

**P1 — Protected pairs cannot be revised.** A simulated completed pair with revised dialogue retained its old basis at `camera-groups.ts:112–125`. Planning failed with `group_stale` at `shot-groups.js:99–101`, and separating failed with `group_protected`. Allow compatible revisions with fresh approval epochs while preserving historical takes.

**P2 — Clarify tool guidance.** Restrict the individual shot-ID instruction at `tools.ts:5621` to unpaired shots.

No live generation or quality evaluation occurred.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=2
