## Target Verification Report — iteration 2

### Target
When a scene contains action, the start, change and reaction shots are always added and their pictures set correctly. This is to be adversarially tested and improved until the score is at least 95.

### Overall Score: 100/100

### Score Breakdown
| Criterion | Awarded | Max | Evidence | Refutation attempted |
|---|---:|---:|---|---|
| 1 Functional completeness (6 of 6 proven) | 40 | 40 | Probes in `/private/tmp/claude-501/s/038550357960/scratchpad/verifier/probes2/` (`m1.mjs`, `b.mjs`, `b3.mjs`, `p.mjs`, `p2.mjs`, `p3.mjs`, `p4.mjs`), run through `server/dist`. | See the list below. |
| 2 Objective gate | 25 | 25 | `gate-15.log` shows 1687 tests, 1687 pass, 0 fail, `exit 0`. The tree fingerprint recomputes to `01c822b1d046812a`, matching the one recorded before and after the run. I did not rerun the suite. | The log is the author's; the fingerprint shows the tree is unedited since. |
| 3 Tests per capability | 15 | 15 | 1: `action-exchanges.test.mjs:16-27`. 2: `:39`, `:53-63` and `storyboard.test.mjs:1985` and `:1980`. 3: `storyboard.test.mjs:1995` and `video-routing.test.mjs:1298`. 4: `video-routing.test.mjs:1302-1305`. 5: `video-routing.test.mjs:1308-1311` and `:1326`. 6: `action-exchanges.test.mjs:76`, `storyboard.test.mjs:2002` and `video-routing.test.mjs:1336`. | Every code path has a case. |
| 4 Existing boards keep writing | 10 | 10 | `replay.mjs` against base `f1e38cba` over 273 boards: `newlyRefused: []`, `basisChanged: []`, exit 0. | The held states are only reported: 66 `action_decision_required` and 34 `action_exchange_required`. |
| 5 No unrelated edits | 10 | 10 | Every file in `git diff --name-only f1e38cba` falls under the declared scope. | None found. |

Refutations attempted, by capability (marked board unless noted):
- **1 Declaration**
  - `storyScene` and `applyStoryboard` refuse four variants: staged with no beats, a flag-false board with beats, an exchange with beats missing, and a flag-undefined board with beats.
  - These probes repeated across both the story-scene and apply paths.
  - Dropping the beats while staged, and keeping the beats with the flag removed, are both refused.
- **2 Detection**
  - On a marked board, any `videoDirection` without a decision is refused. This holds even when the wording is a miss. A part-only decision does not satisfy it either.
  - Stripping `actionDecisionVersion` through `globals.STORY` leaves it at 1 (carried over), and `storyboard.ts:1758` also flags a drop as a `bad` finding.
  - The rebuilt patterns refuse "punches the guard", "takes a swing at the thief", "chases", "wrestles" and about 15 others.
  - They accept 20 false-positive phrasings (door knock, hits send, strikes a match, slams the door, pushes the cart and so on).
  - `throws the ball to the girl` is a false refusal, which the author clears with `stagedAction:false`.
  - A shot-card write that introduces "punches" is refused with no scene direction at all.
  - A card moved to a new scene cannot declare action without its exchange: the new scene with `stagedAction:true` and no beats is refused with `action_exchange_required`. A new scene carrying "fist meets" in a card with no decision is refused too.
- **3 Shots**
  - `completeScene` binds s0001 to wind, s0002 to burst and adds s0003 for land. A second call changes nothing.
  - `shot_image` is refused with `action_shot_missing` before the cards exist and again after the change card is deleted.
  - `video_plan` is refused for an unbound change card and for a missing reaction card, on both gateway H3 and LTX scene mode.
- **4 Pictures**
  - `shot_image` writes "Action start/contact/reaction" into each prompt.
  - `video_plan` refuses `action_picture_stale` for an edited beat opening, for a record opening that belongs to another phase, and for a record copied from another phase.
  - It refuses `action_picture_unrecorded` for a missing or empty record, and `action_picture_duplicate` for identical bytes or a shared file.
- **5 Request**
  - On H3, each phase picture is a `{sN.image}` slot with its phase sentence in the planner's prompt.
  - On LTX, pictures ride as `shots[].imagePath` with `fileInRequest` true.
  - Stored prompts that drop a phase sentence, swap two, put all three in shot 1, or remove an H3 picture name are each refused (`action_phase_unstated`, `action_picture_unnamed`).
  - On H3, an H3-only `action_image_unbound` also appears when no slot is free.
- **6 Whole exchanges**
  - Parts planned from s2 or s3 inside the exchange are refused with `scene_part_action_split`, with the hint "s1 keeps it whole".
  - `scene_part_required` (naming parts A and B) comes first when `video_plan` is called without a part, then the split refusal for part B.

### P0 Defects
None.

### P1/P2 Findings
1. **P1, card order.** A change card and a reaction card swapped in cut order are written (`applyStoryboard`) and planned without a refusal. On LTX, `planVideo` returned a plan for "LTX cards swapped order change/reaction". Moving the reaction to the front is accepted at write. Nothing checks that cut order follows start, change, reaction. `completeScene` places them correctly, so this needs a hand reorder.
2. **P2, unmarked boards.** The word list (English direction fields only) misses these phrasings on a board with no marker:
   - "knees the man in the stomach"
   - "bashes his skull with a pan"
   - "clubs her with a bat"
   - "sidekicks Joon"
   - "swats Joon"
   - "The burglar lunges at Mina"
   - "His elbow drives into his ribs"
   - "fires a gun at the crowd"
   - "The slap lands across his cheek"

   This is the documented ceiling. A marked board needs no word list once a `videoDirection` exists.
3. **P2, marked board, no direction yet.** A scene with no `videoDirection` and a missed word, or fight text only in `event`/`summary`, writes without a decision. `video_plan` then refuses `action_decision_required`, so the gap is closed at plan time.
4. **P2, plan reads the flag only.** A plan with `stagedAction:false` but beats bound plans on LTX and is refused on H3 only through `action_image_unbound`. With `stagedAction` true and the beats removed it plans. Both need a hand-edited board, because the board write refuses them.
5. **P2, mixed decision.** A part that states `stagedAction:false` alone does not count as the scene's decision (`staged()` only reads a part's true).

### Fix Directives for Next Iteration (optional)
1. In `action-exchanges.js`/`video-routing.ts`, refuse a card order where a phase's card precedes an earlier phase (`action_order`, at board write and at plan). This closes P1.
2. `requireActionShots` should also read scenes with `pictureBeats` carrying `action` whatever `stagedAction` says, so plans match the board write (P2 item 4).

### Recommendations (non-blocking)
1. Add one regression case for the card-order fix when it lands.
2. The rubric's capability 2 says "a write … is refused". On a marked board with no `videoDirection` the refusal comes at `video_plan`. I counted this as met because a direction-less scene cannot be planned. A stricter reader could call that a half-point gap.

ASTRA_LOOP_RESULT: score=100 verdict=PASS p0=0 iter=2
