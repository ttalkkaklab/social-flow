# Whole locations for reusable filming sets

One physical site has one stable channel ID and one metric Blender world per immutable revision. A dining table is a fixture in a hall. A kitchen is a zone of that restaurant. Neither is an independent set. A new scene, another episode, darkness or a reverse angle never by itself creates another site.

## Design

1. Resolve the physical site in the channel catalogue before planning a shot. Reuse the channel's assets/locations/<id>/vN/location.json. Reserve the site identity and aliases across the channel, reject aliases that would split it into new IDs, and pin each board to an exact revision. Keep scene place separate from the shot's zone, target object, state and camera. Distinct real venues can share a business name. Preserve the current rule of one place per scene.
2. Introduce a versioned complete-site specification with a site kind and stable physical key, bounded interior and exterior zones, named object membership and roles, walkable connections, per-zone camera viewpoints and an open traversal state. Require explicit site-wide coverage independent of the scripted shots. A restaurant must include an approach, facade, entry, dining room, cooking, washing, storage, restroom, parking and surrounding context. Model actual absences with a documented alternative (e.g. street parking). Generic profiles use a site-specific inventory. Distinguish measured, referenced and inferred design. Require one common world from any angle. Scope nearby street context to a declared perimeter.
3. Add a Blender build path for a detailed, self-contained authored master, plus a lightweight working preview from the same geometry. Keep existing staging, state switches, actor placement and GLB export. Check real geometry, openings, obstructions, support, and camera placement, render evidence of each zone and reverse angles, and inspect these separately from Workbench shot staging. Review scale, clearance, furnishings, sight lines, occlusion and the depth of the frame against documentary references. Reject uncovered spaces and stale files. Never equate a number of meshes or successful render with realism.
4. Enforce whole-site bindings for all newly authored physical sets including one-shot places, at binding, staging and before requesting or recording images. Read legacy sets and finished episodes without auto-upgrading or moving assets. Upgrade explicitly to a new revision. Keep abstract boards compatible. Consolidate the channel gallery by site, with area navigation and episode usage. Keep existing immutable hashes and checks.
5. Exercise an isolated fixture with the installed Blender executable. Test a split kitchen/table, a closed opening disguised as a door, missing zone, unbound shot, stale geometry, reverse views, a repeated site in another episode and legacy compatibility. No active production assets are test fixtures.

## Changes after the independent Opus 5.6 review

* The channel key describes a specific branch or fictional address. A normalised alias includes the address when the same business has several branches. Do not deduce identity from a room name. Build under a channel lock and check other identities again before publishing. Reuse existing revision folders as the index. Treat the surroundings of a leased unit as context. A different shop in one mall keeps its own identity.
* Keep a mandatory zone on each whole-set shot and a connected list of zones for a through move. Do not infer a cut on every room change or merge scenes across different rooms. Scope automatic framing and prompt inventories to the selected zone. Across a doorway, mention only explicitly selected, visible landmarks. Use flat zone-front and zone-back keys. Match the bound revision and local camera, never substitute the site's exterior panel for a missing indoor view.
* A site master is an artist-authored, packed static Blender file. Preserve detailed geometry, source bytes and object pivots. Derive conservative staging bounds and a separate lightweight Blender file and GLB from the same world transforms. Validate explicit ownership of geometry. Doors use absolute state transforms around the actual pivot. Keep the detailed master out of per-shot copies.
* Audit the rendered world. Require reachable zones using measured body clearance along authored waypoints between zone anchors, supported by floors. Use independent front and reverse views per zone, an overhead plan and status tied to the bytes of the master, preview, survey and manifest. Do not count structural validation as an aesthetic review. Report unverified dimensions and external context explicitly.
* New physical storyboards require the new contract. Retain documented legacy draft tooling for old assets and compatibility checks, with no path from those drafts into a new physical shoot. Preserve the version on patching. Check entry, pin and zone at bind, context, staging, image, adoption and video handoff. The gallery groups physical sites, retains per-episode links and does not coalesce unrelated legacy IDs.
* Regression cases include missing, disconnected and counterfeit rooms, blocked and narrow doors, a changed master or evidence file, an unknown zone, a dropped version, mismatched panel or set, two branches with the same trade name, concurrent duplicate registration, and a script requesting only a table.

These are site-authoring and continuity controls. They cannot prove a fictional plan matches an unphotographed real building, identify unrelated names as aliases without evidence, or decide from geometry whether a render looks real.

## Implementation review and limits

A separate read-only Claude Code session running Opus 5.6 challenged the initial design and two implementation revisions. The last review identified five concrete cases. The Blender tests exercise each case.

| Failure | Response |
| --- | --- |
| A shared facade cannot be selected from the street | A shot can explicitly select shared architecture. Its default inventory stays local to the camera zone. |
| The bounding box of a wall seals its actual doorway | Test moving props and the camera against the staging surfaces. The test moves a prop through a hole and then through a solid section of the same mesh. |
| A night state closes an unchanged open door | Compare door poses and visibility with the open state. Check the closed threshold against the route while building. |
| A zone on a floor plan can masquerade as a private room | Check for physical partitions toward connected rooms. Keep kitchens eligible for open layouts. |
| Baking transforms changes the source and authored lights can hide geometry | Preserve source bytes, transforms and modifiers. Use neutral Workbench shading for the geometry survey and shot guides even with no lamps or assigned materials. Test a fully unpainted master and an unfinished textured blockout. |

The production aim is composition. Use the model's reasoning on proportions, real openings, depth, line of sight and framing. Reserve colour, material and lighting decisions for the photographic references and final shot. A painted surface cannot substitute for a missing opening. A simple assembly of rectangular boards can describe a shelf precisely.

The [authoring guide](../../skills/storyboard/references/whole-location-sets.md) describes production use.
The regression fixture is deliberately synthetic. The tests compare a sealed entrance, a missing partition,
a plain cuboid blockout and a furnished variant. They also check that upgrading a pair of shots
is atomic and leaves a second episode on its prior revision. The renderer checks are functional.
Inspect the images for spatial accuracy and fix weak views. The final image model supplies the look.

The master is a packed static Blender scene. The author retains the original bytes and may revise the
editable design. Realize unresolved procedural instances in a shoot copy. Tested passages are sampled
along explicit paths. The lightweight preview may simplify small geometry. It cannot certify every
possible camera position, collision, room use, weather condition or off-screen detail. A local review
records what a reviewer saw. It cannot determine whether that reviewer looked carefully.
