# Adversarial review: three attribute-driven action designs

Each finding cites the rule or gap, a minimal counterexample, a severity, a repair and one regression test (tests go in the existing module test files and assert codes or fields).

| # | Gap (rule) | Counterexample | Sev | Repair | Regression test |
|---|---|---|---|---|---|
| **Codex A1** | The compiler writes English clauses into `visible`/`actionCue`. That breaks `preserveAction` byte equality and `action_repeated`, and takes the prose away from the LLM. | An existing guarded card "Mina holds the letter." gains a projected clause. | High | The resolver emits requirement slots and the LLM writes the prose. Projection appears only in a shadow preview. | Projection leaves a guarded card's `visible` byte-equal. |
| **Codex A2** | The primary list has no axe. One valid and one failing fixture per type (24 or more) violates the few-tests directive. | A giant's axe filed as `polearm` inherits polearm reach and two-hand rules. | Med | Derive the weapon class from the prop sheet. Test branches, not types. | A prop-sheet axe resolves with no override. |
| **Codex A3** | "No silent fallback" never says who decides to serialize a simultaneous attack. | A three-person pincer in Isekai combat on Wan. | Med | Return `conflict` to the writer. | A pincer on a Wan route gives a conflict and zero proposals. |
| **Claude C1** (mine) | Wrong under current policy: I kept Isekai on H3. My `action_route_split` keys on the HappyWan `wan` engine, so it never fires for Higgsfield `wan3_0`. | An Isekai duel is planned on H3 with no cuboid track. | High | Take the route from channel policy. Treat `wan3_0` as an external handoff that requires the cuboid track. | An Isekai staged scene reports `wan3_0` plus a cuboid track, not H3. |
| **Claude C2** | Only one `outcome` per exchange. | The axe misses the guard and hits stone. `miss` makes `action_sound_on_miss` warn against the required clang; `hit` drops the clearance slot. | High | Use per-target effects (guard: miss, stone: contact) and apply the sound rule per target. | Both the clearance and contact slots are required, with no sound warning. |
| **Claude C3** | Evidence checks read only the moments, and attributes sit outside the plan hash. | A tampered saved draft adds "the axe splits the guard's helm". Only `action_repeated` runs. | Med | Lint the full compiled request against each target's outcome. Show an attribute hash in `revisionComparison`. | A miss target plus a hit verb in the draft gives a warn. |
| **Antigravity G1** | A primary plus one secondary allows only two types. | A jump, giant, axe and miss needs four. | High | Orthogonal facets. | A four-facet beat validates. |
| **Antigravity G2** | `actionAttrs` feeds `guideImageBasis`, so non-visual edits stale stills, which costs money. | Changing `sound` forces a paid phase still to be redrawn. | High | Only fields that change the picture feed the image basis. | A sound edit leaves the basis hash unchanged. |
| **Antigravity G3** | Reuses the `actionPolicyVersion:1` marker, which every new board already has. Free-text attribute values duplicate the prose. The routing claims put all Isekai video on H3. | `contact:"pauldron"` against visible "chest" is never reconciled, and marked boards' plan hashes shift. | Med | Use a new marker, enum values only, and policy-driven routing. | A marked board without attributes keeps its plan ID. |

## Scenarios

- **Jumping giant's axe, miss, stone, then a cut:** only Codex's one-event-per-causal-result ledger (E1 miss, E2 stone contact, E3 axe lodged) models it cleanly. Track the lodged axe across the cut with rehearsal `tracks`.
- **Simultaneous group attack:** the repo contradicts itself. Design 016 keeps a pincer in one HappyWan view, while action-direction requires one attacker per Wan take. The writer decides; neither the compiler nor an attribute does.
- **Tampered saved prompt:** a plan ID change already forces re-approval through `video_approve`. None of the three catches a semantic contradiction in the prose.

## Comparison

| | Codex | Claude | Antigravity |
|---|---|---|---|
| Type overlap | Best | Facets, but one outcome | Capped at two |
| Progressive resolution | Staged, but the compiler writes prose | Slots → LLM prose → check | Vague verify step |
| Stale/override safety | Strongest binding, heavy | Warn-only, under-binds | Over-invalidates images |
| Deployability | Largest; shadow-first | Smallest change, additive | Small, but clashes with an existing marker |

## Recommended synthesis

1. Take Codex's event model: one event per causal result, effects per target, a shared pre-state for simultaneous actors, and links between events.
2. Take my split of work: the resolver returns slots, the LLM writes all prose into the existing fields, and the compiler only orders and checks. Nothing is injected.
3. Take Antigravity's per-moment `cameraSize` binding.
4. Store events as an optional scene field under a new marker. Only fields that change the picture feed the image basis. The attribute hash is disclosed, not signed.
5. Resolve routes from channel policy. Isekai combat goes to a Higgsfield `wan3_0` handoff with a mandatory cuboid track, with native speech and no post crops. A simultaneous attack on Wan returns a conflict to the writer.
6. Add a per-target outcome lint over the full compiled request, as a warn.

## Remaining risk

The Higgsfield `wan3_0` MCP is outside `video_plan`, its ledger and `video_approve`. So on Isekai combat, the main route, attributes cannot bind the request that is actually sent or its spend. Nothing here measures whether Wan or H3 renders a miss as a miss; only a human viewing at normal speed can tell.
