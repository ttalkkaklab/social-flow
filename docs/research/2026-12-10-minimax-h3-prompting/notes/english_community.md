# MiniMax H3 video prompting — English-language community practice (as of 2026-12-10)

Scope note. The richest reachable community sources were the model's own GitHub issues (all 87 issue/PR titles listed via the GitHub API; about 20 issue threads read with their comments), Hugging Face discussions on the model page (133 total; all non-PR titles listed; about 28 threads read via the HF API, some long comments truncated), X posts and X articles (read via a public embed API), a Hacker News thread, Civitai articles, and long community rulebooks/field notes on GitHub and HF datasets. Reddit refused every fetch (HTTP 403, and the search tool's Reddit domain filter is blocked), so no Reddit thread was read directly; YouTube transcripts and Discord were not reached. H3-specific material was plentiful, so no predecessor (Hailuo 02 etc.) records were needed. Several reports are in Chinese on the same English-language repos; they are translated and marked. About a third of the records rest mainly on three practitioner documents: Civitai article 38141 (undated; its companion HF post is 2026-11-05), malcolmrey's rulebook (updated August 2026) and Klimentios' field notes (2026-11-08).

Record format: each numbered record (R1–R39, numbered once across the whole file) has Technique / Category / Example fragment / Source / Verbatim quote / Model tag / Evidence. Fragments marked "illustrative" are composed by me from the source's rule, not quoted. Quotes are copied from the raw text (API/raw downloads), typos included.

## 1. Which prompt structures and phrasings do practitioners report as reliable for H3?

### Takeaway
Practitioners who get reliable results either (a) let an LLM loaded with MiniMax's official prompt-writing skills expand their idea into the official structured form (three English fields, `[Shot N] At MM:SS.mmm` cuts, `<d>` dialogue), or (b) on hosted endpoints that run their own prompt expander, write plain prose that spells out every line, its timing and delivery. The best measured finding is that the `At MM:SS.mmm,` clock places cuts and in-shot events far better than `[Xs-Ys]` ranges, which many creators still use.

### Cited Findings

