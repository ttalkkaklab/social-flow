# Standard structure of the shooting script (script.md)

`data/<channel>/episodes/<topic>/storyboard/script.md` — after storyboard approval **the user
records the screen while reading this script**. It's a document a person reads and follows
literally, so per shot the [screen / action / lines / filename to save] have to sit together in
one block.

## Two lanes — decide which one first

| | **Whole-episode shoot** (short-form) | **Mixed** (long-form) |
|---|---|---|
| Format | `shorts-9x16` portrait | `youtube-long-16x9` landscape |
| Scene makeup | every scene is recorded | filmed scenes + generated scenes in one episode |
| Recording | shot straight through in one go | **filmed scene by scene, saved as files** |
| Alignment | ingest makes `alignment.json` | none — the filename is the alignment |
| Editing | `build-screencast.sh` | `build-reel.sh` (the same builder as generated scenes) |
| script.md | carries every shot | **every shot** by default (voice-only shots included) — filmed scenes only on a TTS episode |

A whole-episode shoot talks start to finish with the screen rolling, and the edit finds the cuts
in the silences. Mixed can't do that — generated scenes go in between, so **one filmed scene is
one file**. That's why the long-form script prints the filename to save for each shot.

**A long-form mixed shoot defaults to live voice on every scene** (scenes-schema
§all-live-voice episodes, `window.VOICE = "user"`). The user speaks every scene's narration
in their own voice, so the script carries **every shot** — filmed shots as
[file / screen / action / lines], the rest as voice-only recordings
(`voice/s<shot number>.wav`, shot number = array position). Only an episode where TTS covers
the narration carries filmed scenes alone — there the generated scenes leave the user nothing
to do.

**Never hand-write a long-form script.md** — `references/make-script.js` renders it from
scenes.js (`node make-script.js <storyboard directory>`). Re-run it whenever the copy changes.
This document is the source of truth for the structure that render has to produce.

## The scenes.js side of the contract

- A filmed scene's `visual` is **filming directions** instead of a generated image —
  `{ source: "recording", clip, shot, action }`. `scenes-schema.md` §filmed scenes is the source
  of truth for what each field means, and `bg`/`bgPrompt`/image generation all drop out.
- **A screencast splice** (`source: "screencast"`, scenes-schema §screencast splice) is recorded
  the same way and printed into the same block, with two differences the render adds: a
  **Clip window** line when the scene names an `at` window, and a **Voice** line saying the shot's voice
  is TTS — the user records the screen and doesn't have to speak. A screencast scene with
  `sync: true` drops that line and behaves like a filmed scene.
- The `narration` segments aren't a TTS script but **the sentences to speak** — `tts` = the
  sentence to say, `sub` = the subtitle's original notation (numbers and proper nouns as
  written). The real subtitles come from the corrected transcript of the recording, so the
  sentences here serve as the filming guide and the alignment reference.
  For scenes that lay narration over instead of using the live voice, they're a TTS script as
  usual (§filmed scenes, two lanes).
- **The character cap relaxes**: whatever length a person says naturally is fine — 40 characters
  per sentence recommended, no limit on sentences per scene. But **the longer you talk, the
  longer the scene** — derive the sentence count backwards from the scene's target length
  (speech runs roughly 5–6 characters a second). Short-form filmed scenes often run 8–20s as
  guidance; neither format has a cap — one chunk of recording coming in as one scene is normal.
- No text goes over the recording (nothing is drawn over video, 2026-09-05; delivered video is
  subtitle-free, 2026-10-17). Code-rendered text belongs to the still and HTML cards around the
  filmed scene — a short-form whole-episode shoot puts **only kicker + title** on the cover card
  (plus stat/statLabel) — and the filmed clip itself carries no title, caption or source band.
- **On a short the first frame is decided before you roll.** Recording order is
  **hook → drip (1–n) → cta**, and the board says which of two shapes the cover took. A held
  answer opens on the gap, pays it in stages, and does not start with the finished screen
  already up. A stated answer opens on the result and spends the drips earning it — why it is
  true, what it cost, where it breaks. The board's `hookType` tells you which take to film;
  don't decide it at the camera.
