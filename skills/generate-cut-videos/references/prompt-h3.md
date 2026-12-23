# MiniMax H3 and FastH3: what the sources recommend

Read this when the saved video model is gateway MiniMax H3 (`astra_genai_scene`), hosted MiniMax H3 (`minimax_reference`), or the local
MiniMax H3 REF2VA or FastH3 Omni pack (`fasth3_omni_reference`) and a scene has two or more characters. The
planner writes the scene prompt. This page says what the published sources show inside the
limits, what the planner writes for this family and what was tested.

## Contents

- [Keep the room and the reveal separate](#keep-the-room-and-the-reveal-separate)
- [Plan the shot](#plan-the-shot)
- [Inside the limits](#inside-the-limits)
- [Frame ceiling on the local build](#frame-ceiling-on-the-local-build)
- [What the planner writes](#what-the-planner-writes)

On a [version 2 shot-video board](../../storyboard/references/scenes-schema.md#continuous-shots), one uninterrupted camera run of up to 14 seconds is one shot and one call. Keep the performance in `moments` with ordered descriptions and the necessary pictures. Give the run one duration and leave times off the pictures. The planner derives the request length from the performance. State a longer staged `duration` on the shot. Keep each gesture and voice cue beside the corresponding spoken turn. Check the final plan for ordered pictures, action and closing state even with a saved prompt. Both versions of `STORY.shotVideoVersion` keep camera work, opening positions, reference pictures and the optional prompt on the shot. Instructions for scene or part requests, including `h3Pacing` and `referenceContinuity`, apply only to boards without the marker.

For a new H3 action take, use [ordered pictures of visible changes](../../storyboard/references/action-direction.md#action-references-by-model). Inspect the contact or release image in the actual reference list, including on retakes. On a route without multiple picture slots, disclose the missing guide before proceeding. Reserve source video for a requested edit.

## Keep the room and the reveal separate

Use the [per-camera staging checks](../../storyboard/references/screen-layout.md).
For a standalone H3 reference study where people must stay beside specific
furniture, try a clean overhead photograph with everyone already on their
marks. Give each person an individual portrait and use an empty room plate.
In the tested gateway scene request, an extra reference with ID `plan` and
role `object` was bound by `{plan.image}`. State which wall is at the top.
Use it for positions and facing only. Keep the final camera at the directed
height. Leave arrows, pins and numbers off the picture. Inspect the result
for copied graphics even when the input contains only coloured shapes.

In an episode, keep the approved picture roles and the planned call. There
is no automatic extra overhead slot. Carry the floor marks into the set
and inspect the actual camera guides. When the length of a two-person
reveal matters, give that moment its own picture within the reference budget.
Verify a clear pair in the video before accepting the take.

One furnished-room trial used H3 draft at 960 × 544, 24 fps, one seed and
141 frames per take. We swapped two people without changing the prompt.
Both the photo and the diagram put them on the requested sides in four
of four takes each, across the original and swapped positions with and
without numbers. Both people faced each other in all four photo takes
and one diagram take. None of the four photo takes held a readable pair
for half a second. Two follow-up takes added camera-relative directions
for the pair and the final group to the same unnumbered photo inputs.
Both kept the end positions and skipped the clear pair. Check the
intermediate camera mark and the duration in the actual take.

In a simpler room, four diagram takes across two seeds
all drew markers, including the two with unnumbered diagrams. The prompt
also mentioned actor IDs. This trial cannot isolate the cause of that leak
or establish that markers always transfer.

## Plan the shot

For a gateway H3 edit, check the approved source clip, the pictures and the actual voice paths on the plan. A source edit requires stereo samples at 32 kHz. The planner keeps the pinned file and makes a separate stereo input when needed. Both channels carry the same voice when the pin is mono. The existing draft sample stays available. Review the rendered words and their timing again after an edit.

For a short on-screen line during one continuous H3 shot, check where the voice actually lands in playback. If the line comes before the approach or after the landing, move the complete generated turn (acting cue and speaker attribution with the exact quoted words) into the ordered guide. Put it on its own lines immediately before the corresponding `Then` sentence. Remove the old copy. Keep every movement sentence intact. Set `scenarioLine` with `shot_dialogue` to the event key listed in `scenarioEvents` on exactly one non-opening moment's picture beat. Changing that binding requires a fresh prompt. Place all eligible turns in script order. Grouped shots keep their existing paragraphs. Check that the submitted prompt and soundtrack each carry the line once. The text position is a cue and does not pin a frame.

For gateway H3, the planner reads the same ordered shot direction as the other scene adapters.
It sends one scene duration, the opening and closing compositions as untimed references, and
each camera path with its action and dialogue inside its own ordered shot block. For a reverse tracking shot, name who stays
in front of the camera, what action cues the move, and what must be visible at the landing.
Set `h3Pacing.seconds` once for the scene or part. Leave the shot duration, frame interval and motion timestamps empty. Use the scene brief for the situation and emotion. Put each action and the gesture or line that cues a change of view in the
shot that shows it. The opening and last shots name their composition guides before the
action. For dialogue framed on the speaker, keep the speaking face visible through the line.
Identify the intended subject and crop for a listener reaction, prop insert or rear view.
When relevant, give speed and amplitude separately. The gateway numbers the picture and voice
references. See the [H3 motion guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md).

Where the other facts live:

- The local adapter's contract, reference counts and sample lengths:
  [call reference: FastH3 Omni](../../../docs/video-models.md#fasth3-omni).
- The hosted adapter's parameters: `video_catalog {engine:"minimax", operation:"reference"}`, and its
  wire request and limits: [call reference: MiniMax](../../../docs/video-models.md#minimax-hosted-video-minimax-open-platform).
- Sources for every upstream figure below, with the passages quoted:
  [reference limits study](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/research/2026-11-25-reference-limits/index.html).
- 162 prompting techniques from vendor, host and community sources, each with its evidence and
  where it meets the planner's rules: [H3 prompting study](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/research/2026-12-10-minimax-h3-prompting/README.md).

## Inside the limits

- One request takes nine pictures, three voice samples and three videos, twelve files in
  all. No source states a maximum number of characters or speakers: `<Subject N>` and
  `(S1)` are prompt text.
- The official English examples read for the study go no further than four subjects, four
  pictures and two speakers. The full nine pictures and a third voice are not shown in them.
  That is what the examples cover, not a recommendation the vendor states.
- A voice sample pins timbre. The prompt guide binds it in a sentence of the form
  `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).`

## Frame ceiling on the local build

The local adapter accepts 124 to 362 frames. The model's published reference pipeline
generates 5 to 15 seconds at 24 fps, which ends at 345 frames on the `17k+5` ladder; 362
frames is 15.08 seconds. A FastH3 plan past 345 frames reads
`frames_over_reference_pipeline` in `promptGuidance.advice`. The plan is not refused.
Whether the local build renders 362 frames as asked was not tested.

## What the planner writes

- Local MiniMax H3 REF2VA and FastH3: pictures are `<Picture N>` and voices `<Audio N>`. A turn reads
  `<Subject 1> (name, <Picture 1>, <Audio 1>) (S1) says <d>[Language] …</d>`, and
  `Hard cut to the next camera setup.` separates shots.
- Hosted H3: references are `reference image N` and `reference audio N`. A turn reads
  `name (reference image 1, reference audio 1): "…"`, and `Cut to the next view.` separates
  shots.
- On both, the role of each reference and the voice binding follow the scene.

MiniMax also publishes a six-section prompt format for reference renders, written by its
own prompt rewriter. The planner does not write that format. On one two-speaker scene
rendered on local FastH3 with two seeds per form, the six-section prompt said both lines word
for word in both takes and the planner's prompt in one of two; both cut once and kept both
faces. That was not enough under the rule written before the takes to change the compiler.
The takes, transcripts and rule are in the
[loop record](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/037-model-prompt-guidance/h3-prompt-structure.md).
