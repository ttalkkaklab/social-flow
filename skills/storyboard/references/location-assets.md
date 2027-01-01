# Persistent locations

Start with [whole Blender locations](whole-location-sets.md). The local `location_manage`
tool uses one authored set per physical site, even for a single shot. The detailed
master supplies neutral survey and composition renders. A lightweight derivative supplies
the animatic. Older primitive and three.js sets remain readable for legacy boards.

## Contents

- [Sets for shared places and their sheet panels](#sets-for-shared-places-and-their-sheet-panels)
- [Spatial planning before storyboard images](#spatial-planning-before-storyboard-images)
- [Author and build](#author-and-build)
- [Bind and render a shot](#bind-and-render-a-shot)
- [Shot frames for shot_image](#shot-frames-for-shot_image)
- [Interactive review and camera changes](#interactive-review-and-camera-changes)
- [After a small edit to an approved board](#after-a-small-edit-to-an-approved-board)
- [Checks and compatibility](#checks-and-compatibility)

## Sets for shared places and their sheet panels

List the channel's sites before creating a background. Reuse the same restaurant
for its street, entrance, kitchen and dining tables. Direct another camera in that
world when the story moves. Check the plan, both views of every zone and detail
renders before shooting. Correct the design and repeat the review as needed.

Before placing an identifiable sign, posted form or other real-world fixture in the set,
use the location sheet's [real pictures and visual observations](prop-research.md).
Use the pictures to place the fixture and its mounting in the model, then check its
visible face, proportions and lettering in each painted panel.

Pin the reviewed site on the sheet. For every filmed zone, call
`location_manage {action:"match", board, locationId, zoneId}`. It returns the measured
front and reverse guides. Within the authorized image workflow align materials,
lighting and perspective. Save the matching views as `panels["<zone>-front"]` and
`panels["<zone>-back"]`. Run `match` again. For each view it returns the
guide, the panel's score, an overlay and a status: `aligned`, `misaligned` (under 0.25), `survey` (grey survey copy) or
`panel_missing`, with the next step in `next`. Results are cached by their inputs under
`storyboard/locations/<id>-<view>-<fingerprint>/`; the board is not written. Before a shot
image, `shot_image` checks the selected panel: on a `wholeSetVersion: 1` board whose model takes more than one input, a missing or grey survey/staging-guide panel for **any filmed zone** (opening, guide frame or different-zone end frame) refuses with `location_panel_missing`, and capacity overflow refuses with `location_panel_omitted` instead of dropping the place panel; older boards, one-picture models, Blender `look` renders (`location_panel_render`) and misaligned panels (`location_panel_misaligned`) warn without refusing.

The score is oriented edge recall beyond chance at 256 px: the share of the guide's edges that
a picture edge of a similar direction meets within 2 px, less the share a random place would
meet (0 is chance, 1 every guide edge met). It reads layout, not likeness or look; a busy
picture or a deliberate crop change lowers it, and a picture whose camera moved a little can still pass while most of
the room's edges meet, so inspect the overlay before acting on a number (loop 044 validity checks: the picture painted
from the guide ranked first, 0.09 to 0.10 above the next picture).

## Spatial planning before storyboard images

Once each scene has directed shots, use [sheet staging](sheet-staging.md) to bind the shared set, cast, props and the camera for every shot. Render the scene in cut order with `location_manage animatic`. Read its contact sheet and check each opening, move and landing before any shot image. Reuse the set for the following shots in the same place. Keep actor identity, world facing and gaze separate from screen
left/right: a camera change can legitimately reverse a screen direction.

Bind shots in a continuous sequence with the same `continuityGroup`. The location check
compares each shot's start to the previous group member's end, including position, body
direction, gaze target, held-object inventory and set object state. It also warns when
cameras cross an authored action axis without a `shot.lineCrossing` plan. Findings are
advisory; they do not introduce a review-score or approval gate. An incoming
`continuityBreak`, such as "The next morning", explains a deliberate discontinuity.
Use distinct groups for independent action sequences; keep one group across an intercut
when its world state is meant to continue. Existing unbound boards keep their behavior.

`bind` accepts `blocking` and optional `endStateId` in addition to the existing fields:

```json
{
  "action": "bind", "board": "/episode/storyboard/scenes.js", "shotId": "s0001",
  "manifest": "/channel/assets/locations/room/v1/location.json",
  "stateId": "day", "cameraId": "wide", "continuityGroup": "conversation",
  "blocking": {
    "axis": ["A", "B"],
    "actors": [
      {"id":"A", "height":1.7, "color":"#d0342c",
       "start":{"position":[-1,0,0], "rotationZDeg":90, "gazeTarget":"B"},
       "end":{"position":[-0.5,0,0], "rotationZDeg":90, "gazeTarget":"B"}},
      {"id":"B", "height":1.7, "color":"#346cbe",
       "start":{"position":[1,0,0], "rotationZDeg":-90, "gazeTarget":"A"}}
    ]
  }
}
```

Actor IDs match cast IDs and cannot collide with set object IDs. Positions are floor points
in metres, Z up. Zero body rotation faces -Y; +90 degrees faces +X. `gazeTarget` is an actor
or set-object ID; omission follows body facing. `holds` optionally lists held set-object IDs.
Author those props' physical positions in the location states; custody metadata does not
pose hands or attach props. Actors are rigid body proxies with independently aimed heads,
not a substitute for articulated acting. Keep off-camera actors in blocking so a close-up
does not delete scene state. An omitted `end` holds the complete start pose; an authored
end is complete, not a partial patch. Copy the closing pose into the next cut's start.
`endStateId` supplies the closing set state, for example an opened door; omitted holds
`stateId`. The start/end renders use their respective actors and set states.

To play one bound shot outside the board's film, call `location_manage` with `action:"previz"`, `board`, `shotId`, the billed
`seconds` and optional `fps` (24 by default). It reopens the same immutable set and renders
the bound camera path, actor root movement and head gaze into a clean silent H.264 clip,
start/middle/end PNGs and a local working `.blend`. Translation, body rotation and camera
position/target/lens interpolate linearly between endpoints; gaze-target switches and
visibility changes occur at the closing endpoint. Complex body action still needs the
articulated Blender bridge. The operation renders with Blender — it refuses a board whose saved renderer is three.js and a set built without
Blender (`location_blender_required`) — and does not select a new video model or spend on generation. Duration must contain whole
frames (at most 3000); ordinary video routes use whole seconds, while ASTRA matches its
`numFrames/frameRate`. Width and height must be even for H.264.

The operation writes both `visual.location` and `visual.video.previz` with a shared
`locationBinding` fingerprint; its first frame is the location source reference itself.
Camera, blocking or endpoint-state changes invalidate that binding. Refresh the staging sheet after changes before requesting generated images. The prompt assembler prioritizes
the location composition and maps coloured proxies to the cast appearance references.
Legacy independent previz stays available with `spatialWarnings`; compare its camera and
blocking or rebuild from the shared set. No adapter claims exact spatial compliance:
compare generated opening/closing frames and actual clip playback with these references.

## Author and build

Follow the [Blender handoff](whole-location-sets.md#blender-handoff). Call
`location_manage {action:"build", spec:"/absolute/spec.json", sourceBlend:"/absolute/site.blend", root:"/absolute/data/channel/assets/locations"}`.
Review the returned survey with `review_site`. Pin the returned path and hash
in the episode's background sheet. Keep fixed architecture in place across states.
Publish a higher revision for repairs. Use `upgrade_site` to migrate the episode.

For an additional angle sheet or an older asset, use the following command.

`{action:"sheet",manifest:".../location.json",stateId:"day"}` renders the set's angle sheet: every registered camera, eight compass angles (`orbit-n` … `orbit-nw`, named for the side the camera stands on, +Y being north) and a plan view (`top`), framed on the standing objects so a large ground plane does not push the cameras away. Without `output` it replaces `vN/angles/<stateId>/` with the PNGs and a `sheet.json` (manifest hash, camera of each frame, hashes); the storyboard's background card and the library detail page list those images. One state takes about 20–50 s locally. `cameras:{"view-1":{position,target,lensMm,width,height}}` adds an angle that later calls keep, and `null` removes one; the 3D viewer's "이 각도 내보내기" button downloads such a file from the angle being viewed. With `output` the call writes a one-off sheet into a new directory instead. Inspect these real images before committing to a set.

## Bind and render a shot

`{action:"bind",board:".../storyboard/scenes.js",shotId:"s0001",manifest:".../location.json",zoneId:"hall",stateId:"day",cameraId:"hall-front",mustShow:["door"]}` writes `shot.location`. `worldId` still controls the episode's world/style; location controls physical space. `visual.camera` remains the narrative camera direction; numerical location camera coordinates are not reconstructed from that prose.

`{action:"render",board:".../scenes.js",shotId:"s0001"}` writes clean start/end PNGs and `visual.location` evidence. Inspect the actual renders, then record the inspection with the `approve` action (`reviewer` and observed `notes`); this is an inspection record, not a spending approval. The record binds to manifest bytes, state, camera, required landmarks and visual.camera. Changing any input makes evidence stale. A stale image may still be displayed in old HTML, but cannot enter new generation. Refresh the board after every change.

`references` returns verified absolute image paths, scopes and hashes. The full-video/still spatial prompt assembler attaches the location image to `sourceImageArgs.referenced_image_paths`. Pass those arguments to the saved image model (`.social-flow/models.json`). Model input limits must be checked before a call; never silently omit location, character or style references. A reference image is not a depth-control input. No current adapter claims native depth/segmentation conditioning.

A generated video's grey motion previz and the location still share the same numerical camera and blocking when built with action `previz`. Inspect the start image against the set before spending on video. Inspect start/middle/end and disocclusion moments in the clip; a metadata record is not visual quality proof. Assembly findings are warnings recorded with the build. Direct Blender location renders are available when exact architecture is required.

## Shot frames for shot_image

The staged Blender endpoints supply the composition for shot images. Sheet panels supply appearance. For an opening key with `fromShot:true`, `shotCamera` frames the shot’s blocked subjects. Explicit camera keys carry a measured setup, lens and roll. The offline set guide can also render an unstaged view for planning.

`shotCamera` builds the camera:

- `visual.camera.backgroundView` (default `front`) selects the side of the space. Align
  the manifest's `cameras.front`, or its first camera when unnamed, with the front sheet
  image. Its horizontal camera-to-target axis defines the establishing direction; `back`
  reverses it. A top-down camera cannot define that axis (`background_camera_required`).
  The subject view, including POV/OTS, must face the selected background hemisphere;
  `background_view_conflict` reports an opposite direction before rendering. Correct the
  direction, subject view or blocking. Do not mirror a panel or silently turn an actor.
  Directional shots keep their chosen bearing instead of orbiting to avoid an obstruction.

- New shots use [the authored opening view](shot-view.md). Its subject, crop and mode drive the prompt and set camera together.
  A person subject sets the bearing and the attention; the rest of the shot's on-screen cast (`visual.character`)
  who are blocked stay in frame with them, since the cast lists everyone the shot shows (pov and ots keep their own
  rules below). A shown person standing much nearer the lens than the framing point would be cut by the frame edge,
  so the lens widens until every shown head (the proxy's) sits inside the frame, and says so; image models redraw a
  head the guide cuts as a whole one, elsewhere (loop 044 pilot). Before an image, `guide_cast_outside` names anyone the shot shows whom the guide camera still leaves
  out; fix the blocking or the view, or take them off the on-screen cast. An explicit mode fixes the horizontal bearing relative
  to the subject (front 0°, three-quarter ±45°, profile ±90°, rear 180°). A body insert/ecu
  uses the staged world point and crop span in `view.target`, not the default face height;
  an object uses its `subjectId`. Missing subjects, observers or detail targets report an
  input error. Explicit views keep their bearing when obstructed and warn so the author
  can fix the blocking, rather than silently rotating to a different shot. The rules below
  describe legacy boards without a view unless stated otherwise.
- Subject: the shot's cast where the shot's `shot.location` binding (same set and revision)
  blocks them; otherwise the required landmarks, or the standing set without its walls, and a
  warning that the prompt places the cast. Bind blocking first when places matter.
- Size: each size keeps the crop line `film-techniques.js` names — fs head to toe, mfs from
  mid-thigh, ms waist up, mcu mid-chest, cu the face and shoulder tops, choker forehead to chin,
  ecu the eyes — with a lens from 24 mm (els, ls) to 100 mm (ecu) on the 36 mm sensor; the
  distance fits that span into the vertical field of view, and a group's width into the
  horizontal one. Composition sizes borrow a distance: two mfs, three fs, ots mcu, back ms,
  reaction cu, cutaway ls, insert a close frame on the first `mustShow` object.
- Side: the bound camera's bearing for one person, or the front when none was bound
  (zero rotation faces -Y); square to two people's line on the
  side their faces turn to, or, when they face each other, the bound or first registered
  camera's side (180° rule); `back` stands behind.
- Angle: eye at the subject's eye height; shoulder (0.82h), hip (0.55h) and knee (0.28h) height presets; high 35° down; bird 58° oblique down; low 25° up (at least 0.3 m above the floor); worm 55° up from 0.15 m; ground 0.15 m; overhead straight down. `over` stands past the second listed person's shoulder onto the first; `pov` stands at the eyes of a blocked viewer whose gaze names the seen person or object. `visual.camera.rollDeg` (`-35` to `35`, magnitude `>= 0.5`; legacy `dutch` defaults to `+15°`) rolls both the Blender and Three.js guide cameras directly around the optical axis and widens distance/lens to keep rolled figures in frame.
- Clear view: when someone off the shot or a standing object hides a framed person's face or
  body, or an off-shot person nearer than the subject fills part of the frame, the camera
  swings round the subject in 20° steps up to 80°, the reference camera's side first, and says
  so; with no clear side it keeps the least blocked view and warns.
- Walls: a wall between the camera and the subject brings the camera in, at the same height,
  0.25 m short of the wall, and the lens widens to keep the framing.
- Aspect: the render has the output picture's aspect, at most 1280 px on the long side.

The prompt says what each image controls: Image 1 the camera, lens, horizon, framing and where every object and coloured figure stands, and nothing of its look — on the guide lane it also holds the crop and each person's place on screen, and a sentence measured from the set
camera says where each shown person is: side of the frame, head position in percent, body turn, share of the frame
height and depth order (`screenPlacement`). The loop 044 pilot found the Codex image tool follows words over a grey
guide, so the guide's layout is also given in words (the words put the people on their sides; the guide's camera
distance and foreground framing were often not kept, which the overlay shows); the sheet picture right after
it as Image 2, the place's materials, colours, light and fixed details but never its own camera
or framing; then the character panels for appearance. A model that packs late references into
one sheet (Codex) thus keeps the guide and the real place whole. When the saved model has no
room, the characters' back panels give way first (unless the crop shows a back), then the
sheet picture. If a shot sees past the designed perimeter, extend the set and review it again. On a `dutch`
shot the prompt drops the horizon from what Image 1 fixes and asks for the tilt, since the
render is level.
It adds the set inventory, invariants, state and which proxy colour is whom. Set names, state
labels, object labels and invariants in another script stay out of the prompt (a model could
letter them into the picture) with a warning. An end image of a `first_last` shot adds the
set's end pose from the authored numeric camera endpoint (`shot.location.camera.end`, or the
bound set camera's `end`) after the start image. A static camera keeps the opening transform.
A moving shot without a numeric endpoint reports a warning and omits the set end render
from the image inputs: the opening image supplies appearance, while `visual.camera.end`
and the move describe the closing view. It never treats a second opening-camera render as
the moving camera's landing. Endpoint transforms participate in the render cache fingerprint.
The render rides as
`role:"composition"`, `use:"image"`, so it never reaches a video call, and
`visual.locationFrame` records the set, state, camera, fingerprint and render hashes.
On legacy boards without a manifest the sheet picture leads as before, with a warning that its angle is not the
shot's (`location_set_recommended` when two or more shots use the place).

When a start image made from a set is recorded — a server run, or a host image adopted with
`shot_image` `action:"complete"` — it is compared with its guide by the score above, over the
whole frame. `visual.locationFrame.check` keeps the score, the hashes and an overlay
(`images/<request>.composition.png`: the picture dimmed, the guide's edges in yellow, each
guide figure outlined in its colour). Under 0.25 it warns `composition_off_guide`; it never refuses, and a missing ffmpeg reads
`composition_check_unavailable`. The score reads the room's layout, not people: check each person against their outline on the overlay. Open the
overlay before remaking a picture.

The image prompt also carries the shot's screen layout, facing, eyeline, composition
(headroom and look room), camera framing, POV/rear flags and move-specific opening guidance.
Still-camera pans and tilts ask for a source canvas containing both crop endpoints. End
images use `camera.end`, `frames.endState` and the rack focus's `to` subject; an explicit
closing view replaces the opening crop and viewpoint instructions. These are generation
instructions, not evidence that the image model followed them.

## Interactive review and camera changes

Refresh with `storyboard-html.js`. Each storyboard shot presents the background + character references → shot image → video workflow. Separate background and character groups sit below the main shot image. The shot's fresh set render (`location_manage render`, on a Blender build) is visible; an optional disclosure holds the end composition. Each linked character has one portrait, with details available on hover, keyboard activation or tap. Top/side review views stay in the background detail sheet. References are planned inputs, not proof of a provider call. Missing or stale captures show a render-needed message. The interactive GLB viewer lives in the background detail sheet, with orbit, shot camera, top view, wall visibility, object lookup, camera-path scrub, reference images, and free movement. Click the view and press WASD to move from the current camera height. Q and E descend and ascend. Drag or use the arrow keys to look around. Shift speeds up movement, Esc stops and R restores the selected camera. Movement passes through walls and leaves the shot unchanged.

[Blender inspection camera](walk_camera.py) sets the Layout viewport to SF Walk. Use Walk Navigation to explore without moving the render camera or changing timeline cuts. Keep published location revisions immutable.

Review pages carry each set's GLB bytes (`LOCATION_GLB` in `location-review-data.js` and in each library detail page), so the viewer also opens from a file URL. All runtime assets are bundled; no CDN is required.
Exploration and wall hiding never write the set or the shot. `Export camera proposal` downloads a versioned JSON patch; apply with `{action:"camera",board:".../scenes.js",patch:"/downloaded/proposal.json"}`. It refuses a stale base fingerprint. Render, inspect, record the inspection and refresh afterward. This is an explicit proposal workflow, not a pretend save button on a read-only page. The shared local review shell is preserved.

## After a small edit to an approved board

Ask once before repairing anything:
`production_workflow {episode,action:"status",shotIds:["s0008","s0010"]}`. Add
`authoringStage:"storyboard"` for the full handoff. `readiness.rows` lists every blocker,
review, advice and open question in repair order. `next` names the action and `after` the
repair to finish first. The report writes nothing, and each real call checks again.

| Row | What it asks for |
|---|---|
| `sequence_unknown_time` | A duration for the named shot. A request for a shot in another sequence goes ahead without it. The full handoff waits. |
| `blender_previz_required` | Still sheets for that shot or scene. An edit stales the shots that see it: their own keyed change, camera or focus mark, the shared people and landmarks, and whatever an earlier shot leaves behind. Unaffected scene sheets inside a board reel still count. An inserted shot changes the sheet of its own scene. Its neighbours reuse their verified stills, so their sheets come back without a Blender run. |
| `asset_coverage_required` with `field:"visual.assetReview.basis"` | A look at the props, outfits and background. Then save the basis from the row with `shotPatches`. |
| `staged_picture_required` | The adopted file, or a new picture from the current guide. The row says what the old picture lost. |
| wording rows such as `scene_camera_conflict` | New words in the quoted clause. The compiler reads the joined board fields before any draft exists. |
| `cut_review_required`, `cycle_review_required` | An independent read. `review_shot` covers one changed shot with both joins. An insert together with another edit needs the storyboard handoff. |

Older previews signed the whole room. When a place edit does not reach such a shot, the same
guarded write moves its preview, reel row and picture pins to the shot's own signature and
reports `staging_kept`. The old signature stays in `stagingPreview.carriedFrom`. A changed
report, layout, guide or finished file leaves the evidence stale. Render it again. Matching
pictures alone prove nothing, and a read or a status call never moves a signature.

## Checks and compatibility

`check` returns location findings; with `ready:true` a missing or stale render review is a warning (`not_reviewed`), not a stop. Full check-scenes invokes the same check. Existing boards with no location binding keep their behavior. Storyboard apply validates bound manifests before writing. All location artifacts belong under ignored `data/`. Installations ship server/dist and the compiled viewer.

A runnable authored set is [location-example.js](location-example.js): `node location-example.js /absolute/data/location-review`. This writes a spec and a test board, not a publishable episode. Use `receipt` after an actual generation with provider, callId, referencePaths and output to bind the output bytes to the sent references. The viewer shows the recorded result beside the references. State changes export a `location-state` proposal and use the same `camera` apply action.

After inspecting actual generated pixels, call `review` with verdict pass/warning/fail, reviewer and observed notes. Receipt and review bind output bytes; a changed output fails validation. The viewer displays the verdict without inventing a pass; a missing review reads as `not_reviewed`. End-frame generation requires the real generated opening image in visual.bg: `endFrameReady` stays false until that file is the receipted output, then endFrameImageArgs contains opening image followed by the location endpoint render. The pixel review travels with it as pass, warning, fail or `not_reviewed`.

The general still assembler also carries location inputs: run `assemble-bg-prompt.js --json` and forward its image arguments. Bound locations reject text-only output so references cannot disappear silently. Production pre-call checks revalidate bindings and generated outputs.


## Spatial evidence and background details

`render` also writes start/end top and side views plus a hash-bound `spatial.json`.
`references` returns `spatial`, `spatialPaths` (absolute paths for all six views), and
`spatialAsset`. Read the report and inspect the images together when reasoning about
blocking. Generation still receives only its shot endpoint image; auxiliary views are
LLM review evidence, not extra image-model inputs. Existing endpoint-only renders remain
usable; render again to add spatial evidence. A subsequent previz preserves matching evidence.

The report names its metre/Z-up coordinate system, source provenance, endpoint state,
camera, world positions, actor origin distances, gaze ray blockers, and five camera
sample points per actor. Screen coordinates have a bottom-left origin. These are
intersections with authored proxy meshes, not real-world measurements or a visible-area
percentage. Transparent materials are treated as opaque. Gaze tests target centres and
exclude source/target geometry; they do not establish human perception or field of view.
Changed inputs invalidate the report with the reference images. Never infer a clear view
from missing evidence, or call a proposed camera view the saved shot.

The offline viewer includes actors, body facing, target-oriented heads and optional gaze
arrows, endpoint selection and camera/actor path scrubbing. Exploration does not edit the
shot. On the storyboard each background sheet is a card like the cast card: the reference
image and the angle sheet on a stage with a strip, the facts and linked shots beside them,
and "3D 공간 돌려보기", which moves the page's one 3D viewer into that card (one WebGL
context per page). The card links its library detail page. Refresh the channel with `review-library.js` after refreshing
boards: background catalogue cards open individual detail pages with the same viewer,
endpoint/top/side images, and downloadable spatial evidence. A sheet whose `manifest`
points at a built set opens that whole set (its GLB) first (first state, registered cameras,
walk mode, no shot controls) even before any shot binds it; shot-bound views follow in the
same selector. A sheet with neither keeps its text/image detail and says how to connect a
set. No paid generation is involved.
