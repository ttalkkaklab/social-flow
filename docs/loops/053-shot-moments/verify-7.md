# Independent review 7

The independent evaluation used the plugin changes from bc2520bf, a complete
isolated episode, the 1,749 passing tests and the installed preview. The
verifier repeated 14 focused tests, checked the 17 skill rules and probed
the actual adapter request, without submitting it to a media provider.

| Area | Breakdown | Score |
| --- | --- | --- |
| Camera, guides, planning and whole fixture | 9 + 9 + 10 + 10 | 38/40 |
| Real flows, counterexamples and reproducibility | 10 + 9 + 10 | 29/30 |
| Shared rules, compatibility and guidance | 10 + 10 + 9 | 29/30 |

1. `shot-moments.js` and `structure-contract.js` kept 335 and 336 frames in
   one request at 24 fps and rejected 337. An unknown duration needed direction.
2. The isolated H3 request carried three pictures in order. The departure
   fixture preserved the editorial cut, edit and all three spoken turns.
   Repeated words retained their delivery on screen, off screen and in thought.
3. The input checks rejected missing, changed, duplicated and excess pictures.
   Renaming the shot did not reset the five-attempt guard.
4. The packaged preview and browser showed the original grid and distinguished
   a new caption from a changed file. Legacy previews retained their snapshots.
5. A manually written prompt could still ask for the final picture first, name
   a cutaway or set a frame number in words. These were explicit contradictions
   in the authored prose. No automatic cut or missing required picture occurred.

The score describes the plugin and the isolated fixture. It does not measure
the creative quality of a generated episode.

ASTRA_LOOP_RESULT: score=96 verdict=PASS p0=0 iter=7
