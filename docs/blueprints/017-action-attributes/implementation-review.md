# Action attributes implementation review

Antigravity CLI scored the fourth revision **96/100**. Conversation `d8fcba03-310d-42e8-a198-62823607c1ce` was separate from the design review and the implementation session. The first pass inspected a changing workspace. The next three passes used the same reviewer conversation with updated source, diffs, test cases, selected local results and scope notes. The reviewer did not independently run the full suite. The score covers the [implemented workflow](implementation.md). Video quality and the wider [design](blueprint.md) have separate acceptance criteria.

| Review dimension | Maximum | First | Second | Third | Fourth |
| --- | ---: | ---: | ---: | ---: | ---: |
| Type composition and progressive resolution | 25 | 13 | 20 | 24 | 25 |
| Causality and state | 20 | 8 | 14 | 18 | 19 |
| Prompt integrity and stale changes | 25 | 7 | 21 | 24 | 24 |
| Workflow and compatibility | 15 | 9 | 12 | 14 | 14 |
| Tests and documentation | 15 | 7 | 13 | 14 | 14 |
| **Total** | **100** | **44** | **80** | **94** | **96** |

## Changes and counterexamples

1. A later swing could reuse an embedded prop. Carry the pose across cuts, require extraction and reject competing writes. Protect the saved draft, support a reviewed exit and test actual H3 request assembly. Two first-pass claims needed qualification. H3 already appended the motion guide and episode assets already required managed dispatch. The new tests inspect both provider prompt forms and capture a mock submission.
2. Declaration order could disagree with playback. Index causes by moment, isolate later effects from earlier approvals, canonicalize profile sets and check projected references. Preserve speech during prompt refresh. Require evidence for hidden state changes.
3. A retained mention of an elbow could trigger a check for a bow. Match whole words and accept simple passive continuity. Defer custody checks while the actor is unresolved. Compare the projected board during preview and the updated shots during save. Keep unbound speech after the last bound turn in script order.

## Remaining limits

- The prompt clearing preview lists the edited scene. Recheck dependent scenes after an upstream change. A stale assignment fails at planning.
- A raise can leave a down pose unresolved. Supply a recovery delta. Use a separate sentence for passive continuity, such as “The bow remains lodged.”
- Keep a time cue for explicit resets. An intervening scene without attributes does not establish a reset.
- The reviewer saw one broad-suite music failure. All 14 timeline tests passed in isolation. A running-module identity assertion also failed during a concurrent rebuild and passed on a stable build. The final score remains the one the reviewer returned.

## Final verification

The final `cd server && npm run check` rebuilt the distributable and passed 2,140 tests across 103 suites with zero failures, skips or cancellations. This includes the music timeline and running-module identity cases. The skill lint passed 19 rules across 42 skills. No live render or deployment was requested.

## Reviewer record

The assessment below is the final independent response, preserved before the suite rerun.

> ## Reassessment — Action Attributes (`actionSpec`)
>
> ### Rubric Breakdown
> - **Type composition & progressive resolution (25/25):** All 12 profiles, canonicalized `profiles` digests, beat-indexed `cause` checks, array/delta `edits`, same-actor `dodge_counter.reply`, early `noncontact` `'land'` rejection, moment-0 `'opening'` `S4` checks, and pruned `nextChoices` work cleanly.
> - **Causal state/effects (19/20):** Cross-scene playback `tracks`, `timeCue`-evidenced `reset`, `gapReason`-evidenced `observed:false` deltas, `S0`-safe `custody`, `roster`/attribute checks, and word-bounded passive-vs-reactivation prose checks hold. Minor: `down` + `raise` omits a mandatory recovery delta, and passive prose matching is single-clause.
> - **Projected prompt/override & stale safety (24/25):** Playback-ordered `actionSlice` isolation, `projectedBoard`/`renumbered` slicing, `scriptedDraft` + `protectedCameraDraft`, beat-bound and trailing-unbound H3 speech embedding, `actionReceipts`, `requiredPictures`, and `requireEpisodeDispatch` close prior gaps. Minor: `clearPromptIds` omits downstream scenes whose inherited `priorState` changed.
> - **Workflow & compatibility (14/15):** Reviewed adoption, motion deletion/retiming, prompt clearing, `actionSpec:null` exit, stale residual refresh, trailing unbound speech, and legacy v1/v2 compatibility work end-to-end. Minor: same-time unmarked intermediate scenes cannot reset state without `timeCue`.
> - **Tests & docs (14/15):** All 12 targeted unit, MCP, and H3 dispatch tests pass (3.91s), covering cross-scene resets, unbound `S0` custody, passive continuity, and trailing speech, with clear docs. Deducted 1 pending the 90s timeline-music suite failure.
>
> ### Remaining Actionable Issues
>
> - **P1 (Suite gate) — Pending 90s timeline-music failure:** Per `CLAUDE.md`, complete `cd server && npm run check` and `skill-lint.js` green before merge to confirm no unintended board/timeline interaction or uncleaned timer.
> - **P2 — Cross-scene `clearPromptIds` (`storyboard.ts:2688,3109`):** `clearPromptIds` only inspects `c.scene === actionScene`; if an upstream edit alters `priorState` inherited by a later structured scene, clear or report downstream prompts too (`shotAssignment` already blocks stale planning).
> - **P2 — `down` recovery delta & compound passive prose (`action-spec.ts:280,292`):** Require a `pose` delta out of `'down'` on `verb:'raise'` (matching `lodged`/`extract`), and relax `passive` or document canonical single-sentence continuity prose.
> - **P2 — Same-time unmarked scene bridge (`action-spec.ts:157`):** Consider allowing `reset.evidence` to match an intervening unmarked scene's `event`/`summary` when `timeCue` is absent.
>
> SCORE: 96/100

## Google Flow follow-up

The same Antigravity session assessed the combined Google Flow and H3 implementation at **96/100**. The five subscores in table order were 25, 19, 23, 14 and 15. The Flow suite exercised editor drafts through a simulated driver. No live media was generated.

The follow-up found that previous sound and blocking cues could survive a structured rewrite. The Flow compiler now omits those cues and uses the ordered performance with the approved sound draft. A fifth required guide triggers a capacity warning during Flow resolution. Preparation checks actual guide count and the session checks attachment order. Recovery of older signed calls stays separate from new structured authoring. The recovery delta and cross-scene clearing limits above still apply.
