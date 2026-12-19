# Image resolution and Google Flow billing

## User outcome

Selecting a Nano Banana image model starts a Google Flow browser request in Ego Lite.
A developer API key or a spending budget alone must never send a paid request.
If Flow reaches a limit, offer waiting or using the exact selected model through
the paid Gemini API. Explain the operation and price before asking for consent.

## Selection and adapters

Use the existing workspace, episode snapshot and explicit episode or shot selection.
An explicit request tier takes priority over the selected default. Nano Banana 3
uses 2K when unspecified. The other four adapters default to 1K. Accept only the
selected model's published tiers. Preserve aspect across panels, generated frames,
guides and edits. Exact Gemini dimensions must match a published tier. For an
unsupported option, stop and identify it before submitting anything.

Keep the storyboard responsible for framing, shot state and the order of references.
One composition adapter per engine supplies reference limits, input normalization,
size fields and edit behavior. The existing tool registry maps engine and operation
to schema and handler. A new engine needs a composition adapter. The same contract
serves shots and character panels. Pixel engines receive size, width and height, or
a source-sized edit as appropriate. Reject explicit size on source-only edits.
The catalog, settings and API validation consume the same Gemini model table.

## Browser boundary

All five gemini-image selections enter image_plan as a Google Flow handoff.
This includes shot_image, character_panel and legacy adapters with imageContext.
Reject unscoped paid entry points. Plan validation binds the prompt, model, size,
ordered file paths, hashes, output, request ID and project revision. The browser
handoff reserves zero API dollars. A normal image_execute can only repeat the handoff.

The host agent drives the editor in Ego Lite. Before episode work, register the entire
non-voiceOnly cast in the bound project using flow_session and check the shot's
background and prop registrations. Verify the exact model, active materials, aspect,
output count, resolution and zero credits. For Nano Banana 3 at 4K or 8K, request
a native 2K image and the selected upscale. Retain the original and inspect the
download. Browser completion uses the existing panel registration instructions or
shot_image complete with ordered references, file decode and shot freshness checks.
Browser state, quota and user consent are observations by the trusted host.
The server cannot independently read the user's chat or the remote quota.

## Limit, quote and consent

1. A confirmed generation limit, upscale limit or missing feature allows an
   image_execute call with flowLimit, the observed message and a proposed USD
   reservation. A failed login, timeout or uncertain submission requires inspection.
2. Validate the fallback body locally. Persist one quote bound to the full plan,
   observed limitation, standard rates and proposed reservation. Return the model,
   operation, tier, count, output USD, variable input and thinking costs and a choice
   to wait. A paid generation can change the picture. For a downloaded original,
   preserve it by planning a separate upscale if that is the intended operation.
3. Only after explicit user approval can the host send apiApproval with the quote ID,
   confirmation and consent reference. Validate hashes and current settings again.
   Apply the standing budget if one exists. Otherwise consent is scoped only to
   this request and its quoted reservation. A reservation cannot cap Google's bill.
4. Reject output collisions. Atomically reserve budget, concurrency and attempts.
   Persist approval with the job. Submit once. Preserve usage and the file even on
   a resolution mismatch. For an unknown submission, block retry until reconciliation.
   Reuse a completed receipt. Never silently switch a later request to the API.

## Checks

Use isolated fixtures and mocked provider responses. Cover supported tiers and
pixel constraints, both orientations, source-sized edits, lost IDs, insufficient
funds, stale source hashes, replayed consent, pending shots and wrong-size files.
Verify the bundled MCP schemas and the no-key browser path. No live generation
or paid request is required for this change.

See the [model and pricing notes](../../research/2026-12-13-gemini-media/README.md).

## Changes after independent review

Antigravity CLI reviewed the design on 2026-12-19 in conversation
`85eaad21-8616-497c-8388-433327e3684e`. The review covered five failure modes.
The following decisions refine the workflow above.

1. **Unknown charges**. An unresolved paid job blocks a second fallback for the
   same asset across request IDs and output versions. Use the asset as the lock
   scope to cover aliases of the same shot frame. Recheck in the atomic reservation.
   Only terminal evidence and the recorded spend can reconcile an unknown job.
2. **Stale decisions**. Bind board and panel metadata to the plan. Before spending,
   check the current revision, pending request, selected settings, file hashes and
   destination again under the reservation lock. Check the host completion path for
   an unresolved or failed API job. External browser actions still require the host
   to rule out an in-flight download before reporting a limit.
3. **Upscale semantics**. If the native original already exists and Flow cannot
   upscale, require that file and bind its hash to the upscale quote. For Nano
   Banana 3 use Google's documented single-source upscale task. Never substitute a
   new generation. A different creative request needs a new plan. Reject a wrong
   tier before adoption and preserve the file and billing evidence for inspection.
4. **Cost scope**. Expire quotes after 15 minutes. Each approved plan consumes one
   consent reference in the workspace or episode ledger. For a group approval use a
   distinct reference per authorized item. Recompute published output charges and
   require headroom for variable usage. The API offers no verified hard USD cap.
   Never present the reservation as such or submit if the user requires a guaranteed
   invoice ceiling. Reconcile reported token usage independently of file success.
5. **Adapter boundaries**. Put browser preference and tier defaults in the adapter
   contract. Keep caller-specified pixels distinct from the framing canvas.
   A source-only edit omits dimensions when none were explicitly requested.

### Follow-up review

Antigravity's second pass identified two remaining risks. Claim the consent
reference in the project root with exclusive creation, including when the plan
lives in an episode. Reject a reservation below the server's planning allowance
for input and reasoning. The allowance is a budgeting policy, not an invoice.

For a stateless API timeout without a job ID, a verified stopped executor and
operator evidence may close the attempt while retaining the full reservation
as an estimate. Do not label that amount as actual spend. The same request ID
stays closed. Require new consent for a new attempt. A later billing record can
replace the estimate. Never close a known running provider job this way.