- **The first second is filmed, not edited.** A live-voice shot (`sync: true`) goes on the sync
  lane, which takes the recording as it is — no pre-roll, no silence trim, no speed correction
  (scenes-schema §filmed scenes). Whatever dead air the take starts with ships. So on the cover the
  picture is legible and already moving on frame one and the first word lands inside the first
  second: no held frame, no breath, no walking into position before the line. A cover take that
  opens on a beat of nothing gets refilmed, not fixed in the edit.
- The last shot may be a `cta` — a spoken outward act plus the sentence the board marked as
  `shot.share`, the line a viewer could pass on — when the board wrote one; a narrative ending
  films as the last `drip`. Match each shot to its scenes.js `beat` (`hook`·`drip`·`cta`).
- On long-form answer-first, build and tutorial shoots start **with the finished screen already up in the
  first frame**; the cover's first sentence says, within 3 seconds, what benefit or change that
  result brings. On a story arc the first frame is the moment it went wrong, and the ending is
  not on camera until the payoff.
- **The first sentence opens on one of the four opening strategies** — fear, empathy, curiosity,
  or showing the ending (scenes-schema §the four opening strategies). All four are open on a
  short. Which one is written in the
  scenes.js cover `hookType`, and since the shooting script is the surface where the user says
  that sentence out loud, it carries the same stimulus verbatim. Sentences starting with
  "I tried …" or "Today I'll show you …" don't go in the script — finding out after recording
  means refilming the first scene.
- **Slide scenes** (`visual.slide`, scenes-schema §slide scenes) have nothing to film — they
  go into the script as voice-only recordings, and the screen entry shows the slide's `plan`.
  The slide file itself is built by produce §3.6, after approval.
- **Long-form recording order follows the cover's `arc`** — **answer-first: cover → hooking → result →
  body**: show the finished thing at a glance, hook the problem, unfold the result, and only
  then film the method; don't record the method screens before the result. **Story: cover →
  hooking → body → turn → result**: film the moment it went wrong, the setup, the build, the
  turning point, and only then the payoff — the answer is not on camera before it. Hooking
  exists in informational long-form too — the shot after the cover hooks why to stay, with the
  viewer as the subject (the protagonist and their goal on a story arc), and defers the answer
  (scenes-schema §hooking). Match each shot to its scenes.js `beat`
  (`hook`·`hooking`·`result`·`body`·`turn` (story only)·`cta`).

## The script.md structure

```markdown
---
topic: <topic slug>
mode: screencast          # screencast = whole-episode shoot | mixed = long-form mixed lane
format: youtube-long-16x9 # or shorts-9x16
scenes: <shots to film> / <shots in total>
target: 8–15 min          # the channel's band for short-form (unset, the preset's 35–120s stands, of which 35–75s is the recommendation)
generated: <YYYY-MM-DD>
---

# Shooting script — <cover title>

## What to film today (at a glance)

| Filename | Scene | What to film | Target length |
|---|---|---|---|
| `footage/s2-install.mp4` | S#2 | typing the install command, the result appearing | ~40s |
| `footage/s5-run-cli.mp4` | S#5 | the finished video playing | ~25s |

> Save every file under `data/<channel>/episodes/<topic>/footage/` **under exactly these
> names**. A different name means the edit can't find that scene.

## Shooting rules (read once before you start recording)

- **Film landscape** — long-form is 16:9. A portrait clip loses most of the frame and the
  builder stops before the first ffmpeg. Finding out after filming everything means refilming.
- **Put this script on your secondary display** — the recording captures the main display only
  (record.sh -D 1).
- **One shot = one file** (mixed lane). Start recording, film only that shot, stop. Leave about
  a second of slack at each end, and don't talk during that slack.
- **Enlarge the fonts and windows of the app you're demoing** (browser ⌘+) — the screen gets
  scaled down, so small text won't read. If the demo focus is part of the screen, the edit crops
  in on that area.
- If you fumble, don't stop recording — **say that shot again from the top**; the edit uses the
  last take only. (In the mixed lane it's faster to delete that file and refilm.)
- Turn on do-not-disturb — notification banners on the main screen get recorded too.
- You don't have to recite the sentences exactly — speak naturally, but say **the key figures
  and proper nouns exactly as scripted** (they're the reference values for the subtitles and the
  fact check).

## S#2. terminal / day

### Shot 4 — does the install really work (result · target ~40s)

**Save as**: `footage/s2-install.mp4`
**Screen**: an empty terminal window — close any tab showing account names or tokens beforehand
**Action**: type the install command slowly and wait until the whole result is out
**Feel**: relief — it really is that short          ← `shot.feel`, written before the dials
**Size & angle**: bust (medium close-up) · eye level — camera at the subject's eye height   ← `shot.size` and `shot.angle`
**Space**: camera-relative — person on the left third · faces camera-right · line: A left, B right  ← `shot.space` when written
**Sound**: clean voice, room tone behind            ← the authored shot or scene sound perspective
**What this shot delivers**: that one command line finishes the install
**Lines**:
1. <the sentence to say — in the order of the scenes.js narration segments>
2. <...>

**When done**: stop recording → save under the filename above

### Shot 5 — ...
```

