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
3. Render `location_manage` action `animatic` with the scene number, or omit it for the whole board. Each scene or part returns one contact sheet: a row per shot in cut order with its opening, middle and closing frame. A held camera is staged as those stills. A shot whose camera moves also returns its clip. Read the sheet across each cut and check the crop, sightline and camera height at each opening. Play each move and check its direction, speed and framing. Correct the first wrong setup, render again and read the cut again. A shot whose set, camera and blocking are unchanged keeps its frames, so a reworded card costs no Blender render.
4. Deliver the contact sheets and review page. Complete the directed storyboard with current coverage of all its shots. If Blender or a required asset is unavailable, report the affected scene and keep image generation pending. On resume, reuse current sheets. The image stage uses the staged frames; sending motion references to a video model is a separate production choice. When the saved video route takes a motion reference clip (Seedance reference, FastH3 Omni reference), every shot renders its clip and the scene gets a reel; pass `clips:"all"` to ask for that on another route.

For additional static spatial views use `location_manage` action `render`. It returns the shot’s composition receipt, set and rendered frames.
