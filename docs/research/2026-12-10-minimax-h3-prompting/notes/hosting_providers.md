# MiniMax H3 prompt guidance from hosting providers, resellers and aggregators

Scope: third-party platforms that host or resell MiniMax H3 (anchor: https://huggingface.co/MiniMaxAI/MiniMax-H3), and the prompt guides, model pages and example prompts they publish. Research date 2026-12-10. Predecessor (Hailuo 02 / 2.3) guides were not collected because H3-specific provider material was ample (see Gaps).

Conventions used in the records below:
- Records are numbered R01–R40 across the whole file; each record appears once.
- "Verbatim quote" holds only strings that the fetched page returned inside quotation marks. Where a point came back only as paraphrase, the record says so.
- Evidence type uses the four allowed values, each followed by a qualifier: **vendor statement** (MiniMax's official syntax, relayed by the named page), **provider guide** (a host's own advice or a host's example prompt whose origin is not stated), **community anecdote**, and **tested** (only where the page reports its own runs — in practice only the Atlas Cloud author).
- A merged record quotes one source and lists corroborating URLs.
- Caveat: page text came through a summarizing fetch tool. Quotes for the key points were re-requested word for word (Kapwing, Atlas, Vercel, docs.comfy.org), but most fal quotes come from the first fetch, which did not ask for exact wording; spot-check the live pages before quoting them in a final report.

## Which providers host H3, under what model IDs, and since when?

### Takeaway
Ten third-party platforms whose pages I opened host H3 (fal, Atlas Cloud, Replicate, Runware, Alibaba Cloud Model Studio, Vercel AI Gateway, Higgsfield, Kapwing, Krea, WaveSpeed), plus ComfyUI for the open weights; the earliest dated host pages are July 30–31, 2026; the canonical name is "MiniMax H3", which several hosts equate with "Hailuo 3 / 3.0 / 03", and accepted durations and resolutions differ per host.

### Cited Findings
**Anchor model (vendor)**
- The HF card names the model only "MiniMax-H3" (no "Hailuo 03"); modes are T2VA and FL2VA (H3-Base-FL2VA, zero/one/two images) and omni-reference Ref2VA (H3-Base-Ref2VA); native stereo audio at 32 kHz; dialogue in 11 languages; 4–15 s at 24 fps; shorter side defaults to 768 px with 2K produced by H3-Regenerate-2K; aspect ratios 21:9, 16:9, 4:3, 1:1, 3:4, 9:16; Ref2VA up to 9 images, 3 videos and 3 audio clips (2–15 s each, ≤15 s total per type), 12 files max — [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- The card states "H3-Context-IR is critical to the quality of the final output"; Context-IR is a hosted service not open-sourced, and Regenerate-2K will be released "once it is ready." It lists fal as an Inference Provider and SGLang, vLLM, diffusers and ComfyUI as frameworks; the license requires an application form for users in the USA, EU, UK and South Korea — [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- No explicit release date on the HF card (only a collection "Updated Aug 9") — [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3). Runware gives the release date as July 30, 2026 — [Runware generating-video guide](https://runware.ai/docs/models/minimax-h3/guides/generating-video)

**Hosts whose pages were opened (confirmed)**
- **fal** — guide "MiniMax H3 Prompting Guide + 44 Video Examples", published Jul 31, 2026. Endpoint slugs shown in the guide: `minimax/hailuo-03/text-to-video`, `minimax/hailuo-03/image-to-video` (First & Last Frame), `minimax/hailuo-03/reference-to-video`; the text calls the model "MiniMax H3". States "Every endpoint returns 5 to 15 seconds at 24 FPS in 2K." and "prompts run up to 7,000 characters." — [fal guide](https://fal.ai/learn/devs/minimax-h3-prompting-guide). Conflict: a fal playground URL in the search listing uses `minimax/h3/reference-to-video` instead of `hailuo-03` (not opened) — [fal playground (listing only)](https://fal.ai/models/minimax/h3/reference-to-video/playground)
- **Atlas Cloud** — IDs `minimax/h3/text-to-video` (duration 5–10, default 8, 2K, ratio must be set explicitly), `minimax/h3/image-to-video` (first frame + optional `end_image`, 5–10, ratio adaptive by default), `minimax/h3/reference-to-video` (`refers[]` array, 5–15, up to 21:9); article dated Aug 27, 2026. A 768P request was rejected: "model MiniMax-H3 does not support resolution 768P, supported resolutions: 2K." Also: "Audio cannot ride alone" in `refers[]`; MiniMax docs list 4–15 s but these endpoints accept 5–10 or 5–15 — [Atlas Cloud guide](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)
- **Replicate** — ID `minimax/h3`; inputs `prompt`, `first_frame_image`, `last_frame_image`, `reference_image_urls`, `reference_video_urls`, `reference_audio_urls`, `duration` 4–15, `resolution` `768P` or `2K`, `ratio` (text-to-video concrete ratio; "image-to-video uses `adaptive`."); $0.08/s at 768P, $0.13/s at 2K, reference video billed per second like output; page shows created "3 months, 3 weeks ago" (≈ mid-August 2026 relative to the fetch date) and no prompting tips — [Replicate](https://replicate.com/minimax/h3)
- **Runware** — ID `minimax:h3@0`, release July 30, 2026; `positivePrompt` required, up to 7,000 characters; `duration` integer 5–15 (default 5); 2K only in six fixed size pairs (16:9 2560×1440, 21:9 2944×1248, 4:3 1920×1440, 1:1 1440×1440, 3:4 1440×1920, 9:16 1440×2560); variants named on the page: H3 Highspeed, Lite, Max, Fast, Max Turbo, H3 Image (IDs not given there) — [Runware generating-video guide](https://runware.ai/docs/models/minimax-h3/guides/generating-video); sound guide dated July 30, 2026 — [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice). The search listing also shows `minimax:h3@max` for H3 Max (not opened) — [Runware H3 Max examples (listing only)](https://runware.ai/docs/models/minimax-h3-max/examples)
- **Alibaba Cloud Model Studio** — ID `MiniMax/MiniMax-H3`; text-to-video, image-to-video (first, last, or first+last frame), multimodal reference-to-video; 768P and 2K; CNY 0.80/s (2K), CNY 0.50/s (768P); first 5 input images free, then CNY 0.20/image; 300 RPM (Beijing); no prompting tips and no date — [Alibaba Model Studio](https://help.aliyun.com/en/model-studio/minimax-h3)
- **Higgsfield** — article Aug 16, 2026: "Yes. H3 is the short name for MiniMax Hailuo 3.0."; runs inside Higgsfield's subscription with no MiniMax account; "Upload up to 9 images, 3 videos, and 3 audio clips"; 5/10/15 s at 20/40/60 credits, up to 2K; Start/End Frame control — [Higgsfield blog](https://higgsfield.ai/blog/minimax-h3-higgsfield)
- **Kapwing** — article by Emily Peng, Aug 31, 2026; calls it MiniMax H3, Hailuo 3.0, Hailuo H3 or Hailuo 03, released July 2026; model page kapwing.com/ai/models/minimax/h3; resolution "768p in Kapwing" vs "Up to 2K via API" — [Kapwing guide](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)
- **Krea** — page dated July 15, 2026, updated Aug 3, 2026; "MiniMax H3" in the Video Tool selector; lists Hailuo 3 / 3.0 / H3 as the same model and calls it the successor to Hailuo 2.3; 2K, 5–15 s per second, up to 9 images + 3 videos + 3 audio — [Krea blog](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026). Low reliability: its first date precedes the July 30 release date and it claims H3 has no generated audio (accepts audio only as reference), contradicted by native stereo audio on [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3) and [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)
- **WaveSpeed** — blog by "Dora", Aug 6, 2026, "Verified 2026-08-06 against the MiniMax official H3 blog, MiniMax Video Generation API docs, and Hugging Face MiniMax-H3 model page"; links `/minimax-h3-api`, no model ID stated — [WaveSpeed blog](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/)
- **ComfyUI (open weights, local)** — docs page reproduces the official modes (T2VA, I2VA, FL2VA, L2VA, R2V) and adds local-pipeline notes (frame `length`, canvas, `BasicGuider` at cfg 1, community embeddings); date not captured — [docs.comfy.org H3 guide](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md). comfyui-wiki (a community wiki, not a host) says the official prompt-writing skill was published Aug 9–10, 2026 and calls the reference mode "Ref2VA" — [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing)

- **Vercel AI Gateway** — ID `minimax/minimax-h3`; "MiniMax H3, released July 30, 2026, is MiniMax's video generation model."; inputs: text, starting image, first+last frame pair, or reference images/video/audio, and "Reference and keyframe modes are mutually exclusive, so choose one per request."; 2K mp4, 5–15 s, six aspect ratios; with a starting image "the output follows that image's aspect ratio." Price: the fetched page says "The listed video rate is N/A" (a search summary had shown $0.08/s — unresolved) — [Vercel model page](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md)

**Search listing only, not verified (page not opened or fetch failed)**
- Luma Labs Learning Center (two H3 prompt-guide URLs; both returned HTTP 404) — [Luma](https://lumalabs.ai/learning-center/articles/minimax-h3-prompting-guide)
- Runway help "Creating with Minimax H3" (HTTP 403) — [Runway help](https://help.runwayml.com/hc/en-us/articles/54046029551379-Creating-with-Minimax-H3)
- Magnific (formerly Freepik) H3 page — [Magnific](https://www.magnific.com/minimax-h3); also Picsart, Civitai, HackerNoon, DomoAI, WeShop, JXP, Tensor.art guides and a Simplismart HF mirror appeared in search results but were not opened.

### Inferences
- "Hailuo 03 / 3.0" is a marketing/product alias used by hosts (fal slugs, Higgsfield, Kapwing, Krea); MiniMax's own HF card uses only "MiniMax-H3". Treat both as the same model when searching.
- Host specs diverge (duration 4–15 vs 5–15 vs 5–10; 768P offered on Replicate, Alibaba and Kapwing but rejected on Atlas; Runware 2K only), so a portable prompt cannot assume one duration or resolution tier.
- The hosted API and the open weights differ: the HF card says Context-IR (prompt rewriting/context processing) and 2K regeneration are hosted-only, so hosted results may respond to plain prose differently from a local ComfyUI run of the same text.

### Gaps
- Exact go-live dates per host were not stated on most pages (fal guide Jul 31 and Runware Jul 30 are the earliest dated); Replicate gives only a relative date.
- Luma, Runway, Magnific and Picsart pages were not read; their IDs, dates and advice are unverified. Vercel's current price is unresolved (page shows "N/A"; a search summary showed $0.08/s).
- Runware's variant IDs (Fast, Max Turbo, Highspeed, Lite, Image) and their parameter differences were not read.

## What prompt structure, camera language, motion, dialogue/audio, reference-image, first/last-frame and duration/resolution advice do they give?

### Takeaway
Hosts converge on a sectioned brief (references with roles → scene → timeline → camera → audio → constraints), named film camera moves, physically described motion, a separate sound layer with sync words, and explicit role-scoping of each reference; the official structured syntax (fields, `[Shot N]` cut times, `(S1)` + `<d>` dialogue tags) is republished by ComfyUI-related pages.

### Cited Findings

**Structure / format**

- **R01**
  - Technique: Write a short brief naming subject, action, camera/shot and mood/audio, ordered general → specific, not a keyword list.
  - Topic category: structure/format
  - Example prompt fragment: "A dragon flying over New York City, sweeping drone shot tracking from behind" ([Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026))
  - Source URL: [WaveSpeed, Aug 6, 2026](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/); corroborating [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026)
  - Verbatim quote: "A clear MiniMax H3 prompt names four things: the subject, the action, the camera or shot, and the mood or audio you want." / Krea: "Describe the shot like a director: subject, camera movement, lighting, and mood."
  - Model tag: generic video prompting (stated for H3; nothing in it is specific to H3)
  - Evidence type: provider guide (WaveSpeed checked against official docs, not its own renders)

- **R02**
  - Technique: Lay the prompt out as ordered sections — References → Retention → Scene → Timeline → Camera → Audio → Constraints — treating it as a specification of change over time; simple shots may need only action, camera and one retention rule.
  - Topic category: structure/format
  - Example prompt fragment: "[0–3s]" … "[3–6s]" timed beats under a Timeline section ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/))
  - Source URL: [Kapwing, Aug 31, 2026](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide) (six blocks: style, timeline, camera, audio, text, negatives)
  - Verbatim quote: "References → Retention → Scene → Timeline → Camera → Audio → Constraints." / "a specification for change over time," / Atlas: "And here is the six-block shape every strong official prompt turns out to share."
  - Model tag: H3-specific
  - Evidence type: provider guide

- **R03**
  - Technique: Official base-mode layout (T2VA/I2VA/FL2VA/L2VA): keyframe modes open with a fixed alignment line, a blank line, then three fields in order `integrated_multimodal_description` (overall scene, then timed `[Shot N]` blocks), `overall_soundscape`, `non_diegetic_music`; T2VA starts at the fields.
  - Topic category: structure/format
  - Example prompt fragment: "For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced." (I2VA); "<Picture 1> (from [Shot N]) aligns with the S.SS-second mark of the target video." (L2VA)
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); corroborating [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing)
  - Verbatim quote: "T2VA starts at the fields directly." / "Overall scene, then timed shots inside `[Shot 1]`." / "MiniMax H3 prompts are **structured, not free-form**."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official base-guide syntax relayed by docs.comfy.org)

- **R04**
  - Technique: Official reference-mode (Ref2VA/R2V) six sections — `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music` — with labels `<Subject N>`, `<Picture N>`, `<Video N>`, `<Audio N>`, task types joined by `+`, and retention levels per reference (visual: `fully_preserved`, `partially_preserved`, `attribute_transfer`, `weak_reference`; audio: `fully_copy`, `partially_copy`, `reference`, `weak_reference`). Generation tasks normally run 350–500 English words (paraphrase).
  - Topic category: structure/format
  - Example prompt fragment: `[video continuation + keyframe completion]`; "<Audio 1>: reference - the target speaker follows <Audio 1>'s voice timbre without copying the original signal."
  - Source URL: [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); corroborating [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/) (same retention levels; six fields), [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "<Audio 1>: reference - the target speaker follows <Audio 1>'s voice timbre without copying the original signal."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official reference-guide syntax relayed by comfyui-wiki, a community wiki, and Kapwing)

**Subject & reference binding**

- **R05**
  - Technique: Give every uploaded reference an explicit job in the text, addressed by its index (mood/style vs character vs camera vs voice).
  - Topic category: subject & reference binding
  - Example prompt fragment: "use Video 1 for the camera movement, Image 2 for the character, and Audio 3 for the voice." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield))
  - Source URL: [fal, Jul 31, 2026](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield), [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide), [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)
  - Verbatim quote: fal: "Use Image 1 for the overall mood and visual language; use Image 2 as the protagonist reference." / Higgsfield: "Describe what happens in the scene, and tell H3 what each reference is for." / Runware: "address each reference by index in the prompt."
  - Model tag: H3-specific
  - Evidence type: provider guide (fal example prompt, origin not stated; Higgsfield, Runware advice; Atlas's article is built on MiniMax's official prompts but does not tie this fragment to a named one)

- **R06**
  - Technique: Scope what each reference contributes ("only") and resolve conflicts between references by naming which wins and which cue to ignore.
  - Topic category: subject & reference binding
  - Example prompt fragment: "Use the lighting from Image 1. Ignore lighting cues from Image 2."
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)
  - Verbatim quote: "Video 1 defines the hand trajectory and movement timing only."
  - Model tag: H3-specific
  - Evidence type: provider guide

- **R07**
  - Technique: Write identity/product invariants as a concrete trait list (hair, accessories, wardrobe, logo, colours) rather than "keep X consistent", and repeat that they stay identical across shots.
  - Topic category: subject & reference binding
  - Example prompt fragment: "Keep the boot shape, graphics, wordmark, and colors identical in every shot." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield))
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/) (separate invariants from variables), [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)
  - Verbatim quote: "Preserve the half-up long black hair, openwork silver crown, indigo ribbon, layered pale hanfu." / Kapwing: "Instead of writing "Keep the woman consistent", be explicit."
  - Model tag: H3-specific
  - Evidence type: provider guide (fal example prompt, origin not stated; Kapwing advice)

- **R08**
  - Technique: Give a character/reference sheet its own `<Picture N>` label separate from subjects, and point individual shots at a specific panel of it.
  - Topic category: subject & reference binding
  - Example prompt fragment: "full front view of `<Picture 2>`."
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "Give the sheet its own `<Picture N>`."
  - Model tag: H3-specific
  - Evidence type: provider guide (ComfyUI)

- **R09**
  - Technique: Feed clean references — evenly lit, frontal, unobstructed face images and a clean voice clip; profile shots or noisy audio give the model less to work with.
  - Topic category: subject & reference binding
  - Example prompt fragment: none given by source (asset advice); paired role line from the same page: "Image 2 for the character, and Audio 3 for the voice."
  - Source URL: [Higgsfield, Aug 16, 2026](https://higgsfield.ai/blog/minimax-h3-higgsfield)
  - Verbatim quote: "reference images with even lighting, a direct face angle, and nothing covering the features." / "a clean audio clip for the voice."
  - Model tag: H3-specific
  - Evidence type: provider guide

- **R10**
  - Technique: Use a reference video to transfer motion, performance timing, camera move or edit rhythm onto a new subject, saying "closely" and naming which aspects transfer.
  - Topic category: subject & reference binding
  - Example prompt fragment: "Match Reference Video 1 closely for shot rhythm, transition language, and music."
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)
  - Verbatim quote: fal: "Match the character motion, expressions, and performance timing in Image 1 closely to Input Video 1." / Runware: "transfer motion, a camera move, or an acting performance from a reference video"
  - Model tag: H3-specific
  - Evidence type: provider guide (fal example prompt, origin not stated; Runware advice)

- **R11**
  - Technique: For a voice reference, state whether it supplies timbre/cadence only or is reused as audio; a timbre-only reference is not reused as dialogue. To keep a reference soundtrack whole, say so and forbid new dialogue — Kapwing: "Keep its original vocals, timing, and background music, and do not generate new dialogue."
  - Topic category: subject & reference binding
  - Example prompt fragment: "Match the voice in Audio 1." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)); "`<Audio 2>: reference - ...`" ([docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md))
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide), [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "Audio 1 provides the speaker's vocal character and delivery cadence only."
  - Model tag: H3-specific
  - Evidence type: provider guide

**Camera**

- **R12**
  - Technique: Use named film camera terms (dolly in, track, pan, rack focus, handheld, locked-off, whip pan, orbit) plus lens/depth cues instead of "make it cinematic"; a move can be aimed at a labelled reference.
  - Topic category: camera
  - Example prompt fragment: "subtle handheld shake, then push in quickly and rack focus onto Image 1." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)); "Slow cinematic push-in, shallow depth of field, photoreal." ([Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video))
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video), [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield) ("a slow orbit, a handheld tracking shot"), [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026) ("low tracking shot through the stems.")
  - Verbatim quote: "dolly in, track left, pan right, rack focus, handheld, locked-off, and whip pan." (contrasted with "make it cinematic.") / on the predecessor syntax: "Do not treat the older bracketed Director commands as H3's primary camera-control syntax." (Kapwing associates `[Zoom in]`-style commands with earlier Hailuo Director workflows)
  - Model tag: H3-specific (the bracket-command caution refers to predecessor Hailuo Director syntax)
  - Evidence type: provider guide (Kapwing advice; Runware, Higgsfield, Krea example prompts)

