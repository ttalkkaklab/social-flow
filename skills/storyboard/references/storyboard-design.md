# Local storyboard review design

Use [storyboard-html-template.html](storyboard-html-template.html) for every review. It is
the one storyboard design (user directive, 2026-10-31). Change the design in the bundled
template, never in an episode or library copy.
Edit only `<title>` and the marked `SB_DOC` metadata block. Scene data stays in
`scenes.js`. Episode art style and `THEME` describe the video, not a custom review UI.

The episode detail opens on Story, with the five story properties first, followed by the synopsis and detailed scenario. Storyboard shows the directed shots, frames, dialogue, playback and take status. Keep all image and video prompt text, including submitted requests and revision comparisons, in Prompt. On a shot-video board, give each shot its own prompt card and navigation link in playback order. Put its image drafts, guides and video request together and link back to that shot. Older boards that render a scene or part in one call keep the shared prompt on one card for that call. The Knowledge Base links to drama and action direction, story terms, visual styles and camera choices. Preserve the glossary fragment for offline bookmarks. Review buttons follow Story → Storyboard → Prompts. Each shot opens on View. Put the character objective, conflict, audience feeling and new information in Intent. Show Guides, Takes and Assets only when the shot has material for them. Offline navigation remembers the reader’s place in the browser. The production workflow records authoring handoffs on disk. Older exports and local callers can load the shared authoring module through [episode-authoring.js](episode-authoring.js).

## Direct every board as episode → sequences → scenes → shots

Use Sequence, Scene and Shot as the hierarchy labels in both languages. Inset each level beneath its parent and reduce the inset on narrow screens. Each sequence opens on Scenes. The second tab contains direction notes and viewer feelings. Following a shot link restores its Scenes panel before scrolling.

Show each sequence in playback order. Group consecutive shots by shooting scene and show its number, setting, event and local shot range. Use the same scene number and mark a continuation when a sequence starts inside it. Keep shared takes and production notes at their original links. A scene can contain several generation parts. Keep those parts under one scene. Preserve earlier sequence notes and links separately when the board has a sequence plan.

For fiction and adaptations, [rehearse the shortest credible cut](cut-review.md) before dividing the action. Try ending on the last consequence already earned. Test the first new consequence without any intervening business. Keep a pause when losing it would hide a change of mind. Name one question the audience can follow. Map the six functions onto that performance afterwards.

Use `storyboard_sequence` to direct a sequence in `STRUCTURE.sequences`. Start with title, purpose, question, actor and stakes. Patch by ID with the latest `storyboard_read.sha256` as `expectedSha256`. After directing scenes and shots, cite ordered event keys. Use one key for as many functions as it carries. Send only changed roles. Omitted fields survive. Clear an optional field or role explicitly with null. Each role replaces its whole evidence entry. Keep the text and shot evidence when revising an older entry. A complete sequence input might read as follows.

```json
{"id":"q1","title":"The key","purpose":"Force Mina to ask for help.",
 "actor":"Mina","phase":"plan","question":"Will she get in without waking Dad?",
 "stakes":"Dad will find out she missed curfew.","answerEvent":"dadCalls",
 "mustUnderstand":[{"before":"knock","fact":"Dad is awake.","evidence":["light"]}],
 "withholdUntil":[{"event":"dadCalls","fact":"He knows who is at the door."}],
 "payoffLinks":[{"from":"turnKey","to":"dadCalls"}],
 "steps":{"goal":["turnKey"],"attempt":["turnKey"],"discovery":["light"],
 "judgment":["knock"],"choice":["knock"],"consequence":["dadCalls"]}}
```

Keep `scenes` as the production list assigned by `storyboard_scene`. An optional `fromShot` starts the editorial range inside a scene. Clear it with null. The range continues through the last reaction before the next sequence. Inserts follow their host. The outro stays separate. Read `storyboard_read.sequences` for computed shot IDs, answer scene, role evidence and timing. A production call can cross a boundary. Use a distinct purpose when it differs from the goal. The first answer can precede the consequence.

Keep the script keys in `performance[].key`, or bind speech with `scenarioLine` and an action with an exact `scenarioEvidence` passage in its placed picture beat. Save a direct board's ordered performance with the full shot via `storyboard_apply`. A spoken entry refers to its 1-based group. A single scenario line can continue across adjacent shots of the same speaker and scene. A gesture can overlap its delivery. Other speech breaks the link. A visible action carries text. Reuse the actual scenario dependency in `requires`. A prior sequence may supply the evidence. The viewer must have it before the choice, even inside a shot. Keep a future reveal separate from necessary facts. Check each character's own access independently. Verify `requiresRead` and `readWindow` against the selected edit at normal speed.

After any change inspect `sequenceReview.findings` and `viewerLinks`. Drafts can lack bindings. Repair missing, late or trimmed evidence and complete the independent read before handoff. Treat questions, judgments, private identities, cue notes and the answer as director material. Exclude them from the blind packet and generation prompts.

