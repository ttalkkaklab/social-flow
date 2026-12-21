# Attribute-driven action in continuous shots

## What is available

Use `action_resolve` on **existing v2 shots**. The tool is offline and does not generate or authorize video. It returns an editable draft, a digest, clauses with motion and effect IDs, state carried to the next cut, and the next unresolved choices. It previews a proposed edit to the board. Production support in this release is for one continuous GenAI MiniMax H3 or Google Flow shot per request. Other routes retain their existing unstructured workflow. Do not adopt a structured draft on another provider. For Isekai Minimap combat, keep the current external Wan 3.0 workflow and its dedicated cuboid track unless explicitly overridden.

Use the [catalog](profiles.md) to understand the twelve profiles. The [published schema](../../../server/src/action-spec.ts) defines the exact field values. The earlier blueprint covers the broader target, including grouped generation and wider route integration.

## A worked example

Suppose shot s0001 has three moments named raise, pass and embed. Its scene event includes “The guard dodges the axe.” Use a real board hash and real IDs. The first call with only path, sceneNo and expectedSha256 returns the existing moment list and vocabulary for a new spec. On subsequent calls include this draft.

```json
{
  "version": 1,
  "source": "The guard dodges the axe.",
  "entities": {
    "giant": "the giant", "guard": "the guard", "axe": "the axe",
    "gate": "the gate", "stone": "the stone paving", "step": "the bottom step"
  },
  "motions": [
    {
      "id": "swing", "shot": "s0001", "moment": "raise",
      "actor": "giant", "prop": "axe", "kind": "directed",
      "profiles": ["giant"], "attributes": {"comparator":"gate","load":"heavy"},
      "verb": "swing", "path": "in a downward arc", "rhythm": "drive",
      "effects": [
        {"id":"avoid","shot":"s0001","moment":"pass","target":"guard","outcome":"miss","witness":"gate","response":"duck"},
        {"id":"impact","shot":"s0001","moment":"embed","target":"stone","outcome":"contact","witness":"step","sound":"stone",
         "deltas":[{"entity":"axe","property":"pose","before":"descending","after":"lodged"}]}
      ]
    }
  ],
  "locks": [
    {"path":"swing.effects.avoid.outcome","value":"miss","evidence":"The guard dodges the axe."}
  ]
}
```

1. Remove the witness from avoid to see an S3 question. Supply the draft returned by the server, its digest as previousDigest and the following edits.
2. Inspect the clause origins. Only the stone has an impact sound. The axe remains lodged. A subsequent swing requires a visible extraction. Unknown state changes need an observation gap reason. Preserve the uncertainty during review.
3. At preview_ready, compare shots with the source. Pass the returned draft as actionSpec and shots as draft to shot_composition_preview. Check the old prompts listed in actionChange.clearPromptIds. Save by repeating actionSpec, shots, expectedSha256 and proposalId with storyboard_shot.
4. Finish the normal composition, camera review and still workflow. Send only the exact structuredPrompt from prompt_read as the prompt_write video prompt. Do not copy the full compiled provider prompt back into the editable field. Inspect the actual ordered movement, camera, native dialogue, sound and delivered guides in video_plan for H3 or flow_session diff for Flow.
5. To return to ordinary authoring, preview actionSpec set to null with the complete scene and unchanged moments. Save the reviewed exit with the same null and proposal. This preserves the projected performance as editable prose and clears superseded prompts.

```json
[{"path":"swing.effects.avoid.witness","before":null,"value":"gate"}]
```

## Google Flow

Choose `route: "google_flow"` for route advice. This does not select or authorize a provider. Both routes use the same saved motion, consequences, sound and script cues. Flow builds its own text with Image numbers and numbered native speech. Keep the existing cast registration, pinned Flow voice, camera review and approval workflow.

Inspect `flow_prepare`, then `flow_session` diff for one shot. When a required guide is present, choose Ingredients and set `noPreviz` to true. Pass the SHA-256 values for the opening and the ordered guides as `storyImages`. For the axe example use the opening, the miss and the stone impact in that order. Check the final prompt against all three attachments. The editor accepts two to five stills on this path. Replan an over-capacity shot. Resolve any missing picture or stale assignment before sync. Frames can still carry a silent, characterless action with only an opening image.

## Boundaries

A typed witness is an authoring assertion. Check the pixels at normal playback speed with and without sound. The resolver cannot independently verify the intended meaning of a noun, the geography of an untouched sentence, an off-screen event, or a provider's rendered response. Keep entity IDs stable across scenes. A scripted time jump may reset specific tracks with a matching scene time cue. Image preparation, channel selection, human approvals and billing remain independent. No model was benchmarked as part of this change.