- **R13**
  - Technique: Official camera grammar — motion type, then amplitude ("small"/"large") and speed ("slow"/"fast"), written as an action inside the shot; omit both for medium/normal. Zoom = focal length change with a stationary camera; push/pull = camera body moves (paraphrase).
  - Topic category: camera
  - Example prompt fragment: "The camera pushes in with small amplitude at slow speed toward the folded letter in her hands."
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); corroborating [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing)
  - Verbatim quote: "The camera pushes in with small amplitude at slow speed toward the folded letter in her hands."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official camera grammar relayed by docs.comfy.org)

- **R14**
  - Technique: When the camera must not move, say so with explicit refusals (locked off, no push-in, no cuts) and ask the model to integrate the subject into the fixed plate.
  - Topic category: camera
  - Example prompt fragment: "Keep the camera fixed and integrate fur, lighting, and shadows realistically into the scene." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide))
  - Source URL: [Atlas Cloud, Aug 27, 2026](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); corroborating [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)
  - Verbatim quote: "locked off, static wide shot, no push in, no cuts."
  - Model tag: H3-specific
  - Evidence type: provider guide (example prompts from Atlas's article built on official prompts and from fal; the specific official source prompt is not named)

- **R15**
  - Technique: Describe subject motion and camera motion as two separate sentences with matched speeds.
  - Topic category: camera
  - Example prompt fragment: "She walks forward at a relaxed pace. The camera tracks backward at the same speed."
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)
  - Verbatim quote: "She walks forward at a relaxed pace. The camera tracks backward at the same speed."
  - Model tag: H3-specific
  - Evidence type: provider guide

