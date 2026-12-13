# Generate adjacent camera angles in one H3 request

Design proposal · 2026-12-13 · Social Flow at `cd09a3ad` · Suggested first release for gateway H3 on version 2 storyboards

## 1. Overview

**Keep the shots. Group the requests.** A scene owns a continuous event, a shot owns one camera setup and its ordered moments, and a generation unit owns one model request. One unit can span two adjacent shots. A take is one attempt to render that unit. Changing how we generate an event should leave its staging, editing decisions and shot IDs intact.

Today [shotUnits and shotCallView](../../../skills/storyboard/references/shot-video.js) make one request per camera run. The current H3 scene route produces at least 124 frames at 24 fps. Two short views pay that minimum twice. [MiniMax’s reference guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md) describes mapping pictures to successive viewpoints. [CutCraft, Table 4](https://arxiv.org/html/2609.08275v1) reports weaker transition execution as shot count increases. These observations motivate a two-shot default. The gateway decides the actual cut time.

Start with adjacent pairs. Defer triples until the pair pilot has measured cut accuracy. Keep longer runs, other models, legacy scene parts, version 1 and H3 video edits on their existing paths. Preserve the existing 14-second authoring limit. No change to storyboard version, episode speech generation, model choice, image creation or gateway API.

### Worked example and success measures

The example uses source scene 1 of EP03. Review numbers are display labels. The example uses a fresh fixture with the same timing. It does not schedule production or replace the existing introduction.

| Review shots | Stable IDs | What the viewer sees | Intended seconds | Separate frames | Proposed frames |
|---|---|---|---:|---:|---:|
| 06 | `s0156` | Introduction and welcome | 14 | 345 | 345 |
| 07 → 08 | `s0114`, `s0115` | Detail insert → reaction | 2 + 4 | 248 | 158 |
| 09 | `s0157` | Whispered question | 9.75 | 243 | 243 |
| 10 → 11 | `s0118`, `s0119` | Private thought → spoken reply | 4.25 + 5 | 248 | 226 |
| **Total** | **6 shots** | **6 → 4 requests** | **39** | **1,084** | **972** |

The proposed first pass renders 40.50 s instead of 45.17 s. Grouping 09 + 10 after 07 + 08 would also render 972 frames. Prefer 10 + 11 because a failed take would cover 9.25 s of action instead of 14 s. The numbers assume every input fits. They predict neither queue time nor the number of retries.

| Metric | Target | Evidence |
|---|---|---|
| Fixture coverage | Four requests, six ordered IDs, 972 frames | Local preview and captured mock request bodies |
| Input and edit integrity | Zero lost mandatory references, changed lines, duplicated frames or duplicate charges | Compare board, numbered inputs, receipts and assembly spans |
| Production benefit | Lower median time to accepted footage with no drop in accepted continuity or speech quality | Matched pilot in §9 including failed attempts |

## 2. Functional specification

The director keeps every shot card and its Blender staging. The production agent previews the groups. The editor can keep a cut separate, request a pair, inspect a whole take and correct the measured boundary. The reviewer displays the same decision as the planner.

```mermaid
journey
    title From shot list to edited scene
    section Direct
      Stage each camera setup and its guides: 5: Director
      Compare suggested pairs and exclusions: 5: Producer
    section Render
      Check the pictures and approve the request: 5: Producer
      Review both angles and voices together: 4: Editor
    section Edit
      Confirm the real cut and play the scene: 5: Editor
```

| Rule | Decision | Rationale |
|---|---|---|
| BR-01 | A continuous reframe stays inside one shot. Consider only neighboring generated shots in the same source scene, event, place, time and compatible staging. | Preserve the existing camera review and shot images. |
| BR-02 | Prefer a setup cut with an observable cue. Separate time jumps, exact-frame edits, explicit solo requests, unverified spatial continuity and editorial reveals requiring precise timing. | A scene ID or shared location alone cannot establish continuity. |
| BR-03 | Resolve the complete candidate against the effective model, fps, dimensions, input limits, soundtrack and prompt before grouping. | A missing required picture or voice cannot be traded for fewer calls. |
| BR-04 | Protect existing takes, selections, trims, pending approvals and active jobs. A preview cannot invalidate or replace any of them. | Preserve work and authorization boundaries. |
| BR-05 | Keep each spoken turn on its original shot. Flag a change between inner thought and visible dialogue for playback review. | Prevent a thought from being acted as spoken dialogue. |
| BR-06 | Each shot appears once in playback order. Every internal cut has a target composition. Each unit has one approval scope and one soundtrack. | Keep rendering and assembly consistent. |

**Review page.** On the scene band show the number of shots, requests and expected rendered seconds. Bracket adjacent cards with a shared label such as “07–08 · 1 request · 6.58 s”. Keep each card's camera, speaker and guide thumbnails. Show the shared player and attempt history once. The first card owns playback. Each card links to its partner. Show a measured cut after selection. Report separation reasons on preview and omitted optional inputs in the plan. A static file export displays decisions and copyable identifiers. The agent applies changes through the tools in §4.

## 3. Data model

```mermaid
erDiagram
    SCENE ||--|{ SHOT : orders
    SHOT ||--|{ MOMENT : stages
    SCENE ||--o{ UNIT : schedules
    UNIT ||--|{ MEMBER : covers
    SHOT ||--o{ MEMBER : supplies
    UNIT ||--o{ PLAN : versions
    PLAN ||--o| JOB : reserves
    JOB ||--o{ SPAN : measures
    SHOT ||--o{ SPAN : identifies
```

### 3.1 Ownership and keys

Use the existing episode files and [videoTransaction](../../../server/src/video-state.ts). There is no database migration. Keep staging, moments, source speech, camera review and image provenance in the storyboard. Store active grouping separately from creative direction. The following records define the file schema.

| Record | Fields and constraints | Owner |
|---|---|---|
| Scene grouping | `version: 1`, source scene key, ordered groups, per-key epochs and explicit boundary rules | Optional `state.json` field `shotGroups[sceneNo]` in `.work/video-routing/` |
| Group | `key`, ordered `shotIds`, one English `cue`, `basis` SHA-256, seconds and frames | Scene grouping. Store only multi-shot units. Uncovered cards keep their existing key. |
| Plan | Existing `part`, `shotIds`, `planId` identity, source shot IDs and beat keys, plus context revision including the epoch, cues, per-shot input bindings and total frames | Immutable plan file. Keep the current plan ID field `id` on disk. |
| Observed edit | `planId`, `requestId`, `sha256`, `cutFrame` at 24 fps | Group selection in `state.selectedTakes`. One observed boundary and the pair frame count define two contiguous spans. |

### 3.2 File definitions

The file store uses JSON and needs no SQL migration. A scene key is a positive decimal string.
Each group has two distinct nonempty IDs, one incoming cue and the actual integer frame count.
The proposal is ephemeral. The revision and proposal ID are 64 lowercase hexadecimal digits.

### 3.3 Indexes and relationships

| Index | Relationship and update policy |
|---|---|
| Source scene + ordered IDs | Derive `part` as `g` followed by the SHA-256 hex of the canonical version, scene number and ordered IDs. Reject collisions with existing keys. Display numbers never enter the key. |
| Shot ID → active unit | Build once per read. Validate contiguous, non-overlapping membership against the full scene. Removing a group restores singleton lookup. |
| Unit basis → plan | Hash the two creative shot records, shared scene direction, language and cue. Exclude playback attachments and measured in and out points. Bind the files and route on the compiled plan. A membership change advances the epoch on affected IDs, including restored singles. Never resurrect an old approval by undoing a split. |
| Plan + clip hash → spans | A different file requires new observations. Keep every historical plan, receipt and source clip. A verified delivery derivative must preserve the frame mapping. A new take of the same pair uses a fresh request ID and the usual approval gate. Keep the existing clip and observed edit until the editor chooses another take. |

Use one resolver for production, review and assembly. Pass the active map explicitly into [scene-parts.js](../../../skills/storyboard/references/scene-parts.js) for production reads. Authoring, image staging and camera review continue to resolve individual shots. The exported review uses a projection of the saved records. Never infer a group from file names, adjacent thumbnails or timestamps. The existing `visual.video.groupPlan` maps several clips to one card and stays separate.

### 3.4 Foreign key checks

| Child | Parent | Constraint |
|---|---|---|
| Group members | Source scene and cards | Exactly two consecutive shots in order |
| Plan part | Active group key or standalone shot ID | Resolve again before approval and reservation |
| Selected take | Plan and receipt | Match ordered IDs, request and media digest |
| Cut frame | Selected clip | Strictly between zero and the probed frame count |

## 4. MCP contract

| Tool | Inputs and result | Side effects |
|---|---|---|
| `video_group_preview` (new) | Episode, source scene and optional overrides → proposal, baseline, ordered units, constraints and alternatives | Local compilation can cache derived crops and voice samples. No upload, plan, reservation or approval. |
| `video_group_apply` (new) | Same preview inputs plus expected revision and proposal ID → saved revision and units | Recompute locally and compare revision and input digests under the episode lock. |
| `video_plan` | Existing fields with `part` set to a returned key → one signed plan and per-shot binding report | Normal planning and provider validation. A member ID inside an active group returns its key and full scope. Never silently expand a solo request. |
| `video_approve`, `video_execute` | Existing exact plan or applicable standing authorization → one job | One reservation per unit. Preserve all existing spend and concurrency checks. |
| `video_status` | Extend `select_take` with observed `cutFrame` for a pair, alongside request ID, plan ID and media hash. | Save the observed cut and selection atomically. Preserve existing dialogue checks. |

### 4.1 Preview and apply request schema

Both operations use the same closed object. Preview omits the two digest fields. Apply requires both. A join names the incoming shot and can supply a cue if the board lacks one. Separate wins over automatic suggestions. Conflicting explicit overrides return an error.

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["episode", "sceneNo"],
  "oneOf": [
    {"not": {"anyOf": [{"required": ["expectedRevision"]}, {"required": ["proposalId"]}]}},
    {"required": ["expectedRevision", "proposalId"]}
  ],
  "properties": {
    "episode": {"type": "string", "minLength": 1},
    "sceneNo": {"type": "integer", "minimum": 1},
    "boundaries": {"type": "array", "items": {
      "type": "object", "additionalProperties": false,
      "required": ["before", "mode"],
      "properties": {
        "before": {"type": "string", "minLength": 1},
        "mode": {"enum": ["join", "separate"]},
        "cue": {"type": "string", "minLength": 1, "maxLength": 500}
      }
    }},
    "expectedRevision": {"type": "string", "pattern": "^[a-f0-9]{64}$"},
    "proposalId": {"type": "string", "pattern": "^[a-f0-9]{64}$"}
  }
}
```

### 4.2 Response schema

Return the current revision on preview and committed revision on apply. The proposal ID binds the preview revision, inputs, candidate partition, cues and asset digests. Preview may return provisional rows before images exist. Apply accepts only resolved group changes and unchanged protected units.

```json
{
  "type": "object",
  "required": ["revision", "proposalId", "baselineFrames", "units", "findings"],
  "properties": {
    "revision": {"type": "string", "pattern": "^[a-f0-9]{64}$"},
    "proposalId": {"type": "string", "pattern": "^[a-f0-9]{64}$"},
    "baselineFrames": {"type": ["integer", "null"], "minimum": 0},
    "units": {"type": "array", "items": {
      "type": "object",
      "required": ["part", "shotIds", "frames", "status"],
      "properties": {
        "part": {"type": "string", "minLength": 1},
        "shotIds": {"type": "array", "minItems": 1, "maxItems": 2, "uniqueItems": true, "items": {"type": "string"}},
        "frames": {"type": ["integer", "null"], "minimum": 1},
        "status": {"enum": ["paired", "provisional", "protected", "single"]},
        "cue": {"type": "string"}
      }
    }},
    "findings": {"type": "array", "items": {
      "type": "object", "required": ["code", "shotIds", "detail"],
      "properties": {"code": {"type": "string"}, "shotIds": {"type": "array", "items": {"type": "string"}}, "detail": {"type": "string"}}
    }}
  }
}
```

### 4.3 Errors

Use the existing MCP error result for a refused request. Return findings for excluded automatic pairs. Never return an executable plan on error.

| Code | Cause | Recovery |
|---|---|---|
| `group_conflict` | Nonadjacent IDs, contradictory overrides, invalid cue or key collision | Identify the first invalid boundary. |
| `group_stale` | Revision, epoch, image or model contract changed | Preview the affected scene again. |
| `group_protected` | Selected, edited, approved or unresolved work overlaps | Preserve the incumbent and report its request ID when available. |
| `group_capacity` | Duration, speech, image or prompt exceeds the actual contract | Show the failing input and valid separate calls. |
| `group_member` | Caller named a member of an active unit | Return scope and separate option. |
| `group_route`, `group_continuity`, `group_cue` | Wrong adapter, unmatched staging or missing cue | Recheck the affected camera setups. |
| `group_solo`, `group_separate` | Individual rendering or an explicit boundary | Preserve the existing call. |
| `group_duration`, `group_voices` | Excess duration or more than two voices | Separate the shots. |
| `group_delivery_review` | Private thought and visible speech share a candidate | Inspect the mouth and voice changes during playback. |
| `group_spans` | Missing or invalid measured coverage | Review the actual take before attachment. |

## 5. Sequence diagrams

### Normal path

```mermaid
sequenceDiagram
    actor Editor
    participant Planner
    participant Store
    participant H3
    Editor->>Planner: Preview one scene
    Planner->>Store: Read shots, inputs, approvals and jobs
    Planner-->>Editor: Ordered calls, findings and digests
    Editor->>Planner: Apply reviewed proposal
    Planner->>Store: Lock, compare and save the grouping
    Editor->>Planner: Refresh the static episode review
    Editor->>Planner: Plan and approve the saved part
    Planner->>Store: Verify membership and reserve once
    Planner->>H3: One native request with two views
    H3-->>Editor: One video and soundtrack
    Editor->>Store: Pin verified file and observed cut
