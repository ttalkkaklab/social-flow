# Production order

For fiction and adaptations run the [cut review](../storyboard/references/cut-review.md) on the performed story and again on the directed board before shot images. Include inline plans, resumed sequences and direct provider requests. Never use a scratch script or a production copy to evade the source episode's review. Keep recovery of existing jobs available.

Direct [sequences](../storyboard/references/storyboard-design.md#direct-every-board-as-episode--sequences--scenes--shots) in `storyboard_sequence` and read `sequenceReview`. Production calls may cross boundaries. Preserve playback order.

Start a new generated storyboard in [shot video version 2](../storyboard/references/scenes-schema.md#continuous-shots). After `storyboard_sequence` send `storyboard_scene` with `shotVideoVersion: 2` and `scenes: []`. Time the scene's exact dialogue lines and overlapping actions against the active route's verified `maxSeconds` and voice capacity first (`pictureBeats[].sourceSpeech` or `plan-shot-runs.js` — never guess shot counts from average clip lengths or split one card per prop, reaction, speaker or bystander), then write the scene beats and preview their grouping with `shot_composition_preview` before `storyboard_shot`. Choose [where the deciding change wins the frame](../storyboard/references/directing-grammar.md#the-deciding-change-wins-the-frame) before counting calls. Keep one camera path per shot up to `min(14 s, route maxSeconds)`. Name the loss a cut prevents in `keepCutReason`. Its acting guides carry ordered changes and its `part` for prompts, plans and generation is its shot ID. The scene still owns place, time, event and review. Apply the scene camera, scene prompt and part instructions below only on boards that retain those fields.
As soon as a scene has its directed shots, run [compose-blender](../compose-blender/SKILL.md). Render and read its local Blender staging contact sheet (`clips:"none"`) before shot images: a contact sheet of each shot's opening, middle and closing frame. Blender previz movies (`clips:"all"` / `"moves"`, and any subtitled reel) are optional and run only when the owner explicitly asks for them; when requested on a shot-video v2 board, render shots concurrently per shot in separate sessions without replacing verified staging stills. Keep review movies local. Follow [action references by model](../storyboard/references/action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes. A scene or full-board staging sheet render must cover the current shot order, cameras and blocking. A storyboard delivery includes the contact sheets and review page.

## The seven steps of an episode (user directive, 2026-12-27)

New episodes follow this order by default. An older episode keeps the order it was started in unless its owner asks for this one.

| Step | Work | Ends with |
| --- | --- | --- |
| 1. Story | The cast, five story properties, synopsis and detailed story | A completed story revision |
| 2. Storyboard | Sequences, scenes, shots, characters, lines, music decisions and icon attributes. Settle who wears what, who holds each prop and when it changes hands | A directed text board |
| 3. Sets and props in Blender | Research the real objects first. Build each place and prop at the [highest quality you can make](../storyboard/references/whole-location-sets.md), render `location_manage look` and compare it with the photographs | A reviewed site and registered prop sheets |
| 4. Blender staging sheets | Stage every shot with [sheet staging](../storyboard/references/sheet-staging.md) and run `animatic` (`clips:"none"`) | Current composition PNGs and contact sheets for every shot |
| 5. Edit from the sheets (optional previz video) | Show the contact sheets and the review page. [Change the board from notes](#edit-from-the-staged-board), and restage until the owner is satisfied. Render optional previz video (`clips:"all"` or `"moves"`) only when the owner explicitly asks for it, concurrently per shot in separate sessions on v2 boards | The owner's yes to the staged board and sheets |
| 6. Real looks | Show photoreal pictures of each outfit, prop and background panel (every filmed zone) for the IDs already on the board. Then run the board reviews once | The owner's yes to the looks, and completed story and storyboard reviews |
| 7. Video | Shot images (requiring both composition PNG and real background panel), prompts and approved takes, then the join | Finished takes |

Blender has two quality levels. Sets and props in step 3 are built with real colours, materials, lights and small fittings. Staging sheets in step 4 (and any requested previz movie) keep grey sets and plain mannequins, because they only have to show shot size, composition, camera work and content.

Steps 1 to 5 make no paid video. Missing cast panels in step 1 and the pictures in step 6 stay inside the existing image authorization. Step 6 checks outfits with `character_proportion`. On a Flow-bound channel register the characters before any Flow picture. A prop that shows readable text follows the [image routing](image-routing.md) for text. After a take is selected, its approved frame becomes the clothing reference (`character_proportion action:"approve_outfit_frame"`).

A request for part of the work stops at its own step. A story ends at 1, a storyboard at 4 with its contact sheets and review page (plus a previz movie only if explicitly requested), and a text-only board at 2. A synopsis or a scenario never needs a Blender build. A later production request resumes at step 5 and shows the current contact sheets and review page first. If an optional subtitled film already exists, `production_workflow status` reports it as `previewReel` (`current:true/false`) for information only — do not re-render a movie unless the owner asks for one.

An unattended run does the same work without the two questions in steps 5 and 6. It still runs the independent reviews, checks the contact sheets and the looks itself, and lists both as not yet seen by the owner. An optional independent Blender film review runs only when the owner requested a previz film and asked for that review, using at most one pass and one targeted repair of material board or staging defects unless the user specified another loop objective; preserve remaining findings and continue authorized work without holding on creative warnings. Never record that check as the owner's approval. `video_approve` still needs the owner's yes or the standing authorization of the growth plan.

### Edit from the staged board

The owner reviews the contact sheets, review page (or an explicitly requested previz movie) and says what to change, by shot number. Every change goes to the source it belongs to.

- **A line, an action, an event or a new shot.** Edit `scenario.md` first, and `synopsis.md` too when a turn of the story changes. Then change the board to match. An approved story that is being edited reports `authoringStatus.revising`. The board takes new scenes and shots in that state, while prompts, shot images and video wait for both reviews. The [single-shot review](../storyboard/references/cut-review.md#review-one-revised-shot) still covers a retake of a shot that an earlier storyboard read approved. A shot added while the story is being edited waits for both reviews.
- **Framing, camera, position or timing.** Change the board and the staging only.
- **A confusing moment.** Treat it as a finding about the board. Add the line or the action that explains it. Never explain it in the preview alone.

After each round render the affected scene or board stills again (`clips:"none"`). Only if the owner also asked for an updated previz movie, re-render the changed shots concurrently per shot (`shotId`, `clips:"all"`, `skipHtml:true`) and optionally re-join the reel (`clips:"all"`, reusing unchanged clips). Shots with the same length, set, camera, blocking and props reuse their frames. Show the updated sheets (and movie if requested) and name the shots that changed.

A reviewer reports findings and a recommendation; in interactive production only the owner accepts the staged board/sheets (step 5) or the photoreal looks (step 6). When an independent or adversarial Blender film review is requested on an explicitly generated film, run one pass on the completed subtitled film and present the film, review page and categorized findings so the owner chooses either to apply selected revisions or to accept and continue to step 6 within existing image authorization. A request to proceed "once approved" does not delegate step 5 and step 6 acceptance to the reviewer, and a repair or changed media hash does not trigger another automatic film review unless requested. Step 7 still follows acceptance of the looks, the required board reviews, spending authorization and `video_approve`.

The story read of step 1 opens the board. Run the storyboard cut review, the board's opening review and the scene camera reviews once, after step 6. If the edits changed the story, read and complete the story again before them. Repeat a review only for the part a later edit changes and for its joins.

## Episode authoring handoffs

The session coordinates. For each authoring assignment, including revisions and resumed work, launch a new host subagent with the corresponding role. Finish and verify one stage before dispatching a dependent one.

| Assignment | Give the fresh agent | Collect |
| --- | --- | --- |
| [Writer](../../agents/episode-writer.md) | The brief, story language, relevant canon, sourced material, any optional humor notes or samples from `profile.md` §2 and locked decisions. For an episode that follows another, the previous episode's folder name (`story_read {previous}` returns the cast's sheet notes and earlier lines). For an expansion give the selected synopsis and its SHA. | The five story properties first, then a short synopsis and the detailed story with the ordered actions and exact dialogue. In an episode these are `storyboard/story-stages.json`, `storyboard/synopsis.md` and `storyboard/scenario.md`. |
| [Director](../../agents/episode-director.md) | The checked detailed story, validated story revision, cast, asset sheets, and applicable format constraints. | The directed `storyboard/scenes.js`, with scenes, shots, framing, action, exact lines, cuts and scene or part duration (on a shot-video board, each shot's camera work). Each scene's music decision, the cues with their roles and the planned audience cues (`story_music`, `storyboard_apply.audienceEffects`). |
| [Implementer](../../agents/episode-implementer.md) | The completed board, validated storyboard revision, selected model, necessary reference files and requested scenes, parts or shots. | Saved shot image drafts and/or native-sound video prompts for that scope. The speaker, exact line and delivery travel with the shot. |

Read the [story](../story/SKILL.md), [storyboard](../storyboard/SKILL.md) or [prompt](../prompt/SKILL.md) skill for the assigned output. Glossary lookups use `glossary_read` directly and never enter the authoring workflow.

**Dispatch.** Resolve the role file and relevant skill paths against the installed plugin containing this guide. Build a standalone task packet containing only the role and skill paths, requested deliverable and limits, approved brief or upstream artifact paths and revisions, and the allowed outputs. Copy explicit requirements, never the conversation transcript, another agent's reasoning, or credentials. Agents read sources from disk. Keep inline synopsis requests inline.

- **Claude Code.** Call the host `Agent` tool with `subagent_type:"social-flow:episode-writer"`, `"social-flow:episode-director"` or `"social-flow:episode-implementer"`, a short `description` and the packet as `prompt`. Start a new named agent in the normal shared workspace. Select the fresh invocation and omit fork/resume options. Wait for its result.
- **Codex.** Call the host `spawn_agent` tool. On the collaboration interface use `{"task_name":"episode_writer_1","fork_turns":"none","message":"…standalone task packet…"}`. Give every new assignment a unique task name. In its message explicitly tell the agent to read the absolute path of its bundled role file first. Use the same pattern for director and implementer. On an interface exposing `fork_context`, set it to `false` and send the packet in the tool's task/message argument. Wait for that agent's completion with the host wait tool.
- Check that the host can start a new child without copying earlier turns. If it cannot, report the host, missing capability, affected role and last completed artifact. Leave the assignment pending. Role labels in the parent chat, reviewer verdicts and workflow writes cannot establish that a child ran.
- **Look after the first scene.** When a new board goes on to Blender, tell the director to stop once the first scene is staged and return its contact sheet. Open the sheet yourself. Check that each speaker's face is readable in their own line, that nobody's back or shoulder covers the action and that people stand where the last shot left them. Then continue the same agent with your corrections and the remaining scenes. This is one assignment with a stop in the middle, so it needs no fresh agent. If the host cannot continue an agent, start a new one from the saved board.

**Scope and resume.** For a chat-only synopsis dispatch the writer and return its checked prose. For an episode, read `production_workflow {episode,action:"status"}` and use `authoringStatus.nextRole` and `nextTask`. A synopsis-only request ends at the draft, a scenario-only request at the detailed story, and a board-only request at the directed board, its Blender contact sheets and its review page (plus a previz movie only when explicitly requested). Dispatch the implementer for requested prompts or a media job that needs new prompt text. An unchanged approved plan may proceed directly to its authorized production step. Follow an explicit user selection or approval boundary and reuse an existing approval only within its recorded scope.

Apply the [episode question handoff](../story/synopsis-handoff.md#track-the-episode-question) at each stage. Have the same fresh stage reader record the episode question, first answer, reaction and any remaining question before seeing the intended pairings. Preserve that account and request the comparisons afterwards. Return missing evidence to the writer or director. Report any unverified pairs and outstanding questions at delivery, including on unattended runs.

Collect [the deciding character’s evidence](../storyboard/references/story-knowledge.md) in `reading.knowledge`. On story and storyboard completion include the stage-specific `decisionRead.knowledge` after a fresh audience read. Resolve unsupported inferences before handing off.

For each writer synopsis, obtain the independent five-stage reading and deliver its complete checked presentation, as described in the [synopsis and beat handoff](../story/synopsis-handoff.md). Supply the current decisionRead for both authoring-stage completions below. After the writer returns with a detailed story, dispatch a fresh [storyboard reviewer](../../agents/storyboard-reviewer.md#detailed-story-decision-read) using the host pattern above. For paced fiction include the [opening and decision questions](../../agents/storyboard-reviewer.md#opening-motive-and-the-next-decision). For all fiction and adaptations, with or without a pacing plan, stop before each risky choice. Send audience prefixes from `scenario_check {path,throughEvent:N}` or the board's `check-story.js --text --through=N`. Before releasing each answer, preserve the reader's prediction, feeling and reason for the previous action verbatim. Freeze that account and, for fiction and adaptations, [the lists](../storyboard/references/cut-review.md#lists-to-freeze-first) before mapping event keys or asking about flagged cuts. Finish the audience read before showing the plan. For factual work without character decisions use the audience text from `check-scenario.js <scenario.md> --text`. Keep the synopsis, author intentions and later production material outside its packet. Tie its findings to the source revision. Send a missing cause or misplaced reveal to the writer, then have a fresh reader check the affected decisions in the revised story. Report any unresolved choice at handoff. Synopsis-only requests retain the opening review.

For new full fiction and adaptation handoffs, follow [the transition review](../storyboard/references/cut-review.md#read-the-transitions). After the blind pass, use status with authoringStage to map the reader's words. Record objections with record_concerns before reconciling the writer's lists. Include decisionRead.transitions and any resolutions on completion. A needs_revision result saved concerns and reopened the handoff. Its `readFindings` name the pacing and knowledge rows that also differ. Return the affected passage for repair or independent reconsideration, then verify the current validated revision. The separate full-episode context review still runs only on request.

After the writer or director returns, inspect the actual outputs and compare their revisions with the ones the agent checked. Record a completed detailed story with `production_workflow {episode,action:"complete",authoringStage:"story",expectedRevision:storyRevision,decisionRead}`, or a completed directed board with `authoringStage:"storyboard",expectedRevision:boardRevision,decisionRead`. Read back `authoringStatus.validatedRevisions` and `openConcerns`, and pass the matching revision to the next role. With `compact:true` the answer names each saved read by reader and revision and gives the state file that holds its text.

### Commission a review once the board can pass it

No reader can approve a board that still has a mechanical defect, so a review asked for too early only has to be done again. After step 6, and again after every repair, work in this order.

1. **Collect the defects.** Read `production_workflow {episode,action:"status",authoringStage:"storyboard",compact:true}` with its `readiness` rows when the build reports them, `storyboard_check`, and `scene_camera_review {episode,action:"status"}` for every scene. `blockedBy` lists what no camera reader can approve. An empty list approves nothing. It only means a reader may start.
2. **Repair them together.** Send the director every defect in one message, then run the same checks on the repaired board. Commission no approval while one is open. A review meant to diagnose a problem can still read a blocked board and record `needs_changes`.
3. **Read the camera.** Prepare every scope that needs a review in one call, `scene_camera_review {episode,action:"prepare",compact:true,items:[{sceneNo:1},{sceneNo:2,shotId:"s0004"}]}`. One fresh [camera reviewer](../review-camera/SKILL.md#give-the-reviewer-the-evidence-first) reads all of them and returns a separate review for each. After a repair prepare the shots in `recheckShotIds`, or the whole scene when the status has no such list.
4. **Read the board.** Once the cut has settled, a different fresh [storyboard reviewer](../../agents/storyboard-reviewer.md#one-task-per-invocation) reads it blind. A camera repair can change the board revision, so a board read taken before it would have to be repeated.

Launch no speculative second reader and no parallel copy of the same read. The independent synopsis and story reads, the stop after the first scene's staging and the owner's acceptance in steps 5 and 6 stay as they are. The [opening review](../storyboard/references/opening-review.md) keeps its three independent readers for each applicable candidate, at both stages, within its one budget of five rounds. Record the identifier of the invocation that did each read. If the host cannot run an independent reader, report that review as pending.

**Hold the material still while a read is out.** Leave the board, pictures and staging of the scopes being read alone until their review is recorded. Work on other scenes can go on.

**Stop after two repair rounds.** A round is one repair of the source and the read of what it changed. The story read, the board read and the camera review each get two by default. A refused record, a completed quote or a second look at unchanged material is no round. At the limit commission no further read. Leave the verdict as recorded, hold only the work that its required defect blocks, and report the exact change it still needs. Never record `ready` to get past the limit. A target or limit from the user replaces this one, and the opening review keeps its five rounds.

**Submit the reader's record from its file.** Save the request as JSON with the reader's `decisionRead` inside it and run `node <installed plugin>/server/dist/bundle.js --workflow request.json`. Never retype a saved record as tool arguments. Submit it as soon as the blind account is frozen and its objections are recorded, before anyone repairs anything. A refusal leaves the handoff as it was and lists every disagreement at once. Take every difference back to the same reader in one message, with the whole text beside each clipped quote, and save the reader's own answers. Never complete a quote for the reader. The missing words can be the disagreement. Then send the writer or director everything that still stands in one message.

**A read belongs to the revision it was made on.** Never change the revision, the reader ID, a quote or an assessment in a saved read so that it passes. The same reader settles a dispute about format or quotes on unchanged material. A changed source needs a fresh read of what changed, and a camera approval never renews a cut. Repeated wording in two reads is worth a look and proves nothing by itself. The server cannot tell whether a reader was independent.

If a source changes or a completion returns `head_moved`, read status and send the revised source to a fresh agent for that assignment. A validated upstream artifact can be reused on resume. For an older episode with existing material, ask the relevant role to check only the missing handoff needed for new authoring. Keep the original files and credit the historical work accurately.

The director owns the performed action on a timed card and the opening, action, closing state and diegetic sound on an untimed card. The older `shot_prompt` writer edits those direction fields. Changing them reopens the director review. Save the implementer’s wording with `prompt_write`.

Check the implementer's output against the accepted board. Read back the requested image and video drafts with `prompt_read`. Match `videoPromptScope` to `storyboard_read`. For `shot`, compare each generated shot by its scene number and shot ID in `part`. Only `scene_or_part` calls share a draft. Check the generation text and revisions in Prompt and the directed shots and playback in Storyboard. Let `shot_image` use its saved draft by omitting the prompt override during authorized generation. If image generation supplies a new reference needed by the video prompt, give its path and the current board to a fresh implementer. Route a change to story prose back to the writer, direction to the director, and prompt wording to the implementer. Report the roles actually launched, their deliverables and any pending work. A host child ID, when available, identifies the dispatch. A workflow revision identifies the artifact it checked. Independent opening readers receive their own audience packets from the coordinator.

Start every storyboard or video request in the project directory the user selected.
Reuse an explicit path from the request or session, or the saved workspace of the
requested episode. If the directory is unclear, ask “어느 폴더에 이 프로젝트를 저장할까요?”
and wait. An arbitrary current directory, the plugin installation and another project's
defaults do not answer that question. An unattended caller reports `project_setup_required`
with `workspace` and stops when it cannot identify the selected directory.

Run `project_manage status` on that absolute path. For a new directory, or when status
lists `workspace`, record the user's selection with `project_manage select`. It creates
the directory if needed. Follow [project-init](../project-init/SKILL.md) for the missing
choices. Before drafting text, preparing the cast, generating media or assembling a video,
require `status:ready` in that same directory. This also applies to resumed work.
Reuse explicit choices and existing episode snapshots. Pending SNS connections can wait.
Create or resume the episode with `project_manage episode`.

## The tool order (user directives, 2026-10-31 and 2026-12-27)

The numbers below are tool steps inside the seven steps above.

Before dispatching a prompt implementer, call `scene_camera_review` once with `action: "status"` and the assigned `sceneNos`. Reuse current ready receipts. Have the director clear every `blockedBy` line first. Prepare the scenes or individual shots that need review together in `items`, give the packets to one independent reviewer, return unresolved findings to the director and verify each resulting receipt.

The story tools enforce story order and cast readiness. The author completes the required
[synopsis reality check](../storyboard/references/synopsis-reality-check.md) after drafting or
revising a synopsis and before handing it over or opening scenes. Choose one
[primary hook](../storyboard/references/opening-hook-types.json) per candidate and carry
the selected ID into the board. The [opening review](../storyboard/references/opening-review.md)
runs after each completed synopsis and on the board once the staging sheets and the real looks are settled. Each scene receives the [independent camera check](../review-camera/SKILL.md#before-authoring-prompts) before prompt authoring. Full-episode reviews run on request. Spending limits, generation authorization and adapter
input validation stay. Work in this order:

1. Characters — identity text (`character_manage`) and all four sheet images (`character_panel`:
   `face`, `front`, `side`, `back`, drawn from the identity's body and face fields;
   `assets/characters/<id>/`, `panels.json`), then the episode cast in `storyboard/cast.json`:
   `{"characters":[{"id":"mina","source":"../../../assets/characters/mina/identity.md"}]}`.
   A narrator who is never seen takes `"voiceOnly": true` and needs no panels.
2. Write the selected scenario's actions and spoken words first. At each pivotal
   response, read through that event with `scenario_check {path, throughEvent: N}`.
   Include the evidence its actor could see or hear. Record that dependency in
   the [scenario events](../storyboard/references/character-scenarios.md#complete-scenes-before-shots)
   and carry the event keys into the scene's picture beats. Then write the story
   one layer at a time: `storyboard_sequence` → `storyboard_scene` → `storyboard_shot`. After the
   first `storyboard_sequence`, record the cliché decision with `story_cliche` (user directive
   2026-11-18): the researched clichés the story uses, or `none` with its reason, on drama,
   comedy and romance; on other types the candidates as `offered`, applied only when the
   user picked them. Send each use again with its `scenes` once they are written. Nothing
   waits for it ([cliché use](../storyboard/references/cliche-use.md)). With `storyboard_scene`,
   record each scene's `audienceSound` decision (`use` or `none`) and why a viewer should
   hear a cue there or why the action or dialogue already carries the moment. For a cue,
   follow the character or viewer whose expectation changes. Record the visible turn
   and the word, action or cut that should take over when the cue ends.
3. Each shot's characters (`shot_characters`) with each one's `expression` — the
   visible state the scene's situation puts on their face — then their lines (`shot_dialogue`), each with
   a short English `acting.direction`. Translate the scenario note or direct the voice from
   the speaker's intent. Resolve `shot_acting_required` before the storyboard handoff.
   Then each scene's music decision (`story_music`, user directive 2026-11-14): `score` with a
   cue or `none`, each with its reason, read against the channel's saved music direction.
   The director records these and names each new cue's role (2026-12-09).
   An undecided music choice is reported on the review page and at assembly.
   Check `storyboard_read.audienceSpotting` against the lines and music. Plan each audience cue
   with `storyboard_apply.audienceEffects`, naming its trigger and release.
4. Set the medium, viewer purpose and reason with `storyboard_scene.scenes[].render` for all member shots and parts. For a diagram, write `shot_icons.shots[].motionGraphic` with its type, takeaway, evidence and visible beats. Review `storyboard_read.sceneRenderFindings` before completing the director’s revision. Set each shot's icon attributes with `shot_icons`: size, angle, camera move,
   focus, depth, frame plan (`reference` is MSR) and any edit between separately assembled cards (`next`). Within a generated take, write `storyboard_shot.transitionCue` for the model. Put the edit between scenes on the outgoing scene’s `exitTransition`.
   After lines and provisional camera staging, compare the uncut scene with every join
   using [shot boundary decisions](../storyboard/references/shot-boundaries.md). Read
   `storyboard_read.boundaryReview` and `videoTiming`, revise unnecessary boundaries, and
   preserve speech/performance/continuity before images. This is authoring, not a new gate.
   Set the actors' seats or marks, facing and fixed landmarks in `storyboard_scene.directionDefaults.continuity`, and the camera side and eyelines in `axis`. They guide pictures and cuts; a gateway H3 call for one unpaired shot is sent only what the shot states. Set each shot's crop and viewpoint with `shot_icons.view`. Set a shot move only where it changes the default.
   Build the sets and props in Blender from the research described in item 5, stage each scene
   and read its stills (`clips:"none"`). Edit from the contact sheets and review page with the owner; render optional previz video (`clips:"all"` / `"moves"`) only when explicitly requested, concurrently per shot in separate sessions on v2 boards. Reuse the staged opening and landing for each shot.
5. Props and backgrounds — register `SB_DOC.props` and `SB_DOC.locations` before their Blender
   models are built. Make their photoreal pictures (including real place panels for every filmed zone) and the outfit pictures after the owner accepts the staged board and contact sheets, before any `shot_image`.
   Before registration, save and inspect at least three real search images per prop, outfit
   and location. If no plugin or host search is available, check `storyboard_read` at
   `level:"assets"`. Ask once and wait for explicit consent before skipping search for the
   episode. Follow [prop research](../storyboard/references/prop-research.md). Check the
   shot inventory, carry wardrobe and custody forward and resolve missing links before generation.
   Backgrounds default to two separate opposing camera views in `panels.front` and
   `panels.back`; follow [asset sheets](../storyboard/references/asset-sheets.md).
   Set each shot's opening `shot_icons.backgroundView` against that layout before
   `shot_image` selects its matching panel (front by default).
6. Inspect each opening in story order. On a shot-video board use `shot_image {id}`
   for the shot opening. On version 2 draw the required changes and outcomes with
   `shot_image` on that same shot. Check the lead's face, build and any carried
   prop from the first frame. A later entrance belongs to the first guide that
   shows the person. On scene-based boards use `scene_start` and, when supported,
   `scene_end` for temporal endpoints. Preserve each setup's own composition.
7. Save the implementer's prompt with `prompt_write`. Copy `sceneNo` and `part`
   from the matching `prompt_read.videoPrompts` row. Every shot-video call,
   including the first, uses its shot ID as `part`, its opening positions and any staged `duration`.
   Keep the ordered reference descriptions free of timing instructions. On
   scene-based boards keep positions and direction with the scene or generation
   part. H3 reads one `h3Pacing.seconds` per such call.
8. Right before new video generation, run the pre-video shot-image + subtitle preview HITL check (`video_preview`): ask the user via `AskUserQuestion` whether to generate a temporary preview video from the shot images and subtitles in the user's language first (`action:"render"` with required `subtitleLanguage` and complete `storyboard/review-localization.json` translations when different from `STORY.language` → show → wait for approval → `action:"approve"`) or skip and proceed directly (`action:"skip"`). Then use `video_plan` with the episode, scene number and a fresh request ID. On
   shot-video boards set `part` to the shot ID. Otherwise use the selected scene
   or generation part. Check the pictures and soundtrack before `video_approve`
   and `video_execute`. Replan the affected call after any correction.
9. Join the takes with [join-cut-videos](../join-cut-videos/SKILL.md) to watch them and choose the cuts, then assemble
   and deliver (produce). [Its receipt](../join-cut-videos/SKILL.md#7-publish-it) builds the film when every shot plays its take's own sound. Place the planned audience cues against the accepted cuts
   and mix them with the scene's voice, room tone and music. [Audience cue placement](../produce/references/video-sound.md#audience-effects)

The story tools refuse a layer whose parent is missing (`story_order`): `shot_characters`
waits for a story with no gaps, `shot_icons` for every shot's characters, `shot_image` for
every shot's icon attributes. Action, closing state and diegetic sound can be set before images. Inspected cast positions use the owning shot's opening image. An explicit prompt request can stop with the saved text before generation.

The cast gate (user directive, 2026-11-01; side view, 2026-12-23): make all four panels (`face`,
`front`, `side`, `back`) for new characters. `storyboard_sequence` refuses to start a board inside an
episode, and `storyboard_scene`/`storyboard_shot` refuse to continue a story-first one, until `cast.json` names at least one character (`cast_required`), each entry's `source`
is an existing `assets/characters/<id>/identity.md` (`cast_source_missing`) and every entry
without `voiceOnly` has at least its face, front and back panels (`character_panel_missing`); an existing
sheet missing only `side` emits a non-blocking `character_side_missing` warning and asks once at `shot_image`
(`character_sheet_incomplete`). On a
story-first board `shot_characters` and `shot_dialogue` repeat that check, take the cast from
`cast.json` alone and refuse a `voiceOnly` character on screen (`cast_voice_only`). A synopsis-only
request ends with its checked prose, opening review receipt and findings.
A storyboard request ends after item 4 with its Blender contact sheets and review page (plus a previz movie only when explicitly requested),
with the cast's panels made first under spending authorization. An image request stops
after item 6. Missing character media or
spending authorization is reported, never silently bypassed.

## Images (item 6)

`shot_image` runs `image_plan` → `image_execute` with the saved image model and the
existing spending authorization, then records `visual.frames.start` and `visual.bg` (or
`frames.end`), `visual.references`, `locationId` and `props`. One character's references are
its face, headless front and headless back panels; two characters take each face, then
each front. Use each staged Blender shot’s composition guide for layout (Image 1) and the real place panel (Image 2, mandatory for every filmed zone on `wholeSetVersion: 1` when the model accepts more than one reference) plus character/prop sheet panels for appearance. The guide travels as `role:"composition"`, `use:"image"`. The saved image model has to take every
picture the frame composes (gpt-image up to 16; astra-genai-native or an MLX Qwen-Image-2.1
pack up to 10; MLX FLUX.2 klein or Mage-Flow Edit up to 4); otherwise — a one-picture model
such as astra-genai `z-image-turbo` included — it refuses with `image_references_unsupported`,
so ask the user which model to use rather than switching silently. Every call writes a new versioned file; a new start
image takes the end image made from the old one off the shot.

## Approval before each video (user directive, 2026-10-31)

Before generating a scene (or an explicitly selected shot), show the user its `video_plan`: the prompt, the start (and end)
image and the cost. On their yes, record it with `video_approve {planIds}` in their own
words; when they approve every shot at once, `video_approve {auto:true}`. `video_execute`
refuses a plan without one (`video_approval_required`). A changed prompt, image or model
makes a new plan, which needs a new yes unless auto is on, and `video_approve` refuses a plan
that went stale before the yes (`video_plan_stale`). The review page reads
`storyboard/video-approvals.js` and marks a shot whose prompt, start/end image or lines changed
after its yes; a changed model shows when `video_execute` refuses the old plan. Never call `video_approve`
without the user's answer; it records their approval, not a step taken for them. On MSR
the start image rides in the background slot, and the plain place picture stays out.

## Pre-prompt camera check and optional full reviews

[review-context](../review-context/SKILL.md), the full [review-camera](../review-camera/SKILL.md) pass,
[review-cut-images](../review-cut-images/SKILL.md)
and [review-cut-videos](../review-cut-videos/SKILL.md) run only when the user asks for them.
[generate-cut-images](../generate-cut-images/SKILL.md) is item 6 and
[generate-cut-videos](../generate-cut-videos/SKILL.md) items 7–8.
For a new episode cover, use [generate-cover](../generate-cover/SKILL.md) once the shots have
pictures and before publishing. Choose a moment and headline for the discovery surface, then
inspect the phone tile beside the picture without copy. Autoproduce follows the same cover step.
`storyboard_check` reports board integrity and editorial findings on request.
Board writes protect story order, cast readiness and the saved primary hook.

## Progress record

`production_workflow` keeps an optional record per episode (absolute `episode` path):
`begin` registers a stage's files (`entries:[{id,text,image,images,video}]`), `complete`
stores their hashes, `rewind` drops a stage's record and `status` shows them. Stages
complete in any order. At `text_storyboard`,
story-v2 requires each shot's story and characters (`story_outline_required`).
Enrolled boards require a valid primary hook matching the selected scenario. Completion
reports the review on the current opening, including unresolved findings. For CLI use,
put the same JSON in a request file and run
`node "$CLAUDE_PLUGIN_ROOT/server/dist/bundle.js" --workflow request.json`.

```json
{"episode":"/workspace/data/channel/episodes/topic","action":"begin","stage":"characters","entries":[{"id":"hero","text":"../../../assets/characters/hero/identity.md","image":"../../../assets/characters/hero/face.png"}]}
```

Episodes started earlier keep their order.
