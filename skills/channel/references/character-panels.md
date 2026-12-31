# Shared character panels and scene images

Use `assets/characters/<id>/` for reusable identity references. Episode images live
under `episodes/<topic>/storyboard/images/` and describe action, emotion, camera and
setting for one shot. A scene image is not a baseline reference, even if copied into
the shared directory. Keep original images; do not crop, stretch or regenerate them
merely to make a diagnostic disappear.

| Slot | Canvas | Framing |
| --- | --- | --- |
| front | 2:3 portrait, e.g. 1024×1536 | Headless front mannequin, neck/shoulders to shoes; neutral stance; visible subject height 80–90% |
| side | Same 2:3 canvas as front | Headless exact side profile facing the left edge, neck/shoulders to shoes; same outfit and scale; visible subject height 80–90% |
| back | Same 2:3 canvas as front | Headless rear mannequin, neck/shoulders to shoes; same outfit and scale; visible subject height 80–90% |
| face | 1:1 square, e.g. 1024×1024 | Neutral forward face; complete head including hair; head height 60–75% |

Leave `character_panel.imageSize` unset for the existing defaults. When a close-up
needs a larger master, the host and Gemini routes accept `1K` or `2K` for one
panel. A host 2K request asks for 2048×2048 on the face or 2048×3072 on the body.
Verify the delivered dimensions before registering a host result. Gemini uses
its own output tier at the panel's aspect ratio. Check the model's supported
tiers and include the selected size in the authorized cost estimate. Keep
the existing identity references and review framing at the new size.

Make all four for a new character. For a sheet
that lacks a panel, [ask the user](#a-missing-panel) before using it. The baseline shows the face in `face.png`. For the body panels, prefer a plain
opaque fitted T-shirt and short mid-thigh shorts. Leave a little space between the
arms and waist so the shoulders, waist, hips and leg lengths are easy to compare.
Use the same clothing, build and scale from the side and behind. Use `wardrobe:"character"` on
the front if the design requires its costume or the user requests one for the sheet.
The side and back inherit the registered front's choice. A character whose `physical.outfit`
is `not_applicable` keeps its natural surface and markings. In a scene, use
`physical.outfit` or the wardrobe specified for that scene.
For unclothed stylized characters, preserve the headless torso, limbs, markings and
tail; the face panel supplies the head design. These are reference assets, not scene
anatomy: generated scenes must restore the complete character from the face reference.

Use a neutral grey background and soft even studio lighting. Keep the face neutral,
sharp and large, with the entire hair silhouette visible. Store rear-hair or unusual
head details separately when needed; do not put a second face into the body panels.
Save separate source images even when the review HTML displays them side by side.

This is our default for newly generated or explicitly revised panels, not a Seedance
API requirement. Preserve existing originals; do not bill regeneration solely to
migrate old sheets. Inspect legacy panels and describe their actual contents honestly.
The renderer's size/hash checks cannot establish that a head was removed.

Sources: Higgsfield's [single-face edit](https://higgsfield.ai/blog/cinematic_headphones)
and [ghost-mannequin workflow](https://higgsfield.ai/blog/seedance4k-breakdown).
Our front/back headless pair combines these practices; not every vendor example
removes the rear head.

Center the subject and keep front, side and back subject heights
within 3 percentage points. These are generation/comparison targets, not measured
physical height. The panels are framed independently, so they do not show how large the
head is on the body either: that comes from the head count in the identity's
`proportions` ("7.5 heads tall"), which `shot_image` states in words. To check a full-figure
shot, divide crown-to-sole by crown-to-chin and compare it with the sheet's count. They are independent of the episode's 9:16 or 16:9 video format.
Inspect the actual picture for cropping, perspective, identity and scene props.

Write `panels.json` next to `identity.md`. Slot names are front/side/back/face. Video calls
join them into one sheet per character ([routing](../../_shared/video-routing.md#shot-character-references)).
Storyboard writes copy the face, front and back into `SB_DOC.characters[].panels` under the same names (older boards used
`panels.body` for the front).
Example for one available slot (add the others when available):

```json
{
  "schemaVersion": 1,
  "panels": {
    "front": {
      "file": "body.png",
      "purpose": "character_reference",
      "view": "front",
      "wardrobe": "fitting",
      "framing": { "status": "not_reviewed" }
    }
  }
}
```

The `wardrobe` entry describes a body panel. A registered `fitting` panel supplies
the physique. A `character` panel or an older panel without this entry also
supplies the costume. For host generation, copy the registration in the tool's handoff.

Use `purpose: "episode_scene"` for a known scene image; the shared renderer reports
the mismatch and does not assign it to the slot. Never relabel a scene merely to
clear a warning. Missing manifests retain legacy filename discovery with an explicit
unverified-purpose warning; arbitrary `reference-v1.png` files are not guessed as front.

After inspecting an actual image, an optional measurement is
`framing: {status: "measured", sha256: "<actual file hash>", subjectBox: [x,y,width,height]}`.
Coordinates are normalized to 0–1. Measure the visible headless subject, neck/shoulders to shoes, for body slots and the
head including hair for face. Do not invent the box or treat a model's self-report
as visual inspection. Changed bytes invalidate the measurement. The diagnostic
checks recorded occupancy and comparison tolerances; it cannot detect the person
or verify the truth of a box by itself. Unknown measurements stay `not_reviewed`.

Run `review-library.js <channelDir>` then `review-library.js <channelDir> --check`.
The report separates image-slot, image-purpose, image-ratio and image-framing findings
from template freshness. `ffprobe` measures actual image dimensions; an unreadable
image or unavailable probe is unverified. Board diagnostics also catch outside/shared
path mistakes and exact copies of shot backgrounds used as cast references.
Warnings guide repairs and do not create a new generation or approval gate.

## A missing panel

Check face, front, side and back before any picture or video uses the character as a reference. When one
is missing, ask one question that covers every listed cast member and their missing views:

- **Complete the sheet**: make each missing view with `character_panel`, let the user see it, then resume.
- **Continue as is**: repeat `shot_image` with `acceptIncompleteSheets` listing those cast IDs. The episode
  keeps the answer, so later shots do not ask again.

Only the side can be skipped. A missing face, front or back has to be made first. Direct calls to an image
tool, outfit previews (`character_proportion`), and image edits that read the character sheet follow the same question.
Never pass `acceptIncompleteSheets` without the user's answer, except in an
unattended run with nobody to ask; name the gap in that run's report. On Flow-bound channels, adding or
updating a side panel invalidates `flow-turnaround.png` until it is rebuilt, reviewed and resynced.
