# Choosing the storyboard's visual style

**Automatic execution:** [Automation guidance](../../_shared/automation-guidance.md) supersedes creative quality gates, repeated approvals and review-score requirements here. Keep the concrete guidance and truthful review state. Enforce only actual runtime dependencies and the scope of external-action authorization.


First reuse `style` from the episode's project settings snapshot. A saved project
choice uses `selection.kind:standing` with the snapshot path as reference. Ask only
when no saved or explicit episode choice exists; unattended new episodes require
complete project setup. Later instructions to ask every episode do not override this.

Without a saved choice, first setup ([project-init](../../project-init/SKILL.md)) asks for the
visual style once, before any storyboard and its images are written, and saves it in
`.social-flow/models.json`. The production ratio (the six ids in production-mode.md) and style are
separate choices; the two questions may be shown together at that setup. The ratio question
carries production-mode.md's first-pass cost, retry cost and budget cap. Do not say that the
style alone changes the API price; price follows model, length, resolution and retry count.

Every option carries a short plain-language description: what the picture looks like, in
terms the user already knows, then what kind of episode it suits (user directive, 2026-09-08).
With AskUserQuestion, the label is the preset name and the description field holds that
sentence. A familiar reference in the description is for the human reading the question only;
it never goes into a generation prompt.

> Which visual style should we use?
> - Cinematic miniature diorama — looks like a small physical set shot through a macro lens. Fits cut-away explainers of buildings, terrain, or mechanisms and stories where space matters.
> - Photorealistic — looks like real actors and locations shot on camera. Fits stories where human expressions and atmosphere carry the scene.
> - Webtoon — crisp linework and cel shading like a Korean webtoon. Fits character-led, dialogue-heavy episodes.
> - Clay stop-motion — clay puppet animation like Wallace and Gromit. Thumbprint texture and handmade warmth fit gentle explainers and younger viewers. Keep motion small and slow.
> - Paper-cutout diorama — layered cut paper staged like a shadow-theater box. Fits maps, battles, and historical scenes that need depth; facial expressions are limited.
> - Ink wash — East Asian ink painting on rice paper. Fits East Asian historical pieces such as Three Kingdoms or Joseon stories; limit motion to slow elements like mist, water, and wind.
> - 3D cartoon character — theatrical-style 3D characters with large eyes and rounded proportions. Fits channels where a character explains directly on screen and expressions must read clearly.
> - Arcade game screen — bold outlines and rich hand-painted shading like a 1990s arcade action game, with characters standing in front of layered backgrounds. Fits myths, heroic tales, and head-to-head matchups where figures dominate the frame. Game HUD elements such as health bars are omitted.

When the user proposes another style, spell out its rendering rules and add a supported
preset before continuing. Without a saved or explicit choice, pick the preset that fits the
material, record it as an assistant decision (`selection: { kind: 'assistant', reference }`) and
continue; wait only when the user asked to be consulted. Never record a recommendation or
silence as the user's choice. A style already chosen for this episode is not asked again.
Unattended runs take the style from `.social-flow/models.json`. `production-mode.js` (and so
`check-scenes.js` and `storyboard_check`) advises when `PRODUCTION.style.preset` or its selection
record is missing, in every production mode, from the story pass on.

## Contents

