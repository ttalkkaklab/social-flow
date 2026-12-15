# Independent review 1

**75/100 · 2 P0 · revise.** Reviewed the working tree against the frozen rubric and blueprint on 2026-12-13. All seven cases passed with `cd server && node --import ./test/isolate.mjs --test test/story-promises.test.mjs`. Additional probes used disposable fixture episodes, the built handlers and the audience CLI. The review covered planned text and static export data. Browser interaction, the full suite and media were outside this review.

| Category | Score | Evidence |
|---|---:|---|
| Writing and evidence | 28/35 | Shared handoff, ambiguous plant checks and ordered actions in one shot work. A reversed response inside one performed event escapes detection. |
| Episode continuity | 13/20 | Missing, redirected and revised sources warn. A disputed outgoing question still earns support in the next episode. |
| Independent interpretation | 12/20 | Synopsis packets and the tested scenario prefix contain only audience material. An invalid reading can earn support. The board export can disclose a private identity. |
| Tools and review experience | 13/15 | Schema, Korean presentation, dry run, glossary and exported shot IDs passed. The Story tab repeats the synopsis promise section and hides a second conflicting reason. |
| Regressions and scope | 9/10 | No paid workflow changes found. Existing coverage misses the failure cases below. |

## Reproducers

Use the fare fixtures from `server/test/story-promises.test.mjs`.

1. **P0 · Disputed source accepted.** Complete a serial story with a valid `walk` cliffhanger and a disputed `out:walk` comparison with empty observation indices. Complete its successor with the correct previous revision, beat-one answer and a cited positive `in:start:walk` comparison. The source reads `disputed` but the successor reads `linked/supported` with no findings. Removing the cue from the source board also goes unnoticed. In `story-promises.js`, `history()` checks structural status without the saved decision read or board.
2. **P0 · Missing evidence accepted.** Give the inline option a valid `promiseRead` and set `reading.cost` to `nonexistent transport`. The same `scenario_check` response reports `synopsis_cost`, one violation and `promiseCoverage.D1.interpretation = supported`. A nonempty `reading.unresolved` also reproduces this. Recheck the parent reading before granting support.
3. **Order.** Change `gift.text` to “walks home. she pays his,” and use `synopsisBeatAnchors: ["One bus fare","she pays his"]`. Cite “she pays his” for the second decision beat. Story completion returns `linked/supported` and a matching reversed shot stays linked. Check passage offsets inside the performed event as well as the synopsis.
4. **Blindness.** Give a story-first shot with no explicit performance the action “A masked person looks up.” and an on-screen line “Hello.” by `killer_is_father`. Running `check-story.js <dir> --text` discloses that ID. The fallback in `story-performance.js` copies the production speaker into the audience label.
5. **Doubt.** Submit a supported comparison and then a disputed one for `main`. The projection says disputed but shows only the positive reason and citations. Keep the conflicting account visible.
