# scenes.js data contract (SoT)

> Where this file says a reviewer's copy, scene, camera, sound or image mode "reads" or
> "docks" something, that is the legacy reviewer's vocabulary (legacy-reviewer.md); a review
> runs only when the user asks for one or a concrete uncertainty calls for it, and in the flow
> the same check is the author's own read and the checkers. Reviewer findings are evidence,
> never a gate (automation-guidance.md).

`data/<channel>/episodes/<topic>/storyboard/scenes.js` — the one data source produce
consumes after storyboard approval. `video-template.html` loads it with
`<script src="./scenes.js">`.

## Scope — what binds every board and what is story-v1 guidance

**Runtime contracts for every board** (identifiers, enums, adapter inputs, builder inputs):
Content-led authoring (story-v2) · Overall structure · Format (the two values, the zone,
`format-resolve.js`) · Structure (`window.STRUCTURE` field names and the block list) ·
Production mode (`PRODUCTION` fields, the six ratios, groupPlan, style preset, cast, cutType,
frames, keyframes) · Fields common to every shot (the field table, `shot.render`, `narration`
segments with `speechPlanVersion:1`, the `visual` plan enums) · Channel true-motion policy (the
channel's declared constraints and the budget) · quote · Claim traceability · Scene transition ·
Camera (vendor vocabulary, one move, no seconds) · Frame space · Character reference · Clip
audio · Clip prompt · Music cues and Sound effects (the mix contract) · the engine length ranges
under Cut length · Motion background (model fields, previz record) · broll · outro · chapter ·
Filmed scenes · Stock material · Screencast splice · the authored-screen lane and every slide
section · `visual.reuse` · Persistent 3D locations · Character performance (story-v2) · Motion
graphic plan.

**story-v1 creative rules kept for resumed boards only** — a new board follows
[character-scenarios.md](character-scenarios.md) and the storyboard SKILL instead, and each of
these sections opens with a note saying so: Comprehension contract · Grammar units and
production layers · Where the line falls — the cut test · Playback order · the legacy narration
example and character caps · title is a spoken hook · cover (opening strategies, hook forms) ·
hooking · the speech-length formula under Cut length · Authoring verification checklist.
Composition, Eyeline, Depth of field and Axis crossings are directing metadata the checker
reports, not blocks.

## Content-led authoring (story-v2)

Write the observable story and complete scenes before splitting shots or estimating
length. Format bands and historical shot counts below are legacy guidance, not
new-board quotas. Preserve actual provider/platform limits and explicitly selected
user constraints. Unknown draft duration is not zero or a reason to rush speech.

New boards set `SB_DOC.performanceTimingVersion:1`. At production this requires
finite timing for independent actions. Legacy boards without this marker or action
timing fields can retain their speech-only clock, recorded as unverified action
timing; this compatibility path does not certify that actions fit the old video.

`performance` is the ordered source for `speech_manage plan_video` and audio
composition. Speech events reference the existing 1-based `narration` group and
retain their `character` and `to`. An action uses `{kind:"action", character, text}`; an
event nobody performs — a door slams in the wind, the power goes out, rain starts — omits `character`
rather than borrowing a cast member who does not do it.
Optionally add `durationSeconds` (finite and positive) after staging it. An action
with `withGroup:1` starts with speech group 1: its duration defaults to that speech
interval, or its own authored duration may extend it. Concurrent action and speech
use the longer interval rather than adding both. An independent action without
a duration keeps the total unknown until production timing is planned.

An event may add `videoDirection`, an adapter-language rendering of its action text
or speech group's `acting.visual`. Preserve the original text, event order, character
and addressee; translate every necessary action without adding or omitting events.
Use this only when the adapter needs different wording: Seedance 2.0 requires
English or Chinese directions, while Seedance 2.5 accepts Korean. Both spatial and
speech video planners consume this field; it is included in performance provenance.
After changing the original action, update its translation too. No automatic
translation or truncation occurs.

Use `shot.videoDesign.before/action/after`, motion states and `visual.camera` for
the source frame, visible change and ending composition. These accompany the whole
performance in the video plan. Do not duplicate actions into a second script or
replace a listener reaction with a close-up of the speaker. Runtime diagnostics
report missing mappings; they do not certify the scene's artistic quality.

## Contents

- [Content-led authoring (story-v2)](#content-led-authoring-story-v2)
- [Scope — what binds every board and what is story-v1 guidance](#scope-what-binds-every-board-and-what-is-story-v1-guidance)
- [Overall structure](#overall-structure)
- [Comprehension contract — `window.COMPREHENSION`](#comprehension-contract-windowcomprehension)
- [Format — `window.FORMAT`](#format-windowformat)
- [Grammar units and production layers](#grammar-units-and-production-layers)
- [Structure — `window.STRUCTURE` (sequences and scenes)](#structure-windowstructure-sequences-and-scenes)
- [Clichés — `window.CLICHES`](#clichés-windowcliches)
- [Playback order — format picks the skeleton](#playback-order-format-picks-the-skeleton)
- [Production mode — `window.PRODUCTION`](#production-mode-windowproduction)
  - [Episode visual style selection](#episode-visual-style-selection)
  - [Bundled full-video style references](#bundled-full-video-style-references)
  - [Shot image inputs](#shot-image-inputs)
- [Fields common to every shot](#fields-common-to-every-shot)
  - [narration segments](#narration-segments)
  - [title is a spoken hook · narration explains in polite register (user directive, 2026-08-13)](#title-is-a-spoken-hook-narration-explains-in-polite-register-user-directive-2026-08-13)
  - [visual plan](#visual-plan)
- [Contracts by type](#contracts-by-type)
  - [cover — on a short, a gap or the result; on long-form, the result or the moment](#cover-on-a-short-a-gap-or-the-result-on-long-form-the-result-or-the-moment)
  - [hooking — long-form only. The shot after the cover](#hooking-long-form-only-the-shot-after-the-cover)
  - [points — one message per screen](#points-one-message-per-screen)
  - [quote — speech / quotation](#quote-speech-quotation)
  - [Claim traceability (`claim`) — which research entry a sentence rests on](#claim-traceability-claim-which-research-entry-a-sentence-rests-on)
  - [Scene exits and cuts within a take](#scene-exits-and-cuts-within-a-take)
  - [Camera — the four slots (`visual.camera`)](#camera-the-four-slots-visualcamera)
  - [Frame space (`shot.space`)](#frame-space-shotspace)
  - [Character reference (`visual.character`)](#character-reference-visualcharacter)
  - [Clip audio (`visual.audio`)](#clip-audio-visualaudio)
  - [Video prompts and generation requests](#video-prompts-and-generation-requests)
  - [Music cues (`window.MUSIC` · `sound`)](#music-cues-windowmusic-sound)
  - [Sound effects (`window.SFX` · `sound.effects`)](#sound-effects-windowsfx-soundeffects)
  - [Cut length (`duration`) — decided by what the cut is for](#cut-length-duration-decided-by-what-the-cut-is-for)
  - [Motion background (`visual.video`) — a scene background from image to video](#motion-background-visualvideo-a-scene-background-from-image-to-video)
  - [broll — a generated-video stretch (reference only) · spliced between scenes](#broll-a-generated-video-stretch-reference-only-spliced-between-scenes)
  - [outro — a brand close with a next value (reference only)](#outro-a-brand-close-with-a-next-value-reference-only)
  - [chapter — long-form chapters (`youtube-long-16x9` only)](#chapter-long-form-chapters-youtube-long-16x9-only)
  - [Filmed scenes — clips the user shot themselves (`visual.source: "recording"`)](#filmed-scenes-clips-the-user-shot-themselves-visualsource-recording)
  - [Stock material — free clips and photographs from outside (`visual.source: "stock"`)](#stock-material-free-clips-and-photographs-from-outside-visualsource-stock)
  - [Screencast splice — one recorded screen inside an ordinary episode (`visual.source: "screencast"`)](#screencast-splice-one-recorded-screen-inside-an-ordinary-episode-visualsource-screencast)
  - [The authored-screen lane — four kinds under one key (`visual.slide.kind`)](#the-authored-screen-lane-four-kinds-under-one-key-visualslidekind)
  - [Slide scenes — a screen where text and shapes are the subject (`visual.slide`)](#slide-scenes-a-screen-where-text-and-shapes-are-the-subject-visualslide)
  - [Motion diagram treatments — editorial frame or photo action (`visual.slide.treatment`)](#motion-diagram-treatments-editorial-frame-or-photo-action-visualslidetreatment)
  - [Footage treatment — retired 2026-09-05 (`visual.slide.treatment: "footage"`)](#footage-treatment-retired-2026-09-05-visualslidetreatment-footage)
  - [Motion slides — a slide whose numbers move (`visual.slide.motion: true`)](#motion-slides-a-slide-whose-numbers-move-visualslidemotion-true)
  - [Kinetic type — the words are the picture (`visual.slide.kind: "kinetic"`)](#kinetic-type-the-words-are-the-picture-visualslidekind-kinetic)
  - [Character act — a cast enacts the sentence on screen (`visual.slide.kind: "character"`)](#character-act-a-cast-enacts-the-sentence-on-screen-visualslidekind-character)
- [Authoring verification checklist (the storyboard skill's self-check before requesting approval)](#authoring-verification-checklist-the-storyboard-skills-self-check-before-requesting-approval)
- [Existing generated clip input (`visual.reuse`)](#existing-generated-clip-input-visualreuse)
  - [Importing existing files without old metadata](#importing-existing-files-without-old-metadata)
  - [Shot camera preset: drone fly-through](#shot-camera-preset-drone-fly-through)
- [Persistent 3D locations](#persistent-3d-locations)
- [Character performance (story-v2)](#character-performance-story-v2)
- [Motion graphic plan (version 1)](#motion-graphic-plan-version-1)

## Overall structure

```js
// approved: 2026-07-29        ← recorded by the storyboard skill when the user approved spending; a stamp never stands in for that authorization
window.FORMAT = "shorts-9x16"; // format axis — omitted means shorts-9x16 (§format)
window.VOICE = "user";         // all-live-voice episodes only (§all-live-voice episodes) — omitted means TTS
window.THEME = {
  accent:  "#5b8cff",          // emphasis gradient start — verbatim from profile.md §3
  accent2: "#a05bff",          // emphasis gradient end
  ink:     "#0b1020",          // base dark (background, subtitle outline)
  brand:   "channel name"      // brand wording on the outro
};
window.COMPREHENSION = { /* the one-question contract — see below (story-v1 guidance) */ };
window.STORY = { /* the story plan — story-v2 shape (version, cast, viewerNeed, thesis, basis, endingReason, kind, expression, review): character-scenarios.md#story-v2-story-example; story-v1 boards: story-quality.md */ };
window.PRODUCTION = { /* mode (one of the six render ratios) + renderRatioVersion, cost quote, approval, attempts, style, videoModel; production-mode.md */ };
// window.MUSIC = { … };   // named music cues (§music cues) — leave the line out for one bed all the way through
// window.CLICHES = { … }; // the researched clichés the story uses, recommends or declines (§clichés) — story_cliche writes it
window.SCENES = [ /* the shot array — one entry = one shot. Keep the identifier names */ ];
```

Don't change the array name (`SCENES`), the filenames (`scenes.js`, `images/scene-N.png`),
or the capture index (`frame.html?i=n`). Those are the machine identifiers produce reads.
Only the human-readable labels move to shot, scene, and sequence.

## Comprehension contract — `window.COMPREHENSION`

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md
> (`STORY.version: "story-v2"`, the whole-performance review). The block's field names stay
> valid, and `check-scenes.js` reports a missing or over-budget block as a warning.

`window.STORY` is the story plan — on a new board the story-v2 shape in the
[Story-v2 STORY example](character-scenarios.md#story-v2-story-example); a resumed story-v1
board keeps the shape in [story-quality.md](story-quality.md). A review record is evidence
about the board, not a validation requirement: a board with none reads `not_reviewed`, one
whose inputs changed reads `stale` (automation-guidance.md). `beat:"cta"` retains its renderer
identifier but means the closing beat: an ask or question is optional. A concrete payoff must
precede any ask. A forwardable thing — one sentence, figure or verdict the viewer can pass on
as-is — makes a close travel, and `shot.share` is where a board writes it; it is optional, and
`check-scenes.js` accepts a close without it (CTA checks are removed, 2026-10-16).
Asking to be shared is an ask, not a trigger. (Older act-stage and comment-question
requirements are gone; an ask is optional everywhere.)

This block is written in the story pass before a shot gets a camera or a prompt. It makes the
episode compressible to one question, one answer, and one thing the viewer should retain:

```js
window.COMPREHENSION = {
  mode: "informational",                    // informational | narrative
  question: "Why did the military change its statement?",
  answer: "To hide a classified balloon mission, they called it a weather balloon.",
  takeaway: "Reversing the explanation fueled decades of distrust.",
  branches: [],                              // cross-scene supporting questions only
  terms: [
    {
      term: "radar reflector",
      plain: "a metal structure that bounces radar signals back", // exact wording spoken in firstShot
      firstShot: 3
    }
  ]
};
```

- `question` is the governing viewer question. `answer` closes it. `takeaway` is the synthesis,
  not the answer repeated with different wording — the line a viewer could carry away, cut from
  the message (`STORY.thesis`; on a story-v2 board the thesis is delivered by the performance
  and need not be spoken), never the closing picture described. In
  short-form the story-v1 non-space character caps were 35, 60, and 45.
- `branches` lists only questions held across a cut. A question paid inside the same shot is a
  seam and stays out of this array. A short informational episode gets no cross-scene branch;
  it follows the governing question only. A short narrative may carry one. Long-form may carry
  up to four.
- `terms` lists every name or technical term unfamiliar to the channel audience that survives into narration. Short-form
  gets at most three. `plain` is the exact easy wording spoken in the same `firstShot`, before or
  beside the term. If a name changes neither the answer nor the takeaway, cut the name instead of
  adding it here.
  - **`plain` explains the term in this audience's language** (korean-style §Eye level).
    Keep its exact meaning. An explanation that requires another unfamiliar concept may
    need revision, but adult vocabulary is not a defect. Never change "metal structure" to
    "iron plate" without evidence that the object is an iron plate; the latter adds material and
    shape claims. The checker reads `plain` as narration because it is spoken.

  - **A figure nobody can picture gets the same treatment as a term** — 1 trillion won, 20 square kilometers,
    0.3 seconds. It is not declared here (this array holds words), but the comparison is spoken in the
    same shot: put it beside the figure, and never round the figure to make the comparison
    tidy.
- `check-scenes.js` treats a missing block, an over-budget branch or term list, a wrong first
  shot, and a plain wording that is not actually spoken as violations. The reviewer handles the
  semantic half: an undeclared branch, a disposable proper name, or a scene whose evidence never
  reaches the answer.

`SB_DOC.craft` still carries plants, the feel curve, and visual promises for the approval page.
It does not replace this block: craft tracks how a story lands; comprehension tracks what a
first-time viewer has to hold while it does.

## Format — `window.FORMAT`

This one line settles canvas, length, character counts, subtitles, and chapters all at once.
There are only two values.

| Value | What | Where to |
|---|---|---|
| `"shorts-9x16"` | short-form portrait 1080×1920 (**the default when omitted**) | YouTube Shorts · Instagram · Threads · Facebook |
| `"youtube-long-16x9"` | YouTube long-form landscape 1920×1080 | YouTube alone |

**The source of truth for the constants is
`skills/platform-guide/references/formats.js`.** The table below is the summary you consult
while authoring; the real values are what `format-resolve.js` hands the builder. When the two
disagree, the preset is right — with one layer above it. `profile.md` may narrow the short-form
length band with `length_min_seconds` and `length_max_seconds`, and the channel wins there.
Unset, the preset's own band stands (35–120 s on short-form); long-form keeps the preset's
8–15 min band whatever the profile carries, and the 180 s hard cap belongs to the platform
rather than to any channel.

| Contract | Short-form 9:16 | Long-form 16:9 |
|---|---|---|
| Main total length | the channel band — unset, the preset's 35–120s, of which 35–75s is the recommendation and going over it needs a design reason (hard 180) | 8–15 min (hard 20 min) |
| Shot count | 4–12 (4–7 for a single-question episode) — a warning either side of it, never a block; a board with a shot per sentence is expected to run past it | 28–70 |
| Scene length | 4–13s | 6–20s · **no cap in the filmed lane** |
| Narration characters | cover 40 · body 50 | cover 70 · body 90 |
| Sentence length | 8–25 chars | 12–40 chars |
| Subtitles | clean master; optional separate SRT | clean master; optional separate SRT |
| Generated video, combined | 16s (8s × 2 slots) | 40s (8s × 5 slots) |
| Chapters | none | 5–10 (authored) · 3 or more in the filmed lane (derived) |
| Ken Burns pan | available — travel = W(z−1) ≈ 130px at 1.12, measured on portrait | used (scale 1.06–1.35) |
| Outro asset | `outro.mp4` when `shortform_outro: on` (the default) · none when `off` | `outro-16x9.mp4` |
| Filmed scenes | the episode is either all filmed or all generated | **mixed within one episode** (§filmed scenes) |
| Screencast splice | **per scene** — one recorded screen inside a generated episode (§screencast splice) | per scene, same contract |

**Long-form is `provisional`.** The safe area was measured only on desktop web; mobile web
landscape and the top title bar haven't been measured yet (`safezone-landscape.md`). Those two
can only move in the direction of **narrowing** where text can sit, so long-form made with
today's values may end up with subtitles and titles a bit further in later. It doesn't block
authoring, but tell the user at the approval gate.

Writing an unknown value stops `format-resolve.js` with `exit 1` — a silent fall back to
portrait would only surface after burning 12 minutes' worth of captures.

## Grammar units and production layers

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md.
> The unit names (sequence · scene · shot · reveal) and their `STRUCTURE`/`SCENES[]` homes are
> runtime vocabulary on every board; the shot counts and the coverage floor are not.

One short is a book, a sequence is a paragraph, a scene is a sentence, a shot is a word.

| Unit | Meaning | In this file |
|---|---|---|
| Sequence | Scenes bound by one purpose. "This stretch" | a `STRUCTURE.sequences[]` object — `{ id, title, purpose, question, payoff, scenes }` (§structure). The shot label `sequence` is derived from it, and only when the board has two or more |
| Scene | One place, one event in one continuous stretch of time. The head is `S#1. inside the café / day` | a `STRUCTURE.scenes[]` object — `{ no, place, time, event, charge, turn, out }` (§structure). Each shot points at it with `scene`; `sceneSlug` is derived. A new number when place or time changes, or when the value turned and a second event starts — an explanation screen is a shot of the story scene it explains |
| Shot (a "cut" on set) | One unbroken chunk from recording ON to OFF | **one `SCENES[]` entry**. `type` is the role (cover/points/…), not a grammar unit |
| Reveal | The moment on-screen text appears within the same shot | `narration` segments and bullets. Not a shot — the scene-frame row label is "reveal" |
| Take | One attempt at generating a scene or filming a shot | Generated takes are recorded in `.work/video-routing/`; each scene has up to ten attempts. A filmed shot's takes go in the shot script |
| Coverage | Alternative views available to the edit | Choose views for a reveal, action boundary, reaction, viewpoint or necessary spatial clarity. No minimum shot count or size quota. |

Give each question its own sequence, in a short too. A scene breaks when place or time changes, or a completed
value turn gives way to a new event. Within it, keep a continuous exchange or action in one
shot while its framing lets the deciding change win. Split when a new view changes what the
viewer notices. On version 2 a new sentence or reply can stay on the same shot.

`type` (cover/points/quote/broll/outro) is the kind of screen. The **playback role** is `beat`.
It's orthogonal to the grammar axis.

## Structure — `window.STRUCTURE` (sequences and scenes)

On structure-v2 boards, a shot request checks the length, step order and choice
evidence of every sequence it touches. Unknown shot IDs, episode reviews and
channels with a separate episode pacing policy keep the full check. A shared
scene can cross a sequence boundary. The shot IDs in playback order determine
which sequences the request touches. Story approval and the independent cut
review still apply to the current board revision.

For an edit with an estimated spoken duration, the playback check can measure
the video stream of a single local `SB_DOC.shotReviewClips` file with ffprobe.
Explicit out points and supplied Flow durations take precedence. The planned
time stays visible. The sum of individual clips excludes transitions that exist
only in the assembled export.

The two units above the shot are objects, not labels. `SCENES[]` stays flat because produce
reads it by index; the hierarchy sits beside it, and `storyboard_apply` writes the two derived
shot labels (`sceneSlug`, `sequence`) from it on every save. The rules are in
`structure-contract.js`, run by `check-scenes.js`, `storyboard_check` and the approval page.

```js
window.STRUCTURE = {
  version: "structure-v1",
  sequences: [{
    id: "q1",
    title: "Real-world Buzz review",                 // the heading the approval page draws
    purpose: "A leader who splits solo work among three turns them into one team",   // one purpose, written as the tension it carries
    question: "Why did 29 become 3?",       // the question this stretch holds open (optional)
    payoff: 5,                             // the scene where its answer completes — a later scene, never the first
    scenes: [1, 2, 3, 4, 5, 6]             // scene numbers in playback order
  }],
  scenes: [{
    no: 1,
    place: "robots' office", time: "day",     // one place, one continuous stretch of time — the slugline
    event: "The leader summons the three",           // the one thing that happens — one subject, one verb
    charge: { open: "-", close: "+" },     // the value at the open and at the close
    turn: "solo burden → split among three",   // what flipped, in other words than the event
    summary: "The leader splits solo work among three, and the three meet in one room for the first time",   // the scene's story in one or two sentences; the scene header shows it
    out: "Wait — do all three even share the same memory?"  // the last sentence the scene's last shot says, verbatim
  }]
};
```

### Where the line falls — the cut test

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md
> §Complete scenes before shots. The `STRUCTURE` field names and the block list at the end of
> this section are runtime contracts on every board.

Six boards written from an earlier draft of this section all cut in the same wrong places
(2026-09-10, seven scenarios, adversarial review): a diagram became a place, a topic change
became a scene, a scene became one shot, `out` became a note nobody hears. These rules are the
answer to each.

1. **A scene breaks for three reasons and no other.** The place changes, the time breaks, or
   the value has turned and a second event begins in the same place. A new slide, a new chart,
   a new subject, a new tip on a list, a new number, a new shot — none of these is a scene.
   Two scenes back to back on the same slugline are one scene unless `event` and `turn` show the
   second turn. `place` is the place a shot actually shows — "living room", not "inside the house": an umbrella that
   covers other scenes' places cannot tell whether the place changed.
2. **An explanation screen is a shot inside the scene of the story it explains.** A
   `data_graph`, `object_html`, `editorial_html` or slide shot points at the scene whose event
   it explains — the graph of ground temperature belongs to the scene whose lines say the
   temperature, the cost bar to the counter scene — and `place` stays the story's place. Never write a `place` like "underground cross-section
   diagram", "studio timeline graphic" or "explainer studio". A stretch that is only explanation (a
   long-form sequence on where a rule came from) is anchored to a real place its facts live in —
   the label on the shelf, the lab bench, the counter, the archive — and its diagrams are shots
   of that scene. That anchor is for a stretch with no story place of its own; it is never a
   licence to carve a sub-place out of the story's place ("under the yard" under "yard") — a place is
   what a picture shot shows, and a diagram shows none. A studio is a place only when the whole board lives there (a hosted explainer
   with no location at all): then `place: "studio", time: "now"` once, scenes break by rule
   1's third reason only, and the years the narration walks through are the content of a
   scene, not its `time`. Spanning two scenes means shots of both scenes say a part of the
   fact; a fact only one scene's lines say belongs to that scene. When the diagram's last
   value lives in another scene's year or place, the diagram is a shot of that scene. A fact
   that explains no scene's event gets the scene where it was made (the two weeks of vacuuming
   the battery bar measures), or goes — a neighbour shot that only reads the diagram's numbers
   back does not give it a place, it is a repeat. The checker reads the diagram's info first
   against the scene's event, turn and place — that gate has to pass on its own — and only then
   against the other shots' lines, never against the diagram's own line; a screen whose facts
   touch neither the event nor the turn belongs to another scene however the neighbours
   phrase their lines.
3. **A repeated action is one scene, and `time` may be a span.** "Draws letters every night" over
   three winters, "tests it for two weeks" — one event, one turn, one scene, `time: "winter 1443, every night"`
   or `"over two weeks"`. It becomes two scenes when a second event with its own turn starts (the
   morning the memorial arrives). `time` is the depicted time; a retrospective voice-over
   ("after two weeks of using it…") does not move it. A span needs a shot that draws it — a montage, three
   tries, a date card. Over several days give each day its own clothes, weather or a thing that piles
   up; a change of light alone reads as one night. When no shot shows the repetition, the shots are
   one moment and belong to that moment's scene. A scene cut for a time break shows the time in its first shot's
   `space.layout` (a lamp, a dark window, a clock) — and a scene whose time says time has
   passed ("two weeks later") shows that too (a date card, dust, a changed object); a transition effect
   or a retrospective line is not evidence of time. On a story-first board the scene names
   that evidence in `timeCue` (what the viewer sees or hears; never text drawn over video), and
   a move in time without one is reported at every board write.
4. **One place, many turns — cut at the turns.** A 40-second comedy in one pantry is not one
   scene: warning ignored (open −, close −−), button pressed and water sprayed (− → +, the
   laugh), towel and the line (+ → ++). Three scenes on one slugline, each with its own event
   and turn, and the shots grouped under them. A scene that holds every shot of the episode has
   no cut points, and the board has no rhythm. A scene that carries explanation shots is no
   exception: when the explanation lands, the value has turned, and a new action starts, the
   scene ends there. On a two-scene board whose answer is complete in the first scene, the fix
   is to cut the first scene at its turn, not to push `payoff` to the second. When the press
   and its result are split into two scenes, the second scene's `open` is the sign of its own
   first shot's feel; when the whole descent already sits in the previous scene, that was one
   scene. On a comedy the value a scene measures is the laugh: the water-jet scene closes on +
   because the viewer laughs, and its last shot's feel says so ("laughter — it finally blew up") even
   though the line says "It's hot!".
5. **`event` is one subject and one verb, something that happens on screen.** The leader summons
   the three · Choe Man-ri submits his petition · Clickman presses the button. Not what the viewer learns
   ("the principle is revealed", "learns that…", "explains…", "confirms…", "compares…") and not two actions chained together
   ("unboxes it, grabs the handle, and pushes it" is three) — the second action is
   the next scene when the value turned there, a shot of this scene when it did not. On a list
   scene the event is the first action that opens it ("the speaker pours water"), not the sum of
   its items — a count ("three ways" · "five tips") never sits in an event; the other items are shots. A
   confrontation is one event when one party acts and the other's reply drives the turn — the
   turn is the value that reply moves, never the reply itself.
6. **`turn` names the value that flipped, in other words than the event, written as `before → after`.**
   "doesn't know → knows", "unease → relief", "alone → three", "doubt → conviction". One subject's value on one axis — read
   the poles as X → not-X; "hidden night → completed night" is two axes, a speaker change ("Choe Man-ri's doubt,
   Sejong's will") is not a flip, and the first pole of a scene that repeats its event ("warning → ignored"
   under "the robot tries to stop him") is the event again. A prose turn ("doubt turns into conviction", "refuses to
   back down") cannot be checked pole by pole, so the checker asks for the arrow. The first
   pole lives in the scene's opening shots and the second in its closing shots — a turn found
   the other way round is read backwards. Two poles of the same sign ("relief → delight", "emptiness →
   puzzlement") are a deepening, not a turn, and a number is not a pole ("puzzlement → 10 won"). A scene
   whose charge deepens (`+` → `++`) still names a turn on some axis that flipped inside it
   ("still skeptical → saw it firsthand"); when nothing flipped, the scene is the previous scene's
   shots. On a list every tip honestly runs lack → relief; there the swings differ in size,
   not direction (`-` → `+`, `-` → `++`, `+` → `++`), the biggest relief where the payoff lands — never a `+` open pasted on a scene whose first line says the lack, which is P0-5
   and worse than a metronome. The feel
   lexicon the checker reads is a convenience, not a vocabulary: a feeling it does not know
   (e.g. grief, sorrow) gets no verdict and no warning, so write the story's word, never the lexicon's. A turn that repeats the event with a number filled in, or ends on "is revealed / comes to light",
   has not said what changed. Both poles are said by this scene's own lines, in the words the
   lines use ("just cold soil → soil that holds temperature", not "indifference → awe") — the `feel` column echoes a
   pole, it does not replace it; a pole that flipped in the previous scene is not this scene's
   turn, a turn no line speaks is a turn the viewer never gets, and two feel heads copied into
   the turn are not a turn. A first pole the opening line denies as it names it ("not just a number…")
   was never the open. Write each pole in the inflected form the line actually uses
   (e.g. in Korean, `몰라요 → 알아요`, not `모른다 → 안다` under a line that says `몰라요`) — the checker matches
   characters, not stems. The examples here are shapes, not a word list: "safe → danger" is as good
   as "safe → accident" when the line says "danger". The poles sit in the lines before the out, never
   in the out itself — the out is the bridge, and a pole shoved into it pushes the real line
   ("Whoa!") out of its place. `charge.open` is the value the scene's first
   shot says and feels, never the reverse of the last scene's close written to make a swing;
   On a confrontation the turn is the value the reply changes, not the reply itself ("safe →
   accident", not "can stop him → can't stop him" under "the robot tries to stop him").
   `charge.close` is the value the last shot says and feels — a scene that ends on the harm
   ("your body is dehydrated") has closed on −, whatever the card says. The `out` is the bridge and
   is not read for the close: the close is the last shot's `feel` and the lines before its
   out, so a scene may close on + and still go out on a question.
7. **`out` is spoken.** It is the last sentence of the scene's last shot, written here verbatim,
   the line that forces a "but" or "therefore" into the next scene (scenario-craft §13). Not a
   planning note, not a summary the narration then says differently. Write it first, then
   write the shot that ends on it. The out does not count as the shot's one new thing (rule 10)
   — it is the bridge into the next scene, and a short shot that says only the out is often
   the cleanest way to carry it. On a list the out still calls the next item — a scene that
   opens on "Second," was not called; end the previous scene on the line that makes the next
   number necessary. In the CTA scene the answer and the hand-back are two shots — the answer
   shot is a `drip`, the hand-back shot is the `beat:"cta"` shot, it carries `share`, and a shot
   may sit between them; when `share` and the last out are different sentences, the share is
   said by the shot that carries it and the out by the last. The last scene's `out` is the
   hand-back to the cover — the line the episode ends on (scenario-craft §5, §7); it may echo
   the cover, and that spoken echo is exempt from rule 10's repeat, while the hand-back shot's
   `info` still names what this shot adds (the changed meaning), not the cover's. A callback —
   a character repeating an earlier shot's info so that the repetition is itself the event
   ("I told you it was cleaning mode") — is a line of the scene whose event or turn it carries, not
   a repeat. On a story-v1 board `COMPREHENSION.takeaway` is a line a shot says, as a rule
   in the last scene; on a story-v2 board the thesis need not be spoken — a silent action can
   deliver the close (§Character performance).
8. **`question` is the one the sequence's later scenes pay, and a shot asks it out loud.** A
   question only the structure holds is not open — the viewer never hears it. Out loud means a
   line is a question ("why…?", "how much difference does it make?") — not the statement paraphrased;
   it need not be the question verbatim, and reciting it word for word in the cover is not
   better than raising it. A question that asks two things ("Why did he build it in secret while ruining his eyes?")
   is two questions, and the sequence pays one — the other half is another sequence's question
   or a shot's info. The line that opens the question sits in a scene before the payoff; a
   question the last shot throws to the viewer ("Does your office have a button like this?") is
   `shot.share`, not the sequence question. When an episode has one sequence, its question is the
   episode's — `COMPREHENSION.question` in the same words or nearly. With several the episode's
   question belongs to the sequence whose scene completes its answer, in the same words; the
   sequences before it hold branch questions (`COMPREHENSION.branches`), and the cover asks the
   episode's question out loud even though its payoff is sequences away. A question the first
   scene answers on arrival is the cover's hook, not the sequence's.
   `payoff` is the scene where the answer completes — on a list, the scene of the last item;
   on a story, the scene where the flip lands, even when the historical date comes later. When
   those two readings point at different scenes, `payoff` is the scene where the sentence of
   `COMPREHENSION.answer` completes, and the scenes after it are aftermath. A short with one
   sequence usually shares its question with `COMPREHENSION.question` and pays it in the scene
   before the CTA or in the CTA's own scene.
9. **Scenes and shots follow events.** A scene may be one shot or many. Merge adjacent shots
   that repeat the same setup and carry one continuous action or exchange. Split for a
   consequential reaction, hidden evidence, viewpoint change, spatial clarity or a supported
   adapter limit. A close-up is one useful reason, not the only reason. Never pad a scene
   with a wide/close pair or divide dialogue merely to distribute speakers.

10. **A shot carries a readable performance.** One frame may convey several facts,
    lines, decisions or reactions. `shot.info` summarizes the intended contribution;
    it does not allocate shots. Shared wording, a question followed by an answer, or
    a change of speech purpose alone does not require a cut. A repeated description
    may accompany a meaningful reaction or return to the same view. Compare the whole
    scene and actual framing using [shot boundaries](shot-boundaries.md), including
    silence, offscreen events, physical timing and the selected adapter's capacity.
    On an
    explanation screen `size` is the framing of the drawn subject (`ls` the whole mechanism,
    `cu` the detail, `insert` a bare chart) and `shot.space` is skipped; every generated or
    filmed picture shot writes `shot.space`. The values a chart will draw live in
    `visual.slide.data` (§Slide scenes); `shot.info` is the one thing the line says. Outside
    `full_video`, a measured value the viewer must read is `infoType:"statistic"` on an HTML
    screen rather than a generated clip (§fields common to every shot, `infoType`).
    `render.purpose:"share"` is a composition chart and has nothing to do with `shot.share`.
    `space.line` — any scene with two people, or a person and what they look at or handle, in
    frame together across two or more shots, writes it on the first shot that has them and
    keeps it; a single insert is exempt, and a shot facing the camera is not a gaze.

| Field | Why it exists |
|---|---|
| `sequence.title` | The heading of this stretch, not the episode title — every scene it binds has to sit under it; a title that names the first scene's place and time ("What Sejong did in his study every night") does not cover the court and the courtyard |
| `sequence.purpose` | Frank Daniel's sequence approach: a sequence is a mini-movie with its own tension and resolution. One purpose binds its scenes, written as the tension it carries ("turns the three into one team"), not as a delivery ("shows … in order"), with one main verb ("overcomes opposition and publishes it" is two — overcoming is a scene); when the purpose changes the sequence does. A sequence has two or more scenes — a single scene is a scene of its neighbour's sequence. Count one sequence per question, whatever the format. A chapter is a label for the time bar and is not a sequence; sequences and chapters need not coincide |
| `sequence.question` · `payoff` | The curiosity ledger (scenario-craft §5) at sequence size — the question the stretch holds open and the later scene that completes its answer (rule 8) |
| `scene.place` · `time` | The slugline. Breaks only on rule 1's three reasons; a slide, a diagram, a chart or a new subject is not a new place (rule 2), a repeated action is one scene and `time` may be a span (rule 3) |
| `scene.event` | One subject, one verb, on screen (rule 5). Two events in one place and time are two scenes only when the value turned between them (rule 4) |
| `scene.charge` · `turn` | McKee: a scene whose value is the same at both ends is a nonevent (scenario-craft §2). `open` is `+` or `-`; `close` may flip (`-` → `+`), swing big (`-` → `++`), or deepen into the same pole (`+` → `++`, `-` → `--`). Equal values warn; every scene turning the same way is a metronome. `turn` names the value that flipped (rule 6) |
| `scene.out` | The spoken cut line (rule 7) — the last sentence of the scene's last shot, verbatim; on the last scene, the hand-back to the cover |

What the rules block (`structure-contract.js`): a shot whose `scene` the structure does not
define, a scene in no sequence or in two, a stale `sceneSlug` or `sequence` label, a scene
whose shots are split by another scene (a return later is a new number), shots that play the
scenes in a different order than the sequences list them, a charge value outside `+ - ++ --`. What they warn,
by rule: (1) a `place` that names a picture or is an umbrella, two scenes back to back on one
slugline whose events or turns do not differ, a studio `place` beside real places; (2) an
explanation screen whose info shares nothing with its scene's event, turn or lines; (3) a span
spoken under a one-moment `time`, a span `time` no shot draws, a time-only cut whose first
layout shows no time; (4) a feel that flips twice inside a scene of three or more shots, a
whole episode in one scene; (5) an `event` that says what the viewer learns, chains two
actions, or is drawn by no shot; (6) a `turn` with no →, a turn that repeats the event or ends
on an awareness verb, a pole no line or feel carries, a pole carried only by the wrong half of
the scene, an `open` against the first shot's feel, a `close` against the last shot's feel or
its lines before the out, the nonevent, a metronome (every scene on one swing, or two thirds
of four or more); (7) an `out` the last shot does not say, does not end on, or does not match
word for word, a last scene with no `out`, a scene that opens on a list number, a takeaway no
shot says, a cta `share` its shot does not say, an info that repeats its scene's out; (8) a
question with no payoff, a question no line asks or no line asks as a question, a question
first heard in the payoff scene, a question that asks two things or is not the episode's, a
`payoff` on the sequence's first scene, a payoff scene whose lines do not say the answer, a
purpose that summarises, repeats the question or chains two actions; (9) a one-scene sequence,
a one-shot scene, a scene whose picture shots have no wide or no close, a scene with one
picture shot beside explanation screens, three close-ups in one scene, five or more scenes in
a short, fewer than eight on a long-form; (10) a repeated or near-repeated `shot.info` anywhere
on the board, an info an earlier shot already said out loud, a line that says again an earlier
info, an info that shares nothing with its own lines and is not staged (legacy `"연출 —"` prefix), an info that
ends on a delivery verb, a question and a statement in one shot, a measured value on a
generated_video shot, a `space.line` that changes inside a scene, a scene with a gaze or two
peopled picture shots and no `space.line`, and three shots in a row on one `feel`. A board
with no `STRUCTURE` warns only, so older episodes still build.

## Clichés — `window.CLICHES`

The record `story_cliche` writes (user directive 2026-11-18, [cliché use](cliche-use.md)). The
review page reads it; no checker, renderer or assembler does. `story_cliche` is its only
writer: a `storyboard_apply` `globals` patch that changes it is refused (`cliche_record`).

```js
window.CLICHES = {
  version: 1,
  // none: "one quiet exchange carries the episode; a device would crowd it",   // instead of uses, when the episode uses none
  uses: [
    { id: 45,                      // catalogue number (`cliches.js show 45`); absent for a cliché outside the catalogue
      name: "Cash-envelope / water-splashing mother",   // in the story language
      layer: "scene", need: "obstacle",
      scenes: [3],                 // STRUCTURE scene numbers it sits on; absent until they are written
      shift: "The mother is the one handed the envelope",  // the one thing this episode changes; absent when it is played as it is
      basis: "default" },          // why it is in the story: "default" (the episode's type) or "user" (the user's pick)
    { id: 228, name: "Tsundere / gap-moe male lead", layer: "character", need: "closeness", character: "jun", basis: "default" },
    { id: 9, name: "Fake dating / contract marriage", layer: "device", need: "bind", offered: true }   // recommended, not in the story yet
  ]
};
```

- `uses: []` with no `none` is an open decision. A new episode board whose type applies clichés
  starts that way, and every board write reports it as undecided until one is recorded.
- `offered: true` marks a recommendation that is not in the story. On a type that only
  recommends, an applied use carries `basis: "user"`.
- `caution` (`"coercion"` or `"violence"`) and `quote: true` are copied from the catalogue
  entry so the review page can mark them.
- A scene number that no longer exists is named by `story_cliche` and by the board digest, and
  marked on the review page.
- `PRODUCTION.clicheUse` (`"on"` or `"off"`) is the channel's saved choice as the board's
  episode snapshot took it. A `storyboard_apply` patch of `PRODUCTION` keeps it
  (`cliche_choice_kept`).
- An applied use without `basis: "user"` on a type that only recommends is reported as
  `cliche_unpicked`. The tool never writes one, so it comes from a hand edit or from a type
  changed after recording.

## Playback order — format picks the skeleton

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md
> (a silent action can open, pay off or close; beat count and fixed headings are suggestions).
> The `beat` and `arc` enums at the end of this section are runtime identifiers on every board.

**`window.FORMAT` picks the skeleton.** Short-form and long-form do not share a beat list.

### Short-form (`shorts-9x16`, the default) — hook → drip (1–n) → cta

A story-v1 short is three acts. `arc` is ignored on a short; `hooking` · `result` · `body` ·
`turn` there are long-form beats, and `check-scenes.js` reports them as warnings.

| `beat` | Name | What it does | Where |
|---|---|---|---|
| `hook` | cover | Gives a reason to stay in the first 3 seconds — a gap the viewer feels, or the result stated outright. All four `hookType` values and all six `hookForm` values are open on a short; a `spoiler` cover **may** speak `COMPREHENSION.answer`, a cover on the other three does not. Inside the first second the topic word or the figure is legible and the movement has started (no subtitles in the delivered video). No logo, no intro sting, no greeting | `type:"cover"` — it's the cover even unwritten |
| `drip` | curiosity stage | **1–n shots, n ≥ 1.** Under a gap cover each shot except the last pays one piece of the answer and opens the next gap in the same breath (scenario-craft §5), and the last drip is the first place the answer is complete. Under a `spoiler` cover the answer is already out, so the drips carry the evidence, the how and the consequence that make it hold up, each one still opening the next question. Typically 2–5 on a story-v1 board | usually `type:"points"` |
| `cta` | close | The last **narrated** shot delivers the closing meaning. A forwardable thing in `shot.share` — the sentence, figure or verdict a viewer would pass on as-is — and a relevant ask after the answer are both optional (CTA checks are removed, 2026-10-16). Subscribe/like is banned, and asking to be shared is an ask rather than a trigger. Write the last sentence and the last frame together — where the story loops, the closing line hands back to the cover's first line. A shared outro asset is not this beat, and on a channel with `shortform_outro: off` this shot's last frame is the file's last frame | last narrated shot — write `beat:"cta"` |

The four drop-off jobs map onto those three beats:

| Job | Short-form beat | What it has to do | What kills it |
|---|---|---|---|
| **stop** | `hook` | 0–3 s: big title, a strong first frame, movement already in it — the cover takes its scene’s medium (§cover), a gap the viewer can feel or a result worth staying for. Inside the first second the title and the figure are legible on the authored screen (the delivered video has no subtitles) | a first frame the thumb slides past; nothing legible in the first second |
| **hold** | `drip` (every shot except the last drip) | pay one piece, open the next — the viewer is never done wondering. Choose each scene’s medium by purpose — a still under its camera move, an HTML motion slide, or generated video where the movement is the content, inside the channel's generated-video ceiling | a drip that only explains; under a gap cover, dumping the whole answer on drip 1; a still that stands frozen |
| **satisfy** | last `drip` | `COMPREHENSION.answer` is complete by here — under a gap cover this is the first place it lands, under a `spoiler` cover it is where the stated result has been made to hold up | a hook the drips can't keep; ending on explanation with no complete answer |
| **close** | `cta` | after the answer, an earned closing line, one forwardable thing named in `shot.share`, and an optional relevant ask — the last sentence and the last frame designed together | an unpaid promise replaced with a poll or teaser; a close nobody would screenshot or quote; ending on the shared outro alone (which an outro-off channel cannot do at all) |

Why this order: half or more of the viewers who leave a Short leave inside the first 3 seconds,
completion is the first distribution signal under 60 s, and a curiosity loop — a question thrown,
the answer delayed and paid in stages — is the strongest hold short-form has (user-relayed,
2026-08-23 — field-practice grade; own-channel retention, n=4, 2026-08-26 — the body that paid
in installments held flat, the body that explained something already accepted slid from the
third second). The first-seconds figure is relayed field practice whose source could not be
traced (2026-11-11 survey). Do not cite Zeigarnik as the reason: a 2025 meta-analysis did not
confirm better memory for unfinished tasks, though it did confirm the urge to resume an
interrupted one. See [story interest](story-interest.md) §9 for the grades.

The channel brief that asked for a first-second layer (owner, 2026-09-07) reports viewers
leaving inside the first second — field-practice grade, and unmeasured on our channel. Our own
n=4 has winner and loser **both** clearing the first 3 seconds, so read the first second as a
floor (nothing dead in frame 0), not as the retention lever. The lever is still the drips.

### Long-form (`youtube-long-16x9`) — one skeleton, two arcs (`arc`)

Long-form still walks stop · hold · satisfy · act. The cover shot says which path with `arc`.
A `drip` beat on long-form is read as `body`.

- **`answer-first`** (the default — a file with no `arc` is read as this) — **cover → hooking →
  result → body → cta**. The cover shows the result at a glance, hooking hooks why it's needed,
  the result unfolds it properly, and the body unspools only after **the finished thing has been
  shown ahead of the method**. Method before result means listening to an explanation without
  knowing the destination. Builds, tutorials, before/after comparisons, most informational pieces.
- **`story`** — **cover → hooking → body → turn → result → cta**. The cover opens a loop on the
  moment something went wrong or strange and **does not say how it ended**; hooking is the
  setup — who, when, what they were trying to do (the original goal has to be clear, or the
  reversal has nothing to land on); the body builds the conflict — why it was judged useless,
  why it nearly got buried; the turn is the moment someone or something saw it differently, the
  highest tension in the episode; the result is the payoff, **the first place the answer
  appears**, wide enough to see what it became; the cta is the afterglow — a frame that connects
  back to the cover, one question or the next episode. Material that is an unfinished sentence
  on its own ("he tried to make a super-glue and failed completely") is story material — the
  loop is already in it, and a payoff shown early closes the loop and takes away the reason to
  watch. As proportions of the main body: the setup stays under a fifth, the turn lands around
  the two-thirds mark, the payoff takes the last quarter before the cta.

Why the story arc is its own order: a piece with a clear narrative structure completes 2–3×
more often than a non-narrative one. Grade: practitioner blogs —
[GhostShorts](https://ghostshorts.com/blog/how-to-make-storytelling-videos-that-keep-viewers-hooked-2026)
(the 2–3× figure and hook → build → tension → payoff) and
[House Sparrow Films](https://housesparrowfilms.com/blogs/how-to-hook-viewers-in-the-first-3-seconds-tips-for-reels-and-shorts)
(curiosity loops); no method published (user-relayed, 2026-08-23).

| `beat` | Name | What it does | Where |
|---|---|---|---|
| `hook` | cover | answer-first: puts the finished thing in the first frame. story: the moment it went wrong, close, the ending withheld. Either way the first line gives a reason to stay | `type:"cover"` — it's the cover even unwritten |
| `hooking` | hooking / setup | answer-first: problem, harm, loss, resolve — why that result is needed; catches what the cover threw (the chosen opening strategy) and doesn't unpack the answer. story: the setup — era, person, the original goal — the ending still withheld | **right after the cover** (§hooking) |
| `result` | result / payoff | answer-first: shows the finished thing properly — scrolling, demo, before/after. story: the payoff — what it became, the loop closed, shown wide enough to see the whole thing | answer-first: **right after hooking, before the body**. story: **after the turn, before the cta** |
| `body` | body / build | answer-first: the method, evidence, and steps that made that result. story: the build — the conflict, the rejection, the reason it almost got lost, tension rising | answer-first: after the result has been seen. story: after the setup |
| `turn` | turning point | **story only** — the moment someone or something saw it differently; the peak of tension, the last beat before the answer. A double hit: the situation flips and the plant re-reads in the same shot, the outcome itself still withheld (scenario-craft §9) | right before the result |
| `cta` | next / afterglow | answer-first: what gets finished in the next episode. story: a frame that loops back to the cover — one question or the next episode | At the very end. `type:"outro"` lands here even unwritten |

**What each long-form beat does to the drop-off curve — stop · hold · satisfy · act.**

| Job | answer-first | story | What it has to do | What kills it |
|---|---|---|---|---|
| **stop** | `hook` | `hook` | 0–3 s: big title, a strong first frame, movement already in it — no logo, no intro sting, no greeting. answer-first already puts the result in the first second; story: the moment of failure, close, no hint of how it ended, and the short-form first-second floor does not apply to it | a first frame the thumb slides past; a story cover that names the ending |
| **hold** | `hooking` | `hooking` · `body` · `turn` | keep the promise visible and the answer withheld — through the first 60 s, story through the turn (setup lean, tension climbing setup → build → peak), something changing on screen every 2–4 s | unpacking the answer; drifting from what the cover threw; a setup that dawdles |
| **satisfy** | `result` · `body` | `result` | pay the promise the cover made — answer-first: the result, then how; story: the payoff, the first time the answer is on screen | a hook the body can't keep |
| **act** | `cta` | `cta` | after the answer, open one loop outward — a judgment call the comments will argue over, a rewatch pointer, a share-worthy single fact (`shot.share` names it), plus the next concrete thing; story: the frame that loops back to the cover (scenario-craft §5 loop ending) plus a callback and the closing question (scenario-craft §12) | a vague subscribe ask; the same judgment question verbatim every episode |

And in between, **every visual change resets attention for a few more seconds** — high-performing
Shorts change something on screen every 2–4 s (user-relayed, 2026-08-23 — field-practice grade,
unsourced). One narration sentence = one reveal gives that
cadence on its own (§narration segments); a stretch longer than ~4 s with nothing changing is a
stretch to cut or to give a caption swap, an image change or a move.

**Underneath the beats run ten craft rules** — the source of truth is
[`scenario-craft.md`](scenario-craft.md). The two that bind every episode: adjacent scenes
join with a "but" or a "therefore", never an "and then" (the connective test — an
"and-then" seam is scene-mode P0-2 material), and every scene turns a charge — what's at
stake reads differently at the scene's close than at its open, with `shot.feel` as the
place the turn shows (a scene that turns nothing is scene-mode P0-1 material). The other
five are per-technique: the story `turn` is planted in advance and fair-play
(misdirection, never deception), fear runs on suspense plus a doable answer, every
curiosity loop opened names the scene that pays it, comedy breaks a pattern with the
break landing last, and the peak and the end get designed as the two moments the episode
is judged by (scenario-craft §7). Three more bind the story arc: the body holds before it
bursts — a rising series of holds, the release an action rather than the emotion (§8); the
`turn` is a double hit — the situation flips and the plant re-reads in the same shot, the
outcome itself still kept for the result (§9); and the premise is shown working once (claim ·
act · result) rather than explained (§10). On every arc the payoff shot copies its plant's
frame (§3) and the signature line lands once (§7).

On a short the cover either opens a gap or states the result. When it opens a gap, the last
drip is the first place the answer is complete; when it states the result, the drips make that
result hold up. Either way, don't unfold the answer a second time in the CTA. On long-form
answer-first the cover's first frame and the result scene point at the same artifact — the
cover is the glance; the result unfolds it so the built parts show. On a story arc they are
different on purpose — the cover is the moment, the result is what it became — and it is the
cta's frame that points back at the cover.

Left unwritten, the renderer reads it this way. `type:"cover"` → hook, `type:"outro"` → cta
(long-form only — on a short the last narrated shot is the close), and legacy Korean `sequence` prefixes: `풀기`·
`호기심`·`단계` → drip, `결과` → result, `기획`·`방법`·`내용` → body, `문제`·`후킹` → hooking,
`전환`·`반전` → turn. `check-scenes.js` and `storyboard.html` report a short that is missing
drip or a `beat:"cta"` close, that opens on hooking/result/body/turn, or that dumps
`COMPREHENSION.answer` on a cover riding **neither** `hookType:"spoiler"` **nor**
`hookForm:"payoff"` — warnings for the author, not a block, and a close without `shot.share` or
a spoken ask is accepted (CTA checks are removed, 2026-10-16). `spoiler` and `payoff`
are legal on a short — either one puts the result at 0 s, so either one excuses the dump. On
long-form the arc reads are the same kind of warning: first shot isn't the cover, no hooking or
the shot after the cover isn't hooking; on answer-first, body before result; on a story arc,
result before body or before the turn. The promise ledger (`SB_DOC.craft`, storyboard
SKILL §6) is read in the same strip — a loop with no payer, a cover promise paid off the
last drip (short) or the result (long-form), a plant paid in a different frame than it was
planted in.

```js
arc: "answer-first"               // long-form cover only — answer-first (default) | story. Ignored on a short
beat: "drip"                      // short: hook | drip | cta. long-form: hook | hooking | result | body | turn (story only) | cta
sequence: "Drip 1"                 // sequence head. Used with beat, the document groups them into one block
```

## Production mode — `window.PRODUCTION`

Use [production-mode.md](production-mode.md) for the machine fields and the six render ratios
(`full_video` · `video_80` · `video_50` · `video_30` · `video_lt10` · `no_video`). A new board
inherits `mode` from the project snapshot in `.social-flow/models.json` and writes
`renderRatioVersion: 1` beside it; the saved ratio is a standing preference and is not asked
again (2026-10-16). The ratio is a planning target and the cost ceiling: the band's
upper bound and the episode budget are enforced, the lower bound is not — fewer generated cuts
than the target is reported, never padded with unneeded video and never an error (owner
decision 2026-10-18). Other new cuts use purpose-routed HTML/still-camera scenes. `hook_only`,
`stills_only` and `hybrid` are legacy ids that only a resumed board carries; a channel whose
`generated_video_max` is 0 keeps writing the derived `stills_only` (production-mode.md
§stills_only). `full_video` uses every new scene as `visual.video` and the selected episode
style, including physical explanations; this replaces only the hybrid renderer and
generated-count restrictions below. `MOTION_POLICY` remains the channel snapshot. Actual
approval binds the quote fingerprint; changing inputs requires a new quote.
`check-production.js` blocks missing/stale approval and over-budget calls.
`imageProvider` (`host` | `api`) and `videoProvider` (`host` | `astra` | `api`) record the saved
model selection; an absent field reads as `api` (production-mode.md).

`shot.videoDesign` in full_video carries `look`, `worldId`, `motion`, `before`, `action`,
`continuity` and `reject`, plus `after` as the final state; on a `subject_action` shot the last
motion beat is that state, so `after` is optional there and must repeat it exactly when
written. The camera is the four `visual.camera` slots (§camera),
never a `videoDesign.camera` sentence, and `spatial-prompts.js` assembles the motion prompt
from them through the same recipe and prompt gate as every other clip. Keep real
infoType/purpose, data evidence and narration. The source PNG, stored motion prompt and
optional `visual.frames.end` drive the same spatial action. Runtime output path is
`visual.video.clip`. Use the resolution `PRODUCTION.videoModel` records (720p on the 2.0
fast/mini grades, 1080p otherwise) and audio false; nothing overlays the video, subtitles
included. The selected style replaces the generic photo rule. A verified recording or shared
outro retains its source. Full-video quality evidence is in `.work/video-review.json`, tied to
the actual source and clip hashes, checked before the build.

ASTRA frame-based cuts record `visual.video.numFrames` and `frameRate`. Their previz `seconds` equals `numFrames / frameRate` exactly (185 / 24 is 7.708333 seconds), and its `fps` matches `frameRate`. Do not round the stored duration to a whole second. Other vendor routes keep their whole-second contract.

### Full-video sentence group sources

Keep the card and its narration array intact. A `full_video` generated card may replace
its single `visual.video.clip` assembly source with `visual.video.groupPlan`:

```js
groupPlan: {
  fps: 30,                // output frames per second, not the source's 24fps
  bodyFrames: 478,        // output body frames; excludes the outgoing live handle
  groups: [
    { segment: 0, startFrame: 0, clip: 'video/s01_g1.mp4', sha256: 'actual 64 hex digest', in: 0 },
    { segment: 1, startFrame: 177, clip: 'video/s01_g2.mp4', sha256: 'actual 64 hex digest', in: 0 },
    { segment: 2, startFrame: 294, clip: 'video/s01_g3.mp4', sha256: 'actual 64 hex digest', in: 1.5 }
  ]
}
```

`segment` is a zero-based narration index. There is exactly one group per sentence in
the same order, starting at output frame zero, with strictly increasing `startFrame`
values below `bodyFrames`. Those boundaries are explicit visual cuts; the existing audio
and subtitle clocks are unchanged. Choose them from the current measured sentence clock.
`in` is source seconds. It rounds forward to the first source frame at or after that time;
for 24fps, 1.5 stays 1.5 and 1.501 becomes 37/24. Sources must have a measurable constant
frame rate. Conversion to the declared output fps preserves playback speed.

Every group ends at the next boundary. The last group covers the remaining body plus
the existing outgoing handle from the next card's compiled transition, rounded upward
to output frames. Do not put that handle in `bodyFrames` or add it twice. Card `edit.in`
must be zero; each group owns its source trim. Internal joins are direct cuts. Card-level
cut/jcut/dip edits still use the common edit plan, including explicit `edit.pre:0` when
the audio clock must stay unchanged. A slide, sync recording, imported reuse, b-roll or
outro cannot use this contract.

The common builder requires the audio-derived body frame count and output fps to match
the declaration exactly. It rejects stale SHA, source/order mismatches, invalid boundaries,
insufficient source after rounded trim, and missing outgoing frames. These input errors
cannot be approved through HITL. No padding, looping or speed change repairs a mismatch.
The normal single-clip source remains supported when `groupPlan` is absent.

### Episode visual style selection

Before authoring, follow [visual-style.md](visual-style.md). Both production modes store
`PRODUCTION.style.preset`: one of `cinematic-miniature`, `photoreal`, `webtoon`, `claymation`,
`paper-cutout`, `ink-wash`, `toon-3d` or `arcade-2d` (`production-mode.js` `STYLES`), with the actual
`selection: { kind: "user" | "standing", reference: "actual choice or plan" }`.
The `spatial-explainer` preset is accepted for existing boards only. New episodes inherit the
preset from the project snapshot (`.social-flow/models.json`, `selection.kind:"standing"`) and
ask only when no saved or explicit episode choice exists (2026-10-16).
`production-mode.js` reports a board without `style.preset` and its `selection`, the story pass
(`--draft`) included; the six detail fields (`reference`, `world`, `materials`, `palette`,
`lighting`, `camera`) are needed once the board holds a generated cut, because
`spatial-prompts.js` assembles every source and motion prompt from them.

A single shot leaves the episode preset only through `shot.style` — `{ preset, reason,
selection: { kind: "user", reference }, materials?, palette?, lighting? }` — with the user's
explicit choice recorded in `selection` (visual-style.md §Per-shot style); an automatic run
keeps the episode preset rather than inventing an override. Its `videoDesign.look` then
follows the shot's preset. Every generated still's `visual.bgPrompt` carries the treatment
sentence of the preset the shot carries; `check-scenes.js` reports one that does not
(`[style-missing]`) and an override without the user's record (`[shot-style]`, advice).
Use `videoDesign.look: "realistic"` for photoreal, `"webtoon"` for webtoon, `"clay"`, `"papercut"`,
`"inkwash"`, `"toon3d"` and `"arcade"` for the five prompt-only presets; only cinematic-miniature attaches
the miniature pack. Source, end-frame and motion prompts carry the selected treatment.

### Bundled full-video style references

`PRODUCTION.style.referencePack` uses `tactile-miniature-v1` only for cinematic-miniature
generated scenes. `visual.styleRole` selects `environment`, `character`, `interaction`,
`transport`, or `reported_story`. These roles select appearance references, not story subjects.
`spatial-prompts.js` returns `styleBinding`; save that object as `visual.stylePack`. It contains
the pack ID/version, content digest and plugin-relative reference paths, all covered by the
production plan signature. Do not store resolved machine-specific image paths in scenes.js.
`look:"archive"` bypasses generated style references and preserves authentic source material.

### Episode cast and per-cut treatment

`PRODUCTION.cast` stores episode-specific character identity once:

```js
cast: {
  yi: {
    name: 'Yi Sun-sin',
    sheet: 'A lean Joseon officer in his early thirties with a short dark beard, dark brown lamellar armor, red cotton sleeves and black leather boots.',
    image: 'images/cast-yi.png' // optional, relative to scenes.js
  }
}
```

Write each `sheet` as one positive English appearance paragraph. Keep face, build, costume and
personal props here. `check-scenes.js` rejects those details when they are copied into
`videoDesign.before/action/after/continuity` or `shot.space.layout/facing`. A cast id matching
the channel cast uses this episode entry first, and the optional episode image goes into
`spatial-prompts.js`'s source references. `shot_image` reads neither field: it sends the panels
`panels.json` registers, and a story-first board takes its cast from `storyboard/cast.json`
(`video-model-selection.md` §The character panels).

Every generated still or video cut that has `visual.bg` declares `shot.cutType` after the
episode opts in through `PRODUCTION.cast` or any cut type:

| Value | Picture treatment | Cast behavior |
|---|---|---|
| `action` | the contact or movement at the authored shot size; a hand action may be an insert | reference only characters visible in this shot |
| `reaction` | the response at the authored shot size, from a hand tightening to a face or group | reference only characters visible in this shot |
| `insert` | hands, feet, props or their relationship at the authored framing and depth | `visual.character` may be null for props only; reference a visible hand/foot owner when needed; face stays outside frame |
| `document` | written record as a physical object | cast omitted |
| `map` | overhead terrain, route and landmarks | cast omitted |
| `scenery` | wide place, light or transition view | cast omitted |

Narration speakers and people mentioned in dialogue do not imply an on-screen character.
A pure object insert may use `visual.character: null` even when the episode has cast.
A visible hand or foot may reference its owner for partial identity without adding their face.

The preset stays constant while `cutType` describes subject treatment and dramatic function.
`shot.size`, visible subjects and `shot.space` own the crop; action/reaction never overrides
that composition. `style.worlds[videoDesign.worldId]` optionally selects a set-specific world sentence;
the required `style.world` is the fallback.

### Shot image inputs

New generated shots declare `visual.frames` and `visual.references` (an empty array
means no extra conditioning). Keep the number of images tied to visible requirements,
not the model's maximum slot count. MSR (`astra_genai_msr`, `frames.mode:"reference"`) defaults to
[one sheet per character](../../_shared/video-routing.md#shot-character-references) with
`use:"video"` or `"both"`, and the shot's start image rides in the background slot while
the plain place picture stays `use:"image"` (user directive 2026-10-31;
[GenAI MSR](../../_shared/astra-genai.md#msr-and-v2-video)). `shot_image` writes these
references, `frames.start` and `bg`. An MSR
reference's `purpose` becomes its `Image N:` description in the prompt, so write what the
image shows (who, clothing, materials) rather than an instruction, and leave out framing
words such as close-up: MSR turns them into shots.

```js
visual: {
  bg: 'images/s1-start.png', // compatibility with still renderers; same file as frames.start
  frames: {
    mode: 'first_last', // first | first_last | reference
    start: 'images/s1-start.png',
    end: 'images/s1-end.png',
    reason: 'Control the handoff and its final resting position.',
    endState: 'The cup rests on the table; both hands have released it.'
  },
  references: [
    { id: 'hero-costume', path: '../../../assets/characters/hero/front.png',
      role: 'character', use: 'image', purpose: 'Preserve the blue collar in both frame images.' },
    { id: 'cup-shape', path: 'assets/cup.png', role: 'prop', use: 'image',
      purpose: 'Keep the handle and ceramic pattern through the handoff.' }
  ]
}
```

`frames.start` is explicit; legacy `visual.bg`, `src` and `imagePair.start` remain
fallbacks. If both `frames.start` and `bg` exist they must agree. `first_last` needs
distinct start/end paths before production. Draft paths may be pending. Existing
boards without these fields retain their legacy behavior.

`references[]` entries have a unique `id` (reserved: start, end, keyframe-*), local
`path` relative to scenes.js, `role` (character, prop, background, style, composition,
continuity), `use` (image, video, both) and concrete `purpose`. Image use feeds the
opening and ending still prompt arguments; video use feeds the actual video adapter.
The array order is the submitted image order. Do not duplicate the legacy
`referenceImagePaths`; if supplied it must exactly match video/both paths.

`mode:reference` deliberately selects appearance conditioning without pinned temporal
frames. Use video/both references, including the opening picture as a named reference
when its appearance matters. A picture used as a reference is not a locked first
frame. Installed first/last adapters do not accept additional video references in the
same request: keep those assets as image-only inputs to frame production, or explicitly
replan as reference mode. Never silently remove an endpoint or convert its meaning.
The selected adapter schema enforces its actual image counts and model restrictions.

The review page shows start/end, intermediate images, all references, their roles and
intended uses. These labels describe the plan, not proof of submission or visual quality.
`video_plan` compiles supported adapter inputs and returns `imageBindings` with paths,
roles, use, dimensions, byte count, MIME type, hashes and `submitted` (planned adapter
inclusion). Host plans return an unverified mapping handoff and `submitted:false`;
the caller must verify the real host schema and preserve every intended input.

Changed images or image plans invalidate saved video plans before provider dispatch, and
a new plan needs the user's approval again (`video_approve`) unless they approved every shot.

### ASTRA intermediate contact frames

For an ASTRA silent or offscreen-voice shot whose contact order needs an authored
intermediate image, keep `visual.frames.mode:"first_last"`, `visual.bg` and
`visual.frames.end`. Add `visual.frames.keyframes` with 1–6 entries:

```js
keyframes: [
  { atSeconds: 1.0, image: 'images/tray-contact.png',
    state: 'Tray base rests on the desk; both hands still grip.', strength: 1 },
  { atSeconds: 1.5, image: 'images/tray-release.png',
    state: 'The supported tray stays fixed as both hands release.', strength: 1 }
]
```

`atSeconds` is a source-clip time, strictly inside the planned shot duration.
The preparation helper rounds it to the nearest frame at the chosen frame rate;
indices must remain distinct, increasing and inside the opening/ending indices.
`image` is a local path relative to the board. Optional `strength` is 0–1;
`state` records the authored state in provenance. Keep timed performance consistent
with every image. This explicitly selects `astra_keyframe_video`: opening at frame
zero, intermediate images at authored indices and ending at the final optimized
request frame, with no more than eight images total. Preparation returns image
hashes, actual indices and a fresh quote; image constraints do not prove physical
contact or usable output. Inspect the continuous result.

The normal first/last adapter remains unchanged when `keyframes` is absent.
Audio-conditioned shots reject intermediate frames because `audio2video` cannot
accept them. The standard board preview displays intermediate images and their time/state alongside
opening/ending images. Inspect them and the continuous result; display is not certification.

## Fields common to every shot

Declare the production route once in `STRUCTURE.scenes[].render` using [render-routing.md](render-routing.md).
The supported modes (`render-routing.js` `PURPOSES`) are `still_camera`, `character_html`,
`object_html`, `data_graph`, `motion_html` (a seekable abstract motion scene, §Motion graphic
plan), `generated_video`, the limited `editorial_html` quote/verdict route, and `stock_video` (a
free stock or archive clip with its `visual.license` record, §stock material). `editorial_html`
is a route for text-led quotes and verdicts; `visual.slide.treatment:"editorial"` is a slide
treatment any HTML route may carry (§Motion diagram treatments).
[visual-direction.md](visual-direction.md) defines repetition and text-duration limits;
[chart-design.md](chart-design.md) defines data, focus beats and the shared chart renderer. Include the viewer purpose and reason when explaining the medium. `infoType` remains
the explanation category, while `render.mode` names the actual production route.

The renderer combines the scene’s `mode`, `purpose` and `reason` with each shot’s execution details. Older scenes without a declared route use the original shot records.

| Field | Required | Description |
|---|---|---|
| `mode` | ✅ | one of the eight routes above |
| `purpose` | ✅ | `motion_explanation` · `portrait` · `atmosphere` · `place` · `detail` · `human_process` · `mechanism` · `physical_state` · `comparison` · `trend` · `share` · `distribution` · `geographic` · `timeline` · `live_action` · `evidence_quote` · `verdict` · `archive` — each has a default route (render-routing.md §Routes; the list is `render-routing.js` `PURPOSES`) |
| `reason` | ✅ where the route is this cut's choice | why this treatment conveys the cut; one generic reason repeated across the episode fails visual-direction. Optional on `generated_video` in a `full_video` episode, where the episode chose the route |
| `camera` | ✅ on `still_camera` | `{effect, target, reason}` — `effect` one of `focus-in` · `rack-focus` · `approach` · `pull` · `pan` · `tilt` · `push` · `reveal` · `parallax`; `focusTo` (and `focusFrom` for rack-focus) as normalized `[x, y, rx, ry]` from the actual image; `pan` and `tilt` travel from `focusFrom` to `focusTo` (both required, and different — a pan is a sentence from A to B, L13; `tilt` is the vertical pan, the scale-by-time move); `layersPlan` and, before production, `layers` for reveal/parallax |
| `action` | ✅ on `character_html` · `object_html` · `generated_video` · `stock_video` | the visible subject change, before and after |
| `actors` | ✅ on `character_html`, forbidden on `object_html` | who performs the action |
| `motionEssential` · `whyNotStill` | ✅ on `generated_video` in hybrid | `true` plus why a still or controlled HTML action is not enough |
| `evidence` | ✅ on `evidence_quote` | `{source, quote}` — the exact quoted line |
| `data` | ✅ on `data_graph` | `{title, source, unit, chart, values[], baseline, total}` per [chart-design.md](chart-design.md) — labelled finite values, baseline 0 on length/area charts, shares summing to `total` |
Existing recordings and the shared outro preserve their source. Camera HTML uses `kind:"camera"`
and `camera-slide-template.html`; its image and effect parameters come from scenes.js.

| Field | Required | Description |
|---|---|---|
| `id` | assigned by `storyboard_apply` | Stable shot identity such as `s0007`. Preserve it; do not change it by hand. Address edits by it — `storyboard_apply` `shotsById` · `insertShots.afterId` · `removeShotIds` — rather than by position, which shifts with every insert |
| `summary` | recommended | One sentence: the story this shot tells. The storyboard's Story tab shows it; without it the tab reads "No story" |
| `type` | ✅ | `cover` \| `points` \| `quote` \| `broll` \| `outro` — the role (`hooking` is also accepted as a type, but write `beat: "hooking"` on a `points`/`quote` shot instead, §hooking) |
| `narration` | ✅ (except `broll`, `outro`) | Segment array `[{tts, sub}, ...]` — one sentence = one segment = one reveal |
| `visual` | ✅ | The visual plan object (below) |
| `duration` | recommended | Target seconds — narration characters / the format's `pacing.rate` (4.5 by default; `check-scenes.js` estimates a missing duration as characters / rate + 0.85), 13s is planning guidance. The builder lays the card at the engine's own pace (measure the selected voice’s actual WAV), so this is an estimate, not the audio length. A generated-video shot takes its length from what the cut is for instead (§cut length) |
| `scene` | recommended | Grammar scene number. Same value for the same place and time. Without it the renderer assumes one scene per entry |
| `sceneSlug` | recommended when `scene` is set | `"place / time"` — e.g. `"salon chair / day"` |
| `sequence` | optional | Sequence name. Only when one episode has two purposes |
| `transitionCue` | optional inside a generated take | English action or sound that cues the incoming shot. Timed shots use `timeline.transition` and `timeline.transitionCue`. |
| `transition` | separately assembled cards | Incoming card edit. The outgoing scene owns cross-scene edits in `exitTransition`. |
| `beat` | optional on long-form, required on a short | short: `hook` \| `drip` \| `cta`. long-form: `hook` \| `hooking` \| `result` \| `body` \| `turn` \| `cta` (`turn` on the story arc only). See §playback order above |
| `arc` | long-form cover only | `answer-first` (default) \| `story` — which playback order a long-form episode walks. Ignored on a short. See §playback order above |
| `shot` | recommended | `{ feel, size, angle, why, info, infoType, share, shareType, space }` — below. `feel` and `infoType` are written **before** `size`·`angle`·`space`·`camera` are chosen (directing-grammar §5) |
| `sound` | optional | `{ cue, drop, sfx, ambience, effects, audioSource }` — what the audience hears under this shot (§music cues · §sound effects). Cards only (`cover`, `points`, `quote`); `broll` and `outro` aren't cards. For model-owned effects and source audio, follow [model-aware effects](../../produce/references/video-sound.md). |

```js
shot: {
  feel: "relief — it really is that short",  // what the audience should FEEL here — written first, the dials follow
  size: "mcu",                             // els · ls · fs · mfs · ms · mcu · cu · choker · ecu · insert — from what `info` shows (§2.1) and what `feel` needs (§5)
                                           // + compositions two · three · ots · pov · back · cutaway · reaction (ws = legacy ls)
  angle: "eye",                            // eye (default) · shoulder · hip · knee · ground · low · worm · high · bird · overhead · dutch · over — against the SUBJECT's eyes (compose horizon roll orthogonally in visual.camera.rollDeg)
  why: "",                                 // optional — one line when size or angle leaves the §2.1/§5 row, or a composition tag needs its distance ("back at ms")
  info: "that the install is one command", // one line on what this shot newly TELLS the audience
  infoType: "other",                       // other · timeline · statistic · principle
  share: "install is one command",         // the one sentence, figure or verdict a viewer forwards as-is
  shareType: "fact",                       // fact · verdict · line · checklist · none
  space: {                                 // the floor plan of the frame (§frame space) — required on a generated still
    frame:  "camera",                      // the only allowed value — left means left of the picture
    layout: "person on the left third, kitchen door on the right",
    facing: "person faces camera-right, three-quarter view",
    line:   "A left, B right",             // 180° lock — two people, or a person and what they look at
    light:  "key from camera-left"         // older boards; on a shot-video board use shot.light
  },
  light: "One bare bulb behind her; her face stays dark." // optional — only when this shot opens in another light than its scene (§shot light)
}
```

- **`info` is what the viewer newly learns; `feel` is what the viewer should feel.** Two
  different lines — scene mode keys coverage on `info`, camera mode keys the technique on
  `feel`. A `feel` that restates `info` ("that it's one command") is unset.
- **`infoType` routes the explanation before a visual is chosen.** Use `timeline` for ordered
  periods or dated events, `statistic` for a measured count·rate·share·comparison, `principle`
  for a cause, mechanism, or state change, and `other` for every remaining beat. Outside
  `full_video`, the first three are full-frame seekable HTML motion diagrams on the studio
  stage, never a generated clip (user directive 2026-09-05, CLAUDE.md §Nothing is drawn over
  video) — they cannot fall back to a still, kinetic type, or a photo with moving annotations.
  A `full_video` board renders them as generated scenes instead (§Production mode; the
  cinematic-miniature branch in docs/directives/production-and-editing.md). What no mode relaxes is the no-marks rule: nothing
  is drawn over a moving picture, in any ratio and any style. When a thing is the subject the
  slide carries a rendered object (`slide.object`); the bar is
  `skills/storyboard/examples/reference-slide.html`. If one shot needs two
  types, split the shot; one authored frame carries one visual argument.
- **`share` is what the viewer would forward.** One sentence, figure or verdict they can pass
  on as-is, written the way `info` is written — the words themselves, not a description of
  them. It is **optional on every shot**, the close included (2026-10-16: CTA checks
  are removed); `check-scenes.js` accepts a short whose closing shot has no `share`. A forwardable thing still makes
  a close travel — write one when the story has it. An ask stays optional too — an ask requests
  behaviour from the viewer, while a forwardable thing is one sentence, figure or verdict they
  can pass on as-is. Asking to be shared is an ask, not a trigger. "Share this with someone" in
  a `share` slot is the engagement bait the subscribe/like ban exists for.
- **`shareType` names its shape** — `fact` (a figure or a checkable claim), `verdict` (a
  judgment worth arguing with), `line` (a quotable sentence), `checklist` (a short list someone
  screenshots), `none` (this shot has nothing to forward). Optional, the way `infoType` is a
  vocabulary beside `info`.
- **Size serves readable information.** Choose new information → primary subject →
  necessary visible extent → size. Two-shot, OTS and POV name arrangement or viewpoint,
  so also describe their actual crop. Keep `shot.size` and `visual.camera.framing` consistent;
  a wide scene must not depend on an unreadably small gesture. See
  [size guidance](directing-grammar.md#size-follows-the-information-the-viewer-must-read).
- **Function does not set the crop.** `cutType: action` or `reaction` does not force a
  full, medium or face shot. `size`, visible subjects and `space` describe the composition.
  Keep these consistent with `videoDesign` and the previz. Author `feel`, visible actor
  placement and `edit.post` per beat rather than filling every shot with episode defaults.
  See [distinct-shot guidance](directing-grammar.md#distinct-shots-carry-distinct-information)
  for boundaries, deliberate repetition and the previz/source/clip comparison. These are
  review criteria, not a numerical diversity gate or new required metadata.
- **Feel first, dials second.** Write `feel`, then pick `size`·`angle` (and `space` on a
  generated still, `camera` on a generated shot, `duration` on a clip) from the
  directing-grammar §5 table — the row is a default, and leaving it means writing why on the
  shot. The size words, the angle words and the space block go into `bgPrompt` too, since the
  still is where they get drawn — `assemble-bg-prompt.js` writes that prefix (directing-grammar
  §3.5). The vocabulary, the cut lines (never at a joint), the distances and the sound that
  matches each size are `directing-grammar.md` §2–§3. The size is read twice — against what
  `info` has to show (§2.1: place and head count want a wide, the one line wants the face, the
  thing itself wants an insert) and against the feel row — and `check-scenes.js` fails a
  narrated shot with no `size` after the story pass.
- If `info` matches another shot in the same scene, that shot can be dropped. That's what
  coverage design is.
- When you open on a close-up, pay back "where are we" with a wide or medium in the next shot.
- Close-up and Dutch-angle use follows the scene's information and intended effect.
  Legacy quota diagnostics are advice, not a success criterion or required frequency.
- **Hook cuts and speech clips sit at `eye`** unless a reason is written — the one angle rule with
  a measurement behind it.
- produce runs fine on an old `scenes.js` without these fields. Only the human document and the
  checks look empty.

### narration segments

Optional `acting: {direction?: string, tags?: string[]}` records per-line performance;
keep its bare tags separate from spoken words and subtitles. See
[acting prompts](../../produce/references/acting-prompts.md).

`shot_dialogue` writes these lines once the shot's characters are set; an `on_screen` speaker
must be one of them. New boards set `SB_DOC.speechPlanVersion:1`. The array includes both narration and character
dialogue in spoken order. Each entry requires unique stable `id`, explicit character `speaker`
and `delivery: "voiceover" | "on_screen" | "off_screen"`. Narrator is a character with pinned
TTS settings. Omitted speakers are a legacy import convention only. Example:

```js
SCENES: [
  { id: "s0001", narration: [{ id: "d-intro", speaker: "narrator", delivery: "voiceover", tts: "The door opened.", sub: "The door opened." }] },
  { id: "s0002", narration: [{ id: "d-warning", speaker: "mina", delivery: "on_screen", tts: "Stay here.", sub: "Stay here.", acting: { direction: "firm, reassuring", tags: [] } }] }
]
```

Choose delivery from the story: an explainer can be all narrator `voiceover`; drama uses
`on_screen` for visible characters physically speaking to each other. Reserve `off_screen`
for a motivated listener reaction, insert or speaker outside the frame. Visible narrators,
inner thoughts and text messages may use `voiceover`; physical presentation to camera uses
`on_screen`. Optional `deliveryReason` explains an exception on the review card, naming that
line's own situation; the same note on every line of one delivery is not an exception. Do not
replace an entire dramatic exchange with closed-mouth action to avoid lip synchronization.
The review renders lines in order with the speaker's profile image, name and delivery label
beside a speech bubble. A shot without lines displays “No dialogue”; it does not acquire a
narrator automatically. See [shot speech](../../produce/references/shot-speech.md).

Each spoken line requires `acting.direction` in plain English (up to 500 characters).
Optional fields in `acting` include `tags` and `context`, `intent`, `emotion`, `vocal` and `visual`
strings (at most 1,000 characters each), plus `leadInSeconds` and `tailOutSeconds`
(finite numbers from 0 to 5, default zero). These describe this line's situation,
purpose, emotion, audible delivery, visible action and reaction time. They do not
change the character's pinned voice ID. Scene vocal direction overrides baseline
style rather than appending incompatible emotions. `speech_manage action:plan_audio`
resolves supported generator arguments; `plan_video` carries the same acting context.
Legacy lines without `acting` keep baseline delivery. Neither the field nor a successful
plan certifies the resulting expression or prosody. See the speech contract for examples.

Use a separate entry for each attributed turn. In version 2 the camera can follow multiple
sentences and speakers within one shot. Preserve each source span and check the selected
model's voice inputs. Older shot-boundary boards require one speaker and sentence per shot.

> The example and the character caps below are story-v1 guidance for resumed boards. A
> `speechPlanVersion:1` board writes every entry in the shape above — `id`, `speaker`,
> `delivery` — and takes its length from the performance (storyboard SKILL §5).

```js
SCENES: [
  { id: "s0001", narration: [{ id: "d-fee", speaker: "mina", delivery: "on_screen", tts: "Forty-seven million dong is the threshold.", sub: "47,000,000 dong is the threshold." }] },
  { id: "s0002", narration: [{ id: "d-fine", speaker: "narrator", delivery: "voiceover", tts: "Miss it and a fine applies.", sub: "Miss it and a fine applies." }] }
]
```

- `tts` — the line as it is said, in the story's language (`STORY.language`). Korean spells
  numbers and loanwords as they sound: "4,700만"→"사천칠백만", "eTax"→"이택스"
- `sub` — the sentence's written notation (numbers and proper nouns kept as written); the
  delivered video carries no subtitles, and a sidecar is made from it only on request
- `speaker` — `SB_DOC.characters[].id`; required on a `speechPlanVersion:1` board (the narrator
  is a character too). Legacy imports without it resolve to the `SB_DOC.narratorCharacterId`
  voice. A non-empty value must resolve; save never silently falls back after a typo or rename.
- `img`, `imgPrompt` (optional) — **per-line illustration mode**: when attaching one
  illustration per segment, write the path and the generation prompt (the scene-content part).
  When the storyboard.html renderer detects these fields it switches to illustration mode,
  laying that line's illustration behind each panel and drawing in light mode — so the picture
  changing as the line changes is visible in the document itself.
  produce consumes them at the capture stage — it passes that line's `img` as `&bg=` per reveal
  state, and turns on `&light=1` (light mode) for white-background line art (the illustration
  mode procedure in produce SKILL §4). Generate cover illustrations with the character in the
  bottom third (light mode seats the cover text at the top). Keep `visual.bg` as the
  representative illustration (row 1) — it's the source for the cover still and the thumbnail.
  First case: the 2026-08-12 dropshipping storyboard.
- Cut sentences clearly on periods — the build's sentence-boundary detection (silencedetect)
  looks for the silence at a period. Long sentences strung together with commas give it no
  boundary.
- Character caps (spaces and punctuation excluded): cover ≤40 total, points/quote ≤50 total.
  8–25 per sentence — under 8 narrows the reveal window below 0.9s.
- Make the last sentence especially short (the beat before the transition).
- **Every sentence does one of three jobs, or it goes** — it opens or deepens curiosity, it
  moves the information forward, or it puts evidence on the table. A segment that does none
  of the three (a greeting, a restatement, a "so as you can see", a transition that carries
  nothing) is cut, not polished — in the body every second has to do one of the three (user
  directive, 2026-08-23).
- **The delivered video has no subtitles** (produce 2026-10-17). One segment is one spoken
  sentence, 8–25 characters, and the picture carries what a muted viewer needs — the topic word
  and the figure on an authored screen, the action in frame. A subtitle file is a separate
  sidecar made only on request.
- **One sentence = one reveal = one visual change**, and that is the 2–4 s cadence that keeps
  attention — don't merge two sentences into one reveal to save a caption, and don't let a
  stretch run past ~4 s with nothing changing on screen (§playback order, the cadence note).

### title is a spoken hook · narration explains in polite register (user directive, 2026-08-13)

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md.
> The korean-style register rules (D8 · D9) still apply to every Korean surface.

Every scene's on-screen title is written as **what the viewer blurts out inwardly** — a
casual-register exclamation, question, or piece of hearsay.

```
That's not the color I wanted :(  /  Same dye, so why is it different?  /  They say the stain takes 2 years to fade
```

An explanatory statement ("Even the same hair dye turns out differently per person") isn't title material — captions and
narration carry that information. How the three surfaces divide the work:

| Surface | Register | Role |
|---|---|---|
| title | **spoken casual** (exclamation, question; in Korean: `-대`, `-더라`, `-았어`, `ㅠㅠ` allowed) | Throws the emotion or question |
| caption (bullets) | written style allowed | One line of information |
| narration | **polite explanation** | Answers the question the screen threw |

- Now that the title is a spoken surface it follows D9 — in Korean, don't close it with newspaper-style
  `-ㄴ다/-는다`.
- **Check for homophone traps** — a phrase standing alone on screen has no surrounding context,
  so it gets read first as a different word that sounds the same. Two measured Korean cases:
  `얹힌대` (read as `체했대`, "upset stomach") and the hearsay ending `-는 거래` (read as `매매 去來`, "trade"). Before writing,
  say it aloud once and ask "reading only these characters, what does it look like"; if it
  catches, switch to a realization form (`-는 거였어?`) or a witnessed form (`-더라`).
- The character cap (16 displayed) and the topic-word rule are unchanged.
- It applies to **every points scene**, not just the cover.

### visual plan

```js
visual: {
  picture: "still",                  // still | ai-video | recording | stock | asset | slide — the screen body
  overlay: "html",                   // html | none — HTML staging over the screen (none on every video cut)
  bg: "images/scene-1.png",          // generated background (produced at the storyboard stage)
  bgPrompt: "…",                     // the prompt used to generate it (record for regeneration and audit)
  motion: "slow dolly in",           // legacy one-string camera line for an opening b-roll; new boards write the four visual.camera slots (§camera)
                                     // written in vendor vocabulary — push and orbit appear 0 times in the canonical docs
  video: null,                       // points only: the motion-background shot marker (§motion background) — omitted for stills
  clip: null,                        // quote: the speech clip plan (below) · stock_video: the footage/ path (§stock material)
  source: null,                      // "recording" (§filmed scenes) | "screencast" (§screencast splice) | "stock" (§stock material) — where the picture came from
  license: null,                     // stock only — the license record every outside file carries (§stock material)
  slide: null,                       // authored screen — { file, kind, treatment, role, motif, plan, labels, motion, acts }
  action: null,                      // visible subject action — required when the channel motion policy says so
  character: null,                   // who is on screen (§character reference) — "<id>" | ["<id>", …] | null
  camera: null                       // the four camera slots (§camera) — required on every generated-video shot
}
```

One shot can overlap a **screen body** and **staging over the screen**. A cover floating the
title and figure in HTML over a still photo is the default. Don't merge the two into one badge.

| `picture` | Screen body | The structural clue |
|---|---|---|
| `still` | Still photo or illustration. A `still_camera` cut moves through `shot.render.camera` and the camera HTML runtime; a card that reaches the builder as a bare image gets the builder's Ken Burns move — the build warns on a frozen still | `visual.bg` present, no `video` or `clip` |
| `ai-video` | Generated video — motion background, b-roll, speech clip | `type==="broll"`, or `visual.video`, or `visual.clip` |
| `recording` | **A clip the user filmed themselves** (§filmed scenes), or one window of a screen recording spliced into an otherwise generated episode (§screencast splice) | `visual.source==="recording"` \| `"screencast"` |
| `stock` | **A free stock or archive clip** the storyboard found and produce downloads (§stock material). A stock photograph is a `still` with `visual.source==="stock"` | `visual.source==="stock"` with `visual.clip` |
| `asset` | A pre-made shared mp4 | `type==="outro"` |
| `slide` | **An HTML screen we authored** — a text-and-shape diagram, words landing one per sentence, or a figure reacting (`slide.kind`, §the authored-screen lane). Every slide is a motion slide (`slide.motion: true`), both formats | `visual.slide` present |

**The verdict is per scene.** Generated and filmed scenes mixing within one episode is the
normal long-form path, so don't flip the whole episode into one mode — that makes a single
filmed scene put the generated scenes under the filming contract (character counts, speech
rate) too. The renderer, the check badges, and the reviewer all look per scene.

| `overlay` | Over the screen | When |
|---|---|---|
| `none` | No text overlay. Just the video itself | b-roll, the shared outro, slide scenes (the slide draws its own text), and the default of every video cut — nothing is drawn over video (CLAUDE.md 2026-09-05) |

Left unwritten, storyboard.html infers from the clues above. When the written value disagrees
with the structure, the check strip catches it — `picture:"ai-video"` with no `video`, `clip`,
or broll can't produce a video.

Whether `video` is present is the **still / image→video** marker produce reads. `picture` is
the human-readable production layer, and the two have to agree.

### Channel true-motion policy

A channel that promises moving scenes writes the machine contract in `profile.md` frontmatter
and copies it into `scenes.js` so the browser approval page can check it too:

```js
window.MOTION_POLICY = {
  minTrueMotion: "majority",                 // majority | ratio from 0 to 1
  allowedKinds: ["ai-video", "recording"],  // ai-video | recording | stock-video | motion-slide
  maxConsecutiveStills: 1,
  maxStillSeconds: 4,
  requireAction: true,
  generatedVideoMax: 7,
  lengthMin: 35,                             // band floor in seconds (preset default 35 on short-form)
  lengthMax: 75,                             // band ceiling, narrowed here from the preset's 120 — the 180s hard cap is not a channel field
  maxStaticGroundSeconds: 8,                 // one still under its camera move may hold one cut (plugin default 8)
  htmlPlateMax: 2,                           // one-picture plates per episode (plugin default 2)
  videoBudgetUsd: 10,                        // generated video per episode, billed + projected (plugin default 10)
  hookVideo: false                           // choose the opening by purpose; explicit channel override only
};
```

**Fitting the board to `videoBudgetUsd`** (storyboard SKILL §6, validate and deliver the plan;
`cost-preview.js` answers `!!` and exit 1 over it). Every generated clip of the episode — b-roll, motion backgrounds, quote
clips — is billed and projected together; stills, TTS and music are outside it. **Fit first,
then ask**: the user is shown a number that fits, never one to trim on the spot. The ladder,
cheapest loss first:

1. **Durations from the measured windows.** Once the narration wav exists, `duration` is
   `ceil(window + 0.5)` with the route's floor (4 s on Seedance), where the window is the
   sentence's measured length plus its gap (the last sentence + 0.45 s POST) — not the
   `ceil(chars / 4.5) + 1` estimate the board was written with. The builder does not
   time-stretch: it stops on a clip shorter than its window, so the window is a
   hard floor and anything above it is money for nothing.
2. **Reprise before regenerate.** A beat that returns to a place already shown reuses that
   shot's clip (`visual.reuse` — the field check-scenes and cost-preview read); a reused shot
   is a copied file, so `cost-preview.js` drops it from the forecast and the fingerprint.
3. **Drop the B of an `A|B` sub-reveal** whose sentence reads on one picture.
4. **Resolution stays what `PRODUCTION.videoModel` records** (the model saved in
   `.social-flow/models.json`) and the shot count stays what the performance needs — a cheaper
   grade is a change the user makes to the saved settings, never a silent downgrade; the
   budget is spent on the picture the viewer sees, not saved by holding a picture longer.

One yes covers the episode's generated shots; a shot added later is asked again, against the
headroom the preview printed.

The profile keys are `motion_min_true`, `motion_allowed_kinds`,
`motion_max_consecutive_stills`, `motion_max_still_seconds`, `motion_require_action`,
`generated_video_max`, `length_min_seconds`, `length_max_seconds`,
`max_static_ground_seconds`, `html_plate_max`, `video_budget_usd`
and `hook_video`. `check-scenes.js` blocks a missing or changed copy: the profile wins.

**`length_min_seconds` / `length_max_seconds`** narrow the short-form total-length band and land
in the snapshot as `lengthMin` / `lengthMax`. Unset, the preset's 35–120 s stands, so a channel
that says nothing behaves exactly as before. Long-form is measured against its own preset band
(480–900 s) on both surfaces whatever the profile carries, so a dual-format channel narrows its
shorts without dragging its long-form boards down with them. The channel wins over the preset
for the short-form band, and the 180 s hard cap stays the platform's limit rather than a channel
field. `off` is the one word these two keys refuse — every other policy key switches
off with it, but an episode always has a length, so `check-scenes.js` names it as a profile
error instead of quietly handing the preset band back. `check-scenes.js` and the approval page
then read the band the same way: every shot but the outro asset (b-roll included, because a
b-roll plays), a warning outside the band, and a violation past the hard cap. The shot band
(4–12) does not move with them; it is story-v1 guidance, and a story-v2 board's shot count
follows its performance (`check-scenes.js` skips the band there).

**The last four have plugin-wide defaults** (owner directive 2026-09-03 — "the viewer has to
feel a video: image changes, animation, camera moves"; the 2026-09-06 choose-by-purpose directive
replaced the earlier mandatory video hook) and apply even to a channel that declares no motion
policy; a profile may raise, lower, or switch each off with `off`:

- **`hook_video` (false)** — no mandatory generated-video opening. Every cut, including the
  cover, uses the scene medium from [render-routing.md](render-routing.md). An explicitly enabled
  channel policy still requires a moving opening; design essential continuous action for it.
  Video caps and budget are ceilings, not quotas. Every generated cut writes `visual.why`,
  except in a `full_video` episode, where the episode chose video for every cut.
- **`max_static_ground_seconds` (8)** — guidance, not a gate (owner decision 2026-10-18):
  one still comfortably holds one cut. The clock resets only
  when the picture itself changes: a generated clip (a motion background, a b-roll, a quote
  clip), a recording, or a new still under the next sentence (`narration[].img`). Captions, a
  counting number, ambient drift and a callout do not reset it; the still's camera move is
  what makes the cut read as footage (the builder warns on a frozen still), and it is the
  reason the guide is a whole cut — 8 s is the top of the directing-grammar §5 length column.
  A cut that runs longer usually swaps the still per sentence or splits; `check-scenes.js`
  and the slide read report the estimate as a finding. An HTML plate is one
  picture for its whole length, so a plate is a one-sentence card by construction. **A
  motion slide with one `motionBeats` entry per narration group** changes the picture every
  group — the primitive lands, the object moves, the value counts — so the clock runs per
  group there, and a group longer than the limit needs its sustain layer.
- **`html_plate_max` (2)** — one-picture plates on `other` beats per episode. A motion slide
  with a movement per narration group is a body of its own on any beat (directive
  2026-09-05), and explanation beats (timeline · statistic · principle) are HTML slides by
  directive; both sit outside the cap. The capped plates are the verdict or the single figure
  that stands still for its sentence. `kind:"camera"` photographs also sit outside this
  text-plate cap; static-ground duration and consecutive-still limits still apply to them.
- **`video_budget_usd` (10)** — what one episode may spend on generated video, billed and
  projected together (`cost-preview.js` reads it and returns `!!` + exit 1 over the line;
  storyboard SKILL §6 fits the board before asking). Stills, TTS and music sit outside it.

True motion is a b-roll or video clip, a motion background, a recording or screencast, or a
motion slide when its kind appears in `allowedKinds`. Ken Burns, a camera move over one image,
caption swaps, and still-image changes do not count. With `requireAction: true`, each qualifying
shot also needs `visual.action` to say what visibly changes in the subject. A camera instruction
is not an action. The ratio counts playback cuts and excludes the shared outro; b-roll is placed
at its `after` position before consecutive-still spans are measured.

The saved render ratio's band (`PRODUCTION.mode`, production-mode.md) is the generated-video
ceiling, and a profile `generated_video_max` caps it further when declared. Raising either does
not approve the spend: the storyboard cost panel still lists every generated slot before
production starts.

To prohibit stills completely, set `minTrueMotion: 1`, `maxConsecutiveStills: 0` and
`maxStillSeconds: 0`. Include `motion-slide` in `allowedKinds` when photo-backed HTML motion
is the zero-cost route. In that lane the photo can fill the frame, but the subject or evidence
must visibly change for each narration group and `visual.action` names that change. Panning or
zooming the whole photo, ambient drift, subtitle animation and reveal swaps remain non-motion.

## Contracts by type

### cover — on a short, a gap or the result; on long-form, the result or the moment

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md
> (the opening may be a silent action, and no `hookType`/`hookForm` is required). The `cover`
> type, its field names and the thumbnail still stay runtime identifiers on every board.

```js
{
  type: "cover",
  scene: 1,
  sceneSlug: "reporting desk / day",
  shot: { feel: "alarm — that might be me, unfiled", size: "mcu", angle: "eye", info: "that not filing means a fine",
          space: { frame: "camera", layout: "person on the left third, papers on the desk in the lower right",
                   facing: "person faces camera-right, three-quarter view", light: "key from camera-left" } },
  arc: "answer-first",                      // long-form only — answer-first (default) | story. Omit on a short (§playback order)
  hookType: "fear",                         // opening strategy — fear | empathy | curiosity | spoiler (§the four opening strategies)
  hookForm: "gap",                          // how the first line is built — paradox | gap | payoff | identify | number | secret (§the six hook forms)
  kicker: "Living in Vietnam · Admin",              // top series label (rg0)
  title: "Skip residence filing and pay a **fine**",  // within 16 chars + topic word required (rg1) — the title rides that strategy too
  stat: "5M ₫",                           // hero stat (rg2)
  statLabel: "Max fine for not filing",            // qualifier within 18 chars
  narration: [ {tts,sub}, {tts,sub} ],      // 2 segments — ① the hook ② the hero stat
  visual: {
    picture: "ai-video", overlay: "none",   // example only when the scene selects generated_video — nothing is drawn over the clip
    bg: "images/scene-1.png", bgPrompt: "…",  // the cover still — the thumbnail and the engine's source
    video: { prompt: "…", clip: ".work/motion/motion-i0.mp4" },   // §motion background — silent clip on the saved video model; the title lives in the thumbnail still and the platform text
    camera: { movement: "dolly in", speed: "slow", framing: "chest-up", end: "subject centred" }   // slow · steady · fast on a generated shot
  }
}
```

- title: the stimulus + **what the story is about** (the topic noun) has to be in there.
  `**…**` is the gradient chip. The angle is platform-playbook §1 ② — **a problem a stranger
  already feels, not a method or a tool**. Not "here's how with Notion" but "why am I tired
  every single day". Solutions and methods belong to the drips (short) or the hooking and
  body scenes (long-form). The kind of
  stimulus is whichever of §the four opening strategies is written in `hookType` — the
  "skip it and pay a fine" in the example above is fear (`fear`).
- hookType: the strategy this episode's opening rides — one of `fear` · `empathy` ·
  `curiosity` · `spoiler` (showing the ending). Written on the cover shot only.
  Without it `storyboard.html` warns. The four are a menu for choosing the opening on purpose,
  not a rubric — a story-v2 opening may be a silent action (storyboard-reviewer.md).
- hookForm: **how** the first line is built — one of the six forms in §the six hook forms
  (`paradox` · `gap` · `payoff` · `identify` · `number` · `secret`). `hookType` is why the viewer
  stops (the stimulus); `hookForm` is the shape the title and segment ① take to deliver it.
  Written on the cover shot. Without it `storyboard.html` warns; a form that doesn't serve
  the stimulus is a note for the author.
- **The first frame has no logo, no intro sting, no greeting.** The stop is decided in 0–3 s:
  a big title (≤16 chars, the gradient chip), a strong first frame (on a short: the gap, the
  person, the figure — or, on a `spoiler` cover, the finished answer; on long-form answer-first:
  the result), and purposeful movement already in it. Follow the scene’s production route.
  a still-camera move, a character or object action, a data reveal, or essential continuous
  video. An explicit channel `hook_video` setting remains a constraint. Branding lives in the
  outro and the channel intro never sits in front of a short.
- **The first second is the floor under that.** On a short, at t=0 the topic word or the figure
  is already legible and the movement has already started (the delivered video has no subtitles,
  so the picture and the first spoken word carry the first second). Long-form answer-first
  already carries the same clause below; a `story` cover is carved out of it, since its opening
  moment is deliberately slow.
- reveal mapping: rg1=title ← segment ①, rg2=stat ← segment ②. The manifest opens on rg1, so
  the title is already on screen in the first rendered frame; there is no background-only state
  in front of it.

#### The first frame is a gap or the result (short), the result or the moment (long-form); segment ① is a promise to the viewer

**On a short the cover opens a gap or states the result.** A gap cover's first frame and
segment ① name a loss, a stake, or a question the viewer already feels, and they do not speak
`COMPREHENSION.answer` — `check-scenes.js` reports a gap cover whose spoken text carries the
compacted answer (8 letters or more), and the last drip is the first place that answer is
complete. A result-first cover writes `hookType:"spoiler"` (usually with `hookForm:"payoff"`)
and is expected to speak the answer, so the answer-dump check stands down for it; the drips
then carry the evidence, the how and the consequence that make the stated result hold up. Both
covers are legal on a short, and the choice belongs to the story rather than to the format.

On long-form answer-first, build, tutorial, and before/after content shows **the finished
result from the very first frame** of `visual.bg` or `visual.shot`. It doesn't open on process
screens, on an app being launched, or on the speaker's face saying hello. The viewer sees the
result in the first second and hears why to keep watching in segment ①. Informational topics
that can't show a result on screen use the problem situation or the key figure as the first
frame. A story arc opens on the moment instead — the failure or the strange thing, close, with
no hint of how it ended (§playback order) — at its strongest, things that don't belong together
in one frame with no line under them, so the picture asks the one question before the narration
does (scenario-craft §5, the gap as a picture). Either format, the first frame carries no logo,
intro sting or greeting.

The cover's first line (segment ①) is a hook surface separate from the on-screen title. There's
one contract — **the first sentence gives the listener a reason to stay.** That reason hangs on
one of the four opening strategies below.

**Don't open with the speaker reporting their own situation** — a first sentence announcing the
speaker's actions or plans ("I tried ~", "I'm going to ~", "today I'll introduce ~") gives no
reason to stay after hearing it. The same content keeps the
contract with the word order flipped — "I built a homepage with Claude Code" →
"Changing one step transformed the homepage". A story-v2 character telling another character
their own situation is dialogue, not a report (storyboard-reviewer.md).

Evidence: the 2026 Reels skip-rate benchmark averages 25–35%, and even educational content sits
normally at 30–40%, while our own channel measured 84.8–93.8% across 4 episodes that opened with
a speaker report (2026-08-15). The shared condition in overseas hook guides is also one sentence
of promise or problem within 0.5–1.5s — in terms of the four below, that's showing the ending
and empathy.

#### The four opening strategies — fear · empathy · curiosity · showing the ending (one per episode, always)

The opening rides **one or more** of the four: cover title + segment ①, then the first drip on
a short, or hooking on long-form. Write which one it rode on the cover shot as `hookType`.
Overlapping two is fine — the first frame showing the ending while segment ① opens on fear,
say — and in that case `hookType` records what the sound (segment ①) rides. An opening that
rides none of the four is worth a second look at why the viewer stays; it is not a defect by
itself. All four are open on a short.

| `hookType` | Strategy | What it hooks | Segment ① example |
|---|---|---|---|
| `fear` | fear | A loss or risk the viewer may **already** be carrying — it makes them stop and check | "The algorithm may have already buried your video" |
| `empathy` | empathy | A problem scene the viewer lives — "that's me" | "Most people are doing this backwards" |
| `curiosity` | curiosity | A twist, a figure, unresolved tension — something you want to know is visible but not yet filled in | "Server rent was $0" |
| `spoiler` | showing the ending | Shows the finished thing or the result first and promises how it got there — the default for build content | "Change one order and the result changes" (the first frame is the finished screen) |

- **The title carries the same stimulus.** The cover `title` fits the topic word and this
  stimulus into 16 characters, with the spoken-hook rule (§title is a spoken hook) unchanged —
  "Skip filing, pay a fine" (fear), "Why am I always tired?" (empathy), "$0 server bill?"
  (curiosity), "One step changed the site" (showing the ending). The platform title (the
  YouTube title, the IG first line) continues the strategy too (platform-playbook §1 ②, §6).
  Continuity applies to the stimulus, not to the outcome — playbook §2 governs the title and
  description whatever the cover's hookType is. A `spoiler` cover states the result on screen;
  the YouTube title and description still withhold it.
- **The shot after the cover continues the strategy the cover picked.** On a short that shot is
  the first drip; on long-form it is hooking. The catch contract (same subject, same promise)
  is the hard rule; matching strategies isn't required — a cover opening on fear and the next
  shot catching that loss with an empathy scene is natural. A title on fear with segment ①
  talking about something else counts as a catch violation.
- **`spoiler` is open on both formats.** Showing the ending at 0 s is the long-form
  answer-first move, and on a short it is the result-first cover — the drips then make the
  stated result hold up instead of paying it out piece by piece (§playback order). What the
  cover states on screen does not travel to the metadata: playbook §2 still governs the
  platform title and description. A long-form `story` arc rides `curiosity` (or `empathy`·`fear`
  on the moment of failure) — `spoiler` is the ending in the first frame, which closes the loop
  at 0 s. Choosing
  it on a story arc takes a written reason on the cover, and the reviewer reads it as a strategy
  that doesn't serve the arc (a correction directive — the strategy P0 stays "none of the four").
- **Fear gets three guardrails.** ① The threat either has evidence in research.md or is hedged
  to a possibility, as in the example above ("may have…") — an unhedged assertion is an
  unverified assertion (P0). ② The drips (short) or the body (long-form) answer that threat —
  the first drip, or hooking on long-form, catches it and the later shots unpack it, **and
  the answer is a step the viewer can actually take**: the Witte &
  Allen meta-analysis (2000, measured) has strong fear beating weak fear only when paired with
  a doable action whose result is visible, and strong fear with no door producing defensive
  avoidance — here, the swipe (scenario-craft §4, which also carries the suspense-over-surprise
  rule: put the threat and its clock on the table early rather than saving it for a jump).
  An opening that throws a threat and never unpacks it drags down the
  YouTube Intro metric (did the first 30 seconds match the title and thumbnail's promise).
  ③ The register is one of telling someone about a loss — not a scaring tone, and the polite
  register and spoken-surface rules (§title is a spoken hook, korean-style D9) hold.
  **On a story arc the loss can be the character's** — "If this jar spoiled, this family won't eat
  a single bite of vegetables until spring" — riding §4's "the viewer knows first" lane: guardrail ② is then paid inside
  the story (turn and result), not as a step for the viewer, and the cover's `shot.info` says so
  (scenario-craft §12, stakes before the question).
- **Mapping from the old names** — the previous contract's three segment-① forms (promise,
  problem statement, twist/figure) and three hooking forms (problem/harm, unresolved tension,
  resolve/criteria) are subsets of these four: promise = showing the ending, problem statement,
  problem, and harm = empathy, twist, figure, and unresolved tension = curiosity. Resolve and
  criteria are hooking-only forms, so the strategy continues the cover's. The reviewer judges
  by these four alone.

Source: a creator lecture relayed by the user (2026-08-18) — "the four opening strategies that
have performed best so far; every video uses one of them." The source video couldn't be checked
(field-practice grade). Our own measurements are only the 4 skip-rate episodes above, so which
of the four works on our channel is read from episode performance — change one variable at a
time on baseline episodes (see §motion background, the format-overhaul item).

#### The six hook forms — how the first line is built (`hookForm`)

The four strategies say **why** the viewer stops. The six forms below say **how** the title and
segment ① are shaped to deliver that stimulus — the top patterns measured on short-form in
2026 (user-relayed, 2026-08-23 — field-practice grade, unsourced). Pick one, write it on the
cover as `hookForm`, and make the title and segment ① actually take that shape. A form serves a
stimulus; the pairs below are the natural ones, and a form on a stimulus it doesn't serve is a
reviewer correction directive (the strategy P0 stays the four).

| `hookForm` | Form | What it does | Serves | Segment ① / title shape |
|---|---|---|---|---|
| `paradox` | paradox · provocation | a claim that contradicts what the viewer believes — "most people have this backwards", "if you want Y, stop doing X" | `curiosity`, `fear` | a flat contrarian sentence, the topic word inside it |
| `gap` | curiosity gap · open loop | throw a question or a claim and **withhold** the answer — "there's one food quietly slowing your progress" | `curiosity` | name the thing exists, not what it is |
| `payoff` | result first | put the punchline in the first second, then promise how | `spoiler` | the first frame is the finished thing; segment ① says what it gets you |
| `identify` | self-identification question | a question the viewer answers "that's me" — "editing on your phone and hitting the wall?" | `empathy` | the viewer is the subject, in the second person or the shared situation |
| `number` | number · framework | a precise figure or a counted structure — "the exact 3 steps we made [figure] with" | `curiosity`, `spoiler` | the number is the hero stat, the structure is the body's spine |
| `secret` | hidden · secret reveal | "hidden/secret" wording — a curiosity gap plus a trust loop (you'll be told) | `curiosity` | promise the reveal, keep it for the shot that pays — the last drip (short) or the result (long-form) |

- **The form has to be kept, not just thrown.** The platform now tracks "stopped, then left
  inside 3 s" as a negative signal (user-relayed, 2026-08-23 — field-practice grade, unsourced;
  measured at 3 s, not at 1 s, so the first-second floor in §cover is a separate claim on its
  own footing) — a `gap` that the result never closes, a `secret` the body
  never reveals, a `number` the body doesn't count out, a `paradox` the evidence doesn't back,
  is a hook that costs distribution instead of buying it. That is the §playback order
  **satisfy** job, and copy mode docks the drip (short) or hooking (long-form) axis when the
  promise isn't paid.
- **Fear keeps its guardrails** whatever the form — a `paradox` or `number` on `fear` still
  needs the threat in research.md or hedged to a possibility.
- **`payoff` is open on both formats.** It puts the result at 0 s — on long-form that is the
  answer-first cover, on a short it is the result-first cover riding `hookType:"spoiler"`, and
  the drips then make that result hold up. On long-form `answer-first` every form is
  open. On `story`, `gap` · `secret` · `paradox` · `identify` keep the loop open; `payoff` and
  `number` close it at 0 s (the payoff is the answer, a counted framework tells the end). Use
  those two on a story arc only with the reason written on the cover — the reviewer treats them
  as a form that doesn't serve the stimulus (correction directive, not a P0). "He tried to make
  a super-glue and failed completely" is a `gap` on its own: it names that the thing exists, not
  what it became.
- **The mapping to our fields** — `payoff` is what the cover contract already demands on build
  types on answer-first (the result in the first frame), `identify` is the hooking "problem·harm" form with
  the viewer as subject, `gap` is the §hooking "don't unpack" rule seen from the first line.
  The six don't replace the four or the hooking contract; they name the shape of the first
  sentence so it can be chosen on purpose and read back against performance.

### hooking — long-form only. The shot after the cover

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md.
> The `beat:"hooking"` identifier stays valid on long-form.

**Short-form does not use this beat.** After the cover a short walks `drip` shots, then `cta`
(§playback order). `beat:"hooking"` on a short is a violation.

On long-form, if the cover stopped the thumb, hooking carries the stopped person to the result. The two
stretches differ even in the metric the platform measures — the cover is the 3-second skip
rate, hooking is the drop-off curve over the first 30 seconds and first minute. On a story arc
hooking is the **setup** — same slot, same hold job, but its subject is the protagonist and the
goal they had, and the ending stays out of it (§playback order). **It exists in
every episode** — informational pieces too, not just builds. An informational piece may have no
result scene (its first content shot then carries `beat:"result"` — §playback order), but it
still needs a "why stay". `type` is usually `points`, and it may be written
as `quote` when it's a character asking a question. Either way, write `beat: "hooking"`.

```js
{
  type: "points",
  beat: "hooking",
  scene: 1,                                  // same scene number when the place and time match the cover
  sceneSlug: "workroom / late at night",
  shot: { feel: "that's me — the night spent dreading no response", size: "ms", angle: "eye", info: "that a night spent fearing no response is their own story" },
  title: "",                                 // usually left empty — the sound hooks, the screen shows the problem scene
  narration: [ {tts,sub}, {tts,sub} ],       // 1–3 segments. The viewer as the subject
  visual: { picture: "still", overlay: "html", bg: "images/scene-2.png", bgPrompt: "…" }
}
```

- **Where** — the shot right after the cover. An opening b-roll (`after: 0`) isn't a playback
  role but 4 seconds of the cover picture moving, so it can sit between — as long as the first
  shot after it is hooking. It comes before the result (in builds) and the first body scene.
- **Length** — **long-form only, 1–3 shots · 20–60s**, with the result (or the build) inside
  the first 60s. Short-form does not use this beat — after the cover it walks drip shots
  (§playback order). These numbers are provisional — the value sits between TikTok's
  6-second hook and YouTube's 30-second Intro. Revisit with average watch time and retention
  across 3 baseline long-form episodes.
- **The four things it does** — this is where the sources overlap (evidence:
  [hooking research](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-18-hooking-beat)).
  1. **Catch** — continue the same subject and the same promise the cover threw. Don't drift to
     material the cover never had. This is the definition of the YouTube Intro metric — did the
     first 30 seconds match the thumbnail and title's promise.
  2. **Hook** — say the viewer's problem, loss, or gain **with the viewer as the subject**. This
     is where the opening strategy the cover picked (§the four opening strategies) continues.
     On a story arc the subject is the protagonist — era, person, the original goal — and the
     viewer's stake is the loop the cover left open. The form is one of four:

     | Form | Strategy | Example |
     |---|---|---|
     | problem·harm | empathy | "First café in the neighborhood! … And overnight it became a whole café street." |
     | loss·risk | fear | "Ever seen day-one views stall in double digits? That's the signal." |
     | unresolved tension | curiosity | "If a video looks like it's going to flop, what's your call?" |
     | resolve·criteria | declaration — the strategy continues the cover's | "I'm building a service so you can spot new nearby shop openings ahead of time." |

     The angle matches the cover title — a problem a stranger already feels, not a method or a
     tool (platform-playbook §1 ②). In an episode opened with showing the ending (`spoiler`),
     hooking keeps the finished thing on screen and hooks the why with one of the other three —
     showing the ending a second time isn't hooking.
  3. **Don't unpack** — the answer, the method, and the finished thing belong to the result and
     the body. If hooking says the answer, what follows is a rerun. On a story arc the rule runs
     through the build and the turn as well — the answer belongs to the payoff, and a body or
     turn beat that names it closes the loop early (scene mode reads it as hooking that unpacked
     the answer). TikTok measurements put
     watch time +16% when suspense sits at the front of the story, and curiosity only arises in
     the state where "something you want to know is visible but not yet filled in".
  4. **Be short** — inside the length above. A long hooking opens a gap between the cover's
     promise and the result.
- **What not to fill it with** — greetings, self-introduction, channel introduction, a
  "today we'll look at ~" trailer, tool definitions, background explanation. "Don't tell them
  what they'll see — show it." **The speaker-report-opening P0 applies to both the cover's
  segment ① and hooking's first segment.** That said, a character speaking their own situation
  in first person ("I stayed up all night making this video") is a problem scene, not a report — it passes
  when the reason to stay is in that sentence.
- **The screen talks too** — either the problem scene (the before) or holding the cover still.
  A build can leave the cover's result screen up while the sound hooks the why; an informational
  piece draws the problem situation. `title` is usually left empty — if you write one, it's a
  spoken hook (§title is a spoken hook).
- **Renderer inference** — a legacy Korean `sequence` opening with `문제` or `후킹` reads as hooking. Write
  `beat` anyway — inference is for old files. On long-form `storyboard.html` warns when there's
  no hooking shot or the shot after the cover isn't hooking. On a short those beats are
  violations.

### points — one message per screen

```js
{
  type: "points",
  scene: 1,
  sceneSlug: "reporting desk / day",
  shot: { feel: "relief — I can still make it in time", size: "ls", angle: "eye", info: "that the deadline moved to the day of arrival" },
  title: "Here's what **changes** on July 24",   // fixed at 60px, top (rg1) — "" when absent (see §on-screen text only when needed below)
  bullets: [                                  // one at a time on screen (caption swap). 0 is normal too
    { t: "File on arrival", d: "Was 24 hours → now same day" },
    { t: "Online filing open", d: "App or portal, anywhere" }
  ],
  footnote: "Source: Ministry Decree NN/2026",      // shown throughout alongside the title (rg1) — "" when absent
  narration: [ … ],                            // segment count varies per shot (1–3)
  visual: { picture: "still", overlay: "html", bg: "images/scene-2.png", bgPrompt: "…" }
}
```

- **The photo is the star** (produce absolute rule 14) — it isn't a slide where bullets stack
  into a list; the top block carries the title, the source, and **one active caption**. One line
  per caption is best — `t` ≤ 12 chars, `d` ≤ 22 chars recommended. The narration says the
  detail.
- **Bullet count ≠ sentence count, but reveals go one bullet at a time** — reading several
  bullets as one sentence is normal, but their appearance on screen is split one at a time by
  produce's sub-reveals (the `A|B` notation).

#### On-screen text only when needed (user directive, 2026-08-14)

**Don't write text to fill a slot.** The habit of forcing 3–4 captions into every scene is
retired — `title`, `footnote`, and `bullets` can all be empty, and empty is closer to the
default.

There's one criterion. **The screen doesn't rewrite what the sound already said.** When the
narration explains something in a sentence and a caption lays the same meaning on top as a
summary, the viewer takes the same words in twice, through eyes and ears. In short-form that
isn't information, it's noise, and it covers the picture.

When you **do** use on-screen text:

| Place | Why it's needed |
|---|---|
| Cover | The place to catch someone scrolling soundlessly — it has to read inside the first second, before a word is heard. The hook, the topic word, and the figure have to be there as text |
| Numbers, proper nouns, deadlines | Values that slip past the ear. Things to confirm with the eye, like `47M ₫` or `July 24` |
| Order and step numbers | Marking which step you're on in an episode that runs through several |
| Information the sound doesn't carry | Sources, qualifiers, term definitions the narration doesn't say (`adversarial review = self-grading`) |
| Text meant to be copied | Commands, prompts, addresses. Anything where one wrong character breaks it |

When **not** to — a caption that shortens a narration sentence and moves it to the screen. The
voice already says it.

- A scene with one segment has **zero** captions (caption k ← segment k+1, so it works out that
  way arithmetically too). Keeping a short scene that's just picture passing by is good for the
  rhythm — there's no reason for every scene to weigh the same.
- Emptying `title` means only the picture shows during segment ①. In that case **caption count =
  segment count − 1**.
- **The picture has to carry whatever the on-screen text gave up** — a metaphorical still life
  as the background leaves the screen empty.
- reveal mapping: rg1=title+footnote, rg2..=captions in order — transitions render as swaps.
  State count = 1 (background) + 1 (title and source) + caption count.

### quote — speech / quotation

```js
{
  type: "quote",
  speaker: "Minji",
  role: "3-year expat · AI",       // marking AI renders with emphasis — never hide an AI byline
  text: "I missed it last year and got fined too.",
  narration: [ {tts,sub}, {tts,sub} ],   // 2 segments
  visual: {
    picture: "ai-video", overlay: "none",  // no clip means picture:"still", overlay:"html" — a still quotation card
    bg: null,
    clip: {                               // the speech clip plan (produce generates it) — without it, a still quotation card
      avatar: "…path to the avatar image, or null",
    }
  }
}
```

- Over a speech clip nothing is typed, the name and role included; the still quotation card
  carries them.
- No synthesizing a real person's face or voice. Characters only in styles that can't be
  mistaken for live action.

### Claim traceability (`claim`) — which research entry a sentence rests on

```js
narration: [
  { tts: "Only thirty were left", sub: "Only 30 were left", claim: 2 },
  { tts: "Split into eighty-two fragments", sub: "Split into 82 fragments", claim: [3, 7] },
  { tts: "Here is why that matters", sub: "Here is why that matters" }   // no figure, no claim
]
```

**A sentence carrying a figure, a date, a name or a quantity names the research entry it came
from** — the `#` column of research.md's Verified table. One number, or an array when the
sentence leans on more than one. A sentence that asserts nothing checkable carries none, and
that is the normal case: connective lines, questions, and reactions have nothing to cite.

Why the number and not the prose: without it, "does this sentence match the research" is a
job somebody redoes from scratch every review, matching sentences to rows by reading. With
it, the claim either exists in the table or it doesn't, and the reviewer's factual pass starts
from the sentences that cite nothing rather than from all of them.

`check-research.js` reads both files and reports three things — a `claim` number no Verified
row has (the row was renumbered, or the number was invented), how many verified claims no
sentence ever used (research that never reached the video), and how many figure-carrying
sentences cite nothing at all.

**Channels whose profile skips research have no `claim` anywhere**, and nothing checks it —
the field appears only where there is a table to point at.

### Scene exits and cuts within a take

```js
// On the scene that ends
exitTransition: { transition: "dissolve", transitionSeconds: 0.375, reason: "The two doorways overlap." }

// On the incoming untimed shot inside a generated take
transitionCue: "As the hoof strikes the puddle, cut to the guard."
```

**Scene exits.** `story_scene` requires `exitTransition` on every outgoing scene in `STRUCTURE.scenes`. For example, `{"transition":"dip","reason":"The next scene begins at night."}` fades down at the end of this scene and back up in the next. Moving joins accept `transitionSeconds`. Keep one exit after the final generation part. The final scene can end directly (`end` or `cut`) or fade out (`dip` or `dip:white`). The scene heading shows this decision before shot cards exist. On older boards the editor keeps the next shot's stored transition. If it is missing, an established place or time change uses `dip` and a continuous boundary uses `cut`.

**Inside a generated take.** Write the incoming shot’s English `transitionCue` for a motivated change of view. A timed shot uses `timeline.transition` and `timeline.transitionCue`. The model renders the change within the clip. Each part starts on its own opening picture. By default it joins the preceding part with a straight cut. Set an incoming part’s `entryTransition` (transition, reason, optional continuity and moving duration) for a motivated edit across two takes. A J-cut keeps the outgoing moving reaction over the incoming native line.

**Separately assembled cards.** `shot_icons.next` writes the edit on the incoming card. `storyboard_apply.transitions` addresses that card by number. A missing card edit compiles as a straight cut.

**Read the outgoing action into the next opening. Cut for an immediate answer,
dissolve across elapsed travel or related images, and fade through black for a
chapter break or an interval withheld from the viewer.** This choice comes before the pictures.
[join-cut-videos](../../join-cut-videos/SKILL.md#3-decide-each-join) asks again once the takes exist.
The table below explains those choices. One home;
directing-grammar §6 rule 16 points here. What the audience sees is what the builder draws
(`../produce/references/build-reel.sh` §7.4).

| What happened between the two shots | Write | What the audience sees |
|---|---|---|
| a cut on action, an eyeline/composition match, or a reveal that lands on the new frame | `"cut"` | picture and sound change together at the edit |
| a hard swerve — the answer is somewhere else, and the turn is the point | `"whip:<l2r\|r2l\|u2d\|d2u>"` | the old shot smears along the travel and is gone (0.24 s) |
| the camera goes *in* — into the box, the building, the diagram | `"zoom"` | the old shot grows past the camera and thins out (0.32 s) |
| a find — the shot names the thing the episode has been circling | `"iris"` | a circle opens out of the old shot onto the new one (0.40 s) |
| a memory, a hypothetical, someone losing the thread | `"blur"` | the old shot smears sideways and melts (0.40 s) |
| a chapter or act break, a jump the viewer should feel | `"dip"` / `"dip:white"` | the picture reaches black or white and immediately returns, with a default of up to 0.30 s on each side |
| a list, a comparison, "meanwhile" — siblings, not a before and after | `"push:<l2r\|r2l\|u2d\|d2u>"` | the old shot slides off and uncovers the new one (0.32 s) |
| time passed or the place changed, and the pictures should blend without black | `"dissolve"` | the new shot melts up **through** the old one for 0.40 s |
| the incoming line or sound begins while the outgoing picture still carries its reaction | `"jcut"` | a cut with the sound leading: the next line starts on the continuing outgoing footage (0.24 s), then the picture cuts |

Choose what the viewer should still see or hear at the boundary. For example:

- When a clue becomes evidence, cut from the character’s prediction to its result. A transition that masks the first frame can obscure the answer.
- Let the next speaker start on a listener’s silent face when the line changes the expression. Record the next line once in the incoming take’s own soundtrack. Keep a live, silent reaction on the outgoing take. An outgoing line continuing over the next picture is an L-cut.
- A cross dissolve keeps both pictures visible through the overlap. Use a dip when the missing interval or the end of a chapter should register. A white midpoint can suggest a flash of light; the incident should support that reading.
- An iris reveals the new picture from the center. Place the discovery there. A zoom advances into an already visible subject; leave enough context on arrival to read its meaning.
- A push sets two comparable views beside one another in sequence. A whip follows a sudden look or an object’s travel; establish its departure and landing. The blur dissolve smears the outgoing picture horizontally and can suggest a shift in perception.

The [Oklahoma State film editing chapter](https://open.library.okstate.edu/introfilmtv/part/editing/) illustrates cuts, dissolves and fades. [Adobe’s split-edit guide](https://www.adobe.com/uk/creativecloud/video/discover/j-cut-and-l-cut.html) explains the audio lead. [Columbia’s iris glossary](https://filmglossary.ccnmtl.columbia.edu/term/iris-shot/) illustrates selective revelation. [StudioBinder’s whip-pan examples](https://www.studiobinder.com/blog/swish-pan-whip-pan-definition-film/) show how the direction of travel connects the two subjects.

A J-cut depends on what the audience hears first. Changing angle in the same room can take an ordinary cut. Across locations an alarm from the next room may start while the viewer still sees the listener. Leave the incoming sound on its own take. For a native non-speech cue, set the incoming shot's `openingSound` with its English description and `atSeconds` from the shot opening. A native effect listed only in `sound.effects` gives the reviewer context. Save its timed `openingSound` to send it to the model. An audience effect placed in post can lead the cut when its current audio file plays within the lead. For a spoken cue, check the line's onset after any silent action or anticipation. The outgoing take supplies moving footage through that lead.

`dissolve` and `blur` are the same length and the same material, and they say different
things: a dissolve means the two pictures belong to one world, a blur means someone's
attention left. `push` and `whip` travel the same way; the smear is what makes the second
one a swerve instead of a list. Pick by what happened between the shots, never by what looks
different from the last join — the same join five times in a row is right when the same
thing happened five times.

**Every moving join uses live outgoing frames.** Follow
[cinematic-edit.md](../../produce/references/cinematic-edit.md) for `edit.in`, `edit.out`
(only on a card that plays its clip soundtrack), `edit.pre`,
`edit.post`, `edit.transitionSeconds`, `edit.reason` and `edit.continuity`. New boundaries
record the intended action/visual connection; a join other than a plain cut records why it
fits. Reserve source duration
for the outgoing handle before generation and quoting. The builder compiles joins from this
source plan, uses unseen moving frames after the outgoing card boundary and preserves the
audio/subtitle timeline. It does not freeze the last frame. Default pre-roll is zero and
post-roll is 0.12s; dip pre-roll is 0.30s. Sync footage keeps its original timing.

**Don't derive it from `scene` or `sceneSlug`.** The library uses them inconsistently —
measured across every episode with the field, several give every single shot its own
`scene` number, so "new scene → dissolve" would put one at every cut in half the channel.
Use the recorded scene exit at a group boundary. Within the group write card edits only for separately assembled cards. `check-scenes.js` still warns
on a `dissolve`, `dip`, `iris` or `blur` between two shots that share a `scene` number — check the intended change of time, attention or viewpoint before choosing the edit.

**What produce does with it.** Every join is drawn inside one card's own encode — no
cross-card xfade, so the concat stays stream-copy exact (`../produce/references/build-reel.sh`
§7.4). Mapping, written on the incoming card unless noted — the name is the same on both
sides except for the dip's two halves:

| `transition` | `cards.tsv` |
|---|---|
| `"jcut"` | `enter=jcut` |
| `"cut"` | `enter=cut` — zero added pre-roll |
| `"dissolve"` | `enter=dissolve` |
| `"push:<dir>"` | `enter=push:<dir>` |
| `"iris"` | `enter=iris` |
| `"blur"` | `enter=blur` |
| `"zoom"` | `enter=zoom` |
| `"whip:<dir>"` | `enter=whip:<dir>` |
| `"dip"` / `"dip:white"` | `exit=black` (or `white`) on the card before **and** `enter=black` (or `white`) on this one |

The builder compiles omitted `enter` and `exit` values from the storyboard and rejects
contradictory explicit values. A missing shot transition within one scene compiles as a cut. Moving
handles occupy the incoming card's head while narration and subtitles retain their clock.
The continuous music bed runs across the feature; do not fade it at every scene change.

### Camera — the four slots (`visual.camera`)

```js
camera: {
  movement: "dolly in",                                   // what the camera does — `static` is a choice, not an empty slot
  speed: "slow",                                          // how fast it does it — stays empty on a static camera
  framing: "chest-up, eyes on the upper third",           // what is held while it moves
  end: "subject centred, hands entering the lower third"  // where it stops
}
```

**Required on every shot that becomes a generated video** — `broll`, a motion-background scene
(`visual.video`), and a `quote` speech clip (`visual.clip`). Optional on a still — a
`still_camera` cut is moved by `shot.render.camera` through the camera HTML runtime
(render-routing.md), and `movement` here is the legacy Ken Burns vocabulary for a card that
reaches the builder as an image — the still lane fakes the camera by driving a
crop window (eased zoom towards the subject, pan with an optional zoom drift, a punch on the
cover, handheld drift), and the same vocabulary applies: `dolly in`/`zoom in` reads as a slow
push towards the subject, `dolly out` as a pull-out, `handheld` as drift, `truck` as a pan
(the feel each serves: directing-grammar §5 Still column; the option names: produce SKILL §6).
A `static` camera has no speed to state: leave `speed` empty there, and the assembled span
reads `static camera`. `speed` reads on a still too — it sets how hard the window moves, on the beat ladder in
directing-grammar §4 (still lane): `very slow` for explain, `slow` for the payoff, `fast` /
`very fast` for action and CTA cards, which also accelerate to the cut point. produce §6
converts the word into the card's `span=`/`ease=` knobs. A still's move is chosen by the cut's
purpose (`shot.render.camera`, render-routing.md — introduce a face with focus-in, inspect a
detail then a face with rack focus, approach, pull back for context), never by the card's
odd/even index. `static` is not a still move: a still never sits
frozen under the voice (owner directive 2026-09-03) — `check-scenes.js` reports `static`/`hold`
on a still, and `build-reel.sh` warns on a still card with `zoom=none` or a bare `hold`; the
frozen frame is for footage that already moves. The reason it is
written here and not at generation time: **the four values are settled before the first call
that costs money.** The video request reads these slots when the user asks for generation.

`end` is the slot that gets dropped. Leave it empty and nothing tells the model where to stop, so
the last second drifts. It is also the slot our own vendor reading asks for — Seedance's camera
sub-formula is `opening frame composition + move + closing frame composition`, and `end` is that
closing composition.

The video request composes the opening view, movement, path and closing picture from the shot. A pan can open on the pointing hand and finish on the empty court. Save the trigger in `visual.camera.cue`, the route in `visual.camera.path` and the closing composition in `visual.camera.end`. Write an opening or closing pause in the path when the action needs one.

A request can also compile the recorded camera attributes of an older board.

The rules that applied to the old one-string camera line now apply per slot:

- **A move the checker knows, and what the move needs** (directing-grammar §L13–L15;
  `production-mode.js`). `movement` opens with one of `static` · `dolly in/out` · `zoom in/out`
  · `dolly zoom in/out` · `pan left/right` · `tilt up/down` · `whip pan` · `truck left/right` ·
  `pedestal up/down` · `crane up/down` · `arc shot` · `tracking` · `handheld` · `aerial`; a
  description may follow (`dolly in toward the gate`), a pace word may not (`slow dolly in`
  → the pace lives in `speed`). Per move: a pan, tilt, truck, pedestal, dolly or zoom names two
  different pictures in `framing` and `end`; a whip pan carries its hit in `sound.sfx` or
  `visual.audio`; a dolly zoom names its direction, carries `shot.depth` deep with the planes
  that stretch, keeps `shot.composition.movement` stationary, and has a scene-specific purpose
  (`[dolly-zoom-twice]`). Warnings: a dolly zoom over 5 s, a whip pan over 4 s, a `fast` pan
  or tilt (24 fps strobing against vertical lines).
- **Vendor vocabulary only** — `dolly in` not `push in`, `arc shot` not `orbit`.
- **`movement` holds one move.** The one-move-per-cut rule is Seedance 2.0's — write a second
  move only with a reason. On a
  deliberate long take (10s+) start with one clear move; compound moves need a supported adapter and explicit path.
- **No seconds in any slot** — length is `duration` (§cut length).
- **A move the viewer can see, on a generated shot.** `very slow`, `subtle`, `gentle`, `tiny`,
  `slight`, `barely`, `restrained`, `quiet`, `hold composition` and `breathing only` are refused
  in `movement`/`speed` by `production-mode.js` and `check-scenes.js` — ep402 asked for them and
  got clips whose every frame repeats the last. Write `slow`/`steady`/`fast`, or `static` on
  purpose. The still
  lane keeps its own ladder (`very slow` for explain) — its move is the builder's, not the model's.
  Consecutive static or wide shots are valid when they serve the action. Judge actual
  subject motion and legibility rather than imposing a camera-motion quota.
- **No exclusions in any slot** — on Seedance an exclusion
  means re-describing the scene so the thing doesn't appear (§motion background).
- **The move is chosen from `shot.feel`, and it supports the feel rather than carrying it.**
  Pick it from the directing-grammar §4–§5 rows (realisation → `dolly in`, pressure → slow
  `zoom in`, travel → `truck`, presence → `handheld`, closing → `pedestal up` …). The measured
  part is narrow — a move on its own didn't change what viewers felt (p=.84, camera research
  §07); what it raised was immersion, on cuts whose character wasn't set yet. So size, angle,
  the picture and the sound carry the feel, the move makes the audience move with it, and a
  shot whose performance is the content can honestly say `movement: "static"` on any board,
  `full_video` included: no share of held or moving shots applies. The finding is a move that
  **contradicts** the declared feel, or a feel left to ride on the move alone.

`shot.size` and `shot.angle` are different axes and stay where they are — `size` is where the
frame cuts the person, `angle` is where the camera sits against their eyes, `camera` is what
the camera does and where it stops. `framing` restates size and angle in the engine's words so
the clip is drawn at the distance the storyboard decided. **`shot.space` is a fourth axis** —
what is where in the frame, which way it faces — and the still already drew it. A motion
prompt that re-describes sides, facing, or lighting makes the engine redesign the scene; the
clip inherits space from the PNG (§frame space).

### Frame space (`shot.space`)

```js
space: {
  frame:  "camera",
  layout: "person on the left third, kitchen door on the right",
  facing: "person faces camera-right, three-quarter view",
  line:   "B left, A right",
  light:  "key from camera-left"
},
coverage: { azimuth: 35 },
lineCrossing: { method: "neutral", from: "A left, B right", to: "B left, A right", reason: "head-on shot resets the screen direction", bridgeShot: 4 }
```

**Required on every shot that becomes a generated still** — cover and points backgrounds, and
in illustration mode the representative illustration (`visual.bg`, row 1); the per-line
`narration[].imgPrompt`s draw their own pictures and are not covered by the shot's block. A
quote speech clip has no still, so its clip prompt carries the shot's `From the camera: …`
sentence (`assemble-bg-prompt.js --space-only`). Optional on a filmed shot, required there
when two people (or a person and what they look at) share the scene — that is the 180°
sentence the shooting script prints. Slide scenes have no still, so they skip this block.

The words, the banned forms, and the assembly order live in `directing-grammar.md` §3.5.
When an image is requested, `shot_image` composes the source-image prompt from the subject, crop, space, lighting and chosen style. Its production record keeps the request text. A video request reads the current scene and shot attributes independently.

| Slot | Required when | What it names |
|---|---|---|
| `frame` | space is present | `"camera"` only — left means left of the picture |
| `layout` | generated still, unless `insert`/`ecu` fills the frame with one object | sides from the camera (`left third`, `right of frame`, `centred`) |
| `facing` | a person is on screen (an oriented object — a car, a desk — may take one too) | the visible result (`faces camera-right`, `seen from behind`, `the car faces left of frame`). Never `left view of` |
| `line` | two people, or a person and what they look at, share the `scene` number | the 180° sentence, kept true on every shot of that scene |
| `light` | optional | older boards: key direction in the same camera frame (`key from camera-left`). On a shot-video board write [`shot.light`](#shot-light) |

### Content-led opening view (`visual.camera.view`)

New picture shots follow [content-led opening views](shot-view.md) and write `shot_icons view`:
`{subject,reason,crop,mode,subjectType?,subjectId?,viewerId?,target?:{point:[x,y,z],span}}`.
Subject and crop are English provider text, reason explains the story decision.
`subjectType` selects person, object or detail crop wording; person shots retain their
anatomical shot-size boundaries. Set size and crop together; explicit conflicting crop
declarations refuse image planning with `shot_framing_conflict`. The start image records
`visual.frames.startBasis`; `storyboard_read.imageFraming` compares it with current inputs
without claiming a visual pass. Mode is
front, three-quarter-left/right, profile-left/right, rear, ots or pov. Left/right name the
visible side of the subject, independently of `shot.angle` (camera height). OTS/POV require
a subject and a different observer; POV uses eye height. A built-set body insert/ecu needs
the opening detail's actual world point and vertical span; an object uses its subjectId.
The same view drives the set camera and source-image/video prompt. It replaces legacy
opening framing, rear/pov flags, viewpoint/framing techniques and spatial crop prose;
closing `camera.end` still controls the landing. Changing view warns to remake images and
marks a compiled video prompt stale. Missing views warn on legacy image requests, not gate
them. Exact target errors refuse the incompatible set input instead of substituting a face.

### Composition (`shot.composition`, L10)

One structured property owns headroom, look room and lead room. MCP exposes the same
schema on whole-board replacement, upsert and insert. The board derives a frame/grid icon;
source prompts and the filming script use the same record. No extra MCP tool is needed.

```js
composition: {
  mode: "standard", subject: "A", subjectKind: "face",
  position: "left", eyeHeight: 0.33, headroom: "natural",
  lookRoom: "right", movement: "stationary", leadRoom: "none"
}
```

| Field | Values / requirement |
|---|---|
| `mode` | required: `standard`, `intentional`, `none` |
| `subject`, `subjectKind` | required except none; stable cast ID (`cast[].id`, e.g. `c_hero`) or object ID and `face`, `body`, `object` |
| `position` | required except none; `far-left`, `left`, `center`, `right`, `far-right` of the final frame |
| `eyeHeight` | required for face; normalized 0..1 from top, upper third is advisory |
| `headroom` | required for face; `generous`, `natural`, `tight`, `cropped`, `na` (no visible head only) |
| `lookRoom` | required for face or lateral eyeline; `left`, `right`, `balanced`, `none` |
| `movement` | required except none; subject travel `left`, `right`, `toward`, `away`, `stationary`; never camera motion |
| `leadRoom` | required except none; `left`, `right`, `balanced`, `none` |
| `reason` | required for intentional and none; none carries only mode and reason |

**New authoring:** on a Blender-staged shot, `staging.camera` sets screen placement and
negative space (on 16:9 single-subject openings, `fromShot: true` also honors `shot.composition`),
and image requests omit `shot.composition` prose so it cannot contradict Image 1; if you also
record `shot.composition` on a staged shot, match the actual Blender frame because video prompts
still read it. On an unstaged shot with `visual.camera.view`, add `shot.composition` (or
`shot.framing`) whenever negative space, edge isolation (`far-left`/`far-right`), headroom
(`tight`/`cropped`), look room or short-sided lead room must be fixed — `assemble-bg-prompt.js`
emits it alongside `view`. Set or clear `composition` through `shot_icons`, `storyboard_apply`
or whole-board writes; for intentional short-siding, set `mode:"intentional"`,
`position:"far-left"|"far-right"`, `lookRoom:"none"`, and `reason` naming the dramatic pressure.
On a board without views, record composition for visible faces, oriented subjects and
directional action. Mark unrelated cuts `none` with a reason or omit the property. Body and
object cuts do not require eye height. A POV normally has no visible face. An ECU of eyes
can use `headroom:"cropped"`; an object insert uses `subjectKind:"object"`.

**Compatibility:** a scene with no composition records gets warnings on recognizable face,
facing or gaze cuts. Once a scene uses composition, a missing relevant record is reported in the
full check (draft defers it). Presence detection uses shot size, space.facing and eyeline;
it cannot discover undeclared actors or action from pixels. Explicit invalid fields always fail.

Standard lateral gaze must reserve lookRoom on the gaze side; lateral travel must reserve
leadRoom on the travel side. These directions can differ. Intentional departures require a
reason and skip those conventional direction checks, though setting `lookRoom` on the same edge
as `position` (`left`/`far-left` with `lookRoom:"left"`, or `right`/`far-right` with
`lookRoom:"right"`) emits a warning (`lookRoom:"none"` marks intentional short-siding). Eye height away from the upper third
only warns; cropped crowns do not automatically fail. Principal subject IDs must agree with
eyeline when it describes a visible subject. Use the same placement in space.layout; simple
explicit subject-position conflicts warn, and the reviewer handles other prose descriptions.

Safe zones inherit FORMAT and formats.js; do not copy a broadcast 5% margin into every shot.
Review eyes, chin, captions and platform UI on the final crop, including motion endpoints.
The icon reports the plan, never actual image or video approval. For image-to-video, inherit
composition from the approved source image; do not append a competing layout description.

### Eyeline (`shot.eyeline`, L07)

One structured property owns the gaze plan. The approval icon, MCP schema, source-image
prompt and shooting script read it; do not store a second icon or prompt-only gaze record.
`space.layout` keeps screen placement and `space.facing` keeps body orientation. An actor
can turn their eyes without turning their body. All directions use the camera frame.

```js
eyeline: {
  mode: "exchange", subject: "A", target: "B",
  horizontal: "right", vertical: "up", targetDistance: "near",
  matchShot: 4, marker: "B's eye height, just beside the lens"
}
```

**Required or optional:** new gaze sequences declare this property on every relevant cut.
It is optional on unrelated landscapes, charts and objects. The presence of an `eyeline`
record enables scene-level enforcement: a cut with `space.line`, `pov`, `ots` or `reaction`
then requires it, except a neutral bridge or an object/data/editorial explanation. A
movement-only axis can use `{ mode: "none", reason: "The axis follows the cart, no gaze" }`.
An old scene with no eyeline records gets warnings, not an automatic migration. Explicit
malformed records always fail. The story draft defers missing records and relational errors
until camera planning; full checks block them. A warning is not evidence of visual approval.

| Mode | Required in addition to mode | Meaning |
|---|---|---|
| `look` | subject, target, horizontal, vertical, targetDistance | actor looks at something |
| `exchange` | look fields + matchShot | reciprocal actors; opposite left/right, up/down or level/level, matching target distance |
| `shared` | look fields + matchShot | same target and horizontal direction; different heights can be valid |
| `pov` | look fields + matchShot | links an earlier look by the POV owner at the same target |
| `reaction` | look fields + matchShot | links an earlier POV by that owner at that target |
| `lens` | subject | looks into the lens; optional horizontal must be center, optional target must be camera |
| `withhold` / `intentional` | look fields + reason | delays the answer / deliberately breaks the gaze pattern |
| `none` | reason only | no gaze relationship applies |

`horizontal`: left / center / right. `vertical`: up / level / down.
`targetDistance`: near / medium / far describes actor-to-target distance, never camera
size. `subject` and `target` are stable actor/object identifiers, not display-side labels.
`matchShot` is another 1-based playback shot in the same scene. Existing and upserted
records use positions before insert/remove; inserted records use final positions. MCP
remaps surviving references and refuses a removed target until its relation is updated in
the same patch. Whole-board replacement uses its own final positions.

`marker` is optional: for filmed shots name a visible mark at the absent partner's eye
height. The script prints that instruction, or a generic eye-height marker instruction.
A POV without a later linked reaction warns: retain it when the missing face is intentional.
A POV does not require hands to be visible. Review gaze against the actual paired source
images and boundary playback; metadata cannot measure pupils or prove target distance.

### Depth of field (`shot.depth`, L11)

The shared geography lives in `directionDefaults.continuity`. A gateway H3 call for one unpaired shot is not sent it or `axis`, because it draws everyone they name; state what that shot needs on the shot. A local prop or action change goes in `shot.videoDesign.continuity`. When blocking establishes a new layout, set `shot.space.continuity` on the shot where it changes. Later shots inherit the new layout.

Omit `shot.depth` by default, including on live-action close-ups. No placeholder or reason is needed. Reserve `directionDefaults.depthPolicy` for a shared optical choice. When a reveal or simultaneous reading of details depends on focus, name the actual sharp subject in `depth.focus` for shallow focus or list the sharp planes front to back in `depth.planes` for deep focus. Two people at the same distance can share a shallow plane. For moderate depth, give either one `focus` covering the action or two to three distinct `planes` in near-to-far order. `reads` is an optional editorial count. Flat graphics can omit optical direction. A still-camera focus mask uses shallow focus.

For example, use `{mode:'moderate', planes:['the offered palm','the faltering smile'], planeIds:['palm','host']}` when the viewer must see both during a greeting. Omit the optional IDs until you can locate those targets in the set. Use `{mode:'deep', planes:['the palm','the smile','the witness in the doorway']}` when the witness matters too. A framing label such as “medium shot” has no focal distance. Put the size in `shot.size`. Each guide can refine its own instant with `imageDirection.focus`, either a detail or a near-to-far list. A rack can settle on several readable details. Keep the first still free of the instructions for later moments.

Choose the shot's depth from `feel`, `info` and the staged distances. For suspense where the viewer sees a threat before the character does, keep the character in the foreground and the doorway in the background readable together. For suspense where the discovery is shared, open with the character's eyes sharp and the doorway soft. Move focus to the doorway when the character turns at the latch click, then hold long enough to read what appeared. If an unoccupied chair carries the feeling of loss, keep it readable with the character. If a small reaction carries the feeling, let the surroundings soften. Put the concrete viewing reason in `depth.reason` and include the sharp subjects in the opening or landing image direction.

Use `shot_icons.focus` for the initial subject, destination and trigger of a focus pull. `shot_icons.optics` can record focal length in millimetres, aperture as an f-number and focus distance in metres. Use `directionDefaults.soundPerspective` for the scene and `shot_icons.soundPerspective` for a shot adjustment, stored in `sound.perspective`. Legacy `depth.sound` is read as a listening choice.

### Axis crossings and 30° coverage

`shot.lineCrossing` belongs on the first shot from a new side of an existing axis. It is
`{ method, from, to, reason }`, where `method` is `camera_move`, `subject_move`, `neutral`, or
`intentional`. A `neutral` crossing also names `bridgeShot`; that shot sits in the same scene
between the last shot on the old side and this one, has `lineNeutral: true` and no `space.line`.
The checker compares `from` and `to` with the locked lines, so a bare flip cannot pass.
Deliberate crossings are capped at two in one episode.

`shot.coverage.azimuth` is the horizontal bearing from 0 to 180 degrees inside the selected side
of the axis. It is not `shot.angle`, which only records camera height. Two adjacent picture shots
in one scene that change size by fewer than two ranks need azimuths at least 30 degrees apart, or
the incoming shot names `coverage.action` for the visible action that hides the cut. The rule
re-films one subject: `two`·`three`·`ots`·`pov`·`back`·`cutaway`·`reaction` have no rank and are
outside it, and a shot whose `lineCrossing` passes its checks is its own escape. The full check
reports a missing or insufficient record as a warning (`structure-contract.js`); the story pass
(`draft` on `storyboard_apply` and `storyboard_check`) defers it until camera work.

produce runs fine on an old `scenes.js` without `space`. The check strip warns; camera mode
scores the gap; image mode compares the PNG to `layout` and `facing` when they are written.

Banned in `layout` · `facing` · `line` · `light` and in `bgPrompt` — the assembler exits 1 on
them anywhere in the assembled prompt, the `--scene`·`--mood`·`--exclude` text included:

- camera-inference — `left view of`, `right view of`, `front view of`, `back view of`
- allocentric — `from the car's right door`, `from X's left`, `to her right`, `on its left`
- metric distance — `1.5 m`, `3 meters`, `three meters away` (distance is `shot.size`)

### Character reference (`visual.character`)

```js
character: "claude"                  // one character on screen
character: ["mouse", "claude"]       // two — array order is reference weight, so the shot's subject goes first
character: null                      // nobody from the channel cast is on screen

character: [                         // an entry may carry its jurisdiction instead of being a bare id
  { id: "mouse",  scope: "controls the helmet and body only" },
  { id: "claude", scope: "appears only in the last second, and its face never transfers to anyone else" }
]
```

`shot_characters` writes this field in the storyboard's second step, after every shot story.

**Character reference slots.** `visual.character` accepts up to four cast IDs. Production GenAI scenes reserve two character images for speakers first, then visible leads including silent performers. Send each selected face before adding a sheet or a back view. The opening picture carries the remaining people. The writer reports a third pinned speaker and keeps the scene together. Clothing and prop references count toward the same four subject slots. Only subjects 1 and 2 can carry voice samples.

**People in the frame (user directive, 2026-11-17).** `shot_characters` also writes
`visual.bystanders` — up to two cast ids seen without an on-screen line, four of the cast in a
shot at most — and `visual.extras`, one English description of unnamed people ("six children in
orange bibs chasing a ball"). `shot_image` adds each bystander's face and front panels as
`role:"bystander", use:"image"` references and writes the extras into the image prompt; when the
saved image model has no room, the bystander panels give way before the place or the two
characters. The video call references no extras, and a bystander only where the scene declares a
reference picture for them on a route that takes a silent face (gateway H3, a staged action scene
or a shot's own call on a shot-video board): the start image carries them and the compiled
video prompt says they stay in the frame without speaking. A bystander who has an on-screen line
is refused (`shot_bystander_speaks`); the speaker belongs in `visual.character`.

**`scope` is the reference's jurisdiction** — one clause saying what that reference governs, and
where it may appear. It exists because a reference leaks: hand over a character sheet and the
studio backdrop can come along with it, or the one face in the reference set gets lent to a
second figure in the frame (`video-model-selection.md` §positive locks). produce copies the
clause into the call's reference list, so it is written here rather than invented at generation
time. A bare id is still valid and stays the normal case — write `scope` when the shot hands
over more than one reference, when a one-shot extra shares the frame with a referenced
character, or when a location reference should control only the sky, the water, the walls.
**The check strip warns when a generated clip carries two or more references and none of them
is scoped** — one reference alone has nothing to leak into.

On a story-first board the id must be a `storyboard/cast.json` member, and its references are
the sheet panels its `panels.json` registers: one character sends face, front and back; two send
each face, then each front for `shot_image`, while a video call sends one sheet per character (`video-model-selection.md` §The character panels). GenAI video uses at most two pictures for the entire scene — the storyboard says **who is on screen**, not which panel. An older
board without a cast resolves the id against `PRODUCTION.cast` first, then the channel panels
(`resolve-asset.py <channel dir> character <id>` → `assets/characters/<id>/`).

Writing it buys two things — produce attaches the reference images without re-reading the scene
text, and storyboard.html can show the cast with the
shots each one appears in, and each shot's `scope` under them.

### Clip audio (`visual.audio`)

```js
audio: "quiet studio room tone with a faint fabric rustle, no music, no speech"
```

One sentence saying what that clip sounds like. **Write it on every shot that becomes a generated
video** — the same three the camera slots cover (`broll`, a motion-background scene, a `quote`
speech clip). produce appends it to the call as `Audio: <this sentence>.`

Leave it out and the engine decides for itself, which means invented speech and invented
music arriving under a line the TTS is already speaking. Naming the room tone and saying what
isn't there is what keeps that stretch clear for the voice — and unlike picture prompts, where a
negative noun in the body draws the thing (measured 4 out of 4), the exclusion belongs **in this
sentence**: `no music, no speech` is the established wording (produce §b-roll).

What to write depends on whether the clip's own sound survives the build:

| The shot | What its audio does | What to write |
|---|---|---|
| `broll` | kept — `narration` is empty and the clip's own sound plays (absolute rule 9) | what the viewer should hear: room tone, one texture, no speech |
| motion background (`visual.video`) | discarded — TTS and BGM carry on over it | write it anyway; the model composes a calmer clip when it isn't left to invent a soundtrack |
| `quote` speech clip | the character speaking is the point | what is heard besides the voice — the room, and nothing else |

### Video prompts and generation requests

The board records scene and shot attributes. When video is requested, `video_plan` reads the current board and composes the scene for the selected model and operation. Its request and approval retain the exact prompt. A matching saved request appears on the scene review. An older board can contain historical `visual.prompt`, `visual.video.prompt`, `visual.clip.prompt` or `videoDirection.promptDrafts`. Record reusable changes as attributes. Save an exact wording edit in `videoDirection.prompt`. Each scene supplies one production prompt. Use `story_scene.split` only when the user requests a change to the story’s scene boundaries.

### Music cues (`window.MUSIC` · `sound`)

**Timeline scoring for new work.** Plan the musical role in the storyboard, prepare/reuse
the cue files, and add music after the picture edit has established the actual shot clock.
`window.MUSIC.$timeline` is an explicit list of music spans. It replaces the opening default
bed and shot-level `sound.cue` / `sound.musicGain`; omit it to retain the legacy path below.
An empty list leaves the post-production music track empty. Dialogue, H3 background music and scene sounds can play in the selected footage.

```js
window.MUSIC = {
  piano: { asset: "parting-theme", reason: "the listener accepts the separation" },
  $timeline: [{
    id: "parting", cue: "piano",
    start: { shotId: "s0003", atSeconds: 0.8 },
    end: { shotId: "s0005", atSeconds: "end" },
    fadeInSeconds: 0.4, fadeOutSeconds: 1,
    gain: [{ atSeconds: 0, gainDb: -6 }, { atSeconds: 2, gainDb: 0 }]
  }]
};
```

This starts the file at source time zero **0.8 seconds into s0003**, continues through
s0004 without restarting, and ends at the actual end of s0005. Gaps between spans contain
no score. Anchors use stable shot IDs; numeric `atSeconds` counts from the rendered shot
start and `"end"` follows its actual end. Times/fades use whole milliseconds. Gain points
start at zero, are relative to the entire span and hold their last value across cuts.
Each span owns its fades; the legacy opening fade, hook attenuation and ending music fade
are not added. Ducking, optional EQ and music-only drop/silence windows still apply.
Overlapping spans mix together, allowing explicitly authored crossfades. Fade lengths must
fit without overlapping within one span. Match each fade/curve to the selected take.

**`sourceStartSeconds`** (optional, whole milliseconds) starts the cue that far into its file
instead of at zero. Use it to skip a quiet opening on a short span, or to play a later section
of one motif in a later scene. A point that leaves less than half a second of the file is an error; a cue with less
audio after that point than the span needs loops, and the build report says so.

**Each scene's decision lives on the scene.** `story_music` writes
`STRUCTURE.scenes[].music = { decision: "score" | "native" | "none", reason, span?, spans? }` together with the
span it describes, where `span` is the `$timeline` id. A scene on a story-first board without
it is `undecided`: the review page, `storyboard_read.musicSpotting` and the
build report name those scenes, and a scene whose decision the timeline contradicts is a
`mismatch`. Undecided scenes without a cue are reported and remain dry. Assembly refuses
a score that contradicts a scene decision.

`compile-sound-plan.js` writes `music-timeline.json` with resolved cue files. After picture
assembly, `music-timeline.js` resolves anchors against `work/edit-timeline.tsv` at the actual
FPS, renders `work/bed.wav`, and records `work/music-timeline-resolved.json` with spans and
`not_reviewed`. It never infers an event from pixels or words: observe the accepted take,
then set its offset. Missing/repeated IDs, missing rendered cards, offsets outside actual
shots, reversed spans and curves beyond their actual span fail before replacing the bed.
Only rendered cards are supported; separately spliced b-roll/outro and build-screencast
do not consume this contract. Plan music after those insertions only when their assembly
route gains an explicit final clock. Never claim their timing is covered by this renderer.
Cues shorter than the span use the existing seamless-loop renderer; prepare sufficient
music or an intentional loop, and do not silently generate another paid take.
A named beat from `story_music` stores its trigger and reason on the span and its ID in
`scene.music.spans`. Its measured entry and release may leave most of the scene dry.
A selected Lyria recording includes `provider:"lyria"` and `model` alongside `songId`, the storyboard-relative `file` and its
`sha256` to that cue. Review the chosen excerpt over picture and dialogue before delivery.

A cue for this episode is `{ identity: { roles, motifSubject?, worldSource? }, direction, lyrics?, reason }`.
`roles` holds `underscore`, `leitmotif`, `ostinato`, `feature` or `stinger`. `direction` holds one or
more of `style`, `instruments`, `tempo`, `mood`, `shape`, `dialogueSpace` and `vocal`, in English.
`lyrics` are the words of a sung cue, in the language they are sung in, and `vocal` describes who
sings them. A `feature` or sung span that covers no spoken line plays in front (`BGM_FRONT_SEP`).


Each scene on a story-first board decides its own music (`score`, `none`, or historical `native`)
and defines episode-specific cues with a concrete `direction.style` and instrumentation rather
than reusing one generic bed across the episode. Legacy `prompt` / `prompts` cues below remain
supported for historical boards:

```js
window.MUSIC = {
  $mix: {                               // optional; omit the whole block for today's builder defaults
    targetLufs: -14, truePeakDbtp: -1, // project delivery values, not a published YouTube upload spec
    bedSeparationLu: 10, minimumSeparationLu: 4,
    maximumSeparationLu: 20,           // a timeline span resting further under the speech is reported as too quiet
    ambienceSeparationLu: 15,          // room tone under the speech (amb.tsv)
    cueCrossfadeSeconds: 2,
    hook: { attenuationLu: 6, releaseSeconds: 2 },
    ducking: { ratio: 8, attackMs: 20, releaseMs: 250, threshold: 0.02, mix: 1, lookaheadMs: 0 },
    endingFadeSeconds: 2.2,
    silenceRampSeconds: 0.3
  },
  // Historical prompt-only cues (new episode cues use identity + direction in story_music):
  base:  { prompt: "dry upright-bass jazz trio with brushed snare, crisp acoustic focus", bpm: 108,
           reason: "keeps the street-market exchange brisk until the ledger turns up" },
  tense: { prompt: "tight 1980s analog synth pulse with dry drum machine, darker harmony", bpm: 120,
           reason: "the chase: one cue across scenes 4–6, building to the catch" },
  close: { asset: "reflect" }            // a channel asset instead of a generated cue
};
```

Each key names a cue. For new music, write the role and direction in `story_music`. Prepare the music brief with `music_plan`, send it to Google Lyria and attach the selected download with its interaction ID and SHA-256. `asset` skips generation and
uses a channel bed instead — the id `resolve-asset.py <channel dir> bgm <id>` resolves, which is
`assets/audio/bgm/<id>.wav`. produce works out how long each cue has to run from the shots that use
it; don't write a length.

**Historical Lyria cues** can contain a weighted blend:

```js
tense: { prompts: [{ text: "tight analog bass pulse with brushed percussion", weight: 1.0 },
                   { text: "muted brass swell, tighter rhythm", weight: 1.5 }],
         bpm: 120, density: 0.4, brightness: 0.4 }
```

Each entry is `{ text, weight }`; weight is any non-zero number, 1.0 is the vendor's starting point
and only the ratios matter. Archived plans store weights in `args.prompts` and synthesis controls in `args.config`. Two cues that share their text and differ only in
weights and density move less at the crossfade than two written from scratch — that is how a body
cue and its tenser variant come from one material. A cue carries `prompt` or `prompts`, not both;
a cue with neither and no `asset` is an error (`check-scenes.js`).

**`reason` is the spotting note** — one sentence on what the cue does for the story. It is
optional, the review page shows it beside the cue name, and produce does not send it to the
music model.

**`base` is optional.** With only `{ tense: … }` the episode still opens on the channel's shared
bed and switches at the first shot that asks for `tense`.

Per shot:

```js
sound: {
  cue:  "tense",    // the bed changes to this cue here and stays until another shot changes it
  musicGain: [{ atSeconds: 0, gainDb: -6 }, { atSeconds: 2, gainDb: 0 }],
  drop: false,      // true = the bed goes silent under this shot (0.30s ramp, not a cut)
  sfx:  "whoosh-soft",  // a key in window.SFX (or a channel sfx catalog id), heard at the shot's first frame (§sound effects)
  ambience: "room-office", // a loop in window.SFX — the room tone starts here and holds until a shot names another or ends it with null
  effects: [             // optional timed effects; sound.sfx remains the one-effect-at-the-cut shorthand
    { sfx: "whoosh-soft", atSeconds: 0.35, intensity: "subtle" }
  ],
  silence: [             // music only; narration and room tone keep playing
    { startSeconds: 2.4, endSeconds: 3.1, scope: "music" }
  ]
}
```

`sound` stays a **shot field** on narrated `cover` · `points` · `quote` cards. There is no scene
default and nothing inherits onto `broll` or `outro`. Every `atSeconds`, `startSeconds` and
`endSeconds` is measured from that shot's first frame; a value outside the shot is an error.
When adding `effects` or `silence` to an existing `sound` object, merge the new members and keep
its `sfx`, `cue`, `drop` and `ambience` values unless the storyboard intentionally changes them.
`effects[].sfx` uses the same logical id as the legacy `sound.sfx`: a key in `window.SFX`, or a
channel SFX catalog id when the book is absent. It does not introduce `sfxId`, a file path or a URL.
Likewise, music continues to use cue names and each cue's existing `asset` id. The local asset catalog stores file paths and rights metadata; the board stores design
and logical ids only.

`window.MUSIC.$mix` is reserved metadata, not a cue. Every member is optional. Omitted values take
the builder's existing defaults, and omitting `$mix` entirely leaves a legacy board on its old
manifest and mix path. `targetLufs` and `truePeakDbtp` are this project's delivery values; YouTube's
public help describes Stable volume but does not publish a numeric upload target. `bedSeparationLu`
sets the music below measured narration; `minimumSeparationLu` is a speech-time review warning, never an execution gate.
`maximumSeparationLu` (`BGM_SEP_MAX`, 20 by default) is the review line on the other side: after the
timeline bed is rendered, each span is measured before ducking, and one resting further under the
speech than this is reported with its distance. It is our practice, not a published figure.
`ambienceSeparationLu` does the same for the room-tone bed (`AMB_SEP`, 15 by default), which is laid
once and never ducked.

Numeric bounds and environment mappings live in
[`sound-mix-contract.js`](../../produce/references/sound-mix-contract.js), shared by the
storyboard checker and sound compiler. The compiler rejects out-of-range values before writing
manifests. Seconds use whole milliseconds (at most three decimal places), matching the builder's
cue-span precision and avoiding crossfades shorter than an audio sample. Zero `cueCrossfadeSeconds` concatenates cues, zero `endingFadeSeconds` disables the
ending fade, zero `silenceRampSeconds` makes a hard mute window, and zero
`hook.releaseSeconds` disables hook attenuation. Omitting these settings preserves the builder's
existing defaults. Bed and ambience separation are gain targets; measured speech-to-bed separation
is reported against the requested review threshold after mixing.

`drop` carries the same card restriction the silence window carries — `broll` and `outro` are
refused. An outro drop put in to clear room for the brand sting used to spend one of the two
reversal places below.

`sound.musicGain` is an optional, shot-relative array of `{atSeconds, gainDb}` points.
It starts at zero seconds, increases strictly in time (whole milliseconds), and stays inside
both the planned and actual rendered duration. Gain spans -60 to +12 dB relative to the
measured bed. The builder interpolates linearly in dB, holds the last point to the shot end,
and resets to 0 dB on the next shot. Match endpoints across adjacent shots to avoid a jump.
It affects music only, before ducking; silence/drop still wins. Use it for an entrance,
a restrained explanation or a swell after speech. It does not separate instruments.
Only narrated cards support it; b-roll and outro keep their separate audio paths.

`ducking.threshold` controls detector sensitivity (linear amplitude, 0.001–1).
`ducking.mix` blends compressed and dry bed (0–1); 0 disables ducking, 1 is legacy full wet.
`ducking.lookaheadMs` (0–500) advances only the detector, never the voice or picture.
These controls do not recognize sentences; use an authored curve across a deliberate pause.
Legacy settings remain unchanged. For a new dialogue-heavy drama, compare ratio 3,
releaseMs 600, lookaheadMs 120 and mix 0.7 against the legacy mix; these are listening
starting points, not standards or guaranteed attenuation depths.

**Reversal places are a short's budget of two.** A shot with `drop: true`, or one carrying any
`silence` window, is one reversal place, and `check-scenes.js` reports a third **on a short**.
Long-form carries no reversal ceiling — the KB sentence this comes from is about shorts
("avoid more than two in the same Short"), and a 10-minute episode has room for more (decision 2026-10-02). The unit is the
shot, so a card that both drops the bed and empties a window still counts once. Impacts are not
counted — `sound.effects` holds every effect and nothing marks which one is the reversal — so
"two drops and six impacts" passes this check and meets the one-per-10s density warning instead.

**Audio rights travel with the cue.** A cue or `window.SFX` entry that fetches a file (`asset`)
carries `license`, the same nine-field record a stock clip carries (§stock material), validated by
the same `checkLicense`. A cue that generates its file (`prompt` / `prompts`) carries
`provenance: { tool, prompt, generatedAt, plan }` instead — the generator, the prompt it was given,
the date (the same prompt gives a different result another day) and the account tier the download
happened under. A missing record is a warning today; a malformed one is an error. **Creator Music
is refused on a 9:16 board** — that license is licensed for long-form only.

- **`cue` names a key in `window.MUSIC`.** A name that isn't there is an error, not a new cue.
- **Omitting `sound` carries the previous bed.** Only write a cue where it changes.
- **Don't put `cue` and `drop` on the same shot** — the incoming cue would fade in muted, so the
  change lands on the following shot, where nobody planned it.
- **A drop is louder than a hit.** Spend it on the one line the episode is about. Two drops in a
  45-second short and neither reads.
- **Change the cue where the episode turns**, not on a timer — out of the hook into the body, into
  the close. Usually once in a short, often not at all.
- **On a story arc the drop goes on the turn.** The music goes out at the peak, and the turn is
  the peak; the result is where it comes back (scenario-craft §7). storyboard.html warns when a
  story arc's drop sits anywhere else.
- **The hook is quieter without a cue.** `build-reel.sh` holds the bed a further `BGM_HOOK_LU`
  (6) under the resting level while card 0 runs and ramps back over 2 s from the start of card 1,
  on the one-bed path too. A quiet opening needs no drone cue and no `sound.drop` on the cover —
  spend the drop on the line the episode is about.
- **A timed effect uses `effects[]`.** `intensity` is `subtle` (10 LU below voice), `normal`
  (6 LU) or `strong` (3 LU); `separationLu` may state the exact 0–30 LU distance and overrides
  that mapping. These are production defaults, not platform standards. More than one effect may
  share a shot, but every id still resolves through `window.SFX` or the channel catalog.
- **A silence window mutes music only.** `scope:"music"` is the only value. Full digital silence
  would also erase narration and room tone, so it is not a storyboard field. Use `sound.drop:true`
  for the whole narrated shot and `sound.silence[]` for a shorter shot-relative window.

**Placing cues on a story board (craft, 2026-10-31).** Film scoring gives each unit its own job:
the episode and the sequence carry the theme and the arc, a beat inside a scene decides where a
cue starts and stops, and the shot is where an accent lands. The sources are practitioner guides
and glossaries ([research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-10-31-bgm-cue-units/index.html)), so read
these as working practice, as in bgm-scoring §3. On a story-v2 board:

- **On a board the story tools started, `story_music` records the decision.** Every scene gets
  `score`, `native` (gateway H3) or `none` with a reason (storyboard §3 Music spotting); the points below say where.
- **One cue per `story_sequence` by default.** Write the `sound.cue` on the sequence's first
  shot. A chase, montage or climax that runs across scenes stays on that one cue.
- **Change or drop where the sequence's `question` turns.** That is the scene whose `turn` flips
  it, on the shot where the turn becomes visible. A new place is not a new cue.
- **Creep in on a beat inside a shot.** Change the cue on that shot and start `sound.musicGain`
  low (−20 dB), reaching 0 dB at the beat's `atSeconds`.
- **Pre-lap.** For the next scene's music to arrive early, put its cue on the last shot of the
  outgoing scene.
- **Leave unnoticed.** Start `sound.silence[]` where a loud effect (`sound.effects[].atSeconds`)
  or a gap between lines covers the exit.
- **Hit points.** A generated bed is not composed to picture, so there is no tempo map or click
  track. An accent on a cut is an effect at the cut or a `musicGain` swell after the line.
- **Background music.** New H3 soundtracks carry native speech and location sound. Use `score` for a separate Lyria cue or `none` to leave the scene dry. A scene may use `native` to keep music in a previously generated take.
  unless the sound names music on purpose, such as a radio in the scene.

The review page draws the cue lane under each sequence and scene heading and marks the shots
that change, drop or empty the bed.

### Sound effects (`window.SFX` · `sound.effects`)

Describe diegetic sound with the action that makes it. An audio-capable video request
can render it in the clip. A separate effect is an audience cue with
`sound.effects[].audience.intent`, a visible trigger and a catalog asset. Use
Google Lyria for an original [audience-only effect](#audience-only-effects). Place the cue
against the chosen picture and record its timing basis.

Legacy `sound.sfx` and untagged post effects are retained as board metadata. They
have no playback effect. A generated clip supplies its own room tone when available.
A still card can name an existing loop as `sound.ambience`; it holds until changed,
stopped with `null`, or interrupted by a generated clip.

### Cut length (`duration`) — decided by what the cut is for

Time what the viewer must see and hear: ordered speech turns, independently timed actions,
necessary reactions and intentional silence. Concurrent movement runs under speech instead
of adding another full block. End after the consequence is readable. No purpose category,
shot size, mood or long-take label supplies a minimum duration or wide-to-close ratio.

Before requesting generation, walk through the complete scene and compare neighbouring
shots. Merge redundant setup/continuation cuts; split when a new view earns the attention
change. If the performance exceeds the selected adapter's limit, shorten redundant wording
or split at an actual turn. Never accelerate all speech to fit an arbitrary clip length.

`duration` is the authored edit length, not a measured performance. Label estimates until
actual speech or media exist. Existing assembly preserves that edit length to avoid cutting
independent action or intentional silence; revising an overlong plan requires updating
`duration` itself. Ask the adapter for the shortest supported length that covers the revised
performance and trim only unused source coverage. Provider minimums are transport limits,
not a reason to lengthen the storyboard. Read current limits from `video_catalog`.

### Motion background (`visual.video`) — a scene background from image to video

**Seedance model selection** — store `modelPurpose` (`standard`, `complex-motion`,
`reference` or `fixed-voice`),
`modelReason`, `realFaceInput`, optional exact `model`, and
`resolution` beside the clip prompt; `modelReason` is optional. A motion background chooses its
model per cut. `PRODUCTION.videoModel` records the default or `model:"mixed"`. Reference panels select 2.0 (2.5 above
nine images); fixed reference voice selects 2.5 on b-roll/speaking slots only. Reference paths are `referenceImagePaths` and
`referenceAudioPaths`, relative to this storyboard directory or absolute. A source still
alone stays on image-to-video. The full contract is produce `video-model-selection.md`
§Seedance per-cut selection. Check-scenes validates it and cost-preview returns the exact
resolved generation settings.

Keep review movies local. Follow [action references by model](action-direction.md#action-references-by-model) for H3 change pictures and dedicated Blender cuboid motion clips on premium routes.
A local `visual.video.previz` record keeps the renderer, clip, first frame, SHA-256,
fps, seconds and camera movement. Use `handoff: "local"`. Legacy records remain
readable. See [local review](blender-previz.md#6-local-review).

The following action hook uses a finished opening image.

```js
video: {
  engine: "seedance", modelPurpose: "complex-motion",
  modelReason: "The masked adult catches a falling box and passes it to another adult in one continuous move",
  realFaceInput: false, resolution: "1080p",
  prompt: "…", clip: ".work/motion/motion-i0.mp4"
}
```

Use the same fields in `visual` for b-roll and `visual.clip` for speaking clips.
For a photoreal face on Seedance 2.x, link the character's sheet panel and set
`realFaceInput:true`. The plugin resolves the reviewed portrait before sending the video.
Gemini Developer API Veo previews, the legacy `omni` engine and Seedance 1.x left the plugin on
2026-10-31 because none takes a voice reference; a slot naming one fails as
`video_engine_unsupported`, and its existing clip stays reusable under `visual.reuse`.

```js
{
  type: "points",
  bullets: [ … ], footnote: "",
  duration: 8,                        // one playthrough of the clip covers the scene — seedance 4–15s (2.0 grades) / 4–30s (2.5) on the previz route
  narration: [ {tts, sub}, … ],       // kept — unlike b-roll, only the background moves while you talk
  visual: {
    picture: "ai-video", overlay: "none",   // nothing is drawn over the clip
    bg: "images/scene-3.png",         // the source still — made with the saved image model in the episode's style preset (§broll source clause)
    bgPrompt: "…",
    video: {
      clip: ".work/motion/motion-i2.mp4"   // produce output record — motion-i<scene index>.mp4
    },
    camera: { movement: "dolly in", speed: "slow", framing: "chest-up", end: "subject centred" }   // slow · steady · fast on a generated shot
  }
}
```

This takes the image the storyboard already showed, **makes a video from it as a parameter, and
lays it under the scene** — and nothing goes on top of it: no caption, title or subtitle
(CLAUDE.md §Nothing is drawn over video; produce 2026-10-17). Text the viewer must read belongs
on its own authored screen.

**The storyboard picks the planned route, and produce validates it** — the route is
deterministic from facts the storyboard already writes (who is in the source, whether the slot
uses its sound, the duration), so this slot's default is a silent Seedance (`visual.engine`
overrides — the decision table's source of truth is produce
`references/video-model-selection.md`, order face → sound → grid). Write into the plan the
facts the validation needs — **whether there's a face in the source and, if so, whether it's
an adult**. Link each photoreal face to its character's portrait. If the account lacks the
entitlement needed to register that portrait, preserve the approved cut and report the error.

The generation request reads the four camera slots, subject action and sound. The selected adapter sets the available controls and timing grid.

**A change of state inside the clip carries its own duration** — armour snapping on, a light
coming up, a door closing. Write it as "in under half a second" or "over two seconds"; left
open, the engine spreads the change across the whole clip and it stops reading as an event. The
ban just above is on the clip's *length* — that stays `duration`; how long a change inside the
clip takes is the one number that does belong in the prompt body. And
**if a prop has to be readable, spell the words out** — the exact three lines on the notepad,
the exact label on the box — and hold the shot long enough to read them (about 2 s for a short
line). Anything vaguer and the model fills the surface with squiggles that pass at speed and
read as slop the moment anyone pauses. Text for the viewer goes
on its own authored screen; this is about words that live inside the picture.

- **When to use it**: on a short, **the cover when its scene uses generated video** (or when a
  channel explicitly turns `hook_video` on) — and **any cut where the movement itself is the content**, with the
  reason written in `visual.why`. A place to show only the picture with nothing said is
  `broll` (spliced between scenes); **when the background has to move while you talk, that's
  a motion background**. Every other spoken beat is a still under its camera move (the still
  lane — one still per cut, `maxStaticGroundSeconds` as the guide, a longer cut swaps the still
  per sentence with `narration[].img`) or an HTML motion slide, and the channel's true-motion
  floor and still-run limits still have to be met. Video buys cost and seam risk; the saved
  render ratio's band and the per-episode `videoBudgetUsd` are the ceiling.
- **Start from the shot's `feel`, not from "this scene is heavy, so push the camera in"** — read
  the directing-grammar §5 row for that feel and take its move; the picture (`bgPrompt`), the
  size and the angle carry the tone, the move supports it (a move on its own didn't change
  what viewers felt — p=.84, camera research §07 — what it raised was immersion, on cuts whose
  character wasn't set yet). So spend moves **where the character isn't set yet — openings and
  transitions** — and when the tone is wrong, fix `bgPrompt`, size or angle before the move.
- **Mixing movement into the middle scenes is favorable in itself** — a run of still cuts is a
  scroll-past signal (skip-rate measurement, 2026-08-15). The channel policy decides which
  motion kinds satisfy its floor. A Ken Burns move, caption change, or still swap can improve a
  still cut but never counts as true motion. Code-rendered animation counts only when
  `motion-slide` appears in `allowedKinds`. A generated motion background is bought only when
  the approved plan calls for one and **the movement itself is the content**.
- **On a baseline episode right after a format overhaul, change one variable only** — piling a
  generated-video promotion onto the first episode that applies the hook contract and structure revision
  makes the next set of metrics unable to separate what worked (the same logic as cost-tiers
  §promotion freeze — that one is the unattended loop, this one is human planning). Experiment
  one slot at a time once the baseline is set.
- **The combined generated-video ceiling** is the saved render ratio's band (`PRODUCTION.mode`
  with `renderRatioVersion: 1`, production-mode.md) and, when the channel profile declares one,
  `generated_video_max`. The ratio is a planning target and the cost ceiling: the band's upper
  bound and the budget are enforced, the lower bound is not — fewer generated cuts than the
  target is reported, never padded with video. Count b-roll slots + motion-background scenes
  together; quote speech clips do not count. Going over the ceiling gets a red badge from the
  `storyboard.html` check strip.
- **On any scene the cut plan routes to video** — since 2026-09-06 the cover goes through the
  same scene-medium choice as the rest of the board (§cover), and a channel's `hook_video` may require
  it; before that (2026-08-15) a video cover needed a per-episode user directive. For quote,
  `clip` plays that role. **Nothing is drawn over the clip** — no title, hero stat or caption
  (CLAUDE.md §Nothing is drawn over video): a video cover's title lives in the thumbnail still
  and the platform text, a figure the viewer must read gets its own authored screen, and
  generated video isn't trusted with text inside the picture either (absolute rule 10). If you
  leave the narration empty, that stretch **uses the clip's own audio** (the same behavior as
  absolute rule 9).
- **Narration is kept** — absolute rule 9 (use the video's audio, no narration) is
  about b-roll **splice stretches**. For a motion background the builder uses only the video
  track, so the clip's audio is discarded and TTS and BGM carry on; the delivered video has no
  subtitles, and a subtitle file is a sidecar made only on request.
- **Not combined with per-line illustrations (`narration[].img`)** — a motion background lays one
  video across the whole scene, so per-segment background swapping can't hold. To turn an illustration-mode scene into video, use the single representative
  illustration (`visual.bg`) as the source.
- Keep `duration` inside one clip — Seedance makes only as many seconds as you ask and bills that much, but
  the 2.0 grades take **4–15s** and 2.5 **4–30s** (server-validated), and the check strip warns past the
  route's cap. Measure the speech and action timing (storyboard SKILL §5). If the scene exceeds the route’s cap, report the required duration and any compatible whole-scene operation. The builder refuses a clip shorter than its window; it never loops or freezes one.
- The plan check is the same as b-roll's (absolute rule 13) — go through the rule's list
  yourself before calling the video adapter; the plan-mode delegation of 0.49 is not part of the flow.

### broll — a generated-video stretch (reference only) · spliced between scenes

```js
{
  type: "broll",
  after: 0,                          // spliced in after this scene index (the opening b-roll goes after the cover = 0)
  narration: [],                     // has to be empty — produce absolute rule 9
  shot: { feel: "attention closing in on the one thing the cover showed", size: "mcu", angle: "eye" },   // b-roll is a shot too — feel first (directing-grammar §5); the strip warns when it is missing
  duration: 4,                       // ★used length★ — from what the cut is for (§cut length); write the reason in the comment
                                     // this is what gets requested
                                     // don't stretch it with a palindrome (the audio plays backwards)
  visual: {
    picture: "ai-video", overlay: "none",
    src: "images/scene-1.png",       // the same file as `SCENES[after]`'s visual.bg — absolute rules 8 and 12
    clip: ".work/broll/broll-a0-mixed.mp4",   // the trim + loudnorm + BGM mix (the original is broll-a0.mp4)
    camera: {                                 // §camera — camera attributes for the generation request
      movement: "dolly in", speed: "slow",    // a generated shot takes slow · steady · fast — `very slow` is the still lane's word
      framing: "chest-up on the subject", end: "subject centred at mid-frame"
    },
    audio: "quiet studio room tone with a faint fabric rustle, no music, no speech",
  }
}
```

The generated-video cap **is set by §motion background's effective channel cap** — b-roll slots
and motion-background scenes count together. On a short a video cover spends one of them, so
what is left is the ceiling for b-roll, and each writes `visual.why` like any generated cut — the opening after the cover (`after: 0`), or
after the body scene where the story's axis turns. On long-form one b-roll is usually the
opening and the other sits where a run of still cuts is dragging.

- **Don't put it in the main manifest** — after the build, `../../produce/references/splice-clip.sh`
  splices it at the `after` scene's end time and pushes the following subtitles by the measured
  insert length. If you used both slots, pass **both clips in one call** (the script sorts and
  processes them by time). Splitting it into two calls makes the second call re-read `reel.mp4`
  and the first splice disappears.
- **Put it at the end of the array** (treated like `outro`). Even though it plays earlier,
  slotting it into the middle of the array shifts the following scenes' indices, so the
  `frame.html?i=<n>` capture URLs and the idx values in `cards.tsv`/`segs.tsv` all fall out of
  step — state PNGs already captured have to be recaptured. The playback position comes from
  `after`, not from array order.
- **The two slots can't share an `after` value** — plugging two clips into the same spot leaves
  the insert order undefined, and splice fails because it would have to cut the piece between
  them to under 0.5s.
- **Don't put one after a `quote` scene** — quote has `visual.bg` as `null` (it uses a speech clip
  or a quotation card), so there's no photo to use as a source. The check also skips the
  comparison when `bg` is missing, so this mistake passes silently — put it only after scenes with
  a background photo (cover, points).
- **`narration` has to be empty.** This stretch uses the audio the video has — laying TTS on top
  makes two sounds fight (produce absolute rule 9). That much time goes without speech, so using
  both slots cuts roughly 8 seconds of information delivery out of the main body. Put them only
  where the episode can afford that loss within the length contract (the total-length band per
  format).
- **Don't use it on the cover.** `after: 0` is **after** the cover. A moving cover is a motion
  background with no title on it (§cover).
- `src` is **the same file as `SCENES[after]`'s `visual.bg`** (absolute rule 12) — the transition
  is the photo the previous scene showed as a still starting to move, so one image does two jobs.
  It is a PNG in the episode's visual-style preset (a photoreal person scene only when the preset
  is photoreal; who is in frame comes from the story and the cast, not from a default
  demographic), and since it's the reference point for reproduction, don't delete it.
- **Make the background of a scene with b-roll attached with the image model saved in
  `.social-flow/models.json`** (model-settings.md) — the same model as every other still; no
  recipe here substitutes another engine. Ask it for a sharp source: a blurry source makes a
  blurry video and wastes the video spend. A still life with no subject that can move is out too
  (absolute rule 11 — the model finds nothing to move and the 8 seconds look like a still frame).
- **Filename convention**: the 8s original is `.work/broll/broll-a<after>.mp4`, the trim + mix is
  `.work/broll/broll-a<after>-mixed.mp4`. Putting `after` in the name keeps the two slots from
  overwriting each other. Older episodes' `cover-broll.mp4` and `cover-broll-mixed.mp4` remain
  valid.
- **Check these scenes and the cover bgPrompt against absolute rule 13's list before any
  generation call** — don't call image or video generation (the saved image and video models,
  through `video_plan`) on a plan that fails a point. The plan-mode delegation of 0.49 is not called.

### outro — a brand close with a next value (reference only)

```js
{ type: "outro", title: "Next up: adding login", sub: "The build continues in the next episode" }
```

- **Don't put it in the main manifest** — the build splices the shared
  `data/<channel>/assets/outro/default.mp4` (or `outro/youtube.mp4` · `outro/instagram.mp4` when
  per-platform). `resolve-asset.py` looks through the catalog, the default path, and the old
  `assets/outro.mp4`. This scene renders only when the outro is first created (build-outro.sh).
- Don't default to wording that asks only for channel behavior, like `"New videos every week"` or
  `"Please subscribe"`. For a serial, say the result they'll get in the next episode; for a one-off,
  say one line of channel value about continuing to solve the same problem. If the shared outro
  video has fixed wording, promise the next result in the main body's last narration instead.
- **The outro never carries the share trigger.** When a board writes `shot.share`, it lives on
  the `beat:"cta"` shot, because a channel can switch the outro off and the forwardable thing
  has to survive that; the field itself is optional (§fields common to every shot). The closing
  meaning works the same way — the outro carries the brand, the `beat:"cta"` shot carries the
  close.
- **On short-form the outro is a channel choice.** `shortform_outro` in `profile.md` front
  matter is `on` (the default when the key is absent) or `off`. With it off, no `type:"outro"`
  entry is written at all, `SB_DOC.outro` is null, and the `beat:"cta"` shot's last frame is
  the file's last frame — plan that frame as the hand-back to the cover. A board with no outro
  scene and a null `SB_DOC.outro` is complete, not unfinished. **Long-form is outside the
  toggle**: `type:"outro"` is where its `cta` beat lands (§playback order) and it always
  renders.

### chapter — long-form chapters (`youtube-long-16x9` only)

**What you write is one string.** Put `chapter: "title"` on the shot that opens the chapter and
you're done; timestamps, the 10-second merge, and the requirement checks are made by the builder
from **measured times**. People don't count seconds — scene lengths are settled in the edit, so
hand-written seconds are guaranteed to be off.

```js
{
  type: "points",
  chapter: "Three ways to check exchange rates",   // the chapter opens at this shot
  scene: 3, sceneSlug: "how-to-check",
  // …
}
```

- **Boundaries open only at a shot start.** So one shot always falls wholly inside one chapter.
  A chapter that cuts a shot in half can't be made.
- **The first chapter has to be 0:00** (a YouTube requirement). Write `chapter` on the cover shot.
- **Count**: 5–10 in the authored lane (45–120s per chapter); the filmed lane needs 3 or more and
  aims for 6–13. The reason no length band applies to the filmed lane is that scenes have no cap
  there — keeping a cap would just move the crowding from 20 seconds to 120.
- **Boundaries under `10 × playback speed` seconds fold into the previous chapter** — 10s at the
  1.0 default, since §7.5 divides every timestamp by that factor and YouTube won't take a gap
  under 10s on the shipped file. If
  fewer than 3 remain after folding, the builder skips making `chapters.txt`.
- **Don't copy `title`.** `title` is the spoken hook that appears on screen ("Wait, why is it doing that?"),
  while the chapter is the search phrase stamped into the description ("Three ways to check exchange
  rates"). Different registers.
- **Each chapter opens with its own one-line mini-hook** — a narration sentence on why this
  chapter matters, before its content starts; and around the 50–70% mark of the episode one
  deliberate re-hook resets the room (a question to the viewer, a tease of the part people
  argue about). Attention decays over 60–90s stretches in long-form, so a chapter that opens
  straight into its content spends its first seconds on viewers already drifting
  (scenario-craft §5 — field-practice grade).

The reason for adding chapters isn't ads — midroll slots are placed in Studio independently of
chapters (`chapter` never appears in the primary source, YouTube's midroll help page). The reason
is **navigation**. Korean long-form gets essentially no automatic chapters (0 across all 59
unauthored episodes · English had 7 of 13, Fisher p≈1.2e-06 measured), so without chapters a
viewer has no way to reach the part they want in a 15-minute video.

### Filmed scenes — clips the user shot themselves (`visual.source: "recording"`)

For a new directed board, keep the supplied clip’s original audio. Put any newly written or revised words on their generated video take with native audio. The narration-over fields below document playback of older boards.

For long-form, **mixing generated and filmed scenes within one episode is the normal path**.
Install screens, running results, and hands-on moments are better actually filmed than drawn,
while background explanation and concept pictures are cheap and fast to generate. Both get used
in one episode.

```js
{
  type: "points",
  scene: 4, sceneSlug: "terminal / day",
  beat: "result",
  shot: { feel: "relief — it really runs", size: "ms", angle: "eye", info: "that one command really runs the whole thing" },
  title: "",                                  // nothing is drawn over a recording (§no text over the recording)
  bullets: [],
  duration: 24,                               // filmed scenes have no cap
  narration: [],                              // empty when using the live voice (the two lanes below)
  visual: {
    picture: "recording",
    source: "recording",
    clip: "footage/s4-run-cli.mp4",          // the user puts the file here
    shot: "the terminal with the command being typed and the result appearing",   // what's visible on screen
    action: "type the command slowly and wait until the whole result is out"      // what you do
  }
}
```

| Field | Required | What |
|---|---|---|
| `source` | ✅ | `"recording"` — this one field is what decides a filmed scene |
| `clip` | ✅ | `footage/s<scene number>-<slug>.mp4` — **the storyboard sets the filename** (below) |
| `shot` | ✅ | One line on what's visible on screen. Becomes the **Screen** item in `script.md` |
| `action` | ✅ | What the user does. Becomes the **Action** item in `script.md` |
| `takeSec` | optional | Target filming length in seconds. Falls back to `duration` |

**People don't pick the filename.** The storyboard sets `footage/s<scene number>-<English slug of
sceneSlug>.mp4`, writes it into `clip`, and prints it as-is into `script.md`. The user only has to
save the filmed file under that name, and produce doesn't have to hunt for files.

**A filmed shot carries `shot.feel`·`size`·`angle` like any other** — they are what `script.md`
prints as Feel · Size (distance) · Angle (reference height) · Sound per shot, so the person holding the camera
knows how far to stand, where the camera sits against the subject's eyes, and whether the room or
the voice leads the sound. `visual.shot` says what is on screen; `shot.size`·`angle` say how it is
framed. The distances, the joint rule, the 180° line and the 30° rule for re-filming are
directing-grammar §7.

#### Where the sound comes from — two lanes

| Lane | `narration` | Sound | Subtitles | When |
|---|---|---|---|---|
| **Live voice** | `[]` (empty) | The clip's own audio | Made from the transcript | Cuts where the user spoke while watching the screen |
| **Narration over** | Segment array | TTS | The segments' `sub` | Laying explanation over a screen filmed in silence |

The live-voice lane is the default — the voice the user demoed with owns that screen, and laying
a synthetic voice over it makes two sounds fight (the same reason as produce absolute rule 9).
The builder puts this card on the **`sync` lane**, skipping silence trimming, speed correction,
and preroll entirely. Any one of those three catching would desync the mouth from the sound.

The narration-over lane is used for the opposite — a cut filmed with only the screen and no
speech (scrolling, waiting for a run, a result screen), where TTS has no sound to collide with.

#### All-live-voice episodes — `window.VOICE = "user"` (the long-form default)

An episode where the user **records every scene's narration in their own voice** says so in
one top-level line. On the mixed lane this is the default — alternating the user's voice with
TTS inside one episode changes the speaker partway through (the same reason produce is barred
from quietly switching TTS engines). An episode covered by TTS happens only when the user
decides on it.

```js
window.VOICE = "user";   // narration on every scene = the user's own voice. Omitted means TTS
```

On such an episode the "live voice = `narration: []`" rule from the two-lane table above does
not apply — **every scene fills `narration`.** Those segments are not a TTS script but **the
sentences to speak** (a recording guide plus the reference for subtitles and alignment), and
they are why script.md carries the lines for every shot. Only the source of the sound differs
per scene.

| Scene | Sound | File |
|---|---|---|
| Filmed scene | the sound the clip already has (sync lane) | `footage/s<scene number>-<slug>.mp4` |
| Generated or slide scene | a separately recorded voice | `voice/s<shot number>.wav` — **shot number = the SCENES array position (from 1)**, the same number script.md uses |

`voice/` sits at the same level as `footage/` (the episode root), and the storyboard decides
the filenames and prints them in script.md — the same rule as the filmed clips.

#### No text over the recording

Nothing is drawn over a filmed clip — no `title`, `bullets`, `footnote` band, no subtitle
(CLAUDE.md §Nothing is drawn over video; produce 2026-10-17). The recording is the whole
picture; what the sound has to say, the narration says, and a figure the viewer must read
goes to its own authored screen before or after the clip. A subtitle file is a separate
sidecar made only on request. The fields may stay in the shot for the approval page and
script.md; leave them empty on a filmed scene.

#### Don't film in portrait

Long-form is 16:9. A portrait clip gets center-cropped, losing most of the frame, and the builder
stops with `STRICT_DIM=1` **before the first ffmpeg** (the landscape preset's default). This fact
is written at the top of `script.md`'s filming rules — learning it after filming everything means
filming again.

### Stock material — free clips and photographs from outside (`visual.source: "stock"`)

Some cuts are better real than generated: the street as it was in 1961, a rocket actually
leaving the pad, a market at dawn that exists. Free stock sites and public archives hold that
footage under licenses that allow a monetized, edited cut, and a supplied file costs nothing
to generate. The sources, their terms and the traps are surveyed in
[stock media sources](../../../docs/stock-media.md);
`stock_search` covers Pexels, Pixabay, the NASA library and Wikimedia Commons and returns the
license record below with every item. Korean public material (KOGL Type 1 on eMuseum,
e-Video History Archive, Photo Korea; Gongu Madang's expired and donated works) is found by hand from that survey
and recorded the same way.

```js
{
  type: "points", beat: "drip", duration: 6,
  shot: { feel: "…", size: "ws", angle: "eye", info: "the street really looked like this", infoType: "other",
    render: { mode: "stock_video", purpose: "archive",
      reason: "the actual 1950 street is the sentence; a generated one would be a guess",
      action: "trams cross the square while pedestrians pass" } },
  narration: [{ tts: "…", sub: "…" }],
  visual: {
    source: "stock",
    clip: "footage/s4-commons-12345.mp4",   // produce downloads into this name; WebM is transcoded first
    in: 3.5,                                // optional — trim start inside the source, seconds
    license: {
      provider: "commons", url: "https://commons.wikimedia.org/wiki/File:…",
      license: "Public domain", licenseUrl: "https://commons.wikimedia.org/wiki/Commons:Licensing",
      author: "Lt. Robert L. Strickland, US Army", attributionRequired: false,
      commercial: true, modify: true, retrievedAt: "2026-09-07"
    }
  }
}
```

| Field | Required | What |
|---|---|---|
| `source` | ✅ | `"stock"` — this one field marks an outside file, clip or photograph |
| `clip` | ✅ before production | `footage/s<shot>-<provider>-<id>.<ext>` — the storyboard sets the name, produce downloads into it. A stock **photograph** uses `bg: "images/stock/s<shot>-<provider>-<id>.jpg"` instead, on a `still_camera` cut, with no `bgPrompt` |
| `in` | optional | Trim start in seconds inside the source; the cut runs from there for the card's length |
| `license` | ✅ | The record below, pasted from `stock_search` or written from the source page |

The license record — `render-routing.js checkLicense` reads it on every `source: "stock"` cut:

| Key | What |
|---|---|
| `provider` | `pexels` · `pixabay` · `nasa` · `commons` · `kogl` (Korea Open Government License) · `gongu` (Gongu Madang) · another short id |
| `url` | The item page where the license is shown |
| `license` · `licenseUrl` | The license by name and a link to its text — `Pexels License`, `CC0`, `CC BY 4.0`, `KOGL Type 1` (`공공누리 제1유형`) |
| `commercial` · `modify` | Both `true`, or the cut is refused: a monetized short is commercial use, and trimming, grading and subtitles are modifications |
| `shareAlike` | Never `true` — share-alike terms would spread to the edited cut |
| `attributionRequired` · `attribution` | `true` with the credit text when the license asks for it (CC BY, KOGL, Videvo attribution); `false` on Pexels, Pixabay, CC0 and US government works, where a credit is still welcome |
| `author` · `authorUrl` | Who made it — goes into the credit |
| `retrievedAt` | The download date, ISO — the terms that applied when the file was taken |
| `note` | Provider caveats the tool attaches (no insignia, brands in frame, WebM) — read, not enforced |

Rules that follow from the route:

- **A stock clip is a supplied file, not a generated slot.** It sits outside
  `generated_video_max`, bills nothing, and does not free a slot for one more generated cut
  either. On a short it satisfies the hook rule the way a recording does.
- **Its audio is discarded.** TTS and BGM run over it as over a motion background.
  A clip whose own sound is the point is the user's recording, not a stock cut.
- **Nothing is drawn over it** — the no-marks rule covers every moving picture, a stock clip included. A subtitle file is a separate sidecar made only on request.
- **Credits go into the platform text.** Every `attributionRequired: true` record is listed
  under a Sources/Credits line at the end of the YouTube description and of the Instagram and Facebook
  captions; produce §6 collects them. Pexels, Pixabay and government works get the same line
  when a name is known — it costs one line.
- **People, logos and brands in frame are a separate question** on every provider: no
  endorsement implied, no identifiable person shown in a bad light, no brand in a commercial
  context, no NASA insignia or current astronaut. The license frees the copyright and nothing
  else.
- **Share-alike and non-commercial material never enters**, however good the clip: our cuts are
  trimmed, graded, sped up and subtitled, which is an adaptation. `stock_search` drops those
  files before they reach the board.
- **A stock photograph** takes the still-camera route: `render.mode: "still_camera"`,
  `visual.bg` under `images/stock/`, the same `license`, no `bgPrompt`; produce copies it
  instead of generating. In `full_video` it may be the source image of a generated cut.

### Screencast splice — one recorded screen inside an ordinary episode (`visual.source: "screencast"`)

A new screencast insert can play its original sound or run silent between voiced video takes. The separate narration track described below belongs to historical boards.

A filmed scene is a whole production mode: live voice, a filming contract, script.md, and in
short-form the whole episode goes that way. But a lot of episodes need **one cut of a real
screen** and nothing more — the command actually running, the setting actually being switched,
the result actually appearing — inside an episode that is otherwise generated and narrated by
TTS. Rebuilding that one moment as a generated image is the wrong trade: the whole point is
that it is the real screen.

That is this lane. **It is per scene in both formats** — the one place a short mixes a recorded
picture with generated ones. What stays all-or-nothing in short-form is the camera-filmed lane
(`source: "recording"`), because that one changes the speaker, the character counts and the
speech rate for the whole episode. A screencast splice changes none of those: the voice is
still TTS, the card is still an ordinary card, and only the picture comes from a file.

```js
{
  type: "points",
  scene: 3, sceneSlug: "the terminal / day",
  beat: "result",
  shot: { feel: "relief — it really runs", size: "insert", angle: "eye", info: "that one command runs the whole thing" },
  title: "",                        // nothing is drawn over the recording — the screen itself is the picture
  duration: 7,
  narration: [ /* ordinary TTS segments — the recording is muted under them */ ],
  visual: {
    picture: "recording",
    source: "screencast",
    clip: "footage/s3-cli-run.mp4",   // the recording the user saves — one file, or a long one many scenes cut from
    at: "12.5-19.0",                  // the window on THAT file's clock, seconds
    focus: "160:220:1400:900",        // x:y:w:h on the source frame — the panel that carries the point
    shot: "the terminal with the command being typed and the result appearing",
    action: "type the command slowly and wait until the whole result is out"
  }
}
```

| Field | Required | What |
|---|---|---|
| `source` | ✅ | `"screencast"` — this one value is what makes it a splice rather than a filmed scene |
| `clip` | ✅ | `footage/s<shot number>-<slug>.mp4`. Several scenes may name the **same** file with different `at` windows — that is the normal shape when the user recorded one long pass |
| `at` | optional | `"<start>-<end>"` in seconds **on the source file's clock**, for when one long recording covers several scenes. Left out, the whole file is the cut — which is what one-file-per-shot recording gives, and what script.md asks the user for |
| `focus` | recommended | `"x:y:w:h"` in source pixels. Without it the whole frame is fitted, and a 1920-wide screen in a 1080-wide canvas is a 1.78× shrink sitting in a band a third of the height — legible for one beat, not for a card anyone has to read |
| `sync` | optional | `true` puts the card on the live-voice lane (the recording's own sound, `sync=1` in cards.tsv, subtitles from the transcript). Omitted, the recording is muted and TTS narration covers the card |
| `shot` (inside `visual`) | ✅ | one line on what is visible on screen — the **Screen** item in script.md |
| `action` | ✅ | what the user does while recording — the **Action** item in script.md |

- **The clip plays once and must cover the edit.** Match the `at` window to the measured
  narration, margins and any outgoing live handle. The builder rejects short sources instead
  of freezing them. Sync footage keeps its original audio and uses cut/dip.
- **A screencast scene has no `bg` or `bgPrompt`** — it drops out of §5 image generation and the
  produce §1.5 image check, exactly like a slide scene. What is on screen is the recording.
- `zoom` is `none`. Ken Burns on a screen recording shakes text that is already small.
- **Not for a talking head.** A face and a voice is `source: "recording"` — the filmed lane, with
  its own sound and framing contract. This lane is for a screen.
- **Not for ambience.** A window scrolling under the whole narration is a background, not a
  point; that is `visual.video`. Cut to the moment where something changes and cut away.
- Until the user's file lands in `footage/`, the episode is blocked the same way a filmed scene
  blocks it — the storyboard sets the filename, `script.md` prints it, and `episode-state.js`
  reports it as missing.

### The authored-screen lane — four kinds under one key (`visual.slide.kind`)

Physical subjects use the mesh object contract in [mesh-objects.md](mesh-objects.md).
Choose `illustration3d` or `photoreal3d`; a flat disk cannot stand in for a subject.

`visual.slide` is not only diagrams. It is **the screen we author ourselves**: one HTML file per
shot, baked into clips by seek-rendering, checked by `check-slide.js`, and judged by
`slide-reviewer`. What that file draws is `kind`, and there are four:

| `kind` | What is on screen | Section |
|---|---|---|
| `"diagram"` (the default when absent) | text and shapes — structure, comparison, steps, a flow of numbers | §slide scenes · §motion slides |
| `"kinetic"` | the words themselves — one phrase landing per sentence | §kinetic type |
| `"character"` | a cast enacts the sentence — a figure reacts, officers surround, documents reveal | §character act |
| `"camera"` | a still moved by the shared camera runtime — a `still_camera` cut's handoff | render-routing.md §Routes · §Connecting to the builder |

Everything else is shared and does not change per kind: the file naming
(`slides/s<shot number>-<slug>.html`), reveal groups 1:1 with narration segments, the state rule,
the determinism contract, the zone, no `bg`/`bgPrompt`, no §5 image generation, the author's
sheet read against slide-design.md §6 (a reviewer score on request, with no acceptance
threshold). **A new kind is a new template and new design rules — not a new pipeline.**

Two rules bind every kind:

- **`motion: true` is required whenever `visual.slide` exists.** A still slide is not allowed.
  produce §3.6 and the storyboard check strip render the seek path only. Leave `motion` out and
  `check-scenes.js` / `check-slide.js` fail.
- **An absent `kind` is `"diagram"`.** Every episode written before this lane existed keeps
  behaving exactly as it did — except it now has to write `motion: true` too.

### Slide scenes — a screen where text and shapes are the subject (`visual.slide`)

For a passage where **the explanation has to be the screen** — structure, comparison, steps, a
flow of numbers — a slide beats a caption over a photo background. The criterion joins the one
in §filmed scenes in a single line: if the evidence is on screen, film it; if it's mood, place,
or people, generate an image; **if it only reads once text and shapes are laid out, make it a
slide.**

```js
{
  type: "points",
  scene: 8, sceneSlug: "the workroom / day",
  beat: "body",
  title: "Three folders — that's all",
  duration: 18,
  narration: [ /* segments — 1:1 with the slide's reveal groups */ ],
  visual: {
    picture: "slide",
    overlay: "none",                 // the slide IS the screen — nothing gets layered on top
    slide: {
      // If this shot is 12th in the array it's s12 — the array position, not the scene number (8)
      file: "slides/s12-plugin-layout.html",
      kind: "diagram", motion: true, treatment: "editorial",
      role: "mechanism", motif: "folder rail",
      quality: "object-state-v1",
      subject: { kind: "data", changes: [
        // One entry per narration segment. These are abstract folder relationships.
        { group: 1, before: "unconnected folders", after: "folders connected to the plugin", driver: "relation" }
      ] },
      plan: "the plugin folder structure revealing itself top to bottom, one entry at a time",
      labels: ["skills/", "agents/", "server/"]
      // arts: [{ file: "slides/assets/s12-plugin-layout.png", prompt: "…", group: 1, move: "travel" }]
    }
  }
}
```

| Field | Required | What |
|---|---|---|
| `slide.file` | ✅ | `slides/s<shot number>-<slug>.html` — **shot number = the SCENES array position (from 1)**, the same number as script.md's shot and `voice/s<n>.wav` |
| `slide.plan` | ✅ | One line on what to draw. For motion, number what changes on each narration group |
| `slide.labels` | ✅ when the shapes carry text | Every piece of text to draw on the slide beyond `title` and `bullets`. The style gate's screen surface checks this array — plant Korean text in the slide file that isn't here and characters that never passed the check go on screen |
| `slide.arts` | required on a principle shape beat; optional elsewhere | Generated stills that move on the slide: `{ file, prompt, group, move }`. `file` is `slides/assets/s<shot>-<slug>.png`. `move` is `travel` · `rise` · `in` · `drop` · `press` · `none`. On a principle frame each plate is a **3D illustration actor** (person, agent, room) sitting with `h.fig`; rules (`h.stem` · `h.bus` · `h.chamber`) draw the relation. Named-state primitives may skip arts. An editorial frame that uses a raster still needs two or more authored actors, paper pieces, or relations — the raster is evidence, not the whole composition. The picture has no readable text; HTML type stays in `labels`. Generated at produce §3.6 |
| `slide.motion` | ✅ `true` | required. A still slide is not allowed. Numbers count up, bars grow, type reveals on its sentence (§motion slides) |
| `slide.treatment` | ✅ on a moving `diagram` | `"editorial"` when HTML owns the whole frame; `"photo-action"` when a photo fills the frame and the photographed subject or evidence itself changes. `"footage"` is retired (§footage treatment) — nothing is drawn over video |
| `slide.role` | ✅ on `treatment:"editorial"` | `evidence` · `relationship` · `mechanism` · `timeline` · `statistic` · `transition` · `verdict` |
| `slide.motif` | ✅ on `treatment:"editorial"` | The episode-wide visual device repeated across authored frames: signal line, evidence stamp, paper tear, date rail, or another concrete device |
| `slide.motionBeats` | ✅ when `shot.infoType` is `timeline` · `statistic` · `principle` | One `{group, primitive}` per narration group. The declared primitive has to exist in the rendered DOM for the same group |
| `slide.quality` | recommended on editorial diagrams | `"object-state-v1"`. `check-scenes.js` and `check-slide.js` report a missing plan as a warning; an unknown version is an error (`slide-quality.js`). See `object-state-quality.md` |
| `slide.subject` | recommended on editorial diagrams | `{kind:"object"\|"data"\|"type", changes:[{group,before,after,driver}]}`. One observable change per narration segment is the guide (a different count is a warning); the shape of each change — group order, distinct before/after, a driver the kind allows — is checked. Physical subjects use `slide.object`; camera motion and settle do not qualify. `object-state-quality.md` defines the drivers and production review |
| `slide.object` | optional on `treatment:"editorial"` | A **rendered object** (`rendered-object.md`, slide-design.md §9) — `{ file, shape, keys, frames, plan }`. `file` is the baked sheet `slides/assets/s<shot>-<slug>.png`; `shape` a name in `bake-object.py` (`disc`); `keys` and `frames` the bake arguments, so the sheet is reproducible from this file; `plan` what the object does on which sentence. With `renderer:"mesh"` the object is a mesh recipe drawn by the browser (`mesh-objects.md`: `{ renderer, file, style, plan }`); with `renderer:"blender"` the same recipe is baked by Blender Cycles into a sheet (`blender-objects.md`: `{ renderer, file, sheet, style, engine, samples, fps, plan }`). The groups where the object arrives or recedes declare `object-move` in `motionBeats`. Baked at the slide authoring step, before `check-slide.js` |

The plan — `plan`, `labels`, `motionBeats`, `arts` — is what the storyboard delivers; the HTML
is authored, rendered and read in produce §3.6, after the board is approved (slide-authoring.md).
Author only text already present in `title`, `bullets`, and `slide.labels`.

- A slide scene has no `bg` or `bgPrompt` — it drops out of produce §1.5's stills and their
  image check; a missing `scene-N.png` there is not a defect.
- **Reveal groups are 1:1 with narration segments** by default, and using sub-reveals (`A|B`)
  makes more groups than segments. produce lays clip k under segment k as a play-once visual.
- Keep text inside the zone (portrait x 176 · top 190 · bottom 570, wide x 96 · top 96 ·
  bottom 285) — the bottom band is the subtitle band.
- Both formats. The template carries both zones from `window.FORMAT`.

### Motion diagram treatments — editorial frame or photo action (`visual.slide.treatment`)

A moving diagram states which of three jobs HTML is doing. `check-scenes.js` and
`check-slide.js` reject an omitted treatment so a still photo with a moving box cannot quietly
stand in for a designed frame.

`"editorial"` means **HTML is the frame** — a slide *treatment*, not a render route. It composes
archival documents, dates, maps, source labels, type, lines, masks, and evidence into one screen.
Use it when the viewer must compare two claims, follow cause and effect, understand a mechanism,
read a timeline, cross a transition, or feel the verdict land; the cut's `shot.render.mode` is
still chosen by purpose (`object_html` for a mechanism, `data_graph` for a measured comparison,
`motion_html` for an abstract motion scene), and only the text-led quote or verdict cut takes the
limited `editorial_html` route (§fields common to every shot). A short informational episode uses as many editorial frames as its cuts need (no fixed
count). Give them one shared `motif`; vary the composition and let the motif provide continuity. Two to four atomic
moves may happen across the scene, but only one primary read changes at a time.

An editorial frame is not a text treatment for a photo. When it uses a local scan, photo, or
symbol, that raster is one plate inside a constructed visual argument. Put at least two authored
actors or relations on screen — for example, two paper fragments converging on a source card, a
date rail joining documents, or a signal line linking an eye gesture and a hand gesture to a
clearly labelled online interpretation. `check-slide.js` warns on a raster-only editorial file;
the author's read of the rendered sheet (produce §3.6) judges the result; `slide-reviewer`
grades it to the same rubric when the user asks for that read.

Three information types have to be drawn, and there is one route: **the editorial slide on
the studio stage** (user directive 2026-09-05 — nothing is drawn over video; CLAUDE.md
§Nothing is drawn over video). The stated value is CSS type that counts while its sentence
runs; a thing is a rendered object (`slide.object`, §9 of slide-design.md); the bar is
`skills/storyboard/examples/reference-slide.html`. These slides sit outside
`htmlPlateMax`, and because every group declares a movement the static-ground clock runs per
group. `check-scenes.js` reports another visual on these types, `check-slide.js --require-all`
fails a missing HTML file, and `render-motion-slide.mjs` stops on a declared movement that is
absent from the rendered frame:

`object-move` is the primitive of a rendered object (`slide.object`) arriving, turning or receding —
allowed on all three types, because the sentence's value can be the thing itself.

| `shot.infoType` | Required `slide.role` | Allowed `motionBeats[].primitive` (`check-scenes.js` `INFO_PRIMITIVES`) |
|---|---|---|
| `timeline` | `timeline` | `date-enter` · `range-grow` · `event-link` · `object-move` · `chart-reveal` (the shared chart renderer, chart-design.md) |
| `statistic` | `statistic` | `count-up` · `bar-grow` · `dot-fill` · `axis-draw` · `object-move` · `chart-reveal` |
| `principle` | `mechanism` | `flow-trace` · `node-enter` · `state-transform` · `shape-enter` · `shape-draw` · `shape-travel` · `object-move` |

Groups start at 1 and map to narration segments in order. One group declares one primary
primitive. `motion-slide-template.html` provides helpers with the matching names (`h.date`,
`h.range`, `h.link`, `h.count` · `h.stat`, `h.bar`, `h.dots`, `h.axis`, `h.flow`, `h.node`, `h.state`,
`h.disk`, `h.ring`, `h.press`, `h.shift`, `h.fig`, `h.stem`, `h.bus`, `h.chamber`), and a
plain `h.rv(rg, html, { primitive })` stamps the same marker on custom DOM.
The helper emits `data-primitive`, so the contract follows the pixels instead of trusting a plan.

A **principle** frame is an illustrated cast plus drawn relations — the same grammar as a
cast of actors with pipes drawing between them. `shape-enter` sits an actor or a chamber
(`h.fig` · `h.chamber`; `h.disk` only when the actor is abstract). `shape-draw` draws the
relation (`h.stem` down, `h.bus` across, `h.ring` around). `shape-travel` is a press or a
side move (`h.press` · `h.shift`). Labels name the actors; they are not the picture.
Shape primitives require `slide.arts` (ink actor, paper fill, no background, no readable
text, consistent 3D material and studio light). `flow-trace` · `node-enter` · `state-transform` stay for named
states and may skip arts. A principle shot that only reveals words is the same defect as a
kinetic fallback.

```js
slide: {
  file: "slides/s4-announcement-reversal.html",
  kind: "diagram", motion: true, treatment: "editorial",
  role: "relationship", motif: "radio signal line",
  quality: "object-state-v1",
  subject: { kind: "type", changes: [
    { group: 1, driver: "type", before: "empty stage",           after: "the July 8 statement standing" },
    { group: 2, driver: "type", before: "one statement",         after: "a signal line reaching the reversal" },
    { group: 3, driver: "type", before: "two dates apart",       after: "both dates locked in one contrast" } ] },
  plan: "① the July 8 statement enters · ② a signal line crosses to the reversal · ③ both dates lock into one contrast",
  labels: ["July 8, 1947", "Flying disc", "Weather balloon"]
}
```

`"photo-action"` means a local photo can fill the frame, but every narration group changes the
subject or evidence inside it: debris is sorted, a reflector unfolds, a folder leaves a shelf, a
trace reaches its target. `visual.action` and `slide.plan` name those same changes. A whole-photo
pan or zoom, drifting dust, a light pulse, a callout line, or a rectangle appearing over an
unchanged photo is not subject action and fails the slide review.

### Footage treatment — retired 2026-09-05 (`visual.slide.treatment: "footage"`)

**Nothing is drawn over video** (user directive 2026-09-05, CLAUDE.md §Nothing is drawn over
video — the no-marks rule covers every moving picture, and nothing in this file relaxes it). The
footage treatment of 0.47–0.53 — one generated clip per reveal group with wordless marks (a
route, an arrow, an X, a ring, hatching, brackets, a dot) and `labels` drawn over it — is
retired. `check-slide.js` fails `treatment:"footage"` outright, whatever else the scene carries,
and `check-scenes.js` reports it.

What replaces it:

- **An explanation beat** (`shot.infoType` timeline · statistic · principle, and any sentence
  that would need something pointed at on the picture) is an editorial HTML slide on the
  studio stage (§Motion diagram treatments · slide-design.md §1 · §9), with a rendered object
  (`slide.object`) when a thing is the subject. The value is CSS type that counts while the
  sentence runs; the thing is a baked render whose movement is the sentence. The quality bar is
  `skills/storyboard/examples/reference-slide.html`.
- **An event, a place, an action** is a motion background (`visual.video`) or a b-roll clip —
  the generated picture alone. No mark, no label, no callout, no matte, no subtitle.

The flow never calls the template's clip helpers (`h.footage` · `h.matte` · `h.mark.*` on a clip
ground). `h.mark.*` with `pen:true` is still the pen stroke on a studio slide (slide-design.md
§6.2).

### Motion slides — a slide whose numbers move (`visual.slide.motion: true`)

For a passage that **states a value** — a count, a comparison, a share, steps that arrive
one per sentence — the number counts up, the bar reaches its mark, the step enters, **at the
moment the sentence about it starts**. The research behind the lane
([motion slide lane study](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-29-motion-slide-lane)): animation raises attention and engagement
and leaves comprehension unharmed only when the movement carries the value; decorative
motion costs comprehension. So the lane is deliberately narrow — beats, not ambience.

```js
{
  type: "points",
  scene: 5, sceneSlug: "the gear count", beat: "body",
  title: "How many gears did it have?",
  duration: 11,
  narration: [ /* 3 segments — 1:1 with the slide's reveal groups */ ],
  bullets: [{ t: "One large fragment", d: "27 gears" }, { t: "All remaining fragments", d: "30 gears" }],
  visual: {
    picture: "slide", overlay: "none",
    slide: {
      file: "slides/s5-gear-count.html",
      kind: "diagram", motion: true, treatment: "editorial",
      role: "statistic", motif: "measurement rail",
      quality: "object-state-v1",              // slide-quality.js — every editorial diagram carries it
      subject: { kind: "data", changes: [       // one before/after per narration group
        { group: 1, driver: "value",    before: "0",        after: "27" },
        { group: 2, driver: "relation", before: "27 alone", after: "27 against 30 at 81%" },
        { group: 3, driver: "relation", before: "two bars", after: "three bars, 37 full, source shown" } ] },
      // what moves on which sentence — the approval page reads this line
      plan: "① 27 counts up as the hero number · ② the 30 bar grows to 81% · ③ the 37 bar grows to full and the source line enters",
      motionBeats: [
        { group: 1, primitive: "count-up" },
        { group: 2, primitive: "bar-grow" },
        { group: 3, primitive: "bar-grow" }
      ],
      labels: ["Gear count", "One large fragment", "Freeth et al., Nature 2006"]
    }
  }
}
```

**The state rule** — one sentence the template, the renderer and the reviewer all cite:
*clip k opens on groups 0..k-1 at rest, group k animates from t=0, and its last frame is
group k at rest.* Group 0 is the base (source, scrim, axes) and never animates on its
own — it is clip 1's first frame; the tag, the title and the first value open group 1 as
a chain (slide-design.md §5). Groups are 1:1 with narration segments (segment 1 →
group 1); sub-reveals (`A|B`) make more groups than segments, as on any card.

Render one clip per group with `render-motion-slide.mjs`, then re-render with measured
narration segment lengths before assembly. Use `@motion/slide-s<n>/r<k>.mp4` for independent
reveal clips. Each clip must cover its segment and reveal overlap; the final group also needs
any outgoing live handle. Match neighbouring rest states and sustain meaningful motion through
the full window. The builder rejects short clips instead of freezing their final frame.

| Field | Required | What |
|---|---|---|
| `slide.motion` | ✅ `true` | the marker. Without it `check-scenes.js` and `check-slide.js` fail |
| `slide.plan` | ✅ | **what moves on which sentence**, numbered by segment — "① 27 counts up · ② the bar grows". A plan that only says what is drawn is not a motion plan |
| `slide.labels` | ✅ | Figures may be typed in the slide, but every figure on screen must match `labels` / `bullets` / research.md — the sheet read checks them off the frames |

Contract (the template's head comment carries the same list; `check-slide.js` machine-checks it):

- Built from `references/motion-slide-template.html` (or the kinetic / character template for
  those kinds). It exposes `window.__seek(tMs, g)` · `__groups()` · `__size()` · `__meta()`,
  which the renderer calls (`__meta` reports stray and infinite animations; the renderer
  stops on either), plus `__setSegs({group: ms})` — the renderer's `--segs` hands over the
  narration segment lengths and elements marked `.sv` stretch their meaning motion to them
  (the sustain layer, slide-design.md §5).
- **Every movement is reproducible by seek**, and there are five ways to make one:
  CSS `@keyframes` (the template's `rise` · `in` · `grow` · `draw` · `fade`), `data-count` count-ups,
  a **painter** registered with `__paint(rg, durMs, fn)` whose `fn(tMs)` draws the frame at
  `t` (canvas 2D, WebGL, or SVG — the path for a rotation, a trace, anything keyframes can't
  hold; WebGL runs on SwiftShader, so it reproduces on the same machine rather than across
  machines), and
  a **`<video data-rg data-vfrom data-vdur>`** whose `currentTime` is set to the group's local
  time (`vfrom` and `vdur` are both milliseconds), and a **baked sheet** (`[data-sheet …]`, made
  by `h.object` from `slide.object` — rendered-object.md) whose frame index the runtime sets from
  (g, t), one frame range per group, stretched to the segment. A painter that attaches DOM keeps those nodes
  inside its own `[data-rg]` — outside it a CSS animation runs on the wall clock, and `__seek`
  pins it to t=0 and counts it so the renderer stops. `transition` is forbidden (its object
  exists only after a property change, so it can't be seeked). `Date` · `Math.random` · `performance.now` · `requestAnimationFrame` ·
  `setTimeout` are forbidden, inside a painter too — the frame is whatever `__seek(t, g)`
  says, and the same `(g, t)` draws the same picture.
  **Byte-identity across re-renders is not guaranteed**: Chrome's compositor still leaves
  sub-pixel antialiasing differences on some renders even with `Animation.ready` awaited
  (measured PSNR 55–72 dB — invisible at either end, and it predates this commit). Four
  consecutive renders coming out identical and the fifth differing is a measured outcome, so a
  two-run diff gives false passes and false failures alike. When you need to check determinism,
  render six to eight times and count how many classes the output falls into.
- Local fonts only, as on every slide — and local images and video, for the same reason.
  A remote URL makes the network decide the frame; `check-slide.js` fails on one. Stills are
  png or jpg — a gif, an apng, an animated webp or an SVG SMIL animation runs on the wall clock
  and creates no Animation object, so neither `__seek` nor `__meta` can see it; the checker
  fails on those too, and the painter is where that motion belongs. Video has to be H.264 or
  VP9 (HEVC won't decode under `--disable-gpu`), and a slide with `<video>` needs real Chrome —
  bare Chromium ships without the H.264 decoder.
  Painters get `__interp(x, [in0,in1], [out0,out1], ease)` and `__ease(name, x)` from the
  runtime (`linear` · `out` · `in` · `inOut`) so a curve isn't hand-rolled per slide.
- **One movement per group, entrance ≤ 2.6s of motion** (clip = 2.6s + the hold). A segment
  shorter than its clip cuts to the next rest frame mid-motion; the renderer warns. With
  `--segs`, a group's `.sv` element stretches past the cap to its segment length by design,
  and the renderer instead warns about the opposite defect — a clip frozen past 40% of its
  segment with no sustain.
- **Cyclic motion is outside this lane** — gears turning for the whole scene. That would
  freeze on every hold. Render it as footage and place it with `visual.video` /
  `visual.clip` (ep05's gear scenes went that way). Beats plus their sustain: count-ups,
  bar growth, step and callout entries, each allowed to keep moving monotonically to its
  own segment boundary.
  The footage itself can now come from a slide instead of a separate drawing program:
  author a one-group slide whose painter runs the length of the shot, render it, and wire
  the resulting `r1.mp4` as `visual.clip`. ep05 drew its gears frame by frame in Python
  because there was no painter; the same 11 seconds is a `__paint(1, 11000, fn)` today.
  What stays outside the lane is the *placement* — continuous motion under a multi-segment
  slide, where the state rule would freeze it at every seam.
- Both formats. The zone comes from `window.FORMAT` (portrait x 176 · top 190 · bottom
  570, wide x 96 · top 96 · bottom 285 — `formats.js` mirrored inline in the template).
- The look is `references/slide-design.md` — a plate ground (key light, vignette, grain at
  encode), ink · paper · one accent, square plates and 3/6/10px rules instead of cards and
  hairlines, broadcast type sizes (44px floor), one hero per slide, and the opening chain
  (tag → title → first value, `--lead` apart) in group 1. Its §6 is the rubric the
  author's sheet read in produce §3.6 judges the rendered frames against (and the one
  **`slide-reviewer`** scores against when the user asks for that read).
- A motion slide has no `bg`/`bgPrompt` and skips §5 image generation and the image
  review; the storyboard's check strip and `episode-state.js` treat the file the same way
  (same naming, same "not authored yet" blocker).

### Kinetic type — the words are the picture (`visual.slide.kind: "kinetic"`)

Some lines don't need a picture behind them. A promise, a reversal, a name, a verdict — the
sentence itself is the thing, and a photo under it is decoration competing with the words. Then
the screen becomes the words: **one phrase lands per sentence** and stays while the next lands
on it.

```js
{
  type: "points",
  scene: 4, sceneSlug: "the verdict", beat: "turn",
  title: "Just **one line**",
  duration: 10,
  narration: [ /* 3 segments — 1:1 with the phrases */ ],
  bullets: [{ t: "No config file", d: "Defaults already work" }, { t: "One line to uninstall", d: "" }],
  visual: {
    picture: "slide", overlay: "none",
    slide: {
      file: "slides/s4-one-line.html",
      kind: "kinetic", motion: true,
      plan: "① the title drops in as the hero phrase · ② 'No config file' lands · ③ 'One line to uninstall' stacks underneath",
      labels: ["Install"]
    }
  }
}
```

- Built from **`references/kinetic-type-template.html`**. Helpers: `h.word` (the big phrase),
  `h.line` · `h.sub` (the ones receiving it), `h.cross` (a phrase with a rule struck through it —
  for the thing that turned out wrong), `h.rule`, `h.art` (a still from `slide.arts`), `h.disk`
  (a supporting shape). When `slide.arts` is set, default `renderKinetic` places the first art
  on group 1 then the title with `in` — that pair is one event. Type-only (a verdict, a cross)
  skips arts.
- **Don't put the narration on screen.** The voice is already saying that sentence (the
  delivered video carries no subtitles); a screen that repeats it word for word says everything
  twice and gives the eye nothing to do. What lands on screen is what survives the trim —
  `title`, `bullets`, `labels`. A screen phrase identical to its segment's narration sentence
  (`sub` is its written form) is a P0 on the sheet read.
- **One big phrase per slide**: at most three rendered hero lines, two for a max-size quote or supporting phrase, and four text lines on the screen. Past that it
  is a paragraph, and a paragraph belongs to the narration.
- **One effect kind per slide** — `mask` is the default; `drop` (from above) and `wipe` (left to right, for
  a longer phrase). Mixing them inside one screen reads as a template showing off. An art that
  travels while the word enters with `in` is one event, not two.
- Words don't spin, bounce, or fly in on an arc. They arrive and stop. Same argument as the
  motion-slide lane: movement that carries meaning helps, decorative movement costs
  comprehension.
- **Not a diagram.** A value that counts up, a bar that grows, steps that arrive — that is
  §motion slides, and it stays there. This kind is for when the words are the whole point.

### Character act — a cast enacts the sentence on screen (`visual.slide.kind: "character"`)

An explanation with nobody in it is flat in a way a viewer feels before they can name. This kind
puts a drawn cast on screen that **enacts each sentence**. Use one figure for a reaction, or a
small cast for a concrete event: a masked figure gathers around a document, officers arrive, then
the restraint closes. The picture supplies cause and effect; verified text and sources still carry
the claim.

```js
{
  type: "points",
  scene: 6, sceneSlug: "why it got stuck", beat: "body",
  title: "Everyone gets stuck right here",
  duration: 12,
  narration: [ /* 3 segments — 1:1 with acts */ ],
  bullets: [{ t: "The real cause was elsewhere", d: "Not settings — the order" }],
  visual: {
    picture: "slide", overlay: "none",
    slide: {
      file: "slides/s6-stuck.html",
      kind: "character", motion: true,
      acts: ["enter", "think", "cheer"],     // one per segment — the vocabulary is fixed
      plan: "① enters and stands · ② hand on chin thinking · ③ jumps with both arms up",
      labels: ["Sticking point"]
    }
  }
}
```

| Field | Required | What |
|---|---|---|
| `acts` | ✅ | one action name or `{ action, actor, target? }` per reveal group, in order. **The vocabulary is closed**: `enter` · `point` · `nod` · `shrug` · `think` · `wave` · `cheer` · `conceal` · `signal` · `inspect` · `gather` · `surround` · `bind` · `escort` · `release`. `check-slide.js` fails on an unknown action, an unknown cast id, or fewer acts than narration segments |
| `cast` | required for a multi-actor event | `{ id, archetype, count?, label? }[]`. `archetype` is a visual role such as `masked`, `police`, `researcher`, `witness`, `document`, or `prop`; the plate stays text-free and its label stays in `labels` |
| `plan` | ✅ | what the figure does on which sentence, numbered by segment — the same shape as a motion slide's plan |
| `labels` | ✅ | as on every slide |

- Built from **`references/character-act-template.html`**. The figure is a polished large-head,
  simplified editorial character, not a generic icon. With an image tool, produce a matched set
  of transparent, text-free character and prop plates under `slides/assets/` and use HTML to
  stage their actions. Without one, the template's code-native tableau is the fallback. Labelled
  boxes are not a substitute when an illustration tool is available.
- **Actions are chosen, never authored.** Adding a keyframe of your own to a slide breaks the
  thing that makes the lane work: every action is defined once in the template, so it renders the
  same way in every episode, and hand-tuned motion doesn't survive a re-render. The vocabulary is
  `enter` · `point` · `nod` · `shrug` · `think` · `wave` · `cheer` · `conceal` · `signal` ·
  `inspect` · `gather` · `surround` · `bind` · `escort` · `release`. For a cast event, write
  `{ action, actor, target? }`; both ids must exist in `cast`. If an action the episode needs is
  absent, change the template, `check-slide.js` and `slide-design.md` together — not one slide.
- **Every action returns to rest** except `enter`. That is what lets clip k end where clip k+1
  begins, and it is why poses don't accumulate across cuts.
- **The character never carries the fact alone.** The value, the claim, the name are written on
  screen and checked like any other screen text; the figure reacts to them. A slide where the
  only thing conveying the point is a gesture has nothing for the style check or the reviewer to
  read.
- **A maximum of three actors, no lip sync.** Entering, surrounding, escorting and a reversible
  restraint are allowed because they state the event. A walk cycle, a mouth moving to narration,
  or an unbounded crowd belongs in filmed or generated-video work.
- **Not the channel's mascot.** Using it on every scene turns an explainer into a cartoon and
  buries the evidence. It earns its place on beats about a person's experience — being stuck,
  deciding, being surprised.

## Authoring verification checklist (the storyboard skill's self-check before requesting approval)

> story-v1 only — guidance for resumed boards; story-v2 boards follow character-scenarios.md and
> storyboard SKILL §6. The identifier, enum and file-shape items below (FORMAT, filenames,
> `transition`, stock licenses, camera slots, shot attributes, MOTION_POLICY copy) still apply to
> every board.

The machine-measurable items below (character counts, speech rate, scene length, total length,
cover title, frame overflow, hero stat width, the b-roll contract, negative directives in a clip
prompt or camera slot, a multi-reference clip with no scope) **show up in the check strip at
the top when you open `storyboard.html` in a browser** — don't count by hand, just confirm the
strip says no violations.

- [ ] **`window.COMPREHENSION` reduces the episode to one question, answer, and takeaway.** A
      short informational episode has no cross-scene branch; a short narrative has at most one.
      Every unfamiliar term carries its exact plain wording in the same first shot, and every
      scene's `shot.info` reaches the answer or takeaway
- [ ] cover title ≤16 chars + topic word included, statLabel ≤18 chars. The title opens on a felt
      problem rather than a method or tool (platform-playbook §1 ②)
- [ ] **The cover `hookType` is one of the four** (`fear`·`empathy`·`curiosity`·`spoiler`), and the
      title and segment ① actually ride that strategy — writing it down while the opening
      opens on a different stimulus is the same as not writing it (§the four opening strategies).
      All four are open on a short. On long-form, hooking continues the same stimulus
- [ ] **Every scene title is a spoken hook** — something a person blurts out (casual-register
      exclamation, question, hearsay), not an explanatory statement, a Korean `-하기` nominalization, or
      newspaper-style `-ㄴ다` (§title is a spoken hook)
- [ ] **`window.FORMAT` matches this episode's format** — omitted or `"shorts-9x16"` for
      short-form, `"youtube-long-16x9"` for long-form. Leaving it out gets a long-form script
      checked against the portrait contract, and it passes
- [ ] Shot count and total length are inside the format band (§format table · the source of truth
      is `formats.js`)
      - Short-form: the story-v1 band was **4–12 shots** (hook + drip + close); a story-v2
        board takes its shot count from the performance. The length band is the channel's
        (`length_min_seconds` / `length_max_seconds`, §Channel true-motion policy; unset, the
        preset's 35–120s stands, of which **35–75s** is the recommendation), 180s hard cap —
        the YouTube Shorts limit, not a channel field
      - Long-form: **28–70 shots · 8–15 min** (20 min hard cap) + chapters (§chapter).
        An episode with many filmed scenes normally has fewer shots than this band — one chunk of
        recording comes in as one scene. The badge only warns; it doesn't block
- [ ] **If there are filmed scenes** (§filmed scenes), each has `clip`, `shot`, and `action`, and
      `clip` follows the `footage/s<scene number>-<slug>.mp4` convention. The live-voice lane has
      `narration: []`, the narration-over lane has segments — having both makes the sound collide
- [ ] **Filmed-scene lines are one copy with `script.md`** — scenes.js is the SoT and script.md is
      the render. Don't create sentences that exist only in the shooting script (the render is
      `make-script.js`)
- [ ] **If there are slide scenes** (§slide scenes) each one has `slide.file` and `slide.plan`,
      and file follows the `slides/s<shot number>-<slug>.html` convention (shot number = array
      position). Every piece of text to draw on the shapes is in `slide.labels` — the file itself
      is built and read at produce §3.6, after approval. `slide.motion: true` is required
- [ ] **If there are slide scenes** (`slide.motion: true`, §motion slides) the `plan` says what
      moves on which sentence (numbered by segment), the movement is a value being spoken (a
      count, a bar, a step) and not ambience, and no scene relies on continuous motion — that
      is footage, not a slide. Groups are 1:1 with narration segments unless `A|B` sub-reveals
      are written
- [ ] **Every moving diagram has `slide.treatment`.** An `editorial` frame carries a `role` and
      the episode's repeated `motif` — as many frames as the cuts need, no fixed count (§Motion
      diagram treatments); `photo-action` frames name a real subject/evidence change in both
      `visual.action` and `slide.plan`. A photo with a moving box or line does not count
- [ ] **No `treatment:"footage"` anywhere, and nothing drawn over any clip** (directive
      2026-09-05) — a motion background or b-roll carries the picture alone, no text and no
      subtitle (produce 2026-10-17)
- [ ] **Every narrated shot declares `shot.infoType`.** `timeline`, `statistic`, and `principle`
      use the required moving editorial diagram on the studio stage, mapped role, and one
      allowed `motionBeats` primitive per narration group — a rendered object when a thing is
      the subject. `check-slide.js --require-all` sees every HTML file and the
      renderer confirms those primitives in the DOM
- [ ] **On an all-live-voice episode** `window.VOICE = "user"` is present and every scene that
      has narration filled it (§all-live-voice episodes) — the filmed-scene "live voice = `[]`"
      rule is for TTS episodes only
- [ ] Every shot has `scene`, `sceneSlug`, `shot.feel`, `shot.size`, `shot.angle`, `shot.info`, `shot.infoType` —
      `info` doesn't overlap within the same scene, `feel` doesn't restate `info`, and `size`·`angle`
      (and `camera`·`duration` on a generated shot) follow the directing-grammar §5 row for that
      feel or say why not. One close-up (`cu`·`choker`·`ecu`) per scene, `choker`/`ecu` ≤2 and `dutch` ≤1 per episode (with
      its reason written), hook cut and speech clips at `eye`, a close-up opening paid back by a
      wide or medium in the next shot (`directing-grammar.md` §6)
- [ ] **Every generated still has `shot.space`** (`frame: "camera"` · `layout` — it may stay
      empty only on an `insert`/`ecu` that fills the frame with one object · `facing` when a
      person is on screen · `line` when two people, or a person and what they look at, share
      the scene) — assembled into `bgPrompt`
      by `assemble-bg-prompt.js` (directing-grammar §3.5 · §frame space). No `left view of`, no
      allocentric "from X's right", no metres in the space slots. Image→video motion prompts
      do not re-describe sides, facing, or lighting
- [ ] **Every 180° line change has `shot.lineCrossing`** with matching `from` and `to`. A neutral
      bridge has `lineNeutral: true` and `bridgeShot`; deliberate crossings are no more than two
- [ ] **Every risky adjacent picture cut states its 30° escape route**: two size ranks, two
      `coverage.azimuth` values at least 30° apart, or `coverage.action` on the incoming shot
- [ ] **A still whose subject is the place is framed three-quarter** (two walls visible), and a
      scene that moves to a new place or time names its palette in three colours rather than a
      mood word (directing-grammar §3.5). A shot that follows a hard cut, a flashback, or the
      `turn` gets its own beat to land in before the next line (§6 rule 13)
- [ ] Each scene has an outgoing `exitTransition`. The last part carries that edit. Inside a
      generated take the incoming shot carries any required model cue. Choose a card edit
      from the transition table when the editor joins separate cards.
- [ ] **When reviewing a requested clip, check its positive locks** — what has to hold in every
      frame, written as positive sentences, with each reference given its scope in
      `visual.character` (`{ id, scope }` — "controls the helmet and body only", "appears only in
      the last second"). No "no ~" phrasing in the clip prompt or the camera slots, no bare
      category refusals ("not a game", "no CGI"); a state change inside the clip carries its
      duration (`video-model-selection.md` §positive locks · §motion background). The check strip
      catches the negative directives and a multi-reference clip with no scope anywhere
- [ ] `visual.picture` and `visual.overlay` match the structure. AI video and HTML staging aren't
      merged into one badge
- [ ] **On a short the cover opens a gap or states the result, and says which** — a gap cover
      keeps `COMPREHENSION.answer` out of its spoken text; a result-first cover writes
      `hookType:"spoiler"` and may speak the answer. Either way something legible is on screen
      and already moving at t=0 (the delivered video carries no subtitles). On long-form
      answer-first, builds, tutorials, and before/after comparisons show the finished result in
      the first frame; on a story arc the first frame is the moment it went wrong and the ending
      stays out of it
- [ ] **The close is earned** — the last narrated shot (`beat:"cta"`) lands the closing meaning.
      `shot.share` (the sentence, figure or verdict a viewer would pass on as-is) and an ask are
      both optional; `check-scenes.js` accepts a close without either
- [ ] **Playback order matches the format** — **short: hook → drip (1–n) → cta**, n ≥ 1, last
      narrated shot is `beat:"cta"` (an outro asset is not the spoken close, and on a channel
      with `shortform_outro: off` there is no outro entry at all), no
      hooking/result/body/turn; **long-form answer-first: cover → hooking → result → body**, the
      finished thing before the method; **long-form story: cover → hooking → body → turn →
      result**, the answer appearing for the first time in the result, a `turn` shot right before
      it
- [ ] **On a short every middle shot is `beat:"drip"`** — each shot except the last drip pays
      one piece and opens the next gap (scenario-craft §5); under a gap cover the last drip is
      the first place the answer is complete, under a `spoiler` cover it is where the stated
      result has been made to hold up. **On long-form the shot after the cover is hooking** (`beat:"hooking"`)
      — it catches what the cover threw, hooks with the viewer as the subject, and doesn't unpack
      the answer, with the result or the build starting within 60s of the cover (§hooking)
- [ ] One episode solves one problem and produces one result
- [ ] A serial's CTA promises the next episode's concrete result rather than making a vague
      subscribe request
- [ ] narration character caps respected, 8–25 chars per sentence, every sentence closed with a
      period
- [ ] tts/sub notation split done (numbers, loanwords)
- [ ] No distortion of numeric ranges (a range stays a range)
- [ ] Every factual claim matches a verification-passed entry in research.md, and no claim sits
      on a written-off question. Research the claims the story presents as facts, as many as
      that story needs — no search count, message count or claim floor (character-scenarios.md
      §Choose content and expression separately; storyboard SKILL §2); fiction needs no citations
- [ ] **The cover has `hookForm`** (`paradox`·`gap`·`payoff`·`identify`·`number`·`secret`) and the
      title and segment ① take that shape, and the shot that pays it does pay it — the last drip
      (short) or the result (long-form) on a withholding form, the cover itself on `payoff` (a
      gap closed, a secret revealed, a number counted out — §the six hook forms). All six are
      open on a short. The first frame has no logo, no intro, no greeting and reads inside the
      first second; every narration segment opens curiosity, moves the information forward, or
      puts evidence down; one sentence = one segment = one reveal (§narration segments)
- [ ] Plain-language principle — no unexplained jargon, no over-compression
- [ ] No AI tells — exit 0 on all three surfaces (0 S1 findings left):
      ```bash
      set -o pipefail        # without it, $? stops being the checker's
      PG=${CLAUDE_PLUGIN_ROOT}/skills/platform-guide/references
      for S in narration subtitle screen; do
        node $PG/extract-text.js ./scenes.js $S | python3 $PG/check-style.py --surface $S -
        echo "[$S] gate_exit=$?"
      done
      ```
      The rules and prescriptions are platform-guide `references/korean-style.md`. exit 3 isn't a
      pass, it's the gate not running. Catching it here means no rework at produce §5
- [ ] bgPrompt includes the mandatory negative directions; generated images have no text and no
      national symbols
- [ ] points backgrounds: topic shots in the episode's visual-style preset (photoreal only when
      the preset is photoreal) + a new cut whenever the content axis turns (no reusing one image
      across every scene — produce absolute rule 14), captions `t` ≤ 12 chars · `d` ≤ 22 chars
- [ ] **On-screen text doesn't duplicate the sound** — no caption or title summarizing what the
      narration says. No text written to fill a slot (§on-screen text only when needed). Empty
      `title`, `footnote`, and `bullets` are normal, not defects
- [ ] **Sound plan** (§music cues) — every `sound.cue` names a key that exists in `window.MUSIC`,
      no shot carries `cue` and `drop` together, and the reversal places (a drop or a silence
      window) stay inside a short's budget of two (§music cues — usually one reads best).
      `window.MUSIC` missing entirely is a valid single-bed episode, not a gap.
      Every shot that becomes a generated video has `visual.audio` (§clip audio)
- [ ] THEME matches profile.md §3
- [ ] **`window.MOTION_POLICY` matches the profile frontmatter** when the channel declares one.
      The true-motion ratio, allowed kinds, longest still run, action requirement, and generated
      video cap all pass `check-scenes.js`. Ken Burns and caption swaps do not count
- [ ] Every `visual.source: "stock"` cut carries `visual.license` (commercial and modify true, the
      credit text when `attributionRequired`) and, before production, its file under `footage/` or
      `images/stock/`; a stock clip is not counted as a generated slot
- [ ] Generated video (`broll` + `visual.video` combined) stays inside the ceiling — the saved
      render ratio's band (`PRODUCTION.mode`, production-mode.md) and, when the profile declares
      one, `generated_video_max`; fewer generated cuts than the target is a report, not a defect
      (§motion background) · the rule-13 plan check done
- [ ] If you placed `broll` scenes — the two slots' `after` differ · each slot has `narration: []`
      · `src` is the same real PNG as `SCENES[after].visual.bg` (made with the image model saved
      in `.social-flow/models.json`, in the episode's visual-style preset) · `duration` (used
      length) is 8 or under with a comment giving the reason (not stretched with a palindrome)
- [ ] If you placed a `visual.video` scene — points type · `duration` inside the route's one-call
      cap (seedance 2.0 grades 4–15, 2.5 4–30, server-validated) · `narration[].img`
      unused · the source `bg` is a real PNG from the saved image model
- [ ] Each generated shot records its route, camera, action, closing state and sound. Review the compiled request when generation is requested.
- [ ] **Every generated-video shot has all four `visual.camera` slots filled** (§camera) — b-roll,
      motion background, and quote speech clips. An empty `end` is the defect this checks for;
      `movement: "static"` is a filled slot, not an empty one, and `speed` is the one slot that
      stays empty on a static camera
- [ ] **A generated clip's `duration` matches what the cut is for** (§cut length) — an insert
      isn't 8 seconds because 8 was the default
- [ ] **`visual.character` names whoever from the channel cast is on screen** (§character
      reference) — the subject of the shot first in the array
- [ ] **Every generated-video shot says what it sounds like in `visual.audio`** (§clip audio) —
      left blank, the engine invents speech under the narration. A clip planned silent
      (`generateAudio:false`, every full-video cut) has nothing to describe and skips this check

## Existing generated clip input (`visual.reuse`)

Use `visual.reuse` to import a previously generated clip as a cover or points cut.
This is a local input contract, separate from the generation output `visual.video.clip`.
Do not declare both, or label generated footage as `source:"recording"`.

```js
visual: {
  picture: 'ai-video', overlay: 'none',
  action: 'The person turns toward the door.',
  why: 'The turn reveals the change in movement.',
  reuse: {
    clip: 'clips/previous-hook.mp4', // already trimmed; relative to storyboard/
    sha256: '<64 lowercase hex characters for these exact bytes>',
    sourceEpisode: 'channel/episodes/original-episode',
    sourceRange: { start: 1.25, end: 5.25 } // original timeline, seconds
  }
}
```

`sourceEpisode` is a human provenance record. It is not authenticated and its original
directory need not exist. `sourceRange` is also provenance: the checker cannot prove which
original frames were selected. It checks that `end - start` equals `scene.duration`
(within 0.001 seconds) and the supplied file duration (within 0.05 seconds, allowing one
24fps frame of container rounding). A larger mismatch is an error. No automatic trimming,
looping or freeze padding occurs. Supply MP4, MOV, M4V or WebM with at least a
720×1280 portrait or 1280×720 landscape source. Assembly scales it to the format's
1080p output canvas; scaling does not add source detail. Both selection and ready checks
use this source minimum, regardless of the clip's age. Absolute local paths work; `.work/` resolves from the episode directory.

### Importing existing files without old metadata

Missing import metadata or review records call for local inspection, not regeneration.
Keep the actual source dimensions visible in the episode notes. Use the read-only helper:

```bash
node skills/produce/references/inspect-reuse.js /path/to/trimmed.mp4 'channel/episodes/original' 0
```

Supply the known original start time as the last argument. For a whole original file it
is 0. The helper prints the measured duration and dimensions, SHA-256, and a `reuse`
record. Copy `reuse` to `visual.reuse` and set `scene.duration` to the measured duration;
remove conflicting generation fields. If the original episode is unavailable, describe
that provenance honestly. Recover unknown trim offsets from the source or use the whole
original file; do not invent offsets. Hash the final trimmed bytes, not a different copy.

Play the imported clip and record a current review against the new shot plan. The helper
does not fabricate playback evidence. Missing old source images, prompts or previz files
do not require rebuilding the old generation. Keep hash, duration, motion and playback
checks; repair missing records from the existing media. A 720p source is eligible without
an age-based exception or paid regeneration. Inspect clarity at the output size during
review. If it fails, try another existing clip or a local trim before proposing a new
paid generation, which needs the user's explicit authorization. Reuse-only video generation
costs stay at $0; metadata repair is not a generation request.

Reuse keeps the current screen policy: `shot.render.mode:'generated_video'`,
`purpose:'live_action'`, `motionEssential:true`, `action`, `whyNotStill`, `visual.why`,
and `shot.videoDesign.motion` remain required. Nothing is drawn over the imported clip —
no title, caption or subtitle; a subtitle file is a separate sidecar made only on request. Do not
combine this handoff with `visual.video`, `clip`, `renderedFile`, `source`, `slide`,
`engine` or `prompt`, or use it on a quote, b-roll or outro entry.

A hybrid episode may contain zero new generations and one or more imported clips;
zero of both is rejected. Imported clips are reported separately as `reusedClips` and
are excluded from both generation prices and hypothetical mode comparisons. The selected
reuse-only hybrid estimate is final at $0. Existing `visual.video.clip` outputs still
count toward generation and retries even when the output file already exists.
`comparison.hybridShots` indexes eligible non-imported shots, starting at 1.

`check-production --selection` verifies file hash, dimensions and duration before any
assets. Approval fingerprints include the import metadata. `--before-call N` rejects an
imported shot, and `seedance-route.scenePlan` returns no generation plan for it.
`--ready` reads `video-review.json` for each imported cut, even in hybrid mode —
`planDigest`, `videoSha256`, full playback, reviewer/time, start/middle/end seeks, motion
evidence, concrete visual observations and open defects — and reports a missing or stale
entry as `not_reviewed` with a warning (`check-production.js`); it never fabricates a pass.
It does not need the old generation's source image. This validates recorded review
evidence; it does not automatically judge visual quality or authenticate the reviewer.

The assembly manifest uses the exact imported clip without wrappers, overlays or zoom.
The builder rechecks its hash and uses the normal continuous video path. The computed
card duration must match the imported file within 0.05 seconds; otherwise adjust the
card audio/timing before assembly. A shorter card cannot silently trim the import.
The cinematic edit compiler rejects nonzero `edit.in` and outgoing live handles for
imports; use cut or dip after an imported cut. New generated sources retain normal edit controls. If the original
sound is needed, provide it explicitly as the card audio; video inputs do not implicitly
mix their audio. `STORY.transcripts` may reference `reuse.clip` for verified original speech,
with times relative to the trimmed file. Review the final sound and subtitle timing as usual.

### Shot camera preset: drone fly-through

`visual.camera.preset: "drone-flythrough"` adds a shot-level cinematic/FPV flight to the
episode look. Its trajectory generates the four camera slots and both previz camera paths.
Follow [drone-flythrough.md](drone-flythrough.md) for the schema, preparation command,
plan binding and review. It is not a ninth episode style or a Google Earth importer.

## Persistent 3D locations

`shot.location` binds a versioned location manifest, state, numerical camera and required object IDs. `visual.location` stores rendered references, approval, generation receipt and pixel review. Use `location_manage` to author these records; do not fabricate hashes or approvals. See [location-assets.md](location-assets.md) for the schema, browser proposal workflow and generation handoff. Boards without location bindings remain compatible.

Optional `shot.location.blocking` holds persistent actors with complete start/end world
poses (floor position, body yaw, gaze target and held object IDs), plus an optional action
axis. `endStateId` selects the closing set state. Related cuts use `continuityGroup`;
an incoming `continuityBreak` explains intentional discontinuity. Cross-shot differences
produce advisory findings. Render this plan before generating images. The location
`previz` action writes both source references and `visual.video.previz.locationBinding`
from the same set, camera and blocking; changed inputs or clip bytes invalidate the binding.

## Character performance (story-v2)

New boards follow [character-led scenarios](character-scenarios.md). `narration[]` remains the
production speech array for both dialogue and narration, with explicit `speaker` IDs. Shot
`performance` records ordered actions and speech-group references; STORY references use event
indices. A silent action can deliver the opening, payoff or close. The thesis need not be spoken.


### Semantic technique selections

`shot.techniques` stores `[{id, reason}]` selected from `film-techniques.js`.
The id names a real technique; reason explains this shot's information or action.
The catalogue covers character references, camera movement/angle/viewpoint/focus,
framing and timing. Each entry owns a distinct SVG, label, use, instruction and
legacy field mapping. `storyboard_read` returns it by default; the HTML exporter
ships `film-techniques.js` and `film-techniques.json` offline beside `scenes.js`.

Select one starting framing and one timing purpose, plus the references and camera
attributes actually needed. Do not select every technique to increase variety.
Keep `shot.size`, `shot.angle`, `visual.camera` and selected techniques consistent.
Angles, focus and viewpoint may coexist with movement. `camera.rack-focus` is
independent of `camera.static`; selecting both means a fixed camera shifting focus.
The video prompt compiler includes selected camera instructions. Character and
framing entries describe source-image requirements; timing examples never override
measured speech/performance or provider duration constraints. Unknown ids fail input
validation; creative conflicts are advisory and remain visible for correction.

Canonical sizes: MFS = mid-thigh; MS = waist-up; MCU = chest-up. Old composition
keys remain readable; new shots use the distance key and spell out OTS/two-shot/POV
in framing. Editing a selection does not certify or regenerate existing media.

## Motion graphic plan (version 1)

Optional `shot.motionGraphic` records the semantic type independently of `render.mode`. New motion-graphic shots follow [motion-graphics.md](motion-graphics.md). The shared catalog and MCP storyboard input expose type, intent, reason, evidence, style, beats and content. `motion_html` executes seekable abstract motion scenes; it does not replace physical mesh or recorded-evidence routes. Existing boards without this field retain their previous behavior.

### Audience-only effects

`story_sequence` marks a new story-first board with `STORY.audienceSoundVersion:1`.
On these boards each `STRUCTURE.scenes[]` entry starts with `audienceSound:{decision:"undecided"}`
unless the author supplies a decision. With `story_scene`, set `audienceSound` to
`{decision:"use",reason:"Her hand stills before anyone else notices the signature."}`
or `{decision:"none",reason:"The witness's pause lets the denial land."}`. Read
`storyboard_read.audienceSpotting` for the scenes awaiting a decision, a `use` without a cue
or a `none` with a cue. An explicitly placed span can cover several scenes. A `none` here
leaves room tone (`sound.ambience`) and music (`scene.music`) under their own controls.

A `use` decision can also carry three optional strings. For example:

```json
{
  "decision": "use",
  "reason": "Let the audience share his certainty while the outcome is still open.",
  "perspective": "The contestant who expects to win",
  "shift": "He looks up from their joined hands and grins.",
  "exit": "Clear the first syllable of the referee's start call."
}
```

The scene card and `audienceSpotting.scenes` show these notes. Write the cue's actual
start and end on its shot after checking the take. Older decisions with only a reason
remain valid.

`sound.effects[].audience` stores `intent`, optional `caseId` (001–120), `release`, and the
observed `timingBasis`. The event has a stable `id`, `sfx`, `trigger` and `description`, with
`delivery:"post"`. Optional `end:{shotId,atSeconds}` accepts a number or `"end"`;
`fadeOutSeconds` fades that event at its end. On `place`, optional `sourceStartSeconds`
chooses the in-point within the original WAV. It defaults to zero. Set `fadeInSeconds`
for a gradual entrance within the playable excerpt. A cut into the source uses at least
a one-millisecond fade. Omit either field on a later placement to keep it, or pass
`null` to clear it. Playback stops when the WAV runs out. Choose
a WAV long enough to reach the release, with any rising pitch, swell or changing texture
already in the recording. For a new instrumental cue the music brief is
`sfxEntries[id].prompt` when one is written, else the plan's `description`. The detailed board read and `music_plan` with the `sfx` name return it as the pending Google Lyria source. Its WAV plays independently of `MUSIC.$timeline`. A registered channel sound
can be reused with `sfxEntries[id].asset`. Keep physical sounds already present in the
selected video on its soundtrack. Plan, place and remove through `storyboard_apply.audienceEffects`.
On an existing board, `{op:"plan",source:"music",...}` sets `effect.audience.source` on
that event alone. Bind the Lyria WAV in the SFX entry even when the same ID exists in the
channel catalog. Omit `source` on a later edit to keep the choice or pass `null` to
restore the board's default. A scene's `audienceSound` records the editorial decision
independently. Both edits work on older boards with no `STORY.audienceSoundVersion`.
See [situations](audience-sound/index.md) and [production timing](../../produce/references/video-sound.md#audience-effects).


## Continuous shots

Choose `shotVideoVersion: 2` on a new generated board with `storyboard_scene` and
`scenes: []` after `storyboard_sequence`. Write scenes next. Each `pictureBeats[]` entry
describes evidence the audience needs. Reuse `setupId` for a continuing view.
A held camera cannot cover two different setups. State the
scene's `videoDirection.stagedAction` decision. Give each action exchange distinct ordered
`start`, `change` and `reaction` beats. They can all fit on one shot.

On a single camera run of up to 14 seconds, keep consecutive lines, speakers, poses and
reframing together. State the first boundary as `scene_start`. Explain a `setup_cut`,
`editorial_cut`, `time_cut` or `duration_cut` by what the viewer sees and when.
Use a natural break if a longer performance requires another call. Preserve all speech,
order, pauses, overlaps, screen direction, prop ownership and entry and exit states.
Set `spokenSeconds` on a rehearsed line. Include its internal pauses and leave
the lead-in and tail-out to the acting cues. For each line, allow the longer of
the measured reading and the language estimate. Omit this value until a
reading is available.
An unmeasurable line or an untimed solo action still leaves the rest of the
performance as a minimum. Supply the staged total before approving the take.
Keep an H3 pace override between that total and 14 seconds. The adapter rounds
up to the model's frame grid only after the shot passes this check.

The first moment's `visible` is the opening. Omit `shot_prompt.start` or
repeat that exact state. To change it, revise the moment and its guide together,
then check the opening picture again. The writer records `videoPromptBasis`
when saving the shot's prompt. Leave that field to the writer. If the direction
changes, `prompt_read` keeps the prior text with `refreshRequired: true`.
Update that shot's wording before planning, approval or dispatch. A review
caption edit alone keeps the current prompt.

Words the viewer reads on an object go in the shot's action or moment, in
quotation marks: `the next pane slides in and forms "레어 아이템"`. List the same
words in `shot.visibleText` (`shot_prompt.visibleText`, e.g. `["레어 아이템"]`).
`prompt_write` reads a quotation as speech unless the sentence names it with a
known form such as `the sign reads "…"`, or the shot declares the words. A draft
that needs the declaration is saved as the `promptTemplate` that `video_plan`
returned: planning on gateway H3 refuses it once it asks for anything the
planner did not write, so change the wording on the board. Other engines and
Flow do not use the declaration. The list adds nothing to the prompt and keeps
the camera review, a saved draft and a finished take current. Never list a line
someone says. Camera directions and `landing` take no quotations: write `the
pane shows its name` there. The board check reports `visible_text_undeclared`
and `camera_quotes_text` while the shot is still being written.

When a beat locks source dialogue, give each utterance a distinct
`sourceSpeech.sentenceId` and preserve its `source`, `text` and UTF-16 offsets.
Include `sourceSpeech.speaker` when the script identifies the speaker.
A single turn can contain several sentences. Keep separate turns in order on
the same shot. For fragments of one line, repeat its `sentenceId` and speaker
on the adjacent narration entries.

For example, these three moments cover two beats on one held shot.

```json
{
  "scene": 1,
  "place": "Bus stop",
  "summary": "She gives her fare to the child.",
  "duration": 6,
  "boundaryBefore": {"kind": "scene_start", "reason": "Show both hands and the fare."},
  "cameraWork": {"technique": "camera.static", "reason": "The coin stays in sight."},
  "moments": [
    {"id": "palm", "beatKey": "fare", "visible": "A coin rests on her palm.", "pictureNeed": "opening", "caption": "Her last coin"},
    {"id": "pass", "beatKey": "fare", "visible": "The coin lies between their hands.", "pictureNeed": "required", "caption": "The handoff"},
    {"id": "gift", "beatKey": "gift", "visible": "The child closes his hand.", "pictureNeed": "required", "caption": "Fare received"}
  ]
}
```

Use `pictureNeed: "optional"` for a useful extra pose and `"none"` for a state conveyed
by direction alone. Supply descriptions in order. Keep times, labels and arrows off the
pictures and leave per-picture times out of the prompt. `atFrame` is an optional Blender
sample. A guide from a different angle can show a pose with `referenceUse: "pose"`.
A camera anchor always describes the actual composition. Use `momentIds: ["pass"]` on
a matching camera guide to reuse one drawing for both purposes. A full move needs its
start, any necessary via composition and end. Name the people and props in
`visibleSubjects` and specify `visibleHands` or `visibleRegions` for critical details.

Include `feel`, `info`, `size` and `why` with `cameraWork` on the draft. The preview returns the opening `size`, any already-authored `angle`, and an `endSize` when the end guide specifies one. Set the final bounds separately in `landing.crop`. Recheck the opening after an intent change. At `shot_icons`, commit `angle` (and explain any non-eye height in `view.reason`), and preserve an authored view by editing its size, angle and crop together.

Read the current board hash and call `shot_composition_preview` with `path`, `sceneNo`,
`expectedSha256` and the complete ordered `draft` array. A `ready` result signs this
version of the proposed shots. Save the same rows with `storyboard_shot` as `shots`
alongside `path`, `expectedSha256`, `proposalId` and `completeScene`. Repeat the preview
after a change. `completeScene` checks coverage. It cannot invent extra shots.
`storyboard_read.shotCompositions` shows the groups, length source and blockers.

Inspect the opening and record it with `shot_image`. Use its one-based `guideFrame`
for each later picture. A required image must have a verified file and matching staging.
On `STORY.actionPolicyVersion: 1` boards, gateway H3 sends the opening, each change phase,
required compositions and camera anchors in order. Other acting poses stay local.
For premium models with motion inputs, attach the [dedicated cuboid clip](action-direction.md#action-references-by-model)
in `shots[].motionReferencePaths`. Pass null to clear it before selecting H3.
To choose production stills for a single continuous H3 shot, set `shots[].actionGuides`
in `storyboard_shot`. The shot stores the list in `videoDirection.actionGuides`.
Start with the opening. List guide IDs, moment IDs, one-based `guide-N` selectors or
storyboard-relative paths in performance order. Include all required compositions and
camera anchors. Count cast and other references toward H3's nine pictures. Exclude
Blender previews and proxies. Pass `actionGuides: null` to clear the selection.
Check `video_plan` for that `sceneNo` and `part` equal to the shot ID. Check
`requiredPictures`, `guideFrameInputs`, the bound labels in the final prompt, model capacity and approvals.
Recheck after any input changes. The model's frame grid may add a handle beyond the
authored run. Decide the trim from playback.

A preview of an older board is read-only. It can suggest joins. Leave existing shots,
jobs, selected takes and approvals on their recorded version. An unknown version
cannot be used for writing or submission.
## Shot video (`STORY.shotVideoVersion: 1`)

A board raised with `story_scene {shotVideoVersion: 1, scenes: []}` generates one shot per model call. The scene record keeps place, time, event, speakers, `speakerReferences`, `render`, `exitTransition`, music, `pictureBeats`, the worded policies of `directionDefaults` and, in `videoDirection`, `stagedAction`, `sound`, `dialogueVoice`, `fps`, `emotion` (its emotional arc, sent to no call), archived `promptDrafts` and an empty `openingPositions`. It has no `parts`, `frames.start` or `frames.end`, none of the call keys in `videoDirection` (`prompt`, `durationSeconds`, `h3Pacing`, `referenceContinuity`, `keyframes`, `oneTake`, `audio`, `sourceVideoPath`, `motionReferencePaths`, `action`, `camera`), no filled `openingPositions` and no camera rows in `directionDefaults` (`cameraMoves`, `cameraHolds`, `cameraRest`, `camera`); a write that adds one is refused (`shot_video_owner`). The shots of one scene join on straight cuts, and `exitTransition` is the edit after the last one. The sections after this one on scene video direction, scene parts and scene-owned camera describe a board without the marker. The shot card carries what one call needs:

```js
{
  id: "s0112", scene: 1, pictureBeat: "king-orders",
  duration: 7,                          // only a staged action that runs longer than the shot's lines, in seconds
  referenceImage: "images/s0112.png",   // the start image
  shot: {
    cameraWork: {                       // written by shot_icons move; required on a generated shot
      technique: "camera.dolly-in", cue: "The king lowers his hand.", target: "the king's face",
      path: "Travel forward along the aisle toward the throne.", end: "Close on the king's eyes.", speed: "slow"
    },
    // or a held frame, always with its reason: {technique: "camera.static", reason: "The order lands on a still face."}
    // or a micro move: {technique: "camera.dolly-in", amplitude: "micro", scale: 1.05, cue, target}
    videoDesign: {before: "…", action: "…", after: "…"}   // shot_prompt: opening state, action, closing state
  },
  visual: {video: {openingPositions: [/* shot_prompt: where this shot's people start, inspected on the start image */]}},
  videoDirection: {prompt: "…"}         // only what this call states itself: prompt, emotion, sound
}
```

A shot's call is sized from what the shot holds: the seconds its lines take at the board language's rate, or a longer staged action the author states as `duration`; a shot with neither asks for the model's shortest clip, and `story_shot` `duration: null` removes a typed length. The model renders the request on its own clip grid (`video_catalog` `clipFrames`), the take is kept whole and `edit.in` and `edit.out` choose the cut. A cue sentence an earlier whole-scene call left on a shot's `performance` action events is not sent to the shot's call: its `videoDesign.action` is the one statement of what happens. One call is `video_plan {sceneNo, part: "s0112"}` and its take key is `1-s0112`. `shot_image` draws a generated shot's picture as that start image whether or not `role:"shot_reference"` is named, and refuses `scene_start`, `scene_end` and an end frame of a generated shot (`shot_video_owner`): a later composition of the same shot is one of its guide frames, and a `first_last` frame plan asks for no end image there. An image draft saved as `start` is read for that start image, and a draft for a frame the board does not have is refused the same way. Nothing stands in for the start image: a generated shot whose `referenceImage` is empty reads as having no picture and its call is refused (`shot_image_required`), also when a guide frame, a timed pin or `visual.frames.start` holds a file. The raise writes there the picture the scene-contract board read for each generated shot (a timed start pin, its call's opening, an opening guide frame or a stored start frame), so a raised board keeps every shot picture it had. Reference pictures stay in `visual.references[]` and guide frames in `guideFrames[]`, counted against the adapter's `pictureInputs`. A shot's `videoDirection` takes `prompt`, `emotion` and `sound` and no other key; the call reads those three alone. Its opening positions are the ones `shot_prompt` records on the card (`visual.video.openingPositions`), and the raise puts a call's positions there on its first shot. A route that prints opening positions (LTX scene mode) reads them as the call's opening and refuses a shot that shows a cast member with no position (`openingPositions: missing opening position for <id>`); gateway H3 prints none and states the opening through the shot's opening state (`videoDesign.before`).

The raise (`shot-video-raise.js`) returns one row per scene as `shotVideoRaise`: `shots`, `calls`, `moves` and `holds` (camera rows moved to shots), `undecided` (shots left with no camera work), `unlengthed` (shots that shared a call's length, which is not divided among them), `statesPlaced`, `statesNotCarried` (`{shot, state, text}`: a continuity sentence the shot already states in other words), `soundsNotCarried` (`{shots, text}`: a later part's sound that several shots shared), `unstated` (shots still missing a state) and `secondsBefore` and `secondsAfter`. A value no shot can take refuses the raise (`shot_video_raise_unsupported`). One of them is an older shot `timeline` counted from another shot's first frame (a `startFrame` other than 0, or a `transition` other than `open`): a shot's own call starts at that shot's first frame, so its interval, pins and cues would be read from the wrong place. A timeline counted from its own shot's first frame stays on the card and still feeds that shot's call: its framing and action words reach the composed prompt, and its `openingPositions`, which `shot_prompt` writes there too, are read ahead of `visual.video.openingPositions`. A first shot whose timeline pins another opening picture than its call's refuses the raise, as a second start image does. `video_plan` refuses a shot whose timeline comes in on a transition (`scene_video_timing`).

## Scene video direction

Before composing shot images, use `story_scene.directionDefaults` on the scene. Each field is optional. For example:

```js
directionDefaults: {
  camera: "camera.static",
  axis: "Keep the camera on the window side of the table.",
  continuity: "The sealed envelope is beside the brass lamp.",
  lighting: "Late afternoon light enters through the window.",
  attention: "Follow the unopened seal, then the witness's reaction."
}
```

### Shot light

`directionDefaults.lighting` holds the one usual light of the scene. Two times of day or a before and after in that sentence reach every shot of the scene. Put each light where it happens:

| Light | Field |
|---|---|
| the scene's usual light | `storyboard_scene.directionDefaults.lighting` |
| a shot that opens in another light | `shot_icons` `light`, saved as `shot.light` |
| a change inside a shot | `visible` of the moment where it changes and of every later moment |

`shot.light` replaces the scene lighting for that shot only: the next shot returns to the scene. `null` removes it. It is English and needs `STORY.shotVideoVersion`; older boards refuse it (`shot_light_scope`). The start picture then takes materials and colours from the place picture, not its light, and drops `style.lighting`. Later pictures of the shot get no lighting sentence, so their moments state it.

For physical contrast, rim separation, face shadow, eye catchlights, background falloff or in-shot lighting turns, author structured `directionDefaults.lightingSpec` on the scene and `shot.lighting` (`inherit_scene`, `angle_and_exposure`, or `motivated_change`) via `shot_icons` (with optional `guideFrames[].lightingPhase` for `before`/`after` guide frames). Structured lighting compiles into Blender lighting studies (`lightPreview: true`), sheet-decoupled shot image prompts (and `shot_image {editExisting: true, relight: true}`), and positive video lighting locks across H3, Google Flow and hosted video routes while leaving legacy unstructured boards byte-identical.

A new shot light makes the shot's pictures, saved video prompt and scene camera review stale. The Blender grey guides stay valid when only structured lighting changes (re-run `lightPreview: true` to refresh optional lighting studies). Saved picture words are kept and reported (`draft_light_check`), because they also hold seats, clothes and framing. A saved video prompt goes out as written, so name the new light when you rewrite it.

Choose the light with [lighting direction](lighting-direction.md).

Use a movement ID from the film technique catalogue. Leave a shot’s move unset to inherit the default. To restore inheritance on an existing shot, call `shot_icons` with `move:null`. For a single dolly, set that shot’s `shot_icons.move` with its speed and target. The next shot inherits the scene default again. Describe each move once. Existing free-text `videoDirection.camera` supplies the camera default when the scene has no catalogue choice. Each shot can override movement and specify the current axis. Local light and shot state add detail to the scene lighting and geography. An explicit replacement layout in `shot.space.continuity` carries forward from that shot. An explicit axis crossing establishes the new side for following shots. The review page labels each icon with its scope. Location, light and spatial continuity inform the shot images. The scene request carries shared direction once and puts exceptions in their shot intervals.

The scene's narrative attention applies throughout. A shot separately records its sharp subject, any focus pull and its opening view. The closing-state icon and video request also read `visual.frames.endState` when the shot has no separate ending in its video direction.

New story-first boards carry `STORY.scenePlaceVersion: 1`. Name one physical set in `STRUCTURE.scenes[].place`. Each picture shot names its filming `place` or shares the scene’s `locationId`. Two angles or front/back panels of one set can share a scene. Show another set in a separate scene. Earlier boards inherit the scene place and report conflicting shot bindings. `storyboard_read.sceneVideoTiming` sums the ordered generated shots against the selected API before images are made.

Save `videoDirection` in `STRUCTURE.scenes[]` with `story_scene`. Its fields use English. Keep the original spoken text on the ordered shot cards.

`videoDirection.prompt` holds the complete prompt for the current scene. When the user requests a new scene boundary, call `story_scene` with `split: {beforeShot}` and include both scene records with their complete prompts. Give the parts consecutive playback numbers. Later scenes, their shots and sequence payoff references move forward together. The moved shots retain their IDs, lines and durations. Their scene-frame intervals, image frames and dialogue cues start at the new scene origin. A new take reads the current board again.

```js
videoDirection: {
  openingPositions: [
    {character:"miran", images:[1,3], position:"near left, already standing with her back to us at the witness rail"},
    {character:"nephew", images:[2,4], position:"far right, seated behind the counsel table across the aisle"}
  ],
  emotion:"The nephew’s disbelief turns to anger. Miran feels the weight of his accusation.",
  action:"He rises behind that same far-right table and points across the aisle at Miran."
}
```

The planner requires `openingPositions` and `emotion`. Use an empty array for a scene without people. An unreferenced person can have `images:[]`. Optional `action`, `camera` and `sound` describe what must happen in this scene. Each `story_shot.timeline` carries the scene-relative start and exclusive end frame, incoming transition, English framing and action. Its images name their file, frame and role. A scene generation reads all shots in playback order and shares one audio input across them. See the [scene input contract](../../_shared/video-routing.md).
