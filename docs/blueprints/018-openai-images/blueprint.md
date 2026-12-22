# 018 · OpenAI image generation and editing in Social Flow

**Revised after Antigravity review · 2026-12-22 · baseline Social Flow 0.136.12 at `096d2456`**

[Implementation and limits](implementation.md) · [Antigravity findings and fixes](antigravity-review.md)

This blueprint includes future acceptance targets. The implementation guide records the exact supported controls and deployment limits. The baseline inventory below describes the code before this change.

Extend the existing `gpt-image` engine. Keep one selection, one quote and one receipt per request across direct Images, Responses and eligible Batch calls. The key change is to bind each edit to a specific source and each output to an independently verifiable file. The model ID alone cannot describe either relationship.

[API evidence and compatibility](api-matrix.md) · [Proposed schema](contract.schema.json) · [Example cases](examples.json) · [Independent design review](review.md)

## 1. Overview

### 1.1 Purpose

A producer can request four lighting studies, select one, circle the lamp for a color change and keep the original face and framing available for comparison. A later retry must neither purchase the same request twice nor overwrite the selected frame. This document proposes behavior. It makes no provider call and changes no project selection.

### 1.2 Baseline before this change

| Current path | Observed behavior | Proposed change |
| --- | --- | --- |
| [Model contracts](../../../server/src/image-models.ts), [registry](../../../server/src/image-registry.ts), [generated catalog](../../../skills/_shared/image-catalog.json) | No 2.6 records. Both 2.5 variants listed as unimplemented. GPT Image 2 has no shutdown date. | Centralize exact IDs, family traits, lifecycle, evidence and route-specific constraints. Generate every view. |
| [Settings](../../../skills/_shared/model-settings.js), [selector](../../../skills/_shared/image-selection.js), [tool declarations](../../../server/src/tools.ts) | Separate lists and startup filtering can disagree. Settings cap quality at high. | Derive selection checks and advertised fields from the same contract. Recheck date and scope at execution. |
| [Client](../../../server/src/image-client.ts), [handlers](../../../server/src/handlers.ts) | Two SDK calls hardcode one result. The extractor reads the first and reports the requested model. Editing sends multipart, one source MIME and an optional mask. | Introduce explicit encoders and a common decoder for all final items and provider metadata. |
| [Composition](../../../server/src/image-composition.ts), [storyboard](../../../server/src/storyboard.ts), [panels](../../../server/src/character-panel.ts) | A guide can precede an edit target. Mixed sources may be converted to PNG. Shots and panels immediately register one PNG. | Bind target, guides and references by role. Preserve native bytes and separate candidate selection from generation. |
| [Routing](../../../server/src/image-routing.ts), [state](../../../server/src/image-state.ts), [media](../../../server/src/image-media.ts) | Plan stores both input and parsed arguments. Strict v1 state tracks one file. Replay checks one hash. The verifier decodes one raster frame. | Use private inputs, versioned state, a manifest of output slots, typed verification and local recovery. |
| [Pricing](../../../server/src/image-pricing.ts), [ledger](../../../server/src/usage-ledger.ts), [forecast](../../../skills/autoproduce/references/cost-preview.js) | Token math exists. Historical estimates use GPT Image 2 quality keys. | Quote the actual route, track unresolved costs and deduplicate provider usage. |

### 1.3 Scope