**Motion & physics**

- **R16**
  - Technique: Write each action as a trajectory (starting state → movement → ending state) naming the body part, grip point and speed, with physical verbs.
  - Topic category: motion & physics
  - Example prompt fragment: "She reaches forward with her right hand, grips it around the upper third..." ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)); "one continuous accelerating swoop from heel to toe that ramps down to slow motion." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)); "wings beating in slow powerful strokes" ([Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026))
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield), [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026), [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video) ("turning slowly toward camera.")
  - Verbatim quote: "starting state → movement → ending state."
  - Model tag: H3-specific
  - Evidence type: provider guide (Kapwing advice; Higgsfield, Krea, Runware example prompts)

**Multi-shot & pacing**

- **R17**
  - Technique: Provider convention — sequence beats and shots with time ranges in brackets or labels, and state cuts with a time ("Hard cut at 6 seconds…").
  - Topic category: multi-shot & pacing
  - Example prompt fragment: "Shot 1 (0.0–1.2s): extreme close-up of the knitted collar." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)); "[2s-4s] Smooth zoom to her right arm." ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)); "Hard cut at 6 seconds to a locked close-up." ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/))
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating Higgsfield, Atlas, Kapwing as linked
  - Verbatim quote: "[0–2 seconds] High-angle overhead shot." / Higgsfield: "Multi-shot storytelling generates a connected sequence instead of one isolated clip."
  - Model tag: H3-specific
  - Evidence type: provider guide (example prompts from fal, Atlas, Higgsfield, Kapwing). **Conflicts with R18.**

