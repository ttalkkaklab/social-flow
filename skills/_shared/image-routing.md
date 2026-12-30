# Image routing contract

Use `image_catalog` → `image_plan` → `image_execute`. The catalog lists installed
adapters and dated model contracts, not proof of provider access or perceptual quality.
`image_status` reads receipts and can explicitly reconcile an ambiguous terminal request.
`image_catalog {engine, operation}` returns that engine's adapters with their parameters as
JSON Schema, the shared names in `parameters.common` and the adapter's own in
`parameters.options`. `image_plan` takes `engine` and `model` as a check on the saved
selection and never switches it (`image_selection_mismatch`).
No automatic model substitution, generation retry or subjective review gate exists.

## Layers

- `image-models.ts`: GPT aliases, retirement dates and token rates; MLX family capabilities.
- `image-registry.ts`: adapter/schema bindings, strict arguments, input image contracts.
- `image-composition.ts` translates shot and panel framing into the selected adapter's inputs.
- `flow-image.ts` prepares Google Flow instructions and binds a separate API quote to one plan.
- `image-selection.js`: snapshot/workspace choice and explicit scoped overrides.
- `image-routing.ts`: plan, revalidation, environment checks, dispatch and output receipt.
- `image-state.ts`: cross-process budget/concurrency/attempt reservations and recovery.
- `image-media.ts`: actual PNG/JPEG/WebP headers and output decode verification.
- `image-pricing.ts`: caller reservation estimates and reported-token cost calculations.

The build commits `image-catalog.json` for CommonJS settings; it is generated from
server contracts. Add an adapter by registering its schema and handler, explicit
capabilities and billing behavior, then rebuild the catalog and bundled server.
Do not claim research-only BFL, Krea, Model Studio or xAI APIs are installed.
Their implementation is separate from the existing local and host lanes.

## Images containing text: GPT Image 2 required

Owner directive, 2026-10-18: use `gpt-image-2` for every new generation or edit that
must display or preserve readable text, in any language. This includes signs,
posters, product labels, packaging, lettered clothing and wordmarks. It overrides
workspace/snapshot image defaults and host-first recommendations for these assets.
Before planning and quoting, record this standing directive as the actual request
in an explicit scoped override: `image: {engine:'gpt-image', model:'gpt-image-2'}`.
For a shot, match `shotId` to the existing storyboard ID and use `shot_image` for
each framing and retake. An override only selects the model. The selector
also accepts registered asset IDs for sheets and stable IDs for branding.
Keep shot destinations reserved for compiled shot requests. Preserve the
workspace default for unrelated images. A host tool can serve the
asset only if its actual model is verifiably GPT Image 2; `host-managed` alone is
not evidence. Use the plugin adapter otherwise. Never substitute another model
when GPT Image 2 is unavailable; report the missing capability or credential.
This selects a model, not a new spending budget. Reuse existing authorization and
inspect actual spelling after generation; model choice does not certify correctness.
Preserve existing assets. Code-rendered typography does not invoke this model rule.

## Character and prop references

Keep a high-resolution master when a close-up or a later crop needs it. Prefer one
clear face or one complete object per submitted picture. In a sheet with several
views, check the pixels left for the chosen subject after cropping. Preserve the
master. Inspect identity marks, the number and shape of markings, and the lighting
on glossy surfaces. More pixels alone cannot guarantee a sharper video.

For props, `image_plan` reports `requestedSize` for a host request with a
`WIDTHxHEIGHT` size or a Gemini request with an `imageSize` tier. Use the saved route.
Check the actual file after the host handoff or read the verified output dimensions
from `image_execute`. Keep the same framing, prompt and seed when comparing two
resolutions derived from one master. When comparing generators instead, inspect
both pictures at the same display size and keep differences in design separate
from file resolution. Do not switch providers or order an upscale on this basis.

## Gemini images

Every Nano Banana selection starts in Google Flow through Ego Lite. This includes
existing `gemini-image` snapshots, the image adapters with `imageContext`, panels,
props and storyboard edits. A browser handoff has no API reservation. The presence
of a Gemini key or a project budget never selects the paid route.

