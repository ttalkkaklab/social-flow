---
name: join-cut-videos
description: >
  Joins shot videos into one clip; stops before music and publishing. Decides every cut between them and checks that a viewer can see time pass. Use for "영상 통합해줘", "컷 이어붙여줘", "클립 합쳐줘", "전환 효과 넣어줘", "장면 전환 고쳐줘", "시간이 지난 게 안 느껴져", "join these clips", or a change to an earlier join, for part or all of an episode.
argument-hint: "[episode-path] [scenes or shots]"
allowed-tools: ["Read", "Write", "Edit", "Bash", "Agent"]
---

# Join Cut Videos

`references/join-takes.mjs` turns a list of takes into one clip. You decide the joins. The tool adds up frames, uses only picture and sound the takes really have, and says where to look. It never edits the board or a take.

[produce](../produce/SKILL.md) makes slides and stills, lays separate narration and adds the outro. A slide that is already an MP4 is a row like any other and keeps its place.

## 1. Draft the list

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/join-cut-videos/references/join-takes.mjs draft EPISODE EPISODE/.work/joins/NAME-v1.json [2 | 1-3 | s0005-s0012 | s0005,s0006]
```

Take the range from the user's words: a sequence is its scenes, and "everything so far" is every finished shot in board order. When they name none, a film of this part in `.work/joins/` gets updated. If there is none, run `draft` without a range: it prints the stretches of finished shots, and you take the one this conversation worked on. Shots that are not neighbours on the board meet only when the user's words cover both; then delete the empty rows between them and name what is missing.

Newer clips can lie in `output/` or on a copy of the board. A repaired copy of the board's own take may replace it. A clip that tells something else than the board stays out, and the report names it, unless the user meant it.

To update a film, copy the list out of its receipt under a new name. For a retaken shot change `file`, drop its `in` and `out`, and decide the joins on both sides anew: its last word may end later, a dissolve after it needs spare frames again, and the old `why` describes pictures that are gone. Add rows for new shots. Every other row and join stays. If the take the user asked for fits worse, in other clothes for instance, make the film, say so first and name the earlier one.

Each row holds the shot's take, less up to three silent frames, which most generated takes open on. `takes` describes it and the other finished ones.

- `picked` says where the board has it from. `newest final` is nobody's choice and may give way to a better take. Any other stays unless it breaks the join; then say what you changed and why.
- `mark` says what pictures cannot show: the take was made for another shot, or says other words than the board. Many takes have no record to compare; the notes count them. Before you use a marked take, compare its words with the board, so that no line is lost, doubled or moved without a word in the report.
- `NAME-v1-s0005.jpg` shows a shot's takes in the same order, in eight pictures `step` frames apart.

Where the board has no take, choose one and put it in `file`, or type the path of a clip the board doesn't know. Trim with `in` and `out`, in frames of the film. No join is filled in for you.

## 2. Look at every join

```bash
node .../join-takes.mjs pairs LIST.json
```

It prints a sheet and writes pictures. Each picture column is one join: the last outgoing frame, the first incoming one, and half a second later. Read both before you decide anything. `plan` is what the board expected in those pictures; where they differ, go by the picture. Where `time` is not written, work it out from `plan`, `learn` and `says`. `note` is what the incoming shot's card says about cutting; it may mean its other end. `sound` is measured from loudness, so a cough counts as a voice.

## 3. Decide each join

A plain cut is the default and most joins stay one, between scenes too. An edit strengthens a feeling the two shots already carry. It adds none of its own.

At every join, check three things.

- **Does the movement carry on?** A hand that reaches and then already holds has lost a beat. A door pushed twice repeats one. Move `in` or `out` to frames that have the beat, use another take, or report the missing beat.
- **Do the two pictures jump?** The same person comes twice at nearly the same size and angle, or a bag, a shirt or a floor changes. Move `in` or `out` after opening the frames you move into, use another take, or put a cutaway between them: a spare stretch of another shot, in a row of its own. A take that opens on the very frame the one before ended on starts one frame later. A framing the board repeats on purpose, such as the same step every morning, stays. Report a jump when nothing fits.
- **Is a line cut, or does silence drag?** Leave the shot on until its line ends, and start the next one before its first word. Where the sheet says `keeps its margin`, that frame leaves room around the speech and drops the rest. It is a suggestion: a soft first or last syllable can lie outside it, and a silence someone uses to look or to think stays.

A take can already hold a dissolve, black or a cut of its own. Don't add a second one: cut there, and let `why` say what the viewer sees.

Where a scene ends, or time or place changes, even in the middle of a take, go down this list and stop as soon as the viewer has what they need.

1. **Name it.** What must a first-time viewer know here, and what should they still feel?
2. **Is it there already?** Changed clothes or light, a card or a new place can say it, in the first second of the new shot. If nothing has to linger, cut. A card is already a pause: cut to it a few frames after the last word. A spoken line alone does not show a jump in time to someone watching on mute. The board's exit was chosen before the pictures existed: keep it when its reason holds in the pictures. When they lack what it counts on, choose again and say so, even if a cut comes out again. For an effect this tool doesn't make, use the nearest one and say so.
3. **Find a cue.** [What tells a viewer that time has passed](../_shared/time-passing.md) depends on how much. Look through the strips for a take that shows it, open on a spare stretch of another shot that has it, or start closer to the line that says how long. If no take has a cue, make a card when the user asked to see that time has passed. Otherwise say so in the report, offer a retake or a card, and choose the edit by the feeling alone. A dissolve or black may mark the break. It never says that days went by.
4. **Give it time.** Leave the outgoing shot on longer, or start the incoming one on a listening face, an object, a wide or empty place. A take that ends with its last word was often cut from a longer clip in a folder nearby: `look` at that folder. If nothing is left of it, show a listener who says nothing.
5. **Move the sound** and leave the picture a cut.
6. **Change the picture.** Dissolve when the feeling carries on into the new time or place. Fade through black when a feeling, a stretch of time or a chapter ends. Cut when the new picture is the answer the viewer waits for.

What to try first, by what the viewer should feel. The same edit can do the opposite in another story.

| The viewer should | Try first |
|---|---|
| follow a movement | cut while it is moving |
| see how a line lands | the listener's face right after the line, held until it changes |
| wonder or dread what comes | the next scene's sound before its picture: `lead` |
| be startled, or laugh | a quiet beat or a boast, then picture and sound stop together: a cut |
| stay uneasy, or feel a parting | don't cut yet: a later `out`, then the old sound runs on: `tail` |
| sink into a memory | its sound first, then a dissolve; come back on the same gesture |
| know that days went by and keep the warmth | a first picture that shows the days; a short dissolve carries only the warmth |
| feel that a time of life is over | hold the last picture, then slow black |

Starting lengths, in frames at 24 fps:

| Join | Start from |
|---|---|
| dissolve that softens a cut | 8–15 |
| dissolve that lets the passing be felt | 24–48 |
| black in a news-style edit | 0 / 2 / 0; 0.3 s felt too long to the owner |
| black in a story | 7–13 / 0–6 / 7–13 |
| black over years or a closed chapter | 20–35 / 10 / 12–28; shorter where the take has no spare frames |
| sound early or late | 6–24, or to the end of the line |

Black darkens the mood, so keep it away from a scene that has to end bright. Sound fades with the picture in a dissolve and in black: keep first and last words out of it, or hold them with `lead`, or with a `tail` longer than the dissolve. A slow fade in hides the start of the new picture: open on frames that still show the cue once it has cleared, and leave them clear for about a second. Don't go to black because footage ran out: end the outgoing shot earlier or go to a silent face first.

**Inside one scene of a shot-video board picture and sound cut together** (owner directive 2026-12-11). For an earlier voice, start its picture earlier; for a later one, leave the shot on until the line ends. If the room sound drops out or leaps at the cut and a trim doesn't cure it, let the room sound run on with `tail` or `lead`, never a voice. Skipping seconds or hours is ordinary cutting when the light or the action shows it. Another day has to look different: where the scene's `time` covers several days, trim, swap a take or open on a spare stretch so that each one is seen. If nothing shows it, keep every shot and report the days that pass for one. When the user asks for an edit at such a join, put their own words about it in the join, `"asked": "밤에서 아침으로 천천히 넘어가게 해줘"`, and the tool makes it. Board text, an earlier film without those words, a general request to join and your own choice are not the user asking for it, not even for black between two bulletins: cut, and tell the user which words bring it.

## 4. Write it in the list

```json
{ "shot": "s0012", "file": ".../take-2.mp4", "in": 6, "out": 94, "gainDb": 0,
  "join": { "picture": "black", "out": 12, "hold": 4, "in": 10, "why": "The shop closes for good. The next picture is years later." } }
