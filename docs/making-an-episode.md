# Making an episode

This walkthrough continues [Window Light](getting-started.md). Use the same channel (`field-notes`) and episode (`window-light`) to resume. In Claude Code you can run the commands below. In Codex ask for the same result in ordinary language.

## From synopsis to story

```text
/social-flow:story field-notes window-light — Expand the selected synopsis.
```

The writer starts with what the character lacks, wants, faces, chooses and changes. Read the detailed story in viewing order. Look for a visible reason to move the cup and a final view that proves the difference. The independent reader checks whether the actions and dialogue support those choices. You can stop here.

## Direct the shots

```text
/social-flow:storyboard field-notes window-light
```

1. **Check the cast.** Each visible performer needs an identity and face, front and back panels. A voice-only role needs an identity. Approve any spending on missing sheets first. The first voice sample on a new sheet uses ElevenLabs `eleven_v4`. Keep existing voice choices. [Character setup](../skills/channel/SKILL.md)
2. **Follow the story cycles.** A cycle connects a goal, an attempt, a clue, a change of judgment, a choice and its consequence. The potter tilts the cup but glare still hides the glaze. Seeing softer light near the window prompts the move. Check which shot shows each step and why its answer leads to the next choice. [Cycle design](../skills/storyboard/references/storyboard-design.md)
3. **Read the camera plan.** Each shot records what the viewer should feel (`feel`) and learn (`info`). Use both to judge shot size, movement and depth of field. Keep the hand and rim visible together until the glare clears. A close-up can then reveal the glaze. Check the local Blender preview for the actual camera positions and movement.
4. **Open the board.** Open `data/field-notes/episodes/window-light/storyboard/storyboard.html` with its sibling files in place. Follow a cycle to its shots. Check the order, framing, speech and sound. Ask for a correction by shot ID. A storyboard request ends at the board, preview and review page.

New generated boards use shot-video version 2. A scene describes a place, time and event. A shot holds one continuous camera run up to 14 seconds, including replies or a reframe that stays in the same view. The opening image and ordered guides show what changes. A story cycle can span several shots. Model calls follow the saved shot or group boundaries.

To check a term, try `/social-flow:glossary match cut`. For a single prompt, ask `/social-flow:prompt field-notes window-light — Draft the first shot’s video prompt only.` The shot composition preview (`shot_composition_preview`) helps the director check how the action fits in one camera run before committing the shots.

## Produce and review

```text
/social-flow:produce field-notes window-light
```

Production starts from an approved board. The assistant prepares prop and location sheets, then the shot images. An independent camera check covers the current scene before prompt writing. Inspect the prompt, references, sound and estimate before approving video. You can ask for one prompt or one shot at a time. [Rendering and choosing a take](shot-production.md)

For every spoken line, give the video model the speaker, exact words and delivery. This includes off-camera dialogue, narration and inner thoughts. Check that only the visible speaker moves their lips. A revised line requires a new take with native audio. Keep the original until you select the replacement.

## Score the edit

> Let the room sound play alone until the cup moves. Bring in one quiet phrase, carry it across the close-up and stop when the potter sets the cup down. Show me the plan first.

Use `story_music` to follow the viewer's changing expectations across shots. Keep silence or reuse an existing recording where it fits. For new music, review the passage and its turns in `music_plan`, then confirm the same inputs before requesting a recording from the connected ACE Music service. If the service is unavailable, leave the cue pending.

Audition the selected excerpt against the cut without music, including an excerpt starting at zero. Keep its song ID, relative file and SHA-256 with the cue. Recheck the planned entry and exit against the selected takes and the rendered edit. [Music workflow](../skills/_shared/music-routing.md)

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
| `storyboard/cast.json`, `story-cycles.json` and `scenes.js` | Cast, connections between choices and shots, and shot directions |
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
| Run planning and production together with saved choices | [autoproduce](../skills/autoproduce/SKILL.md) |
