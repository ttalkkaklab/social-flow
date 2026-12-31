# Asset sheets before the shot images

Follow [production order](../../_shared/production-workflow.md). Complete project setup,
then character text/images before text storyboard authoring. Derive props and backgrounds from
that text, research and register them, and build their Blender models for the preview film.
Make their photoreal images (including real place panels for every filmed zone) and the outfit images after the owner accepts the staged board and contact sheets and before
the shot images.
Inspect and reuse existing sheets. Missing media or spending authorization is reported, never
silently bypassed. Required real-object evidence must be ready before drawing the affected asset.

- **Characters:** follow [character identity](../../channel/references/character-identity.md).
  Read/create `assets/characters/<id>/identity.md`, export the shared character sheet, and
  bind the selected identities through `cast.json` and `SB_DOC.characters`. Include identity,
  appearance, wardrobe, behavior and speech/voice choices, marking unresolved fields honestly.
  New visual sheets use headless front, side and back mannequin panels and one face close-up;
  follow the linked character-panel contract for generation and legacy reuse.
- **Props and changes of clothes** follow [prop research](prop-research.md). Search and
  inspect three or more real pictures per sheet before registration. When all search tools
  are unavailable check the saved episode choice and ask once if needed. Never write
  "keep writing unreadable" in place of finding out what the
  page says. Then use [prop continuity](prop-continuity.md). Write canonical `SB_DOC.props` in
  `scenes.js`: stable id, name, `research`, concrete appearance/material/scale, references and tracking.
  For handled/transferred props, establish `propContinuity` initial ownership, custody,
  location and condition before adding shot events. Link appearances with `visual.props`.
  Do not create a second editable prop-sheet file.
- **Backgrounds and locations** follow the same search and consent rule. Include fixed signs
  and locally recognizable fixtures. Save `research: {query, sources: [{url, image, observed}], observed}`
  for every set. Use its ID
  for the panel plans and compare each visible fixture with the saved photos in both views.
  Resolve one [whole Blender location](whole-location-sets.md) per physical site,
  including a site used by one shot. Record the shared site once in `SB_DOC.locations`
  with its `id`, `name`, `description`, `layout`, `lighting`, `invariants`, research,
  `siteKey`, board-relative `manifest` and `manifestSha256`. Include the entrances,
  landmarks, movement space, camera marks and time of day. Keep rooms inside the site.
  A planning sheet's `visual.locationId` links the site. Bind the shot separately to
  the same revision with `zoneId`. Text-only drafts plan the views and defer generation.
- **Direction panels** come from the reviewed set. For each filmed zone, run
  [match](location-assets.md#sets-for-shared-places-and-their-sheet-panels). Inspect the
  establishing view and its reverse from the same world. Under existing authorization,
  plan and quote both views and follow [image routing](../../_shared/image-routing.md).
  Match each guide's exact perspective and reveal the opposite wall on the reverse.
  Check both against research and save board-relative paths such as `panels["hall-front"]`
  and `panels["hall-back"]`. Reuse verified panels. Report missing views.
  Choose `shot_icons.backgroundView:"front"|"back"` from the zone's opening camera.
  It saves `visual.camera.backgroundView` and defaults to front. Turning an actor or
  changing camera height alone keeps this direction. Correct any
  `background_view_conflict` in the camera, direction or blocking.
- **Channel sharing** reuses the same revision and panel files across episodes.
  Keep older `background.json`, `imageUrl` and `panels.front` or `panels.back` sheets
  readable for legacy boards. For an abstract stage record the appropriate sheet
  or the explicit reason below.

If a category has no subjects, set `SB_DOC.assetSheetNotes.characters`, `.props` or
`.locations` to an explicit not-applicable reason. Do not manufacture a character for a
wordless object scene or a physical location for an abstract graph. Missing sheets and
not-applicable categories must remain distinguishable. Explicit text-only drafts record
the same information in their requested text format without inventing production fields.

Review the inventory against the selected scenario, then add shot links as cuts are written.
Return the character sheet paths and the canonical prop/location sheet source with the board.
Refresh and check the shared HTML using [storyboard design](storyboard-design.md); its prop
and background/location sections must show the actual data, unresolved media and shot links.
