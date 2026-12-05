---
name: review-composition
description: >
  Checks shot composition and continuity across cuts. Reports without editing.
  Use for a composition check, reverse-angle inspection, 구도 검증 or 화면 방향 비교.
argument-hint: "[storyboard path] [shot ID or scene number]"
allowed-tools: ["Read", "Bash", "Agent", "mcp__social-flow__composition_check", "mcp__plugin_social-flow_social-flow__composition_check"]
---

# Review composition

Call `composition_check` for the requested scope. The [packet reader](../storyboard/references/composition-check.js) binds each observation to local source files. Follow [host review](../_shared/host-review.md).
For a full board cover every playback shot and incoming cut; report unscheduled cards separately.
Before generating, check where the camera stands relative to bodies and fixed landmarks, the
scene opening, selected location panel and any camera-matched set. A reciprocal over-the-shoulder
pair can keep actors on their original screen sides while the visible background changes.
When the fixed location views cannot supply the angle, set a camera-matched clean image with `shot_icons.backgroundPlate`.
Compare the actual ordered inputs in the generation handoff when available. Translate localized
staging into the provider prompt. Identify unavailable geometry and unconfirmed host inputs.

After generating, have an independent host reviewer open the images in playback order. First
describe the foreground shoulder, body direction, gaze, background landmarks, depth, hands and
prop position. Then compare those observations with the authored opening, preceding end, and
motivated changes. Report each relation as consistent, conflicting, or inconclusive with a specific
observation. A deliberate glance away, insert, time jump or neutral axis shot needs its own reading.
Open editorial slides as rendered; assess meaning, focus, readability and transition. Still pictures
can establish endpoints; determining how a movement bridges them requires the video.

Return each shot's ID, incoming ID, image paths and hashes, basis and evidence. For a scored
review, state the rubric and deductions. Attribute the review to the observer. Passing
`reviewed:[{shotId,basis}]` back to the tool checks freshness across both sides of a cut.
For an explicit repair request, fix the earliest affected layer, retain original media and
review the changed shot and both affected joins. On a diagnostic request stop at the findings.
