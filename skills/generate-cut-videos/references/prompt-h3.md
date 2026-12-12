# MiniMax H3 and FastH3: what the sources recommend

Read this when the saved video model is gateway MiniMax H3 (`astra_genai_scene`), hosted MiniMax H3 (`minimax_reference`), or the local
FastH3 Omni build (`fasth3_omni_reference`) and a scene has two or more characters. The
planner writes the scene prompt. This page says what the published sources show inside the
limits, what the planner writes for this family and what was tested.

On a shot-video board (`STORY.shotVideoVersion`) the shot is the generation unit: the scene carries no prompt, parts, pacing, opening picture, opening positions, `referenceContinuity` or camera rows, and each shot states its camera work, three states and pictures, may keep a prompt of its own, and is planned as its own call. There the shot's lines, or a longer staged action it states as `duration`, pace its own call in place of `h3Pacing`, and its stated action is sent without the cue sentences an earlier call left on its performance events. The composed prompt of such a call opens on the shot's camera work and words it once: the hold, or the move with its guide pictures, is the first sentence, and the shot paragraph does not repeat it. A prompt saved on the shot is sent as written. This page describes a board that plans one call per scene or part; see [Shot video](../../storyboard/references/scenes-schema.md#shot-video-storyshotvideoversion-1) for what moves to the shot.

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
  [reference limits study](../../../docs/research/2026-11-25-reference-limits/index.html#h3).
- 162 prompting techniques from vendor, host and community sources, each with its evidence and
  where it meets the planner's rules: [H3 prompting study](../../../docs/research/2026-12-10-minimax-h3-prompting/README.md).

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

- FastH3: pictures are `<Picture N>` and voices `<Audio N>`. A turn reads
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
[loop record](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md).
