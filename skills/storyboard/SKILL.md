---
name: storyboard
description: >
  Directs an episode into sequences, scenes and shots and delivers the checked storyboard.
  Use for 스토리보드, 촬영 대본, shot planning or board revisions. An explicit
  /storyboard also supports synopsis-only, scenario-only and combined story-to-board requests.
argument-hint: "<channel> <topic or topic hint>"
allowed-tools: ["mcp__social-flow__story_return_review", "mcp__plugin_social-flow_social-flow__story_return_review", "mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check", "mcp__social-flow__action_rehearse", "mcp__plugin_social-flow_social-flow__action_rehearse", "mcp__social-flow__episode_packaging", "mcp__plugin_social-flow_social-flow__episode_packaging", "mcp__social-flow__character_memory_read", "mcp__plugin_social-flow_social-flow__character_memory_read", "mcp__social-flow__character_memory_preview", "mcp__plugin_social-flow_social-flow__character_memory_preview", "mcp__social-flow__character_memory_stage", "mcp__plugin_social-flow_social-flow__character_memory_stage", "mcp__social-flow__character_memory_accept", "mcp__plugin_social-flow_social-flow__character_memory_accept", "mcp__social-flow__video_group_preview", "mcp__plugin_social-flow_social-flow__video_group_preview", "mcp__social-flow__video_group_apply", "mcp__plugin_social-flow_social-flow__video_group_apply", "mcp__social-flow__shot_composition_preview", "mcp__plugin_social-flow_social-flow__shot_composition_preview", "mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "mcp__social-flow__story_read", "mcp__plugin_social-flow_social-flow__story_read", "mcp__social-flow__story_write", "mcp__plugin_social-flow_social-flow__story_write", "mcp__social-flow__storyboard_sequence", "mcp__plugin_social-flow_social-flow__storyboard_sequence", "mcp__social-flow__storyboard_scene", "mcp__plugin_social-flow_social-flow__storyboard_scene", "mcp__social-flow__storyboard_shot", "mcp__plugin_social-flow_social-flow__storyboard_shot", "mcp__social-flow__scenario_check", "mcp__plugin_social-flow_social-flow__scenario_check", "mcp__social-flow__story_opening_review", "mcp__plugin_social-flow_social-flow__story_opening_review", "mcp__social-flow__action_resolve", "mcp__plugin_social-flow_social-flow__action_resolve",
  "mcp__social-flow__video_catalog", "mcp__plugin_social-flow_social-flow__video_catalog", "mcp__social-flow__glossary_read", "mcp__plugin_social-flow_social-flow__glossary_read", "mcp__social-flow__character_manage", "mcp__social-flow__character_panel", "mcp__plugin_social-flow_social-flow__character_manage", "mcp__plugin_social-flow_social-flow__character_panel", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__music_catalog", "mcp__plugin_social-flow_social-flow__music_catalog", "mcp__social-flow__host_review", "mcp__plugin_social-flow_social-flow__host_review", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage", "mcp__social-flow__speech_manage", "mcp__plugin_social-flow_social-flow__speech_manage", "Read", "Write", "Edit", "Glob", "Bash", "Agent", "AskUserQuestion", "WebSearch", "WebFetch", "mcp__social-flow__capability_status", "mcp__plugin_social-flow_social-flow__capability_status", "mcp__social-flow__story_sequence", "mcp__plugin_social-flow_social-flow__story_sequence", "mcp__social-flow__story_scene", "mcp__plugin_social-flow_social-flow__story_scene", "mcp__social-flow__story_shot", "mcp__plugin_social-flow_social-flow__story_shot", "mcp__social-flow__story_music", "mcp__plugin_social-flow_social-flow__story_music", "mcp__social-flow__story_cliche", "mcp__plugin_social-flow_social-flow__story_cliche", "mcp__social-flow__shot_characters", "mcp__plugin_social-flow_social-flow__shot_characters", "mcp__social-flow__shot_dialogue", "mcp__plugin_social-flow_social-flow__shot_dialogue", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__shot_image", "mcp__plugin_social-flow_social-flow__shot_image", "mcp__social-flow__shot_prompt", "mcp__plugin_social-flow_social-flow__shot_prompt", "mcp__social-flow__storyboard_apply", "mcp__plugin_social-flow_social-flow__storyboard_apply", "mcp__social-flow__storyboard_check", "mcp__plugin_social-flow_social-flow__storyboard_check", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__naver_search", "mcp__plugin_social-flow_social-flow__naver_search", "mcp__social-flow__serp_web_search", "mcp__plugin_social-flow_social-flow__serp_web_search", "mcp__social-flow__serp_news_search", "mcp__plugin_social-flow_social-flow__serp_news_search", "mcp__social-flow__serp_naver_search", "mcp__plugin_social-flow_social-flow__serp_naver_search", "mcp__social-flow__serp_image_search", "mcp__plugin_social-flow_social-flow__serp_image_search", "mcp__social-flow__stock_search", "mcp__plugin_social-flow_social-flow__stock_search", "mcp__social-flow__datago_search", "mcp__plugin_social-flow_social-flow__datago_search", "mcp__social-flow__datago_detail", "mcp__plugin_social-flow_social-flow__datago_detail", "mcp__social-flow__datago_file_download", "mcp__plugin_social-flow_social-flow__datago_file_download", "mcp__social-flow__datago_file_fetch", "mcp__plugin_social-flow_social-flow__datago_file_fetch", "mcp__social-flow__datago_api_call", "mcp__plugin_social-flow_social-flow__datago_api_call", "mcp__social-flow__suno_generate_lyrics", "mcp__plugin_social-flow_social-flow__suno_generate_lyrics", "mcp__social-flow__story_intensity_plan", "mcp__plugin_social-flow_social-flow__story_intensity_plan", "mcp__social-flow__story_catharsis_plan", "mcp__plugin_social-flow_social-flow__story_catharsis_plan", "mcp__social-flow__story_emotion_plan", "mcp__plugin_social-flow_social-flow__story_emotion_plan"]
---

For title planning use episode_packaging brief when the board exists. Draft competing viewer rewards with the [title workflow](../generate-cover/references/title-pairs.md). Stop before rendering in a planning-only request.

For a chat-only synopsis, validate and review the inline prose. For a chat-only shot
proposal, scene breakdown or inline storyboard sketch, never split one shot per prop,
facial reaction, speaker turn or bystander, and never guess a shot count from average clip
lengths: measure actual spoken-line and overlapping action timing and check verified video
route limits first by piping the exact lines and beats to
`node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/plan-shot-runs.js"` (adding
`--project <dir>` or `--episode <dir>` when known, or reporting `route limit unverified`
against the 14 s board ceiling when no workspace is selected). Before writing episode
files or drafting a board, identify the project directory the user selected. If it is
unclear, ask for it and wait. Follow [project setup](../project-init/SKILL.md) until
`project_manage status` returns `ready` in that directory.

For motion-graphic shots, follow [motion type selection and design](references/motion-graphics.md): persist `shot.motionGraphic` with a common `THEME.motionGraphicTheme` when the episode needs consistency and contextual `style.theme` (`auto` or an explicit channel theme), choose the type from viewer intent and available evidence, and keep style, choreography and renderer separate. Built-in abstract scenes use the installed `prepare-motion-graphic.js`; asset-dependent types retain their authored or mesh routes.

