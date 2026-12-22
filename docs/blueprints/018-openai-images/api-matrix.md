# OpenAI image models and editing contracts

Evidence checked **2026-12-22** for [design 018](blueprint.md). Scope is the public OpenAI API for producing images. The [implementation guide](implementation.md) lists local restrictions, including the decision to reject raw HTTPS sources. A vision model that only reads images can help plan a shot but cannot serve as its image renderer. The [image and vision guide](https://developers.openai.com/api/docs/guides/images-vision) separates those roles. ChatGPT features, host tools, compatible third-party gateways and video editing have independent contracts.

## Models and lifetime

The [model index](https://developers.openai.com/api/docs/models) lists four current models. Use the exact IDs in the model pages below. Accept the dated 2.5 IDs as distinct selections. Pinning an alias in a plan pins the requested **string**. Only a dated snapshot pins a published model version.

| Model or family | Additional exact ID | Images generation and edit | Responses image tool | Direct Batch |
| --- | --- | --- | --- | --- |
| [`gpt-image-2.6-sunburst`](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst.md) | None published | Both | SDK lists it | Blocked by model page |
| [`gpt-image-2.6-flare`](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare.md) | None published | Both | SDK lists it | Blocked by model page |
| [`gpt-image-2.5-sunburst`](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst.md) | `gpt-image-2.5-sunburst-2026-09-08` | Both | Guide and SDK | Both |
| [`gpt-image-2.5-flare`](https://developers.openai.com/api/docs/models/gpt-image-2.5-flare.md) | `gpt-image-2.5-flare-2026-09-08` | Both | Guide and SDK | Both |
| [`gpt-image-2`](https://developers.openai.com/api/docs/models/gpt-image-2.md) | `gpt-image-2-2026-04-21` | Both until shutdown | Guide and SDK | Model page supports Batch. Verify the exact route and snapshot before enrollment. |

Sunburst favors precision when small details must survive changes. Flare favors quick comparisons. The [September launch](https://openai.com/index/introducing-chatgpt-images-2-5/) compares Flare latency with GPT Image 2. It gives no fixed speed ratio between the two variants. The [November 4 changelog](https://developers.openai.com/api/docs/changelog) adds complexity, SVG and GIF for 2.6 and markup for both 2.5 and 2.6. Keep version, variant, quality and resolution independent.

Follow the [shutdown table](https://developers.openai.com/api/docs/deprecations) for **new submissions**, including delayed batch submissions. Dates below are provider calendar dates. The proposed local cutoff is 00:00 UTC on the listed day, consistent with `assertImageModelAvailable`. This is a conservative client convention. No precise provider cutoff hour was verified.

| Last supported state in the catalog | IDs | Behavior |
| --- | --- | --- |
| Deprecated November 10, 2026. Shutdown February 10, 2027 | Both GPT Image 2 IDs | Warn now. Recheck at dispatch. Stop new submissions at cutoff. |
| Shut down December 1, 2026 | `gpt-image-1.5`, `gpt-image-1.5-2025-12-16`, `gpt-image-1-mini`, `chatgpt-image-latest` | Read history only |
| Shut down October 23, 2026 | `gpt-image-1` | Read history only |
| Shut down May 12, 2026 | `dall-e-2`, `dall-e-3` | Read history only. [Variations](https://developers.openai.com/api/reference/resources/images/methods/create_variation) required DALL·E 2. |

Keep `variation` on the existing MLX path. A prompted GPT image variant is a new edit with source inputs. Reject legacy `style`, `response_format`, `hd`, `standard` and `input_fidelity` for every runnable ID. Never infer a variant or date from a prefix, a host label or a string accepted by an SDK.

## Direct Images API

Use the [create reference](https://developers.openai.com/api/reference/resources/images/methods/generate), [edit reference](https://developers.openai.com/api/reference/resources/images/methods/edit), [generation guide](https://developers.openai.com/api/docs/guides/image-generation) and [OpenAI Node 7.80.0 image types](https://raw.githubusercontent.com/openai/openai-node/v7.80.0/src/resources/images.ts) together. The endpoint pages describe the wire contract. An adapter may need to issue a JSON POST outside the SDK's multipart edit helper.

| Operation | Method and content type | Binding |
| --- | --- | --- |
| Create | `POST /v1/images/generations`, JSON | Prompt and exact model. Reject source and edit-only fields. |
| Edit, compose references, extend a canvas | `POST /v1/images/edits`, multipart | Upload `image` for one or repeated `image[]` for many. Use files for `mask` or `markup`. Send form fields for other options. |
| Edit by reference | Same endpoint, JSON | `images` is an ordered array. Each member, mask or markup holds exactly one of `file_id` and `image_url`. The latter takes an HTTPS URL or a base64 data URL. |
| Continue an edit | Same endpoint, JSON for stored edits, JSON or multipart for encrypted state | Use one continuation protocol from the table below. Reusing the output as a plain source starts a fresh edit. |

### Request fields

| Public plugin field | Wire field | Values and validation |
| --- | --- | --- |
| `model`, `prompt` | Same | Send the exact selected ID even when OpenAI offers defaults. Nonblank prompt, up to 32,000 characters after composition. |
| `size` | `size` | Stills accept `auto` or positive `WIDTHxHEIGHT`. Both edges divisible by 16, longest ≤3,840, ratio 1:3 through 3:1, area 655,360–8,294,400 pixels inclusive. Report the 2.5 experimental range above 2560×1440. |
| `quality` | `quality` | `auto`, `low`, `medium`, `high`. Add `xhigh` and `max` for both variants of 2.5 and 2.6. |
| `complexity` | `complexity` | 2.6 planning effort, `low`, `medium` or `high`. Direct guide default is high. This is distinct from rendering quality and SVG author reasoning. |
| `background` | `background` | `auto`, `opaque`, `transparent`. Transparency requires PNG or WebP. Preview on GPT Image 2. Preserve the plugin's existing opaque default. |
| `outputFormat` | `output_format` | PNG by default, JPEG or WebP. See below for SVG and GIF. Decode `b64_json`. |
| `outputCompression` | `output_compression` | Integer 0–100, only JPEG or WebP. Preserve zero. Omit to use the provider default. |
| `n` | `n` | Integer 1–10. One billed request can produce several outputs. Validate all slots. |
| `stream`, `partialImages` | `stream`, `partial_images` | Boolean and integer 0–3. Positive count requires streaming. A final event may arrive with fewer previews. |
| `moderation` | `moderation` | `auto` by default. `low` only when explicitly selected and allowed by policy. No automatic change after a block. |
| Server-generated pseudonym | `safety_identifier` | Recommended for end-user apps, stable, ≤128 characters. Use a scoped opaque ID. Never send raw personal data or the deprecated `user` field. |
| `sources` | `image` or `images` | One to 16 inputs for a standard edit. PNG, JPEG or WebP, each under 50 MB. Keep original order, byte identity and per-file MIME. |
| `mask` | `mask` | First source is the base. Use matching dimensions and PNG alpha. Fully transparent regions identify what to change. The model may change pixels outside the region. |
| `markup` | `markup` | Direct 2.5 and 2.6 edits. A separate PNG with transparent pixels, same oriented dimensions as the first source, ≤50 MB. Base and annotation each ≤16,777,216 pixels. Keep annotations out of the base. Excludes mask. |
| `continuation` | `store`, `previous_request_id` or `encrypted_edit_state` | Bind server-side from a prior receipt. See below. |

The [mask guide](https://developers.openai.com/api/docs/guides/image-generation#mask-requirements) describes matching format and size under 50 MB. The multipart SDK describes a PNG mask under 4 MB. Keep the existing stricter **under 4 MB for multipart masks**. Use the guide's under-50 MB bound for matching PNG JSON pairs only when that transport is verified. Until then report the smaller limit as a client limit. For a non-PNG base and a PNG mask, offer a separate lossless PNG working copy with a recorded digest if needed. Preserve the source and never change an encrypted-state input. Decode alpha and orientation before comparing. The [markup instructions](https://developers.openai.com/api/docs/guides/image-generation#guide-an-edit-with-markup) require actual transparent pixels. A file extension or alpha flag alone cannot establish that.

### Three continuation protocols

| Protocol | First call | Next call | Validity and failure behavior |
| --- | --- | --- | --- |
| [Stored Images edit](https://developers.openai.com/api/docs/guides/image-generation#stable-multi-turn-edits) | Eligible project, JSON edit with explicit `store:true`. Record the `x-request-id` header. Start with 2.6 Sunburst where documented. | New JSON prompt with the previous saved edit's header as `previous_request_id`. Omit `images` for reuse. Save the next ID when continuing. | Same project. The whole chain expires 30 days after the first save. An eligible first 2.6 Sunburst edit or continuation may save by default. Send `store:false` for ordinary JSON edits. ZDR ignores stored-edit controls. |
| [Encrypted Images state](https://developers.openai.com/api/docs/guides/image-generation#continue-an-edit-with-zero-data-retention) | Eligible generation or edit. Persist the exact `data[0].encrypted_edit_state` alongside the matching original output bytes in restricted storage. | First input is the unchanged latest output. Send the unchanged token. At most one extra reference, reattach it each turn. The original is the first image of turn one. | Same organization, project and region. A single raster, no stream, previews, mask or markup. Support both 2.6 models. Missing state prevents continuation. Do not infer a 30-day lifetime for this protocol. |
| [Responses conversation](https://developers.openai.com/api/docs/guides/tools-image-generation#multi-turn-editing) | Record `response.id` and each `image_generation_call.id` separately if retention permits. | Pass `previous_response_id` or an `input` item `{ "type": "item_reference", "id": "ig_…" }` for the chosen call. | Require accessible provider state. Never put an Images request ID here. In stateless mode a new explicit edit can use the verified bytes. |

Scope continuations to one selected output, provider account, workspace and asset. A deleted, expired, changed or ambiguous ancestor is a named planning error. Starting a new chain changes the plan and price. Retaining the input on the client still requires local access controls under ZDR.

## Responses API

For `POST /v1/responses` use a compatible mainline model at the top level and `tools:[{type:"image_generation",model:…}]` with the exact image ID. For example, [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra.md) lists the tool. Verify the mainline selection instead of assuming every newer name is compatible. An image model's own endpoint table concerns top-level use. The [tool guide](https://developers.openai.com/api/docs/guides/tools-image-generation) explicitly covers 2.5 and 2. The [versioned tool types](https://raw.githubusercontent.com/openai/openai-node/v7.80.0/src/resources/responses/responses.ts) also list both 2.6 IDs, complexity, SVG and GIF. Treat SDK-only combinations as conditional until exercised against the appropriate project.

- Compose `input` with user `input_text` and ordered `input_image` items using `file_id` or `image_url`, including data URLs. For inpainting set the tool's `input_image_mask` to a file ID or base64 data URL. Markup goes to direct edits only. The general vision input ceiling does not establish the image tool's edit limit. Keep a documented 16-source plugin bound for this path pending specific evidence.
- Force `tool_choice:{type:"image_generation"}`. Set `max_tool_calls:1`, expose no other tools and bind the outer model's output budget. Map `action` to `generate`, `edit` or explicit `auto`. With a required edit, fail before calling if no source or conversation exists. The mainline model can rewrite the prompt. Retain private `revised_prompt` evidence and review exact text. Use direct Images when the original prompt must go straight to the renderer.
- Place size, quality, output format, compression, moderation, image background, partial count and supported complexity/format controls on the tool. An omitted 2.6 complexity can inherit outer reasoning. Set `stream`, `store` and `safety_identifier` on the outer request. Keep the outer asynchronous `background` boolean separate from tool background color/alpha. No Images `n`, `markup`, `store` or edit token inside this tool.
- Check the terminal response and every `output[]` item of type `image_generation_call`. Save `result` only for completed calls with valid base64. Collect item IDs, action, actual output metadata, error, revised prompt and `svg_usage` when returned. Handle refusals, incomplete responses, no image and excess calls. Text alone never fulfills an image request.
- If [background processing](https://developers.openai.com/api/docs/guides/background) is enabled for the combination, persist the response ID immediately. Poll `GET /v1/responses/{id}`, cancel background work with `POST /v1/responses/{id}/cancel` and delete owned stored state via `DELETE /v1/responses/{id}` under retention policy. Cancellation is a request. Confirm terminal state and usage.

## Output and streaming

| Mode | Wire contract | Verification |
| --- | --- | --- |
| Raster | Inspect `data[]` from Images or the Responses items above. Read optional returned model, size, background, quality, format, request ID and usage separately from requested values. | Decode every PNG/JPEG/WebP. Check actual MIME, size and alpha expectations. Preserve unmodified provider bytes and hash. |
| [SVG](https://developers.openai.com/api/docs/guides/image-generation#generate-svg-output) | 2.6, project access, `output_format:"svg"`. Direct generation or raster-source edit. One result, no streaming, partials, prompt rewriter or compression. With author selection enabled, direct Images requires `svg.model`, multipart `svg[model]`. Without access omit `svg`. | Decode base64 to static UTF-8 XML. Reject DTD, entity expansion, scripts, handlers, foreign objects, external references and embedded raster data. Record reference render and author usage. Isolate previews. |
| SVG author | Optional `svg.reasoning.effort` is one of `none/minimal/low/medium/high/xhigh/max` restricted to that author's capabilities. In Responses the outer model can act as author when selection is enabled and the object is omitted. | Keep the author ID and reasoning separate from both image model and complexity. Refuse unknown prices or missing author permission before dispatch unless the quote explicitly covers that uncertainty. |
| [GIF](https://developers.openai.com/api/docs/guides/image-generation#generate-animated-gif-output) | 2.6 preview. `output_format:"gif"`, `frame_count` 2–16 (default 9), `frame_duration_ms` default 200. Use the guide's 20–2,000 ms range in 10 ms steps after rounding. The reference also describes a much higher encoding ceiling. | Validate per-frame dimensions (`auto` or positive multiples of 16), count, actual delays and total decoded pixels. The per-model aggregate ceiling is unspecified. Reject oversized requests without silently shrinking. |
| GIF restrictions | Still references for edits. No mask, compression or partial frames. Direct streaming unavailable. The Responses SDK permits lifecycle-only streaming for GIF. | Check every animation, bound decoding time and memory, keep it outside still-only shot slots. No implicit conversion to video. |
| [Streaming](https://developers.openai.com/api/reference/resources/images/) | Images SSE uses `image_generation.partial_image` or `image_edit.partial_image` and the corresponding `.completed` with `b64_json`. Responses uses `response.image_generation_call.partial_image` with `partial_image_b64`, followed by item and response lifecycle events. | Deduplicate using call, item and preview index. A preview index is not a final output index. Finalize once from a terminal payload. Never charge for an event twice. |

## Discovery, files, asynchronous work and controls

| Surface | Operations | Contract and boundary |
| --- | --- | --- |
| [Models](https://developers.openai.com/api/reference/resources/models/methods/list) | `GET /v1/models` and `GET /v1/models/{id}` | Explicit diagnostic only. Visibility says nothing about preview enrollment, project quotas or exact options. Distinguish a missing key, organization verification, permission and throttling. |
| [Files](https://developers.openai.com/api/reference/resources/files/methods/create) | `POST /v1/files`, `GET /v1/files/{id}`, `GET /v1/files/{id}/content`, `DELETE /v1/files/{id}` | The image guide uses `purpose:vision`. Batch input uses `purpose:batch`. Set expiry where supported. Reuse owned IDs within project and retention scope. Do not delete caller-owned files. |
| [Batch](https://developers.openai.com/api/docs/guides/batch) | Upload JSONL, `POST /v1/batches`, `GET /v1/batches/{id}` or list, `POST /v1/batches/{id}/cancel`, retrieve output and error files | One model and endpoint per file, ≤50,000 lines, ≤200 MB, `completion_window:"24h"`. Tie each `custom_id` to one plan. Records can arrive out of order. Use JSON for edits, no SSE. |
| [Batch endpoint](https://developers.openai.com/api/reference/resources/batches/methods/create) | `/v1/images/generations` and `/v1/images/edits` are supported targets. `/v1/responses` is a separate target. | Enable documented 2.5 pairs and both pins. Check GPT Image 2 eligibility and cutoff. The [2.6 pricing rows](https://developers.openai.com/api/docs/pricing) conflict with both model support tables. Keep 2.6 Batch unavailable pending resolution. Batch eligibility for Responses alone does not establish support for a specific built-in tool. |
| [Data controls](https://developers.openai.com/api/docs/guides/your-data) | Apply organization, project, region and retention before creating files, saving a turn or submitting. | Direct 2.6 generation **and** edits support ZDR. Additional ZDR generation IDs include the four 2.5 IDs and `gpt-image-2`. Do not extend this to their edits or assume the 2 snapshot. Files and Batch lack ZDR. Require separate eligibility for Responses and background processing. |
| [Rate limits](https://developers.openai.com/api/docs/guides/rate-limits) | Observe request, token, image and queue limits and returned reset headers. | Apply the stricter local cap. Back off safe reads. Never repeat a paid POST after a lost response on the strength of a retry timer. |

Batch cancellation can take up to ten minutes. Retain completed and billable lines on cancellation or expiry. Download both result files before expiry (default 30 days, configurable from one hour to 30 days). Deleting files cannot erase every remote record. Even `store:false` does not guarantee ZDR. The data controls guide describes abuse monitoring and exceptions for flagged image inputs.

## Charges and evidence

[Standard and Batch prices](https://developers.openai.com/api/docs/pricing) and [cost notes](https://developers.openai.com/api/docs/guides/image-generation#cost-and-latency) are in USD per million tokens. Standard rates for these five families are $5 for text input, $8 for image input and $30 for image output. Published cached input rates are $1.25 and $2. For GPT Image 2 and 2.5, only Responses image-tool inputs are eligible for cache discounts and the API can omit cached counts. Assume no discount without evidence. Published half-price Batch rates are $2.50, $4 and $15 for applicable jobs. Never derive availability from a discount.

Direct usage exposes `input_tokens_details.text_tokens`, `input_tokens_details.image_tokens` and `output_tokens`. Check available `output_tokens_details` before classifying ambiguous units. For 200 text input, 1,000 image input and 2,000 image output tokens, Standard cost is **$0.069**. Each partial image adds 100 output tokens for reservation, or $0.003 at Standard rates. Count charges already included in reported totals once. No separate complexity or markup fee is documented. The Responses mainline model and SVG author can add charges. Retain `svg_usage` independently. Missing attribution leaves an estimate, never an invented zero or a second charge for the same tokens.

## Observations in Social Flow 0.136.12

At `096d2456` a clean archived build with the lockfile and isolated test environment produced these observations. No credential or live OpenAI request was involved.

| Probe | Observation | Design consequence |
| --- | --- | --- |
| `imageCatalog()`, `parseImageArgs`, `validateModels` with the four current names | 2.5 is explicitly unimplemented. 2.6 is absent. All four fail schema and project selection. | Change registry, generated catalog, settings and advertised tools together. |
| `assertImageModelAvailable` at 2027-02-10 UTC | Existing GPT Image 2 remains eligible. | Add the cutoff and test both aliases across a clock change. |
| Add `n`, `stream`, `partialImages`, `outputCompression` or `complexity` one at a time to the generator | Each triggers `image_argument_unsupported`. | A new ID alone leaves the parameter surface incomplete. |
| Capture request bodies with a mock fetch on locked `openai@6.49.0` | `images.edit` encoded `images[][file_id]` as multipart. A low-level SDK POST sent JSON with `images` intact. The installed types omit 2.5 quality levels and 2.6 formats. | Use explicit transports and test serialized bodies. Upgrading alone would still leave the [7.80.0 multipart helper](https://raw.githubusercontent.com/openai/openai-node/v7.80.0/src/resources/images.ts) distinct from JSON edits. |

A successful local parse, a public schema, a project entitlement and a paid end-to-end result are separate pieces of evidence. Keep those distinctions visible in the catalog and verification report.
