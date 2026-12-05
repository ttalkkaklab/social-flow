## Target verification, iteration 4

**87/100, FAIL.** The managed route binds approval to a workspace quote and recovers the original job. One critical defect prevents valid authored storyboards from reaching the quote.

| Criterion | Award | Evidence and refutation |
|---|---:|---|
| Functional completeness | 31/40 | Project handoff selects all three models. The managed route quotes, executes, recovers and attaches a verified take. Three ordinary authored-prompt cases failed in isolated calls to `planVideo`. `server/test/video-routing.test.mjs:3209`, `server/src/video-routing.ts:737`, `server/src/higgsfield-video.ts:137`, `server/src/higgsfield-scene.ts:285` |
| Objective verification | 25/25 | The supplied gate logs record 1,510 Social Flow tests passed, committed distribution parity, installed catalogue success and 1,586 gateway tests passed with 193 skipped. I independently reran the three Higgsfield routing tests and skill lint. Both exited 0. |
| Regression coverage | 12/15 | Tests exercise stale media, wrong origin, lost acknowledgements, changed output bytes, expiry, ownership and concurrent submission. The authored-prompt and explicit endpoint counterexamples passed through the existing suite. `server/test/video-routing.test.mjs:3021`, `server/test/video-routing.test.mjs:3168`, `gateway/tests/test_higgsfield.py:161` |
| Project conventions | 9/10 | The installed adapter uses the remote gateway. All three live provider cards agreed on the implemented resolution choices and 4–30 second duration. The authored validator diverges from the shared storyboard grammar. `server/src/higgsfield-contract.ts:4`, `gateway/higgsfield.py:280`, `server/src/video-routing.ts:1381` |
| Scope and safety | 10/10 | Spending requires approval of the named plan. The gateway scopes each quote to its token and delegated workspace, commits a single submission claim, and retains uncertain claims. `server/src/video-routing.ts:1686`, `gateway/higgsfield.py:173`, `gateway/higgsfield.py:351`, `gateway/tests/test_higgsfield.py:227` |

### Findings and fix directives

1. **P0 — Valid authored scene prompts cannot be quoted.** A six-second cast-free scene rejected “The bird settles carefully on the rain-soaked branch.” A speaking scene rejected `Hold on {branch.image}.` although the planner listed that slot. A third rejected the approved speaker’s display name, `Mina`, for cast ID `hero-7`. Validate the symbolic prompt using the actual cast names and native-dialogue state before rendering numbered labels. Preserve the existing shot and dialogue checks. Add public-planner coverage for all three cases. `server/src/higgsfield-scene.ts:276`, `server/src/higgsfield-scene.ts:290`, `server/src/scene-edit-grammar.ts:67`, `server/src/scene-edit-grammar.ts:104`, `CLAUDE.md:529`
2. **P1 — Explicit temporal endpoints lose their frame binding.** A two-shot dry plan accepted an authored `end` image at frame 71 of a 144-frame scene and sent it as generic `image_references`. The same happened at frame 35. The adapter advertises no timed-image support. Reject unsupported explicit temporal pins before quoting and report the shot, role and frame. Preserve ordinary composition guides. `server/src/higgsfield-scene.ts:78`, `server/src/higgsfield-scene.ts:86`, `skills/_shared/video-catalog.json:1792`
3. **P2 — The storyboard take card hides the credit quote.** Its candidate contains the exact credits and workspace, but the rendered cost row shows only the USD reservation. Display both fields beside the reservation so the board reviewer can inspect the charge. `skills/storyboard/references/video-production.js:184`, `skills/storyboard/references/video-production.js:264`

ASTRA_LOOP_RESULT: score=87 verdict=FAIL p0=1 iter=4
