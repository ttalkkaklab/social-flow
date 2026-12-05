# Asset sheets before shot design

Follow [production order](../../_shared/production-workflow.md). Complete project setup,
then character text/images before text storyboard authoring. Derive props from that text
and complete their text/images, then backgrounds, before composing the image storyboard.
Inspect and reuse existing sheets. Missing media or spending authorization is reported, never
silently bypassed. Required real-object evidence must be ready before drawing the affected asset.

- **Characters:** follow [character identity](../../channel/references/character-identity.md).
  Read/create `assets/characters/<id>/identity.md`, export the shared character sheet, and
  bind the selected identities through `cast.json` and `SB_DOC.characters`. Include identity,
  appearance, wardrobe, behavior and speech/voice choices, marking unresolved fields honestly.
  New visual sheets use headless front/back mannequin panels and one face close-up;
  follow the linked character-panel contract for generation and legacy reuse.
- **Props:** look the real thing up first ([prop research](prop-research.md), user directive
  2026-11-21). A will, a certificate, a banknote, a uniform or any object a viewer knows from
  life is searched, its real pictures are saved and viewed, and the prop's description and
  own picture are made from them; a prop with nothing real to look up records
  `research: "none"`. Never write "keep writing unreadable" in place of finding out what the
  page says. Then use [prop continuity](prop-continuity.md). Write canonical `SB_DOC.props` in
  `scenes.js`: stable id, name, `research`, concrete appearance/material/scale, references and tracking.
  For handled/transferred props, establish `propContinuity` initial ownership, custody,
  location and condition before adding shot events. Link appearances with `visual.props`.
  Do not create a second editable prop-sheet file.
- **Backgrounds/locations:** first search and inspect real photos for visible signs,
  posted documents and other locally recognizable fixtures. Save `researchRequired: true`
  and `research: {query, sources: [{url, image}], observed}` on the location. Use its ID
  for the panel plans and compare each visible fixture with the saved photos in both views.
  Write canonical `SB_DOC.locations` in `scenes.js`, including
  one-off backgrounds and abstract stages. Each entry has `id`, `name`, `description`,
  `layout` (entrances, landmarks, actor/object positions and movement space), `lighting`
  (time/weather/light), `invariants` (what stays consistent), `panels: {front, back}`
  (image paths relative to the storyboard), and optional legacy `imageUrl`, `sheetPath`,
  `manifest`. Generate **both front and back camera views by default**, as separate images,
  with the saved image model and existing spending authorization. Plan and quote both calls.
  Define front as the establishing camera looking into the space; back looks across that same
  space from the opposite side, 180 degrees around it. Describe both camera positions, look
  targets and visible landmarks in `layout` before generating. Make the front first, then
  use it as a reference for the back with the opposite viewpoint explicitly described:
  preserve architecture, object world positions, materials, time and light; reveal the
  opposite side, never mirror the front image. Follow [image routing](../../_shared/image-routing.md)
  for the saved model's reference support; never switch models silently. Inspect both images
  and save their paths in `panels.front` and `panels.back`. `imageUrl` may alias the front for
  older readers. Explicit text-only requests record the two planned views without generating.
  Reuse existing panels; report a missing direction and generate it within authorization.
  Missing media is reported with the background sheet. Use `visual.locationId` to reference
  this planning sheet. For each shot, choose `shot_icons.backgroundView:"front"|"back"`
  from its opening camera position relative to this layout. It saves
  `visual.camera.backgroundView`; omission keeps the earlier choice, initially `front`.
  A reverse shot uses `back` when it looks toward the opposite side of this space;
  a character turning around, a high/low angle or camera movement alone does not change it.
  `shot_image` selects that panel, never both opposing views. Legacy `imageUrl` is reused
  with a missing-view warning only for legacy front-only sheets. A missing back panel or a
  missing selected panel on a directional sheet refuses generation without a built set. It does not replace the production `visual.location` binding.
  For built sets, also follow [location assets](location-assets.md); link the real manifest
  and its shared views. For a built set, align `cameras.front` (or the first manifest camera
  when unnamed) with the sheet's establishing front view. Its horizontal position-to-target
  axis defines front; back is the opposite direction. `shot_image` uses `backgroundView`
  (default front) when rendering the opening camera. An authored subject view or POV/OTS
  on the opposite side reports `background_view_conflict`; correct the view, background
  direction or blocking rather than rotating the actor or substituting a picture silently.
  A place one shot uses needs no 3D set; a place two or more picture shots share gets one before
  its shot images, and its panels are then painted from the set's guides with `location_manage`
  `match` instead of being drawn free ([location assets](location-assets.md#sets-for-shared-places-and-their-sheet-panels)).
- **Channel-shared backgrounds:** a place every episode returns to (a series set on one
  island, one house) may be written once at `assets/locations/<id>/background.json` — the
  same fields as an `SB_DOC.locations` entry, its paths relative to that folder, the folder
  name as its `id`. Pass this folder as `image_plan.directory` for its panels, with the
  reference pictures relative to the folder. The channel library lists these before episode sheets. An episode that
  uses the place still copies the entry into its own `SB_DOC.locations`, pointing `panels`
  at the shared files, so its board stays self-contained.

If a category has no subjects, set `SB_DOC.assetSheetNotes.characters`, `.props` or
`.locations` to an explicit not-applicable reason. Do not manufacture a character for a
wordless object scene or a physical location for an abstract graph. Missing sheets and
not-applicable categories must remain distinguishable. Explicit text-only drafts record
the same information in their requested text format without inventing production fields.

Review the inventory against the selected scenario, then add shot links as cuts are written.
Return the character sheet paths and the canonical prop/location sheet source with the board.
Refresh and check the shared HTML using [storyboard design](storyboard-design.md); its prop
and background/location sections must show the actual data, unresolved media and shot links.
