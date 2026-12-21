# Attribute-Driven Staged Action Design

## 1. Taxonomy and Schema
Retain the seven `actionKind` causal invariants in `server/src/action-rehearsal.ts` (`directed`, `collision`, `noncontact`, `solo`, `sustained`, `ensemble`, `stillness`) and add an opt-in `actionAttrs` object on `moments[]` in `server/src/shot-composition.ts` covering the twelve H3 archetypes: `unarmed`, `sword`, `polearm`, `kick`, `dodge_counter`, `rush_chase`, `jump_aerial`, `magic`, `giant`, `group`, `projectile`, `vehicle`. Resolve overlap with one `primary` archetype and one optional `secondary` modifier: `primary` governs camera stability and framing scale, while `secondary` merges limb, weapon, or force tracks. Attributes remain authoring constraints, never wire tags or timestamps.

```json
{
  "id": "m2",
  "beatKey": "clash_change",
  "pictureNeed": "required",
  "referenceUse": "composition",
  "cameraSize": "fs",
  "actionAttrs": {
    "primary": "polearm",
    "secondary": "dodge_counter",
    "grounding": "rear_boot_braced",
    "tempo": "drive_to_brake",
    "contact": "shaft_deflects_pauldron",
    "camera": "damped_hold",
    "sound": "wood_flex_iron_ring",
    "carry": "bandit_crouched_off_balance"
  },
  "visible": "Bracing his rear boot on wet stone, Jin slips the lunge and drives his flexed spear butt into the bandit's pauldron.",
  "actionCue": {
    "response": "Iron rings as the bandit's knees buckle.",
    "consequence": "The bandit skids low while Jin holds chest guard."
  }
}
```

## 2. Progressive Decisions: LLM vs. Compiler
1. **Attribute Lock (LLM Director):** On `shotVideoVersion: 2` shots (`≤14s`), the LLM picks `actionKind`, stable `cameraWork` (holds or damped tracking during complex exchanges; Z-depth/Y-vertical staging on `9:16`), total `duration` (~1–1.3s per fast beat, no per-action clocks), and per-moment `actionAttrs`.
2. **Heuristic Verification (`action_rehearse` + `directing-resolver.ts`):** Deterministic checks validate archetype rules—planted support (`kick`, `unarmed`), arc clearance (`sword`, `polearm`), vacated space (`dodge_counter`), scale parallax (`giant`, `vehicle`), staggered awareness (`group`), and release source (`magic`, `projectile`)—requiring framing-matched `start`/`change`/`reaction` stills (`fs`/`mfs` keeping contact visible, zero post-crop) and continuous state `tracks` across cuts.
3. **Prose Compilation (LLM → `orderedStates`):** The LLM resolves attributes into grounded English mechanics in `visible` and `actionCue` (preparation, path, contact or miss, recoil, carried state), then adds only camera texture, aligned diegetic sound, and exact native speech via `prompt_write`. `orderedStates()` deterministically compiles untimed `Open on ... Then ...` prose.

## 3. Routing and Safeguards
- **Channel and Provider Boundaries:** `ears-up-club` routes stills to Codex `image_gen` (2K) and video to Google Flow (cast registered first via `flow_session`, Ingredients/Frames separated, `speech: none` native audio). Other channels generate stills in Flow Nano Banana 2K; `isekai-minimap` compiles gateway `astra_genai_scene` (`minimax-h3`) with `≤9` ordered untimed stills, disclosing unsent pose guides via `video_approve.localPoseIds`. Blender cuboid MP4s attach only to video-reference routes (`wan`, `seedance`, `kling`, `higgsfield`).
- **Migration, Overrides, Invalidation:** Guarded behind `actionPolicyVersion: 1` so legacy v1 and unmarked v2 manifest hashes stay unchanged. Including `actionAttrs` in `shotAssignment()` and `guideImageBasis()` invalidates stale `videoPromptBasis` drafts and phase stills on edit. `checkActionDraft()` blocks duplicate action or timecodes in `prompt_write` overrides, while `preserveAction` protects existing `visible` prose during cue enrichment.
- **Tests:** Add structural cases to `server/test/action-rehearsal.test.mjs` and `server/test/shot-composition.test.mjs` for overlap resolution, clock rejection, and hash invalidation.

## 4. Weaknesses
H3 principles are unmeasured heuristics, not physical guarantees: structured attributes cannot stop mid-clip limb morphing, enforce exact audio-PTS transient sync, or replace muted-then-audio `host_review` inspection. Dual archetypes can pressure gateway 2,000-character prompt limits before `video_plan` pruning, and an LLM may select valid attributes yet write passive prose past `describesPose()` checks.
