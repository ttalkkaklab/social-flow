# Local storyboard review design

Use [storyboard-html-template.html](storyboard-html-template.html) for every review. It is
the one storyboard design (user directive, 2026-10-31). Change the design in the bundled
template, never in an episode or library copy.
Edit only `<title>` and the marked `SB_DOC` metadata block. Scene data stays in
`scenes.js`. Episode art style and `THEME` describe the video, not a custom review UI.

The episode detail opens on Story, with the five story properties first, followed by the synopsis and detailed scenario. Storyboard shows the directed shots, frames, dialogue, playback and take status. Keep all image and video prompt text, including submitted requests and revision comparisons, in Prompt. On a shot-video board, give each shot its own prompt card and navigation link in playback order. Put its image drafts, guides and video request together and link back to that shot. Older boards that render a scene or part in one call keep the shared prompt on one card for that call. Glossary stays available from every stage and includes all supported visual styles. Floating review buttons follow Story → Storyboard → Prompts. Offline navigation remembers the reader’s place in the browser. The production workflow records authoring handoffs on disk. Older exports and local callers can load the shared authoring module through [episode-authoring.js](episode-authoring.js).

## Direct every board as episode → cycles → shots

For fiction and adaptations, [rehearse the shortest credible cut](cut-review.md) before dividing the action. Keep the risk alive until the choice lands. Use the six functions to describe the result. Several can happen in one shot. Record the independent omission test with the board handoff.

Define a cycle by the choice that changes what can happen next. A location change or a model call never sets its boundary. For a factual piece, follow the presenter's question, competing explanations, observed result, revised judgment, decision and consequence. Keep the audience text free of the director's answers.

Save `story-cycles.json` alongside `scenes.js` after assigning persistent shot IDs. Read `storyboard_read.storyCycles` before revising. Send the complete versioned document using the command below with the board's `sha256` and `storyCycles.sha256`. Recheck after every insertion, move, split or deletion. An example for a three-shot story follows.

```json
{"version":1,"cycles":[{
  "id":"C01","title":"A light under the door","actor":"Mina","phase":"plan",
  "shotIds":["s0001","s0002","s0003"],
  "goal":{"text":"Get the letter back before her father wakes.","shots":["s0001"]},
  "attempt":{"text":"She eases the key around in the lock.","shots":["s0001"]},
  "discovery":{"text":"A strip of light appears under the door.","shots":["s0002"]},
  "judgment":{"text":"Her hand stops. Someone is awake.","shots":["s0002"]},
  "choice":{"text":"She slips the key into her pocket and knocks.","shots":["s0003"],"events":["knock"]},
  "consequence":{"text":"Her father calls her by name.","shots":["s0003"]}
}]}
```

Each cycle has a stable unique ID, title, actor and ordered shot IDs. Optional `phase` is `plan` or `edit`. Each of the six entries cites one or more shots in that cycle. A single shot can show several changes. Include each shot exactly once in playback order, including inserts at their playback position. Keep the channel outro separate. Inventory the visible or audible evidence before deciding a cycle works. Read the consequence into the next goal.

For a new choice, cite its exact `performance[].key` values in `events`. Any step can use this optional field. Each key must occur once among the cited shots and every cited shot must carry an event. In the example, bind `knock` to the performed action and give it `requires: ["light"]` in the scenario. Keep that link when the light and the knock fall in different cycles. Mark when the light is readable in the shot's `moments[].readWindow`, before she knocks. Leave an independent action independent. Older plans without event keys remain readable.

Read `storyCycles.choiceGaps` for choices with no binding or no declared cue. Follow `viewerLinks` from each response back to the earlier words or visible action. They trace declared dependencies only. A planned window is an estimate. Check the selected edit at normal speed, including any sound that starts before a cut. If the cue is absent or late, change the action, line or edit and read it again. Keep the earlier version available separately.

`judgment` belongs to the character. Record what the audience should feel in each `shot.feel` and what they learn in `shot.info`. Carry both into shot size, movement, depth and the speed of the move. The viewer may fear a trap while the character feels relief.

The review links each step to the live shot, with its own viewer intent and a return link. Older boards get provisional groups from supported pacing turns where possible. Missing evidence stays visibly unwritten. A stale file leaves the shots accessible in a draft group until the director repairs membership. Production notes, shared takes and old scene bookmarks remain in a disclosure. Keep existing sequence, scene and part IDs for media and prompt compatibility.