- **R18**
  - Technique: Official notation — `[Shot 1]` starts at 0.00 s with no timestamp; each later shot gets one cut time, strictly ascending and within the clip, phrased as an action ("the camera cuts to"); avoid ranges. Cut only when the new shot brings new information; for a distance or slight angle change keep one shot and move the camera.
  - Topic category: multi-shot & pacing
  - Example prompt fragment: "[Shot 2] At 00:03.500, the camera cuts to..."
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); corroborating [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing)
  - Verbatim quote: avoid ranges like "[5s-8s]" / a cut "must introduce new information (subject, space, state, viewpoint, time)."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official timing notation relayed by docs.comfy.org). **Conflicts with R17's range notation**; no source compared the two on renders.

- **R19**
  - Technique: Keep one idea per clip, give long clips enough sustained motion to fill them, and keep punchy beats short; padding a simple action to full length stalls or loops.
  - Topic category: multi-shot & pacing
  - Example prompt fragment: none given by source
  - Source URL: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); corroborating [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/)
  - Verbatim quote: Runware: a 15-second clip "is one continuous take, so it needs a subject with enough sustained motion to fill it." / "stay at 5 to 8 seconds" / WaveSpeed: "trying to pack three scene changes into a few seconds usually produces mush that no prompt tweak can rescue." / Atlas on a prompt with no timeline: "You asked for ten seconds and described one moment, so you get one slow push-in stretched over ten seconds."
  - Model tag: H3-specific
  - Evidence type: provider guide (Runware, WaveSpeed, Atlas)

