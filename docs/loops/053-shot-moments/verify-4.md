# Independent review 4

The fourth review examined the 1,747 passing tests, 17 skill rules, a temporary
package and the review grid. The verifier also ran 14 focused tests.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 9 + 7 + 9 + 10 | 35/40 |
| Real flows, counterexamples and reproducibility | 10 + 9 + 10 | 29/30 |
| Shared rules, compatibility and guidance | 9 + 9 + 10 | 28/30 |

1. Re-encoding a required pose with another PNG compression level let the same
   pixels serve as two different phases. Planning, approval and mock dispatch
   all accepted the duplicate at `verifyMomentPictures` in `video-routing.ts`.
2. A saved direction to switch to camera two passed the continuous take check.
3. The source check in `structure-contract.js` flattened three turns into a
   single string. One actor could deliver all the words in one line.

ASTRA_LOOP_RESULT: score=92 verdict=FAIL p0=1 iter=4
