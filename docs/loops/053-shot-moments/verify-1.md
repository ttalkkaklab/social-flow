# Independent review 1

The fixed rubric in [loop.md](loop.md) covers the plugin. The first run used
1,743 passing server tests, the 17-rule skill check and nine targeted tests.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 7 + 8 + 6 + 4 | 25/40 |
| Real flows, counterexamples and reproducibility | 8 + 6 + 9 | 23/30 |
| Shared rules, compatibility and guidance | 8 + 5 + 8 | 21/30 |

1. Updating the first shot by position with a different ID reset the take limit.
   Keep the stable ID and follow source beats across replacements.
2. Matching lines by actor searched a shared cursor out of order. Reproduce with
   A, B and A again, then repeat the same reply. Check the final face and voice
   labels and ordinary colons in dialogue.
3. The closing state, a direct cut and a saved smash cut could contradict a
   continuous camera. Check the authoring inputs and the outgoing prompt.
4. An explicitly empty opening discarded an actor who entered on the next guide.
   Verify the submitted guide and the instructions for the opening.
5. Correcting a review caption alone invalidated the model plan. Keep display
   text outside the performance fingerprint.

Re-run the departure story through the real planner, approval, mock transport,
camera review, edit and local export. Confirm the sixth attempt remains blocked.

ASTRA_LOOP_RESULT: score=69 verdict=FAIL p0=4 iter=1