- **R20**
  - Technique: For sequences longer than one generation (over 15 s), condition the next clip on the previous clip's ending state, repeat the same identity and reference-role language, and stitch the clips downstream.
  - Topic category: multi-shot & pacing
  - Example prompt fragment: none given by source
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [Vercel](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md) (for clips over 15 seconds, generate several clips and stitch them downstream — paraphrase)
  - Verbatim quote: "One useful workflow is to take the ending state of one clip and use it to condition the beginning of the next." / "longer sequences generally need to be assembled from multiple generations."
  - Model tag: H3-specific
  - Evidence type: provider guide

**Dialogue & audio**

- **R21**
  - Technique: Put sound in its own layer after the picture (a `Sound:` clause or plain sentence): a stacked ambience bed of named location sounds, plus each effect bound to an on-screen event with "as / when / then" or a timestamp; vague category nouns drift.
  - Topic category: dialogue & audio
  - Example prompt fragment: `a loud festive cork pop exactly as the cork flies, then the fizz of overflowing foam`; `Sound: steady rain against the glass, a low murmur of conversation, the occasional clink of a cup`; "ice lightly tapping crystal, a faint cigar burn, subtle room air, clothing movement." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)); "[6.2s] She pulls the tab open. A sharp metallic click occurs first..." ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/))
  - Source URL: [Runware sound-and-voice, Jul 30, 2026](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice); corroborating [Runware generating-video](https://runware.ai/docs/models/minimax-h3/guides/generating-video), [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide), [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)
  - Verbatim quote: "A `Sound:` clause at the end of the prompt is where you direct it." / sync words "bind an effect to a moment." / "The hammer rings as it strikes" syncs while "forge sounds" drift
  - Model tag: H3-specific
  - Evidence type: provider guide (Runware advice; fal, Kapwing example prompts)

- **R22**
  - Technique: In multi-speaker scenes that use audio (voice) references, anchor each spoken line to a visible event (who acts, who turns) rather than to a timecode, because lines can be assigned to the wrong speaker.
  - Topic category: dialogue & audio
  - Example prompt fragment: none given by source (pairs with the `(S1)` identity phrase of R26)
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "Wrong-speaker assignment can happen." / "Tie lines to visible events, not timecodes."
  - Model tag: H3-specific
  - Evidence type: provider guide (ComfyUI; no test method stated)

- **R23**
  - Technique: Score music cues on the timeline — when each instrument enters and where hits land (e.g., on every cut).
  - Topic category: dialogue & audio
  - Example prompt fragment: "a deep pulsing drone underneath, punchy impact hits on every cut." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)); "at 6 seconds the jazz bass groove joins." ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide))
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating Higgsfield, Atlas as linked
  - Verbatim quote: "bring in the low beat at 3 seconds, jazz-bass movement at 6 seconds, and a short sax/brass riff at 10 seconds."
  - Model tag: H3-specific
  - Evidence type: provider guide (example prompts from fal, Higgsfield and Atlas's article built on official prompts; origin of each fragment not stated)

- **R24**
  - Technique: Brief music like a composer (genre, tempo, mood, instrumentation), add "no vocals" to keep a bed clean, re-score by changing only the music sentence with the visual prompt fixed, and describe a style instead of naming a real song or artist.
  - Topic category: dialogue & audio
  - Example prompt fragment: `an upbeat modern electronic track with a punchy kick, a warm rolling bassline, ... no vocals`
  - Source URL: [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)
  - Verbatim quote: "no vocals" "kept the bed clean under a product shot." / naming a real song "invites output that echoes an existing work."
  - Model tag: H3-specific
  - Evidence type: provider guide (reports an observed result — "kept the bed clean" — without a stated test method)

- **R25**
  - Technique: Plain-prose dialogue — put the line in quotation marks with a delivery and voice description (tone, mic distance, room tone); keep it to a sentence or two for a five-second clip, because long lines strain lip-sync.
  - Topic category: dialogue & audio
  - Example prompt fragment: `says, clearly and warmly, "This is what your video can sound like."`; `her spoken line in a clear warm voice, close-miked, with quiet room tone underneath`
  - Source URL: [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)
  - Verbatim quote: H3 "both speaks it and moves the mouth to match." / "a paragraph will feel rushed or run past the end." / long lines "will strain the lip-sync."
  - Model tag: H3-specific
  - Evidence type: provider guide

- **R26**
  - Technique: Official dialogue markup — give every voiced character a speaker ID `(S1)`, `(S2)` (joint `(S1,S2)`) kept across shots, put the identifying/voice phrase (age, gender, pitch, timbre, rate, accent) outside the tag, and only the language tag plus verbatim words inside `<d>…</d>`, ending with one terminal punctuation mark; non-speaking characters get no ID. Voiceover uses "says in an off-screen voiceover" and states the lips stay closed; `<scenetrans>` carries a line across a cut, `<cutoff>` marks a line cut off at the end.
  - Topic category: dialogue & audio
  - Example prompt fragment: "The young woman with a quiet, breathy voice (S1) says: <d>[English] I get off at the next station.</d>"; "(S2) answers in a low cockney voice,"
  - Source URL: [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); corroborating [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "non-vocalizing characters get none." / audio "continues seamlessly across the cut." / docs.comfy.org: "Ellipses often hurt intelligibility."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official dialogue markup relayed by comfyui-wiki and docs.comfy.org)

- **R27**
  - Technique: Fill both audio fields explicitly — `overall_soundscape` (1–4 sentences of ambience/physical sound, no dialogue or music) and `non_diegetic_music` (1–3 sentences or `N/A`) — to keep the model from inventing speech or picking its own track.
  - Topic category: dialogue & audio
  - Example prompt fragment: `non_diegetic_music: N/A`
  - Source URL: [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); corroborating [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md), [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)
  - Verbatim quote: "Do not repeat dialogue or music here," / "Use `N/A` only for full silence." / docs.comfy.org: "If unwanted speech appears, fill both fields explicitly." / Atlas (hosted, prose prompts): "If you say nothing, the model still ships you a track. It just picks one."
  - Model tag: H3-specific
  - Evidence type: vendor statement (official field rules relayed by comfyui-wiki and docs.comfy.org) + provider guide (Atlas on hosted prose prompts)

**Image / first-frame**

- **R28**
  - Technique: Pin both ends with first and last frames ("exact opening/ending frame"), e.g. two panels of a comic as start and end; crop the source image to the target ratio first, because first/last-frame output follows the image's aspect ratio. On some hosts keyframe mode and reference mode cannot be combined in one request (Vercel), while Higgsfield says Start/End Frame can be combined with references.
  - Topic category: image/first-frame
  - Example prompt fragment: "Use Image 1 as the exact opening frame and the second as the exact ending frame."
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield) ("This locks the opening and closing frame of the clip directly,"), [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video) ("a first and last frame into one continuous shot."), [Replicate](https://replicate.com/minimax/h3) ("image-to-video uses `adaptive`."), [Vercel](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md) ("Reference and keyframe modes are mutually exclusive, so choose one per request."), [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide) ("comic panel 2 in, comic panel 6 out.")
  - Verbatim quote: "Use Image 1 as the exact opening frame and the second as the exact ending frame."
  - Model tag: H3-specific
  - Evidence type: provider guide (fal, Higgsfield, Runware, Replicate, Vercel) + tested: the Atlas author requested 1:1 on image-to-video and got 1472×1440, concluding the source frame's shape wins ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide))

**Parameters**

- **R29**
  - Technique: Choose the format before writing and pass only a size/duration/resolution the specific endpoint accepts (hosts differ: 4–15 / 5–15 / 5–10 s; 768P on some hosts, 2K only on others; Runware's six fixed 2K pairs or none); prompts may run to 7,000 characters on fal and Runware.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment: "16:9, 10 seconds." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield))
  - Source URL: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); corroborating [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide), [Replicate](https://replicate.com/minimax/h3), [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide), [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/)
  - Verbatim quote: Runware: "Choose the format before you write." / "set one of these pairs or neither" / WaveSpeed: "Exact prompt syntax and supported controls vary by version and platform," / confirm "which fields your specific route actually accepts before standardizing a format."
  - Model tag: H3-specific
  - Evidence type: provider guide + tested (Atlas: 768P rejected with "model MiniMax-H3 does not support resolution 768P, supported resolutions: 2K.")

- **R30**
  - Technique: Local open-weights runs — set `length` in frames at 24 fps snapped to "17k+5" (default 124 ≈ 5 s) and a canvas in multiples of 32 (native 16:9 1344×768); canvas size changes the video latent, so the same seed and prompt can give different dialogue at another size; a larger canvas helps R2V identity; to raise quality of a good take, upscale the finished clip instead of re-rendering.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment: none given by source (node parameters)
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md) (page undated)
  - Verbatim quote: "17k+5" / "In R2V, a larger canvas also shrinks the reference images less, so identity holds better." / "To keep a take that already works, upscale the finished clip instead of re-rendering it on a new canvas."
  - Model tag: H3-specific
  - Evidence type: provider guide (docs.comfy.org)

**Style & lighting**

- **R31**
  - Technique: Name the look (grade, lighting, lens/exposure texture) and name the looks to avoid.
  - Topic category: style & lighting
  - Example prompt fragment: "backlit exposure breathing, and slightly coarse noise in the shadows." / "wide angle lens with strong perspective distortion" ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)); "dramatic chiaroscuro lighting" ([Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)); "cold desaturated grade" ([Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026))
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating fal, Runware, Krea as linked
  - Verbatim quote: "Natural documentary color rather than saturated travel-ad grading." / "Avoid polished commercial lighting."
  - Model tag: H3-specific
  - Evidence type: provider guide (Kapwing advice; fal, Runware, Krea example prompts)

