# Independent verification 6

On 2026-12-13 I scored the working tree against the [frozen rubric](loop.md) and the [proposal](../../blueprints/005-setup-payoff-cliffhanger/blueprint.md). **96/100, P0 count 0** on the final focused run. This clears the independent score threshold. Release acceptance still depends on the coordinator's full server and lint results.

| Category | Score | Evidence |
|---|---:|---|
| Writing and evidence | 34/35 | The writer, director and unattended instructions share the handoff. Ordered and reversed actions, ambiguous plants, adapted consequences, interleaved dialogue and broken listeners produced distinguishable results. Partial boards warn early. |
| Episode continuity | 20/20 | Tests exercised completed sibling sources, missing immediate answers, advanced arcs across three episodes, changed stages, redirected sources and disputed or missing prior cues. Independent probes confirmed quiet serials, standalone endings and early arcs stay clear, while a premature or repeated cliffhanger warns. |
| Independent interpretation | 19/20 | The blind packet contained only prose and revision. Wrong locations, incomplete speech and stale comparisons failed to earn support. The observations were synthetic, so this measures citation handling and dispute preservation. A reader still judges meaning. |
| Tools and review experience | 14/15 | The tests exercised schemas, draft dry runs, Korean presentation, story and board reads, checks, glossary and offline data parity. I traced the card links and hash navigation in source. I did not click through a rendered page. |
| Regressions and scope | 9/10 | The legacy candidate revision matched the digest computed without optional fields. I checked the shipped module handlers and bundle references. Focused tests cover changed revisions and advisory warnings. Full regression and paid workflow checks were outside this run. |

## Adversarial checks

From `server/` I ran `node --import ./test/isolate.mjs --test test/{story-contract,story-promises}.test.mjs`. The final run passed all 28 tests, with no skips. I also called the shared coverage and shot resolvers, audience projection and inline scenario handler with disposable fixtures.

1. Bind “Who opened this letter?” to the first card. Bind the maid's reply to the second card and keep the butler as listener. Put “It was” on `s0002` and “the gardener.” on `s0003`. Initially the resolver credited “the gardener” on the earlier card. After the coordinator's edit I repeated the probe. Only `s0003` earned support for those words. The complete sentence cited both cards. A narrower observation on the third card also supported the full sentence.
2. Change the second half's listener, drop “gardener”, mark either half as branding or CTA, or duplicate the group. Each variant lost support. An additional group with empty spoken text and subtitle text initially slipped through. After the edit it raised the ambiguity flag and lost support. Changing only the reader revision yielded `stale`.
3. Give the fare synopsis a fictitious brass key, an unavailable predecessor, an early cliffhanger or the same outgoing and local question. Each case returned the appropriate warning with zero violations and a usable handoff. A quiet ending and an early long arc returned no warning and no automatic reader credit.

## Remaining limitation

Keep the planned picture beats in the letter fixture and remove both reply cards during initial direction. With the setup card alone, coverage reports `needs_attention` and `promise_shot_missing` for the future reply. The empty board receives `pending`. The write filter in `server/src/storyboard.ts` checks whether any shot exists, so it cannot distinguish this intermediate layer from a finished board missing its answer. This creates advisory noise without blocking authoring or granting support.

I inspected planned text and synthetic observations only. I did not use real projects, run a browser, inspect a take, generate media, publish, rebuild or run the full suite. This evaluation makes no claim about viewer behavior.
