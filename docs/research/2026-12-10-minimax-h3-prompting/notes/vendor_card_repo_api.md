# MiniMax H3 prompting techniques from the vendor's non-guide primary sources (model card, GitHub repo, release blog, open-platform API docs)

Scope note. Sources read in full or in the relevant parts on 2026-12-10: the Hugging Face model card README and its `scripts/readme/*.sh` request scripts, the GitHub repo `MiniMax-AI/MiniMax-H3` (README, `skills/` tree, commit history), the release blog, the MiniMax open-platform docs (v2 create, H3-Context-IR, regeneration, video-generation guide EN and CN, "H3 Feature Highlights" gallery, models intro, release notes, local-deploy-h3, legacy v1 T2V/I2V/FL2V/S2V), and the Hugging Face diffusers integration (docs page and `encoders.py`, which the vendor card links as a recommended framework). The two prompt-writing guides in the HF repo's `docs/` were not mined: the files `skills/h3-prompt-writing/references/base-en.txt` and `ref-en.txt` on GitHub are byte-identical to `docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md` and `..._ref_en.md` (same SHA-256 prefix `2cfebc096a6e0837` and `1e574f356716ad55`), so they belong to the other researcher. `SKILL.md` restates those guides and appears here only in R30 and R31, flagged as overlap. Authorship of the quoted Hub-skill text was checked with `gh api commits?path=`. Every quoted line in `model-selection.md`, `fallback-policy.md`, `h3-video-prompt-template.md` and the brand-promo, minimalist-ad, music-video and hand-drawn `SKILL.md` files comes from the vendor-org repo's initial skills upload (commit 8234c122 by account RyanLee-Dev, 2026-08-05, the same account that added `h3-prompt-writing`). Later community commits only renamed a folder or added a `compatibility:` front-matter line. Whether that account belongs to MiniMax staff is not verifiable from the repo. The one community-authored text block that is quoted is flagged in R31.

How to read each record. "Prompt layer" in the example field says what the fragment is: (a) a user prompt sent to the hosted API, (b) a Context-IR output that the vendor feeds to H3-Base, or (c) a MiniMax Hub skill template. Patterns read off the three vendor Context-IR examples are written as "vendor example shows…", not as stated rules. Evidence type uses the three allowed labels; where the source is a third-party integration (Hugging Face diffusers) or a community PR merged into the vendor repo, the label says so.

## 1. Release date, versions and variants; relationship to earlier Hailuo models

### Takeaway
MiniMax H3 launched on 2026-07-31 as an open-weight multimodal audio-video model. Its open release is two H3-Base checkpoints, FL2VA and Ref2VA. The hosted API exposes seven model names. No variant is called "omni"; "omni-reference" is the name of the Ref2VA input mode. The blog presents H3 as the generation after Hailuo 01 and Hailuo 02, and the API spec's info line calls the v2 API "Hailuo-03". No prose sentence says H3 *is* "Hailuo 03", and the technical report was still "soon" as of the sources read.

