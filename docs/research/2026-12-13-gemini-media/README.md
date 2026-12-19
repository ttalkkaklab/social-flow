# Gemini media APIs, 13 December 2026

Google released Nano Banana 3 on 8 December. On 10 December it deprecated Omni 1.1 and announced routing to 1.2. Pin the current IDs so a saved plan identifies its model and rate. See the [Gemini API changelog](https://aistudio.google.com/docs/changelog).

A read-only check of Google's `GET /v1beta/models` returned all six IDs below. The ASTRA production gateway's `/v1/models` did not list them. The adapters use direct Google API requests. As of December 19, image selection starts with a browser handoff and reserves the direct adapter for an approved fallback. They preserve current workspace selections, the Vertex AI Veo 3.1 adapter and the migration check for retired `omni` snapshots. A model listing confirms discovery only. We tested serialization, receipts and recovery with simulated responses. We did not measure generation quality, latency or a live bill.

## Choosing a model

Use `project_manage` only when changing a selection is authorized and the workspace allows direct requests to Google. Merge the relevant entries into the existing settings. For example, a project that chooses both providers and native speech can use the following model entries.

```json
{
  "image": {"engine": "gemini-image", "model": "gemini-nano-banana-3"},
  "video": {"engine": "gemini-omni", "model": "gemini-omni-1.2-flash", "resolution": "720p"},
  "speech": {"engine": "none"}
}
```

The server reads `GEMINI_API_KEY` or `GOOGLE_API_KEY` from its environment. Use `capability_status` to check configuration, then read `image_catalog` or `video_catalog` with the desired engine. Each plan checks the saved selection, operation, input files and spending authorization. The workspace rules on media routes and GPT Image 2 for readable text still apply.

| Google model | ID | Plugin output sizes | Pictures per edit | Standard output for 1K |
| --- | --- | --- | ---: | ---: |
| [Nano Banana 3](https://aistudio.google.com/docs/models/gemini-nano-banana-3) | `gemini-nano-banana-3` | 1K, 2K, 4K, 8K | 14 | $0.0336 |
| [Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1) | `gemini-nano-banana-2.1` | 1K, 2K, 4K | 14 | $0.0336 |
| [Nano Banana 2](https://aistudio.google.com/docs/models/gemini-3.1-flash-image) | `gemini-3.1-flash-image` | 512px, 1K, 2K, 4K | 14 | $0.0672 |
| [Nano Banana 2 Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite-image) | `gemini-3.1-flash-lite-image` | 1K | 1 | $0.0336 |
| [Nano Banana Pro](https://aistudio.google.com/docs/models/gemini-3-pro-image) | `gemini-3-pro-image` | 1K, 2K, 4K | 14 | $0.1344 |

Lite uses a conservative single-source limit and its default size. For 2.1 at 4K, the model's pricing section gives 3,780 tokens. The general image generation table lists a lower figure. The budget uses the model's higher figure. For 3, 8K costs $0.3402 for output alone. See [image settings and token counts](https://aistudio.google.com/docs/image-generation).

## Flow and API billing, rechecked December 19

[Flow image quotas](https://support.google.com/flow/answer/16729550?hl=en&co=GENIE.Platform%3DDesktop) cover browser generation and downloads. Ultra currently allows up to 200 daily 4K upscales at zero Flow credits. Nano Banana 3 starts with a native 1K or 2K image. The 8K download requires a native 2K original.

The [Gemini API bill](https://aistudio.google.com/docs/billing) is separate. Eligible Cloud credits can offset the bill. The [Nano Banana 3 Standard rate](https://aistudio.google.com/docs/models/gemini-nano-banana-3#pricing) gives $0.1134 for 3,780 output tokens at 4K. Input and thinking add cost. At 16:9, the API's 4K tier is 5440×3060. The browser's download and the API's native generation are distinct operations.

## Image request

`image_plan` maps `text` to `gemini_image_text2img` and `edit` to `gemini_image_img2img`. Both start with a [Flow handoff](../../../skills/_shared/image-routing.md#gemini-images). After a confirmed limit, `image_execute` with `flowLimit` quotes the fallback. Only a separate call with `apiApproval` submits the paid request. Calls use one JSON POST to `https://generativelanguage.googleapis.com/v1beta/interactions` with `x-goog-api-key` and `Api-Revision: 2026-05-20`. Here is an example of the [image request format](https://aistudio.google.com/docs/image-generation).

```json
{
  "model": "gemini-nano-banana-3",
  "store": false,
  "input": [{"type":"text","text":"A single white ceramic cup with a cobalt rim."}],
  "response_format": {"type":"image","mime_type":"image/png","aspect_ratio":"1:1","image_size":"2K","background":"transparent"}
}
```

For edits, the source and each ordered reference precede the prompt as image parts with `type`, `mime_type` and base64 `data`. The server accepts PNG, JPEG and WebP. It caps the full inline request at 20 MB. Nano Banana 3 also accepts one source with `upscale:true` at 2K, 4K or 8K. The adapter sets `generation_config.image_config.task` to `upscale` and omits the text. It decodes a single PNG from a model output step before publishing the file. This release excludes masks, layered outputs, SVG, search grounding and multi-turn editing.

## Video request and recovery

[Gemini Omni 1.2 Flash](https://aistudio.google.com/docs/models/gemini-omni-flash) supports 24 fps at 16:9 or 9:16. The output estimates per second are $0.023172 at 360p, $0.069504 at 720p, $0.104256 at 1080p and $0.208512 at 4K. Google upsamples the last two. Use whole-second durations for the scene. The API also offers video references, editing and extension. This adapter covers new generation from text and still images.

| Operation | Tool | Inputs | Duration |
| --- | --- | --- | --- |
| `text` | `gemini_omni_text2video` | Prompt for a channel asset | 3–15 s |
| `image` | `gemini_omni_img2video` | Start frame, optional last frame | 3–15 s, up to 10 s with both frames |
| `reference` | `gemini_omni_reference` | 1–6 ordered pictures, including any opening guide | 3–15 s |

Episode production requires the reviewed storyboard opening. Only channel assets can use text alone. Google recommends inferring the task from prose. The plugin sets the [task parameter](https://aistudio.google.com/docs/omni#tasks-parameter) explicitly because a pair of images can represent either endpoints or independent subjects. The scene prompt explains the purpose of each picture. An example approved text request uses the same Interactions endpoint.

```json
{
  "model": "gemini-omni-1.2-flash",
  "background": true,
  "store": true,
  "input": [{"type":"text","text":"A wave breaks against the pier. Fixed camera. Surf only. No speech or music."}],
  "generation_config": {"video_config":{"task":"text_to_video"}},
  "response_format": {"type":"video","delivery":"uri","duration":"6s","aspect_ratio":"9:16","resolution":"720p"}
}
```

Omni takes no audio samples or supplied speech. A speaking scene requires explicit acceptance of a generated voice and `videoDirection.dialogueVoice` set to `model_generated`. Keep each exact line and its delivery in the prompt. Leave pinned voice assets intact. Review the rendered soundtrack for speaker assignment, words and lip motion, especially in languages other than English. See [Omni limitations](https://aistudio.google.com/docs/omni#limitations) and the [prompt guide](../../../skills/generate-cut-videos/references/prompt-gemini-omni.md).

`video_plan`, `video_approve` and `video_execute` use the normal episode budget and approval flow. [Background execution](https://aistudio.google.com/docs/background-execution) and [URI delivery](https://aistudio.google.com/docs/omni) require provider storage. The server records the interaction ID before polling `GET /v1beta/interactions/{id}`. It reads only `model_output` steps, waits for an active file and downloads an MP4. If interrupted, use `video_status` with the original request ID and `action:"refresh"`. A lost POST response without an ID requires reconciliation. Never repeat a paid POST automatically.

The server decodes the video frames with `ffprobe` before replacing the local file. A refresh can recover a damaged episode file from the same interaction. For a channel asset, read the provider ID in `data/<channel>/assets/.work/video-requests.jsonl` and retrieve the interaction and its file with the Gemini GET endpoints. Channel assets have no episode ID.

The forecast shows output cost. The video reservation adds allowances for the prompt, pictures and thinking. Settlement uses reported input, thought and output counts at [Standard rates](https://aistudio.google.com/docs/pricing) when the output split is complete. Otherwise the reservation stays an estimate. Neither figure guarantees the invoice amount.
