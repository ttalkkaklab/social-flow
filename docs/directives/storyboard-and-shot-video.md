# Storyboard, Camera & Shot-Video Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [The deciding change wins the frame (2027-01-01)](#the-deciding-change-wins-the-frame-2027-01-01)
- [Paired H3 camera setups (2026-12-13)](#paired-h3-camera-setups-2026-12-13)
- [Continuous shots and ordered references (owner directive, 2026-12-13)](#continuous-shots-and-ordered-references-owner-directive-2026-12-13)
- [Shot character references (user directive, 2026-12-23)](#shot-character-references-user-directive-2026-12-23)
- [Shot video: one shot, one camera, one call (user directive, 2026-12-11)](#shot-video-one-shot-one-camera-one-call-user-directive-2026-12-11)
- [Action exchanges (user directive, 2026-12-10)](#action-exchanges-user-directive-2026-12-10)
- [Blender animatic after shot direction (owner directive, 2026-12-09; stills for held cameras 2026-12-09)](#blender-animatic-after-shot-direction-owner-directive-2026-12-09-stills-for-held-cameras-2026-12-09)
- [Scene-owned camera movement (owner directive, 2026-12-08; four camera states and cropped micro guides 2026-12-10)](#scene-owned-camera-movement-owner-directive-2026-12-08-four-camera-states-and-cropped-micro-guides-2026-12-10)
- [Generated shot boundaries (owner directive, 2026-12-07; whole sentences 2026-12-09)](#generated-shot-boundaries-owner-directive-2026-12-07-whole-sentences-2026-12-09)
- [Scene camera review before prompts (owner directive, 2026-12-07)](#scene-camera-review-before-prompts-owner-directive-2026-12-07)
- [Storyboard timing](#storyboard-timing)
- [Shot expressions (user directive, 2026-11-16)](#shot-expressions-user-directive-2026-11-16)
- [Dialogue coverage (owner directive, 2026-11-28)](#dialogue-coverage-owner-directive-2026-11-28)
- [One storyboard template (user directive, 2026-10-31)](#one-storyboard-template-user-directive-2026-10-31)
- [Story, characters and lines, icons, images, prompt, approved video (user directive, 2026-10-31)](#story-characters-and-lines-icons-images-prompt-approved-video-user-directive-2026-10-31)
- [Location composition from a set (user directive, 2026-12-03)](#location-composition-from-a-set-user-directive-2026-12-03)
- [Camera moves reach the video (user directive, 2026-11-21)](#camera-moves-reach-the-video-user-directive-2026-11-21)
- [Local storyboard storage](#local-storyboard-storage)
- [Scene video generation — owner directive, 2026-11-21](#scene-video-generation-owner-directive-2026-11-21)
- [Scene production — owner directive, 2026-11-23](#scene-production-owner-directive-2026-11-23)
- [Scenes by story, parts by model call (user directive, 2026-12-03)](#scenes-by-story-parts-by-model-call-user-directive-2026-12-03)
- [Gateway H3 shot pictures (owner directive, 2026-12-04)](#gateway-h3-shot-pictures-owner-directive-2026-12-04)
- [What a scene take must keep (user directive, 2026-12-03)](#what-a-scene-take-must-keep-user-directive-2026-12-03)
- [Total duration paces action, no per-action timestamps (owner directive, 2026-12-17)](#total-duration-paces-action-no-per-action-timestamps-owner-directive-2026-12-17)

## The deciding change wins the frame (2027-01-01)

Adopted after the user corrected shot sizes on several episodes from 2026-12-25 to 12-31.
Shot size serves the feeling only when the person, object or place that carries it is what a
first-time viewer looks at. Before grouping shots, name each turn's deciding change and who shows
it. Keep the performance in one run while that change is readable and dominant. When a larger face
or a louder action competes, compare a view of its own, an over-the-shoulder view it dominates and
a move that arrives in time. Play talk over the shoulder, hold the person who takes in the feeling
alone at `mcu` or closer, and insert the object that settles it, unless a shared or wide frame is
the feeling. The camera reviewer answers for this before approving a shot. This replaces the earlier
practice of staging reactions in the shared view first. Follow
`skills/storyboard/references/directing-grammar.md#the-deciding-change-wins-the-frame`.

## Paired H3 camera setups (2026-12-13)

Keep each camera run and its moments on the board. For gateway H3 on version 2, use
`video_group_preview` to compare adjacent setups in a staged event. Apply eligible pairs
with `video_group_apply` when grouping is requested. Use each saved part once. Separate
other cuts. Earlier one-call-per-shot rules still apply to unpaired shots.

## Continuous shots and ordered references (owner directive, 2026-12-13)

For new generated boards, apply [shot video version 2](../../skills/storyboard/references/scenes-schema.md#continuous-shots).
Keep the same uninterrupted camera run together through 14 seconds inclusive. Give a shot
one opening plus the distinct guides that explain the changing pose, camera and result.
Use order and short descriptions without per-image times. Preserve each attributed turn
and word. A reply, sentence, action phase or continuous reframe alone never forces a cut.
The response that carries the turn follows [the deciding change](#the-deciding-change-wins-the-frame-2027-01-01).
Earlier sentence, speaker, camera-row and per-phase card rules below describe older formats.
Keep existing boards and takes on their saved version.

## Shot character references (user directive, 2026-12-23)

Keep the storyboard face thumbnails and still-image workflow. For video calls on every model send
each selected principal as one sheet: face close-up, front, side and back in a single picture. Use the
same sheet for close-ups, rear views, turns and inserts, and keep any face outside the authored crop
out of the shot. A sheet without a side panel holds the other three views. Send the face alone only
when a body panel is missing.
Reserve slots for speakers and then visible leads. Keep the start picture and report omissions.
Respect selected originals, first-frame-only contracts and Seedance approval for each exact portrait.
See [video routing](../../skills/_shared/video-routing.md#shot-character-references).

## Shot video: one shot, one camera, one call (user directive, 2026-12-11)

A board planned one prompt and one model call for each scene or part, so a band on the review page was
a model call: the thirteen story scenes of `ep03-sixth-red-dot` showed as thirty-seven, and five of the
nine icons on a scene band described a call or a shot. A board raised with
`story_scene {shotVideoVersion: 1, scenes: []}` carries `STORY.shotVideoVersion` and works as a set
does. A scene is one place, one stretch of time and one event. A shot is one uninterrupted camera run
with its own camera work, pictures, prompt and model call. Other boards keep the scene contract below.

The scene keeps what its shots share: place, time, event, the speakers and their reference pictures,
the render mode, the exit transition, music and audience sound, the picture beats, the axis,
continuity, lighting, attention, the camera, lens and depth policies in words and the sound
perspective. In `videoDirection` it keeps `stagedAction`, `sound`, `dialogueVoice`, `fps`, archived
`promptDrafts` and its emotional arc (`emotion`), which is the director's record and is sent to no
call. It has no parts, no opening or ending picture, no prompt, no pacing, no opening positions (its
`openingPositions` list stays empty) and no camera rows; a write that puts one there is refused
(`shot_video_owner`), as is dropping the marker or keeping `sceneCameraVersion` beside it
(`shot_video_version`) and camera work on a board without the marker (`shot_camera_work`). The shots of one scene join on straight cuts: a transition
written between two of them is refused, and the scene's `exitTransition` carries the edit after its
last shot.

The shot states its camera work (`shot.cameraWork`, written by `shot_icons` `move`), its opening
state, action and closing state (`shot_prompt`), its start image (`referenceImage`), its guide frames
and reference pictures, the people it shows, the length of a staged action that runs longer than its
lines (`duration`), and where it needs one a prompt of its own (`prompt_write` with `part` set to the
shot id). Camera work is required on
every generated shot: a full move with its cue, target, path and landing, a micro move, or
`camera.static` with the reason the audience stays in the frame. A held frame with no reason, or a
technique the catalogue does not list, is not camera work: `shot_icons` refuses it
(`shot_camera_work`), a board write refuses it as a schema finding, and a board edited by hand reads
as having none. Nothing is left to the model. A shot without camera work is refused by `shot_icons`
on the shots the call touches, at the completion of the storyboard stage and by `video_plan` for
that shot (`shot_camera_required`), and by the camera review, which cannot record `ready` for its
scene (`camera_review_direction_missing`). `shot_image` draws no picture of a scene that has such a
shot, whichever shot or frame is asked for (`shot_camera_required`). An ordinary board write reports
it.

One call renders one shot: `video_plan {sceneNo, part: <shot id>}`, refused without a shot id
(`scene_shot_required`). Before its call a shot states its camera work and its three states
(`shot_camera_required`, `shot_action_required`). Its stated action is the one statement of what
happens in it: a cue sentence an earlier whole-scene call left on its performance events is not sent,
and the camera review does not read it (2026-12-12). The call receives
the scene's shared rules (gateway H3 leaves out two of them, below), that shot's direction, the voice of the one person who speaks in it and
pictures of the cast it shows (`visual.character`), its speaker first, within the model's limit. A
bystander's picture rides only where the scene declares one for them, and extras are never
referenced, since the start image carries them. The start image records whose head stands inside
its staged frame as the shot opens or as it closes (`visual.locationFrame.headed`), so someone who
enters during the shot is among them though the picture leaves them out, and the call names those
people and a speaker seen speaking. A frame that shows nobody's head is sent neither the scene's axis nor its continuity, and
gateway H3 is told to keep that framing with no face in it. On a bench hand insert the face picture
of the hand's owner, and then the scene's sentences about where its people stand, each brought the
whole table of people into the take (2026-12-12). Since 2026-12-25 a gateway H3 call for one unpaired shot is never
sent them, faces or not: those sentences name everyone in the scene, and a take drew a person and clothes its shot
did not have. The shot's own `space.line`, `space.continuity` and `videoDesign.continuity` still go, the clothes follow
the first sent picture that shows the person, and the plan lists the withheld sentences as `scene_rules_withheld` so the
author can state what the shot needs in `shot_prompt`. A saved prompt goes out as written. Paired setups, whole scenes
and other engines still receive the scene's sentences. The scene's cut plan and the cut cue into the shot
are not sent, since the cut between shots is the editor's. From the card's own `videoDirection` the
call reads its prompt, the sentence it opens on (`emotion`; without one the call opens on what the
shot shows) and a sound of that shot alone; any other key typed there by hand is not sent. Where the
shot's people start is what `shot_prompt` records against its start image
(`visual.video.openingPositions`): a route that prints opening positions reads them there, and
gateway H3 states the opening through the shot's opening state. On a staged action scene each phase's picture is compared with the other phases
of its exchange across the scene's shots (`action_picture_duplicate`). Approval, the
ten attempts and the selected take are per shot (key `3-s0112`). What a model takes beside the prompt
is its adapter's fact in `video-registry.ts`: `pictureInputs` says how many pictures, how many of
them may show a person and whether the start image is reproduced as the first frame or only guides
the composition, and `video_catalog` and the review page read that one table.

A shot's call is sized from what the shot holds (user directive, 2026-12-12). The first raised board
carried a typed length on every shot, divided out of longer calls. On gateway H3 77 of its 104 shots
rendered at the model's shortest clip as typed and 101 would with nothing typed, and the typed number
lengthened fourteen spoken takes past their lines. So nobody types a length for a line. The call asks for the seconds the
shot's lines take at the board language's rate; `duration` is the author's statement of a staged
action that runs longer, and it never shortens a line; a shot that states neither asks for the
model's shortest clip. `story_shot` `duration: null` removes a typed length. A model renders the
request on its own clip grid (`clipFrames`): gateway H3 renders 17k+5 frames and never fewer than
124, so a two-second line comes back as a 5.17-second take, and the shot's action and closing state
say what fills it. The staging sheet plays each shot at that take's length, and a weight stored
when shots shared one call moves no frames between them. The take is kept whole. The plan reports a take half a second or more past what
its shot holds (`shot_take_handle`), the review page shows where the requested length comes from,
and the card's `edit.in` and `edit.out` choose the cut; no trim is applied without the author.

A shot's start image is painted over its staged frame (2026-12-12). `shot_image` composed every
picture again in words: a 7,000-character request named the crop, the axis and the set's inventory,
and the first GPT Image 2 picture came back wider than its staging with the action already under way.
On a shot-video board the request of a staged shot (`staged-frame-prompt.js`) hands the model the
staged frame as Image 1 and says who each stand-in is, by its place in the frame and never by its
flat colour (a colour named in the request came back as that person's clothing); which pictures give
each person's face and body; what the first instant shows, from the shot's opening state; the
scene's continuity and lighting; and where the look of the place comes from. A stand-in the card does
not name, and a named person the frame shows neither as it opens nor as it closes, are reported
(`staged_figure_unnamed`, `staged_cast_outside`). Other boards and unstaged shots keep the earlier request. Three pictures were
read by eye against their staged frames (three people at a table, a hand insert, six people at a
gate in a wardrobe change); no score was taken.

On the review page a shot that is its own call shows its attributes in three labelled rows of square
icons: camera, acting and call. The scene band keeps what its shots share and shows its cast as the
same profile squares; a shot's rows repeat a shared rule only where the shot differs (2026-12-12).

The raise gives every value a call stated one of three ends. It moves to the shots it describes:
a camera row to the shots of its picture beat, the length of a call that rendered one shot to that
shot, its opening picture and opening positions to its first shot, the picture the board read for a generated
shot (a timed start pin, an opening guide frame or a stored start frame) to that shot's start image,
the sound of a later part that rendered one shot to that shot, and its continuity into the states of
the shots that had none. It stays on the scene, where the calls' emotional arcs are joined in order. Or it refuses
the raise
(`shot_video_raise_unsupported`): an episode that already has video jobs; a call's prompt,
soundtrack, source or motion clip, keyframes, ending picture, closing pose reference, pacing notes
beside its seconds, older scene `action` or `camera` words, or one requested take over several
shots; a later part's own frame rate or voice lane, its archived drafts, or a chosen edit into it; a
scene-wide camera technique, a camera row for a beat with no shot, a part that starts at no later
shot of its scene, or a call with no shot that still states a length, continuity, positions or an
opening picture; and what a shot already states otherwise: a card that carries a call field of its
own, camera work beside its beat's camera row, a timeline counted from another shot's first frame, or
a first shot whose start image or opening positions differ from its call's. A continuity sentence a shot
already states in other words is not carried, and the report quotes it (`statesNotCarried`) beside
the shots left with no camera work (`undecided`) and those still missing a state (`unstated`). A
length several shots shared is not divided among them (2026-12-12): the report names those shots
(`unlengthed`) and gives the calls' total beside what the shots' lines and stated lengths come to.
A later part's sound that several shots shared is not carried either, since it listed everything heard
across that call; the report quotes it beside its shots (`soundsNotCarried`). A
build from before this change reads a raised board
and refuses to write it. These checks read the board and the request. The first two takes of a
shot-video board were rendered on a bench copy on 2026-12-12: in each the shot's action filled the
5.17 seconds and its line was spoken once; two takes measure nothing. On boards without the marker the signed direction, review
revisions, write findings and replayed plan ids were compared with the previous build and did not
differ. See [loop 051](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/051-shot-video/loop.md).

## Action exchanges (user directive, 2026-12-10)

An action scene held its blow and its result inside one card: the picture showed the moment
before, and the impact and the reaction reached the video model as words. So a scene whose event
is a fight, a chase, a sports play or other staged contact sets `videoDirection.stagedAction: true`
and plans each exchange in `pictureBeats` as three beats in order, each with
`action: {exchange, phase}`: `start` (the move begins, nothing touched), `change` (the instant of
contact) and `reaction` (its visible result; a second reaction beat is allowed). On legacy boards each phase is its
own shot with its own opening picture, and all three ride in the scene's video request as
references; on a shot-video board each phase is its own call and carries its own picture
(2026-12-11). `story_shot` `completeScene` adds the cards.

A board write refuses what it introduces: a staged scene without a whole exchange
(`action_exchange_required`, `action_exchange_incomplete`), phases without the flag
(`action_flag_required`), an action one-take (`action_one_take`), phase shots cut out of the
order of their beats (`action_order`, also refused at `video_plan`), a part that starts inside an
exchange (`scene_part_action_split`), and contact words in the scene's English direction with no
`stagedAction` decision (`action_decision_required`; an explicit `false` is the author's record
and stays reported). The word list misses plain wording, so a new board carries
`STORY.actionDecisionVersion`: there every scene's `videoDirection` states `stagedAction` true or
false whatever its words, `video_plan` refuses a scene with no decision, and no write drops the
marker (`action_decision_version`). Older boards keep the word list. A scene that already read
this way is reported, since its pictures and takes may exist. `shot_image` and `video_plan` refuse while a phase has no card (`action_shot_missing`).
`shot_image` writes the phase into the image prompt and its basis. `video_plan` refuses a phase
picture with no `shot_image` record, one drawn before its phase, two phases sharing one picture,
a phase picture the request leaves out and a prompt, stored ones included, that does not state the
phase in that shot or name its picture there (`action_picture_unrecorded`, `action_picture_stale`,
`action_picture_duplicate`, `action_image_unbound`, `action_phase_unstated`,
`action_picture_unnamed`). Split hints name a seam that keeps each exchange
whole. `storyboard_read.actionCoverage` and the plan's `actionReferenceCoverage.exchanges` list
the shot and picture of every phase. These checks read the inputs; whether a model follows the
pictures is not measured. See [fight staging](../../skills/storyboard/references/action-direction.md#stage-a-fictional-fight)
and [loop 050](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/050-action-exchanges/loop.md).

## Blender animatic after shot direction (owner directive, 2026-12-09; stills for held cameras 2026-12-09)

As soon as a storyboard scene has its directed shots, render its Blender staging contact sheet (`clips:"none"`). Frame each shot from its size, angle, subject and camera side. Stage holds and camera moves from their opening through each cue and waypoint to the landing. Stage moving and held shots as opening, middle and closing stills. Blender previz movies (`clips:"all"` or `"moves"`, and any subtitled copy) are optional and run only when the owner explicitly requests them (2026-12-27); when requested on a shot-video v2 board, render shots concurrently per shot in separate sessions without replacing verified staging stills, then optionally assemble a joined/subtitled reel reusing cached clips. Never send a preview movie to a video model. Each scene or part has one contact sheet with a row per shot in cut order. Read the cuts on it, check the sampled moves and correct the staging before generating shot images. A reworded card with the same set, camera and blocking keeps its rendered frames. Return the current contact sheets with the storyboard. The review page shows each scene's previz beside its video at the same size. Follow [compose-blender](../../skills/compose-blender/SKILL.md).

## Scene-owned camera movement (owner directive, 2026-12-08; four camera states and cropped micro guides 2026-12-10)

Direct generated camera movement in the scene's `directionDefaults`, keyed to its picture beats; a shot-video board states it on each shot as `shot.cameraWork` and has none of the scene rows below (2026-12-11). Each beat is a full move, a micro move, a hold with its reason (`cameraHolds`), or the scene's `cameraRest`: `locked`, or `unset` to leave the camera to the video model (2026-12-10). For a full move record the motivating cue, subject, travel and landing in `cameraMoves`. On the corresponding uninterrupted shot, draw the start and end as guide frames and add a waypoint when the route or reveal needs one. A micro move (`amplitude:"micro"`) records its cue and subject. A micro dolly adds a `scale`, and its second composition is cropped from the shot picture, so no extra image is generated (2026-12-10). A board started before the four states takes them after `storyboard_scene` raises it with `sceneCameraVersion: 2`. Board writes, `storyboard_read` and `video_plan` report holds with no reason, beats left to the model, travel verbs in a policy whose beats hold, a staged route that turns past its technique or loses its target, a repeated technique and a held turn; none refuses. Give every generated shot one representative opening. Describe gestures, reactions and the closing state in its video direction; on a staged action scene the change and the reaction of each exchange are shots of their own (2026-12-10). A cut to a detail or another viewpoint gets its own card and opening. Count moving-camera waypoints separately from openings. Keep the setup, spoken turn and cut count intact when adding a waypoint. Check the actual reference bindings before generating.

## Generated shot boundaries (owner directive, 2026-12-07; whole sentences 2026-12-09)

On legacy boards, open a shot at each new speaker and spoken sentence, and whenever the camera composition or shot size changes. Combine simultaneous boundaries. Keep each spoken sentence whole on one shot, whatever its length; a line's duration never opens a shot, and a view change waits for the sentence's end or becomes a continuous move (2026-12-09). Board writes refuse a shot that newly holds part of a sentence or a second one (`shot_sentence_split`, `shot_multiple_sentences`) and a card whose direction newly changes composition or size (`shot_setup_change`); one already on the board is reported, since its media may be cut to it. A continuous camera move can stay in one shot. Draw every opening and bind it in the compiled video request. When an operation runs out of composition inputs, generate the same scene in parts at an existing cut. Keep the exact words in the native soundtrack.

## Scene camera review before prompts (owner directive, 2026-12-07)

Direct the whole scene first. Write the camera’s opening position, trigger, route and landing or the reason an audience stays in a held frame. Then select the shot openings and intermediate compositions. Before drafting a scene or shot prompt, have a fresh reader challenge that scene’s camera, correct open findings and record the review of the current revision with `scene_camera_review`. A review covers every part of its scene, and on a shot-video board it reads each shot against its own camera work (2026-12-11). There a later edit reopens the edited shot, its joins and the shots whose camera was judged beside it. The rest of the scene stays approved (2026-12-30). Read-only inspection of an older board and playback of existing takes stay available. See the [pre-prompt check](../../skills/review-camera/SKILL.md#before-authoring-prompts).

## Storyboard timing

Across channels and video models, write duration at scene or generation-part level. Describe each shot by its action, dialogue and cut cue. Omit per-shot durations and time ranges from authored boards and generation prompts. On a shot-video board the shot is the generation part: its call is sized from its lines, it states a `duration` only for a staged action that runs longer, and its prompt still carries no time range (2026-12-12). Preserve measured media timing for editing and playback.

## Shot expressions (user directive, 2026-11-16)

Characters smiled through scenes of alarm: the shot story names an action, the face panels and
sheets carried smiles, and nothing told the model what the face shows. `shot_characters` takes
an `expression` per on-screen character — English visible cues (brows, eyes, mouth, posture)
read from the scene's situation, silent listeners included — and `shot_image` and `shot_prompt`
write it into the image and video prompts; the video prompt asks for it to be held to the last
frame. `shot_image` warns `expression_missing` for a face without one and never refuses. A
sheet's `appearance` describes structure: `character_panel` leaves smile, grin and laugh clauses
out of the neutral face panel and reports them. The moment-before rule is about movement; the
opening face already shows the shot's emotion. See `skills/storyboard/SKILL.md` §3.

## Dialogue coverage (owner directive, 2026-11-28)

On a version 2 board, keep consecutive attributed turns on one continuous camera run up to 14 seconds while [the deciding change](#the-deciding-change-wins-the-frame-2027-01-01) wins the frame. Legacy shot boundaries keep their original speaker rules. Silent listeners may remain visible. Scene-level pinned-voice limits still apply across cuts.
Choose the scene's visible evidence before cast/lines: speaker-facing OTS or close-ups
when the face matters, purposeful off_screen speech over listener reactions, details,
POVs or spatial views when those carry the change. Addressing a listener never requires
that listener in the crop. Preserve emotional behavior until a visible event changes it;
inspect the sequence rather than imposing shot-size quotas. Preserve the axis, eyelines,
story order, acting and line IDs.
Follow `skills/storyboard/references/dialogue-coverage.md`.

Give each spoken line a short English `acting.direction` in `shot_dialogue`. Translate
the scenario note or choose the delivery from the speaker’s intent. This includes
off-screen voices, narration and thoughts. Missing delivery blocks the write, handoff,
video prompt and new generation plan (`shot_acting_required`). Preserve each cue with
its turn in the final request, even for a repeated speaker or a shortened prompt.

Silent shots use image2video rather than MSR. Mark a thought as `voiceover` attributed
to the thinking character, keep mouths closed and put its exact words and private delivery
in the native-soundtrack request. Split mixed physical/inner speech when the selected
operation cannot voice both. Existing usable clips do not require regeneration.

## One storyboard template (user directive, 2026-10-31)

`skills/storyboard/references/storyboard-html-template.html` is the storyboard design for every
episode. `storyboard-html.js` copies it with its helpers, keeping only `<title>` and the
`SB_DOC` block. Design changes go into the bundled template, not into an episode or library copy. Each shot and
`STRUCTURE` scene carries a one-sentence `summary` of its story for the review.

## Story, characters and lines, icons, images, prompt, approved video (user directive, 2026-10-31)

Once the scenario is settled, the storyboard's first step writes only the story, one layer at a
time: `story_sequence` → `story_scene` → `story_shot` (one sentence per shot). No image, speech,
prompt, camera or dialogue work happens in it. The second step sets each shot's characters with
`shot_characters` (or none), then each character's lines with `shot_dialogue`. The
scene owns the production route (`storyboard_scene.scenes[].render`), shown on its heading. The
third step sets the shot attributes the review shows with `shot_icons`: size,
angle, camera move and frame plan. Omit depth by default on live-action shots. Specify it only when the viewer must discover a cue through selective focus, read several planes together or follow a focus change. Use `next` for separately assembled cards. Inside a generated take the incoming shot’s `transitionCue` directs the video model. The scene’s `exitTransition` directs the editor once after the last part. The generation icon names the primary input (T2V, I2V, A2V or V2V). A saved LTX request can also show MSR conditioning in its details. Each tool refuses a layer
whose parent is missing (`story_order`); `shot_characters` waits for a story with no gaps and
`shot_icons` for every shot's characters. Inside an episode a new board starts with
`story_sequence` — `storyboard_apply` does not create one — and carries
`STORY.authoring:"story-first"`; on such a board every writer refuses a shot without its story,
and lines or icon attributes before the shot's characters. Its cast comes from
`storyboard/cast.json` alone (`SB_DOC.characters` adds detail, not members), and `shot_characters`
and `shot_dialogue` repeat the cast check above; `shot_characters` refuses a `voiceOnly` character
on screen (`cast_voice_only`). Older boards keep their contract.
`production_workflow` completes a story-v2 `text_storyboard` only with every shot story and
every shot's characters written (`story_outline_required`).

After the Blender staging sheets and real background panels are ready, make each picture shot’s start image with `shot_image`. Its staged frame supplies composition (Image 1) and the real place panel supplies background appearance (Image 2). Character panels, location and prop sheets supply appearance. The shot’s size, angle, depth, techniques, episode style and English description inform the prompt. It runs
`image_plan` → `image_execute` with the saved model. An end image follows only for a
`first_last` shot (`frame:"end"`, edited from the start image). A model that takes one
picture refuses (`image_references_unsupported`); the user chooses the replacement. The storyboard stores shot action, closing state and diegetic sound as attributes before or after shot images. A video request runs `video_plan` on the current scene and its ordered shots, or on one shot of a shot-video board.

On MSR the start image rides in the background slot and the plain
place picture stays out. Each shot's video then waits for the user's yes to its plan
(`video_approve {planIds}`), or their approval of every shot (`video_approve {auto:true}`);
`video_execute` refuses otherwise (`video_approval_required`). The session never records an
approval the user did not give.

## Location composition from a set (user directive, 2026-12-03)

2026-12-22 update. Design each physical place as a [complete filming set](../../skills/storyboard/references/whole-location-sets.md) from the first shot. Keep one editable Blender master across the property. A restaurant includes its surroundings, street access, parking, entrance, dining and service areas, kitchen and toilets. Resolve the site once across episodes and move the camera within it. Give the authoring model freedom to design the architecture, working fixtures and sight lines. Since 2026-12-24 build sets and props at the highest quality, with real colours, materials, lights and small fittings, and compare the `location_manage look` renders with photographs. Composition guides and the preview film stay grey. The photographic references still decide the look of generated pictures. Inspect the full site, including future angles, and repair weak areas before shooting.

Shot images kept moving the camera and the people: no channel had built a set (0 of 319 boards),
so each picture recomposed the room from one sheet panel and the prompt, and the front and back
panels were drawn as two different rooms. Build shared sets in Blender before the storyboard animatic. Bind camera and blocking per shot. The staged endpoints guide image composition and the sheets supply appearance. The standalone three.js guide remains available for location planning. `location_manage match`
renders the sheet's front and back cameras so the panels are painted from the set, and scores
existing panels against it. The guide camera holds everyone the shot shows (`visual.character`), seen from the view subject's bearing. On that
lane Image 1 asks for the crop and each person's place on screen, and the prompt states the same placement in words
measured from the set camera (side, head position, body turn, depth order). In the pilot the image model followed
the words and the place picture over the grey guide: the words put the people on their sides of the frame, while the
guide's camera distance and foreground framing were often not kept, so inspect the overlay for the camera too. After a picture is recorded its composition
check (edge recall beyond chance against the guide) and an overlay with each guide figure outlined in its colour go
into `visual.locationFrame.check`. `location_set_recommended`, `location_panel_misaligned`,
`guide_cast_outside` and `composition_off_guide` report; none refuses. Since 2026-12-27 `shot_image` requires both the current Blender composition PNG (Image 1) and the real place panel (Image 2) for every filmed zone on a `wholeSetVersion: 1` board when the model takes more than one reference — refusing missing panels, grey survey or staging-guide copies (`location_panel_missing`), and refusing if reference capacity would drop the required place panel (`location_panel_omitted`); older boards and one-picture models get a warning. The score reads layout, not likeness or people,
so check the people on the overlay. See
[location assets](../../skills/storyboard/references/location-assets.md) and the pilot in
[loop 044](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/044-location-composition/loop.md).

## Camera moves reach the video (user directive, 2026-11-21)

The mochi_bo boards held 337 of 390 video shots and left 29 unchosen in the 2026-11-20 sample,
mostly through one `shot_icons` value mapped over every shot. Of 24 planned moves, 23 used a
hand-written prompt. Those requests need individual inspection. EP05 s0015 asked to preserve
the composition and the sampled frames hold it. EP01 s0104 requested a right pan and the
cafe doorway shifts left in the footage. On the GenAI image and MSR lanes, which take
2,000 characters, 97 of 185 board prompts ran past it (the
audio-to-video lane takes 5,000, and its prompts were rewritten by hand all the same). So
`video_plan` compiles the board prompt to the adapter's limit, leaving out design notes, the
extra vocal details and then expressions. Preserve camera, action, words and each
spoken turn's delivery. An action or landing that contradicts
the board's move is named (`camera_move_contradicted`); `shot_icons`
names video shots left with no move (`camera_move_unset`) and a call that holds every video shot
it sets; board writes count unchosen moves. Each of these reports; none refuses, and no share of
moving shots is asked for. These observations cover two clips. See
`skills/storyboard/references/action-direction.md` and `skills/generate-cut-videos/SKILL.md`.

## Local storyboard storage

Save episodes under `data/<channel>/episodes/<topic>/storyboard/`. Use the bundled
HTML template and local scenes.js. Keep approvals, research and production records
locally. Follow `skills/storyboard/references/storyboard-design.md`.

## Scene video generation — owner directive, 2026-11-21

Write one storyboard card per shot and compile one video request per scene, or per part of a scene generated in parts, or per shot on a shot-video board (2026-12-11). A cut to a new setup starts a shot. Continuous camera moves and entrances stay on the current card. An explicit one-take request uses one uninterrupted shot. Record each shot’s scene-frame interval, framing, action and image roles. When a cut inside the take needs specific timing or motion, give the incoming shot a transition cue. Set the edit after the scene on its exitTransition. Inspect the actual opening image. Describe each character’s position or off-screen starting place, their emotional change and the essential action at the visible landmark. Use the authored lines and the saved model selection, including distilled LTX first-frame and subject conditioning where supported. Scene audio spans the cuts once. Carry every designated input to the selected adapter or report its shot, role and frame before generation. See [scene generation](../../skills/generate-cut-videos/SKILL.md).

## Scene production — owner directive, 2026-11-23

Declare everyone who speaks in the story scene. Submit one scene with `video_plan {episode,sceneNo,requestId}`; a shot-video board adds `part`, the shot id (2026-12-11). The planner chooses an operation from the saved model and the authored inputs.

Allow up to ten video generation attempts per scene in an episode, or per part of a scene generated in parts, or per shot on a shot-video board, including the first. Count managed jobs by their recorded `sceneNo` and `part`; takes of the whole scene count toward part A. Editing the scene's shots or prompt keeps its existing attempts. A numbered approval applies only to the matching attempt within the limit.

Each generated shot needs a composition image before video planning. The scene opening can cover its first shot. For each later shot, attach `referenceImage` or a start image at the opening frame of its per-shot timeline. The selected operation determines which images the provider receives.

- Use an opening image for a picture with no visible dialogue. Include the exact words and delivery for all speech, including off-screen lines, narration and inner thoughts, in the video request. Use the model’s native soundtrack and set the separate speech engine to `none`. Stop planning if the selected route cannot carry the delivery. On gateway H3 and LTX an explicitly declared silent face can fill an available character picture slot. For other visible people on GenAI their look comes from the shot pictures `shot_image` draws from the sheet panels; the scene sends no picture of them and the plan names each one it leaves out (`scene_reference_omitted`). A shot's own call on a shot-video board references the cast that shot shows, its speaker first, within the same budget (2026-12-11). On other engines declare visual references for silent cast members whose appearance must carry through.
- Use audio-to-video when a finished scene-length recording must drive the performance, regardless of how many people speak on it; GenAI scene mode renders its own soundtrack and refuses such a scene. Generate a fresh speaking take for a changed line. Post-render lip-sync of synthesized speech to existing footage is forbidden, including after a failed native take or a voice change.
- For authored dialogue in pinned character voices, bind each speaker's sample to their identity. A production GenAI scene reserves its two character picture slots for its speakers first (2026-11-27): a natively voiced line needs its speaker's picture because the pinned voice rides on it. One speaker can use a face and a body panel; two use one face each. Props share the four subject slots, and the background and shot openings have their own inputs. For a continuous run, check voice capacity before submission and report any unsupported turn without changing the cut plan. Report the affected scene and speakers before submission if the model cannot carry them together. Preserve its shot order and scene number.
- Seedance 2.0 reference accepts up to nine images and three audio clips in one request. Its opening image guides composition. Veo can generate dialogue when the board explicitly selects `videoDirection.dialogueVoice: "model_generated"`. Its Standard/Fast asset mode accepts up to three images of one subject. The planner reports any required input the selected operation cannot send before approval.

Before generating images, save the scene's seats or standing marks, fixed landmarks, facing and camera axis in `story_scene.directionDefaults`. Compose and inspect the first shot before the other shots. `shot_image` uses the first available scene image for the physical layout of later shots in the same space. The authored shot still defines the current viewpoint, crop, expression, action phase and prop state. A built set with actor blocking takes precedence. See [scene image generation](../../skills/generate-cut-images/SKILL.md).

## Scenes by story, parts by model call (user directive, 2026-12-03)

A storyboard scene follows the shooting script: one place, one continuous stretch of time and one
event. A new scene starts when the place changes, the time breaks, or the scene's value has turned
and a second event begins; a new view, a new speaker or a model limit never starts one. A scene
longer than one model call, or with more voices than one call binds, is generated in parts, S#3-A
and S#3-B: `story_scene` `parts` names the shot where each later part starts, and the scene keeps
its number, place, time, event, music and notes. The author picks each start at a completed action,
reaction or thought from the shots `scene_duration_exceeded` and `scene_cast_exceeded` name. Parts
need no separate request; a new story boundary (`story_scene.split`) still needs the user's. A
shot-video board has no parts: every shot is its own call (2026-12-11).

The scene's own `videoDirection` and frames direct part A. A later part carries its own prompt,
audio, `referenceContinuity`, `h3Pacing` and motion references on `parts[].videoDirection` and
inherits the rest. `video_plan` `part` plans one part as one provider job over its shots, with
timelines and keyframes counted from the part's first frame. Each part has its own ten attempts
(takes of the whole scene count toward part A), approval and selected take (key `3-B`), and
`storyboard_apply` `splitReferenceScenes` writes parts instead of renumbering scenes. A part opens
on its first shot's composition picture and the previous part's closing state; the last frame of
one part is not chained into the next, and H3 native music is composed per part, so a seam can
change the music. Existing boards keep their scene numbers. A revised take reads its current
storyboard prompt. Keep previous takes in the production history.

## Gateway H3 shot pictures (owner directive, 2026-12-04)

Author an ordered composition, action and any spoken turn for each shot. Choose one `h3Pacing.seconds` value for the scene or part. Leave shot durations, frame intervals and motion beat offsets empty; on a shot-video board each shot's lines, or the longer staged action it states as `duration`, pace its own call (2026-12-12). H3 uses the opening and closing shot compositions as untimed guides. Select an intermediate composition as a video reference when the shot needs it. A gesture, spoken turn or reaction can cue the next view. Keep legacy scene-length checks when reading an older timed board.

## What a scene take must keep (user directive, 2026-12-03)

Scene 2 of `doorstep-running-shoes` came out with every line early, the wrong words on the
note and a still frame spliced over its end. Its board held 19 s across five shots; `h3Pacing`
asked H3 for 14.375 s, its one-request ceiling, and nothing reported the squeeze, because a
paced scene's length was read from the pacing and not from the shots. The English check refused
the note's words, so they left the prompt, and the text-free sentence banned all letters. The
second take, a planned revision, sent the first take's request byte for byte: H3 does not send
`videoDirection.prompt`, where the revision's wording had gone.

So a board scene longer than H3's ceiling is treated at board writes as an unpaced one is
(`scene_duration_exceeded`) and refused at `video_plan`, with or without `h3Pacing`; pacing sets
the take's length and never shortens the shots. Shorten the shots or lines, or generate the scene
in parts. Words a prop displays ride in quotation marks in the
board's own language, and the refusal for non-English direction says so; a scene that quotes
words outside its spoken lines gets a text sentence that allows exactly those words on their
object and still bans subtitles and captions. H3 names each middle shot's own composition picture
in that shot's paragraph unless the author already placed it, and sends the stored
`videoDirection.prompt` as written when one is saved (2026-12-06), so the plan id follows that wording. A
`purpose:"revision"` plan that names a base and sends the same prompt, references and settings is
refused as `video_revision_unchanged`; a new take, or a final from a draft, still plans. The
opening-position refusal asks where each person is in the opening picture and to write an
off-screen start for anyone it does not show. These change no rendered take; none of the new
prompts was rendered.

## Total duration paces action, no per-action timestamps (owner directive, 2026-12-17)

Across all video engines (Google Flow, Veo, gateway H3, LTX, Seedance), do not attach per-action timestamps (`actionCue.atSeconds`, `actionCue.basisSeconds`, or `0-2s:` ranges in prompt prose) to `moments[]`. Calculate the total clip duration and frame count directly from the number of action beats, kept slightly tight (~1–1.3 s per fast beat) so the motion stays snappy without slow-motion drag, while keeping camera work and single-weapon continuity explicit.