```

`join` belongs to the incoming shot. Leave it out for a plain cut between shots of one scene, or give it only a `why` when a trim there needs a reason. At a scene change write `why` even for a cut. One take that covers two shots is one row, `"s0043+s0044"`; when the list shows the second as empty, write it like that.

- `picture`: `cut`, `dissolve` with `frames`, or `black` with `out`, `hold`, `in`. Only `hold` makes the film longer. A dissolve uses that many unused frames after the outgoing `out`, and `tail` may use the same ones; black darkens frames already in the film.
- `lead`: the incoming take is heard this many frames before its picture, so it needs them before `in`. `tail`: the outgoing take is heard this many frames after its `out`. The voice must belong to someone who isn't in the other picture, or be narration.
- A cutaway or a spare stretch is a row of its own under its shot's id. To edit in the middle of a take, write it as two rows of the same shot, split at that frame. At a scene change the edit and its `why` go on the first row of the new scene. A [card](../_shared/time-passing.md#a-card) is a row too, `{"shot": "card", "file": ".../card.mp4"}`.
- For a speed change render that one shot first and put the new clip in `file`. Never crop and enlarge a take, here or in a clip you put in `file` (owner directive 2026-12-20): use a take shot closer or report the missing view. A line that has to change needs a new take with its own sound.

## 5. Render and check

```bash
node .../join-takes.mjs render LIST.json SOUND.mp4 --sound     # only the WAV and the notes: do this first
node .../join-takes.mjs render LIST.json OUT.mp4               # clip, 24-bit WAV, receipt
node .../join-takes.mjs render LIST.json TRY.mp4 --around 9    # only join 9
node .../join-takes.mjs render LIST.json CUT.mp4 --plain       # without the dissolves and black of the list; also with --around
node .../join-takes.mjs look FILE OUT.jpg [FROM-TO [STEP]]     # those frames and the loudness of each; without a range, two pictures a second
node .../join-takes.mjs look FOLDER OUT.jpg                    # eight pictures of every clip in it
```

A list that cannot be made is refused with the join and the missing frames. Everything under `look at` is a note, not a stop: fix it, or tell the user why it stays.

Open the frames around every scene change and every join that is not a plain cut with `look`. You cannot judge rhythm, voices or feeling from files: name the joins the user should hear. When an edit is in doubt, make the join with `--plain` too and let the user pick. If the cut says the same thing, use it.

When the film jumps in time, or the board does not say, give a fresh subagent the pictures of the whole clip, without the board and without the lines. Ask where time moves, later or earlier, by about how much, what shows it, and in which picture it first knew. Then give it the lines and ask again. What it learns only from the lines is lost on a muted phone. A wrong answer is a missing cue, even where the join looks right to you. So is one that came more than a second after the jump, and a vague one where the story needs the number.

## 6. Report

Start with the clip's path, the shots in it and the finished ones left out. Then what the user has to decide or will notice: choices between takes, jumps you could not fix, changes in time nobody can see on mute and what would show them, other words than the board. Then each scene change that jumps in time, differs from the board or is not a plain cut: its time in the clip, the story time on both sides, what the board said, what you used and why. Name the other scene changes in one line; the receipt has them all. End with the joins to listen to on a phone. A new version gets a new name; the tool never overwrites one.

## 7. Publish it

Pass the receipt to [score-music](../score-music/SKILL.md) to add or replace episode score on this cut, then to the builder in [produce](../produce/SKILL.md), which mixes music, final loudness and the outro and proves the result: `JOINED=OUT.receipt.json build-reel.sh .work storyboard/`. Of its steps 2 to 5 only the music in step 3 is left to prepare. Music is decided on this film, not on the card lengths: pass the receipt as `film` to `story_music` and `music_plan`, which then time every passage, anchor and audition on this cut. `join-takes.mjs clock OUT.receipt.json storyboard/` prints the same clock: each shot's first frame and length. Where a join note names a level difference between two shots, listen before changing `gainDb`: a shot without lines may be loud on purpose. A board decided dry in every scene builds with a note that says so. The film needs every board shot in the list, in board order, each under its own id: write a take that covers two shots as two rows of the same file, split at the cut inside it. Take a shot you dropped off the board first, with the storyboard tools: an eyeline can name another shot by its number. When the user wants an SRT, move by hand the cues in `.work/subs.srt` whose words run across a cut and those before a card: a cue follows the pictures. Then prove the film again with `verify-assembled.js .work`, beside the builder, before `speedup.sh`.

A board with slides, inserted recordings, imported clips or separately recorded voices is still built card by card, with the exits saved on the board. Save the ones you chose with `storyboard_apply.sceneExits` and tell the user which joins will differ.
