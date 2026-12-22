# Keep the story cues in focus

## 1. Overview

A greeting fails when the viewer misses either the offered hand or the changing smile. A
framing label such as "medium shot" once filled the focus field. The camera review
accepted it and the video prompt asked for everything else to fall out of focus.
The goal is to preserve each required detail in stills and native takes. Direction
can predict readability. Only inspecting the selected media can confirm it.

## 2. Functional requirements

The director identifies the details to read together, the details to withhold and
the cue for any change of focus. A face and an extended hand usually need a useful
band of sharpness. Two actors can share a plane. A third actor in the distance
may be a clue or deliberately hidden. An emotion word alone cannot decide this.
Keep explicit direction and challenge conflicts during review.

## 3. Data model

Keep the existing shot ID and the shot's depth record. No migration or database.

| Mode | Required input | Intent |
| --- | --- | --- |
| shallow | focus | One named plane, including subjects at the same distance |
| moderate | focus or planes | Named details across the action, gentle separation beyond them |
| deep | planes | Two or three sharp planes in near-to-far order |
| none | reason | Optical depth does not apply |

Use exactly one target representation. A focus is concrete visible detail.
Planes are ordered, distinct targets. The optional reads count describes attention.
It does not measure distance. Keep optical marks, measured camera settings, framing,
movement, sound and timing in their existing fields. An optional planeIds list
maps the named planes one-to-one to stable spatial IDs in the opening. A single
target can use focusId. Measured focusMarks identify later targets and may
override the aperture and distance at each camera pose. Shadows and background
extras have no implied focus requirement.

Keep a withheld discovery in the director's reason. For a timed reveal use the
existing camera.rack-focus from, to, fromId, toId and on fields and the receiving
moment's readWindow. A second rack record would introduce a second source of truth.
Each guide's imageDirection.focus can name a subject or a near-to-far list.

## 4. API contract

| Surface | Result |
| --- | --- |
| shot_icons and storyboard edits | Validate shape and report unusable targets. Old boards remain readable. |
| Directing guide and scene_camera_review | Recommend moderate for shared action and reactions when appropriate. Flag contradictions, missing measurements and framing labels with shot IDs. |
| Shot image, video and Google Flow preview | Name the subjects to keep sharp first. Scope separation to the intended surroundings. Preserve exact speech. |
| Composition and playback review | Compare required subjects against the actual picture and selected take. Missing observations remain unverified. |

## 5. Sequence

```mermaid
sequenceDiagram
  Director->>Board: Record intent, simultaneous cues and staged distances
  Board->>Review: Validate targets and compare available optics
  Review-->>Director: Explain any conflicts and request concrete targets
  Director->>Board: Record the reviewed choice
  Board->>Image: Describe the sharp subjects at this instant
  Board->>Video: Preserve those details or hand focus over on cue
  Video->>Review: Compare the selected pixels and reading time
```

## 6. Decisions

1. Preserve a cued rack and the shallow opening it requires. Reserve focus-mask
   effects for one plane. Keep the deep requirement for a dolly zoom.
2. Prefer a clear foreground and background together when both carry information.
   Protect a simultaneous expression and gesture before applying an emotion hint.
   Offer moderate separation for ordinary dramatic interactions. Avoid inferring
   focus from a speaker count, a negation, a future reveal or a quote.
3. Reject unambiguous framing placeholders as generation targets. Treat ambiguous
   prose and possible multiple reads as review questions. Never invent a subject.
4. Compare measured targets to the lens range when available. Preserve uncertainty
   without measurements. Keep a review of the actual result separate.
5. Compile each still separately. An explicit guide owns its instant. Preserve
   moderate separation when refining its targets. A rack defaults to its opening
   and landing targets, with a multi-plane landing allowed. Keep the opening,
   cue and arrival distinct in video. Scope the instructions to each shot in a
   scene. Leave editorial reasons out of new optics.
6. Treat the generated depth sentence as a single slot in Flow. Replace recognized
   prior wording outside speech and inscriptions, suppress duplicates and flag
   incompatible saved directives. Freeze the old compiler for historical
   reconstruction, including the formerly current and previous-asset variants.

## 7. Failure handling

Surface invalid shape or unusable focus at the source. Distinguish an advisory
conflict from missing required input. Preserve historical reads, signed Flow
recovery and references. Recover old wording only on an exact stored manifest
match for observation or download. Never initiate a request with recovery rules.
Check new target text on edits to that field and before generation. Unrelated
edits on old boards can retain a warning. Recognize isolated and trailing English
and Korean framing labels. Allow concrete targets at a described distance.

## 8. Constraints

No new provider, rendering, upload, approval, paid evaluation or database. Preserve
unrelated boards and hand-authored dialogue. Reuse existing camera checks and
media evidence. Focus observations describe a subject and sharpness in a window
of the selected source. Bind them to the media digest, visible cue, depth,
optics, guides and focus handoff. Ignore stale evidence. Keep old timing-only
receipts readable. Keep generation and review costs linear in shot and mark count.

## 9. Verification

Replay a greeting with a smile and hand, a separate observer, a shared-plane pair,
an isolated reaction, a foreground clue, a rack, an insert and a graphic. Check
both languages, invalid labels, still and video rendering, camera-range misses,
legacy manifests and selected-media observations. Recheck historical and current
episode snapshots read-only. Run server contracts and skill lint.

## 10. Decisions requiring a person

| Situation | Owner and action |
| --- | --- |
| Story needs a hidden clue or a simultaneous reaction | Director resolves it against the story and explains the choice. |
| The selected take loses detail | Reviewer identifies the affected subject and time. A retake follows existing authorization. |
| Historical request differs from the stored signature | Preserve it and report the mismatch. No automatic resubmission. |
