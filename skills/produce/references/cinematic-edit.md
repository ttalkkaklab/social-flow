# Continuous motion and deliberate cuts

Use `build-reel.sh <workdir> <storyboard-dir>` for delivery. It compiles the source edit
plan, renders live transitions and checks the resulting master. An episode-specific
FFmpeg concatenation script cannot substitute for this path. Diagnostic exports are
previews and must not be copied into the delivery queue. A clip from
[join-cut-videos](../../join-cut-videos/SKILL.md) is a preview too: to deliver it, give its receipt to `build-reel.sh` as `JOINED`.

## Plan the connection before generating clips

Choose each cut by the action and the audience's attention. A clean cut on an action,
eyeline or matched composition is often the natural connection. Use `dip` when the story closes a chapter or withholds an interval. Use a dissolve when the two pictures
should blend without black. Keep same-scene cuts chosen by action and continuity. J-cut lets the next narration start while the previous
picture continues moving. Dip also fits a chapter break; whip, iris and zoom need a
specific narrative or camera motivation. Do not cycle effects or assign `cut` to every
shot merely because production mode is full video.

For a scene boundary, set `exitTransition` on the scene that ends. Patch an existing scene’s edit with `storyboard_apply.sceneExits`. Its last shot supplies the outgoing picture, and the next scene's first shot receives the incoming half. The final scene can fade out or end directly.

Play each generated take once. The video model follows the incoming shot’s `transitionCue` (or its timed `timeline`) inside the take. Successive parts default to a straight cut. Set an incoming part’s `entryTransition` when the action calls for an edited join.

For separately assembled cards inside a scene, set the join with `shot_icons` `next` on the outgoing shot; it lands on
the following shot's `transition`. To patch effects without replacing shots, call `storyboard_apply` with
`transitions: [{no: 3, transition: "dip", reason: "The light clicks off before the next shot"}]`.
`no` is the incoming shot's 1-based position after removals and inserts. This writes
`transition` and `edit.reason` into the source plan; switching to dip removes an old
moving-join duration. Dip uses up to 0.30 seconds on each side, not
`edit.transitionSeconds`. The review shows card edits on the incoming card and the outgoing scene edit on its heading.

For a new edit between separate cards, write `transition` on the incoming shot. Give a non-cut join its `edit.reason`. In `edit.continuity`, name
what carries across the join: subject position, gaze, motion direction, framing, light,
colour or a sound. Explain an intentional discontinuity. Match neighbouring source images
before generating video; an effect cannot repair a different face or inconsistent geography.
Inspect the outgoing action and incoming action together, not only the two clips separately.

```js
// Incoming shot. The source plan owns these values, not cards.tsv.
transition: 'jcut',
edit: {
  in: 0.2,
  pre: 0,
  post: 0.12,
  transitionSeconds: 0.24,
  reason: 'The next explanation begins while the cart finishes crossing the doorway.',
  continuity: 'Keep the cart moving left to right; the next view keeps the door on the right.'
}
```

`edit.in` selects the source-video start in seconds without moving narration or subtitles.
Use it to avoid an idle generated lead-in and choose the visible action that fits the line.
`check-production.js --ready` measures where each accepted clip starts to move
(`measure-motion.js`): when the onset is past the first second and `edit.in` is 0, the card
would open on a still, so set `edit.in` to the onset or revise the shot within the budget; both
are reported as warnings. A clip more than three seconds longer than its card draws the same
warning unless `edit.in` skips into the action — generate at the card length instead (ep411 cut
10-second clips at 4–9 seconds, in=0).
Do not use it on authored slide reveal groups or sync footage. `pre` and `post` control
added narration margins (0..2 seconds). Default pre is zero, post is 0.12 seconds; dip has
0.30 seconds of pre. Source-recorded breaths still count, so listen before adding a pause.
Sync footage retains its original timing and has no added margins. There is no default
four-second minimum. Short inserts can stay short.

A card that plays its clip's own soundtrack (`sound.audioSource:"video"`, every MSR shot)
trims as one body: `edit.in` and `edit.out` are source seconds, the card plays that range,
and picture and sound move together. `pre` and `post` stay zero there. Use it for the silent
acting MSR leaves around a line: `speech_manage attach_video` returns the measured line span
and a suggested range, and assembly prints a `⚠` for a card with a second or more of silence
before its line. Set the shot `duration` to the trimmed length; times inside the shot
(`sound.effects[].atSeconds`, music starts) count from the trimmed start. A plain video
card with external narration can also set `edit.out`. The voice and its lead-in must fit
inside the selected picture interval. User-filmed sync footage keeps `in=0`.

When every spoken card retains its source video soundtrack, incomplete character identity
or generation voice settings are recorded in `source-voice-warnings.json` rather than
blocking assembly. This does not approve the speech or repair stale bindings. Source media,
soundtrack extraction hashes, dialogue provenance and timing are still checked. A card that
needs separate generated speech keeps the character and voice validation.

Moving joins accept `transitionSeconds` from 0.08 to 0.8 seconds and must fit within one
third of the incoming card. Defaults: J-cut/whip 0.24, dissolve/iris/blur 0.40, push/zoom
0.32. These durations are rounded up to a whole output frame. Dip uses two 0.30-second
halves, shortened for short cards. Do not supply `transitionSeconds` on cut or dip.