### Older boards

V1 readers still accept `story-cycles.json`. Preview a conversion with `node skills/storyboard/references/migrate-sequences.js PATH/TO/storyboard`. Inspect its findings, especially combined sequences. Repeat with `--apply TOKEN` using the exact preview token only for an intentional conversion. It archives both originals in the returned directory, leaves one active structure and invalidates earlier reviews. To revert before further edits, restore both original files together with writers stopped. Keep any later edits separately. Never add a sidecar to a unified board. Resolve crossing boundaries before converting. Review missing keys and differing actors or phases explicitly. Old IDs are bookmarks, never separate approvals.

`judgment` belongs to the character. Record what the audience should feel in each `shot.feel` and what they learn in `shot.info`. Carry both into shot size, movement, its speed and any deliberate focus change. The viewer may fear a trap while the character feels relief.

The review links each step to the live shot, with its own viewer intent and a return link. Older boards get provisional groups from supported pacing turns where possible. Missing evidence stays visibly unwritten. A stale file leaves the shots accessible in a draft group until the director repairs membership. Production notes, shared takes and old scene bookmarks remain in a disclosure. Keep existing sequence, scene and part IDs for media and prompt compatibility.

## Refresh and revise

Create or refresh the review with the bundled script:

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/storyboard-html.js" "<episodeDir>/storyboard"
```

The writer reads the synopsis and detail with `story_read` and saves them with `story_write`. The implementer uses `prompt_read.videoPromptScope` and copies each requested row’s `sceneNo` and `part` to `prompt_write`. For `shot` the ID in `part` identifies the shot, including the first. For `scene_or_part` the opening has no part letter.

The first storyboard save creates the episode review. Storyboard and prompt saves refresh the episode template, helpers, video review data, library link, storyboard list and channel home. A `reviewWarning` reports a display issue after a successful save. Run the export above with `--episode-only` and repeat it with `--check`. This checks the episode and both indexes without rebuilding other episodes or asset sheets. Run a full channel export when the sheets change.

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
Prepare [asset sheets](asset-sheets.md) before the shot images. The review displays canonical
`SB_DOC.props` with custody/history and `SB_DOC.locations` with layout, lighting, invariants,
reference images and shot links. `visual.locationId` links a shot to its planning sheet;
Blender's `visual.location` remains a separate production binding. An absent sheet displays
as missing; `SB_DOC.assetSheetNotes` supplies explicit not-applicable reasons. Channel library copies use a relative base URL to the same episode assets.

The review uses a light Liquid Glass navigation layer, bundled Inter/Pretendard/
regional Noto Sans, a 240px desktop navigation column and
sequence and shot reading order. Below 1024px navigation moves above the document. Frames
and dialogue precede camera details; checks and costs stay reachable from the audit
shortcut. Print expands the review disclosures. Preserve all metadata, previews,
checks and event handlers when changing layout. The sticky navigator follows the current sequence and shows its shots. A link to a shot opens the sequence that owns it.

Set `SB_DOC.reviewNumbering` to `"playback"` in the editable metadata when the review should follow viewing order. Scene badges, links, part letters and the Prompts tab then follow the cards from scene 1. Each heading shows its episode shot numbers. A shared channel outro has its own link after the last scene. Production tools still use the original scene number in `data-production-scene` and the stable shot ID in `data-shot-id`. Keep these keys for takes, notes and media. Without this setting the page retains its production numbering.

To feature an edit of individually selected shot videos, save `SB_DOC.scenePlayback[sceneNo]` in scenes.js with the local `path`, its `sha256`, the ordered `shots` and their corresponding `sourceSha256` values. The scene can also show a `label` and `durationSeconds`. Export checks the file and each selection. After a shot changes, the scene falls back to its shot videos until the edit matches again.

Keep generation parts in the production disclosure and link back to the sequence’s shots. Keep the scene number and append the part letter, such as `3A` and `3B`. A shot-video board (`STORY.shotVideoVersion`) uses a separate call for each generated shot by default. Put the heading, video previews and tabs for settings, camera direction and audio inside one border. Show the selected final at its usual size on the left. Use its highest verified delivery. Until a final is available, show the latest playable take. The thumbnail strip on the right includes every recorded take for that part, newest first. Clicking either preview opens the same video dialog. Mark the final selection on its thumbnail. Show the actual playback width and height on the main preview, each thumbnail and the dialog. Include locally available H3 upscales in the strip when their receipts link them to a listed source. A historical whole-scene edit appears once in the first part's strip. For footage made outside the router, `SB_DOC.sceneTakeHistory` maps a scene or part key such as `"3-B"` to relative clip paths or records with `clip`, optional `label`, `createdAt`, `native` and original `shots`. Retain the shot IDs to keep archived takes on the correct card when a part boundary moves. A recorded completion or creation time takes precedence over the file modification time.

Keep the shot cards in their sequences, with links from the production notes. For legacy calls use the boundaries in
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
