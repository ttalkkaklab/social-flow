# Prepare and review a Google Flow take with Ego Lite

16 December 2026 · [Design](blueprint.md) · [Editor research](../../research/2026-12-16-google-flow/README.md) · [Design reviews](review.md)

Use `flow_prepare` to inspect shots locally and `flow_session` to manage a channel project. Direct generation requires an explicit exception to the owner's gateway rule, an approved transfer scope and a credit limit. Keep the normal gateway selection for every other shot. A Flow receipt identifies `https://flow.google.com`. It cannot satisfy a gateway receipt requirement.

The [generation skill](../../../skills/generate-cut-videos/SKILL.md#google-flow-with-ego-lite) describes the operator steps. The [session handler](../../../server/src/flow-session.ts) controls local state and launches a fixed Ego Lite program. The [editor driver](../../../skills/generate-cut-videos/references/flow-live.mjs) reads the Korean desktop UI. It requires one dedicated agent-created tab on the selected profile. It uses the visible composer, file chooser, history and original download menu. It does not retain signed media URLs or raw account labels.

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

`flow_prepare` accepts only `inspect`. It returns `executable: false`, `videoSubmitted: false`, a null quote and no plan ID. Read the top-level blockers before each unit's findings. An empty unit list of findings still requires the global gates. The snapshot reports the saved speech engine separately from the required engine `none`. No pin or saved project setting changes.

| Field | How to read it |
|---|---|
| `units` | Stored take keys, shot order, source IDs and beat keys. A blocked multi-card unit also exposes its `shots` for input review. |
| `inputs` | Start, guides, episode cast, selected panels, linked backgrounds, props and local voice samples. Paths are channel-relative. A guide keeps its board ordinal. Look for a problem on each role before using the source. |
| `images` | Distinct content aliases and use counts in the inspected scope. Multiple people or objects can share bytes. Voice files never receive a remote alias. Aliases provide no evidence of a remote match. |
| `turns` and `prompt` | Ordered dialogue, off-screen words, thoughts and narration, saved text, draft nodes and local rendering. A null draft requires authored direction or has no separate shot prompt. A literal mention proves no chip selection. |
| `length` | Known lower bound, unresolved speech or action, outgoing transition and optional synthetic four-second timing comparison. Durations in a multi-card unit describe its members independently. |
| `inspectionSha256` | Digest of the board revision, saved speech engine and inspected units. It grants no authority to move assets, pair an account or spend credits. |

Inspection checks file signatures and content digests. Full decoding, physical dimensions, semantic ownership, outfit coverage, background angle, approved rights, audio direction, charge and remote identity still need separate verification. Generated aliases and mock capacity cannot replace those checks. Never send a saved voice sample as a project image or dub a missing line. Keep all episode speech on the video model's native soundtrack.

## Project and shot workflow

Every call takes an absolute `episode`. Browser calls also take the Ego Lite `spaceId`. Local state lives in the channel's ignored `.work/google-flow` directory. One project serves the channel's episodes. A sibling channel has its own binding, image IDs and credit total.

| Action | Inputs and effect |
|---|---|
| `sheets` | Read the registered face, front and back panels, shared backgrounds, episode locations and props, plus `requiredCharacters` and `pendingCharacters` for every non-`voiceOnly` character in the episode cast. This action works before binding. Check `issues` and the local voice pin status. One image digest can serve several roles. A matching local ID means the last sync identified the image. Sync checks the current project again. |
| `bind`, `create`, `replace` | Use the exact project name, profile ID and `confirmProject: true`. Open the right project for bind or the project list for create. Replace requires the previous project ID and no outstanding dispatch. It resets remote image and character mappings while retaining the channel's commitments, and returns `pendingCharacters` that must be registered next. Verify sharing settings independently. |
| `balance` | Read the integer balance from the current account panel. The driver checks it again before every paid click. It never opens a purchase, top-up or upgrade. |
| `character` | Mandatory before any shot image, shot `sync`, `draft`, `generate`, `batch`, or direct Flow editor work when the episode has non-`voiceOnly` cast. Supply the current sheet manifest, `rights: true`, a registered `owner`, the synced `face` digest and a unique `name`. An optional synced `turnaround` digest adds the reviewed front and rear composite to the body slot (required when a valid `flow-turnaround.json` is present). Reuse checks the character ID, title and per-slot history IDs (`key` and `bodyKey`). A preexisting character requires an independently verified `existing` pair of `id` and `key`. A changed portrait or replacement body needs a new name. Supply the body digest again when verifying a revision. Project replacement clears these links. |
| `diff` | Inspect one shot or a batch after binding. Choose `sceneNo`, `part`, `mode`, `aspect`, `seconds` and `resolution`. Review `items`, ordered roles, `registrations`, text, local pins and blockers. Every non-`voiceOnly` episode character must be registered even on shots with no visible character or in Frames / `openingContains` / `storyImages` modes. Frame mode requires a start and permits a distinct authored end on eligible scene boards. Ingredients uses the first attachment as a guide. Resolve all missing views and recheck the board after a change. |
| `sync` | Pass the fresh bound manifest, `rights: true` and the full SHA-256 values of only the approved pictures and motion clip in `images`. For channel sheets set `sheets: true` (allowed before character registration so face and turnaround panels can be uploaded). For shot inputs repeat the diff scope and settings; shot `sync` refuses while any episode character is unregistered (`character_required:<owner>`). The driver stages renamed copies, verifies image decoding, compares each tile and records a stable image ID. It never deletes remote files. An unpaired tile requires inspection with `inventory` and an explicit `pair` mapping from digest to verified ID. Skip pairing when there is no proof of ownership. |
| `draft` | Pass the shot manifest, scope, settings, rights and a unique `requestId` starting with `flow-`. Ingredients requires `compositionGuide: true`. Reuse an exact existing draft only with `resumeDraft: true`. Refuses while any episode character is unregistered, and verifies in the live gallery, picker or attached entities that every required character is still present (`flow_character_missing`). Inspect the text, chips, sound, one-output setting and quote. The returned approval ID expires in 15 minutes. |
| `generate` | Use the approved `planId` and request ID. Require `confirmDirect: true`, `confirmCharge: true`, a per-call `maxCredits` and channel-wide `maxTotalCredits`. The driver checks the editor again. It clicks at most once for that request. A different quote or changed board requires a fresh review. |
| `observe`, `download` | Use the same request ID. Wait for a single new result relative to the original grid. The detail page must show matching history text and image references. Only download the original for the observed `resultId`. Never choose an upscale. A missing ID, duplicate title, changed grid or unmatched prompt cannot justify an import. |
| `batch` | Pass the ordered approved entries below. Request IDs and the channel journal control retries. |
| `status`, `stop`, `resume`, `close` | Read local commitments. Stop blocks new local actions and leaves remote jobs alone. Resume takes `confirmProject: true`. An unknown dispatch keeps the full commitment. Close a pending claim only on explicit acceptance of the full loss with `requestId`, `planId` and `confirmFullCharge: true`. Closing forfeits import and retains the attempt and quote. It issues no remote cancellation or refund. |

`not_sent` indicates a proven failure before the driver clicked. A missing reply after reservation stays unknown. Never infer that an unknown request was free. A commitment is the displayed quote. The project journal cannot independently measure Google's final debit, refunds or activity by other clients.

## A prepared opening and native speech

For a motion reference, set `videoDirection.motionReferencePaths` on the shot (on the scene for a scene-based board). Supply one silent H.264 MP4 in Ingredients, at the requested output duration. Opening and pose pictures still carry appearance and staging. The final attachment supplies movement and camera timing. The editor can lock the duration to the clip and hide the model picker. Check the model before attachment and the fixed duration afterward. A successful sync records the duration against the verified digest. A changed duration needs a new matching input.

Project thumbnails can change from an explicit UUID URL to an opaque proxy URL across sessions. Verify the uploaded clip using the video source on its bound detail page. The editor document ID differs from the media ID. Recheck attachment order and the motion thumbnail within the approved draft before the paid click. Flow may transcode the upload. The local source hash identifies the bytes sent.

On a staged version 2 board, selection requires a passing playback review with ordered zero-based observation frames inside the decoded candidate. The observations are human or reviewer judgments. Frame bounds alone cannot establish that the movement was plausible.

For each shot, compare the visible cast in the board and opening with `diff.visibleOwners` and `diff.characters`. Correct missing or extra people on the board before proceeding. For a staged shot, default to Frames (`/animate`) with the reviewed opening as Start. Confirm that every visible character is already in the opening. Keep each registered @ selection active alongside Start. If the editor changes mode, removes Start or loses a Character, stop before charging. For later entrants, split the shot or get approval for Ingredients (`/video`, `mode: "ingredients"`, `compositionGuide: true`). Ingredients cannot pin the first frame. Split shots with more than three visible characters, including teachers and bystanders. Keep off-screen speakers out of the visible cast. Never drop an actor to fit the limit. The driver selects each registered Character via @ and checks the ordered entity IDs, names and active character materials before charging. A typed name, voice asset, portrait, Start frame or `storyImages` cannot substitute for that selection. Stop on any mismatch. Submit videos only with `flow_session`, including batches. Never bypass a refusal with a direct editor click.

Begin with a registered shot opening. For an image generated in Flow, inspect the downloaded original against the approved camera, face, outfit, environment and props. Use the same path and digest on the opening guide. Keep the previous revision. For staged shots, set `reviewedStart` to the exact SHA-256 after comparing the result with its Blender composition. When the reviewed start already depicts the sheets, Frames accepts their complete set of digests as `openingContains`. Check `embedded` in the response. The driver sends only the frame attachments. The receipt still depends on the referenced sheet files. A changed face, opening or background invalidates approval. Intermediate guides and unmatched placeholders continue to block this mode.

The voice selector cannot load the project's pinned WAV. The video ingredient control fixes the output duration to the uploaded clip and Google rejected speech generation on an uploaded video of a person. Keep audition media local. When model-generated speech is acceptable, listen to the existing sample and add one entry per speaker under `voiceDirections`. Each entry binds a short timbre description to a local speaker and sample digest. The prompt carries delivery, acting, speaker order and the approved quoted lines. Nothing sends the sample, generates a separate dialogue track or assigns a preset. A digest identifies the local comparison source. It cannot prove how closely the rendered voice matches. Hold an exact-voice requirement.

## Run and resume a list

First run `diff` per shot. Require an empty blocker list, review the prompt and image set, and retain the manifest. Repeat the settings verbatim. The example uses explanatory placeholders for the digests.

```json
{
  "episode": "/absolute/project/data/channel/episodes/episode",
  "action": "batch",
  "spaceId": 7,
  "entries": [
    {
      "requestId": "flow-scene1-shot1-take1",
      "sceneNo": 1, "part": "s0001",
      "mode": "frames", "aspect": "16:9", "seconds": 5, "resolution": "720p",
      "openingContains": ["FACE_SHA256", "BACKGROUND_SHA256"],
      "voiceDirections": [
        {"speaker": "king", "sampleSha256": "SAMPLE_SHA256", "direction": "Warm mid-low baritone with a light, teasing cadence."}
      ],
      "manifest": "DIFF_SHA256", "maxCredits": 15
    }
  ],
  "rights": true, "confirmCharge": true, "confirmDirect": true,
  "maxTotalCredits": 30, "waitSeconds": 180
}
```

For Ingredients use `compositionGuide: true` and omit `openingContains`. Omit `voiceDirections` on a silent shot. Each of up to 40 entries describes one distinct unit. The driver validates all manifests first, syncs the listed shots' images, checks the live quote and balance, and dispatches serially. The total includes earlier commitments in the channel journal. The optional wait controls polling, with zero as the default. Use the same list again when the call returns a processing job. Completed IDs return the saved result. A lost reply calls for observation. A failure tile requires a manual refund check. Never use a new ID to recover a submission that may already have reached Flow. An expired draft cannot authorize a charge.

## Delivery

The importer uses ffprobe to decode the original and checks stream counts, duration, aspect and size. It records the Flow project, output ID, readback digest, quote and file hash. Review the native audio, full movement, face consistency and marks. The completed file is a draft. Use `video_status` with `action: "select_take"` and the chosen `requestId`, `planId: output.selectionPlanId` and `mediaSha256: output.sha256`. Recheck playback. Changed receipts, board revisions and input or output bytes invalidate the selection for assembly. For a verified Flow take, use the selected source in the third field of the five-column `segs.tsv` row. The build reads the selected source in memory and leaves the shot card unchanged.

## Evidence and limits

- The bundled server handled nine local boards in three channels over MCP stdio. Of 500 cards, 499 belonged to 299 units, carrying 379 spoken turns. One unassigned outro fell outside the scope. Board, cast, model snapshot, event, cost and routing file hashes were unchanged. This sample includes different versions of episodes.
- The [Ego Lite probe](../../../skills/generate-cut-videos/references/flow-editor.mjs) observed a signed-in project list with only the create control. It did not create a project. The probe returns booleans and counts. It collects no account or project names.
- On an empty `about:blank` page, `rehearseFlow` set synthetic Frames, Start, four seconds, one output, sound and a prompt. It detected four independent changes and restored the fixture. A separate local mock exchanged signed responses with Ego Lite's Node process over a Unix socket. A missing grant and a replay were rejected. This test establishes local transport only. The production controller, host isolation and cross-host launch tests remain open.
- `simulateFlowHold` exercises integer credits, micro-USD, the attempt limit, unknown submission, replay denial and excess settlement using invented limits. It has no account access or production state.
- In a separate authorized test, one synthetic boat image led to one live Omni 1.2 Flash Frames submission. The editor showed 12 credits. The first observation had no result ID. A later check matched the full prompt and source chip on the detail page and downloaded the 720p original. The H.264 picture had 96 frames at 24 fps. The AAC stream ran 4.032 seconds. The selected file played to the end in the storyboard. This sample tested a shot without speech.
- A second synthetic image exercised upload, repeat sync, two ordered Ingredients and separate start and end frames. The six-second draft showed 18 credits. These tests stopped before submission. Changed accounts, prompts, image order, model and length each failed the live readback check. The bundled MCP server reopened the bound project, reused both images and exercised stop and resume.
- The isolated assembly test replayed the downloaded bytes with a simulated dispatch, a configured test project and an empty music timeline. The build produced 96 frames and four seconds of native audio. Its timing check measured zero drift. This was a local replay of the first result. It required no second Flow submission.
- A separate offline race test issued eight simultaneous requests for each of five attempts. Each group produced one dispatch. The sixth attempt and expired approval were rejected, including when the caller omitted the only shot ID in a scene.
- A separate single-speaker trial used two newly rendered 2720 × 1530 Nano Banana 3 originals. The first attempt to use an uploaded video as a voice reference produced a policy rejection and refund notice. That experimental transfer path is absent from the shipping driver. Two Ingredients and two Frames videos then completed with native Korean dialogue. Each was five seconds at 720p and cost 15 displayed credits. The measured balance fell by 60. Replaying the completed batch returned the same files. The named portrait reopened twice with its recorded history ID. Both selected Frames takes played to the end in the storyboard. The production builder joined 240 frames at 24 fps and ten seconds of native sound with zero measured drift.
- This trial gives evidence for one speaker and two shots. The voices varied from the sample. The opening was closer to the original with Frames. A listener entered the edge of the picture during the first shot. Spoken delivery and identity still require human review. The driver does not synthesize missing panels or split an authored group.
- The driver depends on the observed Korean UI, visible gallery and unchanged references. A correct match in one dedicated test project does not prove attribution under concurrent remote edits. The local lock, explicit flags and journal do not implement the blueprint's separately signed macOS controller, independent operator consent, account-wide settlement, anti-rollback or cross-host isolation. Keep unattended production on the configured route.

The independent design scores in [review.md](review.md) cover the exact blueprint digest. They do not evaluate this implementation.
