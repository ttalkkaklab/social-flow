# Independent review 12

The verifier inspected tree `c9571e3efc505861d3ca68540d04f5c94ec6c211`
and independently ran the five composition tests. The departure episode
kept the two shots, three turns, reference order and editorial cut. The
probes accepted 14 seconds and rejected 14.001.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 9 + 9 + 8 + 9 | 35/40 |
| Real flows, counterexamples and reproducibility | 10 + 8 + 10 | 28/30 |
| Shared rules, compatibility and guidance | 8 + 8 + 10 | 26/30 |

The first moment overrode a conflicting start saved by `shot_prompt`.
An approved plan still reached the mock adapter without the suitcase that
the author had added to the opening. The other probe saved the initial H3
prompt with `prompt_write`, changed the action and ending, and approved
a new plan. It still carried the original text verbatim. Both were critical.
A static shot also accepted a direction to insert an extreme close-up.

Require one opening, preserve the old text for a rewrite, and check the
direction behind the draft through the permission and dispatch paths.

ASTRA_LOOP_RESULT: score=89 verdict=FAIL p0=2 iter=12
