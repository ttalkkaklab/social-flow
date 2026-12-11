# MiniMax H3 prompting: what this repository tested or recorded itself

Scope: local read-only investigation of `the repository root` (branch `research-minimax-h3-prompt`, HEAD `916b9555`), 2026-12-10. Three different H3 builds have three different prompt writers in this repo, and evidence for one does not transfer automatically to the others:

- **Gateway H3** — the in-house GenAI gateway's `minimax-h3` scene mode, written by `server/src/h3-scene.ts` (`astra_genai_scene`). Pictures and voices are named `{castId.role}` and the gateway numbers them.
- **Hosted MiniMax H3** — MiniMax Open Platform V2 (`minimax_reference`, `minimax_img2video`), writer `hostedH3` in `server/src/scene-prompt.ts` / `scene-prompt-profile.ts`. **Never rendered here**: no API key was available ([docs/video-models.md:1692](docs/video-models.md)).
- **Local FastH3 Omni** — 8-step distilled `ddalcu/FastH3-Omni-MLX-Serve-8bit` on MLX-Serve (`fasth3_omni_reference`), writer `fastH3`. The only build on which a prompt-form comparison was rendered.

How much was actually rendered, in total:

| Evidence | Build | Sample |
|---|---|---|
| Loop 037 six-section vs planner form | FastH3 Omni 8-bit | 1 scene, 2 shots, 2 speakers, 2 forms × 2 seeds = 4 takes, 158 frames, 384×512 |
| `docs/fasth3-omni.md` smoke test | FastH3 Omni 8-bit | 1 take (1 image, 124 frames, 384×256) |
| `docs/fasth3-omni.md` voice-replay observation | FastH3 Omni (Mac test) | 1 take |
| `doorstep-running-shoes` scene 2 | Gateway H3 | 1 scene, 2 takes (a first take and a revision); recorded only in `CLAUDE.md`; the rules written afterwards were not rendered |
| Gateway session reports | Gateway H3 | 2 two-person jobs (no quality read), 1 step-time measurement, a 24-hour job history of 2 succeeded / 3 failed |

Everything else below (camera wording, continuity fields, text policy, music sentence, slot priority) is plan-level: compiled and refused/warned in tests or dry plans, **not** watched in a rendered take. Each record's "Evidence type" says which.

Record fields: Technique · Topic category · Example prompt fragment · Source · Verbatim quote · Model tag · Evidence type. Dialogue inside `<d>` tags or quotation marks stays in the video's language in this repo; fragments show it as `…`.

## Which prompt techniques did this repo test on H3/FastH3, with what setup, and what were the outcomes?

### Takeaway
Only one controlled prompt comparison exists: MiniMax's six-section rewriter format against the planner's shorter form, on local FastH3 Omni, one scene, two seeds each (4 takes). The vendor's six-section form passed every axis in both seeds and the planner's form failed the dialogue axis once; the compiler stayed unchanged only because a decision rule written beforehand required a failure in both seeds. Everything else "tested" is a smoke test, a single observed failure, or second-hand gateway timing.

### Cited Findings

