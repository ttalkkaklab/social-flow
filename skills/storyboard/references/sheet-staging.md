# Direct a Blender animatic from the storyboard

Use the bundled `location_manage` tool. The storyboard animatic is a local, silent
camera and blocking study: opening, middle and closing stills for every shot (`clips:"none"`),
plus an optional previz video (`clips:"all"` / `"moves"`) only when the owner explicitly asks
for one. Render the stills as soon as the scene has directed shots and before any shot image.
Keep the approved sheet panels for identity and appearance. For I2V the camera move
stays local. Send the composition PNG (Image 1) and real place panel (Image 2) to the image model. Start video from the
reviewed production image.

## Contents

- [Portrait edges](#portrait-edges)
- [Build the sheets](#build-the-sheets)
- [Choose the shot before writing coordinates](#choose-the-shot-before-writing-coordinates)
- [Bind and play](#bind-and-play)
- [Diagnostics and single-pass film review](#diagnostics-and-single-pass-film-review)

## Portrait edges

For numeric cameras and `fromShot`, Blender measures the evaluated meshes at
every frame. The opening cast keeps five percent clearance on each side. Full
shots also keep top and bottom clearance. Close-ups and inserts keep their
authored crop. An over-the-shoulder view protects the subject and leaves the
observer free to cross the edge.

When a person must exit or a shoulder must cross an edge, put the reason in
that actor's `staging.actors[].sideCropReason`. Inspect the other people as usual.
To stage asymmetric negative space or short-sided edge pressure without crossing the edge,
shift `staging.camera` `target` off the actor's centre (or author `shot.framing`); add
`sideCropReason` only when the actor's outline intentionally crosses the five percent side margin.
Read `contact.portraitFit` for the protected actors, limiting frame and shared
lens scale. If the correction needs a lens below 10 mm or more than 33 percent
widening by focal length, recenter, move back or restage and render again.

A shot-video board (`STORY.shotVideoVersion`) has no parts: each scene gets one contact sheet.

## Build the sheets

Read the character's body description and panels or the prop's current appearance,
condition and observed real dimensions. Use the same ID as the cast or prop ledger.
Call `sheet_assets` with the channel's **assets** directory to see existing versions.
Use `sheet_asset` there for a recurring visible character or a prop whose size, grip
or silhouette affects the staging. The first example builds a 19-bone character
with two wrists; the second builds a box whose base is at its origin. Metres, Z up,
front toward −Y. Anatomical left is +X. Match body width across outfits. Keep the
voice and reference images on the existing sheet. Characters stay plain mannequins.
Build props at the highest quality you can make from the researched photographs, with
their real parts, colours, materials and wear, and pass the model as `source`. Then run
`{"action":"look","manifest":"<asset.json>"}` and compare the front, side, back and
three-quarter renders with the photographs. Correct the model under a new version.

```json
{"action":"sheet_asset","assetRoot":"/show/assets","asset":{"kind":"character","id":"mara","version":1,"height":1.70,"widthScale":1,"color":"#cb7342"}}
```

```json
{"action":"sheet_asset","assetRoot":"/show/assets","asset":{"kind":"prop","id":"case","version":1,"size":[0.19,0.14,0.12],"grip":[0,0,0.06],"color":"#ebc539"}}
```

For a rigid compound prop, supply `asset.parts`. Each named part has a
`shape` (box, cylinder or sphere), `size`, `center` and optional local
`rotationDeg` and `color`. For example a box lid measuring 19 × 14 × 2 cm,
centred 11 cm above the base, is
`{"name":"lid","shape":"box","size":[0.19,0.14,0.02],"center":[0,0,0.11]}`.
The tool returns the measured bounds of the saved geometry.

For a distinctive outline, finish the model in Blender or build/import it with
the [Blender bridge](blender-previz.md). Pass `source:{blend:"/path/model.blend",object:"Root"}`
to either recipe. Put the root at the origin with identity transform; model its
geometry at the declared dimensions. Pack external files. Below a character root,
put one armature with a head bone and two wrist bones immediately below each
forearm. Map custom names with `bones:{head:"Head",left:"LeftHand",right:"RightHand"}`.
For a static prop, set the origin and grip in the same axes. The [Blender sheet renderer](sheet_staging.py) packages
that hierarchy into the sheet under `characters/<id>/previs/vN` or
`props/<id>/previs/vN`. Repeating the recipe reuses it. Pass `"autoVersion":true` on `sheet_asset` when concurrent episodes share an `assetRoot`: it reuses an existing version with the same recipe or allocates the next free version under a lock. Otherwise give changed geometry a
new version and select it explicitly when rebinding a shot.

## Choose the shot before writing coordinates

1. Read the scene actions, cast IDs, prop ledger and the preceding shot's closing
   state. Resolve the [reviewed site](whole-location-sets.md) and choose its working
   zone. Read the zone's camera coordinates and object positions. Keep the world origin
   for each room. For a through move include the ordered route and a key in each zone.
   Identify what the audience should see first, which action changes their
   attention, and what they must see at the cut. Put the first decision in the
   board's opening view and the other two in `staging.cue` and `staging.landing`.
2. Use an opening key `{"at":0,"fromShot":true}` to frame the blocked subjects with the shot’s size, angle and viewpoint. On 16:9 single-subject openings, `fromShot:true` also aims the camera to honor `shot.composition` (`position`, `eyeHeight`, `headroom`) within the shot's `angle` limits. A measured key specifies explicit `position`, `target` and lens — use one on 9:16 portrait or multi-actor shots that need intentional edge placement or short-siding (and record `staging.actors[].sideCropReason` if an actor crosses a frame edge). Its opening must keep the directed subject in the crop and respect the indicated viewing side. For a held sheet prop, use its staged wrist mark or an explicit world-space detail target. Supply `rollDeg` for a Dutch angle. Check the opening crop, background side and eyelines in playback. Stage the camera the board states: a hold keeps one key, a
   micro move takes only its opening key (a dolly lands at its `scale`; a
   side-tracking or handheld breath gets a small fixed drift), a full move takes its landing. For a
   pan, keep the camera position and change its target. For a dolly, move the
   camera; keep the lens fixed when a change of perspective is the point. For an
   arc, place the intermediate camera around the subject so the viewing side changes visibly before the landing. Use
   `cameraInterpolation:"smooth"` for a continuous eased move. Duplicate a
   transform at a later fraction to wait for the cue. Compare the actor axis with
   the previous camera. Stage the visible crossing when the camera changes sides.
3. Put each actor's feet in `blocking`, using the height on the sheet. Keep
   off-camera actors so their position survives a reverse angle. Name the gaze
   target separately from body yaw. Use `staging.actors[].via` for an intermediate
   floor mark. Use `staging.actors[].boneKeys` (`[{bone, keys:[{at, rotationDeg, location}]}]`)
   to interpolate continuous sitting, kneeling, spine/head bows or ear/tail motion
   on the active rig without registering extra pose sheets; `rotationDeg` and `location`
   are figure-axis deltas (`+Z` up, `-Y` forward, `+X` left) relative to the bone's rest pose, and active 2-bone wrist IK
   chains cannot be keyed directly. Give wrist targets only to the hands the action directs; coordinates
   are absolute world positions, including when the body moves.
4. Give each prop one physical path. A world key places its origin. A hand key
   puts its grip on the named wrist; optional `rotationDeg` is in that wrist's axes,
   and optional `grip:[x,y,z]` overrides the prop's default grip offset for that
   specific actor and hand (for example when two characters have different hand sizes
   or hold opposite sides of a box). A world-to-world path interpolates. Custody changes at the first frame on or
   after the incoming key. For a handover sharing one grip point, place both wrists together at the
   same fraction; when the incoming hand uses a distinct `grip` point on the opposite side,
   position both wrists so the prop's world transform stays continuous (`gapMetres` and
   `rotationGapDeg` near zero), change the prop's hand there, then separate. Copy the
   receiving hand, active grip and closing prop state to the next shot. Keep `visual.props` and
   the story ledger consistent. A ledger entry alone does not animate a grip.

## Bind and play

This example assumes two registered character sheets (`mara` and `eli`), a
registered `case` and an existing set with state `day` and camera `hall-front` in zone `hall`. The
camera passes to the side; both hands meet in front of the actors. Replace the room
marks with measurements from the actual location. A single camera key at 0 holds;
multiple camera keys span 0 to 1. Give each `cameraAnchor:"via"` guide its own
interior key in storyboard order. If the move has extra marks, put the one-based
`guideFrame` number on each guide's key. The start, via and end guide image
requests use the corresponding rendered PNG. On a guide row, `visibleSubjects` lists the actor, prop or landmark IDs that must be visible at that instant. An empty list describes an intentionally empty composition. For hand actions, `visibleHands` takes the actor ID and side for each required wrist. For body or facial details, `visibleRegions` takes an actor ID, the pictured region and an optional `center` flag. When the camera changes scale, use `framing` to set the subject ID, shot size and optional screen position at the guide. Older guides resolve subjects from the picture, the staged handover at that instant, the camera route's target or the opening composition. Check the specified detail, exits and reveals at their marked instant. When requested, the review page plays each part from zero using the MP4 for its exact shot list. Preview fractions describe the shot's progression;
the authored board keeps its scene or part length and its action-based cut cues.

```json
{
  "action":"bind","board":"/show/episodes/exchange/storyboard/scenes.js","shotId":"s0001",
  "manifest":"/show/assets/locations/office/v1/location.json","zoneId":"hall","stateId":"day","cameraId":"hall-front",
  "continuityGroup":"desk-exchange","assetRoot":"/show/assets",
  "blocking":{"axis":["mara","eli"],"actors":[
    {"id":"mara","height":1.70,"color":"#cb7342","start":{"position":[-0.43,0,0],"rotationZDeg":90,"gazeTarget":"eli"}},
    {"id":"eli","height":1.70,"color":"#4283cb","start":{"position":[0.43,0,0],"rotationZDeg":-90,"gazeTarget":"mara"}}
  ]},
  "staging":{
    "cue":"Mara lifts the case into view.","landing":"Eli draws it back in his left hand.","weight":2,
    "cameraInterpolation":"smooth","camera":[
      {"at":0,"position":[-1.1,-3.4,1.5],"target":[0,0,1.1],"lensMm":35},
      {"at":0.5,"position":[-0.6,-3,1.55],"target":[0,-0.1,1.1],"lensMm":35},
      {"at":1,"position":[0,-2.7,1.45],"target":[0,-0.1,1.13],"lensMm":35}
    ],
    "actors":[
      {"id":"mara","version":1,"hands":[{"side":"right","keys":[
        {"at":0,"position":[-0.32,-0.22,1]},{"at":0.5,"position":[0,-0.21,1.13]},{"at":1,"position":[-0.32,-0.24,1.03]}]}]},
      {"id":"eli","version":1,"hands":[{"side":"left","keys":[
        {"at":0,"position":[0.4,-0.2,0.92]},{"at":0.5,"position":[0,-0.21,1.13]},{"at":1,"position":[0.30,-0.24,1.16]}]}]}
    ],
    "props":[{"id":"case","version":1,"keys":[
      {"at":0,"space":"hand","actor":"mara","side":"right"},
      {"at":0.5,"space":"hand","actor":"eli","side":"left"}]}]
  }
}
```

For a prop that appears and disappears during one shot, add a separate `visibility`
track to its staging entry, for example `"visibility":[{"at":0,"visible":false},
{"at":0.5,"visible":true},{"at":0.8,"visible":false}]`. Keys begin at 0 and
increase. Visibility changes at the first preview frame at or after each mark;
it does not interpolate. Omit the track to retain the prop's original visibility.
Showing the prop restores each object's original visibility, so a mesh hidden in
the source asset stays hidden.
The prop's position, handover and collision checks still apply while it is hidden.
Each guide must name the subjects visible at its own mark. A hidden prop cannot
satisfy a guide that requires it, and its visibility must also match across cuts.

Bind the other shots. Run `{"action":"animatic","board":"/show/episodes/exchange/storyboard/scenes.js","sceneNo":1,"fps":24}`.
Omit `sceneNo` for the staged board. Shot weights divide the scene or part's
available preview frames (with no saved duration, the preview uses existing card durations or two seconds per untimed card); the export lists their actual ranges. For a single group
with no saved duration, pass `seconds` as its preview length. The renderer leaves
episode video settings and dialogue alone.

The result's `sheets` holds one contact sheet per scene or part: a row per shot in cut
order with its opening, middle and closing frame. Omit `clips` or set it to `"none"` for all
normal staging — stills and contact sheets satisfy every shot-image prerequisite.
A shot whose set, camera keys, blocking,
sheet versions, staged subjects and preview frames are unchanged keeps its frames
(`reused` on its row), so rewording a card restages it without Blender.

Only when the owner explicitly requests previz video, render movies. On a shot-video v2 board,
dispatch separate sessions concurrently per shot (default 2, max 4 Blender workers) with
`shotId`, `clips:"all"` and `skipHtml:true` (omit `subtitleLanguage` on per-shot workers so they stay clean and independent of localization). Each shot preserves its verified staging stills
(so approved shot images stay valid) and merges safely via `replaceBoardFile`. When two or more
shots are requested as one joined/subtitled film, write the
[review translations](review-localization.md#subtitles-on-preview-videos) first and run one
final `animatic` with `clips:"all"` and explicit `subtitleLanguage` in the owner's language (omitting `shotId`, reusing cached shot MP4s with zero
Blender re-renders). The result holds the silent reel and `captioned`, a copy with the shot
number, speaker and line in a band under the picture. Missing translations keep the clean reel
without publishing an incomplete subtitled copy and report `captionWarning` + `captionUntranslated`.
Read `captioned.tight` before showing it. Keep every MP4 local.
Follow [the edit rounds](../../_shared/production-workflow.md#edit-from-the-staged-board).

Open the returned `reviewPage`. Each scene or part shows its contact sheet beside
the video. Requested movies appear as individual moves or a reel.
Each tile shows its own pending state until
the corresponding media exists. If an existing review page cannot be refreshed, the tool
returns the sheets and its HTML export warning.

Read the sheet through the exchange and the cut, and compare the motion samples. Inspect the opening, landing and
intermediate mark where the prop should first be visible. For each shot the
`animatic.json` beside the sheets includes the observed camera position, rotation and focal length at sampled frames, endpoint PNGs and any clip (relative to the board), the transfer
`gapMetres`, screen coordinates with bottom-left origin, centre-ray `blockedBy`
and the wrist-to-target error in metres at sampled frames. Blender checks several points on the directed opening subject. If the foreground hides the whole crop, change the camera or the blocking and render again. A centre behind a hand
may still leave most of a prop visible; inspect its silhouette in the image.
Move actors closer if the hands cannot reach. Change the camera side, height or
waypoint if the foreground hides the exchange. Rebind, render and compare. Use
`check` with the continuity group for jumps between cuts. The regular `shot_image`
request uses the current staged opening as its composition reference and retains
the usual character, prop and location appearance references.

## Diagnostics and single-pass film review

Read the shot ID and stage in a `blender_camera_direction` refusal. Resolve the
listed findings together. A refusal leaves the board unchanged.

- At `bind`, check the reference pose, opening, move, via keys and guide subjects.
  A `bindCamera=` array passes the camera checks available at bind. Blender still
  needs to measure the actual poses, sightlines and framing.
- At `animatic`, `guide=2` means the second guide and `guide frame 144` means
  frame 144 of this shot. Check the measured bounds, blockers and limiting
  portrait frame. A `scale_conflict` identifies the two limits that prevent a
  single lens adjustment at the current aim.
- A `suggestedCamera=` array passes the opening and move checks, the guide
  measurements and the applicable full-path checks without further widening.
  Compare the proposed composition with the intended shot. If it fits, replace
  only `staging.camera` in the bind request, rebind and run `animatic` with
  `clips:"none"`. On a shot-video v2 board, use `shotId` for the retry, then
  assemble the board and review the cut. Neither suggestion changes the camera
  automatically or replaces visual review.

Blender first tries a common lens multiplier at the original aim. It can then
shift the aim at each key by ±2.5%, ±8% or ±16% horizontally, or ±8% or ±16%
vertically, measured in frame widths at the target. It keeps stations and timing
fixed and tests at most two alternate aims against the full portrait meshes.
If there is no verified suggestion, inspect the listed marks and sightlines.
Restage a blocked subject or correct incompatible guide requirements. For a
derived micro move, check the opening and the resulting landing together.
Keep every required subject and crop. A limited search can miss a viable setup.

Each shot row in the `animatic` reply and `animatic.json` carries `contact.summary`:
`maxWristErrorMetres`, `wristMeasurementCount`, `maxContactGapMetres`, `contactCount`
and `blockedSubjects` (`{subject, blockedBy, count, firstFrame, lastFrame}`). These
sampled diagnostics are advisory observations, not zero-threshold execution gates; a
zero value with a zero count indicates no wrist or handover measurement was taken.

Keep the three review responsibilities distinct:

- **Step 3 Blender masters** check set and prop dimensions, functional fixtures,
  materials and `location_manage look` comparisons against photographs.
- **Step 4–5 Workbench animatic** checks shot framing, camera path, 180° axis,
  eyelines, reachability, prop custody continuity, functional door/clearance interaction,
  action timing and owner-language subtitles (`captioned.language`, `captioned.untranslated`,
  `captioned.tight`). Minor mannequin surface tangency, grey Workbench shading and
  static background appliances that play no part in the action are proxy limitations.
- **Step 6 photoreal references** check character identity, outfit accuracy and
  photographic surface detail.

When an independent or adversarial preview-film review is requested, run one pass on
the completed subtitled film, inspect the local MP4 (`host_review` with `mode:"video"`),
contact sheets, `animatic.json` and `staging.json` without invoking GPU Blender in a
restricted sandbox, and report categorized findings to the owner for their Step 5 decision.
