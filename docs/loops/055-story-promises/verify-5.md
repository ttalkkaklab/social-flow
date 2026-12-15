# Independent verification 5

**92/100, zero P0 findings. Below the 95-point threshold.** This score covers the initial working tree I probed, before the concurrent changes to duplicate speech and conflicting supplied actions. Subsequent fixes require a fresh assessment.

| Frozen category | Score | Evidence |
|---|---:|---|
| Writing and evidence | 32/35 | The entry points share a protocol. Missing, reversed, simultaneous, wrongly attributed and CTA evidence lost credit. One narration group could acquire conflicting positions and listeners. |
| Episode continuity | 20/20 | A completed and independently compared source supplied the expected question. Removing its scenario immediately produced carry_source_uncertain. Tests covered unfinished, redirected, edited and disputed sources, missing early answers, advancing arcs and a complete standalone ending. |
| Independent interpretation | 17/20 | Plain candidate and scenario prefix packets, disputes, stale revisions and separate media status worked. A stale authored action could disclose an absent answer in the cold read. Explicit performance could also omit a spoken group. |
| Tools and review experience | 14/15 | The tool handlers and exported data agreed on the clean case. Korean handoff, glossary and shot links are present. A promise question with Markdown markup can alter its presentation. |
| Regressions and scope | 9/10 | Both focused files passed. The initial tests missed the conflicting speech group and explicit performance cases below. No evidence of a new payment or approval path. |
| **Total** | **92/100** | **P0 count 0** |

## Reproductions

Use the disposable workspace and final board-completion fixture in `server/test/story-promises.test.mjs`. Each variation starts at the corresponding clean control. The probes called the compiled handlers and the local audience CLI. They never requested media.

1. **Conflicting positions and listeners for one spoken group.** After the clean spoken plant passes, before the listener loop, run `shot.performance.push({...shot.performance[1],to:'courier'})`. There is still one entry in `shot.narration`. Both `await direct(reading)` and `storyboard_read` returned `linked/supported` with no promise findings. The audience CLI printed “I have one coin.” twice, once before payment and once after. The soundtrack comparison deduplicates groups, while the initial story performance projection expanded both references. Treat this as ambiguous evidence. The original spoken line and the initial correct reference still exist, so this probe does not demonstrate support for an absent line.
2. **Conflicting recorded action.** At the clean supplied recording control, set `shot.visual.action='Opening only'` and `shot.performance=[{kind:'action',text:story.option.text}]`. After writing the board, `check-story.js <dir> --text` still disclosed payment and the walk home. The board read returned `needs_attention` and completion refused with `synopsis_beat_shot_required`. The independent packet should flag that disagreement before the reader sees the answer.
3. **Missing performance group.** In the spoken fixture append a second scenario dialogue event to beat 2, copying the first line with key `farewell` and words “The answer was right in front of us.” Append the corresponding second narration line without adding group 2 to the explicit performance. Refresh story completion and call `direct(reading)`. The blind CLI omitted the new words. The original cited subjects still returned `linked/supported`. The omitted line was outside those subjects. This probe was repeated during the concurrent duplicate-group change and also exposed the omission there.
4. **Presentation edge.** With a fresh packet revision, a question of `Who [wins](#)?` passes through into Markdown as a link. The offline page uses text nodes. A literal `Which <bus> arrives?` instead triggers the existing raw HTML protection and suppresses the handoff. Escape literal questions in Markdown if their wording must survive unchanged. An ordinary question and a missing quote retained advisory behavior.

## Controls and scope

I ran `cd server && node --import ./test/isolate.mjs --test test/story-promises.test.mjs test/story-contract.test.mjs`. All 27 tests passed. Additional handler probes rejected substituted or missing speakers and missing speech, and returned disputed coverage for a changed listener, unresolved timing, simultaneous disclosure, reversed action and branding. The intact one-shot case regained support. The scenario prefix contained only the first fare action. A verified prior cue lost its source status after deletion of the prior scenario.

An unrelated key and safe claim needs an independent comparison even when every cited bus action exists. No deduction assumes a mechanical test can decide that meaning. An inner thought with an explicit audience recipient and a narration event lacking a voiceover-kind constraint retained support. The audience can hear the thought, so the particular purpose of that narration needs editorial review.

This was a synthetic planned-text review. I inspected the export data and link implementation without opening a browser. I did not rebuild, run the full suite or lint, inspect rendered media, contact a service or touch a real episode. The coordinator owns the final build and checks.