Cover the [four current aliases, two dated 2.5 snapshots and two deprecated 2 IDs](api-matrix.md#models-and-lifetime). Support text generation, reference composition, masked and annotated edits, extension by editing a supplied canvas, three continuation methods, previews, multiple outputs, SVG, GIF, files and eligible batches. A disabled or undocumented combination must explain its status. Retain historical receipts for retired IDs. Do not implement DALL·E variations as a GPT endpoint.

This is opt-in API support. Keep [workspace rules](../../../AGENTS.md), current user instructions, [media directives](../../directives/media-routing-and-local-genai.md) and [channel rules](../../directives/channel-overrides.md) in effect. Google Flow via Ego Lite and Nano Banana at 2K remain the default where directed. Host image tools, direct OpenAI billing and Gemini fallback approvals remain distinct. No publishing, automatic provider change, default replacement for readable text, migration of approved media, speech or video model changes.

### 1.4 Acceptance targets

| Measure | Release criterion |
| --- | --- |
| Coverage | Every listed ID has an explicit status for each route. All valid fixture combinations reach the intended encoder. Every denied case stops before network I/O. |
| Fidelity of the contract | All source roles, output slots, accepted fields and cost components survive plan → wire → receipt. Zero ignored options. |
| Recovery | One paid submission per planned request under concurrent execution, lost acknowledgement, replay and process restart tests. No missing billed candidate is reported as complete. |
| Compatibility | Existing v1 completed outputs remain readable and replayable locally. Zero changes to unrelated provider payload fixtures, approved boards or saved defaults. |

## 2. Functional specification

### 2.1 Actors

The producer chooses the model, spending scope and final asset. Skills resolve the applicable policy and collect intent. The server validates the selection, builds the wire request and owns the ledger. The provider supplies result bytes and optional usage. An editor checks accuracy, identity, framing, text and unwanted changes.

### 2.2 User journey

```mermaid
journey
    title Revise a product shot
    section Plan
      Pick a permitted renderer and exact framing: 4: Producer
      Inspect sources and price: 5: Producer
    section Create
      Generate candidates once: 4: Server
      Compare candidates and choose one: 5: Editor
    section Edit
      Mark the lamp on the selected original: 4: Editor
      Verify the new file and compare the face: 5: Editor
      Attach the selected version: 5: Producer
```

### 2.3 Rules

| ID | Decision |
| --- | --- |
| BR-01 | First establish the applicable route from instructions. In a permitted OpenAI scope, preserve existing selector precedence. The snapshot, workspace or board supplies the base. Explicit episode then matching shot overrides refine it. A plan's model and engine are assertions. Never interpret the request for this design, a detected key or a failed Flow attempt as permission to change provider. |
| BR-02 | Check adapter installation, model lifetime, endpoint support, project access and local policy separately. Report unknown entitlement. Never claim that listing a model proves an optional feature works. |
| BR-03 | Preserve the existing non-Codex readable-text directive where applicable. On shutdown report the blocked exact choice and request a replacement for that scope. Do not rewrite any historical selection. An explicit replacement for a single asset stays local to that asset. |
| BR-04 | Require the original full frame first for targeted edits. In a composition with no edit target preserve authored order. Rebuild numbered prompt references after role ordering and include the mapping in review. Reject conflicting targets, excess references or a mask paired with markup. |
| BR-05 | Every planned angle, insert, reaction and close-up gets its own full-frame reference. Preserve the original shot size, depth, camera, eyeline and native pixel dimensions. No cropping, digital enlargement, fallback size or automatic redraw to pass verification. Verify each cut's source chain before delivery. |
| BR-06 | Use existing paid authorization and a positive reservation before any paid call. A new storage scope, model change, asynchronous submission or extra paid attempt outside the approved scope requires a new decision. Ordinary covered work does not. |
| BR-07 | Keep prompts, signed URLs, input data, tokens and intermediate images out of summaries and logs. Show the selected source roles, output count, estimated exposure, retention and conditional features before dispatch. |
| BR-08 | Preserve existing single-image registration when its checks pass. For several candidates, leave the active slot unchanged until one verified result is selected. A decoded file still needs visual review. |

### 2.4 Everyday choices

Prefer direct Images for a single authored prompt, a batch of candidates or markup. Use Responses when the producer wants a conversational edit and accepts a mainline model rewriting the prompt. Use direct encrypted state when continuity must survive without a saved provider conversation. Use Batch for independent deferred jobs only. Choosing Flare for a draft never authorizes switching the selected final to Sunburst.

## 3. Data model

### 3.1 Records and relationships

```mermaid
erDiagram
    CAPABILITY ||--o{ PLAN : constrains
    PLAN ||--o{ INPUT : binds
    PLAN ||--o| JOB : reserves
    JOB ||--o{ OUTPUT : verifies
    JOB ||--o{ CHARGE : accounts
    OUTPUT o|--o{ INPUT : supplies
    OUTPUT ||--o| TURN : anchors
    TURN o|--o{ PLAN : continues
    BATCH o|--|{ JOB : groups
```

### 3.2 File schemas

Use the existing filesystem and lock. The table describes persisted JSON records in place of SQL DDL. All new IDs are local unless a provider field is named. Each record belongs to the canonical workspace and plan revision.

| Record | Key | Fields and constraints |
| --- | --- | --- |
| Capability | exact model ID + revision | family, variant, dated snapshot if any, shutdown, per-route status, unsupported reason, allowed values, dependencies, price revision, source links, checked date. A provider update changes the revision. |
| Plan | SHA-256 of canonical plan body | version, directory, assetId, requestId, selection, source, contextRevision, provider scope fingerprint, operation, route, transport, mode, normalized options, prompt digest, ordered input descriptors, output slots, target revision, quote, authorization revision and scope (provider, model, asset, amount, mode), retention policy and expiry, upload consent, continuation digest and exact transmitted payload digests (excluding randomized multipart boundaries). No credential in hash input. |
| Input | plan ID + ordinal or named auxiliary role | role, source kind, private handle, SHA-256 of verified bytes when available, MIME, oriented dimensions, byte count, provenance, parent output key, reference assurance. Record original and transmitted hashes separately for an approved conversion. |
| Job | directory + requestId, unique | planId, assetId, tool, status, owner, timestamps, reserveUsd, spentUsd if known, evidence, providerId (HTTP request), responseId, batchKey, usage, requested and reported model, review and output slots. Preserve absence of a reported model. |
| Output | job + zero-based index | path, state, digest, MIME, bytes, width and height or SVG viewport, measured frames and timing if animated, itemId, role, revised prompt handle, verification and review. Persist selected index separately. |
| Turn | output key | protocol, parent, firstSavedAt, expiresAt where known, scope fingerprint, state digest and private handle or provider continuation ID. Pin the exact original and latest output hashes. |
| Charge | job + component + provider event identity | image, outer or SVG author, model, processing tier, usage and units, evidence level, rate revision and amount. One settled event per component. |
| Batch | digest of ordered child plan IDs and batch policy | endpoint, model, remote batch ID, owned file IDs, deadlines, status, custom ID map, per-line outcome and cleanup record. Each line references one job. |

### 3.3 Storage and lookup

Retain `.work/image-routing/plans/<planId>.json` and `state.json`. Put private blobs under `.work/image-routing/private/` using opaque handles and mode 0600, directories 0700. A local handle resolves only within its directory. Store bytes once. Omit base64, full remote URLs, edit tokens and raw provider bodies from public plans, receipts, board records and status. Keep an immutable verified output even after expiring private state. Protect the token as carefully as its image.

Look up jobs by request ID, then scan active jobs under the existing lock for per-asset attempts, path collisions, outstanding cost and concurrency. Index batch lines by custom ID and response items by call ID. Keep bulk payloads outside the locked state. No lock spans an HTTP call.

### 3.4 Referential integrity and compatibility

A child can point only to a verified result for the same approved scope. A turn may branch, but each branch references an immutable parent. Reject cycles, wrong accounts, altered bytes, ambiguous indexes and missing parents. Caller-supplied URLs and raw provider IDs cannot assert ownership of an earlier turn.

Read v1 and v2. Block migration while any v1 job is submitting, pending or uncertain. After the last active writer settles, back up the original under the directory lock and publish v2 atomically. Keep prior jobs, charges and request IDs. Old readers must fail closed on v2.

## 4. API contract

### 4.1 Plugin entry points and provider endpoints

Keep the two existing adapters and one engine. Use the transport field to choose a wire encoder. The [wire field table](api-matrix.md#request-fields) and [provider operations](api-matrix.md#discovery-files-asynchronous-work-and-controls) are part of this contract.

| MCP surface | Request | Outcome |
| --- | --- | --- |
| `image_catalog` | Existing `engine` and `operation` filters. Add optional `model` and `api` under `engine:"gpt-image"`. | Offline. Return existing adapter schemas plus exact eligibility, required combinations, restrictions and source date. Show historical entries separately from selectable IDs. |
| `capability_status` and `image_access` | Keep offline credential presence checks. Add an explicit `image_access` diagnostic for model IDs and project scope. | Optional read-only `GET /v1/models` or `GET /v1/models/{id}`. No paid test, key exposure, upload or automatic provider switch. |
| `project_manage` | `models.image` keeps `engine:"gpt-image"`, exact `model`, optional `quality`. | A new or changed selection must be runnable. Preserve retired selections on reads. Keep API, retention, complexity and count on the request unless a future settings revision explicitly saves them. |
| `image_plan` | Current `directory, assetId, requestId, operation, reserveUsd, args`. Optional engine, model and tool remain assertions. | Resolve, validate and persist. Return `id`, requested and effective settings, output slots, source roles, quote, retention and warnings. No provider network access. |
| `image_execute` | Existing `directory, planId`. | Execute exactly that immediate plan. Direct JSON generation, multipart or JSON edits, or Responses. Reject batch-bound plans here. Keep `flowLimit` and `apiApproval` exclusive to Flow. |
| `gpt_image_text2img` and `gpt_image_img2img` | Require `imageContext` on every paid request. Preserve legacy source arrays, MIME, mask and `savePath`. | Route both tools through the same managed selection, reservation, state and output checks. |
| `shot_image` and `character_panel` | Add scoped `openai` options for permitted model features. Source roles, target, IDs, framing and paths remain authoritative in their composers. | One verified PNG follows current registration. Multiple PNGs require `action:"select"` with `planId` and zero-based `index`, followed by the existing recorder. Add `action:"plan"` for deferred jobs. No unverified board writes. |
| `image_status` | Current `read`, `refresh` and `reconcile`. Add `cancel` for an identified, cancellable background response. | Local read by default. Refresh an existing provider resource or staged result. Direct Images has no documented result lookup by HTTP request ID. Never enter GenAI replay logic for OpenAI. |
| `image_batch` | `directory` and `action`. `plan` takes distinct plan IDs. `submit/read/refresh/cancel` take a local batch key. | Plan validates membership and totals locally. Submit sends one approved JSONL file and one batch. Refresh collects both output files. Cancel only the requested batch with authorization. |
| `image_files` | `directory`, `action:register/upload/read/delete`, local handle or source, retention and target project. | Import verified references, upload scoped originals, inspect file metadata or delete an explicitly identified owned remote file. Separate permission for storage. Dedicated file I/O never triggers rendering. |

Expose the managed tools in all profiles. Keep legacy GPT adapters in their existing compatibility profiles. Resolve live credentials only for operations that contact the provider.

### 4.2 Request and response schema

[contract.schema.json](contract.schema.json) defines the proposed **normalized GPT plan input** and **public managed result**. [examples.json](examples.json) gives positive and negative structural fixtures. The request schema covers the `image_plan` envelope after selection binding, legacy argument conversion and defaults. Omitted assertions on today's public input remain legal. Validate raw fields before normalization. Apply the registry's date, size arithmetic, authorization, reference, account and transport rules after schema validation. Normalize the legacy adapter model and quality after selection binding. Reject disagreement with the resolved values. Keep the model at plan level and the effective quality in arguments. Keep the flat outer Zod object so `fields()` and `adapterParameters()` can enumerate it. Put tagged unions inside fields and publish cross-field conditions alongside `parameters.common/options`.

| Name | Contract |
| --- | --- |
| `args.api` | `images` by default or explicit `responses`. `mode` selects `sync`, `background` or `batch`. `encoding` specifies `json` or `multipart`. Generation and Responses use JSON. Direct local uploads may use multipart. Batch rows use JSON. |
| `args.sources[]` | Ordered `{role,kind,value}`. Role is `target`, `reference` or `guide`. Use a workspace path, base64 data URL or registered OpenAI file ID. Reject remote URLs. Only one locator per item. `mask` and `markup` are separate locators. |
| `args.continuation` | `{kind,requestId?,index?}`. `save` starts a stored edit. `capture` requests local retention of encrypted state when returned. `stored/state/response/item` resolve an immutable prior output. No raw edit token supplied by the agent. |
| `args.responses` | Required only on Responses. Contains approved outer `model`, `action`, `store`, `maxOutputTokens`. Set outer tool choice and count in the adapter. Previous response or item requires an accessible stored parent. |
| `args.svg`, `frameCount`, `frameDurationMs` | Map only when the matching format and authorization are present. `svg.model` and `svg.reasoning.effort` use the author's capability contract. No implicit secondary purchase. |
| `outputs[]` | Every reserved slot has an index, state and path. Verified files carry digest, actual MIME and measured geometry. Missing or invalid slots carry evidence. For a single result retain `outputPath` and `output`. For multiple results leave them null until selection. |
| `providerId`, `responseId`, `itemId` | HTTP `x-request-id`, Responses ID and image item ID have separate namespaces. `requestId` is always local. A stored-edit header can continue an eligible edit only. |
| `usage`, `billing`, `readiness` | Return sanitized units, reservation and the measured estimate when attributable. Separate file validation and visual review. Return no base64 in managed results. |

Reject unconfigured OpenAI submissions with `image_context_required`. The adapter never selects an alternative provider or model after retirement.

### 4.3 Mapping and implementation boundaries

**Direct.** Send `POST /v1/images/generations` or `POST /v1/images/edits`. Choose JSON when mixing reference types or saving a turn. Convert verified local sources to data URLs for JSON. Use repeated file parts for multipart. Map public camel case to wire snake case through an exhaustive allowlist. Reject mutually exclusive legacy and new fields before building a request.

**Conversation.** Send `POST /v1/responses` with the [tool shape and item rules](api-matrix.md#responses-api). Require `edit` for edits and `generate` or explicit `auto` for text. Reject a conflicting returned action.

**Transport.** Use the native Node fetch implementation with explicit JSON and multipart encoders, a pinned origin, no redirects and no automatic retries. Keep the locked SDK dependency unchanged for other callers. The installed high-level edit helper cannot distinguish the required JSON edits from multipart uploads.

**Discovery and errors.** Expose `implemented`, `lifecycle`, `supported`, `access` and `policy` as separate properties with reasons. The failure envelope extends `isError:true` with `code`, `stage`, local request/plan IDs, available provider IDs, `retryableRead`, `retainedUsd` and a redacted remediation. Section 7 defines dispositions.

## 5. Sequences

### 5.1 A managed edit with a selected result

```mermaid
sequenceDiagram
    participant E as Editor
    participant P as Planner
    participant S as Local state
    participant A as OpenAI
    E->>P: Choose target, edit, options and reservation
    P->>S: Save plan and ordered input digests
    P-->>E: Plan ID, quote, output slots and retention
    E->>P: Execute authorized plan
    P->>S: Recheck and reserve job under lock
    P->>A: Send exactly one edit outside lock
    A-->>P: Request ID, results and optional usage
    P->>S: Journal evidence, stage and verify every slot
    P-->>E: Candidate manifests, unreviewed
    E->>P: Select verified candidate
    P->>S: Recheck target revision and attach once
```

### 5.2 Lost acknowledgement or local failure

```mermaid
sequenceDiagram
    participant C as Caller
    participant R as Router
    participant S as Local state
    participant A as OpenAI
    C->>R: Execute plan
    R->>S: Reserve and persist submitting
    R->>A: POST once
    alt Connection lost without terminal evidence
        R->>S: Record submission_unknown and retain reservation
        C->>R: Repeat request ID
        R-->>C: Return pending receipt, no second POST
    else Terminal bytes staged but publication interrupted
        R->>S: Keep provider evidence and staged digest
        C->>R: Refresh
        R->>S: Verify staged bytes and finish local commit
        R-->>C: Recovered receipt
    end
```

## 6. Business logic

### 6.1 Compile and execute

```pseudo
IF a receipt exists for this directory and request ID
    REQUIRE the same plan digest
    IF completed THEN verify every saved hash and return local results
    ELSE return recorded status without submitting
RESOLVE permitted selection and operation
REQUIRE exact capability for model, route, mode, format and current date
NORMALIZE defaults and resolve each source role and parent
VERIFY the plan digest, ordered bytes, target revision, scope and quote
WITH the directory lock
    RECHECK ownership, policy, authorization scope, retention, plan and input digests
    RECHECK budget, path reservations, attempts and pending jobs
    RESERVE one job and all output paths atomically
SEND one encoded request outside the lock
RECORD provider identity and billing evidence before publishing files
VERIFY all final results and persist one manifest
IF verified single shot or panel THEN run its existing guarded recorder
OTHERWISE expose candidates or a recovery action
```

### 6.2 Input integrity and continuations

Bind provider and project, region, allowed output count, maximum spend, every external write, asynchronous mode, retention, file owner, effective options and all transmitted source hashes into the immutable plan. Fail before reservation if a required scope is absent. An existing generation allowance alone cannot authorize remote storage or background or Batch work. Prepare immutable private input bytes before locking. Recheck their digests and the selection, policy, consent and authorization revisions under the same lock as the reservation. Send only the captured bytes. For externally resolved locators bind exactly what is transmitted, including the locator digest and the scope of the approved exception.

A local plan never fetches remote data. Reject raw HTTPS locators. Verify every registered file against local bytes during a separately authorized file operation. Reject a different project, expired file or changed input. Never rewrite an authored prompt to compensate for source reordering.

Resolve the [three continuation protocols](api-matrix.md#three-continuation-protocols) from the parent receipt. `stored` supplies no new images. `state` injects the unchanged previous image first, followed by the optional newly supplied reference. `response` and `item` place the provider IDs only in the Responses request. First-turn `capture` and subsequent `state` require one raster per turn, no previews, mask or markup. Mark a valid image with missing state as usable but unable to continue. A chain cannot silently fall back to a new edit.

### 6.3 Output integrity and recovery

Reserve `savePath` for one output. For multiple outputs reserve deterministic siblings such as `study-01.png` through `study-04.png` in index order. Derive all names before the shot path guard. Keep every path inside the authorized root, reject symlink escape, existing files, input aliases and active reservations. Never stage over a source. Save provider bytes to private exclusive files, sync and journal each digest. Publish by exclusive creation on the same filesystem and atomically commit the manifest last. On restart, recover verified slots by digest. Quarantine mismatches or surplus items. The manifest is the visibility boundary for consumers. No partial file list counts as complete.

At the public boundary construct the response from allowlisted scalar fields. Reject slots unless their count equals the plan count and indexes are unique and contiguous from zero. Paths must match reserved paths exactly. For a completed single result, `outputPath` and `output` must equal the sole verified slot's path and metadata. A multi-result selection must be in range and project exactly that slot. Before selection both fields stay null. A completed response cannot carry an error. An incomplete job cannot expose an active selection. Keep raw usage and provider errors private. Never serialize binary strings into a public result. Enforce these equality and cross-record checks at runtime in addition to the structural schema.

Track `submitting → pending → completed` for asynchronous work. A synchronous job can go directly from `submitting` to `completed`. Use `submission_unknown` on ambiguity and `failed` for confirmed terminal errors or invalid terminal output. Keep provider completion, staged state, billing and registration independent. If attaching fails after a successful render, retry only the guarded local attachment. For an unknown submission block a new ID for the same asset until reconciliation. Reserve active capacity for pending and unknown work, including across processes. For an unqueryable direct attempt, an operator can provide evidence and attest that the executor stopped. Closing it while retaining its reservation releases the concurrency slot. No elapsed time alone authorizes this.

For `shot_image` and `character_panel` preserve the originating request and pre-edit target revision. Verify the selected index, file hash, sheet or board fingerprint and ordered sources again before recording. Existing `shot_image action:complete` stays a host handoff. Use a distinct selection action for API candidates. Keep storyboard and panel slots PNG-only. Offer SVG/GIF, JPEG and WebP through generic asset requests. No implicit rasterization, enlargement or first-frame substitution.

### 6.4 Batch transaction

Group independent Batch children by directory, endpoint, exact model and project. Require a common authorization and distinct asset IDs. Reserve all children under one lock with an explicit Batch item limit and a common budget. Reject excessive groups without splitting. Foreground requests use their own concurrency limit.

Serialize remote mutations with a kernel lock per batch. Journal the upload intent and use a digest filename. Persist the input ID and `submissionStarted:true` before a batch POST. Never repeat either POST on ambiguity. Paginate the resource lists and recover exactly one match. Even an empty list cannot release funds after submission started. Reserve orphan cleanup for an explicitly identified upload that never reached a batch POST. Join outputs and errors by unique custom ID.

## 7. Error handling

| Stage | Code or signal | Action and cost treatment |
| --- | --- | --- |
| Selection | `image_selection_mismatch`, `image_model_retired`, `image_model_selection_required` | Reject before reservation. List exact eligible alternatives. Preserve existing selection. |
| Input | `image_argument_unsupported`, `image_mask_invalid`, `image_reference_limit`, `image_turn_invalid` | Identify the field and constraint. No truncation, source reordering without prompt remapping, conversion or dropping options. |
| Capability | `image_feature_unavailable`, `image_provider_unconfigured` | Distinguish unsupported, unknown, inaccessible and unconfigured. Expose the evidence date and actionable reason. No speculative paid probe. |
| Policy and budget | `image_context_required`, `shot_image_required`, `image_quote_required`, `image_budget_exceeded` | Stop before external writes. Authorization, configuration and an estimate serve different purposes. |
| Local state | `image_plan_stale`, `image_state_busy`, `image_cached_output_changed` | Replan stale unsubmitted inputs. Retry only lock acquisition on contention. Preserve evidence of changed completed files. |
| Provider rejects | 400/401/403/404/422, `image_generation_user_error`, `moderation_blocked` | Save sanitized HTTP status, code, rejection stage and request ID. A definite rejection is terminal. No automatic moderation or prompt change. Release only verified unspent funds. |
| Capacity | 429 | Separate quota from rate throttling. Observe reset headers for reads and new authorized work. No background resubmission of a paid call. |
| Ambiguous write | Disconnect, timeout, unconfirmed 5xx, interrupted SSE | Persist `submission_unknown` and hold the reservation. Query by resource ID if one exists. Otherwise require terminal and billing evidence for reconciliation. |
| Output | `image_output_invalid`, `image_output_count_mismatch`, `image_model_mismatch` | Retain valid files privately, provider metadata and incurred charges. Compare reported IDs with exact selection or the published snapshot of an alias. An absent echo keeps the model unverified and permits the verified output to be saved. Require a new decision for a new paid attempt. |
| Unexpected failure | Crash, disk full, corrupt state, incomplete manifest | Fail closed. Recover from the journal, verify staged files and report remaining slots. Never clear the journal to unblock another payment. |

## 8. Non-functional requirements

### 8.1 Performance and accounting

Proposed local targets on a Node 20+ test runner with 100 existing jobs are P95 under 100 ms for catalog and state reads and under 300 ms for a text plan, measured over 100 warm calls. Measure hashing, external latency and decoding separately. Start with one concurrent paid call unless authorized otherwise. Enforce the existing 1–16 concurrent bound alongside account RPM, IPM and token limits. Backpressure queues independently of the filesystem lock. Prefer workspace paths to base64 over the [128 MiB stdio transport](../../../server/src/index.ts). Bound uploads, total bytes, decoded pixels, XML depth, preview count and temporary storage. Stream batch files line by line.

Use the [published units and example](api-matrix.md#charges-and-evidence). The estimate includes all requested outputs, inputs including prior turns, maximum preview count, author and mainline costs. For unknown consumption require a positive caller estimate with named exclusions and uncertainty. A reservation limits application dispatch, never the provider invoice. Show the reserve and how it was estimated. The budget check adds opening spend, known settled amounts, outstanding reservations and the new charge. An unknown component keeps at least the original reservation or known accrued amount, whichever is greater. Never zero it on a local failure. Record actual overruns and stop further spending above the ceiling.

Record one routed usage event per job, including each batch child, with an immutable settlement key. Reconcile it by key when delayed evidence arrives. The Images receipt owns cost attribution. Avoid duplicate entries from the adapter, outer handler, preview events, retries and parent batch. Retain legacy price keys for old reports. Display uncertain forecasts as estimates, especially for `auto` and Responses.

### 8.2 Security and retention

Read `OPENAI_API_KEY` from the server environment at dispatch. Keep credentials outside settings, docs, logs, status and plans. For multi-project deployments derive a non-secret account, project and region binding from approved configuration. Do not use a raw key as a fingerprint. Block stateful operations when the binding cannot be established. Honor the retention matrix in the [API evidence](api-matrix.md#discovery-files-asynchronous-work-and-controls). Use stateless behavior by default, no implicit remote persistence, and explicit scopes for saving, background work, file uploads and Batch. Set a local expiry for transient blobs, default 24 hours after terminal processing, subject to any stricter policy. Retained continuation data needs a declared lifetime. Clean up only owned files and never delete a selected source as part of a cache purge.

Use bounded parsers and a non-networked decoder. Only static, verified SVG may be offered for download. Never insert generated markup into storyboard HTML. Scan errors, receipts, event details, test fixtures and MCP content for private values. Keep a redacted request identifier for support. No live credentials in tests.

### 8.3 Availability and recovery

Continue local status and recovery during outages, key removal or model retirement. Default to read-only status on unsupported retrieval paths. Use bounded backoff with jitter for safe polling, configurable deadlines and explicit cancellation. When streaming, report progress through negotiated MCP notifications or private previews visible by status. Avoid accumulating preview payloads in conversation history. A terminal primary result has priority over a delayed preview.

### 8.4 Delivery order and rollback

| Phase | Change set | Exit condition |
| --- | --- | --- |
| A · Catalog and historical safety | `image-models.ts`, `image-registry.ts`, `adapter-parameters.ts`, `tools.ts`, `capability-status.ts`, `model-settings.js` and `image-selection.js`. Add v2 readers to `image-state.ts` before enabling writes. | Offline parity for all eight IDs, historical migration and runtime date transitions. Mark pending adapters unavailable until their phase passes. |
| B · Direct generation and editing | `image-client.ts`, `image-routing.ts`, `image-composition.ts`, `handlers.ts`, `image-media.ts`, `image-pricing.ts` and `usage-ledger.ts`. Add transport mapping, JSON and multipart, multi-output verification, mask, markup, native sizes and billing. | Wire captures and recovery fixtures pass for all eligible IDs. No stage silently falls back. |
| C · Production integration | `storyboard.ts`, `character-panel.ts`, `shot-image-basis.ts`, tool schemas, status, file controls, stored/encrypted turns, previews, SVG and GIF verifiers. | Existing shot guards, panel continuity and full-frame checks pass. Optional formats stay gated per project. |
| D · Conversations and Batch | Separate Responses and Batch encoders and collectors behind the same plan. Extend `image_status`, profiles, ledger and recovery. | Conditional combinations have recorded evidence. Cancellation, ordering, data controls and partial charges pass. |
| E · Distribution | Update [routing](../../../skills/_shared/image-routing.md), [selection](../../../skills/_shared/model-settings.md), [project setup](../../../skills/project-init/SKILL.md), [shot generation](../../../skills/generate-cut-images/SKILL.md), [still generation](../../../skills/produce/references/still-generation.md), cover, branding, novel, growth and autoproduce instructions and reports. Refresh README, configuration and tool contracts. | Rebuild with [build-image-catalog.mjs](../../../server/build-image-catalog.mjs) and the server build. Include generated catalog, modules and bundles. Verify discovery and selection in the packaged plugin. |

Ship contract, tests and generated artifacts together for every enabled phase. On rollback disable new submissions by feature, leave the v2 reader and collectors running, and reconcile pending jobs. Never restore a stale budget file over real charges. Do not revert to a v1-only writer while v2 state exists.

## 9. Test strategy

These are proposed cases. Current baseline tests do not certify a provider feature. Use the existing one-file-per-module policy. Create a test file only for a genuinely new module. Fixtures contain synthetic bytes and fake transport. Test both tool prefixes and the bundled MCP surface.

| Layer | Existing test home under [server/test](../../../server/test) | Evidence required |
| --- | --- | --- |
| Contract | `image-models.test.mjs`, `model-settings.test.mjs`, `image-selection.test.mjs`, `adapter-parameters.test.mjs`, `tool-profiles.test.mjs` | Settings, catalog, tool schemas, profiles and exact dispatch ID agree. Test before, at and after cutoff with an already running server. |
| Transport | `image-client.test.mjs` | Capture exact URLs, JSON, multipart boundaries, ordered file parts, zero values, omitted fields, headers and SSE. Fail on a second write. |
| Media | `image-media.test.mjs`, `image-composition.test.mjs` | Check orientation, alpha, format, dimensions, full sequence and parser safety. Preserve original and transmitted input identities. |
| Recovery | `image-routing.test.mjs`, `usage-ledger.test.mjs` | Simulate concurrent owners, stale selection, billing uncertainty, partial failures, settlement, expiry, replay and mixed v1/v2 history. |
| Production | `storyboard.test.mjs`, `character-panel.test.mjs`, `shot-image-basis.test.mjs` | Check protected destinations, target revision, source order, native sizes, selection, continuity and separate review. |
| Release | Clean checkout, built bundle and skill catalog | Run `npm run check` in `server`, `node skills/platform-guide/references/skill-lint.js` at root and `npm run check:dist` in `server` after tracked outputs are rebuilt. |

### 9.1 Acceptance cases

- [ ] For each eligible exact ID run a text and an edit fixture. Reject unknown suffixes, retired names and unsupported tool or route combinations. Recover historical outputs after shutdown.
- [ ] Accept 2048×1152 and 1152×2048. Reject 1920×1080, out-of-range area and 17 inputs. Warn on experimental 2.5 dimensions. Check JPEG with transparency, compression 0 and 101, `xhigh` on 2 and `complexity` on 2.5.
- [ ] Test mixed MIME, first-target ordering with a storyboard guide, rotated base, mismatched alpha, fully opaque markup, mask plus markup, 4 MB transport boundary and modified sources between plan and submit.
- [ ] Exercise all continuation modes, cross-project and cross-region rejection, deleted parents, 30-day expiry from first save, mismatched encrypted state and ZDR restrictions.
- [ ] Compare JSON edit references with multipart files and inspect the actual encoded body. Confirm tool model placement, action, mask, revised prompt, item reference and a text-only Responses result.
- [ ] Decode ten distinct outputs, test a missing middle item, duplicate completion, early final, dropped SSE, malicious SVG, malformed GIF timing and an oversized decoded frame sequence. A partial result never replaces a selected image.
- [ ] Race two executions, change one sibling after success, fail the disk write after billing, and retry only local registration after an unrelated board edit. Assert one billed submit, preserved evidence and explicit selection.
- [ ] Import out-of-order batch successes and errors, reject duplicated line IDs, cancel during processing and recover after a missed acknowledgement. Check the $0.069 example, partial costs, limit exhaustion and owner-only cleanup.
- [ ] Verify unchanged Google Flow, host, MLX, Gemini consent and gateway plans. Check legacy direct tools, snapshots, new asset setup, shot and panel recording, and generic cover or logo output.
- [ ] After implementation, perform **separately authorized** low-cost live checks per enabled route with synthetic assets and scoped limits. Record project capability, request ID, response fields, measured bytes, cost evidence and human review separately. Leave untested combinations conditional.

## 10. Decisions requiring human input

### 10.1 Triggers

| Trigger | Ask when |
| --- | --- |
| T1 · Product or cost | A choice changes the intended output, active selection or authorized spending scope. |
| T2 · Security | The caller needs a new account, data destination, permission or retention policy. |
| T3 · Dependency | A new runtime dependency or major upgrade is necessary and has no approved alternative. |
| T4 · Destructive change | A change would discard history, overwrite an approved asset or break a public contract. |

### 10.2 Feature-specific decisions

| ID | Trigger and reference | Decision |
| --- | --- | --- |
| HITL-01 | T1 · Section 2.3 | Automatic when covered by an explicit route. Ask before changing provider, model or resolution, including replacement of a retired text model. |
| HITL-02 | T1 · Section 8.1 | Automatic within existing permission and cap. Ask for the extra amount and scope before a paid probe or uncovered submission. |
| HITL-03 | T2 · Section 8.2 | Default to stateless. Ask only when the requested workflow needs a new retention, upload, region or account scope. |
| HITL-04 | T1 · Section 6.3 | A single verified standard output follows the existing recorder. For several results follow an explicit selection or ask for an index. Never infer approval from arrival order. |
| HITL-05 | T3 · Section 4.3 | Use the built-in Node transport and existing dependencies. Any new provider origin or storage permission needs a scoped decision. |
| HITL-06 | T4 · Section 3.4 | Preserve history and use the dual reader. A destructive downgrade, deletion of externally owned media or breaking interface requires a separate decision. |

### 10.3 Questions

Ask one concrete question in the producer's language. Offer two to four choices with the safest suitable one first. State each option's change to output, cost or data handling in one line. Accept free text, record the answer in the relevant scope and reuse it without asking again.

### 10.4 Automatic decisions

Do not ask about variable names, code formatting, log levels, file layout, import order, DTO/entity separation, minor HTTP status choices, safe read retries or deterministic file numbering. Never treat silence as permission to spend, publish, retain data or switch providers.
