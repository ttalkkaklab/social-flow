# Google Flow for recurring casts and shot references

16 December 2026 · Desktop web · Research only

Use one private Flow project per channel and rights boundary. Reuse named images across episodes in that project. Make a Flow Character for a recurring look when the approved portrait and wardrobe fit the character slots. Keep the local sheet, board and selected voice authoritative. The proposed sync goes from Social Flow to Google Flow. A separate import would bring a selected video take back.

**Two independent decisions limit production.** Flow's voice selector offers built-in voices with performance instructions. We found no supported way to import a pinned WAV as that voice. Also, this installation requires video generation on the remote GenAI gateway. A browser submission to Flow would require an explicit route change. A Flow project page cannot provide a gateway receipt. No media was uploaded or generated in this study.

## What the desktop editor actually offered

We used Ego Lite 2.2.1 in an existing project at [Google Flow](https://flow.google.com/). The old Labs entry redirected there. The following observations cover one signed-in Korean desktop session. The [project guide](https://support.google.com/flow/answer/16935308?hl=en) and [video guide](https://support.google.com/flow/answer/16353334?hl=en) describe the steps after file selection.

| Surface | Observed | Implication |
| --- | --- | --- |
| Project media menu → Upload | The file picker accepted multiple files. Its extension list contained PNG, JPG, JPEG, WebP, GIF, HEIF, HEIC, MP4, M4V, MOV, 3GP and AVI. | Ego Lite intercepted the chooser. No files were supplied. Treat this as a picker filter, not proof of successful ingestion. |
| Characters → New character | Upload opened a single-image chooser. Add from project offered Images and Uploads. The form also offered Format and an image model. | Prefer existing originals. Do not invoke Flow image generation to fill missing slots. |
| Standard composer | Typing `@` opened the project and asset chooser. Two existing video tiles had identical names. | Validate project, media type and selected attachment. A unique text match or an echoed mention alone is weak evidence. |
| Settings → Video | Ingredients and Frames were separate options. Omni 1.2 Flash and Veo 3.1 Lite were listed. Landscape and portrait were available. | Inspect selection state after attaching media. The default here was an image model with two outputs. Omni at 360p, eight seconds, two outputs displayed 16 credits. |
| Ingredients → Voices | Preset voices, preview, sample dialogue and performance text. No audio upload option was visible. | Keep pinned voices local. [Custom voices](https://support.google.com/flow/answer/16353334?hl=en) start with a Flow preset. The [Omni model demo](https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/) does not establish a WAV import feature in Flow. |
| Frames | Start, swap and End controls. The start picker offered images and uploads. | Voice references require Ingredients. A starting composition supplied as an ingredient is a guide. It does not occupy the Start slot. |
| Project settings | Return silent videos and Clear prompt on submit were separate switches. | Check sound and residual attachments each time. Hover sound only affects preview. |

We restored the original composer mode, left the prompt empty and exited the blank character form. We did not test saving a character, selecting multiple voices, generating, downloading or reopening a saved binding. The existing `gemini-omni` adapter uses a [different API](../2026-12-13-gemini-media/README.md). We found no documented public interface for writing the same Flow projects and character records in the sources reviewed. Do not transfer API limits, credentials, job IDs or prices to the browser.

## Map the local sheets

| Local authority | Proposed Flow item | Selection rule |
| --- | --- | --- |
| Channel `assets/characters/<id>/identity.md`, `panels.json`, episode `storyboard/cast.json` and selected originals | Character or named portrait image | Check the exact face first. The [Academy character guide](https://flow.google.com/academy/lessons/consistent-characters-and-products) recommends a square portrait and one landscape body image showing front, three-quarter and back in the same outfit. Help permits one or two images. Separate headless front and back panels do not constitute this triptych. Keep them available as distinct references. A combined local sheet needs visual inspection. |
| Selected audition and the episode voice resolution | Local voice ID, sample digest, language and delivery. Optional separate Flow voice mapping only with explicit recasting permission. | Resolve the selection using [the voice resolver](../../../skills/_shared/scene-voice.js). Validate settings and bytes. Keep the original pin even if a Flow preset is auditioned. Never replace it on a match by name. A voice-only role supplies no face. |
| Shared location panel registry, `SB_DOC.locations`, shot location, camera, set revision and lighting | Named images for each direction and state | Use one view matching the actual axis. Keep Blender composition separate from surface appearance. Review previous episode links. A still with people is a continuity reference and can introduce unwanted people when used as a clean set. |
| `SB_DOC.props`, shot `visual.props`, `propUsage`, linked shot IDs and selected images | Named product, wardrobe or object images | Keep identity, instance, owner, side and state. A linked shot is a candidate. Only include the object in the prompt if the shot shows or changes it. Never upload research photos, proofs of rights or private documents as a side effect. |
| Shot `referenceImage`, ordered `visual.guideFrames` and older `visual.frames` | Shot-specific start, end or composition reference | Resolve paths from the board. Use registered files, even when their filenames differ from the shot ID. A shot's first image may already depict an action in progress. Compare it with the opening state before describing motion. |

The [Academy guide to uploaded images](https://flow.google.com/academy/lessons/using-your-own-images) explains how to assign a distinct role to each reference. Set short, unique names via the tile's Rename action. Use collections for recurring cast, locations and props, plus one per episode for shots and takes. Select a character via its own entry. Keep different wardrobes or ages separate where an edit would change future shots. A project selector exists in the picker. Cross-project portability was not tested.

### Make a second sync predictable

Store a local, ignored mapping for each account, channel root and Flow project. Include the asset type, local ID, view or look, selected path, SHA-256, display alias, any durable UI locator, last verified state and relevant consent. Store voice and picture revisions separately. Never record cookies or signed download URLs.

1. Resolve only the episode cast and the shots in scope. Reject missing source bytes, unapproved substitutions, ambiguous owners and unlicensed external transfers. Preserve legacy snapshots and original files.
2. Compare the local selection to the mapping. For unchanged bytes confirm the entry still resolves in this project. For changed bytes create a new revision. Two roles can point to the same uploaded file while retaining separate ownership in the prompt.
3. After an authorized upload, check the preview and type, rename, reopen and select the item again. Record that evidence. A local hash identifies the source. It does not prove Google preserved the original binary.
4. Treat remote renames, duplicate candidates, missing tiles and deleted files as conflicts. Reconcile them before retrying. Never prune, share, publish or write remote edits back during sync.

## Plan one continuous shot

Read [shot routing](../../../skills/_shared/video-routing.md), the [Academy video lesson](https://flow.google.com/academy/lessons/bringing-images-to-life) and [multi-shot lesson](https://flow.google.com/academy/lessons/extending-your-shots). Preserve the saved board version. Keep an uninterrupted shot on version 2 together, with its ordered action and turns. Retain older scene or part grouping. H3 pairing is specific to that route.

| Requirement | Mode and prompt |
| --- | --- |
| Exact opening, silent action or insert | Frames → Start. Add End only for an authored endpoint. Give the camera action, change and final state. Avoid introducing an off-frame face or a duplicate prop. |
| New composition with recurring identities | Omni → Ingredients. Attach the approved opening as a composition guide when required. Name each visible lead, matching environment and story-critical item. Assign left, center and right and state what must stay fixed. |
| A Flow voice on a speaking shot | Omni → Ingredients only, contingent on explicit voice choice. Pair the speaker with the visible or off-screen cue and quote each line exactly once. Treat multiple independent voice bindings as unverified. |
| Required pinned sample, simultaneous hard start and voice reference, or unrepresentable ordered guides | Report the unmet requirements. Keep the current production route. Do not drop guides, substitute voices, shorten lines or split a continuous take silently. |
| Dance or movement reference | The Academy attaches a video through the Videos picker and describes it as “this video.” Check the duration the picker selects. Do not try to add or replace speech in uploaded footage. Keep music on the existing ACE Music route. |

Use English directions, original-language quoted lines, one speaker per turn, clear listeners, and named sound sources. Thoughts and narration leave visible lips still. Keep all speech in the video soundtrack and set separate episode speech to `none`. Revised dialogue needs a new native take. Existing dialogue, owner decisions and clip selections stay intact. [Google DeepMind's prompt guide](https://deepmind.google/models/gemini-omni/prompt-guide/) covers camera paths and landings.

**Example with a prepared start.** Attach the selected opening to Start. No separate voice or character reference is needed for this composition test.

> Hold the tight insert. The gloved hand already grips the case. The thumb lifts the latch once. Stop as the lid opens a finger's width. Keep the same brass catch and the hand in frame. One soft click, quiet room tone. No speech, music, text or cuts.

**Example with Ingredients.** Resolve each mention with the picker. The names below illustrate bindings. A pasted string cannot verify them.

> Use @Opening as the composition guide and @LobbyEast only for the background. In a fixed medium two-shot, @Mina on the left slides @BlueCase toward @Jun on the right. Keep its brass latch closed. Jun looks down without speaking. End with the case between them. A soft scrape against wood. No dialogue, music or captions.

## Browser execution boundaries for a future opt-in route

Use the installed `ego-browser skill` guide. Keep one task space. Verify the intended Google account and project in the UI. A publishing account for another service does not establish a Flow account. Hand login, human checks and consent back to the user. Respect [service terms](https://policies.google.com/terms), [feature restrictions](https://support.google.com/flow/answer/16353544?hl=en) and [data controls](https://support.google.com/flow/answer/17025472?hl=en). No private web endpoints or session replay.

1. Make a local preview without calling a provider. Use [the video registry](../../../server/src/video-registry.ts), [scene inputs](../../../server/src/scene-video.ts) and [voice rules](../../../server/src/video-voice.ts) as integration points. A live plan on some existing routes can upload media. Keep dry inspection separate. Require a distinct Flow route and origin on any future receipt.
2. Use fresh semantic snapshots. Arm `waitForFileChooser` before Upload. In a permitted transfer use `setFiles` with absolute paths. For a mention, type `@`, inspect the project and media type, choose the exact item and check the resulting attachment. Assemble prose around the attachments. Keep the Flow Agent off for a fixed prompt. Inspect the final references and settings before the paid action.
3. Require one output by default. Recheck the live total and any suggested model switch. Bind authorization and budget to the model, mode, project, duration, resolution, output count, referents, voice choice and final text. Record the pre-click gallery and pending attempt before clicking once. A click only confirms dispatch. Reconcile an unknown result with the project and credit activity before another attempt.
4. Track the matching result through pending, ready or error. If ambiguous, keep it unresolved. Arm the download event before selecting the file, then save the file in the same Ego Lite script. Check duration, dimensions, video, expected audio, opening and ending, hands, objects, speaker assignment, exact dialogue, subtitles and watermark. Store a new take with its source, hash and review status. Never overwrite the selected take or claim review from a completed download.

[Models](https://support.google.com/flow/answer/16352836?hl=en) and [credits](https://support.google.com/flow/answer/16526234?hl=en) vary. At inspection, Omni supported both orientations and 3–10 seconds, up to 15 on eligible paid plans. Veo Lite listed 4/6/8 seconds for Frames and 8 for Ingredients. The three-image limit listed for Extend does not establish a general Ingredients limit. [Getting started](https://support.google.com/flow/answer/16353333?hl=en) describes automatic visible marks in South Korea outside the Ultra 20x exception. Check actual output eligibility before production. Preserve SynthID.

First test a silent object insert with no recurring faces, then an unchanged second sync, a single wardrobe revision, a reverse angle and a silent two-person handoff. Separately test an explicitly allowed Flow voice, a silent listener, an off-screen turn and an inner thought. Verify wrong-project detection, duplicate names, unsupported bindings, interrupted submissions and duplicate downloads before unattended use. No generation results were measured here.
