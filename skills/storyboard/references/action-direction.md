# Character action, camera and cutting

On a [version 2 board](scenes-schema.md#continuous-shots), one uninterrupted camera run up to and including 14 seconds is one shot and one video call. Name its move with `shot_icons` `move`. Bind the phases of an exchange to `moments[].beatKey`. Give each phase a distinct required picture. Show the pictures in order with descriptions. An actual change of setup or time starts another shot. On version 1 each phase has its own shot. Both versions keep camera work, length, positions, pictures and the optional prompt on the shot. Scene or part requests below apply only to boards without `STORY.shotVideoVersion`.

## Preserve the requested action

Use the same check on every channel, provider and retake. Start from the approved instruction. Record who acts, what changes, why it changes and what the viewer sees afterward. Keep the requested cause, roles and outcome through every rewrite. A mutual collision or an unexplained fall changes a directed event. Only stage a collision when the source calls for one.

## Rehearse a physical change

Use `action_rehearse` before drawing the next setup. Copy the selected tool and model exactly. For the Flow editor use `google_flow_frames` or `google_flow_ingredients`. Read the operation and picture roles before proposing new coverage. A diagnostic cannot choose a provider.

1. Give each beat its moment ID, rhythm and English motion. Name the support, the path past a fixed mark and the lasting result. Use incidental for an accidental brush. Let a miss clear the silhouette. Use a separate kind on the counter, then show weight transfer before the fall. State two simultaneous motions once with a counterRhythm. Do not add an event to fill extra frames.
2. Use one track key per invariant. Compare the last visible state with the next opening, including the people who wait and the props left behind. Pass `finalTracks` as `initialTracks` for the next run. Mark an unseen interval with `observationGap`. A mismatched state still needs a visible handoff or a deliberate editorial reset. Record conflicts and return the decision to the writer.
3. Supply the speech floor and seconds reserved for serial activity on each shot. Keep exact dialogue on the board. Read the result aloud and rehearse at normal speed. Compare held beats with authored pace. Preserve a fast drive, a slower brake and the cost of landing when the story calls for all three.
4. For a new scene use ordinary authoring. To enrich an existing continuous scene copy each current visible as motion and retain all existing cues. Omit support when enriching existing shots. The writer checks every proposed response and outcome. Reject duplicate actions. Keep every other moment field intact.
5. For an additive edit of one complete v2 scene on one verified route, pass the same rehearsal input as `actionRehearsal` with `preserveAction:true` to both `shot_composition_preview` and `storyboard_shot`. Include boardRevision equal to the current board SHA and either inherited tracks or a reason for starting fresh. Patch only id, scene, unchanged summary and complete moments. Match the grouping, pace, expectedSha256 and returned proposalId. Revise the scene separately if the pace must change. Repeat on a fresh board revision. Ordinary rewrites require their own review.
6. Compare the final unsigned actionDirection with the plan, picture slots and compiled words. A `local_pose_only` guide stays off the wire. Inspect the written event without its guide. Disclose these local pictures with the prompt and cost. After the user approves that plan, repeat its sorted shotId/momentId list in `video_approve.localPoseIds`. Preserve existing speech, camera, selection and attempt rules.

## Write the performance before the prompt

1. Identify what each participant wants to keep, what changes their expectation and how the viewer can see the cost. Keep the private motive in the plan. Put the glance, posture, breath or loss of balance on screen. Use the approved tone. Deliberate comic timing, stillness and slow motion are valid choices.
2. Inspect the Start image. Locate each person relative to one fixed landmark and read the movement already underway. Choose a camera path that keeps the other person's response visible. Preserve screen direction while letting distance and positions change.
3. In each moment write the initiating change in `visible`. Put the other person's simultaneous, observable response in `actionCue.response` and the change still visible at the next beat in `actionCue.consequence`. Use only fields that add new information. The next moment begins from that changed state. Keep every approved story event and its original participants. For solo action the environment or object may supply the response.
4. Compare similar moments side by side. If both end in the same stance, location and emotion, decide what actually changes the second time. Repeated flashes, sounds or adjectives cannot supply a missing event. A deliberate repeated gesture needs a story reason. A serious scene loses its stakes when a participant waits passively or resets after every surprise.
5. Rehearse the whole shot at normal speed. Allow a shift in rhythm when someone notices, reacts and recovers. Carry movement through a change in direction with balance, clothing and surroundings. Align the native location sound with the visible changes. If the user extends the shot, rebuild the middle from the story. Never assign the spare seconds to one reaction or invent a new outcome. When the available action runs short, report that before rendering.
6. For Google Flow and gateway H3 use one ordered performance without per-action timestamps. Keep the moment list even with a single Start image. Omit `actionCue.atSeconds`, `actionCue.basisSeconds` and `0-2s:` ranges (`action_cue_timed`). Instead, reflect the desired action speed in the total generation duration (`duration`, `h3Pacing.seconds` or Flow `seconds` — roughly 1–1.5 s per fast combat beat rather than stretching a short exchange over 12+ s). Never derive model timing from `readWindow` or Blender frames.

For example, on a six-second shot a courier and a porter struggle to save a parcel. The following excerpt shows the action fields only. Keep the shot's actual IDs, picture roles and beat bindings.

```json
[
  {"visible":"A parcel slips off the moving cart.","actionCue":{"response":"The porter sees it tilt and stops smiling."}},
  {"visible":"The courier lunges after the parcel.","actionCue":{"response":"The porter catches the cart as it rolls away.","consequence":"The cart stops beside the arch, leaving the courier alone in the road."}},
  {"visible":"The parcel lands in the courier's arms.","actionCue":{"consequence":"The courier sinks under its weight and stays crouched as the porter exhales."}}
]
```

In this example the short draft adds the rattle of wheels, a skid and a muffled thump. The compiler adds the three events exactly where the board places them. Keep the approved action and ending sentences in the moments. Do not paste another account of the same events into the draft.

### Action references by model

Choose the provider from the user or channel before preparing inputs. Apply the same method to retakes. Keep explicit source edits and custom guide lists intact.

**Gateway MiniMax H3.** On a continuous v2 shot, draw each decisive change as a finished production picture at the planned angle. Mark contact with `pictureBeats[].action.phase: "change"` and link its key to a required moment. For a release, reveal or other change outside an exchange use `pictureNeed: "required"` and `referenceUse: "composition"`. Record the pictures with `shot_image`. With action policy 1, planning selects the opening, changes, required compositions and camera anchors in order. Additional pose studies stay local unless selected. Inspect the submitted labels, appearance and order within the nine-picture limit including cast. Never attach a motion movie to a new H3 shot or pin a change to an exact frame.

**Premium video reference models.** For staged action on Higgsfield, Wan, Seedance, Muse or Kling with video reference support, render a separate [cuboid motion track](cuboid-motion.py). Use the approved duration, aspect ratio, stage coordinates and camera work. Give each participant one colored block. Key anticipation, contact, recoil and settling separately. Preserve bystanders, depth order, props and the final positions of fallen actors. Keep the camera on the planned path through contact. Inspect the whole movie for sliding, intersections, timing and framing. Never use the review animatic or articulated mannequin render as this input.

Run from the storyboard directory with the plugin root in `PLUGIN_ROOT`. Write the shot-specific track first. Coordinates are metres, Z up. Each block key holds a zero-based frame, centre XYZ and XYZ rotation in degrees. Camera keys hold a frame, position and look target. Include the first and last camera keys. This compact example shows one push.

```json
{"size":[960,540],"fps":24,"frames":96,"lensMm":35,
 "camera":[[0,[0,-6,1.3],[0,0,1]],[40,[0.45,-5.6,1.1],[0,0,1]],[72,[1,-5.8,1.7],[0.95,0,0.85]],[95,[1.1,-6.1,1.9],[0.95,0,0.85]]],
 "blocks":{
   "lead":{"size":[0.5,0.4,1.8],"color":[0.04,0.11,0.6],"keys":[[0,[-1,0,0.9],[0,0,0]],[40,[-0.25,0,0.93],[0,6,0]],[65,[-0.4,0,0.9],[0,0,0]]]},
   "rival":{"size":[0.5,0.4,1.8],"color":[0.7,0.1,0.04],"keys":[[0,[0.4,0,0.9],[0,0,0]],[40,[0.4,0,0.9],[0,0,0]],[58,[1,0,0.82],[0,45,0]],[72,[1.6,0,0.25],[0,90,0]]]}}}
```

```sh
blender -b --factory-startup --python-exit-code 1 -P "$PLUGIN_ROOT/skills/storyboard/references/cuboid-motion.py" -- motion/s0001.json motion/s0001-cuboid.mp4
```

Attach `motionReferencePaths:["motion/s0001-cuboid.mp4"]` on the same row in `shot_composition_preview.draft` and `storyboard_shot.shots`. Give revised clips a fresh filename ending in `-cuboid.mp4`. Clear obsolete `actionGuides` or `motionReferencePaths` with null when changing routes. Verify the video role, approved shot pictures, character images and voice references in the outgoing request. Use the movie only for blocking, timing and camera movement. Render the intended appearance throughout, with no visible blocks or unplanned cuts.

When the user or channel specifies Higgsfield MCP Wan 3.0 (`wan3_0`), use that MCP directly. Inspect its current limits, attach the silent track as a video reference and the production pictures as image references, and identify each role in the prompt. Keep native dialogue and voice bindings. Check the quote and the actual output. The gateway Higgsfield catalog and HappyWan have separate model identifiers. Do not substitute either for this MCP selection.

### Camera and motion
- **Establish the action in one opening picture.** Show both fighters, their weapons and the shared space. Write each phase in order in `pictureBeats[]` and `moments[]`. On gateway H3 include the decisive change in the same framing as the action. In Flow keep `noPreviz: true`.
- **Choose extra H3 guides for one continuous shot.** When the author approves multiple production stills, set `storyboard_shot` → `shots[].actionGuides` on a version 2 board. List the opening first, then each guide in performance order. Use a guide ID, moment ID, one-based `guide-N` or storyboard-relative path. Include required compositions and every camera anchor. Two portraits leave room for seven pictures in H3's nine slots. Record each picture with `shot_image` and verify its label in the compiled prompt. Use one duration for the whole shot. Leave Blender previews and proxies out. Set `actionGuides: null` to restore the default.
- **Carry the reaction forward.** Preserve the established scale. Let the larger figure's movement take time to settle while the second figure starts reacting. Keep the effect of one event visible until another event changes it.
- **Move for a reason.** Choose one move or an intentional hold. Keep enough ground visible to read a change of balance. A camera that perfectly tracks both people can hide their travel. Use background parallax or let the view catch up.
- **Describe what moves.** Let the opening picture establish appearance. Put movement in the ordered moments and use the draft for additional visual or sound cues. Use a visible change in the surroundings to make travel legible.
- **Start in the pictured state.** Never ask someone to enter a pose they already hold. Preserve identity and the current object state. Avoid theatrical resets between events.
- **Evaluate each moment along opening → path → landing.** In a continuous v2 shot (up to 14 s), a single camera run may open wide (`fs`/`mfs`) for spatial relation and contact (`start`/`change`), hold body consequence, and push in to a tight non-pose landing (`cu`) for the emotional reaction. Never force a quiet insert inside an action scene into wide framing, and never let three or more consecutive tight action shots run without a spatial reset.
- **Stage 9:16 vertical action along depth (Z-axis) and height (Y-axis).** Avoid fast horizontal pans (`camera.pan-left`/`pan-right`/`whip-pan`) across narrow vertical frames; stage foreground-to-midground depth, vertical tilts, or motivated push-ins/pull-outs while keeping primary contact and faces inside the central 30%–70% vertical band.
For a change during travel, set the moment's `cameraSize` to the planned crop in the continuous video or bind a composition guide with `momentIds`, `framing.subjectId` and `framing.size`. Keep any required action pictures. The crop describes the video even when a guide serves only as a pose. A close landing cannot establish the framing of an earlier impact. For a decisive read, set `requiresRead` and its source `readWindow`. Check the visible support foot on kicks, the gap at closest approach on misses and the grip through sustained action. Keep a single run when each moment reads.

Respect an explicitly requested tempo, fixed view or noncontact event. Choose a camera path that reveals the cause and lands on the consequence. Check both silhouettes at the decisive moment. Keep a continuous setup together within the model limit and the 14-second board limit when one uninterrupted run is intended.

Inspect the resolved request, including inherited text, reference order and native dialogue. Keep review movies local. Follow [action references by model](#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes. Ask an independent reader what happened before showing the intended answer. Verify the retained playback at normal speed with and without sound. Hold submission or selection if the account differs from the source or evidence is missing.

## Contents

- [Choose the event](#choose-the-event-before-the-technique)
- [Stage a fictional fight](#stage-a-fictional-fight)
- [Required camera-direction pass](#required-camera-direction-pass)
- [Camera fields](#map-purpose-to-the-existing-camera-fields)
- [Cutting](#cut-on-a-meaningful-change)
- [Verification](#verify-what-was-produced)

Use this guide when planning character-led drama, comedy or action. It is creative
guidance, not an execution gate. Keep the character identity and scenario contracts;
do not add an influencer persona, emotion score or camera-icon record beside them.

## Choose the event before the technique

Read the selected identity's wants, habits, reactions and relationships. Give the
episode a concrete obstacle and an observable consequence. A repeatable framing
device (for example a character opening and closing a vlog) is optional. Reuse the
character's traits, not an unchanged plot. Do not promise views, followers or revenue.

Write the action and reaction before choosing the camera. Use `shot.info` for the
new information, `shot.feel` for intended experience and existing `shot.cutType` for
action, reaction or insert. Keep motivation in the scenario; a smile icon cannot
explain a choice. Scene state does not rewrite the baseline character identity.

## Stage a fictional fight

1. Set `videoDirection.stagedAction: true` on a fight, a chase, a sports play or any scene
   whose event is physical contact. Plan each exchange in `pictureBeats` as three beats in
   order, each with `action: {exchange, phase}`: `start` (the move begins and nothing is
   touched yet), `change` (the instant of contact: the blow landing, the ball caught) and
   `reaction` (its visible result on the one who received it: the face, the fall onto the
   table). Add a second `reaction` beat when the face and the landing need separate views.
   On version 2, map the beats to ordered `moments` with distinct pictures on the same
   shot wherever the camera continues within 14 seconds. `completeScene` checks the order
   and coverage. Only earlier versions add one card per beat.
   A board write refuses a staged scene that lacks a whole exchange, and asks for the
   `stagedAction` decision when the scene's English direction names a blow, a throw or a
   hit. On a new board every
   scene's `videoDirection` states the decision, `false` when nothing of the kind is
   staged, and `video_plan` waits for it (`action_decision_required`). On version 2 the
   planner derives each call's action phases from its shot. Start with the geography.
   For a new exchange, show both characters and enough
   of the floor to read their separation. Give each character a distinct silhouette
   and an opening position relative to a set landmark. Carry screen direction, gaze,
   costume and visible prop state across cuts. When the camera crosses the action
   axis, show the crossing or re-establish both positions in a wider view.
2. Write the visible cause, response and resulting state in the existing shot
   directions. Give each change a picture that shows that instant. Keep a clear cause,
   change and consequence together on the shot. Only an actual cut needs a new opening.
   On older boards keep an exchange inside one part. Favor a held frame or simple
   tracking while the characters move quickly. Give the reaction time to
   show what changed. For stylized effects, preserve a readable pose before the
   effect and a clear outcome after it.
3. Use each reference for a specific job. Use identity images for appearance, shot
   compositions for blocking and camera, and a motion clip for timing or movement
   on routes that support it. Make the references agree on identity, wardrobe,
   light and geography. For overlapping characters, location changes or difficult
   camera movement, inspect the staged Blender stills.
   Use the directed cuboid track or explicitly supplied footage for motion references. For an edit of a specific source MP4 on gateway H3, set `videoDirection.sourceVideoPath`. The source guides the performance throughout that edit. Other reference routes can take `motionReferencePaths` for camera movement and timing. On a picture-only route, draw the needed pose from the clip into the composition.
4. Use the same shot fields on every model. In `shot_prompt`, describe the initial
   pose and positions in `start`, the visible change and camera cue in `action`,
   the resulting pose or continuing motion in `end`, and the sound at its visible
   source in `sound`. One way to stage a stylized impact is anticipation, contact,
   a brief held pose, release, reaction and recovery. Pick the beats the shot needs.
   A short hold can reveal the silhouette before a flash or dust obscures it.
   In a continuous run, describe the contact and response in order using the shot's
   guide pictures. If the director chooses a cut, write both sides of it together.
   If a POV matters, name a visible cue that puts the viewer there.
   In a saddle POV the rider's reins or the horse's ears can move at the bottom of the frame.
   Let the style guide the effect, such as a smear in animation or settling cloth
   in live action. Set the duration on the shot for shot video. Only legacy scene requests set it on a scene or part. Cue any cut by the event.
   If two flashes interrupt the same exchange, describe what the viewer sees and
   hears between them. Picture a change of position in the next moment of the run.
   Give an intervening view its own card when the camera cuts. For a crowd shot, name who moves first and which other
   figure reacts. Describe where the lead reappears when a passerby hides them.
5. Give each picture a `purpose` and list the details to `preserve` or `avoid`.
   For two silent leads, declare their visual references and stage both figures
   relative to the same landmark. A speaker needs their own voice slot only for
   authored speech. On a first-frame route, establish both silhouettes and their
   wardrobe in the opening picture. On a reference route, compare each label in
   the compiled prompt with the file the adapter will send. On gateway H3 also use
   `referenceContinuity.opening` and `bridge` for the spatial link between views.
   If the result depends on a specific pose, attach a second composition reference
   to the last shot with `use: video`. Set `referenceContinuity.closingReference`
   to that reference's ID. Keep the shot's opening picture in `referenceImage`.
   H3 sees the closing picture as an untimed guide. Compare the actual final pose
   and the movement leading into it with the reference during playback.
   Spot a separate score on the music timeline when the scene calls for one.
6. When the user explicitly selects **Wan 3.0 / HappyWan** (`engine: "wan"`, `happywan`),
   stage multi-opponent fights **one active attacker per generated shot or take** and
   join the verified takes in the edit — generating several active opponents in one Wan
   call drops figures or collapses throws and takedowns. Across every split attacker cut,
   preserve front/back depth positions, outfits, already-downed figures on the ground,
   bystanders, the 180° screen axis, eyelines, and prop state. Give every camera setup
   its own storyboard card and separate composition reference image. Within each exchange,
   direct one clear attack, the empty space vacated by the dodge/evasion as the strike
   passes through, the counterattack or throw fulcrum/arc, and a grounded landing with
   simultaneous diegetic contact sound on the native soundtrack (`generateAudio: true`).
   Respect Wan's split between `wan_img2video` (pixel-locked first and optional last frame,
   2 slots, non-speaking only) and `wan_reference` (untimed `Image 1..50` guides plus
   `Audio 1..10` native original-language speech, no pinned endpoint frame). Review actual
   playback muted and with sound, and keep post-production zoom off (`zoom=none`). See the
   [HappyWan prompt and action guide](../../generate-cut-videos/references/prompt-wan.md).

For example, open wide on two color-coded robots with a floor stripe between them.
In a closer view from the same side, a flash pushes the orange robot beyond the
stripe. Hold on the orange robot looking down at the stripe, then looking back up.
The stripe ties the views together and the last shot shows the consequence.

Watch once muted. Track the two silhouettes from their first poses through the
event and reaction. Replay with sound and compare the onset of the effect with
the visible flash or contact. In the last two seconds, follow the characters
themselves. Verify the intended movement or held pose even when dust or the camera
keeps moving. Compare the outgoing and incoming pose, screen side and momentum
at each join. Repair the smallest editable interval and recheck both joins.
For a suspected double contact, step through the outgoing and incoming frames at
the native frame rate. Look for the first visible response appearing twice and for
the subject silhouettes merging as the camera changes. An intentional replay
should read as such at normal speed.
For an authorized comparison, keep the board, duration and seed fixed where
supported. Change one reference or effect and compare usable footage. Recheck the
chosen moment once the delivery-resolution take is ready.

[MiniMax H3 reference workflow](https://design.minimax.io/tools/minimax-h3-comfyui) ·
[MagicFight research](https://arxiv.org/abs/2601.02107) ·
[Blender previs and frame repair case study](https://karasukami.com/en/news/ez-fight-scene-workflow/)

Use these cases to check the workflow:

| Case | Expected evidence |
| --- | --- |
| The two-robot example on gateway H3 | The compiled prompt has both starting positions, the flash and the retreat, then the look back. The plan uses one scene duration and untimed composition guides. |
| A location change | The next view re-establishes the characters against a landmark. Check the staging sheet and describe the move in words. |
| A returned take swaps the characters at a cut | Review names the first affected cut, proposes a repair for the affected interval and checks the adjoining cut after repair. |

### Tracking a story beat

Read the preceding clue, this action and the next reveal. Choose the observer before the
opening composition. Try the relevant moving view against a hold on the same action.
In the direction read, `held.copiedReason` identifies holds of any size whose only
recorded explanation repeats the action or title. Read those beats in scene order.

| What should the viewer discover? | Candidate | What the shot must show |
| --- | --- | --- |
| Where a character chooses to go with incomplete information | Follow from behind | Leave on the first step. Share the path until a landmark answers the question. Keep the next reveal beyond it. |
| How an approaching person reacts or addresses someone | Reverse tracking | Face the walker and retreat with their stride. Keep the expression legible until the line ends or the distance closes. |
| Who falls behind, catches up or chooses to stay alongside | Side tracking | Travel parallel at the pace of the person who anchors the comparison. Show both bodies and the changing gap against passing ground. |
| What barrier slows the subject while the pursuer carries on | Pass-through | Establish who goes around the barrier and where the camera goes through. Preserve the first sight of whatever awaits beyond it. |

If an existing picture or continuity paragraph fixes the old angle, revise it with the
choice. Keep a stationary observer when a moving view would disclose the answer early.
Put the reason in the move and the visible path, trigger and landing in the shot.

## Required camera-direction pass

Complete this pass for every production storyboard, including unattended authors, after
observable scenes and before source-image prompts. Explicit content-only work defers it.

1. Name what the viewer must notice first and what changes by the end of the beat.
   Follow [content-led opening views](shot-view.md): distinguish face, body detail, object,
   relationship and geography, then compare a candidate framing with a useful alternative.
2. Choose shot size, angle, camera distance and depth/focus together. Compare a held
   frame with a motivated move: approach a withheld reaction, follow a travelling subject,
   pull back to reveal a relationship, or shift focus from evidence to its observer.
   A move earns its place when something enters the frame, the subject travels, the
   frame says something new about the space by its end, or the beat turns while the shot
   runs. A face or a body that changes while the viewer watches leaves the hold and the
   approach both open, and this beat chooses between them: an approach needs its trigger
   inside the shot — a realization landing, a reaction held back until it breaks — and
   where the beat has none the size already gives the closeness. What wears out is the same
   slow approach on one close-up after another, not the approach. Where the space itself is
   the change — a reveal of scale, destruction, many people at once, a chase (the purpose
   table below) — compare a move that travels with the change and a wider size against the
   hold before choosing.
   Compare the opening and closing sightlines when several moves could open the frame:
   - If a character sizes up the people around them, try a short arc against a straight
     pullback. Identify the foreground shoulder or other landmark that shifts against
     the group. Stop when the intended faces can be read together. A locked two-shot
     works when a glance through the gap already reveals the third person at the right time.
   - If the action changes who can reach whom, try a low crane up against the ground-level
     hold. Let the impact or spoken line finish before rising when it needs the close view.
     Name what the lens clears, what lies on either side and what stays beyond sight
     for the next shot. A tilt from the same spot works when following someone's upward gaze.
   - For a discovery above a foreground obstruction, compare rising past it with pulling
     back. Choose the one that lets the viewer see the evidence just before the reaction.
   Read the preceding shot before composing a discovery or reaction. Compare cutting
   straight to the result with letting the viewer catch the change. A clue emerging
   gradually can take a slow optical zoom: keep the surrounding evidence legible at
   the landing. A comic reaction can take a crash zoom: open before the gesture and
   land when the gesture answers the previous line. If a character's sense of space
   changes, compare a dolly zoom on the character with holding on the performance.
   Name a stationary subject and a background plane. Set `move.dollyDirection` to
   `in` for a background that recedes or `out` for one that closes in.
   Keep a hold when the cut, acting or dialogue delivers the turn more clearly than the move would.
   For these comparisons put the reason in the existing move reason and the cue and
   landing in the shot direction. A source picture showing the landing needs a new
   opening if the audience should see the change happen.
3. Set framing, view, focus, depth and the render mode with `shot_icons`. On a shot-video board write the move, or `camera.static` with its reason, on the shot with `shot_icons` `move`. On a board whose scenes own the camera, author a generated move on the scene in `directionDefaults.cameraMoves`. Set its picture beat, technique, cue, target, physical path and landing. Put start and end guide pictures on that setup and add a via when two endpoints leave the travel ambiguous. A micro move (`amplitude:"micro"`) takes a cue and a target; a micro dolly adds its `scale`, and its second composition is cropped from the shot picture. Give a held beat its reason in `cameraHolds`, and set `cameraRest` to `locked` or `unset` for the beats no row names. A held setup can change focus or blocking. Still-camera effects and archived shot-owned moves retain their original fields. See the [director’s tool example](shot-boundaries.md#direct-a-scene-camera-move).
4. On a board whose scenes own the camera, a hold on acting stands without a sentence. Where a hold is chosen against a move
   (step 2), its reason is what the move would have cost in that beat; text copied across
   held shots, or action text copied into purpose, is not a decision.
   Do not supply static as a placeholder when the choice has not been made, and do not
   supply a slow approach on each close-up as a placeholder for direction. Choose per beat,
   not with one value mapped over every shot of the call. `shot_icons` names the wide shots
   (els, ls, ws, fs) it left held with no reason, the video shots it left with no move at all
   (`camera_move_unset`: the model then picks the camera) and a call that holds every video
   shot it sets; every board write counts moves, unchosen ones included, and
   `storyboard_read {level:"direction"}` counts the held shots by size. All of these report
   what was written and refuse nothing. On mochi_bo (2026-11-20) 337 of 390 video shots were
   held and 29 never chose, most of them set by one call over the whole board.
   On a moving shot, keep "preserve the layout", "keep the crop" and "locked" out of
   `shot_prompt.action`: the camera sentence states the opening picture and where the move
   ends, and a layout-preserving action fights it.
5. Read consecutive shots in scene order. Reconsider repeated framing, copied reasons
   and unchanging focus where the subject, discovery or pressure changes. Keep intentional
   stillness. Never alternate moves by index, enforce a moving-shot percentage or add
   spectacle that obscures acting. Explain deliberate repeated setups with their actual beats.
   Read `storyboard_read` at `level:"direction"` and examine `heldBeats` before consulting
   the images. It pairs each fixed video shot lacking an explicit hold reason with its
   action, lines and planned opening and ending, including medium and close shots.
   For a decision, try approaching on the word or gesture that changes the character's
   mind. For a discovery, try backing away and name what first becomes visible. Compare
   the order in which the character and the audience learn it. If seeing both reactions
   at once serves the scene, keep the hold and put that observation in the move's reason.
   When an existing take changes, update its starting composition and the part's opening,
   grouped action and ending so the compiled request gives the move room to happen.
   Read `direction.movingBeats` for the paths already assigned. A push toward a face
   and a push past a shoulder reveal different subjects. An arc can keep both people
   in frame as the space between them opens. Compare retreat at eye level with a
   backward climb when the surroundings carry the reveal. At a drop, compare
   following alongside the subject with travelling level to the lip and diving with
   it. On impact, decide whether the viewpoint only jolts or actually moves away
   from the source and ends on new ground. Record the decisive difference in the
   selected move's reason. Preserve an upcoming reveal when choosing the landing.
6. Carry these choices into image composition, motion prompts and any existing location/
   previz plan. Reassemble stale prompts after changes; do not retain `cameraFixed:true`
   for a travelling camera. Review actual footage for the intended attention shift.

Before delivery, review the actual sequence even when diagnostics are empty. Ask what a
held view would lose, whether a move reveals the answer too soon, and whether focus or
blocking can do the job more clearly. Compare opening → action cue → attention change →
landing with the next cut. Paraphrased boilerplate and an arbitrary cycle of different
moves still fail this authoring pass; word variety is not evidence of direction.
Use the [camera behavior cases](evals.md#camera-direction-without-effect-cycling) for
requested adversarial checks.

The shared checker reports missing choices/reasons, repeated reason components or landings,
action copied into rationale and all-static plans as advice,
including draft plans with camera fields. The HTML shows the same findings. Review them
and repair generic choices before presenting a completed production plan; findings alone
neither judge the art nor block tool execution. Do not invent image or motion review evidence.

### Write the picture the audience needs

Choose the fact the viewer should discover and the instant they should discover it. Put the opening height in `angle` and the side, subject and crop in `view`. Compose the source image from that same position. For a moving shot, give `move.path` one visible change in English. Use `move.on` for a cue and `move.end` for the last readable picture. The following examples adapt staging patterns from the Higgsfield community study. The wording is original.

| What the viewer should understand | Opening angle and crop | Camera instruction the model can play |
| --- | --- | --- |
| A runner is gaining speed | Low frontal close-up, laces just above the bottom edge | Track backward at shoe height as the runner accelerates. Keep both shoes the same size while lane stripes sweep under the lens. Finish as the finish stripe passes under the leading toe. |
| The player expected someone to be there | Over the player's shoulder, with the pointing hand and net in view | As the index finger straightens, pan right along its line past the net post. The hand leaves frame. End on the empty service box. |
| The visitors are tiny beside the animal | Low wide view from behind the visitors | Hold the frame as the whale rises beyond the ridge. Keep the two silhouettes at the lower edge so its body can grow against a familiar scale. |
| A fashion detail belongs to a particular setting | Oblique extreme close-up of a glasses hinge | Start already moving backward along the temple. The lens rim slips past the near edge and the dressing-room mirror comes into view. End with the wearer and mirror together. |
| Someone silently accepts a gift | Side-on insert at wrist height, both hands visible | Hold until the receiver closes her fingers over the stem. Cut on release to a close-up at her eye level for the reaction. Author the reaction as a second shot. |
| The audience discovers a clue with the character | Character POV, low shelf partly hidden by the jamb | Slide sideways past the jamb as the door opens. Its near edge slides out of frame and exposes the envelope on the shelf. End with its broken seal readable. |
| A listener realizes who entered | Eye-level profile, listener near and doorway far | Keep the lens position fixed. When the latch clicks, rack focus from the listener's reflection to the visitor in the doorway. Keep both planes visible in the opening image. |
| Two people walk together until one stays behind | Medium side view, both in profile, fence posts behind | Track parallel with the nearer walker. As the other stops, keep the walker on the left third while the gap widens. End with the other person beside the gate. |

For a pan the lens turns in place. For lateral travel a nearby edge crosses a distant object. For reverse tracking the subject can hold its size while the ground travels. Use the visible cue that distinguishes the chosen move. A cut can change the observer instantly. A continuous move needs a route between the two positions. Describe an opening or closing pause only when the action calls for it.

Example sources include [The Wes Anderson look](https://higgsfield.ai/ko/@ashokreddy/blogs/the-wes-anderson-look-10-ai-shots-and-the-free-skill-behind-them), [the fashion ad](https://higgsfield.ai/ko/@adilinthewildtempo/blogs/how-to-make-iman-gadzhi-s-fashion-ad), [Highland Days](https://higgsfield.ai/ko/@ai_nastasia/blogs/how-we-made-highland-days) and [Ogro without dialogue](https://higgsfield.ai/ko/@twomaryamstudio/blogs/how-we-made-ogro-work-without-dialogue).

## Map purpose to the existing camera fields

During the camera pass, read each scene's ordered actions and lines in
`direction.accentReview`. A late response, narrow catch or decisive contact can
earn a speed ramp when the audience needs time to see what changed. Name the
instant of deceleration and the return to real time. A landing or collision
can earn a single frame jolt when the audience should feel its weight. Name
the contact and where the vibration settles so the following reaction stays readable.
Keep dialogue at its spoken pace and preserve the base camera move. If sound,
acting or a cut already makes the moment clear, keep that version. When the action
already describes the chosen effect, bind the same cue with `shot_icons.shots[].accents`;
check that the submitted shot describes one event.

| Purpose | Possible camera direction | What must be specified |
| --- | --- | --- |
| Show isolation or the surrounding space | crane / pedestal up | starting subject, revealed space, ending composition |
| Sudden discovery | crash zoom in action, thriller and comedy; a quiet dramatic realization takes a fast dolly in, where a snap zoom reads comic | the one landing target, the cue and the readable reaction |
| Build pressure | dolly in | approach direction, subject action, stopping frame |
| Stay with a chase | tracking / handheld | direction of travel and landmarks |
| Reveal height around a climber | rising arc | subject, height change and path; a name alone does not define a helix |
| Shift attention between depth planes | rack focus | near/far subjects and focus order; camera may remain static |
| Reveal a hidden situation | dolly out | what the wider ending frame reveals |
| Connect two targets quickly | whip pan | both endpoints, landing frame and motivated sound |
| A hero drops into the fight | static, ground angle, impact shake on the landing | the fixed low frame the body falls into and the landing pose; the camera never follows the fall |
| One decisive hit | speed ramp over the shot's move | the single moment that slows; everything before and after runs at normal speed |
| A giant's steps, a crash | impact shake over a held frame | the visible event behind each jolt |
| A blast or shockwave | blast pushback | the trigger action, the source and the wider ending frame with the aftermath |
| Something thrown or fired | weapon cam | the projectile, what of it stays in frame, where it stops |
| A chase through tight space | pass-through shot, or drone dive where the route drops | each opening in order and what the runner does instead; for a dive, the one point where level flight turns down |
| Several fighters in one space | relay one-take | the handoff order and the action that motivates each handoff |
| The stand-off before the clash | arc shot, a full turn | direction, what changes during the turn (weapons drawn, the ring closing) |

The action rows name what a planner asks for, not what a model guarantees. A `first_last` frame
plan pins the landing of a crash zoom, a blast pushback, a drone dive or a hero landing with its
end image. Describe the path in the video prompt. Speed ramp and
impact shake reach the model as prompt sentences alone, so inspect the clip. When a relay one-take
does not come back in one piece, split it into shots and join them with a `whip:` transition,
which is an edit operation and not the camera's whip pan.

Store generated camera directions only in `visual.camera`: opening `view`, `movement`,
`speed`, and `end` (`framing` is legacy opening prose). Follow the opening-view procedure
and the selected adapter's vocabulary.
Rack focus is not camera translation; retain its focus instructions in the existing
framing/end and depth plan. A dramatic name such as pullback reveal describes the
purpose of a dolly out, not a new mandatory model argument. Compound moves need an
actual path or clear endpoints and must fit the adapter; do not promise exact motion
because an icon renders. Still effects use `shot.render.camera` and are labelled as
still effects, never as physical generated camera movement.

The review's camera pictogram, visible raw movement and speed are derived from those
fields by `shot-direction.js`. Unknown legacy moves retain their authored text under
a custom icon. The summary links to the expanded camera details. It is a plan, not
evidence that the returned footage followed it. No separate icon fields are stored.

## Cut on a meaningful change

Choose length from readable action, dialogue and reaction. Before writing a duration, say
what sets it: a spoken line sets the length of the shot that carries it (the words and the
pause the scene needs); every other shot is set by the one visible thing it shows and the
time that thing takes to read. An insert, a glance, a reaction or an impact shows a single
small action and ends when it has been read; a 1–1.5 second cut can serve it, and that is
not a default for every shot. An insert held as long as the close-up beside it reads as one
more close-up. Hold a difficult action, a wait or an emotional change for as long as the
change takes. When neighbouring shots of different kinds come out at the same round length,
the lengths were assigned, not derived: reread each one against its action. A cut shorter than
the selected model's minimum is trimmed from a longer take in the edit (`edit.in`/`edit.out`);
the minimum is a transport limit and never a reason to lengthen the cut. Changing size, angle
and movement together is optional, not a quota or a quality score.

Inside a generated take, put the visible cue in the incoming shot’s `transitionCue`. Put the scene edit in `story_scene.exitTransition`. Use `transition` for edits between separately assembled cards. Use `edit.reason` for the purpose of a join
other than a plain cut and `edit.continuity` for what crosses the boundary: action, screen direction, gaze,
prop state or sound. Camera `whip pan` and edit `whip:left` are different operations.
Use the shot-continuity workflow for concrete start/end poses, observed endpoint capture
and reference-image handoff. A generic "before action" opening or a still showing the
completed gesture cannot establish a continuous action across separately generated clips.
Review adjacent outgoing/incoming frames together. Keep prop and eyeline references
in their existing contracts; do not create a parallel continuity ledger.

The review displays planned lengths with unknown values intact. Its bars compare
shot lengths, not absolute timecode. Actual assembly uses measured media and trims;
generated source duration, usable edited duration and billed duration may differ.
Respect adapter minimum frames and include retries in actual spending authorization.
Prefer one coherent performance per generated shot. It may include one whole spoken sentence, gestures
and responses; an individual gesture or sentence is not a shot boundary. Keep it together
while the frame conveys the event and the selected adapter can cover its full duration. Multi-cut generation is optional
only when the selected adapter and inspected result support it; it does not replace
stable shot references or authorize extra generation calls.

## Verify what was produced

Inspect source images, actual motion, endpoints, neighbouring cuts and the final
edit. Record missing evidence as unreviewed; a good prompt is not a passing review.
For an existing scene, follow the [camera correction workflow](../../produce/references/camera-correction.md)
before replacing clips.
For an explicitly requested quality loop, freeze criteria before reviewing, use an
independent reviewer and repair named defects. Never improve a score by weakening
criteria, shortening away required story events or relabelling generated failures.

Compare published experiments within a platform and similar age/length cohorts.
Keep camera and editing hypotheses separate from measured performance. Missing
metrics stay unknown. This sample and a reviewer score cannot establish retention,
fan loyalty or monetization. Keep the existing review-recent workflow for real data.

Source inspiration: https://www.youtube.com/watch?v=Xozqqt4seAw (2026-10-08).
The video's camera examples inform this guide; its fixed cut lengths and commercial
claims are not plugin defaults.
The action rows come from https://www.youtube.com/watch?v=muYZFUNhnsI (2026-11-16), a sponsored
tutorial that shows one Seedance 2.5 result per move; its claim that a move's name alone steers
the camera is not adopted, and no other model was tested.

For a revised action, write the moving subject, visible change and ordered body positions with `shot_prompt.motion`. For example, a skater starts beside the doorway, crosses the lit stripe and comes to rest against the rail. Use the last beat as the shot ending. Omit seconds for H3.

## Motion references and playback

Stage both participants in one coordinate system. Read their confirmed standing heights before building the set. Use articulated blocks at scale. Check foot placement and silhouettes from the shot camera and from the side. Show what each person notices and does before the change, how both react and how the next movement begins. Review a moving alternative to a locked view. Follow the event without concealing the moment that explains the response.

For image-conditioned video, give each visible participant a consistent position and a concrete verb. Describe camera travel, changes in the surroundings and their order. Assign each reference a job. Keep proxy shapes out of the live-action appearance. Use [Google’s motion guidance](https://docs.cloud.google.com/gemini/platform/models/video/best-practice) and [Flow reference instructions](https://support.google.com/flow/answer/16353334). A single continuous camera path can cover multiple moments. Duration alone never proves that it works.

Play the candidate at normal speed without sound. Find the first movement, the shared change and the visible reaction. Step through each boundary for separation, sliding, delayed response and changes in body size. Play with sound and check synchronization. Reject a missed interaction, inert counterpart, disappearing pose, unintended change of size, visible proxies or a camera that hides the event. Judge physical plausibility separately from whether the requested event happened, as in [VideoPhy-2](https://arxiv.org/abs/2503.06800).

## Resolve action attributes

For a new physical performance on an existing continuous v2 scene, rehearse a structured alternative with `action_resolve`. Keep other boards unchanged. Only adopt after reading the proposed changes. Use route `gateway_h3` or `google_flow` for an individual continuous shot. Both consume the same reviewed motion, outcomes and speech order. Other operations are preview only. Respect channel routing. In particular, Isekai Minimap combat uses the external Higgsfield Wan 3.0 handoff with its cuboid track unless explicitly overridden.

1. Read the current board. Pass path, sceneNo and expectedSha256. The result lists profiles, vocabulary and moment IDs. Supply a draft with version 1, source (a literal scene event or summary excerpt), entities (stable IDs to short English nouns), motions and optional locks. Each motion uses id, shot, moment, actor, kind, profiles, verb, path, rhythm, optional prop and attributes, and effects. Supply multiple motions on one moment for simultaneous actions. Use cause for a later reply. Keep the scene's other moments intact.
2. Follow earliestStage. Choose only evidenced values. A motion may activate several profiles. Use an empty profile list for generic mechanics. Outcomes belong to their target. Use one swing with a miss and a later stone contact. Each effect needs its own id, shot, moment, target, outcome and witness landmark. Record state changes with deltas. Omit sound on a silent effect. A lock binds a leaf such as swing.effects.guard.outcome to its value and a literal evidence span. To revise a leaf send the returned draft and previousDigest with edits containing path, before and value. Otherwise resubmit the full draft.
3. Inspect clauses against the script, camera and retained moments. At preview_ready pass returned draft as actionSpec and shots as draft to shot_composition_preview. Send those same shots and actionSpec with expectedSha256 and proposalId to storyboard_shot. Keep this separate from preserveAction enrichment. Read actionChange.clearPromptIds. Saving the reviewed rewrite clears exactly those superseded drafts. To exit, preview actionSpec set to null with the complete unchanged scene and repeat it at save.
4. Save only the structuredPrompt returned by prompt_read via prompt_write. The selected adapter supplies the ordered motion and native turns. For Flow, inspect flow_prepare and the flow_session diff. When a required intermediate or closing picture is present, use Ingredients, noPreviz and storyImages in attachment order. Keep the opening first. Never drop a required picture to fit the editor. Inspect the final plan and delivered composition stills. A preview does not authorize an external submission or certify physical motion. Review muted, then with native audio.