**Iteration workflow**

- **R32**
  - Technique: Iterate on short clips with a locked seed, changing one variable at a time, then deliver at full length and probe the output's streams (video + stereo audio) before use; save working prompts as a house style guide.
  - Topic category: iteration workflow
  - Example prompt fragment: none given by source
  - Source URL: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); corroborating [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide), [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/) (one variable at a time, save working prompts — paraphrase)
  - Verbatim quote: Runware: "Video is slow to iterate, so a fixed seed keeps a result you like while you adjust the wording." / Atlas: "Iterate at 5 seconds, deliver at 10 or 15." / "Probe the container: it should come back h264 plus AAC stereo."
  - Model tag: H3-specific
  - Evidence type: provider guide (Runware, Atlas, WaveSpeed advice)

**Other**

- **R33**
  - Technique: Video edit mode — instruct only the change (single swap, or a semicolon list of swaps) and name what must be preserved; the edit applies to the existing footage rather than a full regeneration.
  - Topic category: other
  - Example prompt fragment: "Replace the newspaper with a green hardcover book; replace the chair with a red sofa."
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield) ("applies to the existing footage")
  - Verbatim quote: "Replace the cat in the video with a dog." / "Preserve the buildings, pedestrians, and overall environment in Video 1 as photoreal live action."
  - Model tag: H3-specific
  - Evidence type: provider guide (fal example prompts, origin not stated; Higgsfield)

