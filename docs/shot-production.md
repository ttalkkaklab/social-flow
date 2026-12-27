# Rendering and choosing a take

Start with a directed board and a specific shot ID. Inspect any existing opening image. Ask for a preview before sending assets or spending credits.

> Inspect the first shot of field-notes / window-light for Google Flow. Show the destination, missing registrations, reference order, spoken lines and blockers. Stop before uploading or generating anything.

The assistant can inspect local inputs without opening the editor. A live quote requires the chosen account and project. Keep the saved episode settings intact while you review a different route.

## Google Flow

Use this workflow for a direct Google Flow request. It needs Ego Lite on macOS and a signed-in Google profile. The editor driver targets the Korean desktop interface. Flow is a separate browser workflow. The project still needs a supported saved video selection. `google-flow` is a receipt identifier and is absent from the list of project video engines.

1. **Inspect locally.** Ask for `flow_prepare` with action `inspect`, the absolute episode directory, `sceneNo` and the shot ID as `part`. Check the required cast, ordered action, dialogue and native sound. Local inspection lists prerequisites. Only the bound project can tell you which characters still need registration. Leave the separate speech engine at `none`.
2. **Confirm the destination.** Authorize the specific private Flow project and profile. The assistant uses `flow_session` to bind an existing project or create one, then checks the balance. A local preview gives no permission to send files.
3. **Register the episode cast first.** Run `flow_session` with `sheets`. The IDs in `pendingCharacters` are the unregistered members of `requiredCharacters`. Check their entries for problems such as `turnaround_stale`. Reuse matching registrations. For each missing character, approve the exact files you have rights to upload. Run `sync` with `sheets: true` for the face and current `flow-turnaround.png` when present. Use `character` to register the character. Check `sheets` again until `pendingCharacters` is empty. Only roles marked `voiceOnly: true` are exempt.
4. **Check the shot.** Complete cast registration before any Flow shot image generation, direct editor prompt, shot upload, draft, video generation or batch. This includes empty establishing shots, Frames and openings that already show the cast. Inspect the opening and the shot's `diff.registrations`. Check each background view and prop, sync approved missing sheets and repeat `diff`. Confirm the assigned voices of returning speakers, including off-camera lines.
5. **Choose the inputs.** Frames uses an opening and can take an approved end frame. Ingredients treats the opening as a composition guide. Inspect the actual attachments, aspect ratio, duration, resolution and final prompt. Keep action in order and set the total duration without adding timestamps to each movement.
6. **Approve the cost.** Inspect the draft and credit quote. Confirm direct generation, the per-request limit and the channel total. Generate once with the same request ID. A batch needs an approved list and limits. It stops on a failed or uncertain request.
7. **Download and select.** Observe the result, download the original and play it with sound. Check the visible speaker, exact words, timing and the last action. Choose a take explicitly and replay it on the storyboard.

**Independent batches.** After registration, group ready [image plans](../skills/_shared/image-routing.md#parallel-google-flow-images) with `flow_session` action `image_batch` and approved video entries with `batch`. Both use up to four editors by default. Set `parallelism` to 1–4 to limit concurrency. Finish shared reference images first and reuse the original editors when resuming.

**Check the voices.** [Sync the custom Flow voice](../skills/_shared/flow-voice.md) for each speaker. Listen to the downloaded WAV on the storyboard cast card. Spoken shots require Ingredients. Verify the voice on each visible character and use an audio mention for off-screen speakers. Review the native soundtrack before selecting the take.

If a request stalls, keep the `flow-` request ID. Check `flow_session` with `status` and then `observe` in the bound project. Resume the same request before considering another charge. The `stop` action blocks further local work. A remote render may still finish. [Flow procedure](../skills/generate-cut-videos/SKILL.md#google-flow-with-ego-lite)

## Configured video models

For a requested model in the [video catalog](video-models.md), ask for the engine, operation, input limits and estimate first. The assistant uses the episode's snapshot unless you explicitly change the choice.

> For the first shot, show a Meta Muse Video 2 reference plan. Check whether the image and speaker references fit. Stop before executing the plan.

- Inspect `video_catalog` for the selected operation. For Muse, use engine `muse`, model `muse-video-2.0` and operation `reference` for a speaking cast. [Muse operations and limits](video-models.md#meta-muse-video-2)
- Review `video_plan` with a fresh request ID. A shot-video board uses `sceneNo` and the shot ID as `part`. Older boards retain their scene or part boundaries. For a requested pair of compatible gateway H3 shots, preview and apply the group first, then use its returned part once.
- Check the exact words, reference order, sound direction and estimate. Record the user's decision with `video_approve` before `video_execute`. A changed input needs a fresh plan and approval within scope.
- After an interruption, check `video_status` with the original episode and request ID. Keep the receipt and provider job ID. Resolve uncertain submissions before retrying. [Planning and recovery](../skills/_shared/video-routing.md)

## Check the take against the edit

Compare the clip with both neighboring shots. In “Window Light,” does the same cup move in the same direction? Is the rim still visible when the line ends? A generated candidate can be complete while the previous take still plays on the board.

For a downloaded Flow candidate, the assistant uses `video_status` with action `select_take`, the request ID, the returned `output.selectionPlanId` as `planId` and `output.sha256` as `mediaSha256`. Verify the selected media in the review page before assembling. If you revise a line, request a new native-audio take for that shot and check its joins again. [Editing speech](../skills/edit-speech/SKILL.md) · [Reviewing takes](../skills/review-cut-videos/SKILL.md)
