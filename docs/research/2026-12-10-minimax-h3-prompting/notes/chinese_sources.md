# Chinese-language sources on prompting MiniMax H3 (海螺 / Hailuo) — technique records

Research date: 2026-12-10. 40 technique records (R01–R40) sit under the key question they answer.

Reading notes for the report writer:
- **Quotes.** Every quote below is as relayed by the web-fetch tool. Where a page's summary came back in English or without a quoted sentence, the quote field says "verbatim not captured; paraphrase of fetch summary". No Chinese was back-translated from an English summary.
- **Source provenance.** There are two kinds of Chinese source.
  - *Chinese-origin* pages, written for a Chinese audience: 少数派 sspai (田威AI), 人人都是产品经理 woshipm (西门吹雪), 网易号 163 (阿真Irene), CSDN (小名空鵼), IT之家 ithome, 爱范儿 ifanr, 302.AI blog, and MiniMax's own Chinese API reference (platform.minimaxi.com, which redirects to platform.minimax.cn).
  - *zh localizations of third-party pages*: docs.comfy.org/zh (Comfy Org), comfyui-wiki.com/zh, atlascloud.ai/zh (Atlas Cloud blog), and minimax3.com/zh. minimax3.com's footer states it is "独立运营的第三方 AI 创作平台，与 MiniMax 或 Hailuo 无隶属、授权或运营关系" (an independent third party, not affiliated with MiniMax or Hailuo).
  - These localizations probably overlap with English-language research. Dedupe against it.
- **Vendor relays.** "Vendor statement (relayed by X)" means the page restates MiniMax's official H3 prompt guide (`VIDEO_PROMPT_WRITING_GUIDE_base_en.md` / `_ref_en.md`, or the `h3-prompt-writing` skill). I did not open those original guide files.
- **Surface.** Each model tag names the surface the evidence comes from:
  - *hosted*: the Hailuo AI web app or the MiniMax / partner API.
  - *open weights*: the Hugging Face checkpoints, typically run in ComfyUI.
  - The HF card says a context-rewriting stage (H3-Context-IR) sits in front of the model. That stage is not open-sourced (see Model identity), which matters for the conflicts noted below.

## Model identity: Chinese name(s), release date, relationship to 海螺/Hailuo

### Takeaway
MiniMax (稀宇科技) released H3 on 2026-07-31 as a "全模态" (omni-modal) audio-video model and opened its weights on Hugging Face around 2026-08-03. It is offered through the 海螺AI (Hailuo AI) web app. Fetched Chinese pages use "MiniMax H3" in their text. "海螺3" appears only on the third-party site minimax3.com. MiniMax's own Chinese API reference did not list H3 when fetched.

