# MiniMax H3 prompting techniques

Research date: 2026-12-10. Question: "What prompting techniques make good videos with MiniMax H3?"

MiniMax H3 performs best on prompts written in the intermediate representation (IR) format the vendor has published. That means English, and only what is seen and heard, shot by shot. Cut times are stamped as `[Shot N] At MM:SS.mmm,`. The camera is written as an action inside a sentence, with its type, amplitude and speed. Dialogue is wrapped in an `(S1)` speaker ID and `<d>[Language] …</d>`, with the voice description outside the tag. Sound is split into three layers (the body, `overall_soundscape` and `non_diegetic_music`), and each reference label such as `<Subject N>` gets one job. On the hosted API, H3-Context-IR or prompt expansion produces this format for you. With the open weights, a person writes it, or an LLM loaded with the official `h3-prompt-writing` skill expands it. **Few of the rules are backed by measurement.** The main ones are the cut clock (412 clips), 2–4 timed actions per segment (frozen frames 30% → 15%), avoiding same-gender speaker pairs, keeping subtitle lines out of the prompt, and spelling out on-screen text. Of the 162 techniques, 49 have at least one measurement or test behind them, and 5 were confirmed by actual renders in this repo. The Republic of Korea is an excluded territory under the open-weight license, and the license provides an application route (see [License](#license)).

## The catalog in numbers

The seven notes held 277 records. Merging records that describe the same technique left **162**. No technique was split to raise the count; a record is cited under two items only when it contains two techniques.

| Item | Count |
|---|---|
| Numbered techniques | **162** |
| H3-specific / predecessor model / generic video prompting | 143 / 10 / 9 |
| Techniques with a vendor statement in their evidence | 72 |
| Techniques with a host guide in their evidence | 39 |
| Techniques with a community report in their evidence | 64 |
| Techniques with a measurement or test in their evidence | 49 |
| Techniques whose only evidence is a rule in this repo | 10 |
| Techniques tested by render in this repo | 5 |
| Techniques with a rule in this repo that no render has verified | 31 |
| Distinct sources cited (137 URLs and 33 repo files) | 170 |

The evidence grades are the four that were asked for (vendor statement, host guide, community report, measurement/test) plus one more, "repo rule". Ten items have no source except this repo's code or documentation, and they are counted separately rather than inflated into one of the four grades. One technique can carry several grades, so the evidence rows add up to more than 162. Measurement/test includes tests of one or two clips, so read each item's sample size in parentheses alongside it. The source count is the number of distinct URLs and repo files linked in this study.

## What H3 is

**MiniMax H3 is an open-weight audio-video generation model announced on 2026-07-31.** The vendor blog and the API release notes both give July 31 ([MiniMax blog](https://www.minimax.io/blog/minimax-h3); [release notes](https://platform.minimax.io/docs/release-notes/models)). Runware and Vercel give July 30 ([Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Vercel AI Gateway](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md)). The HF repository's `createdAt` is 2026-07-28, its first commit is dated 2026-08-03 and its last 2026-11-24 ([HF API commits](https://huggingface.co/api/models/MiniMaxAI/MiniMax-H3/commits/main)). On launch day the blog said the weights would open "in the coming days", and the technical report is still "soon" ([MiniMax blog](https://www.minimax.io/blog/minimax-h3)). The model is a 33B dense transformer, and the prompt enters through a Qwen3-VL conditional encoder ([diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py)). It makes 4–15 s video at 24 fps, 768 px on the short side by default, together with 32 kHz stereo sound. Dialogue is stated to be stable in 11 languages, Korean among them ([HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)).

**Only two checkpoints are public.** H3-Base-FL2VA is the text, first-frame and last-frame mode, taking 0–2 images, and H3-Base-Ref2VA is the "omni-reference" mode. Both are CFG-distilled weights with no negative-prompt input. H3-Context-IR, which turns the prompt and inputs into IR, and H3-Regenerate-2K, the 2K regeneration, have not been released ([HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)). The hosted API uses seven names: `MiniMax-H3`, `MiniMax-H3-Highspeed`, `MiniMax-H3-Lite`, `MiniMax-H3-Max`, `MiniMax-H3-Max-Turbo`, `MiniMax-H3-MG` and `MiniMax-H3-NC`. `-Max` is "the fast generation variant", `-MG` is a 2K variant hosted by MachGen, and `-NC` is "MiniMax H3 Fast by Nunchux AI" ([v2 create API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create)). The prompt-expansion option `extra.prompt_expansion_mode` exists only on Max and Max-Turbo. The v1 `prompt_optimizer` and the bracketed camera commands belong to the Hailuo-2.3, Hailuo-02 and Director generation, so this study tags them as predecessor features.

**"Hailuo 3" and "하이루오 3.0" are aliases that the vendor's prose does not use.** The blog gives the lineage as Hailuo 01 → Hailuo 02 → H3 and says "we set aside the Hailuo-02 architecture", but never uses the name Hailuo 3 ([MiniMax blog](https://www.minimax.io/blog/minimax-h3)). The only link between the two names in vendor documents is the v2 OpenAPI `info.description`, "MiniMax video generation V2 (Hailuo-03) API", and that is spec metadata rather than prose ([v2 create API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create)). Hosts use the alias freely. fal's endpoint slug is `minimax/hailuo-03/...`, and Higgsfield writes "H3 is the short name for MiniMax Hailuo 3.0" ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)). Kapwing, Krea and the Korean prompt gallery carat.im ("미니맥스 H3(하이루오 3.0)") use the same alias, and the third-party site minimax3.com writes "海螺3 … 官方名字叫 MiniMax H3" ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [carat.im](https://carat.im/prompt-gallery/minimax-h3); [minimax3.com](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3)). The Krea page carries a July 15 date, earlier than the announcement, and says H3 makes no sound, so it is hard to trust ([Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026)).

**The two official guides specify the output format of H3-Context-IR.** They were not written to guide the prompts a user types. The ref guide's very title is "Full-Reference Mode Rewrite Output Format Guide" ([HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)). The model card says "H3-Context-IR is critical to the quality of the final output" and recommends putting this module into the pipeline, or building your own processing system that follows the guides ([HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md)). The `/v2/h3_context_ir` endpoint returns only the rewritten prompt and creates no video job ([Context-IR API](https://platform.minimax.io/docs/api-reference/video-generation-v2-h3-context-ir)). The open inference path feeds the prompt straight into Qwen3-VL, with no system prompt or chat template ([diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py)). The blog says most raw material takes about 100K tokens of reasoning, condensed into captions that average about 4K tokens ([MiniMax blog](https://www.minimax.io/blog/minimax-h3)). The notes inferred from this that a short raw prompt is unfamiliar input for H3-Base, but the vendor does not draw that connection itself. So the first decision is, locally, to write the IR yourself and, on a host, how to set the expansion mode.

## Technique catalog

Records that describe the same technique are merged into one item, with all their sources attached. Each item gives the technique, an example taken from the notes, the model tag, the evidence grade and the sources. The parentheses after the evidence hold sample sizes or test conditions. "Tested in this repo" means an actual render was made in this repository; "rule only, not rendered" means only a code or documentation rule exists here. Where an example is in Chinese or Japanese, the original stays and an English gloss follows in parentheses.

### 1. Structure and format (13 items)

**1.** Pick the mode first. Whether the job is T2VA, I2VA, FL2VA, L2VA or reference (Ref2VA) sets the shape of the first line and of the body.
- Example: `I2VA: T2VA body + first-frame instruction + a visual path that develops forward from the first frame`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)

**2.** The base modes (T2VA, I2VA, FL2VA, L2VA) write three fields in this order: `integrated_multimodal_description`, `overall_soundscape` and `non_diegetic_music`.
- Example: `integrated_multimodal_description: [Shot 1] …` / `overall_soundscape: …` / `non_diegetic_music: …`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [arca.live 179010691](https://arca.live/b/aireal/179010691)

**3.** Keyframe modes open with a fixed alignment sentence followed by a blank line. The last-frame anchor gives the real duration to two decimal places and carries the number of the last shot.
- Example: `For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.`
- Tag: H3-specific · Evidence: vendor statement, community report, measurement/test (npaka, 1 clip)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt)

**4.** Reference mode writes six sections in a fixed order: `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape` and `non_diegetic_music`.
- Example: `subject_definitions:` / `<Subject 1> is Mina, the woman in <Picture 1>, with shoulder-length black hair, a blue knitted cardigan and a white shirt.`
- Tag: H3-specific · Evidence: vendor statement, measurement/test · tested in this repo (FastH3, 1 scene, 4 takes. The six-section form passed every axis on both seeds and the planner's form missed the dialogue axis on one seed. The two prompts differed in more than layout, so they cannot be ranked)
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:3-30, 43-46, 58-80, 84-113](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md); [skills/generate-cut-videos/references/prompt-h3.md:57-63](../../../skills/generate-cut-videos/references/prompt-h3.md); [CLAUDE.md:805-810](../../../CLAUDE.md); [MiniMax H3 ref-en.txt](https://github.com/MiniMax-AI/MiniMax-H3/blob/199b7d0e1fd95e7b3eafa8c15eca692534142427/skills/h3-prompt-writing/references/ref-en.txt)

**5.** `summary` opens with a bracketed task type that matches what the assets actually do. Several types are joined with ` + ` and none is repeated. An editing task starts with `The target video is an edited version of <Video 1>.`
- Example: `[video editing + audio reuse] The target video is an edited version of <Video 1>.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide)

**6.** On the hosted API the six sections are not required grammar. A simple job can be written as prose, as long as it still says who says what, when and how.
- Example: `One crew member says, "Signal's coming from deeper inside."`
- Tag: H3-specific · Evidence: community report
- Sources: [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [cocktailpeanut on X, 2026-08-06](https://x.com/cocktailpeanut/status/2085498501384024495); [ailker on X (fal), 2026-08-28](https://x.com/ailker/status/2093165511920046289)

**7.** A short prose prompt fills in subject, action, camera (shot), and mood and sound, going from broad to specific. Avoid keyword lists.
- Example: `A dragon flying over New York City, sweeping drone shot tracking from behind`
- Tag: generic · Evidence: host guide, community report
- Sources: [WaveSpeed, Aug 6, 2026](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/); [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026); [minimax3.com what-is-minimax-h3-hailuo-3](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [sspai.com 113121](https://sspai.com/post/113121)

**8.** The host-guide section order References → Retention → Scene → Timeline → Camera → Audio → Constraints writes the prompt as a specification of change over time. Simple shots leave some sections out.
- Example: `References → Retention → Scene → Timeline → Camera → Audio → Constraints`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing, Aug 31, 2026](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)

**9.** Write only what is seen and heard, shot by shot and in detail, and leave out plot summary. For a video built from several segments, each segment's prompt covers only that segment's seconds. Putting the whole film's plot in brought props and costumes in from other segments.
- Example: `[Shot 1] A medium shot establishes <Subject 1>, the coffee shop with its exposed brick wall, orange tufted sofa, …`
- Tag: generic · Evidence: vendor statement, measurement/test (Klimentios field study, take IDs recorded)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [Klimentios field notes, linked from HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)

**10.** In reference mode the body (`detailed_description`) runs to about 350–500 English words for a generation task. In a dialogue-heavy scene, holding the full speech timeline comes before the word count.
- Example: `detailed_description: [Shot 1] …` (about 400 English words; in a dialogue-heavy scene, every spoken line first) (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: vendor statement, community report
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [GitHub #61, 2026-08-21](https://github.com/MiniMax-AI/MiniMax-H3/issues/61); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [minimax3.com what-is-minimax-h3-hailuo-3](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html)

**11.** Write every section in English. Only dialogue and lyrics inside `<d>` and text actually visible on screen stay in the original language.
- Example: `The shop sign reads "营业中".` / `(S1) says <d>[Chinese] …</d>`
- Tag: H3-specific · Evidence: vendor statement, community report · rule only, not rendered
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [studiodive.info 8668](https://studiodive.info/archives/8668); [notenki-lab.com 025_minimax-h3-voice-prompts](https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/); [note taka_friday549](https://note.com/taka_friday549/n/n7585ac978023); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3); [CLAUDE.md:814-817](../../../CLAUDE.md); [server/src/h3-scene.ts:451, 677-679](../../../server/src/h3-scene.ts)

**12.** A short user-side prompt puts length, ratio and format first.
- Example: `15s, 16:9. Live-action footage of a small kitchen at dusk fused with hand-drawn glowing animation.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-prompt](https://platform.minimax.io/docs/guides/video-prompt); [MiniMax skill handdrawn-live-video-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/handdrawn-live-video-generator/SKILL.md)

**13.** Use the label dialect documented for the surface you are on (local FastH3, hosted API or gateway). Locally that is `<Picture N>` and `<Audio N>`; on the host it is the `reference image 1` form.
- Example: `… <d>[Korean] …</d> Hard cut to the next camera setup.` / `Mina (reference image 1, reference audio 1): "…" Cut to the next view.`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [skills/generate-cut-videos/references/prompt-h3.md:47-55](../../../skills/generate-cut-videos/references/prompt-h3.md); [server/src/scene-prompt.ts:97-98](../../../server/src/scene-prompt.ts); [docs/video-models.md:1109-1114, 1620-1630](../../../docs/video-models.md); [docs/research/2026-11-25-reference-limits/index.html:262-273](../../../docs/research/2026-11-25-reference-limits/index.html); [docs/research/2026-11-24-video-model-prompting/README.md:73](../../../docs/research/2026-11-24-video-model-prompting/README.md)

### 2. Subjects and reference binding (20 items)

**14.** Bind references with four label kinds: `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>`. A label means one thing in every section, and `summary` introduces no new labels.
- Example: `<Subject 2> is the fluffy white Samoyed in <Picture 2>, <Picture 3>, and <Picture 4>, …`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**15.** Define each person, animal, object, environment, costume, style or motion as one `<Subject N>` line and write out all the appearance to follow. When several assets are involved, say which asset supplies what.
- Example: `<Subject 1> is the woman whose appearance comes from <Picture 1> and whose walking motion comes from <Video 1>.`
- Tag: H3-specific · Evidence: vendor statement, measurement/test (npaka 1 clip, ASCII several clips)
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [carat.im minimax-h3](https://carat.im/prompt-gallery/minimax-h3); [kitpa.org 1795](https://kitpa.org/news/1795); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide)

**16.** Define a `<Picture N>` separately only when it is a concrete frame anchor such as a first frame, keyframe, last frame or storyboard. A picture that only supplies appearance is cited inside a `<Subject N>`.
- Example: `<Picture 3> is a storyboard reference for [Shot 1] and [Shot 2], defining their viewpoint, subject placement, and shot …`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**17.** Keep a character sheet as its own `<Picture N>`, separate from the subject, and point to the view the shot needs. This differs from the official guide's rule in item 16.
- Example: `full front view of <Picture 2>.`
- Tag: H3-specific · Evidence: host guide
- Sources: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)

**18.** Use `<Video N>` only for a relation to the video as a whole: the source of an edit, the start of a continuation, or camera and cut structure. Content taken from a video is defined as a `<Subject N>`.
- Example: `<Video 1> is the source video for the target video edit.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**19.** Place a label where its subject first becomes clearly visible in the shot, together with its features, screen position and current action. Attach picture anchors as natural phrases.
- Example: `the shot begins from <Picture 1>` / `the shot's keyframe corresponds to <Picture 2>` / `the shot ends on <Picture 3>`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**20.** A subject that returns after a cut is reintroduced briefly with its visible features and "from Shot N", under the same label and speaker ID.
- Example: `[Shot 2] At 00:03.000, the shot cuts to a close-up of <Subject 4> (S2), the young man in the dark-grey hoodie from Shot 1, …`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**21.** Give every uploaded reference a numbered job. Say what it supplies, what must not be taken from it, and which shots use it.
- Example: `use Video 1 for the camera movement, Image 2 for the character, and Audio 3 for the voice.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report
- Sources: [fal, Jul 31, 2026](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [sspai.com 113121](https://sspai.com/post/113121); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html)

**22.** Input order is part of the prompt. The model receives each input with a numbered label per modality, so the numbers and roles have to follow that order.
- Example: `Image 1: mood, setting, film grain. Image 2: character. Image 3: bag. Image 4: ending logo.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-generation](https://platform.minimax.io/docs/guides/video-generation); [MiniMax docs local-deploy-h3](https://platform.minimax.io/docs/guides/local-deploy-h3); [MiniMax docs video-prompt](https://platform.minimax.io/docs/guides/video-prompt); [MiniMax skill music-video-subtitle-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/music-video-subtitle-generator/SKILL.md); [diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py)

**23.** A reference video with sound also enters as an audio input and is numbered ahead of the separate audio files. The user's "audio 1" can become `<Audio 2>`, so check the numbers again.
- Example: `<Audio 1> is the synchronized audio track of <Video 1>, providing the background music. <Audio 2> is the voice timbre reference for <Subject 1>'s voice …`
- Tag: H3-specific · Evidence: community report
- Sources: [diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh)

**24.** Narrow what a reference contributes with "only", and when references conflict, say which one to follow.
- Example: `Use the lighting from Image 1. Ignore lighting cues from Image 2.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)

**25.** Write the identity or product traits to keep as a concrete list (hair, accessories, costume, logo, colour) and add a lock sentence saying they must not change.
- Example: `Keep the boot shape, graphics, wordmark, and colors identical in every shot.`
- Tag: H3-specific · Evidence: host guide, community report
- Sources: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [sspai.com 113121](https://sspai.com/post/113121)

**26.** Restate the traits that show identity, costume and age, and the lighting and time of day, in every shot description.
- Example: `Live-action, bright morning 10:00 AM sunlight filtering through high glass windows...`
- Tag: H3-specific · Evidence: community report
- Sources: [malcolmrey's guide, Rules 17, 22, 23](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)

**27.** Give few references, and clear ones: for a face, a frontal, evenly lit photo with nothing covering it; for a voice, a clip without noise.
- Example: `保持其面部特征和服装不变` (keep her facial features and outfit unchanged)
- Tag: H3-specific · Evidence: host guide, community report
- Sources: [Higgsfield, Aug 16, 2026](https://higgsfield.ai/blog/minimax-h3-higgsfield); [minimax3.com what-is-minimax-h3-hailuo-3](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3); [sspai.com 113121](https://sspai.com/post/113121); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html)

**28.** When swapping a person in, give a full-body character reference rather than a cropped face photo.
- Example: `<Subject 1> is the woman whose appearance comes from <Picture 1>. Her identity, facial features, hairstyle and clothing identity remain consistent...`
- Tag: H3-specific · Evidence: measurement/test (small-sample field study)
- Sources: [Klimentios field notes / HF #125, 2026-11-08](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/125); [HF #60, CoolaidFun, 2026-08-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/60)

**29.** Pin each of two characters to one side of the frame and describe their positions by the viewer's left and right, depth, posture and landmarks. Forbid swapping sides.
- Example: `PLAYER 1 always stays on the left, tall/slender/agile …`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [MiniMax skill co-op-game-intro-generator/h3-video-prompt-template.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md); [CLAUDE.md:1255-1257](../../../CLAUDE.md); [skills/storyboard/references/scene-video-inputs.md:7](../../../skills/storyboard/references/scene-video-inputs.md); [skills/generate-cut-videos/SKILL.md:80](../../../skills/generate-cut-videos/SKILL.md); [server/src/h3-scene.ts:173-175, 480, 492-496, 589](../../../server/src/h3-scene.ts); [skills/storyboard/references/action-direction.md:78-85](../../../skills/storyboard/references/action-direction.md)

**30.** When a reference video carries over motion, acting timing, camera movement or edit rhythm, say in a sentence what is being carried over.
- Example: `Reference the Hitchcock camera movement from Video 1, have the character in Image 2 sing, with the vocals matching Audio 3.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report · rule only, not rendered
- Sources: [MiniMax blog](https://www.minimax.io/blog/minimax-h3); [MiniMax docs video-generation](https://platform.minimax.io/docs/guides/video-generation); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [sspai.com 113121](https://sspai.com/post/113121); [server/src/h3-scene.ts:177-178, 587-588](../../../server/src/h3-scene.ts); [docs/research/2026-11-24-video-model-prompting/README.md:73](../../../docs/research/2026-11-24-video-model-prompting/README.md); [skills/storyboard/references/action-direction.md:61](../../../skills/storyboard/references/action-direction.md)

**31.** In edit mode, name only the elements to change and say the rest stays as it is. List several changes separated by semicolons.
- Example: `Replace the newspaper with a green hardcover book; replace the chair with a red sofa.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report (authors report "一般两轮能修到位", usually fixed in two rounds)
- Sources: [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html)

**32.** In `retention_analysis`, write one line per label with the shots it appears in and a fidelity mark. Picture marks are `fully_preserved`, `partially_preserved`, `attribute_transfer` and `weak_reference`; sound marks are `fully_copy`, `partially_copy`, `reference` and `weak_reference`.
- Example: `<Subject 1> (appears in [Shot 1], [Shot 3]): fully_preserved - ...`
- Tag: H3-specific · Evidence: vendor statement, community report
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide)

**33.** Count pictures against a single limit of nine. Put the speakers' pictures first and fill the remaining slots with the guide frames you need.
- Example: `{mina.face} … {jun.face} … Opening composition {opening.image}.` / `Shot 3 follows these visual states in order: {s3-guide-1.image} (reaction), {s3-guide-2.image}.`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [docs/research/2026-11-25-reference-limits/index.html:144-155, 216-256](../../../docs/research/2026-11-25-reference-limits/index.html); [skills/generate-cut-videos/references/prompt-h3.md:30-35](../../../skills/generate-cut-videos/references/prompt-h3.md); [CLAUDE.md:769-772](../../../CLAUDE.md); [docs/loops/040-speaker-scene-references/loop.md:3](../../../docs/loops/040-speaker-scene-references/loop.md); [docs/video-models.md:342, 1616, 1632](../../../docs/video-models.md); [server/src/h3-scene.ts:394-426, 445-446](../../../server/src/h3-scene.ts); [skills/storyboard/references/scene-video-inputs.md:29](../../../skills/storyboard/references/scene-video-inputs.md)

### 3. Camera (16 items)

**34.** Write a camera move by its type, and add amplitude (`with small/large amplitude`) and speed (`at slow/fast speed`) only when needed. Tell Zoom from Push/Pull, Pan from Truck and Tilt from Pedestal, and write an intermediate framing so the subject does not suddenly shrink.
- Example: `The camera pushes in with small amplitude at slow speed toward the folded letter in her hands.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report · rule only, not rendered
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [itsphotogptai X article, 2026-08-04](https://x.com/itsphotogptai/status/2084603317368578366); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt); [server/src/video-prompt.ts:86-91](../../../server/src/video-prompt.ts); [docs/loops/050-subtle-camera-moves/loop.md:23, 61-65](../../../docs/loops/050-subtle-camera-moves/loop.md); [skills/storyboard/references/directing-grammar.md:486-493](../../../skills/storyboard/references/directing-grammar.md); [skills/generate-cut-videos/references/prompt-h3.md:16-17](../../../skills/generate-cut-videos/references/prompt-h3.md)

**35.** Write camera movement as a natural action in the shot prose, tied to what it reveals or follows. Don't stack labels at the end of a sentence, and call a held camera a static shot.
- Example: `The camera holds a static shot as the runner exits the frame.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

**36.** State the shot size (medium-wide, medium, close-up) and the movement at the head of the opening framing and of every cut.
- Example: `[Shot 1] Cinematic, medium wide shot, pushing in slowly.`
- Tag: generic · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)

**37.** When the camera must not move, say it is fixed and refuse movement explicitly: locked off, no push-in, no cuts.
- Example: `Keep the camera fixed and integrate fur, lighting, and shadows realistically into the scene.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Atlas Cloud, Aug 27, 2026](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)

**38.** Put subject motion and camera motion in separate sentences and match their speeds.
- Example: `She walks forward at a relaxed pace. The camera tracks backward at the same speed.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)

**39.** Fix the subject's starting pose and body direction before the camera moves, so the subject does not turn to follow the camera.
- Example: `She stands facing the canyon, her back three-quarters to camera; her shoulders and hips stay oriented toward the cliff edge while the camera pulls out.`
- Tag: H3-specific · Evidence: community report
- Sources: [itsphotogptai X article, 2026-08-04](https://x.com/itsphotogptai/status/2084603317368578366)

**40.** For exits and entrances, give the camera's position relative to the building and the direction of travel like a vector. Writing only "walking through the glass doors" produced an entrance.
- Example: `A medium two-shot tracking backward in front of both subjects as they walk out through the glass double doors from the dark lobby into the bright morning outdoor air, moving away from the building entrance behind them.`
- Tag: H3-specific · Evidence: community report
- Sources: [malcolmrey's MiniMax H3 prompting guide v2.10.0, updated Aug 2026, Rule 20](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)

**41.** Instead of "make it cinematic", use shooting terms (dolly in, track, pan, rack focus, handheld, locked-off, whip pan, orbit) and lens and depth cues. A move's target can be a labelled reference.
- Example: `subtle handheld shake, then push in quickly and rack focus onto Image 1.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026)

**42.** Lighting, timed acting and camera-move phrases change the result more reliably than phrases about lens length, depth of field or rack focus.
- Example: `The camera pushes in with small amplitude at slow speed. Warm tungsten light from frame left. At 00:03.000, her fear gives way to a small smile.`
- Tag: H3-specific · Evidence: measurement/test (1 synthetic scene)
- Sources: [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)

**43.** For a large move, write the cue, a route measured from the subject or a landmark, and the landing, and bind the start, waypoint and end guide pictures in order. A held setup says that it is held.
- Example: `One uninterrupted camera move: start {s2-guide-1.image}, via {s2-guide-2.image}, end {s2-guide-3.image}.`
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [server/src/h3-scene.ts:427-444](../../../server/src/h3-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:8-12](../../../skills/generate-cut-videos/references/prompt-h3.md); [skills/generate-cut-videos/SKILL.md:69](../../../skills/generate-cut-videos/SKILL.md); [docs/loops/046-scene-camera/verification.md:24-25](../../../docs/loops/046-scene-camera/verification.md); [docs/loops/050-subtle-camera-moves/loop.md:57](../../../docs/loops/050-subtle-camera-moves/loop.md)

**44.** One clip holds one shot, one camera move, one visible action and one end frame. Write the move's direction and speed, what stays fixed and the final framing; ending on a freeze frame (定格) keeps the camera from drifting.
- Example: `一个镜头。一个镜头运动。一个可见的动作。一个结束帧。` (One shot. One camera move. One visible action. One end frame.)
- Tag: H3-specific · Evidence: community report, measurement/test (Atlas, 3 example clips, no pass rate)
- Sources: [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director); [sspai.com 113121](https://sspai.com/post/113121)

**45.** Tone down risky moves. Even a slow push-in can distort a face or a product, so add shape preservation and no zoom jumps, and keep orbits to 90°.
- Example: `small orbit, maximum 90 degrees, slow speed; keep the product shape stable, no zoom jumps`
- Tag: H3-specific · Evidence: community report
- Sources: [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director)

**46.** MiniMax's platform H3 guide says to add bracketed camera instructions such as `[pan]`, `[zoom]` or `[static]` after key descriptions. The vendor's H3 example prompts and the HF guide do not use this form.
- Example: `add camera motion instructions (e.g., [pan], [zoom], [static]) directly after key descriptions` (the guide's sentence)
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-generation](https://platform.minimax.io/docs/guides/video-generation); [MiniMax docs video-generation](https://platform.minimaxi.com/docs/guides/video-generation)

**47.** (Predecessor) Use the 15 bracketed commands. Up to three in one bracket move at the same time; written separately they move in sequence.
- Example: `A man picks up a book [Pedestal up], then reads [Static shot].`
- Tag: predecessor (Hailuo-2.3, Hailuo-02, Director) · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-t2v](https://platform.minimax.io/docs/api-reference/video-generation-t2v); [MiniMax docs video-generation-fl2v](https://platform.minimax.io/docs/api-reference/video-generation-fl2v); [MiniMax docs video-generation-t2v](https://platform.minimax.cn/docs/api-reference/video-generation-t2v)

**48.** (Predecessor) On the Director model, put the bracketed command at the very start of the prompt and repeat it for emphasis.
- Example: `[Push in] A professional portrait of a Japanese business person in a modern office environment`
- Tag: predecessor (Hailuo Director) · Evidence: community report
- Sources: [note th1980](https://note.com/th1980/n/na526e4b085ae)

**49.** (Predecessor) Give every camera move a one-sentence motivation, and start from one preset and refine it.
- Example: `Because the person crosses the plaza, the camera cranes up to reveal the street and at the same time tilts down to catch the expression.`
- Tag: predecessor (Hailuo 2.3) · Evidence: community report
- Sources: [myip.co.kr read.php](https://myip.co.kr/board/read.php?id=3194&table=tip)

### 4. Action and physics (7 items)

**50.** Write a physical event as contact → motion → settling, not as its result alone. State the force, the body's reaction and the aftermath, and say that ongoing ambient motion such as steam does not stop.
- Example: `The glass tips, falls, and hits the floor with a sharp impact; cracks spread through it as fragments slide outward.`
- Tag: generic · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)

**51.** Write an action as a trajectory from start state through motion to end state, naming which hand and joints move and where they grip. Don't write only the action's name.
- Example: `She reaches forward with her right hand, grips it around the upper third...` / `her right palm stays flat on the table; she lifts only the fingers and wiggles them`
- Tag: H3-specific · Evidence: host guide, measurement/test
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Civitai article 38141](https://civitai.com/articles/38141)

**52.** Small actions finish in about 1.2 seconds whatever the time codes say, and then freeze. Put 2–4 timed actions in each segment and make each segment at least 3 seconds long.
- Example: `<character line>. At the start of the shot she <start state>. Then <actions with time codes>. At the end of the shot she <end state>.`
- Tag: H3-specific · Evidence: measurement/test (1 long take in two styles. Frozen-frame share 30% → 15% (live action) and 13% (cartoon))
- Sources: [Civitai article 38141, "Seamless long takes with MiniMax H3 on a 12 GB card"](https://civitai.com/articles/38141); [HF #124, LIOSAM007, 2026-11-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)

**53.** Describe each prop in its current state in every segment. Don't write about a prop that does not move as if it were being handled.
- Example: `there is only one white cup in the scene: it is in her hands and its saucer waits empty on the table`
- Tag: H3-specific · Evidence: measurement/test
- Sources: [Civitai article 38141](https://civitai.com/articles/38141); [HF #124, 2026-11-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)

**54.** Frame identity-critical moments as medium shots or close-ups and leave fast motion out. A small face loses its identity.
- Example: `Show the face only in close-up or extreme close-up.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)

**55.** For contact action such as a fight, split each exchange into start, contact and reaction, each with its own shot and opening picture.
- Example: `[Shot 3] Use {s3.image} as the composition guide for this shot. The flash pushes the orange robot past the floor stripe.`
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [CLAUDE.md:5-25](../../../CLAUDE.md); [docs/loops/050-action-exchanges/verify-3.md:45-50](../../../docs/loops/050-action-exchanges/verify-3.md); [skills/storyboard/references/action-direction.md:86-111](../../../skills/storyboard/references/action-direction.md)

**56.** (Predecessor) Direct an emotion as a visible bodily reaction instead of naming it, and keep the hands away from the face.
- Example: `tears well up but she holds them back and lightly bites her lip`
- Tag: predecessor (Hailuo 2.3) · Evidence: community report
- Sources: [myip.co.kr read.php](https://myip.co.kr/board/read.php?id=3194&table=tip)

### 5. Dialogue and audio (38 items)

**57.** Assign `(S1)`, `(S2)` once to each person who makes sound, in order of first utterance, and keep the IDs across shots. Use `(S1,S2)` for speaking together; silent characters get no ID.
- Example: `The two children (S1,S2) shout together, <d>[English] Wait for us!</d>`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report, measurement/test · tested in this repo (the same 4 FastH3 takes as item 4)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt); [skills/generate-cut-videos/references/prompt-h3.md:49-51](../../../skills/generate-cut-videos/references/prompt-h3.md); [server/src/scene-prompt-profile.ts:351](../../../server/src/scene-prompt-profile.ts); [docs/video-models.md:1104-1106](../../../docs/video-models.md); [docs/research/2026-11-25-reference-limits/index.html:323-333](../../../docs/research/2026-11-25-reference-limits/index.html); [h3-prompt-structure.md:58-68](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)

**58.** When a speaker first appears, set the voice identity (age, gender, pitch, timbre, pace, accent, delivery) outside `<d>`. Changing a single descriptor changes the voice.
- Example: `The young woman with a quiet, breathy voice (S1) says: <d>[English] I get off at the next station.</d>`
- Tag: H3-specific · Evidence: vendor statement, measurement/test (notenki-lab, a few clips, 1 line)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [notenki-lab.com 025_minimax-h3-voice-prompts](https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/); [note ariavisuals](https://note.com/ariavisuals/n/n84bb96d79bfe)

**59.** Inside `<d>…</d>` put only the language tag and the exact words to be spoken, punctuation included. Changing only the language tag changed the mouth shapes to that language.
- Example: `<Subject 1> (S1) says in a low, tired voice, <d>[Chinese] 我还以为雨停了。</d>`
- Tag: H3-specific · Evidence: vendor statement, measurement/test (Atlas language-switch runs)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio)

**60.** Write every line with its speaker ID, language tag and exact sentence. Clips with no set dialogue spoke in an "unknown language".
- Example: `The young Japanese woman (S1) says: <d>[Japanese] こんばんは。雨が上がりましたね。</d>`
- Tag: H3-specific · Evidence: measurement/test (1 clip each before and after the fix, ASCII 1 clip)
- Sources: [note taka_friday549](https://note.com/taka_friday549/n/n7585ac978023); [ascii.jp 2](https://ascii.jp/elem/000/004/426/4426043/2/); [notenki-lab.com 025_minimax-h3-voice-prompts](https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/); [discuss.pytorch.kr 11523](https://discuss.pytorch.kr/t/minimax-33b-h3/11523)

**61.** Dialogue can also be written as quoted prose instead of tags. Host guides attach delivery and voice description to the quote, and for Japanese "says in Japanese:" with 「」 also worked. Community reports disagree.
- Example: `says, clearly and warmly, "This is what your video can sound like."`
- Tag: H3-specific · Evidence: host guide, community report, measurement/test (takuya-andou 152 clips, iPentec 3 clips)
- Sources: [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice); [HF #76, 2026-08-16 to 09-02](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [HF #64, fluffybits / rocky533, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [official base guide §4.5](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3); [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync); [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3)

**62.** Add a fidelity sentence: speak exactly as written, don't translate or paraphrase, and say each line once.
- Example: `The narration must be spoken exactly in Japanese as written above. Do not translate or paraphrase the dialogue.` / `Speak only the written dialogue once.`
- Tag: H3-specific · Evidence: measurement/test (abechin 24+ runs, iPentec 3 clips) · rule only, not rendered
- Sources: [note abechin_t](https://note.com/abechin_t/n/n178da748f898); [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync); [server/src/h3-scene.ts:600](../../../server/src/h3-scene.ts)

**63.** A voiceover uses the fixed phrase `says in an off-screen voiceover` and states right after `</d>` that the on-screen character's lips are closed. Inner-thought lines stop the mouth the same way.
- Example: `The man (S1) says in an off-screen voiceover: <d>[English] I still remember that road.</d> while his lips remain completely closed.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report · rule only, not rendered
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [note ariavisuals](https://note.com/ariavisuals/n/n84bb96d79bfe); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [server/src/h3-scene.ts:456-471](../../../server/src/h3-scene.ts)

**64.** Say that the mouth closes the moment the line ends and which expression the face settles on. Background characters who should look as if they are talking move their mouths without sound.
- Example: `Exactly as his voice stops, his lips meet in a relaxed, peaceful smile, and his jaw ceases speaking motion.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)

**65.** Write silence in. Close each line with a full stop, give `overall_soundscape` a specific continuous sound, add "silently" to wordless actions and a silence instruction to characters who do not speak. Left blank, wordless moments fill with mumbling.
- Example: `<Subject 1> silently walks on the beach, then she silently turns to look at the sunset.`
- Tag: H3-specific · Evidence: community report (1 rule author, 1 confirmation, no figures)
- Sources: [HF #76, rocky533, 2026-09-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [HF #64, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [malcolmrey's guide, Issue 1](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md); [official base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF #106, violet250, 2026-09-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/106)

**66.** A line that runs across a cut carries `<scenetrans>` on both sides and a note that the sound continues. A line cut off at the end of the video is marked `<cutoff>`.
- Example: `<d>[Japanese] 明日も、ここで<cutoff></d>`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [discuss.pytorch.kr 11523](https://discuss.pytorch.kr/t/minimax-33b-h3/11523); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt)

**67.** Send each sound layer in its own field. Dialogue, singing, sound tied to the shot and music the characters hear go in the body; ambience and effects go in `overall_soundscape`; music only the audience hears goes in `non_diegetic_music`. Fill each field with specific sounds rather than vague words.
- Example: `rain on glass, a fridge hum, a mug click` (instead of "cinematic ambient sound")
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide)

**68.** Write sound separately, after the picture: an ambience built from the sounds of the place, and effects tied to on-screen events with as, when or then.
- Example: `a loud festive cork pop exactly as the cork flies, then the fizz of overflowing foam`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report (the woshipm author's own tests) · rule only, not rendered
- Sources: [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html); [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director); [Runware sound-and-voice, Jul 30, 2026](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice); [Runware generating-video](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [server/src/scene-prompt-profile.ts:15](../../../server/src/scene-prompt-profile.ts); [server/src/h3-scene.ts:520-521, 591](../../../server/src/h3-scene.ts); [docs/research/2026-11-24-video-model-prompting/README.md:61-71](../../../docs/research/2026-11-24-video-model-prompting/README.md); [docs/loops/047-scene-transitions/verify-11.md:5](../../../docs/loops/047-scene-transitions/verify-11.md)

**69.** `overall_soundscape` takes 1–4 sentences of ambience, action sounds and non-verbal human sounds, without repeating the dialogue. `N/A` is only for asking for complete silence. With nothing written, the model still makes sound.
- Example: `overall_soundscape: Steady rain taps against the café windows while low room ambience continues underneath. The entrance bell rings once, followed by wet footsteps and the soft scrape of a chair.`
- Tag: H3-specific · Evidence: vendor statement, host guide
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)

**70.** Write `overall_soundscape` as a timeline of events: lay down a base room tone and make sounds start, swell and cut at named on-screen events. Use the sound beats as time anchors and align cuts and moves to them.
- Example: `A massive, deafening, bass-heavy boom and sharp crackle erupts during the blinding flash … then cuts abruptly back to a hollow, echoing room tone`
- Tag: H3-specific · Evidence: vendor statement, community report
- Sources: [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [sspai.com 113121](https://sspai.com/post/113121); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html)

**71.** `non_diegetic_music` takes 1–3 sentences on instruments, tempo, rhythm and dynamics, without emotion words or purpose. With no score it is `N/A`.
- Example: `non_diegetic_music: Sparse piano notes at a slow tempo, joined by sustained low strings that gradually increase in volume before fading out.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh)

**72.** Describe music as you would to a composer, by genre, tempo, mood and instruments, and add "no vocals" for a clean bed. Don't name real songs.
- Example: `an upbeat modern electronic track with a punchy kick, a warm rolling bassline, ... no vocals`
- Tag: H3-specific · Evidence: host guide
- Sources: [Runware sound-and-voice](https://runware.ai/docs/models/minimax-h3/guides/sound-and-voice)

**73.** Place music cues on the timeline: when instruments come in and where hits land (for example, on every cut).
- Example: `a deep pulsing drone underneath, punchy impact hits on every cut.`
- Tag: H3-specific · Evidence: host guide
- Sources: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)

**74.** For clean dialogue, turn off the score with "No background music." and add effects later.
- Example: `No background music. Preserve the sounds made within the scene.`
- Tag: H3-specific · Evidence: measurement/test (stray_dog 8 clips, iPentec 3 clips) · rule only, not rendered
- Sources: [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync); [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [note taka_friday549](https://note.com/taka_friday549/n/n7585ac978023); [server/src/h3-scene.ts:115-151, 604-607, 616-620](../../../server/src/h3-scene.ts); [CLAUDE.md:630, 1227](../../../CLAUDE.md); [skills/generate-cut-videos/SKILL.md:67](../../../skills/generate-cut-videos/SKILL.md)

**75.** Fit clip length to the amount of speech. For English allow about 0.36 s per word, or the speaking time plus 1 s; for Chinese stay under 3.2–3.3 characters per second. Spare seconds turn into awkward silence or mumbling.
- Example: `a 47-word exchange worked at 14–16 s` / `a 5 s clip carrying one 15-character sentence`
- Tag: H3-specific · Evidence: measurement/test (nonsense2025's experience over "thousands of shots", Atlas 5 scenarios)
- Sources: [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [malcolmrey's guide, Rules 9 and 32](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md); [atlascloud.ai minimax-h3-chinese-dialogue-accuracy](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy)

**76.** Make pauses with punctuation. A single Japanese comma made a 0.3–0.7 s pause, and long lines held steadier the more commas split them. Punctuate Chinese as it is spoken, too.
- Example: `<d>[Japanese] ……あ、来てくれたんだ。今日もいっしょにやろっか</d>`
- Tag: H3-specific · Evidence: measurement/test (measured on all 8 stray_dog clips)
- Sources: [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [note ariavisuals](https://note.com/ariavisuals/n/n84bb96d79bfe); [atlascloud.ai minimax-h3-chinese-dialogue-accuracy](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy)

**77.** Spell for easy pronunciation. For Japanese use katakana and plain spellings and avoid abbreviations such as "AI"; for Chinese characters with several readings, add pinyin.
- Example: `重庆（Chóngqìng）的商业银行，今天暂停营业！`
- Tag: H3-specific · Evidence: measurement/test
- Sources: [note ariavisuals](https://note.com/ariavisuals/n/n84bb96d79bfe); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3); [atlascloud.ai minimax-h3-chinese-dialogue-accuracy](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy)

**78.** Attach emotion to the voice as an adverbial phrase and delete descriptors that contradict it.
- Example: `whispering slowly in an eerie, unsettling tone`
- Tag: H3-specific · Evidence: measurement/test (notenki-lab, 3 emotions × 1 line; anger came out weak)
- Sources: [notenki-lab.com 025_minimax-h3-voice-prompts](https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/)

**79.** Bind a timbre reference to its person on the definition line with the global speaker ID, and cite it again at each line.
- Example: `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).` / `Voice timbre follows reference audio 1.`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script full-2k-ref2va-h3-context-ir.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/full-2k-ref2va-h3-context-ir.sh); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [skills/generate-cut-videos/references/prompt-h3.md:36-37](../../../skills/generate-cut-videos/references/prompt-h3.md); [docs/research/2026-11-25-reference-limits/index.html:260](../../../docs/research/2026-11-25-reference-limits/index.html); [docs/video-models.md:1611-1616](../../../docs/video-models.md); [server/src/h3-scene.ts:448-454](../../../server/src/h3-scene.ts); [server/src/scene-prompt-profile.ts:285](../../../server/src/scene-prompt-profile.ts)

**80.** Say whether a voice reference supplies only timbre or whether the sound itself is reused. For timbre only, say in each section not to copy its words, and keep the reference short (the line's length or about 4 s) and recorded saying a different sentence.
- Example: `<Audio 1> is only this character voice timbre; do not copy its words.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report, measurement/test (Atlas 2 runs, Kazuon0528 single report) · rule only, not rendered (a failure where the reference recording replayed inside the take was seen in 1 take)
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [HF #64, ruukos / seeker-ktf / Kazuon0528 / rocky533, 2026-08-08 to 09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [GitHub #17, nonsense2025 template](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100 table](https://github.com/MiniMax-AI/MiniMax-H3/issues/100); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio); [docs/fasth3-omni.md:41-48](../../../docs/fasth3-omni.md); [server/src/scene-prompt-profile.ts:285](../../../server/src/scene-prompt-profile.ts); [docs/video-models.md:1108](../../../docs/video-models.md)

**81.** Take the audio of a good first clip and give it as the voice reference for the next line. Three clips with only the seed changed and no reference came out at 291, 314 and 340 Hz, as three different voices.
- Example: `answering in the voice referenced from <Audio 1>`
- Tag: H3-specific · Evidence: measurement/test (stray_dog; line B matched on the 1st try and line A on the 3rd, judged by ear)
- Sources: [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [brunch.co.kr 97](https://brunch.co.kr/@ainote/97); [arca.live 179367075](https://arca.live/b/aireal/179367075)

**82.** To use a supplied recording as it is, attach it as reference audio, say at the start of the prompt that it is used as is, and bind the image as the exact first frame.
- Example: `<Audio 1> exactly as it is.` / `Use the provided image as the exact first-frame and character reference.`
- Tag: H3-specific · Evidence: measurement/test (3 clips)
- Sources: [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync)

**83.** Words that nobody on screen produces, such as the lyrics of reused music, name `<Audio N>` as their source and get no speaker ID.
- Example: `When <Audio 1> reaches the phrase <d>[English] I'm lonely lonely lonely lonely lonely I'm lonely</d>, <Subject 1> performs the corresponding hand gesture without becoming a separate speaker source.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**84.** When reusing or re-performing speech from reference audio, transcribe it exactly in the original language and mark what cannot be made out as `[unclear]`.
- Example: `<d>[English] Last summer, I went to my grandfather's house. He talked about you.</d>`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)

**85.** In a scene with several speakers and voice references, tie each line to a visible event (who does what) rather than a time code. Otherwise lines go to the wrong person.
- Example: `As (S2) sets the cup down, (S2) replies: <d>[Japanese] …</d>`
- Tag: H3-specific · Evidence: host guide
- Sources: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide)

**86.** Give each shot one speaker with `<d>`, and open a new shot when the speaker changes. Make the speaker `<Subject 1>` and write "not in frame" for people off screen.
- Example: `<Subject 2> is not in frame.`
- Tag: H3-specific · Evidence: community report · rule only, not rendered
- Sources: [malcolmrey's guide, Issue 2, Rule 16, Rule 29 notes](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md); [server/src/h3-scene.ts:503, 599, 622-627](../../../server/src/h3-scene.ts); [CLAUDE.md:493](../../../CLAUDE.md); [docs/loops/047-scene-camera-anchors/verify-1.md:8-10](../../../docs/loops/047-scene-camera-anchors/verify-1.md)

**87.** Don't put a same-gender, similar-pitch pair of speakers or an A→B→A return in one clip. A→B alternation is reliable; a returning speaker is not.
- Example: `first line: S1 using Audio 1 / second line: S2 using Audio 2 / third line: S3 using Audio 3` (failed workaround; Audio 3 is the same file as Audio 1)
- Tag: H3-specific · Evidence: measurement/test (#100 controlled study with fixed seed and ECAPA scoring; workaround 0/2)
- Sources: [GitHub #17 (2026-08-09, comments to 2026-10-13)](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100, henriqueimoveis, 2026-11-16](https://github.com/MiniMax-AI/MiniMax-H3/issues/100); [GitHub #50, 2026-08-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/50)

**88.** When the speakers swap, keep the lines and references as they are and change only the requested length by 1–2 s. Give non-speakers a listening instruction, keep to six turns per shot or fewer, and freeze settings that worked.
- Example: `Speak each <d> block exactly once, in written order. Camera cuts never restart dialogue.`
- Tag: H3-specific · Evidence: measurement/test (1 practitioner, 60–70% success, "This is not a reliable fix")
- Sources: [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17)

**89.** Delete incidental vocal sounds such as laughs and sighs from characters who do not speak. Written outside `<d>`, they still make sound.
- Example: `...the two non-speaking subjects share a small chuckle` (sentence to delete)
- Tag: H3-specific · Evidence: community report (1 clip)
- Sources: [GitHub #17, oliacym, 2026-08-20](https://github.com/MiniMax-AI/MiniMax-H3/issues/17)

**90.** For unintelligible sound or a clipped word in the first 0.5 s, trim 50–200 ms from the head of the clip and add a short crossfade. A MiniMax contributor acknowledged the bug.
- Example: `trim 0.05–0.2 s from each clip head with a short crossfade` (post-production step)
- Tag: H3-specific · Evidence: community report
- Sources: [GitHub #51 (Chinese), 2026-08-14, contributor reply 2026-08-21](https://github.com/MiniMax-AI/MiniMax-H3/issues/51); [HF #76 (18 comments), 2026-08-12 to 09-19](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [GitHub #95, 2026-10-19](https://github.com/MiniMax-AI/MiniMax-H3/issues/95)

**91.** On a shot framed on the speaker, ask for the speaking face to stay visible through the line.
- Example: `Keep the speaking face visible in this framing through the line.`
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [skills/generate-cut-videos/references/prompt-h3.md:14-15](../../../skills/generate-cut-videos/references/prompt-h3.md); [server/src/h3-scene.ts:465-470](../../../server/src/h3-scene.ts); [docs/loops/039-storyboard-attributes/verify-3.md:12](../../../docs/loops/039-storyboard-attributes/verify-3.md)

**92.** Prepare a lip-sync first frame showing the face mid-word, lips slightly open. At 2K the sync is 2–4 frames off, and non-human faces do poorly.
- Example: `first frame shows a woman mid-word, lips slightly parted` (image preparation)
- Tag: H3-specific · Evidence: measurement/test (Atlas, small sample)
- Sources: [atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio); [atlascloud.ai minimax-h3-chinese-dialogue-accuracy](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy)

**93.** Accent instructions are unreliable. The vendor puts accent in the voice description outside `<d>`; the other methods users proposed are unverified.
- Example: `She says: <d> [French]your dialogue text in english. </d>` (proposed only, not verified)
- Tag: H3-specific · Evidence: community report
- Sources: [HF #84, Hcheyne / DarkNecrotic, 2026-08-16/23](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/84); [official base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

**94.** On hosted H3 Turbo (Mage.space), when Japanese dialogue cannot be used as written, romanisation is a partial workaround.
- Example: `She says in Japanese (日本語で): 'Konnichiwa, mata aeta ne.'`
- Tag: H3-specific · Evidence: community report
- Sources: [studiodive.info 8668](https://studiodive.info/archives/8668)

### 6. Multi-shot and pacing (13 items)

**95.** `[Shot 1]` gets no time; every later shot opens with `[Shot N] At MM:SS.mmm,`. Cut times must increase and stay inside the video's length, and the cut verb stays plain. Use dissolves, fades and wipes only when asked for.
- Example: `[Shot 2] At 00:04.500, the camera cuts to a close-up of the captain's face and shakes strongly.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report, measurement/test (StefanK987, 412 clips. On 40 clips of 6 s the cut landed 0.01–0.13 s from the written time)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [MiniMax blog](https://www.minimax.io/blog/minimax-h3); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [comfyui-wiki](https://comfyui-wiki.com/en/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); [Klimentios field notes, HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md); [stuubzzz.studio, 2026-09-30](https://stuubzzz.studio/blog/minimax-h3-prompt-format-three-fields/); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt)

**96.** Host guides and vendor Hub skills mark beats and cuts with time-range labels such as `[0–2 s]` or with "Hard cut at 6 seconds". This conflicts with the official format.
- Example: `Shot 1 (0.0–1.2s): extreme close-up of the knitted collar.` / `[2s-4s] Smooth zoom to her right arm.`
- Tag: H3-specific · Evidence: vendor statement, host guide
- Sources: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [MiniMax skill co-op-game-intro-generator/h3-video-prompt-template.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md)

**97.** Put `At MM:SS.mmm,` before events inside a shot as well. MiniMax's documents do not describe this use.
- Example: `At 00:06.000, the lamps turn deep blue at once. At 00:07.500, the woman says: ...`
- Tag: H3-specific · Evidence: measurement/test (with times, 0 of 180 events missed and 48 of 56 clips kept the order; without, 10 of 132 missed. Dialogue in 6-second clips did not follow the times)
- Sources: [HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); [HF #96, fengjunwei, 2026-08-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/96)

**98.** Cut only when the new shot adds information about subject, space, state, viewpoint or time. A small change of distance or angle is a camera move instead.
- Example: `The camera pushes in with small amplitude at slow speed toward the folded letter in her hands.` (instead of a cut)
- Tag: generic · Evidence: vendor statement, community report
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-first-last-frame](https://minimax3.com/zh/blog/minimax-h3-first-last-frame); [sspai.com 113121](https://sspai.com/post/113121); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html)

**99.** Give each clip one idea and one clear subject. Fill a long clip with sustained motion and keep short beats short. One report found 2–3 shots right for 10–15 s.
- Example: `0–3 s: …; 3–7 s: …; 7–11 s: …; 11–15 s: …`
- Tag: H3-specific · Evidence: host guide, community report, measurement/test (takuya0411: about 40 of 152 clips discarded)
- Sources: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/); [minimax3.com minimax-h3-prompt-guide](https://minimax3.com/zh/blog/minimax-h3-prompt-guide); [sspai.com 113121](https://sspai.com/post/113121); [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3)

**100.** Don't make anything longer than 15 s in one pass. Fit a list of 2–5 s shots to one master audio track and pass each shot's last frame to the next shot as its first frame. Cut on pauses or beats rather than mid-vowel, and repeat the same identity and style sentence in every segment.
- Example: `30 s → 6 shots of 2–5 s; shot N+1 I2V head frame = shot N tail frame; same grain/LUT/light header in every segment`
- Tag: generic · Evidence: vendor statement, host guide
- Sources: [MiniMax skill music-video-subtitle-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/music-video-subtitle-generator/SKILL.md); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [Vercel](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md)

**101.** Continue a long take from the latent tail frames of the previous segment and rebind identity with the same references in every segment. Chained by prompt alone, the character drifts.
- Example: `The woman's face and hairstyle are exactly as in Picture 1; her clothes and drawing style are exactly as in Picture 2.`
- Tag: H3-specific · Evidence: measurement/test (1 take of 53 s, ArcFace 0.30 → 0.65; a 90 s animation as 9 × 10 s)
- Sources: [Civitai article 38141](https://civitai.com/articles/38141); [HF #124](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124); [note synth_brain](https://note.com/synth_brain/n/n2fa662b911c6); [brunch.co.kr 97](https://brunch.co.kr/@ainote/97); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3)

**102.** A continuation clip (C2V) opens on the previous clip's last frame with a wordless beat. Don't start mid-speech, as in "already speaking".
- Example: `mouth closed and completely silent, speaking no dialogue. No dialogue, narration or voice of any kind is heard during this opening beat, and no lips move.`
- Tag: H3-specific · Evidence: community report
- Sources: [malcolmrey's guide, Rules 29–35](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)

**103.** Treat a transition as a physical camera event: cut at the peak of motion blur, allow hard cuts only, and forbid soft transitions.
- Example: `Keep the edit fast and use hard cuts only—no fades or soft transitions.`
- Tag: H3-specific · Evidence: host guide
- Sources: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide)

**104.** To move smoothly through several scenes, choose one shape, material or style that runs through every transition.
- Example: `the circle shared by the record groove, brass rim, smoke, and orbital path`
- Tag: H3-specific · Evidence: community report
- Sources: [ailker on X (H3 Max), 2026-08-28](https://x.com/ailker/status/2093165511920046289)

**105.** On gateway H3, set only the scene length (`h3Pacing.seconds`) and leave shot lengths, frame intervals and times empty. Let the model choose the cut points from the action, dialogue and reactions.
- Example: `Choose when to change views from the action, dialogue and reactions.`
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [CLAUDE.md:1231-1233](../../../CLAUDE.md); [server/src/h3-scene.ts:43-60, 516-518, 599, 610-614](../../../server/src/h3-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:12-14](../../../skills/generate-cut-videos/references/prompt-h3.md); [skills/generate-cut-videos/SKILL.md:69](../../../skills/generate-cut-videos/SKILL.md); [docs/research/2026-11-25-reference-limits/index.html:331](../../../docs/research/2026-11-25-reference-limits/index.html)

**106.** When the shots add up to more than one request's limit (345 frames, 14.375 s), generate the scene in parts instead of squeezing it with pacing.
- Example: `videoDirection.h3Pacing: {seconds: 12, brief: "Quiet tension at the door, relief when the owner answers."}` (setting)
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered (a failure where 19 s of material in a 14.375 s request made every line come early was seen in 1 scene, 2 takes)
- Sources: [CLAUDE.md:1235-1247](../../../CLAUDE.md); [server/src/h3-scene.ts:182-198](../../../server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:69](../../../skills/generate-cut-videos/SKILL.md)

**107.** When a scene ends on an edit transition, leave spare frames and ask for the closing picture to keep being filmed.
- Example: `After the final line and action, keep filming the closing picture in motion without further speech. Stay in this setting through the last frame.`
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [server/src/h3-scene.ts:191-198, 602-603](../../../server/src/h3-scene.ts); [skills/produce/references/cinematic-edit.md:113](../../../skills/produce/references/cinematic-edit.md); [CLAUDE.md:1237-1238](../../../CLAUDE.md)

### 7. Style and lighting (5 items)

**108.** Put the style label and the opening framing first. Keyframe jobs take the style from the reference image and T2VA from the user's text; written once at the start of `[Shot 1]`, it carries on to the later shots.
- Example: `[Shot 1] Live-action, cinematic, a medium-wide shot frames...` / `2D-animated Japanese anime idol PV style.`
- Tag: H3-specific · Evidence: vendor statement, community report, measurement/test
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); [HF vendor script reproducible-768p-ref2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-ref2va-request.sh); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt); [note npaka](https://note.com/npaka/n/n0cbbbc57b488)

**109.** Replace vague words such as "cinematic", "beautiful", "CM風" or "电影感" with visual and audio facts the model can act on.
- Example: `steam rising from the ramen bowl in thick, swirling clouds` / `low angle, over-the-shoulder, slow shutter, shallow depth of field`
- Tag: generic · Evidence: community report (ASCII, 1 H3 clip)
- Sources: [MiniMax skill h3-prompt-writing/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md); [MiniMax-H3 commit a107547](https://github.com/MiniMax-AI/MiniMax-H3/commit/a107547f); [minimax3.com what-is-minimax-h3-hailuo-3](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3); [sspai.com 113121](https://sspai.com/post/113121); [ascii.jp 2](https://ascii.jp/elem/000/004/426/4426043/2/); [myip.co.kr read.php](https://myip.co.kr/board/read.php?id=3194&table=tip)

**110.** Name the look you want (grade, lighting, lens and exposure texture) and the look to avoid.
- Example: `backlit exposure breathing, and slightly coarse noise in the shadows.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)

**111.** Anime and line-art styles tend to come out at 12 fps (duplicated frames). Words such as "Smooth motion" were reported to have no effect, so don't rely on them.
- Example: `"Smooth motion", "Fluid", "High framerate"` (phrases reported to have no effect)
- Tag: H3-specific · Evidence: community report
- Sources: [HF #74 discussion, ChiNoel and others, 2026-08-12 to 10-26](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/74); [GitHub #73 (Chinese), 2026-09-02](https://github.com/MiniMax-AI/MiniMax-H3/issues/73)

**112.** (Predecessor) Write in the order subject → action → camera → lighting → mood (or who → where → what).
- Example: `A female model slowly turns her head by the window, looks at the camera and smiles. The camera slowly orbits while pushing in. Natural light, soft shadows, cinematic color.`
- Tag: predecessor (Hailuo 2.3) · Evidence: community report
- Sources: [myip.co.kr read.php](https://myip.co.kr/board/read.php?id=3194&table=tip); [elancer.co.kr 1054](https://www.elancer.co.kr/blog/detail/1054)

### 8. Images and first frames (13 items)

**113.** Use `first_frame`/`last_frame` when the composition must be exact. Keyframes pin the geometry and references do not, and one request cannot carry both.
- Example: `{"type":"image_url","image_url":{"url":"…"},"role":"first_frame"}` (keyframe) vs `"role":"reference_image"` (reference)
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3)

**114.** In I2VA, first write the first frame's style, subject, composition and scene anchors and state that identity, costume, colour, objects and spatial layout are preserved. Then go anchor → start of the action → development → result, with no text that contradicts the image.
- Example: `[Shot 1] Live-action, cinematic, the young woman shown in <Picture 1> remains beside the rain-covered train window, preserving her appearance, clothing, seat position, and the carriage layout.`
- Tag: H3-specific · Evidence: vendor statement, community report, measurement/test
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [ipentec.com video-generation-minimax-h3-lip-sync](https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt)

**115.** FL2VA writes the path between the two frames: first state → visible intermediate change → narrowing difference → last state. Unless asked otherwise, make it one shot.
- Example: `The camera pulls out with small amplitude at slow speed as she releases the bicycle handle, raises the umbrella above her shoulder, and presses the runner upward until the canopy opens.`
- Tag: H3-specific · Evidence: vendor statement, community report
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [minimax3.com minimax-h3-first-last-frame](https://minimax3.com/zh/blog/minimax-h3-first-last-frame)

**116.** In FL2VA, don't redescribe the two images as two stills. Refer to the frames and spend the body on the movement that joins them.
- Example: `a rain-soaked cyclist begins in the position and framing established by Picture 1`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

**117.** Choose the two FL2VA frames before writing: the same subject, the same camera position and the same lighting.
- Example: `Before/after shot with the same object and the same camera position.`
- Tag: H3-specific · Evidence: community report
- Sources: [minimax3.com minimax-h3-first-last-frame](https://minimax3.com/zh/blog/minimax-h3-first-last-frame)

**118.** In L2VA the single picture is the last frame of the last shot. Set up a plausible earlier state and write a path that converges on that frame.
- Example: `a close shot begins with an intact drinking glass near the edge of a dark wooden table, while the same hand and sleeve visible in <Picture 1> approach from the right.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

**119.** End a last-frame job with a landing sentence that says what is matched: pose, spacing, hand position, camera angle, lighting or composition.
- Example: `…settles into the pose, spacing, and composition established by Picture 2 at the end of the shot.`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)

**120.** Pin both ends with first and last frames, and crop the source images to the target ratio first, because the output follows the image ratio.
- Example: `Use Image 1 as the exact opening frame and the second as the exact ending frame.`
- Tag: H3-specific · Evidence: host guide, measurement/test (Atlas test, a 1:1 image gave 1472×1440 output)
- Sources: [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Replicate](https://replicate.com/minimax/h3); [Vercel](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)

**121.** A loop whose first and last frames are the same tends to freeze. Use two or more timed segments and say which elements move.
- Example: `The tree leaves are the only strongly animated environmental element. A gust of wind pushes the leaves toward frame right during the first half of the shot...`
- Tag: H3-specific · Evidence: community report
- Sources: [HF #54, oioitff, 2026-08-06 to 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/54); [HF #81, 2026-08-15 / 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/81)

**122.** Combine a storyboard grid or character sheet into one image, say it is only a sequence and composition reference, and say not to draw the grid itself. Remove planning marks such as `[char:…]`, panel numbers and arrows, and forbid split screens.
- Example: `Use the provided 2x3 storyboard grid Image1 only as a sequence and composition reference. Do not render the grid itself.`
- Tag: H3-specific · Evidence: vendor statement, community report
- Sources: [Kōda on X, 2026-08-05](https://x.com/aimikoda/status/2084981128914460730); [HF #71, answer by Asakura, 2026-08-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/71); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md); [MiniMax skill minimalist-product-ad-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md)

**123.** Name every composition picture in the prompt: the opening composition at the head of the first shot, the closing composition on the last shot, and each middle shot's own composition picture.
- Example: `[Shot 1] Opening composition {opening.image}.` / `[Shot 2] Use {s2.image} as the composition guide for this shot.`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [server/src/h3-scene.ts:485-514, 528-529](../../../server/src/h3-scene.ts); [CLAUDE.md:1251-1253](../../../CLAUDE.md); [skills/generate-cut-videos/references/prompt-h3.md:12-14](../../../skills/generate-cut-videos/references/prompt-h3.md); [docs/research/2026-11-25-reference-limits/index.html:363, 782](../../../docs/research/2026-11-25-reference-limits/index.html); [skills/storyboard/references/action-direction.md:80-85](../../../skills/storyboard/references/action-direction.md)

**124.** In hosted reference mode, send the shot's start image as the last `reference_image`. It guides the composition without pinning the first frame, so write each picture's role.
- Example: `Image reference roles:` (heading used in this repo's code)
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [docs/video-models.md:1604-1607, 1618-1619](../../../docs/video-models.md); [server/src/video-image-inputs.ts:329](../../../server/src/video-image-inputs.ts)

**125.** In a close-up whose face reference is only a photo on a plain background, that background can stand in for the room, so check the background of the result.
- Example: `<Subject 3> is the bank counter setting in <Picture 3>, with a wooden service counter, a brass desk lamp and a window on the left.`
- Tag: H3-specific · Evidence: measurement/test · tested in this repo (seen in 3 of 4 takes; no rule yet)
- Sources: [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:71-74, 88](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)

### 9. Parameters (15 items)

**126.** The text is one non-empty string of at most 7,000 characters on the host. References go up to 9 images, 3 videos and 3 audio files, and audio alone cannot be the reference. The gateway scene profile allows 8,000 characters and FastH3 32,000.
- Example: `content: [text, image_url(reference_image)×≤9, video_url(reference_video)×≤3, audio_url(reference_audio)×≤3]`
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [MiniMax docs video-generation](https://platform.minimax.io/docs/guides/video-generation); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3); [docs/research/2026-11-25-reference-limits/index.html:321](../../../docs/research/2026-11-25-reference-limits/index.html); [docs/video-models.md:342, 1068, 1095](../../../docs/video-models.md)

**127.** Length snaps to a 17n+5 frame grid at 24 fps. The range is 107–362 frames, so the shortest clip is about 4.46 s, and the local default of 124 frames is about 5.17 s. Write the action timeline to the real length.
- Example: `"duration": 10` / `numFrames: 294` (= 17 × 17 + 5, 12.25 s)
- Tag: H3-specific · Evidence: vendor statement, host guide · rule only, not rendered
- Sources: [MiniMax docs video-generation-v2-regeneration](https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration); [MiniMax docs local-deploy-h3](https://platform.minimax.io/docs/guides/local-deploy-h3); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3); [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [server/src/genai-scene.ts:22-26, 92](../../../server/src/genai-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:39-45](../../../skills/generate-cut-videos/references/prompt-h3.md); [docs/video-models.md:1092-1093](../../../docs/video-models.md); [skills/_shared/video-routing.md:75](../../../skills/_shared/video-routing.md); [server/src/scene-prompt-profile.ts:51](../../../server/src/scene-prompt-profile.ts); [docs/research/2026-11-25-reference-limits/index.html:201-215](../../../docs/research/2026-11-25-reference-limits/index.html)

**128.** Text-to-video needs an explicit ratio (`adaptive` is refused). In first/last-frame modes the image sets the ratio, and reference mode defaults to `adaptive`.
- Example: `"ratio": "16:9"`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [MiniMax docs local-deploy-h3](https://platform.minimax.io/docs/guides/local-deploy-h3); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3)

**129.** On Max and Max-Turbo, choose `prompt_expansion_mode`: `disabled` for a prompt already written in H3 form, `balanced` (the default) when unsure, and `quality` for a very short one.
- Example: `"extra": {"prompt_expansion_mode": "disabled"}`
- Tag: H3-specific · Evidence: vendor statement, community report · rule only, not rendered
- Sources: [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [ailker on X, 2026-08-28](https://x.com/ailker/status/2093165511920046289); [docs/video-models.md:1543, 1639-1642](../../../docs/video-models.md); [docs/research/2026-11-24-video-model-prompting/README.md:59](../../../docs/research/2026-11-24-video-model-prompting/README.md); [docs/loops/037-model-prompt-guidance/loop.md:63-64](../../../docs/loops/037-model-prompt-guidance/loop.md); [docs/loops/036-prompt-ownership/loop.md:69-70](../../../docs/loops/036-prompt-ownership/loop.md)

**130.** (Predecessor) v1's `prompt_optimizer` rewrites prompts by default, so set it to `false` to keep the wording. The H3 v2 API has no such field.
- Example: `"prompt_optimizer": false`
- Tag: predecessor (Hailuo-2.3, Hailuo-02, Director) · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-t2v](https://platform.minimax.io/docs/api-reference/video-generation-t2v); [MiniMax docs video-generation-s2v](https://platform.minimax.io/docs/api-reference/video-generation-s2v); [MiniMax docs video-generation-t2v](https://platform.minimax.cn/docs/api-reference/video-generation-t2v)

**131.** Decide the format first, then send only the lengths, resolutions and ratios that endpoint accepts. Hosts differ (4–15, 5–15 or 5–10 s); Atlas refused 768P, and leaving the length out gave 8 s.
- Example: `16:9, 10 seconds.` / `15 秒，9:16，2K，AZHEN 万物好价节促销广告。`
- Tag: H3-specific · Evidence: host guide, community report, measurement/test (confirmed by Atlas API errors)
- Sources: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [Replicate](https://replicate.com/minimax/h3); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/); [atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [sspai.com 113121](https://sspai.com/post/113121); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide)

**132.** `generate_audio` is on by default. The vendor's skills use H3's native soundtrack and write music and effects into the prompt.
- Example: `… Sound: kitchen ambience plus the creature's soft electronic hums.` / `"generate_audio": false`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [MiniMax skill brand-promo-video-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/brand-promo-video-generator/SKILL.md); [MiniMax skill minimalist-product-ad-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md); [MiniMax docs video-prompt](https://platform.minimax.io/docs/guides/video-prompt)

**133.** Draft at low resolution and choose there. Fix the seed at 768P (or on a fast variant), then regenerate at 2K with the final prompt Context-IR actually sent and the same references. Local users report that the shot structure holds better at 352–576p.
- Example: `/v2/video_regeneration {content:[{type:text,text:$EXPANDED_PROMPT}, …same references…, {type:video_url, role:base_video}], resolution:"2K"}`
- Tag: H3-specific · Evidence: vendor statement, community report (local reports have many confirmations, no controlled figures) · rule only, not rendered
- Sources: [MiniMax docs video-generation-v2-regeneration](https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md); [MiniMax docs local-deploy-h3](https://platform.minimax.io/docs/guides/local-deploy-h3); [MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [HF #65, TheBobun, 2026-08-08 + 6 confirmations to 2026-09-15](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/65); [HF #64, seeker-ktf, 2026-08-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [skills/generate-cut-videos/SKILL.md:61](../../../skills/generate-cut-videos/SKILL.md); [skills/upscale-video/SKILL.md:22](../../../skills/upscale-video/SKILL.md)

**134.** Changing the canvas size gives a different clip, dialogue included, even with the same seed. Test small, but don't redraw a chosen take at another size; upscale the finished clip, or render at the final size from the start.
- Example: `draft 384x224, seed 42 → keep the take → upscale that file` (not a new render at 1280x720 with seed 42) (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: vendor statement, host guide, measurement/test (stray_dog)
- Sources: [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)

**135.** Before blaming the prompt, check the sampler, steps, text encoder and turbo LoRA. Many report that turbo LoRAs and low step counts hurt dialogue quality, and practitioners prefer 20–50 steps. Japanese dialogue accuracy varied with the combination of encoder and sampler.
- Example: `res_multistep / simple / 50 steps, no turbo LoRA`
- Tag: H3-specific · Evidence: community report, measurement/test (あべちん, 24 runs per encoder, fixed seed)
- Sources: [HF #64, ruukos and rocky533, 2026-08-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [HF #122, Rampart187, 2026-11-03](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/122); [HF #54, oioitff, 2026-08-08](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/54); [note abechin_t](https://note.com/abechin_t/n/n178da748f898); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [arca.live 180916894](https://arca.live/b/aiart/180916894)

**136.** Gateway H3 saves 576×1024 / 1024×576 as the default, uses 736×1280 only when it is chosen explicitly, and then caps the steps at 18.
- Example: `video_plan.args: {numInferenceSteps: 18, referenceImageShortEdge: 2048}` (setting)
- Tag: H3-specific · Evidence: measurement/test · tested in this repo (time and memory measured only, no quality comparison)
- Sources: [skills/_shared/model-settings.md:122-130](../../../skills/_shared/model-settings.md); [skills/_shared/video-routing.md:75](../../../skills/_shared/video-routing.md); [docs/loops/040-speaker-scene-references/loop.md:7, 32](../../../docs/loops/040-speaker-scene-references/loop.md); [docs/video-models.md:107](../../../docs/video-models.md)

**137.** Call the local FastH3 pack with `"stream": true`, a 17k+5 frame count and 8 steps.
- Example: `{"prompt":"The person in <Picture 1> waves. Birds chirp.","referenceImagePaths":["/absolute/character.png"],"width":768,"height":448,"numFrames":124,"seed":2026}`
- Tag: H3-specific · Evidence: measurement/test · tested in this repo (1 smoke take)
- Sources: [docs/fasth3-omni.md:78-86, 103-111](../../../docs/fasth3-omni.md); [docs/video-models.md:1029-1032, 1067-1081](../../../docs/video-models.md); [h3-prompt-structure.md:52-62](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)

**138.** Convert voice samples to 32 kHz mono PCM to match the gateway's encoder, and hash the converted bytes.
- Example: `ffmpeg -i voice.wav -ac 1 -ar 32000 -c:a pcm_s16le voice-32k.wav` (hash `voice-32k.wav`) (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: vendor statement · rule only, not rendered
- Sources: [server/src/h3-scene.ts:153-168, 455](../../../server/src/h3-scene.ts); [docs/video-models.md:342, 1099, 1592](../../../docs/video-models.md); [docs/research/2026-11-25-reference-limits/index.html:825](../../../docs/research/2026-11-25-reference-limits/index.html); [docs/research/2026-12-01-model-voice-continuity/README.md:13](../../../docs/research/2026-12-01-model-voice-continuity/README.md)

**139.** Gateway H3 scenes do not take timed keyframes, end frames, a supplied soundtrack or lines pinned to a frame, so don't plan any of them.
- Example: `scene_inputs_unsupported` (refusal code)
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered
- Sources: [server/src/h3-scene.ts:177-187, 680-681](../../../server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:73](../../../skills/generate-cut-videos/SKILL.md); [docs/research/2026-11-25-reference-limits/index.html:826](../../../docs/research/2026-11-25-reference-limits/index.html); [docs/video-models.md:1566-1572](../../../docs/video-models.md)

**140.** In local ComfyUI, call community trigger embeddings as `embedding:name`.
- Example: `embedding:minimaxh3_bullet_time`
- Tag: H3-specific · Evidence: community report
- Sources: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)

### 10. Negatives and failure avoidance (6 items)

**141.** H3-Base has no negative-prompt input and no guidance value. Host examples and vendor Hub skills append a list of prohibitions to the end of the prompt, based on the observation that otherwise the model adds soft dissolves, made-up lettering and subtitle bars.
- Example: `Negative constraints: No third player, … no split screen, no hard cuts, no random camera shake, no floating body parts, … no unreadable UI, no random letters, … no watermark.`
- Tag: H3-specific · Evidence: vendor statement, host guide, community report (in takuya-andou's 152 clips, text appeared despite the prohibitions)
- Sources: [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3); [diffusers encoders.py](https://github.com/huggingface/diffusers/blob/main/src/diffusers/modular_pipelines/minimax_h3/encoders.py); [MiniMax skill co-op-game-intro-generator/h3-video-prompt-template.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [note taka_friday549](https://note.com/taka_friday549/n/n7585ac978023); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3); [minimaxh3.co.kr video-prompts](https://minimaxh3.co.kr/video-prompts); [elancer.co.kr 1054](https://www.elancer.co.kr/blog/detail/1054)

**142.** Local open weights run at cfg 1, with no negative branch. Write what you want in positive form instead of naming what to forbid. Writing "no cars" produced cars.
- Example: `a pedestrian lane of grey cobblestones with flower planters along the kerb` (instead of `no cars, no asphalt`)
- Tag: H3-specific · Evidence: host guide, community report, measurement/test (2 independent practitioner reports)
- Sources: [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [Civitai article 38141](https://civitai.com/articles/38141); [HF #124](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director)

**143.** Write visible text inside double quotes, spelled exactly in the original language, with when, where and how large it appears, one line at a time. HUD text given no spelling came out garbled, as in 'ETR METNO CITFEP'.
- Example: `A red neon sign reading "营业中" glows above the doorway.`
- Tag: H3-specific · Evidence: vendor statement, community report, measurement/test (Atlas ran 2 official prompts) · rule only, not rendered (a failure where a note's lettering came out wrong was seen in 1 scene)
- Sources: [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide); [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt); [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [MiniMax skill minimalist-product-ad-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/minimalist-product-ad-generator/SKILL.md); [MiniMax blog](https://www.minimax.io/blog/minimax-h3); [comfyui-wiki.com minimax-h3-prompt-writing](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing); [sspai.com 113121](https://sspai.com/post/113121); [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html); [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director); [CLAUDE.md:1240-1251](../../../CLAUDE.md); [skills/_shared/scene-acting.js:233-235](../../../skills/_shared/scene-acting.js); [server/src/h3-scene.ts:572-583, 615-619](../../../server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:69](../../../skills/generate-cut-videos/SKILL.md)

**144.** Take out of the prompt any line that must not be heard or seen. The model read aloud a subtitle line appended to the end of the prompt.
- Example: `字幕：那根手指，她认得。` (Subtitle: "That finger, she recognized it."; the subtitle line that was removed)
- Tag: H3-specific · Evidence: measurement/test (2 renders; after the fix the transcript came back empty)
- Sources: [Besthub article, 2026-11-25](https://www.besthub.dev/articles/one-subtitle-line-ruins-video-minimax-h3-speaks-prompt-text-fix-via-structured-prompts-8feb2ec24e4f); [HF #106, 2026-09-18](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/106)

**145.** For text-led motion graphics, define the text layers first and step through them with times. If they tangle, cut and regenerate.
- Example: `"ONE IDEA.", "ONE MOVE.", "CLEAR RESULT.", "BUILD THE LINK."`
- Tag: H3-specific · Evidence: community report
- Sources: [ailker on X, 2026-08-28](https://x.com/ailker/status/2093165511920046289)

**146.** Give exact counts and say where duplicates are allowed, such as reflections.
- Example: `Exactly one boot in the frame — never two or three, no duplicates in reflections other than the natural floor mirror.`
- Tag: H3-specific · Evidence: host guide
- Sources: [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video)

### 11. Iteration workflow (9 items)

**147.** Rewrite the raw idea in IR form before generating: use the host's H3-Context-IR (`/v2/h3_context_ir`) or an LLM loaded with the official `h3-prompt-writing` skill to expand it, then correct the result. The idea itself can be drafted in your own language.
- Example: `[Shot 1] Live-action, cinematic, a medium-wide shot frames a baker opening the shutters of a small street bakery before sunrise…`
- Tag: H3-specific · Evidence: vendor statement, community report, measurement/test (npaka 3 clips, synth_brain 9 clips, no comparison with hand-written prompts)
- Sources: [HF model card](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/README.md); [HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [MiniMax docs video-generation-v2-h3-context-ir](https://platform.minimax.io/docs/api-reference/video-generation-v2-h3-context-ir); [HF vendor script full-2k-t2va-h3-context-ir.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/full-2k-t2va-h3-context-ir.sh); [HF #83, szczypen, 2026-08-16](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/83); [GitHub #5, OrangeUnknownCat and MeiYi-dev, 2026-08-06](https://github.com/MiniMax-AI/MiniMax-H3/issues/5); [HF #47, cushycrux, 2026-08-04](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/47); [HF #58 (350M-parameter enhancer)](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/58); [GitHub #41 (Omni-Rewriter)](https://github.com/MiniMax-AI/MiniMax-H3/issues/41); [note npaka](https://note.com/npaka/n/n0cbbbc57b488); [ascii.jp 4426043](https://ascii.jp/elem/000/004/426/4426043/); [note synth_brain](https://note.com/synth_brain/n/n2fa662b911c6)

**148.** Iterate on short clips with a fixed seed, changing one variable or one sentence at a time, and deliver at the final length. Check that the output has a video stream and a stereo audio stream, and collect the prompts that worked into a house style guide.
- Example: `pass 1: seed 7, 5 s, "pushes in with small amplitude"` → `pass 2: seed 7, 5 s, "pushes in with large amplitude"` (one phrase changed) (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: host guide, community report
- Sources: [Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [WaveSpeed](https://wavespeed.ai/blog/minimax-h3/how-to-write-minimax-h3-prompts/); [minimax3.com what-is-minimax-h3-hailuo-3](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3); [sspai.com 113121](https://sspai.com/post/113121); [atlascloud.ai minimax-h3-director](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [minimax3.com minimax-h3-first-last-frame](https://minimax3.com/zh/blog/minimax-h3-first-last-frame)

**149.** When a clip drifts (sides swap, the exit goes the wrong way, the lighting flips), first regenerate quoting the reference-anchor sentences verbatim, then shorten the shot to 6 s or less. Switching models or relaxing the request comes after that.
- Example: `[retry 1] H3 prefix + verbatim "Reference Anchors" block; [retry 2] shot ≤6 s, remainder → new adjacent row`
- Tag: H3-specific · Evidence: vendor statement
- Sources: [MiniMax skill 3d-animation-short-generator/fallback-policy.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/fallback-policy.md)

**150.** Rerun only the broken segment, from the saved file of the segment before it, with a new seed or a revised start state. Fill the queue only after seeing the first result.
- Example: `segment 4 broke → rerun segment 4 from the saved segment 3 file with a new seed, or reword its start state; segments 1–3 stay untouched`
- Tag: H3-specific · Evidence: measurement/test (a rule drawn from discarding more than 20 paid results)
- Sources: [Civitai article 38141](https://civitai.com/articles/38141); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)

**151.** Line readings change from take to take, so make 2–3 takes, choose by ear, and keep the chosen one as the next reference.
- Example: `takes 1–3, same prompt → keep take 2's line reading as the next <Audio 1> reference` (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: measurement/test (stray_dog 8 clips)
- Sources: [note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [note highdrama](https://note.com/highdrama/n/nca7d60ac5f8b)

**152.** Transcribe a take's native soundtrack and compare it with the script line by line before choosing the take.
- Example: `script: "오늘도 막차네."` / `take 3 transcript: "오늘도 막차네."` → keep take 3 (illustration written for this study, not a source quote)
- Tag: generic · Evidence: repo rule · rule only, not rendered
- Sources: [skills/generate-cut-videos/SKILL.md:71](../../../skills/generate-cut-videos/SKILL.md); [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:36-37, 65-68](../../../docs/loops/037-model-prompt-guidance/h3-prompt-structure.md); [docs/loops/042-scene-voice/verify-6.md:13](../../../docs/loops/042-scene-voice/verify-6.md)

**153.** Before rewriting a prompt the model ignores, check what actually ran. `--fast fp16_accumulation` lowered reference fidelity, and a host CLI cut the prompt off at a blank line.
- Example: `start ComfyUI without --fast fp16_accumulation; send the prompt as one line with no blank lines` (run settings)
- Tag: H3-specific · Evidence: community report, measurement/test
- Sources: [GitHub #84, 2026-09-28](https://github.com/MiniMax-AI/MiniMax-H3/issues/84); [GitHub #85, 2026-10-05](https://github.com/MiniMax-AI/MiniMax-H3/issues/85); [GitHub #82, 2026-09-23](https://github.com/MiniMax-AI/MiniMax-H3/issues/82); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)

**154.** Check that a revised prompt reaches the actual request. The saved scene prompt is sent as written, and a revision that resends the same request with nothing changed is refused.
- Example: `[Shot 2] Use {s2.image} as the composition guide for this shot. …` (the stored prompt, sent as written)
- Tag: H3-specific · Evidence: repo rule · rule only, not rendered (1 observed failure where a revision take resent the first take's request unchanged)
- Sources: [CLAUDE.md:688, 1252-1255](../../../CLAUDE.md); [server/src/h3-scene.ts:609-621, 641-644](../../../server/src/h3-scene.ts)

**155.** Allow up to five attempts per scene (or part), the first one included. A sixth needs the user's explicit permission.
- Example: `video_approve {planIds:[id], extraAttempt:true, request}` (tool call)
- Tag: generic · Evidence: repo rule · rule only, not rendered
- Sources: [CLAUDE.md:1198-1200](../../../CLAUDE.md); [skills/generate-cut-videos/SKILL.md:94](../../../skills/generate-cut-videos/SKILL.md)

### 12. Other (7 items)

**156.** When a tool auto-translates Korean scene text into English, keep the dialogue untranslated and check that an omitted subject has not turned into the first person.
- Example: `「창가에 앉아 밖을 본다」` → `A woman sits by the window and looks outside.` (not `I sit…`)
- Tag: H3-specific · Evidence: community report
- Sources: [github.com comfyui-Ultra-MiniMax-H3-Prompt](https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt)

**157.** One report says the hosted Hailuo app followed Chinese prose prompts as well as English ones.
- Example: `让模特戴上墨镜走出画面，镜头缓慢推进，配上电子音乐节奏` (Have the model put on sunglasses and walk out of frame; the camera slowly pushes in; electronic music rhythm.)
- Tag: H3-specific · Evidence: community report (the author's subjective comparison)
- Sources: [woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html); [sspai.com 113121](https://sspai.com/post/113121)

**158.** (Predecessor) On early Hailuo in 2024, prompts translated into Chinese were followed better than Japanese ones.
- Example: `一个女孩在雨中的车站等车，镜头缓慢推近。` (A girl waits at a rainy bus stop; the camera slowly pushes in.) (illustration written for this study, not a source quote)
- Tag: predecessor (early Hailuo) · Evidence: community report
- Sources: [note ma_hack_online](https://note.com/ma_hack_online/n/ned109f88d227); [elancer.co.kr 1054](https://www.elancer.co.kr/blog/detail/1054)

**159.** (Predecessor) For Hailuo-02 image-to-video action scenes, a simple description worked better than a long, detailed one.
- Example: `羽毛球场上，两位穿着运动服装的羽毛球运动员正在进行着激烈的双打比赛。` (On a badminton court, two players in sportswear in an intense doubles match.)
- Tag: predecessor (Hailuo-02) · Evidence: measurement/test (302.AI first-generation comparison)
- Sources: [302.ai 302-ai-benchmark-lab-review-on-minimax-hailuo-02](https://302.ai/blog/302-ai-benchmark-lab-review-on-minimax-hailuo-02/)

**160.** (Predecessor) S2V-01 and subject reference pinned identity with one face image and set the scene and lighting through the prompt. H3 replaced this with up to nine references.
- Example: `A girl runs toward the camera and winks with a smile.` + `subject_reference: [{type: character, image: [<face>]}]`
- Tag: predecessor (S2V-01, Hailuo subject reference) · Evidence: vendor statement
- Sources: [MiniMax docs video-generation-s2v](https://platform.minimax.io/docs/api-reference/video-generation-s2v); [ifanr.com 1611808](https://www.ifanr.com/1611808)

**161.** (Predecessor) Hold the character and the shot with consistency phrases ("same woman", "consistent face") and "continuous single take, no cuts".
- Example: `same woman`, `consistent face`, `same character`, `same hairstyle`; `continuous single take, no cuts`
- Tag: predecessor (Hailuo 2.3) · Evidence: community report
- Sources: [elancer.co.kr 1054](https://www.elancer.co.kr/blog/detail/1054)

**162.** Fix a word with the wrong intonation by guiding it with TTS while keeping H3's voice, then re-denoising at sigma 0.73–0.80.
- Example: `sigma_start: 0.76  # re-denoise the mispronounced word, keep H3's voice` (illustration written for this study, not a source quote)
- Tag: H3-specific · Evidence: measurement/test (3 problem words)
- Sources: [note highdrama](https://note.com/highdrama/n/nca7d60ac5f8b)

## Unresolved conflicts between sources

On eight questions the sources recommend different things. None of them has been settled by an A/B measurement under the same conditions.

| Question | One side | The other side | What can be decided now |
|---|---|---|---|
| Cut times: `At MM:SS.mmm` against range labels | The official guide gives `[Shot 1]` no time and writes only `[Shot N] At MM:SS.mmm,` for later shots ([HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)). In StefanK987's 412-clip test, the cuts in 40 six-second clips landed within 0.01–0.13 s of the written time, and the post says "A `[Xs-Ys]` range does not place a cut" ([HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); [Klimentios field notes, HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)). | Host guides write `[2s-4s]` or "Hard cut at 6 seconds", and a vendor Hub skill says to send `[0–2 s]` segment directions "almost verbatim" ([fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [MiniMax skill co-op-game-intro-generator/h3-video-prompt-template.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md)). Klimentios gave two takes as counterexamples that used ranges and still landed within about 0.02 s of the source cuts; there the source video's edit drove the cuts ([Klimentios field notes, linked from HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)). Korean H3 gallery prompts also use ranges such as 「0~7초:」 or "0-4s", but they are translated collections of X posts, not Korean test results ([minimaxh3.co.kr](https://minimaxh3.co.kr/video-prompts); [carat.im](https://carat.im/prompt-gallery/minimax-h3)). | When cut placement matters, use the official clock. The only measurement on the range side is the two counterexample takes. In 6-second clips the dialogue started at 3.1–4.9 s whether `At` said 2.0, 3.2 or 4.4 s ([HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); [HF #96, fengjunwei, 2026-08-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/96)). This repo's gateway path leaves shot times empty and lets the model choose the cuts, but there is no render comparison ([CLAUDE.md:1231-1233](../../../CLAUDE.md); [server/src/h3-scene.ts:43-60, 516-518, 599, 610-614](../../../server/src/h3-scene.ts)). |
| Negatives: cfg 1 against "no …" sentences | The open weights run CFG-distilled weights at cfg 1, so there is no negative branch. ComfyUI says a list of prohibitions adds the unwanted concepts and recommends writing what to show ([docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide); [163.com L3GSFMEA0556LD7I.html](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html)). Two independent reports say "no cars" produced cars ([Civitai article 38141](https://civitai.com/articles/38141); [HF #124](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)). | Host examples and vendor Hub skills append prohibition lists such as "Negative constraints: No third player…" ([MiniMax skill co-op-game-intro-generator/h3-video-prompt-template.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/co-op-game-intro-generator/references/h3-video-prompt-template.md)). Atlas said that without them the model adds soft dissolves, made-up lettering and subtitle bars ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)). | The two claims are about different paths. The cfg 1 claim belongs to local inference; on a host, Context-IR rewrites the prompt. No source compared host results with and without "no X" sentences. In a 152-clip run, text appeared despite the prohibitions ([blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3)). |
| Camera: bracket commands against prose | MiniMax's platform H3 video guide, in both its English and Chinese versions, says to add bracketed instructions such as `[pan]`, `[zoom]` or `[static]` after key descriptions ([MiniMax docs video-generation](https://platform.minimax.io/docs/guides/video-generation); [MiniMax docs video-generation](https://platform.minimaxi.com/docs/guides/video-generation)). | The official HF guide says to write the camera as an action in prose and not to stack labels ([HF base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)). Kapwing writes "Do not treat the older bracketed Director commands as H3's primary camera-control syntax." ([Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/)). The 15 bracket commands are documented for v1 Hailuo-2.3, 02 and Director ([MiniMax docs video-generation-t2v](https://platform.minimax.io/docs/api-reference/video-generation-t2v); [MiniMax docs video-generation-fl2v](https://platform.minimax.io/docs/api-reference/video-generation-fl2v)). | None of the vendor's H3 example prompts uses brackets, and no test compares the two. Use sentences by default. Even the vendor's examples sometimes stack labels, as in "medium wide shot, pushing in slowly" ([HF vendor script reproducible-768p-t2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-t2va-request.sh); [HF vendor script reproducible-768p-fl2va-request.sh](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/scripts/readme/reproducible-768p-fl2va-request.sh)). |
| Prompt language: Chinese against English | The official guide says to write every section in English and to keep only dialogue and on-screen text in the original language ([HF ref guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md)). Japanese and Korean testers write their ideas in their own language and have an LLM produce the English IR ([note npaka](https://note.com/npaka/n/n0cbbbc57b488); [ascii.jp 4426043](https://ascii.jp/elem/000/004/426/4426043/)). | The woshipm author found Chinese prose as good as English in the hosted Hailuo app ([woshipm.com 6438583.html](https://www.woshipm.com/ai/6438583.html)). Another report says early Hailuo in 2024 followed prompts translated into Chinese better than Japanese ones (predecessor model) ([note ma_hack_online](https://note.com/ma_hack_online/n/ned109f88d227)). | The Chinese-side report is a subjective comparison in a hosted app whose expander rewrites the prompt. On the open weights, put original-language dialogue inside an English structure. The model card's 11 languages are a list of dialogue languages and do not support any claim about the language of the prompt body. |
| Minimum length | The model card and the v2 API give 4–15 s, which is 107–362 frames; the shortest clip is about 4.46 s ([MiniMax docs video-generation-v2-regeneration](https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration); [MiniMax docs local-deploy-h3](https://platform.minimax.io/docs/guides/local-deploy-h3)). | The diffusers docs, fal, Runware and Vercel give 5–15 s, and Higgsfield takes one of 5, 10 or 15 s. Atlas accepts only 5–10 s and makes 8 s when the length is left out ([Runware](https://runware.ai/docs/models/minimax-h3/guides/generating-video); [Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [fal](https://fal.ai/learn/devs/minimax-h3-prompting-guide); [Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3); [Vercel AI Gateway](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md)). This repo uses 124–345 frames (5.17–14.375 s) ([server/src/genai-scene.ts:22-26, 92](../../../server/src/genai-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:39-45](../../../skills/generate-cut-videos/references/prompt-h3.md)). | Follow the values of the endpoint you use. Even an API that accepts 4-second requests cannot give exactly 4 s, because of the 17n+5 grid. |
| Mixing keyframes and references | The MiniMax API and Vercel say keyframe mode and reference mode cannot be used in the same request ([MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [diffusers MiniMax H3 docs](https://huggingface.co/docs/diffusers/main/en/api/pipelines/minimax_h3); [Vercel AI Gateway](https://vercel.com/ai-gateway/models/minimax/minimax-h3.md)). On Atlas, sending a first frame together with references silently dropped one input, and the full price was still charged ([atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio)). | Higgsfield says start and end frames can be used together with references ([Higgsfield](https://higgsfield.ai/blog/minimax-h3-higgsfield)). | Choose keyframe mode when the composition must be exact, and reference mode when identity and style matter more. This repo's hosted path sends the start image as the last `reference_image` and does not pin the first frame ([docs/video-models.md:1604-1607, 1618-1619](../../../docs/video-models.md); [server/src/video-image-inputs.ts:329](../../../server/src/video-image-inputs.ts)). |
| Sound generation | The model card and the API give 32 kHz native stereo and `generate_audio` on by default ([MiniMax docs video-generation-v2-create](https://platform.minimax.io/docs/api-reference/video-generation-v2-create); [MiniMax skill brand-promo-video-generator/SKILL.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/brand-promo-video-generator/SKILL.md)). Atlas said the model makes sound even when nothing is written ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)). | Krea wrote that H3 makes no sound and takes sound only as a reference ([Krea](https://www.krea.ai/blog/minimax-h3-what-s-new-benefits-and-6-prompts-to-try-in-2026)). Users reported very quiet ambience under dialogue, a case where every line came out sung, and poor silence ([HF #82](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/82); [GitHub #68](https://github.com/MiniMax-AI/MiniMax-H3/issues/68); [HF #76, rocky533, 2026-09-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [HF #64, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64)). | The vendor documents confirm that the model makes sound. Quality problems are handled by writing each sound layer in its own field with specific sounds and turning off the score in dialogue-led clips. No fix has been reported for lines that come out sung. |
| Low-resolution drafts against seeds that change with size | The vendor says to fix the seed at 768P to choose a take, then regenerate at 2K with the final prompt and the same references ([MiniMax docs video-generation-v2-regeneration](https://platform.minimax.io/docs/api-reference/video-generation-v2-regeneration); [MiniMax skill 3d-animation-short-generator/model-selection.md](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/3d-animation-short-generator/references/model-selection.md)). Local users report that composition holds better at 352–576p and use low-resolution takes as references for high-resolution runs ([HF #65, TheBobun, 2026-08-08 + 6 confirmations to 2026-09-15](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/65); [HF #64, seeker-ktf, 2026-08-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64)). Atlas writes "Iterate at 5 seconds, deliver at 10 or 15." ([Atlas](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide)). | stray_dog said changing the size changes the content even with the same seed. The Japanese docs say a size change alters only the video latent space while the audio latent stays the same, so dialogue fidelity can differ ([note stray_dog0012](https://note.com/stray_dog0012/n/nd9d15a5393e3); [docs.comfy.org minimax-h3-prompt-guide](https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide)). The ComfyUI docs say not to re-render a good take but to upscale the finished clip ([docs.comfy.org](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md)). | The vendor's method is a 2K regeneration that takes the chosen 768P take as its base video, not a fresh render with the same seed, so the two do not collide head-on. Plan on the assumption that rerunning a seed chosen at low resolution at a different size gives a different clip. |

## Known failure modes and reported fixes

Most fixes in this table come from one person or one platform. Don't generalize them beyond the numbers in the sample column.

| Failure | Reported fix | Sample | Sources |
|---|---|---|---|
| A small action finishes in about 1.2 s and the picture freezes | 2–4 timed actions per segment, segments of at least 3 s (item 52) | 1 long take in two styles. Frozen-frame share 30% → 15% (live action) and 13% (cartoon) | [Civitai article 38141, "Seamless long takes with MiniMax H3 on a 12 GB card"](https://civitai.com/articles/38141); [HF #124, LIOSAM007, 2026-11-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124) |
| A loop with identical first and last frames freezes | Two or more timed segments, naming the elements that move (item 121) | The poster's own fix, no figures | [HF #54, oioitff, 2026-08-06 to 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/54); [HF #81, 2026-08-15 / 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/81) |
| Two speakers of the same gender and similar pitch swap voices | Don't put such a pair in one clip (item 87). Keep the lines and references and change only the length by 1–2 s (item 88) | #100 controlled study (fixed seed, ECAPA scoring, int8, turbo LoRA, 224×416), 1 reproduction on the paid version. The length change: 1 practitioner reports 60–70% success | [GitHub #17 (2026-08-09, comments to 2026-10-13)](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100, henriqueimoveis, 2026-11-16](https://github.com/MiniMax-AI/MiniMax-H3/issues/100); [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17) |
| A speaker returning in A→B→A changes voice | Avoid returns. A workaround with a new speaker ID and a duplicated voice file failed in a controlled reproduction | #100: workaround 0/2, voices fully swapped | [GitHub #17 (2026-08-09, comments to 2026-10-13)](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100, henriqueimoveis, 2026-11-16](https://github.com/MiniMax-AI/MiniMax-H3/issues/100) |
| Lines come early | In 6-second clips the dialogue started at 3.1–4.9 s whatever the written time (2.0, 3.2 or 4.4 s); 12-second clips followed loosely. In this repo, 19 s of material in a 14.375 s request made every line come early, and the response was a rule to generate the scene in parts (item 106) | StefanK987's test. This repo: 1 scene, 2 takes, no re-render after the rule | [HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); [HF #96, fengjunwei, 2026-08-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/96); [CLAUDE.md:1235-1247](../../../CLAUDE.md); [server/src/h3-scene.ts:182-198](../../../server/src/h3-scene.ts) |
| Mumbling in wordless moments | Close lines with full stops, give a specific continuous sound, and write "silently" and silence instructions (item 65). Fit the clip length to the amount of speech (item 75) | 1 rule author and 1 confirmation, no figures. The length rule comes from one practitioner's experience over "thousands of shots" | [HF #76, rocky533, 2026-09-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [HF #64, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [malcolmrey's guide, Rules 9 and 32](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md) |
| Unintelligible sound in the first 0.5 s | Trim 50–200 ms from the clip head and crossfade (item 90). One report says it happens less on a 50-step hybrid checkpoint without a turbo LoRA. A MiniMax contributor replied "We have found this problem; the next version will fix it." (translated) | User reports and the vendor's acknowledgement, no figures | [GitHub #51 (Chinese), 2026-08-14, contributor reply 2026-08-21](https://github.com/MiniMax-AI/MiniMax-H3/issues/51); [HF #76 (18 comments), 2026-08-12 to 09-19](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76) |
| Unwanted text and subtitles appear | Take subtitle lines out of the prompt (item 144). Spell visible text exactly (item 143). Prohibitions alone did not stop it (item 141) | Subtitle line: 2 renders, and after the fix the transcript was empty. Spelling: 2 official prompts run by Atlas. Prohibitions: 152 clips | [Besthub article, 2026-11-25](https://www.besthub.dev/articles/one-subtitle-line-ruins-video-minimax-h3-speaks-prompt-text-fix-via-structured-prompts-8feb2ec24e4f); [HF #106, 2026-09-18](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/106); [Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-prompt-guide); [blog.takuya-andou.com minimax-h3](https://blog.takuya-andou.com/entry/minimax-h3) |
| A prop's lettering comes out wrong | Quote the prop's words in the story's language and add a sentence that allows only those words (item 143) | Seen in 1 scene in this repo, no re-render after the rule | [CLAUDE.md:1240-1251](../../../CLAUDE.md); [skills/_shared/scene-acting.js:233-235](../../../skills/_shared/scene-acting.js) |
| Words from the voice reference leak or replay | Declare the reference timbre-only, trim it to the line's length or about 4 s, and use a recording of a different sentence (item 80) | A single community report, 2 Atlas runs, 1 take in this repo | [HF #64, ruukos / seeker-ktf / Kazuon0528 / rocky533, 2026-08-08 to 09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [GitHub #17, nonsense2025 template](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [atlascloud.ai minimax-h3-lip-sync-and-audio](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio); [docs/fasth3-omni.md:41-48](../../../docs/fasth3-omni.md); [server/src/scene-prompt-profile.ts:285](../../../server/src/scene-prompt-profile.ts) |
| Unscripted dialogue comes out in an "unknown language" | Write every line with speaker ID, language tag and exact sentence (item 60) | 1 clip each before and after the fix, ASCII 1 clip | [note taka_friday549](https://note.com/taka_friday549/n/n7585ac978023); [ascii.jp 2](https://ascii.jp/elem/000/004/426/4426043/2/) |

**Some failures have no reported fix.** In a case where every line came out sung, "no singing" had no effect ([GitHub #68](https://github.com/MiniMax-AI/MiniMax-H3/issues/68)). In another, the picture changed to follow what the dialogue said and drifted away from the first frame ([GitHub #81](https://github.com/MiniMax-AI/MiniMax-H3/issues/81)). A test on Higgsfield's "H3.1" ignored snow and breath vapour, pushed a coat through an arm, and produced a third spear from a high angle despite "exactly two spears exist" ([GitHub #82](https://github.com/MiniMax-AI/MiniMax-H3/issues/82)). A wedding ring appeared on a bare-handed character, and a particular character's reference voice was ignored ([GitHub #86](https://github.com/MiniMax-AI/MiniMax-H3/issues/86); [GitHub #105](https://github.com/MiniMax-AI/MiniMax-H3/issues/105)). On limbs and faces collapsing in fast motion, the ryanlee-dev account, which opened MiniMax's license thread, replied "currently being solved systematically" (translated) ([GitHub #74](https://github.com/MiniMax-AI/MiniMax-H3/issues/74); [HF #87](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/87)).

## A working order and template

These steps use only the items with the firmest evidence. The numbers in parentheses are catalog items.

1. Choose the mode and the surface (item 1). On hosted Max or Max-Turbo, if you send a finished prompt like the one below, set `prompt_expansion_mode` to `disabled` (item 129).
2. Set the length. Fit it to the amount of speech (item 75) and check the 17n+5 frame grid (item 127).
3. Open `[Shot 1]` with the style label and the opening framing (item 108), with no time (item 95).
4. Put `At MM:SS.mmm,` on events inside a shot, with 2–4 actions per segment (items 97 and 52).
5. Write the camera by type, amplitude and speed (item 34). Cut only for new information, opening the shot with `[Shot N] At MM:SS.mmm,` (items 95 and 98).
6. Write dialogue as `(S1)` with the voice description outside `<d>`, then `<d>[Korean] …</d>` closed with a full stop, and close the mouth when it ends (items 57–59 and 64–65).
7. Put on-screen text in quotes, spelled exactly (item 143), and add no subtitle lines (item 144).
8. Write sound field by field, with specific sounds (items 67 and 69). With no score, `non_diegetic_music` is `N/A` (item 71).
9. For reference mode, switch to the six sections (item 4) and give every label its job and fidelity mark (items 15, 21 and 32). State that a voice reference supplies only timbre (items 79–80).
10. Fix the seed and change one thing at a time (item 148). Fill the queue only after seeing the first result (item 150), and compare the dialogue with the script by transcription (item 152).

This is a template for a dialogue scene in the base mode (T2VA). It assumes a length of about 8 seconds.

```text
integrated_multimodal_description: [Shot 1] Live-action, cinematic, a medium shot frames a woman in a navy raincoat standing under a bus-stop shelter at dusk, rain streaking past the shelter light. She stands facing the street, her shoulders toward the curb. At 00:00.800, she lowers her umbrella. At 00:02.000, she checks her watch, then looks up the street. The camera pushes in with small amplitude at slow speed. A woman in her thirties with a low, calm voice and a slow pace (S1) says: <d>[Korean] 오늘도 막차네.</d> Exactly as her voice stops, her lips close and she exhales.
[Shot 2] At 00:05.500, the camera cuts to a close-up of the woman from Shot 1 as headlights sweep across her face. She silently steps toward the curb. A sign on the shelter reads "버스 정류장".
overall_soundscape: Steady rain drums on the shelter roof while tyres hiss on the wet road. A bus engine grows louder as the headlights arrive.
non_diegetic_music: N/A
```

What each line follows:

- The start of the first line: style label, opening framing and shot size (items 108 and 36). `[Shot 1]` has no time (item 95).
- "She stands facing the street…": body direction fixed before the camera moves (item 39).
- `At 00:00.800`, `At 00:02.000`: event times inside the shot and 2–4 actions per segment (items 97 and 52).
- "The camera pushes in with small amplitude at slow speed.": camera grammar (item 34).
- "A woman in her thirties with a low, calm voice…": voice identity outside `<d>` (item 58).
- `(S1) says: <d>[Korean] 오늘도 막차네.</d>`: speaker ID, language tag and full stop (items 57, 59 and 65).
- "Exactly as her voice stops, her lips close…": mouth closing after the line (item 64).
- `[Shot 2] At 00:05.500, … the woman from Shot 1`: cut clock and reintroduction (items 95 and 20).
- "She silently steps…": silence instruction (item 65).
- `"버스 정류장"`: on-screen text spelled in the original language (item 143).
- `overall_soundscape`, `non_diegetic_music: N/A`: sound fields and no score (items 67, 69 and 71).

To switch to reference mode, put the body above under `detailed_description` and add `subject_definitions`, `summary` and `retention_analysis` in front of it (item 4). For example: `<Subject 1> is the woman in <Picture 1> …`, `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).` and `<Subject 1> (appears in [Shot 1], [Shot 2]): fully_preserved - …` (items 15, 79 and 32).

## Where this meets the planner's current H3 rules

Three questions stay open where the findings above meet the planner's H3 path. No measurement in this repo settles any of them, and this section does not propose a code change.

- **Shot clocks.** The template above follows the official guide and writes later shots as `[Shot N] At MM:SS.mmm,` (items 95 and 97); the 412-clip test supports that clock. The gateway H3 planner removes shot times: under the owner directive of 2026-12-04 a gateway H3 scene sets only `h3Pacing.seconds` (item 105), and `withoutShotClocks` in [server/src/h3-scene.ts](../../../server/src/h3-scene.ts) strips clock phrases from the composed and the stored prompt. Whether clockless shot paragraphs place cuts less accurately than the official clock is unmeasured.
- **Six sections against the planner's form.** The vendor's reference mode uses six fixed sections (item 4); the planner writes its own form. [Loop 037](../../loops/037-model-prompt-guidance/loop.md) rendered both on local FastH3, one scene with two seeds each: the six-section form passed every axis on both seeds and the planner's form missed the dialogue axis on one. The two prompts differed in more than layout, so the comparison could not rank them ([h3-prompt-structure.md](../../loops/037-model-prompt-guidance/h3-prompt-structure.md)).
- **Prohibitions on cfg 1 weights.** The open weights run at cfg 1 with no negative branch, and item 142 reports that writing "no cars" produced cars. The H3 planner adds a text-policy sentence written as a list of prohibitions. Its default is `VIDEO_TEXT_POLICY`, "Keep the entire video image text-free: no subtitles, captions, dialogue text, typography, letters, logos or watermarks, including during speech." ([skills/_shared/scene-acting.js](../../../skills/_shared/scene-acting.js)); when a prop displays quoted words, a variant that allows only those words takes its place and still lists subtitles, captions, dialogue text, logos and watermarks as forbidden. Nobody has measured whether either sentence brings in the lettering it names.

## License

**The open-weight license names the Republic of Korea as an excluded territory.** LICENSE §I.5 defines the "Excluded Territories" as the European Union, the United Kingdom, the Republic of Korea and the United States of America, and §II grants rights only within the Applicable Territory ([LICENSE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)). The same §II invites people in an excluded territory to contact MiniMax about a license, "which will be granted based on robust controls and guardrails". The license Q&A and the application form give the route ([QA-about-License.md](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/QA-about-License.md); [H3 license application form](https://platform.minimax.io/h3-license)). According to the Q&A, the territorial limit applies only to the open weights, and the hosted API is available globally.

**The revenue threshold is US$20 million a year.** LICENSE §IV.1 requires a separate, prior written authorization from MiniMax when commercial products and services generate more than US$20,000,000 in yearly revenue, and the application form also asks about "annual revenue in excess of US$20,000,000?". Neither document has a US$1 million threshold. §IV.2 requires a commercial product or service that uses H3 to display "MiniMax H3" prominently on its user interface.

**The territorial limit covers outputs too.** LICENSE §V.4: "You may not use, reproduce, modify, distribute, or display the MiniMax H3 Works or any of their Outputs or results outside the Applicable Territory."

Community sources gave the Korean exclusion a lot of attention. The PyTorchKR post put "단, 한국 사용 금지" (but no use in Korea) in its title and quoted the license's definition of the excluded territories ([PyTorchKR](https://discuss.pytorch.kr/t/minimax-33b-h3/11523)). ASCII.jp reported that H3 can be used in Japan, but that in the EU, UK, Korea and US even showing the results requires an application to MiniMax ([ASCII.jp](https://ascii.jp/elem/000/004/426/4426043/4/)). §V.4 above is the clause in the license itself that covers results.

This section is a reading of the documents, not legal advice.

## Limits of this research

- **Some sources could not be reached.** Reddit returned HTTP 403 to every request, so the only Reddit material is second-hand, quoted through HN and HF discussions. For arca.live only search snippets were seen, and Naver and YouTube could not be opened.
- **Some quotes passed through a summarizing tool.** The RITS and SCMP articles and the titles of a few host pages were seen only as search summaries, and the notes mark them as such. Most quotes from the fal guide were not re-fetched and checked against the original wording, and the Chinese quotes are sentences returned by a summarizing fetch tool, so they were not matched character by character against the originals. Quotes from the official guides, the model card, the API documentation and the Japanese sources were checked against downloaded originals.
- **Most techniques have no A/B measurement.** Where there is a measurement, it comes from one person, one scene, a few clips, a particular build (int8, turbo LoRA, low resolution) or a particular host (Atlas). The official guides describe the Context-IR output format; they are not tests of user prompts.
- **No Korean-language report tested Korean dialogue.** Korean sources repeat that Korean is among the 11 languages, and nearly all hands-on tests were in Japanese.
- **This repo has made few renders.** Four local FastH3 takes, one smoke take and two gateway takes of a doorstep scene are all there is, and nothing was ever rendered on hosted MiniMax H3. The other repo items are rules drawn from observed failures, or rules with no render.
- **Dates and names differ between sources.** The announcement (July 31), the weight release (August 2–3) and the host dates (July 30) are different events, and whether "Hailuo 3.0" is an official vendor marketing name could not be confirmed.

## Conclusion

Writing an H3 prompt is in effect doing Context-IR's job. The model was trained on long, structured captions, and the vendor guides specify that format. With the open weights a person or an LLM produces the format directly; on a host, the first decision is whether to leave it to the expander or turn the expander off. Most camera and style advice rests on vendor and host statements. Measurement has piled up in three places: time (the cut clock, action density), voice (speaker pairs, reference length) and text (subtitle lines, spelling). H3's failures cluster in the same three places.

Two rows of the conflict table are unmeasured in this repo: whether gateway H3's clockless shot paragraphs place cuts less accurately than the official `At MM:SS.mmm` clock, and whether a "no X" prohibition list changes the result on the hosted path. The six-section against planner-form comparison on FastH3 could not rank the two forms on two seeds; a conclusion needs the same scene run on more seeds.

## Notes

The study was built from these seven research notes:

- [official_guides.md](notes/official_guides.md): the two prompt-writing guides in the `docs/` folder of the Hugging Face model repository (base and full-reference), read in full, with the model card for framing.
- [vendor_card_repo_api.md](notes/vendor_card_repo_api.md): the vendor's other primary sources: the HF model card and request scripts, the GitHub repository and its Hub skills, the release blog, the MiniMax open-platform API docs and the diffusers integration.
- [hosting_providers.md](notes/hosting_providers.md): prompt guides, model pages and example prompts from third-party platforms that host or resell H3.
- [english_community.md](notes/english_community.md): English-language community practice from GitHub issues, Hugging Face discussions, X posts, Hacker News, Civitai and community rulebooks and field notes.
- [chinese_sources.md](notes/chinese_sources.md): Chinese-language sources, both pages written for a Chinese audience and Chinese localizations of third-party pages.
- [korean_japanese_sources.md](notes/korean_japanese_sources.md): Korean- and Japanese-language sources on H3 and its Hailuo predecessors.
- [repo_tested_evidence.md](notes/repo_tested_evidence.md): what this repository tested or recorded itself, across gateway H3, hosted MiniMax H3 and local FastH3.
