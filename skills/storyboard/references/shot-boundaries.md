# Decide a cut from the complete scene

Run this authoring pass after `shot_dialogue` and again after camera/blocking or timing
changes, before new shot images. It is part of writing, not a separate reviewer call,
approval, score or execution gate. Requested `review-camera` adds an independent review.

On a [version 2 shot-video board](scenes-schema.md#continuous-shots), one uninterrupted camera run of up to 14 seconds is one shot and one call. Keep the performance in `moments` with ordered descriptions and the necessary pictures. Give the run one duration and leave times off the pictures. A cut between shots is the editor’s straight cut. Both versions of `STORY.shotVideoVersion` keep camera work, opening positions, reference pictures and the optional prompt on the shot. Instructions for scene or part requests, including `h3Pacing` and `referenceContinuity`, apply only to boards without the marker.

## Contents

- [Read across adjacent scenes before making images](#read-across-adjacent-scenes-before-making-images)
- [Compare the uninterrupted performance first](#compare-the-uninterrupted-performance-first)
- [Preserve the performance when changing boundaries](#preserve-the-performance-when-changing-boundaries)
- [Adversarial cases](#adversarial-cases)

## Read across adjacent scenes before making images

At every join in `boundaryReview.sceneBoundaries`, read `left.lastAction` and
`right.firstAction` aloud together. For example, the wife reaches toward the
departing husband and straightens his collar at the same door. Two seven-second
lyric cues can play over that one farewell. His arrival alone in the park begins
a new scene. On a draft, keep a question with its immediate answer and an action
with its consequence. On an existing board report the candidate and preserve its
scene numbers unless the user requests an edit.

Compare `combinedSeconds` with `maxSeconds` after grouping. The latter is the
ceiling shared by the two current routes. A null value means that comparison
is unavailable. Recheck the speakers, inputs and whole-scene timing before
generation. A real time jump or new event can earn a cut in the same room.

## Compare the uninterrupted performance first

Minimize calls at each continuous setup. For a chat-only shot proposal or pre-board outline before `scenes.js` exists, pipe the exact spoken lines, concurrent actions/reactions and any proposed cuts as JSON to `node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/plan-shot-runs.js"` (with `--project <dir>` or `--episode <dir>` when known). Never map one shot per prop, startled face, speaker turn or bystander, and never guess a shot count by dividing total duration by an average clip length. Measure actual syllable-rate speech and overlapping action timing, check the active route's verified `maxSeconds` and voice capacity (or mark the route ceiling unverified against the 14 s board ceiling), and keep reactions, props and bystanders in the run while [the deciding change wins the frame](directing-grammar.md#the-deciding-change-wins-the-frame). A new state ID can describe the next pose at the same camera. Compare the actual camera endpoints and the place before requesting another call. Rehearse the performance without per-card padding, including any necessary silence and simultaneous gestures. Keep each run through 14 seconds inclusive or the lower route ceiling in one shot. Resolve `shot_merge_candidate` and review `fragmented_exchange_review` and `uniform_duration_guess` by keeping one opening and staging later changes as ordered reference images and action in the same prompt, or by naming what a necessary cut shows. A longer independent action or hold, or a change a shared frame hides, makes illegible or upstages, needs explicit timing or a concrete visual constraint in `boundaryBefore.keepCutReason`. Review `shot_run_review` separately when a presenter continues over different pictures. Preserve time jumps, deliberate reveals and supplied takes.

1. Read each complete scene's ordered speech and physical actions without its proposed
   shot breaks. Mark the discovery, decision or consequence that changes attention.
2. Call `storyboard_read` and use `boundaryReview.shots` and `boundaries` in **playback**
   order. Read `sceneRuns.events` as the uninterrupted scene, then compare each boundary.
   It includes every join, not just suspected mistakes. `no` is a storage locator,
   not a stable id; use `id` for edits and `playbackPosition` for order. Missing or duplicate
   ids must be resolved before an id-addressed change. Review silent actions and readable
   two-person exchanges too. In version 2 keep the same run together through a reply.
3. For each join compare three options: hold the current frame, motivate a move/reframe,
   or cut. Choose the simplest option that carries the whole performance. Do not replace
   every cut with a complicated camera move. State what the viewer must see that the
   current frame cannot convey, or the time/place change or verified generation limit.
   Check [dialogue coverage](dialogue-coverage.md). Keep attributed lines, poses and changes of
   shot size on one continuous route when it fits in 14 seconds. A reverse, time jump or
   deliberate editorial reveal can earn a cut. State why in `boundaryBefore`. When timing
   is unknown, stage the duration before confirming. Only legacy boards split by voice.
4. Read `transitionOwner` for each boundary. At a scene boundary set the outgoing scene’s `exitTransition`. At a part boundary read its entryTransition; omitted entries join with a straight cut. Inside a generated take write the incoming shot’s `transitionCue` or its timed timeline.
   For separately assembled cards, set the join through `shot_icons.next` on the outgoing card. The tool stores it on the
   **following** shot. A plain cut needs no sentence. Any other join carries its reason in
   `edit.reason`: “continue the action”, “change attention” and a repeated camera adjective
   do not explain a boundary.
   For inserted b-roll/outro, `incoming:null` means inspect the splice/edit plan; do not
   borrow an unrelated raw-array join. No hint is a verdict or a reason to delete a cut.
5. Inspect `shots[].performanceTiming`: it totals authored action and speech estimates,
   exposes missing groups/timing and compares the total with stored duration. It does not
   measure physical feasibility. Walk through preparation, travel, contact/handling and
   response, especially packing, dressing, lifting or carrying another person. Simplify or
   deliberately elide redundant handling rather than assign one short duration to a list.
   Estimate the resulting whole performance, overlapping simultaneous speech/actions and
   allowing independent handling, travel and reactions. Check its selected `videoTiming`
   route after the revision. Per-shot `fits` values do not establish a merged shot fits.
   Unknown timing/limits stay unknown; fetch the actual adapter limits before generating.
   If the requested uninterrupted performance exceeds capacity, report the limit. If the user revises the scene, preserve speech, frame rate and essential visible action.

`boundaryReview.version` is `shot-boundaries-v1`; its status is always `not_reviewed`.
Continuing speakers, repeated casts, silent actions and repeated reasons are factual review
prompts, not “merge candidates” certified by code. Camera, focus, depth, blocking and eyeline
may distinguish two otherwise similar setups. Missing fields are unknown, not matching.
The output does not measure performance, inspect images or mutate the board.
If this field or `videoTiming` is absent, the running MCP server lacks this workflow.
Check `storyboard_read.runtime`: compare `loadedModuleSha256` and `modulePath` with
 the intended installation, and `diskModuleSha256` with the loaded hash. A disk update
 does not reload the process. A matching plugin version alone is insufficient; check
 the active plugin/server installation and reconnect after updating. Do not assume
updated skill files updated an already-running server, hardcode an older bundle path, or
invent the missing report. A manual scene comparison can continue; report unavailable
capacity evidence honestly.

## Preserve the performance when changing boundaries

Use existing `storyboard_apply.shotsById` with `removeShotIds` in one patch for a merge;
retain a surviving stable id. Each `shotsById` entry replaces a whole shot, not selected
fields: start from `storyboard_read` full/raw shot objects, modify copies, and include
every retained field. Never submit a summary-only or partial visual replacement.
Use story tools for added shot stories, then characters,
lines and icons. Keep the original source assets; editing metadata is not media approval.
Before and after, compare:

- Every line id, exact text, order, speaker and acting. Keep delivery unless a deliberate
  framing choice changes it; explain offscreen staging and preserve audible presence.
- Ordered performance beats, their 1-based dialogue groups and `withGroup` references.
  Renumber groups against the merged narration, remove repeated anticipation/settling,
  and recalculate estimates instead of summing separately padded source clips.
- Opening pose, contact hands, prop custody and final pose. Reconcile `visual.action`,
  `camera.view/end`, `shot.videoDesign`, per-line acting and performance actions; updating
  only one field can retain a contradictory old instruction.
- The surviving shot's cast, view, references, scene membership, prop ledger, eyeline
  targets and other inbound links to removed ids. A two-character reference limit is not
  a reason to omit a third person's essential visible action. Reblock or keep necessary
  coverage; use offscreen speech only when the scene supports it.
- Read `storyboard_apply` findings with `edit_*` codes. They report changed speech,
  staging, retained images and unresolved prop references; they neither approve a
  merge nor block a deliberate omission. `imageFraming` checks saved staging and prompt
  provenance, not model adherence; unknown provenance requires inspection too.
- Outer joins into/out of the new shot; reassess them after removal, not just internal
  joins. Invalidate stale image/prompt/clip evidence and retain the actual approval state.
  Reusing the opening image requires that it still matches the new opening, not merely
  that its file exists. Do not run media generation as part of a read-only review.

Read the revised whole scene once more. A boundary reduction is not a quality score;
keep a cut when its removal loses information, geography, performance or feasible timing.

## Adversarial cases

| Case | Expected decision and evidence |
| --- | --- |
| A student introduces a report, then enters in the same locked view | Keep both sentences together. Add a guide when the entrance changes the composition. |
| Refusal followed by a condition | Keep the entire answer unless the listener's response merits a cut. |
| A long sentence in a held frame | Check the whole delivery, including pauses. If it exceeds 14 seconds, find a natural break without dropping words. |
| Three consecutive lines with a visible realization | Keep the lines. Use a guide for the change of expression if needed. |
| Two people trade lines in a two-shot where the deciding change wins the frame | Keep the view. Verify both speakers, native voices and the visible response. |
| Office dialogue split into paper, startled face, speaker, printed date and bystander (14 micro-shots, or "5 shots" guessed from a 45 s average) | Time the exact spoken lines and overlap concurrent reactions with `plan-shot-runs.js`, then check the active route's `maxSeconds` and voice slots. Keep the speaker, handed paper and background bystander (`bystanders` / `backgroundAction`) in continuous runs up to `min(14 s, route maxSeconds)`. If the listener's startled face carries the turn, hold it where it wins the frame. Use an insert or tight landing on the printed date when the text must be read (`requiresRead: true` + specific `keepCutReason`). Never divide 45 s by an average shot duration or enforce a shot-count quota. |
| Same face/size but an offscreen sound changes its meaning | Keep an earned reaction cut when timing/viewpoint supports it; matching metadata does not mandate merging. |
| A runner passes a baton and the next runner pulls away | Keep a continuous tracking view together. Show the approach, exchange and result with separate pictures on the shot. |
| Opposing OTS views have identical size and cast | Compare viewer/subject, axis, reveal and reaction; size/cast equality does not mean the same frame. |
| Explicit time jump at the same location and with the same cast | Retain the time transition; do not merge on repeated identity. |
| Continuous performance exceeds the selected adapter limit | Recompute overlapping action timing, then generate the scene in parts (`story_scene` `parts`) at a completed action. Keep an explicit one-take intact and report its limit with the requested duration. |
| Several short shots each fit, proposed merge has unknown timing | No merged-fit claim from adding separate `fits` results. |
| Missing scene, cast, framing or timing | Read original scene and supply missing evidence; do not treat nulls as equality or a pass. |
| B-roll inserted between two stored dialogue shots | Inspect actual three-way playback and audio timing; those dialogue shots are not adjacent. |
| Merged speech while retained performance repeats a nod or points to old group 1 | Repair performance/group links and reread the scene before making images. |

## Direct a scene camera move

For `shotVideoVersion: 2`, use [continuous shots](scenes-schema.md#continuous-shots) and put the path on the shot. The example below is for older boards with scene-owned camera rows.
On `storyboard_scene`, plan the picture beat before the shot gets an ID. The following fields belong on the same scene.

```json
{
  "pictureBeats": [{"key":"approach","summary":"Mira follows the porter to the arch.","opening":"The porter raises his lantern beside Mira."}],
  "directionDefaults": {"cameraMoves":[{
    "pictureBeat":"approach", "technique":"camera.follow", "cue":"The porter raises the lantern.",
    "target":"Mira", "path":"Follow Mira along the wall and through the arch.",
    "end":"Mira’s shoulder frames the boat beyond the arch."
  }]}
}
```

Allocate the card with `storyboard_shot.completeScene`. Read its assigned ID, then update that card with `storyboard_shot`. Example shot fields:

```json
{
  "id":"s0007","scene":1,"summary":"Mira follows the porter through the arch.",
  "guideFrames":[
    {"cameraAnchor":"start","triggers":["opening"],"picture":"The porter raises his lantern beside Mira."},
    {"cameraAnchor":"via","triggers":["continuity"],"picture":"The arch briefly hides the boat as Mira passes under it."},
    {"cameraAnchor":"end","triggers":["result"],"picture":"Mira’s shoulder frames the boat beyond the arch."}
  ]
}
```

Write the path as physical travel. A cut to the boat from across the water starts another setup. A follow shot can curve behind Mira while staying with her. Let shared action groups describe the porter’s lantern or Mira’s steps.

If the arch never obscures the destination and the path is clear, omit the via picture. On a fixed setup write changes in light, expression and object state as video action. Draw the opening of the next setup at its cut. Finish each anchor with `shot_image` and its one-based `guideFrame`. Read `storyboard_read.sceneCameraPlans` for missing or misplaced anchors. In `video_plan.requiredPictures`, match each anchor to the input actually bound on that shot. When the operation runs out of inputs, split at a different setup or choose a supported operation; the move retains its two ends and every required waypoint.

The other beats of the scene take a state too. A wordless decision can breathe, a spoken line holds for its reason or moves on a cue of its own, and the rest lock or go to the model:

```json
{
  "directionDefaults": {
    "cameraMoves":[{"pictureBeat":"decide", "technique":"camera.dolly-in", "cue":"Mira lowers the letter.", "target":"Mira", "amplitude":"micro", "scale":1.06}],
    "cameraHolds":[{"pictureBeat":"answer", "reason":"Her line carries the beat."}],
    "cameraRest":"locked"
  }
}
```

The micro dolly draws no anchor. `video_plan` crops its second composition from the shot picture and binds both ends where the operation takes a second picture; elsewhere the landing sentence carries the move. `storyboard_read.sceneCameraPlans[].shots[].state` and `cameraAdvice` show each shot's state and what the board reports about it.
