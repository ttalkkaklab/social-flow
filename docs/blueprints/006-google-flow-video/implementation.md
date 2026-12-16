# Inspect a storyboard for Google Flow

16 December 2026 · [Design](blueprint.md) · [Editor research](../../research/2026-12-16-google-flow/README.md) · [Design reviews](review.md)

The first implementation covers local inspection and isolated tests. `flow_prepare` accepts only `inspect`. It returns `executable: false`, `videoSubmitted: false`, a null quote and no plan ID. It never invokes Ego Lite, enrolls a channel, uploads files, changes an episode, places a hold or calls a provider. Google Flow has no entry in the selectable video adapters.

## Inspect an episode

Use an absolute directory in the channel's `episodes` folder.

```json
{
  "action": "inspect",
  "episode": "/path/to/data/channel/episodes/episode",
  "sceneNo": 1,
  "part": "s0001"
}
```

Omit `part` for the scene or omit both filters for the episode. Use the shot ID on shot boards and the letter for a legacy part. A member ID can locate its containing group for inspection. A group always keeps the original key and members. It cannot produce a new single-shot call. The report includes cards assigned to declared scenes. An unassigned outro has no generation unit.

Read the top-level blockers before each unit's findings. An empty unit list of findings still requires the global gates. The snapshot reports the saved speech engine separately from the required engine `none`. No pin or saved project setting changes.

| Field | How to read it |
|---|---|
| `units` | Stored take keys, shot order, source IDs and beat keys. A blocked multi-card unit also exposes its `shots` for input review. |
| `inputs` | Start, guides, episode cast, selected panels, linked backgrounds, props and local voice samples. Paths are channel-relative. A guide keeps its board ordinal. Look for a problem on each role before using the source. |
| `images` | Distinct content aliases and use counts in the inspected scope. Multiple people or objects can share bytes. Voice files never receive a remote alias. Aliases provide no evidence of a remote match. |
| `turns` and `prompt` | Ordered dialogue, off-screen words, thoughts and narration, saved text, draft nodes and local rendering. A null draft requires authored direction or has no separate shot prompt. A literal mention proves no chip selection. |
| `length` | Known lower bound, unresolved speech or action, outgoing transition and optional synthetic four-second timing comparison. Durations in a multi-card unit describe its members independently. |
| `inspectionSha256` | Digest of the board revision, saved speech engine and inspected units. It grants no authority to move assets, pair an account or spend credits. |

Inspection checks file signatures and content digests. Full decoding, physical dimensions, semantic ownership, outfit coverage, background angle, approved rights, audio direction, charge and remote identity still need separate verification. Generated aliases and mock capacity cannot replace those checks. Never send a saved voice sample as a project image or dub a missing line. Keep all episode speech on the video model's native soundtrack.

## Evidence and limits

- The bundled server handled nine local boards in three channels over MCP stdio. Of 500 cards, 499 belonged to 299 units, carrying 379 spoken turns. One unassigned outro fell outside the scope. Board, cast, model snapshot, event, cost and routing file hashes were unchanged. This sample includes different versions of episodes.
- The [Ego Lite probe](../../../skills/generate-cut-videos/references/flow-editor.mjs) observed a signed-in project list with only the create control. It did not create a project. The probe returns booleans and counts. It collects no account or project names.
- On an empty `about:blank` page, `rehearseFlow` set synthetic Frames, Start, four seconds, one output, sound and a prompt. It detected four independent changes and restored the fixture. A separate local mock exchanged signed responses with Ego Lite's Node process over a Unix socket. A missing grant and a replay were rejected. This test establishes local transport only. The production controller, host isolation and cross-host launch tests remain open.
- `simulateFlowHold` exercises integer credits, micro-USD, the attempt limit, unknown submission, replay denial and excess settlement using invented limits. It has no account access or production state.
- The configured generation route still requires a receipt from `https://genai.astravision.co.kr`. Direct browser generation, sync, composer writes, paid trials, downloads, import and selection remain unavailable. The existing voice selector has no verified pinned-sample path. No live generation or charge formed part of this test.

The independent design scores in [review.md](review.md) cover the exact blueprint digest. They do not evaluate this implementation.
