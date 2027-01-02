# Directing grammar — feel first, then the technique (SoT)

**What this file owns.** For every shot the storyboard writes down **what the audience should
feel or understand at that moment** (`shot.feel`), and only then picks the technique that serves
it — the shot size, the camera height, the frame space (what is where, which way it faces), the
move (on generated video), the cut length, and what the shot sounds like. This file is the source
of truth for that mapping: feel → size · angle · space · move · length · sound.
`../../produce/references/video-model-selection.md` §Camera stays the source of truth for
**engine vocabulary and routing** (which word each vendor understands, moves per cut per model);
`scenes-schema.md` owns the field contract. When the three disagree, the field contract wins on
shape, this file wins on "which technique", the engine file wins on "which word".

**Why feel comes first.** A camera choice made after the picture is a label, not a decision. The
lesson the sources repeat in different words: the size is the audience's distance from the
person, the angle is the seat you put the audience in, and the audience never notices either —
they just feel "lonely", "he's dangerous", "I'm in the room". Written down first, the feel tells
you which of the four dials to turn; written down after, it only explains what you already did.

**And in short-form the dials serve the drop-off curve, not the look of the panels.** The
variable the storyboard manages is stop · hold · satisfy · act (scenes-schema §playback order)
— on a short: the hook that stops the thumb, the drips that hold by paying curiosity in
stages, the beat that satisfies (the last drip when the answer is held, the cover itself when
the episode states its result and the drips then earn it), and the act — the spoken CTA plus
the one line a viewer can pass on. On long-form: the first frame that
stops the thumb, the hooking that holds it, the result that pays the promise (on a story
arc, the payoff after the turn). A size or an angle is picked because it makes the viewer feel what that beat needs,
and a "cinematic" choice that doesn't serve the beat is a choice against the episode.

**Evidence grades.** Every row carries one of three marks. `[study]` — a peer-reviewed
measurement, cited in
[the camera research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-15-ai-video-camera-technique/index.html).
`[course]` — a craft rule from a filmmaking course or a practitioner's guide. `[vendor]` — the
engine's own documentation. A `[course]` rule is the craft consensus, not a measurement — it
tells you what most crews do, and it is the right default until a `[study]` row says otherwise.

Sources: the film-directing daily course, lessons L01–L06 (shot units · shot sizes ① ② · camera
angles · the 180° rule · the 30° rule, sent 2026-08-16 ~ 2026-08-22); "AI 영화 제작 가이드 —
AI 영상 퀄리티 3배 높여주는 8가지 비법" ("AI Filmmaking Guide — 8 Secrets to 3× AI Video Quality", AI Astra, YouTube `sHs0_iZJxHk`, 2026-08-21 — chapters
camera overview · movement · angle · special techniques · framing · duration); Higgsfield Academy's
movie-making track, 7 courses / 75 lessons (read 2026-08-24 — §9); the camera technique research
above (the `[study]` rows).

---

## Distinct shots carry distinct information

