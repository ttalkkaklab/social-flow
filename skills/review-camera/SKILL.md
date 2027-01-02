---
name: review-camera
description: >
  Checks a scene before prompts or reviews direction on request. Stops before images.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check", "Read", "Write", "Edit", "Bash", "Agent", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__storyboard_scene", "mcp__plugin_social-flow_social-flow__storyboard_scene", "mcp__social-flow__storyboard_apply", "mcp__plugin_social-flow_social-flow__storyboard_apply"]
---

# Review Camera

For final picture selection read the full location history with
[composition review](../review-composition/SKILL.md). A conflict blocks the
shot. Keep `selection:unverified` out of the approved set too. Recover earlier
reads, missing native detail or hidden contact before requesting a retake.
Camera planning may continue before images exist. Inspect the earliest failing
frame and repeat the incoming and outgoing joins after each repair.

Check the lens height against the actors’ eyes as well as the tilt. Compare the
scene policy with the individual moves. On a dolly [check the focus distances at
each camera pose](../storyboard/references/spatial-continuity.md#a-change-between-keys).
If the only way to hold a face and a much nearer object is to stop down several stops,
check the available light and exposure. Move the object into the eye plane, isolate
it in an insert or pull focus on the reveal. Judge sharpness again in the images.

Set `requiresRead:true` and a `readWindow` in shot seconds for every discovery
that the edit must protect. The reviewer cannot excuse a framing conflict for
that moment or a timed `pictureNeed:"required"` with prose. Put the emotional
turn in a readable view. If a later wide shot shows the consequence, name what
can be seen at that distance. For a hold before a track, compare the opening,
last stationary frame, travel and landing against the same fixed landmarks.


The full episode review runs on request. Every scene receives the following scoped check before its image or video prompts are authored.

## Before authoring prompts

Check `scene_camera_review` with `action:"status"` once per board. Omit
`sceneNos` for all scenes or pass the scenes in scope. For an individual
retake use `sceneNo` and `shotId` together to check the effective receipt.
Reuse a current `ready` decision for that scope. On a shot-video board one
scene reading also approves every shot that has an assessment row of its own.
When a scene lists `recheckShotIds`, prepare only those shots. An empty list
leaves no shot to read. A camera pair, a shared take and `storyboard_apply`
prompt edits use the scene receipt, so read the whole scene again for those.
Without the list prepare the whole scene. Resolve open findings first. A scene
status describes its scene receipt. Read `shotOverrides` for individual
shots whose effective decision differs from the scene. Recheck after any relevant board or picture change.

Clear `blockedBy` before asking for an approval. Each line is a board defect that makes `ready` impossible, such as a missing camera decision, a stale intent or a required moment outside the crop. Send all of them to the director together and check the repaired board again. An empty list approves nothing. A review meant to diagnose the problem may still read the packet and record `needs_changes`.

On a stale scope, `changedShotIds` and `sharedChanged` say where to look first. With `changeScope:"unknown"` the receipt cannot say what moved. Assess every shot of the scope you prepare. A scene scope covers the unchanged shots again, so use the shot scopes in `recheckShotIds` when the status lists them. When a replaced opening made the review stale, have the new opening checked before issuing the guides that depend on it.

### Give the reviewer the evidence first

Prepare all scopes that need a review in one call with `items:[{sceneNo},{sceneNo,shotId}]` and `compact:true`. Use a scene or its single shots, never both in one call. The compact packet lists each picture file once in `media` with the slots it fills, and names earlier reviews in `priorReviews` by receipt path. Prepare without `compact` returns the same evidence with the earlier review written out.

Give one fresh reviewer the packets, their files and each `revision`. Leave earlier verdicts, suggested defences, claimed repairs and the director's reasons out of the task. The reviewer works in this order.

1. Open the contact sheets, guide pictures and end frames with intent, advice and reasons hidden. For a plan without pictures describe the planned crop first. Record what drew your eye first as `attention.first`. Then check the moment windows, focus, contact, measurements, `framingPlan`, `lighting`, `crossSceneContext`, `sequenceContext` and both joins. Run a silent CCTV/passport-photo test: if an isolation, anxiety or restrained emotional shot reads as a flat centered surveillance or studio portrait, note it in `attention.spaceRead` / `attention.lightingObservation` (and check `framing_center_bias_flat`, `framing_leadroom_contradiction`, `framing_9x16_ui_occlusion`, `ecu_overuse_in_scene`, `lighting_flat_cu_risk`, `lighting_arc_flatline`).
2. Compare that account with `feel` and `info`. Write in `attention.change` what looks different just before and just after the trigger, and on whom. Compare the other face, moving hands and objects at that instant. Name the strongest rival in `attention.rival`, its size when measured and why it loses. If a background detail competes more strongly, explain how. Use `dialogue_focus_review` to revisit the named moments. Keep that advice out of `conflictResolutions`. Aim for roughly the `mcu` share of the frame on a face that carries the change. Check what surrounding action, blocking, lighting or timing makes this framing read as the intended emotion rather than its opposite, and whether another view would make the deciding change clearer. If you cannot see the change without the explanation, or the rival [wins the frame](../storyboard/references/directing-grammar.md#the-deciding-change-wins-the-frame), record `needs_changes`. Answer each conflict that allows an exception by its `code` and `momentId`.
3. Open the receipts in `priorReviews` last. Say in `corrections` how the current evidence answers an open objection, or keep the objection open.

For each scope the reviewer returns the packet `revision` and `review:{reviewer,independent:true,verdict,assessments,corrections?,openShotIds?}`. Every shot ID appears once with its own observation, alternative and reason. On a version 2 board each photographic shot you approve, including one a partial objection leaves approved, also needs `attention` in a row of its own (`camera_review_attention`). On older boards a row that covers several shots approves the scene and none of those shots alone. Save them as returned with `action:"record"` and `items`. Each row succeeds or fails alone, so send only the failed rows again. `not_attempted` means the board moved during the call: prepare those scopes again and have them read again. Never copy one verdict to another scope or move a saved review to a new revision.

When only some shots of a shot-video scene fail, record `needs_changes` and list every shot that has to change in `openShotIds`. The other shots stay approved. At a join list the side that must change. If that side opens the next scene, list the outgoing shot and read this whole scene again after the repair. Leave the list out when the finding is about the scene as a whole. That closes every shot in it.

Keep required defects apart from taste. Write an optional improvement as a note in the assessment and record `ready`. A finding that needs a new picture names the picture file and the place in it where the problem shows. Lower an earlier required finding only on new evidence.

For one independently rendered shot on a shot-video board, include its
`shotId` and `sceneNo` in both prepare and record. Check both joins and the
shot's own camera plan. Follow props, hands, knowledge and reveals through the
whole scene in `sceneActions`. This approval covers only that shot. Shared takes
and scene approvals require the full scene packet.

Compare `imageMarks` with the shot’s viewer response and discovery order. For each mark identify what the viewer sees first, whose reaction is readable and which consequence must wait. Inspect the matching Blender frame alongside `shots[].composition`, `shots[].space`, and any `composition_position_unstaged` note in `advice` so planned negative space, headroom and short-siding actually appear in the staged crop. Check the optical depth and screen positions of visible heads, prop grips and set centres. Challenge an omitted listener or a sudden emotional reset. Resolve a visible cast conflict before approval. A missing measurement gives no proof of absence.

When a shot has `checkBackgroundPeople`, ask the director to check the planned background. Read `backgroundAction` against the lead's blocking. A fixed camera can show a musician changing bow direction or guests reacting at different times. Keep an intentional pause or empty view where the scene calls for it.

Read `cameraCoverage.unresolvedShotIds` in the prepared scene. Read `cameraCoverage.routeProblems` and compare each move with the shot's ordered start, optional via and end guides. Only on a board without `shotVideoVersion`, give each picture beat its state on `storyboard_scene.directionDefaults`: a full or micro move in `cameraMoves`, a hold with its reason in `cameraHolds`, and `cameraRest` (`locked` or `unset`) for the beats no row names. On a shot-video board read each shot against its own `shot.cameraWork`; a generated shot without it keeps the review from `ready` (`camera_review_direction_missing`). Read `sceneCameraPlans[].shots[].state` and `measured` in `storyboard_read`, and its `cameraAdvice`: unreasoned holds, beats left to the model, travel verbs in a policy whose beats hold, a staged route that turns past its technique or loses its target, a technique repeated across the episode, and a held turn. These report and none refuses; challenge each one and record what the scene keeps. The older shot movement is readable on legacy boards. Prepare the revised board before recording a ready verdict. An older board without `STORY.shotBoundaryVersion` can deliberately leave a shot's camera to the video model. Record that choice in its own single-shot assessment with `modelDiscretion:true`, describe what the audience must see, and explain why the model may choose the camera. A guaranteed hold requires an authored fixed camera.

For each scope that needs review call `scene_camera_review` with the episode, scene number and `action:"prepare"`. Give that scene packet to a fresh host reviewer. Never judge a single-shot scene in isolation: read `crossSceneContext` (`previousShot`, `nextShot`, `cycles`) alongside the scene's shots to compare camera distance, height, movement/hold and depth across scene boundaries within the active sequence. Inspect `unresolvedConflicts` (`moment_coverage_conflict`, `shot_size_intent`, `shot_depth_intent`, `emotion_shift_cut_review`, `shot_framing_conflict`, `camera_emotion_regression`, `camera_setup_repeated_review`, `cross_scene_setup_repeat`, `cycle_camera_flatline`). The reviewer compares the planned movement or hold with a plausible alternative, identifies where the audience first sees the evidence, and checks the route, guide pictures and joins across all parts. Record the review with `action:"record"`, the packet revision, reviewer identity, verdict and assessments covering every listed shot ID. Each assessment names a concrete observation, alternative and reason.

Before recording `ready`, read `cameraCoverage.routeProblems`. On a v2 photographic shot, require viewer intent, an opening size and angle, and a move or deliberate hold. Accept omitted depth by default. Treat depth suggestions as options. On `camera_depth_overuse`, ask which shots would lose an emotional cue with natural clarity and remove the remaining routine choices. Validate authored depth and the requirements of specific focus effects. A static reason that commands travel needs a board correction. Check `shot_angle_intent`, `shot_focus_intent` and `shot_depth_crop` against the visible cue. For example, a thigh-up view cannot show the same person's shoes. Distinguish another subject in the background and a later reveal. With `deep`, list two or three sharp planes in order. With `shallow`, name the sharp subject. Reserve `none` for a stated reason why optical depth does not apply.

Test the shot with its rationale hidden. Trace the camera and each actor across the action axis. Check that the planned view shows the responses needed to infer `info` and that the deciding one wins the frame. If the same gesture could convey a different emotion, identify the visible detail that settles the meaning. Ask for a revision when the explanation supplies a discovery missing from the performance.

At a change in expectation, compare two rendered camera positions before choosing a framing. State what a viewer can infer before the first line and which visible response changes that inference. For a wait, show the expected event, time passing, and the reaction when it fails to happen. For a seat or handoff, inspect the path between poses and the receiving person's final position from above and through the taking camera. A clear prop anchor alone cannot prove body clearance. Review the generated take against these same cues with sound off first.

`staged_ensemble_repeat` requires a board change. Compare the images side by side. Pitch labels alone can hide the same composition. Change the setup that serves the emotional turn or document the deliberate visual callback and the difference viewers should notice in that repeated frame. A review note alone cannot release the shot.

For each shot, describe an observable cue, a different camera choice, and what that choice would cost the viewer. Record `needs_changes` when the evidence is missing. For a deliberate exception, give that shot its own assessment and a specific `conflictResolutions` entry for every active `code` and `momentId` pair. Copy `momentId` from the conflict when present. Explain each moment separately. Answer a `camera_hold_run` or `camera_route_shape` row in the packet's `advice` in that shot's `observation` and `reason`. These rows are questions and take no `conflictResolutions` entry. A conflict on a `requiresRead` moment needs a correction to the board. A previous approval can become stale when it fails these checks. Keep the old record for comparison.

Read `sceneEdit` in the packet. A shot packet carries it when that shot is an end of the join. In the assessment for the outgoing shot, compare the last visible action with the next angle, subject arrangement, eyeline and sound perspective. Challenge the effect against a straight cut and check each explicit part entry. For a J-cut compare the first audible onset with the picture lead. A silent action or pause before the line can consume that lead. For a dip compare its fades and zero inserted hold with the written timing. Record a discrepancy as `needs_changes`.

Check `openReviews` alongside `lastReview` (`priorReviews` in a compact packet) when switching between a shot and the whole scene. Correct the rejected shot before approving it separately. Editing another shot leaves the objection open.

For an unresolved problem record `needs_changes`, return the issue to the director, and have a fresh reader check the revised scene before recording `ready`. Put what the recheck found in `review.corrections`. A justified hold can pass. The receipt follows the reviewed direction and the registered opening, landing and guide compositions. Replacing a reviewed picture, including its contents at the same path, requires a new check. A newly generated picture may fill a previously empty slot. Read-only inspection and historical takes remain available. The camera check certifies the host review of the plan; playback requires its own evidence.

## Requested episode review
Use `composition_check` for the current shot and its incoming cut. Follow [composition review](../review-composition/SKILL.md) for evidence and scope.
Follow [the production order](../_shared/production-workflow.md).

Read
[action direction](../storyboard/references/action-direction.md) and
[shot continuity](../storyboard/references/shot-continuity.md) and
[dialogue coverage](../storyboard/references/dialogue-coverage.md). Test its worked cases
against each speaking shot. Verify the mouth and voice of each speaker in playback order.
On a version 2 board challenge a cut made solely for a new sentence, speaker or pose.
Test a hold, a move arriving before the cue and a native reverse. Check eyelines, approved delivery and preserved lines. Defend a two-shot when the simultaneous contrast carries the turn.

For each shot, predict what a first-time viewer notices, who understands it first and what they expect next. Compare that prediction with `feel`, `info` and the scene's emotional turn. Trace the opening subject and size, cue, target, pace, final subject and crop, time to read them and the following cut. Challenge the plan with a hold, a different subject or a different distance. Give separate observations for distinct discoveries. Return `needs_changes` when a generic or copied intention hides an unresolved choice, or when the plan reveals a clue early. Check the saved camera words against the plan even if the tool reports no conflict. Its checks cover only explicit contradictions.

When specified, read the shot's `depth` and focus cue against the same intentions. Compare the planned sharp plane or planes with a plausible alternative. Check that a readable background does not give away a late discovery, that two co-dependent cues can both be read when needed, and that a focus pull gives its destination time to register. On a rack focus, compare the first sharp subject with the opening image and the final sharp subject with the landing. Playback review confirms whether the take actually kept or shifted focus at the planned cue.

For an expression and moving hand, compare a moderate band of focus with a shared shallow plane. Keep both sharp when the change needs both. Otherwise favour the one that carries it. Check the opening plane IDs against the measured distances and the focus range for each pose. `camera_focus_unverified` means the plan lacks a measured range or a binding to the named details. Check these details in the original frames. Replace a framing label in a focus field before drawing. A title or full action copied into the field also deserves a closer look.

Check [the opening size](../storyboard/references/directing-grammar.md#choose-the-opening-size) against the same `feel` and `info` as the movement. Read `shot_size_intent`, `shot_depth_intent` and advisory lighting notes (`lighting_flat_cu_risk`, `lighting_arc_flatline`, `lighting_abstract_prose`, `lighting_source_ungrounded`, `lighting_emotion_regression`) alongside each shot's `directingHint` (`size`, `angleHint`, `moveHint`, `depthHint`, `lightingHint`, `recommendedDepth`, `recommendedAngles`), `lightingSummary` and `scene.sceneLightingArc` to verify `size`, `angle`, `cameraWork`, `depth` and lighting reinforce one another. Record observed light direction, shadow side, rim separation, eye catchlight and background falloff in `lightingObservation` when assessing lighting-driven beats. Test whether one step wider would reveal a clue too soon or one step closer would lose a gesture. When the turn rests on news, name in the frames you saw the one that shows the news itself and the one where the person changes, who learns it first, and whether `info` asks for that order. A change that starts small in a wide frame, or a face with no visible cause the story did not mean to withhold, needs another look. Where a close opening widens, check that the face finishes changing before the frame opens. Check the actual end guide against the landing and the next opening. A held camera can change scale when the subject moves.

For each `moment_coverage_review`, inspect the exact interval and compare the proposed crop with a wider or closer one. A shot-specific `conflictResolutions` entry must identify the moment and explain how the deciding cue wins the frame there. If the evidence is missing, request a revision. A required `moment_coverage_conflict` needs a corrected shot before approval. Check a named detail against the actual subject and crop, including where the viewer can see it during a move. Do not count the action text repeated under a guide as proof. Treat `directingBasis.alternatives` as questions for the director.

Read `emotion_shift_cut_review`, `insert_cut_review`, `moment_coverage_conflict`, `cross_scene_setup_repeat`, `cycle_camera_flatline`, `directionChanges`, `camera_emotion_regression` and `camera_setup_repeated_review` in the prepared packet. Compare consecutive shots across scene boundaries within each sequence (`crossSceneContext.cycles`, `previousShot`, `nextShot`): challenge consecutive single-shot scenes locked at eye level in similar medium/full sizes when `feel`/`info` shifts or lands on an emotional turn, while preserving intentional static holds whose distance, height or shallow/deep focus genuinely fits the beat (or whose hold reason explicitly establishes a recurring/parallel frame). Never ask for camera movement merely to hit a motion quota. When a shot packs an emotional reversal into a wide or static setup, compare a dedicated reaction cut (`cutRole: "reaction"`) or motivated move/tight landing; when `info`, `moments` or `props` depends on a small narrative detail (bracelet, wrist, lips, note, screen), compare an insert cut (`cutRole: "insert"`) or legible foreground crop. After any eyeline or continuity revision, verify against `directionChanges` and the last approved baseline that emotional staging (`size`, `angle`, `cameraWork`, focus target, rack focus) was not flattened or copied verbatim from an adjacent shot or neighboring scene.

Check the shot's `angle` (`eye`, `shoulder`, `hip`, `knee`, `ground`, `low`, `worm`, `high`, `bird`, `overhead`, or legacy `dutch`), optional orthogonal `rollDeg` (`-35` to `35`, magnitude `>= 0.5`), and any `camera_angle_unset` advice against the same `feel`, `info` and `view.reason`. Ask what viewers see from this height or horizon tilt that they would miss at the subject's eye level, and compare an eye-level or opposite-height alternative. Check how focal length, shot size, lighting and background information interact with the height, keep direct-to-camera speech at eye level unless a written reason justifies departing, and confirm that angle changes serve story contrast rather than unmotivated cycling.

Apply [scene attention](../storyboard/references/shot-view.md#plan-attention-across-the-scene).
For a reveal, compare the saved path with an alternative bearing or lens height.
Read the shot before and after it. Describe the first new face or piece of geography
each path exposes, when it appears and which clue the following shot still owns.
Challenge a sequence whose voices are correctly assigned but whose pictures only identify
the current speaker. Name missing action, object, discovery or spatial evidence and compare
an alternative; changing size labels or inserting decorative props is not a repair.
Check emotional behavior across joins until its visible cause of change, not one face at
a time. Preserve justified sustained faces and inspect purposeful off_screen coverage
without demanding a speaking face inside its crop.

Use [shot boundary decisions](../storyboard/references/shot-boundaries.md) and
`storyboard_read.boundaryReview` to challenge every playback join against an uninterrupted
scene. Preserve justified cuts; fewer shots alone is not improvement.

Read `storyboard_read(level:"direction").sceneCameraRanges` alongside the scene’s Camera direction tab. Check each icon’s part and shot ranges, including a hold that resumes after another move.
Map every required audience-visible beat to one or more cuts. Export the camera plan
separately from mutable scenes.js and give it to the reviewer. Inspect what the
viewer first notices, angle/size, focus endpoints, motivated movement or hold, actor blocking,
prop state, eyelines, action cue and final composition. Check consecutive cuts and missing
coverage of causal events; do not equate a camera technique name with executable direction.

Use an independent reviewer with fresh context. On a shot-video board, correct each move or hold with `shot_icons.move`. Use `storyboard_scene` for moves only on a legacy board without `shotVideoVersion`. Set framing and render options with `shot_icons`. Repair guides, blocking and eyelines with `storyboard_apply`. Keep a locked reaction on the same camera. If a new look or grip carries the turn, bind its final moment to a second guide with `triggers:["result"]`. The reviewer then checks the entire affected sequence.
If a missing event changes the story, fix the story layer first. Stop before image generation.

For each change of viewpoint, choose the face or action the audience needs to read from the saved feel and info. Record the reason in shot.coverage.angleReason and describe the visible face and foreground in viewDescription. Measure azimuth within one side of the action axis, from the screen-right end (0 degrees) through broadside (90) to the screen-left end (180). Keep shot.angle for elevation. Inspect the opening image independently and record referenceAzimuth when known. A different setup requires a new opening or referenceUse continuity in Ingredients mode. Compare the exact flow_session diff prompt and attachments to this plan before submission. Reject contradictory face directions or a prior setup treated as the new composition.

## Read the scene without the dialogue

Use [the shared set](../storyboard/references/spatial-continuity.md) and inspect `dialogueTurns`
in order. Identify the listener at each switch before reading the line. Challenge
`listener_ambiguous`, `eyeline_parallel` and `eyeline_match` with the exact visible bridge.
For a scale change locate a start and landing with the subject at the directed size. For a
rack focus name the last sharp frame of the first subject, the cue word or gesture, the
first sharp frame of the second subject and its dwell. A pull before the cue can spoil a
reveal. Compare image direction with the visible plane. Mark timing unverified on stills.


Judge pitch against the action, including the hand plane. A high position looks down and keeps
depth visible. Overhead looks vertically down. At eye level avoid an angle that hides the contact.
When a shot needs optical control, write the lens, aperture and opening focus distance with `shot_icons.shots[].optics`.
Read them back on `visual.camera` as `lensMm`, `fStop` and `focusDistanceM`.
That distance describes the opening. Set later planes in the place's `focusMarks`.
A dolly can keep the same face sharp while changing distance. A rack changes the
subject of attention and needs distinct optical planes on a mapped shot.
A camera review marked `ready` authorizes drawing only. After generation check the
image verdict with `composition_check.selection`. A blocked frame needs repair
even if the shooting plan is current.
Read `shot.coverage` on the full shot in `storyboard_apply`. The fields
`angleReason`, `viewDescription` and `referenceAzimuth` belong there.
Read `requiresRead`, `readWindow` and `pictureNeed` on the story moments.
Use `scene_camera_review` for `dialogueTurns`, cue and landing checks and
the assessment fields `modelDiscretion` and `conflictResolutions`.
Check each planned focus mark and prop face against the named readers. If the aperture
changes, record the new `fStop` at that focus mark. Count stops from the
actual starting aperture. Closing from f/2.8 to f/11 costs four stops at the
same shutter and sensitivity. Check the lighting change and visible blur.
Match the lens to the Blender
sensor and camera. Check the observed blur and subject separation independently. A 50 mm lens
does not prove shallow focus. Measure azimuth on the original line. The perpendicular master is 90 degrees. Looking over a
partner on screen right from that side gives a value between 0 and 90 degrees. Compare the
actual sightline and background before accepting the label.

A planned end guide without bytes is normal before generation. Keep a missing scale-change
anchor open until the director adds the guide. Require the actual landing for picture review.
For a rack, read the entry in `shot.techniques`. Set `shot_icons.shots[].focus` with `id:"camera.rack-focus"`, `reason`, `from`, `to`, `fromId`, `toId` and `on`. Use stable IDs for the opening and landing focus marks. Start
shallow on `from` and mark the receiving moment's `readWindow` in seconds within the shot.
Quote the English `on` phrase in the earlier moment’s `visible`. Include the English `to`
phrase in the later `visible`. Bind a separate guide to that moment and set its `readWindow`.
Check the settled interval against the trigger in playback.