### Cited Findings
- **HF model card** (undated). The model is MiniMax-H3, a 33B dense Transformer. It produces 4–15 s of video at 24 FPS, with the short side defaulting to 768 px; 2K output comes from H3-Regenerate-2K. Audio is native stereo at 32 kHz. Modes are T2VA, FL2VA (0–2 frame images) and Ref2VA (up to 9 images, 3 videos and 3 audio clips, 12 files in total). The card links to the Hailuo AI web app (hailuoai.com for CN, hailuoai.video/tools/minimax-h3 for global), states "Stable support for 11 languages" including Chinese, and says "H3-Context-IR is critical to the quality of the final output." — [HF MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3)
- **IT之家, 2026-07-31** (潞源).
  - 稀宇科技 released H3 as a 全模态 model: "支持对文本、图像、视频、声音组成的多模态上下文的统一理解能力" (unified understanding of text, image, video and sound context). It supports 15 s at 2K and V2V 动作迁移 (V2V motion transfer).
  - 2K is not produced by a super-resolution module: "而是使用 H3 基础模型对自己的低分辨率结果进行 in-context 的重新生成" (the base model regenerates its own low-resolution result in context).
  - Weights were promised "in the coming days". The article does not use "海螺3" and gives no prompt guidance. — [ithome](https://www.ithome.com/0/983/957.htm)
- **woshipm, 2026-08-01** (西门吹雪). Titled "MiniMax H3上手：用1/3价格把海报变成15秒动态广告，但开源还没兑现". The author tested H3 through the 海螺AI web app (hailuoai.com) and found no H3 repo on HF at press time. — [woshipm](https://www.woshipm.com/ai/6438583.html)
- **163, 2026-08-04** (阿真Irene). Quotes "MiniMax H3 最低可以做到 0.23 元/秒" (as low as ¥0.23/s), says MiniMax Hub desktop gave 3 free H3 generations, and states the weights are open. — [163](https://www.163.com/dy/article/L3GSFMEA0556LD7I.html)
- **CSDN, 2026-08-12** (小名空鵼). Says the model was open-sourced on 2026-08-03. H3-Context-IR is "不开源" (not open-sourced) and relies on a multi-stage workflow with hosted models. H3-Regenerate-2K is not yet open. On attention: "首版开源仅提供全注意力推理，稀疏版本后续更新发布" (the first release has full attention only; sparse comes later). The article uses no "海螺" name. — [CSDN](https://damodev.csdn.net/6aa3d009caa31c02abbf03e2.html)
- **minimax3.com, 2026-08-05** (third party). "海螺3 是 MiniMax 7 月 31 日发布的 AI 视频模型，官方名字叫 MiniMax H3。" ("海螺3" is the model MiniMax released on 31 July; its official name is MiniMax H3.) It reports weights on HF on 8-03 and ComfyUI support the same day. — [minimax3.com](https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3)
- **Atlas Cloud zh, 2026-08-21.** Calls the 2K lip drift "海螺 AI 唇形同步失同步", which ties H3 to the 海螺 AI brand in third-party usage. — [Atlas Cloud](https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy)
- **comfyui-wiki zh** (undated). Says MiniMax published the official prompt-writing skill in the MiniMax-H3 repo on 2026-08-09/10. — [comfyui-wiki](https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing)
- **MiniMax Chinese API reference** (platform.minimaxi.com, redirected to platform.minimax.cn; fetched 2026-12-10). The T2V page lists only MiniMax-Hailuo-2.3, MiniMax-Hailuo-02, T2V-01-Director and T2V-01. No H3 appears. — [platform.minimax.cn T2V](https://platform.minimax.cn/docs/api-reference/video-generation-t2v)

### Inferences
- H3 is the successor in MiniMax's video line, sold inside the 海螺AI product. The fetched evidence shows only that H3 is offered through the Hailuo app. "海螺3" is a community name, not a name MiniMax's pages were seen using.
- Hosted H3 and open-weight H3 probably differ in one key way. Presumably, hosted requests pass through H3-Context-IR, which is not open-sourced; no fetched page says so outright. If so, open-weight users must hand-write the structured prompt that the IR would otherwise produce.

### Gaps
- No MiniMax 官方公众号 post or Chinese press release was reached. The fetched official Chinese docs did not list H3, and the official Chinese video prompt guide (`platform.minimax.cn/docs/guides/prompt/video-prompt-guide`) returned 404.
- "H3 Max" appears only in third-party titles, such as minimax3.com's related-article blurb "同价、快 35 倍，但没有 2K" (same price, 35× faster, but no 2K). Its relation to H3 is unverified.

## What prompt formulas (提示词公式/结构) do Chinese sources recommend for H3?

### Takeaway
Two families appear.
- **Official structured format** (as relayed by Comfy docs and comfyui-wiki; surface not stated). Three fields for base modes and six sections for omni-reference, with fixed field names, order and timing notation.
- **Natural-language checklist** (hosted app). Chinese practitioners write prose that covers subject, action, place/time, camera, light, sound and end frame.

A third-party Chinese guide says the six-section template is not mandatory API syntax.

### Cited Findings

**R01**
- Technique: For base modes (T2VA/I2VA/FL2VA/L2VA), write three fixed fields in order: `integrated_multimodal_description`, `overall_soundscape`, `non_diegetic_music`. Image modes start with a keyframe-alignment line, then a blank line.
- Topic category: structure/format
- Example prompt fragment: `integrated_multimodal_description: [Shot 1] ...` / `overall_soundscape: ...` / `non_diegetic_music: ...`. For I2VA the first line aligns the image "at 0.00 seconds"; FL2VA aligns the first frame at 0.00 and the last frame at its `S.SS` mark.
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: Verbatim not captured; paraphrase of fetch summary: the prompt is "结构化的，而非自由形式的" (structured, not free-form), and field names, section order and time marks must follow the official guide.
- Model tag: H3-specific (official guide format; surface not stated)
- Evidence type: Vendor statement (relayed by comfyui-wiki and Comfy docs, both undated; original guide not opened)

**R02**
- Technique: For omni-reference (Ref2VA/R2V), use six fixed sections: `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music`.
  - Tags are `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>`, numbered separately per category and written with a space before the number.
  - `summary` opens with bracketed task types joined by " + ".
- Topic category: structure/format
- Example prompt fragment: "[reference generation + audio reference] Create a 12-second cinematic interior scene in which <Subject 1> enters <Subject 2>..." The six task types are keyframe completion, reference generation, video editing, video continuation, audio reuse and audio reference.
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide (2026-08-11)
- Verbatim quote: Quoted example: "[reference generation + audio reference] Create a 12-second cinematic interior scene in which <Subject 1> enters <Subject 2>..."
- Model tag: H3-specific (official guide format; surface not stated)
- Evidence type: Vendor statement (relayed by comfyui-wiki and minimax3.com, a third party)

**R03**
- Technique: Treat the six-section template as a production checklist rather than required syntax. The hosted API accepts natural language, so simple jobs can drop sections.
- Topic category: structure/format
- Example prompt fragment: (no fragment; the advice is to keep sections only where assets are many)
- Source URL: https://minimax3.com/zh/blog/minimax-h3-prompt-guide (2026-08-11)
- Verbatim quote: "六段结构确实好用。" (The six-part structure is genuinely useful.) / "它不是 API 的强制语法。" (It is not mandatory API syntax.)
- Model tag: H3-specific (hosted API)
- Evidence type: Community anecdote (third-party site minimax3.com, citing official examples). **Conflicts with R01**: comfyui-wiki says the model expects exact field names and order. See the language section's Inferences for a possible reconciliation.

**R04**
- Technique: For natural-language prompts, cover a fixed checklist: subject, action, place and time, camera, light, sound, and end frame. Inside each shot keep this order: framing, subject position, one main action, visible state change, camera movement, then sound and dialogue.
- Topic category: structure/format
- Example prompt fragment: sspai's five-part checklist is timeline, camera movement, scene content, style/color, and reference-material notes.
- Source URL: https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3 (2026-08-05) ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide (2026-08-11) ; https://sspai.com/post/113121 (2026-08-05)
- Verbatim quote: Verbatim not captured; paraphrase of fetch summaries: the seven elements are 主体、动作、地点与时间、镜头、光线、声音、结尾画面. The per-shot order is framing → subject position → one main action → visible state change → camera move → sound and dialogue.
- Model tag: H3-specific (hosted app/API)
- Evidence type: Community anecdote (third-party guide; sspai practitioner)

**R05**
- Technique: Budget the prompt length. Ref2VA `detailed_description` runs about 350–500 English words for generation tasks, and when dialogue is dense, complete lines take priority. The hosted cap is about 7,000 characters, but overlong prompts lose focus.
- Topic category: structure/format
- Example prompt fragment: (no fragment) A tester's ~6,200-字 prompt produced two 2K clips, with no quality assessment given.
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3 ; https://www.woshipm.com/ai/6438583.html (2026-08-01)
- Verbatim quote: Verbatim not captured; paraphrase: "约 350–500 个英文单词，对白密集时优先保证完整台词" (comfyui-wiki summary). minimax3.com says the prompt limit is 7,000 characters but longer prompts make the model miss the point.
- Model tag: H3-specific (word budget: official guide format, surface not stated; 7,000-char cap reported for hosted)
- Evidence type: Vendor statement (relayed by comfyui-wiki) plus community anecdote

**R06**
- Technique: Write the picture and the sound as separate passages rather than one blended sentence.
- Topic category: structure/format
- Example prompt fragment: "镜头从产品特写缓慢拉远" / "音频：轻快的电子鼓点，配合产品出现的音效强调" ("Camera slowly pulls back from the product close-up" / "Audio: light electronic drumbeat, with a sound accent when the product appears").
- Source URL: https://www.woshipm.com/ai/6438583.html ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director (2026-08-29)
- Verbatim quote: "分开写 H3 对音频的理解准确率明显更高" (written separately, H3's understanding of the audio is clearly more accurate). Atlas lists as a failure: "主体、镜头、场景和声音被混在一个复杂的句子里。" (subject, camera, scene and sound mixed in one complex sentence).
- Model tag: H3-specific (hosted)
- Evidence type: Community anecdote (woshipm author's own test, no controlled comparison). The official format also splits ambient sound and music into their own fields, while dialogue stays inside the shot (R01, R34).

### Inferences
- The strict-field format and the natural-language checklist cover the same content. They may differ in who builds the structure: the author when writing the official format directly, or, presumably, Context-IR when a hosted app takes plain prose. No fetched page confirms the hosted rewriting.

### Gaps
- No Chinese source compared structured and natural-language prompts on the same hosted request.

## Camera language (运镜) and shot sizes (景别)

### Takeaway
For H3, Chinese-language sources relay the official camera grammar: motion type + amplitude (small/large) + speed (slow/fast), written into the action sentence. Shot size is plain words in the shot description, with no vocabulary of its own. Practitioners advise one camera move per clip with a stated end frame. The bracket commands (`[推进]` etc.) are documented only for the predecessors Hailuo-02/2.3/Director.

### Cited Findings

**R07**
- Technique: Write each camera move as type + amplitude + speed, inside the action sentence rather than stacked at its end.
  - Amplitude takes only small/large and speed only slow/fast; omit both when the default (medium, normal) is wanted.
  - Zoom changes focal length with the body fixed; Push In/Pull Out moves the body.
  - Framing (中景/远景, "medium-wide shot", "close-up") goes in the shot description, since the vocabulary has no angle or distance parameter.
- Topic category: camera
- Example prompt fragment: `The camera pushes in with small amplitude at slow speed toward the letter in her hands.` The listed types are Zoom In/Out, Push In/Pull Out, Pan, Truck, Tilt, Pedestal, Arc Shot, Tracking Shot, Static Shot, Shake, POV and Roll.
- Source URL: https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide (undated) ; https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing
- Verbatim quote: `The camera pushes in with small amplitude at slow speed toward the letter in her hands.` (official-style example). Comfy (zh) summary: "运动写进动作句，不要堆在句尾" (write the move into the action sentence; don't pile it at the end), relayed as a summary.
- Model tag: H3-specific (official guide format; surface not stated)
- Evidence type: Vendor statement (relayed by Comfy docs and comfyui-wiki)

**R08**
- Technique: Give each clip one shot, one camera move, one visible action and one end frame. Name the move's direction, its speed, what must stay stable, and the final framing. Ending on a hold such as 定格 (freeze) stops the camera wandering.
- Topic category: camera
- Example prompt fragment: sspai's Chinese camera verbs are 环绕 (orbit), 推近 (push in), 拉远 (pull out) and 跟随 (follow), with 定格 at the end.
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director (2026-08-29) ; https://sspai.com/post/113121 (2026-08-05)
- Verbatim quote: "一个镜头。一个镜头运动。一个可见的动作。一个结束帧。" (One shot. One camera move. One visible action. One end frame.) / "命名一个镜头运动、它的方向、速度、必须保持稳定的部分以及最终构图". Failures: "创作者要求在 5 秒的片段内进行 3 次镜头运动。" and "提示从未指定最终帧，因此镜头不断游走。" (no end frame given, so the camera keeps wandering).
- Model tag: H3-specific (Atlas Cloud hosted API: T2V, R2V and I2V tests)
- Evidence type: Tested (Atlas Cloud, three illustrative clips, no pass rates) plus community anecdote (sspai)

**R09**
- Technique: Limit risky moves. A slow push-in can deform a face or product, so keep its shape stable with no zoom jumps. Cap a small orbit at 90° and keep it slow.
- Topic category: camera
- Example prompt fragment: Constructed, not from source: "small orbit, maximum 90 degrees, slow speed; keep the product shape stable, no zoom jumps"
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director
- Verbatim quote: Push-in row: "面部或产品几何可能变形" (face or product geometry may deform). Orbit row: "最大 90 度，慢速" (max 90°, slow).
- Model tag: H3-specific (Atlas Cloud hosted API)
- Evidence type: Community anecdote (Atlas Cloud table, presented as guidance to test, not measured)

**R10**
- Technique: (Predecessor) Use bracket camera commands, of which there are 15. Several commands in one bracket act at the same time (no more than 3 recommended). Commands in sequence act in order. Natural language also works, but the standard commands respond more accurately.
- Topic category: camera
- Example prompt fragment: `[左摇,上升]` (pan left + pedestal up, simultaneous); `"...[推进], 然后...[拉远]"` (push in, then pull out). The full set: [左移] [右移] [左摇] [右摇] [推进] [拉远] [上升] [下降] [上摇] [下摇] [变焦推近] [变焦拉远] [晃动] [跟随] [固定].
- Source URL: https://platform.minimax.cn/docs/api-reference/video-generation-t2v (redirect from platform.minimaxi.com; fetched 2026-12-10)
- Verbatim quote: "组合运镜: 同一组 [] 内的多个指令会同时生效，如 [左摇,上升]，建议组合不超过 3 个" / "自然语言: 也支持通过自然语言描述运镜，但使用标准指令能获得更准确的响应"
- Model tag: Predecessor (MiniMax-Hailuo-2.3, MiniMax-Hailuo-02, T2V-01-Director). Not documented for H3.
- Evidence type: Vendor statement (MiniMax official Chinese API docs)

**R11**
- Technique: (Predecessor) Turn off the API's automatic prompt rewriting (`prompt_optimizer: false`) when exact control matters.
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment: `"prompt_optimizer": false`
- Source URL: https://platform.minimax.cn/docs/api-reference/video-generation-t2v
- Verbatim quote: "是否自动优化 `prompt`，默认为 `true`。设为 `false` 可进行更精确的控制" (whether to auto-optimize the prompt, default true; set false for more precise control)
- Model tag: Predecessor (Hailuo-2.3/02/T2V-01 family API)
- Evidence type: Vendor statement (MiniMax official Chinese API docs)

### Inferences
- The H3 vocabulary keeps the predecessor's move set but drops the bracket tokens for English sentences with amplitude and speed qualifiers. Whether hosted H3 still parses `[推进]`-style tokens was not found in any source.

### Gaps
- No Chinese source tested bracket commands against natural language on H3. Atlas's director article says explicitly that it does not compare them.
- No shot-size (景别) vocabulary for H3 was found beyond plain words in the shot description.

## Multi-shot (多镜头/分镜) writing and pacing

### Takeaway
Label shots `[Shot N]`. Shot 1 starts at 0 with no timestamp, and each later shot gets a single increasing start time. Cut only when new information enters. Plan one main action per short shot, about 2–5 shots in 15 s, and tie beats to timed sound cues.

### Cited Findings

**R12**
- Technique: Label shots `[Shot N]`. Shot 1 has no timestamp. Each later shot opens with one strictly increasing start time inside the clip length, never a range. A timestamp marks when the shot starts, not how long an action lasts. On the hosted app, several 分镜 descriptions can be submitted at once and come back as one coherent multi-shot clip.
- Topic category: multi-shot & pacing
- Example prompt fragment: `[Shot 2] At 00:03.500, the camera cuts to...`
- Source URL: https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://www.woshipm.com/ai/6438583.html
- Verbatim quote: "时间戳表示新镜头从什么时候开始，不是动作要持续多久。" (A timestamp says when the new shot starts, not how long the action lasts.) Example: `[Shot 2] At 00:03.500, the camera cuts to...`
- Model tag: H3-specific (format: official guide, surface not stated; multi-分镜 submission: hosted app)
- Evidence type: Vendor statement (relayed by Comfy docs) plus community anecdote (woshipm)

**R13**
- Technique: Cut only to bring in new information (subject, space, state, viewpoint, time).
  - A change of distance or a slight angle change stays in the same shot and becomes a camera move.
  - Use cut verbs ("the camera cuts to", "the shot transitions to"). Use dissolves, fades or wipes only when explicitly wanted.
  - In single-shot tasks, remove "cuts to" wording to avoid unwanted cuts.
- Topic category: multi-shot & pacing
- Example prompt fragment: "the camera cuts to..." / "the shot transitions to...". sspai, by contrast, adds 黑屏渐入/淡出黑屏 (fade in from / out to black) at the ends for a cinematic feel, while 163 bans them mid-clip: "中间不黑屏、不硬切、不新增人物" (no black frames, no hard cuts, no new people in the middle).
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-first-last-frame (2026-08-20) ; https://sspai.com/post/113121 ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html
- Verbatim quote: "每次切换必须引入新信息（主体、空间、状态、视角、时间）。" (Every cut must introduce new information.) / "只有距离或轻微角度变化时，保持同一镜头，用运镜完成。" (For only a distance or slight angle change, keep the same shot and use a camera move.)
- Model tag: H3-specific (official guide format, surface not stated; hosted examples)
- Evidence type: Vendor statement (relayed by comfyui-wiki and Comfy docs) plus community anecdote (sspai, 163)

**R14**
- Technique: Keep pacing sparse.
  - Put one main action in each short shot and split complex events across shots.
  - sspai splits 15 s into 3–5 timecoded segments with no gaps or overlaps; gaps or overlaps cause jump cuts or blank frames.
  - Atlas suggests at most 2–3 shots in 10–15 s.
- Topic category: multi-shot & pacing
- Example prompt fragment: Constructed, not from source: "0–3 s: …; 3–7 s: …; 7–11 s: …; 11–15 s: …" (illustrates sspai's 3–5 segment plan)
- Source URL: https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://sspai.com/post/113121 ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director
- Verbatim quote: "一个短镜头只放一个主要动作。复杂事件拆镜头。" (One main action per short shot. Split complex events into shots.) / "在 10 到 15 秒内最多 2 到 3 个镜头" (at most 2–3 shots in 10–15 s)
- Model tag: H3-specific (hosted)
- Evidence type: Community anecdote (minimax3, sspai, Atlas Cloud)

**R15**
- Technique: Write time anchors and sound beats into the prompt so cuts and moves land on them, and time fast transitions explicitly.
- Topic category: multi-shot & pacing
- Example prompt fragment: "低频鼓点在第 3 秒敲响，画面随节奏推进到角色特写。" (A low drum hits at second 3, and the picture pushes in to the character close-up on the beat.) / "用整整 1 秒快速切换 10 种强差异视觉风格" (spend exactly 1 second cycling through 10 strongly different visual styles)
- Source URL: https://sspai.com/post/113121 ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html (2026-08-04)
- Verbatim quote: "低频鼓点在第 3 秒敲响，画面随节奏推进到角色特写。"
- Model tag: H3-specific (hosted app)
- Evidence type: Community anecdote (sspai author's 15 s anime opener; 163 author's ad tests)

### Inferences
- Official shot timing (single start times) and community timecode ranges ("0–3 s") differ in form. The ranges come from hosted natural-language users; the single start times come from the official guide as relayed. Whether hosted H3 treats them differently was not tested.

### Gaps
- No Chinese source measured how closely H3 follows written cut times.

## Subject reference (主体参考), multi-reference binding, editing and first/last frame (首尾帧)

### Takeaway
State each reference's job and what it must not carry over. Name the exact features to keep, and prefer few, sharp references. Order the references when order matters, and edit by naming the one thing to change. For first/last frame, pick compatible images first, then write the intermediate path.

### Cited Findings

**R16**
- Technique: State each reference's role, what it contributes, what it must not bring in, and the shot where it applies. Reference order can also set event order.
  - On a multi-panel reference sheet, give the sheet its own `<Picture N>` and point to the specific panel.
  - Don't write a bare "参考这张图" (reference this image), and don't use one asset for everything.
- Topic category: subject & reference binding
- Example prompt fragment:
  - "参考视频用于提取剪辑节奏和转场风格，不要直接复制画面。" (Use the reference video only for edit rhythm and transition style; don't copy its picture.)
  - "严格按照图 1、图 2、图 3、图 4、图 5 的顺序出现。" (Appear strictly in the order of images 1–5.)
  - "严格参考 Image 1 至 Image 9，生成一条 15 秒、9:16 竖版的复古电脑换装编辑器视频。"
- Source URL: https://sspai.com/post/113121 ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://www.woshipm.com/ai/6438583.html
- Verbatim quote: "API 角色负责把素材传进去；提示词标签负责说明每份素材提供什么、不能带入什么，以及在哪个镜头生效。" (API roles carry the files in; prompt tags say what each asset provides, what it must not bring in, and in which shot it applies.) woshipm: product image + brand color card + reference video + music together gave "一致性远高于单独参考某一类素材" (consistency far higher than referencing one kind of asset alone).
- Model tag: H3-specific (hosted app/API; panel pointing from open-weight docs)
- Evidence type: Community anecdote (sspai, 163 and woshipm tests) plus vendor statement (relayed by Comfy docs)

**R17**
- Technique: In `retention_analysis`, label how much each reference is kept and name the exact features to keep (face, hair, clothing, body proportions).
  - Visual labels: `fully_preserved`, `partially_preserved`, `attribute_transfer`, `weak_reference`.
  - Audio labels: `fully_copy`, `partially_copy`, `reference`, `weak_reference`.
  - Retention analysis describes only what is kept: no lines, lyrics or `(Sx)`.
- Topic category: subject & reference binding
- Example prompt fragment: "<Subject 1>: face, hairstyle, clothing and body proportions fully_preserved from <Picture 1>" (constructed from the label set)
- Source URL: https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: Verbatim not captured; paraphrase: the article stresses naming the exact features to keep, such as face, hair, clothing and body proportions. Comfy (zh) summary: "只描述参考保留了什么，不写台词、歌词或 `(Sx)`。"
- Model tag: H3-specific (Ref2VA; official guide format, surface not stated)
- Evidence type: Vendor statement (relayed by Comfy docs and comfyui-wiki) plus community anecdote (third-party guide minimax3.com)

**R18**
- Technique: Use few, sharp references.
  - One clear face beats five conflicting ones, and loading every slot creates conflicting signals, so start with 2–3 inputs.
  - Split identity and setting across two images (one character, one environment) to avoid style contamination.
  - A blurry reference produces a blurry result.
- Topic category: subject & reference binding
- Example prompt fragment: "保持其面部特征和服装不变" (keep her facial features and outfit unchanged) — sspai's two-reference identity lock
- Source URL: https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3 ; https://sspai.com/post/113121 ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://www.woshipm.com/ai/6438583.html
- Verbatim quote: "传一张清楚的，比传五张互相打架的强。" (One clear upload beats five that fight each other.) / "垃圾进，垃圾出" (garbage in, garbage out). woshipm: with character references, multi-shot consistency was "极好" (excellent), while text-only was "还是看运气" (still luck).
- Model tag: H3-specific (hosted)
- Evidence type: Community anecdote. 163 attributes a soft background in its lemon-tea test to a blurry upload, an author judgement.

**R19**
- Technique: Add explicit "keep unchanged" lock clauses for what must not move: identity, UI, camera position, on-screen text.
- Topic category: subject & reference binding
- Example prompt fragment: "固定机位，完整保留 DRESS.EXE 窗口" (fixed camera position; keep the DRESS.EXE window fully intact) / "保持其面部特征和服装不变"
- Source URL: https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://sspai.com/post/113121
- Verbatim quote: "固定机位，完整保留 DRESS.EXE 窗口"
- Model tag: H3-specific (hosted)
- Evidence type: Community anecdote (163 and sspai authors' outputs)

**R20**
- Technique: Use a reference video or a rough motion path for motion and rhythm only, and state the transfer target. Referencing a whole video when you need one gesture carries over the performer, background, camera and sound.
- Topic category: motion & physics
- Example prompt fragment: "<Subject 3> is the slow walk-and-sit motion from <Video 1>, transferred to <Subject 1>." sspai also used a rough After Effects motion path as the reference; the model applied its rhythm to a still.
- Source URL: https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://sspai.com/post/113121
- Verbatim quote: "<Subject 3> is the slow walk-and-sit motion from <Video 1>, transferred to <Subject 1>."
- Model tag: H3-specific (Ref2VA, hosted)
- Evidence type: Community anecdote (third-party guide minimax3.com; sspai citing X posts)

**R21**
- Technique: Edit an existing clip by naming the single element to change and stating that everything else stays the same, instead of regenerating. The woshipm author reports about two rounds.
- Topic category: iteration workflow
- Example prompt fragment: "把背景换成暖灰色，保持人物不变" (change the background to warm grey, keep the person unchanged) / "将原视频中的主要人物替换为参考图中的年轻男性，保持…其他所有内容不变。" (replace the main person with the young man in the reference image, keeping everything else unchanged)
- Source URL: https://www.woshipm.com/ai/6438583.html ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html
- Verbatim quote: "一般两轮能修到位" (usually fixed in two rounds)
- Model tag: H3-specific (hosted video editing)
- Evidence type: Community anecdote (authors' own tests)

**R22**
- Technique: (FL2VA) Choose both frames before writing. Keep subject, camera position and lighting consistent, and confirm a physical path exists between them. For product reveals, keep the label visible in the closing frame. Frames that differ in camera, room or person give the model no route, so it dissolves.
- Topic category: image/first-frame
- Example prompt fragment: Before/after shot with the same object and the same camera position.
- Source URL: https://minimax3.com/zh/blog/minimax-h3-first-last-frame (2026-08-20)
- Verbatim quote: Verbatim not captured; paraphrase of fetch summary: if the frames differ in camera, room or person, the model has no route and tends to dissolve.
- Model tag: H3-specific (FL2VA)
- Evidence type: Community anecdote (third-party guide)

**R23**
- Technique: (FL2VA) Open with the alignment line, then write the change as a path: opening state, observable intermediate states, differences narrowing, closing state.
  - Restate clothing, colours and key props in the motion sentence so they don't drift.
  - Keep a single shot unless a cut is clearly needed; 6–10 s suits one change.
- Topic category: image/first-frame
- Example prompt fragment:
  - "Picture 2 (from Shot N) aligns with the S.SS-second mark of the target video."
  - "[Shot 1] <风格>, <Picture 1 里有什么>, matching the position, framing, and lighting established by Picture 1. … Toward the end of the shot the differences narrow until …"
- Source URL: https://minimax3.com/zh/blog/minimax-h3-first-last-frame
- Verbatim quote: Good middle beat: "两只手把盖子直直提起来放到一边，然后收回去，纸巾散开露出瓶子" (two hands lift the lid straight up, set it aside, withdraw; the tissue parts to reveal the bottle). Weak version: "盒子打开露出产品" (the box opens to reveal the product).
- Model tag: H3-specific (FL2VA)
- Evidence type: Community anecdote (third-party guide)

**R24**
- Technique: (Predecessor) Subject reference from a single image. The image fixes identity; the prompt sets scene, lighting, clothing, expression, action and the camera's start and end.
- Topic category: subject & reference binding
- Example prompt fragment: "山谷的空地中，主人公站在巨龙前，长发随风飘动。镜头逐渐拉升，捕捉主人公转身看向远方的动作，巨龙的翅膀展开，吹动主人公的头发和她的裙摆，画面最终以俯拍收尾" (in a valley clearing the protagonist stands before a dragon… the camera rises… ending on a top-down shot)
- Source URL: https://www.ifanr.com/1611808 (2025-01-10)
- Verbatim quote: "既有图生视频的准确，又有文生视频的自由。" (the accuracy of image-to-video with the freedom of text-to-video)
- Model tag: Predecessor (海螺AI 主体参考 on S2V-01)
- Evidence type: Vendor statement (MiniMax showcase relayed by ifanr; curated examples)

### Inferences
- Across Chinese practitioners, the strongest consistency lever on hosted H3 is clean, role-labelled reference images. Text-only identity is described as luck.

### Gaps
- No Chinese source tested how many reference images degrade identity, or compared one face reference against a face plus full-body sheet.

## Dialogue, lip sync (口型/对白), voice timbre reference (音色参考) and audio

### Takeaway
The official grammar uses stable speaker IDs `(S1)`, a voice profile at first appearance, and `<d>[Language] line</d>` for each spoken line.
- **Off-screen and cut-spanning speech.** Fixed phrases cover off-screen voiceover (lips closed) and speech that runs across a cut or is cut off.
- **Chinese dialogue (Atlas tests).** Keep it to about 3.2–3.3 Chinese characters per second, end every line with 。 or ！, and disambiguate polyphones.
- **Timbre references.** A timbre-only reference must speak different words from the target line.

### Cited Findings

**R25**
- Technique: Give every speaking character a stable ID, `(S1)`, `(S2)`, or `(S1,S2)` for simultaneous speech, and give silent characters none.
  - At first appearance, state character type, age, gender, on/off-screen, pitch, timbre, speech rate and accent. Accent goes in the description, not the language tag.
  - With several speakers and audio references, bind each line to a visible action, not a timecode.
- Topic category: dialogue & audio
- Example prompt fragment: `(S2) answers in a low cockney voice`
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: `(S2) answers in a low cockney voice`. The multi-speaker warning is verbatim not captured; Comfy (zh) summary: "多说话人配合音频参考时容易错配，应绑定可见动作而非时间码。"
- Model tag: H3-specific (official guide format, surface not stated; Atlas Cloud used the same grammar through a hosted partner API)
- Evidence type: Vendor statement (relayed by Comfy docs and comfyui-wiki)

**R26**
- Technique: Put each line inside `<d>` with only a language tag and the original words, never in quotation marks. Speaker ID, action and delivery go outside the tag.
  - Keep `, . ? !`, drop decorative repeats and emoji, and use ellipses sparingly.
  - Put one end mark before `</d>`, and mark inaudible words `[unclear]`.
  - To change the spoken language, change only the tag.
- Topic category: dialogue & audio
- Example prompt fragment: `<Subject 1> (S1) says in a low, tired voice, <d>[Chinese] 我还以为雨停了。</d>` (I thought the rain had stopped.)
- Source URL: https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio (2026-08-17)
- Verbatim quote: "台词使用 `<d>`，不要用引号。" (Use `<d>` for lines, not quotes.) / "更改对白标记内的语言标签，从`<d>[English] ...</d>`改为`<d>[Japanese] ...</d>`，然后重新运行相同的提示词即可。" (Change only the language tag and rerun; Atlas observed the mouth shapes change accordingly.)
- Model tag: H3-specific (official guide format; language switch tested on Atlas Cloud's hosted API)
- Evidence type: Vendor statement (relayed by Comfy docs) plus tested (Atlas Cloud, language-switch run)

**R27**
- Technique: Use fixed phrases for special speech.
  - Narration is "says in an off-screen voiceover", with the on-screen character's lips stated as closed.
  - A line spanning a cut is wrapped in `<scenetrans>` at both ends.
  - A line cut off by the end of the clip is marked `<cutoff>`.
- Topic category: dialogue & audio
- Example prompt fragment: Constructed, not from source: "(S1) says in an off-screen voiceover, <d>[Chinese] …</d>; the girl on screen keeps her lips closed."
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: "says in an off-screen voiceover" (required phrase, per comfyui-wiki summary)
- Model tag: H3-specific (official guide format; surface not stated)
- Evidence type: Vendor statement (relayed by comfyui-wiki and Comfy docs)

**R28**
- Technique: Cap Chinese dialogue density at about 15–17 characters for 5 s, 30–34 for 10 s and 45–50 for 15 s (about 3.2–3.3 chars/s). Overruns truncate the last syllable, cut a breath mid-sentence, or drift in pitch and sync.
- Topic category: dialogue & audio
- Example prompt fragment: Constructed, not from source: a 5 s clip carrying one 15-character sentence. Atlas's own sample line is in R29.
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy (2026-08-21, Kishi)
- Verbatim quote: "5 秒 | 15–17 个字符 | 3.2 字符/秒 | 最后一个词音频截断" / "保持严格低于 3.5 个中文字符/秒的节奏阈值。"
- Model tag: H3-specific (Atlas Cloud hosted API)
- Evidence type: Tested (Atlas Cloud, five scenarios, mostly single takes). The article contradicts itself (3.5 vs 3.2–3.3 chars/s), and its "~83%" overall accuracy has no stated method.

**R29**
- Technique: Punctuate Chinese dialogue acoustically and disambiguate readings.
  - Use 「，」 for a short pause and 「……」 for a longer breath, and end every block with 。 or ！.
  - Use two-character compounds for polyphones: 重新 not 重, 步行 or 行长 not 行.
  - Add pinyin in parentheses after place names.
  - Separate the visual instruction from the spoken text.
- Topic category: dialogue & audio
- Example prompt fragment: `[Visual: A woman in a red jacket speaking in a lit office.] Dialogue: "重庆（Chóngqìng）的商业银行，今天暂停营业！我们必须，重新构建项目计划。"`
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy
- Verbatim quote: "用明确的句号（。）或感叹号（！）结束每个对话块。如果终端字符未加标点，通常会导致音频解码器丢弃最后一个音节。" (End each dialogue block with 。 or ！; an unpunctuated final character often gets its last syllable dropped.)
- Model tag: H3-specific (Atlas Cloud hosted API)
- Evidence type: Tested (Atlas Cloud, small sample). The quoted-dialogue form here differs from the official `<d>` grammar (R26); the source does not compare the two.

**R30**
- Technique: Set up and check lip sync.
  - Start from a base image whose mouth is slightly open mid-speech.
  - Check sync again after 2K regeneration, where Atlas saw 2–4 frames of drift against the 768p draft.
  - Expect weak, retry-hungry lip sync on non-human faces.
- Topic category: dialogue & audio
- Example prompt fragment: Constructed, not from source: first frame shows a woman mid-word, lips slightly parted (image preparation, not prompt text)
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-chinese-dialogue-accuracy
- Verbatim quote: "嘴巴必须微张，处于说话中间，这样第一帧就已经看起来是在说话" (the mouth must be slightly open, mid-speech, so the first frame already looks like talking) / "面部关键点跟踪可能相对于原生 32kHz 立体声音轨漂移 2 到 4 帧。" / "MiniMax H3 在非人类面部上显示不一致的唇形同步触发。"
- Model tag: H3-specific (Atlas Cloud hosted API, I2V and Ref2VA)
- Evidence type: Tested (Atlas Cloud, small sample)

**R31**
- Technique: Declare what an audio reference is for.
  - **Timbre only.** Label it `reference` (task type "audio reference"), write the new lines in `<d>`, and state that only the timbre is used and its words are not reused (Atlas's instruction, paraphrased; its exact Chinese wording was not confirmed). The reference clip must say different words from the target lines, or the model may copy the clip.
  - **Reuse.** Label a kept recording `fully_copy` (task type "audio reuse") and refer to it as `<Audio N>` without inventing an `(Sx)` speaker.
  - Audio cannot be sent alone; include at least one image or video.
- Topic category: dialogue & audio
- Example prompt fragment: Constructed, not from source: "<Audio 1> provides only the timbre of (S1): a low, magnetic, slightly slow male voice — reference; do not reuse its words. (S1) says <d>[Chinese] …</d>"
- Source URL: https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio
- Verbatim quote: "参考音频必须说与你想要在视频中出现的句子不同的句子。" (The reference audio must say a different sentence from the one you want in the video.) / "至少需要一张图片或一个视频（仅音频不允许）。" (At least one image or video is required; audio alone is not allowed.)
- Model tag: H3-specific (Ref2VA; official guide format plus Atlas Cloud hosted API tests)
- Evidence type: Tested (Atlas Cloud, two runs with and without a 6.19 s reference) plus vendor statement (relayed by Comfy docs)

**R32**
- Technique: Keep ambient sound and score in their own fields and describe them concretely.
  - `overall_soundscape`: 1–4 sentences of ambience, action sounds and non-verbal voice. No dialogue or music, and `N/A` only for total silence.
  - `non_diegetic_music`: 1–3 sentences of instrumentation, tempo, rhythm and dynamics, without abstract mood words.
  - To get no voices, fill both fields explicitly.
- Topic category: dialogue & audio
- Example prompt fragment: "rain on glass, a fridge hum, a mug click" (instead of "cinematic ambient sound")
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide
- Verbatim quote: Verbatim not captured; paraphrase of comfyui-wiki summary: "仅描述背景音乐的配器、速度、节奏和力度，避免抽象情绪词".
- Model tag: H3-specific (official guide format, surface not stated; also used in Atlas Cloud API tests)
- Evidence type: Vendor statement (relayed by comfyui-wiki and Comfy docs)

### Inferences
- For Chinese lines, the official `<d>[Chinese]…</d>` grammar and Atlas's punctuation and density rules can be combined. Atlas's rules concern the text inside the line, and the grammar concerns where the line sits.

### Gaps
- woshipm says digital-human lip sync is good but long-dialogue consistency "还需要更多测试验证" (needs more testing). No Chinese source measured lip sync over more than single takes.
- No Chinese source compared timbre fidelity with and without a voice reference by listening tests.

## Common failures and fixes (崩脸, 变形, 字幕/文字, 动作僵硬, 镜头不听话), negatives and iteration

### Takeaway
Reported failures and their fixes:
- **Face or product deformation on push-ins** — keep the move slow and small and state what stays stable (R09).
- **Camera drift and unwanted zoom** — use one move and state the end frame.
- **Tiny on-screen text breaks** — request clear lettering and keep words short.
- **Dissolves in first/last-frame clips** — write the intermediate path.
- **Overloaded references** — use fewer, sharper ones.

Iterate by changing one sentence or element at a time. Whether to write negative clauses is contested.

### Cited Findings

**R33**
- Technique: Prefer positive description over a list of bans. On open weights the guider runs at cfg 1 with no negative branch, and a ban list introduces the banned concepts. Hosted users report success with short negative constraints, such as no black frames, no hard cuts, no new people, or no zoom and orbit.
- Topic category: negatives & failure avoidance
- Example prompt fragment: Positive (constructed, not from source): "the camera holds a fixed position". Hosted negative examples: "中间不黑屏、不硬切、不新增人物" (163). Atlas's retry banned zoom, orbit and jump cuts.
- Source URL: https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director
- Verbatim quote: "`BasicGuider` 以 `cfg` 1 运行，没有负面分支。" (BasicGuider runs at cfg 1 with no negative branch.) — Comfy Org's statement, not MiniMax's.
- Model tag: H3-specific (conflict by surface: open weights/ComfyUI vs hosted)
- Evidence type: Vendor statement (Comfy Org, tooling vendor) contradicted by community anecdote (163, Atlas Cloud)

**R34**
- Technique: Make on-screen text legible.
  - Quote the exact words in their original language inside English double quotes, and ask for clear, sharp lettering with font style and colour.
  - Very small text still breaks; Atlas suggests adding the copy in the edit instead.
- Topic category: negatives & failure avoidance
- Example prompt fragment: `"营业中"` (Open), placed in double quotes; "字体清晰锐利，边缘无模糊" (lettering clear and sharp, no blurred edges)
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://sspai.com/post/113121 ; https://www.woshipm.com/ai/6438583.html ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director
- Verbatim quote: "特别小的字还是会崩" (very small text still breaks) / "字体清晰锐利，边缘无模糊"
- Model tag: H3-specific (hosted; quoting rule from the official guide)
- Evidence type: Community anecdote (woshipm, sspai) plus vendor statement (relayed by comfyui-wiki)

**R35**
- Technique: Replace vague quality words with executable specifics.
  - "电影感" (cinematic) is not a shot, and "4K" is a resolution parameter, not a prompt word.
  - "高级感" (premium feel) is too loose.
  - Combine 2–3 concrete style tags with concrete colour and lighting references.
- Topic category: style & lighting
- Example prompt fragment: "新海诚式光影" (Makoto Shinkai-style light), "赛璐珞着色" (cel shading)
- Source URL: https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3 ; https://sspai.com/post/113121
- Verbatim quote: "新海诚式光影" / "赛璐珞着色" (sspai style examples). minimax3.com: "电影感""4K" are words the model cannot execute (paraphrase of fetch summary).
- Model tag: H3-specific (hosted)
- Evidence type: Community anecdote

**R36**
- Technique: Iterate narrowly.
  - When a take is off, rewrite only the failing sentence rather than the whole prompt.
  - Change one element per retry; for drift or over-zoom, change only the camera constraint.
  - Upscale a take you like rather than re-rendering it on a new canvas.
- Topic category: iteration workflow
- Example prompt fragment: (process, no fragment)
- Source URL: https://minimax3.com/zh/blog/what-is-minimax-h3-hailuo-3 ; https://sspai.com/post/113121 ; https://www.atlascloud.ai/zh/blog/tips/minimax-h3-director ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-first-last-frame
- Verbatim quote: "如果过度变焦或漂移，只更改镜头约束。" (If it over-zooms or drifts, change only the camera constraint.) / "已经满意的一版不要重渲：把成片放大，而不是换一块新画布重跑。" (Don't re-render a version you're happy with; upscale it instead of rerunning on a new canvas.)
- Model tag: H3-specific (hosted; the upscale advice is open weights/ComfyUI)
- Evidence type: Community anecdote plus tooling-vendor statement (Comfy Org)

**R37**
- Technique: Set duration, ratio and canvas deliberately.
  - **Atlas Cloud's hosted API** (observed there; not confirmed for MiniMax's own API): always pass `duration` (the default is 8 s), use `ratio`, not `aspect_ratio`, and send audio as `data:audio/mp3`. Sending a first-frame image together with references made that API silently drop one input and still bill in full.
  - **Hosted app:** write the length and ratio into the prompt ("15 秒、9:16 竖版").
  - **Open weights:** frame counts snap to 17k+5 at 24 fps (default 124 ≈ 5 s). The native 16:9 canvas is 1344×768, with sides in multiples of 32. A larger R2V canvas keeps subjects more consistent, and the same prompt and seed change dialogue and adherence across canvas sizes.
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment: "15 秒，9:16，2K，AZHEN 万物好价节促销广告。" (15 s, 9:16, 2K, promo ad)
- Source URL: https://www.atlascloud.ai/zh/blog/tips/minimax-h3-lip-sync-and-audio ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://sspai.com/post/113121 ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: "时长滑块默认为8，所以需要移动它" (the duration slider defaults to 8, so move it) / "15 秒，9:16，2K，AZHEN 万物好价节促销广告。"
- Model tag: H3-specific (Atlas Cloud API, hosted app and open weights; surfaces differ)
- Evidence type: Tested (Atlas Cloud API errors) plus community anecdote (163) plus tooling-vendor statement (Comfy Org)

**R38**
- Technique: (Predecessor) For image-to-video action scenes, a simple description worked better than a long, detailed prompt. Expect weak control of quantity and degree (splash size against water depth, swing force against shuttle speed).
- Topic category: motion & physics
- Example prompt fragment: "羽毛球场上，两位穿着运动服装的羽毛球运动员正在进行着激烈的双打比赛。" (On a badminton court, two players in sportswear in an intense doubles match.)
- Source URL: https://302.ai/blog/302-ai-benchmark-lab-review-on-minimax-hailuo-02/ (2025-06-28)
- Verbatim quote: Prompt quoted above is verbatim. The "simple description beats long prompt" tip is verbatim not captured; paraphrase of fetch summary.
- Model tag: Predecessor (MiniMax-Hailuo-02)
- Evidence type: Tested (302.AI team, first generation kept, compared with Seedance 1.0 pro and Veo 3-Pro)

### Inferences
- The negatives conflict is probably about the surface. Hosted requests presumably pass through Context-IR (inferred from the HF card and CSDN; not stated by either), which could turn a ban into positive wording. Open-weight prompts reach a cfg-1 model directly. No fetched source states this reconciliation.

### Gaps
- No Chinese source covered 崩脸 (face collapse) or 动作僵硬 (stiff motion) specifically for H3. woshipm reports none, and the only quality complaint is "某些需要超强张力的镜头，表现没有 Seedance 效果好" (some high-tension shots fall short of Seedance).
- No 知乎, B站, 小红书 or WeChat 公众号 page on H3 failures was reached; the searches surfaced none.

## Should H3 prompts be written in Chinese or English?

### Takeaway
The official structure (as relayed) is English. Dialogue stays in its own language inside `<d>[Language]`, and on-screen text stays in its original language inside English double quotes. Chinese practitioners using the hosted Hailuo app report that Chinese natural-language prompts follow instructions and render text as well as English, but none ran a controlled comparison.

### Cited Findings

**R39**
- Technique: Write the structured prompt in English, keeping dialogue and on-screen text in their original language: dialogue in `<d>[Chinese] …</d>`, sign text in English double quotes.
- Topic category: other
- Example prompt fragment: Constructed around source fragments: `The shop sign reads "营业中".` (the quoted `"营业中"` is comfyui-wiki's example) / `(S1) says <d>[Chinese] 我还以为雨停了。</d>` (adapted from minimax3.com's example in R26)
- Source URL: https://comfyui-wiki.com/zh/tutorial/advanced/video/minimax/minimax-h3-prompt-writing ; https://docs.comfy.org/zh/tutorials/video/minimax/minimax-h3-prompt-guide ; https://minimax3.com/zh/blog/minimax-h3-prompt-guide
- Verbatim quote: Verbatim not captured; paraphrase of comfyui-wiki summary: "提示词以英文撰写。屏幕文字保留原文并用英文双引号括起" (prompts are written in English; on-screen text kept in original and wrapped in English double quotes). minimax3.com: the language tag helps avoid language-guessing errors.
- Model tag: H3-specific (official guide format; surface not stated)
- Evidence type: Vendor statement (relayed by comfyui-wiki and Comfy docs)

**R40**
- Technique: On the hosted Hailuo app, write prompts in plain Chinese. Practitioners report instruction-following and text rendering on par with English, and Japanese prompts also produced good output.
- Topic category: other
- Example prompt fragment: "让模特戴上墨镜走出画面，镜头缓慢推进，配上电子音乐节奏" (Have the model put on sunglasses and walk out of frame; the camera slowly pushes in; electronic music rhythm.)
- Source URL: https://www.woshipm.com/ai/6438583.html (2026-08-01) ; https://www.163.com/dy/article/L3GSFMEA0556LD7I.html ; https://sspai.com/post/113121
- Verbatim quote: "实测中文提示词的指令遵循准确率和文字渲染效果都不输英文" (in testing, Chinese prompts are no worse than English for instruction-following accuracy and text rendering)
- Model tag: H3-specific (hosted Hailuo app)
- Evidence type: Community anecdote (woshipm author's subjective test, no side-by-side). **Conflicts with R39**, see Inferences.

### Inferences
- A plausible reconciliation is the surface again. The HF card calls H3-Context-IR "critical", and it is not open-sourced (CSDN). If, as presumed, it rewrites hosted Chinese prose into the English structured form, hosted-app users can write Chinese, while anyone writing the official structure directly (for example on open weights, where no IR is released) should write it in English. No fetched source states this.
- The HF card's "stable support for 11 languages" covers dialogue languages. It is not evidence that the prompt body can be Chinese.

### Gaps
- No controlled Chinese-vs-English prompt comparison on H3 was found in any Chinese source.
- The official guide files (`VIDEO_PROMPT_WRITING_GUIDE_base_en.md`, `_ref_en.md`) were not opened, and no official Chinese edition was found. The tixiaolu.com Hailuo tutorial timed out.
- 知乎, B站, 小红书 and 公众号 yielded no reachable H3 prompting pages. The only B站 hit was a generic 漫剧 camera-prompt list (cv44342661), which was not opened.
