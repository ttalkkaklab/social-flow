## Target Verification Report — iteration 3

### Target
Every scene with action gets the start, change and reaction shots, and each phase picture reaches the video model.

### Overall Score: 100/100

### Score Breakdown
| Criterion | Awarded | Max | Evidence | Refutation attempted |
|---|---|---|---|---|
| 1. Functional completeness (6 of 6 proven) | 40 | 40 | Probes `/private/tmp/claude-501/s/038550357960/scratchpad/verifier/probes3/a.mjs` to `g.mjs` against the built `server/dist` | See the capability notes below. |
| 2. Objective gate | 25 | 25 | The tree fingerprint recomputed to `a7500b414b84481b`, the same as the author's. I did not rerun the suite. The author's logged run exited 0 (1687 pass). `action-exchanges.test.mjs` alone passes 3 of 3 when I run it. | I trust the log only because the fingerprint matches. |
| 3. Tests cover new behaviour | 15 | 15 | Every capability has a test on its code path. `action_order` is tested at `action-exchanges.test.mjs:33` and `video-routing.test.mjs:1304`. | `action_picture_*`, `action_phase_unstated` and `action_image_unbound` appear only in `video-routing.test.mjs`. That covers each capability. |
| 4. Existing boards keep writing | 10 | 10 | `replay.mjs` over 278 boards: `newlyRefused: []`, `newlyAccepted: []`, `basisChanged: []`, 1 unreadable. 105 held scenes are reported, not refused. | The replay is only as good as the live boards in `/Volumes/data/story`. |
| 5. No unrelated edits | 10 | 10 | `git diff --name-only f1e38cba` and the untracked files are all inside the declared scope. | None. |

### Capability notes
1. **Declaration (proven).** Each of these is refused with the code shown, on marked and unmarked boards, through `story_scene`:
   - staged with no beats: `action_exchange_required`
   - an exchange with only start and reaction: `action_exchange_incomplete`
   - beats without the flag: `action_flag_required`
   - `oneTake`: `scene_one_take`

   The same refusals hold through `storyboard_apply` (`structure`):
   - staged with no beats: `action_exchange_required`
   - `oneTake` with beats: `action_one_take`
   - incomplete beats: `action_exchange_incomplete`

   A `story_scene` split whose right half keeps the beats is refused with `action_flag_required` on scene 2. The bypass attempt of putting the flag only on a part did not get past the declaration.
2. **Detection (proven).**
   - On a marked board, a `videoDirection` with no decision is refused whatever its words.
   - On an unmarked board, the word list refuses "punches the guard", "swings her fist at", "fist connects" and "roundhouse", through both `story_scene` and `storyboard_apply`. This includes words that only sit in a card's `visual.action`.
   - `stagedAction:false` is accepted and recorded.
   - The marker could not be dropped: a write that deleted `STORY.actionDecisionVersion` left it at 1.
   - On the unmarked board, "sends the guard sprawling", "trade strikes" and "falls over the table after the blow" are accepted. The ceiling is documented in `action-exchanges.js` (the `ponytail` comment). On a marked board all three are refused.
3. **Shots (proven).**
   - `story_shot` `completeScene` added the change card between the start and reaction cards.
   - Removing the change card through `storyboard_apply` was accepted as a write, which is a reported state. `shot_image` then refused with `action_shot_missing`.
   - `video_plan` refused a missing reaction card or an unbound change card with `action_shot_missing`, on H3 and LTX.
4. **Pictures (proven).**
   - Sharing one picture is refused: `action_picture_duplicate`.
   - A phase picture with no record is refused: `action_picture_unrecorded`.
   - A record made for another phase, an edited beat opening or an edited basis are each refused: `action_picture_stale`.
   - A card with its `referenceImage` removed is refused: `action_composition_required`.
   - All of these were refused on both H3 and LTX.
5. **Request (proven).**
   - On H3, the plan names every phase picture in its shot paragraph.
   - On LTX, the shots carry `imagePath` for all three pictures, and `actionReferenceCoverage` reports `fileInRequest:true` for each.
   - A stored prompt that drops a phase sentence is refused with `action_phase_unstated` on both engines.
   - A stored prompt that does not name a picture is refused on H3 with `action_picture_unnamed`. On LTX it is accepted, because the pictures ride in `shots[]`, not in the prompt text. I count that as correct.
6. **Whole exchanges (proven).**
   - `story_scene` `parts` starting at `s0002` or `s0003` is refused with `scene_part_action_split`. The same holds through `storyboard_apply` `structure`.
   - A scene split inside the exchange is refused: `scene_split_prompts` on the first run, `action_flag_required` after the prompts were supplied. The split with both scenes flagged and keeping the beats stopped at `camera_review_required` on my probe's fault, so that case is not covered.

### Iteration 3 change (`action_order`)
- **Reordering is refused.** I tried a swap through `storyboard_apply`, a reaction moved to the front and a rebind of `pictureBeat` between cards. All were `action_order`.
- **Hand-swapped cards.** Both H3 and LTX plans refuse a hand-swapped `SCENES`, on marked and unmarked boards.
- **`pictureBeats` order.** Reordering `pictureBeats` gives `action_exchange_incomplete`.
- **Rebinding through `story_shot`.** It is refused with `picture_plan_key`, and binding out of order with `picture_plan_order`.
- **Ordinary authoring is not refused.**
  - `completeScene` on two exchanges plus a second reaction beat.
  - An interleaved order of two exchanges (a-start, a-change, b-start, a-reaction, b-change, a-reaction2, b-reaction).
  - An unbound card between phases.
  - A `broll` card between phases.
  - A write that touches a different field.
- **One probe error.** My probe for extra cards between phases at plan time failed on `action_composition_required` for the `broll` card, which my fixture gave no picture. It does not test `action_order`.

### P0 Defects
None.

### P1/P2 Findings
1. On an unmarked board the word list misses plain wording such as "sends the guard sprawling" and "trade strikes". This is a declared ceiling, and marked boards close it.
2. On a marked board, a scene with no `videoDirection` at all writes without a decision and is refused only at `video_plan`. This is stated in the brief.

### Fix Directives for Next Iteration
None required.

### Recommendations (non-blocking)
1. Probing `action_order` with a `broll` card left in the `main()` filter: a phase card typed `broll` is skipped by order, `missingShots` and `phaseOf`. This is consistent, so it needs no change.

ASTRA_LOOP_RESULT: score=100 verdict=PASS p0=0 iter=3