```

### Changed inputs

```mermaid
sequenceDiagram
    actor Editor
    participant Planner
    participant Store
    Editor->>Planner: Apply previous proposal
    Planner->>Store: Read active locks and current assets
    alt Work protected
        Planner-->>Editor: Preserve the original request
    else Asset or order changed
        Planner-->>Editor: Reject stale proposal
    end
    Note over Planner,Store: No reservation or submission
```

## 6. Logic design

```pseudo
Read the complete scene and retain protected units.
For each adjacent boundary:
    Exclude editorial cuts, changed location state, missing guidance and incompatible inputs.
    Compile both camera setups with one total on the H3 grid.
    Keep only candidates that bind every required picture and native turn.
For each ordered prefix:
    Extend its best shorter prefixes by one single or a feasible pair.
    Honor forced pairs and explicit separations.
    Prefer fewer calls, fewer frames, then a lower sum of squared pair frame counts.
On apply:
    Rebuild the proposal and compare revision and proposal identifiers.
    Check the live inputs under lock and advance epochs on changed units.
On playback:
    Require a measured cut for paired selection.
    Verify the two half-open edit intervals against that cut.
```

## 7. Error policy

| Area | Handling |
|---|---|
| Candidate | Report the reason and keep singles. An impossible explicit join fails. |
| Authoring | Preview works at storyboard stage. Keep the normal camera and prompt gates for paid planning. |
| Approval | Reject stale membership or input revisions. Never create a substitute paid request. |
| Recovery | Preserve the original receipt and selection during regrouping. |
| Edit | Reject guessed or overlapping spans and selections whose file changed. |

## 8. Non-functional requirements

**Performance.** At most one local compilation per eligible edge. The recurrence examines two alternatives per prefix. Keep network calls and pixel decoding outside the grouping transaction.

**Security.** Use the episode's configured model and production gateway. No approval, credential, spend exception or external call belongs in group preview or apply. Compare media hashes on selection.

**Availability.** Existing records require no migration. The state store is authoritative if an export fails. Retry the static export without resubmitting a render. Keep the group-aware server and review shell together.

## 9. Test strategy overview

| Level | Verification |
|---|---|
| Unit | Partition tie, conflict, time limit and cut exclusions |
| Integration | Local H3 payload, SHA comparison, two speakers, per-shot guides and attempt lineage |
| Review | Render the exported static board and inspect the request count, pair links and references |
| Assembly | Check observed spans and native audio ownership |
| Optional production pilot | With separate authorization compare matched solo and paired takes on accepted footage, intelligibility, identity, failed attempts and elapsed time. Include the cost of discarded footage. |

### 9.1 Required test cases

- [x] Retain six original shot IDs and require four calls with 972 frames.
- [x] Refuse a member-only plan, conflicting joins and stale proposals.
- [x] Verify both numbered views and required pictures in one mock dispatch.
- [x] Preserve approvals, selected work and single-shot production.
- [x] Reject invalid edit intervals and verify the exported episode review.
- [x] Run the full server and skill checks before sign-off.

## 10. HITL triggers

### 10.1 Principles

| Trigger | Decision |
|---|---|
| T1 | Ask about unresolved editorial intent. |
| T2 | Ask before expanding spending or access permissions. |
| T3 | Ask before replacing an external dependency. |
| T4 | Ask before overwriting protected work. |

### 10.2 Feature decisions

| ID | Trigger | Item | Options and default |
|---|---|---|---|
| HITL-01 | T1 | Pair size in §1 | Two shots as specified. Defer larger groups. |
| HITL-02 | T2 | Paid pilot in §9 | Keep offline until production is authorized. |
| HITL-03 | T3 | Model in §2 | Use configured H3. Ask before switching providers. |
| HITL-04 | T4 | Protected shots in BR-04 | Retain the unit. Obtain an explicit replacement decision before discarding footage. |

### 10.3 Questions

Ask one direct question. Give two to four options with the impact of each. Put the recommended safe option first. Allow a free-text answer and record the resulting decision in the relevant section.

### 10.4 Anti-HITL

Resolve variable names, formatting, logging levels, file layout, import order, DTO and entity separation, minor HTTP status choices and equivalent test fixtures locally.