## Refresh and revise

Create or refresh the review with the bundled script:

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/storyboard-html.js" "<episodeDir>/storyboard"
```

The writer reads the synopsis and detail with `story_read` and saves them with `story_write`. The implementer uses `prompt_read.videoPromptScope` and copies each requested row’s `sceneNo` and `part` to `prompt_write`. For `shot` the ID in `part` identifies the shot, including the first. For `scene_or_part` the opening has no part letter. Storyboard and prompt saves refresh the existing episode template, helpers, video review data and library link. A `reviewWarning` reports a display issue after a successful save. Run the export above with `--episode-only` and repeat it with `--check`.

When revising an existing board, apply the scene changes with `storyboard_apply` and read the
saved SHA with `storyboard_read`. For companion document edits, use the installed plugin's [document revision command](revise-story-documents.js)
before refreshing the HTML. Run `node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/revise-story-documents.js" "<episodeDir>/storyboard" request.json`.
The request has an `expectedStoryboardSha256` and a `documents` array. Each entry takes a `name`
(`story-stages.json`, `story-cycles.json`, `synopsis.md`, `scenario.md`, `storyboard.md`, `script.md` or `review-localization.json`), its current
`expectedSha256` (or `null` for a new document), and the full authored UTF-8 `content` as a string.
Before scenes.js exists, use `expectedStoryboardSha256:null` for the synopsis and detailed scenario.
Save the five properties in a separate write before submitting prose. Pass the stage file’s current SHA as `expectedStoryStagesSha256` for synopsis and scenario writes. When a writer saves a scenario, also pass `expectedSynopsisSha256` from the draft they read. A changed draft returns `head_moved` before any file is written. When saving both documents together, use the previous synopsis hash or `null` if it is new.
Pass `-` for standard input or append `--dry-run` to preview. The receipt records the plugin version,
board SHA and each file's before and after hashes. Repeating the same request preserves completed edits.

When a companion document cites a still as the evidence for a reveal or response, resolve
the active frame from its shot or scene and open that same image from the exported page.
Check the visible cue in the chosen version. Label a previous take explicitly when showing
it for comparison. A newer attachment can leave an older, working image link in the prose.

