# Codex proposal A — compile a causal event ledger

## Authority

Extend the v2 shot authoring path at f1940a09. Keep the seven interaction kinds for compatibility. Treat the twelve research types as composable rule sets. An event has one mechanical primary (unarmed, sword, polearm, kick, travel, magic, projectile or vehicle), optional aerial, dodge-counter, giant and ensemble facets. Permit aerial alone as a jump. Split a dodge and subsequent strike by causal result, link them by event ID. Multiple simultaneous actors share one moment and read the same pre-state. A shot owns an ordered list of events keyed by immutable shot and moment IDs. Persist it only on opted-in cards. A referenced prior state may come from another shot.

Store participants, prop custody, before and after world-state deltas, movement relative to an anchor, outcome (contact, miss, release, hold, etc.), opponent response, rhythm, picture keys and sound source. Each value has source (script, director, inferred, derived) and evidence ID. Preserve authored locks, speech bindings, feel, info and deliberate stillness. Unknown and explicitly absent differ. A writer resolves conflicting intent. Inferred options remain proposals. No new plot facts from defaults.

## Progressive compilation

Let an offline action_resolve return the first incomplete stage, valid choices with consequences, conflicts, and a read-only text preview. It consumes the current draft plus revision, never trusts supplied completion. The caller carries the draft until composition save. Recompute in canonical order on each call.

1. Bind outcome and participants to script evidence. Derive applicable field requirements from the primary and facets, reject incompatible combinations with paths.
2. Establish space, hand, support and trajectory. Require a polearm grip, a vehicle path or projectile release as applicable. Give giant a scale witness, group an active and waiting roster. Resolve spatial reference frames before comparing directions.
3. Bind result, rhythm and state transition. A miss requires clearance and overshoot. A contact needs surface and recipient response. Sustain preserves grip. Process parallel deltas atomically. A contradictory next state invalidates subsequent dependent events through the next explicit reset.
4. Confirm camera path, occlusion witness and guide obligations by actual route. Gateway H3 needs ordered stills for decisive changes, total duration only. Enforce capacity including cast. Wan combat uses its cuboid track. No silent fallback.
5. Project typed participants, trajectories and deltas through versioned English clauses into existing visible and actionCue fields. Use bounded fragments for specifics. LLM chooses attributes and reviews language but cannot append choreography via prompt_write. Preserve existing orderedStates, shot speech and adapter labels. Surface origins of each clause and delivered vs local images.

Bind the canonical ledger, version, generated fields and route preview to expectedSha256 and proposalId in shot_composition_preview and storyboard_shot. A new opt-in rewrite is distinct from preserveAction, whose existing motion is immutable. Reject stale projections at write, plan and new dispatch. Route-only changes rerun conditioning and delivery checks. Changed props invalidate layout and downstream text. A residual sound edit leaves mechanics intact. Never invalidate status recovery of submitted jobs. Unmarked boards retain original serialization and hashes.

## Example and tests

An axe passes a guard and embeds in stone. Event E1 is a miss against the guard, E2 is contact with the pavement by the same weapon, E3 begins with the axe lodged. Compile a visible gap, one impact on stone and a delayed recovery. Do not infer a wound. A next-shot free axe without extraction fails. A changed camera may flip screen positions while world state remains valid.

Test each type with one valid and one failing fixture, simultaneous collision, missing participant, script conflicts, stale guide bytes, changed route, override attempts, unchanged legacy snapshots and blind playback. The ledger cannot prove actual motion. Risks include over-prescriptive grammar, duplicate authored and compiled state, and fragment text contradicting structured values. Limit the first deployment to shadow previews, show rendering diffs and require normal editorial review.
