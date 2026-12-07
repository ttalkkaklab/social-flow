# Separate-context authoring pilot

The reference video introduces the three roles at 03:10. The writer develops the story, the director receives the finished story file in a fresh session, and the implementer translates the directed shots into production inputs while preserving their order and exact dialogue. The pilot tested that handoff through the prompt-writing stage. [Deno, AI drama workflow](https://www.youtube.com/watch?v=0A7p8kHjslQ&t=190s)

The test used a disposable library episode named `return-slot`. Codex launched each assignment with `fork_turns:"none"`. The coordinator passed the role profile, episode path, bounded scope and accepted revision in each dispatch. Only the worker performing a task wrote its assigned artifact. Stage completions came from the coordinator after readback.

| Assignment | What the worker received | Verified result |
| --- | --- | --- |
| Writer | A silent library scene brief and the episode's clerk | Saved the synopsis, read its hash, then expanded it into two detailed beats. The detailed scenario passed its contract checks. |
| Director | Both story documents, their accepted story revision and the saved cast | Directed one 14-second scene. Shots s0001–s0003 show the card coming free, the forked scrap falling, and both points fitting the torn pocket. The clerk remains silent throughout. |
| Implementer | Directed scene 1 and its accepted revision | Saved a three-shot scene prompt with a silent native soundtrack. Stopped the outstanding image draft batch when a readback on the new software returned a different director revision. |
| Director recheck | The validated story and the existing board | Re-read the three shots and the final hand movement after the revision-signature change. Returned the new revision for approval. |
| Implementer resume | The revalidated board, stable shot IDs and scoped frame roles | Verified the existing scene prompt and saved three image drafts. Two independent readbacks returned the same accepted director revision after the write. |

The host dispatch records show separate worker calls at 00:30:03 (writer), 00:31:26 (director), 00:33:31 (implementer), 00:35:58 (director recheck) and 00:36:44 UTC (implementer resume). Each call explicitly set the history fork to none.

The story revision is `a1b3056a9ced624a881c80723d5d6499d32f1e790bbd1b6aac4a364c9d45f868`. The final approved board revision is `b508d4e8da874b3010217191d040511caf4248888ba02247cfca7b3c8558fffe`. Saving the image drafts changed the file SHA-256 from `f79572c8f82f82beb86f8d64660f0e1eca499614550077b35e3c335b0f699432` to `f6801b9627c06bad0fcd54c20ae6a171437ab85c7192f228f74434acd7d27100` and preserved that director revision. These references identify this run.

The sample uses placeholder cast images. Its deliverables are authored text and an offline review page. No generator, distribution service or publishing account was invoked.
