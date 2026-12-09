---
name: compose-blender
description: >
  Renders the required Blender animatic once scenes have shots. Use for storyboard previsualization, “블렌더 구도” or “프리비즈”.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["Read", "Write", "Edit", "Bash", "Agent", "mcp__social-flow__shot_icons", "mcp__plugin_social-flow_social-flow__shot_icons", "mcp__social-flow__storyboard_apply", "mcp__plugin_social-flow_social-flow__storyboard_apply", "mcp__social-flow__blender_scene_build", "mcp__plugin_social-flow_social-flow__blender_scene_build", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage"]
---

# Compose Blender

Start as soon as a storyboard scene has its directed shots, including on a storyboard-only request. Follow [sheet staging](../storyboard/references/sheet-staging.md) for the tool inputs.

1. Read the shots in cut order, the scene camera moves and each shot’s size, angle, viewpoint, visible subjects, blocking, cue and landing. Reuse a Blender-built location or build a simple set from the planned landmarks with `renderer:"blender"`. Register the location ID on the board. Use the existing cast and prop sheets or measured proxies. These local inputs can precede finished artwork.
2. Bind each shot with `location_manage` action `bind`. Use an opening camera key `{"at":0,"fromShot":true}` to frame its size and angle against its blocked subjects. For a precisely directed setup, supply the measured position, target and focal length. Set `rollDeg` for a Dutch angle. Hold a fixed camera through subject motion. For a planned move, key its trigger, route, intermediate compositions and landing. Play the action across the cut from the preceding shot’s closing positions.
3. Render `location_manage` action `animatic` with the scene number, or omit it for a full-board reel. Watch the MP4 in cut order. Check the crop, sightline and camera height at each opening, and the direction, speed and framing through each move. Correct the first wrong setup, rerender and inspect the cut again.
4. Deliver the MP4 and review page. Complete the directed storyboard with current coverage of all its shots. If Blender or a required asset is unavailable, report the affected scene and keep image generation pending. On resume, reuse a current reel. The image stage uses the staged frames; sending motion references to a video model is a separate production choice.

For additional static spatial views use `location_manage` action `render`. It returns the shot’s composition receipt, set and rendered frames.
