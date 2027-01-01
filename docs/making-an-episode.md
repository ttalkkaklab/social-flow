# Making an episode

This walkthrough continues [Window Light](getting-started.md). Use the same channel (`field-notes`) and episode (`window-light`) to resume. Both hosts accept the requests in plain language. The slash commands are for Claude Code.

A new episode goes through seven steps.

1. Write the story.
2. Direct the storyboard.
3. Build the sets and props in Blender, as close to the real thing as possible.
4. Stage every shot in Blender and render contact sheets (`clips:"none"`).
5. Review the contact sheets and edit the board. Request an optional Blender previz movie (rendered concurrently per shot, optionally joined with subtitles) whenever you want to watch motion in sequence. [Watch an optional Blender previz](#watch-the-blender-film)
6. Check real pictures of the outfits, props and backgrounds (including real place panels for every filmed zone).
7. Generate the shot images (requiring both the Blender composition PNG and real background panel) and video.

Steps 1 to 5 use no paid video. For pictures and takes you can [review one sequence at a time](#review-one-sequence-at-a-time).

## From synopsis to story

If you want options before committing to the first idea, ask for three different endings or three entirely different stories.

> Pitch three short synopses for episode 1 of field-notes. Show what the potter wants, what gets in the way, what they choose and what changes. Include each ending and wait for my pick.

Choose a synopsis and ask for the character sheets and full story. For example, if you chose the second pitch, say “Use synopsis 2 for window-light. Complete the character sheets, write the actions and dialogue, and list the locations and props. Ask before spending credits or uploading files.” If you already have a selected synopsis, you can expand it directly.

```text
/social-flow:story field-notes window-light — Expand the selected synopsis.
```

The writer starts with what the character lacks, wants, faces, chooses and changes. Read the detailed story in viewing order. Look for a visible reason to move the cup and a final view that proves the difference. The independent reader checks whether the actions and dialogue support those choices. You can stop here.

## Direct the shots

```text
/social-flow:storyboard field-notes window-light
```

1. **Check the cast.** Each new visible performer needs an identity and all four panels (face, front, side and back); existing sheets need at least face, front and back before story authoring, and ask once before drawing when `side` is missing. A voice-only role needs an identity. Approve any spending on missing sheets first. On a bound channel, [sync every sample from Flow](../skills/_shared/flow-voice.md). Elsewhere use ElevenLabs `eleven_v4` for the first sample. Keep existing voice choices. [Character setup](../skills/channel/SKILL.md)
2. **Follow the [sequences](#from-story-cycles-to-sequences).** Find the shot that explains why the potter changes course. Does the result of that choice lead naturally to the next sequence? [Sequence design](../skills/storyboard/references/storyboard-design.md)
3. **Read the camera plan.** Each shot records what the viewer should feel (`feel`) and learn (`info`). Use both to judge shot size, movement and depth of field. Keep the hand and rim visible together until the glare clears. A close-up can then reveal the glaze. Check the local Blender preview for the actual camera positions and movement.
4. **Open the board.** Open `data/field-notes/episodes/window-light/storyboard/storyboard.html` with its sibling files in place. Follow a sequence to its shots. Check the order, framing, speech and sound. Ask for a correction by shot ID. A storyboard request ends at the board, the Blender contact sheets and the review page (plus a previz movie when you ask for one).

New generated boards use shot-video version 2. A scene describes a place, time and event. A shot holds one continuous camera run up to 14 seconds, including replies or a reframe that stays in the same view. The opening image and ordered guides show what changes. A story sequence can span several shots. Model calls follow the saved shot or group boundaries.

To check a term, try `/social-flow:glossary match cut`. For a single prompt, ask `/social-flow:prompt field-notes window-light — Draft the first shot’s video prompt only.` The shot composition preview (`shot_composition_preview`) helps the director check how the action fits in one camera run before committing the shots.

## Watch the Blender film

Previz video is optional — ask for it when you want to check motion or pacing before paid images. On v2 boards the assistant renders requested shots concurrently per shot in separate sessions (without invalidating staged stills or approved images) and can join them into one silent film with a band under the picture showing the shot number, speaker and line in your language.

Look at shot size, composition, camera movement and whether you can follow what happens. Then say what to change by shot number.

> In s0019 the line comes too late. Move it before she turns around. Add a shot of the phone lighting up after s0021, and hold s0024 a little longer.

The assistant changes the story and the board, then restages the changed shots (and updates the movie if you asked for one). Shots that did not change keep their frames. If a moment confuses you, ask for a line or an action that explains it. When the staged board works, say so. Next you see real pictures of the outfits, props and backgrounds before any shot image or video is made.

## From story cycles to sequences

Starting with 0.136.12, one sequence corresponds to one former **story cycle**. Its edited length is 30–80 seconds inclusive on every channel, and 30–50 is a good aim outside Isekai Minimap. Give it one governing question and stop on the answer and the reaction to it. Plan and review the **goal → attempt → discovery → judgment → choice → consequence** together in one sequence. Several steps can share a shot.

For example, the potter wants to show the glaze and tilts the cup. The glare stays. A glance at the window tells us the potter has spotted softer light. Moving the cup there reveals the glaze. That whole turn is one sequence, even if you cut to a close-up for the reveal.

**New narrative boards** keep the plan in `STRUCTURE.sequences` in `storyboard/scenes.js`. Use `storyboard_sequence` to edit it and `storyboard_read` to inspect `sequences` and `sequenceReview`. A sequence can span scenes or start partway through a scene. Keep the six steps on the sequence itself and leave out `story-cycles.json`.

**Older boards** with `story-cycles.json` still open without conversion. If several independent turns shared a heading, separate them at their original shot boundaries and review each six-step sequence. [Preview the conversion](../skills/storyboard/references/storyboard-design.md#older-boards) before applying it. Applying it backs up the originals and requires a fresh review.

<a id="review-one-cycle-at-a-time"></a>

## Review one sequence at a time

First try ending on the previous answer. Then start on the first new consequence. If a shorter cut hides why the potter changes course, restore the reflection or the glance that explains the choice.

Open **Storyboard → Sequence 01 → Scenes** to see the shots in order. Switch to **Direction notes and viewer feelings** and follow the shot links beside each step. Can you tell why the potter moves the cup just from what you see and hear? If the answer is only in the notes, fix the shots before generating images.

**Revise the plan.** Describe what you missed and where. For example, if the move seems arbitrary, try this request.

> In sequence 1, show the reflection moving across the glaze as the potter tilts the cup. Let the potter notice the softer light by the window before moving. Show me the revised shots first.

**Review the pictures.** After accepting the staged board and contact sheets, check the background, prop and outfit pictures. Reuse them across sequences. For [Google Flow](shot-production.md#google-flow), register everyone who appears on screen in the episode before starting any shot work.

> Show me the studio from both directions and the cup's prop sheet. Then generate only this sequence's shot images. Check which hand holds the cup, where the handle points and which side the light comes from. Stop before video.

**Watch the takes.** Check the references, exact dialogue, delivery and price for the listed shots. Once you approve the plan, request video for those shots only. Play the clips with sound and [choose a take](shot-production.md#check-the-take-against-the-edit) for each shot.

**Check the transition.** Use **Next Sequence** on the board or ask in the same conversation.

> Show me the next sequence. Compare its opening with the last frame and sound of the previous sequence's selected take. What did the potter just learn, and how does that explain the next action? Flag any mismatch before making new images.

**Watch takes joined.** Ask for this as soon as two neighboring shots have finished takes.

> Join the takes of sequences 1 and 2 so I can watch them. Make it clear that the second one starts weeks later.

The assistant picks the cuts, dissolves and pauses in black, reports each scene change with its reason, and leaves the board alone. Ask for a different join and it renders a new file. [How joins are chosen](../skills/join-cut-videos/SKILL.md)

Repeat the picture and video reviews for each sequence. After the last one, ask to assemble the selected takes and [play the finished episode](#find-the-files) before publishing.

## Produce and review

```text
/social-flow:produce field-notes window-light
```

Use this command for the whole approved board. To work on a smaller selection, name the sequence or shot IDs in your request. The assistant prepares prop and location sheets, then the shot images. An independent camera check covers the current scene before prompt writing. Inspect the prompt, references, sound and estimate before approving video. [Rendering and choosing a take](shot-production.md)

For every spoken line, give the video model the speaker, exact words and delivery. This includes off-camera dialogue, narration and inner thoughts. Check that only the visible speaker moves their lips. A revised line requires a new take with native audio. Keep the original until you select the replacement.

## Score the edit

> Let the room sound play alone until the cup moves. Bring in one quiet phrase, carry it across the close-up and stop when the potter sets the cup down. Show me the plan first.

Use `story_music` to follow the viewer's changing expectations across shots. Keep silence or reuse an existing recording where it fits. For new music, verify the latest Google Lyria model and its price. Include `reserveUsd` in `music_plan`. Review the passage and its turns, then confirm the same inputs. Send the returned plan ID to `music_execute` within the approved budget. If the latest model is unavailable, leave the cue pending.

Once the takes are joined, name the film you watched (`film`, its receipt) in both tools, so lengths and anchors come from that cut. Ask for a `style` that belongs to this episode, and for `lyrics` where a passage needs words.

Audition the selected excerpt against the cut without music, including an excerpt starting at zero. Record the provider, model, interaction ID (`songId`), relative WAV path and SHA-256 with the cue. Recheck the planned entry and exit against the selected takes and the rendered edit. [Music workflow](../skills/_shared/music-routing.md)

## Continue a series

Before writing a sequel, ask “Which characters saw the cracked cup before the potter wrapped it?” A close-up shown only to the audience gives the assistant no reason to make another character mention the crack.

- Read accepted history with `character_memory_read` by series and character. For a flashback, read only what the character knew by that point. Missing history is unverified.
- After selecting the cut, use `character_memory_preview` and have an independent reader check what each character saw, heard or inferred. Use `character_memory_stage` for a later draft that depends on unapproved changes.
- Only accept the exact reviewed package with explicit editorial approval. Changes to a source or an earlier episode require a new preview and review of affected episodes. Unattended production never accepts history automatically. [Memory examples](../skills/_shared/character-memory.md)

## Find the files

From the workspace root, look in `data/field-notes/` for `profile.md` and reusable `assets/`. The following paths start at `data/field-notes/episodes/window-light/`.

| Path | Contents |
| --- | --- |
| `.work/model-settings.json` | Episode snapshot of workspace choices |
| `storyboard/story-stages.json`, `synopsis.md` and `scenario.md` | Story plan, synopsis and detailed story in the storyboard folder |
| `storyboard/cast.json` and `scenes.js` | Cast, connections between choices and shots, and shot directions |
| `storyboard/storyboard.html` | Local review page |
| `output/video/video.mp4` | Subtitle-free master. Request a separate subtitle file if needed. |
| `output/video/build-report.txt` and `output/video/cost-report.txt` | Assembly checks and recorded costs |
| `output/publish-log.md` | Delivery records after publishing |

Play the master at normal speed with sound. Check the opening, the end of each line and the final reveal. Review the [cover](../skills/generate-cover/SKILL.md) at phone size and the copy for each target before [publishing](publishing.md).

## Choose a smaller task

| Request | Skill |
| --- | --- |
| Inspect a character, prop or scene | [inspect-content](../skills/inspect-content/SKILL.md) |
| Check what the audience can follow or how the camera covers it | [review-context](../skills/review-context/SKILL.md) · [review-camera](../skills/review-camera/SKILL.md) |
| Prepare shot openings and ordered guide images | [generate-cut-images](../skills/generate-cut-images/SKILL.md) |
| Prepare a prompt or review candidate clips | [prompt](../skills/prompt/SKILL.md) · [review-cut-videos](../skills/review-cut-videos/SKILL.md) |
| Join finished takes, or make a jump in time clear | [join-cut-videos](../skills/join-cut-videos/SKILL.md) |
| Run planning and production together with saved choices | [autoproduce](../skills/autoproduce/SKILL.md) |
