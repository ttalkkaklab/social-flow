# Prepare and review a Google Flow take with Ego Lite

Use `flow_prepare` to inspect shots locally and `flow_session` to manage a channel project. Direct generation requires an explicit exception to the owner's gateway rule, an approved transfer scope and a credit limit. Keep the normal gateway selection for every other shot. A Flow receipt identifies `https://flow.google.com`. It cannot satisfy a gateway receipt requirement.

The [generation skill](../SKILL.md#google-flow-with-ego-lite) describes the operator steps. The [session handler](../../../server/src/flow-session.ts) controls local state and launches a fixed Ego Lite program. The [editor driver](flow-live.mjs) reads the Korean desktop UI. It requires one dedicated agent-created tab on the selected profile. It uses the visible composer, file chooser, history and original download menu. It does not retain signed media URLs or raw account labels.

## Contents

- [Inspect an episode](#inspect-an-episode)
- [Project and shot workflow](#project-and-shot-workflow)
- [A prepared opening and native speech](#a-prepared-opening-and-native-speech)
- [Run and resume a list](#run-and-resume-a-list)
- [Delivery](#delivery)
- [Limits](#limits)

## Inspect an episode

Use an absolute directory in the channel's `episodes` folder. Start with `detail: "summary"` without filters. Request full inputs and prompts only for the relevant units.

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
| `sheets` | Read the registered face, front, side and back panels, shared backgrounds, episode locations and props, plus `requiredCharacters` and `pendingCharacters` for every non-`voiceOnly` character in the episode cast. This action works before binding. Check `issues` and the local voice pin status. One image digest can serve several roles. A matching local ID means the last sync identified the image. Sync checks the current project again. |
| `bind`, `create`, `replace` | Use the exact project name, profile ID and `confirmProject: true`. Open the right project for bind or the project list for create. Replace requires the previous project ID and no outstanding dispatch. It resets remote image and character mappings while retaining the channel's commitments, and returns `pendingCharacters` that must be registered next. Verify sharing settings independently. |
| `balance` | Read the integer balance from the current account panel. The driver checks it again before every paid click. It never opens a purchase, top-up or upgrade. |
| `character` | Mandatory before any shot image, shot `sync`, `draft`, `generate`, `batch`, or direct Flow editor work when the episode has non-`voiceOnly` cast. Supply the current sheet manifest, `rights: true`, a registered `owner`, the synced `face` digest and a unique `name`. An optional synced `turnaround` digest adds the reviewed front, side and rear composite to the body slot (required when a valid `flow-turnaround.json` is present). Reuse checks the character ID, title and per-slot history IDs (`key` and `bodyKey`). A preexisting character requires an independently verified `existing` pair of `id` and `key`. A changed portrait or replacement body needs a new name. Supply the body digest again when verifying a revision. Project replacement clears these links. |
| `preflight` | Check up to 40 planned shots locally. Read `issues` once. Each shot’s `blockers` and the global `batchBlockers` contain zero-based indexes into that list. |
| `checkpoint` | Recover the plan, pending request IDs and unselected results without opening Flow. The runtime lists elapsed milliseconds, errors and text bytes for completed calls in this server process. If `restartRequired` is true, reconnect the plugin between actions and read the checkpoint again. |
| `diff` | Inspect one shot or a batch after binding. Choose `sceneNo`, `part`, `mode`, `aspect`, `seconds` and `resolution`. Review `items`, ordered roles, `registrations`, text, local pins and blockers. Every non-`voiceOnly` episode character must be registered even on shots with no visible character or in Frames / `openingContains` / `storyImages` modes. Frame mode requires a start and permits a distinct authored end on eligible scene boards. Ingredients uses the first attachment as a guide. Resolve all missing views and recheck the board after a change. |
| `sync` | Pass the fresh bound manifest, `rights: true` and the full SHA-256 values of only the approved pictures and motion clip in `images`. For channel sheets set `sheets: true` (allowed before character registration so face and turnaround panels can be uploaded). For shot inputs repeat the diff scope and settings; shot `sync` refuses while any episode character is unregistered (`character_required:<owner>`). The driver stages renamed copies, verifies image decoding, compares each tile and records a stable image ID. It never deletes remote files. An unpaired tile requires inspection with `inventory` and an explicit `pair` mapping from digest to verified ID. Skip pairing when there is no proof of ownership. |
| `draft` | Pass the shot manifest, scope, settings, rights and a unique `requestId` starting with `flow-`. Ingredients requires `compositionGuide: true`. Reuse an exact existing draft only with `resumeDraft: true`. Refuses while any episode character is unregistered, and verifies in the live gallery, picker or attached entities that every required character is still present (`flow_character_missing`). Inspect the text, chips, sound, one-output setting and quote. The returned approval ID expires in 15 minutes. |
| `generate` | Use the approved `planId` and request ID. Require `confirmDirect: true`, `confirmCharge: true`, a per-call `maxCredits` and channel-wide `maxTotalCredits`. The driver checks the editor again. It clicks at most once for that request. A different quote or changed board requires a fresh review. |
| `observe`, `download` | Use the same request ID. Neighbouring renders can add tiles before or after yours. The driver opens each new video and accepts the one whose detail page shows matching history text, characters and image references. Only download the original for the observed `resultId`. Never choose an upscale. New tiles push the oldest rows out of the page, which is expected. A missing ID, a second match, a missing tile above those rows or an unmatched prompt cannot justify an import. |
| `image_batch` | Pass [approved native image plans](../../_shared/image-routing.md#parallel-google-flow-images). The same editor limits apply. |
| `batch` | Pass the ordered approved entries below. The plugin opens up to four editors by default. Use `parallelism: 1` to run in order. Request IDs and the channel journal control retries. |
| `status`, `stop`, `resume`, `close` | Read local commitments. Stop blocks new local actions and leaves remote jobs alone. Resume takes `confirmProject: true`. An unknown dispatch keeps the full commitment. Close a pending claim only on explicit acceptance of the full loss with `requestId`, `planId` and `confirmFullCharge: true`. Closing forfeits import and retains the attempt and quote. It issues no remote cancellation or refund. |

Browser steps in different spaces run at the same time, including drafts, clicks, observation and downloads. There is no channel-wide lock. Three narrow locks remain, and each waits instead of failing:

- One space runs one browser step at a time.
- Uploads, character registration and voice changes go one at a time in the project. Two editors uploading the same sheet would leave a duplicate tile.
- The channel journal takes one short write at a time, so the credit cap and the claim on a shot hold across editors.

An unsettled request blocks its own shot and its own space. It does not hold up other shots, other episodes or their voices. A voice change waits only for a request still rendering with a different voice on the same character, or for an old request saved without its signed plan. `flow_busy` means the wait ran out before any browser step. Repeat the same call.

`not_sent` indicates a proven failure before the driver clicked. A missing reply after reservation stays unknown. Never infer that an unknown request was free. A commitment is the displayed quote. The project journal cannot independently measure Google's final debit, refunds or activity by other clients.

## A prepared opening and native speech

For a motion reference, set `videoDirection.motionReferencePaths` on the shot (on the scene for a scene-based board). Supply one silent H.264 MP4 in Ingredients, at the requested output duration. Opening and pose pictures still carry appearance and staging. The final attachment supplies movement and camera timing. The editor can lock the duration to the clip and hide the model picker. Check the model before attachment and the fixed duration afterward. A successful sync records the duration against the verified digest. A changed duration needs a new matching input.

Project thumbnails can change from an explicit UUID URL to an opaque proxy URL across sessions. Verify the uploaded clip using the video source on its bound detail page. The editor document ID differs from the media ID. Recheck attachment order and the motion thumbnail within the approved draft before the paid click. Flow may transcode the upload. The local source hash identifies the bytes sent.

On a staged version 2 board, selection requires a passing playback review with ordered zero-based observation frames inside the decoded candidate. The observations are human or reviewer judgments. Frame bounds alone cannot establish that the movement was plausible.

Compare the shot opening with the board and `diff.visibleOwners`. Use Ingredients for a visible cast or speech. Set `mode: "ingredients"` and obtain approval for `compositionGuide: true`. Ingredients cannot pin the first frame. Shots may show four or more visible characters, including teachers and bystanders: every non-`voiceOnly` episode character still registers in the bound project, Ingredients attaches at most three registered `@` Characters (visible speakers first, then principal cast, then bystanders), and Image 1 carries any remaining silent visible cast (`diff.openingOnlyOwners`). Only shots with more than three visible speakers fail `character_limit_exceeded`. Keep off-screen speakers out of the visible cast. Correct any discrepancy before generation.

By default, the driver selects each registered character via @ and checks the ordered IDs, names and active materials. A typed name cannot establish identity. Use Frames only for silent shots without visible actors. Submit videos with `flow_session`, including batches. Keep each request ID until the result has been identified or the user explicitly accepts closing its claim.

### One visible speaker already in the shot images

When an approved opening and its guides already show the sole speaker, a character chip can add duplicate portraits and a second audio reference. In this case set `voiceWithImages: true` on the Ingredients diff, sync and draft. Keep one to three stills. For multiple stills, supply their exact ordered hashes in `storyImages` with `noPreviz: true`. Check the complete action, camera, delivery and quoted lines in the returned prompt against the board before signing the draft. Keep the normal character mode for multiple actors, off-screen speech, motion clips and shots where the stills lack the actor.

The driver checks the registered actor in `voiceLinks[].linkedActor`, verifies the linked voice ID and sample hash and inserts the voice once. Expect an empty `characters` list and a single active audio mention for the visible actor in this mode. Inspect both the original soundtrack and the on-screen speaker before selecting a take.

Under hybrid routing, keep Omni 1.2 Flash for speech. Only an explicit request for free Veo with that linked voice selects `Veo 3.1 - Lite [Lower Priority]` at 720p for eight seconds. Require a live zero quote and set both `maxCredits` and `maxTotalCredits` to zero. Earlier paid commitments remain on the ledger. Never switch a free request to a paid model without approval.

If `flow_submission_unconfirmed` appears, use `observe` with the original request ID. The driver can check a fresh project view while preserving the current editor. Do not assume that an unchanged prompt proves rejection or send another request on that evidence alone.

Begin with a registered shot opening. For an image generated in Flow, inspect the downloaded original against the approved camera, face, outfit, environment and props. Use the same path and digest on the opening guide. Keep the previous revision. For staged shots, set `reviewedStart` to the exact SHA-256 after comparing the result with its Blender composition. When the reviewed start already depicts the sheets, Frames accepts their complete set of digests as `openingContains`. Check `embedded` in the response. The driver sends only the frame attachments. The receipt still depends on the referenced sheet files. A changed face, opening or background invalidates approval. Intermediate guides and unmatched placeholders continue to block this mode.

Keep the audition WAV local. The driver uses its digest to verify an existing Flow voice and checks the registered link before submission. Give each speaker a delivery direction in `voiceDirections` when needed. The video model performs the approved dialogue in its native soundtrack.

## Run and resume a list

After binding, call `preflight` once with the episode and a `checks` array. Each check takes the shot settings of `diff`, including the reviewed image digests where required. Omit the action, episode, request ID, manifest and charge options inside each check. Check `batchBlocked` first. The `blocked` count covers individual checks only. A stop or a cycle issue can still block the batch. When `requiresCompositionGuide` is true, obtain consent before setting `compositionGuide: true` on the draft or batch entry. Fix common issues once. For new or changed manifests, set `includeReview: true` in small groups to read the full prompt and references per shot in `checks[].review`, or use `diff` for one shot. Require an empty blocker list, review the prompt, registrations, voices and image set, and retain the manifest. A preflight grants no approval or credit reservation. Repeat the settings verbatim. The example uses explanatory placeholders for the digests.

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

For Ingredients use `compositionGuide: true` and omit `openingContains`. Omit `voiceDirections` on a silent shot. Each of up to 40 entries describes one distinct unit. The driver validates all manifests first, then syncs each shot's images, checks the live quote and balance, and dispatches. Supply one primary space. The plugin opens as many dedicated editors on its bound profile as independent shots need, up to four by default. Use `parallelism` (1–4) to lower that limit. An explicit `parallelSpaceIds` list restricts work to the primary and those additional editors. Save the returned `editorSpaceIds`, reuse the same primary space on resume and finish each agent-owned space only after all its results settle. By default a stopped shot ends the hand-out and the other spaces finish the shot they already started. `pending` holds the first unsettled job and `alsoPending` the rest. Only one batch runs per space, and separate calls can use separate spaces. The total includes earlier commitments in the channel journal. The optional wait controls polling, with zero as the default. Use the same list again when the call returns a processing job. Completed IDs return the saved result. A lost reply calls for observation. A failure tile requires a manual refund check. Never use a new ID to recover a submission that may already have reached Flow. An expired draft cannot authorize a charge.

Count pending and completed attempts against the shot limit, including earlier IDs for the same beat. Only after explicit approval for twenty attempts, pass `approvedAttemptLimit: 20` on preflight, draft and generate, or on preflight and the batch. Keep the original credit caps.

For independently approved entries, add `continueIndependent: true` at the top level. Review `completed`, `pending`, `failed` and `untouched` separately. Local failures leave independent editors free. The project stop, changed quotes, charge caps and shared validation still apply on replay. A pending row with `requiresOriginalSpace` needs its listed editor. An expired, never-submitted draft needs a fresh review and ID. On interruption call `checkpoint` with the episode. With `selectionVerified: false`, counts reflect recorded pins only. Verify current take eligibility in `video_status` before assembly. If the selection record is unreadable, the checkpoint lists all completed results and reports `selected: null`. Observe a pending submission in its original space, download a candidate by result ID, and inspect a draft before any charge. Keep the same request IDs on resume. Use `status` for detailed receipts.

## Delivery

The importer uses ffprobe to decode the original and checks stream counts, duration, aspect and size. It records the Flow project, output ID, readback digest, quote and file hash. Review the native audio, full movement, face consistency and marks. The completed file is a draft. Use `video_status` with `action: "select_take"` and the chosen `requestId`, `planId: output.selectionPlanId` and `mediaSha256: output.sha256`. Recheck playback. Changed receipts, board revisions and input or output bytes invalidate the selection for assembly. For a verified Flow take, use the selected source in the third field of the five-column `segs.tsv` row. The build reads the selected source in memory and leaves the shot card unchanged.

## Limits

- Two trial shots with one speaker varied from the voice sample, and a listener entered the edge of one picture. Review every take for spoken delivery, identity and extra people.
- The driver depends on the observed Korean UI, visible gallery and unchanged references. A correct match in one dedicated test project does not prove attribution when someone else edits the same project by hand. The local locks, explicit flags and journal do not implement the blueprint's separately signed macOS controller, independent operator consent, account-wide settlement, anti-rollback or cross-host isolation. Keep unattended production on the configured route.

The trials, the design and its reviews: [blueprint 006](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/blueprints/006-google-flow-video/implementation.md#evidence-and-limits).
