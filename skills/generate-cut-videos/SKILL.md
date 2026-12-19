---
name: generate-cut-videos
description: >
  Generates video for each shot or saved scene. Stops before assembly. Use when videos are requested or the episode order reaches them.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["mcp__social-flow__flow_session", "mcp__plugin_social-flow_social-flow__flow_session", "mcp__social-flow__flow_prepare", "mcp__plugin_social-flow_social-flow__flow_prepare", "mcp__social-flow__video_group_preview", "mcp__plugin_social-flow_social-flow__video_group_preview", "mcp__social-flow__video_group_apply", "mcp__plugin_social-flow_social-flow__video_group_apply", "mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "mcp__social-flow__prompt_read", "mcp__plugin_social-flow_social-flow__prompt_read", "mcp__social-flow__prompt_write", "mcp__plugin_social-flow_social-flow__prompt_write", "Read", "Write", "Edit", "Bash", "Agent", "AskUserQuestion", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__storyboard_scene", "mcp__plugin_social-flow_social-flow__storyboard_scene", "mcp__social-flow__shot_prompt", "mcp__plugin_social-flow_social-flow__shot_prompt", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__modelark_portrait_register", "mcp__plugin_social-flow_social-flow__modelark_portrait_register", "mcp__social-flow__video_catalog", "mcp__plugin_social-flow_social-flow__video_catalog", "mcp__social-flow__video_plan", "mcp__plugin_social-flow_social-flow__video_plan", "mcp__social-flow__video_approve", "mcp__plugin_social-flow_social-flow__video_approve", "mcp__social-flow__video_execute", "mcp__plugin_social-flow_social-flow__video_execute", "mcp__social-flow__video_status", "mcp__plugin_social-flow_social-flow__video_status", "mcp__social-flow__astra_genai_jobs", "mcp__plugin_social-flow_social-flow__astra_genai_jobs", "mcp__social-flow__speech_manage", "mcp__plugin_social-flow_social-flow__speech_manage", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow"]
---

# Generate Cut Videos