- **R34**
  - Technique: Community trigger embeddings for local ComfyUI (`embedding:name`, files in `ComfyUI/models/embeddings/`), e.g. effect presets; unofficial.
  - Topic category: other
  - Example prompt fragment: `embedding:minimaxh3_bullet_time`
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: (names only) `minimaxh3_bullet_time`, `minimaxh3_fire_breath`, `minimaxh3_truman_show`
  - Model tag: H3-specific
  - Evidence type: community anecdote (listed by the ComfyUI docs as unofficial)

### Inferences
- Atlas builds its article on 45 official prompts and fal's guide carries 44 video examples; fal and Atlas show near-identical fragments (Image 1 as mood/style reference and Image 2 as the lead character; a jazz bass entering at 6 seconds), so much of the "gallery" material across hosts is probably MiniMax's own example set rather than independent provider findings.
- Hosted guides (fal, Atlas, Runware, Higgsfield, Kapwing, Krea) show prose prompts, while the Comfy pages show the official structured syntax (R03, R04, R18, R26, R27). No source compared the two on the same host; the HF card's note that Context-IR is a hosted-only step suggests the hosted API may preprocess prose, but nothing fetched states how.
- Shot-timing notation is unresolved: provider examples use ranges (R17) while the official grammar forbids them (R18). For a pipeline that writes one prompt per scene, the official single-cut-time form is the safer default for local runs; on hosted runs neither form was compared.

### Gaps
- No host published a controlled comparison (same seed, prose vs structured syntax, ranges vs cut times).
- First/last-frame prompting beyond "exact opening/ending frame" (how to describe the in-between motion) is thin in provider material; Kapwing says it gives no detailed guidance for the frame-based modes.
- Runway's help article (403) and Luma's guides (404) may hold reference-tagging syntax specific to those apps.

## What do their galleries show for strong results? (example prompt fragments)

### Takeaway
Gallery and article prompts that hosts present as strong results are long, timed and multi-layered: explicit reference roles, timed shot beats, one restrained camera idea per beat, timed music and SFX, spelled-out on-screen text, and a closing negative list; the records below are those whose primary evidence is an example prompt rather than prose advice.

### Cited Findings

- **R35**
  - Technique: Treat transitions as physical camera events (cut at peak motion blur, snap back into focus) and forbid soft transitions when the edit should feel fast.
  - Topic category: multi-shot & pacing
  - Example prompt fragment: "Keep the edit fast and use hard cuts only—no fades or soft transitions."
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)
  - Verbatim quote: "Cut at peak blur, then settle and snap back into focus."
  - Model tag: H3-specific
  - Evidence type: provider guide (fal example prompt, origin not stated)

- **R36**
  - Technique: Spell every word that must be readable inside quotation marks (verbatim, original language), time its reveal, and add a line against garbled or extra text; unspelled text comes out as text-like texture.
  - Topic category: other
  - Example prompt fragment: "begin slightly blurred and at low opacity, then fade into clarity over 0.3–0.5 seconds." / "Do not introduce Chinese text, garbled characters, or misspellings." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide))
  - Source URL: [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); corroborating [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide), [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md) (on-screen text in double quotes, verbatim)
  - Verbatim quote: "If a word needs to be readable, type the word."
  - Model tag: H3-specific
  - Evidence type: tested — the Atlas author ran the official noir-title prompt (credits legible, "no job title used twice") and the official game-UI prompt, whose unspelled HUD text came out as "ETR METNO CITFEP"; Runware lists "exact on-screen text" among H3's weaker areas ([Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video))

- **R37**
  - Technique: Hosted example prompts end with an explicit negative/constraint list (style exclusions, unwanted transitions, unwanted content, no subtitles); Atlas: "The negative list is the primary style control, not a patch." and, without one, "Left alone, the model reaches for soft dissolves, invents extra on-screen text, and adds a subtitle strip nobody asked for."
  - Topic category: negatives & failure avoidance
  - Example prompt fragment: "No plastic-toy look, no smooth 3D-render surfaces, no exaggerated glow on the shoe itself." ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)); "Do not show giant eyes, split mouths, fangs, threatening behavior, lunges, sudden black frames, or jump scares." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide))
  - Source URL: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); corroborating [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield), [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide), [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/) (no subtitles, no extra people, no duplicate objects, no morphing — paraphrase)
  - Verbatim quote: "No soft dissolves or fluid morphs."
  - Model tag: H3-specific
  - Evidence type: provider guide (example prompts from fal and Higgsfield; Atlas advice). **Conflicts with R38** for local runs.

Gallery-evidenced records kept under the previous question by topic: R05 (reference roles), R07 (invariant lists), R10 (motion transfer), R14 (locked camera), R17 (timed shot labels), R23 (timed music cues), R28 (first/last frame), R33 (edit instructions).