1. Read `image_catalog {engine:"gemini-image"}`. Save the desired model and optional
   `models.image.imageSize`. For example, select `gemini-nano-banana-3` and `4K`.
   A per-request `imageSize` on `shot_image`, `character_panel` or in `image_plan.args`
   overrides the saved tier. Nano Banana 3 defaults to 2K. For engines with pixel
   controls, use `size` on shots and panels and the native size fields on direct plans.
   A Gemini pixel request must match a documented tier for the aspect ratio.
2. Use `shot_image` for boards, `character_panel` for panels and `image_plan` for
   other assets. For an edit, list `imagePath` before the ordered `refImagePaths`.
   Keep the returned directory, plan ID, reference order and output path.
3. Before any episode work in Flow, [register the cast and check the sheets](../../docs/shot-production.md#google-flow).
   Use the signed-in profile and bound project. Verify the exact model, aspect,
   references, one output and zero credits in the editor. For Nano Banana 3 at
   4K or 8K, create a native 2K original and choose the requested upscale on download.
   Preserve the original. Inspect the actual pixels before registering the result.
   Do not silently change model, path or resolution.
4. If Flow reports a daily limit, use `image_execute` with the original `directory`
   and `planId` plus `flowLimit` alone. Set `reason` to `generation_limit` or
   `upscale_limit`, copy the observed message into `evidence` and supply a proposed
   `reserveUsd` covering output, references, text and thinking. A confirmed missing
   feature uses `unsupported_feature`. Login failures, transport errors and unknown
   submission states require investigation. Never treat them as a quota.
5. Show the user the reason, model, operation, tier, count, USD output cost and
   reservation. Explain that input and thinking add cost and Flow allowances do
   not apply. Offer to wait or pay. If several images remain, show the total and
   get consent for the exact set. Keep one quote per plan. When an upscale limit follows a successful generation,
   pass the downloaded native file in `flowLimit.upscaleSource` inside the plan
   directory. Check the returned source hash and `operation:"upscale"`. A model
   without a compatible API upscale must wait or be changed by explicit request.
6. Wait for explicit consent. Verify the API key with `capability_status`. Repeat
   `image_execute` with the same directory and plan ID and only
   `apiApproval:{quoteId,confirmCharge:true,reference}` from that consent. Quotes
   expire after 15 minutes. Use a consent reference unique across the entire project. An existing
   budget still applies. Without a standing budget, the approval covers only this plan.
   On refusal or no reply, leave the handoff pending. On completion inspect the file,
   then use the original panel registration or `shot_image` completion instructions.

A completed synchronous image response can omit the provider ID. Keep the local
`requestId`, usage and verified output. A null `providerId` on a completed plan
does not call for a retry. Report any Gemini HTTP 429 and check `image_status`
before considering another paid request. An unresolved paid request blocks new
requests for the same asset, including a new output version. Use `image_status`
with `action:"reconcile"` after confirming the terminal result and spend. If a
stateless Gemini call lost its reply and has no remote ID, first verify the
executor stopped and investigate the provider. With explicit operator consent
and evidence, `executorStopped:true` and `retainReservation:true` keep the full
reservation in the budget without claiming it was charged. Never use that option
for an active provider job. Reconcile the actual bill when it becomes available.

The server returns a planning minimum in USD. It allows one input token per
prompt byte, 1,120 per reference and 512 reasoning tokens on top of the model's
published output charge. These are application budgeting assumptions. Actual
provider usage varies. Raise the reservation when the planned input warrants it.

Nano Banana 3 supports `background:"transparent"` and an optional single-image upscale.
For upscale use `upscale:true` with `imageSize` set to `2K`, `4K` or `8K`. Omit prompt,
reference pictures, aspect ratio and background. See [model IDs, limits and costs](gemini-media.md).
The readable-text rule above still applies.

## Parallel Google Flow images

Use `flow_session` with `action: "image_batch"` for independent native Flow images
and edits on a bound episode. Finish the cast registration first. Review the
location anchor before its follow-ups and each source before edits that depend
on it. Keep dependent work in later batches. A batch accepts up to 40 approved
plans. Each editor makes one image per prompt and takes the next available plan.

```js
{
  action: "image_batch", episode, spaceId,
  rights: true, confirmDirect: true, maxCredits: 0,
  imageEntries: [
    {planId: first.id, directory: first.directory, characters: ["mina"]},
    {planId: second.id, directory: second.directory, characters: []}
  ]
}
```

Use the plan IDs and directories from the handoffs. For a board, call
`shot_image` to create the pending requests. Include the registered owners of
visible characters in prompt order. The driver attaches the ordered plan
references, checks the character IDs, model, aspect, tier, one output and
zero credits, then downloads the matching original. Keep other tiers and
unsupported editor features on their existing handoff path. Never substitute
a model or size.

Start with one dedicated Ego Lite space. The default is four editors. A lower
`parallelism` (1–4) limits concurrent work and `parallelSpaceIds` restricts
the batch to the primary and listed editors. Save `editorSpaceIds` and reuse
the primary ID and exact list on resume. Use separate primary spaces for
simultaneous image and video batches. Finish only settled spaces.

Read `images` in request order. Check `checkpoint.pendingImages` after interruption.
A `candidate` retries only its download. Inspect `dispatching` in its original
editor and never send it again. Correct errors before continuing untouched entries.
Inspect each completed image at native size. Adopt reviewed shots one at a time
in board order with `shot_image` action `complete`, the original request ID,
frame or guide and `usedReferenceImages`. A download alone does not approve a shot.

## Explicit OpenAI requests

An authorized `gpt-image` selection can use GPT Image 2.6 or 2.5 Sunburst and Flare, dated 2.5 snapshots and GPT Image 2 until shutdown. Keep the routing rules above. Do not enable this route merely because credentials exist.

Use `image_catalog` for offline checks. Pass `imageContext` on both GPT adapters. Use `image_plan` and `image_execute` for direct edits, multi-output requests or Responses. In a storyboard call `shot_image`. For a sheet call `character_panel`. Keep the edit target first. After a multi-output render record only an explicitly selected verified candidate by `planId` and zero-based `index`.

See [OpenAI image settings and recovery](openai-images.md) for the exact authorization fields, Batch, stored edits, files and format limits. Never restart an uncertain paid call.

## Selection and planning

`directory` is an absolute episode or workspace directory. Episode snapshots win over
later workspace edits; a board's explicit image choice supports legacy episodes.
Explicit episode overrides apply next, then shot overrides whose `shotId` matches
`assetId`. Each override replaces the complete image choice and records the user's
actual request. Branding/character assets use stable asset IDs in the workspace.

```js
window.PRODUCTION.modelSettings.overrides = [{
  scope: 'shot', shotId: 's1', request: 'Use GPT Image 2 for this source frame',
  image: { engine: 'gpt-image', model: 'gpt-image-2', quality: 'low' }
}];
```

Plan without contacting providers:

```json
{
  "directory": "/absolute/workspace/data/channel/episodes/topic",
  "assetId": "s1",
  "requestId": "s1-source-attempt-1",
  "operation": "text",
  "reserveUsd": 0.5,
  "args": { "prompt": "A blue ceramic cup on a wooden table", "size": "1024x1024" }
}
```

Use `operation:text|edit|variation` or an exact adapter `tool`. Model/quality inherit
from selection; conflicting values and unknown arguments fail. Local references are
read and hashed before submission. Base64 GPT inputs are included in the private plan
hash. Outputs stay in `directory`; distinct attempts use distinct output files and
cannot overwrite inputs or previous assets. Saved plans contain prompts and reference
bytes; `.work/image-routing/` is a private local artifact and never committed.

Execute with `{directory, planId}`. Changed settings, authorization, reference bytes or
normalized contract require replanning. GPT retirement is checked before new calls,
never used to silently pick a replacement. Already completed receipts remain readable.

## Spending and operational gates

API plans require a positive `reserveUsd` estimate covering prompt, references and
output. It is an application reservation, **not a provider-enforced invoice ceiling**.
Auto quality, large references and retries can make flat output-only estimates wrong.
No API calls are made to obtain a quote. Local/host reservations are zero, excluding
hardware and subscription costs. Host calls remain outside server enforcement.

Reuse the actual user/standing spending instruction. Episodes record it in
`PRODUCTION.imageAuthorization`; workspace assets can use
`.social-flow/image-authorization.json` with the same object:

```json
{
  "reference": "Actual existing user instruction or standing spending authorization",
  "maxUsd": 5,
  "maxConcurrent": 1,
  "maxAttempts": 3
}
```

Settings and catalog inspection do not authorize spending. A Nano Banana fallback
always needs explicit consent after the quote. Other routes can reuse an existing
authorization within its scope. Legacy video approval is not silently
reinterpreted as an image budget. If old image events/tallies exist, reconcile their
cost into `openingSpendUsd` before the first managed call; do not set it to zero merely
to pass the gate. OpenAI and Gemini image requests require managed context even outside a configured workspace.

Transactions reserve cost and concurrency before dispatch, including ambiguous calls.
The OpenAI transport sends no implicit retries. It preserves typed usage counters and provider request IDs.
Direct token counts use Standard or eligible Batch prices without an assumed cache discount.
Unmetered success keeps its reservation as an estimate. If reported cost exceeds the
reservation it is recorded in full and reduces the next available budget. Original
usage is evidence, while the conversion to USD is still a price-based calculation.

Quality stays `not_reviewed`. Output format/dimensions/hash and a one-frame decode are
checked; those checks do not certify legible text, visual grounding or identity.
Requested dimensions/steps are not presented as measured backend output.

## Recovery and compatibility

A `requestId` identifies one attempt. Completed calls return the same receipt after
checking output integrity. Pending/ambiguous calls never dispatch again, even after
settings change. Read `image_status` after interruption and inspect provider billing;
for a GenAI gateway call, `astra_genai_jobs` shows whether the lost request is still running.
`action:reconcile` requires an evidence reference and verified `spentUsd`; use it only
after the provider job is terminal. For an interrupted `submitting` request, also
verify the executor has exited and pass `executorStopped:true`; a live local owner PID
is rejected. Older receipts without owner metadata require that explicit verification. It closes the request as failed, releases occupied
concurrency and preserves its charge and attempt count. It does not recover output or
resubmit. A subsequent authorized attempt needs a new request ID and output path.
A crash that leaves a lock requires verifying the owner has exited before removing
that lock; never steal a live process's lock.

Existing `gpt_image_*`, `image_local_generate`, `mlx_image_*` tools accept:

```json
{
  "imageContext": {
    "directory": "/absolute/episode",
    "assetId": "s1",
    "requestId": "s1-source-attempt-1",
    "reserveUsd": 0.5
  },
  "prompt": "A blue cup"
}
```

These entrypoints route through the same planner/service. The server detects configured
ancestors from cwd and output paths; an unrelated external workspace cannot be inferred
without context. A host plan returns `host_handoff`: execute with that host's current
tool schema and allowance, then inspect the actual image. `image_execute` never calls
an API on behalf of a host plan.

MLX accepts basic text generation for unknown packs, but advanced features require a
registered family. Krea uses strength-based variation, Mage uses an Edit pack, Qwen 2.1
supports nine extra references and optional native alpha on compatible servers. Qwen
Turbo accepts only its eight-step schedule. Model names identify contracts, not runtime
compatibility guarantees; server failures still surface without fallback.

Local Ideogram 4.6 Dev (`ideogram-local`) runs the open weights in a Python worker through
the mflux MLX port. Text takes 10 steps by default. A one-source edit takes 4 steps with
snapback, which restores the pixels the edit left alone; an edit with extra references takes
12 without it, and `shot_image` and sheet panels always send 12 without snapback because
Image 1 there is a composition guide. These defaults come from one sweep on an M4 Max
(2026-12-16); whole-picture edits from one source were not measured below 12, so pass
`steps:12, snapback:false` for them. Prompts over 2,048 tokens are refused by the model.

For episode shot images, start with `shot_image` so the host handoff includes the shot’s registered character panels. Pass the returned inputs in order. When completing a handoff, report the paths attached to the host call in `usedReferenceImages`. For a face correction, use `editExisting:true` with `faceCharacter` to retain the scene wardrobe.