#### Naming and dates
- Names in use: "MiniMax H3" / "MiniMax-H3" (repos, HF, ComfyUI), "Hailuo 3" / "Hailuo 3.0" / "Minimax Hailuo H3" (consumer app and creator posts), "H3 Max" (a hosted variant offered on fal, also named on Pollo and Picsart pages in search results; a fal team member wrote "Before we launched H3 Max on fal, we ran thousands of generations", 2026-08-28; its relation to the open H3 weights is not established in the sources read) — [ailker on X](https://x.com/ailker/status/2093165511920046289); [itsphotogptai on X, 2026-08-04](https://x.com/itsphotogptai/status/2084603317368578366); [Kapwing](https://www.kapwing.com/resources/how-to-prompt-minimax-h3-hailuo-3-0-a-guide-for-ai-video-creators/).
- Local-community checkpoint names: FL2VA (first/last-frame + text), Ref2VA (full reference), "pruned int8 convrot" builds, community "hybrid fl2va/ref2va" merges and Turbo LoRAs — [GitHub #85](https://github.com/MiniMax-AI/MiniMax-H3/issues/85); [HF discussion #76](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76).
- Timeline: news coverage reports the announcement on 2026-07-31 and the Hugging Face weights on 2026-08-03 — [RITS/NYU Shanghai](https://rits.shanghai.nyu.edu/ai/minimax-releases-h3-2k-video-with-native-audio-open-weights-promised/); [SCMP](https://www.scmp.com/tech/article/3362540/video-ai-minimax-challenges-bytedance-low-price-open-weights-new-h3-model) (both seen only through a search summary). Consistent with that, the MiniMax staff license thread on HF opened 2026-08-03 ([HF #12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/12)) and the first GitHub issues are dated 2026-08-06 ([GitHub #5](https://github.com/MiniMax-AI/MiniMax-H3/issues/5)). An Apple Silicon port reached the HN front page on 2026-08-11 ([HN](https://hn.svelte.dev/item/49252179)).
- "H3.1" is contradictory: a 2026-09-23 issue says its tests used "Model: H3.1, accessed via the Higgsfield platform" ([GitHub #82](https://github.com/MiniMax-AI/MiniMax-H3/issues/82)), but on 2026-11-18 a user was still asking MiniMax for an "ETA for H3.1" ([HF #129](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/129)). "H3 Flex" appears only as a thread title ([HF #121](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/121)).

#### Technique records

**R1**
- Technique: Expand a raw idea into the official structured prompt with a strong LLM loaded with MiniMax's published prompt-writing skills (a stand-in for the hosted H3-Context-IR prompt enhancer); raw one-line prompts on open weights adhere poorly.
- Category: structure/format
- Example fragment (illustrative): `integrated_multimodal_description: [Shot 1] Live-action, cinematic, a medium shot of ... [Shot 2] At 00:04.500, the camera cuts to ... overall_soundscape: ... non_diegetic_music: N/A`
- Source: [HF #83, szczypen, 2026-08-16](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/83); [GitHub #5, OrangeUnknownCat and MeiYi-dev, 2026-08-06](https://github.com/MiniMax-AI/MiniMax-H3/issues/5); community I2VA system prompt in [HF #47, cushycrux, 2026-08-04](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/47); community expanders [HF #58 (350M-parameter enhancer)](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/58) and [GitHub #41 (Omni-Rewriter)](https://github.com/MiniMax-AI/MiniMax-H3/issues/41)
- Quote: "Best whan you can do for free right now is just use good flagship llm, fill it with your idea and provide skills ... I never got bad prompt adherence following this method." / "theeir API version uses a prompt enhancer." / "i crafted a system prompt and it worked, i was wrong, H3 is really a capable model."
- Model tag: H3-specific
- Evidence: community anecdote (several users; the GitHub #5 reporter reversed a "fake weights" complaint after writing a system prompt). Same-seed raw-vs-expanded examples are published by Omni-Rewriter but are not a measured comparison.

**R2**
- Technique: Put nothing in the prompt that should not be heard or seen. A leftover subtitle/caption line or an abstract sound description was voiced as speech; removing it, rewriting sounds as concrete physical sounds and using the official three English fields gave clean audio.
- Category: negatives & failure avoidance
- Example fragment: before: prompt ending with the subtitle line `字幕：那根手指，她认得。` (the article's gloss: "Subtitle: That finger, she recognizes."); after (illustrative): `overall_soundscape: Cart wheels rattle over stone, then a door creaks shut.`
- Source: [Besthub article, 2026-11-25](https://www.besthub.dev/articles/one-subtitle-line-ruins-video-minimax-h3-speaks-prompt-text-fix-via-structured-prompts-8feb2ec24e4f) (only the public preview was readable; full text behind sign-in). Related: a Chinese-language report that characters "读提示词" (read the prompt aloud) and "莫名其妙展示字幕" (show subtitles for no reason) — [HF #106, 2026-09-18](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/106)
- Quote: the subtitle line "字幕：那根手指，她认得。" came back in speech-to-text as "车轮声突然变清晰，其他声音袁双认得"; after the fix, "Transcription came back empty."
- Model tag: H3-specific (Chinese-language prompt, local Mac Studio run)
- Evidence: tested (Besthub author, 2 renders, same references and settings, only the prompt changed)

**R3**
- Technique: Place cuts with the official clock form `[Shot N] At MM:SS.mmm, the camera cuts to …`; do not use `[Xs-Ys]` ranges or `00:02.000–00:04.000` lines. Treat the time as a target, not a frame-exact edit.
- Category: multi-shot & pacing
- Example fragment: `[Shot 2] At 00:01.500, the camera cuts to a static wide shot of a photographic darkroom lit only by a red safelight...`
- Source: [HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132) (412 text-to-video clips, scripted scoring); agreeing small A/B in [Klimentios field notes, HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md); one-sample check in [stuubzzz.studio, 2026-09-30](https://stuubzzz.studio/blog/minimax-h3-prompt-format-three-fields/)
- Quote: "The guide's `[Shot 2] At 00:03.000, the camera cuts to …` is a real clock. In 6 s clips the cut came 0.01–0.13 s from the written time (40 clips)." / "A `[Xs-Ys]` range does not place a cut." / stuubzzz: a cut written at 00:06.500 landed "on the 173rd of 243 frames" (7.17 s).
- Model tag: H3-specific
- Evidence: tested (StefanK987, 412 clips; the author notes the timing extraction only works for simple scenes). Contradiction: Klimentios reports a "Counterexample: production takes `51702081` and `9140992b` used ranges yet matched source cuts within about 0.02 s" when a source video's own edit cued the cut. The bracketed `[START-END]` form comes from a community system prompt that circulated on Reddit ([HF #28, 2026-08-03](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/28)); one user there still prefers it: "I've had this format put out more successful videos than the official one. ESPECIALLY with talking involved. Flukes? Sure." (m1dg3tp3ngu1n, 2026-08-09).

**R4**
- Technique: Put `At MM:SS.mmm,` before every event inside a single shot as well (not documented by MiniMax); without times, events inside a shot get dropped and reordered. The same idea controls small involuntary behaviour, e.g. a blink at a stated second.
- Category: motion & physics
- Example fragment: `At 00:06.000, the lamps turn deep blue at once. At 00:07.500, the woman says: ...` (illustrative); blink: `At 00:03.000, she blinks slowly.` (illustrative)
- Source: [HF #132, StefanK987, 2026-12-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/132); blink advice in [HF #96, fengjunwei, 2026-08-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/96)
- Quote: "`At MM:SS.mmm,` also works before an event *inside* a shot, a use MiniMax's prompt guides do not document. It kept every event (0 of 180 lost) and the written order in 48 of 56 clips." / No times: "10 of 132 events" lost. / Blink (translated from Chinese): "just tell the character in the prompt at which second to blink".
- Model tag: H3-specific
- Evidence: tested (StefanK987); blink tip is a single untested reply to a "characters almost never blink" complaint. Caveat from the same study: "A spoken line follows no clock in a 6 s clip. It began at 3.1–4.9 s whether written at 2.0, 3.2 or 4.4 s ... In 12 s clips it does follow the in-shot timestamp, loosely."

**R5**
- Technique: On hosted endpoints (which run their own prompt expansion), plain prose works if every spoken line is written out with who says it, when and how.
- Category: structure/format
- Example fragment: `One crew member says, "Signal's coming from deeper inside." ... a teacher at the front turns to the crew and scolds them: "You're late again. Take your seats."`
- Source: [cocktailpeanut on X, 2026-08-06](https://x.com/cocktailpeanut/status/2085498501384024495); [ailker on X (fal), 2026-08-28](https://x.com/ailker/status/2093165511920046289)
- Quote: "While prompts without explicit dialogue sometimes produce gibberish, if you DO put in the effort to write out exactly what each character says, and when, and how, it nails not just the speech, but the details like tone, ambience, and timing too." / "When prompting this model, you don't need a JSON prompt or an extremely detailed description of the motion."
- Model tag: H3-specific (hosted; ailker's remark is about H3 Max)
- Evidence: community anecdote (cocktailpeanut posted the prompt and result; ailker is a fal team member, promotional context). Conflicts with R1 for local open-weight runs, where there is no expander.

**R6**
- Technique: On fal's H3 Max, set the Prompt Expansion mode by how H3-ready the prompt is: Disabled for prompts already in H3 format, Balanced when unsure, Quality for very short prompts.
- Category: parameters (duration, resolution, frames)
- Example fragment: (setting) `Prompt Expansion: Disabled` with a full `integrated_multimodal_description` prompt; `Quality` for "Make me a video that includes these words"
- Source: [ailker on X, 2026-08-28](https://x.com/ailker/status/2093165511920046289)
- Quote: "If you're confident that your prompt covers the details well and follows the MiniMax H3 prompting technique, you can set Prompt Expansion to Disabled. If you think your prompt is detailed but aren't sure whether it's compatible with MiniMax H3, I'd recommend choosing Balanced."
- Model tag: H3-specific (H3 Max hosted variant)
- Evidence: community anecdote (platform staff; "This isn't a hard rule")

**R7**
- Technique: For a film built from segments, give each segment prompt only the seconds it generates; a whole-film synopsis pasted into a short segment imports props and costumes from other segments.
- Category: structure/format
- Example fragment (illustrative): segment 3 prompt describes only 00:00–00:06 of segment 3, not the film's plot.
- Source: [Klimentios field notes, linked from HF #125, 2026-11-08](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)
- Quote: "Props or costumes from another segment appear | Whole-film synopsis was inserted into a short-segment prompt | Prompt only the seconds being generated"
- Model tag: H3-specific (local H3-Base Ref2VA)
- Evidence: tested (field study with take IDs; the author says some rows "are hypotheses from a small number of failures")

**R8**
- Technique: For full-reference generation, write `detailed_description` at roughly 350–500 English words, but for dialogue-dense shots fit the full spoken timeline first rather than padding to a word count.
- Category: structure/format
- Example fragment (illustrative): `detailed_description: [Shot 1] ...` at about 350–500 English words; a dialogue-heavy 15 s scene may run longer so every `<d>` line fits
- Source: [MiniMax ref guide on HF](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md); community question about the 7,000-character limit in [GitHub #61, 2026-08-21](https://github.com/MiniMax-AI/MiniMax-H3/issues/61) (unanswered)
- Quote: "For generation tasks, `detailed_description` is normally 350-500 English words. Dialogue-dense content prioritizes fitting the complete spoken timeline rather than mechanically reaching a word count."
- Model tag: H3-specific
- Evidence: vendor statement

### Inferences
- The split between R1 and R5 is mostly about whether a prompt expander sits in front of the model: local open-weight users without Context-IR report poor adherence until they expand prompts with an LLM, while hosted users report plain prose working. A prompt tested on a hosted endpoint may not transfer unchanged to a local run.
- The `At MM:SS.mmm` clock is the only timing form with a large measured sample behind it; the bracketed `0:00–0:03` blocks used in many X prompts ([Kōda, 2026-08-05](https://x.com/aimikoda/status/2084981128914460730)) belong to the middle or worst group in that study.

### Gaps
- No measured comparison of plain-prose vs structured prompts on the same hosted endpoint was found.
- The full Besthub article (the "after" prompt) is behind sign-in.
- The 7,000-character prompt cap appears in vendor/aggregator pages and a GitHub question; no community test of truncation behaviour near the cap was found.

## 2. Which camera, motion, multi-shot, dialogue, voice-reference and image-reference tricks do practitioners share?

### Takeaway
The most useful shared tricks are physical and countable: one camera move written as motion type + amplitude + speed, gestures described by joints and body sides, 2–4 small actions per segment (an action plays in about 1.2 s and then freezes), props described by state, identity and wardrobe restated in every shot or segment, and silence written in explicitly (period at the end of every line, a concrete background sound, "silently" or "mouth closed" for non-speakers). Voice-reference binding works for single speakers and A→B exchanges, but multi-speaker voice identity is the weakest area.

### Cited Findings

#### Camera

**R9**
- Technique: Write each camera move as an action sentence with a motion type plus optional amplitude (small/large) and speed (slow/fast). Use push/pull for a moving camera and zoom only for a lens change. Spell out the intermediate framing so the model moves the camera instead of shrinking the subject.
- Category: camera
- Example fragment: "The camera pushes in with small amplitude at slow speed toward the folded letter in her hands." (official example quoted by ComfyUI)
- Source: [ComfyUI H3 prompt guide](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [itsphotogptai X article, 2026-08-04](https://x.com/itsphotogptai/status/2084603317368578366)
- Quote: "Small and large are the only amplitude values, slow and fast the only speeds." (ComfyUI) / "Use pull out when the camera physically travels backward. Use zoom out only when the camera remains stationary and the lens changes focal length." / "Without intermediate framing, the model can abruptly shrink the subject instead of moving the camera physically." (itsphotogptai)
- Model tag: H3-specific
- Evidence: vendor statement, restated by a creator guide (no test reported)

**R10**
- Technique: Lock the subject's initial physical state and body orientation before any camera move, so the subject does not turn to follow the camera or play to the lens.
- Category: camera
- Example fragment (illustrative): "She stands facing the canyon, her back three-quarters to camera; her shoulders and hips stay oriented toward the cliff edge while the camera pulls out."
- Source: [itsphotogptai X article, 2026-08-04](https://x.com/itsphotogptai/status/2084603317368578366)
- Quote: "It solves behaviors like turning toward the moving camera, tracking the lens with her eyes, rotating her body during a pullback, performing directly for the viewer."
- Model tag: H3-specific
- Evidence: community anecdote (creator platform guide; no test shown)

**R11**
- Technique: For exits and entrances, anchor the camera's position relative to the building and give the movement vector; "walking through the glass doors" alone was often rendered as entering.
- Category: camera
- Example fragment: "A medium two-shot tracking backward in front of both subjects as they walk out through the glass double doors from the dark lobby into the bright morning outdoor air, moving away from the building entrance behind them."
- Source: [malcolmrey's MiniMax H3 prompting guide v2.10.0, updated Aug 2026, Rule 20](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)
- Quote: "prompts that vaguely state "walking through the glass doors" often cause MiniMax-H3 to render them *entering* the building instead of leaving."
- Model tag: H3-specific
- Evidence: community anecdote (a production rulebook written from the author's own film projects; no counts)

#### Motion & physics

**R12**
- Technique: Size each segment by the number of small actions: H3 plays a sip, hair tuck or head turn in about 1.2 s whatever the time code says and then freezes, so give 2–4 timed actions per segment and at least 3 s.
- Category: motion & physics
- Example fragment: `<character line>. At the start of the shot she <start state>. Then <actions with time codes>. At the end of the shot she <end state>. <camera>. <props and location>. One continuous shot, natural pace, no cuts. <sound>.` (the author's template)
- Source: [Civitai article 38141, "Seamless long takes with MiniMax H3 on a 12 GB card"](https://civitai.com/articles/38141); summary in [HF #124, LIOSAM007, 2026-11-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)
- Quote: "With time codes alone 30% of our take was frozen. 2-4 actions per segment and at least 3 s brought it down to 15% in photo and 13% in comic."
- Model tag: H3-specific (local, RTX 4070 SUPER, community "Remix" checkpoint)
- Evidence: tested (author's measured share of frozen frames over one long take, two styles)

**R13**
- Technique: Describe gestures and turns by body mechanics, not by name: which joint moves and which stays down, which side faces the camera; for a walk, move the camera with the subject and say the background slides past.
- Category: motion & physics
- Example fragment: "her right palm stays flat on the table; she lifts only the fingers and wiggles them" / "turns around to face the doorway, her back to the camera"
- Source: [Civitai article 38141](https://civitai.com/articles/38141)
- Quote: "Big wave at face height Rule: Describe the gesture without its name and say which joint stays down" / "Walking in place Rule: Move the camera with her and say that the background slides past"
- Model tag: H3-specific
- Evidence: tested (each rule is paired with the failure it fixed in the author's take; no per-rule counts)

**R14**
- Technique: Describe each prop by its current state in every segment; a fixed prop is never mentioned as being handled; props move only through an explicit action. Otherwise a second copy appears or the prop jumps.
- Category: subject & reference binding
- Example fragment: "there is only one white cup in the scene: it is in her hands and its saucer waits empty on the table"
- Source: [Civitai article 38141](https://civitai.com/articles/38141); [HF #124, 2026-11-05](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)
- Quote: "a cup has to be described by its state in each segment, or a second one appears" (HF #124) / "Door jumps into her hand, gets pulled and then pushed Rule: A fixed prop keeps its state; never mention handling it" (Civitai)
- Model tag: H3-specific
- Evidence: tested (author's long-take production)

#### Multi-shot, continuation & identity

**R15**
- Technique: For long takes, chain segments by continuing from the previous segment's latent tail (22+22 frames), put seams in the middle of a motion, and re-anchor identity in every segment: face reference as Picture 1, establishing image as Picture 2, full outfit in the text. If the establishing still's face does not match the reference, face-swap it first.
- Category: multi-shot & pacing
- Example fragment: "The woman's face and hairstyle are exactly as in Picture 1; her clothes and drawing style are exactly as in Picture 2." (added from segment 2 on)
- Source: [Civitai article 38141](https://civitai.com/articles/38141); [HF #124](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124)
- Quote: "Re-anchor identity in every segment: the face reference as Picture 1, the establishing image as Picture 2, the full outfit in the text. Over 10 segments and 53 seconds nothing accumulated." / "Ours scored 0.30 ArcFace similarity ... After the swap it was 0.65 and the face held."
- Model tag: H3-specific (ComfyUI continuation nodes)
- Evidence: tested (one 53 s take, ArcFace measurement)

**R16**
- Technique: In continuation (C2V) clips, open on the previous clip's last frame with an inherited silent beat; never use the T2V opener "already speaking" when the previous clip ended on another person; avoid hard cuts and write one unbroken camera move; end on a moving "closer" that becomes the next clip's Shot 1.
- Category: multi-shot & pacing
- Example fragment: "Opens on the last frame of the previous clip: ..." / "mouth closed and completely silent, speaking no dialogue. No dialogue, narration or voice of any kind is heard during this opening beat, and no lips move."
- Source: [malcolmrey's guide, Rules 29–35](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)
- Quote: "Hard cuts (`the shot cuts to`) fight the motion-context pin." / "Open a clip with `already speaking, with no silent establishing beat` when the previous clip ended on a **different** person. See Rule 29 — this is the single most common C2V failure." (listed under things not to do)
- Model tag: H3-specific
- Evidence: community anecdote (production rulebook; "diverges then snaps back" failure described, no counts)

**R17**
- Technique: Restate identity, wardrobe details, age-defining traits and the lighting/time of day in every shot description (and every segment); per-shot omissions cause outfit, age and lighting jumps.
- Category: subject & reference binding
- Example fragment: "Live-action, bright morning 10:00 AM sunlight filtering through high glass windows..."
- Source: [malcolmrey's guide, Rules 17, 22, 23](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md) (the per-segment outfit rule for chained takes is in R15)
- Quote: "Every shot description MUST explicitly specify the environment's lighting temperature and time of day"
- Model tag: H3-specific
- Evidence: community anecdote (production rulebook, no counts). Note: malcolmrey's guide also pins identity with real actors' names; that variant is not recorded here.

#### Image / reference binding

**R18**
- Technique: Give each reference a role that matches the task. For a person replacement, supply a full-character reference, not a face crop. For a world change, use the source video only as motion/camera guidance and supply target-world guide frames at cuts. Identity images and keyframe images need different wording, or extra images become cuts.
- Category: subject & reference binding
- Example fragment: `<Subject 1> is the woman whose appearance comes from <Picture 1>. Her identity, facial features, hairstyle and clothing identity remain consistent...` ([HF #60 reply](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/60), untested)
- Source: [Klimentios field notes / HF #125, 2026-11-08](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/125); failure report [HF #60, CoolaidFun, 2026-08-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/60)
- Quote: "In character work, a face-only input left the source body and costume; a full-character input produced an accepted ten-second single-character replacement." / "When the source video was used as a visual reference, it helped preserve motion and location for a performer replacement, but pulled a world-change attempt back toward the source room." / "Minimax seems to always cut to image 2 and 3"
- Model tag: H3-specific (local Ref2VA)
- Evidence: tested (field study, small n; the author calls the two-character result "a workflow comparison, not an isolated image-count result")

**R19**
- Technique: Pack composite references (storyboard grid, character sheet) into one image and say how it is used and that it must not be rendered as is; reference subjects can be nested (an outfit subject "worn by" a person subject).
- Category: image/first-frame
- Example fragment: "Use the provided 2x3 storyboard grid Image1 only as a sequence and composition reference. Do not render the grid itself." / `<Subject 5> is the referenced outfit in <Picture 2>, worn by <Subject 3>.`
- Source: [Kōda on X, 2026-08-05](https://x.com/aimikoda/status/2084981128914460730); [HF #71, answer by Asakura, 2026-08-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/71)
- Quote: "If `<Subject 5>` is a separately referenced outfit that needs to be tracked, define it separately and state its relationship to `<Subject 3>`" (Asakura)
- Model tag: H3-specific
- Evidence: community anecdote (prompt shared with a video, no failure rate; the answering account's affiliation is not stated)

**R20**
- Technique: For a loop (identical first and last frame), FL2VA tends to go static; write at least two timed segments with the action first and a final segment returning to the start state, or use Ref2VA with ComfyUI's "Add Guide for MiniMax H3" node to pin keyframes. For an element that must move between two near-identical keyframes, describe its motion path rather than listing it as preserved.
- Category: image/first-frame
- Example fragment: "The tree leaves are the only strongly animated environmental element. A gust of wind pushes the leaves toward frame right during the first half of the shot... settle back toward the arrangement shown in the final reference frame." ([HF #81 reply](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/81))
- Source: [HF #54, oioitff, 2026-08-06 to 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/54); [HF #81, 2026-08-15 / 09-07](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/81)
- Quote (translated from Chinese, HF #54 original poster after solving it): "write the prompt in time order and in detail, split it into at least two time segments: the earlier segments perform the actions you want, the last segment returns the action to the opening state."
- Model tag: H3-specific
- Evidence: community anecdote (OP's own fix). The HF #81 motion-path advice is an untested reply. Another user in HF #54 reported no stillness with identical frames, so the failure is not universal.

#### Style & text

**R21**
- Technique: For seamless multi-scene flow, name one shared shape, material or style that carries through every transition and say the main flow continues through it.
- Category: multi-shot & pacing
- Example fragment: "the circle shared by the record groove, brass rim, smoke, and orbital path" (paraphrasing the author's described instruction)
- Source: [ailker on X (H3 Max), 2026-08-28](https://x.com/ailker/status/2093165511920046289)
- Quote: "I explicitly called out the circle shared by the record groove, brass rim, smoke, and orbital path, then said the video's main flow should continue through that shape."
- Model tag: H3-specific (H3 Max)
- Evidence: community anecdote (the author also reports it failed in the middle sections of another attempt)

**R22**
- Technique: For text-heavy motion graphics, define each text layer up front, then hand layers off with timestamps; generate many takes and keep the cleanest. When dense text breaks late in a clip, cut there, clean the next frame in an image model, regenerate the next part from it as first/last frame, and trim about 1 s of slow start before joining.
- Category: style & lighting
- Example fragment: four layers defined up front: "ONE IDEA.", "ONE MOVE.", "CLEAR RESULT.", "BUILD THE LINK."
- Source: [ailker on X, 2026-08-28](https://x.com/ailker/status/2093165511920046289)
- Quote: "unwanted motion starts near the end (at 11s) and the text gets mixed up. I decided to cut the first video at that exact point" / "the motion starts slowly and speeds up. This happens with all video models."
- Model tag: H3-specific (H3 Max); the slow-start remark is generic video prompting
- Evidence: community anecdote

**R23**
- Technique: Lighting, timed acting and camera movement wording changes the result more reliably than lens length, depth-of-field or rack-focus wording; dropping the push-in sentence made the shot static and dropping the expression phrase erased the emotional arc.
- Category: style & lighting
- Example fragment (illustrative): prefer `The camera pushes in with small amplitude at slow speed. Warm tungsten light from frame left. At 00:03.000, her fear gives way to a small smile.` over `85mm lens, shallow depth of field, rack focus to the background`
- Source: [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)
- Quote: "lighting, timed acting and camera movement responded more consistently than lens length, depth-of-field wording or rack-focus requests" / "Removing the push-in wording made the view more static."
- Model tag: H3-specific
- Evidence: tested (one synthetic scene; the author says the map "came largely from one rejected synthetic scene")

#### Dialogue & audio

**R24**
- Technique: Write silence in explicitly. Close every `<d>` line with a terminal period; give `overall_soundscape` a concrete continuous sound (H3 "does NOT do silence well"); write non-speaking actions with "silently"; give every on-screen non-speaker a silence mandate ("remains completely silent with his mouth closed, speaking no dialogue") plus listening behaviour; for voiceover use the official phrase and state that the on-screen lips stay closed. This is the shared fix for mumbling and gibberish in non-speaking moments.
- Category: dialogue & audio
- Example fragment: `<Subject 1> silently walks on the beach, then she silently turns to look at the sunset.` / `overall_soundscape: a soft bedroom background tone` / "Both characters remain completely silent with their mouths closed, speaking no dialogue." / "The man (S1) says in an off-screen voiceover: <d>[English] I still remember that road.</d> while his lips remain completely closed."
- Source: [HF #76, rocky533, 2026-09-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); same tips in [HF #64, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [malcolmrey's guide, Issue 1](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md); [official base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md); [HF #106, violet250, 2026-09-27](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/106)
- Quote: "Not adding  - overall_soundscape: your background sounds.   causes any non speaking moments to be mumbles.  It does NOT do silence well." / "notice the period.  It tells the model the sentence is done.  Without it, it will mumble when done talking." (rocky533) / reply: "Your suggestions helped." / "MiniMax-H3 often causes characters to move their lips unnaturally or produce mumbling audio artifacts." (malcolmrey) / translated from Chinese (violet250): "Don't leave the model time to talk; after the line, ask for the mouth to close."
- Model tag: H3-specific (mostly local Ref2VA)
- Evidence: community anecdote (rocky533's rules have one confirmation and no counts) plus a vendor phrase. The official guide also asks for one terminal mark before `</d>`. malcolmrey warns against using the mandate for a multi-second static stare at the end of a clip (see R25).

**R25**
- Technique: Size the clip to the words: about 0.36 s per spoken word, or spoken time plus about 1 s. Extra seconds become pauses between sentences or a frozen stare; fill any leftover with a concrete physical action.
- Category: parameters (duration, resolution, frames)
- Example fragment: a 47-word exchange worked at 14–16 s; first line by 00:01.000 (malcolmrey's seed-opening rule)
- Source: [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [malcolmrey's guide, Rules 9 and 32](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)
- Quote: "A starting estimate of approximately **0.36 seconds per spoken word** has produced better overall results than even slight cahnges in seconds per word" / "Request only spoken time plus **about 1s**. MiniMax-H3 will insert pauses *between sentences inside a single `<d>`* to fill leftover duration"
- Model tag: H3-specific
- Evidence: tested (nonsense2025: production testing over "thousands of shots", English male/male dialogue) plus a community rulebook

**R26**
- Technique: Bind a voice reference by declaring `<Audio N>` as timbre-only in each section (subject_definitions, summary, retention_analysis) and saying its words are not to be copied. In ComfyUI, wire it to the reference-video-audio input. Keep the reference short: roughly the expected line length, or about 4 s. A longer reference leaks its own words or mumbles at the start.
- Category: dialogue & audio
- Example fragment: `<Audio 1> is only this character voice timbre; do not copy its words.` / `<Audio 1>: reference - it's vocal timbre guides the spoken voice of <Subject 1> without copying the original signal.`
- Source: [HF #64, ruukos / seeker-ktf / Kazuon0528 / rocky533, 2026-08-08 to 09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [GitHub #17, nonsense2025 template](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100 table](https://github.com/MiniMax-AI/MiniMax-H3/issues/100)
- Quote: "Just gotta connect it to the ref_video_audio connections instead of ref_audio and  prompt accordingly" (ruukos, 2026-08-11), then his own edit: "Seems to have been a lucky gen ... Still getting the gibberish/imposing when doing it how it's meant to be used." and later "It's basically a 50/50 chance from what I've seen so far unless I make my character talk from start to finish" / "trim your reference audio to match the expected length of the spoken lines in your prompt. This resolved the issue for me." (Kazuon0528) / "use 4 seconds of audio only, more causes the mumble at the start 0.5 seconds" (rocky533) / "B's ref extended to 30 s | the ref's *words* leak into the generated speech" (#100)
- Model tag: H3-specific (local ComfyUI Ref2VA)
- Evidence: community anecdote, mixed; the wiring change was retracted by its author, so only the reference-length trim is reported as a fix (Kazuon0528, single report). Contradiction: the controlled #100 study used 15 s references, and seeker-ktf reported that the "only reference audio that works for me is direct pass-through". Seeker-ktf's workaround: clone the voice in a low-resolution run (20 steps, 0.2 MP), then pass that audio track through to the final run.

**R27**
- Technique: Accent control is unreliable. The vendor puts the accent in the voice description outside `<d>`; users report "in a French accent" coming out American; a suggested `<d>[French] English words</d>` tag risks translation.
- Category: dialogue & audio
- Example fragment: `She says: <d> [French]your dialogue text in english. </d>` (suggested, untested)
- Source: [HF #84, Hcheyne / DarkNecrotic, 2026-08-16/23](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/84); [official base guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Quote: "She says in a French accent "" - Get American accents She says in English with a strong French accent "" - Get American accents; sometimes it translates to French She says in an Australian accent "" - Get Australian accents" / guide: "...pitch, timbre, speaking rate, or accent. Place the speaker's identifying phrase, ID, action, and delivery outside `<d>`."
- Model tag: H3-specific
- Evidence: community anecdote (no fix confirmed). A Chinese R2V user also reports Mandarin→Cantonese translation failing ([GitHub #80](https://github.com/MiniMax-AI/MiniMax-H3/issues/80), title only).

**R28**
- Technique: Quotes vs `<d>` tags. Officially, double quotes are for on-screen text (signs, logos) and `<d>` is for speech. Some users stopped start-of-clip blips by writing spoken lines in plain quotes ("says exactly this "…""), but others still got gibberish with quotes.
- Category: dialogue & audio
- Example fragment: `<Subject 1> says exactly this in a London accent "Blah blah blah, say whatever"` / `Mark says with an evil tone: "you're gonna pay it all back". then he (insert action here)`
- Source: [HF #76, 2026-08-16 to 09-02](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [HF #64, fluffybits / rocky533, 2026-09-11](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [official base guide §4.5](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- Quote: "Replacing  < d > < /d > with " " for spoken dialogue worked for me, the weird blips stopped." (Aodhii) / "The gibberish issue is still happening even though I use double quotes" (Ekolawole) / "Prompt with double quotes if you want text written.  Shirt logos, signs etc." (rocky533) / guide: "Place any banner, sign, label, subtitle, or neon text that is actually visible on screen in English double quotation marks."
- Model tag: H3-specific
- Evidence: community anecdote, contradictory. A search-engine summary claimed a guide says quoted dialogue is "the documented reason H3 renders it as burned-in subtitles". I could not find that sentence in any opened source, so it is not recorded as a finding.

### Inferences
- Many of the motion rules (R12–R14) share one model behaviour: H3 performs a named action quickly and then holds. Countable, state-based descriptions and enough small actions fill the clip; long timecodes alone do not.
- The dialogue tips (R24–R26) all treat silence as something to write in. Unfilled audio time seems to be where gibberish, mumbling and reference-audio leakage appear.

### Gaps
- No YouTube walkthrough transcripts were read; X posts with prompts (Kōda, ou_zhen599, cocktailpeanut) rarely report failure rates.
- Rocky533's anti-mumble rules (R24) have one confirmation and no counts.

## 3. Which failure modes recur, and what fixes are reported?

### Takeaway
The failure modes that recur across reporters are multi-speaker voice identity (bleed between same-gender voices, swaps when a speaker returns), gibberish or ghost syllables in the first ~0.5 s of audio, negations that summon the named object, structural adherence that drops at 768p, and local runtime/precision issues that look like prompt failures. Partial fixes exist for each, none of them reliable. Several failures have no reported fix: all lines sung, the picture changing to match the dialogue, weather and breath vapour ignored, cloth penetration, unprompted wedding rings, one person's reference voice ignored.

### Cited Findings

**R29**
- Technique: Avoid same-gender, similar-pitch voice pairs and speaker re-entry (A→B→A) in one clip. A→B exchanges are reliable, a returning speaker is not. A reported workaround gives the returning speaker a new speaker ID with a duplicate of their voice file in a new audio slot, but a controlled reproduction found that variant fully swapped.
- Category: dialogue & audio
- Example fragment: "first line: S1 using Audio 1 / second line: S2 using Audio 2 / third line: S3 using Audio 3" (Audio 3 = same file as Audio 1)
- Source: [GitHub #17 (2026-08-09, comments to 2026-10-13)](https://github.com/MiniMax-AI/MiniMax-H3/issues/17); [GitHub #100, henriqueimoveis, 2026-11-16](https://github.com/MiniMax-AI/MiniMax-H3/issues/100); Chinese report in [GitHub #50, 2026-08-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/50)
- Quote: "Same-gender speakers do not work. With two men (or three) the voices collapse into one. ... I also reproduced this on the paid closed-source version" (lihuiran135) / "So for an A -> B -> A exchange, S1/S2/S3 + duplicated voice ref for A worked, while S1/S2/S1 did not." (maramoscabral) / "One line per speaker (A→B) is reliable; the failure appears as soon as a speaker has to **come back** (A→B→A)." (#100)
- Model tag: H3-specific (open weights and, per one user, the paid hosted model)
- Evidence: tested (#100: fixed seeds, ECAPA speaker-embedding scoring; the duplicate-slot variant went "B, A, B, A (fully swapped) | 0/2") plus anecdotes. The duplicate-slot workaround is contradicted. #100 used a pruned int8 build, a community fine-tune and an 8-step turbo LoRA at 224×416, so its results may not transfer to full-quality runs. No maintainer reply as of 2026-12-10.

**R30**
- Technique: When speakers swap, keep everything fixed and change only the requested duration by about 1–2 s (try both directions), add explicit listening instructions for the non-speaker in each turn, keep to about six or fewer turns per shot, and freeze any configuration that works.
- Category: iteration workflow
- Example fragment: "Bill and Ted stay together at the same small table..." / "Speak each <d> block exactly once, in written order. Camera cuts never restart dialogue." (from the posted template)
- Source: [GitHub #17, nonsense2025, 2026-10-13](https://github.com/MiniMax-AI/MiniMax-H3/issues/17)
- Quote: "small changes to the requested video duration can correct speaker swaps without changing the dialogue or character references." / "A two-speaker male-male dialogue shot repeatedly failed at 12.5 seconds. Increasing the requested duration to 14 seconds produced correct speaker assignment."
- Model tag: H3-specific (local FL2VA pruned INT8, also BF16 and Ref2VA)
- Evidence: tested (one practitioner, "thousands of shots" over weeks, reports 60–70% success; "This is not a reliable fix")

**R31**
- Technique: Remove incidental vocalisations (a shared chuckle, a sigh) from non-speaking subjects; written outside `<d>`, they still count as dialogue and can scramble which voice goes with whom.
- Category: negatives & failure avoidance
- Example fragment: before: "...the two non-speaking subjects share a small chuckle" (paraphrase of the reported prompt) → after: the chuckle removed
- Source: [GitHub #17, oliacym, 2026-08-20](https://github.com/MiniMax-AI/MiniMax-H3/issues/17)
- Quote: "This chuckle, not formatted formally as dialogue, apparently counted as dialogue, and was apparently enough to throw the whole sequence off. I removed the reference to the chuckle and hey presto, everyone was speaking with their own voice."
- Model tag: H3-specific
- Evidence: community anecdote (single clip)

**R32**
- Technique: Number the active speaker as `<Subject 1>`. Keep one speaker carrying `<d>` per shot. Keep absent people out with isolation phrasing ("<Subject 2> is not in frame.") rather than by dropping their tag. Keep at most 2–3 people visible.
- Category: subject & reference binding
- Example fragment: "[Shot 2] At 00:05.500, the shot cuts to a single medium close-up of <Subject 2> ... (S2) alone in frame. <Subject 1> is not in frame."
- Source: [malcolmrey's guide, Issue 2, Rule 16, Rule 29 notes](https://huggingface.co/datasets/malcolmrey/various/blob/main/h3-center/docs/MINIMAX_H3_PROMPTING_GUIDE.md)
- Quote: "The primary speaker MUST ALWAYS be `<Subject 1>`. In multi-subject shots (or scenes with multiple defined subjects), MiniMax-H3 binds dialogue audio generation to `<Subject 1>`."
- Model tag: H3-specific
- Evidence: community anecdote (rulebook; the "binds to Subject 1" claim is not tested in any other source I found and sits awkwardly with #17, where Subject 2 spoke first)

**R33**
- Technique: Gibberish, a clipped word or a ghost syllable in the first ~0.5 s of audio: trim 50–200 ms from the clip head with a crossfade. A MiniMax contributor acknowledged the bug in August. Users also report fewer occurrences with a community hybrid FL2VA/Ref2VA checkpoint at 50 steps without turbo LoRAs.
- Category: negatives & failure avoidance
- Example fragment: (settings) trim 0.05–0.2 s from each clip head with a short crossfade; checkpoint `minimax_h3_hybrid_fl2va_ref2va_b30-49`, `res_multistep / simple / 50 steps`
- Source: [GitHub #51 (Chinese), 2026-08-14, contributor reply 2026-08-21](https://github.com/MiniMax-AI/MiniMax-H3/issues/51); [HF #76 (18 comments), 2026-08-12 to 09-19](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/76); [GitHub #95, 2026-10-19](https://github.com/MiniMax-AI/MiniMax-H3/issues/95)
- Quote: translated from #51: "I cut 50 to 200 ms from the start of every clip in post." / contributor RyanLee-Dev (translated): "We have found this problem; the next version will fix it." / "Res_multistep, simple, 50 steps + comfy kitchen, no turbo loras" (szczypen, hybrid model)
- Model tag: H3-specific
- Evidence: community anecdote plus vendor acknowledgement. #95 adds extra or repeated Mandarin phrases with a standalone reference audio clip; its only working fix was turning the reference audio off.

**R34**
- Technique: Do not name what must not appear. Negations pull the named object into the frame ("no cars" gave cars), H3 runs with no negative branch at cfg 1, and negated costume prose re-added the costume. Describe the wanted state positively instead.
- Category: negatives & failure avoidance
- Example fragment: before: "no cars, no asphalt" → after (illustrative): "a pedestrian lane of grey cobblestones with flower planters along the kerb"
- Source: [Civitai article 38141](https://civitai.com/articles/38141); [HF #124](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/124); [ComfyUI guide](https://docs.comfy.org/tutorials/video/minimax/minimax-h3-prompt-guide.md); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)
- Quote: "Cars and asphalt after "no cars, no asphalt" Rule: No negations: whatever you name shows up" (Civitai) / "`BasicGuider` runs at `cfg` 1 with no negative branch. Ban lists add unwanted concepts." (ComfyUI) / "Negated prose repeated the unwanted object or source costume" (Klimentios)
- Model tag: H3-specific
- Evidence: tested (two independent practitioner reports) plus a vendor-integrator statement. Contradiction: popular X prompts still stack negations ("No duplicate bodies, no identity drift, no outfit changes" — [Kōda](https://x.com/aimikoda/status/2084981128914460730); "Invent no anatomy or accessories" — [Kōda](https://x.com/aimikoda/status/2100258742059069739)) without reporting failure rates. Artlist reportedly suggests "no subtitles or watermarks" (search snippet only; the page did not render for me).

**R35**
- Technique: Expect structure (shot plan, camera angle, placement, count) to hold better at 352–576p than at 768p. More steps refine detail but do not restore structure. Draft at low resolution, pick the best take and use it as the reference for the high-resolution run.
- Category: parameters (duration, resolution, frames)
- Example fragment (reply's suggestion at high resolution): "Preserve the subject identity, composition, and camera framing. The camera performs one slow forward push-in. The subject takes one step forward; no additional people enter the scene."
- Source: [HF #65, TheBobun, 2026-08-08 + 6 confirmations to 2026-09-15](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/65); workflow in [HF #64, seeker-ktf, 2026-08-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64)
- Quote: "At 352p / 416p, the model generally follows the requested shot structure, camera angles, character placement, and opening-frame conditioning correctly. At 768p, prompt adherence becomes dramatically worse." / "for my case I find that 576p is best for prompt adherence" (bkchaw76) / "the low-resolution output seems to follow the prompts better, so I can fire off a few low-res ones, pick the best, and use that as the reference for the high resolution" (seeker-ktf)
- Model tag: H3-specific (official weights on 4×B300 and local ComfyUI)
- Evidence: community anecdote (many confirmations; no controlled numbers). "Decadence-1" calls the effect "not dramatic".

**R36**
- Technique: Before rewriting a prompt that "isn't followed", check what actually ran:
  - drop ComfyUI's `--fast fp16_accumulation` flag, reported to substantially improve reference adherence;
  - use pruned checkpoints, or keep the time embedding in FP32, if brightness dips every 17 frames;
  - flatten multi-line prompts to one line if a host CLI cuts them at the first blank line;
  - trace the payload to confirm camera fields reach the model.
- Category: iteration workflow
- Example fragment: (runtime) start ComfyUI without `--fast fp16_accumulation`; send the prompt as one line with no blank lines
- Source: [GitHub #84, 2026-09-28](https://github.com/MiniMax-AI/MiniMax-H3/issues/84); [GitHub #85, 2026-10-05](https://github.com/MiniMax-AI/MiniMax-H3/issues/85); [GitHub #82, 2026-09-23](https://github.com/MiniMax-AI/MiniMax-H3/issues/82); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)
- Quote: "removing the "--fast fp16_accumulation" startup flag and ensuring that no custom nodes enabled fp16 accumulation made reference adherence substantially better" (#84, second-hand) / "The dips/spikes were periodic at a 17-frame cadence." (#85) / "host platform's CLI cut prompts at the first blank line ... so the coat action never reached the model in those runs" (#82) / "It would be wrong to blame H3 for ignoring controls that never reached it." (Klimentios)
- Model tag: H3-specific
- Evidence: tested (#85: code-level fix and tensor comparison; #82: job IDs) and community anecdote (#84 is second-hand)

**R37**
- Technique: Anime and line-art styles often come out at 12 fps (each frame doubled), and prompting "smooth motion" or "high framerate" does not help. Workarounds: generate realistic footage and style-transfer it, or interpolate only the repeated frames. Line art can also fade or blur.
- Category: style & lighting
- Example fragment: "Smooth motion", "Fluid", "High framerate" (reported as ineffective)
- Source: [HF #74 discussion, ChiNoel and others, 2026-08-12 to 10-26](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/74); line art fading in [GitHub #73 (Chinese), 2026-09-02](https://github.com/MiniMax-AI/MiniMax-H3/issues/73)
- Quote: "Anime style videos generated by MiniMax-H3 are likely to be 12 FPS instead of 24 ... I can only get like 1 out of 10+ videos that are actually smooth 24 FPS." / "I'm just accepting this limitation. My solution is about the same as yours: select every 2 frames and do interpolation."
- Model tag: H3-specific
- Evidence: community anecdote (several users; no prompt fix found)

#### Failures with no reported fix (not technique records)
- All dialogue comes out sung, and "spoken only, normal conversation, without singing, no singing" had no effect — [GitHub #68, 2026-08-25](https://github.com/MiniMax-AI/MiniMax-H3/issues/68).
- The picture changes to match whatever the dialogue says, so the subject departs from the first frame (Chinese; translated title: "Whatever the dialogue says, the picture produces it — absurd") — [GitHub #81, 2026-09-17](https://github.com/MiniMax-AI/MiniMax-H3/issues/81).
- Snowfall and breath vapour ignored; a draped coat passes through the forearm; a third spear appears in high-angle framing despite "exactly two spears exist". Count locks held outside high angles and character-sheet crops held identity. These tests were run on Higgsfield's "H3.1" — [GitHub #82, 2026-09-23](https://github.com/MiniMax-AI/MiniMax-H3/issues/82).
- A wedding ring appears on bare-handed characters, on both the API and local Ref2VA — [GitHub #86, 2026-10-06](https://github.com/MiniMax-AI/MiniMax-H3/issues/86).
- The reference voice is ignored for one specific person, with MP3 and PCM-WAV alike — [GitHub #105, 2026-12-07](https://github.com/MiniMax-AI/MiniMax-H3/issues/105).
- High-motion shots blur, with limbs, faces and clothes breaking even at 50 steps (Chinese) — [GitHub #74, 2026-09-02](https://github.com/MiniMax-AI/MiniMax-H3/issues/74). On face collapse, ryanlee-dev, the account that opened MiniMax's license thread, replied "currently being solved systematically" (translated) — [HF #87, 2026-08-20](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/87).
- Ambient sound is very quiet under dialogue — [HF #82, 2026-08-16](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/82) (see Q5). A Reddit post titled "MiniMax H3: your BGM disappears at 480p and clip…" is linked there, but Reddit was unreachable.
- A rumour quoted from Reddit on HN ("never EVER use the word 'girl'") was disputed in the same thread and is unverified — [HN, 2026-08-11](https://hn.svelte.dev/item/49252179).

### Inferences
- The dialogue failures cluster around voice conditioning, not around how the visual subject is bound: in #17 and #100, faces and lip assignment stayed correct while only voice identity moved. Prompt wording alone does not fix it, and some users found that changes to duration or to vocalisations elsewhere in the prompt helped more.
- Several "ignored prompt" reports turned out to be the pipeline (precision flags, truncation, dropped fields). Checking the runtime is a cheaper first step than rewording.

### Gaps
- Maintainers have not replied to the voice-identity issues (#17, #100, #105) as of 2026-12-10, so it is unknown whether a prompt convention exists.
- No before/after prompt fixes were found for the wedding-ring, singing, weather or garment-penetration failures.

## 4. What iteration workflows do practitioners use?

### Takeaway
Experienced users change one input at a time with a fixed seed. They draft at low resolution, judge each segment before queuing more, and regenerate only the broken segment. A prompt expander (official skills plus an LLM, or the hosted expander) is the default front end.

### Cited Findings

**R38**
- Technique: Rerun only the broken segment from the same previous file with a new seed or a reworded state, watching each segment before going on. Review one complete take (picture and sound) before queuing more paid runs.
- Category: iteration workflow
- Example fragment (illustrative): segment 4 broke → rerun segment 4 from the saved segment 3 file with a new seed, or reword its start state; segments 1–3 stay untouched
- Source: [Civitai article 38141](https://civitai.com/articles/38141); [Klimentios field notes](https://github.com/Klimentios/Klimentios/blob/main/writing/minimax-h3-field-notes.md)
- Quote: "If something broke, re-run the same segment from the same previous file with another seed or a reworded state. Everything before it stays as it is." / "The most damaging mistake was organizational: twenty-plus paid outputs were generated while the first could have been watched and rejected early."
- Model tag: H3-specific
- Evidence: tested (both from production runs)

**R39**
- Technique: Check sampler and speed-up choices before blaming the prompt. Practitioners prefer 20–50 steps without turbo LoRAs for final takes; turbo LoRAs trained on FL2VA hurt Ref2VA audio. A public benchmark covers 715 sampler/scheduler pairs. A lightx2v speed-up LoRA restored motion in one static FL2VA loop.
- Category: parameters (duration, resolution, frames)
- Example fragment: (settings) `res_multistep / simple / 50 steps, no turbo LoRA`
- Source: [HF #64, ruukos and rocky533, 2026-08-12](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/64); [HF #122, Rampart187, 2026-11-03](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/122); [HF #54, oioitff, 2026-08-08](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/54)
- Quote: "I don't recommend using them anyway because they reduce quality massively" (ruukos, on turbo LoRAs) / "I think the issue is the turbo loras.  They are trained on the first/last frame model.  We are using ref model." (rocky533) / "65 samplers × 11 schedulers, covering 715 combinations" (Rampart187)
- Model tag: H3-specific (local)
- Evidence: community anecdote. Contradiction: rocky533 also recommends one turbo LoRA (`minimax_h3_turbo_v4_step600_ema_pruned_comfyui`) for video quality, and oioitff credits a speed-up LoRA with fixing motion.

Further workflow findings, already recorded above:
- Low-resolution drafts as references for the high-resolution run (R35).
- Duration nudges of 1–2 s for speaker swaps, then freezing the working configuration (R30).
- Prompt expansion by LLM plus official skills locally (R1), or the expansion setting when hosted (R6).
- Many takes of one prompt, keeping the cleanest or splicing the best parts (R22).
- Clone a voice in a low-resolution pass, then pass that audio through to the final run (R26).

### Inferences
- The prompt optimizer can be switched on or off in two places. On hosted H3 Max it is the Prompt Expansion setting (R6). Locally it is a separate LLM step (R1). No community source compared the same prompt with expansion on and off at fixed seed beyond Omni-Rewriter's unscored examples.

### Gaps
- No measured A/B of seed-sweeping against rewording was found.

## 5. What side-by-side comparisons with other models reveal H3-specific quirks?

### Takeaway
Comparisons are anecdotal. Users rate H3 as roughly comparable to Seedance 2.0 for keyframe animation and stronger than other open models for adherence. They also report quieter ambient sound than Seedance, voice identity that is weak even on the paid hosted model, and better text-motion consistency on H3 Max than on base H3 or Gemini Omni Flash. Within H3, mode choice (FL2VA vs Ref2VA) and hosting (cloud vs local ComfyUI) changed results more than wording did.

### Cited Findings
- vs Seedance 2.0 (line-art first/last-frame animation): H3 judged "as good as seedance 2.0" using first and final frames plus a prompt-enhance skill in Cursor, versus Seedance with first, middle and final frames. The prompts are in Chinese and include "保持镜头不变" ("keep the camera unchanged") — [GitHub #72, ydayda, 2026-09-02](https://github.com/MiniMax-AI/MiniMax-H3/issues/72). Single comparison.
- vs Seedance (ambient audio): "in seedance I just feel like the video was be recorded on the street ... while H3 just focus too much on dialogue and environmental sounds are (barely) hearable only while there's pause between words in dialogue" — [HF #82, katarasmz, 2026-08-18](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/82). The original poster tried describing traffic in the timeline and asking for "raw phone audio" without success; sounds tied to visible actions (footsteps, water, impacts) worked well.
- vs Veo (unverified claim): "It's better than all private video models like Veo." — [HN, Art9681, 2026-08-11](https://hn.svelte.dev/item/49252179).
- vs other open models (adherence): "Minimax has the best prompt adherence from all open source models I've used." — [HF #83, szczypen, 2026-08-16](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/83). The thread's original poster disagreed ("99% of videos are made as a tv ad") until shown the expander workflow.
- H3 Max vs base H3 vs Gemini Omni Flash (text-heavy motion): "Gemini Omni Flash was very good at text consistency, but once you tried to make movements this complex, the results weren't this strong" and H3 Max "stands out most from every other model, including the OG model" — [ailker, fal team, 2026-08-28](https://x.com/ailker/status/2093165511920046289). Promotional context.
- Hosted paid model vs open weights: same-gender voice bleed was reproduced "on the paid closed-source version" — [GitHub #17, lihuiran135, 2026-08-12](https://github.com/MiniMax-AI/MiniMax-H3/issues/17). Hosted versus local reference fidelity: a local ComfyUI user reported "I also get substantially better reference adherence when running the same general H3 Ref2VA workflow through RunningHub." — [GitHub #84](https://github.com/MiniMax-AI/MiniMax-H3/issues/84) (this is a comparison of hosting runtimes, not of models).
- Image-to-video vs the audio-conditioned reference path (identity): with one identity image and InsightFace scoring, ImageToVideo with no audio gave a mean similarity of 0.8855. ReferenceToVideo with an audio reference gave 0.0884 on the same checkpoint and LoRA, and 0.0669 on the native Ref2VA checkpoint without LoRA at 18 steps. The author concludes "The failure appears to be specifically associated with audio conditioning through the ReferenceToVideo path." — [HF #91, lorentaken, 2026-08-19](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/91). Contradicted by rocky533: "Ref2va preserves identity with or without audio". Single user, one image.
- Documentation vs LTX: one user said people were migrating to LTX for its reference-mode documentation, and another called that post a sock puppet — [HF #95, 2026-09-06/09](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/95). This is a dispute, not evidence.

### Inferences
- The comparisons point to H3-specific prompting quirks rather than to a quality ranking:
  - Ambient sound has to compete with dialogue for attention (Seedance does this better), so tying ambience to visible actions is the reported lever.
  - Voice identity is weak whether hosted or local, so it is a model property, not a quantization artefact.
  - Results on one route (FL2VA, Ref2VA, hosted) do not predict another, so prompts should be validated on the exact route used in production.

### Gaps
- No community side-by-side with Kling, Wan or LTX on identical prompts was found. YouTube comparisons were not reachable as transcripts.
- Reddit (r/aivideo, r/StableDiffusion, r/comfyui, r/LocalLLaMA) returned HTTP 403 to every fetch, and the search tool refuses the reddit.com domain. Reddit threads are referenced second-hand only: the HN thread quotes Reddit users, and HF #82 links an r/comfyui post titled "MiniMax H3: your BGM disappears at 480p and clip…".
- Discord was not accessible, and MiniMax's Discord summaries were not found in public.
- Vendor and aggregator guides (Kapwing, Magic Hour, Artlist, Luma, Krea, Pollo, WaveSpeed, Atlas Cloud) were seen only through search snippets and are not used as community evidence here. The official guides and hosting providers are covered in the sibling notes `official_guides.md` and `hosting_providers.md`.
