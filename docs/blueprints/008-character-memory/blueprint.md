# Character memory across episodes

Design proposal · 2026-12-19 · local serialized fiction only. No runtime changes.

## What becomes canon

Store one immutable chain per channel and continuity under data/<channel>/continuity/<series>/. The series manifest assigns stable character and episode IDs and explicit episode order. Never infer order from modification times. A commit hashes its schema and reducer versions, predecessor digest, episode ID, validated story and board revisions, exact cast and identity snapshots, evidence bundle and approved changes. Keep original bytes by digest. Pin the baseline and initial identities at the root. Later identity changes apply prospectively with an explicit effective boundary. A sheet edit cannot grant secret knowledge.

Only explicit editorial acceptance of that exact package advances canon. A workflow completion, upload or file write alone cannot. If a selected performance changes who witnessed an event, require reconciliation against the actual cut and renewed acceptance. Keep previously released editions addressable.

## What a character knows

Record an event once. Separate world assertions from observations and subjective beliefs. Each change carries a stable ID, source event and exact quote or reviewed action, acquisition moment, holder, proposition and operation. A witnessed display grants only its visible content. Hearing a lie grants the report, never its truth. Belief, doubt, correction and forgetting require explicit holder-specific changes. A reveal to the viewer leaves other holders untouched. Track directed relationships A→B separately from B→A, and commitments by ID with participants, open and resolution events. Every transition needs evidence. Rebuild views by replay. No editable per-character copies.

For acting or dialogue return only that holder's active evidence and uncertainty immediately before the choice. Keep world truth, others' beliefs and future corrections out of the prompt. A separate author view can inspect all provenance. Use causal acquisition order within the story world, separate from presentation order. For flashbacks require an explicit historical cutoff. Reject ambiguous ordering.

## Evidence and workflow

Keep same-episode requires, seen and heard checks. Add a separate prior reference (series, ancestor commit, episode, event, holder, change ID). Resolve only a reachable, active, holder-matched claim at the cutoff. Check certainty and exact private details through every relay. Prior knowledge never proves the audience saw the setup. Review the audience-facing cue separately. Require independent review of meaning, including unmarked lines that depend on prior knowledge.

Drafts pin the approved prefix plus an ordered chain of unpublished draft digests. Preview overlays never write canon. Bind reviews to the complete input digest. Changing or promoting a parent invalidates dependent draft reviews. Require rebase and fresh review before acceptance. No skipped parents.

## Recovery and migration

Build all objects in staging. Under an exclusive series writer lock recheck the expected head and inputs, validate all references, durably install immutable objects then atomically replace a single HEAD pointer. Readers pin one head. Reject stale writes. A historical correction forks at the predecessor and requires revalidation and approval of the affected suffix before switching. Never splice in old descendants. Missing or corrupt objects stop the read. Cache only by full commit, holder, cutoff and reducer version.

For unannotated history use an explicitly reviewed baseline with per-claim provenance and coverage gaps. Unseeded history is baseline_unverified. It cannot establish ignorance, knowledge or closure. Permit targeted backfill with a new reviewed root and suffix replay. Do not synthesize missing events from summaries.

## Integration points

| Current component | Proposed change |
| --- | --- |
| [Character editor](../../../server/src/character-manage.ts) | Keep editing the shared sheet. Snapshot the reviewed fields for each edition. Never write episode consequences back to the sheet. |
| [Episode revisions](../../../skills/_shared/episode-authoring/index.js) | Add a separate memory input digest to review validity. A correct script hash alone cannot validate a changed history. |
| [Knowledge checker](../../../skills/storyboard/references/story-knowledge.js) | Resolve prior references separately from local event keys. Preserve the local quotation, access and performance checks. |
| [Workflow](../../../server/src/production-workflow.ts) | Extend the strict independent reading schema and completion check together. Match each prior claim against the reader's account. Add a distinct editorial acceptance operation. |
| [Story tools](../../../server/src/episode-authoring-tools.ts) | Expose coverage, stale reasons and as-of queries. Keep ordinary archive reads available without migration. |

See [review and acceptance cases](review.md).

## Boundary rules

- Every commit and independent review binds the exact selected performance manifest, including ordered clip and audio hashes, trims, mix, timing and final export hash. Review actual visibility, audibility, addressee, delivery certainty and audience cues. Missing final media permits planning overlays only for video series. A new cut creates a candidate edition. A changed digest invalidates candidate reviews even with identical text.
- Maintain separate causal and presentation positions. A replay of a known event adds no new acquisition. Any new or edited past effect at or before the sealed causal frontier requires a fork before the earliest affected event, including effects on world state. Rebuild and review the entire suffix in causal order before switching. Anchor newly revealed past evidence in the corrected timeline with its later presentation position. Never treat it as earlier audience knowledge.
- Pin immutable internal actor IDs separately from public persona IDs. Store alias mappings only in the protected author view. A holder learns a connection through a reviewed revelation. Build role prompts from allowlisted holder-safe paraphrases and opaque per-view handles. Never inject raw source quotes, global IDs, sheet text, hidden aliases or other perspectives. Review the rendered payload for indirect disclosure.
- Return explicit coverage gaps without spoiling missing facts. Require cited support for ignorance, first discoveries, unchanged states and closure. Lack of a record proves none of them. For each performed decision, a separate reviewer identifies implicit dependencies including claims labelled ordinary. Unresolved overlap with a coverage gap blocks acceptance of that dependency pending targeted backfill. Unrelated dialogue can continue.

## Query contract

Pin the edition first. Resolve the identity snapshot effective at the requested causal instant, including in flashbacks and fork replay. Identity transitions use half-open causal intervals with an explicit event sequence for ties. Never use commit date. Reject overlapping intervals or gaps for the requested actor.

Each claim and prior reference binds the holder actor and acquisition persona plus the subject as perceived by that holder. The actor retains personal experiences across disguises. For third parties, keep subject personas distinct until that holder acquires a supported alias link before the requested decision. Follow only that holder's active links. A claim about a masked visitor cannot establish a claim about the named prince before the link. Preserve the original attribution after discovery.

For each promise, record objective fulfillment separately from each holder's perceived status. A witnessed promise can create an open expectation. Only an accessible later event can close or revise that expectation. Apply the same rule to possession, deaths and relationship changes. Never filter a holder's open items against global status.

Example query for A before the third event of E5, using a pinned edition and presentation position, returns the following role-safe fragment.

```json
{
  "expectations": [
    {"id": "p1", "subject": "masked visitor", "state": "expected", "basis": "I heard the visitor promise to return the key."}
  ],
  "coverage": "partial",
  "limits": ["Earlier encounters remain unverified."]
}
```

If the visitor already returned the key to B offscreen, A gets the same fragment until A receives evidence. Compare the entire rendered prompt in both worlds, including ordering, IDs and counts. Include the presentation position, access scope, persona and draft chain in any view cache key alongside the edition and causal cutoff. Keep author and role caches separate.

For a historical insertion, first freeze a candidate bundle of source bytes, timeline positions and changes. Use source digests for backdated evidence and exclude future commit hashes from that bundle to avoid circular references. Bind reviews to its digest. Build the replacement chain in episode order using the reviewed timeline. Switch only once all affected reviews pass. A change to the bundle invalidates the candidate.