Follow [dialogue coverage](references/dialogue-coverage.md). Keep each voice attached to its line. First plan the scene’s
[attention and visible changes](references/shot-view.md#plan-attention-across-the-scene),
then set each shot's size, angle and delivery (query `glossary_read({ section: "patterns", topic, format })` on demand when weighing competing framings, context inversions or `9:16` adaptations). Keep silent
listeners in the cast when visible. Use the selected adapter’s silent operation for an unvoiced shot. Mark thoughts as inner voiceover and supply the exact words and delivery in the video model’s native soundtrack.

Follow [host evaluation](../_shared/host-review.md) for every requested review.


# Storyboard: make the story understandable, then plan its images

For a new series direction or rewrite, use the [return viewing guide](../story/return-viewing.md) before drafting. Preserve a complete local answer. Keep one-offs independent.

**Choose the board version first.** On a new v2 board use shot moments and shot camera
work. Skip legacy scene or part fields, including scene-level H3 pacing. On an older board
without `shotVideoVersion`, use its saved scene workflow. A portable projection is a
planning aid. Render the required Blender preview before any production image request.

Before staging the first shot, map [seats, looks and fixed landmarks](references/spatial-continuity.md). Carry the map across scenes and sequences. Check the listener at each turn against [dialogue coverage](references/dialogue-coverage.md#a-listener-changes).

[Read the transitions](references/cut-review.md#read-the-transitions) before shortening. Compare the previous landing with the next opening across scene and sequence boundaries. Identify any decision already made in the new opening. If a prop, resource, witness or opportunity changes, stage the evidence for that change. A glance or a refusal within the existing shot can be enough.

Before splitting a fiction sequence, [try removing each line and action](references/cut-review.md). Block the shortest readable exchange first. Never map one script row to one shot by default. Explain what changes for the viewer in `shot.info` in your own words. Test the join with both neighbours before locking a reaction, a pause or an insert.

For structured v2 action start with `action_resolve` and follow the [attribute workflow](../storyboard/references/action-direction.md#resolve-action-attributes). Keep the generated motion and use the exact structuredPrompt from prompt_read.

For physical action use `action_rehearse` with the selected tool and model. Compare support, path, response and the next opening. Follow the [rehearsal and guarded edit procedure](references/action-direction.md#rehearse-a-physical-change). Keep its advice out of the submitted prompt.

For serialized fiction, [load character memory](../_shared/character-memory.md) before drafting or changing what a character knows. Check the approved prefix and each role separately. Preview changes after the cut. Only explicit editorial approval of the reviewed edition permits character_memory_accept.

For every channel and video model, [preserve the requested action](references/action-direction.md#preserve-the-requested-action). Keep review movies local. Follow [action references by model](references/action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes.

For fiction and adaptations, check [what each character can know](references/story-knowledge.md) before planning shots and after edits. Preserve every private cue, actual transfer and consequence. Get a fresh account of the board in `decisionRead.knowledge`.

For fast serial fiction or an existing pacing plan, follow [story pacing](references/story-pacing.md). Read `storyboard_read.pacing` across scene boundaries. Check the actual shot and response behind each turn, compare the picture without its explanation, and bind the new blind read to this board revision. Return a weak premise or repeated line to the writer before directing it.

Check the [choice review](references/story-pacing.md#test-the-choice-before-writing-the-setup) before staging. If a person only knows the general location, let the search narrow it. Remove any demonstration added solely to explain a later discovery.

Read the opening and each adjacent pair of sequences without a shot list. Stage the motive, choice and response in a continuous view first. Keep a cut only when it reveals evidence the current view cannot show. Check `pacing.links` with the new reader and compare any `pacing.pictures.bursts` with the uncut action.

Use the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). Start the director from the checked detailed story. An explicit `/storyboard` keeps its existing scope: use the [story skill](../story/SKILL.md) for requested prose or missing story work, then continue only as far as the request asks. For board edits, read with `storyboard_read`, apply scoped changes with `storyboard_apply`, and verify with `storyboard_check`. Refresh the offline detail after each requested episode handoff.

Trace [the episode question](../story/synopsis-handoff.md#track-the-episode-question) through the performed setup, answer, response and any serial ending. Read `storyboard_read.scenarioContinuity.promiseCoverage` after direction. Fix missing actions and early reveals in their shots. Check the audience reading before showing the intended payoff.

When starting from a new synopsis, let the coordinator resolve Stage 0 of [story commerce](../story-commerce/SKILL.md) once (never re-prompting across `storyboard` and `story`). Before directing shots, reload `storyboard/commerce.json` if present; when `status` is `"confirmed"`, apply Stage 3 of [story commerce](../story-commerce/SKILL.md): keep narrative openings free of product pitches, mark genuine product-reading beats in `storyboard_shot.moments[]` with `requiresRead: true` and `readWindow` in untrimmed shot seconds (never in `shot_icons`, and never forcing a spotlight on a subtle T4 `plant`), bind stable prop/costume IDs (`visual.props`, `visual.worn`, `wearerId`) while deferring photoreal/video parity checks to production, keep video free of CTA marks, and record advisory off-video handoff notes in `storyboard/commerce.json` (never inside `episode_packaging`).

Read the [synopsis and beat handoff](../story/synopsis-handoff.md). Before drafting missing prose, fill in the five story properties as directed in that handoff. Show each complete checked presentation. From the selected scenario, bind every `synopsisBeatEvents` key to its scene’s `pictureBeats[].scenarioEvents` in viewing order. On version 2, assign each picture to its shot with `storyboard_shot.moments[].beatKey`. Several ordered pictures can belong to the same run. Only legacy shots use `storyboard_shot.pictureBeat`. Write the performed action with `shot_prompt` or the exact words with `shot_dialogue`. If the director translates or adapts an action, put its exact shot wording in the picture's `scenarioEvidence[eventKey]`. Inspect `storyboard_read.scenarioContinuity.beatCoverage`. Obtain the revision-bound audience read before the director hands off the board.

Start a new episode with the selected scenario, including when the same request asks
for every shot image. Tell the story in actions and actual words before choosing
the pictures. At each change of trust, knowledge, possession or intention that
matters to the next scene, stop reading at the decision. Use
`scenario_check {path, throughEvent: N}` to read what an audience has seen or heard
by that event. Ask what the character could know there, and what the audience is
still waiting to learn. Carry that question across the scene break.

If the answer requires an unseen event, write that action or line into the scenario
first. For a consequential choice, give the evidence and response stable event
keys and put the evidence key in the response's `requires`. For example, a
traveler hears a voice from a sword while alone. Later, a princess whispers two
phrases beside the sword with the traveler out of earshot. He touches it and
repeats only the last phrase. She now has a reason to join his plan to leave a
message on the seal.
An intentional mystery can stay open until the scene that uses its answer.

## The viewer follows only what a frame shows or a voice says

Set the first speaking pair and each new listener on the room map. On a turn
over an insert, show who receives the next line before cutting away. Name the
bridge by stable ID when the camera changes banks. Use a measured neutral view
or show the crossing. Keep an intentional disorientation explicit in both
space lines. For a rack, bind the opening and receiving IDs to the moment and
focus marks. Follow [the camera and grip checks](references/spatial-continuity.md).
Before handing stills to video, keep the current whole-location picture review
with the board. Return blocked and unverified frames for inspection. The
read-only check cannot enforce that handoff in a separate video request.

Before writing shot prompts, compare the outgoing and incoming actions in `storyboard_read(level:"direction").sceneExits`. Direct their picture and sound using the [scene exit guide](references/scenes-schema.md#scene-exits-and-cuts-within-a-take).

Card fields are for the author. `scene.time`, `event`, `turn`, `STORY.*` and the
story-language shot sentence reach no frame and no soundtrack. The video model is told the
English opening state, action, closing state, sound and expressions (`shot_prompt`, `shot_characters`) and
the lines. Hold the board to these before detail work and again before delivery:

1. **Every move in time is seen or heard.** When a scene's time differs from the scene
   before, write `storyboard_scene.timeCue`: the changed prop, light, clothes that have
   their own prop picture (a character sheet pulls the default outfit back) or spoken line that tells the viewer, and put it in that scene's first shot action.
   Never drawn text. A short carries about one jump and one return
   ([story interest](references/story-interest.md)). Every board write prints how many joins
   move in time, the transition each comes in on, and which have no cue; it also names shot
   sentences that say a time the picture cannot show ("a day earlier", "by habit").
2. **A reason the story depends on is an action or a line.** When a choice turns on a fact
   (one page left, a price tag, who was watching), give that fact its own beat in the English
   action of a shot long enough to read it. "As if she meant to return it" stays in the
   author's head.
   For a pivotal response, stage the cue within the recipient's sight or hearing. Write the
   chosen action into the shot direction and show its result before cutting away. The cue,
   action and result can share one shot or span the existing coverage.
3. **A line points at what the viewer has already seen or heard.** Put the object, event or
   question on screen before the line that answers it. A payoff resting on a prop detail
   (a title, a volume number) needs that detail legible and held.
4. **Count the beats against the seconds.** Two or three seconds carry one action. A line's
   length comes from its syllables, never from the shot's length; board writes print lines
   longer than their shot, and shots whose English action holds more movement than their
   seconds (a rough verb and step count). A walk the edit can skip belongs to the cut.
5. **Carry state across calls.** Each shot opens with the previous shot's result unless a
   time jump or deliberate reveal explains the change. Match the hands, posture, screen
   positions and props. On older boards that group several shots per call, check part joins too.

**Start a new generated board in shot video version 2.** Read [continuous shots](references/scenes-schema.md#continuous-shots) and use `storyboard_sequence`, then `storyboard_scene` with `shotVideoVersion: 2` and `scenes: []` before adding shots. Write the scenes in the next call. Keep existing boards on their recorded version. On both shot-video versions the shot owns its camera work, pictures and prompt. The scene camera rows, part splitting, scene prompts and shared frame instructions here apply only to boards without the marker.
**Legacy scene camera plans.** On boards without `shotVideoVersion`, record the vantage, trigger, path and landing in `directionDefaults.cameraPolicy`. List full and micro moves in `cameraMoves`, held beats and reasons in `cameraHolds`, and the remainder in `cameraRest` (`locked` or `unset`). Use `sceneCameraVersion: 2` for those states. See [camera direction](references/shot-boundaries.md#direct-a-scene-camera-move).

Decide whether and where the scene's stillness breaks. If a micro move wins that comparison, place it as in [Move](references/directing-grammar.md#4-move--what-the-camera-does-while-the-shot-runs-generated-video). Keep words to read on screen and a repeated composition still. A full move during speech needs an action cue, a visible discovery and an end mark. Keep the mouth legible through the last syllable. In `cameraPolicy` write an edit as "cut to" and keep travel verbs such as move, descend and open wide for a listed move (`camera_policy_motion_words`).

**Name the deciding change before grouping shots.** For each turn decide whose face, hand, body, object or empty place shows the change, what causes it and what may recede. Then choose the runs and sizes in which [that change wins the frame](references/directing-grammar.md#the-deciding-change-wins-the-frame). Count each face's own share of the frame, not the shot's label: a person in depth is as small as they look. When an expression carries the change and its face stays well below the `mcu` share, compare a landing, another angle and a cut before keeping the shared run, even while the talk is continuous.

**Minimize video calls before writing shot cards.** Group the whole performance at one place and camera into the fewest continuous runs that fit the route and let every deciding change win its frame, up to and including `min(14 s, route maxSeconds)`. Assign one shot ID, opening image and prompt per run. Put the changing poses, subjects, handled props, listener reactions and results in ordered reference images and `moments` (with `bystanders` / `backgroundAction` for surrounding people). Preserve speech order and speaker identity. A new state ID or guide is not a cut. Before saving viewer-intent shot stubs or proposing a shot count (including in chat), time the exact spoken lines and overlapping reactions — lock lines in `pictureBeats[].sourceSpeech` or run `plan-shot-runs.js` against the active project/episode route — and inspect `shot_composition_preview.routeTiming` and `findings` (`shot_merge_candidate`, `fragmented_exchange_review`, `uniform_duration_guess`, `shot_over_route_limit`, `route_limit_unverified`). Never divide total runtime by an assumed average shot length (for example guessing 5 shots for 45 s) or apply a shot-count quota. Keep reactions, props and bystanders in the run while the deciding change wins the frame. Keep a cut when the shared view hides that change, makes it illegible (such as a small printed date) or leaves it smaller than a competing face or action, spoils a reveal, crosses time/place, or hits a verified route duration or voice limit, and state that constraint in `boundaryBefore.keepCutReason`. Resolve `shot_merge_candidate` before making images, and re-check `boundaryReview` after `shot_dialogue`. When revising a split draft, [preserve the performance](references/shot-boundaries.md#preserve-the-performance-when-changing-boundaries).

**Save viewer intent before direction.** Write the story and its scene facts first. In a separate `storyboard_shot` call save each generated shot with only scene, place, summary, `feel` (what the viewer expects and what changes that feeling) and `info` (what they learn, from which cue and before or after whom). Read the saved IDs and board hash. Use those IDs in the next composition preview and write. Save any change to feel or info alone, then reconsider framing and performance before making new media. When the same complete setup best serves the revised intention, explain that choice in a fresh `why`. On an old board, save intent first and direct the shot again. Keep the emotional charge that the scene needs. Compare a hold and a move. When the turn rests on news, name before choosing the opening frame the picture that shows the news, the picture where the person changes, and who learns it first. Explain in `why` which opening size makes the cue legible without giving away the next beat. Derive `size`, `why`, `angle` and `cameraWork` together from `feel` and `info` using [the opening cue and viewer response](references/directing-grammar.md#choose-the-opening-size) and [angle grammar](references/directing-grammar.md#3-angle-the-seat-you-give-the-audience). Inspect `shot_composition_preview.directingGuides` and findings (`shot_size_intent`, `shot_depth_intent`, `moment_coverage_conflict`, `emotion_shift_cut_review`, `cross_scene_setup_repeat`, `cycle_camera_flatline`) alongside the preview's `groups[].size`, `groups[].angle`, closing crop and neighboring scenes in the same sequence. Do not lock consecutive single-shot scenes across a sequence at eye level in similar medium/full sizes when `feel`/`info` shifts or reaches an emotional turn: step closer (`mcu`/`cu` even on an intentional `camera.static` hold — never add unmotivated motion for a quota), change camera height, shift depth/focus, motivate a reframe, or split a justified `reaction`/`insert` cut. When a recurring/parallel fixed frame across scenes is deliberate, state that formal callback explicitly in `cameraWork.reason` and `shot.why`. Resolve consequential preview and `cameraAdvice` conflicts before saving. At `shot_icons`, commit `angle` alongside the opening subject and crop, explaining any non-eye height in `view.reason` and reconciling conflicting angle technique selections. Revise size, angle, any chosen depth and reasons together if staging changes the choice. Give `landing.subject` and `landing.crop` in English for the last visible composition. Reconcile them with the final moment and the end guide. For a move, specify the trigger, target, route, arrival and speed relative to the action. For a hold, describe the change inside the frame. Check the cut into the next shot.

Read `directingGuides[shotId].basis` even for an explicit size. Use the episode's video type as context. For drama, identify the viewer's first discovery, whose face or gesture carries it, and what must remain hidden. For physical action, let the movement set the minimum visible area at each instant. Show the gap on a miss, support on a solo move, and both cause and effect on contact. Return to the viewer's response for a reaction. Keep detail inserts specific. Compare the sharp subject with the opening crop even when no `view` is saved. Recheck any existing reference against the newly saved intent before binding it.

When the basis offers `alternatives`, answer both questions from the first visible change. Choose the frame where the deciding change wins and let the other cues recede. A reaction can be an empty chair or a hand that stops. Put a later reveal in its own moment. Mark each essential read with its window and check that instant's subject and crop before moving on.

Read the ordered `visible` actions without `why`. Can a viewer tell what changed? For a reciprocal gesture, stage both the offer and the response with readable sightlines. When recognition follows a physical threat, show where the gaze lands and which gesture distinguishes recognition from alarm. Trace the camera path against the actors' turns so the decisive face remains visible at the landing.

For each opening and guide, [direct the visible evidence, focus and acting at this instant](references/screen-layout.md#direct-what-the-viewer-notices-at-each-mark). Write `guideFrames[].imageDirection` when the shot has several discoveries, a change of expression or a focus shift. Review the projected people, prop grips and set landmarks at that camera before handing off.

**Omit depth by default on live-action shots.** First ask what the viewer would lose if the whole action remained naturally readable. If the answer is nothing, skip optical direction. Never copy a `recommendedDepth` suggestion straight into a shot. It is an option for the director to evaluate against the [emotional cue and staging](references/directing-grammar.md#l11--deep-focus-and-shallow-depth-of-field). When `camera_depth_overuse` appears, review the whole board and remove repeated defaults. Leave `shot.depth`, guide focus and scene depth policy unset. A close-up, insert, reaction or group shot alone never calls for blur. Only direct focus when it controls a reveal, isolates an essential cue or keeps distinct planes readable together. In those cases use the visible cue in `feel`, the discovery order in `info` and the staged distances to choose `shot_icons.depth`, checking `shot_depth_intent` and `directingGuides[].opening.depthHint`. Name what reads simultaneously at the start, what stays soft and what the viewer must read at the end. Name visible details such as an offered palm and a fading smile. Keep shot sizes, titles and action descriptions out of the focus fields. Choose `moderate` to hold an expression and a moving hand together with gentle separation from the distant background. Use one sharp plane (`shallow`) when the viewer should stay on an intimate facial reaction or share a character's limited knowledge. Keep several named planes sharp (`deep`) when the viewer must compare actions, read surrounding emptiness or spatial distance, or notice a background cue first — do not blur a required background/spatial cue with shallow focus unless a `camera.rack-focus` shift reveals it on cue. Two subjects at the same distance can share a shallow plane. A fixed camera can still change focus. If an action or sound changes what the viewer should notice, keep the opening plane in `depth.focus` and set `shot_icons.focus` with `id:"camera.rack-focus"`, `reason`, `from`, `to` and the English trigger `on`. Give the receiving moment a `readWindow` after the trigger and a guide showing the settled plane. Use `depth.reason` to explain the choice in English. Recheck it after changes to blocking, `feel` or `info`. See [depth of field](references/scenes-schema.md#depth-of-field-shotdepth-l11) for examples.

**On a shot-video board each shot states its own camera work.** Both versions use one call per shot by default. Version 2 can pair adjacent H3 setups as described under [paired camera setups](../generate-cut-videos/SKILL.md#paired-camera-setups). Start new generated boards with `storyboard_scene {shotVideoVersion: 2, scenes: []}` before adding shots. The scene keeps `cameraPolicy` and the other policies in words and has no `cameraMoves`, `cameraHolds`, `cameraRest`, parts or opening picture. Set every generated shot's camera work with `shot_icons` `move`: a full move (`id`, `on`, `target`, `path`, `end`), a micro move (`amplitude:"micro"`), or `{id:"camera.static", reason}` with the reason the audience stays in the frame; a hold without its reason is refused (`shot_camera_work`). Decide the scene's cameras together, in playback order: [find the change the stillness has been waiting for](references/directing-grammar.md#4-move--what-the-camera-does-while-the-shot-runs-generated-video), then write each shot. Nothing is left to the model, and `shot_icons` refuses a generated shot it touches that has none (`shot_camera_required`). `shot_image` draws no picture of a scene that still has a generated shot without camera work (`shot_camera_required`). After that it waits, as on any tracked board, for the completed storyboard stage, the scene's staging sheet and its `ready` camera review (`authoring_out_of_order`, `blender_previz_required`, `camera_review_required`). The picture of a generated shot is its own start image, a later composition of the same shot is one of its guide frames, and a scene frame or an end image of a generated shot is refused (`shot_video_owner`). The shots of one scene join on straight cuts, so a transition written between two of them is refused; the scene's `exitTransition` carries the edit after its last shot. Write the shot's three states and, once its start image is drawn, its opening positions with `shot_prompt`, and its start image and reference pictures on the card. Type no length for a line: the shot's call is sized from its lines, `duration` states only a staged action that runs longer, and `duration: null` removes a typed length. Every take is at least the model's shortest clip (5.17 s on gateway H3), so write each shot's action and closing state to fill it: what happens before the line, the line, what follows it and a state that can be held. A staged shot's start image is painted over its staged frame, so name on the card everyone that frame shows (`characters`, `bystanders`, or `extras` in words past four) and write for a person seen from behind what a back can show. The review page shows a shot's attributes in three rows (camera, acting, call), a model's picture slots on each shot, and where the requested length comes from. Where this skill says a scene or part carries a prompt, parts, pacing (`h3Pacing`), an opening or ending picture, opening positions, `referenceContinuity` or camera rows, it describes a board without the marker; a shot-video scene has none of them, and each shot states its own start image, positions, states, camera work and, where it needs one, a longer staged length or a prompt ([Shot video](references/scenes-schema.md#shot-video-storyshotvideoversion-1)).

Bind a moving picture beat to one shot. For a full move write guide frames on that shot with `cameraAnchor:"start"`, optional `"via"` rows, and `"end"`. A micro dolly draws nothing more: its second composition is cropped from the shot picture by `scale` (1.01 to 1.10 pushes in, 0.90 to 0.99 pulls back), a push-in landing on the crop and a pull-back opening on it. A scene's first shot with no picture of its own is cropped from the scene opening. A one-shot take on a model with a last-frame input sends both as its first and last frame. H3, Seedance reference and Higgsfield scenes read them as the move's start and end references. GenAI scene mode on LTX takes one picture per shot, so the crop stays on the board and the move travels in words. Mark a waypoint when a turn, occlusion or reveal would otherwise leave the route ambiguous. Describe gestures, changes in light and the final prop state in the video direction of a held shot. A new camera setup gets a cut. Start, via and end pictures stay in the same shot with one performance and its original speech. See the [director’s tool example](references/shot-boundaries.md#direct-a-scene-camera-move). Before prompt authoring, follow the [independent scene camera check](../review-camera/SKILL.md#before-authoring-prompts).

**Plan the pictures before timing the scene.** For every new story scene, work from the scenario with its ending hidden at the point the viewer first encounters it. At each consequential change, ask what the person noticed, what made the first option fail or the choice possible, and what the next person saw that made them react. Name the physical evidence: where the object came from, who holds it, the landmark that stays put across a move, or the same posture on either side of a time cut. Only include questions this scene raises. A legible held composition can carry a cause and its reaction together. An intended ellipsis can land on a changed state; preserve the mystery and cue the place or time. For a one-take, plan one opening picture and put later changes in its action and ordered guides.

**Plan the continuous performance before counting shots.** Read the full exchange or report first. Time the exact lines, pauses, concurrent action and final hold before assigning shot IDs or lengths (`plan-shot-runs.js` for inline proposals or pre-board drafts; `shot_composition_preview` with `sourceSpeech`/`narration` on a board). A new fact, prop gesture, startled listener reaction, bystander glance, reference image or change on a screen is by default a moment or concurrent action within the same camera run, not a separate cutaway card. The reaction or object that carries the turn is the exception: give it the view where it wins the frame. For a continuous presenter, keep the presentation framing and place the successive news pictures in order. Split at a natural clause or action boundary before the verified route limit (at most 14 seconds, or lower when `routeTiming.effectiveMaxSeconds` / `video_catalog` says so). Preserve every required picture, line and speaker. Do not pad each picture to a preset duration or guess shot counts from average clip lengths. Check `shot_run_review` and `fragmented_exchange_review` in `shot_composition_preview` and rehearse the proposed run before issuing prompts. Keep a cut for the deciding change, a reveal, or a change of time or place that cannot be staged continuously.

For adjacent action and response at one location in continuous time, default to **one shot and one prompt** when the performed total fits 14 seconds and the selected route. Check across scene boundaries too. Rehearse the shared angle, including an over-the-shoulder view, and check that the consequence still wins the frame there. Restage the opening, moments, sound and camera together. Preserve every locked line, its source and the correct speaker. A second camera position alone does not justify a split. For a necessary cut name the hidden or upstaged change or the production constraint in the incoming `boundaryBefore.keepCutReason`. Preserve time jumps, reveals, source footage and intentional changes of place.

Mark decisive evidence with `moments[].requiresRead: true` and give it an ordered `moments[].readWindow` with `start` and `end` in untrimmed shot seconds. Rehearse the prior state, visible trigger, changed state and reaction at normal speed before allocating the shot. Concurrent evidence may overlap. A pose sample records a point, not a visible interval. Keep these times out of the generator prompt. Check the shortest proposed cut as a first-time viewer. If it loses the first clue or reaction, lengthen the shot and revise the sequence target.

Compare an uninterrupted view with each proposed cut. Keep one camera run up to and including 14 seconds in one shot, even as the lens moves, a new speaker replies or a visible action changes phase. Record `boundaryBefore.kind` and the concrete `reason`. Start at `scene_start`. Use `setup_cut` for a new setup, `time_cut` for an ellipsis, `editorial_cut` for a deliberate reveal or reaction, and `duration_cut` after a complete action or thought when the pair would exceed 14 seconds. Resolve unknown lengths before confirmation. Count speech and action in performance order, including overlaps. Retain each locked `sourceSpeech` span in order. A model's longer minimum clip adds editing room.

Write the necessary visible states in viewing order as `storyboard_scene.scenes[].pictureBeats`. Each has a stable scene-local `key`, a `summary` in the story language and an English `opening` that can be photographed in one instant. For example, a jammed clock already running after a cut skips the discovery that motivated the repair. Show the stopped hands, the loose battery visible as the owner opens the back, then the hands moving again with the battery seated. A clock shown ticking over an intentional overnight cut needs only the time cue. Choose each picture for a visible change.

For each shot write `cameraWork` and ordered `moments`. Map each moment to its `beatKey` and give it an ID, English `visible` state, short local `caption` and `pictureNeed`. The first is `opening`. Give a decisive change and its result `required` pictures. Use `optional` or `none` for subtler changes. Label a different-angle body reference `referenceUse: "pose"`. Show the same face, outfit and any already held prop from the opening. Submit the scene's complete proposed shots as `draft` to `shot_composition_preview` with `path`, `sceneNo` and the current `expectedSha256`. Inspect the proposed joins and required images. Once ready, send the same rows as `shots`, that hash, `proposalId` and `completeScene` to `storyboard_shot`. Check `storyboard_read.pictureCoverage`. Missing beats need a placement. Only legacy plans can fill empty shots automatically. Read `video_catalog` and resolve picture and voice limits before drawing.

Carry each keyed action or line into `pictureBeats[].scenarioEvents` on the picture
where the audience first sees or hears it. Keep actions that play in one take
together in performance order. Before the first shot image, read
`storyboard_read.scenarioContinuity` alongside `pictureCoverage`. Follow each
prerequisite to its planned picture and shot. Check the shot's actual action or
spoken words with the summaries hidden. If a reason exists only in the notes,
stage it in the shot. If the scenario itself skips the reason, repair it there
before adding a picture. See the [scenario event example](references/character-scenarios.md#complete-scenes-before-shots).

Compare the current scenario with the board using `check-story.js <storyboard> --compare`.
It lists missing, changed, repeated or reordered words from the native soundtrack, including unkeyed scenario events.
A line may span shots. Check the visible rule, object custody and the time someone learned a fact against the performed action as well.
Have the cold reader distinguish what a test proves from what a later admission establishes. Restore any condition or fallback behind a character's decision.

Read the last shot of each sequence into the first shot of the next. Keep a discovery with the face, answer or reaction that pays it.
A time jump opening another story can have its own sequence. If a dramatic turn falls inside an existing shooting scene,
set the next sequence's `fromShot` to its first stable shot ID. The review page shows the editorial ranges and retains the shooting scenes and their takes.
Read the action under each production part title and correct old titles after shifting a beat.
Read the planned scene totals in `check-story.js --frames` across the full episode. For a lengthy conversation or a replay after the apparent ending, identify the first frame that gives the viewer new information and what changes during each line. Put playable evidence alongside the words where possible. Check recorded delivery and leave room for the listener before shortening the part.

Before delivery, give one fresh reader the [cold read](#6-validate-and-deliver-the-plan-honestly).

Group the event before timing it. Read the last action or line of one proposed scene directly into the opening of the next. Does the opening complete the action, answer the line or show its immediate consequence? In a new outline, keep that exchange in one scene. A reverse angle or an insert can start a shot within it. On version 2, keep lyrics and speaker changes in the current shot while the camera run continues within 14 seconds. Start another scene when the story moves to a different time, filming place or event. A recurring routine may use a short montage with a visible cue for elapsed time. On production GenAI, each pinned voice needs its speaker’s picture. Silent people and bystanders appear in the shot pictures. Voice-over and separately mixed narration need no video identity. The [storyboard writer](references/split-reference-scenes.js) reports voice limits and keeps the shots in their authored scene. Report duration limits the same way.

The inputs one model call takes (H3 `referenceContinuity`, speakers and their pictures, shot composition images, per-model limits) are in [scene video inputs](references/scene-video-inputs.md). Read it before writing `storyboard_scene.videoDirection`.

**Story language (user directive, 2026-11-18).** Write the synopsis, scenario, story
sentences, summaries and lines in one language: the one the user names for this episode,
else the saved `languages.speech`, else the language the channel already works in
(`profile.md`, the cast's `tts.language`, earlier episodes), else the language the user
wrote the request in. Pass it to the first `storyboard_sequence` as `language`; the board keeps
it as `STORY.language`, and a resumed board stays in the language it is written in. English, Chinese, Japanese, Spanish, French, German,
Vietnamese and Korean have line timing. Talk to the user in their language even when the
story's is another. Follow [story language and review translations](references/review-localization.md);
the floating story language selector reads a separate translation file and never changes
spoken source.

For synopsis recommendations, read the channel's continuity contract and prior research first.
For an anthology, choose material before assigning episode roles; do not inherit a prior
episode's relationships or personalities. For a serial, read its established cast and world.
In either case, deliver the requested prose without creating an episode, changing canon or generating
assets. Follow [material research](references/story-material-research.md) before choosing
new story material and [story interest](references/story-interest.md) from the synopsis
onward. A scenario develops complete scenes; a storyboard additionally delivers the shared
review HTML. Keep that scope distinction when the user asks to make a story more gripping.

After drafting or revising a synopsis, complete the **required
[reality check](references/synopsis-reality-check.md)** before presenting it or developing
scenes. Apply the findings to the prose and show the sources and any unresolved points.
Before drafting, apply the selected [hook factors for the format](references/hook-factor-authoring.md) to the synopsis and again to the performed storyboard. For each candidate, choose one [primary hook](references/opening-hook-types.json),
validate it with `scenario_check` and run the [three-second opening review](references/opening-review.md)
on the finished prose. Include the type, current receipt and findings in a synopsis-only handoff.
If the central event still depends on an unverified assumption, present it as provisional and stop before
detailed scenes or production.

For every new or substantially revised synopsis and board, apply
[episode anticipation](references/episode-anticipation.md). Build a specific opening promise,
changing expectations, an earned payoff and an observable response into the actual story.
When a relationship turns, [try the scene from the recipient's side](references/episode-anticipation.md#the-recipients-choice)
while drafting the synopsis. Carry the chosen action into the scene even when no separate interest review is requested.
Read the synopsis up to each consequential event before looking ahead. Name a
specific question or plausible guess the preceding cue supports. Remove that cue:
if the inference or next choice still works exactly as before, inspect the repetition.
Carry overlapping questions and partial answers as long as new evidence sustains them.
Read the channel's chosen opening format. When it calls for a provocative opening and
rewind, follow the reference's opening procedure: consequential event, recipient reaction,
clear earlier-time cue, enacted context and one catch-up into new action. Preserve held
motives and the channel's text policy; the opening incident need not reveal the ending.
When the episode makes a claim instead of resolving a relationship (explainer, tutorial,
review, advertisement), follow the reference's claim-led section: one result promised in the
viewer's words and said aloud, proof the viewer can check on screen, then someone using it.
**Opening by format and platform (user directive, 2026-11-18):** then place that promise with
[opening by format](references/opening-by-format.md). Read the board `FORMAT` and the enabled
SNS platforms first. Short-form gets one opening for every platform, built for the earliest
window (Reels, 3 s): the first frame shows the subject already changed or mid-action and the
promise is complete by about 3 s. Long-form decides its title and thumbnail first; the first
7 s confirm them and the next 20 s open a bigger question. Record the plan with
`storyboard_sequence` `opening`. The first sequence inherits `primaryHookType` from the
selected scenario. On a direct board, supply the type with that first write.

For a numbered story series, choose the episode's public headline when writing the first
sequence. Save its number, one editorial type and the thumbnail cue with `storyboard_sequence.titlePlan`.
Use the [numbered title template](references/storyboard-template.md#numbered-episode-titles).
The approval page and the cover read the same plan. For long-form it supplies the title.

**Clichés (user directive, 2026-11-18).** A drama, comedy or romance episode uses researched
clichés as story material by default. While casting, writing the synopsis and writing scenes,
name what the story is missing, ask `cliches.js pick` for candidates that do that job, keep
what earns its place, move one property of it and record it with `story_cliche`, so the
review page shows it. Every other type gets a recommendation with the scenario, and a cliché
enters the story only when the user picks it. Follow [cliché use](references/cliche-use.md)
for the mode, the needs, the half step, what stays out by default and the record. None is a
valid decision; this is writing guidance, not a score.

**Production order (user directive, 2026-10-31):** Follow [production order](../_shared/production-workflow.md).
The story tools enforce story order and cast readiness. Context, camera, image and video
reviews of the full episode run on request. As soon as a scene has its directed shots, run [compose-blender](../compose-blender/SKILL.md), including for storyboard-only delivery. Render the Blender staging stills and contact sheets (`clips:"none"`) and return them with the board and review page; render optional previz video (`clips:"all"` / `"moves"`) only when the user explicitly requests it, concurrently per shot in separate sessions on v2 boards. The [seven steps](../_shared/production-workflow.md#the-seven-steps-of-an-episode-user-directive-2026-12-27) say what comes before and after it. This skill writes the story, each shot's
characters and lines and its icon attributes; [generate-cut-images](../generate-cut-images/SKILL.md)
and [generate-cut-videos](../generate-cut-videos/SKILL.md) make the images, prompts and
approved videos.


For saved GenAI selections, use [GenAI operation selection](../_shared/astra-genai.md)
while preparing sheets and shots. Plan img2img for whole-image changes, inpaint for
local corrections and LTX MSR when that model binds a character to their speaking voice. A silent scene can use image2video. For a thought, set `voiceoverKind:"inner_thought"` in `shot_dialogue` and give the selected native-soundtrack video operation the thinking character’s exact words, voice reference and delivery.
Record the source, mask or numbered reference roles and the intended operation. The review shows the primary input as T2V, I2V, A2V or V2V. Open the icon to inspect LTX MSR conditioning on a saved request.
MSR references are not first/last frames. Preserve the GPT Image 2 rule for readable
text; do not generate assets merely to test a planning choice.

## Pressure and payoff

On every new or substantially revised story-led synopsis or board, apply
[story intensity](../story-intensity/SKILL.md) and [story catharsis](../story-catharsis/SKILL.md)
during authoring, and add [story emotion](../story-emotion/SKILL.md) when the episode aims for
moving bonds, loss or quiet reinterpretation. Before writing the synopsis, identify the conflict
already present and the change the viewer is waiting to see. Call `mcp__social-flow__story_intensity_plan`
for the pressure, `mcp__social-flow__story_catharsis_plan` for the expected payoff, and
`mcp__social-flow__story_emotion_plan` when emotional resonance drives the turn
(use their paired plugin forms in a marketplace install). Compare alternatives when a device
depends on an unmotivated choice, a convenient rescue or a louder version of the same event.
Write the strongest fitting change into the synopsis and the visible setup, choice,
consequence and response into the actual scenes and shots. Revisit these choices when moving
a synopsis to a board or substantially revising the causal sequence. Use `sequence.question`,
`sequence.payoff` and scene turns already in the board. User tone, canon and factual evidence
set the bounds. For quiet or claim-led work, use its actual discovery, constraint or proof.
This pass is authoring guidance and carries no approval, score or stored-plan requirement.

## Required authoring and delivery order

First complete project setup and follow [production order](../_shared/production-workflow.md).
Prepare characters with text (`character_manage`) and images (`character_panel`) → present the scenario → write the story
(sequences → scenes → shot stories) → set each shot's characters and each character's lines →
set each shot's icon attributes → build the sets and props in Blender → render the staging stills and contact sheets (`clips:"none"`) → edit the board from the sheets (render optional previz video only if requested) → check the real looks of outfits, props and backgrounds (including real place panels for every filmed zone) → set the scene’s shared axis and lighting before drawing the shot openings with `shot_image`. For `videoPromptScope:"shot"`, direct each shot’s camera, opening positions, action and closing state. A new setup starts a shot. Keep an uninterrupted move and its guides together. Only legacy `scene_or_part` boards use shared opening and ending frames, `videoDirection.durationSeconds` or H3 pacing. Export the bundled review template. Obtain the user's approval with `video_approve` before generating video.
Scenario presentation is a progress update, not an approval request. In an interactive
session, show the premise, characters, causal sequence, ending and selection reason before
writing the detailed board. For story-led work also state the question the viewer waits on
to the end and, when the order of telling differs from the order of events, why. For
claim-led work state the promised result and the scene that proves it. Name the clichés the story
uses and what each one changes; on a type that only recommends them, list the ones you recommend,
which wait for the user's pick ([cliché use](references/cliche-use.md#6-recommend-then-apply-what-the-user-picks)). Continue unless the user requested selection/approval first;
in that case wait for their answer. For an unattended run, save the same preview in
`scenario.md` and include it in the run report. Do not invent a user approval.

Deliver the shared storyboard HTML and the Blender contact sheets (plus an optional previz movie only when explicitly requested). Keep review movies local. Follow [action references by model](references/action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes.
Read [storyboard design](references/storyboard-design.md), generate with
`node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/storyboard-html.js" "<episodeDir>/storyboard"`
after changes. Use `--episode-only` for one episode. This also refreshes the storyboard list and channel home. Repeat with `--check` to check all three pages. Open `storyboards/index.html`, verify the title, format and episode count, then follow the card to the episode. Storyboard shows directed shots, pictures, dialogue and playback. Keep image and video prompts, including take wording and revisions, in Prompt. Check that a prompt links back to the right shot. Explicit text-only or scenario-only requests stop at that scope.

The coordinator sends each assigned author the resolved path of this skill and the
relevant sheet/design references. Relay the writer's preview and reality-check
findings before detailed shot work. Give the director the verified story and asset
paths. Collect independent reviews from the read-only `storyboard-reviewer`.

Save episode files under `data/<channel>/episodes/<topic>/`.
Before choosing duration or camera movement, [write the performance](references/action-direction.md#write-the-performance-before-the-prompt). For staged interaction on a v2 board, use `moments[].actionCue` for the visible response and lasting consequence. If the shot grows longer, restage its events and update any authored timing. Do not lengthen a reaction just to fill the shot. For `action_gap` or `action_tempo_review`, read the flagged moment in context. Keep intentional holds and speed choices when the story calls for them.

For a fight, chase, sports play or other staged contact, set `videoDirection.stagedAction: true` on the scene and plan each exchange in `pictureBeats` as a `start`, a `change` and a `reaction` beat with `action: {exchange, phase}`. On version 2, give each phase a distinct required picture in `moments` on the same shot when the camera continues within 14 seconds. Start a new shot at a real boundary. Legacy boards use a separate shot and opening picture for each phase. Set `videoDirection.stagedAction` to `false` for other scenes. Every new scene needs this decision. Read `storyboard_read.actionCoverage` for the shot and picture of every phase. Apply [fight staging](references/action-direction.md#stage-a-fictional-fight) when planning the action, reference pictures and camera.
The review derives camera icons, cut connections and planned length bars from existing shot fields.
For related cuts, use [shot continuity](references/shot-continuity.md): stage concrete
opening/closing poses and shared blocking before choosing source images. Keep dependent
actions connected; a source still depicts the opening instant, not the completed action.
Set the scene's fixed spatial relationships and camera side in `storyboard_scene.directionDefaults`
before composing the first shot. Name seats or standing marks, facing, eyelines and a fixed
landmark. Check each shot's own view against that layout. Establish or make that arrangement
legible at the first opportunity without forcing an establishing shot on a tight opening.
Give `lighting` the scene's one usual light, and a shot that opens in another light its own
`shot_icons.light` ([lighting direction](references/lighting-direction.md)).

Read [automation guidance](../_shared/automation-guidance.md) and
[character-led scenarios](references/character-scenarios.md). They define the active
new-episode workflow below. Use `scenario-v2` and `story-v2` for new work.
For dramatic characters, read [character depth](references/character-depth.md) before
choosing the scenario. Connect competing priorities and relationship-specific behavior
to choices and consequences, then preserve that evidence in scenes and shots. Apply the
same guidance to scenario-only work; do not add a subplot to an explainer narrator.
Only a resumed unversioned or story-v1 episode uses
[legacy authoring](references/legacy-authoring.md); do not load that file for new work
or silently migrate an approved board. The old narration-only workflow, fixed runtime,
shot quotas and seven-item writing formula do not apply to new stories.

The order is **causal story → complete scenes → audience comprehension → shots and
staging → action/speech timing → production handoff**. A vertical canvas does not set
runtime. Do not open with a target duration, shot count or one-line-per-shot allocation.
Preserve explicit user limits, approved spending and actual adapter constraints.
This skill authors the plans; use produce for authorized media at each visual stage.
Stop at the requested artifact without bypassing required earlier stages.

### Record direction at the level where it changes

| Level | Attributes to set |
|---|---|
| Episode and sequence | Format, language, visual style, cast and reusable assets, sequence purpose, question, payoff and scene order. |
| Scene | Production medium, viewer purpose and reason in `scenes[].render`, place, time, event, dramatic turn, attention and reveal order, shared geography, screen axis, motivated light, camera policy and optional default move, depth and lens intent, listening perspective, cast opening positions, sound bed and score decision. Use `storyboard_scene.directionDefaults` for recurring direction. |
| Shot | Subject and physical scale, crop, viewpoint, camera height, participant arrangement, editorial function, composition, gaze, blocking, local changes of light or continuity, move or hold, optional optical depth and focus subjects, optional lens/stop/distance, sound changes, cast, dialogue, opening and closing states. Set the join on the incoming shot. |
| Within the shot | An action, sound or line can cue a move, focus pull, performance or audience effect. Use `move.on` and `focus.on` for triggers. Use the timeline for exact frames when necessary. |
| Generation request | Model, operation, reference slots, output settings, compiled prompt, approval and receipt belong to the production plan. |

For version 2 on gateway H3, preview [paired camera setups](../generate-cut-videos/SKILL.md#paired-camera-setups)
after staging the guides. Keep camera review and shot pictures per shot. If the director requests grouping,
apply feasible pairs, export the episode review and inspect the pair labels. Hand off each applied part once.
The model compiles paired prompts from both shots. Preserve the original cut on any excluded or unfinished pair.

Read `storyboard_read.videoPromptScope` at handoff. On `shot` boards, write a draft with `prompt_write` for each unpaired row in `prompt_read.videoPrompts`. Use the same shot ID as `part` in `video_plan`. For each entry in `prompt_read.cameraGroups`, pass its shared `part` once to `video_plan`. Check both numbered paragraphs and their own guide pictures.

**Legacy calls (`scene_or_part` only).** For gateway H3, save the bridge and groups in `referenceContinuity` and the action, opening angle, camera path and landing on each shot. Inspect its section in the compiled `args.prompt`. For adapters that accept a complete scene prompt, have the implementer save it with `prompt_write` with changes of action, camera or speaker at the relevant shot. Use `storyboard_scene.split` only when the user requests a new story boundary. Pass the first shot ID of the second scene, give each scene its own complete prompt and plan each once. A model limit is not a story boundary: give the scene `parts` and plan each part with `video_plan` `part` (A, B…). The scene's own `videoDirection` directs part A; each later part carries its own prompt, `referenceContinuity`, `h3Pacing` or audio on `parts[].videoDirection` and inherits the scene's other direction. Give a face and its voice the same cast ID. Use `{mina.face}` or `{mina.voice}` only for references the operation can send. Once the scene's images and samples are ready, run `video_plan` with `episode`, `sceneNo`, `requestId` and `wholeScene:true`. Without an edit the planner composes the model-specific scene. Inspect `args.prompt`, `promptTemplate` and the submitted reference order. Save any revision on the scene and preview it by planning the scene again. Approve and execute the reviewed plan ID. If the route cannot render the complete scene in one call, generate it in parts; report a limit parts cannot meet, such as a one-take or a single shot longer than one call.

For a legacy shared call, show the text once in Prompt under its scene or part. Keep the ordered shots and available playback in Storyboard. Keep the request ID with each take. The saved plan records the planned wording. A matching gateway request file supplies the submitted wording. For manually attached edits, record which source take supplied the prompt and identify any text recovered from a generation script.


## 1. Reuse the project's choices and shared cast

Read the channel profile and project settings. Follow [project initialization](../project-init/SKILL.md)
and [model settings](../_shared/model-settings.md) for missing preferences only; reuse the
saved genre, visual style, model, production ratio, output format and voice choices.
Check the channel's storyboard list before creating an episode. Reuse the original topic for edits and retakes. Call `project_manage episode` or its CLI and preserve the snapshot. On `episode_exists`, use the reported topic and read that board before editing. Keep requested experiments under the original episode's `.work/` directory.
A resumed board retains its choices. Complete missing project settings before any authoring, including text-only drafts.
Never fabricate authorization or a supported model.

Use `capability_status` before planning a model-dependent handoff. The selected directory
models control provider choice; host-tool availability alone does not replace them.
[Video types](../_shared/video-types.md) guide expression, not mandatory dialogue or narration.
Keep canvas selection separate from length: `window.FORMAT` remains the renderer identifier
(`shorts-9x16` or `youtube-long-16x9`), not an instruction to write to its historical bands.

Follow [character preparation](../channel/references/character-identity.md#prepare-the-shared-sheet-before-episode-authoring).
Read actual identities, export shared sheets and snapshot the characters this episode may use in
`cast.json` (`id` and `source`, the path to their `identity.md`; `"voiceOnly": true` for a narrator
who is never seen). Complete all four panels (`face`, `front`, `side`, `back`) for every new
non-`voiceOnly` character before text authoring, text-only requests included: `storyboard_sequence`
refuses to start the episode board until every non-`voiceOnly` entry has its identity and at least
its face, front and back panels (`cast_required`, `cast_source_missing`, `character_panel_missing`),
warns (`character_side_missing`) when an existing sheet lacks `side`, and `shot_image` asks the user
whether to complete `side` or continue (`character_sheet_incomplete`). Cast only needed people, with specific wants and distinct speech;
select a narrator only when the expression needs one. Do not invent existing IDs or voices.
When the episode applies clichés, a character type is chosen here with the cast, not after the
story is settled ([cliché use](references/cliche-use.md#3-three-places-in-the-writing-order)).
Before the shot images, complete the three sheet categories using
[asset sheet preparation](references/asset-sheets.md). This includes one-off characters,
story-relevant props and every background/location, not only recurring assets. Reuse actual
existing sheets. After the text storyboard, research and register the props and backgrounds and build them in Blender. Draw their photoreal pictures once the owner accepts the staged board and contact sheets, before any `shot_image`. Search for, save and inspect at least three distinct real images per prop, costume and
location **before registration**. If no plugin or host search exists, read the episode's
`assetSearch` decision and ask once if unresolved. Follow [prop research](references/prop-research.md)
for consent, sources and visual verification. Read `storyboard_read` at `level:"assets"` to
review each shot, link visible sheets, track payments and outfit changes and record the current
`visual.assetReview.basis` before generation. Resolve one [whole Blender set](references/whole-location-sets.md) for
each physical site before staging. Design the complete location from research, including
areas outside this episode. Inspect the plan, all reverses and close detail in the rendered
master. Repair weak areas and review again. Before `shot_image`, save for each filmed zone the matching
front and reverse panels in `SB_DOC.locations` as `<zone>-front` and `<zone>-back`. Set each shot's
`shot_icons.backgroundView` from that layout so `shot_image` uses the matching panel;
follow [asset sheets](references/asset-sheets.md). Missing images are
reported and do not authorize paid generation; a missing real-object reference holds the affected image. Do not proceed with an applicable sheet category silently omitted.

Store local plans under `data/<channel>/episodes/<topic>/storyboard/` following
[the destination contract](references/storyboard-target.md). No planning artifacts under
`data/` belong in plugin commits.

## 2. Choose a story from causes and consequences

Before a new story-led synopsis, follow [material research](references/story-material-research.md):
read the existing case collection, find missing causes, decisions and consequences, then
compare usable material before committing to a plot. An explicit research request includes
actual searches and source reading, even for fiction. A settled supplied premise or targeted
line edit needs only relevant gap checks. Reuse good evidence; do not repeat searches to
fill a quota or turn research into a new approval or execution gate.

Follow character-scenarios for evidence/fiction/adapted grounding. Research the claims a
story actually presents as facts; fiction does not need fabricated citations or a research
quota. Distinguish factual evidence, inferred interpretation and invented staging.

Start with one scenario when the user has settled the material or an existing draft is
available. Develop alternatives only for a meaningful unresolved direction or an explicit
request; use as many as that decision needs, not a fixed three. Compare the characters'
choices and consequences, not engine labels or hooks attached to the same plot. Keep any
alternatives in `candidates/` using `scenario-v2`; labels are storage, not a scene quota.
Select with the user's established preference or choose the strongest justified direction
in authorized automatic work. Keep `scenario.md` and the selection reason. Do not repeat
an approval that the user already gave. Present the selected scenario using the required
order above before writing the detailed scenes and shots.

Before counting shots, work through what each character knows, wants and can physically
do. Show the transfer of essential information. An audience may infer motive from a refusal,
hesitation or sacrifice; they cannot see author notes. A surprise may withhold an answer
while establishing the rules and details that make its eventual answer fair.

`necessity` states what later choice, discovery or consequence loses its basis if this
beat disappears. A trope name, emotion label or “advances the story” is not that basis.
Use this as a thinking aid, not a demand to make characters explain themselves aloud.

Once the causal skeleton holds, read [story interest](references/story-interest.md) for
story-led work: drama, comedy, mystery, serial fiction and narrative documentary. Causality
makes the story followable; that reference asks whether the viewer wants the next scene.
Decide the question each sequence holds open and which scene answers it, the order of
telling, who knows more at each stage, how the pressure changes from scene to scene and
what each scene ends on. These are choices to make on purpose, not devices to add: a story
told in order with no twist is valid, and an explainer needs no manufactured opponent.
Before presenting the synopsis, trace its opening question, the evidence or attempts that
change the audience's guess, the actual resolution and the response it enables. State the
ending in the author-facing synopsis. Give the opening its own paragraph: format and
platforms, first frame, the promise and where it is paid, and on long-form the title,
thumbnail and the bigger question by 30 s ([opening by format](references/opening-by-format.md#7-write-it-down-and-read-it-back)).
For alternatives, validate every candidate's ID and review each opening before selection.
Repair a middle that only postpones the same answer;
do not hide the missing progression behind a teaser or an emotion label. Use ordinary prose
or existing expectation/change/setup notes, not an added planning schema.
On an episode that applies clichés ([cliché use](references/cliche-use.md#1-when-an-episode-uses-them)),
make the cliché pass now: name the slots the skeleton leaves generic as needs — why these
two keep meeting, what stands between them, how the hidden thing comes out — and run
`node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/cliches.js" pick --need <needs> --seed <topic>`
for candidates. Keep what earns its place and move one property of it: who does it, what it
costs, when it happens or who knows. Say in the synopsis which clichés it uses and what each
changes. On other types recommend one where it would
help and apply only what the user picks. A cliché's name never answers `necessity`.
For a claim-led synopsis the same trace reads: the result promised, the proof and where it
is shown, the limit or cost the middle reaches, and the use it ends on. List the spoken
claims and drop each one the board cannot show and research cannot support
([claim-led episodes](references/episode-anticipation.md#claim-led-episodes-one-result-promised-proof-the-viewer-can-check)).
For a tension-led revision, change a consequential choice, the cost of an available
alternative or who can use a secret. Carry the same mechanism from synopsis to performed
scenes to visible shot evidence using that reference's handoff table. Stronger adjectives,
unmotivated violence and a surprise with no prior cause do not revise the story.

Finish the [reality check](references/synopsis-reality-check.md) on the written synopsis
before moving to complete scenes. Carry the verified details and constraints into the scenario.

## 3. Plan each sequence, then its scenes and shots

For every channel, [check the six stages and playback budget](references/story-pacing.md#time-each-sequence) before assigning shots. Read `sequences[].timing` again after assigning them. Keep each edited sequence between 30 and 80 seconds inclusive with one governing question, aiming for 30–50 outside `isekai-minimap`. Rework a long setup before generating takes.

**Plan every board by sequence.** Each sequence owns one ordered set of six steps in `STRUCTURE.sequences[].steps`. Never nest another story unit inside it. Start from the detailed story. Give each sequence a goal, conflict and attempt, clue or unexpected result, change of feeling and judgment, new choice and the event that choice causes. Check who can perceive the clue. A sequence may cross production boundaries, and several sequences can share one location. For each shot plan the viewer's `feel` and `info` before choosing camera work.

Follow the [sequence plan](references/storyboard-design.md#direct-every-board-as-episode--sequences--scenes--shots). Use `storyboard_sequence` for purpose, question, actor and stakes. Save production scenes with `storyboard_scene` and continuous views with `storyboard_shot`. Bind the answer and steps to performed keys with `expectedSha256`. Read `storyboard_read.sequences` and `sequenceReview`. Preserve older evidence. Never write a second plan.

Before each decision or reaction, stop the audience-only read just before it happens. With prior episodes taken as known, what did the character see or hear that makes this move possible now? What could the viewer point to? Trace the exact action or line across the cut with `choice.events`, `viewerLinks` and `choiceGaps`. Hide sequence titles, shot intent, prompts and future explanations. Keep a delayed answer when the viewer can already ask the question. Restore any missing premise in the picture or dialogue, then read the changed passage into the next sequence.

Show the cause, discovery or changed behavior in these summaries before choosing the cast. Avoid reducing every unit to
"A says / B answers". Revisit boundaries after the lines are written. No
image generation, speech recording or final prompt writing happens in this step.

Set `scenes[].render` with `storyboard_scene`. Choose the medium once per scene, including all its generation parts. Keep each shot’s camera moves, chart data and motion-graphic beats on its card. The scene heading shows the production route. A courier dropping a key calls for `generated_video/live_action` when the fall and reaction carry the event. A diagram tracing the key’s route through the sorting office calls for `motion_html/motion_explanation`. Set its design with `shot_icons.shots[].motionGraphic` after casting. Give each graphic shot a type, viewer takeaway, evidence and ordered visible beats. A closer view of the falling key keeps the scene’s medium. A separate graphic interlude that explains a new event can have its own scene.

Read `storyboard_read` at `level:"scenes"` and resolve `sceneRenderFindings` before completing the director handoff. To change only the medium, use `storyboard_apply.scenes` with the scene number and its full render decision. Keep each spoken line, including voiceover and inner thought, on the generated scene whose native soundtrack performs it. A silent diagram can follow that take. Preserve exact words and their order when moving a line. Give a supplied recording its own scene when cutting from a generated performance to original footage. Keep its clip and original audio. If a scene now consists of supplied footage, clear its former generation route with `storyboard_apply.scenes: [{no,render:null}]`. Content-only drafts can defer the medium until production direction.

Set `exitTransition` on the outgoing scene, including the last scene and joins across sequences. Read its last picture and sound into the next opening. What must the viewer see on the cut, or hear before the picture changes? Use the [ten edit choices](references/scenes-schema.md#scene-exits-and-cuts-within-a-take). An immediate answer can take a straight cut throughout an exchange. A dissolve can connect the hand closing on a letter to the same hand at a different age. For a J-cut identify the incoming line or sound and the departing reaction. For a native sound use `storyboard_shot.openingSound` on the incoming shot, e.g. `{"description":"A bicycle bell rings.","atSeconds":0.08}`. The model receives the cue at that offset. Read the incoming shot’s bound picture beat beside its opening guide. For a J-cut, listen for enough of the incoming cue to recognize it before the picture changes. A dip fades down and up (default up to 0.30 seconds on each side). It inserts no held black or white interval. Plan a longer blackout as an actual timed picture and sound beat when the story needs it.

Read `storyboard_read(level:"direction").sceneExits` after the shots and lines are set. For each edit compare the outgoing action, incoming picture, sound, direction and supported timing with the reason and continuity. Resolve `sceneExitFindings` before completing the board. Confirm an inferred or inherited shot edit with `storyboard_apply.sceneExits`, for example `[{no:2,exitTransition:{transition:"dissolve",transitionSeconds:0.375,reason:"The old and new doorways align."}}]`. The final picture takes `end` or `cut` for a direct ending, or a black or white dip. Use cut and end for portrait screen recordings.

Within a generated take the incoming shot’s English `transitionCue` (or timed timeline) directs the video model. Between generated parts the incoming part’s `entryTransition` sets the edit, defaulting to cut. Across scenes the editor applies the outgoing scene's choice once after its final part. Leave moving footage after the final spoken line for a moving join. `shot_icons.next` edits separately assembled shot cards.

When writing each scene with `storyboard_scene`, decide what the viewer should hear at its turn.
Set `scene.audienceSound` to `{decision:"use",reason}` or `{decision:"none",reason}`.
Work from the action. Whose experience should the viewer share? What changes before the
outcome, and what does the reaction reveal afterward? A `use` decision accepts three
optional fields. `perspective` names whose experience we follow, `shift` describes the
change the viewer can see or hear, and `exit` names the beat that ends the cue. For
`none`, write the reason the room or the performance carries the turn. Older decisions
with just a reason still work.

Record the cliché decision on the board (user directive 2026-11-18). After the first
`storyboard_sequence`, call `story_cliche`: read the report's mode, then record the clichés the
scenario settled, each with its catalogue id and its `shift`, or `none` with the reason. On a
type that recommends, record candidates with `offered: true`, and the picked ones with
`basis: "user"` once the user chose. When the scenes are written, send each use again with
its `scenes`, and add the staged moments, places and line patterns chosen while writing them.
A new board on a type that applies clichés prints the decision as undecided with every write
until one is recorded; nothing waits for it.

A scene's lines do not make its shot list (user directive 2026-11-17). Before any line, decide
the visual business the scene needs: where this is and who else is there, a character's work while it is
happening, the person a line lands on, the walk or wait between two exchanges. On a continuous v2 board,
stage concurrent business, listener reactions, handled props and surrounding witnesses inside the same
camera run (`moments`, `bystanders`, `extras`, `backgroundAction`) while the deciding change wins the frame, rather than
splitting standalone silent micro-cuts for every prop, face or bystander. A role the cast
names — a coach, a shop owner — is seen once in the act. Who speaks does not decide who is seen: the listener, a third cast member (`bystanders`) and unnamed people (`extras`)
can share the frame. Every board write then prints the board as counts — people in frame, shots
with and without a line, the widest shot of each scene; read them as the board's shape, not as
targets to reach.

**Declare the words a viewer reads.** When a shot's action or moments quote lettering on a sign, screen or card, list the exact words in `shot_prompt.visibleText`. Keep quotation marks out of camera directions and `landing`. See [continuous shots](references/scenes-schema.md#continuous-shots).

**Direct background people separately from the camera.** Use `shot_characters.extras` for the people and their starting poses. For gateway H3, set `shot_prompt.backgroundAction` on each affected shot alongside the lead's action. Choose a visible change tied to the event. For example, `{"mode":"motion","cue":"As the captain passes, a guest lowers her glass. Her companion turns a moment later. The violinist reverses her bow."}` Keep their gestures small and offset. Carry the changed pose into later pictures and reverse angles. Give nobody extra speech. For an intentional pause use `{"mode":"hold","cue":"The witnesses stand still until the verdict."}`. For a view with no background people use `{"mode":"absent"}`. Omission keeps the last decision and null clears it. Inspect the picture again when framing changes. On other models put these directions in the shot's action and check the final prompt.

Each tool refuses a layer
whose parent is missing (`story_order`). The next step starts once every sequence has scenes,
every scene has shots and every shot has its story: `shot_characters` sets who is on screen in
each shot — up to four principal characters, `[]` for nobody, with an unreferenced cast member in view as a
`bystanders` entry and unnamed people as `extras` (user directive 2026-11-17) — and then `shot_dialogue` writes
each shot's lines in spoken order, each attributed to a character from `cast.json`. An on-screen
speaker is one of the shot's characters; a narrator is a character who speaks in `voiceover`
without being seen.

Write one short English [`acting.direction`](../produce/references/shot-speech.md#native-delivery) for **every** spoken turn, including off-screen
speech, narration and inner thoughts. Translate the writer's note when present. Otherwise use
what the speaker wants from the listener now to choose the pace, stress or breath. For a ruler
trying to hide doubt, for example, “Start low, catch a breath, then clip the order short.”
Keep spoken words in `tts`. Cue them by position, without quotes, and put visible reactions in `acting.visual`. A registered voice,
tags or a general emotion cannot supply the delivery.

One missing cue blocks the entire `shot_dialogue` call with `shot_acting_required`. Use the
reported shot, line and scenario note to repair it. Send the full line list for each affected
shot and keep stable IDs to retain existing cues. Use `[]` only for a silent shot.
Review changed shots again before writing prompts.

Give each on-screen character an `expression` in the same `shot_characters` call (user
directive 2026-11-16): what their face and body show as the shot opens, in English. A shot
story names an action, not a feeling, so read the scene's situation first — what just
happened to these people and what they stand to lose — then write what a camera sees: brows,
eyes, mouth, shoulders, hands. "Worried" alone leaves the face to the model, and a model with
no cue draws a pleasant one; "brows drawn together, eyes searching the tree line, lips pressed
shut" does not. A mixed label such as "bewildered but grateful" comes out as a smile. The
silent listener gets a state too. Keep one state per shot: a change of state is the shot's
action or the next shot. `shot_image` stages the image and the scene writer carries these details into the video prompt.

When a character leaves a shot later, `shot_characters` keeps their lines
as `off_screen` and warns, and it warns when the start image shows the old cast; revise them
with `shot_dialogue` and `shot_image`. The third step, once every shot has its characters, sets what the review's
icon row shows with `shot_icons` (§4): size, angle, frame plan and optional focus and depth. The incoming generated shot carries its model cue. The outgoing scene carries its edit. Supply a moving setup’s start and landing with `storyboard_shot.guideFrames`. Once a scene has its directed shots, render and inspect its Blender staging sheet (`clips:"none"`). After the owner has accepted the staged sheets and the real looks of outfits, props and backgrounds, make each
picture shot's start image with `shot_image` from its characters' sheet panels, place and
props. Render each required move composition with the one-based `shot_image.guideFrame`. The legacy `first_last` mode has its own endpoint slot. Build and review the whole physical site even for one shot. Use [location assets](references/location-assets.md#sets-for-shared-places-and-their-sheet-panels) to match its zone panels. Each shot image then starts from the
set's composition guide at the shot's size and angle, with the real place picture as Image 2,
so block the cast with `location_manage bind` first when their places matter. For the fifth step, read the prompt scope. On a shot-video board, inspect each shot's opening and guides and write its own action and camera instructions with the prompt skill. Keep scene-wide camera moves, picture endpoints and audio bindings off these shots. Use one moment per guide. A second instant needs its own guide. On legacy scene calls only, inspect the scene opening, describe the actors against a landmark and plan by `sceneNo` with `storyboard_scene`. See [scene generation](../generate-cut-videos/SKILL.md).
Inside an episode a new board starts with `storyboard_sequence`; `storyboard_apply` does not create
one. The story tools mark it `STORY.authoring:"story-first"`, and every writer then keeps each
shot's order: story, characters, then lines and icons. `production_workflow` completes
`text_storyboard` only with every shot story and every shot's characters written
(`story_outline_required`). The guidance below shapes what those summaries
and lines say.

**Music spotting (user directive, 2026-11-14).** Once the lines are written and during storyboard planning, decide each scene's music with `story_music`. Start with `story_music {path}`:
its report lists the scenes still undecided, payoff and turn scenes marked, and `direction`,
the notes saved from what the user has said about music on this channel. Follow those notes
before your own taste. Start with the dry scene: what already reads in the performance, dialogue,
game audio or room? Name the change in the viewer's understanding or feeling that a cue earns.
If the dry scene does the job, record `none`. Treat a request to clear one episode as scoped to
that episode. Then give every scene one decision with its reason:

- `native` describes an already generated H3 take whose score the edit intentionally retains.
  For new takes, keep the scene soundtrack dry and choose a separate Lyria recording or `none`.
- `score` with a cue, where the story needs it: the scene that turns the sequence's question,
  the answer, a stretch without lines that carries feeling or motion. Scenes that follow each
  other on one feeling share one spot, so the music runs unbroken across them.
- `none`, where the lines or the room should be heard alone. The reason says why, e.g. "the
  refusal lands harder dry". Silence nobody decided reads `undecided` on the review page.

Read `spotting.intentTrace.rows` in playback order, including the adjacent beat. These are the director's existing `shot.feel` and `shot.info`, dialogue, location sound and effects. Missing intent is unknown. Never invent a reveal or paste these local notes into Lyria. If the viewer learns first, a pulse may precede the reaction. If discovery is shared, keep the approach dry. A deliberate counterpoint needs a reason.

Choose the passage before naming its shots. Carry one recording and one gain envelope across cuts while the dramatic question continues. A change of feeling can be a change of articulation, density, harmony or silence inside the same cue. Never reset at a shot boundary. A real gap needs distinct spans. Reuse the cue key, then audition the actual source offsets. Keep a new offset at zero until selecting the recording.

For each turn translate the viewer change into an audible action in English. In `direction` specify instrument jobs, pulse or free timing, opening, ending and space for protected sounds. In `music_plan.turns` identify the span, shot, shot-relative seconds and musical action. Include deliberate holds. Every recurring or sectioned entrance needs its own turn. A replay uses the same bars. A variation must sound different. Check every turn against the chosen take. The provider cannot guarantee sample timing.

Use `replacePassages` for any shared, recorded or multi-beat revision. Pass `spotting.boardSha256` as `expectedBoardSha256`. Submit all changed spans by stable ID in `upserts`, delete only named `removeIds` and include a `dryDecisions` entry for each newly empty scene. A common owner can retain both the end of one cue and the beginning of another. Do not replace the entire MUSIC object to bypass this check.

First state what the audience knows and whose reaction matters. Choose the dry scene if dialogue and location sound already convey it. A threatening pulse before the character turns warns the audience. A simultaneous surprise leaves the approach dry until the impact. For a scored spot record these decisions in `perspective` and `audienceChange`. Use `trigger` with start/end anchors (or `sync`), or explicitly choose `coverage:"whole_scene"` for a sustained passage. Plan the cue before rendering with anchors at shot boundaries, and measure them on the accepted take. A span with a trigger on whole shots is `planned`: the trigger names the action or word where the music enters or stops inside them, and the report and the sound compiler list it until its anchors are measured. The write result lists what each span plays over as `plays`: the shots it opens and closes on with their sound, the spoken lines under the music, the bars it asks for and its fades. Read it against the reason and move the anchors where they differ. Write `motifSubject` and `direction` in English: the subject stays local and direction shapes the music brief (`music_brief_language` reports other letters).

Give unrelated story beats their own Google Lyria briefs. Never assign a track just because
it is available, fits the gap or worked in an earlier episode. For each change of mood,
name the action or line that motivates the change and describe how the instruments,
rhythm and dynamics should respond. When a motif returns, use the spot's `reason` to
identify the earlier moment the viewer should recall.

**Fit the episode (user directive, 2026-12-24).** Choose each cue's sound from this episode: its place, period, genre and the people in the scene. `direction.style` names the idiom ("1970s Seoul trot ballad", "sparse spaghetti-western guitar") and opens the music brief; instruments, tempo, mood and shape follow. The opening `story_music {path}` read lists what the channel's latest scored episodes used as `earlier`. Read it, so this score is chosen and not carried over. A `style` or `instruments` repeated word for word from an earlier episode is reported (`music_direction_repeats`); keep it when that theme returns on purpose. The report also lists `withoutLines`: stretches of five seconds or more without a spoken line, in scenes still undecided, that no span covers. Music can lead there, or silence can be the point. Decide them; dry first still holds.

Describe a new cue's `identity.roles` using underscore, leitmotif, ostinato, feature and stinger. Roles can coexist.

| Role | What it is | When it fits |
| --- | --- | --- |
| `underscore` | A bed behind the scene | Under dialogue, settling a feeling, joining scenes |
| `feature` | Music in front, with its own arc | A stretch without lines that the music carries: a walk, a montage, an ending. Where its span covers no spoken line the mix plays it 3 LU under the reference instead of 10 |
| `leitmotif` | A melody tied to a person, faction or event | That subject appears or is hinted at |
| `ostinato` | One short figure repeated insistently | Tension, impatience, a chase, a countdown |
| `stinger` | One short accent, a chord or a hit | A reversal, a discovery, a shock, the decisive blow. Plan it as an audience effect (below) |

Only the audience hears these five. Music the characters also hear (a café speaker, a radio, earphones, a festival band) is diegetic: give it `identity.worldSource`. `music_plan` with the cue's name as `assetId` composes the music brief: the cue's `direction` first, then what each role needs, and a sentence about room for speech only where a span of the cue covers a spoken line. The spotting report shows the local working notes as `aceBrief`. Only the confirmed musical prompt goes to Lyria. An ostinato is ordered as one repeating figure. A stinger has one home before a take exists: the audience effect plan holds it unplaced until its action is measured, where a `story_music` span would loop the accent across its shot. `music_plan` with the effect's `sfx` name as `assetId` returns its brief, the plan's `description`. Give a score cue the `stinger` role only for an accent placed on a measured action or word. A leitmotif is recorded once, and a cue that already has its recording comes back from `music_plan` with it. The report names a leitmotif that plays only once (`leitmotif_once`). A leitmotif names its `motifSubject` and returns to the selected bars of the same recording. Set `identity.worldSource` for music played by a prop or performer. Name its `sourceScenes` to reserve the on-screen source before the cut has measured offsets. Put the physical action and its audible result in shot direction. For a post-produced radio song, describe the switch and the listener's movement and reserve the actual track for the edit. Keep every spoken line in native video. Place a one-shot audience stinger with the audience effect workflow below.

**A song with words.** When a passage needs words, such as a farewell the characters cannot say or a radio song the scene turns on, give the cue `lyrics` in the language they are sung in and `direction.vocal` for the singer. Follow [music routing](../_shared/music-routing.md). `music_plan` returns the lyrics beside the brief with `instrumental: false`. The words never enter the brief, and the review page shows them line by line. Keep a sung span off spoken lines: `song_over_lines` reports one that covers them. Where it covers none it plays in front, like a `feature`. The song comes from the score or from a source in the scene (`worldSource`: a speaker, a radio). A mouth on screen singing it would need lip-sync the edit cannot give. Most cues stay instrumental: use a song where its words do something the picture and the lines do not.

**After the join.** Card lengths are a plan, and the takes differ (EP02: 213.6 s planned, 231.2 s joined). Once [join-cut-videos](../join-cut-videos/SKILL.md) has rendered the film the user watched, pass its receipt as `film`, relative to the episode (`output/ep02-v2.receipt.json`), to `story_music` and `music_plan`. The report then gives each passage its `filmSeconds` and `clock`, and names an anchor past its shot (`anchor_outside_film`) and a span that runs into a hold or a cutaway after its shot (`span_runs_past_shot`). An audition recorded with `film` needs no typed `clock` and remembers its cut. On another cut the report asks for a new listen (`audition_other_cut`).

Define each cue for this episode with `direction` (style, instruments, tempo, mood, shape, and room for speech only where this cue needs something particular) and a `reason`, or name a channel bed as an `asset`. A cue made for
another episode is not a cue for this one. A cue whose opening is quiet starts later with
`sourceStartSeconds`, and one motif serves several scenes by starting each span at a different
point of the same file. Before the recording exists there is no second to name: say which bars
an entrance plays in the spot's `section` ("the closing bars, where the figure resolves"). The
brief lists those sections so the one recording holds them, the page shows them, and the edit
turns each into `sourceStartSeconds` once the recording is selected. An entrance with neither
starts at the first bar. `start` and `end` move the entrance and exit inside a shot. Write span-relative gain curves with `story_music` and avoid unintended overlap
(scenes-schema §Music cues). For separate beats in one scene use one `spots[].id` per beat with its `trigger`, measured
start/end and optional span-relative `gain` curve. Reusing the id revises only that beat.
An unnamed spot can replace one simple unrecorded scene decision. Plan the trigger in words first and measure its
offset in the accepted take. [Choosing and auditioning the excerpt](../produce/references/bgm-scoring.md#spotting-and-auditioning-a-scene).

When the user gives a channel-wide preference (too much, wrong mood, where it belongs), save the correction
in the same turn as a dated line in `production.musicDirection` with `project_manage update`
([model settings](../_shared/model-settings.md)), so the next episode starts from it. Nothing
waits for this step and no tool refuses a board without it; `storyboard_read.musicSpotting`,
the review page and the build report say which scenes are still open. Legacy
boards that play one bed keep `sound.cue` (scenes-schema §Placing cues on a story board).

**Audience-only sound.** Revisit each scene's `audienceSound` once the lines, shots and music
are known. On a directed scene change the decision alone with `storyboard_apply`
`scenes:[{no, audienceSound}]`, which keeps the rest of the scene. Read `storyboard_read.audienceSpotting` for undecided scenes, uses still missing a
cue and cues on scenes marked `none`. Record room sound in scene sound or shot diegetic sound. Still cards
can use existing room tone in `sound.ambience`. A musical underscore belongs in
`story_music`. A drone that comes in when a listener's face changes
can play over either. A `none` decision applies only to the audience-only layer.

For each `use`, anchor the cue to the change the viewer should notice. In EP01's
arm-wrestling setup the joined hands are still. Jin-su smiles confidently. A single
warm pluck at his smile can fade before the start call. A later shot of a hand slipping
or a loser looking away would call for a different choice.
Compare the chosen moment with the closest situation in the [audience sound index](references/audience-sound/index.md)
and plan its event with `storyboard_apply.audienceEffects` (`op:"plan"`). Name the shot and
event IDs, `sfx`, `intent`, the sound's shape in `description`, the visible or spoken `trigger`,
and the moment it should release. For an original drone, riser or stinger use the event description to record the entrance,
rise and decay around the reaction. The same model can score the BGM separately.
On an older board, set `source:"music"` on this event's `plan` operation. Record
`audienceSound` on its scene as usual. The board's version and the sources of its other cues stay as written.
On accepted footage, watch the action once in silence, then listen to the take with its
dialogue and room sound. Place the cue with `op:"place"`. Compare the same passage with
the audience cue on and off at the same playback level. [Placement and comparison](../produce/references/video-sound.md#audience-effects)

For dialogue-led work and existing-story rewrites, read [causal dialogue and situational
comedy](references/causal-dialogue.md). Check what triggers each consequential line, what
the speaker can actually infer and what their response makes happen next. A rewrite
revisits the existing ending as well as the revised opening. For a content-only request,
deliver a readable sequence of acted scenes without generating images or inheriting
old media approvals; score only that layer with a rubric fixed before authoring.

Apply the speaker-position pass in causal-dialogue while writing the lines, before icons:
read the exchange in order, check the actual listener and earlier trigger of each reply,
and keep inference separate from confirmed knowledge. Use only the speaker's current
experience in acting.context; a scene's later outcome is not their present knowledge.
This is an authoring pass, not an automatic independent review or a new execution gate.

Content-only branch: retain place/time, entrances, listening distance and prop handling
needed to understand the events. Defer camera specifications, renderer selection, image
prompts, voice production and measured timings in steps 4–5. Deliver the canonical text
data and a readable scene sequence labelled as a content plan; these are sufficient
only for an explicit content-only request. Complete character sheets first; derive prop and background sheets after this text stage.
If delivering HTML, use the shared template; ordinary storyboard requests still need it. Keep old production plans attached to their old revision. In
step 6 run only checks applicable to the chosen content format and verify its export;
do not invent production fields merely to clear a full production-board checker.

Write each scene as continuous observable action and attributed speech. Include entrances,
objects being passed, interruptions, listener responses and meaningful silence where they
change the event. Decide the initial situation, pressure, character's choice and resulting
change. Keep the scene readable without its synopsis or character goals.
When the scenario was supplied or approved, its quoted lines are the dialogue. Where it
reports that someone speaks without giving the words, stage that moment so the words are
not needed — the listener's face, the speaker's back, distance — or ask for them; a line
you write is a new line, and the delivery report names it as one.

A shot on version 2 can include several speakers and silent stretches. An introduction and
a question in one continuous view can stay together. Preserve the intervening response
in `performance`. See [speech intent](../produce/references/shot-speech.md#speech-purpose-boundaries).
Do not give every speech event `to: audience`: a character addresses the other character,
self or the audience according to the actual situation. For narration-led material the
viewer may be the addressee; narrator-only and fully visual stories are both valid.

Use `STRUCTURE.scenes` for place, time, event, turn and out when mapping the scenes to the
board. These are the existing fields, not a new mandatory planning form. In story-v2 the
out may be the final visible action. The change may be subtle; no forced twist, moral,
positive ending, threat or cliffhanger is required. On story-led work read the turns in a
row: when several scenes flip the same way against the same obstacle, change the barrier or
the stakes, and check that each `out` leaves the viewer wanting the next scene
([story interest](references/story-interest.md) §4–§5). Do not fill missing causality with
extra dialogue when an observable choice or consequence can carry it.

Before detailing shots, apply the episode-anticipation audience pass to the ordered actions
and words alone. At each meaningful beat or scene join, name what the viewer now wants to
see and the new evidence that changed that expectation. Preserve necessary reactions and
quiet relief; do not demand a new question at every camera cut. Carry each clue, discovery
and response into the planned shots in the same disclosure order. Fix the performed event
when the progression exists only in notes. This author pass is not an independent review.
Anchor dramatic changes to inclusive event ranges in `STORY.beats`. A held take may have
several such changes, and several cuts can deliver one. Inspect the scene with the
next event hidden; changing the coverage or renaming a feeling does not add a clue.

Read the scene sequence as an audience member before detailing shots. For an independent
review, hand a fresh reviewer only the ordered actions and actual words first. Withhold
synopsis, intentions, `necessity`, character wants, desired score and prior favorable reviews.
Ask what happened, why the decisive choices occurred, how each character learned what they
know and what the ending changed. For a pivotal exchange, ask which action they remember
and what it told them about the person who received the offer, news or gesture. Then ask
what would disappear if that person simply smiled or said thanks. Let them answer from the scene.
For dramatic principals, also ask what their choices cost, what different sides of them
the events reveal and how the relationship affects their tactics. Credit visible or
audible evidence, not a biography or a declared character arc. Record this reading before
comparing with intent, identities and evidence.
Repair the specific missing or contradictory event; do not merely rewrite the explanation
in author metadata. The [reviewer](../../agents/storyboard-reviewer.md) describes this order.
A review is useful evidence, not a standing numerical gate.

## 4. Cut and stage the shots in each sequence

Read and apply [content-led opening views](references/shot-view.md) for every picture shot:
choose its visible evidence, crop, horizontal viewpoint and camera height from the story,
then save `shot_icons view` with size and angle. This is the common decision procedure for
the start image and set camera; a monologue does not automatically mean a portrait.

When someone travels, read the action, line and next reveal before looking at existing
pictures. Compare who the viewer travels with and what becomes visible on the way.
Use the [tracking choices](references/action-direction.md#tracking-a-story-beat) for this
decision, then update the opening picture, shot action and scene or part continuity together.

For narrated or mixed scenes, apply [narration and visual grounding](references/narration-visual-grounding.md)
before writing any source-image prompt. Decide what the picture contributes to the line,
then stage that contribution; shared character, prop and background sheets constrain
appearance, not meaning. Use the existing shot info/reason and opening/action fields.
Inspect the complete cut sequence and episode-wide repetition using the linked grounding procedure; a representative image does not cover a multi-cut block.
Check pictured evidence separately from what the voice explains, including deliberate
context or reaction shots. A coherent voice track cannot certify the storyboard images.
On a claim-led board, plan the proof as its own shots: what went in and what came out in
one readable view or two adjacent ones, held for the time it takes to read. A screen that
needs pointing at takes the HTML slide route; nothing is drawn over the recording.

Use [scenes schema](references/scenes-schema.md) for data shapes and supported renderer
fields. For new v2 stories this workflow replaces the schema's historical writing quotas,
mandatory spoken thesis/CTA and narration-only suggestions. Keep the actual runtime contracts.

`SCENES[]` remains the flat shot array. Bind each shot to its dramatic scene; cut for a
change of attention, revealed information, an action boundary or a necessary reaction.
Preserve each line in order with its real speaker. Use the ordered `performance` and speech-group
references in character-scenarios so that every story event survives the translation.
Do not add coverage merely to meet a size count or repeat a medium close-up for every line.
Before committing the shot list, read each complete scene without cuts, then compare the
proposed boundaries. Allow a reply in the same readable view. If the chosen model cannot bind
both voices, report the limitation before generation. Cut when the new viewpoint earns its place.
Follow [shot boundary decisions](references/shot-boundaries.md) after `shot_dialogue` and
after later framing/timing changes. Use `storyboard_read.boundaryReview` to inspect every
actual playback join, including silent action and speaker changes.
After `shot_dialogue`, read each scene's complete speech and action without the shot breaks.
Keep a pause, glance or hand gesture in the same shot while the sentence continues.
Carry the next sentence or reply on the same shot when the camera continues and the run fits in 14 seconds.
Verify the pinned voices per render with `video_plan` and preserve the lines if the operation cannot bind them.
For face-to-face generated dialogue, apply [dialogue coverage](references/dialogue-coverage.md):
use speaker-facing OTS/reverse when the speaking face carries the new information, or
purposeful off_screen speech over a reaction, detail or spatial view when that carries it.
Give each camera setup its own shot size and angle. In a one-take, show the listener responding through action.
Look up saved values with `storyboard_read {path, level:"summary"}`. It returns the board hash,
the stage and one short row per shot. Pick shots with `shotIds` or scenes with `sceneNos`, and name
exact values with `fields`, for example `["shots.visual.guideFrames.path","scenes.exitTransition"]`.
`projection.unmatched` lists each field no row has with the keys that exist there. Use the same
selectors with `level:"assets"` for worn assets and missing evidence, and `prompt_read {episode, sceneNos:[2]}`
for the prompts of one scene. Do not read `scenes.js` with a script.
To change part of a saved shot, send only the changed fields with `storyboard_apply.shotPatches`
and the current `expectedSha256`: `{id:"s0010", patch:{shot:{size:"cu"}}}`. In a patch null removes
a field. `storyboard_scene` keeps a saved field that you leave out. A row in `storyboard_apply.scenes`
replaces the saved scene, so send every field it keeps. A refused call names the
field, the form it takes and the accepted keys. Correct that field and send the call again.
Do not edit `scenes.js` with a script. A finding the board
already had comes back as a warning and does not block the edit. When a chat request changes what a
picture or take shows, says or does, change the card first and generate from it. A retouch of an
existing picture goes through `shot_image` with `editExisting`; the board keeps its instruction, and
`prior_image_edits` lists those that a newly generated picture would lose.
Revise provisional shots before images: preserve line IDs, order, speaker, delivery and acting;
use `storyboard_apply.shotsById` and `removeShotIds` to merge, or `storyboard_shot` followed by
characters/lines to split. Reconcile performance groups, story/event references and continuity
links after either change. Do not regenerate existing assets or discard approvals implicitly.

Describe the meaningful opening, change and consequence of each retained shot. Remove
redundant pauses and repeated setup. Derive its estimated length from those events and
speech; timing cards and provider minimums never allocate seconds to fill. Preserve
intentional silence when something changes during it. Consult [pacing cases](references/evals.md)
for continuous dialogue, rapid action and an earned reaction cut.

Before image prompts, perform the required camera-direction pass in
[action direction](references/action-direction.md#required-camera-direction-pass).
At a reveal, compare what a held frame, a change of bearing and a change of height let
the viewer discover. Pick the path, cue and stopping point that leave the following
shot its own discovery. The same comparison applies when revising a saved move.
Read the actions, dialogue and existing cues in `storyboard_read level:"direction"` → `direction.accentReview`.
Compare the moment a result is decided and the moment a physical impact reaches the viewer with the same action played straight.
Write a chosen speed ramp or impact shake on the shot with `shot_icons.shots[].accents`. Check its cue against the compiled shot prompt.
Choose framing, angle, focus and movement from each beat; never initialize every shot
with static or copy one generic hold rationale, and never lay a slow approach over every
close-up in its place: a changing face can be held or approached, and its beat decides which. Set the icon attributes — size,
angle, frame plan and optional focus and depth — with `shot_icons`. Bind the move's cue, path and landing to its picture beat in the scene plan and draw the opening and landing on that shot. Match the first image to the opening angle. Use the [worked camera examples](references/action-direction.md#write-the-picture-the-audience-needs) to choose the composition and visible motion for this beat, then review the sequence for purposeful holds and
changes of attention. For a discovery or response to the previous line, compare the
held cut with a slow zoom, crash zoom or dolly zoom as the beat warrants. Compose
the opening before the decisive gesture if the camera should arrive with it.

For each consequential action, make the following understandable in the actual plan:
who can see or hear it; where people stand and look; who has the prop before and after;
what initiates the action; how the recipient reacts; what the next shot inherits.
Distinguish an actor's left/right from the screen's left/right, especially across reverse
angles. A change of camera does not move an object to the actor's other hand or arm.
Compare each final pose, prop position and location with the next shot's opening state.
Use existing `shot.space`, `shot.eyeline`, `shot.videoDesign`, `visual.action` and camera
fields as appropriate. Do not create a separate required metadata ledger for every item.
A listener's off-screen reaction is not delivered unless another planned shot shows it
or its sound conveys the intended information. A prop cannot already be received in the
source image when the shot needs to show its handoff.

Reuse one [whole location](references/whole-location-sets.md) across scenes and episodes.
Bind every shot to its own zone, operating state and camera on that same set.
A saved renderer sets how to render a local preview.
Bind each shot's camera and complete actor start/end blocking, including off-camera actors,
body facing and gaze. Within a `continuityGroup`, carry the previous cut's end state into the
next start; explain time skips with `continuityBreak` and axis crossings with `lineCrossing`.
A flash-forward or flashback is a time break too: give each timeline a fixed visible code such
as prop state, light or place ([story interest](references/story-interest.md) §2), never drawn text,
and name it in `storyboard_scene.timeCue`.
For each directed scene, use [sheet staging](references/sheet-staging.md)
before shot images. Read available sheet versions, select the camera cue and landing,
stage actor routes, wrists and prop transfers, then render the scene or board with
`location_manage animatic`. Read the opening, middle and landing across each cut on the sheet.
For static compositions use `render`. Use `previz` to play one bound shot on its own.
Camera, actor or endpoint changes invalidate those
references. Continuity findings guide corrections without a new approval gate; record only
actual image reviews. Local spatial renders make no paid calls.
After a location render, read `references.spatial` and inspect `spatialPaths` for spatial
reasoning. These are authored-geometry measurements, not a guarantee of LLM perception.
Refresh both storyboard HTML and the channel review library so background detail pages
show the same actor placement, views and evidence.

Read [render routing](references/render-routing.md) and
[visual direction](references/visual-direction.md) for relevant rendering choices, not old
quotas. Choose the medium that can deliver the event; a card or HTML shot has no camera, but
its `shot.why` still says what it gives the beat. Maintain the saved visual style with
[visual-style.md](references/visual-style.md) and authorized production ratio with
[production-mode.md](references/production-mode.md). Respect clean footage: no dialogue
subtitles or explanatory marks burned into video. Explanatory graphics use their supported
HTML/diagram route; full-video episodes follow [full-video](../produce/references/full-video.md).

Plan each shot with up to four principal characters in `visual.character`. A cast member
seen without a line or a video reference is a bystander, and unnamed people are extras
([character reference](references/scenes-schema.md#character-reference-visualcharacter)).
For every new generated shot, declare `visual.frames` with explicit start/end planning
and `visual.references` (empty when none). Each extra image has id, path, role, use
(image/video/both) and purpose, as defined in [shot image inputs](references/scenes-schema.md#shot-image-inputs).
Plan reference mode explicitly when using appearance conditioning without pinned frames.
Do not fill every available model slot or silently drop unsupported combinations; MSR
character sheet panels are the default exception (see the schema).

The storyboard plans source/end states, references, blocking and motion; produce builds
and inspects them. Missing images are pending, never visually approved. Read
[blender-previz.md](references/blender-previz.md) only for a cut whose body action needs more than sheet staging
and [shot speech](../produce/references/shot-speech.md) for line IDs, speaker/delivery and acting.
Preserve the complete character handoff, including any selected `voiceReference`.
Follow [voice continuity](../produce/references/voice-continuity.md) when planning
native dialogue: repeat pinned acoustic identity, keep scene emotion separate, and
bind each speaker to their own sample. A voice reference does not establish exact
synchronization with the finished TTS WAV.

## 5. Derive time from the performance

First lay out anticipation, words, physical actions and responses. Then estimate how long
they take. Walk through the source pose, travel to the object, contact/handling and response
in their physical order. Combine them only where the person can actually do both at once;
a list of several actions does not fit one brief interval merely because it is one event.
Label estimates until actual speech/media exist. Do not add one fixed padding value to
every shot, and do not add simultaneous actions as if they all occur in sequence.
A spoken line sets the length of the shot that carries it; every other shot is set by the
one visible thing it shows. An insert, a glance, a reaction or an impact shows one small
action and ends once it is read, often in a second or two, shorter than the close-up beside
it; a wait, a slow realization or a long walk takes as long as it takes. When shots of different kinds come out at the same round length, the length was
assigned rather than derived: walk through each again
([cut length](references/action-direction.md#cut-on-a-meaningful-change)). A cut shorter
than the selected model's minimum is trimmed from a longer take in the edit, so the
minimum never lengthens the cut.

A natively voiced shot (MSR) plays exactly the length it is given, and the model fills
whatever the line does not need with silent acting, mostly before the line. On 299 clips
measured 2026-11-16 half of each clip was silence around its line; clips within a second of
their line's length opened on the line. So its `duration` is the line plus the pauses the
story asks for, and each such pause is written down: a standalone timed action
(`durationSeconds`) or the line's `leadInSeconds`/`tailOutSeconds`. `storyboard_read`
times an untimed line from its syllables in the board's language (Korean about 4.5 a second,
0.35 s a pause inside the line, 0.4 s of margin; the other languages use slower published
averages and read `speechRate:"uncalibrated"`, so time one made clip before trusting them)
and reports `performanceTiming.storedExcessSeconds`; bring a
positive value down to the performance length before images, or name the action that needs
it. Do not go under the estimate: a line that starts on the first frame loses its first word.

A standalone performance action may carry `durationSeconds`; `withGroup: 1` means it runs
with that 1-based speech group; without its own duration the concurrent action spans that group. Per-line
`acting.visual` is concurrent with its line.
Use these optional fields when timing would otherwise be ambiguous. Unknown action timing
stays unknown and receives a planning note; it does not become zero seconds.
Read the stored performance and its timing with `storyboard_read`. Verify each action, spoken turn and listener reaction against the scene. Record vocal identity and delivery on the line. The video planner binds native dialogue when the user requests video.

A scene is one place, one continuous stretch of time and one event, as on a shooting script. Start a new scene when the place changes, when the time breaks, or when the scene's value has turned and a second event begins in the same place. A new view, a new speaker or a model's length or voice limit never starts a scene: a long scene is generated in parts. Write each scene in one physical filming location. Record it in `storyboard_scene.place` and in each picture shot’s `place`, or use the same `locationId` on the scene and shots. A reverse angle across the same table stays in the scene. Showing the other end of a phone call at the station starts another scene. A voice heard over the phone can stay on the café shot. Check that the actions and backgrounds in the prose agree with those declarations.

On a shot-video board, verify each shot’s requested length after entering its dialogue. Leave duration unset for a line alone. Enter the full staged duration only when the action outlasts the speech. On legacy boards without `shotVideoVersion`, author duration at scene or generation-part level. In prose, shot tables and video prompts, use ordered action, dialogue and visible cut cues. Omit shot seconds, ranges and frame numbers. Keep measured media clocks and legacy timing available internally for playback and assembly. The scene check resolves the episode snapshot
and scoped model overrides, reports the selected route's `maxSeconds`, frame grid, source
coverage and the shortest covering request. A maximum is a ceiling, never a target length or
a reason to pad a short scene. `fits` covers the authored timing only; native speech remains
an estimate until the generated clip is inspected. Retime from measured speech when available.

Before making images, revisit each proposed join in playback order using `storyboard_read.boundaryReview.sceneBoundaries`. Read the two edge actions, place, time and speakers. A join in the same place and continuous time is a candidate to merge back into one scene, whatever its length. Then read `sceneVideoTiming`: a scene that exceeds the verified ceiling (`scene_duration_exceeded`) or binds more voices than one call takes (`scene_cast_exceeded`) is generated in parts. The finding names the shots where part B can start with part A inside one call; choose the one at a completed action, reaction or thought, write it with `storyboard_scene` `parts`, and read the timing again for the next part. Parts change no story boundary, so they need no separate request; a new scene boundary still needs the user's. Add the smallest necessary number of parts
at a complete thought, action or motivated reaction; keep continued speech ordered and avoid
repeated setup or empty pauses. Do not split at every sentence, divide the total equally,
speed up speech, cut off words, reduce fps or switch models to make a long shot pass. Allow
source trim and outgoing transition handles within the same cap. Re-read timing after every
merge, split, dialogue, action, edit, model, resolution or fps change. The report uses the
saved shot's `visual.video.frameRate` (or the adapter default); `video_plan` repeats the check
with the actual request parameters. Pass that same fps to the request.

For H3, resolve `timing_unknown` with one whole-scene estimate. Other routes may need an estimate for the individual performance. `limits_unknown` or `not_verified`
is not permission to assume 5, 10 or 15 seconds: inspect the selected deployment's live
catalog/contract (host tools use their actual schema), report the missing evidence and keep
the timing provisional. Do not present that shot as ready for generation. Text-only work
may retain an explicitly unresolved timing note. `video_plan` supports `requiredSeconds` on
registered routes including MSR and rounds upward to a legal request without truncation;
use the report's exact request or total required coverage instead of a provider default.

Compare the resulting length with explicit user limits, verified publishing limits and
budget. If it exceeds one, remove repetition, simplify the event or split the episode at a
meaningful boundary. Preserve the setup needed to understand the turn and its consequence.
Split a long generated take at a motivated action boundary to fit the selected adapter;
do not accelerate speech or discard its reaction merely to fit one model call.

When writing each shot, choose what the audience sees first and what must become visible
next. Decide whether blocking in one frame, a cut to a detail, a focus change or a camera
move delivers that change. For a move, name the triggering action and where the camera
stops. Save the shot’s `cameraWork` and carry its marked guides into that shot’s prompt.
Only legacy scene-based boards use `storyboard_scene.directionDefaults.cameraMoves` and numbered paragraphs. For a held shot, stage the action
inside the crop. Check `direction.cameraConflicts` on the first direction read and after
changing a shot. Compare guide frames for reveals that the movement names alone cannot describe.

Once every shot has its icons and a length, read the whole plan once with
`storyboard_read {level:"direction"}`. It returns each scene's shots in order with size, angle,
move and length, the longest runs of one size and of held shots, held shots by size with the
wide ones held without a reason, lengths by size, the longest shots with their action counts,
and any sentence standing as the same reason on several shots.
These are counts of what was written, not targets. Revisit the shots where the reading and
the content disagree before exporting the review.
Read `sceneCameraRanges` in the scene’s Camera direction tab beside Settings on its first part. Each icon lists the parts and storyboard shot ranges where that movement applies. Open the icon for individual cues and landings. Follow a range to its first shot.
Read `direction.heldBeats` against the story before using the shot images. Where the
attention changes, compare staying still with moving on the decisive word or gesture.
Save the chosen move's cue and landing, or the reason both subjects need to stay in view.
Read `direction.movingBeats` beside those holds. Compare the current path with a
plausible alternative when the camera passes a foreground subject, gains height,
crosses a drop or recoils on impact. Use the cue, path and ending in the
[camera-direction pass](references/action-direction.md#required-camera-direction-pass).

## 6. Validate and deliver the plan honestly

Complete the board's [three-second opening review](references/opening-review.md) once the owner
has accepted the Blender staging sheets and the real looks, and before any shot image, including a direct
board outside a managed workflow. A storyboard-only delivery ends with the contact sheets and review page (plus a previz movie only if requested) and reports this
review as pending. Carry the synopsis receipt into
this stage. Use the remaining rounds of the same five-edit allowance. Report the current
disposition and the concrete cue behind it.

**Cold read (2026-12-03).** A board can pass every check while its story lives in card
fields. Once the shot actions are written (`shot_prompt`) and before exporting or delivering,
prepare an audience reading for one fresh reader with `check-story.js storyboard/ --text`. Keep the synopsis, identities, prompts, scene cards and planned answers out of this first account. If the export cannot express a cue, supply only its visible action or audible words. After preserving the first account, inspect the actual direction separately.

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/storyboard/references/check-story.js" storyboard/ --sent
```

`--sent` prints the board's video directions and lines. Where a compiled plan matches the
current shot or legacy scene or part, read its outgoing prompt. Keep each exact line
and its delivery in the model’s native soundtrack once, in playback order. Ask the reader to
retell the story from it: when each scene happens against the one before and what told them,
why each decisive choice is made, what each line refers to, what the ending changes.
If the story turns on an exchange, have them point to what the recipient noticed, what they chose to do
and how the scene stood afterward. Compare the retelling with the intent and repair
the action or the line where they differ; an edit
to a card field changes nothing the viewer gets. Report what the reader could not
reconstruct. This is one read, not a score or a gate. The user-requested
[context review](../review-context/SKILL.md) remains the deeper loop.

Set `SB_DOC.speechPlanVersion:1` and `SB_DOC.performanceTimingVersion:1` on new boards.
The latter distinguishes new action timing from legacy audio-clock compatibility: drafting
may show unknown action time, but production needs finite independent-action durations.
Keep `STORY.version: story-v2`, its actual cast and event references, the shot-level
`performance` and existing `STRUCTURE` in `scenes.js`. Do not duplicate dialogue across
independent script files. Generate readable exports from this source. When the user asks
for a check or a blind read, use:

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/storyboard/references/check-scenario.js" storyboard/scenario.md --authoring
node "${CLAUDE_PLUGIN_ROOT}/skills/storyboard/references/check-story.js" storyboard/ --text
node "${CLAUDE_PLUGIN_ROOT}/skills/storyboard/references/check-scenes.js" storyboard/ --draft
```

`--text` exports performed action and audible speech for the blind read. Use
`--text --through=N` to stop after audience event N. It shows numeric references and
only the speaker/listener labels disclosed to the audience. After recording the first
read, `--map` supplies production shot/line IDs, event order and addressees for
findings. Use these exports rather than flattening all actions before all speech or dropping
listeners. Unknown addressees stay unknown; do not infer them from the author's intention.
`make-script.js` serves
user-recorded filming/voice preparation and is not the general whole-story export. A checker
confirms only what it measures. Inspect events across adjacent shots and compare crucial
actions with the visual handoff yourself. Vocabulary review uses speech alone; a silent
story has no vocabulary score. Reviews of planned action do not certify generated acting.

Build the review HTML with [storyboard-design.md](references/storyboard-design.md) and the
bundled `storyboard-html.js`; rerun it after changes. `scenes.js` is the source of
truth; `SB_DOC` holds editorial metadata and real character identities/voice settings.
The cast section links to the shared sheets. Include `storyboard.md`, selected scenario,
local HTML and readable performance. For user-recorded work also generate the shooting
script from [shot-script-template.md](references/shot-script-template.md).

When production is in scope, estimate cost with the installed cost-preview tool and show
unknown prices as unknown. Report canvas, content-derived estimated length, chosen story,
concrete unresolved findings and what media has not been generated or watched. Record only
actual reviews and actual approvals. Stop here for a storyboard request; production and
spending follow existing authorization, and publishing remains a separate scope.

## Requested improvement loops and specialized work

When the user explicitly requests a quality loop, preserve their success criterion and
use fresh independent reviewers. Fix reusable causes in the plugin, then let the author
reload the updated installed skill and continue from the saved draft/checkpoint. A new
author is optional; preserve usable work rather than regenerate it to repeat the test.
Do not have the coordinator patch benchmark stories to raise scores. Work one story at a
time when sequential evaluation is requested. Freeze the rubric before grading, retain
every verdict and recheck each story independently. A request for **over 95** means strictly
greater than 95, with no P0; 95 itself does not meet that request. Never infer a new threshold for ordinary authoring.
See [evaluation cases](references/evals.md) for behavioral regression exercises.

For independent motion examples use [animation-review.md](../produce/references/animation-review.md)
instead of inventing an episode. For existing supplied recordings use the ingest contract.


## Four filmmaking elements and semantic technique choices

Read the catalogue returned by `storyboard_read` (`includeTechniques:true`) before
choosing techniques. Each value `shot_icons` takes has a card there — use, avoid, the shots
around it, what the prompt must name, and how 9:16 changes it — and a use is a practitioners'
convention, not a measured effect. On shot-video boards set generated moves with `shot_icons.move`. Only legacy scene boards use `storyboard_scene.directionDefaults.cameraMoves`. Use `shot_icons` for a still-camera effect or optical focus; give a rack focus its `from` and `to` subjects in English, because `shot_image` stages them and
the scene writer describes them ("The camera slowly pushes in toward …", "Rack focus from … to …").
An action beat can lay a beat accent over its move with `shot_icons accents` — `camera.speed-ramp`
or `camera.impact-shake`, each with `on`, the one moment it fires on in English.
On a 9:16 board the result lists each chosen value's vertical note; read it before the images.
Persist other purposeful choices there through `storyboard_apply`.
The shared source is [film-techniques.js](references/film-techniques.js); exported boards also
carry the complete catalogue as JSON and an accessible icon legend. Choose from
information/action needs, not a diversity quota. Match canonical MS (waist-up), MFS
(mid-thigh), reference panels and camera fields. A static rack-focus cut selects
both ids so the focus change survives the camera icon and provider prompt.
Review actual images and footage before claiming the planned technique was achieved.

Plan one representative opening at every new shot. Write the action and its result in the video direction. Keep a reaction, prop handoff or bystander in the current frame or a continuous reframe/landing while [the deciding change wins the frame](references/directing-grammar.md#the-deciding-change-wins-the-frame). Start a separate shot when that change is hidden, upstaged or too small to read (such as small printed text or a date), or for reveal timing, a time/place change or a verified route limit. A continuous move keeps its waypoints on the same card. For each sustained speaker run in the coverage report, identify what the listener learns, sees or does during each line. Stage any handover or consequence at the moment the words earn it. For the first promise, clue and payoff, check when the viewer can first reach the shot with `check-story.js BOARD --elapsed-before=SHOT_ID`. An untimed take gives an interval for its interior shots. Inspect the images the selected operation can receive and the unbound board pictures before rendering. See [scene video inputs](references/scene-video-inputs.md#plan-the-pictures-before-selecting-the-video-operation).
