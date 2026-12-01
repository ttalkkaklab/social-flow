# Scene voice continuity

Accepted 2026-12-01. Iterate until the independent score reaches 95/100, the full objective gate passes and there are zero critical defects. Share progress every three rounds.

| Criterion | Points | Evidence |
|---|---:|---|
| Functional coverage | 40 | 8 each for character and version binding with delivery cues, overlap warnings, full and partial replay diagnostics, speaker and transcript comparison, and durable take selection in assembly. Each must be reachable. A missing capability blocks release. |
| Objective gate | 25 | Both server npm run check and skill-lint exit zero. A failure blocks release. |
| Regression evidence | 15 | 3 per capability with a passing regression case. Include the real EP01 replay and controls. |
| Repository conventions | 10 | Deduct 2 for each evidenced class of violation. |
| Scope | 10 | All changes trace to the target. |

Measure replay classification accuracy separately on labeled positive and negative audio. Report its denominator, errors and limits. The software rubric does not measure perceived voice identity in new generations.

## Result

Independent scores were **92 → 92 → 98** in rounds 4, 6 and 7 respectively. Rounds 1, 2, 3 and 5 stopped at the objective gate. The final frozen run passed 1,498 server tests, with no failures or skips, and 17 skill-lint rules across 35 skills. Chrome Headless Shell was the installed renderer for the successful run. No P0 defects remained.

[Final independent evaluation](verify-7.md) · [Waveform benchmark and EP01 evidence](evidence.md) · [First assembly finding](verify-4.md) · [Single-shot finding](verify-6.md)
