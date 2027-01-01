# Lighting direction

Light carries feeling by contrast with what the viewer just saw. No light means one emotion by itself. Marks below: **convention** is common practice among filmmakers, **inference** is our reading and untested.

## Choose

1. **Ask two questions.** How much of the face and the room must the viewer read here? What one thing changes from the usual light? Answer from `shot.feel` and `shot.info`. When acting and sound already carry the feeling, leave the light alone.
2. **Show the usual light first**, in an earlier shot or scene of the same place. With nothing to change, write only the scene lighting.
3. **Change one thing**: which source is on, its direction, how far it reaches, or its colour.

Fields and what goes stale: [shot light](scenes-schema.md#shot-light).

## Write what the picture shows

- Name the source in the picture, its side from the camera (`camera-left`), what it reaches and how hard the shadow edge is. When the face is visible, add the difference between its two sides and whether the eyes catch light.
- Say separately how dark the face is and how dark the room is.
- "Dramatic lighting" names no source, and `from her left` flips with the camera. Use neither.

> One desk lamp, camera-left, lights her hands and the lower half of her face. The room behind her is dark; her eyes hold one small reflection.

## Keep a change readable

- **Show its cause**: a switch, a shutter, a cloud, a passing car. Light that drops without a cause can read as hours passing.
- **State it until it ends.** Write the light just before the change, at the change, while it holds and when it returns, each in the `visible` of its moment. Later shots that stay dark each need `shot.light`, or a darker scene lighting.
- For video, say which comes first, the action or the light.
- A face or proportion fix keeps the light of its source picture. After a new shot light, draw the picture again instead of editing it.

## Structured lighting contract

When light shapes the beat's emotional reading (contrast, backlight/rim separation, front-face shadow, eye catchlights/reflections, negative-space darkness, glowing props, or an in-shot lighting shift), author the structured lighting fields instead of relying on abstract prose:

1. **Scene baseline (`storyboard_scene.directionDefaults.lightingSpec`)**:
   - `ambientBase`: English physical room/sky light anchor.
   - `baseExposure`: `high_key`, `natural`, or `low_key`.
   - `motivatedSources[]`: named diegetic sources (`id`, `kind`, `positionInSet`, optional `colorTemp`, optional `worldPosition` in metres).
   - `arc`: `steady`, `deepening_contrast`, `closing_in`, `release_open`, or `motivated_shift`.
2. **Shot lighting (`shot_icons.shots[].lighting`)**:
   - `mode: "inherit_scene"` returns cleanly to the scene baseline (clearing legacy `shot.light` when `light` is omitted).
   - `mode: "angle_and_exposure"` or `"motivated_change"` sets camera-relative `keyDirection`, `contrastLevel` (`flat_neutral` · `natural_soft` · `sculpted_3to1` · `high_contrast_low_key` · `silhouette_rim`), `faceExposure` (`even` · `side_shadow_half` · `front_in_shadow_rim_only` · `motivated_underlit` · `not_applicable`), optional `backlight`, `eyeLight`, `motivatedLightProp`, `negativeSpaceDarkness`, `backgroundFalloff`, `inShotChange` (`before`, `cue`, `after`, optional `onMomentId` & `afterState`), and `carryToNext`.
3. **Cross-stage propagation**:
   - **Blender**: `location_manage` (`animatic`/`render`) accepts `lightPreview: true` to compute 3D lighting geometry (`lighting-report.json`) and fast Cycles studies (`light-study-start.png`/`light-study-end.png`) without altering grey composition guides. Never adopt a light study as a finished shot image.
   - **Shot images**: Structured lighting replaces flat style-preset studio lighting, decouples character sheet grey studio light and location panel baseline brightness, and scopes facial/eye clauses to visible faces across start and guide frames (`guideFrames[].lightingPhase`). To revise only lighting on a saved frame without rebuilding geometry, use `shot_image {editExisting: true, relight: true}`.
   - **Video (H3, Google Flow, Seedance, Veo, Wan)**: Structured lighting emits a compact positive lighting continuity lock (and causal `inShotChange` cue) protected across prompt-fitting steps until the final cap fallback (`scene_lighting_dropped`).

## The same light reads both ways

- Candlelight serves love and dread (convention).
- A dark face with light in the eyes leans toward sympathy, and without it toward threat (inference).
- In 9:16 the change has to finish on the face: half a face, an eye light or a passing beam reads better than a wide dark room (inference). Phones are often watched in bright places, so check a dark picture small and dimmed.
