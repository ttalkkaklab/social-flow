# MiniMax H3 official video-prompt writing guides (Hugging Face `docs/`)

Scope: the prompt-writing guides in `docs/` of `MiniMaxAI/MiniMax-H3` on Hugging Face, read in full on 2026-12-10 (repo sha `12253298adb81e36757eabebb81d2ba1c0cc70cc`, lastModified 2026-11-24). The model card, blog and example request scripts are used only to frame the guides. No technique below was tested by me; "vendor statement" means the guide states it, and "worked example only" means it appears in a vendor example without a stated rule.

Source shorthand used in the records:
- BASE = https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md
- REF = https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md
- CARD = https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md

## Background: model relationship, release, versions, and the full `docs/` listing

### Takeaway
`docs/` holds exactly three files, two of them prompt guides: `VIDEO_PROMPT_WRITING_GUIDE_base_en.md` (T2VA/I2VA/FL2VA/L2VA, for the H3-Base FL2VA checkpoint) and `VIDEO_PROMPT_WRITING_GUIDE_ref_en.md` (full-reference mode, for the Ref2VA checkpoint). There is no Chinese guide and no fast/omni guide. The `_base`/`_ref` suffix names the two checkpoints, not other models. Both guides specify the *rewritten* prompt that H3-Context-IR emits and that H3-Base consumes. They are not tips for casual prompts typed into the hosted app.

