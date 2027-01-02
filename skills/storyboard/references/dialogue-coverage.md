# Dialogue coverage for generated shots

Write the listener in `shot_dialogue.shots[].lines[].to`. The matching `performance`
turn stores the listener. Read the saved turn by its dialogue group before changing
any eyeline. Use an actual cast ID for a partner heard off screen. Reserve `self` for
self-address, `audience` for direct address and `unidentified` for a hidden listener.
A speaker can look away while still addressing the same partner. Stage the reason.


## Contents

- [Speakers and cuts](#speakers-and-cuts)
- [Author before generating](#author-before-generating)
- [Silent pictures and inner thoughts](#silent-pictures-and-inner-thoughts)
- [Worked cases](#worked-cases)

## Speakers and cuts

First [compare a hold, a timely redirection and a cut](directing-grammar.md#the-deciding-change-wins-the-frame).
On version 2 boards a single view can carry successive lines and speakers if each change
wins the frame within the route limit and the 14 s board ceiling.
Preserve the exact text, voice, delivery and timing relationship of each turn. Check the chosen
operation's speaker and voice capacity separately. Keep a requested one-take intact and
report an unsupported combination before submission. Legacy boards retain their speaker rules.

The standalone LTX adapters can reference up to four visible principals. A GenAI scene reserves picture slots for speakers first. H3 and staged LTX action scenes can use a free slot for a declared silent lead. Use `bystanders` for listeners whose appearance comes from the opening picture and `extras` for unnamed people. A line belongs to the shot card whose view it is spoken in. Keep each shot ID even when a verified H3 group shares a call. Before allocating lines, choose the visible evidence for the complete scene
using [shot-view](shot-view.md#plan-attention-across-the-scene). Then set size, angle and
delivery for each unit. A reply may stay on a meaningful detail or listener reaction;
it does not automatically need a reverse. Never ask one generated clip to invent cuts.

Choose delivery from the planned view when first writing a line. For a locked line
test each view against the approved delivery. Drop a view that would force a change.

| Beat | Shot size and camera angle | Audio |
| --- | --- | --- |
| The speaker's expression carries new information | Speaker-facing OTS or close-up; reverse only when the reply's face matters | The on_screen speaker mouths the line; other visible mouths stay closed. |
| Words conceal an action or emotion | Insert on a tightening grip, hidden object or hesitant foot | Physical speech is off_screen when the speaking face is outside the crop; retain the speaker's identity and voice. |
| The listener's response changes the meaning | Listener reaction or their consequential action | The other character speaks off_screen; the listener does not mouth their words. |
| Distance, access or a power relation matters | Wide view, doorway framing or motivated rear view exposing the relation | Choose delivery from the actual crop, not a desire for more sizes. |
| Shared action or spatial relation | Medium or wide two-shot when the action needs both bodies | Attribute the reply to its speaker and keep the listener silent. |
| Discovery before a reaction | Named observer's POV of the clue, then the changed response when needed | Silent image2video or purposeful off_screen physical speech; do not reveal the reaction before its cause. |
| Inner thought | Reaction close-up or purposeful POV/detail; no speaking mouth | Exact inner speech and delivery in the native soundtrack. |

Keep both cameras on the same side of the dialogue axis, complementary eyelines,
world positions, prop ownership, lighting and action state. A low/high angle needs a
story reason. Set size, angle, view, focus, movement and opening/closing action for each
resulting shot with `shot_icons`; then create its own opening image.

## Author before generating

1. Plan the turns before writing dialogue. Use one attributed line for each turn. On a
   revision read the whole board and preserve its cast, lines, order and acting when saving.
2. Keep both principal characters in `visual.character` when a listener's shoulder or
   head is visible. A silent foreground listener is still cast; who speaks
   does not decide who is visible. Omit a character only if entirely outside frame.
3. For OTS, name the foreground listener and the far, speaking face. In the reverse,
   exchange those roles while keeping cameras on the same side of the dialogue axis.
   Preserve complementary eyelines, world positions, prop ownership, lighting and action
   state; do not mirror the image or move actors to manufacture a reverse. Match the
   background view to the camera, using the shared location layout.
4. Set framing/icons and blocking for each resulting shot, then make its own start image.
   For on_screen speech, inspect actual pixels at the delivery aspect: the speaking mouth is unobstructed and
   sufficiently large; the silent listener may stay soft while the speaking face stays readable.
   Portrait layouts and foreground depth must not hide the speaking face. A frame
   label or a current receipt is not visual verification. For intentional off_screen
   speech, inspect the planned detail, listener or space instead; do not widen the crop
   to add the speaker's face. A visible hand still belongs in the cast. Explain why the
   face is outside the crop; off_screen is not a workaround for accidental occlusion.
5. Record action, closing state and sound as shot attributes. Confirm speaker positions after inspecting their image. Dialogue stays only in
   `shot_dialogue`; do not paste spoken quotes into action. For the shot’s on_screen MSR speaker, inspect
   the start image and pass `speakerBindings` with its viewer-relative position and
   appearance. Image/Audio indices are reference slots, not left/right.
   Rebuild bindings after image changes, including a reverse; never copy them blindly.
   Off_screen speech keeps its character voice/sample ownership; do not invent a visible
   face or screen position to supply a binding. A voice reference is not a framing command.
6. Plan the revised clips and reconcile duration and cost with existing authorization.
   A split is not permission to generate more media, exceed the budget or replace an
   approved clip. Changed inputs require fresh plans and the existing `video_approve`
   rules (including an existing approve-all); do not invent a new quality approval gate.
   Re-export the canonical storyboard after edits. If discovered at the video stage,
   return to the story/lines/icons/image steps; a prompt-only patch cannot fix wrong coverage.

## Silent pictures and inner thoughts

Keep new episode speech on its generated video take. This includes on-camera lines,
off-camera speech, narration and inner thoughts. Set the separate episode speech engine
to `none`. A silent diagram or supplied recording can be cut between those takes.

For a thought, set `voiceoverKind:"inner_thought"` in `shot_dialogue`. Use the thinking
character’s ID and pinned voice. Describe the gesture that triggers the thought and the
other character’s ongoing action in the picture direction. Keep visible mouths closed.
Supply the exact words, speaker, private delivery and action cue in the native scene video
request. Choose an operation that can produce this soundtrack. Split at a motivated cut
if the selected operation runs out of time or voice slots.

Listen to the returned take to verify the voice, words and timing against the action.
Play its soundtrack with `sound.audioSource:"video"`. A rewritten line requires a new
take. Existing source recordings can play their original audio.

## Worked cases

- **A asks, B answers, A reacts aloud (with a prop and a bystander in the room).** Keep A–B–A, the prop handoff and a nearby bystander (`bystanders` / `backgroundAction`) in one readable camera run when the timed lines fit `min(14 s, route maxSeconds)` and the route's voice slots. Do not cut for a prop, speaker turn or bystander alone, and do not estimate shot counts from average clip durations. When B's startled expression changes what the exchange means, give it the view where it [wins the frame](directing-grammar.md#the-deciding-change-wins-the-frame): B alone, an OTS that B dominates or a move that lands in time. Choose a dedicated insert (such as a small printed date on paper with `requiresRead: true` and a specific `keepCutReason`) when a decisive cue is hidden or illegible in the shared view. Preserve the words, speakers and delivery across any justified cut.
- **A continues for three lines:** one sustained view can carry all three; the view may
  show A, the listener or a meaningful action. Do not add cutaways just to vary the sizes.
- **Both faces readable, and the one that changes wins the frame:** keep both in frame and only the current speaker mouths the line.
- **A thinks, then speaks:** hold on A’s closed mouth for the thought. Give the video model its exact words as private voiceover. In the next shot A says the audible reply with visible lip movement.
- **Silent action/reaction:** image2video with no invented dialogue or TTS take.

Re-export the canonical storyboard. Already usable clips remain reusable; these rules
do not authorize paid regeneration. When a review is requested, inspect actual frames,
voices, mouth movement, thought timing, joins and omitted/duplicated lines. A successful
request or text-plan score is not proof of generated-media quality.

## A listener changes

On the same side of the line, keep the left actor looking right and the right actor looking
left for a mutual exchange. Match an upward look with a downward reply. A speaker addressing
two people on the same side needs a visible pivot, a distinguishable foreground shoulder or
a wider reset. Plan the turn before the new line. Cut on the listener's recognition when
the audience should discover its meaning there. Hold the shared frame for a choice that
depends on both hands. Use a high insert when overlap hides the cause, then a single when
the cost belongs to one face. Preserve [the same set](spatial-continuity.md) across sequences.

Use one existing listener ID for `to` on a line to a named person. For a group,
stage the people together, identify the person receiving the deciding word and
describe the others' reactions in the action. Do not invent a combined ID. Use
`audience` only when the speaker actually addresses the audience. If an off-screen
speaker changes listeners over a detail with no eyeline, establish the new pair
before the insert or cut to the new listener on the change.

## A shoulder does not speak

Keep the OTS foreground witness in the cast and bind the correct shoulder. When the mouth is
outside the crop or hidden behind the head, explicitly set the speaking turn to `off_screen`
even if that person's hair or jacket is visible. The other mouth stays closed. Check the saved
turn after `shot_dialogue`. If a visible speaking mouth is essential, change the camera.

For each addressee change in a held shot mark the old target, the turn, and the new target.
Give the pivot and landing their own moments and a visible cue such as eye travel or a shoulder
entering. Set the corresponding `look` changes on the shared set. When an actor moves the axis,
show that move before cutting to singles. Record which actor crossed and where the new line lies.

When the speaker shifts attention within one line, identify the word or gesture
at the turn. Keep one delivery. Assign the first target at the opening and the
second with a numbered `look` change. Only split the line if it has two deliveries.
For simultaneous replies, identify each voice and its addressee independently.
Distinguish a group address from a change of target. Use an establishing group
view when a single eyeline would point to two people. After an insert, restore
the partner with a new `look` on the visible lift. A null target carried into
the next shot does not recover a previous eyeline.