Plan the opening state and composition before assigning an image. Shared character sheets
supply identity, not a portrait to reuse for every line. Compare return shots of the same
person as well as adjacent cuts; alternating two speakers can conceal repeated setups.
Follow [opening-frame planning](visual-direction.md#plan-each-opening-frame-before-assigning-images)
and inspect actual source images together before video generation. Different camera-move
labels or filenames do not establish different pictures.

Choose boundaries when an action, discovery, relationship or emotional state changes.
A reply can play in the same camera run. Cut when a new view of the listener or shared action carries the change.
Consecutive lines by one character can play over one coherent action. Follow
[dialogue coverage](dialogue-coverage.md): choose who speaks in each setup,
then choose its size and angle. Use speaker-facing OTS/reverse when a face carries the change and keep
a listener without a line silent, even in a two-shot. A silent picture can use image2video. Keep mouths closed for an inner thought and supply the character’s exact words and private delivery in the native video request.

Before choosing movement, describe what the viewer sees now that the previous shot did
not show. Compare neighboring frames by subject, scale, viewpoint, occupied screen area,
foreground/background and visible action. A different move name or adjective does not
make the same frontal phone-holding portrait a different composition. Keep a repeated
frame when a callback, sustained reaction or deliberate comparison earns it; explain that
purpose. Do not rotate angles or impose a minimum diversity count.

Write `feel` for the beat's actual change and `space` for the actors and props visible in
that frame. Do not copy a two-person layout into solo shots or reuse one mood across a
changing scene. Derive `edit.post` from the gesture, reading time or reaction that needs
room; a blanket pause after every sentence creates repeated waiting.

`cutType: action` and `reaction` describe function, not size. A thumb pausing over Send
can be a hand insert; a reaction can be a small figure facing an empty chair. Resolve
contradictions among `size`, `space`, `videoDesign`, prompt and previz before handoff.

Example: waiting at a table can show the empty opposite seat; sending the reply can show
only hands and the phone; relief can end on a face as the phone drops out of view. Each
frame reveals a different part of the beat without changing the scene's geography.

When revising composition or visible actors, reconcile `visual.character`, cast references
and partial appearances with what the frame actually shows; an offscreen speaker is not
a visible actor, while a hand or shoulder still needs the correct identity. Recompile the
image and video prompts from the revised plan. Do not carry an original `STORY.review`
score or production approval forward as proof that the new plan was reviewed: mark
superseded review evidence stale or unreviewed and preserve the original record as history.
Existing authorization remains valid within its recorded scope; distinguish that authority
from validation of changed inputs. These are revision and review practices, not new gates.

### The deciding change wins the frame

Read the whole exchange without its shot breaks. Keep the exact words, speakers,
delivery, pauses, concurrent action, sources and reveal order. For each turn that
changes the meaning, use `feel` and `info` to name who changes, what triggers it
and when the audience has to see it. Show the before, trigger and after in ordered
`moments[].visible`. Name the strongest rival at that instant. A sharp face can
still lose to a nearer face, moving hands or a swinging pendant. In one saved
`mcu` the listener's face took 15 % of the frame height and the foreground face
24 %. Both were sharp. The wrong face led.

Judge each person by their own size in the frame, not by the shot's label. In 372
generated pictures of people the largest detected face had this median share of the frame
height. These are typical sizes, not limits, and everyone else in the picture is smaller:

| | `mfs` | `ms` | `mcu` | `cu` |
|---|---|---|---|---|
| 9:16 | 7 % | 9 % | 19 % | 30 % |
| 16:9 | 10 % | 15 % | 26 % | 46 % |

When an expression carries the change, aim for roughly the `mcu` share by the time it
changes. Below that, compare closer coverage. A listener at the far end of the table in an `mfs` on the
speaker is a full figure, however clear the light. The question or line that sets the turn
going counts too: show the face that asks it when what it wants or hides is in that face.

Rehearse three ways to show the same performance.

1. **Hold.** Stage the hands and the other face so the change draws the eye first.
   Keep both people together when simultaneous reactions make the joke or show a
   difference in expectations. A shared view also shows the distance in an embrace.
2. **Redirect attention.** Try a focus shift or continuous move. Specify the target,
   size and sharp plane at the cue. Arrive before the change begins. A close landing
   after a smile fades misses the smile.
3. **Cut.** Compare a dominant over-the-shoulder view (OTS), reverse or single.
   Use an insert when the object answers the question. Plan the return to the face
   that takes it in. A detail already legible in the listener's view can stay there.

Suppose a gift raises hopes of a confession. Stop the giver's hands and let the
cord settle before the listener looks up. Does the pause register before the
gentle reply? A hold can preserve the gap between hope and ordinary courtesy.
If the hands still lead, land on the listener earlier or cut to her. Compare the
reply from the other shoulder. Seeing both mouths proves neither expression led.

Discard any option that loses the cue, eyeline, prop ownership, speech binding
or intended ambiguity. Keep approved delivery fixed. A required speaking mouth
must still be in frame. Give a new view its own shot ID, opening reference and
native framing. Never hide a reverse in a pose guide or enlarge a crop in post.
Write the specific loss in `boundaryBefore.keepCutReason`, for example “His
shoulder hides her eyes as she looks up.” A speaker change, pose or camera label
alone earns no cut. Mark `requiresRead` and `readWindow` only for an interval
the edit must preserve.

Check each run against `min(14 s, route maxSeconds)` and the combined voice and
reference limits. Compare call count only among equally clear performances.
Count edited time, shots, calls and requested frames separately. For example,
at 24 fps an unpaired H3 request for 12.25 s needs 294 frames. The same action
split at 4.75 s needs 124 + 192 frames. Recompute for the actual route and
handles. Only a verified `video_group_preview` and explicit apply may pair eligible
H3 shots. Both keep their identities.

In review, record the first visual read before consulting intent or advice.
`dialogue_focus_review` points to moments to compare. It neither requires a cut
nor belongs in `conflictResolutions`. At delivery size watch the take muted, then
with sound and both joins. Check the first read, exact native lines, pauses,
speaker order and continuity against the plan.

### Size follows the information the viewer must read

Choose in this order: **new information → primary subject → necessary visible extent →
shot size**. An emotional change is information too: `feel` helps identify the expression
or relationship the audience needs to see; it does not choose a distance independently of
that subject. Name one primary visual task before adding context. Show enough surrounding
space to understand it, then choose the crop that keeps it readable at the delivery size.

| Primary information | Subject and extent to retain | Size decision |
|---|---|---|
| Hesitation or relief | The face and the expression that changes | A close view when a small expression carries the beat; include hands only if they contribute |
| Contact or manipulation | Hand, tool, object and their contact point | An insert that shows the relevant relationship; do not force macro if it cuts off the target |
| A changed object state | Food in the container, steam from a cooker, an empty compartment | Give the object enough frame area to establish that state; a person is optional |
| Exchange or connection | Both participants and the object or gap between them | A two-shot at the distance needed for the exchange, often medium; head count does not require full bodies |
| Place, isolation or an empty seat | The meaningful spatial relationship and its landmarks | A wider view when the space is the information; keep any essential object large enough to recognize |

Two-shot, OTS and POV describe participant arrangement or viewpoint, not camera distance.
Specify their crop explicitly: a waist-up two-shot differs from a full-body two-shot; an
OTS may frame a face or hands. Existing composition labels remain supported, but they do
not replace size decisions in `visual.camera.framing` and the prompt.

Do not ask a wide master to prove a tiny thumb pause, subtle smile, loose screw or distant
clock reading. Move closer, place the subject prominently in the foreground, or give the
small action another beat. If a new room and a small table wobble both matter, establish
the room and then show the fault, or choose a table-centered composition where the fault
is legible. A low two-shot of seated and standing people plus distant steam needs a clear
primary subject; it cannot give all three equal emphasis and assume each will read.

Match `shot.size` with the literal crop in `visual.camera.framing`, the generated prompt
and the previz. For example, waist-up MS and mid-thigh MFS are different instructions;
calling either one a two-shot does not resolve the discrepancy. Inspect actual images at
phone viewing size for the primary information, contact point and frame edges. Without
those images, report a planning assessment only. A varied size list or a high text-review
score cannot establish visual success. These are judgment criteria, with no fixed size
quota, insert ratio or automatic quality gate.

Episode-wide text bans must preserve essential visual information. A phone used for typing
needs a believable active display: use a lit interface without readable lettering, or angle
the screen toward its owner while keeping its active state apparent. Do not show a thumb
entering a reply on a visibly powered-off screen. If the beat depends on a food photo, show
the photo rather than hiding all screen content. Put essential readable messages in a
separate editorial screen consistent with the no-marks-over-video rule; a ban on generated
lettering is not a ban on photos, screen illumination or the object's usable state.

### Follow composition through production

The board handoff names the expected crop and visible subjects for each source image.
Compare the previz first frame with the generated source and neighboring source images:
are the subject scale, camera height/viewpoint, actor count, contact point and intended
frame edges preserved? A hand insert that acquires a face and torso has lost its crop,
even if the prompt still says insert. Fix the blocking if the previz itself is wrong;
otherwise correct the source within the authorized generation scope before using it as
the video start frame. Do not expect an image-to-video prompt to repair its input framing.

Compare the clip's opening, middle and ending frames with those sources and watch playback
for the planned action. Record which artifacts were inspected and which are absent.
Storyboard-only review evaluates the plan; it cannot certify source fidelity or motion.
These comparisons guide corrections and truthful findings, not automatic score gates or
permission for additional paid generation.

## Contents

- [1. Four dials, four fields — never merged](#1-four-dials-four-fields-never-merged)
- [2. Size — the audience's distance](#2-size-the-audiences-distance)
  - [2.1 What the shot has to show → the size that shows it](#21-what-the-shot-has-to-show-→-the-size-that-shows-it)
- [3. Angle — the seat you give the audience](#3-angle-the-seat-you-give-the-audience)
- [3.5 Frame space — what is where, and which way it faces](#35-frame-space-what-is-where-and-which-way-it-faces)
- [4. Move — what the camera does while the shot runs (generated video)](#4-move-what-the-camera-does-while-the-shot-runs-generated-video)
  - [The still lane — the camera the edit fakes `[blog]`](#the-still-lane-the-camera-the-edit-fakes-blog)
- [5. Feel → technique — conventions to compare](#5-feel-→-technique-conventions-to-compare)
- [6. Sequencing and rationing — the rules across shots](#6-sequencing-and-rationing-the-rules-across-shots)
- [7. Filmed shots — what the shooting script has to say](#7-filmed-shots-what-the-shooting-script-has-to-say)
- [8. Where each value goes](#8-where-each-value-goes)
- [9. Sources](#9-sources)

## 1. Four dials, four fields — never merged

| Dial | The question it answers | Field | Applies to |
|---|---|---|---|
| Size | Where does the frame cut the person — how far is the audience | `shot.size` | every shot |
| Angle | Where does the camera sit against the subject's eyes — which seat the audience gets | `shot.angle` | every shot |
| Space | What is where in the frame, and which way each thing faces | `shot.space` | every generated still; filmed shots when two people, or a person and what they look at, share the scene |
| Move | What the camera does while the shot runs, and where it stops | `visual.camera` (four slots) | generated video, and the still lane — a still's movement word picks its Ken Burns move (§4 still lane, §5 Still column) |

Size, angle and space are separate axes — size and angle `[course]`, space `[study]` (§3.5).
Keep the medium close-up and the eye level and move the person from the left third to the
right: only the space changed. Keep the person on the left at eye level and cut from a wide to
a close-up: only the size changed. Move is a fourth axis that only runs while the shot runs. Write them in their own fields so each can be judged, reused and
regenerated alone. `shot.feel` sits above all four: it is the reason they were set the way they
were.

`shot.info` and `shot.feel` are different lines — **`info` is what the viewer newly learns,
`feel` is what the viewer should feel.** "That the install is one command" is info; "relief — it
really is that short" is feel. Scene mode keys coverage on `info`; camera mode keys technique on
`feel`.

---

## 2. Size — the audience's distance

The measure is one thing: how much of the frame's height the person takes `[course]`. Far makes
the audience an observer, close makes them a participant. Wide shots carry information (where,
how many, how far apart); close shots carry feeling. Both jobs sit on the same dial.

The camera does not tell the audience where they are — a viewer knows only what is on the
screen `[course]`. That is why a wide shot's job is delivering information, and why skipping
the establishing shot loses three things at once: the place (a home, an office, a hospital),
the head count (a third voice later reads as an annoyance, not a surprise), and the distance
between people — and with it the temperature of their lines. One yardstick for the whole
ladder: the size is how far the audience stands from the person. `els` is a city seen from a
plane window, `ls` is recognising someone across the street, `fs` is sharing a lift with them,
`ms` is across a meeting table, `mcu` is across a coffee table, `cu` is the moment before they
cry when nothing else is visible, and `ecu` is when only the eyes are remembered.

Use the phone examples when scouting. Set the actual lens, camera position and listening perspective for each setup. A frame size can work with many distances and sound perspectives.

| `shot.size` | Name (on set) | Frame bottom / what's in | What it tells or makes the audience feel | Default use | Example phone distance (standing adult) | Example sound perspective |
|---|---|---|---|---|---|---|
| `els` | extreme long shot | person under 1/10 of the height (a dot) — the place is the subject | alone · powerless · the world is big · **or** scale when the frame holds many people | openings, endings, "nobody here" | 20 m or more | space (wind, traffic, echo) loud; no human voice needed |
| `ls` | long shot · wide | full body with room above and below, 40–60 % of the height | where we are, how many, how far apart — the **establishing** job | the first shot of a scene; situation explanation | 5–6 m — walk, don't zoom | space forward; lines may be faint |
| `fs` | full shot | head to toe, almost no slack, 85–95 % of the height | the whole body's action — walk, gesture, costume | action and movement starts here | ~3 m | balanced |
| `mfs` | medium full · cowboy | bottom at **mid-thigh** | two people talking, body plus a bit of room | two-person dialogue | — | balanced |
| `ms` | medium shot | bottom at **waist** | relation, gesture with context | dialogue, explanation with hands | — | lines clean, space behind |
| `mcu` | medium close-up · bust shot | bottom at **mid-chest** | face and hands together — the last size that shows both | news, interview, **talking-head speech, the hook cut** | — | voice clean, space well back |
| `cu` | close-up | shoulder line at the bottom, **crown lightly cropped**, almost no headroom | "look at this now" — the director's command; the emotion workhorse | the one line that matters in the scene | step back 1.5–2 m and use the 2× tele — never lean in | voice and breath forward |
| `choker` | choker | forehead to chin | emotion at its peak | once, at the peak | — | breath forward |
| `ecu` | extreme close-up | eyes only, mouth only, fingertips | detail, the peak of tension | name the detail and the change it reveals | — | the detail's own sound |

Record the visible scale in `shot.size`. A new shot records participant count in `shot.arrangement`, viewpoint in `visual.camera.view.mode` and editorial purpose in `shot.cutRole`. Use `shot_icons.arrangement`, `view` and `cutRole` to set them. The reader recognizes historical size labels such as `two`, `ots` and `reaction`; on their own they establish no scale. A medium two-shot can become an over-the-shoulder reaction without changing the crop. `mfs` ends at mid-thigh and `ms` at the waist on a standing person.

Two names from the set that are roles, not sizes — write the size and let `shot.info` carry
the role: an **establishing shot** is the first shot of a scene that
says where, when and how many at once, usually `ls` or `els`; a **master shot** is the
whole scene's action held in one wide from start to end, the floor the edit is built on — a
filmed-scene term, the coverage note the shooting script prints (§7).

Rules that come with the dial `[course]`:

- **Don't cut at a joint** — not the neck, wrist, elbow, knee or ankle. Cut mid-chest,
  mid-thigh, mid-shin. A joint cut reads as a severed body; a between-joints cut reads as a body
  continuing off-frame. It is the cheapest difference between an amateur frame and a pro one.
- **A close-up is made by stepping back and pulling in with the lens**, not by putting the camera
  at the face. 30 cm away the nose and forehead bulge. On a phone, 1.5–2 m and 2×; on a camera,
  ~85 mm full-frame is the convention.
- **Establish the place when the action needs it.** Lay the place and the head count with a long shot, then move in.
  Once the audience carries the room in their head, close shots can follow each other without
  anyone getting lost. A close opening owes no wide on the next cut (§6 rule 2): show the place
  when the audience needs it to follow the action.
- **Choose close-ups from the evidence.** A changing expression or body detail can earn
  successive close views. Remove unchanged portraits that repeat information; there is no
  per-scene or per-episode count limit. The cited close-up study measured a narrow response
  to its own stimuli, not a production quota.
- **Length follows the event.** Allow time to read the relevant geography or detail and to
  complete the action, speech and reaction. No wide-to-close duration ratio or minimum insert
  hold applies. Do not pad speech or add a silent wide solely to satisfy a ratio.
- **Sound perspective has its own point of view.** A wide view can stay close to a speaker and a close-up can keep a whole room audible. Choose the listening distance for the scene, then adjust it locally when the story calls attention to a sound.
- **Don't fake a wide by zooming out in a small room** — the frame size is right and the space
  goes flat. If you can't step back, stop at `fs`.

### 2.1 What the shot has to show → the size that shows it

Apply [content-led opening views](shot-view.md) to save the selected subject, crop and
viewpoint. This table supplies candidates, not shot counts or mandatory coverage.

#### Choose the opening size

Read `feel` and `info` together in the language of the board. Name the first visible
change that creates the viewer's response. Compare one wider composition and one
closer one. Choose the crop that keeps the cue legible at delivery size and leaves
the next discovery for its turn. Write the physical `size` and explain in `why` what
the alternative would lose. Use the same cue to decide whether the camera holds or
moves. Keep the opening, the last visible crop in `landing` and the next cut distinct.

| Intended response | First cue | Opening choice | When to change it |
|---|---|---|---|
| Dread or suspense | A figure behind an unaware person | `ws` with both visible | Stay wide until the viewer notices. If the audience must share the surprise, withhold the figure. |
| Fear or shock | Recognition on a face | `cu` | Keep the jaw and eyes. Move to `ecu` only if a tiny detail carries the turn. |
| Grief or sympathy | A faltering expression | `mcu` or `cu`, alone in the frame | Show the shoulders if the person folds. For absence, keep the empty seat in `ws`. |
| Tenderness or trust | Two people lean together | `ms` two-shot | Move closer when one person's glance becomes the discovery. |
| Anger or intimidation | One advances and the other retreats | `mfs` or `fs` | Stay on the retreat if that is where the danger registers. |
| Hesitation, shame or relief | Eyes lower or shoulders drop | `mcu` | Widen to `ms` when a hand betrays the line. |
| Joy, freedom or physical comedy | A leap, stumble or escape | `fs` | Show the outcome before cutting to a face. Use `cu` for a deadpan reply. |
| Awe, isolation or helplessness | A person dwarfed by their surroundings | `els` | Start closer when the size difference is the reveal. |
| Disgust, anticipation or resolve | One consequential detail | `ecu` | Establish its owner or cause first if the detail would be ambiguous. |

**When the turn rests on news, plan two pictures and their order.** One shows the news itself, clearly enough that
a viewer could name it. The other shows the person change because of it. A changed face
with no cause leaves the viewer guessing, and a cause followed by a face that has already
changed shows only the aftermath. One frame can hold both when both read in it. Who learns it
first sets the order:

| Who learns it first | The news itself | The person changes |
|---|---|---|
| The viewer | First, in a wide or deep frame or a view of its own that the person has not noticed | Be close on the face before they notice, so the change starts and ends in that frame |
| The viewer and the person together, and the news is where they are | After the face: pull back or cut wide to the place | At `mcu` or closer with the place still out of view, until the change has finished |
| Both together, and the news is a thing or another person | As they look: large and long enough to read, with the detail that says why it matters to this person | Back on the face in time to see it change |
| Both together, and the news happens to them, such as a blow or a crash | In one frame with the body it hits | In that frame, then closer if the face carries the rest |
| The person, before the viewer | Withheld, with a sign that something is being kept back. Keep the answer out of `info` and record it in the sequence's `withholdUntil` | On the face, from before the change |
| One person, while another does not know | First, unless the viewer already has it: show what the one who knows has learned | On the one who knows, leading the frame, while the other speaks or acts |

An everyday action with no news needs neither picture. Show it in the plainest view that
reads, without an extra cut, close-up or move.

After a blackout, a time jump or a move to a new place, compare two openings before
choosing: the place first, or a close view that matches the shape or size the last shot
ended on and opens the place later. Neither is the default. Place first suits a viewer
who should know more than the person does, or action that needs the floor plan.

One continuous pull-back carries two reads, so give each its own guide and interval.
The face keeps the `mcu` share from [the table above](#the-deciding-change-wins-the-frame)
until its change has finished. The landing shows the place, the distance or the posture.
An expression that first appears in the wide landing is missed: move it earlier or cut in.

These orders are working conventions `[course]`. Experiments support parts of the
reasoning, not the camera recipes: [close-ups helped viewers read a sad face but not a
neutral one](https://doi.org/10.3389/fpsyg.2017.02349) `[study]`, and we found no study
that compared a pull-back reveal with showing everything at once.

**Compare the same feeling across different discoveries.** For suspense, a viewer
can notice a distant figure in a wide view, recognize a change in the eyes in a
close view, or see a second hand stop in an extreme close-up. If the danger lies
in the gap between a hand and a holster while the eyes narrow, try a thigh-up
frame that keeps both readable. Check eye detail at delivery size. If a face
alone would conceal the hand, changing the lens label cannot solve the shot.

The preview may give two questions in `directingGuides[shotId].basis.alternatives`.
Use them to compare the cost of each crop. State the decisive cue in the current
`visible` action. Keep later consequences separate. An overlapping pair of
`readWindow` intervals commits the same frame to carrying both cues. Check the
actual composition during the overlap, including foreground details in a wide
view. A pose supplies no crop and a final close-up cannot restore a missed read.

These are directing options. A [study of close-up frequency](https://www.sciencedirect.com/science/article/pii/S0304422X20302175)
found no simple increase in spontaneous mental-state attribution with more close-ups.
[Body cues](https://pubmed.ncbi.nlm.nih.gov/23197536/) can distinguish intense joy from
distress. Preserve the gesture when the face alone could mean either.

For continuous shots, preview the whole run. An opening guide can pin the scale.
If size is omitted, the tools can fill some unambiguous Korean or English descriptions.
Read the returned size and reason. Supply a choice yourself for other languages,
ambiguous cues or a deliberate exception. Use the end guide's `framing.size` for a
known closing scale. A change within the run can come from actor blocking or camera
travel. Explain which one makes the new crop possible. Check the previous and next
shot for redundant emphasis or a clue shown too early.

| What `info` has to show | Size | Why this size and not the next |
|---|---|---|
| where we are, what time, how many people, how far apart | `ls` — `els` when the place itself is the subject | the establishing job; a closer size loses the place, the head count or the distance |
| how big this is — a crowd, a fleet, a hall | `els` with many subjects (`high`/`overhead` helps) | the tiny figures read as scale only because there are many **and they fill the frame**; the same figure alone reads as lonely. Count whatever the viewer counts — people, ships, roofs. A handful swallowed by the space (thirteen ships in a foggy strait, a horizon of enemy sails behind them) belongs to the next row, not this one, and `shot.why` says so |
| alone · nowhere to run · the world is big | `els`, one figure or a few lost in the space | Mad Max's cliff — the smallness says the sentence, so don't narrate it on top |
| what the body does — a walk, a dance, a fight, a costume, a gesture that needs the whole body | `fs` | head to toe with no slack; `ms` cuts the action off, `ls` shrinks it |
| two people and the room between them | `mfs` with `arrangement: "two"` if both bodies should be legible | both bodies with a little room — the distance between them is the information |
| three or more people — a crew, a boat, a table | `ls` first, then `ms` on the hands or `cu` on the one face | the head count and who stands where come before any gesture; `three` at `mfs`/`ms` shows the group, not the place |
| two things, two places or two states side by side in a live shot — a fridge and a shelf, before and after | `ls` (a wide of the two, nobody's face) | the comparison is the information; an `insert` shows one of them and loses the other |
| Someone explains with their hands | A medium shot can hold the gesture, the tool and the speaker. | For the tool alone, record the tool as the subject and choose how tightly it is framed. |
| a person telling me — a talking head, an interview, the hook cut | `mcu` | face and hands together for the last time; the news and interview size, at `eye` |
| the one line that matters · the face that saw it | `cu` when the expression carries new information | "look at this now" — the command; a wider size spreads the attention. The whole face is in, crown lightly cropped — a helmet or a hat cropping the top does not make it a `choker` |
| One tear, one word or a trembling hand carries the beat | Use a big close-up or extreme close-up when the detail fills the frame. | Describe the actual crop. A close-up can show a face, part of a person or an object. |
| A screen, a hand or a document reveals information | Choose the physical scale that makes it legible. | Set `cutRole: "insert"` when the edit cuts to that detail. Specify the sound from the listening perspective. |
| An HTML graphic, chart, diagram or text plate | Set the graphic treatment and the arrangement of elements on the canvas. | Its layout determines which figures, labels and comparisons are visible. |

The mismatches this table catches: `cu`/`ecu`/`insert` on a shot whose info is the place or the
head count (the viewer never learns where they are); `ls`/`els` on the one line that has to land
on a face (the command is whispered from across the street); `ms` on a walk or a fight (the body
is cut mid-action); `mcu` on a detail the hand is holding (the object is too small to read); a
tiny figure meant as scale with nobody else in the frame; a composition tag whose
distance names one size and describes another (`back` "at `fs`" cut at mid-thigh is `mfs`).

---

## 3. Angle — the seat you give the audience

The baseline is **the subject's eyes**, not the floor `[course]`. Standing adult ~150–165 cm,
kneeling upright ~120–135 cm, seated on a chair ~110–120 cm, seated on heels ~95–105 cm,
crouching or seated on the floor ~80–90 cm — the moment the subject sits, the same tripod
height becomes a high angle.

| `shot.angle` | On set | What it does | Grade |
|---|---|---|---|
| `eye` | eye level | the conversation seat; **the most trusted height for someone speaking to camera** | `[study]` eye level vs low p=.007 in 15 s talking-head clips; vs high only a trend (p=.082) |
| `shoulder` | shoulder level | camera slightly below the eyes — subtle confident poise for dialogue and interviews without heavy upward tilt | `[course]` |
| `hip` | hip · waist level | camera at waist/hip height — cowboy framing, hands, props and kinetic stride | `[course]` |
| `knee` | knee level | camera at knee height — footwork, forward momentum, or a child/pet perspective | `[course]` |
| `high` | high angle | the camera above the eyes looking down — the subject shrinks and the **surroundings come in** (the small room, the crowd, the alley with no exit). Powerless · isolated · watched, when the cuts around it say so | `[study]` high→eye→low: bigger, stronger, bolder on all five scales, p<.001 — likability does not move; only when the pictures ran in story order (Sevenants & d'Ydewalle 2006, no effect in random order), and a higher camera raised a TV speaker's competence (McCain et al. 1977) |
| `bird` | bird's-eye (oblique) | steep elevated oblique downward view (~58°) — spatial isolation and scale while preserving 3D depth (distinct from flat 90° `overhead`) | `[course]` |
| `low` | low angle | the camera below the eyes looking up — the **comparators disappear** (sky, ceiling), the subject grows. Imposing · hero · dangerous for a person the story already gives power. Pairs with a wide lens (phone 0.5×) | same study; a face talking to camera is trusted most at eye level (below it p=.007, above it p=.082 — Baranowski & Hecht 2018) |
| `worm` | worm's-eye | extreme floor-hugging upward angle — monumental scale, towering structures or looming threat | `[course]` |
| `ground` | ground level | the lens sits just above the local floor or ground plane — footsteps, fallen objects, approaching momentum, or looming walls and architecture from floor height | `[course]` |
| `overhead` | top shot · top-down | straight down, 90° — people become pieces on a map. Summary · fate · the whole situation in one frame | `[course]` |
| `dutch` / `rollDeg` | dutch · canted | the horizon itself tilted (`rollDeg` in `[-35, 35]`, magnitude `>= 0.5`, `+` clockwise / `-` counterclockwise; composes orthogonally with any `shot.angle`, e.g., `low` + `rollDeg: 15`). Something is wrong · drugged · lied to | `[course]` |

Rules `[course]` unless marked:

- **"High = weak, low = strong" is half the story.** What the angle changes is **how much
  information is in the frame** — high brings the surroundings in and that is what makes the
  person small; low removes the comparators and that is what makes them big. Know the
  mechanism and the exceptions follow: a high-angle subject who fills the frame alone does not
  read weak, a high/overhead view can signal tactical control or surveillance mastery, and a
  low angle beneath a heavy ceiling traps the subject instead of empowering them.
- **Focal length, shot size and lighting multiply or flip the angle's meaning.** Low angle +
  wide lens + low-key shadow/ceiling reads menacing or grotesque, whereas low angle + longer
  lens or open sky + warm rim light reads heroic or hopeful. High angle + close-up pushes
  visceral empathy for internal collapse, whereas high angle + wide shot creates detached
  isolation or cosmic insignificance. Low height pointed level (Ozu's tatami framing, child
  eye level) builds egalitarian intimacy rather than dominance.
- **An angle speaks when it changes, not when it sits.** Eye level for the scene, then high at
  the moment the person breaks — the audience reads "broke" off the screen. A scene that is
  high-angle from start to end says nothing.
- **Record non-eye camera height rationale in `visual.camera.view.reason`.** Keep `shot.why`
  for the opening size tradeoff and `view.reason` for why this viewpoint and camera height
  reveal a relationship eye level would miss ([shot-view.md](shot-view.md#plan-attention-across-the-scene)).
- **Dutch needs a story-specific reason.** Use a tilted horizon when imbalance serves
  this beat. Reconsider repeated tilts that add no information; no episode count limit applies.
- **Hook cuts and speech clips stay at eye level** unless the storyboard writes a reason —
  before the narrative is established the trust axis wins, and news keeps eye level for the
  same reason (looking up or down at an interviewee is itself a bias). `[study]`
- **Design the vertical first and the angle follows** — who is above and who is below in the
  space decides the camera height on its own (the Parasite staircase, the toilet as the
  highest point in a flooded room). Don't pick "low angle here" as decoration.
- **Watch extreme low angles on 9:16 portrait close-ups.** Close phone distances exaggerate
  jaw/chin distortion on steep upward tilts; prefer moderate upward pitch or step back to a
  wider/longer composition when facial dignity or trust matters.
- Put the angle's words into the picture prompt too (`bgPrompt`: "eye level", "seen from
  above", "low angle, looking up", "from ground level, the lens just above the floor") — the still is where the height actually gets drawn.
  `assemble-bg-prompt.js` writes those words for you; don't type a competing height into the
  scene sentence.

---

## 3.4 Eyeline — connect the look to its answer (L07)

Plan `shot.eyeline` using scenes-schema §Eyeline. Choose `exchange` for reciprocal dialogue,
`shared` for people watching one target, and `look` → `pov` → `reaction` when the audience
needs both what the actor sees and the face that responds. A POV can omit the reaction
on purpose; immersion is not automatic. Hands are optional in a POV.

Match left/right, eye height and actor-to-target distance separately from body facing and
camera height. A child looks up at an adult who looks down. Before filming alone, put a
marker at the partner's eye height and read the partner's lines from that direction.
Review the two cuts together: the same screen direction may mean a shared target rather
than reciprocal dialogue. Lens address and withholding the answer need deliberate choices;
do not force them into the reciprocal-gaze rule. Scene geography also governs travel
screen direction, which is not an eyeline and can use none with a reason.

## 3.5 Frame space — what is where, and which way it faces

Size is how far the audience stands. Angle is the seat. **Space is the floor plan of the
frame** — who sits on which side, which way they look. The still is where all three get drawn.
Leave space unwritten and the image model invents a layout from mention order (the first noun
lands on the left) and from an egocentric prior (everything faces the camera, so "its right"
comes out as the camera's left). `[study]` GenSpace (NeurIPS 2025 Datasets and Benchmarks
track, arXiv:2505.24870): GPT-4o image generation scores 59.4% on simple front/back/left/right
views, 21.2% on object-centric left/right, and metric distances ("1.5 m apart") do not move
the picture.

The field is `shot.space`. `scenes-schema.md` §frame space owns the shape; this section owns
the words that go into the still.

```js
space: {
  frame:  "camera",                                          // the only allowed value
  layout: "person on the left third, kitchen door on the right",
  facing: "person faces camera-right, three-quarter view",
  line:   "A left, B right",                                 // 180° lock — two people, or a person and what they look at
  light:  "key from camera-left"                             // optional
},
coverage: { azimuth: 35 }                                    // 30° bearing inside the chosen side of the axis
```

**The reference frame is the camera, always.** "Left" means left of the picture. Models handle
egocentric relations almost perfectly and invert allocentric ones (the object's own left/right)
because they default to drawing the subject facing the viewer. Do not ask the model to sit in
the object's shoes.

Write the **visible result**, not the camera's inferred seat:

| Don't write (the model has to infer) | Write (what the picture should show) |
|---|---|
| `left view of a car` / `right view of X` | `the car faces left of frame` / `X facing the camera` |
| `from the car's right door` | `from the camera, the right-hand door is on the right of frame` — or pick a different shot |
| `1.5 m apart` / `from 3 meters` | the size dial (`ls`, `fs`) — distance is how much of the person fills the height |
| `a boy and a girl chasing` with no layout | `from the camera: the boy on the left, the girl on the right, he faces her` |

Mention order is not a layout. Without `layout`, "a boy is chasing a girl" locks the picture to
the mention order — the first name tends to land on the left. The paper's order-locking index
is 86.4 for GPT-Image and 81.0 for Nano Banana on a 0–100 scale (|2p−100|, p = the share placed
left), so roughly nine valid outputs in ten put the first-mentioned entity on the left
(Order-to-Space Bias, arXiv:2603.03714, 2026). Name the sides.

**Two people, or a person and what they look at, lock a line.** The 180° sentence from §7
(`A left, B right`) belongs in `space.line` **and** in the still, so the generated picture
agrees with the shooting script. Keep that sentence true on every shot of the scene. Crossing
it is the same four legal cases as §7.

**Image→video does not rewrite space.** The still already drew the floor plan; a motion prompt
that re-describes people, sides, or lighting makes the engine redesign the scene (produce
absolute rule 8 · content-reviewer plan P0-7). The clip inherits `space` from the PNG. A
quote speech clip has no still, so its prompt carries the `From the camera: …` sentence
(`assemble-bg-prompt.js --space-only`) — the size and framing come from the produce quote
contract, not from here.

**Assemble, don't prose.** `assemble-bg-prompt.js` writes the prompt in this order
— size words, angle words, `From the camera: layout. facing. line. light.`, then the scene,
the mood, the exclusions (`--exclude` — the image tools have no exclusion argument, so the
noun list rides in the body) and the fill-the-frame tail (owner 2026-08-25 — no
letterbox or lower-third fade). On a still with nobody in it,
`--no-person` swaps the size ladder's body words ("full body", "chest up") for the subject's.
The board stores the composition and any mood or exclusions. On an image request, the image planner assembles these fields for the selected engine.
Hand-written prefixes that fight the fields are a camera-mode finding.

Rules:

- **`frame` is `camera`.** Any other value is unset.
- **`layout` names sides from the camera.** `left third` · `right of frame` · `centred` ·
  `behind her, receding`. Empty on an `insert`/`ecu` that fills the frame with one object is
  fine; empty on a cover or a two-shot is a gap.
- **`facing` is what you would see.** `faces the camera` · `faces camera-right, three-quarter` ·
  `seen from behind, face turned away` (the cover's person-contract wording). `left view of`
  and `front view of` are camera-inference and fail the assembler.
- **`line` is the 180° sentence.** Required when two people (or a person and what they look at)
  share the scene; omitted on a single-subject shot. The first shot from a new side writes
  `lineCrossing`: `camera_move`, `subject_move`, `neutral`, or `intentional`. A neutral bridge
  shot carries `lineNeutral: true` and the crossing names its shot number. The checker reports
  an unexplained line change as a warning (§8).
- **`light` is optional** and uses the same camera frame (`key from camera-left`, shadow
  falling right). Directional light is one of the few spatial cues the still actually keeps.
- **A room is drawn from three-quarters** `[course]`. Ask for a place head-on and the model has
  no reference for what sits where — the walls flatten into a backdrop and the furniture loses
  its distances. Turn the camera so two walls show at once and it reads the real gaps between
  chair, table and window. Put `shot.space.layout` on a three-quarter footing whenever the
  subject of the still is the place itself (`ls` establishing shots, `points` backgrounds with
  no person): *"three-quarter view of the room, two walls visible"*. It is the cheapest depth
  in the pipeline. A person in frame doesn't need it — the size dial already does that work.
- **Name the palette in the prompt, not in the grade** `[course]`. "Moody" and "cinematic"
  give the model nothing; three named colours do — *cool floodlight white, muted grass green
  (never neon), deep blue-black night sky*. Do it when a scene changes place or time (a
  flashback, a cut to night), and write the reason from the episode rather than from taste: the
  night stadium is dark because the story is a drama and the action happens at night. Belongs in
  `bgPrompt`'s mood text, alongside the theme colours the profile already fixes.
- **No metres, no allocentric, no camera-view phrasing** — the assembler exits 1 on those
  three anywhere in the assembled prompt (the scene and mood text included): `left view of` ·
  `from the car's right door`, `from X's left`, `to her right` · `1.5 m`, `three meters away`.
  `from the camera's right` is the camera frame and passes. Distance lives in `shot.size`;
  object-centric left/right is redrawn as a camera-frame result, or the shot is recut.

---

## 4. Move — what the camera does while the shot runs (generated video)

`[vendor]` + `[course]`. Moves live in `visual.camera` — `movement` (one move, or `static`),
`speed`, `framing` (what is held), `end` (where it stops). The move is written in the engine's
own word (video-model-selection §Camera is the vocabulary table); below, each move is listed
with the feel it serves. **A move supports the feel; it doesn't carry it alone** — the only
measured effect of a move was immersion, and only on cuts whose character wasn't set yet
(valence χ²=0.84, p=.84 · arousal p=.21 `[study]`). Size, angle, the picture itself and the
sound do the carrying; the move is what makes the audience feel they are moving with it. The
finding is a move that **contradicts** the declared feel, or a feel that was left to ride on the
move while the other dials stayed at their defaults.

| Bundle | Move (vendor word) | What it serves | Note |
|---|---|---|---|
| approach | `dolly in` | realisation · attention closing in on one thing | the camera passes through the space — fore and background flow at different speeds |
| reveal | `dolly out` | the place, distance or company around a person whose change has already been read | two reads in one shot: the close one finishes before the frame opens ([§2.1](#choose-the-opening-size)) |
| approach | `zoom in` (lens only, slow) | pressure · quiet tension — the field of view narrows while camera position stays fixed | not a dolly: the frame scales, perspective relationships stay unchanged at a fixed position |
| approach | `dolly zoom in` / `dolly zoom out` | the moment the world turns over — the person's size holds, only the background moves. **in** (camera in, lens out): the background backs away and spreads — isolation, "I'm alone in this". **out** (camera out, lens in): the background closes in and stacks up — cornered, "nowhere to go" | two actions in one: the vendor table's exception. It happens to the *background*, so the shot needs depth cues (a corridor, columns, a row of cars — `shot.depth` deep with the planes) and a subject who stands still; in front of a plain wall nothing happens. 3–5 s is a starting example; repeat only when a new story beat earns it |
| rotate | `pan left` / `pan right` | introducing a space (one pan leaves the room's map in the viewer's head — better than three cuts) · confirming a relation (A, then the pan finds B: the two are in one room and know it) | the camera turns in place. A pan is a sentence from A to B — `framing` is A, `end` is B, and a pan whose two ends are the same picture is a look-around the edit cuts. It buys spatial proof with speed: a cut is faster but cannot prove the two share a room |
| rotate | `tilt up` / `tilt down` | scale by time — how big a thing is, told by how long it takes the eye to finish it; a reveal after a reaction (face → gaze up → camera follows → the thing enters from the top) | the camera nods in place. A tilt up makes the subject larger; a `pedestal up` (height, not angle) looks down on it instead — the two are never the same cue. Sound before picture on a reveal: the bed swells before the whole thing is in frame |
| rotate · travel | `arc shot` | a first appearance · explaining the space around one person in a single move | not `orbit` (no vendor row) |
| rotate · travel | `tracking` (follow, from behind, shoulder height) | immersion — the audience stands behind the character; moving, chasing | the most immersive of the set |
| rotate · travel | `tracking` (reverse — ahead of the subject, retreating) | walk-and-talk | keep the face framed in `framing` |
| rotate · travel | `truck` (side tracking, parallel) | the rhythm of travel — profile held, fore and background at different speeds | |
| rotate · travel | `whip pan` | a transition by camera · impact | a smear; pairs with a hard sound. Same size at both ends — see below |
| height | `pedestal up` / crane up | closing a scene — the person shrinks as the frame rises | endings |
| height | `dolly out` + rising (drone pull-back) | scale — the person stays centred, the space keeps widening | two moves; write the reason beside it, or pick one |
| height | `static` at `low` / `high` / `overhead` | see §3 — the angle does the work and the camera stays still | `static` is a decision, not an empty slot |
| viewpoint | `handheld` | presence · unease · the documentary feel | micro-shake only; a visible shake reads as a fault in a generated clip |
| viewpoint | snorricam (camera fixed to the body) | a mind coming apart — the person locked, the world shaking | no vendor row — write `handheld` in `movement` and describe the body-locked frame in `framing` |
| viewpoint | Set `view.mode: "pov"` and identify the observer in `viewerId`. | See the action from that person’s eyes. | Name the visible subject and select its crop. |
| viewpoint | Set `view.mode: "rear"`. | Withhold the face. | Set the crop and camera movement separately. |
| focus | rack focus | Shift sharpness from one subject to another when the cue occurs. | Set `shot_icons.focus.from`, `to` and `on`. Select the camera movement independently. |
| distortion · focus | `dutch` (in `shot.angle`, camera static) | something is wrong | see §3 — story-specific reason written |
| distortion · focus | push past (dolly through a doorway, a window) | a scene change done by camera instead of by cut | the field takes `dolly in` and the compiled sentence says the camera pushes in — the doorway in `framing`, the far room in `end` |
| — | `static` | the default body register; what every other move is measured against | "not moving" is a choice |

- **Decide where the stillness breaks.** Read the cameras of the scene in playback order, with
  the held shots on both sides. Find the change the stillness has been waiting for, usually the
  scene's `turn`. Compare three versions of that shot: the camera moves, the frame stays and the
  cut or the performance carries it, or a person moves inside the still frame. Keep the one in
  which a first-time viewer notices the change in time. Growing pressure, a shift of allegiance
  and something kept back from the viewer are reasons to move, as much as a new thing entering
  the frame. Where the shot holds, its reason says what staying still does to the viewer at that
  change. "Both faces stay readable" explains the size: a slow move keeps them readable too.
  This decides the turn only. Choose the scene's other moves on their own cues: entering a place
  with someone, following an action, uncovering a detail, or opening out after the change has
  landed. A scene without a move is a valid answer. `camera_hold_run` lists the longest still
  stretches; a run kept on purpose needs no repair.
- **One move per cut.** Two moves in one clip make the model hesitate and the frame dither. The
  engine file carries the per-model nuance (the default model teaches combinations; 2.0 asks
  for one) — the storyboard writes one unless a reason sits beside the second.
- **A micro move is a breath, not travel.** A move with `amplitude:"micro"` (the shot's own on a
  shot-video board, a `cameraMoves` row on older ones) is a dolly in or out at `scale` 0.9–1.1,
  or a side-tracking or handheld breath. Put it where a person realizes, decides or presses a threat, on that person, or on the
  one who takes in what was just said. When the line itself is the news, hold on the speaker: a
  push before a confession tells the viewer it is coming. It may run under a line while the mouth
  stays readable. Time its start and arrival to what the viewer should notice. One micro move in a
  scene is usually enough, and it does not replace the full moves. Words to read on screen and a
  composition the story repeats stay still. The compiled
  sentence uses the model's own words for a small move: "pushes in with small amplitude at slow
  speed" on MiniMax H3, "pushes in slightly" on Seedance 2.5, and "slowly pushes in" in a saved
  draft for Google Flow and the rest. A landing sentence follows. A request composed without a
  draft uses the plain verb there. A micro dolly's second composition is a crop of the shot
  picture, so no extra picture is drawn.
- **Ease both ends.** A move that starts and stops at full speed reads mechanical. A staged
  micro dolly eases in and out; for a full move set `cameraInterpolation:"smooth"` unless the
  beat needs a measured truck or a deliberate stop.
- **Hold where the frame is being read.** Words on screen and a composition the story returns
  to keep a fixed camera. A spoken line may hold or move. A full move through it needs an action
  cue, a visible discovery and an end mark, and the mouth stays legible through the last
  syllable. Record the reason for a hold in `cameraHolds`; a hold with no
  reason is reported, and `cameraRest:"unset"` leaves a beat to the video model. On a shot-video
  board the reason is written on the shot (`shot_icons` `move` `{id:"camera.static", reason}`), a hold
  without one is refused and no beat is left to the model.
- **Start a long take with one clear move.** Combine moves when the selected adapter and authored path support them; inspect the whole result.
- **Choose when the move starts and ends.** A held opening can let the viewer notice a hand before a pan follows it. A tracking shot can open at running speed. Give the start and end compositions and specify a pause only when the beat calls for one. Blender previz has its own keyed handles (§6.1).
- **A pan or tilt strobes before it blurs** `[course]`. At 24 fps a 90° pan in under 3–4 s
  starts to judder wherever the background carries vertical lines (posts, window frames,
  trees); 5–8 s reads; 10 s+ is a change the eye notices only afterwards. The lens sets the
  threshold: the same angle looks slower on a wide lens and breaks sooner on a long one — so
  when a pan reads broken, widen the framing and come closer before slowing it down.
  `speed: fast` on a pan or tilt is a warning the checker prints for that reason.
- **Dolly, not zoom, for approach — the difference is the background** `[course]` (L14). A
  zoom scales the whole frame: person and background grow together, nothing changes place, and
  the viewer reads "someone raised binoculars". A dolly changes distance, so the near subject
  grows faster than the far background and steps out of it — the viewer reads "I walked
  toward them", which is what a body does when it attends. That is why `zoom in` serves
  pressure (the space presses onto the back) and `dolly in` serves realisation. On a filmed
  shot: walk, and pre-focus on the arrival point before the walk starts (`shot.depth`, L11) —
  focus set at the start point breathes the whole way in.
- **A reveal arrives in order** `[course]` (L13, *Jurassic Park*'s first brachiosaur): the face
  changes first, the gaze goes up, the camera follows the gaze, the thing enters from the top
  of frame — and the sound (the bed swelling, the thing's own sound) arrives before the whole
  picture does. Nobody says "look at that"; the reaction is the line. The cut works with a
  phone held in two hands; the crane was never the point.
- **A whip pan starts and ends on the same size** `[course]`. It is one continuous move, so
  opening on `ms` and landing on `cu` makes it a cut wearing a smear — it reads as an error, not
  a transition. And give the swing a budget in `speed`/`framing`: hold, then the blurred swing,
  then settle on the new subject. Left unspecified, the engine guesses the pacing and cuts away
  before the second face has arrived.
- **Write the camera apart from the scene description.** Camera slots on one side, the picture
  on the other (`bgPrompt` / the motion prompt). Fused into one paragraph, the block has to be
  rewritten for every scene; kept apart, the same camera block travels to the next scene.

### The still lane — the camera the edit fakes `[blog]`

For focus-in, rack focus, foreground reveals and parallax, use the prepared-asset runtime
in [still-camera.js](still-camera.js) and the purpose/asset contract in
[animation-review.md](../../produce/references/animation-review.md). A `focus=` value in
the reel builder only chooses a zoom anchor; it does not shift optical focus. Do not silently
turn a planned rack focus into a zoom. For an episode, mount the shared runtime in its HTML
camera cut, drive `draw(seconds)` from `__seek`, and capture with the motion-slide renderer.
Select the effect from the cut's meaning, then inspect the actual focus regions in the image.
Character explanations use contact-driven 3D actions; sparse mechanism labels clarify parts.

A still costs nothing to move: the builder crops a window out of the picture and drives the
window, and to the audience that IS a camera. The lane has six moves — an eased slow zoom
(in/out, the default: the observe row's 4%/s over the card, capped at a 1.075 total scale
because the card's text is baked in — a 7.5% push on most cards — easing on both
ends so it starts and stops like an operated head), a **punch** (3.5% landed in 0.4s, then a
creep on to the card's span — the cover's first-frame movement without a frozen tail), a **pan** (the window travels, straight or diagonal, with an
optional zoom drift on top — the classic Ken Burns), a **focus zoom** (the zoom arrives at the
subject instead of the frame's middle — motion that directs attention is the whole point of
the practice), a **handheld drift** (a few pixels of never-repeating wobble — the still
counterpart of the `handheld` row above), and **hold** (a fixed scale — only as the base
under a `drift` or a `pan`: a still never sits frozen under the voice, and the build refuses
a bare hold on a still). A board that declares `shot.render` does not reach this lane on its stills: every
`still_camera` cut carries `shot.render.camera` (effect · target · reason) and is rendered
through the shared camera HTML runtime above (render-routing.js requires `visual.slide.kind:
"camera"`), which hands produce a clip. The `visual.camera.movement` words — `dolly in`,
`dolly out`, `handheld`, `truck` — are the legacy vocabulary produce still translates into
this lane for cards that reach the builder as images (produce SKILL §6 has the mapping).

Two disciplines carry over unchanged. The move supports the declared feel — it never carries
it (the evidence base for stills is practitioner practice, not measurement, so claim even
less). And rationing: every `still_camera` cut picks its `shot.render.camera` effect from the
cut's purpose (render-routing.md — introduce a face with focus-in, inspect then a face with
rack focus, approach a detail, pull back for context), never from the card's odd/even index
(do not cycle effects by shot number); a punch is the cover's
move; drift is spent where presence or unease is the feel, not sprinkled for "energy".

**How hard the window moves follows the beat** `[blog]`. A 46s reference short measured frame
by frame (https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-26-still-photo-camera-motion) ran every still on one ladder —
the zoom rate tracks the beat's temperature, and the ten-fold spread between rows is what
makes a still read as footage. The storyboard manages it per scene through the still's
`visual.camera`: no camera written = the observe row (4%/s, capped at a 1.075 total scale); a camera with a `speed`
word puts the card on its ladder row (produce SKILL §6 converts the row to the builder knobs).

| Beat the card carries | `speed` word | Rate | On top |
|---|---|---|---|
| observe · explain | `very slow` | ~4%/s | — |
| payoff · conclusion — usually the longest cut | `slow` | ~6%/s | — |
| action · rising tension | `fast` | ~14%/s | accelerates to the cut point (`ease=in`) |
| closing question · shock | `very fast` | ~20%/s | accelerates, and the zoom converges on the face (`focus=`) |

A rate past ~6%/s outgrows the builder's default source headroom before the cut ends — the
scene image has to be generated larger (the §6 note). The ration discipline above still
holds: use an accelerating move only when the event motivates its changing pace.

---

## 5. Feel → technique — conventions to compare

Write `shot.feel` in the author's own words, then find the closest row. The row is a default,
not a cage — when you leave it, write why on the shot. The Size column only suggests:
[the deciding change](#the-deciding-change-wins-the-frame) and its [first cue](#choose-the-opening-size) decide. The rows are practitioners' conventions,
not measured effects: no experiment shows a camera move's emotional effect, and the angle
effects held only when the pictures ran as a story (§3), so the beat around the shot has to
carry the feel the row names
([2026-10-31 research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-10-31-directing-technique-conventions/index.html)). Length follows the action, speech and reaction on every route, within actual adapter limits.
No wide-to-close ratio applies. Sound is what goes into `visual.audio` on a
generated shot and into the mix note on a filmed one. The Still column is the same feel
inside the Ken Burns lane (§4 still lane) — produce translates it into build options, and a
scene that needs a held view uses an authored hold rather than alternating effects.

| Feel (what the audience should get) | Size | Angle | Move (generated only) | Still (Ken Burns lane) | Length | Sound | Watch out |
|---|---|---|---|---|---|---|---|
| observe · understand the situation | `ls` → `ms` | `eye` | `static`, or one slow `truck` | `auto` drift, or a slow `pan` across the scene | action-led | space forward, lines clear enough | the body's default register — don't decorate it |
| introduce the space · confirm a relation | `ls`/`ms` | `eye` | slow `pan` from A to B | slow `pan` from A to B (focusFrom → focusTo) | action-led | the room, then B's sound as B arrives | `framing` A and `end` B differ; a pan with no B is cut in the edit |
| scale by time · looking up | `fs`/`ls`, the thing filling the top | `low` → `eye` | `tilt up`, steady | `tilt` up the picture | action-led | the bed swells before the top is in frame | after a reaction shot when there is a person; a `pedestal up` looks down on it instead |
| scale · how big this is | `els`/`ls` with many subjects | `high` or `overhead` | `static`, or `dolly out` rising | `out`, or `pan` across the expanse | action-led | space loud | the same tiny person alone means loneliness, not scale — the head count flips the meaning |
| alone · powerless · the world is big | `els` | `eye` or slight `high` | `static` or slow `dolly out` | slow `out` | action-led | wind, room, distant machine — **no human voice** | Mad Max's cliff: the smallness says the sentence; don't narrate it on top |
| intimate · I'm in it | `mcu` → `cu` | `eye` | `static` or very slow `dolly in` | slow `in`, `focus` on the person | action-led | voice and breath forward, space gone | choose close-ups for the expression or detail that carries the beat; no fixed quota |
| quiet tension · pressure | `ms` → `mcu` | `eye` | slow `zoom in` or `static` | slow `in`, `focus` on the person | action-led | room tone, no music swell | try a slow dolly if foreground objects close around the subject. Hold if the shrinking escape route already fills the frame |
| realisation · awakening | `mcu`/`cu` | `eye` | `dolly in` when the news is in the face; open close and `dolly out` when it is the place | `in` + `focus` at the subject | action-led | the bed drops (`sound.drop`), then the line | [the order of the two pictures](#choose-the-opening-size) picks the direction |
| loss · letting go | `ms`/`ls` | `eye` | `dolly out` | `out` | action-led | space rising, no speech | |
| unease · something is wrong | `ms`/`mcu` | `dutch` (with a scene-specific reason) or `eye` | `handheld` | `hold` + `drift` | action-led | room tone, an off sound | use the tilt only where imbalance serves the scene |
| imposing · hero · dangerous | `fs`/`ms` | `low` (open sky/warm rim for hero; wide lens/shadow/ceiling for threat) | `static` or slow `dolly in` | slow `in` — the low angle is drawn in the still | action-led | low end forward | `[study]`: bigger and stronger, **not** better liked |
| hope · triumph · empowerment | `mfs`/`fs` | `eye` → `low` (against bright horizon or open sky) | slow `crane up` or slow `dolly in` | slow `in` or rising `tilt` | action-led | open space, subtle lift | avoid harsh under-lighting or cramped ceilings that turn optimism into menace |
| awe · wonder · sublimity | `els`/`ls` (small figure + scale landmark) | `low` or wide `high` / child-height `eye` | `static` or sweeping `dolly out` | slow `out` | action-led | expansive ambience | open natural/architectural beauty flips smallness from defeat into wonder |
| powerless · isolated · watched | `ls`/`ms` | `high` | `static` or slow `dolly out` | `out` | action-led | the surroundings' sound | a subject filling a high-angle frame alone doesn't read weak; high + `cu` evokes internal collapse, high + `ws` creates detached isolation |
| shame · guilt · humiliation | shame `cu`/`mcu` · humiliation `ws` with onlookers | shame `eye` or `high` · guilt subtle `dutch` · humiliation `high` vs `low` reverse | `static` (shame/humiliation) or subtle `handheld` (guilt) | `hold` | action-led | room tone or onlookers | distinguish private hiding (shame), tilted conscience (guilt) and public exposure (humiliation) |
| burnout · numbness · resignation | `ms`/`mcu` | flat `eye` (slightly `high` for defeat, slightly `low` for dignified closure) | `static` | `hold` | action-led | flat room tone | camera motion breaks stillness and reads as anxiety rather than acceptance |
| relief · catharsis | tight → `ms`/`ws` | `dutch` → `eye` or `high` → `eye` | shaky/tight → smooth `static` or `dolly out` | `out` | action-led | tension drops, breath audible | catharsis comes from the angle and motion release after prior confinement |
| relational fracture · exclusion | shared `ms`/`mfs` → clean `mcu`/`cu` | `eye` | `static` or `rack focus` | `hold` or `focus` shift | action-led | room tone, awkward pause | hold the shared frame while distance or barriers speak; split to clean singles when a private shift breaks the bond |
| panic · sensory overload · breakdown | `cu`/`choker` (zero breathing room) | tight `eye` or subtle `dutch` | `handheld` or `snorricam` | `hold` + `drift` | action-led | breath, heartbeat, overlapping noise | ration to the breakdown peak; sustained chaos across routine beats numbs impact |
| action clarity · cross-cut velocity | `fs`/`mfs` (focal point near center) | `eye` or `low` | `static` or `side-tracking` | `pan` or `hold` | action-led | clean contact impacts | anchor the deciding contact in the same screen zone across rapid cuts so speed stays legible |
| deadpan comedy · awkwardness | `ws`/`fs` | flat `eye` (or `overhead` tableau) | `static` | `hold` | action-led | awkward silence | resist cutting away or adding handheld energy; let rigid framing hold the absurdity |
| ground momentum · looming arrival | `fs`/`mfs` | `ground` | `static` or low `tracking` | `hold` or `pan` | action-led | footsteps, floor impact | keep floor landmarks clear; on split-level sets ground follows the local support surface |
| fate · the whole picture in one frame | `ls`/`els` | `overhead` | `static` | slow `out`, or `hold` + `drift` | action-led | space | |
| shock · alone in it · the world backs away | `mcu` | `eye` | `dolly zoom in` | `punch` | action-led | the surroundings drop out, one hit, then only the person's own sound (*Jaws*: the beach noise leaves, Brody stays) | either direction; needs depth cues behind the person (`shot.depth` deep) and a subject who stands still |
| cornered · no way out | `mcu` | `eye` | `dolly zoom out` | slow `in`, `focus` on the person | action-led | the room closes in — a low drone rises | use only when the perspective change serves this beat |
| hidden information revealed | A scale that keeps the foreground and background legible, or a close-up of the detail | `eye` | `rack focus` / `static` | `in` + `focus` at the detail | action-led | the object's sound | an insert replaces three lines |
| the rhythm of travel | `fs`/`ms` | `eye` | `truck` | `pan` in the travel's direction | action-led | footsteps, passing space | |
| inside the character · immersion | Scale the visible subject to the detail the audience needs. | `eye` | `tracking` if following | `in` + `drift` | action-led | breathing, footsteps | Set the observer in `view.mode: "pov"`, or choose `rear` to follow behind a character. |
| presence · this is real | `mcu`/`ms` | `eye` | `handheld` | `hold` + `drift` | action-led | room tone | keep the shake small |
| trust · a person telling me (talking head, speech clip) | `mcu` | **`eye`** | `static` | `hold` + `drift` | action-led | voice clean | `[study]` the default for hook cuts and quote clips |
| withhold · let them imagine | A close-up can hold the back of the head. | `eye` | `static` | `hold` + `drift` | action-led | footsteps stop | Set `view.mode: "rear"` to withhold the face. |
| transition · impact | any | `eye` | `whip pan` / push past | `punch`, or a plain cut | action-led | whoosh or a hard cut | |
| closing · the end | `els` | `eye` → rising | `pedestal up` / `dolly out` rising | `out` | action-led | space | the person shrinks as the frame rises |
| detail · the peak of tension | `ecu` | — | `static` | `in` + `focus` | action-led | the detail's sound | name the detail and the change it reveals |

Two feelings the table doesn't hold on purpose: "cinematic" and "dynamic" are not feelings —
they are the author asking for a move without saying why. Send those back to the shot and ask
what the audience is supposed to get.

For on-demand conditional comparisons, context inversions and `16:9`/`9:16` adaptations across
situational topics, query `glossary_read({ section: "patterns", topic, format })` backed by
[cinematography-patterns.js](cinematography-patterns.js).

### Emotional Space, Framing & Lighting Companion (Shot Size × Space × Light)

Ordinary shots record the subject; directed shots design feeling across three orthogonal axes (`shot.size`, `shot.framing`, `shot.lighting`):

- **7-stage emotional distance curve (`els`/`ews` → `ws` → `fs` → `ms` → `mcu` → `cu` → `ecu`)**: widen first when isolation or geography sets the pressure, then step closer as feeling builds. Reserve `ecu` for one decisive sensory moment per scene — repeating `ecu` two or more times in one scene fatigues the viewer and dissipates its shock.
- **Negative space, lead room & headroom (`shot.framing`)**:
  - Avoid defaulting isolation, anxiety or grief beats to centered formal symmetry (`centered_formal` needs a concrete reason such as deadpan, surveillance or formal confrontation).
  - **EWS/WS**: offset the small figure (`edge_isolated`) so vast surrounding space carries loneliness or scale. On `shorts-9x16`, place distant figures near the mid-lower safe boundary (`y ≈ 0.56–0.63`, clear of lower captions) and let the upper vertical expanse dominate.
  - **MS**: anchor the subject on one third and balance a telling story prop on the opposite side (`prop_counterweight`); optionally layer a soft foreground doorframe or rain-streaked glass (`foreground.kind: "frame-in-frame"`) without needing `perspective: "voyeuristic"`.
  - **MCU**: on uneasy or trapped beats, break standard lead room with `balance: "short_sided"` (`leadRoom.state: "short-sided"`) so gaze presses against the near frame border while empty space stretches behind, and tighten headroom (`tight` / `oppressive`). On `shorts-9x16`, prefer left-edge short-siding (`far-left`) to keep faces clear of right-edge social buttons (`x > 0.82`).
  - **CU/ECU**: suppress distracting background clutter (`backgroundSeparation: "dark-kill"` or `"eliminated"`).
- **Light sculpture (`shot.lighting`)**: never leave tense or restrained close-ups in flat frontal light. Keep physical light sources consistent (`directionDefaults.lightingSpec.motivatedSources`), deepen contrast via `mode: "angle_and_exposure"` (rear rim backlight on hair/shoulders, shadowed front face, pinpoint eye catchlight/screen reflection, dark background falloff), and carry multi-shot shifts forward with `carryToNext: true`. See [lighting direction](lighting-direction.md).

---

## 6. Sequencing and rationing — the rules across shots

`[course]` unless marked.

1. **Cut when attention changes.** Keep an exchange, movement or cause-and-effect action
   together while its frame shows the relevant cues. Merge adjacent setups that merely
   continue it. Cut for a reveal, reaction, viewpoint, spatial clarification or action
   boundary; never for a new sentence alone. There is no dialogue-shot count or size quota.
2. **Make necessary geography readable.** Establish it during meaningful action when
   possible. A close opening does not incur a mandatory wide shot on the next cut. Show
   wider context when the audience needs it to follow movement or relationships.
3. **Close-up frequency follows the information and performance.** No numerical
   per-scene quota establishes quality. Inspect whether repeated close views earn their place.
4. **Length follows readable action.** Wider views may need more orientation time;
   no fixed wide-to-close ratio replaces measured action, speech and reaction.
5. **Angle is an authored viewpoint.** Keep or change it for a reason.
6. **Dutch angles are deliberate.** Record the reason; there is no episode count limit.
7. **Start with one primary move.** A compound move needs a coherent path and support
   from the chosen adapter. Static is valid; do not add movement to satisfy a quota.
8. **Eye level on the hook cut and every speech clip** unless a reason is written. `[study]`
9. Set the listening perspective and check that its changes serve the cut (§2).
10. **The feel is written before the dials.** A feel written after the camera was chosen is a
    caption for the camera; the review reads it as unset.
11. **A scene keeps its `space.line`.** Two people (or a person and what they look at) lock
    "A left, B right" on the first shot of the scene; later shots of the same `scene` number
    keep that sentence unless a legal 180° crossing is written on the shot (§7 · §3.5).
    The crossing record says which move the viewer sees. A changed sentence without that record
    does not pass.
12. **A story arc moves the size with the tension** (scenes-schema §playback order — cover →
    hooking → body → turn → result). Close on the moment for the cover; wide for the setup;
    tightening through the build; the tightest
    frame of the episode at the turn; wide or full at the payoff so the whole thing is seen;
    the cover's frame again at the cta. Derived, not `[course]` — the user-relayed beat table
    (2026-08-23) fixes only the close on the moment and the full shot at the payoff; the
    tightening between them lays a rising curve over rules 2 and 3, while restrained or
    afterglow beats may hold distance instead of peaking on a tight crop.
13. **Give the beat after a jump time before the line.** After a hard cut into a new place, a flashback,
    or a `turn` the viewer has to catch up on, the next line lands rushed no matter how good
    the shot is — the character speaks before the audience has taken in what they just saw.
    Hold one or two seconds first. A shot of their own does it: a reused frame, a reaction, an
    insert. So does the first moment of a continuous shot, when it is wordless, has its own
    `readWindow` and the line waits for a cue after it. Without that separate moment the
    generated clip plays pause and line as one breath. On our timeline a separate shot is often free — a frame
    already generated for another scene, re-cut. For dense dialogue, give each beat a moment and keep its pause. Start another shot only at an earned boundary.
    Review the timing and delivery across the complete take.
14. **The payoff copies the plant's frame.** A plant-and-payoff pair (scenario-craft §3)
    shares `size`, `angle` and `space` — the viewer recognizes the object because they stand
    where they stood when it was planted, and no line has to say "remember this". Breaking
    Bad names its poisoner with one slow move over a flowerpot seen once before, same angle,
    no dialogue. And an odd angle on an object — looking up at the shovel from inside the
    drum — is the promise that the object will matter: spend it on the plant, not the payoff,
    and a `dutch` spent here still counts against rule 6. `[course]` — the AInspire screenwriting lecture
    (2026-07), §9.
15. **One world, and it never stops moving.** `[blog]` — an 85 s reference short measured
    frame by frame (https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-29-one-world-word-cue): every shot is the same
    industrial hall (bare concrete, amber work lights, one figure in a white suit), six hard
    cuts in the whole piece, and only 6 of its 86 seconds come near a still frame (mean
    frame-to-frame difference under 1.0 on a 0–255 scale; the piece averages 5.0). Each
    abstract idea gets one physical object staged **in that hall** — a beam stopped by a
    paper board, a beam through foil, a concrete block — never a diagram, never a new
    location. The cuts land exactly where a new question opens (13 s · 33 s · 48 s · 63 s),
    so a picture change is a beat change and nothing else. On our timeline: a one-world
    episode writes the same `space.layout` base and the same `light` sentence on every shot
    and changes only the subject in front of them; every card carries a move — a motion
    background, or the still lane on a `speed` row above the default, since a hold past one
    second is what the reference never does; and every boundary carries the join that says
    what moved between the two shots (scenes-schema §scene transition). Motion on every card costs
    `visual.video` slots — the storyboard says which cards want one, and the saved render ratio
    (`PRODUCTION.mode`, production-mode.md) is the target and the cost ceiling for how many.
16. **Every boundary is a join, chosen from what happened between the two shots.** `[course]`
    Read the departing action, arriving picture and the first sound together. A straight cut can
    land an answer in the same room or a different city. Use a J-cut when the incoming voice or
    sound needs to arrive over the departing picture. A dissolve can associate two images across
    time. A dip can mark a break the viewer should feel. The [scene exit guide](scenes-schema.md#scene-exits-and-cuts-within-a-take)
    explains all ten effects and where to write the choice for scenes, parts, shots within one
    generated take, and separately assembled cards. Consecutive stills
    in one scene change size by two steps, change `coverage.azimuth` by 30° or more, or put the
    visible action in the incoming shot's `coverage.action`. `angle` is camera height, so eye
    level to high angle does not satisfy the 30° rule. A join never stands in for a picture match.

---

## 7. Filmed shots — what the shooting script has to say

The user holds the camera, so `script.md` (rendered by `make-script.js`) prints the feel, the
size with its distance, the angle with its baseline, and the sound note per shot. The rules
below are what the script's standing notes carry `[course]`.

- **Distances by size** (standing adult, phone): `els` 20 m+, `ls` 5–6 m, `fs` ~3 m, `cu` step
  back 1.5–2 m and use 2×. Walk to change size; don't zoom.
- **Eye level means the subject's eyes.** Filming a seated person from standing height is a
  high angle 30–50 cm up, and it is why interview subjects look cowed for no reason the edit
  can find. Say the subject's eye height out loud before placing the camera; sit down with them.
- **Don't cut at a joint** (§2).
- **Two people, or a person and what they look at, make a line (the 180° rule).** Pick the side
  before the first shot, say "A on the left, B on the right" out loud, and keep that sentence
  true on every shot of the scene. Crossing it makes two people in conversation suddenly face the
  same way. The four legal crossings: the camera walks across on-shot; the subject moves and
  the line turns; a neutral shot on the line (head-on, or a cut to an object) bridges it; or it's
  deliberate — once or twice in a work, and only when confusion is the point. "The other side
  has the better light" is the mistake that produces two monologues instead of a dialogue — stay
  on the side and move closer or turn instead.
- **Re-filming the same subject: change the angle by 30° or more, or the size by two steps,
  or cut on an action** — write the horizontal move as `coverage.azimuth` in the chosen 0–180°
  half of the axis. When the cut rides an action, write it in `coverage.action`. A half-step move
  is the worst of both and the cut jumps. Decisively different, or not different at all. (The screencast lane is the exception by design: a person
  talking to camera while the screen rolls is the vlog contract — the flow of speech, not the
  continuity of the frame, governs, so the silence cuts there don't read as jumps.)
- Choose the listening perspective from the scene or shot. A wide shot can carry a close-miked voice. Check the sound on both sides of the edit when the microphone moves.

---

## 8. Where each value goes

| Value | Written in | Read by |
|---|---|---|
| `shot.feel` | every shot | storyboard.html (the feel line · missing-feel warning), script.md (the feel line), reviewer camera mode (on request only, 0.50.0 — does the technique serve it), image mode (does the picture show it) |
| `shot.size` | every shot (`check-scenes.js` fails any shot but the outro without one after the story pass) | storyboard.html badge · script.md (the size & angle line — size with its distance — and the sound line that follows the size) · `bgPrompt` (the size words) · `visual.camera.framing` on generated shots · reviewer camera mode (does the size show what `info` needs — §2.1 — plus the reveal order) |
| `shot.why` | when explaining the opening `size` tradeoff (what a wider or closer crop would lose) | storyboard.html (beside the badges) · reviewer camera mode (kept separate from viewpoint/height rationale) |
| `shot.angle` | every picture shot (`eye`, `shoulder`, `hip`, `knee`, `ground`, `low`, `worm`, `high`, `bird`, `overhead`, legacy `dutch`; default `eye`; compose horizon roll orthogonally with `visual.camera.rollDeg`) | storyboard.html badge · script.md (the same size & angle line — angle with the eye-height baseline and signed roll) · `bgPrompt` · `composition-check` evidence · reviewer camera mode (angle as a motivated viewpoint; explain non-eye height in `visual.camera.view.reason`) |
| `shot.space` | generated stills (filmed shots when two people, or a person and what they look at, share the scene) | `assemble-bg-prompt.js` (the spatial prefix of `bgPrompt`) · storyboard.html (the space line · missing-layout warning) · script.md (the space line) · reviewer camera mode (banned language, missing layout/facing) · image mode (does the PNG match layout and facing) |
| `visual.camera` | generated shots | produce (assembles the prompt, adds nothing) · reviewer camera mode (slots, vendor words, one move, `end`) |
| `duration` | generated clips · filmed shots | measured speech, action, reaction and edit handles; the cut-length table is a starting guide |
| `visual.audio` | generated shots | produce · reviewer sound mode (chosen listening perspective) |

The check strip in `storyboard.html` warns on: a shot with no `shot.feel` or no `shot.size`, a
`shot.size` or `shot.angle` outside the vocabulary, contradictory technique selections, a generated still
with no `shot.space.layout` (an `insert`/`ecu` that fills the frame with one object is exempt),
a space block written with no `frame` or with a `frame` that is not `camera`, a person on
screen with no `shot.space.facing` (a `pov` is exempt — no view of the viewpoint character’s face), two people in a scene
with no `shot.space.line` (on a generated still, a filmed shot, or any shot that wrote a space
block), and a space slot or `bgPrompt` that uses camera-inference, allocentric, or metric
language. The language check reads every shot's space slots and `bgPrompt`; the frame check
runs wherever a space block is written; the layout and facing checks run on generated stills.
Warnings, not blocks — the reviewer and the person at the approval step weigh them.

---

## 9. Sources

- Film-directing daily course, L01–L07 (2026-08-16 ~ 2026-08-22): L01 shot · scene · sequence
  (one shot per new piece of information; a close-up opening pays the establishing debt);
  L02 ELS–FS (size = psychological distance; establishing; sound follows size; reading time
  close; phone distances); L03 MS–ECU (the close-up as a command and its ration; don't cut at
  joints; step back and use tele; insert replaces dialogue); L04 angles (the seat; information
  amount, not power; baseline = the subject's eyes; angle as change; the dutch fee); L05 the
  180° rule (the line, four legal crossings, "A left, B right"); L06 the 30° rule (jump cuts,
  axial cut, cutting on action, the vlog contract); L07 eyeline match (reciprocal gaze,
  target eye height and distance, POV and reaction, offscreen markers).
- Film-directing daily course, L11 deep focus and shallow depth of field (2026-08-26): subjects and
  focus planes, *Citizen Kane* three-plane simultaneity, phone portrait mode and mask edges.
- Film-directing daily course, L13 pan and tilt · L14 dolly, truck and tracking · L15 dolly
  zoom (2026-08-28 ~ 08-30): a move has a hold on each end and a named A and B; pan proves a
  shared space where a cut cannot; tilt up is scale by time; tilt vs pedestal; 24 fps strobing
  by pan speed and lens; *Jurassic Park*'s reveal order (reaction → gaze → camera → thing, sound
  first); whip pans land on a sound (Edgar Wright); dolly changes distance and zoom does not,
  so the background tells them apart; walk-and-talk and lead room on a tracking shot; pre-focus
  at the arrival point; the dolly zoom's two directions (isolation / cornered), its depth-cue
  and stationary-subject conditions, its once-per-episode budget, *Vertigo* · *Jaws* ·
  *Fellowship of the Ring*. In this file §4 rows and bullets, §5 rows, and the L13–L15 section;
  the machine form is `production-mode.js` (move vocabulary and per-move conditions),
  `still-camera.js` (`pan`/`tilt` between two regions), the opening-to-closing span
  in `assemble-bg-prompt.js`, and the camera block `make-script.js` prints.
- AI Astra, "AI 영화 제작 가이드 — AI 영상 퀄리티 3배 높여주는 8가지 비법" (YouTube
  `sHs0_iZJxHk`, 2026-08-21): camera prompts in four slots (movement · speed · framing · end);
  camera apart from the scene description; 20 moves with the feel each serves, in five bundles
  (approach · rotate/travel · height · viewpoint · distortion/focus); one move per clip; nine
  frame sizes, far = observer and close = participant; the cut-length-by-purpose table
  (scenes-schema §cut length).
- Higgsfield Academy, movie-making track — 7 courses, 75 lessons, read as lesson notes on
  2026-08-24 (`higgsfield.ai/ko/academy/courses?category=movie-making`; the lesson videos
  themselves were not transcribed): Blockbuster 4K · Santiago cinematic · AI VFX on real
  footage · AI animated short · Seedance 4K cinematic realism · evaluating AI filmmaking demos ·
  directing AI fight scenes. The rows this file took from it, all `[course]`: a room is drawn
  from three-quarters; name the palette in the prompt; a whip pan starts and ends on the same
  size and needs a timing budget; give the beat after a jump its own shot; read the camera plan
  with the `info` lines covered. The prompt-side findings (positive locks, reference scoping,
  the batch-failure ladder, sheet lighting, mid-episode state sheets) live in
  `../../produce/references/video-model-selection.md`.
- AInspire, "망하는 시나리오 vs 터지는 시나리오" (YouTube `L89Z8oOiZuk`, 2026-07-10, read via a
  local ASR run on 2026-08-29): the payoff shot copies the plant's frame, and an odd angle on
  an object as the promise it will matter (rule 14). The rest of the lecture is scenario craft,
  not camera — it lives in `scenario-craft.md` §3 · §8–§10.
- 아니이게무슨, "원전 방호복이 방사선을 못 막는 이유" (YouTube Shorts `b6AygLAYuvY`, 2026-08-26;
  measured 2026-08-29 — [one world · word cue research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-29-one-world-word-cue/index.html)):
  one space for 85 s, six hard cuts, motion in every second, one word phrase (어절) per subtitle cue at a
  0.47 s median, a re-hook every 15 s on the cut. Rule 15 here, the word-cue subtitle mode in
  produce, the scene-transition table in scenes-schema, and rule 16 here.
- [AI video camera technique research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-15-ai-video-camera-technique/index.html)
  (2026-08-15): vendor camera vocabulary for the move field (no `push`/`orbit`; the compiled sentence may say "pushes in"); move → valence/arousal not
  supported (p=.84 / p=.21), immersion yes (p=.006) on unset cuts; angle → bigger/stronger
  (p<.001), eye level most trusted in talking heads (p=.007); close-up frequency inverted U.
- Still-lane survey (2026-08-25, all `[blog]` practitioner grade — no perceptual measurements
  exist for these, so the still lane claims support-the-feel only): Ken Burns practice
  (Cloudinary · Backstage · Epidemic Sound — 5–15% zoom bands, smooth easing and restraint,
  motion that directs attention rather than decorates); punch-in as the short-form
  attention move (Premiumbeat); handheld shake on stills reading as an operated camera
  (Effect.app); 2.5D parallax as the layered extension of the same idea (Pond5 · Motion
  Array — needs foreground/background separation, deferred to the layer-split lane);
  ffmpeg zoompan integer-truncation jitter and the upscale-first fix (community consensus,
  already in the builder as the 1.5× ZOOM_BASE). The six moves were verified by frame
  measurement on ffmpeg 7.1.1 (easing curve, focus anchoring, punch land-and-hold, diagonal
  travel = W(z−1), drift wobble) before shipping.
  GPT-4o 59.4% on basic front/back/left/right views, 21.2% on allocentric (object-centric)
  left/right, metric distances unused; stating the orientation in the final image ("facing
  right/left") cuts the confusion that camera-view wording ("left view of") causes. Order Is
  Not Layout: Order-to-Space Bias in Image Generation (Zhang et al., arXiv:2603.03714, 2026):
  mention order locks the layout — T2I homogenisation index 86.4 GPT-Image · 81.0 Nano Banana ·
  91.6 Qwen-Image on a 0–100 scale (|2p−100|), the first-mentioned entity tending left.
  `assemble-bg-prompt.js` is the machine form of those two findings.

## L10 — Headroom, look room, lead room and negative space

Use `shot.composition` (scenes-schema §Composition) for the framing plan. Headroom is space
above the crown; look room is space in the gaze direction; lead room is space in the subject's
travel direction. A subject looking back while running can need room on different sides.
Eyes near the upper third and off-center placement are starting conventions, not numerical
pass criteria. Wide shots can include environmental room, bust shots often use the upper
third, and close-ups may crop the crown while preserving the chin. Detail shots can omit
headroom when no head is visible. Record pressure, pursuit or deliberate imbalance as
intentional with a reason.

Match placement and negative space to shot size and beat feeling:
- **Edge isolation (EWS / WS):** put a lone figure at `far-left` or `far-right` so the open
  space weighs on them — isolation, vast scale, or an empty room left behind.
- **Foreground framing and prop counterweight (MS / MFS):** frame the subject through an
  architectural opening (doorway, window frame, pillar) or balance an off-center figure with
  a foreground or opposite-side story prop that anchors the scene's cause.
- **Short-siding and tight headroom (MCU / MS):** turn the gaze toward the near edge using
  `mode:"intentional"`, `position:"far-left"|"far-right"`, `lookRoom:"none"`, and
  `headroom:"tight"` or `"cropped"` to squeeze the frame during anxiety, entrapment, or confrontation.
- **Background elimination (CU / ECU):** let the face or detail claim the frame so background
  activity drops away.
- **9:16 portrait vs. 16:9 landscape:** vertical 9:16 frames have narrow horizontal margin and
  lose the right edge and lower third to platform UI. Favor left-edge short-siding
  (`far-left` / `left`), hold faces in the upper-middle safe band, and use vertical headroom
  or deep foreground/background layering when horizontal negative space cannot fit.

Safe zones come from the output format and platform UI, not a universal 5% inset. Check the
actual final crop and moving-shot endpoints.

## L11 — Deep focus and shallow depth of field

Start with the feeling and the visible evidence that causes it. Try blocking, light and framing first. Record a focus choice only if changing what stays sharp would change the experience.

- **Subjective isolation.** When the surrounding action competes with a private reaction, consider a shallow plane. [James Laxton on The Underground Railroad](https://britishcinematographer.co.uk/james-laxton-asc-the-underground-railroad/) describes drawing the audience into Cora’s perspective with framing or selective focus. A sad face alone needs no optical instruction.
- **Unease or intimacy between people.** If a gesture contradicts a smile, keep both legible through the movement. Use only as much depth as their actual separation needs. [Bruno de Keyzer on The Princess of Montpensier](https://theasc.com/post/the-film-book/princess-of-montpensier-2-bruno-de-keyzer-bsc/) discusses keeping both performances sharp while reducing background emphasis.
- **Anticipation or absence.** Keep foreground and background readable together when the audience must notice danger first or feel the gap between a person and an empty chair. [Gregg Toland on Citizen Kane](https://theasc.com/article/realism-for-citizen-kane/) describes staging equally important action at both distances.
- **A change in empathy or discovery.** When attention must move on a precise cue within one take, consider a rack. [Laxton on If Beale Street Could Talk](https://filmmakermagazine.com/106532-laxton/) describes moving focus to Daniel at an emotional turn. Confirm separate planes and enough time to read the landing.

Leave depth unset unless the story depends on which subjects or planes are sharp. Two faces on one plane can both be sharp in a shallow shot. Record any focus handoff with its subjects and an action or sound cue. Set listening perspective separately. Review both the focus change and the sound against the finished take. The still-camera focus effect uses a mask and can show edge artifacts.

## L13–L15 — Camera moves: pan and tilt, dolly and truck, dolly zoom

The move sits in `visual.camera.movement` in vendor vocabulary (§4 table; `production-mode.js`
refuses `push in`, `orbit`, `boom`, a Korean word, or a pace word inside the move) and is
chosen from `shot.feel` through §5. Three things the checker holds per shot: a travelling move
names two different pictures (`framing` A, `end` B, with any pause authored for this beat); a whip pan lands on a sound (`sound.sfx` or
`visual.audio`); a dolly zoom names its direction (`in` = isolation, `out` = cornered), carries
`shot.depth` deep with the planes that stretch, keeps `shot.composition.movement` stationary,
and appears once in the episode. Two are warnings: a dolly zoom over 5 s and a whip pan over
4 s (the trick outlives the feeling), and a `fast` pan or tilt (strobing at 24 fps against
vertical lines — widen and approach before slowing). On the still lane the same moves are
`shot.render.camera.effect` `pan` / `tilt` between `focusFrom` and `focusTo` regions of the
actual image, eased at both ends by the runtime. On a filmed shot `script.md` prints the move
as an instruction: the 3 s holds, the torso-not-wrist pan, "five count for 90°", walk instead
of zoom, pre-focus at the arrival, walk-and-zoom for the dolly zoom. The previz keys the two
holds too (blender-previz §6.1); a `dolly zoom` previz needs the lens keyed, which only the
Blender lane does — the three.js template holds one `lensMm` for the clip.

## Drone fly-through preset

For a continuous flight that reveals spatial relationships, use the shot camera preset in
[drone-flythrough.md](drone-flythrough.md). Choose cinematic (level horizon) or FPV (authored
bank), then plan the route before the source image. Keep the episode material style.