### Cited Findings
- Full `docs/` listing from the HF API: `docs/QA-about-License.md` (3,917 B), `docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md` (15,773 B) and `docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md` (23,553 B). Nothing else is in the directory — [HF API tree](https://huggingface.co/api/models/MiniMaxAI/MiniMax-H3/tree/main/docs)
- The model card's "Prompting Guidance" section links only these two guides plus a GitHub skills folder: "VIDEO\_PROMPT\_WRITING\_GUIDE\_base\_en.md", "VIDEO\_PROMPT\_WRITING\_GUIDE\_ref\_en.md" and "skills to improve prompt: https://github.com/MiniMax-AI/MiniMax-H3/tree/main/skills" — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- The GitHub skill `skills/h3-prompt-writing/references/base-en.txt` and `ref-en.txt` are byte-identical to the two HF guides (`diff` empty). I did not examine the GitHub skills further because another researcher covers them — [GitHub base-en.txt](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/references/base-en.txt); [GitHub ref-en.txt](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/references/ref-en.txt)
- The base guide's title is "Video Prompt Writing Guide (T2VA / I2VA / FL2VA / L2VA)". The ref guide's title is "Full-Reference Mode Rewrite Output Format Guide", and it says "This guide explains how rewrite outputs are organized and written in full-reference mode." — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- The guides describe the format of H3-Context-IR output. The card says Context-IR converts inputs into "the Context Intermediate Representation" and that "H3-Context-IR is critical to the quality of the final output, so we strongly recommend incorporating it into your generation pipeline or following the “Prompting Guidance” to build your own context-processing system." — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- Versions and modules named on the card: H3-Context-IR (hosted, not open-sourced), H3-Base (768p output), H3-Regenerate-2K (not open-sourced, API only). There are two checkpoints, "MiniMax-H3 Base FL2VA" (t2va, fl2va) and "MiniMax-H3 Base Ref2VA" (ref2va), plus the components H3-Encoder (Qwen3-VL-32B, 50th-layer hidden states), H3-VisualVAE, H3-AudioVAE and H3-Omni-Transformer, described as a "33B-parameter dense, single-stream Transformer" — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- Card specifications relevant to prompts: output 4–15 s, 24 FPS, 32 kHz stereo, a default short side of 768 px and 2K through Regenerate-2K. "Stable support for 11 languages" covers Arabic, Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian and Spanish. FL2VA takes 0, 1 or 2 images; Ref2VA takes ≤9 images, ≤3 videos and ≤3 audio clips (2–15 s each, total ≤15 s), with at most 12 files — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- `<d>` is a dedicated tokenizer token: "We add several special tokens, such as `<d>`, to the tokenizer configuration" — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- Relationship to Hailuo, from the vendor blog (dated 2026-07-31): "Hailuo 01 built the system from the ground up", "Hailuo 02 focused on improving core components like architectural efficiency, data quality, and scale", and "we set aside the Hailuo-02 architecture, despite the significant architectural advantages it once gave us". The blog does not use the names "Hailuo 3" or "Hailuo 3.0" — [MiniMax blog](https://minimax.io/blog/minimax-h3)
- The card links the consumer app at `hailuoai.video/tools/minimax-h3` and carries a "Hailuo AI" badge. Neither guide mentions Hailuo — [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)
- Third-party listings call the model "Hailuo 3" / "Hailuo 3.0". I saw only search-result titles and did not open these pages, so the naming is unverified: [Artlist help "MiniMax H3 (Hailuo 3)"](https://help.artlist.io/hc/en-us/articles/38170376973853-MiniMax-H3-Hailuo-3); [OpenRouter "hailuo-3"](https://openrouter.ai/minimax/hailuo-3/api); [Krea "hailuo-3"](https://www.krea.ai/models/hailuo-3)
- Dates: the vendor blog is dated 2026-07-31 ([MiniMax blog](https://minimax.io/blog/minimax-h3)). The HF repo `createdAt` is 2026-07-28 and its first commit ("Init MiniMaxAI/MiniMax-H3") is 2026-08-03; the last commit, "Revert accidental merge of PR #112", is 2026-11-24 ([HF API commits](https://huggingface.co/api/models/MiniMaxAI/MiniMax-H3/commits/main)). The blog said "we plan to open up the model weights in the coming days" ([MiniMax blog](https://minimax.io/blog/minimax-h3)).
- The vendor's example request scripts carry complete Context-IR prompts (T2VA starship, 10 s; first-frame ramen family, 8 s, sent to the `fl2va` task with one keyframe at `frame_index` 0; Ref2VA edit of a man in a pink suit, 5 s). I used them only to compare against the guides (see the final section) — [t2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [fl2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh); [ref2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh)

### Inferences
- H3 is MiniMax's successor to its Hailuo video line (01 → 02 → H3) on a new architecture. The vendor's own pages I read do not call it "Hailuo 03" or "Hailuo 3"; that label appears only in third-party listings.
- The repo was probably created privately on 07-28 before the 07-31 announcement, with weights pushed on 08-03. This is inferred from the timestamps.
- Because the guides define the IR that H3-Base was trained to read (fixed field names, special tokens, fixed markers), departures from them carry more risk on a self-hosted H3-Base than on the hosted app, where Context-IR rewrites the user's text first.

### Gaps
- I listed `docs/` only at the current revision and did not inspect each commit's file tree. A guide added and later deleted (for example a Chinese one) cannot be ruled out, though no commit title mentions one.
- The vendor pages I read do not say whether "Hailuo 3.0" is an official marketing name.
- The blog quotes came through a web-fetch summary, not a raw download, so they were not checked character by character as the HF file quotes were. The blog uses its own module names: H3-VAE, H3-Omni Transformer, H3-Contextual Omni Representation and In-context Regeneration. The card uses H3-Context-IR, H3-Base and H3-Regenerate-2K instead — [MiniMax blog](https://minimax.io/blog/minimax-h3)

## Q1. What prompt structure and format does each guide prescribe?

### Takeaway
The base guide prescribes an optional one-line image-alignment instruction, a blank line, and then three labelled fields: `integrated_multimodal_description`, `overall_soundscape` and `non_diegetic_music`. Inside the first field, `[Shot N]` blocks carry `At MM:SS.mmm` cut times, `(Sx)` speaker IDs and `<d>[Language] …</d>` dialogue. The ref guide replaces this with six sections: `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape` and `non_diegetic_music`. It adds the labels `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>` and the fixed retention markers.

### Cited Findings

**R01 — Choose the generation mode first; each mode fixes the opening instruction and the shape of the body.**
- Topic category: structure/format
- Example prompt fragment: `I2VA: T2VA body + first-frame instruction + a visual path that develops forward from the first frame`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «T2VA body + first-and-last-frame instruction + a continuous path from the first frame to the last frame» (FL2VA); «T2VA body + last-frame instruction + a path that converges from a plausible preceding state to the last frame» (L2VA)
- Model tag: H3-specific
- Evidence type: vendor statement

**R02 — Rewrite the raw request into the IR format before generation, either with the hosted H3-Context-IR or with your own rewriter that follows the guides, and add details that stay consistent with the user's intent.**
- Topic category: iteration workflow
- Example prompt fragment: `[Shot 1] Live-action, cinematic, a medium-wide shot frames a baker opening the shutters of a small street bakery before sunrise…` (Case 1 output; the guide does not show the user input it was expanded from)
- Source URL: [CARD](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md); [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «You may add scene, character, action, and sound details that remain consistent with the user's intent.» (BASE Case 1); «it may also supplement missing or underspecified semantic details where appropriate» (CARD)
- Model tag: H3-specific
- Evidence type: vendor statement

**R03 — Base modes: write exactly three labelled fields in this order: `integrated_multimodal_description`, `overall_soundscape`, `non_diegetic_music`.**
- Topic category: structure/format
- Example prompt fragment: `integrated_multimodal_description: [Shot 1] ...` / `overall_soundscape: ...` / `non_diegetic_music: ...`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «has no image-alignment instruction and begins directly with the three core fields»
- Model tag: H3-specific
- Evidence type: vendor statement

**R04 — For keyframe modes, make the first line the fixed alignment sentence, then leave one blank line. Time the last-frame anchor at the effective duration with exactly two decimals, and give the shot index of the final shot.**
- Topic category: image/first-frame
- Example prompt fragment: `For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.` (I2VA); `How the reference pictures align with the target video — <Picture 1> (from [Shot 1]) aligns with the 6.00-second mark of the target video.` (L2VA)
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «The instruction must be the first line of the final prompt, followed by one blank line before the core fields.»; «is the effective video duration formatted to exactly two decimal places»
- Model tag: H3-specific
- Evidence type: vendor statement

**R05 — Full-reference mode: write six sections in this fixed order: `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music`.**
- Topic category: structure/format
- Example prompt fragment: `subject_definitions:` / `<Subject 1> is the coffee-shop environment in <Picture 1>, …` / `summary:` / `[reference generation + audio reference] …`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «A complete rewrite output consists of six sections in the following order:»
- Model tag: H3-specific
- Evidence type: vendor statement

**R06 — Open the `summary` with a bracketed task-type prefix chosen by each asset's actual role. Join several types with ` + ` and never repeat one. Begin an edit with "The target video is an edited version of <Video 1>."**
- Topic category: structure/format
- Example prompt fragment: `[video continuation + keyframe completion] …`; `[video editing + audio reuse] The target video is an edited version of <Video 1>. …`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «When a task satisfies multiple relationships, combine the task types with ` + ` and do not repeat a type.»; «The mere presence of video or audio does not automatically create a corresponding task type.»
- Model tag: H3-specific
- Evidence type: vendor statement (the six types are `keyframe completion`, `reference generation`, `video editing`, `video continuation`, `audio reuse` and `audio reference`)

**R07 — Write every section in English. Only dialogue and lyrics inside `<d>`, and text visibly present in the scene, keep their original language.**
- Topic category: structure/format
- Example prompt fragment: `<d>[English] Hey! Watch your dog!</d>` inside otherwise English prose
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Write all six rewrite sections in English. Preserve the original language only for dialogue and lyrics inside `<d>` and for text visibly present in the scene.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R08 — Describe only what is visible or audible, shot by shot and in explicit detail: composition, subject appearance and position, environment and lighting, actions and state changes, camera, sound, and where references take effect. Do not write a plot summary.**
- Topic category: structure/format
- Example prompt fragment: `[Shot 1] A medium shot establishes <Subject 1>, the coffee shop with its exposed brick wall, orange tufted sofa, patterned pillows, neon sign, and wooden coffee table.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Every detail should correspond to something visible or audible» (BASE); «Avoid reducing the description to a plot summary or a list of reference relationships.» (REF)
- Model tag: generic video prompting (stated in the H3 guides)
- Evidence type: vendor statement

**R09 — Size the main description at roughly 350–500 English words for generation. Let a dialogue-dense scene grow to fit its whole spoken timeline, and spread detail across shots by information load. A single shot does not justify a short description.**
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment: (no fragment; the rule concerns length)
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «is normally 350-500 English words»; «A single shot does not automatically justify a shorter description»
- Model tag: H3-specific
- Evidence type: vendor statement (stated in the ref guide only; the base guide gives no length)

### Inferences
- Every structural element has a fixed token or fixed English phrase: field names, `[Shot N]`, `At MM:SS.mmm`, `(Sx)`, `<d>`, `<scenetrans>`, `<cutoff>`, the retention markers and the task-type prefixes. That points to an IR trained on a fixed grammar, so the guides read as a schema more than as style advice.
- The 350–500-word target applies to the ref mode. The base guide's own cases are much shorter (Case 1's description is about 90 words), so the base mode states no length target.

### Gaps
- Neither guide says what happens when a field is missing or the order changes. Nothing is reported as tested.

## Q2. What the guides say about camera, shots, pacing, motion, dialogue, voice, references, keyframes, style and what to avoid

### Takeaway
The guides give precise rules for camera wording (type + amplitude + speed, written as natural English), cut syntax and when to cut, the four keyframe modes, speaker IDs and voiceover lips, cross-cut audio tags, the routing of the three sound layers, and the full reference-label system. They say almost nothing about physics, lighting vocabulary, shot-size vocabulary, negative prompts or iteration. Those topics appear only in worked examples or not at all.

### Cited Findings

#### Style and lighting

**R10 — Open with an explicit style label and the initial composition. Take the style from the reference image in keyframe tasks and from the user's text in T2VA. The base guide places this right after `[Shot 1]`; the ref guide places one or two English sentences before `[Shot 1]`.**
- Topic category: style & lighting
- Example prompt fragment: `[Shot 1] Live-action, cinematic, a medium-wide shot frames...` (base); `The target video is in a cinematic, literary music-video style with soft lighting and a slightly desaturated color palette.` (ref)
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «state the overall style and initial composition»; «For keyframe tasks, derive the style from the reference image; for T2VA, select it from the user's text.» (BASE); «Established in one or two English sentences before» (REF table)
- Model tag: H3-specific
- Evidence type: vendor statement (listed styles: `Cinematic`, `live-action`, `2D-animated`, `3D CG`, `claymation`, `watercolor`, `vintage film`)

#### Shots, cuts and pacing

**R11 — Leave `[Shot 1]` without a timestamp. Open each later shot with `[Shot N] At MM:SS.mmm,`, with cut times strictly increasing and inside the video length, and use a plain cut verb. Use a dissolve, fade or wipe only when the user asks for one.**
- Topic category: multi-shot & pacing
- Example prompt fragment: `[Shot 2] At 00:03.500, the camera cuts to...`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Do not add a timestamp to the first shot.»; «begin each one with a strictly increasing cut time that falls within the video duration»; «When explicitly requested by the user, cross-dissolve, fade, or wipe may also be used.»
- Model tag: H3-specific
- Evidence type: vendor statement (permitted verbs: `the camera cuts to`, `the shot cuts to`, `the shot transitions to`, `the shot changes to`, `the shot switches to`)

**R12 — Cut only when the new shot adds information about the subject, space, state, viewpoint or time. For a mere change of distance or a slight change of angle, use a camera move instead.**
- Topic category: multi-shot & pacing
- Example prompt fragment: `The camera pushes in with small amplitude at slow speed toward the folded letter in her hands.` (in place of a cut to a closer shot)
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «A cut should introduce new information about the subject, space, state, viewpoint, or time. If only the distance or a slight angle needs to change, prefer camera motion.»
- Model tag: generic video prompting (stated in the H3 guide)
- Evidence type: vendor statement

**R13 — After a cut, re-identify a returning subject briefly by a visible trait and "from Shot N", keeping the same label or speaker ID and not redefining it.**
- Topic category: multi-shot & pacing
- Example prompt fragment: `[Shot 2] At 00:03.000, the shot cuts to a close-up of <Subject 4> (S2), the young man in the dark-grey hoodie from Shot 1, …`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Continue using the same label in later shots without redefining what the label represents.»; example «the young man in the dark-grey hoodie from Shot 1»
- Model tag: H3-specific
- Evidence type: vendor statement (label reuse) + worked example only (the "from Shot N" back-reference; also «causing the captain from Shot 1 to stagger slightly forward» in the vendor [t2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh))

#### Camera

**R14 — Express camera motion in the guide's vocabulary: a motion type, plus amplitude (`with small/large amplitude`) and speed (`at slow/fast speed`) only when they matter. Medium amplitude and normal speed go unstated. Keep the optical and physical pairs distinct: Zoom vs Push/Pull, Pan vs Truck, Tilt vs Pedestal.**
- Topic category: camera
- Example prompt fragment: `The camera pans right with large amplitude at fast speed, revealing the open doorway.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Add amplitude and speed only when they are meaningful; medium amplitude and normal speed are usually omitted.»; «The focal length changes while the camera body remains stationary» (Zoom)
- Model tag: H3-specific
- Evidence type: vendor statement (full list: Zoom In/Out, Push In/Pull Out, Pan Left/Right, Truck Left/Right, Tilt Up/Down, Pedestal Up/Down, Arc Shot, Tracking Shot, Static Shot, Shake Slightly/Strongly, POV, Roll Clockwise/Counterclockwise)

**R15 — Write the camera move as a natural English action inside the shot's prose, tied to what it reveals or follows, not as labels stacked at the end of a sentence. State a hold explicitly as a static shot.**
- Topic category: camera
- Example prompt fragment: `The camera holds a static shot as the runner exits the frame.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Camera motion should be written as a natural English action within the shot, rather than stacked as separate labels at the end of a sentence»
- Model tag: H3-specific
- Evidence type: vendor statement

**R16 — Name a shot size in the opening composition and in each cut target (medium-wide, medium, close-up).**
- Topic category: camera
- Example prompt fragment: `[Shot 2] At 00:05.000, the camera cuts to a close-up of steam rising from the sliced bread`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «a medium-wide shot frames a baker opening the shutters of a small street bakery before sunrise»
- Model tag: generic video prompting
- Evidence type: vendor statement (worked example only; neither guide lists shot-size vocabulary)

#### Keyframes: first, last and first-and-last frames

**R17 — I2VA: describe the first frame's style, subjects, composition and scene anchors before any action. Say explicitly that identity, clothing, colours, key objects and spatial layout are preserved, then develop forward in four steps: anchor → action onset → continuous development → result or reaction.**
- Topic category: image/first-frame
- Example prompt fragment: `[Shot 1] Live-action, cinematic, the young woman shown in <Picture 1> remains beside the rain-covered train window, preserving her appearance, clothing, seat position, and the carriage layout.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Character identity, clothing, colors, key objects, and spatial relationships should remain consistent.»; «first-frame anchor → action onset → continuous development → result or reaction»
- Model tag: H3-specific
- Evidence type: vendor statement

**R18 — FL2VA: write the path between the two frames (movement, pose changes, object handling, how the composition evolves, light or scene transitions), ordered first-frame state → observable intermediate changes → progressively narrowing differences → last-frame state. Prefer a single shot; use several only when explicitly asked.**
- Topic category: image/first-frame
- Example prompt fragment: `The camera pulls out with small amplitude at slow speed as she releases the bicycle handle, raises the umbrella above her shoulder, and presses the runner upward until the canopy opens.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «FL2VA generally favors a single shot so the model can interpolate continuously from the first frame to the last frame. Use multiple shots only when they are explicitly specified.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R19 — FL2VA: do not describe the two images as two static pictures; the body should carry the motion that connects them.**
- Topic category: negatives & failure avoidance
- Example prompt fragment: `a rain-soaked cyclist begins in the position and framing established by Picture 1` (refer to the frame rather than re-describe it)
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «The body should not repeat two static image descriptions; instead, it should supply the motion path that connects them.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R20 — L2VA: treat the single picture as the final frame of the last shot, not of Shot 1. Infer a plausible earlier state from the intent and that frame, then converge: plausible preceding state → explicit action and transition path → gradual convergence in the final shot → last-frame landing.**
- Topic category: image/first-frame
- Example prompt fragment: `a close shot begins with an intact drinking glass near the edge of a dark wooden table, while the same hand and sleeve visible in <Picture 1> approach from the right.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «it does not inherently belong to Shot 1»; «Infer a plausible earlier state from the user's intent and the last frame»
- Model tag: H3-specific
- Evidence type: vendor statement

**R21 — End a last-frame task with a landing clause that names which attributes of the target frame are matched: pose, spacing, hand position, camera angle, lighting, composition. The final shot must reach it at the end of the video.**
- Topic category: image/first-frame
- Example prompt fragment: `…settles into the pose, spacing, and composition established by Picture 2 at the end of the shot.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «The last frame must be reached by the final»; example «settle into the exact broken arrangement, hand position, camera angle, lighting, and final composition established by <Picture 1>»
- Model tag: H3-specific
- Evidence type: vendor statement (reach rule) + worked example (attribute list)

#### Motion and physics

**R22 — Write physical events as an explicit sequence of contact, motion and settling, including how momentum dies out, rather than naming the outcome.**
- Topic category: motion & physics
- Example prompt fragment: `The glass tips, falls, and hits the floor with a sharp impact; cracks spread through it as fragments slide outward. Toward the end, the moving pieces lose momentum and settle…`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Focus on how the subject moves, how poses change, how objects are manipulated, how the composition evolves, and how the scene or lighting transitions.» (FL2VA rule); example «The glass tips, falls, and hits the floor with a sharp impact; cracks spread through it as fragments slide outward.»
- Model tag: generic video prompting
- Evidence type: vendor statement (FL2VA rule) + worked example (L2VA Case 4); no general physics rule is stated

#### Dialogue, voice and sound

**R23 — Give every vocal source a stable speaker ID, `(S1)`, `(S2)` and so on, assigned once in order of first vocal event and reused across shots. Use `(S1,S2)` for speech in unison; give none to silent characters. In reference mode, write `<Subject N> (Sx)` for a referenced subject who speaks, marking `off-screen` when it applies.**
- Topic category: dialogue & audio
- Example prompt fragment: `The two children (S1,S2) shout together, <d>[English] Wait for us!</d>`; `<Subject 2> (S1) turns toward the woman and says, <d>[English] …</d>`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «A speaker keeps the same ID across shots; characters who never vocalize receive no speaker ID.» (BASE); «Assign `(Sx)` once according to the order of actual vocal events in the target video.» (REF)
- Model tag: H3-specific
- Evidence type: vendor statement

**R24 — When a speaker first appears, set a stable voice identity outside `<d>`: character type, age, gender, on-screen or not, pitch, timbre, speaking rate, accent, and the delivery or action.**
- Topic category: dialogue & audio
- Example prompt fragment: `The young woman with a quiet, breathy voice (S1) says: <d>[English] I get off at the next station.</d>`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «such as character type, age, gender, whether the person is on-screen, pitch, timbre, speaking rate, or accent»; «Place the speaker's identifying phrase, ID, action, and delivery outside `<d>`.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R25 — Put only a language tag and the exact spoken words inside `<d>…</d>`, with every word and punctuation mark verbatim and nothing translated.**
- Topic category: dialogue & audio
- Example prompt fragment: `<d>[English] First batch of the morning.</d>`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Inside `<d>`, include only the language tag and the actual user-provided spoken content. Preserve every original word and punctuation mark verbatim; do not translate or rewrite them.»
- Model tag: H3-specific (the card lists `<d>` as a special tokenizer token)
- Evidence type: vendor statement

**R26 — State lip state around speech. A voiceover uses the exact phrase `says in an off-screen voiceover`, followed right after `</d>` by a statement that the on-screen character's lips stay closed. The examples also close an on-screen speaker's mouth after the line.**
- Topic category: dialogue & audio
- Example prompt fragment: `The man (S1) says in an off-screen voiceover: <d>[English] I still remember that road.</d> while his lips remain completely closed.`; `He closes his mouth into an apologetic smile and strokes the dog's thick white fur.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Immediately after every voiceover `<d>` block, state that the corresponding on-screen character's lips remain closed» (BASE); example «She closes her lips and guards the cookie» (REF)
- Model tag: H3-specific
- Evidence type: vendor statement (voiceover rule) + worked example only (closing the mouth after an on-screen line; the vendor [ref2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh) also has «Exactly as his voice stops, his lips meet in a relaxed, peaceful smile, and his jaw ceases speaking motion.»)

**R27 — When a line crosses a cut, mark both sides with `<scenetrans>` and say the audio continues. When the video's end cuts speech off, mark it with `<cutoff>`.**
- Topic category: dialogue & audio
- Example prompt fragment: `…while the baker's final words carry over from the previous shot.` (Case 1 uses a continuity phrase; no guide example shows the tags themselves)
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «use `<scenetrans>` at the connecting points in both parts and explicitly state that the audio continues across the cut. Use `<cutoff>` when speech is truncated by the end of the video.»
- Model tag: H3-specific
- Evidence type: vendor statement (continuity phrases: `continues seamlessly across the cut`, `continues uninterrupted into the next shot`, `carries over from the previous shot`, `remains audible across the transition`)

**R28 — Route each sound layer to its own field. Dialogue, singing, shot-synchronised sounds and music the characters can hear go in the main description; ambience and effects go in `overall_soundscape`; audience-only score goes in `non_diegetic_music`. State a copied or referenced audio asset in the section that matches its layer.**
- Topic category: dialogue & audio
- Example prompt fragment: `overall_soundscape: The copied ambience layer from <Audio 1> continues throughout the target video.` / `non_diegetic_music: <Audio 2> is directly reused as the complete audience-only score.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Singing, instruments, radio, television, or phone music audible to the characters are diegetic events and should appear in the multimodal description.» (BASE); «ambience and sound effects belong in `overall_soundscape`, while audience-only score belongs in `non_diegetic_music`» (REF)
- Model tag: H3-specific
- Evidence type: vendor statement

**R29 — Write `overall_soundscape` as one paragraph of 1–4 English sentences covering ambience, action sounds and non-verbal human sounds, without repeating dialogue. Use `N/A` only when the user explicitly asks for total silence.**
- Topic category: dialogue & audio
- Example prompt fragment: `overall_soundscape: Steady rain taps against the café windows while low room ambience continues underneath. The entrance bell rings once, followed by wet footsteps and the soft scrape of a chair.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Use 1–4 English sentences in one continuous paragraph»; «Use `N/A` only when the user explicitly requests complete silence throughout the video.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R30 — Write `non_diegetic_music` as 1–3 sentences on instrumentation, tempo, rhythm and dynamics, with no mood words or emotional purpose. Use `N/A` when there is no score.**
- Topic category: dialogue & audio
- Example prompt fragment: `non_diegetic_music: Sparse piano notes at a slow tempo, joined by sustained low strings that gradually increase in volume before fading out.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Focus on instrumentation, speed, rhythm, and dynamic changes; do not use abstract mood words or explain the emotional function of the score.»
- Model tag: H3-specific
- Evidence type: vendor statement

#### On-screen text

**R31 — Put any visible sign, label, banner, subtitle or neon text in English double quotes, verbatim and untranslated.**
- Topic category: other
- Example prompt fragment: `A red neon sign reading "营业中" glows above the doorway.`
- Source URL: [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Verbatim quote: «Place any banner, sign, label, subtitle, or neon text that is actually visible on screen in English double quotation marks.»
- Model tag: H3-specific
- Evidence type: vendor statement

#### Subject, picture, video and audio references (full-reference mode)

**R32 — Bind references with four label types, `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>`. Each label keeps one meaning in every section, and the `summary` introduces no new label.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Subject 2> is the fluffy white Samoyed in <Picture 2>, <Picture 3>, and <Picture 4>, …`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Once a reference label is assigned to a piece of content, it keeps the same meaning across»; «Do not introduce new reference labels in this section.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R33 — Define each reusable content unit (person, animal, object, environment, costume, style, action, pose) as a `<Subject N>` on its own line, listing the features to follow. When one subject draws on several assets, say what each asset supplies.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Subject 1> is the woman whose appearance comes from <Picture 1> and whose walking motion comes from <Video 1>.`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «It represents a content unit that will actually be used in the target video, rather than the source file itself.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R34 — Give a picture its own `<Picture N>` line only when it is a concrete frame anchor (first frame, keyframe, last frame, edited keyframe or storyboard). For a storyboard image, say which shots it maps to and what it fixes. A picture used only for appearance is cited inside its `<Subject N>`.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Picture 3> is a storyboard reference for [Shot 1] and [Shot 2], defining their viewpoint, subject placement, and shot order.`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «If an image is used only to define a character, scene, costume, or style, do not create a standalone picture entry.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R35 — Reserve `<Video N>` for whole-video relationships: an edit source, a continuation start, or the camera, cut and rhythm structure. Content reused from a video is still a `<Subject N>`. A reference video's sound does not create an `<Audio N>` by itself, and video and audio numbering are independent.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Video 1> is the source video for the target video edit.` / `<Audio 2> is the synchronized audio track of <Video 1> and is reused in the target video.`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «An ordinary reference video does not create `<Audio N>` merely because the file contains sound.»; «`<Video N>` and `<Audio N>` are numbered independently.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R36 — Bind a voice-timbre reference to its speaker in the definition with the target video's global ID (`<Audio N> is the voice-timbre reference for <Subject N> (Sx)`), then cite the timbre at each line in the shots.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Subject 3> (S1) jerks her hand back and, using the clear youthful voice timbre referenced from <Audio 1>, exclaims with light annoyance, <d>[English] Hey! Watch your dog!</d>`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «<Audio 1> is the voice-timbre reference for <Subject 1> (S1).»; «The ID comes from the target video's global speaker order and is not independently assigned or renumbered in the audio definition.»
- Model tag: H3-specific
- Evidence type: vendor statement (definition) + worked example (repeating the timbre citation per line: «the same clear youthful voice referenced from <Audio 1>»)

**R37 — In `retention_analysis`, give each label one line with the shots it appears in and a fixed fidelity marker. Visible content uses `fully_preserved`, `partially_preserved`, `attribute_transfer` or `weak_reference`; audio uses `fully_copy`, `partially_copy`, `reference` or `weak_reference`. Omit `(Sx)`, and do not count newly added events as fidelity losses.**
- Topic category: subject & reference binding
- Example prompt fragment: `<Subject 1> (appears in [Shot 1], [Shot 3]): fully_preserved - ...`; `<Audio 2>: reference - the target speaker follows <Audio 2>'s voice timbre and measured delivery without copying the original signal.`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Do not treat newly added actions, backgrounds, or plot events in the target video as losses of reference fidelity.»; «Do not write `(Sx)` in `retention_analysis`.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R38 — Insert each label where it first clearly appears in a shot, with its referenced traits, its position in the frame and its current action. Anchor pictures with natural phrases ("the shot begins from / keyframe corresponds to / ends on <Picture N>"), and cite `<Video N>` and `<Audio N>` where their role is active.**
- Topic category: subject & reference binding
- Example prompt fragment: `the shot begins from <Picture 1>`; `the shot's keyframe corresponds to <Picture 2>`; `the shot ends on <Picture 3>`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «At the first clear appearance of an important `<Subject N>`, describe its referenced characteristics, position in the frame, and current action within what is actually visible in the shot.»
- Model tag: H3-specific
- Evidence type: vendor statement

**R39 — When words are only part of reused music or a reused soundtrack and no one on screen produces them, make `<Audio N>` the source and add no speaker ID.**
- Topic category: dialogue & audio
- Example prompt fragment: `When <Audio 1> reaches the phrase <d>[English] I'm lonely lonely lonely lonely lonely I'm lonely</d>, <Subject 1> performs the corresponding hand gesture without becoming a separate speaker source.`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «use `<Audio N>` as the audible source and do not invent an additional `(Sx)`»
- Model tag: H3-specific
- Evidence type: vendor statement

**R40 — When reference audio's words are reused or re-performed, transcribe them exactly in the original language, write `[unclear]` for unintelligible spans, keep only basic punctuation and end each sentence with `.`, `?` or `!`. When only the timbre, rhythm or delivery is referenced, leave the original words out.**
- Topic category: dialogue & audio
- Example prompt fragment: `<d>[English] Last summer, I went to my grandfather's house. He talked about you.</d>`
- Source URL: [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Verbatim quote: «Write `[unclear]` for unintelligible spans instead of guessing or paraphrasing them.»; «When only timbre, rhythm, emotion, or delivery is referenced, do not carry the original dialogue from the reference audio into the target video.»
- Model tag: H3-specific
- Evidence type: vendor statement

### Inferences
- In these guides "amplitude" and "speed" apply to camera motion only. Subject motion speed and size are handled by describing the action step by step (R18, R22), not by a parameter phrase.
- The lip rules (R26) are the guides' only lip-sync control besides `<d>` placement. Closing the mouth after a line appears in two of three ref-example lines and in a vendor IR script, so the vendor likely writes it as a habit to stop trailing mouth movement. The guides never say why.
- R12 (cut only for new information) and R18 (FL2VA prefers one shot) both push toward fewer cuts and continuous camera movement within a clip.

### Gaps
- Not covered by either guide: lighting or colour vocabulary beyond the style examples, lens and focus terms (the vendor fl2va IR script improvises a rack focus: «the focus begins a deliberate, smooth shift deeper into the room»), a shot-size vocabulary, a negative-prompt field or list of things to avoid in the image, physics realism, frame or fps control, and seed or retry workflow.
- No guide example shows `<scenetrans>` or `<cutoff>` in use, so whether the tag goes inside or outside `<d>` is unstated.
- Nothing in the guides says these techniques were tested or measured; no adherence data is given.

## Q3. Which worked example prompts do the guides give?

### Takeaway
The base guide gives four complete cases (T2VA, I2VA, FL2VA 8 s, L2VA 6 s); the ref guide gives one complete three-shot sitcom example plus many one-line fragments. All are short, English and fully formatted. The vendor's own Context-IR outputs in the request scripts are longer and do not follow every rule (see Q4).

### Cited Findings
- Case 1, T2VA, two shots: «[Shot 1] Live-action, cinematic, a medium-wide shot frames a baker opening the shutters of a small street bakery before sunrise. The camera pushes in with small amplitude at slow speed as the middle-aged baker with a calm, slightly raspy voice (S1) places a fresh loaf»…, with a cut «At 00:05.000» to a close-up of steam while «the baker's final words carry over from the previous shot». Its music field: «A soft acoustic-guitar pattern at a moderate tempo, joined by sparse upright-bass notes and a gentle fade at the end.» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Case 2, I2VA, one shot (train window): «The camera trucks right with small amplitude at slow speed as she lifts her gaze from the folded letter toward the passing city lights.» It ends on a physical detail: «She folds the letter along its existing crease.» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Case 3, FL2VA, a single 8-second shot (umbrella cyclist), with music `N/A`. The alignment line gives both pictures "(from Shot 1)", Picture 2 at «8.00-second mark» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Case 4, L2VA, a single 6-second shot (glass knocked off a table), landing «established by <Picture 1>». Its music cue is tied to an event: «A low electronic pulse at a slow tempo, ending immediately after the glass breaks.» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- The ref complete example has four subjects from pictures and videos, `<Audio 1>` as a voice-timbre reference, three shots with cuts at `00:03.000` and `00:05.000`, and two speakers (S1, S2). It ends with «A classic canned audience laugh begins immediately after the line and continues through the final frame.», and its soundscape is one sentence: «Soft indoor coffee-shop room tone continues throughout the scene.» — [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Vendor Context-IR outputs, which are not part of the guides: the T2VA 10-s starship, two shots, cut «At 00:04.500» with «the camera cuts to a close-up of the captain's face and shakes strongly» ([t2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh)); the first-frame 8-s ramen family, «The camera holds a perfectly static shot throughout the entire eight-second duration» ([fl2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)); the Ref2VA 5-s edit, «[video editing + audio reference + audio reuse] The target video is an edited version of <Video 1>.» ([ref2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh))

### Inferences
- Example sound fields tie sounds to visible events ("The entrance bell rings once", "ending immediately after the glass breaks"), which is a consistent pattern even where no rule asks for it.
- The examples put silent background speakers into the picture without `<d>`: the vendor ramen IR writes «their mouths moving in continuous, silent cadences of conversation». That suggests a way to show talk with no audible line, but neither guide states it.

### Gaps
- Neither guide includes a multi-speaker example that crosses a cut with `<scenetrans>`, a POV or roll example, or a non-English `<d>` example (only the on-screen text example uses Chinese).

## Q4. Where do the variants and languages disagree or add something?

### Takeaway
There is no second language: both guides exist only in English, and the GitHub copies are identical. The base and ref guides differ in field name, style placement and length guidance, and the base guide itself writes the picture tag two ways. The vendor's own IR prompts break several guide rules: stacked camera labels, mood words in the music field, and dialogue repeated in the soundscape.

### Cited Findings
- Main field name: `integrated_multimodal_description` in the base modes and `detailed_description` in full-reference mode. The style opening comes after `[Shot 1]` in T2VA and before `[Shot 1]` in full-reference mode, per the ref guide's comparison table: «Written after `[Shot 1]`» vs «Established in one or two English sentences before» — [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Only the ref guide gives a length (350–500 words), the dialogue transcription rules (`[unclear]`, punctuation normalisation) and the rule for stating copied audio per section — [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- The base guide writes the picture tag inconsistently. I2VA and L2VA use the bracketed form, «<Picture 1> (from [Shot N])», while the FL2VA template and Case 3 use the bare form, «Picture 1 (from Shot 1) aligns with the 0.00-second mark of the target video» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Punctuation before `<d>` is not fixed. The base guide uses «(S1) says: <d>» and «shout together, <d>»; the ref example uses «exclaims with light annoyance, <d>» — [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [REF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)
- Vendor IR output against R15: the T2VA script opens «[Shot 1] Cinematic, medium wide shot, pushing in slowly.», stacking style, size and move as labels, and its music field uses mood words («a solitary, mournful French horn melody») against R30 — [t2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh)
- Vendor IR output against R30: the ramen script's music ends with «enhances the cozy, nostalgic, and joyful atmosphere of the family gathering», which states an emotional function — [fl2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)
- Vendor IR output against R28/R29 and R36: the ref2va script's soundscape includes the dialogue («overlaid with the clear, calm male dialogue spoken by the main character»), and its audio definition omits the speaker ID («<Audio 2> is the voice timbre reference for <Subject 1>'s voice») — [ref2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh)
- Vendor IR output: the T2VA script separates fields with a single newline (`\noverall_soundscape:`), while the guide shows a blank line between fields — [t2va script](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh)
- Language variants: the only guides in `docs/` are `_base_en` and `_ref_en`; there is no `_zh` or any other language. The GitHub mirror holds the same two files byte for byte. The GitHub repo does have Chinese material (`README.zh-CN.md`, genre skills `SKILL.cn.md`), but these are not prompt-writing guides and were not read — [HF API tree](https://huggingface.co/api/models/MiniMaxAI/MiniMax-H3/tree/main/docs); [GitHub repo](https://github.com/MiniMax-AI/MiniMax-H3)
- One contradiction outside `docs/`, noted for the other researcher: the GitHub `h3-prompt-writing` SKILL.md tips say «Prefer concrete visual and audio details over abstract words like "cinematic" or "beautiful".», while the base guide lists `Cinematic` as a style label to open `[Shot 1]` — [GitHub SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [BASE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

### Inferences
- Since the hosted Context-IR emits prompts that break some guide rules and those prompts still serve as the official reproduction cases, the model probably tolerates these departures (label-style camera, mood words in music). This is not measured.
- The bracket and punctuation inconsistencies suggest the parser is not strict on those points. Keeping to one form (`<Picture N> (from [Shot N])`, `says: <d>`) is the safe choice when writing prompts by hand.

### Gaps
- No vendor statement says which of the two picture-tag forms H3-Base was trained on, or whether either matters.
- No tested comparison of guide-compliant against non-compliant prompts was found within this scope.
