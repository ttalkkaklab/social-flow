# Character memory in serialized fiction

Use the established series slug under the channel's continuity folder. With no established slug, use the channel slug for its single serial. For unrelated stories or a deliberate episodic reset, keep separate series. Do not create history just to answer a question.

1. Call `character_memory_read` with the absolute episode directory and series. Read the returned head and episode order. With an empty head, inspect approved earlier endings before drafting. Treat missing information as unverified. Use an explicit reviewed baseline for legacy material. Never use a baseline to skip review on a new episode.
2. Read each holder by stable cast ID. For a flashback, set `before` to the exclusive positive integer causal tick. Use `edition` for a historical accepted head. Only pass `roleOnly:true` output to the acting prompt. Keep author views, raw sheets, audience-only inserts, aliases and later corrections private. Check role wording for indirect leaks. A world change never updates a holder automatically.
3. Pin the returned series and head in the scenario-json root as `memory` when there is an existing head. For a dependent event use `causalAt` and `knowledge.prior` with the exact holder claim. Keep local evidence in `knowledge.evidence` and local prerequisites in `requires`. Do not manufacture a local witness. The independent decision read cites `via` as `prior`, `source` as the colon-joined revision, slot and event from the check, and the entire claim as quote. A belief or report alone cannot establish a fact.
4. After the actual performance, call `character_memory_preview`. Inspect each change with an independent reader. Compare who saw or heard each event, delivery certainty, private details, the audience cue, claims of ignorance and relationship changes. Require evidence for first encounters and closure. Backfill any relevant gaps before acceptance. Reject an unsupported interpretation even if structural checks pass.
5. Only after explicit editorial approval of this exact package, repeat the preview input with `character_memory_accept`, `approved:true`, `expectedDigest` from preview and `review` containing reader, independent:true, performance, coverage and roleSafety. A changed source requires another preview and review. Never auto-accept from an unattended run.

## Example inputs

Preview one episode with the actual channel, episode, media and source text substituted. Use the same episode as the outer project anchor. The first head is null. Subsequent calls must supply the last approved head.

```json
{
  "episode": "/project/data/drama/episodes/first",
  "series": "drama",
  "expectedHead": null,
  "entries": [{
    "episode": "/project/data/drama/episodes/first",
    "start": 1, "end": 100,
    "cast": [{"actor":"alice","persona":"masked-visitor"}],
    "changes": [{
      "at":20, "slot":"key", "holder":"alice", "persona":"masked-visitor",
      "kind":"seen", "text":"A key fell.", "event":"drop",
      "quote":"A key falls on the steps.", "via":"seen"
    }],
    "cut":{"export":"final.mp4","clips":[{"file":"shot.mp4","trimIn":0,"trimOut":4,"mix":"original"}]}
  }]
}
```

The next episode can reuse that observation. Replace the placeholders with the returned approved head and source claim revision. They can differ when the source predates the most recent episode.

```json
{
  "memory":{"series":"drama","head":"HEAD_DIGEST"},
  "beats":[{"events":[{
    "key":"search","kind":"action","character":"alice","causalAt":110,
    "text":"Alice searches the steps.",
    "knowledge":{"stance":"fact","unknown":"Is the key still there?",
      "prior":[{"revision":"CLAIM_DIGEST","slot":"key","event":"drop","persona":"masked-visitor","quote":"A key fell."}]}
  ]}]
}
```

## Editing history

- Use nonoverlapping causal ranges. Changes apply in listed order. Record objective facts with null holder and world kind and via. Use separate changes per observer. Use one stable slot per proposition, directed relationship or promise. Correct, resolve or forget the same slot. Give a revelation its own alias claim for each observer. Never merge personas in another observer's view without evidence.
- A reviewed legacy prefix uses baseline:true with exact excerpts from the old scenario, a source label in event and baseline as via for holder claims. Coverage remains partial. Keep newer episodes on the regular reviewed route.
- For an unpublished parent, call `character_memory_stage` with preview inputs and pin the returned memory object including base and stage in the dependent draft. Staging writes immutable candidate objects only. Re-stage and review descendants after any ancestor edit. Preview and accept the whole ordered batch together. For a historical correction supply replaceFrom with the first affected folder name and include every following episode. Staging can stop after a corrected prefix. Historical replacements reuse the original identity snapshot. Set refreshIdentity:true on a cast entry only for an intentional identity revision at that boundary. Re-anchor newly discovered earlier effects at the causal source and review later audience disclosure separately.
- An accepted edition is immutable. A recut needs a replacement package. A missing object or stale review stops publication. Re-read the approved head before retrying.
