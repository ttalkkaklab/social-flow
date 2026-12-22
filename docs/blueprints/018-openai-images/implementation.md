# Using OpenAI images in Social Flow

**Local implementation · 2026-12-22** · [Design](blueprint.md) · [Model and endpoint evidence](api-matrix.md) · [Antigravity findings](antigravity-review.md)

This route is opt-in. Honor the applicable channel and host instructions before selecting a provider. Installing this change leaves Google Flow, Nano Banana, host tools, local drafts and saved choices alone. A failed OpenAI call never switches providers.

## Choose a model

| Selection | Intended use | Limits enforced locally |
| --- | --- | --- |
| `gpt-image-2.6-sunburst` | Detailed edits and stored edit chains | Adds complexity, conditional GIF and static SVG. No Batch. |
| `gpt-image-2.6-flare` | Faster comparisons and encrypted edits | Same 2.6 features except stored Images edit chains. |
| `gpt-image-2.5-sunburst` and `gpt-image-2.5-flare` | Stills, multi-reference edits, masks and markup | Also accept each `-2026-09-08` snapshot. Direct Batch is eligible. |
| `gpt-image-2` and `gpt-image-2-2026-04-21` | Existing selections | Deprecation window ends February 10, 2027 UTC. No markup, complexity, `max`, `xhigh` or Batch in this implementation. |

Use `image_catalog` with `{"engine":"gpt-image","operation":"edit","api":"images","model":"gpt-image-2.6-sunburst"}` for the local contract. The top-level catalog also retains historical models. `image_access` with `{}` or one `model` sends a read-only Models request. Visibility alone cannot establish preview access or validate an author model. No paid probe runs during planning.

## Configure one authorized workspace

Pass `OPENAI_API_KEY` to the MCP process. Set `OPENAI_PROJECT_ID` for scoped features and `OPENAI_ORG_ID` for continuations. The plugin sends requests to `https://api.openai.com/v1`. Use a trusted local POSIX workspace with Node 20+, Python 3 with `fcntl`, and FFmpeg. The per-resource lock fails closed on an unsupported filesystem. No third-party gateway is selected.

Save the exact model in `models.image` with `project_manage` or use an approved episode or shot override. An example selection is `{"engine":"gpt-image","model":"gpt-image-2.6-sunburst","quality":"high"}`. Never replace a saved selection solely to test availability.

Keep existing authorization under `.social-flow/image-authorization.json` or the episode's `PRODUCTION.imageAuthorization`. The following example illustrates optional controls. Replace all limits and identifiers with approved values before using them. Do not enable storage, secondary models or upload by default.

```json
{
  "reference": "approved scope reference",
  "maxUsd": 6,
  "maxConcurrent": 1,
  "maxAttempts": 3,
  "openai": {
    "project": "proj_example",
    "maxOutputs": 3,
    "reservePerOutputUsd": 0.4,
    "secondaryReserveUsd": 0.5,
    "maxOutputTokens": 2000,
    "responses": ["gpt-6.3-astra"],
    "storage": false,
    "files": false,
    "batch": false,
    "maxBatchItems": 3,
    "background": false,
    "gif": false,
    "svg": false
  }
}
```

An ordinary single direct still uses the existing paid authorization. Multiple outputs require a count limit and per-output floor. Responses and SVG require both reservation floors. Responses also checks the outer allowlist and token ceiling. Add an approved `svgAuthors` mapping from author ID to permitted effort strings for explicit author selection. `zdr:true` blocks stored edits, stored Responses, file reuse, uploads and Batch. Local files and logs still require access controls. The plugin cannot establish any organization's provider retention agreement.

Each requested partial preview adds $0.003 per output to the local floor. The reservation is an estimate. Provider charges may exceed it. A direct receipt uses reported counters and published rates, without an assumed cache discount. Unknown billing, mixed model costs and incomplete attribution keep the reservation until reconciliation. Batch uses the eligible half-price rates. See [billing evidence](api-matrix.md).

## Plan an edit

Pass this shape to `image_plan` in a workspace that already selected an eligible model. Replace the example paths. For a production shot use `shot_image`, which also checks the current storyboard and camera evidence.

```json
{
  "directory": "/absolute/workspace",
  "assetId": "lamp",
  "requestId": "lamp-blue-v1",
  "operation": "edit",
  "reserveUsd": 1.2,
  "args": {
    "prompt": "Change the brass lamp to cobalt blue. Preserve the face, camera and full frame.",
    "sources": [
      {"kind":"path","role":"target","value":"art/room.png"},
      {"kind":"path","role":"reference","value":"art/blue.jpg"}
    ],
    "markup": {"kind":"path","value":"art/lamp-marks.png"},
    "size": "1536x1024",
    "outputFormat": "png",
    "n": 3,
    "savePath": "art/lamp.png"
  }
}
```

