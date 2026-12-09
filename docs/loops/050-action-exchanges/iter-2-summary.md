# Iteration 2 summary

- Score 100, verdict PASS, P0 0 (report: `verify-2.md`). Objective gate exit 0, 1687 of 1687 tests, tree
  fingerprint `01c822b1d046812a`.
- All six capabilities proven; criteria 2 to 5 full.

## What iteration 2 changed

- Contact detection reads structure: a contact or force verb with a person as object (pronoun, noun or
  name), a blow named as a thing aimed at a body part, holds, a chase, a save. Dance steps, footsteps and
  looks or words "thrown at" someone left the list after reading the held scenes on the live boards.
- A new board carries `STORY.actionDecisionVersion: 1`. There a scene's `videoDirection` states
  `stagedAction` true or false whatever its words, `video_plan` refuses a scene with no decision, and no
  write drops the marker (`action_decision_version`). Older boards keep the word list.
- A scene that takes a shot from a held staged scene cannot declare action without its exchange.

## Findings carried into iteration 3

1. P1, executed after the report: phase cards out of cut order were written and planned. A write or a
   plan that cuts a later phase ahead of an earlier one is now refused (`action_order`), in
   `action-exchanges.js` (`orderProblem`, inside `sceneIssue`) and `video-routing.ts`
   (`requireWholeExchanges`), with one case each in `action-exchanges.test.mjs` and
   `video-routing.test.mjs`.
2. P2, left as documented ceilings:
   - An older board with no marker misses plain wording outside the word list.
   - A marked board's scene with no `videoDirection` is refused at `video_plan`, not at the write.
   - A hand-edited board with `stagedAction:false` and bound action beats plans on LTX; the board write
     refuses that state, so only a hand edit reaches it.
   - A part that states `stagedAction:false` alone is not the scene's decision.

## Gate note

Two gate runs on the iteration 3 tree failed while the machine slept: the failing tests ran 912 to
1091 s each, the sleep spans in `pmset -g log`, and their errors are spawn timeouts. They are not
counted as results.
