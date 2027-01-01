---
name: review-cut-videos
description: >
  Reviews and improves actual cut playback; stops before final assembly. Use only when the user asks for a video review.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["Read", "Write", "Edit", "Bash", "Agent", "mcp__social-flow__scene_camera_review", "mcp__plugin_social-flow_social-flow__scene_camera_review", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__host_review", "mcp__plugin_social-flow_social-flow__host_review", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__scenario_check", "mcp__plugin_social-flow_social-flow__scenario_check"]
---

# Review Cut Videos

For disputed action request `host_review` prepare with actionFrames (1–12 decoded indices). On the same mediaSha256, use actionTrace with 3–64 marks for one joint or prop and two stationary same-depth landmarks. Use normalized native positions and the returned PTS. Declare cuts and occlusions with breakBefore. Step through the native frames to verify clicks. Check the residual vector, drift and uncertainty against a fixed mark and then watch at normal speed with native sound. A trace cannot score contact, prove playback or validate dialogue.

When the video omits its pixel aspect ratio, actionFrames returns the original raster and timestamps with a warning. Inspect order and timing only. A motion trace requires verified square pixels.

For every channel and video model, [preserve the requested action](../storyboard/references/action-direction.md#preserve-the-requested-action). Keep review movies local. Follow [action references by model](../storyboard/references/action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes.

On a [paced episode](../storyboard/references/story-pacing.md) collect first impressions before opening writer notes. After playback compare measured event ends with `scenario_check` using `pacingTiming`. Name the exact cut, include lost or premature evidence, and distinguish measured time from the reader's judgment.

Review actual changes of view within a storyboard shot. Supply `pacingTiming.views` and ask a blind viewer to explain the opening motive and each next choice. Record `pacingRead.links` and the viewer’s judgment for flagged clusters in `pacingRead.pictures`. Identify any playback limits in the verdict.

For a Google Flow take, verify the local Flow receipt, current input images and shot order before selection. Check the full clip for unintended voices, music, marks and missing action. Confirm the selected file plays in the storyboard. A credit quote cannot establish the final debit. Return an uncertain or missing result to [Google Flow with Ego Lite](../generate-cut-videos/SKILL.md#google-flow-with-ego-lite) for observation. Do not start another render.

Runs only when the user asks for it (user directive 2026-10-31); no other step waits on it.
Follow [the production order](../_shared/production-workflow.md).

Read [host review](../_shared/host-review.md). Give an independent reviewer the clips in
viewing order. On the first playback, withhold the board, prompt, filenames that disclose
the outcome, and expected reveal. Ask what happened, who caused it and when the viewer
could first tell. Record the visible or audible cue and its timestamp, including any
ambiguity, before showing the plan.

At normal speed, watch the edited shot and the next opening before stepping through the full source. Identify the first and last frames the audience needs for a decisive cue. If the cut loses the evidence, hold approval. Call `scene_camera_review` with `action: "prepare"`, then `action: "observe"`, the returned `expectedRevision` and `observation: {shotId, observedReads}` for the selected single-shot clip. The tool saves playback notes separately so the approved board stays intact. Set `mediaSha256` to the SHA-256 of that file and `windows` to entries with `momentId`, `start` and exclusive `end` in untrimmed source seconds. Add the actual crop as `observedSize` on each measured interval. Record each required detail in `observedFocus` with its exact subject name and sharpness, for example `[{subject:"the palm",sharpness:"sharp"},{subject:"the smile",sharpness:"soft"}]`. Use `unverified` if a detail cannot be judged. Inspect the opening, action and landing separately. Resolve `observed_focus_soft` and `observed_focus_unverified` on the selected source before approval. Review any `observed_size_drift` against the approved cue and the new cut in context. Recheck the marks when replacing the take or changing the cue. Leave the planned duration and rehearsal windows intact. For grouped shots, uncertain timing or missing evidence, report what you saw and keep the decision open. Never infer an interval from the requested duration.

When a choice depends on a change of possession, availability or access, compare the selected take at the last verified state and the first changed state. Cite the two times. Look for a reversal such as a vessel filling when the story depends on it staying empty. Check what each person actually perceived and whether a later shot silently restores the resource. Report a missing or reversed cue even when the planned shot and its timing passed review.

On the second playback, compare that account with the reviewed images and direction plan.
For a delayed reveal, check the actual opening and the first frame or sound that gives
the answer away. For an action and consequence, trace the initiating action to its
visible result. Review action timing, physical contact, camera path, focus, prop state,
identity, continuity, framing/space preservation (confirming asymmetric or short-sided subjects do not drift back to screen center) and lighting continuity (checking for mid-clip auto-brightening drift on dark-front faces, intact rear rim light and eye catchlight/screen reflection, and motivated practical glow on hands/jaw/eyes). Name each defect by time and consequence, with the smallest repair.

For a staged version 2 take, follow [motion references and playback](../storyboard/references/action-direction.md#motion-references-and-playback). Supply `actionReview` with the observed zero-based `startFrame`, `changeFrame`, `reactionFrame`, both `mutedPlayback` and `soundPlayback` true, and concrete observations for `initiator`, `counterpart`, `weight`, `scale`, `camera` and `sound`. Use `verdict: "pass"` only on an acceptable take. For VFX shots, also inspect secondary light/shadow integration (cast light on faces, floor, and smoke rather than pasted-on glow), topology drift or boiling past 4 seconds, miniature scale illusions (shallow bokeh or fast debris on giant subjects), and garbled HUD/text. When a take has strong core combat motion but begins with a hesitant wind-up pose or ends with a post-impact freeze, trim the repeated opening wind-up and trailing freeze (`edit.in` / `edit.out`, cutting on active motion) instead of applying speed-up hacks. On a core choreography defect, report the frames and hold selection. Reviewing an alternate file requires new observations.

Review competing performances with sound off first. Compare the start and end of each exchange against the same landmark. Record when the counterpart notices the change, whether the response carries into the next beat and any repeated reset. Explain a deliberate hold or comic pause using the story. Check native sound separately. Reaching the closing pose at the requested time alone does not establish a convincing performance.

For a fictional fight, apply the playback checks in [fight staging](../storyboard/references/action-direction.md#stage-a-fictional-fight). Compare the take with the actual input pictures at the opening, main pose change and final pose. Watch the last two seconds for the intended hold or continuing character motion. On the first pass, check whether the event and response read with the sound muted — in multi-opponent or throw exchanges (including explicit Wan 3.0 / `wan` takes), confirm no active fighter, bystander or already-downed figure vanishes, front/back depth, outfits, axis, eyelines and prop states hold, evasion exposes the empty space just vacated by the defender, and the counterattack or throw completes a grounded landing without post-production zoom. Then listen for simultaneous contact effects relative to the visible impact, verify native original-language dialogue against the script, and inspect both sides of each cut for direction, pose and state changes.

When recreating a reference clip, compare the source ending with the storyboard ending
before blaming the render. Find the final shot within the excerpt, including any cut
after the main effect. Record its time, framing, subject spacing and what draws the eye.
Compare those details with the last decoded shot of the take. If the storyboard
omitted that change of view, repair the final shot and its picture before generating again.

Use `host_review` with `reference.path` for the local source excerpt. On record, supply both prepared hashes and give each comparison its own `observations[].reference` times and source observation. Score `soundSync` only after playing both clips with sound.

For a recreated action, mark the initiating movement, the first visible response
and the reveal in both clips. Record both playback times for a reveal that arrives
early or late. In a crowd, follow the lead past a fixed landmark as others cross
the lens. For repeated flashes, replay the interval between them with sound and
check which bodies are visible and which flash each accent accompanies. If the
right motion exists in another take, try the cut with its native sound and replay
both joins. If the motion is missing, revise that shot's composition or motion reference.

**Check for frozen background people.** Follow a visible guest's head, hand or glass relative to a fixed column while the lead moves. For players check fingers and bow changes. Compare with the shot's planned motion or intentional hold. Inspect the native take before attributing the problem to assembly.

For a nearly locked setup, `host_review` video prepare accepts up to six `motionChecks`. Give each a label, start and end in seconds within a single shot (0.75–12 s), and three disjoint boxes named `foreground`, `background` and `landmark`. Use `{x,y,width,height}` fractions of the displayed frame from the top left. Enclose the moving lead, one visible background group and a distinctive fixed corner with texture in both directions. Repeated tiles and straight column edges can hide camera shifts. Keep the boxes clear of crossings, fades and cuts. Check a second group when the crowd spans the frame. The local check samples up to eight real frames per second and compensates for small camera shifts. It can miss brief or very small gestures. Replay `possible_freeze` intervals. `change_observed` can come from light or an intruding sleeve. The background measure is one minus correlation after camera compensation. Values from 0.03 to 0.05 are borderline. For `inconclusive`, replay the interval and check a second region. Zoom, parallax, large pans and defocus need playback. No signal or frame sample certifies motion or authorizes a retake.

Before selecting a take, compare the native opening, decisive cue and landing with the approved size, angle, movement and focus. Record the actual frame boundaries and what remains readable. Hold selection on a mismatch that hides the promised evidence. After rejecting or replacing a take, trace every edited cut to its source and replay the resulting sequence. A repeated wide shot may lose the only readable reaction. Keep the decision open until that reaction survives in a native take. Preserve the original framing.

Review the sequence's [attention and visible changes](../storyboard/references/shot-view.md#plan-attention-across-the-scene),
not only individual faces. Check whether promised detail/POV/space views survived generation,
whether an addressee was incorrectly pulled into an insert, and whether an unearned smile
releases tension before its cause. A varied shot-size count does not prove varied evidence.

Use actual playback. Sampled frames establish composition only. If playback or
independent review is unavailable, report the limitation; never convert not_reviewed into pass. Speech/audio judgments require
actual listening when requested, and no automated STT or speech-scoring loop is introduced.

The author returns to the earliest defective layer and preserves failed clips and reports.
Retry generation only within authorized attempt/spending limits and the user's approval of
each new plan. Recheck corrected clips and affected joins independently, and name the
actual video files the report covers. This stage does not publish.

Use the candidate comparison on the shared board to match the footage to its actual
adapter prompt, references and plan version. Record the smallest useful repair: trim,
audio mix, upscale, speech revision or source-plan correction. For a take commissioned
with native speech, correct the words and delivery in a new video take. Preserve each candidate;
a regeneration gets its own request ID, output and change note only after the prior
request is terminal. Report generated shots, attached takes and reviewed shots separately.

For voice review, open the storyboard candidate's **Compare voice** players. Compare the reference, the preceding selected scene using that voice revision, and the current take. Record `voiceIdentity` and `speakerAssignment` in `host_review` after listening. Use `video_status` with `action:check_voice` for local waveform matches in a completed take. Compare an observed transcript using `action:compare_dialogue`, its media SHA256 and optional shot or line ID. Keep insertions, omissions and substitutions separate. Use `action:select_take` with the displayed plan ID and media SHA256 to choose the whole scene for assembly.

Listen from the first frame through the untrimmed tail. Timestamp any words heard before their turn, spoken direction or repeated ending. Compare them with the submitted cues and each speaker’s approved words. Check whether breath and volume follow the effort visible from the opening pose through the last gesture.

Read the waveform result according to the input. For a timbre sample, play any matching interval to hear whether the take repeats the audition. For a finished LTX Audio-to-Video track, inspect changes in the delivered recording and its timing. For Veo or Seedance first-frame generated dialogue, listen to the local audition and the scene side by side. A missing or silent soundtrack needs a new take when the scene requires native dialogue.

Compare frames just before and after each planned setup cut and during the landing with shot.coverage and the submitted prompt. Record which eyes are visible, whose shoulder fills the foreground, screen direction and any missing gesture. A tighter crop alone does not demonstrate a new horizontal angle. Keep mismatches as unselected candidates and review any authorized retake against the same evidence.

For adopted action scenes follow the [attribute contract](../storyboard/references/action-direction.md#resolve-action-attributes). Inspect each target outcome, actual guide delivery and native sound independently.
