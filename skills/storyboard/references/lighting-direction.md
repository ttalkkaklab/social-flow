# Lighting direction

Light carries feeling by contrast with what the viewer just saw. Flat frontal lighting illuminates a face evenly without shadow depth, making an emotional close-up read like a passport photo. Sculpt expression with directional light, shadow mass, rim highlights, eye catchlights and background falloff. Marks below: **convention** is common practice among filmmakers, **inference** is our reading and untested.

## Choose

1. **Ask two questions.** How much of the face and the room must the viewer read here? How should light and darkness separate the character from the space? Answer from `shot.feel` and `shot.info`. When acting and sound already carry a steady beat, inherit the scene baseline (`mode: "inherit_scene"`).
2. **Establish the scene lighting baseline first** (`directionDefaults.lighting` or `directionDefaults.lightingSpec` with `motivatedSources` and `arc`).
3. **Separate physical light changes from optical sculpture:**
   - **`motivated_change` (diegetic shift)**: a physical light turns on, off or passes (switch, shutter, cloud, car, screen lighting up). Show its cause so it does not read as hours passing.
   - **`angle_and_exposure` (optical sculpture)**: the same in-world light source stays physically unchanged while camera-to-source angle, shadow ratio, eye catchlight and background falloff deepen as the scene tightens from `ws`/`ms` into `mcu`/`cu`/`ecu`. No switch event is required; keep the physical source location consistent with the set.