Refresh preserves the title and metadata and copies the current runtime, CSS and
bundled fonts and licenses. Fill the metadata after first creation, then refresh the library copy.
To see whether a copy drifted from the bundled template, run:

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/storyboard-html.js" "<episodeDir>/storyboard" --check
```

A failed check means the episode's layout/runtime or library files have drifted, or
the library has a structural problem such as missing/unsupported storyboard HTML.
Identity and voice readiness warnings are printed separately as `Content readiness`
and do not fail this design check when the exported files match. They remain visible
in the library and in `exportChannel().warnings` and `contentWarnings`; they are not
a content pass. Standalone `review-library.js <channelDir> --check` still fails on
every warning, including incomplete legacy character identities and voices. Do not
invent structured identity data to make a shell check pass.

When the episode's layout/runtime has drifted from the bundled template, refresh,
inspect, and check again. Do not waive it because the episode
uses local files.

The shared generator is the only review renderer, including content-plan HTML.
Prepare [asset sheets](asset-sheets.md) before shot authoring. The review displays canonical
`SB_DOC.props` with custody/history and `SB_DOC.locations` with layout, lighting, invariants,
reference images and shot links. `visual.locationId` links a shot to its planning sheet;
Blender's `visual.location` remains a separate production binding. An absent sheet displays
as missing; `SB_DOC.assetSheetNotes` supplies explicit not-applicable reasons. Channel library copies use a relative base URL to the same episode assets.

The review uses a light Liquid Glass navigation layer, bundled Inter/Pretendard/
regional Noto Sans, a 240px desktop navigation column and
cycle and shot reading order. Below 1024px navigation moves above the document. Frames
and dialogue precede camera details; checks and costs stay reachable from the audit
shortcut. Print expands the review disclosures. Preserve all metadata, previews,
checks and event handlers when changing layout. The sticky navigator follows the current cycle and shows its shots. A link to a shot opens the cycle that owns it.

Set `SB_DOC.reviewNumbering` to `"playback"` in the editable metadata when the review should follow viewing order. Scene badges, links, part letters and the Prompts tab then follow the cards from scene 1. Each heading shows its episode shot numbers. A shared channel outro has its own link after the last scene. Production tools still use the original scene number in `data-production-scene` and the stable shot ID in `data-shot-id`. Keep these keys for takes, notes and media. Without this setting the page retains its production numbering.

To feature an edit of individually selected shot videos, save `SB_DOC.scenePlayback[sceneNo]` in scenes.js with the local `path`, its `sha256`, the ordered `shots` and their corresponding `sourceSha256` values. The scene can also show a `label` and `durationSeconds`. Export checks the file and each selection. After a shot changes, the scene falls back to its shot videos until the edit matches again.

Keep generation parts in the production disclosure and link back to the cycle’s shots. Keep the scene number and append the part letter, such as `3A` and `3B`. A shot-video board (`STORY.shotVideoVersion`) uses a separate call for each generated shot by default. Put the heading, video previews and tabs for settings, camera direction and audio inside one border. Show the selected final at its usual size on the left. Use its highest verified delivery. Until a final is available, show the latest playable take. The thumbnail strip on the right includes every recorded take for that part, newest first. Clicking either preview opens the same video dialog. Mark the final selection on its thumbnail. Show the actual playback width and height on the main preview, each thumbnail and the dialog. Include locally available H3 upscales in the strip when their receipts link them to a listed source. A historical whole-scene edit appears once in the first part's strip. For footage made outside the router, `SB_DOC.sceneTakeHistory` maps a scene or part key such as `"3-B"` to relative clip paths or records with `clip`, optional `label`, `createdAt`, `native` and original `shots`. Retain the shot IDs to keep archived takes on the correct card when a part boundary moves. A recorded completion or creation time takes precedence over the file modification time.

Keep the shot cards in their cycles, with links from the production notes. For legacy calls use the boundaries in
`STRUCTURE.scenes[].parts` to match shots, takes and final video IDs to the shared text in Prompt.
`video_status select_take` pins an individual take. For a confirmed edit made
from multiple H3 or managed HappyWan originals, store its provenance on the matching
`SB_DOC.partReviewTakes["3B"]` (or shot-video key such as `"2s0004"`) entry as `finalEdit: {sha256, sources}`.
`sha256` identifies the displayed edit. Each source records `clip` relative to
the storyboard directory, `generationId` from the original gateway receipt's `jobId` or completed Wan job's `providerId`,
and its media `sha256`, in order of first use (plus optional `requestId`). If an existing pin supplied the
edit, include its `basedOnPlanId` in `finalEdit`. An explicit user pin supersedes that edit. Clearing the pin restores the approved edit or the automatic final. The export checks the ordered shots, clip hashes and receipts before
exposing the selected sources to the upscale workflow in `selected-part-videos.json`. The review card displays the selection badge and keeps generation IDs and receipt links in that file.

Each spoken line shows its speaker's profile image and name, delivery label, and speech
bubble in the existing reveal order. Prefer the explicit face panel, then an existing channel
face image, then the production cast image; a missing image shows the speaker's initial.
An absent speaker is displayed as unassigned unless a legacy narrator was explicitly set.
Keep spoken wording, alternate subtitle wording and optional `deliveryReason` visible.
Narrator-only explainers are supported; drama distinguishes on-screen dialogue from
purposeful off-screen lines. Silent shots show “No dialogue”. These are review elements,
not overlays burned onto the video. Refresh existing boards with the same generator.

Character changes refresh `skills/channel/references/review-library.js <channelDir>`.
Follow [local review design](../../channel/references/local-review-design.md) for
shared assets, historical design provenance and viewport/interaction regression checks.

Typography is independent of the UI language picker: set `SB_DOC.contentLanguage`
to `ko`, `en`, `ja`, `zh-Hans`, `zh-Hant`, `vi`, `de`, `fr` or `es`. Optional
`SB_DOC.shotLanguages` maps one-based shot numbers to language overrides. Preserve
explicit region tags for Han text; glyph shape cannot identify its language reliably.
Font selection covers the review and its inline frame approximation, not embedded
HTML slide documents or the final video renderer.
