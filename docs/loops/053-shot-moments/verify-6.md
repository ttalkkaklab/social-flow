# Independent review 6

The verifier reviewed 1,748 passing tests and the packaged read-back. Independent
checks covered the camera rules, speech delivery, stale inputs and model payloads.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 8 + 8 + 9 + 10 | 35/40 |
| Real flows, counterexamples and reproducibility | 10 + 9 + 10 | 29/30 |
| Shared rules, compatibility and guidance | 9 + 10 + 9 | 28/30 |

1. A continuous move revealing a new view was misclassified, while an explicit
   cut on a saved prompt could still pass.
2. An optional middle guide followed the required final guide in the model
   input array even though its label appeared first in the prompt.
3. The fallback action text repeated the entire performance three times.
4. The model received a rule against lettering even when an ordered guide
   named the writing on a visible object.

ASTRA_LOOP_RESULT: score=92 verdict=FAIL p0=0 iter=6