Fields and what goes stale: [shot light](scenes-schema.md#shot-light).

## Emotion × shot-size sculpture (convention)

- **EWS / WS (loneliness, overwhelm, scale)**: divide enclosing dark mass from distant motivated lights (streetlamps, neon ribbons on wet asphalt) and place the small figure at the shadow edge rather than evenly lit center frame.
- **MS (situation and emotional clue)**: darken foreground frame edges (doorframe, rain-streaked glass) and gently dim the background (`soft_dim`) so the subject and motivated prop (phone screen, table lamp) draw attention first.
- **MCU (unease, pressure, unspoken hesitation)**: model one side of the face (`side_shadow_half`) and mass shadow toward the character's gaze direction (`negativeSpaceDarkness: "look_direction"`).
- **CU (restrained emotion, breaking point, silent decision)**: avoid flat frontal illumination. Backlight shoulders and hair with motivated rear spill (`rear-left-rim`/`rear-right-rim`/`rear-backlight`), let the front of the face fall into shadow (`front_in_shadow_rim_only`), retain one tiny pinpoint catchlight or exterior reflection inside the eyes (`pinpoint_catchlight`/`window_reflection`), and drop background brightness into dark out-of-focus shadow (`dark_suppressed`).
- **ECU (decisive moment)**: drop surrounding edges into near-black (`void_isolation`) and concentrate light on one decisive luminous point (screen reflection in a trembling pupil, light across fingertips).

## Write what the picture shows

- Name the source in the picture, its side from the camera (`camera-left`, `rear-right-rim`), what it reaches, the shadow contrast on the face, the eye catchlight/reflection and the background falloff.
- Say separately how dark the face is and how dark the room is.
- Never write abstract adjectives alone (`"dramatic lighting"`, `"cinematic lighting"`, `"moody lighting"`) and never use allocentric sides (`"from her left"`).
- Because character reference sheets are lit flat (`Soft even studio lighting`), author structured `shot_icons.lighting` (or `shot.light`) so `shot_image` strips the sheet's studio lighting and relights the face under the shot's directional light.
- For low-key I2V / Google Flow `Ingredients` clips, keep a one-line lighting continuity lock (`preserve the opening's deep front-face shadow, rear rim light, eye catchlight and dark background falloff`) so motion generation does not auto-brighten the face.

> Backlit by cool amber-cyan street neon through the rain-streaked window behind camera-right, spilling rim light across shoulders and wet hair while the front of the face falls into deep shadow; one tiny reflection glints inside the tear-glazed eyes, and the background recedes into dark out-of-focus shadow.

## Keep a change readable and recover flat frames

- For `motivated_change`, show its cause (switch, shutter, cloud, passing car, phone screen lighting up) and state before, cue and after (`inShotChange`). Use `carryToNext: true` when subsequent shots in the same scene hold the shifted light.
- For video, say which comes first, the action or the light.
- **Recovery**: when pose, expression and framing are right and only the lighting came out flat, use `shot_image { editExisting: true, relight: true }` to relight the saved frame while preserving identity and composition. When the camera angle cannot physically receive the motivated backlight or a new shot light changes staging, fix the camera/blocking and regenerate.

## Structured lighting contract

When light shapes the beat's emotional reading (contrast, backlight/rim separation, front-face shadow, eye catchlights/reflections, negative-space darkness, glowing props, or an in-shot lighting shift), author the structured lighting fields instead of relying on abstract prose:

1. **Scene baseline (`storyboard_scene.directionDefaults.lightingSpec`)**:
   - `ambientBase`: English physical room/sky light anchor.
   - `baseExposure`: `high_key`, `balanced`, or `low_key`.
   - `motivatedSources[]`: named diegetic sources (`id`, `kind`, `positionInSet`, `colorTemp`, optional `movable`, optional `worldPosition` in metres).
   - `arc`: `steady`, `deepening_contrast`, `closing_in`, `release_open`, or `motivated_shift`.
2. **Shot lighting (`shot_icons.shots[].lighting`)**:
   - `mode: "inherit_scene"` returns cleanly to the scene baseline (clearing legacy `shot.light` when `light` is omitted).
   - `mode: "angle_and_exposure"` or `"motivated_change"` sets camera-relative `keyDirection`, `contrastLevel` (`flat_neutral` · `natural_soft` · `sculpted_3to1` · `high_contrast_low_key` · `silhouette_rim`), `faceExposure` (`even` · `side_shadow_half` · `front_in_shadow_rim_only` · `motivated_underlit` · `not_applicable`), optional `backlight`, `eyeLight`, `motivatedLightProp`, `negativeSpaceDarkness`, `backgroundFalloff`, `inShotChange` (`before`, `cue`, `after`, optional `onMomentId` & `afterState`), and `carryToNext`.
3. **Cross-stage propagation**:
   - **Blender**: `location_manage` (`animatic`/`render`) accepts `lightPreview: true` to compute 3D lighting geometry (`lighting-report.json`) and fast Cycles studies (`light-study-start.png`/`light-study-end.png`) without altering grey composition guides. Never adopt a light study as a finished shot image.
   - **Shot images**: Structured lighting replaces flat style-preset studio lighting, decouples character sheet grey studio light and location panel baseline brightness, and scopes facial/eye clauses to visible faces across start and guide frames (`guideFrames[].lightingPhase`). To revise only lighting on a saved frame without rebuilding geometry, use `shot_image {editExisting: true, relight: true}`.
   - **Video (H3, Google Flow, Seedance, Veo, Wan)**: Structured lighting emits a compact positive lighting continuity lock (and causal `inShotChange` cue) protected across prompt-fitting steps until the final cap fallback (`scene_lighting_dropped`).

## Style translation and mobile readability

- Translate light-and-shadow sculpture into the channel's visual style rather than forcing photoreal noir onto every medium (e.g. crisp cel shadow areas + thin rim highlight in `webtoon`/`arcade-2d`, subsurface shadow contrast + specular eye reflection in `toon-3d`, ink density vs negative space in `ink-wash`, layered cast shadows in `paper-cutout`).
- A dark face with a pinpoint eye catchlight leans toward sympathy; suppressing eye reflection leans toward threat (inference).
- In 9:16 mobile viewing, avoid total black crush: keep at least one rim-lit contour (hair/cheek/shoulder) and a tiny eye catchlight so expression and gaze read small and dimmed. Darkened clothing seams under intentional `front_in_shadow_rim_only` lighting count as `not_visible`, never as a reason to flatten face lighting.