- [Recording the choice and writing images](#recording-the-choice-and-writing-images)
- [The prompt carries the style, machine-checked](#the-prompt-carries-the-style-machine-checked)
- [Per-shot style — author it and record the reason](#per-shot-style-author-it-and-record-the-reason)
- [The still is looked at for style, on record](#the-still-is-looked-at-for-style-on-record)
- [Camera presets are separate](#camera-presets-are-separate)

## Recording the choice and writing images

Store these fields in `window.PRODUCTION.style`. `selection.reference` holds the actual answer
or the written plan that authorized the style; never copy the example as an approval record.

```js
style: {
  preset: 'webtoon', // cinematic-miniature | photoreal | webtoon | claymation | paper-cutout | ink-wash | toon-3d | arcade-2d
  selection: { kind: 'user', reference: 'ACTUAL_USER_CHOICE' },
  reference: 'Korean webtoon illustration',   // where the look comes from: a URL or one line
  world: 'A period office with a consistent desk and doorway.',
  worlds: {                                   // optional set-specific worlds, keyed by shot.videoDesign.worldId
    archive: 'A records room with one paper window and dark wooden shelves.'
  },
  materials: 'Drawn fabric and wood with clean cel shading.',
  palette: 'Muted ochre and blue.',
  lighting: 'Consistent illustrated window light.',
  camera: 'Readable medium shots and deliberate close-ups.'  // the episode camera language, in every motion prompt
}
```

- `cinematic-miniature`: `look` is miniature or architectural. Use the bundled
  `tactile-miniature-v1` pack and choose the `visual.styleRole` that matches the content.
- `photoreal`: `look` is realistic. Life-size human proportions, skin, cloth and lens
  rendering. Remove miniature reference images, `referencePack` and any earlier
  `visual.stylePack`.
- `webtoon`: `look` is webtoon. Keep line weight, facial proportions, cel shading and
  background rendering consistent. Remove miniature references, `referencePack` and any
  earlier `visual.stylePack`.
- `claymation`: `look` is clay. Every figure and prop is sculpted plasticine on a built set;
  keep thumbprint texture, chunky proportions and the same warm set light on every cut. Plan
  small, slow actions — a large fast gesture breaks the frame-by-frame feel in generated video.
- `paper-cutout`: `look` is papercut. Flat cut-paper shapes in separated layers with shadows
  between them; faces carry little expression, so introduce people with a still and a camera
  move and let the layers do the parallax. Keep the same paper palette and layer order per world.
- `ink-wash`: `look` is inkwash. Brushed ink on rice paper with empty space and one accent
  colour; the frame is one painting. Generated video holds only slow environment motion (mist,
  water, wind, a brush stroke appearing) — fast subject motion breaks the ink lines, so acted
  cuts stay stills with a camera move. (The still-with-a-camera-move advice here and under
  `paper-cutout` is for partial ratios; in `full_video` every non-stock cut is generated video
  (production-mode.md), so keep those cuts' subject motion minimal instead.)
- `toon-3d`: `look` is toon3d. Rounded stylised 3D characters with large expressive eyes and
  clean shaders; keep each character's model, costume and colours identical across cuts by
  referencing the approved character image. Never name a studio or a living artist in a prompt;
  the image lane refuses those and the rendering rules above already carry the look.
- `arcade-2d`: `look` is arcade. A 1990s hand-painted arcade game frame: characters are large
  painted sprites with bold dark outlines and exaggerated heroic proportions, standing side-on in
  front of layered parallax backgrounds. Stage every cut like a game stage — the camera is static
  or pans sideways, never orbits, because a 2D sprite has no back side. Generated video holds a
  few strong poses per action, the way a sprite animates. The game HUD (health bars, portraits,
  player names) is never in the picture: the image lane garbles lettering, generated video warps
  a static overlay, and nothing is drawn over video. Named game companies and titles stay out of
  prompts like studios do.
- None of the five presets above attaches the miniature pack; each removes `referencePack`
  and any earlier `visual.stylePack` like photoreal and webtoon do.

The episode keeps its preset, materials, palette, lighting and camera language constant. It
may select a set-specific world from `style.worlds[shot.videoDesign.worldId]`; an absent key
uses `style.world`. Characters defined in `PRODUCTION.cast` keep one English appearance
sentence across every cut where they appear. Put face, build, costume and personal props in
that sheet instead of repeating them in `videoDesign` or `shot.space`.

Each generated image or video cut declares `shot.cutType`. This describes the subject
and dramatic function inside the selected preset. `shot.size`, the visible subject and
`shot.space` own the actual crop; an action or reaction does not imply a body shot:

| `cutType` | Treatment | Episode cast sheet |
|---|---|---|
| `action` | show the contact or movement at the authored shot size; a hand action may be an insert | included only where visible |
| `reaction` | show the authored response at the chosen size, from a hand tightening to a face or group | included only where visible |
| `insert` | focused view of hands, feet, props or their relationship; authored framing and depth, face outside frame | only for visible character parts; omitted for props alone |
| `document` | book, scroll, letter or ledger as a physical object | omitted |
| `map` | overhead terrain, route and landmarks | omitted |
| `scenery` | wide place, light or transition view | omitted |

Settle the narration's actor, action and recipient and its start and end states before adding
the style. Hybrid still-camera cuts use the same episode constants. HTML explanation cuts
share the palette and object treatment but keep text and figures readable. Actual archival
photos and user recordings keep their original appearance.

All production modes can write image prompts with `spatial-prompts.js`. An image-only
cut still provides `shot.videoDesign`'s look, before, action, after and continuity, plus
`visual.camera.framing`; that metadata does not turn the cut into video. On a video shot with
`subject_action` motion the last beat is the final state and `after` may be left out. Use the returned
`sourcePrompt` for the actual image generation and link the result into the storyboard HTML.
Pass the returned `sourceImageArgs` without reordering it. The helper puts the previz frame
first, then the miniature pack image when used, then each `PRODUCTION.cast[id].image` selected
by `visual.character`. Pure object inserts may set it to null even when narration mentions
a cast member. Visible hands or feet may reference their owner for partial identity; this
does not add their face or body. A cast image is optional; its `sheet` is required. Document, map and
scenery cuts receive no cast sheet or cast image.

A cut that needs an end image edits the start image with `endFramePrompt`. Start and end keep
the same style, people, costume and space. Video uses `motionPrompt`, which the helper
assembles from the four `visual.camera` slots; Seedance prompt advice for the 2.x reference
route comes back in the result's `warnings`.
After generation, open the image and review content and style separately. A doll-like
surface in photoreal, photographic skin in webtoon, a smooth plastic figure in claymation, a
painted-looking photo in ink-wash or a soft airbrushed figure without outlines in arcade-2d is a
mismatch; remake it. A metadata
pass is not a visual review.

The Knowledge Base tab reads `PRODUCTION.style.preset` and shows the current episode style: the preset's
sample picture from `style-samples.js` (one reading-at-a-window scene rendered in every preset,
so the reader sees the look rather than its name), the plain-language line above, the selection
record and a strip of the other presets in the same scene. Copy `style-samples.js` beside the
storyboard with `production-mode.js`; without it the page falls back to a pictogram.

Write the chosen style's name and rendering rules in the storyboard HTML's `SB_DOC`
description. When the style changes, review the affected images, start/end pairs and video
prompts again and refresh the quote. Do not present earlier output as the new style's output.
Get approval for the changed plan before paid generation.

Full-video character scenes use articulated action in every style. Preserve face, costume and
materials while changing pose and position as planned. A miniature style reference supplies
the look, not a frozen pose. Apply the subject-motion contract in
[full-video.md](../../produce/references/full-video.md) before generating either frame.

## The prompt carries the style, machine-checked

Every generated still's `visual.bgPrompt` holds the preset's treatment sentence
(`production-mode.js` `STYLES[preset].prompt`), then the episode materials, palette and lighting.
Both assemblers write it — `spatial-prompts.js` on generated-video cuts, `assemble-bg-prompt.js
--from scenes.js` on still-camera cuts — so a prompt is never typed by hand. `check-scenes.js`
flags a generated still whose prompt lacks the treatment (`[style-missing]`); archive looks,
stock photographs and pre-preset `spatial-explainer` boards are the exceptions. A hand-assembled
still without `--from` names its preset with `--preset`.

## Per-shot style — author it and record the reason

Sometimes the author reads a shot and judges that the episode preset cannot carry this picture:
a painted memory inside a photoreal episode, a document that has to look like the real paper.
Author it: record on the shot which preset carries the picture and why, and show the override in
the plan. Ask the user only when they asked to be consulted; an unattended run records its
decision and continues. The record sits on that shot:

```js
shot: {
  style: {
    preset: 'ink-wash',                      // one of the STYLES presets
    reason: 'The valley is remembered, not seen; a painted frame says so.',
    selection: { kind: 'assistant', reference: 'Author chose ink-wash for shot 4: a remembered valley.' },   // kind:'user' when the user chose it
    materials: 'Brushed ink on rice paper.'  // optional: materials · palette · lighting for this shot
  }
}
```

- `selection.kind` is `user` when the user chose it and `assistant` when the author did; either
  way `reference` says why.
- `videoDesign.look` follows the shot's preset, not the episode's. World and camera language
  stay episode constants — the shot changes how the picture is rendered, not where it is.
- Both assemblers read the override, so the shot's prompts carry its treatment, and
  `check-scenes.js` checks the prompt against the shot's preset. `production-mode.js` advises on an
  override without `reason` or `selection` (`[shot-style]`) and refuses only an unknown preset.
- The review page draws the shot's own style tile with the reason and the selection record.
- A picture that came back off-style is not a reason to write an override after the fact. Remake
  it in the shot's preset; change the preset only when it is wrong for the shot.

## The still is looked at for style, on record

After generation, each still is read for content and for style separately (still-generation.md
§3) and the read is written to `.work/still-review.json`, bound to the image bytes and the preset
the shot carries. `check-production.js --ready` records a warning when a still has no current
review (`not_reviewed`), carries `styleMatch:false`, or was reviewed against another preset than
the shot now has (`stale`); assembly continues with those warnings shown.

## Camera presets are separate

A drone flight is a shot camera choice, not another episode look. Use
[drone-flythrough.md](drone-flythrough.md) with a compatible volumetric style.