Preview the source edit plan before assets with:

```bash
node ${CLAUDE_PLUGIN_ROOT}/skills/produce/references/edit-plan.js storyboard/
```

## Reserve moving handles

The outgoing picture continues past its audio boundary by the next shot's join duration.
The renderer splits one continuous render into the displayed card and its **next unseen
frames**. It uses those frames during the incoming transition. It never replays the tail,
extracts a last-frame PNG or freezes a short source to make a handle.

A continuous source needs at least:

`edit.in + measured card duration + outgoing handle duration`

For example, a 5.12-second card with source in 0.20 and a following 0.40-second dissolve
needs at least 5.72 seconds of source video. Allow a frame of rounding margin. Include the
handle in the generation-duration choice and approved cost quote before generating anything.
If an existing clip is too short, choose a better trim, replan narration/cut length or quote
a longer generation. Never silently substitute a cut, loop, still, slowdown or freeze.
For authored animation, capture enough continuously moving frames in the final reveal group.

The incoming picture plays underneath the outgoing handle. Its opening is partly hidden
(and completely hidden for J-cut). Place essential new action after the join, use an earlier
source in-point or choose a cut when the first frame must be seen. This preserves the audio
clock, subtitle cues and full episode duration without pretending every visual onset is audible.
A clip with native dialogue can enter a moving join with its picture and sound starting together.
On the outgoing clip, set the observed `edit.out` after the last word and leave at least the join duration of
moving picture beyond it. H3 reserves that tail on the final part of the scene. Check the rendered source
before binding the interval. A recording or conditioning WAV without that native trim uses a cut or dip.

## Assembly and verification

Keep source audio, zoom and media references in `cards.tsv` and `segs.tsv`. Explicit HappyWan (`engine: "wan"`) generated video cuts forbid post-production zoom/pan (`zoom=none`, no `span=`/`focus=`/`pan=`/`drift=` options and no `zoom` transition — `post_zoom_forbidden`); direct shot closeness and camera moves in the shot itself. `enter` and `exit`
may be omitted: `verify-build-plan.js` writes `cards.resolved.tsv` and `edit-plan.json` from
`scenes.js`, including both halves of a dip and each predecessor's handle. If supplied options
contradict the source plan, assembly stops. Change `scenes.js` deliberately instead of editing
the resolved file. This applies to every production mode.

The builder writes `work/edit-timeline.tsv` with card frame counts and applied joins.
`verify-assembled.js` checks the compiled plan and samples the clean master's actual boundary
frames against the rendered cards. Missing proofs, ignored transitions and replaced outputs
block the checked delivery path. `speedup.sh` writes `delivery-proof.json` for the final file
set; copy it into `output/video/` with the video and subtitles. `episode-state.js` blocks an
unpublished episode with a missing/stale proof or a storyboard changed after assembly. `edit-check.json` records the checks and flags handles with
little visible motion for inspection; it does not claim aesthetic approval.
`verify-assembled.js` also measures every card of the clean master (`measure-motion.js`, four
samples a second on a proxy) and writes the numbers into `assembled-check.json`: a clip card
that stands still over 2 seconds or repeats its picture on more than half its samples, or an
authored slide that repeats on more than 60% of its samples or holds one plate past the
channel plate limit (ceiling 8 seconds), is recorded as a warning (`semanticReview: not_reviewed`)
and the build continues. Still cards with a Ken Burns move are not measured here; the builder
warns on a still without a move and names a planned `intentional_still`.

Alongside motion, `verify-assembled.js` runs `check-audio-pacing.js` on non-silent builds to
combine `work/narration.wav` speech-band gaps, master-mix quiet/silence spans and the collected
proxy motion samples across the feature timeline (excluding the outro and suppressing cross-cut
merges at `broll.after`). Findings and constraint-checked trim candidates are recorded under
`audioPacing` in `assembled-check.json` and appended to `build-report.txt` as advisory `⚠ tempo`
warnings. When tightening an unintentional pause, apply edits through `storyboard_apply` (with
`dryRun: true` first) and rebuild via `build-reel.sh` rather than slicing `reel.mp4` directly.

Watch every file in `work/seams/`, which contains the final master's boundary excerpts with
sound and paired PNGs of the actual outgoing/incoming boundary frames. The image hashes,
frame numbers and `not_reviewed` state are in `edit-check.json`; extraction is not visual
approval. Revisit both neighbours after a crop, trim or replacement. Also watch the entire
final clean export at normal speed. Record in
`edit-review.md` the master hash, boundaries inspected, observed action continuity, voice
spacing, visible defects and their resolution. Check:

- Motion continues through the boundary without a stop, reversal or repeated action.
- The outgoing task reaches the intended cut point; the incoming action is not hidden.
- Faces, geography, gaze and motion direction remain understandable.
- Lighting, colour and shot size change deliberately; no accidental flash or black frame.
- Narration flows across related shots and breathes at actual thought or chapter boundaries.
- Music or effects support the cut without masking words (a requested sidecar's cues follow the voice).

If a join feels wrong, fix the source trim, neighbouring composition or timing first. Rebuild
and review the same boundary. More effects are not a substitute for an intelligible edit.
