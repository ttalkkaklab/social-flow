# Independent review 2

The fixed plugin rubric in [loop.md](loop.md) used 1,744 passing server tests,
the skill check and real browser read-back of the three-picture fixture.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 7 + 8 + 8 + 9 | 32/40 |
| Real flows, counterexamples and reproducibility | 10 + 8 + 10 | 28/30 |
| Shared rules, compatibility and guidance | 8 + 10 + 9 | 27/30 |

1. A cut from one subject to another and a crossfade reached the H3 request.
2. Reusing the generated medium-shot template triggered a false setup change.
3. Replanning after a guide change could attach two contradictory sequences.
4. A preview allowed a full move without planned opening and landing guides.
   A camera-only landing could retain a stale digest.
5. The camera tool still advised scene-owned camera moves on new boards.

Reproduce the first three failures by saving the template from a managed
plan, changing the pose or framing and planning again. Also compare the
preview and request for a full move with an independent camera landing.

ASTRA_LOOP_RESULT: score=87 verdict=FAIL p0=3 iter=2