For every channel and video model, [preserve the requested action](../storyboard/references/action-direction.md#preserve-the-requested-action). Keep previz local by default.

On [paced boards](../storyboard/references/story-pacing.md) compare the compiled plan and selected take to the performed cue. Preserve the order of hearing, action and reaction. Report a missing cue, an early reveal or a changed speaker at the affected shot. Keep editorial clocks outside prompt text.

Before submitting, resolve `shot_merge_candidate` and review `shot_continuity_review`, `moment_read_review` and `pacing_compression` in the actual performance. A cycle target is an estimate. Do not shorten a take or speed it up to hit that target. For a continuous exchange at one location up to 14 seconds use a shared view and a single prompt by default. Honor shorter provider limits. Preserve both participants in the opening when the reaction depends on who caused the change.

Review the native take at 1× without the synopsis. Locate the first legible evidence, each change, and the reaction in the retained frames. Listen for the complete line and its pauses. Verify the actual edit against the protected windows, including after any rate change. Keep the original and report any missing cue. Never claim a timed check establishes viewer understanding.

## Google Flow with Ego Lite

**Mandatory first step — register characters before any Flow work.** Before generating any image (including Nano Banana openings), uploading shot assets (`sync`), drafting, generating video, running a batch, or prompting directly in Google Flow, register every non-`voiceOnly` character in the episode cast inside the bound Flow project first. Follow the exact order: `bind`/`create` → `sheets` (`pendingCharacters`) → `sync {sheets: true}` for each character's `face` (and current `flow-turnaround.png` when present) → `character` for every pending cast member → confirm `pendingCharacters` is empty before any shot work. This applies across the whole episode cast, even on characterless shots or Frames / `openingContains` / `storyImages` modes. `flow_session` refuses shot `sync`, `draft`, `generate` and `batch` while any required character is unregistered, and the live driver checks that every registered character tile is present in the project before drafting or clicking Generate.

For Google Flow action, [read the performance plan](../storyboard/references/action-direction.md#write-the-performance-before-the-prompt) before drafting. A Start-only request uses Frames with the single approved opening, no End and no motion clip. Inspect `diff.items` and `diff.prompt`. Confirm that each cause, response and consequence appears once in order without per-action timestamps (`action_cue_timed`). Resolve `action_timeline_conflict` or `action_repeated` by editing the draft. Reflect action speed in the total generation duration (`seconds` / `h3Pacing.seconds` / `duration`). Keep the single timeline through submission.

For physical interaction, follow the [motion and camera checks](../storyboard/references/action-direction.md#motion-references-and-playback). Hold submission until the other participant has an observable response before contact or an intentional reason for stillness. Resolve `action_camera_review` against the actual staging.

For a Start-only request use `mode: "frames"` and `noPreviz: true`. When the opening already shows the cast, verify the matching sheet digests before listing them in `openingContains`. Confirm that `diff.items` contains exactly one image. For a separately approved final composition, Frames can also use an `endFrame` digest.

When the user approves several finished stills as composition guides, use Ingredients with `noPreviz: true` and `storyImages` listing the exact opening and production picture digests in order. Bind each to its moment. Check every numbered reference against the editor. Repeated poses can look like a hold. Check that the references show distinct changes.

Keep the same mode and ordered inputs through diff, sync and draft. Remove the motion path by default. Keep pose guides for local review only. Verify the resolved prompt and attachments contain no proxy references.

Only for a signed exception with matching `motionApproval`, put one storyboard-relative path in the shot's `videoDirection.motionReferencePaths`. Use Ingredients. Review the pose stills locally in `diff.localGuides`. The clip supplies those poses. Keep at most five distinct images with the clip so the result history can verify them all. Check reference numbers in the final prompt. Include the MP4 digest in `sync.images` along with the picture digests. Supply a silent H.264 MP4 matching the entire requested length. Flow can lock the output duration to the video and hide its model picker. Verify the model before attaching, then verify the attached clip, source duration, resolution, quote and final text. A standalone voice pin stays local. Avoid sending unrelated sounds or extra footage. Never submit a changed quote or replace missing motion with a still silently.

For an explicit Flow request, use `flow_prepare` with `action: "inspect"`, the absolute episode, scene number and saved part or shot ID. Omit the filters to inspect all units. Report blocked shots with the affected role, line or timing, plus `requiredCharacters` that must be registered first. Keep pinned WAV files local. Flow presets cannot carry a sheet's selected sample. Never substitute a voice, drop a turn or dub a line. Require native sound and speech engine `none`.

Before new work, check the saved viewer intent and direction for each generated shot. Resolve `viewer_intent_required` in the storyboard. Compare the final `flow_session` diff with the shot size, angle, movement, landing, focus, expression and each numbered line's delivery. Keep the compiled camera and performance instructions intact. Refresh the quote after any change.

Use `flow_session` for the steps below. The [editor driver](references/flow-live.mjs) targets the Korean desktop UI. The [Ego Lite fixture](references/flow-editor.mjs) rehearses controls offline. Keep the configured gateway route unless the user explicitly authorizes direct Flow for this scope. A local preview alone never authorizes upload or generation.

Before any Google Flow generation, including direct editor work, register every non-`voiceOnly` character in the episode cast plus every background view and prop used in the shot in the bound project. Check the shot against the board and the actual opening image. Reuse matching assets. Verify the named character and its assigned Flow voice for returning speakers, including off-camera lines. Keep local voice samples private. Check `sheets.pendingCharacters` and `diff.registrations`, sync missing sheet images with `sync {sheets: true}`, and register each missing named character with `character`. Repeat `sheets` and `diff` before any shot sync, Flow image generation or drafting. Frames and story images change which images are attached, never which assets must be registered. If anything is missing, report its owner and slot before spending credits.

1. Read the current Ego Lite guide. Choose the requested profile at space creation. Use one dedicated agent-owned space and its only page `p1`. Give the tool the numeric `spaceId` for each browser step. Stop for sign-in or human verification under the guide. Never switch browsers.
2. Under the user's project authorization, open the private project and `bind` it, or `create` one from the project list. Both require the exact `profileId`, `name` and `confirmProject: true`. Read `status` to resume and check `pendingCharacters`. Open the saved project on the same profile.
3. **Register every non-`voiceOnly` episode character first.** Call `sheets` and inspect `requiredCharacters` and `pendingCharacters`. For two-image registration, review one face and one side-by-side front and rear sheet (`flow-turnaround.png`) per character following the [channel sheet rules](../channel/SKILL.md). Sync each required character's `face` (and current `turnaround` when present) using `sync` with `sheets: true`, then call `character` with the sheet manifest, `rights: true`, `owner`, unique `name`, `face`, and optional `turnaround`. Repeat `sheets` until `pendingCharacters` is empty. Reuse a matching single portrait when adding the body. Stop on a stale or missing requested sheet. Check `balance` in the bound project and use existing credits only.
4. For a user-requested Nano Banana opening in Flow, only start after step 3 (`pendingCharacters` is empty). Prepare each shot image before video. In the standard editor verify the image model, aspect, output count and credit quote. Reference the registered characters and keep the selected face and location separate from the composition guide. Inspect the original download and bind its bytes to the shot opening. With Frames, list only the exact hashes of the face, outfit, background and prop images already represented in that reviewed start under `openingContains`. Never remove an authored intermediate guide.
5. Run `diff` for the shot. Use `mode: "frames"` for Start and optional End. Ingredients uses the opening as a composition guide and needs explicit agreement. Set aspect, seconds and resolution. Show the exact images, prompt and destination. Sync any missing background or prop sheets with `sheets: true`, then use `sync` with approved shot `images` SHA-256 values, `rights: true` and the matching manifest (repeating the scope and settings from `diff`). Shot `sync` refuses while any episode character is unregistered. Never upload all sheets by default.
6. When the user accepts native speech with an approximate voice, listen to the pinned sample. Supply `voiceDirections` with one `speaker`, local `sampleSha256` and short performance `direction` per speaker. Repeat these fields in every call carrying the shot settings. Keep the exact ordered script, delivery and sound source. Do not upload an audition inside a video. If the production needs a pinned voice match, report that limit and hold the shot.
7. Recheck `diff`. Resolve every blocker. Use `draft` with the same scope, settings, manifest, rights, a fresh `flow-` request ID and, for Ingredients, `compositionGuide: true`. Inspect the attachments and total quote. Use `resumeDraft` only for an unchanged editor. Leave unrelated drafts alone.
8. With explicit direct-route and charge authorization, call `generate` once with the same request ID, approved plan ID, `confirmDirect`, `confirmCharge`, `maxCredits` and channel-wide `maxTotalCredits`. Check `status` and `observe` after interruption. Never resubmit an ambiguous request. `stop` blocks future actions locally. It cannot cancel a remote render.
9. For a preapproved list, `batch` combines sync, draft, generation, observation and original download. Supply the exact entries and limits from the [workflow](../../docs/blueprints/006-google-flow-video/implementation.md). Reuse the same request IDs after a pause. A failed tile or uncertain request stops the list. Resolve it before starting any other shot.
10. Review the candidate. Call `download` with the observed `resultId`. Report the Flow origin and quoted credits separately from gateway receipts. Check the original video and audio. Only after a producer chooses a take, use `video_status` with `action: "select_take"`, the request ID, `planId: output.selectionPlanId` and `mediaSha256: output.sha256`. Verify storyboard playback. Finish the Ego Lite space under the guide. End the Flow path here.

## Configured video route

For a reveal, follow the [camera and furniture checks](../storyboard/references/screen-layout.md). Verify each intermediate group as well as the final positions. Keep the camera move and any walking distinct in the ordered states.

Read `storyboard_read` at `level:"scenes"` and select the scenes directed as `generated_video`. A `motion_html` scene uses its authored graphic beats in the slide builder. Preserve supplied recordings and the existing outro on their own playback routes.


Before an implementer drafts a prompt or a planner composes one, check the scene’s current receipt with `scene_camera_review`. Follow the [camera review procedure](../review-camera/SKILL.md#before-authoring-prompts) for a missing, stale or unresolved review.

Dispatch a fresh episode implementer for new or revised video prompts using the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). Pass only the completed board, selected scope, actual reference inputs and saved model constraints. Compare the planned prompt’s camera cues and landings with the matching `sceneNo` and `part` in `prompt_read.videoCameraPlans`. Use `sceneCameraRanges` to locate those shots in the scene. Read the resulting prompt in the plan before approval. A previously approved, unchanged plan can resume directly with its original request ID.

Keep scene tests and alternate takes in the original episode. When a test needs its own board, place the production copy under the episode's `.work/` directory. On a version 2 board keep the original shot direction, action and closing state. Preserve the order of the moments, picture roles, speakers, acting cues and words. A take can use its own picture files and prompt. Refresh a copy after a story change. Copies share the original shot's attempt count. If the user selects a take from that copy, copy the selected media into the original episode's `storyboard/video/` or `output/` and link the board to that file so the HTTP reviewer can play it. For a pre-existing sibling copy whose media paths are in use, write the original episode folder name on one line in the copy's `.work/review-parent`. This preserves links to its takes when the library refreshes.

New plans default to `purpose:"final"`. Use `purpose:"draft"` for a sample. Each generated shot or legacy scene or part displays the latest completed current final take, with the latest eligible revision or legacy unlabelled take as a fallback. A completed draft remains in the take history. An approved edited cut stays selected. When the user picks a specific generated take, call `video_status action:"select_take"` with the displayed request ID, plan ID and media hash. This choice supersedes the prior edit or automatic choice and survives later renders. Use `clear_take` when the user asks to return to the default. Read `selectedPartVideos[key].delivery.clip` for the finished upscale when present, otherwise use `clip`. Shot calls use keys such as `1-s0001`. Older calls use scene numbers or scene-part keys such as `1-B`.


## Paired camera setups

For version 2 on gateway MiniMax H3, check `prompt_read.cameraGroups` for saved pairs.
Use the returned `part` once for both shots. The planner compiles their numbered paragraphs
from the cards. Keep the exact turn order, native speech and pinned voices. These pairs are
the exception to every single-shot instruction below.

1. To group a scene, call `video_group_preview` with `episode` and `sceneNo`. Check the returned
   units, findings and frame totals. Both setups need the same explicit two-point action axis. Keep the cut separate if the axis is unknown. The local check may cache derived camera guides and
   resampled voice references. It cannot submit a job or grant an approval.
2. Keep a precise cut separate with `boundaries: [{before: "s0002", mode: "separate"}]`.
   Use `join` with an optional English `cue` for an explicit compatible pair. Overrides replace
   the saved list. An empty list restores automatic choices. Keep the request within the user's
   scope. If only one member was requested, separate it first and confirm the resulting scope.
3. To save the choice, repeat those inputs with `expectedRevision` from `revision` and
   `proposalId` in `video_group_apply`. Refresh the episode review. Keep pending approvals,
   existing footage and edits. To revise a settled pair, explicitly submit `join` on the
   same incoming shot and keep the original cue. This updates the inputs for a new plan.
   Keep the existing selection and cut until the editor accepts a replacement. Wait for a
   pending submission to settle before requesting this revision.
4. Use `video_plan` once per applied part after the normal camera review and prompt handoff.
   Verify both openings, every required guide, the cue and each voice against the resolved
   input labels. Review and approve the complete pair before execution. Count the take
   against each member. Never retry a failed pair as two paid calls automatically.
5. Inspect the actual cut and native audio before selecting the take. Supply the observed
   zero-based first frame of the second view as `cutFrame` with `video_status` action
   `select_take`, plan ID, request ID and media hash. Attach the same clip to both cards and
   set their edit intervals in seconds on either side of that frame at 24 fps. Reject a missing
   view or an incorrect speaker.

## Individual shots

Read `prompt_read.videoPromptScope` first. For unpaired `shot` rows (versions 1 and 2), copy the selected row’s `sceneNo` and `part` into `video_plan {episode, sceneNo, part: shotId, requestId}`. A scene request selects its generated shots in order. Give each shot its own request ID and inspect its wording in the Prompt tab. On a [version 2 board](../storyboard/references/scenes-schema.md#continuous-shots) a continuous run up to 14 seconds includes all its turns and poses. Verify each required picture against its input file, role and label. Describe changes in order with no timestamp per reference. Verify that native dialogue belongs to the right faces. After generation check the opening, transitions between gestures, closing state, persistent props, identity and voices against the actual playback. Replan only the affected shot when its inputs change. Keep the old takes and require approval for the revised plan.

The following whole-scene, part, shared frame and pacing instructions apply only to boards without `shotVideoVersion`.
Generate one take per original storyboard scene, with all its shot IDs in playback order, or one take per part of a scene generated in parts (`video_plan` `part`). A production copy must preserve the original scene number and its complete membership. Keep multiple setups, silent reactions and off-screen voices in the scene. If a single call cannot fit the model’s duration or voice limit, give the scene `parts` at a completed action, reaction or thought; the scene keeps its number. Only an explicitly requested editorial change may redefine its story boundaries.

Declare everyone who speaks in the story scene. Submit one scene with `video_plan {episode,sceneNo,requestId}`. The planner chooses an operation from the saved model and the authored inputs.

Check the background in each submitted picture against its own paragraph of the final request. Read `promptGuidance.advice` for `background_action_unchecked` or `background_action_manual`. The planner cannot see people painted into a picture. The text check catches some common speech and entrance instructions. Read each submitted cue against the actual picture even when there is no warning. On gateway H3, resolve a missed group with the director's `shot_prompt.backgroundAction`, then replan. Verify that the silent cue and any camera hold appear once and that a close insert inherits no crowd from the previous view. Keep a deliberate pause. Never add people based on a place name.

When a recipient's choice changes a relationship, read the planned prompt beside the bound
shot pictures. Can the viewer catch what prompted the choice, see or hear the recipient act,
and tell what changed afterward? For example, start with the father's empty plate in the child's
view, show the child divide the last berry and end with half on each plate. If the plan loses the decisive
action, repair the shot or scene direction the selected model reads and replan before rendering.

Each generated shot needs a composition image before video planning. The scene opening can cover its first shot. For each later shot, attach `referenceImage` or a start image at the opening frame of its per-shot timeline. The selected operation determines which images the provider receives.

- Use an opening image for a picture with no visible dialogue. With gateway H3 and separate speech set to `none`, put off-screen lines, narration and inner thoughts on their shots with the exact words, delivery and pinned voice. H3 records them in the scene soundtrack. An unseen speaker uses the shot composition for the gateway's required picture. Other routes with external speech use the selected soundtrack. Gateway H3 and staged LTX action scenes can give a named silent lead a free character picture slot. Compose any remaining people into the shot images. The plan reports omitted references. On other engines declare visual references for silent cast members whose appearance must carry through.
- Use audio-to-video when a finished scene-length recording must drive the performance, regardless of how many people speak on it. Generate a fresh speaking take for a changed line. Post-render lip-sync of synthesized speech to existing footage is forbidden, including after a failed native take or a voice change.
- For authored dialogue in pinned character voices, bind each speaker's sample to their identity. A production GenAI scene reserves its two character pictures for speakers first. H3 and staged LTX action scenes can use free slots for declared silent leads. A natively voiced line needs its speaker's picture because the pinned voice rides on it. Send a separate face for each selected person first. Use any spare slot for a sheet or rear view according to the shot. Distilled LTX shares four subject slots with props and accepts two voice samples. MiniMax H3 takes two voice samples and counts the character pictures, props, setting and shot compositions toward its nine-picture limit. For a continuous run, check voice capacity before submission and report any unsupported turn without changing the cut plan. Report the affected scene and speakers before submission if the model cannot carry them together. Preserve its shot order and scene number. Read the selected gateway model’s live scene limits before dispatch. A deployment advertising one cast member and one voice takes one referenced performer. Keep alternating speakers in the same request when the model supports the full scene. The approved composition can still show silent listeners.
- Seedance 2.0 reference accepts up to nine images and three audio clips in one request. Its opening image guides composition. Veo can generate dialogue when the board explicitly selects `videoDirection.dialogueVoice: "model_generated"`. Its Standard/Fast asset mode accepts up to three images of one subject. The planner reports any required input the selected operation cannot send before approval.

For a character reference shot, set `visual.character` and the camera’s subject and view. The plan binds the original face first, then a three-view sheet for a wider shot or turn, or the back panel for a rear view. Use `visual.characterInputs` to specify each principal’s body view when their directions differ. For a reference-voice performance, on-screen and off-screen lines by a principal require the selected voice sample. Across video models, check each visible cast member against a submitted character picture or the submitted composition depicting that person in that shot. Pair each on-camera line with its speaker’s picture and assigned voice in the model-facing prompt. Keep off-camera speakers outside the frame. If the selected operation cannot carry the pictures, correct its inputs before approving the take.

For Seedance, follow [character portrait registration](../register-seedance-portrait/SKILL.md) before planning a visible face. Inspect the shot, character, asset and numbered slots in `characterBindings`. Keep existing location and prop references in prompt order. If an old card leaves the performer’s view unresolved, fix that card and plan again. For a selected original, supply the character’s `faceTaskId` and a passed cast continuity review in `faceReviewPath`. Follow the [binding and retry rules](../_shared/video-routing.md).


Steps 7–8 of [the production order](../_shared/production-workflow.md) (user directive
2026-10-31). Read [video model selection](../produce/references/video-model-selection.md)
and [duration planning](../produce/references/video-duration.md).

Use the project directory the user named or already selected for this episode. When it is unclear, ask for it and wait. Run `project_manage status` there. Complete [project setup](../project-init/SKILL.md) for the missing fields before starting the scene.

For a saved `gemini-omni` selection follow the [Omni prompt guide](references/prompt-gemini-omni.md). Keep the storyboard opening and native audio. Speech requires explicit permission to generate the voice. For a required pinned voice, stop before submission.

For LTX and Google Cloud Veo, call `video_plan` with the same scene and request ID. The saved model and the storyboard's frames, reference images and speech select the adapter. Set `maxCostUsd` to the authorized per-request reservation ceiling when using the gateway or bounding a hosted quote. See [LTX and Veo inputs](../_shared/video-routing.md#ltx-and-google-cloud-veo).

When the user asks to render a storyboard with Higgsfield, select the `higgsfield` video engine for the requested scope. Use `seedance_2_5` at 720p for an unspecified model. Plan each scene, inspect its confirmed credit quote, approve the named plan and execute it once. [Higgsfield storyboard settings and recovery](../_shared/video-routing.md#higgsfield-storyboard-scenes)

## Generate one scene

Read the storyboard icon as the primary generation input (T2V, I2V, A2V or V2V). Check the saved request for the source clip, driving track or image inputs and any LTX MSR conditioning. A voice sample supplies timbre and a motion guide supplies movement.

For ordinary H3 scene generation, render the 544-pixel-short-edge draft and retain its gateway receipt beside the selected take. Deliver the draft for review. Start the latent upscale only on an explicit upscale, upload or publication request.

For a fight or choreographed action, plan the scene with `videoDirection.stagedAction: true`. Check `actionReferenceCoverage` on the plan. It counts distinct picture contents in the adapter inputs, lists the shot files the request carries and names silent leads whose registered face was unavailable. Inspect those leads in the composition or supply the missing face. Each exchange planned in `pictureBeats` appears under `actionReferenceCoverage.exchanges` with the shot of its start, change and reaction. The plan is refused when a scene on a new board has no `stagedAction` decision (`action_decision_required`), when the phase shots cut out of order (`action_order`), when a phase has no shot (`action_shot_missing`), when its picture has no `shot_image` record or predates the phase (`action_picture_unrecorded`, `action_picture_stale`), when two phases share a picture (`action_picture_duplicate`), when the request leaves a phase picture out (`action_image_unbound`) or when the prompt does not state the phase in that shot or name its picture there (`action_phase_unstated`, `action_picture_unnamed`). A stored `videoDirection.prompt` keeps each shot's phase sentence and picture name from `promptTemplate` inside that shot. Compare those files with the opening, main change and recovery. When a needed view remains on the board, fill an available reference slot or render an editable part using that view as its opening. Inspect host handoffs in the host before recording a submission. [Fight staging](../storyboard/references/action-direction.md#stage-a-fictional-fight)

For a fictional fight, use [fight staging](../storyboard/references/action-direction.md#stage-a-fictional-fight). Before approval, match the compiled shot order, starting positions and visible reactions to the board. Inspect the selected route's actual reference bindings and confirm the motion guide, if used, serves its intended role. In the draft, check the event and reaction in playback and compare both sides of each cut before proposing a repair.

On gateway H3, read the shot IDs in `directionWarnings`. For `action_cut_replay`,
compare the outgoing action with the next shot's opening. For `action_framing_conflict`
or `action_pov_anchor_unconfirmed`, compare the foreground instruction with the
shot picture. A direction that explicitly keeps that same area empty throughout
the shot must be reconciled before planning. Keep a planned editorial replay or
an intentionally unobstructed POV.

Keep dialogue, footsteps, impacts and room sound in every new H3 take. Generate new score with the connected ACE service and attach the selected file for assembly. A historical H3 take may already carry native score; keep it only when the scene explicitly uses it. A saved native-score preference cannot add music to a new H3 request. Keep requests for background score out of the shot's ambient sound directions.

For gateway MiniMax H3, save `videoDirection.h3Pacing` on the storyboard for new scenes. A take can also supply `video_plan.args.pacing`. As director, choose one `seconds` value for the entire scene from the dialogue, pauses and emotional beat (up to 345/24 seconds). Pacing never shortens the board: a scene whose shots add up to more than 345/24 seconds is refused (`scene_duration_exceeded`), so shorten its shots or lines, or generate it in parts (`storyboard_scene` `parts`, then `video_plan` `part` for each). Each part takes its own `h3Pacing` and `referenceContinuity` on `parts[].videoDirection`. Leave `duration`, shot frame ranges and beat timestamps off new H3 cards. Use the observed action or a speaker’s reaction to cue a change of view. An optional English `brief` can add the situation and feeling. Record the opening angle and crop on the shot. For a moving camera, write the path relative to a subject or landmark in `move.path`, the initiating event in `move.on` and the last picture in `move.end`. Inspect each compiled `[Shot n]` alongside its source image. A low shoe-level tracking shot needs shoes and passing ground in view. A static reaction can keep the whole change in the face. Use move.amplitude for the extent when speed alone is ambiguous. The H3 adapter writes those choices and the action beside the relevant line, in storyboard order. H3 paces the beats within the scene duration. Attach a composition image to each shot. The planner sends the first and last compositions as untimed guides. H3 also uses available slots for required middle compositions. Select an explicit `composition` reference when a particular view must take priority. It places each verbatim line with its speaker in the storyboard’s referenceContinuity groups. The visible bridge and ordered groups are mandatory. In version 2, keep the speakers in playback order within the same continuous shot. Inspect the resolved picture roles, bridge and full lines before submission. H3 normally compiles continuity, shot and line fields. When the board has a saved scene or part prompt, H3 uses that wording. Check the compiled face and voice references alongside each turn. A revision must change the submitted request. Words a prop displays go in quotation marks in the board's language, e.g. a note reading "운동화 주인 찾습니다."; the text sentence then allows exactly those words on that object. The gateway requires one total duration and rounds it to its native frame grid. Deliver that native duration.

Read the H3 plan’s `viewingIntent` beside the proposed images and prompt. For each translated action, locate the last action and its visible result in the outgoing shot. Compare differing composition guides with the current opening picture, including the door position, held props and silent cast. When a take contains dialogue, record the observed words with `video_status action:compare_dialogue` before selecting it. Replay disagreements with automatic transcription. A saved mismatch applies to those media bytes until the affected dialogue is checked again. Compare each storyboard action with its English shot and group directions. If the group covers several actions and omits the one that explains the outcome, write that action on its shot with `shot_prompt` and replan. On a one-shot scene, the prompt carries the closing state as text and the model gets one untimed composition guide. When the board holds a reveal, inspect the opening image for early clues, then watch the take up to and through the intended event. Use the board’s existing decision about what the viewer knows. Clarify an unresolved choice only when the answer changes what appears on screen.

For a visible action that depends on a particular intermediate state, such as a hand releasing a loaded cart, inspect the image and set `storyboard_scene.videoDirection.keyframes` on a route that supports it, with its storyboard-relative `path` and zero-based scene `frame`. Check the outgoing image bindings. H3 scene mode rejects timed keyframes. A temporal guide on a supported route conditions the picture at that moment and leaves cut timing to the model. Keep an ordinary shot composition reference untimed unless the image actually depicts a chosen moment.

For a multi-shot MSR scene, put each quoted line in the view where its speaker delivers it. Describe the cut, the next action, and whether dialogue gives way to ambience or effects. The scene planner distinguishes on-screen voices, off-screen voices and silent reactions. Near the provider’s character limit, it keeps the quotes with their shots and omits optional pacing prose. When a line must finish before a reaction, give it enough time and check its position in the submitted prompt. See the [LTX multi-shot prompting guide](https://docs.ltx.io/open-source-model/usage-guides/prompting-guide) and the [MSR reference mapping](https://huggingface.co/LiconStudio/LTX-2.5-Multiple-Subject-Reference).

For every model, give the scene or part one duration. Describe each cut by the action that triggers it. Keep the speaker and their numbered voice reference beside the line. Seedance 2.0 can drift when given hard timecodes. Check `shot_reference_omitted` for any intermediate view that relies on a composition image. Compare the dialogue, visible reactions and actual cut positions in the returned video. [Google Veo prompting guide](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1) · [BytePlus Seedance 2.0 prompt guide](https://docs.byteplus.com/en/docs/modelark/seedance-2-0-prompt-guide)

1. Read the scene and its shot cards in playback order with `storyboard_read`. Read the scene's opening and ending images and the image for each shot. Keep every camera setup on its own shot card. Use scene-relative frames for its image pins and incoming cut. An entrance, zoom or camera move during uninterrupted filming stays on that shot.
2. Save `videoDirection` on the scene with `storyboard_scene` (retain its sequence, number, place, time, event and summary). Identify each person from the viewer's perspective by side, depth, posture and a landmark. Link their face and outfit panels to the same cast ID. Describe an off-screen start when appropriate. Use clothing to disambiguate people who share a desk or row. Coordinates and phrases such as “third man” make poor identifiers.
3. Write the emotional change in English. Keep the dialogue on the shot cards in the original language. Keep each shot’s framing and action in its timeline. For example, “He rises behind that same far-right desk and points across the room at Miran.” Read the scene’s `directionDefaults` and each shot’s icon choices. A shot move replaces the scene default for its interval. A scene camera policy coexists with its default move and every local choice. Older boards store the policy in `videoDirection.camera`. When a reveal or reaction needs a move, name the cue, direction and landing in one sentence. For example, “When Miran unfolds the letter, the camera tilts down from her face and settles on the torn corner in her hand.” Specify a fixed view when the scene depends on seeing both performances together. Leave coverage open when the cards give the scene no reason to move. Keep audience-only shock effects on the post-production cue track.
4. Call `video_plan {episode, sceneNo, requestId, wholeScene:true}` once per scene. Omit `args.prompt`. Check the actual compiled prompt, input images, speaker and voice assignments, total seconds, resolution and price. Distilled GenAI LTX uses the opening image as the temporal first frame with compatible subject references. Report mixed-media inputs the selected model cannot carry in one scene. A larger room or crowd in frame still needs visual review. A blocked plan lists each unsupported input with its shot and frame. Show the list and retain the storyboard. For `scene_cast_exceeded`, keep the scene intact and report the cast limit. A single over-budget view needs restaging; preserve an explicitly requested one-take until its staging is decided.
5. Use the existing approval or record the user's approval with `video_approve`, then run `video_execute` once. For a host handoff use the returned frame, prompt and scene duration with the selected host. Resume with `video_status` and the original request ID. The scene header shows the candidate and its actual prompt. Watch the opening second, distance, posture, speaking mouth and reaction through the last line. For a planned move, follow a fixed feature such as a door jamb through the cue and check where the frame lands. Walking actors can cross a locked frame. Report any missed move, missing or swapped person, unexpected cut or incomplete dialogue.
6. Hand the accepted take to assembly once. When editing by shot card, use the observed source intervals from that take. Attaching the whole take separately to every card would repeat the scene.

A scene shares one soundtrack from frame zero, including its lead-in. Check each cut and beat against the requested scene frames. Subject panels establish identity and outfit. The shot action controls when the person enters. See the [scene input contract](../_shared/video-routing.md).

Read the plan's `promptGuidance` with its prompt. `guide` is the writing sentence for the selected model and `reference` is that model family's page: [MiniMax H3 and FastH3](references/prompt-h3.md), [LTX-2.5 with MSR](references/prompt-ltx-msr.md), [Seedance 2.0 and 2.5](references/prompt-seedance.md), [Meta Muse Video 2](references/prompt-muse.md), [Alibaba HappyWan](references/prompt-wan.md) or [Kuaishou Kling 4.0 and 4.5](references/prompt-kling.md). `advice` lists each count the request holds outside the range the vendor's guide recommends, such as more than four reference people on Seedance 2.0. An entry is a report: the plan stands, and the page says what to change on the board if the take fails that way.

Plan each scene for one model call: the plan returns its named `promptTemplate`. For H3, edit the shot direction or reference continuity and read the newly compiled prompt. Other routes that accept an authored prompt read the revision from `storyboard_scene.videoDirection.prompt`. On the GenAI engine that is one scene-mode request (`astra_genai_scene`, `POST /v1/generations`): the prompt keeps its `{cast.role}` names and the gateway numbers them, `video_plan` checks the numbering, frames and cuts with `POST /v1/generations/validate`, and the model paces the cuts. A scene that needs a supplied soundtrack or a line pinned to a frame is refused there; report the unsupported input and retain the original scene. An ending or timed picture inside a shot is left out and named in the plan's warnings, as are the optional words a scene over the model's prompt cap leaves out (`scene_prompt_fitted`), so read them before approval. A scene still over the cap is refused (`scene_prompt_too_long`); shorten the wording while preserving all its shots.

## One shot per call

On a shot-video board (`STORY.shotVideoVersion`) plan each unpaired shot as its own call: `video_plan {episode, sceneNo, part: <shot id>, requestId}`. A call without a shot id is refused (`scene_shot_required`), as is a shot with no camera work or three states (`shot_camera_required`, `shot_action_required`). The request carries the scene's shared rules, the shot's own direction and start image, the speaking voices in playback order and pictures of the visible cast. On version 2 check each change of speaker and the labels on each required acting guide before approval. A bystander is referenced only where the scene declares a picture for them (`speakerReferences`); other bystanders and all extras are carried by the start image. The start image records whose head stands inside its staged frame as the shot opens or as it closes (`visual.locationFrame.headed`), so someone who enters during the shot is counted though the picture leaves them out: the call references those people and a speaker seen speaking, and a shot that stays on a detail throughout (a hand, a prop, a sign) references no face, is sent neither the scene's axis nor its continuity, and on gateway H3 is told to keep its framing with no face in it. Say in that shot's own states what the insert must show. Approval, the ten attempts and the selected take are counted per shot. The rest of this skill describes a call for a scene or part: on a shot-video board read each such rule for the one shot being planned, and the scene carries no prompt, parts, pacing, opening picture or opening positions ([Shot video](../storyboard/references/scenes-schema.md#shot-video-storyshotvideoversion-1)).

Read `sceneDurationSeconds` on the plan: the call asks for what the shot holds (its lines, or a longer staged action stated as `duration`), and the model renders that on its own clip grid. Gateway H3 returns at least 124 frames, so a two-second line comes back as a 5.17-second take, reported as `shot_take_handle`; the shot's action and closing state are what fill it. Keep the take whole. `video_execute` needs the episode's spending record (`PRODUCTION.videoAuthorization`, `video_authorization_required`), also on a route that quotes nothing. Watch it, then choose the cut with the card's `edit.in` and `edit.out`. Listen across each cut once two neighbouring shots have takes, since every call renders its own room tone.

## Correcting a scene take

Change the relevant beat, dialogue or image on the storyboard. Regenerate the complete scene using its selected model and one reviewed request. Each scene part has up to ten generation attempts, including its first take. Count host submissions toward the same limit. Keep the previous candidate until the new take has been reviewed.

For dialogue, read [dialogue coverage](../storyboard/references/dialogue-coverage.md)
before writing prompts. Confirm the visible speaking face and silent foreground listener
in OTS coverage. Preserve each turn and its delivery. Use the shot's framing to decide which mouths should be visible.
Choose the attention subject independently of the speaker using the dialogue coverage
guide: intentional off_screen physical speech may accompany a hand insert, listener
reaction or spatial view. Keep its voice ownership without adding a speaking face;
screen-position bindings describe on_screen speakers only.
If coverage is wrong, return to the earlier authoring/image stages rather than patching
the prompt alone. Preserve each MSR speaker's binding and selected voice.
Dialogue-free cuts use image2video with `frames.mode:"first"`. On LTX, request natural
ambience and action-timed effects. Use `generateAudio:false` when the edit supplies the
sound separately, and carry those cues into assembly. Thoughts use image2video with
`generateAudio:false` and character `voiceover`: generate and attach pinned
TTS, compose measured speech/action intervals and lead-in/tail-out, then plan the full
video duration. Send the visible reaction and ongoing action to the video model. Keep the thought text and vocal direction with TTS. Keep mouths closed and assembly on `sound.audioSource:"speech"`.
If speech is disabled, report missing TTS setup rather than sending thoughts to MSR.
See [shot speech](../produce/references/shot-speech.md).

**Prompt.** On a video request, let `video_plan` compile the current attributes for the selected model. Keep dialogue, expressions, actions, camera choices and closing states on their existing shot cards. For reference voice, pair the speaking character's face and sample. On audio-to-video, time visible action to the approved recording. Include ambience in the scene sound and keep audience cues in post. Inspect `video_plan`'s complete `args.prompt`, named `promptTemplate` and reference bindings. Change the board attributes for a lasting correction. For an exact wording edit on a route that accepts an authored prompt, have the implementer save the scene or part text with `prompt_write`. H3 uses the shot directions and reference continuity. Keep all performance cues in that scene prompt.

For a transition inside one generated take, check the incoming shot in the model-facing prompt. On an untimed board, read `storyboard_shot.transitionCue` from the incoming shot. On a timed board, a `timeline.transition` of `foreground_wipe` needs a `transitionCue` naming what covers the lens and what appears afterwards. For `whip_pan`, give the direction and the subject where the camera lands. For separate scene renders, describe the outgoing gesture or eyeline and the next opening composition in their respective takes. The editor applies the scene’s `exitTransition`. Keep both source pictures clean for a dissolve or dip and reserve the moving tail on the last part.

**Approval.** Show the scene prompt, planned attachments, dialogue and cost. Record the user's approval with `video_approve` and execute that scene plan once. When inputs change, replan and show the updated scene under the existing approval policy.

**Length.** `video_plan` returns `speechFit` on a natively voiced shot. When it carries a
warning, the request is longer than the lines and timed actions need and the model will fill
the difference with silent acting. Plan the shortest covering request it names, or put the
pause the story needs into the performance; an explicit `duration` or `numFrames` copied
from another shot is the usual cause.

**Generate.** Run `video_execute` within the saved models and existing budgets; use
`video_status` after an interruption. Import usable existing clips instead of regenerating.
For a requested correction, reconcile the opening image, camera endpoints, performance,
line acting before replanning. Remove the superseded action from all of them:
an empty-handed report must not retain equipment handling, and a distant recognition
must not retain a call-and-response. Repeated camera setups keep their position, lens,
background scale and screen sides. Name each visible person's appearance, position and
speaking turn; reference panels identify one person, not additional cast members.
Trace an exit through visible free space in the opening image before choosing a screen
edge. A character cannot leave through a wall merely because the prompt says "exit left".
Inspect the entire departure interval, including the edge crossing; correct identity
does not establish a valid walking path.
After generation, compare the actual first frame with the opening picture, follow a fixed background landmark through held shots, and check the facial reaction through the last line. For a padded native render inspect the original soundtrack across the delivery boundary before adopting a trim. Compare the source language on the voice audition with the dialogue language and listen for repeated words from the sample.
A successful receipt or an attached player does not establish correct blocking. Preserve
failed versions and distinguish generated, connected and visually verified results.
Bind dialogue-free clips with generated effects through `speech_manage attach_video`.
It selects the clip's sound on continuous sync edits and preserves the authored shot
length. On moving joins or layered edits, carry the effects into the separate mix.
Check for missing effects or unwanted voices in playback.
Bind a clip with on-screen dialogue through `speech_manage attach_video`; an MSR clip binds
as `native`, with no line audio (shot-speech.md adapter layer). Its result's `soundtrack`
says where the line sits in the clip; when it suggests a trim, listen to the clip and set
`edit.in`/`edit.out` and the shot `duration` with `storyboard_apply` instead of regenerating
or cutting a copy of the file. Before reporting that the
storyboard is connected, open the user's review page and verify that every completed
shot has a video player whose metadata loads without a media error. File existence and
`visual.video.clip` alone do not prove the page displays it. The bundled template previews
that bound source when `productionPlan.cuts` is absent; an explicit cut list takes priority.
Refresh an older review shell from the bundled template instead of inventing edit cuts
just to expose a source clip. Look at each clip before
assembly. Stop before assembly; review-cut-videos runs only when the user asks.

For the shot's actual request and prior takes, read `video_status {episode}` or
`storyboard_read.videoProduction`. Review the actual complete scene prompt from `video_plan`. After an edit, compare the opening positions, the move and the final framing to the approved board. A saved route-specific template carries the same cast names even when the transmitted reference numbers change. Keep unresolved native
speech timing explicit. Reference `preserve`/`avoid` instructions remain attached to their
image slots. For a revision, set `purpose:"revision"`, identify the source with
`basedOnPlanId` or `basedOnRequestId`, and describe the intended change in `changeNote`.
Read `revisionComparison` before generation. Compare changed lines and reference slots
with that note. If a rewrite added a prop or removed an action unrelated to the correction,
repair the source and replan. Give each take a unique filename. Draft/final labels do not
authorize a resolution or model switch.
Offer low-resolution drafts only when they help test an uncertain shot; reuse completed
footage and existing authorization. Refresh the shared board to compare candidates,
then use the existing attachment path. Never treat generation completion as review.
