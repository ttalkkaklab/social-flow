# Profile catalog v1

These are composable authoring requirements derived from the action research. A profile constrains a specific participant or event. It never adds an attack. The second column gives the smallest decisive question to ask the authoring LLM. The situation supplies the rest. The suggested camera, tempo and sample words are editorial options.

| Research profile | Decisive question | Typed evidence to resolve | Example visible clause | Negative fixture |
| --- | --- | --- | --- | --- |
| unarmed | Which surface meets or clears what? | limb, side, support, target plane, recovery | Her left glove compresses against his raised guard. | A clean miss emits a glove impact. |
| sword | Where does the blade travel after interception? | prop, grip, arc, crossing or clearance, exit | The steel slides off the guard to the right. | Blade teleports behind the shield. |
| polearm | Where do grip and tip move together? | shaft, ordered grip points, tip path, reach | With both hands on the shaft she guides the point past his shoulder. | Both grips swap without a handoff. |
| kick | Which part supports the body during extension? | kicking leg, support or airborne state, pivot, recovery | His left heel turns as the right leg extends. | The same planted foot also kicks. |
| dodge_counter | Which opening enables the reply? | threat, clearance, actor, linked counter or explicit dodge only | She slips under the shaft and steps into the opening. | The reply precedes the opening. |
| rush_chase | What distance changes relative to which landmark? | mover, destination or quarry, route, gap trend | The rider gains on the wagon before the arch. | A fixed gap described as closing. |
| aerial | Where is the body in its arc? | entry phase, direction, support change, landing or continuation | Already descending, she bends her knees on landing. | An extra launch halfway through descent. |
| magic | What carries the effect and where does it resolve? | source, medium, path or area, affected set, end state | A blue ring expands from the staff and fades at the wall. | An area effect gains an invented projectile. |
| giant | What establishes scale and load? | subject, comparator, inertia or restraint, world response if authored | The gate reaches its knee as the stone foot settles. | Scale changes midway with a fixed comparator. |
| group | Who acts now and who keeps their position? | roster, role per member, concurrency, custody | Both guards advance together while the third stays down. | A downed guard silently rejoins. |
| projectile | How is the moving object distinct from the launcher? | carrier, object, release or in-flight entry, path, outcome visibility | The arrow leaves frame as the bowstring snaps forward. | The bow travels with the arrow. |
| vehicle | How does the vehicle respond to the route? | vehicle, path, contact medium, direction, traction or drift | The rear slides outward before the tires regain grip. | A drifting car changes roads without a transition. |

## Value semantics

Use scoped entity, prop, surface and landmark IDs for nouns. Select limb from hand, forearm, elbow, leg, knee, foot or other specified anatomy. Side is body-relative left, right, both or center. Support is a referenced surface, actor, prop or airborne. Grip points use named slots on the prop. Arc and path use ordered anchor IDs with straight, arc, sweep, area or stationary geometry. Gap trend is opening, closing or steady. Entry phases are grounded, rising, apex, descending or landing. Group roles include active, waiting, supporting, down and offscreen. Reference the same state key wherever two profiles share a field. A missing fact cannot silently become a negative fact.

Review one positive and one negative example per row. A contradiction in encoded values is mechanically testable. Words such as “teleports” in an observed clip require human judgment. Do not infer a physical limitation from an artistic choice such as magical suspension.
