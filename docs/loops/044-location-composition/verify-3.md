## Target Verification Report — iteration 3

### Overall Score: 93/100 (criterion 3 at 13 caps the total at 93)

| Criterion | Awarded | Max | Evidence |
|---|---|---|---|
| 1 Functional completeness C1–C5 | 35 | 35 | shotCamera widening (location-assets.js:436-444) guarded for people behind the lens (z>.05), skipped for view targets, warns only for a drop ≥ 0.5 mm; no defect found |
| 2 Objective gate | 20 | 20 | re-run by the verifier: build 0; `npm test` 1530/1530 |
| 3 Measured effect (amended measure) | 13 | 20 | s0036 and s0044 count, s0034 does not: 20 × 2 ÷ 3 |
| 4 Tests | 10 | 10 | new "a shown person standing near the lens keeps their whole head in frame"; suite passes |
| 5 Docs consistency | 10 | 10 | CLAUDE.md 2026-12-03 (530–542) matches pilot.md run 4; no D8 forms in added lines |
| 6 Surgical changes | 5 | 5 | changed files inside scope |

Criterion 3 — the verifier labelled the pictures itself before reading the author's table; its labels and judge.mjs
output are identical to labels-claude.json / verdicts-claude.txt:

| shot | new a | new b | counts |
|---|---|---|---|
| s0034 | teacher 2.01r, Jin-su 1.94r — fail | teacher 1.53r, Jin-su 1.60r — fail | no |
| s0036 | 1.04 / 0.94 — pass | 1.11 / 1.12 — pass | yes |
| s0044 | 0.64 — pass | 0.80 — pass | yes |

s0034 new arm: red circle on the teacher's shoulder below his head, blue circle on Jin-su's chest below his bowed head.
Old arm swaps the people in both s0034 pictures (8–10r). s0044 passes in both arms (no evidence the new path helps);
s0036: old 1 of 2, new 2 of 2.

### P0
1. Criterion 3 at 13, below 20: s0034 fails both new pictures (b misses by 0.03r on the teacher; a by ~0.5r).

### P1/P2
1. The s0034 misses are not a tolerance problem: the model draws the teacher higher and Jin-su larger than the guide
   camera implies.
2. Only s0036 shows new-over-old evidence; s0044 passes in both arms.

### Fix Directives
1. Strengthen the placement so it carries head height and person scale (and consider the authored bow moving the
   head off the upright proxy) — the only route to s0034 passing.
2. Pre-register run 5 (shots, pictures per arm, tolerance) in loop.md before generating; do not reuse run-4 pictures.
3. Optional: a shot where the old arm fails would show new-over-old; s0044 cannot.

ASTRA_LOOP_RESULT: score=93 verdict=FAIL p0=1 iter=3
