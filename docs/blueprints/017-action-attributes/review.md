# Three designs and cross-review

[Decision document](blueprint.md) · [Profile catalog](profiles.md) · [Acceptance cases](cases.md)

The three first drafts were written separately against f1940a09. Each received the same twelve-type research summary and design goal. Claude Code and Antigravity ran as individual CLI conversations. Antigravity timed out during the first print request and returned the draft on resuming the same conversation. The second round supplied all three complete drafts and clarified current workspace routing. Each reviewer considered its own proposal and both alternatives. This is qualitative design review. Counterexamples are thought experiments unless explicitly traced to code. No model rendering or performance test was run.

| Author | Original draft | Review of all three |
| --- | --- | --- |
| Codex | [Causal event ledger](proposals/codex.md) | [Counterexamples and tests](reviews/codex.md) |
| Claude Code | [Exchange facets and evidence](proposals/claude.md) | [Counterexamples and tests](reviews/claude.md) |
| Antigravity | [Two moment attributes](proposals/antigravity.md) | [Counterexamples and tests](reviews/antigravity.md) |

Read the drafts as historical alternatives. Where they disagree the blueprint governs.

## Comparative decision

| Criterion | Codex | Claude Code | Antigravity | Adopted |
| ---|---|---|---|---|
| Mixed actions | Primary means plus facets, missing axe | Separate axes, scalar pattern | Two slots | Zero or more scoped profiles plus a real prop and a generic motion |
| Action ownership | Event per result risks replay | One outcome per exchange loses the second surface | Free contact string per moment | One motion owner with ordered target effects and parallel groups |
| LLM guidance | First unresolved stage | Most precise phase questions and evidence | Concrete per-moment grounding | Typed choices with evidence and incremental clause previews |
| Language | Predictable but rigid grammar | Fluent prose, weak phrase checks | Natural prose can drift from attributes | Protected facts rendered once, LLM selects equivalents and reviews the result |
| Continuity | Atomic state and cross-cut reads | Carry strings | Existing rehearsal tracks | Typed state deltas with inherited visibility and camera-independent anchors |
| Migration | Strong binding, highest change cost | Smallest footprint, warn-only drift | Existing marker catches too many boards | Independent opt-in, shadow rollout and protected legacy edits |
| References | Conditions checked by route | Requirements integrated with framing advice | Explicit moment size and invalidation | Per-moment visual basis and final delivery map |
| Overrides | Strong revision checks | Presence checks can pass contradictory prose | Overbroad picture invalidation | Rebuild allowed payload and compare at each new production boundary |

## Decisions after challenge

1. **Axe misses guard then strikes stone.** Claude Code and Antigravity both rejected a single outcome. Codex identified the risk of a repeated swing when two results own motion. Adopt one motion and two effects. Attach sound only to the stone. Carry the embedded axe through a cut. See A01–A02.
2. **Giant aerial pincer.** Independent profile composition beats a fixed slot count. Simultaneous actors share one pre-state. Keep a deliberate pincer intact. The one-attacker direction in [the action guide](../../../skills/storyboard/references/action-direction.md) explicitly names the HappyWan engine. Its separate Higgsfield paragraph requires checking actual capabilities. Do not assume this is a universal provider limit. A real mismatch returns to the director. See A03 and A08.
3. **Prompt prefix attack.** A saved prefix can reverse an otherwise correct guide. Both external reviews prefer LLM prose. An unrestricted prose path cannot mechanically ensure that a miss remains a miss. Constrain protected predicates on adopted shots, preserve normal authoring elsewhere and compare the whole effective payload. A verb blacklist alone misses paraphrases. See A07 and A12.
4. **Existing prose.** Both external reviewers challenged a rewrite inside preserveAction. The current [guarded writer](../../../server/src/storyboard.ts) checks byte equality. Keep that branch intact. Require a distinct reviewed transition for substantive rewrites, including opt-in. See A13.
5. **Stale stills and plans.** [shotAssignment](../../../server/src/shot-composition.ts) includes direction and moments. Adding the full spec there can stale unrelated shots. [momentImageBasis](../../../server/src/shot-image-basis.ts) reads visible. [planManifest](../../../server/src/video-routing.ts) strips promptGuidance. Keep the spec separate, pin wording versions and project narrowly scoped digests. Recheck A09, A10 and A14.
6. **Authority.** Both initial external drafts generalized the channel to H3. Current policy selects Higgsfield Wan 3.0 for Isekai combat and retakes unless explicitly overridden. No internal digest attests to an unseen external submission. Require the appropriate evidence and mark unknowns. See A08.

Residual risks include inaccurate LLM extraction, vocabulary gaps, motion the renderer ignores and unverifiable external handoffs. An operator should be able to distinguish an unresolved design choice, a validated request and an observed result on screen.

## Independent final blueprint check

The additional read-only review found three P1 issues. The revised contract identifies each effect by shot and moment together (A15), issues proposalId at preview and verifies it on save, and asks for the clearance witness at S3 using the owning motion path. No runtime verification is implied.

The second independent pass confirmed all three P1 repairs and found no P0 or P1 issues. The reviewer scored the design 94/100 before the two P2 edits. The integration checklist now includes A15 and section 10 separates triggers, question format and engineering defaults. This is a document assessment only.

ASTRA_REVIEW_RESULT: score=94 verdict=PASS p0=0
