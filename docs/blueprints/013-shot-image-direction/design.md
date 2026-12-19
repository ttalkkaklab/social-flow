# Direct each shot image at its own instant

## Failure and scope

In a close-up, the actor can be looking at a threat that has yet to enter the frame.
The shot's full emotional turn and its last pose would spoil that image. A staged
opening currently loses explicit optics when the camera bearing is absent. Packing
the last few references changes the direction. A guide can lose acting entirely.
An actor visible in Blender can disappear when a subject list disagrees with it.
An imported expression key can contain literal quotes around an otherwise valid ID.

## Proposed contract

1. Keep the existing intent, Blender and camera review checks. Show reviewers the
   saved viewer response and discovery, the precise visible evidence for this instant,
   the selected cast, facial and physical cues and framing together. Translate the
   intent into visible English direction. Never paste private motives, dialogue,
   future moves or untranslated story notes into the image.
2. Compile one frame direction for staged and packed starts and marked pictures.
   Use the exact guide PNG and projection for this mark. Keep the opening size,
   elevation, bearing, lens, focus and room for camera travel independent of
   attachment count. Show a single instant. A guide uses its own crop and acting.
   Keep targeted edits narrow. Reuse the current host handoff for Flow.
3. Give each guide optional visible evidence, focus and actor cues. Opening
   overrides take precedence over shot expressions. Other marks never inherit
   the opening expression. Suppress faces on inserts, hidden people and rear views.
   Repair only unambiguous quoted keys on read, report collisions, warn for missing
   cues including listeners. Make an actual cast conflict actionable before issuing
   the request. Preserve intentional exclusions such as point of view.
4. Bind current inputs into completion and reuse checks. Keep historical boards
   readable. Add regression tests for projection, packed and staged requests,
   changes of focus, stale marks, silent reactions and safe omissions. Keep the
   final visual check separate from input verification.

## Changes after adversarial review

Antigravity session 27e92edc-83de-4b49-9a70-e2d1ce7f6b6e challenged the
emotional reset at a focus change, loss of identity under a reference cap and
a visible face inside a rear or detail composition. The code review in session
61f84314-10d0-45d4-a602-f424bcdd6409 returned partial findings before timeout.
It traced premature reveals through camera targets, focus destinations and
scene rules, and a stale opening handoff through omitted guide rows.

- Use an optional guide imageDirection. Its evidence names what viewers can
  see now. Its focus names the current sharp plane or planes. Its expression
  maps IDs to visible cues. A literal hold reuses the last specified cue for
  that actor. An explicit null clears it. Omission on a later guide makes no
  claim about the face. Require the author to choose a hold for continuity
  because an unqualified carry can reveal a later reaction. A marked facial
  region can identify a visible face within a detail composition.
- Preserve cast references on staged shot-video requests. Pack when supported
  or refuse over capacity. Refuse a confirmed extra visible cast member on a
  shot-video mark before planning. Retain warnings for legacy boards, partial
  visibility and unproven conflicts. Report the camera-relative positions of
  visible set anchors and staged prop grips separately from the actors.
- Keep frame-specific decisions in camera review and bind the selected mark
  to pending requests and adopted pictures. Exclude paths and output hashes
  from authored direction. Check the current guide bytes separately. Use the
  same opening for direct guide, moment and shot requests. Restrict shot-video
  opening focus, gaze and camera travel to current subjects. Never infer the
  actor's emotion from the audience's emotion. Human review must still check
  the actual image and the meaning of any free text.

The second completed review (58bef4b4-7a40-4600-a79e-2f05f01740b1)
also identified the packed opening and direct guide bypasses. Both use
the same camera and actor resolution. A per-frame focus replaces the
shot default. A translated draft must never be prefixed with a localized
moment. Output file names stay outside the direction signature.

## Implementation review and retest

Antigravity session 5b30e0ab-6239-4264-920c-e1de3a490f73 found four
counterexamples in the first implementation. Session
1311e596-a04e-444e-9226-afd514e24055 rechecked the fixes against those four
cases and found no further major regression within that scope.

- A saved intent key already exists on older boards. Preserve their historical
  picture signatures. Adding imageDirection opts the mark into the extended
  signature. New pending requests independently track their chosen mark.
- A prop that appears later could get a grip anchor from the whole shot. Use
  explicit subject selections for prop and landmark cues. Keep the video
  description of the complete set separate.
- A direct request for the opening guide and a request for the shot opening
  resolve the same measured projection and acting decisions.
- A visible eye tag could override an obstructed head. Apply the measured
  occlusion first and flag an acting instruction for an absent face.

The camera projection reports distances down the optical axis. It cannot
establish the straight-line separation of two actors from depth alone. A
camera bearing describes the desired view. The rendered viewpoint depends
on the staged camera position and target. Inspect the resulting pixels as
well as these measurements before accepting the picture.