- Each shot shows its intent, crop, viewpoint, arrangement and editorial role as recorded. Lens, aperture and focus distance come from the shot optics. The listening perspective comes from the shot or its scene. When `shot.space` is
  written it also prints **Space** (camera-frame layout, facing, the 180° line), and when
  `visual.camera` is written it prints **Camera** — the move as the instruction for a phone
  (pan: torso not wrist, 3 s held on each end, a five count for 90°; dolly: walk, pre-focus at
  the arrival; tilt up: the time it takes is the size; dolly zoom: walk and zoom the other way,
  the person's size fixed) — and **Start → End** from `framing` and `end`. The standing notes at the top
  ("Before picking up the camera") carry the rules the person filming has to hold: check the crop and lens, don't
  cut at a joint, eye level means the subject's eyes, the 180° line when two people are on
  screen, 30°/two sizes/cut on action when re-filming the same subject, one mic position per
  sitting, 3 s of stillness before and after any camera move, pan from the waist, pre-focus
  before a walk-in. The source of truth is `directing-grammar.md` §2–§3, §3.5, §4 and §7; the renderer prints them.
- **When the board wrote `shot.share`, that forwardable line is one of the closing shot's Lines
  sentences.** The field names which one — the sentence, figure or verdict a viewer can pass on
  as-is — so it is said exactly as scripted, under the same rule as the figures and proper nouns. It
  has to survive being repeated with none of the video attached, and it is never a request to
  send it on. The field is optional on both formats; skip this note when the board didn't write one.
- Match the shot heading's title and target length to scenes.js (they're the alignment
  reference).
- **Line number = narration segment order** — don't write new sentences, carry them over from
  scenes.js (no maintaining two copies: scenes.js is the SoT, script.md is the render).
- For a **shot filmed in silence**, write `(don't speak — narration goes on later)` in the lines
  slot and put only what you operate under **Action**.
- A **voice-only shot** (a generated or slide scene on an all-live-voice episode) saves to
  `voice/s<shot number>.wav`, and its screen entry says outright that there's nothing to film.
  Put a rule in the note at the top of the script: **record it in the same spot, on the same
  mic, in the same sitting as the filmed shots** — move seats and the tone jumps, and you hear
  the join in the edit. Say there too that the half-beat pause between sentences is the
  reference point for the on-screen transitions (reveals).
- The whole-episode lane adds a "recording done: say 'end recording' and stop" note after the last
  scene. The mixed lane ends at each shot, so it doesn't need that note.

## Traps

- **Script and speech differing is fine as long as the facts match** — alignment and subtitles
  follow the actual speech (the corrected transcript). But if a figure or proper noun was spoken
  differently from the script, ingest reports it, and the user decides between refilming and
  correcting the subtitle (what's said in a recording isn't evidence — the scenes.js figures
  already passed cross-checking, so the script is the reference).
- **When a short-form shot goes over 20 seconds** the edit report warns — splitting the shot at
  the script stage is cheaper than refilming. Long-form filmed scenes have no such cap.
- **Don't put personal information on screen** — spell out in the **Screen** item that screens
  showing account names, emails, or tokens are to be avoided at the script stage (ingest §4
  detects them, but avoiding them up front is better).
- **The user doesn't change the filenames** — the name the storyboard set is paired with the
  scenes.js `clip`. Changing it means fixing the storyboard and getting it re-approved.
