# EP03 static storyboard and H3 request check

The test used the local MCP bundle over stdio. It previewed all 14 source scenes, applied the two feasible pairs in scene 1 and rebuilt only the EP03 episode review. The camera review for this scene still needs renewal. The episode remains at storyboard stage. No model request was submitted.

| Review shots | Ordered IDs | Separate frames | Grouped frames | Check |
|---|---|---:|---:|---|
| 6 | s0156 | 345 | 345 | Retain the existing introduction |
| 7–8 | s0114, s0115 | 248 | 158 | Detail insert, reaction and landing picture |
| 9 | s0157 | 243 | 243 | Preserve the single. Its m116 guide was flagged as stale in the candidate check. |
| 10–11 | s0118, s0119 | 248 | 226 | Inner thought with still lips, then visible speech with the second voice |
| Total | Six shots | 1,084 | 972 | Four calls at 24 fps |

At this revision the episode has 86 generated shots and 84 planned calls. Sixty-nine singles were provisional. Recheck when their guides exist. All frame counts are projections. They say nothing about accepted footage or elapsed generation time.

## Checks

- Compared the complete original scenes file, approval file and all prior plan files byte for byte. Compared routing state excluding the new shotGroups field. All 12 original jobs were unchanged.
- Resolved the four active parts with sceneVideoTiming. Both group keys gave the original member order. Each direct member request was refused.
- Compiled the pair inputs locally. Verified all authored mandatory picture hashes, both shot paragraphs and exact dialogue. The second pair included a derived camera guide and separate numbered voice references.
- Captured the exported library page with capture-frames.sh at the storyboard stage, scene 1 and shots 10 and 11. The band reported 40.5 seconds. The two shot cards shared a 9.42 second call.
- In an isolated copy, separated and rejoined the final pair. The same membership recovered its key with a different approval revision. A simulated pending submission invalidated a prior proposal and prevented splitting the pair.
- Ran the static export in episode-only check mode. The template matched and the library had zero changed files.
