## Target Verification Report — iteration 1

### Target
When a scene contains action, the start, change and reaction shots must be added and their pictures set correctly (score ≥ 95).

### Overall Score: 93/100

### Score Breakdown
| Criterion | Awarded | Max | Evidence | Refutation attempted |
|---|---:|---:|---|---|
| 1 Functional completeness | 33 | 40 | 5 of 6 capabilities proven, so 40×5/6 rounded down. Probes: `/private/tmp/claude-501/s/038550357960/scratchpad/verifier/probes/b1.mjs`, `b2.mjs`, `b3.mjs`, `p1.mjs`, `p2.mjs`, `p4.mjs`, `p5.mjs`. | Capability 2 broke (details below). |
| 2 Objective gate | 25 | 25 | `gate-14.log` shows exit 0. The fingerprint is still `90effd2f38dad190`, and I recomputed it. I did not rerun the suite. | The tree has not changed since the run. |
| 3 Tests cover new behaviour | 15 | 15 | Capabilities 1, 2, 4 and 6 are covered in `server/test/action-exchanges.test.mjs:12,31,51` and `storyboard.test.mjs:~1975–2010`. Capabilities 3, 4 and 5 are covered in `video-routing.test.mjs` "an action exchange sends…" (`:1296–1323`). | Every capability has at least one test. |
| 4 Existing boards keep writing | 10 | 10 | Replay over 272 boards: `newlyRefused []`, `newlyAccepted []`, `basisChanged []`. 166 scenes are held and reported, none refused. | I ran it myself with the base unpacked in the probe kit. |
| 5 No unrelated edits | 10 | 10 | `git diff --name-only f1e38cba` and the untracked list are all inside the declared scope. The `cover.ts` change is a sound fix: it accepts a `--dump-dom` document that ends with `</html>` whatever the exit code, and has a regression assertion. | Only the two bundle files that carry dist output are changed beyond `.js`/`.ts` pairs, which is expected. |

### Capability results
1. Declaration: proven. These are all refused: staged with no beats, an invalid phase, an empty exchange, a second exchange that is incomplete, a repeated opening, `oneTake` plus beats, beats with no flag or flag false, a 2-beat exchange, `pictureBeats: []`, and the same through `storyboard_apply`. The only accepted bypasses are a non-`generated_video` render and hand-edited boards, both by design. One gap: renaming beat keys is accepted and leaves orphaned cards. The write reports `missingShots`, and `video_plan` and `shot_image` then refuse with `action_shot_missing`.
2. Detection: **not proven.** The word list misses ordinary fight wording. These board writes were accepted with no `stagedAction` decision:
   - `action:'Mina gives the guard a slap across the cheek.'`
   - `'A hard blow to the jaw drops the guard.'`
   - `'Mina throws the guard onto the table.'`
   - `'Mina hurls the vase at the guard.'`
   - `'Mina flips the guard over her shoulder.'`
   - `'Mina pushes the guard hard.'`
   - `'Mina body-checks the guard into the wall.'`
   - `'The guard grabs Mina by the throat and squeezes.'`
   - `'Mina chops the guard on the neck.'`
   - `'Mina puts the guard in a headlock.'`
   - `sound:'A fist smacks flesh.'`
   - `'The goalkeeper dives and saves the penalty.'`

   The refusals that do work are "punches him", "swings her sword at the orc", "hits the guard", "wrestle", "shoves", "spikes the ball" and "lands a jab".
3. Shots: proven. A removed, unbound or `broll`-typed phase card gives `action_shot_missing` on H3, LTX and Seedance. The `completeScene` test is at `storyboard.test.mjs:1988`.
4. Pictures: proven. These are all refused: no record, a mismatched opening, a garbage basis hash, a record image that differs from the card's picture, a record copied from another phase, a shared file name, and byte-identical copies under different names (`action_picture_duplicate`).
5. Request: proven. A stored prompt that drops a phase sentence, rewords it, moves it into the wrong shot, swaps the words between shots, or drops a picture name is refused on H3. On LTX the pictures travel in `shots[].imagePath`, so a phase sentence is still required but a picture name is not.
6. Whole exchanges: proven. Parts starting at s2 or s3 (inside the exchange) are refused on H3, LTX and Seedance, with a hint that names the safe seam. Parts starting at an exchange boundary plan on both sides. A part starting inside the second exchange is refused and the hint names s4.

### P0 Defects
1. Capability 2 fails my own bypass probes (see its list above). Detection depends on an English word list (`skills/storyboard/references/action-exchanges.js:50–79`). A fight written in plain words (slap, blow, throw, flip, push, hurl, chop, headlock) never reaches the decision gate. That scene then gets no phase cards and no picture references, which defeats the target. Criterion 1 is P0-flagged and not full.

### P1/P2 Findings
1. Renaming beat keys on an existing exchange is accepted and orphans its cards. It is reported and refused later, so this is only a note.
2. The `scene_part_action_split` check runs in `planVideo` and in board writes. I confirmed the plan path. My board-write attempt hit `camera_review_required` first, so the write path was not exercised.

### Fix Directives for Next Iteration (by impact)
1. In `action-exchanges.js`, widen the contact detection:
   - Verbs at a person: `push(es)`, `flip(s)`, `throws?/hurl(s)` followed by a person noun (guard, thief, man and the rest of `TARGET`), `body-check`, `chop(s)`, `headlock`, `grab…throat`.
   - Nouns: `a slap`, `a blow`, `punch`, `kick`. Keep `OWN` and the existing quote-stripping for false positives like "no blow", "fights back tears", "door slammed".
   - A stored prompt counts too (already covered by `directionTexts`).
2. Add the verbs above to the `action-exchanges.test.mjs:31` case. Check on the live boards that the 132 held `action_decision_required` scenes are not mostly false positives.
3. Rerun the replay and the gate once the word list changes, since it adds reports.

### Recommendations (non-blocking)
1. For capability 2, consider a second signal that does not depend on English words: an author-visible `story_scene.summary` or `event` containing story-language fight words, reported (not refused).
2. Keep the replay in `docs/loops/050-action-exchanges/replay.mjs` for the next round.

ASTRA_LOOP_RESULT: score=93 verdict=FAIL p0=1 iter=1
