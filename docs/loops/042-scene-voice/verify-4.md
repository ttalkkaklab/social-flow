# Independent review, round 4

| Criterion | Score |
|---|---:|
| Feature coverage | 32/40 |
| Objective gate | 25/25 |
| Regression evidence | 15/15 |
| Conventions | 10/10 |
| Scope | 10/10 |

The reviewer reproduced all four EP01 waveform findings and a substitution in card-based assembly. With the selected take in visual.clip, a different clip in visual.renderedFile and that second path in segs.tsv, the old preflight accepted the wrong media. The pin and actual assembly source used different field precedence.

Fix directive: compare the source resolved for every emitted segment against the chosen file and cover conflicting values in the assembly regression.

ASTRA_LOOP_RESULT: score=92 verdict=FAIL p0=1 iter=4
