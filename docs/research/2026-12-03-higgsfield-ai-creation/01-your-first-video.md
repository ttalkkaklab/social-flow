# Lesson 1 — Your First Video

Higgsfield compares two ways to direct the same 15-second space battle. A one-sentence request gives Seedance 2.5 the genre, duration and mood. The first take conveys scale, but the laser's origin is unclear. In the Supercomputer take, the pilot appears, the small ship fires and the missile hits the larger ship. The viewer can trace the explosion back to a decision. The lesson shows the two takes without disclosing the full expanded prompt or establishing an optimal prompt length. [Lesson and assignment](https://higgsfield.ai/ko/academy/courses/ai-creation/your-first-video) · [English captions](https://d2245ubjcvacnx.cloudfront.net/assets/ai-creation__your-first-video__tracks__en.0a23c672.vtt)

The third exercise puts a recognizable face into a preset with an established camera move, lighting and sound. For custom scenes, the instructor compares inexpensive drafts before finishing the preferred take at higher resolution. The assignment asks for both versions of the same idea and a preset video using the learner’s photo.

## What this suggests for Social Flow

Keep the storyboard detailed enough to carry decisions across shots. When composing the H3 request, retain details whose omission changes what the audience sees or hears. In the space battle, the firing ship, the target and the order of action matter. In a dialogue scene, the speaker and exact line matter. For a cut that continues into another scene, the character’s final position may matter.

The initial review found a line-completion instruction in wholly silent scenes and a final music override that could contradict an earlier score cue. The [H3 scene compiler](../../../server/src/h3-scene.ts) now adds line-completion guidance when it has native speech and reconciles recognized score clauses in the brief and sound directions before composing the request. Location sounds and quoted text retain their original wording.

To measure the effect on footage, compare the earlier and edited prompts on the same scene with the same references and generation settings. Judge whether the action reads, the correct speaker delivers each line, and the ending connects. This review did not compare H3 renders.

[Continue to lesson 2](02-second-brain.md)