### Cited Findings
- Release date: the release-notes entry reads "Jul. 31, 2026 … MiniMax H3: A new-generation open general-purpose multimodal video model". The blog is dated 2026-07-31 and opens "Today, we're launching MiniMax H3, a general-purpose multimodal generation model." — [Release notes](https://platform.minimax.io/docs/release-notes/models); [Blog](https://www.minimax.io/blog/minimax-h3)
- Weights timing: on launch day the blog said "we plan to open up the model weights in the coming days". HF repo metadata shows createdAt 2026-07-28 and lastModified 2026-11-24, and the GitHub repo was created 2026-07-30. — [Blog](https://www.minimax.io/blog/minimax-h3); [HF API metadata](https://huggingface.co/api/models/MiniMaxAI/MiniMax-H3); [GitHub](https://github.com/MiniMax-AI/MiniMax-H3)
- System modules: H3-Context-IR is a hosted prompt and context preprocessor that is not open-sourced. H3-Base is the open 768p generator. H3-Regenerate-2K is in-context 2K regeneration, also not open-sourced: "We will release it once it is ready." — [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- Open checkpoints: "H3-Base-FL2VA | First-and-last-frame mode" (zero, one or two images, so T2V, first-frame, last-frame and first-plus-last) and "H3-Base-Ref2VA | Omni-reference mode". Both are "CFG-distilled Omni Transformer model weights". — [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- Hosted API model names: `MiniMax-H3` ("the variant for high-quality video creation", 480P/768P/2K, 4–15 s), `MiniMax-H3-Highspeed` ("balances generation quality and speed", no 2K), `MiniMax-H3-Lite` ("the lightweight variant", no 2K), `MiniMax-H3-Max` ("the fast generation variant", 5–15 s, no 2K), `MiniMax-H3-Max-Turbo` ("a faster, lower-cost version of MiniMax-H3-Max"), `MiniMax-H3-MG` ("MiniMax H3 hosted by MachGen, with output up to 2K"), and `MiniMax-H3-NC` ("MiniMax H3 Fast by Nunchux AI, for fast previews and rapid iteration"). 480P on `MiniMax-H3` "is served by RunningHub". — [v2 create API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create)
- Speed tiers: the hosted API has several faster tiers. `MiniMax-H3-Highspeed` balances quality and speed, `MiniMax-H3-Max` is "the fast generation variant", `MiniMax-H3-Max-Turbo` is faster again, and `MiniMax-H3-NC` is the only one whose description carries the word "Fast". On the open side there is no fast checkpoint; there are only the ComfyUI Turbo LoRAs ("FL2V 8-step or Ref2V 4-step LoRA"). — [v2 create API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [Local deploy H3](https://platform.minimax.io/docs/guides/local-deploy-h3)
- A sibling image model, MiniMax H3 Image, was released Nov. 10, 2026 and has its own H3-Image-Context-IR endpoint. It is out of scope here. — [Release notes](https://platform.minimax.io/docs/release-notes/models); [llms.txt index](https://platform.minimax.io/docs/llms.txt)
- Lineage, in the blog's words: "We previously developed two generations of models: Hailuo 01 built the system from the ground up, and Hailuo 02 focused on improving core components like architectural efficiency, data quality, and scale." Also "From Hailuo 01 and Hailuo 02 to H3, each generation has been an order of magnitude more complex to build than the last." Also "we set aside the Hailuo-02 architecture". — [Blog](https://www.minimax.io/blog/minimax-h3)
- "Hailuo-03" label: the OpenAPI `info.description` of the v2 endpoints reads "MiniMax video generation V2 (Hailuo-03) API". This is the only vendor text found that pairs "Hailuo-03" with H3, and it sits in spec metadata, not prose. — [v2 create API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create)
- H3 is served inside the Hailuo consumer app ("WebApp Global: hailuoai.video", path `/tools/minimax-h3`). — [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- Predecessors still documented, on the separate `/v1/video_generation` endpoint: T2V-01-Director / I2V-01-Director (Feb. 11, 2025, "enhanced camera control, offering superior adherence to camera movement directives"), MiniMax-Hailuo-02 (Jun. 18, 2025, "support for 1080p resolution and video generation of up to 10 seconds"), MiniMax-Hailuo-2.3 and 2.3-Fast (Oct. 28, 2025), S2V-01 (subject reference), and I2V-01-live. — [Release notes](https://platform.minimax.io/docs/release-notes/models); [v1 T2V](https://platform.minimax.io/docs/api-reference/video-generation-t2v); [v1 I2V](https://platform.minimax.io/docs/api-reference/video-generation-i2v); [v1 S2V](https://platform.minimax.io/docs/api-reference/video-generation-s2v)
- Technical report: "We'll be sharing the full H3 Technical Report soon." One search (2026-12-10) found no arXiv or vendor report. — [Blog](https://www.minimax.io/blog/minimax-h3)
- Third-party naming: a Kapwing guide's search-result title reads "MiniMax H3 (Hailuo 3.0)". The page was not opened, and this is not vendor wording. — [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)

### Inferences
- H3 is the vendor's next video generation after Hailuo 02, possibly with Hailuo 2.3 as an intermediate release. It is not an incremental Hailuo release: the architecture was replaced and the API moved to `/v2`. Treat "Hailuo 03 = H3" as plausible but unstated in prose.
- Because v1 and v2 are separate endpoints with separate parameter sets, v1 prompt features (camera bracket commands, `prompt_optimizer`) cannot be assumed to carry over to H3. See R04–R07.

### Gaps
- No technical report, so the training-caption format, the H3-Context-IR system prompt and any measured prompt-adherence data are unavailable.
- The relationship of the hosted variants (Highspeed, Lite, Max, Max-Turbo) to the open H3-Base weights is unstated, beyond MG and NC being third-party hosts.

## 2. Input limits that shape prompting

### Takeaway
One prompt per request of at most 7,000 characters, 3.5 times the 2,000 allowed on the v1 Hailuo endpoints. Output is 4–15 s at 24 fps with a 768 px short edge and 2K only through regeneration. References are capped at 9 images, 3 videos and 3 audio clips, 12 files in all. The vendor's sources disagree on the minimum duration.

### Cited Findings
- **R01 — Budget the request against H3's media and prompt limits**
  - Technique: Keep one non-empty English prompt of 7,000 characters or less. Use at most 9 reference images, 3 reference videos and 3 reference audio clips, 12 files in total; each video or audio clip runs 2–15 s, totalling 15 s or less. Never send audio as the only reference.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment (layer: user prompt to API): `content: [text, image_url(reference_image)×≤9, video_url(reference_video)×≤3, audio_url(reference_audio)×≤3]`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-create ; https://platform.minimax.io/docs/guides/video-generation ; https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3
  - Verbatim quote: "Length is counted by characters, with a maximum of 7000 characters per" / "Mixed input is capped at 12 files in total" / "Per-clip duration | [2, 15] s; total ≤ 15 s" / "audio references cannot be the only ones"
  - Model tag: H3-specific
  - Evidence type: vendor statement. The "audio cannot be the only reference" rule comes from the Hugging Face diffusers integration doc, which is third-party and linked from the vendor card. Other per-file limits are in the API doc: images ≤30 MB, 256–5760 px, aspect 0.4–2.5; videos MP4/MOV, H.264/H.265, ≤50 MB, 23.976–60 fps; audio WAV/MP3, ≤15 MB; request body ≤64 MB.
- **R02 — Write to the real frame grid, not the nominal seconds**
  - Technique: Plan action for an integer duration of 4–15 s that the model snaps to a 17n+5 frame lattice at 24 fps: 107–362 frames, so the shortest clip is about 4.46 s. Note that Max and Max-Turbo start at 5 s.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment (layer: user prompt to API): `"duration": 10` (and a description whose timeline ends at 10 s)
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration ; https://platform.minimax.io/docs/guides/local-deploy-h3 ; https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3 ; https://huggingface.co/MiniMaxAI/MiniMax-H3
  - Verbatim quote: "107–362 frames in increments of 17 (about 4–15 seconds)" / "num_frames is snapped up to the next 17 * n + 5 the video VAE can decode" / "Generation constraints 24 fps, 5 to 15 seconds."
  - Model tag: H3-specific
  - Evidence type: vendor statement (regeneration doc, local-deploy doc, card: "Output duration | 4–15 seconds"). Conflict: the diffusers integration doc says 5–15 s while the card and API say 4–15 s. The local-deploy doc's fine-tuning data table gives a "minimum 107 frames (about 4.46 seconds)". That explains what a 4 s request yields, but it is a training-data spec and does not settle diffusers' 5 s floor, so the conflict stands.
- **R03 — Pick canvas and aspect ratio by mode**
  - Technique: For text-to-video, set an explicit ratio; `adaptive` is refused. For first/last-frame mode the input image sets the ratio and `ratio` is ignored. Reference mode defaults to `adaptive`, which Lite and NC do not support. The native canvas has a 768 px short edge, dimensions in multiples of 32 and an area of at most 768×1344 (1344×768 for 16:9). A last frame is cover-cropped onto the first frame's canvas.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment (layer: user prompt to API): `"ratio": "16:9"` for t2va; omit or `adaptive` for i2va
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-create ; https://platform.minimax.io/docs/guides/local-deploy-h3 ; https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3
  - Verbatim quote: "required and cannot be adaptive" / "the aspect ratio is determined by the input image" / "above the H3-Base 768 × 1344 pixel-area limit" / "Combined with image it is the follower of the two and is cover-cropped onto the canvas."
  - Model tag: H3-specific
  - Evidence type: vendor statement (API and local-deploy docs). The cover-crop line is from the diffusers integration doc, which is third-party and vendor-linked. The predecessor v1 FL2V doc likewise says "the last frame will be cropped to match the first".

### Inferences
- With 7,000 characters available, the hosted API itself has room for the long structured prompts the vendor's Context-IR emits; the I2VA example prompt is several thousand characters. The v1 2,000-character habit does not apply.
- Because frames snap upward, a 4 s request yields about 4.46 s. A beat sheet timed to the nominal seconds will end early.

### Gaps
- No vendor statement on how many shots or spoken lines fit well in 15 s. The examples show 1–2 shots and 2 short lines in 5 s.
- The API docs give no token-level limit for the H3-Base text encoder; only the character cap is stated.

## 3. API features that affect prompt craft (prompt optimizer, camera commands, subject reference, first/last frame, audio/voice reference, negative prompt)

### Takeaway
H3's v2 API has no `prompt_optimizer` flag. It has a separate H3-Context-IR endpoint and, on Max and Max-Turbo only, `extra.prompt_expansion_mode`. Camera control is natural language plus one H3 guide sentence suggesting bracket instructions; the 15-command bracket syntax is documented only for v1 Hailuo-2.3, Hailuo-02 and Director models. First/last-frame and reference modes cannot be mixed in one request. Audio references give voice timbre. There is no negative-prompt field: the checkpoints are CFG-distilled.

### Cited Findings
- **R04 — Control expansion on Max variants with `prompt_expansion_mode`**
  - Technique: On `MiniMax-H3-Max` and `-Max-Turbo`, choose among `disabled`, `balanced` (the default) and `quality` to control how much the hosted service expands the prompt. Do not pass other values. Using `disabled` to keep a pre-written structured prompt intact is this researcher's inference; the doc only defines the three values (see Gaps).
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment (layer: user prompt to API): `"extra": {"prompt_expansion_mode": "disabled"}`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-create
  - Verbatim quote: "Prompt expansion mode. disabled disables prompt expansion; balanced uses balanced expansion and is the default; quality prioritizes expansion quality."
  - Model tag: H3-specific
  - Evidence type: vendor statement
- **R05 — (Predecessor) Turn off `prompt_optimizer` for precise control**
  - Technique: On v1 models, `prompt_optimizer` defaults to true and rewrites the prompt; set it to false when the exact wording matters. `fast_pretreatment` shortens optimisation on Hailuo-2.3 and 02. The H3 v2 schema has no such field; its counterparts are R04 and R38.
  - Topic category: parameters (duration, resolution, frames)
  - Example prompt fragment (layer: user prompt to v1 API): `"prompt_optimizer": false`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-t2v ; https://platform.minimax.io/docs/api-reference/video-generation-s2v
  - Verbatim quote: "Whether to automatically optimize the prompt. Defaults to true. Set to false for more precise control."
  - Model tag: predecessor (MiniMax-Hailuo-2.3, Hailuo-02, T2V/I2V-01-Director, S2V-01). Not present in H3 docs.
  - Evidence type: vendor statement
- **R06 — Put a bracketed camera instruction right after the description it governs**
  - Technique: The H3 guide suggests appending camera-motion instructions in brackets directly after key descriptions. The CN guide says the same with a generic `[运镜]` placeholder.
  - Topic category: camera
  - Example prompt fragment (layer: user prompt to API; illustrative, written by the researcher, since no vendor H3 example uses brackets): `A woman sits in a café and looks up at the window [pan], the camera settles on the street outside [static].`
  - Source URL: https://platform.minimax.io/docs/guides/video-generation (EN) ; https://platform.minimaxi.com/docs/guides/video-generation (CN)
  - Verbatim quote: "add camera motion instructions (e.g., [pan], [zoom], [static]) directly after key descriptions to guide the camera work" / "可在关键描述后添加 [运镜] 指令"
  - Model tag: H3-specific
  - Evidence type: vendor statement. Unresolved conflict: this single guide sentence is the only H3 mention of brackets. The v2 API reference defines no camera-command set. All three vendor Context-IR outputs, and the H3 examples in the guide and gallery, express camera in prose (R23). Whether H3 treats brackets specially, or simply reads them as text, is not documented.
- **R07 — (Predecessor) Use the 15 bracket camera commands, combined or sequenced**
  - Technique: v1 Hailuo-2.3, Hailuo-02 and Director models accept `[Truck left/right]`, `[Pan left/right]`, `[Push in]`, `[Pull out]`, `[Pedestal up/down]`, `[Tilt up/down]`, `[Zoom in/out]`, `[Shake]`, `[Tracking shot]` and `[Static shot]`. Combine up to 3 inside one bracket for simultaneous motion, or place them in order for sequential motion.
  - Topic category: camera
  - Example prompt fragment (layer: user prompt to v1 API): `A man picks up a book [Pedestal up], then reads [Static shot].`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-t2v ; https://platform.minimax.io/docs/api-reference/video-generation-fl2v
  - Verbatim quote: "Multiple commands inside one [] take effect simultaneously (e.g., [Pan left,Pedestal up]). Recommended max: 3." / "Free-form descriptions also work, but explicit commands yield more accurate results."
  - Model tag: predecessor (MiniMax-Hailuo-2.3, MiniMax-Hailuo-02, T2V-01-Director / I2V-01-Director). H3 docs do not confirm this command set (see R06).
  - Evidence type: vendor statement
- **R08 — Choose keyframe mode or reference mode; they cannot be mixed**
  - Technique: Use `first_frame`/`last_frame` when the composition must be exact, because keyframes bind geometry. Use `reference_image`, `reference_video` or `reference_audio` for identity, style, motion or voice, because references do not bind the frame. One request cannot carry both.
  - Topic category: image/first-frame
  - Example prompt fragment (layer: user prompt to API): `{"type":"image_url","image_url":{"url":"…"},"role":"first_frame"}` (keyframe) vs `"role":"reference_image"` (reference)
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-create ; https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3
  - Verbatim quote: "Image-to-video and reference-to-video are mutually exclusive" / "Unlike the keyframes above, references do not bind the generated geometry"
  - Model tag: H3-specific
  - Evidence type: vendor statement (API). The geometry line is from the diffusers integration doc, which is third-party and vendor-linked.
- **R09 — Write keyframe prompts as motion from, to, or between the given frames, and pin the frame in time**
  - Technique: I2VA develops forward from the first frame. FL2VA describes the continuous path between the two frames. L2VA (last frame only) infers a plausible opening that converges on the supplied frame. The vendor's Context-IR output begins by pinning the keyframe to a timestamp and a shot.
  - Topic category: image/first-frame
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh
  - Verbatim quote: "FL2VA: describe the continuous path between the first and last frames." / "L2VA: infer a plausible opening and converge to the supplied last frame." / "For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced."
  - Model tag: H3-specific
  - Evidence type: vendor statement (SKILL.md, which overlaps the docs/ guide) plus a vendor example. Doc inconsistency: the v2 API lists "Image-to-video, last frame: text + 1 image_url (role=last_frame)", but its role table says last_frame "must be paired with first_frame". The card and SKILL.md both support last-frame-only.
- **R10 — Transfer camera or motion from a reference video by naming it**
  - Technique: Supply a reference video and state in the prompt which of its properties to copy, such as camera move or choreography, and onto which subject.
  - Topic category: camera
  - Example prompt fragment (layer: user prompt to API): `Reference the Hitchcock camera movement from Video 1, have the character in Image 2 sing, with the vocals matching Audio 3.`
  - Source URL: https://www.minimax.io/blog/minimax-h3 ; https://platform.minimax.io/docs/guides/video-generation
  - Verbatim quote: "Reference the Hitchcock camera movement from Video 1, have the character in Image 2 sing, with the vocals matching Audio 3." / "Reference character, motion, camera, style, voice, or editing rhythm"
  - Model tag: H3-specific
  - Evidence type: vendor statement (blog example with published output; guide table)
- **R11 — Edit a source video by declaring it the edit source and listing what stays**
  - Technique: In Ref2VA, label the supplied clip as the source for editing. State what is preserved (framing, lighting, setting) and the single change, such as animating the face to speak new lines.
  - Topic category: other
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `<Video 1> is the source video for the editing task. … The edit animates <Subject 1>'s face to speak the user-provided dialogue.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh
  - Verbatim quote: "<Video 1> is the source video for the editing task." / "the original camera framing, warm golden hour lighting, grassy hill setting, and background white lambs are maintained while the central character is edited."
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example with published output, `seed: 0`)
- **R12 — Bind a voice to a character with a reference audio clip**
  - Technique: Attach a speech clip as `reference_audio`. In the user prompt give the line and say whose voice follows which audio. The Context-IR output names the clip as that subject's "voice timbre reference".
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: user prompt to API → Context-IR output): `Character speaks: Follow the wind, live free. Leave worries behind, enjoy the moment. Voice timbre follows reference audio 1.` → `<Audio 2> is the voice timbre reference for <Subject 1>'s voice`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/full-2k-ref2va-h3-context-ir.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh
  - Verbatim quote: "Voice timbre follows reference audio 1." / "<Audio 2> is the voice timbre reference for <Subject 1>'s voice, containing a spoken male voiceover."
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example with published output). Note the label shift from "audio 1" to <Audio 2>; see R40.
- **R13 — (Predecessor) Subject reference used a single face image**
  - Technique: S2V-01 took exactly one `character`-type face image plus a prompt. H3 replaces this with up to 9 `reference_image` items whose roles are stated in text (R39).
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: user prompt to v1 API): `A girl runs toward the camera and winks with a smile.` + `subject_reference: [{type: character, image: [<face>]}]`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-s2v
  - Verbatim quote: "Subject type, currently only character (face of a person)." / "Array containing the reference image (only one image supported)."
  - Model tag: predecessor (S2V-01). H3 docs do not use `subject_reference`.
  - Evidence type: vendor statement
- **R14 — Do not rely on a negative prompt; write exclusions into the prompt text**
  - Technique: H3-Base is guidance-distilled: there is no negative-prompt input and no guidance scale, and the v2 API has no such field. The vendor's Hub skills put a "Negative constraints" paragraph of "no …" clauses in the positive prompt.
  - Topic category: negatives & failure avoidance
  - Example prompt fragment (layer: Hub skill template): `Negative constraints: No third player, … no split screen, no hard cuts, no random camera shake, no floating body parts, … no unreadable UI, no random letters, … no watermark.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3 ; https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md
  - Verbatim quote: "The released checkpoints are CFG-distilled Omni Transformer model weights." / "The checkpoint is guidance-distilled, so there is no negative prompt and no unconditional branch." / "no split screen, no hard cuts, no random camera shake"
  - Model tag: H3-specific
  - Evidence type: vendor statement (card: CFG-distilled; Hub skill template). The explicit "no negative prompt" line is from the third-party diffusers integration code. Whether "no …" clauses work is not measured anywhere.
- **R15 — Keep native audio on and direct music and SFX inside the video prompt**
  - Technique: `generate_audio` defaults to true. The vendor's skills prefer H3's native soundtrack and write music or sound-design direction into the video prompt, so picture and sound are generated together. A separate track is made only if the native one fails. Use `generate_audio:false` for a silent clip.
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: user prompt to API / Hub skill): `… Sound: kitchen ambience plus the creature's soft electronic hums.` / `"generate_audio": false`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-create ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/brand-promo-video-generator/SKILL.md ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md ; https://platform.minimax.io/docs/guides/video-prompt
  - Verbatim quote: "true (default) outputs a video with audio; false outputs a silent video." / "prefer video-native audio from the selected video model instead of generating a separate music track" / "Use the later Apple-style tech BGM direction as the audio prompt so picture rhythm and sound are generated together."
  - Model tag: H3-specific
  - Evidence type: vendor statement (API; Hub skills)
- **R16 — Draft cheaply with a fixed seed, then promote the chosen take to 2K with identical inputs**
  - Technique: Iterate at 768P (or on NC, Highspeed or Lite) with a fixed seed, and record steps, LoRA and references so comparisons are like for like. Then run 2K regeneration on the chosen 768P take, resubmitting the *final* prompt actually sent to the model (the Context-IR output, not the user's original text) and the same references. The base video must keep its audio track.
  - Topic category: iteration workflow
  - Example prompt fragment (layer: user prompt to API): `/v2/video_regeneration {content:[{type:text,text:$EXPANDED_PROMPT}, …same references…, {type:video_url, role:base_video}], resolution:"2K"}`
  - Source URL: https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md ; https://platform.minimax.io/docs/guides/local-deploy-h3 ; https://platform.minimax.io/docs/api-reference/video-generation-v2-create
  - Verbatim quote: "The text must be the final prompt actually sent to the model, not the original prompt from before H3-Context-IR processing" / "768P (recommended for H3 first pass; cost-efficient)" / "Record the LoRA name, strength, steps, seed, and all references when comparing results." / "MiniMax H3 Fast by Nunchux AI, for fast previews and rapid iteration."
  - Model tag: H3-specific
  - Evidence type: vendor statement. The local-deploy doc adds a trade-off: the 8-step Turbo LoRA "is faster but can reduce motion and audio quality".

### Inferences
- The regeneration doc distinguishes "the final prompt actually sent to the model" from "the original prompt from before H3-Context-IR processing". The README also reproduces direct-API 2K quality by running Context-IR and then Base. Together these imply that the hosted `/v2/video_generation` endpoint runs Context-IR on a plain `MiniMax-H3` request. Neither source states this outright, and neither says whether it can be turned off outside the Max variants.
- Without a negative prompt and with Context-IR rewriting inputs, the controllable levers are positive wording, reference choice and order, and (on Max) disabling expansion.

### Gaps
- No H3 document lists a camera-command vocabulary, and none measures whether bracketed commands beat prose on H3.
- How to retrieve the expanded prompt a plain `/v2/video_generation` task actually used is not documented. The query response example shows only `content.url`.
- Whether `prompt_expansion_mode: disabled` on Max accepts and honours a pre-structured Context-IR-format prompt is unstated, so R04's suggested use is untested.

## 4. Example prompts in the card, README, scripts, demo galleries and vendor skills

### Takeaway
The vendor publishes three complete Context-IR outputs with seed-0 request scripts and rendered results, plus short user-side prompts in the API docs and gallery. Context-IR outputs use labelled sections (`integrated_multimodal_description` / `overall_soundscape` / `non_diegetic_music`, or six sections for Ref2VA), `[Shot N]` markers with absolute cut timecodes, `<d>[Language] …</d>` dialogue with `(S1)` speaker tags, and dense physical, sound and mouth-state description. User-side prompts are short and open with a format header and the role of each reference. The vendor's Hub skills add production practice: time-segmented directives, negatives in prose, verbatim on-screen copy, and splitting work beyond 15 s.

### Cited Findings
- **R17 — Structure a base-mode prompt as three labelled sections**
  - Technique: For T2VA and FL2VA, write `integrated_multimodal_description` (picture plus action by shot), then `overall_soundscape` (diegetic sound), then `non_diegetic_music`, in that order.
  - Topic category: structure/format
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `integrated_multimodal_description: [Shot 1] … \noverall_soundscape: A low, resonant hum … \nnon_diegetic_music: Cinematic space-opera orchestral score …`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md
  - Verbatim quote: "Use integrated_multimodal_description, overall_soundscape, and non_diegetic_music in the order shown in references/base-en.txt."
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples with published outputs; SKILL.md, which overlaps the docs/ guide)
- **R18 — Structure a reference-mode prompt as six labelled sections**
  - Technique: For Ref2VA, write `subject_definitions`, `summary` (starting with a bracketed task tag), `retention_analysis`, `detailed_description`, `overall_soundscape` and `non_diegetic_music`, in that order.
  - Topic category: structure/format
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `summary:\n[video editing + audio reference + audio reuse] The target video is an edited version of <Video 1>. …`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md
  - Verbatim quote: "Ref2VA rewrites use subject_definitions, summary, retention_analysis, detailed_description, overall_soundscape, and non_diegetic_music in that order."
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example; SKILL.md, which overlaps the docs/ guide)
- **R19 — Open a user prompt with a format header: duration, ratio, genre or format**
  - Technique: The vendor gallery's user-side prompts lead with length and frame (for example "15s, 9:16 vertical trailer …"), then the content. A Hub skill requires the opening sentence to carry duration, ratio and the fusion style.
  - Topic category: structure/format
  - Example prompt fragment (layer: user prompt to API): `15s, 16:9. Live-action footage of a small kitchen at dusk fused with hand-drawn glowing animation.`
  - Source URL: https://platform.minimax.io/docs/guides/video-prompt ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/handdrawn-live-video-generator/SKILL.md
  - Verbatim quote: "15s, 9:16 vertical trailer for an overseas live-action vampire-romance short drama." / "include duration, 16:9 landscape format, live-action space, and hand-drawn glowing animation fusion"
  - Model tag: H3-specific
  - Evidence type: vendor statement (gallery examples with outputs; Hub skill)
- **R20 — Mark shots and give each cut an absolute timecode**
  - Technique: In a single generation, separate shots with `[Shot N]` and state where each cut lands, using the camera change as the cut ("At 00:04.500, the camera cuts to a close-up …"). The blog lists native multi-shot modelling among the pretraining tasks.
  - Topic category: multi-shot & pacing
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `[Shot 2] At 00:04.500, the camera cuts to a close-up of the captain's face and shakes strongly.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh ; https://www.minimax.io/blog/minimax-h3
  - Verbatim quote: "[Shot 2] At 00:04.500, the camera cuts to a close-up of the captain's face and shakes strongly." / "Native multi-shot modeling"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example with output: a 10 s, 2-shot T2VA; blog)
- **R21 — Define each subject once with appearance and source, then refer back by that name across shots**
  - Technique: Give every recurring subject a label and a full appearance description tied to the reference it comes from (`<Subject 1> is … in <Video 1>`). In later shots point back to it ("the captain from Shot 1") instead of re-describing a new person.
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `<Subject 1> is the young man with short wavy blonde hair, wearing a bright pink suit jacket, … holding a small black lamb in his arms in <Video 1>.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh
  - Verbatim quote: "<Subject 1> is the young man with short wavy blonde hair, wearing a bright pink suit jacket" / "causing the captain from Shot 1 to stagger slightly forward"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples; pattern read from the examples, not a stated rule)
- **R22 — State per reference how much is kept: fully_preserved, partially_copy, reference**
  - Technique: In `retention_analysis`, classify every input: kept exactly (identity, framing), partly copied into the output (its music bed), or used only as a style or timbre reference, and say what that covers.
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `<Audio 2>: reference - the target audio references the male voice timbre from <Audio 2> …`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh
  - Verbatim quote: "<Audio 1>: partially_copy - the atmospheric background music from <Audio 1> is reused in the target video" / "<Subject 1> (appears in [Shot 1]): fully_preserved"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example; the full value set is not documented outside the example)
- **R23 — Describe camera in prose: style, shot size and move at the head of the shot, then any change over time**
  - Technique: Open each shot with framing and movement ("medium wide shot, pushing in slowly"). For a locked camera, say it holds for the whole duration and describe focus changes such as a rack focus as timed events.
  - Topic category: camera
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `[Shot 1] Cinematic, medium wide shot, pushing in slowly.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh
  - Verbatim quote: "[Shot 1] Cinematic, medium wide shot, pushing in slowly." / "The camera holds a perfectly static shot throughout the entire eight-second duration" / "the camera maintains its static position while the focus begins a deliberate, smooth shift deeper into the room"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples with outputs). The user input for that I2VA case was only "Pull focus to the people in the background and add more steam to the ramen bowl."
- **R24 — Declare rendering style and lighting up front**
  - Technique: State the medium and look before the action ("realistic photographic style", "live-action, cinematic shot with a shallow depth of field"), then name light sources and their effect on surfaces. A vendor Hub skill gives H3 a prefix weighted toward design language, packaging, motion clarity and text/UI rather than lens drama, which its Seedance prefix covers.
  - Topic category: style & lighting
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `The target video is in realistic photographic style. … The warm, golden hour lighting casts soft shadows across his face …`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md
  - Verbatim quote: "The target video is in realistic photographic style." / "This is a live-action, cinematic shot with a shallow depth of field." / "emphasize packaging keywords, design language, motion clarity, text/UI presence when relevant, and dual-channel audio intent"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples; Hub skill)
- **R25 — Write motion as physical cause and visible effect, and keep secondary motion running**
  - Technique: Name the force, the body's reaction and the follow-through. Keep ambient motion such as steam going explicitly "throughout" so it does not freeze.
  - Topic category: motion & physics
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `The sheer spatial force violently jolts the bridge, causing the captain from Shot 1 to stagger slightly forward, her shoulders tensing as she visibly braces herself …`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh
  - Verbatim quote: "The sheer spatial force violently jolts the bridge, causing the captain from Shot 1 to stagger slightly forward" / "while the thick, white steam from the blurred ramen bowl in the foreground never stops rising"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples; pattern, not a stated rule)
- **R26 — Mark dialogue with `<d>[Language] …</d>` and a speaker tag**
  - Technique: Put each spoken line inside `<d>` … `</d>`, prefixed with the language in brackets, and attribute it to a labelled speaker (`<Subject 1> (S1) speaks softly, …`). One line per `<d>` block. Eleven dialogue languages are "stable".
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `Looking thoughtfully forward, <Subject 1> (S1) speaks softly, <d>[English] Follow the wind, live free.</d>`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3
  - Verbatim quote: "Looking thoughtfully forward, <Subject 1> (S1) speaks softly, <d>[English] Follow the wind, live free.</d>" / "We add several special tokens, such as <d>, to the tokenizer configuration." / "Stable support for 11 languages"
  - Model tag: H3-specific
  - Evidence type: vendor statement (card; vendor example with output). The card's 11 languages are Arabic, Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian and Spanish. See Gaps for the `<d>` tokenizer mismatch.
- **R27 — State mouth behaviour explicitly: synced speech, silent talk, and the closing state when speech ends**
  - Technique: Say when a speaker's mouth stops and what the face settles into. For background people who should look conversational without audible lines, describe silent mouth movement.
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `Exactly as his voice stops, his lips meet in a relaxed, peaceful smile, and his jaw ceases speaking motion.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh
  - Verbatim quote: "Exactly as his voice stops, his lips meet in a relaxed, peaceful smile, and his jaw ceases speaking motion." / "their mouths moving in continuous, silent cadences of conversation"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor examples; pattern)
- **R28 — Write the diegetic soundscape as a timeline locked to picture events**
  - Technique: In `overall_soundscape`, give a baseline room tone, then the sounds that start, peak and cut on named visual events, including abrupt drops back to silence or room tone.
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `A massive, deafening, bass-heavy boom and sharp crackle erupts during the blinding flash … then cuts abruptly back to a hollow, echoing room tone`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh
  - Verbatim quote: "A massive, deafening, bass-heavy boom and sharp crackle erupts during the blinding flash" / "The intense roaring impact then cuts abruptly back to a hollow, echoing room tone"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example with output)
- **R29 — Specify score by genre, tempo, lead instrument and dynamic arc, with its sync point**
  - Technique: In `non_diegetic_music`, name the style, tempo, featured instrument and how the cue builds and ends, tied to the on-screen event. A reused music bed is named by its reference label.
  - Topic category: dialogue & audio
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `Cinematic space-opera orchestral score, slow tempo, featuring a solitary, mournful French horn melody … swelling to a massive orchestral peak before snapping immediately into silence right after the jump.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh
  - Verbatim quote: "Cinematic space-opera orchestral score, slow tempo, featuring a solitary, mournful French horn melody" / "swelling to a massive orchestral peak before snapping immediately into silence right after the jump"
  - Model tag: H3-specific
  - Evidence type: vendor statement (vendor example with output)
- **R30 — (Overlap with the docs/ guides) Follow SKILL.md's output rules: English sections, original-language speech and text, a per-shot checklist and matched timing**
  - Technique: Write all rewrite sections in English but keep dialogue, lyrics and visible text in their own language. Describe each shot by composition, subjects, environment, actions, camera and sound, plus when referenced content appears. Avoid plot summary, dangling labels and a timeline that does not match the duration.
  - Topic category: structure/format
  - Example prompt fragment (layer: rewrite rule for prompts fed to H3-Base; illustrative, written by the researcher): `<d>[Korean] (line left in Korean)</d>` inside otherwise English sections
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md
  - Verbatim quote: "Write rewrite sections in English; preserve dialogue, lyrics, and visible scene text in their original language." / "Describe each shot by composition, subjects, environment, actions, camera, sound, and the exact point where referenced content appears." / "Avoid plot summaries, unresolved reference labels, and timing that does not match the requested duration."
  - Model tag: H3-specific
  - Evidence type: vendor statement (skill added by the vendor-org repo in commit 35491cdb; restates the docs/ guides, so it is not independent evidence)
- **R31 — (Community tip merged into the vendor skill) Prefer concrete detail to adjectives, match total duration, and state how keyframes join the timeline**
  - Technique: Replace words like "cinematic" or "beautiful" with concrete visual and audio facts. Make the described timeline add up to the requested 4–15 s. With keyframes, say how the first or last frame connects to the action.
  - Topic category: structure/format
  - Example prompt fragment (layer: rewrite rule; illustrative, written by the researcher): `steam rising from the ramen bowl in thick, swirling clouds` instead of `beautiful cinematic food shot`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md ; https://github.com/MiniMax-AI/MiniMax-H3/commit/a107547f
  - Verbatim quote: "Prefer concrete visual and audio details over abstract words like" / "Always match the total duration of the description to the requested video length (4–15 seconds)." / "clearly state how the first and/or last frame connects to the timeline"
  - Model tag: generic video prompting
  - Evidence type: community anecdote. The "Tips for Better Results" block was added by an external contributor, commit a107547f of 2026-08-11 ("docs(h3-prompt-writing): add tips for better results"), and merged by the vendor. It is not a MiniMax-authored statement.
- **R32 — Write time-segmented directives; H3 can take them nearly verbatim**
  - Technique: Break the clip into labelled time ranges, each giving framing and camera, on-screen content, action and sound. The vendor skill says H3 follows instructions well enough that per-second directives need little rewriting.
  - Topic category: multi-shot & pacing
  - Example prompt fragment (layer: Hub skill template, translated from the Chinese original): `[0–2 s] — two-player main menu / Framing/camera: high-angle overhead wide shot, camera presses down slightly and pushes in slowly … Sound: menu ambience, light UI hover sounds …` then `[2–4 s] …` through `[10–15 s]`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md
  - Verbatim quote: "H3 is strong at instruction following, so the per-second directive can be sent almost verbatim." / "[0秒–2秒] — 双人主菜单"
  - Model tag: H3-specific
  - Evidence type: vendor statement (Hub skills). The adherence claim is the skill author's, not a measured result.
- **R33 — Past 15 s, split into 2–5 s shots, chain tail and head frames, and cut on breaths or beats**
  - Technique: Do not cram a longer piece into one call. Build a shot list mapped to one master audio track, carry each shot's last frame into the next as its first frame, and place cuts on pauses or beats rather than mid-vowel. Repeat the same aesthetic header in every segment.
  - Topic category: multi-shot & pacing
  - Example prompt fragment (layer: Hub skill workflow; researcher's paraphrase of the skill text): `30 s → 6 shots of 2–5 s; shot N+1 I2V head frame = shot N tail frame; same grain/LUT/light header in every segment`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/music-video-subtitle-generator/SKILL.md
  - Verbatim quote: "multi-shot storyboard breakdown + tail/head frame continuation + beat hard cuts + global master-audio alignment" / "Cut points must land on lyric pauses, breaths, snare, or drop."
  - Model tag: generic video prompting (the skill routes "for H3 or other video tools")
  - Evidence type: vendor statement (Hub skill)
- **R34 — Lock two-character identity with fixed screen sides, contrasting builds and explicit bans on swapping**
  - Technique: Give each player a fixed side of the frame, a body type and a reference image. Bind each name to a face. Forbid identity swaps, face merges, name swaps and converging body proportions.
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: Hub skill template, partly translated from Chinese): `PLAYER 1 always stays on the left, tall/slender/agile … PLAYER 2 always stays on the right, short/stocky/powerful … no character swapping, no username swapping, no merged bodies, no identical body proportions`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md
  - Verbatim quote: "禁止角色身份交换、脸部互相融合、昵称交换、两人体型趋同。" / "no character swapping, no username swapping, no merged bodies, no identical body proportions"
  - Model tag: H3-specific
  - Evidence type: vendor statement (Hub skill template)
- **R35 — Spell out every on-screen word verbatim with its time window, and show only one line at a time**
  - Technique: Put the exact copy into the video prompt with its entry timing, colour and layout; a storyboard reference alone is not enough. Allow one single-line caption at a time. If text renders badly, use fewer text beats. The blog lists text and brand rendering as an H3 strength, and the README says 2K regeneration recovers small text.
  - Topic category: other
  - Example prompt fragment (layer: Hub skill rule; illustrative, written by the researcher): `At 3.0–5.5 s, the single line "Light Meets Speed" fades in beside the lens, first half dark grey then second half in the accent colour …`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md ; https://www.minimax.io/blog/minimax-h3
  - Verbatim quote: "The video prompt must spell out every in-frame copy line verbatim, its time window, first-half / second-half entry timing, colors, and single-line behavior." / "If typography is error-prone, reduce copy frequency instead of putting text in every shot." / "excelling at instruction following, accurate text and brand rendering, and V2V motion transfer"
  - Model tag: H3-specific
  - Evidence type: vendor statement (Hub skill; blog)
- **R36 — Strip storyboard control labels and keep reference sheets from turning into grids**
  - Technique: Remove planning markers such as `[char:…]` and `[shot:…]`, panel numbers and arrows before generation. Tell the model that anchor sheets are identity references only, not a layout to reproduce, so the output has no split screens or storyboard boards.
  - Topic category: negatives & failure avoidance
  - Example prompt fragment (layer: Hub skill rule; researcher's paraphrase of the skill text): `One continuous full-frame ad film; no four panels, split screens, collage layouts, storyboard boards or grid layouts.`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md
  - Verbatim quote: "Strip all storyboard double-binding labels" / "never turn the three photos into three sequential video segments"
  - Model tag: H3-specific
  - Evidence type: vendor statement (Hub skills)
- **R37 — On drift, retry by quoting the anchor block, then shorten the shot**
  - Technique: If a clip drifts (wrong side, wrong exit, flipped light), first regenerate with the exact reference-anchor text quoted into the prompt. Next, cut the shot to 6 s or less and move the rest into a new shot. Only then switch model or loosen the request.
  - Topic category: iteration workflow
  - Example prompt fragment (layer: Hub skill workflow; researcher's paraphrase of the skill text): `[retry 1] H3 prefix + verbatim "Reference Anchors" block; [retry 2] shot ≤6 s, remainder → new adjacent row`
  - Source URL: https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/fallback-policy.md
  - Verbatim quote: "First retry: regenerate the same clip with the H3 prompt prefix strengthened by quoting the exact Reference Anchors block from the table." / "Second retry: shorten the shot to ≤6s and split the dropped seconds into a new adjacent row"
  - Model tag: H3-specific
  - Evidence type: vendor statement (Hub skill; no measured success rates)

### Inferences
- The gap between user-side prompts (one or two sentences, as in the API and gallery examples) and the Context-IR outputs (thousands of characters; token usage of 8,565–39,299 per IR task in the README's three cases) shows what the vendor expects H3-Base to receive. Someone driving H3-Base directly, or bypassing expansion on Max, should write at Context-IR density and format, not at user-prompt density.
- All three examples cover 5–10 s with one or two shots. Vendor material shows no long multi-shot single generation with dialogue. The skills' guidance to shorten failing shots to 6 s or less (R37) and split work past 15 s (R33) points the same way.
- The eight style skills (all except h3-prompt-writing) state "Requires the MiniMax Hub agent", so their tool calls do not transfer. Their prompt rules (R32–R37) are plain text and do.

### Gaps
- The Notion "MiniMax H3 Cookbook" linked from the Feature Highlights page was not read (Notion pages are JS-rendered). It may hold more vendor example prompts.
- The gallery shows inputs and outputs, but this researcher did not inspect the outputs, so adherence to each prompt element is unverified.
- No vendor A/B evidence was found for any record (prose vs bracket camera, sectioned vs free prompts, negatives in prose).

## 5. Default system prompts and prompt-rewriter code: what the model expects

### Takeaway
The open inference path adds no system prompt. The diffusers integration says the prompt reaches the Qwen3-VL conditioner verbatim, with no chat template, preceded only by machine-inserted labels (`<Picture i>: `, `<Audio j>: `, `<Video k>: `) and vision blocks, in reference order. The real "rewriter", H3-Context-IR, is closed. Its behaviour is visible only through its API and the three published outputs. It "may also supplement missing or underspecified semantic details".

### Cited Findings
- **R38 — Run the request through H3-Context-IR, or emulate it, before H3-Base**
  - Technique: Send the user's short intent (text plus media) to `/v2/h3_context_ir`. Take `content.prompt` as the generation prompt. Reuse that exact string for 2K regeneration. When self-hosting H3-Base, build an equivalent rewriter that follows the vendor guides; Context-IR may add details the user left out.
  - Topic category: iteration workflow
  - Example prompt fragment (layer: user prompt to Context-IR API): `Epic space-opera theatrical teaser: a female captain stands alone before a massive observation window as the last fleet gathers and jumps away in a blinding flash, the bridge shaking, leaving her behind.`
  - Source URL: https://huggingface.co/MiniMaxAI/MiniMax-H3 ; https://platform.minimax.io/docs/api-reference/video-generation-v2-h3-context-ir ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/full-2k-t2va-h3-context-ir.sh
  - Verbatim quote: "H3-Context-IR is critical to the quality of the final output, so we strongly recommend incorporating it into your generation pipeline" / "it may also supplement missing or underspecified semantic details where appropriate" / "This endpoint only returns an enhanced prompt; it does not create a video generation task."
  - Model tag: H3-specific
  - Evidence type: vendor statement (card; API; reproducible scripts with published outputs)
- **R39 — Bind each reference by its model-side label and give it one stated job; order inputs on purpose**
  - Technique: The model sees each input prefixed by a label numbered per modality in packed order, so input order is part of the prompt. In the text, name each label and the one property it controls (identity, style, motion, camera, voice). Prepare single-purpose reference cards (character, scene, typography) rather than mixed sheets.
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: user prompt to API): `The character performs street dance, following the motion in reference video 1; the character's appearance follows reference images 1 and 2.` / gallery: `Image 1: mood, setting, film grain. Image 2: character. Image 3: bag. Image 4: ending logo.`
  - Source URL: https://platform.minimax.io/docs/guides/video-generation ; https://platform.minimax.io/docs/guides/local-deploy-h3 ; https://platform.minimax.io/docs/guides/video-prompt ; https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/music-video-subtitle-generator/SKILL.md ; https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py
  - Verbatim quote: "then state which reference controls identity, style, motion, camera, or voice" / "Image 1: mood, setting, film grain. Image 2: character. Image 3: bag. Image 4: ending logo." / "Assign each reference image one narrow job" / "Every reference prepends a label, in packed order and numbered per modality"
  - Model tag: H3-specific
  - Evidence type: vendor statement (guide, local-deploy doc, gallery, Hub skill). The packed-order label mechanics come from the third-party diffusers integration code, and the diffusers docs add "The order is semantic". The local-deploy doc names the tags `<Picture 1>`, `<Video 1>`, `<Audio 1>` "in connection order".
- **R40 — Expect audio labels to shift when a reference video carries sound**
  - Technique: A reference video with a soundtrack is also presented as an audio input, labelled before the video. A user's own voice clip, called "reference audio 1" in plain text, therefore becomes `<Audio 2>` in the model-side prompt. When writing labelled prompts directly, number the audio after any sounded video, or strip the video's audio if it should not count.
  - Topic category: subject & reference binding
  - Example prompt fragment (layer: Context-IR output fed to H3-Base): `<Audio 1> is the synchronized audio track of <Video 1>, providing the background music. <Audio 2> is the voice timbre reference for <Subject 1>'s voice …`
  - Source URL: https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py ; https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh
  - Verbatim quote: "A video that carries sound is labelled" / "mirroring the order its rows are packed in" / "<Audio 1> is the synchronized audio track of <Video 1>, providing the background music."
  - Model tag: H3-specific
  - Evidence type: community anecdote. More precisely: third-party integration code (Hugging Face diffusers), corroborated by the vendor's own Context-IR example, where the user's single audio file appears as <Audio 2>.
- Supporting, not a separate record: the diffusers `t2va` encoder presents "the prompt verbatim, with no chat template and no special tokens", and the `fl2va` encoder prepends a `"<Picture i>: "` label and a vision block per keyframe. The H3-Encoder reads Qwen3-VL-32B's 50th-layer hidden state, per the card: "provides the hidden states from its 50th layer". — [diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py); [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- The blog describes the training-side "caption" as covering the relation between context and target: "we're not just describing the target video anymore, but the relationship between context and target video, and even relationships among elements within the context itself." Also: "Most source material requires around 100K tokens of inference, distilled down to an average of roughly 4K tokens." — [Blog](https://www.minimax.io/blog/minimax-h3)

### Inferences
- The training captions average about 4K tokens and the Context-IR outputs are long and sectioned, so H3-Base was most likely trained on dense, structured, relation-aware descriptions. That would explain why the vendor calls Context-IR "critical": short raw prompts are out of distribution for H3-Base. This is inference; the blog's 4K figure refers to captioning, not to Context-IR.
- The vendor's examples use labels such as `<Picture 1>`, `<Subject 1>`, `[Shot 1]` and `(S1)` consistently in every section. Keeping labels consistent is therefore part of the expected format, beyond stylistic advice.

### Gaps
- The Context-IR system prompt, its models and its sections are closed ("not included in this open-source release"), so its exact rewriting rules are unknown.
- `<d>` token: the card says special tokens such as `<d>` were added to the tokenizer configuration. The added-token lists checked (`tokenizer/tokenizer.json` `added_tokens` and `FL2VA/tokenizer/tokenizer_config.json` `added_tokens_decoder`) do not show `<d>`, and the diffusers encoder says the prompt is tokenized "with no … special tokens". Whether `<d>` is a real added token or plain text in the released files is unresolved; `FL2VA/processor` and `Ref2VA` tokenizer copies were not checked.
- Only the first part of `processor/chat_template.json` was read; it is the stock Qwen-VL style template. Per diffusers, H3 does not use a chat template for generation, but no vendor statement confirms this.