#### R1. MiniMax six-section prompt format vs the planner's short form
- **Technique:** Write an H3 reference prompt in MiniMax's prompt-rewriter six-section layout (`subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music`, with `[Shot N] At MM:SS.mmm` cuts) instead of a short ordered prose prompt.
- **Topic category:** structure/format
- **Example prompt fragment:** `subject_definitions:` / `<Subject 1> is Mina, the woman in <Picture 1>, with shoulder-length black hair, a blue knitted cardigan and a white shirt.` / `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).` / … `detailed_description:` / `[Shot 2] At 00:03.292, the shot cuts to a close-up at eye level of <Subject 2> (S2), Jun.` / `overall_soundscape: Quiet indoor room tone continues throughout the scene.` / `non_diegetic_music: N/A`
- **Source:** [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:3-30, 43-46, 58-80, 84-113](docs/loops/037-model-prompt-guidance/h3-prompt-structure.md); [skills/generate-cut-videos/references/prompt-h3.md:57-63](skills/generate-cut-videos/references/prompt-h3.md); [CLAUDE.md:805-810](CLAUDE.md); vendor format: [MiniMax H3 ref-en.txt](https://github.com/MiniMax-AI/MiniMax-H3/blob/199b7d0e1fd95e7b3eafa8c15eca692534142427/skills/h3-prompt-writing/references/ref-en.txt)
- **Verbatim quote:** "B passed every axis in both seeds. A failed one axis, Lines, in one seed. The rule asks for an axis A fails in both seeds, so the compiler is unchanged" (h3-prompt-structure.md:76-78); "One scene and two seeds per form cannot rank the forms" (:78-79).
- **Model tag:** H3-specific (local FastH3 Omni 8-bit distilled only; hosted and gateway H3 not rendered)
- **Evidence type:** tested here — 1 scene, 2 shots, 2 Korean lines, 158 frames at 384×512, seeds 11 and 22, 4 takes (A11, B11, B22, A22). Axes: Lines (Qwen3-ASR 1.7B transcript, nobody listened), Cut (ffmpeg scene change), Cast (sampled frames). Confounds stated by the record: B was hand-written and carried extra appearance words, a setting sentence and a room-tone line, so "A and B therefore differ in more than layout" (:29-30). Voice likeness and lip sync were not judged (:48). Result leans *toward* the vendor's format descriptively; the repo kept its own form by pre-registered rule, not because it performed better.

#### R2. FastH3 dialogue turn with subject, picture, audio and speaker ID, words in `<d>[Language] …</d>`
- **Technique:** Bind each spoken turn to its subject, identity picture, voice sample and a stable speaker ID, and wrap only the language tag and the words in `<d>…</d>`.
- **Topic category:** dialogue & audio
- **Example prompt fragment:** `<Subject 1> (Mina, <Picture 1>, <Audio 1>) (S1) says <d>[Korean] …</d>` then `Hard cut to the next camera setup.`
- **Source:** [skills/generate-cut-videos/references/prompt-h3.md:49-51](skills/generate-cut-videos/references/prompt-h3.md); [server/src/scene-prompt-profile.ts:351](server/src/scene-prompt-profile.ts); [docs/video-models.md:1104-1106](docs/video-models.md); vendor label table [docs/research/2026-11-25-reference-limits/index.html:323-333](docs/research/2026-11-25-reference-limits/index.html); transcripts [h3-prompt-structure.md:58-68](docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)
- **Verbatim quote:** "Each line becomes `<Subject N> (<Name>, <Picture i>, <Audio j>) (SN) says <d>[<Language>] <words></d>`, and dialogue that contains `<d>` is refused" (video-models.md:1106); failing take: "A with seed 22 adds a "네" at the cut, loses "뒷" and repeats "잠갔습니다"" (h3-prompt-structure.md:65-66).
- **Model tag:** H3-specific (FastH3 writer; the `(S1)` and `<d>[Language]` labels come from MiniMax's guide)
- **Evidence type:** tested here — the same 4 FastH3 takes as R1. The planner's turn wording above appears only in prompt A, which passed the Lines axis in 1 of 2 seeds (A seed 22 failed). Prompt B words its turns differently (`<Subject 1> (S1) … says in the voice timbre referenced from <Audio 1>, <d>[Korean] …</d>`, h3-prompt-structure.md:105-106) and passed 2 of 2. All reads are ASR-only. Vendor label convention (`(S1)`, `<d>[Language]`) adopted in both.

#### R3. Plain-background identity pictures can replace the set in a close-up (observed, no rule written)
- **Technique:** Watch close-ups whose only identity source is a face picture on a plain backdrop; the backdrop can replace the scene's room. (Observation only; no prompt rule was derived.)
- **Topic category:** image/first-frame
- **Example prompt fragment:** `<Subject 3> is the bank counter setting in <Picture 3>, with a wooden service counter, a brass desk lamp and a window on the left.` (prompt B's setting subject; B with seed 22 still leaked)
- **Source:** [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:71-74, 88](docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)
- **Verbatim quote:** "In both A takes and in B with seed 22 the close-up's background is the plain grey of Jun's face picture and not the room; in A with seed 11 it is an office. No axis covers the background."
- **Model tag:** H3-specific (FastH3 Omni)
- **Evidence type:** tested here — seen in 3 of 4 takes; not scored by the pre-registered axes; no prompt or reference rule followed.

#### R4. Check generated takes for a replay of the voice sample itself
- **Technique:** Bind a voice sample for timbre only and tell the model to speak the authored words, then check the take's waveform for a full-sample replay before adopting it.
- **Topic category:** negatives & failure avoidance
- **Example prompt fragment:** `Mina (speaker mina), shown in <Picture 1>, uses <Audio 1> for voice timbre only. Speak the authored shot dialogue, not the sample's words.`
- **Source:** [docs/fasth3-omni.md:41-48](docs/fasth3-omni.md); [server/src/scene-prompt-profile.ts:285](server/src/scene-prompt-profile.ts); [docs/video-models.md:1108](docs/video-models.md)
- **Verbatim quote:** "On the Mac test, a take generated the requested Vietnamese line and replayed its Korean reference recording later in the same shot. The waveform check reports the reference index, time and correlation for a possible full-sample replay." (fasth3-omni.md:43-46); "Short phrases or paraphrases can escape the waveform check." (:47-48)
- **Model tag:** H3-specific (FastH3 Omni)
- **Evidence type:** repo rule derived from observed failure — 1 take. The `voiceReferenceCheck` waveform check and the listen-before-adoption rule follow from it. The replay observation is undated in the doc; the prompt sentence was introduced for MSR in commits `ae8968ac` (2026-10-18) and `6ce1e3ab` (2026-10-30), and nothing shows it prevents the replay.

#### R5. FastH3 request basics: streaming, 124 frames, 8 steps, small canvas for tests
- **Technique:** Call the local FastH3 pack with `"stream": true` (SSE progress), the 17k+5 frame count, exactly 8 steps and a fixed seed; use a small canvas for integration tests.
- **Topic category:** parameters (duration, resolution, frames)
- **Example prompt fragment:** `{"prompt":"The person in <Picture 1> waves. Birds chirp.","referenceImagePaths":["/absolute/character.png"],"width":768,"height":448,"numFrames":124,"seed":2026}`
- **Source:** [docs/fasth3-omni.md:78-86, 103-111](docs/fasth3-omni.md); [docs/video-models.md:1029-1032, 1067-1081](docs/video-models.md); render times [h3-prompt-structure.md:52-62](docs/loops/037-model-prompt-guidance/h3-prompt-structure.md)
- **Verbatim quote:** "The streaming adapter wrote an MP4 in 244 seconds. ffprobe confirmed H.264, 24 fps, 124 frames (5.166667 seconds), AAC stereo at 32 kHz." and "The earlier 768x448 non-streaming request disconnected before completion; SSE progress handling fixes that client timeout." (fasth3-omni.md:105-110)
- **Model tag:** H3-specific (FastH3 Omni on M4 Max, MLX-Serve 26.10.3)
- **Evidence type:** tested here — 1 smoke take (1 image, seed 2026, 384×256, 124 frames, 8 steps); "an integration smoke test, not a quality or speed benchmark". Loop 037's 158-frame takes at 384×512 took 1,036–1,428 s wall-clock under load from other sessions.

#### R6. Gateway H3 canvas and sampling-step budget
- **Technique:** Save 576×1024 (9:16) / 1024×576 (16:9) for gateway H3; use 736×1280 only by explicit choice, and then cap `numInferenceSteps` at about 18 for a full-length scene so the job fits the backend's 1,800 s limit.
- **Topic category:** parameters (duration, resolution, frames)
- **Example prompt fragment:** `video_plan.args: {numInferenceSteps: 18, referenceImageShortEdge: 2048}` (settings, not prompt text)
- **Source:** [skills/_shared/model-settings.md:122-130](skills/_shared/model-settings.md); [skills/_shared/video-routing.md:75](skills/_shared/video-routing.md); [docs/loops/040-speaker-scene-references/loop.md:7, 32](docs/loops/040-speaker-scene-references/loop.md); [docs/video-models.md:107](docs/video-models.md)
- **Verbatim quote:** "At 736x1280 an H3 scene of 345 frames ran about 66 s per sampling step on production (2026-11-27): keep `numInferenceSteps` at about 18 or fewer to stay inside the backend's 1,800 s limit, since an omitted value means the model default of 50." (model-settings.md:127-130); "two-person H3 scenes (two faces, two voices, one opening picture, 124 frames, 14 steps) rendered on the backend at 576x1024 (job ede89f77…, 313.5 s, 58.9 GiB peak) and 736x1280 (job 3a4019ef…, 380.7 s, 58.9 GiB peak)" (040 loop.md:7)
- **Model tag:** H3-specific (gateway `minimax-h3`)
- **Evidence type:** tested here (timing and memory only, second-hand) — reported by the gateway session: 2 jobs plus 1 step-time measurement; loop 040 says "the H3 step advice scales one production measurement linearly" (:32). The job history read on 2026-11-25 was "2 succeeded, 3 failed" (video-models.md:107). No output-quality judgment on any of these.

#### R7. Compare a take's spoken words against the authored lines before selecting it
- **Technique:** Transcribe the take's native soundtrack and compare it line by line with the board before choosing the take; replay disagreements; treat ASR as a locator, not a verdict.
- **Topic category:** iteration workflow
- **Example prompt fragment:** (workflow; compares the take with each authored `<d>[Korean] …</d>` / `"…"` turn)
- **Source:** [skills/generate-cut-videos/SKILL.md:71](skills/generate-cut-videos/SKILL.md); [docs/loops/037-model-prompt-guidance/h3-prompt-structure.md:36-37, 65-68](docs/loops/037-model-prompt-guidance/h3-prompt-structure.md); [docs/loops/042-scene-voice/verify-6.md:13](docs/loops/042-scene-voice/verify-6.md)
- **Verbatim quote:** "When a take contains dialogue, record the observed words with `video_status action:compare_dialogue` before selecting it. Replay disagreements with automatic transcription." (SKILL.md:71); "a misheard syllable cannot be told apart from a spoken one without listening, and nobody listened." (h3-prompt-structure.md:66-68)
- **Model tag:** generic video prompting (used on FastH3 takes in loop 037; the H3 one-shot path was fixed so its submitted turns are recorded for this comparison)
- **Evidence type:** untested rule — the workflow's effect on take quality was never tested; its method (Qwen3-ASR 1.7B transcripts) was used to score the 4 loop-037 takes.

### Inferences
- The single controlled comparison (R1) points weakly in the vendor's favour on dialogue accuracy (B 2/2 exact, A 1/2), but the sample (1 scene, 2 seeds) and the confound (B had more descriptive words) make it inconclusive; the repo itself says it is "a reason to compare again on more scenes" ([docs/loops/037-model-prompt-guidance/loop.md:169-171](docs/loops/037-model-prompt-guidance/loop.md)).
- In loop 037 form B stated `At 00:03.292` and cut at 3.17 s in both seeds; A cut at 2.58 s and 2.17 s (table at h3-prompt-structure.md:60-63). Prompt A's text is not reproduced in the record, so whether A stated any time is not checked: the FastH3 writer puts no time on a plain hard cut (`server/src/scene-prompt.ts:97`) but does write `At N seconds:` rows for image cues, timed lines and audio cues (`scene-prompt.ts:120`). This is not evidence that H3 honours timestamps; 2 takes per form, and timing was not an axis.

### Gaps
- No render on hosted MiniMax H3 at all (no key). No controlled prompt test on gateway H3; its only quality-relevant evidence is the doorstep scene (2 takes) and the gateway session's job reports.
- Voice likeness, lip sync and listener silence were never measured on any H3 build.
- Reference-video and audio-reference inputs on FastH3 "have serialization tests but have not had separate real-model generation tests" ([docs/fasth3-omni.md:110-111](docs/fasth3-omni.md)).

## Which vendor recommendations were adopted, rejected, or left untested, and why?

### Takeaway
The repo adopted MiniMax's labels (`<Picture N>`, `<Audio N>`, `(S1)`, `<d>[Language]`) on FastH3, a plain-ordinal dialect on hosted H3, and named `{cast.role}` slots on gateway H3. It did not adopt the six-section rewriter format (kept own form after R1), went against the vendor's timestamped `[Shot N] At MM:SS` cuts on gateway H3 by owner directive, left the hosted Context-IR rewriter unexposed and disables Max's prompt expansion. Almost every wording rule (camera, continuity, sound, delivery) is compiled and checked at plan level but has no rendered take behind it.

### Cited Findings

#### R8. Voice-timbre binding sentence, reworded per build
- **Technique:** Bind each voice sample to one speaker in a sentence that limits it to timbre (and accent), separate from the dialogue words.
- **Topic category:** subject & reference binding
- **Example prompt fragment:** vendor: `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).` / gateway: `{mina.voice} guides speaker 1 for timbre and accent only.` / hosted: `Mina (speaker mina), shown in reference image 1, uses reference audio 1 for voice timbre and accent only. Speak the authored shot dialogue, not the sample's words.`
- **Source:** [skills/generate-cut-videos/references/prompt-h3.md:36-37](skills/generate-cut-videos/references/prompt-h3.md); [docs/research/2026-11-25-reference-limits/index.html:260](docs/research/2026-11-25-reference-limits/index.html); [docs/video-models.md:1611-1616](docs/video-models.md); [server/src/h3-scene.ts:448-454](server/src/h3-scene.ts); [server/src/scene-prompt-profile.ts:285](server/src/scene-prompt-profile.ts)
- **Verbatim quote:** "The prompt guide binds it in a sentence of the form `<Audio 1> is the voice-timbre reference for <Subject 1> (S1).`" (prompt-h3.md:36-37); "MiniMax's API example reads "Voice timbre follows reference audio 1"" (video-models.md:1611); "MiniMax states no limit on speakers and no claim of voice consistency across renders." (:1617)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (as quoted by the repo), adopted with rewording; FastH3 variant rendered in R1's 4 takes (voice not judged); hosted and gateway variants untested. The vendor lets a speaker without a sample be voiced from description ("in a casual young male voice", reference-limits:260); the plugin instead refuses an on-screen speaker without a pinned sample (`character_voice_required`, video-models.md:1103).

#### R9. Per-build reference labels and cut separators
- **Technique:** Use the label dialect the selected H3 surface documents: `<Picture N>`/`<Video N>`/`<Audio N>` with "Hard cut to the next camera setup." on FastH3; plain `reference image N`/`reference audio N` with "Cut to the next view." on hosted H3; named `{castId.face}`/`{castId.voice}`/`{shotId.image}` on gateway H3 (the gateway numbers them). On FastH3, a reference video that carries sound takes an `<Audio N>` number before the standalone voice samples.
- **Topic category:** structure/format
- **Example prompt fragment:** FastH3: `… <d>[Korean] …</d> Hard cut to the next camera setup.` / hosted: `Mina (reference image 1, reference audio 1): "…" Cut to the next view.`
- **Source:** [skills/generate-cut-videos/references/prompt-h3.md:47-55](skills/generate-cut-videos/references/prompt-h3.md); [server/src/scene-prompt.ts:97-98](server/src/scene-prompt.ts); [docs/video-models.md:1109-1114, 1620-1630](docs/video-models.md); [docs/research/2026-11-25-reference-limits/index.html:262-273](docs/research/2026-11-25-reference-limits/index.html); [docs/research/2026-11-24-video-model-prompting/README.md:73](docs/research/2026-11-24-video-model-prompting/README.md)
- **Verbatim quote:** "MiniMax documents three styles: plain ordinals in the API examples … "Image 1: …" in the feature gallery … `<Subject N>`, `<Picture N>`, `<Video N>` and `<Audio N>` in the guide" (video-models.md:1621-1627); "The prompt guide says something else: "An ordinary reference video does not create <Audio N> merely because the file contains sound." The pipeline labels every soundtracked video." (reference-limits:273)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (as quoted by the repo) + repo convention. FastH3 form rendered in R1 (cut axis passed 4/4); hosted dialect untested; soundtrack renumbering untested in render (guide and diffusers pipeline disagree; plugin follows the pipeline and counts soundtracks with ffprobe).

#### R10. Untimed shots on gateway H3: one scene duration, cuts cued by action, no clocks
- **Technique:** Give the scene or part one `h3Pacing.seconds`, leave shot durations/frame ranges/beat timestamps empty, cue each view change by a visible action, gesture or line, and strip any "at N seconds" clock from the prompt — against the vendor's own `[Shot 2] At 00:03.000` examples.
- **Topic category:** multi-shot & pacing
- **Example prompt fragment:** `Choose when to change views from the action, dialogue and reactions.` / `[Shot 2] … He nods toward the back of the room.` (no time)
- **Source:** [CLAUDE.md:1231-1233](CLAUDE.md); [server/src/h3-scene.ts:43-60, 516-518, 599, 610-614](server/src/h3-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:12-14](skills/generate-cut-videos/references/prompt-h3.md); [skills/generate-cut-videos/SKILL.md:69](skills/generate-cut-videos/SKILL.md); vendor cut label [docs/research/2026-11-25-reference-limits/index.html:331](docs/research/2026-11-25-reference-limits/index.html)
- **Verbatim quote:** "Choose one `h3Pacing.seconds` value for the scene or part. Leave shot durations, frame intervals and motion beat offsets empty. H3 uses the opening and closing shot compositions as untimed guides." (CLAUDE.md:1233); code warning: "h3_prompt_clock_removed: the stored prompt stated a shot time, which H3 does not take." (h3-scene.ts:614); vendor table row: "`[Shot 2] At 00:03.000, the shot cuts to …` — A cut, with the time the author's examples give it." (reference-limits:331)
- **Model tag:** H3-specific (gateway H3 writer). The FastH3 and hosted writers write no time on a plain hard cut (`server/src/scene-prompt.ts:97-98`) but can emit `At N seconds:` rows for image cues, timed lines and audio cues (`scene-prompt.ts:120`)
- **Evidence type:** untested rule (owner directive 2026-12-04). Goes against the vendor's timed example format; no H3 render compared timed vs untimed cuts. The only related data: loop 037 on FastH3 (R1 inferences, 2 takes per form). A second-hand LTX observation (cuts asked at frames 48/49 landed at 37/44, reference-limits:830) concerns a different model.

#### R11. One numbered `[Shot N]` paragraph per camera setup and per speaker
- **Technique:** Write one numbered paragraph per shot, start a new shot at each speaker change (even in the same framing), and keep each camera move, its guide pictures and its line inside its own paragraph.
- **Topic category:** multi-shot & pacing
- **Example prompt fragment:** `Change views at the numbered shot boundaries. Play the guides within each setup continuously.` / `[Shot 1] Opening composition {opening.image}. …` / `[Shot 2] …`
- **Source:** [server/src/h3-scene.ts:503, 599, 622-627](server/src/h3-scene.ts); [CLAUDE.md:493](CLAUDE.md); [docs/loops/047-scene-camera-anchors/verify-1.md:8-10](docs/loops/047-scene-camera-anchors/verify-1.md)
- **Verbatim quote:** "scene_camera_scope: use one numbered [Shot N] paragraph per setup so each camera anchor stays with its shot." (h3-scene.ts:627); "Each shot has at most one speaking character across on-screen speech, off-screen speech, narration and inner thoughts." (CLAUDE.md:493)
- **Model tag:** H3-specific for the `[Shot N]` grammar (vendor label); the one-speaker-per-shot rule is generic across models
- **Evidence type:** untested rule — vendor label adopted; plan-level checks only. An adversarial review found a cut written into a move's path was accepted inside one H3 shot paragraph (047 verify-1:10), i.e. the structure check is about inputs, not output.

#### R12. Reference continuity fields: opening, bridge, closing and ordered groups
- **Technique:** Before drawing pictures, state who is where in the opening picture from the viewer's side, the visible event that explains each change in distance/viewpoint/screen direction (`bridge`), the final composition, and group cards by story event; the compiler writes them as a spatial-continuity line and per-group actions.
- **Topic category:** multi-shot & pacing
- **Example prompt fragment:** (illustrative; the prefix is verbatim from h3-scene.ts:589) `Spatial continuity: The car pulls visibly ahead of the cyclist; keep both on the same road heading screen-right.` / `Across shots 2–3: …`
- **Source:** [skills/storyboard/references/scene-video-inputs.md:7](skills/storyboard/references/scene-video-inputs.md); [server/src/h3-scene.ts:173-175, 480, 492-496, 589](server/src/h3-scene.ts); [skills/storyboard/references/action-direction.md:78-85](skills/storyboard/references/action-direction.md)
- **Verbatim quote:** "In `bridge`, describe the visible event that explains the change in distance, viewpoint or screen direction. … For example, keep a car and bicycle side by side until the car visibly pulls ahead, then show the departing car beyond the cyclist. H3 uses these two pictures as untimed composition guides." (scene-video-inputs.md:7)
- **Model tag:** H3-specific (gateway H3; refused without it: `scene_reference_continuity`)
- **Evidence type:** untested rule (repo design; no rendered comparison).

#### R13. Keep the speaking face visible through the line; name the subject of reaction/insert/rear shots
- **Technique:** For dialogue framed on the speaker, tell H3 to keep the speaking face visible through the line; for a listener reaction, prop insert or rear view, name the intended subject and crop explicitly.
- **Topic category:** camera
- **Example prompt fragment:** `Keep the speaking face visible in this framing through the line. {jun.face} speaks in the voice of {jun.voice}: "…"`
- **Source:** [skills/generate-cut-videos/references/prompt-h3.md:14-15](skills/generate-cut-videos/references/prompt-h3.md); [server/src/h3-scene.ts:465-470](server/src/h3-scene.ts); related plan-level finding [docs/loops/039-storyboard-attributes/verify-3.md:12](docs/loops/039-storyboard-attributes/verify-3.md)
- **Verbatim quote:** "For dialogue framed on the speaker, keep the speaking face visible through the line. Identify the intended subject and crop for a listener reaction, prop insert or rear view." (prompt-h3.md:14-15); reviewer reproduction: "A close-up of a watch with an empty cast introduced a human face in Seedance, LTX, Veo and FastH3." (039 verify-3:12)
- **Model tag:** H3-specific wording (gateway writer); the crop issue was found on all writers
- **Evidence type:** untested rule (commit `90dd8cfd` "Preserve speaking faces and shot compositions in H3 scene prompts"); the 039 finding is a compiled-prompt reproduction, not a render.

#### R14. Micro camera move worded as "small amplitude at slow speed"
- **Technique:** For a breath-sized move, give speed and amplitude separately in H3's own vocabulary instead of a plain verb (Seedance 2.5 gets "slightly"; LTX/Veo get the plain verb plus a landing).
- **Topic category:** camera
- **Example prompt fragment:** `The camera pushes in with small amplitude at slow speed toward Mina.`
- **Source:** [server/src/video-prompt.ts:86-91](server/src/video-prompt.ts); [docs/loops/050-subtle-camera-moves/loop.md:23, 61-65](docs/loops/050-subtle-camera-moves/loop.md); [skills/storyboard/references/directing-grammar.md:486-493](skills/storyboard/references/directing-grammar.md); [skills/generate-cut-videos/references/prompt-h3.md:16-17](skills/generate-cut-videos/references/prompt-h3.md) citing the [H3 motion guide](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md)
- **Verbatim quote:** "A micro move reads `with small amplitude at slow speed` on MiniMax H3 and `slightly` on Seedance 2.5." (050 loop.md:23); "No take was rendered. Whether a model follows the micro wording, the cropped landing or the reference pair is not measured." (:63)
- **Model tag:** H3-specific
- **Evidence type:** untested rule — wording derived from the vendor guide's advice to "give speed and amplitude separately" (paraphrased by the repo); 0 takes.

#### R15. Full camera move as ordered start/via/end pictures inside one shot; reasoned holds as a static sentence
- **Technique:** For a full move, name the cue, the path relative to a subject or landmark, and the landing, and bind ordered start, optional via and end guide pictures in the same shot paragraph; for a reverse tracking shot say who stays in front of the camera, what cues the move and what is visible at the landing. A held beat gets an explicit static sentence; a beat left `unset` gets no camera sentence.
- **Topic category:** camera
- **Example prompt fragment:** (first sentence illustrative; `One uninterrupted camera move: …` and the hold sentence verbatim from h3-scene.ts:430, 443) `The camera tracks backward ahead of Mina as she walks to the door. One uninterrupted camera move: start {s2-guide-1.image}, via {s2-guide-2.image}, end {s2-guide-3.image}.` / `Hold the camera fixed for this setup.`
- **Source:** [server/src/h3-scene.ts:427-444](server/src/h3-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:8-12](skills/generate-cut-videos/references/prompt-h3.md); [skills/generate-cut-videos/SKILL.md:69](skills/generate-cut-videos/SKILL.md); [docs/loops/046-scene-camera/verification.md:24-25](docs/loops/046-scene-camera/verification.md); [docs/loops/050-subtle-camera-moves/loop.md:57](docs/loops/050-subtle-camera-moves/loop.md)
- **Verbatim quote:** "For a reverse tracking shot, name who stays in front of the camera, what action cues the move, and what must be visible at the landing." (prompt-h3.md:10-11); "A low shoe-level tracking shot needs shoes and passing ground in view." (SKILL.md:69); "No new media was submitted or rendered for this review. … A new take would be required to measure camera motion on screen." (046 verification.md:25)
- **Model tag:** H3-specific (gateway writer)
- **Evidence type:** untested rule — plan-level only. Known defect left open: "the committed build writes a full move's sentence in the shot header and in the shot body" (050 loop.md:57).

#### R16. English prompt; only dialogue (and quoted prop lettering) in the video's language
- **Technique:** Write every direction in English and keep the dialogue, inside quotation marks or `<d>` tags, in the story's language; translate authored voice descriptions to English.
- **Topic category:** structure/format
- **Example prompt fragment:** `{mina.face} speaks in the voice of {mina.voice}: "…"`
- **Source:** [CLAUDE.md:814-817](CLAUDE.md); [server/src/h3-scene.ts:451, 677-679](server/src/h3-scene.ts)
- **Verbatim quote:** "Every video prompt is English on every adapter, Seedance 2.5 included. Only dialogue uses the video's language, inside quotation marks." (CLAUDE.md:814-815)
- **Model tag:** generic video prompting (enforced on all adapters, including all H3 builds)
- **Evidence type:** untested rule (user directive 2026-10-31, enforced by refusal on every adapter). It contributed to the doorstep failure (R26) because it once pushed a prop's words out of the prompt.

#### R17. No background score in the H3 prompt; score comes from a separate music model
- **Technique:** End the scene prompt with an explicit dry-music sentence and refuse any background-score direction; describe only in-scene sources (a radio, a band) as sound.
- **Topic category:** dialogue & audio
- **Example prompt fragment:** `No background music. Preserve the sounds made within the scene.`
- **Source:** [server/src/h3-scene.ts:115-151, 604-607, 616-620](server/src/h3-scene.ts); [CLAUDE.md:630, 1227](CLAUDE.md); [skills/generate-cut-videos/SKILL.md:67](skills/generate-cut-videos/SKILL.md)
- **Verbatim quote:** "For new H3 takes use native speech and scene sound. Generate new score only with ACE" (CLAUDE.md:630); "H3 native music is composed per part, so a seam can change the music." (CLAUDE.md:1227-1228)
- **Model tag:** H3-specific (gateway H3)
- **Evidence type:** untested rule (user directive). The per-part music observation is stated without a recorded sample; the vendor format's `non_diegetic_music` section exists, and the repo deliberately sets it to none.

#### R18. Environmental sound after the action, per-shot sounds at their source
- **Technique:** Put continuous ambience in its own line after the action, give each shot's diegetic sound with its visible source, and carry native sound effects (with their onset) into the request.
- **Topic category:** dialogue & audio
- **Example prompt fragment:** (illustrative; the `Environmental sound:` and `Sound:` prefixes are verbatim from h3-scene.ts:521, 591) `Environmental sound: quiet indoor room tone continues throughout.` / `Sound: the key scrapes the wood only as it moves.`
- **Source:** [server/src/scene-prompt-profile.ts:15](server/src/scene-prompt-profile.ts); [server/src/h3-scene.ts:520-521, 591](server/src/h3-scene.ts); [docs/research/2026-11-24-video-model-prompting/README.md:61-71](docs/research/2026-11-24-video-model-prompting/README.md); [docs/loops/047-scene-transitions/verify-11.md:5](docs/loops/047-scene-transitions/verify-11.md)
- **Verbatim quote:** hosted writing guide: "Describe visual changes and attributed dialogue in chronological order. Place continuous ambience after the action." (scene-prompt-profile.ts:15); "The base guide places shot visuals, action and dialogue together and describes environmental sound and score separately." (README.md:71); plan-level defect: "a native sound.effects row specified a bicycle bell at 0.08 seconds … the H3 and Seedance request plans contained neither the bell nor the offset." (047 verify-11:5)
- **Model tag:** H3-specific (vendor layout adopted on hosted and gateway writers)
- **Evidence type:** vendor statement (as paraphrased by the repo), adopted; the missing-bell issue is a plan-level reviewer finding; no rendered check of ambience placement.

#### R19. Off-screen, narration and inner-thought delivery lines
- **Technique:** Mark an off-screen line, narration or inner thought explicitly, with "lips still" for voiced thoughts and narration, and keep the line in its speaker's pinned voice.
- **Topic category:** dialogue & audio
- **Example prompt fragment:** `Private inner voice, lips still in the voice of {mina.voice}: "…"` / `The speaker remains off screen. {jun.face} speaks in the voice of {jun.voice}: "…"`
- **Source:** [server/src/h3-scene.ts:456-471](server/src/h3-scene.ts)
- **Verbatim quote:** "'Private inner voice, lips still' … 'Narration over the picture, lips still' : 'Voice from outside the frame'" (h3-scene.ts:461-462)
- **Model tag:** H3-specific (gateway writer)
- **Evidence type:** untested rule.

#### R20. Staged action exchanges: one shot and one named picture per phase
- **Technique:** For a fight or other staged contact, plan each exchange as start, change (contact) and reaction shots, each with its own opening picture, and name each phase picture inside its own shot paragraph.
- **Topic category:** motion & physics
- **Example prompt fragment:** (illustrative; first sentence verbatim pattern from h3-scene.ts:512) `[Shot 3] Use {s3.image} as the composition guide for this shot. The flash pushes the orange robot past the floor stripe.`
- **Source:** [CLAUDE.md:5-25](CLAUDE.md); [docs/loops/050-action-exchanges/verify-3.md:45-50](docs/loops/050-action-exchanges/verify-3.md); [skills/storyboard/references/action-direction.md:86-111](skills/storyboard/references/action-direction.md); MiniMax reference workflow cited at action-direction.md:103 (https://design.minimax.io/tools/minimax-h3-comfyui)
- **Verbatim quote:** "On H3, the plan names every phase picture in its shot paragraph." and "A stored prompt that does not name a picture is refused on H3 with `action_picture_unnamed`." (050 verify-3:47-50); "These checks read the inputs; whether a model follows the pictures is not measured." (CLAUDE.md, Action exchanges section)
- **Model tag:** H3-specific in its prompt naming (the phase plan is generic)
- **Evidence type:** untested rule — plan-level verification only.

#### R21. Source-video edit and motion-reference wording: say which property to borrow
- **Technique:** When a clip is sent, tell H3 exactly what it contributes (movement and timing, or camera path) while the stills supply the cast, setting and sequence.
- **Topic category:** motion & physics
- **Example prompt fragment:** `Edit <Video 1> using its movement and timing. Follow the storyboard pictures for the cast, setting and sequence.` / `<Video 2> guides camera movement and timing.`
- **Source:** [server/src/h3-scene.ts:177-178, 587-588](server/src/h3-scene.ts); [docs/research/2026-11-24-video-model-prompting/README.md:73](docs/research/2026-11-24-video-model-prompting/README.md); [skills/storyboard/references/action-direction.md:61](skills/storyboard/references/action-direction.md)
- **Verbatim quote:** "A camera reference should say which property to borrow, such as the path of the camera through the counter, while the still supplies the actor." (README.md:73)
- **Model tag:** H3-specific
- **Evidence type:** untested rule. Gateway scene mode refuses motion references without a `sourceVideoPath` edit; reference videos on FastH3 have only serialization tests.

#### R22. Hosted H3: references and a pinned first frame are mutually exclusive; name each picture's role
- **Technique:** On hosted reference mode, send the shot's start image as the last `reference_image` (it guides, it is not pinned) and add an "Image reference roles:" block naming what each picture is for.
- **Topic category:** image/first-frame
- **Example prompt fragment:** `Image reference roles:` (verbatim header from video-image-inputs.ts:329; the role lines under it were not read for this note)
- **Source:** [docs/video-models.md:1604-1607, 1618-1619](docs/video-models.md); [server/src/video-image-inputs.ts:329](server/src/video-image-inputs.ts); [docs/video-models.md:1053-1057](docs/video-models.md) (FastH3: "A reference image guides identity and composition. It does not pin the first frame")
- **Verbatim quote:** "**First frame with references:** not allowed. "Image-to-video and reference-to-video are mutually exclusive" [1]. The plugin sends the start image as the last `reference_image`, so the opening frame is not pinned." (video-models.md:1618-1619)
- **Model tag:** H3-specific (hosted MiniMax H3)
- **Evidence type:** vendor statement (as quoted by the repo) + repo rule; untested (no hosted key, video-models.md:1692).

#### R23. Do not use the vendor's prompt rewriter; disable Max prompt expansion
- **Technique:** Keep the planner's (bounded, board-derived) prompt as the submitted text: do not route through MiniMax's H3-Context-IR rewriter or its `h3-prompt-writing` skill, and send `prompt_expansion_mode: "disabled"` on H3-Max.
- **Topic category:** other
- **Example prompt fragment:** `"extra": {"prompt_expansion_mode": "disabled"}` (request field on `MiniMax-H3-Max`)
- **Source:** [docs/video-models.md:1543, 1639-1642](docs/video-models.md); [docs/research/2026-11-24-video-model-prompting/README.md:59](docs/research/2026-11-24-video-model-prompting/README.md); [docs/loops/037-model-prompt-guidance/loop.md:63-64](docs/loops/037-model-prompt-guidance/loop.md); [docs/loops/036-prompt-ownership/loop.md:69-70](docs/loops/036-prompt-ownership/loop.md)
- **Verbatim quote:** "The model card "strongly recommend[s]" it [9]. The vendor offers this; the plugin does not expose it." (video-models.md:1641-1642, on Context-IR); "Max prompt expansion is disabled by the adapter to preserve the authored assignments." (README.md:59); rewriter skills are out of scope because "They would replace the bounded edit of 2026-11-25 and need the user's decision." (037 loop.md:63-64)
- **Model tag:** H3-specific (hosted MiniMax H3)
- **Evidence type:** vendor statement (as quoted by the repo) — recommendation rejected by design (prompt ownership stays with the scene author); the rewriter was never tried here.

#### R24. Name every composition picture in the shot that uses it (opening, middle, closing pose)
- **Technique:** Name the opening composition at the start of shot 1, the closing composition in the last shot, and each middle shot's own composition picture in that shot's paragraph; when the result depends on a final pose, add a closing reference "match the resulting pose" sentence. Pictures carry no time, so the prompt carries the cuts.
- **Topic category:** image/first-frame
- **Example prompt fragment:** `[Shot 1] Opening composition {opening.image}.` / `[Shot 2] Use {s2.image} as the composition guide for this shot.` / `As the action resolves, match the resulting pose and positions in {outcome.image}.`
- **Source:** [server/src/h3-scene.ts:485-514, 528-529](server/src/h3-scene.ts); [CLAUDE.md:1251-1253](CLAUDE.md); [skills/generate-cut-videos/references/prompt-h3.md:12-14](skills/generate-cut-videos/references/prompt-h3.md); [docs/research/2026-11-25-reference-limits/index.html:363, 782](docs/research/2026-11-25-reference-limits/index.html); [skills/storyboard/references/action-direction.md:80-85](skills/storyboard/references/action-direction.md)
- **Verbatim quote:** "The three shot pictures are untimed references. The model decides where each cut falls." (reference-limits:363); "Write each cut in the prompt. The shot pictures carry no time." (:782); "H3 names each middle shot's own composition picture in that shot's paragraph unless the author already placed it" (CLAUDE.md:1251-1252)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (untimed references, as read from the diffusers pipeline and guide) + repo rule derived from observed failure for the middle-shot naming (doorstep scene 2, see R25–R28); the rule was not re-rendered.

### Inferences
- Where the repo departs from the vendor (no six-section form, no timestamps on gateway H3, no Context-IR), the stated reasons are prompt ownership and owner directives, not measured H3 output. Only the six-section question was put to a render, and its result did not favour the repo's form.
- The repo's "inside the limits" guidance is careful to separate what the vendor *accepts* (9 pictures, 3 voices) from what its examples *show* (4 subjects, 4 pictures, 2 speakers); see R29.

### Gaps
- Whether H3 follows any of the camera, continuity, off-screen-delivery or text-policy sentences has not been measured on any H3 build.
- The vendor guide pages were read by the repo on 2026-11-25 to 2026-12-01; this note did not re-open them, so quotes attributed to MiniMax are as the repo quotes or paraphrases them.

## What failures were observed in real H3 takes, and which prompt rules came out of them?

### Takeaway
One gateway H3 scene (`doorstep-running-shoes` scene 2, a first take and one revision) is the repo's main real-take failure record: lines early, wrong prop words, a still frame over the end, a silent 19 s → 14.375 s squeeze from pacing, and a revision that resent the first request byte for byte. Five prompt/planning rules came out of it, none re-rendered. Other observed failures are FastH3-only (sample replay, a garbled line in one seed, grey-background close-ups).

### Cited Findings

#### R25. Pacing never shortens the board: refuse a scene longer than one request, split into parts
- **Technique:** Treat `h3Pacing.seconds` as the take length only; refuse a scene whose shots add up past 345/24 s (14.375 s) instead of squeezing it, and generate it in parts at a completed action.
- **Topic category:** multi-shot & pacing
- **Example prompt fragment:** (illustrative settings) `videoDirection.h3Pacing: {seconds: 12, brief: "Quiet tension at the door, relief when the owner answers."}`
- **Source:** [CLAUDE.md:1235-1247](CLAUDE.md); [server/src/h3-scene.ts:182-198](server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:69](skills/generate-cut-videos/SKILL.md)
- **Verbatim quote:** "Scene 2 of `doorstep-running-shoes` came out with every line early, the wrong words on the note and a still frame spliced over its end. Its board held 19 s across five shots; `h3Pacing` asked H3 for 14.375 s, its one-request ceiling, and nothing reported the squeeze" (CLAUDE.md:1237-1240); "pacing sets the take's length and never shortens the shots" (:1246-1247)
- **Model tag:** H3-specific (gateway H3)
- **Evidence type:** repo rule derived from observed failure — 1 scene, 2 takes; "These change no rendered take; none of the new prompts was rendered." (CLAUDE.md:1257-1258)

#### R26. Quote a prop's displayed words in the board language and allow exactly those words
- **Technique:** Put the words a prop shows in quotation marks in the story language inside the shot direction, and switch the global text-free sentence to one that allows only those quoted words on that object while still banning subtitles and captions.
- **Topic category:** negatives & failure avoidance
- **Example prompt fragment:** (first sentence illustrative; policy sentences verbatim from scene-acting.js:233-235) `She tapes a note reading "…" to the door.` + `No subtitles, captions, dialogue text, logos or watermarks, including during speech. The only visible writing is the quoted words an object in the scene displays, written exactly as quoted on that object.` (default otherwise: `Keep the entire video image text-free: no subtitles, captions, dialogue text, typography, letters, logos or watermarks, including during speech.`)
- **Source:** [CLAUDE.md:1240-1251](CLAUDE.md); [skills/_shared/scene-acting.js:233-235](skills/_shared/scene-acting.js); [server/src/h3-scene.ts:572-583, 615-619](server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:69](skills/generate-cut-videos/SKILL.md)
- **Verbatim quote:** "The English check refused the note's words, so they left the prompt, and the text-free sentence banned all letters." (CLAUDE.md:1240-1241); "a scene that quotes words outside its spoken lines gets a text sentence that allows exactly those words on their object and still bans subtitles and captions" (:1249-1251)
- **Model tag:** H3-specific (gateway H3; the text policy sentences are shared with other writers)
- **Evidence type:** repo rule derived from observed failure — wrong note words in 1 scene; not re-rendered. A warning `scene_quoted_words_omitted` flags lettering that sits only in the source action (h3-scene.ts:582).

#### R27. A revision must change the submitted request; a stored prompt goes to H3 as written
- **Technique:** Make revisions reach the wire: send the saved `videoDirection.prompt` verbatim (the planner appends only the missing text-free and music sentences), refuse a revision whose prompt, references and settings equal its base (`video_revision_unchanged`), refuse a stored prompt that drops an approved line, and warn about pictures the stored prompt never names.
- **Topic category:** iteration workflow
- **Example prompt fragment:** (stored prompt, unchanged by the planner) `[Shot 2] Use {s2.image} as the composition guide for this shot. …` + appended `No background music. Preserve the sounds made within the scene.`
- **Source:** [CLAUDE.md:688, 1252-1255](CLAUDE.md); [server/src/h3-scene.ts:609-621, 641-644](server/src/h3-scene.ts); commit `447ec85c` (2026-12-06) "Send stored H3 scene prompts as written and name camera drift"
- **Verbatim quote:** "The second take, a planned revision, sent the first take's request byte for byte: H3 does not send `videoDirection.prompt`, where the revision's wording had gone." (CLAUDE.md:1242-1244); "A `purpose:"revision"` plan that names a base and sends the same prompt, references and settings is refused as `video_revision_unchanged`" (:1253-1255)
- **Model tag:** H3-specific (gateway H3)
- **Evidence type:** repo rule derived from observed failure — 1 revision take.

#### R28. Opening positions: say where each person is in the opening picture, or write an off-screen start
- **Technique:** Identify each person from the viewer's perspective by side, depth, posture and a landmark (not coordinates or "third man"), and give anyone the opening picture does not show an off-screen starting place.
- **Topic category:** subject & reference binding
- **Example prompt fragment:** (illustrative, adapted from prompt B's blocking) `Mina stands behind the wooden counter on viewer-left; Jun stands in front of it on viewer-right with his mouth closed. The courier enters later from the door on the right.`
- **Source:** [CLAUDE.md:1255-1257](CLAUDE.md); [skills/storyboard/references/scene-video-inputs.md:7](skills/storyboard/references/scene-video-inputs.md); [skills/generate-cut-videos/SKILL.md:80](skills/generate-cut-videos/SKILL.md)
- **Verbatim quote:** "The opening-position refusal asks where each person is in the opening picture and to write an off-screen start for anyone it does not show." (CLAUDE.md:1255-1257); "Coordinates and phrases such as “third man” make poor identifiers." (SKILL.md:80)
- **Model tag:** generic video prompting (applies to all scene writers; reworded in the H3 failure review)
- **Evidence type:** untested rule (refusal wording revised after the doorstep review; not re-rendered).

#### R29. Keep filming the closing picture after the last line (no frozen tail)
- **Technique:** When the scene exits on an edit transition, reserve handle frames and tell the model to keep the closing picture in motion with no further speech; on a dip exit, hold normal exposure to the last frame.
- **Topic category:** negatives & failure avoidance
- **Example prompt fragment:** `After the final line and action, keep filming the closing picture in motion without further speech. Stay in this setting through the last frame.` / `Hold the closing view at its normal exposure through the last frame.`
- **Source:** [server/src/h3-scene.ts:191-198, 602-603](server/src/h3-scene.ts); [skills/produce/references/cinematic-edit.md:113](skills/produce/references/cinematic-edit.md); [CLAUDE.md:1237-1238](CLAUDE.md)
- **Verbatim quote:** "H3 reserves that tail on the final part of the scene." (cinematic-edit.md:113); failure context: "a still frame spliced over its end" (CLAUDE.md:1238)
- **Model tag:** H3-specific (gateway writer)
- **Evidence type:** untested rule. The link to the doorstep "still frame spliced over its end" is this note's inference from timing (rule added in commit `0146a8e1`, 2026-12-05, two days after the 2026-12-03 failure); no repo document ties them.

#### R30. "Speak only the written dialogue once"
- **Technique:** Tell the model to speak each authored line exactly once, let it finish naturally, and keep each voice through emotional changes.
- **Topic category:** dialogue & audio
- **Example prompt fragment:** `Speak only the written dialogue once. Let each line finish naturally. Keep each voice across changes in emotion.`
- **Source:** [server/src/h3-scene.ts:600](server/src/h3-scene.ts); commit `5f5d3ca1` (2026-12-01)
- **Verbatim quote:** "'Speak only the written dialogue once. Let each line finish naturally. Keep each voice across changes in emotion.'" (h3-scene.ts:600)
- **Model tag:** H3-specific (gateway writer)
- **Evidence type:** untested rule. Related observed failures exist (FastH3 A seed 22 inserted "네" and repeated "잠갔습니다", R2; gateway doorstep "every line early", R25), but no document records this sentence as their fix or measures its effect.

### Inferences
- The doorstep failures were mostly *pipeline* defects that silently changed the request (pacing squeeze, English check dropping prop words, stored prompt ignored), not evidence about H3's prompt comprehension. The derived rules make the request faithful to the board; whether H3 then follows it is untested.
- The FastH3 failures (replay of a sample, one garbled line, grey close-up backgrounds) are each single observations; only the replay produced a check.

### Gaps
- No re-render of the doorstep scene after the five rules, so their effect on "lines early" and "wrong note words" is unknown.
- The repo has no record of *why* gateway H3 jobs failed in the 2 succeeded / 3 failed history ([docs/video-models.md:107](docs/video-models.md)).

## What hard limits (frames, seconds, reference counts, prompt length) shape H3 prompts here?

### Takeaway
H3 ref2va takes at most 9 pictures, 3 audio clips, 3 videos and 12 files, frames on a 17k+5 grid from 124 to 345 (5.17–14.375 s at 24 fps). The production gateway narrows this further (2 character pictures with speakers first, 2 pinned voices, no reference videos except an edit source, no timed keyframes or supplied soundtrack). Prompt caps differ by surface (7,000 hosted, 8,000 gateway scene profile, 32,000 local plugin cap with the server limit unverified). These ceilings, not prompt style, drive most of the H3-specific planning rules.

### Cited Findings

#### R31. Reference budget: 9 pictures shared by identity, set, props and shot compositions; speakers first
- **Technique:** Count every picture against one pool of nine; give speakers their picture slots first (a pinned voice rides on its speaker's picture), use free slots for a declared silent lead, and carry other people inside the shot pictures.
- **Topic category:** subject & reference binding
- **Example prompt fragment:** `{mina.face} … {jun.face} … Opening composition {opening.image}.` (2 identity pictures + shot pictures)
- **Source:** [docs/research/2026-11-25-reference-limits/index.html:144-155, 216-256](docs/research/2026-11-25-reference-limits/index.html); [skills/generate-cut-videos/references/prompt-h3.md:30-35](skills/generate-cut-videos/references/prompt-h3.md); [CLAUDE.md:769-772](CLAUDE.md); [docs/loops/040-speaker-scene-references/loop.md:3](docs/loops/040-speaker-scene-references/loop.md); [docs/video-models.md:342, 1616, 1632](docs/video-models.md)
- **Verbatim quote:** "No source states a maximum number of characters or speakers: `<Subject N>` and `(S1)` are prompt text." and "The official English examples read for the study go no further than four subjects, four pictures and two speakers." (prompt-h3.md:31-34); "3 voices of up to 15 s at 32 kHz (the plugin binds 2 per scene)" (video-models.md:342)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (as read from the model card and diffusers code) + repo rule (production GPU budget, 2026-11-26/27). Conflict: hosted `minimax_reference` advertises 3 pinned voices (`maxPinnedVoicesPerRender: 3`, video-models.md:1616) but caps spoken shots at two characters (:1632); gateway binds 2.

#### R32. Fill leftover picture slots with middle-shot guides in priority order
- **Technique:** After cast and scene pictures, spend remaining slots (9 minus used) on guide frames: required frames and camera anchors first, then frames tagged speaker/angle/action start/reaction/result, in shot order; a required picture that does not fit forces a split into parts.
- **Topic category:** image/first-frame
- **Example prompt fragment:** `Shot 3 follows these visual states in order: {s3-guide-1.image} (reaction), {s3-guide-2.image}.`
- **Source:** [server/src/h3-scene.ts:394-426, 445-446](server/src/h3-scene.ts); [skills/storyboard/references/scene-video-inputs.md:29](skills/storyboard/references/scene-video-inputs.md)
- **Verbatim quote:** "With H3, Seedance reference and compatible Higgsfield reference operations, the planner uses remaining image slots for additional shot guides in order. An omitted required picture needs another generation part." (scene-video-inputs.md:29)
- **Model tag:** H3-specific (gateway writer)
- **Evidence type:** untested rule (code behaviour; no render compares guide counts).

#### R33. Frame grid 17k+5 from 124 to 345; FastH3 adapter allows 362; short scenes get a quiet tail
- **Technique:** Choose lengths on the 17k+5 ladder (124–345 frames at 24 fps, 5.17–14.375 s); render the next grid count above the authored length and trim back; for a scene shorter than 124 frames finish the dialogue inside the authored length and direct a quiet final hold (`holdToMinDuration`).
- **Topic category:** parameters (duration, resolution, frames)
- **Example prompt fragment:** `numFrames: 294` (= 17 × 17 + 5, 12.25 s) / `args.holdToMinDuration: true`
- **Source:** [server/src/genai-scene.ts:22-26, 92](server/src/genai-scene.ts); [skills/generate-cut-videos/references/prompt-h3.md:39-45](skills/generate-cut-videos/references/prompt-h3.md); [docs/video-models.md:1092-1093](docs/video-models.md); [skills/_shared/video-routing.md:75](skills/_shared/video-routing.md); [server/src/scene-prompt-profile.ts:51](server/src/scene-prompt-profile.ts); [docs/research/2026-11-25-reference-limits/index.html:201-215](docs/research/2026-11-25-reference-limits/index.html)
- **Verbatim quote:** "The local adapter accepts 124 to 362 frames. The model's published reference pipeline generates 5 to 15 seconds at 24 fps, which ends at 345 frames on the `17k+5` ladder" and "Whether the local build renders 362 frames as asked was not tested." (prompt-h3.md:41-45); "H3 renders 124..345 frames on its 17k+5 grid." (genai-scene.ts:92)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (diffusers/FastVideo code, model card "4 to 15 seconds") + repo rule; FastH3 frames past 345 give advice `frames_over_reference_pipeline`, not a refusal; 362 untested.

#### R34. Prompt length caps differ by H3 surface
- **Technique:** Keep the prompt under the surface's cap: hosted text item ≤ 7,000 characters; gateway H3 scene profile 8,000; local FastH3 plugin cap 32,000 (server limit unverified). The 2,000-character fitting steps in `CLAUDE.md` apply to LTX distilled, not H3.
- **Topic category:** parameters (duration, resolution, frames)
- **Example prompt fragment:** (limit; no prompt text)
- **Source:** [docs/research/2026-11-25-reference-limits/index.html:321](docs/research/2026-11-25-reference-limits/index.html) ("A text item holds at most 7,000 characters."); [docs/video-models.md:342, 1068, 1095](docs/video-models.md); [docs/video-models.md:1526](docs/video-models.md)
- **Verbatim quote:** "H3 scene profile of `/v1/generations` `mode:"scene"`: `<Picture N>` / `<Audio N>`, an 8000-character prompt" (video-models.md:341-342); "Prompt: the plugin allows 32,000 chars; the server limit is unverified." (:1095)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (vendor and gateway docs as quoted by the repo); untested near the caps.

#### R35. Inputs gateway H3 scene mode refuses: timed keyframes, end frames, supplied soundtrack, line timing cues, reference strength, audio alone
- **Technique:** Do not plan a gateway H3 scene around a timed keyframe, an end frame, a supplied soundtrack, a line pinned to a frame, a reference "strength", or audio without a picture; use untimed pictures and voice samples only (a motion clip only as a `sourceVideoPath` edit).
- **Topic category:** negatives & failure avoidance
- **Example prompt fragment:** (planning refusals: `scene_inputs_unsupported`, `H3 untimed picture references take no strength.`)
- **Source:** [server/src/h3-scene.ts:177-187, 680-681](server/src/h3-scene.ts); [skills/generate-cut-videos/SKILL.md:73](skills/generate-cut-videos/SKILL.md); [docs/research/2026-11-25-reference-limits/index.html:826](docs/research/2026-11-25-reference-limits/index.html); [docs/video-models.md:1566-1572](docs/video-models.md)
- **Verbatim quote:** "scene_inputs_unsupported: H3 scene mode takes untimed reference pictures and voice samples." (h3-scene.ts:181); "H3 scene mode: no reference videos | 3 allowed | Narrower than the model" (reference-limits:826); `fully_copy` "Whether the hosted API honours it is unverified." (video-models.md:1569-1570)
- **Model tag:** H3-specific (gateway H3)
- **Evidence type:** untested rule (repo refusals), with the vendor code statement "Audio alone refused" behind one of them.

#### R36. Voice sample preparation: 32 kHz, 2–15 s each, ≤ 15 s total
- **Technique:** Convert voice samples to 32 kHz mono PCM for the gateway encoder (hash the converted bytes), keep each sample 2–15 s and the set within 15 s on hosted/FastH3, and warn when a sample's own words overlap an authored line.
- **Topic category:** parameters (duration, resolution, frames)
- **Example prompt fragment:** (sample preparation; no prompt text)
- **Source:** [server/src/h3-scene.ts:153-168, 455](server/src/h3-scene.ts); [docs/video-models.md:342, 1099, 1592](docs/video-models.md); [docs/research/2026-11-25-reference-limits/index.html:825](docs/research/2026-11-25-reference-limits/index.html); [docs/research/2026-12-01-model-voice-continuity/README.md:13](docs/research/2026-12-01-model-voice-continuity/README.md)
- **Verbatim quote:** "The deployed audio encoder accepts 32 kHz. Retain the selected source and hash it with the plan." (h3-scene.ts:153); "H3: voice sample up to 15 s each | Card: 15 s in total across clips | Looser than the card" (reference-limits:825)
- **Model tag:** H3-specific
- **Evidence type:** vendor statement (model card) + repo rule; gateway per-sample 15 s is looser than the card's 15 s total, an open mismatch.

#### R37. Five generation attempts per scene or part
- **Technique:** Budget at most five takes per scene (or per part), including the first; a sixth needs the user's explicit per-plan exception; edit the board and replan rather than resubmit.
- **Topic category:** iteration workflow
- **Example prompt fragment:** `video_approve {planIds:[id], extraAttempt:true, request}` (workflow call)
- **Source:** [CLAUDE.md:1198-1200](CLAUDE.md); [skills/generate-cut-videos/SKILL.md:94](skills/generate-cut-videos/SKILL.md)
- **Verbatim quote:** "Allow up to five video generation attempts per scene in an episode, or per part of a scene generated in parts, including the first." (CLAUDE.md:1198)
- **Model tag:** generic video prompting
- **Evidence type:** untested rule (owner directive 2026-11-23; a workflow limit, not derived from H3 output).

#### R38. Render an H3 draft at the small canvas; upscale only on request
- **Technique:** For ordinary gateway H3 generation, review the 544-pixel-short-edge draft and keep its receipt; run the latent upscale (level 1 doubles the draft canvas) only when the user asks for upscale, upload or publication.
- **Topic category:** iteration workflow
- **Example prompt fragment:** (workflow; no prompt text)
- **Source:** [skills/generate-cut-videos/SKILL.md:61](skills/generate-cut-videos/SKILL.md); [skills/upscale-video/SKILL.md:22](skills/upscale-video/SKILL.md)
- **Verbatim quote:** "For ordinary H3 scene generation, render the 544-pixel-short-edge draft and retain its gateway receipt beside the selected take. Deliver the draft for review. Start the latent upscale only on an explicit upscale, upload or publication request." (generate-cut-videos/SKILL.md:61)
- **Model tag:** H3-specific (gateway staged H3)
- **Evidence type:** untested rule (no quality comparison of draft vs upscale recorded). Conflict: model settings save `576x1024` for gateway H3 ([skills/_shared/model-settings.md:122-123](skills/_shared/model-settings.md)) while this rule names a 544-pixel draft; the documents do not reconcile the two.

### Inferences
- The hard ceilings (9 pictures, 2 bound voices on the gateway, 345 frames) explain most H3-specific planning rules: speaker-first slot allocation, splitting scenes into parts, naming every composition in its shot, and refusing rather than squeezing a long scene.
- Several limits differ between surfaces and documents and should be reported as conflicts rather than resolved: voices 3 (vendor, hosted adapter) vs 2 (gateway binding); frames 345 (pipeline) vs 362 (FastH3 adapter); prompt caps 7,000 / 8,000 / 32,000; per-sample 15 s (gateway) vs 15 s total (card).

### Gaps
- `docs/video-models.md:107` and `:148` still list gateway `minimax-h3` as "no / not exposed", while `server/src/h3-scene.ts` composes `model:'minimax-h3'` scene requests and several skills document gateway H3 as a production route; the doc table appears stale.
- No H3 render tested a full 9-picture request, a third pinned voice, or the 362-frame FastH3 maximum ("H3 with all nine pictures, or with three pinned voices" is an open question at [docs/research/2026-11-25-reference-limits/index.html](docs/research/2026-11-25-reference-limits/index.html), Open questions).
- Predecessor/other-model evidence that the repo sometimes cites beside H3 is not H3 evidence: the LTX cut drift (frames 48/49 → 37/44), the 299 MSR clips with half-silent tails, and the mochi_bo camera sample in `CLAUDE.md` all concern LTX/MSR or unspecified models.