Showcased pieces the fetched pages present as results:
- Atlas Cloud ran three official prompts and two of its own: the official noir title sequence (credits legible and correctly spelled, "no job title used twice"), the official game UI (all six timestamped beats in order, unspelled HUD text garbled), the official trailer title (spelled title came back as ordered), a "This Is Fine" dog image-to-video (ratio followed the source frame) and an office-relocation reference-to-video (same hat, mug and ink weight kept from one reference image) — [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)
- Higgsfield's showcase is a boot ad built from role lines, an identity lock, an exact count and a negative list: "Keep the boot shape, graphics, wordmark, and colors identical in every shot." / "Exactly one boot in the frame — never two or three, no duplicates in reflections other than the natural floor mirror." / "a deep pulsing drone underneath, punchy impact hits on every cut." — [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)
- Krea's four short single-shot prompts: "A massive ship sailing through rough open waters under heavy grey skies, waves crashing against the hull"; "A dragon flying over New York City, sweeping drone shot tracking from behind"; "An office scene in 90s London. A superhero crashes through the building in an explosion of glass and paper"; "A field of yellow flowers blowing in the wind under clear blue skies, low tracking shot through the stems" — [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026)
- fal's guide pairs its fragments with 44 video examples (role lines, timed blocks, music entry times, negative lists, edit swaps) — [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)

### Inferences
- Showcase prompts split into two styles: long multi-layer briefs (Atlas/official, fal, Higgsfield) and one-line subject + camera prompts (Krea). Only the long briefs come with reported checks (Atlas), so the one-line style has no evidence of being as controllable.

### Gaps
- No host shows a failed gallery prompt beside its fix, except Atlas's garbled-HUD case.

## What do they warn against (artifacts, morphing, text, crowd scenes, fast motion)?

### Takeaway
Documented warnings are: small faces losing identity and fast motion losing geometry (fix by shot design), exact text and object counts, overloaded clips and padded long clips, lip-sync strain from long lines, wrong-speaker assignment with audio references, endpoint parameter rejections, naming real songs, and (local runs) ban lists with no negative branch; morphing and garbled text appear mostly as negative clauses inside example prompts rather than as documented failures, except Atlas's tested garbled-HUD case.

### Cited Findings

- **R38**
  - Technique: In the local ComfyUI pipeline there is no negative branch, so a ban list can add the banned concept; state what should appear instead.
  - Topic category: negatives & failure avoidance
  - Example prompt fragment: none given by source
  - Source URL: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
  - Verbatim quote: "`BasicGuider` runs at `cfg` 1 with no negative branch."
  - Model tag: H3-specific
  - Evidence type: provider guide (ComfyUI). Note: this concerns separate negative-prompt inputs and ban lists in a local run; no source tested in-prompt "no X" sentences on the hosted API against omitting them.


- **R39**
  - Technique: Frame identity-critical beats medium or close and keep fast movement out of them, because small faces lose identity detail and fast motion loses clean geometry; fix this through shot design, not a longer prompt.
  - Topic category: negatives & failure avoidance
  - Example prompt fragment: "Show the face only in close-up or extreme close-up." ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide))
  - Source URL: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); corroborating [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide), [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video) (weak at "holding one specific character's face across a whole clip.")
  - Verbatim quote: "fine identity details become inherently harder to preserve as a face gets smaller in frame." / "Very fast movement gives the model less room to resolve clean geometry."
  - Model tag: H3-specific
  - Evidence type: provider guide

- **R40**
  - Technique: State exact subject counts (and where duplicates are allowed, e.g. a reflection), since precise counts are a known weak spot.
  - Topic category: negatives & failure avoidance
  - Example prompt fragment: "Exactly one boot in the frame — never two or three, no duplicates in reflections other than the natural floor mirror."
  - Source URL: [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); corroborating [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)
  - Verbatim quote: Runware: weaker at "exact on-screen text, precise object counts, or holding one specific character's face across a whole clip."
  - Model tag: H3-specific
  - Evidence type: provider guide (Higgsfield example prompt; Runware advice)

Other warnings (already recorded above, not counted again):
- Overloaded clips: "trying to pack three scene changes into a few seconds usually produces mush that no prompt tweak can rescue." (R19) — [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/)
- Padded long clips: "tends to stall or loop rather than develop." (R19) — [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)
- Lip-sync: long lines "will strain the lip-sync"; dialogue is "the most demanding" audio use (R25) — [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)
- Real songs: naming one "invites output that echoes an existing work." (R24) — [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)
- Garbled unspelled text "ETR METNO CITFEP" (R36, tested) — [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)
- Wrong speaker: "Wrong-speaker assignment can happen." (R22) — [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
- Unrequested dissolves, invented text and subtitle strips when no negative list is given (R37) — [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)
- Same seed and prompt at a different canvas size "give different dialogue" (R30) — [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)
- Endpoint rejections: 768P on Atlas; adaptive ratio rejected on text-only; "Audio cannot ride alone" in `refers[]` (R29, tested) — [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); Runware rejects mismatched or single width/height: "Passing a width and height that do not match a pair is rejected, and passing only one of the two is rejected." — [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)
- Blocked generations may come from safety rules, IP safeguards or version changes; Kapwing: "the solution is not to search for alternate wording that bypasses the restriction." — [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); the HF card says safety moderation can produce false positives and negatives — [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3)

### Inferences
- "No morphing", "no soft dissolves" and "no garbled text" recur as negative clauses in example prompts (R37), which suggests hosts and MiniMax expect those artifacts, but no fetched page documents their frequency.
- The recurring fix across providers is structural (shot size, one idea per clip, timed binding of sounds and lines to visible events) rather than more adjectives.

### Gaps
- Nothing fetched addresses crowd scenes specifically.
- No host reported a measured artifact rate (morphing, hand errors, identity drift) for H3.
- Predecessor (Hailuo 02 / 2.3) provider guides were not collected because H3 material was sufficient; the only predecessor-related item is Kapwing's caution against the older bracketed Director commands (R12).
