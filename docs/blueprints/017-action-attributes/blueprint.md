# 017 · Resolving action attributes into production prompts

Design for Social Flow at f1940a09. See the [first implementation](implementation.md) and its [independent assessment](implementation-review.md) for delivered scope. The [comparison and adversarial review](review.md) explains the tradeoffs. The [profile catalog](profiles.md) and [acceptance cases](cases.md) form part of the contract.

## 1. Purpose and limits

An author should see which facts are settled, which decision comes next, which words it changes and what evidence will reach the model. A sword fight is underspecified until we know whether the blade meets a shield or clears it. A complete form can still describe the wrong story. Show the resulting action beside the originating script and the eventual take.

Scope is opt-in v2 physical action. Preserve the [existing rehearsal system](../016-dynamic-action/design.md), episode policy, native speech, editorial authority, provider selection and historical recovery. No new renderer, image generation, billing, model selection, database or media migration. Research observations are hypotheses. See the [official base guide](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/.agents/skills/h3-prompt-writing/references/base-en.txt), [reference roles](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/.agents/skills/h3-prompt-writing/references/ref-en.txt), [combat examples](https://gasptv.com/creators/minimax-h3-prompts/close-combat/), [timing experiment](https://note.com/michiru_ai/n/nc476501d846a?hl=en) and [endpoint experiment](https://note.com/hino_kawato/n/n8677cb66fe91).

| Success criterion | Proposed gate |
| --- | --- |
| Determinism and traceability | Identical resolved inputs yield identical motion text and clause origins for all fixtures. |
| No lost conditions | Every required effect, native line and reference has a checked destination or a named blocker. |
| Compatibility | Zero differences on unmarked snapshots and submitted recovery fixtures. |
| Viewer comprehension | Measure blind recognition of actor, change and cost before widening rollout. No claimed improvement yet. |

## 2. Authoring journey and rules

A stage is a dependency boundary, not a mandatory chat turn. Accept multiple evidenced values in one call. Stop at the earliest unresolved dependency. Preserve unrelated later work as tentative. The LLM sees only applicable choices, their consequences and the evidence behind existing values.

| Stage | LLM or director resolves | Server returns | Words settled in the example |
| --- | --- | --- | --- |
| S0 Intent | Script span, actors, target, required outcome, protected lines and restraint | Locked facts and ambiguity list | Preview only — “The guard escapes. The axe lodges in stone.” |
| S1 Classification | Apply profiles to the correct entity or event. Identify concurrent motion. | Union of typed requirements with reasons | “The giant swings the axe.” |
| S2 Mechanics | Grip, support, axis, trajectory, timing contrast, simultaneous response | Motion and empty result slots | “The giant swings the axe down as the guard steps left.” |
| S3 Effects | Ordered target outcomes, visible evidence and persistent changes | Response, consequence, sound eligibility and closing state | “The edge clears the guard’s right shoulder and bites into the paving. The axe stays lodged.” |
| S4 Direction | Camera and exact framing, speech position, sound, total length and required pictures | Full preview, missing assets and route feasibility | “A steady full shot holds both figures. … One stone crack coincides with the impact.” |
| S5 Delivery | Inspect actual labels, media, effective route and submitted text | Final provider plan or precise blocker | One assembled performance with actual reference labels. |

The right column illustrates a growing preview. Earlier drafts never concatenate into the final prompt. For instance, changing the guard outcome to a block conflicts with S0. The server returns the source span and conflicting field instead of overwriting the script. With no locked result it offers block, miss or concealed outcome, explaining which evidence each requires.

| Rule | Invariant |
| --- | --- |
| BR-01 | Explicit current scope and source events outrank inferred style. Conflicting locked facts stop compilation. |
| BR-02 | One authored physical motion may affect multiple targets. An impact belongs to one effect. No repeated swing. |
| BR-03 | Parallel movement reads a common pre-state. Successive impacts follow causal order. |
| BR-04 | No rule can invent an attack, participant, cut, sound, camera move or provider switch. |
| BR-05 | A stage decision is independent of payment or production approval. |

## 3. Data model

Use one optional scene-level field `actionSpec` beside pictureBeats on the structural scene. Add it explicitly to round-trip validators and scene projections. Keep authoring metadata out of videoDirection and strict moment records. Only version 1 plus an explicit adoption diff enables this feature. The existing actionPolicyVersion is independent. The existing scene actionKind remains the broad staging rule. Use its seven existing values per motion for rehearsal compatibility. A target outcome refines the motion and cannot change the scene policy.

```mermaid
erDiagram
  SCENE ||--o| SPEC : owns
  SPEC ||--|{ MOTION : orders
  MOTION ||--|{ BINDING : spans
  MOMENT ||--o{ BINDING : anchors
  MOTION ||--o{ PROFILE : activates
  MOTION ||--o{ EFFECT : causes
  EFFECT ||--o{ DELTA : changes
```

| Record | Contract |
| --- | --- |
| Spec | version, catalogRevision, grammarRevision, sourceRevision, covered shot IDs, motions, facts and locks. Unique scene-local motion IDs. Unknown keys or versions fail. |
| Binding | Existing shot ID, moment ID, beatKey and role (entry, path, effect or settle). Resolve exchange and start/change/reaction from the actual beat. Allow multiple roles on one moment. Require full existing phase coverage where staged. No second timeline. |
| Motion | ID, initiator IDs, optional prop, kind, profiles with subject IDs, anchor, path, support, rhythm, bindings, optional earlier cause, effects. A plain action needs no named profile. Keep vocabulary in [profiles](profiles.md). |
| Effect | ID within motion, bound (shot, moment) pair, target entity or surface, outcome, witness, optional response, deltas, optional audio source. Outcomes include miss, block, deflect, contact, sustain, release, land, travel, hold, hidden. A solo change may target self. Require explicit unresolved visibility for hidden effects. |
| Delta | Entity plus property key, before and after values in world coordinates, observation status and optional gap reason. Reuse rehearsal tracks at the boundary. Camera-relative left is distinct from anatomical left. |
| Fact | Path, source (script, sheet, director, inference, derived), source ID and revision, status (unknown, proposed, resolved, inapplicable), optional lock. Keep provenance on editable leaves, derive it for emitted clauses. Inapplicability needs a rule ID. |
| Direction | Reference existing shot size, lens, focus, feel, info, camera, dialogue and picture records by key. Never create independent copies of those values. |

Index by scene/shot/moment, exchange, entity/property and effect ID in memory. No SQL. Restrict one v1 resolution window to the existing rehearsal bounds of eight shots, 32 moments per shot and 64 state keys. Keep up to eight track changes per moment. Plan larger sequences in linked windows with inherited state. No silent truncation. Validate against the complete saved board at commit.

### Example fragment after S3

```json
{
  "id": "swing1",
  "initiators": ["giant1"],
  "prop": "axe1",
  "kind": "directed",
  "profiles": [{"name":"giant","subject":"giant1"}],
  "anchor": "gate",
  "path": {"shape":"arc","anchors":["overhead","shoulderPlane","paving"]},
  "support": "courtyard",
  "rhythm": ["load","drive","brake"],
  "bindings": [
    {"shot":"s0002","moment":"m1","beatKey":"raise","role":"entry"},
    {"shot":"s0002","moment":"m2","beatKey":"pass","role":"effect"},
    {"shot":"s0002","moment":"m3","beatKey":"embed","role":"effect"},
    {"shot":"s0002","moment":"m4","beatKey":"settle","role":"settle"}
  ],
  "effects": [
    {"id":"e1","shot":"s0002","moment":"m2","target":"guard","outcome":"miss","witness":"rightShoulderGap"},
    {"id":"e2","shot":"s0002","moment":"m3","target":"paving","outcome":"contact","witness":"edgeInStone",
     "audioSource":"stoneCrack","deltas":[{"key":"axe1.pose","before":"descending","after":"lodged","observed":true}]}
  ]
}
```

The fragment omits the enclosing fact table, comparator, parallel sidestep and board records. Bind the passing path to an ordinary intermediate beat if the exchange has only one change. The embedding is the exchange change. A profile does not create more phases. If a required guide cannot bind under the chosen adapter, return a conflict.

## 4. Proposed MCP contracts

Expose one read-only `action_resolve` in [episode authoring](../../../server/src/episode-authoring-tools.ts). Reuse the pure rehearsal rules in [action-rehearsal.ts](../../../server/src/action-rehearsal.ts). Keep the current action_rehearse interface and its motion-preserving semantics.

| Input or result | Required shape |
| --- | --- |
| Request | Episode locator from existing authoring tools, sceneNo, expectedSha256, optional typed partial draft, optional edits keyed by field path and prior value, optional previous draft digest. No arbitrary file, provider override, supplied approval or stage flag. |
| Result | status (needs_input, conflict, preview_ready, assets_pending or ready_to_plan), revision, draft, digest, earliestStage, unresolved, choices, issues, clauses, dependent invalidations and route requirements. Each choice has value, evidence, effect on downstream fields and incompatibilities. Each clause carries source paths and destination. |
| Change | Replace one typed leaf or explicitly clear it. Reject unknown paths, duplicate operations, stale previous values and direct edits to generated fields. Recompute requirements for additions and removals. |
| Preview and save | Pass the exact candidate spec with the full affected scene draft to shot_composition_preview and storyboard_shot. Extend both with a distinct structured authoring branch. Require expectedSha256 at both steps. Preview issues proposalId and save requires and verifies it. Resolve spec and cards in a single transaction. |
| Read and write prompt | prompt_read returns read-only action clauses and editable residual slots. prompt_write may submit approved camera texture, native line bindings and effect-scoped sound choices. Reject free-form override of structured motion. |
| Plan | video_plan receives ordinary compiled direction plus an internal action basis. Include the basis in the plan identity, never in provider text. Inspect the resolved delivery map before normal approval. |

The draft is exportable as JSON in the authoring conversation. Resume by passing it with the original revision. If the board changed, rebase matching IDs and unchanged source facts into a new preview. Return conflicts for changed locks. Only a successful save becomes production state.

Example next question from S3, shortened for readability.

```json
{
  "status":"needs_input",
  "earliestStage":"S3",
  "unresolved":["swing1.effects.e1.witness"],
  "choices":[
    {"value":"rightShoulderGap","requires":["guard.rightShoulder","swing1.path"],"effect":"show the gap in the shared view"},
    {"value":"vacatedMark","requires":["guard.previousMark","guard.newMark"],"effect":"show the empty mark before impact"}
  ],
  "invalidates":["response","changeGuide","motionText"]
}
```

## 5. Sequence and failure paths

```mermaid
sequenceDiagram
    participant L as Authoring LLM
    participant R as Resolver
    participant B as Board
    participant P as Planner
    L->>R: Draft and expected revision
    R->>B: Read source and dependency snapshot
    loop While choices remain
        R-->>L: Missing slots, effect on text, evidence
        L->>R: Typed changes
    end
    R-->>L: Clause diff and picture obligations
    L->>B: Preview then save exact proposal
    alt Source changed
        B-->>L: Stale paths and retained facts
    else Saved
        B->>P: Rebuild ordered states and bindings
        alt Coverage differs or override conflicts
            P-->>L: Block with effect and asset IDs
        else Verified internal route
            P-->>L: Ordinary plan for existing approval
        else External handoff
            P-->>L: Expected package and unverified status
        end
    end
```

Composition can be saved before stills exist. Preview validates logical obligations and space. Delivery validates actual files, basis, order, native framing and labels. No call here buys media.

## 6. Resolution and compilation

### Authority and language

Bind each profile to its actor, prop or motion. Merge constraints by (subject, phase, property). Aerial support overrides a grounded suggestion only during flight. A simultaneous pincer overrides a stagger suggestion. Two incompatible hard claims produce a conflict. Never pick the last value. Select applicable requirements from the explicit outcome before applying style hints. A dodge need not lead to a counter. A generic axe uses its own prop identity without sword or polearm defaults.

The LLM reads source, selects facts and proposes cinematic phrasing. The server returns concrete alternative clauses with stable IDs. The LLM may select among equivalent verbs and ordering variants with matching subject, effect and polarity signatures. In v1 the grammar owns protected verbs, negation, direction, targets, source nouns and causal connectives. Bind approved English display names to entity IDs. Permit texture via scoped lexicon choices. No unbounded text substitution inside protected slots. A missing expression returns a vocabulary gap with a proposed phrase for editorial review, never an automatic relaxation. A separate reviewed revision may extend the grammar or explicitly exit structured authoring, invalidating the prior plan. Never send both a template and an LLM paraphrase.

```pseudo
READ current board, source, applicable policy and exact route
VALIDATE version, ownership, IDs, chronology and prior revision
FOR each stage in dependency order
  MERGE requirements by subject and phase
  RETURN earliest conflicts or missing choices with evidence if unresolved
  PROJECT resolved clauses and affected descendants
FOR each existing moment in board order
  READ inherited world state once
  EVALUATE concurrent actions against that state
  REJECT conflicting writes or cyclic dependencies
  APPLY effects together and carry unobserved state as uncertain
  EMIT one visible cause, simultaneous response and lasting consequence as applicable
CHECK origin coverage and preview the diff
AT plan and new dispatch rebuild and compare actual deliveries
```

A causal dependency requires a later moment. Two successive changes cannot occupy a parallel group. Compare prior world facts across intervening quiet shots and scene boundaries. Preserve unknown visibility separately from physical state. An editorial time jump may reset specific keys with reason and source. Axis reversal never clears custody. Propagate changes until an explicit reset or identical verified state. Detect mirrors, occlusion and ambiguous geography in editorial review.

### One assembly path

- Populate existing visible, actionCue.response and actionCue.consequence as derived fields on covered moments. No alteration to [orderedStates](../../../server/src/shot-composition.ts) ordering or native speech insertion. Compose simultaneous clauses with “as” inside one moment. Emit “Then” only through the existing assembler. Validate that every protected clause survives once in the final request, including grouped calls, without double-counting labels or quoted dialogue.
- Standard editing and preserveAction retain their current contract. A guarded enrichment can add missing cues only if its bytes match a re-resolved proposal and all other invariants still hold. Otherwise require a separate substantive edit. Never silently rewrite a saved override. Block raw scene, shot, grouped and inherited override paths that can supply competing motion. Require the same check at plan and dispatch even after direct file edits.
- Resolve image requirements before generating stills. Bind each opening, decisive change and required composition to the intended framing, depth, angle and eyelines. Check actual reference order and distinguish local studies from delivered evidence. Do not crop, zoom in post, duplicate or omit a required view. Keep deliberate occlusion if authorized and identify the later witness. Never waive a provider requirement.
- Derive proposed total duration from authored pace, holds, speech floor and route limits. Preserve stillness. No model gesture timestamps or artificial speed lead. Never silently split, serialize simultaneous actions, prune a protected clause or switch providers. Return a proposed seam to the director if coverage cannot fit.

### Route boundary

| Effective route | Verification |
| --- | --- |
| Gateway MiniMax H3 | Continuous v2 shot up to 14 seconds. At most nine ordered pictures including cast, subject to actual adapter limits. Validate opening and decisive changes against [H3 assembly](../../../server/src/h3-scene.ts) and actual coverage. No motion movie for new generation. Source edits follow their separate contract. |
| Higgsfield Wan 3.0 external handoff | Under current workspace policy, Isekai Minimap combat and retakes default here. Require a dedicated Blender cuboid motion and camera track plus live-action shot and character references. Keep a digest of expected assets and words. Compare the actual submission receipt if available. Mark unverifiable fields unknown. No claim that internal approval controls an external send. |
| Other routes | Resolve explicit request, channel directive and saved settings first, then workspace fallback. Isekai noncombat defaults to gateway H3. Query the actual operation and capabilities. Never transfer HappyWan constraints to wan3_0 or gateway H3 limits to hosted H3. Unsupported paths stay in preview. |

Native lines and delivery come from the script exactly once. Separate speech engine stays none. Any revised line requires a new take. Emit impact sound only for its authorized effect. A miss can have air movement. A separate stone impact can sound in the same swing. No new music or provider changes.

## 7. Failures and repairs

| Proposed code | Disposition and repair |
| --- | --- |
| action_fact_missing / action_fact_conflict | Return source paths and choices to the earliest stage. Never assume a hit. |
| action_state_conflict | Show both writers, last known state and next read. Restore handoff or supply authorized reset. |
| action_profile_gap | Keep generic motion where it expresses all protected facts. Otherwise stop for vocabulary review. |
| action_projection_drift | Show expected and received clause origins. Discard stale projection and re-preview. |
| action_basis_stale | Re-read changed source, route or dependency. Save nothing on a failed revision check. |
| action_delivery_missing | Show required versus delivered guide IDs and capacity. Stop before send. |
| action_style_advice | Warn on monotonous tempo, camera competition or weak scale evidence. Record a scoped reason for deliberate exceptions. |
| Storage or adapter failure | Keep last committed board. No partial update, fallback or automatic paid retry. Recover existing jobs by receipt. |

## 8. Integrity, cost and compatibility

Use the existing board store and revision lock. Re-read board and all dependencies in the same critical section before an atomic replacement. A failed compare leaves the old file intact. Validate all scene and shot writers including replacements, deletes and renumbering. Reject loss of coverage or removal of version without an explicit reviewed exit transaction. Keep a project-local adoption record outside editable prompt text in the same board revision. On new planning compare the last recorded adoption in revision history. Direct replacement of the entire history is outside the trust model.

| Basis | Includes | Change effect |
| --- | --- | --- |
| Editorial proposal | Canonical facts, source IDs, locks, evidence, catalog and grammar revisions, full projection, route snapshot, expected board revision | New preview on any edit. Keep provenance out of provider text. |
| Picture | Existing [picture basis](../../../server/src/shot-image-basis.ts) plus only applicable visual facts, pose, layout, reference role and framing | Recheck affected stills only. A sound change does not rewrite visible. Preserve existing basis checks including visible. |
| Shot | Existing [shotAssignment](../../../server/src/shot-composition.ts) plus relevant effective motion and inherited state slice, projected words, rhythm, dialogue and sound | Invalidate affected prompts and dependent joins. A change to shared scene direction may legitimately affect siblings. |
| Delivery | Ordered shot bases, versioned resolution, route, resolved assets and their bytes, labels, native voices, final serialized prompt | New plan and normal approval on effective drift. Keep advisory explanation outside [planManifest](../../../server/src/video-routing.ts). |

Canonicalize object keys and unordered profile sets. Preserve order of moments, effects and references. Bind both members of a grouped plan. Recompute the same trusted inputs for planning, approval and new execution. Compare submitted payload fields against the rebuilt allowlist including text before the guide heading. Reject unexpected text even when no known attack verb appears. Ignore provider transport metadata outside the authored payload. Gateway refusal, missing approval or a stale plan cannot trigger automatic retries. Recovery reads archived inputs only.

Pin grammar and catalog versions on adoption. Keep old versions readable. No automatic regeneration on package upgrade. An explicit upgrade previews changed words and affected media. Missing historical grammar blocks new compilation, never job lookup. Roll back by disabling new adoptions and retaining readers and safety checks for existing specs.

Offline resolution should use indexed dependency traversal. Proposed target is p95 under 250 ms for 100 warm eight-shot resolutions on a documented development machine, excluding file hashing, remote I/O and LLM inference. Measure before enforcing. No network throughput target. Reject unbounded strings, unknown IDs, path traversal and arbitrary file reads. Treat supplied evidence as data. Log field IDs and error codes without raw dialogue, credentials or personal file paths.

## 9. Verification and rollout

| Layer | Check |
| --- | --- |
| Unit | Table-driven branch tests for profile composition, conflicts, state carry, canonical ordering and protected clause coverage. Prefer a shared fixture table in the corresponding module test. |
| Integration | Extend action-rehearsal, storyboard, shot-composition, shot-video, h3-action and video-routing tests where behavior changes. Include [A01–A15](cases.md), final payload comparison, stale approvals and recovery. |
| Authoring | Update storyboard, prompt, generate-cut-videos and review-cut-videos guidance and MCP schemas together. Show the next unresolved choice, script evidence and diff. Run server checks and skill lint before implementation release. |
| Playback | For separately authorized trials compare identical source, route, duration, camera and cast. Blind viewers first describe the action at normal speed muted, then inspect native sound, continuity and full-frame joins. |

1. Shadow only. Run the resolver over fixtures without altering production serialization. Log false positives, unsupported vocabulary and unnecessary questions.
2. Opt in for single continuous gateway H3 shots. Require all structural cases to pass. Keep unsupported adapters in preview. Verify saved and final requests separately.
3. Expand only after testing grouped calls and external handoff evidence independently. For a proposed pilot, collect two scripts per profile, baseline and structured versions, three seeds per version where available. Use two independent viewers, flag disagreements, report numerator, denominator, retake cost and missing cases per route. Hold expansion if recognition drops or a new critical continuity fault appears. Small samples are directional.

## 10. Human decisions

### 10.1 Decision owners

| Trigger | Decision owner | Response |
| --- | --- | --- |
| T1 Conflicting source facts or changed outcome | Writer, then user if intent remains ambiguous | Present the two outcomes and the exact story difference. Do not resolve by popularity. |
| T2 Missing mechanics or artistic detail within approved intent | Authoring LLM and director | Choose evidenced values locally. Surface alternatives only when they change meaning. |
| T3 Required camera change, split, disallowed route or missing external control | Director, then user for scope or provider changes | Show lost evidence, proposed repair and affected shots. No automatic substitution. |
| T4 New spend, take or release | Existing approval owner | Reuse normal production controls. A resolved draft grants no permission. |

Do not ask the user for every attribute, a rule already supplied by the channel, a routine grammar variant or a deterministic fix. Preserve unresolved uncertainty where it belongs.

### 10.2 Specific triggers

| Situation | Disposition |
| --- | --- |
| Guard clearance is locked but the impact surface is unspecified | Use source evidence. If a new surface would change the narrative, ask the writer. |
| One profile suggests a grounded kick during an airborne phase | Resolve automatically from support state. No added landing. |
| A required composition exceeds remaining slots | Show affected shot and evidence. Ask only if a new setup or changed scope is necessary. |
| A saved custom action conflicts with adoption | Preserve the old board until the director accepts the replacement diff. |
| External handoff cannot prove its reference order | Mark unknown. Ask before changing provider. |

### 10.3 Question format

Ask one sentence. Give two to four short options with one line each describing the tradeoff and affected shots. Put the conservative recommendation first. Allow free input. Record the answer at its source and revisit affected decisions.

### 10.4 Engineering defaults

Apply repository conventions to naming, formatting, log placement and levels, file layout, imports, transport and domain types, and response codes. Include required regression coverage without asking. Use conservative defaults for reversible implementation details.