- A text plan uses `operation:"text"` and omits edit inputs. A normal edit supports 1–16 ordered local paths, base64 data URLs or registered file IDs. Raw remote URLs are rejected. Preserve the original target at slot 0. The plugin never renumbers a user-authored prompt.
- A mask needs a matching PNG with fully transparent pixels under 4 MiB. Markup needs a transparent PNG with visible marks at matching dimensions. Use one overlay. Verify orientation before preparing a mask. Files retain their native bytes and MIME.
- `encoding:"multipart"` accepts local bytes. JSON also supports registered files. Existing `sourceImagesBase64` with optional `sourceMimeType` and `maskBase64` still works. Both legacy GPT tools now require `imageContext` including a positive `reserveUsd`.
- `image_execute` takes the returned `id` as `planId` plus `directory`. Three outputs reserve `lamp-01.png` through `lamp-03.png`. An unselected result has null `output` and `outputPath`. Inspect `outputs`. Visual approval is separate.
- `shot_image` and `character_panel` accept `openai` with still options. `action:"plan"` leaves the current asset unchanged. After execution, supply the original target fields, `action:"select"`, `planId` and zero-based `index`. A single synchronous generation can still register automatically. A changed board, sheet, source or result blocks selection.

## Continuations, asynchronous jobs and recovery

| Goal | Calls and constraints |
| --- | --- |
| Stored Images edit | Use `continuation:{"kind":"save"}` on an approved 2.6 Sunburst JSON edit. Follow with `{"kind":"stored","requestId":"lamp-blue-v1","index":0}` and no new sources. Expiry is measured from the first save. |
| Encrypted Images state | Use `kind:"capture"`, then `kind:"state"` with request ID and index. The previous verified result is supplied unchanged. Add at most one reference. Missing state prevents reuse. |
| Conversation | Set `api:"responses"` and `responses:{"model":"gpt-6.3-astra","action":"edit","store":true,"maxOutputTokens":2000}` within an approved scope. Use `generate` or explicit `auto` for text. A stored result can provide `kind:"response"` or `kind:"item"` with request ID and index. |
| Streaming | Set `stream:true` and optionally `partialImages:1` through `3` for supported raster routes. The latest preview is private. Only a terminal image payload can complete a slot. If a stream breaks, refresh a stored response by its ID. A response created with `store:false` has no remote lookup. |
| Background | Use Responses with `mode:"background"`, storage and background authorization. `image_status` takes `directory`, `requestId` and `action`. Use `read` locally, `refresh` for existing results, `cancel` to request cancellation, or `delete` for an approved stored terminal response. |
| Vision file | `image_files` accepts `directory`, `assetId` and `action`. For `upload` use `path` and `confirm:true`. For `register` also pass `fileId` to compare downloaded bytes with the local original. `read` is local. `delete` requires confirmation and plugin ownership. |
| Batch | Plan separate eligible requests with `mode:"batch"`. Call `image_batch` with `directory`, `action:"plan"` and `planIds`. Reuse `directory` and `batchKey` for `submit`, `read`, `refresh` or approved `cancel`. Maximum 16 distinct assets per group, subject to `maxBatchItems`. Foreground requests have separate capacity and share the budget. Recover the whole batch before settling individual members. A malformed result keeps its reservation while valid siblings can finish. A confirmed upload or submission rejection releases the group. Use fresh request IDs for an approved retry. |
| Lost submission | Never reuse the ID for another paid call. Refresh known background or batch IDs, or recover a local delivery first. For a known orphan upload, only `abandonUpload` can discard the file before any batch POST. An uncertain direct request has no provider lookup by request ID. Reconcile it with evidence and a confirmed amount, or explicitly attest `executorStopped:true` and `retainReservation:true` for an unqueryable attempt. |

## Operating limits

The implementation covers direct Images, the Responses image tool and eligible direct Batch. It does not expose DALL·E variations, arbitrary HTTPS fetching, regional endpoints or a generic image proxy. GIF requests use at most 67,108,864 decoded pixels. Static SVG uses a conservative XML subset. Unsupported active features fail verification. No output is rasterized, enlarged or substituted automatically.

Requests, private input copies, previews and continuation material live under `.work/image-routing/private` with mode 0600 files. Restrict access to that directory and manage its lifetime with the workspace. Remote deletion and local cleanup are separate. This version requests 48-hour file expiry for new uploads. It has no automatic purge for local records. Retain private plan files for recovery. Preserve `state.v1.json` during migration and use a v2-capable reader for any active job.

All development verification used local fixtures and simulated provider responses. Live entitlement, author restrictions, invoice accuracy, remote retention and models' visual quality remain unverified. Conduct a separately authorized live check before deployment.
