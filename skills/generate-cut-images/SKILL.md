---
name: generate-cut-images
description: >
  Makes or corrects shot images with character sheets. Stops before video. Uses the character sheets, place and props to compose shot images and scene endpoints. Use when images are requested or the episode order reaches them.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["mcp__social-flow__image_access", "mcp__plugin_social-flow_social-flow__image_access", "mcp__social-flow__image_files", "mcp__plugin_social-flow_social-flow__image_files", "mcp__social-flow__image_batch", "mcp__plugin_social-flow_social-flow__image_batch", "mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check", "mcp__social-flow__flow_session", "mcp__plugin_social-flow_social-flow__flow_session", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage", "mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "WebSearch", "WebFetch", "mcp__social-flow__naver_search", "mcp__plugin_social-flow_social-flow__naver_search", "mcp__social-flow__serp_image_search", "mcp__plugin_social-flow_social-flow__serp_image_search", "mcp__social-flow__serp_web_search", "mcp__plugin_social-flow_social-flow__serp_web_search",
  "Read", "Write", "Edit", "Bash", "Agent", "AskUserQuestion", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__shot_image", "mcp__plugin_social-flow_social-flow__shot_image", "mcp__social-flow__character_proportion", "mcp__plugin_social-flow_social-flow__character_proportion", "mcp__social-flow__commerce_parity", "mcp__plugin_social-flow_social-flow__commerce_parity", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__image_catalog", "mcp__plugin_social-flow_social-flow__image_catalog", "mcp__social-flow__image_status", "mcp__plugin_social-flow_social-flow__image_status", "mcp__social-flow__astra_genai_jobs", "mcp__plugin_social-flow_social-flow__astra_genai_jobs", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow"]
---

# Generate Cut Images

Match the preview's field of view and crop marks. Its 36 mm horizontal gate
becomes 36 × 64 mm at 9:16. A virtual 50 mm lens gives the vertical view of
about 28 mm on a 36 mm tall sensor. Describe subject size and visible edges
before the lens number. Recheck depth on the actual format.

**Choose the route once.** Follow the user's choice for this job, then current channel
and repository instructions. Use the Google Flow steps only on the Flow route.
Use the Codex host steps only when the selected route is Codex. A reference handoff
does not itself authorize a route change. Stop on a provider or resolution mismatch.

**Choose the board version first.** On a new v2 board use shot moments and shot camera
work. Skip legacy scene or part fields, including scene-level H3 pacing. On an older board
without `shotVideoVersion`, use its saved scene workflow. A portable projection is a
planning aid. Render the required Blender preview before any production image request.


Before requesting a picture, [recover the last shared positions](../storyboard/references/spatial-continuity.md)
and compare each projected witness with the Blender preview and character inputs. Check the
intended instant against `moments[0].visible` or the selected guide's moment. On return open
the native image. Identify the first visible action before reading the planned consequence.
Check the side of each hand, who holds each prop, its current condition and the fixed background.
The contact, a pause short of contact and a completed handover need different pictures. Keep a
mismatch out of the selected opening. Preserve the rejected original and inspect the repaired
cut with its two neighbours. An optional full review report does not replace this check.


Before new fiction shot work, including a direct provider request, check the source episode’s [independent cut review](../storyboard/references/cut-review.md). Resolve outstanding cuts or merges on the board before spending. Reuse the existing review only for its current revision. Leave pending job recovery available.

**Google Flow prerequisite:** When generating or editing shot images in Google Flow (including Nano Banana openings via Ego Lite), bind the channel's Flow project and register every non-`voiceOnly` episode character first via `flow_session` (`sheets` → `sync {sheets: true}` → `character`) until `pendingCharacters` is empty, before generating any image or entering a prompt in Flow. For every visible character, use @ to select the registered Character in the bound project. Verify the entity ID against the registration and check that its material is active before generating. Stop if the editor cannot bind it. Names, voice assets and raw face images alone do not qualify. See [Google Flow with Ego Lite](../generate-cut-videos/SKILL.md#google-flow-with-ego-lite).

Use the [camera and furniture checks](../storyboard/references/screen-layout.md) for a shared set. Recompute screen order, depth, body direction and visible landmarks at every angle. Keep an overhead map in planning by default.

Read each [mark’s visible evidence and acting](../storyboard/references/screen-layout.md#direct-what-the-viewer-notices-at-each-mark) against the intended viewer response. Inspect the matching Blender PNG and the prompt together. Resolve `guide_subject_mismatch` by changing the subject list or staging. Correct `shot_expression_quoted` at the source when revising the board. Verify even a silent listener. Never borrow a later expression to fill an opening.

Finish and inspect the scene opener before dependent shots. Collect independent host requests in one `shot_image {path,action:"handoff",items:[{id:"s0002"},{id:"s0003"}]}`. Use one frame per ID. Plan only with `action:"plan"`. Neither action generates pictures or authorizes spending. Keep dependent guides for a later batch. After inspecting each output, send `action:"complete"` with `items:[{id,requestId,usedReferenceImages}]` and the same frame selector. Report the actual attached paths in order. Check every result even on an error. Keep successful adoptions and stale outputs. Recheck changed inputs and retry only unresolved items.

For independent Google Flow shots, collect the pending `shot_image` plans and run [parallel image batches](../_shared/image-routing.md#parallel-google-flow-images) by default. Use four editors unless the owner chooses fewer. Finish and review any required location anchor, edit source or earlier guide first. Inspect and adopt each result with its own request ID in board order.

In the Google Flow editor, keep the composition image first and select registered Characters for identity. Preserve the compiled direction when adapting attachment labels to the actual editor inputs. Verify the active character IDs, image order, prompt, model, aspect and resolution before submission. After download compare the original against the guide for crop, camera side, spacing, focus and hands. A visible grip point alone cannot verify a grasp.

For a full camera move, draw the shot’s `guideFrames` marked `cameraAnchor` using `shot_image.guideFrame` in viewing order. Inspect both endpoints and every authored waypoint. A waypoint shares the shot’s action and dialogue.


Before an implementer drafts a prompt or a planner composes one, check the current camera receipt with `scene_camera_review`. For one revised shot, follow the [single-shot review](../storyboard/references/cut-review.md#review-one-revised-shot). Follow the [camera review procedure](../review-camera/SKILL.md#before-authoring-prompts) for a missing, stale or unresolved review. Route every storyboard shot image, guide, endpoint and edit through `shot_image` so current viewer intent and a `ready` camera review are revalidated before issuing or reissuing a handoff (`image_execute` blocks pending handoffs if the review is later revoked or staled). For manual Ego Lite clicks, re-verify the current `ready` camera review immediately before pressing Generate, since the server governs handoff issuance and adoption rather than direct manual browser clicks.

When this request needs new image prompt text, dispatch a fresh episode implementer through the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). Pass the completed board, frame roles and selected shots. Read the saved drafts with `prompt_read` for the selected shots and frame roles. Omit the explicit `prompt` on the authorized `shot_image` call to use that draft. An implementation packet can cover the full requested batch.

Before starting a new story's image batch, read `storyboard_read.scenarioContinuity`.
For each consequential response, locate the shot where its actor sees or hears
the evidence. If either event has no picture or plays too late, correct the plan
before rendering that sequence. A single take can carry the evidence and response.

After a rewrite, inspect the current location and its shared Blender alternatives with [Compose Blender](../compose-blender/SKILL.md). Compare the opening, route and landing with the model before writing the image prompt. Resolve `legacy_site_required` and `stationary_travel` at the source. Keep the original shot ID across retakes and model overrides.

Before any shot image, including edits and guide frames, obtain the current [Blender staging sheet](../compose-blender/SKILL.md) (`clips:"none"`) for its scene or individual shot, and ensure every filmed zone has its real place panel (`location_manage match`). On `blender_previz_required`, bind the shots, render the staging sheet and resume; on `location_panel_missing` or `location_panel_omitted`, paint and register the real zone panel or switch to a model whose capacity holds both the composition PNG (Image 1) and the place panel (Image 2). For the staged shot, use the composition PNG returned by `shot_image`: it pins the same camera and grip
state as the preview. Keep the approved panels for identity, outfit, background and prop
appearance. After changing the staging, refresh the preview before comparing the cut.

Start each storyboard image or edit with `shot_image`. On `character_sheet_incomplete`, [ask whether to complete the sheet](../channel/references/character-panels.md#a-missing-panel) or continue, then follow the answer. A new picture takes the matching Blender composition PNG as Image 1 and the real place panel as Image 2. For a GPT edit of an existing picture, keep the verified edit target first and its current Blender guide second. Never substitute the opening for a missing camera waypoint. Use the ordered handoff even on a direct editor route. On the Google Flow route use Ego Lite after character registration. Verify the selected Nano Banana model, requested tier (default 2K for Nano Banana 3), aspect and actual references. For a confirmed limit follow the [API quote and consent steps](../_shared/image-routing.md#gemini-images). Save the downloaded original at the reserved path. Complete `shot_image` with `usedReferenceImages` in attachment order. A generic image plan or a manually linked file cannot establish this chain.

For portrait shots inspect both side edges on the actual image. Check that each protected figure keeps the five percent margin from the staged guide. If the picture moves a subject outside the crop, correct the image before signing the video Start.

For dialogue images, apply [dialogue coverage](../storyboard/references/dialogue-coverage.md).
In an over-the-shoulder shot, keep the speaking face readable beyond the silent listener. In a two-shot, stage one person speaking and the other reacting. Inspect the actual image, including portrait crops, before
handing it to video prompting. Correct the plan first if the intended coverage cannot fit.

Step 7 (item 6 of the tool order) in [the production order](../_shared/production-workflow.md) (user directive
2026-10-31): after every shot has its icon attributes and the props and backgrounds exist,
compose the shot pictures with `shot_image`. On gateway MiniMax H3 boards without `shotVideoVersion`, use the existing opening or compose it with `role:"scene_start"`, including silent cast as `bystanders`. H3 receives that picture as an untimed composition. An opening without bystanders can also use `role:"shot_reference"`. Attach `role:"shot_reference"` to each later card, including the last. A single-shot H3 scene uses its opening picture. A directed camera move can also use its marked waypoints and landing. Check the saved board version before applying any provider instructions. On generated shot-video calls use the shot opening and one-based `guideFrame` for each later state, including a landing. Skip the legacy scene endpoint instructions below even if the provider accepts endpoints. Keep the project’s approved image route for every guide. Outside Codex, readable signs and tickets use GPT Image 2. Check actual lettering at native scale. If the chosen route cannot deliver the text, report it before changing providers.

On a shot-video board (`STORY.shotVideoVersion`) a scene has no opening or ending picture. `shot_image` draws each generated shot's own start image (`role:"shot_reference"`, the default there) and a later composition of the same shot as one of its guide frames (`guideFrame`). `scene_start`, `scene_end` and an end frame of a generated shot are refused (`shot_video_owner`), and no picture is drawn of a scene that still has a generated shot without camera work (`shot_camera_required`).

On a shot-video board (`STORY.shotVideoVersion`) every generated shot has its own start image: `shot_image {id}`, with no words of the caller's when the shot states its opening state in English. A staged shot's picture is painted over its staged frame. The request (`staged-frame-prompt.js`) sends that frame as Image 1 and names each stand-in by its place in the frame, the pictures that give each person's face and body, the first instant from the shot's opening state, the scene's continuity and lighting, and the place picture. The staging decides the composition, so correct a wrong frame by rebinding the shot and not by adding words. Read the two reports the request returns before a batch: `staged_figure_unnamed` names a stand-in the card does not name, and `staged_cast_outside` a named person the frame shows neither as it opens nor as it closes. Someone who enters during the shot stands outside the staged opening frame and whole inside the closing one: the picture leaves them out, and the shot's own call still references them. A scene's wardrobe change reaches the picture through its `continuity` sentence and the wardrobe pictures on the prop sheets. Other boards and unstaged shots keep the request described below.

For a new story, read `storyboard_read.pictureCoverage` before the first image. Resolve missing or out-of-order picture beats with the storyboard author and continue the requested batch. Newly inserted cards need the usual cast, camera and action. For a saved board, apply a new plan only when its revision is in scope. Each start request carries that card’s English `pictureBeats[].opening`. Keep the decisive evidence inside the crop: the object, its holder, the sightline or the still-visible result that motivates this shot. Compare the source images in actual playback order after generation, with the scene text and captions hidden. At a change of time or place, check what viewers can carry across the cut. If recognizing the same object or exact camera position is the point of a match cut, register the prop reference and use the earlier inspected view as a camera-matched `shot_icons.backgroundPlate` when its geography still applies. Name the features to retain and the changed state in the new opening. Compare the actual fittings, landmark and side in both pictures. Inspect `sharedPictures` within a scene and `crossSceneSharedPictures` across scenes against the changed action on each card. A stale `imageFraming` entry with scope `picture_beat` means the saved opening depicts an earlier plan. Generate it from the current opening and inspect the result. Keep a deliberate match cut or hold when its shared state reads, and make a distinct picture when the reuse hides a change. Check the adjacent joins again after repair.

For a staged action scene, compose each new shot from the approved identities, wardrobe, location and recurring props. Draw the opening distance and screen sides, the changed pose at the main action, and the outgoing pose used by the next shot. When splitting multi-opponent combat per active attacker (such as on explicit Wan 3.0 / `wan` takes), give every camera setup its own separate reference image and carry front/back depth positions, exact outfits, already-downed figures on the floor, bystanders, screen axis, eyelines and prop state into the next setup's frame (and into both endpoint frames when using `first_last` on `wan_img2video`). For a dynamic action `start` image, already frame the intended low/close combat camera angle and proximity in Frame 0 (drop the horizon low and fill the vertical frame with the combatants rather than generating a distant, symmetrical eye-level wide shot with empty sky, which locks I2V camera travel). When the first contact (`change`) arrives within 0.7 seconds of shot start, draw the `start` image mid-swing (e.g., blade already 45° downward and front boot planting) rather than at the top of the wind-up so the video model does not spend the first second lifting the weapon. Explicitly place the defender's weapon clear of the upcoming parry zone (e.g., low at the hip or cocked back, never already raised across the chest) so the video model has real travel to animate an active block rather than letting the attacker strike a stationary guard. Use a distinct composition when the action, viewpoint or visible result changes. Attach each picture to the card it depicts. If the video model takes only an opening image, put both leads, their silhouettes and the landmark in that image. [Action direction](../storyboard/references/action-direction.md#stage-a-fictional-fight)

Only on legacy scene calls without `STORY.shotVideoVersion` that support temporal endpoints, use `role:"scene_start"` for the opening and `role:"scene_end"` when the scene needs an end frame. For transformation, destruction, or disintegration VFX (`first_last` / `endFrame`), derive the closing frame via inpainting/edit from the opening frame at the exact same focal length, horizon, and subject scale so interpolation avoids muddy mid-clip warping. For a separate HUD or text overlay use a `motion_html` slide. Where the story requires legible lettering on a physical prop, inspect the exact letters in the original. The opening covers the first card. Attach a composition to every other generated shot. A still-camera card uses its own source image. Older boards may keep their per-shot frame plans. Check `storyboard_read.readiness.shotImageGaps` and inspect all shot cards before delivery. Read [still generation](../produce/references/still-generation.md)
and [image routing](../_shared/image-routing.md).

Read `storyboard_read.sceneVideoTiming` before making images. A location change needs its own scene. For a reverse angle, use the same location identity and locate the opposite subject against actual landmarks. Translate the scene axis, staging and fixed landmarks into the English shot prompt. Resolve any reported duration excess with the author before rendering.

Before starting a multi-shot scene, use `storyboard_scene.directionDefaults` to record its space.
Put fixed seats, standing marks, actor facing, landmark placement and persistent prop relations
in `continuity`. Put the selected camera side and reciprocal eyelines in `axis`. Give each
card its own `shot_icons.view` crop, subject and viewpoint. Compare the cuts against these
positions before requesting images. A deliberate move across the axis needs a visible cue.
The tool feeds the scene notes and the location sheet's layout into the normal image request.

Finish and inspect the first image before making its same-location follow-up cards. It can be
the scene opening or the first card's own composition image. The follow-up request uses it to
carry seating, actor spacing and world landmarks. A reverse angle still starts from its own
directional view or camera-matched set. Keep the focus, opening action, cast in frame and
prop state of the current card. A tight opening may show only part of the space, so save the
wider layout in the scene and location plan. After a picture whose shot has its own `shot.light` or structured `shot.lighting`, open it and the next picture beside the one before: the light changes at its own moment and stays changed until the story returns it. When structured lighting is authored (`directionDefaults.lightingSpec` / `shot.lighting`), `shot_image` automatically drops flat style-preset studio lighting, decouples character-sheet grey studio lighting and location-panel baseline exposure, and scopes face/eye clauses to visible faces across start and guide frames (`guideFrames[].lightingPhase`). To change only the lighting and tonal contrast of a saved frame while preserving pose, camera framing, identities and wardrobe, use `shot_image {editExisting: true, relight: true}` (mutually exclusive with `reframe`, `sourceCrop`, `faceCharacter`, `fixProportion` and `fixOutfit`). On the Codex image route, the planner keeps the leading
images separate and arranges references beyond the fourth in a fifth image, with matching
row and column labels. Use the ordered handoff exactly as returned.

For each shot, read its story, characters, lines and icon attributes with `storyboard_read`
and apply [content-led opening views](../storyboard/references/shot-view.md). Before making
a new image, the board author sets `visual.camera.view` with `shot_icons`: subject, crop,
viewpoint and the content-specific reason, plus a real set target for body inserts. A missing
view on an older board warns and keeps its legacy behaviour; do not treat that as an authored
decision for new production. Keep the prompt consistent with this view rather than writing
a second camera direction in prose. For a built set, inspect its target and camera first;
a missing detail target is corrected from the opening blocking, never replaced with a face.
Check that `crop` names actual frame boundaries rather than repeating `subject` or an action.
Read the neighbouring ending/opening states before a batch: preserve anatomical hand,
prop ownership and screen sides, or describe the motivated change of axis. The starting
image must leave the planned action to happen. An action exchange is the exception: its
`change` card opens on the contact itself and its `reaction` card on the result, and
`shot_image` writes that phase into the prompt and returns `action_phase_check` with what
the picture must show. A background panel supplies appearance
and directional geography; its full room and all landmarks need not fit a tight crop.
The implementer writes the image draft in English: who is where, doing what, facing which way, with which
expression, at the moment the shot opens (for an end image, the closing moment
and what changed). The request adds the scene or shot lighting to a start picture, so
name light here only for what a later picture changes. Faces come from `shot_characters` `expression` (user directive
2026-11-16): the tool writes each character's state near the end of the prompt and warns
`expression_missing` for a face without one. Set it there from the scene's situation —
visible cues, not an emotion label — and do not contradict it in `prompt`. The
moment-before rule covers movement, not feeling: the opening face already shows the shot's
emotion. Someone who has just woken on a strange shore is not calm in the frame before
they speak, and comforting a stranger there is not a reason to smile. Name the place with `location` (an `SB_DOC.locations` id) and the props
seen in the frame with `props`; later calls keep them. Read the location's front/back
layout and the shot's `visual.camera.backgroundView` before calling. Set the opening
camera direction with `shot_icons.backgroundView` during icon authoring (or correct it
there before generation): `front` for the establishing direction, `back` for the opposite
side. `shot_image` selects the bound zone's `<zone>-front` or `<zone>-back`
panel. Legacy sheets use `panels.front` and `panels.back`. The default direction is front. Character facing, shot height and camera motion do not choose a background direction.
Without a built set, a missing back panel or a missing selected panel on a directional
sheet stops with `background_view_missing`; complete that view within existing authorization.
Only legacy front-only sheets may reuse `imageUrl` with a warning. Built sets use the
selected direction relative to their establishing camera; an opposing subject view reports
`background_view_conflict` before rendering. Correct the direction, view or blocking. Follow [asset sheets](../storyboard/references/asset-sheets.md). An end image keeps the start image's
place (`location` is refused) and records its own props in `frames.endProps`, so a prop that
appears only at the end goes in the end call. Each prop goes in through the prop ledger
([prop continuity](../storyboard/references/prop-continuity.md#production-and-review)):
hidden ones stay out, the picture matches its condition at that end of the shot, and its
description and state ride on its `Image N` line. Review `storyboard_read` at `level:"assets"`
before any image or editor work. Resolve missing sheets and links, including clothes and money.
Inspect three distinct real search images per prop, outfit and background before registration.
If neither plugin nor host search exists, ask once unless the user already opted out for the
episode. Follow [prop research](../storyboard/references/prop-research.md). Check each picture
against the observed details. Only `still_camera` and `generated_video` cuts
take images. The tool adds the size, angle, depth
and technique words, the episode style and an `Image N` line for every input, then runs
`image_plan` → `image_execute` with the saved model and the existing spending authorization.

Keep `size` and `view.crop` consistent: MS is waist up, MCU chest up, CU face and
shoulder tops, and FS head to toe. Explicit contradictions return `shot_framing_conflict`
before generation; correct the icons or the second framing instruction in `prompt`.
For an object or body detail with a character in the cast, set `view.subjectType` to
`object` or `detail` so person crop words do not compete with the intended subject.
Flexible-size models default to 864×1536 for 9:16 and 1536×864 for 16:9. A fixed-size
GPT model or a differently proportioned explicit `size` reports `image_aspect_mismatch`;
inspect the actual delivery crop before using that image as a video input.

One character's inputs are its face, headless front and headless back panels; two or more
characters take each face, then each front. When the saved model has no room, a group gives
up front panels from the last person and reports `body_panel_omitted`. The sheet's build is then
missing for that person, so choose a model that takes more references or send fewer props.
`stand_in_height_mismatch` means the guide itself stages someone over two percent off the sheet
height. Register the stand-in at the sheet height and stage the shot again before drawing.
`proportion_baseline_missing` names people without an approved picture of head and body
together. Raise it with the user once per episode, not on every shot, and register only what
they approve. When a character has registered an approved
face-and-body proportion baseline (`proportion-references.json`), `shot_image` also
attaches the framing-matched approved baseline reference and includes its measured ratios.
Otherwise the tool adds each character's head count from the sheet (`physical.proportions`, e.g. "7.5
heads tall") as a sentence wherever the crop shows the body, and warns `head_count_missing`
when the sheet has none: write it with `character_manage` rather than in `prompt`. After
generation (including direct Google Flow downloads and outfit previews), review visible
character proportions with `character_proportion action:"review"` — measuring full-body
`headHeightToBodyHeight` or comparable-viewpoint `headWidthToShoulderWidth` only where
clearly visible, and routing profile, occluded or uncertain poses to `manual_review`
(`resolve_manual`). Out-of-spec or unreviewed pictures cannot be promoted to video. Repair
an out-of-spec frame with `shot_image {editExisting:true, fixProportion:true}` (or
`character_proportion action:"plan_correction"` for outfit previews and external images)
so facial identity, outfit and shot composition stay intact while only head/body scale is
adjusted, then re-review the new version with `previousImageSha256`.

Clothing follows the selected video. When a clip is selected and later shots keep the same
clothes, register a frame of each visible person with `character_proportion
action:"approve_outfit_frame"`: the first call extracts it, you open it, and the second call
registers its SHA-256. `shot_image` then attaches it after the staging guide as the only source
of that person's clothing. The sheet gives the face and build, and the guide gives position and
framing. On `outfit_frame_missing`, approve a frame for the named person or state what they wear
in the prompt, because their sheet clothes can enter the picture. On `outfit_frame_stale`, approve
a frame from the clip selected now. After generation, open the picture beside the frame and give
one `outfitObservations` row for each part the frame shows, and one for `layers`. Look at every
other person for an added garment too, and record it as a `layers` mismatch even when that person
has no frame. Describe what is visible and never estimate body sizes.
Group distinct images in `character_proportion {action:"review",channelDir,episodeDir,items:[{imagePath,characters}]}`. Include all visible characters and measurements together for each image. For explicit manual decisions use `action:"resolve_manual"` with `{imagePath,imageSha256,decision,reviewer,rationale}` per image. Recheck a changed image before resolving it. Keep successful reviews and use `check_gate.shotIds` for the set.

Then compare height and build with the guide: read `bodyChecks` from `composition_check` and
follow [body size and build](../review-composition/SKILL.md#body-size-and-build).

Correct drift with `shot_image {editExisting:true, fixOutfit:true}`. It changes the parts the
review found different and keeps the other people, the pose and the framing.

For a picture made directly in Google Flow, `character_proportion action:"outfit_frames"` lists
what to attach for each person and why. Read the attachments back in the editor and pass them as
`attachments` in the review. An import without that list, or without the outfit frame, waits for a
person's comparison.

For a confirmed commercial product, run `commerce_parity {action:"prepare", target:"still"}` on every submitted still of a declared read. Open the crop and transcribe visible lettering before opening the comparison. Record every invariant with `action:"review"`. An attached product picture does not prove a match. On `fail`, pass the returned `editPrompt` to `shot_image {editExisting:true}` and review the new file.

The saved spatial frame, matching location view or built set supplies the composition reference.
Use a [reviewed whole site](../storyboard/references/whole-location-sets.md) even for a single picture shot.
Check the pinned zone and its own panels. On a set the shot's composition guide is Image 1 and the real place picture Image 2. After the
picture is recorded, open its overlay (`visual.locationFrame.check.overlay`): each guide
figure is outlined in its colour over the picture, so check each person against their outline there; the score
reads the room's layout only. `composition_off_guide` means the camera or the room moved; remake the picture within
the existing authorization when the overlay confirms it. Before generating, `guide_cast_outside` names a person the
shot shows whom the guide camera leaves out: fix the blocking or the view first.
A model that takes fewer pictures than the frame composes refuses
(`image_references_unsupported`): report it and ask which model to use — gpt-image takes up
to 16, astra-genai-native and an MLX Qwen-Image-2.1 pack up to 10, MLX FLUX.2 klein and
Mage-Flow Edit up to 4; never switch silently. GPT Image takes one format per request, so a
mixed PNG/JPEG set goes up as PNG copies in `storyboard/images/inputs/`. A host selection
returns the inputs, save path and `requestId` without replacing the active frame. Generate
with the selected host tool. Only on the Codex route, pass the ordered inputs to `referenced_image_paths`, including any packed reference sheet. Save the exact requested file, inspect it, then call
`shot_image {path, id, frame, action:"complete", requestId, usedReferenceImages}`. Copy the paths from the actual host call in order. If they differ from the handoff, regenerate with the required inputs.
Completion decodes the output and verifies that the saved request still matches its inputs;
it does not generate or charge again. If the request is stale, retain the candidate file
and plan from the current shot. A failed or unfinished generation keeps the old frames.

Each completed generation writes a new versioned file under `storyboard/images/` and records
`visual.frames.start` and `visual.bg` (or `frames.end`), `visual.references`, `locationId`
and `props`. A new start image takes the shot's end image off the shot with a warning,
because the end was edited from the old start; make the end image again. Look at every
image you make before moving on, each face against the scene's situation as well as the
crop: a smile in a scene of alarm is a wrong image. Regenerate a wrong one with a
better view/blocking/prompt within the attempt and spending limits. Check the visible subject,
crop, profile/three-quarter/rear side, camera height and action against the saved view;
face-reference inputs do not justify a visible face in a hand-only insert. Text in an image follows the GPT
Image 2 rule. Stop before the video prompt; review-cut-images runs only when the user asks.

`storyboard_read.imageFraming` reports whether a start image's recorded inputs are
`current`, `stale` or `unknown`, separately from file availability. Current is not a visual pass. Inspect the actual file at
delivery aspect: FS must retain both feet, MS its waist boundary, MCU its chest boundary,
and CU the intended face/shoulder crop; object/detail shots must retain their named evidence.
Compare the result with the opening action as well as the label. Correct the earliest
wrong input and regenerate within existing authorization; never mark unviewed pixels as
verified. An edit inherits its source's framing status and cannot turn stale source
evidence into current evidence. Use normal generation when changed shot inputs need
new references, blocking or a different place.

Inspect the exact returned version, not an older preview or contact-sheet thumbnail.
Check hand/prop continuity against its neighbours as well as the single-frame composition.
In a requested review, record the inspected path and file hash with the finding so later
replacement cannot inherit a review of different pixels. File existence, input freshness
and visual judgment are separate evidence; none stands in for the other two.

When the saved shot is correct but the model drew the wrong crop, use
`shot_image {editExisting:true, reframe:true, frame:"start", ...}`. This uses the
generated image as the sole reference and recompiles the saved size, crop and viewpoint
at the current delivery aspect.
Describe the opening action and the observed correction in `prompt`: for example,
"Zoom in until the bottom edge cuts through mid-chest; leave a narrow margin above
the hair. Eyes look slightly camera-left, brows drawn together, lips pressed shut." Do not change the
icons to excuse a wider generated image. For a CU, inspect whether the crown and
shoulder tops meet the authored boundaries; retaining a whole chest is not a CU.
Preserve visible identity and clothing while correcting expression copied from a
reference sheet. Inspect the new file again and repeat within existing authorization.
Keep each failed version and its observation; a delivered image is not verified by
its label, request receipt or `imageFraming.current` alone.

If a text-only reframe keeps the wrong body extent, inspect that new image and pass
`sourceCrop:{x,y,width,height}` with `reframe:true`. Coordinates are pixels in the
saved source, not in a scaled preview. Choose the rectangle from visible anatomical
boundaries, keep it inside the source and match the output aspect. The tool prepares
a separate cropped reference with a source hash and rectangle receipt, then calls
the saved image model to generate the final image. The crop itself is not delivered
as generated output. In this call, describe the opening action/expression in `prompt`
without asking for another zoom. Inspect the model's output again: it can still
widen the crop or alter identity. If the needed view lies outside the source, use
normal generation or a text-only reframe; never cut away required feet or hands to
fit a rectangle. Do not guess coordinates without viewing the actual source.

## Targeted revisions

For a new Codex image on a version 2 shot, draw the guides in order. Each later
guide uses the current opening and the preceding guide when they are distinct.
For a match across a cut, pass `matchShot` with the earlier shot ID whose last
picture shows the same cast and wardrobe. Check those pictures before reuse.
The current guide controls the pose, framing and who appears.

For a saved guide, pass its one-based `guideFrame`, `editExisting:true`, a specific
English change in `prompt` and optional `preserve`. Omit frame and role. Keep the
same guide index on completion. The staged guide goes first when present, followed
by the saved picture for that exact row. Do not combine with reframe, a crop, a
face panel or proportion correction. If the guide has no picture, compose it first.
Check the neighbouring pictures again for contact, focus, position and prop scale.

For a correction to an existing start or end frame, call `shot_image` with `editExisting:true`.
Write only the requested change in `prompt`; use `preserve` for explicit invariants.
For facial identity or character likeness corrections, also pass `faceCharacter` with the visible character ID. The model receives the saved frame first and the registered face panel second. Keep the frame’s wardrobe and composition. For a new shot, compose with the cast panels even when the previous shot supplies continuity. For other targeted edits the saved frame is the sole image input. Its dimensions are reused unless `size` is
specified, and the output is a new version. Omit `location` and `props`; update their
storyboard metadata first if the revision changes them. A start revision still makes
its old end image stale. A plain edit does not reassemble the scene; `reframe:true`
explicitly reapplies the saved opening composition and is only for a start image.

Use fitting panels for the character's build and proportions. Dress the character in
the scene's wardrobe or the usual `physical.outfit`. For example, a chef drawn in
a fitted T-shirt and shorts on the sheet can wear a chef's coat in the kitchen.
A body panel registered without a `wardrobe` entry, or with `wardrobe:"character"`,
carries its costume too ([panel registration](../channel/references/character-panels.md)),
and `shot_image` asks the model to match that costume unless the scene changes the outfit.
When the scene's wardrobe differs, write it in `prompt`; a picture of the garment can go
in as a prop.
Keep confirmed identity attributes in their original language when no faithful English
translation is available. Do not delete clothing because its description mentions a
head, hood or other body part. Describe the intended crop separately. Known Qwen edit
routes use concise character reference roles instead of repeating the sheet's appearance.
Scene lighting is authored per shot; the compiler does not add uniform brightness.

Read `visual.guideFrames` and `storyboard_read.guideCoverage` in order. On a [version 2 board](../storyboard/references/scenes-schema.md#continuous-shots), draw one opening per camera run. A continuing speaker, a reply, a change of pose or a landing can stay in the same shot. Draw each required change and result as a separate guide. Check the same face, costume, silhouette and scale throughout. If someone already holds an important prop, show the object and grip in the opening with the face whenever framing permits. Inspect neighboring pictures for disappearing objects and late entrances. Use `shot_image.guideFrame` with the one-based index to adopt each later picture. Keep times, numbers and instructions off the images. Check the actual files in `video_plan.requiredPictures`. Older boards retain their planned openings.
