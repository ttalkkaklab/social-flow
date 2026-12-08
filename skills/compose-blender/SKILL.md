---
name: compose-blender
description: >
  Builds Blender previsualization from sheet assets before shot images. Use for requested Blender compositions, storyboard animatics, “블렌더 구도” or “프리비즈”.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["Read", "Write", "Edit", "Bash", "Agent", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__storyboard_apply", "mcp__plugin_social-flow_social-flow__storyboard_apply", "mcp__social-flow__blender_scene_build", "mcp__plugin_social-flow_social-flow__blender_scene_build", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage"]
---

# Compose Blender

Runs only when the user asks for it (user directive 2026-10-31); no other step waits on it.
Follow [the production order](../_shared/production-workflow.md).

Use [location assets](../storyboard/references/location-assets.md) and the cut plan. This
needs Blender even if the saved optional video previz renderer is three.js; report a missing
Blender rather than substituting another renderer. The cut's images still come from
`shot_image`; these renders check camera and blocking.

Build/reuse the shared set and bind each cut's camera, actors, gaze and prop states. For
each cut render through location_manage action render; it returns compositionReceipt, the
renderer's JSON binding the shot ID, the .blend and the start image hashes. Inspect the
compositions in order against the camera plan and fix the camera plan with `shot_icons` or
`storyboard_apply`. Stop before AI image generation.

For a moving storyboard preview, follow [sheet staging](../storyboard/references/sheet-staging.md).
Use `location_manage sheet_assets` first, then `sheet_asset` for missing reusable
models. Bind the measured set, cue, camera marks, actors and grip changes with
`bind`. Run `animatic` before the shot images. Watch the handover and cut,
read the sampled visibility and contact distances and revise the staging where
the intended action is hidden. Deliver the MP4 path and any remaining visual
findings. The shot stills use the same staging. Keep this preview out of episode
video and audio inputs unless the selected operation and request call for it.
